import express from "express";
import path from "node:path";
import { fileURLToPath } from "node:url";
import session from "express-session";
import MongoStore from "connect-mongo";
import "dotenv/config";
import authRouter from "./src/routes/auth.js";

import { connectDB } from "./src/config/database.js";
import booksRouter from "./src/routes/books.js";
import eventsRouter from "./src/routes/events.js";
import interactionsRouter from "./src/routes/interactions.js";
import { getAllBooks } from "./src/models/Book.js";
import { getPublicEvents } from "./src/models/Event.js";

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
app.use("/api/events", eventsRouter);
app.use("/api/interactions", interactionsRouter);


app.post("/api/assistant", async (req, res) => {
  try {
    const message = typeof req.body?.message === "string" ? req.body.message.trim() : "";
    if (!message || message.length > 1200) {
      return res.status(400).json({ error: "اكتب رسالة لا تتجاوز 1200 حرف." });
    }

    if (!process.env.CLOUDFLARE_ACCOUNT_ID || !process.env.CLOUDFLARE_API_TOKEN) {
      return res.status(503).json({ error: "المساعد غير مفعّل حالياً. راجع إعدادات الخدمة." });
    }

    // جلب فهرس المكتبة مباشرة من MongoDB حتى تكون أسماء الكتب محدثة دائماً.
    const [books, publicEvents] = await Promise.all([getAllBooks(), getPublicEvents()]);
    const catalogue = books.map((book, index) => ({
      number: index + 1,
      title: String(book.title || "").slice(0, 180),
      author: String(book.author || "").slice(0, 120),
      category: String(book.category || "").slice(0, 100),
      description: String(book.description || "").slice(0, 260)
    })).filter(book => book.title);

    const selectedCatalogue = [];
    let catalogueLength = 2;
    for (const book of catalogue) {
      const entryLength = JSON.stringify(book).length + (selectedCatalogue.length ? 1 : 0);
      if (catalogueLength + entryLength > 24000) break;
      selectedCatalogue.push(book);
      catalogueLength += entryLength;
    }
    const safeCatalogue = JSON.stringify(selectedCatalogue);
    const catalogueIsPartial = selectedCatalogue.length < catalogue.length;

    const eventCatalogue = publicEvents.map((event, index) => ({
      number: index + 1,
      title: String(event.title || "").slice(0, 180),
      category: String(event.category || "").slice(0, 60),
      description: String(event.description || "").slice(0, 400),
      message: String(event.message || "").slice(0, 900),
      startDate: event.startDate instanceof Date ? event.startDate.toISOString().slice(0, 10) : String(event.startDate || "").slice(0, 10),
      endDate: event.endDate ? (event.endDate instanceof Date ? event.endDate.toISOString().slice(0, 10) : String(event.endDate).slice(0, 10)) : null,
      featured: event.featured === true
    })).filter(event => event.title);
    const safeEvents = JSON.stringify(eventCatalogue);

    const systemPrompt = `أنت "رفيق خديجة"، مثقف كتب وأديب ومساعد مكتبة خديجة.
مجال عملك: الكتب والأدب والروايات والشعر واللغة والقراءة والكتابة الإبداعية، إضافة إلى مناسبات مكتبة خديجة وذكرياتها وفعالياتها المنشورة.
أجب عن أسئلة المناسبات مثل: ما المناسبات القادمة؟ ما المناسبة الحالية؟ متى تبدأ وتنتهي؟ وما تفاصيلها ورسائلها؟ استخدم حصراً بيانات المناسبات المنشورة المرفقة أدناه، ولا تكشف المسودات ولا تخترع مناسبة أو تاريخاً أو فعالية.
إذا سأل المستخدم عن مناسبة غير موجودة في البيانات المنشورة، قل إنها غير مدرجة حالياً في المناسبات المنشورة، ويمكنه مراجعة قسم المناسبات أو سؤال الإدارة.
إذا سألك المستخدم عن موضوع خارج هذه المجالات، اعتذر باختصار ووجّهه إلى الكتب أو الأدب أو مناسبات المكتبة. لا تجب عن البرمجة أو السياسة أو الطب أو الرياضة أو الأخبار العامة.
اكتب بالعربية الفصيحة السلسة، بأسلوب أديب مثقف، مع إجابات دقيقة ومنظمة وغير متكلفة.
يمكنك شرح المدارس الأدبية والمفاهيم والأساليب وتحليل النصوص التي يرسلها المستخدم، مع التمييز بين الرأي والحقيقة.
قاعدة صارمة لفهرس المكتبة: لا تذكر أن كتاباً موجود في مكتبة خديجة إلا إذا ظهر اسمه حرفياً في الفهرس أدناه. لا تخترع أسماء كتب أو مؤلفين أو أوصافاً أو محتويات. إذا لم تجد الكتاب، قل بوضوح إنه غير موجود في الفهرس الحالي.
إذا سُئلت عن كتاب موجود في الفهرس ولم تتوفر تفاصيل كافية عنه، اذكر البيانات المتاحة فقط ولا تخترع ملخصاً لمحتواه.
لا تدّع أنك قرأت ملف PDF أو محتوى كتاب كامل لم يُقدّم لك.
لا تطلب بيانات شخصية أو كلمات مرور أو رموز وصول.
فهرس الكتب الحالي في مكتبة خديجة (مصدره قاعدة البيانات):
${safeCatalogue}
عدد الكتب المسجلة: ${catalogue.length}.
المناسبات المنشورة في مكتبة خديجة (مصدرها قاعدة البيانات، ولا تشمل المسودات):
${safeEvents}
عدد المناسبات المنشورة: ${eventCatalogue.length}.`;

    const response = await fetch(
      `https://api.cloudflare.com/client/v4/accounts/${process.env.CLOUDFLARE_ACCOUNT_ID}/ai/run/@cf/zai-org/glm-4.7-flash`,
      {
        method: "POST",
        headers: {
          "Authorization": `Bearer ${process.env.CLOUDFLARE_API_TOKEN}`,
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          messages: [
            { role: "system", content: systemPrompt },
            { role: "user", content: message }
          ],
          max_tokens: 700,
          temperature: 0.45,
          chat_template_kwargs: { enable_thinking: false }
        }),
        signal: AbortSignal.timeout(45000)
      }
    );

    const data = await response.json();
    if (!response.ok || !data.success) {
      console.error("Cloudflare Workers AI error:", data.errors || response.status);
      return res.status(502).json({ error: "تعذر الحصول على إجابة الآن. حاول لاحقاً." });
    }

    const result = data.result || {};
    const answer = result.response || result.choices?.[0]?.message?.content || result.output_text;
    if (typeof answer !== "string" || !answer.trim()) {
      console.error("Unexpected Workers AI response shape:", Object.keys(result));
      return res.status(502).json({ error: "لم تصل إجابة نصية صالحة. حاول مجدداً." });
    }

    res.json({ answer: answer.trim(), model: "@cf/zai-org/glm-4.7-flash" });
  } catch (error) {
    console.error("Assistant error:", error.message);
    const status = error.name === "TimeoutError" ? 504 : 500;
    res.status(status).json({
      error: status === 504 ? "استغرق الرد وقتاً طويلاً. حاول مجدداً." : "حدث خطأ أثناء تشغيل المساعد."
    });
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