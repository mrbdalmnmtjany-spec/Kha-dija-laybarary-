import { getDB } from "../config/database.js";
import { ObjectId } from "mongodb";

const collection = () => getDB().collection("events");

export async function getPublicEvents() {
  return collection()
    .find({ status: "published" })
    .sort({ featured: -1, startDate: -1, createdAt: -1 })
    .toArray();
}

export async function getAllEvents() {
  return collection()
    .find({})
    .sort({ startDate: -1, createdAt: -1 })
    .toArray();
}

export async function getEventById(id) {
  if (!ObjectId.isValid(id)) return null;
  return collection().findOne({ _id: new ObjectId(id) });
}

export async function createEvent(data) {
  if (data.featured === true) {
    await collection().updateMany({ featured: true }, { $set: { featured: false } });
  }
  const event = {
    title: data.title,
    description: data.description || "",
    message: data.message || "",
    category: data.category,
    template: data.template || "literary",
    accentColor: data.accentColor || "#c6a15b",
    startDate: new Date(data.startDate),
    endDate: data.endDate ? new Date(data.endDate) : null,
    status: data.status === "published" ? "published" : "draft",
    featured: data.featured === true,
    coverFileId: data.coverFileId || null,
    galleryFileIds: Array.isArray(data.galleryFileIds) ? data.galleryFileIds : [],
    createdAt: new Date(),
    updatedAt: new Date()
  };
  return collection().insertOne(event);
}

export async function updateEvent(id, updates) {
  if (!ObjectId.isValid(id)) return null;
  if (updates.featured === true) {
    await collection().updateMany({ _id: { $ne: new ObjectId(id) }, featured: true }, { $set: { featured: false } });
  }
  return collection().updateOne(
    { _id: new ObjectId(id) },
    { $set: { ...updates, updatedAt: new Date() } }
  );
}

export async function deleteEvent(id) {
  if (!ObjectId.isValid(id)) return null;
  return collection().deleteOne({ _id: new ObjectId(id) });
}
