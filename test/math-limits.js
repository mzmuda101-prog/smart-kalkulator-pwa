// Granice krok po kroku (js/math-limits.js).
// Uruchom: node test/math-limits.js
// Bramka: zestaw 58 zadań z ćwiczeń (test/limits-zestaw.json) — 0 błędnych wyników zawsze,
// pokrycie z krokami co najmniej MIN_COVERED.
'use strict';
const path = require('path');
const cpuMs = require('./_cpu-ms');
const S = require(path.join(__dirname, '..', 'js', 'math-steps.js'));
require(path.join(__dirname, '..', 'js', 'math-calculus.js'));
let L = null;
try { L = require(path.join(__dirname, '..', 'js', 'math-limits.js')); } catch (e) { if (e.code !== 'MODULE_NOT_FOUND') throw e; }
const ZESTAW = require('./limits-zestaw.json');
// [EN] treść kroku bez znaczników szczegółów: wiersz-uzasadnienie bywa szczegółem ↳n pod ⟪użytym wynikiem⟫ (2026-12-02)
const plain = (/** @type {string} */ m) => m.replace(/^↳\d+ /gm, '').replace(/[⟪⟫⦃⦄⦅⦆⦇⦈]/g, '');

const MIN_COVERED = 47; // [EN] ≥ 80% z 58 (spec 5.7, etap 1)
const NOPE = 'Jeszcze tego nie rozwiążę';
let pass = 0, fail = 0;
function ok(name, cond, got) {
    if (cond) { pass++; return; }
    fail++;
    console.log('  ✗', name, got === undefined ? '' : '→ ' + JSON.stringify(got));
}
const text = q => { const r = S.run(q); return r && r.text; };
function agrees(got, want) {
    if (want === 'inf') return got === Infinity;
    if (want === '-inf') return got === -Infinity;
    return typeof got === 'number' && Math.abs(got - want) <= 1e-9 * (1 + Math.abs(want));
}

const CALC = require(path.join(__dirname, '..', 'js', 'math-calculus.js'));
const C = CALC._core || {};
const expr = src => C.fromAst(S._core.parse(src));
const near = (a, b, tol) => Math.abs(a - b) <= (tol || 1e-9) * (1 + Math.abs(b));

