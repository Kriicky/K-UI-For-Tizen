# K-UI

An orbit-style launcher for Samsung Tizen TVs, built for the **UNKS8000**
(2016, Tizen 2.4). It installs as a normal app in Developer Mode. Launch it
from the Apps panel, or pin it to the Smart Hub bar.

Your apps sit on an arc that curves out of a sunset sky. Select one and its
name, icon and colour fill the right side of the screen. Everything is plain
ES5 and `-webkit-` CSS, so it runs on the 2016 TVs' old web engine. Lite mode
keeps it quick on that hardware.

![K-UI: boot animation and the orbit](docs/media/k-ui-preview.gif)

▶ **[Watch the full demo (MP4, 33 s)](docs/media/k-ui-demo.mp4)**: boot, the
orbit, adding an app to Home, Inputs, Customize, and a secret.

See [CHANGELOG.md](CHANGELOG.md) for what's new, and
[Screenshots](#screenshots) for every screen.

## Features

- **Home tiles:**
  - **Live TV** returns to whatever's on.
  - **Apps** lists everything installed on the TV.
  - **Inputs** shows the TV's sources (TV, HDMI, ...).
  - **YouTube** opens TizenTube.
  - **Moonfin** opens Moonfin, or **Litefin** (a lighter Jellyfin client for
    old TVs) if Moonfin isn't installed.
  - **Browser** opens the TV's browser.
  - **Customize** holds the home screen settings.
- **Your own home screen:**
  - Add any installed app from **Apps**.
  - Reorder or remove tiles.
  - Your layout and settings are saved on the TV.
- **Customize:**
  - 6 themes and 3 wallpapers, with a dim level.
  - Accent colours.
  - Sun glow, orbit ring and stars on/off.
  - Snow: Auto (December), On or Off.
  - 12-hour, 24-hour or hidden clock.
  - Weather card with city search, °C/°F.
  - Sounds and volume, ambient clock delay, lite mode.
  - Everything previews live.
- **Weather** comes from [Open-Meteo](https://open-meteo.com/) (free, no key),
  for the city you pick with the on-screen keyboard.
- **Inputs** switches source using the TV's own input API, then hands over to
  the TV's own viewer.
- **Ambient clock** after a period of no input (90 s by default). It drifts
  around so nothing burns in.
- **Sound effects**: Samsung's own Tizen UI sounds if you supply them (see
  [Sounds](#sounds)), otherwise soft CC0 clicks.
- **Boot animation**: `K://` expands into `K-UI://` and the letters scramble
  into place.
- A few **easter eggs**. Have a poke around.

## Screenshots

| | |
|---|---|
| ![Home](docs/media/home.jpg) **Home.** The orbit, the selected app's info, the clock and the weather. | ![YouTube selected](docs/media/home-youtube.jpg) **Accent colours.** Each tile tints the screen. |
| ![Apps](docs/media/apps.jpg) **Apps.** Everything installed. "HOME" marks apps already on Home. | ![Options](docs/media/apps-options.jpg) **Hold OK.** Add an app to Home, or hide it. |
| ![Inputs](docs/media/inputs.jpg) **Inputs.** The TV's real sources. | ![Customize](docs/media/customize.jpg) **Customize.** Every change previews live. |
| ![Weather city](docs/media/weather-city.jpg) **Weather city.** On-screen keyboard search. | ![Ocean theme with Dunes wallpaper](docs/media/home-ocean.jpg) **Themes and wallpapers.** Ocean with Dunes. |
| ![Ambient clock](docs/media/ambient.jpg) **Ambient clock** when idle. | ![Synthwave](docs/media/synthwave.jpg) **Synthwave.** Unlocked by a secret. |

These were captured from the desktop preview with a simulated TV: a
stand-in app list and inputs, with live weather.

## Remote controls

| Button | Home screen | Apps | Customize |
|---|---|---|---|
| ↑ / ↓ | Move along the orbit | Move | Choose a setting |
| ← / → | Move along the orbit | Move | Change the value |
| **OK** | Open | Open | Change the value / run |
| **Hold OK** (~½ s) | Tile options: move up or down, remove | App options: add to or remove from Home, hide | n/a |
| **1–9** | Jump to a tile | n/a | n/a |
| **0** | n/a | Show or hide hidden and system apps | n/a |
| **Back** | Leave K-UI (it stays loaded, so it reopens instantly) | Close | Close |
| **Red** | Debug readout | Debug readout | Debug readout |

Apps and Customize can't be removed from Home, so you can always get back to
everything.

## Install on the TV

There are two ways. **Apps2Samsung** is by far the easiest: it signs and
installs for you, with no Tizen Studio needed. The **manual** route uses the
Tizen CLI and is the fallback.

### Option A: Apps2Samsung (easiest)

[Apps2Samsung](https://github.com/Apps2Samsung/Apps2Samsung) is a free app
that side-loads `.wgt` files onto Samsung TVs. It runs on Windows, macOS,
Linux and Android.

1. **Download Apps2Samsung** from its
   [releases page](https://github.com/Apps2Samsung/Apps2Samsung/releases)
   for your computer or phone.
2. **Turn on Developer Mode on the TV.**
   - Open **Apps**, then press **1 2 3 4 5** on the remote.
   - Switch **Developer mode** to **On**.
   - Set **Host PC IP** to the IP address of the computer or phone running
     Apps2Samsung.
   - Restart the TV: hold the power button until the logo appears.
3. **Open Apps2Samsung and pick your TV.** If it isn't listed, enter the TV's
   IP address manually. The TV and the computer or phone need to be on the
   same network.
4. **Choose the package.** In the **Release** list, scroll down to **Custom
   WGT File** and select `K-UI-1.0.0-unsigned.wgt` from the GitHub release.
   If you're building it yourself, use `dist/K-UI-unsigned.wgt` (made by
   `./build.sh`).
5. **Click Install** and wait for the success message. K-UI appears in
   **Apps**. Hold OK on it to pin it to the Smart Hub bar.

**Signing:**
- Apps2Samsung signs the package for you.
- The first install asks you to sign in to a Samsung account once, to
  create a certificate. That certificate is reused after that.
- K-UI only uses public permissions, so it doesn't need the *Partner*
  options some other apps ask for.
- If the install fails on an older TV, try Apps2Samsung's Tizen (SDK)
  certificate option, or use Option B.

> Apps2Samsung's own docs don't list 2016 / Tizen 2.4 TVs. They say only
> pre-2015 (Orsay) TVs aren't supported. If it doesn't work on your set, use
> Option B, which is the route verified on Tizen 2.4.

### Option B: manual, with the Tizen CLI

Tizen 2.4 (2016) TVs differ from newer models in ways that break the usual
instructions. These steps follow the
[free-my-tv](https://github.com/simbasjungles/free-my-tv) project's notes for
2016 sets (`tizen/install-118.md`), which were verified on a 2016 UA40K5300.

1. **Install the Tizen Studio CLI** from
   <https://developer.tizen.org/development/tizen-studio/download>.

2. **Turn on Developer Mode on the TV.**
   - Open **Apps**, then press **1 2 3 4 5** on the remote.
   - Switch Developer Mode **On** and enter this computer's IP address.
   - Restart the TV.

3. **Use a Tizen certificate, not a Samsung one.** Tizen 2.4 rejects Samsung's
   distributor certificate.

   ```sh
   tizen certificate -a MyTV -p <password> -f author -o ~/TizenCert
   tizen security-profiles add -n MyTV -a ~/TizenCert/author.p12 -p <password> \
     -d ~/tizen-studio/tools/certificate-generator/certificates/distributor/tizen-distributor-signer.p12 \
     -dp tizenpkcs12passfordsigner
   ```

4. **Patch the signer for SHA-256.** Recent Tizen CLIs sign with SHA-512, which
   Tizen 2.4 rejects. In the CLI's `tz` binary, replace `xmlenc#sha512` with
   `xmlenc#sha256` and `xmldsig-more#rsa-sha512` with
   `xmldsig-more#rsa-sha256`. Keep a backup of the original outside
   `lib-ncli/`. The free-my-tv notes have the details.

5. **Build, install and launch:**

   ```sh
   TIZEN_PROFILE=MyTV ./build.sh install <TV_IP>
   ```

   K-UI appears in **Apps**. Hold OK on it to pin it to the Smart Hub bar.

Other commands:

```sh
./build.sh                # package dist/K-UI.wgt (dist/K-UI-unsigned.wgt without the Tizen CLI)
./build.sh run <TV_IP>    # relaunch it
```

**Open K-UI automatically:** on the TV, go to Settings → General → Smart
Features, turn on **Autorun Last App**, and leave K-UI as the last app you
used.

The app ID stays `KRootOrbit.Orbit` so new builds install as updates over
earlier ones, keeping your saved layout and settings.

## Sounds

K-UI plays a short sound for moving, opening, going back, typing, errors and
so on. It looks for sounds in two places:

1. **`sfx/samsung/`**: Samsung's own Tizen system UI sounds (`move`,
   `select`, `back`, `ime_select`, `ime_backspace`, `home_open`, `vi_fail`,
   `vi_success`, `vi_reward`). These are Samsung's, so they're **not in this
   repo** (the folder is git-ignored). If you have a copy of a Tizen TV
   firmware's `/usr/share/feedback/sound/operation/` folder, prepare them
   with:

   ```sh
   python3 tools/prepare-samsung-sfx.py /path/to/operation-folder
   ```

   The script needs `ffmpeg` and Python with `numpy`. It trims the lead
   silence so sounds land on the key press, and matches levels. Your next
   build includes them.
2. **`sfx/*.wav`**: soft clicks from Kenney's
   [Interface Sounds](https://kenney.nl/assets/interface-sounds) (CC0). These
   are used for any sound missing from `sfx/samsung/`, and in fresh clones.

Turn sounds off, or change the volume, in Customize. The sounds are WAV on
purpose: MP3 adds about 25 ms of silence at the start, which makes a short
click feel late.

## Preview on a computer

```sh
python -m http.server 8900
# open http://localhost:8900
#   ?lite=1 / ?lite=0   force lite mode on / off
#   ?idle=5             ambient clock after 5 s
#   ?snow=1             ...you'll see
```

App launches and inputs are simulated in a desktop browser.

- **Options menu:** right-click a tile, or press **M**.
- **Debug readout:** press **D**.
- **City search:** type straight on your keyboard.

## Configuring

The defaults live in `config.js`. Most of them can also be changed on the TV
in Customize, and changes made on the TV take priority.

| Key | What it does |
|---|---|
| `tiles` | The default home tiles (see below) |
| `wallpapers` | Extra wallpapers: `{ name, src }`, where `src` is a 1920×1080 JPEG in `img/wallpapers/` or a URL |
| `weather` | `lat`/`lon`/`name` if you'd rather not use the on-screen city search, and `units` |
| `theme`, `wallpaper` | Default look |
| `snow` | `"auto"` (December only), `"on"` or `"off"` |
| `lite` | `"auto"` (on for the TV, off in a browser), `true` or `false` |
| `clock24`, `idleSeconds`, `backHidesApp` | Clock format, ambient-clock delay, and whether Back hides K-UI (fast to reopen) or exits it |

**Tiles.** An app tile tries the Tizen app IDs in `ids` in order. Then it
tries installed apps whose name matches `match`. That's a regex, or a list
of regexes tried in order, so a tile can prefer one app over another. The
Moonfin tile uses `["moonfin", "litefin", "jellyfin"]`. If nothing works,
and the tile has an `openUrl`, it asks the TV to open that web address. The
tile's `help` text shows if it can't open.

New built-in tiles added in an update appear on home screens saved by
earlier versions, once. A tile you removed stays removed.

Special tiles use `action` instead of `ids`:
- `"tv"` returns to live TV.
- `"apps"` opens the app list.
- `"inputs"` opens the input picker.
- `"customize"` opens Customize.

## Troubleshooting

- **Browser doesn't open.** On these TVs the system browser has to be
  **started natively first**: open *Internet* once from Samsung's own Smart
  Hub. Until then it won't open from K-UI; after that, the Browser tile
  works. The tile tries several browser IDs, then asks the TV to open a web
  page. The red-button readout's `launches` line shows each attempt.
- **A tile says *Couldn't open*.** Open **Apps**, press **0** to include
  system apps, find the app, and copy the ID shown under its name. Put it
  first in that tile's `ids` in `config.js`, then rebuild.
- **The YouTube tile can't find TizenTube.** Install TizenTube
  (`TizenTubeOld.wgt` for older TVs). It's found by name, so any build works.
- **No weather.** Customize → **Weather city**, then search for your city.
  The TV can't detect its own location.
- **Install fails with `failed[118]`.** Uninstall any earlier copy, then try
  again. **`failed[116]`** means the TV is low on storage.
- **Apps2Samsung can't find the TV.** Check that Developer Mode is on, that
  **Host PC IP** is the device running Apps2Samsung, and that you restarted
  the TV afterwards. Or enter the TV's IP manually.
- **Something looks slow or wrong.** Press the **red button**. It shows
  screen size, scale, lite mode, frame rate, theme, sound status and recent
  launch attempts.

## Project layout

```
index.html            page structure (fixed 1920x1080 stage)
style.css             styles (ES5-era WebKit: -webkit- prefixes, no CSS variables/grid)
script.js             everything else, in plain ES5
config.js             defaults you can edit
config.xml            Tizen manifest (app ID, privileges)
build.sh              package / install / run
img/                  tile images and wallpapers
sfx/                  CC0 fallback sounds (+ git-ignored sfx/samsung/)
tools/                prepare-samsung-sfx.py
docs/media/           screenshots, preview GIF and demo video
```

## Limitations

- **It can't replace the Home button.** Retail firmware always opens Smart
  Hub on Home. Pin K-UI as the first item on the Smart Hub bar, and/or use
  Autorun Last App.
- **No TV Settings tile.** On 2016 TVs the system ignores requests to open
  the settings menu. Use the remote's Menu button.
- **The 2016 web engine is old WebKit.** Keep the code plain ES5 when
  editing: no arrow functions, `let`/`const`, template strings, `fetch`, CSS
  variables or grid.

## Contributing

Bug reports, ideas and pull requests are welcome. See
[CONTRIBUTING.md](CONTRIBUTING.md). The most important rule is to keep the
code plain ES5 for the TV's old engine. Security problems go through
[SECURITY.md](SECURITY.md), and everyone is expected to follow the
[Code of Conduct](CODE_OF_CONDUCT.md).

## License

K-UI is licensed under the [GNU General Public License v3.0](LICENSE).

Third-party assets keep their own licences:
- The Kenney sounds in `sfx/` are CC0.
- Samsung's sounds aren't included (see [Sounds](#sounds)).
- The Moonfin, Litefin and YouTube logos belong to their owners.

## Credits

- Fallback sounds: [Kenney](https://kenney.nl/assets/interface-sounds),
  Interface Sounds (CC0).
- Weather: [Open-Meteo](https://open-meteo.com/) forecast and geocoding APIs;
  reverse geocoding by [BigDataCloud](https://www.bigdatacloud.com/).
- Tizen 2.4 install notes and launch/input techniques:
  [free-my-tv](https://github.com/simbasjungles/free-my-tv).
- Easy installing: [Apps2Samsung](https://github.com/Apps2Samsung/Apps2Samsung).
- `file://` icon paths and the app-control launch fallback:
  [no-cover/appmanager](https://github.com/no-cover/appmanager).
- Moonfin, Litefin and YouTube logos belong to their respective owners.
