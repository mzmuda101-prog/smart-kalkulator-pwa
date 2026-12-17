// @ts-check
// Wzbogacanie kroków (spec 2026-12-05-przebudowa-krokow, 6.5–6.6, 9.3): „Pokaż na liczbach”, pytania Dopytaj, sprawdzenie
// i kolejność sposobów na prawdziwych zadaniach. Raport braków „na liczbach” w granicach: liczba może tylko maleć.
// Uruchom: node test/solution-enrich.js
'use strict';
const path = require('path');
const root = path.join(__dirname, '..');
const S = require(path.join(root, 'js', 'math-steps.js'));
require(path.join(root, 'js', 'math-calculus.js'));
require(path.join(root, 'js', 'math-limits.js'));
require(path.join(root, 'js', 'step-why.js'));
require(path.join(root, 'js', 'expr-to-latex.js'));
const { FORMULAS } = require(path.join(root, 'js', 'step-formulas.js'));
const M = require(path.join(root, 'js', 'solution-model.js'));
const E = require(path.join(root, 'js', 'solution-enrich.js'));
const { legacyToSolution } = require(path.join(root, 'js', 'solution-legacy.js'));
const queries = require(path.join(root, 'scripts', 'steps-check', 'queries.js'));
const NAT = require(path.join(root, 'js', 'solve-methods.js'));
require(path.join(root, 'js', 'methods-limits.js'));

let pass = 0, fail = 0;
/** @param {string} name @param {boolean} cond @param {unknown} [got] */
function ok(name, cond, got) {
    if (cond) { pass++; return; }
    fail++;
    console.log('  ✗', name, got === undefined ? '' : '→ ' + JSON.stringify(got));
}
/** @param {string} q */
function sol(q) { const r = S.run(q); return legacyToSolution(r.explain, { zadanie: q, wynik: r.text, przybliżenie: r.value }); }
/** wszystkie kroki (z podkrokami i wariantami) @param {any[]} els @returns {any[]} */
const all = (els) => els.flatMap((e) => e.warianty ? e.warianty.flatMap((/** @type {any} */ w) => all(w.elementy)) : all((e.zmiana && e.zmiana.jak) || []).concat([e]));

// ── kolejność na prawdziwych zadaniach ──
ok('1^∞: pierwszy „Dorabianie jedynki” (polecany)', M.orderSposoby(sol('lim n→∞ (1-1/n)^n').sposoby)[0].nazwa === 'Dorabianie jedynki');
{
    const o = M.orderSposoby(sol('rozwiąż x + y = 5, x - y = 1').sposoby).map((s) => s.nazwa);
    ok('układ: wyznaczniki nigdy pierwsze', o[0] !== 'Wyznaczniki' && o.includes('Wyznaczniki'), o);
}

// ── na liczbach ──
{
    const s = sol('lim x→2 (x^2-4)/(x^2-5x+6)'), ctx = E.contextOf(s);
    ok('kontekst x → 2: zmienna x, punkty 2,5 i 3,3', ctx.v === 'x' && ctx.at[0] === 2.5, ctx);
    const steps = M.flattenVariant(s.sposoby[0].elementy);
    const i = steps.findIndex((k) => /^Skracamy/.test(k.co));
    const n = i > 0 ? E.numbersFor(steps[i], ctx, steps[i - 1]) : null;
    ok('„Skracamy”: przed i po dają tę samą liczbę', !!n && Math.abs(n.a - n.b) < 1e-9 && n.at === 2.5, n);
}
{
    const s = sol('rozwiąż 2x+3=7'), ctx = E.contextOf(s), steps = M.flattenVariant(s.sposoby[0].elementy);
    ok('równanie: bez „na liczbach” (strony równania to nie tożsamość)', steps.every((k, i) => !E.numbersFor(k, ctx, steps[i - 1])));
}
{
    const ctx = { tytuł: 'Granica', v: 'n', at: [10, 7] };
    const k = (/** @type {string} */ z) => ({ po: { zapis: z } });
    ok('łańcuch w linii: pierwszy i ostatni kawałek', !!E.numbersFor(k('lim(n→∞) (n + 3)/(n + 1) = lim(n→∞) (1 + 3/n)/(1 + 1/n)'), ctx));
    ok('błędne przekształcenie → brak pytania', !E.numbersFor(k('lim(n→∞) (n + 3)/(n + 1) = lim(n→∞) (1 + 3/n)/(1 + 2/n)'), ctx));
    ok('kawałek z aₙ → brak pytania', !E.numbersFor(k('(1 + 1/aₙ)^(aₙ) = (1 + 2/n)^(n/2)'), ctx));
}

