// ============================================================
//  ALGEBRA WYMIAROWA (js/quantity-algebra.js) — testy poprawności.
//
//  Chroni to, czego stringowy pipeline nie umiał: mnożenie i dzielenie
//  wielkości składa WYMIAR, zamiast doklejać pierwszą wpisaną jednostkę.
//  Przed tym modułem „5 km * 5 km" dawało „25 km", a „10 m / 2 s" — nic.
//
//  Równie ważne są tu BAIL-OUTY: przypadki, w których algebra MUSI oddać
//  robotę staremu silnikowi (sąsiedztwo = suma, waluty, procenty, funkcje).
//
//  Uruchom:  node test/quantity-algebra.js   (albo npm run test:qalg)
//  Kod 0 = OK, 1 = niepowodzenia.
// ============================================================
'use strict';
const { api } = require('./_bootstrap');

let pass = 0, fail = 0;
const fails = [];

function near(a, b) {
    if (typeof a !== 'number' || typeof b !== 'number') return false;
    return Math.abs(a - b) <= Math.max(1e-9, Math.abs(b) * 1e-9);
}
// oczekuj value (≈) i unit; unit === undefined → nie sprawdzaj, null → ma być bezwymiarowo
function expect(expr, value, unit) {
    const r = api.evalCalcExpression(expr) || {};
    const okV = (value === undefined) || near(r.value, value);
    const okU = (unit === undefined) || (r.unit === unit);
    if (okV && okU) pass++;
    else { fail++; fails.push({ expr, want: value + ' ' + unit, got: r.value + ' ' + r.unit }); }
}
// oczekuj, że silnik NIC nie zwróci (wymiary niezgodne)
function expectEmpty(expr) {
    const r = api.evalCalcExpression(expr) || {};
    if (r.value == null && r.text == null) pass++;
    else { fail++; fails.push({ expr, want: '∅', got: r.value + ' ' + r.unit }); }
}
// oczekuj konkretnego tekstu wyniku (czytelny czas itp.)
function expectText(expr, text) {
    const r = api.evalCalcExpression(expr) || {};
    if (r.text === text) pass++;
    else { fail++; fails.push({ expr, want: text, got: String(r.text) }); }
}

api.state.settings.defaultUnits.length = '';
api.state.settings.defaultUnits.mass = '';

// ── Iloczyn składa wymiar ──
expect('5 km * 5 km', 25, 'km²');
expect('10 m * 10 m', 100, 'm²');
expect('10 m * 10 m * 10 m', 1000, 'm³');
expect('(5 m)^2', 25, 'm²');
expect('2 m^2 * 3', 6, 'm²');

// ── Iloraz składa wymiar ──
expect('10 m / 2 s', 5, 'm/s');
expect('100 km / 2 h', 50, 'km/h');
expect('1 m / 1 s / 1 s', 1, 'm/s²');
expect('6 kg / 2 m^3', 3, 'kg/m³');

// ── Wymiary się skracają → wynik jest LICZBĄ, nie „5 km" ──
expect('10 km / 2 km', 5, null);
expect('10 m / 5 m', 2, null);
expect('1 h / 10 min', 6, null);

// ── Mnożenie/dzielenie mieszane: jednostka wychodzi z wymiaru ──
expect('60 km/h * 2 h', 120, 'km');
expect('120 km / 60 km/h', 2, 'h');

// ── Jawna konwersja wyniku złożonego ──
expect('10 m / 2 s na km/h', 18, 'km/h');
expect('5 km * 5 km na ha', 2500, 'ha');

// ── Niezgodne wymiary nie dają wyniku (zamiast cichej bzdury) ──
expectEmpty('10 m + 5 s');
expectEmpty('3 kg - 2 m');

// ── BAIL-OUT: sąsiedztwo bez operatora to SUMA, nie iloczyn ──
expectText('3 h 20 min + 45 min', '4 h 5 min');
expect('1 dzień 3 h w min', 1620, 'min');

// ── BAIL-OUT: wymiar odwrotny — „100 / 4 km" to (100/4) km, nie 25 m⁻¹ ──
expect('100 / 4 km', 25, 'km');

