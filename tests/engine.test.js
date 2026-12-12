'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { Engine, Model, Layout } = require('./loader');

// Key DSL: digits as-is, '.' dot, + - * / ^ operators, '=' equals, '%'
// percent, '(' ')' '!' ~ (sign) < (back) C (clear); {name} is any key id.
const SYMBOL_IDS = { '.': 'dot', '+': 'add', '-': 'sub', '*': 'mul', '/': 'div', '^': 'pow',
                     '=': 'eq', '%': 'pct', '(': 'lp', ')': 'rp', '!': 'fact', '~': 'neg',
                     '<': 'back', 'C': 'clear' };

function ids(script) {
    const out = [];
    for (let i = 0; i < script.length; i++) {
        const ch = script[i];
        if (ch === ' ') continue;
        if (ch === '{') {
            const end = script.indexOf('}', i);
            out.push(script.slice(i + 1, end));
            i = end;
        } else {
            out.push(SYMBOL_IDS[ch] || ch);
        }
    }
    return out;
}

function run(script, state) {
    let s = state || Model.create();
    for (const id of ids(script))
        s = Model.press(s, id);
    return s;
}

const main = (script, state) => Model.view(run(script, state)).main;
const errorOf = (script, state) => Model.view(run(script, state)).error;
const rad = () => Object.assign(Model.create(), { angle: 'rad' });

function evalTokens(tokens, angle) {
    const r = Engine.evaluate(tokens, angle);
    return r.ok ? r.value : r.error;
}
const num = (s) => ({ t: 'num', s: String(s) });
const bin = (op) => ({ t: 'bin', op });
const tok = (t, extra) => Object.assign({ t }, extra);

test('precedence and associativity', () => {
    assert.strictEqual(main('2+3*4='), '14');
    assert.strictEqual(main('2*3+4='), '10');
    assert.strictEqual(main('2-3-4='), '\u22125');
    assert.strictEqual(main('8/2/2='), '2');
    assert.strictEqual(main('2^3^2='), '512');
    assert.strictEqual(main('-2^2='), '\u22124');
    assert.strictEqual(main('2^-1='), '0.5');
    assert.strictEqual(main('2*3^2='), '18');
});

test('parentheses, unary minus and implicit multiplication', () => {
    assert.strictEqual(main('(1+2)*(3+4)='), '21');
    assert.strictEqual(main('(-2)^2='), '4');
    assert.strictEqual(main('2(3+4)='), '14');
    // while a parenthesis is open the big line keeps showing the number being typed
    assert.strictEqual(main('(1+2'), '2');
    assert.strictEqual(main('(1+2)'), '3');
    assert.strictEqual(main('(1+2='), '3');
    assert.strictEqual(main('-5+3='), '\u22122');
    assert.strictEqual(main('5*-3='), '\u221215');
    assert.strictEqual(main('5+-3='), '2');
    assert.strictEqual(main('2*{pi}='), '6.28318530718');
    assert.strictEqual(evalTokens([num(2), tok('const', { name: 'pi', v: Math.PI })], 'deg'), 2 * Math.PI);
    assert.strictEqual(evalTokens([num(1), bin('/'), num(2), tok('const', { name: 'pi', v: Math.PI })], 'deg'), Math.PI / 2 * 1 / 1);
    assert.strictEqual(evalTokens([tok('lp'), num(1), tok('rp'), tok('lp'), num(2), tok('rp')], 'deg'), 2);
});

test('percent for tips, pocket calculator style', () => {
    // 18% tip on an 85.50 bill
    assert.strictEqual(main('85.5*18%'), '15.39');
    assert.strictEqual(main('85.5*18%='), '15.39');
    assert.strictEqual(main('85.5+18%'), '100.89');
    assert.strictEqual(main('85.5+18%='), '100.89');
    assert.strictEqual(main('200-10%='), '180');
    assert.strictEqual(main('200+10%+5%='), '231');
    assert.strictEqual(main('50%='), '0.5');
    assert.strictEqual(main('200/10%='), '2000');
    assert.strictEqual(main('100+20-10%='), '108');
    assert.strictEqual(main('(100+18%)*2='), '236');
    assert.strictEqual(main('100+10%*2='), '100.2');
    // split a total with tip between 3 people
    assert.strictEqual(main('(85.5+18%)/3='), '33.63');
    assert.strictEqual(evalTokens([num(100), bin('+'), tok('neg'), num(10), tok('post', { op: '%' })], 'deg'), 90);
});

