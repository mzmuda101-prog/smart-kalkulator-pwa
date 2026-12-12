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
const MIN_NATYWNE = 246;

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
        const par = !!last && r.value == null && REG.sameWithParams(last.po.drzewo, r.text, T); // wynik z parametrem (eˣ, cos x)
        check(!!last && (dne || par || close(T.evalTree(last.po.drzewo, {}), r.value)), q + ' [' + sp.nazwa + ']: wynik ' + (last && T.treeText(last.po.drzewo)) + ' ≠ ' + r.value);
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
    check(merged.sposoby.some((/** @type {any} */ s) => s.natywny === true), q + ': sposoby natywne nie weszły');
    const names = merged.sposoby.map((/** @type {any} */ s) => s.nazwa);
    check(new Set(names).size === names.length, q + ': powtórzona nazwa sposobu ' + names.join(', '));
    check(merged.sposoby.filter((/** @type {any} */ s) => s.polecany).length === 1, q + ': polecany nie jest jeden');
    check(!M.validateSolution(merged, { rules: FORMULAS, concepts: CONCEPTS }).length, q + ': walidator po podmianie');
}
check(natywne >= MIN_NATYWNE, 'zasięg natywny ' + natywne + ' < ' + MIN_NATYWNE);
for (const id of usedRules) check(!!(FORMULAS[id] && FORMULAS[id].prościej), 'reguła „' + id + '” bez „prościej” (Dopytaj)');

// audyt #68: wykładnicza i moduł liczą się natywnie, z wynikiem jak na kartce
[['lim x→∞ e^(-x)', '0'], ['lim x→∞ 2^x', '+∞'], ['lim x→0- e^(1/x)', '0'], ['lim x→0 e^(1/x)', 'granica nie istnieje'], ['lim n→∞ 3^n/2^n', '+∞'],
    ['lim x→0 |x|/x', 'granica nie istnieje'], ['lim x→-∞ |x|/x', '−1'], ['lim x→2- |x-2|/(x^2-4)', '−1/4']].forEach(([q, want]) => {
    const r = S.run(q);
    check(!!r && r.text === want && !!r.explain && !!r.explain.natywne, q + ': ' + (r && r.text) + ' ≠ ' + want + ' (natywnie)');
});

// ── część 3: bezpiecznik — inny wynik kalkulatora = brak sposobów natywnych ──
{
    const q = 'lim n→∞ ((n+3)/(n+1))^(2n)';
    const r = S.run(q);
    const leg = legacyToSolution(r.explain, { zadanie: q, wynik: r.text, przybliżenie: r.value + 1 });
    assert.strictEqual(REG.mergeNative(leg, { zadanie: q, tytuł: 'Granica' }), leg, 'niezgodny wynik → zostaje adapter');
}

// ── część 4: każda wtyczka ma komplet pól (komentarz „//” w środku linii połknął kiedyś dział i zastępuje de l'Hospitala) ──
for (const m of REG.REG) {
    check(typeof m.dział === 'string' && !!m.dział, m.id + ': brak działu');
    check(typeof m.nazwa === 'string' && typeof m.pasuje === 'function' && typeof m.rozwiąż === 'function', m.id + ': brak nazwy/pasuje/rozwiąż');
    check(Array.isArray(m.plan) || typeof m.plan === 'function', m.id + ': brak planu');
}

// ── część 5: D3a — składanie sposobów: x^k·f(c/x^k) przy x → ±∞ = c dla każdej znanej granicy (podstawienie t = 1/x) ──
{
    const FN = [['sin(', ')'], ['tg(', ')'], ['arctg(', ')'], ['arcsin(', ')'], ['ln(1+', ')'], ['(e^(', ')-1)']];
    let seed = 7;
    const rnd = (/** @type {number} */ n) => (seed = (seed * 1103515245 + 12345) % 2147483648) % n;
    for (let i = 0; i < 40; i++) {
        const [l, r] = FN[rnd(FN.length)], k = 1 + rnd(3), c = 1 + rnd(5), side = rnd(2) ? '∞' : '-∞';
        const xk = k === 1 ? 'x' : 'x^' + k, q = 'lim x→' + side + ' ' + xk + '*' + l + c + '/' + xk + r;
        const nat = REG.solveNative({ zadanie: q, tytuł: 'Granica' });
        const sp = nat.sposoby.find((/** @type {any} */ s) => s.id === 'n-podstawienie-odwrotnosc');
        check(!!sp && !!sp.polecany, q + ': brak polecanego podstawienia t = 1/x');
        check(!!nat.wynik && close(T.evalTree(nat.wynik.drzewo, {}), c), q + ': wynik ≠ ' + c);
        const sol = { zadanie: { zapis: q }, wynik: nat.wynik, tytuł: 'Granica', sposoby: nat.sposoby, przybliżenie: c };
        check(!M.validateSolution(sol, { rules: FORMULAS, concepts: CONCEPTS }).length, q + ': walidator');
    }
}

