/* UNKS8000 Experimental UI — interactions */

(() => {
  "use strict";

  /* ---------- Clock ---------- */
  const clock = document.getElementById("clock");
  const tick = () => {
    const d = new Date();
    clock.textContent = d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  };
  tick();
  setInterval(tick, 10000);

  /* ---------- Toast ---------- */
  const toast = document.getElementById("toast");
  let toastTimer;
  const showToast = (msg) => {
    toast.textContent = msg;
    toast.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toast.classList.remove("show"), 2600);
  };

  /* ---------- Play / pause + progress ---------- */
  const btnPlay = document.getElementById("btn-play");
  const iconPlay = document.getElementById("icon-play");
  const iconPause = document.getElementById("icon-pause");
  const progressFill = document.getElementById("progress-fill");
  const featuredTime = document.querySelector(".featured-time");
  let playing = false;
  let progress = 32; // percent
  let elapsed = 24 * 60 + 17; // seconds
  const total = 102 * 60; // 1h 42m

  const fmt = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;

  const render = () => {
    progressFill.style.width = progress + "%";
    featuredTime.textContent = fmt(elapsed);
  };

  btnPlay.addEventListener("click", () => {
    playing = !playing;
    iconPlay.style.display = playing ? "none" : "block";
    iconPause.style.display = playing ? "block" : "none";
    showToast(playing ? "Playing · Midnight Circuit" : "Paused");
  });

  setInterval(() => {
    if (!playing) return;
    elapsed += 1;
    progress = Math.min(100, (elapsed / total) * 100);
    if (elapsed >= total) {
      playing = false;
      iconPlay.style.display = "block";
      iconPause.style.display = "none";
      showToast("Finished · Midnight Circuit");
    }
    render();
  }, 1000);
  render();

  /* ---------- Hero buttons ---------- */
  document.getElementById("btn-start").addEventListener("click", () => showToast("Session started — enjoy the show"));
  document.getElementById("btn-tour").addEventListener("click", () => showToast("Tour coming soon in this prototype"));

  /* ---------- Cards ---------- */
  document.querySelectorAll(".card").forEach((card) => {
    const activate = () => showToast(`${card.querySelector("h3").textContent} — prototype section`);
    card.addEventListener("click", activate);
    card.addEventListener("keydown", (e) => {
      if (e.key === "Enter" || e.key === " ") { e.preventDefault(); activate(); }
    });
  });

  /* ---------- Dock ---------- */
  const dockItems = [...document.querySelectorAll(".dock-item")];
  dockItems.forEach((item) => {
    item.addEventListener("click", () => {
      dockItems.forEach((i) => i.classList.remove("is-active"));
      item.classList.add("is-active");
      showToast(`${item.querySelector("span").textContent} — prototype section`);
    });
  });

  /* ---------- Featured card ---------- */
  document.getElementById("featured").addEventListener("click", (e) => {
    if (e.target.closest(".ctrl")) return;
    showToast("Featured content — prototype");
  });

  /* ---------- Remote / keyboard navigation ---------- */
  const focusables = () => [
    ...document.querySelectorAll(".topbar .status-pill, .btn, .featured, .card, .dock-item"),
  ].filter((el) => el.offsetParent !== null);

  document.addEventListener("keydown", (e) => {
    const keys = ["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Enter", " "];
    if (!keys.includes(e.key)) return;

    const items = focusables();
    const idx = items.indexOf(document.activeElement);

    if (e.key === "Enter" || e.key === " ") {
      if (document.activeElement && document.activeElement.click) {
        e.preventDefault();
        document.activeElement.click();
      }
      return;
    }

    e.preventDefault();
    let next = idx;
    if (e.key === "ArrowRight") next = idx < 0 ? 0 : Math.min(items.length - 1, idx + 1);
    if (e.key === "ArrowLeft") next = idx < 0 ? 0 : Math.max(0, idx - 1);
    if (e.key === "ArrowDown") next = idx < 0 ? 0 : Math.min(items.length - 1, idx + 2);
    if (e.key === "ArrowUp") next = idx < 0 ? 0 : Math.max(0, idx - 2);
    items[next] && items[next].focus();
  });

  /* ---------- Subtle parallax on mouse move ---------- */
  const aurora = document.querySelector(".aurora");
  window.addEventListener("mousemove", (e) => {
    const x = (e.clientX / window.innerWidth - 0.5) * 24;
    const y = (e.clientY / window.innerHeight - 0.5) * 24;
    aurora.style.transform = `translate(${x}px, ${y}px)`;
  }, { passive: true });
})();
