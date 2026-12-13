// @ts-check
/* ============================================================
   [PL] Matm0 Calc — ZAPYTANIA ONLINE NA ŻĄDANIE (pogoda, dojazd/odległość, akcje/ETF/krypto).
        Zasada offline-first (jak kursy NBP/Frankfurter):
        - Zero zapytań na starcie ani w tle bez jawnej komendy użytkownika.
        - Cache w localStorage z TTL (pogoda 30 min, kursy 15 min, trasy 7 dni, geokoding 30 dni).
        - Debounce i anty-pętla (10 s) przy błędach, timeout 8 s, opcja wyłączenia w ustawieniach.
        - Bez sieci: czytelny komunikat offline dla tej jednej komendy, cały reszta kalkulatora działa.
   [EN] On-demand online lookups inspired by Raycast 2.12 & 2.15 (Open-Meteo, OSRM, Coinbase, /api/quote).
   ============================================================ */
(function () {
    'use strict';

    var STORAGE_KEY = 'matm0_online_v1';
    var MAX_CACHE_ENTRIES = 60;
    var FETCH_TIMEOUT_MS = 8000;
    var RETRY_MS = 10000;
    var RETRY_NOT_FOUND_MS = 3000;

    var TTL = {
        geo:     { fresh: 30 * 86400000, stale: 90 * 86400000 },
        weather: { fresh: 30 * 60000,    stale: 6 * 3600000 },
        route:   { fresh: 7 * 86400000,  stale: 30 * 86400000 },
        quote:   { fresh: 15 * 60000,    stale: 24 * 3600000 },
    };

    /** @type {Record<string, string>} */
    var CRYPTO_NAMES = {
        BTC: 'Bitcoin', ETH: 'Ethereum', SOL: 'Solana', ADA: 'Cardano', XRP: 'XRP',
        DOGE: 'Dogecoin', LTC: 'Litecoin', BNB: 'BNB', USDT: 'Tether', USDC: 'USD Coin',
        DOT: 'Polkadot', AVAX: 'Avalanche', LINK: 'Chainlink', TON: 'Toncoin',
    };

    /** @type {Record<string, string>} */
    var CRYPTO_BY_NAME = {};
    (function () {
        var syms = Object.keys(CRYPTO_NAMES);
        for (var i = 0; i < syms.length; i++) {
            CRYPTO_BY_NAME[CRYPTO_NAMES[syms[i]].toLowerCase()] = syms[i];
        }
    })();

    /** @type {Record<string, string>} */
    var COMPANY_TICKERS = {
        apple: 'AAPL', microsoft: 'MSFT', google: 'GOOGL', alphabet: 'GOOGL',
        amazon: 'AMZN', nvidia: 'NVDA', tesla: 'TSLA', meta: 'META', netflix: 'NFLX',
        amd: 'AMD', intel: 'INTC', crowdstrike: 'CRWD', shopify: 'SHOP', spotify: 'SPOT',
        cdprojekt: 'CDR.WA', 'cd projekt': 'CDR.WA', orlen: 'PKN.WA', pko: 'PKO.WA',
        pekao: 'PEO.WA', allegro: 'ALE.WA', dino: 'DNP.WA', kghm: 'KGH.WA', lpp: 'LPP.WA',
        inpost: 'INPST.AS', sp500: '^GSPC', 's&p 500': '^GSPC', nasdaq: '^IXIC', wig20: 'WIG20.WA',
        bitcoin: 'BTC', ethereum: 'ETH', solana: 'SOL',
    };

    /** @type {Record<string, string>} */
    var CUR_ALIAS = {
        pln: 'PLN', 'zł': 'PLN', zl: 'PLN', zloty: 'PLN', zlotych: 'PLN', zlotowkach: 'PLN',
        usd: 'USD', '$': 'USD', dolar: 'USD', dolary: 'USD', dolarach: 'USD', dolarow: 'USD',
        eur: 'EUR', '€': 'EUR', euro: 'EUR',
        gbp: 'GBP', '£': 'GBP', funt: 'GBP', funty: 'GBP', funtach: 'GBP', funtow: 'GBP',
        chf: 'CHF', frank: 'CHF', franki: 'CHF', frankach: 'CHF',
        jpy: 'JPY', jen: 'JPY', jeny: 'JPY',
    };

    /** @type {Record<string, string>} */
    var CUR_SYM = {
        PLN: 'zł', USD: '$', EUR: '€', GBP: '£', CHF: 'CHF', JPY: '¥',
    };

    /** @type {Record<number, string>} */
    var WMO_PL = {
        0: 'Bezchmurnie', 1: 'Przeważnie bezchmurnie', 2: 'Częściowe zachmurzenie', 3: 'Pochmurno',
        45: 'Mgła', 48: 'Mgła osadzająca szadź',
        51: 'Lekka mżawka', 53: 'Mżawka', 55: 'Gęsta mżawka',
        56: 'Marznąca mżawka', 57: 'Gęsta marznąca mżawka',
        61: 'Lekki deszcz', 63: 'Deszcz', 65: 'Silny deszcz',
        66: 'Marznący deszcz', 67: 'Silny marznący deszcz',
        71: 'Lekki śnieg', 73: 'Śnieg', 75: 'Silny śnieg', 77: 'Ziarna śniegu',
        80: 'Przelotny deszcz', 81: 'Umiarkowane przelotne opady', 82: 'Ulewa',
        85: 'Przelotny śnieg', 86: 'Silny przelotny śnieg',
        95: 'Burza', 96: 'Burza z gradem', 99: 'Silna burza z gradem',
    };

    // Mapowanie najczęstszych polskich odmian miast (mianownik/miejscownik/dopełniacz/narzędnik) na nazwę kanoniczną dla geokodera
    /** @type {Record<string, string>} */
    var PL_CITY_NOM = {
        warszawa: 'Warszawa', warszawie: 'Warszawa', warszawy: 'Warszawa',
        krakow: 'Kraków', krakowie: 'Kraków', krakowa: 'Kraków', krakowem: 'Kraków',
        gdansk: 'Gdańsk', gdansku: 'Gdańsk', gdanska: 'Gdańsk', gdanskiem: 'Gdańsk',
        wroclaw: 'Wrocław', wroclawiu: 'Wrocław', wroclawia: 'Wrocław', wroclawiem: 'Wrocław',
        poznan: 'Poznań', poznaniu: 'Poznań', poznania: 'Poznań', poznaniem: 'Poznań',
        lodz: 'Łódź', lodzi: 'Łódź', lodzia: 'Łódź',
        szczecin: 'Szczecin', szczecinie: 'Szczecin', szczecina: 'Szczecin', szczecinem: 'Szczecin',
        katowice: 'Katowice', katowicach: 'Katowice', katowic: 'Katowice', katowicami: 'Katowice',
        lublin: 'Lublin', lublinie: 'Lublin', lublina: 'Lublin', lublinem: 'Lublin',
        bydgoszcz: 'Bydgoszcz', bydgoszczy: 'Bydgoszcz',
        bialystok: 'Białystok', bialymstoku: 'Białystok', bialegostoku: 'Białystok',
        gdynia: 'Gdynia', gdyni: 'Gdynia',
        sopot: 'Sopot', sopocie: 'Sopot', sopotu: 'Sopot',
        torun: 'Toruń', toruniu: 'Toruń', torunia: 'Toruń',
        rzeszow: 'Rzeszów', rzeszowie: 'Rzeszów', rzeszowa: 'Rzeszów',
        zakopane: 'Zakopane', zakopanem: 'Zakopane', zakopanego: 'Zakopane',
        kielce: 'Kielce', kielcach: 'Kielce', kielc: 'Kielce',
        olsztyn: 'Olsztyn', olsztynie: 'Olsztyn', olsztyna: 'Olsztyn',
        opole: 'Opole', opolu: 'Opole', opola: 'Opole',
        'zielona gora': 'Zielona Góra', 'zielonej gorze': 'Zielona Góra', 'zielonej gory': 'Zielona Góra',
        czestochowa: 'Częstochowa', czestochowie: 'Częstochowa', czestochowy: 'Częstochowa',
        kolobrzeg: 'Kołobrzeg', kolobrzegu: 'Kołobrzeg',
        gliwice: 'Gliwice', gliwicach: 'Gliwice', gliwic: 'Gliwice',
        radom: 'Radom', radomiu: 'Radom', radomia: 'Radom',
        sosnowiec: 'Sosnowiec', sosnowcu: 'Sosnowiec', sosnowca: 'Sosnowiec',
        'bielsko-biala': 'Bielsko-Biała', 'bielsku-bialej': 'Bielsko-Biała', 'bielska-bialej': 'Bielsko-Biała',
        tarnow: 'Tarnów', tarnowie: 'Tarnów', tarnowa: 'Tarnów',
        kalisz: 'Kalisz', kaliszu: 'Kalisz', kalisza: 'Kalisz',
        koszalin: 'Koszalin', koszalinie: 'Koszalin', koszalina: 'Koszalin',
        legnica: 'Legnica', legnicy: 'Legnica',
        grudziadz: 'Grudziądz', grudziadzu: 'Grudziądz', grudziadza: 'Grudziądz',
        slupsk: 'Słupsk', slupsku: 'Słupsk', slupska: 'Słupsk',
        elblag: 'Elbląg', elblagu: 'Elbląg', elblaga: 'Elbląg',
        plock: 'Płock', plocku: 'Płock', plocka: 'Płock',
        walbrzych: 'Wałbrzych', walbrzychu: 'Wałbrzych', walbrzycha: 'Wałbrzych',
        chorzow: 'Chorzów', chorzowie: 'Chorzów', chorzowa: 'Chorzów',
        bytom: 'Bytom', bytomiu: 'Bytom', bytomia: 'Bytom',
        zabrze: 'Zabrze', zabrzu: 'Zabrze', zabrza: 'Zabrze',
        tychy: 'Tychy', tychach: 'Tychy', tych: 'Tychy',
        paryz: 'Paris', paryzu: 'Paris', paryza: 'Paris', paryzem: 'Paris', paris: 'Paris',
        londyn: 'London', londynie: 'London', londynu: 'London', londynem: 'London', london: 'London',
        berlin: 'Berlin', berlinie: 'Berlin', berlina: 'Berlin', berlinem: 'Berlin',
        rzym: 'Rome', rzymie: 'Rome', rzymu: 'Rome', rzymem: 'Rome',
        madryt: 'Madrid', madrycie: 'Madrid', madrytu: 'Madrid',
        barcelona: 'Barcelona', barcelonie: 'Barcelona', barcelony: 'Barcelona',
        wieden: 'Vienna', wiedniu: 'Vienna', wiednia: 'Vienna', wiedniem: 'Vienna',
        praga: 'Prague', pradze: 'Prague', pragi: 'Prague',
        amsterdam: 'Amsterdam', amsterdamie: 'Amsterdam', amsterdamu: 'Amsterdam',
        zurych: 'Zurich', zurychu: 'Zurich', zurycha: 'Zurich',
        monachium: 'Munich', mediolan: 'Milan', mediolanie: 'Milan', mediolanu: 'Milan',
        'nowy jork': 'New York', 'nowym jorku': 'New York', 'nowego jorku': 'New York',
        tokio: 'Tokyo', dubaj: 'Dubai', dubaju: 'Dubai',
        lizbona: 'Lisbon', lizbonie: 'Lisbon', lizbony: 'Lisbon',
        ateny: 'Athens', atenach: 'Athens', aten: 'Athens',
        sztokholm: 'Stockholm', sztokholmie: 'Stockholm', sztokholmu: 'Stockholm',
        kopenhaga: 'Copenhagen', kopenhadze: 'Copenhagen', kopenhagi: 'Copenhagen',
        dublin: 'Dublin', dublinie: 'Dublin', dublina: 'Dublin',
        helsinki: 'Helsinki', helsinkach: 'Helsinki', helsinek: 'Helsinki',
        oslo: 'Oslo',
        bruksela: 'Brussels', brukseli: 'Brussels',
        genewa: 'Geneva', genewie: 'Geneva', genewy: 'Geneva',
        wenecja: 'Venice', wenecji: 'Venice',
        florencja: 'Florence', florencji: 'Florence',
        neapol: 'Naples', neapolu: 'Naples',
        sewilla: 'Seville', sewilli: 'Seville',
        walencja: 'Valencia', walencji: 'Valencia',
        malaga: 'Malaga', maladze: 'Malaga', malagi: 'Malaga',
        porto: 'Porto',
        edynburg: 'Edinburgh', edynburgu: 'Edinburgh', edynburga: 'Edinburgh',
        manchester: 'Manchester', manchesterze: 'Manchester', manchesteru: 'Manchester',
        hamburg: 'Hamburg', hamburgu: 'Hamburg', hamburga: 'Hamburg',
        frankfurt: 'Frankfurt', frankfurcie: 'Frankfurt', frankfurtu: 'Frankfurt',
        kolonia: 'Cologne', kolonii: 'Cologne',
        drezno: 'Dresden', dreznie: 'Dresden', drezna: 'Dresden',
        lipsk: 'Leipzig', lipsku: 'Leipzig', lipska: 'Leipzig',
        budapeszt: 'Budapest', budapeszcie: 'Budapest', budapesztu: 'Budapest',
        bratyslawa: 'Bratislava', bratyslawie: 'Bratislava', bratyslawy: 'Bratislava',
        wilno: 'Vilnius', wilnie: 'Vilnius', wilna: 'Vilnius',
        ryga: 'Riga', rydze: 'Riga', rygi: 'Riga',
        tallinn: 'Tallinn', tallinnie: 'Tallinn', tallinna: 'Tallinn',
        kijow: 'Kyiv', kijowie: 'Kyiv', kijowa: 'Kyiv',
        lwow: 'Lviv', lwowie: 'Lviv', lwowa: 'Lviv',
        stambul: 'Istanbul', stambule: 'Istanbul', stambulu: 'Istanbul',
        kair: 'Cairo', kairze: 'Cairo', kairu: 'Cairo',
        singapur: 'Singapore', singapurze: 'Singapore', singapuru: 'Singapore',
        seul: 'Seoul', seulu: 'Seoul',
        sydney: 'Sydney', toronto: 'Toronto', chicago: 'Chicago', miami: 'Miami',
    };

    /** @type {Record<string, { dow: number, label: string }>} */
    var WEEKDAY_MAP = {
        niedziela: { dow: 0, label: 'niedziela' }, niedziele: { dow: 0, label: 'niedziela' }, sunday: { dow: 0, label: 'niedziela' },
        poniedzialek: { dow: 1, label: 'poniedziałek' }, monday: { dow: 1, label: 'poniedziałek' },
        wtorek: { dow: 2, label: 'wtorek' }, tuesday: { dow: 2, label: 'wtorek' },
        sroda: { dow: 3, label: 'środa' }, srode: { dow: 3, label: 'środa' }, wednesday: { dow: 3, label: 'środa' },
        czwartek: { dow: 4, label: 'czwartek' }, thursday: { dow: 4, label: 'czwartek' },
        piatek: { dow: 5, label: 'piątek' }, friday: { dow: 5, label: 'piątek' },
        sobota: { dow: 6, label: 'sobota' }, sobote: { dow: 6, label: 'sobota' }, saturday: { dow: 6, label: 'sobota' },
    };

    /** @type {Record<string, number>} */
    var PLACE_TIME_EXCLUDE = {
        dojazd: 1, dojazdu: 1, podrozy: 1, podroz: 1, przejazdu: 1, przejazd: 1,
        pracy: 1, praca: 1, roboczy: 1, robocze: 1, roboczych: 1, trasy: 1, trasa: 1,
        odleglosc: 1, dystans: 1, distance: 1, autem: 1, samochodem: 1, rowerem: 1, pieszo: 1, piechota: 1,
        za: 1, temu: 1, od: 1, do: 1, na: 1, po: 1, z: 1, ze: 1, o: 1, a: 1, i: 1,
        dni: 1, dzien: 1, dnia: 1, godzin: 1, godziny: 1, godzina: 1, godz: 1, h: 1,
        minut: 1, minuty: 1, minuta: 1, min: 1, sekund: 1, sekundy: 1, sek: 1,
        tygodni: 1, tydzien: 1, miesiecy: 1, miesiac: 1, lat: 1, lata: 1, rok: 1, roku: 1,
        dzis: 1, dzisiaj: 1, jutro: 1, pojutrze: 1, wczoraj: 1,
        today: 1, tomorrow: 1, yesterday: 1,
        poniedzialek: 1, wtorek: 1, sroda: 1, srode: 1, czwartek: 1, piatek: 1, sobota: 1, sobote: 1, niedziela: 1, niedziele: 1,
        monday: 1, tuesday: 1, wednesday: 1, thursday: 1, friday: 1, saturday: 1, sunday: 1,
        ile: 1, jaka: 1, jakie: 1, ktora: 1, ktory: 1, jaki: 1, kiedy: 1, jak: 1, czy: 1, jest: 1, bedzie: 1,
        sprawdz: 1, pokaz: 1, przelicz: 1, zamien: 1, konwertuj: 1, convert: 1,
        what: 1, whats: 1, the: 1, is: 1, how: 1, much: 1,
        pogoda: 1, pogode: 1, pogody: 1, prognoza: 1, prognoze: 1,
        weather: 1, forecast: 1, temperatura: 1, temperature: 1, temperatury: 1, temp: 1,
        odczuwalna: 1, odczuwalne: 1, feels: 1, like: 1,
        akcje: 1, akcji: 1, akcja: 1, gielda: 1, notowania: 1, stock: 1, etf: 1,
        kurs: 1, cena: 1, price: 1, brutto: 1, netto: 1, vat: 1, pit: 1, pensja: 1,
        from: 1, to: 1, in: 1, at: 1, for: 1, by: 1, with: 1, between: 1,
        travel: 1, drive: 1, driving: 1, work: 1, working: 1, local: 1,
    };

    function _fold(s) {
        var F = (typeof window !== 'undefined' && window.MATM0_PL_FOLD) ||
            (typeof self !== 'undefined' && self.MATM0_PL_FOLD);
        if (F && typeof F.plFold === 'function') return F.plFold(s);
        if (F && typeof F.foldLower === 'function') return F.foldLower(s);
        return String(s == null ? '' : s).toLowerCase()
            .replace(/ą/g, 'a').replace(/ć/g, 'c').replace(/ę/g, 'e').replace(/ł/g, 'l')
            .replace(/ń/g, 'n').replace(/ó/g, 'o').replace(/ś/g, 's').replace(/ź/g, 'z').replace(/ż/g, 'z');
    }
    function _normCity(name) {
        var clean = String(name || '').trim().replace(/^[?.!,]+|[?.!,]+$/g, '').trim();
        var folded = _fold(clean).replace(/\s+/g, ' ');
        return PL_CITY_NOM[folded] || clean;
    }
    function _isValidCity(name) {
        if (!name || name.length < 2) return false;
        if (/\d/.test(name)) return false;
        if (/[()=+/*^;:$€£%@#&<>]/.test(name)) return false;
        return /[a-z\u00C0-\u024F]/i.test(name);
    }
    /**
     * @param {string} str
     * @returns {{ orig: string, fold: string }}
     */
    function _makePair(str) {
        var orig = String(str || '').replace(/\s+/g, ' ').trim();
        var fold = _fold(orig);
        if (orig.length !== fold.length) orig = fold;
        return { orig: orig, fold: fold };
    }
    /**
     * Zdejmuje pierwsze dopasowanie `re` z `pair.fold` i z tego samego zakresu w `pair.orig`.
     * @param {{ orig: string, fold: string }} pair
     * @param {RegExp} re
     * @returns {RegExpMatchArray | null}
     */
    function _takeMatch(pair, re) {
        var m = pair.fold.match(re);
        if (!m || m.index == null) return null;
        var start = m.index;
        var end = start + m[0].length;
        pair.orig = (pair.orig.slice(0, start) + ' ' + pair.orig.slice(end)).replace(/\s+/g, ' ').trim();
        pair.fold = (pair.fold.slice(0, start) + ' ' + pair.fold.slice(end)).replace(/\s+/g, ' ').trim();
        if (pair.orig.length !== pair.fold.length) pair.orig = pair.fold;
        return m;
    }
    function _fmtPl(n, maxD, minD) {
        var F = typeof window !== 'undefined' && window.MATM0_FMT;
        if (F && typeof F.formatLocaleNumber === 'function') return F.formatLocaleNumber(n, maxD, minD);
        var s = Number(n).toFixed(maxD != null ? maxD : 2);
        if (minD == null) s = s.replace(/\.?0+$/, '');
        return s.replace('.', ',');
    }
    function _fmtTimeHm(ts) {
        var d = new Date(ts);
        var hh = String(d.getHours()).padStart(2, '0');
        var mm = String(d.getMinutes()).padStart(2, '0');
        return hh + ':' + mm;
    }
    function _fmtDurMin(mins) {
        var m = Math.round(mins);
        if (m < 60) return m + ' min';
        var h = Math.floor(m / 60), r = m % 60;
        return r ? (h + ' h ' + r + ' min') : (h + ' h');
    }
    function _haversineKm(lat1, lon1, lat2, lon2) {
        var R = 6371;
        var toRad = Math.PI / 180;
        var dLat = (lat2 - lat1) * toRad;
        var dLon = (lon2 - lon1) * toRad;
        var a = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
            Math.cos(lat1 * toRad) * Math.cos(lat2 * toRad) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
        return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    }

    // ── Cache w localStorage + stan in-flight ──────────────────────────────────────
    /** @type {Record<string, { data: any, ts: number, type: string }>} */
    var _cache = {};
    var _cacheLoaded = false;
    /** @type {Record<string, Promise<any>>} */
    var _inflight = {};
    /** @type {Record<string, AbortController>} */
    var _controllers = {};
    /** @type {Record<string, { msg: string, ts: number, retryMs?: number }>} */
    var _errors = {};

    function _loadCache() {
        if (_cacheLoaded) return;
        _cacheLoaded = true;
        try {
            if (typeof localStorage === 'undefined') return;
            var raw = localStorage.getItem(STORAGE_KEY);
            if (!raw) return;
            var parsed = JSON.parse(raw);
            if (parsed && typeof parsed === 'object') _cache = parsed;
        } catch (_e) { /* storage blocked */ }
    }
    function _saveCache() {
        try {
            if (typeof localStorage === 'undefined') return;
            var keys = Object.keys(_cache);
            if (keys.length > MAX_CACHE_ENTRIES) {
                keys.sort(function (a, b) { return (_cache[a].ts || 0) - (_cache[b].ts || 0); });
                for (var i = 0; i < keys.length - MAX_CACHE_ENTRIES; i++) delete _cache[keys[i]];
            }
            localStorage.setItem(STORAGE_KEY, JSON.stringify(_cache));
        } catch (_e) { /* quota */ }
    }
    function _getCache(key, type) {
        _loadCache();
        var item = _cache[key];
        if (!item) return null;
        var age = Date.now() - (item.ts || 0);
        var spec = TTL[type] || TTL.weather;
        if (age <= spec.fresh) return { data: item.data, ts: item.ts, fresh: true };
        if (age <= spec.stale) return { data: item.data, ts: item.ts, fresh: false };
        return null;
    }
    function _setCache(key, type, data) {
        _loadCache();
        _cache[key] = { data: data, ts: Date.now(), type: type };
        delete _errors[key];
        _saveCache();
    }
    function _isOnline() {
        if (typeof navigator !== 'undefined' && navigator.onLine === false) return false;
        return true;
    }
    function _makeAbortError() {
        var e = new Error('Aborted');
        e.name = 'AbortError';
        return e;
    }
    /**
     * @param {string} url
     * @param {AbortController | null} [extCtrl]
     */
    function _fetchJson(url, extCtrl) {
        if (extCtrl && extCtrl.signal && extCtrl.signal.aborted) {
            return Promise.reject(_makeAbortError());
        }
        var ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
        var timedOut = false;
        var onExtAbort = function () {
            if (ctrl) ctrl.abort();
        };
        if (extCtrl && extCtrl.signal) {
            extCtrl.signal.addEventListener('abort', onExtAbort, { once: true });
        }
        var timer = ctrl ? setTimeout(function () {
            timedOut = true;
            ctrl.abort();
        }, FETCH_TIMEOUT_MS) : null;
        return fetch(url, ctrl ? { signal: ctrl.signal } : undefined).then(function (r) {
            if (extCtrl && extCtrl.signal && extCtrl.signal.aborted) {
                throw _makeAbortError();
            }
            if (!r.ok) throw new Error('HTTP ' + r.status);
            return r.json();
        }).then(function (json) {
            if (extCtrl && extCtrl.signal && extCtrl.signal.aborted) {
                throw _makeAbortError();
            }
            return json;
        }).catch(function (err) {
            if (timedOut) {
                var tErr = new Error('timeout');
                tErr.name = 'TimeoutError';
                throw tErr;
            }
            if (extCtrl && extCtrl.signal && extCtrl.signal.aborted) {
                throw _makeAbortError();
            }
            throw err;
        }).finally(function () {
            if (timer) clearTimeout(timer);
            if (extCtrl && extCtrl.signal) {
                extCtrl.signal.removeEventListener('abort', onExtAbort);
            }
        });
    }

    /**
     * Anuluje aktywne zapytania sieciowe dla wszystkich kluczy poza `keepKey`.
     * @param {string | null} [keepKey]
     */
    function abortPending(keepKey) {
        var keys = Object.keys(_controllers);
        for (var i = 0; i < keys.length; i++) {
            var k = keys[i];
            if (keepKey && k === keepKey) continue;
            var c = _controllers[k];
            delete _controllers[k];
            delete _inflight[k];
            try { if (c) c.abort(); } catch (_e) {}
        }
    }

    // ── Parser zapytań online (ekstraktor slotów, zero fałszywych trafień) ─────────
    function _resolveTicker(raw) {
        var s = String(raw || '').trim();
        if (!s) return null;
        var low = _fold(s).replace(/\s+/g, ' ');
        if (COMPANY_TICKERS[low]) return COMPANY_TICKERS[low];
        if (CRYPTO_BY_NAME[low]) return CRYPTO_BY_NAME[low];
        var up = s.toUpperCase();
        if (/^[A-Z0-9.\-^=]{1,12}$/.test(up) && /[A-Z]/.test(up)) return up;
        return null;
    }
    function _resolveKnownAsset(raw) {
        var s = String(raw || '').trim();
        if (!s) return null;
        var low = _fold(s).replace(/\s+/g, ' ');
        if (COMPANY_TICKERS[low]) return COMPANY_TICKERS[low];
        if (CRYPTO_BY_NAME[low]) return CRYPTO_BY_NAME[low];
        var up = s.toUpperCase();
        if (CRYPTO_NAMES[up]) return up;
        return null;
    }
    function _resolveCurrency(raw) {
        if (!raw) return null;
        var low = _fold(raw).trim();
        return CUR_ALIAS[low] || (/^[a-z]{3}$/.test(low) ? low.toUpperCase() : null);
    }

    var LEADING_FILLER_RE = /^(?:(ile\s+kosztuj[ea]|how\s+much\s+is)|przelicz|zamien|konwertuj|convert|sprawdz|pokaz|ile\s+wynosi|ile\s+to|jaka\s+(?:jest|bedzie)|what(?:'s|\s+is)|whats)\s+/;
    var WEATHER_HAS_KW_RE = /(?:^|\s)(?:pogoda|pogode|pogody|prognoza|prognoze|weather|forecast|temperatura|temperature|temperatury|temp|odczuwaln[ae]|feels\s+like)(?=$|\s|[?.!,])/;
    var WEATHER_UNIT_PREP_RE = /(?:^|\s)(?:na|w|do|in|to)\s+°?(c|f|celsjus[a-z]*|fahrenheit[a-z]*)(?=$|\s|[?.!,])/;
    var WEATHER_UNIT_DEG_RE = /(?:^|\s)°([cf])(?=$|\s|[?.!,])/;
    var WEATHER_FEELS_RE = /(?:^|\s)(?:odczuwaln[ae]|feels\s+like)(?=$|\s|[?.!,])/;
    var WEATHER_HOURS_RE = /(?:^|\s)(?:za|in)\s+(\d{1,2})\s*(?:h|godz[a-z]*|hours?)(?=$|\s|[?.!,])/;
    var WEATHER_DAYS_RE = /(?:^|\s)(?:za|in)\s+(\d{1,2})\s*(?:dni|dzien|dnia|days?)(?=$|\s|[?.!,])/;
    var WEATHER_DAY_AFTER_RE = /(?:^|\s)(?:na\s+)?(?:pojutrze|day\s+after\s+tomorrow)(?=$|\s|[?.!,])/;
    var WEATHER_TOMORROW_RE = /(?:^|\s)(?:na\s+)?(?:jutro|tomorrow)(?=$|\s|[?.!,])/;
    var WEATHER_TODAY_RE = /(?:^|\s)(?:na\s+)?(?:dzis|dzisiaj|today|teraz|now)(?=$|\s|[?.!,])/;
    var WEATHER_WEEKDAY_RE = /(?:^|\s)(?:(?:w|we|na|on)\s+)?(poniedzialek|wtorek|srode|sroda|czwartek|piatek|sobote|sobota|niedziele|niedziela|monday|tuesday|wednesday|thursday|friday|saturday|sunday)(?=$|\s|[?.!,])/;
    var WEATHER_KW_STRIP_RE = /(?:^|\s)(?:prognoza|prognoze|pogoda|pogode|pogody|weather|forecast|temperatura|temperature|temperatury|temp)(?=$|\s|[?.!,])/;
    var WEATHER_STOP_CITY_RE = /^(?:za|in|do|od|po|w|we|na|to|on|at|of|for|dla|by|from|z|ze|o|and|or|lub|czy|jest|jutro|tomorrow|pojutrze|dzis|dzisiaj|today|teraz|now)$/;

    /**
     * @param {{ orig: string, fold: string }} src
     */
    function _parseWeatherSlots(src) {
        if (!WEATHER_HAS_KW_RE.test(src.fold)) return null;
        var p = { orig: src.orig, fold: src.fold };
        var unit = 'C';
        var feels = false;
        /** @type {'current' | 'tomorrow' | 'day' | 'hours'} */
        var mode = 'current';
        /** @type {number | undefined} */
        var hours;
        /** @type {number | undefined} */
        var dayOffset;
        /** @type {string | undefined} */
        var dayLabel;
        var m;

        // 1. Jednostka docelowa (°C / °F) z dowolnego miejsca
        if ((m = _takeMatch(p, WEATHER_UNIT_PREP_RE)) || (m = _takeMatch(p, WEATHER_UNIT_DEG_RE))) {
            unit = m[1].charAt(0).toLowerCase() === 'f' ? 'F' : 'C';
        }
        // 2. Intencja „odczuwalna” / „feels like”
        if (_takeMatch(p, WEATHER_FEELS_RE)) {
            feels = true;
        }
        // 3. Horyzont czasu z dowolnego miejsca
        if ((m = _takeMatch(p, WEATHER_HOURS_RE))) {
            var hrs = +m[1];
            if (!(hrs >= 1 && hrs <= 48)) return null;
            mode = 'hours';
            hours = hrs;
        } else if ((m = _takeMatch(p, WEATHER_DAYS_RE))) {
            var days = +m[1];
            if (!(days >= 1 && days <= 6)) return null;
            if (days === 1) {
                mode = 'tomorrow';
                dayOffset = 1;
            } else {
                mode = 'day';
                dayOffset = days;
                dayLabel = 'za ' + days + ' dni';
            }
        } else if (_takeMatch(p, WEATHER_DAY_AFTER_RE)) {
            mode = 'day';
            dayOffset = 2;
            dayLabel = 'pojutrze';
        } else if (_takeMatch(p, WEATHER_TOMORROW_RE)) {
            mode = 'tomorrow';
            dayOffset = 1;
        } else if (_takeMatch(p, WEATHER_TODAY_RE)) {
            mode = 'current';
        } else if ((m = _takeMatch(p, WEATHER_WEEKDAY_RE))) {
            var wd = WEEKDAY_MAP[m[1]];
            if (wd) {
                var diff = (wd.dow - new Date().getDay() + 7) % 7;
                mode = 'day';
                dayOffset = diff;
                dayLabel = wd.label;
            }
        }

        // 4. Zdjęcie słów-kluczy domeny pogody i luźnego „jaka/jakie”
        while (_takeMatch(p, WEATHER_KW_STRIP_RE)) { /* strip all domain words */ }
        _takeMatch(p, /^(?:jaka|jakie)(?:\s+(?:jest|bedzie))?(?=$|\s|[?.!,])/);

        // 5. Oczyszczenie nazwy miasta z luźnych przyimków i interpunkcji na brzegach
        var restOrig = p.orig.replace(/^[?.!,]+|[?.!,]+$/g, '').trim();
        var restFold = _fold(restOrig);
        if (restOrig.length !== restFold.length) restOrig = restFold;
        var prevLen = -1;
        while (restOrig.length !== prevLen) {
            prevLen = restOrig.length;
            var lm = restFold.match(/^(?:w|we|in|dla|for|na|o)\s+/);
            if (lm) {
                restOrig = restOrig.slice(lm[0].length).trim();
                restFold = restFold.slice(lm[0].length).trim();
            }
            var rm = restFold.match(/\s+(?:w|we|in|dla|for|na|o)$/);
            if (rm) {
                restOrig = restOrig.slice(0, restOrig.length - rm[0].length).trim();
                restFold = restFold.slice(0, restFold.length - rm[0].length).trim();
            }
            restOrig = restOrig.replace(/^[?.!,]+|[?.!,]+$/g, '').trim();
            restFold = _fold(restOrig);
            if (restOrig.length !== restFold.length) restOrig = restFold;
        }

        if (!restOrig || WEATHER_STOP_CITY_RE.test(restFold) || /(?:^|\s)za$/.test(restFold)) return null;
        var cityW = _normCity(restOrig);
        if (!_isValidCity(cityW)) return null;

        /** @type {any} */
        var out = {
            kind: 'weather',
            mode: mode,
            feels: feels,
            city: cityW,
            unit: unit,
            key: 'weather:' + _fold(cityW),
        };
        if (hours != null) out.hours = hours;
        if (dayOffset != null) out.dayOffset = dayOffset;
        if (dayLabel != null) out.dayLabel = dayLabel;
        return out;
    }

    var ROUTE_MODE_RE = /(?:^|\s)(by\s+car|by\s+bike|na\s+rowerze|na\s+piechote|on\s+foot|autem|samochodem|driving|car|rowerem|cycling|bike|pieszo|piechota|walking|foot)(?=$|\s|[?.!,])/;
    var ROUTE_TIME_RE = /^((?:czas\s+dojazdu|dojazd|trasa|czas\s+podrozy|czas\s+przejazdu|travel\s+time|route)\s+(?:z|ze|od|from)\s+)(.+?)(\s+(?:do|to)\s+)(.+)$/;
    var ROUTE_TIME_MODE_RE = /^((?:time\s+)?(?:z|ze|od|from)\s+)(.+?)(\s+(?:do|to)\s+)(.+)$/;
    var ROUTE_DIST_PL_FROM_RE = /^((?:odleglosc|dystans|ile\s+(?:jest\s+)?(?:km|kilometrow|mil))\s+(?:z|ze|od)\s+)(.+?)(\s+do\s+)(.+)$/;
    var ROUTE_DIST_EN_FROM_RE = /^((?:distance|how\s+many\s+(?:km|miles))\s+from\s+)(.+?)(\s+to\s+)(.+)$/;
    var ROUTE_DIST_BETWEEN_RE = /^((?:odleglosc|dystans|ile\s+(?:jest\s+)?(?:km|kilometrow|mil)|distance|how\s+many\s+(?:km|miles))\s+(?:miedzy|pomiedzy|between)\s+)(.+?)(\s+(?:a|i|and)\s+)(.+)$/;
    var ROUTE_DIST_PL_BARE_RE = /^((?:odleglosc|dystans|ile\s+(?:jest\s+)?(?:km|kilometrow|mil))\s+)(.+?)(\s+(?:-|do)\s+)(.+)$/;
    var ROUTE_DIST_EN_BARE_RE = /^((?:distance|how\s+many\s+(?:km|miles))\s+)(.+?)(\s+(?:-|to)\s+)(.+)$/;

    /**
     * @param {{ orig: string, fold: string }} pair
     * @param {RegExpMatchArray} m
     * @param {string} sub
     * @param {string} travelMode
     */
    function _buildRouteFromGroups(pair, m, sub, travelMode) {
        var fromStart = m[1].length;
        var fromEnd = fromStart + m[2].length;
        var toStart = fromEnd + m[3].length;
        var toEnd = toStart + m[4].length;
        var rawFrom = pair.orig.slice(fromStart, fromEnd).trim();
        var rawTo = pair.orig.slice(toStart, toEnd).trim();
        var cFrom = _normCity(rawFrom);
        var cTo = _normCity(rawTo);
        if (!_isValidCity(cFrom) || !_isValidCity(cTo)) return null;
        return {
            kind: 'route',
            sub: sub,
            mode: travelMode,
            from: cFrom,
            to: cTo,
            key: 'route:' + travelMode + ':' + _fold(cFrom) + '>' + _fold(cTo),
        };
    }

    /**
     * @param {{ orig: string, fold: string }} src
     */
    function _parseRouteSlots(src) {
        var p = { orig: src.orig, fold: src.fold };
        var travelMode = 'driving';
        var hasExplicitMode = false;
        var mm = _takeMatch(p, ROUTE_MODE_RE);
        if (mm) {
            hasExplicitMode = true;
            var mw = mm[1];
            if (/rower|bike|cycl/.test(mw)) travelMode = 'cycling';
            else if (/piesz|piech|walk|foot/.test(mw)) travelMode = 'foot';
        }
        var m;

        // 1. Czas dojazdu / trasa (z jawnym słowem-kluczem lub z jawnym środkiem transportu)
        if ((m = p.fold.match(ROUTE_TIME_RE))) {
            return _buildRouteFromGroups(p, m, 'time', travelMode);
        }
        if (hasExplicitMode && (m = p.fold.match(ROUTE_TIME_MODE_RE))) {
            return _buildRouteFromGroups(p, m, 'time', travelMode);
        }

        // 2. Odległość / dystans / ile km (polskie „do” i angielskie „to” rozdzielone, żeby polskie „to” nie dzieliło zdania)
        if ((m = p.fold.match(ROUTE_DIST_PL_FROM_RE)) ||
            (m = p.fold.match(ROUTE_DIST_EN_FROM_RE)) ||
            (m = p.fold.match(ROUTE_DIST_BETWEEN_RE)) ||
            (m = p.fold.match(ROUTE_DIST_PL_BARE_RE)) ||
            (m = p.fold.match(ROUTE_DIST_EN_BARE_RE))) {
            return _buildRouteFromGroups(p, m, 'distance', travelMode);
        }

        return null;
    }

    /**
     * @param {{ orig: string, fold: string }} src
     * @param {boolean} priceAsk
     */
    function _parseQuoteSlots(src, priceAsk) {
        var orig = src.orig;
        var fold = src.fold;
        /** @type {string | null} */
        var targetCurrency = null;
        var m;

        // Opcjonalna waluta docelowa na początku („w zł 1 BTC”, „na EUR $AAPL”) — wyłącznie znane waluty z CUR_ALIAS
        if ((m = fold.match(/^((?:na|w|do|in|to)\s+([a-z€$£]+)\s+)(.+)$/))) {
            var leadCur = CUR_ALIAS[m[2]];
            if (leadCur) {
                targetCurrency = leadCur;
                orig = orig.slice(m[1].length).trim();
                fold = fold.slice(m[1].length).trim();
            }
        }
        // Opcjonalna waluta docelowa na końcu („akcje AAPL w zł”, „1 BTC na PLN”, „$AAPL w €”)
        if (!targetCurrency && (m = fold.match(/^(.+?)(\s+(?:na|w|do|in|to)\s+([a-z€$£]+))$/))) {
            var tailCur = _resolveCurrency(m[3]);
            if (tailCur) {
                targetCurrency = tailCur;
                orig = orig.slice(0, orig.length - m[2].length).trim();
                fold = fold.slice(0, fold.length - m[2].length).trim();
            }
        }

        // 1. Jawny ticker z $: „$AAPL”, „25 * $AAPL”, „$crowdstrike”
        if ((m = orig.match(/^(?:([\d.,]+)\s*(?:[*×x]\s*)?)?\$([A-Za-z][A-Za-z0-9.\-^]{0,14})$/))) {
            var qtyS = m[1] ? parseFloat(m[1].replace(',', '.')) : 1;
            var symS = _resolveTicker(m[2]);
            if (symS && isFinite(qtyS) && qtyS > 0) {
                var isCrS = !!CRYPTO_NAMES[symS];
                return {
                    kind: 'quote', asset: isCrS ? 'crypto' : 'stock', symbol: symS, qty: qtyS, targetCurrency: targetCurrency,
                    key: 'quote:' + (isCrS ? 'crypto:' : 'stock:') + symS,
                };
            }
        }

        // 2. Jawna komenda giełdowa: „25 akcji AAPL”, „akcje AAPL”, „cena akcji Apple”, „kurs akcji CDR.WA”, „giełda NVDA”, „stock apple”, „etf SPY”
        if ((m = fold.match(/^([\d.,]+)\s*(?:[*×x]\s*)?(?:akcj[aei]|shares?|stocks?)\s+(.+)$/))) {
            var qtyN = parseFloat(m[1].replace(',', '.'));
            var symN = _resolveTicker(m[2]);
            if (symN && isFinite(qtyN) && qtyN > 0) {
                var isCrN = !!CRYPTO_NAMES[symN];
                return {
                    kind: 'quote', asset: isCrN ? 'crypto' : 'stock', symbol: symN, qty: qtyN, targetCurrency: targetCurrency,
                    key: 'quote:' + (isCrN ? 'crypto:' : 'stock:') + symN,
                };
            }
        }
        if ((m = fold.match(/^(?:(?:kurs|cena|notowania)\s+akcji|akcj[ae]|gielda|notowania|stock|etf)\s+(.+)$/))) {
            var symA = _resolveTicker(m[1]);
            if (symA) {
                var isCrA = !!CRYPTO_NAMES[symA];
                return {
                    kind: 'quote', asset: isCrA ? 'crypto' : 'stock', symbol: symA, qty: 1, targetCurrency: targetCurrency,
                    key: 'quote:' + (isCrA ? 'crypto:' : 'stock:') + symA,
                };
            }
        }

        // 3. Krypto z ilością / walutą docelową / prefiksem „kurs” lub „cena” („1 BTC”, „0.5 ETH”, „cena BTC”, „kurs bitcoin”, „w zł 1 BTC”)
        if ((m = fold.match(/^(?:(kurs|cena|price)\s+)?(?:([\d.,]+)\s+)?([a-z]+)$/))) {
            var hasPrefixC = !!m[1];
            var qtyC = m[2] ? parseFloat(m[2].replace(',', '.')) : 1;
            var upC = m[3].toUpperCase();
            var symC = CRYPTO_NAMES[upC] ? upC : (CRYPTO_BY_NAME[m[3]] || null);
            var hasTriggerC = hasPrefixC || !!m[2] || !!targetCurrency || priceAsk;
            if (symC && hasTriggerC && isFinite(qtyC) && qtyC > 0) {
                return {
                    kind: 'quote', asset: 'crypto', symbol: symC, qty: qtyC, targetCurrency: targetCurrency,
                    key: 'quote:crypto:' + symC,
                };
            }
        }

        // 4. Gołe „cena <X>” / „kurs <X>” lub „ile kosztuje <X>” — WYŁĄCZNIE znane spółki z COMPANY_TICKERS i znane krypto
        var knownCand = null;
        var qtyK = 1;
        if ((m = fold.match(/^(?:kurs|cena|price)\s+(?:([\d.,]+)\s+)?(.+)$/))) {
            qtyK = m[1] ? parseFloat(m[1].replace(',', '.')) : 1;
            knownCand = m[2];
        } else if (priceAsk) {
            if ((m = fold.match(/^([\d.,]+)\s+(.+)$/))) {
                qtyK = parseFloat(m[1].replace(',', '.'));
                knownCand = m[2];
            } else {
                knownCand = fold;
            }
        }
        if (knownCand && isFinite(qtyK) && qtyK > 0) {
            var symK = _resolveKnownAsset(knownCand);
            if (symK) {
                var isCrK = !!CRYPTO_NAMES[symK];
                return {
                    kind: 'quote', asset: isCrK ? 'crypto' : 'stock', symbol: symK, qty: qtyK, targetCurrency: targetCurrency,
                    key: 'quote:' + (isCrK ? 'crypto:' : 'stock:') + symK,
                };
            }
        }

        return null;
    }

    /**
     * @param {{ orig: string, fold: string }} src
     * @param {boolean} [allowReversed]
     */
    function _parsePlaceTime(src, allowReversed) {
        var m;
        // Wariant prefiksowy — wymaga przyimka w|we|in, żeby „czas dojazdu” / „czas pracy” nigdy nie trafiały w geokoder
        if ((m = src.fold.match(/^((?:czas|(?:ktora|jaka)(?:\s+jest)?\s+godzina|teraz|time|now|what(?:'s|\s+is)?\s+(?:the\s+)?time(?:\s+is\s+it)?|what\s+time(?:\s+is\s+it)?)\s+(?:w|we|in)\s+)(.+)$/))) {
            var tailTz = src.orig.slice(m[1].length).trim();
            var tailFold = m[2].trim();
            if (tailTz && _isValidCity(tailTz) && !/\b(?:na|to|in)\b/.test(tailFold) && !PLACE_TIME_EXCLUDE[tailFold]) {
                var cityTz = _normCity(tailTz);
                if (cityTz.length >= 2) {
                    return { kind: 'placeTime', city: cityTz, key: 'geo:' + _fold(cityTz) };
                }
            }
        }
        // Odwrócony szyk bez przyimka: „Chamonix czas”, „Chamonix teraz” (z listą wykluczeń)
        if (allowReversed !== false && (m = src.fold.match(/^((?:(?:w|we|in)\s+)?)(.+?)(\s+(?:czas|teraz|time|now))$/))) {
            var candOrig = src.orig.slice(m[1].length, src.orig.length - m[3].length).trim();
            var candFold = m[2].trim();
            if (candOrig && candOrig.length <= 40 && _isValidCity(candOrig) && !/\s-\s/.test(candOrig)) {
                var words = candFold.split(/\s+/);
                if (words.length <= 4) {
                    var blocked = false;
                    for (var i = 0; i < words.length; i++) {
                        if (PLACE_TIME_EXCLUDE[words[i]]) { blocked = true; break; }
                    }
                    if (!blocked) {
                        var cityRev = _normCity(candOrig);
                        if (cityRev.length >= 2) {
                            return { kind: 'placeTime', city: cityRev, key: 'geo:' + _fold(cityRev) };
                        }
                    }
                }
            }
        }
        return null;
    }

    /**
     * @param {string} raw
     * @returns {any | null}
     */
    function parseOnlineQuery(raw) {
        var s = String(raw == null ? '' : raw).trim().replace(/[?!]+$/, '').trim();
        if (!s || s.length < 2) return null;
        var origPair = _makePair(s);
        var workPair = { orig: origPair.orig, fold: origPair.fold };
        var hadFiller = false;
        var priceAsk = false;
        var fm = workPair.fold.match(LEADING_FILLER_RE);
        if (fm) {
            hadFiller = true;
            priceAsk = !!fm[1];
            workPair.orig = workPair.orig.slice(fm[0].length).trim();
            workPair.fold = workPair.fold.slice(fm[0].length).trim();
        }

        var res = null;
        if (workPair.orig.length >= 2) {
            res = _parseWeatherSlots(workPair) ||
                _parseRouteSlots(workPair) ||
                _parseQuoteSlots(workPair, priceAsk) ||
                _parsePlaceTime(workPair, true);
        }
        if (!res && hadFiller) {
            // Tylko prefiksowy placeTime potrzebuje pełnej formy z wypełniaczem („jaka jest godzina w X”, „what is the time in X”)
            res = _parsePlaceTime(origPair, false);
        }
        return res;
    }

    // ── Formatowanie wyników z cache'a ─────────────────────────────────────────────
    function _convertCurrency(amount, fromCur, toCur, fxRates) {
        if (!toCur || fromCur === toCur) return { value: amount, currency: fromCur, converted: false };
        var rates = fxRates || {};
        var rFrom = fromCur === 'PLN' ? 1 : rates[fromCur];
        var rTo = toCur === 'PLN' ? 1 : rates[toCur];
        if (!(rFrom > 0) || !(rTo > 0)) return null;
        return { value: amount * rFrom / rTo, currency: toCur, converted: true };
    }

    function _toTempUnit(tempC, unit) {
        return unit === 'F' ? (tempC * 9 / 5 + 32) : tempC;
    }

    function _formatQueryResult(q, data, ts, fresh, fxRates) {
        var upd = _fmtTimeHm(ts) + (fresh ? '' : ' · odświeżam…');
        if (q.kind === 'weather') {
            var tempC = data.tempC;
            var feelsC = data.feelsC != null ? data.feelsC : tempC;
            var desc = WMO_PL[data.code] || 'Pogoda';
            var labelPrefix = data.place;
            var isFeels = !!(q.feels || q.mode === 'feels');
            var outUnit = q.unit === 'F' ? '°F' : '°C';

            if (q.mode === 'tomorrow' || q.mode === 'day') {
                var dayIdx = q.mode === 'tomorrow' ? 1 : (typeof q.dayOffset === 'number' ? q.dayOffset : 1);
                var dPt = (data.daily && data.daily[dayIdx]) || (dayIdx === 1 ? data.tomorrow : null);
                if (dPt) {
                    var hasDayFeels = dPt.feelsMinC != null && dPt.feelsMaxC != null;
                    var useDayFeels = isFeels && hasDayFeels;
                    var rawMin = useDayFeels ? dPt.feelsMinC : dPt.minC;
                    var rawMax = useDayFeels ? dPt.feelsMaxC : dPt.maxC;
                    var uMin = _toTempUnit(rawMin, q.unit);
                    var uMax = _toTempUnit(rawMax, q.unit);
                    var dDay = WMO_PL[dPt.code] || 'Prognoza';
                    var titleDay = 'Pogoda jutro · ' + data.place;
                    if (q.mode === 'day' && q.dayLabel) {
                        if (q.dayLabel === 'pojutrze' || /^za\s+\d+/.test(q.dayLabel)) {
                            titleDay = 'Pogoda ' + q.dayLabel + ' · ' + data.place;
                        } else {
                            titleDay = 'Pogoda (' + q.dayLabel + ') · ' + data.place;
                        }
                    }
                    var dayRows = [
                        ['Zakres temp.', _fmtPl(_toTempUnit(dPt.minC, q.unit), 1) + ' ' + outUnit + ' – ' + _fmtPl(_toTempUnit(dPt.maxC, q.unit), 1) + ' ' + outUnit],
                    ];
                    if (hasDayFeels) {
                        dayRows.push(['Odczuwalna', _fmtPl(_toTempUnit(dPt.feelsMinC, q.unit), 1) + ' ' + outUnit + ' – ' + _fmtPl(_toTempUnit(dPt.feelsMaxC, q.unit), 1) + ' ' + outUnit]);
                    }
                    dayRows.push(['Warunki', dDay]);
                    dayRows.push(['Źródło', 'Open-Meteo · ' + upd]);
                    var dayText = _fmtPl(uMin, 0) + '…' + _fmtPl(uMax, 0) + ' ' + outUnit +
                        (useDayFeels ? ' (odczuwalna) · ' : ' · ') + dDay;
                    return {
                        value: Math.round(uMax * 10) / 10, unit: outUnit, kind: 'online', exact: false,
                        text: dayText,
                        explain: {
                            title: titleDay,
                            textRows: dayRows,
                        },
                    };
                }
            }
            if (q.mode === 'hours' && data.hourly && data.hourly[q.hours]) {
                var hPt = data.hourly[q.hours];
                var useHrFeels = isFeels && hPt.feelsC != null;
                var rawH = useHrFeels ? hPt.feelsC : hPt.tempC;
                var outH = _toTempUnit(rawH, q.unit);
                var dHr = WMO_PL[hPt.code] || 'Prognoza';
                var hrRows = [
                    ['Temperatura', _fmtPl(_toTempUnit(hPt.tempC, q.unit), 1) + ' ' + outUnit],
                ];
                if (hPt.feelsC != null) {
                    hrRows.push(['Odczuwalna', _fmtPl(_toTempUnit(hPt.feelsC, q.unit), 1) + ' ' + outUnit]);
                }
                hrRows.push(['Warunki', dHr]);
                hrRows.push(['Źródło', 'Open-Meteo · ' + upd]);
                return {
                    value: Math.round(outH * 10) / 10, unit: outUnit, kind: 'online', exact: false,
                    text: _fmtPl(outH, 1) + ' ' + outUnit + (useHrFeels ? ' (odczuwalna) · ' : ' · ') + dHr,
                    explain: {
                        title: 'Za ' + q.hours + ' h · ' + data.place,
                        textRows: hrRows,
                    },
                };
            }
            var mainC = isFeels ? feelsC : tempC;
            var outVal = _toTempUnit(mainC, q.unit);
            var outText = isFeels
                ? (_fmtPl(outVal, 1) + ' ' + outUnit + ' (odczuwalna)')
                : (q.unit === 'F' ? (_fmtPl(outVal, 1) + ' °F') : (_fmtPl(outVal, 1) + ' °C · ' + desc));
            var feelsExplain = q.unit === 'F'
                ? (_fmtPl(_toTempUnit(feelsC, 'F'), 1) + ' °F (' + _fmtPl(feelsC, 1) + ' °C)')
                : (_fmtPl(feelsC, 1) + ' °C');
            return {
                value: Math.round(outVal * 10) / 10, unit: outUnit, kind: 'online', exact: false,
                text: outText,
                explain: {
                    title: 'Pogoda · ' + labelPrefix,
                    textRows: [
                        ['Temperatura', _fmtPl(tempC, 1) + ' °C (' + _fmtPl(tempC * 9 / 5 + 32, 1) + ' °F)'],
                        ['Odczuwalna', feelsExplain],
                        ['Wiatr / wilg.', _fmtPl(data.windKmh || 0, 0) + ' km/h · ' + Math.round(data.humidity || 0) + '%'],
                        ['Źródło', 'Open-Meteo · ' + upd],
                    ],
                },
            };
        }

        if (q.kind === 'route') {
            var modePl = q.mode === 'cycling' ? 'Rowerem' : (q.mode === 'foot' ? 'Pieszo' : 'Autem');
            var km = data.roadKm != null ? data.roadKm : data.straightKm;
            if (q.sub === 'distance') {
                var rowsD = [
                    ['W linii prostej', _fmtPl(data.straightKm, 1) + ' km'],
                ];
                if (data.roadKm != null) rowsD.unshift(['Drogą (' + modePl.toLowerCase() + ')', _fmtPl(data.roadKm, 1) + ' km (' + _fmtDurMin(data.durationMin) + ')']);
                rowsD.push(['Źródło', (data.roadKm != null ? 'OSRM + Open-Meteo' : 'Open-Meteo') + ' · ' + upd]);
                return {
                    value: Math.round(km * 10) / 10, unit: 'km', kind: 'online', exact: false,
                    text: _fmtPl(km, km >= 100 ? 0 : 1) + ' km' + (data.roadKm == null ? ' (w linii prostej)' : ''),
                    explain: { title: data.fromName + ' → ' + data.toName, textRows: rowsD },
                };
            }
            var durTxt = data.durationMin != null
                ? (_fmtDurMin(data.durationMin) + ' (' + _fmtPl(data.roadKm, 0) + ' km)')
                : (_fmtPl(data.straightKm, 0) + ' km (brak trasy drogowej)');
            return {
                value: data.durationMin != null ? Math.round(data.durationMin) : null,
                unit: data.durationMin != null ? 'min' : 'km',
                kind: 'online', exact: false,
                text: durTxt,
                explain: {
                    title: modePl + ' · ' + data.fromName + ' → ' + data.toName,
                    textRows: [
                        ['Czas przejazdu', data.durationMin != null ? _fmtDurMin(data.durationMin) : 'niedostępny'],
                        ['Dystans drogowy', data.roadKm != null ? _fmtPl(data.roadKm, 1) + ' km' : '—'],
                        ['W linii prostej', _fmtPl(data.straightKm, 1) + ' km'],
                        ['Źródło', 'OSRM + Open-Meteo · ' + upd],
                    ],
                },
            };
        }

        if (q.kind === 'quote') {
            var totalNative = data.price * q.qty;
            var conv = _convertCurrency(totalNative, data.currency, q.targetCurrency, fxRates);
            if (q.targetCurrency && !conv) {
                return { pendingFx: true };
            }
            var finalVal = conv ? conv.value : totalNative;
            var finalCur = conv ? conv.currency : data.currency;
            var sym = CUR_SYM[finalCur] || finalCur;
            var valStr = _fmtPl(finalVal, 2, 2) + ' ' + sym;
            var chgStr = typeof data.changePct === 'number' && isFinite(data.changePct)
                ? ((data.changePct >= 0 ? '+' : '') + _fmtPl(data.changePct, 2, 2) + '%')
                : null;
            var mainTxt = (q.qty === 1 && !q.targetCurrency && chgStr)
                ? (valStr + ' (' + chgStr + ')')
                : valStr;
            var rowsQ = [
                ['Kurs 1 szt.', _fmtPl(data.price, 2, 2) + ' ' + (CUR_SYM[data.currency] || data.currency)],
            ];
            if (chgStr) rowsQ.push(['Zmiana dzienna', chgStr]);
            if (q.qty !== 1) rowsQ.push(['Ilość', _fmtPl(q.qty, 6) + ' × ' + data.symbol]);
            rowsQ.push(['Źródło', (data.source || 'Yahoo Finance') + ' · ' + upd]);
            return {
                value: Math.round(finalVal * 100) / 100,
                unit: sym,
                kind: 'money',
                exact: false,
                text: mainTxt,
                explain: {
                    title: (data.name || data.symbol) + ' (' + data.symbol + ')',
                    textRows: rowsQ,
                },
            };
        }

        if (q.kind === 'placeTime') {
            var tz = data.tz && data.tz !== 'auto' ? data.tz : null;
            if (!tz) return null;
            var now = new Date();
            var hhmm = new Intl.DateTimeFormat('pl-PL', { timeZone: tz, hour: '2-digit', minute: '2-digit', hour12: false }).format(now);
            var localDay = new Intl.DateTimeFormat('en-CA', { year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);
            var remoteDay = new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);
            var dayTag = remoteDay > localDay ? ', jutro' : (remoteDay < localDay ? ', wczoraj' : '');
            return {
                value: null, unit: null, kind: 'clock', exact: true,
                text: hhmm + ' (' + data.shortName + dayTag + ')',
                explain: {
                    title: 'Czas lokalny · ' + data.name,
                    textRows: [
                        ['Strefa IANA', tz],
                        ['Źródło', 'Open-Meteo · ' + upd],
                    ],
                },
            };
        }

        return null;
    }

    // ── Pobieranie z sieci (tylko na żądanie) ──────────────────────────────────────
    /**
     * @param {string} city
     * @param {AbortController | null} [extCtrl]
     */
    function _geocodeCity(city, extCtrl) {
        var gKey = 'geo:' + _fold(city);
        var hit = _getCache(gKey, 'geo');
        if (hit) return Promise.resolve(hit.data);
        var url = 'https://geocoding-api.open-meteo.com/v1/search?name=' +
            encodeURIComponent(city) + '&count=1&language=pl&format=json';
        return _fetchJson(url, extCtrl).then(function (json) {
            var r = json && json.results && json.results[0];
            if (!r) throw new Error('Nie znaleziono miejscowości: ' + city);
            var place = {
                name: r.name + (r.country_code ? ', ' + r.country_code : ''),
                shortName: r.name,
                lat: r.latitude,
                lon: r.longitude,
                tz: r.timezone || 'auto',
            };
            _setCache(gKey, 'geo', place);
            return place;
        });
    }

    /**
     * @param {any} q
     * @param {AbortController | null} [extCtrl]
     */
    function _fetchWeather(q, extCtrl) {
        return _geocodeCity(q.city, extCtrl).then(function (place) {
            var url = 'https://api.open-meteo.com/v1/forecast?latitude=' + place.lat +
                '&longitude=' + place.lon +
                '&current=temperature_2m,apparent_temperature,relative_humidity_2m,wind_speed_10m,weather_code' +
                '&hourly=temperature_2m,apparent_temperature,weather_code&forecast_days=7' +
                '&daily=temperature_2m_max,temperature_2m_min,apparent_temperature_max,apparent_temperature_min,weather_code&timezone=auto';
            return _fetchJson(url, extCtrl).then(function (w) {
                var cur = w && w.current;
                if (!cur) throw new Error('Brak danych pogodowych');
                /** @type {Array<{ date: string, minC: number, maxC: number, feelsMinC: number | null, feelsMaxC: number | null, code: number }>} */
                var daily = [];
                if (w.daily && w.daily.temperature_2m_max && w.daily.temperature_2m_min) {
                    var dLen = Math.min(7, w.daily.temperature_2m_max.length);
                    for (var di = 0; di < dLen; di++) {
                        daily.push({
                            date: (w.daily.time && w.daily.time[di]) ? String(w.daily.time[di]) : '',
                            minC: w.daily.temperature_2m_min[di],
                            maxC: w.daily.temperature_2m_max[di],
                            feelsMinC: (w.daily.apparent_temperature_min && w.daily.apparent_temperature_min[di] != null)
                                ? w.daily.apparent_temperature_min[di] : null,
                            feelsMaxC: (w.daily.apparent_temperature_max && w.daily.apparent_temperature_max[di] != null)
                                ? w.daily.apparent_temperature_max[di] : null,
                            code: w.daily.weather_code ? w.daily.weather_code[di] : 0,
                        });
                    }
                }
                var tomorrow = daily.length > 1 ? daily[1] : null;
                /** @type {Record<number, { tempC: number, feelsC: number | null, code: number }>} */
                var hourly = {};
                if (w.hourly && w.hourly.time && w.hourly.temperature_2m) {
                    var nowIso = cur.time ? String(cur.time).slice(0, 13) : '';
                    var idx0 = 0;
                    for (var i = 0; i < w.hourly.time.length; i++) {
                        if (String(w.hourly.time[i]).slice(0, 13) >= nowIso) { idx0 = i; break; }
                    }
                    for (var h = 1; h <= 48 && idx0 + h < w.hourly.time.length; h++) {
                        hourly[h] = {
                            tempC: w.hourly.temperature_2m[idx0 + h],
                            feelsC: (w.hourly.apparent_temperature && w.hourly.apparent_temperature[idx0 + h] != null)
                                ? w.hourly.apparent_temperature[idx0 + h] : null,
                            code: w.hourly.weather_code ? w.hourly.weather_code[idx0 + h] : 0,
                        };
                    }
                }
                var data = {
                    place: place.name,
                    tempC: cur.temperature_2m,
                    feelsC: cur.apparent_temperature,
                    humidity: cur.relative_humidity_2m,
                    windKmh: cur.wind_speed_10m,
                    code: cur.weather_code,
                    tomorrow: tomorrow,
                    daily: daily,
                    hourly: hourly,
                };
                _setCache(q.key, 'weather', data);
                return data;
            });
        });
    }

    /**
     * @param {any} q
     * @param {AbortController | null} [extCtrl]
     */
    function _fetchRoute(q, extCtrl) {
        return Promise.all([_geocodeCity(q.from, extCtrl), _geocodeCity(q.to, extCtrl)]).then(function (pair) {
            var a = pair[0], b = pair[1];
            var straightKm = _haversineKm(a.lat, a.lon, b.lat, b.lon);
            var profile = q.mode === 'cycling' ? 'cycling' : (q.mode === 'foot' ? 'foot' : 'driving');
            var url = 'https://router.project-osrm.org/route/v1/' + profile + '/' +
                a.lon + ',' + a.lat + ';' + b.lon + ',' + b.lat + '?overview=false';
            return _fetchJson(url, extCtrl).then(function (r) {
                var rt = r && r.routes && r.routes[0];
                var data = {
                    fromName: a.shortName,
                    toName: b.shortName,
                    straightKm: straightKm,
                    roadKm: rt ? rt.distance / 1000 : null,
                    durationMin: rt ? rt.duration / 60 : null,
                };
                _setCache(q.key, 'route', data);
                return data;
            }).catch(function (err) {
                if ((err && err.name === 'AbortError') || (extCtrl && extCtrl.signal && extCtrl.signal.aborted)) {
                    throw err;
                }
                // OSRM niedostępny albo brak połączenia drogowego (np. przez ocean) — oddaj linię prostą
                var data = {
                    fromName: a.shortName,
                    toName: b.shortName,
                    straightKm: straightKm,
                    roadKm: null,
                    durationMin: null,
                };
                _setCache(q.key, 'route', data);
                return data;
            });
        });
    }

    /**
     * @param {any} q
     * @param {AbortController | null} [extCtrl]
     */
    function _fetchQuote(q, extCtrl) {
        if (q.asset === 'crypto') {
            var urlC = 'https://api.coinbase.com/v2/prices/' + encodeURIComponent(q.symbol) + '-USD/spot';
            return _fetchJson(urlC, extCtrl).then(function (json) {
                var amt = json && json.data && parseFloat(json.data.amount);
                if (!isFinite(amt)) throw new Error('Nie znaleziono kryptowaluty: ' + q.symbol);
                var data = {
                    symbol: q.symbol,
                    name: CRYPTO_NAMES[q.symbol] || q.symbol,
                    price: amt,
                    currency: 'USD',
                    changePct: null,
                    source: 'Coinbase',
                };
                _setCache(q.key, 'quote', data);
                return data;
            });
        }
        var urlS = '/api/quote?symbol=' + encodeURIComponent(q.symbol);
        return _fetchJson(urlS, extCtrl).then(function (json) {
            if (!json || typeof json.price !== 'number') throw new Error('Nie znaleziono spółki: ' + q.symbol);
            var data = {
                symbol: json.symbol || q.symbol,
                name: json.name || q.symbol,
                price: json.price,
                currency: json.currency || 'USD',
                changePct: json.changePct,
                source: 'Yahoo Finance',
            };
            _setCache(q.key, 'quote', data);
            return data;
        });
    }

    function _labelFor(q) {
        if (q.kind === 'weather') return 'Pogoda';
        if (q.kind === 'route') return q.sub === 'distance' ? 'Odległość' : 'Trasa';
        if (q.kind === 'placeTime') return 'Czas lokalny';
        return q.asset === 'crypto' ? 'Krypto' : 'Giełda';
    }

    function _isErrorActive(prevErr) {
        if (!prevErr) return false;
        var ttl = prevErr.retryMs != null ? prevErr.retryMs : RETRY_MS;
        return (Date.now() - prevErr.ts) < ttl;
    }

    /**
     * Synchroniczne sprawdzenie dla evalCalcExpression / liveEval.
     * @param {string} raw
     * @param {{ enabled?: boolean, fxRates?: Record<string, number> }} [ctx]
     */
    function resolveSync(raw, ctx) {
        var q = parseOnlineQuery(raw);
        if (!q) return null;
        var enabled = !(ctx && ctx.enabled === false);
        var label = _labelFor(q);
        if (!enabled) {
            return {
                value: null, unit: null, kind: 'online', error: 'online-disabled',
                text: label + ': włącz zapytania online w ustawieniach',
            };
        }
        var cacheType = q.kind === 'placeTime' ? 'geo' : q.kind;
        var hit = _getCache(q.key, cacheType);
        if (hit) {
            var res = _formatQueryResult(q, hit.data, hit.ts, hit.fresh, ctx && ctx.fxRates);
            if (res && !res.pendingFx && !hit.fresh && _isOnline()) {
                res._staleOnline = q;
            }
            return res;
        }
        if (!_isOnline()) {
            return {
                value: null, unit: null, kind: 'online', error: 'offline',
                text: label + ': brak połączenia (offline)',
            };
        }
        var prevErr = _errors[q.key];
        if (_isErrorActive(prevErr)) {
            return {
                value: null, unit: null, kind: 'online', error: 'fetch-error',
                text: label + ': ' + prevErr.msg,
            };
        }
        return {
            value: null, unit: null, kind: 'online',
            pendingOnline: true,
            onlineQuery: q,
            onlineLabel: label,
        };
    }

    /**
     * Pobiera dane online dla q (z deduplikacją in-flight, AbortControllerem i anty-pętlą).
     * @param {any} q
     * @param {() => void} [onDone]
     */
    function fetchQuery(q, onDone) {
        if (!q || !q.key) return;
        if (!_isOnline()) {
            _errors[q.key] = { msg: 'brak połączenia (offline)', ts: Date.now(), retryMs: RETRY_MS };
            if (onDone) onDone();
            return;
        }
        if (_inflight[q.key]) return;
        if (_isErrorActive(_errors[q.key])) return;

        var ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
        if (ctrl) _controllers[q.key] = ctrl;

        var job;
        if (q.kind === 'weather') job = _fetchWeather(q, ctrl);
        else if (q.kind === 'route') job = _fetchRoute(q, ctrl);
        else if (q.kind === 'quote') job = _fetchQuote(q, ctrl);
        else if (q.kind === 'placeTime') job = _geocodeCity(q.city, ctrl);
        else {
            if (ctrl && _controllers[q.key] === ctrl) delete _controllers[q.key];
            return;
        }

        _inflight[q.key] = job;
        var aborted = false;
        job.catch(function (err) {
            if ((err && err.name === 'AbortError') || (ctrl && ctrl.signal && ctrl.signal.aborted)) {
                aborted = true;
                return;
            }
            var msg = (err && err.message) ? String(err.message) : 'brak odpowiedzi';
            var retryMs = RETRY_MS;
            if ((err && err.name === 'TimeoutError') || /abort|timeout/i.test(msg)) {
                msg = 'przekroczono czas odpowiedzi';
            } else if (/Nie znaleziono/i.test(msg)) {
                retryMs = RETRY_NOT_FOUND_MS;
            } else if (/HTTP 404|not found/i.test(msg)) {
                msg = 'nie znaleziono';
                retryMs = RETRY_NOT_FOUND_MS;
            } else if (/failed to fetch|network|load failed/i.test(msg)) {
                msg = 'brak połączenia';
            }
            _errors[q.key] = { msg: msg, ts: Date.now(), retryMs: retryMs };
        }).finally(function () {
            if (_inflight[q.key] === job) delete _inflight[q.key];
            if (ctrl && _controllers[q.key] === ctrl) delete _controllers[q.key];
            var wasAborted = aborted || !!(ctrl && ctrl.signal && ctrl.signal.aborted);
            if (!wasAborted && onDone) onDone();
        });
    }

    function clearCache() {
        abortPending(null);
        _cache = {};
        _errors = {};
        try { if (typeof localStorage !== 'undefined') localStorage.removeItem(STORAGE_KEY); } catch (_e) {}
    }

    var API = {
        parseOnlineQuery: parseOnlineQuery,
        resolveSync: resolveSync,
        fetchQuery: fetchQuery,
        abortPending: abortPending,
        clearCache: clearCache,
        _setCacheForTests: _setCache,
        _formatQueryResult: _formatQueryResult,
        _haversineKm: _haversineKm,
    };

    if (typeof window !== 'undefined') window.MATM0_ONLINE = API;
    if (typeof self !== 'undefined') self.MATM0_ONLINE = API;
    if (typeof module !== 'undefined' && module.exports) module.exports = API;
})();
