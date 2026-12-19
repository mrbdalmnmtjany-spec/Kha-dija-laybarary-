
const titleElement = document.getElementById("reader-title");
const authorElement = document.getElementById("reader-author");
const pdfContainer = document.getElementById("pdf-container");

async function loadReader() {
  try {
    const params = new URLSearchParams(window.location.search);
    const bookId = params.get("id");

    if (!bookId || !/^[a-f\d]{24}$/i.test(bookId)) {
      throw new Error("رابط الكتاب غير صالح.");
    }

    const response = await fetch("/api/books");

    if (!response.ok) {
      throw new Error("تعذر الاتصال بالمكتبة.");
    }

    const result = await response.json();

    const book = result.data.find(
      item => String(item._id) === bookId
    );

    if (!book) {
      throw new Error("الكتاب غير موجود.");
    }

    if (!book.pdfFileId) {
      throw new Error("ملف PDF غير متوفر لهذا الكتاب.");
    }

    titleElement.textContent = book.title;
    authorElement.textContent = `المؤلف: ${book.author}`;

    const iframe = document.createElement("iframe");

    iframe.src = `/api/books/pdf/${encodeURIComponent(book.pdfFileId)}`;
    iframe.title = `قراءة كتاب ${book.title}`;

    pdfContainer.innerHTML = "";
    pdfContainer.appendChild(iframe);

  } catch (error) {
    pdfContainer.innerHTML = "";

    const message = document.createElement("p");
    message.className = "reader-error";
    message.textContent = error.message;

    pdfContainer.appendChild(message);
  }
}

loadReader();

