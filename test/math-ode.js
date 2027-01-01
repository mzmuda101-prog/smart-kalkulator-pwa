// @ts-check
// Testy równań różniczkowych zwyczajnych (Etap C4d — js/math-ode.js).
// Oczekiwane wyniki policzone niezależnie w SymPy 1.14 (dsolve z ics, checkodesol) — nie samą apką.
// Uruchom: node test/math-ode.js
'use strict';
const path = require('path');
const root = path.join(__dirname, '..');
const S = require(path.join(root, 'js', 'math-steps.js'));
require(path.join(root, 'js', 'math-calculus.js'));
require(path.join(root, 'js', 'math-limits.js'));
require(path.join(root, 'js', 'math-complex.js'));
require(path.join(root, 'js', 'math-matrix.js'));
require(path.join(root, 'js', 'math-series.js'));
const ODE = require(path.join(root, 'js', 'math-ode.js'));

let pass = 0, fail = 0;
/** @param {string} name @param {boolean} cond @param {unknown} [got] */
function ok(name, cond, got) {
    if (cond) { pass++; return; }
    fail++;
    console.log('  ✗', name, got === undefined ? '' : '→ ' + JSON.stringify(got));
}
/** @param {string} q @returns {any} */
const run = (q) => S.run(q);
/** @param {any} r @returns {string[]} */
const rules = (r) => (r && r.explain ? r.explain.steps : []).map((/** @type {any} */ s) => s.formula && s.formula.id).filter(Boolean);
const NOPE = 'Jeszcze tego nie rozwiążę';

// ── 1. [zadanie, wynik (SymPy dsolve: ten sam wzór, inna kolejność składników), reguła w krokach] ──
/** @type {Array<[string, string, string]>} */
const CASES = [
    // rozdzielone zmienne
    ["y' = 2y", 'y = C · e^(2x)', 'rr-rozdzielone'],
    ["y' = x*y", 'y = C · e^(x²/2)', 'rr-rozdzielone'],
    ["y' = y^2", 'y = −1/(x + C)', 'rr-rozdzielone'],
    ["y' = 1 + y^2", 'y = tg(x + C)', 'rr-rozdzielone'],
    ["y' = 2x", 'y = x² + C', 'rr-rozdzielone'],
    ["y' = -3y, y(0) = 2", 'y = 2 · e^(−3x)', 'rr-warunki-poczatkowe'], // SymPy: 2*exp(-3*x)
    ["y' = x*y, y(0) = 1", 'y = e^(x²/2)', 'rr-warunki-poczatkowe'], // SymPy: exp(x**2/2)
    // liniowe 1. rzędu
    ["y' + y = x", 'y = x + C · e^(−x) − 1', 'rr-czynnik-calkujacy'],
    ["y' + y = x, y(0) = 1", 'y = x + 2 · e^(−x) − 1', 'rr-warunki-poczatkowe'], // SymPy: x - 1 + 2*exp(-x)
    ["y' + y/x = x^2", 'y = x³/4 + C/x', 'rr-czynnik-calkujacy'],
    ["y' + 2y = 4", 'y = C · e^(−2x) + 2', 'rr-czynnik-calkujacy'],
    ["y' + 2x*y = x", 'y = C · e^(−x²) + 1/2', 'rr-czynnik-calkujacy'],
    // 2. rzędu, jednorodne
    ["y'' + 3y' + 2y = 0", 'y = C₁ · e^(−2x) + C₂ · e^(−x)', 'rr-charakterystyczne'],
    ["y'' - 4y' + 4y = 0", 'y = e^(2x) · (C₁ + C₂x)', 'rr-pierwiastek-podwojny'],
    ["y'' + 2y' + 5y = 0", 'y = e^(−x) · (C₁ · cos(2x) + C₂ · sin(2x))', 'rr-pierwiastki-zespolone'],
    ["y'' + 4y = 0", 'y = C₁ · cos(2x) + C₂ · sin(2x)', 'rr-pierwiastki-zespolone'],
    ["y'' - 2y = 0", 'y = C₁ · e^(−√2x) + C₂ · e^(√2x)', 'rr-charakterystyczne'], // pierwiastki ±√2 w najprostszej postaci
    ["2y'' + y' - y = 0", 'y = C₁ · e^(−x) + C₂ · e^(x/2)', 'rr-charakterystyczne'],
    ["y'' + 3y' + 2y = 0, y(0) = 1, y'(0) = 0", 'y = 2 · e^(−x) − e^(−2x)', 'rr-warunki-poczatkowe'], // SymPy: (2 - exp(-x))*exp(-x)
    // 2. rzędu, niejednorodne (metoda przewidywań, także rezonans)
    ["y'' - 3y' + 2y = e^x", 'y = C₁ · e^x + C₂ · e^(2x) − x · e^x', 'rr-przewidywanie'], // SymPy: (C1 + C2 e^x − x)e^x
    ["y'' + y = sin(x)", 'y = C₁ · cos(x) + C₂ · sin(x) − x · cos(x)/2', 'rr-przewidywanie'],
    ["y'' + y = x^2", 'y = C₁ · cos(x) + C₂ · sin(x) + x² − 2', 'rr-przewidywanie'],
    ["y'' - y = x*e^x", 'y = C₁ · e^(−x) + C₂ · e^x + x² · e^x/4 − x · e^x/4', 'rr-przewidywanie'],
    ["y'' + 4y = cos(2x)", 'y = C₁ · cos(2x) + C₂ · sin(2x) + x · sin(2x)/4', 'rr-przewidywanie'],
    ["y'' - 2y' + y = e^x", 'y = e^x · (C₁ + C₂x) + x² · e^x/2', 'rr-przewidywanie'],
    ["y'' + 4y = 8, y(0) = 0, y'(0) = 2", 'y = sin(2x) − 2 · cos(2x) + 2', 'rr-warunki-poczatkowe'], // SymPy: sin(2x) − 2cos(2x) + 2
    ["y'' + 2y' + 2y = e^(-x)*sin(x)", 'y = e^(−x) · (C₁ · cos(x) + C₂ · sin(x)) − x · e^(−x) · cos(x)/2', 'rr-przewidywanie'],
];
for (const [q, want, rule] of CASES) {
    const r = run(q);
    ok(q + ' → ' + want, !!r && r.text === want, r && r.text);
    ok(q + ': reguła ' + rule, rules(r).includes(rule), rules(r));
    ok(q + ': krok sprawdzenia', rules(r).includes('rr-sprawdzenie') || /uwikłanej/.test(JSON.stringify(r && r.explain.steps)), rules(r));
}

