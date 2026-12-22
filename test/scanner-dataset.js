// @ts-check
// Zbiór testowy z arkusza (etap B skanera): miara znaków (score.mjs: tokeny LaTeX-u, odległość edycyjna, tabela pomyłek, kategorie)
// i przypisanie linijek ze zdjęcia do wzorów (import.mjs).
const path = require('node:path');

let fails = 0, passes = 0;
const p01 = [[0, 0.1002, 1, 0.1697], [0.1188, 0.3902, 0.8812, 0.0154], [0.1772, 0.4655, 0.6079, 0.0636], [0.1583, 0.5578, 0.6758, 0.0626], [0.1442, 0.6326, 0.5363, 0.0536], [0.1791, 0.7434, 0.4232, 0.0764]];
const p06 = [[0, 0, 1, 0.0668], [0.0961, 0.1729, 0.8143, 0.0705], [0.0754, 0.2577, 0.9095, 0.1538], [0.2328, 0.4433, 0.4175, 0.0732], [0.0085, 0.7863, 0.0311, 0.0048], [0.3176, 0.8277, 0.0189, 0.0037], [0.8435, 0.9915, 0.1565, 0.0085]];
const ok = (/** @type {string} */ name, /** @type {boolean} */ cond, /** @type {any} */ info = '') => {
    if (cond) passes++; else { fails++; console.log('  ✗ ' + name + ' → ' + JSON.stringify(info)); }
};
const same = (/** @type {any} */ a, /** @type {any} */ b) => JSON.stringify(a) === JSON.stringify(b);

