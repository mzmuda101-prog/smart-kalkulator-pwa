/* ============================================================
   [EN] Matm0 Calc — ALGEBRA WYMIAROWA (typed quantities).

   PO CO TO JEST
   Główny pipeline (`js/smart-parser.js` → `resolveUnitsExpression`) przepisuje
   STRING: wycina jednostkę, wkleja gołą liczbę, liczy `eval`, a jednostkę dokleja
   na końcu. Przy dodawaniu to działa, ale przy mnożeniu/dzieleniu wymiar wyparowuje:

       5 km * 5 km   → „25 km”   (powinno: 25 km²)
       10 m / 2 s    → ∅         (powinno: 5 m/s)
       60 km/h * 2 h → ∅         (powinno: 120 km)

   Ten moduł liczy TE SAME wyrażenia na wartości z WEKTOREM WYMIARU
   ({ L: 1, T: -1 } = długość/czas) i dobiera jednostkę wyniku z wymiaru.

   ZASADA WŁĄCZANIA (patrz `evaluate()` w smart-parser.js)
   Nie zastępuje starej ścieżki — wchodzi TYLKO gdy stara nie umie albo się myli:
   gdy stara nie zwróciła jednostki, albo gdy jej kategoria ma INNY wymiar niż
   policzony tutaj. Dzięki temu wszystkie dotąd poprawne wyniki idą starą,
   ogranaą ścieżką (baseline 86/86 bez zmian).

   ŚWIADOME BAIL-OUTY (zwracamy null → stara ścieżka):
   - sąsiadujące wielkości bez operatora („1 dzień 3 h”) = suma, nie iloczyn,
   - waluty, temperatura (skala z offsetem), jednostki custom użytkownika,
   - nazwy funkcji / stałych (sin, pi, e, x), apostrof i cal w cudzysłowie.

   Baza kanoniczna: L = mm, M = g, T = s, D = B (bajt), A = deg.
   ============================================================ */
