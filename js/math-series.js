// @ts-check
/* ============================================================
   [PL] Etap C4c — szeregi liczbowe i wielomian Taylora (MATM0_SERIES).
        Wyraz aₙ rozkładam na czynniki (stała, qⁿ, n!, nⁿ, część wymierna i pierwiastki, ln n, (P/Q)ⁿ);
        z tego wynika kryterium (geometryczny, teleskopowy, d'Alembert, Cauchy, porównawcze, całkowe, Leibniz).
        Zasada „bez sprawdzenia nie pokazujemy”: każdy wniosek ma niezależne sprawdzenie liczbowe na samym aₙ
        (suma częściowa, iloraz i pierwiastek przy dużym n, wykładnik spadku), Taylor — porównanie z f blisko x₀.
        Granica = 1 w d'Alembercie/Cauchym nigdy nie daje wniosku: inne kryterium albo jawne „nie rozstrzyga”.
   [EN] Stage C4c — numeric series (convergence tests, exact sums) and Taylor polynomials.
   ============================================================ */
(function () {
    'use strict';

    var g = /** @type {any} */ (typeof window !== 'undefined' ? window : (typeof self !== 'undefined' ? self : globalThis));
    var isNode = typeof module !== 'undefined' && module.exports;
    var STEPS = g.MATM0_STEPS || (isNode ? require('./math-steps.js') : null);
    var CALC = g.MATM0_CALC || (isNode ? require('./math-calculus.js') : null);
    var SOL = g.MATM0_SOLUTION || (isNode ? require('./solution-model.js') : null);
    var FNS = g.MATM0_FNS || (isNode ? require('./math-fns.js') : null);
    if (!STEPS || !CALC) throw new Error('math-series: brak MATM0_STEPS / MATM0_CALC');

    var K = STEPS._core, C = CALC._core;
    var R = K.R, ZERO = K.ZERO, ONE = K.ONE, add = K.add, sub = K.sub, mul = K.mul, div = K.div, neg = K.neg;
    var isZero = K.isZero, isInt = K.isInt, eq = K.eq, toNum = K.toNum, fmt = K.fmt, NotSupported = K.NotSupported;
    /** @typedef {{ n: bigint, d: bigint }} Rat */
    /** @typedef {Rat[]} Poly */
    /** @typedef {{ n: Poly, d: Poly }} RatFn */

    /** @returns {never} */
    function fail() { throw new NotSupported(); }
    /** @param {number} x @param {number} [d] */
    function dec(x, d) { return K.fmtApprox(Number(x.toPrecision(d || 6))); }

    // ── Wielomiany o współczynnikach wymiernych (indeks = potęga) ──
    /** @param {Poly} p @returns {Poly} */
    function pTrim(p) { var q = p.slice(); while (q.length && isZero(q[q.length - 1])) q.pop(); return q; }
    /** @param {Poly} a @param {Poly} b */
    function pAdd(a, b) { var out = []; for (var i = 0; i < Math.max(a.length, b.length); i++) out.push(add(a[i] || ZERO, b[i] || ZERO)); return pTrim(out); }
    /** @param {Poly} a @param {Poly} b */
    function pMul(a, b) {
        if (!a.length || !b.length) return [];
        var out = []; for (var i = 0; i < a.length + b.length - 1; i++) out.push(ZERO);
        for (var x = 0; x < a.length; x++) for (var y = 0; y < b.length; y++) out[x + y] = add(out[x + y], mul(a[x], b[y]));
        return pTrim(out);
    }
    /** @param {Poly} a */
    function pNeg(a) { return a.map(neg); }
    /** @param {Poly} a */
    function pDeg(a) { return a.length - 1; }
    /** @param {Poly} a */
    function pLead(a) { return a[a.length - 1]; }
    /** @param {Poly} a @param {Rat} x */
    function pAt(a, x) { var s = ZERO; for (var i = a.length - 1; i >= 0; i--) s = add(mul(s, x), a[i]); return s; }
    /** @param {RatFn} a @param {RatFn} b @returns {RatFn} */
    function fMul(a, b) { return { n: pMul(a.n, b.n), d: pMul(a.d, b.d) }; }
    /** @param {RatFn} a @param {number} k @returns {RatFn} */
    function fPow(a, k) {
        var out = { n: [ONE], d: [ONE] }, base = k < 0 ? { n: a.d, d: a.n } : a;
        for (var i = 0; i < Math.abs(k); i++) out = fMul(out, base);
        return out;
    }

    // ── AST: zmienna, stałe, funkcja wymierna ──
    /** @param {any} a @param {string} v @returns {boolean} */
    function hasV(a, v) {
        if (!a || typeof a !== 'object') return false;
        if (a.k === 'var') return a.v === v;
        return hasV(a.a, v) || hasV(a.b, v);
    }
    /** stała bez zmiennej: dokładnie (ułamek) albo liczbowo @param {any} a @returns {{ rat: Rat | null, f: number }} */
    function constOf(a) {
        var f = K.evalNum(a, {});
        if (!isFinite(f)) fail();
        try { return { rat: exactConst(a), f: f }; } catch (_e) { return { rat: null, f: f }; }
    }
    /** @param {any} a @returns {Rat} */
    function exactConst(a) {
        switch (a.k) {
            case 'num': return a.v;
            case 'neg': return neg(exactConst(a.a));
            case 'add': return add(exactConst(a.a), exactConst(a.b));
            case 'sub': return sub(exactConst(a.a), exactConst(a.b));
            case 'mul': return mul(exactConst(a.a), exactConst(a.b));
            case 'div': return div(exactConst(a.a), exactConst(a.b));
            case 'pow':
                var e = exactConst(a.b);
                if (!isInt(e) || e.n > 64n || e.n < -64n) fail();
                var b = exactConst(a.a), k = Number(e.n), out = ONE;
                for (var i = 0; i < Math.abs(k); i++) out = mul(out, b);
                return k < 0 ? div(ONE, out) : out;
        }
        return fail();
    }
    /** wyrażenie wymierne zmiennej v albo null @param {any} a @param {string} v @returns {RatFn | null} */
    function ratFn(a, v) {
        try { return rf(a); } catch (_e) { return null; }
        /** @param {any} x @returns {RatFn} */
        function rf(x) {
            if (!hasV(x, v)) { var c = exactConst(x); return { n: isZero(c) ? [] : [c], d: [ONE] }; }
            switch (x.k) {
                case 'var': return { n: [ZERO, ONE], d: [ONE] };
                case 'neg': var u = rf(x.a); return { n: pNeg(u.n), d: u.d };
                case 'add': case 'sub':
                    var p = rf(x.a), q = rf(x.b), qn = x.k === 'sub' ? pNeg(q.n) : q.n;
                    return { n: pAdd(pMul(p.n, q.d), pMul(qn, p.d)), d: pMul(p.d, q.d) };
                case 'mul': return fMul(rf(x.a), rf(x.b));
                case 'div': var dd = rf(x.b); if (!dd.n.length) fail(); return fMul(rf(x.a), { n: dd.d, d: dd.n });
                case 'pow':
                    if (hasV(x.b, v)) fail();
                    var e = exactConst(x.b);
                    if (!isInt(e) || e.n > 12n || e.n < -12n) fail();
                    return fPow(rf(x.a), Number(e.n));
            }
            return fail();
        }
    }

    // ── Liczenie aₙ w logarytmach (n! i nⁿ przy dużym n bez przepełnienia) ──
    /** @param {number} x ln Γ(x + 1) dla x ≥ 0 */
    function lnFact(x) {
        if (x < 20) { var s = 0; for (var i = 2; i <= x; i++) s += Math.log(i); return s; }
        return x * Math.log(x) - x + 0.5 * Math.log(2 * Math.PI * x) + 1 / (12 * x) - 1 / (360 * x * x * x);
    }
    /** @typedef {{ l: number, s: number }} LogVal log|wartości| i znak (s = 0: zero) */
    /** @param {number} x @returns {LogVal} */
    function lv(x) { return x === 0 ? { l: -Infinity, s: 0 } : { l: Math.log(Math.abs(x)), s: x < 0 ? -1 : 1 }; }
    /** @param {LogVal} x */
    function plain(x) { return x.s === 0 ? 0 : x.s * Math.exp(x.l); }
    /** wykładnik, argument silni i funkcji: zwykłe liczenie (całkowite n zostaje całkowite) @param {any} a @param {string} v @param {number} n */
    function direct(a, v, n) { var o = {}; o[v] = n; var x = K.evalNum(a, o); return isFinite(x) ? x : plain(evalLog(a, v, n)); }
    /** @param {any} a @param {string} v @param {number} n @returns {LogVal} */
    function evalLog(a, v, n) {
        switch (a.k) {
            case 'num': return lv(toNum(a.v));
            case 'var': return a.v === v ? lv(n) : lv(NaN);
            case 'const': return lv(a.v === 'pi' ? Math.PI : Math.E);
            case 'neg': var u = evalLog(a.a, v, n); return { l: u.l, s: -u.s };
            case 'mul': var p = evalLog(a.a, v, n), q = evalLog(a.b, v, n); return { l: p.l + q.l, s: p.s * q.s };
            case 'div':
                var pn = evalLog(a.a, v, n), qd = evalLog(a.b, v, n);
                if (qd.s === 0) return lv(NaN);
                return { l: pn.l - qd.l, s: pn.s * qd.s };
            case 'add': case 'sub':
                var x = evalLog(a.a, v, n), y = evalLog(a.b, v, n);
                if (a.k === 'sub') y = { l: y.l, s: -y.s };
                if (x.s === 0) return y;
                if (y.s === 0) return x;
                var big = x.l >= y.l ? x : y, small = big === x ? y : x;
                var rest = big.s + small.s * Math.exp(small.l - big.l);
                return rest === 0 ? { l: -Infinity, s: 0 } : { l: big.l + Math.log(Math.abs(rest)), s: rest < 0 ? -1 : 1 }; // rest ma już znak big.s
            case 'pow':
                var b = evalLog(a.a, v, n), e = direct(a.b, v, n);
                if (!isFinite(e)) return lv(NaN);
                if (b.s === 0) return e > 0 ? b : lv(NaN);
                if (b.s < 0 && e !== Math.round(e)) return lv(NaN);
                return { l: b.l * e, s: b.s < 0 && Math.round(e) % 2 !== 0 ? -1 : 1 };
            case 'sqrt': var r = evalLog(a.a, v, n); return r.s < 0 ? lv(NaN) : { l: r.l / 2, s: r.s };
            case 'fact':
                var m = direct(a.a, v, n);
                return m >= 0 && m === Math.round(m) ? { l: lnFact(m), s: 1 } : lv(NaN);
            case 'fn':
                var arg = direct(a.a, v, n);
                if (a.f === 'ln' && arg > 0) return lv(Math.log(arg));
                return lv(FNS && FNS.byId[a.f] ? FNS.byId[a.f].f(arg) : NaN);
        }
        return lv(NaN);
    }
    /** @param {any} a @param {string} v @param {number} n */
    function termAt(a, v, n) { return plain(evalLog(a, v, n)); }

    // ── Zapis AST z powrotem (składnia kalkulatora; podstawienie zmiennej) ──
    var FN_PL = { tan: 'tg', cot: 'ctg', asin: 'arcsin', acos: 'arccos', atan: 'arctg', acot: 'arcctg' };
    var PREC = { add: 1, sub: 1, neg: 2, mul: 2, div: 2, pow: 4, fact: 5 };
    /** @param {any} a @param {Record<string, string>} [subst] @returns {string} */
    function text(a, subst) {
        var sb = subst || {};
        /** @param {any} x */
        var pr = function (x) { return x.k === 'num' ? (x.v.n < 0n ? 2 : (x.v.d !== 1n ? 3 : 6)) : x.k === 'var' && sb[x.v] && /[+−-]/.test(sb[x.v]) ? 1 : (PREC[/** @type {keyof typeof PREC} */ (x.k)] || 6); };
        /** @param {any} x @param {number} min */
        var wrap = function (x, min) { var t = text(x, sb); return pr(x) < min ? '(' + t + ')' : t; };
        switch (a.k) {
            case 'num': return fmt(a.v);
            case 'var': return sb[a.v] != null ? sb[a.v] : a.v;
            case 'const': return a.v === 'pi' ? 'π' : a.v;
            case 'add': return text(a.a, sb) + ' + ' + wrap(a.b, 2);
            case 'sub': return text(a.a, sb) + ' − ' + wrap(a.b, 2);
            case 'neg': return '−' + wrap(a.a, 2);
            case 'mul':
                var l = wrap(a.a, 2), rr = wrap(a.b, 3);
                return a.a.k === 'num' && pr(a.a) === 6 && /^[a-zπ(√]/.test(rr) ? l + rr : l + ' · ' + rr;
            case 'div': return wrap(a.a, a.a.k === 'mul' ? 3 : 2) + '/' + wrap(a.b, 4);
            case 'pow':
                var ex = text(a.b, sb);
                return wrap(a.a, 5) + '^' + (a.b.k === 'num' && a.b.v.n >= 0n && a.b.v.d === 1n || a.b.k === 'var' && !sb[a.b.v] ? ex : '(' + ex + ')');
            case 'fact': return wrap(a.a, 6) + '!';
            case 'sqrt': return '√(' + text(a.a, sb) + ')';
            case 'fn': return (FN_PL[/** @type {keyof typeof FN_PL} */ (a.f)] || a.f) + '(' + text(a.a, sb) + ')';
        }
        return fail();
    }
    /** @param {any} a */
    function isOne(a) { return a.k === 'num' && eq(a.v, ONE); }
    /** wartość bezwzględna wyrazu: bez (−1)ⁿ, ujemne podstawy na dodatnie, bez minusa przed całością @param {any} a @returns {any} */
    function absAst(a) {
        if (a.k === 'neg') return absAst(a.a);
        if (a.k === 'mul' || a.k === 'div') {
            var p = absAst(a.a), q = absAst(a.b);
            if (isOne(q)) return p; // [EN] |(−1)ⁿ| · n = n, nie „1n”
            return a.k === 'mul' && isOne(p) ? q : { k: a.k, a: p, b: q };
        }
        if (a.k === 'pow') {
            var base = a.a.k === 'neg' ? a.a.a : a.a;
            if (base.k === 'num' && base.v.n < 0n) base = { k: 'num', v: neg(base.v) };
            if (base.k === 'num' && eq(base.v, ONE) && a.a !== base) return { k: 'num', v: ONE };
            return { k: 'pow', a: base === a.a ? absAst(a.a) : base, b: a.b };
        }
        if (a.k === 'num' && a.v.n < 0n) return { k: 'num', v: neg(a.v) };
        return a;
    }
    /** @param {Rat} r @returns {string} */
    function fmtP(r) { var t = fmt(r); return r.n < 0n || r.d !== 1n ? '(' + t + ')' : t; }

    // ── Rozkład wyrazu na czynniki ──
    /**
     * @typedef {{ v: string, K: number, Kr: Rat | null, r: number, rR: Rat | null, rE: number, s: number, t: number,
     *   rf: RatFn, dA: number, cA: number, alg: boolean, l: number, root: { base: any, rf: RatFn, alpha: number } | null,
     *   pAst: any[], other: boolean, eT?: string }} Sig
     */
    /** @param {any} ast @param {string} v @returns {Sig} */
    function decompose(ast, v) {
        /** @type {Sig} */
        var sig = { v: v, K: 1, Kr: ONE, r: 1, rR: ONE, rE: 0, s: 0, t: 0, rf: { n: [ONE], d: [ONE] }, dA: 0, cA: 1, alg: false, l: 0, root: null, pAst: [], other: false };
        walk(ast, ONE);
        return sig;
        /** @param {{ rat: Rat | null, f: number }} c @param {Rat} p */
        function constPow(c, p) {
            var f = Math.pow(c.f, toNum(p));
            if (!isFinite(f) || f === 0) fail();
            sig.K *= f;
            if (sig.Kr && c.rat && isInt(p) && p.n >= -64n && p.n <= 64n) {
                var o = ONE; for (var i = 0; i < Math.abs(Number(p.n)); i++) o = mul(o, c.rat);
                sig.Kr = mul(sig.Kr, p.n < 0n ? div(ONE, o) : o);
            } else sig.Kr = null;
        }
        /** @param {any} a @param {Rat} p */
        function walk(a, p) {
            if (!hasV(a, v)) { constPow(constOf(a), p); return; }
            switch (a.k) {
                case 'mul': walk(a.a, p); walk(a.b, p); return;
                case 'div': walk(a.a, p); walk(a.b, neg(p)); return;
                case 'neg': constPow({ rat: R(-1), f: -1 }, p); walk(a.a, p); return;
                case 'sqrt': walk(a.a, mul(p, R(1, 2))); return;
                case 'fact':
                    if (a.a.k !== 'var' || !isInt(p)) fail();
                    sig.s += toNum(p); return;
                case 'fn':
                    if (a.f !== 'ln' || a.a.k !== 'var' || !isInt(p)) fail();
                    sig.l += toNum(p); sig.pAst.push({ k: 'pow', a: a, b: { k: 'num', v: p } }); return;
                case 'pow':
                    if (!hasV(a.b, v)) { walk(a.a, mul(p, exactConst(a.b))); return; }
                    var e = ratFn(a.b, v);
                    if (!e || pDeg(e.d) !== 0 || pDeg(e.n) !== 1) fail();
                    var al = div(e.n[1], e.d[0]), be = div(e.n[0] || ZERO, e.d[0]);
                    var ap = mul(al, p), bp = mul(be, p);
                    if (!hasV(a.a, v)) { // [EN] qⁿ
                        var c = constOf(a.a);
                        if (!isInt(ap)) fail();
                        var k = Number(ap.n), rv = Math.pow(c.f, k);
                        if (!isFinite(rv) || rv === 0) fail();
                        sig.r *= rv;
                        if (sig.rR && c.rat) { var o = ONE; for (var i = 0; i < Math.abs(k); i++) o = mul(o, c.rat); sig.rR = mul(sig.rR, k < 0 ? div(ONE, o) : o); } else sig.rR = null;
                        if (a.a.k === 'const' && a.a.v === 'e') sig.rE += k;
                        if (!isZero(bp)) constPow(c, bp);
                        return;
                    }
                    if (a.a.k === 'var') { // [EN] nⁿ (n^(n+β) = nⁿ · n^β)
                        if (!isInt(ap)) fail();
                        sig.t += toNum(ap);
                        if (!isZero(bp)) walk(a.a, bp);
                        return;
                    }
                    var bf = ratFn(a.a, v); // [EN] (P/Q)ⁿ — kryterium Cauchy'ego
                    if (!bf || sig.root || !isInt(ap)) fail();
                    sig.root = { base: a.a, rf: bf, alpha: toNum(ap) };
                    if (!isZero(bp)) walk(a.a, bp);
                    return;
            }
            var f = ratFn(a, v); // [EN] wielomian, ułamek wymierny; potęga niecałkowita → „pierwiastek”
            if (!f || !f.n.length) fail();
            sig.pAst.push(eq(p, ONE) ? a : { k: 'pow', a: a, b: { k: 'num', v: p } });
            if (isInt(p)) { sig.rf = fMul(sig.rf, fPow(f, Number(p.n))); return; }
            var lead = toNum(pLead(f.n)) / toNum(pLead(f.d));
            if (lead <= 0) fail();
            sig.alg = true;
            sig.dA += (pDeg(f.n) - pDeg(f.d)) * toNum(p);
            sig.cA *= Math.pow(lead, toNum(p));
            if (pDeg(f.n) + pDeg(f.d) > 1 || f.n.length > 2) sig.other = true; // [EN] √(n² + 1) to nie czysta potęga n
        }
    }
    /** stopień i współczynnik wiodący części potęgowej: aₙ ≈ C·n^d·(ln n)^l @param {Sig} s */
    function lead(s) {
        var d = pDeg(s.rf.n) - pDeg(s.rf.d) + s.dA;
        var lc = div(pLead(s.rf.n), pLead(s.rf.d));
        return { d: d, C: s.K * toNum(lc) * s.cA, Cr: s.Kr && !s.alg ? mul(s.Kr, lc) : null }; // [EN] przy s.eT: Cr bez czynnika e^c
    }
    /** część potęgowa jest jednym jednomianem c·n^d (szereg harmoniczny rzędu p wprost) @param {Sig} s */
    function isMonomial(s) {
        /** @param {Poly} p */
        var mono = function (p) { return p.filter(function (c) { return !isZero(c); }).length === 1; };
        return mono(s.rf.n) && mono(s.rf.d) && !s.other;
    }

    // ── Pomocniki opisu ──
    /** @param {number} d */
    function fmtDeg(d) {
        var r = toRat(d);
        return r ? fmt(r) : dec(d);
    }
    /** @param {number} x @returns {Rat | null} ułamek o małym mianowniku */
    function toRat(x) {
        if (!isFinite(x)) return null;
        for (var q = 1; q <= 1000; q++) {
            var p = Math.round(x * q);
            if (Math.abs(p / q - x) <= 1e-10 * Math.max(1, Math.abs(x))) return R(p, q);
        }
        return null;
    }
    /** liczba dokładnie, gdy to ułamek, a inaczej przybliżenie @param {number} x */
    function numText(x) { var r = toRat(x); return r ? fmt(r) : '≈ ' + dec(x); }
    /** @param {string} v @param {number} n0 @param {string} body */
    function sumText(v, n0, body) { return 'Σ(' + v + '=' + n0 + '..∞) ' + body; }
    /** potęga n w zapisie 1/n^p @param {string} v @param {number} p */
    function invPow(v, p) { var t = fmtDeg(p); return p === 1 ? '1/' + v : '1/' + v + '^' + (/^\d+$/.test(t) ? t : '(' + t + ')'); }

    /** @param {any} meta @param {(b: any) => void} build */
    function makeMethod(meta, build) {
        var b = SOL.createBuilder();
        build(b);
        var built = b.gotowe();
        /** @type {any} */
        var sp = { id: meta.id, nazwa: meta.nazwa, opis: meta.opis || '', rodzaj: 'studia', plan: meta.plan, elementy: built.elementy, ściąga: [], zapis: [] };
        sp.polecany = true;
        return sp;
    }
    /** @param {string} title @param {string} zadanie @param {string} wynik @param {any} sp @param {number | null} approx */
    function finish(title, zadanie, wynik, sp, approx) {
        /** @type {any} */
        var sol = { zadanie: { zapis: zadanie }, wynik: { zapis: wynik }, tytuł: title, sposoby: [sp] };
        if (approx != null && isFinite(approx)) sol.przybliżenie = approx;
        var flat = SOL.flattenVariant(sp.elementy);
        var steps = flat.map(function (/** @type {any} */ k) {
            /** @type {any} */
            var st = { label: k.co, math: k.po && k.po.zapis != null ? k.po.zapis : '' };
            if (k.reguła) st.formula = { id: k.reguła };
            return st;
        });
        return { kind: 'steps', text: wynik, value: approx != null && isFinite(approx) ? approx : null, explain: { title: title, steps: steps, solution: sol } };
    }

    // ── Wejście ──
    var INF = '(?:∞|inf|infinity|oo|nieskonczonosc)';
    /** @param {string} raw */
    function detect(raw) {
        var s = K.fold(raw).replace(/\s+/g, ' ');
        if (!s || s.length > K.MAX_INPUT) return null;
        var m;
        // [EN] „rozwiń f w szereg Taylora …” = „szereg Taylora f …”
        s = s.replace(/^rozwin\s+(?:funkcje\s+)?(.+?)\s+w\s+(?:szereg|wielomian)\s+(taylora|maclaurina)(?=\s|$)/, 'szereg $2 $1').replace(/^rozwin\s+w\s+(?:szereg|wielomian)\s+(taylora|maclaurina)\s+(?:funkcje\s+)?/, 'szereg $1 ');
        // [EN] Taylor / Maclaurin
        if ((m = /^(?:(?:szereg|rozwiniecie|wielomian|wzor)\s+(taylora|maclaurina)|(taylor|maclaurin)(?:\s+series)?)\s+(?:funkcji\s+)?(.+?)(?:\s+(?:w\s+punkcie|wokol|w|dla|around|at)\s+(?:x0?\s*=\s*|x₀\s*=\s*)?([^\s]+))?(?:\s+(?:do\s+rzedu|rzedu|stopnia|do\s+stopnia|do|order|n\s*=)\s*(\d+))?$/.exec(s))) {
            var mac = /^maclaurin/.test(m[1] || m[2]);
            if (mac && m[4] != null) return null;
            return { mode: 'taylor', src: m[3].trim(), at: m[4] || '0', order: m[5] ? +m[5] : null };
        }
        // [EN] zbieżność: „zbieżność szeregu …”, „czy szereg … jest zbieżny”
        var conv = /^(?:zbadaj\s+)?zbieznosc\s+(?:szeregu\s+)?(.+)$/.exec(s) || /^czy\s+szereg\s+(.+?)\s+jest\s+zbiezny\s*\??$/.exec(s) || /^(?:convergence|converges)\s+(?:of\s+)?(.+)$/.exec(s);
        if (conv) {
            var inner = conv[1].trim();
            var sm = sumForm(inner);
            if (sm) return sm.to === null ? { mode: 'conv', v: sm.v, n0: sm.from, src: sm.body, auto: false } : null;
            inner = inner.replace(/^a_?n\s*=\s*/, '');
            if (!/n/.test(inner)) return null;
            return { mode: 'conv', v: 'n', n0: 1, src: inner, auto: true };
        }
        var pre = /^(?:(?:oblicz\s+)?sum[aeę]\s+szeregu|suma)\s+(.+)$/.exec(s);
        var f = sumForm(pre ? pre[1].trim() : s);
        if (!f && pre && /^(?:oblicz\s+)?sum[aeę]\s+szeregu/.test(s) && /n/.test(pre[1]) && !/[=;]/.test(pre[1])) return { mode: 'sum', v: 'n', n0: 1, src: pre[1].trim().replace(/^a_?n\s*=\s*/, ''), auto: true };
        if (!f) return null;
        if (f.to === null) return { mode: 'sum', v: f.v, n0: f.from, src: f.body };
        return f.kind === 'sum' ? { mode: 'finite', v: f.v, from: f.from, to: f.to, src: f.body } : null; // [EN] Σ(k=1..10) zostaje w math-steps
    }
    /** @param {string} s @returns {{ kind: string, v: string, from: number, to: string | null, body: string } | null} */
    function sumForm(s) {
        var m = /^(?:sum|suma)\s*\(\s*([a-z])\s*=\s*(-?\d+)\s*\.\.\s*([^,;]+?)\s*(?:;|,)\s*(.+)\)$/.exec(s);
        var kind = 'sum';
        if (!m) { m = /^(?:σ|sigma)\s*\(\s*([a-z])\s*=\s*(-?\d+)\s*\.\.\s*([^)]+?)\s*\)\s*(.+)$/.exec(s) || /^(?:σ|sigma)\s+([a-z])\s*=\s*(-?\d+)\s*\.\.\s*(\S+)\s+(.+)$/.exec(s); kind = 'sigma'; }
        if (!m) return null;
        var inf = new RegExp('^\\+?' + INF + '$').test(m[3].trim());
        return { kind: kind, v: m[1], from: +m[2], to: inf ? null : m[3].trim(), body: m[4].trim() };
    }

    function run(task) {
        if (task.mode === 'finite') { // [EN] sum(n=a..b, …) jak Σ; czego Σ nie liczy (np. ponad 100 wyrazów), wraca do parsera jak przed C4c
            var fin = STEPS.run('Σ(' + task.v + '=' + task.from + '..' + task.to + ') (' + task.src + ')');
            return fin && fin.explain ? fin : null;
        }
        if (task.mode === 'taylor') return taylor(task);
        return series(task);
    }

    // ── Szeregi ──
    /** @param {{ mode: string, v: string, n0: number, src: string, auto?: boolean }} task */
    function series(task) {
        var v = task.v, ast = K.parse(task.src);
        if (!hasV(ast, v)) fail();
        var n0 = task.n0;
        if (task.auto) { // [EN] start od pierwszego n, od którego wyraz jest określony (1/(n ln n) od n = 2)
            while (n0 < 12 && !definedFrom(ast, v, n0)) n0++;
        }
        if (!definedFrom(ast, v, n0) || hasPole(ast, v, n0)) fail();
        var head = sumText(v, n0, text(ast));
        var a = special(ast, v, n0), sig = a ? null : decompose(ast, v);
        if (!a) a = analyse(ast, /** @type {Sig} */ (sig), n0);
        var isSum = task.mode === 'sum';
        var res = a.exact != null ? a.exact : null;
        var out, noSum = isSum && a.conv && res == null, apx = a.approx != null ? a.approx : noSum ? numericSum(ast, v, n0, sig) : null;
        if (noSum) a.steps.push({ label: 'Podaję sumę w przybliżeniu', rule: a.steps[a.steps.length - 1].rule, final: true,
            math: apx != null ? 'S ≈ ' + dec(apx) : 'suma S istnieje, ale nie mam na nią wzoru',
            why: 'Kryterium mówi tylko, że suma istnieje. Dokładnej wartości nie wyznaczam prostym wzorem' + (apx != null ? ', więc dodaję kolejne wyrazy.' : '.') });
        if (isSum) out = res != null ? res : a.conv ? 'szereg zbieżny' + (apx != null ? ', S ≈ ' + dec(apx) : ', bez wzoru na sumę') : 'szereg rozbieżny';
        else out = (a.conv ? 'zbieżny' + (a.kind ? ' ' + a.kind : '') : a.undecided ? 'nie rozstrzygam' : 'rozbieżny') + (res != null ? ', S = ' + res : '');
        var sp = makeMethod({ id: 'szereg-' + a.method, nazwa: a.name, opis: '', plan: ['Szereg', a.name, 'Wniosek'] }, function (b) {
            b.krok({ etap: 0, co: 'Wyrażenie', po: { zapis: head }, relacja: ':', stwierdzenie: true, dlaczego: '' });
            a.steps.forEach(function (/** @type {any} */ st) {
                b.krok({ etap: st.final ? 2 : 1, co: st.label, po: { zapis: st.math }, relacja: ':', reguła: st.rule, dlaczego: st.why || '' });
            });
            b.krok({ etap: 2, co: 'Wynik', po: { zapis: out }, relacja: ':', stwierdzenie: true, dlaczego: '' });
            b.wynik({ zapis: out });
        });
        var approx = a.exactVal != null ? a.exactVal : null;
        return finish(!isSum ? 'Zbieżność szeregu' : noSum ? (apx != null ? 'Przybliżona suma szeregu' : 'Zbieżność szeregu') : 'Suma szeregu', head, out, sp, approx);
    }
    /**
     * Suma przybliżona szeregu zbieżnego bez wzoru: wyrazy do N i ogon ze wzoru Eulera–Maclaurina (całka + połowa wyrazu − f′/12),
     * a przy naprzemiennym — uśrednianie sum częściowych. Dwa różne N muszą dać to samo, inaczej null (nie zgaduję cyfr).
     * @param {any} ast @param {string} v @param {number} n0 @param {Sig | null} sig @returns {number | null}
     */
    function numericSum(ast, v, n0, sig) {
        var fast = fastSum(ast, v, n0);
        if (fast != null) return fast;
        /** @param {number} x */
        var f = function (x) { return termAt(ast, v, x); };
        /** @param {number} N */
        var upTo = function (N) {
            var s = 0, i;
            for (i = n0; i < N; i++) s += f(i);
            if (sig && sig.r < 0) {
                var row = [];
                for (i = N; i < N + 24; i++) { s += f(i); row.push(s); }
                while (row.length > 1) row = row.slice(1).map(function (y, k) { return (y + row[k]) / 2; });
                return row[0];
            }
            // [EN] x = N·eᵗ, t = e^(u − e^(−u)) (kwadratura podwójnie wykładnicza): dokładna i dla 1/n^1,1, i dla 1/n²⁰
            var h = 1 / 64, tail = 0, top = 0, y = 0;
            for (var u = -4; u <= 6; u += h) {
                var t = Math.exp(u - Math.exp(-u)), x = N * Math.exp(t);
                y = f(x) * x;
                if (!isFinite(y)) return NaN;
                top = Math.max(top, Math.abs(y));
                tail += y * t * (1 + Math.exp(-u));
            }
            if (Math.abs(y) > 1e-12 * top) return NaN; // [EN] ogon nie zdążył zgasnąć (1/(n ln² n))
            return s + tail * h + f(N) / 2 - (f(N + 0.5) - f(N - 0.5)) / 12;
        };
        var a = upTo(n0 + 200), b = upTo(n0 + 500);
        return Math.abs(a - b) <= 1e-8 * Math.abs(b) ? b : null;
    }
    /** wyrazy spoza rozkładu na czynniki: (P/Q)^(k·n²) i sin, tg, arctg z ułamka malejącego do 0 @param {any} ast @param {string} v @param {number} n0 @returns {any} */
    function special(ast, v, n0) {
        if (ast.k === 'pow' && hasV(ast.a, v) && hasV(ast.b, v)) return squareExponent(ast, v, n0);
        return ast.k === 'fn' && /^(sin|tan|atan)$/.test(ast.f) ? smallAngle(ast, v, n0) : null;
    }
    /** (P/Q)^(k·n²): pierwiastek n-tego stopnia zostawia (P/Q)^(k·n) @param {any} ast @param {string} v @param {number} n0 */
    function squareExponent(ast, v, n0) {
        var e = ratFn(ast.b, v), f = ratFn(ast.a, v);
        if (!e || !f || pDeg(e.d) !== 0 || pDeg(e.n) !== 2 || !isZero(e.n[0]) || !isZero(e.n[1]) || pDeg(f.n) !== pDeg(f.d)) return null;
        var k = div(e.n[2], e.d[0]), lc = div(pLead(f.n), pLead(f.d)), dg = pDeg(f.n);
        if (!isInt(k) || !eq(lc, ONE) || dg < 1) return null;
        var c = sub(div(f.n[dg - 1], pLead(f.n)), div(f.d[dg - 1], pLead(f.d))), g = mul(c, k); // [EN] n·(P/Q − 1) → c
        if (isZero(g)) return null;
        var bT = text(ast.a), A = text(ast), kv = eq(k, ONE) ? v : '(' + (eq(k, R(-1)) ? '−' : fmt(k)) + v + ')', conv = g.n < 0n, steps = [];
        var simp = '(' + bT + ')^' + kv, eT = eq(g, ONE) ? 'e' : 'e^(' + fmt(g) + ')', gT = eq(g, R(-1)) ? '1/e' : eT, rule = 'kryterium-cauchyego';
        steps.push({ label: 'Liczę pierwiastek n-tego stopnia z wyrazu', rule: rule, math: 'aₙ^(1/' + v + ') = (' + A + ')^(1/' + v + ') = ' + simp,
            why: 'Pierwiastek $n$-tego stopnia dzieli wykładnik przez $n$, więc z $n^{2}$ zostaje $n$.' });
        steps.push({ label: 'Liczę granicę pierwiastka', rule: rule,
            math: 'lim(' + v + '→∞) ' + (eq(k, ONE) ? '' : fmt(k) + ' · ') + v + ' · (' + bT + ' − 1) = ' + fmt(g) + '\nlim(' + v + '→∞) ' + simp + ' = ' + eT + (gT === eT ? '' : ' = ' + gT),
            why: 'To granica typu $1^{\\infty}$: wykładnik przy $e$ to granica iloczynu wykładnika i różnicy podstawy i $1$.' });
        checkRoot(ast, v, n0, Math.exp(toNum(g)));
        steps.push({ label: 'Porównuję granicę z 1', rule: rule, final: true,
            math: gT + ' ≈ ' + dec(Math.exp(toNum(g)), 4) + (conv ? ' < 1' : ' > 1') + ', więc szereg jest ' + (conv ? 'zbieżny' : 'rozbieżny'),
            why: conv ? 'Granica pierwiastka mniejsza od $1$: wyrazy maleją jak w zbieżnym szeregu geometrycznym.' : 'Granica pierwiastka większa od $1$: wyrazy rosną, więc nie dążą do zera.' });
        return { conv: conv, method: 'cauchy', name: 'Kryterium Cauchy’ego', steps: steps };
    }
    /** sin, tg, arctg z u(n) → 0⁺: ilorazowe z samym u(n) @param {any} ast @param {string} v @param {number} n0 */
    function smallAngle(ast, v, n0) {
        var u = ratFn(ast.a, v);
        if (!u || !u.n.length) return null;
        var p = pDeg(u.d) - pDeg(u.n), C0 = div(pLead(u.n), pLead(u.d));
        if (p < 1 || C0.n < 0n) return null;
        // [EN] wszystkie wyrazy dodatnie i poniżej π/2: sprawdzam każde n aż za ostatni pierwiastek licznika, mianownika i równania u = 1,57
        var far = Math.max(n0 + 400, rootBound(u.n), rootBound(u.d), rootBound(pAdd(u.n, pMul(u.d, [R(-157, 100)]))));
        if (far > MAX_SCAN) return null;
        for (var n = n0; n <= far; n++) { var x = toNum(pAt(u.n, R(n))) / toNum(pAt(u.d, R(n))); if (!(x > 0 && x < 1.57)) return null; }
        checkDecay(ast, v, n0, -p, 0);
        var uT = text(ast.a), A = text(ast), ref = invPow(v, p), conv = p > 1, steps = [];
        steps.push({ label: 'Porównuję z szeregiem 1/n^p', rule: 'kryterium-porownawcze',
            math: 'lim(' + v + '→∞) ' + A + '/(' + uT + ') = 1' + (uT === ref ? '' : '\nlim(' + v + '→∞) (' + uT + ')/(' + ref + ') = ' + fmt(C0)) + '\n0 < ' + fmt(C0) + ' < ∞, więc oba szeregi zachowują się tak samo',
            why: 'Dla małego kąta $u$ iloraz $\\frac{\\' + (ast.f === 'sin' ? 'sin' : ast.f === 'tan' ? 'operatorname{tg}' : 'operatorname{arctg}') + ' u}{u}$ dąży do $1$, a tu $' + 'u$ maleje do zera.' });
        steps.push({ label: 'Rozpoznaję szereg harmoniczny rzędu p', rule: 'szereg-p', final: true,
            math: 'Σ ' + ref + ':  p = ' + p + (conv ? ' > 1, zbieżny' : ' ≤ 1, rozbieżny'),
            why: 'Szereg $\\sum\\frac{1}{n^{p}}$ jest zbieżny dokładnie wtedy, gdy $p>1$.' });
        return { conv: conv, method: 'porownawcze', name: 'Kryteria porównawcze', steps: steps };
    }
    var MAX_SCAN = 20000; // shortcut: dalej nie szukam pierwiastków mianownika, tylko odmawiam
    /** żaden pierwiastek wielomianu nie leży dalej (oszacowanie Fujiwary) @param {Poly} p */
    function rootBound(p) {
        var n = pDeg(p), m = 0;
        for (var i = 0; i < n; i++) m = Math.max(m, Math.pow(Math.abs(toNum(div(p[i], p[n]))), 1 / (n - i)));
        return Math.ceil(2 * m);
    }
    /** czy jakiś mianownik zeruje się dla całkowitego n ≥ n0 (1/(n − 401)² w n = 401), także poza próbką z definedFrom @param {any} ast @param {string} v @param {number} n0 @returns {boolean} */
    function hasPole(ast, v, n0) {
        if (!ast || typeof ast !== 'object') return false;
        /** @param {number} n ujemny wykładnik, także zależny od n: ((n − 401)/(n + 1))^(−n²) */
        var negAt = function (n) { var o = {}; o[v] = n; return K.evalNum(ast.b, o) < 0; };
        var den = ast.k === 'div' ? ast.b : ast.k === 'pow' ? ast.a : null, f = den && hasV(den, v) ? ratFn(den, v) : null;
        if (f) {
            var far = rootBound(f.n);
            if (far > MAX_SCAN && (ast.k === 'div' || negAt(far))) return true;
            for (var n = n0; n <= far && far <= MAX_SCAN; n++) if (isZero(pAt(f.n, R(n))) && (ast.k === 'div' || negAt(n))) return true;
        }
        return hasPole(ast.a, v, n0) || hasPole(ast.b, v, n0);
    }
    /** @param {any} ast @param {string} v @param {number} n0 */
    function definedFrom(ast, v, n0) {
        for (var n = n0; n < n0 + 400; n++) { var x = termAt(ast, v, n); if (!isFinite(x)) return false; }
        return true;
    }

    /**
     * Wybór kryterium i kroki. Każda gałąź kończy się sprawdzeniem liczbowym na samym wyrazie (check*), inaczej NotSupported.
     * @param {any} ast @param {Sig} sig @param {number} n0
     * @returns {{ conv: boolean, kind?: string, undecided?: boolean, exact?: string | null, exactVal?: number | null, approx?: number | null, method: string, name: string, steps: any[] }}
     */
    function analyse(ast, sig, n0) {
        var v = sig.v, ld = lead(sig), steps = /** @type {any[]} */ ([]);
        var A = text(absAst(ast));
        var alt = sig.r < 0;
        // 1. Geometryczny: c·qⁿ
        if (!sig.s && !sig.t && !sig.root && !sig.l && !sig.alg && pDeg(sig.rf.n) === 0 && pDeg(sig.rf.d) === 0 && Math.abs(sig.r) !== 1) {
            return geometric(ast, sig, n0);
        }
        // 2. d'Alembert: n!, nⁿ, qⁿ z wielomianem
        if (!sig.root && (sig.s || sig.t || Math.abs(sig.r) !== 1)) return dAlembert(ast, sig, n0, A, alt);
        // 3. Cauchy: (P/Q)ⁿ
        if (sig.root) {
            var cz = cauchy(ast, sig, n0, A, alt);
            if (cz) return cz;
        }
        // 4. Część potęgowa C·n^d·(ln n)^l (z ewentualnym (−1)ⁿ)
        return powerLike(ast, sig, n0, A, alt, ld, steps);
    }

    /** @param {any} ast @param {Sig} sig @param {number} n0 */
    function geometric(ast, sig, n0) {
        var v = sig.v, q = sig.r, a0 = termAt(ast, v, n0), steps = [];
        var qR = sig.rR, aR = sig.Kr && qR ? mul(sig.Kr, mul(div(pLead(sig.rf.n), pLead(sig.rf.d)), powR(qR, n0))) : null;
        var qT = qR ? fmt(qR) : dec(q), aT = aR ? fmt(aR) : dec(a0);
        if (Math.abs(a0 - (aR ? toNum(aR) : a0)) > 1e-9 * Math.max(1, Math.abs(a0))) fail();
        steps.push({ label: 'Rozpoznaję szereg geometryczny', rule: 'szereg-geometryczny',
            math: 'pierwszy wyraz: ' + aT + '\nq = ' + qT,
            why: 'Każdy wyraz powstaje z poprzedniego przez pomnożenie przez tę samą liczbę $q=' + texNum(qT) + '$.' });
        if (Math.abs(q) >= 1) {
            steps.push({ label: 'Sprawdzam warunek konieczny', rule: 'szereg-warunek-konieczny',
                math: '|q| = ' + (qR ? fmt(qR.n < 0n ? neg(qR) : qR) : dec(Math.abs(q))) + ' ≥ 1, więc wyrazy nie dążą do 0',
                why: 'Przy $|q|\\ge 1$ wyrazy nie maleją do zera, a bez tego żaden szereg nie jest zbieżny.' });
            checkNotZero(ast, v, n0);
            return { conv: false, method: 'geometryczny', name: 'Szereg geometryczny', steps: steps };
        }
        var S = aR && qR ? div(aR, sub(ONE, qR)) : null, Sf = a0 / (1 - q);
        var ST = S ? fmt(S) : dec(Sf);
        steps.push({ label: 'Liczę sumę szeregu geometrycznego', rule: 'szereg-geometryczny',
            math: '|q| = ' + (qR ? fmt(qR.n < 0n ? neg(qR) : qR) : dec(Math.abs(q))) + ' < 1\nS = ' + aT + '/(1 − ' + (qR ? fmtP(qR) : qT) + ') = ' + ST
                + (S ? '\n' + sumText(v, n0, text(ast)) + ' = ' + ST : ''),
            why: 'Dla $|q|<1$ suma ma wzór $S=\\frac{a}{1-q}$, gdzie $a$ to pierwszy wyraz.' });
        var N = Math.min(2000, Math.max(20, Math.ceil(Math.log(1e-12 * (1 - Math.abs(q))) / Math.log(Math.abs(q)))));
        steps.push(partialSumStep(ast, v, n0, N, Sf, 'szereg-geometryczny'));
        return { conv: true, exact: ST, exactVal: Sf, method: 'geometryczny', name: 'Szereg geometryczny', steps: steps };
    }
    /** @param {Rat} r @param {number} k */
    function powR(r, k) { var o = ONE; for (var i = 0; i < Math.abs(k); i++) o = mul(o, r); return k < 0 ? div(ONE, o) : o; }
    /** @param {string} t */
    function texNum(t) { return t.replace(/−/g, '-').replace(/^(-?)(\d+)\/(\d+)$/, '$1\\frac{$2}{$3}').replace(',', '{,}'); }

    /** krok „Sprawdzam sumą częściową” + bezpiecznik @param {any} ast @param {string} v @param {number} n0 @param {number} N @param {number} S @param {string} rule */
    function partialSumStep(ast, v, n0, N, S, rule) {
        var sN = 0, s2 = 0, show = 0, Nshow = Math.min(N, 30);
        for (var n = n0; n <= 4 * N; n++) { var x = termAt(ast, v, n); if (n <= N) sN += x; if (n <= Nshow) show += x; s2 += x; }
        var err1 = Math.abs(S - sN), err2 = Math.abs(S - s2), tol = 1e-9 * Math.max(1, Math.abs(S));
        if (!(err2 <= tol || err2 < err1 * 0.6)) fail(); // [EN] S_4N bliżej S niż S_N: suma częściowa naprawdę dąży do wyniku
        if (err2 > 1e-3 * Math.max(1, Math.abs(S))) fail();
        return { label: 'Sprawdzam sumą częściową', rule: rule,
            math: 'Σ(' + v + '=' + n0 + '..' + Nshow + ') ' + text(ast) + ' ≈ ' + dec(show, 8),
            why: 'Suma pierwszych wyrazów policzona wprost wychodzi prawie taka sama jak wzór, więc wynik się zgadza.' };
    }
    /** bezpiecznik: |aₙ| nie dąży do 0 @param {any} ast @param {string} v @param {number} n0 */
    function checkNotZero(ast, v, n0) {
        var a1 = Math.abs(termAt(ast, v, n0 + 1e4)), a2 = Math.abs(termAt(ast, v, n0 + 1e6));
        if (!(a2 > 1e-3 && a2 >= 0.5 * a1) && !(evalLog(ast, v, n0 + 1e6).l > 5)) fail();
    }

    // ── d'Alembert ──
    /** @param {any} ast @param {Sig} sig @param {number} n0 @param {string} A @param {boolean} alt */
    function dAlembert(ast, sig, n0, A, alt) {
        var v = sig.v, steps = [], absA = absAst(ast), n1 = '(' + v + ' + 1)';
        var T = sig.s + sig.t, q = Math.abs(sig.r);
        var L = T > 0 ? Infinity : T < 0 ? 0 : q * Math.exp(sig.t);
        // [EN] iloraz po skróceniu: czynniki osobno
        var parts = [];
        if (q !== 1) parts.push(rText(sig));
        var pw = sig.s + sig.t;
        if (pw === 1) parts.push(n1.slice(1, -1) === v + ' + 1' ? v + ' + 1' : n1);
        else if (pw > 1) parts.push(n1 + '^' + pw);
        else if (pw === -1) parts.push('1/' + n1);
        else if (pw < -1) parts.push('1/' + n1 + '^' + (-pw));
        if (sig.t) parts.push((sig.t < 0 ? '(' + v + '/' + n1 + ')' : '(' + n1 + '/' + v + ')') + '^' + (Math.abs(sig.t) === 1 ? v : '(' + Math.abs(sig.t) + v + ')'));
        if (sig.pAst.length) {
            var P = sig.pAst.reduce(function (acc, x) { return acc ? { k: 'mul', a: acc, b: x } : x; }, null);
            var sb = {}; sb[v] = v + ' + 1';
            var inv = P.k === 'pow' && P.b.k === 'num' && P.b.v.n < 0n ? (eq(P.b.v, R(-1)) ? P.a : { k: 'pow', a: P.a, b: { k: 'num', v: neg(P.b.v) } }) : null;
            parts.push(inv ? (inv.k === 'var' ? v : '(' + text(inv) + ')') + '/(' + text(inv, sb) + ')' : '(' + text(P, sb) + ')/(' + text(P) + ')');
        }
        if (!parts.length) parts.push('1');
        if (parts.length > 1 && /^[\d\/]+$/.test(parts[0]) && /^1\//.test(parts[1]) && parts[0].indexOf('/') < 0) parts.splice(0, 2, parts[0] + parts[1].slice(1)); // [EN] 2 · 1/(n + 1) → 2/(n + 1)
        var prod = parts.map(function (p, i) { return parts.length > 1 && /[+−]/.test(p) && !/^\(.*\)(\^.*)?$/.test(p) && !/^1\//.test(p) ? '(' + p + ')' : p; }).join(' · ');
        var sbN = {}; sbN[v] = v + ' + 1';
        steps.push({ label: 'Liczę iloraz kolejnych wyrazów', rule: 'kryterium-dalemberta',
            math: (alt ? '|aₙ₊₁|/|aₙ|' : 'aₙ₊₁/aₙ') + ' = (' + text(absA, sbN) + ')/(' + A + ') = ' + prod,
            why: alt ? 'Wyraz zmienia znak, więc biorę wartości bezwzględne i badam zbieżność bezwzględną.' : 'Silnie i potęgi z $n$ w wykładniku dobrze się skracają w ilorazie sąsiednich wyrazów.' });
        var LT = L === Infinity ? '∞' : L === 0 ? '0' : limText(q, sig.rR, sig.t, sig.rE);
        steps.push({ label: 'Liczę granicę ilorazu', rule: 'kryterium-dalemberta',
            math: 'lim(' + v + '→∞) ' + prod + ' = ' + LT + (L > 0 && L < Infinity && !toRat(L) ? ' ≈ ' + dec(L, 4) : ''),
            why: sig.t ? 'Czynnik $\\left(\\frac{n}{n+1}\\right)^{n}$ dąży do $\\frac{1}{e}$, a ułamki z $n$ tego samego stopnia do $1$.' : 'Ułamki z $n$ tego samego stopnia w liczniku i mianowniku dążą do $1$.' });
        checkRatio(ast, v, n0, L);
        if (Math.abs(L - 1) < 1e-9) {
            steps.push({ label: 'Kryterium d’Alemberta nie rozstrzyga', rule: 'kryterium-dalemberta', math: 'g = 1', why: 'Przy granicy równej $1$ kryterium nie daje odpowiedzi, potrzebne jest inne narzędzie.' });
            return { conv: false, undecided: true, method: 'dalembert', name: 'Kryterium d’Alemberta', steps: steps };
        }
        var conv = L < 1;
        steps.push({ label: 'Porównuję granicę z 1', rule: 'kryterium-dalemberta',
            math: LT + (conv ? ' < 1' : ' > 1') + ', więc szereg jest ' + (conv ? (alt ? 'zbieżny bezwzględnie' : 'zbieżny') : 'rozbieżny'), final: true,
            why: conv ? 'Granica ilorazu mniejsza od $1$ oznacza, że wyrazy maleją szybciej niż w zbieżnym szeregu geometrycznym.' : 'Granica ilorazu większa od $1$ oznacza, że wyrazy rosną i nie dążą do zera.' });
        var approx = conv ? fastSum(ast, v, n0) : null;
        return { conv: conv, kind: conv && alt ? 'bezwzględnie' : '', approx: approx, method: 'dalembert', name: 'Kryterium d’Alemberta', steps: steps };
    }
    /** |q| z qⁿ: ułamek, potęga e albo przybliżenie @param {Sig} sig */
    function rText(sig) {
        var q = Math.abs(sig.r);
        if (sig.rR) return fmt(sig.rR.n < 0n ? neg(sig.rR) : sig.rR);
        if (sig.rE && Math.abs(q - Math.exp(sig.rE)) < 1e-12 * q) return sig.rE === 1 ? 'e' : sig.rE === -1 ? '1/e' : 'e^(' + sig.rE + ')';
        return dec(q);
    }
    /** granica q·e^t jako tekst @param {number} q @param {Rat | null} qR @param {number} t @param {number} rE */
    function limText(q, qR, t, rE) {
        var e = t + rE; // [EN] e z qⁿ = eⁿ i e z (n/(n+1))ⁿ
        var rest = qR ? (qR.n < 0n ? neg(qR) : qR) : null;
        if (rE && !qR) rest = toRat(q / Math.exp(rE));
        if (!rest) return dec(q * Math.exp(t), 6);
        var et = e === 0 ? '' : Math.abs(e) === 1 ? 'e' : 'e^' + Math.abs(e);
        if (!et) return fmt(rest);
        if (e > 0) return eq(rest, ONE) ? et : rest.d === 1n ? fmt(rest) + et : fmt(R(rest.n)) + et + '/' + rest.d;
        return fmt(R(rest.n)) + '/' + (rest.d === 1n ? et : rest.d + et);
    }
    /** bezpiecznik: iloraz przy dużym n zgodny z granicą @param {any} ast @param {string} v @param {number} n0 @param {number} L */
    function checkRatio(ast, v, n0, L) {
        var N = n0 + 20000, lr = evalLog(ast, v, N + 1).l - evalLog(ast, v, N).l, r = Math.exp(lr);
        if (L === Infinity ? r < 50 : L === 0 ? r > 0.01 : Math.abs(r - L) > 2e-3 * Math.max(1, L)) fail();
    }
    /**
     * suma szeregu, którego wyrazy maleją geometrycznie; kończę, gdy oszacowany ogon |aₙ|·r/(1 − r) (r = największy z ostatnich ilorazów)
     * cztery razy z rzędu nie zmienia sumy. Pojedynczy zerowy wyraz ((n − 7)²/n⁴) niczego nie kończy, próg jest względny (małe sumy)
     * @param {any} ast @param {string} v @param {number} n0
     */
    function fastSum(ast, v, n0) {
        var s = 0, prev = 0, quiet = 0, ratios = /** @type {number[]} */ ([]);
        for (var n = n0; n < n0 + 5000; n++) {
            var x = termAt(ast, v, n), ax = Math.abs(x);
            if (!isFinite(x)) return null;
            s += x;
            if (ax === 0) { if (prev === 0 || ratios.length < 6) continue; } else { if (prev) ratios.push(ax / prev); prev = ax; }
            if (ratios.length > 6) ratios.shift();
            var r = Math.max.apply(null, ratios);
            quiet = ratios.length === 6 && r < 1 && s !== 0 && ax * r / (1 - r) < 1e-15 * Math.abs(s) ? quiet + 1 : 0;
            if (quiet >= 4) return s;
        }
        return null;
    }

    // ── Cauchy ──
    /** @param {any} ast @param {Sig} sig @param {number} n0 @param {string} A @param {boolean} alt */
    function cauchy(ast, sig, n0, A, alt) {
        if (sig.s || sig.t) fail();
        var v = sig.v, root = /** @type {{ base: any, rf: RatFn, alpha: number }} */ (sig.root), f = root.rf;
        var dN = pDeg(f.n), dD = pDeg(f.d), lc = div(pLead(f.n), pLead(f.d));
        if (toNum(lc) <= 0) fail();
        var Lb = dN > dD ? Infinity : dN < dD ? 0 : toNum(lc);
        var q = Math.abs(sig.r), al = root.alpha;
        var L = (Lb === Infinity ? (al > 0 ? Infinity : 0) : Lb === 0 ? (al > 0 ? 0 : Infinity) : Math.pow(Lb, al)) * q;
        // [EN] granica skończona dodatnia: dokładnie |q| · lc^α, gdy q jest ułamkiem (49ⁿ · (n/(49n + 1))ⁿ → dokładnie 1, a nie 0,99999…)
        var LR = Lb > 0 && Lb < Infinity && sig.rR ? mul(sig.rR.n < 0n ? neg(sig.rR) : sig.rR, powR(lc, al)) : null;
        if (!LR && L > 0 && L < Infinity && Math.abs(L - 1) < 1e-9) fail(); // [EN] granica ≈ 1 bez dokładnego zapisu: nie zgaduję
        var one = !!LR && eq(LR, ONE);
        var baseT = text(root.base), steps = [];
        var simp = (q !== 1 ? rText(sig) + ' · ' : '') + (al === 1 ? baseT : '(' + baseT + ')^' + al);
        var otherT = sig.pAst.length || Math.abs(sig.K) !== 1;
        steps.push({ label: 'Liczę pierwiastek n-tego stopnia z wyrazu', rule: 'kryterium-cauchyego',
            math: (alt ? '|aₙ|' : 'aₙ') + '^(1/' + v + ') = (' + A + ')^(1/' + v + ')' + (otherT ? '' : ' = ' + simp),
            why: 'Cały wyraz jest potęgą o wykładniku $n$, więc pierwiastek $n$-tego stopnia ją znosi.' });
        var Lv = LR ? toNum(LR) : L;
        var LT = Lv === Infinity ? '∞' : Lv === 0 ? '0' : LR ? fmt(LR) : numText(Lv);
        steps.push({ label: 'Liczę granicę pierwiastka', rule: 'kryterium-cauchyego',
            math: 'lim(' + v + '→∞) ' + simp + ' = ' + LT,
            why: otherT ? 'Czynniki bez wykładnika $n$ pod pierwiastkiem $n$-tego stopnia dążą do $1$.' : 'Licznik i mianownik mają ten sam stopień, więc granica to iloraz współczynników przy najwyższych potęgach.' });
        checkRoot(ast, v, n0, Lv);
        if (!one) {
            var conv = Lv < 1;
            steps.push({ label: 'Porównuję granicę z 1', rule: 'kryterium-cauchyego',
                math: LT + (conv ? ' < 1' : ' > 1') + ', więc szereg jest ' + (conv ? (alt ? 'zbieżny bezwzględnie' : 'zbieżny') : 'rozbieżny'), final: true,
                why: conv ? 'Granica pierwiastka mniejsza od $1$: wyrazy maleją jak w zbieżnym szeregu geometrycznym.' : 'Granica pierwiastka większa od $1$: wyrazy rosną, więc nie dążą do zera.' });
            return { conv: conv, kind: conv && alt ? 'bezwzględnie' : '', method: 'cauchy', name: 'Kryterium Cauchy’ego', steps: steps };
        }
        // [EN] g = 1: Cauchy nie rozstrzyga; (P/Q)^(αn) → e^(α·c) staje się stałą, dalej kryteria potęgowe
        steps.push({ label: 'Kryterium Cauchy’ego nie rozstrzyga', rule: 'kryterium-cauchyego', math: 'g = 1',
            why: 'Przy granicy równej $1$ kryterium nie daje odpowiedzi, sprawdzam więc, do czego dąży sam wyraz.' });
        var p1 = div(f.n[dN - 1] || ZERO, pLead(f.n)), q1 = div(f.d[dD - 1] || ZERO, pLead(f.d)), c = mul(sub(p1, q1), R(al));
        var ec = Math.exp(toNum(c));
        var ecT = isZero(c) ? '1' : eq(c, ONE) ? 'e' : eq(c, R(-1)) ? '1/e' : 'e^(' + fmt(c) + ')';
        var sb2 = /** @type {Sig} */ (Object.assign({}, sig, { root: null, K: sig.K * ec, eT: isZero(c) ? '' : ecT, r: sig.r < 0 ? -1 : 1, rR: sig.r < 0 ? R(-1) : ONE }));
        var ld = lead(sb2);
        steps.push({ label: 'Liczę granicę potęgi', rule: 'e',
            math: 'lim(' + v + '→∞) ' + (q !== 1 ? rText(sig) + '^' + v + ' · ' : '') + (al === 1 ? '(' + baseT + ')^' + v : '(' + baseT + ')^(' + al + v + ')') + ' = ' + ecT,
            why: 'To granica typu $1^{\\infty}$, która prowadzi do liczby $e$ w odpowiedniej potędze.' });
        return powerLike(ast, sb2, n0, A, alt, ld, steps);
    }
    /** @param {any} ast @param {string} v @param {number} n0 @param {number} L */
    function checkRoot(ast, v, n0, L) {
        var N = n0 + 20000, r = Math.exp(evalLog(ast, v, N).l / N);
        if (L === Infinity ? r < 50 : L === 0 ? r > 0.05 : Math.abs(r - L) > 5e-3 * Math.max(1, L)) fail();
    }

    // ── Część potęgowa: warunek konieczny, teleskopowy, p-szereg, porównawcze, całkowe, Leibniz ──
    /** @param {any} ast @param {Sig} sig @param {number} n0 @param {string} A @param {boolean} alt @param {{ d: number, C: number, Cr: Rat | null }} ld @param {any[]} steps */
    function powerLike(ast, sig, n0, A, alt, ld, steps) {
        if (sig.s || sig.t || Math.abs(sig.r) !== 1) fail();
        var v = sig.v, d = ld.d, l = sig.l;
        var toZero = d < 0 || (d === 0 && l < 0);
        var name = alt ? 'Kryterium Leibniza' : 'Kryteria porównawcze';
        if (!toZero) { // [EN] warunek konieczny
            var crA = ld.Cr && alt && ld.Cr.n < 0n ? neg(ld.Cr) : ld.Cr;
            var lim = d > 0 || l > 0 ? '∞' : crA ? (sig.eT ? (eq(crA, ONE) ? sig.eT : fmt(crA) + ' · ' + sig.eT) : fmt(crA)) : numText(alt ? Math.abs(ld.C) : ld.C);
            steps.push({ label: 'Sprawdzam warunek konieczny', rule: 'szereg-warunek-konieczny',
                math: 'lim(' + v + '→∞) ' + (alt ? A : text(ast)) + ' = ' + lim + (alt ? '\n|aₙ| nie dąży do 0, więc aₙ nie dąży do 0' : ' ≠ 0'), final: true,
                why: 'Wyrazy szeregu zbieżnego muszą dążyć do zera, a tu tak nie jest, więc szereg jest rozbieżny.' });
            checkNotZero(ast, v, n0);
            return { conv: false, method: 'warunek', name: 'Warunek konieczny', steps: steps };
        }
        if (!alt && !l && !sig.alg && sig.root == null && steps.length === 0) { // [EN] teleskopowy: c/((n − ρ₁)(n − ρ₂)), ρ₁ − ρ₂ ∈ ℤ
            var tel = telescoping(ast, sig, n0);
            if (tel) return tel;
        }
        var absConv = absPower(ast, sig, n0, A, alt, ld, steps);
        if (!alt || absConv) {
            return { conv: absConv, kind: alt && absConv ? 'bezwzględnie' : '', method: alt ? 'leibniz' : 'porownawcze', name: alt ? 'Zbieżność bezwzględna' : name, steps: steps };
        }
        // [EN] Leibniz: |aₙ| maleje do 0
        var m = monotoneFrom(ast, v, n0);
        steps.push({ label: 'Sprawdzam warunki Leibniza', rule: 'kryterium-leibniza',
            math: '|aₙ| = ' + A + ' > 0\n|aₙ| maleje' + (m > n0 ? ' dla ' + v + ' ≥ ' + m : '') + '\nlim(' + v + '→∞) ' + A + ' = 0',
            why: 'Wyrazy mają naprzemienne znaki, a ich wartości bezwzględne maleją do zera, więc szereg jest zbieżny.' });
        steps.push({ label: 'Rozróżniam zbieżność warunkową', rule: 'kryterium-leibniza',
            math: 'szereg z |aₙ| jest rozbieżny, a sam szereg zbieżny, więc jest zbieżny warunkowo', final: true,
            why: 'Zbieżność bez wartości bezwzględnej przy rozbieżnym szeregu modułów to właśnie zbieżność warunkowa.' });
        return { conv: true, kind: 'warunkowo', method: 'leibniz', name: name, steps: steps };
    }
    /** od którego n wartości |aₙ| maleją (sprawdzone na 3000 wyrazach i daleko) @param {any} ast @param {string} v @param {number} n0 */
    function monotoneFrom(ast, v, n0) {
        var start = n0, prev = Infinity;
        for (var n = n0; n < n0 + 3000; n++) {
            var x = evalLog(ast, v, n).l;
            if (!(x < prev)) start = n;
            prev = x;
        }
        if (start > n0 + 100) fail();
        for (var k = 1e4; k <= 1e7; k *= 10) if (!(evalLog(ast, v, k + 1).l < evalLog(ast, v, k).l)) fail();
        return start;
    }
    /** zbieżność szeregu |aₙ| ~ C·n^d·(ln n)^l @returns {boolean} */
    function absPower(/** @type {any} */ ast, /** @type {Sig} */ sig, /** @type {number} */ n0, /** @type {string} */ A, /** @type {boolean} */ alt, /** @type {any} */ ld, /** @type {any[]} */ steps) {
        var v = sig.v, d = ld.d, l = sig.l, p = -d, bT = alt ? A : text(ast);
        checkDecay(ast, v, n0, d, l);
        var pre = alt ? 'Szereg z wartości bezwzględnych: ' : '', which = alt ? 'szereg z |aₙ|' : 'szereg';
        if (!l && isMonomial(sig) && !sig.root) { // [EN] wprost p-szereg
            var conv = p > 1;
            steps.push({ label: 'Rozpoznaję szereg harmoniczny rzędu p', rule: 'szereg-p',
                math: pre + bT + ((alt ? Math.abs(ld.C) : ld.C) === 1 ? '' : ' = ' + numText(alt ? Math.abs(ld.C) : ld.C) + ' · ' + invPow(v, p)) + '\np = ' + fmtDeg(p) + (conv ? ' > 1' : ' ≤ 1') + ', więc ' + which + ' jest ' + (conv ? 'zbieżny' : 'rozbieżny'), final: !alt || conv,
                why: 'Szereg $\\sum\\frac{1}{n^{p}}$ jest zbieżny dokładnie wtedy, gdy $p>1$.' });
            return conv;
        }
        if (!l) { // [EN] ilorazowe z 1/n^p
            var CT = ld.Cr ? fmt(alt && ld.Cr.n < 0n ? neg(ld.Cr) : ld.Cr) : numText(alt ? Math.abs(ld.C) : ld.C), minus = !alt && ld.C < 0;
            var conv2 = p > 1;
            steps.push({ label: 'Porównuję z szeregiem 1/n^p', rule: 'kryterium-porownawcze',
                math: pre + 'lim(' + v + '→∞) (' + bT + ') · ' + v + (p === 1 ? '' : '^' + par(fmtDeg(p))) + ' = ' + CT + (minus ? '\ngranica jest skończona i różna od zera, więc oba szeregi zachowują się tak samo' : '\n0 < ' + CT + ' < ∞, więc oba szeregi zachowują się tak samo'),
                why: minus ? 'Wyrazy są od pewnego miejsca ujemne; minus przed szeregiem nie zmienia tego, czy jest zbieżny.' : 'Iloraz wyrazów dąży do liczby dodatniej, więc oba szeregi są jednocześnie zbieżne albo rozbieżne.' });
            steps.push({ label: 'Rozpoznaję szereg harmoniczny rzędu p', rule: 'szereg-p',
                math: 'Σ ' + invPow(v, p) + ':  p = ' + fmtDeg(p) + (conv2 ? ' > 1, zbieżny' : ' ≤ 1, rozbieżny'), final: !alt || conv2,
                why: 'Szereg $\\sum\\frac{1}{n^{p}}$ jest zbieżny dokładnie wtedy, gdy $p>1$.' });
            return conv2;
        }
        if (Math.abs(d + 1) < 1e-12) { // [EN] całkowe: (ln n)^l / n
            var qq = -l, mono = isMonomial(sig), x = 'x';
            var fx = '1/(' + x + (qq === 1 ? ' ln(x)' : ' ln(x)^' + qq) + ')';
            if (qq < 0) fx = 'ln(x)' + (qq === -1 ? '' : '^' + (-qq)) + '/' + x;
            var C1 = alt ? Math.abs(ld.C) : ld.C;
            if (!mono || Math.abs(C1 - 1) > 1e-12) {
                steps.push({ label: 'Porównuję z prostszym szeregiem', rule: 'kryterium-porownawcze',
                    math: pre + 'lim(' + v + '→∞) (' + bT + ') / (' + fx.replace(/x/g, v) + ') = ' + numText(C1),
                    why: 'Iloraz dąży do liczby różnej od zera, więc wystarczy zbadać prostszy szereg.' });
            }
            var a = Math.max(n0, qq < 0 ? 3 : 2), conv3 = qq > 1;
            /** @param {string} u */
            var F = function (u) {
                if (qq === 1) return 'ln(ln(' + u + '))';
                if (qq > 1) return qq === 2 ? '1/ln(' + u + ')' : '1/(' + (qq - 1) + ' · ln(' + u + ')^' + (qq - 1) + ')';
                return 'ln(' + u + ')^' + (1 - qq) + '/' + (1 - qq);
            };
            var integ = conv3 ? F(String(a)) + ' − ' + F('t') : F('t') + ' − ' + F(String(a));
            var limI = conv3 ? 'lim(t→∞) (' + integ + ') = ' + F(String(a)) : 'lim(t→∞) ' + F('t') + ' = ∞';
            steps.push({ label: 'Stosuję kryterium całkowe', rule: 'kryterium-calkowe',
                math: 'f(x) = ' + fx + ' jest dodatnia i malejąca dla x ≥ ' + Math.max(a, qq < 0 ? 3 : a) + '\n∫(' + a + '→t) ' + fx + ' dx = ' + integ,
                why: 'Szereg i całka niewłaściwa z tej samej dodatniej, malejącej funkcji są jednocześnie zbieżne albo rozbieżne.' });
            steps.push({ label: 'Liczę całkę niewłaściwą', rule: 'kryterium-calkowe',
                math: limI + '\ncałka jest ' + (conv3 ? 'zbieżna' : 'rozbieżna') + ', więc ' + which + ' jest ' + (conv3 ? 'zbieżny' : 'rozbieżny'), final: !alt || conv3,
                why: conv3 ? 'Górna granica całki przy $t\\to\\infty$ daje skończoną wartość.' : 'Wartość całki rośnie bez ograniczenia, gdy $t\\to\\infty$.' });
            return conv3;
        }
        // [EN] logarytm przy n^d, d ≠ −1: porównanie z 1/n^p′
        var conv4 = p > 1, pp = conv4 ? (1 + p) / 2 : 1;
        var ppT = fmtDeg(pp);
        steps.push({ label: conv4 ? 'Porównuję z szeregiem zbieżnym' : 'Porównuję z szeregiem harmonicznym', rule: 'kryterium-porownawcze',
            math: pre + 'lim(' + v + '→∞) (' + bT + ') · ' + v + (pp === 1 ? '' : '^' + par(ppT)) + ' = ' + (conv4 ? '0' : '∞') + '\nΣ ' + invPow(v, pp) + ' jest ' + (conv4 ? 'zbieżny (p = ' + ppT + ' > 1)' : 'rozbieżny'), final: !alt || conv4,
            why: conv4 ? 'Wyrazy maleją szybciej niż w zbieżnym szeregu $\\sum\\frac{1}{n^{p}}$ z $p>1$, więc szereg jest zbieżny.' : 'Wyrazy maleją wolniej niż w rozbieżnym szeregu harmonicznym, więc szereg jest rozbieżny.' });
        return conv4;
    }
    /** @param {string} t */
    function par(t) { return /^\d+$/.test(t) ? t : '(' + t + ')'; }
    /** bezpiecznik: |aₙ| spada jak n^d (ln n)^l @param {any} ast @param {string} v @param {number} n0 @param {number} d @param {number} l */
    function checkDecay(ast, v, n0, d, l) {
        var N = Math.max(n0, 1) * 1e5, a1 = evalLog(ast, v, N).l, a2 = evalLog(ast, v, 2 * N).l;
        var want = d * Math.log(2) + l * Math.log(Math.log(2 * N) / Math.log(N));
        if (!isFinite(a1) || !isFinite(a2) || Math.abs(a2 - a1 - want) > 2e-2) fail();
    }

    /** szereg teleskopowy c/(a(n − ρ₁)(n − ρ₂)) @param {any} ast @param {Sig} sig @param {number} n0 */
    function telescoping(ast, sig, n0) {
        var f = sig.rf, v = sig.v;
        if (pDeg(f.n) !== 0 || pDeg(f.d) !== 2 || !sig.Kr) return null;
        var a = f.d[2], b = f.d[1] || ZERO, c = f.d[0] || ZERO;
        var disc = sub(mul(b, b), mul(R(4), mul(a, c)));
        var sq = K.sqrtExact ? K.sqrtExact(disc) : null;
        if (!sq || disc.n <= 0n) return null;
        var r1 = div(add(neg(b), sq), mul(R(2), a)), r2 = div(sub(neg(b), sq), mul(R(2), a)); // [EN] r1 > r2
        var kk = sub(r1, r2);
        if (!isInt(kk) || kk.n > 6n) return null;
        var k = Number(kk.n);
        if (toNum(r1) >= n0) return null; // [EN] mianownik zeruje się w zakresie
        var cst = mul(sig.Kr, div(f.n[0], a)); // [EN] aₙ = cst/((n − r1)(n − r2))
        var Acoef = div(cst, kk);
        var D = R(lcm(r1.d, r2.d)), Dc = Acoef;
        // [EN] 1/(n − ρ) = D/(Dn − Dρ): A·D·(1/(Dn − Dρ₁) − 1/(Dn − Dρ₂))
        var lin = function (/** @type {Rat} */ rho, /** @type {string} */ x) {
            var cn = D, c0 = neg(mul(D, rho));
            var t = (eq(cn, ONE) ? '' : fmt(cn)) + x;
            return isZero(c0) ? t : t + (c0.n < 0n ? ' − ' + fmt(neg(c0)) : ' + ' + fmt(c0));
        };
        var coef = mul(Dc, D);
        var inner = '1/' + par2(lin(r1, v)) + ' − 1/' + par2(lin(r2, v));
        var split = eq(coef, ONE) ? inner : fmt(coef) + ' · (' + inner + ')';
        var w = function (/** @type {number} */ m) { return div(ONE, sub(mul(D, R(m)), mul(D, r2))); }; // [EN] wₘ = 1/(Dm − Dρ₂), wyraz = coef · (wₙ₋ₖ − wₙ)
        var firsts = [], S = ZERO;
        for (var mm = n0 - k; mm <= n0 - 1; mm++) { firsts.push(w(mm)); S = add(S, w(mm)); }
        var total = mul(coef, S);
        var steps = [];
        steps.push({ label: 'Rozkładam wyraz na ułamki proste', rule: 'szereg-teleskopowy',
            math: text(ast) + ' = ' + split,
            why: 'Mianownik jest iloczynem dwóch czynników liniowych, więc wyraz to różnica dwóch prostszych ułamków.' });
        var lastN = [];
        for (var j = k - 1; j >= 0; j--) lastN.push('1/' + par2(lin(add(r2, R(j)), 'N')));
        var firstT = firsts.map(function (x) { return fmt(mul(x, ONE)); });
        var bracket = firstT.join(' + ') + ' − ' + lastN.join(' − ');
        steps.push({ label: 'Skracam sumę częściową', rule: 'szereg-teleskopowy',
            math: 'S_N = ' + (eq(coef, ONE) ? bracket : fmt(coef) + ' · (' + bracket + ')'),
            why: 'W sumie częściowej każdy ułamek odejmowany wraca dalej z plusem, więc zostają tylko wyrazy z brzegów.' });
        var sumT = firstT.length > 1 ? '(' + firstT.join(' + ') + ')' : firstT[0];
        steps.push({ label: 'Przechodzę do granicy N → ∞', rule: 'szereg-teleskopowy',
            math: 'lim(N→∞) S_N = ' + (eq(coef, ONE) && firstT.length === 1 ? '' : (eq(coef, ONE) ? sumT : fmt(coef) + ' · ' + sumT) + ' = ') + fmt(total) + '\n' + sumText(v, n0, text(ast)) + ' = ' + fmt(total),
            why: 'Ułamki z $N$ w mianowniku dążą do zera, więc suma to liczba z pierwszych wyrazów.' });
        steps.push(partialSumStep(ast, v, n0, 2000, toNum(total), 'szereg-teleskopowy'));
        return { conv: true, exact: fmt(total), exactVal: toNum(total), method: 'teleskopowy', name: 'Szereg teleskopowy', steps: steps };
    }
    /** @param {string} t */
    function par2(t) { return /[ +−]/.test(t) ? '(' + t + ')' : t; }
    /** @param {bigint} a @param {bigint} b */
    function lcm(a, b) { var x = a, y = b; while (y) { var t = x % y; x = y; y = t; } return a / x * b; }

    // ── Wielomian Taylora ──
    var SUPS = '⁰¹²³⁴⁵⁶⁷⁸⁹';
    /** f, f′, f″, f‴, f⁽⁴⁾ … (g, gdy rozwijam funkcję zmiennej podstawionej u) @param {number} k @param {boolean} isSub */
    function fName(k, isSub) { var f = isSub ? 'g' : 'f'; return k < 4 ? f + ['', '′', '″', '‴'][k] : f + '⁽' + String(k).replace(/\d/g, function (dg) { return SUPS[+dg]; }) + '⁾'; }
    /** @param {string} msg */
    function refuse(msg) { return { value: null, text: msg, error: msg, kind: 'steps' }; }
    /** zmienna tylko w jednej potędze xᵏ (k ≥ 2): f(x) = g(xᵏ) → g ze zmienną u @param {any} ast @param {string} x @returns {{ ast: any, k: number } | null} */
    function powerInside(ast, x) {
        var k = 0, good = true;
        /** @param {any} a @returns {any} */
        var go = function (a) {
            if (!a || typeof a !== 'object' || !hasV(a, x)) return a;
            if (a.k === 'pow' && a.a.k === 'var' && a.b.k === 'num' && isInt(a.b.v) && a.b.v.n > 1n && a.b.v.n <= 10n && (!k || k === Number(a.b.v.n))) { k = Number(a.b.v.n); return { k: 'var', v: 'u' }; }
            if (a.k === 'var') { good = false; return a; }
            var o = Object.assign({}, a);
            if (a.a) o.a = go(a.a);
            if (a.b) o.b = go(a.b);
            return o;
        };
        var out = go(ast), r = good && k ? ratFn(out, 'u') : null;
        return good && k && !(r && pDeg(r.d) === 0) ? { ast: out, k: k } : null; // [EN] wielomian zostaje zwykłą drogą
    }
    /** @typedef {{ r: Rat | null, b: string, f: number }} Coef */
    /** @typedef {{ coefs: Coef[], build: (b: any) => void }} Expansion współczynniki i kroki, które do nich prowadzą */
    /** arctg(x) w 0: pochodna to suma szeregu geometrycznego, całkuję wyraz po wyrazie @param {string} x @param {number} n @returns {Expansion} */
    function arctanExpansion(x, n) {
        var coefs = /** @type {Coef[]} */ ([]), geo = /** @type {Coef[]} */ ([]);
        for (var i = 0; i <= n; i++) {
            var c = i % 2 ? R((i - 1) % 4 ? -1 : 1, i) : ZERO;
            coefs.push({ r: c, b: '', f: toNum(c) });
            if (i) { var gc = mul(c, R(i)); geo.push({ r: gc, b: '', f: toNum(gc) }); }
        }
        return { coefs: coefs, build: function (b) {
            var gT = polyText(geo, x);
            b.krok({ etap: 0, co: 'Liczę pochodną', po: { zapis: '(arctg(' + x + '))′ = 1/(1 + ' + x + '^2)' }, relacja: ':', reguła: 'tablica-pochodnych',
                dlaczego: 'Kolejne pochodne arcusa szybko się rozrastają, ale pierwsza jest sumą prostego szeregu geometrycznego.' });
            b.krok({ etap: 1, co: 'Rozwijam pochodną w szereg geometryczny', po: { zapis: '1/(1 + ' + x + '^2) ≈ ' + gT }, relacja: ':', reguła: 'szereg-geometryczny',
                dlaczego: 'To suma szeregu geometrycznego $\\frac{1}{1-q}$ z ilorazem $q=-' + x + '^{2}$, dla $|' + x + '|<1$.' });
            b.krok({ etap: 1, co: 'Całkuję wyraz po wyrazie', po: { zapis: '∫ (' + gT + ') d' + x + ' = ' + polyText(coefs, x) + ' + C\narctg(0) = 0, więc C = 0' }, relacja: ':', reguła: 'calka-potegi',
                dlaczego: 'Całka z pochodnej oddaje funkcję, a stałą wyznacza wartość w punkcie $0$.' });
        } };
    }
    /** pochodne w punkcie i silnie; string = powód odmowy @param {any} ast @param {string} x @param {number} x0 @param {string} x0T @param {number} n @param {boolean} isSub @returns {Expansion | string} */
    function derivativeExpansion(ast, x, x0, x0T, n, isSub) {
        var e0 = C.fromAst(ast);
        var env = function (/** @type {number} */ t) { var o = {}; o[x] = t; return o; };
        var ders = [e0], vals = [];
        C.setVar(x);
        for (var k = 0; k <= n + 1; k++) {
            if (k > 0) ders.push(C.dExpr(ders[k - 1], x, []));
            if (C.show(ders[k]).length > 400) fail();
            if (k <= n) {
                var val = C.evalExpr(ders[k], env(x0));
                if (!isFinite(val)) return k ? 'Brak pochodnej w ' + x + ' = ' + x0T + ', wybierz inny punkt' : 'Funkcja nie istnieje w ' + x + ' = ' + x0T + ', wybierz inny punkt';
                vals.push(val);
            }
        }
        // [EN] współczynniki: f⁽ᵏ⁾(x₀)/k! — dokładnie, gdy wartość jest ułamkiem, w razie potrzeby razy √2, √3, e
        var basis = [['', 1], ['√2', Math.SQRT2], ['√3', Math.sqrt(3)], ['e', Math.E]];
        var fact = 1, coefs = /** @type {Coef[]} */ ([]);
        vals.forEach(function (val, i) {
            if (i > 0) fact *= i;
            var c = null;
            for (var bi = 0; bi < basis.length && !c; bi++) {
                var r = toRat(val / /** @type {number} */ (basis[bi][1]));
                if (r) c = { r: div(r, R(fact)), b: /** @type {string} */ (basis[bi][0]), f: val / fact };
            }
            coefs.push(c || { r: null, b: '', f: val / fact });
        });
        // [EN] bezpiecznik: |f(x₀ + h) − T(x₀ + h)| ≤ reszta Lagrange'a (pochodna rzędu n + 1 na odcinku) — f liczone wprost z zapisu użytkownika
        [-0.1, -0.05, 0.05, 0.1].forEach(function (h) {
            var fv = K.evalNum(ast, env(x0 + h)), M = 0;
            for (var j = 0; j <= 8; j++) M = Math.max(M, Math.abs(C.evalExpr(ders[n + 1], env(x0 + h * j / 8))));
            var bound = 1.5 * M * Math.pow(Math.abs(h), n + 1) / factorial(n + 1) + 1e-12 * Math.max(1, Math.abs(fv));
            if (!isFinite(fv) || !(Math.abs(fv - polyAt(coefs, h)) <= bound)) fail();
        });
        return { coefs: coefs, build: function (b) {
            var dl = [], same = 0;
            for (var i = 1; i <= n; i++) {
                var ln = '(' + C.show(ders[i - 1]) + ')′ = ' + C.show(ders[i]);
                if (i > 1 && ln === dl[dl.length - 1]) same = i; else dl.push(ln);
            }
            if (same) dl.push('tak samo aż do ' + fName(same, isSub) + '(' + x + ') = ' + C.show(ders[same])); // [EN] (e^x)′ = e^x raz, nie pięć razy
            b.krok({ etap: 0, co: 'Liczę kolejne pochodne', po: { zapis: dl.join('\n') }, relacja: ':', reguła: 'szereg-taylora',
                dlaczego: 'Wzór Taylora rzędu ' + n + ' potrzebuje pochodnych do rzędu ' + n + ' włącznie.' });
            var vl = [];
            for (var j = 0; j <= n; j++) {
                var cj = coefs[j], vT = cj.r ? coefText(mul(cj.r, R(factorial(j))), cj.b) : dec(vals[j], 6);
                vl.push(fName(j, isSub) + '(' + x0T + ')' + (cj.r ? ' = ' : ' ≈ ') + vT);
            }
            b.krok({ etap: 1, co: 'Wstawiam ' + (isSub ? 'u₀' : 'x₀') + ' do pochodnych', po: { zapis: vl.join('\n') }, relacja: ':', reguła: 'szereg-taylora',
                dlaczego: 'Wartości pochodnych w punkcie $' + x + '_{0}=' + texNum(x0T) + '$ to liczniki kolejnych współczynników.' });
            var cl = [];
            for (var k2 = 0; k2 <= n; k2++) {
                var c2 = coefs[k2];
                if (c2.r && isZero(c2.r)) continue;
                var numT = c2.r ? coefText(mul(c2.r, R(factorial(k2))), c2.b) : dec(vals[k2], 6);
                if (/[\/ ]/.test(numT)) numT = '(' + numT + ')';
                cl.push(numT + '/' + k2 + '! ' + (c2.r ? '= ' + coefText(c2.r, c2.b) : '≈ ' + dec(c2.f, 6)));
            }
            b.krok({ etap: 1, co: 'Dzielę przez silnie', po: { zapis: cl.join('\n') }, relacja: ':', reguła: 'szereg-taylora',
                dlaczego: 'Współczynnik przy $(' + x + '-' + x + '_{0})^{k}$ to $k$-ta pochodna w punkcie podzielona przez $k!$; zerowe pomijam.' });
        } };
    }
    /** @param {Coef[]} coefs @param {number} h */
    function polyAt(coefs, h) { return coefs.reduceRight(function (acc, c) { return acc * h + c.f; }, 0); }
    /** @param {Coef[]} coefs */
    function nonZero(coefs) { return coefs.filter(function (c) { return c.r ? !isZero(c.r) : Math.abs(c.f) > 1e-14; }).length; }
    /** @param {{ src: string, at: string, order: number | null }} task rząd null = nie podano */
    function taylor(task) {
        var n = task.order == null ? 5 : task.order, astF = K.parse(task.src);
        if (n < 1 || n > 10) fail();
        var vars = /** @type {string[]} */ ([]); (function walkV(/** @type {any} */ a) { if (!a || typeof a !== 'object') return; if (a.k === 'var' && vars.indexOf(a.v) < 0) vars.push(a.v); walkV(a.a); walkV(a.b); })(astF);
        if (vars.length !== 1) fail();
        var x = vars[0], atAst = K.parse(task.at.replace(/^π$/, 'pi'));
        if (hasV(atAst, x)) fail();
        var x0 = K.evalNum(atAst, {});
        if (!isFinite(x0)) fail();
        var x0T = text(atAst), zero = Math.abs(x0) < 1e-15;
        var env = function (/** @type {number} */ t) { var o = {}; o[x] = t; return o; };
        // [EN] f(x) = g(xᵏ) w zerze: rozwijam g(u) i wstawiam u = xᵏ (sin(x²) → x² − x⁶/6), pochodne wprost rosną lawinowo
        var inside = zero && x !== 'u' ? powerInside(astF, x) : null;
        if (inside && task.order && task.order < inside.k) inside = null; // [EN] sin(x²) do rzędu 1: w tym rzędzie nie ma jeszcze żadnej potęgi u
        /** @param {any} f @param {string} t @param {number} m @returns {Expansion | string} */
        var expand = function (f, t, m) { return zero && f.k === 'fn' && f.f === 'atan' && f.a.k === 'var' ? arctanExpansion(t, m) : derivativeExpansion(f, t, x0, x0T, m, !!inside); };
        var m = n, ex = /** @type {Expansion | string | null} */ (null);
        if (inside) {
            try {
                m = Math.max(1, Math.floor(n / inside.k));
                ex = expand(inside.ast, 'u', m);
                while (!task.order && typeof ex !== 'string' && nonZero(ex.coefs) < 2 && m < 5) ex = expand(inside.ast, 'u', ++m); // [EN] bez podanego rzędu: tyle, żeby było widać co najmniej dwa wyrazy
            } catch (e) { if (!(e instanceof NotSupported)) throw e; ex = null; }
            if (!ex || typeof ex === 'string') { inside = null; ex = null; } // [EN] √(x⁴) = x²: w zmiennej u nie ma pochodnej, w x jest; komunikat też ma mówić o x
            else if (!task.order) n = Math.max(n, m * inside.k);
        }
        if (!ex) ex = expand(astF, x, n);
        if (typeof ex === 'string') return refuse(ex);
        var inner = /** @type {Expansion} */ (ex), coefs = inner.coefs;
        if (inside) {
            coefs = [];
            for (var i = 0; i <= m * inside.k; i++) coefs.push(i % inside.k ? { r: ZERO, b: '', f: 0 } : inner.coefs[i / inside.k]);
        }
        var base = zero ? x : x0 < 0 ? '(' + x + ' + ' + text(absAst(atAst)) + ')' : '(' + x + ' − ' + x0T + ')';
        var poly = polyText(coefs, base), fT = C.show(C.fromAst(astF));
        // [EN] bezpiecznik podstawienia i arcusa (zwykłą drogę sprawdza reszta Lagrange'a): błąd T maleje co najmniej jak h² dla któregoś małego h
        [1, -1].forEach(function (sg) {
            var tries = [0.2, 0.05, 0.01].map(function (h) {
                var f1 = K.evalNum(astF, env(x0 + sg * h)), f2 = K.evalNum(astF, env(x0 + sg * h / 2));
                var big = Math.abs(f1 - polyAt(coefs, sg * h)), small = Math.abs(f2 - polyAt(coefs, sg * h / 2));
                return isFinite(big) && isFinite(small) ? small <= big * 0.75 * Math.pow(0.5, Math.min(n, 2)) + 1e-12 * Math.max(1, Math.abs(f1)) : null;
            });
            if ((inside || astF.f === 'atan') && tries.indexOf(true) < 0) fail();
        });
        var h1 = 0.1, fvh = K.evalNum(astF, env(x0 + h1)), tvh = polyAt(coefs, h1);
        var title = zero ? 'Szereg Maclaurina' : 'Szereg Taylora';
        var zad = 'Taylor ' + fT + ', ' + x + '₀ = ' + x0T + ', n = ' + n;
        var sp = makeMethod({ id: 'taylor', nazwa: 'Wzór Taylora', opis: '', plan: ['Pochodne', 'Współczynniki', 'Wielomian'] }, function (b) {
            b.krok({ etap: 0, co: 'Funkcja', po: { zapis: 'f(' + x + ') = ' + fT + ',  ' + x + '₀ = ' + x0T + ',  n = ' + n }, relacja: ':', stwierdzenie: true, dlaczego: '' });
            if (inside) {
                C.setVar('u');
                b.krok({ etap: 0, co: 'Wprowadzam zmienną u', po: { zapis: 'u = ' + x + '^' + inside.k + '\ng(u) = ' + C.show(C.fromAst(inside.ast)) }, relacja: ':', reguła: 'szereg-taylora',
                    dlaczego: 'Zmienna stoi tylko w potędze $' + x + '^{' + inside.k + '}$, więc rozwijam prostszą funkcję zmiennej $u$.' });
            }
            inner.build(b);
            if (inside) b.krok({ etap: 2, co: 'Składam wielomian zmiennej u', po: { zapis: C.show(C.fromAst(inside.ast)) + ' ≈ ' + polyText(inner.coefs, 'u') }, relacja: ':', reguła: 'szereg-taylora',
                dlaczego: 'To zwykły wielomian Taylora w punkcie $u=0$.' });
            C.setVar(x);
            b.krok({ etap: 2, co: inside ? 'Wracam do zmiennej ' + x : 'Składam wielomian Taylora', po: { zapis: fT + ' ≈ ' + poly }, relacja: ':', reguła: 'szereg-taylora',
                dlaczego: inside ? 'Wstawiam $u=' + x + '^{' + inside.k + '}$; do rzędu $' + n + '$ innych wyrazów nie ma, ich współczynniki są zerami.' : 'Blisko punktu $' + x + '_{0}$ wielomian przybliża funkcję tym lepiej, im wyższy rząd.' });
            b.krok({ etap: 2, co: 'Porównuję z funkcją blisko x₀', po: { zapis: x + ' = ' + K.fmtApprox(x0 + h1) + ':  f ≈ ' + dec(fvh, 8) + ',  T ≈ ' + dec(tvh, 8) }, relacja: ':', reguła: 'reszta-taylora',
                dlaczego: 'Różnica jest rzędu $h^{' + (n + 1) + '}$ albo mniejsza, czyli tak mała, jak przewiduje reszta we wzorze Taylora.' });
            b.krok({ etap: 2, co: 'Wynik', po: { zapis: poly }, relacja: ':', stwierdzenie: true, dlaczego: '' });
            b.wynik({ zapis: poly });
        });
        return finish(title, zad, poly, sp, null);
    }
    /** @param {number} k */
    function factorial(k) { var f = 1; for (var i = 2; i <= k; i++) f *= i; return f; }
    /** @param {Rat} r @param {string} b */
    function coefText(r, b) {
        if (!b) return fmt(r);
        var num = r.n < 0n ? -r.n : r.n, sgn = r.n < 0n ? '−' : '';
        return sgn + (num === 1n ? '' : num.toString()) + b + (r.d === 1n ? '' : '/' + r.d);
    }
    /** @param {{ r: Rat | null, b: string, f: number }[]} coefs @param {string} base */
    function polyText(coefs, base) {
        var out = '';
        coefs.forEach(function (c, k) {
            if (c.r ? isZero(c.r) : Math.abs(c.f) < 1e-14) return;
            var negC = c.r ? c.r.n < 0n : c.f < 0;
            var pw = k === 0 ? '' : k === 1 ? base : base + '^' + k;
            var body;
            if (!c.r) body = dec(Math.abs(c.f), 6) + (pw ? (pw[0] === '(' ? '' : '·') + pw : '');
            else {
                var a = c.r.n < 0n ? neg(c.r) : c.r, nT = (a.n === 1n && c.b ? '' : a.n.toString()) + c.b;
                if (!pw) body = coefText(a, c.b);
                else body = (nT === '1' ? '' : nT) + pw + (a.d === 1n ? '' : '/' + a.d);
            }
            out += out ? (negC ? ' − ' : ' + ') + body : (negC ? '−' : '') + body;
        });
        return out || '0';
    }

    var API = { detect: detect, run: run, _core: { decompose: decompose, evalLog: evalLog, text: text, ratFn: ratFn } };
    if (STEPS.registerSeries) STEPS.registerSeries(API);
    g.MATM0_SERIES = API;
    if (isNode) module.exports = API;
})();
