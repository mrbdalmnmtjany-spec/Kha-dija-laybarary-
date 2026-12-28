(() => {
  "use strict";

  const root = document.getElementById("kh-assistant");
  if (!root) return;

  const toggle = document.getElementById("kh-assistant-toggle");
  const panel = document.getElementById("kh-assistant-panel");
  const panelClose = document.getElementById("kh-panel-close");
  const form = document.getElementById("kh-assistant-form");
  const input = document.getElementById("kh-assistant-input");
  const messages = document.getElementById("kh-assistant-messages");
  const mascot = root.querySelector(".kh-mascot");
  const tipBubble = document.getElementById("kh-tip-bubble");
  const tipText = document.getElementById("kh-tip-text");
  const tipClose = document.getElementById("kh-tip-close");

  if (!toggle || !panel || !form || !input || !messages || !mascot) return;

  const tips = [
    "كيف حالك اليوم؟ هل من فكرة جميلة تستحق أن تتحول إلى كلمات؟",
    "لا تنتظر العبارة المثالية؛ اكتب الفكرة أولاً، ثم امنحها وقتاً لتتألّق.",
    "اقرأ بفضول، واكتب بصدق؛ فكل قراءة نافذة وكل كتابة أثر.",
    "جرّب وصف مشهد صغير اليوم: ضوء نافذة، صوت مطر، أو ذكرى عابرة.",
    "الفن يبدأ بالملاحظة؛ انتبه للتفاصيل التي يمرّ بها الآخرون سريعاً.",
    "احتفظ بدفتر للأفكار؛ قد تصبح خاطرة اليوم بذرة قصة غداً.",
    "اقرأ فقرة أعجبتك، ثم اسأل نفسك: ما الذي جعلها مؤثرة؟",
    "لا تقارن بدايتك بنص مكتمل؛ دع أسلوبك ينمو بالممارسة والقراءة."
  ];
  let tipIndex = 0;
  let tipHideTimer = null;
  let guideRemoveTimer = null;
  let currentHint = null;
  let lastGuideTarget = null;

  function showTip() {
    if (!tipBubble || !tipText || !panel.hidden) return;
    tipText.textContent = tips[tipIndex % tips.length];
    tipIndex += 1;
    tipBubble.hidden = false;
    clearTimeout(tipHideTimer);
    tipHideTimer = setTimeout(() => { tipBubble.hidden = true; }, 9500);
  }

  function addMessage(text, isUser = false) {
    const node = document.createElement("p");
    node.className = "kh-assistant-bubble" + (isUser ? " user" : "");
    node.textContent = text;
    messages.appendChild(node);
    messages.scrollTop = messages.scrollHeight;
    return node;
  }

  function openPanel() {
    panel.hidden = false;
    toggle.setAttribute("aria-expanded", "true");
    if (tipBubble) tipBubble.hidden = true;
    input.focus();
  }

  function closePanel() {
    panel.hidden = true;
    toggle.setAttribute("aria-expanded", "false");
    toggle.focus();
  }

  toggle.addEventListener("click", () => {
    if (panel.hidden) openPanel();
    else closePanel();
  });
  if (panelClose) panelClose.addEventListener("click", closePanel);
  if (tipClose) tipClose.addEventListener("click", () => { tipBubble.hidden = true; });

  function normalizeArabic(value) {
    return value
      .toLowerCase()
      .replace(/[\u064B-\u065F\u0670]/g, "")
      .replace(/[أإآ]/g, "ا")
      .replace(/ة/g, "ه")
      .replace(/ى/g, "ي")
      .replace(/[؟?!،,.:؛]/g, " ")
      .replace(/\s+/g, " ")
      .trim();
  }

  function findGuideTarget(message) {
    const text = normalizeArabic(message);
    const has = (...words) => words.some(word => text.includes(normalizeArabic(word)));

    if (has("مناسبه", "مناسبات", "المناسبات", "ذكرى", "ذكريات", "عيد", "اعياد", "العام الجديد", "فعاليه", "فعاليات")) {
      return { id: "occasions", title: "قسم المناسبات والذكريات", prompt: "هنا تجد المناسبات المنشورة وحكاياتها وتواريخها." };
    }
    if (has("عن خديجة", "من هي خديجة", "عن المكتبة", "نبذة عن", "من نحن", "هدف المكتبة")) {
      return { id: "about", title: "عن مكتبة خديجة", prompt: "هنا تتعرّف إلى حكاية المكتبة ورسالتها." };
    }
    if (has("انشر كتابي", "نشر كتاب", "انا كاتب", "أنا كاتب", "اريد نشر", "أريد نشر", "طلب كتاب", "اطلب كتاب", "اقتراح كتاب")) {
      return { id: "writing", title: "طلبات الكتب والكتّاب", prompt: "هنا تجد خيارات التواصل وطلبات الكتب ونشر المؤلفات." };
    }
    if (has("تصنيف", "التصنيفات", "الشعر", "رواية", "الروايات", "خواطر", "الفكر", "الثقافه", "التنميه")) {
      return { id: "categories", title: "تصنيفات المكتبة", prompt: "اختر التصنيف الذي يناسب ذائقتك الأدبية." };
    }
    if (has("كتاب", "كتب", "مؤلف", "المؤلفات", "الكتب", "ابحث عن", "قائمة الكتب", "اسماء الكتب", "أسماء الكتب", "اقرا", "أقرأ")) {
      return { id: "books", title: "قسم المؤلفات", prompt: "هنا تظهر الكتب المتاحة. يمكنك البحث بالعنوان أو اسم المؤلف." };
    }
    if (has("الرئيسيه", "الصفحه الرئيسيه", "بدايه الموقع", "الاعلى")) {
      return { id: "home", title: "الصفحة الرئيسية", prompt: "عدنا إلى بداية المكتبة." };
    }
    return null;
  }

  function guideToSection(guide) {
    const target = document.getElementById(guide.id);
    if (!target) return;

    if (currentHint) currentHint.remove();
    if (lastGuideTarget) lastGuideTarget.classList.remove("kh-guide-highlight");
    clearTimeout(guideRemoveTimer);

    target.classList.add("kh-guide-highlight");
    lastGuideTarget = target;
    mascot.classList.add("is-pointing");
    setTimeout(() => mascot.classList.remove("is-pointing"), 3200);

    const hint = document.createElement("div");
    hint.className = "kh-guide-hint";
    const copy = document.createElement("span");
    copy.textContent = guide.title + " — " + guide.prompt;
    const action = document.createElement("button");
    action.type = "button";
    action.textContent = "اضغط هنا";
    action.addEventListener("click", () => {
      if (guide.id === "books") {
        const search = document.getElementById("book-search");
        if (search) search.focus({ preventScroll: true });
      } else {
        const firstLink = target.querySelector("a");
        if (firstLink) firstLink.focus({ preventScroll: true });
      }
      target.scrollIntoView({ behavior: "smooth", block: "center" });
    });
    hint.append(copy, action);
    target.prepend(hint);
    currentHint = hint;

    target.scrollIntoView({ behavior: "smooth", block: "center" });
    guideRemoveTimer = setTimeout(() => {
      target.classList.remove("kh-guide-highlight");
      if (currentHint === hint) {
        hint.remove();
        currentHint = null;
      }
    }, 14000);
  }

  form.addEventListener("submit", async event => {
    event.preventDefault();
    const message = input.value.trim();
    if (!message) return;

    addMessage(message, true);
    input.value = "";
    input.disabled = true;
    const pending = addMessage("دعني أبحث لك بين صفحات المكتبة...");

    const guide = findGuideTarget(message);
    if (guide) guideToSection(guide);

    try {
      const response = await fetch("/api/assistant", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message })
      });
      const data = await response.json();
      pending.textContent = response.ok
        ? data.answer
        : (data.error || "تعذر الحصول على إجابة الآن.");
    } catch (error) {
      pending.textContent = "تعذر الاتصال بالمساعد. تحقق من الشبكة وحاول مجدداً.";
    } finally {
      input.disabled = false;
      input.focus();
      messages.scrollTop = messages.scrollHeight;
    }
  });

  // ومضات أدبية قصيرة تظهر بالتناوب دون فتح نافذة المحادثة تلقائياً.
  setTimeout(showTip, 4200);
  setInterval(showTip, 26000);
})();