// @ts-check
// Model rozwiązania (spec 2026-12-05-przebudowa-krokow, część 6.2–6.3): budowniczy, walidator, schemat pól reguł, słownik pojęć.
// Część na przykładach z apki (adapter starych kroków) jest w test/solution-legacy.js.
// Uruchom: node test/solution-model.js
'use strict';
const path = require('path');
const root = path.join(__dirname, '..');
const M = require(path.join(root, 'js', 'solution-model.js'));
const { CONCEPTS } = require(path.join(root, 'js', 'concepts.js'));
const S = require(path.join(root, 'js', 'math-steps.js'));
const { FORMULAS } = require(path.join(root, 'js', 'step-formulas.js'));

let pass = 0, fail = 0;
/** @param {string} name @param {boolean} cond @param {unknown} [got] */
function ok(name, cond, got) {
    if (cond) { pass++; return; }
    fail++;
    console.log('  ✗', name, got === undefined ? '' : '→ ' + JSON.stringify(got));
}
const RULES = { 'wspolny-mianownik': {}, 'potega-potegi': {} };
const opts = { rules: RULES, concepts: CONCEPTS };
const tree = S._core.parse('(n+3)/(n+1)');

/** poprawne rozwiązanie z budowniczego: 2 sposoby, rozwidlenie, podkrok, krok z drzewem */
function good() {
    const b = M.createBuilder();
    b.krok({ etap: 0, co: 'Typ zadania', po: { zapis: '1^∞' }, relacja: ':', dlaczego: '', stwierdzenie: true })
        .krok({ etap: 1, co: 'Sprowadzam do [[ulamki|wspólnego mianownika]]', przed: { zapis: '(n+3)/(n+1) - 1' }, po: { drzewo: tree },
            relacja: '=', reguła: 'wspolny-mianownik', dlaczego: 'Bo tak.', zmiana: { gdzie: [[0], [1, 0]],
                jak: [{ etap: 1, co: 'Licznik', po: { zapis: 'n+3-(n+1) = 2' }, relacja: ':', dlaczego: '', stwierdzenie: true }] } })
        .rozwidlenie('Dalej można na dwa sposoby', ['Krótko', (/** @type {any} */ v) => v.krok({ etap: 1, co: 'Krótko', po: { zapis: 'e^2' }, relacja: ':', dlaczego: '', stwierdzenie: true })],
            ['Długo', (/** @type {any} */ v) => v.krok({ etap: 1, co: 'Długo 1', po: { zapis: 'a' }, relacja: ':', dlaczego: '', stwierdzenie: true })
                .krok({ etap: 1, co: 'Długo 2', po: { zapis: 'e^2' }, relacja: ':', dlaczego: '', stwierdzenie: true })])
        .wynik({ zapis: 'e^2' });
    const g = b.gotowe();
    return {
        zadanie: { zapis: 'lim n→∞ ((n+3)/(n+1))^(2n)' }, wynik: g.wynik, tytuł: 'Granica',
        sposoby: [
            { id: 'jedynka', nazwa: 'Dorabianie jedynki', opis: '', rodzaj: 'studia', polecany: true, plan: ['Typ', 'Liczenie'], elementy: g.elementy, ściąga: [], zapis: [] },
            { id: 'inny', nazwa: 'Inny', opis: '', rodzaj: 'inne', plan: ['Typ'], elementy: [{ etap: 0, co: 'Od razu', po: { zapis: 'e^2' }, relacja: ':', dlaczego: '', stwierdzenie: true }], ściąga: [], zapis: [] },
        ],
    };
}
/** @param {(s: any) => void} mut @returns {string[]} */
const errs = (mut) => { const s = good(); mut(s); return M.validateSolution(s, opts); };

// ── budowniczy i walidator ──
ok('poprawne rozwiązanie: bez błędów', errs(() => {}).length === 0, errs(() => {}));
ok('budowniczy: rozwidlenie z 2 wariantami', good().sposoby[0].elementy[2].warianty.length === 2);
ok('flattenVariant domyślnie wariant 0', M.flattenVariant(good().sposoby[0].elementy).map((k) => k.co).join('|') === 'Typ zadania|Sprowadzam do [[ulamki|wspólnego mianownika]]|Krótko');
ok('flattenVariant [1] → wariant 1', M.flattenVariant(good().sposoby[0].elementy, [1]).map((k) => k.co).slice(2).join('|') === 'Długo 1|Długo 2');
ok('dwa polecane → błąd', errs((s) => { s.sposoby[1].polecany = true; }).length > 0);
ok('wariant z pustymi elementami → błąd', errs((s) => { s.sposoby[0].elementy[2].warianty[1].elementy = []; }).length > 0);
ok('rozwidlenie z 1 wariantem → błąd', errs((s) => { s.sposoby[0].elementy[2].warianty.pop(); }).length > 0);
ok('nieznane pojęcie [[xyz|…]] → błąd', errs((s) => { s.sposoby[0].elementy[0].co = 'To [[xyz|coś]]'; }).length > 0);
ok('nieznane pojęcie w dlaczego → błąd', errs((s) => { s.sposoby[0].elementy[1].dlaczego = 'Bo [[nie-ma]].'; }).length > 0);
ok('ścieżka gdzie poza drzewem → błąd', errs((s) => { s.sposoby[0].elementy[1].zmiana.gdzie = [[5]]; }).length > 0);
ok('ścieżka gdzie przy zapisie → błąd', errs((s) => { s.sposoby[0].elementy[1].po = { zapis: 'x' }; }).length > 0);
ok('„=” bez przed → błąd', errs((s) => { delete s.sposoby[0].elementy[1].przed; }).length > 0);
ok('nieznana reguła bez stwierdzenia → błąd', errs((s) => { s.sposoby[0].elementy[1].reguła = 'nie-ma'; }).length > 0);
ok('brak reguły i stwierdzenia → błąd', errs((s) => { delete s.sposoby[0].elementy[0].stwierdzenie; }).length > 0);
ok('etap poza planem → błąd', errs((s) => { s.sposoby[0].elementy[0].etap = 3; }).length > 0);
ok('Wyr z drzewem i zapisem → błąd', errs((s) => { s.wynik = { zapis: 'e^2', drzewo: tree }; }).length > 0);
ok('zły rodzaj → błąd', errs((s) => { s.sposoby[0].rodzaj = 'liceum'; }).length > 0);
ok('powtórzone id sposobu → błąd', errs((s) => { s.sposoby[1].id = 'jedynka'; }).length > 0);
ok('plan 5 etapów → błąd', errs((s) => { s.sposoby[1].plan = ['a', 'b', 'c', 'd', 'e']; }).length > 0);
ok('zła relacja → błąd', errs((s) => { s.sposoby[0].elementy[0].relacja = '≈'; }).length > 0);
ok('podkrok bez reguły i stwierdzenia → błąd', errs((s) => { delete s.sposoby[0].elementy[1].zmiana.jak[0].stwierdzenie; }).length > 0);
ok('nodeAt([1,0]) → n w mianowniku', (M.nodeAt(tree, [1, 0]) || {}).v === 'n');

