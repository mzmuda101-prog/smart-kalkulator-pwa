// Zwykłe zdania i zapisy z audytu 2027-01: mają dać wynik albo powiedzieć, jak to wpisać.
// Liczby sprawdzane niezależnie (rachunek obok), nie z aplikacji. Uruchom: node test/natural-input.js
// @ts-check
'use strict';
const { api } = require('./_bootstrap');
const w = global.window;
let pass = 0, fail = 0;
const ok = (name, cond, got) => { if (cond) pass++; else { fail++; console.log('  ✗', name, '→', JSON.stringify(got)); } };
const near = (a, b) => typeof a === 'number' && Math.abs(a - b) <= 1e-9 * Math.max(1, Math.abs(b));

// ── kalkulator: wartość i jednostka ──
const VAL = [
    ['20 procent ze 150', 150 * 0.2, null], ['20% to 50, ile to 100%', 50 / 0.2, null], ['20% to 50 zł ile to 100%', 250, 'zł'],
    ['199 zł minus 30%', 139.3, 'zł'], ['1 000 zł plus 10%', 1100, 'zł'], ['cena 199 zł po rabacie 30%', 139.3, 'zł'],
    ['wzrost z 80 na 100', 25, '%'], ['wzrost z 80 do 100', 25, '%'], ['o ile % wzrosło z 80 do 100', 25, '%'],
    ['spadek z 200 na 150', -25, '%'], ['o ile % spadło z 200 zł do 150 zł?', -25, '%'], ['różnica procentowa 80 i 100', 25, '%'],
    ['1000 netto + 23% VAT', 1230, null], ['1000 zł netto + VAT 8%', 1080, 'zł'], ['1230 brutto bez VAT', 1000, null], ['1080 zł brutto bez 8% VAT', 1000, 'zł'],
    ['netto z 1230 zł brutto', 1000, 'zł'], ['brutto z 1000 zł netto', 1230, 'zł'],
    ['4m x 5m', 20, 'm²'], ['4 m x 2,5 m', 10, 'm²'], ['pokój 4m x 5m ile m2', 20, 'm²'], ['pokój 4 x 5 m', 20, 'm²'], ['50 cm x 2 m ile m2', 1, 'm²'], ['4m x 5m x 2,5m', 50, 'm³'],
    ['2000 W przez 3 godziny po 1,10 zł za kWh', 6.6, 'zł'], ['2 kW przez 90 min po 1 zł/kWh', 3, 'zł'],
    ['100 zł / 4 osoby', 25, 'zł'], ['100 zł / 5 osób', 20, 'zł'],
    ['M(H2O)', 18.015, 'g/mol'], ['M(NaCl)', 58.44, 'g/mol'],
    // recenzje PR #54
    ['20 procentów ze 150', 30, null], ['199 zł minus 30 procentów', 139.3, 'zł'], ['cena 199 zł minus 30%', 139.3, 'zł'], ['koszt 200 zł plus 15%', 230, 'zł'], ['cena 1000 zł netto + VAT 23%', 1230, 'zł'],
    ['4 x 5 cm x 2 m', 0.04 * 0.05 * 2 * 1000, 'l'], ['10 x 10 cm x 3 m', 0.1 * 0.1 * 3 * 1000, 'l'], ['wymiary 120 x 60 x 75 cm', 540, 'l'],
    ['wzrost z 80 zł na 100 pln', 25, '%'], ['wzrost z 80 € na 100 eur', 25, '%'], ['1000 netto + 8% VAT 8%', 1080, null],
    // bez zmian
    ['20 procent z 150', 30, null], ['4 x 5', 20, null], ['pierwiastek z 9', 3, null], ['7000 brutto na rękę', 5101.67, 'zł'],
];
const rates = api.state.fx.rates;
api.state.fx.rates = { PLN: 1, EUR: 4.3, USD: 4 }; // „80 € na 100 eur” bez kursów czeka na ich pobranie
for (const [q, v, u] of VAL) { const r = api.evalCalcExpression(q); ok(q, r && near(r.value, v) && (r.unit || null) === u, r && [r.value, r.unit, r.text]); }
api.state.fx.rates = rates;

