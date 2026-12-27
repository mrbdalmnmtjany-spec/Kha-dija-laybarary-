import express from "express";
import rateLimit from "express-rate-limit";
import { ObjectId } from "mongodb";
import { getDB } from "../config/database.js";
import { getBookById } from "../models/Book.js";
import { requireAdmin } from "../middleware/requireAdmin.js";

const router = express.Router();
const interactionLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 100,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  message: { status: "error", message: "طلبات كثيرة. حاول لاحقاً." }
});
router.use(interactionLimiter);

let indexesPromise;
function ensureIndexes() {
  if (!indexesPromise) {
    indexesPromise = Promise.all([
      getDB().collection("likes").createIndex({ bookId: 1, userId: 1 }, { unique: true }),
      getDB().collection("ratings").createIndex({ bookId: 1, userId: 1 }, { unique: true }),
      getDB().collection("comments").createIndex({ bookId: 1, createdAt: -1 })
    ]).catch((error) => {
      indexesPromise = undefined;
      throw error;
    });
  }
  return indexesPromise;
}

function validBookId(value) {
  return typeof value === "string" && ObjectId.isValid(value);
}

function requireAccount(req, res, next) {
  if (!req.session?.account?.id || !["user", "admin"].includes(req.session.account.role)) {
    return res.status(401).json({
      status: "error",
      message: "سجّل الدخول للمشاركة في التفاعل."
    });
  }
  next();
}

async function loadBook(req, res, next) {
  try {
    if (!validBookId(req.params.bookId)) {
      return res.status(400).json({ status: "error", message: "معرّف الكتاب غير صالح." });
    }
    const book = await getBookById(req.params.bookId);
    if (!book) {
      return res.status(404).json({ status: "error", message: "الكتاب غير موجود." });
    }
    req.book = book;
    await ensureIndexes();
    next();
  } catch (error) {
    next(error);
  }
}

// ملخص التفاعلات؛ القراءة متاحة للزوار.
router.get("/:bookId", loadBook, async (req, res, next) => {
  try {
    const db = getDB();
    const bookId = req.book._id;
    const userId = req.session?.account?.id || null;
    const [likes, rating, commentsCount, liked] = await Promise.all([
      db.collection("likes").countDocuments({ bookId }),
      db.collection("ratings").aggregate([
        { $match: { bookId } },
        { $group: { _id: null, average: { $avg: "$value" }, count: { $sum: 1 } } }
      ]).next(),
      db.collection("comments").countDocuments({ bookId }),
      userId ? db.collection("likes").findOne({ bookId, userId }) : null
    ]);
    res.json({
      status: "success",
      data: {
        likes,
        liked: Boolean(liked),
        ratingAverage: rating ? Number(rating.average.toFixed(1)) : 0,
        ratingCount: rating?.count || 0,
        commentsCount,
        canInteract: Boolean(userId)
      }
    });
  } catch (error) {
    next(error);
  }
});

// قائمة التعليقات؛ لا نعيد أي بيانات حساسة للحساب.
router.get("/:bookId/comments", loadBook, async (req, res, next) => {
  try {
    const comments = await getDB().collection("comments")
      .find({ bookId: req.book._id })
      .sort({ createdAt: -1 })
      .limit(50)
      .project({ username: 1, text: 1, createdAt: 1 })
      .toArray();
    res.json({ status: "success", data: comments });
  } catch (error) {
    next(error);
  }
});

router.put("/:bookId/like", requireAccount, loadBook, async (req, res, next) => {
  try {
    await getDB().collection("likes").updateOne(
      { bookId: req.book._id, userId: req.session.account.id },
      { $setOnInsert: {
        bookId: req.book._id,
        userId: req.session.account.id,
        createdAt: new Date()
      } },
      { upsert: true }
    );
    res.json({ status: "success", liked: true });
  } catch (error) {
    next(error);
  }
});

router.delete("/:bookId/like", requireAccount, loadBook, async (req, res, next) => {
  try {
    await getDB().collection("likes").deleteOne({
      bookId: req.book._id,
      userId: req.session.account.id
    });
    res.json({ status: "success", liked: false });
  } catch (error) {
    next(error);
  }
});

router.post("/:bookId/comments", requireAccount, loadBook, async (req, res, next) => {
  try {
    const text = typeof req.body?.text === "string" ? req.body.text.trim() : "";
    if (!text || text.length > 1000) {
      return res.status(400).json({
        status: "error",
        message: "اكتب تعليقاً من حرف واحد إلى 1000 حرف."
      });
    }
    const comment = {
      bookId: req.book._id,
      userId: req.session.account.id,
      username: String(req.session.account.username || "قارئ").slice(0, 30),
      text,
      createdAt: new Date()
    };
    const result = await getDB().collection("comments").insertOne(comment);
    res.status(201).json({
      status: "success",
      data: { _id: result.insertedId, username: comment.username, text, createdAt: comment.createdAt }
    });
  } catch (error) {
    next(error);
  }
});

router.delete("/:bookId/comments/:commentId", requireAdmin, loadBook, async (req, res, next) => {
  try {
    if (!ObjectId.isValid(req.params.commentId)) {
      return res.status(400).json({ status: "error", message: "معرّف التعليق غير صالح." });
    }
    const result = await getDB().collection("comments").deleteOne({
      _id: new ObjectId(req.params.commentId),
      bookId: req.book._id
    });
    if (!result.deletedCount) {
      return res.status(404).json({ status: "error", message: "التعليق غير موجود." });
    }
    res.json({ status: "success", message: "تم حذف التعليق." });
  } catch (error) {
    next(error);
  }
});

router.put("/:bookId/rating", requireAccount, loadBook, async (req, res, next) => {
  try {
    const value = req.body?.value;
    if (!Number.isInteger(value) || value < 1 || value > 5) {
      return res.status(400).json({ status: "error", message: "التقييم يجب أن يكون رقماً من 1 إلى 5." });
    }
    await getDB().collection("ratings").updateOne(
      { bookId: req.book._id, userId: req.session.account.id },
      { $set: { value, updatedAt: new Date() }, $setOnInsert: {
        bookId: req.book._id,
        userId: req.session.account.id,
        createdAt: new Date()
      } },
      { upsert: true }
    );
    res.json({ status: "success", value });
  } catch (error) {
    next(error);
  }
});

export default router;
