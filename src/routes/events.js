import express from "express";
import multer from "multer";
import { finished } from "node:stream/promises";
import { ObjectId } from "mongodb";
import { requireAdmin } from "../middleware/requireAdmin.js";
import { getDB, getGridFS } from "../config/database.js";
import {
  getPublicEvents,
  getAllEvents,
  getEventById,
  createEvent,
  updateEvent,
  deleteEvent
} from "../models/Event.js";

const router = express.Router();
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 8 * 1024 * 1024 },
  fileFilter(_req, file, callback) {
    const allowed = ["image/jpeg", "image/png", "image/webp"];
    callback(allowed.includes(file.mimetype) ? null : new Error("صيغة الصورة غير مدعومة."), allowed.includes(file.mimetype));
  }
});

function validImage(buffer, type) {
  if (type === "image/png") return buffer.subarray(0, 8).equals(Buffer.from([137,80,78,71,13,10,26,10]));
  if (type === "image/jpeg") return buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  if (type === "image/webp") return buffer.toString("ascii", 0, 4) === "RIFF" && buffer.toString("ascii", 8, 12) === "WEBP";
  return false;
}

function cleanEventInput(body) {
  const title = typeof body.title === "string" ? body.title.trim() : "";
  const category = typeof body.category === "string" ? body.category.trim() : "";
  const startDate = new Date(body.startDate);
  const endDate = body.endDate ? new Date(body.endDate) : null;
  if (!title || title.length > 120) throw new Error("أدخل عنواناً لا يتجاوز 120 حرفاً.");
  if (!category || !["birthday", "holiday", "special", "achievement", "memory"].includes(category)) throw new Error("نوع المناسبة غير صالح.");
  if (!body.startDate || Number.isNaN(startDate.getTime())) throw new Error("تاريخ البداية غير صالح.");
  if (endDate && (Number.isNaN(endDate.getTime()) || endDate < startDate)) throw new Error("تاريخ النهاية يجب ألا يسبق البداية.");
  const template = ["celebration", "literary", "achievement"].includes(body.template) ? body.template : "literary";
  const color = /^#[0-9a-fA-F]{6}$/.test(body.accentColor || "") ? body.accentColor : "#c6a15b";
  return {
    title,
    description: String(body.description || "").trim().slice(0, 1200),
    message: String(body.message || "").trim().slice(0, 5000),
    category,
    template,
    accentColor: color,
    startDate,
    endDate,
    status: body.status === "published" ? "published" : "draft",
    featured: body.featured === "true" || body.featured === true
  };
}

async function saveImage(file, purpose) {
  if (!file) return null;
  if (!validImage(file.buffer, file.mimetype)) throw new Error("محتوى الصورة لا يطابق نوع الملف.");
  const bucket = getGridFS();
  const stream = bucket.openUploadStream(file.originalname || "occasion-cover", {
    metadata: { contentType: file.mimetype, purpose }
  });
  stream.end(file.buffer);
  await finished(stream);
  return stream.id;
}

async function removeCover(id) {
  if (!id) return;
  try { await getGridFS().delete(new ObjectId(id)); } catch (error) {
    if (error.code !== "ENOENT") console.error("Occasion image cleanup failed:", error.message);
  }
}

router.get("/image/:id", async (req, res) => {
  try {
    if (!ObjectId.isValid(req.params.id)) return res.sendStatus(400);
    const bucket = getGridFS();
    const fileId = new ObjectId(req.params.id);
    const file = await bucket.find({ _id: fileId }).next();
    if (!file || !["occasion-cover", "occasion-gallery"].includes(file.metadata?.purpose)) return res.sendStatus(404);
    const type = file.metadata?.contentType;
    if (!["image/jpeg", "image/png", "image/webp"].includes(type)) return res.sendStatus(415);
    res.set({ "Content-Type": type, "Cache-Control": "public, max-age=86400", "X-Content-Type-Options": "nosniff" });
    bucket.openDownloadStream(fileId).on("error", () => res.destroy()).pipe(res);
  } catch (error) {
    console.error("Occasion image retrieval failed:", error.message);
    if (!res.headersSent) res.sendStatus(500);
  }
});