// pensja w dwóch zapisach = ta sama odpowiedź, a VAT ma w opisie „VAT”
const gross = api.evalCalcExpression('brutto z 5000 na rękę').value;
for (const q of ['5000 na rękę na brutto', '5000 na rękę ile to brutto', 'pensja 5000 netto na brutto']) ok(q, api.evalCalcExpression(q).value === gross, api.evalCalcExpression(q).value);
for (const q of ['7000 brutto ile to netto', 'netto z 7000 brutto']) ok(q + ' (opis VAT 23%)', /^VAT 23%/.test(api.evalCalcExpression(q).explain.title), api.evalCalcExpression(q).explain);

// daty: od ustalonego dnia
w.MATM0_PARSER.setTodayForTests(new Date(2027, 0, 1));
for (const [q, d] of [['za 3 tygodnie od dziś', '22.1.2027'], ['3 tygodnie od dziś', '22.1.2027'], ['za 2 dni od jutra', '4.1.2027'], ['10 dni od 1.02.2027', '11.2.2027']]) {
    const t = String(api.evalCalcExpression(q).text); ok(q, t.startsWith(d + ' '), t);
}
w.MATM0_PARSER.clearTodayForTests();

// ── teksty: chemia i zespolone ──
const TXT = [
    ['Fe + O2 = Fe2O3', 'Użyj strzałki -> zamiast ='], ['H2 + O2 = H2O', 'Użyj strzałki -> zamiast ='],
    ['fe + o2 -> fe2o3', 'Symbole pierwiastków piszemy wielką literą, np. Fe, O2, H2O'], ['masa molowa h2o', 'Symbole pierwiastków piszemy wielką literą, np. H2O, NaCl'],
    ['Na + Cl2 = NaCl', 'Użyj strzałki -> zamiast ='], ['Mg + O2 = MgO', 'Użyj strzałki -> zamiast ='], ['H2 + Cl2 = HCl', 'Użyj strzałki -> zamiast ='], ['C + O2 = CO', 'Użyj strzałki -> zamiast ='],
    ['zamień 1+i na postać trygonometryczną', '√2 · (cos(π/4) + i · sin(π/4))'], ['zapisz 1+i w postaci wykładniczej', '√2 · e^(i · π/4)'],
    ['pierwiastki z -1', 'w₀ = i, w₁ = −i'], ['pierwiastek z 3+4i', 'w₀ = 2 + i, w₁ = −2 − i'],
];
for (const [q, t] of TXT) { const r = api.evalCalcExpression(q); ok(q, r.text === t, r.text); }
const m = api.evalCalcExpression('masa molowa H2SO4').explain;
ok('składniki masy H2SO4', m.title === 'H₂SO₄: 2 × 1,008 + 32,06 + 4 × 15,999' && m.textRows.length === 3, m);

// matematyka i fizyka nie dostają podpowiedzi z chemii; niejasne wpisy milczą
for (const q of ['P1V1 = P2V2', 'V1 + V2 = V3', 'B + C = BC', 'M(x)', 'in2 -> cm2', '80 zł minus', 'wzrost z 80 zł na 100 eur', '10 dni roboczych od dziś', '4m x 5s', '4 cm x 5 x 2 m', '0,5 roku od dziś', '1,5 miesiąca od 1.01.2027', '1000 netto + 8% VAT 23%', '1080 brutto bez 8% VAT 23%', 'P2 + V = PV', '20 mW przez 3 h po 1 zł za kWh']) {
    const r = api.evalCalcExpression(q); ok('cisza: ' + q, r.value == null && r.text == null, [r.value, r.text]);
}