// ── część 6: D3b — parametr (inna litera) = stała ≠ 0; wynik zależny od znaku parametru → brak sposobu ──
{
    const envs = [{ a: 0.7, x: 0.7 }, { a: -1.3, x: -1.3 }];
    const same = (/** @type {any} */ tree, /** @type {(e: any) => number} */ f) => envs.every((e) => close(T.evalTree(tree, e), f(e)));
    for (const [p, q] of [[1, 1], [2, 3], [-1, 2], [3, -1]]) { // (1 + p·a/n)^(q·n) = e^(p·q·a)
        const z = 'lim n→∞ (1+' + p + 'a/n)^(' + q + 'n)', nat = REG.solveNative({ zadanie: z, tytuł: 'Granica' });
        check(!!nat.wynik && same(nat.wynik.drzewo, (e) => Math.exp(p * q * e.a)), z + ': wynik ≠ e^(' + p * q + 'a)');
    }
    for (const [f, d] of [['sin', Math.cos], ['cos', (/** @type {number} */ x) => -Math.sin(x)]]) { // (f(x + t) − f(x))/t = f′(x), polecana suma na iloczyn
        const z = 'lim t→0 (' + f + '(x+t)-' + f + '(x))/t', nat = REG.solveNative({ zadanie: z, tytuł: 'Granica' });
        check(!!nat.wynik && same(nat.wynik.drzewo, (e) => d(e.x)), z + ': wynik ≠ pochodna');
        check(nat.sposoby.some((/** @type {any} */ s) => s.id === 'n-suma-na-iloczyn' && s.polecany), z + ': suma na iloczyn nie jest polecana');
        check(nat.sposoby.some((/** @type {any} */ s) => s.id === 'n-lhospital-fn' && allSteps(s.elementy).some((/** @type {any} */ k) => /błędne koło/.test(k.dlaczego || ''))), z + ': de l\'Hospital bez uwagi o błędnym kole');
    }
    for (const z of ['lim n→∞ a*n', 'lim n→∞ e^(a*n)', 'lim x→0+ a/x']) check(!REG.solveNative({ zadanie: z, tytuł: 'Granica' }).wynik, z + ': wynik zależy od znaku a, a sposób go podał');
}

// ── część 7: D3c — „Z definicji” zgadza się z regułami i nigdy nie używa de l'Hospitala (błędne koło) ──
{
    let seed = 11;
    const rnd = (/** @type {number} */ n) => (seed = (seed * 1103515245 + 12345) % 2147483648) % n;
    const zad = /** @type {string[]} */ (['f(x)=√x, f\'(4)', 'f\'(9) dla f(x)=√x', 'pochodna sin(x)', 'pochodna cos(x)', 'pochodna z definicji sin(x)', 'pochodna sin(x) w punkcie 0']);
    for (let i = 0; i < 12; i++) {
        const a = 1 + rnd(4), k = 2 + rnd(3), b = rnd(5) - 2, f = a + 'x^' + k + (b ? (b > 0 ? '+' : '') + b + 'x' : '');
        zad.push(i % 2 ? 'pochodna ' + f : 'f\'(' + (rnd(7) - 3) + ') dla f(x)=' + f);
    }
    for (const q of zad) {
        const r = S.run(q), task = { zadanie: q, tytuł: String(r.explain.title || '') };
        const nat = REG.solveNative(task), sp = nat.sposoby.find((/** @type {any} */ s) => s.id === 'n-z-definicji');
        check(!!sp, q + ': brak sposobu „Z definicji”');
        if (!sp) continue;
        check(!allSteps(sp.elementy).some((/** @type {any} */ k) => /lhospital/.test(k.reguła || '')), q + ': „Z definicji” przez de l\'Hospitala');
        check(!!sp.polecany === /z definicji/.test(q), q + ': polecany tylko na „pochodna z definicji …”');
        const leg = legacyToSolution(r.explain, { zadanie: q, wynik: r.text, przybliżenie: r.value });
        const merged = REG.mergeNative(leg, task);
        check(merged.sposoby.some((/** @type {any} */ s) => s.id === 'n-z-definicji'), q + ': bezpiecznik odrzucił „Z definicji” (inny wynik niż reguły)');
        check(merged.sposoby.filter((/** @type {any} */ s) => s.polecany).length === 1, q + ': polecany nie jest jeden');
    }
}

console.log('solve-methods: zadań natywnych ' + natywne + ', reguł ' + usedRules.size + (fails ? ', BŁĘDY: ' + fails : ', OK'));
process.exit(fails ? 1 : 0);
