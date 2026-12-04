// ============================================================
//  Kolory + WCAG (js/color-calc.js) oraz online na żądanie (js/online-live.js + api/quote.js).
//  100% deterministyczne, zero zapytań sieciowych w testach.
//  Uruchom:  node test/color-online.js
// ============================================================
'use strict';
const assert = require('assert');
const { api } = require('./_bootstrap');
const quoteApi = require('../api/quote.js');

const C = global.window.MATM0_COLOR;
const O = global.window.MATM0_ONLINE;

assert(C && typeof C.evalColorExpression === 'function', 'MATM0_COLOR załadowane');
assert(O && typeof O.resolveSync === 'function', 'MATM0_ONLINE załadowane');

let pass = 0;
function ok(cond, msg) {
    assert(cond, msg);
    pass++;
}

// ── 1. Kolory: konwersje, round-trip, WCAG, modyfikacje, brak kolizji ──
ok(api.evalCalcExpression('tomato as hex').text === '#FF6347', 'tomato → hex');
ok(api.evalCalcExpression('#FF6347').text === '#FF6347', 'readback hex');
ok(api.evalCalcExpression('#FF6347').explain.color.type === 'swatch', 'swatch w explain');
ok(api.evalCalcExpression('rgb(18 249 153)').text === '#12F999', 'CSS Color 4 rgb ze spacjami');
ok(api.evalCalcExpression('rgba(255, 99, 71, 0.5) as hex').text === '#FF634780', 'rgba → hex8');
ok(api.evalCalcExpression('#12F999 as oklch').text === 'oklch(0.865 0.205 156.6)', 'hex → oklch');
ok(api.evalCalcExpression('#12F999 na hsl').text === 'hsl(155, 95%, 52%)', 'hex → hsl');
ok(api.evalCalcExpression('#12F999 na cmyk').text === 'cmyk(93%, 0%, 39%, 2%)', 'hex → cmyk');
ok(api.evalCalcExpression('#12F999 na hwb').text === 'hwb(155 7% 2%)', 'hex → hwb');

const wcagBlackWhite = api.evalCalcExpression('kontrast #000 #fff');
ok(wcagBlackWhite.text === '21,00:1 (AAA)', 'kontrast czarny/biały AAA');
ok(wcagBlackWhite.explain.color.type === 'contrast', 'podgląd kontrastu w explain');
ok(api.evalCalcExpression('contrast #fff on #12F999').text === '1,40:1 (Fail)', 'kontrast Fail');
ok(api.evalCalcExpression('kontrast biały #2563eb').text === '5,17:1 (AA)', 'kontrast AA');
ok(api.evalCalcExpression('kontrast #767676 #fff').text === '4,54:1 (AA)', 'granica WCAG AA');
ok(api.evalCalcExpression('kontrast #949494 #fff').text === '3,03:1 (AA duży tekst)', 'WCAG AA duży tekst');

ok(api.evalCalcExpression('mix red blue').text === '#800080', 'mix bez łącznika');
ok(api.evalCalcExpression('mix 30% red and blue').text === '#4D00B3', 'mix procentowy');
ok(api.evalCalcExpression('zmieszaj #fff #000').text === '#808080', 'zmieszaj PL');
ok(api.evalCalcExpression('lighten #12F999 by 10%').text === '#44FAAE', 'lighten');
ok(api.evalCalcExpression('przyciemnij #12F999 o 20%').text === '#04A160', 'przyciemnij PL');
ok(api.evalCalcExpression('invert #12F999').text === '#ED0666', 'invert');
ok(api.evalCalcExpression('odwróć #000').text === '#FFFFFF', 'odwróć PL');
ok(api.evalCalcExpression('complementary rebeccapurple').text === '#669933', 'complementary');
ok(api.evalCalcExpression('tomato at 50%').text === 'rgba(255, 99, 71, 0.5)', 'at 50%');
ok(api.evalCalcExpression('hue of #12F999').value === 155.1, 'hue of');
ok(api.evalCalcExpression('luminance of #12F999 do 2 miejsc').value === 0.7, 'luminance + zaokrąglenie');

// Ochrona przed kolizjami z matematyką / walutami
ok(api.evalCalcExpression('tan(45 deg)').value === 1, 'tan(45 deg) nie jest kolorem');
ok(api.evalCalcExpression('tan').value === null && api.evalCalcExpression('tan').text === null, 'samo tan nie jest kolorem');

// ── 2. Online na żądanie: rozpoznawanie, cache, tryb offline, ustawienie ──
O.clearCache();
ok(api.evalCalcExpression('pogoda w Paryżu').pendingOnline === true, 'pogoda → pendingOnline');
ok(api.evalCalcExpression('czas dojazdu z Gdańska do Krakowa autem').pendingOnline === true, 'trasa → pendingOnline');
ok(api.evalCalcExpression('odległość z Warszawy do Berlina').pendingOnline === true, 'odległość → pendingOnline');
ok(api.evalCalcExpression('czas w Chamonix').pendingOnline === true, 'nieznane miasto → pendingOnline (geo)');
ok(api.evalCalcExpression('$AAPL').pendingOnline === true, '$AAPL → pendingOnline');
ok(api.evalCalcExpression('25 * $AAPL w PLN').pendingOnline === true, '25 * $AAPL w PLN → pendingOnline');
ok(api.evalCalcExpression('akcje CDR.WA').pendingOnline === true, 'akcje CDR.WA → pendingOnline');
ok(api.evalCalcExpression('1 BTC na PLN').pendingOnline === true, '1 BTC na PLN → pendingOnline');

