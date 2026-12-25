import { App } from "@modelcontextprotocol/ext-apps";

const app = new App({ name: "Khadija Library", version: "1.1.0" });
const $ = (id) => document.getElementById(id);
let currentData = { books: [], categories: [], occasions: [] };
let activeView = "books";

function safe(value) {
  return String(value ?? "").replace(/[&<>"']/g, (c) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  })[c]);
}
function showMessage(message) {
  const content = $("content");
  content.className = "";
  content.innerHTML = "";
  const box = document.createElement("div");
  box.className = "empty";
  box.textContent = message;
  content.appendChild(box);
}
function renderBooks(books) {
  $("section-title").textContent = "الكتب";
  $("content").className = "grid";
  $("content").innerHTML = books.length ? books.map((b) =>
    `<article class="item">${b.coverUrl ? `<img src="${safe(b.coverUrl)}" alt="غلاف ${safe(b.title)}" loading="lazy">` : ""}
      <div class="body"><h3>${safe(b.title)}</h3><p>${safe(b.author)} · ${safe(b.category)}</p>
      <a href="${safe(b.url)}" target="_blank" rel="noopener">افتح في المكتبة</a></div></article>`
  ).join("") : '<div class="empty">لا توجد كتب مطابقة.</div>';
}
function renderEvents(events) {
  $("section-title").textContent = "المناسبات المنشورة";
  $("content").className = "grid";
  $("content").innerHTML = events.length ? events.map((e) =>
    `<article class="item">${e.coverUrl ? `<img src="${safe(e.coverUrl)}" alt="" loading="lazy">` : ""}
      <div class="body"><h3>${safe(e.title)}</h3><p>${safe(e.description)}</p>
      <p>${safe(e.startDate)} ${e.endDate ? "— " + safe(e.endDate) : ""}</p>
      <a href="${safe(e.url)}" target="_blank" rel="noopener">تفاصيل المناسبة</a></div></article>`
  ).join("") : '<div class="empty">لا توجد مناسبات منشورة حالياً.</div>';
}
function renderCategories(categories) {
  $("section-title").textContent = "تصنيفات المكتبة";
  $("content").className = "grid";
  $("content").innerHTML = categories.length ? categories.map((c) =>
    `<article class="item"><div class="body"><h3>${safe(c)}</h3>
      <button type="button" data-category="${safe(c)}">عرض الكتب</button></div></article>`
  ).join("") : '<div class="empty">لا توجد تصنيفات بعد.</div>';
  $("content").querySelectorAll("[data-category]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const category = btn.dataset.category;
      renderBooks(currentData.books.filter((book) => book.category === category));
      $("section-title").textContent = category;
    });
  });
}
function update(data) {
  if (!data || typeof data !== "object") {
    showMessage("وصل رد غير صالح من خادم المكتبة.");
    return;
  }
  currentData = { ...currentData, ...data };
  $("book-count").textContent = "الكتب: " + (data.bookCount ?? currentData.books.length);
  $("category-count").textContent = "التصنيفات: " + currentData.categories.length;
  $("event-count").textContent = "المناسبات: " + (data.occasionCount ?? currentData.occasions.length);
  if (data.siteUrl) $("site-link").href = data.siteUrl;
  if (activeView === "books") renderBooks(currentData.books);
  else if (activeView === "categories") renderCategories(currentData.categories);
  else renderEvents(currentData.occasions);
}
async function callTool(name, args) {
  showMessage("جارٍ تحميل النتائج...");
  try {
    const response = await app.callServerTool({ name, arguments: args });
    if (response?.isError) throw new Error("Server tool returned an error");
    return response?.structuredContent ?? null;
  } catch (error) {
    console.error("Library tool call failed:", error);
    showMessage("تعذر تحميل النتائج. حاول مرة أخرى.");
    return null;
  }
}

app.ontoolinput = () => {};
function extractToolData(response) {
  if (response?.structuredContent && typeof response.structuredContent === "object") {
    return response.structuredContent;
  }
  // Some MCP hosts expose the text fallback but omit structuredContent.
  for (const block of response?.content ?? []) {
    if (block?.type !== "text" || typeof block.text !== "string") continue;
    try {
      const parsed = JSON.parse(block.text);
      if (parsed && typeof parsed === "object") return parsed;
    } catch {
      // Ignore ordinary human-readable text blocks.
    }
  }
  return null;
}

app.ontoolresult = (response) => {
  if (response?.isError) {
    console.error("MCP tool error:", response.content);
    showMessage("تعذر جلب بيانات المكتبة من الخادم.");
    return;
  }
  const data = extractToolData(response);
  if (data) update(data);
  else {
    console.error("MCP tool result did not contain structured library data:", response);
    showMessage("وصل رد من الخادم، لكن بيانات العرض غير مكتملة. أعد فتح المكتبة.");
  }
};

app.onhostcontextchanged = (context) => {
  if (context?.theme) document.documentElement.dataset.theme = context.theme;
};
app.onteardown = async () => ({});
app.onerror = (error) => {
  console.error("MCP App host error:", error);
  showMessage("تعذر الاتصال بواجهة المكتبة. أعد فتحها.");
};

document.querySelectorAll(".tab").forEach((button) => {
  button.addEventListener("click", () => {
    document.querySelectorAll(".tab").forEach((tab) => tab.classList.toggle("active", tab === button));
    activeView = button.dataset.view;
    if (activeView === "books") renderBooks(currentData.books);
    else if (activeView === "categories") renderCategories(currentData.categories);
    else renderEvents(currentData.occasions);
  });
});
$("search-btn").addEventListener("click", async () => {
  const query = $("query").value.trim();
  if (!query) return;
  const data = await callTool("search_books", { query, limit: 20 });
  if (data) {
    activeView = "books";
    document.querySelectorAll(".tab").forEach((tab) => tab.classList.toggle("active", tab.dataset.view === "books"));
    renderBooks(data.books || []);
    $("section-title").textContent = "نتائج البحث";
  }
});
$("query").addEventListener("keydown", (event) => {
  if (event.key === "Enter") $("search-btn").click();
});

app.connect().then(() => {
  const context = app.getHostContext();
  if (context?.theme) document.documentElement.dataset.theme = context.theme;
  console.info("MCP App connected to host.");
  // Keep server-rendered book cards visible until the initial tool result arrives.
}).catch((error) => {
  console.error("MCP App connection failed:", error);
  showMessage("فشل الاتصال بالمضيف. أعد فتح الواجهة.");
});
