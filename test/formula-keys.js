// Klawiatura matematyczna „Wzory” (js/formula-keys.js):
// - każdy klawisz i wariant na 4 zakładkach po wypełnieniu pól □ naprawdę liczy się w silniku,
// - hybrydowy cornerHint (1–2 krótkie znaki w rogach, 3+ lub długie → kropka),
// - szablony □: insertTemplate, moveCursor, smartBackspace, incompleteHint, activeSlotIndex.
// Uruchom: node test/formula-keys.js
'use strict';
const path = require('path');
const { api } = require('./_bootstrap');
const K = require(path.join(__dirname, '..', 'js', 'formula-keys.js'));

let pass = 0, fail = 0;
function ok(name, cond, got) {
    if (cond) { pass++; return; }
    fail++;
    console.log('  ✗', name, got === undefined ? '' : '→ ' + JSON.stringify(got));
}
const val = (q) => {
    try {
        const r = api.evalCalcExpression(q);
        // [EN] 255 na bin: wynik to napis 0b…, nie sama liczba
        return r ? (typeof r.value === 'number' && isFinite(r.value) && !/^0[bx]/i.test(r.text || '') ? r.value : r.text) : null;
    } catch (e) {
        return 'ERR ' + e.message;
    }
};
const near = (a, b) => typeof a === 'number' && Math.abs(a - b) <= 1e-9 * (1 + Math.abs(b));

// 1. Struktura 4 zakładek i paska narzędzi
ok('SLOT === □', K.SLOT === '\u25A1', K.SLOT);
ok('TABS: 4 zakładki', Array.isArray(K.TABS) && K.TABS.length === 4, K.TABS && K.TABS.map((t) => t.id));
ok('TABS kolejność i kolumny',
    Array.isArray(K.TABS) && JSON.stringify(K.TABS.map((t) => [t.id, t.cols, !!t.scroll])) ===
    JSON.stringify([['basic', 6, false], ['fn', 5, false], ['trig', 7, true], ['calc', 5, false]]),
    K.TABS);
ok('UTILITY_KEYS: 6 przycisków (↵ = nowy wiersz klamry)',
    Array.isArray(K.UTILITY_KEYS) && JSON.stringify(K.UTILITY_KEYS.map((u) => u.id)) ===
    JSON.stringify(['abc', 'left', 'right', 'row', 'ac', 'bksp']),
    K.UTILITY_KEYS);

const EXPECTED_COUNTS = { basic: 24, fn: 20, trig: 28, calc: 20 };
for (const [id, count] of Object.entries(EXPECTED_COUNTS)) {
    const keys = K.PAGES && K.PAGES[id];
    ok('PAGES.' + id + ': ' + count + ' klawiszy', Array.isArray(keys) && keys.length === count, keys && keys.length);
    if (id === 'trig') {
        // Karta trig ma scroll: true (7×4) i nie ma stałego „=” (audyt #93: bez auto-powrotu na basic)
        ok('PAGES.trig: bez stałego „=”', Array.isArray(keys) && !keys.some((k) => k && k.act === '='), keys);
    } else {
        // Audyt #26: stały przycisk „=” na zakładkach basic/fn/calc (na fn/calc prawy dolny róg)
        const eqKey = id === 'basic' ? (keys && keys.find((k) => k && k.label === '=' && k.act === '=')) : (keys && keys[keys.length - 1]);
        ok('PAGES.' + id + ': stały klawisz „=”', !!(eqKey && eqKey.label === '=' && eqKey.act === '='), eqKey);
    }
}

// 2. Każdy klawisz i każdy jego wariant naprawdę działa w silniku
// Wzorzec: klucz = surowy szablon (ins / tpl) → [prefix, fills[], suffix, oczekiwany wynik]
const SAMPLE = {
    '(□)': ['', ['2+3'], '', 5],
    'abs(□)': ['', ['-3'], '', 3],
    '^(□)': ['2', ['3'], '', 8],
    '^3': ['2', [], '', 8],
    '^(-1)': ['4', [], '', 0.25],
    'e^(□)': ['', ['0'], '', 1],
    '^2': ['3', [], '', 9],
    ' mod ': ['10', [], '3', 1],
    '1/(□)': ['', ['4'], '', 0.25],
    '□ □/□': ['', ['2', '1', '2'], '', 2.5],
    'sqrt(□)': ['', ['16'], '', 4],
    '∛(□)': ['', ['27'], '', 3],
    '∜(□)': ['', ['16'], '', 2],
    '(□)^(1/(□))': ['', ['8', '3'], '', 2],
    '!': ['5', [], '', 120],
    'x': ['lim ', [], '→2 x^2', 4],
    'n': ['lim ', [], '→2 n^2', 4],
    'y': ['lim ', [], '→2 y^2', 4],
    'z': ['lim ', [], '→2 z^2', 4],
    't': ['lim ', [], '→2 t^2', 4],
    'k': ['lim ', [], '→2 k^2', 4],
    'a': ['lim ', [], '→2 a^2', 4],
    'b': ['lim ', [], '→2 b^2', 4],
    'π': ['', [], '', Math.PI],
    'π/2': ['', [], '', Math.PI / 2],
    'π/3': ['', [], '', Math.PI / 3],
    'π/4': ['', [], '', Math.PI / 4],
    'π/6': ['', [], '', Math.PI / 6],
    'e': ['', [], '', Math.E],
    'i': ['2+3', [], '', '2 + 3i'],
    '=': ['x+1', [], '3', 2],
    'log(□)': ['', ['100'], '', 2],
    'log_2(□)': ['', ['8'], '', 3],
    'log_□(□)': ['', ['3', '9'], '', 2],
    'ln(□)': ['', ['e'], '', 1],
    'rozwiąż □': ['', ['x+1=3'], '', 2],
    'uprość □': ['', ['(x+1)^2-x^2'], '', '2x + 1'],
    'rozłóż □': ['', ['x^2-9'], '', '(x − 3)(x + 3)'],
    'wierzchołek □': ['', ['x^2-4x+3'], '', 'W = (2, −1)'],
    'nwd(□; □)': ['', ['12', '18'], '', 6],
    'nww(□; □)': ['', ['4', '6'], '', 12],
    'min(□; □)': ['', ['3', '7'], '', 3],
    'max(□; □)': ['', ['3', '7'], '', 7],
    'avg(□; □)': ['', ['2', '4'], '', 3],
    'suma(□; □)': ['', ['2', '4'], '', 6],
    'mediana(□; □; □)': ['', ['2', '8', '4'], '', 4],
    'round(□)': ['', ['2.6'], '', 3],
    'floor(□)': ['', ['2.6'], '', 2],
    'ceil(□)': ['', ['2.1'], '', 3],
    'sin(□)': ['', ['0'], '', 0],
    'cos(□)': ['', ['0'], '', 1],
    'tg(□)': ['', ['0'], '', 0],
    'ctg(□)': ['', ['pi/4'], '', 1],
    '°': ['sin(30', [], ')', 0.5],
    'arcsin(□)': ['', ['1'], '', 90],
    'arccos(□)': ['', ['1'], '', 0],
    'arctg(□)': ['', ['1'], '', 45],
    'sin^2(□)': ['', ['pi/6'], '', 0.25],
    'cos^2(□)': ['', ['0'], '', 1],
    'sinh(□)': ['', ['0'], '', 0],
    'cosh(□)': ['', ['0'], '', 1],
    'tanh(□)': ['', ['0'], '', 0],
    'lim n→∞ □': ['', ['1/n'], '', 0],
    'lim x→0 □': ['', ['sin(x)/x'], '', 1],
    'lim x→0+ □': ['', ['1/x'], '', '+∞'],
    'lim x→0- □': ['', ['1/x'], '', '−∞'],
    'lim x→∞ □': ['', ['1/x'], '', 0],
    'lim x→-∞ □': ['', ['1/x'], '', 0],
    'lim x→□ □': ['', ['2', 'x^2'], '', 4],
    'lim □→□ □': ['', ['t', '2', 't^2'], '', 4], // [EN] zmienna jako okienko — wypełniona inną literą niż x
    'lim x→□+ □': ['', ['2', '1/(x-2)'], '', '+∞'],
    'lim x→□- □': ['', ['2', '1/(x-2)'], '', '−∞'],
    '>': ['2x-4', [], '0', 'x ∈ (2, +∞)'],
    '<': ['x^2-4', [], '0', 'x ∈ (−2, 2)'],
    '≤': ['x^2-4', [], '0', 'x ∈ ⟨−2, 2⟩'],
    '≥': ['x^2-4', [], '0', 'x ∈ (−∞, −2⟩ ∪ ⟨2, +∞)'],
    '; ': ['x+y=5', [], 'x-y=1', 'x = 3, y = 2'],
    '□=□; □=□': ['', ['x+y', '5', 'x-y', '1'], '', 'x = 3, y = 2'],
    'a_1': ['2', [], '+4=10', 3],
    'a_n=□': ['', ['2n+1'], '', 'a₁ = 3, a₂ = 5, a₃ = 7, a₄ = 9, a₅ = 11'],
    'a_n': ['', [], '=2n+1', 'a₁ = 3, a₂ = 5, a₃ = 7, a₄ = 9, a₅ = 11'],
    'C(□; □)': ['', ['5', '2'], '', 10],
    // 2026-12-07: nowe klawisze w miejsce powtórek
    'miejsca zerowe □': ['', ['x^2-4'], '', 'x₁ = −2, x₂ = 2'],
    '□ dla x=□': ['', ['2x+1', '3'], '', 7],
    'delta □': ['', ['x^2-4x+3'], '', 4],
    'postać kanoniczna □': ['', ['x^2-4x+3'], '', 'f(x) = (x − 2)² − 1'],
    'dzielniki □': ['', ['12'], '', '1, 2, 3, 4, 6, 12'],
    'czy □ jest pierwsza': ['', ['97'], '', '97 jest liczbą pierwszą'],
    '□ na bin': ['', ['255'], '', '0b11111111'],
    '□ na hex': ['', ['255'], '', '0xFF'],
    '□ na dec': ['', ['0xff'], '', 255],
    'odchylenie(□; □; □)': ['', ['1', '2', '3'], '', Math.sqrt(2 / 3)],
    'wariancja(□; □; □)': ['', ['1', '2', '3'], '', 2 / 3],
    'arcctg(□)': ['', ['1'], '', 45],
    ' rad': ['sin(π/2', [], ')', 1],
    '′': ['sin(29°60', [], ')', 0.5],
    '″': ['tg(44°59′60', [], ')', 1],
    '□° na rad': ['', ['180'], '', Math.PI],
    '□ rad na °': ['', ['π/6'], '', 30],
    'tg^2(□)': ['', ['pi/4'], '', 1],
    'ctg^2(□)': ['', ['pi/4'], '', 1],
    'sec(□)': ['', ['60'], '', 2],
    'cosec(□)': ['', ['30'], '', 2],
    'd^2/dx^2 □': ['', ['x^3'], '', 'f″(x) = 6x'],
    'pochodna □ w x=□': ['', ['x^3', '2'], '', 12],
    'styczna □ w x=□': ['', ['x^2', '1'], '', 'y = 2x − 1'],
    'V(□; □)': ['', ['5', '2'], '', 20],
    'P(□)': ['', ['5'], '', 120],
    'Σ(k=□..□) □': ['', ['1', '5', 'k^2'], '', 55],
    'Σ(k=1..n) □': ['', ['k'], '', 'n(n + 1)/2'],
    'ciąg □; □; □; □': ['', ['2', '5', '8', '11'], '', 'aₙ = 3n − 1, kolejny: 14'],
    '→': ['lim x', [], '0 sin(x)/x', 1],
    '⇌': ['N2 + H2 ', [], ' NH3', 'N₂ + 3H₂ ⇌ 2NH₃'], // reakcja odwracalna (chemia K1): ta sama strzałka pod przytrzymaniem →
    'd/dx □': ['', ['x^2'], '', 'f′(x) = 2x'],
    'd/d□ □': ['', ['t', 't^3'], '', 'f′(t) = 3t²'], // [EN] najpierw okienko zmiennej, potem funkcja (jak na rysunku)
    '(□)′': ['', ['x^2'], '', 'f′(x) = 2x'], // pochodna zapisana kreską (pytanie Mateusza 2026-12-08)
    'całka □': ['', ['2x dx'], '', 'x² + C'],
    'całka □ od □ do □': ['', ['x^2', '0', '3'], '', 9],
    'pole między □ i □': ['', ['x^2', 'x'], '', 1 / 6],
    'pole pod □ od □ do □': ['', ['x^2', '0', '3'], '', 9],
    ' dx': ['całka 2x', [], '', 'x² + C'],
    '∞': ['lim n→', [], ' 1/n', 0],
    '-∞': ['lim x→', [], ' 1/x', 0],
    // K1 + K2 (2026-12-14): pełna macierz tryg./hiperb., sign, DMS, pochodna n-tego rzędu, ≠
    '≠': ['x^2-x=0; x', [], '0', 'x = 1'],
    'sign(□)': ['', ['-5'], '', -1],
    '□°□′': ['sin(', ['29', '60'], ')', 0.5],
    '□°□′□″': ['tg(', ['44', '59', '60'], ')', 1],
    'tgh(□)': ['', ['0'], '', 0],
    'ctgh(□)': ['', ['1'], '', 1 / Math.tanh(1)],
    'sech(□)': ['', ['0'], '', 1],
    'csch(□)': ['', ['1'], '', 1 / Math.sinh(1)],
    'arcsec(□)': ['', ['2'], '', 60],
    'arccosec(□)': ['', ['2'], '', 30],
    'arsinh(□)': ['', ['0'], '', 0],
    'arcosh(□)': ['', ['1'], '', 0],
    'artgh(□)': ['', ['0'], '', 0],
    'arctgh(□)': ['', ['2'], '', 0.5 * Math.log(3)],
    'arsech(□)': ['', ['1'], '', 0],
    'arcsch(□)': ['', ['1'], '', Math.asinh(1)],
    'pochodna rzędu □ z □': ['', ['3', 'x^4'], '', 'f‴(x) = 24x'],
    // Etap C4b: macierze i wyznaczniki
    '[[□, □], [□, □]]': ['', ['1', '2', '3', '4'], '', '[[1, 2], [3, 4]]'],
    '[[□, □, □], [□, □, □], [□, □, □]]': ['', ['1', '0', '0', '0', '1', '0', '0', '0', '1'], '', '[[1, 0, 0], [0, 1, 0], [0, 0, 1]]'],
    'det([[□, □], [□, □]])': ['', ['1', '2', '3', '4'], '', -2],
    'odwrotna [[□, □], [□, □]]': ['', ['1', '2', '3', '4'], '', '[[−2, 1], [3/2, −1/2]]'],
};