// ── 2. Zapis: y′ (znak prim), y(x), „rozwiąż”, warunki po „;” ──
ok("y′ = 2y (prim)", (run('y′ = 2y') || {}).text === 'y = C · e^(2x)', run('y′ = 2y'));
ok("y'(x) = 2y(x)", (run("y'(x) = 2y(x)") || {}).text === 'y = C · e^(2x)', run("y'(x) = 2y(x)"));
ok("rozwiąż y'' + 4y = 0", (run("rozwiąż y'' + 4y = 0") || {}).text === 'y = C₁ · cos(2x) + C₂ · sin(2x)');
ok("y″ + 4y = 0 (bis)", (run('y″ + 4y = 0') || {}).text === 'y = C₁ · cos(2x) + C₂ · sin(2x)');
ok("warunki po średniku", (run("y' + y = x; y(0) = 1") || {}).text === 'y = x + 2 · e^(−x) − 1');

// ── 3. Poza zakresem: uczciwe „nie rozwiążę”, nigdy zły wynik ──
for (const q of ["y''' = 0", "y' = sin(x*y)", "y'' + x*y = 0", "y'' + y'^2 = 0", "y'' + y = 0, y(0) = 1"]) {
    const r = run(q);
    ok(q + ' → nie rozwiążę', !!r && r.text === NOPE, r && r.text);
}

// ── 4. Apostrof gdzie indziej działa jak dawniej ──
// recenzja PR #5: tekst z y′, który nie jest równaniem na y(x), idzie dalej do parsera (detect → null, run → nie z kroków)
for (const q of ["my' = 2", "city' = 3", "d/dx y^2 = 2yy'", "y' = x + z", "Y' = 2"]) {
    ok('detect: ' + q + ' → null', ODE.detect(q) === null, ODE.detect(q));
    const r = run(q);
    ok(q + ': nie z modułu równań różniczkowych', !(r && r.explain && r.explain.title === 'Równanie różniczkowe') && !(r && r.text === NOPE), r && r.text);
}
ok('detect: y = 2x to nie ODE', ODE.detect('y = 2x') === null);
ok("detect: f'(x) = 2x to nie ODE", ODE.detect("f'(x) = 2x") === null);
ok("(x^2)′ dalej pochodna", (run("(x^2)'") || {}).text === 'f′(x) = 2x', run("(x^2)'"));
ok('pochodna x^2 dalej pochodna', (run('pochodna x^2') || {}).text === 'f′(x) = 2x');

