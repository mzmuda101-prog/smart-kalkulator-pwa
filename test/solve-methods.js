// @ts-check
// Bramki sposobów natywnych (plan docs/superpowers/plans/2026-12-05-kroki-e2-granice-natywnie.md) — wszystkie CZERWONE:
// walidator z regułami i pojęciami, równe wyniki sposobów i kalkulatora, „na liczbach” zgodne w krokach „=”,
// szablony Dopytaj bez {…}, każda reguła natywna z „prościej”, zasięg natywny nie maleje.
'use strict';
const assert = require('assert');
const path = require('path');
const root = path.join(__dirname, '..');
const S = require(path.join(root, 'js', 'math-steps.js'));
require(path.join(root, 'js', 'math-calculus.js'));
require(path.join(root, 'js', 'math-limits.js'));
const M = require(path.join(root, 'js', 'solution-model.js'));
require(path.join(root, 'js', 'expr-to-latex.js'));
const T = require(path.join(root, 'js', 'solve-tree.js'));
const REG = require(path.join(root, 'js', 'solve-methods.js'));
require(path.join(root, 'js', 'methods-limits.js'));
const { legacyToSolution } = require(path.join(root, 'js', 'solution-legacy.js'));
const E = require(path.join(root, 'js', 'solution-enrich.js'));
const { FORMULAS } = require(path.join(root, 'js', 'step-formulas.js'));
const { CONCEPTS } = require(path.join(root, 'js', 'concepts.js'));
const queries = require(path.join(root, 'scripts', 'steps-check', 'queries.js'));

// zasięg: zadania z queries.js rozwiązane natywnie (może tylko rosnąć — podnieś próg, gdy przybędzie)
const MIN_NATYWNE = 202;

let fails = 0;
const check = (/** @type {boolean} */ ok, /** @type {string} */ msg) => { if (!ok) { fails++; console.error('  ✗ ' + msg); } };
const close = (/** @type {number} */ a, /** @type {number} */ b) => (a === b && Math.abs(a) === Infinity) || isFinite(a) && isFinite(b) && Math.abs(a - b) <= 1e-9 * Math.max(1, Math.abs(a), Math.abs(b));

/** wszystkie kroki sposobu: każdy wariant każdego rozwidlenia i podkroki „Pokaż, jak” @param {any[]} els @returns {any[]} */
function allSteps(els) {
    const out = [];
    for (const e of els) {
        if (M.isFork(e)) e.warianty.forEach((/** @type {any} */ w) => out.push(...allSteps(w.elementy)));
        else { out.push(e); if (e.zmiana && e.zmiana.jak) out.push(...allSteps(e.zmiana.jak)); }
    }
    return out;
}

// ── część 1: drzewa i wielomiany ──
{
    const C = S._core;
    const r = T.ratOf(C.parse('(n^2+2n+7)/(n^2+5n+1)'), 'n');
    assert.ok(r && T.deg(r.P) === 2 && T.deg(r.Q) === 2, 'ratOf: wymierna');
    assert.strictEqual(T.treeText(T.polyTree(T.pSub(r.P, r.Q), 'n')), '−3n + 6');
    assert.strictEqual(T.polyOf(C.parse('sqrt(n)'), 'n'), null, 'pierwiastek to nie wielomian');
    assert.strictEqual(T.treeText(T.lim('n', 'inf', T.div(T.N(4), T.add(T.N(1), T.div(T.N(1), T.V('n')))))), 'lim(n→∞) 4/(1 + 1/n)');
    // tekst czyta parser z powrotem tak samo (wartość w punkcie)
    const t = T.pow(T.add(T.N(1), T.div(T.N(2), T.add(T.V('n'), T.N(1)))), T.mul(T.N(2), T.V('n')));
    assert.ok(close(T.evalTree(T.parse(T.treeText(t)), { n: 7 }), T.evalTree(t, { n: 7 })), 'treeText ↔ parse');
    assert.ok(isNaN(T.evalTree(T.lim('n', 'inf', T.V('n')), { n: 1 })), 'lim się nie liczy');
    // liczby q·√r (E2d): dokładne upraszczanie, różne pierwiastki → null
    const sv = (/** @type {string} */ e) => { const v = T.surdEval(C.parse(e)); return v && T.treeText(T.surdTree(v)); };
    assert.strictEqual(sv('12/(sqrt(3)+sqrt(3))'), '2sqrt(3)');
    assert.strictEqual(sv('-12/(2*sqrt(8))'), '−3sqrt(2)/2');
    assert.strictEqual(sv('3/(sqrt(16)+4)'), '3/8');
    assert.strictEqual(sv('sqrt(1/2)'), 'sqrt(2)/2');
    assert.strictEqual(sv('sqrt(2)+sqrt(3)'), null);
    // kolorowy fragment pod potęgą zostaje w nawiasie (zrzut 2026-12-05: wykładnik wypadał poza kolor, nawias znikał)
    const X = require(path.join(root, 'js', 'expr-to-latex.js'));
    const tex = X.stepToLatex('lim(n→∞) (⟦(1 + 1/(n/7))^(n/7)⟧)^(3n)', 'e').join('');
    assert.ok(tex.includes('\\left(\\htmlData{formula=e}{') && tex.includes('\\right)^{3n}'), 'nawias wokół koloru pod potęgą: ' + tex);
}

