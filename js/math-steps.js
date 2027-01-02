/* ============================================================
   [EN] MATM0_STEPS — rozwiązania krok po kroku (bez DOM, działa też w Node).
   Równania (liniowe, kwadratowe przez Δ, wyższe z pierwiastkami wymiernymi),
   upraszczanie, rozkład na czynniki i rachunki na dokładnych ułamkach (BigInt).
   Bez zależności: CSP apki nie ma 'unsafe-eval', więc mathsteps/mathjs odpadają.
   Każde rozwiązanie równania jest podstawiane do oryginału — wynik, który się
   nie zgadza, nie trafia na ekran.
   ============================================================ */
(function () {
    'use strict';

    /** @typedef {{ n: bigint, d: bigint }} Rat ułamek dokładny (js/math-ast.js) */
    /** @typedef {{ k: string, v?: any, a?: any, b?: any, paren?: boolean, implicit?: boolean }} MNode węzeł drzewa działania */
    /** @typedef {{ label: string, math: string, formula?: { id: string, here?: string } }} Step krok rozwiązania */
    var MAX_INPUT = 160, MAX_POW = 12, MAX_TERMS = 400, MAX_DEG = 24;
    var UNSUPPORTED = 'Jeszcze tego nie rozwiążę';

    var _G = typeof window !== 'undefined' ? window : (typeof self !== 'undefined' ? self : globalThis);
    var AST = (_G && _G.MATM0_AST) || require('./math-ast.js');
    var FNS = (_G && _G.MATM0_FNS) || require('./math-fns.js');

    // ── Baza CAS (js/math-ast.js): ułamki dokładne, indeksy, tokenizer i parser AST ──
    var NotSupported = AST.NotSupported;
    var gcd = AST.gcd, R = AST.R, ZERO = AST.ZERO, ONE = AST.ONE;
    var add = AST.add, neg = AST.neg, sub = AST.sub, mul = AST.mul, div = AST.div;
    var isZero = AST.isZero, isInt = AST.isInt, eq = AST.eq, cmp = AST.cmp, toNum = AST.toNum;
    var powR = AST.powR, isqrt = AST.isqrt, sqrtExact = AST.sqrtExact;
    var qsFromRat = AST.qsFromRat, qsSqrt = AST.qsSqrt, qsNeg = AST.qsNeg, qsAdd = AST.qsAdd, qsSub = AST.qsSub, qsMul = AST.qsMul, qsDiv = AST.qsDiv, qsPow = AST.qsPow, qsNum = AST.qsNum, qsFromAst = AST.qsFromAst, qsFmt = AST.qsFmt;
    var SUP = AST.SUP, SUP_REV = AST.SUP_REV, SUB = AST.SUB, SUB_REV = AST.SUB_REV;
    var parseLogBase = AST.parseLogBase, sup = AST.sup, sub_ = AST.sub_;
    var tokenize = AST.tokenize, ps = AST.ps, parseTokens = AST.parseTokens;
    var hasDecimal = AST.hasDecimal, hasParenGroup = AST.hasParenGroup, hasVars = AST.hasVars;

    // ── Wyświetlanie ─────────────────────────────────────────

    function decimalOf(a) { // [EN] ułamek skończony jako tekst z przecinkiem, inaczej null
        var d = a.d;
        while (d % 2n === 0n) d /= 2n;
        while (d % 5n === 0n) d /= 5n;
        if (d !== 1n) return null;
        var n = a.n < 0n ? -a.n : a.n, places = 0, den = a.d;
        while (den !== 1n && places < 18) {
            n *= 10n; places++;
            var g = gcd(n, den); n /= g; den /= g;
        }
        if (den !== 1n) return null;
        var s = n.toString();
        while (s.length <= places) s = '0' + s;
        return s.slice(0, s.length - places) + ',' + s.slice(s.length - places);
    }
    function fmtAbs(a, ctx) {
        if (isInt(a)) return (a.n < 0n ? -a.n : a.n).toString();
        if (ctx && ctx.dec) { var dec = decimalOf(a); if (dec) return dec; }
        return (a.n < 0n ? -a.n : a.n).toString() + '/' + a.d.toString();
    }
    function fmt(a, ctx) { return (a.n < 0n ? '−' : '') + fmtAbs(a, ctx); }
    function fmtParen(a, ctx) { return a.n < 0n ? '(' + fmt(a, ctx) + ')' : fmt(a, ctx); }
    function fmtDen(a, ctx) { // [EN] dzielnik: 2 / (1/2), nie 2 / 1/2
        var s = fmt(a, ctx);
        return a.n < 0n || s.indexOf('/') >= 0 ? '(' + s + ')' : s;
    }
    function quotSteps(n, d, ctx, sep) { // [EN] S161: n/d = wynik; ułamki i dziesiętne rozpisane: (7/3) : (5/6) = 7/3 · 6/5 = 42/15 = 14/5
        var out = fmt(div(n, d), ctx), first = fmt(n, ctx) + (sep || '/') + fmtDen(d, ctx);
        if (isInt(n) && isInt(d)) return first.replace(/ /g, '') === out ? out : first + ' = ' + out;
        var an = n.n < 0n ? neg(n) : n, ad = d.n < 0n ? neg(d) : d, minus = (n.n < 0n) !== (d.n < 0n) ? '−' : '', par = function (q, t) { return isInt(q) && q.n >= 0n ? t : '(' + t + ')'; };
        // [EN] S166: −4/(−1,75) = 4/1,75 (minusy się skracają) = 4 : 1,75 = 4 : (7/4) — zamiana 1,75 na 7/4 widoczna w miejscu
        var dec = /,/.test(first), pd = function (q) { var t = fmt(q, ctx); return /^[\d,]+$/.test(t) ? t : '(' + t + ')'; };
        var chain = dec ? [first, minus + pd(an) + '/' + pd(ad), minus + pd(an) + ' : ' + pd(ad), minus + par(an, fmt(an, {})) + ' : ' + par(ad, fmt(ad, {}))] : [par(n, fmt(n, {})) + ' : ' + par(d, fmt(d, {}))];
        if (!dec && n.n < 0n && d.n < 0n) chain.push(par(an, fmt(an, {})) + ' : ' + par(ad, fmt(ad, {}))); // [EN] (−7/3) : (−5/6) = (7/3) : (5/6) — minusy się skracają
        var inv = div(ONE, ad), top = an.n * inv.n, bot = an.d * inv.d;
        chain.push(minus + fmt(an, {}) + ' · ' + fmt(inv, {}));
        if (bot > 1n && !isInt(an) && gcd(top, bot) > 1n) chain.push(minus + top + '/' + bot);
        chain.push(out);
        return chain.filter(function (t, i) { return !i || t !== chain[i - 1]; }).join(' = ');
    }
    function coefText(abs, ctx) { var t = fmt(abs, ctx); return /\//.test(t) ? '(' + t + ')' : t; } // [EN] (1/2)x, nie 1/2x
    function fmtApprox(v) { // [EN] 6 cyfr znaczących, ale bez gubienia cyfr całości (kwoty: 1061836,55, nie 1061840)
        var a = Math.abs(v), digits = a >= 1 ? Math.floor(Math.log10(a)) + 1 : 0;
        var s = String(parseFloat(v.toPrecision(Math.min(15, Math.max(6, digits + 2))))).replace('.', ',');
        return s.charAt(0) === '-' ? '−' + s.slice(1) : s;
    }

    // ── Tokeny i parser AST żyją w js/math-ast.js (MATM0_AST) ──

    function showFactor(n, ctx) { // [EN] ułamek przy mnożeniu/potędze dostaje nawias
        var s = show(n, ctx);
        return n.k === 'num' && (n.frac || n.v.n < 0n) && s.indexOf('/') + (n.v.n < 0n ? 1 : 0) >= 0 && !n.paren ? '(' + s + ')' : s;
    }
    function show(n, ctx) { // [EN] wyrażenie tak, jak je wpisano
        var s;
        switch (n.k) {
            case 'num': s = fmt(n.v, ctx); break;
            case 'var': s = n.v; break;
            case 'const': s = n.v === 'pi' ? 'π' : 'e'; break;
            case 'add': s = show(n.a, ctx) + ' + ' + show(n.b, ctx); break;
            case 'sub': s = show(n.a, ctx) + ' − ' + show(n.b, ctx); break;
            case 'neg': s = '−' + show(n.a, ctx); break;
            case 'mul':
                s = n.implicit ? show(n.a, ctx) + show(n.b, ctx) : showFactor(n.a, ctx) + ' · ' + showFactor(n.b, ctx);
                break;
            case 'div': s = n.colon ? show(n.a, ctx) + ' : ' + show(n.b, ctx) : show(n.a, ctx) + '/' + show(n.b, ctx); break;
            case 'pow':
                if (n.b.k === 'num' && n.b.v.n === 1n && n.b.v.d >= 2n && n.b.v.d <= 4n) { // [EN] u^(1/3) → ∛u, jak na kartce
                    var ra = Object.assign({}, n.a, { paren: false }), rs = show(ra, ctx);
                    s = ['', '', '√', '∛', '∜'][Number(n.b.v.d)] + (ra.k === 'var' || ra.k === 'num' && isInt(ra.v) && ra.v.n >= 0n ? rs : '(' + rs + ')');
                    break;
                }
                s = n.b.k === 'num' && isInt(n.b.v) && n.b.v.n >= 0n
                    ? showFactor(n.a, ctx) + sup(n.b.v.n.toString())
                    : showFactor(n.a, ctx) + '^' + show(n.b, ctx);
                break;
            case 'sqrt': s = '√' + (n.a.k === 'var' ? n.a.v : n.a.k === 'num' && isInt(n.a.v) ? fmt(n.a.v, ctx) : n.a.k === 'num' || n.a.paren ? show(n.a, ctx) : '(' + show(n.a, ctx) + ')'); break;
            case 'abs': s = '|' + show(Object.assign({}, n.a, { paren: false }), ctx) + '|'; break;
            case 'idx':
                if (n.a.k === 'var' && n.b.k === 'num' && isInt(n.b.v) && n.b.v.n >= 0n) s = n.a.v + sub_(n.b.v.n.toString());
                else if (n.a.k === 'var' && n.b.k === 'var' && SUB[n.b.v]) s = n.a.v + SUB[n.b.v];
                else s = show(n.a, ctx) + '_(' + show(Object.assign({}, n.b, { paren: false }), ctx) + ')';
                break;
            case 'fact': s = (n.a.k === 'num' || n.a.k === 'var' ? show(n.a, ctx) : '(' + show(n.a, ctx) + ')') + '!'; break;
            case 'fn': // [EN] log₂(2x − 1), log_(1/2)(x), log(x), ln(x) — w równaniach logarytmicznych
                s = (n.f === 'logb' ? 'log' + logBaseText(n.base) : FNS.show(n.f)) + '(' + show(Object.assign({}, n.a, { paren: false }), ctx) + ')';
                break;
        }
        return n.paren ? '(' + s + ')' : s;
    }
    function logBaseText(b) {
        var q = typeof b === 'object' ? b : R(BigInt(b));
        return isInt(q) ? sub_(q.n.toString()) : '_(' + fmt(q, {}) + ')';
    }

    // ── Wielomiany: lista jednomianów {c, e: {x: 2}} ─────────
    function monoKey(e) {
        return Object.keys(e).sort().map(function (v) { return v + e[v]; }).join('');
    }
    function constOf(terms) {
        var list = collect(terms);
        if (!list.length) return ZERO;
        if (list.length === 1 && !Object.keys(list[0].e).length) return list[0].c;
        throw new NotSupported();
    }
    function mulTerms(a, b) {
        if (a.length * b.length > MAX_TERMS) { a = collect(a); b = collect(b); }
        if (a.length * b.length > MAX_TERMS) throw new NotSupported();
        var out = [];
        a.forEach(function (x) {
            b.forEach(function (y) {
                var e = {};
                Object.keys(x.e).forEach(function (v) { e[v] = x.e[v]; });
                Object.keys(y.e).forEach(function (v) { e[v] = (e[v] || 0) + y.e[v]; });
                out.push({ c: mul(x.c, y.c), e: e });
            });
        });
        return out;
    }
    function termsOf(n) { // [EN] rozwinięcie BEZ scalania — widać, co powstało z nawiasów
        switch (n.k) {
            case 'num': return [{ c: n.v, e: {} }];
            case 'var': var e = {}; e[n.v] = 1; return [{ c: ONE, e: e }];
            case 'add': return termsOf(n.a).concat(termsOf(n.b));
            case 'sub': return termsOf(n.a).concat(negTerms(termsOf(n.b)));
            case 'neg': return negTerms(termsOf(n.a));
            case 'mul': return mulTerms(termsOf(n.a), termsOf(n.b));
            case 'div':
                var d = constOf(termsOf(n.b));
                if (isZero(d)) throw new NotSupported();
                return termsOf(n.a).map(function (t) { return { c: div(t.c, d), e: t.e }; });
            case 'pow':
                var k = constOf(termsOf(n.b));
                if (!isInt(k) || k.n < 0n || k.n > BigInt(MAX_POW)) throw new NotSupported();
                var out = [{ c: ONE, e: {} }];
                var base = termsOf(n.a);
                for (var i = 0; i < Number(k.n); i++) out = mulTerms(out, base);
                return out;
            case 'sqrt':
                var r = sqrtExact(constOf(termsOf(n.a)));
                if (!r) throw new NotSupported();
                return [{ c: r, e: {} }];
        }
        throw new NotSupported();
    }
    function negTerms(list) { return list.map(function (t) { return { c: neg(t.c), e: t.e }; }); }
    function collect(terms) {
        var map = {}, order = [];
        terms.forEach(function (t) {
            var k = monoKey(t.e);
            if (!map[k]) { map[k] = { c: ZERO, e: t.e }; order.push(k); }
            map[k].c = add(map[k].c, t.c);
        });
        return order.map(function (k) { return map[k]; }).filter(function (t) { return !isZero(t.c); });
    }
    function degreeOf(t) { return Object.keys(t.e).reduce(function (s, v) { return s + t.e[v]; }, 0); }
    function sorted(terms) {
        return terms.slice().sort(function (a, b) {
            return degreeOf(b) - degreeOf(a) || (monoKey(a) < monoKey(b) ? -1 : 1);
        });
    }
    function monoText(e) {
        return Object.keys(e).sort().map(function (v) { return e[v] === 1 ? v : v + sup(e[v]); }).join('');
    }
    function showTerms(terms, ctx, keepOrder) {
        var list = keepOrder ? terms : sorted(terms);
        if (!list.length) return '0';
        return list.map(function (t, i) {
            var m = monoText(t.e), a = fmtAbs(t.c, ctx), body;
            if (!m) body = a;
            else if (a === '1') body = m;
            else if (a.indexOf('/') >= 0) body = '(' + a + ')' + m;
            else body = a + m;
            if (i === 0) return (t.c.n < 0n ? '−' : '') + body;
            return (t.c.n < 0n ? ' − ' : ' + ') + body;
        }).join('');
    }
    function varsOf(terms) {
        var seen = {};
        terms.forEach(function (t) { Object.keys(t.e).forEach(function (v) { seen[v] = 1; }); });
        return Object.keys(seen).sort();
    }
    function coefs(terms, v) { // [EN] współczynniki po potęgach v (jedna zmienna)
        var deg = 0;
        terms.forEach(function (t) { deg = Math.max(deg, t.e[v] || 0); });
        if (deg > MAX_DEG) throw new NotSupported();
        var out = [];
        for (var i = 0; i <= deg; i++) out.push(ZERO);
        terms.forEach(function (t) { out[t.e[v] || 0] = t.c; });
        return out;
    }
    function polyText(c, v, ctx) { // [EN] współczynniki → tekst
        var list = [];
        for (var i = c.length - 1; i >= 0; i--) {
            if (isZero(c[i])) continue;
            var e = {};
            if (i) e[v] = i;
            list.push({ c: c[i], e: e });
        }
        return showTerms(list, ctx, true);
    }

    function evalExact(n, env) {
        switch (n.k) {
            case 'num': return n.v;
            case 'var': if (!env[n.v]) throw new NotSupported(); return env[n.v];
            case 'add': return add(evalExact(n.a, env), evalExact(n.b, env));
            case 'sub': return sub(evalExact(n.a, env), evalExact(n.b, env));
            case 'neg': return neg(evalExact(n.a, env));
            case 'mul': return mul(evalExact(n.a, env), evalExact(n.b, env));
            case 'div': return div(evalExact(n.a, env), evalExact(n.b, env));
            case 'pow':
                var k = evalExact(n.b, env);
                if (!isInt(k) || k.n > BigInt(MAX_POW) || k.n < -BigInt(MAX_POW)) throw new NotSupported();
                return powR(evalExact(n.a, env), Number(k.n));
            case 'abs': var av = evalExact(n.a, env); return av.n < 0n ? neg(av) : av;
            case 'fact':
                var fv = evalExact(n.a, env);
                if (!isInt(fv) || fv.n < 0n || fv.n > 170n) throw new NotSupported();
                var fp = 1n;
                for (var fi = 2n; fi <= fv.n; fi++) fp *= fi;
                return R(fp);
            case 'sqrt':
                var r = sqrtExact(evalExact(n.a, env));
                if (!r) throw new NotSupported();
                return r;
        }
        throw new NotSupported();
    }
    // [EN] rachunek poziomami (S2): w każdej rundzie liczę działania, których oba argumenty są już liczbami,
    // np. ((7/2) + 1)/((7/2) − 2) → (9/2)/(3/2) → 3. Zwraca zapisy pośrednie (bez pierwszego i bez wyniku).
    function exactLevels(n, ctx) {
        var once = function (x) {
            if (x.k === 'num' || !x.a) return x;
            var kids = [x.a].concat(x.b ? [x.b] : []);
            if (kids.every(function (y) { return y.k === 'num'; })) {
                var r = evalExact(x, {});
                return { k: 'num', v: r, paren: r.n < 0n, frac: !isInt(r) }; // [EN] nawias tylko przy minusie: 6/5 − 1, nie (6/5) − 1
            }
            var out = {};
            Object.keys(x).forEach(function (key) { out[key] = x[key]; });
            out.a = once(x.a);
            if (x.b) out.b = once(x.b);
            if (x.k === 'mul' && out.b.k === 'num' && !out.b.paren) out.implicit = false; // [EN] 2(3/2 + 1) → 2 · (5/2), nie sklejone „25/2”
            // [EN] ułamek pod kreską ułamkową albo w podstawie potęgi w nawiasie: (9/2)/(3/2), nie 9/2/3/2
            if (x.k === 'div' || x.k === 'pow') ['a', 'b'].forEach(function (key) {
                var y = out[key];
                if (y && y.k === 'num' && y.frac && !y.paren) out[key] = Object.assign({}, y, { paren: true });
            });
            return out;
        };
        var rows = [], cur = n, guard = 0;
        while (cur.k !== 'num' && guard++ < 12) {
            cur = once(cur);
            if (cur.k !== 'num') rows.push(show(cur, ctx));
        }
        return rows;
    }
    // [EN] strona równania w sprawdzeniu: zapis z wstawioną liczbą, przy ułamku poziomy rachunku, wynik
    function termValues(n, first) { // [EN] każdy wyraz sumy policzony, suma zostaje: (−2)⁴ − 5 · (−2)² + 4 → 16 − 20 + 4 (S147)
        if ((n.k === 'add' || n.k === 'sub') && !n.paren) return { k: n.k, a: termValues(n.a, first), b: termValues(n.b, false) };
        var r = evalExact(n, {});
        return { k: 'num', v: r, paren: !first && r.n < 0n };
    }
    // [EN] S166: 14/5 − 1 = 14/5 − 5/5 — wspólny mianownik widoczny, gdy ułamki mają różne mianowniki (tylko liczby całkowite)
    function commonDenRow(text) {
        var parts = text.split(/ ([+−]) /), terms = [];
        for (var i = 0; i < parts.length; i += 2) {
            var m = /^\(?(−?\d+)(?:\/(\d+))?\)?$/.exec(parts[i]);
            if (!m) return null;
            terms.push({ sg: i ? parts[i - 1] : '', n: Number(m[1].replace('−', '-')), d: Number(m[2] || 1) });
        }
        if (terms.length < 2 || terms.every(function (t) { return t.d === terms[0].d; })) return null;
        var g = function (a, b) { while (b) { var r = a % b; a = b; b = r; } return a; };
        var L = terms.reduce(function (a, t) { return a / g(a, t.d) * t.d; }, 1);
        if (L > 1000) return null;
        return terms.map(function (t) { var n = t.n * (L / t.d), body = (n < 0 ? '(−' + (-n) : String(n)) + '/' + L + (n < 0 ? ')' : ''); return (t.sg ? ' ' + t.sg + ' ' : '') + body; }).join('');
    }
    function midValues(node, text, w) { // [EN] 2 · 3 + 3 · 2 = 6 + 6 = 12 (S147, układy)
        var rows = [text];
        if (node.k === 'add' || node.k === 'sub') try { var tv = show(termValues(node, true), {}), np = function (x) { return x.replace(/[()]/g, ''); }; if (np(tv) !== np(text) && tv !== w) rows.push(tv); } catch (e) { if (!(e instanceof NotSupported)) throw e; }
        var cd = commonDenRow(rows[rows.length - 1]);
        if (cd && cd !== w) rows.push(cd);
        if (rows[rows.length - 1] !== w) rows.push(w);
        return rows.join(' = ');
    }
    function levelSide(plugged, w, levels, ctx) {
        var t = show(plugged, ctx), rows = [t];
        if (!levels && (plugged.k === 'add' || plugged.k === 'sub')) {
            try { var tv = show(termValues(plugged, true), ctx); if (tv !== t && tv !== w) rows.push(tv); } catch (e) { if (!(e instanceof NotSupported)) throw e; }
        }
        if (levels) { try { exactLevels(plugged, ctx).forEach(function (r) { if (r !== rows[rows.length - 1]) rows.push(r); }); } catch (e) { if (!(e instanceof NotSupported)) throw e; } }
        if (rows[rows.length - 1] !== w) rows.push(w);
        return rows.join(' = ');
    }
    function evalNum(n, env) {
        switch (n.k) {
            case 'num': return toNum(n.v);
            case 'var': return env[n.v];
            case 'const': return n.v === 'pi' ? Math.PI : n.v === 'inf' ? Infinity : Math.E;
            case 'add': return evalNum(n.a, env) + evalNum(n.b, env);
            case 'sub': return evalNum(n.a, env) - evalNum(n.b, env);
            case 'neg': return -evalNum(n.a, env);
            case 'mul': return evalNum(n.a, env) * evalNum(n.b, env);
            case 'div': return evalNum(n.a, env) / evalNum(n.b, env);
            case 'pow':
                var pwb = evalNum(n.a, env), pwe = evalNum(n.b, env);
                // [EN] ∛(−8) = −2: wykładnik p/q z nieparzystym q ma wartość dla ujemnej podstawy (Math.pow daje NaN)
                var pwq = pwb >= 0 ? null : n.b.k === 'num' && !n.b.dec ? n.b.v
                    : n.b.k === 'div' && n.b.a.k === 'num' && n.b.b.k === 'num' && !n.b.a.dec && !n.b.b.dec && n.b.a.v.d === 1n && n.b.b.v.d === 1n && n.b.b.v.n !== 0n ? R(n.b.a.v.n, n.b.b.v.n) : null;
                if (pwq && pwq.d % 2n === 1n && pwq.d > 1n) return (pwq.n % 2n ? -1 : 1) * Math.pow(-pwb, pwe);
                return Math.pow(pwb, pwe);
            case 'sqrt': return Math.sqrt(evalNum(n.a, env));
            case 'abs': return Math.abs(evalNum(n.a, env));
            case 'fact':
                var fnv = evalNum(n.a, env);
                if (!Number.isInteger(fnv) || fnv < 0 || fnv > 170) return NaN;
                var fnp = 1;
                for (var fni = 2; fni <= fnv; fni++) fnp *= fni;
                return fnp;
            case 'fn': // [EN] sprawdzenie równań logarytmicznych (tylko liczbowo)
                if (n.f === 'logb') { var br = parseLogBase(n.base); return br ? Math.log(evalNum(n.a, env)) / Math.log(toNum(br)) : NaN; }
                if (n.f === 'sgn') return Math.sign(evalNum(n.a, env));
                if (FNS.byId[n.f]) return FNS.byId[n.f].f(evalNum(n.a, env)); // [EN] każda funkcja z rejestru (radiany)
        }
        return NaN;
    }

    // ── Pierwiastki postaci (P ± Q√t)/D ──────────────────────
    /** @param {Rat} delta */
    function simplifiedRoot(delta) { // [EN] √(n/d) = (s/d)·√t
        var nd = delta.n * delta.d, s = 1n, t = nd;
        for (var f = 2n; f * f <= t && f < 100000n; f++) {
            while (t % (f * f) === 0n) { t /= f * f; s *= f; }
        }
        return { q: R(s, delta.d), t: t };
    }
    function surdText(q, t) { // [EN] q·√t
        var a = q.n === 1n ? '' : q.n === -1n ? '−' : fmt(R(q.n));
        return a + '√' + t.toString() + (isInt(q) ? '' : '/' + q.d); // [EN] √17/2, nie 1/2√17
    }
    function rootOf(q, ctx) { var t = fmt(q, ctx); return '√' + (/\//.test(t) ? '(' + t + ')' : t); } // [EN] √(9/4), nie √9/4
    /** @param {Rat} p @param {Rat} q @param {bigint} t @param {number} sign */
    function surdRoot(p, q, t, sign) { // [EN] dokładny tekst p ± q√t + wartość
        var qq = sign < 0 ? neg(q) : q;
        var den = (p.d * q.d) / gcd(p.d, q.d);
        var P = mul(p, R(den)), Q = mul(qq, R(den));
        var head = isZero(P) ? '' : fmt(P);
        var absQ = Q.n < 0n ? neg(Q) : Q;
        var body = (absQ.n === 1n ? '' : fmt(absQ)) + '√' + t.toString();
        var num = head ? head + (Q.n < 0n ? ' − ' : ' + ') + body : (Q.n < 0n ? '−' : '') + body;
        return {
            text: den === 1n ? num : '(' + num + ')/' + den.toString(),
            value: toNum(p) + toNum(qq) * Math.sqrt(Number(t))
        };
    }

    function divisorsText(k) { // [EN] dzielniki liczby całkowitej: ±1, ±2, ±3, ±6
        var n = k.n < 0n ? -k.n : k.n, out = [];
        if (n > 1000n) return '';
        for (var i = 1n; i <= n; i++) if (n % i === 0n) out.push('±' + i);
        return out.join(', ');
    }
    function rationalRoot(c) { // [EN] pierwiastek wymierny wielomianu (twierdzenie o p/q) albo null
        var den = c.reduce(function (l, x) { return (l * x.d) / gcd(l, x.d); }, 1n);
        var ints = c.map(function (x) { return (x.n * den) / x.d; });
        var a0 = ints[0] < 0n ? -ints[0] : ints[0];
        var an = ints[ints.length - 1]; an = an < 0n ? -an : an;
        if (a0 > 1000000n || an > 1000000n) return null;
        var ds = function (n) {
            var out = [];
            for (var i = 1n; i * i <= n; i++) if (n % i === 0n) { out.push(i); if (i * i !== n) out.push(n / i); }
            return out.sort(function (x, y) { return x < y ? -1 : 1; });
        };
        var ps = ds(a0), qs = ds(an);
        for (var i = 0; i < ps.length; i++) {
            for (var j = 0; j < qs.length; j++) {
                var cand = [R(ps[i], qs[j]), R(-ps[i], qs[j])];
                for (var k = 0; k < 2; k++) {
                    var v = ZERO;
                    for (var d = c.length - 1; d >= 0; d--) v = add(mul(v, cand[k]), c[d]);
                    if (isZero(v)) return cand[k];
                }
            }
        }
        return null;
    }
    function deflate(c, r) { // [EN] schemat Hornera: c(x) / (x − r)
        var out = [], carry = ZERO;
        for (var d = c.length - 1; d >= 1; d--) {
            carry = add(mul(carry, r), c[d]);
            out.unshift(carry);
        }
        return out;
    }

    // ── Równania ─────────────────────────────────────────────
    function overThen(n, d, ctx) { // [EN] 4/2 = 2: licznik i mianownik policzone, potem wynik (raport E, R1)
        var res = fmt(div(n, d), ctx), raw = fmt(n, ctx) + '/' + fmtDen(d, ctx);
        return eq(d, ONE) || raw === res ? res : raw + ' = ' + res;
    }
    function solveQuadratic(c, v, steps, ctx, sol) {
        var a = c[2], b = c[1], k = c[0];
        if (!isZero(b) && !isZero(k)) { // [EN] przy c = 0 delty nie ma — współczynniki nic nie dają
            steps.push({ akcja: 'współczynniki', label: 'Odczytuję współczynniki', math: 'a = ' + fmt(a, ctx) + ', b = ' + fmt(b, ctx) + ', c = ' + fmt(k, ctx) });
        }
        if (isZero(b)) {
            var rhs = neg(div(k, a));
            var isolated = v + '² = ' + fmt(rhs, ctx);
            if (isolated !== steps[steps.length - 1].math) {
                steps.push({ akcja: 'przenoszę', label: 'Przenoszę liczbę na prawo', math: isolated });
            }
            if (rhs.n < 0n) {
                steps.push({ akcja: 'kwadrat-ujemny', label: 'Kwadrat nie może być ujemny', math: 'brak rozwiązań rzeczywistych' });
                return;
            }
            var ex = sqrtExact(rhs);
            if (ex) {
                if (isZero(ex)) { sol.push({ r: ZERO }); return; }
                sol.push({ r: neg(ex) }, { r: ex });
                steps.push({ akcja: 'pierwiastkuję', label: 'Pierwiastkuję obie strony (są dwa znaki)', math: v + ' = ±' + fmt(ex, ctx) });
                return;
            }
            var sr = simplifiedRoot(rhs);
            var lo = surdRoot(ZERO, sr.q, sr.t, -1), hi = surdRoot(ZERO, sr.q, sr.t, 1);
            sol.push({ text: lo.text, value: lo.value }, { text: hi.text, value: hi.value });
            steps.push({ akcja: 'pierwiastkuję', label: 'Pierwiastkuję obie strony (są dwa znaki)', math: v + ' = ±' + surdText(sr.q, sr.t) });
            return;
        }
        if (isZero(k)) {
            var other = neg(div(b, a));
            steps.push({ akcja: 'wyłączam-x', label: 'Wyłączam ' + v + ' przed nawias', math: (eq(a, ONE) ? v : fmt(a, ctx) + v) + '(' + polyText([div(b, a), ONE], v, ctx) + ') = 0' });
            steps.push({ akcja: 'zero', label: 'Przyrównuję każdy czynnik do zera', math: v + ' = 0 lub ' + polyText([div(b, a), ONE], v, ctx) + ' = 0\n' + v + ' = 0 lub ' + v + ' = ' + fmt(other, ctx) });
            sol.push({ r: ZERO }, { r: other });
            return;
        }
        var delta = sub(mul(b, b), mul(R(4), mul(a, k)));
        var abc = 'a = ' + fmt(a, ctx) + ', b = ' + fmt(b, ctx) + ', c = ' + fmt(k, ctx); // [EN] dymek: liczby z zadania przy literach wzoru
        var abD = 'a = ' + fmt(a, ctx) + ', b = ' + fmt(b, ctx) + ', Δ = ' + fmt(delta, ctx);
        var mB = b.n < 0n ? '−(' + fmt(b, ctx) + ')' : fmt(neg(b), ctx), open = function (q, next) { // [EN] −(−7) widać przed 7; bez tego, co zaraz i tak stoi w wyniku, i bez dzielenia przez 1
            var den = mul(R(2), a), mid = '(' + fmt(neg(b), ctx) + q + ')/' + fmtDen(den, ctx);
            return b.n < 0n && !eq(den, ONE) && mid !== next ? mid + ' = ' : '';
        };
        steps.push({ // [EN] wzór w dymku (słownik: delta), nie w etykiecie
            akcja: 'delta', label: 'Liczę deltę',
            // [EN] 25 − 24 przed wynikiem; przy c < 0 widać 4 + 4 (minus razy minus)
            math: 'Δ = ⟦' + (/\//.test(fmt(b, ctx)) ? '(' + fmt(b, ctx) + ')' : fmtParen(b, ctx)) + '² − 4 · ' + fmtParen(a, ctx) + ' · ' + fmtParen(k, ctx) + '⟧ = ' + fmt(mul(b, b), ctx)
                + (mul(a, k).n < 0n ? ' + ' + fmt(neg(mul(R(4), mul(a, k))), ctx) : ' − ' + fmt(mul(R(4), mul(a, k)), ctx)) + ' = ' + fmt(delta, ctx),
            formula: { id: 'delta', here: abc }
        });
        var twoA = mul(R(2), a);
        var minusB = neg(b);
        if (delta.n < 0n) {
            var factor = steps.some(function (st) { return st.label === 'Przyrównuję każdy czynnik do zera'; }); // [EN] S152: brak rozwiązań ma tylko ten czynnik
            steps.push(factor ? { akcja: 'delta-ujemna-czynnik', label: 'Delta ujemna: ten czynnik nie daje rozwiązań', math: polyText(c, v, ctx) + ' = 0:  brak rozwiązań rzeczywistych' }
                : { akcja: 'delta-ujemna', label: 'Delta ujemna: brak rozwiązań', math: 'brak rozwiązań rzeczywistych' });
            return;
        }
        if (isZero(delta)) {
            var x0 = div(minusB, twoA);
            steps.push({ akcja: 'x0', label: 'Liczę jedno rozwiązanie', par: { b: fmt(b, ctx) }, math: v + '₀ = ⟦' + mB + ' / (2 · ' + fmtParen(a, ctx) + ')⟧ = ' + overThen(minusB, twoA, ctx), formula: { id: 'wzor-x0', here: 'a = ' + fmt(a, ctx) + ', b = ' + fmt(b, ctx) } });
            sol.push({ r: x0 });
            return;
        }
        var root = sqrtExact(delta);
        if (root) {
            var x1 = div(sub(minusB, root), twoA), x2 = div(add(minusB, root), twoA);
            steps.push({ akcja: 'pierwiastek-delty', label: 'Liczę pierwiastek z delty', math: '√Δ = ' + rootOf(delta, ctx) + ' = ' + fmt(root, ctx) });
            var den2 = ' / (2 · ' + fmtParen(a, ctx) + ')'; // [EN] 2a widać jako 2 · a, nie gotowe 2
            steps.push({
                akcja: 'x12', label: 'Liczę dwa rozwiązania', par: { b: fmt(b, ctx) },
                math: v + '₁ = ⟦(' + mB + ' − ' + fmt(root, ctx) + ')' + den2 + '⟧ = ' + open(' − ' + fmt(root, ctx)) + overThen(sub(minusB, root), twoA, ctx) +
                    '\n' + v + '₂ = ⟦(' + mB + ' + ' + fmt(root, ctx) + ')' + den2 + '⟧ = ' + open(' + ' + fmt(root, ctx)) + overThen(add(minusB, root), twoA, ctx),
                formula: { id: 'wzory-x12', here: abD }
            });
            sol.push({ r: x1 }, { r: x2 });
            return;
        }
        var s = simplifiedRoot(delta);
        var p = div(minusB, twoA), q = div(s.q, twoA);
        var r1 = surdRoot(p, q, s.t, -1), r2 = surdRoot(p, q, s.t, 1);
        // [EN] skąd 2√2 (S41): największy kwadrat dzielący deltę, √8 = √(4 · 2) = √4 · √2 = 2√2
        var sqMid = isInt(delta) && isInt(s.q) && s.q.n > 1n ? ' = √(' + (s.q.n * s.q.n) + ' · ' + s.t + ') = √' + (s.q.n * s.q.n) + ' · √' + s.t : '';
        if (!eq(s.q, ONE)) steps.push({ akcja: 'pierwiastek-delty-prościej', label: 'Upraszczam pierwiastek z delty', math: '√Δ = ' + rootOf(delta, ctx) + sqMid + ' = ' + surdText(s.q, s.t) }); // [EN] √21 się nie upraszcza — bez pustego kroku
        steps.push({
            akcja: 'x12', label: 'Liczę dwa rozwiązania', par: { b: fmt(b, ctx) }, formula: { id: 'wzory-x12', here: abD },
            // [EN] podkreślone podstawienie do wzoru, potem wynik (nie sam gotowy wynik)
            math: v + '₁ = ⟦(' + mB + ' − ' + surdText(s.q, s.t) + ') / (2 · ' + fmtParen(a, ctx) + ')⟧ = ' + open(' − ' + surdText(s.q, s.t), r1.text) + r1.text + ' ≈ ' + fmtApprox(r1.value) +
                '\n' + v + '₂ = ⟦(' + mB + ' + ' + surdText(s.q, s.t) + ') / (2 · ' + fmtParen(a, ctx) + ')⟧ = ' + open(' + ' + surdText(s.q, s.t), r2.text) + r2.text + ' ≈ ' + fmtApprox(r2.value)
        });
        sol.push({ text: r1.text, value: r1.value }, { text: r2.text, value: r2.value });
    }

    function plugPoly(c, r, ctx) { // [EN] W(1) = 1 − 6 + 11 − 6: wartość każdego wyrazu po wstawieniu r
        var out = '';
        for (var d = c.length - 1; d >= 0; d--) {
            if (isZero(c[d])) continue;
            var t = c[d];
            for (var k = 0; k < d; k++) t = mul(t, r);
            out += out ? (t.n < 0n ? ' − ' + fmt(neg(t), ctx) : ' + ' + fmt(t, ctx)) : fmt(t, ctx);
        }
        return out || '0';
    }
    function solveDegree(c, v, steps, ctx, sol) { // [EN] c = współczynniki; schodzi do stopnia 2
        while (c.length > 1 && isZero(c[c.length - 1])) c = c.slice(0, -1);
        if (c.length === 2) {
            sol.push({ r: neg(div(c[0], c[1])) });
            return;
        }
        if (c.length === 3) { solveQuadratic(c, v, steps, ctx, sol); return; }
        if (c.length < 2) return;
        var r = rationalRoot(c);
        if (!r) throw new NotSupported();
        var low = deflate(c, r);
        sol.push({ r: r });
        hornerSteps(c, v, ctx, r).forEach(function (st) { steps.push(st); });
        var lin = '(' + v + (r.n < 0n ? ' + ' + fmt(neg(r), ctx) : ' − ' + fmt(r, ctx)) + ')';
        steps.push({ akcja: 'zero', label: 'Przyrównuję każdy czynnik do zera', math: lin.slice(1, -1) + ' = 0 lub ' + polyText(low, v, ctx) + ' = 0\n' + v + ' = ' + fmt(r, ctx) + ' lub ' + polyText(low, v, ctx) + ' = 0' });
        solveDegree(low, v, steps, ctx, sol);
    }
    // [EN] rozkład jak w szkole → każdy czynnik = 0; null, gdy został czynnik stopnia ≥ 3 (wtedy zostaje sam Horner)
    function schoolSolve(c, v, steps, ctx) {
        var sf = schoolFactor(c, v, ctx);
        if (!sf || sf.factors.some(function (f) { return f.c.length > 3; })) return null;
        var out = steps.concat(sf.steps), sol = [];
        var zero = sf.factors.map(function (f) { return polyText(f.c, v, ctx) + ' = 0'; }).join(' lub ');
        var parts = sf.factors.map(function (f) { return f.c.length === 2 ? v + ' = ' + fmt(neg(f.c[0]), ctx) : polyText(f.c, v, ctx) + ' = 0'; }).join(' lub ');
        out.push({ akcja: 'zero', label: 'Przyrównuję każdy czynnik do zera', math: zero + (parts === zero ? '' : '\n' + parts) });
        sf.factors.forEach(function (f) {
            if (f.c.length === 2) sol.push({ r: neg(f.c[0]) });
            else solveQuadratic(f.c, v, out, ctx, sol);
        });
        return { steps: out, sol: sol };
    }
    // [EN] stopień ≥ 3: sposób szkolny (rozkład) i Horner jako dwa sposoby, gdy się różnią
    function solveHigher(c, v, steps, ctx, lhs, rhs) {
        var sch = schoolSolve(c, v, steps, ctx), hs = steps.slice(), hsol = [], hok = true;
        try { solveDegree(c, v, hs, ctx, hsol); } catch (e) { if (!(e instanceof NotSupported)) throw e; hok = false; }
        if (!sch && !hok) throw new NotSupported();
        if (!sch) return finishSolutions(hsol, v, lhs, rhs, hs, ctx);
        var res = finishSolutions(sch.sol, v, lhs, rhs, sch.steps, ctx);
        if (hok) {
            var resH = finishSolutions(hsol, v, lhs, rhs, hs, ctx);
            if (JSON.stringify(resH.explain.steps) !== JSON.stringify(res.explain.steps)) {
                res.explain.methods = [{ label: 'Rozkład na czynniki', variant: 'Zwykły rozkład', steps: res.explain.steps }, { label: 'Rozkład na czynniki', variant: 'Schemat Hornera', steps: resH.explain.steps }];
            }
        }
        return res;
    }
    function hornerSteps(c, v, ctx, r) { // [EN] pierwiastek wśród dzielników, schemat Hornera, iloczyn (r już znany)
        var steps = [], low = deflate(c, r);
        var lin = '(' + v + (r.n < 0n ? ' + ' + fmt(neg(r), ctx) : ' − ' + fmt(r, ctx)) + ')';
        // [EN] skąd kandydaci: dzielniki wyrazu wolnego (gdy przy najwyższej potędze stoi 1), raport E, R6
        var divs = isInt(c[0]) && eq(c[c.length - 1], ONE) && !isZero(c[0]) ? divisorsText(c[0]) : '';
        steps.push({
            label: 'Szukam pierwiastka wśród dzielników',
            math: 'W(' + v + ') = ' + polyText(c, v, ctx) + (divs ? '\ndzielniki ' + fmt(c[0], ctx) + ': ' + divs : '') + '\nW(' + fmt(r, ctx) + ') = ' + plugPoly(c, r, ctx) + ' = 0'
        });
        // [EN] schemat Hornera (spec sposobów, etap 2+3): współczynniki, iloczyny po skosie, sumy pod kreską
        var top = c.slice().reverse(), mid = [''], bot = [top[0]];
        for (var hi = 1; hi < top.length; hi++) { var m = mul(r, bot[hi - 1]); mid.push(m); bot.push(add(top[hi], m)); }
        var ht = { r: fmt(r, ctx), top: top.map(function (x) { return fmt(x, ctx); }), mid: mid.map(function (x) { return x === '' ? '' : fmt(x, ctx); }), bot: bot.map(function (x) { return fmt(x, ctx); }) };
        steps.push({
            label: 'Dzielę schematem Hornera',
            math: '⟦(' + polyText(c, v, ctx) + ') : ' + lin + '⟧ = ' + polyText(low, v, ctx),
            formula: { id: 'schemat-hornera', here: hornerHere(ht) },
            horner: ht
        });
        steps.push({ // [EN] W(r) = 0 → W dzieli się przez (x − r) (słownik: bezout)
            label: 'Zapisuję iloczyn',
            math: 'W(' + v + ') = ⟦' + lin + '(' + polyText(low, v, ctx) + ')⟧',
            formula: { id: 'bezout' }
        });
        return steps;
    }

    // ── Równania trygonometryczne (plan „jak Photomath”, pkt 6): sin/cos/tg(p·x) = wartość z tablicy ──
    var TRIG_NAME = { sin: 'sin', cos: 'cos', tan: 'tg' };
    function isTrig(n) { return !!n && n.k === 'fn' && !!TRIG_NAME[n.f] && hasVars(n.a); }
    function piText(r) { // [EN] ułamek π jak w zeszycie: π/6, 5π/6, −π/4, π, 2π, 0
        if (isZero(r)) return '0';
        var a = r.n < 0n ? -r.n : r.n, top = (a === 1n ? '' : a.toString()) + 'π';
        return (r.n < 0n ? '−' : '') + top + (r.d === 1n ? '' : '/' + r.d);
    }
    function kText(c) { // [EN] okres: kπ, 2kπ, kπ/2, 2kπ/3
        var top = (c.n === 1n ? '' : c.n.toString()) + 'kπ';
        return top + (c.d === 1n ? '' : '/' + c.d);
    }
    function nicePi(x) { // [EN] kąt (w radianach) jako ułamek π z mianownikiem 1, 2, 3, 4, 6 — albo null
        var r = x / Math.PI;
        for (var d = 1; d <= 12; d++) { var n = Math.round(r * d); if (Math.abs(r * d - n) < 1e-9) return R(BigInt(n), BigInt(d)); }
        return null;
    }
    function solveTrig(lhs, rhs, ctx) {
        var T = isTrig(lhs) ? lhs : rhs, other = T === lhs ? rhs : lhs;
        if (hasVars(other)) throw new NotSupported(); // shortcut: tylko trig(p·x) = liczba, rozszerzyć o sin x = cos x i równania kwadratowe w sinusie, gdy będzie potrzeba
        var t = collect(termsOf(T.a));
        if (t.length !== 1 || Object.keys(t[0].e).length !== 1 || t[0].e[Object.keys(t[0].e)[0]] !== 1 || !isInt(t[0].c) || t[0].c.n <= 0n) throw new NotSupported();
        var v = Object.keys(t[0].e)[0], p = t[0].c, a = evalNum(other, {}), name = TRIG_NAME[T.f], u = plain(T.a, ctx);
        if (!isFinite(a)) throw new NotSupported();
        var steps = [{ label: 'Równanie', math: show(lhs, ctx) + ' = ' + show(rhs, ctx) }];
        var title = 'Równanie trygonometryczne';
        if (T.f !== 'tan' && Math.abs(a) > 1 + 1e-12) {
            steps.push({ label: (T.f === 'sin' ? 'Sinus' : 'Cosinus') + ' przyjmuje wartości od −1 do 1', math: '−1 ≤ ' + name + '(' + u + ') ≤ 1,  ' + show(other, ctx) + (a > 0 ? ' > 1' : ' < −1') });
            steps.push({ label: 'Odpowiedź', math: 'Brak rozwiązań' });
            return done(title, 'Brak rozwiązań', null, steps);
        }
        var alpha = nicePi(T.f === 'sin' ? Math.asin(a) : T.f === 'cos' ? Math.acos(a) : Math.atan(a));
        var fn = T.f === 'sin' ? Math.sin : T.f === 'cos' ? Math.cos : Math.tan;
        if (!alpha || alpha.d > 6n) throw new NotSupported(); // [EN] tylko wartości z tablicy (0, ±1/2, ±√2/2, ±√3/2, ±1, ±√3, ±√3/3)
        steps.push({ akcja: 'kąt', label: 'Odczytuję kąt z tablicy', math: '⟦' + name + '(' + piText(alpha) + ')⟧ = '
            // [EN] S152: kąt spoza tablicy przez kąt z tablicy: sin(−π/6) = −sin(π/6), cos(2π/3) = −cos(π/3)
            + (T.f !== 'cos' && alpha.n < 0n ? '−' + name + '(' + piText(neg(alpha)) + ') = ' : T.f === 'cos' && a < -1e-12 && !eq(alpha, ONE) ? 'cos(π − ' + piText(sub(ONE, alpha)) + ') = −cos(' + piText(sub(ONE, alpha)) + ') = ' : '')
            + show(other, ctx), formula: { id: 'wartosci-trygonometryczne' } });
        // [EN] serie rozwiązań dla argumentu u: {base, period} — wielokrotności π
        var TWO = R(2n), fams;
        if (T.f === 'tan') fams = [{ b: alpha, k: ONE }];
        else if (T.f === 'sin') {
            fams = Math.abs(Math.abs(a) - 1) < 1e-12 ? [{ b: alpha, k: TWO }] : isZero(alpha) ? [{ b: ZERO, k: ONE }] : [{ b: alpha, k: TWO }, { b: sub(ONE, alpha), k: TWO }];
        } else {
            fams = isZero(alpha) || eq(alpha, ONE) ? [{ b: alpha, k: TWO }] : Math.abs(a) < 1e-12 ? [{ b: alpha, k: ONE }] : [{ b: alpha, k: TWO }, { b: neg(alpha), k: TWO }];
        }
        var series = function (f, scale, mark) { var b = div(f.b, scale), k = div(f.k, scale), kt = mark ? '⟦' + kText(k) + '⟧' : kText(k); return isZero(b) ? kt : piText(b) + ' + ' + kt; };
        var line = function (lhsT, scale, mark) { return fams.map(function (f) { return lhsT + ' = ' + series(f, scale, mark); }).join(' lub '); };
        // [EN] skąd drugi kąt (S42): sin α = sin(π − α), cos α = cos(−α)
        var second = fams.length === 2 && T.f === 'sin' ? 'π − ' + (alpha.n < 0n ? '(' + piText(alpha) + ')' : piText(alpha)) + ' = ' + piText(fams[1].b) + '\n' : '';
        var st2 = { akcja: 'okres', label: 'Zapisuję wszystkie rozwiązania', math: second + line(u, ONE, true) + '\nk ∈ ℤ', formula: { id: 'okresowosc' } }; // [EN] kolor na okresie
        if (fams.length === 2) st2.trig = T.f;
        steps.push(st2);
        if (!eq(p, ONE)) steps.push({ akcja: 'okres', label: 'Wyliczam ' + v, math: line(v, p) + '\nk ∈ ℤ' });
        fams.forEach(function (f) { // [EN] bezpiecznik: każda seria spełnia równanie dla kilku k
            for (var k = -2; k <= 2; k++) {
                var x = (toNum(f.b) + toNum(f.k) * k) * Math.PI / toNum(p), val = fn(toNum(p) * x);
                if (!(Math.abs(val - a) < 1e-9 * (1 + Math.abs(a)))) throw new NotSupported();
            }
        });
        var text = line(v, p) + ', k ∈ ℤ'; // [EN] na ekranik wyniku w jednej linii; w krokach k ∈ ℤ w osobnej linii
        steps.push({ label: 'Odpowiedź', math: line(v, p) + '\nk ∈ ℤ' });
        return done(title, text, null, steps);
    }
    // [EN] łączenie serii (wielokrotności π): x = kπ i x = kπ/2 → x = kπ/2; π/6, 5π/6, 7π/6, 11π/6 + 2kπ → ±π/6 + kπ
    /** @param {Rat} x @param {Rat} L */
    function modR(x, L) { var t = /** @type {Rat} */ (div(x, L)), f = t.n / t.d; if (t.n < 0n && t.n % t.d !== 0n) f -= 1n; return sub(x, mul(R(f), L)); }
    function mergeSeries(fams) { // [EN] [{b, k}] → krótsza lista albo null
        if (fams.length < 2) return null;
        var L = fams.reduce(function (acc, f) { return R(acc.n / gcd(acc.n, f.k.n) * f.k.n, gcd(acc.d, f.k.d)); }, fams[0].k);
        var U = [], has = function (x) { return U.some(function (u) { return eq(u, x); }); };
        for (var i = 0; i < fams.length; i++) {
            var cnt = div(L, fams[i].k);
            if (!isInt(cnt) || cnt.n > 24n) return null;
            for (var j = 0n; j < cnt.n; j++) { var r = modR(add(fams[i].b, mul(R(j), fams[i].k)), L); if (!has(r)) U.push(r); }
        }
        for (var m = Math.min(U.length, 2); m >= 1; m--) { // [EN] najwyżej połowa okresu: 3 serie co 2π zostają jak w kluczu CKE
            if (U.length % m) continue;
            var P = div(L, R(BigInt(m)));
            if (!U.every(function (u) { return has(modR(add(u, P), L)); })) continue;
            if (U.length / m >= fams.length) return null;
            return U.filter(function (u) { return cmp(u, P) < 0; }).map(function (u) {
                var w = sub(u, P); // [EN] najmniejszy co do wartości bezwzględnej przedstawiciel: −π/6 zamiast 5π/6 przy okresie π
                return { b: cmp(neg(w), u) < 0 ? w : u, k: P };
            }).sort(function (a, b) { return cmp(a.b, b.b); });
        }
        return null;
    }
    function seriesText(v, f) { return v + ' = ' + (isZero(f.b) ? kText(f.k) : piText(f.b) + ' + ' + kText(f.k)); }
    function parseSeries(t) { // [EN] „π/6 + 2kπ”, „−π/4 + kπ”, „2kπ/3” → {b, k} albo null
        var m = /^(?:(−)?(\d*)π(?:\/(\d+))? \+ )?(\d*)kπ(?:\/(\d+))?$/.exec(t);
        if (!m) return null;
        var b = m[0].indexOf('+') < 0 ? ZERO : R(BigInt((m[1] ? '-' : '') + (m[2] || '1')), BigInt(m[3] || '1'));
        return { b: b, k: R(BigInt(m[4] || '1'), BigInt(m[5] || '1')) };
    }
    // [EN] krok „Łączę serie rozwiązań”, gdy się da; zwraca teksty serii do odpowiedzi
    function mergedLines(v, fams, steps) {
        var mg = mergeSeries(fams);
        if (!mg) return fams.map(function (f) { return seriesText(v, f); });
        var lines = mg.map(function (f) { return seriesText(v, f); });
        steps.push({ label: 'Łączę serie rozwiązań', math: fams.map(function (f) { return seriesText(v, f); }).join(' lub ') + '\n' + lines.join(' lub ') + '\nk ∈ ℤ', formula: { id: 'okresowosc' } });
        return lines;
    }
    // [EN] składniki sumy ze znakiem: 2sin(x) − 1 → [{2sin(x), +}, {1, −}]; nawias zostaje jednym składnikiem
    function signedParts(n, s, out) {
        if (!n.paren && (n.k === 'add' || n.k === 'sub')) { signedParts(n.a, s, out); signedParts(n.b, n.k === 'sub' ? -s : s, out); }
        else if (!n.paren && n.k === 'neg') signedParts(n.a, -s, out);
        else if (!(n.k === 'num' && isZero(n.v))) out.push({ n: n, s: s }); // [EN] „= 0” nie jest składnikiem
        return out;
    }
    function sumNode(parts) { // [EN] z powrotem w drzewo; pusta lista = 0
        if (!parts.length) return { k: 'num', v: ZERO };
        return parts.slice(1).reduce(function (acc, p) { return { k: p.s > 0 ? 'add' : 'sub', a: acc, b: p.n }; }, parts[0].s > 0 ? parts[0].n : { k: 'neg', a: parts[0].n });
    }
    function trigFactor(n) { // [EN] k · trig(u) ze stałym wymiernym k, albo null
        var k;
        try {
            if (isTrig(n)) return { T: n, k: ONE };
            if (n.k === 'mul' && isTrig(n.b) && !hasVars(n.a)) return { T: n.b, k: evalExact(n.a, {}) };
            if (n.k === 'mul' && isTrig(n.a) && !hasVars(n.b)) return { T: n.a, k: evalExact(n.b, {}) };
            if (n.k === 'div' && isTrig(n.a) && !hasVars(n.b)) { k = evalExact(n.b, {}); return isZero(k) ? null : { T: n.a, k: div(ONE, k) }; }
        } catch (e) { if (e instanceof NotSupported) return null; throw e; }
        return null;
    }
    function coefText(k, ctx) { return eq(k, ONE) ? '' : eq(k, neg(ONE)) ? '−' : isInt(k) ? fmt(k, ctx) : '(' + fmt(k, ctx) + ')'; }
    // [EN] a · sin(px) + b = c (szkoła): liczby na prawo, dzielę przez a, dalej sin(px) = liczba z tablicy
    function solveLinearTrig(lhs, rhs, ctx) {
        var L = signedParts(lhs, 1, []), P = signedParts(rhs, 1, []);
        var withT = L.concat(P).filter(function (p) { return hasVars(p.n); });
        if (withT.length !== 1) return null;
        var steps = [{ label: 'Równanie', math: show(lhs, ctx) + ' = ' + show(rhs, ctx) }];
        if (L.indexOf(withT[0]) < 0) { var sw = L; L = P; P = sw; steps.push({ label: 'Zamieniam strony', math: show(rhs, ctx) + ' = ' + show(lhs, ctx) }); }
        var tf = trigFactor(withT[0].n);
        if (!tf || isZero(tf.k)) return null;
        var T = tf.T, k = withT[0].s > 0 ? tf.k : neg(tf.k);
        if (L.length === 1 && eq(k, ONE)) return null; // [EN] sin(px) = liczba: zwykła ścieżka solveTrig
        var moved = P.concat(L.filter(function (p) { return p !== withT[0]; }).map(function (p) { return { n: p.n, s: -p.s }; }));
        var C, exact = null;
        try { exact = moved.reduce(function (acc, p) { return add(acc, p.s > 0 ? evalExact(p.n, {}) : neg(evalExact(p.n, {}))); }, ZERO); } catch (e) { if (!(e instanceof NotSupported)) throw e; }
        C = exact ? { k: 'num', v: exact } : sumNode(moved);
        var kT = coefText(k, ctx) + show(T, ctx);
        if (L.length > 1) steps.push({ label: 'Przenoszę liczby na prawo', math: kT + ' = ' + show(sumNode(moved), ctx) + (exact && show(sumNode(moved), ctx) !== fmt(exact, ctx) ? ' = ' + fmt(exact, ctx) : '') });
        var val = C, k0 = k;
        if (!eq(k, ONE)) {
            if (exact) val = { k: 'num', v: div(exact, k) };
            else {
                if (k.n < 0n) { C = C.k === 'neg' ? C.a : { k: 'neg', a: C }; k = neg(k); }
                val = eq(k, ONE) ? C : C.k === 'neg' ? { k: 'neg', a: { k: 'div', a: C.a, b: { k: 'num', v: k } } } : { k: 'div', a: C, b: { k: 'num', v: k } };
            }
            var inv = div(ONE, k0); // [EN] sin(x)/2: mnożę przez 2, a nie dzielę przez 1/2
            steps.push({ label: isInt(inv) && !isInt(k0) ? 'Mnożę obie strony przez ' + fmt(inv, ctx) : 'Dzielę obie strony przez ' + fmt(k0, ctx), math: show(T, ctx) + ' = ' + show(val, ctx) });
        }
        var r = solveTrig(T, val, ctx);
        return done(r.explain.title, r.text, r.value, steps.concat(r.explain.steps.slice(1)));
    }
    // [EN] a·sin(u) + b·cos(u) = 0 → tg(u) = −b/a (szkoła: dzielę przez cos u, bo cos u = 0 nie daje rozwiązania)
    function solveSinCos(lhs, rhs, ctx) {
        var all = signedParts(lhs, 1, []).concat(signedParts(rhs, 1, []).map(function (p) { return { n: p.n, s: -p.s }; }));
        if (all.length !== 2) return null;
        var fs = all.map(function (p) { var t = trigFactor(p.n); return t && { T: t.T, k: p.s > 0 ? t.k : neg(t.k) }; });
        if (!fs[0] || !fs[1]) return sinCosSurd(all, lhs, rhs, ctx);
        var S = fs[0].T.f === 'sin' ? fs[0] : fs[1].T.f === 'sin' ? fs[1] : null, Cc = S === fs[0] ? fs[1] : fs[0];
        if (!S || Cc.T.f !== 'cos' || show(S.T.a, {}) !== show(Cc.T.a, {})) return null;
        var u = plain(S.T.a, ctx), a = S.k, b = neg(Cc.k), sinT = 'sin(' + u + ')', cosT = 'cos(' + u + ')';
        var steps = [{ label: 'Równanie', math: show(lhs, ctx) + ' = ' + show(rhs, ctx) }];
        var shaped = coefText(a, ctx) + sinT + ' = ' + coefText(b, ctx) + cosT;
        if (shaped !== steps[0].math) steps.push({ label: 'Przenoszę cosinus na prawo', math: shaped });
        steps.push({ label: 'Zastrzegam ' + cosT + ' ≠ 0', math: cosT + ' ≠ 0' });
        var q = div(b, a), tg = { k: 'fn', f: 'tan', a: S.T.a };
        steps.push({ label: 'Dzielę obie strony przez ' + (eq(a, ONE) ? '' : coefText(a, ctx)) + cosT,
            math: '⟦' + sinT + '/' + cosT + '⟧ = ' + fmt(q, ctx) + '\ntg(' + u + ') = ' + fmt(q, ctx), formula: { id: 'tg-iloraz' } });
        var r = solveTrig(tg, { k: 'num', v: q }, ctx);
        return done(r.explain.title, r.text, r.value, steps.concat(r.explain.steps.slice(1)));
    }
    // [EN] √3·sin x = cos x: liczba niewymierna przy funkcji; tg z tablicy rozpoznaję po wartości (1, √3, √3/3 ze znakiem)
    function sinCosSurd(all, lhs, rhs, ctx) {
        var fac = function (p) {
            var n = p.n, T = null, kn = null;
            if (isTrig(n)) { T = n; kn = { k: 'num', v: ONE }; }
            else if (n.k === 'mul' && isTrig(n.b) && !hasVars(n.a)) { T = n.b; kn = n.a; }
            else if (n.k === 'mul' && isTrig(n.a) && !hasVars(n.b)) { T = n.a; kn = n.b; }
            if (!T) return null;
            var kv = evalNum(kn, {}) * p.s;
            return isFinite(kv) && kv !== 0 ? { T: T, kv: kv, kn: kn, s: p.s } : null;
        };
        var fs = all.map(fac);
        if (!fs[0] || !fs[1]) return null;
        var S = fs[0].T.f === 'sin' ? fs[0] : fs[1].T.f === 'sin' ? fs[1] : null, Cc = S === fs[0] ? fs[1] : fs[0];
        if (!S || Cc.T.f !== 'cos' || show(S.T.a, {}) !== show(Cc.T.a, {})) return null;
        var qv = -Cc.kv / S.kv, TAB = /** @type {[string, number][]} */ ([['1', 1], ['√3', Math.sqrt(3)], ['√3/3', Math.sqrt(3) / 3]]), hit = null;
        TAB.forEach(function (t) { if (Math.abs(Math.abs(qv) - t[1]) < 1e-12) hit = (qv < 0 ? '−' : '') + t[0]; });
        if (!hit) return null;
        var u = plain(S.T.a, ctx), sinT = 'sin(' + u + ')', cosT = 'cos(' + u + ')';
        var cT = function (f, sg) { var t = show(f.kn, ctx); t = t === '1' ? '' : t; return (f.s * sg < 0 ? '−' : '') + t; };
        var steps = [{ label: 'Równanie', math: show(lhs, ctx) + ' = ' + show(rhs, ctx) }];
        var shaped = cT(S, 1) + sinT + ' = ' + cT(Cc, -1) + cosT;
        if (shaped !== steps[0].math.replace(/ · /g, '')) steps.push({ label: 'Przenoszę cosinus na prawo', math: shaped });
        steps.push({ label: 'Zastrzegam ' + cosT + ' ≠ 0', math: cosT + ' ≠ 0' });
        var aT = cT(S, 1), bT = cT(Cc, -1) || '1', raw = (bT === '−' ? '−1' : bT) + (aT === '' ? '' : '/' + (aT === '−' ? '(−1)' : /^−/.test(aT) ? '(' + aT + ')' : aT));
        steps.push({ label: 'Dzielę obie strony przez ' + (aT === '' ? '' : aT) + cosT,
            math: '⟦' + sinT + '/' + cosT + '⟧ = ' + raw + (raw === hit ? '' : ' = ' + hit) + '\ntg(' + u + ') = ' + hit, formula: { id: 'tg-iloraz' } });
        var r = solveTrig({ k: 'fn', f: 'tan', a: S.T.a }, parseTokens(tokenize(hit.replace(/−/g, '-'), {})), ctx);
        return done(r.explain.title, r.text, r.value, steps.concat(r.explain.steps.slice(1)));
    }
    // [EN] sin(p₁x) = sin(p₂x), cos(p₁x) = cos(p₂x): równość kątów z dokładnością do okresu (i symetrii)
    function solveSameTrig(lhs, rhs, ctx) {
        if (!isTrig(lhs) || !isTrig(rhs) || lhs.f !== rhs.f || lhs.f === 'tan') return null;
        var lin = function (n) { var t = collect(termsOf(n)); return t.length === 1 && Object.keys(t[0].e).length === 1 && t[0].e[Object.keys(t[0].e)[0]] === 1 && isInt(t[0].c) ? { v: Object.keys(t[0].e)[0], p: t[0].c } : null; };
        var A, B;
        try { A = lin(lhs.a); B = lin(rhs.a); } catch (e) { if (e instanceof NotSupported) return null; throw e; }
        if (!A || !B || A.v !== B.v || eq(A.p, B.p)) return null;
        var v = A.v, uA = plain(lhs.a, ctx), uB = plain(rhs.a, ctx), name = TRIG_NAME[lhs.f], TWO = R(2n);
        var steps = [{ label: 'Równanie', math: show(lhs, ctx) + ' = ' + show(rhs, ctx) }];
        // [EN] rodziny: p₁x = s·p₂x + b + 2kπ → x = b/(p₁ − s·p₂) + 2kπ/|p₁ − s·p₂|
        var fams = lhs.f === 'sin' ? [{ s: 1, b: ZERO, t: uA + ' = ' + uB + ' + 2kπ' }, { s: -1, b: ONE, t: uA + ' = π − ' + uB + ' + 2kπ' }]
            : [{ s: 1, b: ZERO, t: uA + ' = ' + uB + ' + 2kπ' }, { s: -1, b: ZERO, t: uA + ' = −' + uB + ' + 2kπ' }];
        steps.push({ akcja: 'kąt', label: 'Porównuję kąty', math: fams.map(function (f) { return f.t; }).join(' lub ') + '\nk ∈ ℤ', formula: { id: lhs.f === 'sin' ? 'rownosc-sinusow' : 'rownosc-cosinusow' } });
        var series = fams.map(function (f) {
            var d = f.s > 0 ? sub(A.p, B.p) : add(A.p, B.p), ad = d.n < 0n ? neg(d) : d, b = div(f.b, d), k = div(TWO, ad);
            if (isZero(d)) throw new NotSupported();
            return { b: b, k: k, rows: (fmt(d, ctx) === '1' ? '' : fmt(d, ctx)) + v + ' = ' + (isZero(f.b) ? '' : piText(f.b) + ' + ') + '2kπ' };
        });
        steps.push({ akcja: 'okres', label: 'Wyliczam ' + v, math: series.map(function (s) { return s.rows; }).join(' lub ') + '\n' + series.map(function (s) { return v + ' = ' + (isZero(s.b) ? kText(s.k) : piText(s.b) + ' + ' + kText(s.k)); }).join(' lub ') + '\nk ∈ ℤ' });
        var fn = lhs.f === 'sin' ? Math.sin : Math.cos;
        series.forEach(function (s) { // [EN] bezpiecznik: kilka k z każdej serii spełnia równanie
            for (var k = -2; k <= 2; k++) { var x = (toNum(s.b) + toNum(s.k) * k) * Math.PI; if (Math.abs(fn(toNum(A.p) * x) - fn(toNum(B.p) * x)) > 1e-9) throw new NotSupported(); }
        });
        var line = mergedLines(v, series, steps);
        steps.push({ label: 'Odpowiedź', math: line.join(' lub\n') + '\nk ∈ ℤ' });
        return done('Równanie trygonometryczne', line.join(' lub ') + ', k ∈ ℤ', null, steps);
    }

    // ── Funkcje (etap B, partia 1): dziedzina, parzystość, złożenie, odwrotna ──
    function stripF(src) { return src.replace(/^(?:f\s*\(\s*[a-z]\s*\)|y)\s*=\s*/, ''); }
    function substV(n, v, repl) { // [EN] v → repl (w nawiasie); jak plugIn, ale z wyrażeniem
        // [EN] nawias tylko tam, gdzie zmienia sens: suma, minus, ułamek, iloczyn, liczba ujemna; podstawa potęgi zawsze
        var atom = repl.k === 'var' || repl.k === 'fn' || repl.k === 'sqrt' || repl.k === 'abs' || repl.k === 'pow' || repl.k === 'num' && repl.v.n >= 0n && isInt(repl.v);
        if (n.k === 'var' && n.v === v) return Object.assign({}, repl, { paren: !atom });
        if (!n.a) return n;
        var out = Object.assign({}, n);
        out.a = n.k === 'pow' && n.a.k === 'var' && n.a.v === v ? Object.assign({}, repl, { paren: repl.k !== 'var' }) : substV(n.a, v, repl);
        if (n.b) out.b = substV(n.b, v, repl);
        if (n.k === 'mul' && n.implicit) out.implicit = false;
        return out;
    }
    function envOf(v, x) { var e = {}; e[v] = x; return e; }
    function near(a, b) { return isFinite(a) && isFinite(b) && Math.abs(a - b) < 1e-9 * (1 + Math.abs(a) + Math.abs(b)); }
    // [EN] warunki dziedziny: mianownik ≠ 0, pod √ ≥ 0, pod logarytmem > 0, tg/ctg bez zer cosinusa/sinusa, arcsin/arccos od −1 do 1
    function domainConds(n, out) {
        if (!n || typeof n !== 'object') return out;
        if (n.k === 'div' && hasVars(n.b)) out.push({ kind: 'den', w: n.b });
        if (n.k === 'sqrt' && hasVars(n.a)) out.push({ kind: 'rad', w: n.a });
        if (n.k === 'fn' && hasVars(n.a)) { // [EN] warunek bierze się z rejestru (dom), nie z listy nazw
            var F = n.f === 'logb' ? { dom: 'pos' } : n.f === 'sgn' ? { dom: 'R' } : FNS.byId[n.f];
            if (!F) throw new NotSupported();
            if (F.dom === 'pos') out.push({ kind: 'log', w: n.a });
            else if (F.dom === 'unit') out.push({ kind: 'arc', w: n.a, f: n.f });
            else if (F.dom === 'cos≠0' || F.dom === 'sin≠0') out.push({ kind: 'trig', zero: F.dom.slice(0, 3), w: n.a, f: n.f });
            else if (F.dom !== 'R') out.push({ kind: F.dom, w: n.a, f: n.f });
        }
        if (n.k === 'pow' && hasVars(n.a) && !(n.b.k === 'num' && isInt(n.b.v) && n.b.v.n > 0n)) throw new NotSupported();
        if (n.k === 'pow' && hasVars(n.b) && hasVars(n.a)) throw new NotSupported();
        domainConds(n.a, out); domainConds(n.b, out);
        return out;
    }
    function zerosOf(w, rhs) { // [EN] dokładne rozwiązania w = rhs przez zwykłe równanie; [] = brak
        return innerSolve(plain(w, {}).replace(/−/g, '-') + ' = ' + (rhs || '0')).sols;
    }
    // [EN] zbiór {x: ok(x)} z punktów krytycznych: przedziały między nimi i same punkty sprawdzone wprost
    function domSet(ok, pts) {
        pts = pts.slice().sort(function (a, b) { return a.value - b.value; }).filter(function (p, i, all) { return !i || Math.abs(p.value - all[i - 1].value) > 1e-12; });
        var k = pts.length, mids = k ? [pts[0].value - 1].concat(pts.slice(1).map(function (p, i) { return (pts[i].value + p.value) / 2; }), [pts[k - 1].value + 1]) : [0.5];
        var inI = mids.map(ok), inP = pts.map(function (p) { return ok(p.value); });
        if (inI.every(Boolean)) return inP.every(Boolean) ? 'ℝ' : 'ℝ \\ {' + pts.filter(function (_, i) { return !inP[i]; }).map(function (p) { return p.text; }).join(', ') + '}';
        // [EN] kawałki po kolei: przedział, punkt, przedział…; włączone sklejam, wyłączony kończy przedział
        var pieces = [], parts = [], start = null, last = null;
        for (var i = 0; i <= k; i++) { pieces.push({ I: true, i: i, inc: inI[i] }); if (i < k) pieces.push({ I: false, i: i, inc: inP[i] }); }
        var close = function () {
            if (!last.I && start === '⟨' + pts[last.i].text) parts.push('{' + pts[last.i].text + '}');
            else parts.push(start + ', ' + (last.I ? (last.i === k ? '+∞)' : pts[last.i].text + ')') : pts[last.i].text + '⟩'));
            start = null;
        };
        pieces.forEach(function (pc) {
            if (pc.inc) { if (start === null) start = pc.I ? (pc.i === 0 ? '(−∞' : '(' + pts[pc.i - 1].text) : '⟨' + pts[pc.i].text; last = pc; }
            else if (start !== null) close();
        });
        if (start !== null) close();
        return parts.length ? parts.join(' ∪ ') : '∅';
    }
    // [EN] C3: liniowy argument z możliwym przesunięciem przez π: p·v + qr + qp·π (p ≠ 0 wymierne) → {v, p, qr, qp} albo null
    function linArgPi(u) {
        function walk(n) {
            if (!n) return null;
            if (n.k === 'num') return { v: null, p: ZERO, qr: n.v, qp: ZERO };
            if (n.k === 'const') return n.v === 'pi' ? { v: null, p: ZERO, qr: ZERO, qp: ONE } : null;
            if (n.k === 'var') return { v: n.v, p: ONE, qr: ZERO, qp: ZERO };
            if (n.k === 'neg') { var a = walk(n.a); return a ? { v: a.v, p: neg(a.p), qr: neg(a.qr), qp: neg(a.qp) } : null; }
            if (n.k === 'add' || n.k === 'sub') {
                var l = walk(n.a), r = walk(n.b);
                if (!l || !r || (l.v && r.v && l.v !== r.v)) return null;
                var s = n.k === 'sub' ? neg : function (x) { return x; };
                return { v: l.v || r.v, p: add(l.p, s(r.p)), qr: add(l.qr, s(r.qr)), qp: add(l.qp, s(r.qp)) };
            }
            if (n.k === 'mul') {
                var ml = walk(n.a), mr = walk(n.b);
                if (!ml || !mr) return null;
                var c = null, o = null;
                if (!ml.v && isZero(ml.qp)) { c = ml.qr; o = mr; }
                else if (!mr.v && isZero(mr.qp)) { c = mr.qr; o = ml; }
                else return null;
                return { v: o.v, p: mul(c, o.p), qr: mul(c, o.qr), qp: mul(c, o.qp) };
            }
            if (n.k === 'div') {
                var dl = walk(n.a), dr = walk(n.b);
                if (!dl || !dr || dr.v || !isZero(dr.qp) || isZero(dr.qr)) return null;
                return { v: dl.v, p: div(dl.p, dr.qr), qr: div(dl.qr, dr.qr), qp: div(dl.qp, dr.qr) };
            }
            return null;
        }
        var res = walk(u);
        return res && res.v && !isZero(res.p) ? res : null;
    }
    // [EN] seria okresowa x = qr + qp·π + k·m·π (m ∈ ℤ, k > 0 wymierne)
    function perSerText(s) {
        var kt = kText(s.k);
        if (isZero(s.qr) && isZero(s.qp)) return kt;
        return epText(epMk(s.qr, s.qp)) + ' + ' + kt;
    }
    function mapArgSeries(L, baseFams) {
        var ap = L.p.n < 0n ? neg(L.p) : L.p;
        return baseFams.map(function (f) {
            var k = div(f.k, ap), qr = div(neg(L.qr), L.p), qp = modR(div(sub(f.b, L.qp), L.p), k);
            return { qr: qr, qp: qp, k: k };
        });
    }
    function inPeriodic(x, perList) {
        return perList.some(function (s) {
            var t = (x - toNum(s.qr) - toNum(s.qp) * Math.PI) / (toNum(s.k) * Math.PI);
            return Math.abs(t - Math.round(t)) < 1e-9;
        });
    }
    // [EN] C3: mianownik trygonometryczny a·trig(p·x + q) + b = 0 → {series, neverZero?} albo null
    function trigDenSeries(w, v) {
        var parts = signedParts(Object.assign({}, w, { paren: false }), 1, []), varParts = parts.filter(function (p) { return hasVars(p.n); }), constParts = parts.filter(function (p) { return !hasVars(p.n); });
        if (varParts.length !== 1) return null;
        var vp = varParts[0], n = vp.n, fnNode = null, coefNode = /** @type {MNode} */ ({ k: 'num', v: ONE });
        if (n.k === 'fn') fnNode = n;
        else if (n.k === 'mul' && n.b.k === 'fn' && !hasVars(n.a)) { fnNode = n.b; coefNode = n.a; }
        else if (n.k === 'mul' && n.a.k === 'fn' && !hasVars(n.b)) { fnNode = n.a; coefNode = n.b; }
        else if (n.k === 'div' && n.a.k === 'fn' && !hasVars(n.b)) { fnNode = n.a; coefNode = { k: 'div', a: { k: 'num', v: ONE }, b: n.b }; }
        if (!fnNode || ['sin', 'cos', 'tan', 'cot'].indexOf(fnNode.f) < 0) return null;
        var L = linArgPi(fnNode.a);
        if (!L || L.v !== v) return null;
        var aQs = qsFromAst(coefNode), bVal = 0;
        if (!aQs) return null;
        var aNum = (vp.s < 0 ? -1 : 1) * qsNum(aQs);
        if (Math.abs(aNum) < 1e-12) return null;
        for (var i = 0; i < constParts.length; i++) {
            var cq = qsFromAst(constParts[i].n);
            if (!cq) return null;
            bVal += (constParts[i].s < 0 ? -1 : 1) * qsNum(cq);
        }
        var rhs = -bVal / aNum, TWO = R(2n), baseFams, alpha;
        if ((fnNode.f === 'sin' || fnNode.f === 'cos') && Math.abs(rhs) > 1 + 1e-12) return { series: [], neverZero: true };
        if (fnNode.f === 'tan') {
            alpha = nicePi(Math.atan(rhs));
            if (!alpha || alpha.d > 6n) return null;
            baseFams = [{ b: alpha, k: ONE }];
        } else if (fnNode.f === 'cot') {
            alpha = Math.abs(rhs) < 1e-12 ? R(1n, 2n) : nicePi(Math.atan(1 / rhs));
            if (!alpha || alpha.d > 6n) return null;
            baseFams = [{ b: alpha, k: ONE }];
        } else if (fnNode.f === 'sin') {
            alpha = nicePi(Math.asin(rhs));
            if (!alpha || alpha.d > 6n) return null;
            baseFams = Math.abs(Math.abs(rhs) - 1) < 1e-12 ? [{ b: alpha, k: TWO }] : isZero(alpha) ? [{ b: ZERO, k: ONE }] : [{ b: alpha, k: TWO }, { b: sub(ONE, alpha), k: TWO }];
        } else {
            alpha = nicePi(Math.acos(rhs));
            if (!alpha || alpha.d > 6n) return null;
            baseFams = isZero(alpha) || eq(alpha, ONE) ? [{ b: alpha, k: TWO }] : Math.abs(rhs) < 1e-12 ? [{ b: R(1n, 2n), k: ONE }] : [{ b: alpha, k: TWO }, { b: neg(alpha), k: TWO }];
        }
        return { series: mapArgSeries(L, baseFams), neverZero: false };
    }
    function solveDomain(src) {
        var ast = parseTokens(tokenize(stripF(src), { calculus: true })), ctx = { dec: hasDecimal(ast) }, v = firstVar(ast);
        if (!v) throw new NotSupported();
        var conds = domainConds(ast, []), steps = [{ label: 'Funkcja', math: 'f(' + v + ') = ' + show(ast, ctx) }], pts = [], seen = {};
        var zero = { k: 'num', v: ZERO };
        var perList = [], nonPerChecks = [], stepCount = 0;
        var addPer = function (s) {
            if (!perList.some(function (q) { return eq(q.qr, s.qr) && eq(q.qp, s.qp) && eq(q.k, s.k); })) perList.push(s);
        };
        conds.forEach(function (c) {
            var key = c.kind + (c.zero || '') + show(c.w, ctx);
            if (seen[key]) return;
            seen[key] = true;
            stepCount++;
            var w = plain(c.w, ctx);
            if (c.kind === 'trig') {
                var L = linArgPi(c.w);
                if (!L || L.v !== v) throw new NotSupported();
                var isT = c.zero === 'cos', base = isT ? R(1n, 2n) : ZERO;
                var mapped = mapArgSeries(L, [{ b: base, k: ONE }]), ser = perSerText(mapped[0]);
                mapped.forEach(addPer);
                steps.push({ label: (isT ? 'Cosinus' : 'Sinus') + ' w mianowniku ' + { tan: 'tangensa', cot: 'cotangensa', sec: 'secansa', csc: 'cosecansa' }[c.f] + ' nie może być zerem',
                    math: (isT ? 'cos(' : 'sin(') + w + ') ≠ 0\n' + w + ' ≠ ' + (isT ? 'π/2 + kπ' : 'kπ') + (w === v ? '' : '\n' + v + ' ≠ ' + ser) + ', k ∈ ℤ', formula: { id: 'dziedzina' } });
                return;
            }
            if (c.kind === 'arc') {
                var zs = zerosOf(c.w, '1').concat(zerosOf(c.w, '-1'));
                pts = pts.concat(zs);
                var inn = function (x) { var y = evalNum(c.w, envOf(v, x)); return isFinite(y) && Math.abs(y) <= 1 + 1e-12; };
                nonPerChecks.push(inn);
                steps.push({ label: 'Pod arcus ' + (c.f === 'asin' ? 'sinusem' : 'cosinusem') + ' liczba od −1 do 1', math: '−1 ≤ ' + w + ' ≤ 1\n' + v + ' ∈ ' + domSet(inn, zs), formula: { id: 'dziedzina' } });
                return;
            }
            if (c.kind === 'open-unit' || c.kind === 'abs-ge1' || c.kind === 'abs-gt1') {
                var zs2 = zerosOf(c.w, '1').concat(zerosOf(c.w, '-1'));
                pts = pts.concat(zs2);
                var inn2 = c.kind === 'open-unit'
                    ? function (x) { var y = evalNum(c.w, envOf(v, x)); return isFinite(y) && Math.abs(y) < 1 - 1e-12; }
                    : c.kind === 'abs-ge1'
                        ? function (x) { var y = evalNum(c.w, envOf(v, x)); return isFinite(y) && Math.abs(y) >= 1 - 1e-12; }
                        : function (x) { var y = evalNum(c.w, envOf(v, x)); return isFinite(y) && Math.abs(y) > 1 + 1e-12; };
                nonPerChecks.push(inn2);
                var lbl2 = c.kind === 'open-unit'
                    ? 'Argument funkcji ' + FNS.show(c.f) + ' musi leżeć między −1 a 1'
                    : 'Moduł argumentu funkcji ' + FNS.show(c.f) + (c.kind === 'abs-ge1' ? ' musi być co najmniej 1' : ' musi być większy od 1');
                var cond2 = c.kind === 'open-unit' ? '−1 < ' + w + ' < 1' : '|' + w + (c.kind === 'abs-ge1' ? '| ≥ 1' : '| > 1');
                steps.push({ label: lbl2, math: cond2 + '\n' + v + ' ∈ ' + domSet(inn2, zs2), formula: { id: 'dziedzina' } });
                return;
            }
            if (c.kind === 'ge1') {
                var zs1 = zerosOf(c.w, '1');
                pts = pts.concat(zs1);
                var inn1 = function (x) { var y = evalNum(c.w, envOf(v, x)); return isFinite(y) && y >= 1 - 1e-12; };
                nonPerChecks.push(inn1);
                steps.push({ label: 'Argument funkcji ' + FNS.show(c.f) + ' musi być co najmniej 1', math: w + ' ≥ 1\n' + v + ' ∈ ' + domSet(inn1, zs1), formula: { id: 'dziedzina' } });
                return;
            }
            if (c.kind === 'unit-pos') {
                var zsU = zerosOf(c.w).concat(zerosOf(c.w, '1'));
                pts = pts.concat(zsU);
                var innU = function (x) { var y = evalNum(c.w, envOf(v, x)); return isFinite(y) && y > 1e-12 && y <= 1 + 1e-12; };
                nonPerChecks.push(innU);
                steps.push({ label: 'Argument funkcji ' + FNS.show(c.f) + ' musi być w przedziale (0, 1⟩', math: '0 < ' + w + ' ≤ 1\n' + v + ' ∈ ' + domSet(innU, zsU), formula: { id: 'dziedzina' } });
                return;
            }
            if (c.kind === 'den') {
                var td = trigDenSeries(c.w, v);
                if (td) {
                    td.series.forEach(addPer);
                    steps.push({ label: 'Mianownik nie może być zerem',
                        math: w + ' ≠ 0\n' + (td.neverZero ? 'mianownik nigdy nie jest zerem' : td.series.map(function (s) { return v + ' ≠ ' + perSerText(s); }).join(' i ') + ', k ∈ ℤ'), formula: { id: 'dziedzina' } });
                    return;
                }
            }
            var z = zerosOf(c.w);
            pts = pts.concat(z);
            if (c.kind === 'den' || c.kind === 'nz') {
                nonPerChecks.push(function (x) { var y = evalNum(c.w, envOf(v, x)); return isFinite(y) && Math.abs(y) > 1e-12; });
                steps.push({ label: c.kind === 'den' ? 'Mianownik nie może być zerem' : 'Argument funkcji ' + FNS.show(c.f) + ' nie może być zerem', math: w + ' ≠ 0\n' + (z.length ? z.map(function (s) { return v + ' ≠ ' + s.text; }).join(' i ') : (c.kind === 'den' ? 'mianownik' : 'argument') + ' nigdy nie jest zerem'), formula: { id: 'dziedzina' } });
            } else {
                var rel = c.kind === 'rad' ? '≥' : '>', ans = solveInequality(c.w, rel, zero).text;
                nonPerChecks.push(c.kind === 'rad' ? function (x) { var y = evalNum(c.w, envOf(v, x)); return isFinite(y) && y >= -1e-12; } : function (x) { var y = evalNum(c.w, envOf(v, x)); return isFinite(y) && y > 1e-12; });
                steps.push({ label: c.kind === 'rad' ? 'Pod pierwiastkiem liczba nieujemna' : 'Liczba logarytmowana musi być dodatnia', math: w + ' ' + rel + ' 0\n' + ans, formula: { id: 'dziedzina' } });
            }
        });
        if (!conds.length) steps.push({ label: hasKind(ast, 'fn') ? 'Funkcje ze wzoru są określone dla każdej liczby' : 'Nie ma ułamka, pierwiastka ani logarytmu', math: 'D = ℝ', formula: { id: 'dziedzina' } });
        var text;
        if (!perList.length) {
            text = domSet(function (x) { return isFinite(evalNum(ast, envOf(v, x))); }, pts);
        } else {
            // [EN] łączymy serie okresowe o tym samym przesunięciu wymiernym (np. π/2 + kπ i kπ → kπ/2 dla 1/tg(x))
            if (perList.length > 1 && perList.every(function (s) { return isZero(s.qr); })) {
                var mg = mergeSeries(perList.map(function (s) { return { b: s.qp, k: s.k }; }));
                if (mg) perList = mg.map(function (m) { return { qr: ZERO, qp: modR(m.b, m.k), k: m.k }; });
            }
            perList.sort(function (a, b) { return (toNum(a.qr) + toNum(a.qp) * Math.PI) - (toNum(b.qr) + toNum(b.qp) * Math.PI); });
            var baseOk = function (x) { return nonPerChecks.every(function (fn) { return fn(x); }); };
            var baseSet = nonPerChecks.length ? domSet(baseOk, pts) : 'ℝ';
            var serTexts = perList.map(perSerText);
            if (baseSet === '∅') {
                text = '∅';
            } else if (baseSet.indexOf('∞') < 0 && baseSet.indexOf('ℝ') < 0 && pts.length) {
                // [EN] zbiór bazowy ograniczony (np. ⟨−1, 1⟩ albo ⟨−2, 2⟩): wypisujemy tylko wykluczone punkty leżące w tym zbiorze
                var minP = Math.min.apply(null, pts.map(function (p) { return p.value; }));
                var maxP = Math.max.apply(null, pts.map(function (p) { return p.value; }));
                var hits = [];
                perList.forEach(function (s) {
                    var sh = toNum(s.qr) + toNum(s.qp) * Math.PI, st = toNum(s.k) * Math.PI;
                    var kMin = Math.floor((minP - sh) / st) - 1, kMax = Math.ceil((maxP - sh) / st) + 1;
                    if (kMax - kMin > 100) throw new NotSupported();
                    for (var kk = kMin; kk <= kMax; kk++) {
                        var xk = sh + st * kk;
                        if (xk >= minP - 1e-9 && xk <= maxP + 1e-9 && baseOk(xk)) {
                            if (!hits.some(function (h) { return Math.abs(h.val - xk) < 1e-9; })) {
                                hits.push({ val: xk, text: epText(epMk(s.qr, add(s.qp, mul(s.k, R(BigInt(kk)))))) });
                            }
                        }
                    }
                });
                hits.sort(function (a, b) { return a.val - b.val; });
                if (!hits.length) text = baseSet;
                else if (/^\{/.test(baseSet)) text = '∅';
                else text = baseSet + ' \\ {' + hits.map(function (h) { return h.text; }).join(', ') + '}';
            } else if (baseSet === 'ℝ') {
                text = 'ℝ \\ {' + serTexts.join(', ') + ': k ∈ ℤ}';
            } else if (/^ℝ \\ \{/.test(baseSet)) {
                var remPts = pts.slice().sort(function (a, b) { return a.value - b.value; })
                    .filter(function (p, i, all) { return !i || Math.abs(p.value - all[i - 1].value) > 1e-12; })
                    .filter(function (p) { return !baseOk(p.value) && !inPeriodic(p.value, perList); })
                    .map(function (p) { return p.text; });
                text = 'ℝ \\ {' + remPts.concat(serTexts).join(', ') + ': k ∈ ℤ}';
            } else {
                text = baseSet + ' \\ {' + serTexts.join(', ') + ': k ∈ ℤ}';
            }
            // [EN] bezpiecznik liczbowy: punkty w dziedzinie dają skończony wynik, a wykluczone punkty okresowe w zbiorze bazowym są biegunami
            var goodChecked = 0;
            [-4.1, -2.3, -0.7, 0.3, 1.1, 2.6, 4.1, 6.9].forEach(function (x) {
                if (baseOk(x) && !inPeriodic(x, perList)) {
                    if (!isFinite(evalNum(ast, envOf(v, x)))) throw new NotSupported();
                    goodChecked++;
                }
            });
            if (text !== '∅' && goodChecked === 0) {
                // [EN] sprawdź punkty między krańcami dla małych przedziałów
                for (var pi = 0; pi < pts.length; pi++) {
                    var tx = pts[pi].value + 0.13;
                    if (baseOk(tx) && !inPeriodic(tx, perList) && !isFinite(evalNum(ast, envOf(v, tx)))) throw new NotSupported();
                }
            }
            perList.forEach(function (s) {
                for (var kk = -2; kk <= 2; kk++) {
                    var bad = toNum(s.qr) + (toNum(s.qp) + toNum(s.k) * kk) * Math.PI;
                    if (!baseOk(bad)) continue;
                    // [EN] w 1/tg(π/2) float daje 1/1,6e16 ≈ 0, więc sprawdzamy też wprost warunki (cos(u)=0, sin(u)=0, mianownik=0)
                    var y = evalNum(ast, envOf(v, bad));
                    var violated = !isFinite(y) || Math.abs(y) >= 1e6 || conds.some(function (c) {
                        var uVal = evalNum(c.w, envOf(v, bad));
                        if (c.kind === 'trig') return Math.abs(c.zero === 'cos' ? Math.cos(uVal) : Math.sin(uVal)) < 1e-9;
                        if (c.kind === 'den' || c.kind === 'nz') return !isFinite(uVal) || Math.abs(uVal) < 1e-9;
                        return false;
                    });
                    if (!violated) throw new NotSupported();
                }
            });
        }
        if (stepCount > 1) steps.push({ label: 'Biorę część wspólną warunków', math: 'D = ' + text, formula: { id: 'dziedzina' } });
        steps.push({ label: 'Odpowiedź', math: 'D = ' + text });
        return done('Dziedzina funkcji', 'D = ' + text, null, steps);
    }
    // [EN] parzystość: 0 = parzysty, 1 = nieparzysty, null = nie wiem (wtedy nie zgaduję)
    function parityOf(n, v) {
        var p, q;
        switch (n.k) {
            case 'num': case 'const': return 0;
            case 'var': return n.v === v ? 1 : null;
            case 'neg': return parityOf(n.a, v);
            case 'mul': case 'div': p = parityOf(n.a, v); q = parityOf(n.b, v); return p === null || q === null ? null : (p + q) % 2;
            case 'add': case 'sub': p = parityOf(n.a, v); q = parityOf(n.b, v); return p === q || !hasVars(n.b) && p === 0 || !hasVars(n.a) && q === 0 ? p : null;
            case 'pow': p = parityOf(n.a, v); if (hasVars(n.b) || p === null) return null; if (p === 0) return 0; return n.b.k === 'num' && isInt(n.b.v) ? Number((n.b.v.n % 2n + 2n) % 2n) : null;
            case 'abs': return parityOf(n.a, v) === null ? null : 0;
            case 'sqrt': return parityOf(n.a, v) === 0 ? 0 : null;
            case 'fn': p = parityOf(n.a, v); if (p === null) return null; if (p === 0) return 0; // [EN] ln(x²), cos(x³): argument parzysty → całość parzysta
                return n.f === 'cos' ? 0 : n.f === 'sin' || n.f === 'tan' || n.f === 'cot' ? 1 : null;
        }
        return null;
    }
    function solveParity(src) {
        var ast = parseTokens(tokenize(stripF(src), {})), ctx = { dec: hasDecimal(ast) }, v = firstVar(ast);
        if (!v) throw new NotSupported();
        var f = 'f(' + v + ')';
        // [EN] dziedzina niesymetryczna (ln x, √x): liczba w dziedzinie, a liczba przeciwna poza nią
        var defd = function (x) { return isFinite(evalNum(ast, envOf(v, x))); }, asym = [1, 2, 3, 4].filter(function (k) { return defd(k) !== defd(-k); })[0];
        if (asym) {
            var inX = defd(asym) ? asym : -asym, outX = -inX, nt = function (x) { return x < 0 ? '−' + (-x) : String(x); };
            var st0 = [{ label: 'Funkcja', math: f + ' = ' + show(ast, ctx) }];
            st0.push({ label: 'Sprawdzam, czy dziedzina jest symetryczna', math: nt(inX) + ' ∈ D, ale ' + nt(outX) + ' ∉ D', formula: { id: 'parzystosc-funkcji' } });
            st0.push({ label: 'Odpowiedź', math: 'Funkcja ani parzysta, ani nieparzysta' });
            return done('Parzystość funkcji', 'Funkcja ani parzysta, ani nieparzysta', null, st0);
        }
        var parts = signedParts(ast, 1, []), pars = parts.map(function (p) { return parityOf(p.n, v); });
        if (pars.some(function (p) { return p === null; })) throw new NotSupported();
        var fm = 'f(−' + v + ')', mv = { k: 'neg', a: { k: 'var', v: v } };
        var negF = sumNode(parts.map(function (p, i) { return { n: p.n, s: pars[i] ? -p.s : p.s }; }));
        var raw = show(substV(ast, v, mv), ctx), simp = show(negF, ctx);
        var steps = [{ label: 'Funkcja', math: f + ' = ' + show(ast, ctx) }];
        steps.push({ label: 'Wstawiam −' + v, math: fm + ' = ' + raw + (raw === simp ? '' : ' = ' + simp), formula: { id: 'parzystosc-funkcji' } });
        var even = pars.every(function (p) { return p === 0; }), odd = pars.every(function (p) { return p === 1; });
        var g = function (x) { return evalNum(ast, envOf(v, x)); };
        [0.37, 1.3, 2.1].forEach(function (x) { // [EN] bezpiecznik
            if (even && !near(g(-x), g(x)) || odd && !near(g(-x), -g(x)) || !even && !odd && (near(g(-x), g(x)) && near(g(-x), -g(x)))) throw new NotSupported();
        });
        var ans;
        if (even) { steps.push({ label: 'Porównuję ' + fm + ' z ' + f, math: fm + ' = ' + f, formula: { id: 'parzystosc-funkcji' } }); ans = 'Funkcja parzysta'; }
        else if (odd) {
            var mf = sumNode(parts.map(function (p) { return { n: p.n, s: -p.s }; }));
            steps.push({ label: 'Porównuję ' + fm + ' z ' + f, math: '−' + f + ' = ' + show(mf, ctx) + '\n' + fm + ' = −' + f, formula: { id: 'parzystosc-funkcji' } });
            ans = 'Funkcja nieparzysta';
        } else {
            var x0 = null, a, b;
            [1, 2, 3].some(function (k) { try { a = evalExact(ast, envOf(v, R(BigInt(k)))); b = evalExact(ast, envOf(v, R(BigInt(-k)))); x0 = k; return !eq(a, b) && !eq(a, neg(b)); } catch (e) { if (e instanceof NotSupported) return false; throw e; } });
            if (!x0 || eq(a, b) || eq(a, neg(b))) throw new NotSupported();
            steps.push({ label: 'Sprawdzam na liczbach', math: 'f(' + x0 + ') = ' + fmt(a, ctx) + '\nf(−' + x0 + ') = ' + fmt(b, ctx) + '\nf(−' + x0 + ') ≠ f(' + x0 + ') i f(−' + x0 + ') ≠ −f(' + x0 + ')', formula: { id: 'parzystosc-funkcji' } });
            ans = 'Funkcja ani parzysta, ani nieparzysta';
        }
        steps.push({ label: 'Odpowiedź', math: ans });
        return done('Parzystość funkcji', ans, null, steps);
    }
    // [EN] złożenie: „f(g(x)) f(x)=x^2, g(x)=2x-1”, „złożenie f(x)=…, g(x)=…” (domyślnie f(g(x)))
    function solveCompose(outer, inner, defs) {
        var F = {};
        defs.split(/\s*[;,]\s*|\s+i\s+/).forEach(function (d) {
            var m = /^([fgh])\s*\(\s*x\s*\)\s*=\s*(.+)$/.exec(d.trim());
            if (m) F[m[1]] = parseTokens(tokenize(m[2], {}));
        });
        if (!F[outer] || !F[inner]) throw new NotSupported();
        [outer, inner].forEach(function (k) { var w = firstVar(F[k]); if (w && w !== 'x' || hasKind(F[k], 'fn') && false) throw new NotSupported(); });
        var ctx = { dec: hasDecimal(F[outer]) || hasDecimal(F[inner]) }, head = outer + '(' + inner + '(x))';
        var comp = substV(F[outer], 'x', F[inner]);
        var steps = [{ label: 'Funkcja', math: Object.keys(F).sort().map(function (k) { return k + '(x) = ' + show(F[k], ctx); }).join('\n') }];
        steps.push({ label: 'Wstawiam ' + inner + '(x) w miejsce x', math: head + ' = ⟦' + outer + '(' + plain(F[inner], ctx) + ')⟧ = ' + show(comp, ctx), formula: { id: 'zlozenie-funkcji' } });
        var res = comp;
        try { // [EN] wielomian: wymnażam
            var t = collect(termsOf(comp)), vs = varsOf(t);
            if (vs.length === 1 && t.every(function (q) { return Object.keys(q.e).every(function (k) { return q.e[k] > 0; }); })) {
                var p = polyText(coefs(t, 'x'), 'x', ctx);
                if (p !== show(comp, ctx)) { steps.push({ label: 'Wymnażam nawiasy', math: show(comp, ctx) + ' = ' + p }); res = parseTokens(tokenize(p.replace(/−/g, '-'), {})); }
            }
        } catch (e) { if (!(e instanceof NotSupported)) throw e; }
        [0.3, 1.7, -2.2].forEach(function (x) { // [EN] bezpiecznik: f(g(x)) liczone wprost
            var gi = evalNum(F[inner], { x: x }), fo = evalNum(F[outer], { x: gi }), r = evalNum(res, { x: x });
            if (isFinite(fo) && !near(fo, r)) throw new NotSupported();
        });
        steps.push({ label: 'Odpowiedź', math: head + ' = ' + show(res, ctx) });
        return done('Złożenie funkcji', head + ' = ' + show(res, ctx), null, steps);
    }
    // [EN] funkcja odwrotna do (ax + b)/(cx + d): y = f(x), wyznaczam x, zamieniam x i y
    // [EN] y − c, y/k bez zbędnych zapisów: (y − 3)/2, 2(y − 1), −y
    function addConst(n, c) { return isZero(c) ? n : { k: c.n > 0n ? 'add' : 'sub', a: n, b: { k: 'num', v: c.n > 0n ? c : neg(c) } }; }
    function scaleBy(n, s) {
        if (eq(s, ONE)) return n;
        if (s.n < 0n && n.k === 'sub') { n = { k: 'sub', a: n.b, b: n.a }; s = neg(s); } // [EN] (y − 3)/(−2) → (3 − y)/2
        var inner = Object.assign({}, n, { paren: n.k === 'add' || n.k === 'sub' || n.k === 'neg' }), a = s.n < 0n ? neg(s) : s, out;
        if (eq(a, ONE)) out = inner;
        else if (a.n === 1n) out = { k: 'div', a: inner, b: { k: 'num', v: R(a.d) } };
        else if (isInt(a)) out = { k: 'mul', a: { k: 'num', v: a }, b: inner, implicit: true };
        else out = { k: 'div', a: { k: 'mul', a: { k: 'num', v: R(a.n) }, b: inner, implicit: true }, b: { k: 'num', v: R(a.d) } };
        return s.n < 0n ? { k: 'neg', a: Object.assign({}, out, { paren: out.k === 'add' || out.k === 'sub' }) } : out; // [EN] −(y − 3)/2
    }
    /* [EN] odwrotna do k·g(px + q) + c, gdzie g to warstwa z rejestru: zdejmuję liczby, dzielę, stosuję g⁻¹, wyznaczam x.
       Dziedzina f⁻¹ = ZW f. Funkcja nieróżnowartościowa: kontrprzykład z rejestru (same), a gdy rejestr zna
       przedział (invOn, np. ⟨−π/2, π/2⟩ dla sin), odwrotna po zawężeniu. */
    function inverseByLayer(ast, A, Ly, ctx, steps) {
        var Lu = linArg(Ly.u), q = evalExact(Ly.u, { x: ZERO }), p = Lu.p, I = Ly.ran && ivMap(Ly.ran, A.k, A.c);
        var gT = plain(A.g, ctx), uT = plain(Ly.u, ctx), xOf = function (u) { return epMul(div(ONE, p), epAdd(u, neg(q))); }; // [EN] x = (u − q)/p
        var NONE = 'Brak funkcji odwrotnej na ℝ', Ix = null, full = !!I && !I.lo && !I.hi;
        if (!Ly.mono) {
            if (!Ly.same) throw new NotSupported();
            var x1 = xOf(Ly.same[0]), x2 = xOf(Ly.same[1]), y1 = evalNum(ast, { x: epNum(x1) }), yT = Math.abs(y1 - Math.round(y1)) < 1e-9 ? ' = ' + fmt(R(BigInt(Math.round(y1))), ctx) : '';
            if (!near(y1, evalNum(ast, { x: epNum(x2) }))) throw new NotSupported(); // [EN] bezpiecznik
            steps.push({ label: 'Funkcja nie jest różnowartościowa', math: 'f(' + epText(x1, ctx) + ') = f(' + epText(x2, ctx) + ')' + yT + '\ndwa różne x dają ten sam wynik', formula: { id: 'funkcja-odwrotna' } });
            if (!Ly.invOn || !Ly.inv) { steps.push({ label: 'Odpowiedź', math: NONE }); return done('Funkcja odwrotna', NONE, null, steps); }
            Ix = ivMap(Ly.invOn, div(ONE, p), div(neg(q), p));
            steps.push({ label: 'Zawężam dziedzinę do przedziału, w którym funkcja jest monotoniczna', math: (uT === 'x' ? '' : ivIneq(Ly.invOn, uT) + '\n') + 'x ∈ ' + ivText(Ix), formula: { id: 'funkcja-odwrotna' } });
        }
        if (!Ly.inv || !I) throw new NotSupported();
        steps.push({ label: 'Zapisuję y = f(x)', math: 'y = ' + show(ast, ctx), formula: { id: 'funkcja-odwrotna' } });
        var kg = coefText(A.k, ctx) + gT, rhs = addConst({ k: 'var', v: 'y' }, neg(A.c));
        if (!isZero(A.c)) steps.push({ label: 'Przenoszę liczby na drugą stronę', math: kg + ' = ' + show(rhs, ctx), formula: { id: 'przenoszenie' } });
        if (!eq(A.k, ONE)) { rhs = scaleBy(rhs, div(ONE, A.k)); steps.push({ label: 'Dzielę obie strony przez ' + fmt(A.k, ctx), math: gT + ' = ' + show(rhs, ctx), formula: { id: 'obie-strony' } }); }
        rhs = Ly.inv(Object.assign({}, rhs, { paren: false }));
        var gOfX = Object.assign({}, A.g); gOfX[Ly.slot] = { k: 'var', v: 'x' }; // [EN] nazwa warstwy: „do 2^x”, nie „do 2^(x − 1)”
        steps.push({ label: 'Stosuję funkcję odwrotną do ' + plain(gOfX, ctx), math: uT + ' = ' + show(rhs, ctx), formula: { id: 'funkcja-odwrotna' } });
        if (uT !== 'x') { rhs = scaleBy(addConst(Object.assign({}, rhs, { paren: false }), neg(q)), div(ONE, p)); steps.push({ label: 'Wyznaczam x', math: 'x = ' + show(rhs, ctx), formula: { id: 'obie-strony' } }); }
        var invX = substV(rhs, 'y', { k: 'var', v: 'x' }), invT = show(Object.assign({}, invX, { paren: false }), ctx);
        steps.push({ label: 'Zamieniam x i y', math: 'f⁻¹(x) = ' + invT, formula: { id: 'funkcja-odwrotna' } });
        steps.push({ label: 'Dziedzina f⁻¹ to zbiór wartości f', math: ivIneq(Ly.ran, gT) + (full || eq(A.k, ONE) && isZero(A.c) ? '' : '\n' + ivIneq(I, show(ast, ctx))) + '\nD(f⁻¹) = ZW(f) = ' + ivText(I), formula: { id: 'funkcja-odwrotna' } });
        ivSamples(I).forEach(function (t) { // [EN] bezpiecznik: f(f⁻¹(t)) = t, a f⁻¹(t) w zawężonej dziedzinie
            var y = evalNum(invX, { x: t });
            if (!isFinite(y) || !near(evalNum(ast, { x: y }), t) || Ix && !ivHas(Ix, y)) throw new NotSupported();
        });
        var ans = 'f⁻¹(x) = ' + invT + (full ? '' : ', ' + ivIneq(I, 'x'));
        if (Ix) ans = NONE + '; na ' + ivText(Ix) + ': ' + ans;
        // [EN] rysunek: słowa i wzór w osobnych wierszach (x ∈ ⟨−π/2, π/2⟩ jako wzór, nie tekst)
        steps.push({ label: 'Odpowiedź', math: Ix ? NONE + '\npo zawężeniu do x ∈ ' + ivText(Ix) + '\nf⁻¹(x) = ' + invT + (full ? '' : ', ' + ivIneq(I, 'x')) : ans });
        return done('Funkcja odwrotna', ans, null, steps);
    }
    function solveInverse(src) {
        var ast = parseTokens(tokenize(stripF(src), /(?:^|[^a-z])e(?![a-z])/.test(stripF(src)) ? { econst: true } : {})), ctx = { dec: hasDecimal(ast) };
        var steps = [{ label: 'Funkcja', math: 'f(x) = ' + show(ast, ctx) }], NONE = 'Brak funkcji odwrotnej';
        var noInv = function (label, math, onR) { var t = NONE + (onR ? ' na ℝ' : ''); steps.push({ label: label, math: math, formula: { id: 'funkcja-odwrotna' } }); steps.push({ label: 'Odpowiedź', math: t }); return done('Funkcja odwrotna', t, null, steps); };
        var fv = firstVar(ast);
        if (!fv) return noInv('Funkcja jest stała', 'f(x) = ' + show(ast, ctx) + ' dla każdego x\nkażdy x daje ten sam wynik');
        if (fv !== 'x') throw new NotSupported();
        var A = affineParts(ast), Ly = A && layer(A.g);
        if (Ly && linArg(Ly.u) && (Ly.ran || !Ly.mono && Ly.same)) return inverseByLayer(ast, A, Ly, ctx, steps);
        var tq = null;
        try { tq = collect(termsOf(ast)); } catch (e) { if (!(e instanceof NotSupported)) throw e; }
        if (tq && varsOf(tq).length === 1 && coefs(tq, 'x').length === 3 && tq.every(function (q) { return Object.keys(q.e).every(function (k) { return q.e[k] > 0; }); })) {
            // [EN] parabola: dwa x symetryczne względem wierzchołka dają ten sam wynik
            var cq = coefs(tq, 'x'), p0 = div(neg(cq[1]), mul(R(2n), cq[2])), x1 = sub(p0, ONE), x2 = add(p0, ONE);
            var y1 = evalExact(ast, { x: x1 }), y2 = evalExact(ast, { x: x2 });
            if (!eq(y1, y2)) throw new NotSupported();
            return noInv('Funkcja nie jest różnowartościowa', 'f(' + fmt(x1, ctx) + ') = ' + fmt(y1, ctx) + '\nf(' + fmt(x2, ctx) + ') = ' + fmt(y2, ctx) + '\ndwa różne x dają ten sam wynik', true);
        }
        var inj = null;
        try { inj = injAlgebra(ast, ctx); } catch (e) { if (!(e instanceof NotSupported)) throw e; }
        if (inj && inj.inj === false) return noInv('Funkcja nie jest różnowartościowa', 'f(' + fmt(inj.pair[0], ctx) + ') = f(' + fmt(inj.pair[1], ctx) + ') = ' + fmt(inj.val, ctx) + '\ndwa różne x dają ten sam wynik', true);
        var lin = function (n) { var t = collect(termsOf(n)); if (varsOf(t).some(function (w) { return w !== 'x'; })) throw new NotSupported(); var c = coefs(t, 'x'); if (c.length > 2) throw new NotSupported(); return [c[0] || ZERO, c[1] || ZERO]; };
        var N = lin(ast.k === 'div' ? ast.a : ast), D = ast.k === 'div' ? lin(ast.b) : [ONE, ZERO];
        var a = N[1], b = N[0], c = D[1], d = D[0];
        if (isZero(sub(mul(a, d), mul(b, c)))) { // [EN] (2x + 4)/(x + 2) = 2: stała tam, gdzie istnieje
            var kc = isZero(c) ? div(b, d) : div(a, c), xs0 = [ZERO, ONE, R(2n), R(3n)].filter(function (x) { return !isZero(add(mul(c, x), d)); });
            return noInv('Funkcja jest stała', 'f(' + fmt(xs0[0], ctx) + ') = f(' + fmt(xs0[1], ctx) + ') = ' + fmt(kc, ctx) + '\nkażdy x z dziedziny daje ' + fmt(kc, ctx));
        }
        steps.push({ label: 'Zapisuję y = f(x)', math: 'y = ' + show(ast, ctx), formula: { id: 'funkcja-odwrotna' } });
        var P = [b, neg(d)], Q = [neg(a), c]; // [EN] x(cy − a) = b − dy
        var times = function (t, w) { return /\s/.test(t) ? w + '(' + t + ')' : t.replace(/[xy]/, w === 'x' ? 'xy' : 'xy'); }; // [EN] y · x → xy, bez „y(x)”
        var a1, b1, frac;
        if (isZero(c)) {
            a1 = div(a, d); b1 = div(b, d); P = [neg(b1), ONE];
            if (!isZero(b1)) steps.push({ label: 'Przenoszę liczby na drugą stronę', math: (eq(a1, ONE) ? '' : coefText(a1, ctx)) + 'x = ' + polyText(P, 'y', ctx), formula: { id: 'przenoszenie' } });
            // [EN] 2x = y − 3 → (y − 3)/2; przy ułamku albo −1 od razu wielomian: x = 2y + 2, x = −y + 4
            frac = function (w) { var nu = polyText(P, w, ctx); return isInt(a1) && !eq(a1, ONE) && !eq(a1, neg(ONE)) ? (/\s/.test(nu) ? '(' + nu + ')' : nu) + '/' + fmtDen(a1, ctx) : polyText([div(neg(b1), a1), div(ONE, a1)], w, ctx); };
        } else {
            var num = polyText(P, 'y', ctx), qy = polyText(Q, 'y', ctx);
            steps.push({ label: 'Mnożę obie strony przez mianownik', math: times(polyText([d, c], 'x', ctx), 'y') + ' = ' + polyText([b, a], 'x', ctx), formula: { id: 'obie-strony' } });
            if (!isZero(a) || !isZero(d)) steps.push({ label: 'Zbieram x po lewej stronie', math: times(qy, 'x') + ' = ' + num, formula: { id: 'wylaczanie-przed-nawias' } });
            frac = function (w) { var nu = polyText(P, w, ctx), de = polyText(Q, w, ctx); return (/\s/.test(nu) ? '(' + nu + ')' : nu) + '/' + (/\s|^−/.test(de) ? '(' + de + ')' : de); };
        }
        if (!(isZero(c) && eq(a1, ONE))) steps.push({ label: 'Wyznaczam x', math: 'x = ' + frac('y'), formula: { id: 'obie-strony' } });
        var inv = 'f⁻¹(x) = ' + frac('x');
        steps.push({ label: 'Zamieniam x i y', math: inv, formula: { id: 'funkcja-odwrotna' } });
        var invT = parseTokens(tokenize(frac('x').replace(/−/g, '-'), {}));
        [0.3, 1.7, -2.2].forEach(function (x) { var y = evalNum(invT, { x: x }), back = evalNum(ast, { x: y }); if (isFinite(y) && !near(back, x)) throw new NotSupported(); }); // [EN] f(f⁻¹(x)) = x
        steps.push({ label: 'Odpowiedź', math: inv });
        return done('Funkcja odwrotna', inv, null, steps);
    }

    /* ── Różnowartościowość (D2, wykład): f(x₁) = f(x₂) ⇒ x₁ = x₂? ──
       Funkcja wymierna N/D: mnożę na krzyż, przenoszę na jedną stronę i wyłączam (x₁ − x₂) — iloraz Q liczony dzieleniem
       wielomianów (działa dla każdego stopnia). Q stałe ≠ 0 albo dodatnio określone → różnowartościowa; Q = 0 dla x₁ ≠ x₂
       → kontrprzykład z małych ułamków. Warstwa z rejestru: g monotoniczna ⇒ argumenty równe. Drugi sposób: znak pochodnej. */
    var X1 = { k: 'var', v: 'x₁' }, X2 = { k: 'var', v: 'x₂' };
    // [EN] x → x₁ z zachowaniem zapisu (2x₁, nie 2 · x₁ jak przy wstawianiu liczby)
    function atX(n, X) { if (!n || typeof n !== 'object') return n; if (n.k === 'var' && n.v === 'x') return Object.assign({}, X, { paren: n.paren }); var o = Object.assign({}, n); if (n.a) o.a = atX(n.a, X); if (n.b) o.b = atX(n.b, X); return o; }
    function par(n, ctx) { var t = plain(n, ctx); return /\s[+−]\s/.test(t) ? '(' + t + ')' : t; }
    function ratParts(ast) { // [EN] N/D wielomianów w x albo null
        var N = ast.k === 'div' ? ast.a : ast, D = ast.k === 'div' ? ast.b : { k: 'num', v: ONE };
        try {
            var ok = function (n) { var t = collect(termsOf(n)); return varsOf(t).every(function (w) { return w === 'x'; }) ? t : null; };
            var tN = ok(N), tD = ok(D);
            return tN && tD ? { N: N, D: D, tN: tN, tD: tD } : null;
        } catch (e) { if (e instanceof NotSupported) return null; throw e; }
    }
    function divByDiff(E) { // [EN] E(x₁, x₂) / (x₁ − x₂); reszta musi być zerem, bo E(t, t) = 0
        var rest = collect(E), Q = [];
        for (var guard = 0; guard < 200; guard++) {
            var top = rest.filter(function (t) { return t.e['x₁']; }).sort(function (a, b) { return b.e['x₁'] - a.e['x₁']; })[0];
            if (!top) break;
            var e = Object.assign({}, top.e); e['x₁']--; if (!e['x₁']) delete e['x₁'];
            var e2 = Object.assign({}, e); e2['x₂'] = (e2['x₂'] || 0) + 1;
            Q.push({ c: top.c, e: e });
            rest = collect(rest.concat([{ c: neg(top.c), e: top.e }, { c: top.c, e: e2 }]));
        }
        if (rest.length) throw new NotSupported();
        return collect(Q);
    }
    function evalTerms(T, env) {
        return T.reduce(function (acc, t) {
            return add(acc, Object.keys(t.e).reduce(function (m, v) { var r = ONE; for (var i = 0; i < t.e[v]; i++) r = mul(r, env[v]); return mul(m, r); }, t.c));
        }, ZERO);
    }
    // [EN] kontrprzykład: x₁ < x₂ z dziedziny, Q(x₁, x₂) = 0, z małych ułamków (1/2 i 2 jak na wykładzie)
    function counterPair(Q, P) {
        var cand = [ZERO], seen = {};
        [1, 2, 3, 4, 5, 6].forEach(function (p) {
            [1, 2, 3, 4].forEach(function (q) {
                [1n, -1n].forEach(function (sg) { var r = R(sg * BigInt(p), BigInt(q)), k = fmt(r, {}); if (!seen[k]) { seen[k] = 1; cand.push(r); } });
            });
        });
        var inD = function (x) { return !isZero(evalTerms(P.tD, { x: x })); };
        for (var i = 0; i < cand.length; i++) for (var j = 0; j < cand.length; j++) {
            var a = cand[i], b = cand[j];
            if (eq(a, b) || toNum(a) > toNum(b) || !inD(a) || !inD(b)) continue;
            if (isZero(evalTerms(Q, { 'x₁': a, 'x₂': b }))) return [a, b];
        }
        return null;
    }
    function fAt(P, x) { return div(evalTerms(P.tN, { x: x }), evalTerms(P.tD, { x: x })); }
    function injAlgebra(ast, ctx) {
        var P = ratParts(ast);
        if (!P) return null;
        var steps = [], f1 = atX(ast, X1), f2 = atX(ast, X2);
        steps.push({ label: 'Zakładam, że f(x₁) = f(x₂)', math: show(f1, ctx) + ' = ' + show(f2, ctx), formula: { id: 'roznowartosciowosc' } });
        var s1 = function (n, X) { return termsOf(substV(n, 'x', X)); };
        var L = mulTerms(s1(P.N, X1), s1(P.D, X2)), Rt = mulTerms(s1(P.N, X2), s1(P.D, X1)), E = collect(L.concat(negTerms(Rt)));
        if (!E.length) return null; // [EN] funkcja stała — tym zajmuje się kto inny
        if (varsOf(P.tD).length) {
            var prod = function (a, b) { var A = par(a, ctx), B = par(b, ctx); return A === '1' ? B : A + B; }; // [EN] x₁(x₂² + 1), (2x₁ + 1)(x₂ − 3)
            steps.push({ label: 'Mnożę na krzyż przez oba mianowniki', math: prod(atX(P.N, X1), atX(P.D, X2)) + ' = ' + prod(atX(P.N, X2), atX(P.D, X1)) + '\n'
                + showTerms(collect(L), ctx) + ' = ' + showTerms(collect(Rt), ctx), formula: { id: 'obie-strony' } });
        }
        var Q = divByDiff(E);
        steps.push({ label: 'Przenoszę wszystko na jedną stronę', math: showTerms(E, ctx) + ' = 0', formula: { id: 'przenoszenie' } });
        var qT = showTerms(Q, ctx), qC = !varsOf(Q).length;
        var fac = qC ? (qT === '1' ? '' : qT === '−1' ? '−' : qT) + '(x₁ − x₂)' : '(x₁ − x₂)' + (Q.length > 1 ? '(' + qT + ')' : qT); // [EN] −7(x₁ − x₂), jak w zeszycie
        steps.push({ label: 'Wyłączam (x₁ − x₂) przed nawias', math: fac + ' = 0', formula: { id: 'wylaczanie-przed-nawias' } });
        var res = { steps: steps };
        if (!varsOf(Q).length) {
            steps.push({ label: 'Drugi czynnik nie jest zerem', math: qT + ' ≠ 0, więc x₁ − x₂ = 0\nx₁ = x₂', formula: { id: 'roznowartosciowosc' } });
            res.inj = true; return res;
        }
        // [EN] αx₁² + βx₁x₂ + γx₂² + c, α > 0, 4αγ − β² > 0, c ≥ 0: suma kwadratów, zero tylko przy x₁ = x₂ = 0
        var co = function (e1, e2) { var t = Q.filter(function (q) { return (q.e['x₁'] || 0) === e1 && (q.e['x₂'] || 0) === e2; })[0]; return t ? t.c : ZERO; };
        if (Q.every(function (t) { var d = degreeOf(t); return d === 2 || d === 0; })) {
            var al = co(2, 0), be = co(1, 1), ga = co(0, 2), c0 = co(0, 0), dsc = sub(mul(R(4n), mul(al, ga)), mul(be, be));
            if (dsc.n > 0n && al.n > 0n && c0.n >= 0n) {
                var h = div(be, mul(R(2n), al)), k2 = div(dsc, mul(R(4n), al)), ha = h.n < 0n ? neg(h) : h;
                var sq = '(x₁' + (isZero(h) ? '' : (h.n < 0n ? ' − ' : ' + ') + (eq(ha, ONE) ? '' : coefText(ha, ctx)) + 'x₂') + ')²';
                var form = (eq(al, ONE) ? '' : coefText(al, ctx)) + sq + ' + ' + (eq(k2, ONE) ? '' : coefText(k2, ctx)) + 'x₂²' + (isZero(c0) ? '' : ' + ' + fmt(c0, ctx));
                steps.push({ label: 'Drugi czynnik jest dodatni', math: qT + ' = ' + form + '\n' + (isZero(c0) ? 'to zero tylko przy x₁ = x₂ = 0' : 'to zawsze więcej niż 0') + ', więc x₁ − x₂ = 0\nx₁ = x₂', formula: { id: 'roznowartosciowosc' } });
                res.inj = true; return res;
            }
        }
        var pr = counterPair(Q, P);
        if (!pr) return null;
        var fa = fAt(P, pr[0]), fb = fAt(P, pr[1]);
        if (!eq(fa, fb)) throw new NotSupported(); // [EN] bezpiecznik
        steps.push({ label: 'Drugi czynnik może być zerem przy x₁ ≠ x₂', math: qT + ' = 0, np. x₁ = ' + fmt(pr[0], ctx) + ', x₂ = ' + fmt(pr[1], ctx) + '\nf(' + fmt(pr[0], ctx) + ') = ' + fmt(fa, ctx) + '\nf(' + fmt(pr[1], ctx) + ') = ' + fmt(fb, ctx), formula: { id: 'roznowartosciowosc' } });
        res.inj = false; res.pair = pr; res.val = fa; return res;
    }
    // [EN] drugi sposób dla N/D: znak licznika pochodnej N′D − ND′ (mianownik D² > 0); dziedzina musi być całą osią
    function injDerivative(ast, ctx, A) {
        var P = ratParts(ast);
        if (!P || zerosOf(P.D).length) return null; // shortcut: dziedzina z dziurami (1/x) — tam sam znak pochodnej nie wystarcza
        var cN = coefs(P.tN, 'x'), cD = coefs(P.tD, 'x'), der = function (c) { return c.slice(1).map(function (a, i) { return mul(a, R(BigInt(i + 1))); }); };
        var pm = function (a, b) { var out = []; a.forEach(function (x, i) { b.forEach(function (y, j) { out[i + j] = add(out[i + j] || ZERO, mul(x, y)); }); }); return out; };
        var lin2 = function (a, b) { var n = Math.max(a.length, b.length), out = []; for (var i = 0; i < n; i++) out.push(sub(a[i] || ZERO, b[i] || ZERO)); while (out.length && isZero(out[out.length - 1])) out.pop(); return out; };
        var num = lin2(pm(der(cN), cD), pm(cN, der(cD)));
        if (!num.length) return null;
        var constD = cD.length === 1;
        if (constD) num = num.map(function (a) { return div(a, mul(cD[0], cD[0])); });
        var numT = polyText(num, 'x', ctx);
        var steps = [{ label: 'Liczę pochodną', math: 'f′(x) = ' + (constD ? numT : (/\s/.test(numT) ? '(' + numT + ')' : numT) + '/(' + polyText(cD, 'x', ctx) + ')²'), formula: { id: constD ? 'pochodna-potegi' : 'pochodna-ilorazu' } }];
        var zs = num.length > 1 ? zerosOf(parseTokens(tokenize(numT.replace(/−/g, '-'), {}))) : [];
        zs = zs.sort(function (a, b) { return a.value - b.value; });
        var pv = function (x) { return num.reduce(function (acc, a, i) { return acc + toNum(a) * Math.pow(x, i); }, 0); };
        var mids = zs.length ? [zs[0].value - 1].concat(zs.slice(1).map(function (z, i) { return (zs[i].value + z.value) / 2; }), [zs[zs.length - 1].value + 1]) : [0];
        var sg = mids.map(function (x) { return pv(x) > 0 ? 1 : -1; });
        if (sg.every(function (v) { return v === sg[0]; })) {
            steps.push({ label: 'Pochodna ma stały znak', math: '(−∞, +∞): f′(x) ' + (sg[0] > 0 ? '≥ 0, f rośnie' : '≤ 0, f maleje'), formula: { id: 'monotonicznosc-pochodna' } });
            return { steps: steps, inj: true };
        }
        var ivs = mids.map(function (_, i) { return (i ? '(' + zs[i - 1].text : '(−∞') + ', ' + (i < zs.length ? zs[i].text + ')' : '+∞)'); });
        var pair = A && A.pair ? '\nf(' + fmt(A.pair[0], ctx) + ') = f(' + fmt(A.pair[1], ctx) + ') = ' + fmt(A.val, ctx) : '';
        // [EN] ten sam zapis co „Badam znak pochodnej”: (−∞, −1): f′(x) < 0, f maleje
        steps.push({ label: 'Pochodna zmienia znak', math: ivs.map(function (iv, i) { return iv + ': f′(x) ' + (sg[i] > 0 ? '> 0, f rośnie' : '< 0, f maleje'); }).join('\n') + pair, formula: { id: 'monotonicznosc-pochodna' } });
        return { steps: steps, inj: false };
    }
    function solveInjective(src) {
        var s0 = stripF(src), ast = parseTokens(tokenize(s0, /(?:^|[^a-z])e(?![a-z])/.test(s0) ? { econst: true } : {})), ctx = { dec: hasDecimal(ast) };
        if (firstVar(ast) !== 'x') throw new NotSupported();
        var head = { label: 'Funkcja', math: 'f(x) = ' + show(ast, ctx) }, YES = 'Funkcja różnowartościowa', NO = 'Funkcja nie jest różnowartościowa';
        var A = affineParts(ast), Ly = A && layer(A.g), Lu = Ly && linArg(Ly.u), out;
        if (Ly && Lu && !ratParts(ast)) { // [EN] warstwa z rejestru (2ˣ, ln, arctg, sin…); wielomiany i wymierne idą algebrą
            var g1 = atX(A.g, X1), g2 = atX(A.g, X2), gOfX = Object.assign({}, A.g);
            gOfX[Ly.slot] = { k: 'var', v: 'x' };
            var name = plain(gOfX, ctx), stA = [{ label: 'Zakładam, że f(x₁) = f(x₂)', math: show(atX(ast, X1), ctx) + ' = ' + show(atX(ast, X2), ctx), formula: { id: 'roznowartosciowosc' } }];
            if (!(eq(A.k, ONE) && isZero(A.c))) stA.push({ label: 'Odejmuję i dzielę obie strony przez to samo', math: show(g1, ctx) + ' = ' + show(g2, ctx), formula: { id: 'obie-strony' } });
            if (Ly.mono) {
                var u1 = plain(atX(Ly.u, X1), ctx), u2 = plain(atX(Ly.u, X2), ctx), mono = Ly.mono === 'inc' ? 'rosnąca' : 'malejąca';
                stA.push({ label: 'Funkcja ' + name + ' jest ' + mono, math: u1 + ' = ' + u2 + (u1 === 'x₁' ? '' : '\nx₁ = x₂'), formula: { id: 'roznowartosciowosc' } });
                var dir = (Ly.mono === 'inc' ? 1 : -1) * (A.k.n > 0n ? 1 : -1) * (Lu.p.n > 0n ? 1 : -1);
                var stB = [{ label: 'Badam monotoniczność', math: 'f(x) = ' + show(ast, ctx) + '\nf ' + (dir > 0 ? 'rośnie' : 'maleje') + ' w całej dziedzinie', formula: { id: 'monotonicznosc-pochodna' } }];
                out = done('Różnowartościowość', YES, null, [head].concat(stA, [{ label: 'Odpowiedź', math: YES }]));
                out.explain.methods = [{ label: 'f(x₁) = f(x₂)', steps: out.explain.steps }, { label: 'Z monotoniczności', steps: [head].concat(stB, [{ label: 'Odpowiedź', math: YES, final: true }]) }];
                return out;
            }
            if (!Ly.same) throw new NotSupported();
            var xOf = function (u) { return epMul(div(ONE, Lu.p), epAdd(u, neg(evalExact(Ly.u, { x: ZERO })))); }, a1 = xOf(Ly.same[0]), a2 = xOf(Ly.same[1]);
            if (!near(evalNum(ast, { x: epNum(a1) }), evalNum(ast, { x: epNum(a2) }))) throw new NotSupported(); // [EN] bezpiecznik
            return done('Różnowartościowość', NO, null, [head, stA[0], { label: 'Szukam dwóch różnych x z tym samym wynikiem', math: 'f(' + epText(a1, ctx) + ') = f(' + epText(a2, ctx) + ')\n' + epText(a1, ctx) + ' ≠ ' + epText(a2, ctx), formula: { id: 'roznowartosciowosc' } }, { label: 'Odpowiedź', math: NO }]);
        }
        var alg = injAlgebra(ast, ctx);
        if (!alg) throw new NotSupported();
        var verdict = alg.inj ? YES : NO;
        out = done('Różnowartościowość', verdict, null, [head].concat(alg.steps, [{ label: 'Odpowiedź', math: verdict }]));
        var dv = injDerivative(ast, ctx, alg);
        if (dv && dv.inj === alg.inj) out.explain.methods = [{ label: 'f(x₁) = f(x₂)', steps: out.explain.steps }, { label: 'Z pochodnej', steps: [head].concat(dv.steps, [{ label: 'Odpowiedź', math: verdict, final: true }]) }];
        return out;
    }

    // ── Zbiór wartości (etap B): parabola z wierzchołka, k·g(u) + c dla g = sin, cos, tg, √, |…|, eˣ ──
    // [EN] koniec przedziału: ułamek albo {r, p} = r + p·π (ZW arcusów: ⟨−π/2, π/2⟩, 2·arctg x + 1 < π + 1)
    function epMk(r, p) { return isZero(p) ? r : { r: r, p: p }; }
    function epParts(x) { return x.p ? x : { r: x, p: ZERO }; }
    function epOf(t) { // [EN] tekst z rejestru („-pi/2”, „1”, null) → koniec
        if (t === null) return null;
        var m = /^(-?)(\d*)(pi)?(?:\/(\d+))?$/.exec(t), q = R((m[1] ? -1n : 1n) * BigInt(m[2] || '1'), BigInt(m[4] || '1'));
        return m[3] ? { r: ZERO, p: q } : q;
    }
    function epAdd(x, c) { var e = epParts(x); return epMk(add(e.r, c), e.p); }
    function epMul(k, x) { var e = epParts(x); return epMk(mul(k, e.r), mul(k, e.p)); }
    function epNum(x) { var e = epParts(x); return toNum(e.r) + toNum(e.p) * Math.PI; }
    function epEq(a, b) { var A = epParts(a), B = epParts(b); return eq(A.r, B.r) && eq(A.p, B.p); }
    function piTerm(p) { var a = p.n < 0n ? -p.n : p.n; return (p.n < 0n ? '−' : '') + (a === 1n ? '' : a.toString()) + 'π' + (p.d === 1n ? '' : '/' + p.d); }
    function epText(x, ctx) { // [EN] π/2 + 1, 1 − π/2, −π
        var e = epParts(x);
        if (isZero(e.p)) return fmt(e.r, ctx || {});
        if (isZero(e.r)) return piTerm(e.p);
        return e.p.n > 0n ? piTerm(e.p) + (e.r.n < 0n ? ' − ' : ' + ') + fmtAbs(e.r, ctx || {}) : fmt(e.r, ctx || {}) + ' − ' + piTerm(neg(e.p));
    }
    function ivText(I) { // [EN] {lo, loC, hi, hiC} → ⟨−2, 4⟩, (0, +∞), ℝ
        if (!I.lo && !I.hi) return 'ℝ';
        if (I.lo && I.hi && epEq(I.lo, I.hi)) return '{' + epText(I.lo) + '}';
        return (I.lo ? (I.loC ? '⟨' : '(') + epText(I.lo) : '(−∞') + ', ' + (I.hi ? epText(I.hi) + (I.hiC ? '⟩' : ')') : '+∞)');
    }
    function ivIneq(I, mid) { // [EN] −1 ≤ sin(x) ≤ 1, √x ≥ 0, eˣ > 0
        if (I.lo && I.hi) return epText(I.lo) + (I.loC ? ' ≤ ' : ' < ') + mid + (I.hiC ? ' ≤ ' : ' < ') + epText(I.hi);
        if (I.lo) return mid + (I.loC ? ' ≥ ' : ' > ') + epText(I.lo);
        if (I.hi) return mid + (I.hiC ? ' ≤ ' : ' < ') + epText(I.hi);
        return mid + ' ∈ ℝ';
    }
    function ivMap(I, k, c) { // [EN] k·I + c; k < 0 odwraca końce
        var m = function (x) { return x && epAdd(epMul(k, x), c); };
        return k.n < 0n ? { lo: m(I.hi), loC: I.hiC, hi: m(I.lo), hiC: I.loC } : { lo: m(I.lo), loC: I.loC, hi: m(I.hi), hiC: I.hiC };
    }
    function ivOf(a) { return a ? { lo: epOf(a[0]), loC: a[2], hi: epOf(a[1]), hiC: a[3] } : null; }
    function ivHas(I, t) { return (!I.lo || t > epNum(I.lo) - 1e-9) && (!I.hi || t < epNum(I.hi) + 1e-9); }
    function ivSamples(I) { // [EN] trzy liczby ze środka przedziału — do bezpieczników
        var lo = I.lo ? epNum(I.lo) : null, hi = I.hi ? epNum(I.hi) : null;
        if (lo !== null && hi !== null) return [0.2, 0.5, 0.8].map(function (t) { return lo + (hi - lo) * t; });
        if (lo !== null) return [0.5, 1.3, 3.7].map(function (t) { return lo + t; });
        if (hi !== null) return [0.5, 1.3, 3.7].map(function (t) { return hi - t; });
        return [-2.3, 0.4, 1.7];
    }
    /* [EN] Warstwa g(u): własności funkcji z rejestru (js/math-fns.js) albo potęgi/pierwiastka, w jednym kształcie:
       ran (ZW przy u po całej dziedzinie), mono, inv(prawa strona) → drzewo, invOn, same (kontrprzykład).
       Z niej korzystają zbiór wartości, odwrotna i różnowartościowość — nowa funkcja to wpis w rejestrze. */
    function tplTree(t, rhs) { return substV(parseTokens(tokenize(t, { calculus: true })), 'u', rhs); }
    function powNode(a, e) { return { k: 'pow', a: Object.assign({}, a, { paren: !(a.k === 'var' || a.k === 'num' && isInt(a.v) && a.v.n >= 0n) }), b: { k: 'num', v: e } }; }
    function layer(g) {
        var POS = { lo: ZERO, loC: false, hi: null }, NONNEG = { lo: ZERO, loC: true, hi: null }, ALL = { lo: null, hi: null };
        if (g.k === 'fn' && FNS.byId[g.f]) {
            var F = FNS.byId[g.f];
            return { u: g.a, slot: 'a', ran: ivOf(F.ran), mono: F.mono, inv: F.inv && function (r) { return tplTree(F.inv, r); }, invOn: ivOf(F.invOn || null), same: F.same && F.same.map(epOf) };
        }
        if (g.k === 'sqrt') return { u: g.a, slot: 'a', ran: NONNEG, mono: 'inc', inv: function (r) { return powNode(r, R(2n)); } };
        if (g.k === 'abs') return { u: g.a, slot: 'a', ran: NONNEG, mono: null, same: [neg(ONE), ONE] };
        if (g.k === 'pow' && !hasVars(g.a) && hasVars(g.b)) { // [EN] aˣ: e albo liczba całkowita ≥ 2 (log₂), inne podstawy bez odwrotnej
            var isE = g.a.k === 'const' && g.a.v === 'e', a = isE ? null : g.a.k === 'num' ? g.a.v : null;
            if (!isE && !(a && a.n > 0n && !eq(a, ONE))) return null;
            var invT = isE ? 'ln(u)' : isInt(a) && a.n >= 2n ? 'log_' + a.n + '(u)' : null;
            return { u: g.b, slot: 'b', ran: POS, mono: isE || a.n > a.d ? 'inc' : 'dec', inv: invT && function (r) { return tplTree(invT, r); } };
        }
        var e = g.k === 'pow' && hasVars(g.a) && !hasVars(g.b) ? evalExact(g.b, {}) : null;
        if (e && e.n > 0n) { // [EN] uⁿ i ⁿ√u = u^(1/n)
            if (isInt(e) && e.n >= 2n) return e.n % 2n ? { u: g.a, slot: 'a', ran: ALL, mono: 'inc', inv: function (r) { return powNode(r, R(1n, e.n)); } } : { u: g.a, slot: 'a', ran: NONNEG, mono: null, same: [neg(ONE), ONE] };
            if (e.n === 1n && e.d >= 2n) return { u: g.a, slot: 'a', ran: e.d % 2n ? ALL : NONNEG, mono: 'inc', inv: function (r) { return powNode(r, R(e.d)); } };
        }
        return null;
    }
    // [EN] f = k·g + c (jedna część z x, reszta liczby) → {g, k, c} albo null
    function affineParts(ast) {
        var parts = signedParts(ast, 1, []), withV = parts.filter(function (pp) { return hasVars(pp.n); });
        if (withV.length !== 1) return null;
        var n = withV[0].n, g = n, k = ONE;
        if (n.k === 'mul' && !hasVars(n.a)) { k = evalExact(n.a, {}); g = n.b; }
        else if (n.k === 'mul' && !hasVars(n.b)) { k = evalExact(n.b, {}); g = n.a; }
        else if (n.k === 'div' && !hasVars(n.b)) { k = div(ONE, evalExact(n.b, {})); g = n.a; }
        if (withV[0].s < 0) k = neg(k);
        if (isZero(k)) return null;
        var c = parts.filter(function (pp) { return !hasVars(pp.n); }).reduce(function (acc, pp) { return add(acc, pp.s > 0 ? evalExact(pp.n, {}) : neg(evalExact(pp.n, {}))); }, ZERO);
        return { g: Object.assign({}, g, { paren: false }), k: k, c: c };
    }
    function baseRange(g) { // [EN] zbiór wartości samej funkcji g(u) przy u liniowym (u przebiega całą oś)
        var L = layer(g);
        return L && L.ran && linArg(L.u) ? L.ran : null;
    }
    // [EN] C3: zbiór wartości a·sin(u) + b·cos(u) + c (ten sam liniowy argument u) metodą kąta pomocniczego R = √(a² + b²)
    function sinCosRange(ast, v, ctx, steps) {
        var parts = signedParts(ast, 1, []), a = qsFromRat(ZERO), b = qsFromRat(ZERO), c = ZERO;
        var argNode = null, argKey = null, argL = null;
        for (var i = 0; i < parts.length; i++) {
            var p = parts[i];
            if (!hasVars(p.n)) {
                var cv = evalExact(p.n, {});
                c = add(c, p.s < 0 ? neg(cv) : cv);
                continue;
            }
            var n = p.n, fnN = null, coefN = /** @type {MNode} */ ({ k: 'num', v: ONE });
            if (n.k === 'fn') fnN = n;
            else if (n.k === 'mul' && n.b.k === 'fn' && !hasVars(n.a)) { fnN = n.b; coefN = n.a; }
            else if (n.k === 'mul' && n.a.k === 'fn' && !hasVars(n.b)) { fnN = n.a; coefN = n.b; }
            else if (n.k === 'div' && n.a.k === 'fn' && !hasVars(n.b)) { fnN = n.a; coefN = { k: 'div', a: { k: 'num', v: ONE }, b: n.b }; }
            if (!fnN || (fnN.f !== 'sin' && fnN.f !== 'cos')) return null;
            var L = linArgPi(fnN.a);
            if (!L || L.v !== v) return null;
            var k = show(fnN.a, {});
            if (argKey === null) { argKey = k; argNode = fnN.a; argL = L; }
            else if (argKey !== k) return null;
            var cq = qsFromAst(coefN);
            if (!cq) return null;
            if (p.s < 0) cq = qsNeg(cq);
            if (fnN.f === 'sin') a = qsAdd(a, cq); else b = qsAdd(b, cq);
            if (!a || !b) return null;
        }
        if (!argNode || (isZero(a.p) && isZero(a.q)) || (isZero(b.p) && isZero(b.q))) return null;
        var a2 = qsMul(a, a), b2 = qsMul(b, b);
        if (!a2 || !b2 || a2.d !== 1n || b2.d !== 1n) return null;
        var R2 = add(a2.p, b2.p), Rq = qsSqrt(R2);
        if (!Rq || (isZero(Rq.p) && isZero(Rq.q))) return null;
        var lo = qsSub(qsFromRat(c), Rq), hi = qsAdd(qsFromRat(c), Rq);
        if (!lo || !hi) return null;
        var parS = function (q) { var t = qsFmt(q); return /^−|\/| /.test(t) ? '(' + t + ')' : t; };
        var R2T = fmt(R2, ctx), RT = qsFmt(Rq), negRT = qsFmt(qsNeg(Rq)), uT = plain(argNode, ctx);
        var sumTerm = function (coef, fnName, first) {
            var negC = qsNum(coef) < 0, absC = negC ? qsNeg(coef) : coef, ct = qsFmt(absC);
            var body = (ct === '1' ? '' : (/\//.test(ct) ? '(' + ct + ')' : ct)) + fnName + '(' + uT + ')';
            return first ? (negC ? '−' + body : body) : (negC ? ' − ' + body : ' + ' + body);
        };
        var trigSum = sumTerm(a, 'sin', true) + sumTerm(b, 'cos', false);
        var ampChain = 'R = ⟦√(a² + b²)⟧ = √(' + parS(a) + '² + ' + parS(b) + '²) = √(' + fmt(a2.p, ctx) + ' + ' + fmt(b2.p, ctx) + ') = √' + (/\//.test(R2T) ? '(' + R2T + ')' : R2T);
        if ('√' + R2T !== RT) ampChain += ' = ' + RT;
        steps.push({ label: 'Liczę amplitudę metodą kąta pomocniczego', math: ampChain, formula: { id: 'kat-pomocniczy', here: 'a = ' + qsFmt(a) + ', b = ' + qsFmt(b) } });
        steps.push({ label: 'Zapisuję sumę jako jeden sinus', math: trigSum + ' = ' + (RT === '1' ? '' : (/\//.test(RT) ? '(' + RT + ')' : RT)) + 'sin(' + uT + ' + φ)\n' + negRT + ' ≤ ' + trigSum + ' ≤ ' + RT, formula: { id: 'kat-pomocniczy' } });
        var loT = qsFmt(lo), hiT = qsFmt(hi);
        if (!isZero(c)) {
            var absC = c.n < 0n ? neg(c) : c, cSign = c.n < 0n ? ' − ' : ' + ';
            steps.push({ label: (c.n > 0n ? 'Dodaję ' : 'Odejmuję ') + fmt(absC, ctx), math: loT + ' ≤ ' + trigSum + cSign + fmt(absC, ctx) + ' ≤ ' + hiT, formula: { id: 'obie-strony' } });
        }
        // [EN] bezpiecznik liczbowy: gęsta siatka po pełnym okresie + analityczne ekstrema z kąta φ = atan2(b, a)
        var loN = qsNum(lo), hiN = qsNum(hi), aN = qsNum(a), bN = qsNum(b), rN = qsNum(Rq);
        var pN = toNum(argL.p), qN = toNum(argL.qr) + toNum(argL.qp) * Math.PI, period = 2 * Math.PI / Math.abs(pN);
        var maxY = -Infinity, minY = Infinity;
        for (var j = 0; j < 360; j++) {
            var xj = period * j / 360, yj = evalNum(ast, envOf(v, xj));
            if (!isFinite(yj) || yj < loN - 1e-9 * (1 + Math.abs(loN)) || yj > hiN + 1e-9 * (1 + Math.abs(hiN))) throw new NotSupported();
            if (yj > maxY) maxY = yj;
            if (yj < minY) minY = yj;
        }
        var phi = Math.atan2(bN, aN), xMax = (Math.PI / 2 - phi - qN) / pN, xMin = (-Math.PI / 2 - phi - qN) / pN;
        if (!near(evalNum(ast, envOf(v, xMax)), hiN) || !near(evalNum(ast, envOf(v, xMin)), loN)) throw new NotSupported();
        if (maxY < hiN - 1e-2 * rN || minY > loN + 1e-2 * rN) throw new NotSupported();
        var zw = '⟨' + loT + ', ' + hiT + '⟩';
        steps.push({ label: 'Odpowiedź', math: 'ZW = ' + zw });
        return done('Zbiór wartości', 'ZW = ' + zw, null, steps);
    }
    function solveRange(src) {
        var ast = parseTokens(tokenize(stripF(src), { calculus: true })), ctx = { dec: hasDecimal(ast) }, v = firstVar(ast);
        if (!v) throw new NotSupported();
        var steps = [{ label: 'Funkcja', math: 'f(' + v + ') = ' + show(ast, ctx) }], I, tq = null;
        try { tq = collect(termsOf(ast)); } catch (e) { if (!(e instanceof NotSupported)) throw e; }
        var poly = tq && varsOf(tq).length === 1 && tq.every(function (q) { return Object.keys(q.e).every(function (k) { return q.e[k] > 0; }); });
        if (poly && coefs(tq, v).length === 3) { // [EN] parabola: q z wierzchołka, ramiona z a
            var c = coefs(tq, v), a = c[2], p = div(neg(c[1]), mul(R(2n), a)), q = evalExact(ast, envOf(v, p));
            steps.push({ label: 'Liczę wierzchołek paraboli', math: 'p = ⟦−b/(2a)⟧ = ' + fmt(p, ctx) + '\nq = f(' + fmt(p, ctx) + ') = ' + fmt(q, ctx), formula: { id: 'wierzcholek', here: 'a = ' + fmt(a, ctx) + ', b = ' + fmt(c[1], ctx) } });
            I = a.n > 0n ? { lo: q, loC: true, hi: null } : { lo: null, hi: q, hiC: true };
            steps.push({ label: 'Odczytuję zbiór wartości z paraboli', math: 'a ' + (a.n > 0n ? '> 0: ramiona w górę, najmniejsza wartość to q' : '< 0: ramiona w dół, największa wartość to q') + '\nZW = ' + ivText(I), formula: { id: 'zbior-wartosci' } });
        } else if (poly && coefs(tq, v).length <= 2) {
            I = coefs(tq, v).length === 2 ? { lo: null, hi: null } : { lo: coefs(tq, v)[0] || ZERO, loC: true, hi: coefs(tq, v)[0] || ZERO, hiC: true };
            steps.push({ label: coefs(tq, v).length === 2 ? 'Funkcja liniowa przyjmuje każdą wartość' : 'Funkcja stała', math: 'ZW = ' + ivText(I), formula: { id: 'zbior-wartosci' } });
        } else {
            var A = affineParts(ast);
            if (!A) {
                var sc = sinCosRange(ast, v, ctx, steps);
                if (sc) return sc;
                throw new NotSupported();
            }
            var g = A.g, k = A.k, cc = A.c, G = baseRange(g);
            if (!G) throw new NotSupported();
            var gT = plain(g, ctx), kT = coefText(k, ctx) + gT;
            steps.push({ label: 'Zbiór wartości funkcji ' + gT, math: ivIneq(G, gT), formula: { id: 'zbior-wartosci' } });
            var Ik = ivMap(G, k, ZERO);
            if (!eq(k, ONE)) steps.push({ label: 'Mnożę przez ' + fmt(k, ctx) + (k.n < 0n ? ' i odwracam znaki nierówności' : ''), math: ivIneq(Ik, kT), formula: { id: 'obie-strony' } });
            I = ivMap(G, k, cc);
            if (!isZero(cc)) steps.push({ label: (cc.n > 0n ? 'Dodaję ' : 'Odejmuję ') + fmt(cc.n < 0n ? neg(cc) : cc, ctx), math: ivIneq(I, kT + (cc.n > 0n ? ' + ' : ' − ') + fmt(cc.n < 0n ? neg(cc) : cc, ctx)), formula: { id: 'obie-strony' } });
        }
        [-3.1, -1.2, 0.4, 1.7, 2.9, 6.3].forEach(function (x) { // [EN] bezpiecznik: wartości w zbiorze
            var y = evalNum(ast, envOf(v, x));
            if (!isFinite(y)) return;
            if (!ivHas(I, y)) throw new NotSupported();
        });
        steps.push({ label: 'Odpowiedź', math: 'ZW = ' + ivText(I) });
        return done('Zbiór wartości', 'ZW = ' + ivText(I), null, steps);
    }

    // ── Asymptoty funkcji wymiernej P/Q (etap B) ──
    function polyDivR(P, Q) { // [EN] współczynniki od najniższej potęgi; {q, r}
        var r = P.slice(), dq = Q.length - 1, out = [];
        for (var i = r.length - 1 - dq; i >= 0; i--) {
            var t = div(r[i + dq], Q[dq]); out[i] = t;
            for (var j = 0; j <= dq; j++) r[i + j] = sub(r[i + j], mul(t, Q[j]));
        }
        for (var z = 0; z < out.length; z++) if (!out[z]) out[z] = ZERO;
        r = r.slice(0, dq); while (r.length && isZero(r[r.length - 1])) r.pop();
        return { q: out, r: r };
    }
    function solveAsymptotes(src) {
        var ast = parseTokens(tokenize(stripF(src), {})), ctx = { dec: hasDecimal(ast) }, v = firstVar(ast);
        if (!v || ast.k !== 'div') throw new NotSupported(); // shortcut: tylko funkcja wymierna P/Q
        var pc = function (n) { var t = collect(termsOf(n)); if (varsOf(t).some(function (w) { return w !== v; }) || t.some(function (q) { return Object.keys(q.e).some(function (k) { return q.e[k] < 0; }); })) throw new NotSupported(); var c = coefs(t, v); while (c.length && isZero(c[c.length - 1])) c.pop(); return c; };
        var P = pc(ast.a), Q = pc(ast.b);
        if (Q.length < 2) throw new NotSupported();
        var steps = [{ label: 'Funkcja', math: 'f(' + v + ') = ' + show(ast, ctx) }], out = [];
        var f = function (x) { return evalNum(ast, envOf(v, x)); };
        var zs = zerosOf(ast.b), vert = zs.filter(function (z) { return Math.abs(f(z.value + 1e-7)) > 1e4 || Math.abs(f(z.value - 1e-7)) > 1e4; });
        var holes = zs.filter(function (z) { return vert.indexOf(z) < 0; });
        var zLine = zs.length === 1 && v + ' = ' + zs[0].text === plain(ast.b, ctx) + ' = 0' ? '' : '\n' + (zs.length ? zs.map(function (z) { return v + ' = ' + z.text; }).join(', ') : 'mianownik nigdy nie jest zerem');
        steps.push({ label: 'Szukam asymptot pionowych', math: (zs.length ? plain(ast.b, ctx) + ' = 0' + zLine : plain(ast.b, ctx) + ' ≠ 0 dla każdego ' + v + '\nmianownik nigdy nie jest zerem')
            + vert.map(function (z) { return '\nw punkcie ' + z.text + ': licznik ≠ 0, wartości uciekają do ±∞'; }).join('')
            + holes.map(function (z) { return '\nw punkcie ' + z.text + ': licznik też 0, czynnik się skraca, asymptoty nie ma'; }).join(''), formula: { id: 'asymptoty' } });
        vert.forEach(function (z) { out.push('pionowa ' + v + ' = ' + z.text); });
        var dP = P.length - 1, dQ = Q.length - 1;
        if (dP < dQ) { steps.push({ label: 'Szukam asymptoty poziomej', math: 'stopień licznika < stopień mianownika\ny = 0', formula: { id: 'asymptoty' } }); out.push('pozioma y = 0'); }
        else if (dP === dQ) { var L = div(P[dP], Q[dQ]); steps.push({ label: 'Szukam asymptoty poziomej', math: 'stopnie równe: dzielę liczby przy najwyższych potęgach\ny = ' + fmt(P[dP], ctx) + '/' + fmtDen(Q[dQ], ctx) + (fmt(P[dP], ctx) + '/' + fmtDen(Q[dQ], ctx) === fmt(L, ctx) ? '' : ' = ' + fmt(L, ctx)), formula: { id: 'asymptoty' } }); out.push('pozioma y = ' + fmt(L, ctx)); }
        else if (dP === dQ + 1) {
            var dv = polyDivR(P, Q), line = polyText(dv.q, v, ctx);
            var rT = dv.r.length ? polyText(dv.r, v, ctx) : ''; // [EN] dzielenie jako tożsamość: P = Q · iloraz + reszta
            steps.push({ label: 'Dzielę licznik przez mianownik', math: polyText(P, v, ctx) + ' = (' + polyText(Q, v, ctx) + ')(' + line + ')' + (rT ? (/^−/.test(rT) ? ' − ' + rT.slice(1) : ' + ' + rT) : '') + '\niloraz ' + line + (rT ? ', reszta ' + rT : ', bez reszty'), formula: { id: 'dzielenie-z-reszta' } });
            steps.push({ label: 'Szukam asymptoty ukośnej', math: 'reszta przez mianownik dąży do 0\ny = ' + line, formula: { id: 'asymptoty' } });
            out.push('ukośna y = ' + line);
            [50, 200, -80].forEach(function (x) { if (Math.abs(f(x) - evalNum(parseTokens(tokenize(line.replace(/−/g, '-'), {})), envOf(v, x))) > 1) throw new NotSupported(); }); // [EN] bezpiecznik
        } else steps.push({ label: 'Szukam asymptoty poziomej', math: 'stopień licznika większy o ' + (dP - dQ) + ': brak poziomej i ukośnej', formula: { id: 'asymptoty' } });
        var text = out.length ? out.join('; ') : 'Brak asymptot';
        steps.push({ label: 'Odpowiedź', math: out.length ? out.join('\n') : text });
        return done('Asymptoty', text, null, steps);
    }

    // ── Monotoniczność i ekstrema wielomianu i funkcji wymiernej (etap B + C3): dziedzina, pochodna, ℚ(√d) ──
    function qsEvalPoly(cs, xQs) {
        var acc = qsFromRat(ZERO);
        for (var i = cs.length - 1; i >= 0; i--) {
            var prod = qsMul(acc, xQs);
            if (!prod) return null;
            acc = qsAdd(prod, qsFromRat(cs[i]));
            if (!acc) return null;
        }
        return acc;
    }
    function solveFMono(src, ext) {
        var ast = parseTokens(tokenize(stripF(src), {})), ctx = { dec: hasDecimal(ast) }, v = firstVar(ast);
        if (!v) throw new NotSupported();
        var q = ratOf(ast, v), N = pTrim(q.N.slice()), D = pTrim(q.D.slice());
        var isRat = D.length > 1;
        if (!isRat) {
            N = N.map(function (c0) { return div(c0, D[0]); });
            D = [ONE];
            if (N.length < 2) throw new NotSupported();
        }
        var pDer = function (cs) { return cs.length <= 1 ? [ZERO] : pTrim(cs.slice(1).map(function (x, i) { return mul(x, R(BigInt(i + 1))); })); };
        var fp = 'f′(' + v + ')';
        var steps = [{ label: 'Funkcja', math: 'f(' + v + ') = ' + (isRat ? show(ast, ctx) : polyText(N, v, ctx)) }];
        var poles = [];
        if (isRat) {
            var dText0 = polyText(D, v, ctx);
            poles = zerosOf(parseTokens(tokenize(dText0.replace(/−/g, '-'), {})))
                .sort(function (a, b) { return a.value - b.value; })
                .filter(function (p, i, all) { return !i || Math.abs(p.value - all[i - 1].value) > 1e-12; });
            var domLine = poles.length ? 'D = ℝ \\ {' + poles.map(function (p) { return p.text; }).join(', ') + '}' : 'D = ℝ';
            steps.push({ label: 'Wyznaczam dziedzinę', math: dText0 + ' ≠ 0\n' + (poles.length ? poles.map(function (p) { return v + ' ≠ ' + p.text; }).join(' i ') : 'mianownik nigdy nie jest zerem') + '\n' + domLine, formula: { id: 'dziedzina' } });
        }
        var num;
        if (!isRat) {
            num = pDer(N);
            steps.push({ label: 'Liczę pochodną', math: fp + ' = ' + polyText(num, v, ctx), formula: { id: 'pochodna-potegi' } });
        } else {
            var Np = pDer(N), Dp = pDer(D);
            num = pTrim(pAdd(pMul(Np, D), pNeg(pMul(N, Dp))));
            if (pZero(num)) throw new NotSupported();
            var nT = polyText(N, v, ctx), dT = polyText(D, v, ctx), npT = polyText(Np, v, ctx), dpT = polyText(Dp, v, ctx), numT = polyText(num, v, ctx);
            var wrapSum = function (s) { return /\s[+−]\s/.test(s) ? '(' + s + ')' : s; };
            var wrapMul = function (s) { return /^−|\s[+−]\s/.test(s) ? '(' + s + ')' : s; };
            var dSq = (D.length === 2 && isZero(D[0]) && eq(D[1], ONE)) ? v + '²' : '(' + dT + ')²';
            var rawDer = '(' + wrapMul(npT) + ' · ' + wrapMul(dT) + ' − ' + wrapMul(nT) + ' · ' + wrapMul(dpT) + ')/' + dSq;
            steps.push({ label: 'Liczę pochodną', math: fp + ' = ' + rawDer + ' = ' + wrapSum(numT) + '/' + dSq, formula: { id: 'pochodna-ilorazu' } });
        }
        var isPole = function (z) { return poles.some(function (p) { return Math.abs(p.value - z.value) < 1e-9; }); };
        var rawZs = num.length > 1 ? zerosOf(parseTokens(tokenize(polyText(num, v, ctx).replace(/−/g, '-'), {}))) : [];
        rawZs = rawZs.sort(function (a, b) { return a.value - b.value; }).filter(function (p, i, all) { return !i || Math.abs(p.value - all[i - 1].value) > 1e-12; });
        var zs = rawZs.filter(function (z) { return !isPole(z); });
        if (num.length > 1 || isRat) {
            var zMath;
            if (num.length <= 1) {
                zMath = fp + ' ≠ 0\nbrak miejsc zerowych';
            } else if (rawZs.length > zs.length) {
                zMath = fp + ' = 0\n'
                    + rawZs.map(function (z) { return v + ' = ' + z.text + (isPole(z) ? ' ∉ D' : ''); }).join(', ')
                    + (zs.length ? '' : '\nbrak miejsc zerowych w dziedzinie');
            } else {
                zMath = fp + ' = 0\n' + (zs.length ? zs.map(function (z) { return v + ' = ' + z.text; }).join(', ') : 'brak miejsc zerowych');
            }
            steps.push({ label: 'Szukam miejsc zerowych pochodnej', math: zMath, formula: { id: 'monotonicznosc-pochodna' } });
        }
        // [EN] punkty podziału osi: miejsca zerowe f′ (w D) i punkty spoza dziedziny (bieguny/dziury) — przedziały nigdy nie przechodzą przez biegun
        var pts = zs.map(function (z) { return { value: z.value, text: z.text, pole: false }; })
            .concat(poles.map(function (p) { return { value: p.value, text: p.text, pole: true }; }))
            .sort(function (a, b) { return a.value - b.value; });
        var dv = function (x) { return num.reduce(function (s, a, i) { return s + toNum(a) * Math.pow(x, i); }, 0); };
        var k = pts.length, mids = k ? [pts[0].value - 1].concat(pts.slice(1).map(function (p, i) { return (pts[i].value + p.value) / 2; }), [pts[k - 1].value + 1]) : [0];
        var sg = mids.map(function (x) { var y = dv(x); if (Math.abs(y) < 1e-12) throw new NotSupported(); return y > 0 ? 1 : -1; });
        var lo = function (i) { return i === 0 ? '(−∞' : (pts[i - 1].pole ? '(' : '⟨') + pts[i - 1].text; };
        var hi = function (i) { return i === k ? '+∞)' : pts[i].text + (pts[i].pole ? ')' : '⟩'); };
        var iv = function (r) { return r.from === 0 && r.to === k ? 'ℝ' : lo(r.from) + ', ' + hi(r.to); };
        var runs = []; // [EN] sklejam sąsiednie przedziały o tym samym znaku TYLKO przez punkt z dziedziny (nigdy przez biegun!)
        sg.forEach(function (s, i) {
            if (runs.length && runs[runs.length - 1].s === s && !pts[i - 1].pole) runs[runs.length - 1].to = i;
            else runs.push({ s: s, from: i, to: i });
        });
        // [EN] niezależny bezpiecznik liczbowy monotoniczności na każdym przedziale (f(x₁) < f(x₂) albo f(x₁) > f(x₂))
        runs.forEach(function (r) {
            var leftB = r.from === 0 ? (r.to === k ? -2 : pts[r.to].value - 2) : pts[r.from - 1].value;
            var rightB = r.to === k ? (r.from === 0 ? 2 : pts[r.from - 1].value + 2) : pts[r.to].value;
            var x1 = leftB + 0.3 * (rightB - leftB), x2 = leftB + 0.7 * (rightB - leftB);
            var y1 = evalNum(ast, envOf(v, x1)), y2 = evalNum(ast, envOf(v, x2));
            if (!isFinite(y1) || !isFinite(y2) || (r.s > 0 ? !(y1 < y2) : !(y1 > y2))) throw new NotSupported();
        });
        steps.push({ label: 'Badam znak pochodnej', math: runs.map(function (r) { return iv(r) + ': ' + fp + (r.s > 0 ? ' > 0, f rośnie' : ' < 0, f maleje'); }).join('\n'), formula: { id: 'monotonicznosc-pochodna' } });
        var up = runs.filter(function (r) { return r.s > 0; }).map(iv), down = runs.filter(function (r) { return r.s < 0; }).map(iv);
        var mono = (up.length ? 'rośnie w ' + up.join(' i ') : '') + (up.length && down.length ? '; ' : '') + (down.length ? 'maleje w ' + down.join(' i ') : '');
        var ex = [];
        for (var i = 1; i < runs.length; i++) {
            var pt = pts[runs[i].from - 1];
            if (pt.pole || runs[i - 1].s === runs[i].s) continue; // [EN] punkt spoza dziedziny nigdy nie jest ekstremum
            var xQs = qsFromAst(parseTokens(tokenize(pt.text.replace(/−/g, '-'), {})));
            if (!xQs) throw new NotSupported();
            var nQs = qsEvalPoly(N, xQs), dQs = qsEvalPoly(D, xQs), valQs = nQs && dQs ? qsDiv(nQs, dQs) : null;
            if (!valQs) throw new NotSupported();
            // [EN] bezpiecznik liczbowy ekstremum: dokładna wartość f(x₀) i znak po obu stronach x₀
            var x0 = qsNum(xQs), y0 = qsNum(valQs), f0 = evalNum(ast, envOf(v, x0));
            if (!near(f0, y0)) throw new NotSupported();
            var minDist = pts.reduce(function (m, o) { var d0 = Math.abs(o.value - x0); return d0 > 1e-9 && d0 < m ? d0 : m; }, 1);
            var h = Math.min(1e-3, 0.1 * minDist);
            var fl = evalNum(ast, envOf(v, x0 - h)), fr = evalNum(ast, envOf(v, x0 + h)), isMax = runs[i - 1].s > 0;
            if (!isFinite(fl) || !isFinite(fr) || (isMax ? !(fl < f0 && fr < f0) : !(fl > f0 && fr > f0))) throw new NotSupported();
            var valText = valQs.d === 1n ? fmt(valQs.p, ctx) : qsFmt(valQs) + ' ≈ ' + fmtApprox(y0);
            ex.push({ max: isMax, z: pt, valText: valText });
        }
        if (ext) steps.push({ label: 'Odczytuję ekstrema', math: ex.length ? ex.map(function (e) { return v + ' = ' + e.z.text + ': ' + fp + ' zmienia znak z ' + (e.max ? '+ na −' : '− na +') + ', ' + (e.max ? 'maksimum' : 'minimum') + ' f(' + e.z.text + ') = ' + e.valText; }).join('\n') : 'pochodna nie zmienia znaku: brak ekstremów', formula: { id: 'monotonicznosc-pochodna' } });
        var exT = ex.length ? ex.map(function (e) { return (e.max ? 'maksimum' : 'minimum') + ' f(' + e.z.text + ') = ' + e.valText; }).join('; ') : 'brak ekstremów';
        var text = ext ? exT : mono;
        steps.push({ label: 'Odpowiedź', math: (ext ? [exT, mono] : [mono]).join('\n') });
        return done(ext ? 'Ekstrema funkcji' : 'Monotoniczność funkcji', text, null, steps);
    }

    // ── Okres funkcji (etap B): a·sin(px + q) + … → T = 2π/|p| (tg, ctg: π/|p|), suma → NWW okresów ──
    var TRIG_ALL = { sin: 'sin', cos: 'cos', tan: 'tg', cot: 'ctg' };
    function linArg(u) { // [EN] p·x + q z wymiernymi p ≠ 0, q → {v, p} albo null
        var t;
        try { t = collect(termsOf(u)); } catch (e) { if (e instanceof NotSupported) return null; throw e; }
        var lin = t.filter(function (x) { return Object.keys(x.e).length; });
        if (lin.length !== 1) return null;
        var ks = Object.keys(lin[0].e);
        return ks.length === 1 && lin[0].e[ks[0]] === 1 && !isZero(lin[0].c) ? { v: ks[0], p: lin[0].c } : null;
    }
    function lcmR(a, b) { return R(a.n / gcd(a.n, b.n) * b.n, gcd(a.d, b.d)); } // [EN] NWW ułamków dodatnich
    function solvePeriod(src) {
        var ast = parseTokens(tokenize(src.replace(/^(?:f\s*\(\s*[a-z]\s*\)|y)\s*=\s*/, ''), {})), ctx = { dec: hasDecimal(ast) };
        var terms = [], v = null;
        signedParts(ast, 1, []).forEach(function (part) {
            if (!hasVars(part.n)) return; // [EN] stała nie zmienia okresu
            var n = part.n, T = n.k === 'fn' && TRIG_ALL[n.f] ? n : n.k === 'mul' && n.b.k === 'fn' && !hasVars(n.a) ? n.b : n.k === 'mul' && n.a.k === 'fn' && !hasVars(n.b) ? n.a : n.k === 'div' && n.a.k === 'fn' && !hasVars(n.b) ? n.a : null;
            var L = T && TRIG_ALL[T.f] && linArg(T.a);
            if (!L || (v && L.v !== v)) throw new NotSupported(); // shortcut: tylko suma a·trig(px + q), potęgi (sin²x) i iloczyny później
            v = L.v;
            var ap = L.p.n < 0n ? neg(L.p) : L.p, base = T.f === 'tan' || T.f === 'cot' ? ONE : R(2n);
            terms.push({ T: T, p: L.p, base: base, per: div(base, ap) });
        });
        if (!terms.length) throw new NotSupported();
        var steps = [{ label: 'Funkcja', math: 'f(' + v + ') = ' + show(ast, ctx) }], seen = {}, aL = v === 'a' ? 'k' : 'a'; // [EN] okres sin(2a): a to już zmienna
        terms.forEach(function (t) {
            var key = show(t.T, ctx);
            if (seen[key]) return;
            seen[key] = true;
            var pT = t.p.n < 0n ? '|' + fmt(t.p, ctx) + '|' : fmtDen(t.p, ctx), bT = eq(t.base, ONE) ? 'π' : '2π';
            var mid = eq(t.p, ONE) ? '' : ' = ' + bT + '/' + pT; // [EN] bez „2π/1” i bez powtórki „π/3 = π/3”
            steps.push({ label: 'Okres funkcji ' + key, math: 'T = ⟦' + bT + '/|' + aL + '|⟧' + (bT + '/' + pT === piText(t.per) ? mid : mid + ' = ' + piText(t.per)),
                formula: { id: 'okres-funkcji', here: aL + ' = ' + fmt(t.p, ctx), litery: { x: v, a: aL } } });
        });
        var T = terms.reduce(function (acc, t) { return lcmR(acc, t.per); }, terms[0].per);
        var pers = terms.map(function (t) { return piText(t.per); }).filter(function (x, i, all) { return all.indexOf(x) === i; });
        if (pers.length > 1) { // [EN] 2π = 2 · π = 3 · 2π/3: wielokrotność każdego okresu, bez zapisu NWW(…) spoza klawiatury
            var uniq = terms.filter(function (t, i) { return terms.findIndex(function (q) { return eq(q.per, t.per); }) === i; });
            steps.push({ label: 'Biorę najmniejszą wspólną wielokrotność okresów', math: 'T = ' + piText(T) + '\n' + uniq.map(function (t) { var k = div(T, t.per); return piText(T) + ' = ' + fmt(k, ctx) + ' · ' + piText(t.per); }).join('\n'), formula: { id: 'okres-funkcji' } });
        }
        // [EN] bezpiecznik: f(x + T) = f(x), a żadna część T/m (m = 2…12) nie jest okresem (np. sin x + sin(x + π) = 0)
        var f = function (x) { var env = {}; env[v] = x; return evalNum(ast, env); }, xs = [0.31, 1.27, 2.9, -0.83, 4.4];
        var isPer = function (P) { return xs.every(function (x) { var a = f(x), b = f(x + P); return isFinite(a) && isFinite(b) && Math.abs(a - b) < 1e-9 * (1 + Math.abs(a)); }); };
        if (!isPer(toNum(T) * Math.PI)) throw new NotSupported();
        for (var m = 2; m <= 12; m++) if (isPer(toNum(T) * Math.PI / m)) throw new NotSupported();
        steps.push({ label: 'Odpowiedź', math: 'T = ' + piText(T) });
        return done('Okres funkcji', 'T = ' + piText(T), toNum(T) * Math.PI, steps);
    }

    // ── D4b: sin α ± sin β, cos α ± cos β na iloczyn (reguła „suma-na-iloczyn” rejestrowana przez js/methods-limits.js);
    //    drugi sposób, gdy jeden kąt to 3× drugi: wzór na kąt potrojony, wyłączenie przed nawias i zwinięcie do iloczynu ──
    var _limitsMethods = null; // [EN] rejestrowane przez registerLimitsMethods (przerywa cykl z window.MATM0_METHODS_LIMITS)
    function sumToProductFn() {
        if (!_limitsMethods && typeof require === 'function') require('./methods-limits.js');
        return _limitsMethods && _limitsMethods.sumToProduct;
    }
    function numN(v) { return { k: 'num', v: v }; }
    function tidyN(n) { // [EN] −(x/4 + 1/2) → −x/4 − 1/2 przez silnik pochodnych (ten sam zapis co w granicach)
        var c = _calculus && _calculus._core;
        try { return c ? parseTokens(tokenize(c.show(c.fromAst(n)), { calculus: true })) : n; } catch (e) { return n; }
    }
    function mulN(a, b) { return { k: 'mul', a: a, b: b, implicit: true }; }
    function coefN(c, n) { // [EN] c·n z minusem przed iloczynem: −2sin(x)
        var a = c.n < 0n ? neg(c) : c, t = eq(a, ONE) ? n : mulN(numN(a), n);
        return c.n < 0n ? { k: 'neg', a: t } : t;
    }
    function polyN(terms) { // [EN] [{c, n}] → c₁n₁ ± c₂n₂ …, wyrazy zerowe pominięte
        var out = null;
        terms.filter(function (t) { return !isZero(t.c); }).forEach(function (t) {
            if (!out) { out = coefN(t.c, t.n); return; }
            out = t.c.n < 0n ? { k: 'sub', a: out, b: coefN(neg(t.c), t.n) } : { k: 'add', a: out, b: coefN(t.c, t.n) };
        });
        return out;
    }
    function trigSumProduct(ast) {
        if ((ast.k !== 'add' && ast.k !== 'sub') || !ast.a || ast.a.k !== 'fn' || !ast.b || ast.b.k !== 'fn' || ast.a.f !== ast.b.f || (ast.a.f !== 'sin' && ast.a.f !== 'cos')) return null;
        var A = ast.a, B = ast.b, f = A.f, L1 = linArg(A.a), L2 = linArg(B.a), stp = sumToProductFn();
        if (!L1 || !L2 || L1.v !== L2.v || sameU(A.a, B.a) || eq(L1.p, neg(L2.p)) || !stp) return null;
        var sw = ast.k === 'add' && toNum(L1.p) < toNum(L2.p) ? { k: 'add', a: B, b: A } : ast; // [EN] suma: większy kąt pierwszy, bez kąta ujemnego
        var prod = stp(sw), ctx = { dec: hasDecimal(ast) }, flips = 0;
        if (!prod) return null;
        var even = function (n) { // [EN] sin(−u) = −sin u, cos(−u) = cos u (różnica z mniejszym kątem na początku)
            if (!n || typeof n !== 'object') return n;
            var La = n.k === 'fn' && n.a.k !== 'neg' && linArg(n.a);
            if (n.k === 'fn' && (n.a.k === 'neg' || La && La.p.n < 0n)) { if (n.f === 'sin') flips++; return fnN(n.f, n.a.k === 'neg' ? n.a.a : tidyN({ k: 'neg', a: n.a })); }
            var o = Object.assign({}, n); if (n.a) o.a = even(n.a); if (n.b) o.b = even(n.b); return o;
        };
        var prod0 = prod;
        prod = even(prod);
        if (flips % 2) prod = prod.k === 'neg' ? prod.a : { k: 'neg', a: prod };
        var minus = ast.k === 'sub', what = (minus ? 'różnicę ' : 'sumę ') + (f === 'sin' ? 'sinusów' : 'cosinusów');
        var half = function (op) { // [EN] (α − (x + 1))/2: drugi kąt z sumą w nawiasie
            var bb = op === 'sub' && (sw.b.a.k === 'add' || sw.b.a.k === 'sub') ? Object.assign({}, sw.b.a, { paren: true }) : sw.b.a;
            return { k: 'div', a: { k: op, a: sw.a.a, b: bb, paren: true }, b: numN(R(2n)) };
        };
        var f1 = f === 'sin' ? (minus ? 'cos' : 'sin') : (minus ? 'sin' : 'cos'), f2 = f === 'sin' ? (minus ? 'sin' : 'cos') : (minus ? 'sin' : 'cos');
        var raw = /** @type {MNode} */ (mulN(mulN(numN(R(2n)), fnN(f1, half('add'))), fnN(f2, half('sub'))));
        if (f === 'cos' && minus) raw = { k: 'neg', a: raw };
        var head = { akcja: 'zadanie', label: 'Wyrażenie', math: show(ast, ctx) }, res = show(prod, ctx), all = [ast, raw, prod];
        var m1 = [head,
            { akcja: 'tożsamość', label: 'Zamieniam ' + what + ' na iloczyn', math: '⟦' + show(ast, ctx) + '⟧ = ' + show(raw, ctx), formula: { id: 'suma-na-iloczyn' } },
            { akcja: 'tożsamość', label: 'Liczę połowy kątów', math: show(raw, ctx) + ' = ' + show(prod0, ctx), formula: { id: 'wyrazy-podobne' } }];
        if (prod0 !== prod && show(prod0, ctx) !== res) { all.push(prod0); m1.push({ akcja: 'tożsamość', label: 'Pozbywam się minusa w kącie', math: show(prod0, ctx) + ' = ' + res, formula: { id: 'parzystosc-funkcji' } }); }
        m1.push({ akcja: 'wynik', label: 'Wynik', math: res });
        var methods = [{ label: 'Suma na iloczyn', steps: m1 }];
        // [EN] drugi sposób: kąt potrojony (sin 3u = 3 sin u − 4 sin³ u, cos 3u = 4 cos³ u − 3 cos u); dla 2× wychodzi inna postać niż iloczyn
        var only = function (u) { return collect(termsOf(u)).length === 1; }, big = null;
        if (only(A.a) && only(B.a)) big = eq(L1.p, mul(R(3n), L2.p)) ? 'a' : eq(L2.p, mul(R(3n), L1.p)) ? 'b' : null;
        if (big) {
            var small = big === 'a' ? B : A, u = small.a, sB = big === 'b' && minus ? -1 : 1, sS = big === 'a' && minus ? -1 : 1;
            var X = fnN(f, u), Y = fnN(f === 'sin' ? 'cos' : 'sin', u), X3 = { k: 'pow', a: X, b: numN(R(3n)) };
            var t1 = f === 'sin' ? R(3n) : R(-3n), t3 = f === 'sin' ? R(-4n) : R(4n);
            var T3 = f === 'sin' ? polyN([{ c: t1, n: X }, { c: t3, n: X3 }]) : polyN([{ c: t3, n: X3 }, { c: t1, n: X }]);
            var exp = Object.assign({}, ast); exp[big] = Object.assign({}, T3, { paren: big === 'b' });
            var c1 = add(sB > 0 ? t1 : neg(t1), sS > 0 ? ONE : R(-1n)), c3 = sB > 0 ? t3 : neg(t3);
            if (isZero(c1)) return done('Upraszczanie', res, null, m1);
            var P = polyN([{ c: c1, n: X }, { c: c3, n: X3 }]), mm = div(c3, c1);
            var inner = mm.n < 0n ? { k: 'sub', a: numN(ONE), b: coefN(neg(mm), { k: 'pow', a: X, b: numN(R(2n)) }), paren: true } : null;
            if (inner && (eq(mm, R(-2n)) || eq(mm, R(-1n)))) {
                var gX = coefN(c1, X), fac = mulN(gX, inner), Tt = show(T3, ctx);
                var m2 = [head,
                    { akcja: 'tożsamość', label: 'Rozpisuję ' + (f === 'sin' ? 'sinus' : 'cosinus') + ' potrojonego kąta', math: show(ast, ctx) + ' = ' + show(exp, ctx).replace(Tt, '⟦' + Tt + '⟧'), formula: { id: 'kat-potrojony' } },
                    { akcja: 'tożsamość', label: 'Redukuję wyrazy podobne', math: show(exp, ctx) + ' = ' + show(P, ctx), formula: { id: 'wyrazy-podobne' } },
                    { akcja: 'tożsamość', label: 'Wyłączam ' + show(gX, ctx) + ' przed nawias', math: show(P, ctx) + ' = ' + show(fac, ctx), formula: { id: 'wylaczanie-przed-nawias' } }];
                all.push(exp, P, fac);
                if (eq(mm, R(-2n))) { // [EN] 1 − 2sin²u = cos 2u; 1 − 2cos²u = −cos 2u
                    m2.push({ akcja: 'tożsamość', label: 'Zwijam cosinus podwojonego kąta', math: show(fac, ctx).replace(show(inner, ctx), '⟦' + show(inner, ctx) + '⟧') + ' = ' + res, formula: { id: 'cos-podwojony' } });
                } else { // [EN] 1 − sin²u = cos²u, potem 2 sin u cos u = sin 2u
                    var sq2 = coefN(c1, mulN(X, { k: 'pow', a: Y, b: numN(R(2n)) }));
                    m2.push({ akcja: 'tożsamość', label: 'Zamieniam nawias jedynką trygonometryczną', math: show(fac, ctx).replace(show(inner, ctx), '⟦' + show(inner, ctx) + '⟧') + ' = ' + show(sq2, ctx), formula: { id: 'jedynka-trygonometryczna' } });
                    m2.push({ akcja: 'tożsamość', label: 'Zwijam sinus podwojonego kąta', math: show(sq2, ctx) + ' = ' + res, formula: { id: 'sin-podwojony' } });
                    all.push(sq2);
                }
                m2.push({ akcja: 'wynik', label: 'Wynik', math: res });
                methods.push({ label: 'Kąt potrojony', steps: m2 });
            }
        }
        var vv = firstVar(ast); // [EN] bezpiecznik: każdy zapis w krokach ma tę samą wartość
        [0.37, 1.13, 2.41, -0.71].forEach(function (x) {
            var env = {}; env[vv] = x;
            var a1 = evalNum(ast, env);
            all.forEach(function (n) { if (!(Math.abs(a1 - evalNum(n, env)) < 1e-9 * (1 + Math.abs(a1)))) throw new NotSupported(); });
        });
        var out = done('Upraszczanie', res, null, m1);
        methods.forEach(function (mt) { mt.steps[mt.steps.length - 1].final = true; });
        if (methods.length > 1) out.explain.methods = methods;
        return out;
    }

    // ── Tożsamości trygonometryczne (etap B): jedynka, 1 − cos² = sin², tg·cos = sin, sin/cos = tg, sin 2x/cos x ──
    function trigOf(n, f) { return !!n && n.k === 'fn' && n.f === f && hasVars(n.a); }
    function sq(n, f) { return !!n && n.k === 'pow' && n.b.k === 'num' && eq(n.b.v, R(2n)) && trigOf(n.a, f); }
    function fnN(f, u) { return { k: 'fn', f: f, a: u }; }
    function sqN(f, u) { return { k: 'pow', a: fnN(f, u), b: { k: 'num', v: R(2n) } }; }
    function sameU(a, b) { return show(a, {}) === show(b, {}); }
    function trigSimplify(ast) {
        var nonzero = function (c) { steps.push({ akcja: 'zastrzegam', label: 'Zastrzegam dziedzinę', math: show(c, ctx) + ' ≠ 0' }); }; // [EN] przez tę funkcję za chwilę skracam
        var ctx = { dec: hasDecimal(ast) }, steps = [{ akcja: 'zadanie', label: 'Wyrażenie', math: show(ast, ctx) }], cur = ast, out = null;
        var parts = signedParts(ast, 1, []), i, j;
        // [EN] arcsin u + arccos u = π/2, arctg u + arcctg u = π/2 — pary z rejestru (pair), oba z tym samym znakiem
        for (i = 0; i < parts.length && !out; i++) for (j = 0; j < parts.length && !out; j++) {
            var P1 = parts[i].n, P2 = parts[j].n, F1 = P1.k === 'fn' && FNS.byId[P1.f];
            if (i === j || parts[i].s !== parts[j].s || !F1 || !F1.pair || P2.k !== 'fn' || !F1.pair[P2.f] || !sameU(P1.a, P2.a)) continue;
            var lo = Math.min(i, j), others = parts.filter(function (_, k) { return k !== i && k !== j; });
            var grpA = { n: { k: 'add', a: parts[lo].n, b: parts[i + j - lo].n, paren: others.length > 0 && parts[i].s < 0 }, s: parts[i].s }, cst = { n: parseTokens(tokenize(F1.pair[P2.f], { calculus: true })), s: parts[i].s };
            var resA = others.slice(0, lo).concat([cst], others.slice(lo)), u0 = plain(P1.a, ctx);
            out = sumNode(resA);
            var gIn = show(Object.assign({}, grpA.n, { paren: false }), ctx); // [EN] znacznik wzoru w środku nawiasu: 3 − (⟦…⟧)
            steps.push({ akcja: 'tożsamość', label: 'Stosuję sumę ' + FNS.show(P1.f) + ' i ' + FNS.show(P2.f), math: show(sumNode(others.slice(0, lo).concat([grpA], others.slice(lo))), ctx).replace(show(grpA.n, ctx), grpA.n.paren ? '(⟦' + gIn + '⟧)' : '⟦' + gIn + '⟧') + ' = ' + show(out, ctx) + (F1.dom === 'unit' ? '\ndla −1 ≤ ' + u0 + ' ≤ 1' : ''), formula: { id: 'suma-arcusow' } });
        }
        // [EN] sin²u + cos²u = 1 (oba z tym samym znakiem)
        for (i = 0; i < parts.length && !out; i++) for (j = 0; j < parts.length && !out; j++) {
            if (i === j || parts[i].s !== parts[j].s || !sq(parts[i].n, 'sin') || !sq(parts[j].n, 'cos') || !sameU(parts[i].n.a.a, parts[j].n.a.a)) continue;
            var a = Math.min(i, j), rest = parts.filter(function (_, k) { return k !== i && k !== j; });
            var pair = { n: { k: 'add', a: parts[i].n, b: parts[j].n, paren: rest.length > 0 }, s: parts[i].s }, one = { n: { k: 'num', v: ONE }, s: parts[i].s };
            var mid = rest.slice(0, a).concat([pair], rest.slice(a)), res = rest.slice(0, a).concat([one], rest.slice(a));
            out = sumNode(res);
            var nums = res.filter(function (q) { return !hasVars(q.n); }), tail = '';
            if (nums.length > 1) { // [EN] 1 + 3 = 4: liczby od razu razem
                var c = nums.reduce(function (acc, q) { return add(acc, q.s > 0 ? evalExact(q.n, {}) : neg(evalExact(q.n, {}))); }, ZERO), vs2 = res.filter(function (q) { return hasVars(q.n); });
                out = sumNode(isZero(c) ? vs2 : vs2.concat([{ n: { k: 'num', v: c.n < 0n ? neg(c) : c }, s: c.n < 0n ? -1 : 1 }]));
                tail = ' = ' + show(out, ctx);
            }
            steps.push({ akcja: 'tożsamość', label: 'Stosuję jedynkę trygonometryczną', math: show(sumNode(mid), ctx).replace(show(pair.n, ctx), '⟦' + show(pair.n, ctx) + '⟧') + ' = ' + show(sumNode(res), ctx) + tail, formula: { id: 'jedynka-trygonometryczna' } });
        }
        // [EN] 1 − cos²u = sin²u, 1 − sin²u = cos²u
        for (i = 0; i < parts.length && !out; i++) for (j = 0; j < parts.length && !out; j++) {
            var pi = parts[i], pj = parts[j];
            if (pi.s < 0 || pj.s > 0 || !(pi.n.k === 'num' && eq(pi.n.v, ONE)) || !(sq(pj.n, 'sin') || sq(pj.n, 'cos'))) continue;
            var other = pj.n.a.f === 'sin' ? 'cos' : 'sin', b = Math.min(i, j), rest2 = parts.filter(function (_, k) { return k !== i && k !== j; });
            var grp = { k: 'sub', a: pi.n, b: pj.n, paren: rest2.length > 0 };
            out = sumNode(rest2.slice(0, b).concat([{ n: sqN(other, pj.n.a.a), s: 1 }], rest2.slice(b)));
            steps.push({ akcja: 'jedynka-reszta', label: 'Stosuję jedynkę trygonometryczną', math: show(sumNode(rest2.slice(0, b).concat([{ n: grp, s: 1 }], rest2.slice(b))), ctx).replace(show(grp, ctx), '⟦' + show(grp, ctx) + '⟧') + ' = ' + show(out, ctx), formula: { id: 'jedynka-trygonometryczna' } });
        }
        // [EN] tg u · cos u = sin u, ctg u · sin u = cos u
        if (!out && cur.k === 'mul') {
            [[cur.a, cur.b], [cur.b, cur.a]].forEach(function (ab) {
                if (out) return;
                var t = ab[0], c = ab[1], f = trigOf(t, 'tan') && trigOf(c, 'cos') ? ['sin', 'cos'] : trigOf(t, 'cot') && trigOf(c, 'sin') ? ['cos', 'sin'] : null;
                if (!f || !sameU(t.a, c.a)) return;
                var u = t.a, q = { k: 'div', a: fnN(f[0], u), b: fnN(f[1], u) };
                out = fnN(f[0], u);
                nonzero(c);
                steps.push({ akcja: 'tożsamość', label: 'Zamieniam ' + (t.f === 'tan' ? 'tangens' : 'cotangens') + ' na iloraz', math: show(cur, ctx) + ' = ⟦' + show(q, ctx) + '⟧ · ' + show(c, ctx), formula: { id: 'tg-iloraz' } });
                steps.push({ akcja: 'skracam-funkcję', label: 'Skracam przez ' + show(c, ctx), math: show(q, ctx) + ' · ' + show(c, ctx) + ' = ' + show(out, ctx) });
            });
        }
        if (!out && cur.k === 'div') {
            var A = cur.a, B = cur.b;
            if ((trigOf(A, 'sin') && trigOf(B, 'cos') || trigOf(A, 'cos') && trigOf(B, 'sin')) && sameU(A.a, B.a)) { // [EN] sin/cos = tg
                out = fnN(A.f === 'sin' ? 'tan' : 'cot', A.a);
                steps.push({ akcja: 'tożsamość', label: 'Zapisuję iloraz jako ' + (A.f === 'sin' ? 'tangens' : 'cotangens'), math: '⟦' + show(cur, ctx) + '⟧ = ' + show(out, ctx), formula: { id: 'tg-iloraz' } });
            } else if (A.k === 'sub' && A.a.k === 'num' && eq(A.a.v, ONE) && (sq(A.b, 'cos') && trigOf(B, 'sin') || sq(A.b, 'sin') && trigOf(B, 'cos')) && sameU(A.b.a.a, B.a)) { // [EN] (1 − cos²u)/sin u = sin²u/sin u = sin u
                var top = { k: 'div', a: sqN(B.f, B.a), b: B };
                out = B;
                nonzero(B);
                steps.push({ akcja: 'jedynka', label: 'Stosuję jedynkę trygonometryczną', math: show(cur, ctx).replace(plain(A, ctx), '⟦' + plain(A, ctx) + '⟧') + ' = ' + show(top, ctx), formula: { id: 'jedynka-trygonometryczna' } });
                steps.push({ akcja: 'skracam-funkcję', label: 'Skracam przez ' + show(B, ctx), math: show(top, ctx) + ' = ' + show(out, ctx) });
            } else if (trigOf(A, 'sin') && (trigOf(B, 'cos') || trigOf(B, 'sin'))) { // [EN] sin 2u / cos u = 2 sin u
                var L1 = linArg(A.a), L2 = linArg(B.a);
                var only = function (u) { var t = collect(termsOf(u)); return t.length === 1; }; // [EN] bez stałej: sin 2x i cos x, nie sin(2x + 1)
                if (L1 && L2 && L1.v === L2.v && eq(L1.p, mul(R(2n), L2.p)) && only(A.a) && only(B.a)) {
                    var u2 = B.a, dbl = { k: 'mul', a: { k: 'mul', a: { k: 'num', v: R(2n) }, b: fnN('sin', u2), implicit: true }, b: fnN('cos', u2), implicit: true };
                    var keep = B.f === 'cos' ? 'sin' : 'cos';
                    out = { k: 'mul', a: { k: 'num', v: R(2n) }, b: fnN(keep, u2), implicit: true };
                    nonzero(B);
                    steps.push({ akcja: 'sinus-podwojony', label: 'Rozpisuję sinus podwojonego kąta', math: show(cur, ctx) + ' = ⟦' + show(dbl, ctx) + '⟧/' + show(B, ctx), formula: { id: 'sin-podwojony' } });
                    steps.push({ akcja: 'skracam-funkcję', label: 'Skracam przez ' + show(B, ctx), math: show(dbl, ctx) + '/' + show(B, ctx) + ' = ' + show(out, ctx) });
                }
            }
        }
        if (!out) return null;
        var vs = [firstVar(ast)]; // [EN] bezpiecznik: ta sama wartość w kilku punktach dziedziny
        [0.37, 1.13, 2.41, -0.71].forEach(function (x) {
            var env = {}; vs.forEach(function (w) { env[w] = x; });
            var a1 = evalNum(ast, env), b1 = evalNum(out, env);
            if (isFinite(a1) && !(Math.abs(a1 - b1) < 1e-9 * (1 + Math.abs(a1)))) throw new NotSupported();
        });
        steps.push({ akcja: 'wynik', label: 'Wynik', math: show(out, ctx) });
        return done('Upraszczanie', show(out, ctx), null, steps);
    }

    // ── Wartość bezwzględna i równania z pierwiastkiem (plan „jak Photomath”, pkt 5) ──
    function hasKind(n, k) { return !!n && (n.k === k || hasKind(n.a, k) || hasKind(n.b, k)); }
    function hasVarSqrt(n) { return !!n && ((n.k === 'sqrt' && hasVars(n.a)) || hasVarSqrt(n.a) || hasVarSqrt(n.b)); }
    function plain(n, ctx) { return show(Object.assign({}, n, { paren: false }), ctx); }
    function innerSolve(src) { // [EN] kroki równania z jedną niewiadomą, bez nagłówka, sprawdzenia i odpowiedzi + rozwiązania
        var pr = parseEquationParts(src.replace(/−/g, '-'), {}), r = solveEquation(pr.lhs, pr.rhs);
        if (!r.explain) throw new NotSupported();
        var all = r.explain.steps, last = all[all.length - 1], found = [];
        if (last.label === 'Odpowiedź') last.math.split('\n').forEach(function (l) {
            var t = l.replace(/^[a-z][₀-₉]*\s*=\s*/, '');
            found.push({ text: t, value: evalNum(parseTokens(tokenize(t.replace(/−/g, '-'), {})), {}) });
        });
        else if (!/Brak rozwiązań/.test(r.text)) throw new NotSupported();
        return { steps: all.filter(function (st, i) { return i && st.label !== 'Sprawdzenie' && st.label !== 'Odpowiedź'; }), sols: found };
    }
    function listAnswer(v, sols, steps, lhs, rhs) {
        sols = sols.slice().sort(function (a, b) { return a.value - b.value; })
            .filter(function (s, i, all) { return !i || Math.abs(s.value - all[i - 1].value) > 1e-12; });
        sols.forEach(function (s) { // [EN] bezpiecznik: oryginał spełniony
            var env = {}; env[v] = s.value;
            var l = evalNum(lhs, env), r = evalNum(rhs, env);
            if (!isFinite(l) || !isFinite(r) || Math.abs(l - r) > 1e-9 * (1 + Math.abs(l) + Math.abs(r))) throw new NotSupported();
        });
        var text = !sols.length ? 'Brak rozwiązań' : sols.length === 1 ? v + ' = ' + sols[0].text
            : sols.map(function (s, i) { return v + sub_(i + 1) + ' = ' + s.text; }).join(', ');
        steps.push({ akcja: 'odpowiedź', label: 'Odpowiedź', math: text.split(', ').join('\n') });
        return done('Równanie', text, sols.length === 1 ? sols[0].value : null, steps);
    }
    function absFormula(A, c, ctx) { // [EN] |x − a| = r: liczby z zadania tylko dla samego x ± liczba (litery jak we wzorze hasła)
        var m = /^[a-z](?: ([−+]) (\d+(?:,\d+)?))?$/.exec(A), f = { id: 'wartosc-bezwzgledna' }, a = A[0] === 'a' ? 'c' : 'a', r = A[0] === 'r' ? 's' : 'r'; // [EN] |a − 2| = 3: litera a jest już niewiadomą
        if (m) f.litery = { x: A[0], a: a, r: r };
        if (m) f.here = a + ' = ' + (!m[1] ? '0' : m[1] === '−' ? m[2] : '−' + m[2]) + ', ' + r + ' = ' + fmt(c, ctx);
        return f;
    }
    function firstVar(n) { if (!n) return null; if (n.k === 'var') return n.v; return firstVar(n.a) || firstVar(n.b); }
    function solveAbs(lhs, rhs, ctx) {
        var absSide = lhs.k === 'abs' ? lhs : rhs.k === 'abs' ? rhs : null, other = absSide === lhs ? rhs : lhs;
        if (!absSide || hasVars(other) || hasKind(absSide.a, 'abs')) throw new NotSupported(); // shortcut: tylko |A| = liczba, rozszerzyć o |A| = |B| i |A| = B, gdy będzie potrzeba
        var v = firstVar(absSide.a), c = evalExact(other, {}), A = plain(absSide.a, ctx);
        var steps = [{ akcja: 'zadanie', label: 'Równanie', math: show(lhs, ctx) + ' = ' + show(rhs, ctx) }];
        if (c.n < 0n) {
            steps.push({ akcja: 'moduł-nieujemny', label: 'Wartość bezwzględna nie jest ujemna', math: '|' + A + '| ≥ 0,  ' + fmt(c, ctx) + ' < 0' });
            return listAnswer(v, [], steps, lhs, rhs);
        }
        if (isZero(c)) {
            steps.push({ akcja: 'moduł-zero', label: 'Wartość bezwzględna jest zerem tylko dla zera', math: A + ' = 0' });
            var z = innerSolve(A + ' = 0');
            return listAnswer(v, z.sols, steps.concat(z.steps), lhs, rhs);
        }
        steps.push({ akcja: 'dwa-przypadki', label: 'Rozbijam na dwa przypadki', math: A + ' = ⟦' + fmt(c, ctx) + '⟧ lub ' + A + ' = ⟦' + fmt(neg(c), ctx) + '⟧', formula: absFormula(A, c, ctx) });
        var p1 = innerSolve(A + ' = ' + fmt(c, ctx)), p2 = innerSolve(A + ' = ' + fmt(neg(c), ctx));
        if (p1.sols.length !== 1 || p2.sols.length !== 1) throw new NotSupported();
        var path = function (head, pr) { // [EN] x − 2 = 3 → x = 3 + 2 = 5: każdy przypadek z rachunkiem (S151)
            var out = [head];
            pr.steps.forEach(function (st) { var m = st.math.replace(/[⟦⟧⦃⦄⦅⦆]/g, ''); if (m.indexOf('\n') < 0 && out.indexOf(m) < 0) out.push(m); });
            var last = v + ' = ' + pr.sols[0].text, end = out[out.length - 1];
            if (end !== last && !(end.indexOf(v + ' = ') === 0 && end.slice(-(pr.sols[0].text.length + 3)) === ' = ' + pr.sols[0].text)) out.push(last);
            // [EN] x = 3 + 2, x = 5 → x = 3 + 2 = 5 (tylko gdy po lewej samo x)
            return out.join('  →  ').replace(new RegExp('((?:^|  →  )' + v + ' = [^→]+?)  →  ' + v + ' = ', 'g'), '$1 = ');
        };
        steps.push({ akcja: 'oba-przypadki', label: 'Rozwiązuję oba przypadki', math: path(A + ' = ' + fmt(c, ctx), p1) + '\n' + path(A + ' = ' + fmt(neg(c), ctx), p2) });
        return listAnswer(v, p1.sols.concat(p2.sols), steps, lhs, rhs);
    }
    function solveRadical(lhs, rhs, ctx) {
        var root = lhs.k === 'sqrt' ? lhs : rhs.k === 'sqrt' ? rhs : null, other = root === lhs ? rhs : lhs;
        if (!root || hasVarSqrt(other) || hasKind(other, 'abs')) throw new NotSupported(); // shortcut: tylko √A = B, rozszerzyć o √A + √B = c, gdy będzie potrzeba
        var v = firstVar(root.a), A = plain(root.a, ctx), B = plain(other, ctx);
        var steps = [{ akcja: 'zadanie', label: 'Równanie', math: show(lhs, ctx) + ' = ' + show(rhs, ctx) }];
        if (!hasVars(other) && evalExact(other, {}).n < 0n) {
            steps.push({ akcja: 'pierwiastek-nieujemny', label: 'Pierwiastek nie jest ujemny', math: '√(' + A + ') ≥ 0,  ' + B + ' < 0' });
            return listAnswer(v, [], steps, lhs, rhs);
        }
        // [EN] dziedzina rozwiązana do końca (S33): x + 3 ≥ 0 → x ≥ −3, x − 3 ≥ 0 → x ≥ 3, część wspólna D = ⟨3, +∞)
        var domRows = [], lo = null, hi = null, domText = null;
        try {
            [root.a].concat(hasVars(other) ? [other] : []).forEach(function (n) {
                var t = linearIn(n, v), pc = ZERO, qc = ZERO;
                t.forEach(function (x) { if (Object.keys(x.e).length) pc = x.c; else qc = x.c; });
                if (isZero(pc)) throw new NotSupported();
                var edge = neg(div(qc, pc));
                domRows.push(plain(n, ctx) + ' ≥ 0', v + (pc.n > 0n ? ' ≥ ' : ' ≤ ') + fmt(edge, ctx));
                if (pc.n > 0n) { if (lo === null || toNum(edge) > toNum(lo)) lo = edge; } else if (hi === null || toNum(edge) < toNum(hi)) hi = edge;
            });
            domText = lo !== null && hi !== null && toNum(lo) > toNum(hi) ? '∅'
                : (lo === null ? '(−∞' : '⟨' + fmt(lo, ctx)) + ', ' + (hi === null ? '+∞)' : fmt(hi, ctx) + '⟩');
        } catch (e) { if (!(e instanceof NotSupported)) throw e; domText = null; }
        steps.push({ akcja: 'dziedzina', label: 'Wyznaczam dziedzinę', math: domText ? domRows.join('\n') + '\nD = ' + domText : A + ' ≥ 0' + (hasVars(other) ? '\n' + B + ' ≥ 0' : '') });
        var sq = A + ' = ' + (hasVars(other) || evalExact(other, {}).n < 0n || !isInt(evalExact(other, {})) ? '(' + B + ')²' : B + '²');
        steps.push({ akcja: 'do-kwadratu', label: 'Podnoszę obie strony do kwadratu', math: sq.replace(/ = (.*)$/, ' = ⟦$1⟧'), formula: { id: 'rownanie-z-pierwiastkiem' } });
        var inn = innerSolve(sq.replace(/²/g, '^2'));
        steps = steps.concat(inn.steps);
        var good = [], bad = [];
        inn.sols.forEach(function (s) {
            var env = {}; env[v] = s.value;
            var l = evalNum(lhs, env), r = evalNum(rhs, env);
            (isFinite(l) && isFinite(r) && Math.abs(l - r) <= 1e-9 * (1 + Math.abs(l) + Math.abs(r)) ? good : bad).push(s);
        });
        // [EN] po podniesieniu do kwadratu mogą dojść fałszywe rozwiązania — każde wstawiam do oryginału
        var lines = inn.sols.map(function (s) { // [EN] widać wstawienie: √(6 + 3) = 3,  6 − 3 = 3 ✓
            var env = {}; env[v] = s.value;
            var isGood = good.indexOf(s) >= 0, rv = evalNum(other, env), lv = evalNum(root, env), q = null;
            try { q = evalExact(parseTokens(tokenize(s.text.replace(/−/g, '-'), {})), {}); } catch (e) { if (!(e instanceof NotSupported)) throw e; }
            var put = function (n, val) { return q ? show(plugIn(n, v, q), ctx) + ' = ' + fmtApprox(val) : fmtApprox(val); };
            return v + ' = ' + s.text + ':  ' + (isGood ? put(root, lv) + (hasVars(other) ? ',  ' + put(other, rv) : '') + ' ✓' : put(other, rv) + ' < 0' + (domText && domText !== '∅' ? ',  ' + v + ' = ' + s.text + ' ∉ D' : ''));
        });
        if (inn.sols.length) steps.push({ akcja: bad.length ? 'odrzucam-fałszywe' : 'sprawdzam-rozwiązania', label: bad.length ? 'Odrzucam fałszywe rozwiązanie' : 'Sprawdzam rozwiązania', math: lines.join('\n') });
        return listAnswer(v, good, steps, lhs, rhs);
    }

    // ── Równania wykładnicze i logarytmiczne (plan „jak Photomath”, pkt 4) ──
    function hasExpLog(n) {
        if (!n) return false;
        if (n.k === 'pow' && hasVars(n.b)) return true;
        if (n.k === 'fn' && (n.f === 'log' || n.f === 'logb' || n.f === 'ln') && hasVars(n.a)) return true;
        return hasExpLog(n.a) || hasExpLog(n.b);
    }
    function linearIn(n, v) { // [EN] wykładnik / argument: a·x + b, inaczej NotSupported
        var t = collect(termsOf(n));
        t.forEach(function (q) { var ks = Object.keys(q.e); if (ks.length > 1 || (ks.length && (ks[0] !== v || q.e[v] !== 1))) throw new NotSupported(); });
        return t;
    }
    /** @param {Rat} q @param {bigint} g @returns {number|null} */
    function powerOf(q, g) { // [EN] q = g^k (k całkowite) → k, inaczej null; 1/8 = 2^(−3)
        if (q.n <= 0n) return null;
        var top = q.n, bot = q.d, k = 0;
        if (top === 1n && bot === 1n) return 0;
        var up = bot === 1n, n = up ? top : bot;
        if (!up && top !== 1n) return null;
        while (n % g === 0n) { n /= g; k++; }
        return n === 1n ? (up ? k : -k) : null;
    }
    function smallestBase(q) { // [EN] 8 → 2, 9 → 3, 1/8 → 2, 5 → 5
        var n = q.d === 1n ? q.n : q.n === 1n ? q.d : null;
        if (!n || n < 2n) return null;
        for (var g = 2n; g * g <= n; g++) if (powerOf(R(n), g) !== null) return g;
        return n;
    }
    function solveExpLog(lhs, rhs, ctx) {
        var v;
        var findVar = function (n) { if (!n) return null; if (n.k === 'var') return n.v; return findVar(n.a) || findVar(n.b); };
        v = findVar(lhs) || findVar(rhs);
        var steps = [{ akcja: 'zadanie', label: 'Równanie', math: show(lhs, ctx) + ' = ' + show(rhs, ctx) }];
        var bare = function (n) { return show(Object.assign({}, n, { paren: false }), ctx); };
        var inner = function (src) {
            var pr = parseEquationParts(src.replace(/−/g, '-').replace(/·/g, '*'), {}), r = solveEquation(pr.lhs, pr.rhs);
            if (!r.explain) throw new NotSupported();
            var all = r.explain.steps, last = all[all.length - 1];
            return { steps: all.filter(function (st, i) { return i && st.label !== 'Sprawdzenie' && st.label !== 'Odpowiedź'; }), r: r, last: last };
        };
        var pushCheck = function (val, text, sides) { steps.push({ akcja: 'sprawdzenie', label: 'Sprawdzenie', math: (val ? v + ' = ' + fmt(val, ctx) : text) + ':  L = ' + sides[0] + ',  P = ' + sides[1] + ' ✓' }); };
        var logValue = function (q, b) { // [EN] log_b(q), gdy to liczba całkowita; inaczej null
            if (eq(q, ONE)) return ZERO;
            if (b !== 'e') for (var k = 1; k <= 40; k++) { var pk = powR(b, k); if (eq(pk, q)) return R(k); if (eq(div(ONE, pk), q)) return R(-k); }
            return null;
        };
        // [EN] strona równania logarytmicznego w sprawdzeniu: log₂(2) + log₂(2 + 2) = log₂(2) + log₂(4) = 1 + 2 = 3
        var logSide = function (n, q) {
            var env = {}; env[v] = q;
            var both = n.k === 'add' && isLog(n.a) && isLog(n.b), logs = both ? [n.a, n.b] : isLog(n) ? [n] : null;
            if (!logs) return levelSide(plugIn(n, v, q), fmt(evalExact(n, env), ctx), !isInt(q), ctx);
            var args = logs.map(function (l) { return evalExact(l.a, env); }), vals = logs.map(function (l, i) { return logValue(args[i], baseOf(l)); });
            var name = function (l, t) { return (l.f === 'ln' ? 'ln' : l.f === 'log' ? 'log' : 'log' + logBaseText(l.base)) + '(' + t + ')'; };
            var rows = [show(plugIn(n, v, q), ctx), logs.map(function (l, i) { return name(l, fmt(args[i], ctx)); }).join(' + ')];
            if (!both) rows.push(vals[0] ? fmt(vals[0], ctx) : rows[1]);
            else if (vals[0] && vals[1]) rows.push(fmt(vals[0], ctx) + ' + ' + fmtParen(vals[1], ctx), fmt(add(vals[0], vals[1]), ctx));
            else {
                var prod = mul(args[0], args[1]), pv = logValue(prod, baseOf(logs[0]));
                if (!pv) throw new NotSupported();
                rows.push(name(logs[0], args.map(function (a) { return isInt(a) ? fmt(a, ctx) : '(' + fmt(a, ctx) + ')'; }).join(' · ')), name(logs[0], fmt(prod, ctx)), fmt(pv, ctx));
            }
            return rows.filter(function (r, i) { return !i || r !== rows[i - 1]; }).join(' = ');
        };
        // [EN] duża potęga w sprawdzeniu zostaje potęgą wspólnej podstawy: 27^(5 − 2) = 27³ = (3³)³ = 3⁹, nie samo 19683
        var powerSide = function (n, q, g) {
            var env = {}; env[v] = q;
            var val = evalExact(n, env), total = isInt(val) && val.n >= 1000n ? powerOf(val, g) : null;
            if (total === null) return null;
            var rows = [show(plugIn(n, v, q), ctx)], end = g + sup(String(total));
            if (n.k === 'pow') {
                var k = powerOf(evalExact(n.a, env), g), e = sup(fmt(evalExact(n.b, env), ctx));
                if (k !== null && k > 1) rows.push(fmt(evalExact(n.a, env), ctx) + e, '(' + g + sup(String(k)) + ')' + e);
            }
            return rows.concat(end).filter(function (r, i, all) { return !i || r !== all[i - 1]; }).join(' = ');
        };
        var finish = function (val, text, value, g) { // [EN] sprawdzenie liczbowe na oryginale, potem odpowiedź; g = wspólna podstawa potęg
            var env = {}; env[v] = value;
            var l = evalNum(lhs, env), r = evalNum(rhs, env);
            if (!isFinite(l) || !isFinite(r) || Math.abs(l - r) > 1e-9 * (1 + Math.abs(l) + Math.abs(r))) throw new NotSupported();
            if (val) {
                var side = function (n) { return g && powerSide(n, val, g) || logSide(n, val); };
                try { pushCheck(val, '', [side(lhs), side(rhs)]); }
                catch (e) { if (!(e instanceof NotSupported)) throw e; } // [EN] np. (1/2)^(3/2): zostaje samo sprawdzenie liczbowe
            }
            steps.push({ akcja: 'odpowiedź', label: 'Odpowiedź', math: v + ' = ' + text });
            return done('Równanie', v + ' = ' + text, value, steps);
        };
        var answerOf = function (res) { // [EN] jedno rozwiązanie z równania liniowego
            if (!res.last || res.last.label !== 'Odpowiedź' || /\n/.test(res.last.math)) throw new NotSupported();
            var t = res.last.math.replace(/^[a-z]\s*=\s*/, ''), q = evalExact(parseTokens(tokenize(t.replace(/−/g, '-'), {})), {});
            return q;
        };
        // ── logarytmy: log_b(A) = c albo log_b(A) = log_b(B) ──
        var isLog = function (n) { return n.k === 'fn' && (n.f === 'log' || n.f === 'logb' || n.f === 'ln'); };
        var baseOf = function (n) { return n.f === 'log' ? R(10) : n.f === 'ln' ? 'e' : (typeof n.base === 'object' ? n.base : R(BigInt(n.base))); }; // [EN] ln = log o podstawie e
        var sameBase = function (a, b) { return a === 'e' || b === 'e' ? a === b : eq(a, b); };
        var powBase = function (b, c) {
            var bs = isInt(b) ? fmt(b, ctx) : '(' + fmt(b, ctx) + ')';
            return c.n < 0n ? bs + '^(' + fmt(c, ctx) + ')' : bs + sup(c.n.toString());
        };
        var domainOf = function (args) { // [EN] dziedzina: każdy argument > 0 (liniowy)
            var lo = null, hi = null, dom = [];
            args.forEach(function (a) {
                var t = linearIn(a, v), p = ZERO, q = ZERO;
                t.forEach(function (x) { if (Object.keys(x.e).length) p = x.c; else q = x.c; });
                if (isZero(p)) throw new NotSupported();
                var edge = neg(div(q, p));
                var cond = bare(a) + ' > 0', sol = v + (p.n > 0n ? ' > ' : ' < ') + fmt(edge, ctx);
                [cond, sol].forEach(function (l) { if (dom.indexOf(l) < 0) dom.push(l); });
                if (p.n > 0n) { if (lo === null || toNum(edge) > toNum(lo)) lo = edge; } else { if (hi === null || toNum(edge) < toNum(hi)) hi = edge; }
            });
            var empty = lo !== null && hi !== null && toNum(lo) >= toNum(hi);
            var dText = empty ? '∅' : (lo === null ? '(−∞' : '(' + fmt(lo, ctx)) + ', ' + (hi === null ? '+∞)' : fmt(hi, ctx) + ')');
            return { lo: lo, hi: hi, empty: empty, inD: function (x) { return (lo === null || toNum(x) > toNum(lo)) && (hi === null || toNum(x) < toNum(hi)); },
                step: { akcja: 'dziedzina', label: 'Wyznaczam dziedzinę', math: dom.join('\n') + '\nD = ' + dText } };
        };
        // ── suma logarytmów o tej samej podstawie = liczba: log(x) + log(x − 3) = 1 ──
        if (lhs.k === 'add' && isLog(lhs.a) && isLog(lhs.b) && sameBase(baseOf(lhs.a), baseOf(lhs.b)) && baseOf(lhs.a) !== 'e' && !hasVars(rhs)) {
            var bS = baseOf(lhs.a), DS = domainOf([lhs.a.a, lhs.b.a]);
            steps.push(DS.step);
            if (DS.empty) { steps.push({ akcja: 'odpowiedź', label: 'Odpowiedź', math: 'Brak rozwiązań' }); return done('Równanie', 'Brak rozwiązań', null, steps); }
            var cS = evalExact(rhs, {});
            if (!isInt(cS) || cS.n < 0n || cS.n > 6n) throw new NotSupported();
            var A1 = bare(lhs.a.a), A2 = bare(lhs.b.a), wrap = function (t) { return /^[a-z0-9]+$/.test(t) ? t : '(' + t + ')'; };
            var prodT = wrap(A1) + wrap(A2), lname = lhs.a.f === 'log' ? 'log' : 'log' + logBaseText(bS);
            steps.push({ akcja: 'suma-logarytmów', label: 'Zamieniam sumę logarytmów na logarytm iloczynu', formula: { id: 'log-iloczynu' },
                math: show(lhs, ctx) + ' = ' + lname + '(' + prodT + ')\n⟦' + lname + '(' + prodT + ')⟧ = ' + show(rhs, ctx) });
            var valS = powR(bS, Number(cS.n)), pwS = powBase(bS, cS);
            steps.push({ akcja: 'definicja-logarytmu', label: 'Korzystam z definicji logarytmu', formula: { id: 'definicja-logarytmu' },
                math: prodT + ' = ⟦' + pwS + '⟧' + (fmt(valS, ctx) === pwS ? '' : ' = ' + fmt(valS, ctx)) });
            var resS = inner(wrap(A1) + '*' + wrap(A2) + ' = ' + fmt(valS, ctx));
            steps = steps.concat(resS.steps);
            var roots = (resS.last.math.match(/=\s*([^,\n]+)/g) || []).map(function (t) { return evalExact(parseTokens(tokenize(t.replace(/^=\s*/, '').replace(/−/g, '-'), {})), {}); });
            if (!roots.length) throw new NotSupported();
            var good = roots.filter(DS.inD), bad = roots.length - good.length;
            steps.push({ akcja: bad ? 'odrzucam' : 'w-dziedzinie', label: bad ? 'Odrzucam rozwiązanie spoza dziedziny' : 'Sprawdzam dziedzinę',
                math: roots.map(function (x) { return v + ' = ' + fmt(x, ctx) + (DS.inD(x) ? ' ∈ D' : ' ∉ D'); }).join('\n') });
            if (!good.length) { steps.push({ akcja: 'odpowiedź', label: 'Odpowiedź', math: 'Brak rozwiązań' }); return done('Równanie', 'Brak rozwiązań', null, steps); }
            if (good.length === 1) return finish(good[0], fmt(good[0], ctx), toNum(good[0]));
            var both = good.map(function (x, i) { return v + sub_(String(i + 1)) + ' = ' + fmt(x, ctx); }).join(', ');
            steps.push(checkStep(good.map(function (x) { return { head: v + ' = ' + fmt(x, ctx), L: logSide(lhs, x), P: logSide(rhs, x) }; })));
            steps.push({ akcja: 'odpowiedź', label: 'Odpowiedź', math: both });
            return done('Równanie', both, null, steps);
        }
        if (isLog(lhs) || isLog(rhs)) {
            var Lg = isLog(lhs) ? lhs : rhs, other = isLog(lhs) ? rhs : lhs, b = baseOf(Lg);
            var args = [Lg.a].concat(isLog(other) ? [other.a] : []);
            if (isLog(other) && !sameBase(baseOf(other), b)) throw new NotSupported();
            if (!isLog(other) && hasVars(other)) throw new NotSupported();
            // dziedzina: każdy argument > 0 (liniowy)
            var lo = null, hi = null, dom = [];
            args.forEach(function (a) {
                var t = linearIn(a, v), p = ZERO, q = ZERO;
                t.forEach(function (x) { if (Object.keys(x.e).length) p = x.c; else q = x.c; });
                if (isZero(p)) throw new NotSupported();
                var edge = neg(div(q, p));
                var cond = bare(a) + ' > 0', sol = v + (p.n > 0n ? ' > ' : ' < ') + fmt(edge, ctx);
                [cond, sol].forEach(function (l) { if (dom.indexOf(l) < 0) dom.push(l); }); // [EN] „x > 0” raz, nie dwa razy
                if (p.n > 0n) { if (lo === null || toNum(edge) > toNum(lo)) lo = edge; } else { if (hi === null || toNum(edge) < toNum(hi)) hi = edge; }
            });
            var empty = lo !== null && hi !== null && toNum(lo) >= toNum(hi);
            var dText = empty ? '∅' : (lo === null ? '(−∞' : '(' + fmt(lo, ctx)) + ', ' + (hi === null ? '+∞)' : fmt(hi, ctx) + ')');
            steps.push({ akcja: 'dziedzina', label: 'Wyznaczam dziedzinę', math: dom.join('\n') + '\nD = ' + dText });
            if (empty) { // [EN] dziedzina pusta: dalej nie liczę (raport F, M4)
                steps.push({ akcja: 'odpowiedź', label: 'Odpowiedź', math: 'Brak rozwiązań' });
                return done('Równanie', 'Brak rozwiązań', null, steps);
            }
            var res;
            if (isLog(other)) {
                var eqTxt = bare(Lg.a) + ' = ' + bare(other.a);
                steps.push({ akcja: 'argumenty', label: 'Porównuję argumenty logarytmów', math: eqTxt });
                res = inner(eqTxt);
            } else {
                var c = evalExact(other, {});
                if (!isInt(c)) throw new NotSupported();
                if (b === 'e') { // [EN] ln(x) = c → x = eᶜ (dokładnie, bez przybliżania e)
                    var argE = bare(Lg.a), eT0 = c.n === 0n ? '1' : c.n === 1n ? 'e' : c.n < 0n ? 'e^(' + fmt(c, ctx) + ')' : 'e' + sup(c.n.toString());
                    if (argE !== v && c.n !== 0n) throw new NotSupported(); // shortcut: ln(ax + b) = c tylko dla c = 0; inaczej wynik (eᶜ − b)/a, dopisać na prośbę
                    var defE = 'ln(' + argE + ') = logₑ(' + argE + ')\n' + argE + ' = ⟦e' + (c.n < 0n ? '^(' + fmt(c, ctx) + ')' : sup(c.n.toString())) + '⟧' + (eT0 === 'e' + sup(c.n.toString()) ? '' : ' = ' + eT0);
                    steps.push({ akcja: 'definicja-logarytmu', label: 'Korzystam z definicji logarytmu', math: defE, formula: { id: 'definicja-logarytmu' } });
                    if (argE === v) {
                        var xE = Math.exp(Number(c.n));
                        if (!((lo === null || xE > toNum(lo)) && (hi === null || xE < toNum(hi)))) throw new NotSupported();
                        steps.push({ akcja: 'w-dziedzinie', label: 'Sprawdzam dziedzinę', math: v + ' = ' + eT0 + ' ∈ D' });
                        if (c.n !== 0n) { var lnE = 'ln(' + eT0 + ') = ' + fmt(c, ctx), cT = fmt(c, ctx); pushCheck(null, v + ' = ' + eT0, lhs === Lg ? [lnE, cT] : [cT, lnE]); }
                        return finish(c.n === 0n ? ONE : null, eT0, xE);
                    }
                    res = inner(argE + ' = 1');
                    steps = steps.concat(res.steps);
                    var xs1 = answerOf(res), ok1 = (lo === null || toNum(xs1) > toNum(lo)) && (hi === null || toNum(xs1) < toNum(hi));
                    if (!ok1) throw new NotSupported();
                    steps.push({ akcja: 'w-dziedzinie', label: 'Sprawdzam dziedzinę', math: v + ' = ' + fmt(xs1, ctx) + ' ∈ D' });
                    return finish(xs1, fmt(xs1, ctx), toNum(xs1));
                }
                var pw = powBase(b, c);
                var val = powR(b, Number(c.n));
                var arg = bare(Lg.a);
                // [EN] kolor na potędze, która powstała z definicji (dymek: definicja-logarytmu)
                var ten = Lg.f === 'log' ? 'log(' + arg + ') = log₁₀(' + arg + ')\n' : ''; // [EN] log bez podstawy to log₁₀ (S57)
                if (arg === v) { steps.push({ akcja: 'definicja-logarytmu', label: 'Korzystam z definicji logarytmu', math: ten + v + ' = ⟦' + pw + '⟧ = ' + fmt(val, ctx), formula: { id: 'definicja-logarytmu' } }); res = null; }
                else { steps.push({ akcja: 'definicja-logarytmu', label: 'Korzystam z definicji logarytmu', math: ten + arg + ' = ⟦' + pw + '⟧' + (fmt(val, ctx) === pw ? '' : '\n' + arg + ' = ' + fmt(val, ctx)), formula: { id: 'definicja-logarytmu' } }); res = inner(arg + ' = ' + fmt(val, ctx)); }
                if (!res) {
                    var x0 = val;
                    steps.push({ akcja: 'w-dziedzinie', label: 'Sprawdzam dziedzinę', math: v + ' = ' + fmt(x0, ctx) + ' ∈ D' });
                    return finish(x0, fmt(x0, ctx), toNum(x0));
                }
            }
            steps = steps.concat(foldLinear(res.steps, res.last ? res.last.math : ''));
            var xs = answerOf(res), okDom = (lo === null || toNum(xs) > toNum(lo)) && (hi === null || toNum(xs) < toNum(hi));
            steps.push({ akcja: okDom ? 'w-dziedzinie' : 'odrzucam', label: okDom ? 'Sprawdzam dziedzinę' : 'Odrzucam rozwiązanie spoza dziedziny', math: v + ' = ' + fmt(xs, ctx) + (okDom ? ' ∈ D' : ' ∉ D') });
            if (!okDom) { steps.push({ akcja: 'odpowiedź', label: 'Odpowiedź', math: 'Brak rozwiązań' }); return done('Równanie', 'Brak rozwiązań', null, steps); }
            return finish(xs, fmt(xs, ctx), toNum(xs));
        }
        // ── wykładnicze: g^(A) = g^(B) albo g^(A) = c ──
        var sideOf = function (n) { // {base: q, exp: terms} albo {num: q}
            if (n.k === 'pow' && n.a.k === 'num' && hasVars(n.b)) return { base: n.a.v, exp: linearIn(n.b, v), node: n };
            if (!hasVars(n)) return { num: evalExact(n, {}) };
            throw new NotSupported();
        };
        var isE = function (n) { return n.k === 'pow' && n.a.k === 'const' && n.a.v === 'e' && hasVars(n.b); };
        if (isE(lhs) || isE(rhs)) { // [EN] eᴬ = c: wykładnik to ln c (c = 1 → 0)
            var EN = isE(lhs) ? lhs : rhs, CN = isE(lhs) ? rhs : lhs;
            if (hasVars(CN)) throw new NotSupported();
            var cE = evalExact(CN, {}), eTx = showTerms(collect(linearIn(EN.b, v)), ctx);
            if (cE.n <= 0n) { steps.push({ akcja: 'potęga-dodatnia', label: 'Potęga jest zawsze dodatnia', math: show(EN, ctx) + ' > 0, a ' + fmt(cE, ctx) + ' ≤ 0', formula: { id: 'potega-dodatnia' } }); steps.push({ akcja: 'odpowiedź', label: 'Odpowiedź', math: 'Brak rozwiązań' }); return done('Równanie', 'Brak rozwiązań', null, steps); }
            if (eq(cE, ONE)) {
                steps.push({ akcja: 'ta-sama-podstawa', label: 'Zapisuję obie strony jako potęgi e', math: '1 = e⁰\n' + show(EN, ctx) + ' = e⁰' });
                steps.push({ akcja: 'wykładniki', label: 'Porównuję wykładniki', math: '⟦' + eTx + '⟧ = ⟦0⟧', formula: { id: 'rownosc-poteg', here: 'a = e' } });
                var rE = inner(eTx + ' = 0');
                steps = steps.concat(rE.steps);
                var xE0 = answerOf(rE);
                return finish(xE0, fmt(xE0, ctx), toNum(xE0));
            }
            if (eTx !== v) throw new NotSupported(); // shortcut: eᴬ = c (c ≠ 1) tylko przy samym x w wykładniku
            var lnT = 'ln(' + fmt(cE, ctx) + ')', lnV = Math.log(toNum(cE));
            steps.push({ akcja: 'wykładnik-logarytm', label: 'Zapisuję wykładnik jako logarytm', math: v + ' = ⟦' + lnT + '⟧', formula: { id: 'definicja-logarytmu', here: 'a = e, b = ' + fmt(cE, ctx) } });
            return finish(null, lnT + ' ≈ ' + fmtApprox(lnV), lnV);
        }
        var P = sideOf(lhs), Q = sideOf(rhs);
        if (!P.exp && !Q.exp) throw new NotSupported();
        var firstB = (P.exp ? P.base : Q.base);
        var g = smallestBase(firstB);
        if (!g) throw new NotSupported();
        var kOf = function (side) { return side.exp ? powerOf(side.base, g) : powerOf(side.num, g); };
        var kP = kOf(P), kQ = kOf(Q), gs = g.toString();
        var expText = function (k, t) { // [EN] wykładnik k·(a·x + b) jako tekst
            var sc = collect(t.map(function (q) { return { c: mul(q.c, R(BigInt(k))), e: q.e }; }));
            return showTerms(sc, ctx);
        };
        var powTxt = function (e) { e = e.replace(/^-/, '−'); return /^\d+$/.test(e) ? gs + sup(e) : /^[a-z]$/.test(e) ? gs + '^' + e : gs + '^(' + e + ')'; }; // [EN] 2³, 2^x, 2^(2x), 2^(−3)
        if (kP === null || kQ === null) { // [EN] brak wspólnej podstawy: logarytmuję (np. 2^x = 5)
            var E = P.exp ? P : Q, C = P.exp ? Q : P;
            if (!C.num || C.num.n <= 0n || !isInt(E.base) || E.base.n < 2n) throw new NotSupported();
            var bS = E.base.n.toString(), logT = 'log' + sub_(bS) + '(' + fmt(C.num, ctx) + ')', lv = Math.log(toNum(C.num)) / Math.log(Number(E.base.n));
            var eT = expText(1, E.exp);
            steps.push({ akcja: 'wykładnik-logarytm', label: 'Zapisuję wykładnik jako logarytm', math: eT + ' = ⟦' + logT + '⟧', formula: { id: 'definicja-logarytmu', here: 'a = ' + bS + ', b = ' + fmt(C.num, ctx) } });
            if (eT !== v) throw new NotSupported(); // shortcut: logarytm tylko przy samym x w wykładniku, rozszerzyć o x + 1 = log₂(5), gdy ktoś o to poprosi
            return finish(null, logT + ' ≈ ' + fmtApprox(lv), lv);
        }
        var sideTxt = function (s, k) { return s.exp ? (eq(s.base, R(g)) ? powTxt(expText(1, s.exp)) : '(' + (k < 0 ? powTxt(String(k)) : gs + sup(String(k))) + ')^' + (expText(1, s.exp).length > 1 ? '(' + expText(1, s.exp) + ')' : expText(1, s.exp))) : powTxt(String(k)); };
        var raw = sideTxt(P, kP) + ' = ' + sideTxt(Q, kQ);
        var flat = (P.exp ? powTxt(expText(kP, P.exp)) : powTxt(String(kP))) + ' = ' + (Q.exp ? powTxt(expText(kQ, Q.exp)) : powTxt(String(kQ)));
        // [EN] liczba jako potęga z rachunkiem: 8 = 2³, 1/8 = 1/2³ = 2^(−3) (S35)
        var numRows = [P, Q].filter(function (sd) { return !sd.exp && sd.num; }).map(function (sd) {
            var k = kOf(sd);
            if (k === null || (k === 1 && eq(sd.num, R(g)))) return null;
            return k < 0 ? fmt(sd.num, ctx) + ' = 1/' + gs + sup(String(-k)) + ' = ' + powTxt(String(k)) : fmt(sd.num, ctx) + ' = ' + powTxt(String(k));
        }).filter(Boolean);
        [P, Q].forEach(function (sd) { // [EN] 27 = 3³ osobną linią: to główny pomysł tego zadania
            var k = kOf(sd);
            var row = sd.exp && k !== null && !eq(sd.base, R(g)) ? fmt(sd.base, ctx) + ' = ' + (isInt(sd.base) ? '' : '1/' + gs + (k === -1 ? '' : sup(String(-k))) + ' = ') + powTxt(String(k)) : '';
            if (row && numRows.indexOf(row) < 0) numRows.push(row);
        });
        var midTxt = function (s, k) { // [EN] 3^(3(x − 2)) — skąd się wzięło 3x − 6
            var e = s.exp ? expText(1, s.exp) : '';
            return !s.exp ? powTxt(String(k)) : k === 1 ? powTxt(e) : / /.test(e) ? gs + '^(' + (k === -1 ? '−' : String(k).replace('-', '−')) + '(' + e + '))' : powTxt(expText(k, s.exp));
        };
        var mid = midTxt(P, kP) + ' = ' + midTxt(Q, kQ);
        steps.push({ akcja: 'ta-sama-podstawa', label: 'Zapisuję obie strony jako potęgi ' + gs, math: numRows.concat([raw, mid, flat]).filter(function (r, i, all) { return !i || r !== all[i - 1]; }).join('\n') });
        var eqE = (P.exp ? expText(kP, P.exp) : String(kP)) + ' = ' + (Q.exp ? expText(kQ, Q.exp) : String(kQ));
        eqE = eqE.replace(/(^| )-(\d)/g, '$1−$2');
        steps.push({ akcja: 'wykładniki', label: 'Porównuję wykładniki', math: eqE.split(' = ').map(function (x) { return '⟦' + x + '⟧'; }).join(' = '), formula: { id: 'rownosc-poteg', here: 'a = ' + gs } });
        var r2 = inner(eqE);
        var xv = answerOf(r2);
        steps = steps.concat(foldLinear(r2.steps, r2.last.math));
        return finish(xv, fmt(xv, ctx), toNum(xv), g);
    }

    // ── Równania wymierne (plan „jak Photomath”, pkt 3): dziedzina, mnożenie przez mianownik, odrzucanie ──
    function hasVarDen(n) { return !!n && ((n.k === 'div' && !n.colon && hasVars(n.b)) || hasVarDen(n.a) || hasVarDen(n.b)); }
    function fracOf(n) { // [EN] cała strona to jeden ułamek z x w mianowniku albo wielomian; inne postacie — później
        if (n.k === 'div' && !n.colon && hasVars(n.b) && !hasVarDen(n.a) && !hasVarDen(n.b)) return { num: n.a, den: n.b };
        if (!hasVarDen(n)) return { num: n, den: null };
        if (n.k === 'neg' && n.a.k === 'div') { // [EN] −(x + 3)/(x − 2): minus idzie do licznika
            var f = fracOf(n.a);
            return { num: { k: 'neg', a: Object.assign({}, f.num, { paren: f.num.k === 'add' || f.num.k === 'sub' }) }, den: f.den };
        }
        throw new NotSupported();
    }
    function rootsOf(n, v) { // [EN] miejsca zerowe wielomianu, tylko gdy rozkłada się na czynniki liniowe o pierwiastkach wymiernych
        var c = coefs(collect(termsOf(n)), v), out = [];
        while (c.length > 2) { var r = rationalRoot(c); if (!r) throw new NotSupported(); out.push(r); c = deflate(c, r); }
        if (c.length === 2) out.push(neg(div(c[0], c[1])));
        return out.filter(function (r, i) { return out.findIndex(function (q) { return eq(q, r); }) === i; });
    }
    function solveRational(lhs, rhs, ctx) {
        var A = fracOf(lhs), B = fracOf(rhs), dens = [A.den, B.den].filter(Boolean);
        var v = varsOf(collect(termsOf(dens[0])))[0];
        if (!v || varsOf(collect(termsOf(A.num)).concat(collect(termsOf(B.num)))).some(function (w) { return w !== v; })) throw new NotSupported();
        var steps = [{ akcja: 'zadanie', label: 'Równanie', math: show(lhs, ctx) + ' = ' + show(rhs, ctx) }];
        var bare = function (n) { return show(Object.assign({}, n, { paren: false }), ctx); }; // [EN] bez nawiasu z wpisu: (x − 2), nie ((x − 2))
        var wrap = function (n) { return n.k === 'add' || n.k === 'sub' || n.k === 'neg' || (n.k === 'div' && hasVars(n)) ? '(' + bare(n) + ')' : bare(n); };
        var bad = [], lines = [];
        dens.forEach(function (d) {
            if (lines.indexOf(bare(d) + ' ≠ 0') >= 0) return;
            lines.push(bare(d) + ' ≠ 0');
            rootsOf(d, v).forEach(function (r) { if (!bad.some(function (q) { return eq(q, r); })) bad.push(r); });
        });
        bad.sort(function (p, q) { return toNum(p) - toNum(q); });
        var only = lines.length === 1 && lines[0] === v + ' ≠ 0';
        steps.push({ akcja: 'dziedzina', label: 'Wyznaczam dziedzinę', math: lines.join('\n') + (only ? '' : '\n' + bad.map(function (r) { return v + ' ≠ ' + fmt(r, ctx); }).join(',  '))
            + '\nD = ℝ \\ {' + bad.map(function (r) { return fmt(r, ctx); }).join(', ') + '}' });
        // [EN] ułamek, który się skraca, najpierw skracam (dziedzina już zastrzeżona): (x² − 9)/(x − 3) = 2x − 1 → x + 3 = 2x − 1
        var cut = !(A.den && B.den && bare(A.den) === bare(B.den)); // [EN] ten sam mianownik po obu stronach znika od razu po pomnożeniu
        [A, B].forEach(function (s) {
            var red = cut && s.den ? simplifyFraction({ k: 'div', a: s.num, b: s.den }, ctx) : null;
            if (!red) return;
            var clean = function (t) { return t.replace(/[⟦⟧]/g, '').replace(/ \(dla [^()]*\)/, ''); };
            var cuts = red.explain.steps.filter(function (st) { return /^Skracam /.test(st.label); }), how = red.explain.steps.filter(function (st, i) { return i && cuts.indexOf(st) < 0 && st.label !== 'Zastrzegam dziedzinę'; });
            var chain = [show({ k: 'div', a: s.num, b: s.den }, ctx)];
            cuts.forEach(function (st) { chain = chain.concat(clean(st.math).split(' = ')); });
            var now = fracOf(parseTokens(tokenize(clean(red.text).replace(/−/g, '-').replace(/·/g, '*'), {})));
            s.num = now.num; s.den = now.den;
            var side = function (q) { return q.den ? show({ k: 'div', a: q.num, b: q.den }, ctx) : bare(q.num); };
            steps.push({ akcja: 'skracam', label: cuts.length === 1 ? cuts[0].label : 'Skracam ułamek', how: how,
                math: chain.filter(function (t, i) { return !i || t !== chain[i - 1]; }).join(' = ') + '\n' + side(A) + ' = ' + side(B) });
        });
        var times = function (a, b) { // [EN] 3(x − 2), x(x + 1), (x + 1)(x − 2) — bez zbędnej jedynki
            if (a.k === 'num' && eq(a.v, ONE)) return bare(b);
            var left = wrap(a), right = wrap(b);
            return left + (a.k !== 'div' && (/^\(/.test(right) || (/[\d)]$/.test(left) && /^[a-z]/.test(right))) ? '' : ' · ') + right;
        };
        var cleared;
        if (!A.den && !B.den) cleared = bare(A.num) + ' = ' + bare(B.num);
        else if (A.den && B.den && bare(A.den) === bare(B.den)) {
            cleared = bare(A.num) + ' = ' + bare(B.num);
            steps.push({ akcja: 'usuwam-mianownik', label: 'Mnożę obie strony przez ' + wrap(A.den), math: '⟦' + bare(A.num) + '⟧ = ⟦' + bare(B.num) + '⟧', formula: { id: 'rownanie-wymierne' } });
        } else if (A.den && B.den) {
            cleared = times(A.num, B.den) + ' = ' + times(B.num, A.den);
            steps.push({ akcja: 'na-krzyż', label: 'Mnożę na krzyż', math: '⟦' + times(A.num, B.den) + '⟧ = ⟦' + times(B.num, A.den) + '⟧', formula: { id: 'rownanie-wymierne' } });
        } else {
            var f = A.den ? A : B, o = A.den ? B : A;
            cleared = A.den ? bare(f.num) + ' = ' + times(o.num, f.den) : times(o.num, f.den) + ' = ' + bare(f.num);
            var tm = '⟦' + times(o.num, f.den) + '⟧'; // [EN] kolor: strona pomnożona przez mianownik
            steps.push({ akcja: 'usuwam-mianownik', label: 'Mnożę obie strony przez ' + wrap(f.den), math: A.den ? bare(f.num) + ' = ' + tm : tm + ' = ' + bare(f.num), formula: { id: 'rownanie-wymierne' } });
        }
        var pr = parseEquationParts(cleared.replace(/−/g, '-').replace(/·/g, '*'), {});
        var inner = solveEquation(pr.lhs, pr.rhs);
        var inSteps = inner.explain ? inner.explain.steps : [];
        var mids = inSteps.filter(function (st, i) { return i && st.label !== 'Sprawdzenie' && st.label !== 'Odpowiedź'; });
        var last = inSteps[inSteps.length - 1], found = [];
        // [EN] po skróceniu zostało zwykłe równanie liniowe: wynik na wierzchu, rachunek pod „Pokaż, jak”
        var linear = !A.den && !B.den && mids.length > 1 && last.label === 'Odpowiedź' && coefs(collect(termsOf(pr.lhs).concat(negTerms(termsOf(pr.rhs)))), v).length === 2;
        steps = steps.concat(linear ? [{ akcja: 'rozwiązuję', label: 'Rozwiązuję równanie liniowe', math: last.math, how: mids }] : mids);
        if (last && last.label === 'Odpowiedź') last.math.split('\n').forEach(function (l) {
            var t = l.replace(/^[a-z][₀-₉]*\s*=\s*/, '');
            found.push({ text: t, value: evalNum(parseTokens(tokenize(t.replace(/−/g, '-'), {})), {}) });
        });
        else if (inner.text !== 'Brak rozwiązań' && !/Brak rozwiązań/.test(inner.text)) throw new NotSupported(); // [EN] np. tożsamość — później
        var isBad = function (s) { return bad.some(function (r) { return Math.abs(toNum(r) - s.value) < 1e-12; }); };
        var kept = found.filter(function (s) { return !isBad(s); });
        if (found.length) steps.push({ akcja: kept.length === found.length ? 'w-dziedzinie' : 'odrzucam', label: kept.length === found.length ? 'Sprawdzam dziedzinę' : 'Odrzucam rozwiązanie spoza dziedziny',
            math: found.map(function (s) { return v + ' = ' + s.text + (isBad(s) ? ' ∉ D' : ' ∈ D'); }).join('\n') });
        kept.forEach(function (s) { // [EN] bezpiecznik: oryginał spełniony liczbowo
            var env = {}; env[v] = s.value;
            var l = evalNum(lhs, env), r = evalNum(rhs, env);
            if (!isFinite(l) || !isFinite(r) || Math.abs(l - r) > 1e-9 * (1 + Math.abs(l) + Math.abs(r))) throw new NotSupported();
        });
        var exact = kept.filter(function (s) { return /^[−\d/]+$/.test(s.text); });
        if (exact.length) steps.push(checkStep(exact.map(function (s) {
            var q = parseTokens(tokenize(s.text.replace(/−/g, '-'), {})), val = evalExact(q, {});
            var env = {}; env[v] = val;
            var side = function (n) { return levelSide(plugIn(n, v, val), fmt(evalExact(n, env), ctx), !isInt(val), ctx); };
            return { head: v + ' = ' + s.text, L: side(lhs), P: side(rhs) };
        })));
        var text = !kept.length ? 'Brak rozwiązań' : kept.length === 1 ? v + ' = ' + kept[0].text
            : kept.map(function (s, i) { return v + sub_(i + 1) + ' = ' + s.text; }).join(', ');
        steps.push({ akcja: 'odpowiedź', label: 'Odpowiedź', math: text.split(', ').join('\n') });
        return done('Równanie', text, kept.length === 1 ? kept[0].value : null, steps);
    }

    // ── Podstawienie t (paczka B sposobów): 4^x − 3 · 2^x + 2 = 0 → t = 2^x; 2sin²x − sin x − 1 = 0 → t = sin(x) ──
    function substPlan(lhs, rhs) { // [EN] null, gdy równanie nie jest kwadratowe (albo liniowe z kilkoma potęgami) względem jednego wyrażenia
        var exps = [], trigs = [], bad = false, squared = false;
        var walk = function (n) {
            if (!n || bad) return;
            if (n.k === 'pow' && n.a.k === 'fn' && TRIG_NAME[n.a.f] && !hasVars(n.b)) squared = true; // [EN] tg²x = 3: jedno wyrażenie, ale w kwadracie
            if (n.k === 'pow' && n.a.k === 'num' && hasVars(n.b)) { exps.push(n); return; }
            if (n.k === 'fn' && TRIG_NAME[n.f] && hasVars(n.a)) { trigs.push(n); return; }
            if (n.k === 'fn' || n.k === 'abs' || (n.k === 'sqrt' && hasVars(n.a)) || (n.k === 'div' && hasVars(n.b))) { if (hasVars(n)) bad = true; return; }
            walk(n.a); walk(n.b);
        };
        walk(lhs); walk(rhs);
        var single = function (n) { return !hasVars(n) || (n.k === 'pow' && n.a.k === 'num' && hasVars(n.b)); }; // [EN] 4^x = 2^(x+3): wspólna podstawa wystarczy
        if (single(lhs) && single(rhs)) return null;
        if (bad || (exps.length && trigs.length) || (exps.length + trigs.length < 2 && !squared)) return null;
        var v = firstVar(lhs) || firstVar(rhs), tv = v === 't' ? 'u' : 't', repl = [], T;
        if (exps.length) {
            var g = isInt(exps[0].a.v) ? smallestBase(exps[0].a.v) : null;
            if (!g) return null;
            var info = [];
            for (var i = 0; i < exps.length; i++) {
                var p = isInt(exps[i].a.v) ? powerOf(exps[i].a.v, g) : null, lin;
                try { lin = linearIn(exps[i].b, v); } catch (e) { if (e instanceof NotSupported) return null; throw e; }
                var m = ZERO, n0 = ZERO;
                lin.forEach(function (q) { if (Object.keys(q.e).length) m = q.c; else n0 = q.c; });
                if (!p || p < 1 || !isInt(m) || !isInt(n0) || m.n <= 0n) return null;
                info.push({ node: exps[i], k: BigInt(p) * m.n, c: BigInt(p) * n0.n });
            }
            var d = info.reduce(function (acc, q) { return gcd(acc, q.k); }, 0n);
            var gs = g.toString(), dv = d === 1n ? v : d + v;
            T = gs + '^' + (d === 1n ? v : '(' + dv + ')');
            info.forEach(function (q) {
                var pw = Number(q.k / d), c = powR(R(g), Number(q.c));
                var tPow = pw === 1 ? { k: 'var', v: tv } : { k: 'pow', a: { k: 'var', v: tv }, b: { k: 'num', v: R(BigInt(pw)) } };
                var as = (pw === 1 ? T : '(' + T + ')' + sup(pw));
                var tT = { k: 'var', v: pw === 1 ? T : '(' + T + ')' + sup(pw) }; // [EN] zapis przez 2^x przed podstawieniem
                repl.push({ node: q.node, with: eq(c, ONE) ? tPow : { k: 'mul', a: { k: 'num', v: c }, b: tPow, implicit: true },
                    withT: eq(c, ONE) ? tT : { k: 'mul', a: { k: 'num', v: c }, b: tT },
                    via: d === 1n && q.node.b.k === 'var' && q.k > 1n ? '(' + gs + sup(Number(q.k)) + ')^' + v + ' = ' + gs + '^(' + q.k + v + ') = ' : '', // [EN] S160: 4^x = (2²)^x = (2^x)²
                    line: eq(c, ONE) ? as : fmt(c, {}) + ' · ' + as, same: as === show(q.node, {}) && eq(c, ONE) });
            });
            return { kind: 'exp', v: v, tv: tv, T: T, base: g, repl: repl };
        }
        var key = trigs[0].f + '|' + show(trigs[0].a, {});
        if (trigs.some(function (n) { return n.f + '|' + show(n.a, {}) !== key; })) return null; // shortcut: jedna funkcja jednego kąta, sin² + cos² — później
        T = TRIG_NAME[trigs[0].f] + '(' + show(Object.assign({}, trigs[0].a, { paren: false }), {}) + ')';
        trigs.forEach(function (n) { repl.push({ node: n, with: { k: 'var', v: tv } }); });
        return { kind: 'trig', v: v, tv: tv, T: T, f: trigs[0].f, repl: repl };
    }
    function replaceNodes(n, repl) {
        if (!n) return n;
        for (var i = 0; i < repl.length; i++) if (repl[i].node === n) return n.paren ? Object.assign({}, repl[i].with, { paren: true }) : repl[i].with;
        if (!n.a) return n;
        var out = Object.assign({}, n);
        out.a = replaceNodes(n.a, repl);
        if (n.b) out.b = replaceNodes(n.b, repl);
        return out;
    }
    function solveSubstT(lhs, rhs, plan, ctx) {
        var v = plan.v, tv = plan.tv, T = plan.T, isExp = plan.kind === 'exp';
        var diff;
        try { diff = collect(termsOf(replaceNodes(lhs, plan.repl)).concat(negTerms(termsOf(replaceNodes(rhs, plan.repl))))); }
        catch (e) { if (e instanceof NotSupported) return null; throw e; }
        var vs = varsOf(diff);
        if (vs.length !== 1 || vs[0] !== tv) return null;
        var c = coefs(diff, tv);
        if (c.length < 2 || c.length > 3) return null; // [EN] liniowe albo kwadratowe względem t
        var steps = [{ akcja: 'zadanie', label: 'Równanie', math: show(lhs, ctx) + ' = ' + show(rhs, ctx) }];
        var fid = isExp ? 'podstawienie-t-wykladnicze' : 'podstawienie-t-trygonometryczne';
        if (isExp && plan.repl.some(function (r) { return !r.same; })) {
            steps.push({ akcja: 'przez-jedną-potęgę', label: 'Zapisuję potęgi przez ' + T, math: plan.repl.filter(function (r) { return !r.same; })
                .map(function (r) { return show(Object.assign({}, r.node, { paren: false }), ctx) + ' = ' + (r.via || '') + '⟦' + r.line + '⟧'; })
                .filter(function (l, i, all) { return all.indexOf(l) === i; }).join('\n')
                + '\n' + (function () { var rT = plan.repl.map(function (r) { return { node: r.node, with: r.withT }; }); return show(replaceNodes(lhs, rT), ctx) + ' = ' + show(replaceNodes(rhs, rT), ctx); })(),
                formula: { id: fid } });
        }
        var cond = isExp ? tv + ' > 0' : plan.f === 'tan' ? '' : '−1 ≤ ' + tv + ' ≤ 1';
        var poly = c.length === 2 ? polyText([ZERO, c[1]], tv, ctx) + ' = ' + fmt(neg(c[0]), ctx) // [EN] 3t = 12, t² = 4: od razu bez przenoszenia
            : isZero(c[1]) && !isZero(c[0]) ? polyText([ZERO, ZERO, c[2]], tv, ctx) + ' = ' + fmt(neg(c[0]), ctx) : polyText(c, tv, ctx) + ' = 0';
        var rawT = (show(replaceNodes(lhs, plan.repl), ctx) + ' = ' + show(replaceNodes(rhs, plan.repl), ctx)).replace(new RegExp('(\\d) · ' + tv + '(?![a-z])', 'g'), '$1' + tv); // [EN] 2t + t = 12, potem 3t = 12
        steps.push({ akcja: 'podstawiam-t', label: 'Podstawiam ' + tv + ' w miejsce ' + T, math: tv + ' = ' + T + (cond ? ',  ' + cond : '') + (rawT !== poly && isExp ? '\n' + rawT : '') + '\n' + poly.split(' = ').map(function (x, i) { return i ? x : '⟦' + x + '⟧'; }).join(' = '), formula: { id: fid } }); // [EN] kolor bez „=” w środku — rysownik koloruje jedną stronę
        var inn = innerSolve(poly);
        steps = steps.concat(inn.steps);
        var fits = function (s) { return isExp ? s.value > 0 : plan.f === 'tan' || Math.abs(s.value) <= 1 + 1e-12; };
        var good = inn.sols.filter(fits);
        if (cond && inn.sols.length) {
            steps.push({ akcja: 'warunek-t', label: good.length === inn.sols.length ? 'Sprawdzam warunek ' + cond : 'Odrzucam ' + tv + ' spoza warunku ' + cond,
                math: inn.sols.map(function (s) {
                    return tv + ' = ' + s.text + (fits(s) ? ' ✓' : isExp ? ' ≤ 0, odpada' : (s.value > 0 ? ' > 1' : ' < −1') + ', odpada');
                }).join('\n'), formula: { id: fid } });
        }
        if (!good.length) {
            steps.push({ akcja: 'odpowiedź', label: 'Odpowiedź', math: 'Brak rozwiązań' });
            return done(isExp ? 'Równanie' : 'Równanie trygonometryczne', 'Brak rozwiązań', null, steps);
        }
        steps.push({ akcja: 'wracam', label: 'Wracam do ' + v, math: good.map(function (s) { return '⟦' + T + '⟧ = ' + s.text; }).join(' lub '), formula: { id: fid } });
        var subs = good.map(function (s) {
            var pr = parseEquationParts((T + ' = ' + s.text).replace(/−/g, '-').replace(/tg\(/, 'tan('), {}), r = solveEquation(pr.lhs, pr.rhs);
            if (!r.explain || /Brak rozwiązań/.test(r.text)) throw new NotSupported();
            var own = r.explain.steps.filter(function (st, i) { return i && st.label !== 'Sprawdzenie' && st.label !== 'Odpowiedź'; });
            if (own.length) own[0] = Object.assign({}, own[0], { od: T + ' = ' + s.text }); // [EN] każda gałąź zaczyna od swojego 2^x = 4, nie od wyniku poprzedniej
            steps = steps.concat(own);
            return r;
        });
        if (isExp) {
            var sols = subs.map(function (r) { return { text: r.text.replace(/^[a-z]\s*=\s*/, ''), value: r.value }; });
            var exact = [];
            sols.forEach(function (s) { // [EN] sprawdzenie z rachunkiem tylko przy wyniku wymiernym (log₂(5) sprawdza bezpiecznik liczbowo)
                try {
                    var q = evalExact(parseTokens(tokenize(s.text.replace(/−/g, '-'), {})), {}), env = {}; env[v] = q;
                    var side = function (n) { return levelSide(plugIn(n, v, q), fmt(evalExact(n, env), ctx), !isInt(q), ctx); };
                    exact.push(v + ' = ' + s.text + ':  L = ' + side(lhs) + ',  P = ' + side(rhs) + ' ✓');
                } catch (e) { if (!(e instanceof NotSupported)) throw e; }
            });
            if (exact.length === sols.length) steps.push({ akcja: 'sprawdzenie', label: 'Sprawdzenie', math: exact.join('\n') });
            return listAnswer(v, sols, steps, lhs, rhs);
        }
        good.forEach(function (s) { // [EN] bezpiecznik: kąt główny każdej serii spełnia oryginał
            var x0 = (plan.f === 'sin' ? Math.asin : plan.f === 'cos' ? Math.acos : Math.atan)(plan.f === 'tan' ? s.value : Math.max(-1, Math.min(1, s.value)));
            var inArg = collect(termsOf(plan.repl[0].node.a)), env = {};
            if (inArg.length !== 1 || !Object.keys(inArg[0].e).length) throw new NotSupported();
            env[v] = x0 / toNum(inArg[0].c);
            var l = evalNum(lhs, env), r = evalNum(rhs, env);
            if (!isFinite(l) || !isFinite(r) || Math.abs(l - r) > 1e-9 * (1 + Math.abs(l) + Math.abs(r))) throw new NotSupported();
        });
        var series = subs.map(function (r) { return r.text.replace(/, k ∈ ℤ$/, ''); });
        var fams = [].concat.apply([], series.map(function (t) { return t.split(' lub '); })).map(function (t) { return parseSeries(t.replace(/^[a-z] = /, '')); });
        if (fams.every(Boolean)) series = mergedLines(v, fams, steps);
        steps.push({ akcja: 'odpowiedź', label: 'Odpowiedź', math: series.join(' lub\n') + '\nk ∈ ℤ' });
        return done('Równanie trygonometryczne', series.join(' lub ') + ', k ∈ ℤ', null, steps);
    }

    function hasFraction(n) { return !!n && ((n.k === 'num' && !isInt(n.v)) || n.k === 'div' || hasFraction(n.a) || hasFraction(n.b)); }
    /** wyraz sumy → liczba q · body (body null = sama liczba); dens = mianowniki widoczne w zapisie */
    function scaledTerm(n, dens) {
        if (!hasVars(n)) {
            var val = evalExact(n, {});
            if (n.k === 'div' && n.b.k === 'num' && isInt(n.b.v)) dens.push(n.b.v.n); else if (!isInt(val)) dens.push(val.d);
            return { q: val, body: null };
        }
        var t = null, k = ONE;
        if (n.k === 'div') {
            k = evalExact(n.b, {});
            if (isInt(k)) dens.push(k.n < 0n ? -k.n : k.n);
            t = scaledTerm(n.a, dens); k = div(ONE, k);
        } else if (n.k === 'neg') { t = scaledTerm(n.a, dens); k = neg(ONE); }
        else if (n.k === 'mul' && !hasVars(n.a)) { t = scaledTerm(n.b, dens); k = scaledTerm(n.a, dens).q; }
        else if (n.k === 'mul' && !hasVars(n.b)) { t = scaledTerm(n.a, dens); k = scaledTerm(n.b, dens).q; }
        return t ? { q: mul(k, t.q), body: t.body } : { q: ONE, body: n };
    }
    // [EN] równanie liniowe z ułamkami liczbowymi: obie strony razy NWW mianowników, zanim cokolwiek policzę
    // ((2x − 3)/4 + 5 = (x + 7)/2 → (2x − 3) + 20 = 2(x + 7)); null = nie ten przypadek
    function clearFractions(lhs, rhs, ctx) {
        if (ctx.dec || !(hasFraction(lhs) || hasFraction(rhs))) return null;
        var tl = termsOf(lhs), tr = termsOf(rhs), vs = varsOf(tl.concat(tr)), pre = [];
        if (vs.length !== 1 || coefs(collect(tl.concat(negTerms(tr))), vs[0]).length > 2) return null;
        var split = function (n, sg, out) { // [EN] wyrazy sumy na wierzchu, ze znakiem
            if (!n.paren && (n.k === 'add' || n.k === 'sub')) { split(n.a, sg, out); split(n.b, n.k === 'sub' ? -sg : sg, out); }
            else if (!n.paren && n.k === 'neg') split(n.a, -sg, out);
            else out.push({ n: n, sg: sg });
            return out;
        };
        var read = function (n) {
            return split(n, 1, []).map(function (t) { var dens = [], s = scaledTerm(t.n, dens); return { n: t.n, sg: t.sg, q: s.q, body: s.body, dens: dens }; });
        };
        var sides = [read(lhs), read(rhs)], all = sides[0].concat(sides[1]);
        if (all.some(function (t) { return hasFraction(t.body); })) { // [EN] ułamek w środku nawiasu: 2(x/3 + 1) = 5 → najpierw (2/3)x + 2 = 5
            var opened = [showTerms(tl, ctx, true), showTerms(tr, ctx, true)];
            pre.push({ akcja: 'nawiasy', label: 'Opuszczam nawiasy', math: opened.join(' = ') });
            sides = opened.map(function (t) { return read(collapseIdxVars(parseTokens(tokenize(t.replace(/−/g, '-'), {})))); });
            all = sides[0].concat(sides[1]);
        }
        if (!all.some(function (t) { return t.body && !isInt(t.q); })) return null; // [EN] x + 1/2 = 3/4: samo przeniesienie jest krótsze
        var simple = function (a, b) { return a.length === 1 && a[0].body && a[0].body.k === 'var' && b.every(function (t) { return !t.body; }); };
        if (simple(sides[0], sides[1]) || simple(sides[1], sides[0])) return null; // [EN] x/2 = 5: jedno mnożenie i gotowe
        var dens = [];
        all.forEach(function (t) { t.dens.forEach(function (d) { if (d > 1n && dens.indexOf(d) < 0) dens.push(d); }); });
        var m = dens.reduce(function (a, d) { return a / gcd(a, d) * d; }, 1n), mT = String(m);
        if (m > 100000n || all.some(function (t) { return !isInt(mul(t.q, R(m))); })) return null;
        var join = function (list, text) {
            return list.map(function (t, i) {
                var x = text(t, list.length === 1), minus = (t.sg < 0) !== x.minus;
                return (i ? (minus ? ' − ' : ' + ') : minus ? '−' : '') + x.text;
            }).join('');
        };
        var before = function (t) { var s = show(t.n, ctx), lead = /^−/.test(s); return { minus: lead, text: mT + ' · ' + (lead ? s.slice(1) : s) }; };
        var after = function (t, alone) {
            var q = mul(t.q, R(m)), minus = q.n < 0n, a = minus ? neg(q) : q, b = t.body;
            if (!b) return { minus: minus, text: fmt(a, ctx) };
            var one = termsOf(b);
            if (one.length === 1) { var c = mul(a, one[0].c), neg1 = c.n < 0n; return { minus: minus !== neg1, text: showTerms([{ c: neg1 ? neg(c) : c, e: one[0].e }], ctx) }; }
            var sum = b.k === 'add' || b.k === 'sub', s = show(Object.assign({}, b, { paren: sum }), ctx);
            if (eq(a, ONE)) return { minus: minus, text: sum && alone && !minus && t.sg > 0 ? s.slice(1, -1) : s };
            return { minus: minus, text: fmt(a, ctx) + (s[0] === '(' ? '' : ' · ') + s };
        };
        var math = [before, after].map(function (f) { return join(sides[0], f) + ' = ' + join(sides[1], f); });
        var pr = parseEquationParts(math[1].replace(/−/g, '-').replace(/·/g, '*'), {});
        return { lhs: collapseIdxVars(pr.lhs), rhs: collapseIdxVars(pr.rhs), v: vs[0], steps: pre.concat({ akcja: 'mianowniki', label: 'Mnożę obie strony przez ' + mT, dens: dens.map(String), math: math.join('\n') }) };
    }

    /** rodzaj zadania: z niego biorą się opis sposobu i plan etapów (PLANY) */
    function typ(res, name) { if (res && res.explain) res.explain.typ = name; return res; }
    /** zadania, w których silnik poszedł krótszą drogą niż zwykle: opis i plan mają mówić o niej, a nie o sposobie ogólnym */
    var KRÓTSZE = { 'wykładnik-logarytm': 'wykładnicze-logarytm', 'potęga-dodatnia': 'znak-potęgi', 'moduł-nieujemny': 'znak-modułu', 'moduł-zero': 'moduł-zero', 'pierwiastek-nieujemny': 'znak-pierwiastka' };
    function typDrogi(res, name) {
        var hit = res && res.explain && res.explain.steps.filter(function (st) { return KRÓTSZE[st.akcja]; })[0];
        return typ(res, hit ? KRÓTSZE[hit.akcja] : name);
    }
    function solveEquation(lhs, rhs) {
        var ctx = { dec: hasDecimal(lhs) || hasDecimal(rhs) };
        var plan = substPlan(lhs, rhs), viaT = plan && solveSubstT(lhs, rhs, plan, ctx);
        if (viaT) return typ(viaT, 'podstawienie');
        if (hasVarDen(lhs) || hasVarDen(rhs)) return typ(solveRational(lhs, rhs, ctx), 'wymierne');
        if (hasExpLog(lhs) || hasExpLog(rhs)) { var el = solveExpLog(lhs, rhs, ctx); return el.explain.steps.some(function (st) { return st.akcja === 'dziedzina'; }) ? typ(el, 'logarytmiczne') : typDrogi(el, 'wykładnicze'); }
        if (hasKind(lhs, 'abs') || hasKind(rhs, 'abs')) return typDrogi(solveAbs(lhs, rhs, ctx), 'moduł');
        var trigR = solveSameTrig(lhs, rhs, ctx) || solveSinCos(lhs, rhs, ctx) || solveLinearTrig(lhs, rhs, ctx);
        if (trigR) return trigR;
        if (isTrig(lhs) || isTrig(rhs)) return solveTrig(lhs, rhs, ctx);
        if (hasVarSqrt(lhs) || hasVarSqrt(rhs)) return typDrogi(solveRadical(lhs, rhs, ctx), 'pierwiastek');
        var steps = [{ akcja: 'zadanie', label: 'Równanie', math: show(lhs, ctx) + ' = ' + show(rhs, ctx) }];
        var whole = clearFractions(lhs, rhs, ctx);
        if (whole) {
            var rw = solveEquation(whole.lhs, whole.rhs), exW = rw.explain.steps, lastW = exW[exW.length - 1];
            steps = steps.concat(whole.steps, exW.filter(function (st, i) { return i && st.label !== 'Sprawdzenie' && st.label !== 'Odpowiedź'; }));
            if (lastW.label !== 'Odpowiedź') return done('Równanie', rw.text, null, steps); // [EN] sprzeczność albo tożsamość
            var xW = evalExact(parseTokens(tokenize(lastW.math.replace(/^[a-z][₀-₉ₙₖᵢⱼ]*\s*=\s*/, '').replace(/−/g, '-'), {})), {});
            return finishSolutions([{ r: xW }], whole.v, lhs, rhs, steps, ctx);
        }
        // [EN] 5 = 2x − 7 → 2x − 7 = 5: niewiadoma po lewej, bez dwóch minusów (raport E, R2)
        if (!varsOf(collect(termsOf(lhs))).length && varsOf(collect(termsOf(rhs))).length) {
            var swap = lhs; lhs = rhs; rhs = swap;
            steps.push({ akcja: 'zamieniam-strony', label: 'Zamieniam strony', math: show(lhs, ctx) + ' = ' + show(rhs, ctx) });
        }
        var rawL = termsOf(lhs), rawR = termsOf(rhs);
        var L = collect(rawL), Rr = collect(rawR);
        var opened = showTerms(rawL, ctx, true) + ' = ' + showTerms(rawR, ctx, true);
        var reduced = showTerms(L, ctx) + ' = ' + showTerms(Rr, ctx);
        var parens = hasParenGroup(lhs) || hasParenGroup(rhs);
        // [EN] S118: (x − 3)² najpierw jako (x − 3)(x − 3), potem wymnożone — kwadrat nawiasu nie znika bez śladu
        var sq = function (m) { var p = steps[steps.length - 1].math.replace(/\(([^()]+)\)²/g, '($1)($1)'); return p !== steps[steps.length - 1].math ? p + '\n' + m : m; };
        if (parens && opened !== steps[0].math && opened !== reduced) {
            steps.push({ akcja: 'nawiasy', label: 'Opuszczam nawiasy', math: sq(opened) });
        } else if (!parens && /\d · \d/.test(steps[steps.length - 1].math) && opened !== steps[steps.length - 1].math) {
            steps.push({ akcja: 'mnożę', label: 'Mnożę', math: opened }); // [EN] 1/2 · 14/5 + (1/3)y → 7/5 + (1/3)y (S165)
        }
        // [EN] x = 52 + 65: po lewej już samo x — tylko liczę prawą stronę, sprawdzenie nic by nie dodało
        var lone = L.length === 1 && eq(L[0].c, ONE) && Object.keys(L[0].e).length === 1 && L[0].e[Object.keys(L[0].e)[0]] === 1 && !varsOf(Rr).length;
        if (lone) ctx.noCheck = true;
        var nz = function (list) { return list.filter(function (t) { return !isZero(t.c); }).length; };
        var merged = nz(rawL) !== L.length || nz(rawR) !== Rr.length; // [EN] sam inny zapis (x/2 → (1/2)x) to nie krok
        if (reduced !== steps[steps.length - 1].math && (merged || parens)) {
            var lab = lone ? 'Liczę prawą stronę' : parens && opened === reduced ? 'Opuszczam nawiasy' : 'Porządkuję i redukuję wyrazy podobne';
            steps.push({ akcja: lab === 'Opuszczam nawiasy' ? 'nawiasy' : lone ? 'liczę-stronę' : 'porządkuję', label: lab, math: lab === 'Opuszczam nawiasy' ? sq(reduced) : reduced });
        }
        var diff = collect(rawL.concat(negTerms(rawR)));
        var vars = varsOf(diff);
        if (!vars.length) {
            var always = !diff.length, free = function (t) { return !Object.keys(t.e).length; };
            var same = L.filter(function (t) { return !free(t); }); // [EN] po obu stronach stoi to samo z niewiadomą: odejmuję to jawnie, bez zmiany znaków w pamięci
            var verdict = always ? 'zostało zdanie prawdziwe' : 'zostało zdanie fałszywe', how0 = 'Zmienna się skróciła, a ', shown0 = '';
            if (same.length) {
                var plus = same.length === 1 && same[0].c.n < 0n, sameT = showTerms(plus ? negTerms(same) : same, ctx), put = (plus ? ' + ' : ' − ') + (same.length > 1 ? '(' + sameT + ')' : sameT);
                how0 = (plus ? 'Dodaję ' + sameT + ' do obu stron: ' : 'Odejmuję ' + sameT + ' od obu stron: ');
                shown0 = showTerms(L, ctx) + put + ' = ' + showTerms(Rr, ctx) + put + '\n';
            }
            var left0 = showTerms(L.filter(free), ctx) + ' = ' + showTerms(Rr.filter(free), ctx);
            if (steps.length > 1 && steps[steps.length - 1].math === left0) steps.pop(); // [EN] x − x = 3: „0 = 3” raz, nie w dwóch krokach
            steps.push({ akcja: 'zdanie', par: { zawsze: always, odejmuję: !!same.length }, label: how0 + verdict, math: shown0 + left0 });
            var text0 = always ? 'Każda liczba spełnia' : 'Brak rozwiązań';
            return done('Równanie', text0, null, steps);
        }
        var v = vars.indexOf('x') >= 0 ? 'x' : vars[0];
        var sol = [];
        if (vars.length > 1) return typ(solveForVariable(diff, v, steps, ctx), 'literowe');

        var c = coefs(diff, v);
        if (c.length === 2) {
            var a = c[1], b = neg(c[0]);
            var moved = polyText([ZERO, a], v, ctx) + ' = ' + fmt(b, ctx);
            // [EN] najpierw samo przeniesienie (3x − x = 4 + 6), potem redukcja (2x = 10) — inaczej skok jest niewidoczny
            var hasV = function (t) { return !!t.e[v]; };
            var xR = Rr.filter(hasV), cL = L.filter(function (t) { return !hasV(t); });
            if (xR.length || cL.length) {
                var xs = L.filter(hasV).concat(negTerms(xR)), cs = Rr.filter(function (t) { return !hasV(t); }).concat(negTerms(cL));
                var shift = (xs.length ? showTerms(xs, ctx, true) : '0') + ' = ' + (cs.length ? showTerms(cs, ctx, true) : '0');
                if (shift !== moved && shift !== steps[steps.length - 1].math) {
                    // [EN] x/2 = (1/2)x zapisane, a nie po cichu (S48)
                    var fm = /(^|[\s(])(\d*)([a-z])\/(\d+)(?![\d.,])/.exec(steps[0].math.split(' = ')[0]), cm = /\((\d+\/\d+)\)([a-z])/.exec(shift);
                    var note = fm && cm && fm[3] === cm[2] ? fm[2] + fm[3] + '/' + fm[4] + ' = (' + cm[1] + ')' + cm[2] + '\n' : '';
                    steps.push({ akcja: 'przenoszę', label: xR.length && cL.length ? 'Przenoszę ' + v + ' na lewo, liczby na prawo' : xR.length ? 'Przenoszę ' + v + ' na lewo' : 'Przenoszę liczby na prawo', math: note + shift });
                    if (moved !== shift) steps.push({ akcja: 'redukuję', label: 'Redukuję wyrazy podobne', math: moved });
                }
            }
            // [EN] nazwa mówi, która strona naprawdę się zmieniła: √x = 3 → x = 3² → x = 9 to rachunek po prawej, nie ułamek przy x
            var sameSidesLabel = function (prev, next) {
                var p = prev.replace(/[⟦⟧⦃⦄⦅⦆]/g, '').split(' = '), n = next.split(' = ');
                var lc = p[0] !== n[0], rc = p[1] !== n[1];
                if (lc && !rc && /\//.test(p[0])) return 'Zapisuję ułamek przy x jako liczbę razy x';
                return lc && rc ? 'Upraszczam obie strony' : lc ? 'Upraszczam lewą stronę' : 'Liczę prawą stronę';
            };
            if (moved !== steps[steps.length - 1].math) {
                steps.push({ akcja: xR.length || cL.length ? 'przenoszę' : 'liczę-stronę', label: xR.length && !cL.length ? 'Przenoszę ' + v + ' na lewo' : !xR.length && cL.length ? 'Przenoszę liczby na prawo'
                    : !xR.length && !cL.length ? sameSidesLabel(steps[steps.length - 1].math, moved) : 'Przenoszę ' + v + ' na lewo, liczby na prawo', math: moved });
            }
            if (!eq(a, ONE) && !isInt(a)) { // [EN] (1/2)x = 2 → mnożę przez 2, nie dzielę przez 1/2 (raport E, R3)
                var inv = div(ONE, a);
                steps.push({ akcja: 'odwrotność', label: 'Mnożę obie strony przez ' + fmt(inv, ctx), math: (/,/.test(fmt(a, ctx)) ? fmt(a, ctx) + ' = ' + fmt(a, {}) + ', więc mnożę przez ' + fmt(inv, {}) + '\n' : '') + v + ' = ' + fmt(b, ctx) + ' · ' + fmtParen(inv, ctx) + ' = ' + fmt(div(b, a), ctx) });
            } else if (eq(a, neg(ONE))) { // [EN] −x = 4 → x = −4, bez dzielenia przez −1
                steps.push({ akcja: 'zmieniam-znak', label: 'Zmieniam znak obu stron', math: v + ' = ' + fmt(neg(b), ctx) });
            } else if (!eq(a, ONE)) {
                var q0 = fmt(b, ctx) + '/' + fmtDen(a, ctx), q1 = fmt(div(b, a), ctx); // [EN] x = 2/3, nie x = 2/3 = 2/3
                steps.push({ akcja: 'dzielę', label: 'Dzielę obie strony przez ' + fmt(a, ctx), math: v + ' = ' + (q0 === q1 ? q1 : quotSteps(b, a, ctx, ' / ')) }); // [EN] S161: (3/7) : 3, nie 3/7 / 3
            }
            sol.push({ r: div(b, a) });
        } else {
            var zero = polyText(c, v, ctx) + ' = 0';
            var pureSquare = c.length === 3 && isZero(c[1]);
            if (!pureSquare && zero !== steps[steps.length - 1].math) {
                // [EN] zmiana znaków widoczna (S51): x + 3 − (x² − 6x + 9) = x + 3 − x² + 6x − 9 = 0, potem uporządkowane
                var nzR = Rr.filter(function (t) { return !isZero(t.c); }), moveTxt = '';
                if (nzR.length > 1) {
                    var lT = showTerms(L, ctx, true), rT = showTerms(nzR, ctx, true), opened0 = showTerms(L.concat(negTerms(nzR)), ctx, true);
                    moveTxt = lT + ' − (' + rT + ') = 0\n' + (opened0 + ' = 0' !== zero ? opened0 + ' = 0\n' : '');
                }
                steps.push({ akcja: 'wszystko-na-lewo', label: 'Przenoszę wszystko na lewą stronę', math: moveTxt + zero });
            }
            if (c.length === 3 && !pureSquare && c[2].n < 0n) { // [EN] −x² + 7x − 12 = 0 → x² − 7x + 12 = 0: do delty bez minusa przy x²
                c = c.map(neg);
                steps.push({ akcja: 'razy-minus-jeden', label: 'Mnożę obie strony przez −1', math: polyText(c, v, ctx) + ' = 0' });
            }
            if (c.length >= 4) return typ(solveHigher(c, v, steps, ctx, lhs, rhs), 'wielomian');
            solveDegree(c, v, steps, ctx, sol);
        }
        var res = finishSolutions(sol, v, lhs, rhs, steps, ctx);
        if (c.length !== 3) return res;
        typ(res, isZero(c[1]) ? 'kwadratowe-bez-b' : isZero(c[0]) ? 'kwadratowe-bez-c' : 'kwadratowe');
        return withGrouping(withVieta(res, c, v, sol, ctx), c, v, sol, ctx);
    }
    // [EN] „suma i iloczyn” z rachunkiem (S56): x₁ + x₂ = −b/a, x₁ · x₂ = c/a (a = 1), potem pary dzielników aż do pasującej;
    // fallback = stary wiersz z gotową parą, gdy pary nie da się wypisać
    function vietaMath(bCoef, sum, prod, v, ctx, fallback) {
        var bTxt = bCoef.n < 0n ? '−(' + fmt(bCoef, ctx) + ')' : '−' + fmt(bCoef, ctx);
        var num = function (z) { return z < 0n ? '−' + (-z) : String(z); }, par = function (z) { return z < 0n ? '(' + num(z) + ')' : String(z); };
        var tries = [], P = prod.n < 0n ? -prod.n : prod.n, found = false;
        var why = prod.n > 0n ? (sum.n > 0n ? 'iloczyn > 0 i suma > 0, więc obie liczby dodatnie' : 'iloczyn > 0 i suma < 0, więc obie liczby ujemne') : 'iloczyn < 0, więc liczby mają różne znaki';
        if (isInt(sum) && isInt(prod)) {
            for (var dd = 1n; dd <= 10000n && dd * dd <= P && !found && tries.length < 8; dd++) {
                if (P % dd) continue;
                var pairs = prod.n > 0n ? (sum.n > 0n ? [[dd, P / dd]] : [[-dd, -(P / dd)]]) : [[dd, -(P / dd)], [-dd, P / dd]];
                for (var k = 0; k < pairs.length && !found; k++) {
                    var x1 = pairs[k][0], x2 = pairs[k][1], sm = x1 + x2;
                    found = sm === sum.n;
                    tries.push(num(x1) + ' · ' + par(x2) + ' = ' + fmt(prod, ctx) + ', ' + num(x1) + ' + ' + par(x2) + ' = ' + num(sm) + (found ? '' : ' ≠ ' + fmt(sum, ctx)));
                    if (found) tries.push(v + '₁ = ' + num(x1 < x2 ? x1 : x2) + ', ' + v + '₂ = ' + num(x1 < x2 ? x2 : x1)); // [EN] para zapisana jako rozwiązania (S129)
                }
            }
        }
        return '⟦' + v + '₁ + ' + v + '₂⟧ = −b/a = ' + bTxt + '/1 = ' + fmt(sum, ctx) + ', ⟦' + v + '₁ · ' + v + '₂⟧ = c/a = ' + fmt(prod, ctx) + '/1 = ' + fmt(prod, ctx)
            + '\n' + (found ? (isInt(sum) && isInt(prod) && !isZero(sum) ? why + '\n' : '') + tries.join('\n') : fallback);
    }
    // [EN] drugi sposób dla x² + bx + c = 0 z całkowitymi różnymi pierwiastkami: „suma i iloczyn” (wzory Viète'a)
    function withVieta(res, c, v, sol, ctx) {
        var main = res && res.explain && res.explain.steps;
        if (!main || !eq(c[2], ONE) || isZero(c[1]) || isZero(c[0]) || sol.length !== 2) return res;
        var rs = sol.map(function (q) { return q.r; });
        if (!rs.every(function (x) { return x && isInt(x); }) || eq(rs[0], rs[1])) return res;
        rs.sort(function (p, q) { return toNum(p) - toNum(q); });
        var iCoef = main.findIndex(function (x) { return x.label === 'Odczytuję współczynniki'; });
        var iTail = main.findIndex(function (x) { return x.label === 'Sprawdzenie' || x.label === 'Odpowiedź'; });
        if (iCoef < 0 || iTail < iCoef) return res;
        var sum = neg(c[1]), prod = c[0], A = fmt(rs[0], ctx), B = fmtParen(rs[1], ctx);
        var lin = function (x) { return v + (x.n < 0n ? ' + ' + fmt(neg(x), ctx) : ' − ' + fmt(x, ctx)); };
        var vieta = [
            { akcja: 'suma-iloczyn', label: 'Szukam dwóch liczb o sumie ' + fmt(sum, ctx) + ' i iloczynie ' + fmt(prod, ctx),
                math: vietaMath(c[1], sum, prod, v, ctx, A + ' + ' + B + ' = ' + fmt(sum, ctx) + ', ' + A + ' · ' + B + ' = ' + fmt(prod, ctx)),
                formula: { id: 'wzory-viete', here: 'a = 1, b = ' + fmt(c[1], ctx) + ', c = ' + fmt(c[0], ctx) } },
            { akcja: 'postać-iloczynowa', label: 'Zapisuję postać iloczynową', math: polyText(c, v, ctx) + ' = ⟦(' + lin(rs[0]) + ')(' + lin(rs[1]) + ')⟧', formula: { id: 'postac-iloczynowa' } },
            { akcja: 'zero', label: 'Przyrównuję każdy czynnik do zera', math: lin(rs[0]) + ' = 0 lub ' + lin(rs[1]) + ' = 0\n' + v + ' = ' + fmt(rs[0], ctx) + ' lub ' + v + ' = ' + fmt(rs[1], ctx) }
        ];
        res.explain.methods = [{ label: 'Delta', steps: main }, { label: 'Suma i iloczyn', steps: main.slice(0, iCoef).concat(vieta, main.slice(iTail)) }];
        return res;
    }

    // [EN] drugi sposób, gdy przy x² stoi liczba inna niż 1, a rozwiązania są wymierne: 2x² − 7x + 3 = 2x² − 6x − x + 3 = (x − 3)(2x − 1)
    function withGrouping(res, c, v, sol, ctx) {
        var main = res && res.explain && res.explain.steps, a = c[2], b = c[1], k = c[0];
        if (!main || res.explain.methods || ctx.dec || eq(a, ONE) || a.n < 0n || isZero(b) || isZero(k) || ![a, b, k].every(isInt) || sol.length !== 2 || !sol.every(function (q) { return q.r; }) || eq(sol[0].r, sol[1].r)) return res;
        var iCoef = main.findIndex(function (x) { return x.akcja === 'współczynniki'; }), iTail = main.findIndex(function (x) { return x.akcja === 'sprawdzenie' || x.akcja === 'odpowiedź'; });
        if (iCoef < 0 || iTail < iCoef) return res;
        // liczby p i q: p + q = b, p · q = a · c, czyli p = −a · x₁, q = −a · x₂; w pierwszej parze ta, która ma z a większy wspólny dzielnik
        var big = function (x) { return gcd(a.n, x.n < 0n ? -x.n : x.n); };
        var pq = sol.map(function (q) { return neg(mul(a, q.r)); }).sort(function (x, y) { return Number(big(y) - big(x)); }), p = pq[0], q = pq[1];
        if (!isInt(p) || !isInt(q)) return res;
        var g = R(big(p)), u = [div(p, g), div(a, g)], m = div(q, u[1]); // [EN] ax² + px = gx · u(x), qx + c = m · u(x)
        var U = '(' + polyText(u, v, ctx) + ')', gx = polyText([ZERO, g], v, ctx), second = [m, g], ac = mul(a, k);
        var t = function (x) { var e = {}; e[v] = 1; return showTerms([{ c: x.n < 0n ? neg(x) : x, e: e }], ctx); }, sg = function (x) { return x.n < 0n ? ' − ' : ' + '; };
        var sq2 = polyText([ZERO, ZERO, a], v, ctx), tail = sg(k) + fmt(k.n < 0n ? neg(k) : k, ctx), mAbs = m.n < 0n ? neg(m) : m;
        var zeros = [u, second].map(function (f) { return polyText(f, v, ctx) + ' = 0'; }), xs = [u, second].map(function (f) { return v + ' = ' + fmt(neg(div(f[0], f[1])), ctx); });
        var V2 = '(' + polyText(second, v, ctx) + ')', poly = polyText(c, v, ctx) + ' = 0';
        var how = [
            { akcja: 'szukam-pary', par: { b: fmt(b, ctx), ac: fmt(ac, ctx) }, label: 'Szukam dwóch liczb o sumie ' + fmt(b, ctx) + ' i iloczynie ' + fmt(ac, ctx), formula: { id: 'grupowanie-wyrazow' },
                math: 'a · c = ' + fmt(a, ctx) + ' · ' + fmtParen(k, ctx) + ' = ' + fmt(ac, ctx) + '\n' + fmt(p, ctx) + ' + ' + fmtParen(q, ctx) + ' = ' + fmt(b, ctx) + '\n' + fmt(p, ctx) + ' · ' + fmtParen(q, ctx) + ' = ' + fmt(ac, ctx) },
            { akcja: 'rozbijam-środek', label: 'Rozbijam wyraz ' + polyText([ZERO, b], v, ctx) + ' na dwa', formula: { id: 'wyrazy-podobne' }, przed: sq2 + sg(b) + '⦃' + t(b) + '⦄' + tail + ' = 0',
                math: sq2 + sg(p) + '⦃' + t(p) + '⦄' + sg(q) + '⦃' + t(q) + '⦄' + tail + ' = 0' },
            { akcja: 'wyłączam-z-par', label: 'Wyłączam wspólny czynnik z każdej pary', formula: { id: 'grupowanie-wyrazow' },
                math: '(' + sq2 + sg(p) + t(p) + ') + (' + polyText([k, q], v, ctx) + ') = 0\n' + gx + U + sg(m) + (eq(mAbs, ONE) ? '' : fmt(mAbs, ctx)) + U + ' = 0' },
            { akcja: 'wspólny-nawias', label: 'Wyłączam wspólny nawias', formula: { id: 'wylaczanie-przed-nawias' }, przed: gx + '⦃' + U + '⦄' + sg(m) + (eq(mAbs, ONE) ? '' : fmt(mAbs, ctx)) + '⦃' + U + '⦄ = 0', math: '⦃' + U + '⦄' + V2 + ' = 0' },
            { akcja: 'zero', label: 'Przyrównuję każdy czynnik do zera', math: zeros.join(' lub ') + '\n' + xs.join(' lub ') }
        ];
        if (main[iCoef - 1] && main[iCoef - 1].math !== poly && !/ = 0$/.test(main[iCoef - 1].math)) return res;
        res.explain.methods = [{ label: 'Delta', steps: main }, { label: 'Grupowanie', steps: main.slice(0, iCoef).concat(how, main.slice(iTail)) }];
        return res;
    }

    // ── Nierówności (plan „jak Photomath”, pkt 1): liniowe i kwadratowe ──
    var FLIP = { '<': '>', '>': '<', '≤': '≥', '≥': '≤' };
    function strict(rel) { return rel === '<' || rel === '>'; }
    // [EN] zbiór: lista przedziałów {lo, hi, loIn, hiIn} (null = ∞) i opis tekstowy jak w szkole: (2, +∞), ⟨−2, 2⟩, ℝ, ∅
    function setText(parts, txt) {
        if (!parts.length) return '∅';
        return parts.map(function (p) {
            if (p.point) return '{' + txt(p.lo) + '}';
            if (p.lo === null && p.hi === null) return p.minus ? 'ℝ \\ {' + txt(p.minus) + '}' : 'ℝ';
            return (p.lo === null ? '(−∞' : (p.loIn ? '⟨' : '(') + txt(p.lo)) + ', ' + (p.hi === null ? '+∞)' : txt(p.hi) + (p.hiIn ? '⟩' : ')'));
        }).join(' ∪ ');
    }
    /** wynik nierówności z jej zbiorem (układy przecinają zbiory, nie tekst) @param {any} res @param {string} v @param {any[]} parts */
    function withSet(res, v, parts) { res.set = { v: v, parts: parts }; return res; }
    /** część wspólna dwóch zbiorów w postaci parts (przedziały, punkty, ℝ \ {a}); wynik: przedziały i punkty */
    function intersectSets(A, B) {
        var spans = function (P) { // [EN] [lo, loIn, hi, hiIn]; null = nieskończoność
            var out = [];
            P.forEach(function (p) {
                if (p.point) out.push([p.lo, true, p.lo, true]);
                else if (p.minus) { out.push([null, false, p.minus, false]); out.push([p.minus, false, null, false]); }
                else out.push([p.lo, !!p.loIn, p.hi, !!p.hiIn]);
            });
            return out;
        };
        var res = [];
        spans(A).forEach(function (a) {
            spans(B).forEach(function (b) {
                var lo = a[0], loIn = a[1], hi = a[2], hiIn = a[3];
                if (b[0] && (!lo || b[0].value > lo.value + 1e-12)) { lo = b[0]; loIn = b[1]; } else if (b[0] && lo && Math.abs(b[0].value - lo.value) < 1e-12) loIn = loIn && b[1];
                if (b[2] && (!hi || b[2].value < hi.value - 1e-12)) { hi = b[2]; hiIn = b[3]; } else if (b[2] && hi && Math.abs(b[2].value - hi.value) < 1e-12) hiIn = hiIn && b[3];
                if (lo && hi && (lo.value > hi.value + 1e-12 || (Math.abs(lo.value - hi.value) < 1e-12 && !(loIn && hiIn)))) return;
                res.push(lo && hi && Math.abs(lo.value - hi.value) < 1e-12 ? { point: true, lo: lo } : { lo: lo, loIn: loIn, hi: hi, hiIn: hiIn });
            });
        });
        return res.sort(function (p, q) { return (p.lo ? p.lo.value : -Infinity) - (q.lo ? q.lo.value : -Infinity); });
    }
    function inSet(parts, x) {
        return parts.some(function (p) {
            if (p.point) return Math.abs(x - p.lo.value) < 1e-12;
            if (p.minus) return Math.abs(x - p.minus.value) > 1e-12;
            var okLo = p.lo === null || x > p.lo.value || (p.loIn && Math.abs(x - p.lo.value) < 1e-12);
            var okHi = p.hi === null || x < p.hi.value || (p.hiIn && Math.abs(x - p.hi.value) < 1e-12);
            return okLo && okHi;
        });
    }
    function holds(val, rel) { return rel === '<' ? val < 0 : rel === '>' ? val > 0 : rel === '≤' ? val <= 1e-12 : val >= -1e-12; }
    // [EN] |A| < c → −c < A < c;  |A| > c → A < −c lub A > c (A liniowe)
    function absInequality(lhs, rel, rhs, ctx, steps) {
        if (hasVars(rhs) || hasKind(lhs.a, 'abs')) throw new NotSupported();
        var c = evalExact(rhs, {}), A = plain(lhs.a, ctx), t = collect(termsOf(lhs.a)), v = firstVar(lhs.a), p = ZERO, q = ZERO;
        t.forEach(function (x) { var ks = Object.keys(x.e); if (!ks.length) q = x.c; else if (ks.length === 1 && x.e[ks[0]] === 1) p = x.c; else throw new NotSupported(); });
        if (isZero(p)) throw new NotSupported();
        var at = function (k) { var r = div(sub(k, q), p); return { text: fmt(r, ctx), value: toNum(r), r: r }; }; // [EN] A = k → x
        var less = rel === '<' || rel === '≤', closed = !strict(rel), parts;
        var finish = function (pre) {
            var probe = [-1000, 1000, 0];
            parts.forEach(function (pp) { [pp.lo, pp.hi, pp.minus].forEach(function (e) { if (e) probe.push(e.value, e.value - 0.5, e.value + 0.5, e.value - 1e-4, e.value + 1e-4); }); });
            probe.forEach(function (x) { // [EN] bezpiecznik
                var val = Math.abs(toNum(p) * x + toNum(q)) - toNum(c);
                if (holds(val, rel) !== inSet(parts, x)) throw new NotSupported();
            });
            var text = v + ' ∈ ' + setText(parts, function (e) { return e.text; });
            steps.push({ akcja: 'odpowiedź', label: 'Odpowiedź', math: (pre ? pre + '\n' : '') + text });
            return withSet(done('Nierówność', text, null, steps), v, parts);
        };
        if (c.n < 0n || (isZero(c) && (rel === '<' || rel === '≥'))) { // [EN] |A| zawsze ≥ 0
            steps.push({ akcja: 'moduł-nieujemny', label: 'Wartość bezwzględna nie jest ujemna', math: '|' + A + '| ≥ 0' });
            parts = less ? [] : [{ lo: null, hi: null }];
            return finish('');
        }
        if (isZero(c)) { // |A| ≤ 0 → A = 0;  |A| > 0 → A ≠ 0
            var z = at(ZERO);
            steps.push({ akcja: 'moduł-zero', label: rel === '≤' ? 'Wartość bezwzględna jest zerem tylko dla zera' : 'Wartość bezwzględna jest dodatnia poza zerem', math: A + (rel === '≤' ? ' = 0' : ' ≠ 0') });
            parts = rel === '≤' ? [{ point: true, lo: z }] : [{ lo: null, hi: null, minus: z }];
            return finish('');
        }
        var e1 = at(neg(c)), e2 = at(c), lo = e1.value < e2.value ? e1 : e2, hi = lo === e1 ? e2 : e1;
        if (less) {
            steps.push({ akcja: 'podwójna-nierówność', label: 'Zamieniam na podwójną nierówność', math: '⟦' + fmt(neg(c), ctx) + '⟧ ' + rel + ' ' + A + ' ' + rel + ' ⟦' + fmt(c, ctx) + '⟧', formula: absFormula(A, c, ctx) });
            var dbl = []; // [EN] −3 + 2 < x − 2 + 2 < 3 + 2 → −1 < x < 5: to samo działanie na trzech częściach (S151)
            if (p.n > 0n && isInt(p) && !isZero(q)) {
                var sh = function (x) { return fmt(x, ctx) + (q.n > 0n ? ' − ' + fmt(q, ctx) : ' + ' + fmt(neg(q), ctx)); }, px = polyText([ZERO, p], v, ctx);
                dbl.push(sh(neg(c)) + ' ' + rel + ' ' + px + ' ' + rel + ' ' + sh(c));
                if (!eq(p, ONE)) dbl.push(fmt(sub(neg(c), q), ctx) + ' ' + rel + ' ' + px + ' ' + rel + ' ' + fmt(sub(c, q), ctx));
            }
            steps.push({ akcja: 'podwójna-rozwiązuję', label: 'Rozwiązuję podwójną nierówność', math: dbl.concat([lo.text + ' ' + rel + ' ' + v + ' ' + rel + ' ' + hi.text]).join('\n') });
            parts = [{ lo: lo, hi: hi, loIn: closed, hiIn: closed }];
        } else {
            var lessRel = closed ? '≤' : '<';
            steps.push({ akcja: 'dwa-przypadki', label: 'Rozbijam na dwa przypadki', math: A + ' ' + lessRel + ' ⟦' + fmt(neg(c), ctx) + '⟧ lub ' + A + ' ' + rel + ' ⟦' + fmt(c, ctx) + '⟧', formula: absFormula(A, c, ctx) });
            steps.push({ akcja: 'oba-przypadki', label: 'Rozwiązuję oba przypadki', math: v + ' ' + lessRel + ' ' + lo.text + ' lub ' + v + ' ' + rel + ' ' + hi.text });
            parts = [{ lo: null, hi: lo, hiIn: closed }, { lo: hi, hi: null, loIn: closed }];
        }
        return finish('');
    }
    // [EN] nierówność wielomianowa: rozkład na czynniki, miejsca zerowe z krotnością, wężyk od prawej (znak a),
    // przy krotności parzystej wężyk się odbija; zwraca przedziały do odpowiedzi
    // [EN] (x − 1)²(x + 2): lista czynników {c (unormowane), n} albo null, gdy to nie iloczyn wielomianów stopnia ≤ 2
    function productFactors(ast, v) {
        var items = [], walk = function (n) { if (n.k === 'mul') { walk(n.a); walk(n.b); } else if (n.k === 'neg') walk(n.a); else items.push(n); }; // [EN] −2(x − 1)…: minus to stała
        walk(ast);
        if (items.length < 2) return null;
        var out = [];
        for (var i = 0; i < items.length; i++) {
            var n = items[i], k = 1;
            if (n.k === 'pow' && n.b.k === 'num' && isInt(n.b.v) && n.b.v.n > 0n) { k = Number(n.b.v.n); n = n.a; }
            var cc = coefs(collect(termsOf(n)), v);
            if (cc.length < 2) { if (cc.length === 1) continue; return null; } // [EN] stała przed iloczynem nie zmienia miejsc zerowych
            if (cc.length > 3) return null;
            var lc = cc[cc.length - 1];
            out.push({ c: cc.map(function (x) { return div(x, lc); }), n: k });
        }
        return out.length ? { factors: out } : null;
    }
    function snakeInequality(c, v, rel, steps, ctx, moved, given, excl) {
        excl = excl || []; // [EN] miejsca zerowe mianownika: zawsze poza odpowiedzią (dziedzina)
        var isEx = function (q) { return excl.some(function (e) { return eq(e, q.r); }); };
        if (moved && !given) steps.push({ akcja: 'wszystko-na-lewo', label: 'Przenoszę wszystko na lewą stronę', math: polyText(c, v, ctx) + ' ' + rel + ' 0' });
        var sf = given || schoolFactor(c, v, ctx);
        if (!sf) throw new NotSupported();
        (sf.steps || []).forEach(function (st) { steps.push(st); });
        var roots = [], always = [];
        sf.factors.forEach(function (f) {
            if (f.c.length === 2) { roots.push({ r: neg(f.c[0]), n: f.n }); return; }
            // [EN] czynnik kwadratowy bez miejsc zerowych (Δ < 0) ma stały znak — nie zmienia wężyka
            if (f.c.length === 3 && sub(mul(f.c[1], f.c[1]), mul(R(4n), mul(f.c[2], f.c[0]))).n < 0n) { always.push(f); return; }
            throw new NotSupported(); // shortcut: czynnik kwadratowy z niewymiernymi miejscami zerowymi, dopisać, gdy ktoś poda takie zadanie
        });
        if (!roots.length) throw new NotSupported();
        roots.sort(function (a, b) { return toNum(a.r) - toNum(b.r); });
        var rootTxt = function (q) { return v + ' = ' + fmt(q.r, ctx) + (q.n === 2 ? ' (podwójne)' : q.n === 3 ? ' (potrójne)' : q.n > 3 ? ' (krotność ' + q.n + ')' : '') + (isEx(q) ? ' (z mianownika, ∉ D)' : ''); };
        var alwaysTxt = always.map(function (f) { return polyText(f.c, v, ctx) + ' > 0 dla każdego ' + v; });
        steps.push({ akcja: 'miejsca-zerowe', label: 'Wyznaczam miejsca zerowe', math: roots.map(rootTxt).join(',  ') + (alwaysTxt.length ? '\n' + alwaysTxt.join('\n') : '') });
        // [EN] znak w każdym przedziale (punkt próbny), zapis jak siatka znaków
        var val = function (x) { return c.reduce(function (acc, k, i) { return acc + toNum(k) * Math.pow(x, i); }, 0); };
        var xs = roots.map(function (q) { return toNum(q.r); }), cells = [];
        for (var i = 0; i <= roots.length; i++) {
            var lo = i ? roots[i - 1] : null, hi = i < roots.length ? roots[i] : null;
            var probe = lo === null ? xs[0] - 1 : hi === null ? xs[xs.length - 1] + 1 : (xs[i - 1] + xs[i]) / 2;
            cells.push({ lo: lo, hi: hi, sign: val(probe) > 0 ? 1 : -1 });
        }
        var lead = c[c.length - 1], iv = function (cl) { return (cl.lo === null ? '(−∞' : '(' + fmt(cl.lo.r, ctx)) + ', ' + (cl.hi === null ? '+∞)' : fmt(cl.hi.r, ctx) + ')'); };
        var wn = v.length > 1 || v === 'a' || v === 'k' ? 'x' : v; // [EN] miejsca zerowe nazwane jak we wzorze: x₁, x₂…, a krotność k₁
        steps.push({ akcja: 'wężyk', label: 'Rysuję wężyk i odczytuję znaki',
            math: 'a = ' + fmt(lead, ctx) + (lead.n > 0n ? ' > 0' : ' < 0') + '\n' + cells.map(function (cl) { return iv(cl) + ': ' + (cl.sign > 0 ? '+' : '−'); }).join(',  '),
            formula: { id: 'wezyk', here: ['a = ' + fmt(lead, ctx)].concat(roots.map(function (q, i) { return wn + sub_(i + 1) + ' = ' + fmt(q.r, ctx) + (q.n > 1 ? ', k' + sub_(i + 1) + ' = ' + q.n : ''); })).join(', ') },
            snake: { up: lead.n > 0n, roots: roots.map(function (q) { return { text: fmt(q.r, ctx), value: toNum(q.r), n: q.n }; }) } });
        // [EN] przedziały spełniające nierówność; przy ≤, ≥ końce domknięte, odosobnione miejsca zerowe jako punkty
        var want = rel === '>' || rel === '≥' ? 1 : -1, closed = !strict(rel), parts = [];
        var E = function (q) { return q ? { text: fmt(q.r, ctx), value: toNum(q.r) } : null; };
        var inc = function (q) { return closed && !!q && !isEx(q); };
        cells.forEach(function (cl) {
            if (cl.sign !== want) return;
            var prev = parts[parts.length - 1];
            if (prev && inc(cl.lo) && prev.hi && prev.hi.value === toNum(cl.lo.r)) { prev.hi = E(cl.hi); prev.hiIn = inc(cl.hi); return; }
            parts.push({ lo: E(cl.lo), hi: E(cl.hi), loIn: inc(cl.lo), hiIn: inc(cl.hi) });
        });
        if (closed) roots.forEach(function (q) { // [EN] miejsce zerowe spełnia ≤/≥, nawet gdy obok znak się nie zgadza
            var x = toNum(q.r);
            if (!isEx(q) && !inSet(parts, x)) parts.push({ point: true, lo: E(q) });
        });
        parts.sort(function (a, b) { return (a.lo ? a.lo.value : -Infinity) - (b.lo ? b.lo.value : -Infinity); });
        return parts;
    }
    function polyMulCoefs(a, b) {
        var out = [];
        for (var i = 0; i < a.length; i++) for (var j = 0; j < b.length; j++) out[i + j] = add(out[i + j] || ZERO, mul(a[i], b[j]));
        return out;
    }
    // [EN] czynniki wielomianu stopnia ≤ 2 do wężyka: liniowy wprost, kwadratowy rozkładem szkolnym albo stałym znakiem (Δ < 0)
    function smallFactors(cc, v, ctx, steps) {
        while (cc.length > 1 && isZero(cc[cc.length - 1])) cc.pop();
        if (cc.length === 1) return [];
        var lc = cc[cc.length - 1];
        if (cc.length === 2) return [{ c: cc.map(function (x) { return div(x, lc); }), n: 1 }];
        if (cc.length === 3) {
            var d = sub(mul(cc[1], cc[1]), mul(R(4n), mul(cc[2], cc[0])));
            if (d.n < 0n) return [{ c: cc.map(function (x) { return div(x, lc); }), n: 1 }];
            var sf = schoolFactor(cc, v, ctx);
            if (!sf) throw new NotSupported();
            sf.steps.forEach(function (st) { steps.push(st); });
            return sf.factors;
        }
        throw new NotSupported(); // shortcut: licznik i mianownik do stopnia 2, rozszerzyć, gdy zadania będą wyższe
    }
    // [EN] nierówność wymierna f/g ⋛ c (szkoła): dziedzina, wszystko na lewą, wspólny mianownik,
    // iloraz → iloczyn (ten sam znak), wężyk; miejsca zerowe mianownika zawsze odpadają
    function rationalInequality(lhs, rel, rhs, ctx, steps) {
        if (lhs.k !== 'div' || hasVars(rhs) || !hasVars(lhs.b)) throw new NotSupported();
        var v = firstVar(lhs), N = coefs(collect(termsOf(lhs.a)), v), D = coefs(collect(termsOf(lhs.b)), v), k = evalExact(rhs, {});
        if (N.length > 3 || D.length > 3) throw new NotSupported();
        var nT = plain(lhs.a, ctx), dT = plain(lhs.b, ctx), par = function (t) { return /[+−]/.test(t.replace(/^−/, '')) ? '(' + t + ')' : t; };
        var dSteps = [], dF = smallFactors(D.slice(), v, ctx, dSteps), bad = [];
        dF.forEach(function (f) { if (f.c.length === 2) bad.push(neg(f.c[0])); else if (f.c.length === 3 && sub(mul(f.c[1], f.c[1]), mul(R(4n), mul(f.c[2], f.c[0]))).n >= 0n) throw new NotSupported(); });
        bad.sort(function (a, b) { return toNum(a) - toNum(b); });
        var badT = bad.map(function (r) { return v + ' ≠ ' + fmt(r, ctx); }).join(',  ');
        steps.push({ akcja: 'dziedzina', label: 'Wyznaczam dziedzinę', math: (dT + ' ≠ 0' === badT ? '' : dT + ' ≠ 0' + (bad.length ? '\n' : '')) + (bad.length ? badT + '\nD = ℝ \\ {' + bad.map(function (r) { return fmt(r, ctx); }).join(', ') + '}' : '') });
        var top = N, topT = nT;
        if (!isZero(k)) { // [EN] f/g − k ⋛ 0 → (f − k·g)/g ⋛ 0
            top = N.slice(); D.forEach(function (x, i) { top[i] = sub(top[i] || ZERO, mul(k, x)); });
            while (top.length > 1 && isZero(top[top.length - 1])) top.pop();
            topT = polyText(top, v, ctx);
            var kT = fmtParen(k, ctx);
            steps.push({ akcja: 'wszystko-na-lewo', label: 'Przenoszę wszystko na lewą stronę', math: show(lhs, ctx) + ' − ' + kT + ' ' + rel + ' 0' });
            steps.push({ akcja: 'wspólny-mianownik', label: 'Sprowadzam do wspólnego mianownika', formula: { id: 'wspolny-mianownik' }, math: '(' + nT + ' − ' + (eq(k, ONE) ? '' : kT + (/^[a-z]$/.test(dT) ? '' : ' · ')) + par(dT) + ')/' + par(dT) + ' ' + rel + ' 0\n' + par(topT) + '/' + par(dT) + ' ' + rel + ' 0' });
        }
        var prod = polyMulCoefs(top, D);
        steps.push({ akcja: 'iloraz-iloczyn', label: 'Zamieniam iloraz na iloczyn', math: par(topT) + par(dT) + ' ' + rel + ' 0', formula: { id: 'iloraz-iloczyn' } });
        var nF = smallFactors(top.slice(), v, ctx, steps);
        // [EN] ten sam czynnik w liczniku i mianowniku zostaje jako potęga (wężyk się odbija), ale i tak odpada z dziedziny
        var all = [];
        nF.concat(dF.map(function (f) { return { c: f.c, n: f.n }; })).forEach(function (f) {
            var same = all.filter(function (g) { return g.c.length === f.c.length && g.c.every(function (x, i) { return eq(x, f.c[i]); }); })[0];
            if (same) same.n += f.n; else all.push({ c: f.c, n: f.n });
        });
        var parts = snakeInequality(prod, v, rel, steps, ctx, false, { factors: all }, bad);
        return { parts: parts, v: v, N: top, D: D };
    }
    // ── nierówność wykładnicza: aᴬ ⋚ c, obie strony jako potęgi g > 1, więc znak zostaje (2026-12-07) ──
    function expInequality(lhs, rel, rhs, ctx, steps) {
        var isPow = function (n) { return n.k === 'pow' && !hasVars(n.a) && n.a.k !== 'const' && hasVars(n.b); }; // [EN] 2^x, (1/2)^x
        if (!isPow(lhs) && isPow(rhs)) return solveInequality(rhs, FLIP[rel], lhs);
        if (!isPow(lhs) || hasVars(rhs)) throw new NotSupported();
        var base = evalExact(lhs.a, {}), c = evalExact(rhs, {}), g = smallestBase(base);
        if (!g) throw new NotSupported();
        var names = {}, v; (function walk(n) { if (n.k === 'var') names[n.v] = 1; if (n.a) walk(n.a); if (n.b) walk(n.b); })(lhs.b);
        v = Object.keys(names)[0];
        var E = linearIn(lhs.b, v), kb = powerOf(base, g), gs = g.toString();
        if (kb === null) throw new NotSupported();
        var pw = function (e) { return /^\d+$/.test(e) ? gs + sup(e) : /^[a-z]$/.test(e) ? gs + '^' + e : gs + '^(' + e.replace(/^-/, '−') + ')'; };
        var expT = showTerms(collect(E.map(function (q) { return { c: mul(q.c, R(BigInt(kb))), e: q.e }; })), ctx);
        if (c.n <= 0n) { // [EN] potęga zawsze dodatnia
            var all = rel === '>' || rel === '≥';
            steps.push({ akcja: 'potęga-dodatnia', label: 'Potęga jest zawsze dodatnia', math: show(lhs, ctx) + ' > 0 ≥ ' + fmt(c, ctx), formula: { id: 'potega-dodatnia' } });
            var tx = all ? v + ' ∈ ℝ' : 'Brak rozwiązań';
            steps.push({ akcja: 'odpowiedź', label: 'Odpowiedź', math: tx });
            return done('Nierówność', tx, null, steps);
        }
        var kc = powerOf(c, g);
        if (kc === null) throw new NotSupported(); // shortcut: 2^x > 5 wymaga logarytmu, dopisać razem z log₂ w nierównościach
        var rows = [];
        if (kb !== 1) rows.push(show(lhs, ctx) + ' = ' + pw(expT));
        if (!(kc === 1 && eq(c, R(g)))) rows.push(fmt(c, ctx) + ' = ' + pw(String(kc)));
        rows.push(pw(expT) + ' ' + rel + ' ' + pw(String(kc)));
        steps.push({ akcja: 'ta-sama-podstawa', label: 'Zapisuję obie strony jako potęgi ' + gs, math: rows.join('\n') });
        var inner = expT + ' ' + rel + ' ' + String(kc).replace(/^-/, '−');
        steps.push({ akcja: 'wykładniki', label: 'Porównuję wykładniki', math: 'podstawa ' + gs + ' > 1, więc znak zostaje\n' + inner, formula: { id: 'rownosc-poteg', here: 'a = ' + gs } });
        var pr = parseEquationParts(inner.replace(/−/g, '-'), {}), r = solveInequality(pr.lhs, pr.rel, pr.rhs);
        if (!r.explain) throw new NotSupported();
        steps = steps.concat(r.explain.steps.filter(function (st, i) { return i && st.label !== 'Odpowiedź'; }));
        steps.push({ akcja: 'odpowiedź', label: 'Odpowiedź', math: r.text });
        return done('Nierówność', r.text, null, steps);
    }

    function solveInequality(lhs, rel, rhs) {
        var ctx = { dec: hasDecimal(lhs) || hasDecimal(rhs) };
        if (rhs.k === 'abs' && lhs.k !== 'abs') return solveInequality(rhs, FLIP[rel], lhs); // [EN] 3 > |x − 2| → |x − 2| < 3
        var steps = [{ akcja: 'zadanie', label: 'Nierówność', math: show(lhs, ctx) + ' ' + rel + ' ' + show(rhs, ctx) }];
        if (lhs.k === 'abs') return typDrogi(absInequality(lhs, rel, rhs, ctx, steps), 'nierówność-moduł');
        if (hasExpLog(lhs) || hasExpLog(rhs)) return typDrogi(expInequality(lhs, rel, rhs, ctx, steps), 'nierówność-wykładnicza');
        if (lhs.k === 'div' && hasVars(lhs.b)) { // [EN] zmienna w mianowniku: nierówność wymierna
            var ri = rationalInequality(lhs, rel, rhs, ctx, steps);
            var rText = ri.v + ' ∈ ' + setText(ri.parts, function (e) { return e.text; });
            var rv = function (x) { var n0 = ri.N.reduce(function (a, k2, i) { return a + toNum(k2) * Math.pow(x, i); }, 0), d0 = ri.D.reduce(function (a, k2, i) { return a + toNum(k2) * Math.pow(x, i); }, 0); return d0 === 0 ? NaN : n0 / d0; };
            var cutsR = [0]; ri.parts.forEach(function (pp) { [pp.lo, pp.hi].forEach(function (e2) { if (e2) cutsR.push(e2.value); }); });
            [-1000, 1000].concat(cutsR.reduce(function (acc, c2) { return acc.concat([c2 - 0.5, c2 + 0.5, c2 - 1e-4, c2 + 1e-4]); }, [])).forEach(function (x) { // [EN] bezpiecznik
                var y = rv(x); if (isFinite(y) && holds(y, rel) !== inSet(ri.parts, x)) throw new NotSupported();
            });
            steps.push({ akcja: 'odpowiedź', label: 'Odpowiedź', math: rText });
            return withSet(typ(done('Nierówność', rText, null, steps), 'nierówność-wymierna'), ri.v, ri.parts);
        }
        var rawL = termsOf(lhs), rawR = termsOf(rhs), L = collect(rawL), Rr = collect(rawR);
        var diff = collect(rawL.concat(negTerms(rawR))), vars = varsOf(diff);
        var parts, v = vars.indexOf('x') >= 0 ? 'x' : vars[0];
        var answer = function (pre) {
            var txt = function (e) { return e.text; };
            var text = v + ' ∈ ' + setText(parts, txt);
            // [EN] bezpiecznik: każdy punkt próbny musi spełniać nierówność dokładnie wtedy, gdy należy do zbioru
            var c0 = v ? coefs(diff, v) : [diff.length ? diff[0].c : ZERO];
            var cuts = [0];
            parts.forEach(function (p) { [p.lo, p.hi, p.minus].forEach(function (e) { if (e) cuts.push(e.value); }); });
            var probe = [-1000, 1000];
            cuts.forEach(function (c) { probe.push(c, c - 0.5, c + 0.5, c - 1e-4, c + 1e-4); });
            probe.forEach(function (x) {
                var val = c0.reduce(function (acc, k, i) { return acc + toNum(k) * Math.pow(x, i); }, 0);
                if (holds(val, rel) !== inSet(parts, x)) throw new NotSupported();
            });
            steps.push({ akcja: 'odpowiedź', label: 'Odpowiedź', math: (pre ? pre + '\n' : '') + text });
            return withSet(typ(done('Nierówność', text, null, steps), !c0[2] ? 'nierówność-liniowa' : c0.length === 3 ? 'nierówność-kwadratowa' : 'nierówność-wielomianowa'), v, parts);
        };
        if (!vars.length) { // [EN] x + 1 > x: zmienna znika, zostaje zdanie prawdziwe albo fałszywe
            var k = diff.length ? diff[0].c : ZERO, truth = holds(toNum(k), rel);
            steps.push({ akcja: 'zdanie', par: { zawsze: truth }, label: truth ? 'Zmienna się skróciła, a zostało zdanie prawdziwe' : 'Zmienna się skróciła, a zostało zdanie fałszywe', math: fmt(k, ctx) + ' ' + rel + ' 0' });
            v = varsOf(collect(rawL)).concat(varsOf(collect(rawR)))[0] || 'x';
            parts = truth ? [{ lo: null, hi: null }] : [];
            return answer('');
        }
        if (vars.length > 1) throw new NotSupported();
        var c = coefs(diff, v);
        if (c.length === 2) {
            var a = c[1], b = neg(c[0]);
            var hasV = function (t) { return !!t.e[v]; };
            var xR = Rr.filter(hasV), cL = L.filter(function (t) { return !hasV(t); });
            var moved = polyText([ZERO, a], v, ctx) + ' ' + rel + ' ' + fmt(b, ctx);
            if (xR.length || cL.length) {
                var xs = L.filter(hasV).concat(negTerms(xR)), cs = Rr.filter(function (t) { return !hasV(t); }).concat(negTerms(cL));
                var shift = (xs.length ? showTerms(xs, ctx, true) : '0') + ' ' + rel + ' ' + (cs.length ? showTerms(cs, ctx, true) : '0');
                if (shift !== moved) {
                    steps.push({ akcja: 'przenoszę', label: xR.length && cL.length ? 'Przenoszę ' + v + ' na lewo, liczby na prawo' : xR.length ? 'Przenoszę ' + v + ' na lewo' : 'Przenoszę liczby na prawo', math: shift });
                    steps.push({ akcja: 'redukuję', label: 'Redukuję wyrazy podobne', math: moved });
                } else steps.push({ akcja: 'przenoszę', label: 'Przenoszę ' + v + ' na lewo, liczby na prawo', math: moved });
            }
            var r = div(b, a), relX = a.n < 0n ? FLIP[rel] : rel;
            if (a.n < 0n) steps.push({ akcja: 'odwracam-znak', par: { przez: fmt(a, ctx), źle: v + ' ' + rel + ' ' + fmt(r, ctx), dobrze: v + ' ' + relX + ' ' + fmt(r, ctx) }, label: 'Dzielę przez ' + fmt(a, ctx) + ' i odwracam znak', math: v + ' ' + relX + ' ⟦' + fmt(b, ctx) + '/' + fmtDen(a, ctx) + '⟧ = ' + fmt(r, ctx), formula: { id: 'odwracanie-znaku' } });
            else if (!eq(a, ONE)) { // [EN] 2x ≥ 3 → x ≥ 3/2, bez „= 3/2” drugi raz
                var qRaw = fmt(b, ctx) + '/' + fmtDen(a, ctx);
                steps.push({ akcja: 'dzielę', label: 'Dzielę obie strony przez ' + fmt(a, ctx), math: v + ' ' + relX + ' ' + qRaw + (qRaw === fmt(r, ctx) ? '' : ' = ' + fmt(r, ctx)) });
            }
            var end = { text: fmt(r, ctx), value: toNum(r) };
            parts = relX === '<' || relX === '≤' ? [{ lo: null, hi: end, hiIn: !strict(relX) }] : [{ lo: end, hi: null, loIn: !strict(relX) }];
            return answer(v + ' ' + relX + ' ' + end.text);
        }
        if (c.length >= 4) { // [EN] stopień ≥ 3: rozkład szkolny i wężyk (siatka znaków), jak w szkole (paczka B sposobów)
            // [EN] postać już rozłożona po lewej i 0 po prawej: miejsca zerowe od razu, bez wymnażania i Hornera
            var given = !rawR.some(function (t) { return !isZero(t.c); }) ? productFactors(lhs, v) : null;
            parts = snakeInequality(c, v, rel, steps, ctx, L.length !== diff.length || Rr.length > 0, given);
            return answer('');
        }
        if (c.length !== 3) throw new NotSupported();
        if (L.length !== diff.length || Rr.length) steps.push({ akcja: 'wszystko-na-lewo', label: 'Przenoszę wszystko na lewą stronę', math: polyText(c, v, ctx) + ' ' + rel + ' 0' });
        var seek = { akcja: 'szukam-zer', label: 'Szukam miejsc zerowych', math: polyText(c, v, ctx) + ' = 0' };
        steps.push(seek);
        var sol = [], mark = steps.length;
        solveQuadratic(c, v, steps, ctx, sol);
        steps.slice(mark).forEach(function (st) { // [EN] w nierówności „brak rozwiązań” równania znaczy tylko: parabola nie przecina osi
            if (/^Delta ujemna/.test(st.label)) { st.akcja = 'brak-zer'; st.label = 'Brak miejsc zerowych'; st.math = 'Δ < 0'; }
            else if (/^Kwadrat nie może być ujemny/.test(st.label)) { st.akcja = 'brak-zer'; st.label = 'Brak miejsc zerowych'; st.math = polyText(c, v, ctx) + ' ≠ 0'; }
        });
        var roots = sol.map(function (q) { return q.r ? { text: fmt(q.r, ctx), value: toNum(q.r) } : { text: q.text, value: q.value }; })
            .sort(function (p, q) { return p.value - q.value; })
            .filter(function (q, i, all) { return !i || Math.abs(q.value - all[i - 1].value) > 1e-12; });
        var up = c[2].n > 0n, wantNeg = (rel === '<' || rel === '≤') === up; // [EN] „ujemne przy ramionach w górę” = między pierwiastkami
        var closed = !strict(rel);
        // [EN] dymek (wzór x₁ < x < x₂) tylko przy dwóch miejscach zerowych; x₁, x₂ w kolejności z kroku ze wzorami, nie posortowane
        var named = sol.map(function (q) { return q.r ? fmt(q.r, ctx) : q.text; });
        var sign = { akcja: 'znak-paraboli', label: 'Odczytuję znak z paraboli', math: 'a = ' + fmt(c[2], ctx) + (up ? ' > 0' : ' < 0'), parabola: { up: up, between: wantNeg, roots: roots.length } };
        if (roots.length === 2 && named.length === 2) {
            var rn = v.length > 1 || /[abc]/.test(v) ? 'x' : v; // [EN] a, b, c to we wzorze współczynniki
            sign.math = 'a = ⟦' + fmt(c[2], ctx) + '⟧' + (up ? ' > 0' : ' < 0');
            sign.formula = { id: 'nierownosc-kwadratowa', here: rn + '₁ = ' + named[0] + ', ' + rn + '₂ = ' + named[1] + ', a = ' + fmt(c[2], ctx) };
        } else sign.formula = { id: 'znak-trojmianu', here: 'a = ' + fmt(c[2], ctx) }; // [EN] Δ ≤ 0: znak wszędzie jak a, bez x₁ < x < x₂
        seek.formula = { id: sign.formula.id, here: sign.formula.here }; seek.math = '⟦' + polyText(c, v, ctx) + '⟧ = 0';
        steps.push(sign);
        if (roots.length === 2) {
            parts = wantNeg ? [{ lo: roots[0], hi: roots[1], loIn: closed, hiIn: closed }]
                : [{ lo: null, hi: roots[0], hiIn: closed }, { lo: roots[1], hi: null, loIn: closed }];
        } else if (roots.length === 1) {
            parts = wantNeg ? (closed ? [{ point: true, lo: roots[0] }] : []) : (closed ? [{ lo: null, hi: null }] : [{ lo: null, hi: null, minus: roots[0] }]);
        } else parts = wantNeg ? [] : [{ lo: null, hi: null }];
        return answer('');
    }

    /** rozwiązanie podrównania po wstawieniu: samo mnożenie liczb dopisuję do linii, a ≥ 2 kroki chowam pod „Pokaż, jak”; `łącz` skleja kartę z poprzednią (natywne rozwiązanie) */
    function withInner(src, list, u, val) {
        var math = src;
        if (list.length && list[0].akcja === 'mnożę') { math += '\n' + list[0].math; list = list.slice(1); } // [EN] 3 · 2 − 2y = 12 → 6 − 2y = 12 to nie osobny krok
        if (list.length === 1) list = [Object.assign({}, list[0], { łącz: 'liczę ' + u })];
        return { math: math, rest: list.length < 2 ? list : [{ akcja: 'rozwiązuję', łącz: 'liczę ' + u, label: 'Liczę ' + u, math: u + ' = ' + val, how: list, formula: { id: 'obie-strony' } }] };
    }
    /** rachunek równania liniowego (≥ 2 kroki) pod jedną kartą „Rozwiązuję równanie liniowe” */
    function foldLinear(list, answer) {
        var LIN = ['nawiasy', 'porządkuję', 'redukuję', 'przenoszę', 'dzielę', 'odwrotność', 'zmieniam-znak', 'zamieniam-strony', 'liczę-stronę', 'mnożę'];
        return list.length > 1 && list.every(function (st) { return LIN.indexOf(st.akcja) >= 0; }) ? [{ akcja: 'rozwiązuję', label: 'Rozwiązuję równanie liniowe', math: answer, how: list }] : list;
    }

    // ── Układ dwóch równań liniowych (plan „jak Photomath”, pkt 2): podstawianie i przeciwne współczynniki ──
    function solveSystem(parts) {
        if (parts.some(function (p) { return !p.lhs || p.rel !== '='; })) throw new NotSupported();
        var ctx = { dec: parts.some(function (p) { return hasDecimal(p.lhs) || hasDecimal(p.rhs); }) };
        var diffs = parts.map(function (p) { return collect(termsOf(p.lhs).concat(negTerms(termsOf(p.rhs)))); });
        var vars = varsOf(diffs[0].concat(diffs[1])).sort();
        if (vars.length !== 2) throw new NotSupported();
        var X = vars[0], Y = vars[1];
        // [EN] a·x + b·y = c, tylko liniowo
        var lin = diffs.map(function (d) {
            var row = { a: ZERO, b: ZERO, c: ZERO };
            d.forEach(function (t) {
                var ks = Object.keys(t.e);
                if (!ks.length) row.c = neg(t.c);
                else if (ks.length === 1 && t.e[ks[0]] === 1) row[ks[0] === X ? 'a' : 'b'] = t.c;
                else throw new NotSupported();
            });
            return row;
        });
        var eqText = function (r) {
            var list = [];
            if (!isZero(r.a)) list.push({ c: r.a, e: (function () { var e = {}; e[X] = 1; return e; })() });
            if (!isZero(r.b)) list.push({ c: r.b, e: (function () { var e = {}; e[Y] = 1; return e; })() });
            return showTerms(list, ctx, true) + ' = ' + fmt(r.c, ctx);
        };
        var head = [{ akcja: 'zadanie', label: 'Układ równań', math: parts.map(function (p) { return show(p.lhs, ctx) + ' = ' + show(p.rhs, ctx); }).join('; ') }];
        var tidy = lin.map(eqText).join('; ');
        if (tidy !== head[0].math) head.push(head[0].math.replace(/(\d*)([a-z])\/(\d+)/g, function (_m, n, x, d) { return '(' + (n || '1') + '/' + d + ')' + x; }) === tidy // [EN] S161: samo x/2 → (1/2)x, nic się nie przenosi
            ? { akcja: 'liczby-przy-x', label: 'Zapisuję ułamki przy niewiadomych jako liczby', math: tidy, formula: { id: 'liczba-przy-x' } } : { akcja: 'porządkuję-układ', label: 'Porządkuję równania', math: tidy });
        var A = lin[0], B = lin[1], det = sub(mul(A.a, B.b), mul(B.a, A.b));
        if (isZero(det)) { // [EN] lewe strony proporcjonalne: sprzeczny albo nieoznaczony
            var k = !isZero(A.a) ? div(B.a, A.a) : div(B.b, A.b), same = eq(mul(A.c, k), B.c);
            var steps0 = head.concat([{ akcja: 'lewe-proporcjonalne', label: 'Lewe strony są proporcjonalne', math: '(' + eqText(B).split(' = ')[0] + ') = ' + fmtParen(k, ctx) + ' · (' + eqText(A).split(' = ')[0] + ')' },
                { akcja: 'prawe-strony', par: { zawsze: same }, label: same ? 'Prawe strony też — to jedno równanie' : 'Prawe strony nie — układ jest sprzeczny', math: fmt(B.c, ctx) + (same ? ' = ' : ' ≠ ') + fmtParen(k, ctx) + ' · ' + fmtParen(A.c, ctx) }]);
            var free = !isZero(A.b) ? Y + ' = ' + showTerms(collect([{ c: div(A.c, A.b), e: {} }, { c: neg(div(A.a, A.b)), e: (function () { var e = {}; e[X] = 1; return e; })() }]), ctx) : X + ' = ' + fmt(div(A.c, A.a), ctx);
            var text0 = same ? 'Nieskończenie wiele rozwiązań: ' + free : 'Brak rozwiązań';
            steps0.push({ akcja: 'odpowiedź', label: 'Odpowiedź', math: text0 });
            return done('Układ równań', text0, null, steps0);
        }
        var xv = div(sub(mul(A.c, B.b), mul(B.c, A.b)), det), yv = div(sub(mul(A.a, B.c), mul(B.a, A.c)), det);
        // [EN] bezpiecznik: wynik spełnia oba równania wprowadzone przez użytkownika, dokładnie
        var env = {}; env[X] = xv; env[Y] = yv;
        parts.forEach(function (p) { if (!eq(evalExact(p.lhs, env), evalExact(p.rhs, env))) throw new NotSupported(); });
        var plugged = function (n) { return show(plugIn(plugIn(n, X, xv), Y, yv), ctx); };
        var check = { akcja: 'sprawdzenie', label: 'Sprawdzenie', math: parts.map(function (p) {
            var l = evalExact(p.lhs, env), lt = plugged(p.lhs), rt = plugged(p.rhs);
            return midValues(plugIn(plugIn(p.lhs, X, xv), Y, yv), lt, fmt(l, ctx)) + (rt === fmt(l, ctx) ? '' : ' = ' + rt) + ' ✓';
        }).join('\n') };
        var ans = X + ' = ' + fmt(xv, ctx) + '\n' + Y + ' = ' + fmt(yv, ctx);
        var inner = function (src, u, val) { // [EN] równanie z jedną niewiadomą u: rachunek pod jedną kartą
            var pr = parseEquationParts(src, {}), r = solveEquation(collapseIdxVars(pr.lhs), collapseIdxVars(pr.rhs));
            return withInner(src, r.explain.steps.filter(function (st, i) { return i && st.label !== 'Sprawdzenie' && st.label !== 'Odpowiedź'; }), u, fmt(val, ctx));
        };
        var ord = ['pierwszego', 'drugiego'];
        // ── podstawianie: niewiadoma ze współczynnikiem ±1, najlepiej y z pierwszego ──
        /** @type {[number, string]} */
        var pick = /** @type {[number, string][]} */ ([[0, 'b'], [0, 'a'], [1, 'b'], [1, 'a']]).filter(function (q) { var c0 = lin[q[0]][q[1]]; return eq(c0, ONE) || eq(c0, neg(ONE)); })[0] || [0, isZero(A.b) ? 'a' : 'b'];
        var I = pick[0], key = pick[1], W = key === 'b' ? Y : X, O = key === 'b' ? X : Y, oKey = key === 'b' ? 'a' : 'b';
        var row = lin[I], other = lin[1 - I], kw = row[key];
        var oe = {}; oe[O] = 1;
        var cT = { c: div(row.c, kw), e: {} }, vT = { c: neg(div(row[oKey], kw)), e: oe };
        // [EN] jak w zeszycie: y = 3x − 1, ale y = 5 − x (bez minusa na początku)
        var exprTerms = (vT.c.n < 0n && cT.c.n > 0n ? [cT, vT] : [vT, cT]).filter(function (t) { return !isZero(t.c); });
        var expr = exprTerms.length ? showTerms(exprTerms, ctx, true) : '0';
        var put = function (coef, txt, first) { // [EN] k · (wyrażenie) z dobrym znakiem; liczba po liczbie z kropką: 2 · 3, nie 23
            if (isZero(coef)) return '';
            var abs = coef.n < 0n ? neg(coef) : coef, dot = /^[\d(]/.test(txt) && !/^\(.*[+−].*\)$/.test(txt), body = eq(abs, ONE) ? txt : dot ? fmt(abs, ctx) + ' · ' + txt : coefText(abs, ctx) + txt;
            return (first ? (coef.n < 0n ? '−' : '') : (coef.n < 0n ? ' − ' : ' + ')) + body;
        };
        // [EN] nawias tylko wokół sumy albo gdy przed wyrażeniem stoi liczba: 3x − 2(4 − x), ale 2y + y
        var wrapped = exprTerms.length > 1 || !eq(other[key].n < 0n ? neg(other[key]) : other[key], ONE) || /^−/.test(expr) ? '(' + expr + ')' : expr;
        var subst = (oKey === 'a' ? put(other[oKey], O, true) + put(other[key], wrapped, isZero(other[oKey])) : put(other[key], wrapped, true) + put(other[oKey], O, false)) + ' = ' + fmt(other.c, ctx);
        var oVal = O === X ? xv : yv, wVal = W === X ? xv : yv;
        var exprAst = collapseIdxVars(parseTokens(tokenize(expr.replace(/−/g, '-'), {})));
        var back = show(plugIn(exprAst, O, oVal), ctx);
        var subSteps = head.concat([
            { akcja: 'wyznaczam', label: 'Wyznaczam ' + W + ' z ' + ord[I] + ' równania', przed: eqText(row).replace(W, '⦃' + W + '⦄'), math: (function () { // [EN] 3y = 12 − 2x → y = (12 − 2x)/3 = 4 − (2/3)x (S150)
                var we = {}; we[W] = 1;
                var rest = [{ c: row.c, e: {} }, { c: neg(row[oKey]), e: oe }].filter(function (t) { return !isZero(t.c); });
                var restT = rest.length ? showTerms(rest, ctx, true) : '0', left = showTerms([{ c: kw, e: we }], ctx, true);
                if (eq(kw, ONE)) return W + ' = ⦃' + expr + '⦄';
                return left + ' = ' + restT + '\n' + W + ' = (' + restT + ')/' + fmtParen(kw, ctx) + ' = ⦃' + expr + '⦄';
            })() },
            { akcja: 'podstawiam', label: 'Podstawiam do ' + ord[1 - I] + ' równania', przed: eqText(other).replace(W, '⦃' + W + '⦄'), math: subst.replace(/^(.*?) = /, '⟦$1⟧ = ').replace(wrapped, '⦃' + wrapped + '⦄'), formula: { id: 'uklad-podstawianie' } } // [EN] S167: wyznaczone wyrażenie w tym samym kolorze
        ], inner(subst, O, oVal).rest, [
            { akcja: 'wstawiam', par: { doWzoru: true }, label: 'Wstawiam ' + O + ' = ' + fmt(oVal, ctx), przed: W + ' = ' + expr.replace(O, '⦃' + O + '⦄'), math: W + ' = ' + (back === fmt(wVal, ctx) ? back : midValues(plugIn(exprAst, O, oVal), back, fmt(wVal, ctx))) },
            check, { akcja: 'odpowiedź', label: 'Odpowiedź', math: ans }
        ]);
        // ── przeciwne współczynniki: usuwam y (albo x, gdy już są przeciwne) ──
        var eKey = eq(A.a, neg(B.a)) && !eq(A.b, neg(B.b)) ? 'a' : 'b', keep = eKey === 'b' ? 'a' : 'b', V = keep === 'a' ? X : Y, U = keep === 'a' ? Y : X;
        var m1 = B[eKey], m2 = neg(A[eKey]);
        if (isInt(m1) && isInt(m2)) { var g = R(gcd(m1.n < 0n ? -m1.n : m1.n, m2.n < 0n ? -m2.n : m2.n)); m1 = div(m1, g); m2 = div(m2, g); }
        if (m1.n < 0n) { m1 = neg(m1); m2 = neg(m2); }
        var scale = function (r, m) { return { a: mul(r.a, m), b: mul(r.b, m), c: mul(r.c, m) }; };
        var s1 = scale(A, m1), s2 = scale(B, m2), sumK = add(s1[keep], s2[keep]), sumC = add(s1.c, s2.c);
        var elSteps = head.slice();
        if (!eq(m1, ONE) || !eq(m2, ONE)) {
            var what = [eq(m1, ONE) ? '' : 'pierwsze przez ' + fmt(m1, ctx), eq(m2, ONE) ? '' : 'drugie przez ' + fmt(m2, ctx)].filter(Boolean).join(', ');
            elSteps.push({ akcja: 'mnożę-równania', label: 'Mnożę ' + what, math: eqText(s1) + '; ' + eqText(s2) }); // [EN] po mnożeniu to nadal układ — klamra
        }
        var ve = {}; ve[V] = 1;
        var e1 = eqText(s1).split(' = '), e2 = eqText(s2).split(' = '); // [EN] (2x + 3y) + (x − 3y) = 7 + 2, potem 3x = 9 (S148)
        var added = '(' + e1[0] + ') + (' + e2[0] + ') = ' + e1[1] + ' + ' + fmtParen(s2.c, ctx);
        elSteps.push({ akcja: 'dodaję-równania', label: 'Dodaję równania stronami', math: added + '\n⟦' + showTerms([{ c: sumK, e: ve }], ctx, true) + '⟧ = ⟦' + fmt(sumC, ctx) + '⟧', formula: { id: 'uklad-przeciwne' } });
        var vVal = V === X ? xv : yv;
        if (!eq(sumK, ONE)) elSteps.push({ akcja: 'dzielę', łącz: 'liczę ' + V, label: 'Dzielę obie strony przez ' + fmt(sumK, ctx), math: V + ' = ' + quotSteps(sumC, sumK, ctx) });
        var into = isZero(A[eKey]) ? 1 : 0, back2 = put(lin[into][keep], fmtParen(vVal, ctx), true);
        var withV = (keep === 'a' ? back2 + put(lin[into][eKey], U, !back2) : put(lin[into][eKey], U, true) + put(lin[into][keep], fmtParen(vVal, ctx), false)) + ' = ' + fmt(lin[into].c, ctx);
        var inV = inner(withV, U, U === X ? xv : yv);
        elSteps = elSteps.concat([{ akcja: 'wstawiam', par: { liczba: true }, label: 'Wstawiam ' + V + ' = ' + fmt(vVal, ctx) + ' do ' + ord[into] + ' równania', przed: eqText(lin[into]).replace(V, '⦃' + V + '⦄'), math: inV.math }], inV.rest, [check, { akcja: 'odpowiedź', label: 'Odpowiedź', math: ans, final: true }]);
        var text = X + ' = ' + fmt(xv, ctx) + ', ' + Y + ' = ' + fmt(yv, ctx);
        var res = done('Układ równań', text, null, subSteps);
        // ── wyznaczniki (wzory Cramera, rozszerzenie/studia): W, Wx, Wy z rachunkiem, potem x = Wx/W, y = Wy/W ──
        var d2 = function (p, q, r, t) { // [EN] p · t − r · q = … z wartościami częściowymi
            var pt = mul(p, t), rq = mul(r, q), out = sub(pt, rq);
            return '|' + fmt(p, ctx) + ' ' + fmt(q, ctx) + '; ' + fmt(r, ctx) + ' ' + fmt(t, ctx) + '| = ' + fmtParen(p, ctx) + ' · ' + fmtParen(t, ctx) + ' − ' + fmtParen(r, ctx) + ' · ' + fmtParen(q, ctx) + ' = ' + fmt(pt, ctx) + ' − ' + fmtParen(rq, ctx) + ' = ' + fmt(out, ctx);
        };
        var wx = sub(mul(A.c, B.b), mul(B.c, A.b)), wy = sub(mul(A.a, B.c), mul(B.a, A.c));
        var frac = function (n, d) { return quotSteps(n, d, ctx); };
        var crSteps = head.concat([
            { akcja: 'wyznacznik', label: 'Liczę wyznacznik główny W', math: 'W = |a₁ b₁; a₂ b₂| = ' + d2(A.a, A.b, B.a, B.b), formula: { id: 'cramer', here: 'a₁ = ' + fmt(A.a, ctx) + ', b₁ = ' + fmt(A.b, ctx) + ', a₂ = ' + fmt(B.a, ctx) + ', b₂ = ' + fmt(B.b, ctx) } },
            // [EN] S170/U09: podpisane liczby z prawej strony i która kolumna idzie na ich miejsce
            { akcja: 'wyznaczniki-xy', label: 'Liczę W' + X + ' i W' + Y, math: 'c₁ = ' + fmt(A.c, ctx) + ',  c₂ = ' + fmt(B.c, ctx) + '\nW' + X + ' = |c₁ b₁; c₂ b₂| = ' + d2(A.c, A.b, B.c, B.b) + '\nW' + Y + ' = |a₁ c₁; a₂ c₂| = ' + d2(A.a, A.c, B.a, B.c) }, // [EN] S171: która kolumna zamieniona — widać w szablonie
            { akcja: 'dzielę-wyznaczniki', label: 'Dzielę przez W', math: X + ' = ' + frac(wx, det) + '\n' + Y + ' = ' + frac(wy, det) },
            check, { akcja: 'odpowiedź', label: 'Odpowiedź', math: ans, final: true }
        ]);
        typ(res, 'układ-2').explain.par = { jeden: eq(kw, ONE) || eq(kw, neg(ONE)), całe: isInt(vT.c) && isInt(cT.c) };
        res.explain.methods = [{ label: 'Podstawianie', steps: subSteps }, { label: 'Przeciwne współczynniki', steps: elSteps }, { label: 'Wyznaczniki', steps: crSteps, extra: true }];
        return res;
    }

    /** dokładne wyniki z odpowiedzi solveEquation (x = 2; x₁ = −2, x₂ = 2; brak); tylko liczby wymierne, inaczej NotSupported */
    function answersOf(r, v) {
        if (!r || !r.explain || r.text === UNSUPPORTED || /^Każda liczba/.test(r.text)) throw new NotSupported();
        if (/^Brak rozwiązań/.test(r.text)) return [];
        var last = r.explain.steps[r.explain.steps.length - 1];
        return String(last.math).split('\n').map(function (line) {
            var m = new RegExp('^' + v + '[₀-₉]* = (.+)$').exec(line.trim());
            if (!m) throw new NotSupported();
            var env = {}; env[v] = evalExact(parseTokens(tokenize(m[1].replace(/−/g, '-'), {})), {});
            return env;
        });
    }
    /** strona w sprawdzeniu: (−2)² = 4; sama liczba bez „(−2) = −2” @param {any} pl podstawione drzewo @param {any} val @param {any} ctx */
    function checkSide(pl, val, ctx) {
        var t = show(pl, ctx), w = fmt(val, ctx);
        return t.replace(/[()]/g, '') === w ? w : midValues(pl, t, w);
    }
    function treeVars(n, acc) { // [EN] wszystkie litery-zmienne w drzewie (także pod sin, √)
        acc = acc || [];
        if (!n) return acc;
        if (n.k === 'var' && acc.indexOf(n.v) < 0) acc.push(n.v);
        treeVars(n.a, acc); treeVars(n.b, acc);
        return acc;
    }
    /**
     * Jedna rozdzielnia układów (2–6 wierszy „;” albo „, ”): równania i nierówności (2026-12-12, zamiast sztywnych 2 i 3 równań).
     * Nierówność w układzie → solveMixed; same równania → mniej niewiadomych (solveOverdetermined), 2 × 2, 3 × 3; inne kształty →
     * NotSupported („Jeszcze tego nie rozwiążę”), nigdy null, które w polu dawało „Nie rozumiem”.
     */
    function solveSystemAny(rows, opts) {
        var parts;
        try {
            parts = rows.map(function (e) {
                var neq = /≠/.test(e) && !/[=<>≤≥]/.test(e); // [EN] x ≠ 1: strony jak w równaniu, relacja ≠
                var p = parseEquationParts(neq ? e.replace('≠', '=') : e, opts || {});
                return p && p.lhs ? { lhs: collapseIdxVars(p.lhs), rhs: collapseIdxVars(p.rhs), rel: neq ? '≠' : p.rel } : null;
            });
        } catch (e) { if (e instanceof NotSupported) return null; throw e; }
        if (parts.some(function (p) { return !p; })) return null;
        if (parts.some(function (p) { return p.rel !== '='; })) return solveMixed(parts);
        var over = solveOverdetermined(parts);
        if (over) return over;
        if (parts.length === 2) {
            try { return solveSystem(parts); }
            catch (e) { if (!(e instanceof NotSupported)) throw e; return solveSystemSubst(parts); } // [EN] nieliniowy: podstawianie
        }
        if (parts.length === 3) return solveSystem3(parts);
        throw new NotSupported();
    }
    /**
     * Układ z nierównością, jedna niewiadoma (x > 1; x < 3 · 2x + 1 > 3; x − 4 < 0 · x² = 4; x > 0).
     * Same nierówności: każdą rozwiązuję (solveInequality oddaje zbiór), potem część wspólna zbiorów.
     * Z równaniami: równania dają kandydatów (solveEquation / solveOverdetermined), każdy sprawdzam w nierównościach (✓/✗).
     */
    function solveMixed(parts) {
        var vs = [];
        parts.forEach(function (p) { treeVars(p.lhs, vs); treeVars(p.rhs, vs); });
        if (vs.length !== 1) throw new NotSupported(); // [EN] nierówności z x i y to obszar na płaszczyźnie — osobny temat
        var v = vs[0], ctx = { dec: parts.some(function (p) { return hasDecimal(p.lhs) || hasDecimal(p.rhs); }) };
        var relText = function (p) { return show(p.lhs, ctx) + ' ' + p.rel + ' ' + show(p.rhs, ctx); };
        var eqs = parts.filter(function (p) { return p.rel === '='; }), ineqs = parts.filter(function (p) { return p.rel !== '='; });
        var ordA = ['pierwszą', 'drugą', 'trzecią', 'czwartą', 'piątą', 'szóstą'], ordW = ['pierwszej', 'drugiej', 'trzeciej', 'czwartej', 'piątej', 'szóstej'];
        var head = { akcja: 'zadanie', label: eqs.length ? 'Układ równań i nierówności' : 'Układ nierówności', math: parts.map(relText).join('; ') };
        var body = function (/** @type {any} */ r) { return r.explain.steps.filter(function (st, q) { return q && st.label !== 'Sprawdzenie' && st.label !== 'Odpowiedź'; }); };
        var neqSet = function (p) { // [EN] A ≠ B: pierwiastki równania A = B wyjęte z ℝ — wynik jak z solveInequality (kroki + zbiór)
            var r = solveEquation(p.lhs, p.rhs), pts = answersOf(r, v).map(function (e) { return { text: fmt(e[v], ctx), value: toNum(e[v]) }; })
                .sort(function (a2, b2) { return a2.value - b2.value; }), P = [], lo = null;
            pts.forEach(function (pt) { P.push({ lo: lo, loIn: false, hi: pt, hiIn: false }); lo = pt; });
            P.push({ lo: lo, loIn: false, hi: null, hiIn: false });
            return withSet(r, v, P);
        };
        if (!eqs.length) {
            var steps = [head], sets = [];
            ineqs.forEach(function (p, i) {
                var r = p.rel === '≠' ? neqSet(p) : solveInequality(p.lhs, p.rel, p.rhs);
                if (!r.set) throw new NotSupported();
                sets.push(r.set.parts);
                steps.push({ akcja: 'wiersz-układu', label: 'Rozwiązuję ' + ordA[i] + ' nierówność', math: relText(p) });
                steps = steps.concat(body(r));
            });
            var common = sets.reduce(intersectSets), txt = function (e) { return e.text; };
            steps.push({ akcja: 'część-wspólna', label: 'Część wspólna zbiorów', math: sets.map(function (P) { return setText(P, txt); }).join(' ∩ ') + ' = ' + setText(common, txt), formula: { id: 'czesc-wspolna' } });
            var ans = v + ' ∈ ' + setText(common, txt);
            steps.push({ akcja: 'odpowiedź', label: 'Odpowiedź', math: ans });
            return done('Układ nierówności', ans, null, steps);
        }
        // [EN] równania → kandydaci; jedno równanie: jego kroki, kilka: układ z mniejszą liczbą niewiadomych
        var rEq = eqs.length === 1 ? solveEquation(eqs[0].lhs, eqs[0].rhs) : solveOverdetermined(eqs);
        if (!rEq) throw new NotSupported();
        var cands = answersOf(rEq, v), IDX = ['₁', '₂', '₃', '₄', '₅', '₆'];
        var steps2 = [head].concat(eqs.length === 1 ? [{ akcja: 'z-równania', label: 'Najpierw rozwiązuję równanie', math: relText(eqs[0]) }].concat(body(rEq)) : body(rEq));
        var good = [];
        cands.forEach(function (env) {
            var okAll = true;
            for (var k = 0; k < ineqs.length && okAll; k++) {
                var p = ineqs[k], l = evalExact(p.lhs, env), r = evalExact(p.rhs, env), d = sub(l, r);
                var sign = d.n > 0n ? 1 : d.n < 0n ? -1 : 0;
                okAll = p.rel === '<' ? sign < 0 : p.rel === '>' ? sign > 0 : p.rel === '≤' ? sign <= 0 : p.rel === '≥' ? sign >= 0 : sign !== 0;
                var pl = plugIn(p.lhs, v, env[v]), pr = plugIn(p.rhs, v, env[v]);
                steps2.push({ akcja: 'sprawdzam-wiersz', par: { pasuje: okAll, nierówność: true }, label: 'Sprawdzam ' + v + ' = ' + fmt(env[v], ctx) + ' w ' + ordW[k] + ' nierówności', formula: { id: 'sprawdzenie' },
                    math: 'L = ' + checkSide(pl, l, ctx) + ',  P = ' + checkSide(pr, r, ctx) + ',  L ' + p.rel + ' P' + (okAll ? ' ✓' : ' ✗') });
            }
            if (okAll) good.push(env);
        });
        var lines = good.length === 1 ? [v + ' = ' + fmt(good[0][v], ctx)] : good.map(function (e, q) { return v + IDX[q] + ' = ' + fmt(e[v], ctx); });
        steps2.push({ akcja: 'odpowiedź', label: 'Odpowiedź', math: good.length ? lines.join('\n') : 'Brak rozwiązań' });
        return done('Układ równań i nierówności', good.length ? lines.join(', ') : 'Brak rozwiązań', null, steps2);
    }
    // ── Układ, w którym niewiadomych jest mniej niż równań (5 − x = 4; 5 + x = 6 albo trzy równania z x i y) ──
    // [EN] Jak w szkole: rozwiązuję tyle równań, ile jest niewiadomych (istniejące solveEquation / solveSystem), a pozostałe sprawdzam
    //      podstawieniem — zgadza się → to rozwiązanie układu, nie → układ sprzeczny. null = to nie ten przypadek (niewiadomych ≥ równań).
    function solveOverdetermined(parts) {
        if (parts.some(function (p) { return !p.lhs || p.rel !== '='; })) return null;
        var ctx = { dec: parts.some(function (p) { return hasDecimal(p.lhs) || hasDecimal(p.rhs); }) }, diffs;
        try { diffs = parts.map(function (p) { return collect(termsOf(p.lhs).concat(negTerms(termsOf(p.rhs)))); }); }
        catch (e) { if (e instanceof NotSupported) return null; throw e; } // [EN] nie wielomian (sin, √) — decydują dotychczasowe drogi
        var vars = varsOf([].concat.apply([], diffs)).sort();
        if (!vars.length || vars.length >= parts.length) return null;
        if (vars.length > 2) throw new NotSupported();
        // [EN] wiersz liniowy a·x (+ b·y) = c albo null (x², x·y) — równanie nieliniowe tylko sprawdzam, chyba że nie ma liniowego
        var rows = diffs.map(function (d) {
            var r = { c: ZERO, k: {} };
            vars.forEach(function (v) { r.k[v] = ZERO; });
            for (var q = 0; q < d.length; q++) {
                var ks = Object.keys(d[q].e);
                if (!ks.length) r.c = neg(d[q].c);
                else if (ks.length === 1 && d[q].e[ks[0]] === 1) r.k[ks[0]] = d[q].c;
                else return null;
            }
            return r;
        });
        var X = vars[0], Y = vars[1], cands = [], pick = null, r0 = null;
        if (!Y) {
            var i1 = rows.findIndex(function (r) { return r && !isZero(r.k[X]); });
            if (i1 >= 0) { pick = [i1]; var e1 = {}; e1[X] = div(rows[i1].c, rows[i1].k[X]); cands = [e1]; }
            else { // [EN] żadne liniowe (x² = 4; x³ = 8): pierwsze równanie z x zwykłym solverem, każdy jego wynik sprawdzam w reszcie
                var i0 = diffs.findIndex(function (d) { return varsOf(d).length > 0; });
                pick = [i0]; r0 = solveEquation(parts[i0].lhs, parts[i0].rhs);
                cands = answersOf(r0, X);
            }
        } else {
            for (var i = 0; i < rows.length && !pick; i++) for (var j = i + 1; j < rows.length && !pick; j++) {
                var A = rows[i], B = rows[j];
                if (!A || !B) continue;
                var det = sub(mul(A.k[X], B.k[Y]), mul(B.k[X], A.k[Y]));
                if (isZero(det)) continue;
                pick = [i, j];
                var env2 = {};
                env2[X] = div(sub(mul(A.c, B.k[Y]), mul(B.c, A.k[Y])), det);
                env2[Y] = div(sub(mul(A.k[X], B.c), mul(B.k[X], A.c)), det);
                cands = [env2];
            }
            if (!pick) throw new NotSupported();
        }
        var ordW = ['pierwszym', 'drugim', 'trzecim', 'czwartym', 'piątym', 'szóstym'], ordA = ['pierwsze', 'drugie', 'trzecie', 'czwarte', 'piąte', 'szóste'], IDX = ['₁', '₂', '₃', '₄', '₅', '₆'];
        var eqText = function (p) { return show(p.lhs, ctx) + ' = ' + show(p.rhs, ctx); };
        var solOf = function (env) { return vars.map(function (v) { return v + ' = ' + fmt(env[v], ctx); }); };
        var checks = [], good = [];
        cands.forEach(function (env) { // [EN] każdy kandydat po kolei w pozostałych równaniach, do pierwszego ✗
            var okAll = true;
            for (var k = 0; k < parts.length && okAll; k++) {
                if (pick.indexOf(k) >= 0) continue;
                var p = parts[k], plug = function (n) { vars.forEach(function (v) { n = plugIn(n, v, env[v]); }); return n; };
                var l = evalExact(p.lhs, env), r = evalExact(p.rhs, env), pl = plug(p.lhs), pr = plug(p.rhs);
                okAll = eq(l, r);
                checks.push({ akcja: 'sprawdzam-wiersz', par: { pasuje: okAll }, label: 'Sprawdzam ' + solOf(env).join(', ') + ' w ' + ordW[k] + ' równaniu', formula: { id: 'sprawdzenie' },
                    math: 'L = ' + checkSide(pl, l, ctx) + ',  P = ' + checkSide(pr, r, ctx) + (okAll ? ' ✓' : ' ✗') });
            }
            if (okAll) good.push(env);
        });
        // [EN] odpowiedź: kandydaci, którzy przeszli wszystkie sprawdzenia (✗ przy każdym = układ sprzeczny — mówi to dymek)
        var lines = good.length === 1 ? solOf(good[0]) : good.map(function (e, q) { return X + IDX[q] + ' = ' + fmt(e[X], ctx); });
        var text = good.length ? lines.join(', ') : 'Brak rozwiązań';
        var tail = checks.concat([{ akcja: 'odpowiedź', label: 'Odpowiedź', math: good.length ? lines.join('\n') : 'Brak rozwiązań', final: true }]);
        var head = { akcja: 'zadanie', label: 'Układ równań', math: parts.map(eqText).join('; ') };
        if (!Y) { // [EN] jedna niewiadoma: kroki jednego równania (bez jego sprawdzenia i odpowiedzi), potem reszta równań podstawieniem
            var p0 = parts[pick[0]];
            r0 = r0 || solveEquation(p0.lhs, p0.rhs);
            var inner = r0.explain.steps.filter(function (st, q) { return q && st.label !== 'Sprawdzenie' && st.label !== 'Odpowiedź'; });
            return done('Układ równań', text, null, [head, { akcja: 'wiersz-układu', label: 'Niewiadoma jest jedna — rozwiązuję ' + ordA[pick[0]] + ' równanie', math: eqText(p0) }].concat(inner, tail));
        }
        // [EN] dwie niewiadome: sposoby układu 2 × 2 z wybranej pary (te same kroki), na końcu każdego sprawdzenie pozostałego równania
        var res = solveSystem(pick.map(function (q) { return parts[q]; }));
        var swap = function (steps) {
            return [head].concat(steps.slice(1).filter(function (st) { return st.label !== 'Odpowiedź'; }), tail.map(function (st) { return Object.assign({}, st); }));
        };
        var out = done('Układ równań', text, null, swap(res.explain.steps));
        out.explain.typ = res.explain.typ; out.explain.par = res.explain.par; // [EN] opisy metod i „dodatkowy” zależą od rodzaju układu
        if (res.explain.methods) out.explain.methods = res.explain.methods.map(function (m) { return Object.assign({}, m, { steps: swap(m.steps) }); });
        return out;
    }

    // ── Układ trzech równań liniowych: metoda Gaussa (paczka B sposobów) — usuwam x, potem y, wyliczam od dołu ──
    // ── układ: jedno równanie liniowe, drugie z kwadratem — podstawianie (x² + y² = 25, x + y = 7) ──
    function solveSystemSubst(parts) {
        if (parts.some(function (p) { return !p.lhs || p.rel !== '='; })) throw new NotSupported();
        var ctx = { dec: false };
        var diffs = parts.map(function (p) { return collect(termsOf(p.lhs).concat(negTerms(termsOf(p.rhs)))); });
        var isLin = function (d) { return d.every(function (t) { var ks = Object.keys(t.e); return !ks.length || ks.length === 1 && t.e[ks[0]] === 1; }); };
        var li = isLin(diffs[0]) ? 0 : isLin(diffs[1]) ? 1 : -1;
        if (li < 0) throw new NotSupported();
        var vars = varsOf(diffs[0].concat(diffs[1]));
        if (vars.length !== 2) throw new NotSupported();
        var L = diffs[li], coefOf = function (w) { var t = L.filter(function (q) { return q.e[w] === 1; })[0]; return t ? t.c : ZERO; };
        // [EN] wyznaczam tę niewiadomą, która ma współczynnik ±1 (bez ułamków); przy remisie y
        var W = vars.slice().reverse().filter(function (w) { var c = coefOf(w); return eq(c, ONE) || eq(c, neg(ONE)); })[0] || vars.filter(function (w) { return !isZero(coefOf(w)); }).pop();
        if (!W) throw new NotSupported();
        var X = vars.filter(function (w) { return w !== W; })[0], cw = coefOf(W);
        var rest = L.filter(function (q) { return q.e[W] !== 1; }).map(function (q) { return { c: neg(div(q.c, cw)), e: q.e }; });
        var exprT = (showTerms(collect(rest), ctx) || '0').replace(/^−([^+−]+) \+ ([\d/]+)$/, '$2 − $1'); // [EN] 7 − x, jak w zeszycie
        var exprN = parseTokens(tokenize(exprT.replace(/−/g, '-'), {}));
        exprN.paren = true;
        var subst = function (n) {
            if (n.k === 'var' && n.v === W) return exprN;
            if (!n.a) return n;
            var out = Object.assign({}, n);
            out.a = subst(n.a); if (n.b) out.b = subst(n.b);
            if (out.k === 'mul' && out.implicit && (out.b === exprN || out.a === exprN)) out.implicit = !(out.a === exprN && out.b !== exprN) && out.a.k === 'num';
            return out;
        };
        var NAME = ['I', 'II'], other = parts[1 - li], eqOf = function (p) { return show(p.lhs, ctx) + ' = ' + show(p.rhs, ctx); };
        var steps = [{ akcja: 'zadanie', label: 'Układ równań', math: parts.map(eqOf).join('; ') }];
        steps.push({ akcja: 'wyznaczam', label: 'Wyznaczam ' + W + ' z równania ' + NAME[li], przed: eqOf(parts[li]), math: W + ' = ' + exprT, formula: { id: 'uklad-podstawianie' } });
        var bareSide = function (n) { return n === exprN ? Object.assign({}, exprN, { paren: false }) : n; }; // [EN] y = … po lewej: bez nawiasu
        var nl = bareSide(subst(other.lhs)), nr = bareSide(subst(other.rhs));
        steps.push({ akcja: 'wstawiam', label: 'Wstawiam do równania ' + NAME[1 - li], przed: eqOf(other), math: show(nl, ctx) + ' = ' + show(nr, ctx), formula: { id: 'uklad-podstawianie' } });
        var r = solveEquation(nl, nr);
        if (!r.explain) throw new NotSupported();
        var all = r.explain.steps, last = all[all.length - 1];
        steps = steps.concat(all.filter(function (st, i) { return i && st.label !== 'Sprawdzenie' && st.label !== 'Odpowiedź'; }));
        if (/Brak rozwiązań/.test(r.text)) { steps.push({ akcja: 'odpowiedź', label: 'Odpowiedź', math: 'Brak rozwiązań' }); return done('Układ równań', 'Brak rozwiązań', null, steps); }
        var xs = (last.math.match(/=\s*([^,\n]+)/g) || []).map(function (t) { return evalExact(parseTokens(tokenize(t.replace(/^=\s*/, '').replace(/−/g, '-'), {})), {}); });
        if (!xs.length) throw new NotSupported();
        var pairs = xs.map(function (x) { var env = {}; env[X] = x; return { x: x, w: evalExact(exprN, env) }; });
        steps.push({ akcja: 'druga-niewiadoma', label: 'Liczę ' + W + ' dla każdego ' + X, formula: { id: 'uklad-podstawianie' }, math: pairs.map(function (p) {
            return X + ' = ' + fmt(p.x, ctx) + ':  ' + W + ' = ' + show(plugIn(exprN, X, p.x), ctx).replace(/^\((.*)\)$/, '$1') + ' = ' + fmt(p.w, ctx);
        }).join('\n') });
        // [EN] bezpiecznik: każda para spełnia oba równania
        pairs.forEach(function (p) {
            var env = {}; env[X] = p.x; env[W] = p.w;
            parts.forEach(function (q) { if (!eq(evalExact(q.lhs, env), evalExact(q.rhs, env))) throw new NotSupported(); });
        });
        var pairT = function (p) { var o = {}; o[X] = fmt(p.x, ctx); o[W] = fmt(p.w, ctx); return vars.map(function (v) { return v + ' = ' + o[v]; }).join(', '); };
        var text = pairs.map(pairT).join(' lub ');
        steps.push({ akcja: 'odpowiedź', label: 'Odpowiedź', math: pairs.map(pairT).join('\n') });
        return done('Układ równań', text, null, steps);
    }
    function solveSystem3(parts) {
        if (parts.some(function (p) { return !p.lhs || p.rel !== '='; })) throw new NotSupported();
        var ctx = { dec: parts.some(function (p) { return hasDecimal(p.lhs) || hasDecimal(p.rhs); }) };
        var diffs = parts.map(function (p) { return collect(termsOf(p.lhs).concat(negTerms(termsOf(p.rhs)))); });
        var V = varsOf(diffs[0].concat(diffs[1], diffs[2])).sort();
        if (V.length !== 3) throw new NotSupported();
        var rows = diffs.map(function (d) { // [EN] [a, b, c | d] dla a·x + b·y + c·z = d
            var r = [ZERO, ZERO, ZERO, ZERO];
            d.forEach(function (t) {
                var ks = Object.keys(t.e);
                if (!ks.length) r[3] = neg(t.c);
                else if (ks.length === 1 && t.e[ks[0]] === 1) r[V.indexOf(ks[0])] = t.c;
                else throw new NotSupported();
            });
            return r;
        });
        var ROM = ['I', 'II', 'III'];
        var eqText = function (r) {
            var list = [];
            for (var j = 0; j < 3; j++) if (!isZero(r[j])) { var e = {}; e[V[j]] = 1; list.push({ c: r[j], e: e }); }
            return (list.length ? showTerms(list, ctx, true) : '0') + ' = ' + fmt(r[3], ctx);
        };
        var head = [{ akcja: 'zadanie', label: 'Układ równań', math: parts.map(function (p) { return show(p.lhs, ctx) + ' = ' + show(p.rhs, ctx); }).join('; ') }];
        var tidy = rows.map(eqText).join('; ');
        if (tidy !== head[0].math) head.push(head[0].math.replace(/(\d*)([a-z])\/(\d+)/g, function (_m, n, x, d) { return '(' + (n || '1') + '/' + d + ')' + x; }) === tidy // [EN] S161: samo x/2 → (1/2)x, nic się nie przenosi
            ? { akcja: 'liczby-przy-x', label: 'Zapisuję ułamki przy niewiadomych jako liczby', math: tidy, formula: { id: 'liczba-przy-x' } } : { akcja: 'porządkuję-układ', label: 'Porządkuję równania', math: tidy });
        var steps = head.slice(), F = { id: 'gauss' };
        var comb = function (ri, mi, rp, mp) { return rows[ri].map(function (q, j) { return sub(mul(mi, q), mul(mp, rows[rp][j])); }); };
        var NAME = ROM.slice(); // [EN] po zmianie równanie dostaje prim: II′, III′ (żeby nie mylić z wyjściowym)
        var opText = function (i, mi, p, mp) { // [EN] „II − 2 · I”, „2 · III + I”
            var abs = mp.n < 0n ? neg(mp) : mp;
            return (eq(mi, ONE) ? '' : fmt(mi, ctx) + ' · ') + NAME[i] + (mp.n < 0n ? ' + ' : ' − ') + (eq(abs, ONE) ? '' : fmt(abs, ctx) + ' · ') + NAME[p];
        };
        var scaled = function (r, m) { return r.map(function (q) { return mul(q, m); }); };
        var eliminate = function (col, p, targets) { // [EN] usuwam niewiadomą col z wierszy targets wierszem p, bez ułamków
            var lines = [];
            targets.forEach(function (i) {
                if (isZero(rows[i][col])) { lines.push(NAME[i] + ' bez zmian:  ' + eqText(rows[i])); return; }
                var a = rows[p][col], b = rows[i][col], mi, mp;
                if (eq(a, ONE) || eq(a, neg(ONE))) { mi = ONE; mp = div(b, a); }
                else { var g = isInt(a) && isInt(b) ? R(gcd(a.n, b.n)) : ONE; mi = div(a, g); mp = div(b, g); if (mi.n < 0n) { mi = neg(mi); mp = neg(mp); } }
                // [EN] pomnożone równania widać przed dodaniem (słaby uczeń e019): 2 · II, 3 · I, potem wynik
                if (!eq(mi, ONE)) lines.push(fmt(mi, ctx) + ' · ' + NAME[i] + ':  ' + eqText(scaled(rows[i], mi)));
                var mpAbs = mp.n < 0n ? neg(mp) : mp;
                if (!eq(mpAbs, ONE)) lines.push(fmt(mpAbs, ctx) + ' · ' + NAME[p] + ':  ' + eqText(scaled(rows[p], mpAbs))); // [EN] S158: ten sam znak co w „II − 2 · I”
                var op = opText(i, mi, p, mp);
                rows[i] = comb(i, mi, p, mp);
                NAME[i] = /′$/.test(NAME[i]) ? NAME[i].slice(0, -1) + '″' : NAME[i] + '′'; // [EN] po zamianie II′ z III′ nazwa idzie za równaniem, nie za pozycją
                lines.push(op + ':  ' + eqText(rows[i]));
            });
            return lines;
        };
        // [EN] wiersz główny dla x: najlepiej ze współczynnikiem ±1, inaczej pierwszy niezerowy; zamiana kolejności, gdy trzeba
        var pickPivot = function (col, from) {
            var cand = [0, 1, 2].filter(function (i) { return i >= from && !isZero(rows[i][col]); });
            if (!cand.length) throw new NotSupported(); // shortcut: układ osobliwy (brak lub nieskończenie wiele rozwiązań) — później
            return cand.filter(function (i) { return eq(rows[i][col], ONE) || eq(rows[i][col], neg(ONE)); })[0] ?? cand[0];
        };
        var p0 = pickPivot(0, 0);
        if (p0 !== 0) {
            var tmp = rows[0]; rows[0] = rows[p0]; rows[p0] = tmp;
            steps.push({ akcja: 'kolejność-równań', label: 'Zamieniam kolejność równań', math: rows.map(eqText).join('\n'), formula: F });
        }
        steps.push({ akcja: 'usuwam', label: 'Usuwam ' + V[0] + ' z równań II i III', math: eliminate(0, 0, [1, 2]).join('\n'), formula: F });
        var p1 = pickPivot(1, 1);
        if (p1 !== 1) { var tmp2 = rows[1]; rows[1] = rows[2]; rows[2] = tmp2; var nm = NAME[1]; NAME[1] = NAME[2]; NAME[2] = nm; } // shortcut: zamiana II′ z III′ bez osobnego kroku
        // [EN] S153: równanie z samym y (II − I usunęło x i z naraz) idzie na dół; y liczę od razu, bez dalszego usuwania
        var lone = [1, 2].filter(function (i) { return isZero(rows[i][2]) && !isZero(rows[i][1]) && !isZero(rows[3 - i][1]) && !isZero(rows[3 - i][2]); })[0];
        var order = lone ? [2, 1, 0] : [1, 2, 0]; // [EN] order[0] = kolumna wiersza 1, order[1] = kolumna wiersza 2
        if (lone === 1) { tmp = rows[1]; rows[1] = rows[2]; rows[2] = tmp; tmp = NAME[1]; NAME[1] = NAME[2]; NAME[2] = tmp; }
        var cLast = order[1], cMid = order[0];
        if (!lone && !isZero(rows[2][1])) steps.push({ akcja: 'usuwam', label: 'Usuwam ' + V[1] + ' z równania ' + NAME[2], math: eliminate(1, 1, [2]).join('\n'), formula: F });
        if (isZero(rows[2][cLast])) {
            // [EN] ostatnie równanie bez niewiadomych: 0 = c (sprzeczny) albo 0 = 0 (nieoznaczony)
            if (!rows[2].slice(0, 3).every(isZero)) throw new NotSupported();
            var none = !isZero(rows[2][3]);
            if (none && /0 = /.test(steps[steps.length - 1].math)) steps[steps.length - 1].label += ': wychodzi zdanie fałszywe'; // [EN] bramka SymPy pomija fałsz z założenia
            steps.push({ akcja: 'ostatnie-równanie', par: { zawsze: !none }, label: none ? 'Ostatnie równanie to zdanie fałszywe' : 'Ostatnie równanie jest zawsze prawdziwe', math: NAME[2] + ':  0 = ' + fmt(rows[2][3], ctx), formula: F });
            var t3 = none ? 'Brak rozwiązań' : 'Nieskończenie wiele rozwiązań';
            steps.push({ akcja: 'odpowiedź', label: 'Odpowiedź', math: t3 });
            return done('Układ równań', t3, null, steps);
        }
        steps.push({ akcja: 'schodkowy', label: 'Zapisuję układ schodkowy', math: rows.map(function (r, i) { return NAME[i] + ':  ' + eqText(r); }).join('\n'), formula: F }); // [EN] S154: nazwy, bo kolejność mogła się zmienić
        var val = [null, null, null];
        val[cLast] = div(rows[2][3], rows[2][cLast]);
        steps.push({ akcja: 'wyliczam', label: 'Wyliczam ' + V[cLast] + ' z równania ' + NAME[2], math: V[cLast] + ' = ' + (eq(rows[2][cLast], ONE) ? fmt(val[cLast], ctx) : quotSteps(rows[2][3], rows[2][cLast], ctx)), formula: F });
        var put = function (coef, txt, first) {
            if (isZero(coef)) return '';
            var abs = coef.n < 0n ? neg(coef) : coef, body = eq(abs, ONE) ? txt : /^[\d(]/.test(txt) ? fmt(abs, ctx) + ' · ' + txt : coefText(abs, ctx) + txt;
            return (first ? (coef.n < 0n ? '−' : '') : (coef.n < 0n ? ' − ' : ' + ')) + body;
        };
        var backIn = function (r, known) { // [EN] wstawiam znane liczby, reszta jako litery: −3y − 3 = −7
            var out = '', first = true;
            for (var j = 0; j < 3; j++) {
                if (isZero(r[j])) continue;
                out += put(r[j], known[j] ? fmtParen(val[j], ctx) : V[j], first); first = false;
            }
            return out + ' = ' + fmt(r[3], ctx);
        };
        var inner = function (src, u, val) {
            var pr = parseEquationParts(src.replace(/−/g, '-').replace(/·/g, '*'), {}), r = solveEquation(pr.lhs, pr.rhs);
            if (!r.explain) throw new NotSupported();
            return withInner(src, r.explain.steps.filter(function (st, i) { return i && st.label !== 'Sprawdzenie' && st.label !== 'Odpowiedź'; }), u, fmt(val, ctx));
        };
        [1, 0].forEach(function (i) {
            var ci = i ? cMid : 0, known = val.map(function (x) { return x !== null; });
            if (isZero(rows[i][ci])) throw new NotSupported();
            var named = [0, 1, 2].filter(function (j) { return known[j] && !isZero(rows[i][j]); }).map(function (j) { return V[j] + ' = ' + fmt(val[j], ctx); }).join(', ');
            var withV = backIn(rows[i], known);
            var rest = ZERO;
            for (var j = 0; j < 3; j++) if (known[j]) rest = add(rest, mul(rows[i][j], val[j]));
            val[ci] = div(sub(rows[i][3], rest), rows[i][ci]);
            var inV = inner(withV, V[ci], val[ci]);
            steps.push(named ? { akcja: 'wstawiam', label: 'Wstawiam ' + named + ' do równania ' + NAME[i], przed: eqText(rows[i]), math: inV.math, formula: F }
                : { akcja: 'wyliczam', label: 'Wyliczam ' + V[ci] + ' z równania ' + NAME[i], math: inV.math, formula: F }); // [EN] w tym równaniu nie ma już znanych liter
            steps = steps.concat(inV.rest);
        });
        var env = {}; V.forEach(function (v, j) { env[v] = val[j]; });
        parts.forEach(function (p) { if (!eq(evalExact(p.lhs, env), evalExact(p.rhs, env))) throw new NotSupported(); }); // [EN] bezpiecznik
        var plugged = function (n) { var m = n; V.forEach(function (v, j) { m = plugIn(m, v, val[j]); }); return show(m, ctx); };
        steps.push({ akcja: 'sprawdzenie', label: 'Sprawdzenie', math: parts.map(function (p) {
            var l = evalExact(p.lhs, env), lt = plugged(p.lhs), rt = plugged(p.rhs), m = p.lhs;
            V.forEach(function (v, j) { m = plugIn(m, v, val[j]); });
            return midValues(m, lt, fmt(l, ctx)) + (rt === fmt(l, ctx) ? '' : ' = ' + rt) + ' ✓';
        }).join('\n') });
        var lines = V.map(function (v, j) { return v + ' = ' + fmt(val[j], ctx); });
        steps.push({ akcja: 'odpowiedź', label: 'Odpowiedź', math: lines.join('\n') });
        return done('Układ równań', lines.join(', '), null, steps);
    }

    function solveForVariable(diff, v, steps, ctx) { // [EN] kilka zmiennych: tylko liniowo względem v
        var a = ZERO, others = [];
        diff.forEach(function (t) {
            var p = t.e[v] || 0;
            if (p > 1 || (p === 1 && Object.keys(t.e).length > 1)) throw new NotSupported();
            if (p === 1) a = t.c; else others.push({ c: neg(t.c), e: t.e });
        });
        if (isZero(a)) throw new NotSupported();
        var rest = showTerms(others, ctx);
        steps.push({ akcja: 'wyznaczam', label: 'Wyznaczam ' + v + ': resztę przenoszę na prawą stronę', math: polyText([ZERO, a], v, ctx) + ' = ' + rest });
        var res = others.map(function (t) { return { c: div(t.c, a), e: t.e }; });
        var text = v + ' = ' + showTerms(res, ctx);
        if (!eq(a, ONE)) steps.push({ akcja: 'dzielę', label: 'Dzielę obie strony przez ' + fmt(a, ctx), math: text });
        return done('Równanie', text, null, steps);
    }

    // [EN] drzewo z liczbą w miejscu zmiennej; 5x → 5 · 2 (bez sklejania), liczba ujemna w nawiasie
    function plugIn(n, v, r) {
        if (n.k === 'var' && n.v === v) return { k: 'num', v: r, paren: r.n < 0n || !isInt(r), frac: !isInt(r) };
        if (!n.a) return n;
        var out = {};
        Object.keys(n).forEach(function (key) { out[key] = n[key]; });
        out.a = plugIn(n.a, v, r);
        if (n.b) out.b = plugIn(n.b, v, r);
        if (n.k === 'mul' && n.implicit && ((out.b.k === 'num' && !out.b.paren) || leftVar(n.b, v) || (n.a.k === 'var' && n.a.v === v))) out.implicit = false;
        return out;
    }
    function leftVar(n, v) { // [EN] czy zapis zaczyna się od zmiennej v (6x² → 6 · 1², nie 61²)
        while (n && !n.paren && n.k !== 'sqrt' && n.k !== 'fn' && n.k !== 'neg' && n.a) n = n.a;
        return !!n && !n.paren && n.k === 'var' && n.v === v;
    }
    /** krok „Sprawdzenie”; długi rachunek (≥ 4 znaki „=” po jednej stronie) chowa się pod „Pokaż, jak” @param {{head: string, L: string, P: string}[]} rows */
    function checkStep(rows) {
        var row = function (x, L, P) { return x.head + ':  L = ' + L + ',  P = ' + P; }, end = function (t) { return t.split(' = ').pop(); };
        var full = rows.map(function (x) { return row(x, x.L, x.P); });
        if (!rows.some(function (x) { return [x.L, x.P].some(function (t) { return t.split(' = ').length > 3; }); })) return { akcja: 'sprawdzenie', label: 'Sprawdzenie', math: full.map(function (t) { return t + ' ✓'; }).join('\n') };
        return { akcja: 'sprawdzenie', label: 'Sprawdzenie', math: rows.map(function (x) { return row(x, end(x.L), end(x.P)) + ' ✓'; }).join('\n'), how: [{ akcja: 'liczę-strony', label: 'Liczę obie strony', math: full.join('\n') }] };
    }
    function finishSolutions(sol, v, lhs, rhs, steps, ctx) {
        var seen = {}, list = [];
        sol.forEach(function (s) {
            var value = s.r ? toNum(s.r) : s.value;
            var key = value.toPrecision(12);
            if (seen[key]) return;
            seen[key] = 1;
            list.push({ r: s.r, value: value, text: s.r ? fmt(s.r, ctx) : s.text });
        });
        list.sort(function (x, y) { return x.value - y.value; });
        list.forEach(function (s) { // [EN] bezpiecznik: wynik musi spełniać oryginał
            var env = {}; env[v] = s.value;
            var l = evalNum(lhs, env), r = evalNum(rhs, env);
            if (!isFinite(l) || !isFinite(r) || Math.abs(l - r) > 1e-6 * (1 + Math.abs(l) + Math.abs(r))) throw new NotSupported();
        });
        if (!list.length) return done('Równanie', 'Brak rozwiązań rzeczywistych', null, steps);
        var check = list.filter(function (s) { return s.r; }).map(function (s) {
            var env = {}; env[v] = s.r;
            var a = evalExact(lhs, env), b = evalExact(rhs, env);
            if (!eq(a, b)) throw new NotSupported();
            // [EN] widać podstawienie: L = 3(5 − 2) = 9, nie samo L = 9
            var side = function (n, val) { return levelSide(plugIn(n, v, s.r), fmt(val, ctx), !isInt(s.r), ctx); };
            return { head: v + ' = ' + s.text, L: side(lhs, a), P: side(rhs, b) };
        });
        if (check.length && !ctx.noCheck) steps.push(checkStep(check));
        var text = list.length === 1
            ? v + ' = ' + list[0].text
            : list.map(function (s, i) { return (v.length > 1 ? v : v + sub_(i + 1)) + ' = ' + s.text; }).join(', ');
        steps.push({ akcja: 'odpowiedź', label: 'Odpowiedź', math: text.split(', ').join('\n') });
        if (text.length > 34) { // [EN] na ekranik przybliżenie; dokładna postać jest w krokach
            text = list.map(function (s, i) {
                return (list.length > 1 && v.length === 1 ? v + sub_(i + 1) : v) + ' ≈ ' + fmtApprox(s.value);
            }).join(', ');
        }
        return done('Równanie', text, list.length === 1 ? list[0].value : null, steps);
    }

    // ── Upraszczanie i rozkład ───────────────────────────────
    function simplify(ast) {
        var ctx = { dec: hasDecimal(ast) };
        var frac = ast.k === 'div' && !ast.colon ? simplifyFraction(ast, ctx) : null;
        if (frac) return typ(frac, 'upraszczanie-ułamka');
        var start = show(ast, ctx);
        var steps = [{ akcja: 'zadanie', label: 'Wyrażenie', math: start }];
        var raw = termsOf(ast);
        var opened = showTerms(raw, ctx, true);
        var final = showTerms(collect(raw), ctx);
        if (hasParenGroup(ast) && opened !== start && opened !== final) {
            // [EN] (a + b)² → wzór skróconego mnożenia w dymku (słownik: kwadrat-sumy)
            var sq = squareByFormula(ast, ctx);
            if (sq) { // [EN] (x + 3)² = ⟦x² + 2 · x · 3 + 3²⟧: kolor na tym, co mówi wzór z dymku (S50)
                steps.push({ akcja: 'kwadrat-nawiasu', label: sq.minus ? 'Rozpisuję kwadrat różnicy' : 'Rozpisuję kwadrat sumy', math: sq.text, formula: { id: sq.minus ? 'kwadrat-roznicy' : 'kwadrat-sumy', here: sq.here } });
                if (final !== sq.plain) steps.push({ akcja: 'mnożę-potęguję', label: /\n/.test(sq.text) ? 'Mnożę, potęguję i redukuję wyrazy podobne' : 'Mnożę i potęguję', math: final });
                return done('Upraszczanie', final, null, steps);
            }
            steps.push(hasSquaredSum(ast) ? { akcja: 'kwadrat-nawiasu', label: 'Rozpisuję kwadrat sumy', math: underlineSquare(ast, opened, ctx), formula: { id: 'kwadrat-sumy' } } : { akcja: 'nawiasy', label: 'Opuszczam nawiasy', math: opened });
        }
        if (final !== steps[steps.length - 1].math.replace(/[⟦⟧⦃⦄⦅⦆]/g, '')) {
            steps.push({ akcja: 'redukuję', label: 'Redukuję wyrazy podobne', math: final });
        }
        return done('Upraszczanie', final, null, steps);
    }

    // [EN] ułamek wielomianów: rozkład szkolny licznika i mianownika, skrócenie wspólnych czynników, zastrzeżenie x ≠ … z pierwotnego mianownika.
    // null = zostaje stare zachowanie (nic się nie skraca, mianownik ma niewymierne zera, wiele zmiennych)
    function simplifyFraction(ast, ctx) {
        try {
            var tn = collect(termsOf(ast.a)), td = collect(termsOf(ast.b)), vs = varsOf(tn.concat(td));
            if (vs.length !== 1 || !varsOf(td).length) return null;
            var v = vs[0], cn = coefs(tn, v), cd = coefs(td, v);
            if (cn.length < 1 || cd.length < 2 || (cn.length === 1 && isZero(cn[0]))) return null;
            var steps = [{ akcja: 'zadanie', label: 'Wyrażenie', math: show(ast, ctx) }];
            var den0Text = show(ast.b, ctx).replace(/^\((.*)\)$/, '$1');
            var side = function (c, name) {
                var sf = schoolFactor(c, v, ctx);
                if (sf) {
                    sf.steps.forEach(function (st) { var o = /** @type {typeof st} */ ({}); for (var key in st) o[key] = st[key]; o.label += name; steps.push(o); });
                    // [EN] nawiasy o całkowitych, względnie pierwszych współczynnikach i dodatnim początku (2x − 1, nie x − 1/2); liczba idzie do k
                    var kp = sf.k, lv = sf.leaves.map(function (l) {
                        var L = l.c.reduce(function (a, x) { return (a * x.d) / gcd(a, x.d); }, 1n);
                        var gg = l.c.reduce(function (a, x) { return gcd(a, mul(x, R(L)).n); }, 0n), u = R(l.c[l.c.length - 1].n < 0n ? -gg : gg, L);
                        kp = mul(kp, powR(u, l.n));
                        return { c: l.c.map(function (x) { return div(x, u); }), n: l.n };
                    }).reduce(function (out, l) { // [EN] (x − 1)(x − 1)² z Hornera to jeden czynnik (x − 1)³, inaczej skróciłby się tylko raz
                        var twin = out.filter(function (o) { return o.c.length === l.c.length && o.c.every(function (x, j) { return eq(x, l.c[j]); }); })[0];
                        if (twin) twin.n += l.n; else out.push(l);
                        return out;
                    }, /** @type {{c: Rat[], n: number}[]} */ ([]));
                    var was = sfText(sf.k, sf.leaves, v, ctx), now = sfText(kp, lv, v, ctx);
                    if (now !== was) steps.push({ akcja: 'rozkładam', label: 'Porządkuję czynniki' + name, math: was + ' = ' + now });
                    return { k: kp, f: lv };
                }
                var top = c[c.length - 1];
                if (c.length === 2) { // [EN] liniowy: liczba (lub minus) przed nawias jawnie, nie po cichu
                    var den0 = c.reduce(function (l, x) { return (l * x.d) / gcd(l, x.d); }, 1n);
                    var g = c.reduce(function (acc, x) { return gcd(acc, mul(x, R(den0)).n); }, 0n), head = R(top.n < 0n ? -g : g, den0);
                    if (!eq(head, ONE) && !isZero(c[0])) { // [EN] samo 2x: „2x = 2(x)” niczego nie pokazuje
                        var minus = eq(head, neg(ONE)), restC = c.map(function (x) { return div(x, head); });
                        steps.push({ akcja: 'rozkładam', label: (minus ? 'Wyłączam minus przed nawias' : 'Wyłączam wspólny czynnik przed nawias') + name,
                            math: (name === ' w mianowniku' ? den0Text : polyText(c, v, ctx)) + ' = ⟦' + sfK(head, ctx) + '(' + polyText(restC, v, ctx) + ')⟧',
                            formula: { id: 'wylaczanie-przed-nawias', here: 'a = ' + fmt(head, ctx) } });
                    }
                    return { k: head, f: [{ c: c.map(function (x) { return div(x, head); }), n: 1 }] };
                }
                return { k: top, f: c.length > 1 ? [{ c: c.map(function (x) { return div(x, top); }), n: 1 }] : [] };
            };
            var N = side(cn, ' w liczniku'), D = side(cd, ' w mianowniku');
            var zeros = [];
            for (var i = 0; i < D.f.length; i++) {
                var f = D.f[i].c;
                if (f.length === 2) zeros.push(neg(div(f[0], f[1])));
                else if (f.length > 3 || sub(mul(f[1], f[1]), mul(R(4), mul(f[0], f[2]))).n >= 0n) return null; // [EN] niewymierne (lub nieznane) zera mianownika
            }
            zeros.sort(cmp);
            var k = div(N.k, D.k), nl = N.f.map(function (x) { return { c: x.c, n: x.n }; }), dl = D.f.map(function (x) { return { c: x.c, n: x.n }; });
            var same = function (a, b) { return a.length === b.length && a.every(function (x, j) { return eq(x, b[j]); }); };
            var cancel = [];
            dl.forEach(function (d) {
                var m = nl.filter(function (x) { return same(x.c, d.c); })[0], t = m ? Math.min(m.n, d.n) : 0;
                if (t) { m.n -= t; d.n -= t; cancel.push({ c: d.c, n: t }); }
            });
            if (!cancel.length) return null;
            var live = function (l) { return l.filter(function (x) { return x.n > 0; }); };
            var fr = function (a, b) {
                var nt = !a.length ? fmt(R(k.n), ctx) : a.length === 1 && a[0].n === 1 && eq(R(k.n), ONE) && !b.length && eq(R(k.d), ONE) ? polyText(a[0].c, v, ctx) : sfText(R(k.n), a, v, ctx); // [EN] pojedynczy czynnik bez nawiasu: x − 2
                if (k.n < 0n && (b.length || !eq(R(k.d), ONE)) && (a.length > 1 || (a.length && a[0].n > 1))) nt = '−(' + sfText(R(-k.n), a, v, ctx) + ')'; // [EN] minus przed całym licznikiem
                if (!b.length && eq(R(k.d), ONE)) return nt;
                var dt = b.length ? sfText(R(k.d), b, v, ctx) : fmt(R(k.d), ctx);
                return nt + '/' + (!b.length || (eq(R(k.d), ONE) && b.length === 1) ? dt : '(' + dt + ')');
            };
            var ne = N.f.map(function (x) { return { c: x.c, n: x.n }; }), de = D.f.map(function (x) { return { c: x.c, n: x.n }; });
            var unit = function (q) { return eq(q, ONE) || eq(q, neg(ONE)); };
            // [EN] obie strony z własną liczbą (0,25(…)/(0,5(…))): zapis taki, jak w krokach rozkładu, nie od razu podzielony
            var lhs = !unit(N.k) && !unit(D.k) ? sfText(N.k, ne, v, ctx) + '/(' + sfText(D.k, de, v, ctx) + ')' : fr(ne, de);
            if (zeros.length) steps.push({ akcja: 'zastrzegam', label: 'Zastrzegam dziedzinę', math: den0Text + ' ≠ 0\n' + zeros.map(function (z) { return v + ' ≠ ' + fmt(z, ctx); }).join(', ') });
            var tag = zeros.length ? ' (dla ' + zeros.map(function (z) { return v + ' ≠ ' + fmt(z, ctx); }).join(', ') + ')' : '';
            var cur = lhs;
            cancel.forEach(function (cc, j) {
                var ni = ne.filter(function (x) { return same(x.c, cc.c); })[0], di = de.filter(function (x) { return same(x.c, cc.c); })[0];
                ni.n -= cc.n; di.n -= cc.n;
                var nxt = fr(live(ne), live(de));
                var ln = live(ne), lastC = j === cancel.length - 1;
                if (lastC && ctx.dec && !live(de).length && ln.length === 1 && ln[0].n === 1 && ln[0].c.length === 2 && !isInt(k)) { // [EN] 0,5(2x + 1) → x + 0,5
                    var ex = polyText(ln[0].c.map(function (x) { return mul(x, k); }), v, ctx);
                    nxt = nxt + ' = ' + ex;
                    steps.push({ akcja: 'skracam', label: 'Skracam ' + sfPiece(cc.c, cc.n, v, ctx), math: cur + ' = ⟦' + nxt + tag + '⟧' });
                    cur = ex;
                    return;
                }
                steps.push({ akcja: 'skracam', label: 'Skracam ' + sfPiece(cc.c, cc.n, v, ctx), math: cur + ' = ⟦' + nxt + (lastC ? tag : '') + '⟧' });
                cur = nxt;
            });
            return done('Upraszczanie', cur + tag, null, steps);
        } catch (e) { if (e instanceof NotSupported) return null; throw e; }
    }
    function underlineSquare(ast, opened, ctx) { // [EN] (x + 1)² + 2x → ⟦x² + x + x + 1⟧ + 2x
        if ((ast.k === 'add' || ast.k === 'sub') && hasSquaredSum(ast.a) && !hasSquaredSum(ast.b)) {
            var pre = showTerms(termsOf(ast.a), ctx, true);
            if (opened.indexOf(pre) === 0) return '⟦' + pre + '⟧' + opened.slice(pre.length);
        }
        return '⟦' + opened + '⟧';
    }
    // [EN] (a ± b)² samo albo z resztą (+ 2x): zapis ze wzoru a² ± 2 · a · b + b²; null, gdy a, b nie są prostymi wyrazami
    function squareByFormula(ast, ctx) {
        var sqNode = function (n) { return n.k === 'pow' && (n.a.k === 'add' || n.a.k === 'sub') && n.b.k === 'num' && eq(n.b.v, R(2)) ? n : null; };
        var whole = sqNode(ast), lead = !whole && (ast.k === 'add' || ast.k === 'sub') && sqNode(ast.a) && !hasSquaredSum(ast.b) ? sqNode(ast.a) : null;
        var n = whole || lead;
        if (!n) return null;
        var simple = function (x) { return x.k === 'num' || x.k === 'var' || (x.k === 'mul' && (x.a.k === 'num' || x.a.k === 'var') && x.b.k === 'var'); };
        if (!simple(n.a.a) || !simple(n.a.b) || (n.a.b.k === 'num' && n.a.b.v.n < 0n)) return null;
        var A = show(n.a.a, ctx), B = show(n.a.b, ctx), minus = n.a.k === 'sub';
        var sqr = function (x, t) { return x.k === 'num' || x.k === 'var' ? t + '²' : '(' + t + ')²'; };
        var body = sqr(n.a.a, A) + (minus ? ' − ' : ' + ') + '2 · ' + A + ' · ' + B + ' + ' + sqr(n.a.b, B);
        var rest = lead ? show(ast, ctx).slice(show(n, ctx).length) : '';
        return { text: show(n, ctx) + ' = ⟦' + body + '⟧' + (rest ? '\n' + show(ast, ctx) + ' = ' + body + rest : ''), plain: body + rest, here: 'a = ' + A + ', b = ' + B, minus: minus };
    }
    function hasSquaredSum(n) {
        if (n.k === 'pow' && (n.a.k === 'add' || n.a.k === 'sub') && n.b.k === 'num' && eq(n.b.v, R(2))) return true;
        return (n.a ? hasSquaredSum(n.a) : false) || (n.b ? hasSquaredSum(n.b) : false);
    }
    // ── Rozkład jak w szkole (spec 2026-11-24-rozklad-szkolny): wspólny czynnik, wzory skróconego mnożenia,
    // suma i iloczyn / delta, grupowanie, t = x², na końcu Horner. Każdy czynnik stopnia ≥ 2 przechodzi tę samą listę.
    function cbrtExact(a) { // [EN] pierwiastek sześcienny wymierny (a ≥ 0) albo null
        var f = function (n) {
            var x = BigInt(Math.round(Math.cbrt(Number(n))));
            for (var d = -1n; d <= 1n; d++) if ((x + d) ** 3n === n) return x + d;
            return null;
        };
        var p = f(a.n), q = f(a.d);
        return p !== null && q !== null ? R(p, q) : null;
    }
    function monoC(a, k) { var out = []; for (var i = 0; i < k; i++) out.push(ZERO); out.push(a); return out; } // [EN] a·x^k jako współczynniki
    function sfNum(q, ctx) { var t = fmt(q, ctx); return /[/−]/.test(t) ? '(' + t + ')' : t; } // [EN] liczba pod potęgą/w iloczynie
    function sfBase(p, k, v, ctx) { var t = polyText(monoC(p, k), v, ctx); return t === v ? v : '(' + t + ')'; } // [EN] x, (2x), (x²)
    function sfK(k, ctx) { // [EN] liczba przed iloczynem: 2, −, (1/2), −(1/2) — ułamek w nawiasie, żeby nie skleił się z nawiasem; dziesiętny bez (0,5(x − 2))
        if (eq(k, ONE)) return '';
        if (eq(k, neg(ONE))) return '−';
        var t = fmtAbs(k, ctx);
        return (k.n < 0n ? '−' : '') + (/\//.test(t) ? '(' + t + ')' : t);
    }
    function sfPiece(c, n, v, ctx) { // [EN] czynnik w iloczynie: x, x², (x − 2), (x − 3)²
        var t = c.length === 2 && isZero(c[0]) && eq(c[1], ONE) ? v : '(' + polyText(c, v, ctx) + ')';
        return n > 1 ? t + sup(n) : t;
    }
    function sfText(k, leaves, v, ctx) { // [EN] te same nawiasy razem: (x − 1)(x − 1) → (x − 1)²
        var merged = [];
        leaves.forEach(function (l) {
            var same = merged.filter(function (m) { return m.c.length === l.c.length && m.c.every(function (x, i) { return eq(x, l.c[i]); }); })[0];
            if (same) same.n += l.n; else merged.push({ c: l.c, n: l.n });
        });
        return sfK(k, ctx) + merged.map(function (l) { return sfPiece(l.c, l.n, v, ctx); }).join('');
    }
    function sfStage(c, v, ctx) { // [EN] jedna próba z listy; {steps, k, pieces, used} albo null; c = k · Π pieces^n
        var P = polyText(c, v, ctx), deg = c.length - 1, nz = c.filter(function (x) { return !isZero(x); }).length;
        if (nz < 2) return null;
        // 1. wspólny czynnik: liczba (także ułamek, żeby w nawiasie zostały liczby całkowite) i potęga zmiennej
        var den0 = c.reduce(function (l, x) { return (l * x.d) / gcd(l, x.d); }, 1n);
        var g = c.reduce(function (acc, x) { return gcd(acc, mul(x, R(den0)).n); }, 0n);
        var head = R(c[deg].n < 0n ? -g : g, den0), m = c.findIndex(function (x) { return !isZero(x); });
        if (!eq(head, ONE) || m > 0) {
            var rest = c.slice(m).map(function (x) { return div(x, head); });
            var e = {}; if (m) e[v] = m;
            var preT = sfK(head, ctx) + (m ? polyText(monoC(ONE, m), v, ctx) : ''), pre = preT === '' ? '1' : preT === '−' ? '−1' : preT;
            return {
                steps: [{ label: 'Wyłączam wspólny czynnik przed nawias', math: P + ' = ⟦' + preT + '(' + polyText(rest, v, ctx) + ')⟧', formula: { id: 'wylaczanie-przed-nawias', here: 'a = ' + pre } }],
                k: head, pieces: (m ? [{ c: [ZERO, ONE], n: m }] : []).concat([{ c: rest, n: 1 }]), used: ['wspolny']
            };
        }
        var lc = c[deg], c0 = c[0];
        // 2. wzory skróconego mnożenia czytane wstecz
        if (nz === 2) {
            var p2 = sqrtExact(lc), q2 = sqrtExact(neg(c0));
            if (deg % 2 === 0 && p2 && q2) {
                var h = deg / 2, A = sfBase(p2, h, v, ctx), minus = monoC(p2, h), plus = monoC(p2, h);
                minus[0] = neg(q2); plus[0] = q2;
                return {
                    steps: [{ label: 'Rozkładam różnicę kwadratów', math: P + ' = ' + A + '² − ' + sfNum(q2, ctx) + '² = ⟦(' + polyText(minus, v, ctx) + ')(' + polyText(plus, v, ctx) + ')⟧',
                        formula: { id: 'roznica-kwadratow', here: 'a = ' + polyText(monoC(p2, h), v, ctx) + ', b = ' + fmt(q2, ctx) } }],
                    k: ONE, pieces: [{ c: minus, n: 1 }, { c: plus, n: 1 }], used: ['roznica-kwadratow']
                };
            }
            var p3 = cbrtExact(lc), q3 = cbrtExact(c0.n < 0n ? neg(c0) : c0);
            if (deg === 3 && p3 && q3) {
                var diff = c0.n < 0n, s = diff ? neg(q3) : q3;
                var lin = [s, p3], quad = [mul(q3, q3), mul(neg(s), p3), mul(p3, p3)];
                return {
                    steps: [{ label: diff ? 'Rozkładam różnicę sześcianów' : 'Rozkładam sumę sześcianów',
                        math: P + ' = ' + sfBase(p3, 1, v, ctx) + '³ ' + (diff ? '−' : '+') + ' ' + sfNum(q3, ctx) + '³ = ⟦(' + polyText(lin, v, ctx) + ')(' + polyText(quad, v, ctx) + ')⟧',
                        formula: { id: diff ? 'roznica-szescianow' : 'suma-szescianow', here: 'a = ' + polyText([ZERO, p3], v, ctx) + ', b = ' + fmt(q3, ctx) } }],
                    k: ONE, pieces: [{ c: lin, n: 1 }, { c: quad, n: 1 }], used: [diff ? 'roznica-szescianow' : 'suma-szescianow']
                };
            }
            return null;
        }
        // 2–3. trójmian kwadratowy: kwadrat sumy/różnicy, suma i iloczyn, delta
        if (deg === 2) {
            var b = c[1], ps = sqrtExact(lc), qs = sqrtExact(c0);
            if (ps && qs && (eq(b, mul(R(2), mul(ps, qs))) || eq(b, mul(R(-2), mul(ps, qs))))) {
                var plusSq = b.n > 0n, sq = plusSq ? qs : neg(qs), Ab = polyText([ZERO, ps], v, ctx);
                return {
                    steps: [{ label: plusSq ? 'Zwijam kwadrat sumy' : 'Zwijam kwadrat różnicy',
                        math: P + ' = ' + sfBase(ps, 1, v, ctx) + '² ' + (plusSq ? '+' : '−') + ' 2 · ' + Ab + ' · ' + sfNum(qs, ctx) + ' + ' + sfNum(qs, ctx) + '² = ⟦(' + polyText([sq, ps], v, ctx) + ')²⟧',
                        formula: { id: plusSq ? 'kwadrat-sumy' : 'kwadrat-roznicy', here: 'a = ' + Ab + ', b = ' + fmt(qs, ctx) } }],
                    k: ONE, pieces: [{ c: [sq, ps], n: 2 }], used: [plusSq ? 'kwadrat-sumy' : 'kwadrat-roznicy']
                };
            }
            var delta = sub(mul(b, b), mul(R(4), mul(lc, c0))), root = sqrtExact(delta);
            if (!root || isZero(c0) || isZero(b)) return null;
            var twoA = mul(R(2), lc), r1 = div(sub(neg(b), root), twoA), r2 = div(add(neg(b), root), twoA);
            var abs = function (r) { return r.n < 0n ? neg(r) : r; };
            if ((cmp(abs(r2), abs(r1)) || cmp(r1, r2)) < 0) { var sw = r1; r1 = r2; r2 = sw; } // [EN] kolejność jak w wyniku: (x − 1)(x + 4), (x − 2)(x + 2)
            var lf = function (r) { return [neg(r), ONE]; };
            var fac = '(' + polyText(lf(r1), v, ctx) + ')(' + polyText(lf(r2), v, ctx) + ')';
            if (eq(lc, ONE) && isInt(r1) && isInt(r2) && !eq(r1, r2) && !_sfNoVieta) {
                var S1 = neg(b), sub1 = v + '₁', sub2 = v + '₂';
                return {
                    steps: [
                        { label: 'Szukam dwóch liczb o sumie ' + fmt(S1, ctx) + ' i iloczynie ' + fmt(c0, ctx),
                            math: vietaMath(b, S1, c0, v, ctx, fmt(r1, ctx) + ' + ' + sfNum(r2, ctx) + ' = ' + fmt(S1, ctx) + ', ' + fmt(r1, ctx) + ' · ' + sfNum(r2, ctx) + ' = ' + fmt(c0, ctx)),
                            formula: { id: 'wzory-viete', here: 'a = 1, b = ' + fmt(b, ctx) + ', c = ' + fmt(c0, ctx) } },
                        { label: 'Zapisuję postać iloczynową', math: P + ' = ⟦' + fac + '⟧', formula: { id: 'postac-iloczynowa' } }
                    ],
                    k: ONE, pieces: [{ c: lf(r1), n: 1 }, { c: lf(r2), n: 1 }], used: ['viete']
                };
            }
            var qsteps = [];
            solveQuadratic(c, v, qsteps, ctx, []);
            var one = eq(r1, r2);
            qsteps.push({ label: 'Zapisuję postać iloczynową', math: P + ' = ' + sfK(lc, ctx) + '⟦' + (one ? sfPiece(lf(r1), 2, v, ctx) : fac) + '⟧', formula: { id: 'postac-iloczynowa' } });
            return { steps: qsteps, k: lc, pieces: one ? [{ c: lf(r1), n: 2 }] : [{ c: lf(r1), n: 1 }, { c: lf(r2), n: 1 }], used: ['delta'] };
        }
        var ex = []; // [EN] wykładniki niezerowych wyrazów, od najwyższego
        for (var i = deg; i >= 0; i--) if (!isZero(c[i])) ex.push(i);
        // 4. grupowanie: (pierwsze dwa) + (ostatnie dwa) z tym samym nawiasem
        if (nz === 4 && ex[0] - ex[1] === ex[2]) {
            var d = ex[2], A0 = monoC(c[ex[0]], d); A0[0] = c[ex[1]];
            var den = A0.reduce(function (l, x) { return (l * x.d) / gcd(l, x.d); }, 1n);
            var mA = R(A0.reduce(function (acc, x) { return gcd(acc, mul(x, R(den)).n); }, 0n), den);
            var Ap = A0.map(function (x) { return div(x, mA); }), kk = div(c[d], Ap[d]);
            if (eq(c[0], mul(kk, Ap[0]))) {
                var br = '(' + polyText(Ap, v, ctx) + ')', top = monoC(c[ex[0]], ex[0]), bot = monoC(c[d], d);
                top[ex[1]] = c[ex[1]]; bot[0] = c[0];
                var kAbs = kk.n < 0n ? neg(kk) : kk, g2 = (kk.n < 0n ? ' − ' : ' + ') + (eq(kAbs, ONE) ? '1 · ' : sfNum(kAbs, ctx)) + br; // [EN] jedynka widoczna: x²(x − 2) + 1 · (x − 2) (S128)
                var g1 = polyText(monoC(mA, ex[1]), v, ctx) + br, other = monoC(mA, ex[1]); other[0] = kk;
                return {
                    steps: [
                        { label: 'Grupuję wyrazy w pary', math: (bot[d].n < 0n ? polyText(bot, v, ctx) + ' = −(' + polyText(bot.map(neg), v, ctx) + ')\n' : '') + P + ' = ⦃(' + polyText(top, v, ctx) + ')⦄' + (bot[d].n < 0n ? ' − ⦅(' + polyText(bot.map(neg), v, ctx) : ' + ⦅(' + polyText(bot, v, ctx)) + ')⦆ = ⟦⦃' + g1 + '⦄ ⦅' + g2.trim() + '⦆⟧' /* [EN] S167: para → jej postać po wyłączeniu, ten sam kolor */, formula: { id: 'grupowanie-wyrazow' } },
                        { label: 'Wyłączam wspólny nawias', math: g1 + g2 + ' = ⟦' + br + '(' + polyText(other, v, ctx) + ')⟧', formula: { id: 'wylaczanie-przed-nawias', here: 'a = ' + br } }
                    ],
                    k: ONE, pieces: [{ c: Ap, n: 1 }, { c: other, n: 1 }], used: ['grupowanie']
                };
            }
        }
        // 5. podstawienie t = x^k (wyrazy x^2k, x^k i liczba)
        if (nz === 3 && ex[2] === 0 && ex[0] === 2 * ex[1] && ex[1] >= 2) {
            var kx = ex[1], tv = v === 't' ? 'u' : 't', ct = [c[0], c[kx], c[2 * kx]];
            var sub_t = schoolTree(ct, tv, ctx);
            if (sub_t) {
                var back = function (q) { var out = []; q.forEach(function (x, j) { if (j) for (var z = 1; z < kx; z++) out.push(ZERO); out.push(x); }); return out; };
                var leaves = sub_t.leaves.map(function (l) { return { c: back(l.c), n: l.n }; });
                var powT = polyText(monoC(ONE, kx), v, ctx);
                return {
                    steps: [{ label: 'Podstawiam ' + tv + ' w miejsce ' + powT, math: tv + ' = ' + powT + '\n' + P + ' = ⟦' + polyText(ct, tv, ctx) + '⟧', formula: { id: 'podstawienie-t' } }]
                        .concat(sub_t.steps, [{ label: 'Wracam do ' + v, math: sfText(sub_t.k, sub_t.leaves, tv, ctx) + ' = ⟦' + sfText(sub_t.k, leaves, v, ctx) + '⟧', formula: { id: 'podstawienie-t' } }]),
                    k: sub_t.k, pieces: leaves, used: ['podstawienie-t'].concat(sub_t.used)
                };
            }
        }
        // 6. schemat Hornera, gdy jest pierwiastek wymierny
        var rr = deg >= 3 ? rationalRoot(c) : null;
        if (!rr) return null;
        return { steps: hornerSteps(c, v, ctx, rr), k: ONE, pieces: [{ c: [neg(rr), ONE], n: 1 }, { c: deflate(c, rr), n: 1 }], used: ['horner'] };
    }
    function schoolTree(c, v, ctx) { // [EN] rekurencja po czynnikach; {steps, used, k, leaves} albo null, gdy nic się nie rozłożyło
        var steps = [], used = [];
        var grow = function (q, n) {
            var st = q.length >= 3 ? sfStage(q, v, ctx) : null;
            if (!st) return { k: ONE, leaves: [{ c: q, n: n }] };
            steps.push.apply(steps, st.steps);
            st.used.forEach(function (u) { if (used.indexOf(u) < 0) used.push(u); });
            var k = powR(st.k, n), leaves = [];
            st.pieces.forEach(function (p) { var gr = grow(p.c, p.n * n); k = mul(k, gr.k); leaves = leaves.concat(gr.leaves); });
            return { k: k, leaves: leaves };
        };
        var t = grow(c, 1);
        return steps.length ? { steps: steps, used: used, k: t.k, leaves: t.leaves } : null;
    }
    // [EN] wynik: {steps, factors: [{c (moniczny, rosnąco), n}], lead, used, text} albo null; c = lead · Π factors^n
    function schoolFactor(c, v, ctx) {
        c = c.slice();
        while (c.length > 1 && isZero(c[c.length - 1])) c.pop();
        if (c.length < 3) return null;
        var t = schoolTree(c, v, ctx);
        if (!t) return null;
        var text = sfText(t.k, t.leaves, v, ctx), lead = t.k, factors = [];
        var last = t.steps[t.steps.length - 1].math.split(' = ').pop().replace(/[⟦⟧⦃⦄⦅⦆]/g, '');
        if (last !== text) t.steps.push({ label: 'Składam całość', math: polyText(c, v, ctx) + ' = ' + text });
        // [EN] liczba przed iloczynem wchodzi do nawiasu z ułamkiem, gdy mianownik ją dzieli: 2(x − 1/2) → (2x − 1)
        var kk = t.k, inLeaves = t.leaves.map(function (l) {
            if (l.c.length !== 2 || !isInt(kk) || l.c.every(isInt)) return l;
            var m = l.c.reduce(function (acc, x) { return (acc * x.d) / gcd(acc, x.d); }, 1n), mn = m ** BigInt(l.n);
            if (kk.n % mn !== 0n) return l;
            kk = R(kk.n / mn);
            return { c: l.c.map(function (x) { return mul(x, R(m)); }), n: l.n };
        });
        var absorbed = sfText(kk, inLeaves, v, ctx);
        if (absorbed !== text) { t.steps.push({ label: 'Wciągam liczbę do nawiasu', math: text + ' = ' + absorbed }); text = absorbed; }
        t.leaves.forEach(function (l) {
            var lc = l.c[l.c.length - 1], mc = l.c.map(function (x) { return div(x, lc); });
            lead = mul(lead, powR(lc, l.n));
            var same = factors.filter(function (f) { return f.c.length === mc.length && f.c.every(function (x, i) { return eq(x, mc[i]); }); })[0];
            if (same) same.n += l.n; else factors.push({ c: mc, n: l.n });
        });
        return { steps: t.steps, factors: factors, lead: lead, used: t.used, text: text, k: kk, leaves: inLeaves }; // [EN] k · Π leaves = postać z text
    }
    function primeSteps(n, minus) { // [EN] rozłóż 84: dzielenie przez kolejne liczby pierwsze; minus (−84) dopisany przed wynik
        var ps = primeFactors(n), lines = [], cur = n, m = minus ? '−' : '';
        ps.forEach(function (p) { lines.push(cur + ' : ' + p + ' = ' + (cur / p)); cur /= p; });
        var cnt = [];
        ps.forEach(function (p) { var l = cnt[cnt.length - 1]; if (l && l.p === p) l.k++; else cnt.push({ p: p, k: 1 }); });
        var text = cnt.map(function (q) { return q.p + (q.k > 1 ? sup(q.k) : ''); }).join(' · ');
        var flat = ps.join(' · ');
        var steps = [{ label: 'Liczba', math: m + n }];
        if (minus) steps.push({ label: 'Odkładam minus', math: '−' + n + ' = −1 · ' + n });
        steps.push({ label: 'Dzielę przez kolejne liczby pierwsze', math: lines.join('\n') });
        steps.push({ label: 'Zbieram czynniki pierwsze', math: m + n + ' = ' + m + (flat === text ? text : flat + ' = ' + m + text) });
        return done('Rozkład na czynniki pierwsze', m + text, null, steps);
    }
    // [EN] „rozłóż” trójmianu: suma i iloczyn (Viète) albo delta — dwa sposoby jak przy równaniu kwadratowym (2026-12-02)
    var _sfNoVieta = false;
    function factorize(ast) {
        var a = factorizeOnce(ast), st = a && a.explain && a.explain.steps;
        if (!st || !st.some(function (x) { return x.formula && x.formula.id === 'wzory-viete'; })) return a;
        var b;
        _sfNoVieta = true;
        try { b = factorizeOnce(ast); } finally { _sfNoVieta = false; }
        if (b && b.text === a.text && b.explain) a.explain.methods = [{ label: 'Suma i iloczyn', steps: st }, { label: 'Delta', steps: b.explain.steps }];
        return a;
    }
    function factorizeOnce(ast) {
        var ctx = { dec: hasDecimal(ast) };
        var steps = [{ label: 'Wyrażenie', math: show(ast, ctx) }];
        var poly = sorted(collect(termsOf(ast)));
        if (poly.length === 1 && !hasVars(ast) && isInt(poly[0].c) && poly[0].c.n >= 2n && poly[0].c.n <= 1000000000n) return primeSteps(poly[0].c.n);
        if (poly.length === 1 && !hasVars(ast) && isInt(poly[0].c) && poly[0].c.n <= -2n && poly[0].c.n >= -1000000000n) return primeSteps(-poly[0].c.n, true);
        if (poly.length < 2) return done('Rozkład', showTerms(poly, ctx), null, steps);
        var vars = varsOf(poly);
        var v0 = vars[0], school = vars.length === 1 ? schoolFactor(coefs(poly, v0), v0, ctx) : null;
        var den = poly.reduce(function (l, t) { return (l * t.c.d) / gcd(l, t.c.d); }, 1n);
        var g = poly.reduce(function (acc, t) { return gcd(acc, mul(t.c, R(den)).n); }, 0n);
        var head = R(g, den);
        if (poly[0].c.n < 0n) head = neg(head);
        var common = {};
        vars.forEach(function (v) {
            var m = Math.min.apply(null, poly.map(function (t) { return t.e[v] || 0; }));
            if (m > 0) common[v] = m;
        });
        var rest = poly.map(function (t) {
            var e = {};
            Object.keys(t.e).forEach(function (v) {
                var left = t.e[v] - (common[v] || 0);
                if (left) e[v] = left;
            });
            return { c: div(t.c, head), e: e };
        });
        var prefix = showTerms([{ c: head, e: common }], ctx);
        if (prefix === '1') prefix = '';
        if (prefix === '−1') prefix = '−';
        if (prefix) steps.push({ label: 'Wyłączam wspólny czynnik przed nawias', math: prefix + '(' + showTerms(rest, ctx) + ')' });

        var result = prefix ? prefix + '(' + showTerms(rest, ctx) + ')' : showTerms(rest, ctx);
        var restVars = varsOf(rest);
        if (restVars.length === 1) {
            var v = restVars[0], c = coefs(rest, v), factors = [], lead = c[c.length - 1];
            if (c.length === 3 && isZero(c[1]) && eq(lead, ONE) && c[0].n < 0n && sqrtExact(neg(c[0]))) {
                var b = sqrtExact(neg(c[0]));
                steps.push({ label: 'Rozkładam różnicę kwadratów', math: v + '² − ' + fmt(b, ctx) + '² = ⟦(' + v + ' − ' + fmt(b, ctx) + ')(' + v + ' + ' + fmt(b, ctx) + ')⟧', formula: { id: 'roznica-kwadratow' } });
            }
            var keepLinear = c.length === 2 && !!prefix && c.every(isInt); // [EN] 6x + 3 = 3(2x + 1) i koniec, bez 6(x + 1/2) (S130)
            var cur = keepLinear ? [] : c;
            while (cur.length > 2) {
                var r = rationalRoot(cur);
                if (!r) break;
                factors.push(r);
                cur = deflate(cur, r);
            }
            var leftover = cur;
            if (keepLinear) leftover = null;
            else if (leftover.length === 2) {
                factors.push(neg(div(leftover[0], leftover[1])));
                lead = leftover[1];
                leftover = null;
            } else {
                lead = ONE;
            }
            if (keepLinear) { /* [EN] wynik: prefix(…), już w krokach */ }
            else if (factors.length) {
                factors.sort(function (x, y) { // [EN] (x − 2)(x + 2), (x − 2)(x − 3)
                    var ax = x.n < 0n ? neg(x) : x, ay = y.n < 0n ? neg(y) : y;
                    return cmp(ax, ay) || cmp(y, x);
                });
                var groups = [];
                factors.forEach(function (r) {
                    var last = groups[groups.length - 1];
                    if (last && eq(last.r, r)) last.n++; else groups.push({ r: r, n: 1 });
                });
                var body = groups.map(function (f) {
                    var inner = isZero(f.r) ? v : v + (f.r.n < 0n ? ' + ' + fmt(neg(f.r), ctx) : ' − ' + fmt(f.r, ctx));
                    var wrapped = isZero(f.r) ? inner : '(' + inner + ')';
                    return f.n > 1 ? (isZero(f.r) ? inner + sup(f.n) : wrapped + sup(f.n)) : wrapped;
                }).join('');
                if (leftover) body += '(' + polyText(leftover, v, ctx) + ')';
                var leadText = '';
                if (!eq(lead, ONE)) { prefix = sfK(mul(head, lead), ctx) + monoText(common); } // [EN] jedna liczba przed iloczynem: (1/8) · 4 → (1/2), nie „1/84”
                result = prefix + leadText + body;
                var last = steps[steps.length - 1];
                if (last.label.indexOf('Rozkładam różnicę') === 0) {
                    if (prefix) steps.push({ label: 'Składam całość', math: result });
                } else if (last.math !== result) {
                    // [EN] najpierw miejsca zerowe, potem postać iloczynowa (słownik: postac-iloczynowa)
                    var uniq = groups.map(function (f) { return f.r; });
                    // [EN] trójmian: miejsca zerowe z delty, z rachunkiem (raport E, R5), nie gotowe x₁, x₂
                    if (c.length === 3 && !isZero(c[0]) && !isZero(c[1])) {
                        var quad = [];
                        solveQuadratic(c, v, quad, ctx, []);
                        quad.forEach(function (q) { steps.push(q); });
                    } else steps.push({ label: 'Szukam miejsc zerowych', math: uniq.map(function (r, i) { return v + (uniq.length > 1 ? sub_(i + 1) : '₀') + ' = ⟦' + fmt(r, ctx) + '⟧'; }).join(',  '), formula: { id: 'postac-iloczynowa' } });
                    steps.push({ label: 'Zapisuję postać iloczynową', math: prefix + leadText + '⟦' + body + '⟧', formula: { id: 'postac-iloczynowa' } });
                }
            } else {
                steps.push({ label: 'Nie ma pierwiastków wymiernych, więc dalej się nie rozkłada', math: result });
            }
        } else if (!prefix) {
            steps.push({ label: 'Nie ma wspólnego czynnika, więc zostaje bez zmian', math: showTerms(rest, ctx) });
            result = showTerms(rest, ctx);
        }
        // [EN] bezpiecznik: czynnik stopnia ≥ 2 z pierwiastkiem wymiernym = rozkład niedokończony, zostaje stara ścieżka
        if (school && school.factors.some(function (f) { return f.c.length > 2 && rationalRoot(f.c); })) school = null;
        if (school) { // [EN] kroki szkolne; wynik szkolny, chyba że różni się tylko kolejnością nawiasów
            var parts = function (t) { return (t.match(/\([^()]*\)[⁰¹²³⁴⁵⁶⁷⁸⁹]*|[a-z][⁰¹²³⁴⁵⁶⁷⁸⁹]*/g) || []).sort().join('') + '|' + /^[^(a-z]*/.exec(t)[0]; };
            if (parts(result) !== parts(school.text)) { // [EN] postać szkolna wygrywa; samo przestawienie zostawia dawną kolejność
                // [EN] porządek: liniowe w kolejności rozkładu ((2x − 3)(x − 1)(x + 1) zostaje), potem wyższe stopnie wg współczynników
                var order = school.leaves.slice().sort(function (p, q) {
                    if (p.c.length !== q.c.length) return p.c.length - q.c.length;
                    if (p.c.length === 2) return 0; // [EN] sort stabilny
                    for (var j = p.c.length - 2; j >= 0; j--) { var o = cmp(div(p.c[j], p.c[p.c.length - 1]), div(q.c[j], q.c[q.c.length - 1])); if (o) return o; }
                    return 0;
                });
                result = sfText(school.k, order, v0, ctx);
            }
            steps = [steps[0]].concat(school.steps);
            var tail = steps[steps.length - 1];
            if (result === school.text) { /* [EN] gotowe */ } else if (tail.label === 'Składam całość' && parts(result) === parts(school.text)) {
                tail.math = tail.math.slice(0, tail.math.lastIndexOf(' = ')) + ' = ' + result; // [EN] samo przestawienie nawiasów: bez osobnego kroku
            } else steps.push({ label: 'Porządkuję czynniki', math: school.text + ' = ' + result });
        }
        // [EN] S130: x² − 0,25 wprost ze wzoru a² − b²; (x²/4 − 1 zostaje (1/4)(x − 2)(x + 2)); droga z liczbą przed nawiasem to drugi sposób z tą samą postacią na końcu
        var cs = school && vars.length === 1 ? coefs(poly, v0) : null, pq = cs && cs.length === 3 && isZero(cs[1]) ? sqrtExact(cs[2]) : null, qq = pq && cs[0].n < 0n ? sqrtExact(neg(cs[0])) : null;
        if (pq && qq && isInt(pq) && !isInt(qq) && sqrtExact(school.k) && school.leaves.length === 2) {
            var half = function (s0) { return '(' + polyText([s0, pq], v0, ctx) + ')'; }, direct = half(neg(qq)) + half(qq), P0 = polyText(cs, v0, ctx), sk = sfK(sqrtExact(school.k), ctx);
            var first = [steps[0], { label: 'Rozkładam różnicę kwadratów', math: P0 + ' = ' + sfBase(pq, 1, v0, ctx) + '² − ' + sfNum(qq, ctx) + '² = ⟦' + direct + '⟧',
                formula: { id: 'roznica-kwadratow', here: 'a = ' + polyText([ZERO, pq], v0, ctx) + ', b = ' + fmt(qq, ctx) } }];
            var second = steps.concat([{ label: 'Wciągam liczbę do nawiasów', math: fmt(school.k, ctx) + ' = ' + fmt(sqrtExact(school.k), ctx) + ' · ' + fmt(sqrtExact(school.k), ctx) + '\n' + result + ' = ' + school.leaves.map(function (l) { return sk + sfPiece(l.c, 1, v0, ctx); }).join(' · ') + ' = ' + direct }]);
            var res2 = done('Rozkład na czynniki', direct, null, first);
            res2.explain.methods = [{ label: 'Wzór od razu', steps: res2.explain.steps }, { label: 'Najpierw liczba przed nawias', steps: done('Rozkład na czynniki', direct, null, second).explain.steps }];
            return res2;
        }
        return done('Rozkład na czynniki', result, null, steps);
    }

    // ── Rachunki krok po kroku ───────────────────────────────
    function foldFractions(n) { // [EN] 1/2 to ułamek, nie działanie
        if (n.a) n.a = foldFractions(n.a);
        if (n.b) n.b = foldFractions(n.b);
        if (n.k === 'div' && !n.colon && n.a.k === 'num' && n.b.k === 'num' && isInt(n.a.v) && isInt(n.b.v) && !isZero(n.b.v)) {
            var r = R(n.a.v.n, n.b.v.n);
            if (r.n * n.b.v.n === n.a.v.n * r.d && n.b.v.n === r.d) {
                return { k: 'num', v: r, paren: false, frac: !isInt(r) };
            }
        }
        return n;
    }
    function findReducible(n) { // [EN] najgłębsze, skrajnie lewe działanie na liczbach
        if (n.k === 'num') return null;
        var deep = (n.a && findReducible(n.a)) || (n.b && findReducible(n.b));
        if (deep) return deep;
        if (n.a && n.a.k === 'num' && (!n.b || n.b.k === 'num')) return n;
        return null;
    }
    var OP_LABEL = { add: 'Dodaję', sub: 'Odejmuję', mul: 'Mnożę', div: 'Dzielę', pow: 'Potęguję', neg: 'Zmieniam znak', sqrt: 'Liczę pierwiastek' };

    // ── Pierwiastki liczbowe: Σ qᵢ·√tᵢ, mapa t → wymierne ───
    function hasSqrt(n) {
        return n.k === 'sqrt' || (n.a ? hasSqrt(n.a) : false) || (n.b ? hasSqrt(n.b) : false);
    }
    function hasSum(n) {
        return n.k === 'add' || n.k === 'sub' || (n.a ? hasSum(n.a) : false) || (n.b ? hasSum(n.b) : false);
    }
    function sPut(o, t, c) {
        var k = t.toString();
        o[k] = o[k] ? add(o[k], c) : c;
        if (isZero(o[k])) delete o[k];
        return o;
    }
    function sAdd(a, b) {
        var o = {};
        [a, b].forEach(function (m) { Object.keys(m).forEach(function (k) { sPut(o, k, m[k]); }); });
        return o;
    }
    function sScale(a, c) {
        var o = {};
        Object.keys(a).forEach(function (k) { sPut(o, k, mul(a[k], c)); });
        return o;
    }
    function sMul(a, b) { // [EN] √s·√t = g·√(s/g · t/g), g = NWD(s, t)
        var o = {};
        Object.keys(a).forEach(function (ka) {
            Object.keys(b).forEach(function (kb) {
                var s = BigInt(ka), t = BigInt(kb), g = gcd(s, t);
                sPut(o, (s / g) * (t / g), mul(mul(a[ka], b[kb]), R(g)));
            });
        });
        return o;
    }
    function sRational(a) { // [EN] liczba wymierna albo null
        var keys = Object.keys(a);
        return keys.length === 0 ? ZERO : (keys.length === 1 && keys[0] === '1' ? a['1'] : null);
    }
    function sValue(a) {
        return Object.keys(a).reduce(function (v, k) { return v + toNum(a[k]) * Math.sqrt(Number(k)); }, 0);
    }
    function sKeys(a) { // [EN] najpierw pierwiastki rosnąco, liczba na końcu
        return Object.keys(a).sort(function (x, y) {
            if (x === '1' || y === '1') return x === '1' ? 1 : -1;
            return BigInt(x) < BigInt(y) ? -1 : 1;
        });
    }
    // [EN] wartość wielomianu w punkcie ułamkowym poziomami (S2): 2 · 9/16 + 3 · (−3/4) − 2 = 9/8 − 9/4 − 2 = 9/8 − 18/8 − 16/8
    // zwraca „ = … = …” bez wyniku końcowego; pusto, gdy punkt jest liczbą całkowitą (wtedy nie ma czego rozpisywać)
    function polyAtLevels(c, p, q, ctx) {
        if (p.d === 1n) return '';
        var terms = [];
        for (var i = c.length - 1; i >= 0; i--) {
            if (isZero(c[i])) continue;
            var pw = ONE;
            for (var j = 0; j < i; j++) pw = mul(pw, p);
            terms.push({ c: c[i], pw: pw, val: mul(c[i], pw), i: i });
        }
        var signed = function (list) { return list.map(function (t, k) { var neg = t.n < 0n, a = fmt(neg ? R(-t.n, t.d) : t, ctx); return (k ? (neg ? ' − ' : ' + ') : (neg ? '−' : '')) + a; }).join(''); };
        var rows = [];
        rows.push(terms.map(function (t, k) {
            var body = t.i === 0 ? fmt(t.c, ctx).replace(/^−/, '') : (eq(t.c, ONE) || eq(t.c, R(-1n, 1n)) ? '' : fmt(t.c, ctx).replace(/^−/, '') + ' · ') + fmtParen(t.pw, ctx);
            var neg = t.c.n < 0n;
            return (k ? (neg ? ' − ' : ' + ') : (neg ? '−' : '')) + body;
        }).join(''));
        rows.push(signed(terms.map(function (t) { return t.val; })));
        var L = 1n, gcd = function (a, b) { a = a < 0n ? -a : a; b = b < 0n ? -b : b; while (b) { var r = a % b; a = b; b = r; } return a; };
        terms.forEach(function (t) { L = L / gcd(L, t.val.d) * t.val.d; });
        if (terms.some(function (t) { return t.val.d !== L; })) // [EN] wspólny mianownik zapisany bez skracania: 18/8, 16/8
            rows.push(terms.map(function (t, k) { var n = t.val.n * (L / t.val.d), neg = n < 0n; return (k ? (neg ? ' − ' : ' + ') : (neg ? '−' : '')) + (neg ? -n : n) + '/' + L; }).join(''));
        var out = '';
        rows.forEach(function (r, k) { if (r !== (k ? rows[k - 1] : '') && r !== fmt(q, ctx)) out += ' = ' + r; });
        return out;
    }
    function sText(a) { // [EN] wspólny mianownik: (√3 + 1)/2
        var keys = sKeys(a);
        if (!keys.length) return '0';
        var den = keys.reduce(function (l, k) { return (l * a[k].d) / gcd(l, a[k].d); }, 1n);
        var body = keys.map(function (k, i) {
            var c = mul(a[k], R(den)).n, abs = c < 0n ? -c : c;
            var term = k === '1' ? abs.toString() : (abs === 1n ? '' : abs.toString()) + '√' + k;
            return (i === 0 ? (c < 0n ? '−' : '') : (c < 0n ? ' − ' : ' + ')) + term;
        }).join('');
        if (den === 1n) return body;
        return (keys.length > 1 ? '(' + body + ')' : body) + '/' + den.toString();
    }
    function sDiv(a, b, steps) { // [EN] dzielenie przez q√t albo p√s + q√t: mnożę przez sprzężenie
        var r = sRational(b);
        if (r) {
            if (isZero(r)) throw new NotSupported();
            return sScale(a, div(ONE, r));
        }
        var keys = sKeys(b), conj = {};
        if (keys.length === 1) conj[keys[0]] = ONE;
        else if (keys.length === 2) { conj[keys[0]] = b[keys[0]]; conj[keys[1]] = neg(b[keys[1]]); }
        else throw new NotSupported();
        var den = sRational(sMul(b, conj));
        if (!den || isZero(den)) throw new NotSupported();
        var res = sScale(sMul(a, conj), div(ONE, den));
        var par = function (x) { return /[ /]/.test(x) ? '(' + x + ')' : x; };
        var A = par(sText(a)), B = par(sText(b)), C = par(sText(conj)), two = keys.length === 2;
        var abs1 = function (q) { return q.n < 0n ? neg(q) : q; }, under = /^[−\d].*√/.test(B) ? '(' + B + ')' : B; // [EN] 3/(2√5) i 3/(−2√5), nie 3/2√5
        steps.push({
            akcja: 'sprzężenie', par: { dwa: two }, label: 'Usuwamy niewymierność z mianownika', formula: { id: two ? 'sprzezenie' : 'usuwanie-niewymiernosci' },
            math: A + '/' + under + ' = ⟦' + A + '·' + C + '/(' + B + '·' + C + ')⟧'
        });
        var one1 = function (k) { var o = {}; o[k] = k === keys[1] ? abs1(b[k]) : b[k]; return o; }, pw = function (k) { var x = sText(one1(k)); return (/^\d+$/.test(x) ? x : '(' + x + ')') + '²'; }, sqV = function (k) { return fmt(sRational(sMul(one1(k), one1(k))) || ZERO); };
        steps.push(two ? { akcja: 'mianownik-różnica', label: 'Liczę mianownik', formula: { id: 'roznica-kwadratow' }, math: B + '·' + C + ' = ⟦' + pw(keys[0]) + ' − ' + pw(keys[1]) + '⟧ = ' + sqV(keys[0]) + ' − ' + sqV(keys[1]) + ' = ' + fmt(den) }
            : { akcja: 'mianownik-kwadrat', label: 'Liczę mianownik', formula: { id: 'usuwanie-niewymiernosci' }, math: B + '·' + C + (eq(b[keys[0]], ONE) ? '' : ' = ' + fmtParen(b[keys[0]]) + ' · ' + keys[0]) + ' = ' + fmt(den) });
        steps.push({ akcja: 'wynik-dzielenia', label: 'Wstawiam policzony mianownik', formula: { id: 'skracanie-ulamka' }, math: A + '·' + C + '/' + fmtDen(den) + ' = ' + sText(res) });
        return res;
    }
    /** @returns {Record<string, Rat>} */
    function surdEval(n, steps, ctx) {
        var one = /** @returns {Record<string, Rat>} */ function (c) { return { 1: c }; };
        switch (n.k) {
            case 'num': return isZero(n.v) ? {} : one(n.v);
            case 'add': return sAdd(surdEval(n.a, steps, ctx), surdEval(n.b, steps, ctx));
            case 'sub': return sAdd(surdEval(n.a, steps, ctx), sScale(surdEval(n.b, steps, ctx), neg(ONE)));
            case 'neg': return sScale(surdEval(n.a, steps, ctx), neg(ONE));
            case 'mul': return sMul(surdEval(n.a, steps, ctx), surdEval(n.b, steps, ctx));
            case 'div': return sDiv(surdEval(n.a, steps, ctx), surdEval(n.b, steps, ctx), steps);
            case 'pow':
                var k = sRational(surdEval(n.b, steps, ctx));
                if (!k || !isInt(k) || k.n > BigInt(MAX_POW) || k.n < -BigInt(MAX_POW)) throw new NotSupported();
                var base = surdEval(n.a, steps, ctx), out = one(ONE);
                for (var i = 0; i < Math.abs(Number(k.n)); i++) out = sMul(out, base);
                return k.n < 0n ? sDiv(one(ONE), out, steps) : out;
            case 'sqrt':
                var r = sRational(surdEval(n.a, steps, ctx));
                if (!r || r.n < 0n) throw new NotSupported();
                var sr = simplifiedRoot(r), res = {};
                if (sr.t > 1n) ctx.irr = true;
                sPut(res, sr.t, sr.q);
                var s = sr.q.n * sr.q.d / r.d; // [EN] wyciągnięty czynnik dla liczby całkowitej
                if (isInt(r) && s > 1n && sr.t > 1n) {
                    var plain = '√' + r.n.toString();
                    steps.push({
                        akcja: 'spod-pierwiastka', label: 'Wyciągam kwadrat spod pierwiastka',
                        math: (n.a.k === 'num' ? '' : show(n, ctx) + ' = ') + plain + ' = √(' + (s * s).toString() + ' · ' + sr.t.toString() + ') = √' + (s * s).toString() + ' · √' + sr.t.toString() + ' = ' + sText(res)
                    });
                }
                return res;
        }
        throw new NotSupported();
    }
    function surds(ast) { // [EN] null = brak niewymierności, niech liczy zwykła ścieżka
        if (!hasSqrt(ast)) return null;
        var ctx = { dec: hasDecimal(ast) };
        var steps = [{ akcja: 'zadanie', label: 'Wyrażenie', math: show(ast, ctx) }];
        var res;
        try { res = surdEval(ast, steps, ctx); }
        catch (e) { if (e instanceof NotSupported) return null; throw e; }
        if (!ctx.irr) return null; // [EN] same pierwiastki wymierne: zwykłe kroki działania
        var text = sText(res), value = sValue(res), want = evalNum(ast, {});
        if (!(Math.abs(value - want) <= 1e-9 * Math.max(1, Math.abs(want)))) return unsupported();
        var lastMath = steps[steps.length - 1].math;
        if (lastMath !== text && lastMath.slice(-text.length - 3) !== ' = ' + text) {
            steps.push({ akcja: hasSum(ast) ? 'redukuję' : 'wynik', label: hasSum(ast) ? 'Redukuję wyrazy podobne' : 'Wynik', math: text });
        }
        if (!sRational(res)) steps.push({ akcja: 'przybliżenie', label: 'Wynik w przybliżeniu', math: text + ' ≈ ' + fmtApprox(value) });
        return done('Upraszczanie pierwiastków', text, value, steps);
    }

    function fmtQ(q) { return q.n < 0n ? '(' + fmt(q) + ')' : fmt(q); } // [EN] ułamek ujemny w nawiasie przy mnożeniu
    function arithmetic(ast) {
        var ctx = { dec: hasDecimal(ast) };
        var exact = surds(ast);
        if (exact) return exact;
        var tree = foldFractions(ast);
        var steps = [{ label: 'Działanie', math: show(tree, ctx) }];
        var cut = function (n, d) { // [EN] 18/12 = (6 · 3)/(6 · 2) = 3/2: skracanie przez NWD widać (S127)
            var g = gcd(n, d), r = R(n, d);
            if (g <= 1n) return fmt(r);
            return '(' + g + ' · ' + fmt(R(n / g)) + ')/(' + g + ' · ' + (d / g) + ') = ' + fmt(r);
        };
        for (var guard = 0; tree.k !== 'num' && guard < 60; guard++) {
            var node = findReducible(tree);
            if (!node || !OP_LABEL[node.k]) throw new NotSupported();
            var label = node.paren ? 'Najpierw nawias: ' + OP_LABEL[node.k].toLowerCase() : OP_LABEL[node.k];
            var value = /** @type {Rat} */ (evalExact(node, {}));
            var fracs = !ctx.dec && (node.k === 'add' || node.k === 'sub') && !isInt(node.a.v) && !isInt(node.b.v);
            if (fracs && node.a.v.d !== node.b.v.d) {
                var dA = /** @type {bigint} */ (node.a.v.d), dB = /** @type {bigint} */ (node.b.v.d), lcm = (dA * dB) / gcd(dA, dB);
                // [EN] widać rozszerzanie: (1 · 3)/(2 · 3), nie gotowe 3/6
                var widen = function (/** @type {Rat} */ q) { var f = lcm / q.d; return f === 1n ? fmt(q) : '(' + fmt(R(q.n)) + ' · ' + f + ')/(' + q.d + ' · ' + f + ')'; };
                var op = node.k === 'add' ? ' + ' : ' − ';
                steps.push({
                    dens: [node.a.v.d.toString(), node.b.v.d.toString(), lcm.toString()], // [EN] do zdania „dlaczego”: 12 dzieli 4 i 6
                    label: 'Sprowadzam do wspólnego mianownika ' + lcm.toString(),
                    math: '⟦⦃' + widen(node.a.v) + '⦄' + op + '⦅' + widen(node.b.v) + '⦆⟧ = ⦃' + fmt(mul(node.a.v, R(lcm))) + '/' + lcm + '⦄' + op + '⦅' + fmt(mul(node.b.v, R(lcm))) + '/' + lcm + '⦆', // [EN] S167: każdy ułamek i jego licznik w swoim kolorze
                    formula: { id: 'wspolny-mianownik' }
                });
            }
            if (fracs) label = node.paren ? 'Najpierw nawias: ' + (node.k === 'add' ? 'dodaję liczniki' : 'odejmuję liczniki') : (node.k === 'add' ? 'Dodaję liczniki' : 'Odejmuję liczniki');
            if (fracs && node === tree) { // [EN] 4/6 + 5/6 = 9/6, potem osobno skracanie do 3/2 — bez ukrytego kroku
                var den = node.a.v.d === node.b.v.d ? node.a.v.d : (node.a.v.d * node.b.v.d) / gcd(node.a.v.d, node.b.v.d);
                var rawN = mul(value, R(den)).n;
                // [EN] 3/6 + 2/6 = (3 + 2)/6 = 5/6 — dodawanie liczników widać (raport E, U2)
                var nA = mul(node.a.v, R(den)), nB = mul(node.b.v, R(den)), sign = node.k === 'add' ? ' + ' : ' − ';
                var wid = node.a.v.d !== node.b.v.d, ta = function (s) { return wid ? '⦃' + s + '⦄' : s; }, tb = function (s) { return wid ? '⦅' + s + '⦆' : s; };
                var counted = ta(fmt(nA) + '/' + den) + sign + tb(fmt(nB) + '/' + den) + ' = (' + ta(fmt(nA)) + sign + tb(fmtParen(nB)) + ')/' + den + ' = ' + fmt(R(rawN)) + '/' + den;
                if (value.d !== den && isInt(mul(value, R(den)))) {
                    steps.push({ label: label, math: counted });
                    label = 'Skracam ułamek';
                    tree = { k: 'num', v: value, frac: !isInt(value) };
                    steps.push({ label: label, math: fmt(R(rawN)) + '/' + den + ' = ' + (rawN > 0n ? cut(rawN, den) : show(tree, ctx)) });
                    continue;
                }
            }
            var whole = null, fid = null;
            if (fracs && node === tree && value.d === den) whole = counted.replace(/ = [^=]*$/, '') + ' = ' + fmt(value); // [EN] bez skracania
            var fr = !ctx.dec && node === tree && (node.k === 'mul' || node.k === 'div') && node.a.k === 'num' && node.b.k === 'num' && !(isInt(node.a.v) && isInt(node.b.v));
            if (fr) { // [EN] 2/3 · 9/4 = (2 · 9)/(3 · 4) = 18/12 = 3/2; dzielenie: mnożę przez odwrotność
                var A = /** @type {Rat} */ (node.a.v), B = /** @type {Rat} */ (node.k === 'div' ? div(ONE, node.b.v) : node.b.v);
                var piece = function (x, y) { return x === 1n ? fmt(R(y)) : y === 1n ? fmt(R(x)) : fmt(R(x)) + ' · ' + fmt(R(y)); };
                var topN = A.n * B.n, botN = A.d * B.d;
                var prod = '(' + piece(A.n, B.n) + ')/' + (A.d === 1n || B.d === 1n ? piece(A.d, B.d) : '(' + piece(A.d, B.d) + ')');
                var chain = (node.k === 'div' ? fmtQ(A) + ' : ' + fmtQ(node.b.v) + ' = ⟦' + fmtQ(A) + ' · ' + fmtQ(B) + '⟧ = ' + prod : fmtQ(A) + ' · ' + fmtQ(B) + ' = ⟦' + prod + '⟧')
                    + ' = ' + fmt(R(topN)) + (botN === 1n ? '' : '/' + botN) + (fmt(R(topN, botN)) === fmt(R(topN)) + (botN === 1n ? '' : '/' + botN) ? '' : ' = ' + (topN > 0n && botN > 0n ? cut(topN, botN) : fmt(value)));
                label = node.k === 'mul' ? 'Mnożę ułamki' : 'Dzielę ułamki';
                fid = node.k === 'mul' ? 'mnozenie-ulamkow' : 'dzielenie-ulamkow';
                whole = chain;
            }
            ['a', 'b'].forEach(function (key) { delete node[key]; });
            node.k = 'num'; node.v = value; node.paren = false; node.implicit = false;
            node.frac = !isInt(value);
            steps.push(fid ? { label: label, math: whole, formula: { id: fid } } : { label: label, math: whole || show(tree, ctx) });
        }
        if (tree.k !== 'num') throw new NotSupported();
        var text = fmt(tree.v, ctx);
        if (!isInt(tree.v) && !(ctx.dec && decimalOf(tree.v))) {
            steps.push({ label: 'Wynik w przybliżeniu', math: text + ' ≈ ' + fmtApprox(toNum(tree.v)) });
        }
        return done('Działanie', text, toNum(tree.v), steps);
    }

    function done(title, text, value, steps) {
        steps[steps.length - 1].final = true;
        return { kind: 'steps', text: text, value: value, explain: { title: title, steps: steps } };
    }
    function unsupported() { return { kind: 'steps', text: UNSUPPORTED, value: null, explain: null }; }

    // ── Wejście ──────────────────────────────────────────────
    var FOLD = { 'ą': 'a', 'ć': 'c', 'ę': 'e', 'ł': 'l', 'ń': 'n', 'ó': 'o', 'ś': 's', 'ź': 'z', 'ż': 'z' };
    function fold(s) {
        return String(s || '').toLowerCase().replace(/[ąćęłńóśźż]/g, function (c) { return FOLD[c]; }).trim();
    }
    var HEADS = [
        { re: /^(?:rozwiaz|solve)\b[:\s]*/, mode: 'solve' },
        { re: /^(?:uprosc|rozwin|simplify|expand)\b[:\s]*/, mode: 'simplify' },
        { re: /^(?:rozloz(?:\s+na\s+czynniki)?|factor)\b[:\s]*/, mode: 'factor' },
        { re: /^(?:nwd|gcd)(?=[\s(]|$)[:\s]*/, mode: 'gcd' },
        { re: /^(?:nww|lcm)(?=[\s(]|$)[:\s]*/, mode: 'lcm' },
        { re: /^(?:wierzcholek|vertex)\b[:\s]*/, mode: 'vertex' },
        { re: /^postac\s+kanoniczna\b[:\s]*/, mode: 'canon' },
        { re: /^(?:delta|δ|wyroznik)(?=[\s:])[:\s]*/, mode: 'delta' },
        { re: /^(?:miejsca\s+zerowe|m\.\s*zerowe|zera\s+funkcji)(?=[\s:])[:\s]*/, mode: 'solve' },
        { re: /^dzielniki(?:\s+liczby)?(?=[\s:])[:\s]*/, mode: 'divisors' },
        { re: /^(?:krok po kroku|kroki|step by step|steps)\b[:\s]*/, mode: 'auto' }
    ];
    var TAIL = /\s+(?:krok po kroku|step by step)$/;

    function detect(raw) { // [EN] komenda z nazwy; zwykłe działania zostają w parserze
        var s = fold(raw);
        if (!s || s.length > MAX_INPUT) return null;
        var m;
        if ((m = /^(?:c|binom)\s*\(\s*(\d+)\s*(?:;|,\s*)\s*(\d+)\s*\)$/.exec(s))) return { mode: 'comb', kind: 'C', n: +m[1], k: +m[2] };
        if ((m = /^(\d+)\s+po\s+(\d+)$/.exec(s))) return { mode: 'comb', kind: 'C', n: +m[1], k: +m[2] };
        if ((m = /^v\s*\(\s*(\d+)\s*(?:;|,\s*)\s*(\d+)\s*\)$/.exec(s))) return { mode: 'comb', kind: 'V', n: +m[1], k: +m[2] };
        if ((m = /^p\s*\(\s*(\d+)\s*\)$/.exec(s))) return { mode: 'comb', kind: 'P', n: +m[1], k: 0 };
        if ((m = /^(?:σ|sigma)\s*\(\s*([a-z])\s*=\s*([^.]+?)\s*\.\.\s*([^)]+?)\s*\)\s*(.+)$/.exec(s))) {
            return { mode: 'sigma', v: m[1], fromSrc: m[2].trim(), toSrc: m[3].trim(), bodySrc: m[4].trim() };
        }
        // [EN] audyt #90: Σ k=1..10 k² bez nawiasu wokół granic
        if ((m = /^(?:σ|sigma)\s+([a-z])\s*=\s*([^\s.]+?)\s*\.\.\s*(\S+)\s+(.+)$/.exec(s))) {
            return { mode: 'sigma', v: m[1], fromSrc: m[2].trim(), toSrc: m[3].trim(), bodySrc: m[4].trim() };
        }
        if ((m = /^(?:schemat\s+bernoulliego|bernoulli|rozklad\s+dwumianowy)\s+(.+)$/.exec(s))) return { mode: 'bernoulli', src: m[1] };
        // [EN] suma n wyrazów ciągu to suma Σ od 1 do n (2026-12-07)
        if ((m = /^(?:suma\s+(\d+)\s+(?:pierwszych\s+)?wyrazow(?:\s+ciagu)?|s_?(\d+)(?:\s+(?:dla|ciagu))?)\s+a_?n\s*=\s*(.+)$/.exec(s))) {
            var bodyN = m[3].trim();
            return { mode: 'sigma', v: 'n', fromSrc: '1', toSrc: m[1] || m[2], bodySrc: /^[^()]*[+-]/.test(bodyN.slice(1)) ? '(' + bodyN + ')' : bodyN }; // [EN] Σ (2n + 1), nie Σ 2n + 1
        }
        // [EN] funkcja (x), nie ciąg (n, a_n): monotoniczność z pochodnej, ekstrema
        if ((m = /^(?:(?:zbadaj\s+)?(?:monotonicznosc|przedzialy\s+monotonicznosci)|(?:wyznacz\s+)?(ekstrema(?:\s+lokalne)?|ekstremum))(?:\s+funkcji)?\s+(.+)$/.exec(s)) && /x/.test(m[2]) && !/a_?n|(?:^|[^a-z])n(?![a-z])/.test(m[2])) return { mode: 'fmono', ext: !!m[1], src: m[2].trim() };
        if ((m = /^(?:wyznacz\s+)?(?:zbior\s+wartosci|przeciwdziedzin[ae]|range)(?:\s+funkcji)?\s+(.+)$/.exec(s))) return { mode: 'range', src: m[1].trim() };
        if ((m = /^(?:wyznacz\s+)?(?:asymptot[ay](?:\s+(?:pionowe|poziome|ukosne))?|asymptotes)(?:\s+(?:funkcji|wykresu))?\s+(.+)$/.exec(s))) return { mode: 'asym', src: m[1].trim() };
        if ((m = /^(?:(?:zbadaj\s+)?(?:monotonicznosc|ograniczonosc|monotonicity)(?:\s+i\s+ograniczonosc)?(?:\s+ciagu)?|czy\s+ciag\s+(?:rosnie|maleje|jest\s+monotoniczny))\s+(?:a_?n\s*=\s*)?(.+)$/.exec(s))) return { mode: 'monotonic', src: m[1].trim() };
        if ((m = /^(?:ciag|sequence)\s+(.+)$/.exec(s))) return { mode: 'seqdetect', src: m[1].trim() };
        if ((m = /^(?:wyznacz\s+)?(?:dziedzin[ae]|domain)(?:\s+funkcji)?\s+(.+)$/.exec(s))) return { mode: 'domain', src: m[1].trim() };
        if ((m = /^czy\s+(?:funkcja\s+)?(.+?)\s+jest\s+roznowartosciowa\s*\??$/.exec(s))) return { mode: 'injective', src: m[1].trim() };
        if ((m = /^(?:(?:zbadaj\s+)?roznowartosciowosc(?:\s+funkcji)?|czy\s+(?:funkcja\s+)?(?:jest\s+)?roznowartosciowa|injective)\s+(.+?)\s*\??$/.exec(s))) return { mode: 'injective', src: m[1].trim() };
        if ((m = /^czy\s+(?:funkcja\s+)?(.+?)\s+jest\s+(?:parzysta|nieparzysta)\s*\??$/.exec(s))) return { mode: 'parity', src: m[1].trim() };
        if ((m = /^(?:(?:zbadaj\s+)?parzystosc(?:\s+funkcji)?|czy\s+(?:funkcja\s+)?(?:jest\s+)?(?:parzysta|nieparzysta)|parity)\s+(.+?)(?:\s+jest\s+(?:parzysta|nieparzysta))?\s*\??$/.exec(s))) return { mode: 'parity', src: m[1].trim() };
        if ((m = /^([fgh])\s*\(\s*([fgh])\s*\(\s*x\s*\)\s*\)\s*(?:dla|gdy|gdzie|[:,])?\s*(.+=.+)$/.exec(s))) return { mode: 'compose', outer: m[1], inner: m[2], src: m[3] };
        if ((m = /^(?:zlozenie|zloz)(?:\s+funkcji)?\s+(.+=.+)$/.exec(s))) return { mode: 'compose', outer: 'f', inner: 'g', src: m[1] };
        if ((m = /^(?:(?:wyznacz\s+)?funkcj[ae]\s+odwrotn[aą]|odwrotna|inverse)(?:\s+do)?\s+(.+)$/.exec(s))) return { mode: 'inverse', src: m[1].trim() };
        if ((m = /^(?:okres(?:\s+podstawowy)?(?:\s+funkcji)?|period(?:\s+of)?)\s+(.+)$/.exec(s))) return { mode: 'period', src: m[1].trim() };
        // [EN] etap A: ułamek okresowy, liczby rzymskie, geometria analityczna
        if ((m = /^(?:zamien\s+)?(-?)(\d+)[.,](\d*)\((\d+)\)(?:\s+(?:na|jako|w)\s+ulamek(?:\s+zwykly)?)?$/.exec(s))) return { mode: 'periodic', sign: !!m[1], I: m[2], A: m[3], P: m[4] };
        if ((m = /^(\d+)\s+(?:na\s+(?:liczby\s+)?rzymskie|na\s+rzymska|rzymskimi|po\s+rzymsku)$|^(?:rzymskie|na\s+rzymskie)\s+(\d+)$/.exec(s))) return { mode: 'roman', n: +(m[1] || m[2]) };
        if ((m = /^([ivxlcdm]+)\s+(?:na\s+(?:liczby\s+)?arabskie|na\s+arabska|arabskimi|rzymskie)$|^(?:rzymskie|arabskie)\s+([ivxlcdm]+)$/.exec(s))) return { mode: 'unroman', src: m[1] || m[2] };
        if (/\(.*\).*\(.*\)/.test(s)) {
            if (/^(?:wyznacz\s+)?(?:prosta|rownanie\s+prostej)(?:\s+przechodzaca)?\s+przez\b/.test(s)) return { mode: 'line', src: s };
            if (/^(?:odleglosc|dlugosc\s+odcinka)\b/.test(s)) return { mode: 'dist', src: s };
            if (/^srodek(?:\s+odcinka)?\b/.test(s)) return { mode: 'mid', src: s };
        }
        // [EN] polecenie na końcu, jak w zeszycie: „√12 uprość”, „x^2-6x+9 rozłóż”
        var suf = /^(.+?)\s+(uprosc|rozwin|rozloz|rozwiaz)$/.exec(s);
        if (suf && !/^(?:uprosc|rozwin|rozloz|rozwiaz)\b/.test(s)) s = suf[2] + ' ' + suf[1];
        for (var i = 0; i < HEADS.length; i++) {
            m = HEADS[i].re.exec(s);
            if (m) {
                var body = s.slice(m[0].length).replace(TAIL, '').trim();
                return body ? { mode: HEADS[i].mode, src: body } : null;
            }
        }
        if (TAIL.test(s)) return { mode: 'auto', src: s.replace(TAIL, '').trim() };
        if ((m = /^czy\s+(\d+)\s+(?:jest\s+)?(?:liczba\s+)?pierwsza\s*\??$|^czy\s+(?:liczba\s+)?pierwsza\s+(\d+)\s*\??$/.exec(s))) return { mode: 'prime', src: m[1] || m[2] };
        // [EN] x² + 1 dla x = 3; same litery jako zmienne — słowo (pochodna, lim…) to nie nasze
        if ((m = /^(.+?)\s+(?:dla|gdy|przy)\s+([a-z])\s*=\s*([^=;]+)$/.exec(s)) && !/[a-z]{2,}/.test(m[1].replace(/(?:^|[^a-z])([xyzntkab]?)(?:arcsin|arccos|arctg|arcctg|sqrt|cbrt|abs|sin|cos|ctg|tg|ln|log)\(/g, '$1('))) {
            return { mode: 'value', src: m[1].trim(), v: m[2], point: m[3].trim() };
        }
        return null;
    }

    function expandMixedAndPeriodic(src) {
        var out = String(src).replace(/(^|[\s(+\-−*×·÷])(\d+) (\d+)\/(\d+)(?![\d.,\/])/g, '$1($2+$3/$4)');
        return out.replace(/(?<![a-zA-Z0-9_])(\d+)[.,](\d*)\((\d+)\)/g, function (m, I, A, P) {
            if (A.length + P.length > 12 || !/[1-9]/.test(P)) return m;
            var n1 = BigInt(I + A), n2 = BigInt(I + A + P);
            var q = R(n2 - n1, (10n ** BigInt(A.length + P.length)) - (10n ** BigInt(A.length)));
            return '(' + fmt(q, {}) + ')';
        });
    }
    function parseEquationParts(src, opts) {
        var tokens = tokenize(expandMixedAndPeriodic(src), opts);
        var at = -1, count = 0;
        tokens.forEach(function (t, i) { if (t.t === 'op' && '=<>≤≥'.indexOf(t.v) >= 0) { at = i; count++; } });
        if (count > 1) throw new SyntaxError('eq');
        if (at < 0) return { expr: parseTokens(tokens) };
        return { lhs: parseTokens(tokens.slice(0, at)), rhs: parseTokens(tokens.slice(at + 1)), rel: tokens[at].v };
    }

    // ── NWD i NWW przez rozkład na czynniki pierwsze (plan „jak Photomath”, pkt 7) ──
    function primeFactors(n) {
        var out = [];
        for (var p = 2n; p * p <= n; p++) while (n % p === 0n) { out.push(p); n /= p; }
        if (n > 1n) out.push(n);
        return out;
    }
    function gcdLcm(src, mode) {
        if (!/^[\s(),;\d]+$/.test(src)) throw new SyntaxError('nwd');
        var nums = (src.match(/\d+/g) || []).map(function (x) { return BigInt(x); });
        if (nums.length < 2 || nums.some(function (n) { return n < 1n || n > 1000000000n; })) throw new NotSupported();
        var NAME = mode === 'gcd' ? 'NWD' : 'NWW', head = NAME + '(' + nums.join(', ') + ')';
        var fs = nums.map(primeFactors);
        var steps = [{ label: 'Liczby', math: nums.join(', ') }];
        var ladder = function (n, f) { var cur = n, out = []; f.forEach(function (p) { out.push(cur + ' : ' + p + ' = ' + (cur / p)); cur /= p; }); return out.join(', '); }; // [EN] 12 : 2 = 6, 6 : 2 = 3, 3 : 3 = 1 (S131)
        steps.push({ label: 'Rozkładam na czynniki pierwsze', math: nums.map(function (n, i) { return (fs[i].length > 1 ? ladder(n, fs[i]) + '\n' : '') + n + ' = ' + (fs[i].length ? fs[i].join(' · ') : '1'); }).join('\n') });
        var count = function (list) { var m = {}; list.forEach(function (p) { m[p] = (m[p] || 0) + 1; }); return m; };
        var maps = fs.map(count), primes = Object.keys(Object.assign.apply(null, [{}].concat(maps))).map(BigInt).sort(function (a, b) { return a < b ? -1 : 1; });
        var pick = [];
        primes.forEach(function (p) {
            var ks = maps.map(function (m) { return m[String(p)] || 0; }), k = mode === 'gcd' ? Math.min.apply(null, ks) : Math.max.apply(null, ks);
            for (var j = 0; j < k; j++) pick.push(p);
        });
        var value = pick.reduce(function (a, b) { return a * b; }, 1n);
        // [EN] bezpiecznik: wynik dzieli wszystkie liczby (NWD) / jest ich wielokrotnością (NWW), sprawdzone Euklidesem
        var e = nums.reduce(function (a, b) { return gcd(a, b); }), l = nums.reduce(function (a, b) { return a / gcd(a, b) * b; });
        if (value !== (mode === 'gcd' ? e : l)) throw new NotSupported();
        if (!pick.length) steps.push({ label: 'Nie ma wspólnych czynników', math: head + ' = 1' });
        else steps.push({ label: mode === 'gcd' ? 'Mnożę wspólne czynniki' : 'Mnożę czynniki w najwyższej potędze', math: head + ' = ⟦' + (pick.length > 1 ? pick.join(' · ') + '⟧ = ' + value : value + '⟧'), formula: { id: 'nwd-nww' } });
        steps.push({ label: 'Wynik', math: head + ' = ' + value });
        return done(NAME, value.toString(), Number(value), steps);
    }

    // ── Wierzchołek paraboli: p = −b/(2a), q = f(p), postać kanoniczna ──
    function vertex(src, canonOnly) {
        var body = src.replace(/^(?:y|f\s*\(\s*x\s*\))\s*=\s*/, '');
        var ast = parseTokens(tokenize(body, {}));
        var t = collect(termsOf(ast)), vars = varsOf(t);
        if (vars.length !== 1) throw new NotSupported();
        var v = vars[0], c = coefs(t, v), ctx = { dec: hasDecimal(ast) };
        if (c.length !== 3 || isZero(c[2])) throw new NotSupported();
        var a = c[2], b = c[1], k = c[0], twoA = mul(R(2), a), p = div(neg(b), twoA);
        var env = {}; env[v] = p;
        var q = evalExact(ast, env);
        var f = 'f(' + v + ')';
        var steps = [{ label: 'Funkcja', math: f + ' = ' + polyText(c, v, ctx) }];
        steps.push({ label: 'Odczytuję współczynniki', math: 'a = ' + fmt(a, ctx) + ', b = ' + fmt(b, ctx) + ', c = ' + fmt(k, ctx) });
        var mb = b.n < 0n ? '−(' + fmt(b, ctx) + ')' : '−' + fmt(b, ctx);
        var raw = fmt(neg(b), ctx) + '/' + fmtDen(twoA, ctx);
        steps.push({ label: 'Liczę p', math: 'p = ⟦' + mb + '/(2 · ' + fmtParen(a, ctx) + ')⟧ = ' + (raw === fmt(p, ctx) || eq(twoA, ONE) ? '' : raw + ' = ') + fmt(p, ctx), formula: { id: 'wierzcholek', here: 'a = ' + fmt(a, ctx) + ', b = ' + fmt(b, ctx) } });
        steps.push({ label: 'Liczę q', math: 'q = ⟦f(' + fmt(p, ctx) + ')⟧ = ' + (p.d === 1n ? midValues(plugIn(ast, v, p), show(plugIn(ast, v, p), ctx), fmt(q, ctx)) // [EN] 2² − 4 · 2 + 3 = 4 − 8 + 3 = −1 (S131)
            : show(plugIn(ast, v, p), ctx) + polyAtLevels(c, p, q, ctx) + ' = ' + fmt(q, ctx)), formula: { id: 'wierzcholek', here: 'p = ' + fmt(p, ctx) } });
        var inner = isZero(p) ? v : '(' + v + (p.n < 0n ? ' + ' + fmt(neg(p), ctx) : ' − ' + fmt(p, ctx)) + ')';
        var lead = eq(a, ONE) ? '' : eq(a, neg(ONE)) ? '−' : fmt(a, ctx);
        var canon = lead + inner + '²' + (isZero(q) ? '' : q.n < 0n ? ' − ' + fmt(neg(q), ctx) : ' + ' + fmt(q, ctx));
        steps.push({ label: 'Zapisuję postać kanoniczną', math: f + ' = ' + canon });
        if (!isZero(add(mul(twoA, p), b))) throw new NotSupported(); // [EN] bezpiecznik: f′(p) = 2ap + b = 0
        var text = canonOnly ? f + ' = ' + canon : 'W = (' + fmt(p, ctx) + ', ' + fmt(q, ctx) + ')';
        steps.push({ label: 'Odpowiedź', math: text });
        return done('Funkcja kwadratowa', text, null, steps);
    }

    // ── Wyróżnik trójmianu: Δ = b² − 4ac i liczba miejsc zerowych ──
    function delta(src) {
        var body = src.replace(/^(?:y|f\s*\(\s*x\s*\))\s*=\s*/, '');
        var ast = parseTokens(tokenize(body, {}));
        var t = collect(termsOf(ast)), vars = varsOf(t);
        if (vars.length !== 1) throw new NotSupported();
        var v = vars[0], c = coefs(t, v), ctx = { dec: hasDecimal(ast) };
        if (c.length !== 3 || isZero(c[2])) throw new NotSupported();
        var a = c[2], b = c[1], k = c[0], b2 = mul(b, b), ac4 = mul(R(4), mul(a, k)), D = sub(b2, ac4);
        var steps = [{ label: 'Funkcja', math: 'f(' + v + ') = ' + polyText(c, v, ctx) }];
        steps.push({ label: 'Odczytuję współczynniki', math: 'a = ' + fmt(a, ctx) + ', b = ' + fmt(b, ctx) + ', c = ' + fmt(k, ctx) });
        steps.push({ label: 'Liczę deltę', math: 'Δ = ⟦' + (/\//.test(fmt(b, ctx)) ? '(' + fmt(b, ctx) + ')' : fmtParen(b, ctx)) + '² − 4 · ' + fmtParen(a, ctx) + ' · ' + fmtParen(k, ctx) + '⟧ = '
            + fmt(b2, ctx) + (ac4.n < 0n ? ' + ' + fmt(neg(ac4), ctx) : ' − ' + fmt(ac4, ctx)) + ' = ' + fmt(D, ctx), formula: { id: 'delta', here: 'a = ' + fmt(a, ctx) + ', b = ' + fmt(b, ctx) + ', c = ' + fmt(k, ctx) } });
        var how = D.n > 0n ? 'Δ > 0, więc są dwa miejsca zerowe' : D.n === 0n ? 'Δ = 0, więc jest jedno miejsce zerowe' : 'Δ < 0, więc nie ma miejsc zerowych';
        steps.push({ label: 'Odczytuję znak delty', math: how, formula: { id: 'delta' } });
        return done('Delta', 'Δ = ' + fmt(D, ctx), toNum(D), steps);
    }

    // ── Dzielniki liczby i sprawdzenie, czy jest pierwsza (dzielenie do √n) ──
    function divisorList(n) {
        var small = [], big = [];
        for (var i = 1n; i * i <= n; i++) if (n % i === 0n) { small.push(i); if (i * i !== n) big.unshift(n / i); }
        return small.concat(big);
    }
    function divisors(src) {
        if (!/^\d+$/.test(src)) throw new SyntaxError('dzielniki');
        var n = BigInt(src);
        if (n < 1n || n > 1000000000000n) throw new NotSupported();
        var list = divisorList(n), pairs = [];
        for (var i = 0; i < Math.ceil(list.length / 2); i++) pairs.push(list[i] + ' · ' + list[list.length - 1 - i] + ' = ' + n);
        var text = list.join(', ');
        var steps = [{ label: 'Liczba', math: String(n) }];
        steps.push({ label: 'Szukam par dzielników aż do √' + n, math: pairs.join('\n'), formula: { id: 'dzielniki-liczby' } });
        steps.push({ label: 'Wypisuję dzielniki rosnąco', math: 'D(' + n + ') = {' + text + '}', formula: { id: 'dzielniki-liczby' } });
        return done('Dzielniki', text, null, steps);
    }
    function primeCheck(src) {
        var n = BigInt(src);
        if (n > 1000000000000n) throw new NotSupported();
        var steps = [{ label: 'Liczba', math: String(n) }];
        if (n < 2n) {
            var t0 = n + ' nie jest liczbą pierwszą';
            steps.push({ label: 'Sprawdzam z definicji', math: 'liczba pierwsza ma dokładnie dwa dzielniki, a ' + n + (n === 1n ? ' ma jeden' : ' ma ich nieskończenie wiele') });
            return done('Liczba pierwsza', t0, null, steps);
        }
        var p = 2n;
        while (p * p <= n && n % p !== 0n) p++;
        if (p * p <= n) {
            steps.push({ label: 'Szukam dzielnika do √' + n, math: n + ' : ' + p + ' = ' + (n / p), formula: { id: 'liczba-pierwsza' } });
            var t1 = n + ' nie jest liczbą pierwszą, bo ' + n + ' = ' + p + ' · ' + (n / p);
            steps.push({ label: 'Odpowiedź', math: t1 });
            return done('Liczba pierwsza', t1, null, steps);
        }
        var lim = p - 1n;
        steps.push({ label: 'Szukam dzielnika do √' + n, formula: { id: 'liczba-pierwsza' }, math: n === 2n || n === 3n ? 'nie ma liczb od 2 do √' + n + ', które trzeba sprawdzić'
            : 'żadna liczba od 2 do ' + lim + ' nie dzieli ' + n + ' (√' + n + ' < ' + p + ')' });
        var t2 = n + ' jest liczbą pierwszą';
        steps.push({ label: 'Odpowiedź', math: t2 });
        return done('Liczba pierwsza', t2, null, steps);
    }

    // ── Wartość wyrażenia w punkcie: x² + 1 dla x = 3 ──
    function valueAt(src, v, pointSrc) {
        var ast = parseTokens(tokenize(expandMixedAndPeriodic(src), {}));
        var names = {};
        (function walk(n) { if (n.k === 'var') names[n.v] = 1; if (n.a) walk(n.a); if (n.b) walk(n.b); })(ast);
        if (Object.keys(names).join() !== v) throw new NotSupported();
        var p = evalExact(parseTokens(tokenize(expandMixedAndPeriodic(pointSrc), {})), {}), env = {}; env[v] = p;
        var w = evalExact(ast, env), ctx = { dec: hasDecimal(ast) || /[.,]\d/.test(pointSrc) };
        var plugged = plugIn(ast, v, p), wt = fmt(w, ctx);
        var steps = [{ label: 'Wyrażenie', math: show(ast, ctx) }];
        steps.push({ label: 'Wstawiam ' + v + ' = ' + fmt(p, ctx), math: midValues(plugged, show(plugged, ctx), wt) });
        return done('Wartość w punkcie', wt, toNum(w), steps);
    }


    // ── Etap A (2026-12-07): ułamek okresowy, liczby rzymskie, geometria analityczna ──
    function periodic(sign, I, A, P) { // [EN] 0,1(6): przesuwamy przecinek o długość części bez okresu i o okres, odejmujemy
        var k = A.length, p = P.length;
        if (k + p > 12 || !/[1-9]/.test(P)) throw new NotSupported();
        var m1 = 10n ** BigInt(k), m2 = 10n ** BigInt(k + p);
        var n1 = BigInt(I + A), n2 = BigInt(I + A + P), N = n2 - n1, M = m2 - m1;
        var x = R(sign ? -N : N, M), mx = function (m) { return m === 1n ? 'x' : m + 'x'; };
        var mi = sign ? '−' : '', dec = function (whole) { return mi + whole + ',(' + P + ')'; }; // [EN] z minusem cały rachunek z minusem: x = −0,(6), 10x = −6,(6)
        /** @type {Step[]} */
        var steps = [{ label: 'Oznaczam liczbę przez x', formula: { id: 'ulamek-okresowy' }, math: 'x = ' + mi + I + ',' + A + '(' + P + ')' }];
        var lines = (k ? [mx(m1) + ' = ' + dec(n1.toString())] : []).concat([mx(m2) + ' = ' + dec(n2.toString())]);
        steps.push({ label: 'Przesuwam przecinek za okres', math: lines.join('\n'), formula: { id: 'ulamek-okresowy' } });
        var low = k ? dec(n1.toString()) : dec(I), lowT = sign ? '(' + low + ')' : low;
        var Ns = sign ? -N : N, Nt = (Ns < 0n ? '−' + (-Ns) : String(Ns));
        steps.push({ label: 'Odejmuję stronami', formula: { id: 'ulamek-okresowy' },
            math: mx(m2) + ' − ' + mx(m1) + ' = ' + dec(n2.toString()) + ' − ' + lowT + '\n' + M + 'x = ' + Nt });
        var raw = Nt + '/' + M;
        steps.push({ label: 'Dzielę przez ' + M, formula: { id: 'ulamek-okresowy' }, math: 'x = ' + raw + (fmt(x, {}) === raw ? '' : ' = ' + fmt(x, {})) });
        var text = fmt(x, {});
        steps.push({ label: 'Odpowiedź', math: 'x = ' + text });
        return done('Ułamek okresowy', text, toNum(x), steps);
    }
    /** @type {[number, string][]} */
    var ROMAN = [[1000, 'M'], [900, 'CM'], [500, 'D'], [400, 'CD'], [100, 'C'], [90, 'XC'], [50, 'L'], [40, 'XL'], [10, 'X'], [9, 'IX'], [5, 'V'], [4, 'IV'], [1, 'I']];
    function romanParts(n) {
        var parts = [];
        ROMAN.forEach(function (r) { while (n >= r[0]) { parts.push(r); n -= r[0]; } });
        return parts;
    }
    function romanMap(parts) {
        var seen = [];
        parts.forEach(function (r) { var t = r[0] + ' → ' + r[1]; if (seen.indexOf(t) < 0) seen.push(t); });
        return seen.join(', ');
    }
    function toRoman(n) {
        if (n < 1 || n > 3999) throw new NotSupported();
        var parts = romanParts(n), text = parts.map(function (r) { return r[1]; }).join('');
        var steps = [{ label: 'Liczba', math: String(n) }];
        steps.push({ label: 'Rozkładam liczbę na wartości znaków', formula: { id: 'liczby-rzymskie' }, math: n + ' = ' + parts.map(function (r) { return r[0]; }).join(' + ') });
        steps.push({ label: 'Zamieniam wartości na znaki', math: romanMap(parts), formula: { id: 'liczby-rzymskie' } });
        steps.push({ label: 'Odpowiedź', math: n + ' to ' + text });
        return done('Liczby rzymskie', text, null, steps);
    }
    function fromRoman(src) {
        var up = src.toUpperCase(), val = 0, i = 0, parts = [];
        ROMAN.forEach(function (r) { while (up.indexOf(r[1], i) === i) { parts.push(r); val += r[0]; i += r[1].length; } });
        if (i !== up.length || val < 1 || val > 3999 || romanParts(val).map(function (r) { return r[1]; }).join('') !== up) throw new NotSupported();
        var steps = [{ label: 'Liczba rzymska', math: up }];
        steps.push({ label: 'Odczytuję wartości znaków', math: parts.map(function (r) { return r[1] + ' → ' + r[0]; }).filter(function (t, j, a) { return a.indexOf(t) === j; }).join(', '), formula: { id: 'liczby-rzymskie' } });
        steps.push({ label: 'Dodaję wartości', formula: { id: 'liczby-rzymskie' }, math: parts.map(function (r) { return r[0]; }).join(' + ') + ' = ' + val });
        steps.push({ label: 'Odpowiedź', math: up + ' to ' + val });
        return done('Liczby rzymskie', String(val), val, steps);
    }
    function pointsOf(src) { // [EN] (1;2) albo (1, 2); przy ułamkach dziesiętnych z przecinkiem trzeba średnika
        var ps = [];
        src.replace(/\(([^()]*)\)/g, function (_, inner) {
            var parts = inner.indexOf(';') >= 0 ? inner.split(';') : inner.split(/,\s*/);
            if (parts.length !== 2) throw new NotSupported();
            ps.push(parts.map(function (t) { return evalExact(parseTokens(tokenize(t.trim(), {})), {}); }));
            return '';
        });
        if (ps.length !== 2) throw new NotSupported();
        return ps;
    }
    var ptText = function (P, ctx) { return '(' + fmt(P[0], ctx) + ', ' + fmt(P[1], ctx) + ')'; };
    var minus = function (a, b, ctx) { return fmt(a, ctx) + ' − ' + fmtParen(b, ctx); };
    function linearText(a, b, ctx) { // [EN] y = ax + b w szkolnym zapisie
        var aa = a.n < 0n ? neg(a) : a, coef = eq(aa, ONE) ? '' : isInt(aa) ? fmt(aa, ctx) : '(' + fmt(aa, ctx) + ')'; // [EN] (1/2)x, nie 1/2x
        var ax = isZero(a) ? '' : (a.n < 0n ? '−' : '') + coef + 'x';
        if (!ax) return fmt(b, ctx);
        return ax + (isZero(b) ? '' : b.n < 0n ? ' − ' + fmt(neg(b), ctx) : ' + ' + fmt(b, ctx));
    }
    function lineThrough(src) {
        var ps = pointsOf(src), A = ps[0], B = ps[1], ctx = {};
        if (eq(A[0], B[0]) && eq(A[1], B[1])) throw new NotSupported();
        var steps = [{ label: 'Punkty', math: 'A = ' + ptText(A, ctx) + ', B = ' + ptText(B, ctx) }];
        if (eq(A[0], B[0])) {
            steps.push({ label: 'Punkty mają ten sam x', math: 'prosta jest pionowa: x = ' + fmt(A[0], ctx) });
            return done('Prosta przez dwa punkty', 'x = ' + fmt(A[0], ctx), null, steps);
        }
        var dy = sub(B[1], A[1]), dx = sub(B[0], A[0]), a = div(dy, dx), b = sub(A[1], mul(a, A[0]));
        var raw = fmt(dy, ctx) + '/' + fmtParen(dx, ctx);
        steps.push({ label: 'Liczę współczynnik kierunkowy', formula: { id: 'prosta-dwa-punkty' },
            math: 'a = ⟦(' + minus(B[1], A[1], ctx) + ')/(' + minus(B[0], A[0], ctx) + ')⟧ = ' + (raw === fmt(a, ctx) ? '' : raw + ' = ') + fmt(a, ctx) });
        var ax = mul(a, A[0]);
        steps.push({ label: 'Liczę wyraz wolny', formula: { id: 'prosta-dwa-punkty' },
            math: 'b = ⟦' + fmt(A[1], ctx) + ' − ' + fmtParen(a, ctx) + ' · ' + fmtParen(A[0], ctx) + '⟧ = ' + minus(A[1], ax, ctx) + ' = ' + fmt(b, ctx) });
        var text = 'y = ' + linearText(a, b, ctx);
        steps.push({ label: 'Odpowiedź', math: text });
        return done('Prosta przez dwa punkty', text, null, steps);
    }
    function distance(src) {
        var ps = pointsOf(src), A = ps[0], B = ps[1], ctx = {};
        var dx = sub(B[0], A[0]), dy = sub(B[1], A[1]), d2 = add(mul(dx, dx), mul(dy, dy));
        var sr = simplifiedRoot(d2), res = {};
        sPut(res, sr.t, sr.q);
        var out = sText(res);
        var sq = function (r) { return r.n < 0n || !isInt(r) ? '(' + fmt(r, ctx) + ')²' : fmt(r, ctx) + '²'; };
        var steps = [{ label: 'Punkty', math: 'A = ' + ptText(A, ctx) + ', B = ' + ptText(B, ctx) }];
        var chain = '|AB| = ⟦√((' + minus(B[0], A[0], ctx) + ')² + (' + minus(B[1], A[1], ctx) + ')²)⟧ = √(' + sq(dx) + ' + ' + sq(dy) + ') = √(' + fmt(mul(dx, dx), ctx) + ' + ' + fmt(mul(dy, dy), ctx) + ') = √' + (isInt(d2) ? fmt(d2, ctx) : '(' + fmt(d2, ctx) + ')');
        if (out !== '√' + fmt(d2, ctx)) chain += ' = ' + out;
        steps.push({ label: 'Wstawiam do wzoru na długość odcinka', formula: { id: 'odleglosc-punktow' }, math: chain });
        steps.push({ label: 'Odpowiedź', math: '|AB| = ' + out });
        return done('Odległość punktów', out, Math.sqrt(toNum(d2)), steps);
    }
    function midpoint(src) {
        var ps = pointsOf(src), A = ps[0], B = ps[1], ctx = {};
        var sx = add(A[0], B[0]), sy = add(A[1], B[1]), S = [div(sx, R(2)), div(sy, R(2))];
        var plus = function (a, b) { return fmt(a, ctx) + (b.n < 0n ? ' + (' + fmt(b, ctx) + ')' : ' + ' + fmt(b, ctx)); };
        var half = function (v, a, b, sum, m) { var raw = (isInt(sum) ? fmt(sum, ctx) : '(' + fmt(sum, ctx) + ')') + '/2'; return v + ' = ⟦(' + plus(a, b) + ')/2⟧ = ' + raw + (raw === fmt(m, ctx) ? '' : ' = ' + fmt(m, ctx)); };
        var steps = [{ label: 'Punkty', math: 'A = ' + ptText(A, ctx) + ', B = ' + ptText(B, ctx) }];
        steps.push({ label: 'Liczę średnią współrzędnych', formula: { id: 'srodek-odcinka' },
            math: half('x', A[0], B[0], sx, S[0]) + '\n' + half('y', A[1], B[1], sy, S[1]) });
        var text = 'S = ' + ptText(S, ctx);
        steps.push({ label: 'Odpowiedź', math: text });
        return done('Środek odcinka', text, null, steps);
    }

    // ── schemat Bernoulliego: P(k sukcesów w n próbach) = C(n; k) · pᵏ · qⁿ⁻ᵏ ──
    function bernoulli(src) {
        var get = function (name) { var m = new RegExp('(?:^|[\\s,;])' + name + '\\s*=\\s*([\\d.,/]+)').exec(src); return m ? m[1].replace(/,(?=\d)/, '.') : null; };
        var nS = get('n'), kS = get('k'), pS = get('p');
        if (!nS || !kS || !pS || !/^\d+$/.test(nS) || !/^\d+$/.test(kS)) throw new NotSupported();
        var n = BigInt(nS), k = BigInt(kS);
        if (k > n || n > 60n) throw new NotSupported();
        var ctx = { dec: /\./.test(pS) };
        var p = evalExact(parseTokens(tokenize(pS, {})), {});
        if (p.n < 0n || p.n > p.d) throw new NotSupported();
        var q = sub(ONE, p), C = 1n;
        for (var i = 1n; i <= k; i++) C = C * (n - k + i) / i;
        var P = mul(R(C), mul(powR(p, Number(k)), powR(q, Number(n - k))));
        var pw = function (r, e) { return fmtParen(r, ctx).replace(/^(\d+)\/(\d+)$/, '($1/$2)') + (e === 1n ? '' : sup(e.toString())); };
        /** @type {Step[]} */
        var steps = [{ label: 'Dane', formula: { id: 'bernoulli' }, math: 'n = ' + n + ', k = ' + k + ', p = ' + fmt(p, ctx) + '\nq = 1 − p = ' + fmt(q, ctx) }];
        var mid = C + ' · ' + fmtParen(powR(p, Number(k)), ctx) + ' · ' + fmtParen(powR(q, Number(n - k)), ctx);
        steps.push({ label: 'Wstawiam do wzoru Bernoulliego', formula: { id: 'bernoulli', here: 'n = ' + n + ', k = ' + k + ', p = ' + fmt(p, ctx) },
            math: 'P = ⟦C(' + n + '; ' + k + ') · ' + pw(p, k) + ' · ' + pw(q, n - k) + '⟧ = ' + mid + ' = ' + fmt(P, ctx) });
        var text = 'P = ' + fmt(P, ctx) + (isInt(P) || ctx.dec ? '' : ' ≈ ' + fmtApprox(toNum(P)));
        steps.push({ label: 'Odpowiedź', math: text });
        return done('Schemat Bernoulliego', text, toNum(P), steps);
    }

    // ── suma ułamków algebraicznych: wspólny mianownik z rozkładu mianowników (1/x + 1/(x + 1)) ──
    function fracSum(ast) {
        var parts = [];
        (function split(n, sg) {
            if (n.k === 'add' && !n.paren) { split(n.a, sg); split(n.b, sg); return; }
            if (n.k === 'sub' && !n.paren) { split(n.a, sg); split(n.b, -sg); return; }
            parts.push({ sg: sg, n: n });
        })(ast, 1);
        if (parts.length < 2 || !parts.some(function (p) { return p.n.k === 'div' && hasVars(p.n.b); })) return null;
        var names = {}; (function walk(n) { if (n.k === 'var') names[n.v] = 1; if (n.a) walk(n.a); if (n.b) walk(n.b); })(ast);
        var vs = Object.keys(names);
        if (vs.length !== 1) return null;
        var v = vs[0], ctx = { dec: hasDecimal(ast) };
        var polyOf = function (n) { var t = collect(termsOf(n)); if (varsOf(t).some(function (w) { return w !== v; })) throw new NotSupported(); var c = coefs(t, v); if (c.some(function (x) { return !x; })) throw new NotSupported(); return c; };
        var trim = function (c) { c = c.slice(); while (c.length > 1 && isZero(c[c.length - 1])) c.pop(); return c; };
        var key = function (c) { return c.map(function (x) { return fmt(x, {}); }).join('|'); };
        // [EN] mianownik = lead · Π (czynnik moniczny)^n; czynniki liniowe albo nierozkładalny kwadrat
        var factorDen = function (c) {
            c = trim(c);
            if (c.length === 1) return { lead: c[0], fs: [] };
            var z = 0; while (isZero(c[z])) z++; // [EN] x² w mianowniku: czynnik x do potęgi
            if (z) { var rest0 = factorDen(c.slice(z)); var fx = rest0.fs.filter(function (f) { return f.c.length === 2 && isZero(f.c[0]); })[0]; if (fx) fx.n += z; else rest0.fs.unshift({ c: [ZERO, ONE], n: z }); return rest0; }
            if (c.length === 2) return { lead: c[1], fs: [{ c: [div(c[0], c[1]), ONE], n: 1 }] };
            var sf = schoolFactor(c, v, ctx);
            if (sf) return { lead: sf.lead, fs: sf.factors.map(function (f) { return { c: f.c, n: f.n }; }) };
            if (c.length > 3) throw new NotSupported();
            return { lead: c[2], fs: [{ c: c.map(function (x) { return div(x, c[2]); }), n: 1 }] };
        };
        var items = parts.map(function (p) {
            var isF = p.n.k === 'div';
            var N = polyOf(isF ? p.n.a : p.n), D = isF ? factorDen(polyOf(p.n.b)) : { lead: ONE, fs: [] };
            if (p.sg < 0) N = N.map(neg);
            return { N: N, D: D, raw: p.n, sg: p.sg };
        });
        // [EN] NWW: każdy czynnik w najwyższej potędze; liczba z przodu — NWW liczników mianowników (całkowite)
        var L = { lead: ONE, fs: [] };
        items.forEach(function (it) {
            if (!isInt(it.D.lead) && !isInt(neg(it.D.lead))) throw new NotSupported();
            var a = it.D.lead.n < 0n ? -it.D.lead.n : it.D.lead.n;
            L.lead = R(L.lead.n / gcd(L.lead.n, a) * a);
            it.D.fs.forEach(function (f) {
                var same = L.fs.filter(function (g) { return key(g.c) === key(f.c); })[0];
                if (same) same.n = Math.max(same.n, f.n); else L.fs.push({ c: f.c, n: f.n });
            });
        });
        var expand = function (D) { var out = [D.lead]; D.fs.forEach(function (f) { for (var i = 0; i < f.n; i++) out = polyMulCoefs(out, f.c); }); return trim(out); };
        var facT = function (f) { var t = polyText(f.c, v, ctx); return (f.c.length === 2 && isZero(f.c[0]) ? v : '(' + t + ')') + (f.n > 1 ? sup(String(f.n)) : ''); };
        var denT = function (D) { var lead = eq(D.lead, ONE) ? '' : eq(D.lead, neg(ONE)) ? '−' : fmt(D.lead, ctx); var body = lead + D.fs.map(facT).join(''); return body || '1'; };
        var asDen = function (D) { var t = denT(D); return /^(?:[a-z][²³⁴⁵⁶⁷⁸⁹]?|\d+)$/.test(t) ? t : '(' + t + ')'; }; // [EN] 5/(6x), nie 5/6x
        var numT = function (c) { var t = polyText(trim(c), v, ctx); return /[ +−]/.test(t.slice(1)) ? '(' + t + ')' : t; };
        var steps = [{ akcja: 'zadanie', label: 'Wyrażenie', math: show(ast, ctx) }];
        var conds = [];
        L.fs.forEach(function (f) { if (!(f.c.length === 2 && isZero(f.c[0]))) conds.push(polyText(f.c, v, ctx) + ' ≠ 0'); });
        var zeros = L.fs.filter(function (f) { return f.c.length === 2; }).map(function (f) { return neg(f.c[0]); });
        if (conds.length || zeros.length) steps.push({ akcja: 'zastrzegam', label: 'Zastrzegam dziedzinę', math: conds.join('\n') + (zeros.length ? (conds.length ? '\n' : '') + zeros.map(function (z) { return v + ' ≠ ' + fmt(z, ctx); }).join(', ') : ''), formula: { id: 'dziedzina' } });
        // [EN] rozszerzam każdy ułamek do wspólnego mianownika
        var Lt = asDen(L), total = [ZERO], nums = [];
        var ext = items.map(function (it, i) {
            var rest = { lead: div(L.lead, it.D.lead.n < 0n ? neg(it.D.lead) : it.D.lead), fs: [] };
            L.fs.forEach(function (f) {
                var have = it.D.fs.filter(function (g) { return key(g.c) === key(f.c); })[0], k = f.n - (have ? have.n : 0);
                if (k > 0) rest.fs.push({ c: f.c, n: k });
            });
            var M = expand(rest), num = polyMulCoefs(it.D.lead.n < 0n ? it.N.map(neg) : it.N, M);
            for (var j = 0; j < num.length; j++) total[j] = add(total[j] || ZERO, num[j]);
            nums.push({ c: trim(it.sg < 0 ? num.map(neg) : num), sg: it.sg });
            var mulT = rest.fs.length || !eq(rest.lead, ONE) ? denT(rest) : '';
            var nAbs = it.sg < 0 ? it.N.map(neg) : it.N, nTxt = numT(nAbs);
            var one = trim(nAbs).length === 1 && eq(trim(nAbs)[0], ONE);
            var shown = !mulT ? nTxt : one ? mulT : nTxt + ' · ' + (/^[a-z\d]+$/.test(mulT) || /^\(.*\)$/.test(mulT) ? mulT : '(' + mulT + ')'); // [EN] x · x, nie xx
            var sign = i === 0 ? (it.sg < 0 ? '−' : '') : (it.sg < 0 ? ' − ' : ' + ');
            return sign + (/[ +−·]/.test(shown) && !/^\(.*\)$/.test(shown) ? '(' + shown + ')' : shown) + '/' + Lt;
        });
        steps.push({ akcja: 'rozszerzam', label: 'Sprowadzam do wspólnego mianownika', formula: { id: 'wspolny-mianownik' }, math: show(ast, ctx) + ' = ' + ext.join('') });
        total = trim(total);
        var res = { N: total, D: L }, cut = false;
        // [EN] skracam czynniki liniowe, które zerują licznik
        L.fs.forEach(function (f) {
            if (f.c.length !== 2) return;
            var r = neg(f.c[0]);
            while (f.n > 0 && res.N.length > 1 && isZero(res.N.reduce(function (acc, c, i) { return add(acc, mul(c, powR(r, i))); }, ZERO))) {
                var q = [], cur = ZERO; // [EN] dzielenie przez (x − r) schematem Hornera
                for (var i = res.N.length - 1; i >= 1; i--) { cur = add(mul(cur, r), res.N[i]); q.unshift(cur); }
                res.N = q; f.n--; cut = true;
            }
        });
        L.fs = L.fs.filter(function (f) { return f.n > 0; });
        var sumT = numT(total) + '/' + Lt;
        var rawNum = nums.map(function (q, i) { var t = polyText(q.c, v, ctx), multi = /[ +−]/.test(t.slice(1)); return i === 0 ? (q.sg < 0 ? '−' + (multi ? '(' + t + ')' : t) : t) : (q.sg < 0 ? ' − ' : ' + ') + (multi || q.sg < 0 && t[0] === '−' ? '(' + t + ')' : t); }).join('');
        var rawT = '(' + rawNum + ')/' + Lt;
        steps.push({ akcja: 'dodaję-liczniki', label: 'Dodaję liczniki', math: (rawT.replace(/\s/g, '') === sumT.replace(/\s/g, '') ? '' : rawT + ' = ') + sumT });
        var outT = (L.fs.length || !eq(L.lead, ONE)) ? numT(res.N) + '/' + asDen(L) : polyText(trim(res.N.map(function (c) { return div(c, L.lead); })), v, ctx);
        if (cut) steps.push({ akcja: 'skracam', label: 'Skracam wspólny czynnik', math: sumT + ' = ' + outT, formula: { id: 'skracanie-ulamka' } });
        // [EN] bezpiecznik: wynik = wyrażenie w kilku punktach
        [1.37, -2.71, 3.3].forEach(function (x) {
            var env = {}; env[v] = x;
            var top = res.N.reduce(function (a, c, i) { return a + toNum(c) * Math.pow(x, i); }, 0), bot = toNum(L.lead) * L.fs.reduce(function (a, f) { return a * Math.pow(f.c.reduce(function (b, c, i) { return b + toNum(c) * Math.pow(x, i); }, 0), f.n); }, 1);
            var want = evalNum(ast, env);
            if (!isFinite(want) || Math.abs(top / bot - want) > 1e-9 * (1 + Math.abs(want))) throw new NotSupported();
        });
        var text = outT + (zeros.length ? ' (dla ' + zeros.map(function (z) { return v + ' ≠ ' + fmt(z, ctx); }).join(', ') + ')' : '');
        steps.push({ akcja: 'wynik', label: 'Wynik', math: text });
        return done('Upraszczanie', text, null, steps);
    }

    // ── Procenty krok po kroku: P% z B, B ± P%, ile procent A z B ──
    function percentSteps(src) {
        var N = '(\\d+(?:[.,]\\d+)?)', num = function (t) {
            var x = t.replace(',', '.').split('.');
            return x[1] ? R(BigInt(x[0] + x[1]), 10n ** BigInt(x[1].length)) : R(BigInt(x[0]));
        };
        var ctx = { dec: /[.,]\d/.test(src) }, steps, m;
        var toFrac = function (P) { // 20% = 20/100 = 1/5
            var f = div(P, R(100n)), raw = fmt(P, ctx) + '/100';
            return { f: f, step: { label: 'Zamieniam procent na ułamek', math: fmt(P, ctx) + '% = ⟦' + raw + '⟧' + (fmt(f, ctx) === raw ? '' : ' = ' + fmt(f, ctx)), formula: { id: 'procent-z-liczby' } } };
        };
        if ((m = new RegExp('^' + N + '\\s*%\\s*(?:z|of)\\s*' + N + '$').exec(src))) {
            var P = num(m[1]), B = num(m[2]), tf = toFrac(P), v = mul(tf.f, B);
            tf.step.formula.here = 'p = ' + fmt(P, ctx) + ', B = ' + fmt(B, ctx);
            steps = [{ label: 'Działanie', math: fmt(P, ctx) + '% z ' + fmt(B, ctx) }, tf.step, { label: 'Mnożę ułamek przez liczbę', math: fmt(tf.f, ctx) + ' · ' + fmt(B, ctx) + ' = ' + fmt(v, ctx) }];
            steps.push({ label: 'Wynik', math: fmt(v, ctx) });
            return done('Procenty', fmt(v, ctx), toNum(v), steps);
        }
        if ((m = new RegExp('^' + N + '\\s*([+\\-−])\\s*' + N + '\\s*%$').exec(src))) {
            var B2 = num(m[1]), plus = m[2] === '+', P2 = num(m[3]), tf2 = toFrac(P2), part = mul(tf2.f, B2), v2 = plus ? add(B2, part) : sub(B2, part);
            steps = [{ label: 'Działanie', math: fmt(B2, ctx) + (plus ? ' + ' : ' − ') + fmt(P2, ctx) + '%' }, tf2.step,
                { label: 'Liczę procent z liczby', math: fmt(tf2.f, ctx) + ' · ' + fmt(B2, ctx) + ' = ' + fmt(part, ctx) },
                { label: plus ? 'Dodaję procent do liczby' : 'Odejmuję procent od liczby', math: '⟦' + fmt(B2, ctx) + (plus ? ' + ' : ' − ') + fmt(part, ctx) + '⟧ = ' + fmt(v2, ctx),
                    formula: { id: 'zmiana-o-procent', here: 'p = ' + fmt(P2, ctx) + ', B = ' + fmt(B2, ctx) } }];
            steps.push({ label: 'Wynik', math: fmt(v2, ctx) });
            return done('Procenty', fmt(v2, ctx), toNum(v2), steps);
        }
        if ((m = new RegExp('^ile\\s*(?:procent|%)\\s*(?:stanowi\\s*)?' + N + '\\s*z\\s*' + N + '$').exec(src))) {
            var A = num(m[1]), B3 = num(m[2]);
            if (isZero(B3)) throw new NotSupported();
            var q = div(A, B3), pc = mul(q, R(100n)), raw3 = fmt(A, ctx) + '/' + fmt(B3, ctx);
            steps = [{ label: 'Działanie', math: 'ile procent ' + fmt(A, ctx) + ' z ' + fmt(B3, ctx) },
                { label: 'Zapisuję część jako ułamek', math: raw3 + (fmt(q, ctx) === raw3 ? '' : ' = ' + fmt(q, ctx)) },
                { label: 'Zamieniam ułamek na procent', math: '⟦' + fmt(q, ctx) + ' · 100%⟧ = ' + fmt(pc, ctx) + '%', formula: { id: 'jaki-procent', here: 'A = ' + fmt(A, ctx) + ', B = ' + fmt(B3, ctx) } }];
            steps.push({ label: 'Wynik', math: fmt(pc, ctx) + '%' });
            return done('Procenty', fmt(pc, ctx) + '%', toNum(pc), steps);
        }
        return null;
    }
    // ── Indeksy dolne i ciągi (a_1 w równaniach/układach, a_n = … jako wzór ciągu) ──
    function collapseIdxVars(n) {
        if (!n || typeof n !== 'object') return n;
        if (n.k === 'idx') {
            if (n.a && n.a.k === 'var' && n.b && n.b.k === 'num' && isInt(n.b.v) && n.b.v.n >= 0n) {
                return { k: 'var', v: n.a.v + sub_(n.b.v.n.toString()), paren: n.paren };
            }
            if (n.a && n.a.k === 'var' && n.b && n.b.k === 'var' && SUB[n.b.v]) {
                return { k: 'var', v: n.a.v + SUB[n.b.v], paren: n.paren };
            }
            throw new NotSupported();
        }
        var out = Object.assign({}, n);
        if (n.a) out.a = collapseIdxVars(n.a);
        if (n.b) out.b = collapseIdxVars(n.b);
        return out;
    }
    function astVarsList(n, out) {
        if (!n || typeof n !== 'object') return out;
        if (n.k === 'var' && out.indexOf(n.v) < 0) out.push(n.v);
        if (n.a) astVarsList(n.a, out);
        if (n.b) astVarsList(n.b, out);
        return out;
    }
    function solveSequence(lhs, rhs, rawRhs) {
        var seqName = lhs.a.v, iv = lhs.b.v;
        var rhsVars = astVarsList(rhs, []);
        if (rhsVars.length !== 1 || rhsVars[0] !== iv) return null;
        var ctx = { dec: hasDecimal(rhs) };
        var rhsText = show(rhs, ctx);
        var simpleSub = rhsText.length <= 28;
        var lines = [], answers = [];
        for (var k = 1; k <= 5; k++) {
            var label = seqName + sub_(String(k));
            var valText = null;
            try {
                var rEnv = {}; rEnv[iv] = R(BigInt(k));
                var ex = evalExact(rhs, rEnv);
                valText = fmt(ex, ctx);
                if (simpleSub) {
                    var pl = show(plugIn(rhs, iv, R(BigInt(k))), ctx);
                    lines.push(label + ' = ' + pl + ' = ' + valText);
                } else {
                    lines.push(label + ' = ' + valText);
                }
            } catch (e) {
                var nEnv = {}; nEnv[iv] = k;
                var nv = evalNum(rhs, nEnv);
                if (!isFinite(nv)) throw new NotSupported();
                var nearInt = Math.round(nv);
                valText = Math.abs(nv - nearInt) <= 1e-9 * (1 + Math.abs(nearInt)) ? (nearInt < 0 ? '−' + Math.abs(nearInt) : String(nearInt)) : fmtApprox(nv);
                lines.push(label + ' = ' + valText);
            }
            answers.push(label + ' = ' + valText);
        }
        var headName = seqName + (SUB[iv] || '_' + iv);
        var steps = [
            { label: 'Wzór ogólny ciągu', math: headName + ' = ' + rhsText },
            { label: 'Liczę kolejne wyrazy ciągu', math: lines.join('\n') }
        ];
        if (_limits && rawRhs) {
            try {
                var limDet = _limits.detect('lim ' + iv + '→∞ ' + rawRhs);
                var limRes = limDet && _limits.run(limDet);
                if (limRes && limRes.text && limRes.text !== UNSUPPORTED) {
                    steps.push({ label: 'Granica ciągu przy ' + iv + ' → ∞', math: 'lim(' + iv + '→∞) ' + headName + ' = ' + limRes.text });
                }
            } catch (_e) { /* granica opcjonalna — wyrazy ciągu już policzone */ }
        }
        return done('Ciąg', answers.join(', '), null, steps);
    }

    // ── Kombinatoryka: C(n; k), V(n; k), P(n) (dokładne BigInt) ──
    function factBig(n) { var p = 1n; for (var i = 2n; i <= BigInt(n); i++) p *= i; return p; }
    function prodChain(from, count) {
        var arr = [];
        for (var i = 0; i < count; i++) arr.push(String(from - i));
        return arr.join(' · ');
    }
    function solveCombinatorics(kind, n, k) {
        if (!Number.isInteger(n) || n < 0) throw new NotSupported();
        var res, steps, head, title;
        if (kind === 'P') {
            if (n > 170) throw new NotSupported();
            res = factBig(n); head = 'P(' + n + ')'; title = 'Permutacje';
            steps = [{ label: 'Permutacje', math: head + ' = ' + n + '!' + (n >= 2 && n <= 6 ? ' = ' + prodChain(n, n) : '') + ' = ' + res.toString() },
                { label: 'Wynik', math: head + ' = ' + res.toString() }];
        } else if (kind === 'V') {
            if (!Number.isInteger(k) || k < 0 || k > n || n > 200) throw new NotSupported();
            res = 1n; for (var vi = 0; vi < k; vi++) res *= BigInt(n - vi);
            head = 'V(' + n + '; ' + k + ')'; title = 'Wariacje bez powtórzeń';
            var diffV = n - k;
            steps = [{ label: 'Wariacje bez powtórzeń', math: head + ' = ' + n + '!/' + diffV + '!' + (k >= 1 && k <= 6 ? ' = ' + prodChain(n, k) : '') + ' = ' + res.toString() },
                { label: 'Wynik', math: head + ' = ' + res.toString() }];
        } else {
            if (!Number.isInteger(k) || k < 0 || n > 1000) throw new NotSupported();
            head = 'C(' + n + '; ' + k + ')'; title = 'Kombinacje';
            if (k > n) {
                res = 0n;
                steps = [{ label: 'Kombinacje (symbol Newtona)', math: head + ' = 0' }, { label: 'Wynik', math: head + ' = 0' }];
            } else {
                var m = Math.min(k, n - k);
                res = 1n; for (var ci = 0; ci < m; ci++) res = res * BigInt(n - ci) / BigInt(ci + 1);
                var stepMath = head + ' = ' + n + '!/(' + k + '! · ' + (n - k) + '!)';
                if (m >= 1 && m <= 6) stepMath += ' = (' + prodChain(n, m) + ')/(' + prodChain(m, m) + ')';
                stepMath += ' = ' + res.toString();
                steps = [{ label: 'Kombinacje (symbol Newtona)', math: stepMath },
                    { label: 'Wynik', math: head + ' = ' + res.toString() }];
            }
        }
        var numVal = res <= BigInt(Number.MAX_SAFE_INTEGER) ? Number(res) : null;
        return done(title, res.toString(), numVal, steps);
    }

    // ── Suma sigma: Σ(k=a..b) wyrażenie (skończona lub symbolowa 1..n dla wielomianów st. ≤ 3) ──
    function solveSigma(v, fromSrc, toSrc, bodySrc) {
        var bodyAst = parseTokens(tokenize(bodySrc, { calculus: true }));
        var ctx = { dec: hasDecimal(bodyAst) };
        var bodyText = show(bodyAst, ctx);
        var head = 'Σ(' + v + '=' + fromSrc + '..' + toSrc + ') ' + bodyText;
        if (/^-?\d+$/.test(fromSrc) && /^-?\d+$/.test(toSrc)) {
            var lo = Number(fromSrc), hi = Number(toSrc);
            if (!Number.isInteger(lo) || !Number.isInteger(hi) || lo > hi || hi - lo > 100) throw new NotSupported();
            var exactOk = true, totalR = ZERO, exactTerms = [];
            for (var i = lo; i <= hi; i++) {
                try {
                    var envR = {}; envR[v] = R(BigInt(i));
                    var rv = evalExact(bodyAst, envR);
                    exactTerms.push(rv);
                    totalR = add(totalR, rv);
                } catch (_e) { exactOk = false; break; }
            }
            if (exactOk) {
                var fmtT = function (r, idx) { var t = fmt(r, ctx); return idx > 0 && r.n < 0n ? '(' + t + ')' : t; };
                var chain = exactTerms.length <= 8
                    ? exactTerms.map(fmtT).join(' + ')
                    : fmtT(exactTerms[0], 0) + ' + ' + fmtT(exactTerms[1], 1) + ' + ' + fmtT(exactTerms[2], 2) + ' + … + ' + fmtT(exactTerms[exactTerms.length - 1], 1);
                var ansT = fmt(totalR, ctx);
                var stepsF = [
                    { label: 'Suma szeregu', math: head },
                    { label: 'Rozpisuję składniki sumy', math: chain + ' = ' + ansT },
                    { label: 'Wynik', math: ansT }
                ];
                return done('Suma szeregu', ansT, toNum(totalR), stepsF);
            }
            var totalN = 0, numTerms = [];
            for (var j = lo; j <= hi; j++) {
                var envN = {}; envN[v] = j;
                var nv = evalNum(bodyAst, envN);
                if (!isFinite(nv)) throw new NotSupported();
                numTerms.push(nv); totalN += nv;
            }
            var ansN = fmtApprox(totalN);
            var nChain = numTerms.length <= 6 ? numTerms.map(fmtApprox).join(' + ') : fmtApprox(numTerms[0]) + ' + ' + fmtApprox(numTerms[1]) + ' + … + ' + fmtApprox(numTerms[numTerms.length - 1]);
            return done('Suma szeregu', ansN, totalN, [
                { label: 'Suma szeregu', math: head },
                { label: 'Rozpisuję składniki sumy', math: nChain + ' ≈ ' + ansN },
                { label: 'Wynik', math: ansN }
            ]);
        }
        // Symbolowa górna granica: Σ(k=1..n) wielomian(k) stopnia ≤ 3
        if (fromSrc === '1' && /^[a-z]$/.test(toSrc) && toSrc !== v) {
            var poly = collect(termsOf(bodyAst)), vs = varsOf(poly);
            if (vs.length > 1 || (vs.length === 1 && vs[0] !== v)) throw new NotSupported();
            var c = coefs(poly, v);
            if (c.length > 4) throw new NotSupported();
            var c0 = c[0] || ZERO, c1 = c[1] || ZERO, c2 = c[2] || ZERO, c3 = c[3] || ZERO;
            var N = toSrc;
            // Klasyczne zwarte postaci dla pojedynczych potęg k, k², k³
            var closed = null;
            if (isZero(c0) && eq(c1, ONE) && isZero(c2) && isZero(c3)) closed = N + '(' + N + ' + 1)/2';
            else if (isZero(c0) && isZero(c1) && eq(c2, ONE) && isZero(c3)) closed = N + '(' + N + ' + 1)(2' + N + ' + 1)/6';
            else if (isZero(c0) && isZero(c1) && isZero(c2) && eq(c3, ONE)) closed = '(' + N + '(' + N + ' + 1)/2)²';
            var outC = [
                ZERO,
                add(add(c0, mul(c1, R(1, 2))), mul(c2, R(1, 6))),
                add(add(mul(c1, R(1, 2)), mul(c2, R(1, 2))), mul(c3, R(1, 4))),
                add(mul(c2, R(1, 3)), mul(c3, R(1, 2))),
                mul(c3, R(1, 4))
            ];
            while (outC.length > 1 && isZero(outC[outC.length - 1])) outC.pop();
            // Bezpiecznik: wynik zgadza się z sumą dla n = 1, 2, 3, 4
            var acc = ZERO;
            for (var chk = 1; chk <= 4; chk++) {
                var eC = {}; eC[v] = R(BigInt(chk));
                acc = add(acc, evalExact(bodyAst, eC));
                var pv = ZERO, np = ONE, nvR = R(BigInt(chk));
                for (var pi = 0; pi < outC.length; pi++) { pv = add(pv, mul(outC[pi], np)); np = mul(np, nvR); }
                if (!eq(acc, pv)) throw new NotSupported();
            }
            var ansS = closed || polyText(outC, N, ctx);
            return done('Suma szeregu', ansS, null, [
                { label: 'Suma szeregu', math: head },
                { label: 'Stosuję wzory na sumy potęg', math: head + ' = ' + ansS },
                { label: 'Wynik', math: ansS }
            ]);
        }
        throw new NotSupported();
    }

    // ── Rozpoznawanie ciągu z podanych wyrazów: arytmetyczny, geometryczny, kwadratowy, Fibonacciego ──
    function solveSequenceDetect(src) {
        var rawParts = src.split(/\s*;\s*|,\s+/).map(function (x) { return x.trim(); }).filter(Boolean);
        if (rawParts.length < 3 || rawParts.length > 20) throw new NotSupported();
        var dec = rawParts.some(function (x) { return /[.,]\d/.test(x); });
        var ctx = { dec: dec };
        var a = rawParts.map(function (p) { return evalExact(parseTokens(tokenize(p, {})), {}); });
        var m = a.length, listText = a.map(function (x) { return fmt(x, ctx); }).join(', ');
        var head = { label: 'Wyrazy ciągu', math: listText };
        // 1. Ciąg arytmetyczny (stała różnica r)
        var r = sub(a[1], a[0]), isArith = true;
        for (var i = 2; i < m; i++) if (!eq(sub(a[i], a[i - 1]), r)) { isArith = false; break; }
        if (isArith) {
            var c0 = sub(a[0], r);
            var formulaA = polyText([c0, r], 'n', ctx);
            var nextA = add(a[m - 1], r);
            var diffsA = [];
            for (var di = 1; di < Math.min(m, 5); di++) diffsA.push(fmt(a[di], ctx) + ' − ' + fmtParen(a[di - 1], ctx) + ' = ' + fmt(r, ctx));
            return done('Ciąg arytmetyczny', 'aₙ = ' + formulaA + ', kolejny: ' + fmt(nextA, ctx), null, [
                head,
                { label: 'Sprawdzam różnice kolejnych wyrazów', math: diffsA.join(',  ') + '\nr = ' + fmt(r, ctx) },
                { label: 'Wzór ogólny ciągu arytmetycznego', math: 'aₙ = ' + formulaA },
                { label: 'Kolejny wyraz ciągu', math: 'a' + sub_(String(m + 1)) + ' = ' + fmt(a[m - 1], ctx) + (r.n < 0n ? ' − ' + fmt(neg(r), ctx) : ' + ' + fmt(r, ctx)) + ' = ' + fmt(nextA, ctx) }
            ]);
        }
        // 2. Ciąg geometryczny (stały iloraz q ≠ 0)
        if (a.every(function (x) { return !isZero(x); })) {
            var q = div(a[1], a[0]), isGeom = true;
            for (var gi = 2; gi < m; gi++) if (!eq(div(a[gi], a[gi - 1]), q)) { isGeom = false; break; }
            if (isGeom) {
                var qTxt = q.n < 0n || !isInt(q) ? '(' + fmt(q, ctx) + ')' : fmt(q, ctx);
                var formulaG = eq(a[0], ONE) ? qTxt + '^(n − 1)' : eq(a[0], q) ? qTxt + '^n' : fmt(a[0], ctx) + ' · ' + qTxt + '^(n − 1)';
                var nextG = mul(a[m - 1], q);
                var ratsG = [];
                for (var ri = 1; ri < Math.min(m, 5); ri++) ratsG.push(fmt(a[ri], ctx) + '/' + fmtDen(a[ri - 1], ctx) + ' = ' + fmt(q, ctx));
                return done('Ciąg geometryczny', 'aₙ = ' + formulaG + ', kolejny: ' + fmt(nextG, ctx), null, [
                    head,
                    { label: 'Sprawdzam ilorazy kolejnych wyrazów', math: ratsG.join(',  ') + '\nq = ' + fmt(q, ctx) },
                    { label: 'Wzór ogólny ciągu geometrycznego', math: 'aₙ = ' + formulaG },
                    { label: 'Kolejny wyraz ciągu', math: 'a' + sub_(String(m + 1)) + ' = ' + fmt(a[m - 1], ctx) + ' · ' + fmtParen(q, ctx) + ' = ' + fmt(nextG, ctx) }
                ]);
            }
        }
        // 3. Ciąg kwadratowy (min. 4 wyrazy, stałe drugie różnice ≠ 0)
        if (m >= 4) {
            var d1 = []; for (var k1 = 1; k1 < m; k1++) d1.push(sub(a[k1], a[k1 - 1]));
            var d20 = sub(d1[1], d1[0]), isQuad = !isZero(d20);
            for (var k2 = 2; k2 < d1.length; k2++) if (!eq(sub(d1[k2], d1[k2 - 1]), d20)) { isQuad = false; break; }
            if (isQuad) {
                var A = div(d20, R(2)), B = sub(d1[0], mul(R(3), A)), C = sub(sub(a[0], A), B);
                var evalQ = function (nn) { var nr = R(BigInt(nn)); return add(add(mul(mul(A, nr), nr), mul(B, nr)), C); };
                var validQ = true;
                for (var qk = 1; qk <= m; qk++) if (!eq(evalQ(qk), a[qk - 1])) { validQ = false; break; }
                if (validQ) {
                    var formulaQ = polyText([C, B, A], 'n', ctx);
                    var nextQ = evalQ(m + 1);
                    return done('Ciąg kwadratowy', 'aₙ = ' + formulaQ + ', kolejny: ' + fmt(nextQ, ctx), null, [
                        head,
                        { label: 'Sprawdzam drugie różnice', math: 'Δ² = ' + fmt(d20, ctx) },
                        { label: 'Wzór ogólny ciągu kwadratowego', math: 'aₙ = ' + formulaQ },
                        { label: 'Kolejny wyraz ciągu', math: 'a' + sub_(String(m + 1)) + ' = ' + fmt(nextQ, ctx) }
                    ]);
                }
            }
            // 4. Ciąg rekurencyjny addytywny (Fibonacciego): a_n = a_(n-1) + a_(n-2)
            var isFib = true;
            for (var fi2 = 2; fi2 < m; fi2++) if (!eq(a[fi2], add(a[fi2 - 1], a[fi2 - 2]))) { isFib = false; break; }
            if (isFib) {
                var nextF = add(a[m - 1], a[m - 2]);
                return done('Ciąg rekurencyjny', 'aₙ = a_(n − 1) + a_(n − 2), kolejny: ' + fmt(nextF, ctx), null, [
                    head,
                    { label: 'Sprawdzam zależność rekurencyjną', math: fmt(a[0], ctx) + ' + ' + fmtParen(a[1], ctx) + ' = ' + fmt(a[2], ctx) + ',  ' + fmt(a[1], ctx) + ' + ' + fmtParen(a[2], ctx) + ' = ' + fmt(a[3], ctx) },
                    { label: 'Wzór rekurencyjny ciągu', math: 'aₙ = a_(n − 1) + a_(n − 2)' },
                    { label: 'Kolejny wyraz ciągu', math: 'a' + sub_(String(m + 1)) + ' = ' + fmt(a[m - 1], ctx) + ' + ' + fmtParen(a[m - 2], ctx) + ' = ' + fmt(nextF, ctx) }
                ].concat(fibGolden(a, ctx)));
            }
        }
        var fr = fracSequence(rawParts, head, ctx);
        if (fr) return fr;
        var pr = primeSequence(a, head, ctx);
        if (pr) return pr;
        throw new NotSupported();
    }
    // [EN] wykład AIE: ilorazy kolejnych liczb Fibonacciego → φ = (1 + √5)/2, wzór jawny Bineta (tylko ciąg od 1, 1)
    function fibGolden(a, ctx) {
        if (!eq(a[0], ONE) || !eq(a[1], ONE)) return [];
        var lines = [], fib = [1, 1];
        while (fib.length < 15) fib.push(fib[fib.length - 1] + fib[fib.length - 2]);
        [4, 5, 6, 9, 14].forEach(function (k) { var q = fib[k] / fib[k - 1], ex = Math.abs(q * 1000 - Math.round(q * 1000)) < 1e-9; lines.push(fib[k] + '/' + fib[k - 1] + (ex ? ' = ' : ' ≈ ') + fmtApprox(q)); });
        return [
            { label: 'Ilorazy kolejnych wyrazów dążą do złotej liczby', math: lines.join(',  ') + '\nlim(n→∞) aₙ₊₁/aₙ = φ = (1 + √5)/2 ≈ 1,61803' },
            { label: 'Wzór jawny (Bineta)', math: 'aₙ = 1/√5 · (((1 + √5)/2)ⁿ − ((1 − √5)/2)ⁿ)' }
        ];
    }
    // [EN] 3/2; 4/3; 5/4 → liczniki i mianowniki osobno arytmetyczne: aₙ = (n + 2)/(n + 1)
    function fracSequence(rawParts, head, ctx) {
        var mm = rawParts.map(function (x) { return /^(-?\d+)\s*\/\s*(\d+)$/.exec(x); });
        if (mm.some(function (x) { return !x; })) return null;
        var nums = mm.map(function (x) { return R(x[1]); }), dens = mm.map(function (x) { return R(x[2]); }), k = mm.length;
        var rn = sub(nums[1], nums[0]), rd = sub(dens[1], dens[0]);
        for (var i = 2; i < k; i++) if (!eq(sub(nums[i], nums[i - 1]), rn) || !eq(sub(dens[i], dens[i - 1]), rd)) return null;
        if (isZero(rd)) return null; // [EN] stały mianownik to zwykły ciąg arytmetyczny
        var nP = polyText([sub(nums[0], rn), rn], 'n', ctx), dP = polyText([sub(dens[0], rd), rd], 'n', ctx);
        var wrap = function (t) { return /[+−]/.test(t.replace(/^−/, '')) ? '(' + t + ')' : t; };
        var formula = wrap(nP) + '/' + wrap(dP), next = fmt(add(nums[k - 1], rn), ctx) + '/' + fmt(add(dens[k - 1], rd), ctx);
        return done('Ciąg', 'aₙ = ' + formula + ', kolejny: ' + next, null, [
            head,
            { label: 'Sprawdzam liczniki i mianowniki', math: 'liczniki: ' + nums.map(function (x) { return fmt(x, ctx); }).join(', ') + ' (co ' + fmt(rn, ctx) + ')\nmianowniki: ' + dens.map(function (x) { return fmt(x, ctx); }).join(', ') + ' (co ' + fmt(rd, ctx) + ')' },
            { label: 'Wzór ogólny ciągu', math: 'aₙ = ' + formula },
            { label: 'Kolejny wyraz ciągu', math: 'a' + sub_(String(k + 1)) + ' = ' + next }
        ]);
    }
    // [EN] 2, 3, 5, 7, 11: kolejne liczby pierwsze — wykład: nie ma wzoru na n-tą liczbę pierwszą
    function primeSequence(a, head, ctx) {
        if (a.length < 4 || a.some(function (x) { return !isInt(x) || x.n < 2n || x.n > 1000000n; })) return null;
        var isP = function (n) { if (n < 2) return false; for (var d = 2; d * d <= n; d++) if (n % d === 0) return false; return true; };
        var vals = a.map(function (x) { return Number(x.n); });
        if (!isP(vals[0])) return null;
        for (var i = 1; i < vals.length; i++) { var q = vals[i - 1] + 1; while (!isP(q)) q++; if (q !== vals[i]) return null; }
        var nx = vals[vals.length - 1] + 1; while (!isP(nx)) nx++;
        return done('Ciąg', 'kolejne liczby pierwsze, kolejny: ' + nx, null, [
            head,
            { label: 'Sprawdzam, czy to kolejne liczby pierwsze', math: vals.join(', ') + ' — każda dzieli się tylko przez 1 i przez siebie, a między nimi nie ma innych liczb pierwszych' },
            { label: 'Kolejny wyraz ciągu', math: 'a' + sub_(String(vals.length + 1)) + ' = ' + nx + ' (nie ma wzoru na n-tą liczbę pierwszą)' }
        ]);
    }

    // ── Monotoniczność i ograniczoność ciągu (wykład AIE): znak aₙ₊₁ − aₙ dla każdego n ∈ ℕ ──
    // aₙ = P(n)/Q(n), wielomiany o współczynnikach wymiernych. Znak sprawdzany dokładnie: do granicy Cauchy'ego
    // każde n osobno, dalej decyduje najwyższy współczynnik — bez zgadywania z wykresu.
    function pTrim(c) { while (c.length > 1 && isZero(c[c.length - 1])) c.pop(); return c; }
    function pAdd(a, b) { var o = []; for (var i = 0; i < Math.max(a.length, b.length); i++) o.push(add(a[i] || ZERO, b[i] || ZERO)); return pTrim(o); }
    function pNeg(a) { return a.map(neg); }
    function pMul(a, b) {
        var o = []; for (var i = 0; i < a.length + b.length - 1; i++) o.push(ZERO);
        for (var x = 0; x < a.length; x++) for (var y = 0; y < b.length; y++) o[x + y] = add(o[x + y], mul(a[x], b[y]));
        return pTrim(o);
    }
    function pShift(a) { // [EN] P(n) → P(n + 1)
        var o = [ZERO];
        for (var i = a.length - 1; i >= 0; i--) o = pAdd(pMul(o, [ONE, ONE]), [a[i]]);
        return o;
    }
    function pAt(a, n) { var r = ZERO; for (var i = a.length - 1; i >= 0; i--) r = add(mul(r, R(n)), a[i]); return r; }
    function pZero(a) { return a.length === 1 && isZero(a[0]); }
    function ratOf(n, v) { // [EN] AST → {N, D}: tylko liczby, zmienna v i działania wymierne
        switch (n.k) {
            case 'num': return { N: [n.v], D: [ONE] };
            case 'var': if (n.v !== v) throw new NotSupported(); return { N: [ZERO, ONE], D: [ONE] };
            case 'neg': var q = ratOf(n.a, v); return { N: pNeg(q.N), D: q.D };
            case 'add': case 'sub': {
                var x = ratOf(n.a, v), y = ratOf(n.b, v), yN = n.k === 'sub' ? pNeg(y.N) : y.N;
                return { N: pAdd(pMul(x.N, y.D), pMul(yN, x.D)), D: pMul(x.D, y.D) };
            }
            case 'mul': { var m1 = ratOf(n.a, v), m2 = ratOf(n.b, v); return { N: pMul(m1.N, m2.N), D: pMul(m1.D, m2.D) }; }
            case 'div': {
                var d1 = ratOf(n.a, v), d2 = ratOf(n.b, v);
                if (pZero(d2.N)) throw new NotSupported();
                return { N: pMul(d1.N, d2.D), D: pMul(d1.D, d2.N) };
            }
            case 'pow': {
                if (n.b.k !== 'num' || !isInt(n.b.v) || n.b.v.n < 0n || n.b.v.n > 12n) throw new NotSupported();
                var base = ratOf(n.a, v), out = { N: [ONE], D: [ONE] };
                for (var k = 0n; k < n.b.v.n; k++) out = { N: pMul(out.N, base.N), D: pMul(out.D, base.D) };
                return out;
            }
        }
        throw new NotSupported();
    }
    function signsFrom1(c, limit) { // [EN] znaki P(1..limit); dalej znak najwyższego współczynnika
        var out = [];
        for (var n = 1; n <= limit; n++) { var v = pAt(c, n); out.push(isZero(v) ? 0 : v.n < 0n ? -1 : 1); }
        return out;
    }
    function cauchy(c) { // [EN] wszystkie pierwiastki rzeczywiste leżą w |x| ≤ 1 + max |aᵢ/aₙ|
        if (c.length < 2) return 1;
        var lead = c[c.length - 1], m = 0;
        for (var i = 0; i < c.length - 1; i++) m = Math.max(m, Math.abs(toNum(div(c[i], lead))));
        return Math.ceil(1 + m) + 1;
    }
    function polyShow(c, v, ctx) { return polyText(c, v, ctx); }
    function wrapP(t) { return /[+−]/.test(t.replace(/^−/, '')) ? '(' + t + ')' : t; }
    function fracShow(N, D, v, ctx) {
        var nt = polyShow(N, v, ctx);
        if (D.length === 1 && eq(D[0], ONE)) return nt;
        return wrapP(nt) + '/' + wrapP(polyShow(D, v, ctx));
    }
    function solveMonotonic(src) {
        var v = 'n', ast = parseTokens(tokenize(src, { calculus: true }));
        var ctx = { dec: hasDecimal(ast) };
        var q = ratOf(ast, v);
        if (pZero(q.N) && q.N.length === 1) throw new NotSupported();
        var N0 = q.N, D0 = q.D, N1 = pShift(N0), D1 = pShift(D0);
        var ND = pAdd(pMul(N1, D0), pNeg(pMul(N0, D1))), DD = pMul(D1, D0);
        var limit = Math.max(cauchy(ND), cauchy(D0), cauchy(D1), 3);
        if (limit > 5000) throw new NotSupported();
        var sD0 = signsFrom1(D0, limit + 1);
        if (sD0.indexOf(0) >= 0) throw new NotSupported(); // [EN] mianownik zero dla jakiegoś n ∈ ℕ — ciąg nieokreślony
        var userTxt = show(ast, ctx);
        var shifted = userTxt.replace(/n/g, '(n + 1)');
        var a1Txt = fracShow(N1, D1, v, ctx), a0Txt = fracShow(N0, D0, v, ctx);
        var steps = [{ label: 'Wzór ogólny ciągu', math: 'aₙ = ' + userTxt }];
        steps.push({ label: 'Wyznaczam aₙ₊₁', math: 'aₙ₊₁ = ' + shifted + (shifted.replace(/\s/g, '') !== a1Txt.replace(/\s/g, '') ? ' = ' + a1Txt : '') });
        // [EN] różnica jak na wykładzie: wspólny mianownik, iloczyny rozpisane osobno, na końcu jeden ułamek
        var diffLines;
        var simpleD = D0.length === 1 && D1.length === 1;
        var ndTxt = polyShow(ND, v, ctx);
        if (simpleD) {
            var dv = D0[0]; // [EN] stały mianownik: różnica wielomianów
            diffLines = 'aₙ₊₁ − aₙ = ' + a1Txt + ' − ' + wrapP(a0Txt) + ' = ' + fracShow(ND, [mul(dv, dv)], v, ctx);
        } else {
            var prod = function (A, B) { var x = wrapP(polyShow(A, v, ctx)), y = wrapP(polyShow(B, v, ctx)); return /^\(/.test(y) || !/^\(/.test(x) ? x + y : y + x; }; // [EN] n(n² + 1), nie (n² + 1)n
            var p1 = prod(N1, D0), p0 = prod(N0, D1), den = prod(D1, D0);
            var e1 = polyShow(pMul(N1, D0), v, ctx), e0 = polyShow(pMul(N0, D1), v, ctx);
            diffLines = 'aₙ₊₁ − aₙ = ' + a1Txt + ' − ' + a0Txt + ' = (' + p1 + ' − ' + p0 + ')/(' + den + ')'
                + '\n= (' + e1 + ' − ' + wrapP(e0) + ')/(' + den + ')'
                + '\n= ' + wrapP(ndTxt) + '/(' + den + ')';
        }
        steps.push({ label: 'Liczę różnicę aₙ₊₁ − aₙ', math: diffLines });
        // [EN] znak różnicy dla każdego n ∈ ℕ
        var sN = signsFrom1(ND, limit), sDD = signsFrom1(DD, limit), sg = [];
        for (var i = 0; i < limit; i++) sg.push(sN[i] * sDD[i]);
        var leadSign = pZero(ND) ? 0 : (ND[ND.length - 1].n < 0n ? -1 : 1) * (DD[DD.length - 1].n < 0n ? -1 : 1);
        var allSame = function (arr, x) { return arr.every(function (y) { return y === x; }); };
        var constSign = function (arr) { return arr.every(function (y) { return y === arr[0]; }) ? arr[0] : null; };
        var word = function (x) { return x > 0 ? 'dodatni' : 'ujemny'; };
        var numC = constSign(sN), denC = constSign(sDD), why;
        if (pZero(ND)) why = 'aₙ₊₁ − aₙ = 0 dla każdego n';
        else {
            var numTxt = ND.length === 1 ? ndTxt + (sN[0] < 0 ? ' < 0' : ' > 0') : (simpleD ? 'różnica ' : 'licznik ') + ndTxt + (numC ? ' jest ' + word(numC) + ' dla każdego n ≥ 1' : ' zmienia znak');
            var denTxt = DD.length === 1 ? '' : 'mianownik ' + (simpleD ? '' : '') + 'jest ' + (denC ? word(denC) + ' dla każdego n ≥ 1, bo każdy nawias jest ' + word(denC === 1 ? 1 : -1) : 'różnego znaku');
            why = numTxt + (denTxt ? ', ' + denTxt : '');
        }
        var kind, n0 = 1, resText;
        if (pZero(ND)) { kind = 'stały'; resText = 'ciąg stały'; }
        else if (allSame(sg, 1)) { kind = 'rosnący'; }
        else if (allSame(sg, -1)) { kind = 'malejący'; }
        else if (sg.every(function (x) { return x >= 0; })) { kind = 'słabo rosnący (niemalejący)'; }
        else if (sg.every(function (x) { return x <= 0; })) { kind = 'słabo malejący (nierosnący)'; }
        else {
            n0 = sg.length; while (n0 > 1 && sg[n0 - 2] === leadSign) n0--;
            kind = leadSign > 0 ? 'rosnący od n = ' + n0 : 'malejący od n = ' + n0;
        }
        var rel = pZero(ND) ? 'aₙ₊₁ = aₙ' : kind === 'rosnący' ? 'aₙ₊₁ − aₙ > 0, czyli aₙ₊₁ > aₙ' : kind === 'malejący' ? 'aₙ₊₁ − aₙ < 0, czyli aₙ₊₁ < aₙ' : null;
        if (!rel) {
            var tbl = [];
            for (var j = 1; j <= Math.min(sg.length, n0 + 1, 8); j++) tbl.push('n = ' + j + ': ' + (sg[j - 1] > 0 ? '> 0' : sg[j - 1] < 0 ? '< 0' : '= 0'));
            rel = tbl.join(',  ');
        }
        steps.push({ label: 'Badam znak różnicy', math: why + '\n' + rel });
        resText = resText || 'ciąg ' + kind;
        var monoFrom1 = kind === 'rosnący' || kind === 'malejący' || /^słabo/.test(kind);
        steps.push({ label: 'Wniosek o monotoniczności', math: monoFrom1 || kind === 'stały' ? 'dla każdego n ∈ ℕ: ' + rel.split(', czyli ').pop() + ' — ' + resText
            : 'ciąg nie jest monotoniczny od początku, ale dla n ≥ ' + n0 + ' jest ' + (leadSign > 0 ? 'rosnący' : 'malejący') });
        // [EN] ograniczoność: granica + pierwszy wyraz (twierdzenie o ciągu monotonicznym i ograniczonym)
        var a1 = div(pAt(N0, 1), pAt(D0, 1));
        var limTxt = null, limVal = null;
        if (_limits) {
            try {
                var ld = _limits.detect('lim n→∞ ' + src), lr = ld && _limits.run(ld);
                if (lr && lr.text && lr.text !== UNSUPPORTED) { limTxt = lr.text; limVal = lr.value; }
            } catch (_e) { /* granica opcjonalna */ }
        }
        if (limTxt) {
            var finite = typeof limVal === 'number' && isFinite(limVal);
            steps.push({ label: 'Granica ciągu przy n → ∞', math: 'lim(n→∞) aₙ = ' + limTxt });
            var bound;
            if (!finite) {
                var up = !/−∞/.test(limTxt), extreme = null, kk = monoFrom1 ? 1 : n0;
                for (var t = 1; t <= kk; t++) { var at = div(pAt(N0, t), pAt(D0, t)); if (!extreme || (up ? toNum(at) < toNum(extreme) : toNum(at) > toNum(extreme))) extreme = at; }
                bound = 'ciąg nie jest ograniczony ' + (up ? 'z góry' : 'z dołu') + ', bo aₙ → ' + limTxt
                    + (extreme && (monoFrom1 || leadSign === (up ? 1 : -1)) ? '\nale ' + (up ? 'z dołu' : 'z góry') + ' tak: aₙ ' + (up ? '≥ ' : '≤ ') + fmt(extreme, ctx) + ' (' + (up ? 'najmniejszy' : 'największy') + ' wyraz)' : '');
            }
            else if (kind === 'malejący' || kind === 'słabo malejący (nierosnący)') bound = limTxt + (kind === 'malejący' ? ' < ' : ' ≤ ') + 'aₙ ≤ a₁ = ' + fmt(a1, ctx) + ', więc ciąg jest ograniczony';
            else if (kind === 'rosnący' || kind === 'słabo rosnący (niemalejący)') bound = 'a₁ = ' + fmt(a1, ctx) + ' ≤ aₙ' + (kind === 'rosnący' ? ' < ' : ' ≤ ') + limTxt + ', więc ciąg jest ograniczony';
            else if (kind === 'stały') bound = 'aₙ = ' + fmt(a1, ctx) + ' dla każdego n, więc ciąg jest ograniczony';
            else bound = 'ciąg ma skończoną granicę ' + limTxt + ', więc jest ograniczony (każdy ciąg zbieżny jest ograniczony)';
            steps.push({ label: 'Ograniczoność', math: bound });
            if (finite && monoFrom1) steps.push({ label: 'Wniosek o zbieżności', math: 'ciąg monotoniczny i ograniczony jest zbieżny: lim(n→∞) aₙ = ' + limTxt });
            if (finite) resText += ', ograniczony';
        }
        return done('Monotoniczność ciągu', resText, null, steps);
    }

    function runParsed(d, opts) {
        if (d.mode === 'comb') return solveCombinatorics(d.kind, d.n, d.k);
        if (d.mode === 'sigma') return solveSigma(d.v, d.fromSrc, d.toSrc, d.bodySrc);
        if (d.mode === 'seqdetect') return solveSequenceDetect(d.src);
        if (d.mode === 'monotonic') return solveMonotonic(d.src);
        if (d.mode === 'auto' && /%|procent/.test(d.src)) { var pr = percentSteps(d.src.trim()); if (pr) return pr; }
        if (d.mode === 'gcd' || d.mode === 'lcm') return gcdLcm(d.src, d.mode);
        if (d.mode === 'vertex' || d.mode === 'canon') return vertex(d.src, d.mode === 'canon');
        if (d.mode === 'delta') return delta(d.src);
        if (d.mode === 'bernoulli') return bernoulli(d.src);
        if (d.mode === 'periodic') return periodic(d.sign, d.I, d.A, d.P);
        if (d.mode === 'roman') return toRoman(d.n);
        if (d.mode === 'unroman') return fromRoman(d.src);
        if (d.mode === 'line') return lineThrough(d.src);
        if (d.mode === 'dist') return distance(d.src);
        if (d.mode === 'mid') return midpoint(d.src);
        if (d.mode === 'divisors') return divisors(d.src);
        if (d.mode === 'period') return solvePeriod(d.src);
        if (d.mode === 'domain') return solveDomain(d.src);
        if (d.mode === 'range') return solveRange(d.src);
        if (d.mode === 'asym') return solveAsymptotes(d.src);
        if (d.mode === 'fmono') return solveFMono(d.src, d.ext);
        if (d.mode === 'parity') return solveParity(d.src);
        if (d.mode === 'compose') return solveCompose(d.outer, d.inner, d.src);
        if (d.mode === 'inverse') return solveInverse(d.src);
        if (d.mode === 'injective') return solveInjective(d.src);
        if (d.mode === 'prime') return primeCheck(d.src);
        if (d.mode === 'value') return valueAt(d.src, d.v, d.point);
        // [EN] układ: „x + y = 5, x − y = 1” albo ze średnikiem; przecinek bez spacji to ułamek dziesiętny (2,5)
        var eqs = d.mode === 'simplify' || d.mode === 'factor' ? [d.src] : d.src.split(/\s*;\s*|,\s+(?=[^,]*[=<>≤≥≠])/);
        // [EN] układ (2–6 wierszy, równania i nierówności): jedna rozdzielnia — solveSystemAny
        if (eqs.length >= 2 && eqs.length <= 6 && eqs.every(function (e) { return /[=<>≤≥≠]/.test(e); })) {
            var sysR = solveSystemAny(eqs, opts);
            if (sysR) return sysR;
        }
        // [EN] równanie z e (eˣ = 1): stała e tylko tam, gdzie jest znak równości lub nierówności
        var parts = parseEquationParts(d.src, /[=<>≤≥]/.test(d.src) && /(?:^|[^a-z])e(?![a-z])/.test(d.src) ? Object.assign({ econst: true }, opts || {}) : opts || {});
        if (parts.lhs) {
            if (d.mode === 'simplify' || d.mode === 'factor') return null;
            if (parts.rel === '=' && parts.lhs.k === 'idx' && parts.lhs.a.k === 'var' && parts.lhs.b.k === 'var') {
                var eqPos = d.src.indexOf('=');
                var seqRes = solveSequence(parts.lhs, parts.rhs, eqPos >= 0 ? d.src.slice(eqPos + 1).trim() : null);
                if (seqRes) return seqRes;
            }
            var lhsC = collapseIdxVars(parts.lhs), rhsC = collapseIdxVars(parts.rhs);
            if (parts.rel !== '=') return solveInequality(lhsC, parts.rel, rhsC);
            return solveEquation(lhsC, rhsC);
        }
        var ast = collapseIdxVars(parts.expr);
        if (d.mode === 'solve') {
            if (!hasVars(ast)) return null;
            return solveEquation(ast, { k: 'num', v: ZERO });
        }
        if (d.mode === 'factor') return factorize(ast);
        if (d.mode === 'simplify' && hasVars(ast)) { var ts = trigSumProduct(ast) || trigSimplify(ast); if (ts) return typ(ts, 'upraszczanie-trygonometryczne'); var fs = fracSum(ast); if (fs) return typ(fs, 'upraszczanie-sumy-ułamków'); }
        if (d.mode === 'simplify') return hasVars(ast) ? simplify(ast) : arithmetic(ast);
        return hasVars(ast) ? simplify(ast) : arithmetic(ast);
    }
    function safely(fn) {
        try { return fn(); }
        catch (e) {
            if (e instanceof NotSupported || e instanceof RangeError) return unsupported();
            return null; // [EN] jeszcze niedopisane wyrażenie
        }
    }

    // [EN] krok z polem `how` (rachunek pod „Pokaż, jak”) → podkroki `sub` tuż przed nim i `focus`, jak w granicach (js/step-focus.js).
    // Rozwijane dopiero tutaj: rozwiązania wewnętrzne wycinają „Sprawdzenie” razem z jego rachunkiem
    function expandHow(list) {
        for (var i = 0; i < list.length; i++) {
            if (!list[i].how) continue;
            var subs = [], add = function (s) {
                if (s.how) s.how.forEach(add);
                var c = Object.assign({}, s, { sub: true });
                delete c.how; delete c.final;
                subs.push(c);
            };
            list[i].how.forEach(add);
            var main = Object.assign({}, list[i], subs.length ? { focus: { n: subs.length } } : {});
            delete main.how;
            list.splice.apply(list, [i, 1].concat(subs, [main]));
            i += subs.length;
        }
    }
    // ── Rozwiązanie natywne algebry (js/solution-model.js): plan etapów, opis sposobu, „przed → po”, podkroki i częste błędy ──
    // Kroki silnika niosą `akcja` (co robię) i `par` (liczby do opisu). Stąd biorą się: etap (PLANY), zdanie „dlaczego” i karta błędu
    // (rejestr OPISY w js/step-why.js). Liczone dopiero przy otwarciu kroków.
    /** sposób → [opis, rodzaj, [etap, akcje zaczynające etap]…]; krok bez wpisu zostaje w bieżącym etapie, koniec (sprawdzenie, odpowiedź) ma własny */
    var PLANY = {
        'liniowe': ['Niewiadome zbieram po jednej stronie, liczby po drugiej, a na końcu dzielę przez liczbę przy niewiadomej.', 'szkoła',
            ['Porządkuję równanie'], ['Oddzielam niewiadomą', 'przenoszę'], ['Wyliczam niewiadomą', 'dzielę', 'odwrotność', 'zmieniam-znak', 'liczę-stronę']],
        'kwadratowe|Delta': ['Działa dla każdego równania kwadratowego: z liczb $a$, $b$, $c$ liczę deltę, a z niej rozwiązania.', 'szkoła',
            ['Porządkuję równanie'], ['Liczę deltę', 'współczynniki', 'delta'], ['Liczę rozwiązania', 'x0', 'x12']],
        'kwadratowe|Suma i iloczyn': ['Najszybszy, gdy przy $x^{2}$ stoi 1 i łatwo zgadnąć dwie liczby całkowite.', 'szkoła',
            ['Porządkuję równanie'], ['Szukam dwóch liczb', 'współczynniki', 'suma-iloczyn'], ['Zapisuję iloczyn', 'postać-iloczynowa']],
        'kwadratowe|Grupowanie': ['Dobry, gdy przy $x^{2}$ stoi liczba inna niż 1, a pasującą parę liczb łatwo znaleźć. Delta nie jest potrzebna.', 'szkoła',
            ['Porządkuję równanie'], ['Rozbijam środkowy wyraz', 'szukam-pary', 'rozbijam-środek'], ['Wyłączam wspólny nawias', 'wyłączam-z-par', 'wspólny-nawias']],
        'kwadratowe-bez-b': ['Nie ma wyrazu z samym $x$, więc delta jest zbędna: zostawiam kwadrat po lewej i wyciągam pierwiastek.', 'szkoła',
            ['Zostawiam sam kwadrat'], ['Wyciągam pierwiastek', 'pierwiastkuję']],
        'kwadratowe-bez-c': ['Nie ma liczby bez $x$, więc zamiast liczyć deltę wyłączam $x$ przed nawias.', 'szkoła',
            ['Porządkuję równanie'], ['Zapisuję iloczyn', 'wyłączam-x'], ['Przyrównuję do zera', 'zero']],
        'wielomian': ['Rozkładam wielomian na prostsze nawiasy, a potem każdy z nich przyrównuję do zera.', 'szkoła',
            ['Rozkładam na czynniki'], ['Przyrównuję do zera', 'zero']],
        'wymierne': ['Najpierw wykluczam liczby zerujące mianownik. Potem mnożę przez mianownik i zostaje zwykłe równanie.', 'szkoła',
            ['Wyznaczam dziedzinę', 'dziedzina'], ['Usuwam mianownik', 'skracam', 'usuwam-mianownik', 'na-krzyż'], ['Rozwiązuję równanie', 'rozwiązuję', 'nawiasy', 'porządkuję', 'przenoszę', 'wszystko-na-lewo', 'dzielę', 'współczynniki', 'mnożę', 'zamieniam-strony', 'zdanie', 'pierwiastkuję']],
        'wykładnicze': ['Zapisuję obie strony jako potęgi tej samej liczby. Wtedy wystarczy porównać wykładniki.', 'szkoła',
            ['Szukam wspólnej podstawy'], ['Porównuję wykładniki', 'wykładniki', 'wykładnik-logarytm', 'potęga-dodatnia'], ['Rozwiązuję równanie', 'rozwiązuję', 'przenoszę', 'dzielę', 'odwrotność', 'zmieniam-znak', 'redukuję']],
        'wykładnicze-logarytm': ['Prawa strona nie jest potęgą tej samej liczby, więc wykładnik zapisuję jako logarytm.', 'szkoła',
            ['Zostawiam samą potęgę'], ['Zapisuję logarytm', 'wykładnik-logarytm'], ['Wyliczam niewiadomą', 'rozwiązuję', 'przenoszę', 'dzielę', 'odwrotność', 'zmieniam-znak', 'redukuję']],
        'znak-potęgi': ['Potęga liczby dodatniej zawsze jest większa od zera. Wystarczy porównać z tym drugą stronę, bez przekształceń.', 'szkoła',
            ['Porównuję znaki stron']],
        'znak-modułu': ['Wartość bezwzględna nigdy nie jest ujemna. Wystarczy porównać z tym drugą stronę, bez rozpatrywania przypadków.', 'szkoła',
            ['Porównuję znaki stron']],
        'znak-pierwiastka': ['Pierwiastek kwadratowy nigdy nie jest ujemny. Wystarczy porównać z tym drugą stronę, bez podnoszenia do kwadratu.', 'szkoła',
            ['Porównuję znaki stron']],
        'moduł-zero': ['Tylko zero leży w odległości 0 od zera, więc zamiast dwóch przypadków mam jeden: w środku stoi 0.', 'szkoła',
            ['Przyrównuję środek do zera'], ['Wyliczam niewiadomą', 'rozwiązuję', 'przenoszę', 'dzielę', 'odwrotność', 'zmieniam-znak', 'redukuję']],
        'logarytmiczne': ['Najpierw pilnuję, żeby pod logarytmem stała liczba dodatnia. Potem pozbywam się logarytmu i rozwiązuję zwykłe równanie.', 'szkoła',
            ['Wyznaczam dziedzinę', 'dziedzina'], ['Usuwam logarytm', 'suma-logarytmów', 'definicja-logarytmu', 'argumenty'], ['Rozwiązuję równanie', 'rozwiązuję', 'nawiasy', 'porządkuję', 'przenoszę', 'wszystko-na-lewo', 'dzielę', 'współczynniki', 'mnożę']],
        'moduł': ['Wartość bezwzględna to odległość od zera, więc rozpatruję dwa przypadki: liczbę dodatnią i ujemną w środku.', 'szkoła',
            ['Rozbijam na przypadki'], ['Rozwiązuję przypadki', 'oba-przypadki', 'przenoszę', 'dzielę']],
        'pierwiastek': ['Podnoszę obie strony do kwadratu, żeby zniknął pierwiastek. Na końcu sprawdzam wyniki, bo mogą dojść fałszywe.', 'szkoła',
            ['Wyznaczam dziedzinę', 'dziedzina'], ['Usuwam pierwiastek', 'do-kwadratu'], ['Rozwiązuję równanie', 'nawiasy', 'porządkuję', 'przenoszę', 'wszystko-na-lewo', 'dzielę', 'współczynniki', 'liczę-stronę', 'zamieniam-strony']],
        'podstawienie': ['To samo wyrażenie powtarza się kilka razy, więc zastępuję je jedną literą i rozwiązuję zwykłe równanie.', 'szkoła',
            ['Podstawiam jedną literę'], ['Rozwiązuję równanie', 'nawiasy', 'porządkuję', 'przenoszę', 'dzielę', 'współczynniki', 'wyłączam-x', 'pierwiastkuję', 'odwrotność'], ['Wracam do niewiadomej', 'warunek-t', 'wracam']],
        'literowe': ['Traktuję pozostałe litery jak liczby i zostawiam szukaną niewiadomą samą po lewej.', 'szkoła',
            ['Porządkuję równanie'], ['Wyznaczam niewiadomą', 'wyznaczam', 'dzielę']],
        'trygonometryczne': ['Sprowadzam równanie do jednej funkcji kąta, odczytuję kąt z tablicy i dopisuję okres.', 'szkoła',
            ['Przekształcam równanie'], ['Odczytuję kąt', 'kąt'], ['Dopisuję okres', 'okres']],
        'układ-2|Podstawianie': [function (p) {
            if (p && p.całe) return 'Najlepszy tutaj: ' + (p.jeden ? 'przy jednej niewiadomej stoi 1 albo −1' : 'po podzieleniu równania przez liczbę przy niewiadomej wszystko jest całkowite') + ', więc wyznaczam ją bez ułamków i wstawiam do drugiego równania.';
            return p && p.jeden ? 'Przy jednej niewiadomej stoi 1 albo −1, więc wyznaczam ją bez dzielenia. Ułamek z tego równania przechodzi do drugiego.'
                : 'Najlepszy, gdy przy niewiadomej stoi 1. Tu tak nie jest, więc pojawią się ułamki i prostsze są przeciwne współczynniki.';
        }, 'szkoła',
            ['Wyznaczam niewiadomą'], ['Podstawiam i liczę', 'podstawiam'], ['Liczę drugą niewiadomą', 'wstawiam']],
        'układ-2|Przeciwne współczynniki': ['Najlepszy, gdy przy tej samej niewiadomej łatwo zrobić przeciwne liczby, np. $2y$ i $-2y$. Po dodaniu równań ona znika.', 'szkoła',
            ['Przygotowuję równania'], ['Dodaję równania', 'dodaję-równania'], ['Liczę drugą niewiadomą', 'wstawiam']],
        'układ-2|Wyznaczniki': ['Gotowy wzór: samo mnożenie i odejmowanie. Wygodny przy dużych liczbach i gdy masz sprawdzić, ile rozwiązań ma układ.', 'studia',
            ['Liczę wyznacznik W'], ['Liczę Wx i Wy', 'wyznaczniki-xy'], ['Dzielę', 'dzielę-wyznaczniki']],
        'układ': ['Z kilku równań robię po kolei prostsze, aż zostanie jedna niewiadoma. Potem wracam po pozostałe.', 'szkoła',
            ['Przekształcam układ'], ['Wyliczam niewiadome', 'schodkowy', 'wyliczam', 'z-równania', 'druga-niewiadoma', 'podstawiam', 'dodaję-równania', 'część-wspólna']],
        'nierówności-układ': ['Rozwiązuję każdą nierówność osobno, a potem szukam liczb, które pasują do wszystkich naraz.', 'szkoła',
            ['Rozwiązuję nierówności'], ['Biorę część wspólną', 'część-wspólna']],
        'nierówność-liniowa': ['Rozwiązuję jak równanie, ale pilnuję znaku: dzielenie przez liczbę ujemną go odwraca.', 'szkoła',
            ['Oddzielam niewiadomą'], ['Wyliczam niewiadomą', 'dzielę', 'odwracam-znak', 'zdanie']],
        'nierówność-kwadratowa': ['Szukam miejsc zerowych, a potem z kształtu paraboli odczytuję, gdzie wyrażenie jest dodatnie, a gdzie ujemne.', 'szkoła',
            ['Porządkuję nierówność'], ['Szukam miejsc zerowych', 'szukam-zer'], ['Odczytuję znak', 'znak-paraboli']],
        'nierówność-wielomianowa': ['Rozkładam na nawiasy, zaznaczam miejsca zerowe i z wężyka odczytuję znak w każdym przedziale.', 'szkoła',
            ['Rozkładam na czynniki'], ['Wyznaczam miejsca zerowe', 'miejsca-zerowe'], ['Rysuję wężyk', 'wężyk']],
        'nierówność-wymierna': ['Nie mnożę przez mianownik, bo nie znam jego znaku. Zamieniam ułamek na iloczyn i rysuję wężyk.', 'szkoła',
            ['Wyznaczam dziedzinę', 'dziedzina'], ['Zamieniam na iloczyn', 'wszystko-na-lewo', 'wspólny-mianownik', 'iloraz-iloczyn'], ['Rysuję wężyk', 'miejsca-zerowe', 'wężyk']],
        'nierówność-moduł': ['Wartość bezwzględna to odległość od zera: mniejsza niż liczba daje przedział w środku, większa dwa przedziały na zewnątrz.', 'szkoła',
            ['Opuszczam moduł'], ['Rozwiązuję', 'oba-przypadki', 'podwójna-rozwiązuję']],
        'nierówność-wykładnicza': ['Zapisuję obie strony jako potęgi tej samej liczby większej od 1. Wtedy znak zostaje i porównuję wykładniki.', 'szkoła',
            ['Szukam wspólnej podstawy'], ['Porównuję wykładniki', 'wykładniki', 'potęga-dodatnia']],
        'upraszczanie': ['Opuszczam nawiasy i zbieram wyrazy tego samego rodzaju, żeby zapis był jak najkrótszy.', 'szkoła',
            ['Opuszczam nawiasy'], ['Redukuję wyrazy', 'redukuję', 'mnożę-potęguję']],
        'upraszczanie-ułamka': ['Rozkładam licznik i mianownik na czynniki, zapisuję zastrzeżenie i skracam to, co się powtarza.', 'szkoła',
            ['Rozkładam na czynniki'], ['Zapisuję zastrzeżenie', 'zastrzegam'], ['Skracam', 'skracam']],
        'upraszczanie-sumy-ułamków': ['Daję ułamkom ten sam dół, dodaję góry, a na końcu skracam, jeśli się da.', 'szkoła',
            ['Zapisuję zastrzeżenie'], ['Szukam wspólnego mianownika', 'rozszerzam'], ['Dodaję ułamki', 'dodaję-liczniki']],
        'upraszczanie-trygonometryczne|Suma na iloczyn': ['Dwie funkcje o różnych kątach zamieniam gotowym wzorem na jeden iloczyn. To najkrótsza droga.', 'szkoła',
            ['Stosuję wzór'], ['Zapisuję wynik', 'wynik']],
        'upraszczanie-trygonometryczne|Kąt potrojony': ['Dobry, gdy jeden kąt jest trzy razy większy od drugiego: po rozpisaniu wszędzie stoi ten mniejszy kąt.', 'szkoła',
            ['Rozpisuję kąt'], ['Zapisuję wynik', 'wynik']],
        'upraszczanie-trygonometryczne': ['Korzystam ze wzoru, żeby na górze i na dole pojawiła się ta sama funkcja, albo żeby została tylko jedna.', 'szkoła',
            ['Stosuję wzór'], ['Skracam', 'skracam-funkcję'], ['Zapisuję wynik', 'wynik']],
        'upraszczanie-pierwiastków': ['Zostawiam pod pierwiastkiem jak najmniejszą liczbę i pozbywam się pierwiastka z mianownika.', 'szkoła',
            ['Przekształcam pierwiastki'], ['Zapisuję wynik', 'wynik-dzielenia', 'redukuję', 'wynik', 'przybliżenie']]
    };
    var TYP_TYTUŁU = { 'Równanie': 'liniowe', 'Równanie trygonometryczne': 'trygonometryczne', 'Układ równań': 'układ', 'Układ nierówności': 'nierówności-układ', 'Układ równań i nierówności': 'układ',
        'Nierówność': 'nierówność-liniowa', 'Upraszczanie': 'upraszczanie', 'Upraszczanie pierwiastków': 'upraszczanie-pierwiastków' };
    var KONIEC = ['sprawdzenie', 'odpowiedź', 'w-dziedzinie', 'odrzucam', 'odrzucam-fałszywe', 'sprawdzam-rozwiązania', 'sprawdzam-wiersz'];
    /** kroki, po których równanie (układ, nierówność) ma nową postać: tylko one mają „Pokaż przejście” */
    var PRZEJŚCIA = ['nawiasy', 'porządkuję', 'redukuję', 'mnożę', 'przenoszę', 'wszystko-na-lewo', 'razy-minus-jeden', 'mianowniki', 'odwrotność', 'dzielę', 'zmieniam-znak', 'zamieniam-strony', 'liczę-stronę',
        'pierwiastkuję', 'wyłączam-x', 'zero', 'dwa-przypadki', 'do-kwadratu', 'usuwam-mianownik', 'na-krzyż', 'ta-sama-podstawa', 'wykładniki', 'wykładnik-logarytm', 'definicja-logarytmu', 'argumenty',
        'porządkuję-układ', 'liczby-przy-x', 'mnożę-równania', 'odwracam-znak', 'podwójna-nierówność', 'iloraz-iloczyn', 'suma-logarytmów', 'rozwiązuję', 'rozbijam-środek', 'wyłączam-z-par', 'wspólny-nawias', 'wyznaczam', 'mnożę-potęguję'];
    /** przejścia, po których nowa postać jest równoważna starej tylko w dziedzinie albo wcale (kwadrat): bez ⇔ */
    var WARUNKOWE = ['do-kwadratu', 'usuwam-mianownik', 'na-krzyż', 'suma-logarytmów', 'definicja-logarytmu', 'argumenty', 'iloraz-iloczyn'];
    var ZNAKI = /[⟦⟧⦃⦄⦅⦆]/g;

    /** wyrazy sumy na wierzchu strony: 2x − 7 → [{op: '', t: '2x'}, {op: '−', t: '7'}] @param {string} side */
    function sideTerms(side) {
        var out = [], depth = 0, cur = '', op = /^−/.test(side) ? '−' : '';
        for (var i = op ? 1 : 0; i < side.length; i++) {
            var ch = side[i];
            if (ch === '(') depth++; else if (ch === ')') depth--;
            if (!depth && (side.substr(i, 3) === ' + ' || side.substr(i, 3) === ' − ')) { out.push({ op: op, t: cur }); op = side[i + 1] === '−' ? '−' : ''; cur = ''; i += 2; } else cur += ch;
        }
        return out.concat({ op: op, t: cur });
    }
    /**
     * podświetlenie zmiany między dwiema postaciami: wyraz, który przeszedł na drugą stronę, ma ten sam kolor przed i po
     * (fiolet = z niewiadomą, drugi kolor = liczba); gdy nic nie przechodzi, kolorem jest cała zmieniona strona
     * @param {string} przed @param {string} po @returns {[string, string]}
     */
    function markChange(przed, po) {
        var REL = / (=|<|>|≤|≥) /, none = /** @type {[string, string]} */ ([przed, po]);
        if (/ lub |:  |,  |[⟦⦃⦅→]/.test(przed + po)) return none;
        var A = przed.split('; '), B = po.split('; ');
        if (A.length > 1 || B.length > 1) { // [EN] układ: każde równanie osobno
            if (A.length !== B.length) return none;
            var pairs = A.map(function (a, i) { return markChange(a, B[i]); });
            return [pairs.map(function (q) { return q[0]; }).join('; '), pairs.map(function (q) { return q[1]; }).join('; ')];
        }
        var cut = function (x) { var m = REL.exec(x); if (!m) return null; var r0 = x.slice(m.index + 3), k = r0.search(REL); return { l: x.slice(0, m.index), op: m[0], r: k < 0 ? r0 : r0.slice(0, k), rest: k < 0 ? '' : r0.slice(k) }; };
        var a = cut(przed), b = cut(po);
        if (!a || !b) return none;
        var build = function (x, l, r) { return l + x.op + r + x.rest; }, hue = function (/** @type {string} */ t, /** @type {string} */ c) { return c === 'a' ? '⦃' + t + '⦄' : '⦅' + t + '⦆'; };
        if (a.l === b.r && a.r === b.l) return [build(a, hue(a.l, 'a'), hue(a.r, 'b')), build(b, hue(b.l, 'b'), hue(b.r, 'a'))];
        var T = { al: sideTerms(a.l), ar: sideTerms(a.r), bl: sideTerms(b.l), br: sideTerms(b.r) }, hit = false;
        var cross = function (from, stay, to) { // [EN] wyraz zniknął z from, nie został w stay i pojawił się w to z przeciwnym znakiem
            from.forEach(function (x) {
                if (x.t === '0' || x.c || stay.some(function (y) { return y.t === x.t && y.op === x.op; })) return;
                var y = to.filter(function (q) { return q.t === x.t && q.op !== x.op && !q.c; })[0];
                if (y) { x.c = y.c = /[a-z]/.test(x.t) ? 'a' : 'b'; hit = true; }
            });
        };
        cross(T.al, T.bl, T.br); cross(T.ar, T.br, T.bl);
        var text = function (list) { return list.map(function (x, i) { return (i ? (x.op ? ' − ' : ' + ') : x.op) + (x.c ? hue(x.t, x.c) : x.t); }).join(''); };
        if (!hit) [{ z: T.al, na: T.bl, kolor: 'a' }, { z: T.ar, na: T.br, kolor: 'b' }].forEach(function (q) { // [EN] nic nie przeszło na drugą stronę: kolor mają tylko wyrazy, które się zmieniły
            var fresh = function (x, other) { return !other.some(function (y) { return y.t === x.t && y.op === x.op; }); };
            var was = q.z.filter(function (x) { return fresh(x, q.na); }), now = q.na.filter(function (x) { return fresh(x, q.z); });
            was.concat(now).forEach(function (x) { x.c = q.kolor; });
        });
        var side = function (list, raw) { return list.length > 1 && list.every(function (x) { return x.c === list[0].c && x.c; }) ? hue(raw, list[0].c) : text(list); };
        return [build(a, side(T.al, a.l), side(T.ar, a.r)), build(b, side(T.bl, b.l), side(T.br, b.r))];
    }

    /** kroki silnika (płaskie, po expandHow) → [{krok, key}] z etapami; null, gdy krok nie ma „akcji” z rejestru i nie ma jak go opisać */
    function nativeItems(list, title, def, W) {
        var items = [], pend = [], state = '', stage = 0;
        var strip = function (t) { return t.replace(ZNAKI, ''); }, lastLine = function (t) { return t.split('\n').pop(); };
        var ile = function (t, sep) { return t.split(sep).length; };
        // [EN] z „x = 1 lub x² + 1 = 0” nie przechodzi się do samego x² = −1, a z układu do jednego równania: to tylko część poprzedniej postaci
        var gubi = function (a, b) { return ile(a, '; ') !== ile(b, '; ') || ile(a, ' lub ') > ile(b, ' lub ') || / 0 = 0$/.test(b); };
        var toKrok = function (st, i) {
            // [EN] po: ten sam zapis co math, tylko z kolorem zmiany (rachunek różniczkowy); rel: relacja przejścia podana przez silnik
            var math = String(st.po || st.math), d = W.describe(st, title, { steps: list }, i), akcja = st.akcja || '';
            var k = { etap: 0, co: st.label, po: { zapis: math }, relacja: ':', dlaczego: d.dlaczego };
            if (st.formula) k.reguła = st.formula.id; else k.stwierdzenie = true;
            if (d.błąd) k.błąd = d.błąd;
            if (st.od) state = strip(st.od);
            var przejście = PRZEJŚCIA.indexOf(akcja) >= 0, line = lastLine(math), before = st.przed || (przejście && !gubi(state, strip(line)) ? state : '');
            if (before && strip(before) !== strip(line) && strip(math).indexOf(strip(before)) !== 0) {
                var two = st.przed ? [st.przed, line] : markChange(before, line);
                k.przed = { zapis: two[0] };
                k.po = { zapis: math.split('\n').slice(0, -1).concat(two[1]).join('\n') };
                k.relacja = st.rel || (!/[=<>≤≥]/.test(line) ? '=' : przejście && WARUNKOWE.indexOf(akcja) < 0 ? '⇔' : '→'); // [EN] wstawianie korzysta z drugiego równania, więc samo nie jest równoważne
            }
            if (akcja === 'zero') state = ''; // [EN] dalej rozwiązuję już tylko jeden z czynników
            else if (przejście || st.przed || ['zadanie', 'wiersz-układu', 'z-równania', 'dodaję-równania'].indexOf(akcja) >= 0) state = strip(line);
            else if (akcja !== 'dziedzina') state = ''; // [EN] dziedzina niczego w równaniu nie zmienia
            var keep = {};
            ['horner', 'trig', 'parabola', 'snake', 'focus', 'final', 'linkColor'].forEach(function (f) { if (st[f] !== undefined) keep[f] = st[f]; });
            if (/[⦃⦅]/.test(k.po.zapis)) delete keep.linkColor;
            if (st.formula && st.formula.here) keep.here = st.formula.here;
            if (st.formula && st.formula.litery) keep.litery = st.formula.litery;
            if (Object.keys(keep).length) k.dawne = keep;
            return k;
        };
        list.forEach(function (st, i) {
            if (st.sub) { pend.push(toKrok(st, i)); return; }
            if (pend.length) state = pend[0].przed ? strip(pend[0].przed.zapis) : ''; // [EN] karta nad podkrokami zaczyna od postaci sprzed nich
            var k = toKrok(st, i), last = items[items.length - 1];
            if (pend.length) { k.zmiana = { jak: pend }; pend = []; }
            for (var q = stage + 1; q < def.length; q++) if (def[q].indexOf(st.klucz || st.akcja) > 0) { stage = q; break; } // [EN] klucz: etap inny niż sama akcja (krok wewnątrz większego rachunku)
            k.etap = stage;
            if (st.łącz && last) { // [EN] „Podstawiam do drugiego równania i liczę y”: wstawienie i jego rachunek to jedna karta
                last.krok.co += ' i ' + st.łącz;
                last.krok.po = { zapis: last.krok.po.zapis + '\n' + strip(k.po.zapis) };
                if (k.zmiana) last.krok.zmiana = k.zmiana;
                if (k.błąd && !last.krok.błąd) last.krok.błąd = k.błąd;
                last.key += JSON.stringify(st);
                return;
            }
            items.push({ krok: k, key: JSON.stringify(st, function (_k, v) { return typeof v === 'bigint' ? String(v) : v; }), akcja: st.akcja });
        });
        return items;
    }

    /**
     * kroki z etapami → plan (tylko etapy, które mają kroki) i elementy sposobu; wspólne dla algebry, pochodnych i całek
     * @param {any} M @param {any[][]} def etapy [nazwa, klucze…] @param {{nazwa: string, kroki: any[]}[]} lists warianty sposobu
     * @param {string} start nazwa etapu z samym zadaniem @param {(kroki: any[]) => {from: number, nazwa: string}} koniec od którego kroku zaczyna się ostatni etap
     */
    function planuj(M, def, lists, start, koniec) {
        var end = '';
        lists.forEach(function (l) {
            var k = koniec(l.kroki);
            if (!end) end = k.nazwa;
            l.kroki.forEach(function (x, i) { if (i >= k.from) x.krok.etap = def.length; });
            if (l.kroki.length > 1) l.kroki[0].krok.etap = l.kroki[1].krok.etap; // [EN] samo zadanie należy do pierwszego etapu, w którym coś robię
        });
        var names = def.map(function (d) { return d[0]; }).concat(end), used = names.map(function (_n, e) { return lists.some(function (l) { return l.kroki.some(function (x) { return x.krok.etap === e; }); }); });
        if (used.filter(Boolean).length === 1) { // [EN] jeden etap to nie plan: zadanie dostaje własny
            names.unshift(start); used.unshift(true);
            lists.forEach(function (l) { l.kroki.forEach(function (x, i) { if (i) x.krok.etap++; else x.krok.etap = 0; }); });
        }
        var at = []; used.forEach(function (u, e) { at[e] = u ? used.slice(0, e).filter(Boolean).length : -1; });
        lists.forEach(function (l) { l.kroki.forEach(function (x) { x.krok.etap = at[x.krok.etap]; }); });
        var b = M.createBuilder();
        M.withVariants(lists).forEach(function (e) { b.dodaj(e); });
        return { plan: names.filter(function (_n, e) { return used[e]; }), elementy: b.gotowe().elementy };
    }

    /** @param {any} res wynik silnika @returns {any} Rozwiązanie natywne albo undefined (wtedy kroki pokazuje adapter starych kroków) */
    function algebraSolution(res) {
        var ex = res.explain, W = (_G && _G.MATM0_WHY) || (typeof require === 'function' && require('./step-why.js')), M = (_G && _G.MATM0_SOLUTION) || (typeof require === 'function' && require('./solution-model.js'));
        if (!W || !W.describe || !M) return undefined;
        var name = ex.typ || TYP_TYTUŁU[ex.title], groups = [], simpl = /^Upraszczanie/.test(ex.title), main = ex.methods && ex.methods.length ? ex.methods : [{ steps: ex.steps }];
        main.forEach(function (m) { var g = groups.filter(function (x) { return x[0].label === m.label; })[0]; if (g) g.push(m); else groups.push([m]); });
        var sposoby = groups.map(function (g, gi) {
            var nazwa = g[0].label || ex.title, def0 = PLANY[name + '|' + nazwa] || PLANY[name] || PLANY[name + '|Delta'] || PLANY[TYP_TYTUŁU[ex.title]], def = def0.slice(2);
            var lists = g.map(function (m) { return { nazwa: m.variant || '', kroki: nativeItems(m.steps, ex.title, def, W) }; });
            var body = planuj(M, def, lists, simpl ? 'Odczytuję wyrażenie' : 'Odczytuję zadanie', function (kroki) { // [EN] koniec rozwiązania to osobny etap: sprawdzenie i odpowiedź albo sam wniosek
                var n = kroki.length, from = n;
                while (from > 1 && KONIEC.indexOf(kroki[from - 1].akcja) >= 0) from--;
                if (from === n && !simpl) from = n - 1;
                return { from: from, nazwa: kroki.slice(from).some(function (x) { return x.akcja === 'sprawdzenie' || x.akcja === 'sprawdzam-wiersz' || x.akcja === 'sprawdzam-rozwiązania' || x.akcja === 'odrzucam-fałszywe'; }) ? 'Sprawdzam wynik'
                    : kroki[n - 1].akcja === 'odpowiedź' ? 'Zapisuję odpowiedź' : 'Wyciągam wniosek' };
            });
            /** @type {any} */
            var sp = { id: 'algebra-' + (gi + 1), nazwa: nazwa, opis: typeof def0[0] === 'function' ? def0[0](ex.par) : def0[0], rodzaj: def0[1], plan: body.plan, elementy: body.elementy, ściąga: [], zapis: [] };
            if (nazwa === 'Delta') sp.polecany = true;
            if (g[0].extra) sp.dodatkowy = true;
            return sp;
        });
        var first = main[0].steps[0];
        /** @type {any} */
        var sol = { zadanie: { zapis: String(first.math) }, wynik: { zapis: String(res.text) }, tytuł: ex.title, sposoby: sposoby };
        if (typeof res.value === 'number' && !isNaN(res.value)) sol.przybliżenie = res.value;
        return sol;
    }
    function withSolution(res) { // [EN] leniwie: liveEval woła silnik przy każdym znaku, a kroki otwiera się rzadko
        var ex = res && res.explain;
        if (!ex || !TYP_TYTUŁU[ex.title] || ex.solution || !ex.steps.length || ex.steps.length < 2 || !ex.steps.some(function (st) { return st.akcja; })) return;
        var made = false, sol;
        Object.defineProperty(ex, 'solution', { configurable: true, get: function () { if (!made) { made = true; sol = algebraSolution(res); } return sol; } });
    }

    // [EN] dymki z tabeli STEP_RULES (js/step-formulas.js) dla każdego kroku każdego sposobu; jedno miejsce dla run i runBare
    function withRules(res) {
        if (!res || !res.explain || !res.explain.steps) return;
        (res.explain.methods || []).concat([res.explain]).forEach(function (m) { expandHow(m.steps); });
        var F = (_G && _G.MATM0_FORMULAS) || (typeof require === 'function' && require('./step-formulas.js'));
        if (!F || !F.attachRule) return; // [EN] w przeglądarce bez słownika kroki zostają bez dymków z tabeli
        (res.explain.methods || []).concat([res.explain]).forEach(function (m) { m.steps.forEach(F.attachRule); F.fitSteps(m.steps); });
        // [EN] kroki-fragmenty pod krokiem z całością (js/step-focus.js); po dymkach, bo krok główny bierze wzór z kroku „Wstawiamy”
        var Fo = (_G && _G.MATM0_FOCUS) || (typeof require === 'function' && require('./step-focus.js'));
        if (Fo && Fo.groupFocus) Fo.groupFocus(res);
        withSolution(res);
    }

    /** równanie kwadratowe bez rozwiązań rzeczywistych: wniosek podpowiada dopisek „w C” (js/math-complex.js liczy tylko równania kwadratowe;
     * niewiadomej z indeksem nie zna, a i to dla niego jednostka urojona) */
    function hintComplex(res) {
        var ex = res && res.explain, last = ex && ex.steps[ex.steps.length - 1];
        if (last && /^kwadratowe/.test(ex.typ || '') && !/[i₀-₉ₙₖᵢⱼ]/.test(ex.steps[0].math) && (last.akcja === 'delta-ujemna' || last.akcja === 'kwadrat-ujemny')) last.par = { wC: true };
        return res;
    }
    var _last = { key: null, value: null }; // [EN] liveEval woła to przy każdym znaku
    function memo(key, fn) {
        if (_last.key === key) return _last.value;
        var value = safely(fn);
        withRules(value);
        _last = { key: key, value: value };
        return value;
    }

    var _calculus = null; // [EN] js/math-calculus.js: pochodne i całki
    var _limits = null;   // [EN] js/math-limits.js: granice
    var _complex = null;  // [EN] js/math-complex.js: liczby zespolone
    var _matrix = null;   // [EN] js/math-matrix.js: macierze i wyznaczniki
    var _series = null;   // [EN] js/math-series.js: szeregi liczbowe i Taylor
    var _ode = null;      // [EN] js/math-ode.js: równania różniczkowe
    function run(raw) { // [EN] jawna komenda („rozwiąż …”); null = nie nasza
        raw = FNS.joinSpaced(raw); // [EN] „arc tg x” z wykładu = arctg(x) — w granicach, pochodnych i całkach też
        var sr = _series && _series.detect(raw);
        if (sr) return sr.mode === 'finite' ? _series.run(sr) : memo('s:' + raw, function () { return _series.run(sr); });
        var od = _ode && _ode.detect(raw);
        if (od) return memo('o:' + raw, function () { return _ode.run(od); });
        var l = _limits && _limits.detect(raw);
        if (l) return memo('l:' + raw, function () { return _limits.run(l); });
        var c = _calculus && _calculus.detect(raw);
        if (c) return memo('d:' + raw, function () { return _calculus.run(c, raw); });
        var mx = _matrix && _matrix.detect(raw);
        if (mx) return memo('m:' + raw, function () { return _matrix.run(mx); });
        var z = _complex && _complex.detect(raw);
        if (z) return memo('z:' + raw, function () { return _complex.run(z); });
        var d = detect(raw);
        if (!d) return null;
        return memo('c:' + raw, function () { return hintComplex(runParsed(d, {})); });
    }
    function runBare(raw) { // [EN] gołe „2x + 3 = 7”, gdy parser nie dał wyniku
        var s = fold(raw);
        if (!s || s.length > MAX_INPUT || !/[=<>≤≥]/.test(s) || !/[a-z]/.test(s)) return null;
        if (/^[a-z](?:_[a-z0-9]+|[₀-₉ₙₖᵢⱼ]+)?\s*(?:=|<=?|>=?|≤|≥)\s*-?[\d.,]+$/.test(s)) return null; // [EN] „x = 5”, „x > 2”, „a_1 = 3” to już odpowiedź
        var res = memo('b:' + raw, function () {
            return hintComplex(runParsed({ mode: 'solve', src: s }, { singleLetters: true }));
        });
        return res && res.explain ? res : null; // [EN] bez komendy nie obiecujemy rozwiązania
    }

    // [EN] „W tym zadaniu:” dla Hornera: r i rachunek każdej kolumny (górny + r · poprzednia suma = suma), na końcu reszta; wiele tabelek po kolei
    function hornerHere(tables) {
        var par = function (x) { return x.charAt(0) === '−' || x.indexOf('/') >= 0 ? '(' + x + ')' : x; };
        var all = [].concat(tables);
        return all.map(function (t) {
            var out = [(all.length > 1 && t.name ? t.name + ': ' : '') + 'r = ' + t.r + ': ' + t.bot[0]]; // [EN] nazwa tabelki, gdy jest ich kilka; po „:” pierwszy współczynnik spisany w dół
            for (var i = 1; i < t.top.length; i++) out.push(t.top[i] + ' + ' + par(t.r) + ' · ' + par(t.bot[i - 1]) + ' = ' + t.bot[i]);
            out.push('reszta ' + t.bot[t.bot.length - 1]);
            return out.join(', ');
        }).join(', ');
    }

    var API = {
        detect: detect, run: run, runBare: runBare,
        registerCalculus: function (mod) { _calculus = mod; },
        registerLimits: function (mod) { _limits = mod; },
        registerComplex: function (mod) { _complex = mod; },
        registerMatrix: function (mod) { _matrix = mod; },
        registerSeries: function (mod) { _series = mod; },
        registerOde: function (mod) { _ode = mod; },
        registerLimitsMethods: function (mod) { _limitsMethods = mod; },
        _core: {
            NotSupported: NotSupported, R: R, ZERO: ZERO, ONE: ONE, gcd: gcd, add: add, neg: neg, sub: sub,
            mul: mul, div: div, isZero: isZero, isInt: isInt, eq: eq, toNum: toNum, powR: powR,
            sqrtExact: sqrtExact, sup: sup, sub_: sub_, fmt: fmt, fmtApprox: fmtApprox, fold: fold, done: done,
            parseLogBase: parseLogBase,
            MAX_INPUT: MAX_INPUT, evalNum: evalNum, hornerHere: hornerHere, schoolFactor: schoolFactor, sfStage: sfStage, nativeItems: nativeItems, planuj: planuj, // [EN] sfStage: jedna próba rozkładu (cegiełka natywna solve-factor.js)
             polyText: polyText, factorText: sfText,
            polyCoefs: function (src) { // [EN] wielomian z tekstu → {c, v} tak jak w factorize; null przy kilku zmiennych
                var t = collect(termsOf(parseTokens(tokenize(src, {})))), vs = varsOf(t);
                return vs.length === 1 ? { c: coefs(t, vs[0]), v: vs[0] } : null;
            },
            parse: function (src) { return parseTokens(tokenize(src, { calculus: true })); },
            parsePos: function (src) { return parseTokens(tokenize(src, { calculus: true, pos: true })); } // [EN] liście z at = [s, e) w src
        }
    };
    if (typeof window !== 'undefined') window.MATM0_STEPS = API;
    if (typeof self !== 'undefined') self.MATM0_STEPS = API;
    if (typeof module !== 'undefined' && module.exports) module.exports = API;
})();
