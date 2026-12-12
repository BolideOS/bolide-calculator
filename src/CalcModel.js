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

// Key-press state machine. A state is a plain object; press() never mutates
// its argument and returns a fresh one, so QML can assign it to a `var`
// property and get change notifications. No timers, no QML types.
.pragma library
.import "CalcEngine.js" as Engine

var MAX_TOKENS = 60;
var MAX_DEPTH = 20;

var OP_TEXT = { '+': '+', '-': '\u2212', '*': '\u00d7', '/': '\u00f7', '^': '^' };
var POST_TEXT = { '%': '%', '!': '!', 'sq': '\u00b2', 'cube': '\u00b3', 'inv': '\u207b\u00b9' };
var CONST_TEXT = { 'pi': '\u03c0', 'e': 'e', 'ans': 'ANS' };
var FN_TEXT = {
    sin: 'sin(', cos: 'cos(', tan: 'tan(', asin: 'asin(', acos: 'acos(', atan: 'atan(',
    ln: 'ln(', log: 'log(', exp: 'e^(', tenpow: '10^(',
    sqrt: '\u221a(', cbrt: '\u00b3\u221a('
};
var BIN_KEYS = { add: '+', sub: '-', mul: '*', div: '/', pow: '^' };
var POST_KEYS = { pct: '%', fact: '!', sq: 'sq', cube: 'cube', inv: 'inv' };
var CONST_KEYS = { pi: Math.PI, e: Math.E };

function create() {
    return { tokens: [], afterEquals: false, lastExpr: '', ans: 0,
             angle: 'deg', layer: 1, error: null };
}

function clone(s) {
    return {
        tokens: s.tokens.map(function (tok) {
            var c = {};
            for (var k in tok)
                c[k] = tok[k];
            return c;
        }),
        afterEquals: s.afterEquals, lastExpr: s.lastExpr, ans: s.ans,
        angle: s.angle, layer: s.layer, error: s.error
    };
}

function lastOf(tokens) {
    return tokens.length ? tokens[tokens.length - 1] : null;
}

function depthOf(tokens) {
    var d = 0;
    for (var i = 0; i < tokens.length; i++) {
        if (tokens[i].t === 'lp' || tokens[i].t === 'fn') d++;
        else if (tokens[i].t === 'rp') d--;
    }
    return d;
}

function push(st, tok) {
    if (st.tokens.length < MAX_TOKENS)
        st.tokens.push(tok);
}

function tokenText(tok) {
    switch (tok.t) {
    case 'num': return tok.s;
    case 'const': return CONST_TEXT[tok.name];
    case 'bin': return OP_TEXT[tok.op];
    case 'neg': return '\u2212';
    case 'lp': return '(';
    case 'rp': return ')';
    case 'fn': return FN_TEXT[tok.name];
    case 'post': return POST_TEXT[tok.op];
    }
    return '';
}

function exprText(tokens) {
    var out = '';
    for (var i = 0; i < tokens.length; i++)
        out += tokenText(tokens[i]);
    return out;
}

// Drop trailing operators / open groups so a half-typed expression still
// has a value ("2+3x" previews as 5).
function completed(tokens) {
    var t = tokens.slice();
    for (;;) {
        var last = lastOf(t);
        if (last && (last.t === 'bin' || last.t === 'neg' || last.t === 'lp' || last.t === 'fn'))
            t.pop();
        else
            return t;
    }
}

// Index of the group/number that the primary ending at index `end` starts at
// (postfix keys included), or -1.
function primaryStart(t, end) {
    var i = end;
    while (i >= 0 && t[i].t === 'post')
        i--;
    if (i < 0)
        return -1;
    if (t[i].t === 'num' || t[i].t === 'const')
        return i;
    if (t[i].t !== 'rp')
        return -1;
    var depth = 0;
    for (; i >= 0; i--) {
        if (t[i].t === 'rp') depth++;
        else if (t[i].t === 'lp' || t[i].t === 'fn') {
            depth--;
            if (depth === 0) return i;
        }
    }
    return -1;
}

