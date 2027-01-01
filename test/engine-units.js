// ============================================================
//  Żywe testy POPRAWNOŚCI silnika dla jednostek — w szczególności KOMPOZYCJA
//  WYMIARÓW (× ÷), której dawniej brakowało w testach (stąd „10 km / 2 km" = 5 mm
//  przeszło niezauważone). Model „jednostka jako etykieta": liczby liczą się jak
//  wpisane, jednostka jedzie z wynikiem; wyświetlenie wg ustawień (baza/konkretna/auto).
//
//  Uruchom:  node test/engine-units.js   (albo npm run test:units)
//  Kod 0 = OK, 1 = niepowodzenia.
// ============================================================
'use strict';
const { api } = require('./_bootstrap');

let pass = 0, fail = 0;
const fails = [];
function near(a, b) { return typeof a === 'number' && typeof b === 'number' && Math.abs(a - b) <= Math.max(1e-9, Math.abs(b) * 1e-9); }
function setLen(mode) { api.state.settings.defaultUnits.length = mode; }
function setMass(mode) { api.state.settings.defaultUnits.mass = mode; }
// oczekuj value (≈) i unit dla wyrażenia
function expect(expr, value, unit) {
    var r = api.evalCalcExpression(expr) || {};
    var okV = (value === undefined) || near(r.value, value);
    var okU = (unit === undefined) || (r.unit === unit);
    if (okV && okU) { pass++; }
    else { fail++; fails.push({ expr: expr, want: value + ' ' + unit, got: r.value + ' ' + r.unit }); }
}

// ── Tryb domyślny (Raycast): wynik w jednostce roboczej (pierwsza wpisana) ──
setLen(''); setMass('');
expect('10 km / 2 km', 5, null);     // iloraz tej samej jednostki = bezwymiarowy
expect('5 km * 2 km', 10, 'km²');   // km·km = km², nie km
expect('10 m / 5 m', 2, null);       // j.w. — 2, nie „2 m”
expect('6 km / 2', 3, 'km');
// szkolne „:” = dzielenie, gdy to nie godzina ani proporcja; ułamek za „:” dzieli w całości
for (const [q, v, u] of [['1/2:4', 0.125, null], ['(1)/(2):4', 0.125, null], ['1/2:1/4', 2, null], ['6:3/4', 8, null], ['2+6:3', 4, null], ['1,5:0,5', 3, null], ['1/2:10', 0.05, null], ['10 kg : 4', 2.5, 'kg'], ['10 m : 2 s', 5, 'm/s']]) expect(q, v, u);
for (const [q, t] of [['14:30', '14:30'], ['12:30 - 8:15', '4 h 15 min'], ['3:4=x:8', 'x = 6']]) if ((api.evalCalcExpression(q) || {}).text !== t) { fail++; console.error('  ✗ „:” zmieniło ' + q); } else pass++;
for (const q of ['1:2:3', '10:2:5', '10:2,5:2', '1/2:1/4:2', '10 m : 2 : 5', '10:-2:5', '10:2e-3:5', '10:2^-1:5', '10:|2-5|:2', '(1:2:3) + 1', '1 + 10:2:5']) if ((api.evalCalcExpression(q) || {}).value != null) { fail++; console.error('  ✗ kilka „:” nie ma wyniku: ' + q); } else pass++;
for (const [q, v] of [['(1)/(2) : 1/(4)', 2], ['(1)/(2):(1)/(4)', 2], ['6 : 3 / 4', 8], ['6 : 3/(4)', 8], ['6:(1)/(4)', 24], ['6:-3/4', -8], ['(1)/(2):-(1)/(4)', -2], ['6:-((3)/(4))', -8], ['1/2:-1/4', -2], ['1/2:1,5/3', 1],
    ['1/2:2/3^2', 2.25], ['6:2^2/3', 4.5], ['6:sqrt(4)/3', 9], ['12:(4)/(2)', 6], ['6:3/4/2', 16], ['6:3/4*2', 16], ['6:2 3/4', 24 / 11], ['6 : ((3)/(4)) + 1', 9], ['(6:3)*(8:4)', 4],
    ['6:1/e', 6 * Math.E], ['6:e/2', 12 / Math.E], ['6:1/√4', 12], ['6:√4/2', 6], ['6:1/|2-5|', 18], ['6:2 π/4', 12 / Math.PI], ['6:|2-5|/2', 4], ['|-6|:3', 2], ['6:1/e^2', 6 * Math.E ** 2], ['6:∛8/2', 6], ['6:2 sin(30)/4', 24], ['6:2√4/3', 4.5], ['6:3/4 - 1', 7],
    ['6:2 + 8:4', 5], ['1/2:4 + 3/4:2', 0.5], ['6:2 - 8:4', 1], ['-6:2 − 8:4', -5], ['6:3/4 + 8:1/2', 24]]) expect(q, v, null);
expect('10 kg : 1/2 m^3', 20, 'kg/m³');
expect('10/4 kg + 1 kg', 3.5, 'kg');
expect('5 km + 300 m', 5.3, 'km');
expect('12 km - 12 km', 0, 'km');
expect('19m + 47%', 27.93, 'm');
expect('2 cm + 5 mm', 2.5, 'cm');