// ── 4b. Recenzja PR #5: duża pulsacja (pochodne symbolicznie, nie różnicami z h = 1e-2) i e^(ln|x|) = x ──
/** @type {Array<[string, string]>} SymPy dsolve */
const BIG = [
    ["y'' + 100y = 0", 'y = C₁ · cos(10x) + C₂ · sin(10x)'],
    ["y'' - 100y = 0", 'y = C₁ · e^(−10x) + C₂ · e^(10x)'],
    ["y'' - 100y = 0, y(0) = 1, y'(0) = -10", 'y = e^(−10x)'], // SymPy: exp(-10*x)
    ["y'' + 100y = 0, y(0) = 1, y'(0) = 0", 'y = cos(10x)'],
    ["y' = y/x", 'y = C · x'],
    ["y' = y/x, y(-1) = 2", 'y = −2x'], // SymPy: -2*x
];
for (const [q, want] of BIG) {
    const r = run(q);
    ok(q + ' → ' + want, !!r && r.text === want, r && r.text);
    ok(q + ': bez ln w wyniku', !!r && !/ln/.test(r.text), r && r.text);
}

// ── 4c. Recenzja PR #5: y(liczba) rysowane jako funkcja tylko jako cały warunek, 2y(3) to iloczyn ──
{
    const { stepToLatex } = require(path.join(root, 'js', 'expr-to-latex.js'));
    const t = (/** @type {string} */ s) => stepToLatex(s, 'f').join('');
    ok('y(0) = 1 → y\\left(0\\right)', t('y(0) = 1').startsWith('y\\left(0\\right)'), t('y(0) = 1'));
    ok("y′(0) = 0 → y′(0)", t('y′(0) = 0').startsWith('y^{\\prime}\\left(0\\right)'), t('y′(0) = 0'));
    ok('2y(3) = 6 to iloczyn', !/y\\left\(3\\right\)/.test(t('2y(3) = 6')), t('2y(3) = 6'));
    ok('x + y(3) to iloczyn', !/y\\left\(3\\right\)/.test(t('x + y(3)')), t('x + y(3)'));
}

// ── 5. Dane dla bramki SymPy ──
{
    const r = run("y'' + 3y' + 2y = 0, y(0) = 1, y'(0) = 0");
    const o = r.explain.ode;
    ok('explain.ode: równanie ze znacznikami p, q', o.eq === '(q) + 3(p) + 2y = 0', o.eq);
    ok('explain.ode: warunki', JSON.stringify(o.conds) === '[{"k":0,"at":"0","val":"1"},{"k":1,"at":"0","val":"0"}]', o.conds);
}