// ── część 2: sposoby natywne na wszystkich zadaniach ──
let natywne = 0;
/** @type {Set<string>} */ const usedRules = new Set();
for (const q of queries) {
    let r;
    try { r = S.run(q); } catch { continue; }
    if (!r || !r.explain || !r.explain.steps) continue;
    const task = { zadanie: q, tytuł: String(r.explain.title || '') };
    const nat = REG.solveNative(task);
    if (!nat.sposoby.length) continue;
    natywne++;
    const sol = { zadanie: { zapis: q }, wynik: nat.wynik, tytuł: task.tytuł, sposoby: nat.sposoby, przybliżenie: r.value };
    const errs = M.validateSolution(sol, { rules: FORMULAS, concepts: CONCEPTS });
    check(!errs.length, q + ': walidator ' + errs.slice(0, 3).join('; '));
    const ctx = E.contextOf(sol);
    for (const sp of nat.sposoby) {
        const kroki = allSteps(sp.elementy);
        const last = M.flattenVariant(sp.elementy).slice(-1)[0];
        const dne = !!last && T.isDNE(last.po.drzewo) && r.value == null && /nie istnieje/.test(r.text); // biegun: strony dają co innego
        check(!!last && (dne || close(T.evalTree(last.po.drzewo, {}), r.value)), q + ' [' + sp.nazwa + ']: wynik ' + (last && T.treeText(last.po.drzewo)) + ' ≠ ' + r.value);
        let liczby = 0;
        for (const k of kroki) {
            if (k.relacja === '=' && !k.stwierdzenie) check(!!k.przed, q + ' [' + sp.nazwa + '] „' + k.co + '”: „=” bez przed');
            if (k.reguła) usedRules.add(k.reguła);
            const n = E.numbersFor(k, ctx);
            if (n) liczby++;
            // krok „=”, w którym obie strony się liczą, musi się zgadzać (numbersFor zwraca null przy niezgodności) — sprawdzamy wprost
            if (k.relacja === '=' && k.przed && 'drzewo' in k.przed && !T.hasLim(k.przed.drzewo) && !T.hasLim(k.po.drzewo)) {
                const at = ctx.lim && ctx.lim.target.at === '-inf' ? -10 : 10; // x → −∞: punkt z dziedziny (√(15 − 8x))
                const env = { n: at, x: at };
                const a = T.evalTree(k.przed.drzewo, env), b = T.evalTree(k.po.drzewo, env);
                if (isFinite(a) || isFinite(b)) check(close(a, b), q + ' [' + sp.nazwa + '] „' + k.co + '”: ' + a + ' ≠ ' + b);
            }
            // „dlaczego” redukcji mówi o minusie przed nawiasem tylko wtedy, gdy ten minus stoi w zapisie (x + 15 − 16 go nie ma)
            if (k.reguła === 'wyrazy-podobne' && k.przed && 'drzewo' in k.przed && /^Redukujemy/.test(k.co))
                check(/z minusem/.test(k.dlaczego) === /−\s?\d*\(/.test(T.treeText(k.przed.drzewo)), q + ' „' + k.co + '”: „dlaczego” nie pasuje do ' + T.treeText(k.przed.drzewo));
            const asks = E.askFor(k, k.reguła ? FORMULAS[k.reguła] : null, null);
            asks.forEach((/** @type {any} */ x) => check(!/[«»]/.test(x.pytanie + x.odp), q + ': szablon z «…»'));
        }
        // wyjątek tylko z podanym powodem we wtyczce (np. de l'Hospital zmienia granicę, a nie wyrażenie)
        const plug = REG.REG.find((/** @type {any} */ m) => m.id === sp.id);
        check(liczby > 0 || !!(plug && plug.bezLiczb), q + ' [' + sp.nazwa + ']: żaden krok nie ma „na liczbach”');
    }
    // podmiana w rozwiązaniu z adaptera: ta sama nazwa znika, polecany dokładnie jeden
    const leg = legacyToSolution(r.explain, { zadanie: q, wynik: r.text, przybliżenie: r.value });
    const merged = REG.mergeNative(leg, task);
    check(merged.sposoby[0].natywny === true, q + ': sposoby natywne nie weszły');
    const names = merged.sposoby.map((/** @type {any} */ s) => s.nazwa);
    check(new Set(names).size === names.length, q + ': powtórzona nazwa sposobu ' + names.join(', '));
    check(merged.sposoby.filter((/** @type {any} */ s) => s.polecany).length === 1, q + ': polecany nie jest jeden');
    check(!M.validateSolution(merged, { rules: FORMULAS, concepts: CONCEPTS }).length, q + ': walidator po podmianie');
}
check(natywne >= MIN_NATYWNE, 'zasięg natywny ' + natywne + ' < ' + MIN_NATYWNE);
for (const id of usedRules) check(!!(FORMULAS[id] && FORMULAS[id].prościej), 'reguła „' + id + '” bez „prościej” (Dopytaj)');

// ── część 3: bezpiecznik — inny wynik kalkulatora = brak sposobów natywnych ──
{
    const q = 'lim n→∞ ((n+3)/(n+1))^(2n)';
    const r = S.run(q);
    const leg = legacyToSolution(r.explain, { zadanie: q, wynik: r.text, przybliżenie: r.value + 1 });
    assert.strictEqual(REG.mergeNative(leg, { zadanie: q, tytuł: 'Granica' }), leg, 'niezgodny wynik → zostaje adapter');
}

console.log('solve-methods: zadań natywnych ' + natywne + ', reguł ' + usedRules.size + (fails ? ', BŁĘDY: ' + fails : ', OK'));
process.exit(fails ? 1 : 0);