router.get("/", async (_req, res) => {
  try {
    const events = await getPublicEvents();
    res.json({ status: "success", count: events.length, data: events });
  } catch (error) {
    console.error("Public events retrieval failed:", error.message);
    res.status(500).json({ status: "error", message: "تعذر تحميل المناسبات." });
  }
});

router.get("/manage/all", requireAdmin, async (_req, res) => {
  try {
    const events = await getAllEvents();
    res.json({ status: "success", count: events.length, data: events });
  } catch (error) {
    res.status(500).json({ status: "error", message: "تعذر تحميل المناسبات." });
  }
});

router.post("/", requireAdmin, upload.fields([{ name: "cover", maxCount: 1 }, { name: "gallery", maxCount: 8 }]), async (req, res) => {
  const uploadedIds = [];
  try {
    const data = cleanEventInput(req.body);
    const cover = req.files?.cover?.[0];
    const gallery = req.files?.gallery || [];
    const coverFileId = cover ? await saveImage(cover, "occasion-cover") : null;
    if (coverFileId) uploadedIds.push(coverFileId);
    const galleryFileIds = [];
    for (const image of gallery) {
      const id = await saveImage(image, "occasion-gallery");
      uploadedIds.push(id);
      galleryFileIds.push(id);
    }
    const result = await createEvent({ ...data, coverFileId, galleryFileIds });
    res.status(201).json({ status: "success", id: result.insertedId.toString() });
  } catch (error) {
    for (const id of uploadedIds) await removeCover(id.toString());
    res.status(400).json({ status: "error", message: error.message || "تعذر إنشاء المناسبة." });
  }
});

router.put("/:id", requireAdmin, upload.fields([{ name: "cover", maxCount: 1 }, { name: "gallery", maxCount: 8 }]), async (req, res) => {
  const uploadedIds = [];
  try {
    const current = await getEventById(req.params.id);
    if (!current) return res.status(404).json({ status: "error", message: "المناسبة غير موجودة." });
    const data = cleanEventInput(req.body);
    const cover = req.files?.cover?.[0];
    const gallery = req.files?.gallery || [];
    if (cover) {
      data.coverFileId = await saveImage(cover, "occasion-cover");
      uploadedIds.push(data.coverFileId);
    }
    if (gallery.length) {
      data.galleryFileIds = [];
      for (const image of gallery) {
        const id = await saveImage(image, "occasion-gallery");
        uploadedIds.push(id);
        data.galleryFileIds.push(id);
      }
    }
    await updateEvent(req.params.id, data);
    if (cover && current.coverFileId) await removeCover(current.coverFileId.toString());
    if (gallery.length) {
      for (const oldId of current.galleryFileIds || []) await removeCover(oldId.toString());
    }
    res.json({ status: "success", message: "تم تحديث المناسبة." });
  } catch (error) {
    for (const id of uploadedIds) await removeCover(id.toString());
    res.status(400).json({ status: "error", message: error.message || "تعذر تحديث المناسبة." });
  }
});

router.delete("/:id", requireAdmin, async (req, res) => {
  try {
    const current = await getEventById(req.params.id);
    if (!current) return res.status(404).json({ status: "error", message: "المناسبة غير موجودة." });
    await deleteEvent(req.params.id);
    if (current.coverFileId) await removeCover(current.coverFileId.toString());
    for (const id of current.galleryFileIds || []) await removeCover(id.toString());
    res.json({ status: "success", message: "تم حذف المناسبة." });
  } catch (error) {
    res.status(500).json({ status: "error", message: "تعذر حذف المناسبة." });
  }
});

export default router;