Promise.all([import(path.join(__dirname, '../scripts/scanner-dataset/score.mjs')), import(path.join(__dirname, '../scripts/scanner-dataset/import.mjs')), import(path.join(__dirname, '../scripts/scanner-dataset/labels.mjs')), import(path.join(__dirname, '../scripts/scanner-bench/uklad.mjs')), import(path.join(__dirname, '../scripts/scanner-bench/texo-route.mjs'))]).then(([{ tokens, tokenEdits, confusion, scoreRows }, { assignLines, manualBoxes }, { normalizeLabel, inScope, vocabGaps }, { sureAt, lowest, boot }, { soloWorker, probsWorker }]) => {
    // pomiar układu „próba 2 pierwsza”: każda podmiana workera trafia (replaceOnce rzuca, gdy worker się zmieni), a próg decyduje jak w workerze
    const w = require('node:fs').readFileSync(path.join(__dirname, '../js/formula-ocr-worker.js'), 'utf8');
    ok('worker układu: próg i pytanie FormulaNet', /< 0\.98\)\) \{/.test(soloWorker(w, 0.98)) && soloWorker(w, 0.98).includes('readOne(img, 0, true)') && soloWorker(w).includes('if (false) {') && probsWorker(w).includes('probs.push('));
    const asked = { unsure: true, check: 'second', probs: [0.99, 0.99] };
    ok('układ: pewny od progu, poniżej tylko za zgodą, własne „sprawdź” zostaje', sureAt(asked, 0.98, true) && !sureAt(asked, 0.995, true) && sureAt({ unsure: false, probs: [0.5] }, 1.01, true) && !sureAt({ unsure: true, check: 'retry', probs: [1] }, 0, true) && !sureAt({ ...asked, fromSecond: true }, 0, true));
    ok('apka z progiem: zgoda i pewność Texo', sureAt({ unsure: false, texoProbs: [0.9] }, 0.8, false) && !sureAt({ unsure: false, texoProbs: [0.9] }, 0.95, false) && !sureAt({ unsure: true, texoProbs: [1] }, 0, false));
    ok('najniższy próg', lowest([0, 0.5, 0.9], (t) => t >= 0.5) === 0.5 && lowest([0, 1], () => false) === Infinity);
    ok('losowanie grup: stały ułamek ma zerowy przedział', same(boot([1, 0, 1, 0], [1, 1, 1, 1], ['a', 'a', 'b', 'b']), [50, 50, 50]));
    // klatki ze zgłoszeń 2026-12-12 (podpowiedzi apki): biurko i krawędź zeszytu odpadają, 4 linijki od góry → hN po kolei
    const a = assignLines(p01, 4);
    ok('p01: śmieci przy brzegu odpadają, 4 linijki od góry', !!a && same(a.map((x) => x.hint), [2, 3, 4, 5]), a);
    ok('p06: sklejone linijki (3 zamiast 4) = ręcznie, nie zgadywanie', assignLines(p06, 4) === null);
    ok('brak podpowiedzi = ręcznie', assignLines([], 8) === null);
    const mb = manualBoxes([[0.1, 0.2, 0.4, 0.1], [0.1, 0.4, 0.2, 0.1]], 2);
    ok('ręczne ramki: środek z ramki, kolejność zachowana', !!mb && same(mb.map((x) => x.at.map((v) => +v.toFixed(4))), [[0.3, 0.25], [0.2, 0.45]]), mb);
    ok('ręczne ramki: zła liczba albo brak = null', manualBoxes([[0, 0, 1, 1]], 2) === null && manualBoxes(undefined, 2) === null);

    // ten sam wzór w zapisie modelu (spacje, \left, \operatorname) i w etykiecie = te same tokeny
    ok('spacje modelu', same(tokens('\\frac { 7 2 } { 1 1 - 3 }'), tokens('\\frac{72}{11-3}')), tokens('\\frac { 7 2 } { 1 1 - 3 }'));
    ok('\\left( i ^2 bez klamry', same(tokens('\\left(\\frac{2}{3}\\right)^2'), tokens('( \\frac { 2 } { 3 } ) ^ { 2 }')), tokens('\\left(\\frac{2}{3}\\right)^2'));
    ok('{,} = ,', same(tokens('3{,}5\\cdot 2'), tokens('3 , 5 \\cdot 2')));
    ok('\\operatorname*{l i m} = \\lim', same(tokens('\\operatorname* { l i m } _ { x \\to 2 }'), tokens('\\lim_{x\\to 2}')), tokens('\\operatorname* { l i m } _ { x \\to 2 }'));
    ok('\\div = :, \\times = \\cdot', same(tokens('6 \\div 2 \\times 3'), tokens('6:2\\cdot 3')));
    ok('„:div” modelu (bez ukośnika) = :', same(tokens('3 6 :div ( 4 + 2 ) div 3'), tokens('36:(4+2):3')), tokens('3 6 :div ( 4 + 2 ) div 3'));
    ok('odstępy LaTeX-a znikają', same(tokens('x \\, d x \\; \\!'), tokens('xdx')));
    ok('\\\\ (nowy wiersz) to jeden token', same(tokens('a \\\\ b'), ['a', '\\\\', 'b']), tokens('a \\\\ b'));

    // zgłoszenie 2026-12-12: „72” przeczytane jako „79” = jedna zamiana 2→9
    const e = tokenEdits('\\frac{72}{11-3}', '\\frac { 7 9 } { 1 1 - 3 }');
    ok('72 → 79: jedna zamiana', e.dist === 1 && same(e.subs, [['2', '9']]) && !e.del.length && !e.ins.length, e);
    ok('identyczne = 0', tokenEdits('x^{2}', 'x ^ { 2 }').dist === 0);
    ok('puste = 0', tokenEdits('', '').dist === 0);
    const g = tokenEdits('4\\cdot 3', '4 3');
    ok('zgubiona kropka = usunięcie \\cdot', g.dist === 1 && same(g.del, ['\\cdot']), g);
    // zapis równoważny nie jest błędem (audyt testów 2026-12-21): \frac 1 2, \sqrt 2, ', zbędne klamry, czcionki
    for (const [x, y] of [['\\frac 1 2', '\\frac{1}{2}'], ['\\sqrt 2', '\\sqrt{2}'], ["f'(x)", 'f^{\\prime}(x)'], ["f''", 'f^{\\prime\\prime}'], ['{x}^{2}+{1}', 'x^2+1'],
        ['\\mathbf{6.1}\\,y', '6.1y'], ['\\bf x', 'x'], ['a\\ne b', 'a\\neq b'], ['\\sqrt[3]{x}', '\\sqrt [ 3 ] x'], ['x^{\\frac{1}{2}}', 'x^{\\frac 1 2}']]) {
        ok(`równoważny zapis: ${x} = ${y}`, tokenEdits(x, y).dist === 0, tokenEdits(x, y));
    }
    ok('różna treść nadal błędem: {a+b}^2 ≠ a+b^2', tokenEdits('{a+b}^2', 'a+b^2').dist > 0);
    ok('różna treść nadal błędem: \\sqrt{2}x ≠ \\sqrt{2x}', tokenEdits('\\sqrt{2}x', '\\sqrt{2x}').dist > 0);
    const h = tokenEdits('', '1 2');
    ok('pusta etykieta: same wstawienia', h.dist === 2 && same(h.ins, ['1', '2']), h);

    const c = confusion([tokenEdits('72', '79'), tokenEdits('42', '92'), tokenEdits('4\\cdot 3', '9 3')]);
    ok('tabela pomyłek: dokładne liczby', c.subs['2→9'] === 1 && c.subs['4→9'] === 2 && c.del['\\cdot'] === 1 && Object.keys(c.subs).length === 2, c);

    // kategorie jak w bench:scanner: pewny dobry, sprawdź-dobry, sprawdź-zły, błąd, cicho zły
    const items = [{ id: 's1w1', cat: 'A', latex: '7+2' }, { id: 's1w2', cat: 'B', latex: '\\frac{1}{2}' }];
    const rows = [
        { note: 's1w1 k1', stage: 'ok', latex: '7 + 2', got: '7+2', unsure: false, silent: false },
        { note: 's1w1 k2', stage: 'ok', latex: '7 + 2', got: '7+2', unsure: true, silent: false },
        { note: 's1w1 k3', stage: 'odczyt', latex: '7 + 9', got: '7+9', unsure: true, silent: false },
        { note: 's1w2 k1', stage: 'odczyt', latex: '\\frac { 1 } { 9 }', got: '1/9', unsure: false, silent: true },
        { note: 's1w2 k2', stage: 'ramka: brak', latex: '', got: '', err: '', unsure: false, silent: false },
    ];
    const s = scoreRows(rows, items);
    const t = s.by.RAZEM;
    ok('kategorie', t.n === 5 && t.ok === 1 && t.okSprawdz === 1 && t.zleSprawdz === 1 && t.cicho === 1 && t.blad === 1, t);
    ok('wzory bez błędu znaku', t.bezBledu === 2, t);
    ok('podział na ujęcie', s.by['ujęcie k1'].n === 2 && s.by['ujęcie k3'].n === 1, s.by);
    ok('podział na rodzaj', s.by['rodzaj A'].n === 3 && s.by['rodzaj B'].n === 2, s.by);
    ok('nieznany wzór w notatce = wyjątek', (() => { try { scoreRows([{ note: 'zzz k1', stage: 'ok', latex: '' }], items); return false; } catch { return true; } })());

    // etap „ideal”: liczy odczyt z idealnej ramki (idealLatex), nie ze stuknięcia
    const si = scoreRows([
        { note: 's1w1 k1', stage: 'odczyt', latex: 'garbage \\ 1 2 3', idealLatex: '7 + 2', idealOk: true, idealUnsure: false },
        { note: 's1w2 k1', stage: 'odczyt', latex: '', idealLatex: '\\frac { 1 } { 9 }', idealOk: false, idealUnsure: false },
    ], items, 'ideal').by.RAZEM;
    ok('etap ideal: kategorie i CER z idealnej ramki', si.ok === 1 && si.cicho === 1 && si.bezBledu === 1 && si.edits === 1, si);

    // normalizacja etykiet i zakres apki (B3a): zapis ze spacjami (HME100K, latex-ocr) = zapis zwarty (MathWriting, arkusz)
    ok('etykiety: spacje, \\times, \\div, {,}', normalizeLabel('7 5 \\div ( 7 5 + 2 5 ) \\times 3') === normalizeLabel('75:(75+25)\\cdot 3') && normalizeLabel('12{,}3') === '1 2 , 3');
    ok('etykiety: \\vert = |, \\rightarrow = \\to', normalizeLabel('\\vert x \\vert') === normalizeLabel('|x|') && normalizeLabel('x\\rightarrow 0') === normalizeLabel('x\\to 0'));
    ok('zakres: zwykły wzór tak', inScope('\\frac { 5 } { 1 4 } = \\frac { 1 } { x }').ok && inScope('\\sum_{k=1}^{10}k^{2}').ok);
    ok('zakres: macierz, litery greckie, całka, pusty i za długi odpadają', !inScope('\\begin{matrix}a&b\\end{matrix}').ok && !inScope('\\alpha+\\beta').ok && !inScope('\\int_0^1 x dx').ok && !inScope('').ok && !inScope('1+'.repeat(40) + '1').ok);
    ok('luki słownika Texo: \\to i \\infty nie są lukami (słownik ma \\rarr, \\infin), \\ldots jest', vocabGaps('\\lim_{x\\to\\infty}x').length === 0 && JSON.stringify(vocabGaps('1\\ldots 2')) === JSON.stringify(['\\ldots']) && vocabGaps('\\frac{1}{2}+x^{2}').length === 0);
    const ark = require('../scripts/scanner-dataset/arkusz-01.json');
    ok('wszystkie wzory arkusza-01 w zakresie apki', ark.items.every((it) => inScope(it.latex).ok));
    // zamrożony zbiór obce-01: lista w gicie, zdjęcia poza gitem; jeśli są na dysku, ich sumy kontrolne muszą się zgadzać
    const obce = require('../scripts/scanner-dataset/obce-01.json');
    ok('obce-01: 400 unikalnych wzorów z sumą kontrolną i opisem źródła', obce.items.length === 400 && new Set(obce.items.map((x) => x.id)).size === 400 && obce.items.every((x) => /^[0-9a-f]{64}$/.test(x.sha256)) && !!obce.source.license);
    const man = path.join(__dirname, 'fixtures-local/obce-01/manifest.json');
    if (require('fs').existsSync(man)) {
        const local = new Map(require(man).map((x) => [x.id, x.sha256]));
        ok('obce-01: zdjęcia na dysku zgodne z zamrożoną listą', obce.items.every((x) => local.get(x.id) === x.sha256) && local.size === obce.items.length);
    }

    console.log(fails ? `❌ scanner-dataset: ${fails} błędów, ${passes} ok` : `✅ scanner-dataset: ${passes} ok`);
    process.exit(fails ? 1 : 0);
}).catch((err) => { console.error(err); process.exit(1); });