// ── kolejność sposobów: polecany → najkrótszy (bez dodatkowych) → reszta ──
{
    const k = (/** @type {number} */ n) => Array.from({ length: n }, () => ({ etap: 0, co: 'k', po: { zapis: '1' }, relacja: ':', dlaczego: '', stwierdzenie: true }));
    const sp = (/** @type {string} */ id, /** @type {number} */ n, /** @type {any} */ x = {}) => Object.assign({ id, nazwa: id, opis: '', rodzaj: 'inne', plan: ['K'], elementy: k(n), ściąga: [], zapis: [] }, x);
    const ids = (/** @type {any[]} */ l) => M.orderSposoby(l).map((s) => s.id).join(',');
    ok('polecany pierwszy, potem najkrótszy', ids([sp('a', 5), sp('b', 3), sp('c', 7, { polecany: true })]) === 'c,b,a', ids([sp('a', 5), sp('b', 3), sp('c', 7, { polecany: true })]));
    ok('bez polecanego: najkrótszy pierwszy', ids([sp('a', 5), sp('b', 3), sp('c', 4)]) === 'b,a,c');
    ok('dodatkowy nie jest najkrótszym', ids([sp('a', 5), sp('w', 2, { dodatkowy: true }), sp('c', 4)]) === 'c,a,w');
    ok('remis → kolejność silnika', ids([sp('a', 3), sp('b', 3)]) === 'a,b');
    ok('najkrótszy liczony po widocznych krokach (rozwidlenie: wariant 0)', M.visibleCount(good().sposoby[0]) === 3);
}

// ── schemat nowych pól reguł ──
const badRules = Object.entries(FORMULAS).map(([id, f]) => [id, M.validateRuleExtras(id, f)]).filter(([, e]) => e.length);
ok('każdy wpis FORMULAS przechodzi schemat nowych pól', badRules.length === 0, badRules.slice(0, 3));
ok('pytania z wiązaniem «f» i LaTeX-em → OK', M.validateRuleExtras('x', { prościej: 'a $\\frac{1}{n}$', kiedyWolno: 'b', skąd: 'c', pytania: [['Co tu jest f?', 'Tu f to «f», a g to «g_1».']] }).length === 0);
ok('wzór w pytaniu (przycisk) → błąd', M.validateRuleExtras('x', { pytania: [['Co to $f$?', 'odp']] }).length > 0);
ok('niedomknięte « → błąd', M.validateRuleExtras('x', { pytania: [['Tu «f', 'odp']] }).length > 0);
ok('niedomknięta klamra → błąd', M.validateRuleExtras('x', { prościej: '$\\frac{1$' }).length > 0);
ok('prościej pusty → błąd', M.validateRuleExtras('x', { prościej: '' }).length > 0);
ok('pytanie nie para → błąd', M.validateRuleExtras('x', { pytania: [['samo pytanie']] }).length > 0);
ok('pytanie z warunkiem (lista napisów) → OK', M.validateRuleExtras('x', { pytania: [['Czemu?', 'Bo tak.', ['1^∞']]] }).length === 0);
ok('pytanie z pustym warunkiem → błąd', M.validateRuleExtras('x', { pytania: [['Czemu?', 'Bo tak.', []]] }).length > 0);

// ── słownik pojęć ──
for (const id of ['ulamki', 'potegi', 'granice', 'e', 'ln', 'pochodne']) ok('pojęcie z makiety: ' + id, !!CONCEPTS[id]);
for (const [id, c] of Object.entries(CONCEPTS)) {
    ok('pojęcie ' + id + ': id', /^[a-z][a-z0-9-]*$/.test(id));
    ok('pojęcie ' + id + ': nazwa i krótko', typeof c.nazwa === 'string' && !!c.nazwa && typeof c.krótko === 'string' && !!c.krótko);
}

console.log('solution-model: ' + pass + ' OK, ' + fail + ' błędów');
process.exit(fail ? 1 : 0);
