## What does this change?

<!-- A short description, and the issue it fixes (e.g. "Fixes #12"). -->

## How was it tested?

- [ ] Desktop browser, `?lite=1`
- [ ] Desktop browser, `?lite=0`
- [ ] On a TV (model / Tizen version: ...)

## Checklist

- [ ] JavaScript is plain **ES5** (`npx acorn --ecma5 --silent script.js config.js` passes)
- [ ] CSS has `-webkit-` twins; no CSS variables, grid or sized radial gradients
- [ ] Expensive effects are skipped in lite mode
- [ ] README / CHANGELOG updated if behaviour changed
- [ ] No `sfx/samsung/`, `build/`, `dist/`, `.wgt` or certificate files included

## Screenshots

<!-- For visual changes, before/after screenshots or a photo of the TV. -->
