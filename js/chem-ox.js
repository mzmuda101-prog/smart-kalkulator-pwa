// @ts-check
(function () {
    'use strict';
    // Stopnie utlenienia (etap chemii K2a, plan docs/superpowers/plans/2026-12-13-chemia-k2.md). Reguły IUPAC (Gold Book
    // „oxidation state”, O04365) w kolejności: pierwiastek wolny 0, jon jednoatomowy = ładunek, F −I, litowce +I, berylowce +II,
    // Al +III, H +I (z metalami −I), dalej najbardziej elektroujemny dostaje typowy ujemny stopień, a reszta wynika z sumy.
    // Jony wieloatomowe z tabeli i grupy z nawiasów dają stopnie osobno (NH₄NO₃: N −III i +V). Gdy typowy stopień daje
    // stopień, którego pierwiastek nie przyjmuje (FeS₂: Fe +IV), bierzemy następny (S −I). Ułamek = średni stopień (Fe₃O₄, C₃H₈).
    // Liczby dokładnie, na ułamkach z chem-balance.js. Zapis nad symbolem: cyfry rzymskie jak w polskich podręcznikach.

    const g = /** @type {any} */ (typeof window !== 'undefined' ? window : typeof self !== 'undefined' ? self : globalThis);
    const C = () => g.MATM0_CHEM || require('./chem-parse.js');
    const B = () => g.MATM0_CHEM_BALANCE || require('./chem-balance.js');
    const EL = () => g.MATM0_CHEM_ELEMENTS || require('./chem-elements.js');
    const Qm = () => B().Q;

    /** @typedef {[bigint, bigint]} Q */
    /** @typedef {{kind: 'el', el: string, n: number, pos: number} | {kind: 'grp', open: string, text: string, n: number, items: Item[]}} Item */
    /**
     * @typedef {{el: string, q: Q, rule: string, pos: number[], n: number, tot?: number, scope: {text: string, charge: Q, name: string|null, complex: boolean}|null,
     *   sum?: {terms: {n: number, q: Q|null, el: string}[], total: Q, x: string}, alt?: {el: string, q: Q, other: string, otherQ: Q}, avg?: boolean, higher?: boolean}} Entry
     */

    /** grupa układu okresowego z liczby atomowej (lantanowce i aktynowce: 3) @param {number} z */
    function groupOf(z) {
        if (z === 1) return 1;
        if (z === 2) return 18;
        for (const [s, n] of [[3, 8], [11, 8], [19, 18], [37, 18], [55, 32], [87, 32]]) {
            if (z >= s + n) continue;
            const o = z - s;
            if (n === 8) return o < 2 ? o + 1 : o + 11;
            if (n === 18) return o + 1;
            return o < 2 ? o + 1 : o < 17 ? 3 : o - 13;
        }
        return 0;
    }
    // Typowe stopnie (podręcznikowe; Greenwood i Earnshaw, „Chemistry of the Elements”). Służą tylko do odrzucenia stopnia,
    // którego pierwiastek nie przyjmuje (FeS₂: Fe +IV → S −I). Pierwiastek spoza tabeli: każdy stopień całkowity jest możliwy.
    /** @type {Record<string, number[]>} */
    const COMMON = {
        H: [-1, 1], B: [3], C: [-4, -3, -2, -1, 0, 1, 2, 3, 4], N: [-3, -2, -1, 1, 2, 3, 4, 5], O: [-2, -1, 1, 2], F: [-1],
        Si: [-4, 4], P: [-3, 1, 3, 5], S: [-2, -1, 2, 4, 6], Cl: [-1, 1, 3, 4, 5, 7], Br: [-1, 1, 3, 5, 7], I: [-1, 1, 3, 5, 7],
        As: [-3, 3, 5], Se: [-2, 4, 6], Te: [-2, 4, 6], Sb: [-3, 3, 5], Bi: [3, 5], Ge: [-4, 2, 4], Sn: [2, 4], Pb: [2, 4],
        Ga: [3], In: [1, 3], Tl: [1, 3], Sc: [3], Ti: [2, 3, 4], V: [2, 3, 4, 5], Cr: [2, 3, 6], Mn: [2, 3, 4, 6, 7], Fe: [2, 3, 6],
        Co: [2, 3], Ni: [2, 3], Cu: [1, 2], Zn: [2], Ag: [1], Au: [1, 3], Hg: [1, 2], Cd: [2], Pt: [2, 4], Pd: [2, 4], Mo: [4, 6],
        W: [4, 6], Xe: [2, 4, 6, 8], U: [3, 4, 5, 6], Ce: [3, 4],
    };
    // Jony wieloatomowe o jednym ładunku (MnO₄ bywa −1 i −2 — liczymy go z sumy). Nazwa do kroków.
    /** @type {Record<string, [number, string]>} */
    const IONS = {
        NH4: [1, 'amonowy'], OH: [-1, 'wodorotlenkowy'], CN: [-1, 'cyjankowy'], SCN: [-1, 'tiocyjanianowy'], NO3: [-1, 'azotanowy(V)'],
        NO2: [-1, 'azotanowy(III)'], SO4: [-2, 'siarczanowy(VI)'], SO3: [-2, 'siarczanowy(IV)'], S2O3: [-2, 'tiosiarczanowy'],
        S4O6: [-2, 'tetrationianowy'], HSO4: [-1, 'wodorosiarczanowy(VI)'], HSO3: [-1, 'wodorosiarczanowy(IV)'], CO3: [-2, 'węglanowy'],
        HCO3: [-1, 'wodorowęglanowy'], C2O4: [-2, 'szczawianowy'], PO4: [-3, 'fosforanowy(V)'], HPO4: [-2, 'wodorofosforanowy(V)'],
        H2PO4: [-1, 'diwodorofosforanowy(V)'], H2PO2: [-1, 'fosforanowy(I)'], ClO: [-1, 'chloranowy(I)'], ClO2: [-1, 'chloranowy(III)'],
        ClO3: [-1, 'chloranowy(V)'], ClO4: [-1, 'chloranowy(VII)'], BrO3: [-1, 'bromianowy(V)'], IO3: [-1, 'jodanowy(V)'],
        IO4: [-1, 'jodanowy(VII)'], Cr2O7: [-2, 'dichromianowy(VI)'], CrO4: [-2, 'chromianowy(VI)'], CH3COO: [-1, 'octanowy'],
        SiO3: [-2, 'krzemianowy'], AsO4: [-3, 'arsenianowy(V)'], HCOO: [-1, 'mrówczanowy'], OCl: [-1, 'chloranowy(I)'],
        NO: [1, 'nitrozylowy'],
    };
    /** cząsteczki obojętne w kompleksach (ligandy) */
    const NEUTRAL = new Set(['NH3', 'H2O', 'CO', 'C2H4']);
    // shortcut: budżet prób na jeden wzór (rozgałęzienia stopni rosną wykładniczo); 20 000 starcza na każdy wzór z tabeli i zestawu reakcji
    const BUDGET = 20000;
    let budget = BUDGET;
    /** powód ostatniej odmowy (analyze/redox → null) do komunikatu */
    let why = '';

    const q = (/** @type {number|bigint} */ n) => Qm().q(BigInt(n));
    const isInt = (/** @type {Q} */ x) => x[1] === 1n;
    const eq = (/** @type {Q} */ a, /** @type {Q} */ b) => a[0] === b[0] && a[1] === b[1];
    const key = (/** @type {Q} */ x) => x[0] + '/' + x[1];
    const en = (/** @type {string} */ el) => (EL()[el] && EL()[el].en) || 0;
    const isMetal = (/** @type {string} */ el) => !C().NONMETALS.has(el);

    // ── rozbiór wzoru z pozycjami (formula z parseSpecies: K4[Fe(CN)6], CuSO4*5H2O)
    /** @param {string} s @param {number} i @param {string|null} close @returns {{items: Item[], end: number}|null} */
    function struct(s, i, close) {
        /** @type {Item[]} */ const items = [];
        while (i < s.length) {
            const c = s[i];
            if (c === close) return { items, end: i };
            if (c === '(' || c === '[') {
                const r = struct(s, i + 1, c === '(' ? ')' : ']');
                if (!r) return null;
                const d = /^\d+/.exec(s.slice(r.end + 1));
                items.push({ kind: 'grp', open: c, text: s.slice(i + 1, r.end), n: d ? +d[0] : 1, items: r.items });
                i = r.end + 1 + (d ? d[0].length : 0);
            } else if (/[A-Z]/.test(c)) {
                const sym = /** @type {RegExpExecArray} */ (/^[A-Z][a-z]?/.exec(s.slice(i)))[0];
                const d = /^\d+/.exec(s.slice(i + sym.length));
                items.push({ kind: 'el', el: sym, n: d ? +d[0] : 1, pos: i });
                i += sym.length + (d ? d[0].length : 0);
            } else return null;
        }
        return close ? null : { items, end: i };
    }
    /** napis grupy elementów (do tabeli jonów) @param {Item[]} items */
    const textOf = (items) => items.map((it) => (it.kind === 'el' ? it.el + (it.n > 1 ? it.n : '') : (it.open === '(' ? '(' : '[') + it.text + (it.open === '(' ? ')' : ']') + (it.n > 1 ? it.n : ''))).join('');

    /**
     * czy stopień pasuje do pierwiastka. Ułamek = średni, tylko gdy atomów jest więcej. relax: średnia całkowita spoza tabeli
     * też (S₂Cl₂: S +I, CaOCl₂: Cl 0), ale tylko na głównej drodze — nie przy zapasowym stopniu (K₂S₂O₈ nie da S +III)
     * @param {string} el @param {Q} x @param {number} n @param {boolean} [relax]
     */
    function plausible(el, x, n, relax = false) {
        const L = COMMON[el];
        if (isInt(x) && (!L || L.includes(Number(x[0])))) return true;
        if (n < 2 || (isInt(x) && !relax)) return false;
        if (!L) return true;
        const v = Number(x[0]) / Number(x[1]);
        return v >= Math.min(...L) && v <= Math.max(...L);
    }
    /** typowy ujemny stopień najbardziej elektroujemnego, potem pozostałe ujemne z tabeli @param {string} el */
    function negatives(el) {
        const z = EL()[el] ? EL()[el].z : 0, gr = groupOf(z);
        const typ = el === 'H' ? -1 : gr === 17 ? -1 : gr === 16 ? -2 : gr === 15 ? -3 : gr === 14 ? -4 : gr === 13 ? -3 : null;
        if (typ === null) return [];
        const rest = (COMMON[el] || []).filter((x) => x < 0 && x !== typ).sort((a, b) => Math.abs(a - typ) - Math.abs(b - typ));
        return [typ].concat(rest);
    }

    /**
     * stopnie w jednym zasięgu (cała część wzoru, jon z tabeli albo wnętrze kompleksu) o ładunku T
     * @param {Item[]} items @param {Q} T @param {Entry['scope']} scope @param {Entry[]} log @param {number} [mult] ile razy zasięg jest w drobinie (4 NH₃, 5 H₂O)
     * @returns {boolean}
     */
    function solveScope(items, T, scope, log, mult = 1) {
        const { add, sub, mul, div } = Qm();
        /** @type {Map<string, {n: number, pos: number[]}>} */ const atoms = new Map();
        /** @type {{items: Item[], n: number, charge: Q|null, text: string, name: string|null, complex: boolean}[]} */ const units = [];
        const addAtom = (/** @type {string} */ el, /** @type {number} */ n, /** @type {number} */ pos) => {
            const a = atoms.get(el) || { n: 0, pos: [] };
            a.n += n; a.pos.push(pos); atoms.set(el, a);
        };
        const flatten = (/** @type {Item[]} */ its, /** @type {number} */ k) => its.forEach((it) => (it.kind === 'el' ? addAtom(it.el, it.n * k, it.pos) : flatten(it.items, k * it.n)));
        const ionUnit = (/** @type {Item[]} */ its, /** @type {number} */ n) => {
            const t = textOf(its), ion = IONS[t];
            return ion ? { items: its, n, charge: q(ion[0]), text: t, name: ion[1], complex: false } : NEUTRAL.has(t) ? { items: its, n, charge: q(0), text: t, name: null, complex: false } : null;
        };
        // ciągi pierwiastków między grupami: jon z tabeli albo sól „metal + jon” (NH₄NO₃, FeSO₄, Na₂S₂O₃)
        /** @type {Item[]} */ let run = [];
        const flush = () => {
            if (!run.length) return;
            const whole = run.length < items.length ? ionUnit(run, 1) : null;
            const nh4 = (/** @type {Item[]} */ its) => its.length === 2 && textOf(its) === 'NH4';
            const cation = (/** @type {Item[]} */ its) => (its.length === 1 && its[0].kind === 'el' && isMetal(its[0].el) ? 1 : nh4(its) ? 2 : 0);
            // kation z przodu (NaNO₃, NH₄NO₃) albo na końcu (CH₃COONa, CH₃COONH₄)
            const lead = cation(run.slice(0, 1)) || (run.length > 2 ? cation(run.slice(0, 2)) : 0);
            const tail = lead || run.length < 2 ? 0 : cation(run.slice(-1)) || (run.length > 2 ? cation(run.slice(-2)) : 0);
            const rest = lead ? ionUnit(run.slice(lead), 1) : tail ? ionUnit(run.slice(0, -tail), 1) : null;
            if (whole && whole.charge && whole.charge[0] !== 0n) units.push(whole);
            else if (rest && rest.charge[0] !== 0n) {
                const cat = lead ? run.slice(0, lead) : run.slice(-tail);
                if (cat.length === 2) units.push({ items: cat, n: 1, charge: q(1), text: 'NH4', name: 'amonowy', complex: false });
                else flatten(cat, 1);
                units.push(rest);
            } else flatten(run, 1);
            run = [];
        };
        for (const it of items) {
            if (it.kind === 'el') { run.push(it); continue; }
            flush();
            const u = it.open === '(' ? ionUnit(it.items, it.n) : null;
            if (u) units.push(u);
            else if (it.open === '[') units.push({ items: it.items, n: it.n, charge: null, text: it.text, name: null, complex: true });
            else flatten(it.items, it.n);
        }
        flush();
        if (units.filter((u) => !u.charge).length > 1) return false;

        // pierwiastek sam (O₂, Fe³⁺, O₂²⁻)
        if (!units.length && atoms.size === 1) {
            const [el, a] = /** @type {[string, {n: number, pos: number[]}]} */ (atoms.entries().next().value);
            const x = div(T, q(a.n));
            log.push({ el, q: x, rule: T[0] === 0n ? 'wolny' : a.n === 1 ? 'jednoatomowy' : 'jon-pierwiastka', pos: a.pos, n: a.n, tot: a.n * mult, scope, avg: !isInt(x) });
            return true;
        }
        /** @type {Map<string, Q>} */ const known = new Map();
        /** @type {Entry[]} */ const mine = [];
        const set = (/** @type {string} */ el, /** @type {Q} */ x, /** @type {string} */ rule, /** @type {Partial<Entry>} */ extra = {}) => {
            const a = /** @type {{n: number, pos: number[]}} */ (atoms.get(el));
            known.set(el, x);
            mine.push(Object.assign({ el, q: x, rule, pos: a.pos, n: a.n, scope }, extra));
        };
        for (const el of atoms.keys()) {
            const gr = groupOf(EL()[el] ? EL()[el].z : 0);
            if (el === 'F') set(el, q(-1), 'F');
            else if (gr === 1 && el !== 'H') set(el, q(1), 'grupa1');
            else if (gr === 2) set(el, q(2), 'grupa2');
            else if (el === 'Al') set(el, q(3), 'Al');
            else if (el === 'Zn') set(el, q(2), 'Zn');
        }
        if (atoms.has('H')) {
            const others = new Set([...atoms.keys()].filter((e) => e !== 'H'));
            const deep = (/** @type {Item[]} */ its) => its.forEach((it) => (it.kind === 'el' ? others.add(it.el) : deep(it.items)));
            units.forEach((u) => deep(u.items));
            const maxEn = Math.max(0, ...[...others].map(en));
            // [EN] próg 2,05: P (2,19), As, Sb jak niemetale (PH₃: H +I); B (2,04), Si — wodorki (NaBH₄, SiH₄: H −I, jak w IUPAC)
            set('H', q(maxEn >= 2.05 ? 1 : -1), maxEn >= 2.05 ? 'H+' : 'H-');
        }
        // suma znanych: atomy ustalone + jony o znanym ładunku
        const sumKnown = () => {
            let s = q(0);
            for (const [el, x] of known) s = add(s, mul(x, q(/** @type {{n: number}} */ (atoms.get(el)).n)));
            for (const u of units) if (u.charge) s = add(s, mul(u.charge, q(u.n)));
            return s;
        };
        const cx = units.find((u) => !u.charge) || null;
        const unknown = [...atoms.keys()].filter((e) => !known.has(e));
        // związek organiczny z N, S albo P: stopnie zależą od budowy (C₆H₅NO₂: N +III, a z reguł wyszłoby −III) — odmowa, nie zgadywanie
        if (atoms.has('H') && atoms.has('O') && unknown.includes('C') && unknown.some((e) => e === 'N' || e === 'S' || e === 'P')) { why = 'organic'; return false; }
        const sumTerms = (/** @type {string} */ x) => [...atoms.keys()].map((e) => ({ n: /** @type {{n: number}} */ (atoms.get(e)).n, q: e === x ? null : known.get(e) || null, el: e }))
            .concat(units.filter((u) => u.charge).map((u) => ({ n: u.n, q: /** @type {Q} */ (u.charge), el: u.text })))
            .filter((t) => t.q !== null || t.el === x);

        /** reszta niewiadomych: najbardziej elektroujemny niemetal dostaje typowy ujemny stopień, ostatni z sumy @param {string[]} U @param {boolean} relax @returns {Entry[]|null} */
        function resolve(U, relax) {
            if (--budget < 0) return null;
            const need = sub(T, sumKnown());
            if (!U.length) {
                if (!cx) return need[0] === 0n ? [] : null;
                cx.charge = div(need, q(cx.n));
                return [];
            }
            if (U.length === 1 && !cx) {
                const el = U[0], a = /** @type {{n: number}} */ (atoms.get(el)), x = div(need, q(a.n));
                if (!plausible(el, x, a.n, relax)) return null;
                known.set(el, x);
                return [/** @type {Entry} */ ({ el, q: x, rule: 'suma', pos: [], n: a.n, scope, sum: { terms: sumTerms(el), total: T, x: el } })];
            }
            const nm = U.filter((e) => !isMetal(e) && negatives(e).length).sort((a, b) => en(b) - en(a))[0];
            if (nm) {
                const negs = negatives(nm), higher = [...known.keys()].some((e) => en(e) > en(nm)); // F albo wcześniej ustalony: „spośród pozostałych”
                for (let k = 0; k < negs.length; k++) {
                    known.set(nm, q(negs[k]));
                    const rest = resolve(U.filter((e) => e !== nm), relax && !k);
                    if (rest) return [/** @type {Entry} */ ({ el: nm, q: q(negs[k]), rule: k ? 'elektroujemny-alt' : 'elektroujemny', pos: [], n: /** @type {{n: number}} */ (atoms.get(nm)).n, scope, higher })].concat(rest);
                    known.delete(nm);
                    for (const e of U) if (e !== nm) known.delete(e);
                }
                if (cx) cx.charge = null;
            }
            // dwa metale (albo metal i niemetal bez ujemnego stopnia): jedyne połączenie typowych stopni
            const size = U.slice(0, -1).reduce((p, e) => p * (COMMON[e] ? COMMON[e].length : Infinity), 1);
            if (U.length >= 2 && U.length <= 4 && size <= 2000 && !cx) {
                const last = U[U.length - 1], la = /** @type {{n: number}} */ (atoms.get(last));
                /** @type {Q[][]} */ let combos = [[]];
                for (const e of U.slice(0, -1)) combos = combos.flatMap((c) => COMMON[e].map((v) => c.concat([q(v)])));
                // bardziej elektroujemny nie bywa dodatni, gdy mniej elektroujemny jest ujemny (S₂Cl₂ to nie S −I, Cl +I)
                const signOk = (/** @type {Q[]} */ c) => c.every((v, i) => c.every((w, j) => !(en(U[i]) > en(U[j]) && v[0] > 0n && w[0] < 0n)));
                const ok = combos.map((c) => {
                    let s = need;
                    c.forEach((v, i) => { s = sub(s, mul(v, q(/** @type {{n: number}} */ (atoms.get(U[i])).n))); });
                    const x = div(s, q(la.n)), all = c.concat([x]);
                    return plausible(last, x, la.n) && c.every((v, i) => plausible(U[i], v, /** @type {{n: number}} */ (atoms.get(U[i])).n)) && signOk(all) ? all : null;
                }).filter(Boolean);
                if (ok.length === 1) {
                    const c = /** @type {Q[]} */ (ok[0]);
                    U.forEach((e, i) => known.set(e, c[i]));
                    return U.map((e, i) => /** @type {Entry} */ ({ el: e, q: c[i], rule: 'typowy', pos: [], n: /** @type {{n: number}} */ (atoms.get(e)).n, scope }));
                }
            }
            return null;
        }
        const rest = resolve(unknown, true);
        if (!rest) return false;
        // reguła „alternatywna” (S −I w FeS₂): co by wyszło z typowego stopnia
        for (const r of rest) {
            const a = /** @type {{n: number, pos: number[]}} */ (atoms.get(r.el));
            r.pos = a.pos;
            if (r.rule === 'elektroujemny-alt') {
                const other = rest.find((x) => x.el !== r.el && x.rule === 'suma');
                if (other) {
                    const typ = q(negatives(r.el)[0]), oa = /** @type {{n: number}} */ (atoms.get(other.el));
                    const shift = mul(sub(r.q, typ), q(a.n));
                    r.alt = { el: r.el, q: typ, other: other.el, otherQ: add(other.q, div(shift, q(oa.n))) };
                }
            }
        }
        for (const e of mine.concat(rest)) {
            e.tot = e.n * mult;
            // średni stopień: ułamek, całkowity spoza tabeli (CaOCl₂: Cl 0) albo węgiel w kilku atomach (C₂H₆: −III średnio)
            if (!isInt(e.q) || (e.n > 1 && (e.rule === 'suma' || e.rule === 'typowy') && (e.el === 'C' || (COMMON[e.el] && !COMMON[e.el].includes(Number(e.q[0])))))) e.avg = true;
        }
        log.push(...mine, ...rest);
        // jony i kompleks: osobno, z ich ładunkiem
        for (const u of units) {
            if (!u.charge) return false;
            if (!solveScope(u.items, u.charge, { text: u.text, charge: u.charge, name: u.name, complex: u.complex }, log, mult * u.n)) return false;
        }
        return true;
    }

    /**
     * stopnie utlenienia substancji: lista ustaleń w kolejności rozumowania + stopień każdego atomu (pozycja we wzorze)
     * @param {{formula: string, charge: number, electron?: boolean}} sp @returns {{log: Entry[], at: Map<number, Q>}|null}
     */
    function analyze(sp) {
        if (sp.electron) return { log: [], at: new Map() };
        budget = BUDGET;
        why = '';
        const f = sp.formula, parts = [];
        let from = 0;
        for (const piece of f.split('*')) {
            const m = /^\d+/.exec(piece);
            parts.push({ s: piece, off: from + (m ? m[0].length : 0), body: m ? piece.slice(m[0].length) : piece });
            from += piece.length + 1;
        }
        /** @type {Entry[]} */ const log = [];
        for (let i = 0; i < parts.length; i++) {
            const p = parts[i], st = struct(p.body, 0, null);
            if (!st) return null;
            const shift = (/** @type {Item[]} */ its) => its.forEach((it) => { if (it.kind === 'el') it.pos += p.off; else shift(it.items); });
            shift(st.items);
            if (!solveScope(st.items, q(i ? 0 : sp.charge), null, log, /^\d+/.test(p.s) ? +(/** @type {RegExpExecArray} */ (/^\d+/.exec(p.s)))[0] : 1)) return null;
        }
        /** @type {Map<number, Q>} */ const at = new Map();
        for (const e of log) for (const p of e.pos) at.set(p, e.q);
        return { log, at };
    }

    // ── zapis
    const ROMAN = ['0', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX'];
    const MINUS = '−';
    const NBSP = '\u00a0'; // twarda spacja w jednej pozycji wyniku („Cl: −I → 0”): linia łamie się tylko po przecinku
    /** „+VII”, „−II”, „0”, „−8/3” (tekst wyniku) albo bez plusa nad symbolem (jak w podręczniku) @param {Q} x @param {boolean} [plus] */
    function stateText(x, plus = true) {
        const neg = x[0] < 0n, a = neg ? -x[0] : x[0];
        const body = x[1] === 1n ? (a < 10n ? ROMAN[Number(a)] : String(a)) : a + '/' + x[1];
        return a === 0n ? '0' : (neg ? MINUS : plus ? '+' : '') + body;
    }
    /** etykieta nad symbolem w LaTeX-u @param {Q} x */
    function labelTex(x) {
        const s = stateText(x, false);
        return '\\scriptscriptstyle ' + (s[0] === MINUS ? '{-}' : '') + '\\mathrm{' + s.replace(MINUS, '') + '}';
    }

    /**
     * substancja w LaTeX-u, stopnie nad symbolami: label(pos) → Q|null; mark(pos) → true = kolor reguły (⟦…⟧ w js/steps-view.js)
     * @param {any} t term z parseReaction / parseSpecies @param {(pos: number) => Q|null|undefined} [label] @param {(pos: number) => boolean} [mark]
     */
    function speciesTex(t, label = () => null, mark = () => false) {
        if (t.electron) return '\\mathrm{e}^{-}';
        const el = (/** @type {Item & {kind: 'el'}} */ it) => {
            const x = label(it.pos), sym = '\\mathrm{' + it.el + '}';
            const core = x ? '\\overset{' + labelTex(x) + '}{' + sym + '}' : sym;
            return (mark(it.pos) ? '⟦' + core + '⟧' : core) + (it.n > 1 ? '_{' + it.n + '}' : '');
        };
        const items = (/** @type {Item[]} */ its) => its.map((it) => (it.kind === 'el' ? el(it)
            : (it.open === '(' ? '(' : '\\lbrack ') + items(it.items) + (it.open === '(' ? ')' : '\\rbrack ') + (it.n > 1 ? '_{' + it.n + '}' : ''))).join('');
        let from = 0;
        const parts = String(t.formula).split('*').map((piece) => {
            const m = /^\d+/.exec(piece), off = from + (m ? m[0].length : 0);
            from += piece.length + 1;
            const st = struct(m ? piece.slice(m[0].length) : piece, 0, null);
            if (!st) return piece;
            const shift = (/** @type {Item[]} */ its) => its.forEach((it) => { if (it.kind === 'el') it.pos += off; else shift(it.items); });
            shift(st.items);
            return (m ? m[0] : '') + items(st.items);
        });
        const ch = t.charge ? '^{' + (Math.abs(t.charge) > 1 ? Math.abs(t.charge) : '') + '{' + (t.charge > 0 ? '+' : '-') + '}}' : '';
        return parts.join('\\cdot ') + ch + (t.state ? '\\,\\mathrm{(' + t.state + ')}' : '');
    }
    /**
     * reakcja w LaTeX-u ze stopniami: an[i] = analiza i-tej substancji (null = bez stopni); mark(i, el) = kolor
     * @param {any} r @param {(string|null)[]} coefs @param {({at: Map<number, Q>}|null)[]} an @param {(i: number, pos: number) => boolean} [mark]
     */
    function reactionTex(r, coefs, an, mark = () => false) {
        const ts = C().allTerms(r), nL = r.left.length;
        const one = (/** @type {number} */ i) => (coefs[i] && coefs[i] !== '1' ? coefs[i] : '') + speciesTex(ts[i], (p) => (an[i] ? an[i].at.get(p) : null), (p) => mark(i, p));
        // [EN] każda substancja w osobnej grupie, strzałka jako relacja: bez tego MathLive doklejał etykietę „I” przy K do strzałki
        const side = (/** @type {number} */ a, /** @type {number} */ b) => ts.slice(a, b).map((_t, k) => '{' + one(a + k) + '}').join('+');
        return side(0, nL) + '\\mathrel{' + (r.arrow === '<=>' ? '\\rightleftharpoons' : '\\longrightarrow') + '}' + side(nL, ts.length);
    }

    // ── redoks: kto zmienia stopień. Liczymy atomy w każdym stopniu na zbilansowanej reakcji (współczynnik × atomy we wzorze):
    // stopień, którego po prawej przybywa, powstaje ze stopnia, którego ubywa. Pary łączymy po kolei od najniższego
    // (H₂S + H₂SO₄ → S + SO₂: −II → 0 i +VI → +IV, bez krzyżówek), a stopnie obecne po obu stronach liczą się tylko w nadwyżce
    // (KClO₃ + 6HCl: z 6 Cl −I tylko 5 przechodzi na 0, jeden zostaje w KCl).

    /**
     * współczynniki do liczenia: wpisane (gdy bilansują), z bilansu, a przy kilku reakcjach naraz ta, w której zmienia się
     * najmniej par stopni (KMnO₄ + H₂O₂: tlen z H₂O₂ idzie do O₂, a tlen z KMnO₄ do wody — założenie podręcznikowe)
     * @param {any} r @param {Map<string, Map<string, {q: Q, n: number}>>[]} per stopnie w każdej substancji
     * @returns {{coefs: bigint[], many: boolean}|null}
     */
    function coefsFor(r, per) {
        const b = B(), ts = C().allTerms(r);
        if (ts.every((/** @type {any} */ t) => /^\d+$/.test(t.coef || '')) && b.isBalanced(r, ts.map((/** @type {any} */ t) => BigInt(t.coef)))) return { coefs: ts.map((/** @type {any} */ t) => BigInt(t.coef)), many: false };
        const res = b.balance(r);
        if (res.kind === 'ok') return { coefs: res.coefs, many: false };
        if (res.kind === 'none' && res.charge) { // „Fe2+ -> Fe3+”: połówka bez elektronów, atomy się zgadzają
            const ns = b.nullspace(b.matrix(r).slice(0, b.elementsOf(r).length), ts.length);
            const v = ns.length === 1 ? b.Q.toInts(ns[0]) : null, w = v && v[0] < 0n ? v.map((x) => -x) : v;
            return w && w.every((x) => x > 0n) ? { coefs: w, many: false } : null;
        }
        if (res.kind !== 'many' || res.basis.length > 3) return null;
        const R = res.basis.length === 2 ? 12 : 6;
        /** @type {{coefs: bigint[], pairs: number, sum: bigint}|null} */ let best = null;
        const go = (/** @type {bigint[]} */ acc, /** @type {number} */ d) => {
            if (d === res.basis.length) {
                if (!acc.every((x) => x > 0n)) return;
                const g = acc.reduce((p, x) => b.Q.gcd(p, x)), v = acc.map((x) => x / g), sum = v.reduce((p, x) => p + x, 0n);
                const pairs = matchAll(r, per, v).reduce((p, m) => p + m.pairs.length, 0);
                if (!best || pairs < best.pairs || (pairs === best.pairs && sum < best.sum)) best = { coefs: v, pairs, sum };
                return;
            }
            for (let k = -R; k <= R; k++) go(acc.map((x, i) => x + BigInt(k) * res.basis[d][i]), d + 1);
        };
        go(ts.map(() => 0n), 0);
        return best ? { coefs: /** @type {{coefs: bigint[]}} */ (best).coefs, many: true } : null;
    }
    /** stopnie w jednej substancji: pierwiastek → stopień → liczba atomów w drobinie @param {{log: Entry[]}} a */
    function perTerm(a) {
        /** @type {Map<string, Map<string, {q: Q, n: number}>>} */ const m = new Map();
        for (const e of a.log) {
            const s = m.get(e.el) || new Map(), k = key(e.q), cur = s.get(k) || { q: e.q, n: 0 };
            cur.n += e.tot || e.n; s.set(k, cur); m.set(e.el, s);
        }
        return m;
    }
    const cmpQ = (/** @type {Q} */ a, /** @type {Q} */ b) => { const d = Qm().sub(a, b)[0]; return d < 0n ? -1 : d > 0n ? 1 : 0; };
    /**
     * dla każdego pierwiastka: liczba atomów w każdym stopniu po lewej i prawej oraz pary przejść (od najniższego)
     * @param {any} r @param {Map<string, Map<string, {q: Q, n: number}>>[]} per @param {bigint[]} coefs
     */
    function matchAll(r, per, coefs) {
        const nL = r.left.length;
        /** @type {Map<string, {L: Map<string, {q: Q, n: number}>, R: Map<string, {q: Q, n: number}>}>} */ const by = new Map();
        per.forEach((m, i) => {
            for (const [el, states] of m) {
                const o = by.get(el) || { L: new Map(), R: new Map() }, side = i < nL ? o.L : o.R;
                for (const [k, v] of states) { const cur = side.get(k) || { q: v.q, n: 0 }; cur.n += Number(coefs[i]) * v.n; side.set(k, cur); }
                by.set(el, o);
            }
        });
        const out = [];
        for (const [el, { L, R }] of by) {
            /** @type {{q: Q, n: number}[]} */ const gone = [], made = [];
            for (const k of new Set([...L.keys(), ...R.keys()])) {
                const l = L.get(k), rr = R.get(k), d = (rr ? rr.n : 0) - (l ? l.n : 0), x = /** @type {{q: Q}} */ (l || rr).q;
                if (d < 0) gone.push({ q: x, n: -d });
                if (d > 0) made.push({ q: x, n: d });
            }
            gone.sort((a, b) => cmpQ(a.q, b.q)); made.sort((a, b) => cmpQ(a.q, b.q));
            // średni stopień, który tylko się rozdziela na swoje składniki (Fe₃O₄ → FeCl₂ + FeCl₃): elektrony się nie przesuwają
            let net = q(0);
            for (const g of gone) net = Qm().sub(net, mul(g.q, g.n));
            for (const m of made) net = Qm().add(net, mul(m.q, m.n));
            const mixed = net[0] === 0n && gone.length > 0 && (gone.every((g) => !isInt(g.q)) || made.every((m) => !isInt(m.q)));
            /** @type {{from: Q, to: Q, n: number}[]} */ const pairs = [];
            if (!mixed) {
                const G = gone.map((x) => ({ ...x })), M = made.map((x) => ({ ...x }));
                for (let i = 0, j = 0; i < G.length && j < M.length;) {
                    const n = Math.min(G[i].n, M[j].n);
                    pairs.push({ from: G[i].q, to: M[j].q, n });
                    G[i].n -= n; M[j].n -= n;
                    if (!G[i].n) i++;
                    if (!M[j].n) j++;
                }
            }
            out.push({ el, L, R, pairs, mixed: mixed ? { from: gone.map((g) => g.q), to: made.map((m) => m.q) } : null });
        }
        return out;
    }
    const mul = (/** @type {Q} */ x, /** @type {number} */ n) => Qm().mul(x, q(n));

    /**
     * @param {any} r @returns {{an: {log: Entry[], at: Map<number, Q>}[], coefs: bigint[], many: boolean,
     *   changes: {el: string, from: Q, to: Q, n: number, kind: 'utlenianie'|'redukcja', fromTerms: number[], toTerms: number[]}[],
     *   ox: number[], red: number[], stays: {el: string, q: Q, terms: number[]}[], mixed: {el: string, from: Q[], to: Q[]}[],
     *   type: 'połówka'|'dysproporcjonowanie'|'synproporcjonowanie'|'wewnątrzcząsteczkowy'|'niepełna'|'zwykły'|null, both: number[], pivot: string|null}|null}
     */
    function redox(r) {
        const ts = C().allTerms(r), nL = r.left.length;
        /** @type {({log: Entry[], at: Map<number, Q>}|null)[]} */ const an = [];
        for (const t of ts) { const a = analyze(t); if (!a) return null; an.push(a); } // why z analyze zostaje
        const per = an.map((a) => perTerm(/** @type {{log: Entry[]}} */ (a)));
        const k = coefsFor(r, per);
        if (!k) { why = 'balance'; return null; }
        const has = (/** @type {number} */ i, /** @type {string} */ el, /** @type {Q} */ x) => { const s = per[i].get(el); return !!s && s.has(key(x)); };
        const terms = (/** @type {number} */ a, /** @type {number} */ b, /** @type {string} */ el, /** @type {Q} */ x) => ts.map((_t, i) => i).filter((i) => i >= a && i < b && has(i, el, x));
        /** @type {any[]} */ const changes = [], stays = [], mixed = [];
        for (const m of matchAll(r, per, k.coefs)) {
            if (m.mixed) mixed.push({ el: m.el, ...m.mixed });
            for (const p of m.pairs) {
                changes.push({ el: m.el, from: p.from, to: p.to, n: p.n, kind: cmpQ(p.to, p.from) > 0 ? 'utlenianie' : 'redukcja',
                    fromTerms: terms(0, nL, m.el, p.from), toTerms: terms(nL, ts.length, m.el, p.to) });
            }
            if (m.pairs.length) for (const [kk, l] of m.L) if (m.R.has(kk)) stays.push({ el: m.el, q: l.q, terms: terms(nL, ts.length, m.el, l.q) });
        }
        const uniq = (/** @type {number[]} */ xs) => [...new Set(xs)];
        const ox = uniq(changes.filter((c) => c.kind === 'redukcja').flatMap((c) => c.fromTerms));
        const red = uniq(changes.filter((c) => c.kind === 'utlenianie').flatMap((c) => c.fromTerms));
        const both = ox.filter((i) => red.includes(i));
        const pair = (/** @type {'from'|'to'} */ side) => changes.find((c) => changes.some((d) => d.el === c.el && d.kind !== c.kind && eq(d[side], c[side])));
        const dis = pair('from'), syn = pair('to');
        const type = !changes.length ? null : ts.some((/** @type {any} */ t) => t.electron) ? 'połówka' : dis ? 'dysproporcjonowanie' : syn ? 'synproporcjonowanie'
            : !ox.length || !red.length ? 'niepełna' : both.length ? 'wewnątrzcząsteczkowy' : 'zwykły';
        return { an: /** @type {any} */ (an), coefs: k.coefs, many: k.many, changes, ox, red, stays, mixed, type, both, pivot: (dis || syn || { el: null }).el };
    }

    // ── komenda: „stopnie utlenienia K2Cr2O7”, „stopień utlenienia Mn w KMnO4”, „stopień utlenienia siarki w H2SO4”,
    // „stopnie utlenienia w reakcji …”, „oxidation states of …”. Słowa bez względu na wielkość liter, symbol pierwiastka dokładnie
    // (W w WO3 to wolfram, „mn” to nie mangan).
    const HEAD = /^\s*(?:(?:stopie[nń]|stopnie|stopni)\s+utlenienia|oxidation\s+(?:states?|numbers?))(?:\s*:\s*|\s+)/i;
    /** @type {Record<string, string>} */
    const GEN = {
        wodoru: 'H', litu: 'Li', boru: 'B', węgla: 'C', azotu: 'N', tlenu: 'O', fluoru: 'F', sodu: 'Na', magnezu: 'Mg', glinu: 'Al',
        krzemu: 'Si', fosforu: 'P', siarki: 'S', chloru: 'Cl', potasu: 'K', wapnia: 'Ca', tytanu: 'Ti', wanadu: 'V', chromu: 'Cr',
        manganu: 'Mn', żelaza: 'Fe', kobaltu: 'Co', niklu: 'Ni', miedzi: 'Cu', cynku: 'Zn', arsenu: 'As', selenu: 'Se', bromu: 'Br',
        molibdenu: 'Mo', srebra: 'Ag', cyny: 'Sn', antymonu: 'Sb', jodu: 'I', ksenonu: 'Xe', baru: 'Ba', wolframu: 'W', platyny: 'Pt',
        złota: 'Au', rtęci: 'Hg', ołowiu: 'Pb', bizmutu: 'Bi', uranu: 'U', ceru: 'Ce', palladu: 'Pd', kadmu: 'Cd', strontu: 'Sr',
    };
    /** @param {string} raw @returns {{el: string|null, target: string}|null} */
    function command(raw) {
        const s = String(raw), h = HEAD.exec(s);
        if (!h) return null;
        let t = s.slice(h[0].length).replace(/[\s=?]+$/, '').trim();
        t = t.replace(/^(?:[Ww]\s+reakcji|[Ii]n\s+(?:the\s+)?reaction|[Dd]la|[Oo]f|we|w)\s+/, '');
        const m = /^([A-Z][a-z]?)\s+(?:we|w|in)\s+(\S.*)$/.exec(t) || /^(\p{Ll}+)\s+(?:we|w)\s+(\S.*)$/u.exec(t);
        if (m && (EL()[m[1]] || GEN[m[1]])) return { el: GEN[m[1]] || m[1], target: m[2] };
        return t ? { el: null, target: t } : null;
    }
    /** tekst stopni jednej substancji: „K +I, Cr +VI, O −II”; dwa stopnie tego samego pierwiastka z nazwą jonu @param {{log: Entry[]}} a @param {string|null} [only] */
    function summary(a, only = null) {
        /** @type {Map<string, Entry[]>} */ const by = new Map();
        const first = (/** @type {Entry} */ e) => Math.min(...e.pos);
        for (const e of a.log.slice().sort((x, y) => first(x) - first(y))) if (!only || e.el === only) by.set(e.el, (by.get(e.el) || []).concat([e])); // kolejność ze wzoru: K, Cr, O
        const parts = [];
        for (const [el, es] of by) {
            const uniq = es.filter((e, i) => es.findIndex((x) => eq(x.q, e.q)) === i);
            for (const e of uniq) {
                const where = uniq.length > 1 && e.scope ? ' (' + C().speciesText({ formula: e.scope.text, charge: Number(e.scope.charge[0]) }) + ')' : '';
                parts.push((el + ' ' + stateText(e.q) + (e.avg ? ' (średni)' : '') + where).replace(/ /g, NBSP)); // jedna pozycja się nie łamie
            }
        }
        return parts.join(', ');
    }
    /** opis zmiany: „Mn: +VII → +II (redukcja)” @param {any} c */
    const changeText = (c) => (c.el + ': ' + stateText(c.from) + ' → ' + stateText(c.to) + ' (' + c.kind + ')').replace(/ /g, NBSP);

    /** wynik kalkulatora dla komendy albo null @param {string} raw */
    function evaluate(raw) {
        const cmd = command(raw);
        if (!cmd) return null;
        const P = C();
        const fail = (/** @type {string} */ msg) => ({ value: null, unit: null, text: msg, kind: 'chem', error: 'chem' });
        const ok = (/** @type {string} */ text) => ({ value: null, unit: null, kind: 'chem', text, explain: { title: 'Stopnie utlenienia', steps: [], chem: true } });
        const organic = (/** @type {string} */ x) => 'W ' + x + ' stopnie zależą od budowy cząsteczki (związek organiczny z N, S albo P): ze wzoru sumarycznego nie da się ich ustalić';
        if (/(?:->|=>|→|⇒|⟶|<=>|⇌|⇄)/.test(cmd.target)) {
            const r = P.parseReaction(cmd.target);
            if (!r) return fail(P.whyNot(cmd.target) || 'Nie umiem przeczytać tej reakcji');
            const rx = redox(r);
            if (!rx) {
                if (why === 'balance') { const be = B().evaluate(cmd.target); return fail((be && (be.text || be.chemHint)) || 'Nie da się zbilansować tej reakcji'); }
                const bad = P.allTerms(r).find((/** @type {any} */ t) => !analyze(t));
                return fail(why === 'organic' && bad ? organic(P.speciesText(bad)) : 'Nie umiem jednoznacznie ustalić stopni utlenienia' + (bad ? ' w ' + P.speciesText(bad) : ' w tej reakcji'));
            }
            if (rx.changes.length) return ok(rx.changes.map(changeText).join(', '));
            return ok(rx.mixed.length ? 'To nie redoks: średni stopień ' + rx.mixed.map((m) => m.el + ' ' + stateText(m.from[0])).join(', ') + ' tylko rozdziela się na stopnie, które już w nim były'
                : 'To nie redoks: stopnie utlenienia się nie zmieniają');
        }
        if (/^e(?:\^?-|−|⁻)$/.test(cmd.target)) return fail('Elektron nie ma stopnia utlenienia: to nie atom, tylko cząstka o ładunku −1');
        const sp = P.parseSpecies(cmd.target);
        if (!sp) {
            const t = cmd.target.trim(), sm = /^([a-z]{1,2})\s+(?:we|w)\s/.exec(t), up = sm ? sm[1][0].toUpperCase() + sm[1].slice(1) : '';
            if (sm && EL()[up]) return fail('Symbol pierwiastka piszemy wielką literą: ' + up + ' (nie ' + sm[1] + ')');
            if (/^[a-z]/.test(t)) return fail('Symbole pierwiastków piszemy wielką literą, np. KMnO4 (nie ' + t + ')');
            const sym = (t.match(/[A-Z][a-z]?/g) || []).find((x) => !EL()[x]);
            return fail(sym ? 'Nie znam pierwiastka ' + sym + ' (we wzorze ' + t + ')' : 'Nie umiem przeczytać wzoru ' + t);
        }
        if (cmd.el && !sp.atoms[cmd.el]) return fail('We wzorze ' + P.speciesText(sp) + ' nie ma pierwiastka ' + cmd.el);
        const a = analyze(sp);
        if (!a) return fail(why === 'organic' ? organic(P.speciesText(sp)) : 'Z samego wzoru ' + P.speciesText(sp) + ' nie da się jednoznacznie ustalić stopni utlenienia');
        return ok(summary(a, cmd.el));
    }

    const API = { analyze, redox, evaluate, command, summary, changeText, stateText, speciesTex, reactionTex, groupOf, COMMON, IONS };
    g.MATM0_CHEM_OX = API;
    if (typeof module !== 'undefined' && module.exports) module.exports = API;
})();
