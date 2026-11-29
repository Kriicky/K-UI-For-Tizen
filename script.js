/* UNKS8000 · Orbit — planetary TV UI (gradient / nature theme) */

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
    { id: "store",    name: "Store",    desc: "Apps & add-ons",
      svg: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><path d="M5 8h14l-1.2 12H6.2z"/><path d="M9 8V6a3 3 0 0 1 6 0v2"/></svg>' },
    { id: "settings", name: "Settings", desc: "Picture, sound & input",
      svg: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3M5 5l2.2 2.2M16.8 16.8L19 19M19 5l-2.2 2.2M7.2 16.8L5 19"/></svg>' },
  ];

  /* ---------- DOM refs ---------- */
  const orbit = document.getElementById("orbit");
  const sun = document.getElementById("sun");
  const ring = document.getElementById("orbit-ring");
  const infoIcon = document.getElementById("info-icon");
  const infoName = document.getElementById("info-name");
  const infoDesc = document.getElementById("info-desc");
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
  const STEP = 8 * (Math.PI / 180);   // radians between icons
  const YSCALE = 0.3;                // flatten the arc vertically
  let W = 0, H = 0, cx = 0, cy = 0, R = 0;

  const measure = () => {
    W = window.innerWidth;
    H = window.innerHeight;
    cx = -0.78 * W;
    cy = 0.5 * H;
    R = 1.1 * W;

    sun.style.left = cx + "px";
    sun.style.top = cy + "px";
    ring.style.left = (cx - R) + "px";
    ring.style.top = (cy - R * YSCALE) + "px";
    ring.style.width = (2 * R) + "px";
    ring.style.height = (2 * R * YSCALE) + "px";

    render();
  };

  /* ---------- State ---------- */
  let active = 0;
  let lock = false;

  const angleOf = (i) => i * STEP - active * STEP;

  const render = () => {
    icons.forEach((btn, i) => {
      const theta = angleOf(i);
      const x = cx + R * Math.cos(theta);
      const y = cy + R * Math.sin(theta) * YSCALE;
      const abs = Math.abs(theta);
      const scale = 1.15 - Math.min(0.6, (abs / (30 * Math.PI / 180)) * 0.6);
      const opacity = 1 - Math.min(0.62, (abs / (30 * Math.PI / 180)) * 0.62);
      btn.style.transform = `translate(${x}px, ${y}px) scale(${scale})`;
      btn.style.opacity = opacity;
      btn.style.zIndex = i === active ? 10 : Math.max(1, 9 - Math.round(abs / STEP));
      btn.classList.toggle("is-active", i === active);
    });
    const app = APPS[active];
    infoName.textContent = app.name;
    infoDesc.textContent = app.desc;
    infoIcon.innerHTML = app.svg;
  };

  const setActive = (i, select = false) => {
    const n = APPS.length;
    active = ((i % n) + n) % n;
    render();
    if (select) {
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

  window.addEventListener("resize", measure);


  /* ---------- Weather widget (location-based) ---------- */
  const weatherIcon = document.getElementById("weather-icon");
  const weatherTemp = document.getElementById("weather-temp");
  const weatherCond = document.getElementById("weather-cond");
  const weatherLoc = document.getElementById("weather-loc");

  const WMO = {
    0: ["☀️", "Clear"], 1: ["🌤️", "Mainly clear"], 2: ["⛅", "Partly cloudy"], 3: ["☁️", "Overcast"],
    45: ["🌫️", "Fog"], 48: ["🌫️", "Fog"],
    51: ["🌦️", "Drizzle"], 53: ["🌦️", "Drizzle"], 55: ["🌧️", "Drizzle"],
    56: ["🌧️", "Freezing drizzle"], 57: ["🌧️", "Freezing drizzle"],
    61: ["🌧️", "Rain"], 63: ["🌧️", "Rain"], 65: ["🌧️", "Rain"],
    66: ["🌧️", "Freezing rain"], 67: ["🌧️", "Freezing rain"],
    71: ["❄️", "Snow"], 73: ["❄️", "Snow"], 75: ["❄️", "Snow"], 77: ["❄️", "Snow"],
    80: ["🌦️", "Rain showers"], 81: ["🌦️", "Rain showers"], 82: ["🌧️", "Rain showers"],
    85: ["❄️", "Snow showers"], 86: ["❄️", "Snow showers"],
    95: ["⛈️", "Thunderstorm"], 96: ["⛈️", "Thunderstorm"], 99: ["⛈️", "Thunderstorm"],
  };

  const setWeatherError = (msg) => {
    weatherIcon.textContent = "🌡️";
    weatherTemp.textContent = "--°";
    weatherCond.textContent = msg;
    weatherLoc.textContent = "Location unavailable";
  };

  const loadWeather = (lat, lon) => {
    fetch(`https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current=temperature_2m,weather_code,wind_speed_10m&timezone=auto`)
      .then((r) => r.json())
      .then((d) => {
        const cur = d && d.current;
        if (!cur) throw new Error("no current");
        const [icon, label] = WMO[cur.weather_code] || ["🌡️", "Unknown"];
        weatherIcon.textContent = icon;
        weatherTemp.textContent = Math.round(cur.temperature_2m) + "°";
        weatherCond.textContent = label;
      })
      .catch(() => setWeatherError("Weather unavailable"));

    fetch(`https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${lat}&longitude=${lon}&localityLanguage=en`)
      .then((r) => r.json())
      .then((g) => {
        const parts = [g.locality || g.city, g.principalSubdivision || g.state].filter(Boolean);
        weatherLoc.textContent = parts.length ? parts.join(", ") : `${lat.toFixed(2)}, ${lon.toFixed(2)}`;
      })
      .catch(() => { weatherLoc.textContent = `${lat.toFixed(2)}, ${lon.toFixed(2)}`; });
  };

  if (navigator.geolocation) {
    navigator.geolocation.getCurrentPosition(
      (pos) => loadWeather(pos.coords.latitude, pos.coords.longitude),
      () => setWeatherError("Weather unavailable"),
      { timeout: 10000, maximumAge: 600000 }
    );
  } else {
    setWeatherError("Weather unavailable");
  }

  /* ---------- Init ---------- */
  measure();
})();