// ── BAIL-OUT: stara ścieżka zostaje tam, gdzie była poprawna ──
expect('5 km * 2', 10, 'km');
expect('6 km / 2', 3, 'km');
expect('5 km + 300 m', 5.3, 'km');
expect('2 cm + 5 mm', 2.5, 'cm');
expect('19m + 47%', 27.93, 'm');
expect('100 km/h na m/s', 27.7777777777778, 'm/s');
expect('120 km/h', 120, 'km/h');
expect('2+2', 4, null);

// ── Czytelny czas liczy się z WYNIKU, nie z sumy literałów wejścia ──
expectText('2 h * 3', '6 h');

// ── BAIL-OUT: kwadrat czasu/masy/danych nie ma sensu użytkowego ──
// „8h * 22 dni" to „8 h dziennie przez 22 dni", a nie 5,47e10 s². Pole i objętość
// (L², L³) sens mają, więc długość jest wyjątkiem — patrz `absurd` w quantity-algebra.
expect('8h * 22 dni', undefined, 'h');        // wraca do starego silnika, nie do s²
expect('2 h * 3 h', undefined, 'h');
expect('3 kg * 2 kg', 6, 'kg');
expect('2 m * 2 m * 2 m * 2 m', 16, 'm');     // L⁴ — poza sensownym zakresem
expect('5 m2 * 2 m', 10, 'm³');               // L³ ZOSTAJE w algebrze
expect('1 m / 1 s / 1 s', 1, 'm/s²');         // ujemny wykładnik ZOSTAJE

// ── Audyt #55: jednostki kulinarne PL i EN ──
expect('2 cups to ml', 473.176473, 'ml');
expect('1 tbsp to ml', 14.78676478125, 'ml');
expect('1 tsp to ml', 4.92892159375, 'ml');
expect('8 fl oz to ml', 236.5882365, 'ml');
expect('2 szklanki na ml', 500, 'ml');
expect('3 łyżki na ml', 45, 'ml');
expect('2 łyżeczki na ml', 10, 'ml');

// ── Audyt #56: fizyka i elektryka (Pa, bar, psi, N, V, A, Ω) ──
expect('2 bar na psi', 200000 / 6894.757293168, 'psi');
expect('100 kPa na bar', 1, 'bar');
expect('1013,25 hPa na bar', 1.01325, 'bar');
expect('500 N / 2 m^2', 250, 'Pa');
expect('10 N * 5 m', 50, 'J');
expect('12 V * 2,5 A', 30, 'W');
expect('230 V * 10 A', 2.3, 'kW');
expect('2300 W / 230 V', 10, 'A');
expect('12 V / 2 A', 6, 'Ω');
expect('12 V * 2,5 A * 4 h', 120, 'Wh');
expect('5 kN na N', 5000, 'N');
expect('2500 mA na A', 2.5, 'A');

