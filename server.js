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


app.post("/api/assistant", async (req, res) => {
  try {
    const message = typeof req.body?.message === "string" ? req.body.message.trim() : "";
    if (!message || message.length > 1200) {
      return res.status(400).json({ error: "اكتب رسالة لا تتجاوز 1200 حرف." });
    }
    if (!process.env.CLOUDFLARE_ACCOUNT_ID || !process.env.CLOUDFLARE_API_TOKEN) {
      return res.status(503).json({ error: "المساعد غير مفعّل حالياً. يلزم إعداد مفاتيح الخدمة." });
    }
    const response = await fetch(
      `https://api.cloudflare.com/client/v4/accounts/${process.env.CLOUDFLARE_ACCOUNT_ID}/ai/run/@cf/meta/llama-3.1-8b-instruct`,
      {
        method: "POST",
        headers: {
          "Authorization": `Bearer ${process.env.CLOUDFLARE_API_TOKEN}`,
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          messages: [
            {
              role: "system",
              content: "أنت رفيق خديجة، مساعد أدبي عربي داخل مكتبة خديجة. أجب بالعربية بوضوح واختصار، ساعد في فهم الأدب واختيار نوع القراءة وتلخيص الأفكار العامة. لا تدّع معرفة الكتب الموجودة أو محتوياتها ما لم يذكرها المستخدم. لا تختلق عناوين أو مؤلفين أو اقتباسات. لا تطلب كلمات مرور أو بيانات شخصية."
            },
            { role: "user", content: message }
          ],
          max_tokens: 450,
          temperature: 0.4
        })
      }
    );
    const data = await response.json();
    if (!response.ok || !data.success) {
      console.error("AI provider error:", data.errors || response.status);
      return res.status(502).json({ error: "تعذر الحصول على إجابة الآن. حاول لاحقاً." });
    }
    const answer = data.result?.response;
    if (typeof answer !== "string" || !answer.trim()) {
      return res.status(502).json({ error: "لم تصل إجابة صالحة. حاول مجدداً." });
    }
    res.json({ answer: answer.trim() });
  } catch (error) {
    console.error("Assistant error:", error.message);
    res.status(500).json({ error: "حدث خطأ أثناء تشغيل المساعد." });
  }
});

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