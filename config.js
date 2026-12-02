/* K-UI — default configuration.
 *
 * These are the DEFAULTS. Most things can also be changed on the TV:
 *   - Customize tile: theme, wallpaper, colours, clock, weather, ...
 *   - Apps tile: hold OK on an app to add it to (or remove it from) Home
 *   - Home: hold OK on a tile to move it or remove it
 * Changes made on the TV are saved on the TV and win over this file.
 * "Reset home screen" / "Reset all settings" in Customize go back to it.
 *
 * Plain ES5 only (the 2016 TV web engine is old).
 *
 * How a tile finds the app to launch on the TV:
 *   1. `ids`   — Tizen app IDs tried in order; the first one installed wins.
 *   2. `match` — otherwise, the first installed app whose name matches.
 *      Can be a list of patterns, tried in order (first match wins).
 *
 * Special actions (no app launched):
 *   action: "tv"         — hide this launcher and return to live TV
 *   action: "apps"       — open the all-apps grid
 *   action: "inputs"     — built-in input picker (HDMI 1, HDMI 2, TV, ...)
 *   action: "customize"  — home screen settings
 * Optional `help`: extra text shown if the app can't be opened.
 * Optional `openUrl`: last resort, ask the TV to open this web address
 *   (it uses its own browser), e.g. for the Browser tile.
 */
var KROOT_CONFIG = {

  tiles: [
    { name: "Live TV", desc: "Pick up where the broadcast left off", color: "#ffd166", icon: "tv",
      action: "tv" },

    { name: "Apps", desc: "Every app on your TV, all in one place", color: "#7dd3fc", icon: "apps",
      action: "apps" },

    // Opens Moonfin if it's installed, otherwise Litefin (a lighter Jellyfin
    // client for old TVs), otherwise any other Jellyfin app. `match` can be a
    // list: each name pattern is tried in order.
    { name: "Moonfin", desc: "Films, shows and music from Jellyfin", color: "#a78bfa", img: "img/moonfin.png",
      ids: ["MoonfinApp.moonfin"], match: ["moonfin", "litefin", "jellyfin"],
      help: "Install Moonfin or Litefin (Apps2Samsung lists both under Media servers & players)." },

    { name: "Inputs", desc: "Jump to your console, PC or set-top box", color: "#6ee7b7", icon: "inputs",
      action: "inputs" },

    // Opens TizenTube (the ad-free YouTube client; "TizenTubeOld.wgt" for
    // older TVs) under the YouTube name. Found by name, so whatever ID the
    // old-Tizen build uses is picked up. If it isn't found, look its ID up in
    // the Apps tile (press 0) and put it first in `ids`.
    { name: "YouTube", desc: "Ad-free YouTube, courtesy of TizenTube", color: "#ff5a52", img: "img/youtube.png",
      ids: ["xvvl3S1TT1.TizenTubeStandalone"], match: "tizentube",
      help: "Install TizenTube, or add its app ID to config.js." },

    { name: "Browser", desc: "The whole web, on the big screen", color: "#60a5fa", icon: "browser",
      // Tries each ID, then any app named like a browser, then simply asks
      // the TV to open `openUrl` (it picks its own browser for that).
      // Known quirk: the TV's browser has to be started natively first
      // (from Samsung's own Smart Hub). Until then it won't open from here;
      // after that, this tile works.
      ids: ["org.tizen.browser", "com.samsung.tv.browser", "org.tizen.browser-tv"], match: "browser|internet|web",
      openUrl: "https://www.google.com/",
      help: "Open Internet once from the TV's own Smart Hub, then this button works." },

    { name: "Customize", desc: "Themes, wallpapers, sounds and more", color: "#e2e8f0", icon: "customize",
      action: "customize" }

    // No TV Settings tile: on Tizen 2.x (2016 TVs) the system ignores
    // requests to open the settings menu. Use the remote's Menu button.
  ],

  // Extra wallpapers for Customize, on top of the built-in ones. `src` can
  // be a file in the package (e.g. "img/wallpapers/mine.jpg", ideally a
  // 1920x1080 JPEG) or an http(s) URL.
  wallpapers: [
    // { name: "Mountains", src: "img/wallpapers/mountains.jpg" }
  ],

  // Weather. Easiest: on the TV, Customize > Weather city, and search for
  // your city. Or set coordinates here (decimal degrees). With neither,
  // the launcher tries device geolocation, which most TVs don't have.
  weather: {
    lat: null,
    lon: null,
    name: "",          // shown under the temperature, e.g. "Toronto, ON"
    units: "celsius"   // or "fahrenheit"
  },

  // Default look (all changeable in Customize on the TV).
  theme: "sunset",      // sunset | ocean | forest | midnight | rose | mono
  wallpaper: "none",    // none | nebula | dunes | aurora | a name from `wallpapers`
  snow: "auto",         // "auto" (December only) | "on" | "off". Also in Customize.

  // Lite mode turns off the expensive effects (stars, colour fades, glows,
  // animations) for a snappier UI on the TV. Also in Customize.
  //   "auto" = on when running on the TV, off in a desktop browser
  //   true / false = force it on / off
  // In a browser you can also add ?lite=1 or ?lite=0 to the URL.
  lite: "auto",

  clock24: false,       // 24-hour clock
  idleSeconds: 90,      // idle time before the ambient clock (0 = never)
  backHidesApp: true    // Back on the main screen: true = hide (fast to reopen), false = exit
};
