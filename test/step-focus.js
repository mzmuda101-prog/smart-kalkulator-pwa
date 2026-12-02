// @ts-check
// Kroki-fragmenty pod krokiem z całą granicą (js/step-focus.js, spec 2026-12-01-kroki-kontekst).
// Uruchom: node test/step-focus.js
// Bramka (zrzut Mateusza 2026-12-01: „gdzie się podział mianownik?”): w granicach żaden krok liczący tylko kawałek
// (licznik, mianownik, pierwiastek) nie stoi na wierzchu — siedzi pod „Pokaż, jak” kroku z całym wyrażeniem.
// Wyjątek: rachunek tuż przed „Wynik” (to już końcowa liczba, nie część granicy).
'use strict';
const path = require('path');
const assert = require('assert');
const root = path.join(__dirname, '..');
const S = require(path.join(root, 'js', 'math-steps.js'));
require(path.join(root, 'js', 'math-calculus.js'));
require(path.join(root, 'js', 'math-limits.js'));
const F = require(path.join(root, 'js', 'step-focus.js'));
const queries = require(path.join(root, 'scripts', 'steps-check', 'queries.js'));

let ok = 0, bad = 0;
/** @param {string} name @param {() => void} fn */
function t(name, fn) {
    try { fn(); ok++; } catch (e) { bad++; console.log('  ✗ ' + name + ' → ' + (/** @type {Error} */ (e)).message); }
}

