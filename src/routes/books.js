
import express from "express";
import multer from "multer";
import { finished } from "node:stream/promises";
import { ObjectId } from "mongodb";

import { requireAdmin } from "../middleware/requireAdmin.js";
import { getGridFS } from "../config/database.js";

import {
    getAllBooks,
  getBookById,
  addBook,
  updateBook,
  deleteBook
} from "../models/Book.js";

const router = express.Router();

// عرض غلاف الكتاب من GridFS
router.get("/file/:id", async (req, res) => {
  try {
    if (!ObjectId.isValid(req.params.id)) {
      return res.status(400).send("Invalid file ID");
    }

    const bucket = getGridFS();
    const fileId = new ObjectId(req.params.id);

    const files = await bucket.find({ _id: fileId }).toArray();

    if (!files.length) {
      return res.status(404).send("File not found");
    }

    const file = files[0];
    const contentType = file.metadata?.contentType;

    if (!["image/jpeg", "image/png", "image/webp"].includes(contentType)) {
      return res.status(415).send("Unsupported image type");
    }

    res.set("Content-Type", contentType);
    res.set("Cache-Control", "public, max-age=86400");

    const stream = bucket.openDownloadStream(fileId);

    stream.on("error", () => {
      if (!res.headersSent) {
        res.status(500).end();
      } else {
        res.destroy();
      }
    });

    stream.pipe(res);

  } catch (error) {
    console.error("Cover retrieval failed:", error);

    if (!res.headersSent) {
      res.status(500).send("Failed to retrieve cover");
    }
  }
});

// إعداد رفع الملفات
const upload = multer({
  storage: multer.memoryStorage(),

  limits: {
    fileSize: 30 * 1024 * 1024
  },

  fileFilter(req, file, callback) {
    const allowedTypes = {
      pdf: ["application/pdf"],
      cover: ["image/jpeg", "image/png", "image/webp"]
    };

    if (
      file.fieldname === "pdf" &&
      allowedTypes.pdf.includes(file.mimetype)
    ) {
      return callback(null, true);
    }

    if (
      file.fieldname === "cover" &&
      allowedTypes.cover.includes(file.mimetype)
    ) {
      return callback(null, true);
    }

    callback(new Error("Invalid file type"));
  }
});

// جلب جميع الكتب
router.get("/", async (req, res) => {
  try {
    const books = await getAllBooks();

    res.json({
      status: "success",
      count: books.length,
      data: books
    });

  } catch (error) {
    console.error(error);

    res.status(500).json({
      status: "error",
      message: "Failed to retrieve books"
    });
  }
});

// حفظ ملف في GridFS
async function saveFile(file, filename) {
  const bucket = getGridFS();

  const stream = bucket.openUploadStream(filename, {
    metadata: {
      contentType: file.mimetype
    }
  });

  stream.end(file.buffer);

  await finished(stream);

  return stream.id;
}

// إضافة كتاب
router.post(
  "/",
  requireAdmin,
  upload.fields([
    { name: "pdf", maxCount: 1 },
    { name: "cover", maxCount: 1 }
  ]),
  async (req, res) => {
    const uploadedIds = [];

    try {
      const { title, author, category } = req.body;

      const pdf = req.files?.pdf?.[0];
      const cover = req.files?.cover?.[0];

      if (!title?.trim() || !author?.trim() || !category?.trim()) {
        return res.status(400).json({
          status: "error",
          message: "Title, author and category are required"
        });
      }

      if (!pdf || !cover) {
        return res.status(400).json({
          status: "error",
          message: "PDF and cover image are required"
        });
      }

      if (cover.size > 5 * 1024 * 1024) {
        return res.status(400).json({
          status: "error",
          message: "Cover image must not exceed 5 MB"
        });
      }

      const pdfFileId = await saveFile(pdf, pdf.originalname);
      uploadedIds.push(pdfFileId);

      const coverFileId = await saveFile(cover, cover.originalname);
      uploadedIds.push(coverFileId);

      const result = await addBook({
        title: title.trim(),
        author: author.trim(),
        category: category.trim(),
        description: req.body.description || "",
        pdfFileId,
        coverFileId
      });

      res.status(201).json({
        status: "success",
        message: "Book added successfully",
        bookId: result.insertedId
      });

    } catch (error) {
      console.error("Book upload failed:", error);

      const bucket = getGridFS();

      for (const id of uploadedIds) {
        try {
          await bucket.delete(id);
        } catch (deleteError) {
          console.error("File cleanup failed:", deleteError.message);
        }
      }

      res.status(500).json({
        status: "error",
        message: "Failed to upload book"
      });
    }
  }
);

