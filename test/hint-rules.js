// T4-17 / T4-19 — unit tests dla js/hint-rules.js
'use strict';
const path = require('path');
global.window = global.window || {};
require(path.join(__dirname, '..', 'js', 'hint-rules.js'));
const H = global.window.MATM0_HINT;

let pass = 0, fail = 0;
function ok(name, cond) {
    if (cond) { pass++; }
    else { fail++; console.log('  ✗', name); }
}

// dzielenie przez zero: wynik „Nie dzielimy przez 0”, chipy z granicami z obu stron (znak zależy od licznika)
{
    const d = H.getLiveHints('1÷0'), m = H.getLiveHints('-3/0');
    ok('1÷0 → chipy 0⁺: +∞ i 0⁻: −∞', d.length === 2 && d[0].label === '0⁺: +∞' && d[0].replace === 'lim x→0+ 1/x' && d[1].label === '0⁻: −∞' && d[1].replace === 'lim x→0- 1/x');
    ok('−3/0 → znaki odwrócone', m.length === 2 && m[0].label === '0⁺: −∞' && m[1].label === '0⁻: +∞' && m[0].replace === 'lim x→0+ -3/x');
    ok('0/0 i 1/0,5 bez chipów granicy', !H.getLiveHints('0/0').some(c => /0⁺/.test(c.label || '')) && !H.getLiveHints('1/0,5').some(c => /0⁺/.test(c.label || '')));
}
var hints = H.getLiveHints('dziś');
ok('dziś → + 90 dni', hints.some(function (c) { return (c.label || c).indexOf('90 dni') >= 0; }));
ok('ile dni → do 1.09', H.getLiveHints('ile dni').some(function (c) { return (c.label || c).indexOf('1.09') >= 0; }));
ok('konwersja kg → lb nie dostaje kolejnego czipa', H.getLiveHints('2 kg na lb').length === 0);
ok('konwersja waluty nie dostaje kolejnego czipa', H.getLiveHints('20 eur na zł').length === 0);
ok('przedział czasu nie dostaje stref i działań', H.getLiveHints('od 8:00 do 16:30').length === 0);
ok('fuzzy czas w tokjo', H.fuzzySuggest('czas w tokjo') === 'czas w Tokio');
ok('fuzzy brak dla 12', H.fuzzySuggest('12') === null);

// --- Warstwa A: „przestań być głupi" (2026-09-09) ---
// 1) Nie dopasowuj niepowiązanych szablonów po znakach: "100 + 23" ≠ "17:00 + 3h".
ok('A: 100 + 23 nie proponuje 17:00 + 3h', H.fuzzySuggest('100 + 23') === null);
['56=56', '5=6', '3<7', '2x≥4', '10 ≠ 3'].forEach(q => ok('fuzzy: równanie/porównanie to nie literówka: ' + q, H.fuzzySuggest(q) === null)); // było 56=56 → 56^56
// 2) Nigdy nie podsuwaj cudzych liczb — trzymaj liczby użytkownika.
ok('A: podstawia liczby usera (2 kg + 300 → 2 kg + 300 g)', H.fuzzySuggest('2 kg + 300') === '2 kg + 300 g');
ok('A: 250 zl + 40 eur zachowuje 250/40', H.fuzzySuggest('250 zl + 40 eur') === '250 zl + 40 eur' ? false : (function () {
    var s = H.fuzzySuggest('250 zl + 40 eur');
    return s == null || (s.indexOf('250') >= 0 && s.indexOf('40') >= 0 && s.indexOf('100') < 0 && s.indexOf('20 eur') < 0);
})());
// 3) Nie proponuj dokładnie tego, co user już wpisał.
ok('A: nie proponuje identycznego (2+2)', H.fuzzySuggest('2+2') === null);
// 4) matchIntent zwraca kształt pod Warstwę B (confidence + numbers + kind).
var mi = H.matchIntent('czas w tokjo');
ok('A: matchIntent kind=typo dla korekty słowa', mi && mi.kind === 'typo' && typeof mi.confidence === 'number' && mi.confidence > 0);
var mi2 = H.matchIntent('2 kg + 300');
ok('A: matchIntent kind=template + numbers', mi2 && mi2.kind === 'template' && mi2.numbers.join(',') === '2,300');
// 5) Szkielet rozróżnia kształty liczbowe.
ok('A: skeleton 17:00 + 3h', H.skeleton('17:00 + 3h') === '#:# + #h');
ok('A: skeleton 100 + 23', H.skeleton('100 + 23') === '# + #');

