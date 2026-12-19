import express from "express";
import path from "node:path";
import { fileURLToPath } from "node:url";
import session from "express-session";
import MongoStore from "connect-mongo";
import "dotenv/config";
import authRouter from "./src/routes/auth.js";

import { connectDB } from "./src/config/database.js";
import booksRouter from "./src/routes/books.js";

const app = express();
const PORT = process.env.PORT || 3000;

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

if (!process.env.SESSION_SECRET) {
  throw new Error("SESSION_SECRET is missing");
}

if (process.env.NODE_ENV === "production") {
  app.set("trust proxy", 1);
}

app.use(express.json());

app.use(
  session({
    name: "khadija.sid",
    secret: process.env.SESSION_SECRET,
    resave: false,
    saveUninitialized: false,
    store: MongoStore.create({
      mongoUrl: process.env.MONGODB_URI,
      dbName: process.env.DB_NAME,
      collectionName: "sessions",
      ttl: 24 * 60 * 60
    }),
    cookie: {
      httpOnly: true,
      sameSite: "strict",
      secure: process.env.NODE_ENV === "production",
      maxAge: 24 * 60 * 60 * 1000
    }
  })
);
app.use("/api/auth", authRouter);
app.get("/admin.html", (req, res) => {
  if (!req.session.admin) {
    return res.redirect("/auth.html");
  }

  res.sendFile(path.join(__dirname, "public", "admin.html"));
});
app.use(express.static(path.join(__dirname, "public")));

app.use("/api/books", booksRouter);

app.get("/api/health", (req, res) => {
  res.json({
    status: "success",
    message: "Khadija Library server is running"
  });
});

async function startServer() {
  try {
    await connectDB();

    app.listen(PORT, "0.0.0.0", () => {
      console.log(`Khadija Library running on port ${PORT}`);
    });
  } catch (error) {
    console.error("Server startup failed:", error.message);
    process.exit(1);
  }
}

startServer();