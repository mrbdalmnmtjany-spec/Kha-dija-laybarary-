import { MongoClient } from "mongodb";
import "dotenv/config";

const uri = process.env.MONGODB_URI;
const dbName = process.env.DB_NAME;

if (!uri || !dbName) {
  throw new Error("MONGODB_URI and DB_NAME are required.");
}

const client = new MongoClient(uri, {
  serverSelectionTimeoutMS: 10000,
  connectTimeoutMS: 10000
});

try {
  await client.connect();
  const db = client.db(dbName);

  await db.collection("likes").createIndex(
    { bookId: 1, userId: 1 },
    { unique: true, name: "uniq_like_per_user_book" }
  );
  await db.collection("ratings").createIndex(
    { bookId: 1, userId: 1 },
    { unique: true, name: "uniq_rating_per_user_book" }
  );
  await db.collection("comments").createIndex(
    { bookId: 1, createdAt: -1 },
    { name: "comments_by_book_recent" }
  );

  console.log("Book interaction indexes created or already exist.");
} catch (error) {
  console.error("Interaction index migration failed:", error.message);
  process.exitCode = 1;
} finally {
  await client.close();
}