// --- Warstwa B / B3: normalizacja swobodnego zdania → kandydat wyrażenia (2026-09-09) ---
ok('B3: ile to 5 plus 5 → 5 + 5', H.normalizeIntent('ile to 5 plus 5') === '5 + 5');
ok('B3: ile wynosi 5+5 → 5 + 5', H.normalizeIntent('ile wynosi 5+5') === '5 + 5');
ok('B3: policz 2+2 → 2 + 2', H.normalizeIntent('policz 2+2') === '2 + 2');
ok('B3: trailing ? / =', H.normalizeIntent('2+2?') === '2 + 2' && H.normalizeIntent('5 plus 5 =') === '5 + 5');
ok('B3: 100 dodać 23 (pl-litera) → 100 + 23', H.normalizeIntent('100 dodać 23') === '100 + 23');
ok('B3: 10 odjąć 4 → 10 - 4', H.normalizeIntent('10 odjąć 4') === '10 - 4');
ok('B3: 5 pomnożyć przez 3 → 5 * 3', H.normalizeIntent('5 pomnożyć przez 3') === '5 * 3');
ok('B3: 5 razy 3 → 5 * 3', H.normalizeIntent('5 razy 3') === '5 * 3');
ok('B3: 20 podzielić przez 4 → 20 / 4', H.normalizeIntent('20 podzielić przez 4') === '20 / 4');
ok('B3: EN what is 5 times 3 → 5 * 3', H.normalizeIntent('what is 5 times 3') === '5 * 3');
ok('B3: nie rusza gdy brak zmian (100 + 23)', H.normalizeIntent('100 + 23') === null);
ok('B3: nie łapie „przez" w środku słowa (przezrocze)', H.normalizeIntent('przezrocze 5') === null);
ok('B3: pusty/tekstowy → null', H.normalizeIntent('') === null && H.normalizeIntent('zwykły tekst') === null);

// Brutto/netto: VAT ↔ pensja jednym chipem (podmienia całe wyrażenie, ta sama kwota)
function sw(e) { var c = H.getLiveHints(e); return c.length === 1 && c[0].replace ? c[0] : null; }
ok('netto 7000 → pensja 7000', (sw('netto 7000') || {}).replace === 'pensja 7000');
ok('7 000 zł netto → pensja 7 000 zł', (sw('7 000 zł netto') || {}).replace === 'pensja 7 000 zł');
ok('brutto 5000 → pensja netto 5000', (sw('brutto 5000') || {}).replace === 'pensja netto 5000');
ok('100 zł netto ile brutto → pensja netto 100 zł', (sw('100 zł netto ile brutto') || {}).replace === 'pensja netto 100 zł');
ok('pensja 7000 → netto 7000 zł', (sw('pensja 7000') || {}).replace === 'netto 7000 zł');
ok('pensja netto 5000 → brutto 5000 zł', (sw('pensja netto 5000') || {}).replace === 'brutto 5000 zł');
ok('krótki podpis + pełny opis', (sw('netto 7000') || {}).label === 'To pensja?' && /na rękę z 7000 brutto/.test((sw('netto 7000') || {}).title));
ok('ze stawką albo słowem vat — bez chipa', !sw('netto 100 8%') && !sw('100 + vat') && !sw('vat od 100'));
ok('inna waluta — bez chipa (pensja tylko w zł)', !sw('netto 7000 €'));

// Audyt #39: podpowiedzi na żywo nie psują gotowego działania ani nie mylą wymiarów
ok('14:30 + 2 h 45 min nie proponuje + 3h', !H.getLiveHints('14:30 + 2 h 45 min').some(c => /\+\s*3h/.test(c.label)));
ok('ile dni do 25.12 nie proponuje do 1.09', !H.getLiveHints('ile dni do 25.12').some(c => /do 1\.09/.test(c.label)));
ok('5 km * 5 km nie proponuje długości (+ 300 m / na ft)', H.getLiveHints('5 km * 5 km').length === 0);
ok('2 kW * 3 h 30 min nie proponuje mocy (na W)', H.getLiveHints('2 kW * 3 h 30 min').length === 0);
ok('500 N / 2 m^2 nie proponuje długości (+ 300 m / na ft)', H.getLiveHints('500 N / 2 m^2').length === 0);
ok('gołe 14:30 dalej proponuje + 3h', H.getLiveHints('14:30').some(c => /\+\s*3h/.test(c.label)));
ok('gołe 5 km dalej proponuje na ft', H.getLiveHints('5 km').some(c => /na ft/.test(c.label)));

