(() => {
  "use strict";
  const openButton = document.getElementById("birthday-open");
  const letter = document.getElementById("birthday-letter");
  const closeButton = document.getElementById("birthday-letter-close");
  if (!openButton || !letter || !closeButton) return;
  let previousFocus = null;

  function celebrate() {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const colors = ["#d8b879", "#f5e8c9", "#8eaa8d", "#c98d78", "#ffffff"];
    for (let i = 0; i < 34; i += 1) {
      const piece = document.createElement("span");
      piece.className = "birthday-confetti";
      piece.style.left = Math.random() * 100 + "vw";
      piece.style.background = colors[i % colors.length];
      piece.style.borderRadius = i % 3 === 0 ? "50%" : "2px";
      piece.style.setProperty("--fall-time", (2.1 + Math.random() * 1.8) + "s");
      piece.style.setProperty("--drift", (Math.random() * 180 - 90) + "px");
      document.body.appendChild(piece);
      piece.addEventListener("animationend", () => piece.remove(), { once: true });
    }
  }

  function openLetter() {
    previousFocus = document.activeElement;
    letter.hidden = false;
    document.body.style.overflow = "hidden";
    closeButton.focus();
    celebrate();
  }

  function closeLetter() {
    letter.hidden = true;
    document.body.style.overflow = "";
    if (previousFocus && typeof previousFocus.focus === "function") previousFocus.focus();
  }

  openButton.addEventListener("click", openLetter);
  closeButton.addEventListener("click", closeLetter);
  letter.addEventListener("click", event => {
    if (event.target === letter) closeLetter();
  });
  document.addEventListener("keydown", event => {
    if (event.key === "Escape" && !letter.hidden) closeLetter();
  });
})();