function fillSlots(tpl, fills) {
    let i = 0;
    return tpl.replace(/\u25A1/g, () => (i < fills.length ? fills[i++] : ''));
}
function checkKey(k, where) {
    k = K.view(k, '');
    if (k.act || k.smart) return;
    const raw = k.tpl || k.ins || '';
    const s = SAMPLE[raw];
    if (!s) { ok(where + ': brak przykładu dla ' + JSON.stringify(raw), false); return; }
    const q = s[0] + fillSlots(raw, s[1]) + s[2];
    const got = val(q);
    ok(where + ' ' + JSON.stringify(q) + ' = ' + s[3], typeof s[3] === 'number' ? near(got, s[3]) : got === s[3], got);
}
if (K.PAGES) {
    for (const [name, keys] of Object.entries(K.PAGES)) {
        for (const k of keys) {
            if (k.gap) continue;
            checkKey(k, name + '/' + k.label);
            for (const a of K.view(k, '').alts || []) checkKey(a, name + '/' + k.label + '→' + a.label);
        }
    }
}

// 3. Hybrydowy cornerHint (1–2 krótkie → rogi; 3+ lub dłuższe → dot; nigdy oba naraz)
const byBasic = (l) => K.PAGES && K.PAGES.basic && K.PAGES.basic.find((k) => k.label === l);
const byCalc = (l) => K.PAGES && K.PAGES.calc && K.PAGES.calc.find((k) => k.label === l);
const byFn = (l) => K.PAGES && K.PAGES.fn && K.PAGES.fn.find((k) => k.label === l);
const byTrigTop = (l) => K.PAGES && K.PAGES.trig && K.PAGES.trig.find((k) => k.label === l);

ok('cornerHint (□) → { tl: "()", tr: "′" } (|□| tylko na „f(x) log”, (□)′ spod d/dx)', JSON.stringify(K.cornerHint(byBasic('(□)'))) === JSON.stringify({ tl: '()', tr: '′' }), byBasic('(□)') && K.cornerHint(byBasic('(□)')));
ok('cornerHint × → { tr: "n!" }', JSON.stringify(K.cornerHint(byBasic('×'))) === JSON.stringify({ tr: 'n!' }), byBasic('×') && K.cornerHint(byBasic('×')));
ok('cornerHint ÷ → { tr: "mod" }', JSON.stringify(K.cornerHint(byBasic('÷'))) === JSON.stringify({ tr: 'mod' }), byBasic('÷') && K.cornerHint(byBasic('÷')));
ok('cornerHint ∞ → { tr: "−∞" }', JSON.stringify(K.cornerHint(byCalc('∞'))) === JSON.stringify({ tr: '−∞' }), byCalc('∞') && K.cornerHint(byCalc('∞')));
ok('cornerHint lim_{x→□} → { dot: true }', JSON.stringify(K.cornerHint(byCalc('lim_{x→□}'))) === JSON.stringify({ dot: true }), byCalc('lim_{x→□}') && K.cornerHint(byCalc('lim_{x→□}')));
ok('cornerHint lim_{x→□⁺} → { tr: "0⁺" }', JSON.stringify(K.cornerHint(byCalc('lim_{x→□⁺}'))) === JSON.stringify({ tr: '0⁺' }), byCalc('lim_{x→□⁺}') && K.cornerHint(byCalc('lim_{x→□⁺}')));
ok('cornerHint lim_{x→□⁻} → { tr: "0⁻" }', JSON.stringify(K.cornerHint(byCalc('lim_{x→□⁻}'))) === JSON.stringify({ tr: '0⁻' }), byCalc('lim_{x→□⁻}') && K.cornerHint(byCalc('lim_{x→□⁻}')));
for (const fn of ['sin', 'cos', 'tg', 'ctg']) {
    ok('cornerHint ' + fn + ' → { tr: "²" }', JSON.stringify(K.cornerHint(byTrigTop(fn))) === JSON.stringify({ tr: '²' }), byTrigTop(fn) && K.cornerHint(byTrigTop(fn)));
}
ok('cornerHint > → { dot: true }', JSON.stringify(K.cornerHint(byBasic('>'))) === JSON.stringify({ dot: true }), byBasic('>') && K.cornerHint(byBasic('>')));
ok('basic ma □^□ (nie □ⁿ) i alt ^□√□ (nie ⁿ√□) oraz alt ≠',
    !!byBasic('□^□') && !byBasic('□ⁿ') &&
    (byBasic('√□')?.alts || []).some((a) => a.label === '^□√□') &&
    !(byBasic('√□')?.alts || []).some((a) => a.label === 'ⁿ√□') &&
    (byBasic('>')?.alts || []).some((a) => a.label === '≠'),
    { pow: byBasic('□^□')?.label, rootAlts: byBasic('√□')?.alts?.map((a) => a.label) });
ok('e jest na karcie fn (nie pod π na basic)', !!byFn('e') && !(byBasic('π')?.alts || []).some((a) => a.label === 'e'));
ok('cornerHint układ → { tr: ";" }', JSON.stringify(K.cornerHint(byFn('układ'))) === JSON.stringify({ tr: ';' }), byFn('układ') && K.cornerHint(byFn('układ')));
ok('abs(x-2)=5 liczy się w silniku', val('abs(x-2)=5') === 'x₁ = −3, x₂ = 7', val('abs(x-2)=5'));
ok('abs(x-2)≤3 liczy się w silniku', val('abs(x-2)≤3') === 'x ∈ ⟨−1, 5⟩', val('abs(x-2)≤3'));
// Indeks dolny □_□ (smart: 'sub') na karcie fn i aₙ= na karcie calc
const subKey = byFn('□_□');
ok('klawisz □_□ istnieje na karcie fn z smart: "sub"', !!(subKey && subKey.smart === 'sub'), subKey);
if (subKey) {
    const s1 = K.insertTemplate('', 0, 0, subKey);
    ok('□_□ na pustym → □_□, sel [0,1]', s1.value === '□_□' && s1.selStart === 0 && s1.selEnd === 1, s1);
    const s2 = K.insertTemplate('a', 1, 1, subKey);
    ok('□_□ po literze „a” → a_□, sel [2,3]', s2.value === 'a_□' && s2.selStart === 2 && s2.selEnd === 3, s2);
    const s3 = K.insertTemplate('2+', 2, 2, subKey);
    ok('□_□ po „2+” → 2+□_□, sel [2,3]', s3.value === '2+□_□' && s3.selStart === 2 && s3.selEnd === 3, s3);
}
ok('⌫ na pustym □_□ usuwa cały szablon', K.smartBackspace('□_□', 0, 1).value === '', K.smartBackspace('□_□', 0, 1));
ok('⌫ na pustym a_n=□ usuwa cały szablon', K.smartBackspace('a_n=□', 4, 5).value === '', K.smartBackspace('a_n=□', 4, 5));
ok('incompleteHint a_□ → indeks', /indeks/i.test(K.incompleteHint('a_□') || ''), K.incompleteHint('a_□'));
ok('incompleteHint a_n=□ → ciąg', /ciąg/i.test(K.incompleteHint('a_n=□') || ''), K.incompleteHint('a_n=□'));
// Paczka 3: C(n;k), Σ, ciąg — smartBackspace, varFor i incompleteHint
ok('zmienna po Σ(k=1..5) → k', K.varFor('Σ(k=1..5) ') === 'k', K.varFor('Σ(k=1..5) '));
ok('⌫ na pustym C(□; □) usuwa szablon', K.smartBackspace('C(□; □)', 2, 3).value === '', K.smartBackspace('C(□; □)', 2, 3));
ok('⌫ na pustym Σ(k=□..□) □ usuwa szablon', K.smartBackspace('Σ(k=□..□) □', 4, 5).value === '', K.smartBackspace('Σ(k=□..□) □', 4, 5));
ok('⌫ na pustym ciąg □; □; □; □ usuwa szablon', K.smartBackspace('ciąg □; □; □; □', 5, 6).value === '', K.smartBackspace('ciąg □; □; □; □', 5, 6));
ok('incompleteHint Σ(k=□..□) □ → sum', /sum|granic/i.test(K.incompleteHint('Σ(k=□..□) □') || ''), K.incompleteHint('Σ(k=□..□) □'));
ok('incompleteHint ciąg □; □; □; □ → ciąg', /ciąg|wyraz/i.test(K.incompleteHint('ciąg □; □; □; □') || ''), K.incompleteHint('ciąg □; □; □; □'));
// Nowe warianty klawiatury: rozwiąż/uprość/rozłóż/wierzchołek, mod→NWD/NWW, min→mediana, Σ→1..n, f′→po t
ok('rozwiąż ma warianty uprość/rozłóż', (byFn('rozwiąż')?.alts || []).map(a => a.label).join(',') === 'uprość,rozłóż', byFn('rozwiąż')?.alts);
ok('Δ ma warianty wierzchołek/kanoniczna', (byFn('Δ')?.alts || []).map(a => a.label).join(',') === 'wierzchołek,kanoniczna', byFn('Δ')?.alts);
ok('NWD ma wariant NWW', (byFn('NWD')?.alts || []).map(a => a.label).join(',') === 'NWW', byFn('NWD')?.alts);
ok('średnia ma wariant mediana', (byFn('średnia')?.alts || []).some(a => a.label === 'mediana'), byFn('średnia')?.alts);
// Bez powtórek (2026-12-07, wzór: Photomath): każde wstawienie — klawisz i wariant spod przytrzymania — jest w jednym
// miejscu całej klawiatury. Porównuję to, co klawisz robi (tpl/ins/act/smart/zmienna), a nie napis na nim.
{
    const what = (k) => k.var ? 'zmienna' : k.tpl != null ? 'tpl:' + k.tpl : k.ins != null ? 'ins:' + k.ins.trim() : k.act != null ? 'act:' + k.act : k.smart ? 'smart:' + k.smart : null;
    const seen = {};
    for (const [tab, keys] of Object.entries(K.PAGES)) for (const k of keys) {
        if (k.gap) continue;
        for (const [x, where] of [[k, tab + '/' + k.label]].concat((k.alts || []).map((a) => [a, tab + '/' + k.label + '→' + a.label]))) {
            const w = what(x);
            ok('„' + where + '” robi coś (' + w + ')', !!w);
            if (w === 'act:=' && x === k) continue; // [EN] „=” liczy; wstawienie znaku = to osobna rzecz (ins:=)
            ok('„' + where + '” jedyne miejsce dla ' + w + (seen[w] ? ' (już: ' + seen[w] + ')' : ''), !seen[w]);
            seen[w] = seen[w] || where;
        }
    }
    // [EN] ta sama funkcja innym zapisem też jest powtórką
    for (const [a, b] of [['tpl:1/(□)', 'ins:^(-1)'], ['tpl:e^(□)', 'tpl:exp(□)'], ['tpl:abs(□)', 'tpl:|□|']]) ok('nie ma naraz ' + a + ' i ' + b, !(seen[a] && seen[b]));
    for (const id of ['trig', 'calc', 'fn']) ok('karta ' + id + ' bez x, π, nawiasów i ułamka (są na „+ − × ÷”)', !K.PAGES[id].some((k) => k.var || ['(□)', '□/□', '□^□', '□ⁿ', 'π'].includes(k.label)));
}
ok('Σ ma wariant Σ 1..n (cornerHint { tr: "1…n" })', JSON.stringify(K.cornerHint(byCalc('Σ_k=□^□'))) === JSON.stringify({ tr: '1…n' }), K.cornerHint(byCalc('Σ_k=□^□')));
ok('d/dx □ ma wariant d/d□ □', (byCalc('d/dx □')?.alts || []).some(a => a.tpl === 'd/d□ □' && a.label === 'd/d□ □'), byCalc('d/dx □')?.alts);
// (□)′ mieszka pod nawiasem (□) na + − × ÷, a nie pod d/dx — jedna funkcja w jednym miejscu (Mateusz 2026-12-15)
ok('(□)′ tylko pod (□), nie pod d/dx □', (byBasic('(□)')?.alts || []).some(a => a.tpl === '(□)′') && !(byCalc('d/dx □')?.alts || []).some(a => a.tpl === '(□)′'), { paren: byBasic('(□)')?.alts, ddx: byCalc('d/dx □')?.alts });
for (const t of ['uprość □', 'rozłóż □', 'wierzchołek □', 'nwd(□; □)', 'nww(□; □)', 'mediana(□; □; □)', 'Σ(k=1..n) □', 'd/d□ □']) {
    const at = t.indexOf('□'), r = K.smartBackspace(t, at, at + 1);
    ok('⌫ na pustym ' + t + ' usuwa szablon', r.value === '' && r.selStart === 0, r);
}
ok('mediana(2; 8; 4) i mediana 2 8 4 obie dają 4', val('mediana(2; 8; 4)') === 4 && val('mediana 2 8 4') === 4, [val('mediana(2; 8; 4)'), val('mediana 2 8 4')]);
ok('incompleteHint pochodna t^3 po □ → zmienn', /zmienn/i.test(K.incompleteHint('pochodna t^3 po □') || ''), K.incompleteHint('pochodna t^3 po □'));
for (const [name, k] of [['π', byBasic('π')], ['√□', byBasic('√□')], ['□^□', byBasic('□^□')], ['□/□', byBasic('□/□')], ['x', K.view(byBasic('x'), '')], ['min', byFn('min')], ['zaokr.', byFn('zaokr.')]]) {
    const h = k ? K.cornerHint(k) : null;
    ok('cornerHint ' + name + ' → { dot: true }', JSON.stringify(h) === JSON.stringify({ dot: true }), h);
}
ok('cornerHint 7 → {}', JSON.stringify(K.cornerHint(byBasic('7'))) === '{}');

// 4. Zmienna dynamiczna z granicy
const VAR = byBasic('x');
ok('zmienna: pusto → x', K.view(VAR, '').label === 'x');
ok('zmienna: po „lim n→∞ ” → n', K.view(VAR, 'lim n→∞ ').label === 'n' && K.view(VAR, 'lim n→∞ ').alts.some((a) => a.label === 'x'));
ok('zmienna: „przy t → 0” → t', K.varFor('granica sin(t)/t przy t → 0') === 't');
ok('zmienna: ostatnia granica wygrywa', K.varFor('lim n→∞ 1/n + lim k→∞ ') === 'k');

