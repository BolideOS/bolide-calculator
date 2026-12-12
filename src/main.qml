/*
 * Copyright (C) 2026 - BolideOS contributors
 *
 * Based on asteroid-calculator
 *   Copyright (C) 2021 - Timo Könnecke <github.com/eLtMosen>
 *                 2015 - Florent Revest <revestflo@gmail.com>
 *                 2011 - Nokia Corporation and/or its subsidiary(-ies).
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
import org.asteroid.utils 1.0
import "CalcModel.js" as Model
import "CalcLayout.js" as Layout

Application {
    id: calcwindow

    centerColor: "#0E2A12"
    outerColor: "#000000"

    property var calcState: Model.create()
    readonly property var calcView: Model.view(calcState)
    // Only these two inputs rebuild the keypad map, so a key press that
    // leaves the layer and angle mode alone does not touch the 20 keys.
    readonly property int keyLayer: calcView.layer
    readonly property string angle: calcView.angle
    readonly property string shape: DeviceSpecs.hasRoundScreen ? "round" : "rect"
    readonly property var cells: Layout.cellsFor(shape, keyLayer, angle)

    function press(keyId) {
        calcState = Model.press(calcState, keyId)
    }

    // qsTrId returns the id itself when no translation is installed; show the
    // English text then instead of a raw id.
    function tr(translated, id, fallback) {
        return translated === id ? fallback : translated
    }

    function errorNote(code) {
        switch (code) {
        case "div0":
            //% "Division by zero"
            return tr(qsTrId("id-calc-err-div0"), "id-calc-err-div0", "Division by zero")
        case "domain":
            //% "Invalid input"
            return tr(qsTrId("id-calc-err-domain"), "id-calc-err-domain", "Invalid input")
        case "overflow":
            //% "Number too large"
            return tr(qsTrId("id-calc-err-overflow"), "id-calc-err-overflow", "Number too large")
        default:
            //% "Incomplete expression"
            return tr(qsTrId("id-calc-err-syntax"), "id-calc-err-syntax", "Incomplete expression")
        }
    }

    Item {
        id: content

        anchors {
            fill: parent
            leftMargin: DeviceSpecs.hasRoundScreen ? Dims.w(8) : Dims.w(1.5)
            rightMargin: DeviceSpecs.hasRoundScreen ? Dims.w(8) : Dims.w(1.5)
            topMargin: DeviceSpecs.hasRoundScreen ? Dims.h(4) : Dims.h(2)
            bottomMargin: DeviceSpecs.hasRoundScreen ? Dims.h(7) : Dims.h(3.6)
        }

        Item {
            id: displayBackground

            objectName: "displayBackground"

            anchors {
                top: parent.top
                left: parent.left
                right: parent.right
            }
            // Grows with the text size but is capped so the keys keep a
            // hit target of at least ~60 px tall on a 360 px panel.
            height: Math.min(Dims.h(26), Math.max(Dims.h(21), display.naturalHeight))

            Rectangle {
                z: -1
                anchors {
                    fill: parent
                    leftMargin: -Dims.w(8)
                    rightMargin: -Dims.w(8)
                    topMargin: -content.anchors.topMargin
                }
                color: "#10281A"
            }

            Display {
                id: display

                objectName: "display"

                anchors.fill: parent
                mainText: calcwindow.calcView.error
                    //% "Error"
                    ? calcwindow.tr(qsTrId("id-calc-error"), "id-calc-error", "Error")
                    : calcwindow.calcView.main
                expressionText: calcwindow.calcView.expr
                noteText: calcwindow.errorNote(calcwindow.calcView.error)
                angleText: calcwindow.angle === "rad" ? "RAD" : "DEG"
                error: calcwindow.calcView.error !== null
                onToggleSign: calcwindow.press("neg")
            }
        }

        // Explicit cell positions (no positioner), so the 20 keys never
        // depend on a layout pass and tile the area exactly.
        Item {
            id: grid

            objectName: "grid"

            readonly property int columns: Layout.COLUMNS
            readonly property int rows: Layout.ROWS
            readonly property real cellWidth: width / columns
            readonly property real cellHeight: height / rows

            anchors {
                top: displayBackground.bottom
                topMargin: Dims.h(1)
                left: parent.left
                right: parent.right
                bottom: parent.bottom
            }

            Repeater {
                model: Layout.COLUMNS * Layout.ROWS

                CalcKey {
                    objectName: "key" + index
                    x: (index % grid.columns) * grid.cellWidth
                    y: Math.floor(index / grid.columns) * grid.cellHeight
                    width: grid.cellWidth
                    height: grid.cellHeight
                    cell: calcwindow.cells[index]
                    onActivated: calcwindow.press(keyId)
                }
            }
        }
    }
}
