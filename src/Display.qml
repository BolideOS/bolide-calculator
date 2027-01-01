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
import org.asteroid.utils 1.0
import org.bolide.theme 1.0
import org.bolide.ui 1.0

// Two lines: a small expression/note line (with the DEG/RAD badge) and the
// big result line. The result shrinks to fit both its width and height, so it
// keeps working at the large and extra-large shared text sizes. Tapping the
// display toggles the sign (as in the stock calculator).
Item {
    id: display

    property string mainText: "0"
    property string expressionText: ""
    property string noteText: ""
    property string angleText: "DEG"
    property bool error: false
    property string mainStyleName: "ExtraCondensed Medium"

    // Height the two lines want at the current text size.
    readonly property real smallPx: UiScale.textPx(Dims.l(5.2))
    readonly property real smallRowHeight: smallPx * 1.25
    readonly property real mainBasePx: UiScale.textPx(Dims.l(14))
    // On a round panel the first line sits lower and narrower, so the chord
    // of the circle at that height still contains it.
    readonly property real smallTop: DeviceSpecs.hasRoundScreen ? Dims.h(3.5) : 0
    readonly property real smallInset: DeviceSpecs.hasRoundScreen ? Dims.w(18) : Dims.w(6)
    readonly property real naturalHeight: smallTop + smallRowHeight + mainBasePx * 1.15

    signal toggleSign()

    Label {
        id: badge

        objectName: "badge"

        anchors {
            left: parent.left
            leftMargin: display.smallInset
            top: parent.top
            topMargin: display.smallTop
        }
        height: display.smallRowHeight
        text: display.angleText
        color: AppColors.accent
        font.pixelSize: display.smallPx
        verticalAlignment: Text.AlignVCenter
    }

    Label {
        id: note

        objectName: "note"

        anchors {
            left: badge.right
            leftMargin: Dims.w(2)
            right: parent.right
            rightMargin: display.smallInset
            top: parent.top
            topMargin: display.smallTop
        }
        height: display.smallRowHeight
        text: display.error ? display.noteText : display.expressionText
        color: display.error ? AppColors.danger : AppColors.textSoft
        font.pixelSize: display.smallPx
        elide: display.error ? Text.ElideRight : Text.ElideLeft
        horizontalAlignment: Text.AlignRight
        verticalAlignment: Text.AlignVCenter
    }

    Label {
        id: result

        objectName: "result"

        anchors {
            left: parent.left
            leftMargin: Dims.w(6)
            right: parent.right
            rightMargin: Dims.w(6)
            top: note.bottom
            bottom: parent.bottom
        }
        text: display.mainText
        color: display.error ? AppColors.danger : AppColors.text
        font.styleName: display.mainStyleName
        font.pixelSize: display.mainBasePx
        fontSizeMode: Text.Fit
        minimumPixelSize: Dims.l(5)
        elide: Text.ElideNone
        horizontalAlignment: DeviceSpecs.hasRoundScreen ? Text.AlignHCenter : Text.AlignRight
        verticalAlignment: Text.AlignVCenter
    }

    MouseArea {
        anchors.fill: parent
        onClicked: display.toggleSign()
    }
}
