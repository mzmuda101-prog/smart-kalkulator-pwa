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

// ── 8. Walidacja modelu solution-model.js (z regułami i pojęciami) ──
const { FORMULAS } = require(path.join(root, 'js', 'step-formulas.js'));
const { CONCEPTS } = require(path.join(root, 'js', 'concepts.js'));
const { stepToLatex } = require(path.join(root, 'js', 'expr-to-latex.js'));

const SOL_SAMPLES = [
    '(2+3i)+(4-5i)', '(2+3i)-(4-5i)', '(2+3i)*(4-5i)', '1/(1+i)', '(3+2i)/(1-i)',
    '(1+i)^4', '(1+i)^6', '(1-i)^(-3)', 'i^2025', 'e^(i*pi)', '2*e^(i*pi/3)',
    'Re(2+3i)', 'Im(2-3i)', 'sprzężenie 3+4i', '|3+4i|', '|1+i|',
    'arg(1+i)', 'arg(-1-i)', 'arg(3+4i)', 'postać trygonometryczna 1+i', 'postać wykładnicza 1-i',
    'pierwiastki 3 stopnia z -8', 'pierwiastki kwadratowe z 3+4i', 'pierwiastki 4 stopnia z 16',
    'sqrt(-9)', 'sqrt(i)', 'pierwiastki 5 stopnia z 1', 'pierwiastki 6 stopnia z -64',
    'x^2 + 1 = 0 w C', 'x^2 + 2x + 5 = 0 w C', 'x^2 - 4x + 4 = 0 w C', 'x^2 - 5x + 6 = 0 w C',
];
for (const q of SOL_SAMPLES) {
    const r = run(q);
    const sol = r && r.explain && r.explain.solution;
    const errs = sol ? SOL.validateSolution(sol, { rules: FORMULAS, concepts: CONCEPTS }) : ['brak solution'];
    ok('solution-model valid (rules+concepts): ' + q, errs.length === 0, errs);
}

// ── 9. Dwa sposoby dla (1+i)^4 (de Moivre + Algebraicznie) i weryfikacja 5./6. pierwiastków ──
{
    const r4 = run('(1+i)^4');
    ok('(1+i)^4 ma 2 sposoby (Wzór de Moivre’a i Algebraicznie)',
        !!r4 && r4.explain.solution.sposoby.length === 2,
        r4 && r4.explain.solution.sposoby.map((/** @type {any} */ s) => s.nazwa));
    for (const [q, n, zRe, zIm] of [
        ['pierwiastki 5 stopnia z 1', 5, 1, 0],
        ['pierwiastki 6 stopnia z -64', 6, -64, 0],
        ['pierwiastki 2 stopnia z 5+12i', 2, 5, 12],
    ]) {
        const rr = run(/** @type {string} */ (q));
        ok('pierwiastki ogólne ' + q + ': n=' + n + ' i każde w_k^n = z',
            !!rr && Array.isArray(rr._roots) && rr._roots.length === n && rr._roots.every((/** @type {any} */ w) => {
                const p = C._core.cPowInt(w, /** @type {number} */ (n));
                return close(p.reN, /** @type {number} */ (zRe), 1e-6) && close(p.imN, /** @type {number} */ (zIm), 1e-6);
            }), rr && rr.text);
    }
    ok('dzielenie przez 0 → jasny komunikat: 1/(0+0i)', /dzielić przez zero/.test(text('1/(0+0i)') || '') && run('1/(0+0i)').value === null, text('1/(0+0i)'));
}

