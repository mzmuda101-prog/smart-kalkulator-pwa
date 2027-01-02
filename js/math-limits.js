// @ts-check
/* ============================================================
   [EN] MATM0_LIMITS — granice ciągów i funkcji krok po kroku (bez DOM, działa też w Node).
   Wyrażenia, pokaz i pochodne z js/math-calculus.js (MATM0_CALC._core).
   Każdy wynik reguł jest sprawdzany liczbowo w wysokiej precyzji (decimal.js):
   wynik, który się nie zgadza, nie trafia na ekran.
   ============================================================ */
(function () {
    'use strict';

    var _G = typeof window !== 'undefined' ? window : (typeof self !== 'undefined' ? self : globalThis);
    var STEPS = (_G && _G.MATM0_STEPS) || require('./math-steps.js');
    var CALC = (_G && _G.MATM0_CALC) || require('./math-calculus.js');
    var K = STEPS._core;
    var toNum = K.toNum;

    var _Decimal = null;
    function Dec() { // [EN] lazy: w przeglądarce globalny Decimal (js/vendor/decimal.js), w Node pakiet
        if (_Decimal) return _Decimal;
        var G = typeof Decimal !== 'undefined' ? Decimal : (typeof window !== 'undefined' && window.Decimal);
        // eslint-disable-next-line no-undef
        var base = G || require('decimal.js');
        _Decimal = base.clone({ precision: 80, maxE: 9e15, minE: -9e15 });
        return _Decimal;
    }

    // ── Wartość w wysokiej precyzji (tylko do sprawdzania) ───────────
    function rat(r) { var D = Dec(); return new D(r.n.toString()).div(r.d.toString()); }
    function tick() { // [EN] jedna operacja w wysokiej precyzji; budżet pilnuje pisania na żywo
        if (++_work > _budget) throw new NotSupported();
    }
    function powRat(b, r) { // [EN] b^(n/d); pierwiastek nieparzysty z ujemnej działa jak na kartce
        var D = Dec();
        tick();
        if (b.isNaN()) return b;
        var neg = b.isNeg() && !b.isZero();
        if (neg && r.d % 2n === 0n) return new D(NaN);
        var mag = b.abs().pow(rat(r));
        return neg && r.n % 2n !== 0n ? mag.neg() : mag;
    }
    function evalDec(e, env) {
        var D = Dec(), sum = new D(0);
        for (var i = 0; i < e.length; i++) {
            var cur = rat(e[i].c);
            for (var j = 0; j < e[i].fs.length; j++) {
                var f = e[i].fs[j];
                cur = cur.mul(powRat(atomDec(f.b, env), f.e));
            }
            sum = sum.add(cur);
        }
        return sum;
    }
    function atomDec(a, env) {
        var D = Dec();
        tick();
        switch (a.k) {
            case 'var': return env[a.v];
            case 'const': return a.v === 'pi' ? D.acos(-1) : D.exp(1);
            case 'num': return rat(a.v);
            case 'sum': return evalDec(a.s, env);
            case 'exp': return evalDec(a.b, env).pow(evalDec(a.x, env));
            case 'fn': return fnDec(a.f, evalDec(a.a, env), a.base);
        }
        return new D(NaN);
    }
    function fnDec(f, u, base) {
        var D = Dec();
        if (u.isNaN()) return u;
        // [EN] sin/cos ogromnego argumentu: decimal.js podnosi precyzję o tysiące cyfr i wisi — pomijamy próbkę
        if ((f === 'sin' || f === 'cos' || f === 'tan' || f === 'cot' || f === 'sec' || f === 'csc') && u.abs().gt(1e40)) return new D(NaN);
        switch (f) {
            case 'sin': return u.sin();
            case 'cos': return u.cos();
            case 'tan': return u.tan();
            case 'cot': return new D(1).div(u.tan());
            case 'sec': return new D(1).div(u.cos());
            case 'csc': return new D(1).div(u.sin());
            case 'abs': return u.abs();
            case 'ln': return u.lte(0) ? new D(NaN) : u.ln();
            case 'lnabs': return u.isZero() ? new D(NaN) : u.abs().ln();
            case 'log': return u.lte(0) ? new D(NaN) : u.log(10);
            case 'logb': return u.lte(0) ? new D(NaN) : u.ln().div(rat(typeof base === 'object' ? base : K.R(BigInt(base))).ln());
            case 'asin': return u.asin();
            case 'acos': return u.acos();
            case 'atan': return u.atan();
            case 'acot': return D.acos(-1).div(2).sub(u.atan());
            case 'asec': return u.abs().lt(1) ? new D(NaN) : new D(1).div(u).acos();
            case 'acsc': return u.abs().lt(1) ? new D(NaN) : new D(1).div(u).asin();
            // [EN] ogromny argument: decimal.js wisi przy dużych argumentach; dla |u| > 250 e^(-2|u|) < 10^(-217) << 10^(-80), więc sinh/cosh = ±e^|u|/2 zachowuje pełną 80-cyfrową precyzję i działa w ilorazach sinh(x)/e^x
            case 'sinh': return u.abs().gt(250) ? (u.abs().gt(2e16) ? new D(u.isNeg() ? -Infinity : Infinity) : u.abs().exp().div(2).mul(u.isNeg() ? -1 : 1)) : u.sinh();
            case 'cosh': return u.abs().gt(250) ? (u.abs().gt(2e16) ? new D(Infinity) : u.abs().exp().div(2)) : u.cosh();
            case 'tanh': return u.abs().gt(250) ? new D(u.isNeg() ? -1 : 1) : u.tanh();
            case 'coth': return u.isZero() ? new D(NaN) : u.abs().gt(250) ? new D(u.isNeg() ? -1 : 1) : new D(1).div(u.tanh());
            case 'sech': return u.abs().gt(250) ? (u.abs().gt(2e16) ? new D(0) : new D(2).div(u.abs().exp())) : new D(1).div(u.cosh());
            case 'csch': return u.isZero() ? new D(NaN) : u.abs().gt(250) ? (u.abs().gt(2e16) ? new D(0) : new D(2).div(u.abs().exp()).mul(u.isNeg() ? -1 : 1)) : new D(1).div(u.sinh());
            case 'asinh': return u.asinh();
            case 'acosh': return u.lt(1) ? new D(NaN) : u.acosh();
            case 'atanh': return u.abs().gte(1) ? new D(NaN) : u.atanh();
            case 'acoth': return u.abs().lte(1) ? new D(NaN) : new D(1).div(u).atanh();
            case 'asech': return (u.lte(0) || u.gt(1)) ? new D(NaN) : new D(1).div(u).acosh();
            case 'acsch': return u.isZero() ? new D(NaN) : new D(1).div(u).asinh();
        }
        return new D(NaN);
    }
    // [EN] Wartość drzewa z parsera (MATM0_STEPS), niezależna od MATM0_CALC: bramka nie widzi
    // uproszczeń silnika, więc nie powtórzy jego błędu (np. √(x²) = x).
    function evalAst(n, env) {
        var D = Dec();
        switch (n.k) {
            case 'num': return rat(n.v);
            case 'var': return env[n.v] != null ? env[n.v] : new D(NaN);
            case 'const': return n.v === 'pi' ? D.acos(-1) : D.exp(1);
            case 'add': return evalAst(n.a, env).add(evalAst(n.b, env));
            case 'sub': return evalAst(n.a, env).sub(evalAst(n.b, env));
            case 'neg': return evalAst(n.a, env).neg();
            case 'mul': return evalAst(n.a, env).mul(evalAst(n.b, env));
            case 'div': return evalAst(n.a, env).div(evalAst(n.b, env));
            case 'sqrt': return powRat(evalAst(n.a, env), K.R(1, 2));
            case 'abs': return evalAst(n.a, env).abs(); // [EN] |…| — bramka liczbowa granic z modułem (audyt #68)
            case 'pow':
                var b = evalAst(n.a, env);
                if (n.b.k === 'num') return powRat(b, n.b.v);
                if (n.b.k === 'neg' && n.b.a.k === 'num') return powRat(b, K.neg(n.b.a.v));
                return b.pow(evalAst(n.b, env));
            case 'fn':
                var u = evalAst(n.a, env);
                if (n.f === 'exp') return u.exp();
                return fnDec(n.f, u, n.base != null ? (typeof n.base === 'object' ? n.base : K.R(BigInt(n.base))) : null);
        }
        return new D(NaN);
    }
    function valueAt(evalFn, x) {
        var D = Dec(), prec = D.precision, rnd = D.rounding;
        try {
            var r = evalFn(x);
            return r && r.isFinite() ? r : null;
        } catch (err) { return null; } // [EN] poza dziedziną (np. dzielenie przez 0)
        finally { D.precision = prec; D.rounding = rnd; } // [EN] trygonometria decimal.js potrafi zostawić podniesioną precyzję
    }
    function numVal(e) { // [EN] wartość stałej w wysokiej precyzji: ∛(−8) = −2, czego Math.pow nie umie
        var r = valueAt(function () { return evalDec(e, {}); }, null);
        return r ? r.toNumber() : NaN;
    }

    /* Ciąg próbek zbliżających się do celu: ∞ → 10^k, punkt → a ± 10^-k.
       Zbieżność: różnice kolejnych próbek maleją (każda ≤ połowy poprzedniej), ostatnia
       względnie < 1e-6. Rozbieżność do ∞: moduł rośnie, różnice nie maleją. Inaczej null. */
    // [EN] mnożnik √2 (pełna precyzja): w punktach 10ᵏ albo 1,23…·10ᵏ (całkowitych od k = 10)
    // sin(πx), cos(2πx) udawałyby zbieżność
    var _work = 0, _budget = Infinity; // [EN] budżet pracy reguł (operacje w wysokiej precyzji) — deterministyczny, nie zależy od szybkości telefonu
    function samples(evalFn, at, side, mult) {
        var D = Dec(), out = [], SAMPLE_C = mult || D.sqrt(2);

        // [EN] od najbliższej celu w dół, aż będzie 6 poprawnych (judge() patrzy na 5 ostatnich);
        // ogromne potęgi (zad. 6h) przekraczają zakres przy dużym n — wtedy sięgamy po mniejsze
        var ks = at === 'inf' || at === '-inf' ? [2, 3, 4, 5, 6, 7, 8, 9, 10, 12, 14, 16, 18] : [3, 4, 5, 6, 7, 8, 9, 10, 12, 14, 16, 18, 20];
        for (var i = ks.length - 1; i >= 0 && out.length < 6; i--) {
            var x;
            if (at === 'inf') x = new D(10).pow(ks[i]).mul(SAMPLE_C);
            else if (at === '-inf') x = new D(10).pow(ks[i]).mul(SAMPLE_C).neg();
            else x = new D(at).add(new D(10).pow(-ks[i]).mul(SAMPLE_C).mul(side));
            var y = valueAt(evalFn, x);
            if (y) out.unshift(y); // [EN] rosnąco po zbliżeniu do celu
        }
        return out;
    }
    function judge(ys) {
        if (ys.length < 4) return null;
        var last = ys.slice(-5), D = Dec();
        var diffs = [];
        for (var i = 1; i < last.length; i++) diffs.push(last[i].sub(last[i - 1]).abs());
        var y = last[last.length - 1];
        var shrinking = true;
        for (var j = 1; j < diffs.length; j++) if (diffs[j].gt(diffs[j - 1].mul(0.5)) && !diffs[j].lte(new D(10).pow(-30))) shrinking = false;
        var scale = D.max(new D(1), y.abs());
        var lastDiff = diffs[diffs.length - 1];
        if (shrinking && lastDiff.div(scale).lt(1e-6)) {
            return { kind: 'num', value: y.toNumber(), err: lastDiff.div(scale).toNumber() };
        }
        var sign = y.isNeg() ? -1 : 1, growing = true;
        for (var k = 0; k < last.length; k++) if ((last[k].isNeg() ? -1 : 1) !== sign) growing = false;
        for (var m = 1; m < last.length; m++) if (!last[m].abs().gt(last[m - 1].abs())) growing = false;
        // [EN] różnice nie maleją (≥ 0,9 poprzedniej): ln n, n^(1/12) rosną; 1/ln n (różnice ~0,77×) — nie
        for (var q = 1; q < diffs.length; q++) if (diffs[q].lt(diffs[q - 1].mul(0.9))) growing = false;
        if (growing) return { kind: 'inf', sign: sign };
        return null;
    }
    /**
     * Granica liczbowa (do sprawdzania wyniku reguł).
     * @param {any} e wyrażenie MATM0_CALC
     * @param {string} v zmienna
     * @param {{at: number|'inf'|'-inf', side: number}} target
     * @returns {{kind: string, value?: number, err?: number, sign?: number, left?: any, right?: any} | null} kind: 'num' | 'inf' | 'sides'
     */
    function numericLimit(e, v, target) {
        return limitBy(function (x) { var env = {}; env[v] = x; return evalDec(e, env); }, target);
    }
    function numericLimitAst(ast, v, target) {
        // [EN] bramka: dwie niezależne siatki próbek (√2·10ᵏ i √3·0,7·10ᵏ) muszą się zgodzić —
        // okres dobrany pod jedną siatkę (sin(πx/√2)) nie przejdzie przez drugą
        var D = Dec(), f = function (x) { var env = {}; env[v] = x; return evalAst(ast, env); };
        var a = limitBy(f, target, D.sqrt(2)), b = limitBy(f, target, D.sqrt(3).mul('0.7'));
        if (!a || !b || a.kind !== b.kind) return null;
        if (a.kind === 'sides') return sameLimit(a.left, b.left) && sameLimit(a.right, b.right) ? a : null;
        return sameLimit(a, b) ? a : null;
    }
    function limitBy(evalFn, target, mult) {
        if (target.at === 'inf' || target.at === '-inf') return judge(samples(evalFn, target.at, 1, mult));
        var atx = decAt(target); // [EN] 1/3 dokładnie, nie 0,333… z double (S163)
        if (target.side) return judge(samples(evalFn, atx, target.side, mult));
        var right = judge(samples(evalFn, atx, 1, mult)), left = judge(samples(evalFn, atx, -1, mult));
        if (!right || !left) return null;
        if (sameLimit(left, right)) return right;
        return { kind: 'sides', left: left, right: right };
    }
    function sameLimit(a, b) {
        if (a.kind !== b.kind) return false;
        if (a.kind === 'inf') return a.sign === b.sign;
        var tol = Math.max(1e-9, 10 * Math.max(a.err || 0, b.err || 0));
        return Math.abs(a.value - b.value) <= tol * (1 + Math.abs(a.value));
    }

    // ── Wykrywanie komendy ───────────────────────────────────────────
    var C = CALC._core, NotSupported = K.NotSupported, ONE = K.ONE;
    // [EN] strona: „0+”/„0-” bez spacji (z odstępem „x→0 - 1/x” to minus w wyrażeniu) albo słownie
    var TARGET = '([+-]?(?:∞|inf(?:inity)?|nieskonczonosc[ia]?|nieskonczonosci)|-?\\d+(?:[.,]\\d+|\\/\\d+)?)(?:([+-])(?=[\\s})]|$)|\\s+(z\\s+prawej|z\\s+lewej|prawostronn\\w*|lewostronn\\w*))?';
    var ARROW = '\\s*(?:→|do|dazy\\s+do|zmierza\\s+do)\\s*';
    var HEAD_RE = new RegExp('^(?:oblicz\\s+)?(?:lim|limit|granica|granice|granicy)\\s*(?:(?:przy|dla|gdy|as|when|for)\\s+)?(?:_?\\{|\\(|_)?\\s*([a-z])' + ARROW + TARGET + '\\s*[})]?\\s+(.+)$');
    var TAIL_RE = new RegExp('^(?:oblicz\\s+)?(?:lim|limit|granica|granice|granicy)(?:\\s+(?:ciagu|funkcji|of))?\\s+(.+?)\\s+(?:przy|dla|gdy|as|when|for)\\s+([a-z])' + ARROW + TARGET + '$');
    function normalize(raw) {
        return K.fold(raw)
            .replace(/^\\lim/, 'lim').replace(/\\infty/g, '∞').replace(/⟶|⇒/g, '→')
            .replace(/[−–]/g, '-').replace(/->|\\to(?![a-z])/g, '→').replace(/\s*→\s*/g, '→')
            .replace(/⁺/g, '+').replace(/⁻/g, '-').replace(/(→[^\s]*?)\^([+-])/, '$1$2')
            .replace(/\s+(?:krok po kroku|step by step)$/, '')
            .replace(/→\+?∞|→\+inf/g, function (m) { return m.replace('+', ''); });
    }
    function targetOf(tok, sideTok) {
        var t = tok.replace(/^\+/, ''), side = 0;
        if (sideTok) side = /^(?:\+|z\s+prawej|prawostronn)/.test(sideTok) ? 1 : -1;
        if (/^-/.test(t) && /∞|inf|nieskon/.test(t)) return { at: '-inf', side: 0 };
        if (/∞|inf|nieskon/.test(t)) return { at: 'inf', side: 0 };
        var fr = /^(-?\d+)\/(\d+)$/.exec(t), n = fr ? Number(fr[1]) / Number(fr[2]) : parseFloat(t.replace(',', '.')); // [EN] S163: x → 1/2
        return isFinite(n) && (!fr || Number(fr[2])) ? { at: n, side: side, src: t.replace(',', '.') } : null;
    }
    function detect(raw) {
        var s = normalize(raw), cont = detectCont(raw);
        if (cont) return cont;
        if (!s || s.length > K.MAX_INPUT || !/^(?:oblicz\s+)?(?:lim|granic)/.test(s)) return null;
        var m = HEAD_RE.exec(s), body, v, tg, side;
        if (m) { v = m[1]; tg = m[2]; side = m[3] || m[4]; body = m[5]; }
        else if ((m = TAIL_RE.exec(s))) { body = m[1]; v = m[2]; tg = m[3]; side = m[4] || m[5]; }
        else return null;
        var target = targetOf(tg, side);
        body = body.trim();
        return target && body ? { src: body, v: v, target: target, raw: raw } : null;
    }

    // [EN] gdzie w zapisie (surowym albo z tokenami □) zaczyna się ciało granicy z detect() — jedno źródło dla rysunku
    //      (expr-to-latex, data-at) i przystanków kursora (formula-model, anchorAt). „lim n→∞ n”: ciało to końcówka zapisu,
    //      nie pierwsze „n”. -1 = nie da się ustalić pewnie (wtedy bez kotwic, zamiast złych).
    function bodyIndex(raw, l) {
        if (!l || !l.src) return -1;
        // [EN] bez spacji na końcu i bez dopisku „krok po kroku” (normalize go zdejmuje, więc ciało kończy się przed nim)
        var r = String(raw).replace(/\s+$/, '').replace(/\s+(?:krok po kroku|step by step)$/i, ''), n = l.src.length;
        var same = function (i) { return i >= 0 && normalize(r.slice(i, i + n)).trim() === l.src; };
        if (HEAD_RE.test(normalize(r))) return same(r.length - n) ? r.length - n : -1; // [EN] lim v→a CIAŁO
        var lead = r.length - r.trimStart().length; // [EN] fold obcina spacje z przodu — pozycję liczymy w r, więc je doliczamy
        var pre = /^(?:oblicz\s+)?(?:lim|limit|granica|granice|granicy)(?:\s+(?:ciagu|funkcji|of))?\s+/.exec(K.fold(r)); // [EN] lim CIAŁO przy v→a
        return pre && same(lead + pre[0].length) ? lead + pre[0].length : -1;
    }
    // [EN] detect + pozycja ciała dla pola z okienkami □ (tokeny): „lim □→□ □” — zmienna też może być okienkiem (wariant
    //      klawisza, jak w Photomacie). Token zmiennej na czas rozpoznania zastępuje „x” + spacje (ta sama długość = te same
    //      pozycje); varTok mówi rysunkowi i modelowi, że w nagłówku stoi okienko zmiennej. Jedno źródło dla obu modułów.
    function detectAt(s, tokens) {
        var vm = /^(\s*(?:oblicz\s+)?lim\s+)(\S+?)(?=\s*→)/i.exec(s), varTok = null, sd = s;
        if (vm && tokens && tokens.indexOf(vm[2]) >= 0) {
            varTok = vm[2];
            sd = s.slice(0, vm[1].length) + 'x' + new Array(varTok.length).join(' ') + s.slice(vm[1].length + varTok.length);
        }
        var l = detect(sd);
        if (!l || l.cont) return l;
        var out = {};
        for (var k in l) out[k] = l[k];
        out.bodyAt = bodyIndex(sd, l);
        out.varTok = varTok;
        return out;
    }

    // ── Wynik i jego pokaz ───────────────────────────────────────────
    function targetText(t) {
        if (t.at === 'inf') return '∞';
        if (t.at === '-inf') return '−∞';
        var a = String(t.src != null ? t.src : t.at).replace('-', '−').replace('.', ',');
        return a + (t.side > 0 ? '⁺' : (t.side < 0 ? '⁻' : ''));
    }
    function limHead(v, t) { return 'lim(' + v + '→' + targetText(t) + ') '; }
    function limOf(v, t, e) { return limHead(v, t) + (e.length > 1 ? '(' + C.show(e) + ')' : C.show(e)); }
    // ── Zadanie tak, jak je wpisano (krok 1 i „Wynik”): z drzewa parsera, bez porządkowania wyrazów ──
    var AST_PREC = { add: 1, sub: 1, neg: 2, mul: 3, div: 3, pow: 5 };
    var FN_SHOW = { asin: 'arcsin', acos: 'arccos', atan: 'arctg', tan: 'tg', cot: 'ctg', tanh: 'tgh' };
    var SUB_DIGITS = '₀₁₂₃₄₅₆₇₈₉';
    function astText(n, need) {
        var s = astInner(n);
        return (AST_PREC[n.k] || 9) < (need || 0) ? '(' + s + ')' : s;
    }
    function astGroup(n) { return n.k === 'num' || n.k === 'var' || n.k === 'const' ? astInner(n) : '(' + astText(n) + ')'; }
    function fnName(n) {
        if (n.f === 'logb') {
            var bs = typeof n.base === 'object'
                ? (K.isInt(n.base) ? String(n.base.n).replace(/\d/g, function (c) { return SUB_DIGITS[+c]; }) : '_(' + K.fmt(n.base) + ')')
                : (/^\d+$/.test(String(n.base)) ? String(n.base).replace(/\d/g, function (c) { return SUB_DIGITS[+c]; }) : '_(' + n.base + ')');
            return 'log' + bs;
        }
        return FN_SHOW[n.f] || n.f;
    }
    function astInner(n) {
        switch (n.k) {
            case 'num': if (n.lp) return '(' + K.fmt(n.v) + ')'; return n.dec ? String(K.toNum(n.v)).replace('.', ',') : K.fmt(n.v);
            case 'var': return n.v;
            case 'const': return n.v === 'pi' ? 'π' : 'e';
            case 'add': return astText(n.a, 1) + ' + ' + astText(n.b, n.b.k === 'neg' ? 3 : 1);
            case 'sub': return astText(n.a, 1) + ' − ' + astText(n.b, n.b.k === 'neg' ? 3 : 2);
            case 'neg': return '−' + astText(n.a, 3);
            case 'mul': { // [EN] nawias użytkownika zostaje: 2(1/n), nie 21/n; liczba po czymś — z kropką
                var bt = n.b.paren ? '(' + astText(n.b) + ')' : astText(n.b, 3);
                return astText(n.a, 3) + (n.implicit && !/^\d/.test(bt) ? '' : ' · ') + bt;
            }
            case 'div': return astText(n.a, n.a.k === 'div' ? 4 : 3) + '/' + astText(n.b, 4); // [EN] (1/4)/(5/6), nie 1/4/(5/6)
            case 'sqrt': return '√' + astGroup(n.a);
            case 'abs': return '|' + astText(n.a) + '|'; // [EN] moduł w nagłówku granicy (audyt #68)
            case 'fact': return astGroup(n.a) + '!'; // [EN] n! (tylko w zapisie; liczymy przez podstawienie t = n!)
            case 'fn': return fnName(n) + '(' + astText(n.a) + ')';
            case 'pow': {
                var b = n.b, a = n.a;
                if (b.k === 'num' && b.v.n === 1n && b.v.d >= 2n && b.v.d <= 4n) return '√∛∜'[Number(b.v.d) - 2] + astGroup(a);
                var exp = b.k === 'num' && K.isInt(b.v) && b.v.n >= 0n ? K.sup(b.v.n.toString())
                    : '^' + (b.k === 'var' || (b.k === 'num' && K.isInt(b.v) && b.v.n >= 0n) ? astInner(b) : '(' + astText(b) + ')');
                // [EN] sin²(x) tylko przy wykładniku-cyfrze; cos(x)^(1/x²), nie cos^(1/x²)(x)
                return a.k === 'fn' && exp.charAt(0) !== '^' ? fnName(a) + exp + '(' + astText(a.a) + ')' : astText(a, 6) + exp;
            }
        }
        throw new NotSupported();
    }
    function userLim(d, e) { // [EN] węzeł, którego nie umiemy wypisać → zapis silnika
        try { return limHead(d.v, d.target) + astText(K.parse(d.src), 2); } catch (x) { return limOf(d.v, d.target, e); }
    }
    function formatAnswer(ans) {
        if (ans.kind === 'inf') return { text: ans.sign > 0 ? '+∞' : '−∞', value: ans.sign > 0 ? Infinity : -Infinity };
        if (ans.kind === 'dne') return { text: 'granica nie istnieje', value: null };
        return { text: C.show(rationalize(fold(ans.e))), value: numVal(ans.e) };
    }
    // [EN] ∛2 · ∛4 → ∛8 → 2, 2^(2/3) · 4^(2/3) → 8^(2/3) → 4: pierwiastki liczb o tym samym stopniu łączymy w jeden
    //      (także w sumach w mianowniku), potem fold wyciąga pełne potęgi — 5b: 9/(4 + 4 + 4) = 3/4, nie 9/(2∛2 · ∛4 + …)
    function mergeRootFactors(fs) {
        var byDen = {}, out = [];
        fs.forEach(function (f) {
            if (f.b.k === 'num' && f.e.n > 0n && !K.isInt(f.e) && f.b.v.n > 0n) {
                var key = String(f.e.d);
                (byDen[key] = byDen[key] || []).push(f);
            } else out.push(f);
        });
        Object.keys(byDen).forEach(function (key) {
            var group = byDen[key];
            if (group.length === 1) { out.push(group[0]); return; }
            var P = ONE;
            group.forEach(function (f) { P = K.mul(P, K.powR(f.b.v, Number(f.e.n))); });
            out.push({ b: { k: 'num', v: P }, e: K.R(1n, BigInt(key)) });
        });
        return out;
    }
    function mergeRoots(e) {
        var merged = e.map(function (t) { return C.term(t.c, mergeRootFactors(t.fs)); });
        return fold(C.mapExpr(merged, function (a) { return a.k === 'sum' ? mergeRoots(a.s) : null; }));
    }
    function rationalize(e) { // [EN] 1/√3 → √3/3: pierwiastek liczby w mianowniku przenosimy do licznika
        try { e = mergeRoots(e); } catch (x) { /* nietypowy węzeł — zostaje jak było */ }
        return e.map(function (t) {
            var c = t.c, fs = t.fs.map(function (f) {
                if (f.b.k !== 'num' || f.e.n >= 0n || K.isInt(f.e)) return f;
                var whole = (-f.e.n + f.e.d - 1n) / f.e.d; // [EN] ceil(|e|)
                c = K.div(c, K.powR(f.b.v, Number(whole)));
                return { b: f.b, e: K.add(f.e, K.R(whole)) };
            });
            return C.term(c, fs);
        });
    }
    function agrees(ans, check) {
        if (!check) return false;
        if (ans.kind === 'inf') return check.kind === 'inf' && check.sign === ans.sign;
        if (ans.kind === 'dne') return check.kind === 'sides';
        if (check.kind !== 'num') return false;
        var v = numVal(ans.e), tol = Math.max(1e-9, 10 * (check.err || 0));
        return isFinite(v) && Math.abs(v - check.value) <= tol * (1 + Math.abs(check.value));
    }

    // ── Reguły ───────────────────────────────────────────────────────
    // [EN] formula = id wzoru ze słownika (js/step-formulas.js); fragment w ⟦…⟧ jest wtedy wyróżniony kolorem i do stuknięcia
    var ROOT_SIGN = { 2: '√', 3: '∛', 4: '∜' };
    function powNotes(math) { // [EN] 16^(3/4) = (∜16)³ = 2³ = 8 pod krokiem, gdy liczba z potęgą ułamkową znika w rachunku (S136)
        var out = [];
        math.replace(/(?<![\d)])(\d+)\^\((\d+)\/([234])\)/g, function (m, a, p, q) {
            var r = Math.round(Math.pow(Number(a), 1 / Number(q)));
            if (Math.pow(r, Number(q)) !== Number(a) || p === '1') return m;
            var val = Math.pow(r, Number(p)), row = m + ' = (' + ROOT_SIGN[q] + a + ')' + K.sup(p) + ' = ' + r + K.sup(p) + ' = ' + val;
            if (out.indexOf(row) < 0 && math.indexOf(row) < 0) out.push(row);
            return m;
        });
        // [EN] S142: 2² · 5⁵ = 4 · 3125 = 12500 i 12500/576 = (4 · 3125)/(4 · 144) = 3125/144 pod krokiem
        var DIG = '⁰¹²³⁴⁵⁶⁷⁸⁹', add = function (row) { if (out.indexOf(row) < 0) out.push(row); };
        if (/^→/.test(math)) {
            math.replace(/(?<![\d)^])\d+[²³⁴⁵⁶⁷⁸⁹](?: · \d+[²³⁴⁵⁶⁷⁸⁹])+/g, function (m) {
                var vals = m.split(' · ').map(function (x) { return Math.pow(Number(x.slice(0, -1)), DIG.indexOf(x.slice(-1))); }), prod = vals.reduce(function (p, x) { return p * x; }, 1);
                if (prod > 100 && prod < 1e12) add(m + ' = ' + vals.join(' · ') + ' = ' + prod);
                return m;
            });
            math.replace(/(?<![\d,^])(\d{3,})\/(\d{2,})(?![\d,])/g, function (m, p, q) {
                var a = Number(p), b = Number(q), g = a, r = b; while (r) { var tmp = g % r; g = r; r = tmp; }
                if (g > 1 && a < 1e12) add(m + ' = (' + g + ' · ' + a / g + ')/(' + g + ' · ' + b / g + ') = ' + a / g + (b / g === 1 ? '' : '/' + b / g));
                return m;
            });
        }
        // [EN] S170/U06: √8 = √(4 · 2) = 2√2, gdy dalej w rachunku stoi uproszczony pierwiastek; 2√2 · √2 = 2 · 2 = 4
        if (/^→/.test(math)) {
            math.replace(/(?<![\d∛∜])√(\d+)(?![\d(])/g, function (m, n0) {
                var k = Number(n0), a = 1;
                for (var d = Math.floor(Math.sqrt(k)); d > 1; d--) if (k % (d * d) === 0) { a = d; break; }
                var b = k / (a * a);
                if (a > 1 && b > 1 && new RegExp('(?<![\\d√])' + '\\d*' + '√' + b + '(?!\\d)').test(math)) add(m + ' = √(' + (a * a) + ' · ' + b + ') = ' + a + '√' + b);
                return m;
            });
            math.replace(/(\d+)√(\d+) · √\2(?!\d)/g, function (m, c, r) { add(m + ' = ' + c + ' · ' + r + ' = ' + Number(c) * Number(r)); return m; });
            // [EN] S171: ∜16 = ∜(2⁴) = 2, ∛27 = ∛(3³) = 3 — dokładny pierwiastek trzeciego i czwartego stopnia w rachunku
            math.replace(/([∛∜])(\d+)(?![\d(])/g, function (m, rs, n0) {
                var q = rs === '∛' ? 3 : 4, r = Math.round(Math.pow(Number(n0), 1 / q));
                if (r > 1 && Math.pow(r, q) === Number(n0)) add(m + ' = ' + rs + '(' + r + K.sup(String(q)) + ') = ' + r);
                return m;
            });
        }
        return out.length ? math + '\n' + out.join('\n') : math;
    }
    function singleParens(s) { // [EN] S159: 2n((1 + 3/n)) → 2n(1 + 3/n)
        for (var i = s.indexOf('(('); i >= 0; i = s.indexOf('((', i + 1)) {
            var close = function (from) { for (var d = 0, j = from; j < s.length; j++) { if (s[j] === '(') d++; else if (s[j] === ')' && !--d) return j; } return -1; };
            var out = close(i), inn = close(i + 1);
            if (out > 0 && inn === out - 1) { s = s.slice(0, i) + s.slice(i + 1, inn) + s.slice(out); i--; }
        }
        return s;
    }
    /**
     * Wiersz-uzasadnienie „X = … = Y” dopisany pod krokiem, gdy Y stoi już wyżej (zrzut Mateusza 2026-12-02:
     * √(n⁴ + 10n³ + 21n²) użyte w rachunku, a skąd się wzięło — dopiero pod wynikiem). Przenosimy go pod linię,
     * która Y używa: tam Y staje się ⟪fragmentem⟫, a wiersz jego szczegółem ↳n (stuknięcie / „Wszystkie szczegóły”).
     * Bez miejsca na ⟪⟫ wiersz staje zwyczajnie zaraz pod tą linią.
     */
    function attachRows(math) {
        var norm = function (s) { return s.replace(/[⟦⟧⦃⦄⦅⦆⦇⦈⟪⟫\s]/g, ''); };
        var W = /[\w.,²³⁴⁵⁶⁷⁸⁹]/;
        var spot = function (t, y) { // [EN] poza ⟦⟧ ⟪⟫ ⦃⦄ ⦅⦆ ⦇⦈ i nie w środku liczby / wyrazu (2√(…) wolno, 12500 w 112500 nie)
            for (var from = 0, at; (at = t.indexOf(y, from)) >= 0; from = at + 1) {
                var pre = t.slice(0, at), post = t.slice(at + y.length);
                var open = (pre.match(/[⟦⟪⦃⦅⦇]/g) || []).length - (pre.match(/[⟧⟫⦄⦆⦈]/g) || []).length;
                if (!open && !(W.test(pre.slice(-1)) && W.test(y[0])) && !(W.test(post[0] || '') && W.test(y.slice(-1)))) return at;
            }
            return -1;
        };
        var L = [];
        math.split('\n').forEach(function (l) { // [EN] linia + jej szczegóły; istniejące ↳n zostają przy swojej linii
            if (/^↳\d+ /.test(l) && L.length) L[L.length - 1].det.push({ text: l.replace(/^↳\d+ /, ''), old: Number(/^↳(\d+)/.exec(l)[1]) });
            else L.push({ text: l, det: [] });
        });
        var moved = false;
        for (var i = 1; i < L.length; i++) {
            var pcs = L[i].text.split(' = ');
            if (/^(= |→ |lim\()/.test(L[i].text) || pcs.length < 2 || L[i].det.length) continue;
            var x = pcs[0], y = pcs[pcs.length - 1], host = -1, j;
            var has = function (k, s) { return norm(L[k].text).indexOf(norm(s)) >= 0; };
            // [EN] gospodarz: linia z X i Y (2/n^(3/2 − 1) = 2/n^(1/2)), inaczej pierwsza z Y; krótkie Y bez X to przypadek
            for (j = 0; j < i && host < 0; j++) if (has(j, y) && has(j, x)) host = j;
            for (j = 0; j < i && host < 0 && norm(y).length >= 4; j++) if (has(j, y)) host = j;
            if (host < 0) continue;
            var h = L[host], at = spot(h.text, y), frag = null;
            if (at >= 0) {
                frag = (h.text.slice(0, at).match(/⟪/g) || []).length; // [EN] który ⟪ w tej linii
                h.det.forEach(function (d) { if (d.frag != null && d.frag >= frag) d.frag++; });
                // [EN] Y wypełnia cały nawias: ⟪⟫ obejmuje nawias, inaczej rysunek go gubi (log₄(⟪…⟫) → log₄ 4^(…));
                // cały licznik / mianownik /(…) zostaje w środku — tam grupuje kreska ułamkowa
                var a0 = at, a1 = at + y.length;
                if (h.text[a0 - 1] === '(' && h.text[a1] === ')' && h.text[a0 - 2] !== '/' && h.text[a1 + 1] !== '/') {
                    a0--; a1++;
                    while (a0 > 0 && /[A-Za-z₀-₉√∛∜]/.test(h.text[a0 - 1])) a0--; // [EN] nazwa funkcji razem z nawiasem: ⟪log₄(…)⟫, nie log₄⟪(…)⟫
                }
                h.text = h.text.slice(0, a0) + '⟪' + h.text.slice(a0, a1) + '⟫' + h.text.slice(a1);
            }
            h.det.push({ text: L[i].text, frag: frag });
            L.splice(i--, 1);
            moved = true;
        }
        if (!moved) return math;
        var n = 0, out = [];
        L.forEach(function (ml) { // [EN] ⟪ numerowane od nowa w kolejności zapisu; szczegóły każdej linii zaraz pod nią
            var first = n + 1, byOld = {}, k = 0;
            n += (ml.text.match(/⟪/g) || []).length;
            out.push(ml.text);
            var rows = ml.det.map(function (d) {
                if (d.old != null) { if (!byOld[d.old]) byOld[d.old] = 0; } // [EN] stare ↳ zachowują swoją kolejność fragmentów
                return d;
            });
            var olds = Object.keys(byOld).map(Number).sort(function (a, b) { return a - b; });
            var newFrags = rows.filter(function (d) { return d.frag != null; }).map(function (d) { return d.frag; });
            // [EN] numer fragmentu w linii: indeksy wolne od nowych ⟪ dostają stare ↳ po kolei
            var free = [];
            for (k = 0; k < n - first + 1; k++) if (newFrags.indexOf(k) < 0) free.push(k);
            rows.forEach(function (d) { d.num = d.old != null ? first + free[olds.indexOf(d.old)] : d.frag != null ? first + d.frag : 0; });
            rows.slice().sort(function (a, b) { return (a.num || 1e9) - (b.num || 1e9); })
                .forEach(function (d) { out.push(d.num ? '↳' + d.num + ' ' + d.text : d.text); });
        });
        return out.join('\n');
    }
    function line(log, label, math, formula, extra) {
        if (log && typeof math === 'string') math = attachRows(powNotes(singleParens(math)));
        if (log) log.push(Object.assign(formula ? { label: label, math: math, formula: typeof formula === 'string' ? { id: formula } : formula } : { label: label, math: math }, extra));
    }
    function isFiniteTarget(t) { return t.at !== 'inf' && t.at !== '-inf'; }
    function decAt(t) { // [EN] punkt jako dokładna liczba dziesiętna: 1/3 dzielone w Decimal, nie 0,333… z double (S163)
        var D0 = Dec(), s = String(t.src != null ? t.src : t.at), fr = /^(-?\d+)\/(\d+)$/.exec(s);
        return fr ? new D0(fr[1]).div(fr[2]) : new D0(s);
    }
    function pointExpr(t) { // [EN] punkt docelowy jako dokładna liczba (ułamek dziesiętny → wymierny)
        return C.fromAst(K.parse(String(t.src != null ? t.src : t.at)));
    }
    function substitute(e, v, valueExpr) {
        return C.mapExpr(e, function (a) { return a.k === 'var' && a.v === v ? valueExpr : null; });
    }

    // ── Rachunek w kroku „Podstawiamy x = a”: wstawione liczby → wartości wyrazów → sumy policzone ──
    function astHasSum(n) { return n.k === 'add' || n.k === 'sub' || !!((n.a && astHasSum(n.a)) || (n.b && astHasSum(n.b))); }
    function intRoot(x, q) { // [EN] całkowity pierwiastek q-tego stopnia z x ≥ 0 albo null
        if (x > 1000000000000000n) return null;
        var g = BigInt(Math.round(Math.pow(Number(x), 1 / q)));
        for (var c = g - 1n; c <= g + 1n; c++) if (c >= 0n && c ** BigInt(q) === x) return c;
        return null;
    }
    function exactPow(a, e) { // [EN] a^(p/q), gdy wynik jest wymierny (√9, 8^(2/3), 16^(3/4)); inaczej null
        if (e.d === 1n || e.d > 8n || (e.n < 0n ? -e.n : e.n) > 64n) return null;
        var q = Number(e.d), neg = a.n < 0n;
        if (neg && q % 2 === 0) return null;
        var rn = intRoot(neg ? -a.n : a.n, q), rd = intRoot(a.d, q);
        if (rn === null || rd === null || rn === 0n && e.n < 0n) return null;
        return K.powR(K.R(neg ? -rn : rn, rd), Number(e.n));
    }
    var ZERO_FN = { sin: 0, cos: 1, tg: 0, tan: 0, arcsin: 0, arctg: 0, arctan: 0, sinh: 0, tgh: 0, tanh: 0, cosh: 1, exp: 1 };
    function astValue(n) { // [EN] dokładna wartość wymierna albo null (pierwiastki, funkcje, zmienna, dzielenie przez 0)
        try {
            var a = n.a && astValue(n.a), b = n.b && astValue(n.b);
            switch (n.k) {
                case 'num': return n.v;
                case 'neg': return a && K.neg(a);
                case 'add': return a && b && K.add(a, b);
                case 'sub': return a && b && K.sub(a, b);
                case 'mul': return a && b && K.mul(a, b);
                case 'div': return a && b && !K.isZero(b) ? K.div(a, b) : null;
                case 'pow': return a && b && K.isInt(b) && b.n >= 0n && b.n <= 64n ? K.powR(a, Number(b.n)) : a && b ? exactPow(a, b) : null;
                case 'sqrt': return a && exactPow(a, K.R(1, 2));
                case 'fn': return a && K.isZero(a) && ZERO_FN[n.f] != null ? K.R(ZERO_FN[n.f]) : null; // [EN] cos(0) = 1 widoczne (S168)
            }
        } catch (x) { /* [EN] 0^(−1) itp. — brak wartości */ }
        return null;
    }
    function astNum(r, paren) { return { k: 'num', v: r, lp: paren && (r.n < 0n || r.d !== 1n) }; }
    function astSigns(n) { // [EN] 8 + (−4) → 8 − 4
        if ((n.k === 'add' || n.k === 'sub') && n.b.k === 'num' && !n.b.lp && n.b.v.n < 0n)
            return { k: n.k === 'add' ? 'sub' : 'add', a: n.a, b: astNum(K.neg(n.b.v)) };
        return n;
    }
    function parenLead(n, pr) { // [EN] −(−4) · 11: ujemna liczba na początku iloczynu/ilorazu po minusie też w nawiasie
        if ((n.k === 'mul' || n.k === 'div') && n.a) return Object.assign({}, n, { a: parenLead(n.a, pr) });
        return pr(n);
    }
    function astMap(n, f) { // [EN] kopia drzewa z f(dziecko) w miejscu a/b
        var out = Object.assign({}, n);
        if (n.a) out.a = f(n.a, 'a');
        if (n.b) out.b = f(n.b, 'b');
        out = astSigns(out);
        var pr = function (x, need) { return x && x.k === 'num' && !x.lp && (x.v.n < 0n || need === 2 && x.v.d !== 1n) ? Object.assign({}, x, { lp: true }) : x; };
        if (out.k === 'mul') out.b = pr(out.b);
        else if (out.k === 'pow') out.a = pr(out.a, 2);
        else if (out.k === 'div') { // [EN] (3/2)/2, nie 3/2/2
            out.b = pr(out.b, 2);
            if (out.a.k === 'num' && !out.a.lp && out.a.v.d !== 1n) out.a = Object.assign({}, out.a, { lp: true });
        }
        else if (out.k === 'sub') out.b = parenLead(out.b, pr);
        else if (out.k === 'add' && (out.b.k === 'mul' || out.b.k === 'div')) out.b = parenLead(out.b, pr);
        else if (out.k === 'neg') out.a = parenLead(out.a, pr);
        return out;
    }
    function plugVar(n, v, pt, ctx) { // [EN] zmienna → liczba punktu; nawias, gdy liczba ujemna/ułamkowa stoi pod potęgą, po minusie, w iloczynie
        if (n.k === 'var') return n.v === v ? astNum(pt, ctx !== 'add' && ctx !== 'fn' && ctx !== 'root' && ctx !== 'subA' && (pt.n < 0n || ctx !== 'addB')) : n;
        if (!n.a) return n;
        var c = n.k === 'sub' ? ['subA', 'sub'] : n.k === 'add' ? ['add', 'addB'] : n.k === 'fn' || n.k === 'sqrt' ? ['fn', 'fn'] : n.k === 'pow' ? ['pow', 'fn'] : [n.k, n.k];
        var out = astMap(n, function (x, s) { return plugVar(x, v, pt, s === 'a' ? c[0] : c[1]); });
        if (out.k === 'mul') out.implicit = false;
        return out;
    }
    function plugRadicands(n) { // [EN] suma pod pierwiastkiem / w podstawie potęgi ułamkowej: √(3 + 1) → √4
        var rad = n.k === 'sqrt' ? 'a' : n.k === 'pow' && astValue(n.b) && astValue(n.b).d !== 1n ? 'a' : null;
        if (rad && astHasSum(n.a)) {
            var inner = plugValues(n.a); // [EN] S168: √(1 − 4 · 0²) = √(1 − 0), dopiero potem √1
            if (astText(inner) !== astText(n.a)) return Object.assign({}, n, { a: inner });
            var r = astValue(n.a); if (r) return Object.assign({}, n, { a: astNum(r) });
        }
        return n.a ? astMap(n, plugRadicands) : n;
    }
    function plugValues(n) { // [EN] każdy fragment bez dodawania → jedna liczba
        // [EN] S168: najpierw części: 3/(18 · (−2/3)) = 3/(−12), 3 · cos(0) = 3 · 1 (nie od razu wynik)
        var part = function (x) { return x && x.k !== 'num'; };
        // [EN] S135: 2 · (1/2)² = 2 · 1/4 — potęga ułamka liczona osobno przed mnożeniem
        var fracPow = function (x) { if (!x || x.k !== 'pow') return false; var b = astValue(x.a); return !!b && b.d !== 1n; };
        var split = n.k === 'div' ? part(n.a) || part(n.b) : n.k === 'fn' ? part(n.a) : n.k === 'mul' && ((n.a && n.a.k === 'fn') || (n.b && n.b.k === 'fn') || fracPow(n.a) || fracPow(n.b));
        if (!astHasSum(n) && n.k !== 'num' && !split) { var r = astValue(n); if (r) return astNum(r); }
        return n.a ? astMap(n, plugValues) : n;
    }
    function astProdOfSum(n) { // [EN] iloczyn/iloraz/potęga z sumą w środku, gdziekolwiek w drzewie
        if ((n.k === 'mul' || n.k === 'div' || n.k === 'pow') && (astHasSum(n.a) || astHasSum(n.b))) return true;
        return !!((n.a && astProdOfSum(n.a)) || (n.b && astProdOfSum(n.b)));
    }
    function plugSumVals(n) { // [EN] każda suma → liczba, ale iloczyny i ilorazy jeszcze niepomnożone: 32 · (−3); suma z iloczynem sum: najpierw wnętrza
        if ((n.k === 'add' || n.k === 'sub') && astHasSum(n) && !astProdOfSum(n)) { var r = astValue(n); if (r) return astNum(r); }
        return n.a ? astMap(n, plugSumVals) : n;
    }
    function plugSums(n) { // [EN] sumy policzone; ułamek zostaje nieskrócony (−20/5), licznik i mianownik osobno
        if (n.k === 'div') {
            var a = astValue(n.a), b = astValue(n.b);
            if (a && b && !K.isZero(b)) return { k: 'div', a: astNum(a, a.d !== 1n), b: astNum(b, true) };
        }
        if (astHasSum(n) && !astProdOfSum(n)) { var r = astValue(n); if (r) return astNum(r); }
        return n.a ? astMap(n, plugSums) : n;
    }
    function bare(s) { return s.replace(/[()]/g, ''); } // [EN] krok różniący się tylko nawiasami nie jest krokiem
    // [EN] S168: po skróceniu widać, co zostało, i skąd prostsza postać: 3/(9x − 6) = 3/(3(3x − 2)) = 1/(3x − 2), 3x/3 = x
    function cutChain(up, dn, f, head, fin) {
        var once = function (s) { var p = s.split(f); return p.length === 2 && !/^[⁰¹²³⁴⁵⁶⁷⁸⁹]/.test(p[1]); }; // [EN] (x + 1)² — bez rozpisu
        if (!once(up) || !once(dn)) return fin;
        var tidy = function (s) { s = s.replace(f, ''); while (/^\((\([^()]*\)|[^()]*)\)$/.test(s)) s = s.slice(1, -1); return s; };
        var u = tidy(up), d = tidy(dn);
        u = u === '' ? '1' : u === '−' ? '−1' : u;
        if (d !== '' && / [+−] /.test(u)) u = '(' + u + ')'; // [EN] (x² + x + 1)/(x + 1), nie x² + x + 1/(x + 1)
        var dw = d === '' ? '' : /^[\w.]+$/.test(d) && !/^\d+[a-z]/.test(d) ? d : '(' + d + ')';
        var left = head + u + (dw ? '/' + dw : ''), steps = [left];
        var pr = /^\((\d+) · (\d+)\)$/.exec(dw); // [EN] 2x/(3 · 2) = 2x/6
        if (pr) steps.push(head + u + '/' + (Number(pr[1]) * Number(pr[2])));
        // [EN] wspólny dzielnik współczynników mianownika: 9x − 6 = 3(3x − 2)
        var terms = /^\d+$/.test(u) && /^[^()]+$/.test(d) ? d.split(/ [+−] /) : [];
        var cs = terms.map(function (x) { var m = /^(\d*)([a-z][a-z⁰¹²³⁴⁵⁶⁷⁸⁹]*)?$/.exec(x); return m ? Number(m[1] || (m[2] ? 1 : NaN)) : NaN; });
        var g = cs.length > 1 && cs.every(function (c) { return c > 0; }) ? cs.reduce(function (a, b) { while (b) { var r = a % b; a = b; b = r; } return a; }) : 1;
        if (g > 1 && Number(u) % g === 0) {
            var i = 0, inner = d.replace(/(^|[+−] )(\d*)([a-z][a-z⁰¹²³⁴⁵⁶⁷⁸⁹]*)?(?= |$)/g, function (_m, p, c, x) { var n = cs[i++] / g; return p + (n === 1 && x ? '' : n) + (x || ''); });
            steps.push(head + u + '/(' + g + '(' + inner + '))');
        }
        var flat = function (s) { return s.replace(/[()\s]/g, ''); };
        if (flat(left) === flat(fin)) return fin;
        steps.push(fin);
        steps = steps.filter(function (s, k) { return !k || flat(s) !== flat(steps[k - 1]); });
        return steps.join(' = ');
    }
    function plugSteps(e, v, t, at, text) { // [EN] kolejne zapisy po „=” (bez wyniku końcowego), bez sąsiednich powtórzeń; text = zapis e, gdy inny niż C.show
        var out = [];
        try {
            var cur = plugVar(K.parse(text || C.show(e)), v, C.numberOf(pointExpr(t)), 'root');
            [function (x) { return x; }, plugRadicands, plugValues, plugValues, plugSumVals, function (x) { return x.k === 'add' || x.k === 'sub' ? plugValues(x) : x; }, plugSums].forEach(function (f) {
                cur = f(cur);
                var s = astText(cur);
                if (!out.length || bare(out[out.length - 1]) !== bare(s)) out.push(s);
            });
        } catch (x) { /* [EN] nie umiemy wypisać — zostaje sam wynik */ }
        out.push(C.show(at));
        out = out.filter(function (s, i) { return i === out.length - 1 || !/^\d+\/1$/.test(s); }); // [EN] 2/√1 = 2, bez „= 2/1”
        return out.filter(function (s, i) { return !i || bare(s) !== bare(out[i - 1]); });
    }
    function numberSteps(text, final) { // [EN] zapis z samymi liczbami → kolejne poziomy rachunku aż do wyniku (√4 = 2, potem sumy)
        var out = [text];
        try {
            var cur = K.parse(text);
            [plugRadicands, plugValues, plugSumVals, function (x) { return x.k === 'add' || x.k === 'sub' ? plugValues(x) : x; }, plugSums].forEach(function (f) {
                cur = f(cur);
                var s = astText(cur);
                if (bare(out[out.length - 1]) !== bare(s)) out.push(s);
            });
        } catch (x) { /* [EN] nie umiemy wypisać — zostaje sam wynik */ }
        // [EN] ∛4∛16 = ∛64, 4^(2/3) · 2^(2/3) = 8^(2/3): jeden pierwiastek, który da się policzyć (S3)
        var merged = out[out.length - 1].replace(/([∛∜])(\d+)\1(\d+)(?!\d)/g, function (_m, r, a, b) { return r + (Number(a) * Number(b)); })
            .replace(/(\d+)\^\((\d+\/\d+)\) · (\d+)\^\(\2\)/g, function (_m, a, e, b) { return (Number(a) * Number(b)) + '^(' + e + ')'; });
        if (merged !== out[out.length - 1]) {
            out.push(merged);
            try {
                var mAst = plugValues(K.parse(merged)), mv = astText(mAst), ms = astText(plugSums(mAst));
                if (bare(mv) !== bare(merged)) out.push(mv);
                if (bare(ms) !== bare(out[out.length - 1])) out.push(ms);
            } catch (x) { /* zostaje */ }
        }
        var sq = out[out.length - 1].replace(/√(\d+)√\1(?!\d)/g, '$1'); // [EN] √2√2 = 2 (S6: liczba wyciągnięta spod pierwiastka wraca)
        if (sq !== out[out.length - 1]) { out.push(sq); try { var c2 = plugSums(plugValues(K.parse(sq))), s2 = astText(c2); if (bare(s2) !== bare(sq)) out.push(s2); } catch (x) { /* zostaje */ } }
        var twice = out[out.length - 1].replace(/√(\d+) \+ √\1(?!\d)/g, '2√$1'); // [EN] √2 + √2 = 2√2
        if (twice !== out[out.length - 1]) out.push(twice);
        // [EN] √8 = 2√2 wewnątrz zapisu: 12√2/(2√8) = 12√2/(4√2), dopiero potem wynik
        var simp = out[out.length - 1].replace(/(\d*)√(\d+)(?![\d(])/g, function (m0, c0, k0) {
            var k = Number(k0), a = 1;
            for (var d = Math.floor(Math.sqrt(k)); d > 1; d--) if (k % (d * d) === 0) { a = d; break; }
            if (a === 1 || k / (a * a) === 1) return m0;
            return (Number(c0 || 1) * a) + '√' + (k / (a * a));
        });
        if (simp !== out[out.length - 1]) out.push(simp);
        var q2 = /^(−?)(\d+)\/\((\d+)√(\d+)\)$/.exec(out[out.length - 1]); // [EN] 12/(2√3) = 6/√3
        if (q2) { // [EN] S142: wspólny dzielnik licznika i liczby przy pierwiastku: −6/(4√2) = −3/(2√2)
            var ga = Number(q2[2]), gb = Number(q2[3]), gg = ga; for (var gy = gb; gy;) { var gr = gg % gy; gg = gy; gy = gr; }
            if (gg > 1) {
                out.push(q2[1] + '(' + gg + ' · ' + (ga / gg) + ')/(' + gg + (gb / gg === 1 ? '' : ' · ' + (gb / gg)) + '√' + q2[4] + ')'); // [EN] S171: skąd skrócenie
                out.push(q2[1] + (ga / gg) + (gb / gg === 1 ? '/√' + q2[4] : '/(' + (gb / gg) + '√' + q2[4] + ')'));
            }
        }
        var q3 = /^(−?)(\d+)\/\((\d+)√(\d+)\)$/.exec(out[out.length - 1]); // [EN] −3/(2√2) = −3√2/(2√2 · √2) = −3√2/4
        if (q3 && /√/.test(final)) {
            out.push(q3[0] + ' · √' + q3[4] + '/√' + q3[4]); // [EN] S171: mnożę przez √2/√2 — nazwane w zapisie
            out.push(q3[1] + (q3[2] === '1' ? '' : q3[2]) + '√' + q3[4] + '/(' + q3[3] + '√' + q3[4] + ' · √' + q3[4] + ')');
            out.push(q3[1] + (q3[2] === '1' ? '' : q3[2]) + '√' + q3[4] + '/' + (Number(q3[3]) * Number(q3[4])));
        }
        // [EN] S142: 7√15/(15√7) = 7√15 · √7/(15√7 · √7) = 7√15 · √7/(15 · 7) — usuwanie niewymierności z pierwiastkiem na górze
        var q4 = /^(−?)(\d*)√(\d+)\/\((\d+)\(?√(\d+)\)?\)$/.exec(out[out.length - 1]);
        if (q4 && /√/.test(final)) {
            out.push(q4[1] + q4[2] + '√' + q4[3] + '/(' + q4[4] + '√' + q4[5] + ')');
            out.push(q4[1] + q4[2] + '√' + q4[3] + ' · √' + q4[5] + '/(' + q4[4] + '√' + q4[5] + ' · √' + q4[5] + ')');
            out.push(q4[1] + q4[2] + '√' + q4[3] + ' · √' + q4[5] + '/(' + q4[4] + ' · ' + q4[5] + ')');
        }
        var q5 = /^(−?)√(\d+)\/√(\d+)$/.exec(out[out.length - 1]); // [EN] √7/√15 = √7 · √15/(√15 · √15) (S142)
        if (q5 && /√/.test(final)) out.push(q5[1] + '√' + q5[2] + ' · √' + q5[3] + '/(√' + q5[3] + ' · √' + q5[3] + ')');
        var m = /^(−?)(\d*)\/√(\d+)$/.exec(out[out.length - 1]); // [EN] 1/√3 = √3/(√3 · √3) = √3/3: skąd √3 na górze
        if (m && /√/.test(final)) {
            out.push(m[0] + ' · √' + m[3] + '/√' + m[3]);
            out.push(m[1] + (m[2] === '1' ? '' : m[2]) + '√' + m[3] + '/(√' + m[3] + ' · √' + m[3] + ')');
            out.push(m[1] + (m[2] === '1' ? '' : m[2]) + '√' + m[3] + '/' + m[3]); // [EN] 7/√7 = 7√7/7 = √7 (S142)
        }
        if (bare(out[out.length - 1]) !== bare(final)) out.push(final);
        return out;
    }
    var _noConstInf = false; // [EN] true: wariant bez skrótu [c/∞] = 0 (dawne zakończenie)
    /** @type {any[]} reguły różnych kształtów; RULES.push dokłada dalsze */
    var RULES = [
        { // [EN] bez zmiennej: granica stałej to ta stała
            name: 'constant',
            test: function (e, v) { return !C.hasVar(e, v); },
            apply: function (e) {
                if (!isFinite(numVal(e))) throw new NotSupported();
                return { kind: 'num', e: e };
            }
        },
        { // [EN] funkcja ciągła w punkcie: podstawiamy
            name: 'substitution',
            test: function (e, v, t) { return isFiniteTarget(t); },
            apply: function (e, v, t, log) {
                var pt = pointExpr(t);
                // [EN] każdy czynnik liczony LICZBOWO w punkcie: ln(0), ctg(0) to nie liczby, a ln 0 − ln 0
                // nie wolno skrócić symbolicznie; mianownik ≠ 0 (∛8 − 2 to zero, choć nie wygląda)
                var D0 = Dec(), env0 = {};
                env0[v] = decAt(t);
                e.forEach(function (term) {
                    term.fs.forEach(function (f) {
                        var r0 = valueAt(function () { return evalDec(C.atomExpr(f.b), env0); }, null);
                        if (!r0) throw new NotSupported();
                        if (f.e.n < 0n && r0.abs().lt(1e-12)) throw new NotSupported();
                    });
                });
                var at = fold(substitute(e, v, pt));
                var val = numVal(at);
                if (C.hasVar(at, v) || !isFinite(val)) throw new NotSupported();
                line(log, 'Podstawiamy ' + v + ' = ' + targetText({ at: t.at, src: t.src, side: 0 }), limOf(v, t, e) + ' = ' + plugSteps(e, v, t, at).join(' = '));
                return { kind: 'num', e: at };
            }
        },
        { // [EN] stała / (coś → ±∞) = 0 od razu, jak „ciągi wzorcowe” z wykładu (6/(√(n+7) + √(n+1)) po sprzężeniu)
            name: 'constOverInf',
            test: function (e, v, t) {
                if (_noConstInf || isFiniteTarget(t)) return false;
                var f = splitFraction(e);
                return C.hasVar(f.D, v) && !C.hasVar(f.N, v);
            },
            apply: function (e, v, t, log) {
                var f = splitFraction(e), m = constOverInfMath(v, t, C.show(e), C.show(f.N), f.D);
                if (!m) throw new NotSupported();
                line(log, 'Podstawiamy ' + v + ' → ' + targetText(t), m);
                return { kind: 'num', e: [] };
            }
        }
    ];
    // [EN] „lim … = [c/∞] = 0” — jeden zapis dla reguły constOverInf i dla quickPlug; null, gdy mianownik nie ucieka do ±∞
    function constOverInfMath(v, t, exprTxt, cTxt, D) {
        var lb = numericLimit(D, v, t);
        if (!lb || lb.kind !== 'inf') return null;
        return limHead(v, t) + exprTxt + ' = [' + cTxt + '/' + (lb.sign < 0 ? '(−∞)' : '∞') + '] = 0';
    }
    // ── Rozbiór na licznik i mianownik ─────────────────────────────────
    function splitFraction(e) {
        if (e.length !== 1) return { N: e, D: C.num(ONE) };
        var t = e[0], up = [], down = [];
        t.fs.forEach(function (f) {
            if (f.e.n < 0n) down.push({ b: f.b, e: K.neg(f.e) }); else up.push(f);
        });
        return { N: [C.term(t.c, up)], D: down.length ? [C.term(ONE, down)] : C.num(ONE) };
    }
    function isOne(e) { return C.isNumber(e) && K.eq(C.numberOf(e), ONE); }
    /* (√2)² i ∛3·3^(2/3) zostają w wyrażeniu jako „liczba do potęgi całkowitej”, więc
       4n² − 2·2n² się nie skraca. Liczby z wykładnikiem całkowitym wracają do współczynnika. */
    function rootOut(k, d) { // [EN] największe m z mᵈ | k (√8 → 2√2); k całkowite dodatnie
        if (k > 1000000n) return 1n;
        for (var m = BigInt(Math.floor(Math.pow(Number(k), 1 / d) + 1e-9)); m > 1n; m--) {
            if (k % (m ** BigInt(d)) === 0n) return m;
        }
        return 1n;
    }
    function fold(e) {
        return e.reduce(function (acc, t) {
            var c = t.c, fs = [], sums = {};
            t.fs.forEach(function (f) {
                if (f.b.k === 'num' && K.isInt(f.e)) {
                    var pw = K.powR(f.b.v, Number(f.e.n < 0n ? -f.e.n : f.e.n));
                    c = f.e.n < 0n ? K.div(c, pw) : K.mul(c, pw);
                    return;
                }
                if (f.b.k === 'num' && f.b.v.d === 1n && f.b.v.n > 1n) { // [EN] √8 = 2√2
                    var d = Number(f.e.d), m = rootOut(f.b.v.n, d);
                    if (m > 1n) {
                        var mp = K.powR(K.R(m), Number(f.e.n < 0n ? -f.e.n : f.e.n));
                        c = f.e.n < 0n ? K.div(c, mp) : K.mul(c, mp);
                        var restN = f.b.v.n / (m ** BigInt(d));
                        if (restN > 1n) fs.push({ b: { k: 'num', v: K.R(restN) }, e: f.e });
                        return;
                    }
                }
                if (f.b.k === 'sum' && !K.isInt(f.e)) { // [EN] √a·√b = √(ab): jeden pierwiastek do sprzężenia
                    var key = K.fmt(f.e);
                    sums[key] = sums[key] ? { s: C.expandExpr(C.cMul(sums[key].s, fold(f.b.s))), e: f.e, many: true } : { s: fold(f.b.s), e: f.e };
                    return;
                }
                if (f.b.k === 'sum') {
                    var inner = fold(f.b.s);
                    if (C.isNumber(inner) && K.isInt(f.e) && !K.isZero(C.numberOf(inner))) { // [EN] (32)⁻¹ → 1/32
                        var q = K.powR(C.numberOf(inner), Number(f.e.n < 0n ? -f.e.n : f.e.n));
                        c = f.e.n < 0n ? K.div(c, q) : K.mul(c, q);
                    } else fs.push({ b: { k: 'sum', s: inner }, e: f.e });
                } else fs.push(f);
            });
            var out = fs.length ? C.cMul(C.num(c), C.atomsProduct(fs)) : C.num(c);
            Object.keys(sums).forEach(function (k2) {
                var sm = sums[k2];
                out = C.cMul(out, sm.many ? C.cPow(sm.s, sm.e) : C.atomsProduct([{ b: { k: 'sum', s: sm.s }, e: sm.e }]));
            });
            return C.cAdd(acc, out);
        }, []);
    }

    /* Wyłączanie najwyższej potęgi przy v → ±∞. Z u = sign·v (u → +∞):
       pull(e) = { p, rest, c } gdzie e = u^p · rest, a rest → c (stała ≠ 0, dokładnie).
       Skrócenie się najwyższych potęg w sumie (∞ − ∞) → NotSupported (to robota innych reguł). */
    function uPow(v, sign, q) { // [EN] u^q wyrażone przez v
        if (sign > 0) return C.cPow(C.variable(v), q);
        if (!K.isInt(q)) throw new NotSupported();
        var r = C.cPow(C.variable(v), q);
        return q.n % 2n === 0n ? r : C.cNeg(r);
    }
    function pullTerm(t, v, sign) {
        var p = K.ZERO, rest = C.num(t.c), c = C.num(t.c);
        // [EN] iloczyn kilku nawiasów: każdy czynnik osobno, potem suma wykładników (S8)
        var many = t.fs.filter(function (f) { return f.b.k === 'sum' && C.hasVar(f.b.s, v) && K.isInt(f.e) && f.e.n > 0n; }).length > 1, pows = [];
        t.fs.forEach(function (f) {
            var a = f.b, r = f.e;
            if (a.k === 'var' && a.v === v) {
                p = K.add(p, r);
                if (sign < 0) {
                    if (!K.isInt(r)) throw new NotSupported();
                    if (r.n % 2n !== 0n) { rest = C.cNeg(rest); c = C.cNeg(c); }
                }
                return;
            }
            if (a.k === 'sum' && C.hasVar(a.s, v)) {
                var inner = pullExpr(a.s, v, sign);
                var rootSym = { 2: '√', 3: '∛', 4: '∜' }[Number(r.d)];
                // [EN] zapis wyciągania spod pierwiastka: √(4n² + 3) = √(n²(4 + 3/n²)) = n√(4 + 3/n²) (S14)
                if (_pulls && rootSym && r.n === 1n && !K.isZero(inner.p) && a.s.length > 1) {
                    var under = rootSym + '(' + pulledText(v, sign, inner) + ')', uo = uText(v, sign, K.mul(inner.p, r)), out = uo + (/[√∛∜]/.test(uo) ? ' · ' : '') + rootSym + C.paren(inner.rest).replace(/^(?!\()(.*)$/, '($1)');
                    var row = C.show(C.cPow([C.term(ONE, [{ b: a, e: ONE }])], r)) + ' = ' + under + ' = ' + out;
                    if (!_pulls.some(function (x) { return x.row === row; })) _pulls.push({ kind: 'root', row: row });
                }
                if (_pulls && sign > 0 && rootSym && r.n > 1n && !K.isZero(inner.p) && a.s.length > 1) { // [EN] S137: (n³ + 8n²)^(2/3) = (n³(1 + 8/n))^(2/3) = n²(1 + 8/n)^(2/3)
                    var ex = '^(' + K.fmt(r) + ')', rowP = '(' + C.show(a.s) + ')' + ex + ' = (' + pulledText(v, sign, inner) + ')' + ex + ' = (' + uText(v, sign, inner.p) + ')' + ex + ' · ' + C.paren(inner.rest).replace(/^(?!\()(.*)$/, '($1)') + ex + ' = ' + uText(v, sign, K.mul(inner.p, r)) + C.paren(inner.rest).replace(/^(?!\()(.*)$/, '($1)') + ex;
                    if (!_pulls.some(function (x) { return x.row === rowP; })) _pulls.push({ kind: 'root', row: rowP });
                    var rowE = '(' + uText(v, sign, inner.p) + ')' + ex + ' = ' + v + '^(' + K.fmt(inner.p) + ' · ' + K.fmt(r) + ') = ' + uText(v, sign, K.mul(inner.p, r)); // [EN] S171: (n³)^(2/3) = n^(3 · 2/3) = n²
                    if (!_pulls.some(function (x) { return x.row === rowE; })) _pulls.push({ kind: 'root', row: rowE });
                }
                if (_pulls && many && K.isInt(r) && r.n > 0n && !K.isZero(inner.p)) {
                    var one = K.eq(r, ONE), sup = one ? '' : K.sup(r.n.toString());
                    // [EN] S171: każdy wyraz nawiasu dzielony przez wyłączoną potęgę: (n(3n/n + 1/n))², jak przy pojedynczym nawiasie
                    var du = uText(v, sign, inner.p), dparts = a.s.map(function (t2, i2) { var s2 = C.show([t2]), ng = s2[0] === '−'; return (i2 ? (ng ? ' − ' : ' + ') : (ng ? '−' : '')) + (ng ? s2.slice(1) : s2) + '/' + du; }).join('');
                    var divd = sign > 0 && /^[a-z][⁰¹²³⁴⁵⁶⁷⁸⁹]*$/.test(du) ? du + '(' + dparts + ')' : null;
                    pows.push({ orig: '(' + C.show(a.s) + ')' + sup, divd: divd ? (one ? divd : '(' + divd + ')' + sup) : null, pulled: one ? pulledText(v, sign, inner) : '(' + pulledText(v, sign, inner) + ')' + sup,
                        each: uText(v, sign, K.mul(inner.p, r)) + C.paren(inner.rest).replace(/^(?!\()(.*)$/, '($1)') + sup, rest: C.paren(inner.rest).replace(/^(?!\()(.*)$/, '($1)') + sup });
                }
                p = K.add(p, K.mul(inner.p, r));
                rest = C.cMul(rest, C.cPow(inner.rest, r));
                c = fold(C.cMul(c, C.cPow(inner.c, r)));
                return;
            }
            if (atomHasVar(a, v)) throw new NotSupported();
            var self = C.cPow(C.atomExpr(a), r);
            rest = C.cMul(rest, self); c = C.cMul(c, self);
        });
        // [EN] jeden wiersz na licznik i jeden na mianownik: (4n + 1)²(3n + 2) = (n(4 + 1/n))² · n(3 + 2/n) = n²(4 + 1/n)² · n(3 + 2/n) = n³(4 + 1/n)²(3 + 2/n)
        if (_pulls && pows.length > 1) {
            var chainP = [pows.map(function (q) { return q.orig; }).join('')].concat(pows.every(function (q) { return q.divd; }) ? [pows.map(function (q) { return q.divd; }).join(' · ')] : [], [pows.map(function (q) { return q.pulled; }).join(' · '),
                pows.map(function (q) { return q.each; }).join(' · '), uText(v, sign, p) + pows.map(function (q) { return q.rest; }).join('')]);
            _pulls.push({ kind: 'pow', row: chainP.filter(function (x, i) { return !i || x !== chainP[i - 1]; }).join(' = ') });
        }
        return { p: p, rest: rest, c: c };
    }
    var _pulls = null; // [EN] zbierane przez pullTerm w dominantPower: wiersze kroku „Wyciągamy … spod pierwiastka”
    function atomHasVar(a, v) { return C.hasVar(C.atomExpr(a), v); }
    function pullExpr(e, v, sign) {
        if (e.length === 1) return pullTerm(e[0], v, sign);
        var parts = e.map(function (t) { return pullTerm(t, v, sign); });
        var p = parts.reduce(function (m, x) { return K.toNum(x.p) > K.toNum(m) ? x.p : m; }, parts[0].p);
        var rest = [], c = [];
        parts.forEach(function (x) {
            var q = K.sub(x.p, p);
            rest = C.cAdd(rest, K.isZero(q) ? x.rest : C.cMul(x.rest, uPow(v, sign, q)));
            if (K.isZero(q)) c = C.cAdd(c, x.c);
        });
        if (!c.length || Math.abs(numVal(c)) < 1e-12) throw new NotSupported(); // [EN] ∞ − ∞
        return { p: p, rest: rest, c: c };
    }
    function uText(v, sign, p) {
        var base = sign > 0 ? v : '(−' + v + ')';
        if (K.eq(p, ONE)) return base;
        // [EN] potęga połówkowa/trzeciowa jak na kartce: x^(1/2) → √x, (−x)^(3/2) → (−x)√(−x), nie zapis z klawiatury
        if (p.n > 0n && (p.d === 2n || p.d === 3n)) {
            var whole = Number(p.n / p.d), rest = Number(p.n % p.d), root = (p.d === 2n ? '√' : '∛') + (sign > 0 ? v : '(−' + v + ')');
            if (rest === 1) return (whole ? base + (whole > 1 ? K.sup(String(whole)) : '') : '') + root;
        }
        return sign > 0 ? C.show(C.cPow(C.variable(v), p)) : base + (K.isInt(p) ? K.sup(p.n.toString()) : '^(' + K.fmt(p) + ')');
    }
    function hasEvenRoot(e, v) {
        var found = false;
        (function walk(x) {
            x.forEach(function (t) {
                t.fs.forEach(function (f) {
                    if (f.b.k === 'sum') {
                        if (C.hasVar(f.b.s, v) && f.e.d % 2n === 0n) found = true;
                        walk(f.b.s);
                    }
                });
            });
        })(e);
        return found;
    }
    function grp(e) { // [EN] nawias także dla iloczynu kilku czynników: /((2n + 1)(4n + 5))
        if (e.length > 1) return '(' + C.show(e) + ')';
        var t = e[0];
        return t && (t.fs.length > 1 || (t.fs.length && !K.eq(t.c, ONE))) ? '(' + C.show(e) + ')' : C.show(e);
    }
    function quotientText(n, d) { return isOne(d) ? C.show(n) : C.paren(n) + '/' + grp(d); }
    function pulledText(v, sign, x) { // [EN] u^p · (reszta); liczba jako współczynnik: −(−x), nie (−x)−1
        if (K.isZero(x.p)) return C.paren(x.rest);
        var u = uText(v, sign, x.p);
        if (C.isNumber(x.rest)) {
            var c = C.numberOf(x.rest);
            if (K.eq(c, ONE)) return u;
            if (K.eq(c, K.neg(ONE))) return '−' + u;
            return C.show(x.rest) + u;
        }
        if (x.rest.length === 1 && !K.eq(x.rest[0].c, ONE)) { // [EN] 3n²(1 + …), nie n²3(1 + …)
            var k = x.rest[0].c, inner = [C.term(ONE, x.rest[0].fs)];
            var kt = K.eq(k, K.neg(ONE)) ? '−' : K.fmt(k);
            return C.paren(inner) === '(1)' ? kt + u : kt + u + C.paren(inner); // [EN] 8√n, nie 8√n(1)
        }
        return u + C.paren(x.rest);
    }

    // [EN] wykładniki ułamkowe: każdy wyraz przez najwyższą potęgę, z odejmowaniem wykładników (S10)
    function exponentRows(fr, N, D, v) {
        var pe = function (p) { return K.isInt(p) ? (K.eq(p, ONE) ? v : v + K.sup(p.n.toString())) : v + '^(' + K.fmt(p) + ')'; };
        var rows = [], frac = false;
        [[fr.N, N.p], [fr.D, D.p]].forEach(function (side) {
            var e = side[0], P = side[1];
            if (e.length === 1 && e[0].fs.length === 1 && e[0].fs[0].b.k === 'sum' && K.eq(e[0].fs[0].e, ONE)) e = C.expandExpr(e); // [EN] (sum)/(sum): wyrazy z nawiasu
            e.forEach(function (t) {
                var x; try { x = pullTerm(t, v, 1); } catch (err) { return; }
                if (!C.isNumber(x.rest) && !K.eq(x.p, P) && !K.isZero(x.p) && !K.isInt(K.sub(P, x.p))) { // [EN] S139: 3n√(2 + 7/n²)/n^(5/4) = 3√(2 + 7/n²)/n^(1/4)
                    var rt = C.show(x.rest), rm = /^(\d*)(.*)$/.exec(rt), qq = K.sub(P, x.p);
                    if (/^[√∛∜]/.test(rm[2])) { frac = true; rows.push(rm[1] + pe(x.p) + rm[2] + '/' + pe(P) + ' = ' + rt + '/' + v + '^(' + K.fmt(P) + ' − ' + K.fmt(x.p) + ') = ' + rt + '/' + pe(qq)); }
                    return;
                }
                if (!C.isNumber(x.rest) || K.eq(x.p, P) || K.isZero(x.p)) return; // [EN] sama liczba: c/nᵖ nie ma czego odejmować
                if (!K.isInt(x.p) || !K.isInt(P)) frac = true;
                var c = C.show(x.rest), q = K.sub(P, x.p);
                rows.push((c === '1' ? '' : c) + pe(x.p) + '/' + pe(P) + ' = ' + c + '/' + v + '^(' + K.fmt(P) + ' − ' + K.fmt(x.p) + ') = ' + c + '/' + pe(q));
            });
        });
        if (!K.eq(N.p, D.p) && !isOne(fr.D) && (!K.isInt(N.p) || !K.isInt(D.p))) {
            var d = K.sub(N.p, D.p);
            rows.push(pe(N.p) + '/' + pe(D.p) + ' = ' + v + '^(' + K.fmt(N.p) + ' − ' + K.fmt(D.p) + ') = ' + pe(d));
        }
        return frac ? rows : [];
    }
    var dominantPower = {
        name: 'dominantPower',
        test: function (e, v, t) { return !isFiniteTarget(t) && C.hasVar(e, v); },
        apply: function (e, v, t, log) {
            var sign = t.at === 'inf' ? 1 : -1, fr = splitFraction(e);
            _pulls = [];
            try { var N = pullExpr(fr.N, v, sign), D = pullExpr(fr.D, v, sign); } finally { var pulls = _pulls; _pulls = null; }
            var head = limHead(v, t);
            // [EN] √(x²) = |x| tylko, gdy wyłączamy całe potęgi; przy √(−x) wystarczy: x < 0, więc −x > 0
            if (sign < 0 && hasEvenRoot(e, v)) line(log, 'Pilnujemy znaku dla ' + v + ' → −∞', K.isInt(N.p) && K.isInt(D.p)
                ? '⟦√(' + v + '²)⟧ = |' + v + '| = −' + v : v + ' < 0, więc −' + v + ' > 0',
                K.isInt(N.p) && K.isInt(D.p) ? 'pierwiastek-z-kwadratu' : null);
            var same = K.eq(N.p, D.p), alone = isOne(fr.D);
            var label = (same || alone) && !K.isZero(N.p) ? 'Wyłączamy ' + uText(v, sign, N.p) + ' przed nawias' : 'Wyłączamy najwyższe potęgi przed nawias';
            // [EN] ułamek w liczniku (1/8 · …) → 8 do mianownika: …/(8(…)), nie 1/8√n(…) ani …/8/(…)
            var nc = N.rest.length === 1 ? N.rest[0].c : ONE;
            if (nc.d !== 1n && !isOne(fr.D)) {
                N = Object.assign({}, N, { rest: [C.term(K.R(nc.n), N.rest[0].fs)] });
                D = Object.assign({}, D, { rest: [C.term(K.R(nc.d), isOne(D.rest) ? [] : [{ b: { k: 'sum', s: D.rest }, e: ONE }])] }); // [EN] /(8√n): 8, nie 8(1)
            }
            var pn = pulledText(v, sign, N), pd = pulledText(v, sign, D);
            var pdWrapped = K.isZero(D.p) ? grp(D.rest) : '(' + pd + ')';
            // [EN] same liczby w nawiasach (−1/n) — nie ma czego wyłączać, krok byłby pusty (6e)
            var expRows = sign > 0 ? exponentRows(fr, N, D, v) : [];
                        var rows = function (k) { return pulls.filter(function (r) { return r.kind === k; }).map(function (r) { return r.row; }); }, rootRows = rows('root'), powRows = rows('pow');
            if (rootRows.length) line(log, 'Wyciągamy ' + v + ' spod pierwiastka', rootRows.join('\n'), 'pierwiastek-iloczynu');
            if (sign < 0) { // [EN] x = −(−x), 3x = −3(−x): skąd minus przy (−x) w następnym kroku (S32)
                var negRows = [];
                [fr.N, fr.D].forEach(function (side) {
                    var e2 = side.length === 1 && side[0].fs.length === 1 && side[0].fs[0].b.k === 'sum' && K.eq(side[0].fs[0].e, ONE) ? C.expandExpr(side) : side;
                    e2.forEach(function (t2) {
                        if (t2.fs.length !== 1 || t2.fs[0].b.k !== 'var' || t2.fs[0].b.v !== v || !K.isInt(t2.fs[0].e) || t2.fs[0].e.n % 2n === 0n) return;
                        var nc = K.neg(t2.c), ct = K.eq(nc, ONE) ? '' : K.eq(nc, K.neg(ONE)) ? '−' : K.fmt(nc);
                        var row = C.show([t2]) + ' = ' + ct + '(−' + v + ')' + (K.eq(t2.fs[0].e, ONE) ? '' : K.sup(t2.fs[0].e.n.toString()));
                        if (negRows.indexOf(row) < 0) negRows.push(row);
                    });
                });
                if (negRows.length) line(log, 'Zapisujemy ' + v + ' przez (−' + v + ')', negRows.join('\n'), 'liczba-przeciwna');
            }
            if (powRows.length) line(log, 'Wyłączamy potęgę ' + v + ' z każdego nawiasu', powRows.join('\n'), 'potega-iloczynu');
            // [EN] S139: skąd nawias — każdy wyraz dzielony przez wyłączoną potęgę: 8n⁵ + 2n³ = n⁵(8n⁵/n⁵ + 2n³/n⁵) = n⁵(8 + 2/n²)
            var divRows = [];
            // [EN] nc.d: 1/2 z licznika przeniesione do mianownika — wiersz by się nie zgadzał
            if (sign > 0 && nc.d === 1n && !expRows.length && !rootRows.length && !powRows.length && K.isInt(N.p) && K.isInt(D.p)) [[fr.N, N], [fr.D, D]].forEach(function (sd) {
                var side = sd[0], X = sd[1], whole = C.show(side), kt = '';
                if (side.length === 1 && side[0].fs.length === 1 && side[0].fs[0].b.k === 'sum' && K.eq(side[0].fs[0].e, ONE)) { // [EN] 4(n + 5): liczba zostaje przed nawiasem
                    if (!K.eq(side[0].c, ONE)) kt = K.eq(side[0].c, K.neg(ONE)) ? '−' : K.fmt(side[0].c);
                    side = side[0].fs[0].b.s;
                    if (!kt) whole = C.show(side);
                }
                // [EN] S170/U03: nawias do potęgi: (4n + 5)² = (n(4n/n + 5/n))² = n²(4 + 5/n)²
                var pw = side.length === 1 && side[0].fs.length === 1 && side[0].fs[0].b.k === 'sum' && K.isInt(side[0].fs[0].e) && side[0].fs[0].e.n > 1n && K.eq(side[0].c, ONE) ? side[0].fs[0] : null;
                if (pw && !K.isZero(X.p) && K.toNum(X.p) > 0) {
                    var ip = K.div(X.p, pw.e), iu = uText(v, 1, ip), ins = pw.b.s.map(function (t2, i2) {
                        var s2 = C.show([t2]), ng = s2[0] === '−';
                        return (i2 ? (ng ? ' − ' : ' + ') : (ng ? '−' : '')) + (ng ? s2.slice(1) : s2) + '/' + iu;
                    });
                    divRows.push(whole + ' = (' + iu + '(' + ins.join('') + '))' + K.sup(String(pw.e.n)) + ' = ' + pulledText(v, sign, X));
                    return;
                }
                if (side.length < 2 || K.isZero(X.p) || K.toNum(X.p) < 0 || /\//.test(kt)) return;
                var u = uText(v, 1, X.p), parts = side.map(function (t2, i2) {
                    var s2 = C.show([t2]), ng = s2[0] === '−';
                    return (i2 ? (ng ? ' − ' : ' + ') : (ng ? '−' : '')) + (ng ? s2.slice(1) : s2) + '/' + u;
                });
                divRows.push(whole + ' = ' + kt + u + '(' + parts.join('') + ') = ' + pulledText(v, sign, X));
            });
            // [EN] S139: dzielenie potęg PRZED krokiem, który z niego korzysta, i do końca: 1/n^(1/2) = 1/√n
            var ROOT = { '1/2': '√', '1/3': '∛', '1/4': '∜' };
            expRows = expRows.map(function (r) {
                var last = r.split(' = ').pop(), m = /^(.*?)([a-z])\^\((1\/[234])\)$/.exec(last);
                return m ? r + ' = ' + m[1] + ROOT[m[3]] + m[2] : r;
            });
            if (expRows.length) {
                // [EN] S170/U01: co znaczy wykładnik ułamkowy (n∛n = n · n^(1/3) = n^(4/3)); U02: 4/3 − 1/4 = 16/12 − 3/12 = 13/12
                var gcdN = function (a, b) { while (b) { var r = a % b; a = b; b = r; } return a; };
                var defs = [], subs = [], seenE = {}, txt = expRows.join('\n');
                txt.replace(new RegExp(v + '\\^\\((\\d+)\\/([234])\\)', 'g'), function (m, a, b) {
                    var A = Number(a), B = Number(b), k = Math.floor(A / B), key = A + '/' + B;
                    if (seenE[key] || A % B === 0) return m; seenE[key] = 1;
                    var rt = ROOT[1 + '/' + B] + v, nk = k === 0 ? '' : k === 1 ? v : v + K.sup(String(k));
                    defs.push(k === 0 ? (A === 1 ? rt + ' = ' + m : '') : nk + rt + ' = ' + nk + ' · ' + v + '^(1/' + B + ') = ' + m);
                    return m;
                });
                txt.replace(/\^\((\d+)(?:\/(\d+))? − (\d+)(?:\/(\d+))?\)/g, function (m, a, b, c, d) {
                    var A = Number(a), B = Number(b || 1), C2 = Number(c), D = Number(d || 1);
                    if (B === D) return m;
                    var L = B / gcdN(B, D) * D, x = A * L / B, y = C2 * L / D, r = x - y, g = gcdN(Math.abs(r), L);
                    var row = (b ? a + '/' + b : a) + ' − ' + (d ? c + '/' + d : c) + ' = ' + x + '/' + L + ' − ' + y + '/' + L + ' = ' + (r / g) + (L / g === 1 ? '' : '/' + (L / g));
                    if (subs.indexOf(row) < 0) subs.push(row);
                    return m;
                });
                defs = defs.filter(Boolean);
                line(log, 'Dzielimy potęgi: odejmujemy wykładniki', defs.concat(expRows, subs).join('\n'), 'potega-iloczynu');
            }
            // [EN] S170/U08: iloczyn kilku czynników ze zmienną — każdy osobno, potem potęgi razem: √(…) · ∜(…) = n²√(…) · n∜(…) = n³√(…)∜(…)
            var prodRows = [];
            [fr.N, fr.D].forEach(function (sd) {
                (sd.length === 1 && sd[0].fs.length === 1 && sd[0].fs[0].b.k === 'sum' && K.eq(sd[0].fs[0].e, ONE) ? sd[0].fs[0].b.s : sd).forEach(function (t2) {
                    var vf = t2.fs.filter(function (f) { return C.hasVar([C.term(ONE, [f])], v); });
                    if (vf.length < 2 || !vf.some(function (f) { return !K.isInt(f.e); })) return;
                    try {
                        var each = vf.map(function (f) { var x1 = pullTerm(C.term(ONE, [f]), v, sign); return uText(v, sign, x1.p) + (C.isNumber(x1.rest) && K.eq(C.numberOf(x1.rest), ONE) ? '' : C.show(x1.rest)); });
                        var xt = pullTerm(t2, v, sign), c0 = C.show(C.num(t2.c)), cp = c0 === '1' ? '' : c0 === '−1' ? '−' : c0 + ' · ';
                        var rs = C.isNumber(xt.rest) ? '' : C.show(xt.rest), lead = /^(−?\d*)(.*)$/.exec(rs); // [EN] znak razem z liczbą: −6n(…), nie n−6(…) (SymPy) // [EN] 4n³∜(…), nie n³ · 4∜(…)
                        var row = C.show([t2]) + ' = ' + cp + each.join(' · ') + ' = ' + (lead ? lead[1] + uText(v, sign, xt.p) + lead[2] : uText(v, sign, xt.p) + rs);
                        if (prodRows.indexOf(row) < 0) prodRows.push(row);
                    } catch (x) { if (!(x instanceof NotSupported)) throw x; }
                });
            });
            divRows = divRows.concat(prodRows);
            // [EN] interaktywność (P3): dzielenie każdego wyrazu przez potęgę schowane pod ⟪postacią z nawiasem⟫
            var pulledMain = alone ? pn : pn + '/' + pdWrapped;
            if (!(C.isNumber(N.rest) && C.isNumber(D.rest))) line(log, label, head + (divRows.length && pulledMain.indexOf('⟦') < 0 ? '⟪' + pulledMain + '⟫' + divRows.map(function (r) { return '\n↳1 ' + r; }).join('') : pulledMain));
            var q = K.sub(N.p, D.p);
            if (same && !K.isZero(N.p)) line(log, 'Skracamy ' + uText(v, sign, N.p), head + quotientText(N.rest, D.rest));
            var cval = C.cMul(N.c, C.cPow(D.c, K.neg(ONE)));
            var cv = numVal(cval), cText = C.show(rationalize(cval));
            if (K.isZero(q)) { // [EN] pokazujemy podstawienie: (2 + 0)/(6 + 0) = 1/3, nie sam wynik
                var plugged = plugText(quotientText(N.rest, D.rest), v, t);
                // [EN] interaktywność (P2): wartości częściowe (√4 = 2, 4/8 = 1/2) schowane pod ⟪wynikiem⟫, widać podstawienie zer i wynik
                var ns = plugged ? numberSteps(plugged, cText) : [cText];
                line(log, 'Wyrazy z ' + v + ' w mianowniku dążą do 0', ns.length >= 3 ? '→ ' + ns[0] + ' = ⟪' + ns[ns.length - 1] + '⟫\n↳1 ' + ns.join(' = ') : '→ ' + ns.join(' = '));
                return { kind: 'num', e: cval };
            }
            var neg = K.toNum(q) < 0, infSign = cv > 0 ? 1 : -1;
            var tail = neg ? ' → 0' : ' → ' + (infSign > 0 ? '+∞' : '−∞');
            var uq = (neg ? '1/' : '') + uText(v, sign, neg ? K.neg(q) : q);
            // [EN] skąd 1/n i stała: n³/n⁴ · (1 + 0)/(1 + 0) = 1/n · 1 (S27); 1/√n · 4/(√2 + √2) = 1/√n · 4/(2√2) = √2 · 1/√n
            var restP = plugText(quotientText(N.rest, D.rest), v, t);
            var wrap = function (x) {
                var top = x; while (/\([^()]*\)/.test(top)) top = top.replace(/\([^()]*\)/g, '');
                return /[+−]/.test(top.replace(/^−/, '')) ? '(' + x + ')' : x;
            };
            var chain = [];
            if (restP) {
                var lv = numberSteps(restP, cText), pw = !same && !alone && !K.isZero(N.p) && !K.isZero(D.p) ? uText(v, sign, N.p) + '/' + uText(v, sign, D.p) : uq;
                chain = lv.slice(0, -1).map(function (x, i) { return (i ? uq : pw) + ' · ' + wrap(x); });
                if (pw !== uq && chain.length) chain.splice(1, 0, uq + ' · ' + wrap(lv[0])); // [EN] n⁴/n³ = n osobno, przed liczbami
            }
            chain.push((cText === '1' ? '' : cText + ' · ') + uq);
            line(log, 'Wyrazy z ' + v + ' w mianowniku dążą do 0', '→ ' + chain.join(' = ') + tail);
            return neg ? { kind: 'num', e: [] } : { kind: 'inf', sign: infSign };
        }
    };
    // ── Wspólny mianownik (różnica ułamków, ułamek piętrowy) ───────────
    function keyOf(f) { return C.showAtom(f.b); }
    function hasFracTerm(sumE, v) {
        return sumE.length > 1 && sumE.some(function (t) {
            return t.fs.some(function (f) { return f.e.n < 0n && atomHasVar(f.b, v); });
        });
    }
    function combine(sumE) { // [EN] Σ tᵢ → (Σ tᵢ·D) / D, D = iloczyn różnych mianowników
        var dens = {}, order = [];
        sumE.forEach(function (t) {
            t.fs.forEach(function (f) {
                if (f.e.n >= 0n || !C.hasVar(C.atomExpr(f.b), _curVar)) return;
                var k = keyOf(f), need = K.neg(f.e);
                if (!dens[k]) { dens[k] = { b: f.b, e: need }; order.push(k); }
                else if (K.toNum(need) > K.toNum(dens[k].e)) dens[k].e = need;
            });
        });
        var D = C.num(ONE);
        order.forEach(function (k) { D = C.cMul(D, C.cPow(C.atomExpr(dens[k].b), dens[k].e)); });
        var top = [];
        sumE.forEach(function (t) { top = C.cAdd(top, C.expandExpr(C.cMul([t], D))); });
        return { top: top, D: D };
    }
    // [EN] (n² + 5)(4n + 5) − (2n² + 1)(2n + 1) nad wspólnym mianownikiem, potem wymnożone, potem zredukowane (S7)
    function combineText(sumE, cb, v) {
        var parts = [];
        try {
            sumE.forEach(function (t) {
                var up = t.fs.filter(function (f) { return !(f.e.n < 0n && atomHasVar(f.b, v)); });
                var dn = t.fs.filter(function (f) { return f.e.n < 0n && atomHasVar(f.b, v); });
                var minus = t.c.n < 0n, num = [C.term(minus ? K.neg(t.c) : t.c, up)];
                var den = C.num(ONE);
                dn.forEach(function (f) { den = C.cMul(den, C.cPow(C.atomExpr(f.b), K.neg(f.e))); });
                var mult = fold(C.cMul(cb.D, C.cPow(den, K.neg(ONE))));
                var prod = (C.isNumber(num) && K.eq(C.numberOf(num), ONE)) ? grp(mult) : isOne(mult) ? grp(num) : grp(num) + grp(mult);
                parts.push({ minus: minus, prod: prod, num: num, mult: mult, ex: fold(C.expandExpr(C.cMul(num, mult))) });
            });
        } catch (x) { return { first: C.paren(cb.top) + '/' + grp(cb.D), mult: [], join: '' }; }
        var join = function (f) { return parts.map(function (q, i) { return (i ? (q.minus ? ' − ' : ' + ') : (q.minus ? '−' : '')) + f(q, i); }).join(''); };
        // [EN] S164: pary kolorów — pierwszy iloczyn i jego wynik ⦃…⦄, drugi ⦅…⦆ (trzeci i dalsze bez koloru)
        var tint = function (s, i) { return parts.length > 2 || i > 1 ? s : i ? '⦅' + s + '⦆' : '⦃' + s + '⦄'; };
        var dText = grp(cb.D), topText = C.show(cb.top), out = { first: '(' + join(function (q, i) { return tint(q.prod, i); }) + ')/' + dText, mult: [], join: '', top: topText, D: dText };
        var signed = function (list) { return list.map(function (s, i) { return !i ? s.replace(/^\+ /, '').replace(/^− /, '−') : ' ' + s; }).join(''); };
        parts.forEach(function (q, i) {
            var exT = C.show(q.ex);
            if (bare(q.prod) === bare(exT)) return;
            var flat = function (x) { return bare(C.show(x)) === bare(C.show(fold(C.expandExpr(x)))); };
            var mid = flat(q.num) && flat(q.mult) ? signed([].concat.apply([], C.expandExpr(q.num).map(function (a) {
                return C.expandExpr(q.mult).map(function (b) {
                    var abs = function (x) { return C.show([x.c.n < 0n ? C.term(K.neg(x.c), x.fs) : x]); };
                    return ((a.c.n < 0n) !== (b.c.n < 0n) ? '− ' : '+ ') + abs(a) + ' · ' + abs(b);
                });
            }))) + ' = ' : '';
            // [EN] iloczyny policzone, jeszcze przed łączeniem: n² − 4n − n + 4 = n² − 5n + 4
            var each = mid ? [].concat.apply([], C.expandExpr(q.num).map(function (a) { return C.expandExpr(q.mult).map(function (b) { var s = C.show(fold(C.cMul([a], [b]))); return s[0] === '−' ? '− ' + s.slice(1) : '+ ' + s; }); })) : [];
            out.mult.push(tint(q.prod, i) + ' = ' + mid + (each.length > q.ex.length ? signed(each) + ' = ' : '') + tint(exT, i));
        });
        var closed = join(function (q, i) { var s = C.show(q.ex); return tint(i && q.minus && (q.ex.length > 1 || q.ex[0].c.n < 0n) ? '(' + s + ')' : s, i); });
        var opened = parts.map(function (q, i) {
            var s = C.show(q.ex), terms = [], d = 0, from = 0; // [EN] wyrazy w kolejności z zapisu, znak odwrócony po minusie
            for (var k = 1; k < s.length; k++) {
                if (s[k] === '(') d++; else if (s[k] === ')') d--;
                else if (!d && (s.startsWith(' + ', k) || s.startsWith(' − ', k))) { terms.push(s.slice(from, k)); from = k + 1; k += 2; }
            }
            terms.push(s.slice(from));
            terms = terms.map(function (x) {
                var neg = x[0] === '−', body = x.replace(/^[+−] ?/, '');
                return (neg !== q.minus ? '− ' : '+ ') + body;
            });
            return tint(i ? terms.join(' ') : signed(terms), i);
        }).join(' ');
        var plainT = function (s) { return bare(s).replace(/[⦃⦄⦅⦆\s]/g, ''); };
        out.join = [closed, opened, topText].filter(function (r, i, all) { return !i || (plainT(r) !== plainT(all[i - 1]) || /\(/.test(all[i - 1]) && !/\(/.test(r)); }).join('\n= ');
        if (plainT(closed) === plainT(opened) && !/\(/.test(closed)) out.join = [closed, topText].filter(function (r, i) { return !i || plainT(r) !== plainT(closed); }).join('\n= ');
        return out;
    }
    var _curVar = 'x';
    var commonDenominator = {
        name: 'commonDenominator',
        test: function (e, v) {
            _curVar = v;
            if (hasFracTerm(e, v)) return true;
            return e.length === 1 && e[0].fs.some(function (f) { return f.b.k === 'sum' && hasFracTerm(f.b.s, v); });
        },
        apply: function (e, v, t, log, depth) {
            _curVar = v;
            var out;
            if (hasFracTerm(e, v)) {
                var cb = combine(e);
                out = C.cMul(cb.top, C.cPow(cb.D, K.neg(ONE)));
                var ct = combineText(e, cb, v);
                line(log, 'Sprowadzamy do wspólnego mianownika', C.show(e) + ' = ' + ct.first, { id: 'wspolny-mianownik', here: 'm = ' + ct.D.replace(/^\((.*)\)$/, '$1') });
                if (ct.mult.length) line(log, 'Wymnażamy licznik', ct.mult.join('\n'));
                if (ct.join.indexOf('\n') > 0) line(log, 'Łączymy wyrazy podobne w liczniku', ct.join);
                if (ct.join) line(log, 'Zapisujemy ułamek z policzonym licznikiem', limHead(v, t) + C.paren(cb.top) + '/' + ct.D);
            } else {
                var only = e[0], rest = C.num(only.c), shown = '';
                only.fs.forEach(function (f) {
                    if (f.b.k === 'sum' && hasFracTerm(f.b.s, v)) {
                        var c2 = combine(f.b.s), frac = C.cMul(c2.top, C.cPow(c2.D, K.neg(ONE)));
                        shown = C.show(f.b.s) + ' = ' + C.paren(c2.top) + '/' + grp(c2.D);
                        // [EN] S166: 1 − 1/cos²x zapisane jako −(1/cos²x − 1) — minus widoczny, nie znika po drodze
                        if (only.c.n < 0n) shown = C.show(fold(C.cNeg(f.b.s))) + ' = −(' + C.show(f.b.s) + ') = −' + C.paren(c2.top) + '/' + grp(c2.D)
                            + ' = ' + C.paren(fold(C.cNeg(c2.top))) + '/' + grp(c2.D);
                        rest = C.cMul(rest, C.cPow(frac, f.e));
                    } else rest = C.cMul(rest, C.cPow(C.atomExpr(f.b), f.e));
                });
                out = rest;
                line(log, 'Sprowadzamy do wspólnego mianownika', shown);
                line(log, 'Upraszczamy', limOf(v, t, out), 'wspolny-mianownik');
            }
            return limitOf(out, v, t, log, depth);
        }
    };

    // ── Logarytmy: log f − log g = log(f/g), k·log f = log f^k ──────────
    function logParts(e) { // [EN] Σ kᵢ·log(uᵢ) z jednym rodzajem logarytmu albo null
        var kind = null, parts = [];
        for (var i = 0; i < e.length; i++) {
            var t = e[i];
            if (t.fs.length !== 1 || t.fs[0].b.k !== 'fn' || !K.eq(t.fs[0].e, ONE)) return null;
            var a = t.fs[0].b, key = a.f + (a.base ? K.fmt(a.base) : '');
            if (['ln', 'log', 'logb'].indexOf(a.f) < 0) return null;
            if (kind && kind.key !== key) return null;
            kind = { key: key, f: a.f, base: a.base };
            parts.push({ k: t.c, u: a.a });
        }
        return parts.length > 1 ? { kind: kind, parts: parts } : null;
    }
    function exactLog(fnName, base, q) { // [EN] log o podstawie b z liczby wymiernej, gdy wynik wymierny
        var b = fnName === 'log' ? K.R(10) : (fnName === 'ln' ? null : base);
        if (!b || q.n <= 0n) return null;
        var k = Math.log(K.toNum(q)) / Math.log(K.toNum(b));
        for (var den = 1; den <= 12; den++) {
            var m = Math.round(k * den);
            if (Math.abs(k * den - m) > 1e-9) continue;
            var lhs = K.powR(b, Math.abs(m)), rhs = K.powR(q, den); // [EN] b^m = q^den
            if (m < 0) lhs = K.div(ONE, lhs);
            if (K.eq(lhs, rhs)) return K.R(m, den);
        }
        return null;
    }
    var logCombine = {
        name: 'logCombine',
        test: function (e) { return !!logParts(e); },
        apply: function (e, v, t, log, depth) {
            var lp = logParts(e), inner = C.num(ONE);
            lp.parts.forEach(function (p) { inner = C.cMul(inner, C.cPow(p.u, p.k)); });
            var combined = C.cFn(lp.kind.f, inner, lp.kind.base);
            // [EN] S159: najpierw zwykły iloraz ln((2n + 1)/(2n + 6)), dopiero potem postać silnika z 2(n + 3)
            var naive = lp.parts.length === 2 && K.eq(lp.parts[0].k, ONE) && K.eq(lp.parts[1].k, K.neg(ONE))
                ? fnName({ f: lp.kind.f, base: lp.kind.base && K.fmt(lp.kind.base) }) + '(' + C.paren(lp.parts[0].u) + '/' + grp(lp.parts[1].u) + ')' : '';
            var shownC = C.show(combined), joinMath = naive && naive.replace(/[()\s]/g, '') !== shownC.replace(/[()\s]/g, '')
                ? limHead(v, t) + '⟦' + naive + '⟧ = ' + limHead(v, t) + shownC : limHead(v, t) + '⟦' + shownC + '⟧';
            line(log, 'Łączymy logarytmy w jeden', joinMath, 'log-iloraz');
            line(log, 'Liczymy osobno granicę wyrażenia pod logarytmem', limOf(v, t, inner)); // [EN] S143: logarytm znika z zapisu — mówimy dlaczego
            var inn = limitOf(inner, v, t, log, depth);
            if (inn.kind === 'inf') {
                if (inn.sign < 0) throw new NotSupported();
                line(log, 'Logarytm rośnie bez ograniczeń', '→ +∞');
                return { kind: 'inf', sign: 1 };
            }
            if (inn.kind !== 'num') throw new NotSupported();
            var val = numVal(inn.e);
            if (!(val > 0)) throw new NotSupported();
            var res = C.isNumber(inn.e) ? exactLog(lp.kind.f, lp.kind.base, C.numberOf(inn.e)) : null;
            var resE = res ? C.num(res) : C.cFn(lp.kind.f, inn.e, lp.kind.base);
            var plainBase = !lp.kind.base || K.isInt(lp.kind.base); // [EN] podstawa ułamkowa: zapis silnika bez rozpisania
            var logHead = fnName({ f: lp.kind.f, base: lp.kind.base && K.fmt(lp.kind.base) }) + '(', logText = res && plainBase ? logHead + C.show(inn.e) + ')' : C.show(C.cFn(lp.kind.f, inn.e, lp.kind.base)), asPow = '';
            var lb = lp.kind.f === 'log' ? K.R(10) : lp.kind.f === 'ln' ? null : lp.kind.base;
            if (res && lb && plainBase && !K.eq(res, ONE)) // [EN] S142: liczba jako potęga podstawy, log₂(8) = log₂(2³)
                asPow = ' = ' + logHead + K.fmt(lb) + (K.isInt(res) && res.n >= 0n ? K.sup(res.n.toString()) : '^(' + K.fmt(res) + ')') + ')';
            if (!res && logText === '0') logText = logHead + '1) = 0'; // [EN] ln(1) silnik zwija od razu do 0
            // [EN] S159: 1/8 = 2⁻³ = (2²)^(−3/2) = 4^(−3/2) — skąd ułamkowy wykładnik przy podstawie 4
            var powRow = '';
            if (res && lb && plainBase && !K.isInt(res) && C.isNumber(inn.e)) {
                var bN = Number(lb.n), qv = C.numberOf(inn.e);
                for (var rr = 2; rr * rr <= bN && !powRow; rr++) {
                    var pp = Math.round(Math.log(bN) / Math.log(rr));
                    if (Math.pow(rr, pp) !== bN) continue;
                    var mm = Math.round(Math.log(K.toNum(qv)) / Math.log(rr)), rp = K.powR(K.R(rr), Math.abs(mm));
                    if (!K.eq(mm < 0 ? K.div(ONE, rp) : rp, qv)) continue;
                    var sup = function (x) { return x < 0 ? '^(−' + (-x) + ')' : K.sup(String(x)); }; // [EN] 2^(−3): rysunek nie zna ⁻
                    // [EN] S170/U04: skąd wykładnik — 4^x = (2²)^x = 2^(2x) ma być równe 2^(−3), więc 2x = −3
                    // [EN] łańcuch pod ⟪4^(−3/2)⟫ w kolejności rachunku (zrzut Mateusza 2026-12-02: uzasadnienie pod wynikiem było nie po kolei)
                    powRow = '\n↳1 ' + K.fmt(qv) + ' = ' + rr + sup(mm) + '\n↳1 ' + bN + '^x = (' + rr + sup(pp) + ')^x = ' + rr + '^(' + pp + 'x)'
                        + ',  ' + pp + 'x = ' + String(mm).replace('-', '−') + ',  x = ' + K.fmt(res) + '\n↳1 ' + K.fmt(qv) + ' = ' + bN + '^(' + K.fmt(res) + ')';
                    asPow = asPow.replace(logHead, '⟪' + logHead) + '⟫'; // [EN] całe wywołanie ⟪log₄(…)⟫: inaczej rysunek gubi nawias
                }
            }
            line(log, 'Logarytm jest ciągły', '→ ' + logText + asPow + (res ? ' = ' + C.show(resE) : '') + powRow);
            return { kind: 'num', e: resE };
        }
    };
    // ── Sprzężenie: A − B = (Aᵏ − Bᵏ)/(Aᵏ⁻¹ + Aᵏ⁻²B + … + Bᵏ⁻¹) ────────────
    var ROOT_K = { '1/2': 2, '1/3': 3, '1/4': 4 };
    function rootDegree(t, v) { // [EN] c·∛3·∛(X) (wspólny dzielnik wyciągnięty spod pierwiastka) → k, inaczej 0
        var k = 0, sums = 0;
        for (var i = 0; i < t.fs.length; i++) {
            var f = t.fs[i], kk = ROOT_K[K.fmt(f.e).replace(/\s/g, '')] || 0;
            if (!kk) return 0;
            if (k && kk !== k) return 0;
            k = kk;
            if ((f.b.k === 'sum' && C.hasVar(f.b.s, v)) || (f.b.k === 'var' && f.b.v === v)) sums++; // [EN] goły √x też jest pierwiastkiem (√x − 2)
            else if (f.b.k !== 'num') return 0;
        }
        return sums === 1 ? k : 0;
    }
    function isPlain(t) { // [EN] bez pierwiastka z sumy (n, 3n², stała)
        return t.fs.every(function (f) { return f.b.k !== 'sum' || K.isInt(f.e); });
    }
    function cancels(D, v, t) { // [EN] różnica daje symbol nieoznaczony (∞ − ∞ albo → 0 w punkcie)
        if (!isFiniteTarget(t)) {
            try { pullExpr(D, v, t.at === 'inf' ? 1 : -1); return false; }
            catch (err) { return err instanceof NotSupported; }
        }
        var r = numericLimit(D, v, t);
        return !!r && r.kind === 'num' && Math.abs(r.value) < 1e-9;
    }
    function conjPair(D, v) {
        // [EN] A − B: jeden pierwiastek i reszta bez pierwiastka (√(x+7) − x − 1), dwa pierwiastki
        // tego samego stopnia, albo dwa pierwiastki kwadratowe i reszta (√a + √b − 2n²)
        if (D.length < 2) return null;
        var roots = D.filter(function (t) { return rootDegree(t, v) > 0; });
        var plain = D.filter(function (t) { return !rootDegree(t, v); });
        if (!roots.length || !plain.every(isPlain)) return null;
        var k = rootDegree(roots[0], v);
        if (roots.some(function (t) { return rootDegree(t, v) !== k; })) return null;
        if (roots.length === 1) return plain.length ? { A: roots, B: C.cNeg(plain), k: k } : null;
        if (roots.length === 2 && !plain.length) return { A: [roots[0]], B: C.cNeg([roots[1]]), k: k };
        if (roots.length === 2 && k === 2) return { A: roots, B: C.cNeg(plain), k: 2 };
        return null;
    }
    function findDifference(e, v, t) {
        if (e.length > 1) return conjPair(e, v) && cancels(e, v, t) ? { whole: true, D: e } : null;
        var fs = e[0].fs;
        for (var i = 0; i < fs.length; i++) {
            var f = fs[i];
            if (f.b.k !== 'sum' || !K.isInt(f.e) || (f.e.n !== 1n && f.e.n !== -1n)) continue;
            if (conjPair(f.b.s, v) && cancels(f.b.s, v, t)) return { whole: false, idx: i, D: f.b.s, up: f.e.n === 1n };
        }
        return null;
    }
    var CONJ_FORMULA = { 2: 'sprzezenie', 3: 'roznica-szescianow', 4: 'roznica-czwartych' }; // [EN] wzór w dymku, nie w etykiecie
    var conjugate = {
        name: 'conjugate',
        // [EN] x → liczba: tylko przy symbolu nieoznaczonym — przy c/0 sprzężenie nic nie daje, decydują granice jednostronne (2026-12-02)
        test: function (e, v, t) { return !!findDifference(e, v, t) && (!isFiniteTarget(t) || !!indeterminate(e, v, t)); },
        apply: function (e, v, t, log, depth) {
            var hit = findDifference(e, v, t), pair = conjPair(hit.D, v), k = pair.k;
            // [EN] a i b w kolejności z zapisu (x − √(x + 6): a = x), żeby kolor a² − b² zgadzał się ze wzorem w dymku
            if (!rootDegree(hit.D[0], v)) pair = { A: C.cNeg(pair.B), B: C.cNeg(pair.A), k: k };
            var Ak = fold(C.cPow(pair.A, K.R(k))), Bk = fold(C.cPow(pair.B, K.R(k)));
            var top = fold(C.expandExpr(fold(C.expandExpr(C.cSub(Ak, Bk))))); // [EN] (√a + √b)² → a + 2√(ab) + b
            var S = [];
            for (var i = 0; i < k; i++) S = C.cAdd(S, fold(C.cMul(C.cPow(pair.A, K.R(k - 1 - i)), C.cPow(pair.B, K.R(i)))));
            var shownB = function (x) { return x.length > 1 || (x[0] && x[0].c.n < 0n) ? '(' + C.show(x) + ')' : C.show(x); };
            var raw = C.showInner(Ak) + ' − ' + shownB(Bk), dText = C.show(hit.D);
            // [EN] linia środkowa (a − b)(a + b)/(a + b): widać, skąd nowy mianownik (S12)
            // [EN] różnica w mianowniku (zrzut Mateusza 2026-11-30, 1/(√a − √b)): cały ułamek razy (√a + √b)/(√a + √b), jak w szkole,
            // a nie sam mianownik przerabiany osobno i odwracany „dzieleniem przez ułamek”
            var denW = function (x) { var t0 = C.show(x); return /^[\w.,]+$/.test(t0) ? t0 : '(' + t0 + ')'; }; // [EN] /(8√n), /(−1)
            var wrapPow = function (t0, p) { return (/^([a-z]|\d+)$/.test(t0) ? t0 : '(' + t0 + ')') + K.sup(String(p)); };
            var inDen = k === 2 && !hit.whole && !hit.up && e[0].fs.every(function (f, j) { return j === hit.idx || f.e.n > 0n; });
            var R0 = null, numT = '';
            if (inDen) {
                R0 = C.num(e[0].c);
                e[0].fs.forEach(function (f, j) { if (j !== hit.idx) R0 = C.cMul(R0, C.cPow(C.atomExpr(f.b), f.e)); });
                var r0 = C.show(R0), r0W = R0.length > 1 ? '(' + r0 + ')' : r0; // [EN] −(x − 5) bez dodatkowego nawiasu
                numT = r0 === '1' ? grp(S) : r0 === '−1' ? '−' + grp(S) : r0W + grp(S);
                // [EN] prawdziwe pierwiastki (bez skrótów a, b); przy długich dwa stałe kolory pomagają wzrokowi (zrzut Mateusza 2026-12-02)
                var aS = C.show(pair.A), bS = C.show(pair.B), H0 = limHead(v, t);
                var tint = pair.A.length === 1 && pair.B.length === 1 && aS.length + bS.length >= 18 && dText === aS + ' − ' + bS;
                var dC = tint ? '⦃' + aS + '⦄ − ⦅' + bS + '⦆' : dText;
                var sC = tint ? '(⦃' + aS + '⦄ + ⦅' + bS + '⦆)' : grp(S);
                var nmC = r0 === '1' ? sC : r0 === '−1' ? '−' + sC : r0W + sC;
                var aSq = wrapPow(aS, 2), bSq = wrapPow(bS, 2);
                var sqMid = aSq + ' − ' + bSq !== raw ? ' = ' + (tint ? '⦃' + aSq + '⦄ − ⦅' + bSq + '⦆' : aSq + ' − ' + bSq) : '';
                line(log, 'Mnożymy przez sprzężenie', H0 + '⟪' + r0W + '/(' + dC + ')⟫ = ' + H0 + nmC + '/(⟦' + raw + '⟧)\n'
                    + '↳1 ' + r0W + '/(' + dC + ') · ' + sC + '/' + sC + ' = ' + nmC + '/((' + dC + ')' + sC + ')\n'
                    + '↳1 (' + dC + ')' + sC + sqMid + ' = ' + raw, { id: CONJ_FORMULA[k], here: tint ? 'a = ⦃' + aS + '⦄, b = ⦅' + bS + '⦆' : 'a = ' + aS + ', b = ' + bS }); // [EN] (a − b)(a + b) = a² − b² z liczbami
            } else if (k === 2) {
                var a2 = C.show(pair.A), b2 = C.show(pair.B);
                var t2 = pair.A.length === 1 && pair.B.length === 1 && a2.length + b2.length >= 20 && dText === a2 + ' − ' + b2;
                var d2 = t2 ? '⦃' + a2 + '⦄ − ⦅' + b2 + '⦆' : dText;
                var s2 = t2 ? '(⦃' + a2 + '⦄ + ⦅' + b2 + '⦆)' : grp(S);
                var aSq2 = wrapPow(a2, 2), bSq2 = wrapPow(b2, 2);
                var sqMid2 = aSq2 + ' − ' + bSq2 !== raw ? ' = ' + (t2 ? '⦃' + aSq2 + '⦄ − ⦅' + bSq2 + '⦆' : aSq2 + ' − ' + bSq2) : '';
                line(log, 'Mnożymy przez sprzężenie', '⟪' + d2 + '⟫ = (⟦' + raw + '⟧)/' + s2 + '\n↳1 ' + d2 + ' = (' + d2 + ')' + s2 + '/' + s2
                    + '\n↳1 (' + d2 + ')' + s2 + sqMid2 + ' = ' + raw, { id: CONJ_FORMULA[k], here: t2 ? 'a = ⦃' + a2 + '⦄, b = ⦅' + b2 + '⦆' : 'a = ' + a2 + ', b = ' + b2 }); // [EN] (a − b)(a + b) = a² − b² z liczbami (słaby uczeń)
            }
            else { // [EN] a, b i składniki długiego nawiasu w dwóch kolorach par (⦃a⦄, ⦅b⦆), w ↳1 (zrzut Mateusza 2026-12-03)
                var aT = C.show(pair.A), bT = C.show(pair.B);
                var names = k === 3 ? ['⦃a²⦄', '⦃a⦄⦅b⦆', '⦅b²⦆'] : ['⦃a³⦄', '⦃a²⦄⦅b⦆', '⦃a⦄⦅b²⦆', '⦅b³⦆'];
                var vals = [];
                // [EN] S137: ab = ∛((n³ + 8n²)(n³ + 2n²)) = ∛(n⁶ + 2n⁵ + 8n⁵ + 16n⁴) = …, gdy a i b to same pierwiastki z sum
                // [EN] S166: liczba przed pierwiastkiem (b = ∛4∛(2n³ − n²)) zostaje z przodu: ab = ∛4∛((…)(…)) = ∛4∛(wymnożone)
                var cubeOf = function (x) {
                    if (x.length !== 1) return null;
                    var sums = x[0].fs.filter(function (f) { return f.b.k === 'sum' && K.eq(f.e, K.R(1, 3)) && f.b.s.length > 1; });
                    if (sums.length !== 1) return null;
                    var rest = x[0].fs.filter(function (f) { return f !== sums[0]; });
                    if (rest.some(function (f) { return C.hasVar([{ c: ONE, fs: [f] }], v) || f.b.k === 'sum'; })) return null;
                    var pre = rest.length || !K.eq(x[0].c, ONE) ? C.show([{ c: x[0].c, fs: rest }]) : '';
                    return { s: sums[0].b.s, pre: pre === '1' ? '' : pre };
                };
                var under = function (x) { var u = cubeOf(x); return u && !u.pre ? u.s : null; };
                var ca = k === 3 && cubeOf(pair.A), cb = k === 3 && cubeOf(pair.B), abPre = ca && cb ? [ca.pre, cb.pre].filter(Boolean).join(' · ') : '';
                var ua = k === 3 && under(pair.A), ub = k === 3 && under(pair.B);
                if (ca && cb && abPre) { ua = ca.s; ub = cb.s; }
                var abVia = ua && ub ? abPre + '∛(⦃' + grp(ua) + '⦄⦅' + grp(ub) + '⦆) = ' + abPre + '∛(' + [].concat.apply([], ua.map(function (x) { return ub.map(function (y) { return C.show(fold(C.cMul([x], [y]))); }); }))
                    .map(function (s1, i1) { return !i1 ? s1 : s1[0] === '−' ? ' − ' + s1.slice(1) : ' + ' + s1; }).join('') + ') = ' : '';
                // [EN] S137: przy ∜ najpierw same a i b wstawione: a²b = (∜(…))² · ∜(…) = √(…) · ∜(…), (2n)³ = 8n³
                var pw4 = function (x, p, o, cl) { var t = C.show(x); return p === 0 ? '' : o + (p === 1 ? t : wrapPow(t, p)) + cl; };
                var via4 = function (j) { if (k !== 4) return ''; var t = [pw4(pair.A, k - 1 - j, '⦃', '⦄'), pw4(pair.B, j, '⦅', '⦆')].filter(Boolean).join(' · '), r = C.show(fold(C.cMul(C.cPow(pair.A, K.R(k - 1 - j)), C.cPow(pair.B, K.R(j))))); return t.replace(/[⦃⦄⦅⦆\s]/g, '') === r.replace(/\s/g, '') ? '' : t + ' = '; };
                var termTexts = [];
                for (var j = 0; j < k; j++) {
                    var resJ = C.show(fold(C.cMul(C.cPow(pair.A, K.R(k - 1 - j)), C.cPow(pair.B, K.R(j)))));
                    var resC = j === 0 ? '⦃' + resJ + '⦄' : j === k - 1 ? '⦅' + resJ + '⦆' : resJ;
                    termTexts.push(resC);
                    vals.push(names[j] + ' = ' + via4(j) + (j === 1 && k === 3 ? abVia : j === 0 && k === 3 && ua && !abPre ? '⦃(∛(' + C.show(ua) + '))²⦄ = ' : j === 2 && k === 3 && ub && !abPre ? '⦅(∛(' + C.show(ub) + '))²⦆ = ' : '') + resC);
                }
                var mulRule = k === 3
                    ? '⦃a⦄ − ⦅b⦆ = (⦃a⦄ − ⦅b⦆)(⦃a²⦄ + ⦃a⦄⦅b⦆ + ⦅b²⦆)/(⦃a²⦄ + ⦃a⦄⦅b⦆ + ⦅b²⦆) = (⦃a³⦄ − ⦅b³⦆)/(⦃a²⦄ + ⦃a⦄⦅b⦆ + ⦅b²⦆)'
                    : '⦃a⦄ − ⦅b⦆ = (⦃a⦄ − ⦅b⦆)(a³ + a²b + ab² + b³)/(a³ + a²b + ab² + b³) = (⦃a⁴⦄ − ⦅b⁴⦆)/(a³ + a²b + ab² + b³)';
                // [EN] skąd w liczniku znika ab i skąd znika pierwiastek (uwaga Mateusza 2026-12-03)
                var numExpand = k === 3
                    ? '(⦃a⦄ − ⦅b⦆)(⦃a²⦄ + ⦃a⦄⦅b⦆ + ⦅b²⦆) = ⦃a³⦄ + ⦃a²⦄⦅b⦆ + ⦃a⦄⦅b²⦆ − ⦃a²⦄⦅b⦆ − ⦃a⦄⦅b²⦆ − ⦅b³⦆ = ⦃a³⦄ − ⦅b³⦆'
                    : '(⦃a⦄ − ⦅b⦆)(a³ + a²b + ab² + b³) = ⦃a⁴⦄ + a³b + a²b² + ab³ − a³b − a²b² − ab³ − ⦅b⁴⦆ = ⦃a⁴⦄ − ⦅b⁴⦆';
                var supK = K.sup(String(k));
                var aKExpr = wrapPow(aT, k), aKVal = C.showInner(Ak), bKExpr = wrapPow(bT, k), bKVal = C.showInner(Bk);
                var aKLine = '⦃a' + supK + '⦄ = ⦃' + aKExpr + '⦄' + (aKExpr === aKVal ? '' : ' = ⦃' + aKVal + '⦄');
                var bKLine = '⦅b' + supK + '⦆ = ⦅' + bKExpr + '⦆' + (bKExpr === bKVal ? '' : ' = ⦅' + bKVal + '⦆');
                var powRows = (abVia || aKLine.length + bKLine.length > 64) ? [aKLine, bKLine] : [aKLine + ',  ' + bKLine];
                var dC3 = dText === aT + ' − ' + bT ? '⦃' + aT + '⦄ − ⦅' + bT + '⦆' : dText;
                var denC = '(' + termTexts.join(' + ') + ')';
                var detRows = [mulRule, numExpand, '⦃a⦄ = ⦃' + aT + '⦄,  ⦅b⦆ = ⦅' + bT + '⦆'].concat(powRows).concat(abVia ? vals : [vals.join(',  ')]).map(function (r1) { return '↳1 ' + r1; });
                log && log.push({ label: 'Mnożymy przez sprzężenie', math: '⟪' + dC3 + '⟫ = (⟦' + raw + '⟧)/' + denC + '\n' + detRows.join('\n'),
                    formula: { id: CONJ_FORMULA[k], here: 'a = ⦃' + aT + '⦄, b = ⦅' + bT + '⦆' } });
            }
            var topText = C.show(top);
            if (topText !== raw) { // [EN] licznik osobno: 2n + 5 − (2n + 1) = 4, (x + 1)² rozpisane
                var eA = fold(C.expandExpr(Ak)), eB = fold(C.expandExpr(Bk)), mid = C.showInner(eA) + ' − ' + shownB(eB);
                // [EN] S138: nawias po minusie opuszczony: n² + 9n − (n² + n) = n² + 9n − n² − n
                var opened = eB.length > 1 ? C.showInner(eA) + eB.map(function (x) { var s1 = C.show(C.cNeg([x])); return s1[0] === '−' ? ' − ' + s1.slice(1) : ' + ' + s1; }).join('') : '';
                // [EN] S166: √a · √b = √(ab) = √(…) pod krokiem, gdy w kwadracie sumy powstał iloczyn pierwiastków
                var rootsA = pair.A.filter(function (x) { return x.fs.length === 1 && x.fs[0].b.k === 'sum' && K.eq(x.fs[0].e, K.R(1, 2)); });
                var prodRow = k === 2 && rootsA.length === 2 ? '\n' + C.show([rootsA[0]]) + ' · ' + C.show([rootsA[1]]) + ' = √(' + grp(rootsA[0].fs[0].b.s) + grp(rootsA[1].fs[0].b.s) + ') = √('
                    + C.show(fold(C.expandExpr(C.cMul(rootsA[0].fs[0].b.s, rootsA[1].fs[0].b.s)))) + ')' : '';
                line(log, 'Redukujemy wyrazy podobne w ' + (inDen ? 'mianowniku' : 'liczniku'), raw + (mid !== raw && mid !== topText ? ' = ' + mid : '') + (opened && opened !== topText ? ' = ' + opened : '') + ' = ' + topText + prodRow
                    + (inDen ? '\n' + limHead(v, t) + numT + '/' + denW(top) : ''));
            }
            var frac = C.cMul(top, C.cPow(S, K.neg(ONE)));
            var head = limHead(v, t), out, rest = null;
            if (hit.whole) out = frac;
            else {
                rest = C.num(e[0].c);
                e[0].fs.forEach(function (f, j) { if (j !== hit.idx) rest = C.cMul(rest, C.cPow(C.atomExpr(f.b), f.e)); });
                out = C.cMul(rest, hit.up ? frac : C.cPow(frac, K.neg(ONE)));
            }
            out = fold(out);
            var outText = C.show(out), isSum = !C.isNumber(top);
            var plainRest = rest && rest.every(function (x) { return x.fs.every(function (f) { return f.e.n > 0n; }); });
            if (inDen) { // [EN] już jest R · S/top; dalej tylko, gdy silnik zapisuje to inaczej (skrócone liczby)
                var mine = numT + '/' + denW(top);
                if (topText === raw) line(log, 'Upraszczamy', limHead(v, t) + mine);
                if (!sameButOrder(mine, outText) && mine !== outText && mine !== '(' + outText + ')') {
                    var lb1 = topText === '−1' ? 'Dzielimy przez −1' : isSum && numT.indexOf('(' + topText + ')') >= 0 ? 'Skracamy (' + topText + ')' : rewriteLabel(mine, outText, v);
                    line(log, lb1, head + outText + factorRows(lb1, mine, outText));
                }
            } else if (rest && !hit.up && plainRest) { // [EN] różnica była w mianowniku: R/(top/S) = R · S/top (S28)
                var rText = C.show(rest);
                line(log, 'Wstawiamy do granicy', head + rText + '/(' + (top.length > 1 ? '(' + topText + ')' : topText) + '/' + grp(S) + ')', CONJ_FORMULA[k]);
                var flipped = (rText === '1' ? grp(S) : rText === '−1' ? '−' + grp(S) : rText + grp(S)) + '/' + (top.length > 1 ? '(' + topText + ')' : topText);
                line(log, 'Dzielimy przez ułamek', head + flipped, 'dzielenie-ulamkow');
                if (!sameButOrder(flipped, outText) && flipped !== outText) {
                    var lb2 = isSum && rText.indexOf(topText) >= 0 ? 'Skracamy (' + topText + ')' : rewriteLabel(flipped, outText, v);
                    line(log, lb2, head + outText + factorRows(lb2, flipped, outText));
                }
            } else if (rest && !C.isNumber(rest) || (rest && !K.eq(C.numberOf(rest), ONE))) { // [EN] R · top/S, potem skrócone liczby (2/16 = 1/8)
                var fracT = (top.length > 1 ? '(' + topText + ')' : topText) + '/' + grp(S);
                // [EN] ułamek wstawiony w miejsce różnicy w całej granicy (zrzut Mateusza 2026-12-01): widać, że reszta została,
                // a różnica w mianowniku nie zamienia się w mnożenie (9/(S₁) · 3/(S₂) było błędne)
                var whole0 = C.show(e), plug = whole0.replace('(' + dText + ')', '(' + fracT + ')');
                var naive = plug !== whole0 ? plug : C.show(rest) + ' · ' + fracT;
                line(log, 'Wstawiamy do granicy', head + naive, CONJ_FORMULA[k]);
                if (!sameButOrder(naive, outText)) line(log, !hit.up ? 'Dzielimy przez ułamek' : isSum && outText.indexOf(topText) < 0
                    ? (C.show(rest).indexOf(topText) >= 0 ? 'Skracamy (' + topText + ')' : 'Mnożymy ułamki') : 'Mnożymy ułamki', head + outText, hit.up ? undefined : 'dzielenie-ulamkow'); // [EN] R · top/S to mnożenie ułamków (5a), nie ogólne „Upraszczamy”
            } else {
                var naiveW = (top.length > 1 ? '(' + topText + ')' : topText) + '/' + grp(S);
                if (!rest && !sameButOrder(naiveW, outText) && naiveW !== outText) { // [EN] 2√(…) − 2n⁴ → −2(n⁴ − √(…)): znak i liczba nazwane (S9)
                    line(log, 'Wstawiamy do granicy', head + naiveW, CONJ_FORMULA[k]);
                    var lb3 = rewriteLabel(naiveW, outText, v);
                    line(log, lb3, head + outText + factorRows(lb3, naiveW, outText));
                } else line(log, isSum && outText.indexOf(topText) < 0 ? 'Upraszczamy' : 'Wstawiamy do granicy', limOf(v, t, out), CONJ_FORMULA[k]);
            }
            return limitOf(out, v, t, log, depth);
        }
    };

    // ── Trzy wyrazy, które się znoszą: rozbijamy środkowy na dwie połowy ──
    function addAnswers(a, b) {
        if (a.kind === 'num' && b.kind === 'num') return { kind: 'num', e: C.cAdd(a.e, b.e) };
        if (a.kind === 'inf' && b.kind === 'num') return a;
        if (b.kind === 'inf' && a.kind === 'num') return b;
        if (a.kind === 'inf' && b.kind === 'inf' && a.sign === b.sign) return a;
        throw new NotSupported();
    }
    var splitPairs = {
        name: 'splitPairs',
        test: function (e, v, t) {
            return !isFiniteTarget(t) && e.length === 3 && cancels(e, v, t) &&
                e.some(function (x) { return K.eq(x.c, K.R(2)) || K.eq(x.c, K.R(-2)); });
        },
        apply: function (e, v, t, log, depth) {
            var mid = -1;
            e.forEach(function (x, i) { if (mid < 0 && (K.eq(x.c, K.R(2)) || K.eq(x.c, K.R(-2)))) mid = i; });
            var half = [C.term(K.div(e[mid].c, K.R(2)), e[mid].fs)];
            var others = e.filter(function (x, i) { return i !== mid; });
            var P = C.cAdd([others[0]], half), Q = C.cAdd([others[1]], half);
            line(log, 'Rozbijamy na dwie różnice', limHead(v, t) + '[⦃(' + C.show(P) + ')⦄ + ⦅(' + C.show(Q) + ')⦆]');
            // [EN] rachunek każdej różnicy chowa się pod jednym krokiem w jej kolorze (Pokaż, jak) — widać plan, nie 16 kroków
            var pair = function (X, name, o, c) {
                var mark = log ? log.length : 0, r = limitOf(X, v, t, log, depth);
                if (!log) return r;
                for (var k = mark; k < log.length; k++) log[k].sub = true;
                var n = log.length - mark;
                line(log, name, limHead(v, t) + o + '(' + C.show(X) + ')' + c + (r.kind === 'num' ? ' = ' + C.show(rationalize(r.e)) : ' = ' + (r.sign > 0 ? '+∞' : '−∞')));
                if (n) log[log.length - 1].focus = { n: n };
                return r;
            };
            var a = pair(P, 'Liczymy pierwszą różnicę', '⦃', '⦄'), b = pair(Q, 'Liczymy drugą różnicę', '⦅', '⦆');
            var sum = addAnswers(a, b);
            if (sum.kind === 'num') line(log, 'Dodajemy granice', '→ ' + C.show(rationalize(a.e)) + ' + ' + C.show(rationalize(b.e)) + ' = ' + C.show(rationalize(sum.e)));
            return sum;
        }
    };
    // ── Podstawienie t = √x (2026-12-02): x występuje tylko jako √x i jego potęgi → zwykły ułamek wymierny w t ──
    function toSqrtVar(e, v, tv) { // [EN] x^(k/2) → t^k (t = √x ≥ 0, więc √(t²) = t); null, gdy x siedzi gdzie indziej
        var ok = true, hasRoot = false;
        var walk = function (ex) {
            return ex.map(function (t) {
                return C.term(t.c, t.fs.map(function (f) {
                    if (f.b.k === 'var' && f.b.v === v) {
                        var k2 = K.mul(f.e, K.R(2));
                        if (!K.isInt(k2)) ok = false;
                        if (!K.isInt(f.e)) hasRoot = true;
                        return { b: { k: 'var', v: tv }, e: k2 };
                    }
                    if (f.b.k === 'sum') return { b: { k: 'sum', s: walk(f.b.s) }, e: f.e };
                    if (f.b.k !== 'num' && f.b.k !== 'const') ok = false;
                    return f;
                }));
            });
        };
        var out = walk(e);
        return ok && hasRoot ? out : null;
    }
    function sqrtPoint(t) { // [EN] √a jako liczba wymierna albo null (x → 4 ⇒ t → 2)
        var a = pointExpr(t);
        if (!C.isNumber(a) || !a.length) return null;
        var c = a[0].c;
        if (c.n <= 0n) return null;
        var r = function (n) { var q = BigInt(Math.round(Math.sqrt(Number(n)))); return q * q === n ? q : null; };
        var p = r(c.n), q = r(c.d);
        return p && q ? K.R(p, q) : null;
    }
    var sqrtSub = {
        name: 'sqrtSub',
        test: function (e, v, t) { return isFiniteTarget(t) && !t.side && v !== 't' && !!toSqrtVar(e, v, 't') && !!sqrtPoint(t); },
        apply: function (e, v, t, log, depth) {
            var e2 = fold(toSqrtVar(e, v, 't')), r = sqrtPoint(t), tt = { at: K.fmt(r).replace('−', '-') };
            var at = targetText(t);
            // [EN] jeden krok: skąd t i nowa granica (osobno linia z t wyglądałaby na fragment i chowała się pod „Pokaż, jak”)
            line(log, 'Podstawiamy t = √' + v, 't = √' + v + ',  ' + v + ' = t²,  ' + v + ' → ' + at + ' ⇒ t → ' + targetText(tt) + '\n' + limOf('t', tt, e2));
            C.setVar('t');
            try { return limitOf(e2, 't', tt, log, depth); }
            finally { C.setVar(v); }
        }
    };
    // ── 1^∞: lim f^g = e^(lim g·(f − 1)), jak na zajęciach: f = 1 + 1/aₙ ──────
    function expOf(e) { // [EN] c · f^g (jedna potęga o zmiennym wykładniku) → { c, f, g }
        if (e.length !== 1) return null;
        var t = e[0];
        if (t.fs.length !== 1 || t.fs[0].b.k !== 'exp' || !K.eq(t.fs[0].e, ONE)) return null;
        return { c: t.c, f: t.fs[0].b.b, g: t.fs[0].b.x };
    }
    function minusOne(f) { // [EN] f − 1 jako jeden iloraz: (P − Q)/Q albo uproszczona suma
        var fr = splitFraction(f);
        if (!isOne(fr.D)) {
            var top = fold(C.expandExpr(C.cSub(fr.N, fr.D)));
            return C.cMul(top, C.cPow(fr.D, K.neg(ONE)));
        }
        return fold(C.expandExpr(C.cSub(f, C.num(ONE))));
    }
    var eLimit = {
        name: 'eLimit',
        test: function (e, v, t) {
            var p = expOf(e);
            if (!p || !C.hasVar(p.g, v)) return false;
            var fb = numericLimit(p.f, v, t), gx = numericLimit(p.g, v, t);
            // [EN] podstawa → 1 bywa wolna (1 − 3/√n), więc próg zależy od zbieżności; wynik i tak jest sprawdzany
            var gInf = !!gx && (gx.kind === 'inf' || (gx.kind === 'sides' && gx.left.kind === 'inf' && gx.right.kind === 'inf'));
            return !!fb && fb.kind === 'num' && Math.abs(fb.value - 1) <= Math.max(1e-6, 10 * (fb.err || 0)) && gInf;
        },
        apply: function (e, v, t, log, depth) {
            var p = expOf(e), h = minusOne(p.f), a = C.cPow(h, K.neg(ONE));
            var sa = C.show(a), pa = /^(\d+(\.\d+)?|[a-zA-Z])$/.test(sa) ? sa : '(' + sa + ')';
            // [EN] zawsze „1 + …”: 1 − 1/n = 1 + 1/(−n), 1 − 3/(n + 3) = 1 + (−3/(n + 3)); f już w tej postaci → 1 + 1/aₙ
            var sh = C.show(h), neg = /^−/.test(sh);
            var onePlus = neg && /^1\//.test(C.show(C.cNeg(h))) ? '1 + 1/' + pa : neg ? '1 + (' + sh + ')' : '1 + ' + sh;
            if (onePlus === C.show(p.f)) onePlus = '1 + 1/' + pa;
            var gh = fold(C.cMul(p.g, h));
            var sgh = C.show(gh), still = !C.hasVar(gh, v);
            // [EN] pokazujemy, skąd 1/aₙ (4/n = 1/(n/4)), skąd licznik (N − D) i jak wykładnik rozpada się na aₙ · reszta
            var tail = onePlus === '1 + 1/' + pa ? '' : ' = 1 + 1/' + pa;
            var fr = splitFraction(p.f), par = function (x) { return x.length > 1 ? '(' + C.show(x) + ')' : C.show(x); };
            // [EN] różnica jak na kartce: wyrazy z n najpierw (−3n + 6, nie 6 − 3n), potem postać z h (−3(n − 2))
            var dsum = fold(C.expandExpr(C.cSub(fr.N, fr.D)));
            var dsh = dsum.slice().sort(function (x, y) { return Number(y.fs.length > 0) - Number(x.fs.length > 0); })
                .map(function (x, i) { var t = C.show([x]); return i === 0 ? t : /^−/.test(t) ? ' − ' + t.slice(1) : ' + ' + t; }).join('');
            // [EN] licznik h to reszta tylko przy tym samym mianowniku; po skróceniu (3n/n² = 3/n) byłoby fałszywe „3n = 3”
            var hfr = splitFraction(h), hn = C.show(hfr.D) === C.show(fr.D) ? C.show(hfr.N).replace(/^\(([^()]*)\)$/, '$1') : dsh; // [EN] bez „n + 3 = (n + 3)”
            var diff = isOne(fr.D) ? '' : '\n' + par(fr.N) + ' − ' + par(fr.D) + ' = ' + dsh + (hn !== dsh ? ' = ' + hn : '');
            // [EN] S170/U07: jak na kartce — w liczniku dodaję i odejmuję mianownik: n/(n + 3) = (n + 3 − 3)/(n + 3) = 1 + (−3)/(n + 3)
            // [EN] Gemini 2026-12-05: dla każdej reszty (też 3n, −3n + 6), nie tylko liczby — tu uczeń gubi, skąd „1 + …”
            var addSub = '';
            if (!isOne(fr.D)) {
                var dT = C.show(fr.D).replace(/^\(([^()]*)\)$/, '$1'), dW = par(fr.D), many = dsum.length > 1;
                var dshP = /^−/.test(dsh) || many ? '(' + dsh + ')' : dsh, signed = /^−/.test(dsh) ? ' − ' + dsh.slice(1) : ' + ' + dsh;
                addSub = fr.D.length === 1 && !/[+−]/.test(dT) // [EN] mianownik jednowyrazowy: (n + 4)/n = n/n + 4/n = 1 + 4/n
                    ? ' = ' + dW + '/' + dW + (many ? ' + ' + dshP : signed) + '/' + dW + ' = 1 + ' + dshP + '/' + dW
                    : ' = (' + dT + signed + ')/' + dW + ' = 1 + ' + dshP + '/' + dW;
                if (hn === dsh && dsum.length === 1 && C.isNumber(dsum)) diff = ''; // [EN] reszta-liczba widać w (D + 15)/D; wielomian liczymy osobno
            }
            var mp = function (x) { return /[+−\/]/.test(x) ? '(' + x + ')' : x; }; // [EN] nawias tylko przy sumie, ułamku i minusie
            var sg = C.show(p.g), rline = /^−?n$/.test(sa) || sgh === '1' || sgh === '−1' ? '' : '\nr = ' + mp(sg) + '/' + pa + (/\//.test(sa) ? ' = ' + mp(sg) + ' · ' + mp(sh) : '') + ' = ' + sgh; // [EN] U07: dzielenie przez ułamek = mnożenie przez odwrotność
            var split = sgh === '1' ? '' : rline + '\n' + sg + ' = ' + mp(sa) + ' · ' + mp(sgh); // [EN] wykładnik = aₙ: bez „n = n · 1”
            var chain1 = (onePlus === C.show(p.f) ? onePlus : C.show(p.f) + addSub + ' = ' + onePlus) + tail;
            chain1 = chain1.split(' = ').filter(function (x, i, all) { return !i || x.replace(/[()\s]/g, '') !== all[i - 1].replace(/[()\s]/g, ''); }).join(' = '); // [EN] bez „A = A”
            // [EN] założenie wzoru na e (aₙ → ±∞) wprost przy aₙ — na kolokwium bez niego leci punkt
            var al = numericLimit(a, v, t), ainf = function (s) { return s && s.kind === 'inf' ? (s.sign < 0 ? '−∞' : '∞') : null; };
            var aTo = al && al.kind === 'sides' ? (ainf(al.left) === ainf(al.right) ? ainf(al.left) : '±∞') : ainf(al);
            line(log, 'Zapisujemy podstawę jako 1 + 1/aₙ', (diff ? diff.slice(1) + '\n' : '') + chain1 + ',  aₙ = ' + sa + (aTo ? ' → ' + aTo : '') + split);
            if (log && addSub) log[log.length - 1].rest = true; // [EN] dymek: jedynka wyciągnięta z ułamka (licznik − mianownik)
            // [EN] bez osobnego kroku „Wzór na e” (spec 5.12): fragment ⟦…⟧ jest wyróżniony kolorem, stuknięcie → dymek ze wzorem
            var core = '⟦(' + onePlus + ')^' + pa + '⟧';
            var pw = function (x) { return x === '1' ? '' : /^\d+$/.test(x) ? K.sup(x) : '^(' + x + ')'; }; // [EN] e³, nie e^(3)
            line(log, 'Kolorowa potęga dąży do e', limHead(v, t) + (sgh === '1' ? core + ' = e'
                : '(' + core + ')' + pw(sgh) + (still ? ' = e' + pw(sgh) : '')));
            if (log) log[log.length - 1].formula = { id: 'e' };
            var mark = log ? log.length : 0;
            if (!still) line(log, 'Granica wykładnika', limOf(v, t, gh), 'e');
            var L = limitOf(gh, v, t, still ? null : log, depth); // [EN] stały wykładnik jest już w kroku wyżej
            // [EN] wykładnik bez kroków pośrednich (prosta granica): jeden krok zamiast dwóch
            var single = still || (!!log && log.length === mark + 1 && L.kind === 'num');
            if (single && !still) log[mark].math += ' = ' + C.show(rationalize(fold(L.e)));
            var coef = C.num(p.c);
            if (L.kind === 'inf') {
                line(log, 'Potęga e', L.sign > 0 ? '→ e^(+∞) = +∞' : '→ e^(−∞) = 0');
                if (L.sign < 0) return { kind: 'num', e: [] };
                if (p.c.n < 0n) return { kind: 'inf', sign: -1 };
                return { kind: 'inf', sign: 1 };
            }
            if (L.kind !== 'num') throw new NotSupported();
            var res = { kind: 'num', e: C.cMul(coef, C.cExp(C.E_CONST, L.e)) };
            // [EN] składamy wynik: e^(−6) = 1/e⁶ (bez powtórzonego „Wykładnik → −6”)
            var et = 'e' + pw(C.show(rationalize(fold(L.e))));
            var ct = K.eq(p.c, ONE) ? '' : K.fmt(p.c) + ' · ', fin = formatAnswer(res).text;
            // [EN] współczynnik spoza potęgi (5·(1 + 1/n)ⁿ) wraca dopiero tutaj — inaczej krok mówiłby „e = 5e”
            if (still && !ct) { if (log && fin !== et) log[mark - 1].math += ' = ' + fin; }
            else line(log, 'Składamy wynik', ct + et + (fin !== ct + et ? ' = ' + fin : ''), 'e');
            return res;
        }
    };
    // [EN] drugi sposób dla 1^∞ (spec 2026-11-23-sposoby-design.md): lim f^g = e^(lim g·(f − 1)) — bez dorabiania jedynki
    var eShortcut = {
        name: 'eShortcut',
        test: eLimit.test,
        apply: function (e, v, t, log, depth) {
            var p = expOf(e), h = minusOne(p.f), gh = fold(C.cMul(p.g, h));
            var grp = function (x) { var s = C.show(x); return x.length > 1 || /[+−/]/.test(s) ? '(' + s + ')' : s; }; // [EN] n · (−1/n), (1/x²) · (…) — bez dwuznaczności
            var put = grp(p.g) + ' · ' + grp(h), sgh = C.show(gh), still = !C.hasVar(gh, v);
            // [EN] f − 1 na wspólnym mianowniku: (5n + 7)/(5n − 8) − 1 = (5n + 7 − (5n − 8))/(5n − 8) = 15/(5n − 8) (S141)
            var fr1 = splitFraction(p.f), minus = '';
            if (C.hasVar(fr1.D, v)) {
                var nT = C.show(fr1.N), dT = C.show(fr1.D), dW = fr1.D.length > 1 ? '(' + dT + ')' : dT;
                // [EN] 1 = D/D i nawias otwarty ze zmianą znaków — bez tego uczeń nie widzi, skąd −3 (zrzut Mateusza 2026-11-29)
                var bare = function (s) { return /^\([^()]*\)$/.test(s) ? s.slice(1, -1) : s; }, nB = bare(nT), dB = bare(dT);
                var open = /[()]/.test(nB + dB) ? '' : ' = (' + nB + ' ' + (/^−/.test(dB) ? '+ ' + dB.slice(1).trim() : '− ' + dB)
                    .replace(/ ([+−]) /g, function (m, s) { return ' ' + (s === '+' ? '−' : '+') + ' '; }) + ')/' + dW;
                minus = C.show(p.f) + ' − 1 = ' + C.show(p.f) + ' − ' + dW + '/' + dW + ' = (' + nT + ' − ' + dW + ')/' + dW + open + ' = ' + C.show(h) + '\n';
            }
            line(log, 'Liczę wykładnik ze wzoru skróconego', minus + '⟦' + grp(p.g) + ' · (' + C.show(p.f) + ' − 1)⟧ = ' + put + (put === sgh ? '' : ' = ' + sgh), 'e-skrocony');
            if (log) log[log.length - 1].formula.here = 'f = ' + C.show(p.f) + ', g = ' + C.show(p.g); // [EN] bez tego dymek nie mówi, co jest f, a co g
            var mark = log ? log.length : 0;
            if (!still) line(log, 'Granica wykładnika', limOf(v, t, gh), 'e-skrocony');
            var L = limitOf(gh, v, t, still ? null : log, depth);
            if (!still && log && log.length === mark + 1 && L.kind === 'num') log[mark].math += ' = ' + C.show(rationalize(fold(L.e)));
            var pw = function (x) { return x === '1' ? '' : /^\d+$/.test(x) ? K.sup(x) : '^(' + x + ')'; };
            if (L.kind === 'inf') {
                line(log, 'Potęga e', L.sign > 0 ? '→ e^(+∞) = +∞' : '→ e^(−∞) = 0');
                if (L.sign < 0) return { kind: 'num', e: [] };
                return { kind: 'inf', sign: p.c.n < 0n ? -1 : 1 };
            }
            if (L.kind !== 'num') throw new NotSupported();
            var res = { kind: 'num', e: C.cMul(C.num(p.c), C.cExp(C.E_CONST, L.e)) };
            var et = 'e' + pw(C.show(rationalize(fold(L.e)))), ct = K.eq(p.c, ONE) ? '' : K.fmt(p.c) + ' · ', fin = formatAnswer(res).text;
            line(log, 'Składamy wynik', ct + et + (fin !== ct + et ? ' = ' + fin : ''), 'e-skrocony');
            return res;
        }
    };
    // [EN] aᵍᵏ/bᵍ = (aᵏ/b)ᵍ — wspólny wykładnik dla ilorazu potęg (zad. 6h)
    var sameExponent = {
        name: 'sameExponent',
        test: function (e) {
            if (e.length !== 1) return false;
            var ex = e[0].fs.filter(function (f) { return f.b.k === 'exp'; });
            if (ex.length !== 2 || e[0].fs.length !== 2) return false;
            var ratio = C.cMul(ex[0].b.x, C.cPow(ex[1].b.x, K.neg(ONE)));
            return C.isNumber(ratio);
        },
        apply: function (e, v, t, log, depth) {
            var fs = e[0].fs, A = fs[0], B = fs[1];
            var k = C.numberOf(C.cMul(C.cMul(A.b.x, C.num(A.e)), C.cPow(C.cMul(B.b.x, C.num(B.e)), K.neg(ONE))));
            // A^(xA·eA) · B^(xB·eB), xA·eA = k · xB·eB → (A^k · B)^(xB·eB)
            var g = C.cMul(B.b.x, C.num(B.e)), kk = k, flip = k.n < 0n;
            if (flip) { g = C.cNeg(g); kk = K.neg(k); } // [EN] dodatni wykładnik, jak na kartce: (a/b)ᵍ
            var asAtom = function (x) { return x.length > 1 ? [C.term(ONE, [{ b: { k: 'sum', s: x }, e: ONE }])] : x; };
            var P = asAtom(fold(C.expandExpr(C.cPow(A.b.b, kk)))), Q = asAtom(fold(C.expandExpr(B.b.b)));
            var ratio = flip ? C.cMul(P, C.cPow(Q, K.neg(ONE))) : C.cMul(P, Q);
            var combined = C.cMul(C.num(e[0].c), C.cExp(ratio, g));
            // [EN] 2n² + 12n = 2(n² + 6n); (n + 3)^(2(n² + 6n)) = ((n + 3)²)^(n² + 6n) = (n² + 6n + 9)^(n² + 6n) (S140, g048)
            var why = '';
            if (K.isInt(kk) && kk.n > 1n && kk.n < 10n && !C.show(C.cMul(A.b.x, C.num(A.e))).startsWith('−')) {
                var gT = C.show(g), kT = K.fmt(kk), bA = C.show(A.b.b), wrapB = A.b.b.length > 1 ? '(' + bA + ')' : bA, gW = g.length > 1 ? '(' + gT + ')' : gT;
                why = C.show(C.cMul(A.b.x, C.num(A.e))) + ' = ' + kT + gW + '\n'
                    + wrapB + '^(' + kT + gW + ') = (' + wrapB + K.sup(kT) + ')^' + gW + ' = ' + (P.length === 1 && P[0].fs.length === 1 && P[0].fs[0].b.k === 'sum' ? '(' + C.showInner(P[0].fs[0].b.s) + ')' : C.show(P)) + '^' + gW + '\n';
            }
            line(log, 'Zapisujemy oba wykładniki tak samo', why + limHead(v, t) + '⟦' + C.show(combined) + '⟧', 'potega-ilorazu');
            return limitOf(combined, v, t, log, depth);
        }
    };
    // ── Kilka potęg z wykładnikami różniącymi się o stałą: A^(n+1) · B^n / C^n = A · (A·B/C)^n ──
    function mulAnswers(a, b) {
        if (a.kind === 'num' && b.kind === 'num') return { kind: 'num', e: C.cMul(a.e, b.e) };
        var num = a.kind === 'num' ? a : b, inf = a.kind === 'inf' ? a : b;
        if (num.kind !== 'num' || inf.kind !== 'inf') throw new NotSupported();
        var x = numVal(num.e);
        if (!(Math.abs(x) > 1e-12)) throw new NotSupported();
        return { kind: 'inf', sign: x > 0 ? inf.sign : -inf.sign };
    }
    function shiftPlan(e) { // [EN] { g, parts: [{ f, s, d }] } — każdy wykładnik = s·g + d (s całkowite, d całkowite)
        if (e.length !== 1) return null;
        var ex = e[0].fs.filter(function (f) { return f.b.k === 'exp' && !C.isNumber(f.b.x); });
        if (ex.length < 2) return null;
        var E = ex.map(function (f) { return fold(C.expandExpr(C.cMul(f.b.x, C.num(f.e)))); }), best = null;
        E.forEach(function (g0) {
            var g = C.show(g0).charAt(0) === '−' ? fold(C.cNeg(g0)) : g0, cost = 0, parts = [];
            for (var i = 0; i < E.length && parts; i++) {
                var hit = null;
                [1, -1, 2, -2, 3, -3].some(function (s) {
                    var d = fold(C.expandExpr(C.cSub(E[i], C.cMul(C.num(K.R(s)), g))));
                    if (!C.isNumber(d) || !K.isInt(C.numberOf(d))) return false;
                    hit = { f: ex[i], s: s, d: Number(C.numberOf(d).n) }; return true;
                });
                if (hit && Math.abs(hit.d) <= 3) { parts.push(hit); cost += Math.abs(hit.d); } else parts = null;
            }
            if (parts && (!best || cost < best.cost)) best = { g: g, parts: parts, cost: cost };
        });
        return best;
    }
    var shiftExponent = {
        name: 'shiftExponent',
        test: function (e, v, t) { return !isFiniteTarget(t) && !sameExponent.test(e) && !!shiftPlan(e); },
        apply: function (e, v, t, log, depth) {
            var plan = shiftPlan(e), g = plan.g;
            var asAtom = function (x) { return x.length > 1 ? [C.term(ONE, [{ b: { k: 'sum', s: x }, e: ONE }])] : x; };
            var R = C.num(e[0].c), N = C.num(ONE), D = C.num(ONE), why = [], ups = [], dns = [], mult = [];
            e[0].fs.forEach(function (f) { if (plan.parts.every(function (p) { return p.f !== f; })) R = C.cMul(R, [C.term(ONE, [f])]); });
            plan.parts.forEach(function (p) {
                var b = p.f.b.b;
                if (p.d) {
                    R = C.cMul(R, C.cPow(asAtom(b), K.R(p.d)));
                    var bw = b.length > 1 || /\//.test(C.show(b)) ? '(' + C.show(b) + ')' : C.show(b);
                    var pw = function (x) { return /^[a-z]$/.test(x) ? '^' + x : '^(' + x + ')'; }, big = pw(C.show(fold(C.cMul(C.num(K.R(p.s)), g))));
                    why.push(bw + pw(C.show(fold(C.expandExpr(C.cAdd(C.cMul(C.num(K.R(p.s)), g), C.num(K.R(p.d))))))) + ' = '
                        + (p.d > 0 ? bw + (p.d === 1 ? '' : K.sup(String(p.d))) + ' · ' + bw + big : bw + big + '/' + bw + (p.d === -1 ? '' : K.sup(String(-p.d)))));
                }
                var fr = splitFraction(b), up = p.s > 0 ? fr.N : fr.D, dn = p.s > 0 ? fr.D : fr.N, k = K.R(Math.abs(p.s));
                N = C.cMul(N, C.cPow(asAtom(up), k)); D = C.cMul(D, C.cPow(asAtom(dn), k));
                var flat = function (x) { return x.length === 1 && K.eq(x[0].c, ONE) && x[0].fs.length === 1 && x[0].fs[0].b.k === 'sum' && K.eq(x[0].fs[0].e, ONE) ? x[0].fs[0].b.s : x; };
                if (K.eq(k, ONE)) { if (flat(up).length > 1) ups.push(flat(up)); if (flat(dn).length > 1) dns.push(flat(dn)); }
            });
            var gS = C.show(g), gW = /^[a-z]$/.test(gS) ? gS : '(' + gS + ')';
            var sN = C.show(N).replace(/\) · \(/g, ')('), sD = C.show(D).replace(/\) · \(/g, ')(');
            var rawS = (sN + sD).indexOf(')(') < 0 ? '' : ('(' + sN + '/' + (/[+−·()]/.test(sD) && !/^\(.*\)$/.test(sD) || sD.indexOf(')(') >= 0 ? '(' + sD + ')' : sD) + ')^' + gW); // [EN] najpierw iloczyn nawiasów, potem wymnożony
            // [EN] S172: wymnażanie dwóch nawiasów rozpisane: (3n + 2)(5n + 1) = 15n² + 3n + 10n + 2 = 15n² + 13n + 2
            [ups, dns].forEach(function (two) {
                if (two.length !== 2) return;
                two.sort(function (x, y) { return C.showInner(x) < C.showInner(y) ? -1 : 1; }); // kolejność jak w zapisie niżej
                var parts = []; two[0].forEach(function (x) { two[1].forEach(function (y) { parts.push(C.show(fold(C.cMul([x], [y])))); }); });
                var row = '(' + C.showInner(two[0]) + ')(' + C.showInner(two[1]) + ') = ' + parts.map(function (q, i2) { return !i2 ? q : q[0] === '−' ? ' − ' + q.slice(1) : ' + ' + q; }).join('');
                var done = C.show(fold(C.expandExpr(C.cMul(two[0], two[1]))));
                if (row.split(' = ')[1] !== done) row += ' = ' + done;
                mult.push(row);
            });
            N = fold(C.expandExpr(N)); D = fold(C.expandExpr(D)); R = fold(R);
            var F = C.cExp(C.cMul(asAtom(N), C.cPow(asAtom(D), K.neg(ONE))), g);
            var whole = C.cMul(R, F);
            line(log, 'Zapisujemy wszystkie wykładniki tak samo', (why.length ? why.join('\n') + '\n' : '') + limHead(v, t)
                + (rawS ? (mult.length ? '⟪' + rawS + '⟫' : rawS) + (C.hasVar(R, v) ? ' · ' + grp(R) : '') + ' = ' + limHead(v, t) : '') + '⟦' + C.show(whole) + '⟧'
                + (rawS && mult.length ? mult.map(function (m) { return '\n↳1 ' + m; }).join('') : ''), 'potega-ilorazu'); // [EN] wymnażanie nawiasów pod ⟪postacią z nawiasami⟫
            if (!C.hasVar(R, v)) return limitOf(fold(whole), v, t, log, depth);
            line(log, 'Granica iloczynu to iloczyn granic', limOf(v, t, R) + ' · ' + limOf(v, t, F));
            var a = limitOf(R, v, t, log, depth), b = limitOf(F, v, t, log, depth), res = mulAnswers(a, b);
            if (a.kind === 'num' && b.kind === 'num')
                line(log, 'Mnożymy granice', C.show(rationalize(fold(a.e))) + ' · ' + formatAnswer(b).text + ' = ' + formatAnswer(res).text);
            return res;
        }
    };
    // ── √a − 2√b + √c, gdy a − b = b − c: pary osobno dają ∞ − ∞, więc sprzężenie dwa razy (−1/8) ──
    function threeRootsPlan(e) {
        if (e.length !== 3) return null;
        var root = function (x) { return x.fs.length === 1 && x.fs[0].b.k === 'sum' && K.eq(x.fs[0].e, K.R(1, 2)) ? x.fs[0].b.s : null; };
        var mid = -1;
        e.forEach(function (x, i) { if (mid < 0 && (K.eq(x.c, K.R(2)) || K.eq(x.c, K.R(-2)))) mid = i; });
        if (mid < 0 || !e.every(root)) return null;
        var o = e.filter(function (x, i) { return i !== mid; }), half = K.neg(K.div(e[mid].c, K.R(2)));
        if (!o.every(function (x) { return K.eq(x.c, half); })) return null;
        var a = root(o[0]), b = root(e[mid]), c = root(o[1]);
        if (!C.isNumber(fold(C.expandExpr(C.cAdd(C.cSub(a, C.cMul(C.num(K.R(2)), b)), c))))) return null;
        return { sign: half, a: a, b: b, c: c };
    }
    var threeRoots = {
        name: 'threeRoots',
        test: function (e, v, t) {
            var p = threeRootsPlan(e);
            return !!p && !isFiniteTarget(t) && cancels(e, v, t);
        },
        apply: function (e, v, t, log, depth) {
            var p = threeRootsPlan(e);
            var asAtom = function (x) { return x.length > 1 ? [C.term(ONE, [{ b: { k: 'sum', s: x }, e: ONE }])] : x; };
            var R = function (x) { return [C.term(ONE, [{ b: { k: 'sum', s: x }, e: K.R(1, 2) }])]; };
            var A = R(p.a), B = R(p.b), Cc = R(p.c), sA = C.show(A), sB = C.show(B), sC = C.show(Cc);
            var d = fold(C.expandExpr(C.cSub(p.a, p.b))), ca = fold(C.expandExpr(C.cSub(p.c, p.a)));
            var AB = asAtom(C.cAdd(A, B)), BC = asAtom(C.cAdd(B, Cc)), AC = asAtom(C.cAdd(A, Cc));
            var sg = K.eq(p.sign, ONE) ? '' : K.eq(p.sign, K.neg(ONE)) ? '−' : K.fmt(p.sign) + ' · ';
            var dS = d.length > 1 ? '(' + C.show(d) + ')' : C.show(d), H = limHead(v, t) + sg;
            // [EN] prawdziwe pierwiastki wszędzie w trzech stałych kolorach (bez liter a, b, c — zrzut Mateusza 2026-12-02)
            var cA = '⦃' + sA + '⦄', cB = '⦅' + sB + '⦆', cC = '⦇' + sC + '⦈';
            var ab = '(' + cA + ' + ' + cB + ')', bc = '(' + cB + ' + ' + cC + ')', caP = '(' + cC + ' + ' + cA + ')';
            var minus = function (x, y) { // (x) − (y) = x − y₁ − y₂ … = wynik
                var open = C.showInner(x) + y.map(function (q) { var t1 = C.show(C.cNeg([q])); return t1[0] === '−' ? ' − ' + t1.slice(1) : ' + ' + t1; }).join('');
                return '(' + C.showInner(x) + ') − (' + C.showInner(y) + ') = ' + open + ' = ' + C.show(fold(C.expandExpr(C.cSub(x, y))));
            };
            var numAB = '(' + C.showInner(p.a) + ') − (' + C.showInner(p.b) + ')';
            var numBC = '(' + C.showInner(p.b) + ') − (' + C.showInner(p.c) + ')';
            var numCA = '(' + C.showInner(p.c) + ') − (' + C.showInner(p.a) + ')';
            line(log, 'Grupujemy w dwie różnice', H + '[(' + cA + ' − ' + cB + ') − (' + cB + ' − ' + cC + ')]',
                { id: 'sprzezenie', here: 'a = ' + cA + ', b = ' + cB + '\na = ' + cB + ', b = ' + cC });
            // [EN] interaktywność: rachunek każdego ułamka schowany pod ⟪nim⟫ (spec 2026-11-30-interaktywnosc-krokow)
            line(log, 'Mnożymy przez sprzężenie', H + '[⟪' + dS + '/' + ab + '⟫ − ⟪' + dS + '/' + bc + '⟫]\n'
                + '↳1 ' + cA + ' − ' + cB + ' = (' + cA + ' − ' + cB + ')' + ab + '/' + ab + ' = (' + numAB + ')/' + ab + '\n'
                + '↳1 ' + minus(p.a, p.b) + '\n'
                + '↳2 ' + cB + ' − ' + cC + ' = (' + cB + ' − ' + cC + ')' + bc + '/' + bc + ' = (' + numBC + ')/' + bc + '\n'
                + '↳2 ' + minus(p.b, p.c), { id: 'sprzezenie', here: 'a = ' + cA + ', b = ' + cB + '\na = ' + cB + ', b = ' + cC });
            line(log, 'Sprowadzamy do wspólnego mianownika', H + '[' + dS + '/' + ab + ' − ' + dS + '/' + bc + '] = ' + H + '⟪' + dS + '(' + cC + ' − ' + cA + ')/(' + ab + bc + ')⟫\n'
                + '↳1 ' + dS + '/' + ab + ' − ' + dS + '/' + bc + ' = ' + dS + bc + '/(' + ab + bc + ') − ' + dS + ab + '/(' + ab + bc + ')\n'
                + '↳1 = ' + dS + '(' + cB + ' + ' + cC + ' − ' + ab + ')/(' + ab + bc + ')\n'
                + '↳1 = ' + dS + '(' + cB + ' + ' + cC + ' − ' + cA + ' − ' + cB + ')/(' + ab + bc + ') = ' + dS + '(' + cC + ' − ' + cA + ')/(' + ab + bc + ')',
                { id: 'wspolny-mianownik', here: 'b = ' + cA + ' + ' + cB + ', d = ' + cB + ' + ' + cC });
            var out = fold(C.cMul(C.cMul(C.num(p.sign), C.cMul(asAtom(d), asAtom(ca))), C.cPow(C.cMul(C.cMul(AB, BC), AC), K.neg(ONE))));
            var caS = C.show(ca), prod = C.show(fold(C.expandExpr(C.cMul(d, ca))));
            line(log, 'Mnożymy przez sprzężenie', H + dS + '(' + cC + ' − ' + cA + ')/(' + ab + bc + ') = ' + H + '⟪' + prod + '/(' + ab + bc + caP + ')⟫\n'
                + '↳1 ' + cC + ' − ' + cA + ' = (' + cC + ' − ' + cA + ')' + caP + '/' + caP + ' = (' + numCA + ')/' + caP + '\n'
                + '↳1 ' + minus(p.c, p.a) + '\n'
                + '↳1 ' + dS + ' · ' + (caS[0] === '−' ? '(' + caS + ')' : caS) + ' = ' + prod, { id: 'sprzezenie', here: 'a = ' + cC + ', b = ' + cA });
            return limitOf(out, v, t, log, depth);
        }
    };
    // ── 0/0 w punkcie: rozkład wielomianów (schemat Hornera) i skracanie (x − a) ──
    function hornerAt(c, a) { // [EN] c rosnąco, dokładnie
        var r = K.ZERO;
        for (var i = c.length - 1; i >= 0; i--) r = K.add(K.mul(r, a), c[i]);
        return r;
    }
    function deflateBy(c, a) { // [EN] c(x)/(x − a), reszta = 0
        var n = c.length - 1, b = new Array(n);
        b[n - 1] = c[n];
        for (var i = n - 1; i >= 1; i--) b[i - 1] = K.add(c[i], K.mul(a, b[i]));
        return b;
    }
    function trimPoly(c) { while (c.length > 1 && K.isZero(c[c.length - 1])) c = c.slice(0, -1); return c; }
    var factorCancel = {
        name: 'factorCancel',
        test: function (e, v, t) {
            if (!isFiniteTarget(t) || e.length !== 1) return false;
            var a = C.numberOf(pointExpr(t));
            var rootIn = function (down) { // [EN] (x − a) musi być i w liczniku, i w mianowniku — inaczej nie ma czego skracać
                return e[0].fs.some(function (f) {
                    if ((f.e.n < 0n) !== down || !K.isInt(f.e)) return false;
                    var c = C.polyCoefs(C.atomExpr(f.b), v);
                    return !!c && c.length > 1 && K.isZero(hornerAt(c, a));
                });
            };
            return rootIn(true) && rootIn(false);
        },
        apply: function (e, v, t, log, depth) {
            var a = C.numberOf(pointExpr(t)), xa = C.polyExpr([K.neg(a), ONE], v);
            var M = 0, rest = C.num(e[0].c), ups = [], downs = [], tables = [], divLines = [], upK = { k: ONE, e: 0 }, dnK = { k: ONE, e: 0 };
            var school = _factorMode === 'school' && !!log, parts = []; // [EN] parts: czynniki po kolei, dla zapisu szkolnego
            // [EN] czynnik z potęgą ułamkową ((x² + 125)^(2/3)) zapisany w całości — wcześniej sam licznik wykładnika (…)², bez ∛ (9k, 9l)
            var fText = function (f, pow) { return K.isInt(f.e) ? grpFactor(C.atomExpr(f.b), pow) : C.show([C.term(ONE, [{ b: f.b, e: f.e.n < 0n ? K.neg(f.e) : f.e }])]); };
            e[0].fs.forEach(function (f) {
                var c = K.isInt(f.e) ? C.polyCoefs(C.atomExpr(f.b), v) : null;
                var pow = Number(f.e.n < 0n ? -f.e.n : f.e.n), down = f.e.n < 0n, list = down ? downs : ups;
                if (!c || c.length < 2) {
                    rest = C.cMul(rest, C.cPow(C.atomExpr(f.b), f.e));
                    list.push(fText(f, pow));
                    parts.push({ down: down, text: fText(f, pow), expr: C.cPow(C.atomExpr(f.b), f.e) });
                    return;
                }
                c = trimPoly(c);
                var m = 0, c0 = c, t0 = tables.length;
                while (c.length > 1 && K.isZero(hornerAt(c, a))) {
                    var low = deflateBy(c, a), top = c.slice().reverse(), mid = [''], bot = [top[0]]; // [EN] schemat Hornera jak w równaniach
                    for (var hi = 1; hi < top.length; hi++) { var pr = K.mul(a, bot[hi - 1]); mid.push(K.fmt(pr)); bot.push(K.add(top[hi], pr)); }
                    if (c.length === 2 && K.eq(c[1], ONE)) { c = low; m++; continue; } // [EN] już dokładnie (x − a): dzielenie (x − a) : (x − a) = 1 to szum
                    tables.push({ name: down ? 'mianownik' : 'licznik', r: K.fmt(a), top: top.map(K.fmt), mid: mid, bot: bot.map(K.fmt) });
                    var dl = '(' + C.show(C.polyExpr(c, v)) + ') : (' + C.show(xa) + ') = ' + C.show(C.polyExpr(low, v));
                    // [EN] S166: drugie dzielenie przez ten sam nawias — najpierw widać, że liczba zeruje też iloraz
                    divLines.push({ name: tables[tables.length - 1].name, dl: dl, chk: m ? plugSteps(C.polyExpr(c, v), v, t, C.num(K.ZERO)).join(' = ') : '' });
                    c = low; m++;
                }
                M += (down ? -1 : 1) * m * pow;
                var Q = C.polyExpr(c, v);
                rest = C.cMul(rest, C.cPow(Q, f.e));
                for (var i = 0; i < m * pow; i++) list.push('(' + C.show(xa) + ')');
                var nzQ = c.filter(function (x) { return !K.isZero(x); }).length, at = c.findIndex(function (x) { return !K.isZero(x); });
                if (m && nzQ === 1) { // [EN] jednomian po dzieleniu (4, 2x): liczba przed nawiasy, nie „(x − 1/2)4”
                    var sd = down ? dnK : upK;
                    sd.k = K.mul(sd.k, K.powR(c[at], pow)); sd.e += at * pow;
                } else if (!isOne(Q)) list.push(grpFactor(Q, pow));
                parts.push(m ? { down: down, pow: pow, c0: c0, m: m, cEnd: c, tables: tables.slice(t0), divLines: divLines.slice(t0) }
                    : { down: down, text: fText(f, pow), expr: C.cPow(C.atomExpr(f.b), f.e) });
            });
            if (!M && !ups.concat(downs).some(function (x) { return x === '(' + C.show(xa) + ')'; })) throw new NotSupported();
            // [EN] liczba przed iloczynem: −(x − 2)…, (1/2)(x − 3)… — ułamek w nawiasie, bo 1/2(x − 3) czyta się jak 1/(2(x − 3))
            var head = limHead(v, t), ct = K.fmt(e[0].c), neg = ct[0] === '−', ca = neg ? ct.slice(1) : ct;
            var coef = ct === '1' ? '' : (neg ? '−' : '') + (ca === '1' ? '' : /\//.test(ca) ? '(' + ca + ')' : ca);
            var upOr1 = function (up) { return up || (coef === '' || coef === '−' ? '1' : ''); }; // [EN] 3/(x + 2), nie 31/(x + 2)
            if (school) return schoolCancel(e, v, t, log, depth, a, parts, head, coef, upOr1);
            if (tables.length) { // [EN] licznik przed mianownikiem (sort jest stabilny)
                var byName = function (x, y) { return x.name < y.name ? -1 : x.name > y.name ? 1 : 0; };
                tables.sort(byName); divLines.sort(byName);
                line(log, 'Dzielimy schematem Hornera', divLines.map(function (x) { return (x.chk ? x.chk + '\n' : '') + x.dl.replace(/^(.*?) = /, '⟦$1⟧ = '); }).join('\n'), 'schemat-hornera', { horner: tables });
                log[log.length - 1].formula.here = K.hornerHere(tables);
            }
            // [EN] strona: liczba (ułamek w nawiasie), potęga zmiennej, nawiasy zebrane w potęgę: 4(x − 1/2)², 2x(x − 1/2)
            var sideText = function (sk, list, lead) {
                var kt = K.fmt(sk.k), ng = kt[0] === '−', ka = ng ? kt.slice(1) : kt, n = 0, seen = [];
                var kx = (ng ? '−' : '') + (ka === '1' ? '' : /\//.test(ka) ? '(' + ka + ')' : ka), vx = sk.e ? v + (sk.e > 1 ? K.sup(String(sk.e)) : '') : '';
                list.forEach(function (x) { var hit = seen.filter(function (y) { return y.t === x; })[0]; if (hit) hit.n++; else seen.push({ t: x, n: 1 }); });
                var br = seen.map(function (y) { return y.n > 1 ? y.t + K.sup(String(y.n)) : y.t; }).join('');
                n = (ka !== '1' ? 1 : 0) + (vx ? 1 : 0) + seen.length;
                var out = kx + vx + br;
                return lead ? (out === '' || out === '−' ? out + '1' : out) : n > 1 ? '(' + out + ')' : out || '1';
            };
            var upText = sideText({ k: K.mul(e[0].c, upK.k), e: upK.e }, ups, true), dnText = sideText(dnK, downs, false);
            // [EN] S135: liczba wyłączona wcześniej i liczba z Hornera osobno: 3 · 2(x + 1/2) = 6(x + 1/2); 1/3 wraca do mianownika: 2x(…)/(3 · 2(…))
            var cE = e[0].c, upShow = upText, dnShow = dnText;
            if (!K.eq(cE, ONE) && cE.n > 0n && (cE.d === 1n || cE.n === 1n) && !(K.eq(upK.k, ONE) && K.eq(dnK.k, ONE))) {
                var upRaw = sideText({ k: upK.k, e: upK.e }, ups, true), dnRaw = sideText(dnK, downs, false);
                var unwrap = function (x) { return /^\((?:[^()]|\([^()]*\))*\)$/.test(x) ? x.slice(1, -1) : x; };
                if (cE.d === 1n) upShow = K.fmt(cE) + ' · ' + upRaw;
                else { upShow = upRaw; dnShow = '(' + cE.d + ' · ' + unwrap(dnRaw) + ')'; }
            }
            var same = (upShow + dnShow).replace(/[()\s]/g, '') === (upText + dnText).replace(/[()\s]/g, '');
            var useShow = cE.d !== 1n && dnShow !== dnText; // [EN] 2x/(3 · 2) czytelniejsze niż (2/3)x/2
            line(log, 'Rozkładamy na czynniki', head + upShow + '/' + dnShow + (same || useShow ? '' : ' = ' + head + upText + '/' + dnText));
            var out = M ? C.cMul(rest, C.cPow(xa, K.R(M))) : rest;
            line(log, 'Skracamy (' + C.show(xa) + ')', cutChain(useShow ? upShow : upText, useShow ? dnShow : dnText, '(' + C.show(xa) + ')', head, limOf(v, t, out)));
            return limitOf(out, v, t, log, depth);
        }
    };
    // [EN] 0/0 po szkolnemu: licznik i mianownik rozkładane osobno (schoolFactor), skracamy wspólny nawias z pierwiastkiem a,
    // dalej liczymy z postaci iloczynowej. Gdy szkolny rozkład się poddaje, ta strona dostaje jedną tabelkę Hornera.
    function schoolCancel(e, v, t, log, depth, a, parts, head, coef, upOr1) {
        var isRoot = function (l) { return l.c.length === 2 && K.isZero(hornerAt(l.c, a)); };
        var rootC = null, sides = [], upSteps = [], downSteps = [];
        parts.forEach(function (p) {
            if (p.text != null) { sides.push(p); return; }
            var name = p.down ? 'mianownik' : 'licznik', tail = p.down ? ' w mianowniku' : ' w liczniku', own = p.down ? downSteps : upSteps;
            var sf = p.c0.length > 2 ? K.schoolFactor(p.c0, v, {}) : null, k = ONE, leaves;
            if (sf) {
                k = sf.k; leaves = sf.leaves;
                // [EN] pierwiastek x = a znamy z 0/0 — bez szukania go wśród dzielników
                var known = 'W(x) = ' + K.polyText(p.c0, v, {}) + '\n', skip = sf.steps.filter(function (st) {
                    return st.label === 'Szukam pierwiastka wśród dzielników' && st.math.indexOf(known) === 0 && (/\nW\(([^)]*)\) = [^\n]*$/.exec(st.math) || [])[1] === K.fmt(a);
                })[0];
                sf.steps.forEach(function (st) { if (st !== skip) own.push(Object.assign({}, st, { label: st.label + tail })); });
            } else {
                leaves = [{ c: [K.neg(a), ONE], n: p.m }];
                if (p.cEnd.length > 1) leaves.push({ c: p.cEnd, n: 1 }); else k = p.cEnd[0];
                if (p.c0.length > 2 && p.tables.length) {
                    line(own, 'Dzielę schematem Hornera' + tail, p.divLines.map(function (x) { return (x.chk ? x.chk + '\n' : '') + x.dl.replace(/^(.*?) = /, '⟦$1⟧ = '); }).join('\n'), 'schemat-hornera', { horner: p.tables });
                    own[own.length - 1].formula.here = K.hornerHere(p.tables);
                }
            }
            leaves = leaves.map(function (l) {
                if (!isRoot(l)) return { c: l.c, n: l.n * p.pow };
                // [EN] nawias z pierwiastkiem zawsze w tej samej postaci (całkowite, dodatni x): (2x − 1), nie (x − 1/2)
                var den = l.c[0].d * l.c[1].d, ints = l.c.map(function (x) { return x.n * (den / x.d); });
                var g = K.gcd(ints[0] < 0n ? -ints[0] : ints[0], ints[1] < 0n ? -ints[1] : ints[1]), s = K.R(ints[1] < 0n ? -den : den, g);
                k = K.div(k, K.powR(s, l.n));
                rootC = l.c.map(function (x) { return K.mul(x, s); });
                return { c: rootC, n: l.n * p.pow, root: true };
            });
            sides.push({ down: p.down, name: name, k: K.powR(k, p.pow), leaves: leaves });
        });
        var count = function (down) { return sides.reduce(function (acc, sd) { return acc + (sd.leaves && sd.down === down ? sd.leaves.reduce(function (x, l) { return x + (l.root ? l.n : 0); }, 0) : 0); }, 0); };
        var cut = Math.min(count(false), count(true));
        if (!cut) throw new NotSupported();
        upSteps.concat(downSteps).forEach(function (st) { log.push(st); }); // [EN] licznik przed mianownikiem
        var join = function (list, lead) { // [EN] liczba przed iloczynem nie skleja się z poprzednim nawiasem: (x − 1)·2(x + 1)
            return list.filter(Boolean).map(function (s, i) { return (i || lead) && !/^[(a-z]/.test(s) ? '(' + s + ')' : s; }).join('');
        };
        var den = function (x) { return /^[^\s()]+$/.test(x) || /^\([^()]*\)[⁰¹²³⁴⁵⁶⁷⁸⁹]*$/.test(x) ? x : '(' + x + ')'; };
        var frac = function (first) {
            var txt = function (down) { return sides.filter(function (sd) { return sd.down === down; }).map(function (sd) { return sd.text != null ? sd.text : K.factorText(sd.k, sd.leaves.filter(function (l) { return l.n > 0; }), v, {}); }); };
            var up = join(txt(false), !!coef), dn = join(txt(true), false);
            var inv = /^\(1\/(\d+)\)$/.exec(coef), out = head + coef + upOr1(up) + (dn ? '/' + den(dn) : '');
            // [EN] S166: dwójka z mianownika nie przeskakuje po cichu: …/(2(x + 1)(…)) = (1/2) · …/((x + 1)(…))
            if (first && inv && dn && up) out = head + join(txt(false), false) + '/(' + inv[1] + dn.replace(/^\(([^()]*)\)$/, '($1)') + ') = ' + out; // [EN] lim po obu stronach „=”
            return out;
        };
        line(log, 'Rozkładamy na czynniki', frac(true));
        [false, true].forEach(function (down) {
            var left = cut;
            sides.forEach(function (sd) {
                if (sd.text != null || sd.down !== down) return;
                sd.leaves = sd.leaves.map(function (l) { if (!l.root || !left) return l; var d = Math.min(left, l.n); left -= d; return { c: l.c, n: l.n - d, root: true }; });
            });
        });
        var after = frac();
        line(log, 'Skracamy (' + K.polyText(rootC, v, {}) + ')' + (cut > 1 ? K.sup(String(cut)) : ''), after);
        var out = C.num(e[0].c);
        sides.forEach(function (sd) {
            if (sd.text != null) { out = C.cMul(out, sd.expr); return; }
            var sg = sd.down ? -1 : 1;
            out = C.cMul(out, C.num(sd.down ? K.div(ONE, sd.k) : sd.k));
            sd.leaves.forEach(function (l) { if (l.n) out = C.cMul(out, C.cPow(C.polyExpr(l.c, v), K.R(sg * l.n))); });
        });
        var mark = log.length, res = limitOf(out, v, t, log, depth), st = log[mark];
        // [EN] podstawiamy do tej samej postaci iloczynowej, która stoi po skróceniu (nie do przestawionej przez C.show)
        if (log.length === mark + 1 && /^Podstawiamy /.test(st.label) && res.kind === 'num') {
            var body = after.slice(head.length), chain = plugSteps(out, v, t, res.e, body);
            if (chain.length > 1) st.math = head + body + ' = ' + chain.join(' = ');
        }
        return res;
    }
    function grpFactor(x, pow) {
        var s = x.length > 1 ? '(' + C.show(x) + ')' : C.show(x);
        return pow > 1 ? (x.length > 1 ? s : '(' + s + ')') + K.sup(String(pow)) : s;
    }
    // ── Granice znane: sin u/u, tg u/u, (eᵘ − 1)/u, ln(1 + u)/u, arcsin u/u, arctg u/u → 1 ──
    var KNOWN_FN = { sin: 'sinu', tan: 'tgu', asin: 'arcsinu', atan: 'arctgu' }; // [EN] id wzoru w słowniku
    function isE(x) { return x.length === 1 && K.eq(x[0].c, ONE) && x[0].fs.length === 1 && x[0].fs[0].b.k === 'const' && x[0].fs[0].b.v === 'e' && K.eq(x[0].fs[0].e, ONE); }
    function knownPart(x, v, t) { // [EN] x = sin(u) | tg(u) | eᵘ − 1 | ln(1 + u), u → 0 → { u, label }
        var hit = null;
        // [EN] licznik (eˣ − 1) przychodzi jako jeden czynnik-suma — rozpakowujemy, inaczej szło de l'Hospitalem (błędne koło)
        if (x.length === 1 && K.eq(x[0].c, ONE) && x[0].fs.length === 1 && x[0].fs[0].b.k === 'sum' && K.eq(x[0].fs[0].e, ONE)) x = x[0].fs[0].b.s;
        if (x.length === 1 && x[0].fs.length === 1 && K.eq(x[0].fs[0].e, ONE) && x[0].fs[0].b.k === 'fn') {
            var a = x[0].fs[0].b;
            var top1 = [C.term(ONE, x[0].fs)];
            if (KNOWN_FN[a.f]) hit = { u: a.a, label: KNOWN_FN[a.f], c: x[0].c, top: top1 };
            else if (a.f === 'ln') hit = { u: fold(C.expandExpr(C.cSub(a.a, C.num(ONE)))), label: 'ln1u', c: x[0].c, top: top1 };
        } else if (x.length === 2) {
            var ex = x.filter(function (tt) { return tt.fs.length === 1 && tt.fs[0].b.k === 'exp' && isE(tt.fs[0].b.b) && K.eq(tt.fs[0].e, ONE); });
            var cst = x.filter(function (tt) { return !tt.fs.length; });
            if (ex.length === 1 && cst.length === 1 && K.eq(cst[0].c, K.neg(ex[0].c))) hit = { u: ex[0].fs[0].b.x, label: 'eu', c: ex[0].c, top: C.cAdd([C.term(ONE, ex[0].fs)], C.num(K.neg(ONE))) };
        }
        if (!hit || !C.hasVar(hit.u, v)) return null;
        var ul = numericLimit(hit.u, v, t);
        return ul && ul.kind === 'num' && Math.abs(ul.value) < 1e-9 ? hit : null;
    }
    var knownLimits = {
        name: 'knownLimits',
        test: function (e, v, t) {
            if (e.length !== 1) return false;
            var fr = splitFraction(e);
            return !!(knownPart(fr.N, v, t) || (!isOne(fr.D) && knownPart(fr.D, v, t)));
        },
        apply: function (e, v, t, log, depth) {
            var fr = splitFraction(e), up = knownPart(fr.N, v, t), hit = up || knownPart(fr.D, v, t);
            var u = hit.u, uText = C.show(u), L = v === 'u' ? 'w' : 'u'; // [EN] lim u→0: „u = 3u” byłoby fałszem
            var known = function () { return v === 'u' ? { id: hit.label, litery: { u: L } } : { id: hit.label }; };
            var rest = up ? C.cMul(C.num(hit.c), C.cMul(u, C.cPow(fr.D, K.neg(ONE))))
                : C.cMul(fr.N, C.cPow(C.cMul(C.num(hit.c), u), K.neg(ONE)));
            rest = fold(rest);
            // [EN] bez [ ] wokół koloru: nawias kwadratowy znaczy tu „co wychodzi po wstawieniu” (symbol nieoznaczony)
            var bracket = up ? '⟦' + C.paren(hit.top) + '/' + grp(u) + '⟧' : '⟦' + C.paren(u) + '/' + grp(hit.top) + '⟧';
            // [EN] S29: widać mnożenie i dzielenie przez u (sin(3x)/x = ⟦sin(3x)/(3x)⟧ · 3x/x) i na końcu 1 · reszta
            // [EN] współczynnik p/q: p idzie do licznika, q do mianownika (15x/(2x), nie 15x/2/x)
            var pc = K.R(hit.c.n), qc = K.R(hit.c.d), restTxt = C.show(rest), tail = limHead(v, t) + bracket + ' · ';
            var cuN = fold(C.cMul(C.num(pc), u)), cuD = fold(C.cMul(C.num(qc), fr.D));
            var mid = up ? (isOne(cuD) ? null : C.paren(cuN) + '/' + grp(cuD))
                : C.paren(fold(C.cMul(C.num(qc), fr.N))) + '/' + grp(fold(C.cMul(C.num(pc), u)));
            var showMid = mid && mid !== restTxt && bracket.replace(/[⟦⟧]/g, '') !== C.show(e);
            line(log, 'Korzystamy ze znanej granicy', L + ' = ' + uText + ' → 0:  ' + (showMid ? limHead(v, t) + C.show(e) + ' = ' + tail + mid + ' = ' : '') + tail + restTxt, known());
            line(log, 'Kolorowy ułamek dąży do 1', C.hasVar(rest, v) ? limOf(v, t, rest) : tail + restTxt + ' = 1 · ' + restTxt + ' = ' + restTxt, known());
            return limitOf(rest, v, t, log, depth);
        }
    };

    // ── Mianownik → 0, licznik → c ≠ 0: granice jednostronne ──────────
    function sideSign(D, v, t, side) { // [EN] znak mianownika tuż obok punktu
        var D0 = Dec(), x = decAt(t).add(new D0(10).pow(-30).mul(side));
        var r = valueAt(function (xx) { var env = {}; env[v] = xx; return evalDec(D, env); }, x);
        return r && !r.isZero() ? (r.isNeg() ? -1 : 1) : 0;
    }
    var oneSided = {
        name: 'oneSided',
        test: function (e, v, t) {
            if (!isFiniteTarget(t) || e.length !== 1) return false;
            var fr = splitFraction(e);
            if (isOne(fr.D)) return false;
            var d = numericLimit(fr.D, v, t), n = numericLimit(fr.N, v, t);
            return !!d && d.kind === 'num' && Math.abs(d.value) < 1e-9 && !!n && n.kind === 'num' && Math.abs(n.value) > 1e-6;
        },
        apply: function (e, v, t, log, depth) {
            var fr = splitFraction(e);
            var N = limitOf(fr.N, v, { at: t.at, src: t.src, side: t.side }, null, depth);
            if (N.kind !== 'num') throw new NotSupported();
            var nv = numVal(N.e), cText = C.show(rationalize(fold(N.e)));
            function probeSign(side, sg) { // [EN] S143: liczba tuż obok punktu pokazuje znak mianownika (x < 3 ⇒ x − 3 < 0)
                var a = Number(t.at), D0 = Dec(), env = {}, r, plugged;
                if (!log || !isFinite(a) || Math.abs(Math.round(a * 100) - a * 100) > 1e-9) return;
                var p = new D0(Math.round(a * 100) + side).div(100);
                var dec = function (x) { return x.toFixed().replace('.', ',').replace('-', '−'); };
                // [EN] podstawiam w drzewie, nie w tekście: 3x → 3 · 0,99 (zamiana liter dawała 30,99)
                var plug = function (n, bare) {
                    if (n.k === 'var') return n.v === v ? { k: 'var', v: p.isNeg() && !bare ? '(' + dec(p) + ')' : dec(p) } : n;
                    var out = Object.assign({}, n), free = n.k === 'fn' || n.k === 'sqrt';
                    if (n.a) out.a = plug(n.a, free || n.k === 'add' || n.k === 'sub');
                    if (n.b) out.b = plug(n.b, false);
                    if (n.k === 'mul') out.implicit = false;
                    return out;
                };
                try { env[v] = p; r = evalDec(fr.D, env); plugged = astText(plug(K.parse(C.show(fr.D)), true)); } catch (x) { return; }
                if (!r.isFinite() || r.isZero() || (r.isNeg() ? -1 : 1) !== sg) return;
                var short = r.toSignificantDigits(12), exact = short.eq(r);
                if (!exact) short = r.toSignificantDigits(4);
                line(log, (side < 0 ? 'Tuż z lewej' : 'Tuż z prawej') + ', np. ' + v + ' = ' + dec(p),
                    (plugged === dec(short) ? '' : plugged + (exact ? ' = ' : ' ≈ ')) + dec(short) + (sg < 0 ? ' < 0' : ' > 0'));
            }
            function oneSide(side) {
                var sg = sideSign(fr.D, v, t, side);
                if (!sg) throw new NotSupported();
                var tt = { at: t.at, src: t.src, side: side };
                probeSign(side, sg);
                line(log, 'Granica jednostronna ' + targetText(tt), 'licznik → ' + cText + ', mianownik → 0' + (sg > 0 ? '⁺' : '⁻') + ',  ' + limOf(v, tt, e) + ' = ' + ((nv > 0) === (sg > 0) ? '+∞' : '−∞'));
                return (nv > 0) === (sg > 0) ? 1 : -1;
            }
            if (t.side) return { kind: 'inf', sign: oneSide(t.side) };
            var L = oneSide(-1), Rr = oneSide(1);
            var both = limOf(v, { at: t.at, src: t.src, side: -1 }, e) + ' = ' + (L > 0 ? '+∞' : '−∞') + ',  ' + limOf(v, { at: t.at, src: t.src, side: 1 }, e) + ' = ' + (Rr > 0 ? '+∞' : '−∞');
            if (L === Rr) { line(log, 'Granice jednostronne są równe', both); return { kind: 'inf', sign: L }; }
            line(log, 'Granice jednostronne są różne', both);
            return { kind: 'dne', why: 'sides' };
        }
    };

    // ── Reguła de l'Hospitala dla [0/0] i [∞/∞] (najwyżej 3 razy) ──────
    var _lhCount = 0, _lhPrev = null;
    // [EN] pochodna członu z pierwiastkiem z wyrażenia (nie samej zmiennej) w trzech postaciach:
    // łańcuchowa 1/(2√(x + 4)) · (x + 4)′, ze środkiem policzonym · 1, i (po stronie wywołującej) uproszczona. Bez takiego członu: null.
    function chainMember(P, v) {
        var any = false, chain = [], inner = [], rules = [];
        var join = function (parts) { return parts.map(function (x, i) { return !i ? x : x[0] === '−' ? ' − ' + x.slice(1) : ' + ' + x; }).join(''); };
        C.expandExpr(P).forEach(function (t) {
            var f = t.fs.length === 1 ? t.fs[0] : null;
            if (f && f.b.k === 'sum' && f.e.d !== 1n) {
                var outer = C.show(C.cMul(C.num(K.mul(t.c, f.e)), C.cPow(C.atomExpr(f.b), K.sub(f.e, ONE))));
                var d = fold(C.dExpr(f.b.s, v, null)), dt = C.show(d);
                if (d.length) {
                    chain.push(outer + ' · (' + C.showInner(f.b.s) + ')′');
                    inner.push(outer + ' · ' + (d.length > 1 ? '(' + dt + ')' : dt));
                    any = true;
                    return;
                }
            }
            // [EN] S166: funkcja z wyrażenia: (arcsin(2x))′ = 1/√(1 − (2x)²) · (2x)′ — wzór z tablicy, potem pochodna środka
            if (f && f.b.k === 'fn' && K.eq(f.e, ONE) && !f.b.base && C.hasVar(f.b.a, v) && C.show(f.b.a) !== v) {
                var L = v === 'u' ? 'w' : 'u', outerU = fold(C.dExpr([C.term(t.c, [{ b: Object.assign({}, f.b, { a: C.fromAst({ k: 'var', v: L }) }), e: ONE }])], L, null));
                var mid = C.show(outerU).replace(new RegExp('(^|[^a-z])' + L + '(?![a-z])', 'g'), function (_m, pre) { return pre + '(' + C.show(f.b.a) + ')'; });
                var din = fold(C.dExpr(f.b.a, v, null));
                if (outerU.length && din.length) {
                    rules.push('(' + C.show(C.atomExpr(Object.assign({}, f.b, { a: C.fromAst({ k: 'var', v: L }) }))) + ')′ = ' + C.show(outerU) + ',  ' + L + ' = ' + C.show(f.b.a)); // [EN] wzór z tablicy widoczny w kroku (uczeń 2026-11-29)
                    chain.push(mid + ' · (' + C.showInner(f.b.a) + ')′');
                    inner.push(mid + ' · ' + (din.length > 1 ? '(' + C.show(din) + ')' : C.show(din)));
                    any = true;
                    return;
                }
            }
            var plain = fold(C.dExpr([t], v, null));
            if (!plain.length) return;
            chain.push(C.show(plain)); inner.push(C.show(plain));
        });
        return any && chain.length ? { chain: join(chain), inner: join(inner), rules: rules } : null;
    }
    var lHospital = {
        name: 'lHospital',
        test: function (e, v, t) {
            if (e.length !== 1 || _lhCount >= 3) return false;
            var ind = indeterminate(e, v, t);
            return ind === '0/0' || ind === '∞/∞';
        },
        apply: function (e, v, t, log, depth) {
            // [EN] S166: drugi raz liczę pochodne tego, co wyszło za pierwszym razem ((1 − cos x)/(3x²)), nie postaci po porządkowaniu silnika
            var fr = _lhPrev && _lhPrev.key === C.show(e) ? { N: _lhPrev.N, D: _lhPrev.D } : splitFraction(e);
            var dN = fold(C.dExpr(fr.N, v, null)), dD = fold(C.dExpr(fr.D, v, null));
            if (!dD.length) throw new NotSupported();
            var out = fold(C.cMul(dN, C.cPow(dD, K.neg(ONE))));
            if (C.show(out).length > 4 * C.show(e).length + 40) throw new NotSupported(); // [EN] wyrażenie się komplikuje
            _lhCount++;
            try {
                // [EN] najpierw same pochodne (2x − 6)/(6x − 10), potem uproszczenie — bez skoku
                // [EN] S168: bez szumu (3)/(18x) i (…)/(1): nawias tylko przy sumie lub iloczynie
                var wq = function (x) { return /^(\d+([.,]\d+)?|[a-z])$/.test(x) ? x : '(' + x + ')'; }, quo = function (n, d) { return d === '1' ? n : wq(n) + '/' + wq(d); };
                var raw = quo(C.show(dN), C.show(dD)), simple = limOf(v, t, out).slice(limHead(v, t).length);
                var cN = chainMember(fr.N, v), cD = chainMember(fr.D, v), H = limHead(v, t);
                var form = function (n, d) { return H + quo(n, d); };
                var forms = [];
                if (cN || cD) {
                    forms.push(form(cN ? cN.chain : C.show(dN), cD ? cD.chain : C.show(dD)));
                    forms.push(form(cN ? cN.inner : C.show(dN), cD ? cD.inner : C.show(dD)));
                }
                forms.push(H + raw);
                // [EN] S133: gdy licznik i mianownik po pochodnych dają się od razu policzyć, wstawiam liczbę do (dN)/(dD), bez ukrytego upraszczania
                var direct = null;
                if (t.at != null && isFinite(Number(t.at))) try {
                    var pt = pointExpr(t), aN = fold(substitute(dN, v, pt)), aD = fold(substitute(dD, v, pt));
                    var vN = numVal(aN), vD = numVal(aD), atOut = fold(substitute(out, v, pt)), vO = numVal(atOut);
                    if (!C.hasVar(aN, v) && !C.hasVar(aD, v) && !C.hasVar(atOut, v) && isFinite(vN) && isFinite(vD) && Math.abs(vD) > 1e-12 && isFinite(vO)
                        && Math.abs(vN / vD - vO) < 1e-9 * (1 + Math.abs(vO))) direct = atOut;
                } catch (x) { if (!(x instanceof NotSupported)) throw x; direct = null; }
                var factorRows = [], fm = /\/\((\d+)\(([^()]*)\)\)$/.exec(simple), fn = /^\((\d+)\(([^()]*)\)\)\//.exec(simple);
                // [EN] wiersz „8x³ + … = 2(4x³ + …)” tylko, gdy to naprawdę ta sama suma (9f: dopasowanie trafiało w inny nawias → „2x + 1 = 2(2x + 1)”)
                var sameSum = function (x, k, inner) { try { return C.show(fold(C.expandExpr(x))) === C.show(fold(C.expandExpr(C.cMul(C.num(K.R(Number(k))), C.fromAst(K.parse(inner.replace(/−/g, '-')))))));} catch (er) { return false; } };
                if (fm && C.show(dD) !== fm[1] + '(' + fm[2] + ')' && sameSum(dD, fm[1], fm[2])) factorRows.push(C.show(dD) + ' = ' + fm[1] + '(' + fm[2] + ')'); // [EN] 8x³ + … = 2(4x³ + …) widoczne (S166)
                if (fn && C.show(dN) !== fn[1] + '(' + fn[2] + ')' && sameSum(dN, fn[1], fn[2])) factorRows.push(C.show(dN) + ' = ' + fn[1] + '(' + fn[2] + ')');
                var signOnly = simple === '−(' + C.show(fold(C.cNeg(dN))) + ')/' + grp(dD); // [EN] −(cos x − 1)/(3x²) to tylko inny zapis (1 − cos x)/(3x²)
                if (!direct && !signOnly && raw.replace(/[()\s]/g, '') !== simple.replace(/[()\s]/g, '')) forms.push(limOf(v, t, out));
                var flat = function (x) { return x.replace(/[()\s]/g, ''); };
                forms = forms.filter(function (x, i) { return !i || flat(x) !== flat(forms[i - 1]); });
                // [EN] S166: liczba z mianownika przechodzi do licznika jawnie: (…)/(3x² · …) = ((…)/3)/(x² · …), zanim liczymy pochodne
                var asIs = limOf(v, t, e).slice(H.length), asNd = '(' + C.show(fr.N) + ')/(' + C.show(fr.D) + ')';
                var moved = /\/\d+$/.test(C.show(fr.N)) && flat(asIs) !== flat(asNd) ? asIs + ' = ' + asNd + '\n' : '';
                line(log, "Reguła de l'Hospitala", moved + H + '⟦(' + C.showInner(fr.N) + ')′/(' + C.showInner(fr.D) + ')′⟧', 'lhospital');
                // [EN] S134: pochodne osobnym krokiem z własnym dymkiem (tablica / złożona / potęga), reguła ma swój
                var dFid = cN || cD ? 'pochodna-zlozona' : /[a-z]{2,}\(/.test(C.show(fr.N) + C.show(fr.D)) ? 'tablica-pochodnych' : 'pochodna-potegi';
                var tabRules = [].concat(cN && cN.rules || [], cD && cD.rules || []);
                line(log, 'Liczę pochodne licznika i mianownika', (tabRules.length ? tabRules.join('\n') + '\n' : '') + forms.join('\n= ') + (factorRows.length ? '\n' + factorRows.join('\n') : ''), dFid);
                if (direct) {
                    var rawT = raw;
                    line(log, 'Podstawiamy ' + v + ' = ' + targetText({ at: t.at, src: t.src, side: 0 }), H + rawT + ' = ' + plugSteps(out, v, t, direct, rawT).join(' = '));
                    return { kind: 'num', e: direct };
                }
                // [EN] S135: „znowu 0/0” z rachunkiem: liczba wstawiona do obu pochodnych
                if (log && aN && aD && !C.hasVar(aN, v) && !C.hasVar(aD, v) && Math.abs(vN) < 1e-12 && Math.abs(vD) < 1e-12)
                    log[log.length - 1].math += [[dN, aN], [dD, aD]].map(function (x) {
                        var ch = plugSteps(x[0], v, t, x[1]), known = ch[0].replace(/cos\(0\)/g, '1').replace(/(?:arcsin|arctg|sin|tg)\(0\)/g, '0'); // [EN] 1 − cos(0) = 1 − 1 = 0
                        if (known !== ch[0] && known !== ch[1]) ch.splice(1, 0, known);
                        return '\n' + ch.join(' = ');
                    }).join('');
                _lhPrev = forms[forms.length - 1] === H + raw ? { key: C.show(out), N: dN, D: dD } : null; // [EN] dalej liczę z tego, co widać na końcu kroku
                try { return limitOf(out, v, t, log, depth); } finally { _lhPrev = null; }
            } finally { _lhCount--; }
        }
    };
    RULES.push(commonDenominator, logCombine, factorCancel, knownLimits, conjugate, splitPairs, threeRoots, sameExponent, shiftExponent, eLimit, dominantPower, oneSided, lHospital);

    // ── Symbol nieoznaczony (do pierwszego kroku, jak na zajęciach) ──────
    function kindOf(x) {
        if (!x) return null;
        if (x.kind === 'inf') return '∞';
        // [EN] próg z błędem próbek: wolno zbieżne (√a − √b przy x → −∞) też liczą się jako 0 / 1
        if (x.kind === 'num') { var tol = Math.max(1e-9, 10 * (x.err || 0)); return Math.abs(x.value) < tol ? '0' : (Math.abs(x.value - 1) < tol ? '1' : 'c'); }
        return null;
    }
    function indeterminate(e, v, t) {
        try {
            if (e.length > 1) {
                var signs = e.map(function (term) { var r = numericLimit([term], v, t); return r && r.kind === 'inf' ? r.sign : 0; });
                return signs.indexOf(1) >= 0 && signs.indexOf(-1) >= 0 ? '∞ − ∞' : null;
            }
            var only = e[0];
            if (only.fs.length === 1 && only.fs[0].b.k === 'exp' && K.eq(only.c, ONE)) {
                var b = kindOf(numericLimit(only.fs[0].b.b, v, t)), x = kindOf(numericLimit(only.fs[0].b.x, v, t));
                if (b === '1' && x === '∞') return '1^∞';
                if (b === '0' && x === '0') return '0^0';
                if (b === '∞' && x === '0') return '∞^0';
                return null;
            }
            var fr = splitFraction(e);
            if (isOne(fr.D)) { // [EN] iloczyn: jeden czynnik rośnie bez końca, drugi maleje do 0 → [0 · ∞]
                var kinds = only.fs.map(function (f) { return kindOf(numericLimit([C.term(ONE, [f])], v, t)); });
                return kinds.indexOf('∞') >= 0 && kinds.indexOf('0') >= 0 ? '0 · ∞' : null;
            }
            var n = kindOf(numericLimit(fr.N, v, t)), d = kindOf(numericLimit(fr.D, v, t));
            if (n === '0' && d === '0') return '0/0';
            if (n === '∞' && d === '∞') return '∞/∞';
            return null;
        } catch (err) { return null; }
    }

    var MAX_DEPTH = 8;
    var WORK_BUDGET = 1500; // [EN] operacji w wysokiej precyzji na zadanie; zestaw 58 zużywa najwyżej ~670, (x − sin x)/x³ ~1100
    // [EN] sposoby: _prefer = reguła próbowana najpierw w pierwszym ruchu; _first = reguła, która zrobiła pierwszy ruch
    var _prefer = null, _first = null;
    var _factorMode = 'school'; // [EN] factorCancel: 'school' (rozkład jak w szkole) albo 'horner' (sposób „Schemat Hornera”)
    function limitOf(e, v, t, log, depth) {
        if ((depth || 0) > MAX_DEPTH) throw new NotSupported();
        var top = !depth, order = top && _prefer ? [_prefer].concat(RULES.filter(function (r) { return r !== _prefer; })) : RULES;
        for (var i = 0; i < order.length; i++) {
            var rule = order[i];
            if (!rule.test(e, v, t)) continue;
            var mark = log ? log.length : 0;
            try { var got = rule.apply(e, v, t, log, (depth || 0) + 1); if (top) _first = rule.name; return got; }
            catch (err) {
                if (!(err instanceof NotSupported) && !(err instanceof RangeError)) throw err;
                if (log) log.length = mark; // [EN] nieudana próba nie zostawia kroków
            }
        }
        throw new NotSupported();
    }
    // ── „Wstaw od razu” (plan kroków 3b): granica określona przy n → ±∞ — każde c/(coś → ∞) to 0, liczymy wprost.
    // Bez tego silnik przerabiał (1 − 1/n)² przez wspólny mianownik i wracał do punktu wyjścia.
    function astHasVar(n, v) { return n.k === 'var' ? n.v === v : !!((n.a && astHasVar(n.a, v)) || (n.b && astHasVar(n.b, v))); }
    function plugInfinity(n, d, hits) {
        if (n.k === 'div' && !astHasVar(n.a, d.v) && astHasVar(n.b, d.v)) {
            var lb = numericLimit(C.fromAst(n.b), d.v, d.target);
            if (lb && lb.kind === 'inf') {
                var h = astText(n) + ' → 0';
                if (hits.indexOf(h) < 0) hits.push(h);
                return { k: 'num', v: K.ZERO, paren: n.paren };
            }
        }
        if (n.k === 'div' && astHasVar(n.a, d.v) && /^[√∛∜]?[a-z](\^\(\d+\/\d+\)|[²³⁴⁵])?$/.test(astText(n.b)) && astHasVar(n.b, d.v)) { // [EN] tylko sama potęga zmiennej w mianowniku (szybko) // [EN] 3√(2 + 7/n²)/∜n → 0: góra ma granicę, dół → ∞ (S140, g015)
            var topHits = [], top = plugInfinity(n.a, d, topHits); // [EN] góra po wstawieniu zer to sama liczba; dół to dodatnia potęga n (→ ∞ przy n → ∞)
            if (d.target && d.target.at === 'inf' && !astHasVar(top, d.v)) {
                var h2 = astText(n) + ' → 0';
                if (hits.indexOf(h2) < 0) hits.push(h2);
                return { k: 'num', v: K.ZERO, paren: n.paren };
            }
        }
        if (!n.a) return n;
        var out = Object.assign({}, n);
        out.a = plugInfinity(n.a, d, hits);
        if (n.b) out.b = plugInfinity(n.b, d, hits);
        return out;
    }
    function plugText(text, v, t) { // [EN] tekst kroku z c/vᵖ → 0; null, gdy nic nie zniknęło albo zmienna została
        try {
            var hits = [], sub = plugInfinity(K.parse(text), { v: v, target: t }, hits);
            return hits.length && !astHasVar(sub, v) ? astText(sub) : null;
        } catch (x) { return null; }
    }
    function quickPlug(ast, d, ans) { // [EN] krok albo null, gdy podstawienie nie daje od razu wyniku
        if (ans.kind !== 'num') return null;
        var hits = [], sub = plugInfinity(ast, d, hits);
        if (!hits.length || astHasVar(sub, d.v)) return null;
        var got = numVal(C.fromAst(sub)), want = numVal(ans.e);
        if (!(Math.abs(got - want) <= 1e-9 * (1 + Math.abs(want)))) return null;
        // [EN] cały ułamek to „stała / coś → ±∞” (ciąg wzorcowy z wykładu): [c/∞] = 0 zamiast „1/n → 0: 0 = 0”
        var core = ast.k === 'neg' ? ast.a : ast;
        if (core.k === 'div' && !astHasVar(core.a, d.v)) {
            var cTxt = astText(core.a);
            var c = ast.k === 'neg' ? (/^[\d,.]+$|^√\d+$/.test(cTxt) ? '−' + cTxt : '−(' + cTxt + ')') : cTxt;
            var m = constOverInfMath(d.v, d.target, astText(ast), c, C.fromAst(core.b));
            if (m) return { label: 'Podstawiamy ' + d.v + ' → ' + targetText(d.target), math: m };
        }
        return { label: 'Podstawiamy ' + d.v + ' → ' + targetText(d.target), math: hits.join(', ') + ':  ' + astText(sub) + ' = ' + formatAnswer(ans).text };
    }
    // [EN] krok 1 pokazuje zapis użytkownika, a reguły liczą postać silnika (znak wyciągnięty, liczba spod pierwiastka).
    // Gdy różnią się czymś więcej niż kolejnością wyrazów — krok pośredni, żeby kolejne kroki pasowały do poprzednich.
    function sameButOrder(a, b) {
        // [EN] bez spacji, „+”, „·”; n^(3/2) = n√n — to ten sam zapis, tylko inaczej ułożony
        // [EN] (cos(x))^… = cos(x)^…: nawias wokół samej funkcji niczego nie zmienia
        var norm = function (x) { return x.replace(/([a-z])\^\(3\/2\)/g, '$1√$1').replace(/\(([a-z]+\([^()]*\))\)/g, '$1').replace(/[\s+·]/g, '').split('').sort().join(''); };
        return norm(a) === norm(b);
    }
    // [EN] nazwa z tego, co naprawdę się zmieniło (liczone w punkcie próbnym), a nie zgadywana z wyglądu zapisu
    function rewriteLabel(mine, eng, v) {
        var parts = function (t) {
            var n = K.parse(t), minus = false;
            if (n.k === 'neg') { minus = true; n = n.a; }
            return n.k === 'div' ? { minus: minus, num: n.a, den: n.b } : { minus: minus, num: n, den: { k: 'num', v: K.R(1n) } };
        };
        try {
            var a = parts(mine), b = parts(eng), env = {}, rn = NaN, rd = NaN;
            var at = function (n) { return evalAst(n, env).toNumber(); };
            // [EN] pierwszy punkt próbny w dziedzinie obu zapisów (√(2 − 7x) nie liczy się dla x > 2/7, √(x⁴ − 12) dla małych x)
            for (var pt of [Math.SQRT2 + 0.37, -Math.SQRT2 - 0.37, 0.137, 3.37, -3.37, 7.13]) {
                env[v] = rat(K.R(BigInt(Math.round(pt * 1e6)), 1000000n));
                rn = at(b.num) / at(a.num); rd = at(b.den) / at(a.den);
                if (isFinite(rn) && isFinite(rd) && rn !== 0 && rd !== 0) break;
            }
            if (!(isFinite(rn) && isFinite(rd) && rn !== 0 && rd !== 0)) throw new Error('brak punktu próbnego');
            var one = function (r) { return Math.abs(Math.abs(r) - 1) < 1e-9; };
            var factor = /\d\(/.test(eng) && !/\d\(/.test(mine);
            var minusOut = b.minus && !a.minus, cancel = !one(rn) || !one(rd);
            if (factor) return minusOut ? 'Wyłączam liczbę ujemną przed nawias' : rn < 0 && rd < 0 ? 'Wyłączam liczbę przed nawias i zmieniam znaki' : 'Wyłączam liczbę przed nawias';
            if (minusOut) return cancel ? 'Wyłączam minus przed ułamek i skracam' : 'Wyłączam minus przed ułamek';
            if (cancel && Math.abs(rn - rd) < 1e-9 * Math.max(1, Math.abs(rn))) return 'Skracam ułamek';
            if (!cancel && rn < 0 && rd < 0) return 'Zmieniam znak licznika i mianownika';
            if (!cancel && a.minus && !b.minus && (rn < 0) !== (rd < 0)) return rd < 0 ? 'Przenoszę minus do mianownika' : 'Przenoszę minus do licznika';
        } catch (x) { /* [EN] nie da się sprawdzić — neutralna nazwa niżej */ }
        if (/\d,\d/.test(mine) && !/\d,\d/.test(eng)) return 'Zamieniam ułamek dziesiętny na zwykły'; // [EN] 0,06/n → 3/(50n) (lokata z wykładu AIE)
        return 'Zapisuję to samo inaczej';
    }
    // [EN] „Wyłączam liczbę (ujemną) przed nawias”: skąd −2(…) — każdy wyraz dzielony przez −2 (zrzut Mateusza 2026-12-02:
    // „nie wiem, skąd tu się wziął minus”). Linia „przed = k(…)” idzie pod ⟪k(…)⟫ (attachRows); przy obu stronach — cały ułamek.
    function factorRows(label, before, after) {
        if (!/^Wyłączam liczbę (ujemną )?przed nawias/.test(label)) return '';
        var parts = function (t) {
            var n = K.parse(t), minus = false;
            if (n.k === 'neg') { minus = true; n = n.a; }
            return n.k === 'div' ? { minus: minus, num: n.a, den: n.b } : { minus: minus, num: n, den: null };
        };
        var unp = function (n) { return n.paren ? Object.assign({}, n, { paren: false }) : n; };
        var terms = function (n, sign, out) { // [EN] wyrazy sumy w kolejności z zapisu, ze znakiem
            if (n.k === 'add' && !n.paren) { terms(n.a, sign, out); terms(n.b, sign, out); }
            else if (n.k === 'sub' && !n.paren) { terms(n.a, sign, out); terms(n.b, -sign, out); }
            else out.push(sign < 0 ? { k: 'neg', a: n } : n);
            return out;
        };
        var fsKey = function (t) { return C.show([C.term(ONE, t.fs)]); };
        // [EN] przed = k · inner (inner: strona „po” bez liczby z przodu); null, gdy to nie jest stała wielokrotność
        var side = function (x, y, minusAfter) {
            if (!x || !y) return null;
            y = unp(y);
            var kA = ONE, inner = y;
            if (y.k === 'mul' && y.a.k === 'num' && y.b.paren) { kA = y.a.v; inner = unp(y.b); }
            if (minusAfter) kA = K.neg(kA);
            var B = fold(C.expandExpr(C.fromAst(unp(x)))), I = fold(C.expandExpr(C.fromAst(inner)));
            var mate = B.length && I.filter(function (t) { return fsKey(t) === fsKey(B[0]); })[0];
            if (!mate) return null;
            var k = K.div(B[0].c, mate.c);
            if (fold(C.expandExpr(C.cSub(B, C.cMul(C.num(k), I)))).length) return null;
            return { k: k, kA: kA, x: unp(x), inner: inner };
        };
        var kText = function (k, body) { return (K.eq(k, ONE) ? '' : K.eq(k, K.neg(ONE)) ? '−' : K.fmt(k)) + '(' + body + ')'; };
        try {
            var a = parts(before), b = parts(after);
            if (a.minus) return '';
            var N = side(a.num, b.num, b.minus), D = a.den ? side(a.den, b.den, false) : null;
            if (!N || (a.den && !D)) return '';
            var moved = [N, D].filter(function (q) { return q && !K.eq(q.k, ONE); });
            if (!moved.length) return '';
            var lineOf = function (q) { // [EN] 10n − 2n² + 2√… = −2(−5n + n² − √…) = −2(n² − 5n − √…)
                var ts = terms(q.x, 1, []), inner = ts.map(function (t, i) {
                    var w = C.show(fold(C.cMul(C.fromAst(t), C.num(K.div(ONE, q.k)))));
                    return i === 0 ? w : /^−/.test(w) ? ' − ' + w.slice(1) : ' + ' + w;
                }).join(''), innerAfter = astText(q.inner);
                return astText(q.x) + ' = ' + kText(q.k, inner) + (inner !== innerAfter ? ' = ' + kText(q.k, innerAfter) : '');
            };
            var one = moved.length === 1 && K.eq(moved[0].k, moved[0].kA) && (moved[0] === N ? !D || K.eq(D.kA, ONE) : K.eq(N.kA, ONE));
            if (one) {
                var target = kText(moved[0].k, astText(moved[0].inner));
                return after.indexOf(target) >= 0 ? '\n' + lineOf(moved[0]) : '';
            }
            if (!D) return '';
            // [EN] obie strony (wyłączam i skracam): (2x² − 6x)/(4x − 12) = 2(x² − 3x)/(4(x − 3)) = (x² − 3x)/(2(x − 3))
            var pn = function (q) { return kText(q.k, astText(q.inner)); };
            return after.indexOf('/') > 0 ? '\n' + before + ' = ' + pn(N) + '/(' + pn(D) + ') = ' + after : '';
        } catch (err) { return ''; }
    }
    function rewriteStep(ast, d, e) {
        var head = limHead(d.v, d.target), mine;
        try { mine = astText(ast, 2); } catch (x) { return null; }
        var eng = limOf(d.v, d.target, e).slice(head.length);
        if (mine === eng) return null;
        // [EN] te same znaki w innej kolejności to też (3 − √x)/(4 − x) → (√x − 3)/(x − 4): przemilczana zmiana znaków (2026-12-02)
        if (sameButOrder(mine, eng) && rewriteLabel(mine, eng, d.v) === 'Zapisuję to samo inaczej') return null;
        var bare = function (x) { return /^\(.*\)$/.test(x) && !/\)\s*[^\s)]/.test(x.slice(1, -1).replace(/\([^()]*\)/g, '')) ? x.slice(1, -1) : x; };
        // [EN] pięć różnych przekształceń pod jedną etykietą rozbite na prawdziwe nazwy (każda ma własne hasło)
        var surd = /[√∛]\d+[√∛]/, label = surd.test(eng) && !surd.test(mine) ? 'Wyłączam liczbę spod pierwiastka' : rewriteLabel(mine, eng, d.v);
        var rows = [];
        if (label === 'Wyłączam liczbę spod pierwiastka') eng.replace(/([√∛])(\d+)\1\(([^()]*)\)/g, function (m, r, k, inner) { // [EN] 8n³ − 4n² = 4(2n³ − n²) (S166)
            try { rows.push(C.show(fold(C.expandExpr(C.cMul(C.num(K.R(BigInt(k))), C.fromAst(K.parse(inner))))) ) + ' = ' + k + '(' + inner + ')'); } catch (x) { /* [EN] bez wiersza */ }
            return m;
        });
        return { label: label, math: attachRows(bare(mine) + ' = ' + bare(eng) + (rows.length ? '\n' + rows.join('\n') : '') + factorRows(label, mine, eng)) };
    }
    // ── Podstawienie t = g(n) (wykład AIE: (1 + 1/aₙ)^aₙ → e dla KAŻDEGO ciągu aₙ → ±∞): n!, ∛(n + 1) ──
    // Gdy zwykłe reguły nie dają rady, a zmienna siedzi tylko w kopiach jednego kawałka g → ±∞, liczymy lim F(t) przy t → ±∞.
    // Poprawne zawsze: granica funkcji F(t) przy t → ∞ daje tę samą granicę F(g(n)), gdy g(n) → ∞.
    var _substDepth = 0;
    function run(d) {
        if (d.cont) return continuity(d);
        try { return runOld(d); }
        catch (err) {
            if (!(err instanceof NotSupported || err instanceof RangeError) || _substDepth) throw err;
            var nat = runNative(d);
            if (nat) return nat;
            throw err;
        }
    }
    function runOld(d) {
        try { return runDirect(d); }
        catch (err) {
            if (!(err instanceof NotSupported) || _substDepth || isFiniteTarget(d.target)) throw err;
            var got = null;
            _substDepth++;
            try { got = runSubst(d); } finally { _substDepth--; }
            if (got) return got;
            throw err;
        }
    }
    // [EN] stary silnik nie umie, nowy (sposoby natywne, js/methods-limits.js) umie: wynik tylko po zgodzie z liczbami
    //      z zapisu użytkownika (ta sama bramka co tu: numericLimitAst); kroki dokłada mergeNative, stare znikają (explain.natywne)
    function runNative(d) {
        var G = typeof window !== 'undefined' ? window : globalThis, R = G.MATM0_METHODS, T = G.MATM0_TREE;
        if (!R || !T || !d.raw) return null;
        var w = R.solveNative({ zadanie: d.raw, tytuł: 'Granica' }).wynik;
        if (!w || !('drzewo' in w)) return null;
        var ans, ast, head;
        var pars = (d.src.match(/(?<![a-zα-ω])[a-z](?![a-z(])/g) || []).filter(function (p, i, all) { return p !== d.v && p !== 'e' && all.indexOf(p) === i; });
        if (pars.length) return runNativeParam(d, w, pars, T);
        try {
            var v = T.evalTree(w.drzewo, {});
            // [EN] „granica nie istnieje” (strony różne) — bramka sprawdza, że liczby też dają dwie różne strony (audyt #68)
            ans = T.isDNE(w.drzewo) ? { kind: 'dne' } : v === Infinity || v === -Infinity ? { kind: 'inf', sign: v > 0 ? 1 : -1 } : { kind: 'num', e: fold(C.fromAst(T.parse(T.treeText(w.drzewo)))) };
            ast = K.parse(d.src);
            head = limHead(d.v, d.target) + astText(ast, 2);
        } catch (x) { return null; }
        if (!agrees(ans, numericLimitAst(ast, d.v, d.target))) return null;
        var out = formatAnswer(ans), res = K.done('Granica', out.text, out.value, [{ label: 'Wynik', math: head + ' = ' + out.text }]);
        res.explain.natywne = true;
        return res;
    }
    // [EN] D3b: wynik z parametrem (eˣ, cos x) — bramka liczbowa dla kilku wartości parametru, także ujemnych
    function runNativeParam(d, w, pars, T) {
        var ast, head, text;
        try {
            ast = K.parse(d.src);
            head = limHead(d.v, d.target) + astText(ast, 2);
            text = C.show(fold(C.fromAst(K.parse(T.treeText(w.drzewo)))));
        } catch (x) { return null; }
        var ok = [0.7318, -1.2913, 2.137].every(function (base) {
            var env = {}, src = d.src;
            pars.forEach(function (p, i) {
                env[p] = base + 0.1093 * i;
                src = src.replace(new RegExp('(?<![a-zα-ω])' + p + '(?![a-z(])', 'g'), '(' + env[p] + ')');
            });
            var val = T.evalTree(w.drzewo, env), chk;
            try { chk = numericLimitAst(K.parse(src), d.v, d.target); } catch (x) { return false; }
            return !!chk && chk.kind === 'num' && isFinite(val) && Math.abs(val - chk.value) <= Math.max(1e-9, 10 * (chk.err || 0)) * (1 + Math.abs(chk.value));
        });
        if (!ok) return null;
        var res = K.done('Granica', text, null, [{ label: 'Wynik', math: head + ' = ' + text }]);
        res.explain.natywne = true;
        return res;
    }
    function replaceKey(n, key, repl) {
        if (!n || typeof n !== 'object' || !n.k) return n;
        if (n.k !== 'num' && n.k !== 'var' && astText(n) === key) return Object.assign({}, repl, { paren: n.paren });
        var out = Object.assign({}, n);
        if (n.a) out.a = replaceKey(n.a, key, repl);
        if (n.b) out.b = replaceKey(n.b, key, repl);
        return out;
    }
    function runSubst(d) {
        var ast = K.parse(d.src), v = d.v, seen = {}, cands = [];
        (function walk(n) {
            if (!n || typeof n !== 'object' || !n.k) return;
            // [EN] tylko silnia i pierwiastek (n!, √(n + 1), ∛n) — inne kawałki zwykłe reguły już próbowały; każda próba kosztuje (pisanie na żywo)
            var rootLike = n.k === 'sqrt' || (n.k === 'pow' && n.b.k === 'num' && !K.isInt(n.b.v));
            if (n !== ast && (n.k === 'fact' || rootLike) && astHasVar(n, v)) {
                var key = astText(n);
                if (!seen[key]) { seen[key] = 1; cands.push({ n: n, key: key }); }
            }
            walk(n.a); walk(n.b);
        })(ast);
        // [EN] najpierw silnia (n! to „ciąg aₙ” z wykładu), potem największy kawałek
        cands.sort(function (x, y) { return (y.n.k === 'fact' ? 1 : 0) - (x.n.k === 'fact' ? 1 : 0) || y.key.length - x.key.length; });
        var tv = /(^|[^a-z])t([^a-z]|$)/.test(astText(ast)) ? 'm' : 't';
        for (var i = 0; i < cands.length && i < 3; i++) {
            var c = cands[i], sub = replaceKey(ast, c.key, { k: 'var', v: tv });
            if (astHasVar(sub, v)) continue;
            var tt;
            if (c.n.k === 'fact') {
                if (d.target.at !== 'inf' || !(c.n.a.k === 'var' && c.n.a.v === v)) continue;
                tt = { at: 'inf', side: 0 };
            } else {
                var lg = numericLimitAst(c.n, v, d.target);
                if (!lg || lg.kind !== 'inf') continue;
                tt = { at: lg.sign < 0 ? '-inf' : 'inf', side: 0 };
            }
            var inner;
            try { inner = runDirect({ src: astText(sub), v: tv, target: tt }); }
            catch (err) { if (err instanceof NotSupported || err instanceof RangeError) continue; throw err; }
            finally { C.setVar(v); }
            if (!inner || !inner.explain || /nie istnieje/.test(inner.text)) continue;
            var head = limHead(v, d.target) + astText(ast);
            var wrap = function (st) {
                var out = [{ label: 'Granica', math: head },
                    { label: 'Podstawiamy ' + tv + ' = ' + c.key, math: tv + ' = ' + c.key + ',  ' + v + ' → ' + targetText(d.target) + ' ⇒ ' + tv + ' → ' + targetText(tt), formula: { id: 'podstawienie-w-granicy' } }];
                st.forEach(function (x, j) {
                    if (j === st.length - 1 && x.label === 'Wynik') {
                        var at = x.math.indexOf(' = ' + inner.text);
                        out.push(Object.assign({}, x, { math: head + (at >= 0 ? x.math.slice(at) : ' = ' + inner.text) }));
                    } else out.push(x);
                });
                return out;
            };
            var res = K.done('Granica', inner.text, inner.value, wrap(inner.explain.steps));
            if (inner.explain.methods) res.explain.methods = inner.explain.methods.map(function (m) { return Object.assign({}, m, { steps: wrap(m.steps) }); });
            return res;
        }
        return null;
    }
    function runDirect(d) {
        C.setVar(d.v); // [EN] przed budowaniem: kolejność wyrazów liczy się od potęgi TEJ zmiennej
        _first = null;
        var ast = K.parse(d.src), e = C.fromAst(ast);
        var ans, ind, steps;
        _work = 0; _budget = WORK_BUDGET;
        try {
            ind = indeterminate(e, d.v, d.target);
            if (!ind && ast.k === 'mul') { // [EN] iloczyn wpisany przez użytkownika — silnik mógł go już rozpisać na sumę
                var ka = kindOf(numericLimitAst(ast.a, d.v, d.target)), kb = kindOf(numericLimitAst(ast.b, d.v, d.target));
                if ((ka === '∞' && kb === '0') || (ka === '0' && kb === '∞')) ind = '0 · ∞';
            }
            // [EN] symbol nieoznaczony do stuknięcia: dymek „co to znaczy” (słownik: nieoznaczone)
            steps = [ind ? { label: 'Granica', math: userLim(d, e) + '  [⟦' + ind + '⟧]', formula: { id: 'nieoznaczone' } } : { label: 'Granica', math: userLim(d, e) }];
            if (ind === '∞/∞' && ast.k === 'div') { // [EN] skąd ∞/∞: granica licznika i mianownika osobno (jak przy 0/0 rachunek)
                var infRows = [ast.a, ast.b].map(function (x) {
                    var r = numericLimitAst(x, d.v, d.target);
                    if (!r || r.kind !== 'inf') return null;
                    var t = astText(x, 2);
                    var top = t; while (/\([^()]*\)/.test(top)) top = top.replace(/\([^()]*\)/g, ''); // [EN] nawias tylko przy sumie na wierzchu
                    return limHead(d.v, d.target) + (/[+−]/.test(top.replace(/^−/, '')) ? '(' + t + ')' : t) + ' = ' + (r.sign > 0 ? '+∞' : '−∞');
                });
                if (infRows[0] && infRows[1]) steps[0].math += '\n' + infRows.join('\n');
            }
            if (ind === '0/0' && ast.k === 'div' && isFiniteTarget(d.target)) { // [EN] skąd 0/0: licznik i mianownik osobno, każdy kończy się zerem
                // [EN] ułamek w ułamku (sin(x)/x w liczniku) nie daje się podstawić — wtedy bez dodatkowych linii
                var sub = null;
                try {
                    sub = [ast.a, ast.b].map(function (x) {
                        var ex = C.fromAst(x), ch = plugSteps(ex, d.v, d.target, fold(substitute(ex, d.v, pointExpr(d.target))));
                        if (ch[ch.length - 1] !== '0') throw new NotSupported();
                        return (C.show(ex) === d.v ? d.v + ' = ' : '') + ch.join(' = '); // [EN] sama zmienna: „x = 0”, nie gołe „0”
                    });
                } catch (x) { sub = null; }
                if (sub) {
                    steps[0].math += '\n' + sub.join('\n');
                    steps[0].formula.here = '[0/0]';
                }
            }
            var quick = null;
            if (!ind && !isFiniteTarget(d.target)) {
                ans = limitOf(e, d.v, d.target, null, 0);
                quick = quickPlug(ast, d, ans);
            }
            if (quick) steps.push(quick);
            else {
                _work = 0; // [EN] pierwszy przebieg (sprawdzenie „wstaw od razu”) nie zjada budżetu drugiemu
                var bridge = rewriteStep(ast, d, e);
                if (bridge) steps.push(bridge);
                ans = limitOf(e, d.v, d.target, steps, 0);
            }
        }
        finally { _budget = Infinity; }
        var truth = numericLimitAst(ast, d.v, d.target);
        if (!agrees(ans, truth)) throw new NotSupported(); // [EN] nigdy błędnego wyniku — liczone z zapisu użytkownika
        var out = formatAnswer(ans), first = _first;
        steps.push({ label: 'Wynik', math: userLim(d, e) + ' = ' + out.text });
        var res = K.done('Granica', out.text, out.value, steps);
        // [EN] drugi sposób: 0/0 przy x → liczba — de l'Hospital obok rozkładu/sprzężenia/znanej granicy (Mateusz, zadania 7–9)
        if (ind === '0/0' && isFiniteTarget(d.target) && METHOD[first]) {
            var alt = methodStart(steps);
            _prefer = lHospital; _work = 0; _budget = WORK_BUDGET;
            try {
                var ansL = limitOf(e, d.v, d.target, alt, 0);
                if (_first === 'lHospital' && agrees(ansL, truth) && formatAnswer(ansL).text === out.text) {
                    alt.push({ label: 'Wynik', math: userLim(d, e) + ' = ' + out.text, final: true });
                    // [EN] przy ∛ i ∜ to nie sprzężenie, tylko różnica sześcianów / czwartych potęg (jak w dymku)
                    var cube = steps.some(function (s) { return s.formula && s.formula.id === 'roznica-szescianow'; });
                    var fourth = steps.some(function (s) { return s.formula && s.formula.id === 'roznica-czwartych'; });
                    var name = cube ? 'Różnica sześcianów' : fourth ? 'Różnica czwartych potęg' : METHOD[first];
                    if (JSON.stringify(alt.map(function (x) { return x.math; })) !== JSON.stringify(steps.map(function (x) { return x.math; }))) res.explain.methods = [{ label: name, steps: steps }, { label: "de l'Hospital", steps: alt }]; // [EN] S135: bez dwóch identycznych
                }
            } catch (err) { if (!(err instanceof NotSupported) && !(err instanceof RangeError)) throw err; }
            finally { _prefer = null; _budget = Infinity; }
        }
        // [EN] rozkład szkolny jest domyślny; dzisiejsze kroki z tabelkami to osobny sposób „Schemat Hornera”, gdy się różnią
        if (ind === '0/0' && isFiniteTarget(d.target) && first === 'factorCancel') {
            var alt3 = methodStart(steps);
            _prefer = factorCancel; _factorMode = 'horner'; _work = 0; _budget = WORK_BUDGET;
            try {
                var ansH = limitOf(e, d.v, d.target, alt3, 0);
                if (_first === 'factorCancel' && agrees(ansH, truth) && formatAnswer(ansH).text === out.text) {
                    alt3.push({ label: 'Wynik', math: userLim(d, e) + ' = ' + out.text, final: true });
                    var key = function (st) { return JSON.stringify(st.map(function (x) { return x.math; })); }; // [EN] same etykiety się różnią (x⁵ − 1) — to nie inny sposób
                    if (key(alt3) !== key(steps)) res.explain.methods = (res.explain.methods || [{ label: METHOD[first], steps: steps }]).map(function (m, i) { return i ? m : Object.assign({ variant: 'Zwykły rozkład' }, m); }).concat([{ label: METHOD[first], variant: 'Schemat Hornera', steps: alt3 }]); // [EN] wariant rozkładu, nie osobny pomysł
                }
            } catch (err) { if (!(err instanceof NotSupported) && !(err instanceof RangeError)) throw err; }
            finally { _prefer = null; _factorMode = 'school'; _budget = Infinity; }
        }
        // [EN] wariant sprzężenia: √A + √B − 2n → (√A − n) + (√B − n), każda para osobno — bez piętrowego sprzężenia (Gemini, zeszyt 2026-12-02)
        if (first === 'conjugate' && splitPairs.test(e, d.v, d.target)) {
            var alt4 = methodStart(steps);
            _prefer = splitPairs; _work = 0; _budget = WORK_BUDGET;
            try {
                var ansP = limitOf(e, d.v, d.target, alt4, 0);
                if (_first === 'splitPairs' && agrees(ansP, truth) && formatAnswer(ansP).text === out.text) {
                    alt4.push({ label: 'Wynik', math: userLim(d, e) + ' = ' + out.text, final: true });
                    var base = res.explain.methods || [{ label: METHOD[first], steps: steps }];
                    base[0].variant = base[0].variant || 'Sprzężenie całości';
                    res.explain.methods = base.slice(0, 1).concat([{ label: base[0].label, variant: 'Rozbijamy na dwie różnice', steps: alt4 }], base.slice(1));
                }
            } catch (err) { if (!(err instanceof NotSupported) && !(err instanceof RangeError)) throw err; }
            finally { _prefer = null; _budget = Infinity; }
        }
        // [EN] skrót [c/∞] = 0 (wykład AIE) jest domyślny; dawne zakończenie z wyciąganiem najwyższej potęgi zostaje jako wariant
        var usedShort = function (st) { return st.slice(1, -1).some(function (x) { return /^Podstawiamy \w → /.test(x.label) && /\] = 0$/.test(x.math); }); };
        if (!isFiniteTarget(d.target) && usedShort(steps) && !/^Podstawiamy /.test(steps[1].label)) {
            var alt6 = methodStart(steps);
            _noConstInf = true; _prefer = RULES.filter(function (r) { return r.name === first; })[0] || null; _work = 0; _budget = WORK_BUDGET;
            try {
                var ansW = limitOf(e, d.v, d.target, alt6, 0);
                if (agrees(ansW, truth) && formatAnswer(ansW).text === out.text) {
                    alt6.push({ label: 'Wynik', math: userLim(d, e) + ' = ' + out.text, final: true });
                    var ms6 = res.explain.methods || [{ label: METHOD[first] || 'Krok po kroku', steps: steps }];
                    var at6 = ms6.indexOf(ms6.filter(function (m) { return m.steps === steps; })[0]);
                    if (at6 < 0) at6 = 0;
                    ms6[at6].variant = ms6[at6].variant || 'Krótko: [c/∞] = 0';
                    res.explain.methods = ms6.slice(0, at6 + 1).concat([{ label: ms6[at6].label, variant: 'Wyciągamy najwyższą potęgę', steps: alt6 }], ms6.slice(at6 + 1));
                }
            } catch (err) { if (!(err instanceof NotSupported) && !(err instanceof RangeError)) throw err; }
            finally { _noConstInf = false; _prefer = null; _budget = Infinity; }
        }
        // [EN] wariant rozkładu przy √x (x → a, 0/0): podstawienie t = √x i zwykły ułamek wymierny w t
        if (ind === '0/0' && sqrtSub.test(e, d.v, d.target)) {
            var alt5 = methodStart(steps);
            _prefer = sqrtSub; _work = 0; _budget = WORK_BUDGET;
            try {
                var ansT = limitOf(e, d.v, d.target, alt5, 0);
                if (_first === 'sqrtSub' && agrees(ansT, truth) && formatAnswer(ansT).text === out.text) {
                    alt5.push({ label: 'Wynik', math: userLim(d, e) + ' = ' + out.text, final: true });
                    var ms5 = res.explain.methods || [{ label: METHOD[first], steps: steps }];
                    var at5 = ms5.map(function (m) { return m.label; }).indexOf('de l\'Hospital');
                    var item5 = { label: METHOD.factorCancel, variant: 'Podstawienie t = √' + d.v, steps: alt5 };
                    res.explain.methods = at5 < 0 ? ms5.concat([item5]) : ms5.slice(0, at5).concat([item5], ms5.slice(at5)); // [EN] szkolny przed de l'Hospitalem
                }
            } catch (err) { if (!(err instanceof NotSupported) && !(err instanceof RangeError)) throw err; }
            finally { _prefer = null; _budget = Infinity; C.setVar(d.v); }
        }
        // [EN] etap 1 sposobów: 1^∞ — wzór skrócony obok dorabiania jedynki; ∞/∞ — de l'Hospital obok najwyższej potęgi
        var other = !res.explain.methods && (ind === '1^∞' && first === 'eLimit' ? eShortcut : ind === '∞/∞' && first === 'dominantPower' && d.v !== 'n' ? lHospital : null);
        if (other) {
            var alt2 = methodStart(steps);
            _prefer = other; _work = 0; _budget = WORK_BUDGET;
            try {
                var ans2 = limitOf(e, d.v, d.target, alt2, 0);
                if (_first === other.name && agrees(ans2, truth) && formatAnswer(ans2).text === out.text) {
                    alt2.push({ label: 'Wynik', math: userLim(d, e) + ' = ' + out.text, final: true });
                    res.explain.methods = [{ label: METHOD[first], steps: steps }, { label: METHOD[other.name], steps: alt2 }];
                }
            } catch (err) { if (!(err instanceof NotSupported) && !(err instanceof RangeError)) throw err; }
            finally { _prefer = null; _budget = Infinity; }
        }
        // [EN] wykład AIE, pierwszy sposób dla 1^∞: ((an + b)/(an + c))^(pn) = (1 + (b/a)/n)^(pn) / (1 + (c/a)/n)^(pn) → e^(pb/a) / e^(pc/a)
        if (ind === '1^∞' && d.target.at === 'inf') {
            var alt7 = null;
            try { alt7 = twoELimits(d, ast, steps, out.text); } catch (err) { if (!(err instanceof NotSupported)) throw err; }
            if (alt7) res.explain.methods = (res.explain.methods || [{ label: METHOD[first], steps: steps }]).concat([{ label: 'Dwie granice z e', steps: alt7 }]);
        }
        // [EN] sposób szkolny jako dodatkowa opcja w przełączniku (domyślny zostaje pierwszy, najkrótszy)
        if (ind === '∞/∞' && first === 'dominantPower') {
            var sch = null;
            try { sch = schoolDivide(d, ast, steps, out.text); } catch (err) { if (!(err instanceof NotSupported)) throw err; }
            if (sch) res.explain.methods = (res.explain.methods || [{ label: METHOD[first], steps: steps }]).concat([{ label: METHOD[first], variant: 'Dzielimy przez najwyższą potęgę', steps: sch }]); // [EN] ten sam pomysł, inne wykonanie
        }
        // [EN] e², 1000000e^(3/50): przybliżenie w kroku „Wynik”, jak na wykładzie (K·e^0,06 ≈ 1 061 836,55)
        if (/[eπ√]/.test(out.text) && !/[a-df-zA-Zą-ž]/.test(out.text) && typeof out.value === 'number' && isFinite(out.value) && (Math.abs(out.value) >= 1e-4 && Math.abs(out.value) < 1e15)) { // [EN] bez zapisu „e-14”
            var approx = ' ≈ ' + K.fmtApprox(out.value);
            [steps].concat((res.explain.methods || []).map(function (m) { return m.steps; })).forEach(function (st) {
                var w = st[st.length - 1];
                if (w && w.label === 'Wynik' && w.math.slice(-out.text.length) === out.text) w.math += approx;
            });
        }
        return res;
    }
    // [EN] współczynniki [c0, c1] wyrażenia liniowego w v (2n + 3, n, −n + 5); null, gdy to nie jest c1·v + c0
    function linOf(n, v) {
        switch (n.k) {
            case 'num': return [n.v, K.ZERO];
            case 'var': return n.v === v ? [K.ZERO, ONE] : null;
            case 'neg': { var a = linOf(n.a, v); return a && [K.neg(a[0]), K.neg(a[1])]; }
            case 'add': case 'sub': {
                var x = linOf(n.a, v), y = linOf(n.b, v);
                if (!x || !y) return null;
                return n.k === 'add' ? [K.add(x[0], y[0]), K.add(x[1], y[1])] : [K.sub(x[0], y[0]), K.sub(x[1], y[1])];
            }
            case 'mul': {
                var p = linOf(n.a, v), q = linOf(n.b, v);
                if (!p || !q) return null;
                if (K.isZero(p[1])) return [K.mul(p[0], q[0]), K.mul(p[0], q[1])];
                if (K.isZero(q[1])) return [K.mul(q[0], p[0]), K.mul(q[0], p[1])];
                return null;
            }
        }
        return null;
    }
    function twoELimits(d, ast, steps, outText) {
        if (ast.k !== 'pow' || ast.a.k !== 'div') return null;
        var v = d.v, N = linOf(ast.a.a, v), D = linOf(ast.a.b, v), G = linOf(ast.b, v);
        if (!N || !D || !G || K.isZero(N[1]) || !K.eq(N[1], D[1]) || !K.isZero(G[0]) || K.isZero(G[1])) return null;
        var a = N[1], b = K.div(N[0], a), c = K.div(D[0], a), p = G[1];
        var fr = function (x) { return K.isInt(x) ? K.fmt(x) : '(' + K.fmt(x) + ')'; };
        var piece = function (x) { var neg = x.n < 0n; return (neg ? ' − ' : ' + ') + fr(neg ? K.neg(x) : x) + '/' + v; };
        var aV = (K.eq(a, ONE) ? '' : fr(a)) + v, gT = astText(ast.b, 6);
        var eP = function (x) { return K.isInt(x) && x.n >= 0n ? 'e^' + K.fmt(x) : 'e^(' + K.fmt(x) + ')'; };
        var head = limHead(v, d.target);
        var bigB = K.mul(p, b), bigC = K.mul(p, c), diff = K.sub(bigB, bigC);
        var alt = [steps[0]];
        alt.push({ label: 'Dzielę licznik i mianownik przez ' + aV, math: head + '((' + astText(ast.a.a, 1) + ')/(' + astText(ast.a.b, 1) + '))^' + gT
            + ' = ' + head + '(1' + piece(b) + ')^' + gT + '/(1' + piece(c) + ')^' + gT, formula: { id: 'granica-najwyzsza-potega' } });
        alt.push({ label: 'Każda potęga dąży do e', math: '(1' + piece(b) + ')^' + gT + ' → ' + eP(bigB) + '\n(1' + piece(c) + ')^' + gT + ' → ' + eP(bigC), formula: { id: 'e' } });
        alt.push({ label: 'Dzielę potęgi o tej samej podstawie', math: eP(bigB) + '/' + eP(bigC) + ' = e^(' + K.fmt(bigB) + (bigC.n < 0n ? ' + ' + K.fmt(K.neg(bigC)) : ' − ' + K.fmt(bigC)) + ') = ' + eP(diff) + ' = ' + outText, formula: { id: 'granica-ilorazu' } });
        alt.push({ label: 'Wynik', math: steps[steps.length - 1].math, final: true });
        return alt;
    }
    // [EN] sposób szkolny (Mateusz, zeszyt 2026-11-27): dzielimy licznik i mianownik przez najwyższą potęgę CAŁEGO ułamka;
    // gdy wyższa jest na górze, wychodzi [c/0⁺] = ±∞ („bo n jest zawsze dodatnie”), gdy na dole — 0/c = 0
    function schoolDivide(d, ast, steps, outText) {
        if (d.target.at !== 'inf' || ast.k !== 'div') return null;
        // [EN] licznik i mianownik jak w zapisie użytkownika (bez wyciągania minusa przed ułamek, które robi pierwszy sposób)
        var fr = { N: C.fromAst(ast.a), D: C.fromAst(ast.b) }, v = d.v;
        var flat = function (x) { return x.length === 1 && x[0].fs.length === 1 && x[0].fs[0].b.k === 'sum' && K.eq(x[0].fs[0].e, ONE) ? C.expandExpr(x) : x; };
        var parts = function (x) {
            return flat(x).map(function (t) {
                var r = pullTerm(t, v, 1);
                if (!C.isNumber(r.rest)) throw new NotSupported();
                return { c: C.numberOf(r.rest), p: r.p };
            });
        };
        var nP, dP;
        try { nP = parts(fr.N); dP = parts(fr.D); } catch (x) { return null; }
        var top = function (ps) { return ps.reduce(function (m, x) { return K.toNum(x.p) > K.toNum(m) ? x.p : m; }, ps[0].p); };
        var pN = top(nP), pD = top(dP);
        if (K.eq(pN, pD)) return null; // [EN] równe potęgi: to ten sam rachunek co „Najwyższa potęga”
        var P = K.toNum(pN) > K.toNum(pD) ? pN : pD, U = uText(v, 1, P), head = limHead(v, d.target);
        var join = function (ps, f) {
            return ps.map(function (x, i) { var neg = x.c.n < 0n, a = f(neg ? K.neg(x.c) : x.c, K.sub(P, x.p)); return (i ? (neg ? ' − ' : ' + ') : (neg ? '−' : '')) + a; }).join('');
        };
        var piece = function (c, q) { return K.isZero(q) ? K.fmt(c) : K.fmt(c) + '/' + uText(v, 1, q); };
        var zero = function (c, q) { return K.isZero(q) ? K.fmt(c) : '0'; };
        var orig = function (a) { var t = astText(a, 2); return /^\(.*\)$/.test(t) || !/[+−]/.test(t) ? t : '(' + t + ')'; };
        var alt = [steps[0]];
        alt.push({ label: 'Dzielę licznik i mianownik przez ' + U, math: head + '(' + orig(ast.a) + '/' + U + ')/(' + orig(ast.b) + '/' + U + ') = '
            + head + '(' + join(nP, piece) + ')/(' + join(dP, piece) + ')', formula: { id: 'granica-najwyzsza-potega' } });
        var lead = function (ps, p) { return ps.filter(function (x) { return K.eq(x.p, p); })[0].c; };
        var last;
        if (K.toNum(pN) > K.toNum(pD)) {
            var cN = lead(nP, pN), cD = lead(dP, pD), posD = cD.n > 0n, sgn = (cN.n > 0n) === posD;
            last = '→ (' + join(nP, zero) + ')/(' + join(dP, zero) + ') = [' + K.fmt(cN) + '/0' + (posD ? '⁺' : '⁻') + '] = ' + (sgn ? '+∞' : '−∞');
            if ((sgn ? '+∞' : '−∞') !== outText) return null;
        } else {
            var cD2 = lead(dP, pD);
            last = '→ (' + join(nP, zero) + ')/(' + join(dP, zero) + ') = 0/' + (cD2.n < 0n ? '(' + K.fmt(cD2) + ')' : K.fmt(cD2)) + ' = 0';
            if (outText !== '0') return null;
        }
        alt.push({ label: 'Wyrazy z ' + v + ' w mianowniku dążą do 0', math: last });
        alt.push({ label: 'Wynik', math: steps[steps.length - 1].math, final: true });
        return alt;
    }
    // [EN] początek drugiego sposobu: krok 1 i ewentualne „Zapisujemy inaczej” z pierwszego
    var REWRITE_LABELS = ['Wyłączam liczbę spod pierwiastka', 'Wyłączam minus przed ułamek', 'Wyłączam liczbę przed nawias', 'Zmieniam znak licznika i mianownika'];
    function methodStart(steps) { // [EN] tylko przekształcenia zaraz na początku — nie te po sprzężeniu (S132, g083)
        var out = [steps[0]];
        for (var i = 1; i < steps.length - 1 && REWRITE_LABELS.indexOf(steps[i].label) >= 0; i++) out.push(steps[i]);
        return out;
    }
    // [EN] nazwy sposobów do przełącznika w krokach (pierwszy ruch silnika)
    var METHOD = { factorCancel: 'Rozkład na czynniki', conjugate: 'Sprzężenie', knownLimits: 'Znana granica', commonDenominator: 'Wspólny mianownik',
        eLimit: 'Dorabianie jedynki', eShortcut: 'Wzór skrócony', dominantPower: 'Najwyższa potęga', lHospital: "de l'Hospital" };

    // ── D4a: ciągłość w punkcie — jeden wzór albo funkcja klamrowa (kawałki z warunkami), też z parametrem ──
    // [EN] f ciągła w a ⇔ lim(x→a⁻) f = lim(x→a⁺) f = f(a). Granice liczy ten sam silnik granic (wszystkie sposoby),
    //      kawałek dla każdej strony wybiera warunek; czytnik kawałków (parsePieces) jest wspólny dla przyszłej klamry
    var PT = '(-?\\d+(?:[.,]\\d+|\\/\\d+)?)', AT_PT = '\\s+(?:w\\s+punkcie|w|at|dla)\\s+(?:x\\s*=\\s*)?' + PT + '\\s*\\??$';
    var CONT_RES = [
        new RegExp('^(?:zbadaj\\s+)?(?:ciaglosc|continuity)(?:\\s+(?:funkcji|of))?\\s+(.+?)' + AT_PT),
        new RegExp('^czy\\s+(?:funkcja\\s+)?(.+?)\\s+jest\\s+ciagla' + AT_PT),
        new RegExp('^(?:dla\\s+jakiego|dla\\s+jakich|wyznacz)\\s+[a-z]\\s*,?\\s*(?:(?:aby|by|zeby)\\s+)?(?:funkcja\\s+)?(.+?)\\s+(?:jest|byla)\\s+ciagla' + AT_PT)
    ];
    function detectCont(raw) {
        var s = normalize(raw), m = null;
        if (!s || s.length > K.MAX_INPUT || !/ciagl|continu/.test(s)) return null;
        for (var i = 0; i < CONT_RES.length && !m; i++) m = CONT_RES[i].exec(s);
        if (!m) return null;
        var pieces = parsePieces(m[1].replace(/^f\s*\(\s*x\s*\)\s*=\s*/, '')), target = targetOf(m[2], null);
        return pieces && target ? { cont: true, pieces: pieces, target: target, raw: raw } : null;
    }
    function ptNum(s) { var f = /^(-?\d+)\/(\d+)$/.exec(s); return f ? Number(f[1]) / Number(f[2]) : Number(s.replace(',', '.')); }
    function ptText(s) { return s.replace(/^-/, '−').replace('.', ','); }
    // [EN] „x < 1”, „x ≥ 1”, „0 < x ≤ 2”, „x ≠ 1”, „x = 1”, „pozostałych x” → lista {op, c} (x op c) albo 'else'
    function parseCond(c) {
        var N = '(-?\\d+(?:[.,]\\d+)?(?:\\/\\d+)?)', FLIP = { '<': '>', '≤': '≥', '>': '<', '≥': '≤', '=': '=', '≠': '≠' }, m;
        if (/^(?:pozostalych|innych|reszty)(?:\s+x)?$/.test(c.trim())) return 'else';
        c = c.replace(/<=|=</g, '≤').replace(/>=|=>/g, '≥').replace(/!=|<>|=\//g, '≠').replace(/\s+/g, '');
        if ((m = new RegExp('^x([<≤>≥=≠])' + N + '$').exec(c))) return [{ op: m[1], c: m[2] }];
        if ((m = new RegExp('^' + N + '([<≤>≥=≠])x$').exec(c))) return [{ op: FLIP[m[2]], c: m[1] }];
        if ((m = new RegExp('^' + N + '([<≤])x([<≤])' + N + '$').exec(c)) || (m = new RegExp('^' + N + '([>≥])x([>≥])' + N + '$').exec(c)))
            return [{ op: FLIP[m[2]], c: m[1] }, { op: m[3], c: m[4] }];
        return null;
    }
    function condHolds(cs, x) {
        return cs.every(function (p) {
            var c = ptNum(p.c);
            return p.op === '<' ? x < c : p.op === '≤' ? x <= c : p.op === '>' ? x > c : p.op === '≥' ? x >= c : p.op === '=' ? x === c : x !== c;
        });
    }
    function condText(cs) {
        if (cs.length === 2 && cs[0].op === '>' || cs.length === 2 && cs[0].op === '≥') // [EN] 0 < x ≤ 2 tak, jak na kartce
            return ptText(cs[0].c) + ' ' + (cs[0].op === '>' ? '<' : '≤') + ' x ' + cs[1].op + ' ' + ptText(cs[1].c);
        return cs.map(function (p) { return 'x ' + p.op + ' ' + ptText(p.c); }).join(', ');
    }
    /** @returns {{src: string, cond: any}[] | null} kawałki funkcji; jeden wzór bez warunku = [{src, cond: null}] */
    function parsePieces(body) {
        var parts = body.split(/\s*;\s*|,\s+(?=[^,;]*\s(?:dla|gdy)\s)/).filter(Boolean), out = [];
        for (var i = 0; i < parts.length; i++) {
            var m = /^(.+?)\s*,?\s+(?:dla|gdy|when|for|if)\s+(.+)$/.exec(parts[i].trim());
            if (!m) { if (parts.length === 1) return [{ src: parts[0].trim(), cond: null }]; return null; }
            var cond = parseCond(m[2]);
            if (!cond) return null;
            out.push({ src: m[1].trim(), cond: cond });
        }
        return out.length ? out : null;
    }
    function pieceAt(P, x) { // [EN] kawałek, którego warunek obejmuje x; dwa naraz = źle zadana funkcja
        var hit = P.filter(function (p) { return !p.cond || (p.cond !== 'else' && condHolds(p.cond, x)); });
        if (!hit.length) hit = P.filter(function (p) { return p.cond === 'else'; });
        if (hit.length > 1) throw new NotSupported();
        return hit[0] || null;
    }
    function varsOfAst(n, out) {
        if (n && typeof n === 'object') { if (n.k === 'var' && out.indexOf(n.v) < 0) out.push(n.v); varsOfAst(n.a, out); varsOfAst(n.b, out); }
        return out;
    }
    // [EN] wartość kawałka w punkcie: łańcuch podstawienia (jak w granicy) albo powód, czemu jej nie ma
    function plugPoint(p, t) {
        var v = 'x', e = C.fromAst(p.ast), num = C.numberOf(pointExpr(t)), first = '';
        try { first = astText(plugVar(K.parse(p.src), v, num, 'root')); } catch (x) { /* [EN] bez zapisu podstawienia */ }
        var env0 = {}, zeroDen = false, bad = false, at = null;
        env0[v] = decAt(t);
        if (!p.params.length) e.forEach(function (term) {
            term.fs.forEach(function (f) {
                var r0 = valueAt(function () { return evalDec(C.atomExpr(f.b), env0); }, null);
                if (!r0) bad = true; else if (f.e.n < 0n && r0.abs().lt(1e-12)) zeroDen = true;
            });
        });
        try { if (!bad && !zeroDen) at = fold(substitute(e, v, pointExpr(t))); } catch (x) { at = null; }
        if (at && !p.params.length && !isFinite(numVal(at))) at = null;
        if (!at) return { dne: true, first: first, why: zeroDen ? 'w mianowniku wychodzi 0' : 'punkt jest poza dziedziną wzoru' };
        return { at: at, chain: plugSteps(e, v, t, at, astText(p.ast)), text: C.show(at), value: p.params.length ? NaN : numVal(at) };
    }
    function sideTarget(t, side) { return { at: t.at, src: t.src, side: side }; }
    function sideName(side) { return side < 0 ? 'z lewej' : side > 0 ? 'z prawej' : ''; }
    // [EN] granica kawałka silnikiem granic; kroki trafiają do ciągłości z nagłówkiem „lim f(x) = lim (wzór)”
    function pieceLimit(p, t, side, steps) {
        var tt = sideTarget(t, side), head = limHead('x', tt) + 'f(x)', res;
        if (p.params.length) { // [EN] z parametrem: tylko kawałek ciągły w punkcie (bramka liczbowa dla kilku wartości parametru)
            var pl = plugPoint(p, t);
            if (pl.dne || !paramContinuous(p, tt, pl.at)) throw new NotSupported();
            steps.push({ label: 'Granica ' + (side ? sideName(side) : 'w x = ' + targetText(sideTarget(t, 0))), math: head + ' = ' + limHead('x', tt) + astText(p.ast, 2) + ' = ' + pl.chain.join(' = '), formula: { id: 'granica-ciaglosc' } });
            return { text: pl.text, value: NaN, at: pl.at };
        }
        var raw = 'lim x→' + (t.src != null ? t.src : t.at) + (side > 0 ? '+' : side < 0 ? '-' : '') + ' ' + p.src;
        res = run({ src: p.src, v: 'x', target: tt, raw: raw });
        var inner = res && res.explain && res.explain.steps;
        if (!inner || !inner.length) throw new NotSupported();
        var label = 'Granica ' + (side ? sideName(side) : 'w x = ' + targetText(sideTarget(t, 0)));
        var sub = inner.filter(function (s) { return s.label !== 'Wynik'; });
        if (sub.length === 1) { // [EN] granica stałej: od razu wynik
            steps.push({ label: label, math: head + ' = ' + sub[0].math.split('\n')[0] + ' = ' + res.text, formula: { id: 'granica-ciaglosc' } });
        } else if (sub.length === 2 && /^Podstawiamy x = /.test(sub[1].label)) { // [EN] zwykłe podstawienie: jedna linia łańcucha
            steps.push(Object.assign({}, sub[1], { label: label, math: head + ' = ' + sub[1].math, final: false, formula: sub[1].formula || { id: 'granica-ciaglosc' } }));
        } else {
            sub.forEach(function (s, i) {
                var st = Object.assign({}, s, { final: false });
                if (i === 0) { st.label = label; st.math = head + ' = ' + s.math; if (!st.formula) st.formula = { id: side ? 'granica-jednostronna' : 'granica-ciaglosc' }; }
                steps.push(st);
            });
            steps.push({ label: 'Granica ' + sideName(side) + (side ? ' wynosi ' : 'wynosi ') + res.text, math: head + ' = ' + res.text, formula: { id: side ? 'granica-jednostronna' : 'ciaglosc-w-punkcie' } });
        }
        return { text: res.text, value: res.value };
    }
    function paramContinuous(p, tt, at) { // [EN] lim kawałka (parametr = liczba) = wartość podstawienia dla 3 wartości parametru
        return [7318n, -12913n, 21370n].every(function (base) { // [EN] parametr podstawiony w drzewie (w tekście „ax” to jedno słowo)
            var denv = {}, nums = {};
            p.params.forEach(function (q, i) { nums[q] = K.R(base + 1093n * BigInt(i), 10000n); denv[q] = rat(nums[q]); });
            var put = function (n) {
                if (!n || typeof n !== 'object' || !n.k) return n;
                if (n.k === 'var' && nums[n.v]) return { k: 'num', v: nums[n.v], lp: true };
                var o = Object.assign({}, n); if (n.a) o.a = put(n.a); if (n.b) o.b = put(n.b); return o;
            };
            var val = valueAt(function () { return evalDec(at, denv); }, null), chk;
            try { chk = numericLimitAst(put(p.ast), 'x', tt); } catch (x) { return false; }
            return !!val && !!chk && chk.kind === 'num' && Math.abs(val.toNumber() - chk.value) <= Math.max(1e-9, 10 * (chk.err || 0)) * (1 + Math.abs(chk.value));
        });
    }
    function sameVal(a, b) { return a != null && b != null && (a === b || isFinite(a) && isFinite(b) && Math.abs(a - b) <= 1e-9 * (1 + Math.abs(a))); }
    function continuity(d) {
        var t = sideTarget(d.target, 0), aT = targetText(t), x0 = ptNum(String(t.src)), h = 1e-7 * (1 + Math.abs(x0));
        var P = d.pieces.map(function (p) { var ast = K.parse(p.src); return Object.assign({}, p, { ast: ast, params: varsOfAst(ast, []).filter(function (q) { return q !== 'x'; }) }); });
        var params = P.reduce(function (acc, p) { p.params.forEach(function (q) { if (acc.indexOf(q) < 0) acc.push(q); }); return acc; }, []);
        if (params.length > 1) throw new NotSupported(); // shortcut: jeden parametr; dwa (a i b) to układ dwóch warunków — gdy przyjdzie w zadaniach
        var L = pieceAt(P, x0 - h), Rp = pieceAt(P, x0 + h), F = pieceAt(P, x0), single = P.length === 1 && !P[0].cond;
        if (!L || !Rp) throw new NotSupported(); // shortcut: punkt na brzegu dziedziny (√x w 0) — ciągłość jednostronna później
        var fx = 'f(' + aT + ')', limL = limHead('x', sideTarget(t, -1)) + 'f(x)', limR = limHead('x', sideTarget(t, 1)) + 'f(x)';
        var steps = [{ label: 'Funkcja', math: single ? 'f(x) = ' + astText(P[0].ast) : 'f(x) = ' + P.map(function (p) { return astText(p.ast) + ' dla ' + (p.cond === 'else' ? 'pozostałych x' : condText(p.cond)); }).join('; ') }]; // [EN] wiersze klamry (expr-to-latex rowsTex)
        steps.push({ label: 'Warunek ciągłości w x = ' + aT, math: limL + ' = ' + limR + ' = ' + fx, formula: { id: 'ciaglosc-w-punkcie' } });
        // [EN] f(a)
        var Fv = F ? plugPoint(F, t) : null, why = F ? '' : ' (żaden wzór nie obejmuje x = ' + aT + ')';
        if (Fv && !Fv.dne) steps.push({ label: 'Liczę ' + fx + (single ? '' : ' ze wzoru dla ' + (F.cond === 'else' ? 'pozostałych x' : condText(F.cond))), math: fx + ' = ' + Fv.chain.join(' = '), formula: { id: 'ciaglosc-w-punkcie' } });
        else steps.push({ label: fx + ' nie istnieje', math: (Fv && Fv.first ? fx + ' = ' + Fv.first + '\n' + Fv.why : fx + why).trim(), formula: { id: 'ciaglosc-w-punkcie' } });
        // [EN] granice: jeden wzór po obu stronach → zwykła granica; różne kawałki → jednostronne
        var GL, GR;
        if (L === Rp) {
            var mark = steps.length;
            try { GL = GR = pieceLimit(L, t, 0, steps); } catch (err) { if (!(err instanceof NotSupported) || params.length) throw err; GL = null; }
            if (!GL || GL.value == null && !params.length) { steps.length = mark; GL = pieceLimit(L, t, -1, steps); GR = pieceLimit(L, t, 1, steps); } // [EN] granica nie istnieje (albo silnik nie umie obu stron naraz) → osobno strony
        } else { GL = pieceLimit(L, t, -1, steps); GR = pieceLimit(Rp, t, 1, steps); }
        if (params.length) return continuityParam(params[0], GL, GR, Fv && !Fv.dne ? Fv : null, steps, { limL: limL, limR: limR, lim: limHead('x', t) + 'f(x)', fx: fx, aT: aT, same: L === Rp });
        var two = GL === GR, Lval = GL.value, Rval = GR.value, fin = function (v) { return v != null && isFinite(v); };
        var YES = 'Funkcja jest ciągła w x = ' + aT, NO = 'Funkcja nie jest ciągła w x = ' + aT, kind, ok = false;
        if (fin(Lval) && sameVal(Lval, Rval)) {
            ok = !!Fv && !Fv.dne && sameVal(Fv.value, Lval);
            var lims = two ? limHead('x', t) + 'f(x) = ' + GL.text : limL + ' = ' + limR + ' = ' + GL.text;
            steps.push(ok ? { label: 'Granica i wartość są równe', math: lims + ' = ' + fx, formula: { id: 'ciaglosc-w-punkcie' } }
                : { label: Fv && !Fv.dne ? 'Granica jest różna od ' + fx : 'Granica istnieje, ale ' + fx + ' nie istnieje', math: lims + (Fv && !Fv.dne ? ' ≠ ' + Fv.text + ' = ' + fx : ''), formula: { id: 'ciaglosc-w-punkcie' } });
            kind = 'nieciągłość usuwalna';
        } else if (fin(Lval) && fin(Rval)) {
            steps.push({ label: 'Granice jednostronne są różne', math: limL + ' = ' + GL.text + ' ≠ ' + GR.text + ' = ' + limR, formula: { id: 'granica-jednostronna' } });
            kind = 'nieciągłość pierwszego rodzaju (skok)';
        } else {
            steps.push({ label: 'Granica nie jest liczbą', math: two ? limHead('x', t) + 'f(x) = ' + GL.text : limL + ' = ' + GL.text + ',  ' + limR + ' = ' + GR.text, formula: { id: 'granica-jednostronna' } });
            kind = 'nieciągłość drugiego rodzaju';
        }
        steps.push({ label: 'Odpowiedź', math: ok ? YES : NO + '\n' + kind });
        return K.done('Ciągłość', ok ? YES : NO, null, steps);
    }
    // [EN] parametr: granice i f(a) to wyrażenia z parametrem; dwie różne wartości przyrównujemy i rozwiązujemy silnikiem równań
    function continuityParam(q, GL, GR, Fv, steps, o) {
        var vals = [GL, GR].concat(Fv ? [Fv] : []).map(function (g) { return g.text; }).filter(function (s, i, all) { return all.indexOf(s) === i; });
        if (!Fv || vals.length !== 2) throw new NotSupported(); // shortcut: trzy różne wartości (dwa równania) albo brak f(a) — dopisać, gdy pojawi się w zadaniach
        var eqText = vals[0] + ' = ' + vals[1], sol = STEPS.run('rozwiąż ' + plainEq(vals[0]) + ' = ' + plainEq(vals[1]));
        if (!sol || !sol.explain || !/=|brak|sprzeczn/i.test(String(sol.text))) throw new NotSupported();
        steps.push({ label: 'Przyrównuję granicę i wartość', math: (o.same ? o.lim : o.limL + ' = ' + o.limR) + ' = ' + o.fx + '\n' + eqText, formula: { id: 'ciaglosc-w-punkcie' } });
        sol.explain.steps.slice(1).forEach(function (s) { if (s.label !== 'Odpowiedź') steps.push(Object.assign({}, s, { final: false })); });
        var none = !/=/.test(String(sol.text)) || new RegExp('^' + q + '\\s*∈\\s*∅').test(String(sol.text));
        steps.push({ label: 'Odpowiedź', math: none ? 'Nie ma takiego ' + q + '\nfunkcja nie jest ciągła w x = ' + o.aT : sol.text + '\nwtedy funkcja jest ciągła w x = ' + o.aT });
        return K.done('Ciągłość', none ? 'Nie ma takiego ' + q : sol.text, null, steps);
    }
    function plainEq(s) { return s.replace(/−/g, '-').replace(/·/g, '*').replace(/²/g, '^2').replace(/³/g, '^3'); }

    var API = {
        detect: detect, bodyIndex: bodyIndex, detectAt: detectAt, run: run, numericLimit: numericLimit, numericLimitAst: numericLimitAst, _evalDec: evalDec,
        _test: {
            formatAnswer: formatAnswer,
            lastWork: function () { return _work; },
            pushRule: function (r) { RULES.unshift(r); },
            popRule: function () { RULES.shift(); }
        },
        _internal: { RULES: RULES, limitOf: limitOf, line: line, limHead: limHead, targetText: targetText, substitute: substitute, pointExpr: pointExpr, agrees: agrees }
    };
    STEPS.registerLimits(API);
    if (typeof window !== 'undefined') window.MATM0_LIMITS = API;
    if (typeof self !== 'undefined') self.MATM0_LIMITS = API;
    if (typeof module !== 'undefined' && module.exports) module.exports = API;
})();
