// @ts-check
// Testy szeregów liczbowych i wzoru Taylora (Etap C4c — js/math-series.js).
// Oczekiwane wyniki policzone niezależnie w SymPy 1.14 (Sum(...).is_convergent(), summation, series) — nie samą apką.
// Uruchom: node test/math-series.js
'use strict';
const path = require('path');
const root = path.join(__dirname, '..');
const S = require(path.join(root, 'js', 'math-steps.js'));
require(path.join(root, 'js', 'math-calculus.js'));
require(path.join(root, 'js', 'math-limits.js'));
require(path.join(root, 'js', 'math-complex.js'));
require(path.join(root, 'js', 'math-matrix.js'));
require(path.join(root, 'js', 'math-series.js'));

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

// ── 1. Zbieżność: [zadanie, wynik, reguła, która musi stać w krokach] ──
/** @type {Array<[string, string, string]>} */
const CONV = [
    ['zbieżność szeregu n!/n^n', 'zbieżny', 'kryterium-dalemberta'],
    ['zbieżność szeregu 2^n/n!', 'zbieżny', 'kryterium-dalemberta'],
    ['zbieżność szeregu n^2/2^n', 'zbieżny', 'kryterium-dalemberta'],
    ['zbieżność szeregu 3^n/(n*2^n)', 'rozbieżny', 'kryterium-dalemberta'],
    ['zbieżność szeregu (-2)^n/n!', 'zbieżny bezwzględnie', 'kryterium-dalemberta'],
    ['zbieżność szeregu (n/(2n+1))^n', 'zbieżny', 'kryterium-cauchyego'],
    ['zbieżność szeregu ((2n+1)/(n+3))^n', 'rozbieżny', 'kryterium-cauchyego'],
    ['zbieżność szeregu (1+1/n)^n', 'rozbieżny', 'szereg-warunek-konieczny'],
    ['zbieżność szeregu 1/n^2', 'zbieżny', 'szereg-p'],
    ['czy szereg 1/n^3 jest zbieżny', 'zbieżny', 'szereg-p'],
    ['zbieżność szeregu 1/sqrt(n)', 'rozbieżny', 'szereg-p'],
    ['zbieżność szeregu 1/n', 'rozbieżny', 'szereg-p'],
    ['zbieżność szeregu n/(n+1)', 'rozbieżny', 'szereg-warunek-konieczny'],
    ['zbieżność szeregu (n+1)/(n^3+2)', 'zbieżny', 'kryterium-porownawcze'],
    ['zbieżność szeregu 1/(2n+1)', 'rozbieżny', 'kryterium-porownawcze'],
    ['zbieżność szeregu sqrt(n)/(n^2+1)', 'zbieżny', 'kryterium-porownawcze'],
    ['zbieżność szeregu (-1)^n/n', 'zbieżny warunkowo', 'kryterium-leibniza'],
    ['zbieżność szeregu (-1)^n/n^2', 'zbieżny bezwzględnie', 'szereg-p'],
    ['zbieżność szeregu (-1)^(n+1)/sqrt(n)', 'zbieżny warunkowo', 'kryterium-leibniza'],
    ['zbieżność szeregu (-1)^n*n/(n+1)', 'rozbieżny', 'szereg-warunek-konieczny'],
    ['zbieżność szeregu 1/(n ln n)', 'rozbieżny', 'kryterium-calkowe'],
    ['zbieżność szeregu 1/(n ln(n)^2)', 'zbieżny', 'kryterium-calkowe'],
    ['zbieżność szeregu ln(n)/n', 'rozbieżny', 'kryterium-calkowe'],
    ['zbieżność szeregu ln(n)/n^2', 'zbieżny', 'kryterium-porownawcze'],
    ['zbieżność szeregu 1/ln(n)', 'rozbieżny', 'kryterium-porownawcze'],
    ['zbieżność szeregu Σ(n=1..∞) 1/n^2', 'zbieżny', 'szereg-p'],
    // audyt 2027-01: wykładnik n² (granica pierwiastka e^c) i mały kąt
    ['zbieżność szeregu (n/(n+1))^(n^2)', 'zbieżny', 'kryterium-cauchyego'],
    ['zbieżność szeregu (1-1/n)^(n^2)', 'zbieżny', 'kryterium-cauchyego'],
    ['zbieżność szeregu (1+1/n)^(n^2)', 'rozbieżny', 'kryterium-cauchyego'],
    ['zbieżność szeregu (1+1/n)^(-n^2)', 'zbieżny', 'kryterium-cauchyego'],
    ['zbieżność szeregu sin(1/n)', 'rozbieżny', 'kryterium-porownawcze'],
    ['zbieżność szeregu sin(1/n^2)', 'zbieżny', 'kryterium-porownawcze'],
    ['zbieżność szeregu arctg(3/(n^2+1))', 'zbieżny', 'kryterium-porownawcze'],
    ['zbieżność szeregu (-1)^n*n/(n^2+1)', 'zbieżny warunkowo', 'kryterium-leibniza'],
];
for (const [q, want, rule] of CONV) {
    const r = run(q);
    ok(q + ' → ' + want, !!r && r.text === want, r && r.text);
    ok(q + ': reguła ' + rule, rules(r).includes(rule), rules(r));
    ok(q + ': tytuł', !!r && r.explain && r.explain.title === 'Zbieżność szeregu', r && r.explain && r.explain.title);
}

