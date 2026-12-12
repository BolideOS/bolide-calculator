# bolide-calculator

A scientific calculator for the BolideOS watch (AsteroidOS based), meant to
replace the stock `asteroid-calculator`. It keeps the familiar 5 x 4 keypad,
adds long-press alternates on most keys and a second layer of functions behind
an `fn` key.

> **Status: host-tested only.** Nothing here was built with BitBake, installed
> or run on a watch. See "Verified / not verified" at the end.

![layer 1](docs/layer1-tip.png) ![layer 2](docs/layer2.png)

## Using it

Layer 1 (default). Hint glyphs in the top-right of a key show its long-press
alternate. Long press = hold about 450 ms; the key turns lime and the
alternate fires on its own, without an extra click on release.

```
 ÷ (hold %)  7  8  9  − (hold ( )
 × (hold ^)  4  5  6  + (hold ) )
 C           1  2  3  = (hold ANS)
 fn          .  0  <  (hold AC)  ±
```

Layer 2 (tap `fn`). `fn` is one-shot: the next input key returns to layer 1,
so `fn sin 3 0 =` gives 0.5. `123` goes back without entering anything and
`DEG`/`RAD` toggles the angle mode while staying on layer 2.

```
 sin (asin)  cos (acos)  tan (atan)  ln (e^x)   log (10^x)
 π           e           √ (³√)      x² (x³)    x^y
 C           (           )           n!         = (hold ANS)
 123         DEG/RAD     1/x         < (hold AC)  ANS
```

Other behaviour:

- `<` deletes the last item, `C` clears the expression and keeps ANS, hold
  `<` (AC) clears the expression and resets ANS to 0.
- Tapping the big result line toggles its sign (layer 2 has no `±` key).
- `ANS` is the last result. An operator typed right after `=` continues from
  the result.
- Missing `)` at the end are closed implicitly. Implicit multiplication works
  (`2π`, `3 sin(`, `(2)(3)`).
- A small `DEG` / `RAD` badge is always visible top-left of the display.

### Percent and tips

Percent works like a pocket calculator, so a restaurant tip is one expression
(long-press `÷` for `%`):

| Keys                  | Result | Meaning                          |
|-----------------------|--------|----------------------------------|
| `85.5 × 18 %`         | 15.39  | the tip alone (18 % of the bill) |
| `85.5 + 18 %`         | 100.89 | the bill plus the 18 % tip       |
| `( 85.5 + 18 % ) ÷ 3` | 33.63  | the total split three ways       |

Rule: when the term to the right of `+` or `−` is a bare percentage, it is a
percentage of the left operand (`200 + 10 % + 5 %` = 231, `200 − 10 %` = 180).
In every other position `x %` is just `x / 100` (`50 %` = 0.5, `200 ÷ 10 %` =
2000). The big line previews the percent result before `=` is pressed.

### Errors

Division by zero, invalid domain (`ln 0`, `√−4`, `2.5!`, `(−8)^0.5`), overflow
(`171!`, `9^999`) and incomplete expressions show a clear `Error` with a short
reason on the line above. The expression is kept; the next key press clears the
error and edits it (`5 ÷ 0 =` then `8 =` gives 0.625). `C` clears it.

Results use 12 significant digits, are cleaned of binary noise
(`0.1 + 0.2` = 0.3) and switch to scientific notation from 1e12 / below 1e-9.

## Layout

```
src/
  main.qml          app root: state, keypad geometry, display band
  CalcKey.qml       one key: tap, hold timer, hint glyph, visual states
  Display.qml       DEG/RAD badge, expression/note line, big result
  CalcEngine.js     token evaluator: recursive descent, no eval()
  CalcModel.js      key-press state machine (pure, immutable states)
  CalcLayout.js     the layer maps and long-press table above
  main.cpp, CMakeLists.txt, resources.qrc     as upstream asteroid-calculator
tests/
  engine.test.js    node tests: engine + model + layout consistency
  qml/              offscreen Qt Quick tests, stubs and the screenshot test
  run.sh            runs node tests, idle-work lint and QML tests
  render.sh         renders docs/*.png
i18n/               desktop-entry name and the error strings (en_GB)
packaging/          draft OpenEmbedded recipe (.draft, not parsed by BitBake)
docs/               offscreen screenshots
```

All state lives in `CalcModel.js` and is immutable (`press(state, keyId)`
returns a new state); the QML only renders it. The engine and model are plain
`.pragma library` JavaScript with no QML types, which is why they are tested
with node.

### Display, scaling and the round/rectangular question

