import QtQuick 2.12

// Host test stand-in for qml-asteroid's Application. The real one draws a
// FlatMesh from centerColor/outerColor; this approximates it with a plain
// radial gradient so screenshots have a comparable backdrop.
Item {
    id: root

    property color centerColor: "#0E2A12"
    property color outerColor: "#000000"

    Canvas {
        anchors.fill: parent
        onPaint: {
            var ctx = getContext("2d")
            var g = ctx.createRadialGradient(width / 2, height / 2, 0,
                                             width / 2, height / 2, Math.max(width, height) * 0.75)
            g.addColorStop(0, root.centerColor)
            g.addColorStop(1, root.outerColor)
            ctx.fillStyle = g
            ctx.fillRect(0, 0, width, height)
        }
        Component.onCompleted: requestPaint()
    }
}
