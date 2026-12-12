import QtQuick 2.12
import QtTest 1.2
import org.asteroid.controls 1.0
import org.asteroid.utils 1.0
import org.bolide.ui 1.0

// Offscreen screenshot renderer for docs/. Not a pass/fail test of layout (see
// tst_calculator.qml); it writes PNGs so a person can look at them. Run it
// through tests/render.sh, which supplies the OS fonts.
//
// The black corner mask uses an ESTIMATED 48 px panel corner radius: the real
// Beluga radius is not documented in the sources. Fonts and the Application
// background are host stand-ins, so colours and glyph metrics are approximate.
TestCase {
    id: tc

    name: "Screenshots"
    width: 420
    height: 420
    visible: true
    when: windowShown

    readonly property string outDir: Qt.resolvedUrl("../../docs/").toString().replace("file://", "")
    readonly property real exportScale: 2

    property var frame: null
    property var calc: null

    Component {
        id: frameComponent

        Item {
            property real cornerRadius: 48

            Canvas {
                id: mask

                anchors.fill: parent
                z: 100
                onPaint: {
                    var ctx = getContext("2d")
                    ctx.reset()
                    ctx.fillStyle = "#000000"
                    var R = parent.cornerRadius
                    var corners = [[0, 0, 1, 1], [width, 0, -1, 1], [0, height, 1, -1], [width, height, -1, -1]]
                    for (var i = 0; i < corners.length; i++) {
                        var c = corners[i]
                        ctx.save()
                        ctx.setTransform(c[2], 0, 0, c[3], c[0], c[1])
                        ctx.beginPath()
                        ctx.moveTo(0, 0)
                        ctx.lineTo(R, 0)
                        ctx.arc(R, R, R, -Math.PI / 2, Math.PI, true)
                        ctx.closePath()
                        ctx.fill()
                        ctx.restore()
                    }
                }
                Component.onCompleted: requestPaint()
            }
        }
    }

    function init() {
        UiScale.textSize = "standard"
        UiScale.controlSize = "standard"
        UiScale.fontFamily = "Noto Sans"
        DeviceSpecs.hasRoundScreen = false
    }

    function cleanup() {
        if (frame) {
            calc.destroy()
            frame.destroy()
            frame = null
            calc = null
        }
    }

    function open(w, h, corner) {
        Dims.screenW = w
        Dims.screenH = h
        frame = frameComponent.createObject(tc, { width: w, height: h, cornerRadius: corner })
        var comp = Qt.createComponent("../../src/main.qml")
        verify(comp.status === Component.Ready, comp.errorString())
        calc = comp.createObject(frame, { width: w, height: h })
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

    function keyById(id) {
        var grid = find(calc, "grid")
        for (var i = 0; i < grid.children.length; i++) {
            var k = grid.children[i]
            if (k.present && k.cell.id === id)
                return k
        }
        return null
    }

    function tap(id) {
        var k = keyById(id)
        verify(k !== null, "no key " + id)
        mouseClick(k, k.width / 2, k.height / 2)
    }

    function typeKeys(list) {
        for (var i = 0; i < list.length; i++)
            tap(list[i])
    }

    function holdDown(id) {
        var k = keyById(id)
        mousePress(k, k.width / 2, k.height / 2)
        tryCompare(k, "holdFired", true, 3000)
        return k
    }

    function releaseKey(k) {
        mouseRelease(k, k.width / 2, k.height / 2)
    }

    function shot(name) {
        waitForRendering(frame)
        wait(150)
        var done = false
        var ok = false
        frame.grabToImage(function (result) {
            ok = result.saveToFile(outDir + name)
            done = true
        }, Qt.size(frame.width * exportScale, frame.height * exportScale))
        tryVerify(function () { return done }, 5000)
        verify(ok, "could not write " + outDir + name)
    }

    function test_layer1_tip() {
        open(320, 360, 48)
        typeKeys(["8", "5", "dot", "5", "add", "1", "8"])
        releaseKey(holdDown("div"))
        shot("layer1-tip.png")
    }

    function test_layer1_hold_fired() {
        open(320, 360, 48)
        typeKeys(["8", "5", "dot", "5", "add", "1", "8"])
        var k = holdDown("div")
        shot("layer1-hold-fired.png")
        releaseKey(k)
    }

    function test_layer2() {
        open(320, 360, 48)
        typeKeys(["3", "0"])
        tap("fn")
        shot("layer2.png")
    }

    function test_layer2_radians() {
        open(320, 360, 48)
        tap("fn")
        tap("deg")
        shot("layer2-rad.png")
    }

    function test_error() {
        open(320, 360, 48)
        typeKeys(["5", "div", "0", "eq"])
        shot("layer1-error.png")
    }

    function test_extra_large_layer1() {
        UiScale.textSize = "extra-large"
        open(320, 360, 48)
        typeKeys(["1", "div", "3", "eq", "neg"])
        shot("layer1-extra-large.png")
    }

    function test_extra_large_layer2() {
        UiScale.textSize = "extra-large"
        open(320, 360, 48)
        typeKeys(["1", "div", "3", "eq", "neg"])
        tap("fn")
        shot("layer2-extra-large.png")
    }

    function test_round_generic_panel() {
        DeviceSpecs.hasRoundScreen = true
        open(360, 360, 180)
        typeKeys(["8", "5", "dot", "5", "mul", "1", "8"])
        releaseKey(holdDown("div"))
        shot("round-layer1.png")
    }
}
