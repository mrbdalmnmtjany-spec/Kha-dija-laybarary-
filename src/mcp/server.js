import { McpServer } from "@modelcontextprotocol/server";
import { registerAppResource, registerAppTool, RESOURCE_MIME_TYPE } from "@modelcontextprotocol/ext-apps/server";
import { z } from "zod";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { getAllBooks, getBookById } from "../models/Book.js";
import { getPublicEvents, getEventById } from "../models/Event.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const APP_URI = "ui://khadija-library/library-v3.html";
const APP_HTML_PATH = path.join(__dirname, "../../dist/mcp/src/mcp/library-app.html");
const SITE_URL = (process.env.LIBRARY_PUBLIC_URL || "https://kha-dija-vy6y.onrender.com").replace(/\/$/, "");

function text(value, max = 500) {
  return typeof value === "string" ? value.trim().slice(0, max) : "";
}

function publicBook(book) {
  return {
    id: book._id?.toString() || "",
    title: text(book.title, 180),
    author: text(book.author, 140),
    category: text(book.category, 100),
    description: text(book.description, 500),
    coverUrl: book.coverFileId ? `${SITE_URL}/api/books/file/${book.coverFileId}` : null,
    url: `${SITE_URL}/#books`
  };
}

function publicEvent(event) {
  const dateOnly = (value) => value ? new Date(value).toISOString().slice(0, 10) : null;
  return {
    id: event._id?.toString() || "",
    title: text(event.title, 180),
    category: text(event.category, 60),
    description: text(event.description, 500),
    message: text(event.message, 1200),
    startDate: dateOnly(event.startDate),
    endDate: dateOnly(event.endDate),
    featured: event.featured === true,
    coverUrl: event.coverFileId ? `${SITE_URL}/api/events/image/${event.coverFileId}` : null,
    url: `${SITE_URL}/occasions.html`
  };
}

function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, (char) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  })[char]);
}

function renderInitialBooks(books) {
  if (!books.length) return '<div class="empty">لا توجد كتب منشورة حالياً.</div>';
  return books.map((book) => {
    const cover = book.coverUrl
      ? `<img src="${escapeHtml(book.coverUrl)}" alt="غلاف ${escapeHtml(book.title)}" loading="lazy">`
      : "";
    return `<article class="item">${cover}<div class="body"><h3>${escapeHtml(book.title)}</h3><p>${escapeHtml(book.author)} · ${escapeHtml(book.category)}</p><a href="${escapeHtml(book.url)}" target="_blank" rel="noopener">افتح في المكتبة</a></div></article>`;
  }).join("");
}

function result(data, message = "تم.") {
  return {
    content: [{ type: "text", text: message }],
    structuredContent: data
  };
}

