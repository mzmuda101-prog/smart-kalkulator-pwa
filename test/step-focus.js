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
    assert.ok(L[1].sub && L[1].math.includes('= (⟪9⟫)/'), 'sprzężenie kończy się od razu uproszczonym wynikiem pod „Pokaż, jak”');
    assert.ok(L[1].math.includes('\n↳2 3n + 7 − (3n − 2) = 3n + 7 − 3n + 2 = 9'), 'redukcja licznika w szczegółach ↳2');
    assert.strictEqual(heads[0].focus && heads[0].focus.n, 1, 'jeden spójny podkrok pod licznikiem');
    assert.strictEqual(heads[1].focus && heads[1].focus.n, 1, 'jeden spójny podkrok pod mianownikiem');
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
const OK_LATE = /^(Sprawdzenie|Różniczkuję wynik|Odpowiedź|Zapisuję obie strony)/;
const norm = (/** @type {string} */ x) => x.replace(/[⟦⟧⦃⦄⦅⦆⦇⦈⟪⟫\s]/g, '');
/** równanie przepisane po skróceniu: jedna strona bez zmian, a pierwszy wiersz skraca tę drugą @param {string[]} pcs @param {string} first @param {any} before */
const isRewrite = (pcs, first, before) => {
    const [l, r] = String(before.math).split('\n').pop().split(' = ').map(norm), a = pcs.map(norm), from = norm(first.split(' = ')[0]);
    return a.length === 2 && ((a[0] === l && from === r) || (a[1] === r && from === l));
};
/** @param {any} s krok @param {any} before poprzednie równanie (tylko dla „Skracam …”) */
function isLate(s, before) {
    const lines = String(s.math).split('\n').filter((l) => !/^↳/.test(l));
    for (let i = 1; i < lines.length; i++) {
        const pcs = lines[i].split(' = ');
        if (/^= /.test(lines[i]) || pcs.length < 2 || norm(pcs[pcs.length - 1]).length < 6) continue;
        if (/^Skracam /.test(s.label) && before && isRewrite(pcs, lines[0], before)) continue;
        if (lines.slice(0, i).some((l) => norm(l).includes(norm(pcs[pcs.length - 1])))) return true;
    }
    return false;
}
const late = [];
for (const q of queries) {
    let r; try { r = S.run(q); } catch { continue; }
    if (!r || !r.explain) continue;
    for (const m of r.explain.methods || [r.explain]) for (const s of m.steps) {
        if (OK_LATE.test(s.label)) continue;
        const before = m.steps.slice(0, m.steps.indexOf(s)).filter((x) => !x.sub && /^(Równanie|Skracam )/.test(x.label)).pop();
        if (isLate(s, before)) late.push(q + ' :: ' + s.label);
    }
}
t('skrócenie w równaniu: łańcuch, potem równanie; odwrotna kolejność jest błędem', () => {
    const eq = { label: 'Równanie', math: 'x + 30 = A/B' }, chain = 'A/B = C/D = E/(F + 1)', again = 'x + 30 = E/(F + 1)';
    assert.strictEqual(isLate({ label: 'Skracam (x + 2)', math: chain + '\n' + again }, eq), false);
    assert.strictEqual(isLate({ label: 'Skracam (x + 2)', math: again + '\n' + chain }, eq), true);
});
t('uzasadnienie nie stoi pod krokiem po użyciu wyniku', () => assert.deepStrictEqual(late, []));
t('zrzut 2026-12-02: √(n⁴ + 10n³ + 21n²) oraz 4n² − 20n³ od razu jako wynik ze szczegółami pod spodem', () => {
    const methods = S.run('lim n→∞ (sqrt(n^2+7n)+sqrt(n^2+3n)-2n)').explain.methods || [];
    const whole = methods.find((m) => m.variant === 'Sprzężenie całości');
    assert.ok(whole, 'jest wariant Sprzężenie całości');
    const conj = whole.steps.filter((x) => x.label === 'Mnożymy przez sprzężenie');
    assert.strictEqual(conj.length, 2);
    assert.ok(conj[0].math.split('\n')[0].includes('= (⟪10n − 2n² + 2√(n⁴ + 10n³ + 21n²)⟫)/'), conj[0].math);
    assert.ok(conj[0].math.includes('\n↳2 √(n² + 7n) · √(n² + 3n) = '), conj[0].math);
    assert.ok(conj[1].math.split('\n')[0].includes('= (⟪4n² − 20n³⟫)/((n² − 5n) + √(n⁴ + 10n³ + 21n²))'), conj[1].math);
    assert.ok(conj[1].math.includes('\n↳2 (n² − 5n)² − (n⁴ + 10n³ + 21n²) = '), conj[1].math);
    assert.ok(!whole.steps.some((x) => /^Redukujemy/.test(x.label)), 'brak osobnego kroku redukcji bez mianownika');
    const pairs = methods.find((m) => m.variant === 'Rozbijamy na dwie różnice');
    assert.ok(pairs, 'jest wariant Rozbijamy na dwie różnice');
    const pConj = pairs.steps.filter((x) => x.label === 'Mnożymy przez sprzężenie');
    assert.ok(pConj.length === 2 && pConj[0].math.split('\n')[0].includes('= (⟪7n⟫)/') && pConj[1].math.split('\n')[0].includes('= (⟪3n⟫)/'), pConj.map((x) => x.math));
});