(function () {
    'use strict';

    /* ---------- kategoria z UNIT_CATEGORIES → wymiar + przelicznik na bazę kanoniczną ----------
       cf = ile jednostek kanonicznych mieści się w jednostce bazowej kategorii.
       Przykład: area.base = 'm2', a baza kanoniczna to mm → 1 m² = 1e6 mm² → cf = 1e6. */
    var CAT_DIM = {
        length: { dim: { L: 1 }, cf: 1 },              // base mm
        mass: { dim: { M: 1 }, cf: 1 },                // base g
        time: { dim: { T: 1 }, cf: 1 },                // base s
        data: { dim: { D: 1 }, cf: 1 },                // base B
        angle: { dim: { A: 1 }, cf: 1 },               // base deg
        area: { dim: { L: 2 }, cf: 1e6 },              // base m2  = 1e6 mm²
        volume: { dim: { L: 3 }, cf: 1000 },           // base ml  = 1000 mm³
        speed: { dim: { L: 1, T: -1 }, cf: 1000 },     // base m/s = 1000 mm/s
        power: { dim: { M: 1, L: 2, T: -3 }, cf: 1e9 },          // base W = 1 kg·m²/s³ = 1e9 g·mm²/s³
        energy: { dim: { M: 1, L: 2, T: -2 }, cf: 1e9 },         // base J = 1 kg·m²/s² = 1e9 g·mm²/s²
        pressure: { dim: { M: 1, L: -1, T: -2 }, cf: 1 },        // base Pa = 1 kg/(m·s²) = 1 g/(mm·s²)
        force: { dim: { M: 1, L: 1, T: -2 }, cf: 1e6 },          // base N = 1 kg·m/s² = 1e6 g·mm/s²
        current: { dim: { I: 1 }, cf: 1 },                       // base A
        voltage: { dim: { M: 1, L: 2, T: -3, I: -1 }, cf: 1e9 }, // base V = W/A
        resistance: { dim: { M: 1, L: 2, T: -3, I: -2 }, cf: 1e9 }, // base Ω = V/A
    };

    /* Wymiar → kategoria, z której dobieramy ładną jednostkę wyniku. */
    var DIM_CAT = {};
    Object.keys(CAT_DIM).forEach(function (cat) { DIM_CAT[dimKey(CAT_DIM[cat].dim)] = cat; });

    /* Jednostka wyświetlania per wymiar bazowy, gdy wymiar nie ma swojej kategorii
       (np. gęstość kg/m³). Symbol składamy z tych kawałków. */
    var SI_DISPLAY = {
        L: { sym: 'm', cf: 1000 },   // 1 m = 1000 mm
        M: { sym: 'kg', cf: 1000 },  // 1 kg = 1000 g
        T: { sym: 's', cf: 1 },
        D: { sym: 'B', cf: 1 },
        A: { sym: '°', cf: 1 },
        I: { sym: 'A', cf: 1 },
    };

    var SUP = { '1': '¹', '2': '²', '3': '³', '4': '⁴', '5': '⁵', '6': '⁶', '7': '⁷', '8': '⁸', '9': '⁹' };

    /* Ładny zapis potęg w nazwach jednostek. Tylko w TYM module — stara ścieżka
       zostaje przy 'm2'/'km2', żeby nie ruszać baseline'u. */
    var PRETTY = {
        mm2: 'mm²', cm2: 'cm²', dm2: 'dm²', m2: 'm²', km2: 'km²', m3: 'm³',
    };
    function pretty(u) { return PRETTY[String(u).toLowerCase()] || u; }

    /* ---------- wektor wymiaru ---------- */
    function dimKey(d) {
        var keys = Object.keys(d || {}).filter(function (k) { return d[k]; }).sort();
        if (!keys.length) return '';
        return keys.map(function (k) { return k + d[k]; }).join(' ');
    }
    function dimIsEmpty(d) { return dimKey(d) === ''; }
    function dimEq(a, b) { return dimKey(a) === dimKey(b); }
    function dimCombine(a, b, sign) {
        var out = {}, k;
        for (k in a) if (a[k]) out[k] = a[k];
        for (k in b) if (b[k]) out[k] = (out[k] || 0) + sign * b[k];
        for (k in out) if (!out[k]) delete out[k];
        return out;
    }
    function dimScale(a, f) {
        var out = {};
        for (var k in a) if (a[k]) out[k] = a[k] * f;
        return out;
    }
    /* „Prosty” wymiar = dokładnie jedna oś w pierwszej potędze (m, kg, s…). */
    function dimIsSimple(d) {
        var keys = Object.keys(d || {}).filter(function (k) { return d[k]; });
        return keys.length === 1 && d[keys[0]] === 1;
    }

    /* ---------- wartość typowana ---------- */
    function Q(n, dim) { return { n: n, dim: dim || {} }; }

    /* ---------- składanie symbolu z wymiaru (fallback bez kategorii) ---------- */
    function supStr(exp) {
        var s = String(Math.abs(exp));
        var out = '';
        for (var i = 0; i < s.length; i++) out += SUP[s.charAt(i)] || ('^' + s.charAt(i));
        return out;
    }
    function composeSymbol(dim) {
        var num = [], den = [], cf = 1, ok = true;
        Object.keys(dim).sort().forEach(function (k) {
            var e = dim[k], d = SI_DISPLAY[k];
            if (!d) { ok = false; return; }
            cf *= Math.pow(d.cf, e);
            var piece = d.sym + (Math.abs(e) === 1 ? '' : supStr(e));
            if (e > 0) num.push(piece); else den.push(piece);
        });
        if (!ok) return null;
        var sym = (num.length ? num.join('·') : '1') + (den.length ? '/' + den.join('·') : '');
        return { sym: sym, cf: cf };
    }

    /* Słowa, których NIGDY nie traktujemy jako nieznanych jednostek skracanych w ułamkach. */
    var RESERVED_WORDS = {
        sin: 1, cos: 1, tan: 1, tg: 1, cot: 1, ctg: 1, asin: 1, acos: 1, atan: 1,
        sinh: 1, cosh: 1, tanh: 1, sqrt: 1, cbrt: 1, abs: 1, ln: 1, log: 1, exp: 1,
        round: 1, floor: 1, ceil: 1, min: 1, max: 1, sum: 1, suma: 1, avg: 1,
        pi: 1, e: 1, x: 1, y: 1, z: 1, ans: 1, mod: 1,
        vat: 1, netto: 1, brutto: 1, na: 1, do: 1, in: 1, to: 1, w: 1, of: 1, od: 1, po: 1, za: 1,
    };

    /* ---------- tokenizer ----------
       Wejście: wyrażenie PO preprocesingu pipeline'u (stałe, skróty, NL już rozwinięte).
       Zwraca null przy czymkolwiek, czego nie rozumiemy — wtedy decyduje stara ścieżka. */
    function tokenize(src, unitLookup, tokOpts) {
        var isTarget = !!(tokOpts && tokOpts.isTarget);
        var allowUnknown = !!(tokOpts && tokOpts.allowUnknown);
        var s = String(src == null ? '' : src)
            .replace(/×/g, '*').replace(/÷/g, '/').replace(/−/g, '-')
            // [EN] indeks górny przy jednostce = jej potęga: „m/s²” → „m/s^2”, „km²” → „km^2” (audyt #62)
            .replace(/([A-Za-zÀ-ſµΩω\u2126])([⁰¹²³⁴⁵⁶⁷⁸⁹]+)/g, function (_, c, sup) {
                return c + '^' + sup.replace(/./g, function (d) { return String('⁰¹²³⁴⁵⁶⁷⁸⁹'.indexOf(d)); });
            });
        if (/['"]/.test(s)) return null;                  // 5' / 5" — stopy/cale, zostaw starej ścieżce
        /* Jednostka albo jednostka z cyfrą potęgi („s2” z odczytu własnego „s²”) → tokeny; null gdy nieznana. */
        function unitToks(part) {
            if (unitLookup(part)) return [{ t: 'unit', v: part }];
            var mp = /^(.+?)([2-4])$/.exec(part);
            if (mp && unitLookup(mp[1])) return [{ t: 'unit', v: mp[1] }, { t: '^' }, { t: 'num', v: Number(mp[2]) }];
            return null;
        }
        /** @type {any[] & {sawUnit?: boolean, sawElec?: boolean, unkCounts?: Record<string, number>}} */
        var toks = [];
        var i = 0, sawUnit = false, sawElec = false;
        var unkCounts = {};
        var NUM = /^(\d+(?:[.,]\d+)?|[.,]\d+)/;
        var WORD = /^[A-Za-zÀ-ſ°µΩω\u2126€$£¥₺₹₽₴][A-Za-zÀ-ſ0-9°µΩω\u2126€$£¥₺₹₽₴]*(?:\/[A-Za-zÀ-ſΩω\u2126][A-Za-zÀ-ſ0-9Ωω\u2126]*)?/;
        while (i < s.length) {
            var ch = s.charAt(i);
            // [EN] Apka wypisuje liczby z waska spacja nierozdzielajaca (U+202F)
            // i U+00A0 - bez tego silnik nie umial odczytac wlasnego wyniku.
            if (/\s/.test(ch)) { i++; continue; }
            if ('+-*/^()'.indexOf(ch) >= 0) { toks.push({ t: ch, tight: /\S/.test(s.charAt(i - 1)) && /\S/.test(s.charAt(i + 1)) }); i++; continue; }
            var rest = s.slice(i);
            var mNum = rest.match(NUM);
            if (mNum) {
                var v = parseFloat(mNum[1].replace(',', '.'));
                if (!isFinite(v)) return null;
                toks.push({ t: 'num', v: v });
                i += mNum[1].length;
                continue;
            }
            var mWord = rest.match(WORD);
            if (mWord) {
                sawUnit = true;
                var word = mWord[0];
                // [PL] Samotne „w”/„a”/„v”/„n” po spacji (np. „10 w 20”, „między 10 a 20”) to polski wyraz, chyba że po nim stoi koniec/operator.
                if (!isTarget && /^(?:w|a|v|n)$/i.test(word) && i > 0 && /\s/.test(s.charAt(i - 1))) {
                    var afterW = s.slice(i + word.length);
                    if (!/^\s*(?:$|[+\-*\/^)])/.test(afterW)) return null;
                }
                /* Całe słowo jako znana jednostka („km/h”) — chyba że za nim stoi „^”:
                   potęga wiąże się z jednostką obok, więc „m/s^2” = m/(s²), nie (m/s)² (audyt #62). */
                var slash = word.indexOf('/');
                var powAfter = /^\s*\^/.test(s.slice(i + word.length));
                var hit = (!(slash > 0 && powAfter) && unitLookup(word)) ? word : null;
                if (hit) {
                    var hInfo = unitLookup(hit);
                    var hLow = hit.toLowerCase();
                    if (hInfo && (hInfo.cat === 'power' || hInfo.cat === 'voltage' || hInfo.cat === 'current' || hInfo.cat === 'resistance' || hLow === 'wh' || hLow === 'kwh' || hLow === 'mwh' || hLow === 'miliwatogodzina')) sawElec = true;
                    toks.push({ t: 'unit', v: hit });
                    i += word.length;
                    continue;
                }
                /* Jednostka złożona zapisana ze slashem, której nie ma w tabeli jako
                   jeden token („kg/m3" — w odróżnieniu od „km/h", które jest).
                   Bez tego silnik nie umiał odczytać własnego wyniku „3 kg/m³". */
                if (slash > 0) {
                    var left = word.slice(0, slash), right = word.slice(slash + 1);
                    if (left && right) {
                        var lT = unitToks(left), rT = unitToks(right);
                        var lUnk = !lT && allowUnknown && /^[A-Za-zÀ-ſ]+$/.test(left) && !RESERVED_WORDS[left.toLowerCase()];
                        var rUnk = !rT && allowUnknown && /^[A-Za-zÀ-ſ]+$/.test(right) && !RESERVED_WORDS[right.toLowerCase()];
                        if ((lT || lUnk) && (rT || rUnk)) {
                            if (lUnk) unkCounts[left.toLowerCase()] = (unkCounts[left.toLowerCase()] || 0) + 1;
                            if (rUnk) unkCounts[right.toLowerCase()] = (unkCounts[right.toLowerCase()] || 0) + 1;
                            Array.prototype.push.apply(toks, lT || [{ t: 'unit', v: left, unk: true }]);
                            toks.push({ t: '/' });
                            Array.prototype.push.apply(toks, rT || [{ t: 'unit', v: right, unk: true }]);
                            i += word.length;
                            continue;
                        }
                    }
                }
                var powT = slash < 0 ? unitToks(word) : null; // „s2”, „m3” spoza tabeli → s^2
                if (powT) {
                    Array.prototype.push.apply(toks, powT);
                    i += word.length;
                    continue;
                }
                // Nieznana jednostka w stawce (np. „frame”, „szt”) — dopuszczamy tylko gdy nie jest
                // funkcją ani słowem zastrzeżonym i powtarza się ≥2 razy (żeby mogła się skrócić).
                var nextCh = s.slice(i + word.length).replace(/^\s+/, '').charAt(0);
                if (allowUnknown && slash < 0 && nextCh !== '(' && /^[A-Za-zÀ-ſ]+$/.test(word) && !RESERVED_WORDS[word.toLowerCase()]) {
                    var uk = word.toLowerCase();
                    unkCounts[uk] = (unkCounts[uk] || 0) + 1;
                    toks.push({ t: 'unit', v: word, unk: true });
                    i += word.length;
                    continue;
                }
                return null;                              // sin, pi, x, nieznana jednostka → bail
            }
            return null;                                  // %, =, przecinek listy itp. → bail
        }
        if (!toks.length) return null;
        // Każda nieznana jednostka musi wystąpić ≥ 2 razy — inaczej nie ma szans się skrócić.
        for (var ui = 0; ui < toks.length; ui++) {
            if (toks[ui].unk && (unkCounts[toks[ui].v.toLowerCase()] || 0) < 2) return null;
        }
        toks.sawUnit = sawUnit;
        toks.sawElec = sawElec;
        toks.unkCounts = unkCounts;
        return toks;
    }

    /* ---------- parser + ewaluator ----------
       UŁAMEK PRZY JEDNOSTCE: „a/b jednostka” z gołymi liczbami to (a/b) jednostki: 1/2 h = pół godziny.
       - na początku działania zawsze; po „*” i „/” zapis zbity („* 1/2 A”, „/ 1/2 h”, z klawiatury „(1)/(2) h”),
       - „a / b jednostka” ze spacjami po „*” to dzielenie (100 km * 3 / 2 h), chyba że sens ma tylko ułamek,
       - „a/(b jednostka)” to zawsze dzielenie przez wielkość z nawiasu.
       mode: 0 = jak wyżej; gdy wynik nie ma znanego wymiaru albo nie pasuje do celu „na …”, próbujemy
       1 = ułamek także ze spacjami, 2 = zwykłe dzielenie od lewej, tylko zbity ułamek w nawiasie „(4/2 m^3)” zostaje ułamkiem,
       3 = dzielenie także tam: gdy jest cel „na …” albo wynik byłby bez sensu („(60/2 h) * 3 h” to nie h²). */
    function knownDim(d) {
        var k = dimKey(d);
        return !k || !!DIM_CAT[k] || k === 'C1' || k === 'I1 T1' || k === 'L1 M1 T-1' || k === 'L1 T-2' || k === 'L-3 M1'; // kwota, ładunek, pęd, przyspieszenie, gęstość
    }
    /* Kwadrat czasu/masy/danych nie ma sensu użytkowego: „8h * 22 dni” to „8 h dziennie przez 22 dni” (176 h),
       a nie 5,47e10 s². Pole i objętość (L², L³) mają sens, więc długość jest wyjątkiem. */
    function absurdDim(d) {
        return Object.keys(d).some(function (k) { return k === 'L' ? d[k] > 3 : d[k] >= 2; });
    }
    function makeEvaluator(toks, unitLookup, mode) {
        var p = 0, depth = 0;
        var failed = false, inverse = false;
        function fail() { failed = true; return Q(NaN, {}); }
        function peek() { return toks[p] || null; }
        function at(t) { var x = peek(); return x && x.t === t; }

        /* literał jednostki: atom (('/'|'*') atom)*, gdzie „/” wchodzi w jednostkę
           tylko jeśli zaraz za nim jest słowo (a nie liczba) → „10 m/s” vs „10 m / 2 s”. */
        function unitAtom() {
            if (!at('unit')) return null;
            var key = toks[p].v;
            var info = unitLookup(key);
            if (!info) return null;
            p++;
            var exp = 1;
            if (at('^') && toks[p + 1] && toks[p + 1].t === 'num' && Number.isInteger(toks[p + 1].v)) {
                p += 1; exp = toks[p].v; p++;
            } else if (at('^') && toks[p + 1] && toks[p + 1].t === '(' && toks[p + 2] && toks[p + 2].t === 'num' &&
                Number.isInteger(toks[p + 2].v) && toks[p + 3] && toks[p + 3].t === ')') {   // „m^(2)” z klawiatury
                exp = toks[p + 2].v; p += 4;
            }
            return { dim: dimScale(info.dim, exp), cf: Math.pow(info.cf, exp) };
        }
        function unitExpr() {
            var first = unitAtom();
            if (!first) return null;
            var acc = first;
            for (;;) {
                var op = peek();
                if (!op || (op.t !== '/' && op.t !== '*')) break;
                var nxt = toks[p + 1];
                if (!nxt || nxt.t !== 'unit') break;       // za operatorem liczba → to już arytmetyka
                p++;
                var a = unitAtom();
                if (!a) return null;
                acc = {
                    dim: dimCombine(acc.dim, a.dim, op.t === '/' ? -1 : 1),
                    cf: op.t === '/' ? acc.cf / a.cf : acc.cf * a.cf,
                };
            }
            return acc;
        }

        /* Wynik z pamięcią: `typed` = w środku była jednostka (10 m / 2 m to nie goła liczba), `paren` = wielkość z nawiasu. */
        function mk(n, dim, typed, paren) { var q = Q(n, dim); q.typed = !!typed; q.paren = !!paren; return q; }
        function primary() {
            if (at('(')) {
                p++; depth++;
                var v = expr();
                if (!at(')')) return fail();
                p++; depth--;
                if (at('unit') && !v.typed) return withUnit(v.n);   // „(1/2) h”
                return mk(v.n, v.dim, v.typed, true);               // bez `per`: „1/(2 h)” to nie „1/2 h”
            }
            if (at('num')) {
                var n = toks[p].v; p++;
                return at('unit') ? withUnit(n) : mk(n, {});
            }
            return fail();
        }
        /* n + jednostka; `per` = sama liczba sprzed jednostki, żeby „a / n jednostka” dało się złożyć w ułamek */
        function withUnit(n) {
            var u = unitExpr();
            if (!u || at('unit')) return fail();      // jednostka, której nie złożyliśmy
            var accN = n * u.cf;
            var lastCf = u.cf;
            // [PL] Sąsiadujące wielkości tego samego prostego wymiaru w kolejności malejącej
            // („3 h 30 min”, „1 km 500 m”) to jedna zgrupowana suma: 2 kW * 3 h 30 min = 7 kWh.
            if (dimIsSimple(u.dim)) {
                while (at('num') && toks[p + 1] && toks[p + 1].t === 'unit') {
                    var peekInfo = unitLookup(toks[p + 1].v);
                    if (!peekInfo || !dimEq(peekInfo.dim, u.dim) || !(peekInfo.cf < lastCf)) break;
                    // Jeśli za kolejną jednostką stoi „/” lub „^”, nie kleimy jej w sumę (to stawka/potęga)
                    var after = toks[p + 2];
                    if (after && (after.t === '^' || (after.t === '/' && toks[p + 3] && toks[p + 3].t === 'unit'))) break;
                    var n2 = toks[p].v;
                    p += 2;
                    accN += n2 * peekInfo.cf;
                    lastCf = peekInfo.cf;
                }
            }
            var q = mk(accN, u.dim, true);
            if (lastCf === u.cf) q.per = n;
            return q;
        }
        function unary() {
            if (at('-')) { p++; var v = unary(); return mk(-v.n, v.dim, v.typed, v.paren); }
            if (at('+')) { p++; var w = unary(); return mk(w.n, w.dim, w.typed, w.paren); }
            return primary();
        }
        function power() {
            var base = unary();
            if (at('^')) {
                p++;
                var e = power();
                if (!dimIsEmpty(e.dim)) return fail();     // wykładnik z jednostką = bez sensu
                if (!dimIsEmpty(base.dim) && !Number.isInteger(e.n)) return fail();
                return mk(Math.pow(base.n, e.n), dimScale(base.dim, e.n), base.typed || e.typed, base.paren);
            }
            return base;
        }
        /* x * a / d, gdzie a to goła liczba, a d = „b jednostka” → czy „a/b” to ułamek tej jednostki? */
        function isFraction(x, d, tight) {
            if (d.per === undefined || mode === 3) return false;
            if (mode === 2) return !!depth && !!tight && !x.typed;
            if (!x.typed || mode === 1) return true;
            var quot = dimCombine(x.dim, d.dim, -1);
            var frac = knownDim(dimCombine(x.dim, d.dim, 1));
            // zbity ułamek ustępuje tylko prawdziwej wielkości (100km*3/2h = prędkość), nie samemu skróceniu (10 A * 1/2 A)
            return tight ? frac || dimIsEmpty(quot) || !knownDim(quot) : frac && !knownDim(quot);
        }
        function multiply(a, b) { return mk(a.n * b.n, dimCombine(a.dim, b.dim, 1), a.typed || b.typed); }
        function divide(a, b) {
            if (!a.typed && b.typed && b.paren) inverse = true;
            return mk(a.n / b.n, dimCombine(a.dim, b.dim, -1), a.typed || b.typed);
        }
        function fraction(a, d) { return mk(a.n / d.per * (d.n / d.per), d.dim, true); }
        function term() {
            var v = power();
            var chain = false;                                     // poprzednie „/” weszło w łańcuch a/b/c, a nie w ułamek
            for (;;) {
                if (at('*')) {
                    p++;
                    chain = false;
                    var r = power();
                    if (!r.typed && at('/')) {
                        var tight = toks[p++].tight;
                        var b = power();
                        if (isFraction(v, b, tight)) r = fraction(r, b);
                        else { v = divide(multiply(v, r), b); chain = true; continue; }
                    }
                    v = multiply(v, r);
                    continue;
                }
                if (at('/')) {
                    var loose = !toks[p++].tight, dParen = at('(');
                    if (loose) chain = false;
                    var d = power();
                    if (!v.typed) {
                        if (!isFraction(v, d, !loose)) { v = divide(v, d); continue; }
                        v = fraction(v, d);
                        continue;
                    }
                    // „60 km / 1/2 h” i „60km/(1)/(2)h” z klawiatury = przez pół godziny; zbite „10km/2/5h” liczymy od lewej
                    if (!d.typed && at('/') && toks[p].tight) {
                        p++;
                        var glue = !chain && mode < 2 && (loose || (dParen && at('(')));
                        var den = power();
                        if (!glue || den.per === undefined) { v = divide(divide(v, d), den); chain = true; continue; }   // bez cofania: w zagnieżdżeniach podwajałoby czas
                        d = fraction(d, den);
                    }
                    v = divide(v, d);
                    continue;
                }
                /* sąsiedztwo bez operatora („1 dzień 3 h”) = suma w starym silniku, nie iloczyn */
                if (at('num') || at('(')) return fail();
                break;
            }
            return v;
        }
        function expr() {
            var v = term();
            for (;;) {
                if (at('+')) {
                    p++; var a = term();
                    if (!dimEq(v.dim, a.dim)) return fail();
                    v = mk(v.n + a.n, v.dim, v.typed || a.typed); continue;
                }
                if (at('-')) {
                    p++; var b = term();
                    if (!dimEq(v.dim, b.dim)) return fail();
                    v = mk(v.n - b.n, v.dim, v.typed || b.typed); continue;
                }
                break;
            }
            return v;
        }
        return {
            run: function () {
                var v = expr();
                if (failed || p !== toks.length) return null;
                v.inverse = inverse;
                return v;
            },
            unitExprOnly: function () {
                var u = unitExpr();
                if (!u || p !== toks.length) return null;
                return u;
            },
        };
    }

    /* ---------- API ---------- */

    /* raw → { value, unit, dim, dimKey, cat } | null
       opts: { unitDefs, unitDisplay, defaultUnits, qty } */
    /* Odczyt nazwy jednostki → { dim, cf, cat } (tabela jednostek; waluty jako oś „C” z kursem).
       Waluty dostają WSPÓLNĄ oś wymiaru „C”, a kurs pełni rolę przelicznika na bazę
       (jak mm dla długości). Dzięki temu skracają się także KRZYŻOWO:
       „100 usd / 20 eur" = 4,59, a nie 18,14 zł. Kwoty i stawki (C¹) składa currencyQuantity. */
    function makeUnitLookup(opts) {
        var unitDefs = opts.unitDefs || {};
        var unitExact = opts.unitExact || {};
        var curTokens = opts.currencyTokens || null;
        var curRate = opts.currencyRate || null;
        return function unitLookup(token) {
            var exactStr = String(token);
            var key = exactStr.toLowerCase();
            var def = unitExact[exactStr] || unitDefs[key];
            if (def) {
                var cd = CAT_DIM[def.cat];
                if (cd) return { dim: cd.dim, cf: def.factor * cd.cf, cat: def.cat };
                return null;                               // custom:, temperatura → bail
            }
            if (curTokens && curTokens[key]) {
                var rate = curRate ? curRate(curTokens[key]) : 1;
                if (!(rate > 0) || !isFinite(rate)) return null;   // brak kursu → nie zgadujemy
                return { dim: { C: 1 }, cf: rate, cat: null };
            }
            return null;
        };
    }

    /* Czy napis to jednostka — także złożona („zł/h”, „m/s²”, „kg/m³”)? Dla stałych użytkownika (audyt #62). */
    function isUnitExpr(str, options) {
        var unitLookup = makeUnitLookup(options || {});
        var toks = tokenize(String(str == null ? '' : str).trim(), unitLookup, { isTarget: true });
        return !!(toks && makeEvaluator(toks, unitLookup).unitExprOnly());
    }

    /* raw → { value, unit, dim, dimKey, cat } | null
       opts: { unitDefs, unitDisplay, defaultUnits, qty } */
    function tryEvaluate(raw, options) {
        var opts = options || {};
        var unitDisplay = opts.unitDisplay || {};
        var defaultUnits = opts.defaultUnits || {};
        var curTokens = opts.currencyTokens || null;
        var curRate = opts.currencyRate || null;
        var unitLookup = makeUnitLookup(opts);

        var src = String(raw == null ? '' : raw).trim();
        if (!src) return null;

        /* jawna konwersja: „<wyrażenie> na <jednostka>” */
        var target = null, body = src;
        // od OSTATNIEGO „na/w…”: po _plFold wat to „w”, więc przyimkiem jest dopiero to, za którym stoi sama jednostka
        // („2000 w / 230 v na a” → a, „2 j na w * s” → w * s)
        var sepRe = /\s(?:na|do|in|to|w)(?=\s)/gi, seps = [], sm;
        while ((sm = sepRe.exec(src))) seps.push({ at: sm.index, end: sepRe.lastIndex });
        for (var si = seps.length - 1; si >= 0 && !target; si--) {
            var sep = seps[si], label = src.slice(sep.end).trim();
            var tToks = tokenize(label, unitLookup, { isTarget: true });
            var tEval = tToks && makeEvaluator(tToks, unitLookup).unitExprOnly();
            if (tEval && sep.at > 0) { target = { dim: tEval.dim, cf: tEval.cf, label: label }; body = src.slice(0, sep.at); }
        }

        var toks = tokenize(body, unitLookup, { allowUnknown: true });
        if (!toks) return null;
        var evalLookup = function (token) {
            var known = unitLookup(token);
            if (known) return known;
            var k = String(token).toLowerCase();
            if (toks.unkCounts && toks.unkCounts[k] >= 2) {
                var ud = {}; ud['U:' + k] = 1;
                return { dim: ud, cf: 1, cat: null, unknown: true };
            }
            return null;
        };
        var res = null;
        for (var mode = 0; mode < 4; mode++) {
            if (mode === 3 && !target && res && !absurdDim(res.dim)) break;
            var cand = makeEvaluator(toks, evalLookup, mode).run();
            if (!cand || !isFinite(cand.n)) continue;
            if (target ? dimEq(target.dim, cand.dim) : knownDim(cand.dim)) { res = cand; break; }
            res = res || cand;
        }
        if (!res) return null;
        // Nieznane jednostki wolno użyć TYLKO gdy całkowicie się skróciły w wyniku.
        if (Object.keys(res.dim).some(function (k) { return k.indexOf('U:') === 0; })) return null;

        if (dimIsEmpty(res.dim)) {
            /* Iloraz tych samych jednostek jest BEZWYMIAROWY: „10 km / 2 km” = 5, nie „5 km”.
               Gołe liczby bez jednostek zostawiamy starej ścieżce. */
            if (!toks.sawUnit || target) return null;
            return { value: res.n, unit: null, dim: {}, dimKey: '', cat: null, dimensionless: true };
        }
        /* Sam odwrotny wymiar (1/km) to prawie zawsze „100 / 4 km” rozumiane jako
           (100/4) km, a nie 25 m⁻¹ — oddajemy staremu silnikowi. */
        var pos = Object.keys(res.dim).some(function (k) { return res.dim[k] > 0; });
        if (!pos) return res.inverse ? { refuse: true } : null;   // „1/(2 s)”: nawias mówi wprost, że to nie 0,5 s

        if (absurdDim(res.dim)) return null;                       // wraca do starego silnika

        /* Waluta jako wymiar (audyt #62): kwota ze stawki („85 zł/h * 8 h” = 680 zł) albo stawka
           („100 zł / 4 h” = 25 zł/h). Kwotę oddajemy w PLN (cf = kurs) — walutę wyniku, grosze
           i wygląd dobiera smart-parser jak dla zwykłych kwot. */
        if (res.dim.C) return currencyQuantity(res, toks, target, unitLookup, curTokens, curRate, unitDisplay);

        if (target) {
            if (!dimEq(target.dim, res.dim)) return null;
            // w złożonym celu „kiloniuton/m^2” każda nazwa dostaje swój symbol
            var tDisp = unitDisplay[target.label.toLowerCase()] || target.label.replace(/[A-Za-zÀ-ſ]{3,}/g, function (w) { return unitDisplay[w.toLowerCase()] || w; });
            return {
                value: res.n / target.cf, unit: pretty(tDisp), dim: res.dim,
                dimKey: dimKey(res.dim), cat: DIM_CAT[dimKey(res.dim)] || null, explicitConvert: true,
            };
        }
        return display(res, defaultUnits, unitDisplay, opts.qty, toks.sawElec);
    }

    /* Wynik z osią waluty C: { money, value (PLN), workCode, targetCode } albo { rate, value, workCode, perUnit }. */
    function currencyQuantity(res, toks, target, unitLookup, curTokens, curRate, unitDisplay) {
        if (res.dim.C !== 1 || !curTokens) return null;            // zł·zł, 1/zł — bez sensu użytkowego
        var codeOf = function (tok) { return tok.t === 'unit' ? curTokens[String(tok.v).toLowerCase()] || null : null; };
        var workCode = null, rest = {}, k;
        for (var i = 0; i < toks.length && !workCode; i++) workCode = codeOf(toks[i]);
        for (k in res.dim) if (k !== 'C') rest[k] = res.dim[k];
        if (dimIsEmpty(rest)) {
            var targetCode = target ? curTokens[target.label.toLowerCase()] : null;
            if (target && (!targetCode || !dimEq(target.dim, res.dim))) return null;
            return { value: res.n, money: true, workCode: workCode, targetCode: targetCode || null, dim: res.dim, dimKey: dimKey(res.dim), cat: null };
        }
        if (target) return null;
        // stawka: mianownikiem jest jednostka z wejścia o wymiarze odwrotnym do reszty („zł/h” → h)
        var inv = dimScale(rest, -1);
        var wRate = workCode && curRate ? curRate(workCode) : null;
        if (!(wRate > 0)) return null;
        for (var j = 0; j < toks.length; j++) {
            if (toks[j].t !== 'unit' || codeOf(toks[j])) continue;
            var info = unitLookup(toks[j].v);
            if (info && dimEq(info.dim, inv)) {
                var lbl = unitDisplay[String(toks[j].v).toLowerCase()] || toks[j].v;
                return { value: res.n * info.cf / wRate, rate: true, workCode: workCode, perUnit: pretty(lbl), dim: res.dim, dimKey: dimKey(res.dim), cat: null };
            }
        }
        return null;
    }

    /* „Czytelna” wartość = najwyżej 2 miejsca po przecinku (jak MATM0_QTY.isCleanDisplay),
       ale ODPORNA NA SZUM FLOAT: 60 km/h * 2 h wychodzi 120000000.00000001 mm i bez
       tolerancji drabinka nie awansowała z mm na km. */
    function isCleanDisplay(v) {
        var a = Math.abs(v);
        if (!isFinite(a)) return false;
        if (a === 0) return true;
        var r = Number(a.toPrecision(12));
        return Math.abs(r * 100 - Math.round(r * 100)) < 1e-6 * Math.max(1, r);
    }

    /* Drabinka jednostek kategorii, POSORTOWANA ROSNĄCO po współczynniku.
       MATM0_QTY._NICE_UNITS ma speed jako ['m/s','km/h'], a km/h ma MNIEJSZY
       współczynnik niż m/s — przy zachłannym awansie „10 m / 2 s” wychodziło
       „18 km/h” zamiast „5 m/s”. Tu sortujemy, więc awans działa jak trzeba. */
    /* „ar” (100 m²) zostaje jednostką wejścia i celem konwersji, ale nie awansujemy
       do niej automatycznie — „10 m * 10 m” ma pokazać 100 m², nie „1 ar”. */
    var LADDER_OVERRIDE = {
        area: ['mm2', 'cm2', 'm2', 'ha', 'km2'],
        energy_elec: ['Wh', 'kWh', 'MWh'],
    };
    function ladderFor(cat, QTY, preferElec) {
        var nice = (cat === 'energy' && preferElec ? LADDER_OVERRIDE.energy_elec : null) ||
            LADDER_OVERRIDE[cat] ||
            (QTY && QTY._NICE_UNITS ? QTY._NICE_UNITS[cat] : null);
        if (!nice || !nice.length || !QTY.unitInfo) return null;
        return nice.map(function (u) {
            var info = QTY.unitInfo(u);
            return info ? { u: u, factor: info.factor } : null;
        }).filter(Boolean).sort(function (a, b) { return a.factor - b.factor; });
    }
    function pickFromLadder(cat, baseValue, QTY, preferElec) {
        var ladder = ladderFor(cat, QTY, preferElec);
        if (!ladder || !ladder.length) return null;
        var abs = Math.abs(baseValue);
        if (!(abs > 0)) return ladder[0];
        var best = ladder[0];
        /* Brzydki ułamek nie zatrzymuje awansu, gdy liczba i tak jest za duża: 2000 W / 230 V = 8,7 A, nie 8695,652174 mA,
           ale 28,33 mm zostaje. „1008 m” nie staje się „1,008 km” (jak MATM0_QTY.chooseUnit), czas kończy na godzinach. */
        for (var i = 0; i < ladder.length; i++) {
            var disp = abs / ladder[i].factor;
            if (disp < 1) break;                            // poniżej 1 nie awansujemy
            if (i > 0 && !isCleanDisplay(disp)) {           // awans psułby czytelność
                var cur = abs / best.factor;
                if (cat === 'speed' || (cat === 'time' && ladder[i].factor > 3600)) break;
                if (ladder[i].u === 'km' ? cur < 10000 || isCleanDisplay(cur) : cur < (ladder[i].u === 'h' ? 60 : 1000)) break;
            }
            best = ladder[i];
        }
        return best;
    }

    /* Dobór jednostki wyniku: kategoria (ładna drabinka) → inaczej złożony symbol SI. */
    function display(res, defaultUnits, unitDisplay, qtyApi, preferElec) {
        var key = dimKey(res.dim);
        var cat = DIM_CAT[key];
        var QTY = qtyApi || (typeof window !== 'undefined' && window.MATM0_QTY) ||
            (typeof self !== 'undefined' && self.MATM0_QTY) || null;
        if (cat) {
            var cd = CAT_DIM[cat];
            var baseValue = res.n / cd.cf;                 // w jednostce bazowej kategorii
            var pick = defaultUnits[cat];
            var DATA = (typeof window !== 'undefined' && window.MATM0_DATA) || (typeof self !== 'undefined' && self.MATM0_DATA) || {};
            pick = (DATA.SI_CASE || {})[pick] || pick; // mW ≠ MW
            var factor = null, unitKey = null;
            if (pick && pick !== '__auto__' && QTY && QTY.unitInfo) {
                var pi = QTY.unitInfo(String(pick)) || QTY.unitInfo(String(pick).toLowerCase());
                if (pi && pi.dim === cat) { factor = pi.factor; unitKey = String(pick); }
            }
            if (factor == null) {
                var chosen = pickFromLadder(cat, baseValue, QTY, preferElec);
                if (chosen) { factor = chosen.factor; unitKey = chosen.u; }
            }
            if (factor != null) {
                return {
                    value: baseValue / factor, unit: pretty(unitDisplay[unitKey.toLowerCase()] || unitDisplay[unitKey] || unitKey),
                    dim: res.dim, dimKey: key, cat: cat,
                };
            }
            return { value: baseValue, unit: pretty(unitDisplay[cat] || cat), dim: res.dim, dimKey: key, cat: cat };
        }
        var comp = composeSymbol(res.dim);
        if (!comp) return null;
        return { value: res.n / comp.cf, unit: comp.sym, dim: res.dim, dimKey: key, cat: null };
    }

    /* Wymiar kategorii — potrzebny staremu pipeline'owi, żeby porównać „czy stara
       ścieżka trafiła w ten sam wymiar co algebra”. */
    function catDimKey(cat) {
        var cd = CAT_DIM[cat];
        return cd ? dimKey(cd.dim) : null;
    }

    var API = {
        tryEvaluate: tryEvaluate,
        isUnitExpr: isUnitExpr,
        catDimKey: catDimKey,
        dimKey: dimKey,
        dimIsSimple: dimIsSimple,
        _CAT_DIM: CAT_DIM,
    };

    if (typeof window !== 'undefined') window.MATM0_QALG = API;
    if (typeof self !== 'undefined') self.MATM0_QALG = API;
    if (typeof module !== 'undefined' && module.exports) module.exports = API; // testy w Node
})();
