/* K-UI — orbit launcher for Samsung Tizen TVs (2016+).
 *
 * Written in plain ES5 for the UNKS8000's old WebKit engine: no arrow
 * functions, let/const, template strings, Promises, fetch or el.animate().
 * Runs unchanged in a desktop browser as a preview, where app launches are
 * simulated.
 */
(function () {
  "use strict";

  var CFG = window.KROOT_CONFIG || {};

  /* ================= Helpers ================= */
  var isTizen = typeof window.tizen !== "undefined" && !!window.tizen.application;
  var reduceMotion = !!(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches);

  var raf = window.requestAnimationFrame || window.webkitRequestAnimationFrame ||
    function (cb) { return setTimeout(function () { cb(now()); }, 16); };
  function now() { return window.performance && performance.now ? performance.now() : Date.now(); }
  function $(id) { return document.getElementById(id); }
  function mod(a, n) { return ((a % n) + n) % n; }
  function setTransform(el, v) { el.style.webkitTransform = v; el.style.transform = v; }
  function toggleClass(el, cls, on) { if (on) el.classList.add(cls); else el.classList.remove(cls); }
  function escapeHtml(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function clone(o) { return JSON.parse(JSON.stringify(o)); }
  function load(key, def) {
    try { var v = JSON.parse(localStorage.getItem(key)); return v == null ? def : v; } catch (e) { return def; }
  }
  function save(key, v) {
    try { if (v == null) localStorage.removeItem(key); else localStorage.setItem(key, JSON.stringify(v)); } catch (e) { /* ignore */ }
  }

  /* ================= Settings =================
     Defaults come from config.js; anything changed in Customize is saved on
     the TV and wins. */
  var DEFAULTS = {
    theme: CFG.theme || "sunset",
    wallpaper: CFG.wallpaper || "none",
    dim: 25,
    accent: "app",
    glow: true,
    ring: true,
    stars: true,
    clock: CFG.clock24 ? "24" : "12",
    weather: true,
    idle: CFG.idleSeconds === undefined ? 90 : CFG.idleSeconds,
    lite: "auto",
    snow: CFG.snow || "auto",   // "auto" = December only, "on", "off"
    sounds: true,
    sfxVolume: "medium",
    units: (CFG.weather && CFG.weather.units) === "fahrenheit" ? "fahrenheit" : "celsius",
    weatherLoc: null,     // { name, lat, lon } chosen in Customize > Weather city
    unlocked: false       // shh
  };
  var S = load("kui.settings", {});
  for (var dk in DEFAULTS) if (!(dk in S)) S[dk] = DEFAULTS[dk];
  function saveSettings() { save("kui.settings", S); }

  function computeLite() {
    var p = /[?&]lite=([01])/.exec(location.search);
    if (p) return p[1] === "1";
    if (S.lite === "on") return true;
    if (S.lite === "off") return false;
    return (CFG.lite === undefined || CFG.lite === "auto") ? isTizen : !!CFG.lite;
  }
  // Lite mode: drop costly effects. Fixed for the session (changing it reloads).
  var LITE = computeLite();
  if (LITE) document.body.classList.add("lite");

  /* ================= Overlays =================
     display:none while hidden so the TV doesn't composite invisible
     full-screen layers. Mount, then fade in on the next frame. */
  function showLayer(el) {
    clearTimeout(el._hideTimer);
    el.classList.add("mounted");
    el.setAttribute("aria-hidden", "false");
    void el.offsetWidth;
    el.classList.add("show");
  }
  function hideLayer(el) {
    el.classList.remove("show");
    el.setAttribute("aria-hidden", "true");
    clearTimeout(el._hideTimer);
    if (LITE) { el.classList.remove("mounted"); return; }
    el._hideTimer = setTimeout(function () {
      if (!el.classList.contains("show")) el.classList.remove("mounted");
    }, el.id === "ambient" ? 1300 : 400);
  }
  function isShown(el) { return el.classList.contains("show"); }

  /* ================= Keys ================= */
  if (isTizen && window.tizen.tvinputdevice) {
    ["0", "1", "2", "3", "4", "5", "6", "7", "8", "9", "ColorF0Red", "ColorF1Green"].forEach(function (k) {
      try { tizen.tvinputdevice.registerKey(k); } catch (e) { /* not supported */ }
    });
  }
  var KEY = {
    LEFT: 37, UP: 38, RIGHT: 39, DOWN: 40, ENTER: 13, SPACE: 32,
    BACK: 10009, ESC: 27, BACKSPACE: 8, HOME: 36, END: 35,
    RED: 403, D: 68, GREEN: 404, H: 72, M: 77
  };
  function isBack(k) { return k === KEY.BACK || k === KEY.ESC || k === KEY.BACKSPACE; }
  function isOk(k) { return k === KEY.ENTER || k === KEY.SPACE; }

  /* ================= Sound effects =================
     Tizen's own system UI sounds (/usr/share/feedback/sound/operation from
     Samsung TV firmware, from your own copy) live in sfx/samsung/. That
     folder is git-ignored: they're Samsung's, so they stay out of the public
     repo. Anything missing falls back to the CC0 clicks in sfx/.
     Lead silence trimmed so they land on the key press; WAV on purpose
     (MP3 adds ~25 ms of encoder silence). Web Audio when available (low
     latency), else a pool of <audio>. Loaded after boot.
     Event -> [system sound in sfx/samsung, fallback in sfx/ or null]. */
  var SFX_FILES = {
    move: ["move", "move"], select: ["select", "open"], back: ["back", "back"], menu: ["select", "menu"],
    toggle: ["move", "toggle-on"], toggleOff: ["move", "toggle-off"],
    typing: ["ime_select", "typing"], erase: ["ime_backspace", "typing"],
    error: ["vi_fail", "error"], success: ["vi_success", "success"], egg: ["vi_reward", "egg"],
    home: ["home_open", null]
  };
  var SFX_GAIN = { low: 0.3, medium: 0.6, high: 0.9 };
  var sfxOut = null;
  function sfxVolume() { return SFX_GAIN[S.sfxVolume] || SFX_GAIN.medium; }
  var SFX_NAMES = [];
  for (var sfxName in SFX_FILES) SFX_NAMES.push(sfxName);
  var actx = null, sfxBuf = {}, sfxEls = {}, sfxLast = {}, sfxReady = false;
  function sfxUrls(n) {
    var f = SFX_FILES[n], urls = [];
    if (f[0]) urls.push("sfx/samsung/" + f[0] + ".wav");
    if (f[1]) urls.push("sfx/" + f[1] + ".wav");
    return urls;
  }
  function sfxElements(n, urls) {
    var pool = [];
    for (var i = 0; i < 3; i++) {
      var a = new Audio();
      a.preload = "auto";
      // Missing Samsung file: move on to the fallback.
      a.onerror = (function (el) { var at = 0; return function () { if (++at < urls.length) el.src = urls[at]; }; })(a);
      a.src = urls[0];
      pool.push(a);
    }
    pool.i = 0;
    sfxEls[n] = pool;
  }
  function initSfx() {
    if (sfxReady) return;
    sfxReady = true;
    var AC = window.AudioContext || window.webkitAudioContext;
    if (AC) {
      try {
        actx = new AC();
        sfxOut = actx.createGain ? actx.createGain() : actx.createGainNode();
        sfxOut.gain.value = sfxVolume();
        sfxOut.connect(actx.destination);
      } catch (e) { actx = null; }
    }
    SFX_NAMES.forEach(function (n) {
      var urls = sfxUrls(n);
      if (!actx) { sfxElements(n, urls); return; }
      (function load(k) {
        if (k >= urls.length) { sfxElements(n, urls); return; }
        var next = function () { load(k + 1); };
        var x = new XMLHttpRequest();
        x.open("GET", urls[k], true);
        x.responseType = "arraybuffer";
        x.onload = function () {
          // A missing packaged file can come back as status 0 with no data.
          if ((x.status && x.status !== 200) || !x.response || x.response.byteLength < 64) { next(); return; }
          try { actx.decodeAudioData(x.response, function (b) { sfxBuf[n] = b; }, next); } catch (e) { next(); }
        };
        x.onerror = next;
        x.send();
      })(0);
    });
  }
  function sfx(n) {
    if (!S.sounds) return;
    var t = now();
    if (sfxLast[n] && t - sfxLast[n] < (n === "move" ? 60 : 35)) return;   // don't stack on key repeat
    sfxLast[n] = t;
    if (!sfxReady) return;
    if (actx && sfxBuf[n]) {
      try {
        if (actx.state === "suspended" && actx.resume) actx.resume();
        var src = actx.createBufferSource();
        src.buffer = sfxBuf[n];
        src.connect(sfxOut);
        if (src.start) src.start(0); else src.noteOn(0);
      } catch (e) { /* ignore */ }
      return;
    }
    var pool = sfxEls[n];
    if (!pool) return;
    pool.i = (pool.i + 1) % pool.length;
    try {
      var el = pool[pool.i];
      el.volume = sfxVolume();
      el.currentTime = 0;
      var p = el.play();
      if (p && p["catch"]) p["catch"](function () {});
    } catch (e) { /* ignore */ }
  }

  var toastEl = $("toast"), toastTimer = 0;
  function toast(text, ms) {
    toastEl.innerHTML = "<span>" + escapeHtml(text) + "</span>";
    toastEl.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { toastEl.classList.remove("show"); }, ms || 2200);
  }

  /* ================= Stage =================
     Fixed 1920x1080 stage; scaled only in a desktop browser. */
  var W = 1920, H = 1080;
  var screenEl = $("screen"), stageScale = 1;
  function fitStage() {
    var s = Math.min(window.innerWidth / W, window.innerHeight / H) || 1;
    var x = (window.innerWidth - W * s) / 2, y = (window.innerHeight - H * s) / 2;
    stageScale = s;
    if (Math.abs(s - 1) < 0.01 && Math.abs(x) < 1 && Math.abs(y) < 1) setTransform(screenEl, "");
    else setTransform(screenEl, "translate(" + x + "px," + y + "px) scale(" + s + ")");
  }
  fitStage();
  window.addEventListener("resize", fitStage);

  /* ================= Colour ================= */
  function hexToRgb(hex) {
    var h = String(hex || "#ffd166").replace("#", "");
    if (h.length === 3) h = h.charAt(0) + h.charAt(0) + h.charAt(1) + h.charAt(1) + h.charAt(2) + h.charAt(2);
    var n = parseInt(h, 16);
    return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
  }
  function rgba(c, a) { return "rgba(" + Math.round(c.r) + "," + Math.round(c.g) + "," + Math.round(c.b) + "," + a + ")"; }
  function mixWhite(c, t) { return { r: c.r + (255 - c.r) * t, g: c.g + (255 - c.g) * t, b: c.b + (255 - c.b) * t }; }
  function hslHex(h, s, l) {
    s /= 100; l /= 100;
    var k = function (n) { return (n + h / 30) % 12; };
    var a = s * Math.min(l, 1 - l);
    var f = function (n) {
      var v = l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
      var x = Math.round(v * 255).toString(16);
      return x.length < 2 ? "0" + x : x;
    };
    return "#" + f(0) + f(8) + f(4);
  }
  function nameHue(s) {
    var h = 0;
    for (var i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) % 360;
    return h;
  }

  /* ================= Themes ================= */
  var THEMES = {
    sunset:   { name: "Sunset",   sky: ["#16233f", "#3a2a55", "#8a3f4e", "#d96a4a", "#f5a85c"], glow: "#ffd166", accent: "#ffd166" },
    ocean:    { name: "Ocean",    sky: ["#06142b", "#0d2a4f", "#14507a", "#1f8199", "#6fd0cf"], glow: "#8ee6f0", accent: "#7dd3fc" },
    forest:   { name: "Forest",   sky: ["#0b1510", "#14291e", "#1f4630", "#3b6b40", "#a3c47a"], glow: "#e0eb96", accent: "#a7f3a0" },
    midnight: { name: "Midnight", sky: ["#04050b", "#0a0d20", "#121735", "#1b2150", "#2a2f68"], glow: "#8ca0ff", accent: "#a5b4fc" },
    rose:     { name: "Rose",     sky: ["#200b1e", "#45163c", "#76234f", "#bf4a6b", "#f3a0a0"], glow: "#ffbec8", accent: "#fda4af" },
    mono:     { name: "Mono",     sky: ["#060606", "#101010", "#1a1a1a", "#262626", "#363636"], glow: "#ffffff", accent: "#e5e5e5" }
  };
  var THEME_KEYS = ["sunset", "ocean", "forest", "midnight", "rose", "mono"];
  // Unlocked by an easter egg.
  THEMES.synthwave = { name: "Synthwave", sky: ["#0c0428", "#2a0b4f", "#58146e", "#a3207a", "#ff6a88"], glow: "#ff6ad5", accent: "#ff6ad5" };
  function unlockExtras() {
    if (THEME_KEYS.indexOf("synthwave") < 0) THEME_KEYS.push("synthwave");
    if (!WALLPAPERS.retro) { WALLPAPERS.retro = { key: "retro", name: "Retro grid", src: "img/wallpapers/retro.jpg" }; WALL_KEYS.push("retro"); }
  }

  var WALLPAPERS = { none: { name: "None" } };
  var WALL_KEYS = ["none"];
  [{ key: "nebula", name: "Nebula", src: "img/wallpapers/nebula.jpg" },
   { key: "dunes", name: "Dunes", src: "img/wallpapers/dunes.jpg" },
   { key: "aurora", name: "Aurora", src: "img/wallpapers/aurora.jpg" }]
    .concat((CFG.wallpapers || []).map(function (w) { return { key: w.name, name: w.name, src: w.src }; }))
    .forEach(function (w) { WALLPAPERS[w.key] = w; WALL_KEYS.push(w.key); });

  if (S.unlocked) unlockExtras();

  var ACCENTS = {
    app: { name: "Per app" }, theme: { name: "Theme colour" },
    gold: { name: "Gold", hex: "#ffd166" }, sky: { name: "Sky", hex: "#7dd3fc" },
    mint: { name: "Mint", hex: "#6ee7b7" }, coral: { name: "Coral", hex: "#ff8a80" },
    violet: { name: "Violet", hex: "#a78bfa" }, white: { name: "White", hex: "#f1f5f9" }
  };
  var ACCENT_KEYS = ["app", "theme", "gold", "sky", "mint", "coral", "violet", "white"];

  function theme() { return THEMES[S.theme] || THEMES.sunset; }
  function tileColor(t) {
    if (S.accent === "app") return t.color || theme().accent;
    if (S.accent === "theme") return theme().accent;
    return (ACCENTS[S.accent] && ACCENTS[S.accent].hex) || theme().accent;
  }

  /* ================= Icons ================= */
  var SVG = {
    tv: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="5" width="18" height="12" rx="2"/><path d="M8 21h8M12 17v4"/></svg>',
    apps: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="4" y="4" width="7" height="7" rx="1.6"/><rect x="13" y="4" width="7" height="7" rx="1.6"/><rect x="4" y="13" width="7" height="7" rx="1.6"/><rect x="13" y="13" width="7" height="7" rx="1.6"/></svg>',
    inputs: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="7" width="12" height="10" rx="2"/><path d="M15 11h4l2 2v2l-2 2h-4"/><circle cx="7" cy="12" r="1.4" fill="currentColor" stroke="none"/></svg>',
    browser: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><circle cx="12" cy="12" r="8.5"/><path d="M3.5 12h17M12 3.5c2.5 2.3 3.8 5.2 3.8 8.5s-1.3 6.2-3.8 8.5c-2.5-2.3-3.8-5.2-3.8-8.5s1.3-6.2 3.8-8.5z"/></svg>',
    store: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><path d="M5 8h14l-1.2 12H6.2z"/><path d="M9 8V6a3 3 0 0 1 6 0v2"/></svg>',
    home: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><path d="M4 11l8-7 8 7v9a1 1 0 0 1-1 1h-5v-6h-4v6H5a1 1 0 0 1-1-1z"/></svg>',
    customize: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2.2"/><circle cx="9" cy="17" r="2.2"/></svg>'
  };
  function letterHtml(name) { return '<span class="letter">' + escapeHtml((name || "?").charAt(0).toUpperCase()) + "</span>"; }
  function tileIcon(t) {
    if (t.img) return '<img src="' + escapeHtml(t.img) + '" alt="">';
    if (t.icon && SVG[t.icon]) return SVG[t.icon];
    return letterHtml(t.name);
  }
  // Put a tile's icon into `el`; a broken image falls back to its letter.
  function setIcon(el, t) {
    el.innerHTML = tileIcon(t);
    var img = el.querySelector("img");
    if (img) img.onerror = function () { el.innerHTML = letterHtml(t.name); };
  }

  /* ================= Home tiles =================
     The home screen is a list of tiles: defaults from config.js, or the
     user's own arrangement (saved on the TV). Apps and Customize can't be
     removed, so you can always get back to everything. */
  var LOCKED = { apps: 1, customize: 1 };
  function defaultTiles() {
    var list = clone(CFG.tiles || []);
    var has = {};
    list.forEach(function (t) { if (t.action) has[t.action] = 1; });
    if (!has.apps) list.push({ name: "Apps", desc: "Every app on your TV, all in one place", color: "#7dd3fc", icon: "apps", action: "apps" });
    if (!has.customize) list.push({ name: "Customize", desc: "Themes, wallpapers, sounds and more", color: "#e2e8f0", icon: "customize", action: "customize" });
    return list;
  }
  // Descriptions: built-in tiles always use the current text from
  // config.js (so saved home screens pick up new wording); pinned apps get
  // a line for well-known apps.
  var DEF_BY_ACTION = {}, DEF_BY_NAME = {};
  defaultTiles().forEach(function (t) { if (t.action) DEF_BY_ACTION[t.action] = t; else DEF_BY_NAME[t.name] = t; });
  var KNOWN_DESC = {
    "netflix": "Series, films and Netflix originals",
    "prime video": "Prime originals, films and series",
    "amazon prime video": "Prime originals, films and series",
    "disney+": "Disney, Pixar, Marvel and Star Wars",
    "spotify": "Music and podcasts on the big speakers",
    "plex": "Your Plex library, anywhere",
    "jellyfin": "Your films, shows and music",
    "litefin": "Your Jellyfin library, light and fast",
    "twitch": "Live streams, right now",
    "apple tv": "Apple TV+ originals and more",
    "hulu": "Next-day TV and Hulu originals",
    "max": "HBO, Max originals and more",
    "tizentube": "Ad-free YouTube",
    "kodi": "Your home theatre, your way",
    "internet": "The whole web, on the big screen",
    "gallery": "Photos and videos from your devices",
    "smartthings": "Your smart home at a glance"
  };
  function descFor(t) {
    var d = t.action ? DEF_BY_ACTION[t.action] : DEF_BY_NAME[t.name];
    if (d && d.desc) return d.desc;
    return KNOWN_DESC[String(t.name).toLowerCase()] || t.desc || "Opens straight from your home screen";
  }

  var TILES = load("kui.home", null) || defaultTiles();
  if (!TILES.length) TILES = defaultTiles();

  // New built-in tiles reach home screens that were saved before they
  // existed: each default tile the TV hasn't seen yet is appended once.
  // A tile you removed yourself stays removed. Builds before this check
  // shipped exactly these defaults, so they count as already seen.
  (function () {
    var seen = load("kui.seenDefaults", null) ||
      ["Live TV", "Apps", "Moonfin", "Inputs", "YouTube", "Browser", "Customize"];
    var added = false;
    defaultTiles().forEach(function (t) {
      if (seen.indexOf(t.name) >= 0) return;
      seen.push(t.name);
      var onHome = TILES.some(function (h) { return h.name === t.name; });
      if (!onHome) { TILES.push(clone(t)); added = true; }
    });
    save("kui.seenDefaults", seen);
    if (added && load("kui.home", null)) save("kui.home", TILES);
  })();
  function saveHome() { save("kui.home", TILES); }

  /* ================= Clock ================= */
  var DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
  var MONTHS = ["January", "February", "March", "April", "May", "June", "July",
    "August", "September", "October", "November", "December"];
  function pad(n) { return n < 10 ? "0" + n : "" + n; }
  function timeParts(d) {
    var h = d.getHours(), m = pad(d.getMinutes());
    if (S.clock === "24") return { main: pad(h) + ":" + m, period: "" };
    return { main: pad(h % 12 || 12) + ":" + m, period: h < 12 ? "AM" : "PM" };
  }
  var clockEl = $("clock"), clockTime = $("clock-time"), clockDate = $("clock-date");
  var ambientTime = $("ambient-time"), ambientDate = $("ambient-date"), tickTimer = 0;
  function tick() {
    clearTimeout(tickTimer);
    var d = new Date(), t = timeParts(d);
    clockTime.textContent = t.main + (t.period ? " " + t.period : "");
    clockDate.textContent = DAYS[d.getDay()].slice(0, 3) + ", " + MONTHS[d.getMonth()].slice(0, 3) + " " + d.getDate();
    ambientTime.innerHTML = t.main + (t.period ? '<span class="ambient-period">' + t.period + "</span>" : "");
    var hh = d.getHours(), mm = d.getMinutes();
    ambientDate.textContent =
      (hh % 12 === 11 && mm === 11) ? "11:11 \u00b7 make a wish" :
      (hh === 0 && mm === 0) ? "A brand new day" :
      DAYS[d.getDay()] + ", " + MONTHS[d.getMonth()] + " " + d.getDate();
    tickTimer = setTimeout(tick, 60000 - (d.getSeconds() * 1000 + d.getMilliseconds()) + 50);
  }
  tick();

  function key(k) { return '<span class="hint-key">' + k + "</span>"; }
  var BACK_LABEL = isTizen ? "Back" : "Esc";

  /* ================= Installed apps ================= */
  var installed = [], installedById = {}, installedReady = false, myAppId = "";
  try { if (isTizen) myAppId = tizen.application.getCurrentApplication().appInfo.id; } catch (e) { /* ignore */ }

  // Tizen gives icon paths like "/opt/usr/apps/<pkg>/shared/res/icon.png";
  // without file:// an <img> resolves them inside our own package.
  function iconUrl(path) {
    if (!path) return "";
    if (/^[a-z]+:/i.test(path)) return path;
    return path.charAt(0) === "/" ? "file://" + path : path;
  }

  // Launch by ID; if refused, retry with the "default" app-control
  // operation, which some apps only answer to.
  function tizenLaunch(appId, ok, fail) {
    var viaAppControl = function (firstErr) {
      try {
        tizen.application.launchAppControl(
          new tizen.ApplicationControl("http://tizen.org/appcontrol/operation/default", null, null, null, null),
          appId, ok, function () { fail(firstErr); });
      } catch (e) { fail(firstErr); }
    };
    try { tizen.application.launch(appId, ok, viaAppControl); } catch (e) { viaAppControl(e); }
  }

  function byName(a, b) { return a.name.toLowerCase() < b.name.toLowerCase() ? -1 : 1; }
  function indexInstalled() {
    installedById = {};
    for (var i = 0; i < installed.length; i++) installedById[installed[i].id] = installed[i];
    installedReady = true;
  }
  function loadInstalled(done) {
    if (!isTizen) {
      installed = defaultTiles().filter(function (t) { return !t.action; }).map(function (t) {
        return { id: (t.ids && t.ids[0]) || ("preview." + t.name.toLowerCase()), name: t.name, icon: t.img || "" };
      });
      ["Netflix", "Prime Video", "Spotify", "Plex", "Twitch", "Disney+", "Gallery", "Music"].forEach(function (n) {
        installed.push({ id: "preview." + n.toLowerCase().replace(/\W/g, ""), name: n, icon: "" });
      });
      installed.sort(byName);
      indexInstalled();
      if (done) done();
      return;
    }
    try {
      tizen.application.getAppsInfo(function (list) {
        installed = [];
        for (var i = 0; i < list.length; i++) {
          var a = list[i];
          if (a.id === myAppId) continue;
          installed.push({ id: a.id, name: a.name || a.id, icon: iconUrl(a.iconPath), show: a.show !== false });
        }
        installed.sort(byName);
        indexInstalled();
        if (done) done();
      }, function () { installedReady = true; if (done) done(); });
    } catch (e) { installedReady = true; if (done) done(); }
  }

  // `match` is one name pattern or a list tried in order, so a tile can
  // prefer one app over another (e.g. Moonfin, then Litefin).
  function matchList(t) {
    if (!t.match) return [];
    return (typeof t.match === "string" ? [t.match] : t.match).map(function (m) { return new RegExp(m, "i"); });
  }
  function resolveTile(t) {
    var i, k, res = matchList(t);
    if (t.ids) for (i = 0; i < t.ids.length; i++) if (installedById[t.ids[i]]) return t.ids[i];
    for (k = 0; k < res.length; k++)
      for (i = 0; i < installed.length; i++) if (res[k].test(installed[i].name)) return installed[i].id;
    return t.ids && t.ids.length ? t.ids[0] : "";
  }
  function homeIndexOfApp(appId) {
    for (var i = 0; i < TILES.length; i++) if (!TILES[i].action && resolveTile(TILES[i]) === appId) return i;
    return -1;
  }

  /* ================= Orbit ================= */
  var orbitEl = $("orbit"), ringEllipse = $("orbit-ellipse");
  var STEP = 19 * Math.PI / 180, FADE = 30 * Math.PI / 180, YSCALE = 0.3;
  var CX = -0.66 * W, CY = 0.5 * H, R = 1.1 * W;
  ringEllipse.setAttribute("cx", CX);
  ringEllipse.setAttribute("cy", CY);
  ringEllipse.setAttribute("rx", R);
  ringEllipse.setAttribute("ry", R * YSCALE);

  var infoPanel = $("info-panel"), infoIcon = $("info-icon"), infoName = $("info-name"),
    infoDesc = $("info-desc"), bgTint = $("bg-tint"), dotsEl = $("info-dots");

  var N = 0, icons = [], dots = [];
  var pos = 0, target = 0, animFrom = 0, animStart = 0, animating = false, shownIndex = -1;
  var DURATION = reduceMotion ? 1 : (LITE ? 380 : 520);
  function easeOut(t) { return 1 - Math.pow(1 - t, 3); }
  function current() { return N ? mod(target, N) : 0; }

  // (Re)build the orbit from TILES, keeping `select` selected.
  function buildOrbit(select) {
    orbitEl.innerHTML = "";
    dotsEl.innerHTML = "";
    N = TILES.length;
    icons = TILES.map(function (t, i) {
      var b = document.createElement("div");
      b.className = "app-icon";
      b.setAttribute("role", "listitem");
      b.setAttribute("aria-label", t.name);
      setIcon(b, t);
      b.addEventListener("click", function () {
        if (wake() || mode !== "main") return;
        if (i === current()) openTile(); else goTo(i);
      });
      b.addEventListener("contextmenu", function (e) {
        e.preventDefault();
        if (wake() || mode !== "main") return;
        goTo(i); homeMenu();
      });
      orbitEl.appendChild(b);
      return b;
    });
    dots = TILES.map(function () { return dotsEl.appendChild(document.createElement("span")); });
    target = pos = animFrom = mod(select || 0, N);
    shownIndex = -1;
    drawOrbit();
    updateInfo();
  }

  function drawOrbit() {
    for (var i = 0; i < N; i++) {
      var b = icons[i];
      var d = mod(i - pos, N);
      if (d > N / 2) d -= N;
      var ad = Math.abs(d);
      if (ad > 3.2) { if (b._vis !== 0) { b.style.visibility = "hidden"; b._vis = 0; } continue; }
      if (b._vis !== 1) { b.style.visibility = ""; b._vis = 1; }
      var theta = d * STEP;
      var x = CX + R * Math.cos(theta);
      var y = CY + R * Math.sin(theta) * YSCALE;
      var k = Math.min(1, Math.abs(theta) / FADE);
      setTransform(b, "translate3d(" + x.toFixed(1) + "px," + y.toFixed(1) + "px,0) scale(" + (1.15 - 0.6 * k).toFixed(3) + ")");
      b.style.opacity = (1 - 0.62 * k).toFixed(3);
      var z = 10 - Math.round(ad);
      if (b._z !== z) { b.style.zIndex = z; b._z = z; }
    }
  }
  function orbitFrame() {
    var t = Math.min(1, (now() - animStart) / animDur);
    pos = animFrom + (target - animFrom) * easeOut(t);
    drawOrbit();
    if (t < 1) raf(orbitFrame); else animating = false;
  }
  var animDur = DURATION;
  function moveTo(t, dur) {
    target = t;
    animFrom = pos;
    animStart = now();
    animDur = dur || DURATION;
    if (!animating) { animating = true; raf(orbitFrame); }
    updateInfo();
  }
  // Easter egg: spin the orbit round twice quickly and it takes off.
  var spinLog = [];
  function step(dir) {
    if (!N) return;
    sfx("move");
    var t = now();
    spinLog.push({ t: t, d: dir });
    while (spinLog.length && t - spinLog[0].t > 4000) spinLog.shift();
    var same = 0;
    for (var i = spinLog.length - 1; i >= 0 && spinLog[i].d === dir; i--) same++;
    if (same >= 2 * N + 2) {
      spinLog = [];
      moveTo(target + dir * (N + 1), reduceMotion ? 1 : 1400);
      sfx("egg");
      toast(["Wheee!", "Round and round\u2026", "Getting dizzy?", "Orbit achieved"][(Math.random() * 4) | 0]);
      return;
    }
    moveTo(target + dir);
  }
  function goTo(i) {
    var d = mod(i - current(), N);
    if (d > N / 2) d -= N;
    if (d) { sfx("move"); moveTo(target + d); }
  }

  /* ================= Accent =================
     Tweened in JS (no CSS variables on the TV); instant in lite mode. */
  var accent = hexToRgb(theme().accent), accentFrom = accent, accentTo = accent, accentStart = 0, accentAnimating = false;
  var lastActive = null;
  function applyAccent() {
    var c = accent, light = mixWhite(c, 0.45), cur = current();
    var b = icons[cur];
    if (lastActive && lastActive !== b) { lastActive.style.background = ""; lastActive.style.borderColor = ""; lastActive.style.boxShadow = ""; }
    if (b) {
      b.style.background = "linear-gradient(160deg," + rgba(c, 0.32) + "," + rgba(c, 0.12) + ")";
      b.style.borderColor = rgba(c, 0.75);
      b.style.boxShadow = LITE ? "none"
        : "0 0 0 1px " + rgba(c, 0.4) + ",0 0 40px " + rgba(c, 0.4) + ",0 0 90px " + rgba(c, 0.22) + ",0 18px 50px rgba(0,0,0,0.35)";
    }
    lastActive = b;
    infoIcon.style.background = "linear-gradient(160deg," + rgba(c, 0.34) + "," + rgba(c, 0.12) + ")";
    infoIcon.style.borderColor = rgba(c, 0.55);
    infoIcon.style.boxShadow = LITE ? "none" : "0 0 40px " + rgba(c, 0.35);
    if (LITE) infoName.style.color = rgba(light, 1);
    else infoName.style.backgroundImage = "linear-gradient(100deg,#fff 0%," + rgba(light, 1) + " 50%," + rgba(c, 1) + " 100%)";
    if (!LITE) bgTint.style.background = "linear-gradient(90deg," + rgba(c, 0) + " 45%," + rgba(c, 0.16) + " 100%)";
    for (var j = 0; j < dots.length; j++) {
      dots[j].style.backgroundColor = j === cur ? rgba(c, 1) : "";
      dots[j].style.boxShadow = j === cur && !LITE ? "0 0 12px " + rgba(c, 0.6) : "";
    }
  }
  function accentFrame() {
    var t = Math.min(1, (now() - accentStart) / 600), e = easeOut(t);
    accent = {
      r: accentFrom.r + (accentTo.r - accentFrom.r) * e,
      g: accentFrom.g + (accentTo.g - accentFrom.g) * e,
      b: accentFrom.b + (accentTo.b - accentFrom.b) * e
    };
    applyAccent();
    if (t < 1) raf(accentFrame); else accentAnimating = false;
  }
  function setAccent(hex) {
    accentFrom = accent; accentTo = hexToRgb(hex); accentStart = now();
    if (reduceMotion || LITE) { accent = accentTo; return; }
    if (!accentAnimating) { accentAnimating = true; raf(accentFrame); }
  }

  function updateInfo(force) {
    var i = current();
    if (!N || (i === shownIndex && !force)) return;
    shownIndex = i;
    var t = TILES[i];
    for (var j = 0; j < N; j++) {
      toggleClass(icons[j], "is-active", j === i);
      toggleClass(dots[j], "on", j === i);
    }
    infoName.textContent = t.name;
    infoDesc.textContent = descFor(t);
    setIcon(infoIcon, t);
    setAccent(tileColor(t));
    applyAccent();
    if (!reduceMotion && !LITE && !force) {
      infoPanel.classList.remove("swap");
      void infoPanel.offsetWidth;
      infoPanel.classList.add("swap");
    }
  }

  /* ================= Theme ================= */
  var bgEl = $("bg"), bgWall = $("bg-wall"), bgDim = $("bg-dim"), bgGlow = $("bg-glow"),
    ringSvg = $("orbit-ring"), weatherEl = $("weather");

  function applyTheme() {
    var th = theme(), sky = th.sky, g = hexToRgb(th.glow);
    bgEl.style.background = "linear-gradient(180deg," + sky[0] + " 0%," + sky[1] + " 28%," + sky[2] + " 55%," + sky[3] + " 78%," + sky[4] + " 100%)";
    var wall = WALLPAPERS[S.wallpaper];
    if (wall && wall.src) {
      bgWall.style.backgroundImage = 'url("' + wall.src.replace(/"/g, "%22") + '")';
      bgWall.style.display = "block";
      bgDim.style.opacity = (S.dim / 100).toFixed(2);
      bgDim.style.display = S.dim ? "block" : "none";
    } else {
      bgWall.style.display = "none";
      bgWall.style.backgroundImage = "";
      bgDim.style.display = "none";
    }
    bgGlow.style.display = S.glow ? "" : "none";
    bgGlow.style.background = "radial-gradient(circle," + rgba(g, 0.5) + " 0%," + rgba(g, 0.2) + " 40%," + rgba(g, 0) + " 70%)";
    ringSvg.style.display = S.ring ? "" : "none";
    ringEllipse.setAttribute("stroke", rgba(g, 0.24));
    clockEl.style.display = S.clock === "off" ? "none" : "";
    weatherEl.style.display = S.weather ? "" : "none";
    if (S.stars && !LITE) startStars(); else stopStars();
    applySnow();
    tick();
    updateInfo(true);
  }

  /* ================= Modes =================
     "main" | "launch" | "drawer" | "sources" | "viewer" | "settings" | "menu";
     the ambient screen can cover any except "viewer". */
  var mode = "main";
  var drawer = $("drawer");
  function setOverlayOpen(on) { toggleClass(document.body, "overlay-open", on); }

  /* ================= Launch overlay ================= */
  var launch = $("launch"), launchIcon = $("launch-icon"), launchName = $("launch-name"),
    launchStatus = $("launch-status"), launchBarFill = launch.querySelector(".launch-bar span");
  var launchTimer = 0, launchedApp = false;

  function showLaunch(t) {
    var c = hexToRgb(tileColor(t));
    setIcon(launchIcon, t);
    launchName.textContent = t.name;
    launchIcon.style.background = "linear-gradient(160deg," + rgba(c, 0.34) + "," + rgba(c, 0.12) + ")";
    launchIcon.style.borderColor = rgba(c, 0.6);
    launchIcon.style.boxShadow = LITE ? "none" : "0 0 80px " + rgba(c, 0.4);
    if (LITE) launchName.style.color = rgba(mixWhite(c, 0.45), 1);
    else launchName.style.backgroundImage = "linear-gradient(100deg,#fff 0%," + rgba(mixWhite(c, 0.45), 1) + " 50%," + rgba(c, 1) + " 100%)";
    launchBarFill.style.background = rgba(c, 1);
    launchStatus.innerHTML = "Starting&hellip;";
    launch.classList.remove("ready");
    var grow = !reduceMotion && !LITE && mode === "main";
    showLayer(launch);
    if (grow) {
      launchIcon.style.webkitTransition = launchIcon.style.transition = "none";
      setTransform(launchIcon, "translate(" + (CX + R - W / 2) + "px," + (CY - H / 2 + 60) + "px) scale(0.5)");
      void launchIcon.offsetWidth;
      launchIcon.style.webkitTransition = launchIcon.style.transition = "";
    }
    setTransform(launchIcon, "none");
    setOverlayOpen(true);
    mode = "launch";
  }
  function launchStatusMsg(html) { launch.classList.add("ready"); launchStatus.innerHTML = html; }
  function closeLaunch() {
    clearTimeout(launchTimer);
    launchedApp = false;
    hideLayer(launch);
    var back = isShown(drawer) ? "drawer" : isShown(sourcesEl) ? "sources" : "main";
    setOverlayOpen(back !== "main");
    mode = back;
  }
  function errText(err) { return escapeHtml((err && (err.name || err.message)) || String(err || "error")); }

  // Launch tile `t` (needs .name; launches appId).
  // Built-in tiles take their launch settings (ids, match, openUrl, help)
  // from config.js, so a home screen saved on the TV picks up fixes.
  function effTile(t) {
    var d = !t.action && DEF_BY_NAME[t.name];
    if (!d) return t;
    var e = clone(t);
    e.ids = (d.ids || []).concat((t.ids || []).filter(function (id) { return (d.ids || []).indexOf(id) < 0; }));
    if (d.match) e.match = d.match;
    if (d.openUrl) e.openUrl = d.openUrl;
    if (d.help) e.help = d.help;
    return e;
  }

  // Every app ID worth trying for a tile, best first: the resolved one, the
  // configured ids, then every installed app whose name matches.
  function candidatesFor(t) {
    var out = [], seen = {};
    var add = function (id) { if (id && !seen[id]) { seen[id] = 1; out.push(id); } };
    add(resolveTile(t));
    if (t.ids) t.ids.forEach(add);
    matchList(t).forEach(function (re) {
      installed.forEach(function (a) { if (re.test(a.name)) add(a.id); });
    });
    return out;
  }

  // Recent launch attempts, shown in the debug readout (red button).
  var launchLog = [];
  function logLaunch(line) { launchLog.push(line); if (launchLog.length > 5) launchLog.shift(); }

  // Try each ID in turn until one opens. If a tile has `openUrl`, finish by
  // asking Tizen to open that page: the TV routes it to its own browser
  // without needing the browser's app ID at all.
  function launchChain(ids, t, ok, fail) {
    var lastErr = null;
    (function next(i) {
      if (i >= ids.length) {
        if (t.openUrl) { viaView(); return; }
        fail(lastErr || "not found");
        return;
      }
      tizenLaunch(ids[i], function () { logLaunch(ids[i] + " ok"); ok(); },
        function (e) { lastErr = e; logLaunch(ids[i] + " " + errText(e)); next(i + 1); });
    })(0);
    function viaView() {
      try {
        tizen.application.launchAppControl(
          new tizen.ApplicationControl("http://tizen.org/appcontrol/operation/view", t.openUrl, null, null, null),
          null,
          function () { logLaunch("view " + t.openUrl + " ok"); ok(); },
          function (e) { lastErr = e; logLaunch("view " + errText(e)); fail(lastErr); });
      } catch (e) { logLaunch("view " + errText(e)); fail(e); }
    }
  }

  function launchApp(appIds, t) {
    if (typeof appIds === "string") appIds = appIds ? [appIds] : [];
    var appId = appIds.join(", ");
    var helpHtml = t.help ? "<small>" + escapeHtml(t.help) + "</small>" : "";
    clearTimeout(launchTimer);
    var failed = function (err) {
      sfx("error");
      if (mode !== "launch") showLaunch(t);
      launchStatusMsg("Couldn't open " + escapeHtml(t.name) + helpHtml +
        "<small>" + escapeHtml(appId || "no app ID") + " &middot; " + errText(err) + "</small>");
    };
    var opened = function () { launchedApp = true; };
    var canTry = appIds.length || t.openUrl;

    // Lite mode on the TV: launch straight away and draw nothing, so the
    // TV's CPU goes to starting the app. The overlay only appears on error.
    if (LITE && isTizen && canTry) {
      try { launchChain(appIds, t, opened, failed); } catch (e) { failed(e); }
      return;
    }
    showLaunch(t);
    if (!isTizen) {
      launchTimer = setTimeout(function () {
        launchStatusMsg("Preview mode &mdash; on the TV this opens " + escapeHtml(t.name) +
          (appId ? "<small>" + escapeHtml(appId) + "</small>" : ""));
      }, reduceMotion ? 0 : 1200);
      return;
    }
    if (!canTry) {
      launchStatusMsg("Couldn't find " + escapeHtml(t.name) + " on this TV." +
        (helpHtml || "<small>Open Apps to look up its ID</small>"));
      return;
    }
    try { launchChain(appIds, t, opened, failed); } catch (e) { failed(e); }
  }

  function openTile() {
    var t = TILES[current()];
    if (!t) return;
    sfx("select");
    if (t.action === "apps") { openDrawer(); return; }
    if (t.action === "tv") { hideSelf(false); return; }
    if (t.action === "inputs") { openSources(); return; }
    if (t.action === "customize") { openSettings(); return; }
    var et = effTile(t);
    var go = function () { launchApp(candidatesFor(et), et); };
    if (installedReady || !isTizen) go(); else loadInstalled(go);
  }

  function hideSelf(exit) {
    if (!isTizen) {
      showLaunch(TILES[current()] || { name: "Live TV" });
      launchStatusMsg("Preview mode &mdash; on the TV this returns to live TV");
      return;
    }
    try {
      var app = tizen.application.getCurrentApplication();
      if (exit || !app.hide) app.exit(); else app.hide();
    } catch (e) { /* ignore */ }
  }

  document.addEventListener("visibilitychange", function () {
    if (document.hidden) { stopStars(); return; }
    if (mode === "launch" && launchedApp) closeLaunch();
    sfx("home");
    if (mode === "launch" || mode === "drawer") loadInstalled(mode === "drawer" ? renderDrawer : null);
    wake();
    if (S.stars && !LITE) startStars();
  });

  /* ================= Options menu (hold OK) ================= */
  var menuEl = $("menu"), menuTitle = $("menu-title"), menuList = $("menu-list");
  var menuItems = [], menuIndex = 0, menuReturn = "main";

  function openMenu(title, items) {
    sfx("menu");
    menuReturn = mode;
    menuItems = items;
    menuIndex = 0;
    menuTitle.textContent = title;
    menuList.innerHTML = "";
    items.forEach(function (it, i) {
      var el = document.createElement("div");
      el.className = "menu-item";
      el.textContent = it.label;
      el.addEventListener("click", function () { if (!wake()) { menuIndex = i; runMenu(); } });
      menuList.appendChild(el);
      it.el = el;
    });
    focusMenu();
    showLayer(menuEl);
    mode = "menu";
  }
  function focusMenu(dir) {
    if (dir) sfx("move"); for (var i = 0; i < menuItems.length; i++) toggleClass(menuItems[i].el, "on", i === menuIndex); }
  function closeMenu() { hideLayer(menuEl); mode = menuReturn; }
  function runMenu() {
    var it = menuItems[menuIndex];
    closeMenu();
    if (it) it.run();
  }
  menuEl.addEventListener("click", function (e) { if (e.target === menuEl && !wake()) closeMenu(); });

  function moveHomeTile(from, to) {
    if (to < 0 || to >= TILES.length) return;
    var t = TILES.splice(from, 1)[0];
    TILES.splice(to, 0, t);
    saveHome();
    buildOrbit(to);
  }

  function homeMenu() {
    var i = current(), t = TILES[i];
    if (!t) return;
    var items = [{ label: "Open", run: openTile }];
    if (i > 0) items.push({ label: "Move up", run: function () { moveHomeTile(i, i - 1); } });
    if (i < TILES.length - 1) items.push({ label: "Move down", run: function () { moveHomeTile(i, i + 1); } });
    if (!LOCKED[t.action]) items.push({ label: "Remove from Home", run: function () {
      TILES.splice(i, 1);
      saveHome();
      buildOrbit(Math.min(i, TILES.length - 1));
    } });
    openMenu(t.name, items);
  }

  /* ================= All-apps drawer ================= */
  var grid = $("drawer-grid"), drawerSub = $("drawer-sub"), drawerHint = $("drawer-hint");
  var COLS = 5, ROW_H = 250, VISIBLE_ROWS = 3;
  var drawerIndex = 0, drawerTiles = [], drawerScroll = 0, showHidden = false, drawerItems = [];

  // Samsung platform components (the prefixes free-my-tv filters), minus a
  // few real apps that share them.
  var PLATFORM = /^(org\.volt\.|org\.tizen\.|com\.samsung\.tizen\.|com\.samsung\.tv\.)/;
  var PLATFORM_KEEP = /^(org\.tizen\.(browser|netflix-app|primevideo)|com\.samsung\.tv\.(store|tvplus|SmartThingsApp))$/;
  function isPlatform(a) { return PLATFORM.test(a.id) && !PLATFORM_KEEP.test(a.id); }

  var hiddenApps = load("kui.hidden", null) || load("kroot.hidden", {}) || {};
  function isHidden(a) { return !!hiddenApps[a.id] || a.show === false || isPlatform(a); }
  function drawerList() { return installed.filter(function (a) { return showHidden || !isHidden(a); }); }

  function toggleHidden(a) {
    if (hiddenApps[a.id]) delete hiddenApps[a.id]; else hiddenApps[a.id] = 1;
    save("kui.hidden", hiddenApps);
    renderDrawer();
  }
  function appTile(a) {
    return { name: a.name, desc: "", color: hslHex(nameHue(a.name), 70, 68), img: a.icon || "", ids: [a.id] };
  }

  function renderDrawer() {
    drawerItems = drawerList();
    var frag = document.createDocumentFragment();
    grid.innerHTML = "";
    drawerTiles = [];
    if (!drawerItems.length) {
      grid.innerHTML = '<div class="drawer-empty">' + (installedReady ? "No apps found." : "Loading&hellip;") + "</div>";
    }
    drawerItems.forEach(function (a, i) {
      var el = document.createElement("div");
      el.className = "tile" + (showHidden && isHidden(a) ? " hidden" : "") + (homeIndexOfApp(a.id) >= 0 ? " pinned" : "");
      var hue = nameHue(a.name);
      el.innerHTML = '<div class="tile-icon"></div><div class="tile-name">' + escapeHtml(a.name) +
        '</div><div class="tile-id">' + escapeHtml(a.id) + "</div>";
      var box = el.firstChild;
      box.style.background = a.icon ? "transparent" : "hsla(" + hue + ",55%,45%,0.55)";
      setIcon(box, { name: a.name, img: a.icon });
      var img = box.querySelector("img");
      if (img) img.onerror = function () { box.style.background = "hsla(" + hue + ",55%,45%,0.55)"; box.innerHTML = letterHtml(a.name); };
      el.addEventListener("click", function () { if (!wake()) { drawerIndex = i; focusDrawer(); openDrawerApp(); } });
      el.addEventListener("contextmenu", function (e) { e.preventDefault(); if (!wake()) { drawerIndex = i; focusDrawer(); drawerMenu(); } });
      frag.appendChild(el);
      drawerTiles.push(el);
    });
    grid.appendChild(frag);
    drawerSub.textContent = drawerItems.length + " apps" + (isTizen ? "" : " (preview)");
    drawerHint.innerHTML = key("Hold OK") + "for options" + '<span class="hint-gap"></span>' +
      key("0") + (showHidden ? "hide" : "show") + " hidden apps";
    drawerIndex = Math.min(drawerIndex, Math.max(0, drawerItems.length - 1));
    focusDrawer();
  }
  var drawerFocused = null;
  function focusDrawer() {
    var el = drawerTiles[drawerIndex];
    if (drawerFocused && drawerFocused !== el) drawerFocused.classList.remove("on");
    if (el) el.classList.add("on");
    drawerFocused = el;
    var row = Math.floor(drawerIndex / COLS);
    if (row < drawerScroll) drawerScroll = row;
    if (row >= drawerScroll + VISIBLE_ROWS) drawerScroll = row - VISIBLE_ROWS + 1;
    setTransform(grid, "translateY(" + (-drawerScroll * ROW_H) + "px)");
  }
  function moveDrawer(dx, dy) {
    var n = drawerTiles.length;
    if (!n) return;
    var i = drawerIndex;
    if (dx) i += dx;
    else {
      i += dy * COLS;
      if (i >= n && Math.floor(drawerIndex / COLS) < Math.floor((n - 1) / COLS)) i = n - 1;
    }
    if (i >= 0 && i < n) { drawerIndex = i; focusDrawer(); sfx("move"); }
  }
  function openDrawer() {
    mode = "drawer";
    drawerIndex = 0; drawerScroll = 0; drawerFocused = null;
    renderDrawer();
    showLayer(drawer);
    setOverlayOpen(true);
    if (isTizen) loadInstalled(renderDrawer);
  }
  function closeDrawer() { hideLayer(drawer); setOverlayOpen(false); mode = "main"; }
  function openDrawerApp() {
    var a = drawerItems[drawerIndex];
    if (a) { sfx("select"); launchApp(a.id, appTile(a)); }
  }
  function drawerMenu() {
    var a = drawerItems[drawerIndex];
    if (!a) return;
    var at = homeIndexOfApp(a.id);
    var items = [{ label: "Open", run: openDrawerApp }];
    if (at < 0) items.push({ label: "Add to Home", run: function () {
      TILES.push(appTile(a));
      saveHome();
      buildOrbit(TILES.length - 1);
      renderDrawer();
    } });
    else items.push({ label: "Remove from Home", run: function () {
      TILES.splice(at, 1);
      saveHome();
      buildOrbit(Math.min(current(), TILES.length - 1));
      renderDrawer();
    } });
    items.push({ label: hiddenApps[a.id] ? "Unhide" : "Hide from Apps", run: function () { toggleHidden(a); } });
    openMenu(a.name, items);
  }

  /* ================= Input picker =================
     TV's own source API (systeminfo VIDEOSOURCE + tvwindow); after switching
     it hands over to the TV viewer, or shows the input in-app as a fallback. */
  var sourcesEl = $("sources"), sourcesList = $("sources-list"), sourcesSub = $("sources-sub"), viewerHint = $("viewer-hint");
  var sources = [], sourceEls = [], sourceIndex = 0, viewerHintTimer = 0, sourcesMsgEl = null;
  var SOURCE_NAMES = { TV: "TV", HDMI: "HDMI", AV: "AV", COMP: "Component", PC: "PC", SCART: "SCART", DVI: "DVI", SVIDEO: "S-Video", MEDIA: "Media" };
  var hasTvWindow = isTizen && !!window.tizen.tvwindow;

  function sourceLabel(src) {
    var n = SOURCE_NAMES[src.type] || src.type;
    return src.type === "TV" ? n : n + " " + (src.number || 1);
  }
  function loadSources(done) {
    if (!isTizen) {
      sources = [{ type: "TV", number: 1, connected: true }, { type: "HDMI", number: 1, connected: true },
        { type: "HDMI", number: 2, connected: true }, { type: "HDMI", number: 3, connected: false }];
      done();
      return;
    }
    try {
      tizen.systeminfo.getPropertyValue("VIDEOSOURCE", function (v) {
        sources = [];
        var i, list = v.connected || [];
        for (i = 0; i < list.length; i++) sources.push({ type: list[i].type, number: list[i].number, connected: true, raw: list[i] });
        list = v.disconnected || [];
        for (i = 0; i < list.length; i++) sources.push({ type: list[i].type, number: list[i].number, connected: false, raw: list[i] });
        done();
      }, function (err) { sources = []; done(err); });
    } catch (e) { sources = []; done(e); }
  }
  function sourcesMsg(text) {
    if (!sourcesMsgEl) {
      sourcesMsgEl = document.createElement("div");
      sourcesMsgEl.className = "sources-msg";
      sourcesEl.appendChild(sourcesMsgEl);
    }
    sourcesMsgEl.textContent = text || "";
  }
  function renderSources(err) {
    sourcesList.innerHTML = "";
    sourceEls = [];
    sourcesMsg(err ? "Couldn't read the TV's inputs: " + (err.name || err.message || err) : "");
    sourcesSub.textContent = isTizen ? "Choose an input to watch" : "Preview \u2014 on the TV this lists your real inputs";
    sources.forEach(function (src, i) {
      var el = document.createElement("div");
      el.className = "source" + (src.connected ? "" : " off");
      el.innerHTML = (src.type === "TV" ? SVG.tv : SVG.inputs) +
        '<div class="source-name">' + escapeHtml(sourceLabel(src)) + "</div>" +
        '<div class="source-state">' + (src.connected ? "Connected" : "Nothing connected") + "</div>";
      el.addEventListener("click", function () { if (!wake()) { sourceIndex = i; focusSource(); watchSource(i); } });
      sourcesList.appendChild(el);
      sourceEls.push(el);
    });
    sourceIndex = Math.min(sourceIndex, Math.max(0, sources.length - 1));
    focusSource();
  }
  function focusSource() { for (var i = 0; i < sourceEls.length; i++) toggleClass(sourceEls[i], "on", i === sourceIndex); }
  function moveSource(d) { var i = sourceIndex + d; if (i >= 0 && i < sourceEls.length) { sourceIndex = i; focusSource(); sfx("move"); } }
  function openSources() {
    mode = "sources";
    setOverlayOpen(true);
    sourcesList.innerHTML = "";
    sourcesSub.textContent = "Loading inputs\u2026";
    showLayer(sourcesEl);
    loadSources(function (err) {
      sourceIndex = 0;
      for (var i = 0; i < sources.length; i++) if (sources[i].connected) { sourceIndex = i; break; }
      renderSources(err);
    });
  }
  function closeSources() { hideLayer(sourcesEl); setOverlayOpen(false); mode = "main"; }
  function watchSource(i) {
    var src = sources[i];
    if (!src) return;
    var name = sourceLabel(src);
    if (!isTizen) { sourcesMsg("Preview mode \u2014 on the TV this switches to " + name); return; }
    if (!hasTvWindow) { sourcesMsg("This TV doesn't expose the input API to apps."); return; }
    sourcesMsg("Switching to " + name + "\u2026");
    var fail = function (e) { sourcesMsg("Couldn't switch to " + name + ": " + ((e && (e.name || e.message)) || "error")); };
    var showInApp = function () {
      try {
        tizen.tvwindow.show(function () { startViewing(name); }, fail, ["0px", "0px", W + "px", H + "px"], "MAIN", "BEHIND");
      } catch (e) { fail(e); }
    };
    try {
      tizen.tvwindow.setSource(src.raw, function () {
        try {
          tizen.application.launch("org.tizen.tv-viewer", function () {
            hideLayer(sourcesEl);
            setOverlayOpen(false);
            mode = "main";
          }, showInApp);
        } catch (e) { showInApp(); }
      }, fail, "MAIN");
    } catch (e) { fail(e); }
  }
  function startViewing(name) {
    mode = "viewer";
    stopStars();
    document.documentElement.classList.add("viewing");
    viewerHint.innerHTML = escapeHtml(name) + key(BACK_LABEL);
    flashViewerHint();
  }
  function flashViewerHint() {
    viewerHint.classList.remove("faded");
    clearTimeout(viewerHintTimer);
    viewerHintTimer = setTimeout(function () { viewerHint.classList.add("faded"); }, 3000);
  }
  function stopViewing() {
    try { tizen.tvwindow.hide(function () {}, function () {}, "MAIN"); } catch (e) { /* ignore */ }
    document.documentElement.classList.remove("viewing");
    mode = "sources";
    if (S.stars && !LITE) startStars();
    sourcesMsg("");
  }

  /* ================= Customize (home screen settings) ================= */
  var settingsEl = $("settings"), settingsList = $("settings-list");
  var IDLE_OPTS = [0, 60, 90, 120, 300, 600];
  function idleName(s) { return !s ? "Off" : s < 60 || s % 60 ? s + " s" : (s / 60) + " min"; }
  function onOff(v) { return v ? "On" : "Off"; }

  var ROWS = [
    { key: "theme", label: "Theme", opts: THEME_KEYS, name: function (v) { return THEMES[v].name; } },
    { key: "wallpaper", label: "Wallpaper", opts: WALL_KEYS, name: function (v) { return WALLPAPERS[v] ? WALLPAPERS[v].name : v; } },
    { key: "dim", label: "Wallpaper dim", opts: [0, 25, 50, 75], name: function (v) { return v + "%"; } },
    { key: "accent", label: "Accent colour", opts: ACCENT_KEYS, name: function (v) { return ACCENTS[v].name; } },
    { key: "glow", label: "Sun glow", opts: [true, false], name: onOff },
    { key: "ring", label: "Orbit ring", opts: [true, false], name: onOff },
    { key: "stars", label: "Stars", opts: [true, false], name: function (v) { return onOff(v) + (v && LITE ? " (off in Lite)" : ""); } },
    { key: "snow", label: "Snow", opts: ["auto", "on", "off"], name: function (v) { return v === "auto" ? "Auto (December)" : v === "on" ? "On" : "Off"; } },
    { key: "clock", label: "Clock", opts: ["12", "24", "off"], name: function (v) { return v === "off" ? "Hidden" : v + "-hour"; } },
    { key: "weather", label: "Weather", opts: [true, false], name: function (v) { return v ? "Shown" : "Hidden"; } },
    { action: "city", label: "Weather city" },
    { key: "units", label: "Temperature", opts: ["celsius", "fahrenheit"], name: function (v) { return v === "fahrenheit" ? "\u00b0F" : "\u00b0C"; } },
    { key: "sounds", label: "Sounds", opts: [true, false], name: onOff },
    { key: "sfxVolume", label: "Sound volume", opts: ["low", "medium", "high"], name: function (v) { return v.charAt(0).toUpperCase() + v.slice(1); } },
    { key: "idle", label: "Ambient clock after", opts: IDLE_OPTS, name: idleName },
    { key: "lite", label: "Lite mode", opts: ["auto", "on", "off"], name: function (v) {
      return (v === "auto" ? "Auto" : v === "on" ? "On" : "Off") + (computeLiteFor(v) !== LITE ? " (on close)" : "");
    } },
    { action: "resetHome", label: "Reset home screen" },
    { action: "resetAll", label: "Reset all settings" }
  ];
  function computeLiteFor(v) { var old = S.lite; S.lite = v; var r = computeLite(); S.lite = old; return r; }

  var setIndex = 0, rowEls = [], confirmRow = -1;

  function rowValue(r) {
    if (r.action === "city") return S.weatherLoc ? S.weatherLoc.name : (WCFG.lat != null ? (WCFG.name || "From config") : "Not set");
    if (r.action) return confirmRow === ROWS.indexOf(r) ? "Press OK again to confirm" : "";
    return r.name(S[r.key]);
  }
  function renderSettings() {
    settingsList.innerHTML = "";
    rowEls = ROWS.map(function (r, i) {
      var el = document.createElement("div");
      el.className = "set-row" + (r.action ? " action" : "");
      el.innerHTML = '<span class="set-label">' + escapeHtml(r.label) + '</span><span class="set-value"></span>';
      el.addEventListener("click", function () { if (!wake()) { setIndex = i; focusSettings(); settingsOk(); } });
      settingsList.appendChild(el);
      return el;
    });
    ROWS.forEach(function (r, i) { refreshRow(i); });
    focusSettings();
  }
  function refreshRow(i) {
    var r = ROWS[i], v = rowValue(r);
    rowEls[i].lastChild.innerHTML = r.action === "city" ? escapeHtml(v) + " &rsaquo;" :
      r.action ? escapeHtml(v) : "&lsaquo; " + escapeHtml(v) + " &rsaquo;";
  }
  function focusSettings(dir) { if (rowEls.length && dir) sfx("move"); for (var i = 0; i < rowEls.length; i++) toggleClass(rowEls[i], "on", i === setIndex); }

  function changeSetting(dir) {
    var r = ROWS[setIndex];
    if (r.action) return;
    var opts = r.opts, i = opts.indexOf(S[r.key]);
    S[r.key] = opts[mod((i < 0 ? 0 : i) + dir, opts.length)];
    saveSettings();
    refreshRow(setIndex);
    var nv = S[r.key];
    sfx(nv === false || nv === "off" || nv === 0 ? "toggleOff" : "toggle");
    if (r.key === "idle") armIdle();
    else if (r.key === "units") { resetWeather(); }
    else if (r.key === "sfxVolume") { if (sfxOut) sfxOut.gain.value = sfxVolume(); }
    else if (r.key === "weather") { if (S.weather) startWeather(); applyTheme(); }
    else if (r.key !== "lite") applyTheme();
  }
  function settingsOk() {
    var r = ROWS[setIndex];
    if (!r.action) { changeSetting(1); return; }
    if (r.action === "city") { sfx("select"); openCity(); return; }
    if (confirmRow !== setIndex) { var was = confirmRow; confirmRow = setIndex; if (was >= 0) refreshRow(was); refreshRow(setIndex); return; }
    confirmRow = -1;
    if (r.action === "resetHome") {
      TILES = defaultTiles();
      save("kui.home", null);
      buildOrbit(0);
    } else {
      var liteBefore = LITE;
      S = clone(DEFAULTS);
      save("kui.settings", null);
      save("kui.home", null);
      TILES = defaultTiles();
      buildOrbit(0);
      applyTheme();
      if (computeLite() !== liteBefore) { location.reload(); return; }
    }
    renderSettings();
  }
  function moveSettings(d) {
    var i = setIndex + d;
    if (i < 0 || i >= ROWS.length) return;
    if (confirmRow >= 0) { var c = confirmRow; confirmRow = -1; refreshRow(c); }
    setIndex = i;
    focusSettings(d);
  }
  function openSettings() {
    mode = "settings";
    confirmRow = -1;
    setIndex = 0;
    renderSettings();
    showLayer(settingsEl);
    document.body.classList.add("customizing");
  }
  function closeSettings() {
    hideLayer(settingsEl);
    document.body.classList.remove("customizing");
    mode = "main";
    if (computeLite() !== LITE) location.reload();   // lite mode is fixed per session
  }

  /* ================= Easter eggs ================= */
  var KONAMI = [KEY.UP, KEY.UP, KEY.DOWN, KEY.DOWN, KEY.LEFT, KEY.RIGHT, KEY.LEFT, KEY.RIGHT];
  var eggSeq = [], zeroCount = 0, zeroTime = 0, uwu = false;
  var brandEl = document.querySelector(".brand-text");

  function eggKeys(k) {
    // Konami code (without B/A — the remote has none): unlocks Synthwave.
    eggSeq.push(k);
    if (eggSeq.length > KONAMI.length) eggSeq.shift();
    if (eggSeq.join(",") === KONAMI.join(",")) { eggSeq = []; setTimeout(konami, 450); }
    // Press 0 five times.
    if (k === 48) {
      var t = now();
      zeroCount = t - zeroTime < 1500 ? zeroCount + 1 : 1;
      zeroTime = t;
      if (zeroCount >= 5) {
        zeroCount = 0;
        uwu = !uwu;
        brandEl.textContent = uwu ? "K-UwU://" : "K-UI://";
        sfx("egg");
        toast(uwu ? "uwu" : "ok, back to business");
      }
    }
  }

  function konami() {
    sfx("egg");
    warp(function () {
      S.unlocked = true;
      unlockExtras();
      S.theme = "synthwave";
      S.wallpaper = "retro";
      S.dim = 0;
      saveSettings();
      applyTheme();
      toast("Synthwave unlocked \u2014 it's in Customize now", 3200);
    });
  }

  // Hyperspace jump: streaks fly out from the centre for about a second.
  function warp(done) {
    var cv = $("warp"), ctx = cv.getContext("2d"), cx = W / 2, cy = H / 2;
    if (reduceMotion) { done(); return; }
    var lines = [];
    for (var i = 0; i < (LITE ? 70 : 160); i++) {
      lines.push({ a: Math.random() * Math.PI * 2, d: 20 + Math.random() * 200, v: 0.6 + Math.random() * 1.6 });
    }
    cv.classList.add("on");
    var t0 = now();
    (function frame() {
      var t = (now() - t0) / 1000;
      ctx.fillStyle = "rgba(4,2,16," + (t < 0.15 ? 0.4 : 0.32) + ")";
      ctx.fillRect(0, 0, W, H);
      ctx.strokeStyle = "rgba(255,255,255,0.9)";
      ctx.lineWidth = 2;
      ctx.beginPath();
      for (var i = 0; i < lines.length; i++) {
        var l = lines[i], r0 = l.d * (1 + t * t * 12 * l.v), r1 = r0 * (1.08 + t * 0.6);
        ctx.moveTo(cx + Math.cos(l.a) * r0, cy + Math.sin(l.a) * r0);
        ctx.lineTo(cx + Math.cos(l.a) * r1, cy + Math.sin(l.a) * r1);
      }
      ctx.stroke();
      if (t < 1.1) { raf(frame); return; }
      done();
      ctx.fillStyle = "#fff";
      ctx.fillRect(0, 0, W, H);
      cv.style.opacity = "1";
      var f0 = now();
      (function fade() {
        var p = (now() - f0) / 350;
        cv.style.opacity = String(Math.max(0, 1 - p));
        if (p < 1) raf(fade); else { cv.classList.remove("on"); cv.style.opacity = ""; ctx.clearRect(0, 0, W, H); }
      })();
    })();
  }

  /* Snow. Each depth is ONE canvas, drawn once at half resolution (soft
     flakes, a quarter of the texture memory) and holding the flake pattern
     twice, stacked. CSS slides that single layer down by one tile on a loop,
     so it repeats seamlessly: no per-frame JavaScript and no per-flake
     layers. Full mode adds a second, slower depth and a gentle sway.
     Setting: Auto (December) / On / Off; ?snow=1 forces it on. */
  var snowBox = $("snow"), snowBuilt = false;
  var snowForced = /[?&]snow=1/.test(location.search);
  function snowWanted() {
    return snowForced || S.snow === "on" || (S.snow === "auto" && new Date().getMonth() === 11);
  }
  function buildSnow() {
    var TW = 960, TH = 540;                     // tile size (half of 1920x1080)
    var layers = LITE
      ? [{ cls: "near", n: 60, r: [0.6, 1.9], a: [0.35, 0.85] }]
      : [{ cls: "far", n: 80, r: [0.45, 1.0], a: [0.25, 0.55] },
         { cls: "near", n: 34, r: [1.0, 2.1], a: [0.55, 0.9] }];
    var rnd = function (p) { return p[0] + Math.random() * (p[1] - p[0]); };
    layers.forEach(function (L) {
      var cv = document.createElement("canvas");
      cv.width = TW;
      cv.height = TH * 2;
      cv.className = "snow-layer " + L.cls;
      var c = cv.getContext("2d");
      c.fillStyle = "#fff";
      for (var i = 0; i < L.n; i++) {
        var x = Math.random() * TW, y = Math.random() * TH, r = rnd(L.r), a = rnd(L.a);
        // Draw every flake at each wrapped position so the tile loops seamlessly.
        for (var dy = -TH; dy <= TH * 2; dy += TH) {
          for (var dx = -TW; dx <= TW; dx += TW) {
            c.globalAlpha = a * 0.22;           // faint halo
            c.beginPath(); c.arc(x + dx, y + dy, r * 2.2, 0, 6.2832); c.fill();
            c.globalAlpha = a;
            c.beginPath(); c.arc(x + dx, y + dy, r, 0, 6.2832); c.fill();
          }
        }
      }
      snowBox.appendChild(cv);
    });
    snowBuilt = true;
  }
  function applySnow() {
    var on = snowWanted();
    if (on && !snowBuilt) buildSnow();
    snowBox.style.display = on ? "" : "none";
  }

  /* ================= Weather city search =================
     On-screen keyboard (works with any remote), then Open-Meteo's free
     geocoding search. In a browser you can also just type. */
  var cityEl = $("city"), cityTextEl = $("city-text"), cityKeysEl = $("city-keys"), cityResultsEl = $("city-results");
  var KEYROWS = [
    "ABCDEFGHIJ".split(""), "KLMNOPQRST".split(""), "UVWXYZ-'.,".split(""), "1234567890".split(""),
    [{ label: "Space", v: " " }, { label: "Delete", a: "del" }, { label: "Clear", a: "clear" },
     { label: "Search", a: "search" }, { label: "Automatic", a: "auto" }]
  ];
  var cityQuery = "", cRow = 0, cCol = 0, cFocus = "keys", cResults = [], cResIndex = 0, keyEls = [], resEls = [], typedPhysically = false;

  function renderCityKeys() {
    cityKeysEl.innerHTML = "";
    keyEls = KEYROWS.map(function (row, r) {
      var rowEl = document.createElement("div");
      rowEl.className = "key-row";
      cityKeysEl.appendChild(rowEl);
      return row.map(function (kk, c) {
        var el = document.createElement("div");
        el.className = "key" + (typeof kk === "string" ? "" : " wide");
        el.textContent = typeof kk === "string" ? kk : kk.label;
        el.addEventListener("click", function () { if (!wake()) { cRow = r; cCol = c; cFocus = "keys"; focusCity(); pressCityKey(); } });
        rowEl.appendChild(el);
        return el;
      });
    });
  }
  function focusCity() {
    for (var r = 0; r < keyEls.length; r++) for (var c = 0; c < keyEls[r].length; c++)
      toggleClass(keyEls[r][c], "on", cFocus === "keys" && r === cRow && c === cCol);
    for (var i = 0; i < resEls.length; i++) toggleClass(resEls[i], "on", cFocus === "results" && i === cResIndex);
  }
  function setCityText() { cityTextEl.textContent = cityQuery; }
  function cityMsg(text) { cityResultsEl.innerHTML = '<div class="city-msg">' + escapeHtml(text) + "</div>"; resEls = []; cResults = []; }

  function citySearch() {
    var q = cityQuery.replace(/^\s+|\s+$/g, "");
    if (q.length < 2) { cityMsg("Type at least 2 letters"); sfx("error"); return; }
    cityMsg("Searching\u2026");
    getJSON("//geocoding-api.open-meteo.com/v1/search?count=6&language=en&format=json&name=" + encodeURIComponent(q), function (d) {
      cResults = (d && d.results) || [];
      if (!cResults.length) { cityMsg("No places called \u201c" + q + "\u201d"); sfx("error"); return; }
      cityResultsEl.innerHTML = "";
      resEls = cResults.map(function (p, i) {
        var el = document.createElement("div");
        el.className = "result";
        el.innerHTML = '<div class="result-name">' + escapeHtml(p.name) + '</div><div class="result-where">' +
          escapeHtml([p.admin1, p.country].filter(Boolean).join(", ")) + "</div>";
        el.addEventListener("click", function () { if (!wake()) { cResIndex = i; pickCity(); } });
        cityResultsEl.appendChild(el);
        return el;
      });
      cFocus = "results";
      cResIndex = 0;
      focusCity();
      sfx("menu");
    }, function () { cityMsg("Couldn't reach the search service. Check the TV's internet."); sfx("error"); });
  }
  function pickCity() {
    var p = cResults[cResIndex];
    if (!p) return;
    S.weatherLoc = { name: p.name + (p.admin1 ? ", " + p.admin1 : ""), lat: +p.latitude.toFixed(3), lon: +p.longitude.toFixed(3) };
    if (!S.weather) S.weather = true;
    saveSettings();
    sfx("success");
    closeCity();
    applyTheme();
    resetWeather();
    toast("Weather: " + S.weatherLoc.name);
  }
  function pressCityKey() {
    var kk = KEYROWS[cRow][cCol];
    if (kk.a === "del" || kk.a === "clear") sfx("erase");
    else if (kk.a === "search") sfx("select");
    else if (typeof kk === "string" || kk.v) sfx("typing");
    else sfx("select");
    if (typeof kk === "string") { if (cityQuery.length < 40) cityQuery += kk; setCityText(); return; }
    if (kk.v) { if (cityQuery.length < 40) cityQuery += kk.v; setCityText(); }
    else if (kk.a === "del") { cityQuery = cityQuery.slice(0, -1); setCityText(); }
    else if (kk.a === "clear") { cityQuery = ""; setCityText(); cityMsg(""); }
    else if (kk.a === "search") citySearch();
    else if (kk.a === "auto") {
      S.weatherLoc = null;
      saveSettings();
      closeCity();
      resetWeather();
      toast("Weather location: automatic");
    }
  }
  function openCity() {
    if (!keyEls.length) renderCityKeys();
    cityQuery = S.weatherLoc ? S.weatherLoc.name.split(",")[0] : "";
    setCityText();
    cityMsg("");
    cRow = 0; cCol = 0; cFocus = "keys"; typedPhysically = false;
    focusCity();
    showLayer(cityEl);
    mode = "city";
  }
  function closeCity() {
    hideLayer(cityEl);
    mode = "settings";
    if (rowEls.length) ROWS.forEach(function (r, i) { refreshRow(i); });
  }
  function cityKey(e) {
    var k = e.keyCode;
    e.preventDefault();
    // Typing on a real keyboard (desktop preview or a USB keyboard on the
    // TV), or number keys on the remote. The remote never sends letters.
    if ((k >= 65 && k <= 90) || (k === 32 && typedPhysically) || k === 189 || k === 222 || k === 190 || k === 188) {
      var ch = k === 32 ? " " : k === 189 ? "-" : k === 222 ? "'" : k === 190 ? "." : k === 188 ? "," : String.fromCharCode(k);
      if (cityQuery.length < 40) cityQuery += ch;
      setCityText(); typedPhysically = true; sfx("typing");
      return;
    }
    if (k >= 48 && k <= 57) { if (cityQuery.length < 40) cityQuery += String.fromCharCode(k); setCityText(); sfx("typing"); return; }
    if (k === KEY.BACKSPACE) { cityQuery = cityQuery.slice(0, -1); setCityText(); sfx("erase"); return; }
    if (k === KEY.BACK || k === KEY.ESC) { sfx("back"); closeCity(); return; }
    if (cFocus === "results") {
      if (k === KEY.UP) { if (cResIndex > 0) { cResIndex--; focusCity(); sfx("move"); } }
      else if (k === KEY.DOWN) { if (cResIndex < resEls.length - 1) { cResIndex++; focusCity(); sfx("move"); } }
      else if (k === KEY.LEFT) { cFocus = "keys"; focusCity(); sfx("move"); }
      else if (k === KEY.ENTER) pickCity();
      return;
    }
    if (k === KEY.ENTER && typedPhysically) { typedPhysically = false; citySearch(); return; }
    var row = KEYROWS[cRow];
    if (k === KEY.LEFT) { if (cCol > 0) cCol--; }
    else if (k === KEY.RIGHT) {
      if (cCol < row.length - 1) cCol++;
      else if (resEls.length) { cFocus = "results"; }
    }
    else if (k === KEY.UP) { if (cRow > 0) { cRow--; cCol = Math.min(Math.round(cCol * (KEYROWS[cRow].length - 1) / Math.max(1, row.length - 1)), KEYROWS[cRow].length - 1); } }
    else if (k === KEY.DOWN) { if (cRow < KEYROWS.length - 1) { cRow++; cCol = Math.min(Math.round(cCol * (KEYROWS[cRow].length - 1) / Math.max(1, row.length - 1)), KEYROWS[cRow].length - 1); } }
    else if (k === KEY.ENTER) { pressCityKey(); return; }
    else return;
    focusCity();
    sfx("move");
  }

  /* ================= Debug readout ================= */
  var debugEl = $("debug"), debugOn = false, fpsFrames = 0, fpsSince = 0, fpsValue = 0;
  function debugText() {
    return "viewport  " + window.innerWidth + "x" + window.innerHeight + "  dpr " + (window.devicePixelRatio || 1) + "\n" +
      "scale     " + stageScale.toFixed(3) + "\n" +
      "lite      " + LITE + "   tizen " + isTizen + "   tvwindow " + hasTvWindow + "\n" +
      "mode      " + mode + "   theme " + S.theme + "   wall " + S.wallpaper + "\n" +
      "sounds    " + (!S.sounds ? "off" : (actx ? "web audio" : "audio elements") + ", " + Object.keys(sfxBuf).length + " decoded") + "\n" +
      "fps       " + fpsValue + "\n" +
      "apps      " + installed.length + " listed, " + TILES.length + " on home\n" +
      "launches  " + (launchLog.length ? launchLog.join(" | ") : "none yet") + "\n" +
      "ua        " + navigator.userAgent.slice(0, 90);
  }
  function debugFrame() {
    if (!debugOn) return;
    fpsFrames++;
    var t = now();
    if (t - fpsSince >= 1000) {
      fpsValue = Math.round(fpsFrames * 1000 / (t - fpsSince));
      fpsFrames = 0; fpsSince = t;
      debugEl.textContent = debugText();
    }
    raf(debugFrame);
  }
  function toggleDebug() {
    debugOn = !debugOn;
    toggleClass(debugEl, "show", debugOn);
    if (debugOn) { fpsFrames = 0; fpsSince = now(); debugEl.textContent = debugText(); raf(debugFrame); }
  }

  /* ================= Input =================
     OK is tap-or-hold on Home and in Apps: a quick press opens, holding
     ~half a second opens the options menu. Key repeats while held are
     ignored everywhere, so a hold never also selects inside the menu. If the
     TV never sends key-up, the hold timer still fires and the menu's first
     item is "Open", so nothing gets stuck. */
  var HOLD_MS = 550;
  var okDown = false, okLast = 0, okHeld = false, okTimer = 0, okTap = null;

  function okStart(tap, hold) {
    okHeld = false;
    okTap = tap;
    clearTimeout(okTimer);
    okTimer = setTimeout(function () { okHeld = true; okTap = null; hold(); }, HOLD_MS);
  }

  document.addEventListener("keyup", function (e) {
    if (!isOk(e.keyCode)) return;
    okDown = false;
    clearTimeout(okTimer);
    var tap = okTap;
    okTap = null;
    if (tap && !okHeld) tap();
  });

  document.addEventListener("keydown", function (e) {
    var k = e.keyCode;
    if (k === KEY.RED || (!isTizen && k === KEY.D)) { e.preventDefault(); toggleDebug(); return; }

    if (isOk(k)) {
      var t = now(), repeat = okDown && t - okLast < 400;
      okLast = t;
      e.preventDefault();
      if (repeat) return;      // held key auto-repeat
      okDown = true;
    }
    if (wake()) { e.preventDefault(); okTap = null; clearTimeout(okTimer); return; }
    if (mode === "city") { cityKey(e); return; }
    if (isBack(k) && mode !== "main" && mode !== "viewer") sfx("back");

    if (mode === "viewer") {
      e.preventDefault();
      if (isBack(k)) stopViewing(); else flashViewerHint();
      return;
    }
    if (mode === "menu") {
      e.preventDefault();
      if (k === KEY.UP) { if (menuIndex > 0) { menuIndex--; focusMenu(-1); } }
      else if (k === KEY.DOWN) { if (menuIndex < menuItems.length - 1) { menuIndex++; focusMenu(1); } }
      else if (isOk(k)) runMenu();
      else if (isBack(k)) closeMenu();
      return;
    }
    if (mode === "settings") {
      e.preventDefault();
      if (k === KEY.UP) moveSettings(-1);
      else if (k === KEY.DOWN) moveSettings(1);
      else if (k === KEY.LEFT) changeSetting(-1);
      else if (k === KEY.RIGHT) changeSetting(1);
      else if (isOk(k)) settingsOk();
      else if (isBack(k)) closeSettings();
      return;
    }
    if (mode === "sources") {
      e.preventDefault();
      if (k === KEY.LEFT || k === KEY.UP) moveSource(-1);
      else if (k === KEY.RIGHT || k === KEY.DOWN) moveSource(1);
      else if (isOk(k)) watchSource(sourceIndex);
      else if (isBack(k)) closeSources();
      return;
    }
    if (mode === "launch") {
      if (isBack(k) || isOk(k)) { e.preventDefault(); closeLaunch(); }
      return;
    }
    if (mode === "drawer") {
      e.preventDefault();
      if (k === KEY.LEFT) moveDrawer(-1, 0);
      else if (k === KEY.RIGHT) moveDrawer(1, 0);
      else if (k === KEY.UP) moveDrawer(0, -1);
      else if (k === KEY.DOWN) moveDrawer(0, 1);
      else if (isOk(k)) okStart(openDrawerApp, drawerMenu);
      else if (isBack(k)) closeDrawer();
      else if (k === 48) { showHidden = !showHidden; drawerIndex = 0; drawerScroll = 0; drawerFocused = null; renderDrawer(); }
      else if (k === KEY.GREEN || (!isTizen && k === KEY.H)) { var a = drawerItems[drawerIndex]; if (a) toggleHidden(a); }
      else if (!isTizen && k === KEY.M) drawerMenu();
      return;
    }

    // main
    eggKeys(k);
    if (k === KEY.DOWN || k === KEY.RIGHT) { e.preventDefault(); step(1); }
    else if (k === KEY.UP || k === KEY.LEFT) { e.preventDefault(); step(-1); }
    else if (isOk(k)) okStart(openTile, homeMenu);
    else if (k === KEY.HOME) { e.preventDefault(); goTo(0); }
    else if (k === KEY.END) { e.preventDefault(); goTo(N - 1); }
    else if (k >= 49 && k <= 57 && k - 49 < N) { e.preventDefault(); goTo(k - 49); }
    else if (!isTizen && k === KEY.M) homeMenu();
    else if (k === KEY.BACK) { e.preventDefault(); hideSelf(!CFG.backHidesApp); }
  });

  // Mouse wheel / trackpad (desktop preview).
  var wheelAcc = 0, wheelLock = 0;
  function onWheel(e) {
    e.preventDefault();
    if (wake()) return;
    var dy = e.deltaY !== undefined ? e.deltaY : -(e.wheelDelta || 0), dx = e.deltaX || 0, t = now();
    if (t < wheelLock) return;
    wheelAcc += Math.abs(dy) > Math.abs(dx) ? dy : dx;
    if (Math.abs(wheelAcc) < 40) return;
    var dir = wheelAcc > 0 ? 1 : -1;
    wheelAcc = 0;
    wheelLock = t + 140;
    if (mode === "main") step(dir);
    else if (mode === "drawer") moveDrawer(0, dir);
    else if (mode === "settings") moveSettings(dir);
  }
  if ("onwheel" in document) window.addEventListener("wheel", onWheel, { passive: false });
  else window.addEventListener("mousewheel", onWheel);

  var swipeY = null;
  window.addEventListener("touchstart", function (e) { swipeY = e.touches[0].clientY; });
  window.addEventListener("touchmove", function (e) {
    if (swipeY === null || mode !== "main") return;
    var dy = e.touches[0].clientY - swipeY;
    if (Math.abs(dy) > 60) { step(dy < 0 ? 1 : -1); swipeY = e.touches[0].clientY; }
  });
  window.addEventListener("touchend", function () { swipeY = null; });

  launch.addEventListener("click", function () { if (!wake()) closeLaunch(); });

  /* ================= Ambient (idle) mode ================= */
  var ambientEl = $("ambient"), ambientInner = $("ambient-inner");
  var idleMatch = /[?&]idle=(\d+)/.exec(location.search);
  var idleTimer = 0, driftTimer = 0, ambient = false;
  function idleMs() { return (idleMatch ? +idleMatch[1] : S.idle) * 1000; }
  function drift() {
    setTransform(ambientInner, "translate(" + ((Math.random() - 0.5) * 560).toFixed(0) + "px," + ((Math.random() - 0.5) * 300).toFixed(0) + "px)");
  }
  function sleep() {
    if (document.hidden || mode === "viewer" || mode === "settings") { armIdle(); return; }
    ambient = true;
    showLayer(ambientEl);
    drift();
    driftTimer = setInterval(drift, 60000);
  }
  function armIdle() {
    clearTimeout(idleTimer);
    if (idleMs() > 0) idleTimer = setTimeout(sleep, idleMs());
  }
  function wake() {
    armIdle();
    if (!ambient) return false;
    ambient = false;
    clearInterval(driftTimer);
    hideLayer(ambientEl);
    return true;
  }
  var lastMouse = "";
  window.addEventListener("mousemove", function (e) {
    var p = e.screenX + "," + e.screenY;
    if (p !== lastMouse) { lastMouse = p; wake(); }
  });
  armIdle();

  /* ================= Starfield (full mode only) ================= */
  var stars = $("stars"), sctx = null, starList = [], starTimer = 0, starRunning = false;
  var STAR_FPS = isTizen ? 12 : 30;
  function seedStars() {
    sctx = stars.getContext("2d");
    for (var i = 0; i < 140; i++) {
      starList.push({
        x: Math.random() * stars.width, y: Math.random() * stars.height,
        r: Math.random() < 0.08 ? 1.6 : 0.5 + Math.random() * 0.8,
        base: 0.25 + Math.random() * 0.55, speed: 0.4 + Math.random() * 1.4, phase: Math.random() * Math.PI * 2
      });
    }
  }
  function drawStars() {
    var w = stars.width, h = stars.height, t = now() / 1000;
    sctx.clearRect(0, 0, w, h);
    sctx.fillStyle = "#fff8ef";
    for (var i = 0; i < starList.length; i++) {
      var s = starList[i];
      var fade = 1 - Math.max(0, (s.y / h - 0.35) / 0.65);
      var a = reduceMotion ? s.base : s.base * (0.55 + 0.45 * Math.sin(t * s.speed + s.phase));
      sctx.globalAlpha = Math.max(0, a * fade);
      sctx.beginPath();
      sctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
      sctx.fill();
    }
    if (starRunning && !reduceMotion) starTimer = setTimeout(drawStars, 1000 / STAR_FPS);
  }
  function startStars() {
    if (starRunning || LITE) return;
    if (!sctx) seedStars();
    stars.style.display = "";
    starRunning = true;
    drawStars();
  }
  function stopStars() {
    starRunning = false;
    clearTimeout(starTimer);
    if (!S.stars || LITE) stars.style.display = "none";
  }

  /* ================= Weather ================= */
  var weatherIcon = $("weather-icon"), weatherTemp = $("weather-temp"),
    weatherCond = $("weather-cond"), weatherLoc = $("weather-loc"), ambientWeather = $("ambient-weather");
  var WCFG = CFG.weather || {};
  var WEATHER_KEY = "kui.weather", WEATHER_TTL = 30 * 60 * 1000, weatherInterval = 0;

  var WICON = {
    sun: '<svg viewBox="0 0 48 48"><circle cx="24" cy="24" r="9" fill="#ffd166"/><g stroke="#ffd166" stroke-width="3" stroke-linecap="round"><path d="M24 5v5M24 38v5M5 24h5M38 24h5M10.6 10.6l3.5 3.5M33.9 33.9l3.5 3.5M10.6 37.4l3.5-3.5M33.9 14.1l3.5-3.5"/></g></svg>',
    moon: '<svg viewBox="0 0 48 48"><path d="M31 8a17 17 0 1 0 9 26A14 14 0 0 1 31 8z" fill="#f3e6c4"/></svg>',
    partly: '<svg viewBox="0 0 48 48"><circle cx="18" cy="18" r="8" fill="#ffd166"/><g stroke="#ffd166" stroke-width="2.6" stroke-linecap="round"><path d="M18 3v4M3 18h4M7.4 7.4l2.8 2.8M28.6 7.4l-2.8 2.8"/></g><path d="M16 40h20a8 8 0 0 0 0-16 11 11 0 0 0-20 3 6.5 6.5 0 0 0 0 13z" fill="#e8eef7"/></svg>',
    cloud: '<svg viewBox="0 0 48 48"><path d="M13 38h22a9 9 0 0 0 0-18 12 12 0 0 0-22 3.5A7.3 7.3 0 0 0 13 38z" fill="#d7dfea"/></svg>',
    fog: '<svg viewBox="0 0 48 48"><g stroke="#d7dfea" stroke-width="3.2" stroke-linecap="round"><path d="M8 16h32M5 24h38M10 32h28M14 40h20"/></g></svg>',
    rain: '<svg viewBox="0 0 48 48"><path d="M13 30h22a8.5 8.5 0 0 0 0-17 11.5 11.5 0 0 0-21 3.3A6.9 6.9 0 0 0 13 30z" fill="#d7dfea"/><g stroke="#7dd3fc" stroke-width="3" stroke-linecap="round"><path d="M16 35l-2 6M24 35l-2 6M32 35l-2 6"/></g></svg>',
    snow: '<svg viewBox="0 0 48 48"><path d="M13 30h22a8.5 8.5 0 0 0 0-17 11.5 11.5 0 0 0-21 3.3A6.9 6.9 0 0 0 13 30z" fill="#d7dfea"/><g fill="#fff"><circle cx="16" cy="37" r="2.2"/><circle cx="24" cy="41" r="2.2"/><circle cx="32" cy="37" r="2.2"/></g></svg>',
    storm: '<svg viewBox="0 0 48 48"><path d="M13 28h22a8.5 8.5 0 0 0 0-17 11.5 11.5 0 0 0-21 3.3A6.9 6.9 0 0 0 13 28z" fill="#aab4c4"/><path d="M25 27l-6 10h6l-3 8 9-12h-6l3-6z" fill="#ffd166"/></svg>'
  };
  function wmo(code) {
    if (code === 0) return ["sun", "Clear"];
    if (code === 1) return ["sun", "Mainly clear"];
    if (code === 2) return ["partly", "Partly cloudy"];
    if (code === 3) return ["cloud", "Overcast"];
    if (code === 45 || code === 48) return ["fog", "Fog"];
    if (code >= 51 && code <= 57) return ["rain", "Drizzle"];
    if (code >= 61 && code <= 67) return ["rain", "Rain"];
    if (code >= 71 && code <= 77) return ["snow", "Snow"];
    if (code >= 80 && code <= 82) return ["rain", "Showers"];
    if (code === 85 || code === 86) return ["snow", "Snow showers"];
    if (code >= 95) return ["storm", "Thunderstorm"];
    return ["cloud", ""];
  }
  function showWeather(w) {
    var m = wmo(w.code), icon = (!w.isDay && m[0] === "sun") ? "moon" : m[0];
    weatherIcon.innerHTML = WICON[icon];
    weatherTemp.textContent = Math.round(w.temp) + "\u00b0";
    weatherCond.textContent = m[1];
    weatherLoc.textContent = w.place || "";
    weatherLoc.style.display = w.place ? "" : "none";
    weatherEl.classList.remove("prompt");
    weatherEl.classList.add("loaded");
    ambientWeather.innerHTML = S.weather ? WICON[icon] + escapeHtml(Math.round(w.temp) + "\u00b0 \u00b7 " + m[1]) : "";
  }
  // https first, then http: a 2016 TV may lack newer root certificates.
  function getJSON(path, ok, fail) {
    var schemes = location.protocol === "https:" ? ["https:"] : ["https:", "http:"];
    (function attempt(i) {
      if (i >= schemes.length) { if (fail) fail(); return; }
      var x = new XMLHttpRequest();
      x.open("GET", schemes[i] + path, true);
      x.timeout = 10000;
      x.onload = function () {
        if (x.status !== 200) { attempt(i + 1); return; }
        var d;
        try { d = JSON.parse(x.responseText); } catch (e) { attempt(i + 1); return; }
        ok(d);
      };
      x.onerror = x.ontimeout = function () { attempt(i + 1); };
      x.send();
    })(0);
  }
  var cachedWeather = load(WEATHER_KEY, null);
  if (cachedWeather && S.weather) showWeather(cachedWeather);

  function fetchWeather(lat, lon, name) {
    var unit = S.units === "fahrenheit" ? "&temperature_unit=fahrenheit" : "";
    getJSON("//api.open-meteo.com/v1/forecast?latitude=" + lat + "&longitude=" + lon +
      "&current=temperature_2m,weather_code,is_day&timezone=auto" + unit, function (d) {
      var cur = d && d.current;
      if (!cur) return;
      var w = { code: cur.weather_code, temp: cur.temperature_2m, isDay: cur.is_day, place: name || "", t: Date.now() };
      function finish() { cachedWeather = w; showWeather(w); save(WEATHER_KEY, w); }
      if (w.place) { finish(); return; }
      getJSON("//api.bigdatacloud.net/data/reverse-geocode-client?latitude=" + lat + "&longitude=" + lon + "&localityLanguage=en",
        function (g) { w.place = [g.locality || g.city, g.principalSubdivision].filter(Boolean).join(", "); finish(); }, finish);
    });
  }
  // Location: city picked in Customize > config.js > device geolocation.
  // If none works, the card asks you to pick a city.
  function refreshWeather() {
    if (!S.weather) return;
    if (S.weatherLoc) { fetchWeather(S.weatherLoc.lat, S.weatherLoc.lon, S.weatherLoc.name); return; }
    if (WCFG.lat != null && WCFG.lon != null) { fetchWeather(WCFG.lat, WCFG.lon, WCFG.name || ""); return; }
    if (!navigator.geolocation) { weatherPrompt(); return; }
    try {
      navigator.geolocation.getCurrentPosition(function (p) {
        fetchWeather(p.coords.latitude.toFixed(3), p.coords.longitude.toFixed(3));
      }, weatherPrompt, { timeout: 10000, maximumAge: WEATHER_TTL });
    } catch (e) { weatherPrompt(); }
  }
  function weatherPrompt() {
    if (cachedWeather || !S.weather) return;
    weatherIcon.innerHTML = WICON.partly;
    weatherTemp.textContent = "Add your city";
    weatherCond.textContent = "Customize \u203a Weather city";
    weatherLoc.style.display = "none";
    weatherEl.classList.add("loaded");
    weatherEl.classList.add("prompt");
  }
  // Forget the cached reading (new city or units) and fetch again.
  function resetWeather() {
    cachedWeather = null;
    save(WEATHER_KEY, null);
    weatherEl.classList.remove("loaded");
    weatherEl.classList.remove("prompt");
    ambientWeather.innerHTML = "";
    refreshWeather();
  }
  function startWeather() {
    if (!S.weather) return;
    if (cachedWeather) showWeather(cachedWeather);
    if (!cachedWeather || Date.now() - cachedWeather.t > WEATHER_TTL) refreshWeather();
    if (!weatherInterval) weatherInterval = setInterval(refreshWeather, WEATHER_TTL);
  }

  /* ================= Boot =================
     "K://" expands to "K-UI://"; each letter of "-UI" scrambles through
     random glyphs and locks in left to right, then the launcher fades in.

     The whole timeline is driven per frame from JS and only starts once the
     page has loaded and painted its first frame. (Timers started at script
     load can expire before a slow TV has drawn anything, so the animation
     was never seen.) */
  var boot = $("boot"), bootMid = $("boot-mid");
  var GLYPHS = "ABCDEFGHJKLMNPQRSTUVWXYZ0123456789#$%&*+=<>/\\";
  function randGlyph() { return GLYPHS.charAt((Math.random() * GLYPHS.length) | 0); }
  var word = bootMid.textContent, cells = [];
  bootMid.innerHTML = "";
  for (var ci = 0; ci < word.length; ci++) {
    var cell = document.createElement("span");
    cell.className = "boot-ch";
    cell.textContent = word.charAt(ci);
    var glyph = document.createElement("span");
    glyph.className = "boot-glyph";
    glyph.textContent = randGlyph();
    cell.appendChild(glyph);
    bootMid.appendChild(cell);
    cells.push({ cell: cell, g: glyph, locked: false, next: 0 });
  }
  // Timeline (ms from the first painted frame).
  var B_EXPAND = 120, B_EXPAND_DUR = 340, B_LOCK0 = 300, B_LOCK_GAP = 120,
    B_FADE = B_LOCK0 + (cells.length - 1) * B_LOCK_GAP + 300, B_FADE_DUR = 320;
  if (reduceMotion) { B_EXPAND = 0; B_EXPAND_DUR = 1; B_LOCK0 = 0; B_LOCK_GAP = 0; B_FADE = 200; B_FADE_DUR = 1; }

  var booted = false;
  function startBoot() {
    if (booted) return;
    booted = true;
    // Take over from the CSS transitions: measure "-UI", then animate width.
    bootMid.style.webkitTransition = bootMid.style.transition = "none";
    boot.style.webkitTransition = boot.style.transition = "none";
    bootMid.style.maxWidth = "none";
    var fullW = bootMid.offsetWidth || 200;
    bootMid.style.maxWidth = "0px";
    bootMid.style.opacity = "1";
    var t0 = 0, uiShown = false, opened = false;
    function frame() {
      var t = now();
      if (!t0) t0 = t;
      var e = t - t0;
      var ex = Math.max(0, Math.min(1, (e - B_EXPAND) / B_EXPAND_DUR));
      if (!opened) bootMid.style.maxWidth = (fullW * easeOut(ex)).toFixed(1) + "px";
      if (ex >= 1 && !opened) { opened = true; bootMid.style.maxWidth = "none"; bootMid.style.overflow = "visible"; }
      for (var i = 0; i < cells.length; i++) {
        var c = cells[i];
        if (c.locked) continue;
        if (e >= B_LOCK0 + i * B_LOCK_GAP) { c.locked = true; c.cell.classList.add("locked"); }
        else if (e >= c.next) { c.g.textContent = randGlyph(); c.next = e + 45; }
      }
      var f = Math.max(0, Math.min(1, (e - B_FADE) / B_FADE_DUR));
      if (f > 0) {
        boot.style.opacity = (1 - f).toFixed(3);
        if (!uiShown) { uiShown = true; document.body.classList.add("ui-in"); }
      }
      if (f < 1) { raf(frame); return; }
      boot.classList.add("gone");
      setTimeout(deferredStart, 500);   // non-essential work waits for the UI
    }
    raf(function () { raf(frame); });  // two frames: the black boot screen is on screen first
  }
  if (document.readyState === "complete") startBoot();
  else window.addEventListener("load", startBoot);
  setTimeout(startBoot, 2500);         // never wait forever on a slow resource

  /* ================= Init ================= */
  buildOrbit(0);
  applyTheme();

  function deferredStart() {
    initSfx();
    startWeather();
    if (!installedReady) loadInstalled();
  }
})();
