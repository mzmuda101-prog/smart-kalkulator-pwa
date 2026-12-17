// @ts-check
// Testy jednostkowe i integracyjne modułu liczb zespolonych (Etap C4a — js/math-complex.js).
// Uruchom: node test/math-complex.js
'use strict';
const assert = require('assert');
const path = require('path');
const root = path.join(__dirname, '..');

const AST = require(path.join(root, 'js', 'math-ast.js'));
const SOL = require(path.join(root, 'js', 'solution-model.js'));
const C = require(path.join(root, 'js', 'math-complex.js'));

let pass = 0, fail = 0;
/** @param {string} name @param {boolean} cond @param {unknown} [got] */
function ok(name, cond, got) {
    if (cond) { pass++; return; }
    fail++;
    console.log('  ✗', name, got === undefined ? '' : '→ ' + JSON.stringify(got));
}
/** @param {string} q @returns {any} */
const run = (q) => {
    const d = C.detect(q);
    return d ? C.run(d) : null;
};
/** @param {string} q @returns {string | null} */
const text = (q) => {
    const r = run(q);
    return r ? r.text : null;
};
/** @param {number} a @param {number} b @param {number} [eps] */
const close = (a, b, eps = 1e-9) => isFinite(a) && isFinite(b) && Math.abs(a - b) <= eps * Math.max(1, Math.abs(a), Math.abs(b));

// ── 1. Arytmetyka bazowa i formatowanie ──────────────────────
const ARITH = [
    ['i', 'i'],
    ['-i', '−i'],
    ['0 + 0i', '0'],
    ['2 + 3i', '2 + 3i'],
    ['(2 + 3i) + (4 - 5i)', '6 − 2i'],
    ['(2 + 3i) - (4 - 5i)', '−2 + 8i'],
    ['(2 + 3i) * (4 - 5i)', '23 + 2i'],
    ['(1 + i) * (1 - i)', '2'],
    ['(3 + 4i) * (3 - 4i)', '25'],
    ['1 / i', '−i'],
    ['1 / (1 + i)', '1/2 − 1/2 · i'],
    ['(3 + 2i) / (1 - i)', '1/2 + 5/2 · i'],
    ['(1 + i) / (1 - i)', 'i'],
    ['i^0', '1'],
    ['i^1', 'i'],
    ['i^2', '−1'],
    ['i^3', '−i'],
    ['i^4', '1'],
    ['i^2025', 'i'],
    ['i^2026', '−1'],
    ['i^(-1)', '−i'],
    ['i^(-5)', '−i'],
    ['(1 + i)^2', '2i'],
    ['(1 + i)^4', '−4'],
    ['(1 + i)^6', '−8i'],
    ['(1 - i)^(-3)', '−1/4 + 1/4 · i'],
    ['((1 + i) / (1 - i))^10', '−1'],
    ['(√3 + i)^3', '8i'],
    ['e^(i*pi)', '−1'],
    ['e^(i*pi/2)', 'i'],
    ['2*e^(i*pi/3)', '1 + √3 · i'],
    ['uprość (1+i)^4', '−4'],
    ['kroki (3+2i)/(1-i)', '1/2 + 5/2 · i'],
    ['oblicz (2+3i)*(4-5i)', '23 + 2i'],
];
for (const [q, want] of ARITH) {
    const got = text(q);
    ok('arytmetyka: ' + q + ' = ' + want, got === want, got);
}
ok('rzeczywisty wynik ma value: (1+i)^4 → -4', run('(1+i)^4').value === -4, run('(1+i)^4'));
ok('nierzeczywisty wynik ma value=null: 2+3i', run('2+3i').value === null, run('2+3i'));

// ── 2. Re, Im, sprzężenie, moduł ─────────────────────────────
const OPS = [
    ['Re(2 + 3i)', '2', 2],
    ['Re(5 - 7i)', '5', 5],
    ['Im(2 + 3i)', '3', 3],
    ['Im(2 - 3i)', '−3', -3],
    ['Im(5)', '0', 0],
    ['część rzeczywista 4 - 9i', '4', 4],
    ['część urojona 4 - 9i', '−9', -9],
    ['conj(2 + 3i)', '2 − 3i', null],
    ['sprzężenie 3 + 4i', '3 − 4i', null],
    ['sprzężenie -1 - i', '−1 + i', null],
    ['sprzężenie 5', '5', 5],
    ['|3 + 4i|', '5', 5],
    ['|1 + i|', '√2', Math.SQRT2],
    ['|1 - √3*i|', '2', 2],
    ['moduł 3 + 4i', '5', 5],
    ['moduł 2 + 2i', '2√2', 2 * Math.SQRT2],
    ['abs(5 - 12i)', '13', 13],
];
for (const [q, want, wantVal] of OPS) {
    const r = run(q);
    ok('operacja: ' + q + ' = ' + want, !!r && r.text === want, r && r.text);
    if (wantVal === null) ok('operacja value=null: ' + q, !!r && r.value === null, r && r.value);
    else ok('operacja value≈' + wantVal + ': ' + q, !!r && close(r.value, wantVal), r && r.value);
}