// ── 2. Dokładne sumy (SymPy summation) i rozbieżne sumy ──
/** @type {Array<[string, string, number | null]>} */
const SUMS = [
    ['sum(n=0..inf, (1/2)^n)', '2', 2],
    ['Σ(n=1..∞) 3/4^n', '1', 1],
    ['Σ(n=0..∞) (-1/3)^n', '3/4', 0.75],
    ['Σ(n=1..∞) 1/(n(n+1))', '1', 1],
    ['Σ(n=1..∞) 1/(n(n+2))', '3/4', 0.75],
    ['suma szeregu 1/(4n^2-1)', '1/2', 0.5],
    ['Σ(n=1..∞) 1/(n^2+5n+6)', '1/3', 1 / 3],
    ['Σ(n=1..∞) 2^n', 'szereg rozbieżny', null],
    ['Σ(n=1..∞) 1/n^2', 'szereg zbieżny, S ≈ 1,64493', null], // mpmath nsum: 1.6449340668
    ['suma szeregu 1/n^3', 'szereg zbieżny, S ≈ 1,20206', null], // 1.2020569032
    ['suma szeregu (-1)^n/n', 'szereg zbieżny, S ≈ −0,693147', null],
    ['suma szeregu sin(1/n^2)', 'szereg zbieżny, S ≈ 1,48352', null],
    ['suma szeregu (n+1)/(n^3+2)', 'szereg zbieżny, S ≈ 1,42471', null],
    ['suma szeregu ln(n)/n^2', 'szereg zbieżny, S ≈ 0,937548', null], // −ζ′(2)
    ['suma szeregu 1/(n ln(n)^2)', 'szereg zbieżny, bez wzoru na sumę', null], // ogon maleje za wolno: nie zgadujemy cyfr
];
for (const [q, want, val] of SUMS) {
    const r = run(q);
    ok(q + ' → ' + want, !!r && r.text === want, r && r.text);
    if (val != null) ok(q + ': wartość liczbowa', !!r && Math.abs(r.value - val) < 1e-12, r && r.value);
    if (val != null) ok(q + ': krok sprawdzenia sumą częściową', !!r && r.explain.steps.some((/** @type {any} */ s) => s.label === 'Sprawdzam sumą częściową'), r && r.explain.steps.map((/** @type {any} */ s) => s.label));
}
// Szereg zbieżny d'Alembertem dostaje przybliżoną sumę (Σ 2^n/n! od 0 = e²)
{
    const r = run('Σ(n=0..∞) 2^n/n!');
    ok('Σ 2^n/n! ≈ e²', !!r && /^szereg zbieżny, S ≈ 7,389/.test(r.text), r && r.text);
}