test('percent preview updates the big line before equals', () => {
    const v = Model.view(run('85.5+18%'));
    assert.strictEqual(v.main, '100.89');
    assert.strictEqual(v.expr, '85.5+18%');
    const eq = Model.view(run('85.5+18%='));
    assert.strictEqual(eq.expr, '85.5+18% =');
});

test('degrees and radians', () => {
    assert.strictEqual(main('{sin}30='), '0.5');
    assert.strictEqual(main('{sin}180='), '0');
    assert.strictEqual(main('{cos}90='), '0');
    assert.strictEqual(main('{cos}60='), '0.5');
    assert.strictEqual(main('{tan}45='), '1');
    assert.strictEqual(main('{sin}-30='), '\u22120.5');
    assert.strictEqual(main('{sin}390='), '0.5');
    assert.strictEqual(main('{asin}0.5='), '30');
    assert.strictEqual(main('{acos}0.5='), '60');
    assert.strictEqual(main('{atan}1='), '45');
    assert.strictEqual(errorOf('{tan}90='), 'domain');
    assert.strictEqual(errorOf('{tan}270='), 'domain');
    assert.strictEqual(errorOf('{asin}2='), 'domain');

    assert.strictEqual(main('{sin}{pi}=', rad()), '0');
    assert.strictEqual(main('{sin}{pi}/2=', rad()), '1');
    assert.strictEqual(main('{cos}{pi}=', rad()), '\u22121');
    assert.strictEqual(main('{tan}{pi}/4=', rad()), '1');
    assert.strictEqual(errorOf('{tan}{pi}/2=', rad()), 'domain');
    assert.strictEqual(main('{atan}1=', rad()), '0.785398163397');
    assert.strictEqual(main('{sin}1=', rad()), '0.841470984808');
});

test('functions and postfix operators', () => {
    assert.strictEqual(main('{ln}{e}='), '1');
    assert.strictEqual(main('{log}1000='), '3');
    assert.strictEqual(main('{log}0.001='), '\u22123');
    assert.strictEqual(main('{exp}1='), '2.71828182846');
    assert.strictEqual(main('{tenpow}3='), '1000');
    assert.strictEqual(main('{sqrt}16='), '4');
    assert.strictEqual(main('{sqrt}2='), '1.41421356237');
    assert.strictEqual(main('{cbrt}27='), '3');
    assert.strictEqual(main('{cbrt}-27='), '\u22123');
    assert.strictEqual(main('5!='), '120');
    assert.strictEqual(main('0!='), '1');
    assert.strictEqual(main('170!='), '7.257415615e306');
    assert.strictEqual(main('3{sq}='), '9');
    assert.strictEqual(main('3{cube}='), '27');
    assert.strictEqual(main('4{inv}='), '0.25');
    assert.strictEqual(main('-3{sq}='), '\u22129');
    assert.strictEqual(main('(1+2){sq}='), '9');
    assert.strictEqual(main('2*{sqrt}9)+1='), '7');
    assert.strictEqual(main('2*{sqrt}9+1='), '6.32455532034');
});

test('error states carry a code and are recoverable', () => {
    assert.strictEqual(errorOf('5/0='), 'div0');
    assert.strictEqual(errorOf('0/0='), 'div0');
    assert.strictEqual(errorOf('0{inv}='), 'div0');
    assert.strictEqual(errorOf('{ln}0='), 'domain');
    assert.strictEqual(errorOf('{log}-1='), 'domain');
    assert.strictEqual(errorOf('{sqrt}-4='), 'domain');
    assert.strictEqual(errorOf('171!='), 'overflow');
    assert.strictEqual(errorOf('2.5!='), 'domain');
    assert.strictEqual(errorOf('9^999='), 'overflow');
    assert.strictEqual(errorOf('(-8)^0.5='), 'domain');
    assert.strictEqual(evalTokens([tok('lp'), tok('rp')], 'deg'), 'syntax');
    assert.strictEqual(evalTokens([num(1), bin('+')], 'deg'), 'syntax');
    assert.strictEqual(evalTokens([], 'deg'), 'syntax');

    const err = run('5/0=');
    assert.strictEqual(Model.view(err).main, 'Error');
    // next key edits the retained expression and clears the error
    assert.strictEqual(main('8=', err), '0.625');
    assert.strictEqual(Model.view(Model.press(err, 'clear')).main, '0');
    assert.strictEqual(Model.view(Model.press(err, 'back')).expr, '5\u00f7');
    assert.strictEqual(Model.view(Model.press(err, '3')).error, null);
});

