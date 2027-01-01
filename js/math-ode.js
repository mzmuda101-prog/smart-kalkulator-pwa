// @ts-check
/* ============================================================
   [PL] Etap C4d — równania różniczkowe zwyczajne (MATM0_ODE).
        Rozpoznaję: rozdzielone zmienne y′ = f(x)·g(y), liniowe 1. rzędu y′ + P(x)·y = Q(x) (czynnik całkujący),
        liniowe 2. rzędu o stałych współczynnikach (równanie charakterystyczne: dwa pierwiastki, podwójny, zespolone)
        i niejednorodne metodą przewidywań (wielomian, e^(αx), sin/cos i ich iloczyny, z rezonansem).
        Warunki początkowe y(x₀) = …, y′(x₀) = … dają rozwiązanie szczególne.
        Zasada „bez sprawdzenia nie pokazujemy”: każde rozwiązanie wstawiam do równania z zapisu użytkownika
        (pochodne liczone niezależnie różnicami skończonymi) i sprawdzam warunki; gdy się nie zgadza — NotSupported.
   [EN] Stage C4d — ordinary differential equations with steps; every answer is substituted back numerically.
   ============================================================ */
(function () {
    'use strict';

    var g = /** @type {any} */ (typeof window !== 'undefined' ? window : (typeof self !== 'undefined' ? self : globalThis));
    var isNode = typeof module !== 'undefined' && module.exports;
    var STEPS = g.MATM0_STEPS || (isNode ? require('./math-steps.js') : null);
    var CALC = g.MATM0_CALC || (isNode ? require('./math-calculus.js') : null);
    var SOL = g.MATM0_SOLUTION || (isNode ? require('./solution-model.js') : null);
    if (!STEPS || !CALC) throw new Error('math-ode: brak MATM0_STEPS / MATM0_CALC');

    var K = STEPS._core, C = CALC._core;
    var R = K.R, ZERO = K.ZERO, ONE = K.ONE, add = K.add, sub = K.sub, mul = K.mul, div = K.div, neg = K.neg;
    var isZero = K.isZero, isInt = K.isInt, eq = K.eq, toNum = K.toNum, fmt = K.fmt, NotSupported = K.NotSupported;
    /** @typedef {{ n: bigint, d: bigint }} Rat */
    /** @typedef {any[]} Ex wyrażenie silnika pochodnych (lista składników) */

    /** @returns {never} */
    function fail() { throw new NotSupported(); }

    // ── Wyrażenia (silnik z math-calculus.js) ──
    var E = C.E_CONST;
    /** @param {Rat} r @returns {Ex} */
    function N(r) { return C.num(r); }
    /** @param {string} n @returns {Ex} */
    function V(n) { return C.variable(n); }
    /** @param {Ex} e */
    function show(e) { return C.show(e); }
    /** @param {Ex} e */
    function isNum(e) { return C.isNumber(e); }
    /** @param {Ex} e @returns {Ex} */
    function expE(e) { return C.cExp(E, e); }
    /** @param {Ex} e @returns {Ex} */
    function inv(e) { return C.cPow(e, R(-1)); }
    /** @param {Ex} a @param {Ex} b @returns {Ex} */
    function over(a, b) { return C.cMul(a, inv(b)); }
    /** podstawienie zmiennej @param {Ex} e @param {string} name @param {Ex} val @returns {Ex} */
    function subst(e, name, val) { return C.mapExpr(e, function (/** @type {any} */ a) { return a.k === 'var' && a.v === name ? val : null; }); }
    /** @param {Ex} b */
    function isEBase(b) { return b.length === 1 && eq(b[0].c, ONE) && b[0].fs.length === 1 && b[0].fs[0].b.k === 'const' && b[0].fs[0].b.v === 'e' && eq(b[0].fs[0].e, ONE); }
    /** wymnożenie nawiasów i jedna potęga e w składniku: x·eˣ/eˣ = x, 3/eˣ = 3·e^(−x) @param {Ex} e @returns {Ex} */
    function tidy(e) {
        var out = /** @type {Ex} */ ([]);
        C.expandExpr(e).forEach(function (/** @type {any} */ t) {
            var expo = /** @type {Ex} */ ([]), rest = /** @type {any[]} */ ([]);
            t.fs.forEach(function (/** @type {any} */ f) {
                if (f.b.k === 'const' && f.b.v === 'e') expo = C.cAdd(expo, N(f.e));
                else if (f.b.k === 'exp' && isEBase(f.b.b)) expo = C.cAdd(expo, C.cMul(N(f.e), f.b.x));
                else rest.push(f);
            });
            var tt = [C.term(t.c, rest)];
            out = C.cAdd(out, expo.length ? C.cMul(tt, expE(expo)) : tt);
        });
        return out;
    }
    /** @param {Ex} e @param {string} v */
    function d(e, v) { return C.dExpr(e, v, null); }
    /** @param {Ex} e @param {string} v */
    function has(e, v) { return C.hasVar(e, v); }
    /** liczba w zapisie z nawiasem, gdy ujemna albo ułamek (do mnożenia) @param {Rat} r */
    function par(r) { var t = fmt(r); return /^[−-]|\//.test(t) ? '(' + t + ')' : t; }
    /** mianownik: nawias, gdy to nie jedna litera albo liczba @param {string} t */
    function den(t) { return /^(?:[a-z][²³⁴]?|\d+)$/.test(t) ? t : '(' + t + ')'; }
    /** nawias, gdy na wierzchu stoi suma (nie w środku nawiasu) @param {string} t */
    function wrap(t) {
        var depth = 0, s = t.replace(/^−/, '');
        for (var i = 0; i < s.length; i++) {
            var ch = s[i];
            if (ch === '(') depth++; else if (ch === ')') depth--;
            else if (!depth && (ch === '+' || ch === '−') && s[i - 1] === ' ') return '(' + t + ')';
        }
        return t;
    }
    /** a + b z dwóch tekstów (b może zaczynać się od minusa) @param {string} a @param {string} b */
    function plus(a, b) { return b[0] === '−' ? a + ' − ' + b.slice(1) : a + ' + ' + b; }
    /** √r = k·√m (m bez kwadratów) @param {Rat} r @returns {Ex} */
    function sqrtR(r) {
        var p = r.n * r.d, k = 1n, f = 2n;
        while (f * f <= p && f < 10000n) { while (p % (f * f) === 0n) { p /= f * f; k *= f; } f++; }
        var kk = div(R(k), R(r.d));
        return p === 1n ? N(kk) : C.cMul(N(kk), C.cPow(N(R(p)), R(1, 2)));
    }
    /** kolejność jak w szkole: (C₁ + C₂x) @param {string} t */
    function pretty(t) { return t.replace(/\(C₂(\S*) \+ C₁\)/g, '(C₁ + C₂$1)').replace(/(^|[^A-Za-z])C(?=[a-z(√])/g, '$1C · '); } // [EN] Cx → C · x (rysunek czyta „Cx” jako słowo)
    /** k·x jako tekst: 2x, −x, x/2 @param {Rat} k @param {string} x */
    function kx(k, x) {
        if (eq(k, ONE)) return x;
        if (eq(k, neg(ONE))) return '−' + x;
        return show(C.cMul(N(k), V(x)));
    }

    // ── Liczby: sprawdzenie niezależnym torem (wartości z zapisu użytkownika, pochodne różnicami skończonymi) ──
    var SAMPLES = [0.37, 0.81, 1.23, 1.71, -0.43, -0.97, -1.52, 0.11];
    /** @param {(x: number) => number} f @param {number} x */
    function d1(f, x) { var h = 1e-3; return (8 * (f(x + h) - f(x - h)) - (f(x + 2 * h) - f(x - 2 * h))) / (12 * h); }
    /** @param {(x: number) => number} f @param {number} x */
    function d2(f, x) { var h = 1e-2; return (-f(x + 2 * h) + 16 * f(x + h) - 30 * f(x) + 16 * f(x - h) - f(x - 2 * h)) / (12 * h * h); }
    /**
     * rozwiązanie spełnia równanie w punktach próbnych (dla kilku wartości stałych)
     * @param {any} task @param {Ex} Y @param {string[]} consts
     */
    function satisfies(task, Y, consts) {
        // [EN] pochodne symbolicznie (dokładnie także przy y″ + 100y = 0); różnice skończone tylko jako zgrubny bezpiecznik silnika pochodnych,
        //      z tolerancją skalowaną do wielkości y, y′, y″ (błąd różnicowy rośnie jak ω⁶·h⁴)
        var Y1 = d(Y, task.x), Y2 = d(Y1, task.x);
        var sets = [[0.7, -1.3], [-0.45, 0.9]];
        for (var si = 0; si < sets.length; si++) {
            /** @type {Record<string, number>} */
            var env0 = {};
            consts.forEach(function (c, i) { env0[c] = sets[si][i]; });
            /** @param {number} x */
            var at = function (/** @type {Ex} */ e, /** @type {number} */ x) { var o = Object.assign({}, env0); o[task.x] = x; return C.evalExpr(e, o); };
            /** @param {number} x */
            var f = function (x) { return at(Y, x); };
            var good = 0;
            for (var i = 0; i < SAMPLES.length; i++) {
                var x = SAMPLES[i], y = f(x), y1 = at(Y1, x), y2 = at(Y2, x);
                if (![y, y1, y2].every(isFinite) || Math.abs(y) > 1e6) continue;
                var big = Math.abs(y) + Math.abs(y1) + Math.abs(y2);
                if (Math.abs(d1(f, x) - y1) > 1e-4 * (1 + big) || Math.abs(d2(f, x) - y2) > 1e-3 * (1 + big)) continue; // [EN] blisko bieguna różnice zawodzą: punkt odpada, a za mało punktów = odmowa
                /** @type {Record<string, number>} */
                var o = { y: y, v: y1, w: y2 };
                o[task.x] = x;
                var L = K.evalNum(task.lhs, o), P = K.evalNum(task.rhs, o);
                if (!isFinite(L) || !isFinite(P)) continue;
                if (Math.abs(L - P) > 1e-6 * (1 + Math.abs(L) + Math.abs(P) + Math.abs(y) + Math.abs(y1) + Math.abs(y2))) return false;
                good++;
            }
            if (good < 4) return false;
            if (!consts.length) break;
        }
        return true;
    }
    /** warunki początkowe @param {any} task @param {Ex} Y */
    function meetsConds(task, Y) {
        return task.conds.every(function (/** @type {any} */ c) {
            /** @param {number} x */
            var f = function (x) { var o = {}; o[task.x] = x; return C.evalExpr(Y, o); };
            var o1 = {}; o1[task.x] = c.x0;
            var got = c.k === 0 ? f(c.x0) : C.evalExpr(d(Y, task.x), o1), want = toNum(c.val);
            return isFinite(got) && Math.abs(got - want) <= (c.k === 0 ? 1e-9 : 1e-6) * (1 + Math.abs(want));
        });
    }

    // ── Wejście ──
    /** @param {string} raw */
    function detect(raw) {
        var s = String(raw || '').replace(/[’`´]/g, "'").replace(/‴/g, "'''").replace(/″/g, "''").replace(/′/g, "'").replace(/\s+/g, ' ').trim();
        // zapis Leibniza: d²y/dx² = y″, dy/dx = y′ (ułamek z klawiatury wzorów: (dy)/(dx)); mianownik mówi, jaka jest zmienna
        var by = '';
        // [EN] „2dy/dx”: przed d może stać cyfra, byle nie litera; nawias wokół całego ułamka, (dy/dx), zostaje
        /** @param {string} prime */
        var leibniz = function (prime) {
            return function (/** @type {string} */ all, /** @type {string} */ pre, /** @type {string} */ o1, /** @type {string} */ c1, /** @type {string} */ o2, /** @type {string} */ v, /** @type {string} */ c2) {
                if (c1 && !o1 || o2 && !c2) return all;
                by += v;
                return pre + (o1 && !c1 ? '(' : '') + prime + (c2 && !o2 ? ')' : '');
            };
        };
        s = s.replace(/(^|[^a-zA-Z(]|(?=\())(\(\s*)?d\s*(?:\^?\s*2|²)\s*y\s*(\)\s*)?\/\s*(\(\s*)?d\s*([xt])\s*(?:\^?\s*2|²)(\s*\))?/g, leibniz("y''"))
            .replace(/(^|[^a-zA-Z(]|(?=\())(\(\s*)?d\s*y\s*(\)\s*)?\/\s*(\(\s*)?d\s*([xt])\b(\s*\))?/g, leibniz("y'"));
        if (!s || s.length > K.MAX_INPUT || !/y\s*'/.test(s) || !/=/.test(s) || /x.*t|t.*x/.test(by)) return null;
        s = s.replace(/^(?:rozwiąż|rozwiaz|solve)\s+/i, '').replace(/^(?:równanie|rownanie)(?:\s+(?:różniczkowe|rozniczkowe))?\s*:?\s*/i, '');
        s = s.replace(/y\s*('*)\s*\(\s*([xt])\s*\)/g, 'y$1'); // [EN] y(x), y′(x) w równaniu = y, y′
        var parts = s.split(/\s*(?:[;,]|\s(?:dla|gdy|przy|oraz|i)\s)\s*(?=y\s*'*\s*\()/);
        var eqn = parts[0].trim();
        if (eqn.split('=').length !== 2 || !/y\s*'/.test(eqn) || /[<>≤≥]/.test(eqn)) return null;
        // [EN] tylko równanie na y(x): poza nazwami funkcji wolno x, t, y, e — „my' = 2”, „city' = 3”, „d/dx y^2 = 2yy'” to nie nasze
        var letters = eqn.replace(/\b(?:arcsin|arccos|arctg|arctan|arcctg|sinh|cosh|tanh|sin|cos|tg|tan|ctg|cot|ln|log|exp|sqrt|pi)\b/g, ' ').replace(/[^a-ząćęłńóśźż]/gi, '');
        if (/[^xtye]/i.test(letters) || /[A-Z]/.test(letters)) return null;
        if (!/y\s*'''/.test(eqn)) try { K.parse(eqn.replace(/y\s*''/g, '(w)').replace(/y\s*'/g, '(v)').replace('=', '-(') + ')'); } catch (_e) { return null; }
        var conds = [];
        for (var i = 1; i < parts.length; i++) {
            var m = /^y\s*('*)\s*\(\s*([^()]+?)\s*\)\s*=\s*(.+?)\s*[.;,]?$/.exec(parts[i].trim());
            if (!m) return null;
            conds.push({ k: m[1].length, at: m[2], val: m[3] });
        }
        return { mode: 'ode', eq: eqn, conds: conds, by: by[0] || '' };
    }

    /** @param {string} t */
    function exactNum(t) {
        try { var e = C.fromAst(K.parse(t.replace(/,/g, '.'))); return isNum(e) ? C.numberOf(e) : null; } catch (_e) { return null; }
    }
    /** @param {{ eq: string, conds: { k: number, at: string, val: string }[], by?: string }} t */
    function run(t) {
        var sides = t.eq.split('=');
        /** @param {string} x */
        var mark = function (x) { return x.replace(/y\s*''/g, '(w)').replace(/y\s*'/g, '(v)'); };
        if (/y\s*'''/.test(t.eq)) fail();
        var lhs = K.parse(mark(sides[0])), rhs = K.parse(mark(sides[1]));
        // [EN] litery z zapisu: tylko y i jedna zmienna niezależna (x albo t); v, w to nasze znaczniki pochodnych
        var plain = sides.map(function (x) { return x.replace(/y\s*'+/g, '(1)'); }).join('-(') + ')';
        var vars = varsOf(K.parse(plain), []);
        var X = t.by ? t.by : vars.indexOf('t') >= 0 && vars.indexOf('x') < 0 ? 't' : 'x';
        if (vars.some(function (v) { return v !== 'y' && v !== X; })) fail();
        var conds = t.conds.map(function (c) {
            var x0 = exactNum(c.at), val = exactNum(c.val);
            if (!x0 || !val || c.k > 1) fail();
            return { k: c.k, x0: toNum(x0), x0R: x0, val: val };
        });
        var F = C.cSub(C.fromAst(lhs), C.fromAst(rhs));
        var order = has(F, 'w') ? 2 : has(F, 'v') ? 1 : fail();
        if (conds.length && conds.length !== order) fail();
        C.setVar(X);
        var task = { x: X, lhs: lhs, rhs: rhs, F: F, order: order, conds: conds,
            eqText: t.eq.replace(/''/g, '″').replace(/'/g, '′').replace(/\s*=\s*/, ' = ').replace(/\s*\*\s*/g, ' · ').replace(/ - /g, ' − ') };
        if (task.eqText.indexOf(' = ') < 0) task.eqText = task.eqText.replace('=', ' = ');
        // warunki zostają widoczne w zadaniu i w pierwszym kroku; eqText to samo równanie (czyta je też bramka SymPy)
        var ct = conds.map(function (c) { return 'y' + (c.k ? '′' : '') + '(' + fmt(c.x0R) + ') = ' + fmt(c.val); }).join(', ');
        task.fullText = task.eqText + (ct && ', ' + ct);
        task.stepText = task.eqText + (ct && (conds.length > 1 ? '\nz warunkami ' : '\nz warunkiem ') + ct);
        var res = order === 2 ? secondOrder(task) : firstOrder(task);
        if (!res) fail();
        return res;
    }
    /** @param {any} a @param {string[]} out @returns {string[]} */
    function varsOf(a, out) {
        if (!a || typeof a !== 'object') return out;
        if (a.k === 'var' && out.indexOf(a.v) < 0) out.push(a.v);
        varsOf(a.a, out); varsOf(a.b, out);
        return out;
    }

    // ── Kroki i wynik (ten sam kształt co szeregi: sposób z nowego modelu + lista kroków) ──
    /** @param {string} id @param {string} nazwa @param {string[]} plan @param {any[]} steps @param {string} out */
    function method(id, nazwa, plan, steps, out) {
        var b = SOL.createBuilder();
        out = pretty(out);
        steps.forEach(function (st) {
            st.zapis = pretty(st.zapis);
            b.krok(st.stmt ? { etap: st.etap, co: st.co, po: { zapis: st.zapis }, relacja: ':', stwierdzenie: true, dlaczego: '' }
                : { etap: st.etap, co: st.co, po: { zapis: st.zapis }, relacja: ':', reguła: st.rule, dlaczego: st.why || '' });
        });
        b.krok({ etap: plan.length - 1, co: 'Wynik', po: { zapis: out }, relacja: ':', stwierdzenie: true, dlaczego: '' });
        b.wynik({ zapis: out });
        /** @type {any} */
        var sp = { id: id, nazwa: nazwa, opis: '', rodzaj: 'studia', plan: plan, elementy: b.gotowe().elementy, ściąga: [], zapis: [], polecany: true };
        return sp;
    }
    /** @param {any} task @param {any} sp @param {string} out @param {{ lhs: string, rhs: string }} sol */
    function finish(task, sp, out, sol) {
        out = pretty(out); sol = { lhs: pretty(sol.lhs), rhs: pretty(sol.rhs) };
        var title = 'Równanie różniczkowe';
        /** @type {any} */
        var solution = { zadanie: { zapis: task.fullText }, wynik: { zapis: out }, tytuł: title, sposoby: [sp] };
        var steps = SOL.flattenVariant(sp.elementy).map(function (/** @type {any} */ k) {
            /** @type {any} */
            var st = { label: k.co, math: k.po && k.po.zapis != null ? k.po.zapis : '' };
            if (k.reguła) st.formula = { id: k.reguła };
            return st;
        });
        // [EN] ode: dane dla bramki SymPy (scripts/steps-check: checkodesol) — równanie ze znacznikami p = y′, q = y″
        var ode = { v: task.x, eq: task.eqText.replace(/y″/g, '(q)').replace(/y′/g, '(p)'), sol: sol, order: task.order,
            conds: task.conds.map(function (/** @type {any} */ c) { return { k: c.k, at: fmt(c.x0R), val: fmt(c.val) }; }) };
        return { kind: 'steps', text: out, value: null, explain: { title: title, steps: steps, solution: solution, ode: ode } };
    }
    /** krok sprawdzenia: pochodne rozwiązania i podstawienie (zapis symboliczny, gdy się upraszcza) @param {any} task @param {Ex} Y @param {Ex[]} coef [a0, a1, a2] @param {Ex} rhs */
    function checkStep(task, Y, coef, rhs) {
        var X = task.x, Y1 = tidy(d(Y, X)), lines = ['y′ = ' + show(Y1)], sum = C.cMul(coef[0], Y);
        sum = C.cAdd(sum, C.cMul(coef[1], Y1));
        if (task.order === 2) {
            var Y2 = tidy(d(Y1, X));
            lines.push('y″ = ' + show(Y2));
            sum = C.cAdd(sum, C.cMul(coef[2], Y2));
        }
        var L = lhsText(coef, task.order), got = tidy(sum);
        if (show(got) === show(tidy(rhs))) {
            var last = L + ' = ' + show(got);
            if (lines[lines.length - 1] !== last) lines.push(last); // y′ = cos(x) stoi już wyżej
        }
        else lines.push('w punktach ' + X + ' = 0,37; 0,81; 1,23 lewa strona równa się prawej');
        return { etap: 2, co: 'Sprawdzam, wstawiając do równania', zapis: lines.join('\n'), rule: 'rr-sprawdzenie' };
    }
    /** a₂y″ + a₁y′ + a₀y jako tekst @param {Ex[]} coef @param {number} order */
    function lhsText(coef, order) {
        var names = ['y', 'y′', 'y″'], out = '';
        for (var k = order; k >= 0; k--) {
            var c = coef[k], body, negC;
            if (!c.length) continue;
            if (isNum(c)) {
                var r = C.numberOf(c), a = r.n < 0n ? neg(r) : r;
                negC = r.n < 0n;
                body = (eq(a, ONE) ? '' : a.d !== 1n ? '(' + fmt(a) + ')' : fmt(a)) + names[k];
            } else {
                var t = show(c);
                negC = t[0] === '−' && wrap(t) === t;
                body = wrap(negC ? t.slice(1) : t) + ' · ' + names[k];
            }
            out += out ? (negC ? ' − ' : ' + ') + body : (negC ? '−' : '') + body;
        }
        return out;
    }

    // ── Rząd 1 ──
    /** @param {any} task */
    function firstOrder(task) {
        var F = task.F, X = task.x;
        var a1 = d(F, 'v');
        if (has(a1, 'v') || !a1.length) fail();
        var rest = C.cSub(F, C.cMul(a1, V('v')));
        var Rh = tidy(C.cNeg(over(rest, a1))); // [EN] y′ = R(x, y)
        if (has(Rh, 'v')) fail();
        var sep = separate(Rh, X);
        var a0 = d(F, 'y'), q0 = C.cSub(rest, C.cMul(a0, V('y')));
        var lin = !has(a0, 'y') && !has(a1, 'y') && !has(q0, 'y');
        // [EN] y′ = 4 − 2y da się rozdzielić, ale czynnik całkujący daje postać jawną; rozdzielam iloczyny i równania nieliniowe
        if (sep && (!lin || Rh.length === 1 || !has(Rh, 'y'))) return separable(task, sep);
        if (!lin) fail();
        return linear1(task, tidy(over(a0, a1)), tidy(C.cNeg(over(q0, a1))), a0, a1);
    }
    /** R(x, y) = f(x) · g(y) albo null @param {Ex} Rh @param {string} X */
    function separate(Rh, X) {
        if (!has(Rh, 'y')) return { f: Rh, g: N(ONE) };
        if (!has(Rh, X)) return { f: N(ONE), g: Rh };
        if (Rh.length !== 1) return null; // shortcut: suma typu x·y + x nie jest rozkładana na czynniki — wtedy liniowe albo „nie rozwiążę”
        var t = Rh[0], fx = /** @type {any[]} */ ([]), gy = /** @type {any[]} */ ([]);
        for (var i = 0; i < t.fs.length; i++) {
            var at = [C.term(ONE, [t.fs[i]])], hx = has(at, X), hy = has(at, 'y');
            if (hx && hy) return null;
            (hy ? gy : fx).push(t.fs[i]);
        }
        return { f: [C.term(t.c, fx)], g: [C.term(ONE, gy)] };
    }

    /** @param {any} task @param {{ f: Ex, g: Ex }} sep */
    function separable(task, sep) {
        var X = task.x, f = sep.f, gy = sep.g, steps = [];
        var Gy = C.integrate(inv(gy), 'y');
        var Fx = C.integrate(f, X);
        C.setVar(X);
        var gT = show(gy), fT = show(f), pure = isNum(gy) && eq(C.numberOf(gy), ONE);
        steps.push({ etap: 0, co: 'Równanie', zapis: task.stepText, stmt: true });
        var ig = show(inv(gy)), dyT = pure ? 'dy' : /^1\//.test(ig) ? 'dy/' + den(ig.slice(2).replace(/^\((.*)\)$/, '$1')) : wrap(ig) + ' dy';
        steps.push({ etap: 0, co: pure ? 'Zapisuję y′ jako dy/dx' : 'Rozdzielam zmienne', rule: 'rr-rozdzielone',
            zapis: 'dy/d' + X + ' = ' + show(C.cMul(f, gy)) + '\n' + dyT + ' = ' + (fT === '1' ? '' : wrap(fT) + ' ') + 'd' + X,
            why: pure ? 'Prawa strona zależy tylko od $' + X + '$, więc wystarczy ją scałkować.' : 'Wszystko z $y$ przenoszę na lewą stronę do $dy$, a wszystko z $' + X + '$ na prawą do $d' + X + '$.' });
        steps.push({ etap: 1, co: 'Całkuję obie strony', rule: 'rr-rozdzielone',
            zapis: '∫ ' + (pure ? '' : wrap(show(inv(gy))) + ' ') + 'dy = ∫ ' + wrap(fT) + ' d' + X + '\n' + show(Gy) + ' = ' + show(C.cAdd(Fx, V('C'))),
            why: 'Obie strony są różniczkami, więc całkuję każdą po jej zmiennej; stałe całkowania łączę w jedno $C$.' });
        // [EN] postać jawna, gdy G jest c·ln|y|, c·y, c/y, c·arctg(y); inaczej rozwiązanie uwikłane
        var form = explicitForm(Gy);
        var Y = null, out, solSides, consts = ['C'];
        if (form) {
            var c = form.c, Fc = tidy(C.cMul(Fx, N(div(ONE, c))));
            var Cv = V('C');
            if (form.kind === 'ln') {
                var pl = powOfLn(Fc);
                Y = C.cMul(Cv, pl ? pl.e : expE(Fc));
                steps.push({ etap: 1, co: 'Wyznaczam y', rule: 'rr-rozdzielone',
                    zapis: (eq(c, ONE) ? '' : 'ln|y| = ' + show(C.cAdd(Fc, Cv)) + '\n') + '|y| = e^(' + show(C.cAdd(Fc, Cv)) + ') = e^C · ' + (pl ? pl.t : show(expE(Fc))) + '\ny = ' + show(Y),
                    why: 'Odwracam logarytm; liczba $\\pm e^{C}$ to znów dowolna stała, a $C=0$ daje też rozwiązanie $y=0$.' });
            } else {
                var inner = C.cAdd(Fc, Cv);
                Y = form.kind === 'lin' ? inner : form.kind === 'rec' ? C.cMul(N(c), inv(C.cAdd(Fx, Cv))) : C.cFn('tan', inner);
                if (form.kind !== 'lin' || !eq(c, ONE)) steps.push({ etap: 1, co: 'Wyznaczam y', rule: 'rr-rozdzielone', zapis: 'y = ' + show(Y),
                    why: form.kind === 'tan' ? 'Odwracam arcus tangens funkcją tangens.' : form.kind === 'rec' ? 'Odwracam ułamek: $y$ to odwrotność prawej strony.' : 'Dzielę przez współczynnik przy $y$.' });
            }
        }
        if (task.conds.length) {
            if (!Y) fail(); // shortcut: warunek początkowy tylko przy postaci jawnej
            var c0 = task.conds[0];
            if (c0.k !== 0) fail();
            var A = subst(Y, 'C', []), B = d(Y, 'C');
            var Cval;
            if (!has(B, 'C') && show(subst(B, 'C', [])) === show(B)) { // [EN] Y = A + C·B
                Cval = tidy(over(C.cSub(N(c0.val), subst(A, X, N(c0.x0R))), subst(B, X, N(c0.x0R))));
            } else { // [EN] G(y₀) = F(x₀)/c + C
                Cval = tidy(C.cSub(C.cMul(subst(Gy, 'y', N(c0.val)), N(div(ONE, /** @type {any} */ (form).c))), C.cMul(subst(Fx, X, N(c0.x0R)), N(div(ONE, /** @type {any} */ (form).c)))));
            }
            if (has(Cval, X) || has(Cval, 'y')) fail();
            var Ys = tidy(subst(Y, 'C', Cval));
            if (form && form.kind !== 'ln' && form.kind !== 'lin') Ys = subst(Y, 'C', Cval);
            var x0T = fmt(c0.x0R);
            steps.push({ etap: 2, co: 'Wyznaczam stałą z warunku początkowego', rule: 'rr-warunki-poczatkowe',
                zapis: 'y(' + x0T + ') = ' + show(subst(Y, X, N(c0.x0R))) + ' = ' + fmt(c0.val) + '\nC = ' + show(Cval),
                why: 'Wstawiam $' + X + '=' + texR(c0.x0R) + '$ do rozwiązania ogólnego i dobieram $C$ tak, aby wyszło $' + texR(c0.val) + '$.' });
            if (!satisfies(task, Ys, []) || !meetsConds(task, Ys)) fail();
            steps.push(checkStep(task, Ys, coefsOf(task), rhsOf(task)));
            out = 'y = ' + show(Ys);
            solSides = { lhs: 'y', rhs: show(Ys) };
        } else if (Y) {
            if (!satisfies(task, Y, consts)) fail();
            steps.push(checkStep(task, Y, coefsOf(task), rhsOf(task)));
            out = 'y = ' + show(Y);
            solSides = { lhs: 'y', rhs: show(Y) };
        } else { // [EN] uwikłane: sprawdzam G′(y)·g(y) = 1 i F′ = f (całki z math-calculus już są sprawdzone pochodną)
            out = show(Gy) + ' = ' + show(C.cAdd(Fx, V('C')));
            steps.push({ etap: 2, co: 'Zostawiam rozwiązanie w postaci uwikłanej', rule: 'rr-rozdzielone', zapis: out,
                why: 'Z tej równości nie da się prosto wyliczyć $y$, więc rozwiązanie zostaje jako związek między $y$ a $' + X + '$.' });
            solSides = { lhs: show(Gy), rhs: show(C.cAdd(Fx, V('C'))) };
        }
        var sp = method('rr-rozdzielone', 'Rozdzielenie zmiennych', ['Równanie', 'Całkowanie', 'Rozwiązanie'], steps, out);
        return finish(task, sp, out, solSides);
    }
    /** @param {Rat} r */
    function texR(r) { return fmt(r).replace(/−/g, '-').replace(/^(-?)(\d+)\/(\d+)$/, '$1\\frac{$2}{$3}'); }
    /** współczynniki a₀, a₁, a₂ i prawa strona — do kroku sprawdzenia (tylko równania liniowe; inaczej null) @param {any} task */
    function coefsOf(task) {
        var F = task.F, a = [d(F, 'y'), d(F, 'v'), d(F, 'w')];
        return a.map(function (x) { return x; });
    }
    /** @param {any} task */
    function rhsOf(task) {
        var F = task.F, rest = C.cSub(C.cSub(C.cSub(F, C.cMul(d(F, 'w'), V('w'))), C.cMul(d(F, 'v'), V('v'))), C.cMul(d(F, 'y'), V('y')));
        return C.cNeg(rest);
    }
    /** e^(c·ln|u|) = |u|^c przy całkowitym c: { e: u^c (znak wchodzi do stałej), t: tekst |u|^c } albo null @param {Ex} F */
    function powOfLn(F) {
        if (F.length !== 1 || F[0].fs.length !== 1) return null;
        var f = F[0].fs[0], c = F[0].c;
        if (f.b.k !== 'fn' || f.b.f !== 'lnabs' || !eq(f.e, ONE) || !isInt(c)) return null;
        return { e: C.cPow(f.b.a, c), t: '|' + show(f.b.a) + '|' + (eq(c, ONE) ? '' : '^' + par(c)) };
    }
    /** G(y) = c·ln|y| | c·y | c/y | c·arctg(y) @param {Ex} Gy */
    function explicitForm(Gy) {
        if (Gy.length !== 1 || Gy[0].fs.length !== 1) return null;
        var t = Gy[0], f = t.fs[0], isY = function (/** @type {Ex} */ a) { return a.length === 1 && eq(a[0].c, ONE) && a[0].fs.length === 1 && a[0].fs[0].b.k === 'var' && a[0].fs[0].b.v === 'y' && eq(a[0].fs[0].e, ONE); };
        if (f.b.k === 'fn' && (f.b.f === 'lnabs' || f.b.f === 'ln') && eq(f.e, ONE) && isY(f.b.a)) return { kind: 'ln', c: t.c };
        if (f.b.k === 'fn' && f.b.f === 'atan' && eq(f.e, ONE) && isY(f.b.a)) return { kind: 'tan', c: t.c };
        if (f.b.k === 'var' && f.b.v === 'y' && eq(f.e, ONE)) return { kind: 'lin', c: t.c };
        if (f.b.k === 'var' && f.b.v === 'y' && eq(f.e, neg(ONE))) return { kind: 'rec', c: t.c }; // [EN] c/y = F + C → y = c/(F + C)
        return null;
    }

    /** y′ + P(x)·y = Q(x) @param {any} task @param {Ex} P @param {Ex} Q @param {Ex} a0 @param {Ex} a1 */
    function linear1(task, P, Q, a0, a1) {
        var X = task.x, steps = [];
        steps.push({ etap: 0, co: 'Równanie', zapis: task.stepText, stmt: true });
        var normal = isNum(a1) && eq(C.numberOf(a1), ONE);
        steps.push({ etap: 0, co: 'Zapisuję postać y′ + P(x)y = Q(x)', rule: 'rr-liniowe-1',
            zapis: (normal ? '' : 'dzielę przez ' + show(a1) + ':\n') + lhsText([P, N(ONE)], 1) + ' = ' + show(Q) + '\nP(' + X + ') = ' + show(P) + ',  Q(' + X + ') = ' + show(Q),
            why: 'Równanie jest liniowe względem $y$ i $y′$, więc sprowadzam je do postaci ze współczynnikiem $1$ przy $y′$.' });
        void a0;
        var Pint = C.integrate(P, X);
        C.setVar(X);
        // [EN] μ = e^(∫P); e^(c·ln|u|) = |u|^c — przy całkowitym c wartość bezwzględna nie zmienia rozwiązania
        var mu, absT = '', pm = powOfLn(Pint);
        if (pm) {
            mu = pm.e;
            absT = ' = ' + pm.t + '\nznak wchodzi do stałej C, więc biorę μ = ' + show(mu);
        } else mu = tidy(expE(Pint));
        steps.push({ etap: 1, co: 'Liczę czynnik całkujący', rule: 'rr-czynnik-calkujacy',
            zapis: '∫ ' + wrap(show(P)) + ' d' + X + ' = ' + show(Pint) + '\nμ = ' + show(expE(Pint)) + (absT || (show(expE(Pint)) === show(mu) ? '' : ' = ' + show(mu))),
            why: 'Mnożnik $\\mu=e^{\\int P\\,d' + X + '}$ zamienia lewą stronę w pochodną iloczynu $\\mu y$.' });
        var muQ = tidy(C.cMul(mu, Q));
        steps.push({ etap: 1, co: 'Mnożę równanie przez μ', rule: 'rr-czynnik-calkujacy',
            zapis: '(' + show(mu) + ' · y)′ = ' + show(muQ),
            why: 'Po pomnożeniu lewa strona to dokładnie pochodna iloczynu $\\mu\\cdot y$ (wzór na pochodną iloczynu).' });
        var I = muQ.length ? C.integrate(muQ, X) : [];
        C.setVar(X);
        steps.push({ etap: 1, co: 'Całkuję obie strony', rule: 'rr-czynnik-calkujacy',
            zapis: show(mu) + ' · y = ' + (muQ.length ? '∫ ' + wrap(show(muQ)) + ' d' + X + ' = ' : '') + show(C.cAdd(I, V('C'))),
            why: 'Całka z pochodnej to sama funkcja, a po prawej dochodzi stała całkowania $C$.' });
        var A = tidy(over(I, mu)), B = tidy(inv(mu)), Y = C.cAdd(A, C.cMul(V('C'), B));
        steps.push({ etap: 2, co: 'Dzielę przez μ', rule: 'rr-czynnik-calkujacy',
            zapis: 'y = ' + wrap(show(C.cAdd(I, V('C')))) + '/' + wrap(show(mu)) + ' = ' + show(Y),
            why: 'Dzielę obie strony przez $\\mu$, żeby zostało samo $y$.' });
        var out, sol;
        if (task.conds.length) {
            var c0 = task.conds[0];
            if (c0.k !== 0) fail();
            var Bx = subst(B, X, N(c0.x0R)), Ax = subst(A, X, N(c0.x0R));
            var Cval = tidy(over(C.cSub(N(c0.val), Ax), Bx));
            if (has(Cval, X)) fail();
            var Ys = tidy(C.cAdd(A, C.cMul(Cval, B)));
            steps.push({ etap: 2, co: 'Wyznaczam stałą z warunku początkowego', rule: 'rr-warunki-poczatkowe',
                zapis: 'y(' + fmt(c0.x0R) + ') = ' + show(tidy(C.cAdd(Ax, C.cMul(V('C'), Bx)))) + ' = ' + fmt(c0.val) + '\nC = ' + show(Cval),
                why: 'Wstawiam $' + X + '=' + texR(c0.x0R) + '$ do rozwiązania ogólnego i dobieram $C$ tak, aby wyszło $' + texR(c0.val) + '$.' });
            if (!satisfies(task, Ys, []) || !meetsConds(task, Ys)) fail();
            steps.push(checkStep(task, Ys, [P, N(ONE), []], Q));
            out = 'y = ' + show(Ys); sol = { lhs: 'y', rhs: show(Ys) };
        } else {
            if (!satisfies(task, Y, ['C'])) fail();
            steps.push(checkStep(task, Y, [P, N(ONE), []], Q));
            out = 'y = ' + show(Y); sol = { lhs: 'y', rhs: show(Y) };
        }
        var sp = method('rr-czynnik-calkujacy', 'Czynnik całkujący', ['Postać liniowa', 'Czynnik całkujący', 'Rozwiązanie'], steps, out);
        return finish(task, sp, out, sol);
    }

    // ── Rząd 2, stałe współczynniki ──
    var C1 = 'C₁', C2 = 'C₂';
    /** @param {any} task */
    function secondOrder(task) {
        var F = task.F, X = task.x;
        var a2 = d(F, 'w'), a1 = d(F, 'v'), a0 = d(F, 'y');
        if (![a2, a1, a0].every(isNum) || !a2.length) fail(); // shortcut: współczynniki zależne od x (Euler, Bessel) — „nie rozwiążę”
        var rest = C.cSub(C.cSub(C.cSub(F, C.cMul(a2, V('w'))), C.cMul(a1, V('v'))), C.cMul(a0, V('y')));
        if (has(rest, 'y') || has(rest, 'v') || has(rest, 'w')) fail();
        var A2 = C.numberOf(a2), a = div(C.numberOf(a1), A2), b = div(C.numberOf(a0), A2);
        var gx = tidy(C.cNeg(over(rest, a2))); // [EN] y″ + a·y′ + b·y = g(x)
        var steps = [];
        steps.push({ etap: 0, co: 'Równanie', zapis: task.stepText, stmt: true });
        var normT = lhsText([N(b), N(a), N(ONE)], 2) + ' = ' + show(gx);
        if (!eq(A2, ONE)) steps.push({ etap: 0, co: 'Dzielę przez współczynnik przy y″', rule: 'rr-charakterystyczne', zapis: normT,
            why: 'Przy $y″$ ma stać $1$, wtedy współczynniki wchodzą wprost do równania charakterystycznego.' });
        /** @type {any} */ var h = null;
        var Y = /** @type {Ex} */ ([]), yp = /** @type {Ex} */ ([]), twice = isZero(a) && isZero(b) ? integrateTwice(gx, X) : null;
        if (twice) { // y″ = g(x): bez równania charakterystycznego, wystarczy dwa razy scałkować
            h = { yo: C.cAdd(C.cMul(V(C1), V(X)), V(C2)) };
            yp = twice.g2; Y = C.cAdd(yp, h.yo);
            steps.push({ etap: 1, co: 'Całkuję pierwszy raz', rule: 'tablica-calek', zapis: 'y′ = ∫ ' + wrap(show(gx)) + ' d' + X + ' = ' + twice.t1,
                why: 'Prawa strona zależy tylko od $' + X + '$, więc $y′$ to całka z $y″$; dochodzi pierwsza stała.' });
            steps.push({ etap: 1, co: 'Całkuję drugi raz', rule: 'tablica-calek', zapis: 'y = ∫ ' + wrap(twice.t1) + ' d' + X + ' = ' + twice.t2,
                why: 'Jeszcze raz to samo: $y$ to całka z $y′$, a stała $C_1$ daje składnik $C_1' + X + '$.' });
        } else {
            var charT = polyR(['r²', 'r', ''], [ONE, a, b]) + ' = 0';
            steps.push({ etap: 0, co: 'Zapisuję równanie charakterystyczne', rule: 'rr-charakterystyczne', zapis: charT,
                why: 'Szukam rozwiązań postaci $y=e^{r' + X + '}$; po wstawieniu $e^{r' + X + '}$ skraca się i zostaje równanie kwadratowe na $r$.' });
            // [EN] pierwiastki r² + a·r + b = 0
            var delta = sub(mul(a, a), mul(R(4), b));
            var dT = 'Δ = ' + (isZero(a) ? '−4 · ' + par(b) : par(a) + '² − 4 · ' + par(b)) + ' = ' + fmt(delta);
            h = rootsOf(a, b, delta, X);
            steps.push({ etap: 0, co: 'Liczę pierwiastki równania charakterystycznego', rule: h.rule, zapis: dT + '\n' + h.rootsText, why: h.why });
            steps.push({ etap: 1, co: 'Zapisuję rozwiązanie równania jednorodnego', rule: h.rule, zapis: 'y_o = ' + pretty(show(h.yo)), why: h.yoWhy });
            Y = h.yo;
            if (gx.length) {
                var part = particular(gx, a, b, delta, X);
                steps.push({ etap: 1, co: 'Przewiduję postać rozwiązania szczególnego', rule: 'rr-przewidywanie', zapis: 'y_s = ' + part.guess,
                    why: part.why });
                var s1 = tidy(d(part.ys, X)), s2 = tidy(d(s1, X)), put = tidy(C.cAdd(C.cAdd(s2, C.cMul(N(a), s1)), C.cMul(N(b), part.ys)));
                steps.push({ etap: 1, co: 'Liczę pochodne przewidywania', rule: 'rr-przewidywanie', zapis: 'y_s′ = ' + letters(show(s1)) + '\ny_s″ = ' + letters(show(s2)),
                    why: 'Równanie zawiera pochodne, więc różniczkuję $y_s$ dwa razy; litery to na razie nieznane stałe.' });
                steps.push({ etap: 1, co: 'Wstawiam przewidywanie do równania', rule: 'rr-przewidywanie',
                    zapis: lhsText([N(b), N(a), N(ONE)], 2).replace(/y/g, 'y_s') + ' = ' + letters(show(put)) + '\n' + letters(show(put)) + ' = ' + show(gx),
                    why: 'Po wstawieniu $y_s$ i jego pochodnych redukuję wyrazy podobne; ma wyjść prawa strona równania.' });
                steps.push({ etap: 1, co: 'Wyznaczam współczynniki', rule: 'rr-przewidywanie',
                    zapis: part.eqs.join('\n') + '\n' + part.vals.join(',  '),
                    why: 'Obie strony mają być równe dla każdego $' + X + '$, więc liczby przy tych samych funkcjach też są równe.' });
                yp = part.yp;
                steps.push({ etap: 1, co: 'Składam rozwiązanie ogólne', rule: 'rr-przewidywanie', zapis: 'y_s = ' + show(yp) + '\ny = y_o + y_s = ' + pretty(plus(show(h.yo), show(yp))),
                    why: 'Rozwiązanie ogólne równania niejednorodnego to rozwiązanie jednorodnego plus jedno rozwiązanie szczególne.' });
                Y = C.cAdd(h.yo, yp);
            }
        }
        var out, sol, Ys = Y;
        if (task.conds.length) {
            // [EN] y i y′ są liniowe względem C₁, C₂: układ 2×2 na liczbach (shortcut: x₀, przy którym e^(r·x₀), sin, cos są wymierne — w praktyce x₀ = 0)
            var phi = [d(h.yo, C1), d(h.yo, C2)];
            var rows = task.conds.map(function (/** @type {any} */ c) {
                var at = function (/** @type {Ex} */ e) { var v = tidy(subst(c.k ? d(e, X) : e, X, N(c.x0R))); return isNum(v) ? C.numberOf(v) : fail(); };
                return { c: c, m: [at(phi[0]), at(phi[1])], r: sub(c.val, yp.length ? at(yp) : ZERO) };
            });
            var det = sub(mul(rows[0].m[0], rows[1].m[1]), mul(rows[0].m[1], rows[1].m[0]));
            if (isZero(det)) fail();
            var c1 = div(sub(mul(rows[0].r, rows[1].m[1]), mul(rows[0].m[1], rows[1].r)), det);
            var c2 = div(sub(mul(rows[0].m[0], rows[1].r), mul(rows[1].m[0], rows[0].r)), det);
            var yoS = subst(subst(h.yo, C1, N(c1)), C2, N(c2));
            Ys = C.cAdd(yoS, yp);
            var condL = rows.map(function (/** @type {any} */ rw) {
                var lhs = C.cAdd(C.cAdd(C.cMul(N(rw.m[0]), V(C1)), C.cMul(N(rw.m[1]), V(C2))), N(sub(rw.c.val, rw.r)));
                return 'y' + (rw.c.k ? '′' : '') + '(' + fmt(rw.c.x0R) + ') = ' + show(lhs) + ' = ' + fmt(rw.c.val);
            });
            steps.push({ etap: 2, co: 'Wyznaczam stałe z warunków początkowych', rule: 'rr-warunki-poczatkowe',
                zapis: condL.join('\n') + '\n' + C1 + ' = ' + fmt(c1) + ',  ' + C2 + ' = ' + fmt(c2),
                why: 'Każdy warunek to jedno równanie liniowe na $C_1$ i $C_2$; rozwiązuję ten układ.' });
            if (!satisfies(task, Ys, []) || !meetsConds(task, Ys)) fail();
        } else if (!satisfies(task, Y, [C1, C2])) fail();
        steps.push(checkStep(task, Ys, [N(b), N(a), N(ONE)], gx));
        var yT = pretty(twice && !task.conds.length ? twice.t2 : task.conds.length || !gx.length ? show(Ys) : plus(show(h.yo), show(yp)));
        out = 'y = ' + yT; sol = { lhs: 'y', rhs: yT };
        if (twice) return finish(task, method('rr-dwa-calkowania', 'Dwukrotne całkowanie', ['Równanie', 'Dwa całkowania', 'Wynik'], steps, out), out, sol);
        var sp = method('rr-charakterystyczne', gx.length ? 'Równanie charakterystyczne i przewidywanie' : 'Równanie charakterystyczne',
            ['Równanie na r', 'Rozwiązanie ogólne', 'Wynik'], steps, out);
        return finish(task, sp, out, sol);
    }
    /** Ax → A · x: nieznana stała przy zmiennej jako iloczyn, inaczej rysunek wzoru bierze „Ax” za słowo @param {string} t */
    function letters(t) { return t.replace(/([A-Z])(?=[xt])/g, '$1 · '); }
    /** y″ = g(x) → całki z g z nazwami stałych; null, gdy silnik którejś nie umie @param {Ex} gx @param {string} X */
    function integrateTwice(gx, X) {
        try {
            var g1 = gx.length ? C.integrate(gx, X) : [], g2 = g1.length ? C.integrate(g1, X) : [];
            C.setVar(X);
            return { g2: g2, t1: (g1.length ? show(g1) + ' + ' : '') + C1, t2: (g2.length ? show(g2) + ' + ' : '') + C1 + X + ' + ' + C2 };
        } catch (e) {
            C.setVar(X);
            if (!(e instanceof K.NotSupported)) throw e;
            return null;
        }
    }
    /** wielomian ze współczynnikami wymiernymi: c₀·n₀ + c₁·n₁ + … @param {string[]} names @param {Rat[]} cs */
    function polyR(names, cs) {
        var out = '';
        cs.forEach(function (c, i) {
            if (isZero(c)) return;
            var negC = c.n < 0n, a = negC ? neg(c) : c, nm = names[i];
            var body = !nm ? fmt(a) : eq(a, ONE) ? nm : (a.d !== 1n ? '(' + fmt(a) + ')' : fmt(a)) + nm;
            out += out ? (negC ? ' − ' : ' + ') + body : (negC ? '−' : '') + body;
        });
        return out || '0';
    }
    /**
     * pierwiastki r² + a·r + b = 0 i rozwiązanie jednorodnego
     * @param {Rat} a @param {Rat} b @param {Rat} delta @param {string} X
     */
    function rootsOf(a, b, delta, X) {
        var half = R(1, 2), ma = neg(a);
        var sq = delta.n >= 0n ? K.sqrtExact(delta) : K.sqrtExact(neg(delta));
        var aT = fmt(ma) === '0' ? '' : fmt(ma);
        /** @param {Ex} r */
        var eRX = function (r) { return expE(C.cMul(r, V(X))); };
        if (isZero(delta)) {
            var r0 = mul(ma, half);
            return { rule: 'rr-pierwiastek-podwojny', rootsText: 'r₀ = ' + par(ma) + '/2 = ' + fmt(r0),
                why: 'Delta równa zero, więc równanie ma jeden pierwiastek podwójny.',
                yo: C.cMul(C.cAdd(V(C1), C.cMul(V(C2), V(X))), eRX(N(r0))),
                yoWhy: 'Przy pierwiastku podwójnym druga funkcja to $' + X + 'e^{r_0' + X + '}$, bo samo $e^{r_0' + X + '}$ daje tylko jedno rozwiązanie.' };
        }
        if (delta.n > 0n) {
            var rs = sq ? [mul(sub(ma, sq), half), mul(add(ma, sq), half)] : null;
            var hq = sqrtR(mul(delta, R(1, 4))); // [EN] √Δ/2 uproszczone: √8/2 = √2
            var r1 = rs ? N(rs[0]) : C.cSub(N(mul(ma, half)), hq), r2 = rs ? N(rs[1]) : C.cAdd(N(mul(ma, half)), hq);
            var sqT = sq ? fmt(sq) : '√' + fmt(delta);
            var t1 = 'r₁ = (' + (aT || '') + ' − ' + sqT + ')/2 = ' + show(r1), t2 = 'r₂ = (' + (aT || '') + ' + ' + sqT + ')/2 = ' + show(r2);
            if (!aT) { t1 = t1.replace('( − ', '(−'); t2 = t2.replace('( + ', '('); }
            return { rule: 'rr-charakterystyczne', rootsText: (sq ? '√Δ = ' + fmt(sq) + '\n' : '') + t1 + ',  ' + t2,
                why: 'Delta dodatnia, więc są dwa różne pierwiastki rzeczywiste.',
                yo: C.cAdd(C.cMul(V(C1), eRX(r1)), C.cMul(V(C2), eRX(r2))),
                yoWhy: 'Każdy pierwiastek $r$ daje rozwiązanie $e^{r' + X + '}$; dowolna ich kombinacja też jest rozwiązaniem.' };
        }
        // [EN] Δ < 0: r = α ± βi
        var alpha = mul(ma, half);
        var beta = sq ? mul(sq, half) : null;
        var betaE = beta ? N(beta) : sqrtR(mul(neg(delta), R(1, 4)));
        var bT = show(betaE), aRT = fmt(alpha);
        var rootT = (isZero(alpha) ? '' : aRT + ' ') + '± ' + (bT === '1' ? '' : /^\d+$/.test(bT) ? bT : wrap(bT.replace(/^(.+\/.+)$/, '($1)')) + ' · ') + 'i';
        var bx = C.cMul(betaE, V(X));
        var trig = C.cAdd(C.cMul(V(C1), C.cFn('cos', bx)), C.cMul(V(C2), C.cFn('sin', bx)));
        return { rule: 'rr-pierwiastki-zespolone',
            rootsText: '√(−Δ) = ' + show(sqrtR(neg(delta))) + '\nr₁ = ' + rootT.replace('± ', '− ').replace(/^− /, '−') + ',  r₂ = ' + rootT.replace('± ', '+ ').replace(/^\+ /, ''),
            why: 'Delta ujemna, więc pierwiastki są zespolone i sprzężone: $r=\\alpha\\pm\\beta i$.',
            yo: isZero(alpha) ? trig : C.cMul(eRX(N(alpha)), trig),
            yoWhy: 'Z wzoru Eulera para $\\alpha\\pm\\beta i$ daje dwa rzeczywiste rozwiązania $e^{\\alpha ' + X + '}\\cos\\beta ' + X + '$ i $e^{\\alpha ' + X + '}\\sin\\beta ' + X + '$.' };
    }

    // ── Metoda przewidywań ──
    /** @typedef {Rat[]} Poly */
    /** @param {Poly} p @returns {Poly} */
    function pD(p) { var o = []; for (var i = 1; i < p.length; i++) o.push(mul(R(i), p[i])); return o; }
    /** @param {Poly} p @param {Poly} q @returns {Poly} */
    function pAdd(p, q) { var o = []; for (var i = 0; i < Math.max(p.length, q.length); i++) o.push(add(p[i] || ZERO, q[i] || ZERO)); return o; }
    /** @param {Poly} p @param {Rat} k @returns {Poly} */
    function pS(p, k) { return p.map(function (c) { return mul(c, k); }); }
    /** D(e^(αx)·(P·cos βx + Q·sin βx)) w tej samej postaci @param {Poly[]} f @param {Rat} al @param {Rat} be @returns {Poly[]} */
    function Dop(f, al, be) {
        return [pAdd(pAdd(pD(f[0]), pS(f[0], al)), pS(f[1], be)), pAdd(pAdd(pD(f[1]), pS(f[1], al)), pS(f[0], neg(be)))];
    }
    var LETTERS = ['A', 'B', 'D', 'F', 'G', 'H', 'K', 'L', 'M', 'N'];
    /**
     * g(x) = Σ c·xᵐ·e^(αx)·{1, cos βx, sin βx}; dla każdej grupy (α, β) przewiduję xˢ·e^(αx)·(A(x) cos βx + B(x) sin βx)
     * @param {Ex} gx @param {Rat} a @param {Rat} b @param {Rat} delta @param {string} X
     */
    function particular(gx, a, b, delta, X) {
        /** @type {Record<string, { al: Rat, be: Rat, P: Poly, Q: Poly }>} */
        var groups = {}, order = /** @type {string[]} */ ([]);
        gx.forEach(function (/** @type {any} */ t) {
            var m = 0, al = ZERO, be = ZERO, kind = 'c', seenE = false, seenT = false;
            t.fs.forEach(function (/** @type {any} */ f) {
                if (f.b.k === 'var' && f.b.v === X && isInt(f.e) && f.e.n > 0n && f.e.n <= 4n) { m = Number(f.e.n); return; }
                if (f.b.k === 'exp' && isEBase(f.b.b) && !seenE) {
                    var pc = C.polyCoefs(C.cMul(N(f.e), f.b.x), X);
                    if (!pc || pc.length !== 2 || !isZero(pc[0])) fail();
                    al = pc[1]; seenE = true; return;
                }
                if (f.b.k === 'fn' && (f.b.f === 'sin' || f.b.f === 'cos') && eq(f.e, ONE) && !seenT) {
                    var pt = C.polyCoefs(f.b.a, X);
                    if (!pt || pt.length !== 2 || !isZero(pt[0])) fail();
                    be = pt[1]; kind = f.b.f === 'sin' ? 's' : 'c'; seenT = true; return;
                }
                fail();
            });
            var c = t.c;
            if (be.n < 0n) { be = neg(be); if (kind === 's') c = neg(c); } // [EN] sin(−βx) = −sin βx, cos parzysty
            var key = fmt(al) + '|' + fmt(be);
            if (!groups[key]) { groups[key] = { al: al, be: be, P: [], Q: [] }; order.push(key); }
            var gr = groups[key], mono = []; for (var i = 0; i < m; i++) mono.push(ZERO); mono.push(c);
            if (kind === 's' && !isZero(be)) gr.Q = pAdd(gr.Q, mono); else gr.P = pAdd(gr.P, mono);
        });
        var li = 0, guessT = [], eqs = [], vals = [], yp = /** @type {Ex} */ ([]), ys = /** @type {Ex} */ ([]), whys = [];
        order.forEach(function (key) {
            var gr = groups[key], al = gr.al, be = gr.be, trig = !isZero(be);
            var m = Math.max(gr.P.length, gr.Q.length) - 1;
            // [EN] krotność α + βi jako pierwiastka równania charakterystycznego
            var s = 0;
            if (!trig) {
                if (isZero(add(add(mul(al, al), mul(a, al)), b))) s = isZero(add(mul(R(2), al), a)) ? 2 : 1;
            } else if (delta.n < 0n && eq(al, mul(neg(a), R(1, 2))) && eq(mul(be, be), mul(neg(delta), R(1, 4)))) s = 1;
            var nU = (m + 1) * (trig ? 2 : 1);
            if (li + nU > LETTERS.length) fail();
            var letters = LETTERS.slice(li, li + nU); li += nU;
            // [EN] baza niewiadomych i obraz L = D² + aD + b
            var basis = [];
            for (var part = 0; part < (trig ? 2 : 1); part++) {
                for (var j = m; j >= 0; j--) {
                    var e = []; for (var z = 0; z < s + j; z++) e.push(ZERO); e.push(ONE);
                    basis.push({ part: part, pow: s + j, f: part ? [[], e] : [e, []] });
                }
            }
            var imgs = basis.map(function (bs) {
                var f1 = Dop(bs.f, al, be), f2 = Dop(f1, al, be);
                return [0, 1].map(function (p) { return pAdd(pAdd(f2[p], pS(f1[p], a)), pS(bs.f[p], b)); });
            });
            var deg = m + s + 2, rowsM = [], rhs = [], rowName = [];
            for (var p = 0; p < (trig ? 2 : 1); p++) {
                for (var dd = deg; dd >= 0; dd--) {
                    var row = imgs.map(function (im) { return im[p][dd] || ZERO; });
                    var rv = (p ? gr.Q : gr.P)[dd] || ZERO;
                    if (row.every(isZero) && isZero(rv)) continue;
                    rowsM.push(row); rhs.push(rv); rowName.push(p);
                }
            }
            var sol = solveLin(rowsM, rhs, nU);
            rowsM.forEach(function (row, ri) {
                eqs.push(polyR(letters, row) + ' = ' + fmt(rhs[ri]));
            });
            letters.forEach(function (L, k) { vals.push(L + ' = ' + fmt(sol[k])); });
            // [EN] tekst przewidywania i y_s
            var lt = function (/** @type {number} */ partI) {
                var out = '';
                basis.forEach(function (bs, k) {
                    if (bs.part !== partI) return;
                    var pw = bs.pow - s, mon = pw === 0 ? '' : pw === 1 ? X : X + '^' + pw;
                    out += (out ? ' + ' : '') + letters[k] + (mon ? '·' + mon : '');
                });
                return out;
            };
            var pre = (s === 1 ? X : s === 2 ? X + '^2' : '');
            var alT = kx(al, X), ex = isZero(al) ? '' : 'e^' + (/^[a-z]$/.test(alT) ? alT : '(' + alT + ')');
            var bxT = kx(be, X), body;
            if (trig) body = wrap(lt(0)) + ' · cos(' + bxT + ') + ' + wrap(lt(1)) + ' · sin(' + bxT + ')';
            else body = lt(0);
            var head = [pre, ex].filter(Boolean).join(' · ');
            guessT.push(!head ? body : /^[A-Z]$/.test(body) ? body + ' · ' + head : head + ' · (' + body + ')');
            basis.forEach(function (bs, k) {
                var tm = bs.pow ? C.cPow(V(X), R(bs.pow)) : N(ONE);
                if (!isZero(al)) tm = C.cMul(tm, expE(C.cMul(N(al), V(X))));
                if (trig) tm = C.cMul(tm, C.cFn(bs.part ? 'sin' : 'cos', C.cMul(N(be), V(X))));
                ys = C.cAdd(ys, C.cMul(V(letters[k]), tm)); // y_s z literami, do pokazania pochodnych
                if (!isZero(sol[k])) yp = C.cAdd(yp, C.cMul(N(sol[k]), tm));
            });
            whys.push(s ? 'Liczba $' + (trig ? (isZero(al) ? '' : texR(al) + '+') + (eq(be, ONE) ? '' : texR(be)) + 'i' : texR(al)) + '$ jest ' + (s === 2 ? 'podwójnym ' : '') + 'pierwiastkiem równania charakterystycznego, więc przewidywanie mnożę przez $' + (s === 2 ? X + '^{2}' : X) + '$ (rezonans).'
                : 'Prawa strona ma postać ' + (trig ? 'z sinusem i cosinusem' : isZero(al) ? 'wielomianu' : 'wielomianu razy $e^{' + texR(al) + X + '}$') + ', więc $y_s$ przewiduję w tej samej postaci z nieznanymi współczynnikami' + (trig ? ' (zawsze oba: sinus i cosinus).' : '.'));
        });
        return { guess: guessT.join(' + '), eqs: eqs, vals: vals, yp: yp, ys: ys, why: whys.join(' ') };
    }
    /** układ liniowy nad ℚ: jedno rozwiązanie albo NotSupported @param {Rat[][]} M @param {Rat[]} rhs @param {number} n @returns {Rat[]} */
    function solveLin(M, rhs, n) {
        var A = M.map(function (row, i) { return row.concat([rhs[i]]); }), r = 0, piv = [];
        for (var c = 0; c < n && r < A.length; c++) {
            var p = -1;
            for (var i = r; i < A.length; i++) if (!isZero(A[i][c])) { p = i; break; }
            if (p < 0) continue;
            var tmp = A[r]; A[r] = A[p]; A[p] = tmp;
            var pv = A[r][c];
            A[r] = A[r].map(function (x) { return div(x, pv); });
            for (var k = 0; k < A.length; k++) {
                if (k === r || isZero(A[k][c])) continue;
                var fct = A[k][c];
                A[k] = A[k].map(function (x, j) { return sub(x, mul(fct, A[r][j])); });
            }
            piv.push(c); r++;
        }
        if (piv.length !== n) fail();
        for (var q = r; q < A.length; q++) if (!isZero(A[q][n])) fail();
        var out = []; for (var z = 0; z < n; z++) out.push(A[piv.indexOf(z)][n]);
        return out;
    }

    var API = { detect: detect, run: run, _core: { tidy: tidy } };
    if (STEPS.registerOde) STEPS.registerOde(API);
    g.MATM0_ODE = API;
    if (isNode) module.exports = API;
})();
