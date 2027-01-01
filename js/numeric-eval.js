// @ts-check
/* ============================================================
   [PL] Moduł numeryczny — BigInt, kompilacja wyrażeń (kalkulator + wykres).
   [EN] Numeric eval — BigInt path, compileExpression for calc + graph.
        Faza 3 ekstrakcji silnika; konsumowany przez app.js (MATM0_NUMERIC).
   ============================================================ */
(function () {
    'use strict';

    // [EN] nazwy, aliasy i wartości funkcji elementarnych — jedno źródło (js/math-fns.js)
    var FNS = (typeof window !== 'undefined' && /** @type {any} */ (window).MATM0_FNS) ||
        (typeof self !== 'undefined' && /** @type {any} */ (self).MATM0_FNS) || require('./math-fns.js');
    var FN_ALIAS_RE = new RegExp(FNS.alt, 'g');

    // [EN] Zapora przed zawieszeniem: wynik pośredni do 2^16 bitów (ok. 19 700 cyfr). Sprawdzana PRZED potęgowaniem —
    //      (9^8192)^8192 samo w sobie liczyło się bez końca.
    var EXACT_MAX_BITS = 65536;
    /** @param {bigint} x */
    function _bits(x) { return (x < 0n ? -x : x).toString(16).length * 4; }
    /** @typedef {{ n: bigint, d: bigint }} Rat */
    /**
     * Dokładne + − × ÷ mod ^ ! ( ) na liczbach całkowitych i dziesiętnych (ułamki BigInt).
     * long: liczba w zapisie ma ponad 15 cyfr znaczących; peak: po drodze był wynik ≥ 10^15 (float gubiłby cyfry).
     * null: zapis poza zakresem tej ścieżki; error: 'div0' albo 'too-big'.
     * known(liczba z kropką) — skąd jest ta liczba: undefined = wpisana, „1÷30” = licz na tym ułamku, null = przybliżenie na 15 cyfrach (rough: wynik też).
     * @param {string} raw @param {(token: string) => string|null|undefined} [known]
     * @returns {{ n: bigint, d: bigint, long: boolean, peak: boolean, rough: boolean, error?: undefined } | { error: string } | null}
     */
    function tryExactCalc(raw, known) {
        var s = String(raw == null ? '' : raw).replace(/×/g, '*').replace(/÷/g, '/').replace(/−/g, '-');
        if (/\d\s+(?!\d{3}(?!\d))\d/.test(s)) return null; // „2 345678” to dwie liczby, a nie odstęp między tysiącami
        s = s.replace(/\s+/g, '').replace(/,/g, '.').replace(/mod/gi, '#');
        if (!/^[0-9+\-*/#^()!.]+$/.test(s) || !/[0-9]/.test(s)) return null;
        var i = 0, long = false, peak = false, rough = false;
        function peek() { return s.charAt(i); }
        /** @param {bigint} n @param {bigint} d @returns {Rat} */
        function mk(n, d) {
            if (_bits(n) > EXACT_MAX_BITS || _bits(d) > EXACT_MAX_BITS) throw new Error('too-big');
            if (d < 0n) { n = -n; d = -d; }
            if ((n < 0n ? -n : n) >= 1000000000000000n * d) peak = true;
            return { n: n, d: d };
        }
        /** @returns {Rat} */
        function parseExpr() {
            var v = parseTerm();
            while (peek() === '+' || peek() === '-') {
                var op = s.charAt(i++), r = parseTerm(), rn = op === '+' ? r.n : -r.n;
                v = v.d === r.d ? mk(v.n + rn, v.d) : mk(v.n * r.d + rn * v.d, v.d * r.d);
            }
            return v;
        }
        /** @returns {Rat} */
        function parseTerm() {
            var v = parsePow();
            while (peek() === '*' || peek() === '/' || peek() === '#') {
                var op = s.charAt(i++), r = parsePow();
                if (op === '#') { // reszta matematyczna, jak w parseTerm niżej; mod 0 zostaje „nieokreślone”
                    var m = r.n * v.d;
                    if (m === 0n) throw new Error('na');
                    v = mk(((v.n * r.d) % m + m) % m, v.d * r.d);
                    continue;
                }
                if (op === '*') v = mk(v.n * r.n, v.d * r.d);
                else { if (r.n === 0n) throw new Error('div0'); v = mk(v.n * r.d, v.d * r.n); }
            }
            return v;
        }
        // Prawostronnie łączna, jak w compileGraphExpression.
        /** @returns {Rat} */
        function parsePow() {
            // znak słabszy niż potęga: -2^64 = -(2^64)
            if (peek() === '-') { i++; var m = parsePow(); return { n: -m.n, d: m.d }; }
            if (peek() === '+') { i++; return parsePow(); }
            var base = parseFactor();
            while (peek() === '!') {
                i++;
                if (base.n < 0n || base.n % base.d !== 0n) throw new Error('na');
                var top = base.n / base.d;
                if (top > 1000n) throw new Error('too-big'); // zapora: 1000! ma 2568 cyfr
                var f = 1n;
                for (var k = 2n; k <= top; k++) f *= k;
                base = mk(f, 1n);
            }
            if (peek() !== '^') return base;
            i++;
            var e = parsePow();
            if (e.n % e.d !== 0n) throw new Error('na'); // potęga ułamkowa = pierwiastek, nie nasza działka
            var exp = e.n / e.d;
            if (exp < 0n) {
                if (base.n === 0n) throw new Error('div0');
                base = mk(base.d, base.n); exp = -exp;
            }
            if (exp > 8192n || BigInt(Math.max(_bits(base.n), _bits(base.d)) - 3) * exp > BigInt(EXACT_MAX_BITS)) throw new Error('too-big');
            return mk(base.n ** exp, base.d ** exp);
        }
        /** @returns {Rat} */
        function parseFactor() {
            var c = peek();
            if (c === '(') {
                i++;
                var v = parseExpr();
                if (peek() !== ')') throw new Error('na');
                i++;
                return v;
            }
            var m = /^(?:\d+(?:\.\d*)?|\.\d+)/.exec(s.slice(i));
            if (!m) throw new Error('na');
            i += m[0].length;
            var p = m[0].split('.'), dec = p[1] || '', from = known && known(m[0]);
            if (from) { var q = from.split('÷'); return mk(BigInt(q[0]), BigInt(q[1])); }
            if (from === null) rough = true;
            else if ((p[0] + dec).replace(/^0+/, '').length > 15) long = true;
            return mk(BigInt((p[0] || '0') + dec), 10n ** BigInt(dec.length));
        }
        try {
            var r = parseExpr();
            if (i !== s.length) return null; // niedoparsowane resztki
            return { n: r.n, d: r.d, long: long, peak: peak, rough: rough };
        } catch (e) {
            var why = /** @type {any} */ (e).message;
            return why === 'div0' || why === 'too-big' ? { error: why } : null;
        }
    }
    /** Zapis dziesiętny ułamka, zaokrąglony do digits miejsc, bez zer na końcu („61728394506172839.5”); exact: nic nie ucięto.
     *  @param {Rat} q @param {number} digits */
    function exactToDecimal(q, digits) {
        var neg = q.n < 0n, a = neg ? -q.n : q.n, sc = 10n ** BigInt(digits), top = a * sc;
        var r = (2n * top + q.d) / (2n * q.d), dec = (r % sc).toString().padStart(digits, '0').replace(/0+$/, '');
        return { str: (neg && r > 0n ? '-' : '') + (r / sc).toString() + (dec ? '.' + dec : ''), exact: top % q.d === 0n };
    }

    /** Najbliższa liczba float, także dla bardzo małych ułamków. @param {Rat} q */
    function ratToNumber(q) {
        return Number(exactToDecimal(q, 30 + Math.min(330, Math.max(0, String(q.d).length - String(q.n).length))).str);
    }
    /** Ułamek skrócony, bez znaku: „1÷30”; null, gdy liczby są na niego za długie (od 100 cyfr evaluateLong). @param {Rat} q @returns {string|null} */
    function ratText(q) {
        var n = q.n < 0n ? -q.n : q.n, a = n, b = q.d;
        if (_bits(n) + _bits(b) > 4000) return null; // skracanie długich ułamków trwa
        while (b) { var t = a % b; a = b; b = t; }
        var s = n / a + '÷' + q.d / a;
        return s.length > 99 ? null : s;
    }

    // Grupowanie tysięcy dla zapisu liczby (jak pl-PL: spacją niełamliwą, przecinek dziesiętny). Liniowo —
    // wzorzec z podglądem do przodu był kwadratowy i sam wieszał ekran przy kilkudziesięciu tysiącach cyfr.
    function groupBigIntStr(/** @type {string} */ str) {
        var neg = str.charAt(0) === '-', p = (neg ? str.slice(1) : str).split('.'), d = p[0], h = d.length % 3;
        /** @type {string[]} */ var parts = d.slice(h).match(/\d{3}/g) || [];
        if (h) parts.unshift(d.slice(0, h));
        return (neg ? '-' : '') + parts.join('\u00a0') + (p[1] ? ',' + p[1] : '');
    }

    /** Wielka liczba krótko, do 7 cyfr: „10 715 086…” → { text: '1,071509 · 10³⁰¹', digits: 302 }; mniej niż minDigits cyfr albo nie sama liczba → null.
     *  @param {string} flat @param {number} minDigits */
    function bigToSci(flat, minDigits) {
        var m = /^([−-]?)(\d+)(?:,\d+)?$/.exec(String(flat).replace(/[\s\u00a0\u202f]/g, ''));
        if (!m || m[2].length < minDigits) return null;
        var d = m[2], e = d.length - 1, rs = ((BigInt(d.slice(0, 8)) + 5n) / 10n).toString();
        if (rs.length > 7) { rs = rs.slice(0, 7); e++; }
        var SUP = '⁰¹²³⁴⁵⁶⁷⁸⁹', tail = rs.slice(1).replace(/0+$/, '');
        return {
            text: (m[1] ? '−' : '') + rs.charAt(0) + (tail ? ',' + tail : '') + ' · 10' + String(e).replace(/\d/g, function (c) { return SUP.charAt(+c); }),
            digits: d.length,
        };
    }

    function stripFunctionPrefix(raw) {
        return String(raw || '')
            .trim()
            .replace(/^[a-z](?:_?\d+)?\s*\(\s*x\s*\)\s*=/i, '')
            .replace(/^y\s*=/i, '')
            .trim();
    }

    var _FN_NAMES = ['odchylenie', 'wariancja', 'srednia', 'mediana', 'median', 'nthroot', 'binom', 'logb', 'sqrt', 'cbrt', 'floor', 'round', 'suma', 'mean',
        'ceil', 'abs', 'sign', 'sgn', 'sum', 'min', 'max', 'avg', 'asrad', 'c', 'v', 'p'].concat(FNS.list.map(function (F) { return F.id; }))
        .sort(function (a, b) { return b.length - a.length; }); // [EN] najdłuższe najpierw: „sinh” przed „sin”
    var _BARE_FN_RE = new RegExp('^(?:' + FNS.alt + '|nthroot|sqrt|cbrt|abs)(?![a-z])');
    function insertImplicitMultiplication(expr, vars) {
        // [EN] nazwy funkcji (i dłuższe zmienne typu „theta”, „pi”) chowamy przed regułą — inaczej „max(” = „ma·x·(”
        var varList = (Array.isArray(vars) && vars.length) ? vars : ['x'];
        var singleVars = varList.filter(function (v) { return v.length === 1; });
        var multiVars = varList.filter(function (v) { return v.length > 1; });
        var fnNames = _FN_NAMES.filter(function (n) { return varList.indexOf(n) < 0; });
        var saved = [];
        function saveTok(tok) {
            saved.push(tok);
            return '\uE000' + String.fromCharCode(65 + saved.length - 1) + '\uE001';
        }
        // sin^2(x), sin^-1(x), sin^(a)(x): potęga przy nazwie zostaje z nazwą — inaczej „2(” dostałoby „*”
        expr = expr.replace(new RegExp('(?:' + fnNames.join('|') + ')(?:\\^(?:-?\\d+(?:\\.\\d+)?|\\([^()]+\\)))?(?=\\()', 'g'), saveTok);
        var multiAtoms = ['pi'].concat(multiVars).sort(function (a, b) { return b.length - a.length; });
        expr = expr.replace(new RegExp('(?:' + multiAtoms.join('|') + ')(?![a-z])', 'g'), saveTok);
        var atomChars = ['e'].concat(singleVars).join('|');
        var next = '(?=' + atomChars + '|\uE000|\\()';
        expr = expr.replace(new RegExp('(\\d|\\)|' + atomChars + '|\uE001)' + next, 'g'), function (m) {
            return m === '\uE001' ? m : m + '*';
        });
        expr = expr.replace(new RegExp('(\\))(?=(\\d|' + atomChars + '|\uE000))', 'g'), '$1*');
        return expr.replace(/\uE000([\s\S])\uE001/g, function (_, c) { return saved[c.charCodeAt(0) - 65]; });
    }

    /* [EN] v1.08.69+: zapis szkolny (pole Wzory, skaner, wklejony tekst) → zapis kompilatora: x² → x^2, 2·x, 3×x, x − 1, x ÷ 2,
       √x / √(…) → sqrt (rekurencyjnie: √(x∛x)), ∛ → cbrt, ∜ → sqrt(sqrt), ⁵√x / root(5, x) → nthroot(5; x),
       log₂ x / log_(1/2)(x) / log_2^3(x) → logb, oraz zapisy bez nawiasu: cos x, sin 3x cos 7x, sin^5 x, √cos x. */
    var SUPS = '⁰¹²³⁴⁵⁶⁷⁸⁹';
    /** @param {string} s @param {number} openIdx */
    function matchParenEnd(s, openIdx) {
        var d = 0;
        for (var k = openIdx; k < s.length; k++) {
            var ch = s.charAt(k);
            if (ch === '(') d++;
            else if (ch === ')' && !--d) return k;
        }
        return -1;
    }
    /** @param {string} s */
    function rewriteNthRootCalls(s) {
        var out = '', i = 0;
        while (i < s.length) {
            var m = (i === 0 || !/[a-z]/.test(s.charAt(i - 1))) ? /^(?:nthroot|root)\s*\(/.exec(s.slice(i)) : null;
            if (!m) { out += s.charAt(i++); continue; }
            var openIdx = i + m[0].length - 1;
            var closeIdx = matchParenEnd(s, openIdx);
            if (closeIdx < 0) { out += s.charAt(i++); continue; }
            var inner = s.slice(openIdx + 1, closeIdx);
            var depth = 0, semi = -1, comma = -1;
            for (var k = 0; k < inner.length; k++) {
                var ch = inner.charAt(k);
                if (ch === '(') depth++;
                else if (ch === ')') depth--;
                else if (depth === 0) {
                    if (ch === ';' && semi < 0) semi = k;
                    else if (ch === ',' && comma < 0) comma = k;
                }
            }
            var sep = semi >= 0 ? semi : comma;
            if (sep >= 0) {
                out += 'nthroot(' + rewriteNthRootCalls(inner.slice(0, sep)) + ';' + rewriteNthRootCalls(inner.slice(sep + 1)) + ')';
            } else {
                out += 'nthroot(' + rewriteNthRootCalls(inner) + ')';
            }
            i = closeIdx + 1;
        }
        return out;
    }
    /** @param {string} s @param {number} pos @param {string[]} varList @returns {{ text: string, end: number } | null} */
    function readBareArg(s, pos, varList) {
        var i = pos;
        while (s.charAt(i) === ' ') i++;
        if (i >= s.length) return null;
        // [EN] złożenie bez nawiasu, np. „ln sin x”, „arcsin sqrt(1-x^2)”, „√cos x”
        var fm = _BARE_FN_RE.exec(s.slice(i));
        if (fm && !(fm[0] === 'log' && s.charAt(i + 3) === '_')) {
            var fj = i + fm[0].length;
            var pm = /^\^(?:-?\d+(?:\.\d+)?|\([^()]+\))/.exec(s.slice(fj));
            var pow = pm ? pm[0] : '';
            fj += pow.length;
            var fk = fj;
            while (s.charAt(fk) === ' ') fk++;
            if (s.charAt(fk) === '(') {
                var closeIdx = matchParenEnd(s, fk);
                if (closeIdx < 0) return null;
                return { text: fm[0] + pow + '(' + wrapBareFnArgs(s.slice(fk + 1, closeIdx), varList) + ')', end: closeIdx + 1 };
            }
            if (fk > fj || pow.length > 0) {
                var sub = readBareArg(s, fk, varList);
                if (sub) return { text: fm[0] + pow + '(' + sub.text + ')', end: sub.end };
            }
            return null;
        }
        if (s.slice(i, i + 5) === 'logb(') {
            var lc = matchParenEnd(s, i + 4);
            if (lc >= 0) return { text: s.slice(i, lc + 1), end: lc + 1 };
            return null;
        }
        // [EN] jednomian bez spacji: 3x, 2x^2, pi, x, 2^x — zatrzymuje się przed spacją lub kolejną nazwą funkcji
        var singleVars = varList.filter(function (v) { return v.length === 1; });
        var multiVars = varList.filter(function (v) { return v.length > 1; }).concat(['pi', 'theta'])
            .sort(function (a, b) { return b.length - a.length; });
        var multiRe = new RegExp('^(?:' + multiVars.join('|') + ')(?![a-z])');
        var singleRe = new RegExp('^(?:e' + (singleVars.length ? '|' + singleVars.join('|') : '') + ')');
        var cur = i, text = '';
        while (cur < s.length) {
            if (cur > i && _BARE_FN_RE.test(s.slice(cur))) break;
            var nm = /^\d+(?:\.\d+)?/.exec(s.slice(cur));
            var tok = null;
            if (nm) { tok = nm[0]; }
            else {
                var mm = multiRe.exec(s.slice(cur));
                if (mm) { tok = mm[0]; }
                else {
                    var sm = singleRe.exec(s.slice(cur));
                    if (sm) {
                        var nextCh = s.charAt(cur + 1);
                        // [EN] nie rozrywaj nieznanego słowa (np. „cos foo” albo „sin kg”)
                        if (/[a-z]/.test(nextCh) && !singleRe.test(s.slice(cur + 1)) && !multiRe.test(s.slice(cur + 1)) && !_BARE_FN_RE.test(s.slice(cur + 1))) {
                            return null;
                        }
                        tok = sm[0];
                    }
                }
            }
            if (!tok) break;
            cur += tok.length;
            text += tok;
            if (s.charAt(cur) === '^') {
                var em = /^\^(?:-?\d+(?:\.\d+)?|\([^()]+\)|-?[a-z](?![a-z]))/.exec(s.slice(cur));
                if (!em) return null;
                text += em[0];
                cur += em[0].length;
            }
        }
        if (!text) return null;
        // [EN] jeśli zaraz po jednomianie stoi nieznana litera (np. „2foo”), nie owijaj
        if (/[a-z]/.test(s.charAt(cur)) && !_BARE_FN_RE.test(s.slice(cur))) return null;
        return { text: text, end: cur };
    }
    /** @param {string} s @param {string[]} varList */
    function schoolSymbols(s, varList) {
        s = s.replace(/[×·∙]/g, '*').replace(/÷/g, '/').replace(/[−–]/g, '-');
        s = s.replace(/log([₀-₉]+)/g, function (_, b) {
            return 'log_' + b.split('').map(function (ch) { return ch.charCodeAt(0) - 0x2080; }).join('');
        });
        /** @param {number} j @returns {{ arg: string, end: number } | null} */
        function readRootArg(j) {
            while (s.charAt(j) === ' ') j++;
            if (s.charAt(j) === '(') {
                var closeIdx = matchParenEnd(s, j);
                if (closeIdx < 0) return null;
                return { arg: schoolSymbols(s.slice(j + 1, closeIdx), varList), end: closeIdx + 1 };
            }
            if (_BARE_FN_RE.test(s.slice(j))) {
                var subFn = readBareArg(s, j, varList);
                if (subFn) return { arg: schoolSymbols(subFn.text, varList), end: subFn.end };
            }
            var m = /^(?:[\d.]+|pi(?![a-z])|π|theta(?![a-z])|θ|[a-z](?![a-z]))/.exec(s.slice(j));
            if (!m) return null;
            return { arg: m[0], end: j + m[0].length };
        }
        var out = '', i = 0;
        while (i < s.length) {
            var c = s.charAt(i);
            if (SUPS.indexOf(c) >= 0) {
                var rEnd = i, digits = '';
                while (rEnd < s.length && SUPS.indexOf(s.charAt(rEnd)) >= 0) {
                    digits += String(SUPS.indexOf(s.charAt(rEnd++)));
                }
                // [EN] prefiks ⁵√x / ¹²√(x+1), ale x²√x zostaje x^2*√x
                if (s.charAt(rEnd) === '√' && !/[\da-z)\]!]$/.test(out.replace(/\s+$/, ''))) {
                    var nArg = readRootArg(rEnd + 1);
                    if (nArg) {
                        out += 'nthroot(' + digits + ';' + nArg.arg + ')';
                        i = nArg.end;
                        continue;
                    }
                }
                // [EN] „sin²3x” to sin^2(3x), a „x²3” to x^2·3 — bez rozdzielenia wychodziła potęga 23
                var glue = /\d/.test(s.charAt(rEnd)) ? (/[a-z]{2}$/.test(out) ? ' ' : '*') : '';
                out += '^' + digits + glue;
                i = rEnd;
                continue;
            }
            var fn = c === '√' ? 'sqrt' : c === '∛' ? 'cbrt' : c === '∜' ? 'r4' : null;
            if (!fn) { out += c; i++; continue; }
            var rArg = readRootArg(i + 1);
            if (!rArg) { out += c; i++; continue; }
            out += fn === 'r4' ? 'sqrt(sqrt(' + rArg.arg + '))' : fn + '(' + rArg.arg + ')';
            i = rArg.end;
        }
        return out;
    }
    /** @param {string} s @param {string[]} varList */
    function rewriteLogBase(s, varList) {
        var out = '', i = 0;
        while (i < s.length) {
            if (s.slice(i, i + 3) === 'log' && (i === 0 || !/[a-z]/.test(s.charAt(i - 1)))) {
                var j = i + 3, hasUnder = s.charAt(j) === '_', base = null;
                if (hasUnder) {
                    j++;
                    if (s.charAt(j) === '(') {
                        var bc = matchParenEnd(s, j);
                        if (bc > j + 1) { base = rewriteLogBase(s.slice(j + 1, bc), varList); j = bc + 1; }
                    } else {
                        var bm = /^(?:\d+(?:\.\d+)?|pi(?![a-z])|theta(?![a-z])|[a-z](?![a-z]))/.exec(s.slice(j));
                        if (bm) { base = bm[0]; j += bm[0].length; }
                    }
                } else {
                    var dm = /^(\d+(?:\.\d+)?)(?=\^|\()/.exec(s.slice(j));
                    if (dm) { base = dm[1]; j += dm[1].length; }
                }
                if (base !== null) {
                    var pm = /^\^(?:-?\d+(?:\.\d+)?|\([^()]+\))/.exec(s.slice(j));
                    var pow = pm ? pm[0] : '';
                    j += pow.length;
                    var k = j;
                    while (s.charAt(k) === ' ') k++;
                    var argText = null, argEnd = -1;
                    if (s.charAt(k) === '(') {
                        var ac = matchParenEnd(s, k);
                        if (ac >= 0) {
                            argText = rewriteLogBase(s.slice(k + 1, ac), varList);
                            argEnd = ac + 1;
                        }
                    } else if (k > j || pow.length > 0) {
                        var bare = readBareArg(s, k, varList);
                        if (bare) { argText = rewriteLogBase(bare.text, varList); argEnd = bare.end; }
                    }
                    if (argText !== null) {
                        var call = 'logb(' + base + ';' + argText + ')';
                        out += pow ? '(' + call + ')' + pow : call;
                        i = argEnd;
                        continue;
                    }
                }
            }
            out += s.charAt(i++);
        }
        return out;
    }
    /** @param {string} s @param {string[]} varList */
    function wrapBareFnArgs(s, varList) {
        var out = '', i = 0;
        while (i < s.length) {
            var fm = (i === 0 || !/[a-z]/.test(s.charAt(i - 1))) ? _BARE_FN_RE.exec(s.slice(i)) : null;
            if (!fm || (fm[0] === 'log' && s.charAt(i + 3) === '_')) {
                out += s.charAt(i++);
                continue;
            }
            var j = i + fm[0].length;
            var pm = /^\^(?:-?\d+(?:\.\d+)?|\([^()]+\))/.exec(s.slice(j));
            var pow = pm ? pm[0] : '';
            j += pow.length;
            var k = j;
            while (s.charAt(k) === ' ') k++;
            if (s.charAt(k) === '(') {
                out += fm[0] + pow;
                i = k;
                continue;
            }
            if (k > j || pow.length > 0) {
                var bare = readBareArg(s, k, varList);
                if (bare) {
                    out += fm[0] + pow + '(' + bare.text + ')';
                    i = bare.end;
                    continue;
                }
            }
            out += fm[0] + pow;
            i = j;
        }
        return out;
    }
    function expandPeriodicDecimals(expr) {
        return String(expr).replace(/(?<![a-zA-Z0-9_])(\d+)[.,](\d*)\((\d+)\)/g, function (m, I, A, P) {
            if (A.length + P.length > 15) return m;
            var n1 = BigInt(I + A), n2 = BigInt(I + A + P);
            var num = n2 - n1, den = (10n ** BigInt(A.length + P.length)) - (10n ** BigInt(A.length));
            var a = num < 0n ? -num : num, b = den;
            while (b) { var t = a % b; a = b; b = t; }
            return '(' + (num / a).toString() + '/' + (den / a).toString() + ')';
        });
    }
    /* Słowo tak, jak je wpisano: po wycięciu spacji i ogonków z „foo x” zostaje „foox”, z „oś” samo „o”. Szukamy wśród słów,
       których aplikacja nie zna (known), po ich kawałkach bez ogonków, dłuższe przed jednoliterowymi. */
    function typedWord(/** @type {string} */ raw, /** @type {string} */ bad, /** @type {Record<string, boolean>} */ known) {
        var words = (raw.toLowerCase().match(/[a-zà-öø-ž]+/g) || []).filter(function (w) {
            return !Object.prototype.hasOwnProperty.call(known, w) && !FNS.id(w) && _FN_NAMES.indexOf(w) < 0
                && w.split(/[^a-z]+/).some(function (f) { return f && (bad.indexOf(f) >= 0 || f.indexOf(bad) >= 0); });
        });
        return words.filter(function (w) { return w.length > 1; })[0] || words[0] || bad;
    }
    /** @param {string} raw @param {{ degrees?: boolean, vars?: string[], rawExpr?: boolean }} [opts] degrees: kalkulator liczy kąty w stopniach (sin(30) = 0,5) */
    /** Zapis szkolny → taki, w którym każda funkcja ma nawias: „sin 3x” → „sin(3x)”. Bez tego nie wolno wstawiać argumentu w miejsce x.
     * @param {string} baseStr @param {string[]} varList @returns {string} */
    function explicitArgs(baseStr, varList) {
        var expr = FNS.joinSpaced(baseStr.toLowerCase());
        expr = rewriteNthRootCalls(expr);
        expr = expr.replace(/(\d),(\d)/g, '$1.$2');
        expr = expr.replace(/π/g, 'pi').replace(/θ/g, 'theta').replace(/φ|phi/g, '((1+sqrt(5))/2)'); // [EN] złota liczba (wykład AIE)
        expr = schoolSymbols(expr, varList);
        expr = rewriteLogBase(expr, varList);
        return wrapBareFnArgs(expr, varList);
    }
    function compileGraphExpression(raw, opts) {
        var degrees = !!(opts && opts.degrees);
        var varList = (opts && Array.isArray(opts.vars) && opts.vars.length) ? opts.vars : ['x'];
        var varMap = {};
        varList.forEach(function (v) { varMap[v] = true; });
        var baseStr = (opts && opts.rawExpr) ? String(raw || '').trim() : stripFunctionPrefix(raw);
        var expr = explicitArgs(baseStr, varList);
        expr = expr.replace(/\s+/g, '');
        // zapisy szkolne (klawiatura „Wzory”): tg/ctg/arctg, |x|, mod — log_b(x) już wyżej; okresowe po logach (log_0.5(4) ≠ 0.5444…), przed mnożeniem domyślnym
        expr = expandPeriodicDecimals(expr).replace(FN_ALIAS_RE, function (n) { return FNS.id(n); }).replace(/mod/g, '#');
        // shortcut: |x| od lewej, bez zagnieżdżania („||a|−|b||” nie zadziała) — wtedy abs(…)
        while (/\|[^|]+\|/.test(expr)) expr = expr.replace(/\|([^|]+)\|/, 'abs($1)');
        expr = insertImplicitMultiplication(expr, varList);

        var allowedNames = {
            pi: true,
            e: true,
            sqrt: true,
            cbrt: true,
            nthroot: true,
            abs: true,
            asrad: true, // [EN] „sin(1 rad)”: smart-parser pisze sin(asrad(1)) — argument jest już w radianach
            floor: true,
            ceil: true,
            round: true,
            sign: true,
            sgn: true,
            logb: true,
            c: true, binom: true, v: true, p: true,
            odchylenie: true, wariancja: true,
            sum: true, suma: true, min: true, max: true, avg: true, mean: true, srednia: true, mediana: true, median: true,
        };
        varList.forEach(function (v) { allowedNames[v] = true; });
        FNS.list.forEach(function (F) { allowedNames[F.id] = true; });

        var names = expr.match(/[a-z]+/g) || [];
        for (var i = 0; i < names.length; i++) {
            if (!Object.prototype.hasOwnProperty.call(allowedNames, names[i])) {
                throw new Error('Nieznana nazwa: ' + typedWord(baseStr, names[i], allowedNames));
            }
        }

        if (!/^[0-9a-z+\-*/^().;!#]+$/.test(expr)) {
            throw new Error('Użyj tylko liczb, zmiennych (' + varList.join(', ') + '), nawiasów, operatorów i prostych funkcji.');
        }

        var tokens = tokenizeExpression(expr);
        var pos = 0;
        // [EN] Stopnie czy radiany rozstrzyga ARGUMENT funkcji, nie tekst: x, π albo e w środku → radiany
        //      (sin(π/6), wykres sin(x)); same liczby, także przez √, nawiasy czy inne funkcje → stopnie
        //      (sin(√900) = sin(30°)). radHint liczy użycia x/π/e w trakcie liczenia.
        var radHint = 0;

        function tokenizeExpression(input) {
            var t = [];
            var idx = 0;
            while (idx < input.length) {
                var ch = input[idx];
                if (/\s/.test(ch)) {
                    idx++;
                    continue;
                }
                if (/[0-9.]/.test(ch)) {
                    var match = input.slice(idx).match(/^[0-9]*\.?[0-9]+/);
                    if (!match) throw new Error('Nieprawidłowa liczba w wyrażeniu.');
                    t.push({ type: 'number', value: parseFloat(match[0]) });
                    idx += match[0].length;
                    continue;
                }
                if (/[a-z]/.test(ch)) {
                    var match = input.slice(idx).match(/^[a-z]+/);
                    t.push({ type: 'name', value: match[0] });
                    idx += match[0].length;
                    continue;
                }
                if (ch === ';') { t.push({ type: 'sep', value: ch }); idx++; continue; } // [EN] separator argumentów
                if ('+-*/^()!#'.indexOf(ch) !== -1) {
                    t.push({ type: ch === '(' || ch === ')' ? 'paren' : 'operator', value: ch });
                    idx++;
                    continue;
                }
                throw new Error('Nieprawidłowy znak: ' + ch);
            }
            return t;
        }

        function peek() {
            return tokens[pos];
        }

        function consume() {
            return tokens[pos++];
        }

        function parseExpression() {
            var value = parseTerm();
            while (peek() && peek().type === 'operator' && (peek().value === '+' || peek().value === '-')) {
                var op = consume().value;
                var rhs = parseTerm();
                value = op === '+' ? value + rhs : value - rhs;
            }
            return value;
        }

        function parseTerm() {
            var value = parseFactor();
            while (peek() && peek().type === 'operator' && (peek().value === '*' || peek().value === '/' || peek().value === '#')) {
                var op = consume().value;
                var rhs = parseFactor();
                // # = mod: reszta matematyczna (−7 mod 3 = 2), jak na lekcji. Ponad 2^53 float nie zna ostatnich cyfr, więc reszta byłaby przypadkowa.
                if (op === '#' && !(Math.abs(value) <= Number.MAX_SAFE_INTEGER && Math.abs(rhs) <= Number.MAX_SAFE_INTEGER)) {
                    if (degrees) throw new Error('mod: za duża liczba'); // kalkulator: brak wyniku
                    return NaN; // wykres: przerwa
                }
                value = op === '*' ? value * rhs : op === '/' ? value / rhs : ((value % rhs) + rhs) % rhs;
            }
            return value;
        }

        // Znak słabszy niż potęga, jak w szkole: -2^2 = -(2^2) = -4; 2^-2 dalej = 0,25.
        function parseFactor() {
            if (peek() && peek().type === 'operator' && (peek().value === '+' || peek().value === '-')) {
                var op = consume().value;
                var neg = parseFactor();
                return op === '-' ? -neg : neg;
            }
            var value = parseUnary();
            if (peek() && peek().type === 'operator' && peek().value === '^') {
                consume();
                value = Math.pow(value, parseFactor());
            }
            return value;
        }

        function parseUnary() {
            var v = parsePrimary();
            while (peek() && peek().type === 'operator' && peek().value === '!') { consume(); v = factorial(v); }
            return v;
        }
        function factorial(n) {
            if (n < 0 || n !== Math.floor(n)) throw new Error('Silnia tylko z liczby naturalnej (0, 1, 2…).');
            var r = 1;
            for (var k = 2; k <= n && r !== Infinity; k++) r *= k;
            return r;
        }

        function parsePrimary() {
            var token = peek();
            if (!token) {
                throw new Error('Nieprawidłowe wyrażenie.');
            }
            if (token.type === 'number') {
                consume();
                return token.value;
            }
            if (token.type === 'name') {
                consume();
                if (Object.prototype.hasOwnProperty.call(varMap, token.value)) {
                    radHint++;
                    return currentVars[token.value];
                }
                if (token.value === 'pi') {
                    radHint++;
                    return Math.PI;
                }
                if (token.value === 'e') {
                    radHint++;
                    return Math.E;
                }
                // sin²x, sin^2(x): potęga przy nazwie funkcji dotyczy wyniku funkcji
                var power = null;
                if (peek() && peek().type === 'operator' && peek().value === '^') {
                    consume();
                    var pSign = peek() && peek().type === 'operator' && peek().value === '-' ? (consume(), -1) : 1; // sin^-1
                    power = pSign * parseUnary();
                }
                if (peek() && peek().type === 'paren' && peek().value === '(') {
                    consume();
                    var hintBefore = radHint;
                    if (token.value === 'asrad') radHint++;
                    var args = [parseExpression()];
                    while (peek() && peek().type === 'sep') { consume(); args.push(parseExpression()); }
                    if (!peek() || peek().type !== 'paren' || peek().value !== ')') {
                        throw new Error('Brak nawiasu kończącego.');
                    }
                    consume();
                    var fv = evaluateFunction(token.value, args, degrees && radHint === hintBefore);
                    return power === null ? fv : Math.pow(fv, power);
                }
                throw new Error('Funkcja ' + token.value + ' wymaga nawiasów.');
            }
            if (token.type === 'paren' && token.value === '(') {
                consume();
                var value = parseExpression();
                if (!peek() || peek().type !== 'paren' || peek().value !== ')') {
                    throw new Error('Brak nawiasu kończącego.');
                }
                consume();
                return value;
            }
            throw new Error('Nieprawidłowe wyrażenie.');
        }

        function evaluateFunction(name, args, inDegrees) {
            var arg = args[0];
            switch (name) { // [EN] funkcje wieloargumentowe; reszta przyjmuje dokładnie jeden argument
                case 'sum': case 'suma': return args.reduce(function (a, b) { return a + b; }, 0);
                case 'avg': case 'mean': case 'srednia': return args.reduce(function (a, b) { return a + b; }, 0) / args.length;
                case 'mediana': case 'median': {
                    var sorted = args.slice().sort(function (a, b) { return a - b; });
                    var mid = Math.floor(sorted.length / 2);
                    return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
                }
                case 'wariancja': case 'odchylenie': { // [EN] całej grupy (dzielenie przez n), jak w liceum
                    if (args.length < 2) throw new Error('Podaj co najmniej dwie liczby.');
                    var mean = args.reduce(function (a, b) { return a + b; }, 0) / args.length;
                    var vr = args.reduce(function (a, b) { return a + (b - mean) * (b - mean); }, 0) / args.length;
                    return name === 'wariancja' ? vr : Math.sqrt(vr);
                }
                case 'min': return Math.min.apply(Math, args);
                case 'logb': // log_2(8) → logb(2;8)
                    if (args.length !== 2) throw new Error('Logarytm o podstawie: log_2(liczba).');
                    if (!(args[0] > 0 && args[0] !== 1) || !(args[1] > 0)) return NaN;
                    return Math.log(args[1]) / Math.log(args[0]);
                case 'c': case 'binom': {
                    if (args.length !== 2) throw new Error('C(n; k) przyjmuje dwa argumenty.');
                    var cn = args[0], ck = args[1];
                    if (!Number.isInteger(cn) || !Number.isInteger(ck) || cn < 0 || ck < 0 || cn > 170) return NaN;
                    if (ck > cn) return 0;
                    var cm = Math.min(ck, cn - ck), cr = 1n;
                    for (var ci = 0; ci < cm; ci++) cr = (cr * BigInt(cn - ci)) / BigInt(ci + 1);
                    return Number(cr);
                }
                case 'v': {
                    if (args.length !== 2) throw new Error('V(n; k) przyjmuje dwa argumenty.');
                    var vn = args[0], vk = args[1];
                    if (!Number.isInteger(vn) || !Number.isInteger(vk) || vn < 0 || vk < 0 || vn > 170) return NaN;
                    if (vk > vn) return 0;
                    var vr2 = 1n;
                    for (var vi = 0; vi < vk; vi++) vr2 *= BigInt(vn - vi);
                    return Number(vr2);
                }
                case 'p': {
                    if (args.length !== 1) throw new Error('P(n) przyjmuje jeden argument.');
                    var pn = args[0];
                    if (!Number.isInteger(pn) || pn < 0 || pn > 170) return NaN;
                    return factorial(pn);
                }
                case 'nthroot': { // ⁵√x / root(5, x) → nthroot(5;x), ujemne argumenty przy nieparzystym stopniu
                    if (args.length !== 2) throw new Error('Pierwiastek n-tego stopnia: root(n, x).');
                    var rn = args[0], rx = args[1];
                    if (!rn || !isFinite(rn)) return NaN;
                    if (rx < 0 && Number.isInteger(rn) && Math.abs(rn) % 2 === 1) return -Math.pow(-rx, 1 / rn);
                    return Math.pow(rx, 1 / rn);
                }
                case 'max': return Math.max.apply(Math, args);
                case 'round':
                    if (args.length > 2) throw new Error('round przyjmuje liczbę i liczbę miejsc.');
                    if (args.length === 2) { var k = Math.pow(10, Math.round(args[1])); return Math.round(arg * k) / k; }
                    return Math.round(arg);
            }
            if (args.length !== 1) throw new Error('Funkcja ' + name + ' przyjmuje jeden argument.');
            var F = FNS.byId[name];
            if (F) {
                if (inDegrees && F.kind === 'trig') return F.f(arg * Math.PI / 180);
                return inDegrees && F.kind === 'arc' ? F.f(arg) * 180 / Math.PI : F.f(arg);
            }
            switch (name) {
                case 'asrad': return arg;
                case 'sqrt': return Math.sqrt(arg);
                case 'cbrt': return Math.cbrt(arg);
                case 'abs': return Math.abs(arg);
                case 'sign': case 'sgn': return Math.sign(arg);
                case 'floor': return Math.floor(arg);
                case 'ceil': return Math.ceil(arg);
                case 'round': return Math.round(arg);
                default: throw new Error('Nieznana funkcja: ' + name);
            }
        }

        var currentVars = {};
        varList.forEach(function (v) { currentVars[v] = 0; });
        // [EN] całe wyrażenie to jedno arcsin/arccos/arctg/arcctg (może z minusem) — wynik jest kątem
        //      shortcut: „2·arcsin(1/2)” czy „arcsin(1/2) + 10” zostają gołą liczbą; jednostki kąta przez QALG, gdy ktoś poprosi
        var t0 = tokens[0] && tokens[0].type === 'operator' && tokens[0].value === '-' ? 1 : 0;
        var topArc = !!(tokens[t0] && tokens[t0].type === 'name' && FNS.byId[tokens[t0].value] &&
            FNS.byId[tokens[t0].value].kind === 'arc' && tokens[t0 + 1] && tokens[t0 + 1].value === '(' && closesAtEnd(t0 + 1));
        function closesAtEnd(open) {
            for (var i = open, depth = 0; i < tokens.length; i++) {
                if (tokens[i].type !== 'paren') continue;
                depth += tokens[i].value === '(' ? 1 : -1;
                if (depth === 0) return i === tokens.length - 1;
            }
            return false;
        }

        /** @type {((a: any, b?: number) => number) & { angleDeg?: boolean }} */
        var run = function (a, b) {
            if (a && typeof a === 'object') {
                for (var vi = 0; vi < varList.length; vi++) {
                    var k = varList[vi];
                    currentVars[k] = Number(a[k] || 0);
                }
            } else {
                currentVars[varList[0]] = a;
                if (varList.length > 1) currentVars[varList[1]] = b;
            }
            pos = 0;
            radHint = 0;
            var result = parseExpression();
            if (pos < tokens.length) {
                throw new Error('Nieprawidłowe wyrażenie.');
            }
            run.angleDeg = topArc && degrees && radHint === 0; // [EN] kąt w stopniach — parser dopisze „°” i postać z π
            return result;
        };
        return run;
    }

    /**
     * [EN] Wykrywa nieciągłość / asymptotę pionową między sąsiednimi próbkami wykresu
     *      (np. 1/x, tan(x), 1/x^2, floor(x)) bez rozrywania stromych gładkich krzywych (x^3, 1000*x, sin(20*x)).
     * @param {(x: number) => number} fn
     * @param {number} x0 @param {number} y0 @param {number} x1 @param {number} y1
     * @param {number} p0y @param {number} p1y @param {number} plotH
     * @returns {boolean}
     */
    function graphShouldBreakSegment(fn, x0, y0, x1, y1, p0y, p1y, plotH) {
        if (!isFinite(y0) || !isFinite(y1)) return true;
        var dpY = Math.abs(p1y - p0y);
        if (dpY <= 6) {
            var yMaxRef = Math.max(Math.abs(y0), Math.abs(y1));
            if (yMaxRef > 50) {
                var ym0;
                try { ym0 = fn((x0 + x1) * 0.5); } catch (_e0) { return true; }
                if (!isFinite(ym0) || Math.abs(ym0) > yMaxRef * 2.5) return true;
            }
            return false;
        }
        var dy = Math.abs(y1 - y0);
        if (!(dy > 1e-12)) return false;

        var a = x0, ya = y0, b = x1, yb = y1;
        for (var step = 0; step < 4; step++) {
            var m = (a + b) * 0.5;
            var ym;
            try { ym = fn(m); } catch (_e) { return true; }
            if (!isFinite(ym) || Math.abs(ym) > 1e8) return true;
            var dL = Math.abs(ym - ya);
            var dR = Math.abs(yb - ym);
            if (dL >= dR) { b = m; yb = ym; }
            else { a = m; ya = ym; }
        }
        var subDy = Math.abs(yb - ya);
        if (subDy >= dy * 0.65) return true;
        if (dpY > plotH * 1.1 && subDy >= dy * 0.4) return true;
        return false;
    }

    var API = {
        tryExactCalc: tryExactCalc,
        exactToDecimal: exactToDecimal,
        ratToNumber: ratToNumber,
        ratText: ratText,
        groupBigIntStr: groupBigIntStr,
        bigToSci: bigToSci,
        stripFunctionPrefix: stripFunctionPrefix,
        insertImplicitMultiplication: insertImplicitMultiplication,
        compileGraphExpression: compileGraphExpression,
        explicitArgs: explicitArgs,
        compileExpression: compileGraphExpression, // [EN] alias — jeden kompilator dla calc + graph
        graphShouldBreakSegment: graphShouldBreakSegment,
    };

    if (typeof window !== 'undefined') window.MATM0_NUMERIC = API;
    if (typeof self !== 'undefined') self.MATM0_NUMERIC = API;
    if (typeof module !== 'undefined' && module.exports) module.exports = API;
})();
