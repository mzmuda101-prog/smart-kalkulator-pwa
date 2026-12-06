// @ts-check
(function () {
    'use strict';
    // Rozkład wielomianu na czynniki jak w szkole — cegiełka natywna (plan E2c w pliku planu E2). Próby bierze z math-steps
    // (_core.sfStage: wspólny czynnik, wzory skróconego mnożenia, suma i iloczyn / delta, grupowanie, t = x², Horner) i każdą
    // zamienia na krok „przed = po” na drzewach (SymPy i „na liczbach” sprawdzają każdy). Wspólna dla granic 0/0, potem E3/E5.

    const g = /** @type {any} */ (typeof window !== 'undefined' ? window : globalThis);
    const T = () => g.MATM0_TREE || require('./solve-tree.js');
    const C = () => (g.MATM0_STEPS || require('./math-steps.js'))._core;
    const tex = (/** @type {any} */ n) => (g.MATM0_TEX || require('./expr-to-latex.js')).treeToLatex(n);

    /** głęboka kopia (ten sam węzeł w dwóch miejscach zaznaczyłby się dwa razy) @param {any} x @returns {any} */
    const cl = (x) => Array.isArray(x) ? x.map(cl) : x && typeof x === 'object' ? Object.fromEntries(Object.entries(x).map(([k, v]) => [k, cl(v)])) : x;
    const W = (/** @type {any} */ t) => ({ drzewo: cl(t) });
    const grp = (/** @type {any} */ x) => x.k === 'add' || x.k === 'sub' || (x.k === 'pow' && (x.a.k === 'add' || x.a.k === 'sub'));
    /** iloczyn jak na kartce: (x − 2)(x + 2), 2(x − 1), x(x + 1) — bez kropki przed nawiasem @param {any} a @param {any} b */
    const times = (a, b) => Object.assign(T().mul(a, b), grp(b) ? { implicit: true } : {});
    /** czynnik: x, (x − 2) @param {any[]} c @param {string} v */
    const leafTree = (c, v) => { const K = C(); return c.length === 2 && K.isZero(c[0]) && K.eq(c[1], K.ONE) ? T().V(v) : T().polyTree(c, v); };
    const key = (/** @type {any[]} */ c) => c.map((x) => x.n + '/' + x.d).join(',');

    /** k · Π leavesⁿ jako drzewo; te same nawiasy razem: (x − 1)(x − 1) → (x − 1)² @param {any} k @param {{c: any[], n: number}[]} leaves @param {string} v */
    function facTree(k, leaves, v) {
        const t = T(), K = C();
        /** @type {{c: any[], n: number}[]} */ const merged = [];
        for (const l of leaves) { const s = merged.find((m) => key(m.c) === key(l.c)); if (s) s.n += l.n; else merged.push({ c: l.c, n: l.n }); }
        const prod = merged.map((l) => l.n > 1 ? t.pow(leafTree(l.c, v), t.N(l.n)) : leafTree(l.c, v)).reduce((/** @type {any} */ a, x) => a ? times(a, x) : x, null);
        if (!prod) return t.N(k);
        if (K.eq(k, K.ONE)) return prod;
        const abs = k.n < 0n ? K.neg(k) : k, body = K.eq(abs, K.ONE) ? prod : times(t.N(abs), prod);
        return k.n < 0n ? t.neg(body) : body;
    }
    /** wartość k · Π leavesⁿ w punkcie @param {any} k @param {{c: any[], n: number}[]} leaves @param {any} a */
    const valueAt = (k, leaves, a) => leaves.reduce((acc, l) => C().mul(acc, C().powR(T().pAt(l.c, a), l.n)), k);

    const RULE = /** @type {Record<string, string>} */ ({ wspolny: 'wylaczanie-przed-nawias', 'roznica-kwadratow': 'roznica-kwadratow', 'roznica-szescianow': 'roznica-szescianow',
        'suma-szescianow': 'suma-szescianow', 'kwadrat-sumy': 'kwadrat-sumy', 'kwadrat-roznicy': 'kwadrat-roznicy', viete: 'wzory-viete', delta: 'delta',
        grupowanie: 'grupowanie-wyrazow', 'podstawienie-t': 'podstawienie-t', horner: 'schemat-hornera' });
    /** liczba wymierna w LaTeX @param {any} r */
    const texR = (r) => tex(T().N(r));
    /** pierwiastek czynnika liniowego @param {any[]} c */
    const rootOf = (c) => C().div(C().neg(c[0]), c[1]);

    /** tabelka Hornera (jak w starych krokach: r, współczynniki, iloczyny po skosie, sumy) @param {any[]} c @param {any} r @param {string} [name] */
    function hornerTable(c, r, name) {
        const K = C(), top = T().trim(c).slice().reverse(), mid = [''], bot = [top[0]];
        for (let i = 1; i < top.length; i++) { const m = K.mul(r, bot[i - 1]); mid.push(K.fmt(m)); bot.push(K.add(top[i], m)); }
        /** @type {any} */ const h = { r: K.fmt(r), top: top.map(K.fmt), mid, bot: bot.map(K.fmt) };
        if (name) h.name = name;
        return h;
    }

    /**
     * jeden krok rozkładu z próby sfStage: przed = kawałek, po = jego rozkład
     * @param {any} st wynik sfStage @param {any[]} q kawałek @param {string} v @param {{gdzie: string, etap: number, name?: string}} o
     */
    function stageStep(st, q, v, o) {
        const t = T(), K = C(), used = st.used[0], qt = t.polyTree(q, v), po = facTree(st.k, st.pieces, v);
        const lab = String((st.steps.find((/** @type {any} */ s) => s.formula) || st.steps[0]).label);
        let co = lab.replace(/^(\S+)/, (w) => VERB[w] || w), dl = '';
        const lin = st.pieces.filter((/** @type {any} */ p) => p.c.length === 2);
        if (used === 'wspolny') dl = 'Każdy wyraz dzieli się przez to samo, więc wypisujemy to raz przed [[nawiasy|nawiasem]], a w środku zostaje reszta.';
        else if (used === 'roznica-kwadratow') dl = 'Oba wyrazy to kwadraty, a między nimi jest minus: $a^{2}-b^{2}=(a-b)(a+b)$.';
        else if (used === 'roznica-szescianow') dl = 'Oba wyrazy to sześciany: $a^{3}-b^{3}=(a-b)\\left(a^{2}+ab+b^{2}\\right)$.';
        else if (used === 'suma-szescianow') dl = 'Oba wyrazy to sześciany: $a^{3}+b^{3}=(a+b)\\left(a^{2}-ab+b^{2}\\right)$.';
        else if (used === 'kwadrat-sumy') dl = 'Trzy wyrazy pasują do [[wzory-skrocone|wzoru]] $a^{2}+2ab+b^{2}=(a+b)^{2}$.';
        else if (used === 'kwadrat-roznicy') dl = 'Trzy wyrazy pasują do [[wzory-skrocone|wzoru]] $a^{2}-2ab+b^{2}=(a-b)^{2}$.';
        else if (used === 'viete' && lin.length === 2) {
            const [r1, r2] = lin.map((/** @type {any} */ p) => rootOf(p.c));
            dl = 'Przy $' + v + '^{2}$ stoi 1, więc szukamy liczb o sumie $' + texR(K.add(r1, r2)) + '$ i iloczynie $' + texR(K.mul(r1, r2)) + '$. Pasują $' + texR(r1) + '$ i $' + texR(r2) + '$, więc trójmian to $(' + v + '-' + v + '_{1})(' + v + '-' + v + '_{2})$.';
        } else if (used === 'delta') {
            const D = K.sub(K.mul(q[1], q[1]), K.mul(K.R(4), K.mul(q[2], q[0])));
            const rs = lin.map((/** @type {any} */ p) => texR(rootOf(p.c)));
            dl = '[[delta|Delta]]: $\\Delta=b^{2}-4ac=' + texR(D) + '$. ' + (rs.length === 1 && st.pieces[0].n === 2 ? 'Jest jeden pierwiastek $' + rs[0] + '$, więc' : 'Pierwiastki to $' + rs.join('$ i $') + '$, więc') + ' trójmian to $a(' + v + '-' + v + '_{1})(' + v + '-' + v + '_{2})$.';
            co = 'Rozkładamy trójmian przez deltę';
        } else if (used === 'grupowanie') dl = 'Pierwsze dwa wyrazy i ostatnie dwa po wyłączeniu mają ten sam [[nawiasy|nawias]], więc wyłączamy go przed całość.';
        else if (used === 'podstawienie-t') dl = 'Są tu tylko parzyste potęgi i liczba, więc za potęgę piszemy $t$, rozkładamy trójmian z $t$ i wracamy do $' + v + '$.';
        else if (used === 'horner') {
            const r = rootOf(lin[0].c);
            dl = 'Dla $' + v + '=' + texR(r) + '$ wielomian daje 0, więc dzieli się przez $' + tex(leafTree(lin[0].c, v)) + '$ bez reszty. Dzielimy schematem Hornera.';
        } else dl = 'Zapisujemy wielomian jako iloczyn.';
        /** @type {any} */ const k = { etap: o.etap, co: co + o.gdzie, przed: W(qt), po: W(po), relacja: '=', reguła: RULE[used] || 'skladanie-rozkladu', dlaczego: dl };
        const h = st.steps.find((/** @type {any} */ s) => s.horner);
        if (h) k.horner = [Object.assign({}, h.horner, o.name ? { name: o.name } : {})];
        return k;
    }
    const VERB = /** @type {Record<string, string>} */ ({ Rozkładam: 'Rozkładamy', Szukam: 'Szukamy', Wyłączam: 'Wyłączamy', Zwijam: 'Zwijamy', Grupuję: 'Grupujemy',
        Podstawiam: 'Podstawiamy', Zapisuję: 'Zapisujemy', Dzielę: 'Dzielimy', Liczę: 'Liczymy', Wracam: 'Wracamy', Wciągam: 'Wciągamy', Składam: 'Składamy' });

    /**
     * rozkład szkolny wielomianu: kroki na kawałkach, na końcu „Składamy całość”. Bez rozkładu → steps = [].
     * @param {any[]} P @param {string} v @param {{gdzie: string, etap: number, name?: string}} o
     * @returns {{tree: any, k: any, leaves: {c: any[], n: number}[], steps: any[]}}
     */
    function factorSide(P, v, o) {
        const t = T(), K = C();
        P = t.trim(P);
        /** @type {any[]} */ const steps = [];
        /** @param {any[]} q @param {number} n @param {boolean} top @returns {{k: any, leaves: {c: any[], n: number}[]}} */
        const grow = (q, n, top) => {
            // liniowy tylko na górze (2x − 6 = 2(x − 3)); w środku (2x − 1) zostaje jak w szkolnym zapisie
            const st = q.length >= 3 || (top && q.length === 2) ? K.sfStage(q.slice(), v, {}) : null;
            if (!st) return { k: K.ONE, leaves: [{ c: q, n }] };
            steps.push(stageStep(st, q, v, o));
            let k = K.powR(st.k, n), leaves = /** @type {{c: any[], n: number}[]} */ ([]);
            st.pieces.forEach((/** @type {any} */ p) => { const r = grow(p.c, p.n * n, false); k = K.mul(k, r.k); leaves = leaves.concat(r.leaves); });
            return { k, leaves };
        };
        let { k, leaves } = grow(P, 1, true);
        let tree = facTree(k, leaves, v);
        const stages = steps.length;
        const sf = P.length >= 3 && stages ? K.schoolFactor(P.slice(), v, {}) : null;
        if (sf && sf.leaves) {
            const absorbed = facTree(sf.k, sf.leaves, v);
            if (t.treeText(absorbed) !== t.treeText(tree)) {
                steps.push({ etap: o.etap, co: 'Wciągamy liczbę do nawiasu' + o.gdzie, przed: W(tree), po: W(absorbed), relacja: '=', reguła: 'wciaganie-do-nawiasu',
                    dlaczego: 'Liczbę sprzed nawiasu mnożymy przez każdy wyraz w środku, żeby w nawiasie nie było ułamków.' });
                tree = absorbed; k = sf.k; leaves = sf.leaves;
            }
        }
        if (stages > 1) steps.push({ etap: o.etap, co: 'Składamy całość' + o.gdzie, przed: W(t.polyTree(P, v)), po: W(tree), relacja: '=', reguła: 'skladanie-rozkladu',
            dlaczego: 'Każdy rozłożony kawałek zastępujemy jego rozkładem.' });
        return { tree: stages ? tree : t.polyTree(P, v), k, leaves, steps };
    }

    /**
     * dzielenie przez (x − a) schematem Hornera, póki reszta jest 0: P = (x − a)ᵐ · Q (z tabelką)
     * @param {any[]} P @param {any} a @param {string} v @param {{gdzie: string, etap: number, name?: string}} o
     * @returns {{tree: any, k: any, leaves: {c: any[], n: number}[], steps: any[]}}
     */
    function hornerSide(P, a, v, o) {
        const t = T(), K = C(), lin = [K.neg(a), K.ONE];
        P = t.trim(P);
        let cur = P, m = 0;
        /** @type {any[]} */ const tables = [];
        while (t.deg(cur) >= 1) {
            const [q, rem] = t.pDivLin(cur, a);
            if (!K.isZero(rem)) break;
            if (key(cur) !== key(lin)) tables.push(hornerTable(cur, a, o.name));
            cur = q; m++;
        }
        /** @type {{c: any[], n: number}[]} */ const leaves = m ? [{ c: lin, n: m }] : [];
        let k = K.ONE;
        if (t.deg(cur) === 0) k = cur[0]; else leaves.push({ c: cur, n: 1 });
        const tree = facTree(k, leaves, v), pt = t.polyTree(P, v);
        if (t.treeText(tree) === t.treeText(pt)) return { tree: pt, k, leaves, steps: [] };
        return { tree, k, leaves, steps: [{ etap: o.etap, co: 'Dzielimy schematem Hornera' + o.gdzie, przed: W(pt), po: W(tree), relacja: '=', reguła: 'schemat-hornera', horner: tables,
            dlaczego: 'Dla $' + v + '=' + texR(a) + '$ wielomian daje 0, więc dzieli się przez $' + tex(leafTree(lin, v)) + '$ bez reszty' + (m > 1 ? ' (tu ' + m + ' razy)' : '') + '.' }] };
    }

    const API = { factorSide, hornerSide, facTree, valueAt, leafTree, hornerTable, key };
    g.MATM0_FACTOR = API;
    if (typeof module !== 'undefined' && module.exports) module.exports = API;
})();
