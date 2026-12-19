import { getDB } from "../config/database.js";

export function getBooksCollection() {
  return getDB().collection("books");
}

// جلب جميع الكتب
export async function getAllBooks() {
  return getBooksCollection()
    .find({})
    .sort({ createdAt: -1 })
    .toArray();
}

// إضافة كتاب جديد
export async function addBook(bookData) {
  const book = {
    title: bookData.title,
    author: bookData.author,
    description: bookData.description || "",
    category: bookData.category,

    // ملفات الكتاب في GridFS
    pdfFileId: bookData.pdfFileId,
    coverFileId: bookData.coverFileId,

    whatsapp: bookData.whatsapp || "",
    createdAt: new Date()
  };

  return await getBooksCollection().insertOne(book);
}

// تعديل بيانات كتاب منشور
export async function updateBook(bookId, updates) {
  const { ObjectId } = await import("mongodb");

  return await getBooksCollection().updateOne(
    { _id: new ObjectId(bookId) },
    {
      $set: {
        ...updates,
        updatedAt: new Date()
      }
    }
  );
}
// جلب كتاب واحد بواسطة المعرف
export async function getBookById(bookId) {
  const { ObjectId } = await import("mongodb");

  return await getBooksCollection().findOne({
    _id: new ObjectId(bookId)
  });
}
// حذف كتاب بواسطة المعرف
export async function deleteBook(bookId) {
  const { ObjectId } = await import("mongodb");

  return await getBooksCollection().deleteOne({
    _id: new ObjectId(bookId)
  });
}