export function createLibraryMcpServer() {
  const server = new McpServer({ name: "khadija-library", version: "1.0.0" });

  server.registerTool("library_overview", {
    title: "ملخص مكتبة خديجة",
    description: "يعرض إحصاءات عامة وعدد الكتب والتصنيفات والمناسبات المنشورة.",
    inputSchema: z.object({})
  }, async () => {
    const [books, events] = await Promise.all([getAllBooks(), getPublicEvents()]);
    const categories = [...new Set(books.map((book) => text(book.category, 100)).filter(Boolean))].sort();
    return result({
      name: "مكتبة خديجة",
      bookCount: books.length,
      categoryCount: categories.length,
      occasionCount: events.length,
      categories,
      recentBooks: books.slice(0, 6).map(publicBook),
      featuredOccasions: events.filter((event) => event.featured).slice(0, 3).map(publicEvent),
      siteUrl: SITE_URL
    }, `مكتبة خديجة تضم ${books.length} كتاباً و${categories.length} تصنيفاً و${events.length} مناسبة منشورة.`);
  });

  server.registerTool("search_books", {
    title: "البحث في الكتب",
    description: "يبحث في الكتب المنشورة حسب العنوان أو المؤلف أو الوصف أو التصنيف.",
    inputSchema: z.object({
      query: z.string().trim().min(1).max(120),
      limit: z.number().int().min(1).max(20).default(10)
    })
  }, async ({ query, limit }) => {
    const books = await getAllBooks();
    const needle = query.toLocaleLowerCase();
    const matches = books.filter((book) =>
      [book.title, book.author, book.description, book.category]
        .some((value) => text(value, 1000).toLocaleLowerCase().includes(needle))
    ).slice(0, limit).map(publicBook);
    return result({ query, count: matches.length, books: matches }, matches.length ? `عُثر على ${matches.length} نتيجة.` : "لم يُعثر على كتب مطابقة.");
  });

  server.registerTool("get_book_details", {
    title: "تفاصيل كتاب",
    description: "يعرض بيانات كتاب محدد باستخدام معرّفه.",
    inputSchema: z.object({ bookId: z.string().regex(/^[a-fA-F0-9]{24}$/) })
  }, async ({ bookId }) => {
    const book = await getBookById(bookId);
    if (!book) return result({ found: false }, "الكتاب غير موجود.");
    return result({ found: true, book: publicBook(book) }, `تفاصيل الكتاب: ${text(book.title, 180)}`);
  });

  server.registerTool("list_categories", {
    title: "تصنيفات المكتبة",
    description: "يعرض التصنيفات وعدد الكتب في كل تصنيف.",
    inputSchema: z.object({})
  }, async () => {
    const books = await getAllBooks();
    const counts = new Map();
    for (const book of books) {
      const category = text(book.category, 100);
      if (category) counts.set(category, (counts.get(category) || 0) + 1);
    }
    const categories = [...counts.entries()].map(([name, count]) => ({ name, count })).sort((a, b) => a.name.localeCompare(b.name, "ar"));
    return result({ categories }, `عدد التصنيفات: ${categories.length}.`);
  });

  server.registerTool("list_occasions", {
    title: "المناسبات المنشورة",
    description: "يعرض المناسبات المنشورة فقط؛ لا يعرض المسودات أو المناسبات غير المنشورة.",
    inputSchema: z.object({
      status: z.enum(["all", "current", "upcoming"]).default("all"),
      limit: z.number().int().min(1).max(30).default(15)
    })
  }, async ({ status, limit }) => {
    const events = (await getPublicEvents()).map(publicEvent);
    const today = new Date().toISOString().slice(0, 10);
    const filtered = events.filter((event) => {
      if (status === "current") return event.startDate <= today && (!event.endDate || event.endDate >= today);
      if (status === "upcoming") return event.startDate > today;
      return true;
    }).slice(0, limit);
    return result({ status, count: filtered.length, occasions: filtered }, `عدد المناسبات المطابقة: ${filtered.length}.`);
  });

  server.registerTool("get_occasion_details", {
    title: "تفاصيل مناسبة",
    description: "يعرض تفاصيل مناسبة منشورة فقط.",
    inputSchema: z.object({ occasionId: z.string().regex(/^[a-fA-F0-9]{24}$/) })
  }, async ({ occasionId }) => {
    const event = await getEventById(occasionId);
    if (!event || event.status !== "published") return result({ found: false }, "المناسبة غير موجودة ضمن المناسبات المنشورة.");
    return result({ found: true, occasion: publicEvent(event) }, `تفاصيل المناسبة: ${text(event.title, 180)}`);
  });

  registerAppTool(server, "show_library", {
    title: "افتح مكتبة خديجة",
    description: "يعرض واجهة تفاعلية لمكتبة خديجة داخل المحادثة، مع البحث في الكتب والتصنيفات واستعراض المناسبات المنشورة.",
    inputSchema: z.object({}),
    annotations: { readOnlyHint: true },
    _meta: { ui: { resourceUri: APP_URI } }
  }, async () => {
    const [books, events] = await Promise.all([getAllBooks(), getPublicEvents()]);
    const categories = [...new Set(books.map((book) => text(book.category, 100)).filter(Boolean))].sort();
    const data = {
      name: "مكتبة خديجة",
      bookCount: books.length,
      categories,
      books: books.slice(0, 30).map(publicBook),
      occasions: events.slice(0, 12).map(publicEvent),
      siteUrl: SITE_URL
    };
    return {
      content: [{ type: "text", text: `هذه واجهة مكتبة خديجة. تضم ${books.length} كتاباً و${events.length} مناسبة منشورة.` }],
      structuredContent: data
    };
  });

  registerAppResource(server, "واجهة مكتبة خديجة", APP_URI, {
    mimeType: RESOURCE_MIME_TYPE
  }, async () => {
    const [books, events] = await Promise.all([getAllBooks(), getPublicEvents()]);
    const categories = [...new Set(books.map((book) => text(book.category, 100)).filter(Boolean))];
    let htmlTemplate;
    try {
      htmlTemplate = await readFile(APP_HTML_PATH, "utf8");
      console.info("[MCP_APP_RESOURCE_READ]", JSON.stringify({ uri: APP_URI, file: APP_HTML_PATH, bytes: Buffer.byteLength(htmlTemplate), externalScripts: /<script[^>]+src=/i.test(htmlTemplate), hasRoot: htmlTemplate.includes('id="content"') }));
    } catch (error) {
      console.error("[MCP_APP_RESOURCE_READ_FAILED]", JSON.stringify({ uri: APP_URI, file: APP_HTML_PATH, message: error.message }));
      throw error;
    }
    const html = htmlTemplate
      .replace("<!-- INITIAL_BOOK_CARDS -->", renderInitialBooks(books.slice(0, 30).map(publicBook)))
      .replaceAll("__BOOK_COUNT__", String(books.length))
      .replaceAll("__CATEGORY_COUNT__", String(categories.length))
      .replaceAll("__EVENT_COUNT__", String(events.length))
      .replace("__SITE_URL__", escapeHtml(SITE_URL));
    return {
      contents: [{
        uri: APP_URI,
        mimeType: RESOURCE_MIME_TYPE,
        text: html,
        _meta: {
          ui: {
            csp: {
              resourceDomains: [new URL(SITE_URL).origin],
              connectDomains: []
            },
            prefersBorder: true
          }
        }
      }]
    };
  });

  return server;
}