// ── 6. Audyt 2027-01: kroki bez skoków ──
{
    /** @param {string} q @returns {any[]} */
    const steps = (q) => run(q).explain.steps;
    /** @param {string} q @returns {string} */
    const allText = (q) => steps(q).map((/** @type {any} */ s) => s.label + ': ' + (s.math || s.text || '')).join('\n');
    // zapis Leibniza = ten sam wynik co z primem; wyniki niezależnie: SymPy dsolve
    for (const [a, b] of [['dy/dx = 2xy', "y' = 2x*y"], ['dy/dx + y = sin(x)', "y' + y = sin(x)"], ['(dy)/(dx) = x*y, y(0) = 1', "y' = x*y, y(0) = 1"],
        ['d^2y/dx^2 + y = sin(x)', "y'' + y = sin(x)"], ['d²y/dx² = x', "y'' = x"]])
        ok(a + ' = ' + b, !!run(a) && run(a).text === run(b).text, run(a) && run(a).text);
    ok('dy/dt: zmienna t', run('dy/dt = 2y').text === 'y = C · e^(2t)', run('dy/dt = 2y'));
    ok('dy/dx ze zmienną t po prawej: nie zgadujemy', !run('dy/dx = 2t') || run('dy/dx = 2t').text === NOPE, run('dy/dx = 2t'));
    // recenzja PR #53: cyfra przed dy/dx i nawias wokół ułamka (SymPy: x²/4 + C, x² + C)
    for (const [q, want] of [['2dy/dx = x', 'y = x²/4 + C'], ['(dy/dx) = 2x', 'y = x² + C'], ['x*(dy/dx) = y', 'y = C · x'], ['2(d^2y/dx^2) = x', 'y = x³/12 + C₁x + C₂']])
        ok(q, !!run(q) && run(q).text === want, run(q) && run(q).text);
    for (const [q, want] of [['((dy)/(dx)) = 2x', 'y = x² + C'], ['((d²y)/(dx²)) = x', 'y = x³/6 + C₁x + C₂'], ['x(dy)/(dx) = y', 'y = C · x'], ['2((dy)/(dx)) = x', 'y = x²/4 + C']])
        ok(q, !!run(q) && run(q).text === want, run(q) && run(q).text);
    { // pod całką nawias całej sumy zostaje, także gdy jej pierwszy składnik sam zaczyna się od nawiasu
        const { stepToLatex } = require(path.join(root, 'js', 'expr-to-latex.js'));
        const tex = (/** @type {string} */ m) => stepToLatex(m).join('');
        ok('∫ ((x + 1)^(3/2) + 1) dx', /\\int \\left\(\\left\(x\+1\\right\)\^.*\+1\\right\)\\,dx/.test(tex('∫ ((x + 1)^(3/2) + 1) dx')), tex('∫ ((x + 1)^(3/2) + 1) dx'));
        ok('∫ (x + 1) dx: jeden nawias', tex('∫ (x + 1) dx') === '\\int \\left(x+1\\right)\\,dx', tex('∫ (x + 1) dx'));
    }
    ok('bdy/dx: litera przed d to nie pochodna', !(run('bdy/dx = 2')?.explain || {}).ode);
    // siedem stałych w przewidywaniu (A, B, D, F, G, H, K, L): litera i x zawsze jako iloczyn, rysunek bez zapasowego tekstu
    {
        const { stepToLatex } = require(path.join(root, 'js', 'expr-to-latex.js'));
        const q = "y'' + y = e^x + e^(2x) + e^(3x) + e^(4x) + e^(5x) + e^(6x) + sin(x)", t = steps(q).map((/** @type {any} */ s) => s.math);
        ok('siedem stałych: bez „Kx”, „Lx”', !/(^|[^A-Za-z])[A-Z][xt]/.test(t.join('\n')), t);
        ok('siedem stałych: rysunek bez \\text', !t.some((/** @type {string} */ m) => stepToLatex(m).join('').includes('\\text{')), t.map((/** @type {string} */ m) => stepToLatex(m)));
        ok('cos(3 · (−1) rad): „rad” znika i przy nawiasie w środku', !stepToLatex('cos(3 · (−1) rad)').join('').includes('rad'), stepToLatex('cos(3 · (−1) rad)'));
    }
    ok('dwa warunki: „z warunkami”', /z warunkami y\(0\) = 1, y′\(0\) = 2/.test(allText("y'' + y = 0, y(0) = 1, y'(0) = 2")));
    ok('pochodna d/dx to nie równanie', !(run('d/dx x^2')?.explain || {}).ode);
    // warunki widoczne w zadaniu i w pierwszym kroku
    {
        const r = run("y' = x*y, y(0) = 1").explain;
        ok('warunek w zadaniu', r.solution.zadanie.zapis === 'y′ = x · y, y(0) = 1', r.solution.zadanie.zapis);
        ok('warunek w kroku Równanie', /y\(0\) = 1/.test(allText("y' = x*y, y(0) = 1").split('\n').slice(0, 2).join(' ')), allText("y' = x*y, y(0) = 1").split('\n').slice(0, 2).join(' '));
    }
    // przewidywanie: pochodne i podstawienie
    {
        const t = allText("y'' + y = sin(x)");
        ok('przewidywanie: y_s′ i y_s″', /y_s′ = .*\n?.*y_s″ = /s.test(t), t);
        ok('przewidywanie: podstawienie przed układem', t.indexOf('y_s″ + y_s = 2B · cos(x) − 2A · sin(x)') > 0 && t.indexOf('y_s″ + y_s = ') < t.indexOf('2B = 0'), t);
    }
    // y″ = g(x): dwa całkowania, bez równania charakterystycznego (SymPy: C1 + C2*x + x**3/6 itd.)
    for (const [q, w] of [["y'' = x", 'y = x³/6 + C₁x + C₂'], ["y'' = sin(x)", 'y = −sin(x) + C₁x + C₂'], ["y'' = 0", 'y = C₁x + C₂'],
        ["y'' = sin(x), y(0) = 1, y'(0) = 2", 'y = 3x − sin(x) + 1']]) {
        ok(q, run(q).text === w, run(q).text);
        ok(q + ': bez równania charakterystycznego', !rules(run(q)).includes('rr-charakterystyczne') && rules(run(q)).includes('tablica-calek'));
    }
    ok("y' = cos(x): bez dzielenia przez 1", !/Wyznaczam y/.test(allText("y' = cos(x)")) && /Wyznaczam y/.test(allText("2y' = cos(x)") + allText("y' = 2y")), allText("y' = cos(x)"));
}

console.log(fail ? `❌ math-ode: ${fail} błędów, ${pass} ok` : `✅ math-ode: ${pass} ok`);
process.exit(fail ? 1 : 0);