// ── 3. Sumy skończone działają jak dotąd ──
ok('sum(n=1..10, n^2) = 385', (run('sum(n=1..10, n^2)') || {}).text === '385');
ok('Σ(k=1..5) k^2 = 55', (run('Σ(k=1..5) k^2') || {}).text === '55');
ok('sigma(k=1..n) k', (run('sigma(k=1..n) k') || {}).text === 'n(n + 1)/2');
ok('sum(n=1..4, 2n+1) = 24', (run('sum(n=1..4, 2n+1)') || {}).text === '24');

// ── 4. Granica 1 nigdy nie daje wniosku z d'Alemberta/Cauchy'ego ──
{
    const r = run('zbieżność szeregu (1+1/n)^n');
    const labels = r.explain.steps.map((/** @type {any} */ s) => s.label);
    ok('(1+1/n)^n: jawne „nie rozstrzyga”', labels.includes('Kryterium Cauchy’ego nie rozstrzyga'), labels);
    ok('(1+1/n)^n: wniosek z warunku koniecznego', labels.includes('Sprawdzam warunek konieczny'), labels);
    const r2 = run('zbieżność szeregu e^n*n!/n^n'); // [EN] d'Alembert: g = e · 1/e = 1
    ok('e^n·n!/n^n: d’Alembert przy g = 1 nie daje wniosku', !!r2 && !/^(zbieżny|rozbieżny)/.test(r2.text), r2 && r2.text);
}

// Granica pierwiastka = 1 przy niecałkowitym q (recenzja PR #4): we floatach 49 · (1/49) wychodzi 0,99999…, a 3 · (1/3) równo 1;
// liczona dokładnie, więc zawsze „nie rozstrzyga” i warunek konieczny: (an/(an + 1))ⁿ → e^(−1/a) ≠ 0 (SymPy: rozbieżny)
for (const a of [3, 7, 49, 98, 103, 107]) {
    const r = run('zbieżność szeregu ' + a + '^n*(n/(' + a + 'n+1))^n');
    const labels = r && r.explain ? r.explain.steps.map((/** @type {any} */ s) => s.label) : [];
    ok('q = ' + a + ': g = 1 → rozbieżny', !!r && r.text === 'rozbieżny', r && r.text);
    ok('q = ' + a + ': jawne „nie rozstrzyga”', labels.includes('Kryterium Cauchy’ego nie rozstrzyga'), labels);
}
ok('25ⁿ·(n/(5n+1))^(2n): float 1,0000000000000002, dokładnie g = 1 → rozbieżny', (run('zbieżność szeregu 25^n*(n/(5n+1))^(2n)') || {}).text === 'rozbieżny', (run('zbieżność szeregu 25^n*(n/(5n+1))^(2n)') || {}).text);
ok('4ⁿ·(n/(2n+1))^(2n): g = 1 → rozbieżny', (run('zbieżność szeregu 4^n*(n/(2n+1))^(2n)') || {}).text === 'rozbieżny');
ok('2ⁿ·(n/(2n+1))^(2n): g = 1/2 → zbieżny', (run('zbieżność szeregu 2^n*(n/(2n+1))^(2n)') || {}).text === 'zbieżny');
// sum(…) ponad 100 wyrazów: jak przed C4c (parser), a nie „Jeszcze tego nie rozwiążę”
ok('sum(n=1..200, n) nie zmienia zachowania', run('sum(n=1..200, n)') === null, run('sum(n=1..200, n)'));

// ── 5. Bez sprawdzenia nie pokazujemy: czego nie umiemy, to uczciwe „nie rozwiążę” ──
for (const q of ['zbieżność szeregu sin(n)/n^2', 'zbieżność szeregu (sqrt(n+1)-sqrt(n))', 'zbieżność szeregu n^(n^2)/2^n'])
    ok(q + ': nie zgaduje', (run(q) || {}).text === NOPE, (run(q) || {}).text);