// ── 3. Argument główny we wszystkich 4 ćwiartkach i na osiach ─
const ARGS = [
    ['arg(5)', '0 (0°)', 0],
    ['arg(-5)', 'π (180°)', Math.PI],
    ['arg(2i)', 'π/2 (90°)', Math.PI / 2],
    ['arg(-3i)', '−π/2 (−90°)', -Math.PI / 2],
    ['arg(1 + i)', 'π/4 (45°)', Math.PI / 4],
    ['arg(-1 + i)', '3π/4 (135°)', 3 * Math.PI / 4],
    ['arg(-1 - i)', '−3π/4 (−135°)', -3 * Math.PI / 4],
    ['arg(1 - i)', '−π/4 (−45°)', -Math.PI / 4],
    ['arg(√3 + i)', 'π/6 (30°)', Math.PI / 6],
    ['arg(1 + √3*i)', 'π/3 (60°)', Math.PI / 3],
    ['arg(-1 + √3*i)', '2π/3 (120°)', 2 * Math.PI / 3],
    ['arg(-√3 + i)', '5π/6 (150°)', 5 * Math.PI / 6],
    ['arg(-√3 - i)', '−5π/6 (−150°)', -5 * Math.PI / 6],
    ['arg(-1 - √3*i)', '−2π/3 (−120°)', -2 * Math.PI / 3],
    ['arg(1 - √3*i)', '−π/3 (−60°)', -Math.PI / 3],
    ['arg(√3 - i)', '−π/6 (−30°)', -Math.PI / 6],
    ['argument 1 + i', 'π/4 (45°)', Math.PI / 4],
];
for (const [q, want, rad] of ARGS) {
    const r = run(q);
    ok('argument: ' + q + ' = ' + want, !!r && r.text === want && close(r.value, rad), r && [r.text, r.value]);
}
{
    const r = run('arg(3 + 4i)');
    ok('argument niecharakterystyczny arg(3+4i) ≈ 0,9273 rad', !!r && close(r.value, Math.atan2(4, 3)) && /rad/.test(r.text), r && r.text);
}
ok('arg(0) nieokreślony (null lub nieobsługiwany)', (() => {
    try { const r = run('arg(0)'); return !r || /nieokreślony|nie istnieje|zero/i.test(r.text || ''); } catch { return true; }
})());

// ── 4. Postać trygonometryczna i wykładnicza ─────────────────
const FORMS = [
    ['postać trygonometryczna 1 + i', '√2 · (cos(π/4) + i · sin(π/4))'],
    ['postać trygonometryczna -1 + √3*i', '2 · (cos(2π/3) + i · sin(2π/3))'],
    ['postać trygonometryczna i', 'cos(π/2) + i · sin(π/2)'],
    ['postać wykładnicza 1 + i', '√2 · e^(i · π/4)'],
    ['postać wykładnicza 1 - i', '√2 · e^(−i · π/4)'],
    ['postać wykładnicza -2', '2 · e^(i · π)'],
    ['postać wykładnicza i', 'e^(i · π/2)'],
];
for (const [q, want] of FORMS) {
    const got = text(q);
    ok('postać: ' + q + ' = ' + want, got === want, got);
}

