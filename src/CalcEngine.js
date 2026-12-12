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

// Expression engine: a recursive-descent parser over a token array plus a
// tree evaluator. Pure functions, no eval(), no timers, no QML types.
//
// Token shapes (built by CalcModel.js):
//   {t:'num',   s:'12.5'}            number being typed, kept as text
//   {t:'const', name:'pi'|'e'|'ans', v:<number>}
//   {t:'bin',   op:'+'|'-'|'*'|'/'|'^'}
//   {t:'neg'}                        unary minus
//   {t:'lp'} / {t:'rp'}              parentheses
//   {t:'fn',    name:'sin'|...}      function name including its "("
//   {t:'post',  op:'%'|'!'|'sq'|'cube'|'inv'}
//
// Grammar (implicit multiplication ranks with * and /):
//   expr    := term { (+|-) term }
//   term    := unary { (*|/|<implicit>) unary }
//   unary   := - unary | power
//   power   := postfix [ ^ powerOperand ]        right associative
//   postfix := primary { ! | % | sq | cube | inv }
//   primary := num | const | ( expr ) | fn expr )
// Missing closing parentheses at the end of the input are closed implicitly.
.pragma library

var MAX_DIGITS = 12;

function CalcError(code) {
    this.code = code;
}

function isOperandEnd(tok) {
    return !!tok && (tok.t === 'num' || tok.t === 'const' || tok.t === 'rp' || tok.t === 'post');
}

function isOperandStart(tok) {
    return !!tok && (tok.t === 'num' || tok.t === 'const' || tok.t === 'lp' || tok.t === 'fn');
}

// Round away binary noise such as 0.49999999999999994 -> 0.5.
function clean15(v) {
    if (v === 0 || !isFinite(v))
        return v;
    return Number(v.toPrecision(15));
}

function check(v) {
    if (isNaN(v))
        throw new CalcError('domain');
    if (!isFinite(v))
        throw new CalcError('overflow');
    return v;
}

// ---------------------------------------------------------------- parsing

function parse(tokens) {
    var pos = 0;

    function peek() { return tokens[pos]; }

    function isBin(tok, a, b) {
        return !!tok && tok.t === 'bin' && (tok.op === a || tok.op === b);
    }

    function expr() {
        var node = term();
        while (isBin(peek(), '+', '-')) {
            var op = tokens[pos++].op;
            node = { k: 'add', op: op, l: node, r: term() };
        }
        return node;
    }

    function term() {
        var node = unary();
        for (;;) {
            var p = peek();
            if (isBin(p, '*', '/')) {
                pos++;
                node = { k: 'bin', op: p.op, l: node, r: unary() };
            } else if (isOperandStart(p)) {
                node = { k: 'bin', op: '*', l: node, r: unary() };
            } else {
                return node;
            }
        }
    }

    function unary() {
        if (peek() && peek().t === 'neg') {
            pos++;
            return { k: 'neg', a: unary() };
        }
        return power();
    }

    function power() {
        var base = postfix();
        if (isBin(peek(), '^')) {
            pos++;
            return { k: 'bin', op: '^', l: base, r: powerOperand() };
        }
        return base;
    }

    function powerOperand() {
        if (peek() && peek().t === 'neg') {
            pos++;
            return { k: 'neg', a: powerOperand() };
        }
        return power();
    }

    function postfix() {
        var node = primary();
        while (peek() && peek().t === 'post')
            node = { k: 'post', op: tokens[pos++].op, a: node };
        return node;
    }

    function closeGroup() {
        if (peek() && peek().t === 'rp')
            pos++;
        else if (pos < tokens.length)
            throw new CalcError('syntax');
    }

    function primary() {
        var p = peek();
        if (!p)
            throw new CalcError('syntax');
        if (p.t === 'num') {
            pos++;
            var v = parseFloat(p.s);
            if (isNaN(v))
                throw new CalcError('syntax');
            return { k: 'num', v: v };
        }
        if (p.t === 'const') {
            pos++;
            return { k: 'num', v: p.v };
        }
        if (p.t === 'lp') {
            pos++;
            var inner = expr();
            closeGroup();
            return inner;
        }
        if (p.t === 'fn') {
            pos++;
            var arg = expr();
            closeGroup();
            return { k: 'fn', name: p.name, a: arg };
        }
        throw new CalcError('syntax');
    }

    var tree = expr();
    if (pos < tokens.length)
        throw new CalcError('syntax');
    return tree;
}

// ------------------------------------------------------------- evaluation

function factorial(x) {
    if (x < 0 || Math.floor(x) !== x)
        throw new CalcError('domain');
    if (x > 170)
        throw new CalcError('overflow');
    var r = 1;
    for (var i = 2; i <= x; i++)
        r *= i;
    return r;
}

function power(l, r) {
    if (l === 0 && r < 0)
        throw new CalcError('div0');
    if (l < 0 && Math.floor(r) !== r)
        throw new CalcError('domain');
    return check(Math.pow(l, r));
}

// Degree arguments are reduced mod 360 so multiples of 90 are exact.
function reduceDeg(x) {
    var r = x % 360;
    return r < 0 ? r + 360 : r;
}

function sinOf(x, deg) {
    if (deg) {
        var r = reduceDeg(x);
        if (r === 0 || r === 180) return 0;
        if (r === 90) return 1;
        if (r === 270) return -1;
        return clean15(Math.sin(x * Math.PI / 180));
    }
    var s = Math.sin(x);
    if (Math.abs(s) < 1e-14 && Math.abs(x) > 1e-3)
        s = 0;
    return clean15(s);
}

