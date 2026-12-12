// Loads the QML JavaScript libraries (.pragma library / .import) under node
// by stripping the QML-only directives and supplying imports as globals.
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');

function load(file, imports) {
    const src = fs.readFileSync(path.join(__dirname, '..', 'src', file), 'utf8')
        .split('\n')
        .filter((line) => !/^\s*\.(pragma|import)\b/.test(line))
        .join('\n');
    const sandbox = Object.assign({ Math, Number, parseFloat, parseInt, isNaN, isFinite }, imports || {});
    vm.createContext(sandbox);
    vm.runInContext(src, sandbox, { filename: file });
    return sandbox;
}

const Engine = load('CalcEngine.js');
const Model = load('CalcModel.js', { Engine });
const Layout = load('CalcLayout.js');

module.exports = { Engine, Model, Layout };