// ── 6. Taylor / Maclaurin (SymPy series) ──
/** @type {Array<[string, string, string]>} */
const TAY = [
    ['szereg Taylora sin(x) do rzędu 5', 'x − x^3/6 + x^5/120', 'Szereg Maclaurina'],
    ['szereg Maclaurina e^x do rzędu 4', '1 + x + x^2/2 + x^3/6 + x^4/24', 'Szereg Maclaurina'],
    ['szereg Maclaurina cos(x) do rzędu 6', '1 − x^2/2 + x^4/24 − x^6/720', 'Szereg Maclaurina'],
    ['szereg Maclaurina ln(1+x) do rzędu 4', 'x − x^2/2 + x^3/3 − x^4/4', 'Szereg Maclaurina'],
    ['szereg Maclaurina 1/(1-x) do rzędu 4', '1 + x + x^2 + x^3 + x^4', 'Szereg Maclaurina'],
    ['szereg Maclaurina sqrt(1+x) do rzędu 3', '1 + x/2 − x^2/8 + x^3/16', 'Szereg Maclaurina'],
    ['szereg Taylora ln(x) w punkcie 1 do rzędu 4', '(x − 1) − (x − 1)^2/2 + (x − 1)^3/3 − (x − 1)^4/4', 'Szereg Taylora'],
    ['szereg Taylora e^x w 1 rzędu 3', 'e + e(x − 1) + e(x − 1)^2/2 + e(x − 1)^3/6', 'Szereg Taylora'],
    ['szereg Taylora sqrt(x) w 4 do rzędu 2', '2 + (x − 4)/4 − (x − 4)^2/64', 'Szereg Taylora'],
    ['szereg Taylora cos(x) w punkcie pi do rzędu 4', '−1 + (x − π)^2/2 − (x − π)^4/24', 'Szereg Taylora'],
    ['szereg Taylora sin(x^2)', 'x^2 − x^6/6', 'Szereg Maclaurina'],
    ['szereg Taylora cos(x^2)', '1 − x^4/2', 'Szereg Maclaurina'],
    ['szereg Maclaurina e^(-x^2) do rzędu 6', '1 − x^2 + x^4/2 − x^6/6', 'Szereg Maclaurina'],
    ['szereg Maclaurina 1/(1+x^2)', '1 − x^2 + x^4', 'Szereg Maclaurina'],
    ['szereg Maclaurina arctan(x)', 'x − x^3/3 + x^5/5', 'Szereg Maclaurina'],
    ['szereg Maclaurina arctg(x) do rzędu 9', 'x − x^3/3 + x^5/5 − x^7/7 + x^9/9', 'Szereg Maclaurina'],
    ['szereg Maclaurina arctg(x^2)', 'x^2 − x^6/3', 'Szereg Maclaurina'],
    ['rozwiń sin(x) w szereg Taylora', 'x − x^3/6 + x^5/120', 'Szereg Maclaurina'],
    ['rozwiń w szereg Maclaurina funkcję e^x do rzędu 2', '1 + x + x^2/2', 'Szereg Maclaurina'],
    ['rozwiń ln(x) w szereg Taylora w punkcie 1 do rzędu 2', '(x − 1) − (x − 1)^2/2', 'Szereg Taylora'],
    ['szereg Taylora sin(x) w punkcie 1 do rzędu 3', '0,841471 + 0,540302(x − 1) − 0,420735(x − 1)^2 − 0,0900504(x − 1)^3', 'Szereg Taylora'],
];
for (const [q, want, title] of TAY) {
    const r = run(q);
    ok(q + ' → ' + want, !!r && r.text === want, r && r.text);
    ok(q + ': ' + title, !!r && r.explain && r.explain.title === title, r && r.explain && r.explain.title);
    ok(q + ': reguła szereg-taylora', rules(r).includes('szereg-taylora'), rules(r));
}
ok('Taylor domyślnie rzędu 5', (run('szereg Maclaurina sin(x)') || {}).text === 'x − x^3/6 + x^5/120', (run('szereg Maclaurina sin(x)') || {}).text);
for (const q of ['szereg Maclaurina ln(x) do rzędu 3', 'szereg Taylora ln(x) w punkcie x=0', 'szereg Taylora 1/x w x=0']) {
    const r = run(q);
    ok(q + ': mówi, że punkt jest zły', r.text === 'Funkcja nie istnieje w x = 0, wybierz inny punkt' && r.error === r.text && r.value === null, r.text);
}
ok('√x w zerze: brak pochodnej', /^Brak pochodnej/.test(run('szereg Taylora sqrt(x) w x=0').text));

