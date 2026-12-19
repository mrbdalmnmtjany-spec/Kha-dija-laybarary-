
const form = document.getElementById("add-book-form");
const message = document.getElementById("admin-message");
const booksContainer = document.getElementById("admin-books-container");
const totalBooks = document.getElementById("total-books");

const pdfInput = document.getElementById("book-pdf");
const coverInput = document.getElementById("book-cover");
const coverPreview = document.getElementById("cover-preview");
const previewContainer = document.getElementById("cover-preview-container");
const submitButton = document.getElementById("add-book-button");

let previewURL = null;

// عرض الرسائل
function showMessage(text, success = false) {
  message.textContent = text;
  message.style.color = success ? "green" : "red";
}

// التحقق من صلاحية المدير
async function checkAdmin() {
  try {
    const response = await fetch("/api/auth/me");

    if (!response.ok) {
      window.location.href = "/auth.html";
      return false;
    }

    const data = await response.json();

    if (data.account.role !== "admin") {
      window.location.href = "/index.html";
      return false;
    }

    return true;
  } catch (error) {
    window.location.href = "/auth.html";
    return false;
  }
}

// معاينة الغلاف
coverInput.addEventListener("change", () => {
  const file = coverInput.files[0];

  if (previewURL) {
    URL.revokeObjectURL(previewURL);
    previewURL = null;
  }

  if (!file) {
    previewContainer.hidden = true;
    return;
  }

  const allowedTypes = [
    "image/jpeg",
    "image/png",
    "image/webp"
  ];

  if (!allowedTypes.includes(file.type)) {
    coverInput.value = "";
    previewContainer.hidden = true;
    showMessage("اختر صورة JPG أو PNG أو WEBP فقط.");
    return;
  }

  if (file.size > 5 * 1024 * 1024) {
    coverInput.value = "";
    previewContainer.hidden = true;
    showMessage("حجم الغلاف يجب ألا يتجاوز 5 ميجابايت.");
    return;
  }

  previewURL = URL.createObjectURL(file);
  coverPreview.src = previewURL;
  previewContainer.hidden = false;

  showMessage("");
});

// التحقق من ملف PDF
pdfInput.addEventListener("change", () => {
  const file = pdfInput.files[0];

  if (!file) return;

  if (
    file.type !== "application/pdf" &&
    !file.name.toLowerCase().endsWith(".pdf")
  ) {
    pdfInput.value = "";
    showMessage("يجب اختيار ملف PDF.");
    return;
  }

  if (file.size > 30 * 1024 * 1024) {
    pdfInput.value = "";
    showMessage("حجم ملف PDF يجب ألا يتجاوز 30 ميجابايت.");
    return;
  }

  showMessage("");
});
// إضافة كتاب جديد
form.addEventListener("submit", async (event) => {
  event.preventDefault();

  const formData = new FormData(form);

  submitButton.disabled = true;
  submitButton.textContent = "جارٍ نشر الكتاب...";
  showMessage("جارٍ رفع الكتاب والغلاف...");

  try {
    const response = await fetch("/api/books", {
      method: "POST",
      body: formData,
      credentials: "same-origin"
    });

    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.message || "تعذر نشر الكتاب.");
    }

    showMessage("تم نشر الكتاب بنجاح.", true);

    form.reset();

    previewContainer.hidden = true;

    if (previewURL) {
      URL.revokeObjectURL(previewURL);
      previewURL = null;
    }

    await loadAdminBooks();

  } catch (error) {
    showMessage(error.message);
  } finally {
    submitButton.disabled = false;
    submitButton.textContent = "إضافة الكتاب إلى المكتبة";
  }
});
// تحميل الكتب
async function loadAdminBooks() {
  try {
    const response = await fetch("/api/books");

    if (!response.ok) {
      throw new Error("تعذر تحميل الكتب");
    }

    const data = await response.json();
    const books = data.data || [];

    totalBooks.textContent = data.count ?? books.length;
    booksContainer.innerHTML = "";

    if (books.length === 0) {
      booksContainer.textContent = "لا توجد كتب حالياً.";
      return;
    }

    books.forEach((book) => {
      const card = document.createElement("div");
      card.className = "admin-book-card";

      const title = document.createElement("h3");
      title.textContent = book.title;

      const author = document.createElement("p");
      author.textContent = `المؤلف: ${book.author}`;

      const category = document.createElement("p");
      category.textContent = `التصنيف: ${book.category}`;

      // زر تعديل الكتاب
      const editButton = document.createElement("button");
      editButton.type = "button";
      editButton.className = "admin-edit-button";
      editButton.textContent = "تعديل الكتاب";

      editButton.addEventListener("click", () => {
        openEditForm(book);
      });

      // زر حذف الكتاب
      const deleteButton = document.createElement("button");
      deleteButton.type = "button";
      deleteButton.className = "admin-delete-button";
      deleteButton.textContent = "حذف الكتاب";

      deleteButton.addEventListener("click", async () => {
        const confirmed = window.confirm(
          `هل أنت متأكد من حذف الكتاب "${book.title}"؟`
        );

        if (!confirmed) return;

        deleteButton.disabled = true;
        deleteButton.textContent = "جارٍ الحذف...";

        try {
          const response = await fetch(
            `/api/books/${encodeURIComponent(book._id)}`,
            {
              method: "DELETE",
              credentials: "same-origin"
            }
          );

          const data = await response.json();

          if (!response.ok) {
            throw new Error(data.message || "تعذر حذف الكتاب.");
          }

          await loadAdminBooks();

        } catch (error) {
          alert(error.message);
          deleteButton.disabled = false;
          deleteButton.textContent = "حذف الكتاب";
        }
      });

      card.append(
        title,
        author,
        category,
        editButton,
        deleteButton
      );

      booksContainer.appendChild(card);
    });

  } catch (error) {
    booksContainer.textContent = "تعذر تحميل الكتب.";
  }
}