// ── 9b. Audyt 2027-01: kroki bez skoków, „≈” przy zaokrągleniu, komunikaty zamiast wyjątku ──
{
    /** wszystkie zapisy kroków polecanego sposobu, z „Pokaż, jak” @param {string} q @returns {string} */
    const zapisy = (q) => {
        const r = run(q), sp = r.explain.solution.sposoby.find((/** @type {any} */ s) => s.polecany);
        const walk = (/** @type {any[]} */ els) => els.flatMap((/** @type {any} */ e) => [e.po.zapis, e.dlaczego].concat(e.zmiana && e.zmiana.jak ? walk(e.zmiana.jak) : []));
        return walk(sp.elementy).join('\n').replace(/[⟦⟧]/g, '');
    };
    for (const [q, ...parts] of [
        ['(1+2i)/(3-i)', '(1 + 2i) · (3 + i) = 3 + i + 6i + 2i² = 1 + 7i', '(3 − i) · (3 + i) = 9 − i² = 9 + 1 = 10', '(1 + 7i)/10 = 1/10 + 7/10 · i'],
        ['(1+i)^10', '(√2)^(10) = 32', '10 · π/4 = 5π/2 = 2π + π/2', 'cos(π/2) = 0,  sin(π/2) = 1', 'w I ćwiartce'],
        ['(1+2i)^3', '(√5)^(3) · (cos(3 · arctg(2)) + i · sin(3 · arctg(2)))', '3 · arctg(2) ≈ 3,3214'],
        ['Re(1/(1+i))', 'Re(1/(1 + i))', '(1 − i)/2 = 1/2 − 1/2 · i', 'Re(1/2 − 1/2 · i) = 1/2'],
        ['Im((2+i)^2)', '(2 + i) · (2 + i) = 4 + 2i + 2i + i² = 3 + 4i', 'Im(3 + 4i) = 4'],
        ['1/i + i^3', '1/i = −i', 'i^3 = −i', '(−i) + (−i) = −2i'],
        ['e^i', 'e^(i) = cos(1 rad) + i · sin(1 rad)', 'cos(1 rad) + i · sin(1 rad) ≈ 0,5403 + 0,8415i'],
        ['postać trygonometryczna 3+4i', 'arg(3 + 4i) = arctg(4/3) ≈ 0,9273', '3 + 4i ≈ 5 · (cos(0,9273 rad) + i · sin(0,9273 rad))'],
        ['arg(-3+4i)', 'φ = π − arctg(4/3) ≈ 2,2143', 'w II ćwiartce'],
        ['pierwiastki 3 stopnia z -8', '(1 + √3 · i)³ = −8 ✓', '(−2)³ = −8 ✓', '(1 − √3 · i)³ = −8 ✓'],
        ['rozwiąż w C: z^2 + 2z + 5 = 0', 'z₁ = (−2 − 4i)/2 = −1 − 2i', 'z₂ = (−2 + 4i)/2 = −1 + 2i'],
    ]) {
        const all = zapisy(q);
        for (const p of parts) ok('krok ' + q + ' pokazuje: ' + p, all.includes(p), all);
        ok('krok ' + q + ' bez „na: … ćwiartka”', !/na: /.test(all), all);
        const errs = SOL.validateSolution(run(q).explain.solution, { rules: FORMULAS, concepts: CONCEPTS });
        ok('solution-model valid: ' + q, errs.length === 0, errs);
    }
    for (const q of ['e^i', 'postać trygonometryczna 3+4i', 'arg(3+4i)']) ok('zaokrąglony wynik ma exact=false: ' + q, run(q).exact === false, run(q).exact);
    for (const q of ['e^(i*pi)', '(1+i)^10', 'arg(1+i)']) ok('dokładny wynik bez „≈”: ' + q, run(q).exact !== false);
    ok('pierwiastki zaokrąglone mają „≈”', /^w₀ ≈ 1,0696 \+ 0,2127i/.test(text('pierwiastki 4 stopnia z 1+i') || ''), text('pierwiastki 4 stopnia z 1+i'));
    ok('sin(i): komunikat, nie wyjątek', /jeszcze nie liczę/.test(text('sin(i)') || ''), text('sin(i)'));
    ok('sin(30)+i: stopnie, więc nie liczymy tego jak radianów', /Jeszcze tego nie rozwiążę/.test(text('sin(30)+i') || ''), text('sin(30)+i'));
    ok('sin(π/6)+i = 1/2 + i', text('sin(pi/6)+i') === '1/2 + i', text('sin(pi/6)+i'));
}

// ── 10. Renderowanie kroków zespolonych do LaTeX (stepToLatex) ──
for (const [sample, mustContain] of [
    ['2 + 3i', '2+3i'],
    ['1/2 − 1/2 · i', '\\frac{1}{2}-\\frac{1}{2}\\cdot i'],
    ['√2 · (cos(π/4) + i · sin(π/4))', '\\sqrt{2}\\cdot'],
    ['Re(2 + 3i) = 2', '\\operatorname{Re}'],
    ['conj(3 + 4i) = 3 − 4i', '\\overline{3+4i}'],
    ['arg(1 + i) = π/4', '\\operatorname{arg}'],
    ['cos(1 rad) + i · sin(1 rad)', '\\cos 1+i\\cdot \\sin 1'],
]) {
    const tex = stepToLatex(sample, 'zesp-dzialania').join('');
    ok('stepToLatex(' + sample + ') zawiera ' + mustContain, tex.includes(mustContain) && !tex.includes('\\text{' + sample), tex);
}