// 5. Szablony □: insertTemplate
const fracKey = byBasic('□/□');
const sqrtKey = byBasic('√□');
const r1 = K.insertTemplate('', 0, 0, fracKey);
ok('□/□ na pustym → (□)/(□), sel [1,2]', r1.value === '(□)/(□)' && r1.selStart === 1 && r1.selEnd === 2, r1);
const r2 = K.insertTemplate('5', 1, 1, fracKey);
ok('□/□ po „5” → 5/(□), sel [3,4]', r2.value === '5/(□)' && r2.selStart === 3 && r2.selEnd === 4, r2);
const r3 = K.insertTemplate('(2n+1', 5, 5, fracKey);
ok('□/□ po „(2n+1” → (2n+1)/(□), sel [8,9]', r3.value === '(2n+1)/(□)' && r3.selStart === 8 && r3.selEnd === 9, r3);
// v1.08.27: nawias za kursorem już domyka grupę — ułamek zostaje w środku, bez nadmiarowego „)” (było sqrt(123456)/(□)))
for (const [v, at, want] of [['sqrt(123456)', 11, 'sqrt(123456/(□))'], ['2*(3+4)', 6, '2*(3+4/(□))'], ['((2n+1)', 6, '((2n+1)/(□))'], ['((2n+1)', 7, '((2n+1))/(□)']]) {
    const r = K.insertTemplate(v, at, at, fracKey);
    ok('□/□ w „' + v + '” na ' + at + ' → ' + want, r.value === want && r.value.split('(').length === r.value.split(')').length, r);
}
const r4 = K.insertTemplate('(□)/(□)', 1, 2, { label: '7', ins: '7' });
ok('cyfra na zaznaczonym □ zastępuje □', r4.value === '(7)/(□)' && r4.selStart === 2 && r4.selEnd === 2, r4);
const r5 = K.insertTemplate('(□)/(□)', 1, 2, sqrtKey);
ok('zagnieżdżenie √□ w liczniku (□)/(□)', r5.value === '(sqrt(□))/(□)' && r5.selStart === 6 && r5.selEnd === 7, r5);
const fracInv = fracKey && fracKey.alts && fracKey.alts.find((a) => a.label === '1/□');
const r6 = K.insertTemplate('', 0, 0, fracInv);
ok('wariant 1/□ → 1/(□), sel [3,4]', r6.value === '1/(□)' && r6.selStart === 3 && r6.selEnd === 4, r6);
// Wariant () na klawiszu (□): inteligentny nawias jak w standardowej klawiaturze 4×5
const parenKey = byBasic('(□)');
const parenSmart = parenKey && parenKey.alts && parenKey.alts.find((a) => a.label === '()');
ok('klawisz (□) ma wariant () z smart: "paren"', !!(parenSmart && parenSmart.smart === 'paren'), parenSmart);
if (parenSmart) {
    const p1 = K.insertTemplate('', 0, 0, parenSmart);
    ok('() na pustym → "("', p1.value === '(' && p1.selStart === 1 && p1.selEnd === 1, p1);
    const p2 = K.insertTemplate('2+', 2, 2, parenSmart);
    ok('() po "2+" → "2+("', p2.value === '2+(' && p2.selStart === 3 && p2.selEnd === 3, p2);
    const p3 = K.insertTemplate('(2+3', 4, 4, parenSmart);
    ok('() po "(2+3" → "(2+3)"', p3.value === '(2+3)' && p3.selStart === 5 && p3.selEnd === 5, p3);
    const p4 = K.insertTemplate('2*(3+4', 6, 6, parenSmart);
    ok('() domyka wyrażenie i liczy się w silniku: 2*(3+4) = 14', p4.value === '2*(3+4)' && near(val(p4.value), 14), p4);
    const p5 = K.insertTemplate('((', 2, 2, parenSmart);
    ok('() po "((" otwiera nowy "("', p5.value === '(((', p5);
    const p6 = K.insertTemplate('lim n→∞ (2n+1', 13, 13, parenSmart);
    ok('() domyka po zmiennej/liczbie w granicy', p6.value === 'lim n→∞ (2n+1)', p6);
    const p8 = K.insertTemplate('sqrt(12)', 7, 7, parenSmart);
    ok('() w „sqrt(12|)” otwiera „(”, bo nawias już jest domknięty', p8.value === 'sqrt(12()', p8);
    const p7 = K.insertTemplate('(□)/(□)', 1, 2, parenSmart);
    ok('() na zaznaczonym □ wstawia "("', p7.value === '(()/(□)' && p7.selStart === 2 && p7.selEnd === 2, p7);
}

// 6. Kursor: moveCursor
const m1 = K.moveCursor('(2n+1)/(□)', 6, 6, 1);
ok('moveCursor → skacze na □ w mianowniku', m1.selStart === 8 && m1.selEnd === 9, m1);
const m2 = K.moveCursor('(□)/(□)', 1, 2, 1);
ok('moveCursor → z 1. □ na 2. □', m2.selStart === 5 && m2.selEnd === 6, m2);
const m3 = K.moveCursor('(□)/(□)', 5, 6, -1);
ok('moveCursor ← z 2. □ na 1. □', m3.selStart === 1 && m3.selEnd === 2, m3);
const m4 = K.moveCursor('12 + 34', 4, 4, -1);
ok('moveCursor ← w zwykłym tekście o 1 znak', m4.selStart === 3 && m4.selEnd === 3, m4);
const m5 = K.moveCursor('12 + 34', 7, 7, 1);
ok('moveCursor → zatrzymuje się na końcu', m5.selStart === 7 && m5.selEnd === 7, m5);

// 7. smartBackspace
const b1 = K.smartBackspace('(sqrt(□))/(□)', 6, 7);
ok('smartBackspace na pustym sqrt(□) w liczniku przywraca □', b1.value === '(□)/(□)' && b1.selStart === 1 && b1.selEnd === 2, b1);
const b2 = K.smartBackspace('sqrt(□)', 5, 6);
ok('smartBackspace na całym pustym sqrt(□) → ""', b2.value === '' && b2.selStart === 0 && b2.selEnd === 0, b2);
const b3 = K.smartBackspace('(□)/(□)', 1, 2);
ok('smartBackspace na całym pustym (□)/(□) → ""', b3.value === '' && b3.selStart === 0 && b3.selEnd === 0, b3);
const b4 = K.smartBackspace('123', 3, 3);
ok('smartBackspace w zwykłym tekście', b4.value === '12' && b4.selStart === 2 && b4.selEnd === 2, b4);
const b5 = K.smartBackspace('1234', 1, 3);
ok('smartBackspace z zaznaczeniem usuwa zaznaczenie', b5.value === '14' && b5.selStart === 1 && b5.selEnd === 1, b5);
// Review Focus #2, #4 i #5: (2)/(□) / (1)/(□), zagnieżdżenia poza nawiasami, (□)/(5), kursor obok □
const b6 = K.smartBackspace('(2)/(□)', 5, 6);
ok('smartBackspace na (2)/(□) cofa kursor na koniec licznika (2|)/(□)', b6.value === '(2)/(□)' && b6.selStart === 2 && b6.selEnd === 2, b6);
const b6b = K.smartBackspace('(1)/(□)', 5, 6);
ok('smartBackspace na (1)/(□) cofa kursor na koniec licznika (1|)/(□)', b6b.value === '(1)/(□)' && b6b.selStart === 2 && b6b.selEnd === 2, b6b);
const b6c = K.smartBackspace('(1)/(□)', 6, 6);
ok('smartBackspace z kursorem za □ w (1)/(□|) cofa do licznika (1|)/(□)', b6c.value === '(1)/(□)' && b6c.selStart === 2 && b6c.selEnd === 2, b6c);
{
    // Pełna sekwencja ⌫ od (1)/(2)| do pustego pola bez rozbijania ułamka (jak w Photomacie)
    let st = { value: '(1)/(2)', selStart: 7, selEnd: 7 };
    const steps = [];
    const fmt = (o) => o.value.slice(0, o.selStart) + (o.selEnd > o.selStart ? '[' + o.value.slice(o.selStart, o.selEnd) + ']' : '|') + o.value.slice(o.selEnd);
    for (let i = 0; i < 5; i++) { st = K.smartBackspace(st.value, st.selStart, st.selEnd); steps.push(fmt(st)); }
    ok('sekwencja ⌫×5 na (1)/(2)|: wejście → □ → licznik → □/□ → pusto', JSON.stringify(steps) === JSON.stringify([
        '(1)/(2|)', '(1)/([□])', '(1|)/(□)', '([□])/(□)', '|'
    ]), steps);
    // Funkcja w liczniku (sin(x))/(□) cofa do licznika i schodzi do zera; gołe sin(x)/(□) i inne ogony nawiasowe (^, /, _, C/V/P) usuwają /(□) bez zostawiania osieroconego /(□)
    const bFnWrap = K.smartBackspace('(sin(x))/(□)', 10, 11);
    ok('⌫ na (sin(x))/(□) cofa do licznika (sin(x)|)/(□)', bFnWrap.value === '(sin(x))/(□)' && bFnWrap.selStart === 7 && bFnWrap.selEnd === 7, bFnWrap);
    const bFnBare = K.smartBackspace('sin(x)/(□)', 8, 9);
    ok('⌫ na gołym sin(x)/(□) usuwa /(□) → sin(x)', bFnBare.value === 'sin(x)' && bFnBare.selStart === 6 && bFnBare.selEnd === 6, bFnBare);
    for (const base of ['e^(x)', '2^(3)', '1/(2)', 'a_(1)', 'C(5; 2)', 'V(5; 2)', 'P(5)']) {
        const expr = base + '/(□)';
        const at = expr.indexOf('□');
        const res = K.smartBackspace(expr, at, at + 1);
        ok('⌫ na ' + expr + ' usuwa /(□) → ' + base, res.value === base && res.selStart === base.length && res.selEnd === base.length, res);
    }
    const bDivWrap = K.smartBackspace('2/((1)/(□))', 8, 9);
    ok('⌫ na 2/((1)/(□)) dalej cofa do licznika → 2/((1|)/(□))', bDivWrap.value === '2/((1)/(□))' && bDivWrap.selStart === 5 && bDivWrap.selEnd === 5, bDivWrap);
}
const b7 = K.smartBackspace('lim n→∞ sqrt(□)', 13, 14);
ok('smartBackspace na lim n→∞ sqrt(□) przywraca □ → lim n→∞ □', b7.value === 'lim n→∞ □' && b7.selStart === 8 && b7.selEnd === 9, b7);
const b8 = K.smartBackspace('min(sqrt(□); □)', 9, 10);
ok('smartBackspace na min(sqrt(□); □) przywraca □ → min(□; □)', b8.value === 'min(□; □)' && b8.selStart === 4 && b8.selEnd === 5, b8);
const b9 = K.smartBackspace('całka sqrt(□) od □ do □', 11, 12);
ok('smartBackspace na całka sqrt(□) od □ do □ przywraca □', b9.value === 'całka □ od □ do □' && b9.selStart === 6 && b9.selEnd === 7, b9);
const b10 = K.smartBackspace('(□)/(5)', 1, 2);
ok('smartBackspace na (□)/(5) nie zostawia zepsutego /(5)', b10.value === '(5)', b10);
// 2026-12-09 (nagranie 17:01): ⌫ za „)” wchodzi do nawiasu — niewidoczne domknięcia √ i ułamka nie znikają po cichu
{
    const v = 'pochodna 646sqrt(66/(46))';
    let s = { value: v, selStart: v.length, selEnd: v.length };
    const trail = [];
    // [x] = zaznaczenie, | = kursor
    const show = (o) => o.value.slice(0, o.selStart) + (o.selEnd > o.selStart ? '[' + o.value.slice(o.selStart, o.selEnd) + ']' : '|') + o.value.slice(o.selEnd);
    for (let i = 0; i < 4; i++) { s = K.smartBackspace(s.value, s.selStart, s.selEnd); trail.push(show(s)); }
    ok('⌫ za „))” najpierw wchodzi do mianownika, potem kasuje cyfry', JSON.stringify(trail) === JSON.stringify([
        'pochodna 646sqrt(66/(46)|)', 'pochodna 646sqrt(66/(46|))', 'pochodna 646sqrt(66/(4|))', 'pochodna 646sqrt(66/([□]))'
    ]), trail);
    let r = { value: 'sqrt(5)', selStart: 7, selEnd: 7 };
    for (let i = 0; i < 3; i++) r = K.smartBackspace(r.value, r.selStart, r.selEnd);
    ok('⌫⌫⌫ za sqrt(5): wejście, okienko □, cały pierwiastek znika', r.value === '' && r.selStart === 0, r);
    // 2026-12-10 (nagranie 19:05): zwykły widoczny nawias (65×6) kasuje „)” normalnie, zamiast blokować kasowanie
    const p1 = K.smartBackspace('(65×6)', 6, 6);
    ok('⌫ za zwykłym „)” w (65×6) kasuje „)” → (65×6', p1.value === '(65×6' && p1.selStart === 5 && p1.selEnd === 5, p1);
    const p2 = K.smartBackspace('2*(3+4)', 7, 7);
    ok('⌫ za zwykłym „)” w 2*(3+4) kasuje „)” → 2*(3+4', p2.value === '2*(3+4' && p2.selStart === 6, p2);
    const p3 = K.smartBackspace('sin(x+1)', 8, 8);
    ok('⌫ za widocznym „)” w sin(x+1) kasuje „)” → sin(x+1', p3.value === 'sin(x+1' && p3.selStart === 7, p3);
    const p4 = K.smartBackspace('2^(3)', 5, 5);
    ok('⌫ za niewidocznym „)” w 2^(3) wchodzi do wykładnika', p4.value === '2^(3)' && p4.selStart === 4, p4);
    const p5 = K.smartBackspace('2×((3)/(4))', 11, 11);
    ok('⌫ za osłoną ułamka 2×((3)/(4)) wchodzi do środka', p5.value === '2×((3)/(4))' && p5.selStart === 10, p5);
    const p6 = K.smartBackspace('abs(-3)', 7, 7);
    ok('⌫ za abs(-3) wchodzi do środka |…|', p6.value === 'abs(-3)' && p6.selStart === 6, p6);
    const p7 = K.smartBackspace('65×6)', 5, 5);
    ok('⌫ za samotnym „)” bez pary kasuje „)”', p7.value === '65×6' && p7.selStart === 4, p7);
}
// v1.06.69 (nagranie IMG_1324): ⌫ na □, za którym stoi treść, kasuje samo □ — nie cały szablon lim
const c1 = K.smartBackspace('lim n→∞ □(n+2)/(2n+1)', 8, 9);
ok('⌫ na □ przed treścią usuwa samo □ (lim zostaje)', c1.value === 'lim n→∞ (n+2)/(2n+1)' && c1.selStart === 8 && c1.selEnd === 8, c1);
const c1b = K.smartBackspace('lim n→∞ □(n+2)', 9, 9);
ok('⌫ z kursorem tuż za □ przed treścią usuwa samo □', c1b.value === 'lim n→∞ (n+2)' && c1b.selStart === 8, c1b);
const c3 = K.smartBackspace('(□)/(□)', 5, 6);
ok('⌫ w mianowniku całkiem pustego ułamka usuwa cały ułamek', c3.value === '' && c3.selStart === 0, c3);
const c4 = K.smartBackspace('lim n→∞ □', 8, 9);
ok('⌫ na całkiem pustym lim usuwa cały szablon', c4.value === '' && c4.selStart === 0, c4);
const c5 = K.smartBackspace('2+lim n→∞ □', 11, 11);
ok('⌫ za pustym lim usuwa szablon, zostawia 2+', c5.value === '2+' && c5.selStart === 2, c5);
const c6 = K.smartBackspace('log_□(□)', 4, 5);
ok('⌫ na pustym log_□(□) usuwa cały szablon', c6.value === '' && c6.selStart === 0, c6);
const c6b = K.smartBackspace('□=□; □=□', 0, 1);
ok('⌫ na pustym □=□; □=□ usuwa cały układ', c6b.value === '' && c6b.selStart === 0, c6b);
const c6c = K.smartBackspace('lim x→□+ □', 6, 7);
ok('⌫ na pustym lim x→□+ □ usuwa całą granicę', c6c.value === '' && c6c.selStart === 0, c6c);
// nagranie 2026-12-02 17:34: ⌫ w pustym (□) za liczbą kasował też liczbę („458(□)” brane za funkcję „458”)
const c7 = K.smartBackspace('(546)/(458(□))', 11, 12);
ok('⌫ w pustym (□) za liczbą usuwa tylko (□), liczba zostaje', c7.value === '(546)/(458)' && c7.selStart === 10, c7);
const c8 = K.smartBackspace('2n(□)', 3, 4);
ok('⌫ w pustym (□) za literą usuwa tylko (□)', c8.value === '2n' && c8.selStart === 2, c8);
for (const t of ['sin(□)', 'cos^2(□)', 'log_2(□)', 'arctg(□)', 'abs(□)', 'max(□; □)', '∛(□)']) {
  const at = t.indexOf('□'), r = K.smartBackspace('3+' + t, at + 2, at + 3);
  ok('⌫ na pustym ' + t + ' usuwa całą funkcję', r.value === '3+' && r.selStart === 2, r);
}
// nagranie 2026-12-02 18:21: ⌫ ostatniego znaku w mianowniku zostawiało „/()” — okienko □ ma wrócić
const d1 = K.smartBackspace('(5)/(i)', 6, 6);
ok('⌫ ostatniego znaku w (…) przywraca □ i je zaznacza', d1.value === '(5)/(□)' && d1.selStart === 5 && d1.selEnd === 6, d1);
const d2 = K.smartBackspace('lim n→∞ (2n)/(ab)', 16, 16);
ok('⌫ nie-ostatniego znaku w (…) — zwykłe kasowanie', d2.value === 'lim n→∞ (2n)/(a)' && d2.selStart === 15, d2);
const d3 = K.smartBackspace('sqrt(7)', 6, 6);
ok('⌫ ostatniego znaku w sqrt(…) przywraca □', d3.value === 'sqrt(□)' && d3.selStart === 5 && d3.selEnd === 6, d3);
const d4 = K.smartBackspace('2*(3', 4, 4);
ok('⌫ w niedomkniętym nawiasie — zwykłe kasowanie', d4.value === '2*(' && d4.selStart === 3, d4);
// nagranie 2026-12-02 18:21: □/□ po „×”, „:”, „/”, „^” — osobny ułamek (w nawiasie), nie wszystko pod jedną kreską
{ const fr = Object.values(K.PAGES).flat().find(k => k && k.smart === 'frac');
  for (const op of ['*', '×', '·', ':', '÷', '/', '^']) {
    const v = '(a+1)' + op, r = K.insertTemplate(v, v.length, v.length, fr);
    ok('□/□ po „' + op + '” → ((□)/(□))', r.value === v + '((□)/(□))' && r.selStart === v.length + 2 && r.selEnd === v.length + 3, r);
  }
  for (const op of ['+', '-', '−', '(']) {
    const v = '5' + op, r = K.insertTemplate(v, v.length, v.length, fr);
    ok('□/□ po „' + op + '” → (□)/(□) bez dodatkowego nawiasu', r.value === v + '(□)/(□)', r);
  } }