- **Beluga is not round.** Its panel is a 320 x 360 portrait rounded
  rectangle (`MACHINE_DISPLAY_ROUND` is unset, so `DeviceSpecs.hasRoundScreen`
  is false). The `rect` layout uses all 20 cells. A `round` layout exists for
  other watches: it drops the two bottom corner cells (`fn` takes the `C`
  slot, `±` becomes the long press of `.`, `C` the long press of `<`) and
  insets the margins and the display badge.
- Keys are laid out from `Dims` (about 62 x 66 px at 320 x 360), with explicit
  positions so rapid re-layout never leaves keys at the origin. The whole key
  cell is the hit area; the visible face is inset by a small gap only.
- Text uses `UiScale.textPx()` from the shared `org.bolide.ui` module for
  glyphs, hint glyphs and the display, with `fontSizeMode: Text.Fit`. At
  "extra-large" (x1.5) everything shrinks to fit its box instead of spilling
  into a neighbour; the display band is capped so key height stays >= 60 px.
  The stock patch's `TextMetrics`/`fittedPixelSize` machinery is not needed.
  Tests assert no text overflows its box and no hit area drops below 60 px at
  all three text sizes on both layers.
- The corner radius of the real panel is unknown; the tests and screenshots
  assume 48 px, and the bottom margin is sized so the corner keys stay inside
  that arc.

### Zero background work

- No `Timer` runs while idle. The single `Timer` (in `CalcKey.qml`) has
  `running: mouse.containsPress`, so it only exists while a finger is down.
- No animations, `Behavior`s, canvases, shaders, particles, workers or network.
  `tests/run.sh lint` fails the build if any of them appear in `src/*.qml`.
- The app never touches the display, wake path, MCE or powerd.
- Haptics were left out on purpose: no app-level vibration module was found in
  this tree, and a vibration per keypress costs battery.

### Fonts and glyphs

The UI uses the system font through `org.asteroid.controls.Label`. Characters
the stock Noto Sans / Roboto Condensed faces do not carry reliably are avoided:
backspace is `<`, power is `x^y`, cube root is `³√`. The minus sign is
U+2212 and square root U+221A; if a watch face lacks them Qt falls back per
glyph. This was only checked with Noto Sans on the host.

## Tests

```
tests/run.sh          # node + lint + QML (offscreen)
tests/run.sh node     # engine only
tests/run.sh qml      # Qt Quick tests only
CALC_FONT_DIR=/path/to/asteroid-fonts tests/render.sh   # redraw docs/*.png
```

`run.sh` needs `node` and Qt's `qmltestrunner` (QtQuick 2.12 compatible; run
with Qt 5.15 on the host). `QT_QPA_PLATFORM=offscreen` and the software
backend are set by the script. It reads `org.bolide.ui` (UiScale) read-only
from `meta-bolide/recipes-bolide/bolide-ui` and stubs `org.asteroid.controls`
and `org.asteroid.utils` under `tests/qml/stubs`. Set `BOLIDE_UI_DIR` to use
another copy. `render.sh` uses `CALC_FONT_DIR` or, if unset, clones the local
read-only asteroid-fonts mirror into a temp directory. No browser is involved.

Last run: node 16/16, QML 17/17, lint ok, screenshots 10/10 rendered.

## Integration (for the parent session)

Nothing outside `bolide-calculator/` was changed. To ship this:

1. **Recipe.** Copy `packaging/bolide-calculator_git.bb.draft` to
   `meta-bolide/recipes-bolide/bolide-calculator/bolide-calculator_git.bb`
   (it `require`s `../bolide-app.inc`, like `bolide-fitness`). Pick one of:
   - publish the repo as `github.com/BolideOS/bolide-calculator` (the recipe's
     `SRC_URI`), or
   - use the local source: add
     `EXTERNALSRC:pn-bolide-calculator = "/mnt/code/sources/bolideos/bolide-calculator"`
     next to the other `EXTERNALSRC:pn-bolide-*` lines in the build's
     `conf/local.conf`.
2. **Image.** In `meta-bolide/recipes-core/image/asteroid-image.bbappend`
   add `bolide-calculator` to `IMAGE_INSTALL:append` and
   `IMAGE_INSTALL:remove = "asteroid-calculator"` (the stock package is
   listed in `asteroid-image.bbclass` line 15 of both `meta-asteroid` and
   `meta-asteroid-konty`; do not edit those, remove it in the bbappend as
   `asteroid-launcher` already is). The two packages install different files
   (`bolide-calculator.so` / `.desktop` vs `asteroid-calculator...`), so a
   stray install would give two launcher icons; the optional `RCONFLICTS` in
   the draft recipe turns that into a build error instead.