// ── szablony i Dopytaj ──
ok('szablon z wiązaniem', E.fillTemplate('Tu «f».', { f: { zapis: 'n' } }) === 'Tu $n$.', E.fillTemplate('Tu «f».', { f: { zapis: 'n' } }));
ok('szablon bez wiązania → null', E.fillTemplate('Tu «g».', { f: { zapis: 'n' } }) === null);
{
    const k = { dopytaj: [{ pytanie: 'Z kroku?', odp: 'Tak.' }], wiązania: { f: { zapis: 'n' } } };
    const rule = { prościej: 'Prosto.', pytania: [['Czym jest «f»?', 'To «f».'], ['A «g»?', 'Nie wiem.']] };
    const q = E.askFor(k, rule, { v: 'n', at: 10, przed: 'a', po: 'b', a: 1, b: 1 }).map((x) => x.pytanie);
    ok('kolejność: z kroku → prościej → reguła → na liczbach; szablon bez wiązania pominięty',
        q.join('|') === 'Z kroku?|Powiedz prościej|Czym jest $n$?|Pokaż na liczbach', q);
}

// ── sprawdzenie ──
{
    const c = E.checkFor(sol('lim n→∞ (1+5/n)^n'));
    ok('ciąg: tabela 4 wiersze, wykres 60 punktów, wynik e⁵', !!c && c.kind === 'seq' && c.cols[0].rows.length === 4 && !!c.wykres && c.wykres.length === 60 && Math.abs(c.wynik - Math.exp(5)) < 1e-6, c && { kind: c.kind, n: c.cols[0].rows.length });
    const f = E.checkFor(sol('lim x→2 (x^2-4)/(x^2-5x+6)'));
    ok('funkcja: z lewej i z prawej, bez wykresu', !!f && f.kind === 'fn' && f.cols.length === 2 && !f.wykres, f);
    ok('równanie: bez karty sprawdzenia', E.checkFor(sol('rozwiąż x^2 - 5x + 6 = 0')) === null);
    const inf = E.checkFor(sol('lim n→∞ (n^2+1)/n'));
    ok('granica +∞: karta, gdy wartości rosną', !inf || inf.cols[0].rows.every((r, i, a) => !i || r.y > a[i - 1].y));
}

// ── na wszystkich przykładach: enrich nie wywraca się, liczby się zgadzają, raport braków ──
// Kroki granic z łańcuchem „=” (≥ 2 kawałki), które nie dostały „na liczbach”. Liczba może tylko maleć — po poprawie obniż próg.
const MAX_BEZ_LICZB = 160; // C3 + zaległości C1: bieguny 0/0→c/0, ∞−∞ i hiperboliczne natywnie obniżyły braki z 174 do 160
let bez = 0, z = 0, checks = 0;
for (const q of queries) {
    let r; try { r = S.run(q); } catch { continue; }
    if (!r || !r.explain || !r.explain.steps) continue;
    // jak w apce: sposoby natywne zastępują stare o tej samej nazwie (adapter kurczy się zasięgiem)
    const s = NAT.mergeNative(legacyToSolution(r.explain, { zadanie: q, wynik: r.text, przybliżenie: r.value }), { zadanie: q, tytuł: String(r.explain.title || '') });
    let c;
    try { c = E.enrich(s, (id) => FORMULAS[id]); } catch (e) { ok(q + ': enrich bez wyjątku', false, String(e)); continue; }
    if (c) checks++;
    for (const sp of s.sposoby) for (const k of all(sp.elementy)) {
        const nl = (k.pytania || []).find((/** @type {any} */ p) => p.liczby);
        if (nl) { z++; ok(q + ': na liczbach zgodne', Math.abs(nl.liczby.a - nl.liczby.b) <= 1e-9 * Math.max(1, Math.abs(nl.liczby.a))); }
        else if (s.tytuł === 'Granica' && 'zapis' in k.po && E.splitTop(String(k.po.zapis).split('\n')[0]).length >= 2) bez++;
    }
}
ok('kroki z „na liczbach” są (≥ 100)', z >= 100, z);
// pytanie o jeden przypadek reguły (1^∞) nie trafia do innego symbolu (stary błąd: „Czemu 1^∞…” przy ∞ − ∞)
const asks = (/** @type {string} */ d) => E.askFor({ dlaczego: d }, FORMULAS.nieoznaczone, null).map((/** @type {any} */ x) => x.pytanie).join('|');
ok('Dopytaj 1^∞ tylko przy 1^∞', /1\^∞/.test(asks('$1^{\\infty}$')) && !/1\^∞/.test(asks('$\\left[\\infty-\\infty\\right]$')), asks('∞ − ∞'));
ok('karty sprawdzenia są (≥ 50)', checks >= 50, checks);
ok('braki „na liczbach” w granicach ≤ ' + MAX_BEZ_LICZB, bez <= MAX_BEZ_LICZB, bez);
console.log('solution-enrich: na liczbach ' + z + ' kroków, braki w granicach ' + bez + ' (próg ' + MAX_BEZ_LICZB + '), sprawdzenie ' + checks + ' zadań; '
    + pass + ' OK, ' + fail + ' błędów');
process.exit(fail ? 1 : 0);