// فتح نموذج تعديل الكتاب
function openEditForm(book) {
  document.getElementById("edit-book-id").value = book._id;
  document.getElementById("edit-title").value = book.title || "";
  document.getElementById("edit-author").value = book.author || "";
  document.getElementById("edit-category").value = book.category || "";
  document.getElementById("edit-description").value = book.description || "";

  document.getElementById("edit-pdf").value = "";
  document.getElementById("edit-cover").value = "";

  document.getElementById("edit-message").textContent = "";

  const section = document.getElementById("edit-book-section");

  section.hidden = false;

  section.scrollIntoView({
    behavior: "smooth",
    block: "start"
  });
}

// حفظ تعديلات الكتاب
document.getElementById("edit-book-form").addEventListener("submit", async (event) => {
  event.preventDefault();

  const editForm = event.currentTarget;
  const button = document.getElementById("edit-book-button");
  const message = document.getElementById("edit-message");
  const bookId = document.getElementById("edit-book-id").value;

  const pdf = document.getElementById("edit-pdf").files[0];
  const cover = document.getElementById("edit-cover").files[0];

  if (pdf && pdf.size > 30 * 1024 * 1024) {
    message.textContent = "حجم ملف PDF يجب ألا يتجاوز 30MB.";
    return;
  }

  if (cover && cover.size > 5 * 1024 * 1024) {
    message.textContent = "حجم الغلاف يجب ألا يتجاوز 5MB.";
    return;
  }

  if (pdf && pdf.type !== "application/pdf") {
    message.textContent = "يرجى اختيار ملف PDF صحيح.";
    return;
  }

  if (cover && !["image/jpeg", "image/png", "image/webp"].includes(cover.type)) {
    message.textContent = "صيغة الغلاف غير مدعومة.";
    return;
  }

  const formData = new FormData(editForm);

  button.disabled = true;
  message.textContent = "جارٍ حفظ التعديلات...";

  try {
    const response = await fetch(`/api/books/${encodeURIComponent(bookId)}`, {
      method: "PUT",
      body: formData,
      credentials: "same-origin"
    });

    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.message || "تعذر حفظ التعديلات.");
    }

    message.textContent = "تم تعديل الكتاب بنجاح.";

    editForm.reset();
    document.getElementById("edit-book-section").hidden = true;

    await loadAdminBooks();

  } catch (error) {
    message.textContent = error.message;
  } finally {
    button.disabled = false;
  }
});

// إلغاء تعديل الكتاب
document.getElementById("cancel-edit-button").addEventListener("click", () => {
  const editForm = document.getElementById("edit-book-form");

  editForm.reset();

  document.getElementById("edit-book-section").hidden = true;
  document.getElementById("edit-message").textContent = "";
});

// بدء لوحة الإدارة
async function initAdmin() {
  const isAdmin = await checkAdmin();

  if (isAdmin) {
    await loadAdminBooks();
  }
}

initAdmin();
