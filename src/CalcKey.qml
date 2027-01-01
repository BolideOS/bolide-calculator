/*
 * Copyright (C) 2026 - BolideOS contributors
 *
 * This program is free software: you can redistribute it and/or modify
 * it under the terms of the GNU General Public License as published by
 * the Free Software Foundation, either version 3 of the License, or
 * (at your option) any later version.
 *
 * This program is distributed in the hope that it will be useful,
 * but WITHOUT ANY WARRANTY; without even the implied warranty of
 * MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE. See the
 * GNU General Public License for more details.
 *
 * You should have received a copy of the GNU General Public License
 * along with this program. If not, see <http://www.gnu.org/licenses/>.
 */

import QtQuick 2.12
import org.asteroid.controls 1.0
import org.bolide.theme 1.0
import org.bolide.ui 1.0

// One keypad cell. The MouseArea fills the whole cell (the visible face is
// inset by `gap`), so there are no dead zones between keys. A key with a
// long-press alternate shows its hint glyph in the top-right corner; once the
// long press fires, the face switches to the alternate until the finger lifts.
// Nothing here runs while idle: the hold Timer only runs during a press.
Item {
    id: key

    property var cell: null
    property real gap: Dims.w(1.2)
    property int holdInterval: 450

    signal activated(string keyId)

    readonly property bool present: cell !== null && cell !== undefined
    readonly property bool hasHold: present && cell.hold !== ""
    readonly property bool down: mouse.containsPress
    property bool holdFired: false
    readonly property bool showHold: holdFired && down

    readonly property string kind: present ? cell.kind : "digit"
    readonly property bool bigGlyph: kind === "digit" || kind === "op"
                                     || kind === "eq" || kind === "clear"
    readonly property color foreground: kind === "eq" ? AppColors.primaryText
        : kind === "clear" ? AppColors.danger
        : kind === "digit" || kind === "fn" ? AppColors.text : AppColors.accent
    readonly property color hintColor: kind === "eq" ? AppColors.primaryText : AppColors.textSoft
    // Every colour is fully opaque so no text or key ever shows what is
    // behind it. A press inverts the key to a light face with dark text.
    readonly property color faceColor: kind === "eq" ? AppColors.primaryFill
        : kind === "digit" ? AppColors.buttonFill
        : kind === "fn" || kind === "layer" ? AppColors.rowFill : AppColors.barFill
    readonly property color pressedFaceColor: showHold ? AppColors.text : AppColors.accent

    // Both sizes scale with the shared text size and are capped to their box,
    // so larger text never spills into a neighbouring key. Only labels longer
    // than one glyph search for a fitting size: it is slow, and most of the
    // keypad is single glyphs. Clipping would cost a draw call per label.
    readonly property real glyphBase: bigGlyph ? height * 0.5 : height * 0.34
    readonly property real hintBase: height * 0.26
    readonly property real hintBand: UiScale.textPx(hintBase) * 1.1

    Rectangle {
        id: face

        objectName: "face"

        visible: key.present
        anchors {
            fill: parent
            margins: key.gap / 2
        }
        radius: Math.min(width, height) * 0.24
        color: key.down ? key.pressedFaceColor : key.faceColor
    }

    Label {
        id: glyph

        objectName: "glyph"

        visible: key.present
        anchors {
            left: face.left
            right: face.right
            top: face.top
            bottom: face.bottom
            topMargin: key.hasHold && !key.showHold ? key.hintBand * (key.bigGlyph ? 0.25 : 0.85) : 0
        }
        text: key.present ? (key.showHold ? key.cell.holdLabel : key.cell.label) : ""
        color: key.down ? AppColors.accentText : key.foreground
        font.pixelSize: Math.max(minimumPixelSize, Math.min(UiScale.textPx(key.glyphBase), height * 0.72))
        fontSizeMode: text.length > 1 ? Text.Fit : Text.FixedSize
        clip: false
        minimumPixelSize: 8
        elide: Text.ElideNone
        horizontalAlignment: Text.AlignHCenter
        verticalAlignment: Text.AlignVCenter
    }

    Label {
        id: hint

        objectName: "hint"

        visible: key.hasHold && !key.showHold
        anchors {
            top: face.top
            right: face.right
            topMargin: key.height * 0.04
            rightMargin: key.width * 0.09
        }
        width: Math.min(implicitWidth, face.width * 0.8)
        height: key.hintBand
        text: key.hasHold ? key.cell.holdLabel : ""
        color: key.down ? AppColors.accentText : key.hintColor
        font.pixelSize: UiScale.textPx(key.hintBase)
        fontSizeMode: Text.Fit
        clip: false
        minimumPixelSize: 6
        elide: Text.ElideNone
        horizontalAlignment: Text.AlignRight
        verticalAlignment: Text.AlignVCenter
    }

    MouseArea {
        id: mouse

        anchors.fill: parent
        enabled: key.present
        onPressed: key.holdFired = false
        onCanceled: key.holdFired = false
        onClicked: if (!key.holdFired) key.activated(key.cell.id)
    }

    Timer {
        interval: key.holdInterval
        repeat: false
        running: key.hasHold && mouse.containsPress && !key.holdFired
        onTriggered: {
            key.holdFired = true
            key.activated(key.cell.hold)
        }
    }
}