// ── 7. Każdy krok ma dymek albo jest stwierdzeniem; model rozwiązania jest poprawny ──
const SOL = require(path.join(root, 'js', 'solution-model.js'));
for (const q of CONV.map((c) => c[0]).concat(SUMS.map((c) => c[0]), TAY.map((c) => c[0]))) {
    const r = run(q);
    if (!r || !r.explain || !r.explain.solution) { ok(q + ': ma model', false); continue; }
    const errs = SOL.validateSolution(r.explain.solution);
    ok(q + ': model bez błędów', !errs || !errs.length, errs);
    const bare = r.explain.steps.filter((/** @type {any} */ s) => !s.formula && !/^(Wyrażenie|Wynik|Funkcja)$/.test(s.label));
    ok(q + ': każdy krok z regułą', bare.length === 0, bare.map((/** @type {any} */ s) => s.label));
}

// ── 8. Audyt 2027-01: kolejność etapów, zapis bez „1n”, bez powtórek ──
for (const q of CONV.map((c) => c[0]).concat(SUMS.map((c) => c[0]), TAY.map((c) => c[0]))) {
    /** @type {number[]} */
    const et = SOL.flattenVariant(run(q).explain.solution.sposoby[0].elementy).map((/** @type {any} */ k) => k.etap);
    ok(q + ': etapy po kolei', et.every((e, i) => !i || e >= et[i - 1]), et);
    ok(q + ': bez „1n”', !run(q).explain.steps.some((/** @type {any} */ s) => /(^|[^\d,])1n/.test(s.math)), q);
}
{
    const lines = run('szereg Maclaurina e^x').explain.steps.find((/** @type {any} */ s) => s.label === 'Liczę kolejne pochodne').math.split('\n');
    ok('(e^x)′ = e^x tylko raz', lines.length === 2 && lines[0] === '(e^x)′ = e^x', lines);
}