// Istniejące miasta w TZ_CITY zostają 100% offline!
ok(!api.evalCalcExpression('czas w Tokio').pendingOnline, 'czas w Tokio dalej 100% offline');

// Tryb offline: czytelny komunikat dla komend online, reszta kalkulatora działa normalnie
global.navigator.onLine = false;
ok(/brak połączenia/i.test(api.evalCalcExpression('pogoda w Paryżu').text), 'offline pogoda komunikat');
ok(/brak połączenia/i.test(api.evalCalcExpression('$AAPL').text), 'offline giełda komunikat');
ok(/brak połączenia/i.test(api.evalCalcExpression('czas dojazdu z Gdańska do Krakowa autem').text), 'offline trasa komunikat');
ok(api.evalCalcExpression('2 kW * 3 h 30 min').value === 7, 'offline fizyka działa');
ok(api.evalCalcExpression('tomato as hex').text === '#FF6347', 'offline kolory działają');
global.navigator.onLine = true;

// Wyłączone w ustawieniach
api.state.settings.onlineQueries = false;
ok(/ustawieniach/i.test(api.evalCalcExpression('pogoda w Paryżu').text), 'wyłączone w ustawieniach');
api.state.settings.onlineQueries = true;

// Cache hit (zero zapytań sieciowych)
O._setCacheForTests('weather:paris', 'weather', {
    place: 'Paryż, FR', tempC: 18.4, feelsC: 17.2, humidity: 62, windKmh: 12, code: 1,
    tomorrow: { minC: 11, maxC: 20, code: 2 }, hourly: { 4: { tempC: 16.5, code: 3 } },
});
O._setCacheForTests('route:driving:gdansk>krakow', 'route', {
    fromName: 'Gdańsk', toName: 'Kraków', straightKm: 486.2, roadKm: 583.4, durationMin: 342,
});
O._setCacheForTests('geo:chamonix', 'geo', {
    name: 'Chamonix, FR', shortName: 'Chamonix', lat: 45.92, lon: 6.87, tz: 'Europe/Paris',
});
O._setCacheForTests('quote:stock:AAPL', 'quote', {
    symbol: 'AAPL', name: 'Apple Inc.', price: 230.5, currency: 'USD', changePct: 1.45, source: 'Yahoo Finance',
});
O._setCacheForTests('quote:crypto:BTC', 'quote', {
    symbol: 'BTC', name: 'Bitcoin', price: 95000, currency: 'USD', changePct: null, source: 'Coinbase',
});
api.state.fx.rates = { PLN: 1, USD: 4.0, EUR: 4.3 };

ok(api.evalCalcExpression('pogoda w Paryżu').text === '18,4 °C · Przeważnie bezchmurnie', 'cache pogoda');
ok(api.evalCalcExpression('temperatura w Paryżu na F').text === '65,1 °F', 'cache temp w F');
ok(api.evalCalcExpression('pogoda jutro w Paryżu').text === '11…20 °C · Częściowe zachmurzenie', 'cache pogoda jutro');
ok(api.evalCalcExpression('czas dojazdu z Gdańska do Krakowa autem').text === '5 h 42 min (583 km)', 'cache trasa');
ok(api.evalCalcExpression('odległość z Gdańska do Krakowa').text === '583 km', 'cache odległość');
ok(/^\d{2}:\d{2} \(Chamonix/.test(api.evalCalcExpression('czas w Chamonix').text), 'cache czas w Chamonix');
ok(api.evalCalcExpression('$AAPL').text === '230,50 $ (+1,45%)', 'cache $AAPL');
ok(api.evalCalcExpression('25 * $AAPL w PLN').value === 23050, 'cache 25 * $AAPL w PLN');
ok(api.evalCalcExpression('0.5 BTC na PLN').value === 190000, 'cache 0.5 BTC na PLN');

// ── 3. Walidacja bezpieczeństwa api/quote.js (odrzuca złe tickery bez fetcha) ──
(async () => {
    let badRejected = false;
    try { await quoteApi.fetchYahooQuote('../../../etc/passwd'); } catch (e) { badRejected = e.status === 400; }
    ok(badRejected, 'api/quote odrzuca path traversal (400)');

    let emptyRejected = false;
    try { await quoteApi.fetchYahooQuote(''); } catch (e) { emptyRejected = e.status === 400; }
    ok(emptyRejected, 'api/quote odrzuca pusty ticker (400)');

    console.log('  ✓ color-online: ' + pass + '/' + pass + ' PASS');
    process.exit(0);
})();
