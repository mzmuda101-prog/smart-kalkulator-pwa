// @ts-check
// Adapter starych kroków (spec 2026-12-05-przebudowa-krokow, część 6.4 i 9.6): walidator na każdym przykładzie
// z scripts/steps-check/queries.js i bramka parytetu — każdy stary sposób i wariant daje w modelu tyle samo kroków,
// te same zapisy (więc i wynik) i te same reguły co stary widok.
// Uruchom: node test/solution-legacy.js
'use strict';
const path = require('path');
const root = path.join(__dirname, '..');
const S = require(path.join(root, 'js', 'math-steps.js'));
require(path.join(root, 'js', 'math-calculus.js'));
require(path.join(root, 'js', 'math-limits.js'));
require(path.join(root, 'js', 'step-why.js'));
const { FORMULAS } = require(path.join(root, 'js', 'step-formulas.js'));
const { CONCEPTS } = require(path.join(root, 'js', 'concepts.js'));
const M = require(path.join(root, 'js', 'solution-model.js'));
const { legacyToSolution } = require(path.join(root, 'js', 'solution-legacy.js'));
const queries = require(path.join(root, 'scripts', 'steps-check', 'queries.js'));

let pass = 0, fail = 0;
/** @param {string} name @param {boolean} cond @param {unknown} [got] */
function ok(name, cond, got) {
    if (cond) { pass++; return; }
    fail++;
    if (fail <= 40) console.log('  ✗', name, got === undefined ? '' : '→ ' + JSON.stringify(got).slice(0, 400));
}

/** kroki w kolejności starej listy: podkroki („Pokaż, jak”) przed swoim krokiem @param {any[]} kroki */
const expand = (kroki) => kroki.flatMap((k) => ((k.zmiana && k.zmiana.jak) || []).concat([k]));
/** indeks rozwidlenia w sposobie (adapter daje najwyżej jedno) @param {any} sp */
const forkOf = (sp) => sp.elementy.find(M.isFork);

let tasks = 0, methods = 0;
for (const q of queries) {
    let r; try { r = S.run(q); } catch { continue; }
    if (!r || !r.explain || !r.explain.steps) continue;
    // czysto natywne (tylko „Wynik”, starych kroków brak) sprawdza solve-methods; tu nie ma czego porównać — bez tego wynik zależał od
    // kolejności zadań (math-steps leniwie dociąga methods-limits i dalsze zadania stają się natywne)
    if (r.explain.natywne) continue;
    tasks++;
    const sol = legacyToSolution(r.explain, { zadanie: q, wynik: r.text });
    const e = M.validateSolution(sol, { rules: FORMULAS, concepts: CONCEPTS });
    ok(q + ': walidator', e.length === 0, e.slice(0, 3));
    const old = r.explain.methods && r.explain.methods.length ? r.explain.methods : [r.explain];
    ok(q + ': liczba sposobów = liczba pomysłów', sol.sposoby.length === new Set(old.map((/** @type {any} */ m) => m.label)).size, sol.sposoby.map((s) => s.nazwa));
    for (const m of old) {
        methods++;
        const sp = sol.sposoby.find((s) => s.nazwa === (m.label || r.explain.title));
        if (!sp) { ok(q + ': sposób „' + m.label + '”', false); continue; }
        const group = old.filter((/** @type {any} */ x) => x.label === m.label);
        const fork = forkOf(sp);
        ok(q + ' [' + m.label + ']: rozwidlenie ⇔ warianty', !!fork === group.length > 1);
        // wariant tej metody: ten, którego spłaszczenie daje jej kroki (adapter układa warianty od najkrótszego)
        const pick = fork ? fork.warianty.map((/** @type {any} */ _w, /** @type {number} */ i) => expand(M.flattenVariant(sp.elementy, [i])))
            .find((/** @type {any[]} */ l) => l.length === m.steps.length && l.every((k, i) => k.po.zapis === m.steps[i].math)) : null;
        const got = pick || expand(M.flattenVariant(sp.elementy, []));
        const at = q + ' [' + m.label + (m.variant ? ' / ' + m.variant : '') + ']';
        ok(at + ': liczba kroków', got.length === m.steps.length, [got.length, m.steps.length]);
        ok(at + ': zapisy kroków', got.every((k, i) => m.steps[i] && 'zapis' in k.po && k.po.zapis === m.steps[i].math));
        ok(at + ': reguły', got.every((k, i) => m.steps[i] && (k.reguła || null) === ((m.steps[i].formula && m.steps[i].formula.id) || null)),
            got.map((k, i) => [k.reguła, m.steps[i] && m.steps[i].formula && m.steps[i].formula.id]).filter(([a, b]) => a !== b).slice(0, 3));
        ok(at + ': wynik = ostatni zapis', got.length > 0 && got[got.length - 1].po.zapis === m.steps[m.steps.length - 1].math);
    }
}
ok('przykładów z krokami ≥ 400', tasks >= 400, tasks);

// ── tabela rodzaj / polecany (spec 9.2) ──
{
    const r = S.run('lim n→∞ (1-1/n)^n'), sol = legacyToSolution(r.explain, { zadanie: 'lim n→∞ (1-1/n)^n', wynik: r.text });
    const by = (/** @type {string} */ n) => sol.sposoby.find((s) => s.nazwa === n) || /** @type {any} */ ({});
    ok('Dorabianie jedynki: studia, polecany', by('Dorabianie jedynki').rodzaj === 'studia' && by('Dorabianie jedynki').polecany === true, by('Dorabianie jedynki'));
    ok('Wzór skrócony: studia, bez polecany', by('Wzór skrócony').rodzaj === 'studia' && !by('Wzór skrócony').polecany);
    const fake = legacyToSolution({ title: 'Granica', steps: [], methods: [{ label: 'Nowy pomysł', steps: [{ label: 'Wynik', math: '1' }] }, { label: 'Drugi', steps: [{ label: 'Wynik', math: '1' }] }] }, { zadanie: 'x' });
    ok('nieznana nazwa → inne', fake.sposoby[0].rodzaj === 'inne' && !fake.sposoby[0].polecany);
    ok('wynik domyślnie = ostatni zapis', 'zapis' in fake.wynik && fake.wynik.zapis === '1');
}
{
    const r = S.run('lim n→∞ (n^3+4n^2+n+6)/(n^4+3n^3+2n+7)'), sol = legacyToSolution(r.explain, { zadanie: 'x', wynik: r.text });
    const k = M.flattenVariant(sol.sposoby[0].elementy).find((x) => x.zmiana && x.zmiana.jak);
    ok('podkroki „Pokaż, jak” w zmiana.jak (przykład z najwyższą potęgą)', !!k || !r.explain.steps.some((/** @type {any} */ s) => s.sub));
}

console.log('solution-legacy: ' + tasks + ' przykładów, ' + methods + ' sposobów/wariantów; ' + pass + ' OK, ' + fail + ' błędów');
process.exit(fail ? 1 : 0);