// ── Ułamek przy jednostce: „a/b jednostka” z gołymi liczbami = (a/b) jednostki ──
expect('100 km/h * 1/2 h', 50, 'km');
expect('1/2 h * 100 km/h', 50, 'km');
expect('100 km/h * (1/2) h', 50, 'km');
expect('100 km/h * (1)/(2) h', 50, 'km');     // tak zapisuje ułamek z klawiatury
expect('100 km/h * 1/2 h + 10 km', 60, 'km');
expect('2000 W * 1/2 h', 1, 'kWh');
expect('1000 W * 1/3 h', 1000 / 3, 'Wh');
expect('10 m * 1/2 m', 5, 'm²');
expect('1/2 m * 1/2 m', 2500, 'cm²');         // = 0,25 m², ta sama jednostka co przy 0,5 m * 0,5 m
expect('1/2 m * 1/2 m na m2', 0.25, 'm²');
expect('60 km / (1/2 h)', 120, 'km/h');
expect('2 1/4 kg', 2.25, 'kg');
expect('(1/2) kg + 500 g', 1, 'kg');
expect('(1/2) kg', 0.5, 'kg');                // jak 1/2 kg
expectText('(1/2) h', '30 min');
expectText('60% z 2 godzin', '1 h 12 min');
expect('(1/2) m^2 na m2', 0.5, 'm²');
expect('(1/2) h na min', 30, 'min');
expect('1/2 kg + 500 g', 1, 'kg');
expect('10/4 kg + 1 kg', 3.5, 'kg');
expect('2 kg * 1/2 m * 3 m/s^2', 3, 'J');     // o ułamku decyduje dopiero wymiar całości
expect('100 zł/h * 1/2 h', 50, 'zł');
expectText('1/2 s', '0,5 s');                 // nie „1 s”
expectText('(1/2) s', '0,5 s');
expect('1/2 s', 0.5, 's');
expect('1 / 2 s', 0.5, 's');
// …ale gdy przed „/” stoi jednostka, kreska dzieli przez wielkość
expect('100 m / 10 s', 10, 'm/s');
expect('10 m / (2 s)', 5, 'm/s');
expect('100 km * 3 / 2 h', 150, 'km/h');
expect('50 MB * 2 / 5 s', 2e7, 'B/s');
expect('10 m * 6 / 2 m', 30, null);           // ile kawałków po 2 m z sześciu desek
expect('12 V * 3 / 2 A', 18, 'Ω');            // oba odczyty mają sens: ze spacjami dzielenie…
expect('12 V * 3/2 A', 18, 'W');              // …a zbity zapis to ułamek
expect('60 / 2 h * 3 h', 90, null);

// ── Rozwinięcie bez końca nie zostaje w najmniejszej jednostce ──
expect('2000 W / 230 V', 2000 / 230, 'A');
expect('10000 W / 230 V', 10000 / 230, 'A');
expect('230 V / 7 ohm', 230 / 7, 'A');
expect('230 V / 7 Ω', 230 / 7, 'A');
expect('230 V / 7 \u2126', 230 / 7, 'A');     // osobny znak „om” z niektórych klawiatur
expect('10 m * 10 m / 3', 100 / 3, 'm²');
expect('100 km / 70 km/h', 10 / 7, 'h');
expect('100 km / 7 h', 100 / 7, 'km/h');
expect('2 kW * 3 h', 6, 'kWh');

// ── Jawna konwersja, gdy w działaniu stoi „W” (po zmianie na małe litery wygląda jak polskie „w”) ──
expect('2000 W / 230 V na A', 2000 / 230, 'A');
expect('1000 W * 5 h na kWh', 5, 'kWh');
expect('1000 W * 5 h na J', 18e6, 'J');
expect('12 V / 2 A na Ω', 6, 'Ω');
expect('230 V * 3 A w W', 690, 'W');