// ── Regresje z recenzji PR #53 (sumy z mpmath: nsum, zeta Hurwitza) ──
{
    /** @type {Array<[string, number]>} */
    const SUMS = [
        ['(1-n)/(n^3+1)', -0.4251405958854424], ['(1-2/n)^(n^2)', -0.9999305541676191], ['(n-5)/(n^3+1)', -2.320872773469053],
        ['(-1-1)/n^2', -3.289868133696453], ['(-1)^n*(1-2/n)/n^2', 0.9806183213152782],
        ['(n-7)^2/n^4', 37.84997587445968], ['(n-50)/2^n', -48], ['n*(19/20)^n', 380], ['(n-1000)/n^4', -1081.1211768079786],
        ['Σ(n=600..∞) 1/n^5', 1.9354513174266222e-12], ['Σ(n=1000..∞) 1/n^5', 2.50500416666375e-13], ['Σ(n=1000..∞) 1/n^20', 5.313324560742064e-59],
        ['Σ(n=300..∞) 1/n^2', 0.0033388950617146777], ['1/(10^15*n^2)', 1.6449340668482264e-15], ['1/n^1.1', 10.584448464950801],
        ['sin(1/n^2)', 1.48352281730955]
    ];
    SUMS.forEach(([q, want]) => {
        const r = run('suma szeregu ' + q), m = /S (?:=|≈) ([−\d,]+(?:e-?\d+)?)/.exec(r.text);
        const got = m ? Number(m[1].replace('−', '-').replace(',', '.')) : NaN;
        ok('suma ' + q + ' ≈ ' + want, Math.abs(got - want) <= 1e-5 * Math.abs(want), r.text);
    });
    // biegun dalej niż próbka 400 wyrazów: szereg nie jest określony
    ['Σ(n=1..∞) sin(1/(n-401)^2)', 'Σ(n=1..∞) 1/(n-401)^2', 'Σ(n=1..∞) (n-900)^(-2)'].forEach((q) => {
        const t = run('zbieżność szeregu ' + q).text;
        ok(q + ': bez „zbieżny”', t === NOPE, t);
    });
    ok('Σ(n=402..∞) sin(1/(n-401)^2) zbieżny', run('zbieżność szeregu Σ(n=402..∞) sin(1/(n-401)^2)').text === 'zbieżny');
    // wyrazy ujemne: granica ilorazu ma znak
    ok('(1-n)/(n^3+1): granica ilorazu −1', /−1/.test(run('zbieżność szeregu (1-n)/(n^3+1)').explain.steps.map((/** @type {any} */ s) => s.math).filter((/** @type {string} */ m) => /lim/.test(m)).join('\n')));
    /** @type {Array<[string, string]>} */
    const TAYLOR = [
        ['x^3 w 100', '1000000 + 30000(x − 100) + 300(x − 100)^2 + (x − 100)^3'],
        ['x^2 w 100', '10000 + 200(x − 100) + (x − 100)^2'],
        ['x^4 w 10', '10000 + 4000(x − 10) + 600(x − 10)^2 + 40(x − 10)^3 + (x − 10)^4'],
        ['x^5 w 20', '3200000 + 800000(x − 20) + 80000(x − 20)^2 + 4000(x − 20)^3 + 100(x − 20)^4 + (x − 20)^5'],
        ['1000000*x^2+x', 'x + 1000000x^2'], ['e^(20x) do rzędu 1', '1 + 20x'],
        ['sin(x^2) do rzędu 1', '0'], ['cos(x^2) do rzędu 1', '1'], ['e^(x^2) do rzędu 1', '1'], ['cos(x^3) do rzędu 2', '1'],
        ['sin(x^6)', 'x^6 − x^18/6'], ['e^(x^6)', '1 + x^6'], ['sqrt(x^4)', 'x^2'],
        ['ln(x^2)', 'Funkcja nie istnieje w x = 0, wybierz inny punkt'], ['1/x^2', 'Funkcja nie istnieje w x = 0, wybierz inny punkt']
    ];
    TAYLOR.forEach(([q, want]) => { const t = run('szereg Taylora ' + q).text; ok('Taylor ' + q, t === want, t); });
    ok('Maclaurin sin(x) do rzędu 0: nie zmienia się po cichu w rząd 5', run('szereg Maclaurina sin(x) do rzędu 0').text === NOPE, run('szereg Maclaurina sin(x) do rzędu 0').text);
    { const t = run('szereg Taylora arctg(x^2)^3').text; ok('arctg(x^2)^3: x^6 albo odmowa, bez wyjątku', t === NOPE || /^x\^6/.test(t), t); }
    { const t = run('zbieżność szeregu Σ(n=10..∞) ((n+10001)/(n-410))^2/n^2').text; ok('biegun w podstawie potęgi z dalekim pierwiastkiem licznika', t === NOPE, t); }
    { const t = run('zbieżność szeregu Σ(n=411..∞) ((n+10001)/(n-410))^2/n^2').text; ok('ten sam szereg od n = 411 jest zbieżny', t === 'zbieżny', t); }
    { const t = run('zbieżność szeregu ((n-401)/(n-401.001))^(-n^2)').text; ok('biegun z ujemnego wykładnika n²', t === NOPE, t); }
    // u wpisane przez użytkownika to nie podstawienie: pochodne nazywają się f, nie g
    const lines = JSON.stringify(run('szereg Taylora sin(u)').explain);
    ok('sin(u): f, nie g', /f\(0\)|f′/.test(lines) && !/g\(0\)|g′/.test(lines), lines);
}

console.log(fail ? `❌ math-series: ${fail} błędów, ${pass} ok` : `✅ math-series: ${pass} ok`);
process.exit(fail ? 1 : 0);