function isPow(tok) {
    return !!tok && tok.t === 'bin' && tok.op === '^';
}

// Start of the whole power term ("2^3" for the tokens 2,^,3), so a sign
// toggle negates 2^3 and not just the exponent.
function termStart(t) {
    var i = primaryStart(t, t.length - 1);
    if (i < 0)
        return -1;
    for (;;) {
        var j = i;
        if (j > 1 && t[j - 1].t === 'neg' && isPow(t[j - 2]))
            j--;
        if (j > 0 && isPow(t[j - 1])) {
            var k = primaryStart(t, j - 2);
            if (k < 0)
                return i;
            i = k;
        } else {
            return i;
        }
    }
}

function digitCount(s) {
    return s.replace('.', '').length;
}

// A new operand begins: start fresh after "=" or multiply implicitly.
function beginOperand(st) {
    if (st.afterEquals) {
        st.afterEquals = false;
        st.lastExpr = '';
        st.tokens = [];
    } else if (Engine.isOperandEnd(lastOf(st.tokens))) {
        push(st, { t: 'bin', op: '*' });
    }
}

// An operator/postfix continues from the previous result after "=".
function continueFromAnswer(st) {
    if (st.afterEquals) {
        st.afterEquals = false;
        st.lastExpr = '';
        st.tokens = [{ t: 'const', name: 'ans', v: st.ans }];
    }
}

function enterDigit(st, d) {
    var last = lastOf(st.tokens);
    if (!st.afterEquals && last && last.t === 'num') {
        if (digitCount(last.s) >= Engine.MAX_DIGITS)
            return;
        last.s = last.s === '0' ? d : last.s + d;
        return;
    }
    beginOperand(st);
    push(st, { t: 'num', s: d });
}

function enterDot(st) {
    var last = lastOf(st.tokens);
    if (!st.afterEquals && last && last.t === 'num') {
        if (last.s.indexOf('.') < 0)
            last.s += '.';
        return;
    }
    beginOperand(st);
    push(st, { t: 'num', s: '0.' });
}

function enterBinary(st, op) {
    continueFromAnswer(st);
    var t = st.tokens;
    var last = lastOf(t);
    if (!last) {
        if (op === '-')
            push(st, { t: 'neg' });
        else {
            push(st, { t: 'num', s: '0' });
            push(st, { t: 'bin', op: op });
        }
        return;
    }
    if (last.t === 'neg') {
        if (op === '-')
            return;
        t.pop();
        last = lastOf(t);
        if (!last) {
            push(st, { t: 'num', s: '0' });
            push(st, { t: 'bin', op: op });
            return;
        }
    }
    if (last.t === 'bin') {
        if (op === '-' && (last.op === '*' || last.op === '/' || last.op === '^'))
            push(st, { t: 'neg' });
        else
            last.op = op;
    } else if (last.t === 'lp' || last.t === 'fn') {
        if (op === '-')
            push(st, { t: 'neg' });
    } else {
        push(st, { t: 'bin', op: op });
    }
}

function enterPostfix(st, op) {
    continueFromAnswer(st);
    if (Engine.isOperandEnd(lastOf(st.tokens)))
        push(st, { t: 'post', op: op });
}

function enterSign(st) {
    if (st.afterEquals) {
        st.afterEquals = false;
        st.lastExpr = '';
        st.tokens = [{ t: 'neg' }, { t: 'const', name: 'ans', v: st.ans }];
        return;
    }
    var t = st.tokens;
    var last = lastOf(t);
    if (!last || !Engine.isOperandEnd(last)) {
        if (last && last.t === 'neg')
            t.pop();
        else
            push(st, { t: 'neg' });
        return;
    }
    var start = termStart(t);
    if (start < 0)
        return;
    if (start > 0 && t[start - 1].t === 'neg')
        t.splice(start - 1, 1);
    else
        t.splice(start, 0, { t: 'neg' });
}