test('number formatting', () => {
    assert.strictEqual(main('0.1+0.2='), '0.3');
    assert.strictEqual(main('1/3='), '0.333333333333');
    assert.strictEqual(main('2/3='), '0.666666666667');
    assert.strictEqual(main('0.3-0.1='), '0.2');
    assert.strictEqual(main('1.1*1.1='), '1.21');
    assert.strictEqual(main('123456789012*10='), '1.23456789e12');
    assert.strictEqual(main('999999999999='), '999999999999');
    assert.strictEqual(main('1/10000000000='), '1e\u221210');
    assert.strictEqual(main('0.000001='), '0.000001');
    assert.strictEqual(main('1/1000000000='), '0.000000001');
    assert.strictEqual(main('100000*100000='), '10000000000');
    assert.strictEqual(Engine.formatNumber(-0.5), '-0.5');
    assert.strictEqual(Engine.formatNumber(1e21), '1e21');
    assert.strictEqual(Engine.formatNumber(-1.5e-12), '-1.5e-12');
    assert.strictEqual(Engine.formatNumber(0), '0');
    assert.strictEqual(Engine.formatNumber(100), '100');
    assert.strictEqual(Engine.formatNumber(Math.PI), '3.14159265359');
});

test('number entry', () => {
    assert.strictEqual(main('007'), '7');
    assert.strictEqual(main('.5'), '0.5');
    assert.strictEqual(main('1.2.3'), '1.23');
    assert.strictEqual(main('1234567890123'), '123456789012');
    assert.strictEqual(main('123<'), '12');
    assert.strictEqual(main('1<'), '0');
    assert.strictEqual(main('1.<'), '1');
    assert.strictEqual(main('2+3<'), '2');
    assert.strictEqual(Model.view(run('2+3<')).expr, '2+');
    assert.strictEqual(main('9C'), '0');
    assert.strictEqual(main('2+3=7'), '7');
    assert.strictEqual(Model.view(run('2+3=7')).expr, '7');
});

test('operator replacement and continuing from the previous result', () => {
    assert.strictEqual(main('5+*3='), '15');
    assert.strictEqual(main('5*+3='), '8');
    assert.strictEqual(main('5+'), '5');
    assert.strictEqual(main('5+='), '5');
    assert.strictEqual(main('2+3=*2='), '10');
    assert.strictEqual(Model.view(run('2+3=*2')).expr, 'ANS\u00d72');
    assert.strictEqual(main('2+3=%'), '0.05');
    assert.strictEqual(main('2+3={ans}*2='), '10');
    assert.strictEqual(main('2+3=-1='), '4');
    assert.strictEqual(main('C+5='), '5');
    assert.strictEqual(main('3{pi}='), '9.42477796077');
    assert.strictEqual(main('(2)(3)='), '6');
    assert.strictEqual(Model.view(run('3{sin}')).expr, '3\u00d7sin(');
});

test('C keeps ANS, AC (hold on backspace) resets it', () => {
    const s = run('2+3=');
    assert.strictEqual(main('{ans}=', Model.press(s, 'clear')), '5');
    const ac = Model.press(s, 'allclear');
    assert.strictEqual(Model.view(ac).main, '0');
    assert.strictEqual(main('{ans}=', ac), '0');
});

test('sign toggle', () => {
    assert.strictEqual(main('5~'), '\u22125');
    assert.strictEqual(main('5~~'), '5');
    assert.strictEqual(main('~5'), '\u22125');
    assert.strictEqual(main('2*3~'), '\u22123');
    assert.strictEqual(main('2*3~='), '\u22126');
    assert.strictEqual(main('2^3~='), '\u22128');
    assert.strictEqual(main('2^3~~='), '8');
    assert.strictEqual(main('(1+2)~='), '\u22123');
    assert.strictEqual(main('2+3=~'), '\u22125');
    assert.strictEqual(main('2+3=~='), '\u22125');
    assert.strictEqual(main('5*~'), '5');
    assert.strictEqual(main('5*~3='), '\u221215');
});

