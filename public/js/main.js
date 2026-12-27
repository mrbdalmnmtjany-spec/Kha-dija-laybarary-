
const booksContainer = document.getElementById("books-container");

// عرض رسالة الترحيب
async function loadWelcome() {
  try {
    const response = await fetch("/api/auth/me", {
      credentials: "same-origin"
    });

    if (!response.ok) return null;

    const result = await response.json();
    const account = result.account;
    const loginLink = document.querySelector(".login-link");

if (loginLink) {
  loginLink.hidden = true;
}
if (account.role === "admin") {
  const navActions = document.querySelector(".nav-actions");

  if (navActions && !document.querySelector(".admin-link")) {
    const adminLink = document.createElement("a");

    adminLink.href = "admin.html";
    adminLink.className = "admin-link";
    adminLink.textContent = "لوحة الإدارة";

    navActions.prepend(adminLink);
  }
}
    const hour = new Date().getHours();

    let greeting;

    if (hour >= 5 && hour < 12) {
      greeting = "صباح الخير";
    } else if (hour >= 12 && hour < 18) {
      greeting = "مساء الخير";
    } else {
      greeting = "مساء الخير";
    }

    const name = account.role === "admin"
      ? "خديجة"
      : account.username;

    const welcome = document.createElement("div");
    welcome.className = "welcome-message";

    const text = document.createElement("h2");
    text.textContent = `${greeting}، ${name}`;

    const logout = document.createElement("button");
    logout.textContent = "تسجيل الخروج";
    logout.className = "logout-button";

    logout.addEventListener("click", async () => {
      try {
        const logoutResponse = await fetch("/api/auth/logout", {
          method: "POST",
          credentials: "same-origin"
        });

        if (logoutResponse.ok) {
          window.location.reload();
        }
      } catch (error) {
        console.error("Logout error:", error);
      }
    });

    welcome.append(text, logout);

    const header = document.querySelector("header");

    if (header) {
      header.insertAdjacentElement("afterend", welcome);
    } else {
      document.body.prepend(welcome);
    }
    return account;

  } catch (error) {
    console.error("Welcome loading error:", error);
    return null;
  }
}

