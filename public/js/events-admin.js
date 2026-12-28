(() => {
  "use strict";
  const form = document.getElementById("event-form");
  const list = document.getElementById("events-admin-list");
  const message = document.getElementById("events-admin-message");
  const submit = document.getElementById("event-submit");
  if (!form || !list) return;

  const field = id => document.getElementById(id);
  const show = (text, ok = false) => {
    message.textContent = text;
    message.dataset.state = ok ? "success" : "error";
  };
  const dateValue = value => value ? new Date(value).toISOString().slice(0, 10) : "";

  async function request(url, options = {}) {
    const response = await fetch(url, { credentials: "same-origin", ...options });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.message || "تعذر تنفيذ العملية.");
    return data;
  }

  function resetForm() {
    form.reset();
    field("event-id").value = "";
    field("event-submit").textContent = "حفظ المناسبة";
    field("event-cancel").hidden = true;
    field("event-color").value = "#c6a15b";
  }

  function editEvent(event) {
    field("event-id").value = event._id;
    field("event-title").value = event.title || "";
    field("event-category").value = event.category || "special";
    field("event-description").value = event.description || "";
    field("event-message").value = event.message || "";
    field("event-start").value = dateValue(event.startDate);
    field("event-end").value = dateValue(event.endDate);
    field("event-template").value = event.template || "literary";
    field("event-color").value = event.accentColor || "#c6a15b";
    field("event-status").value = event.status || "draft";
    field("event-featured").checked = event.featured === true;
    field("event-cover").value = "";
    field("event-gallery").value = "";
    field("event-submit").textContent = "حفظ التعديلات";
    field("event-cancel").hidden = false;
    form.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  async function loadEvents() {
    try {
      const data = await request("/api/events/manage/all");
      list.replaceChildren();
      const events = data.data || [];
      if (!events.length) {
        list.textContent = "لم تتم إضافة مناسبات بعد.";
        return;
      }
      events.forEach(event => {
        const card = document.createElement("article");
        card.className = "event-admin-card";
        const title = document.createElement("h3");
        title.textContent = event.title;
        const meta = document.createElement("p");
        meta.textContent = `${event.category} · ${dateValue(event.startDate)} · ${event.status === "published" ? "منشورة" : "مسودة"}`;
        const edit = document.createElement("button");
        edit.type = "button";
        edit.textContent = "تعديل";
        edit.addEventListener("click", () => editEvent(event));
        const remove = document.createElement("button");
        remove.type = "button";
        remove.textContent = "حذف";
        remove.addEventListener("click", async () => {
          if (!window.confirm(`حذف مناسبة "${event.title}"؟`)) return;
          remove.disabled = true;
          try {
            await request(`/api/events/${encodeURIComponent(event._id)}`, { method: "DELETE" });
            show("تم حذف المناسبة.", true);
            await loadEvents();
          } catch (error) {
            show(error.message);
            remove.disabled = false;
          }
        });
        card.append(title, meta, edit, remove);
        list.appendChild(card);
      });
    } catch (error) {
      list.textContent = error.message;
    }
  }

  form.addEventListener("submit", async event => {
    event.preventDefault();
    if (!form.reportValidity()) return;
    const id = field("event-id").value;
    const data = new FormData(form);
    data.set("featured", field("event-featured").checked ? "true" : "false");
    submit.disabled = true;
    show("جارٍ حفظ المناسبة...");
    try {
      await request(id ? `/api/events/${encodeURIComponent(id)}` : "/api/events", {
        method: id ? "PUT" : "POST",
        body: data
      });
      show(id ? "تم تحديث المناسبة." : "تمت إضافة المناسبة.", true);
      resetForm();
      await loadEvents();
    } catch (error) {
      show(error.message);
    } finally {
      submit.disabled = false;
    }
  });

  field("event-cancel").addEventListener("click", resetForm);
  field("event-auto-design").addEventListener("click", () => {
    const presets = {
      birthday: { template: "celebration", color: "#d6b66e" },
      holiday: { template: "celebration", color: "#b99a58" },
      special: { template: "literary", color: "#c89f9a" },
      achievement: { template: "achievement", color: "#b78b43" },
      memory: { template: "literary", color: "#9aab91" }
    };
    const preset = presets[field("event-category").value] || presets.memory;
    field("event-template").value = preset.template;
    field("event-color").value = preset.color;
    show("تم اقتراح قالب وألوان متناسقة. يمكنك تعديلها قبل الحفظ.", true);
  });
  loadEvents();
})();
