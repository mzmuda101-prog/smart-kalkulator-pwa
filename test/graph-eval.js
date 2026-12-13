// @ts-check
// [EN] Testy kompilatora wykresów i detekcji nieciągłości/asymptot (js/numeric-eval.js)
'use strict';
const path = require('path');
const root = path.join(__dirname, '..');
require(path.join(root, 'test', '_bootstrap.js'));
/** @type {any} */
const N = global.window.MATM0_NUMERIC;

let pass = 0, fail = 0;
/** @param {string} name @param {boolean} cond @param {unknown} [got] */
function ok(name, cond, got) {
    if (cond) pass++;
    else { fail++; console.log('  ✗', name, got === undefined ? '' : '→ ' + String(got)); }
}

// 1. stripFunctionPrefix: f(x)=, g(x)=, h(x)=, f_1(x)=, y=
ok('prefix f(x)=x^2', N.stripFunctionPrefix('f(x)=x^2') === 'x^2', N.stripFunctionPrefix('f(x)=x^2'));
ok('prefix g(x)=cos(x)', N.stripFunctionPrefix('g(x)=cos(x)') === 'cos(x)', N.stripFunctionPrefix('g(x)=cos(x)'));
ok('prefix h(x) = 2x + 1', N.stripFunctionPrefix('h(x) = 2x + 1') === '2x + 1', N.stripFunctionPrefix('h(x) = 2x + 1'));
ok('prefix f_1(x)=sin(x)', N.stripFunctionPrefix('f_1(x)=sin(x)') === 'sin(x)', N.stripFunctionPrefix('f_1(x)=sin(x)'));
ok('prefix y = 5', N.stripFunctionPrefix('y = 5') === '5', N.stripFunctionPrefix('y = 5'));
ok('compile g(x)=cos(x)', Math.abs(N.compileGraphExpression('g(x)=cos(x)')(0) - 1) < 1e-9);
ok('compile h(x)=2x+1', Math.abs(N.compileGraphExpression('h(x)=2x+1')(3) - 7) < 1e-9);

// 2. graphShouldBreakSegment: asymptoty i skoki przerywają linię, gładkie strome zostają ciągłe
ok('eksport graphShouldBreakSegment', typeof N.graphShouldBreakSegment === 'function');
if (typeof N.graphShouldBreakSegment === 'function') {
    const plotH = 428;
    const toSy = (/** @type {number} */ y, /** @type {number} */ yMin, /** @type {number} */ yMax) =>
        46 + plotH - ((y - yMin) / (yMax - yMin)) * plotH;

    /** @param {string} expr @param {number} x0 @param {number} x1 @param {number} [yMin] @param {number} [yMax] */
    const check = (expr, x0, x1, yMin = -10, yMax = 10) => {
        const fn = N.compileGraphExpression(expr);
        const y0 = fn(x0), y1 = fn(x1);
        return N.graphShouldBreakSegment(fn, x0, y0, x1, y1, toSy(y0, yMin, yMax), toSy(y1, yMin, yMax), plotH);
    };

    // Nieciągłości i asymptoty → MUSI przerwać
    ok('1/x przez 0 przerywa', check('1/x', -0.01, 0.01) === true);
    ok('1/x asymetrycznie przez 0 przerywa', check('1/x', -0.03, 0.005) === true);
    ok('tan(x) przez pi/2 przerywa', check('tan(x)', Math.PI / 2 - 0.01, Math.PI / 2 + 0.01) === true);
    ok('1/(x-2) przez 2 przerywa', check('1/(x-2)', 1.99, 2.01) === true);
    ok('floor(x) przez 1 przerywa', check('floor(x)', 0.99, 1.01) === true);
    ok('ceil(x) przez 1 przerywa', check('ceil(x)', 0.99, 1.01) === true);
    ok('1/x^2 przez 0 przerywa', check('1/x^2', -0.005, 0.005) === true);

    // Gładkie strome krzywe → NIE może przerwać
    ok('x^3 przy x=2 zostaje ciągłe', check('x^3', 1.98, 2.02) === false);
    ok('1000*x przez 0 zostaje ciągłe', check('1000*x', -0.01, 0.01) === false);
    ok('sin(20*x) zostaje ciągłe', check('sin(20*x)', 0.0, 0.02) === false);
    ok('exp(x) przy x=2 zostaje ciągłe', check('exp(x)', 1.98, 2.02) === false);
    ok('abs(x) przy x=0 zostaje ciągłe', check('abs(x)', -0.02, 0.02) === false);
}

console.log((fail ? '❌' : '✅') + ' graph-eval: ' + pass + ' ok' + (fail ? ', ' + fail + ' fail' : ''));
process.exit(fail ? 1 : 0);
