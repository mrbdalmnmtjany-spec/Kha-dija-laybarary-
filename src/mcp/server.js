import { McpServer } from "@modelcontextprotocol/server";
import { registerAppResource, registerAppTool, RESOURCE_MIME_TYPE } from "@modelcontextprotocol/ext-apps/server";
import { z } from "zod";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { getAllBooks, getBookById } from "../models/Book.js";
import { getPublicEvents, getEventById } from "../models/Event.js";
import { connectDB } from "../config/database.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const APP_URI = "ui://khadija-library/library-v4.html";
const APP_HTML_PATH = path.join(__dirname, "../../dist/mcp/src/mcp/library-app.html");
const SITE_URL = (process.env.LIBRARY_PUBLIC_URL || "https://kha-dija-vy6y.onrender.com").replace(/\/$/, "");

// MCP Apps is an optional protocol extension. Explicitly advertise it so
// ChatGPT knows it may read and render the ui:// resource linked to the tool.
const MCP_APPS_EXTENSION = {
  id: "io.modelcontextprotocol/ui",
  setup(context) {
    context.capability({});
  }
};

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

let appHtmlPromise;

async function getAppHtml() {
  if (!appHtmlPromise) {
    appHtmlPromise = readFile(APP_HTML_PATH, "utf8").then((html) => {
      // A ui:// resource cannot reliably resolve relative JS files. Vite's
      // single-file build must inline the application bundle in this HTML.
      if (/<script[^>]+src=["'][^"']+["']/i.test(html)) {
        throw new Error("MCP app bundle is not self-contained: external script reference found");
      }
      if (!html.includes("MCP App connection failed")) {
        throw new Error("MCP app bundle validation failed: expected bundled application code");
      }
      return html;
    }).catch((error) => {
      appHtmlPromise = undefined;
      throw error;
    });
  }
  return appHtmlPromise;
}

function result(data, message = "تم.") {
  return {
    content: [{ type: "text", text: message }],
    structuredContent: data
  };
}

export function createLibraryMcpServer() {
  const server = new McpServer(
    { name: "khadija-library", version: "1.0.0" },
    { extensions: [MCP_APPS_EXTENSION] }
  );

  server.registerTool("library_overview", {
    title: "ملخص مكتبة خديجة",
    description: "يعرض إحصاءات عامة وعدد الكتب والتصنيفات والمناسبات المنشورة.",
    inputSchema: z.object({})
  }, async () => {
    await connectDB();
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
    }),
    _meta: {
      ui: { visibility: ["model", "app"] },
      "openai/widgetAccessible": true
    }
  }, async ({ query, limit }) => {
    await connectDB();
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
    await connectDB();
    const book = await getBookById(bookId);
    if (!book) return result({ found: false }, "الكتاب غير موجود.");
    return result({ found: true, book: publicBook(book) }, `تفاصيل الكتاب: ${text(book.title, 180)}`);
  });

  server.registerTool("list_categories", {
    title: "تصنيفات المكتبة",
    description: "يعرض التصنيفات وعدد الكتب في كل تصنيف.",
    inputSchema: z.object({})
  }, async () => {
    await connectDB();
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
    await connectDB();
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
    await connectDB();
    const event = await getEventById(occasionId);
    if (!event || event.status !== "published") return result({ found: false }, "المناسبة غير موجودة ضمن المناسبات المنشورة.");
    return result({ found: true, occasion: publicEvent(event) }, `تفاصيل المناسبة: ${text(event.title, 180)}`);
  });

  registerAppTool(server, "show_library", {
    title: "افتح مكتبة خديجة",
    description: "يعرض واجهة تفاعلية لمكتبة خديجة داخل المحادثة، مع البحث في الكتب والتصنيفات واستعراض المناسبات المنشورة.",
    inputSchema: z.object({}),
    outputSchema: z.object({
      name: z.string(),
      bookCount: z.number(),
      categoryCount: z.number(),
      occasionCount: z.number(),
      categories: z.array(z.string()),
      books: z.array(z.object({
        id: z.string(),
        title: z.string(),
        author: z.string(),
        category: z.string(),
        description: z.string(),
        coverUrl: z.string().nullable(),
        url: z.string()
      })),
      occasions: z.array(z.object({
        id: z.string(),
        title: z.string(),
        category: z.string(),
        description: z.string(),
        message: z.string(),
        startDate: z.string().nullable(),
        endDate: z.string().nullable(),
        featured: z.boolean(),
        coverUrl: z.string().nullable(),
        url: z.string()
      })),
      siteUrl: z.string()
    }),
    annotations: { readOnlyHint: true },
    _meta: {
      ui: {
        resourceUri: APP_URI,
        visibility: ["model", "app"]
      },
      "openai/outputTemplate": APP_URI,
      "openai/widgetAccessible": true,
      "openai/toolInvocation/invoking": "جارٍ فتح مكتبة خديجة",
      "openai/toolInvocation/invoked": "تم فتح مكتبة خديجة"
    }
  }, async () => {
    const toolStartedAt = performance.now();
    console.info("[MCP_TOOL_SHOW_LIBRARY_START]");
    await connectDB();
    const [books, events] = await Promise.all([getAllBooks(), getPublicEvents()]);
    const categories = [...new Set(books.map((book) => text(book.category, 100)).filter(Boolean))].sort();
    const data = {
      name: "مكتبة خديجة",
      bookCount: books.length,
      categoryCount: categories.length,
      occasionCount: events.length,
      categories,
      books: books.slice(0, 30).map(publicBook),
      occasions: events.slice(0, 12).map(publicEvent),
      siteUrl: SITE_URL
    };
    console.info("[MCP_TOOL_SHOW_LIBRARY_DONE]", JSON.stringify({
      books: books.length,
      occasions: events.length,
      durationMs: Math.round(performance.now() - toolStartedAt)
    }));
    return {
      // JSON text is a compatibility fallback for hosts that do not forward structuredContent.
      content: [{ type: "text", text: JSON.stringify(data) }],
      structuredContent: data
    };
  });

  registerAppResource(server, "واجهة مكتبة خديجة", APP_URI, {
    mimeType: RESOURCE_MIME_TYPE
  }, async () => {
    const startedAt = performance.now();
    try {
      // The UI resource is static. Do not wait for MongoDB here: the tool result
      // arrives separately and is delivered to ontoolresult in the iframe.
      const html = (await getAppHtml()).replace("__SITE_URL__", escapeHtml(SITE_URL));
      console.info("[MCP_APP_RESOURCE_READ]", JSON.stringify({
        uri: APP_URI,
        bytes: Buffer.byteLength(html),
        durationMs: Math.round(performance.now() - startedAt)
      }));
      return {
        contents: [{
          uri: APP_URI,
          mimeType: RESOURCE_MIME_TYPE,
          text: html,
          _meta: {
            ui: {
              domain: "https://mcp-laybarary.onrender.com",
              csp: {
                resourceDomains: [new URL(SITE_URL).origin],
                connectDomains: []
              },
              prefersBorder: true
            }
          }
        }]
      };
    } catch (error) {
      console.error("[MCP_APP_RESOURCE_READ_FAILED]", JSON.stringify({
        uri: APP_URI,
        file: APP_HTML_PATH,
        message: error.message
      }));
      throw error;
    }
  });

  return server;
}
