import { MongoClient, GridFSBucket } from "mongodb";
import "dotenv/config";

const uri = process.env.MONGODB_URI;
const dbName = process.env.DB_NAME;

let client;
let db;
let gridFSBucket;
let connectionPromise;

export function connectDB() {
  if (db) return Promise.resolve(db);
  if (connectionPromise) return connectionPromise;

  if (!uri || !dbName) {
    return Promise.reject(new Error("MongoDB environment variables are missing"));
  }

  connectionPromise = (async () => {
    client = new MongoClient(uri, {
      maxPoolSize: 10,
      minPoolSize: 0,
      maxIdleTimeMS: 30000,
      serverSelectionTimeoutMS: 8000,
      connectTimeoutMS: 8000
    });
    await client.connect();

    db = client.db(dbName);
    gridFSBucket = new GridFSBucket(db, { bucketName: "libraryFiles" });

    console.log("MongoDB connected successfully");
    console.log("GridFS initialized successfully");
    return db;
  })().catch((error) => {
    connectionPromise = undefined;
    client = undefined;
    db = undefined;
    gridFSBucket = undefined;
    throw error;
  });

  return connectionPromise;
}

export function getDB() {
  if (!db) throw new Error("Database is not connected");
  return db;
}

export function getGridFS() {
  if (!gridFSBucket) throw new Error("GridFS is not initialized");
  return gridFSBucket;
}