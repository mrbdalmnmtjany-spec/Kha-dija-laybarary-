import "dotenv/config";
import bcrypt from "bcryptjs";
import { connectDB, getDB } from "../config/database.js";

async function createAdmin() {
  try {
    await connectDB();

    const username = process.env.ADMIN_USERNAME;
    const password = process.env.ADMIN_PASSWORD;

    if (!username || !password) {
      throw new Error("Admin credentials are missing");
    }

    const passwordHash = await bcrypt.hash(password, 12);

    const admins = getDB().collection("admins");

    const result = await admins.updateOne(
      { username },
      {
        $setOnInsert: {
          username,
          passwordHash,
          createdAt: new Date()
        }
      },
      { upsert: true }
    );

    console.log(
      result.upsertedCount
        ? "Admin account created successfully!"
        : "Admin account already exists."
    );

    process.exit(0);
  } catch (error) {
    console.error("Admin setup failed:", error.message);
    process.exit(1);
  }
}

createAdmin();