const rAdj = K.insertTemplate('(□)/(□)', 2, 2, { label: '7', ins: '7' });
ok('insertTemplate z kursorem tuż za □ [2,2] też podmienia □', rAdj.value === '(7)/(□)' && rAdj.selStart === 2 && rAdj.selEnd === 2, rAdj);

// 8. incompleteHint i activeSlotIndex
ok('incompleteHint (2)/(□) → mianownik', /mianownik/i.test(K.incompleteHint('(2)/(□)') || ''), K.incompleteHint('(2)/(□)'));
ok('incompleteHint (□)/(□) → licznik', /licznik/i.test(K.incompleteHint('(□)/(□)') || ''), K.incompleteHint('(□)/(□)'));
ok('incompleteHint 2^(□) → wykładnik', /wykładnik/i.test(K.incompleteHint('2^(□)') || ''), K.incompleteHint('2^(□)'));
// Audyt #17 i #18: □^□ po operatorze daje □^(□), a całka □ od □ do □ podpowiada najpierw całkę (bo tam stoi kursor)
{
    const powKey = byBasic('□^□');
    const pAfterOp = K.insertTemplate('sqrt(9)+', 8, 8, powKey);
    ok('□^□ po operatorze sqrt(9)+ → sqrt(9)+□^(□)', pAfterOp.value === 'sqrt(9)+□^(□)' && pAfterOp.selStart === 8 && pAfterOp.selEnd === 9, pAfterOp);
    const pEmpty = K.insertTemplate('', 0, 0, powKey);
    ok('□^□ na pustym → □^(□)', pEmpty.value === '□^(□)' && pEmpty.selStart === 0 && pEmpty.selEnd === 1, pEmpty);
    const pAfterNum = K.insertTemplate('2', 1, 1, powKey);
    ok('□^□ po liczbie 2 → 2^(□)', pAfterNum.value === '2^(□)' && pAfterNum.selStart === 3 && pAfterNum.selEnd === 4, pAfterNum);
    ok('incompleteHint całka □ od □ do □ → całkę (zgodnie z aktywnym okienkiem)', /całk/i.test(K.incompleteHint('całka □ od □ do □') || ''), K.incompleteHint('całka □ od □ do □'));
    ok('incompleteHint całka x^2 od □ do □ → granice', /granic/i.test(K.incompleteHint('całka x^2 od □ do □') || ''), K.incompleteHint('całka x^2 od □ do □'));
}
ok('incompleteHint lim x→□ □ → granic', /granic/i.test(K.incompleteHint('lim x→□ □') || ''), K.incompleteHint('lim x→□ □'));
ok('incompleteHint sqrt(□) → niepusta podpowiedź', !!K.incompleteHint('sqrt(□)'), K.incompleteHint('sqrt(□)'));
ok('incompleteHint sqrt( → niepusta podpowiedź', !!K.incompleteHint('sqrt('), K.incompleteHint('sqrt('));
ok('incompleteHint (2n+1)/(6n+5) → null', K.incompleteHint('(2n+1)/(6n+5)') === null, K.incompleteHint('(2n+1)/(6n+5)'));
ok('incompleteHint "" → null', K.incompleteHint('') === null);

ok('activeSlotIndex (□)/(□) [1,2] → 0', K.activeSlotIndex('(□)/(□)', 1, 2) === 0, K.activeSlotIndex('(□)/(□)', 1, 2));
ok('activeSlotIndex (□)/(□) [5,6] → 1', K.activeSlotIndex('(□)/(□)', 5, 6) === 1, K.activeSlotIndex('(□)/(□)', 5, 6));
ok('activeSlotIndex (□)/(□) [0,0] → -1', K.activeSlotIndex('(□)/(□)', 0, 0) === -1, K.activeSlotIndex('(□)/(□)', 0, 0));
ok('activeSlotIndex 2+2 [1,1] → -1', K.activeSlotIndex('2+2', 1, 1) === -1);

// Audyt #66: funkcje z listą nie dostają podpowiedzi „układ równań”, a układ dalej tak
for (const fn of ['avg', 'mediana', 'odchylenie', 'wariancja', 'min', 'max', 'sum', 'nwd', 'nww']) {
    const h = K.incompleteHint(fn + '(□; □)');
    ok('incompleteHint ' + fn + '(□; □) → liczby, nie układ', /liczby/i.test(h || '') && !/układ/i.test(h || ''), h);
    const h2 = K.incompleteHint(fn + '(2; 4; □)');
    ok('incompleteHint ' + fn + '(2; 4; □) → nie układ', !/układ/i.test(h2 || ''), h2);
}
ok('incompleteHint □=□; □=□ → układ', /układ/i.test(K.incompleteHint('□=□; □=□') || ''), K.incompleteHint('□=□; □=□'));
ok('incompleteHint x+y=5; □ → pusty wiersz', /wiersz/i.test(K.incompleteHint('x+y=5; □') || ''), K.incompleteHint('x+y=5; □'));
ok('incompleteHint x+y=5; x-□=1 → układ', /układ/i.test(K.incompleteHint('x+y=5; x-□=1') || ''), K.incompleteHint('x+y=5; x-□=1'));
// …a puste □ w funkcji z listą nie blokują wyniku (silnik: dropEmptyListSlots na wejściu evalCalcExpression)
ok('mediana(2;4;4;4;5;5;7;9; □; □) = 4,5', Math.abs((api.evalCalcExpression('mediana(2;4;4;4;5;5;7;9; □; □)') || {}).value - 4.5) < 1e-9);
ok('nwd(12; 18; □) = 6', (api.evalCalcExpression('nwd(12; 18; □)') || {}).value === 6);
ok('C(5; □) nadal bez wyniku (stała liczba parametrów)', (api.evalCalcExpression('C(5; □)') || {}).value == null);

// Audyt #63: gest „przytrzymaj i puść = Kroki” ma KAŻDY klawisz „=” na każdej karcie, na której jest „=” (trig scroll wraca na basic)
for (const t of K.TABS) {
    const eqs = K.PAGES[t.id].filter((k) => k.act === '=');
    if (t.scroll) {
        ok('karta ' + t.id + ' (scroll): bez „=” (auto-powrót na basic)', eqs.length === 0, eqs.length);
        continue;
    }
    ok('karta ' + t.id + ': jest klawisz „=”', eqs.length === 1, eqs.length);
    eqs.forEach((k) => ok('karta ' + t.id + ': „=” ma gest Kroki', k.steps === true && /kroki/.test(k.aria || ''), k));
}

// Audyt #69: KAŻDY szablon zaczynający się od □ po liczbie bierze ją jako pierwsze pole (180 + „° → rad” = 180° na rad, nie 180□°)
const allKeys = [];
for (const t of K.TABS) K.PAGES[t.id].forEach((k) => { allKeys.push(k); (k.alts || []).forEach((a) => allKeys.push(a)); });
const lead = allKeys.filter((k) => !k.smart && (k.tpl || k.ins || '').charAt(0) === '□');
ok('są szablony od □', lead.length >= 5, lead.length);
for (const k of lead) {
    const r = K.insertTemplate('180', 3, 3, k), tpl = k.tpl || k.ins;
    ok('180 + „' + k.label + '” → 180' + tpl.slice(1), r.value === '180' + tpl.slice(1), r.value);
    ok('pusto + „' + k.label + '” → szablon w całości', K.insertTemplate('', 0, 0, k).value === tpl);
    ok('2+ + „' + k.label + '” → nowe □', K.insertTemplate('2+', 2, 2, k).value === '2+' + tpl);
}

// [EN] Etap klamry: ↵ dopisuje wiersz „; □” (kursor na □), ⌫ na pustym wierszu cofa dokładnie to — z każdego miejsca kursora
for (const v of ['x+y=3', 'x+y=3; x-y=1', 'C(5;2)+x=1', 'x^2 dla x<1; 2x-1 dla x≥1', '|x|=2']) {
    for (let c = 0; c <= v.length; c++) {
        const r = K.newRow(v, c, c);
        ok('↵ w „' + v + '”@' + c + ': kursor na □', r.value.charAt(r.selStart) === K.SLOT && r.selEnd === r.selStart + 1 && r.value.split(';').length === v.split(';').length + 1, r);
        const b = K.smartBackspace(r.value, r.selStart, r.selEnd);
        ok('↵ potem ⌫ w „' + v + '”@' + c + ' = bez zmian', b.value === v, b.value);
    }
}
ok('← z początku wiersza = koniec wiersza wyżej', K.moveCursor('x=1; y=2', 5, 5, -1).selStart === 3 && K.moveCursor('x=1; y=2', 3, 3, 1).selStart === 5);
ok('⌫ z początku wiersza nie skleja', K.smartBackspace('x=1; y=2', 5, 5).value === 'x=1; y=2' && K.smartBackspace('x=1; y=2', 5, 5).selStart === 3);
ok('C(5;2): ⌫ i ← jak zwykle', K.smartBackspace('C(5;2)', 4, 4).value === 'C(52)' && K.moveCursor('C(5;2)', 4, 4, -1).selStart === 3);
ok('↵ w funkcji z poleceniem: wiersz przed „w punkcie”', K.newRow('ciągłość f(x) = x^2 dla x<1 w punkcie 1', 27, 27).value === 'ciągłość f(x) = x^2 dla x<1; □ w punkcie 1');
ok('ciągłość to nie ciąg (podpowiedź)', !/ciągu/.test(K.incompleteHint('ciągłość f(x) = x^2 dla x<1; □ w punkcie 1') || ''), K.incompleteHint('ciągłość f(x) = x^2 dla x<1; □ w punkcie 1'));
ok('⌫ z kursorem przed □ pustego wiersza kasuje wiersz', K.smartBackspace('25-x=5; □', 8, 8).value === '25-x=5' && K.smartBackspace('25-x=5; □', 8, 8).selStart === 6);
// [EN] klasa: ⌫ trzymany od końca dowolnego układu dochodzi do pustego pola (pusty wiersz bez □ znikał tylko z □ — zostawało „; ”)
for (const sys of ['x+y=3; x-y=1', 'x+y+z=6; x-y=0; 2x+z=5', '25-x=5; □', '2x+1 dla x<0; x^2 dla x≥0']) {
    let v = sys, c = v.length, n = 0;
    while (v && n++ < 200) { const r = K.smartBackspace(v, c, c); if (r.value === v && r.selStart === c) break; v = r.value; c = r.selStart; }
    ok('⌫ od końca ' + JSON.stringify(sys) + ' do pustego pola', v === '', JSON.stringify(v) + ' @' + c);
}
ok('⌫ z początku pustego wiersza kasuje wiersz', K.smartBackspace('x+y=3; ', 7, 7).value === 'x+y=3' && K.smartBackspace('x+y=3; ; x=1', 7, 7).value === 'x+y=3; x=1', K.smartBackspace('x+y=3; ; x=1', 7, 7));
ok('⌫ z początku niepustego wiersza nadal nie skleja', K.smartBackspace('x+y=3; x=1', 7, 7).value === 'x+y=3; x=1');
// [EN] wiersz bez □: pusty albo urwany (nagranie 2026-12-12 20:25) — „Dokończ…”, nie „Nie rozumiem”; listy w nawiasie (avg, C) bez zmian
ok('podpowiedź: pusty wiersz bez □', K.incompleteHint('25-x=5;') === 'Dokończ pusty wiersz albo skasuj go ⌫' && K.incompleteHint('25-x=;') === 'Dokończ pusty wiersz albo skasuj go ⌫', K.incompleteHint('25-x=5;'));
ok('podpowiedź: urwany wiersz', K.incompleteHint('25-x=; x=3') === 'Dokończ wiersz', K.incompleteHint('25-x=; x=3'));
ok('podpowiedź: ; w nawiasie to nie wiersz', K.incompleteHint('avg(1;2;') === null && K.incompleteHint('x+y=3; x-y=1') === null);
ok('↵ w pustym polu: dwa puste wiersze', K.newRow('', 0, 0).value === '□; □');
ok('pusty wiersz: podpowiedź przy =', /wiersz/.test(K.incompleteHint('x+y=3; □') || ''));