// تعديل كتاب منشور
router.put(
  "/:id",
  requireAdmin,
  upload.fields([
    { name: "pdf", maxCount: 1 },
    { name: "cover", maxCount: 1 }
  ]),
  async (req, res) => {
    const uploadedIds = [];
    let databaseUpdated = false;

    try {
      const { id } = req.params;

      if (!ObjectId.isValid(id)) {
        return res.status(400).json({
          status: "error",
          message: "Invalid book ID"
        });
      }

      const oldBook = await getBookById(id);

      if (!oldBook) {
        return res.status(404).json({
          status: "error",
          message: "Book not found"
        });
      }

      const updates = {};

      for (const field of [
        "title",
        "author",
        "category",
        "description"
      ]) {
        if (req.body[field] !== undefined) {
          updates[field] = req.body[field].trim();
        }
      }

      const requiredFields = ["title", "author", "category"];

      for (const field of requiredFields) {
        const value = updates[field] ?? oldBook[field];

        if (typeof value !== "string" || !value.trim()) {
          return res.status(400).json({
            status: "error",
            message: `${field} is required`
          });
        }
      }

      const pdf = req.files?.pdf?.[0];
      const cover = req.files?.cover?.[0];

      if (cover && cover.size > 5 * 1024 * 1024) {
        return res.status(400).json({
          status: "error",
          message: "Cover image must not exceed 5 MB"
        });
      }

      if (pdf) {
        const pdfId = await saveFile(pdf, pdf.originalname);

        uploadedIds.push(pdfId);
        updates.pdfFileId = pdfId;
      }

      if (cover) {
        const coverId = await saveFile(cover, cover.originalname);

        uploadedIds.push(coverId);
        updates.coverFileId = coverId;
      }

      const result = await updateBook(id, updates);

      if (!result.matchedCount) {
        throw new Error("Book update failed");
      }

      // أصبحت الملفات الجديدة مرتبطة بالكتاب
      databaseUpdated = true;

      // حذف الملفات القديمة بصورة مستقلة
      const bucket = getGridFS();

      if (pdf && oldBook.pdfFileId) {
        try {
          await bucket.delete(oldBook.pdfFileId);
        } catch (error) {
          console.error("Old PDF deletion failed:", error.message);
        }
      }

      if (cover && oldBook.coverFileId) {
        try {
          await bucket.delete(oldBook.coverFileId);
        } catch (error) {
          console.error("Old cover deletion failed:", error.message);
        }
      }

      res.json({
        status: "success",
        message: "Book updated successfully"
      });

    } catch (error) {
      console.error("Book update failed:", error);

      // حذف الملفات الجديدة فقط إذا لم ينجح تحديث قاعدة البيانات
      if (!databaseUpdated) {
        const bucket = getGridFS();

        for (const fileId of uploadedIds) {
          try {
            await bucket.delete(fileId);
          } catch (cleanupError) {
            console.error(
              "File cleanup failed:",
              cleanupError.message
            );
          }
        }
      }

      res.status(500).json({
        status: "error",
        message: "Failed to update book"
      });
    }
  }
);