// ── Recenzja PR 49: nawias w mianowniku to zawsze dzielenie przez wielkość ──
expect('12 V * 3/(2 A)', 18, 'Ω');
expect('12 V * 3/+2 A', 18, 'Ω');
expect('5 m/s * 1/(2 s)', 2.5, 'm/s²');
expect('10 m/s * 1 / (2 s)', 5, 'm/s²');
expect('10 m * 3/(2 m)', 15, null);
expect('1/(2 A) * 12 V', 6, 'Ω');
expectEmpty('1/(2 s)');                       // 0,5 1/s, na pewno nie 0,5 s
expectEmpty('10/(2 m)');
expectEmpty('1/(2 s) na s');
// wymiar nie zależy od tego, czy a dzieli się przez b
for (const [l, r, unit, k] of [['12 V', 'A', 'W', 12], ['10 m', 'm', 'm²', 10], ['5 m^2', 'm', 'm³', 5]]) {
    for (const n of [3, 4]) {
        expect(l + ' * ' + n + '/2 ' + r, k * n / 2, unit);
        expect(l + '*(' + n + ')/(2)' + r, k * n / 2, unit);
    }
}
// ułamek w środku wzoru; skrócenie jednostek nie wygrywa z ułamkiem
expect('10 m/s * 3 / 2 s', 15, 'm/s²');
for (const to of ['', ' na W']) { expect('10 A * 1/2 A * 5 Ω' + to, 25, 'W'); expect('10 V * 1/2 V / 5 Ω' + to, 1, 'W'); }
for (const to of ['', ' na J']) expect('10 m/s * 1/2 m/s * 4 kg' + to, 20, 'J');
expect('12 V * 3 / 2 A na W', 18, 'W');       // cel rozstrzyga
// skrócone jednostki to nie goła liczba
expect('10 m / 2 m / 2 s * 3 m/s', 7.5, 'm/s²');
// dzielenie przez ułamek
expect('60 km / 1/2 h', 120, 'km/h');
expect('60km/(1)/(2)h', 120, 'km/h');
// zbity łańcuch dzieleń idzie od lewej
expect('10km/2/5h', 1, 'km/h');
expect('10 km/2/5 h', 1, 'km/h');
expect('60 km / 1/2/3 h', 10, 'km/h');
expect('60km/(1)/(2)/(3)h', 10, 'km/h');
expect('60km*1/(2)/(3)/(4)h', 2.5, 'km/h');
expect('60 km/2/3 / 1/2 h', 20, 'km/h');      // luźne „/” zaczyna nowy mianownik
// zagnieżdżony mianownik liczy się raz: każde cofnięcie parsera podwajałoby czas (22 poziomy = sekundy); najlepszy z 3 pomiarów
{
    const deep = '1 m / 1/('.repeat(22) + '1 m' + ')'.repeat(22);
    let best = Infinity;
    for (let k = 0; k < 3 && best >= 100; k++) { const t0 = performance.now(); api.evalCalcExpression(deep); best = Math.min(best, performance.now() - t0); }
    if (best < 100) pass++;
    else { fail++; fails.push({ expr: '22 zagnieżdżone mianowniki', want: '< 100 ms', got: Math.round(best) + ' ms' }); }
}
// jednostka po nawiasie w mianowniku, gdy wynik ma ten sam wymiar co składniki
expect('100 cm / (1/2) m * 2 cm', 4, 'cm');
expect('10 m / (1/2) cm * 1 m', 2000, 'm');
expect('1 h / (1/2) min * 1 min', 2, 'h');
expect('1000 m / (1/2) km * 1 m', 2, 'm');
// Notatnik w trybie „pierwsza jednostka wygrywa”
const first = api.evalCalcExpression('100 cm / (1/2) m', { firstUnitWins: true }) || {};
if (near(first.value, 2) && first.unit === 'cm') pass++;
else { fail++; fails.push({ expr: '100 cm / (1/2) m (firstUnitWins)', want: '2 cm', got: first.value + ' ' + first.unit }); }
expectText('59,9999999 s', '1 min');
expectText('59,5 s', '59,5 s');
expect('1/2 km / 1/4 h', 2, 'km/h');
expect('10 km / 2 / 5 h', 1, 'km/h');
expect('1 / 2 / 4 km', 0.125, 'km');

// ── Próg awansu: duża liczba przechodzi wyżej, mała zostaje ──
expect('230 V / 16 Ω', 14.375, 'A');
expect('1000 W / 128 V', 7.8125, 'A');
expect('10 m * 10 m / 32', 3.125, 'm²');
expect('2 V / 3 Ω', 2000 / 3, 'mA');
expect('36 km/h * 100,8 s', 1008, 'm');       // nie „1,008 km”
expect('5 mA', 5, 'mA');
expect('2 * 100 m / 2 m/s', 100, 's');        // nie 1,67 min
expect('85 mm / 3', 85 / 3, 'mm');            // nie 2,83 cm (e2e po-rowna-sie)

// ── Funkcja i potęga przed nawiasem: jednostka nie wchodzi do środka ──
for (const e of ['sqrt(4) m * 3 m', '50 cm + sqrt(4) m', '50 cm + sqrt (4) m', '1 km + 2^(3) m', '1 min + sin(30) h', '3^(2) m * 2 m', '6 m / sqrt(9) m']) expectEmpty(e);
expect('2*(1/2) h', 1, 'h');
expect('100 m + (1/2) km', 600, 'm');

