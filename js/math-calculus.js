// @ts-check
/* ============================================================
   [EN] MATM0_CALC — pochodne i całki krok po kroku (bez DOM, działa też w Node).
   Wyrażenie = lista składników {c: ułamek, fs: [{b: atom, e: wykładnik}]}.
   Atomy: var, const, num (√2), fn, sum, exp (a^u). Parser i ułamki z math-steps.js.
   Każdy wynik jest sprawdzany numerycznie, niezależnie od użytych reguł: wynik,
   który się nie zgadza, nie trafia na ekran.
   ============================================================ */
(function () {
    'use strict';

    var _G = typeof window !== 'undefined' ? window : (typeof self !== 'undefined' ? self : globalThis);
    var STEPS = (_G && _G.MATM0_STEPS) || require('./math-steps.js');
    var K = STEPS._core;
    var R = K.R, ZERO = K.ZERO, ONE = K.ONE, add = K.add, neg = K.neg, sub = K.sub, mul = K.mul,
        div = K.div, isZero = K.isZero, isInt = K.isInt, eq = K.eq, toNum = K.toNum, powR = K.powR,
        gcd = K.gcd, sup = K.sup, fmt = K.fmt, NotSupported = K.NotSupported;
    var MAX_DEPTH = 7, MAX_EXPAND = 8;
    var FNS = (_G && _G.MATM0_FNS) || require('./math-fns.js'); // [EN] nazwy i wartości funkcji — jedno źródło
    var _var = 'x'; // [EN] zmienna bieżącego zadania: układa wyrazy malejąco po jej potędze

    // ── Budowanie wyrażeń ────────────────────────────────────
    function term(c, fs) { return { c: c, fs: fs }; }
    // [EN] liczba z wykładnikiem całkowitym (√3 · √3 = 3¹) wraca do współczynnika; inaczej show() pisze ją jako √3
    function absorbNums(t) {
        if (!t.fs.some(function (f) { return f.b.k === 'num' && isInt(f.e); })) return t;
        var c = t.c, fs = [];
        t.fs.forEach(function (f) {
            if (f.b.k !== 'num' || !isInt(f.e)) { fs.push(f); return; }
            var p = powR(f.b.v, Number(f.e.n < 0n ? -f.e.n : f.e.n));
            c = f.e.n < 0n ? div(c, p) : mul(c, p);
        });
        return term(c, fs);
    }
    function num(r) { return isZero(r) ? [] : [term(r, [])]; }
    function atomExpr(b, e) { return [term(ONE, [{ b: b, e: e || ONE }])]; }
    function variable(v) { return atomExpr({ k: 'var', v: v }); }

    function keyOfFactors(fs) {
        return fs.map(function (f) { return showAtom(f.b) + '^' + f.e.n + '/' + f.e.d; }).sort().join('*');
    }
    var RANK = { num: 0, var: 1, const: 2, exp: 3, fn: 4, sum: 5 };
    function normFactors(fs) {
        var map = {}, order = [];
        fs.forEach(function (f) {
            var k = showAtom(f.b);
            if (map[k]) map[k].e = add(map[k].e, f.e);
            else { map[k] = { b: f.b, e: f.e }; order.push(k); }
        });
        return order.map(function (k) { return map[k]; })
            .filter(function (f) { return !isZero(f.e); })
            .sort(function (x, y) {
                return RANK[x.b.k] - RANK[y.b.k] || (showAtom(x.b) < showAtom(y.b) ? -1 : 1);
            });
    }
    function cAdd(a, b) {
        var map = {}, order = [];
        a.concat(b).forEach(function (t) {
            var k = keyOfFactors(t.fs);
            if (map[k]) map[k] = term(add(map[k].c, t.c), map[k].fs);
            else { map[k] = t; order.push(k); }
        });
        return order.map(function (k) { return map[k]; }).filter(function (t) { return !isZero(t.c); });
    }
    function cNeg(a) { return a.map(function (t) { return term(neg(t.c), t.fs); }); }
    function cSub(a, b) { return cAdd(a, cNeg(b)); }
    function mulTerm(x, y) { return absorbNums(term(mul(x.c, y.c), normFactors(x.fs.concat(y.fs)))); }
    function cMul(a, b) {
        if (!a.length || !b.length) return [];
        if (a.length === 1 && !a[0].fs.length) return b.map(function (t) { return term(mul(a[0].c, t.c), t.fs); });
        if (b.length === 1 && !b[0].fs.length) return a.map(function (t) { return term(mul(b[0].c, t.c), t.fs); });
        return [mulTerm(asTerm(a), asTerm(b))];
    }
    function asTerm(e, keepSign) { // [EN] suma jako czynnik; wspólna liczba wychodzi przed nawias
        if (e.length === 1) return e[0];
        var list = sortedTerms(e);
        var den = list.reduce(function (l, t) { return (l * t.c.d) / gcd(l, t.c.d); }, 1n);
        var g = list.reduce(function (acc, t) { return gcd(acc, mul(t.c, R(den)).n); }, 0n);
        var c = R(g, den);
        if (list[0].c.n < 0n && !keepSign) c = neg(c);
        return term(c, [{ b: { k: 'sum', s: list.map(function (t) { return term(div(t.c, c), t.fs); }) }, e: ONE }]);
    }
    function cPow(a, r) {
        if (!a.length) {
            if (r.n <= 0n) throw new NotSupported();
            return [];
        }
        var t = asTerm(a, !isInt(r)), c = ONE, extra = []; // [EN] √(1 − x²): minusa nie wolno wyciągać
        if (!isInt(r)) {
            var evenRoot = r.d % 2n === 0n;
            var parityLoss = evenRoot && t.fs.some(function (f) {
                var ne = mul(f.e, r);
                return f.b.k !== 'num' && f.b.k !== 'const' && f.e.n % 2n === 0n && ne.n % 2n !== 0n;
            });
            // [EN] (x²)^(1/2) = |x|, √(x·⁵√x) = |x|^(3/5), √(−x), ∛(−x): nie rozdzielamy minusa ani parzystej potęgi pod parzystym
            //      pierwiastkiem — zostaje w całości, żeby pochodna złożona policzyła dokładny wynik na całej dziedzinie
            if (parityLoss || (t.c.n < 0n && t.fs.length > 0)) {
                return [term(ONE, [{ b: { k: 'sum', s: a }, e: r }])];
            }
        }
        if (isInt(r)) c = powR(t.c, Number(r.n));
        else if (!eq(t.c, ONE)) {
            if (t.c.n < 0n) throw new NotSupported();
            var root = r.d === 2n ? K.sqrtExact(t.c) : null;
            if (root) c = powR(root, Number(r.n));
            else extra.push({ b: { k: 'num', v: t.c }, e: r });
        }
        return [absorbNums(term(c, normFactors(extra.concat(t.fs.map(function (f) {
            return { b: f.b, e: mul(f.e, r) };
        })))))];
    }
    function isNumber(e) { return !e.length || (e.length === 1 && !e[0].fs.length); }
    function numberOf(e) { return e.length ? e[0].c : ZERO; }
    function cFn(f, a, base) {
        if (f === 'logb') { // [EN] log_b(u); log_b(1) = 0, log_b(b) = 1
            if (typeof base !== 'object') base = R(BigInt(base));
            if (isNumber(a) && eq(numberOf(a), ONE)) return [];
            if (isNumber(a) && eq(numberOf(a), base)) return num(ONE);
            return atomExpr({ k: 'fn', f: 'logb', base: base, a: a });
        }
        if (!a.length) {
            if (f === 'sin' || f === 'tan' || f === 'atan' || f === 'asin' || f === 'sinh' || f === 'tanh') return [];
            if (f === 'cos' || f === 'cosh') return num(ONE);
        }
        if (f === 'abs' && isNumber(a)) { var av = numberOf(a); return num(av.n < 0n ? neg(av) : av); }
        if ((f === 'ln' || f === 'lnabs') && isNumber(a) && eq(numberOf(a), ONE)) return [];
        if (f === 'ln' && a.length === 1 && a[0].fs.length === 1 && a[0].fs[0].b.k === 'const' && a[0].fs[0].b.v === 'e' && eq(a[0].fs[0].e, ONE) && eq(a[0].c, ONE)) return num(ONE);
        return atomExpr({ k: 'fn', f: f, a: a });
    }
    function cExp(base, x) {
        if (isNumber(x)) return cPow(base, numberOf(x));
        return atomExpr({ k: 'exp', b: base, x: x });
    }
    var E_CONST = atomExpr({ k: 'const', v: 'e' });
    function fromAst(n) {
        switch (n.k) {
            case 'num': return num(n.v);
            case 'var': return variable(n.v);
            case 'const': return atomExpr({ k: 'const', v: n.v });
            case 'add': return cAdd(fromAst(n.a), fromAst(n.b));
            case 'sub': return cSub(fromAst(n.a), fromAst(n.b));
            case 'neg': return cNeg(fromAst(n.a));
            case 'mul': return cMul(fromAst(n.a), fromAst(n.b));
            case 'div': return cMul(fromAst(n.a), cPow(fromAst(n.b), neg(ONE)));
            case 'pow': return cExp(fromAst(n.a), fromAst(n.b));
            case 'sqrt': return cPow(fromAst(n.a), R(1, 2));
            case 'fn':
                if (n.f === 'exp') return cExp(E_CONST, fromAst(n.a));
                var bRat = n.base != null ? K.parseLogBase(n.base) : undefined;
                if (n.base != null && !bRat) throw new NotSupported();
                return cFn(n.f, fromAst(n.a), bRat);
        }
        throw new NotSupported();
    }

    function mapExpr(e, fn) { // [EN] podstawienie: fn(atom) daje wyrażenie albo null (zejdź głębiej)
        if (fn.whole && show(e) === fn.key) return fn.whole; // [EN] całe wnętrze, np. 2x w sin(2x)
        return e.reduce(function (acc, t) {
            var cur = num(t.c);
            t.fs.forEach(function (f) { cur = cMul(cur, cPow(mapAtom(f.b, fn), f.e)); });
            return cAdd(acc, cur);
        }, []);
    }
    function mapAtom(a, fn) {
        var hit = fn(a);
        if (hit) return hit;
        if (a.k === 'fn') return cFn(a.f, mapExpr(a.a, fn), a.base);
        if (a.k === 'sum') return mapExpr(a.s, fn);
        if (a.k === 'exp') return cExp(mapExpr(a.b, fn), mapExpr(a.x, fn));
        return atomExpr(a);
    }
    function hasVar(e, v) {
        return e.some(function (t) { return t.fs.some(function (f) { return atomHas(f.b, v); }); });
    }
    function atomHas(a, v) {
        if (a.k === 'var') return a.v === v;
        if (a.k === 'fn') return hasVar(a.a, v);
        if (a.k === 'sum') return hasVar(a.s, v);
        if (a.k === 'exp') return hasVar(a.b, v) || hasVar(a.x, v);
        return false;
    }
    function varsIn(e, out) {
        e.forEach(function (t) {
            t.fs.forEach(function (f) {
                var a = f.b;
                if (a.k === 'var') out[a.v] = 1;
                if (a.k === 'fn') varsIn(a.a, out);
                if (a.k === 'sum') varsIn(a.s, out);
                if (a.k === 'exp') { varsIn(a.b, out); varsIn(a.x, out); }
            });
        });
        return out;
    }
    function expandExpr(e) { // [EN] wymnaża nawiasy o dodatnich całkowitych potęgach
        return e.reduce(function (acc, t) {
            var rest = [], cur = num(t.c);
            t.fs.forEach(function (f) {
                if (f.b.k === 'sum' && isInt(f.e) && f.e.n > 0n && f.e.n <= BigInt(MAX_EXPAND)) {
                    for (var i = 0; i < Number(f.e.n); i++) cur = distribute(cur, expandExpr(f.b.s));
                } else rest.push(f);
            });
            return cAdd(acc, distribute(cur, [term(ONE, rest)]));
        }, []);
    }
    function distribute(a, b) {
        var out = [];
        a.forEach(function (x) { b.forEach(function (y) { out = cAdd(out, [mulTerm(x, y)]); }); });
        return out;
    }
    function polyCoefs(e, v) { // [EN] wielomian o współczynnikach wymiernych albo null
        var list = expandExpr(e), out = [];
        for (var i = 0; i < list.length; i++) {
            var t = list[i], d = 0;
            if (t.fs.length > 1) return null;
            if (t.fs.length) {
                var f = t.fs[0];
                if (f.b.k !== 'var' || f.b.v !== v || !isInt(f.e) || f.e.n <= 0n || f.e.n > 40n) return null;
                d = Number(f.e.n);
            }
            while (out.length <= d) out.push(ZERO);
            out[d] = add(out[d], t.c);
        }
        return out;
    }
    function polyExpr(c, v) {
        var out = [];
        c.forEach(function (x, i) {
            if (isZero(x)) return;
            out = cAdd(out, i ? cMul(num(x), cPow(variable(v), R(i))) : num(x));
        });
        return out;
    }

    // ── Wyświetlanie ─────────────────────────────────────────
    function degreeIn(t) {
        var d = 0;
        t.fs.forEach(function (f) { if (f.b.k === 'var' && f.b.v === _var) d = toNum(f.e); });
        return d;
    }
    function sortedTerms(e) {
        return e.slice().sort(function (a, b) {
            var d = degreeIn(b) - degreeIn(a);
            if (d) return d;
            var ca = a.fs.length ? 1 : 0, cb = b.fs.length ? 1 : 0;
            return cb - ca;
        });
    }
    function supFrac(e) {
        if (isInt(e) && e.n > 0n) return sup(e.n.toString());
        return '^(' + fmt(e) + ')';
    }
    function exponentText(x) {
        var s = show(x);
        return /^(?:[a-z]|\d+)$/.test(s) ? s : '(' + s + ')';
    }
    function showAtom(a) {
        switch (a.k) {
            case 'var': return a.v;
            case 'const': return a.v === 'pi' ? 'π' : 'e';
            case 'num': return fmt(a.v);
            case 'sum': return '(' + show(a.s) + ')';
            case 'exp':
                var base = show(a.b);
                if (!/^[\wπ]+$/.test(base)) base = '(' + base + ')';
                return base + '^' + exponentText(a.x);
            case 'fn':
                if (a.f === 'lnabs') return 'ln|' + showInner(a.a) + '|';
                if (a.f === 'abs') return '|' + showInner(a.a) + '|';
                if (a.f === 'logb') return 'log' + (isInt(a.base) ? K.sub_(a.base.n.toString()) : '_(' + fmt(a.base) + ')') + '(' + showInner(a.a) + ')';
                return FNS.show(a.f) + '(' + showInner(a.a) + ')';
        }
        return '?';
    }
    function showInner(e) { // [EN] ln(x² + 1), nie ln((x² + 1))
        var only = e.length === 1 && e[0].fs.length === 1 && e[0].fs[0].b.k === 'sum' && eq(e[0].fs[0].e, ONE) && eq(e[0].c, ONE);
        return only ? show(e[0].fs[0].b.s) : show(e);
    }
    function showFactor(f) {
        var a = f.b, e = f.e;
        if (eq(e, ONE)) return a.k === 'num' ? '√' + (isInt(a.v) ? fmt(a.v).replace('^', '') : '(' + fmt(a.v) + ')') : showAtom(a); // [EN] √(5/3), nie √5/3
        if (eq(e, R(1, 2)) || eq(e, R(1, 3)) || eq(e, R(1, 4))) {
            var body = showAtom(a), mark = eq(e, R(1, 2)) ? '√' : (eq(e, R(1, 3)) ? '∛' : '∜');
            return mark + (a.k === 'var' || (a.k === 'num' && isInt(a.v)) || a.k === 'sum' || a.k === 'const' ? body : '(' + body + ')');
        }
        if (a.k === 'fn' && a.f !== 'lnabs' && a.f !== 'abs' && isInt(e) && e.n > 0n) {
            var fnShow = a.f === 'logb' ? 'log' + (isInt(a.base) ? K.sub_(a.base.n.toString()) : '_(' + fmt(a.base) + ')') : FNS.show(a.f);
            return fnShow + sup(e.n.toString()) + '(' + showInner(a.a) + ')';
        }
        if (a.k === 'exp') return '(' + showAtom(a) + ')' + supFrac(e);
        if (a.k === 'var' && e.d === 2n && e.n > 2n) { // [EN] n^(3/2) → n√n, n^(5/2) → n²√n (nie zapis z klawiatury)
            var whole = (e.n - 1n) / 2n;
            return a.v + (whole > 1n ? sup(whole.toString()) : '') + '√' + a.v;
        }
        // [EN] D2: x^(2/3) → ∛x², x^(3/4) → ∜x³ — tylko czysty pierwiastek (wykładnik < 1); x^(4/3) zostaje potęgą,
        //      bo zapis mieszany „n∛n” w mianowniku („2/n∛n”) byłby dwuznaczny, a silnik granic czyta te zapisy
        if (a.k === 'var' && e.n > 1n && e.n < e.d && (e.d === 3n || e.d === 4n)) return (e.d === 3n ? '∛' : '∜') + a.v + sup(e.n.toString());
        return showAtom(a) + supFrac(e);
    }
    function joinFactors(list) {
        var out = '';
        list.forEach(function (f, i) {
            var s = showFactor(f);
            if (i) {
                var prev = list[i - 1].b.k, cur = f.b.k;
                out += (prev === 'var' || prev === 'num' || prev === 'const') && (cur === 'var' || cur === 'const' || cur === 'sum') ? '' : ' · ';
            }
            out += s;
        });
        return out;
    }
    function showTerm(t) { // [EN] bez znaku; znak dokłada show()
        var ups = [], downs = [];
        t.fs.forEach(function (f) {
            if (f.e.n < 0n) downs.push({ b: f.b, e: neg(f.e) }); else ups.push(f);
        });
        var p = t.c.n < 0n ? -t.c.n : t.c.n, q = t.c.d;
        var top = joinFactors(ups);
        // [EN] S171: (1/2)ln|x − 1|, nie ln|x − 1|/2 — tamto czyta się jak ln(|x − 1|/2)
        if (q !== 1n && !downs.length && ups.length === 1 && ups[0].b.k === 'fn' && /^ln/.test(top)) return '(' + p + '/' + q + ')' + top;
        if (p !== 1n || !top) top = p.toString() + (top ? (ups[0].b.k === 'fn' || ups[0].b.k === 'exp' ? ' · ' : '') + top : '');
        if (q === 1n && !downs.length) return top;
        var bottom = joinFactors(downs);
        if (q !== 1n) bottom = q.toString() + (bottom ? (downs[0].b.k === 'fn' || downs[0].b.k === 'exp' ? ' · ' : '') + bottom : '');
        // [EN] n√n w mianowniku to dwa czynniki: 2/(n√n), bo 2/n√n czyta się jak (2/n)·√n
        var many = (q !== 1n && downs.length > 0) || downs.length > 1 || /^[a-z][²³⁴⁵⁶⁷⁸⁹]*√/.test(bottom);
        return top + '/' + (many ? '(' + bottom + ')' : bottom);
    }
    function viewOrder(e) { // [EN] kolejność jak na ekranie: bez minusa na początku, gdy jest wyraz dodatni: 15 − 8x, √(n² + n) − n
        var list = sortedTerms(e);
        if (list.length && list[0].c.n < 0n) {
            var pos = list.findIndex(function (t) { return t.c.n > 0n; });
            if (pos > 0) list = [list[pos]].concat(list.slice(0, pos), list.slice(pos + 1));
        }
        return list;
    }
    function show(e) {
        var list = viewOrder(e);
        if (!list.length) return '0';
        return list.map(function (t, i) {
            var negative = t.c.n < 0n;
            if (!i) return (negative ? '−' : '') + showTerm(t);
            return (negative ? ' − ' : ' + ') + showTerm(t);
        }).join('');
    }
    function paren(e) { return e.length > 1 ? '(' + show(e) + ')' : show(e); }

    // ── Wartości liczbowe (tylko do sprawdzania) ─────────────
    function powRat(base, e) {
        // [EN] ujemna podstawa z nieparzystym mianownikiem wykładnika (∛(−8), (−2)^(4/5)): Math.pow daje NaN
        if (base < 0 && !isInt(e) && e.d % 2n === 1n) {
            return (e.n % 2n !== 0n ? -1 : 1) * Math.pow(-base, toNum(e));
        }
        return Math.pow(base, toNum(e));
    }
    function evalExpr(e, env) {
        var sum = 0;
        for (var i = 0; i < e.length; i++) {
            var cur = toNum(e[i].c);
            for (var j = 0; j < e[i].fs.length; j++) {
                var f = e[i].fs[j];
                cur *= powRat(evalAtom(f.b, env), f.e);
            }
            sum += cur;
        }
        return sum;
    }
    function evalAtom(a, env) {
        switch (a.k) {
            case 'var': return env[a.v] != null ? env[a.v] : env['*'];
            case 'const': return a.v === 'pi' ? Math.PI : Math.E;
            case 'num': return toNum(a.v);
            case 'sum': return evalExpr(a.s, env);
            case 'exp': return Math.pow(evalExpr(a.b, env), evalExpr(a.x, env));
            case 'fn':
                var u = evalExpr(a.a, env);
                if (a.f === 'lnabs') return Math.log(Math.abs(u));
                if (a.f === 'abs') return Math.abs(u);
                if (a.f === 'logb') return Math.log(u) / Math.log(toNum(a.base));
                if (FNS.byId[a.f]) return FNS.byId[a.f].f(u);
        }
        return NaN;
    }
    var SAMPLES = [0.37, 0.73, 1.31, 1.93, 2.41, -0.61, -1.27, 0.19, 0.53, -0.23, 1.57, 2.83, 3.37, -1.83, -2.51];
    // [EN] punkty orientacyjne (x0, skala) z liniowych wnętrz w wyrażeniu: dla ln(x − 500) → (500, 1), dla arcsin(100x) → (0, 0.01)
    function domainHints(e, v, out) {
        var c = polyCoefs(e, v);
        if (c && c.length === 2 && !isZero(c[1])) {
            var a = toNum(c[1]), b = toNum(c[0]);
            if (isFinite(a) && isFinite(b) && Math.abs(a) > 1e-12) out.push({ x0: -b / a, s: 1 / Math.abs(a) });
        }
        for (var i = 0; i < e.length; i++) {
            for (var j = 0; j < e[i].fs.length; j++) {
                var ab = e[i].fs[j].b;
                if (ab.k === 'fn') domainHints(ab.a, v, out);
                else if (ab.k === 'sum') domainHints(ab.s, v, out);
                else if (ab.k === 'exp') { domainHints(ab.b, v, out); domainHints(ab.x, v, out); }
            }
        }
        return out;
    }
    function sameAsDerivative(F, f, v) { // [EN] F′ = f w punktach próbnych, różnicą centralną (z adaptacją do dziedziny)
        var validPts = [];
        function probe(x, scaleHint) {
            for (var k = 0; k < validPts.length; k++) if (Math.abs(validPts[k] - x) <= 1e-6 * (1 + Math.abs(x))) return 0;
            var h = Math.max(1e-8, Math.min(1e-5, (Math.abs(x) || 1) * 1e-5));
            if (scaleHint && scaleHint < 0.05) h = Math.min(h, Math.max(1e-9, scaleHint * 1e-4));
            var env = { '*': 1.37 }, up = { '*': 1.37 }, down = { '*': 1.37 };
            env[v] = x; up[v] = x + h; down[v] = x - h;
            var want = evalExpr(f, env), got = (evalExpr(F, up) - evalExpr(F, down)) / (2 * h);
            if (!isFinite(want) || !isFinite(got) || Math.abs(want) > 1e7) return 0;
            if (Math.abs(want - got) > 1e-4 * (1 + Math.abs(want))) {
                // [EN] blisko pionowej stycznej (np. √(cos(10^x)) przy cos ≈ 0) błąd kroku O(h²) rośnie — sprawdzamy przy h/16
                var h2 = h / 16;
                up[v] = x + h2; down[v] = x - h2;
                var got2 = (evalExpr(F, up) - evalExpr(F, down)) / (2 * h2);
                if (!isFinite(got2) || Math.abs(want - got2) > 1e-4 * (1 + Math.abs(want))) return -1;
            }
            validPts.push(x);
            return 1;
        }
        for (var i = 0; i < SAMPLES.length; i++) {
            if (probe(SAMPLES[i], 1) < 0) return false;
        }
        if (validPts.length >= 3) return true;
        // [EN] wąska lub przesunięta dziedzina: próbujemy wokół miejsc zerowych podwyrażeń oraz w kilku skalach geometrycznych
        var hints = domainHints(F, v, []);
        var offs = [0.13, -0.13, 0.37, -0.37, 0.73, -0.73, 1.37, -1.37, 2.71, -2.71, 5.3, -5.3];
        for (var hi = 0; hi < hints.length; hi++) {
            for (var oi = 0; oi < offs.length; oi++) {
                var rH = probe(hints[hi].x0 + offs[oi] * hints[hi].s, hints[hi].s);
                if (rH < 0) return false;
                if (validPts.length >= 4) return true;
            }
        }
        var scales = [1e-4, 1e-3, 1e-2, 0.1, 1, 10, 100, 1000], mults = [0.37, -0.37, 0.73, -0.73, 1.31, -1.31, 2.41, -2.41];
        for (var si = 0; si < scales.length; si++) {
            for (var mi = 0; mi < mults.length; mi++) {
                var rG = probe(scales[si] * mults[mi], scales[si]);
                if (rG < 0) return false;
                if (validPts.length >= 4) return true;
            }
        }
        return validPts.length >= 3;
    }
    function simpson(f, v, a, b) {
        var n = 2000, h = (b - a) / n, env = { '*': 1.37 }, sum = 0;
        for (var i = 0; i <= n; i++) {
            env[v] = a + i * h;
            var y = evalExpr(f, env);
            if (!isFinite(y)) return NaN;
            sum += y * (i === 0 || i === n ? 1 : (i % 2 ? 4 : 2));
        }
        return sum * h / 3;
    }

    // ── Pochodne ─────────────────────────────────────────────
    // [EN] formula = id wzoru ze słownika (js/step-formulas.js); fragment ⟦…⟧ w math jest wyróżniony kolorem i do stuknięcia
    // [EN] here: liczby z zadania przy literach wzoru (dymek); x: pola kroku natywnego — akcja i par (rejestr opisów w js/step-why.js),
    //      przed / po / rel („Pokaż przejście”), how („Pokaż, jak”), klucz (etap planu, gdy inny niż akcja)
    function line(log, label, math, formula, here, x) {
        if (log) log.push(Object.assign({ label: label, math: math }, formula ? { formula: typeof formula === 'string' ? Object.assign({ id: formula }, here ? { here: here } : {}) : formula } : {}, x));
    }
    // [EN] wzór dymku z literami tego kroku: litery = { litera wzoru: litera w kroku } (js/step-formulas.js, inLetters)
    function ruleIn(id, litery, here) { return Object.assign({ id: id, litery: litery }, here ? { here: here } : {}); }
    function quiet(f) { f.fromRule = true; return f; } // [EN] krok bez niebieskiego fragmentu: dymek otwiera ikona, jak przy regułach z tabeli
    var _task = []; // [EN] litery z treści zadania: żadna nie nazywa już u, v, t (pochodna sin(u·x) po x)
    function isFree(l, v) { return l !== v && _taken.indexOf(l) < 0 && _task.indexOf(l) < 0; }
    // [EN] kroki wewnątrz większego rachunku (pochodna środka, u′, mniejsza całka): w planie należą do jednego etapu „@”
    function nested(steps) { steps.forEach(function (st) { st.klucz = '@'; }); return steps; }
    function hueA(t) { return '⦃' + t + '⦄'; }
    function grpT(x) { return x.length > 1 ? '(' + show(x) + ')' : show(x); } // [EN] suma w nawiasie przy mnożeniu
    function grpN(x) { var t = grpT(x); return t[0] === '−' ? '(' + t + ')' : t; } // [EN] 3 · (−2/x³), nie 3 · −2/x³
    function sameText(a, b) { return a.replace(/\s/g, '').split('').sort().join('') === b.replace(/\s/g, '').split('').sort().join(''); }
    function hasLetter(fs) { return /(?<![a-z])(?!e(?![a-z]))[a-z](?![a-z])/.test(show([term(ONE, fs)])); } // [EN] stała z literą (a, ln(a)), a nie π, e, √2
    function isSimplePower(t, v) {
        var vars = t.fs.filter(function (f) { return atomHas(f.b, v); });
        return !vars.length || (vars.length === 1 && vars[0].b.k === 'var');
    }
    function dExpr(e, v, log) {
        if (!hasVar(e, v)) return [];
        if (e.length === 1) return dTerm(e[0], v, log);
        var list = viewOrder(e); // [EN] ta sama kolejność co w zapisie funkcji (S123)
        if (list.every(function (t) { return isSimplePower(t, v); })) {
            var res = [], rows = [];
            list.forEach(function (t) {
                var r = dTerm(t, v, null);
                res = cAdd(res, r);
                var bare1 = term(ONE, t.fs), inner1 = hasVar([t], v) && !eq(t.c, ONE) && !eq(t.c, neg(ONE)) ? dTerm(bare1, v, null) : null;
                // [EN] (3x)′ = 3 · (x)′ = 3 · 1 = 3: skąd liczba (S40)
                var mid1 = inner1 ? ' = ' + fmt(t.c) + ' · (' + show([bare1]) + ')′ = ' + fmt(t.c) + ' · ' + grpN(inner1) : '';
                rows.push(hasVar([t], v) ? '⟦(' + show([t]) + ')′⟧' + mid1 + ' = ' + show(r) : '(' + show([t]) + ')′ = ' + show(r)); // [EN] stała to nie potęga
            });
            line(log, 'Liczę pochodną każdego wyrazu', rows.join('\n'), 'pochodna-potegi', null, { akcja: 'd-wyrazy', par: { stała: list.some(function (t) { return !hasVar([t], v); }) } });
            return res;
        }
        line(log, 'Rozbijam na sumę pochodnych', list.map(function (t) { return '(' + show([t]) + ')′'; }).join(' + '), null, null, { akcja: 'd-suma', przed: '(' + show(e) + ')′', rel: '=' });
        return list.reduce(function (acc, t, i) {
            var mine = log ? [] : null, d = dTerm(t, v, mine);
            if (mine) nested(mine).forEach(function (st) { st.cz = i; log.push(st); }); // [EN] cz: numer składnika (sprawdzenie całki grupuje po nim wiersze)
            return cAdd(acc, d);
        }, []);
    }
    function pickPair(v) {
        var pairs = v === 'u' || v === 'v' ? [['f', 'g'], ['p', 'q'], ['r', 's'], ['w', 'z']] : [['u', 'v'], ['p', 'q'], ['r', 's'], ['w', 'z'], ['f', 'g']];
        return pairs.concat([['k', 'l'], ['m', 'n']]).find(function (pr) { return isFree(pr[0], v) && isFree(pr[1], v); }) || ['U', 'V']; // [EN] treść zadania ma tylko małe litery, więc wielkie są zawsze wolne
    }
    function dTerm(t, v, log) {
        var fixed = [], moving = [];
        var pair = pickPair(v), U = pair[0], V = pair[1]; // [EN] zagnieżdżone iloczyny/ilorazy dostają świeżą parę liter (u, v → p, q → …)
        t.fs.forEach(function (f) { (atomHas(f.b, v) ? moving : fixed).push(f); });
        if (!moving.length) return [];
        var constant = [term(t.c, fixed)];
        var one = eq(t.c, ONE) && !fixed.length;
        if (moving.length === 1) {
            if (!one) { // [EN] także a · t²: stała zostaje, liczymy pochodną samej potęgi
                line(log, 'Stała zostaje przed pochodną', '(' + show([t]) + ')′ = ' + paren(constant) + ' · (' + show([term(ONE, [moving[0]])]) + ')′', null, null, { akcja: 'd-stała', par: { v: v, litera: hasLetter(fixed) } });
            }
            var d1 = dFactor(moving[0], v, log), r1 = cMul(constant, d1);
            if (!one && show(d1) !== '1') timesConst(log, constant, '(' + show([term(ONE, [moving[0]])]) + ')′', grpN(d1), r1);
            return r1;
        }
        var ups = moving.filter(function (f) { return f.e.n > 0n; });
        var downs = moving.filter(function (f) { return f.e.n < 0n; });
        var res;
        var away = function () { if (!one) line(log, 'Stała zostaje przed pochodną', '(' + show([t]) + ')′ = ' + paren(constant) + ' · (' + show([term(ONE, moving)]) + ')′', null, null, { akcja: 'd-stała', par: { v: v, litera: hasLetter(fixed) } }); };
        if (ups.length && downs.length) {
            var top = [term(ONE, ups)];
            var bottom = [term(ONE, downs.map(function (f) { return { b: f.b, e: neg(f.e) }; }))];
            away();
            line(log, 'Rozpoznaję iloraz', U + ' = ' + showInner(top) + ',  ' + V + ' = ' + showInner(bottom), quiet(ruleIn('pochodna-ilorazu', { u: U, v: V })), null, { akcja: 'd-iloraz', par: { u: U, v: V } });
            var was = _taken; _taken = _taken.concat([U, V]); // [EN] S122: złożona w środku nie bierze liter u, v
            try { var dt = dPart(top, v, log, U), db = dPart(bottom, v, log, V); } finally { _taken = was; }
            res = cMul(expandExpr(cSub(cMul(dt, bottom), cMul(top, db))), cPow(bottom, R(-2)));
            // [EN] na wierzchu wstawienie do wzoru i wynik; rachunek licznika (wymnożenie, redukcja, skrócenie) pod „Pokaż, jak”
            var left = expandExpr(cMul(dt, bottom)), right = sortedTerms(expandExpr(cMul(top, db))), bs = show(bottom), done = show(res);
            // [EN] (x · sin(x))², (e^(2x))²: bez nawiasu kwadrat dotyczyłby tylko ostatniego czynnika albo wykładnika
            var oneSum = bs !== showInner(bottom); // [EN] sama suma ma już swój nawias
            var sq = (!oneSum && (bottom.length > 1 || bottom[0].fs.length > 1 || /[\^·/²³⁴-⁹⁰√]/.test(bs)) ? '(' + bs + ')' : bs) + '²';
            var n0 = grpT(dt) + ' · ' + grpT(bottom) + ' − ' + grpT(top) + ' · ' + grpN(db);
            var n1 = show(left) + right.map(function (t) { return (t.c.n < 0n ? ' + ' : ' − ') + showTerm(t); }).join(''), n2 = show(expandExpr(cSub(left, right)));
            var bare = function (x) { return x.replace(/[()\s]/g, ''); }, parts = U + '′ = ' + show(dt) + ',  ' + V + '′ = ' + show(db), how = [];
            if (n1 !== n0) line(how, 'Wymnażam licznik', n0 + ' = ' + n1, 'opuszczanie-nawiasow', null, { akcja: 'd-licznik', par: right.length > 1 ? { przed: '−' + grpT(right), po: show(cNeg(right)) } : {} });
            if (!sameText(n1, n2)) line(how, 'Redukuję wyrazy podobne', n1 + ' = ' + n2, null, null, { akcja: 'd-redukuję' });
            if (!sameText(bare('(' + n2 + ')/' + sq), bare(done))) line(how, 'Zapisuję ułamek prościej', '(' + n2 + ')/' + sq + ' = ' + done, 'skracanie-ulamka', null, { akcja: 'd-ułamek' });
            line(log, 'Wstawiam do wzoru', (how.length ? '' : parts + '\n') + '(' + U + '′ · ' + V + ' − ' + U + ' · ' + V + '′)/' + V + '² = ⟦(' + n0 + ')/' + sq + '⟧ = ' + done,
                ruleIn('pochodna-ilorazu', { u: U, v: V }, U + ' = ' + showInner(top) + ', ' + V + ' = ' + showInner(bottom)), null,
                Object.assign({ akcja: 'd-iloraz-wzór', par: { u: U, v: V }, przed: '(' + show([term(ONE, moving)]) + ')′', rel: '=' }, how.length ? { how: how } : {}));
            if (!one) timesConst(log, constant, '(' + show([term(ONE, moving)]) + ')′', grpN(res), cMul(constant, res));
            return cMul(constant, res);
        } else {
            var head = [term(ONE, [moving[0]])], tail = [term(ONE, moving.slice(1))];
            away();
            line(log, 'Rozpoznaję iloczyn', U + ' = ' + showInner(head) + ',  ' + V + ' = ' + showInner(tail), quiet(ruleIn('pochodna-iloczynu', { u: U, v: V })), null, { akcja: 'd-iloczyn', par: { u: U, v: V } });
            var was2 = _taken; _taken = _taken.concat([U, V]);
            try { var df = dPart(head, v, log, U), dg = dPart(tail, v, log, V); } finally { _taken = was2; }
            res = cAdd(cMul(df, tail), cMul(head, dg));
            var put = grpT(df) + ' · ' + grpN(tail) + ' + ' + grpT(head) + ' · ' + grpN(dg); // [EN] kolejność jak we wzorze; x · (−sin(x)), nie x · −sin(x)
            var out1 = cMul(constant, res);
            // [EN] stała przed iloczynem mnożona osobnym krokiem: −2 · (x · eˣ)′, nie „1 · eˣ + x · eˣ = −2x · eˣ − 2eˣ”
            line(log, 'Wstawiam do wzoru', U + '′ = ' + show(df) + ',  ' + V + '′ = ' + show(dg) + '\n' + U + '′ · ' + V + ' + ' + U + ' · ' + V + '′ = ⟦' + put + '⟧' + (sameText(show(res), put) ? '' : ' = ' + show(res)), ruleIn('pochodna-iloczynu', { u: U, v: V }, U + ' = ' + showInner(head) + ', ' + V + ' = ' + showInner(tail)), null,
                { akcja: 'd-iloczyn-wzór', par: { u: U, v: V }, przed: '(' + show([term(ONE, moving)]) + ')′', rel: '=' });
            if (!one) timesConst(log, constant, '(' + show([term(ONE, moving)]) + ')′', grpN(res), out1);
            return out1;
        }
    }
    function timesConst(log, constant, was, now, out) { // [EN] 3 · (x²)′ → 3 · 2x = 6x
        line(log, 'Mnożę przez stałą', paren(constant) + ' · ' + now + ' = ' + show(out), null, null,
            { akcja: 'd-razy-stała', przed: paren(constant) + ' · ' + hueA(was), po: paren(constant) + ' · ' + hueA(now) + ' = ' + show(out), rel: '=' });
    }
    var _taken = []; // [EN] litery części iloczynu/ilorazu w toku (S122)
    function dPart(e, v, log, name) { // [EN] krok części iloczynu/ilorazu zaczyna się od u′ = …, v′ = … (widać, którą liczymy)
        var mine = [], r = dExpr(e, v, mine);
        if (mine.length === 1) {
            var st = mine[0];
            if (st.label === 'Liczę pochodną każdego wyrazu') { // [EN] v′ = (x + 1)′ = (x)′ + (1)′ = 1 + 0 = 1
                var rows = st.math.split('\n').map(function (x) { return x.split(' = '); });
                var sum = function (list) { return list.map(function (x, i) { return !i ? x : x[0] === '−' ? ' − ' + x.slice(1) : ' + ' + x; }).join(''); };
                st.math = name + '′ = (' + showInner(e) + ')′ = ' + rows.map(function (x) { return x[0]; }).join(' + ') + ' = '
                    + sum(rows.map(function (x) { return x[x.length - 1]; })) + ' = ' + show(r);
            } else {
                var mLines = st.math.split('\n');
                if (mLines.length === 1) st.math = name + '′ = ' + st.math;
                else {
                    // [EN] wieloliniowy krok (np. √x = x^(1/2) przed (x^(1/2))′ = …): „u′ = ” idzie tylko do linii z pochodną
                    var dIdx = mLines.findIndex(function (l) { return /\)′\s*=|′⟧\s*=/.test(l); });
                    if (dIdx >= 0) { mLines[dIdx] = name + '′ = ' + mLines[dIdx]; st.math = mLines.join('\n'); }
                }
            }
        }
        if (log) nested(mine).forEach(function (x) { log.push(x); });
        return r;
    }
    function chain(outer, u, v, log, name, inU) {
        var plain = u.length === 1 && u[0].fs.length === 1 && u[0].fs[0].b.k === 'var' && eq(u[0].c, ONE) && eq(u[0].fs[0].e, ONE);
        if (plain) { line(log, 'Korzystam z tablicy pochodnych', '⟦(' + name + ')′⟧ = ' + show(outer), 'tablica-pochodnych', null, { akcja: 'd-tablica', par: { v: v } }); return outer; }
        // [EN] funkcja zewnętrzna nazwana: u = 3x + 1, (u⁵)′ = 5u⁴ (S30)
        var U = inU ? inU(['u', 't', 'w', 'z', 's', 'r', 'y', 'p', 'q', 'm', 'n', 'k'].filter(function (l) { return isFree(l, v); })[0] || 'T') : null;
        // [EN] wstawienie u do wzoru, gdy u jest w potędze: 1/(u² + 1) z u = x/2 → 1/((x/2)² + 1) = 1/(x²/4 + 1) = 4/(x² + 4) (S120)
        var putU = '';
        if (U && new RegExp(U[2] + '[²³⁴]').test(U[1])) {
            var inner = showInner(u), withU = U[1].replace(new RegExp(U[2] + '(?![a-z])', 'g'), '(' + inner + ')');
            var fr = /^([a-z])\/(\d+|√\d+|√\(\d+\/\d+\))$/.exec(inner), mid = '';
            if (fr) { var c2 = /^√/.test(fr[2]) ? fr[2].slice(1) : String(Number(fr[2]) * Number(fr[2])); mid = U[1].replace(new RegExp(U[2] + '²', 'g'), fr[1] + '²/' + c2); }
            if (withU !== show(outer)) putU = U[1] + ' = ' + withU + (mid && mid !== show(outer) ? ' = ' + mid : '') + ' = ' + show(outer) + '\n';
        }
        // [EN] dymek mówi literami z kroku: (f(t))′ = f′(t) · t′, a pod nim f(t) = sin(t), t = 3x
        var F = ['f', 'g', 'h', 'k', 'p', 'q', 'm', 'n', 'F'].filter(function (l) { return isFree(l, v) && !(U && l === U[2]); })[0];
        var rule = function () { return U ? ruleIn('pochodna-zlozona', { f: F, t: U[2] }, F + '(' + U[2] + ') = ' + U[0] + ', ' + U[2] + ' = ' + showInner(u)) : { id: 'pochodna-zlozona' }; };
        line(log, 'Liczę pochodną złożoną', (U ? U[2] + ' = ' + showInner(u) + ',  (' + U[0] + ')′ = ' + U[1] + '\n' + putU : '')
            + '(' + name + ')′ = ⟦' + show(outer) + ' · (' + showInner(u) + ')′⟧', rule(), null,
            { akcja: 'd-złożona', par: { u: U ? U[2] : '', środek: showInner(u), v: v } });
        if (log && U) log[log.length - 1].outer = U[0];
        var mine = [], d = dExpr(u, v, mine);
        if (mine.length === 1 && mine[0].label === 'Liczę pochodną każdego wyrazu') { // [EN] (3x + 1)′ = 3 + 0 = 3 jako ostatni wiersz
            var vals = mine[0].math.split('\n').map(function (x) { var p = x.split(' = '); return p[p.length - 1]; });
            mine[0].math += '\n(' + showInner(u) + ')′ = ' + vals.map(function (x, i) { return !i ? x : x[0] === '−' ? ' − ' + x.slice(1) : ' + ' + x; }).join('') + ' = ' + show(d);
        }
        if (log) nested(mine).forEach(function (x) { log.push(x); });
        return timesInner(outer, d, log, showInner(u), quiet(rule()));
    }
    function timesInner(outer, inner, log, u, rule) { // [EN] 5(3x + 1)⁴ · 3 = 15(3x + 1)⁴ — bez skoku do wyniku
        var out = cMul(outer, inner);
        var put = show(outer) + ' · ' + grpN(inner); // [EN] sama zmiana kolejności — bez „= …”
        // [EN] S39: dosłowne porównanie — samo przestawienie czynników też dostaje „=”, żeby wynik nie zmieniał kolejności po cichu
        var tail = put.replace(/\s/g, '') === show(out).replace(/\s/g, '') ? '' : ' = ' + show(out);
        if (show(inner) !== '1') line(log, 'Mnożę przez pochodną środka', put + tail, rule, null,
            { akcja: 'd-środek', par: { bez: show(outer), środek: u, d: show(inner) }, przed: show(outer) + ' · ' + hueA('(' + u + ')′'), po: show(outer) + ' · ' + hueA(grpN(inner)) + tail, rel: '=' });
        return out;
    }
    function dFactor(f, v, log) {
        var a = f.b, e = f.e, res;
        if (a.k === 'var') {
            res = cMul(num(e), cPow(variable(a.v), sub(e, ONE)));
            var parP = { v: a.v, n: fmt(e), m: fmt(sub(e, ONE)) };
            if (isInt(e) && e.n > 0n) line(log, 'Liczę pochodną potęgi', '⟦(' + showFactor(f) + ')′⟧ = ' + show(res), 'pochodna-potegi', null, { akcja: 'd-potęga', par: parP });
            else { // [EN] wykładnik ułamkowy lub ujemny: najpierw zapis jako potęga, potem wzór
                var signed = function (x) { return (x.n < 0n ? '−' : '') + fmt(x.n < 0n ? neg(x) : x); };
                var pw = function (x) { return a.v + '^(' + signed(x) + ')'; };
                var asWritten = show([term(ONE, [f])]);
                // [EN] 2/3 · x^(2/3 − 1) = 2/3 · x^(−1/3) = 2/3 · 1/x^(1/3): wykładnik policzony, potem ułamek (S34)
                var e1 = sub(e, ONE), back = e1.n < 0n ? ' = ' + signed(e) + ' · 1/' + (isInt(e1) ? show(cPow(variable(a.v), neg(e1))) : pw(neg(e1))) : '';
                line(log, 'Liczę pochodną potęgi', (asWritten !== pw(e) ? asWritten + ' = ' + pw(e) + '\n' : '') + '⟦(' + pw(e) + ')′⟧ = '
                    + signed(e) + ' · ' + a.v + '^(' + signed(e) + ' − 1) = ' + signed(e) + ' · ' + pw(e1) + back + ' = ' + show(res), 'pochodna-potegi', null, { akcja: 'd-potęga', par: parP });
            }
            return res;
        }
        if (!eq(e, ONE)) {
            var base = atomExpr(a);
            var outer = cMul(num(e), cPow(base, sub(e, ONE)));
            return chain(outer, base, v, log, showFactor(f), function (L) {
                var uu = variable(L); return [show(cPow(uu, e)), show(cMul(num(e), cPow(uu, sub(e, ONE)))), L];
            });
        }
        if (a.k === 'sum') return dExpr(a.s, v, log);
        if (a.k === 'exp') {
            if (hasVar(a.b, v) && !hasVar(a.x, v)) { // [EN] x^a, x^π: wykładnik stały → wzór na potęgę a·x^(a − 1), nie przez e (D2)
                var outerP = cMul(a.x, cExp(a.b, cSub(a.x, num(ONE))));
                var isV = a.b.length === 1 && a.b[0].fs.length === 1 && a.b[0].fs[0].b.k === 'var' && eq(a.b[0].c, ONE) && eq(a.b[0].fs[0].e, ONE);
                if (isV) { line(log, 'Liczę pochodną potęgi', '⟦(' + show(atomExpr(a)) + ')′⟧ = ' + show(outerP), 'pochodna-potegi', null, { akcja: 'd-potęga', par: { v: v } }); return outerP; }
                return chain(outerP, a.b, v, log, show(atomExpr(a)), null);
            }
            if (hasVar(a.b, v)) { // [EN] x^x: podstawa i wykładnik zmienne → u^w = e^(w · ln u), dalej pochodna złożona
                var selfW = atomExpr(a), lnW = cMul(a.x, cFn('ln', a.b));
                line(log, 'Zapisuję potęgę przez e', show(selfW) + ' = e^(' + show(lnW) + ')', 'potega-przez-e', null, { akcja: 'd-przez-e', par: { v: v } });
                return chain(selfW, lnW, v, log, 'e^(' + show(lnW) + ')', null);
            }
            var self = atomExpr(a);
            var outerE = isEuler(a.b) ? self : cMul(self, cFn('ln', a.b));
            return chain(outerE, a.x, v, log, show(self), function (L) {
                var sa = Object.assign({}, a, { x: variable(L) }), se = atomExpr(sa);
                return [show(se), show(isEuler(a.b) ? se : cMul(se, cFn('ln', a.b))), L];
            });
        }
        if (a.k === 'fn') return chain(fnOuter(a.f, a.a, a.base), a.a, v, log, showAtom(a), function (L) {
            var uu = variable(L); return [showAtom(Object.assign({}, a, { a: uu })), show(fnOuter(a.f, uu, a.base)), L];
        });
        throw new NotSupported();
    }
    function isEuler(b) {
        return b.length === 1 && b[0].fs.length === 1 && b[0].fs[0].b.k === 'const' && b[0].fs[0].b.v === 'e' && eq(b[0].c, ONE) && eq(b[0].fs[0].e, ONE);
    }
    function fnOuter(f, u, base) {
        var minus1 = neg(ONE);
        switch (f) {
            case 'sin': return cFn('cos', u);
            case 'cos': return cNeg(cFn('sin', u));
            case 'tan': return cPow(cFn('cos', u), R(-2));
            case 'cot': return cNeg(cPow(cFn('sin', u), R(-2)));
            case 'ln': case 'lnabs': return cPow(u, minus1);
            case 'log': return cPow(cMul(u, cFn('ln', num(R(10)))), minus1);
            case 'logb': return cPow(cMul(u, cFn('ln', num(base))), minus1);
            case 'asin': return cPow(cSub(num(ONE), cPow(u, R(2))), R(-1, 2));
            case 'acos': return cNeg(cPow(cSub(num(ONE), cPow(u, R(2))), R(-1, 2)));
            case 'atan': return cPow(cAdd(num(ONE), cPow(u, R(2))), minus1);
            case 'acot': return cNeg(cPow(cAdd(num(ONE), cPow(u, R(2))), minus1));
            case 'sec': return cMul(cFn('sin', u), cPow(cFn('cos', u), R(-2))); // [EN] (1/cos)′ = sin/cos²
            case 'csc': return cNeg(cMul(cFn('cos', u), cPow(cFn('sin', u), R(-2))));
            case 'sinh': return cFn('cosh', u);
            case 'cosh': return cFn('sinh', u);
            case 'tanh': return cPow(cFn('cosh', u), R(-2));
            case 'coth': return cNeg(cPow(cFn('sinh', u), R(-2)));
            case 'sech': return cNeg(cMul(cFn('sinh', u), cPow(cFn('cosh', u), R(-2))));
            case 'csch': return cNeg(cMul(cFn('cosh', u), cPow(cFn('sinh', u), R(-2))));
            case 'asec': return cMul(cPow(cFn('abs', u), minus1), cPow(cSub(cPow(u, R(2)), num(ONE)), R(-1, 2)));
            case 'acsc': return cNeg(cMul(cPow(cFn('abs', u), minus1), cPow(cSub(cPow(u, R(2)), num(ONE)), R(-1, 2))));
            case 'asinh': return cPow(cAdd(cPow(u, R(2)), num(ONE)), R(-1, 2));
            case 'acosh': return cPow(cSub(cPow(u, R(2)), num(ONE)), R(-1, 2));
            case 'atanh': case 'acoth': return cPow(cSub(num(ONE), cPow(u, R(2))), minus1);
            case 'asech': return cNeg(cMul(cPow(u, minus1), cPow(cSub(num(ONE), cPow(u, R(2))), R(-1, 2))));
            case 'acsch': return cNeg(cMul(cPow(cFn('abs', u), minus1), cPow(cAdd(cPow(u, R(2)), num(ONE)), R(-1, 2))));
        }
        throw new NotSupported();
    }

    // ── Całki ────────────────────────────────────────────────
    function isVarExpr(e, v) {
        return e.length === 1 && eq(e[0].c, ONE) && e[0].fs.length === 1 && e[0].fs[0].b.k === 'var' && e[0].fs[0].b.v === v && eq(e[0].fs[0].e, ONE);
    }
    function integralText(e, v) { return '∫ ' + (e.length > 1 ? '(' + show(e) + ')' : show(e)) + ' d' + v; } // [EN] ∫ (3x² + 2) dx
    function integ(e, v, depth, log) {
        if (depth > MAX_DEPTH) throw new NotSupported();
        if (!hasVar(e, v)) {
            var flat = cMul(e, variable(v));
            line(log, 'Całkuję stałą', integralText(e, v) + ' = ' + show(flat), null, null, { akcja: 'c-stała-sama', par: { v: v } });
            return flat;
        }
        if (e.length > 1) {
            var list = sortedTerms(e);
            line(log, 'Całka sumy to suma całek', list.map(function (t) { return integralText([t], v); }).join('\n+ '), null, null, { akcja: 'c-suma', przed: integralText(e, v), rel: '=' });
            return list.reduce(function (acc, t) {
                var mine = log ? [] : null, part = integ([t], v, depth, mine);
                if (mine) nested(mine).forEach(function (st) { log.push(st); });
                return cAdd(acc, part);
            }, []);
        }
        var t = e[0], fixed = [], moving = [];
        t.fs.forEach(function (f) { (atomHas(f.b, v) ? moving : fixed).push(f); });
        var rest = [term(ONE, moving)];
        if (eq(t.c, ONE) && !fixed.length) return integCore(rest, v, depth, log);
        var constant = [term(t.c, fixed)];
        line(log, 'Stałą wyłączam przed całkę', integralText(e, v) + ' = ' + paren(constant) + ' · ' + integralText(rest, v), null, null, { akcja: 'c-stała-przed', par: { v: v, litera: hasLetter(fixed) } });
        var inner = integCore(rest, v, depth, log), outC = cMul(constant, inner);
        // [EN] wyłączona stała wraca na końcu — inaczej 2 · ∫ … „znika” między krokami
        line(log, 'Mnożę przez wyłączoną stałą', paren(constant) + ' · ' + grpN(inner) + ' = ' + show(outC), null, null,
            { akcja: 'c-razy-stała', par: { litera: hasLetter(fixed) }, przed: paren(constant) + ' · ' + hueA(integralText(rest, v)), po: paren(constant) + ' · ' + hueA(grpN(inner)) + ' = ' + show(outC), rel: '=' });
        return outC;
    }
    function attempt(log, fn) { // [EN] nieudana próba nie zostawia kroków
        var buffer = [], res = null;
        try { res = fn(buffer); }
        catch (e) { if (!(e instanceof NotSupported)) throw e; res = null; }
        if (res && log) buffer.forEach(function (s) { log.push(s); });
        return res;
    }
    function integCore(e, v, depth, log) {
        return attempt(log, function (b) { return table(e, v, b); })
            || attempt(log, function (b) { return substitution(e, v, depth, b); })
            || attempt(log, function (b) { return rational(e, v, depth, b); })
            || attempt(log, function (b) { return byParts(e, v, depth, b); })
            || attempt(log, function (b) { return expanded(e, v, depth, b); })
            || failNotSupported();
    }
    function failNotSupported() { throw new NotSupported(); }

    function table(e, v, log) {
        var t = e[0];
        if (t.fs.length !== 1) return null;
        // [EN] etykieta krótka, wzór w dymku (id ze słownika; tablica-calek, gdy brak osobnego)
        var f = t.fs[0], a = f.b, x = variable(v), res, label = 'Korzystam z tablicy całek', fid = 'tablica-calek';
        var two = R(2), minus1 = neg(ONE);
        if (a.k === 'var') {
            if (eq(f.e, minus1)) res = cFn('lnabs', x);
            else {
                var n1 = add(f.e, ONE);
                res = cMul(num(div(ONE, n1)), cPow(x, n1));
                label = 'Całkuję potęgę'; fid = 'calka-potegi';
            }
        } else if (a.k === 'exp' && isVarExpr(a.x, v) && !hasVar(a.b, v) && eq(f.e, ONE)) {
            res = isEuler(a.b) ? atomExpr(a) : cMul(atomExpr(a), cPow(cFn('ln', a.b), minus1));

        } else if (a.k === 'fn' && isVarExpr(a.a, v)) {
            var one = eq(f.e, ONE), two2 = eq(f.e, two), minus2 = eq(f.e, R(-2));
            if (a.f === 'sin' && one) res = cNeg(cFn('cos', x));
            else if (a.f === 'cos' && one) res = cFn('sin', x);
            else if (a.f === 'sinh' && one) res = cFn('cosh', x);
            else if (a.f === 'cosh' && one) res = cFn('sinh', x);
            else if (a.f === 'tanh' && one) res = cFn('ln', cFn('cosh', x)); // [EN] cosh > 0, więc bez modułu
            else if (a.f === 'tan' && one) res = cNeg(cFn('lnabs', cFn('cos', x)));
            else if (a.f === 'cot' && one) res = cFn('lnabs', cFn('sin', x));
            else if (a.f === 'cos' && minus2) res = cFn('tan', x);
            else if (a.f === 'sin' && minus2) res = cNeg(cFn('cot', x));
            else if ((a.f === 'sin' || a.f === 'cos') && two2) {
                var half = cMul(num(R(1, 2)), x);
                var wave = cMul(num(R(1, 4)), cFn('sin', cMul(num(two), x)));
                res = a.f === 'sin' ? cSub(half, wave) : cAdd(half, wave);
                label = 'Korzystam z tożsamości'; fid = a.f === 'sin' ? 'sin-kwadrat' : 'cos-kwadrat';
            } else if (a.f === 'tan' && two2) {
                res = cSub(cFn('tan', x), x);
                label = 'Korzystam z tożsamości'; fid = 'tg-kwadrat';
            }
        } else if (a.k === 'sum' && eq(f.e, R(1, 2))) { // [EN] √(k − x²)
            var cc = polyCoefs(a.s, v);
            if (cc && cc.length === 3 && isZero(cc[1]) && eq(cc[2], neg(ONE)) && cc[0].n > 0n) {
                var scale = cPow(num(cc[0]), R(1, 2));
                res = cAdd(cMul(cMul(num(R(1, 2)), x), cPow(a.s, R(1, 2))),
                    cMul(num(div(cc[0], R(2))), cFn('asin', cMul(x, cPow(scale, neg(ONE))))));

            }
        } else if (a.k === 'sum' && eq(f.e, R(-1, 2))) {
            var c = polyCoefs(a.s, v);
            if (c && c.length === 3 && isZero(c[1])) {
                if (eq(c[0], ONE) && eq(c[2], neg(ONE))) res = cFn('asin', x);
                else if (eq(c[2], ONE)) res = cFn('lnabs', cAdd(x, cPow(a.s, R(1, 2))));
            }
        }
        if (!res) return null;
        // [EN] tożsamość widać wprost (wyróżniona lewa strona → dymek), potem całka
        var IDENT = { 'sin-kwadrat': 'sin²(#) = (1 − cos(2#))/2', 'cos-kwadrat': 'cos²(#) = (1 + cos(2#))/2', 'tg-kwadrat': 'tg²(#) = 1/cos²(#) − 1' };
        if (IDENT[fid]) {
            var id = IDENT[fid].replace(/#/g, v), eqAt = id.indexOf(' = ');
            // [EN] kolor na tym, co wstawiamy (prawa strona tożsamości)
            line(log, label, id.slice(0, eqAt + 3) + '⟦' + id.slice(eqAt + 3) + '⟧', fid, null, { akcja: 'c-tożsamość', par: { f: a.f, v: v } });
            // [EN] potem każda część osobno (raport E, C5): skąd /4 przy sin(2x)
            // [EN] rozbicie ułamka i ∫ cos(2x) dx = sin(2x)/2 widoczne (S47): skąd /4 i skąd minus
            var COS2 = '∫ cos(2#) d# = sin(2#)/2\n∫ cos(2#)/2 d# = 1/2 · sin(2#)/2 = sin(2#)/4';
            var PARTS = { 'sin-kwadrat': '∫ (1 − cos(2#))/2 d# = ∫ 1/2 d# − ∫ cos(2#)/2 d#\n∫ 1/2 d# = #/2\n' + COS2,
                'cos-kwadrat': '∫ (1 + cos(2#))/2 d# = ∫ 1/2 d# + ∫ cos(2#)/2 d#\n∫ 1/2 d# = #/2\n' + COS2,
                'tg-kwadrat': '∫ 1/cos²(#) d# = tg(#)\n∫ 1 d# = #' };
            line(log, 'Całkuję każdą część', PARTS[fid].replace(/#/g, v) + '\n' + integralText(e, v) + ' = ' + show(res), null, null, { akcja: 'c-każda-część', par: { kąt: fid !== 'tg-kwadrat', v: v } });
        }
        var signed = function (r) { return (r.n < 0n ? '−' : '') + fmt(r.n < 0n ? neg(r) : r); };
        var parT = fid === 'calka-potegi' ? { akcja: 'c-potęga', par: { v: v, n: fmt(f.e), m: fmt(add(f.e, ONE)) } } : { akcja: 'c-tablica', par: { v: v, ln: a.k === 'var', goły: v === _var } };
        if (IDENT[fid]) { /* [EN] kroki już wyżej */ } else if (fid === 'calka-potegi' && !(isInt(f.e) && f.e.n > 0n)) { // [EN] √x = x^(1/2), 1/x² = x^(−2): najpierw potęga, potem wzór
            var pw = function (r) { return v + '^(' + signed(r) + ')'; }, n1t = signed(add(f.e, ONE));
            var asWritten = show(e);
            // [EN] x^(1/2 + 1)/(1/2 + 1) = x^(3/2)/(3/2) = 2/3 · x^(3/2): wykładnik i dzielenie policzone osobno (S34)
            var n1 = add(f.e, ONE), plus = v + '^(' + signed(f.e) + ' + 1)/(' + signed(f.e) + ' + 1)', inv = div(ONE, n1);
            var coefT = (inv.n < 0n ? '−' : '') + fmt(inv.n < 0n ? neg(inv) : inv) + ' · ' + pw(n1);
            line(log, label, (asWritten !== pw(f.e) ? asWritten + ' = ' + pw(f.e) + '\n' : '') + '⟦∫ ' + pw(f.e) + ' d' + v + '⟧ = ' + plus + ' = '
                + pw(n1) + '/' + (isInt(n1) && n1.n > 0n ? n1t : '(' + n1t + ')') + ' = ' + coefT + (coefT === show(res) ? '' : ' = ' + show(res))
                + (n1.d === 2n && n1.n > 1n && /√/.test(show(res)) ? (function () { // [EN] x^(3/2) = x · x^(1/2) = x√x (S126)
                    var k = (n1.n - 1n) / 2n, xk = k === 1n ? v : v + K.sup(String(k));
                    return '\n' + pw(n1) + ' = ' + xk + ' · ' + v + '^(1/2) = ' + xk + '√' + v;
                })() : ''), fid, null, parT);
        } else line(log, label, '⟦' + integralText(e, v) + '⟧ = ' + show(res), fid, null, parT);
        return res;
    }

    function candidates(e, v) {
        var out = [], seen = {};
        function push(g) {
            if (!hasVar(g, v) || isVarExpr(g, v)) return;
            var k = show(g);
            if (!seen[k]) { seen[k] = 1; out.push(g); }
        }
        function walk(list) {
            list.forEach(function (t) {
                t.fs.forEach(function (f) {
                    var a = f.b;
                    if (a.k === 'fn') { push(a.a); push(atomExpr(a)); walk(a.a); }
                    if (a.k === 'sum') { push(a.s); walk(a.s); }
                    if (a.k === 'exp') { push(a.x); push(atomExpr(a)); walk(a.x); }
                });
            });
        }
        walk(e);
        return out;
    }
    function substitution(e, v, depth, log) {
        var list = candidates(e, v), tv = ['t', 'u', 'w', 'z', 's', 'r', 'y', 'p', 'q', 'm', 'n', 'k'].filter(function (l) { return isFree(l, v); })[0], tExpr = variable(tv);
        if (!tv) return null;
        for (var i = 0; i < list.length; i++) {
            var g = list[i], dg;
            try { dg = dExpr(g, v, null); } catch (err) { continue; }
            if (!dg.length) continue;
            var key = show(g);
            var ratio;
            try { ratio = cMul(e, cPow(dg, neg(ONE))); } catch (err2) { continue; }
            var swap = function (a) {
                if (a.k === 'sum' && '(' + key + ')' === showAtom(a)) return tExpr;
                return showAtom(a) === key ? tExpr : null;
            };
            swap.key = key;
            swap.whole = tExpr;
            var inT = mapExpr(ratio, swap);
            if (hasVar(inT, v)) continue;
            var inner = [];
            var wasT = _taken; _taken = _taken.concat([v, tv]); // [EN] w całce z t litery u, v, t z tego kroku są zajęte
            try { var solved = attempt(inner, function (b) { return integ(inT, tv, depth + 1, b); }); } finally { _taken = wasT; }
            if (!solved) continue;
            var subRule = function () { return ruleIn('podstawienie-w-calce', { t: tv, x: v }); };
            // [EN] dt = 2 dx, więc dx = dt/2 — skąd dzielenie przez 2 (raport E, C6)
            var solveFor = dg.length === 1 && !eq(dg[0].c, ONE) ? ', więc ' + (dg[0].fs.length ? show([term(ONE, dg[0].fs)]) + ' ' : '') + 'd' + v + ' = d' + tv + '/' + (isInt(dg[0].c) && dg[0].c.n > 0n ? fmt(dg[0].c) : '(' + fmt(dg[0].c) + ')') : '';
            line(log, 'Podstawienie: ' + tv + ' = ' + key, 'd' + tv + ' = (' + key + ')′ d' + v + ' = ' + paren(dg) + ' d' + v + solveFor + '\n' + integralText(e, v) + ' = ' + integralText(inT, tv), quiet(subRule()), null,
                { akcja: 'c-podstawienie', par: { t: tv, v: v, g: key, dt: paren(dg) + ' d' + v, zamiana: solveFor.slice(7), samo: show(dg) === '1', stała: !hasVar(dg, v) }, przed: integralText(e, v), rel: '→' });
            nested(inner).forEach(function (s) { log.push(s); });
            var back = mapExpr(solved, function (a) { return a.k === 'var' && a.v === tv ? g : null; });
            _back[key] = g;
            line(log, 'Wracam do zmiennej ' + v, show(back), quiet(subRule()), null, { akcja: 'c-wracam', par: { t: tv, v: v, g: key, cel: v === _var }, przed: show(solved), rel: '→' });
            return back;
        }
        return null;
    }

    function byParts(e, v, depth, log) {
        var t = e[0], logs = [], waves = [], polys = [];
        t.fs.forEach(function (f) {
            var a = f.b;
            if (a.k === 'fn' && eq(f.e, ONE) && (a.f === 'ln' || a.f === 'atan' || a.f === 'asin' || a.f === 'log')) logs.push(f);
            else if (a.k === 'exp' && eq(f.e, ONE)) waves.push(f);
            else if (a.k === 'fn' && eq(f.e, ONE) && (a.f === 'sin' || a.f === 'cos' || a.f === 'sinh' || a.f === 'cosh')) waves.push(f);
            else polys.push(f);
        });
        if (!polys.length && !logs.length && waves.length === 2) return cyclic(waves, v, log);
        var poly = [term(ONE, polys)];
        if (!polyCoefs(poly, v)) return null;
        var u, dv;
        if (logs.length === 1 && !waves.length) { u = [term(ONE, logs)]; dv = poly; }
        else if (waves.length === 1 && !logs.length && polys.length) { u = poly; dv = [term(ONE, waves)]; }
        else return null;
        var du = dExpr(u, v, null), pair = pickPair(v), U = pair[0], V = pair[1], parts = U + ' = ' + show(u) + ', d' + V + ' = ' + show(dv) + ' d' + v;
        var rule = function (here) { return ruleIn('przez-czesci', { u: U, v: V }, here); };
        var inner = [];
        var bigV = integ(dv, v, depth + 1, null);
        var next = expandExpr(cMul(bigV, du));
        // [EN] − ∫ −cos(x) dx = + ∫ cos(x) dx: minus razy minus od razu, bez wyłączania −1 (raport E, C3)
        var flip = next.length === 1 && next[0].c.n < 0n, small = flip ? cNeg(next) : next;
        var rest = integ(small, v, depth + 1, inner);
        var uv = show(cMul(u, bigV)), sign = flip ? ' + ' : ' − ';
        // [EN] du i v policzone w osobnych wierszach (S36): du = (u)′ dx, v = ∫ dv
        var dvT = show(dv), vInt = '∫ ' + (dv.length > 1 ? '(' + dvT + ')' : dvT) + ' d' + v;
        line(log, 'Całkuję przez części',
            parts + '\nd' + U + ' = (' + show(u) + ')′ d' + v + ' = ' + paren(du) + ' d' + v + '\n' + V + ' = ' + vInt + ' = ' + show(bigV), quiet(rule()), null, { akcja: 'c-części', par: { U: U, V: V, v: v, u: show(u), dv: dvT + ' d' + v, log: !!logs.length } });
        if (log) log[log.length - 1].partsU = show(u);
        // [EN] v · du przed uproszczeniem: x²/2 · 1/x = x/2 (S45)
        var vdu = grpT(bigV) + ' · ' + grpN(du), raw = vdu === show(next) ? '' : ' − ∫ ' + vdu + ' d' + v;
        line(log, 'Podstawiam do wzoru', U + ' · ' + V + ' − ∫ ' + V + ' d' + U + ' = ⟦' + uv + (raw || ' − ' + integralText(next, v)) + '⟧' + (raw ? ' = ' + uv + ' − ' + integralText(next, v) : '')
            + (flip ? ' = ' + uv + sign + integralText(small, v) : ''), rule(parts), null,
            { akcja: 'c-części-wzór', par: { U: U, V: V, plus: flip }, przed: integralText(e, v), rel: '=' });
        nested(inner).forEach(function (s) { log.push(s); });
        var out = flip ? cAdd(cMul(u, bigV), rest) : cSub(cMul(u, bigV), rest);
        var restT = rest.length > 1 ? '(' + show(rest) + ')' : show(rest), tailP = sameText(uv + sign + show(rest), show(out)) ? '' : ' = ' + show(out);
        line(log, 'Wstawiam policzoną całkę', uv + sign + restT + tailP, quiet(rule()), null,
            { akcja: 'c-części-koniec', par: { nawias: !flip && rest.length > 1 }, przed: uv + sign + hueA(integralText(small, v)), po: uv + sign + hueA(restT) + tailP, rel: '=' });
        return out;
    }

    // [EN] ∫ e^(ax) sin(bx) dx, ∫ e^(ax) cos(bx) dx: dwa razy przez części wraca ta sama całka I → równanie z I
    function linCoef(e, v) { var c = polyCoefs(e, v); return c && c.length === 2 && isZero(c[0]) && !isZero(c[1]) ? c[1] : null; }
    function cyclic(waves, v, log) {
        var ex = waves.filter(function (f) { return f.b.k === 'exp'; })[0], tr = waves.filter(function (f) { return f.b.k === 'fn' && (f.b.f === 'sin' || f.b.f === 'cos'); })[0];
        if (!ex || !tr || !isEuler(ex.b.b)) return null;
        var a = linCoef(ex.b.x, v), b = linCoef(tr.b.a, v);
        if (!a || !b) return null;
        var E = atomExpr(ex.b), arg = tr.b.a, Sn = cFn('sin', arg), Cs = cFn('cos', arg), isSin = tr.b.f === 'sin';
        var F = isSin ? Sn : Cs, G = isSin ? Cs : Sn; // F — w zadaniu, G — ta druga
        var sF = isSin ? ONE : neg(ONE); // F′ = sF · b · G
        var ba = div(b, a), vE = cMul(num(div(ONE, a)), E), dx = ' d' + v;
        // [EN] całka pisana w całości (nie „I”): rysunek wzoru i SymPy czytają tylko małe litery zmiennych
        var IG = '∫ ' + show(cMul(E, G)) + dx, IF = '∫ ' + show(cMul(E, F)) + dx, I = IF;
        var uv1 = cMul(vE, F), k1 = mul(sF, ba); // I = uv1 − k1 · ∫ E·G
        var uv2 = cMul(vE, G), k2 = mul(neg(sF), ba); // ∫ E·G = uv2 − k2 · I   (G′ = −sF · b · F)
        var dF = cMul(num(mul(sF, b)), G), dG = cMul(num(mul(neg(sF), b)), F);
        var signed = function (k, txt) { return (k.n < 0n ? ' + ' : ' − ') + (eq(k, ONE) || eq(k, neg(ONE)) ? '' : fmt(k.n < 0n ? neg(k) : k) + ' · ') + txt; };
        var pair = pickPair(v), U = pair[0], V = pair[1], parC = { U: U, V: V, v: v, f: isSin ? 'sinusa' : 'cosinusa' };
        var partsC = function (w) { return U + ' = ' + show(w) + ', d' + V + ' = ' + show(E) + dx; }, rule = function (w) { return ruleIn('przez-czesci', { u: U, v: V }, partsC(w)); };
        line(log, 'Całkuję przez części', partsC(F) + '\nd' + U + ' = ' + show(dF) + dx + ', ' + V + ' = ' + show(vE)
            + '\n' + IF + ' = ⟦' + show(uv1) + signed(k1, IG) + '⟧', rule(F), null, { akcja: 'c-cykl-1', par: parC });
        line(log, 'Całkuję przez części drugi raz', partsC(G) + '\nd' + U + ' = ' + show(dG) + dx + ', ' + V + ' = ' + show(vE)
            + '\n' + IG + ' = ⟦' + show(uv2) + signed(k2, I) + '⟧', rule(G), null, { akcja: 'c-cykl-2', par: parC });
        // I = uv1 − k1(uv2 − k2 I) = uv1 − k1·uv2 + k1k2·I
        var rhs = cSub(uv1, cMul(num(k1), uv2)), kk = mul(k1, k2), left = sub(ONE, kk);
        line(log, 'Wstawiam i dostaję równanie z całką', I + ' = ' + show(uv1) + signed(k1, '(' + show(uv2) + signed(k2, I) + ')')
            + '\n' + I + ' = ' + show(rhs) + signed(neg(kk), I), 'calka-cykliczna', null, { akcja: 'c-cykl-równanie' });
        var moved = (eq(left, ONE) ? '' : fmt(left) + ' · ') + I + ' = ' + show(rhs);
        line(log, 'Przenoszę całkę na lewą stronę', moved, 'calka-cykliczna', null, { akcja: 'c-cykl-lewo', przed: I + ' = ' + show(rhs) + signed(neg(kk), I), rel: '⇔' });
        var res = cMul(num(div(ONE, left)), rhs);
        line(log, 'Dzielę przez ' + fmt(left), I + ' = ' + show(res), 'calka-cykliczna', null, { akcja: 'c-cykl-dzielę', przed: moved, rel: '⇔' });
        _cyc = { a: a, b: b, isSin: isSin, E: E, arg: arg, res: res };
        return res;
    }
    function overText(c, f) { // [EN] (1/2)/(x − 1), nie 1/2/(x − 1)
        return (isInt(c) ? fmt(c) : '(' + fmt(c) + ')') + '/' + paren(f);
    }
    function rational(e, v, depth, log) {
        var t = e[0], ups = [], downs = [];
        t.fs.forEach(function (f) {
            if (f.e.n < 0n) downs.push({ b: f.b, e: neg(f.e) }); else ups.push(f);
        });
        if (!downs.length) return null;
        var top = polyCoefs([term(t.c, ups)], v), bottom = polyCoefs([term(ONE, downs)], v);
        if (!top || !bottom || bottom.length !== 3) return null;
        var x = variable(v), q = bottom, n = top.slice(), quotient = [];
        while (n.length >= 3) { // [EN] dzielenie wielomianów, aż licznik ma stopień < 2
            var lead = div(n[n.length - 1], q[2]), shift = n.length - 3;
            quotient[shift] = lead;
            for (var i = 0; i < 3; i++) n[i + shift] = sub(n[i + shift], mul(lead, q[i]));
            n.pop();
        }
        var whole = [];
        if (quotient.length) {
            for (var j = 0; j < quotient.length; j++) if (!quotient[j]) quotient[j] = ZERO;
            whole = polyExpr(quotient, v);
            // [EN] x³ = x · (x² − 1) + x, czyli x³/(x² − 1) = x + x/(x² − 1) (S55)
            var restP = polyExpr(n, v), restT = restP.length ? (restP[0].c.n < 0n && restP.length === 1 ? ' − ' + show(cNeg(restP)) : ' + ' + show(restP)) : '';
            line(log, 'Dzielę licznik przez mianownik', show(polyExpr(top, v)) + ' = ' + grpT(whole) + ' · ' + paren(polyExpr(q, v)) + restT
                + '\n' + paren(polyExpr(top, v)) + '/' + paren(polyExpr(q, v)) + ' = ' + show(whole) + (restP.length ? ' + ' + paren(restP) + '/' + paren(polyExpr(q, v)) : ''), null, null, { akcja: 'c-dzielę', par: { reszta: !!restP.length } });
        }
        var n0 = n[0] || ZERO, n1 = n[1] || ZERO, a = q[2], b = q[1], c = q[0];
        var wholeInt = function () { // [EN] część całkowita po dzieleniu
            var wl = log ? [] : null, out = integ(whole, v, depth + 1, wl);
            if (wl) nested(wl).forEach(function (st) { log.push(st); });
            return out;
        };
        if (whole.length && isZero(n0) && isZero(n1)) return wholeInt(); // [EN] bez reszty nie ma czego rozkładać
        var delta = sub(mul(b, b), mul(R(4), mul(a, c)));
        var res;
        if (delta.n > 0n) {
            var root = K.sqrtExact(delta);
            if (!root) return null;
            var r1 = div(sub(neg(b), root), mul(R(2), a)), r2 = div(add(neg(b), root), mul(R(2), a));
            // [EN] S31: rozkład mianownika po szkolnemu (wzór, suma i iloczyn, delta); kolejność nawiasów jak w nim
            var sf = K.schoolFactor ? K.schoolFactor(q, v, {}) : null, pre0 = eq(a, ONE) ? '' : fmt(a) + ' · ';
            if (sf && sf.text === pre0 + paren(cSub(x, num(r2))) + paren(cSub(x, num(r1)))) { var sw = r1; r1 = r2; r2 = sw; }
            var A = div(add(mul(n1, r1), n0), mul(a, sub(r1, r2))), B = div(add(mul(n1, r2), n0), mul(a, sub(r2, r1)));
            var f1 = cSub(x, num(r1)), f2 = cSub(x, num(r2));
            // [EN] skąd A i B (raport E, C2): rozkład mianownika, równość liczników, wstawienie pierwiastków
            var aPre = eq(a, ONE) ? '' : fmt(a) + ' · ', numText = show(polyExpr([n0, n1], v));
            var times = function (k, L) { return eq(k, ONE) ? L : eq(k, neg(ONE)) ? '−' + L : (isInt(k) ? fmt(k) : '(' + fmt(k) + ')') + L; };
            if (sf && sf.text === aPre + paren(f1) + paren(f2)) sf.steps.forEach(function (st) { if (log) log.push(Object.assign({}, st, { label: st.label + ' w mianowniku', klucz: 'c-mianownik' })); });
            else line(log, 'Rozkładam mianownik', show(polyExpr(q, v)) + ' = ' + aPre + paren(f1) + paren(f2), null, null, { akcja: 'c-mianownik' });
            var numE = polyExpr([n0, n1], v), den = aPre + paren(f1) + paren(f2);
            line(log, 'Zapisuję ułamki proste', paren(numE) + '/(' + den + ') = A/' + paren(f1) + ' + B/' + paren(f2)
                + '\n' + numText + ' = ' + aPre + 'A' + paren(f2) + ' + ' + aPre + 'B' + paren(f1), null, null, { akcja: 'c-ułamki' });
            var atR = function (r) { return fmt(add(n0, mul(n1, r))); };
            // [EN] wstawienie miejsca zerowego widoczne: 1 = A(−1 − 1) + B(−1 + 1) = −2A (S37)
            var at = function (r, root) {
                if (root.n === 0n) return ' · ' + (r.n < 0n ? '(' + fmt(r) + ')' : fmt(r)); // [EN] S170/U10: czynnik x, nie (x − 0): A · (−1)
                return '(' + fmt(r) + (root.n < 0n ? ' + ' + fmt(neg(root)) : ' − ' + fmt(root)) + ')';
            };
            line(log, 'Wyznaczam A i B', v + ' = ' + fmt(r1) + ':  ' + atR(r1) + ' = ' + aPre + 'A' + at(r1, r2) + ' + ' + aPre + 'B' + at(r1, r1) + ' = ' + times(mul(a, sub(r1, r2)), 'A') + ',  A = ' + fmt(A)
                + '\n' + v + ' = ' + fmt(r2) + ':  ' + atR(r2) + ' = ' + aPre + 'A' + at(r2, r2) + ' + ' + aPre + 'B' + at(r2, r1) + ' = ' + times(mul(a, sub(r2, r1)), 'B') + ',  B = ' + fmt(B), null, null, { akcja: 'c-AB', par: { v: v, r1: fmt(r1), r2: fmt(r2) } });
            line(log, 'Wstawiam A i B', paren(numE) + '/(' + den + ') = ' + overText(A, f1) + (B.n < 0n ? ' − ' + overText(neg(B), f2) : ' + ' + overText(B, f2)), null, null,
                { akcja: 'c-wstawiam-AB', przed: paren(numE) + '/(' + den + ') = A/' + paren(f1) + ' + B/' + paren(f2), rel: '→' });
            res = cAdd(cMul(num(A), cFn('lnabs', f1)), cMul(num(B), cFn('lnabs', f2)));
            // [EN] każdy ułamek osobno: ∫ c/(x − a) dx = c · ln|x − a|, w kolejności z rozkładu (S4)
            var lnRow = function (k, f) { return '∫ ' + overText(k, f) + ' d' + v + ' = ' + show(cMul(num(k), cFn('lnabs', f))); };
            var pa = /^[ab]$/.test(v) ? 'r' : 'a', pb = /^[ab]$/.test(v) ? 's' : 'b'; // [EN] miejsca zerowe jak we wzorze; całka po a: r i s (d myli się z da)
            log && log.push({ label: 'Każdy ułamek daje logarytm', akcja: 'c-logarytmy', math: lnRow(A, f1) + '\n' + lnRow(B, f2), formula: ruleIn('ulamki-proste', { x: v, a: pa, b: pb }, 'A = ' + fmt(A) + ', ' + pa + ' = ' + fmt(r1) + '\nB = ' + fmt(B) + ', ' + pb + ' = ' + fmt(r2)) });
        } else if (isZero(delta)) {
            var r = div(neg(b), mul(R(2), a));
            var fr = cSub(x, num(r));
            var rest = add(n0, mul(n1, r));
            res = cSub(cMul(num(div(n1, a)), cFn('lnabs', fr)), cMul(num(div(rest, a)), cPow(fr, neg(ONE))));
            line(log, 'Mianownik jest kwadratem', show(polyExpr(q, v)) + ' = ' + (eq(a, ONE) ? '' : fmt(a) + ' · ') + paren(fr) + '²', r.n > 0n ? 'kwadrat-roznicy' : 'kwadrat-sumy', null, { akcja: 'c-kwadrat' });
            var c1 = div(n1, a), c2 = div(rest, a), over2 = function (k) { return overText(k, fr) + '²'; };
            var plus2 = function (x, y) { return y[0] === '−' ? x + ' − ' + y.slice(1) : x + ' + ' + y; };
            if (!isZero(c1) && !isZero(c2)) line(log, 'Rozdzielam licznik', paren(polyExpr([n0, n1], v)) + '/' + paren(polyExpr(q, v)) + ' = ' + plus2(overText(c1, fr), over2(c2)), 'ulamki-proste', null, { akcja: 'c-rozdzielam' });
            var sq = function (k, x) { return '∫ ' + x + ' d' + v + ' = ' + show(k); };
            if (!isZero(c1) || !isZero(c2)) line(log, 'Całkuję ułamki', (isZero(c1) ? [] : [sq(cMul(num(c1), cFn('lnabs', fr)), overText(c1, fr))]).concat(isZero(c2) ? [] : [sq(cNeg(cMul(num(c2), cPow(fr, neg(ONE)))), over2(c2))]).join('\n'),
                'calka-potegi', null, { akcja: 'c-całkuję-kwadrat', par: { ln: !isZero(c1), kwadrat: !isZero(c2) } });
        } else {
            var p = div(b, a), qq = div(c, a);
            var shiftP = div(p, R(2));
            var s2 = sub(qq, mul(shiftP, shiftP));
            var s = cPow(num(s2), R(1, 2));
            var m = div(n1, mul(R(2), a));
            var k = div(sub(n0, mul(n1, shiftP)), a);
            var inside = cAdd(x, num(shiftP));
            var lnPart = cMul(num(m), cFn('ln', polyExpr([qq, p, ONE], v)));
            var atanPart = cMul(cMul(num(k), cPow(s, neg(ONE))), cFn('atan', cMul(inside, cPow(s, neg(ONE)))));
            if (!isZero(shiftP)) line(log, 'Δ < 0, więc dopełniam do kwadratu', show(polyExpr([qq, p, ONE], v)) + ' = ' + paren(inside) + '² + ' + fmt(s2), shiftP.n < 0n ? 'kwadrat-roznicy' : 'kwadrat-sumy', null, { akcja: 'c-dopełniam' });
            res = cAdd(lnPart, atanPart);
            var aT = show(s), aSq = /^\d+$/.test(aT) ? aT + '²' : '(' + aT + ')²'; // [EN] 4 = 2², a = 2 — skąd a we wzorze
            // [EN] sama 1/(x² + a²): wynik w kształcie wzoru, 1/2 · arctg(x/2), potem uproszczony (raport E, C7)
            var plainAt = isZero(m) && eq(k, ONE) && isZero(shiftP);
            // [EN] licznik z x: pochodna mianownika daje logarytm, reszta arcus tangens — każda część osobno, bez „∫ 1/(x² + a²) dx = ln… + arctg…”
            var Qm = polyExpr([qq, p, ONE], v), sQ = isZero(shiftP) ? show(Qm) : paren(inside) + '² + ' + fmt(s2);
            if (!isZero(m)) {
                var dQ = polyExpr([p, R(2)], v), mT = eq(m, ONE) ? '' : fmt(m) + ' · ';
                line(log, 'Rozdzielam licznik', paren(polyExpr([n0, n1], v)) + '/' + paren(polyExpr(q, v)) + ' = ' + mT + paren(dQ) + '/' + paren(Qm)
                    + (isZero(k) ? '' : (k.n < 0n ? ' − ' : ' + ') + overText(k.n < 0n ? neg(k) : k, Qm)), 'liniowosc-calki', null, { akcja: 'c-rozdzielam', par: { pochodna: show(dQ) } });
                line(log, 'Licznik to pochodna mianownika', mT + '∫ ' + paren(dQ) + '/' + paren(Qm) + ' d' + v + ' = ' + show(lnPart), 'tablica-calek', null, { akcja: 'c-ln-mianownik' });
            }
            // [EN] k/a · arctg(x/a), dopiero potem uproszczone: widać, gdzie trafia a
            var aL = v === 'a' ? 'c' : 'a'; // [EN] ∫ 1/(a² + c²) da, nie 1/(a² + a²)
            var over = function (t) { return /^(√?\d+|√\(\d+\/\d+\))$/.test(t) ? t : '(' + t + ')'; };
            var raw = !plainAt && aT === '1' ? show(atanPart) : over(fmt(k)) + '/' + over(aT) + ' · arctg(' + (isZero(shiftP) ? v : '(' + show(inside) + ')') + '/' + over(aT) + ')';
            if (!isZero(k)) line(log, 'Korzystam z tablicy całek', fmt(s2) + ' = ' + aSq + ',  ' + aL + ' = ' + aT + ':  ∫ ' + (plainAt ? '1/(' + v + '² + ' + aL + '²)' : (isInt(k) ? fmt(k) : '(' + fmt(k) + ')') + '/(' + sQ + ')') + ' d' + v + ' = ⟦' + raw + '⟧'
                + (raw !== show(atanPart) ? ' = ' + show(atanPart) : ''), ruleIn('calka-arctg', { x: v, a: aL }, aL + ' = ' + aT), null, { akcja: 'c-arctg', par: { a: aL } });
        }
        return whole.length ? cAdd(wholeInt(), res) : res;
    }

    function expanded(e, v, depth, log) {
        var open = expandExpr(e);
        if (show(open) === show(e)) return null;
        // [EN] (x² + 1)/x: to dzielenie każdego wyrazu licznika, nie wymnażanie (S124)
        var fr = /^\(([^()]+)\)\/(\w+|\([^()]+\))$/.exec(show(e));
        if (fr) {
            var pieces = fr[1].split(/ (?=[+−] )/).map(function (q, i) { return (i ? ' ' + q.slice(0, 2) + q.slice(2) : q) + '/' + fr[2]; }).join('');
            line(log, 'Dzielę każdy wyraz licznika przez ' + fr[2], integralText(e, v) + ' = ∫ (' + pieces + ') d' + v + ' = ' + integralText(open, v), 'dzielenie-sumy', null, { akcja: 'c-dzielę-wyrazy' });
        } else line(log, 'Wymnażam nawiasy', integralText(e, v) + ' = ' + integralText(open, v), null, null, { akcja: 'c-wymnażam' });
        var mine = log ? [] : null, res = integ(open, v, depth + 1, mine);
        if (mine) nested(mine).forEach(function (st) { log.push(st); });
        return res;
    }

    // ── Polecenia ────────────────────────────────────────────
    // [EN] słowo spoza nazw funkcji („cząstkowa”, „druga” przed v1.08.05) to nie iloczyn liter — inaczej wychodził wynik z bzdurą (2a²ckostwxyz)
    //      zmienna sklejona z funkcją (xsin, nsqrt, xabs) jest legalnym iloczynem zmiennej i funkcji
    var KNOWN_WORDS = new RegExp('^(?:[xyzntkab]?(?:' + FNS.alt + '|sqrt|cbrt|nthroot|root|pierwiastek|abs)|pi|dx|dt|du|dy)$');
    function strayWord(src) {
        var clean = String(src).replace(/\bpierwiastek\s+\d+\.?\s*stopnia(?:\s+z)?\b/g, ' ');
        return (clean.match(/[a-z]{3,}/g) || []).some(function (w) { return !KNOWN_WORDS.test(w); });
    }
    function detect(raw) {
        var d = detectRaw(raw);
        if (!d || strayWord(d.src) || d.at != null && strayWord(d.at) || d.g != null && strayWord(d.g)) return null;
        // [EN] pozycje części (bodyAt, atAt, fromAt, toAt) — jedno źródło dla rysunku (data-at) i przystanków kursora (anchorAt).
        //      detectRaw liczy je w napisie po fold (bez spacji z brzegów); tu przesuwamy na pozycje w raw. Gdy fold zmienił
        //      długość (egzotyczne litery), pozycji nie ma — lepiej bez kotwic niż ze złymi.
        var r = String(raw), lead = r.length - r.trimStart().length;
        var keys = ['bodyAt', 'atAt', 'fromAt', 'toAt'];
        if (K.fold(r).length !== r.trim().length) keys.forEach(function (k) { delete d[k]; });
        else keys.forEach(function (k) { if (d[k] != null) d[k] += lead; });
        return d;
    }
    // [EN] detect dla pola z okienkami □ (tokeny): „d/d□ □” — zmienna różniczkowania też może być okienkiem. Token na czas
    //      rozpoznania zastępuje „x” + spacje (ta sama długość = te same pozycje); varTok mówi rysunkowi i modelowi, gdzie stoi.
    function detectAt(s, tokens) {
        var vm = /^(\s*d\/d)(\S+?)(?=\s|\()/i.exec(s), varTok = null, sd = s;
        if (vm && tokens && tokens.indexOf(vm[2]) >= 0) {
            varTok = vm[2];
            sd = s.slice(0, vm[1].length) + 'x' + new Array(varTok.length).join(' ') + s.slice(vm[1].length + varTok.length);
        }
        var d = detect(sd);
        if (d && varTok) { d.varTok = varTok; d.varAt = vm[1].length; }
        return d;
    }
    var ORD_MAP = {
        pierwsza: 1, pierwszego: 1, first: 1,
        druga: 2, drugiego: 2, second: 2,
        trzecia: 3, trzeciego: 3, third: 3,
        czwarta: 4, czwartego: 4, fourth: 4,
        piata: 5, piatego: 5, fifth: 5,
        szosta: 6, szostego: 6, sixth: 6
    };
    var ORD_PRE = '(?:pierwsza|pierwszego\\s+rzedu|first|druga|drugiego\\s+rzedu|second|trzecia|trzeciego\\s+rzedu|third|czwarta|czwartego\\s+rzedu|fourth|piata|piatego\\s+rzedu|fifth|szosta|szostego\\s+rzedu|sixth)';
    var BY_HEAD = /^(?:po|wzgledem|with respect to)\s+([a-z])\s+(?:z:\s+|(?:ze?|of)\s+(?![+*/^·×÷=:]|[−-]\s))?(?:funkcji\s+)?(?=\S)/;
    var BY_TAIL = /\s+(?:po|wzgledem|with respect to)\s+([a-z])$/;
    function detectRaw(raw) {
        var s = K.fold(raw);
        if (!s || s.length > K.MAX_INPUT) return null;
        // [EN] lead(t, o): gdzie zaczyna się t.trim(), gdy t stoi w s od pozycji o
        var lead = function (t, o) { return o + (t.length - t.trimStart().length); };
        var m = /^\((.+)\)\s*['′]$/.exec(s);
        if (m) return { kind: 'd', src: m[1], bodyAt: 1 };
        m = /^d\^(\d+)\/d([a-z])\^\1(?:\s+|(?=\())(.+)$/.exec(s);
        if (m) {
            var dOrd = +m[1];
            if (dOrd < 1 || dOrd > 6) return null;
            var dBody = m[3].trim(), dAt = null, dBodyAt = lead(m[3], s.length - m[3].length), dAtAt = null;
            var dPt = /\s+(?:w\s+punkcie|w|dla|at)\s+(?:[a-z]\s*=\s*)?(-?[\dπ.,/]+|pi(?:\/\d+)?)$/.exec(dBody);
            if (dPt) { dAt = dPt[1]; dAtAt = dBodyAt + dBody.length - dPt[1].length; dBody = dBody.slice(0, dPt.index).trim(); }
            return dBody ? { kind: 'd', src: dBody, v: m[2], order: dOrd, at: dAt, bodyAt: dBodyAt, atAt: dAtAt } : null;
        }
        m = /^d\/d([a-z])(?:\s+|(?=\())(.+)$/.exec(s);
        if (m) { // [EN] d/dx f, d/dx f w x=a — punkt jak przy d^n/dx^n i „pochodna … w x=a”
            var d1Body = m[2].trim(), d1BodyAt = lead(m[2], s.length - m[2].length), d1At = null, d1AtAt = null;
            var d1Pt = /\s+(?:w\s+punkcie|w|dla|at)\s+(?:[a-z]\s*=\s*)?(-?[\dπ.,/]+|pi(?:\/\d+)?)$/.exec(d1Body);
            if (d1Pt) { d1At = d1Pt[1]; d1AtAt = d1BodyAt + d1Body.length - d1Pt[1].length; d1Body = d1Body.slice(0, d1Pt.index).trim(); }
            return d1Body ? { kind: 'd', src: d1Body, v: m[1], at: d1At, bodyAt: d1BodyAt, atAt: d1AtAt } : null;
        }
        // [EN] zapis z kartki: f(x) = …, f′(x) albo f′(x) dla f(x) = … → pochodna symboliczna
        m = /^[fgh]\s*\(\s*([a-z])\s*\)\s*=\s*(.+?)\s*[,;]\s*[fgh]\s*['′]\s*\(\s*\1\s*\)$/.exec(s);
        if (m) return { kind: 'd', src: m[2].trim(), v: m[1], order: 1, bodyAt: /^[fgh]\s*\(\s*[a-z]\s*\)\s*=\s*/.exec(s)[0].length };
        m = /^[fgh]\s*['′]\s*\(\s*([a-z])\s*\)\s+(?:dla|gdy|for)\s+[fgh]\s*\(\s*\1\s*\)\s*=\s*(.+)$/.exec(s);
        if (m) return { kind: 'd', src: m[2].trim(), v: m[1], order: 1, bodyAt: lead(m[2], s.length - m[2].length) };
        // [EN] zapis z wykładu: f(x) = √x, f′(4) albo f′(4) dla f(x) = √x → pochodna w punkcie (sposób „Z definicji” też to czyta)
        m = /^f\s*\(\s*([a-z])\s*\)\s*=\s*(.+?)\s*[,;]\s*f\s*['′]\s*\(\s*(-?[\dπ.,/]+|pi(?:\/\d+)?)\s*\)$/.exec(s);
        if (m) return { kind: 'd', src: m[2], v: m[1], order: 1, at: m[3], bodyAt: /^f\s*\(\s*[a-z]\s*\)\s*=\s*/.exec(s)[0].length, atAt: s.length - /\s*\)$/.exec(s)[0].length - m[3].length };
        m = /^f\s*['′]\s*\(\s*(-?[\dπ.,/]+|pi(?:\/\d+)?)\s*\)\s+(?:dla|gdy|for)\s+f\s*\(\s*([a-z])\s*\)\s*=\s*(.+)$/.exec(s);
        if (m) return { kind: 'd', src: m[3], v: m[2], order: 1, at: m[1], bodyAt: s.length - m[3].length, atAt: /^f\s*['′]\s*\(\s*/.exec(s)[0].length };
        m = new RegExp('^(?:(?:oblicz(?:yc)?|policz|wyznacz)\\s+)?(' + ORD_PRE + '\\s+)?(?:pochodn[ae]|derivative|diff)(?:\\s+funkcji)?(?:\\s+z\\s+definicji)?(?:\\s+of)?(?:\\s+z(?=\\s))?\\s*(.*)$').exec(s);
        if (m) {
            if (!m[2]) return null;
            var body0 = m[2], order = m[1] ? ORD_MAP[m[1].trim().split(/\s+/)[0]] : 1, at = null, vD = null;
            var b0At = s.length - m[2].length, ptAt = null; // [EN] body0 = s.slice(b0At, b0At + body0.length) przez cały czas
            if (!m[1]) {
                var ord = new RegExp('^(' + ORD_PRE + ')\\s+').exec(body0);
                if (ord) {
                    order = ORD_MAP[ord[1].split(/\s+/)[0]];
                    body0 = body0.slice(ord[0].length); b0At += ord[0].length;
                    var zOf = /^z\s+(?![+*\/^·×÷=]|[−-]\s)/.exec(body0);
                    if (zOf) { body0 = body0.slice(zOf[0].length); b0At += zOf[0].length; }
                } else {
                    var ordN = /^(?:rzedu|of\s+order)\s+(\d+)(?:\s+(?:z|of))?\s+/.exec(body0);
                    if (ordN) {
                        var nOrd = +ordN[1];
                        if (nOrd < 1 || nOrd > 6) return null;
                        order = nOrd;
                        body0 = body0.slice(ordN[0].length); b0At += ordN[0].length;
                    }
                }
            }
            // [EN] „pochodna po t z t²·sin(t)”: zmienna przed wzorem — to samo co „… po t” na końcu
            var byHead = BY_HEAD.exec(body0);
            if (byHead) { vD = byHead[1]; body0 = body0.slice(byHead[0].length); b0At += byHead[0].length; }
            // [EN] zapis z arkusza: „obliczyć pochodną funkcji f(x) = x^3 sin x” / „pochodna y = sin^5 x”
            var fnHead = /^(([fgh])\s*\(\s*([a-z])\s*\)|y)\s*=\s*/.exec(body0), fnName = null;
            if (fnHead) {
                if (fnHead[3]) vD = fnHead[3];
                fnName = fnHead[2] || 'y';
                body0 = body0.slice(fnHead[0].length); b0At += fnHead[0].length;
            }
            // [EN] pochodna x³ w x = 2 / po x w dowolnej kolejności (np. „pochodna x^3 w x=2 po x”)
            for (var _di = 0; _di < 2; _di++) {
                var _dChanged = false;
                if (at == null) {
                    var pt = /\s+(?:w\s+punkcie|w|dla|at)\s+(?:[a-z]\s*=\s*)?(-?[\dπ.,/]+|pi(?:\/\d+)?)$/.exec(body0);
                    if (pt) { at = pt[1]; ptAt = b0At + body0.length - pt[1].length; body0 = body0.slice(0, pt.index); _dChanged = true; }
                }
                var by = BY_TAIL.exec(body0);
                if (by) {
                    if (vD != null && vD !== by[1]) return null; // [EN] „po t z t² po x”: dwie różne zmienne — odmowa, nie iloczyn p·o·x
                    vD = by[1]; body0 = body0.slice(0, by.index); _dChanged = true;
                }
                if (!_dChanged) break;
            }
            return body0.trim() ? { kind: 'd', src: body0.trim(), v: vD, fnName: fnName, order: order, at: at, bodyAt: lead(body0, b0At), atAt: ptAt } : null;
        }
        // [EN] C2: pole między krzywymi / pod wykresem (y = … albo f(x) = … przed wzorem wolno)
        var Y = '(?:(?:y|f\\s*\\(\\s*x\\s*\\)|g\\s*\\(\\s*x\\s*\\))\\s*=\\s*)?', BND = '(?:\\s+od\\s+(\\S+)\\s+do\\s+(\\S+))';
        m = new RegExp('^(?:oblicz\\s+)?pole(?:\\s+obszaru)?\\s+(?:miedzy|pomiedzy)(?:\\s+(?:wykresami|krzywymi))?\\s+' + Y + '(.+?)\\s+(?:i|a|oraz)\\s+' + Y + '(.+?)' + BND + '?$').exec(s);
        if (m) return { kind: 'p', src: m[1], g: m[2], from: m[3] || null, to: m[4] || null };
        m = new RegExp('^(?:oblicz\\s+)?pole(?:\\s+obszaru)?\\s+pod(?:\\s+wykresem)?\\s+' + Y + '(.+?)' + BND + '$').exec(s);
        if (m) return { kind: 'p', src: m[1], g: '0', from: m[2], to: m[3], under: true };
        m = /^(?:styczna|tangent)(?:\s+do)?(?:\s+wykresu)?(?:\s+funkcji)?\s+(.+?)\s+(?:w\s+punkcie|w|dla|at)\s+(?:[a-z]\s*=\s*)?(-?[\d.,/]+)$/.exec(s);
        if (m) {
            var tHead = /^(?:styczna|tangent)(?:\s+do)?(?:\s+wykresu)?(?:\s+funkcji)?\s+/.exec(s)[0].length;
            var tY = /^(?:y|f\s*\(\s*[a-z]\s*\))\s*=\s*/.exec(m[1]);
            return { kind: 't', src: tY ? m[1].slice(tY[0].length) : m[1], at: m[2], bodyAt: tHead + (tY ? tY[0].length : 0), atAt: s.length - m[2].length };
        }
        m = /^(?:oblicz\s+)?(?:(?:calka|calke|calkuj|integral|integrate)(?:\s+(?:nieoznaczona|oznaczona))?(?:\s+of)?(?:\s+z(?=\s))?|∫)\s*(.*)$/.exec(s);
        if (!m || !m[1]) return null;
        var body = m[1], from = null, to = null, iAt = s.length - m[1].length, fromAt = null, toAt = null, v = null;
        var iBy = BY_HEAD.exec(body); // [EN] „całka po t z …”
        if (iBy) { v = iBy[1]; body = body.slice(iBy[0].length); iAt += iBy[0].length; }
        var iSrc = body;
        var head = /^(?:od|from)\s+(\S+)\s+(?:do|to)\s+(\S+)\s+(.+)$/.exec(body);
        var tail = /^(.+?)\s+(?:od|from)\s+(.+?)\s+(?:do|to)\s+(.+)$/.exec(body);
        if (head) {
            from = head[1]; to = head[2];
            fromAt = iAt + /^(?:od|from)\s+/.exec(body)[0].length;
            toAt = iAt + /^(?:od|from)\s+\S+\s+(?:do|to)\s+/.exec(body)[0].length;
            iAt += body.length - head[3].length;
            var hBy = v == null ? BY_HEAD.exec(head[3]) : null; // [EN] „całka od 0 do 1 po t z t²”: zmienna za granicami
            var hOf = hBy || /^(?:of\s+|z\s+(?!d[a-z]$|[+*\/^·×÷]|[−-]\s))/.exec(head[3]);
            if (hBy) v = hBy[1];
            body = hOf ? head[3].slice(hOf[0].length) : head[3];
            if (hOf) iAt += hOf[0].length;
        } else if (tail) {
            body = tail[1]; from = tail[2]; to = tail[3];
            fromAt = iAt + /^(.+?)\s+(?:od|from)\s+/.exec(iSrc)[0].length;
            toAt = iAt + iSrc.length - tail[3].length;
        }
        var dx = /\s*d([a-z])$/.exec(body) || BY_TAIL.exec(body);
        if (dx && v != null && v !== dx[1]) return null; // [EN] „po t z t² dx”: dwie różne zmienne
        if (dx) { v = dx[1]; body = body.slice(0, dx.index); }
        return body.trim() ? { kind: 'i', src: body.trim(), v: v, from: from, to: to, bodyAt: lead(body, iAt), fromAt: fromAt, toAt: toAt } : null;
    }
    function pickVar(e, wanted) {
        if (wanted) return wanted;
        var names = Object.keys(varsIn(e, {})).sort();
        return names.indexOf('x') >= 0 || !names.length ? 'x' : names[0];
    }
    function derivCore(e, v, name) {
        _var = v;
        var otherVars = Object.keys(varsIn(e, {})).filter(function (u) { return u !== v; }).sort();
        var paramNote = otherVars.length ? ('po ' + v + ' (' + otherVars.join(', ') + ' — ' + (otherVars.length === 1 ? 'stała' : 'stałe') + ')') : null;
        var steps = [{ label: paramNote ? ('Funkcja, ' + paramNote) : 'Funkcja', math: name + ' = ' + show(e), akcja: 'd-funkcja' }];
        var res = dExpr(e, v, steps);
        if (!sameAsDerivative(e, res, v)) throw new NotSupported();
        // [EN] wynik w kolejności z rachunku (3x² · sin(x) + x³ · cos(x)), nie posortowany na nowo
        var prev = steps[steps.length - 1], tail = prev.math.split('\n').pop().split(' = ').pop().replace(/[⟦⟧⦃⦄⦅⦆]/g, '');
        var body = prev.label === 'Wstawiam do wzoru' && sameText(tail, show(res)) ? tail : show(res);
        return { steps: steps, res: res, body: body, paramNote: paramNote };
    }
    function derivMark(k) { return ['', '′', '″', '‴', '⁽⁴⁾', '⁽⁵⁾', '⁽⁶⁾'][k] || ('^(' + k + ')'); }
    function derivLabel(k) { return ['', 'Pierwsza pochodna', 'Druga pochodna', 'Trzecia pochodna'][k] || ('Pochodna rzędu ' + k); }
    function derivative(e, v, d) {
        d = d || {};
        var order = d.order == null ? 1 : d.order;
        if (order < 1 || order > 6) throw new NotSupported();
        var c = derivCore(e, v, 'f(' + v + ')'), steps = c.steps, res = c.res, paramNote = c.paramNote;
        var rank = function (list, n) { if (order > 1) list.forEach(function (st) { st.klucz = '#' + (n === 1 ? 1 : n === 2 || order === 3 ? n : n === order ? 'n' : 2); }); }; // [EN] etap planu to rząd pochodnej, nie pojedynczy wzór
        rank(steps, 1);
        for (var k = 2; k <= order; k++) {
            steps.push({ label: derivLabel(k - 1), math: 'f' + derivMark(k - 1) + '(' + v + ') = ' + c.body, akcja: 'd-rząd' });
            var cNext = derivCore(res, v, 'f' + derivMark(k - 1) + '(' + v + ')');
            cNext.steps.shift(); // [EN] „f′(x) = …” już stoi wyżej
            rank(cNext.steps, k);
            steps = steps.concat(cNext.steps); res = cNext.res; c = cNext;
        }
        var mark = derivMark(order), text = 'f' + mark + '(' + v + ') = ' + c.body;
        var outLabel = order === 1 ? 'Pochodna' : derivLabel(order);
        if (d.at == null) {
            steps.push({ label: 'Wynik', math: text, akcja: 'd-wynik' });
            var outD = K.done(outLabel, text, null, steps);
            if (paramNote && outD.explain) outD.explain.paramNote = paramNote;
            return outD;
        }
        steps.push({ label: outLabel, math: text, akcja: 'd-rząd' });
        var p = pointValue(res, v, d.at), head = 'f' + mark + '(' + p.text + ')';
        var eqP = p.exact ? ' = ' : ' '; // [EN] out ma już „≈”
        steps.push({ label: 'Wstawiam ' + v + ' = ' + p.text, formula: { id: 'styczna' }, math: head + ' = ' + putIn(res, v, p.text) + eqP + p.out, akcja: 'd-punkt', par: { v: v, a: p.text }, przed: text, rel: '→' });
        steps.push({ label: 'Wynik', math: head + eqP + p.out, akcja: 'd-wynik' });
        // [EN] wynik mówi, czego to wartość (audyt #86: samo „12” po klawiszu f′(a)); „=” do pola wstawia samą liczbę
        var outPt = K.done('Pochodna w punkcie', head + eqP + p.out, p.value, steps);
        if (paramNote && outPt.explain) outPt.explain.paramNote = paramNote;
        return outPt;
    }
    // [EN] wartość wyrażenia w punkcie: dokładnie, gdy same ułamki, inaczej przybliżenie
    function pointValue(F, v, src) {
        var b = boundValue(String(src).replace(/,/g, '.')), env = {}; env[v] = b.value;
        var value = evalExpr(F, env);
        if (!isFinite(value)) throw new NotSupported();
        var exact = exactAt(F, v, b.e);
        if (!exact && Math.abs(value - Math.round(value)) < 1e-12) exact = R(BigInt(Math.round(value))); // [EN] cos(0) = 1, nie ≈ 1
        return { text: b.text, value: value, exact: exact, out: exact ? fmt(exact) : '≈ ' + K.fmtApprox(value) };
    }
    // [EN] styczna y = f′(a)(x − a) + f(a), tylko dokładne liczby — przybliżona prosta myliłaby
    function tangent(e, v, at) {
        var c = derivCore(e, v, 'f(' + v + ')'), fa = pointValue(e, v, at), ma = pointValue(c.res, v, at);
        if (!fa.exact || !ma.exact) throw new NotSupported();
        var a = boundValue(String(at).replace(/,/g, '.')).e;
        if (!isNumber(a)) throw new NotSupported();
        var aN = numberOf(a);
        var m = ma.exact, b = sub(fa.exact, mul(m, aN)), A = fmt(aN);
        var lin = (isZero(m) ? '' : (eq(m, ONE) ? '' : eq(m, neg(ONE)) ? '−' : fmt(m)) + v)
            + (isZero(b) ? (isZero(m) ? '0' : '') : (isZero(m) ? fmt(b) : b.n < 0n ? ' − ' + fmt(neg(b)) : ' + ' + fmt(b)));
        var steps = c.steps;
        steps.push({ label: 'Pochodna', math: 'f′(' + v + ') = ' + c.body, akcja: 'd-rząd' });
        steps.push({ label: 'Liczę f(' + A + ')', akcja: 's-wartość', par: { v: v, a: A }, formula: { id: 'styczna' }, math: 'f(' + A + ') = ' + putIn(e, v, A) + ' = ' + fa.out });
        steps.push({ label: 'Liczę f′(' + A + ')', akcja: 's-nachylenie', par: { v: v, a: A }, formula: { id: 'styczna' }, math: 'f′(' + A + ') = ' + putIn(c.res, v, A) + ' = ' + ma.out });
        var xa = aN.n === 0n ? v : '(' + v + (aN.n < 0n ? ' + ' + fmt(neg(aN)) : ' − ' + A) + ')';
        var mid = isZero(m) ? fa.out : fmtParen0(m) + xa + (isZero(fa.exact) ? '' : fa.exact.n < 0n ? ' − ' + fmt(neg(fa.exact)) : ' + ' + fa.out);
        steps.push({ label: 'Wstawiam do wzoru stycznej', akcja: 's-wzór', par: { a: A }, formula: { id: 'styczna' },
            math: 'y = ⟦f′(' + A + ')(' + v + ' − ' + (aN.n < 0n ? '(' + A + ')' : A) + ') + f(' + A + ')⟧ = ' + mid + ' = ' + lin });
        var text = 'y = ' + lin;
        steps.push({ label: 'Wynik', math: text, akcja: 'd-wynik' });
        return K.done('Styczna', text, null, steps);
    }
    function fmtParen0(r) { return eq(r, ONE) ? '' : eq(r, neg(ONE)) ? '−' : r.d !== 1n ? '(' + fmt(r) + ') · ' : fmt(r); }
    function boundValue(src) {
        var e = fromAst(K.parse(src));
        var value = evalExpr(e, {});
        if (!isFinite(value)) throw new NotSupported();
        return { e: e, value: value, text: show(e) };
    }
    function rootR(x, d) { // [EN] pierwiastek stopnia d z ułamka, gdy wychodzi dokładnie; inaczej null
        var n = Number(d), neg = x.n < 0n;
        if (neg && n % 2 === 0) return null;
        var one = function (k) {
            var r = BigInt(Math.round(Math.pow(Number(k), 1 / n)));
            for (var c = r - 1n; c <= r + 1n; c++) if (c >= 0n && c ** BigInt(n) === k) return c;
            return null;
        };
        var a = one(neg ? -x.n : x.n), b = one(x.d);
        return a === null || b === null ? null : R(neg ? -a : a, b);
    }
    function exactAt(F, v, point) { // [EN] wynik dokładny, gdy zostają same ułamki
        if (!isNumber(point)) return null;
        var value = ZERO, x = numberOf(point);
        for (var i = 0; i < F.length; i++) {
            var cur = F[i].c;
            for (var j = 0; j < F[i].fs.length; j++) {
                var f = F[i].fs[j];
                if (f.b.k !== 'var' || f.b.v !== v) return null;
                if (isZero(x) && f.e.n < 0n) return null;
                var p = isInt(f.e) ? x : rootR(x, f.e.d); // [EN] x^(m/n): 1/(2√x) w x = 4 to dokładnie 1/4, nie ≈ 0,25
                if (!p) return null;
                cur = mul(cur, powR(p, Number(f.e.n)));
            }
            value = add(value, cur);
        }
        return value;
    }
    var _back = {}; // [EN] podstawienia t = g(x) tego zadania: zapis g → wyrażenie (granice dla t w karcie błędu)
    var _cyc = null; // [EN] całka cykliczna w tym zadaniu → drugi sposób „Gotowy wzór”
    function cyclicFormula(e, v, c) { // [EN] tylko gdy całka to samo e^(ax) · sin/cos(bx), bez stałej przed
        var fn = c.isSin ? 'sin' : 'cos', g = v === 'a' || v === 'b' ? 'x' : v, ab = 'a = ' + fmt(c.a) + ', b = ' + fmt(c.b);
        var wz = 'e^(a' + g + ') · (a · ' + fn + '(b' + g + ') ' + (c.isSin ? '− b · cos(b' : '+ b · sin(b') + g + '))/(a² + b²)';
        return { label: 'Korzystam z gotowego wzoru', akcja: 'c-gotowy-wzór', math: ab + '\n∫ e^(a' + g + ') · ' + fn + '(b' + g + ') d' + g + ' = ⟦' + wz + '⟧\n' + integralText(e, v) + ' = ' + show(c.res), formula: ruleIn('calka-cykliczna', { x: g }, ab) };
    }
    var ORD_PART = ['pierwszy', 'drugi', 'trzeci', 'czwarty', 'piąty', 'szósty'];
    function integral(e, v, d) {
        _var = v; _cyc = null; _back = {};
        // [EN] granice widać od pierwszego kroku: ∫(0→1) x² dx (rysowane jako ∫ z granicami)
        var pi = function (b) { return String(b).replace(/\bpi\b/g, 'π'); }; // [EN] π jak w dalszych krokach
        var steps = [{ label: 'Całka', akcja: 'c-zadanie', math: d && d.from != null ? '∫(' + pi(d.from) + '→' + pi(d.to) + ') ' + (e.length > 1 ? '(' + show(e) + ')' : show(e)) + ' d' + v : integralText(e, v) }];
        var F = integ(e, v, 0, steps);
        if (!sameAsDerivative(F, e, v)) throw new NotSupported();
        // [EN] sprawdzenie z rachunkiem pochodnej (S5, S17): wiersze z silnika pochodnych, potem zgodność z funkcją pod całką
        var rowsD = [], dl = [], seen = [], groups = [], byStep = [], ends = [];
        // [EN] (x)′ = 1, (1)′ = 0, (x + 1)′ = 1 + 0 = 1 → jeden wiersz (x + 1)′ = 1; bez wierszy „A = A” (S123)
        var SUMD = /^(\([^()]*\)′) = −?\d+(?: [+−] \d+)+ = (−?\d+)$/, TRIV = /^\((−?\d+|[a-z])\)′ = [01]$/;
        var tidy = function (rows) {
            rows = rows.filter(function (r) { var sd = r.split(' = '); return !(sd.length === 2 && sd[0] === sd[1]); });
            rows = rows.filter(function (r, i) { // [EN] trywialne wiersze tuż przed zwiniętą sumą znikają
                if (!TRIV.test(r)) return true;
                for (var j = i + 1; j < rows.length && TRIV.test(rows[j]); j++);
                return !(j < rows.length && SUMD.test(rows[j]));
            }).map(function (r) { return r.replace(SUMD, '$1 = $2'); });
            // [EN] S123: (ln|x − 1|)′ = 1/(x − 1) · (x − 1)′ i osobno (x − 1)′ = 1 → jeden wiersz z wynikiem
            return rows.reduce(function (acc, r, i, all) {
                if (acc.skip === i) return acc;
                var m = /^(.*) = (.*) · (\(([^()]*)\)′)$/.exec(r), nx = all[i + 1], nm = nx && /^(\([^()]*\)′) = (−?\d+)$/.exec(nx);
                if (m && nm && nm[1] === m[3]) { acc.out.push(r + ' = ' + m[2] + ' · ' + nm[2] + (nm[2] === '1' ? ' = ' + m[2] : '')); acc.skip = i + 1; }
                else acc.out.push(r);
                return acc;
            }, { out: [], skip: -1 }).out;
        };
        var checkRows = function (st) { // [EN] wiersze kroku pochodnej, których jeszcze nie było
            return [].concat.apply([], (st.how || []).map(checkRows)).concat(st.math.split('\n').map(function (r) {
                r = r.replace(/[⟦⟧⦃⦄⦅⦆]/g, '');
                return r.indexOf(' = ') < 0 && /\)′ [+−] /.test(r) ? (st.przed || '(' + show(F) + ')′') + ' = ' + r : r; // [EN] rozbicie na sumę pochodnych: całego wyniku albo tylko środka
            }).filter(function (r) {
                var sides = r.split(' = ');
                if (sides.length === 2 && sides[0] === sides[1]) return false; // [EN] 2 · eˣ = 2 · eˣ nic nie mówi
                if (seen.indexOf(r) >= 0 || r.split(',  ').length > 1 && r.split(',  ').every(function (q) { return seen.indexOf(q) >= 0 || seen.some(function (x) { return x.indexOf(q.split(' = ')[0] + ' = ') === 0; }); })) return false;
                seen.push(r);
                return true;
            }));
        };
        try {
            var dF = dExpr(F, v, dl);
            dl.forEach(function (st) { // [EN] wiersze jednego składnika sumy trzymają się razem
                var g = groups[groups.length - 1], cz = F.length > 1 ? st.cz : undefined; // [EN] suma w środku złożenia to nie składniki wyniku
                if (!g || g.cz !== cz) { groups.push(g = { cz: cz, rows: [] }); seen = []; } // [EN] każdy składnik ma własny pełny rachunek
                g.rows = g.rows.concat(checkRows(st));
            });
            groups.forEach(function (g) { g.rows = tidy(g.rows); });
            groups = groups.filter(function (g) { return g.rows.length; });
            rowsD = ends; // [EN] dalej: wiersze zamykające rachunek
            if (F.length > 1 && groups.length) { // [EN] na końcu suma pochodnych składników, która się redukuje do funkcji spod całki
                var partsD = viewOrder(F).map(function (t) { return grpT(dTerm(t, v, null)); });
                rowsD.push(partsD.map(function (x, i) { return !i ? x : x[0] === '−' ? ' − ' + x.slice(1) : ' + ' + x; }).join('') + ' = ' + show(dF));
            }
            if (groups.length && show(dF) !== show(e)) {
                // [EN] dwa ułamki na wspólnym mianowniku: 1/(2(x − 1)) − 1/(2(x + 1)) = (2(x + 1) − 2(x − 1))/(4(x − 1)(x + 1)) = … (S121)
                var common = '';
                try {
                    if (dF.length === 2) {
                        var parts2 = dF.map(function (t) {
                            var up = [], down = [];
                            t.fs.forEach(function (f) { (f.e.n < 0n ? down : up).push(f.e.n < 0n ? { b: f.b, e: neg(f.e) } : f); });
                            return { N: [term(R(t.c.n), up)], D: [term(R(t.c.d), down)] };
                        });
                        if (parts2.every(function (q) { return hasVar(q.D, v); })) {
                            var D1 = parts2[0].D, D2 = parts2[1].D, a1 = cMul(parts2[0].N, D2), a2 = cMul(parts2[1].N, D1);
                            var a2s = show(a2), top = show(a1) + (a2s[0] === '−' ? ' − ' + a2s.slice(1) : ' + ' + a2s);
                            var numE = expandExpr(cAdd(a1, a2)), denE = expandExpr(cMul(D1, D2));
                            var check2 = cMul(numE, cPow(denE, neg(ONE)));
                            if (show(check2) === show(e) || Math.abs(evalExpr(check2, { x: 1.37, t: 1.37, u: 1.37 }) - evalExpr(e, { x: 1.37, t: 1.37, u: 1.37 })) < 1e-9)
                                // [EN] S123: nawiasy w liczniku otwarte, mianownik wymnożony — zanim liczby się zredukują
                                var neg2 = a2s[0] === '−', openTop = show(expandExpr(a1)) + (neg2 ? (expandExpr(cNeg(a2)).length === 1 ? ' − ' + show(expandExpr(cNeg(a2))) : ' − (' + show(expandExpr(cNeg(a2))) + ')') : ' + ' + show(expandExpr(a2)));
                                var openRow = openTop.replace(/\s/g, '') !== top.replace(/\s/g, '') ? ' = (' + openTop + ')/(' + show(denE) + ')' : '';
                                common = ' = (' + top + ')/(' + show(cMul(D1, D2)) + ')' + openRow + (function () { var q = paren(numE) + '/(' + show(denE) + ')', np = function (x) { return x.replace(/[()]/g, ''); }; return np(q) === np(show(e)) ? '' : ' = ' + q; })();
                        }
                    }
                } catch (x2) { common = ''; }
                rowsD.push(show(dF) + common + ' = ' + show(e));
            }
            ends = tidy(ends);
        } catch (x) { groups = []; ends = []; }
        // [EN] dłuższe różniczkowanie (od 3 linii) siedzi pod „Pokaż, jak”; na wierzchu sam wniosek. Rachunek sumy: osobna karta na każdy składnik
        var fin = '(' + show(F) + ')′ = ' + show(e) + ' ✓', parS = { akcja: 'c-sprawdzenie' };
        rowsD = [].concat.apply([], groups.map(function (g) { return g.rows; })).concat(ends);
        if (rowsD.length === 1 && rowsD[0] + ' ✓' === fin) rowsD = []; // [EN] (ln|x|)′ = 1/x nie dwa razy
        var how = [], split = rowsD.length > 4 && groups.some(function (g) { return g.cz != null; });
        if (!split) how.push({ label: 'Różniczkuję wynik', math: rowsD.join('\n'), akcja: 'c-spr-wynik' });
        else {
            groups.forEach(function (g) {
                if (g.cz == null) how.push({ formula: { id: 'liniowosc-pochodnej' }, label: 'Rozbijam na sumę pochodnych', math: g.rows.join('\n'), akcja: 'c-spr-suma' });
                else how.push({ formula: { id: 'sprawdzenie-calki' }, label: 'Różniczkuję wynik: ' + (ORD_PART[g.cz] || 'następny') + ' składnik', math: g.rows.join('\n'), akcja: 'c-spr-składnik' });
            });
            if (ends.length) how.push({ formula: { id: 'sprawdzenie-calki' }, label: 'Zbieram wszystko razem', math: ends.join('\n'), akcja: 'c-spr-razem' });
        }
        steps.push(rowsD.length > 2 ? Object.assign({ label: 'Sprawdzenie', math: fin, how: how }, parS)
            : Object.assign({ label: 'Sprawdzenie', math: rowsD.concat(fin).join('\n') }, parS));
        if (d.from == null) {
            var text = show(F) + ' + C';
            steps.push({ label: 'Wynik', math: text, akcja: 'c-wynik' });
            var out = K.done('Całka', text, null, steps);
            if (_cyc && e.length === 1 && eq(e[0].c, ONE) && e[0].fs.length === 2) {
                out.explain.methods = [{ label: 'Dwa razy przez części', steps: steps },
                    { label: 'Gotowy wzór', steps: [steps[0], cyclicFormula(e, v, _cyc), steps[steps.length - 2], steps[steps.length - 1]] }];
            }
            return out;
        }
        if (Object.keys(varsIn(F, {})).some(function (l) { return l !== v; })) throw new NotSupported(); // [EN] a·x² od 0 do 1: wynik zależy od a, a liczby za a nie zgadujemy
        var lo = boundValue(d.from), hi = boundValue(d.to);
        var atLo = {}, atHi = {};
        atLo[v] = lo.value; atHi[v] = hi.value;
        var value = evalExpr(F, atHi) - evalExpr(F, atLo);
        var check = simpson(e, v, lo.value, hi.value);
        if (!isFinite(value) || !isFinite(check) || Math.abs(value - check) > 1e-5 * (1 + Math.abs(check))) throw new NotSupported();
        var a = exactAt(F, v, lo.e), b = exactAt(F, v, hi.e);
        var exact = a && b ? sub(b, a) : null;
        var whole = Math.abs(value - Math.round(value)) < 1e-11; // [EN] ∫ sin(x) od 0 do π to dokładnie 2
        var res = exact ? fmt(exact) : (whole ? fmt(R(Math.round(value))) : '≈ ' + K.fmtApprox(value));
        // [EN] wartości z tablicy przed odejmowaniem: cos(π) = −1, cos(0) = 1 (S125)
        var TAB = { sin: { '0': '0', 'π/6': '1/2', 'π/4': '√2/2', 'π/3': '√3/2', 'π/2': '1', 'π': '0', '2π': '0' },
            cos: { '0': '1', 'π/6': '√3/2', 'π/4': '√2/2', 'π/3': '1/2', 'π/2': '0', 'π': '−1', '2π': '1' } };
        var putHi = putIn(F, v, hi.text), putLo = putIn(F, v, lo.text), vals = [];
        (putHi + ' ' + putLo).replace(/(sin|cos)\(([^()]*)\)/g, function (m, f, x) { var t = TAB[f][x]; if (t && vals.indexOf(m + ' = ' + t) < 0) vals.push(m + ' = ' + t); return m; });
        var bT = b ? fmt(b) : K.fmtApprox(evalExpr(F, atHi)), aT = (a ? fmt(a) : K.fmtApprox(evalExpr(F, atLo)));
        // [EN] odejmowanie liczby ujemnej rozpisane: 8/3 − (−1/3) = 8/3 + 1/3 (S125)
        var minusNeg = /^−/.test(aT) && !/^≈/.test(res) ? ' = ' + bT + ' + ' + aT.slice(1) : '';
        if (minusNeg && a && b && a.d === b.d && b.d > 1n && fmt(R(b.n - a.n, b.d)) !== (b.n - a.n) + '/' + b.d) minusNeg += ' = ' + (b.n - a.n) + '/' + b.d; // [EN] 8/3 + 1/3 = 9/3 = 3
        steps.forEach(function (st) { // [EN] granice dotyczą x, nie t: karta błędu przy powrocie do x podaje, jakie byłyby dla t
            if (st.akcja !== 'c-wracam' || st.par.v !== v) return;
            var tb = [lo, hi].map(function (q) { try { return pointValue(_back[st.par.g], v, q.text.replace(/π/g, 'pi')).out; } catch (x) { return null; } });
            if (tb[0] && tb[1]) st.par.granice = { a: lo.text, b: hi.text, ta: tb[0], tb: tb[1] };
        });
        steps.push({
            akcja: 'c-granice', par: { a: lo.text, b: hi.text, v: v, Fa: aT, równe: !!a || Math.abs(Number(aT.replace('−', '-').replace(',', '.')) - evalExpr(F, atLo)) < 1e-12 }, przed: steps[0].math, rel: /^≈/.test(res) ? '→' : '=',
            label: 'Liczę F(b) − F(a)', formula: { id: 'newton-leibniz' },
            math: 'F(' + v + ') = ' + show(F) + (vals.length ? '\n' + vals.join(',  ') : '') + '\nF(' + hi.text + ') − F(' + lo.text + ') = ⟦' + putHi + ' − ' + putLo + (/^≈/.test(res) ? '⟧ ≈ ' : '⟧ = ')
                + bT + ' − ' + aT.replace(/^−(.*)$/, '(−$1)') + minusNeg + (/^≈/.test(res) ? ' ' : ' = ') + res
        });
        steps.push({ label: 'Wynik', math: res, akcja: 'c-liczba' });
        return K.done('Całka oznaczona', res, value, steps);
    }
    // [EN] F z granicą w miejscu zmiennej: x³/3 → 1³/3, −cos(x) → (−cos(π)), 2x → 2 · 3; zmienna tylko jako osobna litera (nie t w tg)
    function putIn(F, v, at) {
        var val = /^[\dπe]+$/.test(at) ? at : '(' + at + ')';
        var out = show(F).replace(new RegExp('(\\d?)(?<![a-zA-Z])' + v + '(?![a-zA-Z])', 'g'), function (m, d, i, str) {
            var bare = str[i + d.length - 1] === '(' && str[i + m.length] === ')' || str[i + d.length - 1] === '|' && str[i + m.length] === '|'; // [EN] sin(π/2), nie sin((π/2))
            var x = bare ? at : val;
            return d ? d + ' · ' + x : x;
        });
        return /^−| [+−] /.test(out) ? '(' + out + ')' : out;
    }
    // ── Pole (C2): punkty przecięcia, która funkcja wyżej, całka z (góra − dół) na każdym kawałku ──
    function ratRoots(c) { // [EN] pierwiastki wymierne wielomianu (współczynniki od wyrazu wolnego); reszta bez pierwiastków albo null
        var den = c.reduce(function (l, x) { return (l * x.d) / gcd(l, x.d); }, 1n), a = c.map(function (x) { return mul(x, R(den)).n; });
        var roots = [], cur = c.slice();
        while (cur.length > 1 && isZero(cur[0])) { roots.push(ZERO); cur.shift(); a.shift(); }
        var divs = function (n) { n = n < 0n ? -n : n; var o = []; if (n > 1000000n) return null; for (var i = 1n; i <= n; i++) if (n % i === 0n) o.push(i); return o; };
        var P = divs(a[0]), Q = divs(a[a.length - 1]);
        if (!P || !Q) return null;
        var at = function (p, x) { return p.reduceRight(function (acc, k) { return add(mul(acc, x), k); }, ZERO); };
        var cands = [];
        P.forEach(function (p) { Q.forEach(function (q) { cands.push(R(p, q), R(-p, q)); }); });
        for (var i = 0; i < cands.length && cur.length > 1; i++) {
            var r = cands[i];
            while (cur.length > 1 && isZero(at(cur, r))) { // [EN] dzielenie przez (x − r) schematem Hornera
                var out = [], acc = ZERO;
                for (var j = cur.length - 1; j >= 1; j--) { acc = add(mul(acc, r), cur[j]); out.unshift(acc); }
                cur = out; roots.push(r);
            }
        }
        // [EN] zostaje stała albo trójmian bez pierwiastków; inaczej pierwiastki niewymierne — tego nie liczymy dokładnie
        if (cur.length === 2 || cur.length > 3) return null;
        if (cur.length === 3 && sub(mul(cur[1], cur[1]), mul(R(4), mul(cur[0], cur[2]))).n >= 0n) return null;
        var seen = {};
        return roots.filter(function (r) { var k = fmt(r); if (seen[k]) return false; seen[k] = 1; return true; }).sort(function (x, y) { return toNum(x) - toNum(y); });
    }
    function area(d) {
        var f = fromAst(K.parse(d.src)), g = fromAst(K.parse(d.g)), v = pickVar(cAdd(f, g), d.v);
        _var = v;
        var h = expandExpr(cSub(f, g)), c = polyCoefs(h, v), steps = [], name = function (e) { return show(e); };
        steps.push({ label: d.under ? 'Pole pod wykresem' : 'Pole między wykresami', akcja: 'p-zadanie', math: d.under ? 'y = ' + name(f) + ',  od ' + d.from + ' do ' + d.to : 'y = ' + name(f) + ',  y = ' + name(g) + (d.from != null ? ',  od ' + d.from + ' do ' + d.to : '') });
        var lo = d.from != null ? boundValue(d.from) : null, hi = d.to != null ? boundValue(d.to) : null;
        if (lo && hi && !(lo.value < hi.value)) throw new NotSupported();
        var pts;
        if (c) {
            var rs = ratRoots(c);
            if (!rs) throw new NotSupported();
            if (!d.under) {
                var eqT = name(f) + ' = ' + name(g) + (d.g === '0' ? '' : '\n' + show(h) + ' = 0');
                line(steps, 'Szukam punktów przecięcia', eqT + '\n' + (rs.length ? rs.map(function (r, i) { return v + (rs.length > 1 ? K.sub_(String(i + 1)) : '') + ' = ' + fmt(r); }).join(', ') : 'brak rozwiązań'), 'pole-miedzy-krzywymi', null, { akcja: 'p-przecięcia' });
            } else if (rs.some(function (r) { return toNum(r) > lo.value && toNum(r) < hi.value; })) {
                line(steps, 'Szukam miejsc zerowych', name(f) + ' = 0\n' + rs.map(function (r) { return v + ' = ' + fmt(r); }).join(', '), 'pole-miedzy-krzywymi', null, { akcja: 'p-zera' });
            }
            pts = rs.map(function (r) { return { text: fmt(r), value: toNum(r), r: r }; });
        } else {
            // [EN] funkcja nie wielomianowa: tylko gdy na całym przedziale nie zmienia znaku (bez dokładnych punktów przecięcia)
            if (!lo || !hi) throw new NotSupported();
            var sg = 0;
            for (var k = 1; k < 200; k++) {
                var y = evalExpr(h, (function (o) { o[v] = lo.value + (hi.value - lo.value) * k / 200; return o; })({}));
                if (!isFinite(y)) throw new NotSupported();
                var sy = y > 1e-12 ? 1 : y < -1e-12 ? -1 : 0;
                if (sy && sg && sy !== sg) throw new NotSupported();
                if (sy) sg = sy;
            }
            pts = [];
        }
        var ratOfB = function (b) { return isNumber(b.e) ? numberOf(b.e) : null; };
        if (lo) pts = [{ text: lo.text, value: lo.value, r: ratOfB(lo) }].concat(pts.filter(function (p) { return p.value > lo.value + 1e-12 && p.value < hi.value - 1e-12; }), [{ text: hi.text, value: hi.value, r: ratOfB(hi) }]);
        if (pts.length < 2) throw new NotSupported();
        var total = ZERO, exact = true, approx = 0, parts = [];
        for (var i = 0; i + 1 < pts.length; i++) {
            var a = pts[i], b = pts[i + 1], mid = (a.value + b.value) / 2, env = {};
            env[v] = mid;
            var up = evalExpr(h, env) >= 0, top = up ? f : g, bot = up ? g : f;
            var diff = expandExpr(cSub(top, bot));
            if (!d.under) {
                // [EN] punkt próbny: środek kawałka; wartości dokładne, gdy się da (rysunek i SymPy czytają „x = …” jako wstawienie)
                var mR = a.r && b.r ? div(add(a.r, b.r), R(2)) : null, at = function (e) { var x = mR && exactAt(e, v, num(mR)); return x ? ' = ' + fmt(x) : ' ≈ ' + fmtNum(evalExpr(e, env)); };
                var put = function (e) { return isNumber(e) || name(e) === v ? '' : '  ' + name(e) + at(e); }; // [EN] y = x: wartość już stoi w „x = …”
                var dTxt = paren(top) + ' − ' + paren(bot);
                line(steps, 'Sprawdzam, która funkcja jest wyżej' + (pts.length > 2 ? ' na [' + a.text + ', ' + b.text + ']' : ''),
                    v + ' = ' + (mR ? fmt(mR) : fmtNum(mid)) + ':' + [put(f), put(g)].filter(Boolean).join(',') + '\n' + name(top) + ' ≥ ' + name(bot) + ', więc całkuję: ' + dTxt + (dTxt === show(diff) ? '' : ' = ' + show(diff)), 'pole-miedzy-krzywymi', null, { akcja: 'p-wyżej' });
            }
            else if (!up) line(steps, 'Wykres jest pod osią na [' + a.text + ', ' + b.text + ']', name(f) + ' ≤ 0, więc całkuję: −(' + name(f) + ') = ' + show(cNeg(f)), 'pole-miedzy-krzywymi', null, { akcja: 'p-pod-osią', par: { f: show(f) } });
            var r = integral(d.under ? (up ? f : cNeg(f)) : diff, v, { from: a.text, to: b.text });
            var inner = r.explain.steps.slice(1, -1).filter(function (st) { return st.label !== 'Sprawdzenie'; });
            line(steps, 'Liczę całkę' + (pts.length > 2 ? ' na [' + a.text + ', ' + b.text + ']' : ''), r.explain.steps[0].math + ' = ' + r.text, 'newton-leibniz', null, { akcja: 'p-całka' });
            nested(inner).forEach(function (st) { steps.push(st); });
            var ex = r.value != null ? exactNum(r.text) : null;
            if (ex) total = add(total, ex); else exact = false;
            approx += r.value;
            parts.push(r.text);
        }
        var out = exact ? fmt(total) : '≈ ' + fmtNum(approx);
        if (parts.length > 1) line(steps, 'Dodaję pola kawałków', parts.join(' + ') + ' = ' + out.replace(/^≈ /, ''), 'pole-miedzy-krzywymi', null, { akcja: 'p-dodaję' });
        steps.push({ label: 'Wynik', math: 'P = ' + out, akcja: 'c-liczba' });
        return K.done('Pole', out, exact ? toNum(total) : approx, steps);
    }
    // ── Rozwiązanie natywne (js/solution-model.js): plan etapów i opis sposobu; układa je planuj() z js/math-steps.js, jak w algebrze ──
    // Sposób rozpoznaje pierwsza akcja na wierzchu rachunku (bez odsuwania stałej). `@` w etapie = kroki wewnątrz większego rachunku.
    /** akcja → [nazwa sposobu, opis, [etap, klucze…]…] */
    var PLANY = {
        '': ['Pochodna stałej', 'Wykres stałej to pozioma linia: nic się nie zmienia, więc pochodna jest zerem.', ['Odczytuję funkcję']],
        'd-wyrazy': ['Wyraz po wyrazie', 'Pochodną sumy liczę po kolei: każdy wyraz osobno, a wyniki zostawiam obok siebie.', ['Liczę pochodną każdego wyrazu']],
        'd-suma': ['Wyraz po wyrazie', 'Pochodną sumy liczę po kolei: każdy składnik ma własny wzór, a wyniki na końcu dodaję.', ['Rozbijam na składniki'], ['Liczę ich pochodne', '@']],
        'd-potęga': ['Wzór na potęgę', 'Wystarczy jeden wzór: wykładnik schodzi przed zmienną, a potęga maleje o 1.', ['Stosuję wzór na potęgę']],
        'd-tablica': ['Tablica pochodnych', 'Ta funkcja ma gotowy wzór w tablicy, więc rachunek jest krótki.', ['Korzystam z tablicy']],
        'd-iloraz': ['Pochodna ilorazu', 'Funkcja jest ułamkiem, więc osobno liczę pochodną licznika i mianownika, a potem wstawiam je do wzoru na iloraz.',
            ['Nazywam licznik i mianownik'], ['Liczę ich pochodne', '@'], ['Wstawiam do wzoru', 'd-iloraz-wzór']],
        'd-iloczyn': ['Pochodna iloczynu', 'Mnożą się dwie funkcje, więc liczę pochodną każdej z nich i łączę je wzorem na iloczyn.',
            ['Nazywam czynniki'], ['Liczę ich pochodne', '@'], ['Wstawiam do wzoru', 'd-iloczyn-wzór']],
        'd-złożona': ['Funkcja złożona', 'Jedna funkcja siedzi w drugiej, więc liczę pochodną z zewnątrz i mnożę ją przez pochodną środka.',
            ['Liczę pochodną z zewnątrz'], ['Liczę pochodną środka', '@'], ['Mnożę obie pochodne', 'd-środek', 'd-razy-stała']],
        'd-przez-e': ['Zapis przez e', 'Zmienna stoi na dole i w wykładniku, więc nie pasuje ani wzór na potęgę, ani na funkcję wykładniczą. Pomaga zapis przez $e$ i logarytm.',
            ['Zapisuję potęgę przez e'], ['Liczę pochodną wykładnika', 'd-złożona', '@'], ['Mnożę obie pochodne', 'd-środek', 'd-razy-stała']],
        'c-stała-sama': ['Całka ze stałej', 'Pod całką stoi sama liczba, więc wystarczy dopisać do niej zmienną.', ['Całkuję stałą']],
        'c-potęga': ['Wzór na potęgę', 'Odwracam wzór na pochodną potęgi: wykładnik rośnie o 1, a potem przez niego dzielę.', ['Stosuję wzór na potęgę']],
        'c-tablica': ['Tablica całek', 'Ta funkcja ma gotowy wzór w tablicy całek, więc rachunek jest krótki.', ['Korzystam z tablicy']],
        'c-suma': ['Wyraz po wyrazie', 'Całkę z sumy rozdzielam na mniejsze całki, bo każdy wyraz osobno ma prosty wzór.', ['Rozdzielam całkę'], ['Całkuję każdy wyraz', '@']],
        'c-tożsamość': ['Wzór na kwadrat', 'Kwadratu tej funkcji nie ma w tablicy, więc najpierw zamieniam go wzorem na wyrażenie, które umiem scałkować.', ['Zamieniam kwadrat'], ['Całkuję każdą część', 'c-każda-część']],
        'c-podstawienie': ['Przez podstawienie', function (p) { return p.stała ? 'W środku funkcji stoi dłuższe wyrażenie, więc zastępuję je literą $' + p.t + '$ i zostaje całka z tablicy.' : 'Pod całką widać wyrażenie i jego pochodną, więc zastępuję je literą $' + p.t + '$ i zostaje prosta całka.'; },
            ['Wybieram podstawienie'], [function (p) { return 'Całkuję po ' + p.t; }, '@'], [function (p) { return 'Wracam do ' + p.v; }, 'c-wracam']],
        'c-części': ['Przez części', function (p) { return p.log ? 'Całki z logarytmu lub funkcji odwrotnej nie odczytam z tablicy, ale jej pochodna jest prosta. Wzór na części zamienia trudną całkę na łatwiejszą.'
            : 'Pod całką mnożą się dwie różne funkcje. Wzór na części zamienia tę całkę na łatwiejszą, z niższą potęgą.'; },
            [function (p) { return 'Wybieram ' + p.U + ' i d' + p.V; }], ['Wstawiam do wzoru', 'c-części-wzór'], ['Liczę pozostałą całkę', '@']],
        'c-cykl-1': ['Dwa razy przez części', 'Po dwóch całkowaniach przez części wraca ta sama całka. Traktuję ją wtedy jak niewiadomą w równaniu.',
            ['Całkuję przez części'], ['Całkuję drugi raz', 'c-cykl-2'], ['Wyliczam całkę z równania', 'c-cykl-równanie']],
        'c-gotowy-wzór': ['Gotowy wzór', 'Najkrótsza droga: odczytuję $a$ i $b$ i wstawiam je do gotowego wzoru. Warto go znać do sprawdzenia rachunku.', ['Wstawiam do wzoru']],
        'c-mianownik': ['Ułamki proste', 'Mianownik rozkłada się na dwa nawiasy, więc zamieniam ułamek na sumę dwóch prostszych. Każdy z nich daje logarytm.',
            ['Rozkładam mianownik'], ['Szukam ułamków prostych', 'c-ułamki'], ['Całkuję ułamki', 'c-logarytmy', '@']],
        'c-dzielę': ['Najpierw dzielenie', 'Licznik ma stopień nie mniejszy niż mianownik, więc najpierw dzielę wielomiany, a potem całkuję prostsze kawałki.',
            ['Dzielę wielomiany'], ['Zajmuję się resztą', 'c-mianownik', 'c-ułamki', 'c-kwadrat', 'c-rozdzielam', 'c-dopełniam', 'c-arctg'], [function (p) { return p.reszta ? 'Całkuję pozostałe wyrazy' : 'Całkuję wielomian'; }, '@']],
        'c-kwadrat': ['Mianownik jest kwadratem', 'Mianownik to kwadrat jednego nawiasu, więc wystarczy wzór na potęgę i ewentualnie logarytm.', ['Zapisuję mianownik jako kwadrat'], ['Całkuję ułamki', 'c-całkuję-kwadrat']],
        'c-arctg': ['Wzór z arcus tangensem', 'Mianownik nigdy nie jest zerem i nie da się go rozłożyć, więc prowadzę całkę do wzoru z arcus tangensem.', ['Dopasowuję mianownik'], ['Korzystam z tablicy', 'c-arctg', 'c-ln-mianownik']],
        'c-wymnażam': ['Najpierw wymnożenie', 'Iloczynu nawiasów nie ma w tablicy, ale po wymnożeniu zostają zwykłe potęgi.', ['Wymnażam nawiasy'], ['Całkuję każdy wyraz', '@']],
        'c-dzielę-wyrazy': ['Najpierw dzielenie', 'W mianowniku stoi jeden wyraz, więc rozbijam ułamek na kilka prostych potęg.', ['Dzielę licznik'], ['Całkuję każdy wyraz', '@']],
        'pole': ['Pole z całki', 'Szukam, między którymi punktami leży obszar, i całkuję różnicę: wyższa funkcja minus niższa.',
            ['Szukam granic obszaru'], ['Sprawdzam, co jest wyżej', 'p-wyżej', 'p-pod-osią'], ['Liczę pole', 'p-całka']],
        'styczna': ['Wzór na styczną', 'Styczna przechodzi przez punkt wykresu i ma tam nachylenie równe pochodnej. Liczę więc wartość funkcji i wartość pochodnej.',
            ['Liczę pochodną'], ['Liczę wartość i nachylenie', 's-wartość'], ['Wstawiam do wzoru stycznej', 's-wzór']]
    };
    PLANY['c-dopełniam'] = PLANY['c-rozdzielam'] = PLANY['c-arctg'];
    // [EN] całka oznaczona: nazwa drogi do funkcji pierwotnej w opisie
    var DROGA = { 'c-podstawienie': ' przez podstawienie', 'c-części': ' całkując przez części', 'c-cykl-1': ' całkując dwa razy przez części', 'c-mianownik': ' rozkładając ułamek na prostsze', 'c-suma': ' całkując wyraz po wyrazie' };
    var WYNIK = ['c-sprawdzenie', 'c-wynik', 'd-wynik', 'c-liczba', 'p-dodaję'];
    /** @param {any[]} steps @param {string} title @param {number} order @param {string} v zmienna zadania @returns {any[]} [nazwa, opis, etapy…] */
    function planFor(steps, title, order, v) {
        var skip = ['d-funkcja', 'd-stała', 'c-zadanie', 'c-stała-przed'];
        var main = steps.filter(function (st) { return !st.sub && st.klucz !== '@' && skip.indexOf(st.akcja) < 0 && WYNIK.indexOf(st.akcja) < 0; })[0] || {};
        var key = main.klucz === 'c-mianownik' ? 'c-mianownik' : PLANY[main.akcja] ? main.akcja : '', par = main.par || {}, base = PLANY[key];
        var txt = function (x) { return typeof x === 'function' ? x(par) : x; };
        if (title === 'Pole') return PLANY.pole;
        if (title === 'Styczna') return PLANY.styczna;
        if (title === 'Całka oznaczona') return ['Funkcja pierwotna i granice', 'Najpierw szukam funkcji pierwotnej' + (DROGA[key] || '') + ', a potem odejmuję jej wartości na końcach przedziału.',
            ['Szukam funkcji pierwotnej'], ['Sprawdzam ją', 'c-sprawdzenie'], ['Wstawiam granice', 'c-granice']];
        var point = title === 'Pochodna w punkcie', put = ['Wstawiam punkt', 'd-punkt'];
        if (order > 1) return ['Pochodna po pochodnej', 'Liczę pochodną, potem pochodną z tego, co wyszło, i tak dalej, aż do szukanego rzędu.', ['Liczę pierwszą pochodną']]
            .concat(order === 2 ? [['Liczę drugą pochodną', '#2']] : point ? [['Liczę kolejne pochodne', '#2']] : [[order === 3 ? 'Liczę drugą pochodną' : 'Liczę kolejne pochodne', '#2'], ['Liczę ostatnią pochodną', '#3', '#n']], point ? [put] : []);
        if (point) return [base[0], 'Najpierw liczę pochodną dla dowolnego $' + v + '$, a dopiero potem wstawiam podaną liczbę.', ['Liczę pochodną'], put];
        return [base[0], txt(base[1])].concat(base.slice(2).map(function (d) { return [txt(d[0])].concat(d.slice(1)); }));
    }
    /** @param {any} res wynik silnika @param {string} raw treść zadania (sposób „Z definicji” czyta ją sam) @param {number} order rząd pochodnej @param {string} v zmienna zadania */
    function nativeSolution(res, raw, order, v) {
        var need = function (g, file) { return (_G && _G[g]) || (typeof require === 'function' && require(file)); };
        var W = need('MATM0_WHY', './step-why.js'), M = need('MATM0_SOLUTION', './solution-model.js'), N = need('MATM0_METHODS', './solve-methods.js');
        if (!W || !W.describe || !M) return undefined;
        var ex = res.explain, many = ex.methods && ex.methods.length ? ex.methods : [{ steps: ex.steps }];
        var sposoby = many.map(function (m, i) {
            var def = planFor(m.steps, ex.title, order, v);
            var body = K.planuj(M, def.slice(2), [{ nazwa: '', kroki: K.nativeItems(m.steps, ex.title, def.slice(2), W) }], 'Odczytuję zadanie', function (kroki) {
                var n = kroki.length, from = n - 1;
                if (ex.title !== 'Całka oznaczona') while (from > 1 && WYNIK.indexOf(kroki[from - 1].akcja) >= 0) from--;
                return { from: from, nazwa: kroki[from].akcja === 'c-sprawdzenie' ? 'Sprawdzam wynik' : 'Zapisuję wynik' };
            });
            var znane = []; // [EN] ta sama przestroga raz na sposób, nie przy każdym kolejnym iloczynie
            (function raz(list) { list.forEach(function (k) {
                var head = k.błąd && k.błąd.split('.')[0];
                if (head && znane.indexOf(head) >= 0) delete k.błąd; else if (head) znane.push(head);
                if (k.zmiana && k.zmiana.jak) raz(k.zmiana.jak);
            }); })(M.flattenVariant(body.elementy));
            return Object.assign({ id: 'rachunek-' + (i + 1), nazwa: m.label || def[0], opis: def[1], rodzaj: /^Całka|^Pole/.test(ex.title) ? 'studia' : 'szkoła', plan: body.plan, elementy: body.elementy, ściąga: [], zapis: [] },
                many.length > 1 && !i ? { polecany: true } : {});
        });
        /** @type {any} */
        var sol = { zadanie: { zapis: String(ex.steps[0].math) }, wynik: { zapis: String(res.text) }, tytuł: ex.title, sposoby: sposoby };
        if (typeof res.value === 'number' && !isNaN(res.value)) sol.przybliżenie = res.value;
        return N && N.mergeNative ? N.mergeNative(sol, { zadanie: raw, tytuł: ex.title }) : sol;
    }

    function exactNum(t) { try { var e = fromAst(K.parse(t)); return isNumber(e) ? numberOf(e) : null; } catch (x) { return null; } }
    function fmtNum(x) { return String(Math.round(x * 1000) / 1000).replace('.', ',').replace('-', '−'); }
    // [EN] d: zadanie z detect(); raw: jego treść. Rozwiązanie natywne liczy się leniwie, dopiero przy otwarciu kroków
    function run(d, raw) {
        var res = solve(d), made = false, sol, v = _var;
        if (res && res.explain && raw) Object.defineProperty(res.explain, 'solution', { configurable: true, get: function () {
            if (!made) { made = true; sol = nativeSolution(res, raw, d.kind === 'd' ? d.order || 1 : 1, v); }
            return sol;
        } });
        return res;
    }
    function solve(d) {
        if (d.kind === 'p') return area(d);
        var e = fromAst(K.parse(d.src));
        var v = pickVar(e, d.v);
        _task = Object.keys(varsIn(e, {}));
        try {
            if (d.kind === 't') return tangent(e, v, d.at);
            return d.kind === 'd' ? derivative(e, v, d) : integral(e, v, d);
        } finally { _task = []; }
    }

    var API = {
        detect: detect, detectAt: detectAt, run: run,
        // [EN] dla js/math-limits.js — te same wyrażenia, pokaz i pochodne (bez zmiany zachowania)
        _core: {
            fromAst: fromAst, show: show, paren: paren, evalExpr: evalExpr, dExpr: dExpr,
            cAdd: cAdd, cSub: cSub, cNeg: cNeg, cMul: cMul, cPow: cPow, cExp: cExp, cFn: cFn,
            num: num, variable: variable, atomExpr: atomExpr, term: term, hasVar: hasVar,
            isNumber: isNumber, numberOf: numberOf, mapExpr: mapExpr, expandExpr: expandExpr,
            polyCoefs: polyCoefs, polyExpr: polyExpr, E_CONST: E_CONST, showAtom: showAtom,
            showInner: showInner, asTerm: asTerm, setVar: function (v) { _var = v; },
            // [EN] dla js/math-ode.js: całka nieoznaczona bez kroków (bez stałej C), sprawdzona pochodną jak w integral()
            integrate: function (e, v) {
                var keep = _var; _var = v; _cyc = null;
                try {
                    var F = integ(e, v, 0, null);
                    if (!sameAsDerivative(F, e, v)) throw new NotSupported();
                    return F;
                } finally { _var = keep; }
            },
            atomsProduct: function (fs) { return [term(ONE, normFactors(fs))]; }
        }
    };
    STEPS.registerCalculus(API);
    if (typeof window !== 'undefined') window.MATM0_CALC = API;
    if (typeof self !== 'undefined') self.MATM0_CALC = API;
    if (typeof module !== 'undefined' && module.exports) module.exports = API;
})();
