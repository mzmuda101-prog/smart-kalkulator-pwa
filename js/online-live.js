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
        pln: 'PLN', 'zł': 'PLN', zl: 'PLN', zloty: 'PLN', zlotych: 'PLN',
        usd: 'USD', '$': 'USD', dolar: 'USD', dolary: 'USD',
        eur: 'EUR', '€': 'EUR', euro: 'EUR',
        gbp: 'GBP', '£': 'GBP',
        chf: 'CHF',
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

    // Mapowanie najczęstszych polskich odmian miast w miejscowniku/dopełniaczu na mianownik dla geokodera
    /** @type {Record<string, string>} */
    var PL_CITY_NOM = {
        warszawie: 'Warszawa', warszawy: 'Warszawa',
        krakowie: 'Kraków', krakowa: 'Kraków',
        gdansku: 'Gdańsk', gdanska: 'Gdańsk',
        wroclawiu: 'Wrocław', wroclawia: 'Wrocław',
        poznaniu: 'Poznań', poznania: 'Poznań',
        lodzi: 'Łódź',
        szczecinie: 'Szczecin', szczecina: 'Szczecin',
        katowicach: 'Katowice', katowic: 'Katowice',
        lublinie: 'Lublin', lublina: 'Lublin',
        bydgoszczy: 'Bydgoszcz', bialymstoku: 'Białystok', bialegostoku: 'Białystok',
        gdyni: 'Gdynia', sopocie: 'Sopot', sopotu: 'Sopot', toruniu: 'Toruń', torunia: 'Toruń',
        rzeszowie: 'Rzeszów', rzeszowa: 'Rzeszów', zakopanem: 'Zakopane', zakopanego: 'Zakopane',
        paryzu: 'Paris', paryza: 'Paris',
        londynie: 'London', londynu: 'London',
        berlinie: 'Berlin', berlina: 'Berlin',
        rzymie: 'Rome', rzymu: 'Rome',
        madrycie: 'Madrid', madrytu: 'Madrid',
        barcelonie: 'Barcelona', barcelony: 'Barcelona',
        wiedniu: 'Vienna', wiednia: 'Vienna',
        pradze: 'Prague', pragi: 'Prague',
        amsterdamie: 'Amsterdam', amsterdamu: 'Amsterdam',
        zurychu: 'Zurich', zurycha: 'Zurich',
        monachium: 'Munich', mediolanie: 'Milan',
        'nowym jorku': 'New York', 'nowego jorku': 'New York',
        tokio: 'Tokyo', dubaju: 'Dubai', lizbonie: 'Lisbon', atenach: 'Athens',
        sztokholmie: 'Stockholm', kopenhadze: 'Copenhagen', dublinie: 'Dublin',
    };

    function _fold(s) {
        var F = (typeof window !== 'undefined' && window.MATM0_PL_FOLD) ||
            (typeof self !== 'undefined' && self.MATM0_PL_FOLD);
        if (F && typeof F.plFold === 'function') return F.plFold(s);
        return String(s == null ? '' : s).toLowerCase()
            .replace(/ą/g, 'a').replace(/ć/g, 'c').replace(/ę/g, 'e').replace(/ł/g, 'l')
            .replace(/ń/g, 'n').replace(/ó/g, 'o').replace(/ś/g, 's').replace(/ź/g, 'z').replace(/ż/g, 'z');
    }
    function _normCity(name) {
        var clean = String(name || '').trim().replace(/[?.!,]+$/, '').trim();
        var folded = _fold(clean).replace(/\s+/g, ' ');
        return PL_CITY_NOM[folded] || clean;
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
    /** @type {Record<string, { msg: string, ts: number }>} */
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
    function _fetchJson(url) {
        var ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
        var timer = ctrl ? setTimeout(function () { ctrl.abort(); }, FETCH_TIMEOUT_MS) : null;
        return fetch(url, ctrl ? { signal: ctrl.signal } : undefined).then(function (r) {
            if (!r.ok) throw new Error('HTTP ' + r.status);
            return r.json();
        }).finally(function () {
            if (timer) clearTimeout(timer);
        });
    }

    // ── Parser zapytań online (deterministyczny, zero fałszywych trafień) ──────────
    function _resolveTicker(raw) {
        var s = String(raw || '').trim();
        if (!s) return null;
        var low = _fold(s).replace(/\s+/g, ' ');
        if (COMPANY_TICKERS[low]) return COMPANY_TICKERS[low];
        var up = s.toUpperCase();
        if (/^[A-Z0-9.\-^=]{1,12}$/.test(up) && /[A-Z]/.test(up)) return up;
        return null;
    }
    function _resolveCurrency(raw) {
        if (!raw) return null;
        var low = _fold(raw).trim();
        return CUR_ALIAS[low] || (/^[a-z]{3}$/.test(low) ? low.toUpperCase() : null);
    }

    /**
     * @param {string} raw
     * @returns {any | null}
     */
    function parseOnlineQuery(raw) {
        var s = String(raw == null ? '' : raw).trim();
        if (!s || s.length < 2) return null;
        var low = _fold(s).replace(/\s+/g, ' ');
        var m;

        // ── 1. POGODA ──────────────────────────────────────────────────────────────
        // „temperatura w Paryżu na F”, „temperature in Paris in F”
        if ((m = s.match(/^(?:temperatura|temperature|temp)\s+(?:w|in)\s+(.+?)\s+(?:na|w|do|in|to)\s+°?(c|f|celsjus\w*|fahrenheit\w*)\s*$/i))) {
            var cityT = _normCity(m[1]);
            if (cityT.length >= 2) {
                var unitT = m[2].charAt(0).toLowerCase() === 'f' ? 'F' : 'C';
                return { kind: 'weather', mode: 'current', city: cityT, unit: unitT, key: 'weather:' + _fold(cityT) };
            }
        }
        // „odczuwalna w Warszawie”, „London feels like”
        if ((m = s.match(/^(?:temperatura\s+)?(?:odczuwalna)\s+(?:w\s+)?(.+)$/i)) ||
            (m = s.match(/^(.+?)\s+feels\s+like$/i))) {
            var cityF = _normCity(m[1]);
            if (cityF.length >= 2 && !/\d/.test(cityF)) {
                return { kind: 'weather', mode: 'feels', city: cityF, unit: 'C', key: 'weather:' + _fold(cityF) };
            }
        }
        // „pogoda za N godzin w Paryżu” / „weather in N hours in Paris”
        if ((m = low.match(/^(?:pogoda|weather)\s+(?:za|in)\s+(\d{1,2})\s*(?:h|godz[a-z]*|hours?)\s+(?:w|in)\s+(.+)$/))) {
            var hrs = +m[1];
            var cityH = _normCity(s.slice(s.length - m[2].length));
            if (hrs >= 1 && hrs <= 48 && cityH.length >= 2) {
                return { kind: 'weather', mode: 'hours', hours: hrs, city: cityH, unit: 'C', key: 'weather:' + _fold(cityH) };
            }
        }
        // „pogoda jutro w Paryżu” / „pogoda w Paryżu jutro” / „weather tomorrow in Paris”
        if ((m = low.match(/^(?:pogoda|weather)\s+(?:jutro|tomorrow)\s+(?:w|in)\s+(.+)$/)) ||
            (m = low.match(/^(?:pogoda|weather)\s+(?:w|in)\s+(.+?)\s+(?:jutro|tomorrow)$/))) {
            var cityTom = _normCity(m[1]);
            if (cityTom.length >= 2) {
                return { kind: 'weather', mode: 'tomorrow', city: cityTom, unit: 'C', key: 'weather:' + _fold(cityTom) };
            }
        }
        // „pogoda w Paryżu” / „pogoda Gdańsk” / „weather in Paris” / „weather Paris”
        if ((m = low.match(/^(?:pogoda|weather)\s+(?:(?:w|in)\s+)?(.+)$/))) {
            var tailW = s.slice(s.search(/\s/) + 1).replace(/^(?:w|in)\s+/i, '').trim();
            if (tailW && !/^(?:jutro|tomorrow|za|in)$/i.test(tailW)) {
                var cityW = _normCity(tailW);
                if (cityW.length >= 2 && !/^\d/.test(cityW)) {
                    return { kind: 'weather', mode: 'current', city: cityW, unit: 'C', key: 'weather:' + _fold(cityW) };
                }
            }
        }

        // ── 2. ODLEGŁOŚĆ I CZAS DOJAZDU ────────────────────────────────────────────
        // „czas dojazdu z Gdańska do Krakowa autem/rowerem/pieszo”, „dojazd z A do B”
        if ((m = low.match(/^(?:czas\s+dojazdu|dojazd|trasa|czas\s+podrozy|travel\s+time|time)\s+(?:z|ze|od|from)\s+(.+?)\s+(?:do|to)\s+(.+)$/))) {
            var fromR = m[1].trim(), toR = m[2].trim();
            var travelMode = 'driving';
            var modeRe = /\s+(?:autem|samochodem|by\s+car|driving|car|rowerem|na\s+rowerze|by\s+bike|cycling|bike|pieszo|piechota|walking|on\s+foot|foot)$/;
            var mm = toR.match(modeRe);
            if (mm) {
                var mw = mm[0].trim();
                if (/rower|bike|cycl/.test(mw)) travelMode = 'cycling';
                else if (/piesz|piech|walk|foot/.test(mw)) travelMode = 'foot';
                toR = toR.slice(0, toR.length - mm[0].length).trim();
            }
            // Dla ogólnego „time from A to B” wymagamy wyraźnego środka transportu, żeby nie kolidować ze strefami/zegarem
            var isGenericTime = /^time\s+from\s/.test(low);
            if ((!isGenericTime || mm) && fromR.length >= 2 && toR.length >= 2 && !/^\d/.test(fromR) && !/^\d/.test(toR)) {
                var cFrom = _normCity(fromR), cTo = _normCity(toR);
                return {
                    kind: 'route', sub: 'time', mode: travelMode, from: cFrom, to: cTo,
                    key: 'route:' + travelMode + ':' + _fold(cFrom) + '>' + _fold(cTo),
                };
            }
        }
        // „odległość z Warszawy do Berlina” / „distance from Chamonix to Paris”
        if ((m = low.match(/^(?:odleglosc|dystans|distance)\s+(?:(?:z|ze|od|miedzy|pomiedzy|from|between)\s+)?(.+?)\s+(?:do|to|a|and|-)\s+(.+)$/))) {
            var dFrom = _normCity(m[1]), dTo = _normCity(m[2]);
            if (dFrom.length >= 2 && dTo.length >= 2 && !/^\d/.test(dFrom) && !/^\d/.test(dTo)) {
                return {
                    kind: 'route', sub: 'distance', mode: 'driving', from: dFrom, to: dTo,
                    key: 'route:driving:' + _fold(dFrom) + '>' + _fold(dTo),
                };
            }
        }

        // ── 3. AKCJE / ETF / KRYPTO ────────────────────────────────────────────────
        // „25 * $AAPL w PLN”, „$AAPL na PLN”, „$AAPL”, „$crowdstrike”
        if ((m = s.match(/^(?:([\d.,]+)\s*[*×x]\s*)?\$([A-Za-z][A-Za-z0-9.\-^]{0,14})(?:\s+(?:na|w|do|in|to)\s+([A-Za-z€$£zł]+))?\s*$/i))) {
            var qtyS = m[1] ? parseFloat(m[1].replace(',', '.')) : 1;
            var symS = _resolveTicker(m[2]);
            var curS = m[3] ? _resolveCurrency(m[3]) : null;
            if (symS && isFinite(qtyS) && qtyS > 0) {
                var isCrS = !!CRYPTO_NAMES[symS];
                return {
                    kind: 'quote', asset: isCrS ? 'crypto' : 'stock', symbol: symS, qty: qtyS, targetCurrency: curS,
                    key: 'quote:' + (isCrS ? 'crypto:' : 'stock:') + symS,
                };
            }
        }
        // „akcje AAPL”, „kurs akcji CDR.WA”, „giełda NVDA”, „stock apple”, „stock AAPL in EUR”
        if ((m = low.match(/^(?:akcje|kurs\s+akcji|gielda|notowania|stock|etf)\s+(.+?)(?:\s+(?:na|w|do|in|to)\s+([a-z]+))?\s*$/))) {
            var symA = _resolveTicker(m[1]);
            var curA = m[2] ? _resolveCurrency(m[2]) : null;
            if (symA) {
                var isCrA = !!CRYPTO_NAMES[symA];
                return {
                    kind: 'quote', asset: isCrA ? 'crypto' : 'stock', symbol: symA, qty: 1, targetCurrency: curA,
                    key: 'quote:' + (isCrA ? 'crypto:' : 'stock:') + symA,
                };
            }
        }
        // „kurs BTC”, „1 BTC na PLN”, „0.5 ETH in USD”, „2 BTC”
        if ((m = s.match(/^(?:kurs\s+)?(?:([\d.,]+)\s+)?(BTC|ETH|SOL|ADA|XRP|DOGE|LTC|BNB|USDT|USDC|DOT|AVAX|LINK|TON)(?:\s+(?:na|w|do|in|to)\s+([A-Za-z€$£zł]+))?\s*$/i))) {
            var hasPrefixOrTarget = /^kurs\s/i.test(s) || !!m[1] || !!m[3];
            var qtyC = m[1] ? parseFloat(m[1].replace(',', '.')) : 1;
            var symC = m[2].toUpperCase();
            var curC = m[3] ? _resolveCurrency(m[3]) : null;
            if (hasPrefixOrTarget && CRYPTO_NAMES[symC] && isFinite(qtyC) && qtyC > 0) {
                return {
                    kind: 'quote', asset: 'crypto', symbol: symC, qty: qtyC, targetCurrency: curC,
                    key: 'quote:crypto:' + symC,
                };
            }
        }

        // ── 4. CZAS W DOWOLNEJ MIEJSCOWOŚCI (fallback dla miast spoza statycznego TZ_CITY) ──
        if ((m = low.match(/^(?:czas|ktora\s+godzina|teraz|time|now|what\s+time(?:\s+is\s+it)?)\s+(?:w|in)\s+(.+)$/))) {
            var tailTz = s.slice(s.search(/\b(?:w|in)\s+/i)).replace(/^(?:w|in)\s+/i, '').trim();
            if (tailTz && !/\d/.test(tailTz) && !/\b(?:na|to|in)\b/i.test(tailTz)) {
                var cityTz = _normCity(tailTz);
                if (cityTz.length >= 2) {
                    return { kind: 'placeTime', city: cityTz, key: 'geo:' + _fold(cityTz) };
                }
            }
        }

        return null;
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

    function _formatQueryResult(q, data, ts, fresh, fxRates) {
        var upd = _fmtTimeHm(ts) + (fresh ? '' : ' · odświeżam…');
        if (q.kind === 'weather') {
            var tempC = data.tempC;
            var feelsC = data.feelsC;
            var desc = WMO_PL[data.code] || 'Pogoda';
            var labelPrefix = data.place;
            if (q.mode === 'tomorrow' && data.tomorrow) {
                var tMax = data.tomorrow.maxC, tMin = data.tomorrow.minC;
                var dTom = WMO_PL[data.tomorrow.code] || 'Prognoza';
                return {
                    value: tMax, unit: '°C', kind: 'online', exact: false,
                    text: _fmtPl(tMin, 0) + '…' + _fmtPl(tMax, 0) + ' °C · ' + dTom,
                    explain: {
                        title: 'Pogoda jutro · ' + data.place,
                        textRows: [
                            ['Zakres temp.', _fmtPl(tMin, 1) + ' °C – ' + _fmtPl(tMax, 1) + ' °C'],
                            ['Warunki', dTom],
                            ['Źródło', 'Open-Meteo · ' + upd],
                        ],
                    },
                };
            }
            if (q.mode === 'hours' && data.hourly && data.hourly[q.hours]) {
                var hPt = data.hourly[q.hours];
                var dHr = WMO_PL[hPt.code] || 'Prognoza';
                return {
                    value: hPt.tempC, unit: '°C', kind: 'online', exact: false,
                    text: _fmtPl(hPt.tempC, 1) + ' °C · ' + dHr,
                    explain: {
                        title: 'Za ' + q.hours + ' h · ' + data.place,
                        textRows: [
                            ['Temperatura', _fmtPl(hPt.tempC, 1) + ' °C'],
                            ['Warunki', dHr],
                            ['Źródło', 'Open-Meteo · ' + upd],
                        ],
                    },
                };
            }
            var mainC = q.mode === 'feels' ? feelsC : tempC;
            var outVal = q.unit === 'F' ? (mainC * 9 / 5 + 32) : mainC;
            var outUnit = q.unit === 'F' ? '°F' : '°C';
            var outText = q.mode === 'feels'
                ? (_fmtPl(outVal, 1) + ' ' + outUnit + ' (odczuwalna)')
                : (q.unit === 'F' ? (_fmtPl(outVal, 1) + ' °F') : (_fmtPl(outVal, 1) + ' °C · ' + desc));
            return {
                value: Math.round(outVal * 10) / 10, unit: outUnit, kind: 'online', exact: false,
                text: outText,
                explain: {
                    title: 'Pogoda · ' + labelPrefix,
                    textRows: [
                        ['Temperatura', _fmtPl(tempC, 1) + ' °C (' + _fmtPl(tempC * 9 / 5 + 32, 1) + ' °F)'],
                        ['Odczuwalna', _fmtPl(feelsC, 1) + ' °C'],
                        ['Wiatr / wilg.', _fmtPl(data.windKmh, 0) + ' km/h · ' + Math.round(data.humidity) + '%'],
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
                if (data.roadKm != null) rowsD.unshift(['Drogą (autem)', _fmtPl(data.roadKm, 1) + ' km (' + _fmtDurMin(data.durationMin) + ')']);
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
    function _geocodeCity(city) {
        var gKey = 'geo:' + _fold(city);
        var hit = _getCache(gKey, 'geo');
        if (hit) return Promise.resolve(hit.data);
        var url = 'https://geocoding-api.open-meteo.com/v1/search?name=' +
            encodeURIComponent(city) + '&count=1&language=pl&format=json';
        return _fetchJson(url).then(function (json) {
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

    function _fetchWeather(q) {
        return _geocodeCity(q.city).then(function (place) {
            var url = 'https://api.open-meteo.com/v1/forecast?latitude=' + place.lat +
                '&longitude=' + place.lon +
                '&current=temperature_2m,apparent_temperature,relative_humidity_2m,wind_speed_10m,weather_code' +
                '&hourly=temperature_2m,weather_code&forecast_days=3' +
                '&daily=temperature_2m_max,temperature_2m_min,weather_code&timezone=auto';
            return _fetchJson(url).then(function (w) {
                var cur = w && w.current;
                if (!cur) throw new Error('Brak danych pogodowych');
                var tomorrow = null;
                if (w.daily && w.daily.temperature_2m_max && w.daily.temperature_2m_max.length > 1) {
                    tomorrow = {
                        maxC: w.daily.temperature_2m_max[1],
                        minC: w.daily.temperature_2m_min[1],
                        code: w.daily.weather_code[1],
                    };
                }
                /** @type {Record<number, { tempC: number, code: number }>} */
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
                            code: w.hourly.weather_code[idx0 + h],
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
                    hourly: hourly,
                };
                _setCache(q.key, 'weather', data);
                return data;
            });
        });
    }

    function _fetchRoute(q) {
        return Promise.all([_geocodeCity(q.from), _geocodeCity(q.to)]).then(function (pair) {
            var a = pair[0], b = pair[1];
            var straightKm = _haversineKm(a.lat, a.lon, b.lat, b.lon);
            var profile = q.mode === 'cycling' ? 'cycling' : (q.mode === 'foot' ? 'foot' : 'driving');
            var url = 'https://router.project-osrm.org/route/v1/' + profile + '/' +
                a.lon + ',' + a.lat + ';' + b.lon + ',' + b.lat + '?overview=false';
            return _fetchJson(url).then(function (r) {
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
            }).catch(function () {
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

    function _fetchQuote(q) {
        if (q.asset === 'crypto') {
            var urlC = 'https://api.coinbase.com/v2/prices/' + encodeURIComponent(q.symbol) + '-USD/spot';
            return _fetchJson(urlC).then(function (json) {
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
        return _fetchJson(urlS).then(function (json) {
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
        if (prevErr && (Date.now() - prevErr.ts) < RETRY_MS) {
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
     * Pobiera dane online dla q (z deduplikacją in-flight i anty-pętlą).
     * @param {any} q
     * @param {() => void} [onDone]
     */
    function fetchQuery(q, onDone) {
        if (!q || !q.key) return;
        if (!_isOnline()) {
            _errors[q.key] = { msg: 'brak połączenia (offline)', ts: Date.now() };
            if (onDone) onDone();
            return;
        }
        if (_inflight[q.key]) return;
        var prevErr = _errors[q.key];
        if (prevErr && (Date.now() - prevErr.ts) < RETRY_MS) return;

        var job;
        if (q.kind === 'weather') job = _fetchWeather(q);
        else if (q.kind === 'route') job = _fetchRoute(q);
        else if (q.kind === 'quote') job = _fetchQuote(q);
        else if (q.kind === 'placeTime') job = _geocodeCity(q.city);
        else return;

        _inflight[q.key] = job;
        job.catch(function (err) {
            var msg = (err && err.message) ? String(err.message) : 'brak odpowiedzi';
            if (/abort/i.test(msg)) msg = 'przekroczono czas odpowiedzi';
            else if (/HTTP 404|not found/i.test(msg)) msg = 'nie znaleziono';
            else if (/failed to fetch|network|load failed/i.test(msg)) msg = 'brak połączenia';
            _errors[q.key] = { msg: msg, ts: Date.now() };
        }).finally(function () {
            delete _inflight[q.key];
            if (onDone) onDone();
        });
    }

    function clearCache() {
        _cache = {};
        _errors = {};
        try { if (typeof localStorage !== 'undefined') localStorage.removeItem(STORAGE_KEY); } catch (_e) {}
    }

    var API = {
        parseOnlineQuery: parseOnlineQuery,
        resolveSync: resolveSync,
        fetchQuery: fetchQuery,
        clearCache: clearCache,
        _setCacheForTests: _setCache,
        _formatQueryResult: _formatQueryResult,
        _haversineKm: _haversineKm,
    };

    if (typeof window !== 'undefined') window.MATM0_ONLINE = API;
    if (typeof self !== 'undefined') self.MATM0_ONLINE = API;
    if (typeof module !== 'undefined' && module.exports) module.exports = API;
})();
