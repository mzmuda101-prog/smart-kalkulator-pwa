// @ts-check
// Test klasy: model przystanków kursora (js/formula-model.js) i rysunek z pozycjami (js/expr-to-latex.js, data-at)
// muszą się zgadzać — inaczej stuknięcie w rysunek trafia w zgadywane miejsce albo przełącza pole na surowy tekst
// (nagranie 2026-12-15: stuknięcie w nagłówek „lim x→□⁺”). app.js (_calcSpotForModelStop) szuka elementu
// o DOKŁADNIE tym samym zakresie co anchorAt; _calcDrawnMode pokazuje rysunek tylko dla pozycji w zasięgu data-at.
// Korpus: każdy szablon i wariant spod przytrzymania z klawiatury (puste, wypełnione 2 i x) + zapisy z życia.
// Uruchom: node test/formula-anchors.js
'use strict';
const path = require('path');
const root = path.join(__dirname, '..');
const FK = require(path.join(root, 'js', 'formula-keys.js'));
const FM = require(path.join(root, 'js', 'formula-model.js'));
const X = require(path.join(root, 'js', 'expr-to-latex.js'));

let pass = 0, fail = 0;
/** @param {string} name @param {boolean} cond @param {any} [detail] */
function ok(name, cond, detail) {
    if (cond) { pass++; return; }
    fail++;
    console.error('  ✗ ' + name + (detail !== undefined ? ' → ' + JSON.stringify(detail) : ''));
}

/** @type {Set<string>} */
const tpls = new Set();
/** @param {any} k */
const collect = (k) => {
    if (!k || typeof k !== 'object') return;
    if (Array.isArray(k)) { k.forEach(collect); return; }
    const t = k.tpl || (k.ins && k.ins.indexOf(FK.SLOT) >= 0 ? k.ins : null);
    if (t) tpls.add(String(t).replace(/\|/g, ''));
    if (k.alts) collect(k.alts);
};
Object.values(FK.PAGES).forEach(collect);

/** @type {Set<string>} */
const corpus = new Set();
for (const t of tpls) {
    corpus.add(t);
    corpus.add(t.split(FK.SLOT).join('2'));
    corpus.add(t.split(FK.SLOT).join('x'));
}
// zapisy z życia — każdy był złapany sondą 2026-12-15 albo jest jego najbliższym sąsiadem
[
    'lim n→∞ n', 'lim x→1 x', 'lim x→2 2', 'lim x→0 x', 'lim x→∞ x/(x+1)', 'lim n→∞ (1+1/n)^n', 'lim x→0 sin(x)/x',
    'lim x→0+ x*ln(x)', 'lim x→3- 1/(x-3)', 'lim x→□ (1)/(n)', 'lim x→□ (□)/(□)',
    'pochodna x^2', 'pochodna x w x=2', 'pochodna x^2 w x=3', 'pochodna x po x', 'pochodna x^(2) w x=3',
    'd^3/dx^3 x w x=2', 'd/dx x^2', '(x^2)′', '(sin(x))′',
    'styczna x^2 w x=1', 'x^2 + 1 dla x=3', '1/(a-b)*(a+b)/(a+b)', '2+5+√(1/□)',
].forEach((s) => corpus.add(s));

/** @param {string} v @param {number} s */
const caretAtEnd = (v, s) => /^[)\]}]*$/.test(v.slice(s)); // [EN] jak _calcCaretAtEnd w app.js

let checked = 0;
for (const raw of corpus) {
    let model;
    try { model = FM.build(raw); } catch (e) { ok('model bez wyjątku: ' + raw, false, String(e)); continue; }
    if (!model || !model.stops || !model.stops.length) continue; // [EN] bez modelu app.js liczy z DOM — inna ścieżka
    const tex = X.exprToLatex(raw, -1, { at: true });
    if (!tex) continue; // [EN] zapis bez rysunku zostaje tekstem — nic do zgrania
    checked++;
    const ranges = new Set([...tex.matchAll(/at=(\d+)-(\d+)/g)].map((r) => r[1] + '-' + r[2]));
    const ends = [...ranges].map((r) => r.split('-').map(Number));
    const lo = ends.length ? Math.min(...ends.map((r) => r[0])) : Infinity;
    const hi = ends.length ? Math.max(...ends.map((r) => r[1])) : -Infinity;
    /** @type {string[]} */ const missing = [];
    /** @type {number[]} */ const unreachable = [];
    for (const st of model.stops) {
        if (st.anchorAt && !ranges.has(st.anchorAt[0] + '-' + st.anchorAt[1])) missing.push(st.pos + '@' + st.anchorAt.join('-'));
        const drawable = st.slot || st.pos === raw.length || (st.pos >= lo && st.pos <= hi) || caretAtEnd(raw, st.pos);
        if (!drawable) unreachable.push(st.pos);
    }
    ok('każda kotwica modelu jest w rysunku: ' + raw, missing.length === 0, missing.join(' '));
    ok('każdy przystanek da się pokazać w rysunku: ' + raw, unreachable.length === 0, unreachable);
}
ok('korpus nie jest pusty (szablony klawiatury się wczytały)', tpls.size > 50 && checked > 100, { tpls: tpls.size, checked });

// ── regresje z przeglądu etapu kotwic (2026-12-15) ──
const L = require(path.join(root, 'js', 'math-limits.js'));
for (const raw of [' lim sin(x)/x przy x→0', 'lim x→0 sin(x)/x krok po kroku', '  lim x→0 sin(x)/x']) {
    const l = L.detect(raw), i = L.bodyIndex(raw, l);
    ok('bodyIndex znajduje ciało: ' + JSON.stringify(raw), !!l && i >= 0 && raw.slice(i, i + l.src.length).toLowerCase() === l.src, i);
}
{
    const toks = ['987654300', '987654301', '987654302'];
    ok('detectAt: „Oblicz” z wielkiej litery i zmienna jako okienko', !!L.detectAt('Oblicz lim 987654300→987654301 987654302', toks));
    ok('detectAt: „Lim” z wielkiej litery i zmienna jako okienko', !!L.detectAt('Lim 987654300→987654301 987654302', toks));
}
{
    const u = (FM.build('d/d□ □') || { units: [] }).units;
    ok('d/d□ □: klocek nagłówka nie obejmuje okienka zmiennej (kursor przy □ nie przeskakuje na tekst)', !u.some((r) => r[0] < 3 && r[1] > 3), u);
}
ok('x^2 dx: „dx” to nie słowo polecenia', !/\\text\{dx\}/.test(X.exprToLatex('x^2 dx', -1, { at: true }) || ''), X.exprToLatex('x^2 dx', -1, { at: true }));
ok('□ dla x=□ po 2 dalej się rysuje („po” to słowo polecenia)', !!X.exprToLatex('□ dla x=□ po 2', -1, { at: true }));

console.log('formula-anchors: ' + pass + ' ok, ' + fail + ' błędów (zapisów z modelem i rysunkiem: ' + checked + ')');
process.exit(fail ? 1 : 0);