// [EN] 2026-12-13 (nagranie): separator zmiennej i funkcji, potęga na potędze, ułamek w funkcji, smartBackspace osłony/C/log_□
{
    const byTrig = (l) => K.PAGES.trig.find((k) => k.label === l);
    const powKey = byBasic('□^□');
    ok('2n + √□ → 2n sqrt(□) (nie nsqrt)', K.insertTemplate('2n', 2, 2, sqrtKey).value === '2n sqrt(□)', K.insertTemplate('2n', 2, 2, sqrtKey));
    ok('x + sin → x sin(□)', K.insertTemplate('x', 1, 1, byTrig('sin')).value === 'x sin(□)', K.insertTemplate('x', 1, 1, byTrig('sin')));
    ok('2n + 1/□ → 2n×(1/(□))', K.insertTemplate('2n', 2, 2, fracInv).value === '2n×(1/(□))', K.insertTemplate('2n', 2, 2, fracInv));
    ok('2 + n zostaje zwarte 2n', K.insertTemplate('2', 1, 1, { label: 'n', ins: 'n' }).value === '2n');
    ok('sqrt(2n+1 + □/□ zostaje w środku sqrt', K.insertTemplate('sqrt(2n+1', 9, 9, fracKey).value === 'sqrt(2n+1/(□)');
    ok('sqrt(□|) + □/□ podmienia □', K.insertTemplate('sqrt(□)', 6, 6, fracKey).value === 'sqrt((□)/(□))');
    ok('lim n→∞ □| + □/□ podmienia □', K.insertTemplate('lim n→∞ □', 9, 9, fracKey).value === 'lim n→∞ (□)/(□)');
    ok('2^(3) + □^□ → (2^(3))^(□)', K.insertTemplate('2^(3)', 5, 5, powKey).value === '(2^(3))^(□)');
    ok('2² + □^□ → (2²)^(□)', K.insertTemplate('2²', 2, 2, powKey).value === '(2²)^(□)');
    ok('(30° + () domyka nawias', K.insertTemplate('(30°', 4, 4, parenSmart).value === '(30°)');
    ok('⌫ na 2*((□)/(□)) usuwa całą osłonę → 2*', K.smartBackspace('2*((□)/(□))', 4, 5).value === '2*', K.smartBackspace('2*((□)/(□))', 4, 5));
    ok('⌫ na 2*((□)/(2)) zdejmuje osłonę → 2*(2)', K.smartBackspace('2*((□)/(2))', 4, 5).value === '2*(2)', K.smartBackspace('2*((□)/(2))', 4, 5));
    {
        const bp = K.smartBackspace('2*((1)/(□))', 8, 9);
        ok('⌫ na 2*((1)/(□)) cofa kursor na koniec licznika → 2*((1|)/(□))', bp.value === '2*((1)/(□))' && bp.selStart === 5 && bp.selEnd === 5, bp);
    }
    // Pętla ⌫ od końca 2*((1)/(2)) nigdy nie zostawia niezbalansowanego nawiasu przed dojściem do pustego
    {
        let s = { value: '2*((1)/(2))', selStart: 11, selEnd: 11 }, unbalanced = false;
        for (let i = 0; i < 30 && s.value; i++) {
            s = K.smartBackspace(s.value, s.selStart, s.selEnd);
            if ((s.value.match(/\(/g) || []).length > (s.value.match(/\)/g) || []).length + 1) unbalanced = true;
        }
        ok('⌫ od końca 2*((1)/(2)) schodzi czysto do pustego pola', s.value === '' && !unbalanced, s);
    }
    ok('⌫ na (□)^(1/(3)) nie zostawia ^(1/(3))', K.smartBackspace('(□)^(1/(3))', 1, 2).value === '', K.smartBackspace('(□)^(1/(3))', 1, 2));
    ok('⌫ na log_□(x) na □ nie zostawia log_(x)', K.smartBackspace('log_□(x)', 4, 5).value === '(x)', K.smartBackspace('log_□(x)', 4, 5));
    ok('⌫ za log_□(x) wchodzi do środka', K.smartBackspace('log_□(x)', 8, 8).selStart === 7);
    ok('⌫ za C(5; 2) wchodzi do środka', K.smartBackspace('C(5; 2)', 7, 7).selStart === 6);
    ok('⌫ w C(5; 2) na „2” przywraca □', K.smartBackspace('C(5; 2)', 6, 6).value === 'C(5; □)');
    ok('⌫ na Σ(k=1..n) sqrt(□) przywraca □', K.smartBackspace('Σ(k=1..n) sqrt(□)', 15, 16).value === 'Σ(k=1..n) □');
    ok('⌫ na a_n=sqrt(□) przywraca □', K.smartBackspace('a_n=sqrt(□)', 9, 10).value === 'a_n=□');
    // Obrona w głąb dla ręcznie wpisanego „xsin(x)” / „xsqrt(9)+5”
    const C = require(path.join(__dirname, '..', 'js', 'math-calculus.js'));
    ok('pochodna xsin(x) wykryta', !!C.detect('pochodna xsin(x)'));
    ok('całka xsqrt(x) wykryta', !!C.detect('całka xsqrt(x)'));
    ok('xsqrt(9)+5 nie podstawia po cichu x=0', val('xsqrt(9)+5') === null, val('xsqrt(9)+5'));

    // [EN] 2026-12-13 (nagrania 03:29 i 03:33): osłona granic ułamków przed/za klockiem, polecenia przedrostkowe bez zbędnego □,
    //      1/□ po atomie/operatorze, potęga na funkcji/ułamku, cyfra za „)” i zbalansowane |x|
    const byCalc = (l) => K.PAGES.calc.find((k) => k.label === l);
    const byFn = (l) => K.PAGES.fn.find((k) => k.label === l);
    const sqKey = powKey.alts.find((a) => a.label === '□²');
    const cubeKey = powKey.alts.find((a) => a.label === '□³');
    const factKey = byBasic('×').alts.find((a) => a.label === 'n!');
    const F = '(2n sqrt(n)+3n+5)/(sqrt(4n^3+5)+3n sqrt(n)+n+7)';

    // 1. Polecenia przedrostkowe przed gotowym ułamkiem/wyrażeniem (zero zbędnego □ w liczniku!)
    const limGenKey = byCalc('lim_{x→□}');
    const limNInfKey = limGenKey && limGenKey.alts && limGenKey.alts.find((a) => a.label === 'lim_{n→∞}');
    ok('lim n→∞ na poz. 0 przed ułamkiem → bez □', K.insertTemplate(F, 0, 0, limNInfKey).value === 'lim n→∞ ' + F);
    {
        const limP = K.insertTemplate('(1)/(n)', 0, 0, limGenKey);
        ok('lim_{x→□} na poz. 0 przed ułamkiem zachowuje □ punktu granicy', limP.value === 'lim x→□ (1)/(n)' && limP.selStart === 6 && limP.selEnd === 7, limP);
    }
    ok('całka na poz. 0 przed ułamkiem → bez □', K.insertTemplate('(1)/(x)', 0, 0, byCalc('∫ □ dx')).value === 'całka (1)/(x)');
    ok('d/dx na poz. 0 przed x^2+1 → bez □', K.insertTemplate('x^2+1', 0, 0, byCalc('d/dx □')).value === 'd/dx x^2+1');
    {
        const sig = K.insertTemplate('(1)/(k^2)', 0, 0, byCalc('Σ_k=□^□'));
        ok('Σ na poz. 0 przed ułamkiem obejmuje ułamek bez trzeciego □', sig.value === 'Σ(k=□..□) (1)/(k^2)' && sig.selStart === 4 && sig.selEnd === 5, sig);
    }
    ok('rozwiąż na poz. 0 przed równaniem → bez □', K.insertTemplate('x^2-4=0', 0, 0, byFn('rozwiąż')).value === 'rozwiąż x^2-4=0');
    ok('lim n→∞ w pustym polu nadal daje lim n→∞ □', K.insertTemplate('', 0, 0, limNInfKey).value === 'lim n→∞ □');

    // 2. Czynnik/funkcja/operator przed gołym ułamkiem „|(A)/(B)” → osłona „((A)/(B))”, nie wpada do licznika
    ok('6 przed (1)/(2) → 6((1)/(2))', K.insertTemplate('(1)/(2)', 0, 0, { label: '6', ins: '6' }).value === '6((1)/(2))');
    ok('6 przed długim ułamkiem F → 6(F)', K.insertTemplate(F, 0, 0, { label: '6', ins: '6' }).value === '6(' + F + ')');
    ok('n przed (1)/(2) → n((1)/(2))', K.insertTemplate('(1)/(2)', 0, 0, { label: 'n', ins: 'n' }).value === 'n((1)/(2))');
    ok('√□ przed (1)/(2) → sqrt(□)((1)/(2))', K.insertTemplate('(1)/(2)', 0, 0, sqrtKey).value === 'sqrt(□)((1)/(2))');
    ok('sin przed (1)/(2) → sin(□)((1)/(2))', K.insertTemplate('(1)/(2)', 0, 0, byTrig('sin')).value === 'sin(□)((1)/(2))');
    ok('□/□ przed (1)/(2) → (□)/(□)((1)/(2))', K.insertTemplate('(1)/(2)', 0, 0, fracKey).value === '(□)/(□)((1)/(2))');
    ok('× przed (1)/(2) → ×((1)/(2))', K.insertTemplate('(1)/(2)', 0, 0, { label: '×', ins: '×' }).value === '×((1)/(2))');
    ok('÷ przed (1)/(2) → ÷((1)/(2))', K.insertTemplate('(1)/(2)', 0, 0, { label: '÷', ins: '÷' }).value === '÷((1)/(2))');
    ok('1+|(2)/(3) + 6 → 1+6((2)/(3))', K.insertTemplate('1+(2)/(3)', 2, 2, { label: '6', ins: '6' }).value === '1+6((2)/(3))');
    // + i − nie owijają i zdejmują wcześniejszą osłonę (ale nigdy sprzed potęgi ^2!)
    ok('− przed (1)/(2) bez zbędnej osłony → −(1)/(2)', K.insertTemplate('(1)/(2)', 0, 0, { label: '−', ins: '−' }).value === '−(1)/(2)');
    ok('6|((1)/(2)) + „+” zdejmuje osłonę → 6+(1)/(2)', K.insertTemplate('6((1)/(2))', 1, 1, { label: '+', ins: '+' }).value === '6+(1)/(2)');
    ok('6|((1)/(2))^2 + „+” zachowuje osłonę przy potędze', K.insertTemplate('6((1)/(2))^2', 1, 1, { label: '+', ins: '+' }).value === '6+((1)/(2))^2');
    ok('⌫ na 6|((1)/(2)) zdejmuje osłonę → (1)/(2)', K.smartBackspace('6((1)/(2))', 1, 1).value === '(1)/(2)');
    ok('⌫ na 1+6|((2)/(3)) zdejmuje osłonę → 1+(2)/(3)', K.smartBackspace('1+6((2)/(3))', 3, 3).value === '1+(2)/(3)');
    ok('⌫ na sqrt(□)((1)/(2)) zdejmuje osłonę → (1)/(2)', K.smartBackspace('sqrt(□)((1)/(2))', 5, 6).value === '(1)/(2)');

    // 3. Potęga / silnia / cyfra za gołym ułamkiem lub domkniętym klockiem
    ok('(1)/(2)| + □ⁿ → ((1)/(2))^(□)', K.insertTemplate('(1)/(2)', 7, 7, powKey).value === '((1)/(2))^(□)');
    ok('(1)/(2)| + □² → ((1)/(2))^2', K.insertTemplate('(1)/(2)', 7, 7, sqKey).value === '((1)/(2))^2');
    ok('(1)/(2)| + □³ → ((1)/(2))^3', K.insertTemplate('(1)/(2)', 7, 7, cubeKey).value === '((1)/(2))^3');
    ok('(1)/(2)| + ! → ((1)/(2))!', K.insertTemplate('(1)/(2)', 7, 7, factKey).value === '((1)/(2))!');
    ok('(1)/(2|) w środku mianownika + □² zostaje (1)/(2^2)', K.insertTemplate('(1)/(2)', 6, 6, sqKey).value === '(1)/(2^2)');
    ok('(1)/(2)| + 6 → (1)/(2)×6', K.insertTemplate('(1)/(2)', 7, 7, { label: '6', ins: '6' }).value === '(1)/(2)×6');
    ok('sqrt(4)| + 6 → sqrt(4)×6', K.insertTemplate('sqrt(4)', 7, 7, { label: '6', ins: '6' }).value === 'sqrt(4)×6');
    ok('2× + 1/□ → 2×(1/(□))', K.insertTemplate('2×', 2, 2, fracInv).value === '2×(1/(□))');
    ok('⌫ na 2n×(1/(□)) usuwa (1/(□)) → 2n×', K.smartBackspace('2n×(1/(□))', 7, 8).value === '2n×');

    // 4. Potęga na funkcji z potęgą + zbalansowane |x|
    ok('sin(x)^2 + □ⁿ → (sin(x)^2)^(□)', K.insertTemplate('sin(x)^2', 8, 8, powKey).value === '(sin(x)^2)^(□)');
    ok('sqrt(x)^2 + □ⁿ → (sqrt(x)^2)^(□)', K.insertTemplate('sqrt(x)^2', 9, 9, powKey).value === '(sqrt(x)^2)^(□)');
    ok('log_2(x)^2 + □ⁿ → (log_2(x)^2)^(□)', K.insertTemplate('log_2(x)^2', 10, 10, powKey).value === '(log_2(x)^2)^(□)');
    ok('∛(x)^2 + □ⁿ → (∛(x)^2)^(□)', K.insertTemplate('∛(x)^2', 6, 6, powKey).value === '(∛(x)^2)^(□)');
    ok('|x| + □ⁿ → |x|^(□)', K.insertTemplate('|x|', 3, 3, powKey).value === '|x|^(□)');
    ok('|x| + □/□ → |x|/(□)', K.insertTemplate('|x|', 3, 3, fracKey).value === '|x|/(□)');
    ok('otwarte | + □/□ → |(□)/(□)', K.insertTemplate('|', 1, 1, fracKey).value === '|(□)/(□)');
}

