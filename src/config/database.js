import { MongoClient, GridFSBucket } from "mongodb";
import "dotenv/config";

const uri = process.env.MONGODB_URI;
const dbName = process.env.DB_NAME;

let client;
let db;
let gridFSBucket;

export async function connectDB() {
  if (!uri || !dbName) {
    throw new Error("MongoDB environment variables are missing");
  }

  client = new MongoClient(uri);
  await client.connect();

  db = client.db(dbName);

  gridFSBucket = new GridFSBucket(db, {
    bucketName: "libraryFiles"
  });

  console.log("MongoDB connected successfully");
  console.log("GridFS initialized successfully");

  return db;
}

export function getDB() {
  if (!db) {
    throw new Error("Database is not connected");
  }

  return db;
}

export function getGridFS() {
  if (!gridFSBucket) {
    throw new Error("GridFS is not initialized");
  }

  return gridFSBucket;
}