// ── 5. Pierwiastki n-tego stopnia z liczby zespolonej ────────
const ROOTS = [
    ['pierwiastki 3 stopnia z -8', 'w₀ = 1 + √3 · i, w₁ = −2, w₂ = 1 − √3 · i', 3, -8, 0],
    ['pierwiastki kwadratowe z 3+4i', 'w₀ = 2 + i, w₁ = −2 − i', 2, 3, 4],
    ['pierwiastki 4 stopnia z 16', 'w₀ = 2, w₁ = 2i, w₂ = −2, w₃ = −2i', 4, 16, 0],
    ['sqrt(-9)', 'w₀ = 3i, w₁ = −3i', 2, -9, 0],
    ['sqrt(-1)', 'w₀ = i, w₁ = −i', 2, -1, 0],
    ['sqrt(i)', 'w₀ = √2/2 + √2/2 · i, w₁ = −√2/2 − √2/2 · i', 2, 0, 1],
    ['pierwiastki 2 stopnia z -4', 'w₀ = 2i, w₁ = −2i', 2, -4, 0],
    ['pierwiastki 3 stopnia z 1', 'w₀ = 1, w₁ = −1/2 + √3/2 · i, w₂ = −1/2 − √3/2 · i', 3, 1, 0],
];
for (const [q, want, n, zRe, zIm] of ROOTS) {
    const r = run(q);
    ok('pierwiastki: ' + q + ' = ' + want, !!r && r.text === want, r && r.text);
    ok('pierwiastki meta: ' + q + ' ma ' + n + ' pierwiastków i w_k^n = z',
        !!r && Array.isArray(r._roots) && r._roots.length === n && r._roots.every((/** @type {any} */ w) => {
            const p = C._core.cPowInt(w, n);
            return close(p.reN, zRe, 1e-7) && close(p.imN, zIm, 1e-7);
        }), r && r._roots);
}

// ── 6. Równania kwadratowe z Δ < 0 w ℂ ──────────────────────
const QUADS = [
    ['x^2 + 1 = 0 w C', 'x₁ = −i, x₂ = i'],
    ['rozwiąż x^2 + 1 = 0 w C', 'x₁ = −i, x₂ = i'],
    ['x^2 + 2x + 5 = 0 w C', 'x₁ = −1 − 2i, x₂ = −1 + 2i'],
    ['rozwiąż x^2 + 2x + 5 = 0 w ℂ', 'x₁ = −1 − 2i, x₂ = −1 + 2i'],
    ['x^2 - 4x + 13 = 0 w C', 'x₁ = 2 − 3i, x₂ = 2 + 3i'],
    ['x^2 + x + 1 = 0 w C', 'x₁ = −1/2 − √3/2 · i, x₂ = −1/2 + √3/2 · i'],
    ['2x^2 + 2x + 5 = 0 w C', 'x₁ = −1/2 − 3/2 · i, x₂ = −1/2 + 3/2 · i'],
    ['x^2 - 5x + 6 = 0 w C', 'x₁ = 2, x₂ = 3'],
];
for (const [q, want] of QUADS) {
    const got = text(q);
    ok('równanie w ℂ: ' + q + ' = ' + want, got === want, got);
}

// ── 7. Anty-kolizje: C.detect MUST return null ───────────────
const NO_COMPLEX = [
    'Li', 'Ni', 'Si', 'I', 'I2', 'KI + Cl2 -> KCl + I2', 'Fe + O2 -> Fe2O3',
    'Σ(i=1..5) i^2', 'sigma(i=1..10) i', 'lim i→∞ 1/i', 'pochodna i^2',
    'rozwiąż x^2 + 1 = 0', 'x^2 + 1 = 0', 'x^2 + 2x + 5 = 0',
    '|2 - 5| * 2', 'sqrt(9)', 'sqrt(-x)', 'dziedzina sqrt(4-x^2)',
    '20 min', '5 dni', '100 zł + 20 eur', 'dziś + 2 dni', '3 i 4',
    'pole między x^2 i x', 'odległość (1;2) i (4;6)', 'MCMXCIV na arabskie',
    '2 + 3', 'sin(30)', 'x + 1 = 3',
];
for (const q of NO_COMPLEX) {
    const d = C.detect(q);
    ok('brak kolizji (null): ' + q, d === null, d);
}

// ── 8. Walidacja modelu solution-model.js dla każdego typu ───
const SOL_SAMPLES = [
    '(2+3i)*(4-5i)', '1/(1+i)', '(1+i)^6', 'i^2025',
    'Re(2+3i)', 'Im(2-3i)', 'sprzężenie 3+4i', '|3+4i|',
    'arg(1+i)', 'postać trygonometryczna 1+i', 'postać wykładnicza 1-i',
    'pierwiastki 3 stopnia z -8', 'pierwiastki kwadratowe z 3+4i', 'sqrt(-9)', 'sqrt(i)',
    'x^2 + 2x + 5 = 0 w C',
];
for (const q of SOL_SAMPLES) {
    const r = run(q);
    const sol = r && r.explain && r.explain.solution;
    const errs = sol ? SOL.validateSolution(sol) : ['brak solution'];
    ok('solution-model valid: ' + q, errs.length === 0, errs);
}

assert(AST && typeof AST.R === 'function', 'MATM0_AST obecny');
console.log(`math-complex: ${pass} ok, ${fail} błędów`);
process.exit(fail ? 1 : 0);