function enterBackspace(st) {
    if (st.afterEquals) {
        st.afterEquals = false;
        st.lastExpr = '';
        return;
    }
    var last = lastOf(st.tokens);
    if (!last)
        return;
    if (last.t === 'num' && last.s.length > 1)
        last.s = last.s.slice(0, -1);
    else
        st.tokens.pop();
}

function enterEquals(st) {
    var toks = completed(st.tokens);
    if (toks.length === 0)
        return;
    var r = Engine.evaluate(toks, st.angle);
    if (!r.ok) {
        st.error = r.error;
        return;
    }
    st.ans = Engine.clean15(r.value);
    st.lastExpr = exprText(toks) + ' =';
    st.tokens = [];
    st.afterEquals = true;
}

// ids: '0'-'9' dot add sub mul div pow eq clear allclear back neg lp rp pct fact sq
// cube inv pi e ans sin cos tan asin acos atan ln log exp tenpow sqrt cbrt
// fn layer1 deg
function press(state, id) {
    var st = clone(state);

    // Layer and mode keys do not edit the expression.
    if (id === 'fn') { st.layer = 2; return st; }
    if (id === 'layer1') { st.layer = 1; return st; }
    if (id === 'deg') {
        st.angle = st.angle === 'deg' ? 'rad' : 'deg';
        return st;
    }

    st.error = null;
    st.layer = 1;

    if (id.length === 1 && id >= '0' && id <= '9') {
        enterDigit(st, id);
    } else if (id === 'dot') {
        enterDot(st);
    } else if (BIN_KEYS[id]) {
        enterBinary(st, BIN_KEYS[id]);
    } else if (POST_KEYS[id]) {
        enterPostfix(st, POST_KEYS[id]);
    } else if (id === 'pi' || id === 'e') {
        beginOperand(st);
        push(st, { t: 'const', name: id, v: CONST_KEYS[id] });
    } else if (id === 'ans') {
        beginOperand(st);
        push(st, { t: 'const', name: 'ans', v: st.ans });
    } else if (id === 'lp') {
        if (depthOf(st.tokens) < MAX_DEPTH) {
            beginOperand(st);
            push(st, { t: 'lp' });
        }
    } else if (id === 'rp') {
        if (depthOf(st.tokens) > 0 && Engine.isOperandEnd(lastOf(st.tokens)))
            push(st, { t: 'rp' });
    } else if (FN_TEXT[id]) {
        if (depthOf(st.tokens) < MAX_DEPTH) {
            beginOperand(st);
            push(st, { t: 'fn', name: id });
        }
    } else if (id === 'neg') {
        enterSign(st);
    } else if (id === 'back') {
        enterBackspace(st);
    } else if (id === 'clear' || id === 'allclear') {
        st.tokens = [];
        st.afterEquals = false;
        st.lastExpr = '';
        if (id === 'allclear')
            st.ans = 0;
    } else if (id === 'eq') {
        enterEquals(st);
    }
    return st;
}

function lastNumberText(tokens) {
    for (var i = tokens.length - 1; i >= 0; i--) {
        if (tokens[i].t === 'num')
            return tokens[i].s;
    }
    return '0';
}

function signed(text) {
    return text.replace(/-/g, '\u2212');
}

// What the two display lines should show: {main, expr, error, angle, layer}.
// `error` is a code from the engine; `main` is then the constant 'Error'.
function view(s) {
    var t = s.tokens;
    var last = lastOf(t);
    var main;
    var expr = exprText(t);

    if (!last) {
        main = s.afterEquals ? Engine.formatNumber(s.ans) : '0';
        expr = s.afterEquals ? s.lastExpr : '';
    } else if (last.t === 'num' || last.t === 'const') {
        var negated = t.length > 1 && t[t.length - 2].t === 'neg';
        var text = last.t === 'num' ? last.s : Engine.formatNumber(last.v);
        main = (negated ? '-' : '') + text;
    } else {
        var r = Engine.evaluate(completed(t), s.angle);
        main = r.ok ? Engine.formatNumber(r.value) : lastNumberText(t);
    }
    if (s.error)
        main = 'Error';
    return { main: signed(main), expr: expr, error: s.error,
             angle: s.angle, layer: s.layer };
}
