// ============================================================
//  SILNIK CZYTA WŁASNY WYNIK — niezmiennik round-tripu.
//
//  Po „=" wynik wraca do pola wyrażenia, a z historii można go kliknąć,
//  żeby liczyć dalej. Jeśli silnik nie umie odczytać tego, co sam wypisał,
//  użytkownik dostaje w polu martwy tekst i wynik „—".
//
//  Realne przypadki, które to łapie (wszystkie były zepsute):
//    „30.1"         → „30.1.2026 (piątek)" → ∅   (opisowy nawias z dniem)
//    „jutro"        → „22.9.2026 (wtorek)"  → ∅
//    „17:00 + 3h"   → „20:00"               → ∅   (gołe HH:MM nie liczyło się)
//    „czas w Tokio" → „07:05 (Tokio)"       → ∅   (opisowy nawias z miastem)
//    „5 km * 5 km"  → „25 km²"              → ∅   (indeks górny ≠ nazwa jednostki)
//
//  Uruchom:  node test/readback.js   (albo npm run test:readback)
//  Kod 0 = OK, 1 = niepowodzenia.
// ============================================================
'use strict';
const { api } = require('./_bootstrap');

api.state.fx.rates = { PLN: 1, EUR: 4.30, USD: 3.95, GBP: 5.00 };
api.state.fx.ts = Date.now();

let pass = 0, fail = 0;
const fails = [];

// Wyrażenia reprezentujące KAŻDY rodzaj wyniku, jaki apka potrafi wypisać.
const EXPRS = [
    // liczby i jednostki
    '2+2', '1/3', '100/7', '2^64', '99999999999999999+1',
    '5 km + 300 m', '1500 mm', '2 kg + 300 g', '145 min', '1000h',
    // wymiary złożone (algebra)
    '5 km * 5 km', '10 m / 2 s', '60 km/h * 2 h', '6 kg / 2 m^3', '10 m * 10 m * 10 m',
    // pieniądze i procenty
    '100 usd', '12 zł * 3', '20% z 150', '1000 zł + vat', '100 zł - 23% vat',
    // daty i zegar
    '30.1', 'jutro', 'dziś', '17:00 + 3h', '5pm', 'za 4 godziny',
    'czas w Tokio', '5pm ldn in sf', 'ile dni do 25.12', '25 Dec', 'teraz',
    // czas czytelny i roboczy
    '3 h 20 min + 45 min', '1 h - 90 min', '90 s', '55h in workdays',
    // konwersje
    '1 TB w GB', '2 hours in minutes', '100 km/h na m/s', '2 in na px przy 96 ppi',
    // systemy liczbowe i ułamki (audyt #2)
    '255 na hex', '255 na bin', '255 na oct', '0,75 na ułamek',
];

EXPRS.forEach(function (expr) {
    const r = api.evalCalcExpression(expr);
    if (!r || (r.value === null && r.text == null && !r.big)) {
        fail++; fails.push({ expr, why: 'wyrażenie wyjściowe nic nie zwraca' });
        return;
    }
    // DOKLADNIE to, co po znaku rownosci laduje w polu wyrazenia
    const shown = api.calcEqualsExprText(r);
    if (!shown) { fail++; fails.push({ expr, why: 'brak tekstu wracajacego do pola' }); return; }

    // …a teraz to samo, co widzi użytkownik w polu, wraca do silnika
    let back;
    try { back = api.evalCalcExpression(shown); } catch (e) { back = null; }
    const ok = back && (back.value !== null || back.text != null || back.big);
    if (ok) pass++;
    else { fail++; fails.push({ expr, why: 'nie odczytuje własnego wyniku', shown: shown }); }
});

// Odrębnie: wynik zegarowy i datowy MUSZĄ dać się odczytać nawet z opisem w nawiasie,
// a nawias MATEMATYCZNY nie może zostać zjedzony przy okazji.
const EXTRA = [
    ['20:00', true], ['07:05 (Tokio)', true], ['07:05 (Tokio, jutro)', true], ['16:00 (Londyn, wczoraj)', true], ['09:00 (SF)', true],
    ['30.1.2026 (piątek)', true], ['25 km²', true], ['3 kg/m³', true], ['5²', true],
    ['21.9.2026 14:30', true],    // data Z GODZINA - tak wyglada wynik 'teraz'
    ['32.9.2026 10:00', false],   // bledna data nadal odpada
    ['21.9.2026 25:00', false],   // bledna godzina nadal odpada
    ['192 px', true],
    ['5 px na cm', false],        // px zalezy od PPI - konwersja na cm NIE moze przejsc
    ['(2+3)*4', true],            // nawias matematyczny — nietknięty
    ['2 * (3 + 4)', true],
    // dopisek doby z _dayShift — „za 4 godziny" o 20:17 daje „00:17 (jutro)"
    ['00:17 (jutro)', true],
    ['05:00 (wczoraj)', true],
    ['07:00 (+2 dni)', true],
    ['12:00 (-3 dni)', true],
    // wyniki granic (MATM0_LIMITS) — po „=” liczymy dalej
    ['1/e⁶', true], ['e⁴', true], ['√e', true], ['√3/3', true], ['−√3/3', true], ['1/e', true],
    ['+∞', false], ['granica nie istnieje', false],   // tekst — nie liczy, ale nie wywraca
];
[['1/e⁶', Math.exp(-6)], ['e⁴', Math.exp(4)], ['√e', Math.sqrt(Math.E)], ['2e³', 2 * Math.exp(3)],
 ['∛2', Math.cbrt(2)], ['∜3', Math.pow(3, 0.25)], ['2∛(x)'.replace('(x)', '5'), 2 * Math.cbrt(5)], ['log₂(3)', Math.log2(3)], ['∛2/2', Math.cbrt(2) / 2]].forEach(function (pair) {
    const r = api.evalCalcExpression(pair[0]);
    const okv = r && typeof r.value === 'number' && Math.abs(r.value - pair[1]) <= 1e-9 * (1 + Math.abs(pair[1]));
    if (okv) pass++;
    else { fail++; fails.push({ expr: pair[0], why: 'zła wartość', shown: r && r.value }); }
});
EXTRA.forEach(function (pair) {
    const r = api.evalCalcExpression(pair[0]);
    const got = !!(r && (r.value !== null || r.text != null || r.big));
    if (got === pair[1]) pass++;
    else { fail++; fails.push({ expr: pair[0], why: got ? 'miało NIE liczyć' : 'miało się policzyć' }); }
});