// ── 11. Integracja z pełnym silnikiem kalkulatora + testy braku regresji ──
{
    const { api } = require('./_bootstrap');
    ok('evalCalcExpression: (2+3i)*(4-5i) = 23 + 2i', api.evalCalcExpression('(2+3i)*(4-5i)').text === '23 + 2i');
    ok('evalCalcExpression: 1/(1+i) = 1/2 − 1/2 · i', api.evalCalcExpression('1/(1+i)').text === '1/2 − 1/2 · i');
    ok('evalCalcExpression: |3+4i| = 5', api.evalCalcExpression('|3+4i|').text === '5');
    ok('evalCalcExpression: pierwiastki 3 stopnia z -8', api.evalCalcExpression('pierwiastki 3 stopnia z -8').text === 'w₀ = 1 + √3 · i, w₁ = −2, w₂ = 1 − √3 · i');
    ok('evalCalcExpression: x^2 + 2x + 5 = 0 w C', api.evalCalcExpression('x^2 + 2x + 5 = 0 w C').text === 'x₁ = −1 − 2i, x₂ = −1 + 2i');
    // Regresje: chemia, sumy Σ z indeksem i, równania w ℝ, zwykły moduł
    ok('regresja chemia: KI + Cl2 -> KCl + I2', /2KI \+ Cl₂ → 2KCl \+ I₂/.test(api.evalCalcExpression('KI + Cl2 -> KCl + I2').text || ''));
    ok('regresja chemia: Li / Ni / Si / I nie są zespolone',
        ['Li', 'Ni', 'Si', 'I'].every((el) => api.evalCalcExpression(el).text == null));
    ok('regresja sigma z indeksem i: Σ(i=1..5) i^2 = 55', api.evalCalcExpression('Σ(i=1..5) i^2').text === '55');
    ok('regresja równanie w ℝ: rozwiąż x^2 + 1 = 0 → Brak rozwiązań rzeczywistych',
        api.evalCalcExpression('rozwiąż x^2 + 1 = 0').text === 'Brak rozwiązań rzeczywistych');
    ok('regresja zwykły moduł: |2-5|*2 = 6', api.evalCalcExpression('|2-5|*2').value === 6);
    ok('regresja sqrt(9) = 3', api.evalCalcExpression('sqrt(9)').value === 3);
}

// ── Regresje z recenzji PR #53 (wartości z mpmath) ──
/** wszystkie linijki kroków, razem z rozpisaniem „jak” @param {string} q @returns {string} */
const allLines = (q) => JSON.stringify(run(q).explain);
{
    /** @type {Array<[string, string]>} */
    const CASES = [
        ['ln(-1)+i', '4,1416i'], ['(-1)^i', '0,0432'], ['ln(-1)*i', '−3,1416'],
        ['-z^2 + 2z - 5 = 0 w C', '1 − 2i'], ['x^2/4+1=0 w C', '2i']
    ];
    CASES.forEach(([q, want]) => ok(q + ' → ' + want, String(text(q)).includes(want), text(q)));
    // „z₁ = (licznik)/(mianownik)”: znak pierwiastka i nawiasy przy ujemnym albo ułamkowym 2a
    ok('−z² + 2z − 5: mianownik w nawiasie', /\/\(−2\)/.test(allLines('-z^2 + 2z - 5 = 0 w C')), allLines('-z^2 + 2z - 5 = 0 w C'));
    ok('x²/4 + 1: mianownik w nawiasie', /\/\(1\/2\)/.test(allLines('x^2/4+1=0 w C')), allLines('x^2/4+1=0 w C'));
    ['arg(2+2i)', 'arg(3-3i)', 'arg(1+i/2)'].forEach((q) => ok(q + ': mianownik z pierwiastkiem w nawiasie', !/\/\d+√/.test(allLines(q)), allLines(q)));
    ['conj(e^i)', '|1+e^i|', '(1+i)/(cos(pi/5)+i*sin(pi/5))', '(e^i)^2', 'e^i * e^(i*pi/3)'].forEach((q) => ok(q + ': wynik przybliżony', run(q).exact === false, run(q)));
    ['conj(2+3i)', '|3+4i|', '(1+i)/(1-i)', '(1+i)^8', '(2+3i)*(1-i)'].forEach((q) => ok(q + ': wynik dokładny bez „≈”', run(q).exact !== false && !allLines(q).includes('≈'), run(q)));
    ok('(1+i)^8: bez „= 2π = 2π”', !/= 2π = 2π/.test(allLines('(1+i)^8')), allLines('(1+i)^8'));
}

assert(AST && typeof AST.R === 'function', 'MATM0_AST obecny');
console.log(`math-complex: ${pass} ok, ${fail} błędów`);
process.exit(fail ? 1 : 0);
