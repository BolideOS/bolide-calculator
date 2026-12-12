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

// Keypad layer maps: 5 columns x 4 rows, row-major, `null` = no key.
// A cell is {id, label, kind, hold, holdLabel}; `hold` is the key id fired
// by a long press and `holdLabel` the small hint drawn on the key.
// Glyphs are limited to what the stock UI fonts (Noto Sans / Roboto Condensed)
// reliably cover (no U+232B, U+221B, U+02B8, arrows), hence "<" for backspace
// and "x^y" for the power key.
.pragma library

var COLUMNS = 5;
var ROWS = 4;

function key(id, label, kind, hold, holdLabel) {
    return { id: id, label: label, kind: kind || 'fn',
             hold: hold || '', holdLabel: holdLabel || '' };
}

function digit(d) { return key(d, d, 'digit'); }

var DIV = key('div', '\u00f7', 'op', 'pct', '%');
var MUL = key('mul', '\u00d7', 'op', 'pow', '^');
var SUB = key('sub', '\u2212', 'op', 'lp', '(');
var ADD = key('add', '+', 'op', 'rp', ')');
var EQ = key('eq', '=', 'eq', 'ans', 'ANS');
var CLEAR = key('clear', 'C', 'clear');
var BACK = key('back', '<', 'clear', 'allclear', 'AC');
var FN = key('fn', 'fn', 'layer');
var BACK_TO_1 = key('layer1', '123', 'layer');
var DOT = key('dot', '.', 'digit');

// Rectangular panels (Beluga is 320x360): all 20 cells are usable.
var RECT_LAYER1 = [
    DIV, digit('7'), digit('8'), digit('9'), SUB,
    MUL, digit('4'), digit('5'), digit('6'), ADD,
    CLEAR, digit('1'), digit('2'), digit('3'), EQ,
    FN, DOT, digit('0'), BACK, key('neg', '\u00b1', 'op')
];

var RECT_LAYER2 = [
    key('sin', 'sin', 'fn', 'asin', 'asin'), key('cos', 'cos', 'fn', 'acos', 'acos'),
    key('tan', 'tan', 'fn', 'atan', 'atan'),
    key('ln', 'ln', 'fn', 'exp', 'e^x'), key('log', 'log', 'fn', 'tenpow', '10^x'),
    key('pi', '\u03c0'), key('e', 'e'),
    key('sqrt', '\u221a', 'fn', 'cbrt', '\u00b3\u221a'),
    key('sq', 'x\u00b2', 'fn', 'cube', 'x\u00b3'), key('pow', 'x^y'),
    CLEAR, key('lp', '(', 'op'), key('rp', ')', 'op'), key('fact', 'n!'), EQ,
    BACK_TO_1, key('deg', 'DEG', 'layer'), key('inv', '1/x'), BACK,
    key('ans', 'ANS')
];

// Round panels: the two bottom corner cells would be clipped by the bezel,
// so row 4 keeps only columns 2-4 and `fn` takes the "C" cell. C is the long
// press of "<"; the sign key is the long press of ".".
var ROUND_LAYER1 = [
    DIV, digit('7'), digit('8'), digit('9'), SUB,
    MUL, digit('4'), digit('5'), digit('6'), ADD,
    FN, digit('1'), digit('2'), digit('3'), EQ,
    null, key('dot', '.', 'digit', 'neg', '\u00b1'), digit('0'), BACK, null
];

var ROUND_LAYER2 = [
    RECT_LAYER2[0], RECT_LAYER2[1], RECT_LAYER2[2], RECT_LAYER2[3], RECT_LAYER2[4],
    RECT_LAYER2[5], RECT_LAYER2[6], RECT_LAYER2[7], RECT_LAYER2[8], RECT_LAYER2[9],
    BACK_TO_1, RECT_LAYER2[11], RECT_LAYER2[12], RECT_LAYER2[13], EQ,
    null, key('deg', 'DEG', 'layer'), key('inv', '1/x'), BACK, null
];

// shape: 'rect' | 'round'; layer: 1 | 2; angle: 'deg' | 'rad' (label of the
// DEG key). Returns a fresh array so callers can bind to it.
function cellsFor(shape, layer, angle) {
    var src;
    if (shape === 'round')
        src = layer === 2 ? ROUND_LAYER2 : ROUND_LAYER1;
    else
        src = layer === 2 ? RECT_LAYER2 : RECT_LAYER1;
    return src.map(function (cell) {
        if (cell && cell.id === 'deg') {
            return key('deg', angle === 'rad' ? 'RAD' : 'DEG', 'layer');
        }
        return cell;
    });
}
