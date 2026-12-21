(() => {
  "use strict";
  const featuredRoot = document.getElementById("occasions-featured");
  const miniRoot = document.getElementById("occasions-mini-grid");
  const listRoot = document.getElementById("occasions-list");
  const modal = document.getElementById("occasion-detail-backdrop");
  if ((!featuredRoot || !miniRoot) && !listRoot) return;

  const fallbackCover = "https://images.unsplash.com/photo-1511988617509-a57c8a288659?auto=format&fit=crop&w=1200&q=85";
  const dateText = value => {
    if (!value) return "";
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? "" : new Intl.DateTimeFormat("ar", { dateStyle: "long" }).format(date);
  };
  const coverUrl = event => event.coverFileId
    ? `/api/events/image/${encodeURIComponent(event.coverFileId)}`
    : fallbackCover;

  function openDetails(event) {
    if (!modal) return;
    const image = modal.querySelector("[data-event-image]");
    const title = modal.querySelector("[data-event-title]");
    const date = modal.querySelector("[data-event-date]");
    const message = modal.querySelector("[data-event-message]");
    const detail = modal.querySelector(".occasion-detail");
    detail.dataset.template = event.template || "literary";
    detail.style.setProperty("--event-accent", event.accentColor || "#c6a15b");
    image.src = coverUrl(event);
    image.alt = event.title;
    title.textContent = event.title;
    date.textContent = dateText(event.startDate);
    message.textContent = event.message || event.description || "";
    const gallery = modal.querySelector("[data-event-gallery]");
    gallery.replaceChildren();
    (event.galleryFileIds || []).forEach(id => {
      const photo = document.createElement("img");
      photo.src = `/api/events/image/${encodeURIComponent(id)}`;
      photo.alt = `صورة من مناسبة ${event.title}`;
      photo.loading = "lazy";
      photo.onerror = () => photo.remove();
      gallery.appendChild(photo);
    });
    modal.hidden = false;
    document.body.style.overflow = "hidden";
    modal.querySelector("button").focus();
  }

  function closeDetails() {
    if (!modal) return;
    modal.hidden = true;
    document.body.style.overflow = "";
  }

  function makeCard(event, featured = false) {
    const card = document.createElement(featured ? "article" : "article");
    card.className = featured ? "occasions-featured" : "occasion-mini-card";
    card.dataset.template = event.template || "literary";
    card.style.setProperty("--event-accent", event.accentColor || "#c6a15b");
    const image = document.createElement("img");
    image.src = coverUrl(event);
    image.alt = event.title;
    image.loading = "lazy";
    image.onerror = () => { image.src = fallbackCover; };
    const copy = document.createElement("div");
    copy.className = featured ? "occasions-featured-copy" : "occasion-mini-copy";
    const eyebrow = document.createElement("span");
    eyebrow.className = featured ? "occasion-eyebrow" : "occasion-status";
    eyebrow.textContent = `${dateText(event.startDate)} · ${event.category === "birthday" ? "عيد ميلاد" : event.category === "achievement" ? "إنجاز" : event.category === "holiday" ? "عيد وموسم" : event.category === "special" ? "مناسبة خاصة" : "ذكرى"}`;
    const heading = document.createElement("h3");
    heading.textContent = event.title;
    const description = document.createElement("p");
    description.textContent = event.description || "لحظة جميلة تستحق أن تبقى في الذاكرة.";
    const button = document.createElement("button");
    button.type = "button";
    button.className = featured ? "occasion-action" : "";
    button.textContent = featured ? "اكتشف الحكاية" : "اقرأ التفاصيل";
    button.addEventListener("click", () => openDetails(event));
    copy.append(eyebrow, heading, description, button);
    if (featured) {
      const media = document.createElement("div");
      media.className = "occasions-featured-media";
      media.appendChild(image);
      card.append(media, copy);
    } else {
      card.append(image, copy);
    }
    return card;
  }

  async function load() {
    try {
      const response = await fetch("/api/events", { headers: { Accept: "application/json" } });
      if (!response.ok) throw new Error("Events unavailable");
      const result = await response.json();
      const events = Array.isArray(result.data) ? result.data : [];
      if (featuredRoot) featuredRoot.replaceChildren();
      if (miniRoot) miniRoot.replaceChildren();
      if (listRoot) listRoot.replaceChildren();
      if (!events.length) {
        const empty = document.createElement("p");
        empty.className = "occasion-empty";
        empty.textContent = "ستظهر هنا المناسبات والذكريات التي تضيفها خديجة.";
        if (featuredRoot) featuredRoot.appendChild(empty);
        if (listRoot) listRoot.appendChild(empty.cloneNode(true));
        return;
      }
      const now = new Date();
      const activeOrUpcoming = events.filter(event => {
        const start = new Date(event.startDate);
        const end = event.endDate ? new Date(event.endDate) : start;
        return end >= new Date(now.getFullYear(), now.getMonth(), now.getDate());
      });
      activeOrUpcoming.sort((a, b) => new Date(a.startDate) - new Date(b.startDate));
      const featured = events.find(event => event.featured) || activeOrUpcoming[0] || events[0];
      if (featuredRoot) featuredRoot.appendChild(makeCard(featured, true));
      if (miniRoot) events.filter(event => event._id !== featured._id).slice(0, 2).forEach(event => {
        miniRoot.appendChild(makeCard(event));
      });
      if (listRoot) events.forEach(event => listRoot.appendChild(makeCard(event)));
    } catch (error) {
      console.error("Occasions loading failed:", error);
      if (featuredRoot) featuredRoot.textContent = "تعذر تحميل المناسبات حالياً.";
      if (listRoot) listRoot.textContent = "تعذر تحميل المناسبات حالياً.";
    }
  }

  if (modal) {
    modal.querySelector("[data-event-close]").addEventListener("click", closeDetails);
    modal.addEventListener("click", event => { if (event.target === modal) closeDetails(); });
    document.addEventListener("keydown", event => { if (event.key === "Escape" && !modal.hidden) closeDetails(); });
  }
  load();
})();
