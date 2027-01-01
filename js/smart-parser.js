/* ============================================================
   [PL] smart-parser — wydzielany silnik wyrażeń smart-kalkulatora.
   [EN] smart-parser — the smart-calculator expression engine, being
        extracted out of app.js (pkt 2 kierunku „typowanego silnika”,
        patrz project_kalkulator_unified_engine_direction).

   PIERWSZY NAJEMCA: podsilnik CZASU (prymityw `_TIME` + zegar).
   Samowystarczalny — zależy WYŁĄCZNIE od window.MATM0_DATA (tabela jednostek).
   Wystawia window.MATM0_PARSER. app.js konsumuje go jako cienkie wiązanie.
   Kolejne podsilniki (daty/waluty/jednostki) dochodzą tu ewolucyjnie.
   Preprocess (faza 1): expandNumeric/CurrencyShorthands, parseNaturalShortcuts, resolveTrigDegrees.
   Routery procentowe (faza 2): evalPercentQuery/Difference/BaseQuery/OfPercent — plain result, bez STATE.
   Stałe + ans + route cost (faza 4): resolveCalcConstants/Answer, evalRouteCost — opts z app.
   Orkiestrator evaluate (faza 5): pełny pipeline eval — plain result, bez STATE/makeVal.
   Pipeline reguły: docs/ENGINE-PREPROCESS-RULES.md
   ============================================================ */
