
const booksContainer = document.getElementById("books-container");

// عرض رسالة الترحيب
async function loadWelcome() {
  try {
    const response = await fetch("/api/auth/me", {
      credentials: "same-origin"
    });

    if (!response.ok) return;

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

  } catch (error) {
    console.error("Welcome loading error:", error);
  }
}

// تحميل الكتب
async function loadBooks() {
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

    result.data.forEach(book => {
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
    });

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

loadWelcome();
loadBooks();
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