// 9. Paczka A: auto-wyjście z czysto liczbowej potęgi/indeksu, nadpisanie ), Tab/Shift+Tab po □, skróty klawiatury fizycznej
{
    const insChar = (v, s, e, ch) => K.insertTemplate(v, s, e, { label: ch, ins: ch });

    // Auto-wyjście tylko w czystej liczbie w ^(…) / _(…) przed operatorem lub relacją
    for (const op of ['+', '-', '−', '=', '<', '>', '≤', '≥']) {
        const ex1 = insChar('2^(2)', 4, 4, op);
        ok('auto-wyjście 2^(2|) + ' + op + ' → 2^(2)' + op,
            ex1.value === '2^(2)' + op && ex1.selStart === 6 && ex1.selEnd === 6, ex1);
    }
    const exFrac = insChar('(x^(2))/(3)', 5, 5, '+');
    ok('auto-wyjście w liczniku (x^(2|))/(3) + + → (x^(2)+|)/(3)',
        exFrac.value === '(x^(2)+)/(3)' && exFrac.selStart === 7, exFrac);
    const exNeg = insChar('2^(-3)', 5, 5, '-');
    ok('auto-wyjście 2^(-3|) + - → 2^(-3)-|',
        exNeg.value === '2^(-3)-' && exNeg.selStart === 7, exNeg);
    const exSub = insChar('a_(1)', 4, 4, '+');
    ok('auto-wyjście w indeksie a_(1|) + + → a_(1)+|',
        exSub.value === 'a_(1)+' && exSub.selStart === 6, exSub);

    // W potędze symbolicznej, niepełnym minusie lub stopniu pierwiastka zostajemy w środku
    const sym1 = insChar('2^(n)', 4, 4, '+');
    ok('potęga symboliczna 2^(n|) + + zostaje w środku → 2^(n+)',
        sym1.value === '2^(n+)' && sym1.selStart === 5, sym1);
    const sym2 = insChar('2^(2+x)', 6, 6, '-');
    ok('potęga mieszana 2^(2+x|) + - zostaje w środku',
        sym2.value === '2^(2+x-)' && sym2.selStart === 7, sym2);
    const partialNeg = insChar('2^(-)', 4, 4, '2');
    ok('po samym minusie w 2^(-|) cyfra zostaje w środku',
        partialNeg.value === '2^(-2)' && partialNeg.selStart === 5, partialNeg);
    const degRoot = insChar('(x)^(1/(3))', 9, 9, '+');
    ok('stopień pierwiastka (x)^(1/(3|)) + + nie ucieka przedwcześnie',
        degRoot.value === '(x)^(1/(3+))' && degRoot.selStart === 10, degRoot);
    const mulInPow = insChar('2^(2)', 4, 4, '/');
    ok('2^(2|) + / (nie-auto-wyjście) zostaje w środku', mulInPow.value === '2^(2/)', mulInPow);

    // Nadpisywanie domkniętego nawiasu ) vs dopisywanie brakującego )
    const over1 = insChar('2^(2)', 4, 4, ')');
    ok(') na 2^(2|) przy zbalansowanych nawiasach wychodzi za )',
        over1.value === '2^(2)' && over1.selStart === 5 && over1.selEnd === 5, over1);
    const over2 = insChar('sqrt(9)', 6, 6, ')');
    ok(') na sqrt(9|) wychodzi za )',
        over2.value === 'sqrt(9)' && over2.selStart === 7 && over2.selEnd === 7, over2);
    const unbal = insChar('(2^(2)', 5, 5, ')');
    ok(') na niezbalansowanym (2^(2|) dopisuje brakujące )',
        unbal.value === '(2^(2))' && unbal.selStart === 6 && unbal.selEnd === 6, unbal);

    // Tab / Shift+Tab między polami □ (bez pułapki klawiaturowej na końcu/brakujących □)
    ok('nextSlot istnienie API', typeof K.nextSlot === 'function');
    if (typeof K.nextSlot === 'function') {
        const t1 = K.nextSlot('(□)/(□)', 1, 2, 1);
        ok('Tab z 1. □ → 2. □', t1 && t1.selStart === 5 && t1.selEnd === 6, t1);
        const t2 = K.nextSlot('(□)/(□)', 5, 6, -1);
        ok('Shift+Tab z 2. □ → 1. □', t2 && t2.selStart === 1 && t2.selEnd === 2, t2);
        ok('Tab na ostatnim □ zwraca null (bez pułapki fokusu)', K.nextSlot('(□)/(□)', 5, 6, 1) === null);
        ok('Shift+Tab na pierwszym □ zwraca null', K.nextSlot('(□)/(□)', 1, 2, -1) === null);
        ok('Tab w zwykłym zapisie bez □ zwraca null', K.nextSlot('2+2', 3, 3, 1) === null);
        const t3 = K.nextSlot('lim x→□ □', 0, 0, 1);
        ok('Tab od 0 skacze na pierwsze □', t3 && t3.selStart === 6 && t3.selEnd === 7, t3);
    }

    // Skróty klawiatury fizycznej + bezpieczne operatory relacji
    ok('physicalBeforeInput istnienie API', typeof K.physicalBeforeInput === 'function');
    if (typeof K.physicalBeforeInput === 'function') {
        const pPow = K.physicalBeforeInput('2', 1, 1, '^');
        ok('fizyczne ^ po 2 → 2^(□)', pPow && pPow.value === '2^(□)' && pPow.selStart === 3 && pPow.selEnd === 4, pPow);
        const pFrac = K.physicalBeforeInput('1', 1, 1, '/');
        ok('fizyczne / po 1 → 1/(□)', pFrac && pFrac.value === '1/(□)' && pFrac.selStart === 3 && pFrac.selEnd === 4, pFrac);
        const pFracParen = K.physicalBeforeInput('(1+2)', 5, 5, '/');
        ok('fizyczne / po (1+2) → (1+2)/(□)', pFracParen && pFracParen.value === '(1+2)/(□)', pFracParen);
        const pSub = K.physicalBeforeInput('a', 1, 1, '_');
        ok('fizyczne _ po a → a_□', pSub && pSub.value === 'a_□' && pSub.selStart === 2 && pSub.selEnd === 3, pSub);
        const pSqrt = K.physicalBeforeInput('sqrt', 4, 4, '(');
        ok('fizyczne ( po sqrt → sqrt(□)', pSqrt && pSqrt.value === 'sqrt(□)' && pSqrt.selStart === 5 && pSqrt.selEnd === 6, pSqrt);
        const pAbs1 = K.physicalBeforeInput('', 0, 0, '|');
        ok('fizyczne | na pustym → abs(□)', pAbs1 && pAbs1.value === 'abs(□)' && pAbs1.selStart === 4 && pAbs1.selEnd === 5, pAbs1);
        const pAbs2 = K.physicalBeforeInput('abs(x-3)', 7, 7, '|');
        ok('drugie | w abs(x-3|) wychodzi poza )', pAbs2 && pAbs2.value === 'abs(x-3)' && pAbs2.selStart === 8 && pAbs2.selEnd === 8, pAbs2);
        const pLe = K.physicalBeforeInput('x<', 2, 2, '=');
        ok('<= → ≤', pLe && pLe.value === 'x≤' && pLe.selStart === 2, pLe);
        const pGe = K.physicalBeforeInput('x>', 2, 2, '=');
        ok('>= → ≥', pGe && pGe.value === 'x≥' && pGe.selStart === 2, pGe);
        const pNe = K.physicalBeforeInput('x!', 2, 2, '=');
        ok('!= → ≠', pNe && pNe.value === 'x≠' && pNe.selStart === 2, pNe);
        const pArr = K.physicalBeforeInput('lim x-', 6, 6, '>');
        ok('-> w granicy → →', pArr && pArr.value === 'lim x→' && pArr.selStart === 6, pArr);
        // Spacje wokół „/” i „^”: działanie bierze liczbę sprzed spacji, a przy jednostce zostaje zwykły znak
        for (const [v, ch, want] of [['1 ', '/', '1/(□)'], ['2 + 3 ', '/', '2 + 3/(□)'], ['(1 + 2) ', '/', '(1 + 2)/(□)'], ['x ', '^', 'x^(□)'], ['2 ', '^', '2^(□)'],
            ['2000 W ', '/', null], ['100 zł ', '/', null], ['(100)/(4) m ', '/', null], ['60 km / 1', '/', null], ['50% ', '/', null], ['lim x→2 ', '/', null], ['5 m ', '^', null], ['2 3 ', '/', null],
            // potęga wraca do ostatniej liczby (2 / 3 ^ 2 = 2/(3²)), zmienna 2x i funkcja to nie jednostka, ułamek za „:” ma osłonę
            ['3/(2) ', '^', '3/(2^(□))'], ['2^(3) ', '^', '2^(3^(□))'], ['2^(3^(2)) ', '^', '2^(3^(2^(□)))'], ['9/((1 + 2)) ', '^', '9/((1 + 2)^(□))'], ['3/(2+1) ', '^', '3/((2+1)^(□))'], ['(1/(2)) ', '^', '(1/(2))^(□)'],
            ['2x + 1 ', '/', '2x + 1/(□)'], ['2x ', '^', '2x^(□)'], ['3a + 1 ', '/', '3a + 1/(□)'], ['50% + 1 ', '/', '50% + 1/(□)'], ['2 sin(30) + 1 ', '/', '2 sin(30) + 1/(□)'], ['60 km / 1 ', '/', null], ['5 m^(2) ', '/', null], ['5 \u2126 ', '/', null],
            ['6 : 3 ', '/', '6 : ((3)/(□))'], ['6 : -3 ', '/', '6 : -((3)/(□))'], ['6 : (1 + 2) ', '/', '6 : ((1 + 2)/(□))'], ['14:30 ', '/', '14:30/(□)'], ['6 : 2 * 3 ', '/', '6 : 2 * 3/(□)']]) {
            const r = K.physicalBeforeInput(v, v.length, v.length, ch);
            ok('spacja przed „' + ch + '”: ' + v, want === null ? r === null : !!r && r.value === want && r.value.slice(r.selStart, r.selEnd) === '□', r);
        }
        for (const q of ['2000 Ω', '2000 mΩ', '2000Ω', '2000 m\u2126']) ok(q + ' + / bez ułamka', K.physicalBeforeInput(q, q.length, q.length, '/') === null);
        ok('(60 / 2 h): w nawiasie człowieka spacje zostają', K.physicalBeforeInput('(60 )', 4, 4, '/') === null);
        // pisanie znak po znaku samą ścieżką tekstową; bez podmiany znak wchodzi zwyczajnie
        const typeText = (t) => [...t].reduce((st, c) => K.physicalBeforeInput(st.value, st.selStart, st.selEnd, c) || (c === ')' && st.value[st.selStart] === ')' ? { value: st.value, selStart: st.selStart + 1, selEnd: st.selStart + 1 } : null) || { value: st.value.slice(0, st.selStart) + c + st.value.slice(st.selEnd), selStart: st.selStart + 1, selEnd: st.selStart + 1 }, { value: '', selStart: 0, selEnd: 0 }).value;
        for (const [t, want] of [['6 / 3 ^ 2 + 1', '6/(3^(2)) + 1'], ['12 / 2 ^ 2 / 3', '12/(2^(2))/(3)'], ['2 ^ 1 / 2 ^ 2', '2^(1)/(2^(2))'], ['6 : 3 / 4 + 1', '6 : ((3)/(4)) + 1'], ['6 : 3 / 2 ^ 2 + 1', '6 : ((3)/(2^(2))) + 1'],
            ['6 : ((1 + 2)/4) ^ 2', '6 : ((1 + 2)/(4))^(2)'], ['6 : 3 / 4 / 2', '6 : (((3)/(4))/(2))']]) ok('pisane ze spacjami: ' + t, typeText(t) === want, typeText(t));
        const pSp = K.physicalBeforeInput('1/(□)', 3, 4, ' ');
        ok('spacja w pustym mianowniku nic nie wpisuje', pSp && pSp.value === '1/(□)' && pSp.selStart === 3 && pSp.selEnd === 4, pSp);
        // Ochrona jednostek, chemii, zdań i polskich słów
        ok('100 km + / nie robi ułamka', K.physicalBeforeInput('100 km', 6, 6, '/') === null);
        ok('100 m + / nie robi ułamka', K.physicalBeforeInput('100 m', 5, 5, '/') === null);
        ok('10 m/s + ^ nie owija m/s^(□)', K.physicalBeforeInput('10 m/s', 6, 6, '^') === null);
        ok('chemia Na + Cl2 -> zostaje ->', K.physicalBeforeInput('Na + Cl2 -', 10, 10, '>', { isChemPrefix: true }) === null);
        ok('chemia SO4 + ^ zostaje bez nawiasów', K.physicalBeforeInput('SO4', 3, 3, '^', { isChem: true }) === null);
        ok('tryb Zdanie nie konwertuje /', K.physicalBeforeInput('1', 1, 1, '/', { isSentence: true }) === null);
        ok('polskie słowo pi/ nie blokuje stałej pi', !!K.physicalBeforeInput('pi', 2, 2, '/'));
        ok('zwykłe słowo piątek nie dostaje auto-skrótu po pi', K.physicalBeforeInput('pi', 2, 2, 'ą') === null);
    }
}