(function() {
    'use strict';
    var DATA = (typeof window !== 'undefined' && window.MATM0_DATA) ||
        (typeof self !== 'undefined' && self.MATM0_DATA) || {};
    // [EN] nazwy i aliasy funkcji elementarnych — jedno źródło (js/math-fns.js, ładowany przed parserem)
    var _FNS = (typeof window !== 'undefined' && window.MATM0_FNS) || (typeof self !== 'undefined' && self.MATM0_FNS) || require('./math-fns.js');
    function _qalg() { // [EN] lazy — quantity-algebra loads after smart-parser in index.html
        return (typeof window !== 'undefined' && window.MATM0_QALG) ||
            (typeof self !== 'undefined' && self.MATM0_QALG) || null;
    }
    function _color() { // [EN] lazy — color-calc loads next to smart-parser
        return (typeof window !== 'undefined' && window.MATM0_COLOR) ||
            (typeof self !== 'undefined' && self.MATM0_COLOR) || null;
    }
    function _chem() { // [EN] lazy — js/chem-parse.js + chem-balance.js (etap chemii K1); brak = bez chemii, nic się nie psuje
        var G = typeof window !== 'undefined' ? window : typeof self !== 'undefined' ? self : null;
        return G && G.MATM0_CHEM && G.MATM0_CHEM_BALANCE ? { P: G.MATM0_CHEM, B: G.MATM0_CHEM_BALANCE, OX: G.MATM0_CHEM_OX || null } : null;
    }
    function _qty() { // [EN] lazy — smart-quantity loads after smart-parser in index.html
        return (typeof window !== 'undefined' && window.MATM0_QTY) ||
            (typeof self !== 'undefined' && self.MATM0_QTY) || null;
    }
    function _numeric() { // [EN] lazy — numeric-eval loads before smart-parser in index.html
        return (typeof window !== 'undefined' && window.MATM0_NUMERIC) ||
            (typeof self !== 'undefined' && self.MATM0_NUMERIC) || {};
    }
    function _plFold(s) { // [EN] shared PL diacritics fold — MATM0_PL_FOLD loaded before this file
        var F = (typeof window !== 'undefined' && window.MATM0_PL_FOLD) ||
            (typeof self !== 'undefined' && self.MATM0_PL_FOLD);
        return F && F.foldLower ? F.foldLower(s) : String(s || '').toLowerCase();
    }
    var UNIT_CATS = DATA.UNIT_CATEGORIES || {};
    var SI_CASE = DATA.SI_CASE || {};
    /** @param {(k: string) => boolean} ok @returns {string} alternatywa symboli, najdłuższe najpierw */
    function _siAlt(ok) { return Object.keys(SI_CASE).filter(ok).sort(function (a, b) { return b.length - a.length; }).join('|') || '(?!)'; }
    // Po samej spacji („pi mW”) tylko symbole z małą literą na początku: „MA”, „MN”, „Mg” w zdaniu bywa słowem albo pierwiastkiem.
    var ANS_WORDS = 'ans|wynik|poprzedni|ostatni|last|previous';
    var _SI_CASE_RE = new RegExp('([\\d.()/*·×÷%]\\s*|\\b(?:' + ANS_WORDS.replace(/[a-z]/g, function (c) { return '[' + c + c.toUpperCase() + ']'; }) + ')\\s+|\\s(?:[nN][aA]|[dD][oO]|[iI][nN]|[tT][oO]|[wW])\\s+)(' + _siAlt(function () { return true; }) + ')(?![A-Za-zÀ-ſ0-9])' +
        '|(^|\\s)(' + _siAlt(function (k) { return /^[a-z]/.test(k); }) + ')(?![A-Za-zÀ-ſ0-9])', 'g');
    /* „5 mW” → „5 miliwat”, zanim tekst straci wielkość liter; „m^(2)” z klawiatury → „m^2”, bo inaczej 5 m^(2) = (5 m)². */
    function _normalizeUnits(raw) {
        return String(raw == null ? '' : raw).replace(_SI_CASE_RE, function (_, pre, sym, pre2, sym2) { return sym ? pre + SI_CASE[sym] : pre2 + SI_CASE[sym2]; })
            .replace(/([\d)/*·×]\s*|\s(?:na|do|in|to|w)\s+)([A-Za-zÀ-ſΩ\u2126]+)\s*\^\s*\(\s*([1-9])\s*\)(?!\s*[\d.,(])/gi, '$1$2^$3');
    }
    function _unitKey(u) { var s = String(u == null ? '' : u).trim(); return SI_CASE[s] || s.toLowerCase(); }
    var CUR_ALIAS = DATA.CUR_ALIAS || {};
    var CUR_DISPLAY_SYM = DATA.CUR_DISPLAY_SYM || {};
    // [EN] Build flat unit registry from category tables (shared by app.js + parser tenants).
    function buildUnitRegistry(unitCategories) {
        var cats = unitCategories || {};
        var units = {};
        var exact = {};
        var display = {};
        var alias = DATA.UNIT_DISPLAY_ALIAS || {}; // odmiana/EN → symbol w wyniku
        Object.keys(cats).forEach(function(cat) {
            var def = cats[cat];
            if (!def || !def.units) return;
            Object.keys(def.units).forEach(function(u) {
                var key = String(u).toLowerCase();
                var entry = { cat: cat, factor: def.units[u], base: def.base };
                if (!exact[u]) exact[u] = entry;
                if (!units[key]) units[key] = entry;
                if (!display[key]) display[key] = alias[key] || u;
            });
        });
        return { categories: cats, units: units, exact: exact, display: display };
    }
    function _currencyTokenMap(fxRates) {
        var map = {};
        Object.keys(CUR_ALIAS).forEach(function(k) { map[k] = CUR_ALIAS[k]; });
        var rates = fxRates || {};
        Object.keys(rates).forEach(function(code) { map[code.toLowerCase()] = code; });
        return map;
    }
    function _currencyTokenRe(map) {
        return Object.keys(map || {})
            .sort(function(a, b) { return b.length - a.length; })
            .map(function(t) { return t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); })
            .join('|');
    }
    function _currencyRate(code, fxRates) {
        if (code === 'PLN') return 1;
        var rates = fxRates || {};
        return rates[code] != null ? rates[code] : null; // [EN] PLN for 1 unit
    }
    function _currencyDisplay(code, options) {
        if (!code) return code;
        if (code === 'PLN') return 'zł';
        var compact = !(options && options.currencyCompactSymbols === false);
        if (compact && CUR_DISPLAY_SYM[code]) return CUR_DISPLAY_SYM[code];
        return code;
    }
    function _fmt() { // [EN] lazy — format-pl.js loads before smart-parser
        return (typeof window !== 'undefined' && window.MATM0_FMT) ||
            (typeof self !== 'undefined' && self.MATM0_FMT) || {};
    }
    function _formatLocaleNumber(num, maxDigits, minDigits) {
        var F = _fmt();
        if (F.formatLocaleNumber) return F.formatLocaleNumber(num, maxDigits, minDigits);
        if (!isFinite(num)) return String(num);
        return String(num);
    }
    function _formatMoneyNumber(num) { // [EN] waluty zawsze XX,XX
        var F = _fmt();
        if (F.formatMoneyNumber) return F.formatMoneyNumber(num);
        return _formatLocaleNumber(num, 2, 2);
    }
    function _roundMoney(n) { // [EN] grosze — decimal.js when loaded, else float fallback
        var M = (typeof window !== 'undefined' && window.MATM0_MONEY) ||
            (typeof self !== 'undefined' && self.MATM0_MONEY) || null;
        if (M && typeof M.roundMoney === 'function') return M.roundMoney(n);
        if (!isFinite(n)) return n;
        return Math.round(n * 100) / 100;
    }
    function _needsFxTable(code) { return code && code !== 'PLN'; } // [EN] PLN always equals 1
    function hasCurrencyInInput(raw, options) {
        var opts = options || {};
        var map = _currencyTokenMap(opts.fxRates || {});
        var tokenRe = _currencyTokenRe(map);
        if (!tokenRe) return false;
        var re = new RegExp('([\\d.,]+)\\s*(' + tokenRe + ')(?![a-ząćęłńóśźż0-9])', 'i');
        return re.test(String(raw || ''));
    }
    // Kody walut użyte w wejściu („100 zł”, „$100”, „20eur”) — bez duplikatów, np. ['PLN','EUR'].
    // app.js: kurs (≈) ma sens tylko, gdy w grze są ≥ 2 waluty (wejście ∪ wynik).
    function currencyCodesInInput(raw, options) {
        var opts = options || {};
        var map = _currencyTokenMap(opts.fxRates || {});
        var tokenRe = _currencyTokenRe(map);
        var codes = [];
        if (!tokenRe) return codes;
        function add(tok) {
            var c = map[String(tok).toLowerCase()];
            if (c && codes.indexOf(c) < 0) codes.push(c);
        }
        var s = String(raw || ''), m;
        var after = new RegExp('[\\d.,]\\s*(' + tokenRe + ')(?![a-ząćęłńóśźż0-9])', 'gi');
        var before = new RegExp('(?:^|[^a-ząćęłńóśźż0-9])(' + tokenRe + ')\\s*\\d', 'gi');
        var target = new RegExp('\\b(?:na|w|to|in|into)\\s+(' + tokenRe + ')\\s*$', 'i');
        while ((m = after.exec(s))) add(m[1]);
        while ((m = before.exec(s))) add(m[1]);
        if ((m = s.match(target))) add(m[1]);
        return codes;
    }
    // Kod waluty z etykiety wyniku („zł” → PLN, „€” → EUR); null gdy etykieta niejednoznaczna („kr”).
    function currencyCodeOfUnit(unit, options) {
        if (!unit) return null;
        var map = _currencyTokenMap((options || {}).fxRates || {});
        return map[String(unit).toLowerCase()] || null;
    }
    function resolveCurrencyExpression(raw, options) {
        var opts = options || {};
        var fxRates = opts.fxRates || {};
        var fxReady = !!opts.fxReady;
        var defaultCurrency = opts.defaultCurrency || 'PLN';
        var map = _currencyTokenMap(fxRates);
        var tokenRe = _currencyTokenRe(map);
        if (!tokenRe) return { expr: raw, unit: null, hasCurrency: false, pending: false };

        // [EN] Conversion form: "EXPR to <currency>".
        var convRe = new RegExp('^(.+?)\\s+(?:na|do|in|to|w)\\s+(' + tokenRe + ')(?![a-ząćęłńóśźż0-9])\\s*$', 'i');
        var cm = String(raw || '').match(convRe);
        if (cm) {
            var targetCode = map[cm[2].toLowerCase()];
            var inner = resolveCurrencyExpression(cm[1].trim(), opts);
            if (inner.hasCurrency) {
                var tRate = _currencyRate(targetCode, fxRates);
                if (inner.pending || tRate == null || (_needsFxTable(targetCode) && !fxReady)) {
                    return { expr: raw, unit: null, hasCurrency: true, pending: true };
                }
                // [EN] Całe wyrażenie (×, %, VAT, funkcje) liczy główny potok — tu tylko kurs do waluty docelowej.
                //      Wcześniej brana była suma samych kwot (valueInBase): „80 EUR * 6 w zł” = 80 EUR (audyt #61).
                return { expr: inner.expr, unit: _currencyDisplay(targetCode, opts), valueInBase: inner.valueInBase, hasCurrency: true, pending: false,
                    curMul: inner.workRate / tRate, workRate: inner.workRate, convert: true };
            }
        }

        // [EN] Currency amounts become values in first encountered working currency.
        var totalPln = 0, hasCurrency = false, pending = false, workRate = null, workCode = null;
        var amountRe = new RegExp('([\\d.,]+)\\s*(' + tokenRe + ')(?![a-ząćęłńóśźż0-9])', 'gi');
        var revAmountRe = new RegExp('\\b(' + tokenRe + ')\\s*([\\d.,]+)(?![a-ząćęłńóśźż0-9])', 'gi');
        var expr = String(raw || '').replace(amountRe, function(m, num, tok) {
            hasCurrency = true;
            var code = map[tok.toLowerCase()];
            var rate = _currencyRate(code, fxRates);
            if (rate == null || (_needsFxTable(code) && !fxReady)) { pending = true; return m; }
            if (workRate == null) { workRate = rate; workCode = code; }
            var n = parseFloat(String(num).replace(',', '.'));
            totalPln += n * rate;
            return String(n * rate / workRate);
        });
        expr = expr.replace(revAmountRe, function(m, tok, num) {
            hasCurrency = true;
            var code = map[tok.toLowerCase()];
            var rate = _currencyRate(code, fxRates);
            if (rate == null || (_needsFxTable(code) && !fxReady)) { pending = true; return m; }
            if (workRate == null) { workRate = rate; workCode = code; }
            var n = parseFloat(String(num).replace(',', '.'));
            totalPln += n * rate;
            return String(n * rate / workRate);
        });
        if (!hasCurrency) return { expr: raw, unit: null, hasCurrency: false, pending: false };
        if (pending) return { expr: raw, unit: null, hasCurrency: true, pending: true };

        var defRate = _currencyRate(defaultCurrency, fxRates);
        if (defRate == null) return { expr: raw, unit: null, hasCurrency: true, pending: true };
        return {
            expr: expr,
            unit: _currencyDisplay(defaultCurrency, opts),
            valueInBase: totalPln,
            hasCurrency: true,
            pending: false,
            curMul: workRate / defRate,
            workRate: workRate, // [EN] PLN za 1 jednostkę waluty, w której liczy expr (dla konwersji „… w <waluta>”)
            workCode: workCode
        };
    }
    function _evalUnitExprBase(res) { // [EN] policzone wyrażenie w jednostce bazowej; fallback = suma literałów
        var N = _numeric();
        var e = String(res.expr || '').replace(/,(?=\d)/g, '.').replace(/×/g, '*').replace(/÷/g, '/')
            .replace(/−/g, '-').replace(/\s+/g, '');
        var fn = e && N.compileGraphExpression ? N.compileGraphExpression(e, { degrees: true }) : null;
        var v = fn ? fn(0) : NaN;
        return isFinite(v) ? v * (res.workFactor || 1) : res.valueInBase;
    }
    function resolveUnitsExpression(raw, options) {
        var opts = options || {};
        var unitDefs = opts.unitDefs || {};
        var unitExact = opts.unitExact || {};
        var unitDisplay = opts.unitDisplay || {};
        function _lookupUnit(u) {
            return unitExact[u] || unitDefs[String(u).toLowerCase()] || null;
        }
        function _displayUnit(u) {
            if (unitExact[u] && !unitDefs[String(u).toLowerCase()]) return u;
            if (unitExact[u] && unitDefs[String(u).toLowerCase()] && unitExact[u].cat !== unitDefs[String(u).toLowerCase()].cat) return u;
            var k = String(u).toLowerCase();
            return unitDisplay[k] || u;
        }
        var defaultUnits = opts.defaultUnits || {};
        var firstUnitWins = !!opts.firstUnitWins;
        var unitNamesRe = opts.unitNamesRe || Object.keys(unitDefs)
            .sort(function(a, b) { return b.length - a.length; })
            .map(function(u) { return String(u).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); })
            .join('|');
        function _plainNum(x) {
            if (!isFinite(x)) return '0';
            var s = String(x);
            if (s.indexOf('e') === -1 && s.indexOf('E') === -1) return s;
            var neg = x < 0, es = Math.abs(x).toExponential();
            var m = es.match(/^(\d)(?:\.(\d+))?e([+-]\d+)$/);
            if (!m) return s;
            var digits = m[1] + (m[2] || ''), exp = parseInt(m[3], 10), pointPos = 1 + exp, out;
            if (pointPos <= 0) out = '0.' + '0'.repeat(-pointPos) + digits;
            else if (pointPos >= digits.length) out = digits + '0'.repeat(pointPos - digits.length);
            else out = digits.slice(0, pointPos) + '.' + digits.slice(pointPos);
            return (neg ? '-' : '') + out;
        }
        function _prefDisplay(cat) {
            var name = defaultUnits[cat];
            if (!name || name === '__auto__') return null;
            var key = _unitKey(name);
            var def = unitDefs[key];
            if (!def || def.cat !== cat) return null;
            return { label: unitDisplay[key] || name, factor: def.factor };
        }
        function _tempCanon(s) {
            s = String(s).toLowerCase();
            if (s.charAt(0) === 'c') return 'C';
            if (s.charAt(0) === 'f') return 'F';
            if (s.charAt(0) === 'k') return 'K';
            return null;
        }
        function _tempConvert(value, from, to) {
            var c;
            if (from === 'C') c = value;
            else if (from === 'F') c = (value - 32) * 5 / 9;
            else c = value - 273.15;
            if (to === 'C') return c;
            if (to === 'F') return c * 9 / 5 + 32;
            return c + 273.15;
        }
        var tempRe = /^\s*(-?[\d\s.,]+?)\s*°?\s*(c|celsjus\w*|f|fahrenheit\w*|k|kelwin\w*)\s+(?:na|do|in|to|w)\s+°?\s*(c|celsjus\w*|f|fahrenheit\w*|k|kelwin\w*)\s*$/i;

        var tMatch = String(raw || '').match(tempRe);
        if (tMatch) {
            var tFrom = _tempCanon(tMatch[2]);
            var tTo = _tempCanon(tMatch[3]);
            var tVal = parseFloat(tMatch[1].replace(/\s+/g, '').replace(',', '.'));
            if (tFrom && tTo && isFinite(tVal)) {
                var tOut = _tempConvert(tVal, tFrom, tTo);
                return { expr: String(tOut), unit: tTo === 'K' ? 'K' : '°' + tTo, cat: 'temperature', valueInBase: tOut, explicitConvert: true };
            }
        }
        // Audyt #34: samotny wynik temperatury z „°” (po naciśnięciu „=” np. „176,666667 °C”, „14 °F”) parsuje się z powrotem
        var singleTempRe = /^\s*(-?[\d\s.,]+?)\s*°\s*(c|celsjus\w*|f|fahrenheit\w*)\s*$/i;
        var stMatch = String(raw || '').match(singleTempRe);
        if (stMatch) {
            var stCanon = _tempCanon(stMatch[2]);
            var stVal = parseFloat(stMatch[1].replace(/\s+/g, '').replace(',', '.'));
            if (stCanon && isFinite(stVal)) {
                return { expr: String(stVal), unit: '°' + stCanon, cat: 'temperature', valueInBase: stVal, explicitConvert: true };
            }
        }

        var ppiMatch = String(raw || '').match(/^(.+?)\s+(?:na|do|in|to|w)\s+px\s+(?:przy|at|@)\s+([\d.,]+)\s*(?:ppi|dpi)\s*$/i);
        if (ppiMatch) {
            var innerPpi = resolveUnitsExpression(ppiMatch[1].trim(), opts);
            var ppiVal = parseFloat(ppiMatch[2].replace(',', '.'));
            if (innerPpi.cat === 'length' && isFinite(ppiVal) && ppiVal > 0 && isFinite(innerPpi.valueInBase)) {
                var pxOut = (innerPpi.valueInBase / 25.4) * ppiVal;
                return { expr: _plainNum(pxOut), unit: 'px', cat: 'length', valueInBase: innerPpi.valueInBase, workFactor: 1, explicitConvert: true };
            }
        }

        var convertRe = new RegExp('^(.+?)\\s+(?:na|do|in|to|w)\\s+(' + unitNamesRe + ')\\s*$', 'i');
        var naMatch = String(raw || '').match(convertRe);
        if (naMatch) {
            var inner = resolveUnitsExpression(naMatch[1].trim(), opts);
            var targetDef = _lookupUnit(naMatch[2]);
            if (inner.unit !== null && targetDef && inner.cat === targetDef.cat) {
                // [EN] valueInBase = suma literałów („-2 h” → 2 h, „2 h * 3” → 2 h); liczymy całe wyrażenie
                var innerBase = _evalUnitExprBase(inner);
                var converted = innerBase / targetDef.factor;
                return { expr: _plainNum(converted), unit: _displayUnit(naMatch[2]), cat: targetDef.cat, valueInBase: innerBase, explicitConvert: true };
            }
        }

        var totalBase = 0, workFactor = null, workUnitLabel = null, cat = null, baseUnit = null, hasUnits = false, mixed = false;
        var expr = String(raw || '');
        function _emitUnit(numStr, factor, catName, base, unitKey) {
            if (workFactor == null) {
                workFactor = factor;
                var uk = _unitKey(unitKey || base);
                workUnitLabel = unitDisplay[uk] || unitKey || base;
            }
            cat = catName; baseUnit = base; hasUnits = true;
            var n = parseFloat(String(numStr).replace(',', '.'));
            totalBase += n * factor;
            // [EN] … = znacznik „to wyszło z jednostki”. Dwie wielkości obok
            // siebie („3 h 20 min”) to SUMA, a bez znaczników sklejały się w jedną liczbę
            // (3 + 0.333 → „30.333”). Łączenie i sprzątanie: _joinAdjacent poniżej.
            return '' + _plainNum(n * factor / workFactor) + '';
        }
        function _joinAdjacent(s) {
            // [PL] Seria >=2 sasiadujacych wielkosci ("2 h 30 min") dostaje nawias, zeby
            // "2 h 30 min * 2" liczylo sie jako (2+0.5)*2 = 5 h, a nie 2+0.5*2 = 3 h.
            return String(s)
                .replace(/\u0001([^\u0001\u0002]+)\u0002(?:\s*\u0001([^\u0001\u0002]+)\u0002)+/g, function (grp) {
                    return '(' + grp.replace(/\u0002\s*\u0001/g, '+').replace(/[\u0001\u0002]/g, '') + ')';
                })
                .replace(/[\u0001\u0002]/g, '');
        }
        expr = expr.replace(/([\d.,]+)\s*'/g, function(_, n) {
            if (cat && cat !== 'length') { mixed = true; return _; }
            return _emitUnit(n, 304.8, 'length', 'mm', 'ft');
        });
        expr = expr.replace(/([\d.,]+)\s*"/g, function(_, n) {
            if (cat && cat !== 'length') { mixed = true; return _; }
            return _emitUnit(n, 25.4, 'length', 'mm', 'in');
        });
        var unitRe = new RegExp('([\\d.,]+)\\s*(' + unitNamesRe + ')(?![A-Za-zÀ-ſ0-9])', 'gi');
        expr = expr.replace(unitRe, function(m, numStr, unit, offset, fullStr) {
            // [PL] Samotne „w”/„a”/„v”/„n” po spacji (np. „255 w systemie 36”, „między 10 a 20”) to polski wyraz,
            // chyba że po nim stoi koniec, operator albo słowo konwersji (np. „500 W * 30 min”, „12 V * 2.5 A”, „500 N / 2 m^2”).
            var uLow = unit.toLowerCase();
            if ((uLow === 'w' || uLow === 'a' || uLow === 'v' || uLow === 'n') && /\s$/.test(m.slice(0, -1))) {
                var after = String(fullStr).slice(offset + m.length);
                if (!/^\s*(?:$|[+\-*\/^)×÷−]|(?:na|do|to|in|w)\b)/i.test(after)) return m;
            }
            var def = _lookupUnit(unit);
            if (!def) return m;
            if (cat && def.cat !== cat) {
                if (firstUnitWins) {
                    var n = parseFloat(String(numStr).replace(',', '.'));
                    return isFinite(n) ? _plainNum(n) : m;
                }
                mixed = true; return m;
            }
            return _emitUnit(numStr, def.factor, def.cat, def.base, _displayUnit(unit));
        });
        expr = _joinAdjacent(expr);
        if (mixed && !firstUnitWins) return { expr: raw, unit: null, cat: null, valueInBase: 0, workFactor: 1 };
        if (!hasUnits) return { expr: expr, unit: null, cat: null, valueInBase: 0, workFactor: 1 };
        var pref = _prefDisplay(cat);
        if (pref) return { expr: expr, unit: pref.label, cat: cat, valueInBase: totalBase, displayFactor: pref.factor, workFactor: workFactor };
        if (workUnitLabel && workFactor) return { expr: expr, unit: workUnitLabel, cat: cat, valueInBase: totalBase, displayFactor: workFactor, workFactor: workFactor };
        return { expr: expr, unit: baseUnit, cat: cat, valueInBase: totalBase, workFactor: workFactor };
    }
    function analyzeUnitMix(raw, options) {
        var opts = options || {};
        var unitDefs = opts.unitDefs || {};
        var unitNamesRe = opts.unitNamesRe || Object.keys(unitDefs)
            .sort(function(a, b) { return b.length - a.length; })
            .map(function(u) { return String(u).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); })
            .join('|');
        var tokenRe = _currencyTokenRe(_currencyTokenMap(opts.fxRates || {}));
        var hits = [];
        var s = String(raw || '');
        var m;
        if (tokenRe) {
            var amountRe = new RegExp('([\\d.,]+)\\s*(' + tokenRe + ')(?![a-ząćęłńóśźż0-9])', 'gi');
            while ((m = amountRe.exec(s)) !== null) hits.push({ idx: m.index, kind: 'currency' });
            var revAmountRe = new RegExp('\\b(' + tokenRe + ')\\s*([\\d.,]+)(?![a-ząćęłńóśźż0-9])', 'gi');
            while ((m = revAmountRe.exec(s)) !== null) hits.push({ idx: m.index, kind: 'currency' });
        }
        if (unitNamesRe) {
            var unitRe = new RegExp('([\\d.,]+)\\s*(' + unitNamesRe + ')(?![A-Za-z0-9])', 'gi');
            while ((m = unitRe.exec(s)) !== null) {
                if (m[2].toLowerCase() === 'w' && /\s$/.test(m[0].slice(0, -1))) {
                    var afterMix = s.slice(m.index + m[0].length);
                    if (!/^\s*(?:$|[+\-*\/^)×÷−]|(?:na|do|to|in|w)\b)/i.test(afterMix)) continue;
                }
                var def = unitDefs[m[2].toLowerCase()];
                if (!def) continue;
                hits.push({ idx: m.index, kind: 'physical', cat: def.cat, dimensionless: !!(def.custom && def.dimensionless) });
            }
        }
        hits.sort(function(a, b) { return a.idx - b.idx; });
        var hasCur = false, hasDimPhys = false, physCats = {};
        hits.forEach(function(h) {
            if (h.kind === 'currency') hasCur = true;
            else if (h.kind === 'physical' && !h.dimensionless) { hasDimPhys = true; physCats[h.cat] = 1; }
        });
        return {
            hits: hits,
            needsFirstWins: (hasCur && hasDimPhys) || Object.keys(physCats).length > 1
        };
    }

    function _nowMinutes() { var d = _now(); return d.getHours() * 60 + d.getMinutes(); }
    // Token zegara → minuty doby (0..1439) lub null. Akceptuje HH:MM (nie „teraz" — to datetime w evalDateExpression).
    // [EN] Zegar 12-godzinny (5pm, 3:45pm, 12am) obok 24-godzinnego. Bez tego
    // „5pm ldn in sf" i „3:45pm + 5" z Raycasta nie miały szans się sparsować.
    var _CLOCK_TOKEN_RE = '\\d{1,2}(?::\\d{2})?\\s*(?:am|pm)|\\d{1,2}:\\d{2}';
    function _parseClockToken(str) {
        var s = String(str).trim().toLowerCase().replace(/\s+/g, '');
        var m = s.match(/^(\d{1,2})(?::(\d{2}))?(am|pm)$/);
        if (m) {
            var h12 = +m[1], mi12 = m[2] ? +m[2] : 0;
            if (h12 < 1 || h12 > 12 || mi12 > 59) return null;
            if (m[3] === 'am') { if (h12 === 12) h12 = 0; }
            else if (h12 !== 12) h12 += 12;
            return h12 * 60 + mi12;
        }
        m = s.match(/^(\d{1,2}):(\d{2})$/);
        if (!m) return null;
        var h = +m[1], mi = +m[2];
        if (h > 23 || mi > 59) return null;
        return h * 60 + mi;
    }

    // ── Wspólny PRYMITYW CZASU: JEDNO źródło prawdy dla zegara i jednostek.
    // Tabela = MATM0_DATA.UNIT_CATEGORIES.time (ta sama, z której app.js buduje CALC_UNITS) →
    // współczynniki NIE mogą się rozjechać (to był powód rozjazdu „300s"). Do PARSOWANIA TRWANIA
    // dokładamy aliasy ważne TYLKO w kontekście czasu (w konwerterze 'm'=metr, 'g'=gram, więc
    // osobno) + potoczne odmiany PL.
    var _TIME = (function() {
        var t = UNIT_CATS.time || { base: 's', units: { s: 1 } };
        var dur = Object.assign({}, t.units, {
            m: 60, g: 3600,
            godzin: 3600, godzine: 3600,
            minut: 60, minute: 60,
            sekund: 1, sekunde: 1
        });
        var names = Object.keys(dur).sort(function(a, b) { return b.length - a.length; }); // najdłuższe-najpierw
        var nameRe = names.map(function(n) { return n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }).join('|');
        // Napis trwania → SEKUNDY (lub null). „2h", „90 min", „300s", „1h30", „1:30", „1:30:20", „1h 5 min 30 s".
        function parseSeconds(str) {
            var s = String(str).trim().toLowerCase().replace(/\s+/g, ' ');
            if (!s) return null;
            var m;
            if ((m = s.match(/^(\d{1,3}):(\d{2})(?::(\d{2}))?$/))) {
                var mm = +m[2], ss = m[3] ? +m[3] : 0;
                if (mm > 59 || ss > 59) return null;
                return (+m[1]) * 3600 + mm * 60 + ss;
            }
            // „Nh M" — godziny + gołe minuty bez jednostki (np. „1h30", „2 godz 15")
            if ((m = s.match(/^(\d+)\s*(?:h|g|godz[a-ząćęłńóśźż]*)\s*(\d+)$/))) {
                return (+m[1]) * 3600 + (+m[2]) * 60;
            }
            var pair = '(\\d+(?:[.,]\\d+)?)\\s*(' + nameRe + ')';
            if (!new RegExp('^(?:' + pair + '\\s*)+$').test(s)) return null;
            var total = 0, re = new RegExp(pair, 'g'), x;
            while ((x = re.exec(s))) {
                var f = dur[x[2]];
                if (f == null) return null;
                total += parseFloat(x[1].replace(',', '.')) * f;
            }
            return total;
        }
        return { units: t.units, base: t.base, parseSeconds: parseSeconds };
    })();
    // Czas trwania → MINUTY (zegar liczy w minutach). Deleguje do wspólnego prymitywu.
    function _parseDuration(str) {
        var sec = _TIME.parseSeconds(str);
        return sec == null ? null : sec / 60;
    }
    /* [EN] Sama godzina gubi informację o przekroczeniu północy — „za 6 h" o 23:00
       to 05:00 JUTRO, nie dziś. Dopisek tylko przy przesunięciu o ±dobę. */
    function _dayShift(mins) {
        var day = Math.floor(mins / 1440);
        if (day === 0) return '';
        if (day === 1) return ' (jutro)';
        if (day === -1) return ' (wczoraj)';
        return ' (' + (day > 0 ? '+' : '') + day + ' dni)';
    }
    function _fmtClock(mins) {
        mins = ((Math.round(mins) % 1440) + 1440) % 1440; // zawijanie przez północ
        var h = Math.floor(mins / 60), mi = mins % 60;
        return (h < 10 ? '0' : '') + h + ':' + (mi < 10 ? '0' : '') + mi;
    }
    function _fmtDuration(mins) {
        mins = Math.round(Math.abs(mins));
        var h = Math.floor(mins / 60), mi = mins % 60;
        if (h && mi) return h + ' h ' + mi + ' min';
        if (h) return h + ' h';
        return mi + ' min';
    }
    // [EN] Long spans: days/weeks/years — „1000 h" → „41 dni 16 h", not „1000 h".
    function _fmtDurationLong(mins) {
        mins = Math.round(Math.abs(mins));
        if (mins < 60) return mins + ' min';
        var parts = [];
        var DOBA = 1440, TYG = 10080, ROK = 525960; // [EN] factors from MATM0_DATA time base (s→min)
        if (mins >= ROK) {
            var y = Math.floor(mins / ROK);
            mins -= y * ROK;
            parts.push(y + ' ' + (y === 1 ? 'rok' : (y >= 2 && y <= 4 ? 'lata' : 'lat')));
        }
        if (mins >= TYG) {
            var w = Math.floor(mins / TYG);
            mins -= w * TYG;
            parts.push(w + ' tyg');
        }
        if (mins >= DOBA) {
            var d = Math.floor(mins / DOBA);
            mins -= d * DOBA;
            parts.push(d + ' ' + (d === 1 ? 'doba' : 'dni'));
        }
        if (mins >= 60) {
            var hr = Math.floor(mins / 60);
            mins -= hr * 60;
            if (hr) parts.push(hr + ' h');
        }
        if (mins > 0) parts.push(mins + ' min');
        return parts.length ? parts.join(' ') : '0 min';
    }
    // [EN] Seconds → czytelny timespan; krótkie → h+min, długie → dni/tyg/lata.
    function formatDurationSeconds(sec) {
        // [EN] ZNAK: `Math.abs` zjadał minus — „-90 min" pokazywało się jako
        // „1 h 30 min", czyli dokładnie odwrotnie niż jest.
        var neg = sec < 0;
        if (Math.abs(sec) < 59.9999995 && sec % 1) return _formatLocaleNumber(sec, 6) + ' s'; // pół sekundy to 0,5 s, nie „1 s”
        sec = Math.round(Math.abs(sec));
        var sign = neg && sec ? '-' : '';
        if (sec < 60) return sign + sec + ' s';
        // [EN] SEKUNDY: poniżej godziny pokazujemy je zamiast zaokrąglać w górę —
        // „90 s" to 1 min 30 s, a nie „2 min" (gubiło się pół minuty).
        if (sec < 3600) {
            var m = Math.floor(sec / 60), rs = sec % 60;
            return sign + m + ' min' + (rs ? ' ' + rs + ' s' : '');
        }
        var mins = sec / 60;
        return sign + (mins >= 1440 ? _fmtDurationLong(mins) : _fmtDuration(mins));
    }
    // Dokładny czas zegarowy z SEKUNDAMI (HH:MM:SS) — do pokazania, „z czego" zaokrąglono.
    function _fmtClockSec(mins) {
        var totalSec = ((Math.round(mins * 60) % 86400) + 86400) % 86400;
        var h = Math.floor(totalSec / 3600), mi = Math.floor((totalSec % 3600) / 60), s = totalSec % 60;
        var p = function(n) { return (n < 10 ? '0' : '') + n; };
        return p(h) + ':' + p(mi) + ':' + p(s);
    }
    // Czas zegarowy — „17:00 + 3h", „od 9:30 do 17:15", „17:00 - 9:30". „teraz" → evalDateExpression.
    /** @returns {EvaluateResult|null} */
    function evalClockExpression(raw) {
        var s = String(raw || '').trim();
        if (!s) return null;
        var low = s.toLowerCase();
        var m;
        // „od HH:MM do HH:MM" / „from HH:MM to HH:MM" / „between A and B" → czas trwania
        if ((m = low.match(/^(?:od|from)\s+(.+?)\s+(?:do|to)\s+(.+)$/))) {
            var a = _parseClockToken(m[1]), b = _parseClockToken(m[2]);
            if (a != null && b != null) {
                var diff = b - a; if (diff < 0) diff += 1440;
                return { text: _fmtDuration(diff), value: diff, kind: 'duration', exact: true };
            }
            return null;
        }
        if ((m = low.match(/^(?:pomi[eę]dzy|mi[eę]dzy|between)\s+(.+?)\s+(?:a|and)\s+(.+)$/))) {
            var ab = _parseClockToken(m[1]), bb = _parseClockToken(m[2]);
            if (ab != null && bb != null) {
                var diffB = bb - ab; if (diffB < 0) diffB += 1440;
                return { text: _fmtDuration(diffB), value: diffB, kind: 'duration', exact: true };
            }
            return null;
        }
        if ((m = low.match(/^(?:od|from)\s+(.+?)\s+(?:until|aż\s+do)\s+(.+)$/))) {
            var au = _parseClockToken(m[1]), bu = _parseClockToken(m[2]);
            if (au != null && bu != null) {
                var diffU = bu - au; if (diffU < 0) diffU += 1440;
                return { text: _fmtDuration(diffU), value: diffU, kind: 'duration', exact: true };
            }
            return null;
        }
        // „HH:MM - HH:MM" / „HH:MM to HH:MM" → różnica
        if ((m = low.match(/^(\d{1,2}:\d{2})\s*-\s*(\d{1,2}:\d{2})$/))) {
            var a2 = _parseClockToken(m[1]), b2 = _parseClockToken(m[2]);
            if (a2 != null && b2 != null) {
                // odejmowanie to odejmowanie: 12:00 − 13:30 = −1 h 30 min (było 22 h 30 min);
                // przez północ liczy „od 22:00 do 6:00”
                var diff2 = a2 - b2;
                return { text: (diff2 < 0 ? '-' : '') + _fmtDuration(Math.abs(diff2)), value: diff2, kind: 'duration', exact: true };
            }
            return null;
        }
        if ((m = low.match(/^(\d{1,2}:\d{2})\s+to\s+(\d{1,2}:\d{2})$/))) {
            var a3 = _parseClockToken(m[1]), b3 = _parseClockToken(m[2]);
            if (a3 != null && b3 != null) {
                var diff3 = b3 - a3; if (diff3 < 0) diff3 += 1440;
                return { text: _fmtDuration(diff3), value: diff3, kind: 'duration', exact: true };
            }
            return null;
        }
        // „za N godzin" / „time in 4 hours" / „N godzin temu" → godzina względem TERAZ.
        // Tylko jednostki ZEGAROWE — „za 3 tygodnie" musi zostać dla podsilnika DAT.
        if ((m = low.match(/^(?:czas|time|ktora\s+godzina|what\s+time)?\s*(?:za|in)\s+([\d.,]+)\s*([a-z]+)\s*(?:od\s+teraz|from\s+now)?\s*$/)) ||
            (m = low.match(/^([\d.,]+)\s*([a-z]+)\s+(?:temu|ago)\s*$/))) {
            var relBack = /temu|ago/.test(low);
            var relUnit = _plFold(m[2]);
            if (!_isDateUnit(relUnit)) {
                var relSec = _TIME.parseSeconds('1' + relUnit);
                if (relSec != null) {
                    var relMin = parseFloat(m[1].replace(',', '.')) * (relSec / 60);
                    if (isFinite(relMin)) {
                        var relTotal = _nowMinutes() + (relBack ? -relMin : relMin);
                        return { text: _fmtClock(relTotal) + _dayShift(relTotal), value: null, kind: 'clock', exact: true };
                    }
                }
            }
        }
        // „115 min po 11:00” / „115 minutes after 11:00” / „30 min przed 17:00”
        if ((m = low.match(new RegExp('^(.+?)\\s+(po|after|przed|before)\\s+(' + _CLOCK_TOKEN_RE + ')\\s*$')))) {
            var durRel = _parseDuration(m[1]);
            var baseRel = _parseClockToken(m[3]);
            if (baseRel != null && durRel != null) {
                var signRel = (m[2] === 'przed' || m[2] === 'before') ? -1 : 1;
                var resRel = baseRel + signRel * durRel;
                var isExactRel = Number.isInteger(resRel);
                return { text: _fmtClock(resRel) + _dayShift(resRel), value: null, kind: 'clock', exact: isExactRel,
                         exactText: isExactRel ? null : _fmtClockSec(resRel) };
            }
        }
        // „HH:MM + <trwanie>" / „5pm - 90 min" → nowy czas zegarowy
        if ((m = low.match(new RegExp('^(' + _CLOCK_TOKEN_RE + ')\\s*([+\\-])\\s*(.+)$')))) {
            var base = _parseClockToken(m[1]);
            var dur = _parseDuration(m[3]);
            // [EN] Goła liczba przy godzinie to GODZINY („3:45pm + 5" = 20:45) — jak Raycast.
            if (base != null && dur == null && /^\d+(?:[.,]\d+)?$/.test(m[3].trim())) {
                dur = parseFloat(m[3].trim().replace(',', '.')) * 60;
            }
            if (base != null && dur != null) {
                var res = base + (m[2] === '-' ? -dur : dur);
                // exact=false, gdy sekundy dały ułamek minuty → wyświetlany HH:MM jest zaokrąglony.
                // exactText = pełny HH:MM:SS „z czego" zaokrąglono (sygnał ≈, A2).
                var isExact = Number.isInteger(res);
                return { text: _fmtClock(res), value: null, kind: 'clock', exact: isExact,
                         exactText: isExact ? null : _fmtClockSec(res) };
            }
            return null;
        }
        // Sama godzina („20:00") — wynik zegarowy wraca do pola po „=" i z historii,
        // więc musi dać się odczytać. Wcześniej gołe HH:MM nie liczyło się wcale.
        // „16:9" (proporcja) tu NIE wpada — minuty muszą mieć dwie cyfry.
        if (/^\d{1,2}:\d{2}$/.test(low)) {
            var solo24 = _parseClockToken(low);
            if (solo24 != null) return { text: _fmtClock(solo24), value: null, kind: 'clock', exact: true };
        }
        return null;
    }

    /* ============================================================
       [PL] Podsilnik DAT (drugi najemca smart-parsera). Samowystarczalny:
            zależy WYŁĄCZNIE od MATM0_DATA (PL_MONTHS, PL_WEEKDAYS).
            „za 3 tygodnie", „ile dni do 1.09", „dziś + 90 dni", „1.09 + 2 tyg".
       ============================================================ */
    // [EN] PL + EN w jednym słowniku — parser dat ma być dwujęzyczny tak samo jak
    // dni tygodnia (_WD od zawsze rozumiało „monday"), a miesiące były tylko polskie.
    var _MONTHS = (function () {
        var out = {}, k;
        var pl = DATA.PL_MONTHS || {}, en = DATA.EN_MONTHS || {};
        for (k in pl) out[k] = pl[k];
        for (k in en) if (out[k] == null) out[k] = en[k];
        return out;
    })();
    var _PL_WEEKDAYS = DATA.PL_WEEKDAYS || [];

    var _todayOverride = null; // [EN] test hook — pin „today" for deterministic date tests
    var _nowOverride = null;   // [EN] test hook — pin „teraz" (full datetime)
    function _now() {
        if (_nowOverride) return new Date(_nowOverride.getTime());
        return new Date();
    }
    function _today() {
        if (_todayOverride) return new Date(_todayOverride.getTime());
        var d = new Date(); d.setHours(0, 0, 0, 0); return d;
    }
    // dzień musi istnieć w tym miesiącu: 30 lutego, 31.04 → brak wyniku (było: cicho 1–2 marca / 1 maja)
    function _validDMY(d, m, y) {
        if (!(m >= 1 && m <= 12 && d >= 1 && y >= 1 && y <= 9999)) return false;
        var leap = (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
        return d <= [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][m - 1];
    }
    function _fmtDate(d) {
        return d.getDate() + '.' + (d.getMonth() + 1) + '.' + d.getFullYear() + ' (' + _PL_WEEKDAYS[d.getDay()] + ')';
    }
    // „teraz" i wyniki z godziną — krótki format: 1.7.26 14:35 (środa)
    function _fmtNow(d) {
        var y = d.getFullYear() % 100;
        var p = function(n) { return (n < 10 ? '0' : '') + n; };
        return d.getDate() + '.' + (d.getMonth() + 1) + '.' + p(y) + ' ' + p(d.getHours()) + ':' + p(d.getMinutes())
            + ' (' + _PL_WEEKDAYS[d.getDay()] + ')';
    }
    // Data z godziną (pełny rok + dzień tygodnia) — offset czasowy na dacie bez „teraz".
    function _fmtDateTime(d) {
        var h = d.getHours(), mi = d.getMinutes();
        var p = function(n) { return (n < 10 ? '0' : '') + n; };
        return d.getDate() + '.' + (d.getMonth() + 1) + '.' + d.getFullYear() + ' ' + p(h) + ':' + p(mi)
            + ' (' + _PL_WEEKDAYS[d.getDay()] + ')';
    }
    function _fmtDateResult(d, moment) {
        if (moment) return _fmtNow(d);
        return (d.getHours() || d.getMinutes() || d.getSeconds()) ? _fmtDateTime(d) : _fmtDate(d);
    }
    function _fmtDays(n) { return n + ' ' + (Math.abs(n) === 1 ? 'dzień' : 'dni'); }
    function _isDateUnit(u) {
        u = _plFold(u);
        // [a-z] po fold — mobile często bez ą/ę/ć; fold w _plFold przed dopasowaniem.
        return /^(dni|dnia|dzien|tydzien|tygodni[a-z]*|tyg|miesi[a-z]*|lat[a-z]*|rok[a-z]*|roku|days?|weeks?|months?|years?)$/i.test(u);
    }
    function _applyDateUnit(d, n, u, sign) {
        n = Math.round(n) * sign;
        u = u.toLowerCase();
        // Konstruktor Date(y,m,d) — unika przesunięć DST przy setDate/setMonth (regresja 1.01+90dni).
        var y = d.getFullYear(), mo = d.getMonth(), da = d.getDate();
        if (/^tyg|^tydzie|^week/.test(u)) da += n * 7;
        else if (/^miesi|^month/.test(u)) mo += n;
        else if (/^(lat|rok|roku|year)/.test(u)) y += n;
        else da += n;
        // 31.01 + 1 miesiąc = 28.02 (ostatni dzień), nie 3.03 — jak w kalendarzu i w Excelu
        if (/^miesi|^month|^(lat|rok|roku|year)/.test(u)) da = Math.min(da, new Date(y, mo + 1, 0).getDate());
        d.setTime(new Date(y, mo, da).getTime());
    }
    // Kalendarz na pełnym momencie („teraz") — zachowuje godzinę (setDate, nie konstruktor).
    function _applyDateUnitKeepTime(d, n, u, sign) {
        n = Math.round(n) * sign;
        u = u.toLowerCase();
        if (/^tyg|^tydzie|^week/.test(u)) d.setDate(d.getDate() + n * 7);
        else if (/^miesi|^month|^(lat|rok|roku|year)/.test(u)) {
            // jak wyżej: 31.01 14:00 + 1 miesiąc = 28.02 14:00, bez przeskoku na marzec
            var mo2 = d.getMonth() + (/^miesi|^month/.test(u) ? n : 12 * n), day2 = d.getDate();
            d.setDate(1); d.setMonth(mo2);
            d.setDate(Math.min(day2, new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate()));
        }
        else d.setDate(d.getDate() + n);
    }
    // Prawa strona „+/- offsetu" daty: „5dni", „5 dni", „20h", „1h30" (spacje opcjonalne).
    function _parseDateOffsetOperand(str) {
        var raw = String(str || '').trim();
        if (!raw) return null;
        var low = _plFold(raw);
        var m = low.match(/^([\d.,]+)\s*([a-z]+)$/);
        if (m && _isDateUnit(m[2])) return { amount: parseFloat(m[1].replace(',', '.')), dateUnit: m[2] };
        var sec = _TIME.parseSeconds(raw);
        if (sec != null) return { seconds: sec };
        return null;
    }
    function _applyDateOffset(d, offset, sign, keepTime) {
        if (offset.seconds != null) d.setTime(d.getTime() + sign * offset.seconds * 1000);
        else if (offset.dateUnit != null) {
            if (keepTime) _applyDateUnitKeepTime(d, offset.amount, offset.dateUnit, sign);
            else _applyDateUnit(d, offset.amount, offset.dateUnit, sign);
        }
    }
    // Kotwica względna (dziś/jutro/…) + offset czasowy: licz od bieżącej godziny, pokaż sam dzień.
    function _blendNowClock(d) {
        var n = _now();
        d.setHours(n.getHours(), n.getMinutes(), n.getSeconds(), n.getMilliseconds());
    }
    function _resolveDateOffsetResult(anchor, offset, sign) {
        var d = new Date(anchor.d.getTime());
        if (anchor.relDay && offset.seconds != null) _blendNowClock(d); // jak „teraz", ale bez godziny w wyniku
        _applyDateOffset(d, offset, sign, !!anchor.moment);
        if (anchor.relDay && offset.seconds != null) return _fmtDate(d);
        return _fmtDateResult(d, !!anchor.moment);
    }
    // → { d: Date, hasYear: bool, moment?: bool, relDay?: bool } albo null. moment=true → kotwica z godziną („teraz").
    function _parseDateToken(str, allowShortSlash) {
        var s = _plFold(str);
        if (s === 'teraz' || s === 'now' || s === 'czas' || s === 'time') return { d: _now(), hasYear: true, moment: true };
        if (/^dzis$|^dzisiaj$|^today$/.test(s)) return { d: _today(), hasYear: true, relDay: true };
        if (s === 'jutro' || s === 'jutra' || s === 'tomorrow')    { var j = _today(); j.setDate(j.getDate() + 1); return { d: j, hasYear: true, relDay: true }; }
        if (s === 'pojutrze' || s === 'pojutrza') { var p = _today(); p.setDate(p.getDate() + 2); return { d: p, hasYear: true, relDay: true }; }
        if (s === 'wczoraj' || s === 'yesterday')  { var w = _today(); w.setDate(w.getDate() - 1); return { d: w, hasYear: true, relDay: true }; }
        var m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/); // ISO date
        if (m) { var y = +m[1], mo = +m[2], da = +m[3]; if (_validDMY(da, mo, y)) return { d: new Date(y, mo - 1, da), hasYear: true }; return null; }
        // ISO 8601 Zulu: 2026-03-15T14:30:00Z
        m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})t(\d{1,2}):(\d{2})(?::(\d{2}))?(?:\.\d+)?z$/);
        if (m) {
            var yZ = +m[1], moZ = +m[2], daZ = +m[3], hZ = +m[4], miZ = +m[5], sZ = +(m[6] || 0);
            if (_validDMY(daZ, moZ, yZ) && hZ <= 23 && miZ <= 59 && sZ <= 59) {
                return { d: new Date(Date.UTC(yZ, moZ - 1, daZ, hZ, miZ, sZ)), hasYear: true, moment: true };
            }
            return null;
        }
        // DD/MM/RRRR (dzień-najpierw jak w PL/EU; 4-cyfrowy rok nie koliduje ze zwykłym dzieleniem).
        // Dla 2-cyfrowego roku DD/MM/RR: tylko w kontekście dat (allowShortSlash) lub przy wiodącym zerze („01/04/26”).
        m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{2}|\d{4})$/);
        if (m) {
            var dS = +m[1], mS = +m[2], yS = +m[3];
            var is4 = m[3].length === 4;
            var leadZero = (m[1].length === 2 && m[1].charAt(0) === '0') || (m[2].length === 2 && m[2].charAt(0) === '0');
            if (is4 ? (yS >= 1900 && yS <= 2199) : (allowShortSlash || leadZero)) {
                if (!is4) yS += 2000;
                if (_validDMY(dS, mS, yS)) return { d: new Date(yS, mS - 1, dS), hasYear: true };
            }
            return null;
        }
        // DD.MM(.RRRR) GG:MM - data Z GODZINA. Tak wyglada nasz wlasny wynik „teraz"
        // („21.9.26 00:10"), wiec bez tego silnik nie umial go odczytac po „=".
        m = s.match(/^(\d{1,2})\.(\d{1,2})(?:\.(\d{2,4}))?\s+(\d{1,2}):(\d{2})$/);
        if (m) {
            var dT = +m[1], mT = +m[2], yT = m[3] ? +m[3] : _today().getFullYear();
            var hT = +m[4], miT = +m[5];
            if (m[3] && m[3].length === 2) yT += 2000;
            if (_validDMY(dT, mT, yT) && hT <= 23 && miT <= 59) {
                return { d: new Date(yT, mT - 1, dT, hT, miT, 0), hasYear: !!m[3], moment: true };
            }
            return null;
        }
        m = s.match(/^(\d{1,2})\.(\d{1,2})(?:\.(\d{2,4}))?$/); // DD.MM(.YYYY)
        if (m) {
            var d1 = +m[1], m1 = +m[2], y1 = m[3] ? +m[3] : _today().getFullYear();
            if (m[3] && m[3].length === 2) y1 += 2000;
            if (_validDMY(d1, m1, y1)) return { d: new Date(y1, m1 - 1, d1), hasYear: !!m[3] };
            return null;
        }
        m = s.match(/^(\d{1,2})\s+([a-z]+)\.?(?:\s+(\d{2,4}))?$/); // DD miesiąc [RRRR] — „25 grudnia", „25 Dec"
        if (m && _MONTHS[m[2]]) {
            var d2 = +m[1], m2 = _MONTHS[m[2]], y2 = m[3] ? +m[3] : _today().getFullYear();
            if (m[3] && m[3].length === 2) y2 += 2000;
            if (_validDMY(d2, m2, y2)) return { d: new Date(y2, m2 - 1, d2), hasYear: !!m[3], namedMonth: true };
        }
        m = s.match(/^([a-z]+)\.?\s+(\d{1,2})(?:\s*,)?(?:\s+(\d{2,4}))?$/); // miesiąc DD [RRRR] — „August 5"
        if (m && _MONTHS[m[1]]) {
            var m3 = _MONTHS[m[1]], d3 = +m[2], y3 = m[3] ? +m[3] : _today().getFullYear();
            if (m[3] && m[3].length === 2) y3 += 2000;
            if (_validDMY(d3, m3, y3)) return { d: new Date(y3, m3 - 1, d3), hasYear: !!m[3], namedMonth: true };
        }
        return null;
    }
    // PL dzień tygodnia (odmiany / bez diakrytyków) → indeks Date.getDay() (0=niedziela).
    var _WD = [
        { i: 0, re: /^niedziel|^sunday/ },
        { i: 1, re: /^poniedzia[łl]|^mon(day)?/ },
        { i: 2, re: /^wtork?|^tue(s(day)?)?/ },
        { i: 3, re: /^[śs]rod|^wed(nesday)?/ },
        { i: 4, re: /^czwart|^thu(rs(day)?)?/ },
        { i: 5, re: /^pi[ąa]t|^fri(day)?/ },
        { i: 6, re: /^sobot|^sat(urday)?/ }
    ];
    function _parseWeekday(w) {
        w = _plFold(w);
        w = String(w).toLowerCase();
        for (var i = 0; i < _WD.length; i++) if (_WD[i].re.test(w)) return _WD[i].i;
        return -1;
    }
    // Następne (sign +1) / poprzednie (sign −1) wystąpienie dnia tygodnia wd względem dziś (ściśle).
    function _weekdayDate(wd, sign) {
        var t = _today();
        var diff = sign > 0 ? ((wd - t.getDay() + 7) % 7) : ((t.getDay() - wd + 7) % 7);
        if (diff === 0) diff = 7; // „najbliższy <dziś-dzień>" = za tydzień
        t.setDate(t.getDate() + sign * diff);
        return t;
    }

    /** @returns {EvaluateResult|null} */
    function evalDateExpression(raw) {
        var s = String(raw || '').trim();
        if (!s) return null;
        var low = _plFold(s);
        var m;
        // DNI TYGODNIA — PL: najbliższy/następny; EN: next/nearest; wstecz: poprzedni/last
        if ((m = low.match(/^(?:najblizsz[a-z]*|nastepn[a-z]*|przyszl[a-z]*|next|nearest)\s+([a-z]+)\s*$/))) {
            var wdN = _parseWeekday(m[1]);
            if (wdN >= 0) return { text: _fmtDate(_weekdayDate(wdN, 1)), value: null };
        }
        if ((m = low.match(/^(?:poprzedni[a-z]*|ostatni[a-z]*|minion[a-z]*|last|previous)\s+([a-z]+)\s*$/))) {
            var wdP = _parseWeekday(m[1]);
            if (wdP >= 0) return { text: _fmtDate(_weekdayDate(wdP, -1)), value: null };
        }
        // Dzień tygodnia + offset: „poniedziałek za 3 tygodnie" / „monday in 3 weeks"
        if ((m = low.match(/^([a-z]+)\s+(?:za|in)\s*([\d.,]+)\s*([a-z]+)\s*$/))) {
            var wdOff = _parseWeekday(m[1]);
            if (wdOff >= 0 && _isDateUnit(m[3])) {
                var dWdOff = _today();
                _applyDateUnit(dWdOff, parseFloat(m[2].replace(',', '.')), m[3], 1);
                var diffWd = (wdOff - dWdOff.getDay() + 7) % 7;
                dWdOff.setDate(dWdOff.getDate() + diffWd);
                return { text: _fmtDate(dWdOff), value: null };
            }
        }
        // Kotwica dnia + offset: „dziś za 3 tygodnie" / „jutro za 2 dni" / „today in 3 weeks" (chip pod „dziś")
        if ((m = low.match(/^(dzis|dzisiaj|today|jutro|tomorrow|pojutrze|wczoraj|yesterday)\s+(?:za|in)\s*([\d.,]+)\s*([a-z]+)\s*$/)) && _isDateUnit(m[3])) {
            var dAnc = _parseDateToken(m[1]).d;
            _applyDateUnit(dAnc, parseFloat(m[2].replace(',', '.')), m[3], 1);
            return { text: _fmtDate(dAnc), value: null };
        }
        // „jaki/który/which/what day … <data>"
        if ((m = low.match(/^(?:jaki|ktory|which|what)\s+(?:to\s+)?(?:day(?:\s+of\s+week)?|dzien(?:\s+tygodnia)?)\s+(?:jest\s+|is\s+|to\s+|wypada\s+|bedzie\s+)?(.+)$/))) {
            var dWd = _parseDateToken(m[1].trim(), true);
            if (dWd) return { text: _fmtDate(dWd.d), value: null };
        }
        // „ile dni od A do B" / „how many days from A to B"
        if ((m = low.match(/^(?:ile\s+dni|how\s+many\s+days)\s+(?:od|from)\s+(.+?)\s+(?:do|to)\s+(.+)$/))) {
            var a = _parseDateToken(m[1], true), b = _parseDateToken(m[2], true);
            if (a && b) { var n = _dayDiff(a.d, b.d); return { text: _fmtDays(n), value: n }; }
            return null;
        }
        // „ile dni do B" / „how many days until B" / „ile dni od dziś do B"
        if ((m = low.match(/^(?:ile\s+dni|how\s+many\s+days|days|dni)\s+(?:(?:od|from)\s+(?:dzis|dzisiaj|today|teraz|now|czas|time)\s+)?(?:(?:do|zostalo\s+do|pozostalo\s+do)|(?:until|till|to|left\s+to))\s+(.+)$/))) {
            var b2 = _parseDateToken(m[1], true);
            if (b2) {
                if (!b2.hasYear && b2.d < _today()) b2.d.setFullYear(b2.d.getFullYear() + 1);
                var n2 = Math.round((b2.d.getTime() - _today().getTime()) / 86400000);
                return { text: _fmtDays(n2), value: n2 };
            }
            return null;
        }
        // „za N …" / „in N …"
        if ((m = low.match(/^(?:za|in)\s*([\d.,]+)\s*([a-z]+)\s*$/)) && _isDateUnit(m[2])) {
            var d3 = _today(); _applyDateUnit(d3, parseFloat(m[1].replace(',', '.')), m[2], 1);
            return { text: _fmtDate(d3), value: null };
        }
        // „N … temu" / „N … ago"
        if ((m = low.match(/^([\d.,]+)\s*([a-z]+)\s*(?:temu|ago)\s*$/)) && _isDateUnit(m[2])) {
            var d4 = _today(); _applyDateUnit(d4, parseFloat(m[1].replace(',', '.')), m[2], -1);
            return { text: _fmtDate(d4), value: null };
        }
        // „dziś / teraz / czas / time …" samodzielnie
        if ((m = low.match(/^(teraz|now|czas|time|dzis|dzisiaj|today|jutro|tomorrow|pojutrze|wczoraj|yesterday)\s*$/))) {
            var d6 = _parseDateToken(m[1]);
            if (d6) return { text: d6.moment ? _fmtNow(d6.d) : _fmtDate(d6.d), value: null };
        }
        // „90 dni + dziś" / „3 weeks + today" — offset przed kotwicą
        if ((m = low.match(/^([\d.,]+)\s*([a-z]+)\s*\+\s*(teraz|now|czas|time|dzis|dzisiaj|today|jutro|tomorrow|pojutrze|wczoraj|yesterday)\s*$/))) {
            var offRev = _parseDateOffsetOperand(m[1] + ' ' + m[2]);
            var anch = _parseDateToken(m[3]);
            if (offRev && anch) {
                return { text: _resolveDateOffsetResult(anch, offRev, 1), value: null };
            }
        }
        // „<data1> - <data2>” → różnica w dniach (np. „2026-12-25 - 2026-12-04”, „dziś - 11/04/26”).
        // Spacja wokół „-” albo brak ISO po lewej, żeby nie rozcinać myślników wewnątrz RRRR-MM-DD.
        var mDiff = low.match(/^(.+?)\s+-\s+(.+)$/) || (!/^\d{4}-/.test(low) && low.match(/^(.+?)-(.+)$/));
        if (mDiff) {
            var dl = _parseDateToken(mDiff[1].trim(), true);
            var dr = _parseDateToken(mDiff[2].trim(), true);
            var okL = dl && (dl.hasYear || dl.namedMonth || dl.relDay || dl.moment);
            var okR = dr && (dr.hasYear || dr.namedMonth || dr.relDay || dr.moment);
            if (okL && okR) {
                var diffD = _dayDiff(dr.d, dl.d);
                return { text: _fmtDays(diffD), value: diffD };
            }
        }
        // „<data> + offset" / „<data> - offset" — dni/tyg/mies + trwania czasowe (20h, 90min)
        if ((m = low.match(/^(.+?)\s*([+\-])\s*(.+)$/))) {
            var left = _parseDateToken(m[1].trim());
            var offset = _parseDateOffsetOperand(m[3].trim());
            // [EN] „August 5 + 5" = +5 DNI (jak w Raycaście). Tylko przy dacie
            // jednoznacznej — inaczej „2.5 + 5" (liczba!) zrobiłoby się datą.
            if (left && !offset && (left.namedMonth || left.hasYear || left.relDay || left.moment) &&
                /^\d+(?:[.,]\d+)?$/.test(m[3].trim())) {
                offset = { amount: parseFloat(m[3].trim().replace(',', '.')), dateUnit: 'dni' };
            }
            if (left && offset) {
                return { text: _resolveDateOffsetResult(left, offset, m[2] === '-' ? -1 : 1), value: null };
            }
        }
        // Samodzielny token daty/czasu (ISO Zulu, DD.MM.YYYY, …)
        var dAlone = _parseDateToken(s);
        // samo „1.5” / „12.5” to liczba z kropką, nie 1 maja — data dopiero z rokiem, godziną lub nazwą miesiąca
        if (dAlone && /^\d{1,2}\.\d{1,2}$/.test(s.trim())) dAlone = null;
        if (dAlone) return { text: _fmtDateResult(dAlone.d, !!dAlone.moment), value: null };
        return null;
    }

    /* ============================================================
       [PL] CZAS ROBOCZY — parytet z Raycastem („55h in workdays", „workhours in 2026").
            Model jawny i prosty: tydzień pn–pt, dzień roboczy = 8 h, BEZ świąt.
            Kalendarz świąt jest krajowy i ruchomy, więc zamiast po cichu zgadywać,
            dopisujemy założenie do wyniku — użytkownik widzi, co dostał.
       ============================================================ */
    var WORK_HOURS_PER_DAY = 8;
    function _workdaysInYear(y) {
        var n = 0, d = new Date(y, 0, 1);
        while (d.getFullYear() === y) {
            var wd = d.getDay();
            if (wd !== 0 && wd !== 6) n++;
            d.setDate(d.getDate() + 1);
        }
        return n;
    }
    /* [EN] Jawne „czytelnie" / „to timespan" (Raycast) — bez tego działała tylko
       automatyka przy gołej wartości („145 min”), a prośba wprost dawała pustkę. */
    function evalTimespanExpression(raw) {
        var s = _plFold(raw).trim().replace(/\s+/g, ' ');
        var m = s.match(/^(.+?)(?: (?:na|do|w|to|as|jako))? (?:timespan|czytelnie|czytelny czas|readable)$/);
        if (!m) return null;
        var sec = _TIME.parseSeconds(m[1]);
        if (sec == null || !isFinite(sec)) return null;
        return { value: sec / 60, unit: 'min', kind: 'duration', exact: true,
                 text: formatDurationSeconds(sec) };
    }
    function evalWorkTime(raw) {
        var s = _plFold(raw).trim().replace(/\s+/g, ' ');
        if (!s || !/robocz|work/.test(s)) return null;
        var m;
        var WD = '(?:dni(?:ach|ami)? roboczych|dni robocze|workdays?|working days?)';
        var WH = '(?:godzin(?:ach|y)? roboczych|godziny robocze|workhours?|working hours?)';
        // „55h w dniach roboczych" / „55h in workdays"
        if ((m = s.match(new RegExp('^(.+?) (?:w|we|in|na|do|to) ' + WD + '$')))) {
            var secD = _TIME.parseSeconds(m[1]);
            if (secD != null) {
                var days = secD / 3600 / WORK_HOURS_PER_DAY;
                return { value: days, unit: null, kind: 'number',
                         text: _formatLocaleNumber(days, 2) + ' dni roboczych (po ' + WORK_HOURS_PER_DAY + ' h)' };
            }
        }
        // „3 dni robocze w godzinach" / „2 workdays in hours"
        if ((m = s.match(new RegExp('^([\\d.,]+) ' + WD + ' (?:w|we|in|na|do|to) (?:godzin[a-z]*|hours?|h)$')))) {
            var nd = parseFloat(m[1].replace(',', '.'));
            if (isFinite(nd)) {
                var hrs = nd * WORK_HOURS_PER_DAY;
                return { value: hrs, unit: null, kind: 'number',
                         text: _formatLocaleNumber(hrs, 2) + ' h (po ' + WORK_HOURS_PER_DAY + ' h)' };
            }
        }
        // „workhours in 2026" / „godziny robocze w 2026"
        if ((m = s.match(new RegExp('^' + WH + ' (?:w|we|in) (\\d{4})$')))) {
            var wdH = _workdaysInYear(+m[2] || +m[1]);
            var total = wdH * WORK_HOURS_PER_DAY;
            return { value: total, unit: null, kind: 'number',
                     text: _formatLocaleNumber(total, 0) + ' h (' + wdH + ' dni × ' + WORK_HOURS_PER_DAY + ' h, pn–pt, bez świąt)' };
        }
        // „workdays in 2026" / „dni robocze w 2026"
        if ((m = s.match(new RegExp('^' + WD + ' (?:w|we|in) (\\d{4})$')))) {
            var wdD = _workdaysInYear(+m[2] || +m[1]);
            return { value: wdD, unit: null, kind: 'number',
                     text: wdD + ' dni roboczych (pn–pt, bez świąt)' };
        }
        return null;
    }

    /* [PL] ILE ZOSTAŁO / ILE MINĘŁO / NUMER TYGODNIA — parytet z Raycastem 2.12
       („days left in this month”, „hours left in today”, „days since march”, „week 44 2026”).
       Dni liczymy kalendarzowo bez dzisiejszego: 14.11 → do końca listopada zostało 16 dni. */
    function _isoWeek(d) { // [EN] ISO 8601: tydzień z czwartkiem; zwraca { week, year }
        var t = new Date(d.getFullYear(), d.getMonth(), d.getDate());
        t.setDate(t.getDate() + 3 - (t.getDay() + 6) % 7);
        var y = t.getFullYear(), jan4 = new Date(y, 0, 4);
        var w = 1 + Math.round(((t.getTime() - jan4.getTime()) / 86400000 - 3 + (jan4.getDay() + 6) % 7) / 7);
        return { week: w, year: y };
    }
    function _isoWeekStart(week, year) {
        var jan4 = new Date(year, 0, 4);
        var mon = new Date(year, 0, 4 - (jan4.getDay() + 6) % 7);
        mon.setDate(mon.getDate() + (week - 1) * 7);
        return mon;
    }
    function _dayDiff(a, b) { // [EN] pełne dni kalendarzowe b − a (odporne na zmianę czasu)
        return Math.round((Date.UTC(b.getFullYear(), b.getMonth(), b.getDate()) -
            Date.UTC(a.getFullYear(), a.getMonth(), a.getDate())) / 86400000);
    }
    function _periodEnd(kind, now) { // [EN] chwila końca okresu (północ po ostatnim dniu)
        var t = new Date(now.getFullYear(), now.getMonth(), now.getDate());
        if (kind === 'day') t.setDate(t.getDate() + 1);
        else if (kind === 'week') t.setDate(t.getDate() + 7 - (t.getDay() + 6) % 7);
        else if (kind === 'month') t = new Date(now.getFullYear(), now.getMonth() + 1, 1);
        else t = new Date(now.getFullYear() + 1, 0, 1);
        return t;
    }
    function _periodKind(w) {
        if (/^(?:dni[a-z]*|dzien|dzis|dzisiaj|today|day)$/.test(w)) return 'day';
        if (/^(?:tydz[a-z]*|tygodni[a-z]*|week)$/.test(w)) return 'week';
        if (/^(?:miesi[a-z]*|month)$/.test(w)) return 'month';
        if (/^(?:rok|roku|year)$/.test(w)) return 'year';
        return null;
    }
    function _unitKind(w) {
        if (/^(?:dni|dnia|dzien|days?)$/.test(w)) return 'days';
        if (/^(?:godzin[a-z]*|godz|h|hours?)$/.test(w)) return 'hours';
        if (/^(?:minut[a-z]*|min|minutes?)$/.test(w)) return 'minutes';
        if (/^(?:tygodni[a-z]*|tydzien|weeks?)$/.test(w)) return 'weeks';
        if (/^(?:sekund[a-z]*|sek|s|seconds?)$/.test(w)) return 'seconds';
        return null;
    }
    function _remainingResult(unit, period) {
        var now = _now(), end = _periodEnd(period, now);
        if (unit === 'days') {
            var n = _dayDiff(now, end) - 1;
            return { text: _fmtDays(n), value: n, kind: 'date' };
        }
        if (unit === 'weeks') {
            var wk = (_dayDiff(now, end) - 1) / 7;
            return { value: parseFloat(wk.toFixed(2)), unit: null, kind: 'number',
                     text: _formatLocaleNumber(wk, 1) + ' tyg.' };
        }
        return _untilResult(unit, Math.max(0, Math.round((end.getTime() - now.getTime()) / 1000)));
    }
    // Wynik „ile minut/godzin/sekund do …” z liczby sekund od teraz.
    function _untilResult(unit, sec) {
        if (unit === 'seconds') return { value: sec, unit: 's', kind: 'duration', text: _formatLocaleNumber(sec, 0) + ' s' };
        if (unit === 'minutes') {
            var mn = Math.floor(sec / 60);
            return { value: mn, unit: 'min', kind: 'duration', text: _formatLocaleNumber(mn, 0) + ' min' };
        }
        // [EN] pytanie o GODZINY → wynik w godzinach („1 158 h 38 min”), nie w tygodniach
        var hh = Math.floor(sec / 3600), mm = Math.floor((sec % 3600) / 60);
        var hTxt = sec === 0 ? '0 h' : sec < 3600 ? formatDurationSeconds(sec)
            : _formatLocaleNumber(hh, 0) + ' h' + (mm ? ' ' + mm + ' min' : '');
        return { value: sec / 3600, unit: null, kind: 'duration', text: hTxt };
    }
    function evalPeriodRemaining(raw) {
        var s = _plFold(raw).trim().replace(/\s+/g, ' ').replace(/[?!.]+$/, '');
        if (!s) return null;
        var m, k, u;
        // „ile dni do końca miesiąca”, „ile godzin zostało do końca dnia”
        if ((m = s.match(/^(?:ile )?([a-z]+) (?:(?:zostalo|pozostalo|zostaje) )?do konca (?:tego |biezacego )?([a-z]+)$/)) &&
            (u = _unitKind(m[1])) && (k = _periodKind(m[2]))) return _remainingResult(u, k);
        // „days left in this month”, „hours left in today”, „days remaining in 2026”
        if ((m = s.match(/^(?:how many )?([a-z]+) (?:left|remaining) (?:in|of|until the end of) (?:this |the )?([a-z]+)$/)) &&
            (u = _unitKind(m[1])) && (k = _periodKind(m[2]))) return _remainingResult(u, k);
        // „ile godzin do 25 listopada”, „ile minut do 26.11 12:00”, „hours until tomorrow”.
        // Liczone OD TERAZ do początku dnia (albo do podanej godziny) — nie „dni × 24”,
        // bo wtedy o 19:15 dzień przed datą wychodziło równe 24 h.
        if ((m = s.match(/^(?:ile |how many )?([a-z]+) (?:(?:zostalo|pozostalo|zostaje|jeszcze|left) )?(?:do|until|till|to) (.+)$/)) &&
            (u = _unitKind(m[1])) && (u === 'hours' || u === 'minutes' || u === 'seconds') && !/^konca /.test(m[2])) {
            var tok = _parseDateToken(m[2].trim());
            if (tok) {
                var nowU = _now(), endU = tok.d;
                // bez roku i już po dacie → najbliższa przyszła (jak w „ile dni do 1.09”)
                if (!tok.hasYear && endU < _today()) endU.setFullYear(endU.getFullYear() + 1);
                return _untilResult(u, Math.max(0, Math.round((endU.getTime() - nowU.getTime()) / 1000)));
            }
        }
        // „ile do 15:00”, „until 3pm”, „time until 17:30” → ile czasu od teraz (przez północ = jutro)
        if ((m = s.match(/^(?:ile (?:czasu |godzin |(minut) )?(?:zostalo |jeszcze )?do|(?:time |how long )?(?:left )?until|do) (\d{1,2}(?::\d{2})?(?: ?(?:am|pm))?)$/))) {
            var askMin = !!m[1]; m = [m[0], m[2]];
            var tgt = _parseClockToken(m[1]);
            if (tgt != null && /:|am|pm/.test(m[1])) {
                var nowD = _now(), diffMin = tgt - (nowD.getHours() * 60 + nowD.getMinutes() + nowD.getSeconds() / 60);
                if (diffMin <= 0) diffMin += 1440;
                return { value: diffMin, unit: null, kind: 'duration',
                         text: askMin ? _formatLocaleNumber(Math.round(diffMin), 0) + ' min' : formatDurationSeconds(Math.round(diffMin) * 60) };
            }
        }
        // „ile dni do piątku”, „days until friday”, „do niedzieli” → najbliższy taki dzień (dziś → za tydzień)
        if ((m = s.match(/^(?:ile dni (?:zostalo )?do|(?:how many )?days (?:left )?until|until|do) ([a-z]+)$/))) {
            var wdU = _parseWeekday(m[1]);
            if (wdU >= 0) { var nU = _dayDiff(_today(), _weekdayDate(wdU, 1)); return { text: _fmtDays(nU), value: nU, kind: 'date' }; }
        }
        // „days since march”, „dni od marca”, „ile dni minęło od 1.3”
        if ((m = s.match(/^(?:how many )?(?:days|dni) since (.+)$/)) ||
            (m = s.match(/^(?:ile )?dni (?:minelo |uplynelo )?od (.+)$/))) {
            var sinceTok = m[1].trim(), from = null, mo = _MONTHS[sinceTok];
            if (mo) {
                from = new Date(_today().getFullYear(), mo - 1, 1);
                if (from > _today()) from.setFullYear(from.getFullYear() - 1);
            } else {
                var p = _parseDateToken(sinceTok);
                if (p) { from = p.d; if (!p.hasYear && from > _today()) from.setFullYear(from.getFullYear() - 1); }
            }
            if (from) { var n = _dayDiff(from, _today()); return { text: _fmtDays(n), value: n, kind: 'date' }; }
        }
        // „week 44 2026”, „tydzień 44”, „44 tydzień 2026” → zakres pn–nd
        if ((m = s.match(/^(?:week|tydzien|tyg\.?)(?: nr| numer)? (\d{1,2})(?: (\d{4}))?$/)) ||
            (m = s.match(/^(\d{1,2})\.? (?:week|tydzien)(?: (\d{4}))?$/))) {
            var wn = +m[1], wy = m[2] ? +m[2] : _today().getFullYear();
            if (wn >= 1 && wn <= 53) {
                var st = _isoWeekStart(wn, wy);
                if (_isoWeek(st).week !== wn) return null; // [EN] rok bez 53. tygodnia
                var en = new Date(st); en.setDate(en.getDate() + 6);
                return { text: _fmtDate(st) + ' – ' + _fmtDate(en), value: null, kind: 'date' };
            }
        }
        // „który tydzień”, „numer tygodnia”, „week number”, „który tydzień 25.12”
        if ((m = s.match(/^(?:(?:ktory|jaki) (?:to |mamy )?(?:jest )?tydzien|numer tygodnia|nr tygodnia|tydzien roku|(?:current |what )?week(?: number| of year)?|week number of|which week)(?: (?:jest |dla |of |is |for )?(.+))?$/))) {
            var dd = m[1] ? _parseDateToken(m[1].trim()) : { d: _today() };
            if (dd) {
                var iw = _isoWeek(dd.d);
                return { value: iw.week, unit: null, kind: 'number', text: 'tydzień ' + iw.week + ' (' + iw.year + ')' };
            }
        }
        return null;
    }

    /* [PL] FORMAT LICZBY — zaokrąglanie do kroku, ułamek zwykły, systemy liczbowe (Raycast 2.12:
       „3.3 to nearest quarter”, „1.75 as improper”, bazy do 36). `inner` liczy lewą stronę pełnym silnikiem. */
    /** @type {[RegExp, number][]} */
    var _ROUND_STEPS = [
        [/^(?:quarter|cwiartk[a-z]*|czwart[a-z]*)$/, 0.25], [/^(?:half|polow[a-z]*|pol)$/, 0.5],
        [/^(?:tenth|dziesiat[aej]j?|dziesiatej czesci)$/, 0.1], [/^(?:hundredth|setn[a-z]*)$/, 0.01],
        [/^(?:whole(?: number)?|integer|calosci|calkowit[a-z]*|jednosci|one)$/, 1],
        [/^(?:ten|tens|dziesiat(?:k[a-z]*|ek))$/, 10], [/^(?:hundreds?|set(?:k[a-z]*|ek))$/, 100],
        [/^(?:thousands?|tysi[a-z]*)$/, 1000]
    ];
    function _roundStep(w) {
        w = w.trim();
        for (var i = 0; i < _ROUND_STEPS.length; i++) if (_ROUND_STEPS[i][0].test(w)) return _ROUND_STEPS[i][1];
        if (/^[\d.,]+$/.test(w)) { var n = parseFloat(w.replace(',', '.')); return n > 0 ? n : null; }
        return null;
    }
    function _toFraction(v) { // [EN] ułamek łańcuchowy, mianownik ≤ 10 000; null gdy v nie jest „ładnym” ułamkiem
        if (!isFinite(v)) return null;
        var sign = v < 0 ? -1 : 1, x = Math.abs(v), h1 = 1, h0 = 0, k1 = 0, k0 = 1, b = x;
        for (var i = 0; i < 40; i++) {
            var a = Math.floor(b), h2 = a * h1 + h0, k2 = a * k1 + k0;
            if (k2 > 10000) break;
            h0 = h1; h1 = h2; k0 = k1; k1 = k2;
            if (Math.abs(x - h1 / k1) <= 1e-9 * Math.max(1, x)) return { n: sign * h1, d: k1 };
            if (b - a < 1e-12) break;
            b = 1 / (b - a);
        }
        return null;
    }
    /** @type {[RegExp, number][]} */
    var _BASES = [
        [/^(?:hex|hexadecimal|szesnastkow[a-z]*)$/, 16], [/^(?:bin|binary|binarn[a-z]*|dwojkow[a-z]*)$/, 2],
        [/^(?:oct|octal|osemkow[a-z]*)$/, 8], [/^(?:dec|decimal|dziesietn[a-z]*)$/, 10]
    ];
    function evalNumberFormat(raw, inner) {
        var s = _plFold(raw).trim().replace(/\s+/g, ' ');
        var m, r, v, w, step, dec;
        function num(e) {
            if (/^-?\d+(?:[.,]\d+)?$/.test(e.trim())) return { value: parseFloat(e.replace(',', '.')), unit: null }; // [EN] „3.3” sam = data
            var x = inner(e); return x && x.value != null && isFinite(x.value) && x.text == null ? x : null; }
        // ── zaokrąglanie: „zaokrąglij 23,456 do 1 miejsca”, „round 1234 to hundreds”, „3,3 do najbliższej ćwiartki”, „1234 as % on 123 to 4 dp”
        if ((m = s.match(/^(?:zaokraglij|round)\s+(.+?)\s+(?:do|to)\s+(?:the\s+)?(?:nearest\s+|najblizsz[a-z]*\s+)?(.+)$/)) ||
            (m = s.match(/^(.+?)\s+(?:zaokraglone\s+|rounded\s+)?(?:do|to)\s+(?:the\s+)?(?:nearest|najblizsz[a-z]*)\s+(.+)$/)) ||
            (m = s.match(/^(.+?)\s+(?:do|to)\s+(\d{1,2}\s*(?:dp|d\.p\.|miejsc[a-z]*|decimals?|places?|decimal places?|cyfr[a-z]*)(?:\s+po\s+przecinku)?)$/))) {
            w = m[2];
            if ((dec = w.match(/^(\d{1,2})\s*(?:dp|d\.p\.|miejsc[a-z]*|decimals?|places?|decimal places?|cyfr[a-z]*)(?:\s+po\s+przecinku)?$/))) {
                var dp = +dec[1];
                if ((r = num(m[1]))) {
                    var p10 = Math.pow(10, dp);
                    v = Math.round(r.value * p10) / p10;
                    if (Object.is(v, -0)) v = 0;
                    return { value: v, unit: r.unit || null, kind: r.kind || 'number', exact: true };
                }
            } else {
                step = _roundStep(w);
                if (step && (r = num(m[1]))) {
                    v = parseFloat((Math.round(r.value / step) * step).toPrecision(12));
                    return { value: v, unit: r.unit || null, kind: r.kind || 'number', exact: true };
                }
            }
        }
        // ── ułamek: „1,75 jako ułamek” → 7/4, „1,75 jako liczba mieszana” → 1 3/4
        if ((m = s.match(/^(.+?)\s+(?:as|jako|na)\s+(?:(?:an?\s+)?improper(?:\s+fraction)?|fraction|ulamek(?:\s+(?:niewlasciwy|zwykly))?|ulamki?\s+zwykl[a-z]*)$/)) ||
            (m = s.match(/^(.+?)\s+(?:as|jako|na)\s+(?:(?:a\s+)?mixed(?:\s+(?:number|fraction))?|liczb[ae]\s+mieszan[a-z]*|ulamek\s+mieszany)$/))) {
            var mixed = /mixed|mieszan/.test(s.slice(m[1].length));
            if ((r = num(m[1])) && !r.unit) {
                var f = _toFraction(r.value);
                if (!f) return { value: r.value, unit: null, kind: 'number', text: 'brak dokładnego ułamka' };
                var txt;
                if (f.d === 1) txt = String(f.n);
                else if (mixed && Math.abs(f.n) > f.d) {
                    var whole = Math.trunc(f.n / f.d);
                    txt = whole + ' ' + Math.abs(f.n - whole * f.d) + '/' + f.d;
                } else txt = f.n + '/' + f.d;
                return { value: r.value, unit: null, kind: 'number', text: txt, exact: true };
            }
        }
        // ── systemy liczbowe: „255 na hex”, „255 w systemie 36”, „0xff na bin”
        if ((m = s.match(/^(.+?)\s+(?:na|to|in|w|jako|as)\s+(?:(?:systemie|system|base|podstawie|bazie)\s+(\d{1,2})|(?:system[a-z]*\s+)?([a-z]+))$/))) {
            var base = m[2] ? +m[2] : 0;
            if (!base && m[3]) for (var i = 0; i < _BASES.length; i++) if (_BASES[i][0].test(m[3])) base = _BASES[i][1];
            if (base >= 2 && base <= 36 && (r = num(m[1])) && !r.unit && Number.isInteger(r.value) && Math.abs(r.value) <= Number.MAX_SAFE_INTEGER) {
                var digits = Math.abs(r.value).toString(base).toUpperCase(), sg = r.value < 0 ? '-' : '';
                var pre = base === 16 ? '0x' : base === 2 ? '0b' : base === 8 ? '0o' : '';
                var out = base === 10 ? String(r.value) : (pre ? sg + pre + digits : sg + digits + ' (system ' + base + ')');
                return { value: r.value, unit: null, kind: 'number', text: out, exact: true };
            }
        }
        return null;
    }
    function _expandBaseLiterals(s) { // [EN] 0xff / 0b1010 / 0o17 → dziesiętnie (BigInt, bez utraty precyzji)
        return String(s).replace(/(^|[^\w.,])0([xbo])([0-9a-f]+)(?![\w.])/gi, function (m, pre, k, d) {
            var base = { x: 16, b: 2, o: 8 }[k.toLowerCase()];
            var ok = base === 16 ? /^[0-9a-f]+$/i.test(d) : base === 2 ? /^[01]+$/.test(d) : /^[0-7]+$/.test(d);
            return ok ? pre + BigInt('0' + k.toLowerCase() + d).toString() : m;
        });
    }

    /* [PL] NAUKA — tempo biegu, czas transferu, stałe fizyczne, nuty, masa molowa (Raycast 2.12).
       Wszystko offline: małe tabele, zero sieci. */
    var _PHYS_CONST = [ // [EN] fraza → wyrażenie; z jednostką silnika tam, gdzie ją zna (konwersje działają)
        [/\b(?:pr[eę]dko[sś][cć]\s+[sś]wiat[lł]a|speed\s+of\s+light)\b/gi, '299792458 m/s'],
        [/\b(?:pr[eę]dko[sś][cć]\s+d[zź]wi[eę]ku|speed\s+of\s+sound)\b/gi, '343 m/s'],
        [/\b(?:przyspieszeni[ea]\s+ziemskie(?:go)?|standard\s+gravity|grawitacj[ai]\s+ziemsk[a-z]*)\b/gi, '9.80665'],
        [/\b(?:sta[lł][aą]\s+avogadra|avogadro(?:'s)?\s+(?:number|constant))\b/gi, '(6.02214076*10^(23))'],
        [/\b(?:sta[lł][aą]\s+plancka|planck(?:'s)?\s+constant)\b/gi, '(6.62607015*10^(-34))'],
        [/\b(?:sta[lł][aą]\s+boltzmanna|boltzmann(?:'s)?\s+constant)\b/gi, '(1.380649*10^(-23))'],
        [/\b(?:[lł]adun(?:ek|ku)\s+elementarn[a-z]*|elementary\s+charge)\b/gi, '(1.602176634*10^(-19))'],
        [/\b(?:sta[lł][aą]\s+grawitacji|gravitational\s+constant)\b/gi, '(6.6743*10^(-11))'],
        [/\b(?:sta[lł][aą]\s+gazowa|gas\s+constant)\b/gi, '8.314462618']
    ];
    function _expandPhysConstants(s) {
        if (!/[a-ząćęłńóśźż]{4}/i.test(s)) return s;
        for (var i = 0; i < _PHYS_CONST.length; i++) s = s.replace(_PHYS_CONST[i][0], _PHYS_CONST[i][1]);
        return s;
    }
    var _NOTE_SEMI = { c: 0, d: 2, e: 4, f: 5, g: 7, a: 9, b: 11, h: 11 };
    var _NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
    function _paceSec(mm, ss) { return (+mm) * 60 + (+ss); }
    function _fmtPace(sec) { sec = Math.round(sec); return Math.floor(sec / 60) + ':' + (sec % 60 < 10 ? '0' : '') + (sec % 60); }
    /* [PL] REAKCJE (etap chemii K1): wynik i komunikaty buduje js/chem-balance.js (evaluate), kroki js/chem-steps.js. */
    function evalChemistry(raw) {
        var ch = _chem();
        if (!ch) return null;
        var ox = ch.OX ? ch.OX.evaluate(String(raw || '')) : null; // [EN] „stopnie utlenienia K2Cr2O7” (K2a, js/chem-ox.js)
        return ox || ch.B.evaluate(String(raw || ''));
    }
    /* „H₂SO₄: 2 × 1,008 + 32,06 + 4 × 15,999” i składniki po kolei */
    function _molarExplain(P, sp) {
        var parts = P.massParts(sp).map(function (/** @type {{el: string, n: number, mass: number}} */ p) {
            var one = _formatLocaleNumber(p.mass, 5), sum = (p.n === 1 ? '' : p.n + ' × ') + one;
            return { sum: sum, row: [p.el, sum + (p.n === 1 ? '' : ' = ' + _formatLocaleNumber(p.n * p.mass, 4))] };
        });
        return { title: P.speciesText(sp) + ': ' + parts.map(function (p) { return p.sum; }).join(' + '), textRows: parts.map(function (p) { return p.row; }) };
    }
    function evalScience(raw) {
        var t = String(raw || '').trim().replace(/\s+/g, ' ');
        var s = _plFold(t), m, v;
        // ── masa molowa: „masa molowa C6H12O6”, „molar mass of H2O” (wzór czytany z wielkością liter)
        if ((m = t.match(/^(?:masa\s+molowa|molar\s+mass)(?:\s+(?:of|z|dla))?\s+(\S+)$/i))) {
            var ch = _chem(), sp = ch ? ch.P.parseSpecies(m[1]) : null; // [EN] hydraty (CuSO4·5H2O), jony, nawiasy [] — tabela CIAAW
            v = sp ? ch.P.molarMass(sp) : null;
            if (ch && v != null) {
                v = parseFloat(v.toFixed(3));
                return { value: v, unit: 'g/mol', kind: 'number', exact: false, text: _formatLocaleNumber(v, 3) + ' g/mol', explain: _molarExplain(ch.P, sp) };
            }
            return null;
        }
        // ── tempo → prędkość: „5:00 min/km na km/h”, „tempo 5:30/km”
        if ((m = s.match(/^(?:tempo |pace )?(\d{1,2}):(\d{2}) ?(?:min)? ?\/ ?(km|mi|mile|mila)(?: (?:na|in|to|w|jako|as) (km\/h|kmh|kph|mph))?$/))) {
            var perUnitKm = /^mi/.test(m[3]) ? 1.609344 : 1, pace = _paceSec(m[1], m[2]);
            if (pace > 0) {
                var kmh = perUnitKm * 3600 / pace, toMph = m[4] === 'mph' || (!m[4] && perUnitKm !== 1);
                v = toMph ? kmh / 1.609344 : kmh;
                return { value: parseFloat(v.toFixed(2)), unit: toMph ? 'mph' : 'km/h', kind: 'physical', exact: false };
            }
        }
        // ── prędkość → tempo: „12 km/h na tempo”, „10 mph to pace”
        if ((m = s.match(/^([\d.,]+) ?(km\/h|kmh|kph|mph) (?:na|in|to|w|jako|as) (?:tempo|pace|min\/km|min\/mi)$/))) {
            v = parseFloat(m[1].replace(',', '.'));
            if (v > 0) {
                var perMile = m[2] === 'mph' || /min\/mi$/.test(s);
                var kmhIn = m[2] === 'mph' ? v * 1.609344 : v;
                var secPer = (perMile ? 1.609344 : 1) * 3600 / kmhIn;
                return { value: secPer / 60, unit: null, kind: 'duration', text: _fmtPace(secPer) + ' min/' + (perMile ? 'mi' : 'km') };
            }
        }
        // ── czas biegu: „10 km w tempie 5:00”, „21,1 km at 4:45/km”
        if ((m = s.match(/^([\d.,]+) ?(km|mi) (?:w tempie|przy tempie|tempem|at|at pace) (\d{1,2}):(\d{2}) ?(?:min)? ?(?:\/ ?(?:km|mi))?$/))) {
            v = parseFloat(m[1].replace(',', '.')) * _paceSec(m[3], m[4]);
            if (isFinite(v) && v > 0) return { value: v / 60, unit: null, kind: 'duration', text: formatDurationSeconds(v) };
        }
        // ── transfer: „1 TB przy 100 Mbps”, „transfer 4 GB at 50 MB/s” (B = bajty, b = bity)
        if ((m = t.match(/^(?:(?:transfer|pobierz|pobranie|pobieranie|wys[lł]anie|upload|download)\s+)?([\d.,]+)\s*([kKMGTP]?)(i?)([bB])\s+(?:at|przy|po|@|z\s+pr[eę]dko[sś]ci[aą])\s+([\d.,]+)\s*([kKMGT]?)(bps|bit\/s|b\/s|B\/s|Bps)$/))) {
            var P = { '': 1, k: 1e3, K: 1e3, M: 1e6, G: 1e9, T: 1e12, P: 1e15 };
            var Pi = { '': 1, k: 1024, K: 1024, M: 1048576, G: 1073741824, T: 1099511627776, P: 1125899906842624 };
            var sizeBits = parseFloat(m[1].replace(',', '.')) * (m[3] ? Pi : P)[m[2]] * (m[4] === 'B' ? 8 : 1);
            var rateBits = parseFloat(m[5].replace(',', '.')) * P[m[6]] * (/^B/.test(m[7]) ? 8 : 1);
            if (sizeBits > 0 && rateBits > 0) {
                v = sizeBits / rateBits;
                return { value: v / 60, unit: null, kind: 'duration', text: formatDurationSeconds(v) };
            }
        }
        // ── nuta → Hz: „a4 na hz” = 440 Hz, „c#5 to hz” (B/H = si)
        if ((m = s.match(/^([a-h])(#|is|s|b|es)?(-?\d) (?:na|to|in|w) (?:hz|herc[a-z]*)$/))) {
            var semi = _NOTE_SEMI[m[1]] + (m[2] === '#' || m[2] === 'is' ? 1 : m[2] ? -1 : 0);
            var midi = 12 * (+m[3] + 1) + semi;
            v = parseFloat((440 * Math.pow(2, (midi - 69) / 12)).toFixed(2));
            return { value: v, unit: 'Hz', kind: 'physical', exact: false };
        }
        // ── Hz → nuta: „440 hz na nutę”, „300 Hz to note”
        if ((m = s.match(/^([\d.,]+) ?hz (?:na|to|in|w|jako|as) (?:nut[aeęy]|note|dzwiek)$/))) {
            v = parseFloat(m[1].replace(',', '.'));
            if (v > 0) {
                var mf = 69 + 12 * Math.log2(v / 440), mr = Math.round(mf), cents = Math.round((mf - mr) * 100);
                var name = _NOTE_NAMES[((mr % 12) + 12) % 12] + (Math.floor(mr / 12) - 1);
                return { value: v, unit: null, kind: 'number',
                         text: name + (cents ? ' ' + (cents > 0 ? '+' : '−') + Math.abs(cents) + ' ct' : '') };
            }
        }
        return null;
    }

    // Procent upływu okresu: „ile % dnia", „ile % roku minęło", „day percentage".
    /** @returns {EvaluateResult|null} */
    function evalPeriodPercentage(raw) {
        var s = _plFold(raw).trim();
        if (!s) return null;
        var now = _now();
        var pct, label;
        if (/^(?:ile\s+%\s+dni[a-z]*|ile\s+procent\s+dni[a-z]*|day\s+percentage|what\s+percent\s+of\s+the\s+day|what\s+%\s+of\s+the\s+day)\s*$/.test(s)) {
            var dayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
            var dayEnd = new Date(dayStart); dayEnd.setDate(dayEnd.getDate() + 1);
            pct = (now.getTime() - dayStart.getTime()) / (dayEnd.getTime() - dayStart.getTime()) * 100;
            label = 'dnia';
        } else if (/^(?:ile\s+%\s+roku(?:\s+min[a-z]+)?|ile\s+procent\s+roku(?:\s+min[a-z]+)?|year\s+percentage|year\s+%|what\s+percent\s+of\s+the\s+year|what\s+%\s+of\s+the\s+year)\s*$/.test(s)) {
            var yearStart = new Date(now.getFullYear(), 0, 1);
            var yearEnd = new Date(now.getFullYear() + 1, 0, 1);
            pct = (now.getTime() - yearStart.getTime()) / (yearEnd.getTime() - yearStart.getTime()) * 100;
            label = 'roku';
        } else return null;
        if (!isFinite(pct)) return null;
        pct = parseFloat(pct.toPrecision(12));
        return { value: pct, unit: '%', kind: 'percent', label: label };
    }

    // „ile %" — kierunek odwrotny do „X% z Y": A/B·100 → unit '%'.
    /** @returns {EvaluateResult|null} */
    function _pctResult(p) {
        var v = p;
        if (isFinite(v) && v !== 0 && !(Number.isInteger(v) && Math.abs(v) <= Number.MAX_SAFE_INTEGER)) v = parseFloat(v.toPrecision(15));
        var approx = false, ex = null;
        if (isFinite(v) && !Number.isInteger(v)) {
            var d = Number(v.toFixed(10));
            if (Math.abs(v - d) > Math.abs(v) * 1e-12) { approx = true; ex = _formatLocaleNumber(v, 15) + '%'; }
        }
        return { value: v, unit: '%', kind: 'percent', exact: !approx, exactText: ex };
    }
    function _pctFrac(aStr, bStr) {
        var a = parseFloat(String(aStr).replace(',', '.')), b = parseFloat(String(bStr).replace(',', '.'));
        if (!isFinite(a) || !isFinite(b) || b === 0) return null;
        return _pctResult(a / b * 100);
    }
    /** @returns {EvaluateResult|null} */
    function evalPercentQuery(raw) {
        var s = _plFold(raw).trim();
        if (!s || (s.indexOf('%') === -1 && s.indexOf('procent') === -1 && s.indexOf('percent') === -1)) return null;
        var P = '([\\d.,]+)', PCT = '(?:%|procent[a-z]*|percent)';
        var m;
        if (s.indexOf('ile') !== -1 && (m = s.match(new RegExp('^ile\\s+' + PCT + '\\s+(?:to\\s+|stanowi\\s+)?' + P + '\\s+z\\s+' + P + '\\s*$')))) {
            return _pctFrac(m[1], m[2]);
        }
        if ((m = s.match(new RegExp('^' + P + '\\s+z\\s+' + P + '\\s+to\\s+ile\\s+' + PCT + '\\s*$')))) {
            return _pctFrac(m[1], m[2]);
        }
        if ((m = s.match(new RegExp('^' + P + '\\s+(?:to\\s+ile\\s+' + PCT + '\\s+z|is\\s+what\\s+' + PCT + '\\s+of)\\s+' + P + '\\s*$')))) {
            return _pctFrac(m[1], m[2]);
        }
        if ((m = s.match(new RegExp('^what\\s+' + PCT + '\\s+is\\s+' + P + '\\s+of\\s+' + P + '\\s*$')))) {
            return _pctFrac(m[1], m[2]);
        }
        if ((m = s.match(new RegExp('^' + P + '\\s+of\\s+' + P + '\\s+is\\s+what\\s+' + PCT + '\\s*$')))) {
            return _pctFrac(m[1], m[2]);
        }
        if ((m = s.match(new RegExp('^' + P + '\\s+z\\s+' + P + '\\s+(?:stanowi\\s+)?(?:to\\s+)?ile\\s+(?:to\\s+)?' + PCT + '\\s*$')))) {
            return _pctFrac(m[1], m[2]);
        }
        if ((m = s.match(new RegExp('^jaki\\s+(?:procent[a-z]*|' + PCT + ')\\s+(?:stanowi\\s+|to\\s+)?' + P + '\\s+z\\s+' + P + '\\s*$')))) {
            return _pctFrac(m[1], m[2]);
        }
        // „1234 as % on 123” / „30 as % of 120” / „30 jako % z 120”
        if ((m = s.match(new RegExp('^' + P + '\\s+(?:as|jako)\\s+' + PCT + '\\s+(?:of|on|z|od)\\s+' + P + '\\s*$')))) {
            return _pctFrac(m[1], m[2]);
        }
        return null;
    }
    // „P% z Q%" — procent z procenta (= P×Q/100 w punktach procentowych).
    /** @returns {EvaluateResult|null} */
    function evalPercentOfPercent(raw) {
        var s = _plFold(raw).trim();
        if (!s || s.indexOf('%') === -1) return null;
        var P = '([\\d.,]+)', PCT = '(?:%|procent[a-z]*|percent)';
        var m = s.match(new RegExp('^' + P + PCT + '\\s+(?:z|of)\\s+' + P + PCT + '\\s*$'));
        if (!m) return null;
        var p = parseFloat(String(m[1]).replace(',', '.'));
        var q = parseFloat(String(m[2]).replace(',', '.'));
        if (!isFinite(p) || !isFinite(q)) return null;
        return _pctResult(p * q / 100);
    }
    // Różnica procentowa: (B−A)/A·100 — Raycast-style.
    function _pctDiff(aStr, bStr) {
        var a = parseFloat(String(aStr).replace(',', '.')), b = parseFloat(String(bStr).replace(',', '.'));
        if (!isFinite(a) || !isFinite(b) || a === 0) return null;
        return _pctResult((b - a) / a * 100);
    }
    /** @returns {EvaluateResult|null} */
    function evalPercentDifference(raw) {
        var s = _plFold(raw).trim();
        if (!s || !/(%|procent|percent|roznica|difference|change|ile\s+(?:%|procent|percent))/i.test(s)) return null;
        var P = '([\\d.,]+)', PCT = '(?:%|procent[a-z]*|percent)';
        var m;
        if ((m = s.match(new RegExp('^(?:roznica|percent\\s+(?:difference|change))\\s*(?:%|procent[a-z]*)?\\s*(?:miedzy|between|from)\\s+' + P + '\\s+(?:a|and|to)\\s+' + P + '\\s*$')))) {
            return _pctDiff(m[1], m[2]);
        }
        if ((m = s.match(new RegExp('^(?:z|od)\\s+' + P + '\\s+(?:na|do)\\s+' + P + '\\s+(?:to\\s+|o\\s+)?ile\\s+' + PCT + '\\s*$')))) {
            return _pctDiff(m[1], m[2]);
        }
        if ((m = s.match(new RegExp('^' + P + '\\s+(?:to|na|→)\\s+' + P + '\\s+(?:percent\\s+)?(?:difference|change|roznica)\\s*$')))) {
            return _pctDiff(m[1], m[2]);
        }
        if ((m = s.match(new RegExp('^from\\s+' + P + '\\s+to\\s+' + P + '\\s+(?:is\\s+)?what\\s+' + PCT + '\\s*$')))) {
            return _pctDiff(m[1], m[2]);
        }
        return null;
    }
    // „Baza procentowa" — znasz ułamek (X% = Y), szukasz innej części całości.
    function _pctBaseCurrencyUnit(tok, options) {
        if (!tok) return null;
        var map = _currencyTokenMap((options && options.fxRates) || {});
        var code = map[String(tok).toLowerCase()];
        return code ? _currencyDisplay(code, options) : null;
    }
    /** @returns {EvaluateResult|null} */
    function _pctBaseResult(pctStr, valStr, targetPctStr, currencyTok, options) {
        var pct = parseFloat(String(pctStr).replace(',', '.'));
        var val = parseFloat(String(valStr).replace(',', '.'));
        var target = targetPctStr != null && targetPctStr !== ''
            ? parseFloat(String(targetPctStr).replace(',', '.')) : 100;
        if (!isFinite(pct) || !isFinite(val) || !isFinite(target) || pct === 0) return null;
        var raw = val * target / pct;
        if (isFinite(raw) && raw !== 0 && !(Number.isInteger(raw) && Math.abs(raw) <= Number.MAX_SAFE_INTEGER)) {
            raw = parseFloat(raw.toPrecision(15));
        }
        var unit = _pctBaseCurrencyUnit(currencyTok, options);
        var isMoney = !!unit;
        var result = isMoney ? _roundMoney(raw) : parseFloat(raw.toPrecision(12));
        var approx = false, ex = null;
        if (isMoney && Math.abs(raw - result) > 0.0045) {
            approx = true; ex = _formatLocaleNumber(raw, 15) + '\u202f' + unit;
        } else if (!isMoney && isFinite(raw) && !Number.isInteger(raw)) {
            var d = Number(raw.toFixed(6));
            if (Math.abs(raw - d) > Math.abs(raw) * 1e-9) { approx = true; ex = _formatLocaleNumber(raw, 15); }
        }
        var tgtLabel = _formatLocaleNumber(target, Number.isInteger(target) ? undefined : 6);
        var valLabel = isMoney ? _formatMoneyNumber(result) : _formatLocaleNumber(result, 6);
        var suffix = unit ? '\u202f' + unit : '';
        return {
            value: result, unit: unit, kind: isMoney ? 'money' : 'number', exact: !approx, exactText: ex,
            text: tgtLabel + '%=' + valLabel + suffix // [EN] tight '=' — wrap splits label/value on 2 lines
        };
    }
    /** @returns {EvaluateResult|null} */
    function evalPercentBaseQuery(raw, options) {
        var opts = options || {};
        var s = _plFold(raw).trim();
        if (!s || (s.indexOf('%') === -1 && s.indexOf('procent') === -1 && s.indexOf('percent') === -1)) return null;
        s = s.replace(/→|->/g, ';').replace(/\s+/g, ' ').trim();
        var P = '([\\d.,]+)', PC = '([\\d.,]+)\\s*(?:%|procent[a-z]*|percent)';
        var curTok = _currencyTokenRe(_currencyTokenMap(opts.fxRates || {}));
        var PV = curTok
            ? P + '(?:\\s*(' + curTok + ')(?![a-ząćęłńóśźż0-9]))?'
            : P;
        var m;
        if ((m = s.match(new RegExp('^' + PC + '\\s*(?:=|to|jest|is)\\s*' + PV + '(?:\\s*;\\s*([\\d.,]+)\\s*%\\s*(?:=)?\\s*\\??)?\\s*$', 'i')))) {
            return _pctBaseResult(m[1], m[2], m[4], m[3], opts);
        }
        if ((m = s.match(new RegExp('^' + PV + '\\s*=\\s*' + PC + '(?:\\s*;\\s*([\\d.,]+)\\s*%\\s*(?:=)?\\s*\\??)?\\s*$', 'i')))) {
            return _pctBaseResult(m[3], m[1], m[4], m[2], opts);
        }
        if ((m = s.match(new RegExp('^' + PV + '\\s+(?:to|jest|is)\\s+' + PC + '(?:\\s*[,;]\\s*|\\s+)(?:ile\\s+|what\\s+is\\s+)?([\\d.,]+)\\s*%\\s*$', 'i')))) {
            return _pctBaseResult(m[3], m[1], m[4], m[2], opts);
        }
        if ((m = s.match(new RegExp('^' + PV + '\\s+(?:to|jest|is)\\s+' + PC + '\\s*$', 'i')))) {
            return _pctBaseResult(m[3], m[1], 100, m[2], opts);
        }
        if ((m = s.match(new RegExp('^' + PV + '\\s+(?:(?:is|to)\\s+)?' + PC + '\\s+(?:of\\s+what|z\\s+czego)\\s*$', 'i')))) {
            return _pctBaseResult(m[3], m[1], 100, m[2], opts);
        }
        if ((m = s.match(new RegExp('^(?:ile\\s+(?:to|wynosi)\\s+|what\\s+is\\s+)?([\\d.,]+)\\s*%\\s+(?:gdy|jak|if)\\s+' + PC + '\\s+(?:to|jest|is|=)\\s*' + PV + '\\s*$', 'i')))) {
            return _pctBaseResult(m[2], m[3], m[1], m[4], opts);
        }
        if ((m = s.match(new RegExp('^(?:ile\\s+(?:to|wynosi)\\s+|what\\s+is\\s+)?([\\d.,]+)\\s*%\\s+(?:gdy|jak|if)\\s+' + PV + '\\s+(?:to|jest|is)\\s+' + PC + '\\s*$', 'i')))) {
            return _pctBaseResult(m[4], m[2], m[1], m[3], opts);
        }
        if ((m = s.match(new RegExp('^' + PC + '\\s+(?:to|jest|is)\\s*' + PV + '(?:\\s*[,;]\\s*|\\s+)(?:ile\\s+|what\\s+is\\s+)?([\\d.,]+)\\s*%\\s*$', 'i')))) {
            return _pctBaseResult(m[1], m[2], m[4], m[3], opts);
        }
        return null;
    }

    // ── Stałe + ans + koszt trasy (faza 4) ──
    var _CONST_SIMPLE_RE = /^-?[\d.,]+%?$/;
    function valueIsFunc(val) {
        var v = String(val == null ? '' : val).trim().replace(/×/g, '*').replace(/÷/g, '/').toLowerCase(); // spacje zostają: „sin 3x cos 7x” to dwie funkcje
        if (!/(^|[^a-z])x([^a-z]|$)/.test(v.replace(/\s+/g, '')) && !/(^|[^a-z])x([^a-z]|$)/.test(v)) return false;
        var fn;
        try { fn = _numeric().compileGraphExpression(v); } catch (e) { return false; }
        // [EN] składnia wychodzi dopiero przy liczeniu („sin(x”); x! nie liczy się w 1,37, ale jest funkcją
        try { fn(1.37); return true; } catch (e) { return /Silnia/.test(String(e && e.message)); }
    }
    function isFuncConst(c) { return !!c && valueIsFunc(c.value); }
    function funcConstBody(c) { return String(c.value).trim().replace(/×/g, '*').replace(/÷/g, '/'); }
    /** @returns {ReturnType<import('./smart-parser').Matm0Parser['classifyConstValue']>} */
    function classifyConstValue(val) {
        var raw = String(val).trim();
        if (valueIsFunc(raw)) return { mode: 'func', sub: raw, norm: raw };
        var norm = raw.replace(/×/g, '*').replace(/÷/g, '/');
        if (_CONST_SIMPLE_RE.test(norm)) return { mode: 'simple', sub: norm, norm: norm };
        if (/^[+*/^]/.test(norm) || /^-[^\d.,]/.test(norm)) return { mode: 'op', sub: norm, norm: norm };
        return { mode: 'expr', sub: '(' + norm + ')', norm: norm };
    }
    function knownConstUnit(u, options) {
        u = String(u || '').trim();
        if (!u) return null;
        var low = u.toLowerCase();
        var unitDefs = (options && options.unitDefs) || {};
        if (unitDefs[low]) return u;
        var map = _currencyTokenMap((options && options.fxRates) || {});
        if (map[low]) return u;
        // [EN] jednostka złożona („zł/h”, „m/s²”, „kg/m³”) — wcześniej po cichu znikała i stała liczyła się bez niej (audyt #62)
        var QALG = _qalg();
        if (QALG && QALG.isUnitExpr && QALG.isUnitExpr(u, { unitDefs: unitDefs, currencyTokens: map })) return u;
        return null;
    }
    function resolveCalcAnswer(raw, lastAnswer) {
        // [EN] ans bywa zapisem BigInt (250! → Number = ∞, więc isFinite go odrzucało) albo 1.4e+22 („e” czytało się jak liczba e)
        var big = typeof lastAnswer === 'string' && /^-?\d+(?:\.\d+)?$/.test(lastAnswer);
        if (lastAnswer === null || (!big && !isFinite(lastAnswer))) return raw;
        var ansTxt = big ? lastAnswer : _plainDecimalStr(lastAnswer);
        return String(raw == null ? '' : raw).replace(new RegExp('\\b(?:' + ANS_WORDS + ')\\b', 'gi'), '(' + ansTxt + ')');
    }
    function resolveFunctionConstants(raw, options) {
        var opts = options || {};
        var constants = opts.constants || [];
        var evalConstNumeric = opts.evalConstNumeric;
        var funcs = constants.filter(isFuncConst);
        if (!funcs.length) return String(raw == null ? '' : raw);
        var result = String(raw);
        for (var pass = 0; pass < 5; pass++) {
            var before = result;
            funcs.forEach(function(c) {
                if (!c.name) return;
                var fn;
                try { fn = _numeric().compileGraphExpression(funcConstBody(c)); }
                catch (e) { return; }
                var nm = c.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
                var B = '(?![\\p{L}\\p{N}_])';
                var ARG = '([-−]?[\\d.,]+|[\\p{L}\\p{N}_]+)';
                function argNum(s) {
                    s = s.replace('−', '-'); // minus z klawiatury aplikacji
                    if (/^-?[\d.,]+$/.test(s)) { var n = parseFloat(s.replace(',', '.')); return isFinite(n) ? n : null; }
                    var k = constants.filter(function(d) { return !isFuncConst(d); })
                        .filter(function(d) { return d.name && d.name.toLowerCase() === s.toLowerCase(); })[0];
                    if (k && typeof evalConstNumeric === 'function') {
                        var v = evalConstNumeric(k);
                        return isFinite(v) ? v : null;
                    }
                    return null;
                }
                function out(a) { try { var v = fn(a); return isFinite(v) ? '(' + _plainDecimalStr(v) + ')' : null; } catch (e) { return null; } } // „1e-7” czytałoby się w równaniu jak 1·e−7
                result = result.replace(new RegExp('(^|[^\\p{L}\\p{N}_])' + nm + B + '\\s*\\(\\s*' + ARG + '\\s*\\)', 'giu'),
                    function(m, pre, arg) { var a = argNum(arg); if (a == null) return m; var r = out(a); return r == null ? m : pre + r; });
                var unitLike = !!knownConstUnit(c.name, opts);
                result = result.replace(new RegExp('(^|[-+*^(' + (unitLike ? '' : '/') + ']\\s*)' + nm + B + '\\s+' + ARG, 'giu'),
                    function(m, pre, arg) { var a = argNum(arg); if (a == null) return m; var r = out(a); return r == null ? m : pre + r; });
                // [EN] nazwa funkcji = nazwa jednostki („g”, „h”, „m”): „300 g” to gramy, a nie g(300) — ta sama zasada co dla stałych;
                //      K, C, F (temperatura) i d (dni) nie stoją w tabeli jednostek
                if (!unitLike) result = result.replace(new RegExp('(^|[^\\p{L}\\p{N}_)])' + ARG + '\\s+(' + nm + ')' + B + '(?=\\s*(?:$|[-+*/^)]))', 'giu'),
                    function(m, pre, arg, typed) { if (/^[KCFd]$/.test(typed)) return m; var a = argNum(arg); if (a == null) return m; var r = out(a); return r == null ? m : pre + r; });
            });
            if (result === before) break;
        }
        return result;
    }
    function resolveCalcConstants(raw, options) {
        var opts = options || {};
        var constants = opts.constants || [];
        if (!constants.length) return raw;
        var result = resolveFunctionConstants(raw, opts);
        for (var pass = 0; pass < 5; pass++) {
            var before = result;
            constants.forEach(function(c) {
                if (!c.name || c.kind === 'unit' || isFuncConst(c)) return;
                var escaped = c.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
                var val = String(c.value).trim();
                var info = classifyConstValue(val);
                var sub = info.sub;
                if (c.unit && info.mode === 'simple' && /^-?[\d.,]+$/.test(info.norm)) {
                    var u = knownConstUnit(c.unit, opts);
                    if (u) sub = info.norm + ' ' + u;
                }
                var re = new RegExp('(^|[^\\p{L}\\p{N}_])(' + escaped + ')(?![\\p{L}\\p{N}_])', 'giu');
                // [EN] nazwa stałej = nazwa jednostki („g”, „h”, „zł”): po liczbie to jednostka („300 g” = gramy),
                //      samodzielnie — stała („2 kg * g”). Wcześniej stała zjadała każdą jednostkę (audyt #62).
                var unitLike = !!knownConstUnit(c.name, opts);
                result = result.replace(re, function(m, pre, _n, off, str) {
                    if (unitLike && /\d[\s\u00a0\u202f]*$/.test(str.slice(0, off) + pre)) return m;
                    return pre + sub;
                });
            });
            if (result === before) break;
        }
        return result;
    }
    // Agregacje dla list liczb. Przyjmujemy wyłącznie gołe liczby, aby nie
    // zgadywać semantyki mieszaniny jednostek lub walut.
    /** @returns {EvaluateResult|null} */
    function evalAggregate(raw) {
        var s = _plFold(raw).trim();
        if (!s || !/(?:srednia|average|mean|avg|suma|sum|min(?:imum)?|max(?:imum)?|maksimum|mediana|median)\b/.test(s)) return null;
        var m = s.match(/^(srednia|average|mean|avg|suma|sum|min(?:imum)?|max(?:imum)?|maksimum|mediana|median)\s+(?:z|of)\s+(.+)$/i);
        if (!m) return null;
        var kind = m[1].toLowerCase();
        var list = m[2].trim().replace(/[,:;]+$/g, '');
        // „średnia 2,5 3,5”: spacje rozdzielają, a przecinek tylko między cyframi = ułamek (było 3,75 zamiast 3)
        var commaDecimal = /\s/.test(list) && !/,(?!\d)|(?<!\d),/.test(list);
        var tokens = list.split(commaDecimal ? /[\s;:]+/ : /[\s,;:]+/).filter(Boolean);
        if (!tokens.length) return null;
        var values = [];
        for (var i = 0; i < tokens.length; i++) {
            var n = parseFloat(String(tokens[i]).replace(',', '.'));
            if (!isFinite(n)) return null;
            values.push(n);
        }
        var value;
        if (/^(srednia|average|mean|avg)$/.test(kind)) {
            value = values.reduce(function(sum, n) { return sum + n; }, 0) / values.length;
        } else if (/^(suma|sum)$/.test(kind)) {
            value = values.reduce(function(sum, n) { return sum + n; }, 0);
        } else if (/^min/.test(kind)) {
            value = Math.min.apply(Math, values);
        } else if (/^(max|maks)/.test(kind)) {
            value = Math.max.apply(Math, values);
        } else {
            var sorted = values.slice().sort(function(a, b) { return a - b; });
            var mid = Math.floor(sorted.length / 2);
            value = sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
        }
        var label = Number.isInteger(value) ? undefined : 6;
        return { value: value, unit: null, kind: 'number', text: _formatLocaleNumber(value, label) };
    }
    // Zachowany eksport dla aktualnych klientów silnika i testów.
    /** @returns {EvaluateResult|null} */
    function evalAverage(raw) {
        return evalAggregate(raw);
    }
    /** @returns {EvaluateResult|null} */
    function evalRouteCost(raw) {
        var s = _plFold(raw).replace(',', ',');
        if (!s) return null;
        var dist = s.match(/([\d.,]+)\s*km\b/);
        var cons = s.match(/([\d.,]+)\s*l(?:itr[a-z]*)?\s*\/?\s*(?:(?:na|per)\s*)?100/);
        var price = s.match(/([\d.,]+)\s*(?:zł|zl|pln)\s*\/?\s*(?:l\b|litr[a-z]*)/);
        // „420 km * 7 l/100 km * 6,50 zł” — cena bez „/l”: gdy są km i spalanie, jedyna kwota w zł
        // to cena litra (dwie kwoty = niejednoznaczne → nie zgadujemy).
        if (!price && dist && cons) {
            var amounts = s.match(/([\d.,]+)\s*(?:zł|zl|pln)(?![a-z])/g) || [];
            if (amounts.length === 1) price = amounts[0].match(/([\d.,]+)/);
        }
        if (!dist || !cons || !price) return null;
        var D = parseFloat(dist[1].replace(',', '.'));
        var C = parseFloat(cons[1].replace(',', '.'));
        var P = parseFloat(price[1].replace(',', '.'));
        if (!isFinite(D) || !isFinite(C) || !isFinite(P)) return null;
        var liters = D / 100 * C;
        var cost = liters * P;
        return {
            value: cost, unit: 'zł', kind: 'money',
            text: _formatMoneyNumber(cost) + ' zł (paliwo: ' + _formatLocaleNumber(liters, 2) + ' l)'
        };
    }

    /* ============================================================
       [PL] Podsilnik PODATKÓW PL — PIT (skala, liniowy, ryczałt, wspólnie) + pensja UoP.
            Parametry w JEDNEJ tabeli (_TAX_PL) — co rok podmieniasz tylko liczby.
            Zaokrąglenia jak w Ordynacji podatkowej (art. 63): podstawa i podatek do
            pełnych złotych (< 50 gr w dół, ≥ 50 gr w górę); składki ZUS do grosza.
       ============================================================ */
    var _TAX_PL = {
        year: 2026,
        scaleRate1: 0.12, scaleRate2: 0.32, scaleThreshold: 120000,
        taxReducingAmount: 3600,          // kwota zmniejszająca podatek (kwota wolna 30 000 zł)
        linearRate: 0.19,
        // pensja UoP (pracownik): emerytalna 9,76% + rentowa 1,5% + chorobowa 2,45%
        zusEmployee: [0.0976, 0.015, 0.0245],
        healthRate: 0.09,                 // zdrowotna od (brutto − składki społeczne)
        employeeCosts: 250,               // koszty uzyskania przychodu (miesięcznie, standard)
        monthlyReduction: 300             // 3 600 / 12 — przy złożonym PIT-2
    };
    function _roundZl(n) { return n < 0 ? -Math.round(-n) : Math.round(n); }
    function _taxScale(income) {
        var T = _TAX_PL, d = _roundZl(Math.max(0, income));
        var tax = d <= T.scaleThreshold
            ? d * T.scaleRate1 - T.taxReducingAmount
            : T.scaleThreshold * T.scaleRate1 - T.taxReducingAmount + (d - T.scaleThreshold) * T.scaleRate2;
        return Math.max(0, _roundZl(tax));
    }
    // Miesięczna pensja na umowie o pracę: brutto → netto (standard: KUP 250 zł, PIT-2,
    // pierwszy próg, bez PPK). young = ulga dla młodych (do 26 lat) → bez zaliczki PIT.
    function _payrollDetail(gross, young) {
        var T = _TAX_PL;
        var social = 0;
        for (var i = 0; i < T.zusEmployee.length; i++) social += _roundMoney(gross * T.zusEmployee[i]);
        social = _roundMoney(social);
        var health = _roundMoney((gross - social) * T.healthRate);
        var advance = 0;
        if (!young) {
            var base = _roundZl(Math.max(0, gross - social - T.employeeCosts));
            advance = Math.max(0, _roundZl(base * T.scaleRate1 - T.monthlyReduction));
        }
        return { gross: gross, social: social, health: health, advance: advance,
            net: _roundMoney(gross - social - health - advance) };
    }
    function _payrollNet(gross, young) { return _payrollDetail(gross, young).net; }
    // netto → brutto. Netto NIE rośnie ściśle z brutto: zaliczka PIT skacze o pełne złote,
    // więc +1 gr brutto potrafi dać −0,99 zł netto. Bisekcja daje okolicę, potem przegląd
    // ±5 zł co grosz: najpierw najmniejsze brutto z DOKŁADNIE tym netto, inaczej najmniejsze ≥.
    function _payrollGross(net, young) {
        var lo = Math.round(net * 100), hi = Math.round(net * 200) + 100000;
        while (lo < hi) {
            var mid = Math.floor((lo + hi) / 2);
            if (_payrollNet(mid / 100, young) >= net - 1e-9) hi = mid; else lo = mid + 1;
        }
        // Wiele brutto daje to samo netto (12 000,00 i 11 998,73 → 8 509,87) — wtedy
        // wygrywa kwota w pełnych złotych (taką ludzie wpisują), potem najmniejsza.
        var exact = null, exactWhole = null, atLeast = null;
        for (var c = Math.max(0, lo - 500); c <= lo + 500; c++) {
            var n = _payrollNet(c / 100, young);
            if (Math.abs(n - net) < 0.005) {
                if (exact === null) exact = c;
                if (exactWhole === null && c % 100 === 0) exactWhole = c;
            }
            if (atLeast === null && n >= net - 1e-9) atLeast = c;
        }
        if (exactWhole !== null) exact = exactWhole;
        return (exact !== null ? exact : (atLeast !== null ? atLeast : lo)) / 100;
    }
    /* Rozpisanie wyniku (UI pokazuje je pod wynikiem): { title, rows: [[etykieta, kwota]] }.
       Kwoty jako liczby — formatowanie robi UI, żeby zgadzało się z resztą wyników. */
    function _pctLabel(r) { return _formatLocaleNumber(r * 100, 2) + '%'; }
    function _explainScale(income, title) {
        var T = _TAX_PL, d = _roundZl(Math.max(0, income));
        var rows = [['Dochód (do pełnych zł)', d]];
        rows.push([_pctLabel(T.scaleRate1) + ' do ' + _formatLocaleNumber(T.scaleThreshold, 0) + ' zł', Math.min(d, T.scaleThreshold) * T.scaleRate1]);
        if (d > T.scaleThreshold) rows.push([_pctLabel(T.scaleRate2) + ' od nadwyżki', (d - T.scaleThreshold) * T.scaleRate2]);
        rows.push(['Kwota zmniejszająca podatek', -T.taxReducingAmount]);
        return { title: title || ('PIT na skali ' + _TAX_PL.year + ' · od dochodu'), rows: rows };
    }
    function _explainPayroll(det, title, young) {
        var T = _TAX_PL;
        var zusPct = _pctLabel(T.zusEmployee.reduce(function(a, b) { return a + b; }, 0));
        return { title: title, rows: [
            ['Brutto', det.gross],
            ['ZUS pracownika ' + zusPct, -det.social],
            ['Zdrowotna ' + _pctLabel(T.healthRate), -det.health],
            [young ? 'Zaliczka PIT (ulga do 26 lat)' : 'Zaliczka PIT', -det.advance]
        ] };
    }
    /** @returns {EvaluateResult|null} */
    function evalTaxExpression(raw) {
        var r = _evalTaxCore(raw);
        if (r && r.value != null && isFinite(r.value)) r.kind = r.kind || 'money';
        return r;
    }
    /** @returns {EvaluateResult|null} */
    function _evalTaxCore(raw) {
        var s = _plFold(raw).trim().replace(/\s+/g, ' ')
            // notatnik podstawia zmienne w nawiasach: „pit @dochód" → „pit (90000 zł)"
            .replace(/\(\s*(\d+(?:[.,]\d+)?)(\s*(?:zl|pln))?\s*\)/g, '$1$2');
        if (!s || !/(pit|podat|liniow|ryczal|pensj|uop|umow|wynagrodz|wyplat|na reke|tax|salary)/.test(s)) return null;
        var NUM = '(\\d+(?:[.,]\\d+)?)', CUR = '(?:\\s*(?:zl|pln))?';
        function num(x) { return parseFloat(String(x).replace(',', '.')); }
        /** @returns {EvaluateResult} */
        function money(v) { return { value: _roundMoney(v), unit: 'zł', kind: 'money' }; }
        function _ryczalt(base, rate) {
            var b = _roundZl(base);
            return Object.assign(money(_roundZl(b * rate / 100)), { explain: {
                title: 'Ryczałt ' + _formatLocaleNumber(rate, 2) + '% · od przychodu',
                rows: [['Przychód (do pełnych zł)', b], [_formatLocaleNumber(rate, 2) + '% przychodu', b * rate / 100]] } });
        }
        var m;
        // ── pensja UoP ──
        var young = /\b(?:do 26|ponizej 26|mlod[a-z]*|pit-?0|under 26)\b/.test(s);
        var sp = s.replace(/\b(?:do 26(?: lat)?|ponizej 26(?: lat)?|ulga dla mlodych|mlod[a-z]*|pit-?0|under 26)\b/g, ' ').replace(/\s+/g, ' ').trim();
        var PAY = '(?:pensja|pensji|uop|umowa o prace|wynagrodzenie|wyplata|salary)';
        // netto → brutto: „pensja netto 5000", „ile brutto dla 5000 na rękę"
        if ((m = sp.match(new RegExp('^' + PAY + ' (?:netto|na reke) ' + NUM + CUR + '$'))) ||
            (m = sp.match(new RegExp('^(?:ile )?brutto (?:dla|za|z) ' + NUM + CUR + ' (?:netto|na reke)(?: ' + PAY + ')?$'))) ||
            (m = sp.match(new RegExp('^' + NUM + CUR + ' na reke (?:to ile |ile )?brutto$')))) {
            var gNet = _payrollGross(num(m[1]), young);
            return Object.assign(money(gNet), { explain: _explainPayroll(_payrollDetail(gNet, young),
                'Pensja (umowa o pracę) · ile brutto daje ' + _formatMoneyNumber(num(m[1])) + ' zł na rękę', young) });
        }
        // brutto → netto: „pensja 7000", „uop 7000 brutto", „7000 brutto na rękę", „na rękę z 7000"
        if ((m = sp.match(new RegExp('^' + PAY + '(?: brutto)? ' + NUM + CUR + '(?: brutto)?(?: (?:na reke|netto))?$'))) ||
            (m = sp.match(new RegExp('^' + NUM + CUR + ' brutto (?:na reke|netto ' + PAY + '|' + PAY + ')$'))) ||
            (m = sp.match(new RegExp('^(?:netto|na reke) (?:z|dla|od) ' + NUM + CUR + '(?: brutto)?(?: ' + PAY + ')?$')))) {
            if (/^(?:netto|na reke) /.test(sp) && !/brutto|pensj|uop|umow|wynagrodz|wyplat|salary/.test(sp)) return null;
            var pd = _payrollDetail(num(m[1]), young);
            return Object.assign(money(pd.net), { explain: _explainPayroll(pd,
                'Pensja (umowa o pracę) · brutto → na rękę, miesięcznie', young) });
        }
        // ── ryczałt: „ryczałt 12% od 100000", „ryczałt 100000 8,5%" ──
        if ((m = s.match(new RegExp('^ryczalt ' + NUM + ' ?% (?:od|z) ' + NUM + CUR + '$')))) {
            return _ryczalt(num(m[2]), num(m[1]));
        }
        if ((m = s.match(new RegExp('^ryczalt ' + NUM + CUR + ' ' + NUM + ' ?%$')))) {
            return _ryczalt(num(m[1]), num(m[2]));
        }
        // ── jawna stawka: „podatek 12% od 100000", „pit 19% z 50000 zł" = P% × B ──
        if ((m = s.match(new RegExp('^(?:pit|podatek) ' + NUM + ' ?% (?:od|z) ' + NUM + '(\\s*(?:zl|pln))?$')))) {
            var pv = num(m[2]) * num(m[1]) / 100;
            return m[3] ? money(pv) : { value: pv, unit: null, kind: 'number' };
        }
        // ── liniowy 19%: „pit liniowy 100000", „podatek liniowy od 100000" ──
        if ((m = s.match(new RegExp('^(?:(?:pit|podatek) )?liniowy (?:(?:od|z) )?' + NUM + CUR + '$')))) {
            var ld = _roundZl(num(m[1]));
            return Object.assign(money(_roundZl(ld * _TAX_PL.linearRate)), { explain: {
                title: 'PIT liniowy ' + _pctLabel(_TAX_PL.linearRate) + ' · od dochodu, bez kwoty wolnej',
                rows: [['Dochód (do pełnych zł)', ld], [_pctLabel(_TAX_PL.linearRate) + ' dochodu', ld * _TAX_PL.linearRate]] } });
        }
        // ── wspólne rozliczenie małżonków: 2 × podatek(połowa sumy dochodów) ──
        if ((m = s.match(new RegExp('^(?:pit|podatek) (?:wspolnie|wspolny|z (?:zona|mezem|malzonkiem)|malzonkow) (?:(?:od|z) )?' + NUM + CUR + '$')))) {
            var half = num(m[1]) / 2, halfTax = _taxScale(half);
            return Object.assign(money(2 * halfTax), { explain: {
                title: 'PIT wspólnie z małżonkiem · od sumy dochodów',
                rows: [['Połowa dochodów', _roundZl(half)], ['Podatek od połowy (skala)', halfTax], ['× 2', 2 * halfTax]] } });
        }
        // ── skala 12/32%: „pit 90000", „pit skala 90000", „podatek od 90000" ──
        if ((m = s.match(new RegExp('^(?:pit|podatek)(?: (?:skala|ze skali|wg skali|na skali|dochodowy))? (?:(?:od|z) )?(?:dochodu )?' + NUM + CUR + '$')))) {
            return Object.assign(money(_taxScale(num(m[1]))), { explain: _explainScale(num(m[1])) });
        }
        return null;
    }

    /* ============================================================
       [PL] Podsilnik STREF CZASOWYCH — OFFLINE przez Intl (z DST, bez sieci).
            Raycast-style: „time in Tokyo", „czas w Kioto", „5pm ldn in sf" (zegar).
            Skróty miast w MATM0_DATA.TZ_CITY; pre pozycje: w / we / in / w/in.
       ============================================================ */
    var _TZ_PREP = '(?:w\\/in|w|we|in)'; // [EN] PL „w" + EN „in" (+ opcjonalnie „w/in")
    var _TZ_CITY = DATA.TZ_CITY || {}; // [EN] alias → IANA tz; tablica w js/data-tables.js
    /** @type {Record<string, string> | null} */
    var _TZ_CITY_FOLDED = null;
    function _tzLookup(name) {
        var low = String(name).trim().toLowerCase();
        if (_TZ_CITY[low]) return _TZ_CITY[low];
        var folded = _plFold(low);
        if (_TZ_CITY[folded]) return _TZ_CITY[folded];
        if (!_TZ_CITY_FOLDED) {
            _TZ_CITY_FOLDED = Object.create(null);
            var keys = Object.keys(_TZ_CITY);
            for (var i = 0; i < keys.length; i++) {
                var fk = _plFold(keys[i]);
                if (!_TZ_CITY_FOLDED[fk]) _TZ_CITY_FOLDED[fk] = _TZ_CITY[keys[i]];
            }
        }
        return _TZ_CITY_FOLDED[folded] || null;
    }
    function _tzLabel(name) {
        // [EN] Kody miast/lotnisk piszemy wersalikami — „sf" ma wyjść jako „SF", nie „Sf".
        var words = String(name).trim().split(/\s+/);
        return words.map(function (w) {
            if (w.length <= 3 && words.length === 1) return w.toUpperCase(); // [EN] „sf” → SF, ale „Los Angeles”
            return w.charAt(0).toUpperCase() + w.slice(1);
        }).join(' ');
    }
    // Offset strefy (minuty względem UTC) dla danego momentu — uwzględnia DST.
    function _tzOffsetMin(tz, date) {
        try {
            var dtf = new Intl.DateTimeFormat('en-US', { timeZone: tz, hourCycle: 'h23',
                year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' });
            var p = {}; dtf.formatToParts(date).forEach(function (x) { p[x.type] = x.value; });
            var asUTC = Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute, +(p.second || 0));
            return Math.round((asUTC - date.getTime()) / 60000);
        } catch (e) { return null; }
    }
    /** @returns {EvaluateResult|null} */
    function _tzNowInCity(cityRaw, plusMin) {
        var tz = _tzLookup(cityRaw); if (tz == null) return null;
        var d = new Date();
        var off = _tzOffsetMin(tz, d); if (off == null) return null;
        var offLocal = -d.getTimezoneOffset();
        var rm = d.getHours() * 60 + d.getMinutes() + (off - offLocal) + (plusMin || 0);
        // [EN] data TAMTEGO miejsca (Raycast 2.12): u nich może już być jutro / jeszcze wczoraj
        var day = Math.floor(rm / 1440);
        var dayLbl = day === 1 ? ', jutro' : day === -1 ? ', wczoraj' : day ? ', ' + (day > 0 ? '+' : '') + day + ' dni' : '';
        return { text: _fmtClock(rm) + ' (' + _tzLabel(cityRaw) + dayLbl + ')', value: null, kind: 'clock', exact: true };
    }
    /** @returns {EvaluateResult|null} */
    function evalTimezoneExpression(raw) {
        var s = String(raw || '').trim(); if (!s) return null;
        var low = s.toLowerCase(); var m;
        // „HH:MM w <A> na/do <B>" / „HH:MM in <A> to <B>"
        if ((m = low.match(new RegExp('^(' + _CLOCK_TOKEN_RE + ')\\s+(?:' + _TZ_PREP + '\\s+)?(.+?)\\s+(?:na|do|to|in|w)\\s+(.+?)\\s*$')))) {
            var tzA = _tzLookup(m[2]), tzB = _tzLookup(m[3]);
            var baseMin = _parseClockToken(m[1]);
            if (tzA == null || tzB == null || baseMin == null) return null;
            var now = new Date();
            var offA = _tzOffsetMin(tzA, now), offB = _tzOffsetMin(tzB, now);
            if (offA == null || offB == null) return null;
            var resMin = baseMin + (offB - offA);
            var dShift = Math.floor(resMin / 1440);
            var dLbl = dShift === 1 ? ', jutro' : dShift === -1 ? ', wczoraj' : '';
            return { text: _fmtClock(resMin) + ' (' + _tzLabel(m[3]) + dLbl + ')', value: null, kind: 'clock', exact: true };
        }
        // Sama godzina 12h → 24h („5pm" = 17:00). Dla polskiego użytkownika to realna
        // konwersja, a dotąd nie zwracała nic.
        if (/^\d{1,2}(?::\d{2})?\s*(?:am|pm)$/.test(low)) {
            var solo = _parseClockToken(low);
            if (solo != null) return { text: _fmtClock(solo), value: null, kind: 'clock', exact: true };
        }
        // „teraz NYC" / „teraz w Tokio" / „now in Kyoto" — skrót bez „czas w"/„time in"
        if ((m = low.match(new RegExp('^(?:teraz|now|czas|time)\\s+(?:' + _TZ_PREP + '\\s+)?(.+?)\\s*$')))) {
            var tzSh = _tzNowInCity(m[1]); if (tzSh) return tzSh;
        }
        // „czas w Tokio + 4”, „time in Brisbane - 30 min” — goła liczba = godziny (jak „3:45pm + 5”)
        if ((m = low.match(new RegExp('^(?:czas|time|godzina|teraz|now)\\s+' + _TZ_PREP + '\\s+(.+?)\\s*([+\\-])\\s*(\\d+(?:[.,]\\d+)?)\\s*(h|godz[a-z]*|hours?|min[a-z]*)?\\s*$')))) {
            var amt = parseFloat(m[3].replace(',', '.')) * (m[4] && /^min/.test(m[4]) ? 1 : 60);
            var tzPlus = _tzNowInCity(m[1], m[2] === '-' ? -amt : amt); if (tzPlus) return tzPlus;
        }
        // „czas w <A>" / „time in <A>" / „która godzina w <A>" (Raycast-style)
        if ((m = low.match(new RegExp('^(?:(?:kt[oó]ra\\s+(?:jest\\s+)?godzina|czas|godzina)|(?:what(?:\'s|\\s+is)?\\s+(?:the\\s+)?time|what\\s+time|time))\\s+' + _TZ_PREP + '\\s+(.+?)\\s*$')))) {
            var tzFull = _tzNowInCity(m[1]); if (tzFull) return tzFull;
        }
        return null;
    }

    // ── Preprocess (faza 1 ekstrakcji) — skróty PL/EN, VAT, %, trig ──
    // [EN] plain decimal string — no exponential notation (shorthands + units)
    function _plainDecimalStr(x) {
        if (!isFinite(x)) return '0';
        var s = String(x);
        if (s.indexOf('e') === -1 && s.indexOf('E') === -1) return s;
        var neg = x < 0, es = Math.abs(x).toExponential();
        var m = es.match(/^(\d)(?:\.(\d+))?e([+-]\d+)$/);
        if (!m) return s;
        var digits = m[1] + (m[2] || ''), exp = parseInt(m[3], 10), pointPos = 1 + exp, out;
        if (pointPos <= 0) out = '0.' + '0'.repeat(-pointPos) + digits;
        else if (pointPos >= digits.length) out = digits + '0'.repeat(pointPos - digits.length);
        else out = digits.slice(0, pointPos) + '.' + digits.slice(pointPos);
        return (neg ? '-' : '') + out;
    }
    // [EN] tys/mln/k → liczby PRZED resolveCalcCurrency („2,5k zł" musi stać się „2500 zł")
    function expandNumericShorthands(raw) {
        raw = raw.replace(/([\d.,]+)\s*(?:tys\.?|tysi[aą]c[a-z]*)\b/gi,
            function(_, n) { return _plainDecimalStr(parseFloat(n.replace(',', '.')) * 1000); });
        raw = raw.replace(/([\d.,]+)\s*(?:mln\.?|milion[a-z]*)\b/gi,
            function(_, n) { return _plainDecimalStr(parseFloat(n.replace(',', '.')) * 1000000); });
        raw = raw.replace(/([\d.,]+)[kK](?![a-zA-Ząćęłńóśźż0-9])/g,
            function(_, n) { return _plainDecimalStr(parseFloat(n.replace(',', '.')) * 1000); });
        return raw;
    }
    // [EN] Waluta przed k: „usd 1k" → „usd 1000" (opts.fxRates — token map jak w resolveCurrency)
    function expandCurrencyShorthands(raw, options) {
        var opts = options || {};
        var tokenRe = _currencyTokenRe(_currencyTokenMap(opts.fxRates || {}));
        if (!tokenRe) return raw;
        return raw.replace(new RegExp('\\b(' + tokenRe + ')\\s*([\\d.,]+)[kK](?![a-zA-Ząćęłńóśźż0-9])', 'gi'),
            function(_, tok, n) { return tok + ' ' + _plainDecimalStr(parseFloat(n.replace(',', '.')) * 1000); });
    }
    function resolveTrigDegrees(raw) {
        raw = String(raw);
        // [EN] 30°30′ i 30°30′36″ (minuty i sekundy kątowe, klawisz ′) → stopnie dziesiętne: 30.5°
        raw = raw.replace(/(\d+(?:[.,]\d+)?)\s*°\s*(\d+(?:[.,]\d+)?)\s*[′'](?:\s*(\d+(?:[.,]\d+)?)\s*(?:″|''|"))?/g, function (_, d, m, sec) {
            var n = function (t) { return parseFloat(String(t).replace(',', '.')); };
            return String(+(n(d) + n(m) / 60 + (sec ? n(sec) / 3600 : 0)).toFixed(12)) + '°';
        });
        raw = raw.replace(
            /\b(asind|acosd|atand)\s*\(\s*([^()]+?)\s*\)/gi,
            function(_, fn, inner) {
                var core = fn.replace(/d$/i, '');
                return '(' + core + '(' + inner.trim().replace(/,/g, '.') + ')*180/pi)';
            });
        raw = raw.replace(
            /\b(sind|cosd|tand)\s*\(\s*([^()]+?)\s*\)/gi,
            function(_, fn, inner) {
                var core = fn.replace(/d$/i, '');
                return core + '(' + inner.trim().replace(/,/g, '.') + '*pi/180)';
            });
        // [EN] Tu tylko JAWNE jednostki w argumencie (30°, 30 stopni, 1 rad). Domyślne stopnie (sin(30) = 0,5)
        //      rozstrzyga kalkulator liczb przy samej funkcji (numeric-eval, opcja degrees) — tekstem nie da się
        //      tego zrobić dobrze: sin(√900) czy arcsin(√2/2) wypadały wcześniej po cichu w radianach.
        raw = raw.replace(
            new RegExp('\\b(' + _FNS.names.filter(function (n) { return _FNS.byId[_FNS.id(n)].kind === 'trig' || _FNS.byId[_FNS.id(n)].kind === 'arc'; }).join('|') +
                ')(\\s*(?:\\^\\s*\\d+|[²³]))?\\s*\\(\\s*([^()]+?)\\s*\\)', 'gi'),
            function(match, fn, pw, inner) {
                fn += pw || ''; // sin^2(30), cos²(60): potęga zostaje przy nazwie
                var inv = /^a/i.test(fn);
                var degRe = /([\d.,]+)\s*(?:deg|°|stopni(?:e|a|ach)?)(?!\w)/gi;
                var dm = inner.trim().match(/^([\d.,]+)\s*(?:deg|°|stopni(?:e|a|ach)?)\s*$/i);
                if (dm) {
                    var deg = parseFloat(dm[1].replace(',', '.'));
                    if (!isFinite(deg)) return match;
                    var rad = deg + '*pi/180';
                    return inv ? '(' + fn + '(' + rad + ')*180/pi)' : fn + '(' + rad + ')';
                }
                // „sin(1 rad)” — jawne radiany: asrad(…) mówi kalkulatorowi liczb „to już radiany”
                // [EN] audyt #81: „sin(30° rad)” — jawne rad zdejmuje zbędny znak °, żeby nie zostawał w wyniku
                var rm = inner.trim().match(/^(.+?)\s*(?:rad|radian[a-z]*)$/i);
                if (rm) {
                    var radInner = rm[1].trim().replace(/^([\d.,]+)\s*(?:deg|°|stopni(?:e|a|ach)?)$/i, '$1');
                    radInner = radInner.replace(degRe, function (_, num) { return '(' + num.replace(',', '.') + '*pi/180)'; });
                    return fn + '(asrad(' + radInner + '))';
                }
                // [EN] audyt #81: złożony argument ze stopniami np. sin(30° + 15°) — bez jednostki ° w wyniku
                if (!inv && degRe.test(inner)) {
                    degRe.lastIndex = 0;
                    var convInner = inner.replace(degRe, function (_, num) { return '(' + num.replace(',', '.') + '*pi/180)'; });
                    return fn + '(' + convInner + ')';
                }
                return match;
            });
        return raw;
    }
    // Ślad reguł VAT i napiwków zwracany jawnie jako { expr, vatMarks, tipMarks }
    // (bez mutowalnych buforów modułowych, bezpieczne przy wywołaniach rekurencyjnych).
    function parseNaturalShortcutsWithMarks(raw) {
        var vatMarks = [];
        var tipMarks = [];
        raw = _plFold(_normalizeUnits(raw)); // [EN] kN ≠ kn, mW ≠ MW: przed zgubieniem wielkości liter
        raw = _FNS.joinSpaced(raw); // [EN] „arc tg(1)” z wykładu = arctg(1)
        raw = raw.replace(/−/g, '-').replace(/[·∙⋅]/g, '×'); // [EN] kropka mnożenia z wyników kroków („2^x · ln(2)”) da się wkleić z powrotem
        raw = raw.replace(/([\d.,]+)\s+procent[a-z]*/gi, function(_, n) { return n + '%'; });
        raw = raw.replace(/\bpo[łl]owa\s+([\d.,]+)/gi,        '($1/2)');
        raw = raw.replace(/\bpó[łl]\s+([\d.,]+)/gi,           '($1/2)');
        raw = raw.replace(/\bpol\s+([\d.,]+)/gi,               '($1/2)');
        raw = raw.replace(/\bjedna\s+trzecia\s+([\d.,]+)/gi,   '($1/3)');
        raw = raw.replace(/\btrzecia\s+([\d.,]+)/gi,           '($1/3)');
        raw = raw.replace(/\bjedna\s+czwarta\s+([\d.,]+)/gi,   '($1/4)');
        raw = raw.replace(/\bczwarta\s+([\d.,]+)/gi,           '($1/4)');
        raw = raw.replace(/\bhalf\s+of\s+([\d.,]+)/gi,        '($1/2)');
        raw = raw.replace(/\bone\s+third\s+of\s+([\d.,]+)/gi, '($1/3)');
        raw = raw.replace(/\ba\s+third\s+of\s+([\d.,]+)/gi,   '($1/3)');
        raw = raw.replace(/\bone\s+fourth\s+of\s+([\d.,]+)/gi,'($1/4)');
        raw = raw.replace(/\ba\s+fourth\s+of\s+([\d.,]+)/gi,  '($1/4)');
        raw = raw.replace(/\b([\d.,]+)\s+(?:po[łl]owa|pó[łl]|pol)\b/gi, '($1/2)');
        raw = raw.replace(/\b([\d.,]+)\s+half\b/gi, '($1/2)');
        raw = raw.replace(/\b([\d.,]+)\s+(?:trzecia|third)\b/gi, '($1/3)');
        raw = raw.replace(/\b([\d.,]+)\s+(?:czwarta|fourth)\b/gi, '($1/4)');
        raw = raw.replace(/(?:square\s+root\s+of|pierwiastek\s+(?:kwadratowy\s+)?z)\s+([\d.,]+)/gi,
            function(_, n) { return 'sqrt(' + n.replace(',', '.') + ')'; });
        // „sqrt 16”, „√16”, „√ 16” → sqrt(16); „√(9+7)” → sqrt(9+7). Działało tylko sqrt(…).
        raw = raw.replace(/√\s*\(/g, 'sqrt(');
        raw = raw.replace(/(?:\bsqrt|√)\s*([\d.,]+)/gi,
            function(_, n) { return 'sqrt(' + n.replace(',', '.') + ')'; });
        // Zapis naukowy „1e3”, „2e-3”, „1,5E6” — tylko bez spacji wokół „e”, więc
        // „2e - 3” dalej znaczy 2·e − 3 (liczba Eulera), a „2e” = 2·e.
        raw = raw.replace(/(^|[^\w.,])(\d+(?:[.,]\d+)?)e([+-]?\d+)(?![\w.,])/gi,
            function(_, pre, m, ex) { return pre + '(' + m.replace(',', '.') + '*10^(' + ex + '))'; });
        raw = raw.replace(/(?:cube\s+root\s+of|pierwiastek\s+sze[sś]cienny\s+z)\s+([\d.,]+)/gi,
            function(_, n) { return '(' + n.replace(',', '.') + '^(1/3))'; });
        raw = raw.replace(/([\d.,]+)\s+(?:power|do\s+pot[eę]gi|podniesiony\s+do\s+pot[eę]gi)\s+([\d.,]+)/gi,
            function(_, b, e) { return '(' + b.replace(',', '.') + '^' + e.replace(',', '.') + ')'; });
        raw = raw.replace(/pot[eę]gi\s+([\d.,]+)\s+z\s+([\d.,]+)/gi,
            function(_, e, b) { return '(' + b.replace(',', '.') + '^' + e.replace(',', '.') + ')'; });
        raw = raw.replace(/([\d.,]+)\s+raised\s+to\s+(?:the\s+)?power\s+([\d.,]+)/gi,
            function(_, b, e) { return '(' + b.replace(',', '.') + '^' + e.replace(',', '.') + ')'; });
        raw = raw.replace(/(?:ratio\s+of|proporcja|stosunek)\s+([\d.,]+)\s+(?:to|do)\s+([\d.,]+)/gi,
            function(_, a, b) { return '(' + a.replace(',', '.') + '/' + b.replace(',', '.') + ')'; });
        raw = raw.replace(/([\d.,]+)\s+(?:to|do)\s+([\d.,]+)\s+(?:proporcja|stosunek|ratio)/gi,
            function(_, a, b) { return '(' + a.replace(',', '.') + '/' + b.replace(',', '.') + ')'; });
        // [EN] podział rachunku: „… split 3”, „… podziel na 3”, „… na 3 osoby” → (…)/3 (cała reszta zdania)
        // Audyt #57: także „15% napiwku od 180 na 4” / „180 + 15% napiwku na 4” bez słowa „osoby”
        // (ale NIE „napiwek 15% na 42”, gdzie „na 42” to kwota bazowa, a nie liczba osób).
        var _tipSplit = 1;
        raw = raw.replace(/^(.+?)\s+(?:split|podziel(?:one|ic)?\s+na|na)\s+(\d+)\s*(?:os(?:ob[a-z]*|oby)|people|persons|ways)?\s*$/i,
            function(m, body, n) {
                var tail = m.slice(body.length);
                var hasCompleteTip = /\b(?:napiwk[a-z]*|napiwek|tip)\b/i.test(body)
                    && (/(?:od|on|do|z|of|for)\s+[\d.,]+/i.test(body) || /[\d.,]+\s*\+\s*(?:[\d.,]+\s*%|(?:napiwk|napiwek|tip))/i.test(body));
                var tag = /\b(?:split|podziel)/i.test(tail) || /os(?:ob|oby)|people|persons|ways/i.test(tail) || hasCompleteTip;
                if (tag && +n > 0) {
                    _tipSplit = parseInt(n, 10) || 1;
                    return '((' + body + ')/' + n + ')';
                }
                return m;
            });
        // [EN] VAT zawarty w kwocie brutto: „23% vat w 123”, „20% vat in 120”, „vat w 123” → x − x/(1+r)
        raw = raw.replace(/(?:([\d.,]+)\s*%\s*)?\b(?:vat[a-z]*|tax)\b(?:\s+([\d.,]+)\s*%)?\s+(?:w|in|included\s+in|zawart[ya]\s+w)\s+([\d.,]+)/gi,
            function(_, r1, r2, x) { _vm('tax', r1 || r2, arguments); var r = _vatRate(r1 || r2); x = x.replace(',', '.'); return '(' + x + '-' + x + '/(1+' + r + '/100))'; });
        // [EN] „15% mniej od 813”, „15% decrease from 813” odejmują; „więcej/increase” dodają (zawsze, bez zgadywania)
        raw = raw.replace(/([\d.,]+)%\s+(?:mniej|taniej|decrease|less|spadk[a-z]*|obnizk[a-z]*)\s+(?:od|z|niz|from|of|on|than)\s+([\d.,]+)/gi,
            function(_, p, b) { return '(' + b.replace(',', '.') + '*(1-' + p.replace(',', '.') + '/100))'; });
        raw = raw.replace(/([\d.,]+)%\s+(?:wiecej|drozej|increase|more|wzrost[a-z]*|podwyzk[a-z]*)\s+(?:od|z|niz|from|of|on|than)\s+([\d.,]+)/gi,
            function(_, p, b) { return '(' + b.replace(',', '.') + '*(1+' + p.replace(',', '.') + '/100))'; });
        function _tm(p, args) {
            var rate = parseFloat(String(p).replace(',', '.'));
            if (!isFinite(rate) || rate < 0) return;
            var matchTrim = String(args[0]).trim();
            var wholeTrim = String(args[args.length - 1]).trim();
            var isFull = matchTrim === wholeTrim || (_tipSplit > 1 && wholeTrim === '((' + matchTrim + ')/' + _tipSplit + ')');
            tipMarks.push({ rate: rate, full: isFull, split: _tipSplit });
        }
        raw = raw.replace(/([\d.,]+)%\s+(?:tip|napiwk[a-z]*|napiwek)\s+(?:on|na|od|do|z|of|for)\s+([\d.,]+)/gi,
            function(_, p, b) { _tm(p, arguments); return '(' + b.replace(',', '.') + '*(1+' + p.replace(',', '.') + '/100))'; });
        raw = raw.replace(/\b(?:tip|napiwk[a-z]*|napiwek)\s+([\d.,]+)%\s+(?:on|na|od|do|z|of|for)\s+([\d.,]+)/gi,
            function(_, p, b) { _tm(p, arguments); return '(' + b.replace(',', '.') + '*(1+' + p.replace(',', '.') + '/100))'; });
        // Audyt #57: „180 + 15% napiwku” / „180 + napiwek 15%” (także w połączeniu z „na 4 osoby”)
        raw = raw.replace(/([\d.,]+)\s*\+\s*([\d.,]+)\s*%\s*(?:tip|napiwk[a-z]*|napiwek)\b/gi,
            function(_, b, p) { _tm(p, arguments); return '(' + b.replace(',', '.') + '*(1+' + p.replace(',', '.') + '/100))'; });
        raw = raw.replace(/([\d.,]+)\s*\+\s*(?:tip|napiwk[a-z]*|napiwek)\s+([\d.,]+)\s*%/gi,
            function(_, b, p) { _tm(p, arguments); return '(' + b.replace(',', '.') + '*(1+' + p.replace(',', '.') + '/100))'; });
        raw = raw.replace(/([\d.,]+)%\s+(?:off|rabat[u]?|zni[zż]k[aię]?)\s+(?:na|od|z|on|from|of)?\s*([\d.,]+)/gi,
            function(_, p, b) { return '(' + b.replace(',', '.') + '*(1-' + p.replace(',', '.') + '/100))'; });
        raw = raw.replace(/\b(?:off|rabat[u]?|zni[zż]k[aię]?)\s+([\d.,]+)%\s+(?:na|od|z|on)?\s*([\d.,]+)/gi,
            function(_, p, b) { return '(' + b.replace(',', '.') + '*(1-' + p.replace(',', '.') + '/100))'; });
        raw = raw.replace(/([\d.,]+)%\s+(?:narzut[u]?|mar[zż][ae]?|markup)\s+(?:na|od|do|on)?\s*([\d.,]+)/gi,
            function(_, p, b) { return '(' + b.replace(',', '.') + '*(1+' + p.replace(',', '.') + '/100))'; });
        raw = raw.replace(/\b(?:narzut[u]?|mar[zż][ae]?|markup)\s+([\d.,]+)%\s+(?:na|od|do|on)?\s*([\d.,]+)/gi,
            function(_, p, b) { return '(' + b.replace(',', '.') + '*(1+' + p.replace(',', '.') + '/100))'; });
        function _vatRate(r) { var v = r != null ? parseFloat(String(r).replace(',', '.')) : 23; return isFinite(v) && v >= 0 ? v : 23; }
        // mode: wynik to 'gross' (brutto), 'net' (netto) albo 'tax' (sama kwota VAT); args = arguments callbacku
        function _vm(mode, r, args) {
            vatMarks.push({ mode: mode, rate: _vatRate(r), def: r == null || r === '',
                full: String(args[0]).trim() === String(args[args.length - 1]).trim() });
        }
        function _vatBrutto(x, r) { return '(' + x.replace(',', '.') + '*(1+' + _vatRate(r) + '/100))'; }
        function _vatNetto(x, r) { return '(' + x.replace(',', '.') + '/(1+' + _vatRate(r) + '/100))'; }
        // „100 zł netto ile brutto” = 123 (kwota JEST netto); „123 brutto na netto” = 100.
        // Audyt #46: także naturalna kolejność „brutto 1230 na netto”, „netto 1000 na brutto” i „netto z 1230”.
        // Samo „100 zł netto” zostaje „policz netto z tej kwoty brutto” (decyzja 2026-11-24).
        raw = raw.replace(/\b(netto|net|brutto|gross)\s+([\d.,]+)\s+(?:(?:a\s+)?(?:to\s+)?ile\s+(?:to\s+)?(?:jest\s+|bedzie\s+|wynosi\s+)?|na\s+|w\s+|to\s+|in\s+)(brutto|gross|netto|net)\b(?:\s+(?:przy\s+|vat\s+)?([\d.,]+)\s*%)?/gi,
            function(m, from, x, to, r) {
                var fromNet = /^net/i.test(from), toNet = /^net/i.test(to);
                if (fromNet === toNet) return m;
                _vm(fromNet ? 'gross' : 'net', r, arguments);
                return fromNet ? _vatBrutto(x, r) : _vatNetto(x, r);
            });
        raw = raw.replace(/([\d.,]+)\s+(netto|net|brutto|gross)\s+(?:(?:a\s+)?(?:to\s+)?ile\s+(?:to\s+)?(?:jest\s+|bedzie\s+|wynosi\s+)?|na\s+|w\s+|to\s+|in\s+)(brutto|gross|netto|net)\b(?:\s+(?:przy\s+|vat\s+)?([\d.,]+)\s*%)?/gi,
            function(m, x, from, to, r) {
                var fromNet = /^net/i.test(from), toNet = /^net/i.test(to);
                if (fromNet === toNet) return m;
                _vm(fromNet ? 'gross' : 'net', r, arguments);
                return fromNet ? _vatBrutto(x, r) : _vatNetto(x, r);
            });
        raw = raw.replace(/\b(?:netto|net)\s+(?:z|od|from|of)\s+([\d.,]+)(?![\d.,]|\s*%)(?:\s+(?:przy\s+|vat\s+)?([\d.,]+)\s*%)?/gi,
            function(_, x, r) { _vm('net', r, arguments); return _vatNetto(x, r); });
        raw = raw.replace(/\b(?:brutto|gross)\s+([\d.,]+)(?![\d.,]|\s*%)(?:\s+([\d.,]+)\s*%)?/gi, // „100 brutto 8%”: 8 to stawka, nie kwota
            function(_, x, r) { _vm('gross', r, arguments); return _vatBrutto(x, r); });
        raw = raw.replace(/([\d.,]+)\s+(?:brutto|gross)\b(?:\s+([\d.,]+)\s*%)?/gi,
            function(_, x, r) { _vm('gross', r, arguments); return _vatBrutto(x, r); });
        raw = raw.replace(/\b(?:netto|net)\s+([\d.,]+)(?![\d.,]|\s*%)(?:\s+([\d.,]+)\s*%)?/gi, // „100 brutto 8%”: 8 to stawka, nie kwota
            function(_, x, r) { _vm('net', r, arguments); return _vatNetto(x, r); });
        raw = raw.replace(/([\d.,]+)\s+(?:netto|net)\b(?:\s+([\d.,]+)\s*%)?/gi,
            function(_, x, r) { _vm('net', r, arguments); return _vatNetto(x, r); });
        // [EN] Odwrócona kolejność stawki: "100 + 23% vat" ≡ "100 + vat 23%".
        //      MUSI iść przed regułą "B ± vat P%", bo tamta nie widzi stawki przed słowem.
        raw = raw.replace(/([\d.,]+)\s*([+\-])\s*([\d.,]+)\s*%\s*(?:vat|tax)\b/gi,
            function(_, a, op, r) {
                _vm(op === '-' ? 'net' : 'gross', r, arguments);
                a = a.replace(',', '.');
                var f = '(1+' + _vatRate(r) + '/100)';
                return '(' + a + (op === '-' ? '/' : '*') + f + ')';
            });
        raw = raw.replace(/([\d.,]+)\s*([+\-])\s*(?:vat|tax)(?:\s+([\d.,]+)\s*%)?/gi,
            function(_, a, op, r) {
                _vm(op === '-' ? 'net' : 'gross', r, arguments);
                a = a.replace(',', '.');
                var f = '(1+' + _vatRate(r) + '/100)';
                return '(' + a + (op === '-' ? '/' : '*') + f + ')';
            });
        // stawka przed lub po słowie: „vat 8% od 100” i „8% vat od 100” (było: 8% z 8 = 0,64)
        raw = raw.replace(/(?:([\d.,]+)\s*%\s*)?\b(?:vat|tax)(?:\s+([\d.,]+)\s*%)?\s+(?:od|from|of|on)\s+([\d.,]+)/gi,
            function(_, r1, r2, x) { _vm('tax', r1 || r2, arguments); return '(' + x.replace(',', '.') + '*' + _vatRate(r1 || r2) + '/100)'; });
        raw = raw.replace(/([\d.,]+)\s+(?:vat|tax)(?:\s+([\d.,]+)\s*%)?\s+(?:od|from|of|on)\b/gi,
            function(_, x, r) { _vm('tax', r, arguments); return '(' + x.replace(',', '.') + '*' + _vatRate(r) + '/100)'; });
        raw = raw.replace(/dodaj\s+([\d.,]+)%\s+do\s+([\d.,]+)/gi,
            function(_, p, b) { return '(' + b.replace(',', '.') + '*(1+' + p.replace(',', '.') + '/100))'; });
        raw = raw.replace(/add\s+([\d.,]+)%\s+to\s+([\d.,]+)/gi,
            function(_, p, b) { return '(' + b.replace(',', '.') + '*(1+' + p.replace(',', '.') + '/100))'; });
        raw = raw.replace(/odejmij\s+([\d.,]+)%\s+od\s+([\d.,]+)/gi,
            function(_, p, b) { return '(' + b.replace(',', '.') + '*(1-' + p.replace(',', '.') + '/100))'; });
        raw = raw.replace(/subtract\s+([\d.,]+)%\s+from\s+([\d.,]+)/gi,
            function(_, p, b) { return '(' + b.replace(',', '.') + '*(1-' + p.replace(',', '.') + '/100))'; });
        raw = raw.replace(/([\d.,]+)\s*\+\s*dodaj\s+([\d.,]+)%/gi,
            function(_, b, p) { return '(' + b.replace(',', '.') + '*(1+' + p.replace(',', '.') + '/100))'; });
        raw = raw.replace(/([\d.,]+)\s*\+\s*add\s+([\d.,]+)%/gi,
            function(_, b, p) { return '(' + b.replace(',', '.') + '*(1+' + p.replace(',', '.') + '/100))'; });
        raw = raw.replace(/([\d.,]+)%\s+(?:z|of)\s+([\d.,]+)%/gi,
            function(_, p, q) { return '(' + p.replace(',', '.') + '*' + q.replace(',', '.') + '/100)'; });
        raw = raw.replace(/([\d.,]+)%\s+(?:z|of)\s+([\d.,]+)/gi, '($2*$1/100)');
        raw = raw.replace(/([\d.,]+)\s+(?:z|of)\s+([\d.,]+)%/gi, '($1*$2/100)');
        // „P% od B" = P% × B — jak „vat 8% od B", „12% od dochodu", „odsetki 5% od kwoty".
        // (Dawniej B − P%: cichy zły wynik przy podatkach. Odejmowanie ma jawne formy:
        // „odejmij P% od B", „P% rabatu na B", „B − P%".)
        raw = raw.replace(/([\d.,]+)%\s+od\s+([\d.,]+)/gi, '($2*$1/100)');
        var _pctRe = /^([^%]*[^%\s])\s*([+\-])\s*([\d.,]+)%(?=\s*(?:[+\-]|$))/;
        function _pctChain(str) {
            for (var g = 0; _pctRe.test(str) && g < 40; g++) {
                str = str.replace(_pctRe, function(_, base, op, b) {
                    return '(' + base + ')' + op + '((' + base + ')*' + b.replace(',', '.') + '/100)';
                });
            }
            return str;
        }
        // „(100 + 10%) * 2” = 220: najpierw najgłębsze nawiasy z „B ± P%” (było 200,2 — 10% szło jako 0,1)
        var _pctGrp = /\(([^()]*[+\-]\s*[\d.,]+%\s*)\)/;
        for (var _pg = 0; _pctGrp.test(raw) && _pg < 40; _pg++) {
            var _before = raw;
            raw = raw.replace(_pctGrp, function(_, inner) { return '(' + _pctChain(inner.trim()) + ')'; });
            if (raw === _before) break;
        }
        raw = _pctChain(raw);
        raw = raw.replace(/([\d.,]+)%/g, '($1/100)');
        return { expr: raw, vatMarks: vatMarks, tipMarks: tipMarks };
    }
    function parseNaturalShortcuts(raw) {
        return parseNaturalShortcutsWithMarks(raw).expr;
    }
    // [EN] strip helpers — notepad first-unit mode (faza 5, wcześniej app.js)
    function _stripCurrencyAmounts(raw, fxRates) {
        var tokenRe = _currencyTokenRe(_currencyTokenMap(fxRates || {}));
        if (!tokenRe) return raw;
        var amountRe = new RegExp('([\\d.,]+)\\s*(' + tokenRe + ')(?![a-ząćęłńóśźż0-9])', 'gi');
        var revAmountRe = new RegExp('\\b(' + tokenRe + ')\\s*([\\d.,]+)(?![a-ząćęłńóśźż0-9])', 'gi');
        var out = String(raw || '').replace(amountRe, '$1');
        return out.replace(revAmountRe, '$2');
    }
    function _stripPhysicalUnits(raw, unitNamesRe) {
        if (!unitNamesRe) return raw;
        var unitRe = new RegExp('([\\d.,]+)\\s*(' + unitNamesRe + ')(?![A-Za-z0-9])', 'gi');
        return String(raw || '').replace(unitRe, '$1');
    }
    function _preferredDisplayUnit(cat, opts) {
        var du = (opts && opts.defaultUnits) || {};
        var unitDefs = (opts && opts.unitDefs) || {};
        var unitDisplay = (opts && opts.unitDisplay) || {};
        var name = du[cat];
        if (!name || name === '__auto__') return null;
        var key = String(name).toLowerCase();
        var def = unitDefs[key];
        if (!def || def.cat !== cat) return null;
        return { label: unitDisplay[key] || name, factor: def.factor };
    }
    function _inflectDisplayUnit(value, unit) {
        var F = _fmt();
        if (F.inflectDisplayUnit) return F.inflectDisplayUnit(value, unit);
        return unit;
    }
    // [EN] faza 5 — orkiestrator pipeline evalCalcExpression (plain object, bez STATE)
    /** @typedef {import('./smart-parser').EvaluateResult} EvaluateResult opis pól: js/smart-parser.d.ts */
    /* [PL] „(1/2) h” → „((1/2)*1 h)”: jednostka po nawiasie liczy się jak przy liczbie, więc dostaje tę samą odmianę
       i czytelny czas („60% z 2 godzin” = 1,2 godziny). Przed „^” nie ruszamy: (1/2) m^2 to nie kwadrat całości. */
    function _unitAfterParen(expr, unitNamesRe) {
        if (!unitNamesRe || expr.indexOf(')') < 0) return expr;
        return expr.replace(new RegExp('(\\([\\d.,\\s+\\-*\\/×÷−]+\\))\\s*(' + unitNamesRe + ')(?=\\s*(?:$|[+\\-*\\/)×÷−])|\\s+(?:na|do|to|in|w)\\s)', 'gi'), function (m, par, unit, off) {
            // przed „(” musi stać działanie: sqrt(4) m i 2^(3) m to nie zwykły nawias (lookbehindu nie zna starsze Safari)
            var before = expr.slice(0, off).replace(/\s+$/, '');
            return /(?:^|[(+\-*\/×÷−])$/.test(before) && !/\^\s*[+\-−]$/.test(before) ? '(' + par + '*1 ' + unit + ')' : m;
        });
    }
    /* [EN] ALGEBRA WYMIAROWA — wchodzi tylko tam, gdzie stringowa ścieżka nie umie
       albo gubi wymiar (5 km * 5 km → „25 km”). Jeśli stara ścieżka trafiła w ten sam
       wymiar, oddajemy jej pierwszeństwo — ma za sobą baseline + oracle. */
    function _tryQuantityAlgebra(expr, unitResult, unitOpts) {
        var QALG = _qalg();
        if (!QALG || !QALG.tryEvaluate) return null;
        var res;
        try {
            res = QALG.tryEvaluate(expr, {
                unitDefs: unitOpts.unitDefs,
                unitExact: unitOpts.unitExact,
                unitDisplay: unitOpts.unitDisplay,
                defaultUnits: unitOpts.defaultUnits,
                qty: _qty(),
            });
        } catch (e) { return null; }
        if (res && res.refuse) return {};
        if (!res || !isFinite(res.value)) return null;
        var oldDim = unitResult && unitResult.unit !== null && unitResult.cat
            ? QALG.catDimKey(unitResult.cat) : null;
        var oldExpr = String((unitResult && unitResult.expr) || '');
        // „5 m^2 / 2 m” → „5^2 / 2” w starej ścieżce: wymiar przypadkiem się zgadza, a potęga przeszła z jednostki na liczbę
        var lostPow = oldExpr.indexOf('^') >= 0 && /[A-Za-zÀ-ſΩ\u2126]\s*\^/.test(expr);
        if (oldDim && oldDim === res.dimKey && !lostPow && !/[a-zA-ZÀ-ſ]/.test(oldExpr)) return null;   // stara ścieżka jest zgodna → jej wynik
        var value = res.value;
        if (Math.abs(value) < 1e308 && value !== 0 &&
            !(Number.isInteger(value) && Math.abs(value) <= Number.MAX_SAFE_INTEGER)) {
            value = parseFloat(value.toPrecision(15));
        }
        var unit = res.unit ? _inflectDisplayUnit(value, res.unit) : null;
        var approxNum = false, exactNumText = null;
        if (isFinite(value) && !Number.isInteger(value)) {
            var disp6 = Number(value.toFixed(6));
            if (Math.abs(value - disp6) > Math.abs(value) * 1e-12) {
                approxNum = true;
                exactNumText = _formatLocaleNumber(value, 15) + (unit ? ' ' + unit : '');
            }
        }
        return {
            value: value, unit: unit, text: null,
            kind: res.dimensionless ? 'number' : (res.cat === 'time' ? 'duration' : 'physical'),
            exact: !approxNum, exactText: exactNumText, _qalg: true,
        };
    }
    /* [EN] Czy kwoty się SKRACAJĄ? „100 zł / 20 zł" = 5 (nie „5 zł”), a krzyżowo
       „100 usd / 20 eur" = 4,59 (nie „18,14 zł”). Zwraca policzony stosunek albo null. */
    function _qalgCurrencyRatio(expr, unitOpts, fxRates) {
        var QALG = _qalg();
        if (!QALG || !QALG.tryEvaluate) return null;
        var rates = fxRates || {};
        try {
            var r = QALG.tryEvaluate(expr, {
                unitDefs: unitOpts.unitDefs,
                unitExact: unitOpts.unitExact,
                unitDisplay: unitOpts.unitDisplay,
                defaultUnits: unitOpts.defaultUnits,
                currencyTokens: _currencyTokenMap(rates),
                currencyRate: function (code) { return _currencyRate(code, rates); },
                qty: _qty(),
            });
            return (r && r.dimensionless && isFinite(r.value)) ? r.value : null;
        } catch (e) { return null; }
    }
    function _hasCurrencyRate(expr, fxRates) { // [EN] „zł/h”, „eur/kg” — waluta, ukośnik, słowo
        var tokRe = _currencyTokenRe(_currencyTokenMap(fxRates || {}));
        return !!tokRe && new RegExp('(?:^|[\\d\\s])(?:' + tokRe + ')\\s*\\/\\s*[A-Za-zÀ-ſ]', 'i').test(String(expr || ''));
    }
    /* [EN] Waluta ze stawką (audyt #62): „85 zł/h * 8 h” = 680 zł, „2 eur/kg * 3 kg na eur” = 6 €,
       „100 zł / 4 h” = 25 zł/h. Algebra wymiarów liczy z walutą jako osią (kurs = przelicznik);
       tu tylko waluta wyniku (cel → waluta robocza w Notatniku → domyślna), grosze i wygląd. */
    function _qalgCurrencyQuantity(expr, unitOpts, fxRates, currencyOpts, opts) {
        var QALG = _qalg();
        if (!QALG || !QALG.tryEvaluate) return null;
        var rates = fxRates || {};
        var r;
        try {
            r = QALG.tryEvaluate(expr, {
                unitDefs: unitOpts.unitDefs,
                unitExact: unitOpts.unitExact,
                unitDisplay: unitOpts.unitDisplay,
                defaultUnits: unitOpts.defaultUnits,
                currencyTokens: _currencyTokenMap(rates),
                currencyRate: function (code) { return _currencyRate(code, rates); },
                qty: _qty(),
            });
        } catch (e) { return null; }
        if (!r || !isFinite(r.value)) return null;
        var disp = { currencyCompactSymbols: currencyOpts.currencyCompactSymbols };
        if (r.money) {
            var code = r.targetCode || (opts.keepWorkCurrency && r.workCode) || currencyOpts.defaultCurrency || 'PLN';
            var rate = _currencyRate(code, rates);
            if (!(rate > 0)) return null;
            var precise = parseFloat((r.value / rate).toPrecision(12)); // [EN] szum float z przeliczników (217,034999…) nie może zjeść grosza
            return { value: _roundMoney(precise), unit: _currencyDisplay(code, disp), text: null, kind: 'money', exact: true, exactText: null, preciseValue: precise };
        }
        if (r.rate) {
            var rv = parseFloat(r.value.toPrecision(15));
            return { value: rv, unit: _currencyDisplay(r.workCode, disp) + '/' + r.perUnit, text: null, kind: 'physical', exact: true, exactText: null, _qalg: true };
        }
        return null;
    }
    function _dbgFail(opts, code, detail) { // [EN] opts.debug → diagnostyka zamiast cichego {}
        if (!opts || !opts.debug) return {};
        return { _debugCode: code, _debugDetail: detail != null ? String(detail) : null };
    }
    /* [EN] TOLERANCJA WEJŚCIA — to, co człowiek pisze na kartce i w trakcie pisania:
       końcowe „=" („2 + 2 ="), urwany operator („12 * ") i niedomknięty nawias.
       Wcześniej każde z nich dawało pusty wynik, czyli na ekranie mylące „0". */
    /* [EN] SILNIK CZYTA WŁASNY WYNIK.
       Po „=" wynik wraca do pola, a z historii można go kliknąć — więc to, co
       wypisujemy, musimy umieć odczytać z powrotem. Nie umieliśmy:
         „30.1"        → „30.1.2026 (piątek)" → ∅   (opisowy nawias z dniem tygodnia)
         „czas w Tokio"→ „07:05 (Tokio)"      → ∅   (opisowy nawias z miastem)
         „5 km * 5 km" → „25 km²"             → ∅   (indeks górny nie jest nazwą jednostki)
         „za 4 godziny"→ „00:17 (jutro)"      → ∅   (dopisek _dayShift przy przejściu doby)
       Nawias zdejmujemy TYLKO gdy w środku jest dzień tygodnia, znane miasto albo
       dopisek z _dayShift — „(2+3)" czy „(x)" muszą zostać nietknięte. */
    function _readBackOwnOutput(str) {
        var out = String(str);
        // [EN] liczba e z wykładnikiem (wynik granic: e⁴, 1/e⁶, 2e³) → e^(n); inaczej „2e³” → „2e3” = 2000
        var SUPD = '⁰¹²³⁴⁵⁶⁷⁸⁹';
        out = out.replace(/(^|[^A-Za-zÀ-ſ])e(⁻?[⁰¹²³⁴⁵⁶⁷⁸⁹]+)(?![A-Za-zÀ-ſ])/g, function (_, pre, sup) {
            return pre + 'e^(' + sup.replace('⁻', '-').replace(/[⁰-⁹¹²³]/g, function (c) { return String(SUPD.indexOf(c)); }) + ')';
        });
        out = out.replace(/√e(?![A-Za-zÀ-ſ])/g, 'sqrt(e)');
        // [EN] pierwiastki 3./4. stopnia i log o podstawie z wyników granic: ∛2, ∜3, log₂(3)
        out = out.replace(/([∛∜])\s*(\([^()]*\)|[\d.,]+|[a-zπ])/g, function (_, r, x) {
            var arg = x.charAt(0) === '(' ? x : '(' + x + ')';
            return '(' + arg + '^(1/' + (r === '∛' ? 3 : 4) + '))';
        });
        out = out.replace(/log([₀₁₂₃₄₅₆₇₈₉]+)\(([^()]*)\)/g, function (_, b, u) {
            var base = b.replace(/[₀-₉]/g, function (c) { return String(c.charCodeAt(0) - 0x2080); });
            return '(ln(' + u + ')/ln(' + base + '))';
        });
        // indeks górny: przy jednostce to cyfra (km² → km2), przy liczbie to potęga (5² → 5^2)
        // cos²(x) = (cos x)² — przed regułą jednostek (m² → m2), która zrobiłaby z tego „cos2(x)”
        out = out.replace(/\b(sin|cos|tg|tan|ctg|cot)([\u00b2\u00b3])(?=\s*\()/g, function (_, f, s) { return f + '^' + (s === '\u00b2' ? 2 : 3); });
        out = out.replace(/([A-Za-zÀ-ſ])\u00b2/g, '$12').replace(/([A-Za-zÀ-ſ])\u00b3/g, '$13');
        out = out.replace(/([\dπφ])\s*\u00b2/g, '$1^2').replace(/([\dπφ])\s*\u00b3/g, '$1^3'); // [EN] także π², φ³
        var m = out.match(/^(.*\S)\s*\(([^()]*)\)\s*$/);
        if (m) {
            var inner = String(m[2]).trim().replace(/,\s*(?:jutro|wczoraj|[+-]?\d+\s*dni)$/i, ''); // „(Tokio, jutro)”
            // Dopisek doby z _dayShift: „(jutro)", „(wczoraj)", „(+2 dni)".
            // Sprawdzany ODDZIELNIE, bo „+2 dni" ma cyfrę i znak, więc wypadłby
            // przez filtr matematyczny niżej.
            if (/^(jutro|wczoraj|[+-]\s*\d+\s*dni)$/i.test(inner)) {
                out = m[1];
            } else if (inner && !/[\d+\-*/^]/.test(inner)) {
                var isWeekday = _parseWeekday(inner) >= 0;
                var isCity = !!_tzLookup(inner);
                if (isWeekday || isCity) out = m[1];
            }
        }
        return out.trim();
    }
    /* [EN] Funkcje z listą liczb (średnia, mediana, min, NWD…) przyjmują dowolnie wiele argumentów, a szablon
       z klawiatury ma stałą liczbę okienek □: puste okienka to „nie wpisałem więcej”, nie błąd (audyt #66).
       Zdejmujemy je, gdy w nawiasie zostaje choć jedna wpisana wartość. */
    var _LIST_FN_RE = /\b(avg|mediana|median|odchylenie|wariancja|min|max|sum|suma|nwd|nww|gcd|lcm)\(([^()]*)\)/gi;
    function _dropEmptyListSlots(s) {
        if (String(s).indexOf('\u25A1') < 0) return s;
        return String(s).replace(_LIST_FN_RE, function (m, fn, args) {
            var parts = args.split(';').map(function (a) { return a.trim(); });
            var kept = parts.filter(function (a) { return a && a !== '\u25A1'; });
            return kept.length && kept.length < parts.length ? fn + '(' + kept.join('; ') + ')' : m;
        });
    }
    function _tolerateInput(s) {
        var out = String(s == null ? '' : s).trim();
        if (!out) return out;
        out = _readBackOwnOutput(out);
        out = out.replace(/\s*=\s*$/, '').trim();
        out = out.replace(/\s*[?？]+\s*$/, '').trim(); // „ile to brutto?”, „2+2?” — pytajnik to nie działanie
        // złożona wielkość ze znakiem: „-1 h 30 min” (nasz wynik po „=”), „-5 km 3 m” to −(całość), nie −1 h + 30 min
        var negDur = out.match(/^[-−]\s*(\d[\d.,]*\s*[a-ząćęłńóśźż]+(?:\s+\d[\d.,]*\s*[a-ząćęłńóśźż]+)+)$/i);
        if (negDur) out = '-(' + negDur[1] + ')';
        while (/[+\-*/×÷−^]\s*$/.test(out)) out = out.replace(/[+\-*/×÷−^]\s*$/, '').trim();
        var opens = (out.match(/\(/g) || []).length;
        var closes = (out.match(/\)/g) || []).length;
        if (opens > closes) out += new Array(opens - closes + 1).join(')');
        return out;
    }
    /* Spacja tysięcy („1 000”, „12 345,67”, też NBSP/U+202F z własnego wyniku) → „1000”.
       Reguły preprocessu (VAT, waluty, jednostki, %) łapią liczbę wzorcem [\d.,]+,
       więc widziały tylko OSTATNIĄ grupę: „1 000 zł” = 1 × „000 zł” → 10 zł,
       „netto 12 300 zł” = 12 × netto(300) → 2 926,83 zł. Scalamy na samym wejściu.
       Grupa = 1–3 cyfry, potem same trójki; nie ruszamy cyfr przyklejonych do
       kropki/przecinka z lewej („1,5 000” to nie grupowanie). */
    var _THOUSANDS_RE = /(^|[^\d.,])(\d{1,3})((?:[   ]\d{3})+)(?!\d)/g;
    function _joinThousandGroups(s) {
        // [EN] NBSP/U+202F między cyframi wstawia tylko nasz formatter (wynik po „=” w polu) — to zawsze separator,
        //      także po edycji zaburzającej trójki („1 111 111 11” po ⌫, audyt #78). Nie przed „/” (część całkowita 3 1/12).
        //      Pełne trójki najpierw — inaczej z „2 210 709/52” sklejało się tylko „2210” i nie było wyniku.
        s = String(s).replace(_THOUSANDS_RE, function(_, pre, head, groups) {
            return pre + head + groups.replace(/[   ]/g, '');
        });
        return s.replace(/(\d)[  ](?=\d+(?:[.,]\d+)?(?![\d\/]))/g, '$1');
    }
    // W notatkach i w szybkich obliczeniach ludzie często wpisują „2x 45 eur”
    // zamiast „2 × 45 eur”. Między dwiema liczbami `x` nie może być nazwą
    // zmiennej — jest jednoznacznym mnożeniem. Nie ruszamy „2x^2” ani „x 45”,
    // gdzie x nadal ma sens algebraiczny.
    function _normalizeCompactMultiplier(s) {
        return String(s).replace(/(\d)\s*[xX]\s*(?=\d)/g, '$1 × ');
    }
    // [EN] Fast-path for plain numbers (<=15 int digits or <=9 int + <=6 frac digits):
    // skips ~20 date/NLP/unit/currency regex passes on every keypad digit tap (100% identical result shape).
    var _PLAIN_NUM_FAST_RE = /^[+\-−]?(?:\d{1,15}|\d{0,9}[.,]\d{1,6})$/;
    function _evaluateCore(raw, options) {
        var opts = options || {};
        var fastStr = raw == null ? '' : String(raw).trim();
        if (fastStr && !opts.readbackUnit && _PLAIN_NUM_FAST_RE.test(fastStr)) {
            var fastVal = Number(fastStr.replace('−', '-').replace(',', '.'));
            if (isFinite(fastVal)) {
                if (fastVal === 0) fastVal = 0;
                return {
                    value: fastVal, unit: null, text: null, kind: 'number',
                    exact: true, _exactKnown: true, exactText: null, preciseValue: null, explain: null,
                };
            }
        }
        var firstUnitWins = !!opts.firstUnitWins;
        var tolerated = _tolerateInput(raw);
        if (!tolerated) return _dbgFail(opts, 'empty_input');
        var chemRes = evalChemistry(raw); // [EN] przed matematyką: „H2 + O2 = H2O” to reakcja, nie równanie z literami
        if (chemRes) return chemRes;
        // Agregaty („suma z 100 200 300”) to LISTY liczb — tam spacja rozdziela pozycje.
        var original = _expandPhysConstants(_expandBaseLiterals(_normalizeCompactMultiplier(_joinThousandGroups(tolerated))));
        // liczba mieszana: „3 1/2” = 3,5, „2 1/4 kg” = 2,25 kg (było 31/2 = 15,5 po zjedzeniu spacji)
        original = original.replace(/(^|[\s(+\-−*×·÷])(\d+) (\d+) ?\/ ?(\d+)(?![\d.,\/])/g, '$1($2+$3/$4)');
        // okresowe w wyrażeniach („0.(3) + 1/3”, „0,1(6) + 5/6”); sama komenda „zamień 0.(3) na ułamek” zostaje dla math-steps
        if (!/^(?:zamie[nń]\s+)?[-−]?\d+[.,]\d*\(\d+\)(?:\s+(?:na|jako|w)\s+u[łl]amek(?:\s+zwyk[łl]y)?)?$/i.test(original.trim())) {
            original = original.replace(/(?<![a-zA-Z0-9_])(\d+)[.,](\d*)\((\d+)\)/g, function (m, I, A, P) {
                if (A.length + P.length > 15) return m;
                var n1 = BigInt(I + A), n2 = BigInt(I + A + P);
                var num = n2 - n1, den = (10n ** BigInt(A.length + P.length)) - (10n ** BigInt(A.length));
                var a = num < 0n ? -num : num, b = den;
                while (b) { var t = a % b; a = b; b = t; }
                return '(' + (num / a).toString() + '/' + (den / a).toString() + ')';
            });
        }
        var fxRates = opts.fxRates || {};
        var currencyOpts = {
            fxRates: fxRates,
            fxReady: !!opts.fxReady,
            defaultCurrency: opts.defaultCurrency || 'PLN',
            currencyCompactSymbols: opts.currencyCompactSymbols !== false,
        };
        var constOpts = {
            constants: opts.constants,
            unitDefs: opts.unitDefs || {},
            fxRates: fxRates,
            evalConstNumeric: opts.evalConstNumeric,
        };
        var unitOpts = {
            firstUnitWins: firstUnitWins,
            unitDefs: opts.unitDefs || {},
            unitExact: opts.unitExact || {},
            unitDisplay: opts.unitDisplay || {},
            unitNamesRe: opts.unitNamesRe || '',
            defaultUnits: opts.defaultUnits || {},
        };
        var clockRes = evalClockExpression(original);
        if (clockRes) {
            return { value: clockRes.value, text: clockRes.text, kind: clockRes.kind || 'clock', exact: clockRes.exact, exactText: clockRes.exactText };
        }
        var tzRes = evalTimezoneExpression(original);
        if (tzRes) {
            return { value: tzRes.value, text: tzRes.text, kind: tzRes.kind || 'clock', exact: tzRes.exact !== false, _stateClear: true };
        }
        var spanRes = evalTimespanExpression(original);
        if (spanRes) return spanRes;
        var workRes = evalWorkTime(original);
        if (workRes) return workRes;
        var remainRes = evalPeriodRemaining(original);
        if (remainRes) return remainRes;
        var dateRes = evalDateExpression(original);
        if (dateRes) {
            return { value: dateRes.value, text: dateRes.text, kind: 'date' };
        }
        var pctBaseQ = evalPercentBaseQuery(original, currencyOpts);
        if (pctBaseQ) return pctBaseQ;
        var pctOfPct = evalPercentOfPercent(original);
        if (pctOfPct) return pctOfPct;
        var pctQ = evalPercentQuery(original);
        if (pctQ) return pctQ;
        var pctDiffQ = evalPercentDifference(original);
        if (pctDiffQ) return pctDiffQ;
        var periodPctQ = evalPeriodPercentage(original);
        if (periodPctQ) return periodPctQ;
        var aggregateQ = evalAggregate(tolerated);
        if (aggregateQ) return aggregateQ;
        var routeQ = evalRouteCost(original);
        if (routeQ) return routeQ;
        var taxQ = evalTaxExpression(original);
        if (taxQ) return taxQ;
        var sciQ = evalScience(original);
        if (sciQ) return sciQ;
        var C = _color();
        var colorQ = C && C.evalColorExpression ? C.evalColorExpression(tolerated) : null;
        if (colorQ) return colorQ;
        var fmtQ = evalNumberFormat(original, function (e) { return _evaluateCore(e, opts); });
        if (fmtQ) return fmtQ;
        try {
            var expr = original;
            expr = resolveCalcConstants(expr, constOpts);
            expr = expandNumericShorthands(expr);
            expr = _normalizeUnits(expandCurrencyShorthands(expr, { fxRates: fxRates }));
            var unitMix = firstUnitWins ? analyzeUnitMix(expr, {
                fxRates: fxRates,
                unitDefs: unitOpts.unitDefs,
                unitNamesRe: unitOpts.unitNamesRe,
            }) : null;
            var unitHits = (unitMix && unitMix.hits) || [];
            var useFirstWins = !!(firstUnitWins && unitMix && unitMix.needsFirstWins);
            var firstHit = useFirstWins && unitHits.length ? unitHits[0] : null;
            if (useFirstWins && firstHit && firstHit.kind === 'physical' && !firstHit.dimensionless) {
                expr = _stripCurrencyAmounts(expr, fxRates);
            }
            var exprBeforeCurrency = expr;
            // [EN] stawka zapisana jedną jednostką („25 zł/h”, także odczyt własnego wyniku) — od razu algebra wymiarów (audyt #62)
            if (_hasCurrencyRate(expr, fxRates)) {
                var rateOnly = _qalgCurrencyQuantity(expr, unitOpts, fxRates, currencyOpts, opts);
                if (rateOnly) return rateOnly;
            }
            var curRes = resolveCurrencyExpression(expr, currencyOpts);
            if (curRes.pending) return { pendingFx: true };
            /* Kwoty w tej samej walucie się SKRACAJĄ → wynik jest gołą liczbą.
               Stara ścieżka zdejmowała symbol waluty, liczyła „100/20" i dopiero na
               końcu mnożyła przez kurs — stąd „100 usd / 20 usd" = 19,75 zamiast 5. */
            var curRatio = curRes.hasCurrency
                ? _qalgCurrencyRatio(exprBeforeCurrency, unitOpts, fxRates) : null;
            var curCancels = curRatio !== null;
            expr = curRes.expr;
            if (useFirstWins && firstHit && firstHit.kind === 'currency') {
                expr = _stripPhysicalUnits(expr, unitOpts.unitNamesRe);
            }
            var nat = parseNaturalShortcutsWithMarks(expr);
            expr = nat.expr;
            var vatMarks = nat.vatMarks;
            var tipMarks = nat.tipMarks;
            var beforeAns = expr;
            expr = resolveCalcAnswer(expr, opts.lastAnswer); // dopiero tu: tysiące cyfr z „ans” nie przechodzą przez wzorce walut i jednostek
            var longRes = evaluateLong(expr, opts); // „ans” potrafi wstawić tysiące cyfr
            if (longRes && !curRes.hasCurrency) return longRes;
            if (longRes && _OVER_FLOAT_RE.test(expr)) return _tooBig(); // kwota liczy się floatem
            expr = resolveTrigDegrees(expr);
            var _NUM = _numeric();
            // Dokładne liczenie na ułamkach BigInt: długie i wielkie liczby bez gubienia cyfr. Kwoty idą floatem (kurs, grosze).
            var lits = (opts.literals || []).slice(), ans = opts.lastAnswer, ansRatio = opts.lastAnswerRatio;
            if (expr !== beforeAns) {
                var ansTxt = (typeof ans === 'number' ? _plainDecimalStr(ans) : String(ans)).replace('-', '');
                lits.push({ text: ansTxt, ratio: ansRatio === undefined || (ansRatio === null && _digitsOf(ansTxt).length <= 12) ? '' : ansRatio });
            }
            var exact = curRes.hasCurrency || !_NUM.tryExactCalc ? null : _NUM.tryExactCalc(expr, _numberSource(raw, lits));
            var exactErr = exact && exact.error ? exact.error : null;
            if (exactErr) exact = null;
            var sure = !!exact && !exact.rough; // [EN] rough: wśród liczb jest przybliżenie na 15 cyfrach, więc ułamek nie jest prawdą
            if (exact) {
                var ex6 = _NUM.exactToDecimal(exact, 6), exP = ex6.str.replace('-', '').split('.');
                if (exP[0].length > 15 || (exact.long && (!exP[1] ? ex6.exact : exP[0].length + exP[1].length > 15))) return _bigResult(exact, ex6);
            }
            var exprBeforeUnits = expr;
            // Mb/Gb/Tb (bity) — tabela jednostek zna tylko bajty i bez tego „100 Mb na MB” dawało
            // 100 MB zamiast 12,5. Cichy zły wynik jest gorszy niż brak. (Transfer „1 TB przy 100 Mbps” ma własną trasę wyżej.)
            // shortcut: odmowa zamiast przeliczania bitów; dodać bity do tabeli, gdy ktoś o nie poprosi
            if (/(?:\d|\b(?:na|w|to|in))\s*[KMGTP]b(?:\/s|ps)?(?![A-Za-z])/.test(original)) return _dbgFail(opts, 'bits_unsupported');
            var unitResult = resolveUnitsExpression(curRes.hasCurrency ? expr : _unitAfterParen(expr, unitOpts.unitNamesRe), unitOpts);
            if (!curRes.hasCurrency && !firstUnitWins) {
                var qalgOut = _tryQuantityAlgebra(exprBeforeUnits, unitResult, unitOpts);
                if (qalgOut) return qalgOut;
            }
            expr = unitResult.expr;
            var unitDefs = unitOpts.unitDefs;
            var unitIsCustom = unitResult.cat && String(unitResult.cat).indexOf('custom:') === 0;
            var customKey = unitIsCustom ? String(unitResult.cat).slice('custom:'.length) : null;
            var unitIsDimensionless = customKey && unitDefs[customKey] && unitDefs[customKey].dimensionless;
            if (curRes.hasCurrency && unitResult.unit !== null && !unitIsDimensionless && !useFirstWins) {
                // [EN] stawka „waluta na jednostkę” (85 zł/h * 8 h, 100 zł / 4 h) — algebra wymiarów z osią waluty (audyt #62)
                var rateOut = _qalgCurrencyQuantity(exprBeforeCurrency, unitOpts, fxRates, currencyOpts, opts);
                if (rateOut) return rateOut;
                return _dbgFail(opts, 'unit_mix', 'currency+physical without firstUnitWins');
            }
            var unit = curRes.hasCurrency ? curRes.unit : unitResult.unit;
            if (opts.keepWorkCurrency && curRes.hasCurrency && curRes.workCode && !curRes.convert) {
                unit = _currencyDisplay(curRes.workCode, { currencyCompactSymbols: currencyOpts.currencyCompactSymbols });
            }
            // [EN] argumenty funkcji: „round(23,456; 1)”, „sum(1, 2, 3)” — przecinek ZE spacją albo średnik
            if (/[a-z]\s*\(/i.test(expr)) expr = expr.replace(/,\s+/g, ';');
            expr = expr.replace(/,(?=\d)/g, '.');
            expr = expr.replace(/×/g, '*').replace(/÷/g, '/').replace(/−/g, '-');
            // dwie liczby obok siebie („2 3”, „12 5 zł”) to nie liczba 23 — bez zgadywania
            if (/\d\s+\.?\d/.test(expr)) return _dbgFail(opts, 'split_number', expr);
            expr = expr.replace(/\s+/g, '');
            if (!expr) return _dbgFail(opts, 'empty_expr');
            // [EN] wolna zmienna x (x² − 5, 2x + 1, także ręcznie sklejone xsin(x), xsqrt(9)) nie ma wartości — kompilator wykresów liczył ją w x = 0
            if (/(^|[^a-ząćęłńóśźż])x(?![a-ząćęłńóśźż])/.test(expr) || new RegExp('(^|[^a-ząćęłńóśźż])x(?=' + _FNS.alt + '|sign|sgn|sqrt|cbrt|abs)', 'i').test(expr)) return _dbgFail(opts, 'free_var', expr);
            var fn = _NUM.compileGraphExpression ? _NUM.compileGraphExpression(expr, { degrees: true }) : null;
            if (!fn) return _dbgFail(opts, 'no_numeric', 'MATM0_NUMERIC.compileGraphExpression missing');
            // [EN] float gubił tu wynik: 10^20 + 1 − 10^20 = 0 zamiast 1, 621 mod 1,8 = 1,8 zamiast 0
            var value = exact ? _NUM.ratToNumber(exact) : fn(0);
            if (!curRes.hasCurrency && unitResult.workFactor) value = value * unitResult.workFactor;
            // [EN] jawna konwersja „… w <waluta>” zawsze daje walutę docelową (także w Notatniku z keepWorkCurrency)
            if (curRes.hasCurrency && curRes.curMul && isFinite(value) && (curRes.convert || !opts.keepWorkCurrency) && !curCancels) value = value * curRes.curMul;
            var preciseValue = null;
            if (curRes.hasCurrency && isFinite(value) && !curCancels) {
                preciseValue = value;
                value = _roundMoney(value);
            }
            if (curCancels) value = curRatio;              // stosunek kwot — bez kursu i bez groszy
            var valueBase = value;
            if (!curRes.hasCurrency && unitResult.displayFactor) value = value / unitResult.displayFactor;
            var _QTY = (typeof window !== 'undefined' && window.MATM0_QTY) ||
                (typeof self !== 'undefined' && self.MATM0_QTY) || null;
            // Po „=” aplikacja wkłada wynik z powrotem do pola. Gdy wynik był
            // jawną konwersją, zachowujemy jej jednostkę w tym jednym odczycie;
            // w przeciwnym razie auto-dobór zmieniał np. „4,409245 pounds” na mg.
            var _readbackKey = opts.readbackUnit ? _unitKey(opts.readbackUnit) : '';
            var _readbackDef = _readbackKey && unitOpts.unitDefs[_readbackKey];
            var _keepReadbackUnit = !curRes.hasCurrency && _readbackDef &&
                _readbackDef.cat === unitResult.cat && isFinite(valueBase);
            if (_keepReadbackUnit) {
                value = valueBase / _readbackDef.factor;
                unit = (opts.unitDisplay || {})[_readbackKey] || _readbackKey;
            }
            var _autoMode = (opts.defaultUnits || {})[unitResult.cat] === '__auto__';
            if (!curRes.hasCurrency && unitResult.cat && isFinite(valueBase) && _QTY &&
                _autoMode && !_keepReadbackUnit && unitResult.cat !== 'time' && !unitResult.explicitConvert &&
                Math.abs(valueBase) > 0) {
                var _autoU = _QTY.chooseUnit(unitResult.cat, valueBase);
                var _autoInfo = _autoU && _QTY.unitInfo ? _QTY.unitInfo(_autoU) : null;
                if (_autoInfo) {
                    value = valueBase / _autoInfo.factor;
                    unit = (opts.unitDisplay || {})[_autoU] || _autoU;
                }
            }
            // [EN] NaN ≠ ∞. „(-8)^(1/3)" = Math.pow(-8, 0.333…) = NaN, a wcześniej
            // wpadało w tę samą gałąź co dzielenie przez zero i pokazywało „∞”.
            if (typeof value === 'number' && isNaN(value)) {
                return { value: null, unit: null, error: 'NaN', text: 'nieokreślone', kind: 'number' };
            }
            // [EN] 1/0 nie ma wyniku (nie ∞): napis jak w szkole, granice 0⁺/0⁻ podpowiada chip (js/hint-rules.js).
            // shortcut: dzielenie poznajemy po znaku / ÷ : w zapisie; 1e400/2 też tu trafi — rzadkie, rozdzielić przy błędzie
            if (!isFinite(value)) {
                var _div0 = exactErr ? exactErr === 'div0' : /[\/÷:]/.test(String(raw));
                return { value: null, unit: null, error: _div0 ? 'div0' : 'overflow', text: _div0 ? 'Nie dzielimy przez 0' : 'Liczba za duża', kind: 'number' };
            }
            var rawValue = value;
            if (Math.abs(value) < 1e308 && value !== 0 &&
                !(Number.isInteger(value) && Math.abs(value) <= Number.MAX_SAFE_INTEGER)) {
                value = parseFloat(value.toPrecision(15));
            }
            // [EN] arcsin(1/2) = 30° — kąt w stopniach dostaje „°” i pod spodem ten sam kąt w radianach (π/6 rad)
            var angleExplain = null;
            if (fn.angleDeg && !curRes.hasCurrency && !unit) {
                unit = '°';
                var _rad = value * Math.PI / 180, _piT = _FNS.piText(_rad);
                angleExplain = { title: 'Kąt', textRows: [['W radianach', (_piT ? _piT : '≈ ' + _formatLocaleNumber(_rad, 4)) + ' rad']] };
            }
            if (unit) unit = _inflectDisplayUnit(value, unit);
            var valKind = curRes.hasCurrency ? 'money' : (unitResult.cat || angleExplain ? (unitResult.cat === 'time' ? 'duration' : 'physical') : 'number');
            if (curCancels) { unit = null; valKind = 'number'; }   // kwoty się skróciły → goła liczba
            var _timeDu = (opts.defaultUnits || {}).time;
            var readableTime = null;
            if (!curRes.hasCurrency && unitResult.cat === 'time' && !unitResult.explicitConvert &&
                (_timeDu === '' || _timeDu === '__auto__') && !_preferredDisplayUnit('time', opts) &&
                isFinite(valueBase) && typeof formatDurationSeconds === 'function') {
                // [EN] valueBase = POLICZONA wartość w bazie (s). `unitResult.valueInBase`
                // to tylko suma literałów z wejścia — przy „2 h * 3” dawało 2 h zamiast 6 h.
                readableTime = formatDurationSeconds(valueBase);
            }
            var approxNum = false, exactNumText = null;
            if (isFinite(value) && !Number.isInteger(value)) {
                var disp6 = Number(value.toFixed(6));
                if (Math.abs(value - disp6) > Math.abs(value) * 1e-12) {
                    approxNum = true;
                    exactNumText = _formatLocaleNumber(value, 15) + (unit ? ' ' + unit : '');
                }
            }
            // [EN] 15 cyfr floata nie pokazało całej prawdy (14 142 135 623,731) — dokładny ułamek rozstrzyga, inaczej _roundedBig w evaluate
            if (!sure && Math.abs(value) >= 1e9 && Math.abs(rawValue - value) > Math.abs(value) * 9e-16) approxNum = true;
            // [EN] znamy dokładny ułamek: „≈” wtedy i tylko wtedy, gdy różni się od liczby na ekranie — szum floata (226,200000000001) się nie liczy
            if (sure) {
                var shownTxt = _formatLocaleNumber(value, 6), shownQ = _NUM.tryExactCalc(shownTxt);
                if (shownQ && !shownQ.error) approxNum = shownQ.n * exact.d !== exact.n * shownQ.d;
                if (!approxNum) exactNumText = null;
                else if (!exactNumText) exactNumText = _NUM.groupBigIntStr(_NUM.exactToDecimal(exact, 15).str);
            }
            return {
                value: value, unit: unit, text: readableTime, kind: valKind, _exactKnown: sure, ratio: sure && approxNum ? _NUM.ratText(exact) : null,
                exact: !approxNum, exactText: exactNumText, preciseValue: preciseValue,
                explain: _vatExplain(vatMarks, preciseValue != null ? preciseValue : value, unit, unitResult.cat)
                    || _tipExplain(tipMarks, preciseValue != null ? preciseValue : value, unit, unitResult.cat) || angleExplain,
            };
        } catch (err) {
            return _dbgFail(opts, 'parse_error', err && err.message);
        }
    }
    // Rozpisanie VAT pod wynikiem: netto / VAT / brutto + jawna informacja, że 23% to stawka
    // domyślna. Tylko gdy całe wyrażenie to JEDNA operacja VAT („100 zł netto”, „brutto 100”,
    // „100 + vat”, „vat od 100”) — przy „100 + vat + 50” wynik nie jest już samym brutto.
    function _vatExplain(marks, v, unit, physCat) {
        if (!marks || marks.length !== 1 || !marks[0].full || physCat || !isFinite(v)) return null;
        var mk = marks[0], r = mk.rate / 100, net, tax, gross;
        if (mk.mode === 'gross') { gross = v; net = v / (1 + r); tax = gross - net; }
        else if (mk.mode === 'net') { net = v; tax = v * r; gross = net + tax; }
        else { if (!(r > 0)) return null; tax = v; net = v / r; gross = net + tax; }
        var rTxt = _formatLocaleNumber(mk.rate, 2) + '%';
        var round = function (x) { return Math.round(x * 100) / 100; };
        return {
            title: mk.def ? 'VAT ' + rTxt + ' · stawka domyślna (inną dopisz, np. „… 8%”)' : 'VAT ' + rTxt,
            tip: 'Rozpisz VAT ' + rTxt, // telefon pokazuje tylko przycisk, więc stawka stoi na nim
            unit: unit || '',
            rows: [['Netto', round(net)], ['VAT ' + rTxt, round(tax)], ['Brutto', round(gross)]],
        };
    }
    // Audyt #33 + #57: krótkie rozpisanie kwoty napiwku (Rachunek / Napiwek / Razem [+ Na osobę]).
    function _tipExplain(marks, v, unit, physCat) {
        if (!marks || marks.length !== 1 || !marks[0].full || physCat || !isFinite(v)) return null;
        var mk = marks[0], r = mk.rate / 100, split = mk.split > 1 ? mk.split : 1;
        var total = v * split, base = total / (1 + r), tip = total - base;
        var pTxt = _formatLocaleNumber(mk.rate, 2) + '%';
        var round = function (x) { return Math.round(x * 100) / 100; };
        var rows = [['Rachunek', round(base)], ['Napiwek (' + pTxt + ')', round(tip)], ['Razem', round(total)]];
        if (split > 1) rows.push(['Na osobę (÷' + split + ')', round(v)]);
        return {
            title: split > 1 ? ('Napiwek ' + pTxt + ' · na ' + split + ' os.') : ('Napiwek ' + pTxt),
            unit: unit || '',
            rows: rows,
        };
    }
    // [EN] przed walutą: k/tys + „usd 1k"; po walucie: NL + trig (app.js woła w dwóch miejscach pipeline)
    function preprocessShorthands(raw, options) {
        return expandCurrencyShorthands(expandNumericShorthands(raw), options);
    }
    function preprocessNatural(raw) {
        return resolveTrigDegrees(parseNaturalShortcuts(raw));
    }

    /* ── WARSTWA SYNONIMÓW (fallback) ──────────────────────────────────────────
       Silnik rozumiał JEDNO sformułowanie, a bliski wariant o tym samym znaczeniu
       już nie („od 8:00 do 16:30" ✓ / „ile godzin od 8:00 do 16:30" ∅). Dla
       użytkownika wygląda to jak losowa awaria, nie jak brak funkcji.

       Kontrakt jest taki sam jak przy algebrze wymiarowej: warstwa wchodzi WYŁĄCZNIE
       tam, gdzie rdzeń zwrócił pustkę. Każde dotąd poprawne wyrażenie idzie starą
       ścieżką, więc baseline nie może dryfować.

       Reguły: js/synonyms.js (MATM0_SYN). Bramka: test/synonyms.js. */
    function _isEmptyResult(r) {
        if (!r) return true;
        if (r.pendingFx) return false;          // czeka na kursy — nie nasza sprawa
        if (r.big) return false;
        if (r.error) return false;              // „nieokreślone" to ODPOWIEDŹ, nie cisza
        return r.value == null && r.text == null;
    }
    function _synonymsApi() {
        if (typeof window !== 'undefined' && window.MATM0_SYN) return window.MATM0_SYN;
        if (typeof self !== 'undefined' && self.MATM0_SYN) return self.MATM0_SYN;
        return null;
    }
    function _trySynonyms(raw, opts) {
        var syn = _synonymsApi();
        if (!syn || typeof syn.candidates !== 'function') return null;
        var list;
        try { list = syn.candidates(raw); } catch (e) { return null; }
        if (!list || !list.length) return null;
        // __noSynonyms — rekurencja przez formę kanoniczną jest zbędna i ryzykowna
        var inner = {};
        for (var k in opts) if (Object.prototype.hasOwnProperty.call(opts, k)) inner[k] = opts[k];
        inner.__noSynonyms = true;
        for (var i = 0; i < list.length; i++) {
            var c = list[i];
            var r = null;
            try { r = _evaluateCore(c.expr, inner); } catch (e) { r = null; }
            if (_isEmptyResult(r)) continue;
            if (!c.convertTo) return r;
            // Pytanie prosiło o inną jednostkę — składamy z drugą, też przetestowaną
            // zdolnością silnika (konwersja), zamiast dublować logikę dat/zegara.
            if (r.value == null || !c.fromUnit) return r;
            var conv = null;
            var bridge = _plainDecimalStr(r.value) + ' ' + c.fromUnit + ' w ' + c.convertTo;
            try { conv = _evaluateCore(bridge, inner); } catch (e) { conv = null; }
            if (!_isEmptyResult(conv)) return conv;
            // Konwersja nie wyszła (np. miesiące nie są przeliczalną jednostką czasu).
            // NIE oddajemy formy kanonicznej — „ile miesięcy do 25.12" odpowiedziane
            // jako „87 dni" to odpowiedź na INNE pytanie. Lepiej milczeć: apka ma na to
            // ścieżkę „Nie rozumiem…", a cichy zły wynik jest gorszy niż brak wyniku.
            continue;
        }
        return null;
    }
    /* ── ZWYKŁE ZDANIA (audyt 2027-01) ── ten sam kontrakt co synonimy: tylko gdy nic innego nie dało wyniku, wzorzec obejmuje cały wpis,
       a wynik liczy istniejąca reguła (forma kanoniczna). Dni roboczych „od dziś” celowo nie ma: bez kalendarza świąt data byłaby zła. */
    var _N = '\\d+(?:[.,]\\d+)?', _A = '(' + _N + '(?:\\s*(?:z[lł]|pln|eur|euro|usd|€|\\$))?)', _PCT = '(?:%|procent[a-zó]*)', _P = '(' + _N + ')\\s*' + _PCT;
    var _LEN = '(mm|cm|dm|m|km)', _ROOM = '(?:(?:pok[oó]j|[sś]ciana|pod[lł]oga|sufit|dzia[lł]ka|salon|kuchnia|[lł]azienka|pole|powierzchnia|wymiary)\\s+(?:ma\\s+)?)?';
    var _ASK_GROSS = '(?:na|to ile|ile|ile to|ile to jest|a ile to)\\s+brutto';
    var _NATURAL_PCT = 3; // tyle pierwszych reguł daje goły procent ze zdania; Notatnik ich nie stosuje, żeby nie weszły do sumy
    /** @type {Array<[RegExp, (m: RegExpMatchArray) => string]>} */
    var _NATURAL = [
        [_P + '\\s+ze?\\s+' + _A, function (m) { return m[1] + '% z ' + m[2]; }],
        [_P + '\\s+to\\s+' + _A + '\\s*,?\\s+(?:to\\s+)?ile\\s+(?:to|jest|wynosi)\\s+(' + _N + ')\\s*%', function (m) { return m[1] + '% to ' + m[2] + ', ile ' + m[3] + '%'; }],
        ['r[oó][zż]nica\\s+procentowa\\s+(' + _N + ')\\s+(?:i|a|oraz)\\s+(' + _N + ')', function (m) { return 'różnica procentowa między ' + m[1] + ' a ' + m[2]; }],
        [_A + '\\s+(minus|plus)\\s+' + _P, function (m) { return m[1] + (m[2].toLowerCase() === 'plus' ? ' + ' : ' - ') + m[3] + '%'; }],
        // VAT: słowa netto/brutto mówią, czym JEST kwota
        [_A + '\\s+netto\\s*(?:\\+|plus)\\s*(?:(' + _N + ')\\s*%\\s*)?vat(?:\\s+(' + _N + ')\\s*%)?', function (m) { return _vatAsk(m, ' netto ile to brutto'); }],
        [_A + '\\s+brutto\\s*(?:bez|minus|-|−)\\s*(?:(' + _N + ')\\s*%\\s*)?vat(?:\\s+(' + _N + ')\\s*%)?', function (m) { return _vatAsk(m, ' brutto ile to netto'); }],
        ['netto\\s+z\\s+' + _A + '\\s+brutto(?:\\s+(?:przy\\s+|vat\\s+)?(' + _N + ')\\s*%)?', function (m) { return m[1] + ' brutto ile to netto' + _vatTail(m[2]); }],
        ['brutto\\s+z\\s+' + _A + '\\s+netto(?:\\s+(?:przy\\s+|vat\\s+)?(' + _N + ')\\s*%)?', function (m) { return m[1] + ' netto ile to brutto' + _vatTail(m[2]); }],
        // pensja: „na rękę” albo słowo „pensja” rozstrzyga, że to nie VAT
        [_A + '\\s+na\\s+r[eę]k[eę]\\s+' + _ASK_GROSS, function (m) { return 'brutto z ' + m[1] + ' na rękę'; }],
        ['(?:pensja|wyp[lł]ata|wynagrodzenie)\\s+' + _A + '\\s+(?:netto|na\\s+r[eę]k[eę])\\s+' + _ASK_GROSS, function (m) { return 'brutto z ' + m[1] + ' na rękę'; }],
        ['(?:pensja|wyp[lł]ata|wynagrodzenie)\\s+' + _A + '\\s+brutto\\s+(?:na|to ile|ile|ile to)\\s+(?:netto|na\\s+r[eę]k[eę])', function (m) { return 'pensja ' + m[1] + ' brutto'; }],
        ['(?:za\\s+)?(\\d+)\\s+([a-ząćęłńóśźż]+)\\s+od\\s+(dzi[sś]|dzisiaj|teraz|jutra|\\d{1,2}\\.\\d{1,2}\\.\\d{4})', function (m) {
            return _isDateUnit(_plFold(m[2])) ? (/^jutra$/i.test(m[3]) ? 'jutro' : m[3]) + ' + ' + m[1] + ' ' + m[2] : '';
        }],
        [_ROOM + '(' + _N + ')\\s*' + _LEN + '?\\s*[x×]\\s*(' + _N + ')\\s*' + _LEN + '(?:\\s*,?\\s*(?:to\\s+)?ile\\s+(?:to\\s+)?(m2|m²|m\\^2|metr[oó]w(?:\\s+kwadratowych)?))?', function (m) {
            return m[1] + ' ' + (m[2] || m[4]) + ' * ' + m[3] + ' ' + m[4] + (m[5] ? ' na m2' : '');
        }],
        [_ROOM + '(' + _N + ')\\s*' + _LEN + '?\\s*[x×]\\s*(' + _N + ')\\s*' + _LEN + '?\\s*[x×]\\s*(' + _N + ')\\s*' + _LEN, function (m) {
            if (!m[4] && m[2] && m[2] !== m[6]) return ''; // „4 cm x 5 x 2 m”: nie wiadomo, czego jest 5
            return m[1] + ' ' + (m[2] || m[4] || m[6]) + ' * ' + m[3] + ' ' + (m[4] || m[6]) + ' * ' + m[5] + ' ' + m[6];
        }],
        [_A + '\\s*[/:÷]\\s*(\\d+)\\s*(?:osoby|os[oó]b|os\\.?|ludzi)', function (m) { return m[1] + ' / ' + m[2]; }],
    ].map(function (r) { return [new RegExp('^' + r[0] + '$', 'i'), /** @type {(m: RegExpMatchArray) => string} */ (r[1])]; });
    /* dwie różne stawki w jednym zdaniu: nie zgadujemy, którą wybrać */
    function _vatAsk(/** @type {RegExpMatchArray} */ m, /** @type {string} */ ask) { return m[2] && m[3] && m[2] !== m[3] ? '' : m[1] + ask + _vatTail(m[2] || m[3]); }
    function _vatTail(/** @type {string|undefined} */ r) { return r ? ' ' + r + '%' : ''; }
    /* „wzrost z 80 na 100”, „o ile % spadło z 200 do 150”: zmiana względem wartości początkowej, spadek z minusem */
    var _CHANGE_RE = new RegExp('^(?:o\\s+ile\\s+' + _PCT + '\\s+)?(?:wzrost|wzros[lł][aoy]|wzr[oó]s[lł]|spadek|spad[lł][aoy]?|zmiana|podwy[zż]ka|obni[zż]ka|zdro[zż]a[lł][aoy]?|potania[lł][aoy]?)(?:\\s+(?:procentow[ay]|ceny|cena))?\\s+(?:z|ze|od)\\s+' + _A + '\\s+(?:na|do)\\s+' + _A + '$', 'i');
    /* „2000 W przez 3 godziny po 1,10 zł za kWh” — bez flagi i: mW i MW to inne jednostki */
    var _ENERGY_RE = new RegExp('^(' + _N + ')\\s*([kK]?[wW])\\s+przez\\s+(' + _N + ')\\s*(h|godz[a-zęy]*\\.?|min[a-zęy]*\\.?)\\s+(?:po|przy\\s+cenie)\\s+(' + _N + ')\\s*(?:zł|zl|pln|PLN)\\s*(?:za|\\/)\\s*(?:1\\s*)?[kK][wW][hH]$');
    /** @param {string} raw @returns {EvaluateResult|null} */
    function _tryNatural(raw, opts) {
        var s = _joinThousandGroups(String(raw == null ? '' : raw).trim()).replace(/\s+/g, ' ').replace(/\s*[?=]+$/, ''), m;
        if (!s || s.length > 120) return null;
        var num = function (/** @type {string} */ x) { return parseFloat(x.replace(',', '.')); };
        var note = !!(opts && opts.notepad); // notatka to też zwykły tekst: procent ze zdania nie może wejść do sumy
        if (!note && (m = s.match(_CHANGE_RE))) {
            var codes = _currencyTokenMap((opts && opts.fxRates) || {});
            var unitOf = function (/** @type {string} */ x) { var u = x.replace(/[\d.,\s]/g, '').toLowerCase(); return codes[u] || u; };
            // mała zmiana ma być widoczna: 0,001%, nie 0%
            var show = function (/** @type {number} */ x, /** @type {number} */ digits) { return _formatLocaleNumber(x, Math.abs(x) < 0.01 ? 15 : digits); };
            if (unitOf(m[1]) !== unitOf(m[2]) && unitOf(m[1]) && unitOf(m[2])) return null; // 80 zł → 100 eur: to nie ta sama skala
            var a = num(m[1]), b = num(m[2]), ch = _pctDiff(String(a), String(b));
            if (!ch) return null;
            var word = b < a ? 'Spadek o ' : b > a ? 'Wzrost o ' : 'Bez zmian: ';
            var how = { title: word + show(Math.abs(ch.value || 0), 2) + '%', textRows: [['Różnica', show(parseFloat((b - a).toPrecision(12)), 6).replace('-', '−')], ['Liczone od', show(a, 6) + ' (wartość początkowa)']], rows: [] };
            ch.explain = how;
            return ch;
        }
        if ((m = s.match(_ENERGY_RE))) {
            var kwh = num(m[1]) * (/^k/i.test(m[2]) ? 1 : 0.001) * num(m[3]) / (/^min/.test(m[4]) ? 60 : 1), cost = _roundMoney(parseFloat((kwh * num(m[5])).toPrecision(12)));
            return { value: cost, unit: 'zł', kind: 'money', text: _formatMoneyNumber(cost) + ' zł (energia: ' + _formatLocaleNumber(kwh, 3) + ' kWh)' };
        }
        // „M(H2O)” dopiero tutaj: gdy M to stała albo funkcja użytkownika, wygrywa ona
        var own = ((opts && opts.constants) || []).some(function (/** @type {{ name?: string }} */ c) { return /^M(?:\(|$)/.test(c.name || ''); });
        if (!note && !own && (m = s.match(/^M ?\( ?([A-Z[(]\S*) ?\)$/))) return /** @type {EvaluateResult|null} */ (evalScience('masa molowa ' + m[1]));
        var bare = s.replace(/^(?:cena|kwota|koszt)\s+(?=\d)/i, '');
        if (bare !== s && /%$/.test(bare)) {
            var priced = _evaluateAny(bare, Object.assign({}, opts, { __noNatural: true }));
            if (!_isEmptyResult(priced)) return priced;
        }
        s = bare;
        for (var i = note ? _NATURAL_PCT : 0; i < _NATURAL.length; i++) {
            if (!(m = s.match(_NATURAL[i][0]))) continue;
            var expr = _NATURAL[i][1](m);
            if (!expr || expr === s) continue;
            var r = _evaluateAny(expr, Object.assign({}, opts, { __noNatural: true }));
            if (!_isEmptyResult(r)) return r;
        }
        var ch2 = _chem();
        return !note && ch2 && ch2.P.nearMiss ? ch2.P.nearMiss(s) : null;
    }
    /* [EN] Wynik z floata, w którym zera na końcu nie są prawdziwymi cyframi: ponad 2^53, z liczby dłuższej niż 15 cyfr
       albo z częścią dziesiętną, na którą zabrakło miejsca w 15 cyfrach. Taki wynik dostaje „≈”. */
    function _roundedBig(raw, r) {
        if (!r || r.big || r.exact === false || r._exactKnown || typeof r.value !== 'number' || !isFinite(r.value) || r.text != null) return r;
        var v = Math.abs(r.value), sig = _plainDecimalStr(v).replace('.', '').replace(/^0+|0+$/g, '').length;
        var longLit = (String(raw).replace(/(\d)[ \u00a0\u202f](?=\d{3}(?!\d))/g, '$1').match(/\d+(?:[.,]\d+)?/g) || [])
            .some(function (t) { return (/[.,]/.test(t) ? _digitsOf(t) : t.replace(/^0+/, '')).length > 15; });
        var cut = v >= 1e9 && !Number.isInteger(v) && sig >= 15 && !(r.kind === 'money' && v < 1e13);
        if (longLit || v > Number.MAX_SAFE_INTEGER || cut) r.exact = false;
        return r;
    }
    /** @returns {EvaluateResult|null} */
    function _tooBig() { return { value: null, unit: null, error: 'overflow', text: 'Liczba za duża', kind: 'number' }; }
    /* [EN] Skąd jest liczba w działaniu (known dla tryExactCalc). Dokładna jest wpisana przez człowieka i wynik z ułamkiem. Wynik bez ułamka
       (√3, π), „ans” i liczby policzone po drodze (333333,333333333 tys) to przybliżenia na 15 cyfrach; do 12 cyfr zapis jest pełny.
       lits: [{ text, ratio }] — ratio „1÷30”, null = przybliżenie, '' = dokładnie to, co w zapisie. */
    function _digitsOf(t) { return t.replace(/[.,]/g, '').replace(/^0+|0+$/g, ''); }
    function _numberSource(raw, lits) {
        var typed = null;
        return function (tok) {
            var d = _digitsOf(tok), hit = lits.filter(function (l) { return l.text.replace(',', '.') === tok; })[0];
            if (hit) return hit.ratio === '' ? undefined : hit.ratio;
            if (d.length <= 12) return undefined;
            if (lits.some(function (l) { return _digitsOf(l.text) === d; })) return null; // ten sam wynik razy 10, 100… („tys”)
            if (!typed) typed = (String(raw).replace(/(\d)[ \u00a0\u202f](?=\d{3}(?!\d))/g, '$1').match(/\d+(?:[.,]\d+)?/g) || []).map(_digitsOf);
            return typed.indexOf(d) >= 0 ? undefined : null;
        };
    }
    /** @returns {EvaluateResult|null} */
    function _bigResult(exact, ex6) {
        var N = _numeric();
        return {
            big: true, bigStr: ex6.str, text: N.groupBigIntStr(ex6.str), kind: 'number', exact: ex6.exact && !exact.rough, _exactKnown: !exact.rough,
            exactText: ex6.exact || exact.rough ? null : N.groupBigIntStr(N.exactToDecimal(exact, 15).str),
        };
    }
    /* [EN] Zmienna notatnika i „ans” potrafią wstawić do działania tysiące cyfr, a wzorce walut, jednostek i procentów mają na nich
       koszt kwadratowy (9^8192: 23 s). Czyste działanie z taką liczbą liczy się więc dokładnie PRZED nimi. Liczy się długość LICZBY,
       nie działania: 40 cen w jednej linii to zwykła droga. Gdy obok jest coś jeszcze
       (sqrt, %, zł), a liczba ma ponad 308 cyfr, i tak nie mieści się we floacie — uczciwe „Liczba za duża”. null = zwykła droga. */
    var _OVER_FLOAT_RE = /(?:^|[^\d.,])\d{309}/;
    /** @returns {EvaluateResult|null} */
    function evaluateLong(raw, options) {
        var s = String(raw == null ? '' : raw);
        if (!/\d(?:\s?\d){99}/.test(s)) return null; // także wklejona z odstępami co trzy cyfry
        var N = _numeric(), q = N.tryExactCalc ? N.tryExactCalc(s, _numberSource(s, (options && options.literals) || [])) : null;
        if (!q) return _OVER_FLOAT_RE.test(s) ? _tooBig() : null;
        if (q.error) return q.error === 'div0' ? { value: null, unit: null, error: 'div0', text: 'Nie dzielimy przez 0', kind: 'number' } : _tooBig();
        var ex6 = N.exactToDecimal(q, 6);
        if (ex6.str.replace(/[-.]/g, '').length > 15) return _bigResult(q, ex6);
        return { value: Number(N.exactToDecimal(q, 30).str), unit: null, text: null, kind: 'number', exact: ex6.exact && !q.rough, _exactKnown: !q.rough };
    }
    /** @param {string} raw wyrażenie użytkownika
     *  @param {import("./smart-parser").ParserEvaluateOptions} [options] fxRates, fxReady, constants, lastAnswer, unitDefs, …, debug
     *  @returns {EvaluateResult} plain object — app opakowuje makeVal() */
    function evaluate(raw, options) {
        var longRes = evaluateLong(raw, options);
        if (longRes) return longRes;
        return _roundedBig(raw, _evaluateAny(raw, options));
    }
    function _evaluateAny(raw, options) {
        var opts = options || {};
        var core = _evaluateCore(raw, opts);
        if (opts.__noSynonyms || !_isEmptyResult(core)) return core;
        var alt = _trySynonyms(raw, opts);
        if (alt) return alt;
        var natural = opts.__noNatural ? null : _tryNatural(raw, opts);
        if (natural) return natural;
        var div = opts.notepad ? null : _colonAsDivision(String(raw || '')); // w Notatniku „16:9” zostaje tekstem i nie wchodzi do sumy
        return div ? _evaluateCore(div, opts) : core;
    }
    /* Koniec jednego czynnika od miejsca i: liczba, stała, nawias, |…|, pierwiastek albo funkcja, także mnożone bez znaku
       („2π”, „2 π”, „2(1+2)”), z potęgą, silnią i %. Liczba po spacji to już nie ten czynnik. -1 = brak. */
    function _factorEnd(s, i) {
        i += (/^\s*/.exec(s.slice(i)) || [''])[0].length;
        var from = i, m, k, d;
        for (;;) {
            if ((m = /^\s+(?=[^\s\d.,])/.exec(s.slice(i)))) { k = i; i += m[0].length; } else k = -1;
            if ((m = /^[⁰¹²³⁴⁵⁶⁷⁸⁹]*[√∛∜]\s*/.exec(s.slice(i)))) i += m[0].length; // „√4”: pierwiastek bierze następny czynnik
            m = /^(?:\d[\d.,]*(?:e[+\-−]?\d+)?|[.,]\d+|π|(?:pi|e)(?![a-z(])|\|[^|]+\|)/i.exec(s.slice(i));
            if (m) i += m[0].length;
            else if ((m = /^(?:[a-zA-Z√∛∜]+\d*(?:_\d+)?(?:\^\(?\d+\)?)?)?\(/.exec(s.slice(i)))) {
                for (k = i + m[0].length, d = 1; k < s.length && d; k++) d += s[k] === '(' ? 1 : s[k] === ')' ? -1 : 0;
                if (d) return -1;
                i = k;
            } else {
                if (k >= 0) i = k; // spacja przed działaniem albo słowem zostaje poza czynnikiem
                break;
            }
            i += (/^[!²³%°]*/.exec(s.slice(i)) || [''])[0].length;
            if ((m = /^\s*\^\s*[+\-−]?/.exec(s.slice(i)))) {
                i = _factorEnd(s, i + m[0].length);
                if (i < 0) return -1;
            }
        }
        return i > from ? i : -1;
    }
    /* Szkolne „:” to dzielenie (1/2:4 = 0,125), ale dopiero gdy nic innego nie dało wyniku. Nie ruszamy godzin (14:30),
       proporcji (3:4=x:8) ani kilku „:” obok siebie (1:2:3, 10:2,5:2). Ułamek za „:” dzieli w całości, tak jak jest narysowany:
       1/2:1/4 = 2, także (1)/(4), −1/4, 1,5/3 i 2/3^2. */
    function _colonAsDivision(s) {
        if (!/[\dπ)|a-zÀ-ſ²³!%€$£]\s*:\s*[\d(π√∛∜|a-z.,+\-−]/i.test(s) || /=/.test(s) || /(?:^|[^\d.,\/)*×·÷:^])(?:[01]?\d|2[0-4]):[0-5]\d(?!\d)/.test(s)) return null;
        // licznik „:” osobno dla każdego nawiasu i |…|; dwuargumentowe + − zaczyna nowy składnik (6:2 + 8:4), znak liczby (10:−2:5, 2e-3) nie
        var seen = [0], open = [''], i, top;
        for (i = 0; i < s.length; i++) {
            top = seen.length - 1;
            if (s[i] === '(' || (s[i] === '|' && open[top] !== '|')) { seen.push(0); open.push(s[i]); }
            else if (top && (s[i] === ')' || s[i] === '|')) { seen.pop(); open.pop(); }
            else if (/[+\-−]/.test(s[i])) { if (!/(?:^|[+\-−*×·÷/:^(|]|\d[eE])$/.test(s.slice(0, i).replace(/\s+$/, ''))) seen[top] = 0; }
            else if (s[i] === ':' && ++seen[top] > 1) return null;
        }
        for (i = s.length - 1; i > 0; i--) {
            if (s[i] !== ':') continue;
            var from = i + 1 + (/^\s*[+\-−]?/.exec(s.slice(i + 1)) || [''])[0].length, mixed = /^\s*\d+ \d+ ?\/ ?\d+(?![\d.,])/.exec(s.slice(from));
            var end = mixed ? from + mixed[0].length : _factorEnd(s, from), frac = !!mixed, sl, e;
            while (!mixed && end > 0 && (sl = /^\s*\//.exec(s.slice(end))) && (e = _factorEnd(s, end + sl[0].length)) > 0) { end = e; frac = true; }
            s = s.slice(0, i) + '/' + (frac ? '(' + s.slice(i + 1, end).trim() + ')' + s.slice(end) : s.slice(i + 1));
        }
        return s;
    }

    var API = {
        buildUnitRegistry: buildUnitRegistry,
        resolveCurrencyExpression: resolveCurrencyExpression,
        dropEmptyListSlots: _dropEmptyListSlots,
        evaluateLong: evaluateLong,
        currencyTokenMap: _currencyTokenMap,
        currencyTokenRe: _currencyTokenRe,
        currencyDisplay: _currencyDisplay,
        hasCurrencyInInput: hasCurrencyInInput,
        currencyCodesInInput: currencyCodesInInput,
        currencyCodeOfUnit: currencyCodeOfUnit,
        resolveUnitsExpression: resolveUnitsExpression,
        analyzeUnitMix: analyzeUnitMix,
        time: _TIME,                       // prymityw czasu (parseSeconds, units, base)
        parseDurationMinutes: _parseDuration,
        evalClockExpression: evalClockExpression,
        evalDateExpression: evalDateExpression,
        evalPeriodPercentage: evalPeriodPercentage,
        evalAverage: evalAverage,
        evalAggregate: evalAggregate,
        evalPercentQuery: evalPercentQuery,
        evalPercentOfPercent: evalPercentOfPercent,
        evalPercentDifference: evalPercentDifference,
        evalPercentBaseQuery: evalPercentBaseQuery,
        classifyConstValue: classifyConstValue,
        valueIsFunc: valueIsFunc,
        isFuncConst: isFuncConst,
        funcConstBody: funcConstBody,
        knownConstUnit: knownConstUnit,
        unitKey: _unitKey,
        resolveCalcAnswer: resolveCalcAnswer,
        resolveCalcConstants: resolveCalcConstants,
        resolveFunctionConstants: resolveFunctionConstants,
        evalRouteCost: evalRouteCost,
        evalTaxExpression: evalTaxExpression,
        taxParams: _TAX_PL,
        evaluate: evaluate,
        formatDurationSeconds: formatDurationSeconds,
        evalTimezoneExpression: evalTimezoneExpression,
        isDateUnit: _isDateUnit,           // app.js używa go też w rozpoznawaniu tokenów notatnika
        plainDecimalStr: _plainDecimalStr,
        expandNumericShorthands: expandNumericShorthands,
        expandCurrencyShorthands: expandCurrencyShorthands,
        parseNaturalShortcuts: parseNaturalShortcuts,
        parseNaturalShortcutsWithMarks: parseNaturalShortcutsWithMarks,
        resolveTrigDegrees: resolveTrigDegrees,
        preprocessShorthands: preprocessShorthands,
        preprocessNatural: preprocessNatural,
        setTodayForTests: function(d) { _todayOverride = d ? new Date(d.getTime()) : null; },
        clearTodayForTests: function() { _todayOverride = null; },
        setNowForTests: function(d) { _nowOverride = d ? new Date(d.getTime()) : null; },
        clearNowForTests: function() { _nowOverride = null; }
    };
    if (typeof window !== 'undefined') window.MATM0_PARSER = API;
    if (typeof self !== 'undefined') self.MATM0_PARSER = API;
})();