async function createInteractionPanel(book, account) {
  const panel = document.createElement("section");
  panel.className = "book-interactions";
  const summary = document.createElement("p");
  summary.className = "interaction-summary";
  panel.appendChild(summary);
  const actions = document.createElement("div");
  actions.className = "interaction-actions";
  const like = document.createElement("button");
  like.type = "button";
  like.className = "interaction-button";
  const share = document.createElement("button");
  share.type = "button";
  share.className = "interaction-button";
  share.textContent = "مشاركة";
  const commentsToggle = document.createElement("button");
  commentsToggle.type = "button";
  commentsToggle.className = "interaction-button";
  commentsToggle.textContent = "التعليقات";
  actions.append(like, share, commentsToggle);
  panel.appendChild(actions);

  const ratingRow = document.createElement("div");
  ratingRow.className = "rating-row";
  const rating = document.createElement("select");
  rating.setAttribute("aria-label", "تقييم الكتاب");
  for (let i = 1; i <= 5; i++) {
    const option = document.createElement("option");
    option.value = String(i);
    option.textContent = `${i} نجوم`;
    rating.appendChild(option);
  }
  const rate = document.createElement("button");
  rate.type = "button";
  rate.className = "interaction-button";
  rate.textContent = "قيّم";
  if (account) ratingRow.append(rating, rate);
  panel.appendChild(ratingRow);

  const comments = document.createElement("div");
  comments.className = "book-comments";
  comments.hidden = true;
  const list = document.createElement("div");
  comments.appendChild(list);
  if (account) {
    const form = document.createElement("form");
    form.className = "comment-form";
    const field = document.createElement("textarea");
    field.maxLength = 1000;
    field.required = true;
    field.rows = 2;
    field.placeholder = "اكتب تعليقك...";
    const submit = document.createElement("button");
    submit.type = "submit";
    submit.className = "interaction-button";
    submit.textContent = "نشر التعليق";
    form.append(field, submit);
    form.addEventListener("submit", async event => {
      event.preventDefault();
      submit.disabled = true;
      try {
        const response = await fetch(`/api/interactions/${book._id}/comments`, {
          method: "POST", credentials: "same-origin",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ text: field.value.trim() })
        });
        const result = await response.json();
        if (!response.ok) throw new Error(result.message || "تعذر نشر التعليق");
        field.value = "";
        await loadComments();
        await loadSummary();
      } catch (error) { alert(error.message); }
      finally { submit.disabled = false; }
    });
    comments.appendChild(form);
  } else {
    const login = document.createElement("a");
    login.href = "/auth.html";
    login.className = "interaction-login";
    login.textContent = "سجّل الدخول للتفاعل";
    comments.appendChild(login);
  }
  panel.appendChild(comments);

  let state = null;
  async function loadSummary() {
    const response = await fetch(`/api/interactions/${book._id}`, { credentials: "same-origin" });
    if (!response.ok) throw new Error("تعذر تحميل التفاعلات");
    state = (await response.json()).data;
    summary.textContent = `الإعجابات: ${state.likes} · التقييم: ${state.ratingAverage || "—"} (${state.ratingCount}) · التعليقات: ${state.commentsCount}`;
    like.textContent = state.liked ? "إلغاء الإعجاب" : "إعجاب";
    like.disabled = !account;
  }
  async function loadComments() {
    list.replaceChildren();
    const response = await fetch(`/api/interactions/${book._id}/comments`);
    if (!response.ok) throw new Error("تعذر تحميل التعليقات");
    const result = await response.json();
    if (!result.data.length) {
      const empty = document.createElement("p");
      empty.textContent = "لا توجد تعليقات بعد.";
      list.appendChild(empty);
      return;
    }
    result.data.forEach(comment => {
      const item = document.createElement("article");
      item.className = "book-comment";
      const author = document.createElement("strong");
      author.textContent = comment.username;
      const text = document.createElement("p");
      text.textContent = comment.text;
      item.append(author, text);
      if (account?.role === "admin") {
        const remove = document.createElement("button");
        remove.type = "button";
        remove.className = "comment-delete";
        remove.textContent = "حذف";
        remove.addEventListener("click", async () => {
          const response = await fetch(`/api/interactions/${book._id}/comments/${comment._id}`, {
            method: "DELETE", credentials: "same-origin"
          });
          if (response.ok) { await loadComments(); await loadSummary(); }
        });
        item.appendChild(remove);
      }
      list.appendChild(item);
    });
  }
  like.addEventListener("click", async () => {
    if (!account) return;
    like.disabled = true;
    try {
      const response = await fetch(`/api/interactions/${book._id}/like`, {
        method: state?.liked ? "DELETE" : "PUT", credentials: "same-origin"
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.message || "تعذر تحديث الإعجاب");
      await loadSummary();
    } catch (error) { alert(error.message); }
    finally { like.disabled = false; }
  });
  share.addEventListener("click", async () => {
    const url = new URL(`/reader.html?id=${encodeURIComponent(book._id)}`, location.origin).href;
    try {
      if (navigator.share) await navigator.share({ title: book.title, url });
      else if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(url);
        share.textContent = "نُسخ الرابط";
      } else window.prompt("انسخ رابط الكتاب:", url);
    } catch (error) { if (error.name !== "AbortError") alert("تعذرت المشاركة"); }
  });
  commentsToggle.addEventListener("click", async () => {
    comments.hidden = !comments.hidden;
    if (!comments.hidden) {
      try { await loadComments(); } catch (error) { list.textContent = error.message; }
    }
  });
  rate.addEventListener("click", async () => {
    rate.disabled = true;
    try {
      const response = await fetch(`/api/interactions/${book._id}/rating`, {
        method: "PUT", credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ value: Number(rating.value) })
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.message || "تعذر حفظ التقييم");
      await loadSummary();
      rate.textContent = "تم";
    } catch (error) { alert(error.message); }
    finally { rate.disabled = false; }
  });
  try { await loadSummary(); }
  catch { summary.textContent = "التفاعلات غير متاحة حالياً."; like.disabled = true; }
  return panel;
}

