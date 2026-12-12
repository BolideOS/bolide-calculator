import QtQuick 2.12
import QtTest 1.2
import org.asteroid.controls 1.0
import org.asteroid.utils 1.0
import org.bolide.ui 1.0

// Host (offscreen) tests for the calculator UI. These drive the real
// main.qml/CalcKey.qml/Display.qml with stubbed qml-asteroid controls and the
// real BolideOS UiScale singleton. They say nothing about the watch itself.
TestCase {
    id: tc

    name: "Calculator"
    width: 420
    height: 420
    visible: true
    when: windowShown

    property var calc: null
    // Corner radius of the Beluga panel is not documented; 48 px is an estimate.
    readonly property real estimatedCornerRadius: 48
    readonly property string minus: "\u2212"

    function init() {
        UiScale.textSize = "standard"
        UiScale.controlSize = "standard"
        UiScale.fontFamily = ""
        DeviceSpecs.hasRoundScreen = false
    }

    function cleanup() {
        if (calc) {
            calc.destroy()
            calc = null
        }
    }

    function make(w, h) {
        Dims.screenW = w
        Dims.screenH = h
        var comp = Qt.createComponent("../../src/main.qml")
        verify(comp.status === Component.Ready, comp.errorString())
        calc = comp.createObject(tc, { width: w, height: h })
        verify(calc !== null)
        return calc
    }

    function find(root, name) {
        for (var i = 0; i < root.children.length; i++) {
            var c = root.children[i]
            if (c.objectName === name)
                return c
            var r = find(c, name)
            if (r)
                return r
        }
        return null
    }

    function keys() {
        var grid = find(calc, "grid")
        var out = []
        for (var i = 0; i < grid.children.length; i++)
            if (String(grid.children[i].objectName).indexOf("key") === 0)
                out.push(grid.children[i])
        out.sort(function (a, b) { return Number(a.objectName.slice(3)) - Number(b.objectName.slice(3)) })
        return out
    }

    function keyById(id) {
        var all = keys()
        for (var i = 0; i < all.length; i++)
            if (all[i].present && all[i].cell.id === id)
                return all[i]
        return null
    }

    function tap(id) {
        var k = keyById(id)
        verify(k !== null, "no key " + id + " on layer " + calc.keyLayer)
        mouseClick(k, k.width / 2, k.height / 2)
    }

    function typeKeys(list) {
        for (var i = 0; i < list.length; i++)
            tap(list[i])
    }

    function hold(id) {
        var k = keyById(id)
        verify(k !== null, "no key " + id + " on layer " + calc.keyLayer)
        mousePress(k, k.width / 2, k.height / 2)
        tryCompare(k, "holdFired", true, 3000)
        return k
    }

    function release(k) {
        mouseRelease(k, k.width / 2, k.height / 2)
    }

    function shown() { return find(calc, "result").text }
    function expr() { return find(calc, "note").text }

    // ---- behaviour ---------------------------------------------------

    function test_layer1_layout_and_hints() {
        make(320, 360)
        var all = keys()
        compare(all.length, 20)
        var div = all[0]
        compare(div.cell.id, "div")
        compare(find(div, "glyph").text, "\u00f7")
        compare(find(div, "hint").text, "%")
        verify(find(div, "hint").visible)
        // plain digits carry no hint
        compare(find(keyById("7"), "hint").visible, false)
        compare(shown(), "0")
    }

    function test_tip_calculation_with_long_press_percent() {
        make(320, 360)
        typeKeys(["8", "5", "dot", "5", "add", "1", "8"])
        var k = hold("div")
        release(k)
        compare(expr(), "85.5+18%")
        compare(shown(), "100.89")
        tap("eq")
        compare(shown(), "100.89")
        compare(expr(), "85.5+18% =")
        // 18 % of the bill on its own
        tap("clear")
        typeKeys(["8", "5", "dot", "5", "mul", "1", "8"])
        release(hold("div"))
        tap("eq")
        compare(shown(), "15.39")
    }

    function test_short_press_is_the_primary_function() {
        make(320, 360)
        tap("5")
        var k = keyById("div")
        mousePress(k, k.width / 2, k.height / 2)
        wait(120)
        compare(k.holdFired, false)
        mouseRelease(k, k.width / 2, k.height / 2)
        compare(expr(), "5\u00f7")
    }

    function test_long_press_state_and_no_click_on_release() {
        make(320, 360)
        tap("5")
        var k = hold("div")
        compare(k.showHold, true)
        compare(find(k, "glyph").text, "%")
        compare(find(k, "hint").visible, false)
        release(k)
        compare(k.showHold, false)
        compare(find(k, "glyph").text, "\u00f7")
        // exactly one action: the percent, not an additional divide
        compare(expr(), "5%")
    }

    function test_release_outside_does_nothing() {
        make(320, 360)
        tap("5")
        var k = keyById("add")
        mousePress(k, k.width / 2, k.height / 2)
        mouseMove(k, k.width * 3, k.height / 2)
        wait(550)
        compare(k.holdFired, false)
        mouseRelease(k, k.width * 3, k.height / 2)
        compare(expr(), "5")
    }

    function test_fn_layer_switch() {
        make(320, 360)
        compare(calc.keyLayer, 1)
        tap("fn")
        compare(calc.keyLayer, 2)
        var all = keys()
        compare(find(all[0], "glyph").text, "sin")
        compare(find(all[0], "hint").text, "asin")
        compare(find(all[15], "glyph").text, "123")
        compare(find(keyById("deg"), "glyph").text, "DEG")
        // 123 returns without touching the expression
        tap("layer1")
        compare(calc.keyLayer, 1)
        compare(find(keys()[15], "glyph").text, "fn")
        // an input key on layer 2 drops back to layer 1
        tap("fn")
        tap("sin")
        compare(calc.keyLayer, 1)
        compare(expr(), "sin(")
    }

    function test_layer2_long_press_inverse_and_deg_rad() {
        make(320, 360)
        tap("fn")
        release(hold("sin"))
        compare(calc.keyLayer, 1)
        compare(expr(), "asin(")
        tap("clear")
        // switch to radians: stays on layer 2, key and badge change
        tap("fn")
        tap("deg")
        compare(calc.keyLayer, 2)
        compare(find(keyById("deg"), "glyph").text, "RAD")
        compare(find(calc, "badge").text, "RAD")
        tap("sin")
        typeKeys(["3", "0", "eq"])
        compare(shown(), minus + "0.988031624093")
        tap("fn")
        tap("deg")
        compare(find(calc, "badge").text, "DEG")
        tap("clear")
        tap("fn")
        tap("sin")
        typeKeys(["3", "0", "eq"])
        compare(shown(), "0.5")
    }

    function test_error_state_and_recovery() {
        make(320, 360)
        typeKeys(["5", "div", "0", "eq"])
        compare(shown(), "Error")
        compare(expr(), "Division by zero")
        // the next key press recovers and edits the kept expression
        tap("8")
        compare(find(calc, "note").text, "5\u00f78")
        compare(shown(), "8")
        tap("eq")
        compare(shown(), "0.625")
    }

    function test_display_tap_toggles_sign() {
        make(320, 360)
        tap("5")
        var d = find(calc, "display")
        mouseClick(d, d.width / 2, d.height / 2)
        compare(shown(), minus + "5")
    }

    function test_no_background_work_when_idle() {
        make(320, 360)
        typeKeys(["1", "add", "2"])
        var all = keys()
        for (var i = 0; i < all.length; i++)
            for (var r = 0; r < all[i].resources.length; r++)
                if (all[i].resources[r].running !== undefined)
                    compare(all[i].resources[r].running, false, "timer running on key " + i)
        // a press arms the hold timer only while the finger is down
        var k = keyById("div")
        mousePress(k, k.width / 2, k.height / 2)
        var armed = false
        for (var j = 0; j < k.resources.length; j++)
            if (k.resources[j].running === true)
                armed = true
        compare(armed, true)
        mouseRelease(k, k.width / 2, k.height / 2)
        for (var m = 0; m < k.resources.length; m++)
            if (k.resources[m].running !== undefined)
                compare(k.resources[m].running, false)
    }

    // ---- geometry and UiScale ---------------------------------------

    function inside(x, y, w, h) { return x >= -0.01 && y >= -0.01 && x <= w + 0.01 && y <= h + 0.01 }

    // True when the rounded-rect `face` stays inside a panel whose corners
    // have radius `corner` (0 = square).
    function faceInsidePanel(face, W, H, corner) {
        var p = face.mapToItem(calc, 0, 0)
        var r = face.radius
        if (p.x < -0.01 || p.y < -0.01 || p.x + face.width > W + 0.01 || p.y + face.height > H + 0.01)
            return false
        var centres = [
            { x: p.x + r, y: p.y + r, ax: corner, ay: corner },
            { x: p.x + face.width - r, y: p.y + r, ax: W - corner, ay: corner },
            { x: p.x + r, y: p.y + face.height - r, ax: corner, ay: H - corner },
            { x: p.x + face.width - r, y: p.y + face.height - r, ax: W - corner, ay: H - corner }
        ]
        for (var i = 0; i < centres.length; i++) {
            var c = centres[i]
            var inCornerZone = (c.ax < W / 2 ? c.x < c.ax : c.x > c.ax) && (c.ay < H / 2 ? c.y < c.ay : c.y > c.ay)
            if (!inCornerZone)
                continue
            var dist = Math.sqrt((c.x - c.ax) * (c.x - c.ax) + (c.y - c.ay) * (c.y - c.ay))
            if (dist + r > corner + 0.01)
                return false
        }
        return true
    }

    function checkKeypad(W, H, corner, minHit) {
        var all = keys()
        var grid = find(calc, "grid")
        var bg = find(calc, "displayBackground")
        verify(bg.y + bg.height <= grid.y + 0.01, "display overlaps keypad")
        verify(grid.y + grid.height <= H + 0.01, "keypad below the panel")
        for (var i = 0; i < all.length; i++) {
            var k = all[i]
            if (!k.present)
                continue
            var label = "key " + k.cell.id
            verify(k.width >= minHit && k.height >= minHit,
                   label + " hit area " + k.width + "x" + k.height + " < " + minHit)
            var face = find(k, "face")
            var glyph = find(k, "glyph")
            var hint = find(k, "hint")
            verify(faceInsidePanel(face, W, H, corner), label + " face outside the panel")
            verify(glyph.contentWidth <= glyph.width + 1, label + " glyph wider than its key")
            verify(glyph.contentHeight <= glyph.height + 1, label + " glyph taller than its key")
            if (hint.visible) {
                verify(hint.contentWidth <= hint.width + 1, label + " hint wider than its box")
                verify(hint.x >= face.x - 0.01 && hint.x + hint.width <= face.x + face.width + 0.01,
                       label + " hint outside its key")
            }
        }
        // hit areas tile the grid without overlap
        for (var a = 0; a < all.length; a++)
            for (var b = a + 1; b < all.length; b++) {
                var A = all[a], B = all[b]
                var overlapX = A.x < B.x + B.width - 0.01 && B.x < A.x + A.width - 0.01
                var overlapY = A.y < B.y + B.height - 0.01 && B.y < A.y + A.height - 0.01
                verify(!(overlapX && overlapY), "keys " + a + " and " + b + " overlap")
            }
    }

    function checkDisplayFits(W) {
        var result = find(calc, "result")
        var note = find(calc, "note")
        verify(result.contentWidth <= result.width + 1,
               "result " + result.text + " wider than its box: " + result.contentWidth + " > " + result.width)
        verify(result.contentHeight <= result.height + 1, "result taller than its box")
        verify(note.contentWidth <= note.width + 1, "expression line wider than its box")
        var p = result.mapToItem(calc, 0, 0)
        verify(p.x >= 0 && p.x + result.width <= W + 0.01, "result outside the panel")
    }

    function widest() {
        // 15 glyphs including the sign: the longest number the display shows
        typeKeys(["1", "div", "3", "eq"])
        var d = find(calc, "display")
        mouseClick(d, d.width / 2, d.height / 2)
    }

    function test_rect_320x360_all_text_sizes_both_layers() {
        var sizes = ["standard", "large", "extra-large"]
        for (var s = 0; s < sizes.length; s++) {
            UiScale.textSize = sizes[s]
            make(320, 360)
            widest()
            compare(shown(), minus + "0.333333333333")
            checkKeypad(320, 360, estimatedCornerRadius, 60)
            checkDisplayFits(320)
            tap("fn")
            checkKeypad(320, 360, estimatedCornerRadius, 60)
            cleanup()
        }
    }

    function test_text_size_change_is_applied_live() {
        make(320, 360)
        widest()
        checkKeypad(320, 360, estimatedCornerRadius, 60)
        var before = find(keyById("7"), "glyph").font.pixelSize
        UiScale.textSize = "extra-large"
        wait(50)
        verify(find(keyById("7"), "glyph").font.pixelSize !== before || before >= find(keyById("7"), "glyph").height)
        checkKeypad(320, 360, estimatedCornerRadius, 60)
        checkDisplayFits(320)
        UiScale.textSize = "standard"
        wait(50)
        checkKeypad(320, 360, estimatedCornerRadius, 60)
    }

    function test_long_expression_and_error_fit_the_display() {
        UiScale.textSize = "extra-large"
        make(320, 360)
        typeKeys(["1", "2", "3", "4", "5", "6", "7", "8", "9", "0", "add", "9", "8", "7", "6", "5", "4", "3", "2", "1"])
        checkDisplayFits(320)
        typeKeys(["div", "0", "eq"])
        compare(shown(), "Error")
        checkDisplayFits(320)
    }

    // The rectangle (x, y, w, h) in calc coordinates must sit inside the
    // circle that inscribes a square W x W panel.
    function rectInCircle(name, x, y, w, h, W) {
        var R = W / 2
        var pts = [[x, y], [x + w, y], [x, y + h], [x + w, y + h]]
        for (var i = 0; i < pts.length; i++) {
            var dx = pts[i][0] - R
            var dy = pts[i][1] - R
            verify(Math.sqrt(dx * dx + dy * dy) <= R + 0.01,
                   name + " corner " + i + " outside the round panel")
        }
    }

    function textRectInCircle(label, W, centred) {
        var p = label.mapToItem(calc, 0, 0)
        var cw = Math.min(label.contentWidth, label.width)
        var ch = Math.min(label.contentHeight, label.height)
        var x = centred ? p.x + (label.width - cw) / 2 : p.x
        rectInCircle(label.objectName, x, p.y + (label.height - ch) / 2, cw, ch, W)
    }

    function test_round_display_text_stays_inside_the_circle() {
        DeviceSpecs.hasRoundScreen = true
        var sizes = ["standard", "large", "extra-large"]
        for (var s = 0; s < sizes.length; s++) {
            UiScale.textSize = sizes[s]
            make(360, 360)
            widest()
            textRectInCircle(find(calc, "badge"), 360, false)
            textRectInCircle(find(calc, "result"), 360, true)
            typeKeys(["add", "1", "2", "3", "4", "5", "6", "7"])
            var note = find(calc, "note")
            var p = note.mapToItem(calc, 0, 0)
            // right-aligned: only the right end of the box can poke out
            rectInCircle("note", p.x + note.width - 1, p.y, 1, note.height, 360)
            cleanup()
        }
    }

    function test_round_360x360_layout_keeps_clear_of_the_bezel() {
        DeviceSpecs.hasRoundScreen = true
        var sizes = ["standard", "extra-large"]
        for (var s = 0; s < sizes.length; s++) {
            UiScale.textSize = sizes[s]
            make(360, 360)
            var all = keys()
            compare(all[15].present, false)
            compare(all[19].present, false)
            checkKeypad(360, 360, 180, 52)
            tap("fn")
            checkKeypad(360, 360, 180, 52)
            cleanup()
        }
    }
}