// [EN] kolor w najmniejszym nawiasie, w którym jest zmiana, i strona kreski ułamkowej
t('markChange: licznik', () => {
    const m = F.markChange('lim(n→∞) (√a − √b)/(√c − √d)', 'lim(n→∞) (9/(√a + √b))/(√c − √d)');
    assert.deepStrictEqual(m, { a: 'lim(n→∞) (⦃√a − √b⦄)/(√c − √d)', b: 'lim(n→∞) (⦃9/(√a + √b)⦄)/(√c − √d)', where: 'licznik' });
});
t('markChange: mianownik w iloczynie', () => {
    const m = F.markChange('lim(n→∞) 9/((s) · (√c − √d))', 'lim(n→∞) 9/((s) · (3/(√c + √d)))');
    assert.strictEqual(m && m.where, 'mianownik');
    assert.strictEqual(m && m.b, 'lim(n→∞) 9/((s) · ⦅(3/(√c + √d))⦆)'); // [EN] kolor z nawiasem, inaczej rysunek gubi nawias
});
t('markChange: iloczyn w liczniku zachowuje nawias', () => {
    const m = F.markChange('lim(n→∞) −2(a − √b)/(c)', 'lim(n→∞) −2(d/(a + √b))/(c)');
    assert.strictEqual(m && m.where, 'licznik');
    assert.strictEqual(m && m.a, 'lim(n→∞) −2⦃(a − √b)⦄/(c)'); // [EN] −2 przed nawiasem: nie wolno zgubić nawiasu (SymPy)
    const T = require(path.join(root, 'js', 'expr-to-latex.js'));
    assert.ok(/2\\htmlData\{pair=a\}\{\\left\(/.test(T.stepToLatex(m.a).join(' ')), 'nawias po −2 w LaTeX');
});
t('markChange: zmiana całości → brak koloru', () => {
    assert.strictEqual(F.markChange('lim(n→∞) (2n + 5 − (2n + 1))/(s)', 'lim(n→∞) 4/(s)'), null);
});

// [EN] przykład ze zrzutu Mateusza
t('zrzut: licznik i mianownik z kolorem, rachunek schowany', () => {
    const L = S.run('lim n→∞ (sqrt(3n+7)-sqrt(3n-2))/(sqrt(n+4)-sqrt(n+1))').explain.steps;
    const heads = L.filter((s) => s.focus && s.focus.where);
    assert.deepStrictEqual(heads.map((s) => s.label), ['W liczniku: pozbywamy się różnicy pierwiastków', 'W mianowniku: pozbywamy się różnicy pierwiastków']);
    assert.ok(/^lim\(n→∞\) \(⦃√\(3n \+ 7\) − √\(3n − 2\)⦄\)\/\(√\(n \+ 4\) − √\(n \+ 1\)\) = lim/.test(heads[0].math), heads[0].math);
    assert.ok(heads[1].math.includes('⦅'), 'mianownik w drugim kolorze');
    // [EN] rysunek nie gubi nawiasu wokół kolorowego kawałka w iloczynie
    const T = require(path.join(root, 'js', 'expr-to-latex.js'));
    assert.ok(/\\htmlData\{pair=b\}\{\\left\(/.test(T.stepToLatex(heads[1].math).join(' ')), 'nawias w kolorze');
    assert.ok(L[1].sub && L[2].sub, 'sprzężenie i redukcja pod „Pokaż, jak”');
    assert.strictEqual(L[2].linkColor, 'formula', 'redukcja niebieskiego licznika po sprzężeniu zachowuje niebieski kolor');
    assert.strictEqual(L[6].linkColor, 'formula', 'redukcja niebieskiego licznika w mianowniku też zachowuje niebieski kolor');
    const pull = L.find((s) => s.label === 'Wyłączamy √n przed nawias');
    assert.ok(pull && pull.focus && pull.focus.whole === true, 'Wyłączamy √n przed nawias dostaje focus.whole');
    // [EN] różnica w mianowniku nie zamienia się w mnożenie (było 9/(S₁) · 3/(S₂))
    assert.ok(!L.some((s) => /\) · 3\/\(√\(n \+ 4\) \+ √\(n \+ 1\)\)$/.test(s.math)), 'wstawienie w mianownik bez zamiany na iloczyn');
});

t('linkColors: równanie z całą stroną w kolorze nie dostaje linkColor, podwyrażenie dostaje', () => {
    const eq = [{ label: 'K1', math: '1 = ⟦2x⟧' }, { label: 'K2', math: '2x = 1' }];
    F.linkColors(eq);
    assert.strictEqual(eq[1].linkColor, undefined);
    const sub = [
        { label: 'K1', math: 'a = (⦃x + 1 − x⦄)/d' },
        { label: 'K2', math: 'x + 1 − x = 1' },
    ];
    F.linkColors(sub);
    assert.strictEqual(sub[1].linkColor, 'a');
});

// [EN] bramka na wszystkich granicach z zestawu SymPy
const visible = [], orphans = [], unmarkedFocus = [], focusWithDetail = [];
let tasks = 0, groups = 0;
for (const q of queries) {
    let r; try { r = S.run(q); } catch { continue; }
    if (!r || !r.explain || !/^Granica/.test(r.explain.title)) continue;
    tasks++;
    for (const m of r.explain.methods || [r.explain]) {
        const L = m.steps, W = F.wholeFlags(L).flags;
        for (const st of L) {
            if (!st.focus) continue;
            if (!/[⦃⦅⟦]/.test(st.math) && !st.focus.whole) unmarkedFocus.push(q + ' :: ' + st.label);
            if (String(st.math).includes('⟪')) focusWithDetail.push(q + ' :: ' + st.label);
        }
        for (let i = 1; i < L.length; i++) {
            if (L[i].sub) {
                let j = i; while (j < L.length && L[j].sub) j++;
                if (!L[j] || !L[j].focus || L[j].focus.n !== j - i) orphans.push(q + ' :: ' + L[i].label);
                groups++; i = j; continue;
            }
            if (W[i]) continue;
            let j = i; while (j < L.length && !W[j] && !L[j].sub) j++;
            if (L[j] && L[j].label !== 'Wynik') visible.push(q + ' :: ' + L[i].label);
        }
    }
}
t('każdy krok-fragment w granicach jest pod krokiem z całością', () => assert.deepStrictEqual(visible, []));
t('każda grupa ma krok główny z właściwą liczbą kroków', () => assert.deepStrictEqual(orphans, []));
t('każdy krok „Pokaż, jak” ma kolorowy obszar klikalny (⦃/⦅, focus.whole albo ⟦)', () => assert.deepStrictEqual(unmarkedFocus, []));
t('żaden krok „Pokaż, jak” nie ma jednocześnie ⟪…⟫ na wierzchu', () => assert.deepStrictEqual(focusWithDetail, []));
t('bramka coś sprawdza', () => assert.ok(tasks > 150 && groups > 200, tasks + ' zadań, ' + groups + ' grup'));

// [EN] bramka (zrzut Mateusza 2026-12-02): wiersz-uzasadnienie „X = … = Y” nie stoi pod krokiem, gdy Y użyto już wyżej —
// ma być szczegółem ↳ pod linią, która Y używa. Wszystkie działy. Wyjątki: sprawdzenie i odpowiedź z natury kończą się znaną wartością,
// a przepisanie równania ma po prawej tę samą stronę.
const OK_LATE = /^(Sprawdzenie|Odpowiedź|Zapisuję obie strony)/;
const norm = (/** @type {string} */ x) => x.replace(/[⟦⟧⦃⦄⦅⦆⟪⟫\s]/g, '');
const late = [];
for (const q of queries) {
    let r; try { r = S.run(q); } catch { continue; }
    if (!r || !r.explain) continue;
    for (const m of r.explain.methods || [r.explain]) for (const s of m.steps) {
        if (OK_LATE.test(s.label)) continue;
        const lines = String(s.math).split('\n').filter((l) => !/^↳/.test(l));
        for (let i = 1; i < lines.length; i++) {
            const pcs = lines[i].split(' = ');
            if (/^= /.test(lines[i]) || pcs.length < 2 || norm(pcs[pcs.length - 1]).length < 6) continue;
            if (lines.slice(0, i).some((l) => norm(l).includes(norm(pcs[pcs.length - 1])))) { late.push(q + ' :: ' + s.label); break; }
        }
    }
}
t('uzasadnienie nie stoi pod krokiem po użyciu wyniku', () => assert.deepStrictEqual(late, []));
t('zrzut 2026-12-02: √(n⁴ + 10n³ + 21n²) podkreślone tam, gdzie się pojawia, skąd — pod nim', () => {
    const st = S.run('lim n→∞ (sqrt(n^2+7n)+sqrt(n^2+3n)-2n)').explain.steps.find((x) => /^Redukujemy/.test(x.label));
    assert.ok(st, 'jest krok redukcji');
    const [main, det] = st.math.split('\n');
    assert.ok(main.includes('2⟪√(n⁴ + 10n³ + 21n²)⟫'), main);
    assert.ok(det.startsWith('↳1 √(n² + 7n) · √(n² + 3n) = '), det);
});

// [EN] kroki z ⟪szczegółami⟫ rysują się wzorem, nie tekstem (log₄⟪(…)⟫ parser oddawał jako tekst — 2026-12-02)
{
    const T = require(path.join(root, 'js', 'expr-to-latex.js'));
    const asText = [];
    for (const q of queries) {
        let r; try { r = S.run(q); } catch { continue; }
        if (!r || !r.explain) continue;
        for (const m of r.explain.methods || [r.explain]) for (const s of m.steps) {
            if (!/⟪/.test(s.math)) continue;
            const p = T.stepToLatex(s.math).find((x) => /\\text\{[^}]*[()^/]/.test(x));
            if (p) asText.push(q + ' :: ' + s.label + ' :: ' + p.slice(0, 80));
        }
    }
    t('kroki ze szczegółami rysują się wzorem', () => assert.deepStrictEqual(asText, []));
}

console.log('  granic: ' + tasks + '  grup „Pokaż, jak”: ' + groups);
console.log('step-focus: ' + ok + ' ok, ' + bad + ' błędów');
process.exit(bad ? 1 : 0);
