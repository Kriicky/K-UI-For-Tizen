# Changelog

## 1.0.2: Moonfin opens Litefin (2026-12-02)

### Changed
- **The Moonfin tile also opens Litefin.** Order:
  1. Moonfin, by its app ID `MoonfinApp.moonfin`, then by name.
  2. **Litefin**, a lightweight Jellyfin client for old TVs, by name. That
     also covers Apps2Samsung installing it under a new ID.
  3. Any other Jellyfin app.
  The help text on the error screen mentions both apps.
- **A tile's `match` can be a list of name patterns, tried in order.**
  Before, one pattern was checked against apps in alphabetical order, so
  "Jellyfin - Legacy" would have won over Litefin.

### Added
- **New built-in tiles reach saved home screens.** A default tile the TV
  hasn't seen yet is added once, at the end. Tiles you removed stay
  removed.
- Litefin logo (`img/litefin.png`) and a description, for when you pin
  Litefin from Apps.

## 1.0.1: Lighter snow (2026-12-02)

### Changed
- **Snow is much cheaper to draw.** It used one animated element per flake
  (16 in lite mode, 40 in full). Now each depth is a single canvas, drawn
  once at half resolution and slid down on a seamless CSS loop.
  - Lite mode: **1** animated layer.
  - Full mode: **2** depths and a gentle sideways sway.
  - No per-frame JavaScript.
  - Flakes look softer, with a faint halo.

### Added
- **Snow toggle** in Customize: *Auto (December)*, *On* or *Off*. It's also
  `snow` in `config.js`, and `?snow=1` still forces it on.

## 1.0.0: K-UI for Tizen (2026-11-29)

The browser concept became a real launcher app for Samsung Tizen TVs,
targeting the 2016 UNKS8000 (Tizen 2.4).

### Tizen app
- Packaged as a Tizen web app: `config.xml`, launcher icon, and `build.sh`
  to package, install and run over `sdb`. Builds are `dist/K-UI.wgt`, or
  `dist/K-UI-unsigned.wgt` without the Tizen CLI.
- Rewritten for the 2016 TV web engine (old WebKit):
  - JavaScript is plain ES5, checked with a parser.
  - Every flex, transform, transition and animation has a `-webkit-` twin.
  - No CSS variables, grid, `clamp()`, `backdrop-filter` or `color-mix()`.
  - Per-app accent colours are applied from JavaScript instead.
- Fixed 1920×1080 stage, untransformed on the TV and scaled to fit in a
  desktop browser.
- Remote control support:
  - Arrows, OK and Back.
  - Number keys 1–9 to jump to a tile, 0 in Apps.
  - Red button for a debug readout.
- Manifest made compatible with Tizen 2.4: no spaces in the name, no
  `application.info` privilege, `required_version` 2.4.
- App ID kept as `KRootOrbit.Orbit` so builds install as updates.

### Home screen
- Renamed to **K-UI**. The brand reads `K-UI://`, and the clock is larger.
- The orbit is animated per frame, so tiles glide along the arc and
  retarget smoothly. It sits closer to the centre, with larger tiles and
  info panel.
- Each tile has its own accent colour, which tints the selected tile, title,
  dots and sky.
- **Your own home screen**: add apps from Apps, reorder, remove. It's saved
  on the TV. Apps and Customize can't be removed.
- **Hold OK** (about half a second) on a tile or app opens an options menu.
- Better tile descriptions, including built-in lines for well-known apps.
- Removed the bottom control hints and the "OK to open" line.

### Tiles
- **Live TV** hides K-UI and returns to the current source.
- **Apps** lists every installed app with its ID:
  - Real icons, loaded through the `file://` paths Tizen reports.
  - Letter icons as a fallback.
  - Hide apps; **0** shows hidden and system apps.
  - Samsung platform components are filtered out.
  - A "HOME" badge marks apps already on Home.
- **Inputs**: built-in source picker using the TV's input API
  (`systeminfo` VIDEOSOURCE and `tvwindow`). It switches the source, then
  opens the TV's own viewer, with an in-app viewer as fallback.
- **YouTube** opens **TizenTube**, found by name, so any build works.
- **Browser** works through a chain: several known IDs, then any app with a
  browser-like name, then asking the TV to open a web page (no app ID
  needed). Note: the TV's browser must be started natively once first (see
  Troubleshooting in the README).
- **Customize** (new tile) holds the home screen settings. It's a side
  panel, so changes preview live:
  - Theme: Sunset, Ocean, Forest, Midnight, Rose, Mono.
  - Wallpaper (Nebula, Dunes, Aurora, or your own) and dim level.
  - Accent colour: per app, theme, or a fixed colour.
  - Sun glow, orbit ring, stars.
  - Clock: 12-hour, 24-hour or hidden.
  - Weather on/off, **Weather city**, °C/°F.
  - Sounds on/off and volume.
  - Ambient clock delay, lite mode.
  - Reset home screen, reset all settings.
- Removed: Store (redundant with Apps), and TV Settings (2016 firmware
  ignores requests to open it).
- Launching an app tries `tizen.application.launch`, then the "default"
  app-control operation. Errors show the app ID and the reason.

### Weather
- **City search** with an on-screen keyboard (a USB keyboard works too),
  using Open-Meteo geocoding. TVs can't geolocate.
- °C/°F setting. Shows an "Add your city" prompt until a city is set, and a
  larger card.
- Weather icons drawn as SVG (2016 TV fonts have no colour emoji). https
  first, then http, since older TVs may lack newer root certificates.

### Sound
- Sound effects for moving, opening, back, menus, settings, typing,
  deleting, errors, success, easter eggs and returning to the launcher.
- Uses Samsung's own Tizen UI sounds from `sfx/samsung/` when present. They
  stay git-ignored and are never redistributed;
  `tools/prepare-samsung-sfx.py` prepares them from a firmware copy.
  Otherwise uses soft CC0 clicks (Kenney).
- WAV files with the lead silence trimmed, so sounds land on the key press.
  Web Audio where available, `<audio>` otherwise.

### Boot and ambient
- Boot animation: `K://` expands into `K-UI://` and each letter scrambles
  into place. It's driven per frame and only starts once the page has
  painted. (Before, it could finish unseen on a slow TV.)
- Ambient clock after a period of no input. It drifts every minute to avoid
  burn-in, and the first key press only wakes it.

### Performance
- **Lite mode** (on automatically on the TV):
  - No stars, colour fades, glows, gradient titles or overlay fades.
  - A fast boot.
  - Apps launch without an intermediate screen.
- Static background on its own compositing layer, painted once per theme
  change.
- Hidden overlays are `display: none`, so they aren't composited.
- The app list, weather and sounds load after boot.

### Fixes
- Grey box over part of the screen on the TV. Two causes:
  - A 4000px+ CSS orbit ring, now a screen-sized SVG.
  - Radial gradients the 2016 engine draws wrong, now replaced.
- Hidden overlays no longer leave invisible full-screen layers.
- `build.sh` no longer keeps deleted files in the package (`zip` appended to
  the old archive).

### Easter eggs
- There are a few. Some hints: a classic code, a dizzy orbit, an insistent
  zero, a wish at the right minute, and December.

### Docs
- README rewritten: features, remote controls, Tizen 2.4 install steps
  (certificate and SHA-256 signer patch), sounds, configuration,
  troubleshooting (including the browser note) and credits.
- Screenshots of every screen, a preview GIF and a 33-second demo video in
  `docs/media/`.

## 0.x: Web concept

The original desktop-browser concept: a planetary orbit launcher with a
sunset theme, a right-hand info panel, a location-based weather widget and a
`K-Root://` boot animation.
