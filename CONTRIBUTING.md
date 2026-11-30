# Contributing to K-UI

Thanks for wanting to help. Bug reports, ideas and pull requests are all
welcome.

## Reporting bugs and ideas

- **Bugs:** open an issue with the **Bug report** template. Include your TV
  model, its Tizen version, and the **red-button readout**. It shows the
  screen size, lite mode, frame rate and recent launch attempts, which
  usually pins the problem down.
- **Ideas:** use the **Feature request** template.
- **Security problems:** see [SECURITY.md](SECURITY.md). Report those
  privately, not as issues.

## Running it locally

No build step and no dependencies. Serve the folder and open it in a browser:

```sh
python -m http.server 8000
# http://localhost:8000          ?lite=1  ?idle=5  ?snow=1
```

App launches and inputs are simulated in a desktop browser. Right-click or
**M** opens tile options, **D** opens the debug readout.

To try it on a TV, see **Install on the TV** in the [README](README.md).
Apps2Samsung is the easiest way.

## The one big rule: plain ES5

The target is the **2016 Samsung TV web engine**, an old WebKit. Code that
works in your browser can crash or render wrongly on the TV. So:

- **JavaScript:** ES5 only. No arrow functions, `let`/`const`, template
  strings, classes, spread, destructuring, `fetch`, Promises/`async`,
  `Array.from`, `.includes` or `Object.assign`. Use XHR.
- **CSS:** give every `flex`, `transform`, `transition`, `animation` and
  `@keyframes` a `-webkit-` twin. No CSS variables, grid, `clamp()`,
  `backdrop-filter`, `color-mix()`, `inset`, or sized radial gradients
  (`ellipse 90% 100% at ...`). The last one draws as a grey box on the TV.
- **Nothing huge:** keep every element under about 4000 px in either
  dimension. Larger ones exceed the TV GPU's limit.
- **Performance:** lite mode is the default on the TV. Expensive effects
  (blurs, big shadows, continuous animation) belong behind `if (!LITE)`.

Check the syntax before opening a PR:

```sh
npx acorn --ecma5 --silent script.js && npx acorn --ecma5 --silent config.js
```

## Pull requests

1. Fork, branch from `main`, and keep each PR focused on one change.
2. Test in a desktop browser, with both `?lite=1` and `?lite=0`, and on a TV
   if you can.
3. Run the ES5 check above.
4. Update `README.md` and `CHANGELOG.md` if behaviour changes.
5. Fill in the pull request template.

**Please don't commit:**
- `sfx/samsung/`: Samsung's sounds can't be redistributed. It's git-ignored.
- `build/`, `dist/`, `*.wgt`, or certificates/keys.

## Project layout

See **Project layout** in the [README](README.md). In short:
- `script.js`: the app.
- `style.css`: styles.
- `config.js`: user defaults.
- `config.xml`: the Tizen manifest.
- `build.sh`: packaging.

## Licence

By contributing, you agree your contributions are licensed under the
project's [GPL-3.0](LICENSE) licence.

## Code of conduct

Be kind. This project follows the [Code of Conduct](CODE_OF_CONDUCT.md).