// حذف كتاب وملفاته
router.delete("/:id", requireAdmin, async (req, res) => {
  try {
    const { id } = req.params;

    if (!ObjectId.isValid(id)) {
      return res.status(400).json({
        status: "error",
        message: "Invalid book ID"
      });
    }

    // جلب بيانات الكتاب قبل الحذف
    const book = await getBookById(id);

    if (!book) {
      return res.status(404).json({
        status: "error",
        message: "Book not found"
      });
    }

    // حذف سجل الكتاب من قاعدة البيانات
    const result = await deleteBook(id);

    if (!result.deletedCount) {
      throw new Error("Book deletion failed");
    }

    // حذف ملفات الكتاب من GridFS
    const bucket = getGridFS();

    for (const fileId of [book.pdfFileId, book.coverFileId]) {
      if (!fileId) continue;

      try {
        await bucket.delete(
          new ObjectId(fileId)
        );
      } catch (error) {
        console.error("File deletion failed:", error.message);
      }
    }

    res.json({
      status: "success",
      message: "Book deleted successfully"
    });

  } catch (error) {
    console.error("Book deletion failed:", error);

    res.status(500).json({
      status: "error",
      message: "Failed to delete book"
    });
  }
});

// عرض ملف PDF داخل المتصفح مع دعم Range Requests
router.get("/pdf/:id", async (req, res) => {
  try {
    if (!ObjectId.isValid(req.params.id)) {
      return res.status(400).send("Invalid PDF ID");
    }

    const bucket = getGridFS();
    const fileId = new ObjectId(req.params.id);

    const files = await bucket.find({ _id: fileId }).toArray();

    if (!files.length) {
      return res.status(404).send("PDF not found");
    }

    const file = files[0];

    if (file.metadata?.contentType !== "application/pdf") {
    console.log("PDF file record:", JSON.stringify(file, null, 2));
      return res.status(415).send("Unsupported file type");
    }

    const fileSize = file.length;
    const range = req.headers.range;

    res.set({
      "Content-Type": "application/pdf",
      "Content-Disposition": "inline",
      "Accept-Ranges": "bytes",
      "Cache-Control": "public, max-age=3600"
    });

    let start = 0;
    let end = fileSize - 1;
    let statusCode = 200;

    if (range) {
      const match = range.match(/^bytes=(\d*)-(\d*)$/);

      if (!match || (!match[1] && !match[2])) {
        res.set("Content-Range", `bytes */${fileSize}`);
        return res.status(416).end();
      }

      if (!match[1]) {
        const suffixLength = Number(match[2]);

        if (!suffixLength || fileSize === 0) {
          res.set("Content-Range", `bytes */${fileSize}`);
          return res.status(416).end();
        }

        start = Math.max(fileSize - suffixLength, 0);
      } else {
        start = Number(match[1]);

        if (match[2]) {
          end = Number(match[2]);
        }
      }

      if (
        start >= fileSize ||
        end < start ||
        !Number.isSafeInteger(start) ||
        !Number.isSafeInteger(end)
      ) {
        res.set("Content-Range", `bytes */${fileSize}`);
        return res.status(416).end();
      }

      end = Math.min(end, fileSize - 1);
      statusCode = 206;

      res.set({
        "Content-Range": `bytes ${start}-${end}/${fileSize}`,
        "Content-Length": String(end - start + 1)
      });
    } else {
      res.set("Content-Length", String(fileSize));
    }

    const options = range ? { start, end: end + 1 } : {};

    res.status(statusCode);

    const stream = bucket.openDownloadStream(fileId, options);

    stream.on("error", (error) => {
      console.error("PDF stream failed:", error);

      if (!res.headersSent) {
        res.status(500).end();
      } else {
        res.destroy();
      }
    });

    stream.pipe(res);

  } catch (error) {
    console.error("PDF retrieval failed:", error);

    if (!res.headersSent) {
      res.status(500).send("Failed to retrieve PDF");
    }
  }
});

// معالجة أخطاء Multer
router.use((error, req, res, next) => {
  if (error instanceof multer.MulterError) {
    return res.status(400).json({
      status: "error",
      message: "File upload error: " + error.message
    });
  }

  if (error) {
    return res.status(400).json({
      status: "error",
      message: error.message
    });
  }

  next();
});

export default router;