// ── „W” jako wat w celu konwersji ──
expect('2 J na W * s', 2, 'w * s');     // etykieta celu małą literą, jak na main
expect('2 A na W / V', 2, 'w / v');

// znak „om” U+2126 także bez zamiany liter przez parser (stałe użytkownika)
const REG = global.window.MATM0_PARSER.buildUnitRegistry(global.window.MATM0_DATA.UNIT_CATEGORIES);
if (global.window.MATM0_QALG.isUnitExpr('\u2126', { unitDefs: REG.units, unitExact: REG.exact })) pass++;
else { fail++; fails.push({ expr: 'isUnitExpr(U+2126)', want: 'true', got: 'false' }); }

// ── Ułamek w nawiasie zostaje ułamkiem, także gdy iloczyn nie ma własnej nazwy (było 0,25 kg/m³) ──
expect('(1/2) kg * (1/2 m^3)', 0.25, 'm³·kg');
expect('(1/2 m^3) * (1/2) kg', 0.25, 'm³·kg');
expect('((1)/(2)) kg * (1/(2) m^(3))', 0.25, 'm³·kg');   // ten sam wpis z klawiatury
expect('(3/2 m^3) * 2 kg', 3, 'm³·kg');
expect('60 / 2 h * 3 h', 90, null);
expect('(60 / 2 h) * 3 h', 90, null);
expect('6 kg / (2 m^3)', 3, 'kg/m³');
// zbity ułamek w nawiasie nie zależy od podzielności, a spacje znaczą stawkę
for (const a of [2, 3, 4, 6]) for (const t of ['(@/2 m^3) * 2 kg', '2 kg * (@/2 m^3)', '((@)/(2) m^(3)) * 2 kg', '(@/(2) m^(3)) * 2 kg']) expect(t.replace('@', a), a, 'm³·kg');
expect('(4/2 l) * 3 kg', 0.006, 'm³·kg');
expect('(60/2 h) * 3 h', 90, null); expect('(60 / 2 h) * 3 km', 25, 'm/s'); expect('(60/2 h) * 3 km na m/s', 25, 'm/s');
expect('((1/2 m)/(1/2 m)) * (6 / 2 m^3) * 3 kg', 9, 'kg/m³');   // ułamek obok nie zmienia sensu stawki
expect('60 km/h * (4/2 h)', 120, 'km');
// ── Potęga z klawiatury „m^(3)” wiąże się z jednostką, nie z całą liczbą ──
expect('5 m^(2)', 5, 'm²');
expect('6 kg / 2 m^(3)', 3, 'kg/m³');
expect('(5 m)^(2)', 25, 'm²');
for (const t of ['5 m^(2) / 2 m', '5 m^2 / 2 m', '5 metr^(2) / 2 metry', '5 m^(3) / 2 m^(2)']) expect(t, 2.5, 'm');
expect('5 m ^ (2)', 5, 'm²'); expect('5 metr^(2)', 5, 'm²'); expect('5 m^(2) na cm^(2)', 50000, 'cm^2'); expect('2^3 * 5 m', 40, 'm');
expect('1000 N/m^2 na kN/m^2', 1, 'kN/m^2'); expect('1 W/m^2 na mW/m^2', 1000, 'mW/m^2');

