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
ok(api.evalCalcExpression('przyciemnij o 20% #12F999').text === '#04A160', 'przyciemnij o % przed kolorem');
ok(api.evalCalcExpression('lighten by 10% #12F999').text === '#44FAAE', 'lighten by % przed kolorem');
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

    // ── 4. Parser slotowy: naprzemienność szyku, 7 dni, modyfikatory, ochrona i abortPending ──
    O._setCacheForTests('weather:wroclaw', 'weather', {
        place: 'Wrocław, PL', tempC: 15.0, feelsC: 13.5, humidity: 58, windKmh: 14, code: 2,
        tomorrow: { date: '2026-12-14', minC: 8, maxC: 16, feelsMinC: 6, feelsMaxC: 14, code: 1 },
        daily: [
            { date: '2026-12-13', minC: 9, maxC: 15, feelsMinC: 7, feelsMaxC: 13, code: 2 },
            { date: '2026-12-14', minC: 8, maxC: 16, feelsMinC: 6, feelsMaxC: 14, code: 1 },
            { date: '2026-12-15', minC: 5, maxC: 12, feelsMinC: 3, feelsMaxC: 10, code: 61 },
            { date: '2026-12-16', minC: 4, maxC: 11, feelsMinC: 2, feelsMaxC: 9, code: 3 },
            { date: '2026-12-17', minC: 3, maxC: 10, feelsMinC: 1, feelsMaxC: 8, code: 0 },
            { date: '2026-12-18', minC: 6, maxC: 13, feelsMinC: 4, feelsMaxC: 11, code: 2 },
            { date: '2026-12-19', minC: 7, maxC: 14, feelsMinC: 5, feelsMaxC: 12, code: 1 },
        ],
        hourly: {
            4: { tempC: 14.2, feelsC: 12.6, code: 3 },
        },
    });

    // 4a. Naprzemienność pogody — jutro (PL i EN)
    const wTomorrowVariants = [
        ['pogoda wrocław jutro', 'Wrocław', 'weather:wroclaw'],
        ['pogoda jutro wrocław', 'Wrocław', 'weather:wroclaw'],
        ['jutro pogoda wrocław', 'Wrocław', 'weather:wroclaw'],
        ['pogoda na jutro we Wrocławiu', 'Wrocław', 'weather:wroclaw'],
        ['wrocław pogoda jutro', 'Wrocław', 'weather:wroclaw'],
        ['weather Paris tomorrow', 'Paris', 'weather:paris'],
        ['tomorrow weather Paris', 'Paris', 'weather:paris'],
    ];
    for (const [expr, expCity, expKey] of wTomorrowVariants) {
        const q = O.parseOnlineQuery(expr);
        ok(q && q.kind === 'weather' && q.mode === 'tomorrow' && q.city === expCity && q.key === expKey,
            'pogoda jutro szyk: ' + expr);
    }

    // 4b. Pojutrze, za N dni, za N h (dowolny szyk)
    for (const expr of ['pogoda wrocław pojutrze', 'pojutrze pogoda we Wrocławiu']) {
        const q = O.parseOnlineQuery(expr);
        ok(q && q.kind === 'weather' && q.mode === 'day' && q.dayOffset === 2 && q.city === 'Wrocław',
            'pojutrze szyk: ' + expr);
        const res = api.evalCalcExpression(expr);
        ok(res && res.text && res.text.includes('5…12 °C') && /pojutrze/i.test(res.explain.title),
            'pojutrze wynik z daily[2]: ' + expr);
    }
    const q3d = O.parseOnlineQuery('pogoda wrocław za 3 dni');
    ok(q3d && q3d.kind === 'weather' && q3d.mode === 'day' && q3d.dayOffset === 3 && q3d.city === 'Wrocław',
        'pogoda za 3 dni');
    const r3d = api.evalCalcExpression('pogoda wrocław za 3 dni');
    ok(r3d && r3d.text && r3d.text.includes('4…11 °C'), 'pogoda za 3 dni wynik z daily[3]');

    for (const expr of ['pogoda za 4 h Wrocław', 'pogoda wrocław za 4h', 'za 4h pogoda we Wrocławiu']) {
        const q = O.parseOnlineQuery(expr);
        ok(q && q.kind === 'weather' && q.mode === 'hours' && q.hours === 4 && q.city === 'Wrocław',
            'za 4 h szyk: ' + expr);
        const res = api.evalCalcExpression(expr);
        ok(res && res.text && res.text.includes('14,2 °C'), 'za 4 h wynik: ' + expr);
    }

    // 4c. Dzień tygodnia (w tym dzisiejszy dzień tygodnia → dayOffset === 0 lub mode === 'current', bez błędu)
    const qFri = O.parseOnlineQuery('pogoda wrocław w piątek');
    ok(qFri && qFri.kind === 'weather' && qFri.city === 'Wrocław' &&
        (qFri.mode === 'day' || qFri.mode === 'current') &&
        (qFri.dayOffset == null || (qFri.dayOffset >= 0 && qFri.dayOffset <= 6)),
        'dzień tygodnia: pogoda wrocław w piątek');
    ok(api.evalCalcExpression('pogoda wrocław w piątek').text.includes('°C'),
        'dzień tygodnia wynik: piątek');

    const qSun = O.parseOnlineQuery('pogoda w niedzielę Wrocław');
    ok(qSun && qSun.kind === 'weather' && qSun.city === 'Wrocław' &&
        (qSun.mode === 'day' || qSun.mode === 'current'),
        'dzień tygodnia: pogoda w niedzielę Wrocław');

    const todayNames = ['niedzielę', 'poniedziałek', 'wtorek', 'środę', 'czwartek', 'piątek', 'sobotę'];
    const todayExpr = 'pogoda wrocław w ' + todayNames[new Date().getDay()];
    const qToday = O.parseOnlineQuery(todayExpr);
    ok(qToday && qToday.kind === 'weather' && qToday.city === 'Wrocław' &&
        (qToday.dayOffset === 0 || qToday.mode === 'current'),
        'dzisiejszy dzień tygodnia → dayOffset 0 lub current: ' + todayExpr);
    const rToday = api.evalCalcExpression(todayExpr);
    ok(rToday && rToday.text && rToday.text.includes('°C') && !/NaN/.test(rToday.text),
        'dzisiejszy dzień tygodnia wynik bez błędu');

    // 4d. Łączenie modyfikatorów i wypełniacze
    const qFeelsF = O.parseOnlineQuery('odczuwalna wrocław na F');
    ok(qFeelsF && qFeelsF.kind === 'weather' && qFeelsF.feels === true && qFeelsF.unit === 'F' && qFeelsF.city === 'Wrocław',
        'odczuwalna wrocław na F');
    const rFeelsF = api.evalCalcExpression('odczuwalna wrocław na F');
    ok(rFeelsF && rFeelsF.unit === '°F' && /56,3 °F/.test(rFeelsF.text) && /odczuwalna/.test(rFeelsF.text),
        'odczuwalna wrocław na F wynik');
    const feelsRowF = rFeelsF && rFeelsF.explain && rFeelsF.explain.textRows.find(r => r[0] === 'Odczuwalna');
    ok(feelsRowF && /56,3 °F/.test(feelsRowF[1]), 'odczuwalna wrocław na F explain w °F');

    const qTomFeels = O.parseOnlineQuery('pogoda wrocław jutro odczuwalna');
    ok(qTomFeels && qTomFeels.kind === 'weather' && qTomFeels.mode === 'tomorrow' && qTomFeels.feels === true && qTomFeels.city === 'Wrocław',
        'pogoda wrocław jutro odczuwalna');
    const rTomFeels = api.evalCalcExpression('pogoda wrocław jutro odczuwalna');
    ok(rTomFeels && rTomFeels.text && rTomFeels.text.includes('6…14 °C') && /odczuwalna/.test(rTomFeels.text),
        'pogoda wrocław jutro odczuwalna wynik z feelsMinC/feelsMaxC');

    const qTomF = O.parseOnlineQuery('pogoda wrocław jutro na F');
    ok(qTomF && qTomF.kind === 'weather' && qTomF.mode === 'tomorrow' && qTomF.unit === 'F' && qTomF.city === 'Wrocław',
        'pogoda wrocław jutro na F');
    const rTomF = api.evalCalcExpression('pogoda wrocław jutro na F');
    ok(rTomF && rTomF.unit === '°F' && rTomF.text && rTomF.text.includes('°F') && !/NaN/.test(rTomF.text),
        'pogoda wrocław jutro na F wynik');

    const qTempBare = O.parseOnlineQuery('temperatura wrocław');
    ok(qTempBare && qTempBare.kind === 'weather' && qTempBare.mode === 'current' && qTempBare.unit === 'C' && qTempBare.city === 'Wrocław',
        'temperatura wrocław bez na F');
    ok(api.evalCalcExpression('temperatura wrocław').text.includes('15'),
        'temperatura wrocław wynik');

    const qCheck = O.parseOnlineQuery('sprawdź pogodę we Wrocławiu');
    ok(qCheck && qCheck.kind === 'weather' && qCheck.mode === 'current' && qCheck.city === 'Wrocław',
        'sprawdź pogodę we Wrocławiu');

    // Rozszerzone odmiany miast PL_CITY_NOM
    ok(O.parseOnlineQuery('pogoda w Kielcach').city === 'Kielce', 'PL_CITY_NOM: Kielcach → Kielce');
    ok(O.parseOnlineQuery('pogoda w Zielonej Górze').city === 'Zielona Góra', 'PL_CITY_NOM: Zielonej Górze');
    ok(O.parseOnlineQuery('pogoda w Budapeszcie').city === 'Budapest', 'PL_CITY_NOM: Budapeszcie → Budapest');

    // 4e. Stary cache (bez daily i bez feelsC w tomorrow/hourly/root) — bez błędu, bezpieczny fallback bez etykiety (odczuwalna)
    const rOldTomFeels = api.evalCalcExpression('pogoda w Paryżu jutro odczuwalna');
    ok(rOldTomFeels && rOldTomFeels.text && rOldTomFeels.text.includes('11…20 °C') && !/NaN|odczuwalna/.test(rOldTomFeels.text),
        'stary cache: pogoda w Paryżu jutro odczuwalna bez fałszywego dopisku (odczuwalna)');
    const rOldHrFeels = api.evalCalcExpression('pogoda za 4 h w Paryżu odczuwalna');
    ok(rOldHrFeels && rOldHrFeels.text && rOldHrFeels.text.includes('16,5 °C') && !/NaN|odczuwalna/.test(rOldHrFeels.text),
        'stary cache: pogoda za 4 h w Paryżu odczuwalna bez fałszywego dopisku (odczuwalna)');
    const rOldDay = api.evalCalcExpression('pogoda w Paryżu pojutrze');
    ok(rOldDay && rOldDay.text && rOldDay.text.includes('18,4 °C') && rOldDay.explain.title === 'Pogoda · Paryż, FR',
        'stary cache bez daily: pojutrze (dayOffset >= 2) przechodzi na current zamiast danych z jutra');
    const rOld3d = api.evalCalcExpression('pogoda w Paryżu za 3 dni');
    ok(rOld3d && rOld3d.text && rOld3d.text.includes('18,4 °C') && rOld3d.explain.title === 'Pogoda · Paryż, FR',
        'stary cache bez daily: za 3 dni przechodzi na current z uczciwym tytułem');
    const rOldToday = api.evalCalcExpression('pogoda w Paryżu w ' + todayNames[new Date().getDay()]);
    ok(rOldToday && rOldToday.text && rOldToday.text.includes('°C') && !/NaN/.test(rOldToday.text),
        'stary cache bez daily: dzisiejszy dzień tygodnia fallback bez błędu');
    O._setCacheForTests('weather:oldtown', 'weather', {
        place: 'Oldtown, PL', tempC: 10.0, humidity: 50, windKmh: 5, code: 0,
    });
    const rNoFeels = api.evalCalcExpression('odczuwalna Oldtown');
    ok(rNoFeels && rNoFeels.text && rNoFeels.text.includes('10') && !/NaN/.test(rNoFeels.text),
        'stary cache bez feelsC: fallback na tempC');

    // 4f. Trasa / odległość — naprzemienność środka transportu i między A a B
    const rAutoFront = O.parseOnlineQuery('autem dojazd z Gdańska do Krakowa');
    ok(rAutoFront && rAutoFront.kind === 'route' && rAutoFront.sub === 'time' &&
        rAutoFront.mode === 'driving' && rAutoFront.from === 'Gdańsk' && rAutoFront.to === 'Kraków' &&
        rAutoFront.key === 'route:driving:gdansk>krakow',
        'trasa: autem dojazd z Gdańska do Krakowa');
    const rBikeOnly = O.parseOnlineQuery('rowerem z Gdańska do Krakowa');
    ok(rBikeOnly && rBikeOnly.kind === 'route' && rBikeOnly.sub === 'time' &&
        rBikeOnly.mode === 'cycling' && rBikeOnly.from === 'Gdańsk' && rBikeOnly.to === 'Kraków',
        'trasa: rowerem z Gdańska do Krakowa');
    const rAutoMid = O.parseOnlineQuery('dojazd autem z Gdańska do Krakowa');
    ok(rAutoMid && rAutoMid.kind === 'route' && rAutoMid.sub === 'time' &&
        rAutoMid.mode === 'driving' && rAutoMid.from === 'Gdańsk' && rAutoMid.to === 'Kraków',
        'trasa: dojazd autem z Gdańska do Krakowa');
    const rIleKm = O.parseOnlineQuery('ile km z Warszawy do Berlina');
    ok(rIleKm && rIleKm.kind === 'route' && rIleKm.sub === 'distance' &&
        rIleKm.from === 'Warszawa' && rIleKm.to === 'Berlin',
        'odległość: ile km z Warszawy do Berlina');
    const rMiedzy = O.parseOnlineQuery('odległość między Warszawą a Berlinem');
    ok(rMiedzy && rMiedzy.kind === 'route' && rMiedzy.sub === 'distance' &&
        rMiedzy.from === 'Warszawa' && rMiedzy.to === 'Berlin',
        'odległość: między Warszawą a Berlinem');
    const rDash = O.parseOnlineQuery('dystans Gdańsk - Kraków');
    ok(rDash && rDash.kind === 'route' && rDash.sub === 'distance' &&
        rDash.from === 'Gdańsk' && rDash.to === 'Kraków',
        'odległość: dystans Gdańsk - Kraków');
    const rHyphenCity = O.parseOnlineQuery('odległość z Bielska-Białej do Krakowa');
    ok(rHyphenCity && rHyphenCity.kind === 'route' && rHyphenCity.from === 'Bielsko-Biała' && rHyphenCity.to === 'Kraków',
        'odległość: miasto z myślnikiem Bielsko-Biała');
    ok(O.parseOnlineQuery('ile km jest to Warszawa') === null, 'ochrona: polskie „to” nie dzieli trasy');
    O._setCacheForTests('route:cycling:gdansk>krakow', 'route', {
        fromName: 'Gdańsk', toName: 'Kraków', straightKm: 486.2, roadKm: 612.0, durationMin: 1860,
    });
    const rBikeDist = api.evalCalcExpression('odległość rowerem z Gdańska do Krakowa');
    ok(rBikeDist && rBikeDist.explain && rBikeDist.explain.textRows[0][0] === 'Drogą (rowerem)',
        'odległość rowerem: explain pokazuje Drogą (rowerem)');

    // 4g. Giełda / krypto + ścisła ochrona przed fałszywym trafieniem w sieć
    const quoteCases = [
        ['akcje AAPL w zł', 'stock', 'AAPL', 1, 'PLN'],
        ['25 akcji AAPL w zł', 'stock', 'AAPL', 25, 'PLN'],
        ['cena akcji Apple', 'stock', 'AAPL', 1, null],
        ['ile kosztuje $AAPL', 'stock', 'AAPL', 1, null],
        ['przelicz 1 BTC na PLN', 'crypto', 'BTC', 1, 'PLN'],
        ['cena BTC', 'crypto', 'BTC', 1, null],
        ['kurs bitcoin', 'crypto', 'BTC', 1, null],
        ['w zł 1 BTC', 'crypto', 'BTC', 1, 'PLN'],
        ['ile kosztuje bitcoin', 'crypto', 'BTC', 1, null],
    ];
    for (const [expr, expAsset, expSym, expQty, expCur] of quoteCases) {
        const q = O.parseOnlineQuery(expr);
        ok(q && q.kind === 'quote' && q.asset === expAsset && q.symbol === expSym &&
            q.qty === expQty && q.targetCurrency === expCur,
            'quote: ' + expr);
    }
    ok(api.evalCalcExpression('25 akcji AAPL w zł').value === 23050, 'cache: 25 akcji AAPL w zł');
    ok(api.evalCalcExpression('w zł 1 BTC').value === 380000, 'cache: w zł 1 BTC');

    for (const bad of [
        'cena paliwa', 'kurs euro', 'wrocław', 'jutro', 'apple', 'bitcoin',
        'pogoda', 'pogoda jutro', 'sprawdź pogodę', 'pokaż pogodę', 'jaka jest pogoda',
        'wrocław,pogoda',
    ]) {
        ok(O.parseOnlineQuery(bad) === null, 'ochrona przed fałszywym trafieniem: ' + bad);
    }

    // 4h. placeTime + ochrona przed kolizją z „czas dojazdu”, wypełniaczami i frazami pogodowymi z „teraz”/„now”
    for (const expr of [
        'czas w Chamonix', 'jaka godzina w Chamonix', 'jaka jest godzina w Chamonix',
        'what is the time in Chamonix', 'Chamonix czas', 'Chamonix teraz',
    ]) {
        const q = O.parseOnlineQuery(expr);
        ok(q && q.kind === 'placeTime' && q.city === 'Chamonix' && q.key === 'geo:chamonix',
            'placeTime: ' + expr);
    }
    for (const bad of [
        'czas dojazdu', 'czas doj', 'czas podróży', 'czas pracy', 'czas za 2 h',
        'dojazd czas', 'pracy teraz',
        'sprawdź czas', 'pokaż czas', 'what is the time',
        'sprawdź pogodę teraz', 'odczuwalna teraz', 'forecast now', 'temperature now',
        'w piątek czas', 'monday time', 'czas w piątek', 'sunday now',
    ]) {
        ok(O.parseOnlineQuery(bad) === null, 'placeTime ochrona: ' + bad);
    }

    // 4i. abortPending — anuluje nieaktualny AbortController i nie zapisuje błędu w _errors
    // Uwaga: używamy kolejki mikrozadań zamiast setTimeout, żeby nie odpalać opóźnionego updateGraph() z atrapy DOM.
    const flushMicrotasks = async function () {
        for (let i = 0; i < 12; i++) await Promise.resolve();
    };
    ok(typeof O.abortPending === 'function', 'O.abortPending istnieje');
    const origFetch = global.fetch;
    let capturedSignal = null;
    let onDoneCalled = false;
    try {
        global.fetch = function (_url, opts) {
            capturedSignal = opts && opts.signal;
            return new Promise(function (_resolve, reject) {
                if (capturedSignal) {
                    capturedSignal.addEventListener('abort', function () {
                        const err = new Error('Aborted');
                        err.name = 'AbortError';
                        reject(err);
                    }, { once: true });
                }
            });
        };
        const qWroc = O.parseOnlineQuery('pogoda wroc');
        ok(qWroc && qWroc.key === 'weather:wroc', 'abortPending: zapytanie wstępne pogoda wroc');
        O.fetchQuery(qWroc, function () { onDoneCalled = true; });
        ok(capturedSignal && capturedSignal.aborted === false, 'abortPending: aktywny signal przed anulowaniem');
        O.abortPending('weather:wroc');
        ok(capturedSignal.aborted === false, 'abortPending(keepKey): nie anuluje bieżącego klucza');
        O.abortPending('weather:wroclaw');
        ok(capturedSignal.aborted === true, 'abortPending(newKey): anuluje poprzedni AbortController');
        await flushMicrotasks();
        ok(onDoneCalled === false, 'abortPending: anulowany fetch nie wywołuje onDone');
        const afterAbort = O.resolveSync('pogoda wroc');
        ok(afterAbort && afterAbort.pendingOnline === true && !afterAbort.error,
            'abortPending: anulowany fetch NIE zapisuje błędu w _errors');

        // 4i-bis. abortPending w trakcie r.json() — nie zapisuje do cache i nie wywołuje onDone
        let resolveRaceJson = null;
        let onDoneRace = false;
        global.fetch = function () {
            return Promise.resolve({
                ok: true,
                json: function () {
                    return new Promise(function (resolve) { resolveRaceJson = resolve; });
                },
            });
        };
        const qRace = O.parseOnlineQuery('pogoda zzzrace');
        ok(qRace && qRace.key === 'weather:zzzrace', 'abort race: zapytanie pogoda zzzrace');
        O.fetchQuery(qRace, function () { onDoneRace = true; });
        await flushMicrotasks();
        ok(typeof resolveRaceJson === 'function', 'abort race: r.json() w toku');
        O.abortPending('weather:wroclaw');
        resolveRaceJson({
            results: [{ name: 'Zzzrace', country_code: 'PL', latitude: 50.0, longitude: 19.0, timezone: 'Europe/Warsaw' }],
        });
        await flushMicrotasks();
        ok(onDoneRace === false, 'abort race w r.json(): onDone NIE wywołane');
        const raceGeoAfter = O.resolveSync('czas w Zzzrace');
        ok(raceGeoAfter && raceGeoAfter.pendingOnline === true,
            'abort race w r.json(): geokoder NIE zapisał nieaktualnego miasta do cache');
        const raceWAfter = O.resolveSync('pogoda zzzrace');
        ok(raceWAfter && raceWAfter.pendingOnline === true && !raceWAfter.error,
            'abort race w r.json(): brak błędu w _errors i brak wpisu w cache');

        // 4j. _fetchWeather wysyła forecast_days=7 + apparent_temperature i zapisuje daily[0..6] + hourly.feelsC
        let forecastUrl = '';
        global.fetch = function (url) {
            if (/geocoding-api\.open-meteo\.com/.test(url)) {
                return Promise.resolve({
                    ok: true,
                    json: function () {
                        return Promise.resolve({
                            results: [{ name: 'Gdańsk', country_code: 'PL', latitude: 54.35, longitude: 18.65, timezone: 'Europe/Warsaw' }],
                        });
                    },
                });
            }
            forecastUrl = url;
            return Promise.resolve({
                ok: true,
                json: function () {
                    return Promise.resolve({
                        current: { time: '2026-12-13T10:00', temperature_2m: 9.5, apparent_temperature: 7.0, relative_humidity_2m: 70, wind_speed_10m: 15, weather_code: 2 },
                        hourly: {
                            time: ['2026-12-13T10:00', '2026-12-13T11:00', '2026-12-13T12:00'],
                            temperature_2m: [9.5, 10.1, 10.8],
                            apparent_temperature: [7.0, 7.6, 8.2],
                            weather_code: [2, 2, 3],
                        },
                        daily: {
                            time: ['2026-12-13', '2026-12-14', '2026-12-15', '2026-12-16', '2026-12-17', '2026-12-18', '2026-12-19'],
                            temperature_2m_min: [5, 4, 3, 2, 1, 2, 3],
                            temperature_2m_max: [10, 11, 9, 8, 7, 8, 9],
                            apparent_temperature_min: [3, 2, 1, 0, -1, 0, 1],
                            apparent_temperature_max: [8, 9, 7, 6, 5, 6, 7],
                            weather_code: [2, 1, 61, 3, 0, 2, 1],
                        },
                    });
                },
            });
        };
        await new Promise(function (resolve) {
            O.fetchQuery(O.parseOnlineQuery('pogoda Gdańsk'), resolve);
        });
        ok(/forecast_days=7/.test(forecastUrl) &&
            /hourly=temperature_2m,apparent_temperature,weather_code/.test(forecastUrl) &&
            /apparent_temperature_max,apparent_temperature_min/.test(forecastUrl),
            '_fetchWeather: URL zawiera forecast_days=7 i apparent_temperature');
        const gdPojutrze = api.evalCalcExpression('pogoda Gdańsk pojutrze odczuwalna');
        ok(gdPojutrze && gdPojutrze.text && gdPojutrze.text.includes('1…7 °C') && /odczuwalna/.test(gdPojutrze.text),
            '_fetchWeather: daily[2] z feelsMinC/feelsMaxC działa po pobraniu');
        const gd2h = api.evalCalcExpression('pogoda Gdańsk za 2 h odczuwalna');
        ok(gd2h && gd2h.text && gd2h.text.includes('8,2 °C') && /odczuwalna/.test(gd2h.text),
            '_fetchWeather: hourly[2].feelsC działa po pobraniu');
    } finally {
        global.fetch = origFetch;
    }

    console.log('  ✓ color-online: ' + pass + '/' + pass + ' PASS');
    process.exit(0);
})();