function cosOf(x, deg) {
    if (deg) {
        var r = reduceDeg(x);
        if (r === 90 || r === 270) return 0;
        if (r === 0) return 1;
        if (r === 180) return -1;
        return clean15(Math.cos(x * Math.PI / 180));
    }
    var c = Math.cos(x);
    if (Math.abs(c) < 1e-14 && Math.abs(x) > 1e-3)
        c = 0;
    return clean15(c);
}

function tanOf(x, deg) {
    if (deg) {
        var r = reduceDeg(x);
        if (r === 90 || r === 270) throw new CalcError('domain');
        if (r === 0 || r === 180) return 0;
        return clean15(Math.tan(x * Math.PI / 180));
    }
    var c = cosOf(x, false);
    if (c === 0)
        throw new CalcError('domain');
    return clean15(sinOf(x, false) / c);
}

function inverseAngle(r, deg) {
    return clean15(deg ? r * 180 / Math.PI : r);
}

function applyFn(name, x, deg) {
    switch (name) {
    case 'sin': return sinOf(x, deg);
    case 'cos': return cosOf(x, deg);
    case 'tan': return tanOf(x, deg);
    case 'asin':
        if (x < -1 || x > 1) throw new CalcError('domain');
        return inverseAngle(Math.asin(x), deg);
    case 'acos':
        if (x < -1 || x > 1) throw new CalcError('domain');
        return inverseAngle(Math.acos(x), deg);
    case 'atan': return inverseAngle(Math.atan(x), deg);
    case 'ln':
        if (x <= 0) throw new CalcError('domain');
        return clean15(Math.log(x));
    case 'log':
        if (x <= 0) throw new CalcError('domain');
        return clean15(Math.log10(x));
    case 'exp': return check(clean15(Math.exp(x)));
    case 'tenpow': return check(clean15(Math.pow(10, x)));
    case 'sqrt':
        if (x < 0) throw new CalcError('domain');
        return Math.sqrt(x);
    case 'cbrt': return clean15(Math.cbrt(x));
    }
    throw new CalcError('syntax');
}

function applyPost(op, x) {
    switch (op) {
    case '%': return x / 100;
    case '!': return factorial(x);
    case 'sq': return check(x * x);
    case 'cube': return check(x * x * x);
    case 'inv':
        if (x === 0) throw new CalcError('div0');
        return 1 / x;
    }
    throw new CalcError('syntax');
}

// "a + 18%" means a plus 18% of a (also "a - 18%"); the right-hand side
// must be a bare percentage, optionally negated.
function percentOperand(node) {
    if (node.k === 'post' && node.op === '%')
        return { sign: 1, a: node.a };
    if (node.k === 'neg') {
        var inner = percentOperand(node.a);
        if (inner)
            return { sign: -inner.sign, a: inner.a };
    }
    return null;
}

function ev(node, deg) {
    switch (node.k) {
    case 'num':
        return node.v;
    case 'neg':
        return -ev(node.a, deg);
    case 'post':
        return applyPost(node.op, ev(node.a, deg));
    case 'fn':
        return applyFn(node.name, ev(node.a, deg), deg);
    case 'add':
        var left = ev(node.l, deg);
        var pct = percentOperand(node.r);
        var right;
        if (pct)
            right = left * pct.sign * ev(pct.a, deg) / 100;
        else
            right = ev(node.r, deg);
        return check(node.op === '+' ? left + right : left - right);
    case 'bin':
        var a = ev(node.l, deg);
        var b = ev(node.r, deg);
        switch (node.op) {
        case '*': return check(a * b);
        case '/':
            if (b === 0) throw new CalcError('div0');
            return check(a / b);
        case '^': return power(a, b);
        }
    }
    throw new CalcError('syntax');
}

// Returns {ok:true, value} or {ok:false, error:'div0'|'domain'|'overflow'|'syntax'}.
function evaluate(tokens, angle) {
    try {
        if (!tokens || tokens.length === 0)
            throw new CalcError('syntax');
        var value = ev(parse(tokens), angle !== 'rad');
        return { ok: true, value: check(value) };
    } catch (err) {
        if (err instanceof CalcError)
            return { ok: false, error: err.code };
        throw err;
    }
}

// --------------------------------------------------------------- formatting

// 12 significant digits, trailing zeros stripped, scientific notation outside
// [1e-9, 1e12). Always ASCII with a '.' decimal point and '-' sign.
function formatNumber(v) {
    if (v === 0 || isNaN(v))
        return '0';
    var r = Number(v.toPrecision(MAX_DIGITS));
    if (r === 0)
        return '0';
    var exp10 = parseInt(r.toExponential().split('e')[1], 10);
    var s;
    if (exp10 >= MAX_DIGITS || exp10 < -9) {
        s = r.toExponential(MAX_DIGITS - 3);
        var parts = s.split('e');
        var mant = parts[0];
        if (mant.indexOf('.') >= 0)
            mant = mant.replace(/0+$/, '').replace(/\.$/, '');
        return mant + 'e' + parseInt(parts[1], 10);
    }
    s = r.toFixed(Math.max(0, MAX_DIGITS - 1 - exp10));
    if (s.indexOf('.') >= 0)
        s = s.replace(/0+$/, '').replace(/\.$/, '');
    return s;
}
