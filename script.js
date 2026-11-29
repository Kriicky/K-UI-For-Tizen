/* UNKS8000 · Orbit — planetary TV UI */

(() => {
  "use strict";

  /* ---------- App data ---------- */
  const APPS = [
    { id: "home",     name: "Home",     desc: "Your home base",
      svg: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><path d="M4 11l8-7 8 7v9a1 1 0 0 1-1 1h-5v-6h-4v6H5a1 1 0 0 1-1-1z"/></svg>' },
    { id: "apps",     name: "Apps",     desc: "All installed apps",
      svg: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="4" y="4" width="7" height="7" rx="1.6"/><rect x="13" y="4" width="7" height="7" rx="1.6"/><rect x="4" y="13" width="7" height="7" rx="1.6"/><rect x="13" y="13" width="7" height="7" rx="1.6"/></svg>' },
    { id: "jellyfin", name: "Jellyfin", desc: "Your media library",
      svg: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M5 4h9a4 4 0 0 1 4 4v2a4 4 0 0 1-4 4h-1"/><path d="M9 20h6"/><circle cx="12" cy="12" r="2.4" fill="currentColor" stroke="none"/></svg>' },
    { id: "inputs",   name: "Inputs",   desc: "Sources & devices",
      svg: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="7" width="12" height="10" rx="2"/><path d="M15 11h4l2 2v2l-2 2h-4"/><circle cx="7" cy="12" r="1.4" fill="currentColor" stroke="none"/></svg>' },
    { id: "youtube",  name: "YouTube",  desc: "Watch & subscribe",
      svg: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><rect x="3" y="6" width="18" height="12" rx="3.5"/><path d="M10.5 9.5l4.5 2.5-4.5 2.5z" fill="currentColor" stroke="none"/></svg>' },
    { id: "browser",  name: "Browser",  desc: "Web on the big screen",
      svg: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><circle cx="12" cy="12" r="8.5"/><path d="M3.5 12h17M12 3.5c2.5 2.3 3.8 5.2 3.8 8.5s-1.3 6.2-3.8 8.5c-2.5-2.3-3.8-5.2-3.8-8.5s1.3-6.2 3.8-8.5z"/></svg>' },
    { id: "media",    name: "Media",    desc: "Movies & shows",
      svg: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><rect x="3" y="5" width="18" height="14" rx="2.5"/><path d="M3 9h18M7 5v4M17 5v4"/><path d="M10.5 12.5l4 2.5-4 2.5z" fill="currentColor" stroke="none"/></svg>' },
    { id: "music",    name: "Music",    desc: "Your soundtrack",
      svg: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M9 18V6l10-2v11"/><circle cx="6.5" cy="18" r="2.5"/><circle cx="16.5" cy="15" r="2.5"/></svg>' },
    { id: "photos",   name: "Photos",   desc: "Memories & albums",
      svg: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><rect x="3" y="4" width="18" height="16" rx="2.5"/><circle cx="9" cy="10" r="1.8"/><path d="M21 16l-5-5-8 8"/></svg>' },
    { id: "store",    name: "Store",    desc: "Apps & add-ons",
      svg: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><path d="M5 8h14l-1.2 12H6.2z"/><path d="M9 8V6a3 3 0 0 1 6 0v2"/></svg>' },
    { id: "weather",  name: "Weather",  desc: "Forecast & radar",
      svg: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3.4"/><path d="M12 2.5v2.5M12 19v2.5M2.5 12H5M19 12h2.5M5 5l1.8 1.8M17.2 17.2L19 19M19 5l-1.8 1.8M6.8 17.2L5 19"/></svg>' },
    { id: "settings", name: "Settings", desc: "Picture, sound & input",
      svg: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3M5 5l2.2 2.2M16.8 16.8L19 19M19 5l-2.2 2.2M7.2 16.8L5 19"/></svg>' },
  ];

  /* ---------- DOM refs ---------- */
  const orbit = document.getElementById("orbit");
  const stars = document.getElementById("stars");
  const sun = document.getElementById("sun");
  const ring = document.getElementById("orbit-ring");
  const activeName = document.getElementById("active-name");
  const activeDesc = document.getElementById("active-desc");
  const toast = document.getElementById("toast");
  const clock = document.getElementById("clock");

  /* ---------- Clock ---------- */
  const tick = () => {
    const d = new Date();
    clock.textContent = d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  };
  tick();
  setInterval(tick, 10000);

  /* ---------- Toast ---------- */
  let toastTimer;
  const showToast = (msg) => {
    toast.textContent = msg;
    toast.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toast.classList.remove("show"), 2400);
  };

  /* ---------- Stars ---------- */
  const makeStars = () => {
    stars.innerHTML = "";
    const count = Math.round((window.innerWidth * window.innerHeight) / 14000);
    for (let i = 0; i < count; i++) {
      const s = document.createElement("div");
      s.className = "star";
      const size = Math.random() * 2 + 0.6;
      s.style.width = s.style.height = size + "px";
      s.style.left = Math.random() * 100 + "%";
      s.style.top = Math.random() * 100 + "%";
      s.style.setProperty("--o", (Math.random() * 0.7 + 0.3).toFixed(2));
      s.style.setProperty("--dur", (Math.random() * 4 + 2).toFixed(1) + "s");
      s.style.animationDelay = (Math.random() * 4).toFixed(1) + "s";
      stars.appendChild(s);
    }
  };

  /* ---------- Build icons ---------- */
  const icons = APPS.map((app, i) => {
    const btn = document.createElement("button");
    btn.className = "app-icon";
    btn.setAttribute("role", "listitem");
    btn.setAttribute("aria-label", app.name);
    btn.innerHTML = app.svg;
    btn.addEventListener("click", () => {
      setActive(i, true);
      showToast(`Opening ${app.name}`);
    });
    orbit.appendChild(btn);
    return btn;
  });

  /* ---------- Geometry ---------- */
  const STEP = 6.5 * (Math.PI / 180); // radians between icons
  let W = 0, H = 0, cx = 0, cy = 0, R = 0;

  const measure = () => {
    W = window.innerWidth;
    H = window.innerHeight;
    cx = -0.12 * W;
    cy = 0.5 * H;
    R = 0.75 * W;

    // sun + ring
    sun.style.left = cx + "px";
    sun.style.top = cy + "px";
    ring.style.left = (cx - R) + "px";
    ring.style.top = (cy - R) + "px";
    ring.style.width = ring.style.height = (2 * R) + "px";

    render();
  };

  /* ---------- State ---------- */
  let active = 0;
  let lock = false;

  const angleOf = (i) => i * STEP - active * STEP; // current angle of icon i

  const render = () => {
    icons.forEach((btn, i) => {
      const theta = angleOf(i);
      const x = cx + R * Math.cos(theta);
      const y = cy + R * Math.sin(theta);
      const abs = Math.abs(theta);
      const scale = 1 - Math.min(0.5, (abs / (50 * Math.PI / 180)) * 0.5);
      const opacity = 1 - Math.min(0.65, (abs / (45 * Math.PI / 180)) * 0.65);
      btn.style.transform = `translate(${x}px, ${y}px) scale(${scale})`;
      btn.style.opacity = opacity;
      btn.style.zIndex = i === active ? 10 : 1;
      btn.classList.toggle("is-active", i === active);
    });
    const app = APPS[active];
    activeName.textContent = app.name;
    activeDesc.textContent = app.desc;
    const ax = cx + R * Math.cos(angleOf(active));
    document.getElementById("active-label").style.left = ax + "px";
  };

  const setActive = (i, select = false) => {
    const n = APPS.length;
    active = ((i % n) + n) % n;
    render();
    if (select) {
      // keep focus on the active icon for keyboard users
      icons[active].focus({ preventScroll: true });
    }
  };

  const step = (dir) => {
    if (lock) return;
    lock = true;
    setTimeout(() => (lock = false), 320);
    setActive(active + dir);
  };

  /* ---------- Input ---------- */
  window.addEventListener("wheel", (e) => {
    e.preventDefault();
    step(e.deltaY > 0 ? 1 : -1);
  }, { passive: false });

  window.addEventListener("keydown", (e) => {
    if (e.key === "ArrowDown" || e.key === "ArrowRight") { e.preventDefault(); step(1); }
    else if (e.key === "ArrowUp" || e.key === "ArrowLeft") { e.preventDefault(); step(-1); }
    else if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      const app = APPS[active];
      showToast(`Opening ${app.name}`);
    }
  });

  window.addEventListener("resize", () => { makeStars(); measure(); });

  /* ---------- Init ---------- */
  makeStars();
  measure();
})();