test('layers and angle mode', () => {
    let s = Model.create();
    assert.strictEqual(s.layer, 1);
    s = Model.press(s, 'fn');
    assert.strictEqual(s.layer, 2);
    const kept = Model.press(s, 'deg');
    assert.strictEqual(kept.layer, 2);
    assert.strictEqual(kept.angle, 'rad');
    assert.strictEqual(Model.press(kept, 'deg').angle, 'deg');
    assert.strictEqual(Model.press(s, 'layer1').layer, 1);
    // any input key drops back to layer 1, even one that is ignored
    assert.strictEqual(Model.press(s, 'sin').layer, 1);
    assert.strictEqual(Model.press(s, 'rp').layer, 1);
    assert.strictEqual(Model.press(s, 'eq').layer, 1);
    // layer/mode keys do not touch the expression
    const typed = run('12+');
    const after = Model.press(Model.press(typed, 'fn'), 'deg');
    assert.deepStrictEqual(JSON.parse(JSON.stringify(after.tokens)), JSON.parse(JSON.stringify(typed.tokens)));
});

test('press never mutates its input state', () => {
    const a = run('12+3');
    const before = JSON.stringify(a);
    Model.press(a, '4');
    Model.press(a, 'back');
    Model.press(a, 'neg');
    Model.press(a, 'eq');
    assert.strictEqual(JSON.stringify(a), before);
});

test('long expressions stay bounded', () => {
    let s = Model.create();
    for (let i = 0; i < 200; i++)
        s = Model.press(s, i % 2 ? 'add' : '1');
    assert.ok(s.tokens.length <= Model.MAX_TOKENS);
    for (let i = 0; i < 100; i++)
        s = Model.press(s, 'lp');
    assert.ok(Model.view(s).main.length > 0);
});

test('layout maps are consistent with the model', () => {
    const modelKeys = new Set(['dot', 'add', 'sub', 'mul', 'div', 'pow', 'eq', 'clear', 'allclear', 'back', 'neg',
        'lp', 'rp', 'pct', 'fact', 'sq', 'cube', 'inv', 'pi', 'e', 'ans', 'sin', 'cos', 'tan', 'asin',
        'acos', 'atan', 'ln', 'log', 'exp', 'tenpow', 'sqrt', 'cbrt', 'fn', 'layer1', 'deg',
        '0', '1', '2', '3', '4', '5', '6', '7', '8', '9']);
    for (const shape of ['rect', 'round']) {
        for (const layer of [1, 2]) {
            const cells = Layout.cellsFor(shape, layer, 'deg');
            assert.strictEqual(cells.length, Layout.COLUMNS * Layout.ROWS);
            const seen = new Set();
            for (const cell of cells) {
                if (!cell) continue;
                assert.ok(modelKeys.has(cell.id), `${shape}/${layer}: unknown key ${cell.id}`);
                assert.ok(!seen.has(cell.id), `${shape}/${layer}: duplicate key ${cell.id}`);
                seen.add(cell.id);
                assert.ok(cell.label.length > 0);
                if (cell.hold) {
                    assert.ok(modelKeys.has(cell.hold), `${shape}/${layer}: unknown hold ${cell.hold}`);
                    assert.ok(cell.holdLabel.length > 0, `${cell.id} has a hold without a hint`);
                }
            }
        }
        // layer 1 -> fn and layer 2 -> 123 share a cell so the toggle stays under the thumb
        const fnIndex = Layout.cellsFor(shape, 1, 'deg').findIndex((c) => c && c.id === 'fn');
        const backIndex = Layout.cellsFor(shape, 2, 'deg').findIndex((c) => c && c.id === 'layer1');
        assert.ok(fnIndex >= 0);
        assert.strictEqual(fnIndex, backIndex);
    }
    const l1 = Layout.cellsFor('rect', 1, 'deg');
    const div = l1.find((c) => c && c.id === 'div');
    assert.strictEqual(div.hold, 'pct');
    assert.strictEqual(l1.map((c) => c && c.label).slice(0, 5).join(' '), '\u00f7 7 8 9 \u2212');
    // round panels leave the bottom corner cells empty
    for (const layer of [1, 2]) {
        const cells = Layout.cellsFor('round', layer, 'deg');
        assert.strictEqual(cells[15], null);
        assert.strictEqual(cells[19], null);
    }
    assert.strictEqual(Layout.cellsFor('rect', 2, 'rad').find((c) => c && c.id === 'deg').label, 'RAD');
    // every hold alternate yields a working expression change
    for (const cell of Layout.cellsFor('rect', 2, 'deg')) {
        if (!cell || !cell.hold) continue;
        const typed = Model.press(Model.create(), '2');
        const s = Model.press(typed, cell.hold);
        assert.notStrictEqual(JSON.stringify(s.tokens), JSON.stringify(typed.tokens), `hold ${cell.hold} had no effect`);
    }
});