t('wspólny mianownik: cały uproszczony licznik bez gubienia drugiego składnika', () => {
    const check = (/** @type {string} */ q, /** @type {string} */ want) => {
        const st = S.run(q).explain.steps.find((x) => x.label === 'Sprowadzamy do wspólnego mianownika');
        assert.ok(st && st.math.split('\n')[0].endsWith(want), q + ' → ' + (st && st.math.split('\n')[0]));
    };
    check('lim n→∞ (n - n^2/(n+1))', '= (⟪n⟫)/(n + 1)');
    check('lim x→1 (1/(x-1)-2/(x^2-1))', '= (⟪x² − 2x + 1⟫)/((x − 1) · (x² − 1))');
    check('lim x→0 (1/x - 1/(x^2+x))', '= (⟪x²⟫)/(x(x² + x))');
});

// [EN] bramka (zrzut Mateusza 2026-12-02 wieczór): żaden krok porządkujący (redukcja bez własnego lim, wymnażanie/łączenie licznika,
// wciąganie liczby do nawiasu) nie stoi osobno po kroku, który dał jego wejście
{
    const SPLIT_TIDY = /^(Redukujemy wyrazy podobne w (liczniku|mianowniku)|Wymnażamy licznik|Łączymy wyrazy podobne w liczniku|Wciągam liczbę do nawias(u|ów)( w (liczniku|mianowniku))?)$/;
    const split = [];
    for (const q of queries) {
        let r; try { r = S.run(q); } catch { continue; }
        if (!r || !r.explain) continue;
        for (const m of r.explain.methods || [r.explain]) for (const s of m.steps) {
            if (!SPLIT_TIDY.test(s.label)) continue;
            const hasLim = String(s.math).split('\n').some((l) => !/^↳/.test(l) && /^(lim\(|→)/.test(l.replace(/[⟦⟧⦃⦄⦅⦆⦇⦈⟪⟫]/g, '')));
            if (!hasLim) split.push(q + ' :: ' + s.label);
        }
    }
    t('kroki porządkujące bez własnego lim są scalone w poprzedni krok', () => assert.deepStrictEqual(split, []));
}

// [EN] bramka (zrzut Mateusza 2026-12-02 noc): w głównych równaniach nie wprowadzamy skrótów literowych a, b, c za pierwiastki kwadratowe
{
    const alias = [];
    for (const q of queries) {
        let r; try { r = S.run(q); } catch { continue; }
        if (!r || !r.explain || !/^Granica/.test(r.explain.title || '')) continue;
        for (const m of r.explain.methods || [r.explain]) for (const s of m.steps) {
            const plain = String(s.math).replace(/[⟦⟧⦃⦄⦅⦆⦇⦈⟪⟫]/g, '');
            if (/(^|\n|,  )[a-c] = [^,\n]*√/.test(plain)) alias.push(q + ' :: ' + s.label);
        }
    }
    t('granice nie podstawiają liter a, b, c za pierwiastki kwadratowe', () => assert.deepStrictEqual(alias, []));
}
t('zrzut 2026-12-02 noc: trzy pierwiastki wszędzie w 3 kolorach bez a, b, c', () => {
    const st = S.run('lim n→∞ (sqrt(4n^4+5n^3)-2sqrt(4n^4+3n^3)+sqrt(4n^4+n^3))').explain.steps;
    assert.ok(!st.some((s) => /\ba\s*[+−]\s*b\b|\bb\s*[+−]\s*c\b/.test(s.math)), 'brak liter a+b / b+c');
    assert.ok(st[1].math.includes('⦃√(4n⁴ + 5n³)⦄') && st[1].math.includes('⦅√(4n⁴ + 3n³)⦆') && st[1].math.includes('⦇√(4n⁴ + n³)⦈'), st[1].math);
    assert.ok(st[1].formula && st[1].formula.here && /^a = ⦃.+⦄, b = ⦅.+⦆\na = ⦅.+⦆, b = ⦇.+⦈$/.test(st[1].formula.here), 'krok 2: a i b obu różnic w dymku, bez litery c, której wzór (a − b)(a + b) nie ma');
    assert.ok(st[2].formula && st[2].formula.here && st[3].formula && st[3].formula.here && st[4].formula && st[4].formula.here, 'kroki 3–5 mają „W tym zadaniu” w dymku');
    const conj = S.run('lim n→∞ (sqrt(2n+5)-sqrt(2n+1))').explain.steps.find((s) => s.label === 'Mnożymy przez sprzężenie');
    assert.ok(conj && conj.formula && conj.formula.here === 'a = √(2n + 5), b = √(2n + 1)', conj && conj.formula);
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