// 10. K1 + K2: shouldAutoReturn, ABC_VARS, nowe szablony smartBackspace / incompleteHint, układ kolumnowy
{
    ok('shouldAutoReturn istnieje w API', typeof K.shouldAutoReturn === 'function');
    if (typeof K.shouldAutoReturn === 'function') {
        const altOf = (k, label) => k && k.alts && k.alts.find((a) => a.label === label);
        // Auto-powrót na basic z kart fn i calc (karta trig bez auto-powrotu — audyt #93)
        ok('shouldAutoReturn fn/log_□ → true', K.shouldAutoReturn('fn', byFn('log_□')) === true);
        ok('shouldAutoReturn fn/e → true', K.shouldAutoReturn('fn', byFn('e')) === true);
        ok('shouldAutoReturn fn/sgn → true', K.shouldAutoReturn('fn', byFn('sgn')) === true);
        ok('shouldAutoReturn calc/d/dx □ → true', K.shouldAutoReturn('calc', byCalc('d/dx □')) === true);
        ok('shouldAutoReturn trig/sin → false (audyt #93)', K.shouldAutoReturn('trig', byTrigTop('sin')) === false);
        ok('shouldAutoReturn trig/sin→sin² → false (audyt #93)', K.shouldAutoReturn('trig', altOf(byTrigTop('sin'), 'sin²')) === false);
        ok('shouldAutoReturn trig/tg → false (audyt #93)', K.shouldAutoReturn('trig', byTrigTop('tg')) === false);
        ok('shouldAutoReturn trig/ctg → false (audyt #93)', K.shouldAutoReturn('trig', byTrigTop('ctg')) === false);
        ok('shouldAutoReturn trig/□°□′ → false (audyt #93)', K.shouldAutoReturn('trig', byTrigTop('□°□′')) === false);
        ok('shouldAutoReturn trig/□°□′□″ → false (audyt #93)', K.shouldAutoReturn('trig', byTrigTop('□°□′□″')) === false);
        ok('shouldAutoReturn trig/rad→° → rad → false (audyt #93)', K.shouldAutoReturn('trig', altOf(byTrigTop('rad'), '° → rad')) === false);
        ok('shouldAutoReturn trig/rad→rad → ° → false (audyt #93)', K.shouldAutoReturn('trig', altOf(byTrigTop('rad'), 'rad → °')) === false);
        // Dopiski stay: true oraz „=” zostają na karcie
        ok('shouldAutoReturn trig/° → false', K.shouldAutoReturn('trig', byTrigTop('°')) === false);
        ok('shouldAutoReturn trig/rad → false', K.shouldAutoReturn('trig', byTrigTop('rad')) === false);
        ok('shouldAutoReturn trig/□°□′→′ → false', K.shouldAutoReturn('trig', altOf(byTrigTop('□°□′'), '′')) === false);
        ok('shouldAutoReturn trig/□°□′□″→″ → false', K.shouldAutoReturn('trig', altOf(byTrigTop('□°□′□″'), '″')) === false);
        ok('shouldAutoReturn calc/dx → false', K.shouldAutoReturn('calc', byCalc('dx')) === false);
        ok('shouldAutoReturn calc/→ → false', K.shouldAutoReturn('calc', byCalc('→')) === false);
        ok('shouldAutoReturn calc/→→⇌ → false', K.shouldAutoReturn('calc', altOf(byCalc('→'), '⇌')) === false);
        ok('shouldAutoReturn calc/∞ → false', K.shouldAutoReturn('calc', byCalc('∞')) === false);
        ok('shouldAutoReturn calc/∞→−∞ → false', K.shouldAutoReturn('calc', altOf(byCalc('∞'), '−∞')) === false);
        ok('shouldAutoReturn fn/układ→; → false', K.shouldAutoReturn('fn', altOf(byFn('układ'), ';')) === false);
        ok('shouldAutoReturn fn/□_□→a_1 → false', K.shouldAutoReturn('fn', altOf(byFn('□_□'), 'a_1')) === false);
        ok('shouldAutoReturn calc/a_n=→a_n → false', K.shouldAutoReturn('calc', altOf(byCalc('a_n='), 'a_n')) === false);
        ok('shouldAutoReturn fn/= → false', K.shouldAutoReturn('fn', byFn('=')) === false);
        ok('shouldAutoReturn calc/= → false', K.shouldAutoReturn('calc', byCalc('=')) === false);
        // Już na basic → false
        ok('shouldAutoReturn basic/√□ → false', K.shouldAutoReturn('basic', byBasic('√□')) === false);
        ok('shouldAutoReturn basic/7 → false', K.shouldAutoReturn('basic', byBasic('7')) === false);
        ok('shouldAutoReturn null → false', K.shouldAutoReturn('fn', null) === false);

        // Audyt #93: po wstawieniu „°” w sin(30) kursor zostaje w nawiasie (dla kątów typu sin(30° + 15°))
        const degKey = byTrigTop('°');
        const rDeg1 = K.insertTemplate('sin(30)', 6, 6, degKey);
        ok('° w sin(30) zostawia kursor w nawiasie: sin(30°|)',
            rDeg1.value === 'sin(30°)' && rDeg1.selStart === 7 && rDeg1.selEnd === 7, rDeg1);
        const rDeg2 = K.insertTemplate('sin(30° + 15)', 12, 12, degKey);
        ok('° w sin(30° + 15) daje sin(30° + 15°|) przed )',
            rDeg2.value === 'sin(30° + 15°)' && rDeg2.selStart === 13 && rDeg2.selEnd === 13, rDeg2);
    }

    // ABC_VARS: 28 pojedynczych znaków (a-z, φ, θ)
    ok('ABC_VARS: 28 pojedynczych znaków bez powtórek',
        Array.isArray(K.ABC_VARS) && K.ABC_VARS.length === 28 &&
        K.ABC_VARS.every((ch) => typeof ch === 'string' && ch.length === 1) &&
        new Set(K.ABC_VARS).size === 28 &&
        K.ABC_VARS.includes('a') && K.ABC_VARS.includes('z') && K.ABC_VARS.includes('φ') && K.ABC_VARS.includes('θ'),
        K.ABC_VARS);

    // smartBackspace dla nowych szablonów K1 + K2
    const rDerivN = K.smartBackspace('pochodna rzędu □ z □', 15, 16);
    ok('⌫ na pochodna rzędu □ z □ → ""', rDerivN.value === '' && rDerivN.selStart === 0 && rDerivN.selEnd === 0, rDerivN);
    const rSign = K.smartBackspace('sign(□)', 5, 6);
    ok('⌫ na sign(□) → ""', rSign.value === '' && rSign.selStart === 0 && rSign.selEnd === 0, rSign);
    const rDm = K.smartBackspace('□°□′', 0, 1);
    ok('⌫ na □°□′ → ""', rDm.value === '' && rDm.selStart === 0 && rDm.selEnd === 0, rDm);
    const rDms = K.smartBackspace('□°□′□″', 0, 1);
    ok('⌫ na □°□′□″ → ""', rDms.value === '' && rDms.selStart === 0 && rDms.selEnd === 0, rDms);
    const rArsinh = K.smartBackspace('arsinh(□)', 7, 8);
    ok('⌫ na arsinh(□) → ""', rArsinh.value === '' && rArsinh.selStart === 0 && rArsinh.selEnd === 0, rArsinh);
    for (const t of ['tgh(□)', 'ctgh(□)', 'sech(□)', 'csch(□)', 'arcsec(□)', 'arccosec(□)', 'arcosh(□)', 'artgh(□)', 'arctgh(□)', 'arsech(□)', 'arcsch(□)']) {
        const at = t.indexOf('□'), r = K.smartBackspace(t, at, at + 1);
        ok('⌫ na pustym ' + t + ' → ""', r.value === '' && r.selStart === 0 && r.selEnd === 0, r);
    }
    // _isInvisibleClose dla nowych funkcji z prostym argumentem
    ok('⌫ za arsinh(x) wchodzi do środka', K.smartBackspace('arsinh(x)', 9, 9).selStart === 8);
    ok('⌫ za ctgh(x) wchodzi do środka', K.smartBackspace('ctgh(x)', 7, 7).selStart === 6);
    ok('⌫ za sign(x) wchodzi do środka', K.smartBackspace('sign(x)', 7, 7).selStart === 6);

    // incompleteHint dla pochodnej n-tego rzędu
    ok('incompleteHint pochodna rzędu □ z □ → rząd pochodnej', K.incompleteHint('pochodna rzędu □ z □') === 'Wpisz rząd pochodnej', K.incompleteHint('pochodna rzędu □ z □'));
    ok('incompleteHint pochodna rzędu 3 z □ → pochodną', /pochodn/i.test(K.incompleteHint('pochodna rzędu 3 z □') || ''), K.incompleteHint('pochodna rzędu 3 z □'));

    // Układ kolumnowy kart fn (5×4), trig (7×4), calc (5×4) — kolejność wiersz po wierszu
    ok('PAGES.fn kolejność kolumnowa',
        JSON.stringify(K.PAGES.fn.map((k) => k.label)) === JSON.stringify([
            '|□|', 'log₁₀', 'rozwiąż', 'C(n;k)', 'min',
            '□_□', 'log₂', 'układ', 'NWD', 'średnia',
            'e', 'log_□', 'f(x)=0', 'dzielniki', 'zaokr.',
            'sgn', 'ln', 'Δ', 'BIN', '=',
        ]),
        K.PAGES.fn.map((k) => k.label));
    ok('PAGES.trig kolejność macierzy 7×4 (polskie nazwy)',
        JSON.stringify(K.PAGES.trig.map((k) => k.label)) === JSON.stringify([
            'rad', 'sin', 'cos', 'tg', 'ctg', 'sec', 'cosec',
            '°', 'arcsin', 'arccos', 'arctg', 'arcctg', 'arcsec', 'arccosec',
            '□°□′', 'sinh', 'cosh', 'tgh', 'ctgh', 'sech', 'csch',
            '□°□′□″', 'arsinh', 'arcosh', 'artgh', 'arctgh', 'arsech', 'arcsch',
        ]),
        K.PAGES.trig.map((k) => k.label));
    ok('PAGES.calc kolejność kolumnowa',
        JSON.stringify(K.PAGES.calc.map((k) => (k.gap ? '' : k.label))) === JSON.stringify([
            'lim_{x→□}', 'd/dx □', '∫ □ dx', 'styczna', 'a_n=',
            'lim_{x→□⁺}', 'd²/dx² □', '∫_□^□', 'pole pod', 'ciąg',
            'lim_{x→□⁻}', 'd^□/dx^□ □', 'Σ_k=□^□', 'pole między', '[2×2]',
            '∞', 'f′(a)', 'dx', '→', '=',
        ]),
        K.PAGES.calc.map((k) => (k.gap ? '' : k.label)));
    // Fix Round 1: obsługa relacji ≠ spójna z =, <, >, ≤, ≥
    const neqKey = byBasic('>').alts.find((a) => a.label === '≠');
    ok('≠ przed (1)/(2) bez zbędnej osłony → ≠(1)/(2)', K.insertTemplate('(1)/(2)', 0, 0, neqKey).value === '≠(1)/(2)', K.insertTemplate('(1)/(2)', 0, 0, neqKey));
    ok('x|((1)/(2)) + ≠ zdejmuje osłonę → x≠(1)/(2)', K.insertTemplate('x((1)/(2))', 1, 1, neqKey).value === 'x≠(1)/(2)', K.insertTemplate('x((1)/(2))', 1, 1, neqKey));
    ok('⌫ na x≠6|((1)/(2)) zdejmuje osłonę → x≠(1)/(2)', K.smartBackspace('x≠6((1)/(2))', 3, 3).value === 'x≠(1)/(2)', K.smartBackspace('x≠6((1)/(2))', 3, 3));
    ok('incompleteHint x^2-x=0; x≠ → Dokończ wiersz', K.incompleteHint('x^2-x=0; x≠') === 'Dokończ wiersz', K.incompleteHint('x^2-x=0; x≠'));
    {
        const pAbsNeq = K.physicalBeforeInput('abs(x≠)', 6, 6, '|');
        ok('fizyczne | w abs(x≠|) nie wychodzi z abs (wstawia zagnieżdżone abs(□))', !!pAbsNeq && pAbsNeq.value === 'abs(x≠abs(□))', pAbsNeq);
    }
}

// [EN] przegląd etapu kotwic: ⌫ w ciele wariantu z okienkiem zmiennej zostawia okienko ciała, jak przy wariantach z x
for (const [src, want] of [['d/d□ (□)/(□)', 'd/d□ □'], ['lim □→□ (□)/(□)', 'lim □→□ □'], ['lim □→□ √(□)', 'lim □→□ □'], ['d/dx (□)/(□)', 'd/dx □']]) {
    const i = src.lastIndexOf('□'), r = K.smartBackspace(src, i, i + 1);
    ok('⌫ w ciele ' + src + ' → ' + want, r.value === want, r);
}

// [EN] Audyt testerów #77 (2026-12-15): pisanie LINIOWE z klawiatury fizycznej nie może po cichu zostawać w polu
//      wykładnika/mianownika. Ta sama ścieżka co beforeinput w app.js: physicalBeforeInput → insertTemplate → zwykły wpis.
function typePhysical(str) {
    let v = '', s = 0, e = 0;
    for (const ch of str) {
        const onSlot = v.charAt(s) === K.SLOT || (s > 0 && v.charAt(s - 1) === K.SLOT);
        let r = K.physicalBeforeInput(v, s, e, ch, {});
        if (!r) {
            const plain = v.slice(0, s) + ch + v.slice(e);
            const fk = !onSlot ? K.insertTemplate(v, s, e, { label: ch, ins: ch }) : null;
            if (fk && (fk.value !== plain || fk.selStart !== s + 1)) r = fk;
            else {
                if (v.charAt(s) === K.SLOT) e = s + 1; else if (s > 0 && v.charAt(s - 1) === K.SLOT) s = s - 1;
                r = { value: v.slice(0, s) + ch + v.slice(e), selStart: s + 1, selEnd: s + 1 };
            }
        }
        v = r.value; s = r.selStart; e = r.selEnd;
    }
    return v;
}
for (const [typed, want] of [
    ['(1+1/2)^2', 2.25],                 // „)” zamyka nawias człowieka, nie tylko mianownik (było 1,25)
    ['lim n→∞ (1+1/n)^n', Math.E],       // było 1
    ['2^10 mod 7', 2],                   // spacja kończy wykładnik (było 2^(10 mod 7) = 8)
    ['2^3*4', 32],                       // × za liczbowym wykładnikiem wychodzi jak + (było 2^(12))
    ['e^(2)+1', Math.E ** 2 + 1],        // nawias człowieka wypełnia cały wykładnik — „)” wychodzi z obu
    ['2^3+1', 9],                        // stare zachowanie zostaje
    ['1/2/3', 1 / 6],                    // kreska za polem: (1/2)/3, nie 1/(2/3)
    ['3/4+2/5', 1.15],                   // było 15/22
    ['2 3/4+1/3', 37 / 12],              // liczba mieszana z klawiatury jak z klawisza □ □/□
    ['(2+3)/5', 1],
    ['sqrt(16)+1', 5],
    ['100/4+20', 45], ['1/2*3', 1.5], ['1/2-3', -2.5], ['12/3/2', 2], ['2^-3*8', 1],
    ['(2+3)/(4+1)+1', 2], ['1/(2+3)*10', 2], // nawias człowieka kończy mianownik przy następnym znaku
    ['2/(2+3)^2', 0.08], ['2^(3)^2', 512],   // ale potęga za nim należy jeszcze do nawiasu
    ['1/2e-3', 500], ['1/2E-3', 500], ['1/2e+3', 0.0005], ['2^3e-1', 2 ** 0.3], ['6/3e-2+1', 201], ['1/1,6e-3', 625], // „−” po 2e należy do liczby
    ['1/e+1', 1 / Math.E + 1], // a samo e to stała Eulera
    ['1/sin^2(30)+1', 5], ['1/cos^2(60)+1', 5], ['1/log_2(8)+1', 4 / 3], ['1/log_(1/2)(8)+1', 2 / 3],
    ['2^(3)4', 32], ['1/2^2+1', 1.25], ['1/3!+1', 7 / 6], ['1/sqrt(4)+1', 1.5], ['8^(1/3)+1', 3], ['1/(1+1/(1+1))+1', 5 / 3],
]) {
    const got = typePhysical(typed);
    ok('fizycznie „' + typed + '” → ' + want, near(val(got), want), got + ' = ' + val(got));
}
for (const [typed, want] of [
    ['x*e^x dx', 'x*e^(x) dx'],                     // całka: dx nie wpada do wykładnika
    ['sin^2(x)+cos^2(x)', 'sin^(2)(x)+cos^(2)(x)'], // „(” po liczbowym wykładniku zaczyna argument funkcji
    ['1/2+3', '1/(2)+3'],                           // zapis liniowy: + kończy mianownik (było 1/(2+3))
    ['3/4+2/5', '3/(4)+2/(5)'],                     // było 3/(4+2/(5)) = 15/22 zamiast 23/20
    ['x^n+1', 'x^(n+1)'],                           // symbol zostaje w wykładniku (paczka A)
    ['1/x+1', '1/(x+1)'],                           // tak samo w mianowniku
    ['2^x=8', '2^(x)=8'],                           // relacja w wykładniku nie ma sensu, więc kończy też symbol
    ['1/(x+1)+2', '1/((x+1))+2'],                   // zamknięty nawias kończy pole także ze zmienną
    ['max(1/2;3)', 'max(1/(2);3)'],
    ['2^x!=8', '2^(x)≠8'], ['1/x!=2', '1/(x)≠2'], ['1/2!=3', '1/(2)≠3'], ['2^x<=8', '2^(x)≤8'], // dwuznakowa relacja też kończy pole
    ['1/3!+1', '1/(3!)+1'],                         // a silnia zostaje silnią
]) {
    const got = typePhysical(typed);
    ok('fizycznie „' + typed + '” → ' + want, got === want, got);
}