3. **Launcher entry.** The desktop file is generated from
   `bolide-calculator.desktop.template` (same icon `ios-calculator-outline`
   and colours as stock) and installed as
   `/usr/share/applications/bolide-calculator.desktop`. The launcher order
   still names the stock file: change
   `usr\share\applications\asteroid-calculator.desktop=3` to
   `usr\share\applications\bolide-calculator.desktop=3` in
   `meta-bolide/recipes-bolide/bolide-shell/bolide-shell/lipstick.conf:5` and
   `meta-bolide/recipes-bolide/bolide-launcher/bolide-launcher/lipstick.conf:5`.
   `bolide-shell/src/qml/settings/LauncherPage.qml:103` hardcodes a
   "Calculator" entry with the same icon id; check that it follows the app
   name and not the desktop filename.
4. **Retire the stock adaptation** once `asteroid-calculator` is out of the
   image: delete `asteroid-calculator_%.bbappend` and
   `asteroid-accessibility/asteroid-calculator-accessible-ui.patch`, the
   `asteroid-calculator` row in
   `meta-bolide/recipes-bolide/bolide-ui/asteroid-app-coverage.txt` (line 3),
   and the `asteroid-calculator)` case in
   `bolide-ui/tests/test-asteroid-ui-scale.sh` (line ~149). That script only
   lints `asteroid-*` packages from the manifest; it does not lint this app.
   `meta-asteroid-konty` also carries a copy of the stock recipe that can stay.
5. **Alternative that changes nothing downstream:** keep the name
   `asteroid-calculator` by pointing `EXTERNALSRC:pn-asteroid-calculator` at
   this directory and renaming the library, script and desktop file in
   `CMakeLists.txt`, `src/CMakeLists.txt`, `bolide-calculator.in` and the
   template. Then the launcher order, bbclass and manifest stay as they are,
   but the manifest row and the `grep` assertions in the test script above
   would fail because the stock source is no longer what is built.
6. Build, then check on the watch: the app launches from the launcher, both
   layers render, long presses fire, text scales at all three sizes.

## Verified / not verified

Verified on the host only:

- Engine: precedence, parentheses, unary minus, implicit multiplication,
  percent/tip cases, deg/rad, factorial limits, error codes and recovery,
  number formatting and rounding (node, 16 tests).
- UI under Qt 5.15 offscreen (software renderer) at 320 x 360 and 360 x 360:
  layer switching, tap vs long press, hold-fired state, release outside a key,
  error and recovery, no running timers when idle, no overlapping keys, no
  text overflow, hit areas >= 60 px at the three UiScale text sizes, live
  change of the text size, round-layout keys and display text inside the
  circle (17 QML tests; screenshots in `docs/`).

Not verified:

- Anything on a real watch: no BitBake build, no install, no touch input, no
  measured wake or launch time, no power measurement.
- The real corner radius of the panel (48 px is an estimate).
- The real `Application` background (FlatMesh) and `Label` font/weight are
  stubbed; colours and glyph widths in the screenshots are approximate. How
  the ExtraCondensed face falls back for U+2212 / U+221A on the watch is
  unchecked.
- The background gradient is a dark green (`#0E2A12` centre, black outer edge)
  to keep OLED power low; the stock app's bright `#7CA600` centre was dropped.
- Legibility rule: every text, hint, key face and pressed colour is fully
  opaque (no alpha, `opacity` or `rgba`); `tests/run.sh` lint enforces it. A
  press inverts the key to a light face with dark text (white face once the
  long-press fires). Text/face contrast is at least 8:1 at rest.
- Qt 5.12 target vs Qt 5.15 host: the QML sticks to QtQuick 2.12 and
  `MouseArea`, but the 5.12 runtime was not available to test.
- Hold discoverability relies on small hint glyphs (about 14 px at standard
  text size); real-finger testing may call for a longer or shorter hold than
  450 ms (`holdInterval` in `CalcKey.qml`).

## License

GPL-3.0-or-later (see `LICENSE`). `main.cpp`, the CMake files, the launcher
script and the desktop template derive from upstream asteroid-calculator
(commit dd2b9b93afc153c617e81e6ad77caca9162392fb, GPL-3.0) and keep its
copyright notices; `main.qml`, `Display.qml` and `CalcKey.qml` keep the
upstream notice for the parts they build on. No new third-party dependencies.