// notatka: zdanie o wzroście to tekst, suma zostaje jak była
const note = api.evalNotepadLines('Wzrost z 80 na 100\n10 zł\nrazem');
ok('Notatnik: suma bez procentu ze zdania', note[2].value === 10, note.map((l) => l.value));

// notatka: obok kwot liczą się tylko kwoty; same metry nadal się sumują
/** @type {Array<[string, string]>} */
const NOTES = [
    ['pokój 4m x 5m\nfarba 200 zł\nwałek 30 zł\nrazem', '230,00 zł'], ['ściana 3m x 2,5m\nfarba 120 zł\nrazem(zł)', '120,00 zł'],
    ['pokój 4 m * 5 m\n10 zł\nsuma wszystkiego', '10,00 zł'], ['masa molowa H2O\n10 zł\nrazem', '10,00 zł'],
    ['różnica procentowa 80 i 100\n10 zł\nrazem', '10,00 zł'], ['20 procent ze 150\n10 zł\nrazem', '10,00 zł'], ['20% to 50, ile to 100%\n10 zł\nrazem', '10,00 zł'], ['M(H2O)\n10 zł\nrazem', '10,00 zł'],
    ['pokój 4m x 5m\nkuchnia 3m x 4m\nrazem', '32 m²'], ['mąka: 2 kg\nfarba 200 zł\nrazem(kg)', '2 kg'], ['mąka: 2 kg\nfarba 200 zł\nrazem / 4', '50,00 zł'],
];
for (const [text, t] of NOTES) { const l = api.evalNotepadLines(text); ok('Notatnik: ' + text, l[l.length - 1].text.replace(/\s/g, ' ') === t, l[l.length - 1].text); }
for (const q of ['różnica procentowa 80 i 100', '20 procent ze 150', 'M(H2O)']) ok('Notatnik: bez wyniku ' + q, api.evalNotepadLines(q)[0].value == null, api.evalNotepadLines(q)[0].value);
const bar = api.summarizeNotepad(api.evalNotepadLines('# Metraż\npokój 4m x 5m\n# Zakupy\nfarba 200 zł\nwałek 30 zł'));
ok('pasek Łącznie: same kwoty, sekcja metrów bez „zł”', bar.value === 230 && bar.sections.length === 1, bar);
const mix = api.summarizeNotepad(api.evalNotepadLines('# Parametry\n2 kg\n3 m\n# Osoby\nosoby: 6\n# Zakupy\n200 zł\n30 zł'));
ok('pasek Łącznie: sekcja kg i m ani gołych liczb nie dostaje „zł”', mix.value === 230 && mix.sections.map((/** @type {any} */ s) => s.name).join() === 'Zakupy', mix);
/* panel Zmienne pokazuje to samo co wynik linii, także gdy dziedziczenie jednostki jest wyłączone */
const npSettings = api.state.settings, inherit = npSettings.notepadSumUnit;
for (const [mode, unit] of [['inherit', 'zł'], ['none', null]]) {
    npSettings.notepadSumUnit = mode;
    const text = 'mąka: 2 kg\nfarba 200 zł\nkoszt: razem / 2', line = api.evalNotepadLines(text)[2], vars = api._smoke.npListVars(text);
    ok('zmienna z razem, jednostka ' + mode, line.value === 100 && vars.locals.koszt === 100 && vars.localUnits.koszt === unit && /zł$/.test(line.text) === !!unit, [line.text, vars]);
}
npSettings.notepadSumUnit = inherit;

// M(…) użytkownika wygrywa z masą molową
const saved = api.state.constants;
const withConst = (/** @type {any[]} */ c, /** @type {string} */ q) => { api.state.constants = c; const r = api.evalCalcExpression(q); api.state.constants = saved; return r; };
ok('stałe M i C', withConst([{ name: 'M', value: '10' }, { name: 'C', value: '5' }], 'M(C)').value === 50);
ok('funkcja M', withConst([{ name: 'M', value: '2*x' }, { name: 'H', value: '3' }], 'M(H)').value === 6, withConst([{ name: 'M', value: '2*x' }, { name: 'H', value: '3' }], 'M(H)'));
ok('M użytkownika, obcy wzór: cisza', withConst([{ name: 'M', value: '10' }], 'M(H2O)').unit !== 'g/mol');