// ── Task 2: pierwiastki n-tego stopnia, log o podstawie, sprawdzenie liczbowe ──
ok('_core wystawiony', typeof C.fromAst === 'function' && typeof C.show === 'function' && typeof C.evalExpr === 'function');
if (C.fromAst) {
    ok('∛(x+1) = (x+1)^(1/3)', near(C.evalExpr(expr('∛(x+1)'), { x: 7 }), 2));
    ok('cbrt(x+1) = (x+1)^(1/3)', near(C.evalExpr(expr('cbrt(x+1)'), { x: 26 }), 3));
    ok('∜x = x^(1/4)', near(C.evalExpr(expr('∜x'), { x: 16 }), 2));
    ok('log_2(8) = 3', near(C.evalExpr(expr('log_2(x)'), { x: 8 }), 3));
    ok('log2(x) też', near(C.evalExpr(expr('log2(x)'), { x: 32 }), 5));
    ok('pokaz ∛', /∛/.test(C.show(expr('∛(x+1)'))), C.show(expr('∛(x+1)')));
    ok('pokaz log₂', /log₂\(/.test(C.show(expr('log_2(x)'))), C.show(expr('log_2(x)')));
}
{
    const d1 = S.run('pochodna ∛x');
    ok('pochodna ∛x liczy się', d1 && d1.text !== NOPE, d1 && d1.text);
    const d2 = S.run('pochodna log_2(x)');
    ok('pochodna log_2(x) liczy się', d2 && d2.text !== NOPE, d2 && d2.text);
}
if (L && L.numericLimit && C.fromAst) {
    const INF = { at: 'inf', side: 0 };
    const r1 = L.numericLimit(expr('(2n+1)/(6n+5)'), 'n', INF);
    ok('numeric (2n+1)/(6n+5) → 1/3', r1 && r1.kind === 'num' && near(r1.value, 1 / 3, 1e-6), r1);
    const r2 = L.numericLimit(expr('sqrt(n^4+n^3)+sqrt(n^4-n^3)-2n^2'), 'n', INF);
    ok('numeric 4h → −1/4 (precyzja)', r2 && r2.kind === 'num' && near(r2.value, -0.25, 1e-6), r2);
    const r3 = L.numericLimit(expr('n^3-5n^2'), 'n', INF);
    ok('numeric n³−5n² → +∞', r3 && r3.kind === 'inf' && r3.sign === 1, r3);
    const r4 = L.numericLimit(expr('sin(1/x)'), 'x', { at: 0, side: 0 });
    ok('numeric sin(1/x) przy 0 → nie rozstrzyga', r4 === null, r4);
    let threw = false, r5 = null;
    try { r5 = L.numericLimit(expr('sqrt(4n-7)/sqrt(n)'), 'n', INF); } catch (e) { threw = true; }
    ok('numeric poza dziedziną bez wyjątku', !threw && r5 && r5.kind === 'num' && near(r5.value, 2, 1e-6), r5);
    const r6 = L.numericLimit(expr('(n^2+6n+9)^(n^2+6n)/(n^2+6n)^(n^2+6n)'), 'n', INF);
    ok('numeric 6h-podobne (ogromne potęgi) → e⁹', r6 && r6.kind === 'num' && near(r6.value, Math.exp(9), 1e-4), r6);
    const r7 = L.numericLimit(expr('(5n+∛(n^4+1))/(2n+6∜(n^5+3))'), 'n', INF);
    ok('numeric wolny wzrost n^(1/12) → +∞', r7 && r7.kind === 'inf' && r7.sign === 1, r7);
    const r8 = L.numericLimit(expr('1/x'), 'x', { at: 0, side: 0 });
    ok('numeric 1/x przy 0 → różne strony', r8 && r8.kind === 'sides', r8);
} else ok('numericLimit istnieje', false);

// ── Task 3: komenda, podstawienie, bramka pewności ─────────
if (L && L.detect) {
    const same = (q, v, at, side) => {
        const d = L.detect(q);
        ok('detect: ' + q, d && d.v === v && d.target.at === at && (d.target.side || 0) === (side || 0), d);
    };
    ['granica x^2+1 przy x → 2', 'granica x^2+1 przy x do 2', 'granica x^2+1 dla x→2', 'lim x->2 x^2+1',
        'lim(x→2) x^2+1', 'lim_{x\\to 2} x^2+1', 'limit x^2+1 as x->2', 'Granica x^2+1 przy x → 2']
        .forEach(q => same(q, 'x', 2));
    same('lim x→0+ 1/x', 'x', 0, 1);
    same('granica 1/x przy x do 0 z prawej', 'x', 0, 1);
    same('lim x→0- 1/x', 'x', 0, -1);
    same('lim x → ∞ 1/x', 'x', 'inf');
    same('lim x→+∞ 1/x', 'x', 'inf');
    same('lim x → -∞ 1/x', 'x', '-inf');
    same('lim x → −∞ 1/x', 'x', '-inf');
    same('granica 1/x przy x do nieskończoności', 'x', 'inf');
    same('lim n→inf 1/n', 'n', 'inf');
    ok('detect: zwykłe działanie to nie granica', L.detect('2+2') === null && L.detect('pochodna x^2') === null);
} else ok('detect istnieje', false);
ok('granica x^2+1 przy x → 2 = 5', text('granica x^2+1 przy x → 2') === '5', text('granica x^2+1 przy x → 2'));
{
    const r = S.run('granica x^2+1 przy x → 2');
    const first = r && r.explain && r.explain.steps[0].math;
    ok('pierwszy krok: lim … = 5', r && r.explain && /lim/.test(first) && r.explain.steps.some(st => /= 5$/.test(st.math)), r && r.explain);
}
ok('lim x→0 cos(x) = 1', text('lim x→0 cos(x)') === '1', text('lim x→0 cos(x)'));
ok('niedokończone: granica (x^2+1', S.run('granica (x^2+1') === null, S.run('granica (x^2+1'));
ok('niedokończone: granica', S.run('granica') === null);
if (L && L._test) {
    L._test.pushRule({ name: 'kłamca', test: () => true, apply: () => ({ kind: 'num', e: C.num(S._core.R(7)) }) });
    ok('bramka: zły wynik reguły → NOPE', text('lim x→∞ 1/x') === NOPE, text('lim x→∞ 1/x'));
    L._test.popRule();
    const F = L._test.formatAnswer, E = C.E_CONST, R = S._core.R;
    const ePow = r => C.cPow(E, r);
    ok('format e^(−6) → 1/e⁶', F({ kind: 'num', e: ePow(R(-6)) }).text === '1/e⁶', F({ kind: 'num', e: ePow(R(-6)) }));
    ok('format e^(1/2) → √e', F({ kind: 'num', e: ePow(R(1, 2)) }).text === '√e', F({ kind: 'num', e: ePow(R(1, 2)) }));
    ok('format e^(−1) → 1/e', F({ kind: 'num', e: ePow(R(-1)) }).text === '1/e');
    ok('format e^4 → e⁴', F({ kind: 'num', e: ePow(R(4)) }).text === 'e⁴');
    const s3 = C.cMul(C.num(R(1, 3)), C.cPow(C.num(R(3)), R(1, 2)));
    ok('format √3/3', F({ kind: 'num', e: s3 }).text === '√3/3', F({ kind: 'num', e: s3 }));
    ok('format +∞', F({ kind: 'inf', sign: 1 }).text === '+∞' && F({ kind: 'inf', sign: 1 }).value === Infinity);
    ok('format −∞', F({ kind: 'inf', sign: -1 }).text === '−∞' && F({ kind: 'inf', sign: -1 }).value === -Infinity);
    ok('format nie istnieje', F({ kind: 'dne', why: '' }).text === 'granica nie istnieje' && F({ kind: 'dne', why: '' }).value === null);
} else ok('_test istnieje', false);
{
    const dt = cpuMs(() => S.run('lim n→∞ ((2n^2+3)^2(5n+2)^5(n+6))/((4n^3+5)^3(3n+7)^2)'));
    ok('czas 1g < 300 ms', dt < 300, dt + ' ms');
}

// ── Task 4: wyłączanie najwyższej potęgi ───────────────────
const byId = Object.fromEntries(ZESTAW.map(z => [z.id, z]));
const WANT_TEXT = { '1a': '1/3', '1d': '0', '1e': '+∞', '7a': '√3/3', '7b': '−√3/3', '3a': '+∞', '2c': '4/5', '1f': '3' };
['1a', '1b', '1c', '1d', '1e', '1f', '1g', '2a', '2b', '2c', '2d', '2e', '2f', '3a', '7a', '7b'].forEach(id => {
    const r = S.run(byId[id].input);
    ok('zadanie ' + id, r && r.text !== NOPE && agrees(r.value, byId[id].value) && r.explain.steps.length >= 3, r && r.text);
    if (WANT_TEXT[id]) ok('zadanie ' + id + ' tekst', r && r.text === WANT_TEXT[id], r && r.text);
});
{
    const r = S.run(byId['1b'].input), st = r && r.explain ? r.explain.steps : [];
    ok('1b: pierwsza linia kroku 1 kończy się [∞/∞]', st.length && /\[⟦∞\/∞⟧\]$/.test(st[0].math.split('\n')[0]), st[0]);
    ok('1b: krok „Wyłączamy n² przed nawias”', st.some(x => x.label === 'Wyłączamy n² przed nawias'), st.map(x => x.label));
    const b = S.run(byId['7b'].input), sb = b && b.explain ? b.explain.steps : [];
    ok('7b: krok √(x²) = |x| = −x', sb.some(x => /⟦√\(x²\)⟧ = \|x\| = −x/.test(x.math)), sb.map(x => x.math));
}

// ── Task 5: wspólny mianownik i logarytmy ──────────────────
['3b', '3c', '3d', '3e'].forEach(id => {
    const r = S.run(byId[id].input);
    ok('zadanie ' + id, r && r.text !== NOPE && agrees(r.value, byId[id].value) && r.explain.steps.length >= 3, r && r.text);
});
{
    const r = S.run('lim x→0 (1/(x+1) - 1)/x'), st = r && r.explain ? r.explain.steps : [];
    ok('ułamek piętrowy = −1', r && r.text === '−1', r && r.text);
    ok('ułamek piętrowy: krok wspólnego mianownika', st.some(x => x.label === 'Sprowadzamy do wspólnego mianownika'), st.map(x => x.label));
    const d = S.run(byId['3d'].input), sd = d && d.explain ? d.explain.steps : [];
    ok('3d: krok log₂((8n + 1)/(n + 6))', sd.some(x => /log₂\(\(8n \+ 1\)\/\(n \+ 6\)\)/.test(x.math)), sd.map(x => x.math));
    ok('3d tekst = 3', d && d.text === '3', d && d.text);
    ok('3e tekst = −3/2', text(byId['3e'].input) === '−3/2', text(byId['3e'].input));
}

// ── Task 6: sprzężenie ─────────────────────────────────────
['4a', '4b', '4c', '4d', '4e', '4f', '4g', '4h', '5a', '5b', '5c', '5d', '5e', '7c', '7d', '7e'].forEach(id => {
    const r = S.run(byId[id].input);
    ok('zadanie ' + id, r && r.text !== NOPE && agrees(r.value, byId[id].value) && r.explain.steps.length >= 3, r && r.text);
});
{
    const steps = id => { const r = S.run(byId[id].input); return r && r.explain ? r.explain.steps : []; };
    const a = steps('4a');
    ok('4a: Mnożymy przez sprzężenie', a.some(x => /^Mnożymy przez sprzężenie/.test(x.label)), a.map(x => x.label));
    ok('4a: (2n + 5 − (2n + 1))/(√(2n + 5) + √(2n + 1))', a.some(x => x.math.includes('(⟦2n + 5 − (2n + 1)⟧)/(√(2n + 5) + √(2n + 1))')), a.map(x => x.math));
    ok('5a: wzór a³ − b³', steps('5a').some(x => x.formula && x.formula.id === 'roznica-szescianow'), steps('5a').map(x => x.label));
    ok('5d: wzór a⁴ − b⁴', steps('5d').some(x => x.formula && x.formula.id === 'roznica-czwartych'), steps('5d').map(x => x.label));
    ok('4g: Rozbijamy na dwie różnice', steps('4g').some(x => x.label === 'Rozbijamy na dwie różnice'), steps('4g').map(x => x.label));
    ok('4b tekst 2√3', text(byId['4b'].input) === '2√3', text(byId['4b'].input));
    ok('7d tekst −3√2/4', text(byId['7d'].input) === '−3√2/4', text(byId['7d'].input));
}

// ── Task 7: 1^∞ przez liczbę e ─────────────────────────────
{
    const WANT6 = { '6a': '1/e', '6b': '√e', '6c': 'e⁴', '6d': '1/e⁶', '6e': '1', '6f': 'e³', '6h': 'e⁹' };
    ['6a', '6b', '6c', '6d', '6e', '6f', '6g', '6h', '6i', '6j'].forEach(id => {
        const r = S.run(byId[id].input);
        ok('zadanie ' + id, r && r.text !== NOPE && agrees(r.value, byId[id].value) && r.explain.steps.length >= 3, r && r.text);
        if (WANT6[id]) ok('zadanie ' + id + ' tekst', r && r.text === WANT6[id], r && r.text);
    });
    const r = S.run(byId['6d'].input), st = r && r.explain ? r.explain.steps : [];
    ok('6d: [1^∞] w pierwszym kroku', st.length && st[0].math.includes('[⟦1^∞⟧]'), st[0]);
    // spec 5.12: bez osobnego kroku „Wzór na e” — wzór podkreślony (⟦…⟧) w kroku, w którym działa
    ok('6d: bez kroku „Wzór na e”', !st.some(x => x.label === 'Wzór na e'), st.map(x => x.label));
    ok('6d: krok z podkreślonym wzorem na e', st.some(x => x.formula && x.formula.id === 'e' && /⟦\(1 \+ .*⟧/.test(x.math)), st.map(x => x.label + ': ' + x.math));
    ok('6d: krok z aₙ = ', st.some(x => x.math.includes('aₙ = ')), st.map(x => x.math));
    ok('6d: wykładnik → −6', st.some(x => /→ .* = −6$/m.test(x.math.replace(/[⟪⟫]/g, ''))), st.map(x => x.math));
    // (1 − 1/n)^n: jedynka dorobiona naprawdę, długi krok bez ucięcia, wykładnik stały = jeden krok
    const e1 = (S.run('lim n→∞ (1-1/n)^n') || {}).explain, s1 = e1 ? e1.steps : [];
    ok('(1−1/n)^n: 1 − 1/n = 1 + 1/(−n)', s1.some(x => x.label === 'Zapisujemy podstawę jako 1 + 1/aₙ' && x.math.includes('1 − 1/n = 1 + 1/(−n),  aₙ = −n')), s1.map(x => x.math));
    ok('(1−1/n)^n: podstawa → e w jednym kroku z wykładnikiem', s1.some(x => x.label === 'Kolorowa potęga dąży do e' && x.math.endsWith('(⟦(1 + 1/(−n))^(−n)⟧)^(−1) = e^(−1) = 1/e')), s1.map(x => x.math));
    ok('(1−1/n)^n: stały wykładnik bez osobnego kroku', !s1.some(x => /^(Granica wykładnika|Wykładnik)$/.test(x.label)), s1.map(x => x.label));
    ok('6d/S170: n/(n + 3) = (n + 3 − 3)/(n + 3) = 1 + (−3)/(n + 3)', st.some(x => x.label === 'Zapisujemy podstawę jako 1 + 1/aₙ' && x.math.includes('n/(n + 3) = (n + 3 − 3)/(n + 3) = 1 + (−3)/(n + 3) = 1 + 1/(−(n + 3)/3)')), st.map(x => x.math));
    // Task 2 (S16, S20, S22): jedynka w podstawie krok po kroku
    const jed = (q) => (((S.run(q) || {}).explain || { steps: [] }).steps);
    const jedAll = (q) => jed(q).map(x => x.math).join('\n');
    ok('S16: (n+4)/n: 1 + 4/n = 1 + 1/(n/4)', jed('lim n→∞ ((n+4)/n)^(n+5)').some(x => x.label === 'Zapisujemy podstawę jako 1 + 1/aₙ' && x.math.includes('1 + 4/n = 1 + 1/(n/4)')), jedAll('lim n→∞ ((n+4)/n)^(n+5)'));
    ok('S20: (1−1/n)^n: n = (−n) · (−1)', jedAll('lim n→∞ (1-1/n)^n').includes('n = (−n) · (−1)'), jedAll('lim n→∞ (1-1/n)^n'));
    ok('S20: n + 5 = (n/4) · …', /n \+ 5 = \(n\/4\) · \(?4\(n \+ 5\)\/n\)?/.test(jedAll('lim n→∞ ((n+4)/n)^(n+5)')), jedAll('lim n→∞ ((n+4)/n)^(n+5)'));
    ok('S22/S170: licznik = mianownik + 15', jedAll('lim n→∞ ((5n+7)/(5n-8))^n').includes('(5n + 7)/(5n − 8) = (5n − 8 + 15)/(5n − 8) = 1 + 15/(5n − 8)'), jedAll('lim n→∞ ((5n+7)/(5n-8))^n'));
    ok('S22: wielomiany: = −3n + 6', jedAll('lim n→∞ ((n^2+2n+7)/(n^2+5n+1))^(2n-1)').includes('(n² + 2n + 7) − (n² + 5n + 1) = −3n + 6'), jedAll('lim n→∞ ((n^2+2n+7)/(n^2+5n+1))^(2n-1)'));
    ok('żadna etykieta nie zawiera „Dorabiamy”', ['lim n→∞ ((n+4)/n)^(n+5)', 'lim n→∞ (1-1/n)^n', 'lim n→∞ ((5n+7)/(5n-8))^n', 'lim n→∞ ((n^2+2n+7)/(n^2+5n+1))^(2n-1)'].every(q => jed(q).every(x => !/Dorabiamy/.test(x.label))));
    [['lim n→∞ ((n+4)/n)^(n+5)', 'e⁴'], ['lim n→∞ (1-1/n)^n', '1/e'], ['lim n→∞ ((5n+7)/(5n-8))^n', 'e³'], ['lim n→∞ ((n^2+2n+7)/(n^2+5n+1))^(2n-1)', '1/e⁶']]
        .forEach(([q, want]) => ok('wynik bez zmian: ' + q, (S.run(q) || {}).text === want, (S.run(q) || {}).text));
    ['lim n→∞ ((n+4)/n)^(n+5)', 'lim n→∞ ((5n+7)/(5n-8))^n'].forEach(q => {
        const m = jed(q).find(x => x.label === 'Zapisujemy podstawę jako 1 + 1/aₙ').math;
        // S170/U07: zamiast osobnej różnicy N − D w liczniku dodaję i odejmuję mianownik, potem 1 + …
        ok('kolejność: rozbicie licznika przed 1 + 1/(: ' + q, /^\(.*\)\/.* = .* = 1 \+ .* = 1 \+ 1\/\(/.test(m.split('\n')[0]), m);
    });
    // Gemini 2026-12-05: reszta-wielomian też jako „(mianownik + reszta)/mianownik”, a przy aₙ założenie wzoru (→ ±∞)
    const Q1 = ['lim n→∞ ((n^2+5n+1)/(n^2+2n+1))^(4n-3)', 'lim n→∞ ((n^2+2n+7)/(n^2+5n+1))^(2n-1)', 'lim n→∞ ((2n^2+3)/(2n^2-n))^n',
        'lim n→∞ ((n^2+3n)/n^2)^n', 'lim n→∞ ((5n+7)/(5n-8))^n', 'lim n→∞ ((n+4)/n)^(n+5)', 'lim n→∞ ((2n+6)/(2n))^n'];
    for (const q of Q1) {
        const m = (jed(q).find(x => x.label === 'Zapisujemy podstawę jako 1 + 1/aₙ') || { math: '' }).math;
        ok('reszta nad mianownikiem przed „1 + …”: ' + q, /\)\/\(?[^=]+\)? = \(?[^=]+[+−][^=]*\)?\/[^=]+ = 1 \+ /.test(m) || /^\S+\/\S+ = \S+\/\S+ [+−] /.test(m), m);
        ok('aₙ z granicą (założenie wzoru): ' + q, /aₙ = [^\n]* → −?∞/.test(m), m);
    }
    ok('Gemini: (n² + 2n + 1 + 3n)/(n² + 2n + 1)', jedAll(Q1[0]).includes('(n² + 5n + 1)/(n² + 2n + 1) = (n² + 2n + 1 + 3n)/(n² + 2n + 1) = 1 + 3n/(n² + 2n + 1)'), jedAll(Q1[0]));
    ok('aₙ → −∞ przy ujemnej reszcie', jedAll(Q1[1]).includes('aₙ = −(n² + 5n + 1)/(3(n − 2)) → −∞'), jedAll(Q1[1]));
    ok('x → 0: aₙ = 1/x → ±∞', jedAll('lim x→0 (1+x)^(1/x)').includes('aₙ = 1/x → ±∞'), jedAll('lim x→0 (1+x)^(1/x)'));
    // klasa: różnica licznika i mianownika nie może „równać się” licznikowi skróconej reszty (3n/n² = 3/n dawało „3n = 3”)
    ok('bez fałszywego 3n = 3', !/= 3n = 3\b/.test(jedAll(Q1[3])) && jedAll(Q1[3]).includes('(n² + 3n) − n² = 3n'), jedAll(Q1[3]));
    ok('bez „n + 3 = (n + 3)”', !jedAll(Q1[2]).includes('n + 3 = (n + 3)'), jedAll(Q1[2]));
    ok('jednomian bez nawiasu: n = 2n · (1/2)', ((S.run('lim n→∞ (1+1/(2n))^n') || {}).explain || { steps: [] }).steps.some(x => x.math.includes('n = 2n · (1/2)')), jedAll('lim n→∞ (1+1/(2n))^n'));
    ok('r = g/aₙ = 4(n + 5)/n', jedAll('lim n→∞ ((n+4)/n)^(n+5)').includes('r = (n + 5)/(n/4) = (n + 5) · (4/n) = 4(n + 5)/n'), jedAll('lim n→∞ ((n+4)/n)^(n+5)'));
    ok('bez r = dla aₙ = −n', !jedAll('lim n→∞ (1-1/n)^n').includes('r ='), jedAll('lim n→∞ (1-1/n)^n'));
    const s2 = ((S.run('lim n→∞ (1+1/(2n))^n') || {}).explain || { steps: [] }).steps;
    ok('(1+1/(2n))^n: bez tautologii, aₙ w nawiasie', s2.some(x => x.math.startsWith('1 + 1/(2n),  aₙ = 2n')) && s2.some(x => x.math.includes('^(2n)⟧)^(1/2)')), s2.map(x => x.math));
}

// ── Task 8: punkt skończony 0/0 ────────────────────────────
['8a', '8b', '8c', '8d', '8e', '8f', '9a', '9b', '9c', '9d', '9e', '9f'].forEach(id => {
    const r = S.run(byId[id].input);
    ok('zadanie ' + id, r && r.text !== NOPE && agrees(r.value, byId[id].value) && r.explain.steps.length >= 3, r && r.text);
});
{
    const st8 = (S.run(byId['8a'].input) || {}).explain;
    const s8 = st8 ? st8.steps : [];
    ok('8a: [0/0] w pierwszym kroku', s8.length && /\[⟦0\/0⟧\]$/.test(s8[0].math.split('\n')[0]), s8[0]);
    // [EN] zad. 4: domyślnie zapis szkolny (nawiasy jak w „postaci iloczynowej” każdej strony)
    ok('8a: Rozkładamy na czynniki (x − 2)(x − 4)/((3x + 2)(x − 4))', s8.some(x => x.label === 'Rozkładamy na czynniki' && x.math.includes('(x − 2)(x − 4)/((3x + 2)(x − 4))')), s8.map(x => x.label + ': ' + x.math));
    ok('8a: Skracamy (x − 4)', s8.some(x => x.label === 'Skracamy (x − 4)'), s8.map(x => x.label));
    ok('8a tekst 1/7', text(byId['8a'].input) === '1/7', text(byId['8a'].input));
    const s9 = ((S.run(byId['9e'].input) || {}).explain || { steps: [] }).steps;
    ok('9e: sprzężenie a⁴ − b⁴', s9.some(x => x.formula && x.formula.id === 'roznica-czwartych'), s9.map(x => x.label));
    ok('9e tekst −1/96', text(byId['9e'].input) === '−1/96', text(byId['9e'].input));
}

// ── Task 9: granice znane, jednostronne, de l'Hospital ─────
{
    const lab = q => { const r = S.run(q); return r && r.explain ? r.explain.steps : []; };
    ok('sin(x)/x = 1', text('lim x→0 sin(x)/x') === '1', text('lim x→0 sin(x)/x'));
    ok('sin(3x)/x = 3', text('lim x→0 sin(3x)/x') === '3', text('lim x→0 sin(3x)/x'));
    const st = lab('lim x→0 sin(3x)/x');
    ok('sin(3x)/x: krok sin u/u → 1 z u = 3x', st.some(x => x.formula && x.formula.id === 'sinu' && x.math.includes('u = 3x')), st.map(x => x.label + ': ' + x.math));
    ok('(eˣ−1)/x = 1', text('lim x→0 (e^x-1)/x') === '1', text('lim x→0 (e^x-1)/x'));
    ok('ln(1+2x)/x = 2', text('lim x→0 ln(1+2x)/x') === '2', text('lim x→0 ln(1+2x)/x'));
    ok('x/sin(x) = 1', text('lim x→0 x/sin(x)') === '1', text('lim x→0 x/sin(x)'));
    ok('(1+x)^(1/x) = e', text('lim x→0 (1+x)^(1/x)') === 'e', text('lim x→0 (1+x)^(1/x)'));
    ok('(x − sin x)/x³ = 1/6', text('lim x→0 (x - sin(x))/x^3') === '1/6', text('lim x→0 (x - sin(x))/x^3'));
    ok('de l\'Hospital w krokach', lab('lim x→0 (x - sin(x))/x^3').some(x => x.label === "Reguła de l'Hospitala"), lab('lim x→0 (x - sin(x))/x^3').map(x => x.label));
    ok('1/x przy 0⁺ = +∞', text('lim x→0+ 1/x') === '+∞', text('lim x→0+ 1/x'));
    ok('1/x przy 0⁻ = −∞', text('lim x→0- 1/x') === '−∞', text('lim x→0- 1/x'));
    ok('1/x przy 0 — nie istnieje', text('lim x→0 1/x') === 'granica nie istnieje', text('lim x→0 1/x'));
    const dn = lab('lim x→0 1/x');
    ok('nie istnieje: krok z obiema stronami', dn.some(x => x.math.includes('0⁻') && x.math.includes('0⁺')), dn.map(x => x.math));
    ok('1/x² przy 0 = +∞', text('lim x→0 1/x^2') === '+∞', text('lim x→0 1/x^2'));
    ok('sin(1/x) przy 0 → NOPE', text('lim x→0 sin(1/x)') === NOPE, text('lim x→0 sin(1/x)'));
}

// ── Przegląd kontrolny (po Task 3): błędy znalezione przez recenzenta ──
ok('C1: lim x→−1 √(x²) ≠ −1 (|x|, nie x)', text('lim x→-1 sqrt(x^2)') !== '−1', text('lim x→-1 sqrt(x^2)'));
ok('C1: pochodna √(x²) ≠ 1', text('pochodna sqrt(x^2)') !== 'f′(x) = 1', text('pochodna sqrt(x^2)'));
if (L && L.numericLimit) {
    const r = L.numericLimit(expr('x/sqrt(x^2+1)'), 'x', { at: '-inf', side: 0 });
    ok('C1: numeric x/√(x²+1) przy −∞ → −1', r && r.kind === 'num' && near(r.value, -1, 1e-6), r);
    let ms = cpuMs(() => L.numericLimit(expr('sin(x^100)'), 'x', { at: 'inf', side: 0 }));
    ok('C2: sin(x¹⁰⁰) liczy się szybko', ms < 2000, ms + ' ms');
    let after = null;
    ms = cpuMs(() => { after = text('lim x→∞ (2x+1)/(x+3)'); });
    ok('C2: po sin(x¹⁰⁰) zwykła granica dalej szybka', after === '2' && ms < 300, after + ' ' + ms + ' ms');
    ms = cpuMs(() => L.numericLimit(expr('sin(e^x)'), 'x', { at: 'inf', side: 0 }));
    ok('C2: sin(eˣ) nie wisi', ms < 2000, ms + ' ms');
    ok('I1: sin(πx) przy ∞ nie rozstrzyga', L.numericLimit(expr('sin(pi x)'), 'x', { at: 'inf', side: 0 }) === null);
    ok('I1: cos(2πx) przy ∞ nie rozstrzyga', L.numericLimit(expr('cos(2 pi x)'), 'x', { at: 'inf', side: 0 }) === null);
    ok('I1: sin(π/x) przy 0 nie rozstrzyga', !(L.numericLimit(expr('sin(pi/x)'), 'x', { at: 0, side: 0 }) || {}).kind);
}
if (L && L.detect) {
    const d1 = L.detect('lim_{x\\to2} x^2');
    ok('I2: lim_{x\\to2}', d1 && d1.target.at === 2, d1);
    const d2 = L.detect('lim x \\to \\infty 1/x');
    ok('I2: \\infty', d2 && d2.target.at === 'inf', d2);
    const d3 = L.detect('\\lim_{x\\to 0} x');
    ok('I2: \\lim', d3 && d3.target.at === 0, d3);
    const d4 = L.detect('lim x→0⁺ x'), d5 = L.detect('lim x→0^+ x'), d6 = L.detect('lim x→0⁻ x');
    ok('I3: 0⁺ / 0^+ / 0⁻', d4 && d4.target.side === 1 && d5 && d5.target.side === 1 && d6 && d6.target.side === -1, [d4, d5, d6]);
    const d7 = L.detect('lim x→0 - 1/x');
    ok('minor: „x→0 - 1/x” to granica −1/x, nie lewostronna', d7 && d7.target.side === 0 && /^- ?1\/x$/.test(d7.src), d7);
}
{
    const lg = S.run('pochodna log_0(x)');
    ok('minor: log_0 nie jest logarytmem', !lg || lg.text === NOPE || !/ln\(0\)/.test(lg.text), lg && lg.text);
}
ok('minor: „krok po kroku” na końcu', text('lim x→2 x^2 krok po kroku') === '4', text('lim x→2 x^2 krok po kroku'));
// [EN] ∛ z liczby ujemnej przy podstawianiu: silnik (cPow) tego nie umie — odłożone; ważne, że nie ma złego wyniku
ok('minor: lim x→−8 ∛x nie daje złego wyniku', ['−2', NOPE].includes(text('lim x→-8 ∛x')), text('lim x→-8 ∛x'));

// ── Przegląd kontrolny 2 (po Task 9) ───────────────────────
{
    const st = q => { const r = S.run(q); return r && r.explain ? r.explain.steps : []; };
    // I1: podstawienie nie może „liczyć” ln(0), cot(0) ani skracać ln(0) − ln(0)
    const xl = st('lim x→0+ x·ln(x)');
    ok('I1: x·ln(x) bez fałszywego „Podstawiamy x = 0”', !xl.some(x => /^Podstawiamy/.test(x.label)), xl.map(x => x.label + ': ' + x.math));
    const lnl = st('lim x→0+ ln(sin(x))-ln(x)');
    ok('I1: ln(sin x) − ln x bez fałszywego podstawienia', !lnl.some(x => /^Podstawiamy/.test(x.label) && /= 0$/.test(x.math)), lnl.map(x => x.label + ': ' + x.math));
    ok('I1: ln(2x) − ln(x) = ln 2 (logarytmy łączą się, a nie podstawienie)', /ln\(2\)|ln 2/.test(text('lim x→0+ ln(2x)-ln(x)') || ''), text('lim x→0+ ln(2x)-ln(x)'));
    if (L && L._internal) {
        let got = null;
        try { got = L._internal.limitOf(expr('x cot(x)'), 'x', { at: 0, side: 0, src: '0' }, [], 0); } catch (e) { got = 'NOPE'; }
        ok('I1: reguły nie dają 0 dla x·ctg(x)', got === 'NOPE' || (got.kind === 'num' && Math.abs(C.evalExpr(got.e, {}) - 1) < 1e-9), got);
    }
    // I2: aliasing z siatką próbek — oscylacja nie może przejść jako 1
    ok('I2: sin(sin(πx/√2))/sin(πx/√2) przy ∞ ≠ 1', text('lim x→∞ sin(sin(pi x/sqrt(2)))/sin(pi x/sqrt(2))') !== '1', text('lim x→∞ sin(sin(pi x/sqrt(2)))/sin(pi x/sqrt(2))'));
    // I3: liczone przy każdym znaku — żadne wejście nie może trwać sekundami.
    // W izolacji najcięższe z tych 4 (∛(x³+x)−∛(x³−x)) zajmuje ~480–520 ms CPU,
    // a pod obciążeniem równoległego `npm test` (JOBS=8) rośnie do ~700 ms —
    // próg 950 ms eliminuje fałszywe alarmy z throttlingu, ale nadal łapie regresje ≥ 1 s.
    ['lim x→-∞ (∛(x^3+x)-∛(x^3-x))', 'lim x→-∞ ∛(x^3+x^2)-x', 'lim x→0 (tan(tan(x))-sin(sin(x)))/(tan(x)-sin(x))', 'lim x→0 (1/x^2-1/sin(x)^2)'].forEach(q => {
        const ms = cpuMs(() => S.run(q));
        ok('I3: < 950 ms: ' + q, ms < 950, ms + ' ms');
    });
}

// ── Etap 3b: kroki zrozumiałe (plan 2026-11-22-kroki-zrozumiale.md) ──
{
    const steps = q => { const r = S.run(q); return r && r.explain ? r.explain.steps : []; };
    const show = st => st.map(x => x.label + ': ' + x.math);
    // krok 1 i „Wynik” w zapisie użytkownika (kolejność, liczby pod pierwiastkiem)
    const sA = steps('lim n→∞ (1-1/n)^2');
    ok('3b: krok 1 jak wpisano (1 − 1/n)²', sA[0] && sA[0].math === 'lim(n→∞) (1 − 1/n)²', show(sA));
    ok('3b: „Wynik” jak wpisano', sA.length && sA[sA.length - 1].math === 'lim(n→∞) (1 − 1/n)² = 1', show(sA));
    // bez kroków w kółko: granica określona → od razu wstawiamy
    ok('3b: (1 − 1/n)² bez wspólnego mianownika', !sA.some(x => /mianownika/.test(x.label)), show(sA));
    ok('3b: (1 − 1/n)² w 3 krokach z (1 − 0)²', sA.length === 3 && sA.some(x => x.math.includes('(1 − 0)² = 1')), show(sA));
    const sB = steps('lim x→-∞ sqrt(7-2x)(sqrt(15-8x)-sqrt(3-8x))');
    ok('3b: krok 1 z √(7 − 2x) jak wpisano', sB[0] && sB[0].math.startsWith('lim(x→−∞) √(7 − 2x)(√(15 − 8x) − √(3 − 8x))'), show(sB));
    ok('3b: etykiety bez ^(', !sB.some(x => /\^\(/.test(x.label)), sB.map(x => x.label));
    ok('3b: √(x²) = |x| tylko, gdy jest x² pod pierwiastkiem', !sB.some(x => x.math.startsWith('√(x²)')), show(sB));
    const s9 = steps(byId['9a'].input);
    ok('3b: 9a krok 1 jak wpisano', s9[0] && s9[0].math.startsWith('lim(x→5) (x − 5)/(3 − √(x + 4))'), show(s9));
    // krok 1 jak wpisano, a silnik liczy inną postać → krok pośredni, żeby kroki do siebie pasowały
    ok('3b: 9a „Wyłączam minus przed ułamek”', s9[1] && s9[1].label === 'Wyłączam minus przed ułamek'
        && s9[1].math === '(x − 5)/(3 − √(x + 4)) = −(x − 5)/(√(x + 4) − 3)', show(s9));
    // nazwa mówi wszystko, co się stało (sprawdzone liczbowo), a nie tylko część (przegląd końcowy, I5)
    for (const [q, want] of [['lim x→0 (2x)/(-x)', 'Wyłączam minus przed ułamek i skracam'],
        ['lim x→1 (2-2x)/(1-x^2)', 'Wyłączam liczbę przed nawias i zmieniam znaki'],
        ['lim x→2 (6-3x)/(x^2-4)', 'Wyłączam liczbę ujemną przed nawias'],
        ['lim x→2 (2-sqrt(x+2))/(sqrt(x+7)-x-1)', 'Zmieniam znak licznika i mianownika']]) {
        const st = steps(q);
        ok('3b: ' + q + ' → „' + want + '”', st[1] && st[1].label === want, show(st));
    }
    const s4c = steps(byId['4c'].input);
    ok('3b: 4c pokazuje √(4n² + 2) = …√2…', s4c[1] && s4c[1].label === 'Wyłączam liczbę spod pierwiastka', show(s4c));
    ok('3b: samo przestawienie wyrazów bez kroku pośredniego', !sB.some(x => /^(Wyłączam (liczbę|minus)|Zmieniam znak licznika)/.test(x.label)), show(sB));
    // przegląd kodu: współczynnik przed potęgą nie może dać „e = 5e”
    for (const [q, want] of [['lim n→∞ 5(1+1/n)^n', '5e'], ['lim n→∞ 2(1+1/n)^(3n)', '2e³']]) {
        const st = steps(q);
        ok('3b: ' + q + ' bez fałszywej równości', !st.some(x => /= e(\^\(\d+\))? = /.test(x.math)) && st.some(x => x.math.endsWith('= ' + want)), show(st));
    }
    // mnożenie bez znaku nie skleja liczb: 2(1/n) to nie 21/n
    const sM = steps('lim n→∞ 3 + 2(1/n)');
    ok('3b: 2(1/n) nie skleja się w 21/n', sM[0] && sM[0].math === 'lim(n→∞) (3 + 2(1/n))', show(sM));
    // „wstaw od razu” nie podwaja pracy silnika (budżet 1500)
    S.run('lim n→∞ 5(1+1/n)^n');
    ok('3b: praca bez podwojenia', L._test.lastWork() < 50, L._test.lastWork());
    // podstawienie zamiast samego „→ wynik”
    const s1 = steps(byId['1a'].input);
    ok('3b: 1a pokazuje (2 + 0)/(6 + 0)', s1.some(x => x.math.includes('(2 + 0)/(6 + 0) = 2/6 = 1/3')), show(s1));
    // bez powtórzonego wykładnika; wynik złożony z e
    const s6 = steps(byId['6d'].input);
    ok('3b: 6d bez dwóch takich samych kroków pod rząd', !s6.some((x, i) => i && x.math === s6[i - 1].math), show(s6));
    ok('3b: 6d składa wynik e^(−6) = 1/e⁶', s6.some(x => x.math.includes('e^(−6) = 1/e⁶')), show(s6));
    // (eˣ − 1)/x znaną granicą, nie de l'Hospitalem (błędne koło)
    const sE = steps('lim x→0 (e^x-1)/x');
    ok("3b: (eˣ − 1)/x bez de l'Hospitala", sE.length && !sE.some(x => /Hospital/.test(x.label)), show(sE));
}

// ── 3f: zapis jak w zeszycie ──
{
    const all = q => { const r = S.run(q); return r && r.explain ? r.explain.steps : []; };
    const sN = all('lim n→∞ (n sqrt(n) + 2)/(3n^2+1)');
    ok('3f: n^(3/2) jako n√n', sN.some(x => x.math.includes('n√n(')) && !sN.some(x => /\^\(3\/2\)/.test(x.math)), sN.map(x => x.math));
    ok('3f: n√n w mianowniku w nawiasie', sN.some(x => x.math.includes('2/(n√n)')), sN.map(x => x.math));
    const sB = all('lim x→-∞ sqrt(7-2x)(sqrt(15-8x)-sqrt(3-8x))');
    ok('3f: 5b uproszczone do 3/4', S.run(byId['5b'].input).text === '3/4', S.run(byId['5b'].input).text);
    ok('3f: 5c uproszczone do 5/9', S.run(byId['5c'].input).text === '5/9', S.run(byId['5c'].input).text);
    const s4f = all(byId['4f'].input);
    ok('3f: 4f bez podwójnej kreski ułamkowej', !s4f.some(x => /\/8\/|1\/8√/.test(x.math)) && s4f.some(x => x.math.includes('/(8(')), s4f.map(x => x.math));
    ok('3f: 6e bez pustego „Wyłączamy”', !all(byId['6e'].input).some(x => x.math === 'lim(n→∞) −1/(n)'), all(byId['6e'].input).map(x => x.label + ': ' + x.math));
    ok('3f: symbol [0 · ∞] w kroku 1', sB[0] && sB[0].math.endsWith('[⟦0 · ∞⟧]') && all(byId['4c'].input)[0].math.endsWith('[⟦0 · ∞⟧]'), [sB[0], all(byId['4c'].input)[0]]);
    ok('3f: bez minusa na początku: 15 − 8x', sB.some(x => x.math.includes('√(15 − 8x) − √(3 − 8x) = ')) && !sB.some(x => /\(−8x \+ 15\)/.test(x.math)), sB.map(x => x.math));
}

// ── Etap 3d: wzory ze słownika zamiast tekstu w etykietach ──
{
    const all = q => { const r = S.run(q); return r && r.explain ? r.explain.steps : []; };
    const labelsWithFormula = [];
    for (const z of ZESTAW.concat([{ input: 'lim x→0 sin(3x)/x' }, { input: "lim x→0 (x - sin(x))/x^3" }])) {
        for (const st of all(z.input)) if (/: .*=|u\/u|log f|ᵍ|′/.test(st.label)) labelsWithFormula.push(st.label);
    }
    ok('3d: etykiety granic bez wzorów', labelsWithFormula.length === 0, [...new Set(labelsWithFormula)]);
    const has = (q, id) => all(q).some(x => x.formula && x.formula.id === id && /⟦.+⟧/.test(x.math));
    ok('3d: sprzężenie podkreślone', has(byId['4a'].input, 'sprzezenie'));
    ok('3d: a³ − b³ podkreślone', has(byId['5a'].input, 'roznica-szescianow'));
    ok('3d: sin u/u podkreślone', has('lim x→0 sin(3x)/x', 'sinu'));
    ok('3d: (eᵘ − 1)/u podkreślone', has('lim x→0 (e^x-1)/x', 'eu'));
    ok("3d: de l'Hospital podkreślony", has('lim x→0 (x - sin(x))/x^3', 'lhospital'));
    ok('3d: symbol [0/0] do stuknięcia', has(byId['8a'].input, 'nieoznaczone'));
    ok('3d: √(x²) = |x| podkreślone', has('lim x→-∞ x/sqrt(3x^2+5)', 'pierwiastek-z-kwadratu'));
}

// ── Zestaw 58 zadań ─────────────────────────────────────────
let covered = 0, wrong = 0;
const missing = [];
let slowest = { id: '', ms: 0 };
for (const z of ZESTAW) {
    let r = null;
    const ms = cpuMs(() => { r = S.run(z.input); });
    if (ms > slowest.ms) slowest = { id: z.id, ms };
    if (!r || r.text === NOPE) { missing.push(z.id); continue; }
    if (!agrees(r.value, z.value)) { wrong++; console.log('  ✗ BŁĘDNY WYNIK', z.id, r.text, 'chcę', z.sympy); continue; }
    if (r.explain && r.explain.steps.length >= 2) covered++; else missing.push(z.id);
}
console.log(`zestaw: ${covered}/${ZESTAW.length} z krokami, ${wrong} błędnych` + (missing.length ? ` · bez: ${missing.join(' ')}` : ''));
ok('zestaw: 0 błędnych', wrong === 0, wrong);
ok('zestaw: pokrycie ≥ ' + MIN_COVERED, covered >= MIN_COVERED, covered);
// [EN] pomiar = najlepszy z 3 (czas procesora też rośnie, gdy rdzenie zwalniają przy pełnym obciążeniu — npm test równolegle)
for (let i = 0; i < 2 && slowest.ms >= 300; i++) {
    const q = ZESTAW.find(z => z.id === slowest.id).input;
    slowest = { id: slowest.id, ms: Math.min(slowest.ms, cpuMs(() => S.run(q))) };
}
console.log(`zestaw: najwolniejsze ${slowest.id} — ${slowest.ms} ms`);
// [EN] liczone przy każdym znaku — budżet 300 ms (pomiar zimny: wynik nie z pamięci podręcznej)
ok('zestaw: każde zadanie < 300 ms', slowest.ms < 300, slowest);

// ── Sposoby (Mateusz, zrzut zadań 7–9): 0/0 przy x → liczba — rozkład/sprzężenie i de l'Hospital do wyboru ──
{
    const run = q => S.run(q);
    const names = q => { const m = run(q).explain.methods; return m ? m.map(x => x.variant || x.label) : []; };
    const A = 'lim x→4 (x^2-6x+8)/(3x^2-10x-8)';
    ok('sposoby: 8a — rozkład, de l\'Hospital i Horner', JSON.stringify(names(A)) === JSON.stringify(['Zwykły rozkład', "de l'Hospital", 'Schemat Hornera']), names(A));
    const m = run(A).explain.methods;
    ok('sposoby: domyślny = pierwszy, kroki rozwiązania to jego kroki', m && run(A).explain.steps === m[0].steps);
    ok('sposoby: de l\'Hospital zaczyna od reguły i ma ten sam wynik', m && m[1].steps[1].label === "Reguła de l'Hospitala"
        && m[1].steps[m[1].steps.length - 1].math === m[0].steps[m[0].steps.length - 1].math && m[1].steps[m[1].steps.length - 1].final, m && m[1].steps);
    ok('sposoby: 9a — sprzężenie i de l\'Hospital', JSON.stringify(names('lim x→5 (x-5)/(3-sqrt(x+4))')) === JSON.stringify(['Sprzężenie', "de l'Hospital"]), names('lim x→5 (x-5)/(3-sqrt(x+4))'));
    // S25: pochodna pierwiastka z wielomianu — regułą łańcuchową, potem wyliczony środek, potem uproszczenie; po jednej postaci w wierszu
    const hosp = q => { const ex = run(q).explain; const mm = ex.methods || [{ label: '', steps: ex.steps }]; const st = (mm.find(x => x.label === "de l'Hospital") || mm[0]).steps; const i = st.findIndex(x => x.label === "Reguła de l'Hospitala"); return i < 0 ? undefined : st[i].math + (st[i + 1] && st[i + 1].label === 'Liczę pochodne licznika i mianownika' ? '\n= ' + st[i + 1].math : ''); }; // [EN] S134: reguła i pochodne to dwa kroki
    const inOrder = (m, parts) => m && parts.every((p, i) => m.includes(p) && (!i || m.indexOf(p) > m.indexOf(parts[i - 1])));
    const h9 = hosp('lim x→5 (x-5)/(3-sqrt(x+4))'), hg79 = hosp('lim x→1 (∜(x+15)-2)/(x^2-5x+4)');
    ok('S25: 9a √(x+4) — łańcuchowo, · 1, bez ukrytego uproszczenia (S133)', inOrder(h9, ['1/(2√(x + 4)) · (x + 4)′', '1/(2√(x + 4)) · 1', '(−1)/(1/(2√(x + 4)))']), h9);
    ok('S25: ∜(x+15) — łańcuchowo i wyliczony środek', inOrder(hg79, ['(x + 15)′', '1/(4(x + 15)^(3/4)) · 1', '(1/(4(x + 15)^(3/4)))/(2x − 5)']), hg79);
    const h7 = hosp('lim x→∞ x/sqrt(3x^2+5)');
    ok('S25: 7a — (3x² + 5)′, potem · 6x, potem 3x/√', inOrder(h7, ['1/(2√(3x² + 5)) · (3x² + 5)′', '1/(2√(3x² + 5)) · 6x', '3x/√(3x² + 5)']), h7);
    const h9b = hosp('lim x→3 (x^2-5x+6)/(sqrt(x+6)-x)');
    ok('S25: 9b — współczynnik −1: 1 − 1/(2√(x + 6)) · (x + 6)′, potem · 1', inOrder(h9b, ['1 − 1/(2√(x + 6)) · (x + 6)′', '1 − 1/(2√(x + 6)) · 1']), h9b);
    const h9d = hosp('lim x→2 (2-sqrt(x+2))/(sqrt(x+7)-x-1)');
    ok('S25: 9d — oba człony łańcuchowo', h9d && /\(x \+ 2\)′/.test(h9d) && /\(x \+ 7\)′/.test(h9d) && /1 − 1\/\(2√\(x \+ 7\)\) · 1/.test(h9d), h9d);
    ok('S25: każda postać w osobnym wierszu', h9 && h9.split('\n').length >= 3 && h9.split('\n').slice(1).every(l => l.startsWith('= ')), h9);
    ok('S25: bez pierwiastka — krok bez zmian', hosp(A) === 'lim(x→4) ⟦(x² − 6x + 8)′/(3x² − 10x − 8)′⟧\n= lim(x→4) (2x − 6)/(6x − 10)', hosp(A));
    { const hm = S.run('lim x→-2 (x^3-x+6)/(sqrt(x^4-12)+x)').explain.methods.find(m => m.label === "de l'Hospital");
      ok("S132: de l'Hospital bez kroku ze sprzężenia", !!hm && !hm.steps.some(x => /√\(x⁴ − 12\)\) · \(x³/.test(x.math) && x.label === 'Wyłączam minus przed ułamek'), hm && hm.steps.map(x => x.label)); }
    { const hd = S.run('lim x→2 (2-sqrt(x+2))/(sqrt(x+7)-x-1)').explain.methods.find(m => m.label === "de l'Hospital"), pd = hd && hd.steps.find(x => /^Podstawiamy/.test(x.label));
      ok("S133: wstawiam do (1/(2√(x + 2)))/(1 − 1/(2√(x + 7))) bez ukrytego mnożenia", !!pd && pd.math.startsWith('lim(x→2) (1/(2√(x + 2)))/(1 − 1/(2√(x + 7))) = ') && pd.math.endsWith('= 3/10'), pd); }
    { const st = S.run('lim n→∞ (n+3)^(2n^2+12n)/(n^2+6n)^(n^2+6n)').explain.steps;
      ok('S140: g048 — 2(n² + 6n) i ((n + 3)²)^(n² + 6n)', st.some(x => x.math.startsWith('2n² + 12n = 2(n² + 6n)\n(n + 3)^(2(n² + 6n)) = ((n + 3)²)^(n² + 6n) = (n² + 6n + 9)^(n² + 6n)')), st.map(x => x.math)); }
    { const st = S.run('lim n→∞ (5n+∛(n^4+1)+3∜(n)+2)/(3sqrt(2n^2+7)+2n+6∜(n^5+3)+3sqrt(n)+6)').explain.steps, w = st.find(x => /dążą do 0/.test(x.label));
      ok('S140: g015 — zera wstawione, skąd 1/6', !!w && w.math.includes('(6∜(1 + 0) + 0 + 0 + 0 + 0)') && w.math.endsWith('1/6 · n^(1/12) → +∞'), w); }
    { const m = S.run('lim n→∞ ((5n+7)/(5n-8))^n').explain.methods.find(x => x.label === 'Wzór skrócony');
      ok('S141: f − 1 na wspólnym mianowniku', !!m && m.steps[1].math.startsWith('(5n + 7)/(5n − 8) − 1 = (5n + 7)/(5n − 8) − (5n − 8)/(5n − 8) = ((5n + 7) − (5n − 8))/(5n − 8) = (5n + 7 − 5n + 8)/(5n − 8) = 15/(5n − 8)\n'), m && m.steps[1]); }
    { const m = S.run('lim n→∞ (n/(n+3))^(2n)').explain.methods.find(x => x.label === 'Wzór skrócony');
      ok('S169: 1 = (n + 3)/(n + 3) i otwarty nawias przed −3', !!m && m.steps[1].math.startsWith('n/(n + 3) − 1 = n/(n + 3) − (n + 3)/(n + 3) = (n − (n + 3))/(n + 3) = (n − n − 3)/(n + 3) = −3/(n + 3)\n'), m && m.steps[1]); }
    { const ms = S.run('lim x→-2/3 (3x+2)/(9x^2-4)').explain.methods, st = l => ms.find(m => [m.variant, m.label].includes(l)).steps;
      const hc = st('Schemat Hornera').find(x => /^Skracamy/.test(x.label)), lp = st("de l'Hospital").find(x => /^Podstawiamy/.test(x.label));
      ok('S168: 3/(9x − 6) = 3/(3(3x − 2)) przy skracaniu', !!hc && hc.math.includes('3/(9x − 6) = lim(x→−2/3) 3/(3(3x − 2)) = lim(x→−2/3) 1/(3x − 2)'), hc);
      ok('S168: 3/(18 · (−2/3)) = 3/(−12) i bez (3)/(…)', !!lp && lp.math === 'lim(x→−2/3) 3/(18x) = 3/(18 · (−2/3)) = 3/(−12) = −1/4', lp); }
    { const st = S.run('lim x→0 sin(3x)/x').explain.methods.find(m => m.label === "de l'Hospital").steps, p = st.find(x => /^Podstawiamy/.test(x.label));
      ok('S168: cos(0) = 1 widoczne, bez /(1)', !!p && p.math.endsWith('3 · cos(0) = 3 · 1 = 3') && !st.some(x => x.math.includes('/(1)')), st.map(x => x.math)); }
    { const p = S.run('lim x→0 arcsin(2x)/x').explain.methods.find(m => m.label === "de l'Hospital").steps.find(x => /^Podstawiamy/.test(x.label));
      ok('S168: 2/√(1 − 4 · 0²) = 2/√(1 − 0) = 2/√1 = 2', !!p && p.math.endsWith('2/√(1 − 4 · 0²) = 2/√(1 − 0) = 2/√1 = 2'), p); }
    { const h = S.run('lim x→1/3 (3x^2-x)/(3x-1)').explain.methods.find(m => [m.variant, m.label].includes('Schemat Hornera')).steps.find(x => /^Skracamy/.test(x.label));
      ok('S168: 3x/3 = x po skróceniu', !!h && h.math === 'lim(x→1/3) 3x/3 = lim(x→1/3) x', h); }
    { const st = S.run('lim x→0 (x-tan(x))/x^3').explain.steps.map(x => x.math);
      ok('S166: x − tg x — minus przy wspólnym mianowniku', st.includes('1 − 1/cos²(x) = −(1/cos²(x) − 1) = −(1 − cos²(x))/cos²(x) = (cos²(x) − 1)/cos²(x)'), st);
      ok('S166: x − tg x — trójka z mianownika jawnie', st.some(x => x.startsWith('(cos²(x) − 1)/(3x² · cos²(x)) = ((cos²(x) − 1)/3)/(x² · cos²(x))\n')), st); }
    { const st = S.run('lim n→∞ (∛(8n^3+5n^2)-∛(8n^3-4n^2))').explain.steps.map(x => plain(x.math));
      ok('S166: ab z ∛4 wymnożone', st.some(x => x.includes('ab = ∛4∛((8n³ + 5n²)(2n³ − n²)) = ∛4∛(16n⁶ − 8n⁵ + 10n⁵ − 5n⁴) = ∛4∛(16n⁶ + 2n⁵ − 5n⁴)')), st); }
    { const a = S.run('lim x→-∞ (sqrt(8x^2+x)-sqrt(8x^2-5x))').explain.steps.map(x => x.math).join('\n'), b = S.run('lim x→-∞ sqrt(2-7x)/sqrt(8-15x)').explain.methods.map(m => m.steps.map(x => x.math).join('\n')).join('\n');
      ok('S142: −6/(4√2) = −3/(2√2) = −3√2/(2√2 · √2) = −3√2/4', a.includes('−6/(4√2) = −(2 · 3)/(2 · 2√2) = −3/(2√2) = −3/(2√2) · √2/√2 = −3√2/(2√2 · √2) = −3√2/4'), a);
      ok('S142: 7√15/(15√7) z usuwaniem niewymierności', b.includes('7√15/(15√7) = 7√15 · √7/(15√7 · √7) = 7√15 · √7/(15 · 7)'), b); }
    { const st = S.run('lim n→∞ (∜(n^4+7n^3)-∜(n^4-n^3))').explain.steps.map(x => plain(x.math)).join('\n');
      ok('S137: ∜ — a²b = (∜(…))² · ∜(…) = √(…) · ∜(…)', st.includes('a²b = (∜(n⁴ + 7n³))² · ∜(n⁴ − n³) = √(n⁴ + 7n³) · ∜(n⁴ − n³)'), st); }
    { const st = S.run('lim n→∞ (ln(2n+1)-ln(2n+6))').explain.steps.map(x => x.math);
      ok('S159: ln((2n + 1)/(2n + 6)) przed 2(n + 3)', st.includes('lim(n→∞) ⟦ln((2n + 1)/(2n + 6))⟧ = lim(n→∞) ln((2n + 1)/(2(n + 3)))'), st); }
    { const h = S.run('lim x→-0.5 (2x^2+x)/(6x+3)').explain.methods.find(m => [m.variant, m.label].includes('Schemat Hornera')).steps.find(x => /^Skracamy/.test(x.label));
      ok('S135: 2x/(3 · 2) = 2x/6 = x/3', !!h && h.math === 'lim(x→−0,5) 2x/(3 · 2) = lim(x→−0,5) 2x/6 = lim(x→−0,5) x/3', h); }
    { const all = q => S.run(q).explain.methods ? S.run(q).explain.methods.map(m => m.steps.map(x => plain(x.math)).join('\n')).join('\n') : S.run(q).explain.steps.map(x => plain(x.math)).join('\n');
      const g15 = all('lim n→∞ (5n+∛(n^4+1)+3∜(n)+2)/(3sqrt(2n^2+7)+2n+6∜(n^5+3)+3sqrt(n)+6)');
      ok('S170/U01: n∛n = n · n^(1/3) = n^(4/3)', g15.includes('n∛n = n · n^(1/3) = n^(4/3)'), g15);
      ok('S170/U02: 4/3 − 1/4 = 16/12 − 3/12 = 13/12', g15.includes('4/3 − 1/4 = 16/12 − 3/12 = 13/12'), g15);
      const g20 = all('lim n→∞ (log_4(2n^2+3)-2log_4(4n+5))');
      ok('S170/U03: (4n + 5)² z rachunkiem', g20.includes('(4n + 5)² = (n(4n/n + 5/n))² = n²(4 + 5/n)²'), g20);
      const g58 = all('lim x→-∞ (sqrt(8x^2+x)-sqrt(8x^2-5x))');
      ok('S170/U06: √8 = √(4 · 2) = 2√2 i 2√2 · √2 = 4', g58.includes('√8 = √(4 · 2) = 2√2') && g58.includes('2√2 · √2 = 2 · 2 = 4'), g58);
      const g32 = all('lim n→∞ (∜(n^4+7n^3)-∜(n^4-n^3))');
      ok('S170/U08: iloczyn czynników z n', g32.includes('√(n⁴ + 7n³) · ∜(n⁴ − n³) = n²√(1 + 7/n) · n∜(1 − 1/n) = n³√(1 + 7/n) · ∜(1 − 1/n)'), g32); }
    ok('S136: 8^(2/3) = (∛8)² = 2² = 4 pod krokiem', S.run('lim x→3 (x^2-8x+15)/(∛(3x-1)-2)').explain.methods.some(m => m.steps.some(x => plain(x.math).includes('\n8^(2/3) = (∛8)² = 2² = 4'))));
    ok('sposoby: ∛ — różnica sześcianów, nie sprzężenie', names('lim x→3 (x^2-8x+15)/(∛(3x-1)-2)')[0] === 'Różnica sześcianów', names('lim x→3 (x^2-8x+15)/(∛(3x-1)-2)'));
    ok('sposoby: bez symbolu nieoznaczonego — jeden sposób, bez przełącznika', names('lim x→2 (x+1)/(x+3)').length === 0);
    // etap 1 sposobów (spec 2026-11-23-sposoby-design.md): 1^∞ — wzór skrócony, ∞/∞ — de l'Hospital
    const end = st => st[st.length - 1];
    const E = 'lim n→∞ ((3n^2+4n+1)/(3n^2-2n+5))^(4n+3)';
    ok('sposoby: 1^∞ — dorabianie jedynki i wzór skrócony', JSON.stringify(names(E)) === JSON.stringify(['Dorabianie jedynki', 'Wzór skrócony']), names(E));
    const me = run(E).explain.methods;
    ok('sposoby: 1^∞ — ten sam wynik e⁸, wzór skrócony krótszy i z dymkiem', !!me && end(me[1].steps).math === end(me[0].steps).math && /e⁸ ≈ 2980,96$/.test(end(me[1].steps).math)
        && me[1].steps.length < me[0].steps.length && me[1].steps.some(x => x.formula && x.formula.id === 'e-skrocony' && /⟦/.test(x.math)), me && me[1].steps);
    ok('sposoby: 1^∞ przy (1 − 1/n)^n też ma wzór skrócony', names('lim n→∞ (1-1/n)^n').includes('Wzór skrócony'), names('lim n→∞ (1-1/n)^n'));
    ok('sposoby: wzór skrócony ma here „f = …, g = …”', ['lim n→∞ (1-1/n)^n', 'lim n→∞ ((n+4)/n)^(n+5)', 'lim n→∞ (1+2/n)^n'].every(q => {
        const st = run(q).explain.methods[1].steps.find(x => x.formula && x.formula.id === 'e-skrocony');
        return st && /^f = .+, g = .+$/.test(st.formula.here || '');
    }), run('lim n→∞ (1+2/n)^n').explain.methods[1].steps[1].formula);
    // ciąg (n): bez de l'Hospitala — po n się nie różniczkuje (trzeba by Heinego); dla funkcji (x) tak
    ok('sposoby: ∞/∞ dla ciągu — jeden sposób', names('lim n→∞ (2n+1)/(6n+5)').length === 0 && names('lim n→∞ (2n^2+3)/(n^2-1)').length === 0, names('lim n→∞ (2n^2+3)/(n^2-1)'));
    const D = 'lim x→∞ (2x+1)/(6x+5)';
    ok('sposoby: ∞/∞ — najwyższa potęga i de l\'Hospital', JSON.stringify(names(D)) === JSON.stringify(['Najwyższa potęga', "de l'Hospital"]), names(D));
    const md = run(D).explain.methods;
    const cosx = run('lim x→0+ (cos(x))^(1/x^2)').explain.methods;
    const sk = cosx && cosx[1].steps.find(x => x.formula && x.formula.id === 'e-skrocony');
    ok('sposoby: ułamek przy mnożeniu w nawiasie (1/x²) · (…)', !!sk && /^⟦\(1\/x²\) · /.test(sk.math), sk && sk.math);
    ok('sposoby: ∞/∞ — ten sam wynik', !!md && end(md[1].steps).math === end(md[0].steps).math, md && md.map(m => end(m.steps).math));
    ok('sposoby: znana granica sin(3x)/x też ma de l\'Hospitala', names('lim x→0 sin(3x)/x').length === 2, names('lim x→0 sin(3x)/x'));
}

// ── Partia 1 (spec 2026-11-24-przeglad-skokow): podstawienie z rachunkiem ──
{
    const steps = q => { const r = S.run(q); if (!r || !r.explain) return []; const h = (r.explain.methods || []).find(m => [m.variant, m.label].includes('Schemat Hornera')); return h ? h.steps : r.explain.steps; };
    const sub = (st, v) => st.find(x => new RegExp('^Podstawiamy ' + v + ' = ').test(x.label));
    const s1 = sub(steps('lim x→2 (x^4-13x^2+36)/(x^3-2x^2+x-2)'), 'x');
    ok('P1: wstawione liczby', !!s1 && /\(2³ \+ 2 ?· ?2² − 9 ?· ?2 − 18\)\/\(2² \+ 1\)/.test(s1.math), s1 && s1.math);
    ok('P1: wartości wyrazów', !!s1 && s1.math.includes('(8 + 8 − 18 − 18)/(4 + 1)') && /−20\/5 = −4$/.test(s1.math), s1 && s1.math);
    const s2 = sub(steps('lim x→-1 (x^3+1)/(x+1)'), 'x');
    ok('P1: ujemny punkt w nawiasie', !!s2 && s2.math.includes('(−1)²') && s2.math.includes('− (−1)') && /= 3$/.test(s2.math), s2 && s2.math);
    const s3 = sub(steps('lim x→0,5 (3x^2+3x)/(x+1)'), 'x');
    ok('P1: punkt ułamkowy w nawiasie', !!s3 && /\(1\/2\)/.test(s3.math) && /= 3\/2$/.test(s3.math), s3 && s3.math);
    const hop = S.run('lim x→0 sin(3x)/x').explain.methods.find(m => /Hospital/.test(m.label));
    const s4 = hop && sub(hop.steps, 'x');
    ok('P1: funkcja — wstawione 0 przed wartością', !!s4 && /3 ?· ?0/.test(s4.math) && /= 3$/.test(s4.math), s4 && s4.math);
    // bramka: każdy krok „Podstawiamy x = a” w zestawie i ściądze — po pierwszym „=” bez zmiennej, z rachunkiem
    const bad = [];
    for (const z of ZESTAW) {
        const r = S.run(z.input); if (!r || !r.explain) continue;
        for (const m of r.explain.methods || [r.explain]) for (const st of m.steps) {
            const mm = /^Podstawiamy (\w) = /.exec(st.label); if (!mm) continue;
            const rhs = st.math.split(' = ').slice(1);
            const body = st.math.split(' = ')[0].replace(/^lim\([^)]*\) /, '');
            if (!rhs.length || new RegExp('(^|[^a-z])' + mm[1] + '([^a-z]|$)').test(rhs[0]) || (rhs.length < 2 && body !== mm[1])) bad.push(z.input + ' :: ' + st.math); // sam wynik bez rachunku = skok
        }
    }
    // poprawki z przeglądu: ujemne liczby w nawiasach, pierwiastki policzone w kroku wartości
    const bare = [];
    for (const z of ZESTAW) {
        const r = S.run(z.input); if (!r || !r.explain) continue;
        for (const m of r.explain.methods || [r.explain]) for (const st of m.steps) {
            if (!/^Podstawiamy (\w) = /.test(st.label)) continue;
            if (st.math.split(' = ').slice(1).some(x => /[·\/^] ?−|− −|−−/.test(x))) bare.push(z.input + ' :: ' + st.math);
        }
    }
    ok('P1: bramka — bez gołych liczb ujemnych po · / ^', bare.length === 0, bare.slice(0, 5));
    const allSub = z => { const r = S.run(z); return [].concat(...(r.explain.methods || [r.explain]).map(m => m.steps)).filter(x => /^Podstawiamy/.test(x.label)).map(x => x.math); };
    ok('P1: nawias przy ujemnym czynniku i mianowniku', allSub('lim x→-2 (x^3-x+6)/(sqrt(x^4-12)+x)').some(m => m.includes('11/(−7)')), allSub('lim x→-2 (x^3-x+6)/(sqrt(x^4-12)+x)'));
    ok('P1: pierwiastki policzone', allSub('lim x→3 (x+3)/(5(sqrt(x+1)+2))').some(m => m.includes('(3 + 3)/(5 · (√4 + 2)) = (3 + 3)/(5 · (2 + 2)) = 6/(5 · 4) = 6/20 = 3/10')), allSub('lim x→3 (x+3)/(5(sqrt(x+1)+2))'));
    ok('P1: iloczyn sum jako liczb przed pomnożeniem', allSub('lim x→1 (∜(x+15)-2)/(x^2-5x+4)').some(m => m.includes('32 · (−3)')), allSub('lim x→1 (∜(x+15)-2)/(x^2-5x+4)'));
    ok('P1: iloczyn sum — 12 · (−2)', allSub('lim x→3 (x^2-8x+15)/(∛(3x-1)-2)').some(m => m.includes('12 · (−2)')), allSub('lim x→3 (x^2-8x+15)/(∛(3x-1)-2)'));
    ok('P1: pierwiastek 4. stopnia i potęga ułamkowa policzone', allSub('lim x→1 (∜(x+15)-2)/(x^2-5x+4)').some(m => m.includes('(16^(3/4) + 2 · √16 + 4 · ∜16 + 8)') && m.includes('(8 + 8 + 8 + 8)')), allSub('lim x→1 (∜(x+15)-2)/(x^2-5x+4)'));
    ok('P1: bramka — każde „Podstawiamy” z rachunkiem', bad.length === 0, bad.slice(0, 5));
}

// ── Rozkład szkolny w granicy 0/0 (zad. 4): domyślnie jak w szkole, Horner jako osobny sposób ──
{
    const meth = (q, label) => { const m = S.run(q).explain.methods || []; return (m.find(x => [x.variant, x.label].includes(label)) || {}).steps || []; };
    const ids = st => st.map(x => x.formula && x.formula.id).filter(Boolean);
    const endsWith = (st, v) => st.length && new RegExp('= ' + v + '$').test(st[st.length - 1].math);
    const Q1 = 'lim x→2 (x^2-4)/(x^2-5x+6)';
    const r1 = meth(Q1, 'Rozkład na czynniki'), h1 = meth(Q1, 'Schemat Hornera');
    ok('SZK: różnica kwadratów i Viète w rozkładzie', ids(r1).includes('roznica-kwadratow') && ids(r1).includes('wzory-viete'), r1.map(x => x.label));
    ok('SZK: rozkład bez kroku Hornera', r1.length > 0 && !r1.some(x => x.label === 'Dzielimy schematem Hornera'), r1.map(x => x.label));
    ok('SZK: sposób Schemat Hornera z tabelkami', h1.some(x => x.label === 'Dzielimy schematem Hornera' && Array.isArray(x.horner) && x.horner.length), h1.map(x => x.label));
    ok('SZK: strona podpisana (licznik/mianownik)', r1.some(x => / w liczniku$/.test(x.label)) && r1.some(x => / w mianowniku$/.test(x.label)), r1.map(x => x.label));
    ok('SZK: wynik −4 we wszystkich sposobach', (S.run(Q1).explain.methods || []).length === 3 && S.run(Q1).explain.methods.every(m => endsWith(m.steps, '−4')), (S.run(Q1).explain.methods || []).map(m => m.label));
    const Q2 = 'lim x→2 (x^4-13x^2+36)/(x^3-2x^2+x-2)', r2 = meth(Q2, 'Rozkład na czynniki');
    ok('SZK: podstawienie t i grupowanie', ids(r2).includes('podstawienie-t') && ids(r2).includes('grupowanie-wyrazow'), ids(r2));
    ok('SZK: x⁴ wynik −4', endsWith(r2, '−4') && S.run(Q2).text === '−4', r2.length && r2[r2.length - 1].math);
    const Q3 = 'lim x→1 (x^3-3x+2)/(x^2-2x+1)', m3 = S.run(Q3).explain.methods || [];
    ok('SZK: pierwiastek podwójny — wynik 3 w każdym sposobie', m3.length >= 2 && m3.every(m => endsWith(m.steps, '3')), m3.map(m => m.label));
    // poprawki z przeglądu: zapis z czynników szkolnych, podstawienie do postaci iloczynowej, Horner gdy szkolny się poddaje
    const fac = st => (st.find(x => x.label === 'Rozkładamy na czynniki') || {}).math || '';
    const labs = st => st.map(x => x.label);
    const r5 = meth('lim x→0.5 (2x^2+x-1)/(4x^2-1)', 'Rozkład na czynniki');
    ok('SZK2: nawiasy szkolne (2x − 1)', fac(r5).includes('(2x − 1)(x + 1)/((2x − 1)(2x + 1))') && labs(r5).includes('Skracamy (2x − 1)'), r5.map(x => x.label + ': ' + x.math));
    const r3 = meth(Q3, 'Rozkład na czynniki');
    ok('SZK2: potęgi jak w „Składam całość”, skracamy (x − 1)²', fac(r3).includes('(x − 1)²(x + 2)/(x − 1)²') && labs(r3).includes('Skracamy (x − 1)²'), r3.map(x => x.label + ': ' + x.math));
    ok('SZK2: x = 1 znane z 0/0 — bez szukania pierwiastka', !labs(r3).some(l => /^Szukam pierwiastka/.test(l)), labs(r3));
    ok('SZK2: x⁴ — kolejność nawiasów jak w liczniku', fac(r2).includes('(x − 2)(x + 2)(x − 3)(x + 3)/((x − 2)(x² + 1))'), fac(r2));
    const sub2 = (r2.find(x => /^Podstawiamy/.test(x.label)) || {}).math || '';
    ok('SZK2: podstawienie do postaci iloczynowej, bez wymnażania', sub2.includes('(2 + 2)') && sub2.includes('(2 − 3)') && !r2.some(x => x.math.includes('x³ + 2x² − 9x − 18')) && /= −4$/.test(sub2), sub2);
    const r6 = meth('lim x→1 (x^5-1)/(x-1)', 'Rozkład na czynniki');
    ok('SZK2: szkolny się poddaje — Horner dla licznika', r6.some(x => / w liczniku$/.test(x.label) && Array.isArray(x.horner) && x.horner.length === 1), labs(r6));
    ok('SZK2: x⁵ − 1 wynik 5', endsWith(r6, '5'), r6.length && r6[r6.length - 1].math);
    // przegląd 2: liczba przed ułamkiem po skróceniu nie skleja się z „1”, ułamek przed iloczynem w nawiasie
    const sk = (q, m) => (meth(q, m).find(x => /^Skracamy/.test(x.label)) || {}).math || '';
    ok('SZK3: 3/(x + 2), nie 31/(x + 2)', sk('lim x→2 (3x-6)/(x^2-4)', 'Rozkład na czynniki') === 'lim(x→2) 3/(x + 2)', sk('lim x→2 (3x-6)/(x^2-4)', 'Rozkład na czynniki'));
    const pl = (meth('lim x→2 (3x-6)/(x^2-4)', 'Rozkład na czynniki').find(x => /^Podstawiamy/.test(x.label)) || {}).math || '';
    ok('SZK3: podstawienie 3/(2 + 2) = 3/4', pl.includes('3/(2 + 2) = 3/4'), pl);
    ok('SZK3: 2/(x + 3)', sk('lim x→3 (2x-6)/(x^2-9)', 'Rozkład na czynniki') === 'lim(x→3) 2/(x + 3)', sk('lim x→3 (2x-6)/(x^2-9)', 'Rozkład na czynniki'));
    const fr = ['Rozkład na czynniki', 'Schemat Hornera'].map(m => (meth('lim x→3 (x^2-9)/(2x-6)', m).find(x => x.label === 'Rozkładamy na czynniki') || {}).math || '');
    ok('SZK3: ułamek przed iloczynem w nawiasie (1/2)(x − 3)', fr.every(x => x.includes('(1/2)(x − 3)')), fr);
    ok('SZK3: Horner równy szkolnemu (x⁵ − 1) — bez osobnego sposobu', !(S.run('lim x→1 (x^5-1)/(x-1)').explain.methods || []).some(m => [m.variant, m.label].includes('Schemat Hornera')), (S.run('lim x→1 (x^5-1)/(x-1)').explain.methods || []).map(m => m.label));
    // bramka: po „lim(…) ” liczba sklejona z „1/(” (31/(…)) w zestawie i zadaniach bramki kroków; wartość po skróceniu = wynik
    const glued = [], wrong = [];
    for (const q of ZESTAW.map(z => z.input).concat(require('../scripts/steps-check/queries.js').filter(q => /^lim /.test(q)))) {
        const r = S.run(q); if (!r || !r.explain) continue;
        for (const m of r.explain.methods || [r.explain]) for (const st of m.steps) {
            if (/^lim\([^)]*\) −?\(?\d+1\/\(/.test(st.math) && /^(Rozkładamy|Skracamy|Podstawiamy)/.test(st.label)) glued.push(q + ' :: ' + st.math);
            // [EN] skracanie bywa łańcuchem lim … = lim … (S168) — każde ogniwo ma tę samą granicę
            for (const part of /^Skracamy \(/.test(st.label) ? st.math.split('\n')[0].split(/ = (?=lim\()/) : []) {
                const hd = /^lim\((\w)→([^)]*)\) (.*)$/.exec(part), rr = hd && S.run('lim ' + hd[1] + '→' + hd[2] + ' ' + hd[3]);
                if (hd && (!rr || rr.text !== r.text)) wrong.push(q + ' :: ' + part);
            }
        }
    }
    ok('SZK3: bramka — bez sklejonego „<liczba>1/(”', glued.length === 0, glued.slice(0, 5));
    ok('SZK3: bramka — granica po skróceniu = wynik', wrong.length === 0, wrong.slice(0, 5));
}

// ── Partia 1: Horner w granicy (sposób „Schemat Hornera”) ──
{
    const steps = q => { const ex = S.run(q).explain; return ((ex.methods || []).find(m => [m.variant, m.label].includes('Schemat Hornera')) || { steps: [] }).steps; };
    const st = steps('lim x→2 (x^4-13x^2+36)/(x^3-2x^2+x-2)');
    const i = st.findIndex(x => x.label === 'Rozkładamy na czynniki');
    const h = st[i - 1];
    ok('P1H: krok Hornera tuż przed rozkładem', !!h && h.label === 'Dzielimy schematem Hornera' && h.formula && h.formula.id === 'schemat-hornera', st.map(x => x.label));
    ok('P1H: dwie tabelki, licznik i mianownik', !!h && Array.isArray(h.horner) && h.horner.map(x => x.name).join() === 'licznik,mianownik', h && h.horner);
    ok('P1H: licznik 1 0 −13 0 36 przez 2', !!h && JSON.stringify(h.horner[0].top) === JSON.stringify(['1', '0', '−13', '0', '36']) && JSON.stringify(h.horner[0].bot) === JSON.stringify(['1', '2', '−9', '−18', '0']) && h.horner[0].r === '2', h && h.horner[0]);
    ok('P1H: zapis dzielenia', !!h && h.math.includes('(x⁴ − 13x² + 36) : (x − 2)⟧ = x³ + 2x² − 9x − 18') && h.math.includes('(x³ − 2x² + x − 2) : (x − 2)⟧ = x² + 1'), h && h.math);
    const d = steps('lim x→1 (x^3-3x+2)/(x^2-2x+1)');
    const hd = d[d.findIndex(x => x.label === 'Rozkładamy na czynniki') - 1];
    ok('P1H: pierwiastek podwójny — bez dzielenia (x − 1) : (x − 1)', !!hd && hd.horner.length === 3 && hd.horner.map(x => x.name).join() === 'licznik,licznik,mianownik', hd && hd.horner);
    ok('P1H: wynik bez zmian', /= 3$/.test(d[d.length - 1].math), d[d.length - 1].math);
    // S18: dymek Hornera niesie rachunek pierwszej tabelki
    const hh = h && h.formula && h.formula.here || '';
    ok('S18: Horner w granicy — r, rachunek i reszta', typeof hh === 'string' && hh.includes('r = 2') && hh.includes('0 + 2 · 1 = 2') && hh.includes('reszta 0'), hh);
    ok('S18: dwie tabelki — każdy ciąg z nazwą', hh.includes('licznik: r = 2') && hh.includes('mianownik: r = 2') && hh.indexOf('licznik: r = 2') < hh.indexOf('mianownik: r = 2'), hh);
    // FF5: pierwszy współczynnik spisany w dół widać na początku ciągu
    ok('FF5: pierwszy współczynnik po r', /^licznik: r = 2: 1, /.test(hh) && /mianownik: r = 2: \d+, /.test(hh), hh);
    const dd = steps('lim x→1 (x^3-3x+2)/(x^2-2x+1)').find(x => x.label === 'Dzielimy schematem Hornera');
    const dh = dd && dd.formula.here || '';
    ok('S18: pierwiastek podwójny — trzy ciągi z nazwami', (dh.match(/licznik: r = 1: /g) || []).length === 2 && dh.includes('mianownik: r = 1'), dh);
    const hm = steps('lim x→-1 (x^3+1)/(x+1)').find(x => x.label === 'Dzielimy schematem Hornera');
    ok('S18: Horner w granicy — ujemne r w nawiasie', !!hm && typeof hm.formula.here === 'string' && hm.formula.here.includes('(−1) · 1'), hm && hm.formula.here);
    // bramka: każdy „Rozkładamy na czynniki” w zestawie ma tuż przed sobą krok z tabelkami, reszta 0
    const bad = [];
    for (const z of ZESTAW) {
        const r = S.run(z.input); if (!r || !r.explain) continue;
        for (const m of (r.explain.methods || []).filter(x => [x.variant, x.label].includes('Schemat Hornera'))) m.steps.forEach((s, k) => {
            if (s.label !== 'Rozkładamy na czynniki') return;
            const p = m.steps[k - 1];
            if (!p || !Array.isArray(p.horner) || !p.horner.length || p.horner.some(t => t.bot[t.bot.length - 1] !== '0')) bad.push(z.input);
        });
    }
    ok('P1H: bramka — każdy rozkład w sposobie Hornera ma Hornera', bad.length === 0, bad);
}

// ── Poprawki końcowego przeglądu: sumy z iloczynami, wykładnik, nawiasy ──
{
    const allSub = z => { const r = S.run(z); return [].concat(...(r.explain.methods || [r.explain]).map(m => m.steps)).filter(x => /^Podstawiamy/.test(x.label)).map(x => x.math); };
    const has = (q, frag) => { const a = allSub(q); ok('FIX: ' + q + ' ∋ ' + frag, a.some(m => m.includes(frag)), a); };
    has('lim x→2 (x-1)^2*(x+3)+1', '5 · 1² + 1');
    has('lim x→2 (x-1)^2*(x+3)+1', '5 + 1');
    has('lim x→-2 7-(x+1)(x-3)', '7 − (−1) · (−5)');
    has('lim x→-2 7-(x+1)(x-3)', '7 − 5');
    has('lim x→-1 2-(x-1)/(x+2)', '2 − (−2)/1');
    for (const q of ['lim x→-1 2^x', 'lim x→-1 e^x']) { const a = allSub(q); ok('FIX: wykładnik bez podwójnych nawiasów ' + q, a.length > 0 && a.every(m => !m.includes('((−1))')) && a.some(m => m.includes('^(−1)')), a); }
    const b = allSub('lim x→-2 x/(x-1)'); ok('FIX: bez kroku samych nawiasów', b.length > 0 && b.every(m => !m.includes(' = −2/(−3)')), b);
}

// ── S11: skąd 0/0 w kroku 1 ──
{
    const st = q => { const r = S.run(q); return [].concat(...(r.explain.methods || [r.explain]).map(m => m.steps)); };
    const s1 = st('lim x→4 (x^2-6x+8)/(3x^2-10x-8)')[0];
    const l2 = s1.math.split('\n').slice(1).join('\n');
    ok('S11: licznik podstawiony', l2.includes('4² − 6 · 4 + 8 = ') && /= 0\n/.test(l2), s1.math);
    ok('S11: mianownik podstawiony', l2.includes('3 · 4² − 10 · 4 − 8') , s1.math);
    ok('S11: here niepusty', !!(s1.formula && s1.formula.here && /0\/0|licznik/.test(s1.formula.here)), s1.formula);
    ok('S11: symbol nadal w pierwszej linii', /\[⟦0\/0⟧\]/.test(s1.math.split('\n')[0]), s1.math);
    { const m = st('lim n→∞ (2n+1)/(6n+5)')[0].math; // przy ∞ nie wstawiamy ∞ jak liczby — tylko granice licznika i mianownika
      ok('S11: przy ∞ granice licznika i mianownika, bez wstawiania ∞', m.split('\n').slice(1).join('|') === 'lim(n→∞) (2n + 1) = +∞|lim(n→∞) (6n + 5) = +∞' && !/2 · ∞|∞ \+/.test(m), m); }
}

// ── Poprawki końcowe (final-fixes 1, 4) ──
{
    // [EN] 1: ułamek w liczniku/mianowniku — podstawienie „skąd 0/0” nie może wywrócić całego zadania (wyniki z main)
    ok('FF1: ułamek w liczniku (x→1)', text('lim x→1 ((x^2-1)/(x-1))/(x-1)') === 'granica nie istnieje', text('lim x→1 ((x^2-1)/(x-1))/(x-1)'));
    ok('FF1: sin(x)/x w liczniku', text('lim x→0 (sin(x)/x)/x') === 'granica nie istnieje', text('lim x→0 (sin(x)/x)/x'));
    ok('FF1: sin(x)/x w mianowniku', text('lim x→0 x/(sin(x)/x)') === '0', text('lim x→0 x/(sin(x)/x)'));
    // [EN] 4: sama zmienna podstawiona to nie gołe „0”, tylko „x = 0”
    const m4 = S.run('lim x→0 sin(x)/x').explain;
    const f4 = (m4.methods ? m4.methods[0].steps : m4.steps)[0].math.split('\n');
    ok('FF4: mianownik x = 0', f4.includes('x = 0') && !f4.slice(1).includes('0'), f4);
    // [EN] 3: wykładnik równy aₙ — bez trywialnej linii n = n · 1
    const e3 = S.run('lim n→∞ (1+1/n)^n').explain.steps.find(x => /^Zapisujemy podstawę/.test(x.label)).math;
    ok('FF3: bez n = n · 1', !/· 1$/m.test(e3) && !e3.includes('n = n'), e3);
}

// Horner w punktach połówkowych: liczba przed nawiasami, nawiasy zebrane w potęgę, bez sklejania liczb
{
    const meth2 = (q, m) => ((S.run(q).explain.methods || []).find(x => [x.variant, x.label].includes(m)) || { steps: [] }).steps;
    const fac2 = q => (meth2(q, 'Schemat Hornera').find(x => x.label === 'Rozkładamy na czynniki') || {}).math || '';
    ok('FX6: 4(x − 1/2)²/(2x(x − 1/2))', fac2('lim x→0.5 (4x^2-4x+1)/(2x^2-x)') === 'lim(x→0,5) 4(x − 1/2)²/(2x(x − 1/2))', fac2('lim x→0.5 (4x^2-4x+1)/(2x^2-x)'));
    ok('FX6/S135: 2x(x + 1/2)/(3 · 2(x + 1/2))', fac2('lim x→-0.5 (2x^2+x)/(6x+3)') === 'lim(x→−0,5) 2x(x + 1/2)/(3 · 2(x + 1/2))', fac2('lim x→-0.5 (2x^2+x)/(6x+3)'));
    ok('FX6: 6(x + 1/2)/((x + 1/2)(4x − 2))', fac2('lim x→-0.5 (6x+3)/(4x^2-1)') === 'lim(x→−0,5) 3 · 2(x + 1/2)/((x + 1/2)(4x − 2)) = lim(x→−0,5) 6(x + 1/2)/((x + 1/2)(4x − 2))', fac2('lim x→-0.5 (6x+3)/(4x^2-1)'));
    // podstawienie: ułamek dzielony przez liczbę w nawiasie, (3/2)/2, nie 3/2/2
    const pod = (meth2('lim x→0.5 (2x^2+x-1)/(4x^2-1)', 'Rozkład na czynniki').find(x => /^Podstawiamy/.test(x.label)) || {}).math || '';
    ok('FX7: (3/2)/2, nie 3/2/2', pod.includes('(3/2)/2') && !/[^(]3\/2\/2/.test(pod), pod);
    const glue = [];
    for (const q of require('../scripts/steps-check/queries.js').filter(q => /^lim /.test(q))) {
        const r = S.run(q); if (!r || !r.explain) continue;
        for (const m of r.explain.methods || [r.explain]) for (const st of m.steps) if (/\d\/\d+\/[\d(]/.test(st.math.replace(/\([^()]*\)/g, '()')) || /\)\d/.test(st.math)) glue.push(q + ' :: ' + st.math);
    }
    ok('FX6/7: w zadaniach granic bez a/b/c i bez „)4”', glue.length === 0, glue);
}

// ── partia 2a-2, zadanie 1: sprzężenie bez skoków (S12, S13, S23, S28) ──
{
    const st = q => S.run(q).explain.steps, sh = x => x.map(y => y.label + ': ' + y.math);
    const at = (q, label) => st(q).find(x => x.label === label);
    const a = at('lim n→∞ (sqrt(2n+5)-sqrt(2n+1))', 'Mnożymy przez sprzężenie');
    ok('2a-2 S12: linia środkowa (a − b)(a + b)/(a + b)', !!a && a.math.includes('(√(2n + 5) − √(2n + 1))(√(2n + 5) + √(2n + 1))/(√(2n + 5) + √(2n + 1))'), a);
    ok('2a-2 S13: licznik uproszczony od razu z redukcją w szczegółach', !!a && a.math.split('\n')[0].endsWith('= (⟪4⟫)/(√(2n + 5) + √(2n + 1))') && a.math.includes('\n↳2 2n + 5 − (2n + 1) = 2n + 5 − 2n − 1 = 4'), a);
    const c = at('lim x→3 (x^2-5x+6)/(sqrt(x+6)-x)', 'Mnożymy przez sprzężenie');
    // [EN] różnica w mianowniku: cały ułamek razy sprzężenie, kolor a² − b² w mianowniku (zrzut Mateusza 2026-11-30)
    ok('2a-2 S23: a = x jak w zapisie, kolor a² − b²', !!c && c.math.includes('(x + √(x + 6))/(⟦x² − (x + 6)⟧)'), c);
    const five = st('lim x→5 (x-5)/(3-sqrt(x+4))');
    ok('2a-2 S28: sprzężenie na całym ułamku i skrócenie (x − 5)', five.some(x => x.label === 'Redukujemy wyrazy podobne w mianowniku' && x.math.endsWith('−(x − 5)(√(x + 4) + 3)/(x − 5)'))
        && five.some(x => x.label === 'Skracamy (x − 5)' && x.math.endsWith('−(√(x + 4) + 3)')), sh(five));
    const q16 = st('lim n→∞ (sqrt(n+5)-sqrt(n+3))/(sqrt(4n+9)-sqrt(4n-7))');
    ok('2a-2 S28: 2/16 = 1/8 jako „Mnożymy ułamki”', q16.some(x => x.label === 'Mnożymy ułamki' && x.math.includes('8(')), sh(q16));
    const f4 = st('lim n→∞ 1/(sqrt(4n+5sqrt(n))-sqrt(4n-3sqrt(n)))'), f4m = f4.find(x => x.label === 'Mnożymy przez sprzężenie');
    ok('sprzężenie w mianowniku: prawdziwe pierwiastki w kolorach (bez liter a, b), bez „dzielimy przez ułamek” i „8(1)”', !!f4m
        && f4m.math.includes('⟪1/(⦃√(4n + 5√n)⦄ − ⦅√(4n − 3√n)⦆)⟫') && f4m.math.includes('1/(⦃√(4n + 5√n)⦄ − ⦅√(4n − 3√n)⦆) · (⦃√(4n + 5√n)⦄ + ⦅√(4n − 3√n)⦆)/(⦃√(4n + 5√n)⦄ + ⦅√(4n − 3√n)⦆)')
        && !f4.some(x => x.label === 'Dzielimy przez ułamek' || /\(1\)/.test(x.math)), sh(f4));
    ok('2a-2: bez „Upraszczamy” po sprzężeniu', !['lim x→5 (x-5)/(3-sqrt(x+4))', 'lim n→∞ 1/(sqrt(n+sqrt(n))-sqrt(n-1))'].some(q => st(q).some(x => x.label === 'Upraszczamy')));
}

// ── wykład AIE, paczka B: n!, ∛ we wzorze na e (podstawienie t = aₙ) i „dwie granice z e” ──
{
    const r1 = S.run('lim n→∞ (1+e/n!)^(n!)');
    ok('AIE: (1 + e/n!)^(n!) = e^e przez t = n!', r1.text === 'e^e' && r1.explain.steps[1].label === 'Podstawiamy t = n!', r1.text);
    ok('AIE: 5/(3 + n!) = 0', text('lim n→∞ 5/(3+n!)') === '0', text('lim n→∞ 5/(3+n!)'));
    ok('AIE: (1 + 1/∛(n + 1))^∛(n + 1) = e', text('lim n→∞ (1+1/∛(n+1))^(∛(n+1))') === 'e', text('lim n→∞ (1+1/∛(n+1))^(∛(n+1))'));
    const ms = (S.run('lim n→∞ ((2n+3)/(2n+11))^n').explain.methods || []).filter(m => m.label === 'Dwie granice z e')[0];
    ok('AIE: sposób „Dwie granice z e” — e^(3/2)/e^(11/2)', !!ms && ms.steps.some(x => /e\^\(3\/2\)\/e\^\(11\/2\) = e\^\(3\/2 − 11\/2\) = e\^\(−4\)/.test(x.math)), ms && ms.steps.map(x => x.math));
    ok('AIE: n!/(n! + 1) = 1 przez t = n!', text('lim n→∞ n!/(n!+1)') === '1', text('lim n→∞ n!/(n!+1)'));
}
// ── partia 2a-2, zadanie 2: wartości częściowe na końcu (S15, S27) ──
{
    const last = q => S.run(q).explain.steps.filter(x => /dążą do 0$/.test(x.label)).pop();
    const m = q => (last(q) || {}).math || '';
    ok('2a-2 S15: √4 = 2 i 4/16 przed 1/4', m('lim n→∞ (sqrt(n+5)-sqrt(n+3))/(sqrt(4n+9)-sqrt(4n-7))').includes('= (2 + 2)/(8(1 + 1)) = 4/(8 · 2) = 4/16 = 1/4'), m('lim n→∞ (sqrt(n+5)-sqrt(n+3))/(sqrt(4n+9)-sqrt(4n-7))'));
    ok('2a-2 S15: 12/(2√3) = 6/√3 = … = 2√3', m('lim n→∞ (sqrt(3n^2+17n)-sqrt(3n^2+5n))').includes('12/(2√3) = (2 · 6)/(2√3) = 6/√3 = 6/√3 · √3/√3 = 6√3/(√3 · √3) = 6√3/3 = 2√3'), m('lim n→∞ (sqrt(3n^2+17n)-sqrt(3n^2+5n))'));
    ok('2a-2 S15: 1/√3 = √3/(√3 · √3) = √3/3', m('lim x→∞ x/sqrt(3x^2+5)').endsWith('1/√3 = 1/√3 · √3/√3 = √3/(√3 · √3) = √3/3'), m('lim x→∞ x/sqrt(3x^2+5)'));
    ok('2a-2 S27: n³/n⁴ = 1/n pokazane', m('lim n→∞ (n^3+4n^2+n+6)/(n^4+3n^3+2n+7)').startsWith('→ n³/n⁴ · (1 + 0 + 0 + 0)/(1 + 0 + 0 + 0)'), m('lim n→∞ (n^3+4n^2+n+6)/(n^4+3n^3+2n+7)'));
    { const st = S.run('lim n→∞ (sqrt(2n+5)-sqrt(2n+1))').explain.steps, sm = st[st.length - 2].math; ok('wykład AIE: po sprzężeniu stała/∞ od razu [4/∞] = 0', sm.endsWith('= [4/∞] = 0') && !st.some(x => /1\/√n ·/.test(x.math)), sm); }
}

// ── partia 2a-2, zadanie 3: spod pierwiastka (S14, S6) ──
{
    const at = (q, re) => S.run(q).explain.steps.find(x => re.test(x.label)) || {};
    ok('2a-2 S14: √(4n² + 3) = √(n²(4 + 3/n²)) = n√(4 + 3/n²)', at('lim n→∞ (4n+1)/(3n+sqrt(4n^2+3)+5)', /^Wyciągamy n spod pierwiastka$/).math === '√(4n² + 3) = √(n²(4 + 3/n²)) = n√(4 + 3/n²)', at('lim n→∞ (4n+1)/(3n+sqrt(4n^2+3)+5)', /^Wyciągamy/));
    ok('2a-2 S14: n√n · √(9 + 7/n³)', (at('lim n→∞ (sqrt(9n^3+7)+2n+3sqrt(n)+1)/(n sqrt(n)+5n+6sqrt(n)+3)', /^Wyciągamy/).math || '').endsWith('= n√n · √(9 + 7/n³)'));
    const m = at('lim n→∞ n(sqrt(4n^2+7)-sqrt(4n^2+2))', /dążą do 0$/).math || '';
    ok('2a-2 S6: √2√2 = 2 policzone przed 5/4', m.includes('√2√2') && m.includes('5/(2 + 2) = 5/4'), m);
}

// ── partia 2a-2, zadanie 4: wspólny mianownik (S7) ──
{
    const st = S.run('lim n→∞ ((n^2+5)/(2n+1)-(2n^2+1)/(4n+5))').explain.steps, by = l => (st.find(x => x.label === l) || {}).math || '';
    ok('2a-2 S7: iloczyny nad wspólnym mianownikiem i od razu uproszczony licznik', by('Sprowadzamy do wspólnego mianownika').split('\n')[0].endsWith('= (⦃(n² + 5)(4n + 5)⦄ − ⦅(2n² + 1)(2n + 1)⦆)/((2n + 1) · (4n + 5)) = (⟪3n² + 18n + 24⟫)/((2n + 1) · (4n + 5))'), st.map(x => x.math));
    ok('2a-2 S7: ułamek z policzonym licznikiem', by('Zapisujemy ułamek z policzonym licznikiem') === 'lim(n→∞) (3n² + 18n + 24)/((2n + 1) · (4n + 5))', st.map(x => x.math));
}
// ── S164 (zrzut Mateusza 2026-11-28): mnożenie nawiasów wyraz po wyrazie, pary w dwóch kolorach (po scaleniu pod wspólnym mianownikiem) ──
{
    const by = (q) => (S.run(q).explain.steps.find(x => x.label === 'Sprowadzamy do wspólnego mianownika') || {}).math || '', q = 'lim n→∞ ((6n^2+1)/(3n+2)-(4n^2+3)/(2n+1))';
    ok('S164: mnożenie wyraz po wyrazie', by(q).includes('↳1 ⦃(6n² + 1)(2n + 1)⦄ = 6n² · 2n + 6n² · 1 + 1 · 2n + 1 · 1 = ⦃12n³ + 6n² + 2n + 1⦄\n↳1 ⦅(4n² + 3)(3n + 2)⦆ = 4n² · 3n + 4n² · 2 + 3 · 3n + 3 · 2 = ⦅12n³ + 8n² + 9n + 6⦆'), by(q));
    ok('S164: odejmowanie z opuszczonym nawiasem', by(q).includes('↳1 ⦃12n³ + 6n² + 2n + 1⦄ − ⦅(12n³ + 8n² + 9n + 6)⦆ = ⦃12n³ + 6n² + 2n + 1⦄ ⦅− 12n³ − 8n² − 9n − 6⦆ = −2n² − 7n − 5'), by(q));
    const r = 'lim x→1 (1/(x-1)-2/(x^2-1))';
    ok('S164: liczba razy nawias, sam mianownik', by(r).includes('↳1 ⦅2(x − 1)⦆ = 2 · x − 2 · 1 = ⦅2x − 2⦆'), by(r));
    ok('S164: znaki przy odejmowaniu nawiasu z minusem', by(r).includes('= ⦃x² − 1⦄ ⦅− 2x + 2⦆'), by(r));
    ok('S164: iloczyny przed łączeniem', by('lim n→∞ ((n-1)/(n+2)-(2n-3)/(n-4))').includes('↳1 ⦃(n − 1)(n − 4)⦄ = n · n − n · 4 − 1 · n + 1 · 4 = n² − 4n − n + 4 = ⦃n² − 5n + 4⦄'), by('lim n→∞ ((n-1)/(n+2)-(2n-3)/(n-4))'));
    ok('S164: jeden wyraz bez nawiasu', by('lim n→∞ (n - n^2/(n+1))').includes('↳1 ⦃n² + n⦄ − ⦅n²⦆ = n') && by('lim n→∞ (n - n^2/(n+1))').split('\n')[0].endsWith('= (⟪n⟫)/(n + 1)'), by('lim n→∞ (n - n^2/(n+1))'));
}
{
}

// ── partia 2a-2, zadanie 5: iloczyn potęg (S8) ──
{
    const st = S.run('lim n→∞ ((2n^2+3)^2(5n+2)^5(n+6))/((4n^3+5)^3(3n+7)^2)').explain.steps.find(x => /z każdego nawiasu$/.test(x.label)) || {};
    const rows = plain(st.math || '').split('\n');
    ok('2a-2 S8: jeden wiersz na licznik i mianownik, potęgi zebrane', rows.includes('(2n² + 3)²(5n + 2)⁵(n + 6) = (n²(2n²/n² + 3/n²))² · (n(5n/n + 2/n))⁵ · n(n/n + 6/n) = (n²(2 + 3/n²))² · (n(5 + 2/n))⁵ · n(1 + 6/n) = n⁴(2 + 3/n²)² · n⁵(5 + 2/n)⁵ · n(1 + 6/n) = n¹⁰(2 + 3/n²)²(5 + 2/n)⁵(1 + 6/n)')
        && rows.length === 2 && !rows.some(r => /^n[⁰-⁹]* · n/.test(r)), rows);
}

// ── partia 2a-2, zadanie 6: trzy pierwiastki (S9) ──
{
    const st = S.run('lim n→∞ (sqrt(n^4+n^3)+sqrt(n^4-n^3)-2n^2)').explain.steps;
    ok('2a-2 S9: (A + B)² rozpisane i −2 wyłączone nazwanym krokiem', st.some(x => x.label === 'Mnożymy przez sprzężenie' && plain(x.math).includes('= (n⁴ + n³) + 2√(n⁸ − n⁶) + (n⁴ − n³) − 4n⁴ = '))
        && st.some(x => x.label === 'Wyłączam liczbę ujemną przed nawias' && x.math.includes('−2(n⁴ − √(n⁸ − n⁶))')) && !st.some(x => x.label === 'Upraszczamy'), st.map(x => x.label));
}

// ── partia 2a-2, zadanie 7: pierwiastki 3. i 4. stopnia (S3, S24) ──
{
    const st = q => S.run(q).explain.steps;
    const c4 = st('lim x→1 (∜(x+15)-2)/(x-1)').find(x => x.label === 'Mnożymy przez sprzężenie') || {};
    ok('2a-2 S24: mnożenie przez a³+a²b+ab²+b³, skracanie w liczniku, a⁴/b⁴ i składniki pod ↳1', (c4.math || '').replace(/[⦃⦄⦅⦆⦇⦈]/g, '').includes('\n↳1 a − b = (a − b)(a³ + a²b + ab² + b³)/(a³ + a²b + ab² + b³) = (a⁴ − b⁴)/(a³ + a²b + ab² + b³)\n↳1 (a − b)(a³ + a²b + ab² + b³) = a⁴ + a³b + a²b² + ab³ − a³b − a²b² − ab³ − b⁴ = a⁴ − b⁴\n↳1 a = ∜(x + 15),  b = 2\n↳1 a⁴ = (∜(x + 15))⁴ = x + 15,  b⁴ = 2⁴ = 16\n↳1 a³ = (∜(x + 15))³ = (x + 15)^(3/4),  a²b = (∜(x + 15))² · 2 = 2√(x + 15),  ab² = ∜(x + 15) · 2² = 4∜(x + 15),  b³ = 2³ = 8')
        && (c4.math || '').includes('⦃a⦄ = ⦃∜(x + 15)⦄,  ⦅b⦆ = ⦅2⦆')
        && !!c4.formula && c4.formula.here === 'a = ⦃∜(x + 15)⦄, b = ⦅2⦆', c4);
    const c3 = st('lim n→∞ (∛(27n^3+7n^2)-∛(27n^3+4n^2))').find(x => x.label === 'Mnożymy przez sprzężenie') || {};
    ok('2a-2 S24: ∛ kolory a/b, wymnożenie licznika i a³/b³ w ↳1 i w dymku', (c3.math || '').includes('⦃∛(27n³ + 7n²)⦄ − ⦅∛(27n³ + 4n²)⦆')
        && (c3.math || '').includes('(⦃a⦄ − ⦅b⦆)(⦃a²⦄ + ⦃a⦄⦅b⦆ + ⦅b²⦆) = ⦃a³⦄ + ⦃a²⦄⦅b⦆ + ⦃a⦄⦅b²⦆ − ⦃a²⦄⦅b⦆ − ⦃a⦄⦅b²⦆ − ⦅b³⦆ = ⦃a³⦄ − ⦅b³⦆')
        && (c3.math || '').includes('⦃a³⦄ = ⦃(∛(27n³ + 7n²))³⦄ = ⦃27n³ + 7n²⦄')
        && (c3.math || '').includes('⦅b³⦆ = ⦅(∛(27n³ + 4n²))³⦆ = ⦅27n³ + 4n²⦆')
        && (c3.math || '').includes('⦃a⦄ = ⦃∛(27n³ + 7n²)⦄,  ⦅b⦆ = ⦅∛(27n³ + 4n²)⦆')
        && (c3.math || '').includes('⦃a²⦄ = ') && (c3.math || '').includes('⦃a⦄⦅b⦆ = ') && (c3.math || '').includes('⦅b²⦆ = ')
        && !!c3.formula && c3.formula.here === 'a = ⦃∛(27n³ + 7n²)⦄, b = ⦅∛(27n³ + 4n²)⦆', c3);
    const c2 = st('lim x→5 (sqrt(x+4)-3)/(x-5)').find(x => x.label === 'Mnożymy przez sprzężenie') || {};
    ok('2a-2 S24: √ pokazuje (√…)² − b² przed uproszczeniem w ↳1', plain(c2.math || '').includes('(√(x + 4) − 3)(√(x + 4) + 3) = (√(x + 4))² − 3² = x + 4 − 9'), c2);
    ok('2a-2 S24: skrócenie (x − 1) nazwane', st('lim x→1 (∜(x+15)-2)/(x-1)').some(x => x.label === 'Skracamy (x − 1)'));
    const last = (st('lim n→∞ (∛(8n^3+5n^2)-∛(8n^3-4n^2))').filter(x => /dążą do 0$/.test(x.label)).pop() || {}).math || '';
    ok('2a-2 S3: ∛4∛16 = ∛64 i 4^(2/3) · 2^(2/3) = 8^(2/3) policzone', last.includes('= 9/(4 + ∛64 + 8^(2/3)) = 9/(4 + 4 + 4) = 9/12 = 3/4'), last);
}

// ── partia 2a-2, zadanie 8: wykładniki ułamkowe (S10) ──
{
    const st = S.run('lim n→∞ (5n+∛(n^4+1)+3∜(n)+2)/(3sqrt(2n^2+7)+2n+6∜(n^5+3)+3sqrt(n)+6)').explain.steps.find(x => /odejmujemy wykładniki$/.test(x.label)) || {};
    const rows = plain(st.math || '').split('\n');
    ok('2a-2 S10: 3∜n/n^(4/3) = 3/n^(13/12) i n^(4/3)/n^(5/4) = n^(1/12)', rows.includes('3n^(1/4)/n^(4/3) = 3/n^(4/3 − 1/4) = 3/n^(13/12)') && rows.includes('n^(4/3)/n^(5/4) = n^(4/3 − 5/4) = n^(1/12)'), rows);
    ok('2a-2 S10: bez kroku przy całkowitych potęgach', !S.run('lim n→∞ (2n+1)/(6n+5)').explain.steps.some(x => /odejmujemy wykładniki$/.test(x.label)));
}

// ── partia 2a-2, zadanie 9: x → −∞ (S32) ──
{
    const st = S.run('lim x→-∞ x/sqrt(3x^2+5)').explain.steps, lab = st.map(x => x.label);
    ok('2a-2 S32: etykieta z czasownikiem, √ i x zapisane przez (−x)', lab.includes('Pilnujemy znaku dla x → −∞')
        && st.some(x => x.math === '√(3x² + 5) = √((−x)²(3 + 5/x²)) = (−x)√(3 + 5/x²)') && st.some(x => x.label === 'Zapisujemy x przez (−x)' && x.math === 'x = −(−x)'), lab);
    const w = require(path.join(__dirname, '..', 'js', 'step-why.js')).whyFor(st[0], 'Granica', { steps: st }, 0);
    ok('2a-2 S32: przy −∞ bez „rosną”', !/rosną/.test(w), w);
}

// ── sposób szkolny (zeszyt Mateusza 2026-11-27): dzielenie przez najwyższą potęgę całego ułamka, [1/0⁺] ──
{
    const m = q => (S.run(q).explain.methods || []).find(x => [x.variant, x.label].includes('Dzielimy przez najwyższą potęgę'));
    const a = m('lim n→∞ (n^4+2n^3+n^2+2)/(3n^3+5n^2+7n+3)');
    ok('szkolny: dodatkowa opcja, domyślny bez zmian', !!a && S.run('lim n→∞ (n^4+2n^3+n^2+2)/(3n^3+5n^2+7n+3)').explain.methods[0].label === 'Najwyższa potęga');
    ok('szkolny: dzielenie przez n⁴ i [1/0⁺] = +∞', !!a && a.steps.some(x => x.label === 'Dzielę licznik i mianownik przez n⁴' && x.math.endsWith('(1 + 2/n + 1/n² + 2/n⁴)/(3/n + 5/n² + 7/n³ + 3/n⁴)'))
        && a.steps.some(x => x.math === '→ (1 + 0 + 0 + 0)/(0 + 0 + 0 + 0) = [1/0⁺] = +∞'), a && a.steps.map(x => x.math));
    const b = m('lim x→∞ (x^3-x)/(2-x^2)');
    ok('szkolny: mianownik ujemny → [1/0⁻] = −∞, zapis jak wpisano', !!b && b.steps.some(x => x.math === '→ (1 − 0)/(0 − 0) = [1/0⁻] = −∞') && b.steps.some(x => x.math.includes('((x³ − x)/x³)/((2 − x²)/x³)')), b && b.steps.map(x => x.math));
    const c = m('lim n→∞ (n^3+4n^2+n+6)/(n^4+3n^3+2n+7)');
    ok('szkolny: wyższa potęga na dole → 0/1 = 0', !!c && c.steps.some(x => x.math === '→ (0 + 0 + 0 + 0)/(1 + 0 + 0 + 0) = 0/1 = 0'));
    ok('szkolny: przy równych potęgach brak (to ten sam rachunek)', !m('lim n→∞ (2n+1)/(6n+5)'));
}

// ── S143: znak mianownika z liczbą tuż obok punktu; granice jednostronne z wyrażeniem ──
{
    const st = S.run('lim x→3 x/(x-3)').explain.steps;
    ok('S143: z lewej 2,99 − 3 = −0,01 < 0', st.some(x => x.label === 'Tuż z lewej, np. x = 2,99' && x.math === '2,99 − 3 = −0,01 < 0'), st.map(x => x.math));
    ok('S143: z prawej 3,01 − 3 = 0,01 > 0', st.some(x => x.label === 'Tuż z prawej, np. x = 3,01' && x.math === '3,01 − 3 = 0,01 > 0'));
    ok('S143: różne granice z wyrażeniem', st.some(x => x.math === 'lim(x→3⁻) x/(x − 3) = −∞,  lim(x→3⁺) x/(x − 3) = +∞'));
    const pr = q => S.run(q).explain.steps.filter(x => /^Tuż z/.test(x.label)).map(x => x.math).join(' | ');
    ok('S143: 3x → 3 · 0,99 (było 30,99)', pr('lim x→1 1/(x^2-3x+2)') === '0,99² − 3 · 0,99 + 2 = 0,0101 > 0 | 1,01² − 3 · 1,01 + 2 = −0,0099 < 0', pr('lim x→1 1/(x^2-3x+2)'));
    ok('S143: liczba ujemna w nawiasie', pr('lim x→-2 1/(x^2+2x)') === '(−2,01)² + 2 · (−2,01) = 0,0201 > 0 | (−1,99)² + 2 · (−1,99) = −0,0199 < 0', pr('lim x→-2 1/(x^2+2x)'));
    ok('S143: wartość zaokrąglona z ≈', pr('lim x→4 1/(sqrt(x)-2)') === '√3,99 − 2 ≈ −0,002502 < 0 | √4,01 − 2 ≈ 0,002498 > 0', pr('lim x→4 1/(sqrt(x)-2)'));
    ok('S143: bez zapisu 1e-10', pr('lim x→100 1/(x-100)^5') === '(99,99 − 100)⁵ = −0,0000000001 < 0 | (100,01 − 100)⁵ = 0,0000000001 > 0', pr('lim x→100 1/(x-100)^5'));
    ok('S143: cos bez podwójnego nawiasu', pr('lim x→0 1/(1-cos(x))').startsWith('cos(−0,01) − 1 ≈ −0,00005 < 0'), pr('lim x→0 1/(1-cos(x))'));
    ok('S143: punkt 0,07 (silnik liczy na 100x − 7)', pr('lim x→0.07 1/(x-0.07)').startsWith('100 · 0,06 − 7 = −1 < 0'), pr('lim x→0.07 1/(x-0.07)'));
    const z = S.run('lim x→0 1/x').explain.steps;
    ok('S143: 1/x bez zbędnego „x =”', z.some(x => x.label === 'Tuż z lewej, np. x = −0,01' && x.math === '−0,01 < 0'), z.map(x => x.math));
}

{
    const a = S.run('lim n→∞ (log_2(8n+1)-log_2(n+6))').explain.steps, b = S.run('lim n→∞ (log_4(2n^2+3)-2log_4(4n+5))').explain.steps;
    ok('S143: zapowiedź granicy pod logarytmem', a.some(x => x.label === 'Liczymy osobno granicę wyrażenia pod logarytmem' && x.math === 'lim(n→∞) (8n + 1)/(n + 6)'), a.map(x => x.label + ': ' + x.math));
    ok('S142: log₂(8) = log₂(2³) = 3', a.some(x => x.math === '→ log₂(8) = log₂(2³) = 3'));
    ok('S142: granica 1 pod logarytmem', S.run('lim n→∞ (log_2(n+1)-log_2(n+6))').explain.steps.some(x => x.math === '→ log₂(1) = log₂(2⁰) = 0'));
    ok('S142: ln(1) = 0', S.run('lim n→∞ (ln(2n+1)-ln(2n+6))').explain.steps.some(x => x.math === '→ ln(1) = 0'));
    ok('S142: log₄(1/8) = log₄(4^(−3/2))', b.some(x => x.math === '→ log₄(1/8) = ⟪log₄(4^(−3/2))⟫ = −3/2\n↳1 1/8 = 2^(−3)\n↳1 4^x = (2²)^x = 2^(2x),  2x = −3,  x = −3/2\n↳1 1/8 = 4^(−3/2)'), b.map(x => x.math));
}
{
    const W = require(path.join(__dirname, '..', 'js', 'step-why.js'));
    const whys = q => { const e = S.run(q).explain; return e.steps.map((x, i) => /^Granica jednostronna/.test(x.label) ? W.whyFor(x, 'Granica', e, i) : '').filter(Boolean); };
    const w = whys('lim x→3 x/(x-3)');
    ok('S156: „dlaczego” zależne od znaku', /różne znaki/.test(w[0]) && /−∞/.test(w[0]) && /ten sam znak/.test(w[1]) && /\+∞/.test(w[1]) && !w.some(t => /rośnie bez końca/.test(t)), w);
    ok('S157: równe granice jednostronne mają swój krok', S.run('lim x→0 1/x^2').explain.steps.some(x => x.label === 'Granice jednostronne są równe' && x.math === 'lim(x→0⁻) 1/x² = +∞,  lim(x→0⁺) 1/x² = +∞'));
}
// ── S137, S138, S159 ──
{
    const W = require(path.join(__dirname, '..', 'js', 'step-why.js'));
    const st = q => S.run(q).explain.methods ? S.run(q).explain.methods.flatMap(m => m.steps) : S.run(q).explain.steps, ms = q => st(q).flatMap(x => plain(x.math).split('\n').map(l => l.replace(/^↳\d+ /, ''))); // [EN] linie szczegółów (↳) liczą się tak samo
    const why = q => {
        const steps = st(q);
        const i = steps.findIndex(x => x.label === 'Redukujemy wyrazy podobne w liczniku');
        if (i >= 0) return W.whyFor(steps[i], 'Granica', { steps }, i);
        const conj = steps.find(x => x.label === 'Mnożymy przez sprzężenie' && x.math.includes('\n↳2 '));
        const red = conj ? conj.math.split('\n').filter(l => l.startsWith('↳2 ')).map(l => l.slice(3)).join('\n') : '';
        return W.whyFor({ label: 'Redukujemy wyrazy podobne w liczniku', math: red }, 'Granica', { steps }, 0);
    };
    const a = 'lim n→∞ (sqrt(n^2+9n)-sqrt(n^2+n))', c3 = 'lim n→∞ (∛(n^3+8n^2)-∛(n^3+2n^2))';
    ok('S138: nawias po minusie opuszczony', ms(a).includes('n² + 9n − (n² + n) = n² + 9n − n² − n = 8n'), ms(a));
    ok('S138: „dlaczego” o nawiasie', /zmieniają się znaki/.test(why(a)), why(a));
    ok('S138: pierwiastek zostaje', /zostaje pod pierwiastkiem/.test(why('lim n→∞ (sqrt(n^4+n^3)+sqrt(n^4-n^3)-2n^2)')), why('lim n→∞ (sqrt(n^4+n^3)+sqrt(n^4-n^3)-2n^2)'));
    ok('S138: samo odejmowanie liczby', /odejmowanie/.test(why('lim x→5 (sqrt(x+4)-3)/(x-5)')) && ms('lim x→5 (sqrt(x+4)-3)/(x-5)').includes('x + 4 − 9 = x − 5'), why('lim x→5 (sqrt(x+4)-3)/(x-5)'));
    ok('S137: iloczyn pod ∛ rozpisany', ms(c3).includes('ab = ∛((n³ + 8n²)(n³ + 2n²)) = ∛(n⁶ + 2n⁵ + 8n⁵ + 16n⁴) = ∛(n⁶ + 10n⁵ + 16n⁴)'), ms(c3));
    ok('S137: n² z potęgi 2/3', ms(c3).includes('(n³ + 8n²)^(2/3) = (n³(1 + 8/n))^(2/3) = (n³)^(2/3) · (1 + 8/n)^(2/3) = n²(1 + 8/n)^(2/3)'), ms(c3));
    ok('S159: bez podwójnych nawiasów', !ms('lim n→∞ (ln(2n+1)-ln(2n+6))').some(m => m.includes('((1 + 3/n))')) && ms('lim n→∞ (ln(2n+1)-ln(2n+6))').includes('lim(n→∞) n(2 + 1/n)/(2n(1 + 3/n))'), ms('lim n→∞ (ln(2n+1)-ln(2n+6))'));
}
// ── S135, S142 ──
{
    const E = q => S.run(q).explain, all = q => (E(q).methods || [{ steps: E(q).steps }]).flatMap(m => m.steps).flatMap(x => plain(x.math).split('\n'));
    const h = all('lim x→0 (x - sin(x))/x^3');
    ok('S135: po pochodnych znowu 0/0 z rachunkiem', h.includes('1 − cos(0) = 1 − 1 = 0') && h.includes('3 · 0² = 0'), h);
    ok('S135: bez dwóch takich samych sposobów', !E('lim x→0 (x - sin(x))/x^3').methods, (E('lim x→0 (x - sin(x))/x^3').methods || []).map(m => m.label));
    ok('S135: wielomiany po pochodnych', all('lim x→-1 (3x^3+8x^2+7x+2)/(2x^4+4x^3-3x^2-10x-5)').includes('9 · (−1)² + 16 · (−1) + 7 = 9 − 16 + 7 = 0'));
    const b = all('lim n→∞ ((2n^2+3)^2(5n+2)^5(n+6))/((4n^3+5)^3(3n+7)^2)');
    ok('S142: potęgi osobno', b.includes('2² · 5⁵ = 4 · 3125 = 12500') && b.includes('3² · 4³ = 9 · 64 = 576'), b);
    ok('S142: skracanie przez 4', b.includes('12500/576 = (4 · 3125)/(4 · 144) = 3125/144'), b);
}
// ── S166: uwagi ucznia z nocy ──
{
    const all = q => (S.run(q).explain.methods || [{ steps: S.run(q).explain.steps }]).flatMap(m => m.steps).flatMap(x => plain(x.math).split('\n'));
    const h = all('lim x→0 (x - sin(x))/x^3');
    ok('S166: bez wiersza z samym minusem', !h.some(m => m.includes('−(cos(x) − 1)')), h);
    ok('S166: drugi de l\'Hospital na tym, co wyszło', h.includes('lim(x→0) ⟦(1 − cos(x))′/(3x²)′⟧') && h.includes('lim(x→0) (sin(x))/(6x)'), h);
    ok('S166: 2(…) w mianowniku pokazane', all('lim x→-1 (3x^3+8x^2+7x+2)/(2x^4+4x^3-3x^2-10x-5)').includes('8x³ + 12x² − 6x − 10 = 2(4x³ + 6x² − 3x − 5)'));
    const c = all('lim n→∞ (∛(8n^3+5n^2)-∛(8n^3-4n^2))');
    ok('S166: liczba spod pierwiastka', c.includes('8n³ − 4n² = 4(2n³ − n²)'), c);
    const d = all('lim n→∞ (∛(n^3+8n^2)-∛(n^3+2n^2))');
    ok('S166: a² = (∛…)²', d.some(m => m.includes('a² = (∛(n³ + 8n²))² = (n³ + 8n²)^(2/3)')), d);
    ok('S166: (n³)^(2/3) osobno', d.includes('(n³ + 8n²)^(2/3) = (n³(1 + 8/n))^(2/3) = (n³)^(2/3) · (1 + 8/n)^(2/3) = n²(1 + 8/n)^(2/3)'), d);
}
// ── S166 cz. 2 ──
{
    const all = q => (S.run(q).explain.methods || [{ steps: S.run(q).explain.steps }]).flatMap(m => m.steps).flatMap(x => plain(x.math).split('\n'));
    const a = all('lim x→0 arcsin(2x)/x');
    ok('S166: pochodna arcsin z łańcuchem', a.includes('lim(x→0) 1/√(1 − (2x)²) · (2x)′'), a);
    ok('S166: pochodna arctg z łańcuchem', all('lim x→0 arctg(3x)/x').includes('lim(x→0) 1/((3x)² + 1) · (3x)′'), all('lim x→0 arctg(3x)/x'));
    const W = require(path.join(__dirname, '..', 'js', 'step-why.js')), e = S.run('lim x→0 (1-cos(x))/x^2').explain, i = e.steps.findIndex(x => x.label === 'Wyłączam minus przed ułamek');
    ok('S166: minus z licznika — prawdziwe zdanie', /licznik/.test(W.whyFor(e.steps[i], 'Granica', e, i)), W.whyFor(e.steps[i], 'Granica', e, i));
    const g = all('lim n→∞ (sqrt(n^4+n^3)+sqrt(n^4-n^3)-2n^2)');
    ok('S166: iloczyn pod pierwiastkiem', g.includes('√(n⁴ + n³) · √(n⁴ − n³) = √((n⁴ + n³)(n⁴ − n³)) = √(n⁸ − n⁶)'), g);
}
// ── S163, S166 cz. 3 ──
{
    const r = S.run('lim x→1/2 1/(2x-1)'), q = S.run('lim x→1/3 (3x^2-x)/(3x-1)');
    ok('S163: x → 1/2 czytane', !!r && r.text === 'granica nie istnieje' && r.explain.steps[0].math === 'lim(x→1/2) 1/(2x − 1)', r && r.explain.steps.map(x => x.math));
    ok('S163: x → 1/3 dokładnie', !!q && q.text === '1/3', q && q.text);
    ok('S163: 1/(3x − 1) przy x → 1/3', !!S.run('lim x→1/3 1/(3x-1)') && S.run('lim x→1/3 1/(3x-1)').text === 'granica nie istnieje', S.run('lim x→1/3 1/(3x-1)') && S.run('lim x→1/3 1/(3x-1)').text);
    ok('S166: drugie dzielenie Hornerem z uzasadnieniem', (S.run('lim x→-1 (3x^3+8x^2+7x+2)/(2x^4+4x^3-3x^2-10x-5)').explain.methods || []).flatMap(m => m.steps).some(x => x.label === 'Dzielimy schematem Hornera' && x.math.includes('\n3 · (−1)² + 5 · (−1) + 2 = 3 − 5 + 2 = 0\n⟦(3x² + 5x + 2) : (x + 1)⟧ = 3x + 2')));
    ok('S163: x → −2/3 z minusem', !!S.run('lim x→-2/3 (3x+2)/(9x^2-4)') && S.run('lim x→-2/3 (3x+2)/(9x^2-4)').text === '−1/4', S.run('lim x→-2/3 (3x+2)/(9x^2-4)') && S.run('lim x→-2/3 (3x+2)/(9x^2-4)').text);
    const all = q2 => (S.run(q2).explain.methods || [{ steps: S.run(q2).explain.steps }]).flatMap(m => m.steps).flatMap(x => plain(x.math).split('\n'));
    ok('S166: dwójka zostaje w mianowniku, potem 1/2 przed ułamkiem', all('lim x→-1 (3x^3+8x^2+7x+2)/(2x^4+4x^3-3x^2-10x-5)').includes('lim(x→−1) (9x + 7)(x + 1)/(2(x + 1)(4x² + 2x − 5)) = lim(x→−1) (1/2)(9x + 7)(x + 1)/((x + 1)(4x² + 2x − 5))'), all('lim x→-1 (3x^3+8x^2+7x+2)/(2x^4+4x^3-3x^2-10x-5)').filter(m => /1\/2/.test(m)));
}
// ── S134, S139 ──
{
    const st = q => (S.run(q).explain.methods || [{ steps: S.run(q).explain.steps }]).flatMap(m => m.steps);
    const a = st('lim n→∞ (8n^5+2n^3+n^2+3)/(4n^5+3n^4+7n+5)').find(x => /^Wyłączamy n⁵/.test(x.label)) || {};
    ok('S139: dzielenie wyraz po wyrazie w liczniku', (a.math || '').includes('8n⁵ + 2n³ + n² + 3 = n⁵(8n⁵/n⁵ + 2n³/n⁵ + n²/n⁵ + 3/n⁵) = n⁵(8 + 2/n² + 1/n³ + 3/n⁵)'), a.math);
    ok('S139: i w mianowniku', (a.math || '').includes('4n⁵ + 3n⁴ + 7n + 5 = n⁵(4n⁵/n⁵ + 3n⁴/n⁵ + 7n/n⁵ + 5/n⁵) = n⁵(4 + 3/n + 7/n⁴ + 5/n⁵)'), a.math);
    ok('S139: minus w środku', ((st('lim n→∞ (2n^2-3n+1)/(5n^2+4)').find(x => /^Wyłączamy n²/.test(x.label)) || {}).math || '').includes('2n² − 3n + 1 = n²(2n²/n² − 3n/n² + 1/n²) = n²(2 − 3/n + 1/n²)'));
    const h = st('lim x→0 (x - sin(x))/x^3'), i1 = h.findIndex(x => x.label === "Reguła de l'Hospitala");
    ok('S134: reguła osobno, pochodne osobno z dymkiem tablicy', h[i1].math === 'lim(x→0) ⟦(x − sin(x))′/(x³)′⟧' && h[i1 + 1].label === 'Liczę pochodne licznika i mianownika'
        && h[i1 + 1].formula && h[i1 + 1].formula.id === 'tablica-pochodnych', h.slice(i1, i1 + 2));
    const z = st('lim x→0 arcsin(2x)/x'), i2 = z.findIndex(x => x.label === 'Liczę pochodne licznika i mianownika');
    ok('S134: przy łańcuchu dymek pochodnej złożonej', i2 > 0 && z[i2].formula.id === 'pochodna-zlozona', z[i2]);
    const p = st('lim x→4 (x^2-6x+8)/(3x^2-10x-8)'), i3 = p.findIndex(x => x.label === 'Liczę pochodne licznika i mianownika');
    ok('S134: wielomiany — dymek pochodnej potęgi', i3 > 0 && p[i3].formula.id === 'pochodna-potegi', p[i3]);
}
// ── uczeń 2026-11-29 ──
{
    const st = q => (S.run(q).explain.methods || [{ steps: S.run(q).explain.steps }]).flatMap(m => m.steps), ms = q => st(q).flatMap(x => x.math.replace(/[⟪⟫]/g, '').split('\n').map(l => l.replace(/^↳\d+ /, '')));
    ok('S139: liczba przed nawiasem zostaje po lewej', ms('lim n→∞ ((n+4)/n)^(n+5)').includes('4(n + 5) = 4n(n/n + 5/n) = 4n(1 + 5/n)'), ms('lim n→∞ ((n+4)/n)^(n+5)'));
    ok('S139: bez wiersza, gdy liczba przeszła z licznika', !ms('lim n→∞ (ln(2n+1)-ln(2n+6))').some(m => /^\(?n \+ 3\)? = /.test(m)), ms('lim n→∞ (ln(2n+1)-ln(2n+6))'));
    ok('S134: wzór z tablicy w kroku pochodnych', ms('lim x→0 arcsin(2x)/x').includes('(arcsin(u))′ = 1/√(1 − u²),  u = 2x'), ms('lim x→0 arcsin(2x)/x'));
    const W = require(path.join(__dirname, '..', 'js', 'step-why.js')), e = S.run('pochodna x^2*sin(2x)').explain, k = e.steps.findIndex(x => x.label === 'Liczę pochodną złożoną');
    ok('S122: zdanie mówi o literze t', /\$t\$/.test(W.whyFor(e.steps[k], e.title, e, k)), W.whyFor(e.steps[k], e.title, e, k));
}
// ── partia 3 (2026-11-29) ──
{
    const kn = q => { const e = S.run(q).explain; return (e.methods ? e.methods.find(m => m.label === 'Znana granica') : e) || e; };
    const W = require(path.join(__dirname, '..', 'js', 'step-why.js'));
    const m = kn('lim x→0 sin(3x)/x'), k = m.steps.findIndex(x => x.label === 'Korzystamy ze znanej granicy');
    ok('S29: mnożymy i dzielimy przez 3x widać w kroku', k > 0 && m.steps[k].math.includes('sin(3x)/x = lim(x→0) ⟦sin(3x)/(3x)⟧ · 3x/x = lim(x→0) ⟦sin(3x)/(3x)⟧ · 3'), m.steps[k]);
    ok('S29: kolorowy ułamek → 1 · 3 = 3', /= 1 · 3 = 3$/.test(m.steps[k + 1].math), m.steps[k + 1]);
    ok('S29: zdanie mówi o mnożeniu i dzieleniu', /mnożę i dzielę/.test(W.whyFor(m.steps[k], '', m, k)), W.whyFor(m.steps[k], '', m, k));
    const h = S.run('lim x→0 (x - sin(x))/x^3').explain.steps, j = h.findIndex(x => x.label === 'Korzystamy ze znanej granicy');
    ok('S29: po de l\'Hospitalu 1/6 z rachunkiem', j > 0 && h[j].math.includes('· x/(6x) = ') && /= 1 · 1\/6 = 1\/6$/.test(h[j + 1].math), h.slice(j, j + 2));
    const one = kn('lim x→0 sin(x)/x'), o = one.steps.findIndex(x => x.label === 'Korzystamy ze znanej granicy');
    ok('S29: sin(x)/x bez zbędnego · x/x', o < 0 || !one.steps[o].math.includes('x/x'), one.steps[o]);
}
// ── warianty (2026-12-02): ten sam pomysł, inne wykonanie — jedna nazwa `label`, rządek w miejscu rozwidlenia ──
{
    const Q = 'lim n→∞ (sqrt(n^2+7n)+sqrt(n^2+3n)-2n)', ms = S.run(Q).explain.methods || [];
    ok('W1: sprzężenie całości i rozbicie na pary to warianty jednego sposobu', ms.length === 2 && ms.every(m => m.label === 'Sprzężenie')
        && ms.map(m => m.variant).join('|') === 'Sprzężenie całości|Rozbijamy na dwie różnice', ms.map(m => m.label + '/' + m.variant));
    const p = ms[1] ? ms[1].steps : [], vis = p.filter(x => !x.sub);
    ok('W1: rozbicie — każda para pod jednym krokiem „Pokaż, jak”, mniej widocznych kroków', vis.map(x => x.label).join('|') === 'Granica|Rozbijamy na dwie różnice|Liczymy pierwszą różnicę|Liczymy drugą różnicę|Dodajemy granice|Wynik'
        && vis.length < ms[0].steps.filter(x => !x.sub).length, vis.map(x => x.label));
    ok('W1: pary w kolorach i z wynikiem', vis[2] && vis[2].math === 'lim(n→∞) ⦃(√(n² + 7n) − n)⦄ = 7/2' && vis[2].focus && vis[2].focus.n === 6
        && vis[3] && vis[3].math === 'lim(n→∞) ⦅(√(n² + 3n) − n)⦆ = 3/2', vis.map(x => x.math));
    ok('W1: ten sam wynik', ms.every(m => m.steps[m.steps.length - 1].math.endsWith('= 5')));
    const H = S.run('lim x→4 (x^2-6x+8)/(3x^2-10x-8)').explain.methods || [];
    ok('W2: Horner to wariant rozkładu', H.map(m => m.label + '/' + (m.variant || '')).join('|') === "Rozkład na czynniki/Zwykły rozkład|de l'Hospital/|Rozkład na czynniki/Schemat Hornera", H.map(m => m.label + '/' + m.variant));
}
// ── goły √x (2026-12-02): sprzężenie i podstawienie t = √x; zmiana znaków zawsze jawna; c/0 bez sprzężenia ──
{
    const ms = q => S.run(q).explain.methods || [];
    const A = ms('lim x→4 (sqrt(x)-2)/(x-4)');
    ok('PX1: √x − 2 — sprzężenie, rozkład przez t = √x i de l\'Hospital', A.map(m => m.variant || m.label).join('|') === "Sprzężenie|Podstawienie t = √x|de l'Hospital", A.map(m => m.variant || m.label));
    const T = (A.find(m => m.variant === 'Podstawienie t = √x') || { steps: [] }).steps;
    ok('PX1: krok z t widoczny i z nową granicą', T.some(x => !x.sub && x.label === 'Podstawiamy t = √x' && x.math === 't = √x,  x = t²,  x → 4 ⇒ t → 2\nlim(t→2) (t − 2)/(t² − 4)'), T.map(x => x.label));
    const B = ms('lim x→4 (x-sqrt(x)-2)/(sqrt(x)-2)'), bt = B.find(m => m.variant === 'Podstawienie t = √x');
    ok('PX2: t = √x krótsze niż sprzężenie', !!bt && bt.steps.filter(x => !x.sub).length < B[0].steps.filter(x => !x.sub).length);
    for (const q of ['lim x→9 (3-sqrt(x))/(9-x)', 'lim x→4 (3-sqrt(x+5))/(4-x)']) {
        const st = S.run(q).explain.methods[0].steps;
        ok('PX3: ' + q + ' — zmiana znaków jawnym krokiem przed sprzężeniem', st[1] && st[1].label === 'Zmieniam znak licznika i mianownika', st.map(x => x.label));
    }
    const C0 = S.run('lim x→4 1/(sqrt(x+5)-3)').explain.steps;
    ok('PX4: c/0 bez sprzężenia — od razu granice jednostronne', !C0.some(x => /sprzężenie/.test(x.label)) && C0[1].label.startsWith('Tuż z lewej'), C0.map(x => x.label));
}
// ── skąd −2(…) (zrzut Mateusza 2026-12-02): każdy „Wyłączam liczbę … przed nawias” ma rozwinięcie z dzieleniem każdego wyrazu ──
{
    const st = S.run('lim n→∞ (sqrt(n^2+7n)+sqrt(n^2+3n)-2n)').explain.methods.find(m => m.variant === 'Sprzężenie całości').steps.find(x => x.label === 'Wyłączam liczbę ujemną przed nawias');
    ok('WL1: −2(…) klikalne, pod nim każdy wyraz podzielony przez −2', !!st && st.math.includes('⟪−2(n² − 5n − √(n⁴ + 10n³ + 21n²))⟫/')
        && st.math.includes('\n↳1 10n − 2n² + 2√(n⁴ + 10n³ + 21n²) = −2(−5n + n² − √(n⁴ + 10n³ + 21n²)) = −2(n² − 5n − √(n⁴ + 10n³ + 21n²))'), st && st.math);
    const f = S.run('lim x→3 (2x^2-6x)/(4x-12)').explain.steps.find(x => x.label === 'Wyłączam liczbę przed nawias');
    ok('WL2: wyłączam i skracam — cały ułamek w rozwinięciu', !!f && f.math.includes('↳1 (2x² − 6x)/(4x − 12) = 2(x² − 3x)/(4(x − 3)) = (x² − 3x)/(2(x − 3))'), f && f.math);
    let bez = [];
    for (const q of require(path.join(__dirname, '..', 'scripts', 'steps-check', 'queries.js'))) {
        let r; try { r = S.run(q); } catch (e) { continue; }
        if (!r || !r.explain) continue;
        for (const m of r.explain.methods || [r.explain]) for (const x of m.steps) if (/^Wyłączam liczbę (ujemną )?przed nawias/.test(x.label) && !/↳/.test(x.math)) bez.push(q);
    }
    ok('WL3: żaden krok „Wyłączam liczbę … przed nawias” bez rozwinięcia', !bez.length, [...new Set(bez)]);
}
// Naprzemienność szyku: „granica przy x→0 sin(x)/x” (HEAD_RE z opcjonalnym przy/dla/gdy/as/when/for)
ok('szyk: granica przy x→0 sin(x)/x = 1', text('granica przy x→0 sin(x)/x') === '1', text('granica przy x→0 sin(x)/x'));
ok('szyk: granica dla x→∞ (2x+1)/(x+3) = 2', text('granica dla x→∞ (2x+1)/(x+3)') === '2', text('granica dla x→∞ (2x+1)/(x+3)'));
ok('szyk: limit as x->0 sin(x)/x = 1', text('limit as x->0 sin(x)/x') === '1', text('limit as x->0 sin(x)/x'));

// ── Zaległości C1 (natywny silnik): ∞ − ∞ ułamków, biegun 0/0 → c/0, hiperboliczne ──
{
    const M = require(path.join(__dirname, '..', 'js', 'solution-model.js'));
    require(path.join(__dirname, '..', 'js', 'expr-to-latex.js'));
    require(path.join(__dirname, '..', 'js', 'solve-tree.js'));
    const REG = require(path.join(__dirname, '..', 'js', 'solve-methods.js'));
    require(path.join(__dirname, '..', 'js', 'solve-factor.js'));
    require(path.join(__dirname, '..', 'js', 'methods-limits.js'));
    const { FORMULAS } = require(path.join(__dirname, '..', 'js', 'step-formulas.js'));
    const { CONCEPTS } = require(path.join(__dirname, '..', 'js', 'concepts.js'));

    const c1Cases = [
        // ∞ − ∞ ułamków wymiernych (skończone + bieguny + jednostronne)
        ['lim x→1 (1/(x-1) - 2/(x^2-1))', '1/2', 'n-wspolny-mianownik'],
        ['lim x→0 (1/x - 1/(x^2+x))', '1', 'n-wspolny-mianownik'],
        ['lim x→1 (1/(x-1) - 1/(x^2-1))', 'granica nie istnieje', 'n-wspolny-mianownik'],
        ['lim x→1+ (1/(x-1) - 1/(x^2-1))', '+∞', 'n-wspolny-mianownik'],
        ['lim x→1- (1/(x-1) - 1/(x^2-1))', '−∞', 'n-wspolny-mianownik'],
        ['lim x→1 (1/(x-1)^2 - 1/(x-1))', '+∞', 'n-wspolny-mianownik'],
        // biegun 0/0 → c/0 po skróceniu czynnika wspólnego
        ['lim x→1 (x^2-1)/(x-1)^2', 'granica nie istnieje', 'n-rozklad'],
        ['lim x→1+ (x^2-1)/(x-1)^2', '+∞', 'n-rozklad'],
        ['lim x→1- (x^2-1)/(x-1)^2', '−∞', 'n-rozklad'],
        ['lim x→1 (x-1)/(x-1)^3', '+∞', 'n-rozklad'],
        ['lim x→2 (x^2-4)/(x-2)^2', 'granica nie istnieje', 'n-rozklad'],
        ['lim x→1 (1-x^2)/(x-1)^2', 'granica nie istnieje', 'n-rozklad'],
        ['lim x→1+ (1-x^2)/(x-1)^2', '−∞', 'n-rozklad'],
        // hiperboliczne: znane granice przy 0, granice w ±∞, (cosh x - 1)/x²
        ['lim x→0 sinh(x)/x', '1', 'n-znana-granica'],
        ['lim x→0 sinh(3x)/x', '3', 'n-znana-granica'],
        ['lim x→0 tanh(x)/x', '1', 'n-znana-granica'],
        ['lim x→0 tgh(2x)/x', '2', 'n-znana-granica'],
        ['lim x→0 sinh(3x)/tgh(2x)', '3/2', 'n-znana-granica'],
        ['lim x→∞ tanh(x)', '1', 'n-hiperboliczne-def'],
        ['lim x→-∞ tanh(x)', '−1', 'n-hiperboliczne-def'],
        ['lim x→∞ tgh(2x+1)', '1', 'n-hiperboliczne-def'],
        ['lim x→-∞ (3*tanh(x)-1)', '−4', 'n-hiperboliczne-def'],
        ['lim x→∞ sinh(x)/e^x', '1/2', 'n-hiperboliczne-def'],
        ['lim x→∞ cosh(x)/e^x', '1/2', 'n-hiperboliczne-def'],
        ['lim x→-∞ sinh(x)/e^(-x)', '−1/2', 'n-hiperboliczne-def'],
        ['lim x→-∞ cosh(x)/e^(-x)', '1/2', 'n-hiperboliczne-def'],
        ['lim x→∞ (2*sinh(3x))/e^(3x)', '1', 'n-hiperboliczne-def'],
        ['lim x→∞ sinh(x)/cosh(x)', '1', 'n-hiperboliczne-def'],
        ['lim x→-∞ sinh(x)/cosh(x)', '−1', 'n-hiperboliczne-def'],
        ['lim x→0 (cosh(x)-1)/x^2', '1/2', 'n-lhospital-fn'],
    ];
    for (const [q, want, expectedId] of c1Cases) {
        const r = S.run(q);
        ok('C1 wynik: ' + q + ' = ' + want, !!r && r.text === want, r && r.text);
        const nat = REG.solveNative({ zadanie: q, tytuł: 'Granica' });
        ok('C1 natywny (' + expectedId + '): ' + q, nat.sposoby.some(s => s.id === expectedId), nat.sposoby.map(s => s.id));
        if (nat.sposoby.length && nat.wynik) {
            const errs = M.validateSolution({ zadanie: { zapis: q }, wynik: nat.wynik, tytuł: 'Granica', sposoby: nat.sposoby, przybliżenie: r && r.value }, { rules: FORMULAS, concepts: CONCEPTS });
            ok('C1 walidator: ' + q, errs.length === 0, errs);
        }
    }
}
console.log(`math-limits: ${pass} OK, ${fail} błędów`);
process.exit(fail ? 1 : 0);
