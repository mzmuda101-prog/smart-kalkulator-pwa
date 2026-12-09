// @ts-check
(function () {
    'use strict';
    // Drzewa wyrażeń dla sposobów natywnych (spec 2026-12-05-przebudowa-krokow, 6.2): te same węzły co _core.parse
    // (num, var, const, add, sub, neg, mul, div, pow, fn) plus węzeł modelu `lim` ({k:'lim', v, t, a}), którego parser nie zna.
    // Wielomiany i funkcje wymierne o współczynnikach wymiernych (R z math-steps) — rachunek dokładny, bez liczb zmiennoprzecinkowych.

    const g = /** @type {any} */ (typeof window !== 'undefined' ? window : globalThis);
    const core = () => (g.MATM0_STEPS || (typeof module !== 'undefined' && module.exports ? require('./math-steps.js') : null))._core;

    // ── konstruktory ──
    /** @param {any} r liczba wymierna {n, d} albo liczba całkowita JS */
    const N = (r) => {
        const C = core();
        const v = typeof r === 'number' || typeof r === 'bigint' ? C.R(r) : r;
        return v.n < 0n ? { k: 'neg', a: { k: 'num', v: C.neg(v) } } : { k: 'num', v };
    };
    const V = (/** @type {string} */ v) => ({ k: 'var', v });
    const E = () => ({ k: 'const', v: 'e' });
    /** +∞ albo −∞ (wynik granicy) @param {number} s znak */
    const INF = (s) => s < 0 ? neg({ k: 'const', v: 'inf' }) : { k: 'const', v: 'inf' };
    /** wynik granicy „nie istnieje” (strony dają co innego); nie ma wartości liczbowej */
    const DNE = () => ({ k: 'const', v: 'dne' });
    const isDNE = (/** @type {any} */ n) => !!n && n.k === 'const' && n.v === 'dne';
    const add = (/** @type {any} */ a, /** @type {any} */ b) => ({ k: 'add', a, b });
    const sub = (/** @type {any} */ a, /** @type {any} */ b) => ({ k: 'sub', a, b });
    const neg = (/** @type {any} */ a) => ({ k: 'neg', a });
    /** iloczyn; „2n”, „2(n + 1)” bez kropki jak na kartce @param {any} a @param {any} b */
    const mul = (a, b) => ({ k: 'mul', a, b, implicit: a.k === 'num' && (b.k === 'var' || b.k === 'pow' && b.a.k === 'var' || b.k === 'add' || b.k === 'sub' || b.k === 'fn' || b.k === 'sqrt')
        || (a.k === 'var' || a.k === 'pow' && a.a.k === 'var' || a.k === 'abs') && b.k === 'sqrt' });
    const div = (/** @type {any} */ a, /** @type {any} */ b) => ({ k: 'div', a, b });
    const pow = (/** @type {any} */ a, /** @type {any} */ b) => ({ k: 'pow', a, b });
    const fn = (/** @type {string} */ f, /** @type {any} */ a) => ({ k: 'fn', f, a });
    const sqrt = (/** @type {any} */ a) => ({ k: 'sqrt', a });
    const abs = (/** @type {any} */ a) => ({ k: 'abs', a });
    /** granica (tylko w modelu); cel-liczba: t wymierne {n, d}, src = zapis jak w zadaniu („0.5”) @param {string} v @param {any} t @param {any} a @param {string} [src] */
    const lim = (v, t, a, src) => src ? { k: 'lim', v, t, a, src } : { k: 'lim', v, t, a };

    // ── wielomiany: tablica współczynników R od wyrazu wolnego ──
    /** @param {any[]} p */
    const trim = (p) => { const C = core(); const q = p.slice(); while (q.length > 1 && C.isZero(q[q.length - 1])) q.pop(); return q.length ? q : [C.ZERO]; };
    const deg = (/** @type {any[]} */ p) => { const q = trim(p); return q.length === 1 && core().isZero(q[0]) ? -Infinity : q.length - 1; };
    const lead = (/** @type {any[]} */ p) => { const q = trim(p); return q[q.length - 1]; };
    /** @param {any[]} a @param {any[]} b */
    function pAdd(a, b) { const C = core(); const out = []; for (let i = 0; i < Math.max(a.length, b.length); i++) out.push(C.add(a[i] || C.ZERO, b[i] || C.ZERO)); return trim(out); }
    const pNeg = (/** @type {any[]} */ a) => a.map((c) => core().neg(c));
    const pSub = (/** @type {any[]} */ a, /** @type {any[]} */ b) => pAdd(a, pNeg(b));
    /** @param {any[]} a @param {any[]} b */
    function pMul(a, b) {
        const C = core(); const out = new Array(a.length + b.length - 1).fill(C.ZERO);
        a.forEach((x, i) => b.forEach((y, j) => { out[i + j] = C.add(out[i + j], C.mul(x, y)); }));
        return trim(out);
    }
    const pScale = (/** @type {any[]} */ a, /** @type {any} */ r) => trim(a.map((c) => core().mul(c, r)));
    /** pochodna @param {any[]} a */
    const pDer = (a) => trim(a.slice(1).map((c, i) => core().mul(c, core().R(i + 1))));
    /** wartość w punkcie (dokładnie) @param {any[]} a @param {any} x */
    const pAt = (a, x) => { const C = core(); return a.reduceRight((acc, c) => C.add(C.mul(acc, x), c), C.ZERO); };
    const pIsConst = (/** @type {any[]} */ a) => trim(a).length === 1;
    /** dzielenie przez (x − r) schematem Hornera: [iloraz, reszta] @param {any[]} a @param {any} r @returns {[any[], any]} */
    function pDivLin(a, r) {
        const C = core(), q = trim(a), out = [];
        let acc = C.ZERO;
        for (let i = q.length - 1; i >= 0; i--) { acc = C.add(C.mul(acc, r), q[i]); out.unshift(acc); }
        const rest = out.shift();
        return [trim(out.length ? out : [C.ZERO]), rest];
    }
    /** krotność pierwiastka r i to, co zostaje: a = (x − r)^m · rest @param {any[]} a @param {any} r @returns {[number, any[]]} */
    function pMult(a, r) {
        const C = core();
        let m = 0, cur = trim(a);
        while (deg(cur) >= 1) { const [q, rem] = pDivLin(cur, r); if (!C.isZero(rem)) break; cur = q; m++; }
        return [m, cur];
    }

    /** drzewo → wielomian w v albo null (pierwiastki, funkcje, inne litery, dzielenie przez zmienną) @param {any} n @param {string} v @returns {any[]|null} */
    function polyOf(n, v) {
        const C = core();
        if (!n) return null;
        switch (n.k) {
            case 'num': return [n.v];
            case 'var': return n.v === v ? [C.ZERO, C.ONE] : null;
            case 'add': case 'sub': { const a = polyOf(n.a, v), b = polyOf(n.b, v); return a && b ? (n.k === 'add' ? pAdd(a, b) : pSub(a, b)) : null; }
            case 'neg': { const a = polyOf(n.a, v); return a && pNeg(a); }
            case 'mul': { const a = polyOf(n.a, v), b = polyOf(n.b, v); return a && b ? pMul(a, b) : null; }
            case 'div': { const a = polyOf(n.a, v), b = polyOf(n.b, v); return a && b && pIsConst(b) && !C.isZero(b[0]) ? pScale(a, C.div(C.ONE, b[0])) : null; }
            case 'pow': {
                const a = polyOf(n.a, v), e = polyOf(n.b, v);
                if (!a || !e || !pIsConst(e) || !C.isInt(e[0]) || e[0].n < 0n || e[0].n > 12n) return null;
                let out = [C.ONE];
                for (let i = 0n; i < e[0].n; i++) out = pMul(out, a);
                return out;
            }
            default: return null;
        }
    }
    /** drzewo → funkcja wymierna {P, Q} w v albo null @param {any} n @param {string} v @returns {{P: any[], Q: any[]}|null} */
    function ratOf(n, v) {
        const C = core();
        const p = polyOf(n, v);
        if (p) return { P: p, Q: [C.ONE] };
        if (!n) return null;
        const a = n.a && ratOf(n.a, v), b = n.b && ratOf(n.b, v);
        switch (n.k) {
            case 'add': return a && b ? { P: pAdd(pMul(a.P, b.Q), pMul(b.P, a.Q)), Q: pMul(a.Q, b.Q) } : null;
            case 'sub': return a && b ? { P: pSub(pMul(a.P, b.Q), pMul(b.P, a.Q)), Q: pMul(a.Q, b.Q) } : null;
            case 'neg': return a ? { P: pNeg(a.P), Q: a.Q } : null;
            case 'mul': return a && b ? { P: pMul(a.P, b.P), Q: pMul(a.Q, b.Q) } : null;
            case 'div': return a && b && deg(b.P) >= 0 ? { P: pMul(a.P, b.Q), Q: pMul(a.Q, b.P) } : null;
            default: return null;
        }
    }
    /** wielomian → drzewo „3n² − 2n + 1” (od najwyższej potęgi) @param {any[]} p @param {string} v */
    function polyTree(p, v) {
        const C = core();
        const q = trim(p);
        /** @type {any} */ let out = null;
        for (let i = q.length - 1; i >= 0; i--) {
            const c = q[i];
            if (C.isZero(c) && (i > 0 || out)) continue;
            const a = c.n < 0n ? C.neg(c) : c;
            const x = i === 0 ? null : i === 1 ? V(v) : pow(V(v), N(i));
            const t = !x ? N(a) : C.eq(a, C.ONE) ? x : mul(N(a), x);
            out = !out ? (c.n < 0n ? neg(t) : t) : c.n < 0n ? sub(out, t) : add(out, t);
        }
        return out;
    }
    /** P/Q jako drzewo (Q = 1 → sam licznik) @param {{P: any[], Q: any[]}} r @param {string} v */
    const ratTree = (r, v) => { const C = core(); const q = trim(r.Q); return q.length === 1 && C.eq(q[0], C.ONE) ? polyTree(r.P, v) : div(polyTree(r.P, v), polyTree(r.Q, v)); };

    // ── tekst (zapis jak w polu kalkulatora; czyta go _core.parse, rysuje stepToLatex) ──
    const PREC = { add: 1, sub: 1, neg: 2, mul: 3, div: 4, pow: 5, lim: 2 };
    const prec = (/** @type {any} */ n) => PREC[/** @type {'add'} */ (n.k)] || 9;
    const TGT = (/** @type {any} */ t) => t === 'inf' ? '∞' : t === '-inf' ? '−∞' : core().fmt(typeof t === 'object' ? t : core().R(t));
    /** @param {any} n @param {number} [need] @returns {string} */
    function treeText(n, need = 0) {
        const C = core();
        const wrap = (/** @type {string} */ s) => prec(n) < need ? '(' + s + ')' : s;
        switch (n.k) {
            case 'num': { const s = C.fmt(n.v); return n.v.d !== 1n && need >= 3 ? '(' + s + ')' : s; }
            case 'var': return n.v;
            case 'const': return n.v === 'pi' ? 'π' : n.v === 'inf' ? '∞' : n.v === 'dne' ? 'nie istnieje' : 'e';
            case 'add': return wrap(treeText(n.a, 1) + ' + ' + treeText(n.b, 2));
            case 'sub': return wrap(treeText(n.a, 1) + ' − ' + treeText(n.b, 2));
            case 'neg': return wrap('−' + treeText(n.a, 3));
            case 'mul': { const a = treeText(n.a, 3), b = treeText(n.b, 3); return wrap(n.implicit ? a + (/[a-z]$/i.test(a) && /^[a-z]/i.test(b) ? ' ' : '') + b : a + ' · ' + b); }
            case 'div': return wrap(treeText(n.a, n.a.k === 'mul' && n.a.implicit ? 3 : 9) + '/' + treeText(n.b, 9));
            case 'pow': return wrap(treeText(n.a, 9) + '^' + treeText(n.b, 9));
            case 'fn': return n.f + '(' + treeText(n.a) + ')';
            case 'sqrt': return 'sqrt(' + treeText(n.a) + ')';
            case 'abs': return '|' + treeText(n.a) + '|';
            case 'fact': return treeText(n.a, 9) + '!';
            case 'lim': return wrap('lim(' + n.v + '→' + TGT(n.t) + (n.side > 0 ? '⁺' : n.side < 0 ? '⁻' : '') + ') ' + treeText(n.a, 2));
            default: throw new Error('treeText: węzeł ' + n.k);
        }
    }
    /** tekst przez parser i z powrotem → drzewo w postaci parsera (dla pewności, że zapis znaczy to samo) @param {string} s */
    const parse = (s) => core().parse(s);

    /** @param {any} n @returns {boolean} */
    const hasLim = (n) => !!n && typeof n === 'object' && (n.k === 'lim' || hasLim(n.a) || hasLim(n.b));
    /** wartość liczbowa (lim nie liczy się — NaN) @param {any} n @param {Record<string, number>} env */
    function evalTree(n, env) {
        if (!n || typeof n !== 'object') return NaN;
        if (hasLim(n) || isDNE(n)) return NaN;
        try { return core().evalNum(n, env); } catch { return NaN; }
    }

    // ── liczby q·√r (r całkowite bez kwadratów, r = 1 → wymierna) — dokładne wyniki granic z pierwiastkami ──
    /** n = s²·r: [s, r] (n do 10¹², inaczej null) @param {bigint} n @returns {[bigint, bigint]|null} */
    function sqFree(n) {
        if (n > 10n ** 12n) return null;
        let s = 1n, r = 1n, m = n;
        for (let p = 2n; p * p <= m; p++) {
            let e = 0;
            while (m % p === 0n) { m /= p; e++; }
            if (e >= 2) s *= p ** BigInt(e >> 1);
            if (e % 2) r *= p;
        }
        return [s, r * m];
    }
    /** √a dla wymiernego a ≥ 0 jako {q, r} albo null @param {any} a */
    function surdOf(a) {
        const C = core();
        if (a.n < 0n) return null;
        if (a.n === 0n) return { q: C.ZERO, r: 1n };
        const f = sqFree(BigInt(a.n) * BigInt(a.d));
        return f && { q: C.div(C.R(f[0]), C.R(a.d)), r: f[1] };
    }
    /** wartość drzewa liczbowego (num, neg, add, sub, mul, div, sqrt) jako q·√r albo null (litery, różne pierwiastki) @param {any} n @returns {{q: any, r: bigint}|null} */
    function surdEval(n) {
        const C = core();
        if (!n) return null;
        const a = n.a && n.k !== 'num' ? surdEval(n.a) : null, b = n.b && n.k !== 'num' ? surdEval(n.b) : null;
        switch (n.k) {
            case 'num': return { q: n.v, r: 1n };
            case 'neg': return a && { q: C.neg(a.q), r: a.r };
            case 'add': case 'sub': {
                if (!a || !b) return null;
                const bq = n.k === 'sub' ? C.neg(b.q) : b.q;
                if (C.isZero(a.q)) return { q: bq, r: b.r };
                if (C.isZero(bq)) return a;
                return a.r === b.r ? { q: C.add(a.q, bq), r: a.r } : null;
            }
            case 'mul': { if (!a || !b) return null; const f = sqFree(a.r * b.r); return f && { q: C.mul(C.mul(a.q, b.q), C.R(f[0])), r: f[1] }; }
            case 'div': { if (!a || !b || C.isZero(b.q)) return null; const f = sqFree(a.r * b.r); return f && { q: C.div(C.mul(a.q, C.R(f[0])), C.mul(b.q, C.R(b.r))), r: f[1] }; }
            case 'sqrt': { if (!a || a.r !== 1n) return null; return surdOf(a.q); }
            default: return null;
        }
    }
    /** q·√r jako drzewo: 2√3, √3/3, −3√2/4 @param {{q: any, r: bigint}} s */
    function surdTree(s) {
        const C = core();
        if (s.r === 1n || C.isZero(s.q)) return N(s.q);
        if (s.q.n < 0n) return neg(surdTree({ q: C.neg(s.q), r: s.r }));
        const rt = sqrt(N(C.R(s.r))), top = s.q.n === 1n ? rt : mul(N(C.R(s.q.n)), rt);
        return s.q.d === 1n ? top : div(top, N(C.R(s.q.d)));
    }

    const API = { N, V, E, INF, DNE, isDNE, add, sub, neg, mul, div, pow, fn, sqrt, abs, surdOf, surdEval, surdTree, lim, hasLim, trim, deg, lead, pAdd, pSub, pMul, pNeg, pScale, pDer, pAt, pDivLin, pMult, polyOf, ratOf, polyTree, ratTree, treeText, evalTree, parse };
    g.MATM0_TREE = API;
    if (typeof module !== 'undefined' && module.exports) module.exports = API;
})();