// długi zlepek liter nie zamraża karty (dawniej czas rósł wykładniczo)
for (const q of ['masa molowa ' + 'co'.repeat(35) + 'z', 'a2 + ' + 'co'.repeat(35) + 'z -> b']) { const t0 = performance.now(); api.evalCalcExpression(q); const ms = performance.now() - t0; ok('czas: ' + q.slice(0, 20), ms < 50, ms); }

// mała zmiana w opisie nie znika do zera
const tiny = api.evalCalcExpression('wzrost z 100000 na 100001').explain, tiny2 = api.evalCalcExpression('wzrost z 0,0000001 na 0,0000002').explain;
ok('opis 0,001%', tiny.title === 'Wzrost o 0,001%', tiny);
ok('opis małych liczb', tiny2.textRows[0][1] === '0,0000001' && /^0,0000001 /.test(tiny2.textRows[1][1]), tiny2);

for (const q of ['A + B = C', 'F = m*a', 'O + H = 10']) ok('bez podpowiedzi o strzałce: ' + q, api.evalCalcExpression(q).kind !== 'chem', api.evalCalcExpression(q));

// ── Komenda ──
const cmd = (s) => api.parseCommandSeries(s);
const shape = (s) => cmd(s).map((p) => p.type).join(',');
for (const q of ['wykres x^2-3', 'wykres y = x^2 - 3', 'narysuj x^2 - 3', 'plot x^2-3', 'narysuj wykres funkcji x^2 - 3', 'Wykres: x^2-3', 'sin(x);']) ok(q, shape(q) === 'function', cmd(q));
for (const q of ['sin(x); cos(x)', 'y=sin(x); y=cos(x)', 'sin(x), cos(x)', 'sin(x) i cos(x)', 'wykres sin(x) i cos(x)']) ok(q, shape(q) === 'function,function', cmd(q));
// przecinki i średniki, które już coś znaczą
for (const q of ['(cos(t); sin(t))', '(cos(t), sin(t))', 'x=cos(t); y=sin(t)']) ok(q, cmd(q).length === 1 && cmd(q)[0].spec.kind === 'parametric', cmd(q));
ok('złożenie funkcji to nie dwa wykresy', shape('f(g(x)) f(x)=x^2, g(x)=x+1') === 'unknown');
for (const q of ['y = 0,5x', 'max(x; 2)', 'sin(x) {0 <= x <= 5}', 'a*x^2 + b']) ok(q, shape(q) === 'function', cmd(q));
ok('x=3; x=5', shape('x=3; x=5') === 'vertical,vertical', cmd('x=3; x=5'));
ok('prostokąt 100x50', cmd('prostokąt 100x50')[0].data.w === 100 && cmd('prostokąt 100x50')[0].data.h === 50, cmd('prostokąt 100x50'));
ok('okrąg r=50', cmd('okrąg r=50')[0].data.r === 50, cmd('okrąg r=50'));
for (const q of ['trójkąt 3,4 5,6', 'trójkąt 3,4,5,6', 'plot + x', 'wykres - x', 'rysuj * x']) ok('bez zgadywania: ' + q, shape(q) === 'unknown', cmd(q));
for (const q of ['trójkąt 3,5 4,5 5,5', 'trójkąt 3,4,5', 'trójkąt 3, 4, 5', 'trójkąt 3;4;5', 'trójkąt 3x4x5']) ok(q, shape(q) === 'geometry' && !cmd(q)[0].data.error, cmd(q));
for (const q of ['120/-3', 'y=120/-3', 'narysuj funkcję x^2', 'wykres -x', 'wykres funkcji - x', 'narysuj wykres - x', 'wykres funkcji: - x', 'wykres (x+1)/x', 'Wykresy: x^2', 'plot +x']) ok(q, shape(q) === 'function', cmd(q));
ok('120/-3 ;; x^2', shape('120/-3 ;; x^2') === 'function,function');
const tri = cmd('trójkąt 3 4 5')[0].data.vertices, side = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
ok('trójkąt 3 4 5', [[1, 2, 3], [0, 2, 4], [0, 1, 5]].every(([a, b, d]) => near(side(tri[a], tri[b]), d)), tri);
ok('trójkąt 1 2 5', /nie da się/.test(cmd('trójkąt 1 2 5')[0].data.error), cmd('trójkąt 1 2 5'));
const err = (s) => { const p = cmd(s); return p.length === 1 && p[0].type === 'unknown' ? p[0].error : p; };
for (const [q, e] of [
    ['foo x', 'Nieznana nazwa: foo'], ['zażółć x', 'Nieznana nazwa: zażółć'], ['prostokąt', 'Prostokąt zapisz tak: prostokąt=100x50'], ['wykres', 'Dopisz wzór, np. wykres x^2 - 3'],
    ['sin(x) | cos(x)', 'Dwa wykresy rozdziel ;; albo Enterem: sin(x) ;; cos(x)'], ['y=x^2, x>0', 'Przedział zapisz w klamrach: y=x^2 {x>0}'],
    ['cos(x) + oś', 'Nieznana nazwa: oś'], ['sin(x) + siła', 'Nieznana nazwa: siła'], ['sin(x) + in', 'Nieznana nazwa: in'], ['pi + i', 'Nieznana nazwa: i'], ['żółw x', 'Nieznana nazwa: żółw'], ['ósemka x', 'Nieznana nazwa: ósemka'], ['pi x bla', 'Nieznana nazwa: bla'], ['pi÷pi + pip', 'Nieznana nazwa: pip'], ['plot + x', 'Nieznana nazwa: plot'],
    ['y=x^2, x>0, x<5', 'Przedział zapisz w klamrach: y=x^2 {0<x<5}'], ['x^2, x>=0, x<5', 'Przedział zapisz w klamrach: x^2 {0<=x<5}'], ['y=x^2, x>5, x<0', 'Przedział zapisz w klamrach: y=x^2 {0 <= x <= 5}'],
    ['y=x^2, x>-pi, x<pi', 'Przedział zapisz w klamrach: y=x^2 {-pi<x<pi}'], ['y=x^2, x>1, x<5/2', 'Przedział zapisz w klamrach: y=x^2 {1<x<5/2}'], ['y=x^2, x>3, x<5/2', 'Przedział zapisz w klamrach: y=x^2 {0 <= x <= 5}'],
    ['x=120/−3', 'Liczba części musi być dodatnia, np. x=120/4.'], ['x(d)=10/-3', 'Liczba części musi być dodatnia, np. x=120/4.'],
    ['x=120/0', 'Dopisz liczbę punktów, np. x=120/4.'], ['x=120/-3', 'Liczba części musi być dodatnia, np. x=120/4.'],
]) ok(q, err(q) === e, err(q));
for (const q of ['y=x^2 {x>0}', 'y=x^2 {0<x<5}', 'x^2 {0<=x<5}', 'y=x^2 {-pi<x<pi}', 'y=x^2 {1<x<5/2}', 'y=x^2 {0 <= x <= 5}']) ok('podpowiedziany przedział działa: ' + q, shape(q) === 'function', cmd(q));
ok('x=10/4 to prosta, x=120/4 to podział', shape('x=10/4') === 'vertical' && shape('x(d)=10/4') === 'division' && shape('x=120/4') === 'division');

console.log((fail ? '❌' : '✅') + ' natural-input: ' + pass + ' ok' + (fail ? ', ' + fail + ' błędów' : ''));
process.exit(fail ? 1 : 0);
