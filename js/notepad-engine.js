// @ts-check
/* ============================================================
   [EN] Notepad line-eval engine — razem/suma, @vars, auto-units, labels.
   Extracted from app.js; wire via MATM0_NP_ENGINE.createEngine(deps).
   ============================================================ */
(function () {
    'use strict';

    var LINE_THRESHOLD = 120;

    var _NP_LABEL_RE = /^([^:]*\p{L}[^:]*):\s*(.+)$/u;
    var _NP_GLOBAL_RE = /^@\s*([\p{L}][\p{L}\p{N}_]*)\s*:\s*(.+)$/u;
    var _NP_TOTAL_RE = /^(razem|suma|total)$/i;
    var _NP_SUBTOTAL_RE = /^(subtotal|półsuma|podsuma)$/i;
    var _NP_SECTION_RE = /^-{3,}\s*$/;
    var _NP_SUM_UNIT_LINE_RE = /^(razem|suma|total|subtotal|półsuma|podsuma)\s*(?:\(\s*([\p{L}][\p{L}.]*)\s*\))?$/iu;
    var _NP_SUM_MANUAL_UNIT_RE = /\b(razem|suma|total|subtotal|półsuma|podsuma)\s*\(\s*([\p{L}][\p{L}.]*)\s*\)/giu;
    // Faza 2 smart notatek: sekcje, suma całej notatki, pozycje na minus.
    var _NP_HEADING_MARK_RE = /^[\uE013\uE015\uE017]/;                 // nagłówek H1–H3 z paska formatowania
    var _NP_COMMENT_RE = /(^|\s)\/\/.*$/;                               // „chleb 5 zł // rano”
    var _NP_HASH_HEADING_RE = /^#{1,3}\s+\S/;                           // „# Transport”
    var _NP_LABEL_ONLY_RE = /^[^:\d]*\p{L}[^:\d]*:\s*$/u;               // „Transport:” (etykieta bez wartości)
    var _NP_GRAND_RE = /^(suma\s+wszystkiego|razem\s+wszystko|suma\s+ca[łl]o[śs]ci|[łl][ąa]cznie|og[óo][łl]em)$/i;
    // granica słowa po literach Unicode — „\b” w JS nie widzi „ł” jako litery („łącznie / 4” nie łapało)
    var _NP_GRAND_WORDS_RE = /(^|[^\p{L}\p{N}_])(suma\s+wszystkiego|razem\s+wszystko|suma\s+ca[łl]o[śs]ci|[łl][ąa]cznie|og[óo][łl]em)(?![\p{L}\p{N}_])/giu;
    // Linia zaczynająca się od tych słów ODEJMUJE się od sumy („Zaliczka od Ani 200 zł” → −200 zł w razem).
    var _NP_MINUS_RE = /^(zaliczk|zadat|wp[łl]at|wp[łl]acon|zap[łl]acon|op[łl]acon|rabat|zni[żz]k|upust|opust|zwrot|odlicz|minus|bon\b|kupon|dofinans|refundac|sp[łl]at)/i;
    var _NP_STOP = { 'na': 1, 'do': 1, 'w': 1, 'z': 1, 'i': 1, 'od': 1, 'to': 1, 'in': 1, 'oraz': 1, 'a': 1, 'po': 1, 'za': 1, 'lub': 1, 'albo': 1, 'ile': 1, 'dni': 1 };

    function createEngine(deps) {
        var CALC_UNITS = deps.calcUnits;
        var CALC_UNIT_DISPLAY = deps.calcUnitDisplay;
        var evalCalc = deps.evalCalc;
        var formatCalcResult = deps.formatCalcResult;
        var formatLocaleNumber = deps.formatLocaleNumber;
        var inflectDisplayUnit = deps.inflectDisplayUnit;
        var currencyTokenMap = deps.currencyTokenMap;
        var currencyDisplay = deps.currencyDisplay;
        var knownConstUnit = deps.knownConstUnit;
        var isDateUnit = deps.isDateUnit;
        // [EN] Aktywne lokalne rozszerzenie jednostek na czas jednego wywołania evalLines/listVars
        //      — bez mutowania współdzielonego CALC_UNITS / CALC_UNIT_DISPLAY / _UNIT_NAMES_RE.
        var _activeLocalUnits = null;
        function _activeUnits() { return _activeLocalUnits ? _activeLocalUnits.units : CALC_UNITS; }
        function _activeDisplay() { return _activeLocalUnits ? _activeLocalUnits.display : CALC_UNIT_DISPLAY; }
        function _npFmtReg() { // [EN] MATM0_NP_FMT registry — nie mylić z _npFmt(val) liczbowym
            return (typeof window !== 'undefined' && window.MATM0_NP_FMT) ||
                (typeof self !== 'undefined' && self.MATM0_NP_FMT) || null;
        }
        function _depSettings() { return deps.settings || {}; }
        function _depConstants() { return deps.constants || []; }
        function _depGlobals() { return deps.globals || {}; }
        function _depGlobalUnits() { return deps.globalUnits || {}; }

        function _npParseAlign(line) { // T6-4 — delegacja do MATM0_NP_FMT (jedno źródło prawdy)
            var FMT = _npFmtReg();
            if (FMT && typeof FMT.parseAlign === 'function') return FMT.parseAlign(line);
            return { align: 'left', body: String(line || '') };
        }

        function _npStripFormatMarkers(s) { // T6-5/6 — delegacja do rejestru formatów
            var FMT = _npFmtReg();
            if (FMT && typeof FMT.stripMarkers === 'function') return FMT.stripMarkers(s);
            var t = String(s || '');
            t = t.replace(/\*\*([^*]+)\*\*/g, '$1');
            t = t.replace(/__([^_]+)__/g, '$1');
            t = t.replace(/~~([^~]+)~~/g, '$1');
            t = t.replace(/::([^:\n]+)::/g, '$1');
            // [EN] word-boundary italic — nie zjadaj p_foo_bar / @p_name
            t = t.replace(/(^|[^\p{L}\p{N}_])_([^_\n]{2,})_(?=[^\p{L}\p{N}_]|$)/gu, '$1$2');
            return t;
        }

        function prepareLine(raw) {
            var a = _npParseAlign(String(raw || '').trim());
            // [EN] „// komentarz” (na początku albo po spacji) nie wchodzi do liczenia; „http://” zostaje (audyt #71)
            return { align: a.align, body: a.body, evalText: _npStripFormatMarkers(a.body).replace(_NP_COMMENT_RE, '').trim() };
        }

        function _npNoComments(text) { // [EN] słowa z komentarzy nie zostają jednostkami notatki
            return String(text == null ? '' : text).split('\n').map(function (l) { return l.replace(_NP_COMMENT_RE, ''); }).join('\n');
        }

        function _npReplaceSumWords(str, replacer) { // [EN] fresh regex — global lastIndex nie psuje kolejnych replace
            return String(str || '').replace(/\b(razem|suma|total|subtotal|półsuma|podsuma)(\s*(?:\(\s*[\p{L}][\p{L}.]*\s*\))?)/giu, replacer);
        }

        // [EN] Wielkie liczby (res.big) żyją w notatniku jako zapis dziesiętny, żeby suma i zmienne nie gubiły cyfr.
        function _numMod() { return (typeof window !== 'undefined' && window.MATM0_NUMERIC) || (typeof self !== 'undefined' && self.MATM0_NUMERIC); }
        function _npNum(res) { // number | string (zapis BigInt) | null
            if (res && res.big && res.bigStr != null) return res.bigStr;
            return res && typeof res.value === 'number' && isFinite(res.value) ? res.value : null;
        }
        function _npIsNum(v) { return typeof v === 'string' || (typeof v === 'number' && isFinite(v)); }
        // [EN] wartość z floata ponad 2^53 jest już przybliżona, więc linia, która z niej korzysta, też dostaje „≈”
        function _npLoose(v) { return typeof v === 'number' && Math.abs(v) > Number.MAX_SAFE_INTEGER; }
        function _npNeg(v) { return typeof v === 'string' ? (v.charAt(0) === '-' ? v.slice(1) : '-' + v) : -v; }
        function _npFmt(v) { return typeof v === 'string' ? _numMod().groupBigIntStr(v) : formatLocaleNumber(v, 10); }

        function _npEvalOpts() { // [EN] notepad-only eval flags from settings
            var opts = { notepad: true, keepWorkCurrency: true, preview: true }; // [EN] @var z USD zostaje w USD, nie w domyślnym zł; preview: nie nadpisuj STATE.calc
            if (_depSettings().notepadUnitMix === 'first') opts.firstUnitWins = true;
            if (_activeLocalUnits) {
                opts.unitDefs = _activeLocalUnits.units;
                opts.unitDisplay = _activeLocalUnits.display;
                opts.unitNamesRe = _activeLocalUnits.unitNamesRe;
            }
            return opts;
        }

        function _npEval(expr) { return evalCalc(expr, _npEvalOpts()); }

        function _npParseSumLine(exprPart) { // [EN] pure razem / razem(zł) / półsuma(cm)
            var m = String(exprPart || '').trim().match(_NP_SUM_UNIT_LINE_RE);
            if (!m) return null;
            return { keyword: m[1], manualUnit: m[2] ? m[2].trim() : null };
        }

        function _npNormalizeSumUnit(raw) { // [EN] usd→USD, zł→zł, warzyw→warzyw
            if (!raw) return null;
            var s = String(raw).trim();
            if (!s) return null;
            var si = ((typeof self !== 'undefined' && self.MATM0_DATA) || (typeof window !== 'undefined' && window.MATM0_DATA) || {}).SI_CASE || {};
            var k = si[s] || s.toLowerCase(); // [EN] suma w mW to nie MW
            if (currencyTokenMap()[k]) return currencyDisplay(currencyTokenMap()[k]);
            var units = _activeUnits();
            var disp = _activeDisplay();
            if (units[k]) return disp[k] || s;
            return s;
        }

        function _npInferSumUnit(units) { // [EN] wspólna jednostka pozycji (liczby bez jednostki nie psują jej — _npSumParts je pomija)
            if (!units || !units.length) return null;
            var money = units.filter(_npIsCurrencyUnit);
            if (money.length) units = money; // kwoty rozstrzygają: m², % i g/mol obok zł to dane, nie pozycje rachunku
            var seen = null;
            for (var i = 0; i < units.length; i++) {
                var u = units[i];
                if (!u) continue;
                if (seen === null) seen = u;
                else if (seen !== u) return null;
            }
            return seen;
        }

        // [EN] JEDNO miejsce decyzji „co wchodzi do sumy” (razem, suma wszystkiego, pasek Łącznie, sumy sekcji).
        //      Gdy pozycje mają jedną wspólną jednostkę, gołe liczby („osoby: 6”) to parametry, nie kwoty:
        //      pomijamy je (excluded → ostrzeżenie w dymku), a suma zostaje w zł (audyt #64).
        //      Obok kwot pomijamy też inne jednostki („pokój 4m x 5m” + „farba 200 zł” = 200 zł).
        //      want: jednostka wpisana ręcznie — „razem(m²)” bierze z takiej listy same metry.
        function _npSumParts(vals, units, lineNos, want) {
            var hasMoney = units.some(_npIsCurrencyUnit);
            var pick = hasMoney && want && !_npIsCurrencyUnit(want) && units.indexOf(want) >= 0 ? want : null;
            var one = pick || _npInferSumUnit(units);
            var dropBare = !!one && units.some(function (u) { return !u; });
            var skip = function (/** @type {string|null} */ u) { return pick ? u !== pick : !u ? dropBare : hasMoney && !_npIsCurrencyUnit(u); };
            var sum = 0, used = [], excluded = [];
            for (var i = 0; i < vals.length; i++) {
                if (skip(units[i])) { if (lineNos) excluded.push(lineNos[i]); continue; }
                sum += vals[i]; used.push(vals[i]);
            }
            if (used.some(function (v) { return typeof v === 'string'; })) {
                var q = _numMod().tryExactCalc(used.map(function (v) { return '(' + (typeof v === 'string' ? v : v.toLocaleString('en-US', { useGrouping: false, maximumFractionDigits: 15 })) + ')'; }).join('+'));
                sum = q && !q.error ? _numMod().exactToDecimal(q, 15).str : used.reduce(function (a, v) { return a + Number(v); }, 0);
            }
            var mixedUnits = units.some(function (u) { return u && u !== one && !skip(u); });
            return { sum: sum, items: used, unit: mixedUnits ? null : one, excluded: excluded };
        }

        function _npSumUnitForLine(exprPart, itemUnits) { // [EN] manual (…) beats setting inherit
            var parsed = _npParseSumLine(exprPart);
            if (parsed && parsed.manualUnit) return _npNormalizeSumUnit(parsed.manualUnit);
            if (parsed && _depSettings().notepadSumUnit === 'inherit') return _npInferSumUnit(itemUnits);
            return null;
        }

        function _npIsCurrencyUnit(unit) { // [EN] zł / EUR / $ — zawsze format XX,XX
            if (!unit) return false;
            var s = String(unit).trim();
            if (!s) return false;
            var map = currencyTokenMap();
            if (map[s.toLowerCase()]) return true;
            var upper = s.toUpperCase();
            var codes = {};
            Object.keys(map).forEach(function (tok) { codes[map[tok]] = true; });
            if (codes[upper]) return true;
            for (var code in codes) {
                if (currencyDisplay(code) === s) return true;
            }
            return false;
        }

        function _npFormatMoneyOrNum(value, unit) {
            var F = (typeof self !== 'undefined' && self.MATM0_FMT) ||
                (typeof window !== 'undefined' && window.MATM0_FMT) || {};
            if (_npIsCurrencyUnit(unit)) {
                if (F.formatMoneyNumber) return F.formatMoneyNumber(value);
                return formatLocaleNumber(value, 2, 2);
            }
            return formatLocaleNumber(value, 6);
        }

        function _npFormatWithUnit(value, unit) {
            if (typeof value === 'string' && !unit) { // [EN] sumy w paskach: 2568 cyfr zasłaniało całą notatkę; ponad 30 cyfr krótko, jak w historii (pełna liczba jest w „razem”)
                var sci = _numMod().bigToSci(_npFmt(value), 31);
                return sci ? '≈ ' + sci.text : _npFmt(value);
            }
            value = Number(value);
            var numStr = (Math.abs(value) > Number.MAX_SAFE_INTEGER ? '≈ ' : '') + _npFormatMoneyOrNum(value, unit); // [EN] float: końcowe zera nie są prawdziwe
            if (!unit) return numStr;
            return numStr + '\u202f' + inflectDisplayUnit(value, unit);
        }

        function _npVarUnitLabel(u) { // [EN] known or auto/custom token for @substitution
            if (!u) return null;
            var known = knownConstUnit(u);
            if (known) return known;
            var k = String(u).toLowerCase();
            var disp = _activeDisplay();
            if (disp[k]) return disp[k];
            return String(u).trim() || null;
        }

        function _npTokenKnown(w, extraUnits) {
            var k = String(w).toLowerCase();
            if (_NP_STOP[k]) return true;
            if (_activeUnits()[k] || (extraUnits && extraUnits[k])) return true;
            if (currencyTokenMap()[k]) return true;
            if (_NP_TOTAL_RE.test(w)) return true;
            if (isDateUnit(w)) return true;
            if (_depConstants().some(function (c) { return c.name && c.name.toLowerCase() === k && c.kind !== 'unit'; })) return true;
            return false;
        }

        function _npBuildLocalUnits(text, exclude) {
            var clean = _npNoComments(text);
            var addedUnits = {};
            var addedDisplay = {};
            var count = 0;
            // 1. Auto-jednostki po liczbach („2 jabłka”)
            var re = /(\d[\d.,]*)[^\S\n]*([\p{L}][\p{L}.]*)/gu, m; // [^\S\n]: słowo z następnej linii to nie jednostka
            while ((m = re.exec(clean)) !== null) {
                var w = m[2], k = w.toLowerCase();
                // `x` po liczbie to skrócony znak mnożenia („2x 45 eur”), nie
                // tymczasowa jednostka notatnika. Rejestracja go jako jednostki
                // sklejała liczby do błędnego 245 €.
                if (k === 'x' || CALC_UNITS[k] || addedUnits[k] || _npTokenKnown(w, addedUnits) || (exclude && exclude[k])) continue;
                addedUnits[k] = { cat: 'custom:' + k, factor: 1, base: w, custom: true, dimensionless: true, _auto: true };
                addedDisplay[k] = w;
                count++;
            }
            // 2. Ręczne jednostki przy sumie: razem(warzyw) → temp dimensionless unit
            var sumRe = _NP_SUM_MANUAL_UNIT_RE;
            sumRe.lastIndex = 0;
            while ((m = sumRe.exec(clean)) !== null) {
                var sw = m[2], sk = sw.toLowerCase();
                if (CALC_UNITS[sk] || addedUnits[sk] || _npTokenKnown(sw, addedUnits) || currencyTokenMap()[sk]) continue;
                addedUnits[sk] = { cat: 'custom:' + sk, factor: 1, base: sw, custom: true, dimensionless: true, _auto: true };
                addedDisplay[sk] = sw;
                count++;
            }
            if (!count) return null;
            var units = Object.assign({}, CALC_UNITS, addedUnits);
            var display = Object.assign({}, CALC_UNIT_DISPLAY, addedDisplay);
            var unitNamesRe = Object.keys(units)
                .sort(function (a, b) { return b.length - a.length; })
                .map(function (u) { return u.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); })
                .join('|');
            return { units: units, display: display, unitNamesRe: unitNamesRe };
        }

        function _npStripProse(expr) {
            return expr.replace(/[\p{L}][\p{L}.]*/gu, function (w) { return _npTokenKnown(w) ? w : ' '; }).replace(/\s+/g, ' ').trim();
        }

        function _npVarName(label) {
            var s = String(label == null ? '' : label).trim();
            if (!/^[\p{L}][\p{L}\p{N}_]*$/u.test(s)) return null; // tylko pojedyncze słowo
            var k = s.toLowerCase();
            if (_NP_STOP[k]) return null; // spójniki — nie zmienne
            if (_activeUnits()[k] || currencyTokenMap()[k]) return null;
            if (isDateUnit(s)) return null;
            if (_depConstants().some(function (c) { return c.name && c.name.toLowerCase() === k && c.kind !== 'unit'; })) return null;
            return k; // suma/półsuma/razem jako etykieta — OK (definicja, nie przypadkowe trafienie w tekście)
        }

        function _npSubVars(expr, vars, fmtFn, units) {
            var keys = Object.keys(vars);
            if (!keys.length) return expr;
            keys.sort(function (a, b) { return b.length - a.length; }); // dłuższe najpierw
            var out = expr;
            keys.forEach(function (k) {
                var esc = k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
                var re = new RegExp('@' + esc + '(?![\\p{L}\\p{N}_])', 'giu');
                var u = units && units[k] ? _npVarUnitLabel(units[k]) : null;
                out = out.replace(re, function () {
                    if (fmtFn) return fmtFn(vars[k]) + (u ? ' ' + u : '');
                    return '(' + vars[k] + (u ? ' ' + u : '') + ')';
                });
            });
            return out;
        }

        function _npSumKeywordVarName(exprPart, usedTotal) { // półsuma/razem/suma jako zmienna w panelu
            if (!usedTotal) return null;
            var parsed = _npParseSumLine(exprPart);
            if (parsed) return parsed.keyword.toLowerCase();
            var ep = String(exprPart || '').trim();
            if (!_NP_TOTAL_RE.test(ep) && !_NP_SUBTOTAL_RE.test(ep)) return null;
            if (!/^[\p{L}][\p{L}\p{N}_]*$/u.test(ep)) return null;
            return ep.toLowerCase();
        }

        function _npAssignVar(vars, varUnits, name, value, unit) {
            if (!name || !_npIsNum(value)) return;
            vars[name] = value;
            varUnits[name] = unit || null;
        }

        /* ── SMART LINIA (faza 1 trybu smart notatek) ─────────────────────────────
           Uruchamiane WYŁĄCZNIE, gdy zwykłe liczenie linii dało pustkę — każda linia,
           która liczyła się wcześniej, liczy się dokładnie tak samo (jak warstwa synonimów).
           Kandydaci, w kolejności:
             1. nazwy z wcześniejszych etykiet bez „@” („nocleg * 2”),
             2. zdanie z „po / razy / przez / x / za” → iloczyn ilości
                („4 osoby po 60 zł przez 3 dni” → 4 × 60 zł × 3),
             3. jedna kwota w zdaniu („Zaliczka od Ani 200 zł” → 200 zł).
           Zwykłe słowa bez jednostki („spotkanie o 15”) NIE dają wyniku — cichy zły wynik
           jest gorszy niż brak wyniku. */
        function _npFold(s) {
            return String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/ł/g, 'l');
        }
        function _npIsCurrencyTok(u) { return !!(u && currencyTokenMap()[String(u).toLowerCase()]); }
        function _npIsRealUnit(u) { // wbudowana / zdefiniowana jednostka — NIE auto-licznik z notatnika („4 osoby”)
            if (!u) return false;
            var k = String(u).toLowerCase();
            if (_npIsCurrencyTok(k)) return true;
            return !!(CALC_UNITS[k] && !CALC_UNITS[k]._auto);
        }
        var _NP_QTY_RE = /(\d+(?:[.,]\d+)?)(?:\s*([\p{L}$€£][\p{L}.²³]*))?/gu;
        function _npQuantities(s) {
            var out = [], m, re = new RegExp(_NP_QTY_RE.source, 'gu');
            while ((m = re.exec(s)) !== null) {
                var before = s.slice(0, m.index).trim().split(/\s+/).pop() || '';
                var unit = m[2] ? m[2].replace(/\.$/, '') : '';
                out.push({ num: m[1], unit: unit, prevWord: _npFold(before) });
            }
            return out;
        }
        function _npBareVarSubst(s, vars, varUnits) {
            var used = [];
            var foldMap = {};
            Object.keys(vars).forEach(function (k) { foldMap[_npFold(k)] = k; });
            if (!Object.keys(foldMap).length) return null;
            var out = String(s).replace(/(^|[^@\p{L}\p{N}_])([\p{L}][\p{L}\p{N}_]*)/gu, function (m0, pre, word) {
                var key = foldMap[_npFold(word)];
                if (!key || _npTokenKnown(word)) return m0;
                if (used.indexOf(key) < 0) used.push(key);
                var u = varUnits && varUnits[key] ? _npVarUnitLabel(varUnits[key]) : null;
                return pre + '(' + vars[key] + (u ? ' ' + u : '') + ')';
            });
            return used.length ? { expr: out, vars: used } : null;
        }
        function _npPhraseCandidate(s) {
            var t = String(s);
            if (/[+*\/×÷=^]|\d\s*-\s*\d|\d:\d/.test(t)) return null;      // to już działanie albo godzina — nie zgadujemy
            var f = _npFold(t);
            var qs = _npQuantities(t);
            if (!qs.length) return null;
            if (/(^|\s)(po|razy|przez|x|×|za)(\s|$)/.test(f) && qs.length >= 2) {
                var parts = qs.map(function (q) {
                    var keep = _npIsCurrencyTok(q.unit) ||
                        ((q.prevWord === 'po' || q.prevWord === 'za') && _npIsRealUnit(q.unit));
                    return q.num.replace(',', '.') + (keep && q.unit ? ' ' + q.unit : '');
                });
                return { expr: parts.join(' * '), kind: 'iloczyn' };
            }
            if (qs.length === 1 && _npIsRealUnit(qs[0].unit)) {
                var u0 = qs[0].unit;
                if ((u0 === 'w' || u0 === 'a') && new RegExp('\\b' + u0 + '\\s+\\p{L}', 'u').test(t)) return null;
                return { expr: qs[0].num.replace(',', '.') + ' ' + u0, kind: 'kwota' };
            }
            return null;
        }
        // „Termy 2 * 95 zł”, „Taxi 35 zł + 20 zł”, „Zakupy w markecie 145 zł + 32 zł” — etykieta bez dwukropka przed działaniem.
        // Tylko gdy po słowach stoi prawdziwe działanie (operator między liczbami), żeby
        // „spotkanie o 15 z Anią” dalej nic nie dawało.
        var _NP_LEAD_LABEL_RE = /^([\p{L}][\p{L}.,\-]*(?:\s+[\p{L}][\p{L}.,\-]*)*)\s+([\d(−-].*)$/u;
        function _npHasRealConversionSuffix(s) {
            var m = /\d(?:\s*[\p{L}$€£°%][\p{L}.²³\/°%]*)?\s+(?:na|w|do|to|in)\s+([\p{L}$€£°%][\p{L}.²³\/°%]*)\s*$/iu.exec(String(s || '').trim());
            if (!m) return false;
            var u = m[1].replace(/[.,]+$/, '');
            return !!(u && (_npIsRealUnit(u) || _npIsRealUnit(u.split('/')[0])));
        }
        function _npLabelMathCandidate(s) {
            var m = String(s).trim().match(_NP_LEAD_LABEL_RE);
            if (!m) return null;
            var rest = m[2].trim();
            var hasArith = /\d\s*[\p{L}.²³/]*\s*[+\-−*\/×÷x]\s*[\d(]/u.test(rest);
            if (!hasArith && !_npHasRealConversionSuffix(rest)) return null;
            // słowo-waluta tuż przed liczbą („eur 100 + 20”) albo jedno słowo będące jednostką zmienia sens —
            // wtedy nie zdejmujemy. Polskie przyimki w środku zdania („w” = W, „a” = A) nie blokują etykiety.
            var words = m[1].split(/\s+/);
            var lastWord = words[words.length - 1].replace(/[.,]+$/, '');
            if (_npIsCurrencyTok(lastWord) || (words.length === 1 && _npIsRealUnit(lastWord))) return null;
            return { expr: rest, kind: 'etykieta', label: m[1] };
        }
        function _npSmartEval(evalStr, vars, varUnits, bareOnly) {
            var tries = [];
            var bare = _npBareVarSubst(evalStr, vars, varUnits);
            if (bare) tries.push({ expr: bare.expr, kind: 'zmienne', vars: bare.vars });
            // [EN] linia z „razem” dostaje tylko podstawienie zmiennych („razem / osoby”) — bez zgadywania zdań (audyt #64)
            // Pełna etykieta przed działaniem/konwersją („Termy 2 * 95 zł”, „Pamiątki 40 eur na zł”) ma pierwszeństwo
            // przed gołą kwotą z _npPhraseCandidate, żeby „40 eur na zł” nie traciło ogona „na zł”.
            var lab = bareOnly ? null : _npLabelMathCandidate(evalStr);
            if (lab) {
                var labBare = _npBareVarSubst(lab.expr, vars, varUnits);
                tries.push({ expr: labBare ? labBare.expr : lab.expr, kind: lab.kind, vars: labBare ? labBare.vars : [], label: lab.label });
            }
            // Zdanie liczymy z ORYGINAŁU, nie z podstawionych zmiennych: „paliwo po 6,50 zł za litr”
            // przy zmiennej paliwo=100 dałoby 100 × 6,50 zł — nazwa w zdaniu to słowo, nie liczba.
            var ph = bareOnly ? null : _npPhraseCandidate(evalStr);
            if (ph) tries.push({ expr: ph.expr, kind: ph.kind, vars: [] });
            for (var i = 0; i < tries.length; i++) {
                var r = null;
                try { r = _npEval(tries[i].expr); } catch (e) { r = null; }
                if (r && (r.value !== null || r.text != null || r.big)) return { res: r, smart: tries[i] };
            }
            return null;
        }
        function _npPrettySmart(expr) {
            return String(expr).replace(/\s*\*\s*/g, ' × ').replace(/\((-?[\d.]+)(\s+[^)]+)?\)/g, function (m, n, u) {
                return _npFmt(/^-?\d{16,}$/.test(n) ? n : parseFloat(n)) + (u || '');
            }).replace(/(\d)\.(\d)/g, '$1,$2'); // zapis polski: 12,50 zł
        }

        function evalLines(text) {
            var lines = String(text == null ? '' : text).split('\n');
            var out = [];
            var items = [];     // wartości SUROWYCH pozycji (linie, które same nie użyły „razem”) — sumę liczy _npSumParts
            var itemUnits = []; // jednostki pozycji — do dziedziczenia przy razem/suma
            var itemLines = []; // numery linii pozycji — _npSumParts zgłasza pominięte gołe liczby
            var skipped = [];   // numery linii z liczbami, które NIE dały wyniku (od ostatniej sekcji) — „razem” je pomija
            var grandItems = [], grandUnits = [], grandLines = [], grandSkipped = []; // cała notatka („suma wszystkiego”)
            var sectionName = '';
            var autoMode = _depSettings().notepadAutoUnit || 'safe';
            var globals = _depGlobals();
            var vars = Object.assign({}, globals); // globalne (@nazwa) widoczne w KAŻDEJ notatce
            var varUnits = Object.assign({}, _depGlobalUnits()); // jednostka skojarzona ze zmienną (też globalną @nazwa)
            var varNames = {};   // zbiór nazw zmiennych — wykluczamy je z auto-jednostek
            Object.keys(globals).forEach(function (k) { varNames[k] = 1; });
            lines.forEach(function (l) {
                var t = prepareLine(l).evalText;
                var gmm = t.match(_NP_GLOBAL_RE);
                if (gmm) { varNames[gmm[1].toLowerCase()] = 1; return; }
                var mm = t.match(_NP_LABEL_RE);
                if (mm) { var vn = _npVarName(mm[1].trim()); if (vn) varNames[vn] = 1; }
            });
            var prevLocalUnits = _activeLocalUnits;
            _activeLocalUnits = _npBuildLocalUnits(text, varNames);
            try {
                for (var i = 0; i < lines.length; i++) {
                    var info = { raw: lines[i], labelPart: '', exprPart: '', text: '', value: null, resolved: '', isItem: false, isTotal: false, isSubtotal: false, isSection: false, align: 'left' };
                    var prep = prepareLine(lines[i]);
                    info.align = prep.align;
                    var line = prep.evalText;
                    if (!line) { out.push(info); continue; }
                    var rawTrim = String(lines[i]).trim();
                    // nagłówek z paska (H1–H3) zostaje działaniem, jeśli ma cyfry („2+2” jako H2 nadal się liczy)
                    var isHeading = !_NP_SECTION_RE.test(line) && (
                        (_NP_HEADING_MARK_RE.test(_npParseAlign(rawTrim).body) && !/\d/.test(line)) || _NP_HASH_HEADING_RE.test(line) ||
                        (_NP_LABEL_ONLY_RE.test(line) && !_NP_GLOBAL_RE.test(line)));
                    if (isHeading) {
                        // Nagłówek otwiera sekcję: „razem” niżej liczy tylko tę sekcję (jak „---”, ale z nazwą).
                        info.isSection = true;
                        info.isHeading = true;
                        sectionName = line.replace(/^#{1,3}\s+/, '').replace(/:\s*$/, '').trim();
                        info.sectionName = sectionName;
                        info.exprPart = line;
                        items = [];
                        itemUnits = [];
                        itemLines = [];
                        skipped = [];
                        out.push(info);
                        continue;
                    }
                    if (_NP_SECTION_RE.test(line)) {
                        info.isSection = true;
                        info.exprPart = line;
                        items = [];
                        itemUnits = [];
                        itemLines = [];
                        skipped = [];
                        out.push(info);
                        continue;
                    }
                    var exprPart = line, labelPart = '';
                    var gm = line.match(_NP_GLOBAL_RE);    // „@nazwa: …" → zmienna dzielona między notatkami
                    var gName = null;
                    if (gm) {
                        gName = gm[1].toLowerCase();
                        if (_npTokenKnown(gName)) gName = null; // nie nadpisuj jednostek/walut/słów kluczowych
                        exprPart = gm[2].trim();
                        labelPart = line.slice(0, line.length - exprPart.length);
                    }
                    var lm = gm ? null : line.match(_NP_LABEL_RE);
                    if (lm) { exprPart = lm[2].trim(); labelPart = line.slice(0, line.length - exprPart.length); }
                    info.exprPart = exprPart; info.labelPart = labelPart;
                    var usedTotal = false;
                    var sumLine = _npParseSumLine(exprPart);
                    var sumUnitHint = sumLine ? _npSumUnitForLine(exprPart, itemUnits) : null;
                    if (sumLine || _NP_GRAND_RE.test(exprPart.trim())) info.isSumLine = true; // samo „razem”/„suma wszystkiego” — UI: kreska nad wierszem
                    var evalStr = _npSubVars(exprPart, vars, null, varUnits); // @nazwa PRZED słowami sumy (inaczej @suma → kolizja z „suma")
                    // „razem” w działaniu niesie jednostkę pozycji („razem / 4” → 180 zł, nie 180),
                    // gdy wszystkie mają tę samą (ustawienie „Dziedzicz”, domyślne od v1.04.24).
                    var sumParts = _npSumParts(items, itemUnits, itemLines, sumLine && sumLine.manualUnit ? sumUnitHint : null);
                    var sumInUnit = _depSettings().notepadSumUnit === 'inherit' ? sumParts.unit : null;
                    var isGrandLine = _NP_GRAND_RE.test(exprPart.trim());
                    if (isGrandLine || _NP_GRAND_WORDS_RE.test(evalStr)) {
                        _NP_GRAND_WORDS_RE.lastIndex = 0;
                        var grandParts = _npSumParts(grandItems, grandUnits, grandLines);
                        var grandUnit = _depSettings().notepadSumUnit === 'inherit' ? grandParts.unit : null;
                        evalStr = evalStr.replace(_NP_GRAND_WORDS_RE, function (m0, pre) {
                            usedTotal = true;
                            info.isTotal = true;
                            info.isGrand = true;
                            return pre + '(' + grandParts.sum + (grandUnit && !isGrandLine ? ' ' + grandUnit : '') + ')';
                        });
                        if (grandSkipped.length) info.sumSkipped = grandSkipped.slice();
                        if (grandParts.excluded.length) info.sumExcluded = grandParts.excluded;
                        if (isGrandLine) { sumUnitHint = grandUnit; sumLine = sumLine || { keyword: 'łącznie', manualUnit: null }; }
                    }
                    _NP_GRAND_WORDS_RE.lastIndex = 0;
                    evalStr = _npReplaceSumWords(evalStr, function (m, kw, suffix) {
                        usedTotal = true;
                        if (_NP_SUBTOTAL_RE.test(kw)) info.isSubtotal = true;
                        else if (_NP_TOTAL_RE.test(kw)) info.isTotal = true;
                        var explicit = suffix && /\(/.test(suffix);
                        return '(' + sumParts.sum + (sumInUnit && !explicit && !sumLine ? ' ' + sumInUnit : '') + ')' + (explicit ? '' : (suffix || ''));
                    });
                    if (usedTotal && skipped.length) { info.sumSkipped = skipped.slice(); }
                    if (usedTotal && sumParts.excluded.length && !info.sumExcluded) info.sumExcluded = sumParts.excluded;
                    if (autoMode === 'full') evalStr = _npStripProse(evalStr); // zdejmij zbłąkane słowa
                    var res = null;
                    try { res = _npEval(evalStr); } catch (e) { res = null; }
                    if (res && res.pendingFx) info.pendingFx = true; // czeka na kursy — app.js je pobierze i przeliczy
                    var smartHit = null;
                    if (!(res && (res.value !== null || res.text != null || res.big)) && !info.pendingFx) {
                        smartHit = _npSmartEval(evalStr, vars, varUnits, usedTotal);
                        if (smartHit) {
                            res = smartHit.res;
                            info.smart = smartHit.smart.kind;
                            if (smartHit.smart.vars && smartHit.smart.vars.length) info.bareVars = smartHit.smart.vars.slice();
                            if (smartHit.smart.label) info.smartLabel = smartHit.smart.label;
                            if (res.pendingFx) { info.pendingFx = true; res = null; smartHit = null; }
                        }
                    }
                    if (res && (res.value !== null || res.text != null || res.big)) {
                        var usedExpr = smartHit ? smartHit.smart.expr : evalStr;
                        var loose = (usedTotal && items.concat(grandItems).some(_npLoose)) ||
                            Object.keys(vars).some(function (k) { return _npLoose(vars[k]) && usedExpr.indexOf(String(vars[k])) >= 0; });
                        var outUnit = sumLine ? (sumUnitHint || res.unit || null) : (res.unit || null);
                        if (!sumLine && res.kind === 'duration' && res.text) {
                            info.text = res.text;
                        } else {
                            info.text = outUnit && typeof res.value === 'number' && isFinite(res.value)
                                ? _npFormatWithUnit(res.value, outUnit) : formatCalcResult(res);
                            if ((loose || res.exact === false) && (res.big || Math.abs(res.value) >= 1e15) && info.text.charAt(0) !== '≈') info.text = '≈ ' + info.text;
                        }
                        if (info.isGrand && isGrandLine) {
                            info.resolved = grandParts.items.length ? 'Cała notatka: ' + grandParts.items.map(_npFmt).join(' + ').replace(/\+ -/g, '− ') : exprPart;
                        } else if (sumLine || _NP_TOTAL_RE.test(exprPart) || _NP_SUBTOTAL_RE.test(exprPart)) {
                            info.resolved = sumParts.items.length ? sumParts.items.map(_npFmt).join(' + ').replace(/\+ -/g, '− ') : exprPart;
                        } else {
                            var disp = _npSubVars(exprPart, vars, _npFmt, varUnits);
                            disp = _npReplaceSumWords(disp, function (m, kw, suffix) {
                                return _NP_SUBTOTAL_RE.test(kw) || _NP_TOTAL_RE.test(kw) ? _npFmt(sumParts.sum) + (suffix || '') : m;
                            });
                            info.resolved = smartHit ? ('Zrozumiałem jako: ' + _npPrettySmart(smartHit.smart.expr)) : disp;
                        }
                        var num = _npNum(res);
                        if (loose && typeof num === 'string') num = Number(num);
                        if (num !== null) {
                            if (typeof num === 'number') info.value = num;
                            if (usedTotal || gName) { /* isTotal/isSubtotal ustawione w replace słów sumy */ }
                            else {
                                // „Zaliczka / rabat / zwrot … 200 zł” — kwota odejmuje się od sumy (wartość linii zostaje dodatnia,
                                // UI pokazuje „− 200 zł”). Jawny znak („-200 zł”, „+200 zł”) wygrywa.
                                var signWord = (labelPart || exprPart).trim();
                                var contrib = num;
                                if (_NP_MINUS_RE.test(signWord) && Number(num) > 0 && !/^[+\-−]/.test(exprPart.trim())) {
                                    contrib = _npNeg(num);
                                    info.negated = true;
                                }
                                items.push(contrib); itemUnits.push(res.unit || null); itemLines.push(i + 1); info.isItem = true;
                                info.contrib = contrib; info.unit = res.unit || null; // pasek „Łącznie” (summarize)
                                grandItems.push(contrib); grandUnits.push(res.unit || null); grandLines.push(i + 1);
                            }
                            var assignUnit = sumLine ? outUnit : (res.unit || null);
                            if (gName) _npAssignVar(vars, varUnits, gName, num, assignUnit);
                            else {
                                var vn2 = lm ? _npVarName(lm[1].trim())
                                    : (smartHit && smartHit.smart.label ? _npVarName(smartHit.smart.label) : null);
                                if (vn2) _npAssignVar(vars, varUnits, vn2, num, assignUnit);
                                var sk = _npSumKeywordVarName(exprPart, usedTotal);
                                if (sk && sk !== vn2) _npAssignVar(vars, varUnits, sk, num, assignUnit);
                            }
                        } else if (usedTotal && !info.isSubtotal) { info.isTotal = true;
                        } else if (res.error && !gName) { // „Liczba za duża”, dzielenie przez 0: suma bez tej linii ma o tym powiedzieć
                            info.failed = true;
                            skipped.push(i + 1);
                            grandSkipped.push(i + 1);
                        }
                    } else if (!usedTotal && !gName && /\d/.test(exprPart)) {
                        info.noResult = true;
                        // [EN] „osoby = 6” — zmienną zapisuje się z dwukropkiem; dymek „?” podaje gotowy zapis (audyt #73)
                        var eqm = exprPart.match(/^([\p{L}][\p{L}\p{N}_]*)\s*=\s*([^=]+)$/u);
                        if (eqm && _npVarName(eqm[1])) info.noResultHint = eqm[1] + ': ' + eqm[2].trim();
                        skipped.push(i + 1); // linia z liczbą bez wyniku — „razem” ją pominie (ostrzeżenie w UI)
                        grandSkipped.push(i + 1);
                    }
                    if (sectionName) info.sectionName = sectionName;
                    out.push(info);
                }
            } finally { _activeLocalUnits = prevLocalUnits; }
            return out;
        }

        function listVars(text) { // [EN] vars in scope after full pass — panel T3-12
            var lines = String(text == null ? '' : text).split('\n');
            var globalsCopy = Object.assign({}, _depGlobals());
            var globalUnitsCopy = Object.assign({}, _depGlobalUnits());
            var locals = {};
            var localUnits = {};
            var varNames = {};
            Object.keys(globalsCopy).forEach(function (k) { varNames[k] = 1; });
            lines.forEach(function (l) {
                var t = prepareLine(l).evalText;
                var gmm = t.match(_NP_GLOBAL_RE);
                if (gmm) { varNames[gmm[1].toLowerCase()] = 1; return; }
                var mm = t.match(_NP_LABEL_RE);
                if (mm) { var vn = _npVarName(mm[1].trim()); if (vn) varNames[vn] = 1; }
            });
            var autoMode = _depSettings().notepadAutoUnit || 'safe';
            var prevLocalUnits = _activeLocalUnits;
            _activeLocalUnits = _npBuildLocalUnits(text, varNames);
            try {
                var vars = Object.assign({}, globalsCopy);
                var varUnits = Object.assign({}, globalUnitsCopy);
                var itemVals = [], itemUnits = [];
                for (var i = 0; i < lines.length; i++) {
                    var prepL = prepareLine(lines[i]);
                    var line = prepL.evalText;
                    if (!line) continue;
                    if (_NP_SECTION_RE.test(line)) { itemVals = []; itemUnits = []; continue; }
                    if ((_NP_HEADING_MARK_RE.test(_npParseAlign(String(lines[i]).trim()).body) && !/\d/.test(line)) || _NP_HASH_HEADING_RE.test(line) ||
                        (_NP_LABEL_ONLY_RE.test(line) && !_NP_GLOBAL_RE.test(line))) { itemVals = []; itemUnits = []; continue; }
                    var exprPart = line, gName = null;
                    var gm = line.match(_NP_GLOBAL_RE);
                    if (gm) {
                        gName = gm[1].toLowerCase();
                        if (_npTokenKnown(gName)) gName = null;
                        exprPart = gm[2].trim();
                    }
                    var lm = gm ? null : line.match(_NP_LABEL_RE);
                    if (lm) exprPart = lm[2].trim();
                    var usedTotal = false;
                    var sumLine = _npParseSumLine(exprPart);
                    var sumUnitHint = sumLine ? _npSumUnitForLine(exprPart, itemUnits) : null;
                    var evalStr = _npSubVars(exprPart, vars, null, varUnits);
                    var listParts = _npSumParts(itemVals, itemUnits, undefined, sumLine && sumLine.manualUnit ? sumUnitHint : null);
                    var listUnit = _depSettings().notepadSumUnit === 'inherit' ? listParts.unit : null;
                    evalStr = _npReplaceSumWords(evalStr, function (m, kw, suffix) { // jednostka i dopisek jak w evalLines: „razem / 2” to 100 zł
                        usedTotal = true;
                        var explicit = suffix && /\(/.test(suffix);
                        return '(' + listParts.sum + (listUnit && !explicit && !sumLine ? ' ' + listUnit : '') + ')' + (explicit ? '' : (suffix || ''));
                    });
                    if (autoMode === 'full') evalStr = _npStripProse(evalStr);
                    try {
                        var res = null;
                        try { res = _npEval(evalStr); } catch (e0) { res = null; }
                        var smartL = null;
                        if (_npNum(res) === null) {
                            smartL = _npSmartEval(evalStr, vars, varUnits, usedTotal); // jak evalLines — panel Zmienne widzi to samo co wyniki
                            res = smartL ? smartL.res : null;
                        }
                        var numL = _npNum(res);
                        if (numL !== null) {
                            var assignUnit = sumLine ? (sumUnitHint || res.unit || null) : (res.unit || null);
                            if (!usedTotal && !gName) {
                                var lmS = line.match(_NP_LABEL_RE);
                                var neg = _NP_MINUS_RE.test(((lmS ? lmS[1] : exprPart) || '').trim()) && Number(numL) > 0 && !/^[+\-−]/.test(exprPart.trim());
                                itemVals.push(neg ? _npNeg(numL) : numL); itemUnits.push(res.unit || null);
                            }
                            if (gName) {
                                globalsCopy[gName] = numL; globalUnitsCopy[gName] = assignUnit; vars[gName] = numL; varUnits[gName] = assignUnit;
                            } else {
                                var vn2 = lm ? _npVarName(lm[1].trim())
                                    : (smartL && smartL.smart.label ? _npVarName(smartL.smart.label) : null);
                                if (vn2) { locals[vn2] = numL; localUnits[vn2] = assignUnit; vars[vn2] = numL; varUnits[vn2] = assignUnit; }
                                var sk = _npSumKeywordVarName(exprPart, usedTotal);
                                if (sk && sk !== vn2) { locals[sk] = numL; localUnits[sk] = assignUnit; vars[sk] = numL; varUnits[sk] = assignUnit; }
                            }
                        }
                    } catch (e) {}
                }
            } finally { _activeLocalUnits = prevLocalUnits; }
            return { globals: globalsCopy, locals: locals, localUnits: localUnits, globalUnits: globalUnitsCopy };
        }

        function rebuildGlobalData(notes) { // [EN] @nazwa + jednostka z wszystkich notatek — seed dla evalLines/listVars
            var g = {};
            var gu = {};
            (notes || []).forEach(function (note) {
                String(note.text || '').split('\n').forEach(function (l) {
                    var m = String(l).match(_NP_GLOBAL_RE);
                    if (!m) return;
                    var name = m[1].toLowerCase();
                    if (_npTokenKnown(name)) return;
                    var sub = _npSubVars(m[2].trim(), g, null, gu);
                    try {
                        var r = _npEval(sub);
                        if (_npNum(r) !== null) {
                            g[name] = _npNum(r);
                            if (r.unit) gu[name] = r.unit; else delete gu[name];
                        }
                    } catch (e) {}
                });
            });
            return { globals: g, globalUnits: gu };
        }

        function rebuildGlobals(notes) { // [EN] zgodność wsteczna — sama mapa wartości
            return rebuildGlobalData(notes).globals;
        }

        // Pasek „Łącznie” pod notatką: suma WSZYSTKICH pozycji (jak „suma wszystkiego”), z jednostką
        // tylko gdy każda pozycja ma tę samą — miks (zł + kg, zł + liczba) nie daje sensownej sumy → null.
        function summarize(infos) {
            var vals = [], units = [], nos = [], skipped = [], sections = [], cur = null;
            (infos || []).forEach(function (inf, i) {
                if (!inf) return;
                if (inf.isHeading && inf.sectionName) { cur = { name: inf.sectionName, vals: [], units: [] }; sections.push(cur); return; }
                if (inf.noResult || inf.failed) skipped.push(i + 1);
                if (!inf.isItem || !_npIsNum(inf.contrib)) return;
                var u = _npNormalizeSumUnit(inf.unit);
                vals.push(inf.contrib); units.push(u); nos.push(i + 1);
                if (cur) { cur.vals.push(inf.contrib); cur.units.push(u); }
            });
            var all = _npSumParts(vals, units, nos);
            if (all.items.length < 2 || (all.unit === null && units.some(Boolean))) return null; // miks jednostek (zł + kg) — bez sumy
            return {
                count: all.items.length,
                value: all.sum,
                unit: all.unit,
                text: _npFormatWithUnit(all.sum, all.unit),
                skipped: skipped,
                excluded: all.excluded,
                sections: sections.map(function (sct) { return { name: sct.name, parts: _npSumParts(sct.vals, sct.units) }; })
                    .filter(function (sct) { return sct.parts.items.length > 0 && sct.parts.unit === all.unit; }) // sekcja m², miksu kg i m albo gołych liczb nie dostaje „zł”
                    .map(function (sct) {
                        return { name: sct.name, value: sct.parts.sum, text: _npFormatWithUnit(sct.parts.sum, all.unit) };
                    })
            };
        }

        // B3 (v1.04.51): sumy sekcji do nagłówków — klucz = indeks linii nagłówka. Sekcja trwa do
        // następnego nagłówka, „---” albo „suma wszystkiego”; `last` = ostatnia niepusta linia (zasięg szyny).
        function sectionTotals(infos) {
            var out = {}, cur = null;
            (infos || []).forEach(function (inf, i) {
                if (!inf) return;
                if (inf.isHeading) {
                    cur = { head: i, name: inf.sectionName || '', value: 0, vals: [], units: [], nos: [], count: 0, skipped: [], excluded: [], last: i };
                    out[i] = cur;
                    return;
                }
                if (inf.isSection || inf.isGrand) { cur = null; return; }
                if (!cur) return;
                if (String(inf.raw || '').trim()) cur.last = i;
                if (inf.noResult || inf.failed) cur.skipped.push(i + 1);
                if (inf.isItem && _npIsNum(inf.contrib)) {
                    cur.vals.push(inf.contrib); cur.units.push(_npNormalizeSumUnit(inf.unit)); cur.nos.push(i + 1);
                }
            });
            Object.keys(out).forEach(function (k) {
                var sct = out[k];
                var parts = _npSumParts(sct.vals, sct.units, sct.nos);
                var mixed = parts.unit === null && sct.units.some(Boolean);
                sct.value = parts.sum; sct.count = parts.items.length; sct.excluded = parts.excluded;
                sct.text = sct.count && !mixed ? _npFormatWithUnit(parts.sum, parts.unit) : '';
                delete sct.vals; delete sct.units; delete sct.nos;
            });
            return out;
        }

        return { evalLines: evalLines, listVars: listVars, prepareLine: prepareLine, rebuildGlobals: rebuildGlobals, rebuildGlobalData: rebuildGlobalData, summarize: summarize, sectionTotals: sectionTotals };
    }

    var API = { createEngine: createEngine, LINE_THRESHOLD: LINE_THRESHOLD };
    if (typeof window !== 'undefined') window.MATM0_NP_ENGINE = API;
    if (typeof self !== 'undefined') self.MATM0_NP_ENGINE = API;
})();