// --- Naturalny język: chipy prefiksów online + modyfikatory pogody + getIncompleteNlHint ---
function labelsOf(expr) { return H.getLiveHints(expr).map(c => c.label); }
{
    const p = labelsOf('pogoda');
    ok('pogoda → chipy Wrocław, Warszawa, jutro, za 4 h',
        ['Wrocław', 'Warszawa', 'jutro', 'za 4 h'].every(l => p.includes(l)));
    const pwPrep = labelsOf('pogoda w');
    ok('pogoda w → tylko miasta (bez „pogoda w jutro”)',
        ['Wrocław', 'Warszawa', 'Kraków'].every(l => pwPrep.includes(l)) && !pwPrep.includes('jutro'));
    const wiPrep = labelsOf('weather in');
    ok('weather in → tylko miasta (bez „weather in in 4 h”)',
        ['Paris', 'London'].every(l => wiPrep.includes(l)) && !wiPrep.includes('in 4 h'));
    const pnj = labelsOf('pogoda na jutro');
    ok('pogoda na jutro (mimo „na”) → chipy miast (Wrocław, Warszawa, Kraków)',
        ['Wrocław', 'Warszawa', 'Kraków'].every(l => pnj.includes(l)));
    const wen = labelsOf('weather in Paris');
    ok('weather in Paris (mimo „in”) → angielskie modyfikatory (tomorrow, in 4 h, feels like)',
        ['tomorrow', 'in 4 h', 'feels like'].every(l => wen.includes(l)));
    const pw = labelsOf('pogoda wrocław');
    ok('pogoda wrocław → polskie modyfikatory (jutro, pojutrze, za 4 h, odczuwalna)',
        ['jutro', 'pojutrze', 'za 4 h', 'odczuwalna'].every(l => pw.includes(l)));

    // Kompletne zapytania pogodowe (z modyfikatorem czasu, odczuwalną albo jednostką) → brak chipów
    for (const done of [
        'pogoda wrocław jutro',
        'pogoda wrocław pojutrze',
        'pogoda wrocław za 4 h',
        'pogoda wrocław za 2 dni',
        'pogoda wrocław w piątek',
        'pogoda wrocław odczuwalna',
        'pogoda wrocław dziś',
        'pogoda wrocław °F',
        'temperatura w Paryżu na F',
        'weather in Paris tomorrow',
        'weather in Paris in 4 h',
        'weather in Paris feels like',
        'weather in Paris in F',
    ]) {
        ok('kompletna pogoda bez chipów: ' + done, H.getLiveHints(done).length === 0);
    }

    // Odstępy chip.insert: brak podwójnej spacji po spacji końcowej i brak sklejania słów bez spacji
    const cNoSp = H.getLiveHints('pogoda')[0];
    const cWithSp = H.getLiveHints('pogoda ')[0];
    ok('chip bez spacji końcowej nie skleja słów', cNoSp && ('pogoda' + cNoSp.insert) === 'pogoda Wrocław');
    ok('chip ze spacją końcową nie dubluje spacji', cWithSp && ('pogoda ' + cWithSp.insert) === 'pogoda Wrocław');
    const cmNoSp = H.getLiveHints('pogoda wrocław')[0];
    const cmWithSp = H.getLiveHints('pogoda wrocław ')[0];
    ok('chip modyfikatora bez spacji nie skleja', cmNoSp && ('pogoda wrocław' + cmNoSp.insert) === 'pogoda wrocław jutro');
    ok('chip modyfikatora ze spacją nie dubluje spacji', cmWithSp && ('pogoda wrocław ' + cmWithSp.insert) === 'pogoda wrocław jutro');

    // Prefiksy online: dojazd/odległość, akcje, kurs, czas w / time in
    const r1 = H.getLiveHints('czas dojazdu');
    ok('czas dojazdu → chipy trasy', r1.some(c => /Gdańska do Krakowa/.test(c.label)));
    const r2 = H.getLiveHints('odległość');
    ok('odległość → chipy trasy', r2.some(c => /Warszawy do Berlina/.test(c.label)));
    const rZ = H.getLiveHints('dojazd z')[0];
    ok('dojazd z → nie dubluje „z”', rZ && ('dojazd z' + rZ.insert) === 'dojazd z Gdańska do Krakowa');
    const ak = labelsOf('akcje');
    ok('akcje → AAPL / CDR.WA / NVDA', ['AAPL', 'CDR.WA', 'NVDA'].every(l => ak.includes(l)));
    const ku = labelsOf('kurs');
    ok('kurs → BTC / ETH', ['BTC', 'ETH'].every(l => ku.includes(l)));
    const cw = labelsOf('czas w');
    ok('czas w → Tokio / Londyn', ['Tokio', 'Londyn'].every(l => cw.includes(l)));
    const ti = labelsOf('time in');
    ok('time in → Tokyo / London', ['Tokyo', 'London'].every(l => ti.includes(l)));

    // getIncompleteNlHint — łagodne wskazówki dla niedokończonych prefiksów NL
    ok('getIncompleteNlHint jest funkcją', typeof H.getIncompleteNlHint === 'function');
    if (typeof H.getIncompleteNlHint === 'function') {
        ok('incomplete: pogoda → Wpisz miasto', H.getIncompleteNlHint('pogoda') === 'Wpisz miasto');
        ok('incomplete: pogoda jutro → Wpisz miasto', H.getIncompleteNlHint('pogoda jutro') === 'Wpisz miasto');
        ok('incomplete: pogoda w → Wpisz miasto', H.getIncompleteNlHint('pogoda w') === 'Wpisz miasto');
        ok('incomplete: czas dojazdu → Wpisz trasę: z A do B', H.getIncompleteNlHint('czas dojazdu') === 'Wpisz trasę: z A do B');
        ok('incomplete: odległość → Wpisz trasę: z A do B', H.getIncompleteNlHint('odległość') === 'Wpisz trasę: z A do B');
        ok('incomplete: akcje → Wpisz spółkę lub ticker', H.getIncompleteNlHint('akcje') === 'Wpisz spółkę lub ticker');
        ok('incomplete: czas w → Wpisz miasto', H.getIncompleteNlHint('czas w') === 'Wpisz miasto');
        ok('incomplete: przelicz zawiera „jednostkę”', /jednostkę/.test(H.getIncompleteNlHint('przelicz') || ''));
        ok('incomplete: pogoda wrocław → null', H.getIncompleteNlHint('pogoda wrocław') === null);
        ok('incomplete: abcdef → null', H.getIncompleteNlHint('abcdef') === null);
    }

    // Brak kolizji LIVE_RULES z odwróconym szykiem stref czasowych i komendami giełda/krypto w zł
    ok('Tokio czas nie dostaje chipów czas/w Tokio', H.getLiveHints('Tokio czas').length === 0);
    ok('Chamonix teraz nie dostaje chipów czas/w Tokio', H.getLiveHints('Chamonix teraz').length === 0);
    ok('gołe czas dalej dostaje chipy', H.getLiveHints('czas').some(c => c.label === 'w Tokio'));
    ok('gołe teraz dalej dostaje chipy', H.getLiveHints('teraz').some(c => c.label === 'w Tokio'));
    ok('akcje AAPL w zł nie dostaje chipów walutowych', H.getLiveHints('akcje AAPL w zł').length === 0);
    ok('25 akcji AAPL w zł nie dostaje chipów walutowych', H.getLiveHints('25 akcji AAPL w zł').length === 0);
    ok('1 BTC w zł nie dostaje chipów walutowych', H.getLiveHints('1 BTC w zł').length === 0);
    ok('ile kosztuje 1 BTC w zł nie dostaje chipów walutowych', H.getLiveHints('ile kosztuje 1 BTC w zł').length === 0);
    ok('akcje AAPL w $ nie dostaje chipów', H.getLiveHints('akcje AAPL w $').length === 0);
    ok('gołe 100 zł dalej dostaje chipy walutowe', H.getLiveHints('100 zł').some(c => c.label === 'na usd'));

    // Nowe wzorcowe komendy w KNOWN_COMMANDS
    for (const cmd of ['pogoda wrocław jutro', 'pogoda pojutrze w Krakowie', 'przelicz 2 kg na lb', 'akcje AAPL w zł']) {
        ok('KNOWN_COMMANDS zawiera: ' + cmd, H.KNOWN_COMMANDS.includes(cmd));
    }
}

console.log('  ' + (fail ? '✗' : '✓') + ' hint-rules: ' + pass + '/' + (pass + fail) + ' PASS');
process.exit(fail ? 1 : 0);