// Jawną jednostkę konwersji zachowujemy w pierwszym odczycie wyniku po „=”.
// Bez tego `2 kg na lb` wracało jako „4,409245 pounds”, po czym auto-dobór
// przeliczał je ponownie do mg; `1 mila na km` kończyła jako cm.
// K10: ten sam kontrakt w każdym trybie ⚙️ „Jednostki w wyniku” (lb / funta / funtów).
const _readbackModes = ['typed', 'short', 'long'];
const _readbackData = (typeof window !== 'undefined' && window.MATM0_DATA) || global.MATM0_DATA;
[
    '2 kg na lb',
    '1 mila na km',
    '10 kg na funty',
    '3 m na stopy',
    '2 h na minuty',
].forEach(function (expr) { _readbackModes.forEach(function (mode) {
    _readbackData.setUnitNameMode(mode);
    const first = api.evalCalcExpression(expr);
    const shown = api.calcEqualsExprText(first);
    const back = shown ? api.evalCalcExpression(shown, { readbackUnit: first.unit }) : null;
    // Tekst po „=” ma maks. 6 miejsc po przecinku, więc porównujemy do
    // precyzji, którą użytkownik faktycznie widzi i ponownie odczytuje.
    const ok = back && back.unit === first.unit && Math.abs(back.value - first.value) <= 0.0000005;
    if (ok) pass++;
    else fail++, fails.push({ expr: expr + ' [' + mode + ']', why: 'po = gubi jednostkę jawnej konwersji', shown, first: { value: first.value, unit: first.unit }, back: back && { value: back.value, unit: back.unit } });
}); });
_readbackData.setUnitNameMode('typed');

// Audyt #2: jawny format systemów liczbowych, ułamków i różnicy dat zachowany w polu po „=”
[
    ['255 na hex', '0xFF'],
    ['255 na bin', '0b11111111'],
    ['255 na oct', '0o377'],
    ['0,75 na ułamek', '3/4'],
    ['ile dni od 1.01.2026 do 16.01.2026', '15 dni'],
].forEach(function (pair) {
    const r = api.evalCalcExpression(pair[0]);
    const shown = api.calcEqualsExprText(r);
    if (shown === pair[1]) pass++;
    else { fail++; fails.push({ expr: pair[0], why: 'po = gubi format docelowy (oczekiwano ' + pair[1] + ')', shown }); }
});

// Audyt #34 i #49: round-trip temperatury (°C, °F) i timespan (145 min) po „=”
[
    ['350 F to C', 176.666667, '°C'],
    ['-10 C to F', 14, '°F'],
].forEach(function (t) {
    const first = api.evalCalcExpression(t[0]);
    const shown = api.calcEqualsExprText(first);
    const back = shown ? api.evalCalcExpression(shown, { readbackUnit: first && first.unit }) : null;
    const okT = back && back.unit === t[2] && Math.abs(back.value - t[1]) <= 0.00001;
    if (okT) pass++;
    else fail++, fails.push({ expr: t[0], why: 'po = wynik temperatury nie parsuje się z powrotem', shown, back });
});
{
    const first = api.evalCalcExpression('145 mins to timespan');
    const shown = api.calcEqualsExprText(first);
    const back = shown ? api.evalCalcExpression(shown) : null;
    const okSpan = !!(shown && /min/.test(shown) && back && back.text === '2 h 25 min');
    if (okSpan) pass++;
    else fail++, fails.push({ expr: '145 mins to timespan', why: 'po = gubi jednostkę min', shown, back });
}

console.log('');
if (fail) {
    console.error('=== READBACK: ' + pass + '/' + (pass + fail) + ' PASS ===');
    for (const f of fails) {
        console.error('  ✗ ' + f.expr + ' — ' + f.why + (f.shown ? ' (w polu: "' + f.shown + '")' : ''));
    }
    process.exit(1);
}
console.log('  ✓ readback (silnik czyta własny wynik): ' + pass + '/' + pass + ' PASS');
process.exit(0);