// Jedna reguła końca pola dla obu ścieżek (tekst i drzewo): co kończy pole, a co w nim zostaje
for (const [kind, text, ch, want] of [
    ['den', '4', '+', true], ['den', '-4,5', '*', true], ['den', 'π', '+', true], ['den', '2^(3)', '/', true], ['den', '(x+1)^(2)', '-', true], ['den', '|2', '+', false],
    ['den', 'x', '+', false], ['den', '2x', '*', false], ['den', 'sin(x)', '+', false], ['den', 'x^(2)', '+', false], ['den', '2+3', '*', false], ['den', '-', '3', false],
    ['den', 'exp(2)', '+', true], ['den', 'C(5;2)', '+', true], ['den', 'ln(2)', '+', true], ['den', 'log_2(8)', '+', true], ['den', '∛(8)', '+', true], ['den', 'exp(x)', '+', false],
    ['den', 'x(2)', '+', false], ['den', '□', '+', false], ['den', '', '+', false], ['den', '2+', '=', false], ['den', 'x', '=', true], ['den', 'x', ' ', true],
    ['den', '4', '^', false], ['den', '(2+3)', '^', false], ['den', '(2+3)', '4', false], ['exp', '(3)', '4', true], ['exp', '3', '4', false], ['exp', '2', '(', true], ['exp', 'x', '(', false],
    ['den', '2e', '-', false], ['den', '2e', '+', false], ['den', '2E', '−', false], ['den', '2e', '*', true], ['den', '2e-3', '+', true], ['den', '1,6e-19', '*', true], ['den', 'e', '+', true], ['den', '2e-', '3', false],
    ['den', 'sin^(2)(30)', '+', true], ['den', 'sin^(2)(x)', '+', false], ['den', 'log_(1/2)(8)', '+', true], ['den', 'log_(1/(2))(8)', '+', true], ['den', 'log_(x)(8)', '+', false],
    ['exp', '(1)/(3)', '+', true], ['exp', '1/(3)', '+', true], ['exp', '(1)/(x)', '+', false], ['exp', '1,5', '*', true], ['den', '2^(1,5)', '+', true], ['den', '2^1,5', '+', true],
    ['den', '.', '+', false], ['den', ',', '+', false], ['den', '.5', '+', true], ['den', 'pie', '+', false], ['den', 'pi', '+', true], ['den', 'c(2)', '+', false],
]) ok('fieldEnds ' + kind + ' „' + text + '” + „' + ch + '” → ' + want, K.fieldEnds(kind, text, ch) === want);
// Powrót strzałką do pola, za którym coś stoi: działanie dopisuje się w polu, relacja dalej je kończy
ok('fieldEnds po powrocie strzałką: + zostaje w polu', K.fieldEnds('den', '2', '+', true) === false);
ok('fieldEnds po powrocie strzałką: = kończy pole', K.fieldEnds('den', '2', '=', true) === true);
// Reguła działa przy każdym znaku, więc długi zapis nie może zawiesić pola
for (const text of ['1'.repeat(200) + 'x', '1,'.repeat(100) + 'x', '1e1'.repeat(70) + 'x', '('.repeat(200), 'a'.repeat(200) + '(', '2!'.repeat(100) + 'x', '#^'.repeat(100) + 'x']) {
    const t0 = performance.now(), got = K.fieldEnds('den', text, '+'), ms = performance.now() - t0;
    ok('fieldEnds szybkie na „' + text.slice(0, 8) + '…” (' + text.length + ' znaków)', got === false && ms < 50, got + ', ' + ms.toFixed(1) + ' ms');
}

// ── Tabela ⌫ (2026-12-16): jedna ścieżka kasowania dla klawiszy ekranowych, fizycznych i systemowych (_calcSmartBackspace).
//    Zapis: „|” = kursor, „[…]” = zaznaczenie. Każda kategoria: potęgi, indeksy, ułamki, pierwiastki, nawiasy, funkcje, puste □, zaznaczenie.
//    Zasada: skasowanie ostatniego znaku okienka zostawia zaznaczone □ (jak szablon z klawiszy), a ⌫ na pustym □ zdejmuje cały szablon.
{
    const parse = (t) => {
        const i = t.indexOf('[');
        if (i >= 0) { const j = t.indexOf(']'); return { v: t.slice(0, i) + t.slice(i + 1, j) + t.slice(j + 1), s: i, e: j - 1 }; }
        const c = t.indexOf('|'); return { v: t.slice(0, c) + t.slice(c + 1), s: c, e: c };
    };
    const show = (v, s, e) => s === e ? v.slice(0, s) + '|' + v.slice(s) : v.slice(0, s) + '[' + v.slice(s, e) + ']' + v.slice(e);
    for (const [cat, from, want] of [
        ['potęga', '2^3|+1', '2^[□]+1'],       // klawiatura fizyczna: było „2^+1” = 2, wynik skakał 9 → 2 → 17
        ['potęga', '2^3|', '2^[□]'],
        ['potęga', '2^34|', '2^3|'],
        ['potęga', '2^(3|)', '2^([□])'],
        ['potęga', '2^([□])', '2|'],
        ['potęga', '2^(3)|', '2^(3|)'],        // niewidoczne „)” szablonu: wejście do środka
        ['potęga', 'x²|', 'x|'],
        ['potęga', '(x+1)^(2|)', '(x+1)^([□])'],
        ['indeks', 'log_2|(8)', 'log_[□](8)'],
        ['indeks', 'log_[□](8)', '|(8)'],
        ['indeks', 'a_n|', 'a_[□]'],
        ['ułamek', '(1)/(2|)', '(1)/([□])'],
        ['ułamek', '(1)/([□])', '(1|)/(□)'],   // pusty mianownik: do licznika (Photomath)
        ['ułamek', '(1|)/(2)', '([□])/(2)'],
        ['ułamek', '([□])/(5)', '|(5)'],
        ['ułamek', '(1)/(2)|', '(1)/(2|)'],
        ['ułamek', '1/2|', '1/|'],             // zwykłe dzielenie z klawiatury fizycznej zostaje operatorem
        ['pierwiastek', 'sqrt(9|)', 'sqrt([□])'],
        ['pierwiastek', 'sqrt([□])', '|'],
        ['pierwiastek', 'sqrt(9)|', 'sqrt(9|)'],
        ['pierwiastek', '√9|', '√[□]'],
        ['nawias', '(2+3)|', '(2+3|'],         // widoczny nawias kasuje się zwyczajnie
        ['nawias', '2*(3|', '2*(|'],
        ['nawias', '2*(|', '2*|'],
        ['funkcja', 'sin(x)|', 'sin(x|)'],
        ['funkcja', 'sin(x|)', 'sin([□])'],
        ['funkcja', 'sin([□])', '|'],
        ['funkcja', '2+sin([□])', '2+|'],
        ['puste □', '5+[□]', '5+|'],
        ['puste □', '5+□|', '5+|'],
        ['puste □', '[□]', '|'],
        ['zaznaczenie', '1[23]4', '1|4'],
        ['zaznaczenie', '[2^3]+1', '|+1'],
        ['zaznaczenie', 'sin[(x)]', 'sin|'],
        ['zwykłe', '123|', '12|'],
        ['zwykłe', '|12', '|12'],
        ['zwykłe', '12+|', '12|'],
    ]) {
        const p = parse(from), r = K.smartBackspace(p.v, p.s, p.e), got = show(r.value, r.selStart, r.selEnd);
        ok('⌫ ' + cat + ': ' + from + ' → ' + want, got === want, got);
    }
}

// ── Audyt #88, #89a (Etap 2B): szablony i spójne ⌫ ──────────────────────────
{
    // #88a: ↵ na pustym polu → podpowiedź mówi o układzie równań
    const rRowEmpty = K.newRow('', 0, 0);
    ok('#88a ↵ na pustym polu → podpowiedź o układzie równań',
        /układ/i.test(K.incompleteHint(rRowEmpty.value) || ''),
        K.incompleteHint(rRowEmpty.value));

    // #88b: ² / ³ bez podstawy / przy pustym wykładniku wstawiają □^2 / □^3 zamiast gołego ^2
    const powKey = K.PAGES.basic.find((k) => k.label === '□^□');
    const sqAlt = powKey && powKey.alts && powKey.alts.find((a) => a.label === '□²');
    const cbAlt = powKey && powKey.alts && powKey.alts.find((a) => a.label === '□³');
    const rSqEmpty = K.insertTemplate('', 0, 0, sqAlt);
    ok('#88b □² na pustym polu → □^2 z zaznaczonym □', rSqEmpty.value === '□^2' && rSqEmpty.selStart === 0 && rSqEmpty.selEnd === 1, rSqEmpty);
    const rSqOp = K.insertTemplate('2+', 2, 2, sqAlt);
    ok('#88b □² po operatorze → 2+□^2', rSqOp.value === '2+□^2' && rSqOp.selStart === 2 && rSqOp.selEnd === 3, rSqOp);
    const rSqExp = K.insertTemplate('2^(□)', 3, 4, sqAlt);
    ok('#88b □² w pustym wykładniku → 2^(□^2)', rSqExp.value === '2^(□^2)' && rSqExp.selStart === 3 && rSqExp.selEnd === 4, rSqExp);
    const rCbNum = K.insertTemplate('3', 1, 1, cbAlt);
    ok('#88b □³ po liczbie → 3^3', rCbNum.value === '3^3' && rCbNum.selStart === 3, rCbNum);
    const rSqFrac = K.insertTemplate('(1)/(2)', 7, 7, sqAlt);
    ok('#88b □² po ułamku → ((1)/(2))^2', rSqFrac.value === '((1)/(2))^2', rSqFrac);
    const rSqBksp = K.smartBackspace('□^2', 0, 1);
    ok('#88b ⌫ na pustym □^2 → ""', rSqBksp.value === '' && rSqBksp.selStart === 0, rSqBksp);

    // #88c: = wpisane w polu układu przed istniejącym „=” przeskakuje do prawej strony zamiast „==”
    const rEqSys = K.insertTemplate('7=□; □=□', 1, 1, { label: '=', ins: '=' });
    ok('#88c = przed „=□” w układzie → zaznacza prawe □', rEqSys.value === '7=□; □=□' && rEqSys.selStart === 2 && rEqSys.selEnd === 3, rEqSys);
    const rEqPhys = K.physicalBeforeInput('7=□; □=□', 1, 1, '=', {});
    ok('#88c fizyczne = przed „=□” w układzie → zaznacza prawe □', !!rEqPhys && rEqPhys.value === '7=□; □=□' && rEqPhys.selStart === 2 && rEqPhys.selEnd === 3, rEqPhys);

    // #88d: mediana / NWD — ↵ wewnątrz funkcji z listą dopisuje kolejne pole „; □”, a ⌫ zdejmuje puste „; □”
    const rMedAdd = K.newRow('mediana(2; 4; 6)', 15, 15);
    ok('#88d ↵ w mediana(2; 4; 6|) dopisuje ; □ wewnątrz', rMedAdd.value === 'mediana(2; 4; 6; □)' && rMedAdd.selStart === 17 && rMedAdd.selEnd === 18, rMedAdd);
    const rNwdAdd = K.newRow('nwd(12; 18)', 10, 10);
    ok('#88d ↵ w nwd(12; 18|) dopisuje ; □ wewnątrz', rNwdAdd.value === 'nwd(12; 18; □)' && rNwdAdd.selStart === 12 && rNwdAdd.selEnd === 13, rNwdAdd);
    const rMedDrop = K.smartBackspace('mediana(2; 8; □)', 14, 15);
    ok('#88d ⌫ na pustym ogonie mediana(2; 8; [□]) → mediana(2; 8|)', rMedDrop.value === 'mediana(2; 8)' && rMedDrop.selStart === 12 && rMedDrop.selEnd === 12, rMedDrop);
    const rMedEmpty = K.smartBackspace('mediana(□; □; □)', 8, 9);
    ok('#88d ⌫ na całkowicie pustej mediana(□; □; □) → ""', rMedEmpty.value === '' && rMedEmpty.selStart === 0, rMedEmpty);

    // #89a: ⌫ tuż za PUSTYM pierwiastkiem / ułamkiem kasuje szablon od razu (spójnie)
    const rSqrtAfter = K.smartBackspace('sqrt(□)', 7, 7);
    ok('#89a ⌫ tuż za pustym sqrt(□)| → ""', rSqrtAfter.value === '' && rSqrtAfter.selStart === 0, rSqrtAfter);
    const rFracAfter = K.smartBackspace('(□)/(□)', 7, 7);
    ok('#89a ⌫ tuż za pustym (□)/(□)| → ""', rFracAfter.value === '' && rFracAfter.selStart === 0, rFracAfter);
    const rAbsAfter = K.smartBackspace('abs(□)', 6, 6);
    ok('#89a ⌫ tuż za pustym abs(□)| → ""', rAbsAfter.value === '' && rAbsAfter.selStart === 0, rAbsAfter);
}

console.log(fail ? '❌ formula-keys: ' + fail + ' błędów, ' + pass + ' ok' : '✅ formula-keys: ' + pass + ' ok');
process.exit(fail ? 1 : 0);
