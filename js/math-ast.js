// @ts-check
/* ============================================================
   [PL] Czysta warstwa bazowa CAS — dokładna arytmetyka wymierna (BigInt),
        tokenizer, parser AST wyrażeń matematycznych oraz walidator składni
        (współdzielony m.in. ze Skanerem). Zero zależności od solverów i DOM.
   [EN] Pure CAS base layer: exact rational arithmetic R, tokenizer,
        AST parser & shared syntax validator (MATM0_AST).
   ============================================================ */
(function () {
    'use strict';

    /** @typedef {{ n: bigint, d: bigint }} Rat */

    /** @constructor */
    function NotSupported() {}

    // ── Ułamki dokładne (BigInt) ─────────────────────────────
    /** @param {bigint} a @param {bigint} b @returns {bigint} */
    function gcd(a, b) {
        a = a < 0n ? -a : a;
        b = b < 0n ? -b : b;
        while (b) { var t = a % b; a = b; b = t; }
        return a;
    }

    /** @param {number|bigint|string} n @param {number|bigint|string} [d] @returns {Rat} */
    function R(n, d) {
        var nn = BigInt(n);
        var dd = d == null ? 1n : BigInt(d);
        if (dd === 0n) throw new (/** @type {any} */ (NotSupported))();
        if (dd < 0n) { nn = -nn; dd = -dd; }
        var g = gcd(nn, dd);
        if (g > 1n) { nn /= g; dd /= g; }
        return { n: nn, d: dd };
    }

    var ZERO = R(0);
    var ONE = R(1);

    /** @param {Rat} a @param {Rat} b @returns {Rat} */
    function add(a, b) { return R(a.n * b.d + b.n * a.d, a.d * b.d); }
    /** @param {Rat} a @returns {Rat} */
    function neg(a) { return { n: -a.n, d: a.d }; }
    /** @param {Rat} a @param {Rat} b @returns {Rat} */
    function sub(a, b) { return add(a, neg(b)); }
    /** @param {Rat} a @param {Rat} b @returns {Rat} */
    function mul(a, b) { return R(a.n * b.n, a.d * b.d); }
    /** @param {Rat} a @param {Rat} b @returns {Rat} */
    function div(a, b) { return R(a.n * b.d, a.d * b.n); }
    /** @param {Rat} a @returns {boolean} */
    function isZero(a) { return a.n === 0n; }
    /** @param {Rat} a @returns {boolean} */
    function isInt(a) { return a.d === 1n; }
    /** @param {Rat} a @param {Rat} b @returns {boolean} */
    function eq(a, b) { return a.n === b.n && a.d === b.d; }
    /** @param {Rat} a @param {Rat} b @returns {number} */
    function cmp(a, b) { var l = a.n * b.d, r = b.n * a.d; return l < r ? -1 : (l > r ? 1 : 0); }
    /** @param {Rat} a @returns {number} */
    function toNum(a) { return Number(a.n) / Number(a.d); }
    /** @param {Rat} a @param {number} k @returns {Rat} */
    function powR(a, k) {
        if (k < 0) return div(ONE, powR(a, -k));
        return R(a.n ** BigInt(k), a.d ** BigInt(k));
    }
    /** @param {bigint} n @returns {bigint} */
    function isqrt(n) {
        if (n < 2n) return n;
        var x = BigInt(Math.floor(Math.sqrt(Number(n))));
        while (x * x > n) x--;
        while ((x + 1n) * (x + 1n) <= n) x++;
        return x;
    }
    /** @param {Rat} a @returns {Rat | null} */
    function sqrtExact(a) { // [EN] pierwiastek wymierny albo null
        if (a.n < 0n) return null;
        var p = isqrt(a.n), q = isqrt(a.d);
        return p * p === a.n && q * q === a.d ? R(p, q) : null;
    }

    // ── Dokładna arytmetyka w ciele kwadratowym ℚ(√d): p + q√d (p, q ∈ ℚ, d ≥ 1 bezkwadratowe) ──
    /** @typedef {{ p: Rat, q: Rat, d: bigint }} QuadSurd */

    /** Rozkład n = s²·r (r bezkwadratowe) dla n ≤ 10¹², inaczej null. @param {bigint} n @returns {[bigint, bigint] | null} */
    function sqFree(n) {
        if (n < 0n || n > 1000000000000n) return null;
        if (n === 0n) return [0n, 1n];
        var s = 1n, r = 1n, m = n;
        for (var p = 2n; p * p <= m; p++) {
            var e = 0;
            while (m % p === 0n) { m /= p; e++; }
            if (e >= 2) s *= p ** BigInt(e >> 1);
            if (e % 2) r *= p;
        }
        return [s, r * m];
    }
    /** @param {Rat} p @param {Rat} q @param {bigint} d @returns {QuadSurd} */
    function qsNorm(p, q, d) {
        if (d === 1n) return { p: add(p, q), q: ZERO, d: 1n };
        if (isZero(q)) return { p: p, q: ZERO, d: 1n };
        return { p: p, q: q, d: d };
    }
    /** @param {Rat} r @returns {QuadSurd} */
    function qsFromRat(r) { return { p: r, q: ZERO, d: 1n }; }
    /** √r dla wymiernego r ≥ 0 jako QuadSurd albo null. @param {Rat} a @returns {QuadSurd | null} */
    function qsSqrt(a) {
        if (a.n < 0n) return null;
        if (a.n === 0n) return qsFromRat(ZERO);
        var f = sqFree(a.n * a.d);
        if (!f) return null;
        var coeff = R(f[0], a.d);
        return f[1] === 1n ? qsFromRat(coeff) : { p: ZERO, q: coeff, d: f[1] };
    }
    /** @param {QuadSurd} a @returns {QuadSurd} */
    function qsNeg(a) { return { p: neg(a.p), q: neg(a.q), d: a.d }; }
    /** @param {QuadSurd} a @param {QuadSurd} b @returns {QuadSurd | null} */
    function qsAdd(a, b) {
        if (a.d !== 1n && b.d !== 1n && a.d !== b.d) return null;
        return qsNorm(add(a.p, b.p), add(a.q, b.q), a.d === 1n ? b.d : a.d);
    }
    /** @param {QuadSurd} a @param {QuadSurd} b @returns {QuadSurd | null} */
    function qsSub(a, b) { return qsAdd(a, qsNeg(b)); }
    /** @param {QuadSurd} a @param {QuadSurd} b @returns {QuadSurd | null} */
    function qsMul(a, b) {
        if (a.d !== 1n && b.d !== 1n && a.d !== b.d) {
            if (!isZero(a.p) || !isZero(b.p)) return null;
            var f = sqFree(a.d * b.d);
            if (!f) return null;
            return qsNorm(ZERO, mul(mul(a.q, b.q), R(f[0])), f[1]);
        }
        var d = a.d === 1n ? b.d : a.d;
        return qsNorm(add(mul(a.p, b.p), mul(R(d), mul(a.q, b.q))), add(mul(a.p, b.q), mul(a.q, b.p)), d);
    }
    /** @param {QuadSurd} a @param {QuadSurd} b @returns {QuadSurd | null} */
    function qsDiv(a, b) {
        if (isZero(b.p) && isZero(b.q)) return null;
        if (b.d === 1n) return qsMul(a, qsFromRat(div(ONE, b.p)));
        var denom = sub(mul(b.p, b.p), mul(R(b.d), mul(b.q, b.q)));
        if (isZero(denom)) return null;
        var inv = { p: div(b.p, denom), q: div(neg(b.q), denom), d: b.d };
        return qsMul(a, inv);
    }
    /** @param {QuadSurd} a @param {number} k @returns {QuadSurd | null} */
    function qsPow(a, k) {
        if (!Number.isInteger(k)) return null;
        if (k < 0) { var pos = qsPow(a, -k); return pos ? qsDiv(qsFromRat(ONE), pos) : null; }
        var res = qsFromRat(ONE), base = a;
        while (k > 0) {
            if (k & 1) { var m = qsMul(res, base); if (!m) return null; res = m; }
            k >>= 1;
            if (k > 0) { var sq = qsMul(base, base); if (!sq) return null; base = sq; }
        }
        return res;
    }
    /** @param {QuadSurd} a @returns {number} */
    function qsNum(a) { return toNum(a.p) + (a.d === 1n ? 0 : toNum(a.q) * Math.sqrt(Number(a.d))); }
    /** @param {QuadSurd} a @param {QuadSurd} b @returns {boolean} */
    function qsEq(a, b) { return a.d === b.d && eq(a.p, b.p) && eq(a.q, b.q); }
    /** Drzewo stałe (num, neg, add, sub, mul, div, sqrt, pow całkowity) → QuadSurd albo null. @param {any} n @returns {QuadSurd | null} */
    function qsFromAst(n) {
        if (!n) return null;
        if (n.k === 'num') return qsFromRat(n.v);
        if (n.k === 'neg') { var a0 = qsFromAst(n.a); return a0 ? qsNeg(a0) : null; }
        if (n.k === 'sqrt') { var a1 = qsFromAst(n.a); return a1 && a1.d === 1n ? qsSqrt(a1.p) : null; }
        if (n.k === 'add' || n.k === 'sub' || n.k === 'mul' || n.k === 'div') {
            var l = qsFromAst(n.a), r = qsFromAst(n.b);
            if (!l || !r) return null;
            return n.k === 'add' ? qsAdd(l, r) : n.k === 'sub' ? qsSub(l, r) : n.k === 'mul' ? qsMul(l, r) : qsDiv(l, r);
        }
        if (n.k === 'pow') {
            var base = qsFromAst(n.a), exp = qsFromAst(n.b);
            if (!base || !exp || exp.d !== 1n || !isInt(exp.p)) return null;
            var e = Number(exp.p.n);
            return Math.abs(e) <= 12 ? qsPow(base, e) : null;
        }
        return null;
    }
    /** Zapis QuadSurd jak na kartce: √2, −2√5, 2 − √2, (1 + √5)/2. @param {QuadSurd} a @returns {string} */
    function qsFmt(a) {
        /** @param {Rat} r */
        var fR = function (r) { var s = r.n < 0n ? '−' : '', an = r.n < 0n ? -r.n : r.n; return s + an.toString() + (r.d === 1n ? '' : '/' + r.d.toString()); };
        if (a.d === 1n || isZero(a.q)) return fR(a.p);
        /** @param {bigint} num @param {bigint} den @param {bigint} d */
        var sPart = function (num, den, d) {
            var top = (num === 1n ? '' : num.toString()) + '√' + d.toString();
            return den === 1n ? top : top + '/' + den.toString();
        };
        if (isZero(a.p)) {
            var aq = a.q.n < 0n ? neg(a.q) : a.q;
            return (a.q.n < 0n ? '−' : '') + sPart(aq.n, aq.d, a.d);
        }
        if (a.p.d === 1n && a.q.d === 1n) {
            var qAbs = a.q.n < 0n ? -a.q.n : a.q.n;
            return fR(a.p) + (a.q.n < 0n ? ' − ' : ' + ') + sPart(qAbs, 1n, a.d);
        }
        var L = (a.p.d / gcd(a.p.d, a.q.d)) * a.q.d;
        var pn = a.p.n * (L / a.p.d), qn = a.q.n * (L / a.q.d);
        var pS = (pn < 0n ? '−' : '') + (pn < 0n ? -pn : pn).toString();
        var qS = sPart(qn < 0n ? -qn : qn, 1n, a.d);
        return '(' + pS + (qn < 0n ? ' − ' : ' + ') + qS + ')/' + L.toString();
    }

    // ── Indeksy górne / dolne i podstawa logarytmu ───────────
    /** @type {Record<string, string>} */
    var SUP = { 0: '⁰', 1: '¹', 2: '²', 3: '³', 4: '⁴', 5: '⁵', 6: '⁶', 7: '⁷', 8: '⁸', 9: '⁹' };
    /** @type {Record<string, string>} */
    var SUP_REV = { '⁰': '0', '¹': '1', '²': '2', '³': '3', '⁴': '4', '⁵': '5', '⁶': '6', '⁷': '7', '⁸': '8', '⁹': '9' };
    /** @type {Record<string, string>} */
    var SUB = { 0: '₀', 1: '₁', 2: '₂', 3: '₃', 4: '₄', 5: '₅', 6: '₆', 7: '₇', 8: '₈', 9: '₉', n: 'ₙ', k: 'ₖ', i: 'ᵢ', j: 'ⱼ' };
    /** @type {Record<string, string>} */
    var SUB_REV = { '₀': '0', '₁': '1', '₂': '2', '₃': '3', '₄': '4', '₅': '5', '₆': '6', '₇': '7', '₈': '8', '₉': '9', 'ₙ': 'n', 'ₖ': 'k', 'ᵢ': 'i', 'ⱼ': 'j' };

    /** @param {any} b @returns {Rat | null} */
    function parseLogBase(b) { // [EN] podstawa jako R (z tokenizera) albo tekst „2”, „1/2”, „0,5”
        if (b && typeof b === 'object') return b.n > 0n && !eq(b, ONE) ? b : null;
        var s = String(b || '').replace(/,/g, '.').trim();
        var fr = /^(\d+)\/(\d+)$/.exec(s);
        if (fr) { var r = R(BigInt(fr[1]), BigInt(fr[2])); return r.n > 0n && !eq(r, ONE) ? r : null; }
        var dm = /^(\d+)(?:\.(\d+))?$/.exec(s);
        if (dm) {
            var rd = dm[2] ? R(BigInt(dm[1] + dm[2]), 10n ** BigInt(dm[2].length)) : R(BigInt(dm[1]));
            return rd.n > 0n && !eq(rd, ONE) ? rd : null;
        }
        return null;
    }

    /** @param {any} n @returns {string} */
    function sup(n) { return String(n).replace(/\d/g, function (c) { return SUP[c]; }); }
    /** @param {any} n @returns {string} */
    function sub_(n) { return String(n).replace(/[\dnkij]/g, function (c) { return SUB[c]; }); }

    // ── Tokeny i parser AST ──────────────────────────────────
    // [EN] nazwy i aliasy funkcji z jednego źródła (js/math-fns.js): arcctg/arccot → acot, tg → tan…
    var _G = /** @type {any} */ (typeof window !== 'undefined' ? window : (typeof self !== 'undefined' ? self : globalThis));
    var FNS = (_G && _G.MATM0_FNS) || require('./math-fns.js');
    var FN_RE = new RegExp('^(?:' + FNS.alt + '|sign|sgn)');

    /** @param {string} src @param {{ pos?: boolean, calculus?: boolean, econst?: boolean, singleLetters?: boolean }} [opts] @returns {any[]} */
    function tokenize(src, opts) {
        opts = opts || {};
        /** @type {any[]} */
        var out = [], i = 0, s = src, from = 0, st = 0;
        // [EN] opts.pos: token dostaje p = [początek, koniec) w src — rysunek wzoru stawia kursor w miejscu stuknięcia
        function close() { if (opts.pos) for (; from < out.length; from++) out[from].p = [st, i]; }
        while (i < s.length) {
            close(); st = i;
            var c = s.charAt(i);
            if (/\s/.test(c)) { i++; continue; }
            var inNthDeg = out.length >= 2 && out[out.length - 1].t === 'op' && out[out.length - 1].v === '(' && out[out.length - 2].t === 'nthroot';
            var num = (inNthDeg ? /^\d+/ : /^\d+(?:[.,]\d+)?/).exec(s.slice(i));
            if (num) { out.push({ t: 'num', v: num[0].replace(',', '.') }); i += num[0].length; continue; }
            var pr = /^pierwiastek\s+(\d+)\.?\s*stopnia(?:\s+z)?\b/.exec(s.slice(i));
            if (pr && +pr[1] >= 2) { out.push({ t: 'root', n: +pr[1] }); i += pr[0].length; continue; }
            var fn = /^(sqrt|pierwiastek z|pierwiastek)\b/.exec(s.slice(i));
            if (fn) { out.push({ t: 'sqrt' }); i += fn[0].length; continue; }
            if (c === '√') { out.push({ t: 'sqrt' }); i++; continue; }
            // [EN] pierwiastki 3. i 4. stopnia oraz root(n, u)/nthroot(n, u) → u^(1/n)
            if (c === '∛' || c === '∜') { out.push({ t: 'root', n: c === '∛' ? 3 : 4 }); i++; continue; }
            var cb = /^cbrt\b/.exec(s.slice(i));
            if (cb) { out.push({ t: 'root', n: 3 }); i += cb[0].length; continue; }
            var nr = /^(?:nthroot|root)(?=\s*\()/.exec(s.slice(i));
            if (nr) { out.push({ t: 'nthroot' }); i += nr[0].length; continue; }
            var ab = /^abs(?=\s*\()/.exec(s.slice(i));
            if (ab) { out.push({ t: 'abs' }); i += ab[0].length; continue; }
            // [EN] log o podstawie: log_2(u), log_2 u, log₂(u), log₂ u, log_(1/2)(u), log2(u) — przed ogólnym „log” (= log₁₀)
            var lb = /^log_\(\s*(\d+(?:\/\d+|[.,]\d+)?)\s*\)(?=\s*(?:[\^(a-z0-9√∛∜²³⁴⁵⁶⁷⁸⁹⁰¹]|$))/.exec(s.slice(i))
                || /^log_(\d+[.,]\d+)(?=\s*\()/.exec(s.slice(i))
                || /^log_(\d+)(?=\s*[\^(a-z√∛∜²³⁴⁵⁶⁷⁸⁹⁰¹]|\s+\d)/.exec(s.slice(i))
                || /^log([₀-₉]+)(?=\s*[\^(a-z0-9√∛∜²³⁴⁵⁶⁷⁸⁹⁰¹])/.exec(s.slice(i))
                || /^log(\d+)(?=\s*\()/.exec(s.slice(i));
            if (lb) {
                var lbSrc = lb[1].replace(/[₀-₉]/g, function (ch) { return SUB_REV[ch]; }), lbRaw = lbSrc.replace(',', '.');
                var lbRat = parseLogBase(lbRaw);
                if (lbRat) { out.push({ t: 'fn', v: 'logb', base: lbRat, baseSrc: lbSrc, baseParen: /^log_\(/.test(lb[0]) }); i += lb[0].length; continue; }
            }
            var name = FN_RE.exec(s.slice(i));
            if (name) { var fid = FNS.id(name[0]) || 'sgn'; out.push({ t: 'fn', v: fid }); i += name[0].length; continue; }
            var pi = /^(?:pi(?![a-z])|π)/.exec(s.slice(i));
            if (pi) {
                if (!opts.calculus) throw new (/** @type {any} */ (NotSupported))();
                out.push({ t: 'const', v: 'pi' }); i += pi[0].length;
                continue;
            }
            if (/[a-z]/.test(c)) {
                if (c === 'e') {
                    if (!opts.calculus && !opts.econst) throw new (/** @type {any} */ (NotSupported))();
                    out.push({ t: 'const', v: 'e' }); i++;
                    continue;
                }
                if (opts.singleLetters && /[a-z]/.test(s.charAt(i + 1))) throw new SyntaxError('word');
                out.push({ t: 'var', v: c }); i++;
                continue;
            }
            if (SUP_REV[c]) {
                var sp = '', sj = i;
                while (sj < s.length && SUP_REV[s.charAt(sj)]) sp += SUP_REV[s.charAt(sj++)];
                var prevT = out[out.length - 1];
                var rootPos = !prevT || (prevT.t === 'op' && prevT.v !== ')' && prevT.v !== '!') || prevT.t === 'fn' || prevT.t === 'sqrt' || prevT.t === 'root' || (i > 0 && /\s/.test(s.charAt(i - 1)));
                if (rootPos && s.charAt(sj) === '√' && +sp >= 2) {
                    out.push({ t: 'root', n: +sp }); i = sj + 1; continue;
                }
                if ('²³⁴⁵⁶⁷⁸⁹'.indexOf(c) >= 0) { out.push({ t: 'op', v: '^' }); out.push({ t: 'num', v: SUP_REV[c] }); i++; continue; }
                throw new SyntaxError('char');
            }
            if (SUB_REV[c]) {
                var sb = '';
                while (i < s.length && SUB_REV[s.charAt(i)]) sb += SUB_REV[s.charAt(i++)];
                out.push({ t: 'op', v: '_' });
                out.push(/^\d+$/.test(sb) ? { t: 'num', v: sb } : { t: 'var', v: sb });
                continue;
            }
            if ((c === '<' || c === '>') && s.charAt(i + 1) === '=') { out.push({ t: 'op', v: c === '<' ? '≤' : '≥' }); i += 2; continue; }
            if ('<>≤≥'.indexOf(c) >= 0) { out.push({ t: 'op', v: c }); i++; continue; } // [EN] nierówności
            if (c === '|') { out.push({ t: 'op', v: '|' }); i++; continue; } // [EN] wartość bezwzględna |x − 2|
            if ('+-*/^()=_!,;'.indexOf(c) >= 0) { out.push({ t: 'op', v: c }); i++; continue; }
            if (c === '−' || c === '–') { out.push({ t: 'op', v: '-' }); i++; continue; }
            if (c === '×' || c === '·' || c === '∙') { out.push({ t: 'op', v: '*' }); i++; continue; }
            if (c === '÷' || c === ':') { out.push({ t: 'op', v: ':' }); i++; continue; } // [EN] dzielenie „:” — prawa strona może być ułamkiem (3/5 : 9/10)
            throw new SyntaxError('char');
        }
        close();
        return out;
    }

    // [EN] parsePos: węzeł zaczynający się od własnego znaku (√, sin, −) pamięta jego początek — zakres całego kawałka wzoru
    /** @param {any} n @param {any} t @returns {any} */
    function ps(n, t) { if (t && t.p) n.ps = t.p; return n; }

    /** @param {any[]} tokens @returns {any} */
    function parseTokens(tokens) {
        var i = 0;
        function peek() { return tokens[i]; }
        /** @param {string} v */
        function isOp(v) { var t = tokens[i]; return !!t && t.t === 'op' && t.v === v; }
        function startsFactor() {
            var t = tokens[i];
            return !!t && (t.t === 'var' || t.t === 'sqrt' || t.t === 'root' || t.t === 'nthroot' || t.t === 'abs' || t.t === 'fn' || t.t === 'const' || (t.t === 'op' && t.v === '('));
        }
        /** @returns {any} */
        function sum() {
            var t0 = tokens[i];
            var left = isOp('-') ? (i++, ps({ k: 'neg', a: product() }, t0)) : (isOp('+') ? (i++, product()) : product());
            while (isOp('+') || isOp('-')) {
                var op = tokens[i++].v;
                left = { k: op === '+' ? 'add' : 'sub', a: left, b: product() };
            }
            return left;
        }
        /** @returns {any} */
        function product() {
            var left = power();
            for (;;) {
                if (isOp('*')) { i++; left = { k: 'mul', a: left, b: fracOperand() }; continue; }
                if (isOp(':')) { i++; left = { k: 'div', a: left, b: fracOperand(), colon: true }; continue; }
                if (isOp('/')) { i++; left = { k: 'div', a: left, b: power() }; continue; }
                if (startsFactor()) { left = { k: 'mul', a: left, b: power(), implicit: true }; continue; }
                return left;
            }
        }
        // [EN] po „·” i „:” liczba/liczba to jeden ułamek: 3/5 : 9/10 = (3/5) : (9/10), jak w zeszycie (nie 3/5/9/10)
        /** @returns {any} */
        function fracOperand() {
            var r = power();
            if (r.k === 'num' && isOp('/') && tokens[i + 1] && tokens[i + 1].t === 'num' && !(tokens[i + 2] && tokens[i + 2].t === 'op' && tokens[i + 2].v === '^')) {
                i++;
                r = { k: 'div', a: r, b: power() };
            }
            return r;
        }
        /** @returns {any} */
        function primary() {
            var base = atom();
            if (isOp('_')) {
                i++;
                base = { k: 'idx', a: base, b: atom() };
            }
            while (isOp('!')) { i++; base = { k: 'fact', a: base }; }
            return base;
        }
        /** @returns {any} */
        function power() {
            var base = primary();
            if (isOp('^')) {
                i++;
                var exp = isOp('-') ? (i++, { k: 'neg', a: primary() }) : primary();
                return { k: 'pow', a: base, b: exp };
            }
            return base;
        }
        /** @returns {any} */
        function fnArg() { // [EN] sin 2x = sin(2x), sin(x) y = sin(x)·y
            if (isOp('(')) {
                var inner = atom();
                inner.parens = Math.max(0, (inner.parens || 1) - 1);
                inner.paren = inner.parens > 0;
                if (inner.pps) { inner.pps.pop(); if (!inner.pps.length) delete inner.pps; }
                return inner;
            }
            var left = power();
            while (startsFactor() && tokens[i].t !== 'fn') left = { k: 'mul', a: left, b: power(), implicit: true };
            return left;
        }
        /** @returns {any} */
        function atom() {
            var t = peek();
            if (!t) throw new SyntaxError('end');
            i++;
            if (t.t === 'num') {
                var parts = t.v.split('.');
                var r = parts[1] ? R(BigInt(parts[0] + parts[1]), 10n ** BigInt(parts[1].length)) : R(BigInt(parts[0]));
                return t.p ? { k: 'num', v: r, dec: !!parts[1], at: t.p } : { k: 'num', v: r, dec: !!parts[1] };
            }
            if (t.t === 'var') return t.p ? { k: 'var', v: t.v, at: t.p } : { k: 'var', v: t.v };
            if (t.t === 'sqrt') { return ps({ k: 'sqrt', a: atom() }, t); }
            if (t.t === 'root') return ps({ k: 'pow', a: atom(), b: { k: 'num', v: R(1n, BigInt(t.n)) } }, t);
            if (t.t === 'nthroot') {
                if (!isOp('(')) throw new SyntaxError('paren');
                i++;
                var degN = sum();
                if (degN.k !== 'num' || !isInt(degN.v) || degN.v.n < 2n) throw new SyntaxError('token');
                if (!isOp(',') && !isOp(';')) throw new SyntaxError('token');
                i++;
                var radN = sum();
                if (!isOp(')')) throw new SyntaxError('paren');
                i++;
                return ps({ k: 'pow', a: radN, b: { k: 'num', v: R(1n, degN.v.n) } }, t);
            }
            if (t.t === 'abs') return ps({ k: 'abs', a: fnArg() }, t);
            if (t.t === 'const') return t.p ? { k: 'const', v: t.v, at: t.p } : { k: 'const', v: t.v };
            if (t.t === 'fn') {
                if (isOp('^')) { // [EN] sin²x, sin^2(x), log_2^3(x)
                    i++;
                    var outer = atom();
                    /** @type {any} */
                    var powFn = { k: 'fn', f: t.v, a: fnArg() };
                    if (t.base != null) { powFn.base = t.base; powFn.baseSrc = t.baseSrc; if (t.baseParen) powFn.baseParen = true; }
                    return ps({ k: 'pow', a: ps(powFn, t), b: outer }, t);
                }
                /** @type {any} */
                var fnNode = { k: 'fn', f: t.v, a: fnArg() };
                if (t.base != null) fnNode.base = t.base;
                if (t.baseSrc != null) fnNode.baseSrc = t.baseSrc;
                if (t.baseParen) fnNode.baseParen = true;
                return ps(fnNode, t);
            }
            if (t.t === 'op' && t.v === '(') {
                var inner = sum();
                if (!isOp(')')) throw new SyntaxError('paren');
                if (t.p) {
                    var pr = [t.p[0], tokens[i].p[1]];
                    inner.pp = pr; // [EN] parsePos: zakres razem z nawiasami
                    if (inner.pps) inner.pps.push(pr); else inner.pps = [pr];
                }
                i++;
                inner.parens = (inner.parens || 0) + 1;
                inner.paren = true;
                return inner;
            }
            if (t.t === 'op' && t.v === '-') return ps({ k: 'neg', a: atom() }, t);
            if (t.t === 'op' && t.v === '|') {
                var inside = sum();
                if (!isOp('|')) throw new SyntaxError('abs');
                /** @type {any} */
                var nodeA = { k: 'abs', a: inside };
                if (t.p) nodeA.ps = [t.p[0], tokens[i].p[1]]; // [EN] własny zakres |…| (nie nadpisuje go zewnętrzny nawias pp)
                i++;
                return nodeA;
            }
            throw new SyntaxError('token');
        }
        var res = sum();
        if (i !== tokens.length) throw new SyntaxError('rest');
        return res;
    }

    /** @param {string} src @param {{ pos?: boolean, calculus?: boolean, econst?: boolean, singleLetters?: boolean }} [opts] @returns {any} */
    function parse(src, opts) { return parseTokens(tokenize(src, opts || { calculus: true })); }
    /** @param {string} src @returns {any} */
    function parsePos(src) { return parseTokens(tokenize(src, { calculus: true, pos: true })); }

    /** @param {any} n @returns {boolean} */
    function hasDecimal(n) {
        if (n.k === 'num') return !!n.dec;
        return (n.a ? hasDecimal(n.a) : false) || (n.b ? hasDecimal(n.b) : false);
    }
    /** @param {any} n @returns {boolean} */
    function hasParenGroup(n) {
        if (n.k === 'mul' || n.k === 'pow' || n.k === 'neg' || n.k === 'sub') {
            var coef = /** @param {any} x */ function (x) { return x.k === 'div' && !hasVars(x); }; // [EN] (1/3)y: ułamek przy literze to nie nawias do opuszczenia (S165)
            if (n.b && n.b.paren && n.b.k !== 'num' && !coef(n.b)) return true;
            if (n.a && n.a.paren && n.a.k !== 'num' && !coef(n.a)) return true;
        }
        return (n.a ? hasParenGroup(n.a) : false) || (n.b ? hasParenGroup(n.b) : false);
    }
    /** @param {any} n @returns {boolean} */
    function hasVars(n) {
        if (n.k === 'var') return true;
        return (n.a ? hasVars(n.a) : false) || (n.b ? hasVars(n.b) : false);
    }

    /**
     * Sprawdza parserem AST, czy zapis ma sens składniowy:
     * zatrzymuje śmieci OCR (np. „4.x^2-5x+6=0”, „sqrt(n)1”), a przepuszcza poprawne wzory,
     * których solver jeszcze nie rozwiązuje (np. „1/x+1/2=1”, „f(x)=x^2-5x+6”).
     * @param {string} expr @returns {boolean}
     */
    function isValidMathSyntax(expr) {
        if (!expr) return true;
        var body = String(expr).trim();
        // układ „3x-2y=12; x+4y=-10”: każdy wiersz to osobna relacja; „;” w nawiasie (C(5;2)) to nie wiersze
        var rows = [], depth = 0, start = 0;
        for (var q = 0; q < body.length; q++) {
            if (body[q] === '(') depth++;
            else if (body[q] === ')') depth--;
            else if (body[q] === ';' && depth === 0) { rows.push(body.slice(start, q)); start = q + 1; }
        }
        if (rows.length) return rows.length < 6 && rows.concat(body.slice(start)).every(function (r) {
            return /[=<>≤≥]/.test(r.replace(/Σ\([^)]*\)/g, '')) && isValidMathSyntax(r); // „=” w nagłówku Σ(k=1..5) to nie relacja
        });
        body = body.replace(/\blim\s+[a-z]\s*→\s*-?(?:[\d.]+|∞)[+-]?\s+/g, '');
        if (/^\(.*\)'$/.test(body)) body = body.slice(1, -2); // „(x^4)'” = pochodna całości (prim z wykładu): sprawdzamy środek
        var sm = /^Σ\(([a-z])=([^)]+)\.\.([^)]+)\)\s*(.*)$/.exec(body);
        if (sm) return isValidMathSyntax(sm[2]) && isValidMathSyntax(sm[3]) && (!sm[4].trim() || isValidMathSyntax(sm[4]));
        var out = '';
        for (var i = 0; i < body.length;) {
            if (body[i] === 'C' && body[i + 1] === '(' && (i === 0 || !/[a-zA-Z0-9_]/.test(body[i - 1]))) {
                var d = 1, j = i + 2, semi = -1;
                while (j < body.length && d > 0) {
                    if (body[j] === '(') d++;
                    else if (body[j] === ')') d--;
                    else if (body[j] === ';' && d === 1 && semi < 0) semi = j;
                    j++;
                }
                if (d === 0 && semi > 0) { out += '((' + body.slice(i + 2, semi) + ')+(' + body.slice(semi + 1, j - 1) + '))'; i = j; continue; }
            }
            out += body[i++];
        }
        body = out.replace(/(\d+(?:[.,]\d+)?)%/g, '($1/100)');
        var parts = body.split(/<=|>=|[=<>≤≥]/);
        if (parts.length > 2) return false;
        for (var k = 0; k < parts.length; k++) {
            var p = parts[k];
            if (!p.trim()) return false;
            try { parse(p, { calculus: true }); }
            catch (e) { return false; }
        }
        return true;
    }

    var API = {
        NotSupported: NotSupported,
        gcd: gcd, R: R, ZERO: ZERO, ONE: ONE,
        add: add, neg: neg, sub: sub, mul: mul, div: div,
        isZero: isZero, isInt: isInt, eq: eq, cmp: cmp, toNum: toNum,
        powR: powR, isqrt: isqrt, sqrtExact: sqrtExact,
        sqFree: sqFree, qsNorm: qsNorm, qsFromRat: qsFromRat, qsSqrt: qsSqrt, qsNeg: qsNeg,
        qsAdd: qsAdd, qsSub: qsSub, qsMul: qsMul, qsDiv: qsDiv, qsPow: qsPow,
        qsNum: qsNum, qsEq: qsEq, qsFromAst: qsFromAst, qsFmt: qsFmt,
        SUP: SUP, SUP_REV: SUP_REV, SUB: SUB, SUB_REV: SUB_REV,
        parseLogBase: parseLogBase, sup: sup, sub_: sub_,
        tokenize: tokenize, ps: ps, parseTokens: parseTokens,
        parse: parse, parsePos: parsePos,
        hasDecimal: hasDecimal, hasParenGroup: hasParenGroup, hasVars: hasVars,
        isValidMathSyntax: isValidMathSyntax,
    };

    if (typeof window !== 'undefined') window.MATM0_AST = API;
    if (typeof self !== 'undefined') self.MATM0_AST = API;
    if (typeof module !== 'undefined' && module.exports) module.exports = API;
})();