// ── Tryb KONKRETNEJ jednostki (km) ──
setLen('km');
expect('10 km / 2 km', 5, null);     // iloraz tej samej jednostki = bezwymiarowy
expect('5 km * 2 km', 10, 'km²');   // km·km = km², nie km
expect('6 km / 2', 3, 'km');
expect('5 km + 300 m', 5.3, 'km');

// ── Tryb AUTODOBÓR ──
setLen('__auto__');
expect('10 km / 2 km', 5, null);     // j.w. — tryb autodoboru nie zmienia bezwymiarowości
expect('5 km * 2 km', 10, 'km²');   // km·km = km², nie km
expect('10 m / 5 m', 2, null);       // 2, nie „2 m”
expect('6 km / 2', 3, 'km');
expect('5 km + 300 m', 5.3, 'km');
expect('1500 mm', 1.5, 'm');
expect('100 km', 100, 'km');

setMass('__auto__');
expect('2 kg + 300 g', 2.3, 'kg');
expect('2500 g', 2.5, 'kg');

// ── Audyt #62: potęga wiąże się z jednostką obok, nie z całym ułamkiem (m/s^2 = m/(s²), nie (m/s)²) ──
setLen(''); setMass('');
expect('9.81 m/s^2', 9.81, 'm/s²');
expect('2 kg * 9.81 m/s^2', 19.62, 'N');     // było 19,62 J
expect('2 kg * 9,81 m/s^2', 19.62, 'N');
expect('1 kg * 1 m/s^2', 1, 'N');
expect('3 m/s^2 * 2 s', 6, 'm/s');           // było m²/s
expect('10 m/s^2 * 2 kg w N', 20, 'N');
// indeks górny i cyfra przy jednostce = potęga (wpis z klawiatury i odczyt własnego wyniku „m/s²”)
expect('2 kg * 9.81 m/s²', 19.62, 'N');
expect('9.81 m/s²', 9.81, 'm/s²');
expect('9.81 m/s2', 9.81, 'm/s²');
expect('5 m² * 2 m', 10, 'm³');
expect('1 N * 1 m', 1, 'J');                  // bez zmian

// ── PPI (T2-7): długość → px przy zadanym DPI ──
expect('2 in na px przy 96 ppi', 192, 'px');
expect('10 cal na px @ 72 ppi', 720, 'px');
expect('2.54 cm na px przy 96 ppi', 96, 'px');

// ── WALUTY: ten sam model „etykieta" (kursy stubowane, domyślna PLN) ──
api.state.fx.rates = { PLN: 1, EUR: 4.30, USD: 3.95 };
api.state.fx.ts = Date.now();
api.state.settings.defaultCurrency = 'PLN';
expect('100 zł / 4 zł', 25, null);         // kwoty się skracają → 25, nie „25 zł”
expect('5 zł * 2 zł', 10, 'zł');           // 10 zł
expect('100 usd * 4 usd', 1580, 'zł');     // ← był nonsens „6241 zł"; 400 usd = 1580 zł
expect('100 usd / 4 usd', 25, null);        // j.w. — 25, nie „98,75 zł” (kurs nie ma tu czego mnożyć)
expect('12 zł + 20 eur', 98, 'zł');        // miks (suma) — bez zmian
expect('100 usd / 20 eur', 4.593023255813954, null); // skrócenie KRZYŻOWE: 395 zł / 86 zł
expect('20 usd - 5 usd', 59.25, 'zł');     // 15 usd — bez zmian
expect('1000 zł + vat', 1230, 'zł');       // vat nietknięty
expect('brutto 12 zł', 14.76, 'zł');       // vat nietknięty
expect('20 eur na zł', 86, 'zł');          // konwersja nietknięta
// Audyt #62: stawka „waluta na jednostkę” (zł/h, zł/kg, EUR/l) — wcześniej „—”
expect('8 h * 85 zł/h', 680, 'zł');
expect('85 zł/h * 8 h', 680, 'zł');
expect('85 zł/h * 30 min', 42.5, 'zł');       // jednostki czasu się przeliczają
expect('2 eur/kg * 3 kg', 25.8, 'zł');        // 6 € = 25,80 zł (domyślna waluta)
expect('2 eur/kg * 3 kg na eur', 6, '€');
expect('6.89 zł/l * 31.5 l', 217.04, 'zł');   // grosze
expect('100 zł / 4 h', 25, 'zł/h');           // stawka z kwoty i czasu
expect('120 zł / 3 kg', 40, 'zł/kg');
expect('2 kg * 9.81 m/s^2 + 5 zł', undefined, undefined); // bez sensu fizycznie — byle bez wyjątku

// ── Raport ───────────────────────────────────────────────────────────────────
console.log('  ' + (fail ? '✗' : '✓') + ' engine-units: ' + pass + '/' + (pass + fail) + ' PASS');
if (fails.length) {
    console.log('\nNIEPRZESZŁE:');
    fails.forEach(function (f) { console.log('  ✗', f.expr, '| chcę:', f.want, '| mam:', f.got); });
}
process.exit(fail ? 1 : 0); // atrapa fetch trzyma event-loop → kończymy jawnie