// ── Niezależny tor: math.js czyta „a/b jednostka” tak samo ──
const math = require('mathjs');
// ── Wielkość litery w przedrostku: 5 mW ≠ 5 MW (było 10⁹ razy za dużo). Wartości z math.js. ──
for (const [sym, base] of [['mW', 'W'], ['MW', 'W'], ['mJ', 'J'], ['MJ', 'J'], ['mPa', 'Pa'], ['MPa', 'Pa'], ['mN', 'N'], ['MN', 'N'], ['mV', 'V'], ['MV', 'V'], ['mA', 'A'], ['MA', 'A'], ['kN', 'N'], ['Mg', 'kg']]) {
    for (const tpl of ['5 @', '5@', '(5 @)', '(10/2) @']) expect(tpl.replace('@', sym) + ' na ' + base, math.evaluate('number(5 ' + sym + ', ' + base + ')'), base);
    expect('3 ' + base + ' na ' + sym, math.evaluate('number(3 ' + base + ', ' + sym + ')'));
    for (const na of ['NA', 'Na', 'W', 'DO']) expect('3 ' + base + ' ' + na + ' ' + sym, math.evaluate('number(3 ' + base + ', ' + sym + ')'));
    for (const [tpl, n] of [['5 tys. @', 5000], ['2 mln. @', 2e6], ['5% @', 0.05], ['10 @ + 5 tys. @', 5010], ['100 @ + 5% @', 100.05]]) expect(tpl.replace(/@/g, sym) + ' na ' + base, math.evaluate('number(' + n + ' ' + sym + ', ' + base + ')'));
    api.state.calc.ans = 5;
    for (const tpl of ['ans @', 'wynik @', '(ans) @', 'ANS @', 'WYNIK @', 'Ans @']) expect(tpl.replace('@', sym) + ' na ' + base, math.evaluate('number(5 ' + sym + ', ' + base + ')'));
    api.state.calc.ans = null;
}
expectText('masa molowa Mg', '24,305 g/mol'); expect('5 tys. kN', 5000, 'kN'); expect('5 kn', 9.26, 'km/h');
expect('5 mΩ na Ω', 0.005, 'Ω'); expect('5 m\u2126 na Ω', 0.005, 'Ω'); expect('5 MΩ na Ω', 5e6, 'Ω'); expect('5 mOhm na ohm', 0.005);
expect('5 mWh na J', 18, 'J'); expect('5 MWh na J', 1.8e10, 'J');
expect('5 mW', 5, 'mW'); expect('5 MW', 5, 'MW'); expect('2 mW * 3', 6, 'mW'); expect('3 W + 5 mW', 3.005, 'W');
expect('5 mW / 5 V', 1, 'mA'); expect('0,5 W', 0.5, 'W');
// zapis potoczny małymi literami bez zmian
expect('5 mw', 5, 'MW'); expect('5 mwh na kwh', 5000, 'kWh'); expect('5 mj na j', 5e6, 'J'); expect('5 mpa na bar', 50); expect('5 mohm', 5, 'MΩ');
expect('5 ma na a', 0.005, 'A'); expect('2000 w / 230 v na a', 2000 / 230, 'A');
for (const [a, b] of [[1, 2], [1, 3], [3, 4], [7, 5], [6, 3]]) {
    for (const [left, unit, target, js] of [['90 km/h', 'h', 'km', 'km'], ['12 m/s', 'min', 'm', 'm'], ['1500 W', 'h', 'kWh', 'kWh'], ['20 N', 'm', 'J', 'J'], ['8 m^2', 'm', 'm3', 'm^3']]) {
        const jsUnit = unit === 'min' ? 'minute' : unit;
        const want = math.evaluate('number((' + left + ') * (' + a + '/' + b + ' ' + jsUnit + '), ' + js + ')');
        expect(left + ' * ' + a + '/' + b + ' ' + unit + ' na ' + target, want);
        expect(a + '/' + b + ' ' + unit + ' * ' + left + ' na ' + target, want);
    }
    expect('60 km / ' + a + '/' + b + ' h na km/h', math.evaluate('number(60 km / (' + a + '/' + b + ' h), km/h)'));
    expect('12 V / ' + a + '/' + b + ' A na ohm', math.evaluate('number(12 V / (' + a + '/' + b + ' A), ohm)'));
}

console.log('');
if (fail) {
    console.error('=== QUANTITY-ALGEBRA: ' + pass + '/' + (pass + fail) + ' PASS ===');
    for (const f of fails) console.error('  ✗ ' + f.expr + ' | chcę: ' + f.want + ' | mam: ' + f.got);
    process.exit(1);
}
console.log('  ✓ quantity-algebra: ' + pass + '/' + pass + ' PASS');
process.exit(0);