// تحميل الكتب
async function loadBooks(account = null) {
  try {
    const response = await fetch("/api/books");

    if (!response.ok) {
      throw new Error("Failed to load books");
    }

    const result = await response.json();

    booksContainer.innerHTML = "";

    if (result.data.length === 0) {
      booksContainer.innerHTML = `
        <div class="empty-books">
          <span>▤</span>
          <h3>تبدأ الحكايات من هنا</h3>
          <p>ستظهر المؤلفات هنا بعد إضافتها إلى المكتبة.</p>
        </div>
      `;
      return;
    }

    for (const book of result.data) {
      const card = document.createElement("article");
      card.className = "book-card";

      const title = document.createElement("h3");
      title.className = "book-title";
      title.textContent = book.title;

      const author = document.createElement("p");
      author.className = "book-author";
      author.textContent = book.author;

      const category = document.createElement("span");
      category.className = "book-category";
      category.textContent = book.category;

      const description = document.createElement("p");
      description.className = "book-description";
      description.textContent = book.description || "";

    
const cover = document.createElement("div");
cover.className = "book-cover";

if (book.coverFileId) {
  const image = document.createElement("img");

  image.src = `/api/books/file/${encodeURIComponent(book.coverFileId)}`;
  image.alt = `غلاف ${book.title}`;
  image.loading = "lazy";

  image.onerror = () => {
    image.remove();

    const placeholder = document.createElement("span");
    placeholder.textContent = "▤";
    cover.appendChild(placeholder);
  };

  cover.appendChild(image);

} else if (book.cover) {
  const image = document.createElement("img");
  image.src = book.cover;
  image.alt = `غلاف ${book.title}`;
  image.loading = "lazy";
  cover.appendChild(image);

} else {
  const placeholder = document.createElement("span");
  placeholder.textContent = "▤";
  cover.appendChild(placeholder);
}

      card.append(cover, title, author, category, description);
      const readLink = document.createElement("a");
readLink.className = "book-read";
readLink.href = `/reader.html?id=${encodeURIComponent(book._id)}`;
readLink.textContent = "اقرأ الكتاب";
card.appendChild(readLink);
      card.appendChild(await createInteractionPanel(book, account));

      if (book.whatsapp) {
        try {
          const url = new URL(book.whatsapp);

          if (url.protocol === "https:" && url.hostname === "wa.me") {
            const link = document.createElement("a");
            link.className = "book-order";
            link.href = url.href;
            link.target = "_blank";
            link.rel = "noopener noreferrer";
            link.textContent = "اطلب هذا الكتاب";
            card.appendChild(link);
          }
        } catch {
          // Ignore invalid WhatsApp links.
        }
      }

      booksContainer.appendChild(card);
    }

  } catch (error) {
    console.error("Books loading error:", error);

    booksContainer.innerHTML = `
      <div class="empty-books">
        <h3>تعذر تحميل الكتب</h3>
        <p>يرجى المحاولة مرة أخرى.</p>
      </div>
    `;
  }
}

loadWelcome().then(account => loadBooks(account));
// البحث في الكتب
const bookSearch = document.getElementById("book-search");

if (bookSearch) {
  bookSearch.addEventListener("input", () => {
    const query = bookSearch.value.trim().toLowerCase();

    const cards = booksContainer.querySelectorAll(".book-card");
    let visibleCount = 0;

    cards.forEach((card) => {
      const matches = card.textContent
        .toLowerCase()
        .includes(query);

      card.hidden = !matches;

      if (matches) {
        visibleCount++;
      }
    });

    let noResults = document.getElementById("no-search-results");

    if (visibleCount === 0 && cards.length > 0) {
      if (!noResults) {
        noResults = document.createElement("p");
        noResults.id = "no-search-results";
        noResults.textContent = "لا توجد نتائج مطابقة لبحثك.";
        booksContainer.appendChild(noResults);
      }
    } else if (noResults) {
      noResults.remove();
    }
  });
}

// ربط أيقونة البحث بحقل البحث
const searchLink = document.querySelector(".search-link");

if (searchLink && bookSearch) {
  searchLink.addEventListener("click", () => {
    bookSearch.focus();
  });
}