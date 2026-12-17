// @ts-check
(function () {
    'use strict';
    // Redoks K2b i K2c (plan docs/superpowers/plans/2026-12-13-chemia-k2.md):
    // - K2b: bilans elektronowy (elektrony na jednostkę wzoru, NWW, mnożniki, współczynniki do przeniesienia).
    // - K2c: metoda jonowo-elektronowa (połówki w środowisku kwaśnym, zasadowym i obojętnym, OpenStax 2e rozdz. 17.1),
    //   dopisywanie brakujących H₂O/H⁺/OH⁻, pytanie o środowisko (decyzja 2), półreakcje jako wpis (pkt 12),
    //   jednoznaczny bilans elektronowy przy wielu rozwiązaniach typu KMnO₄ + H₂O₂ (decyzja 3).
    // Wszystkie rachunki dokładnie na BigInt / ułamkach z js/chem-balance.js — zero float.

    const g = /** @type {any} */ (typeof window !== 'undefined' ? window : typeof self !== 'undefined' ? self : globalThis);
    const C = () => g.MATM0_CHEM || require('./chem-parse.js');
    const B = () => g.MATM0_CHEM_BALANCE || require('./chem-balance.js');
    const OX = () => g.MATM0_CHEM_OX || require('./chem-ox.js');
    const Qm = () => B().Q;

    /** @typedef {[bigint, bigint]} Q */
    /** @typedef {'acidic'|'basic'|'neutral'} Medium */
    /** @typedef {{sp: any, coef: bigint}} HalfTerm */
    /** @typedef {{left: HalfTerm[], right: HalfTerm[]}} HalfEq */

    const SP_H2O = { formula: 'H2O', atoms: { H: 2, O: 1 }, charge: 0, coef: null, state: null };
    const SP_H = { formula: 'H', atoms: { H: 1 }, charge: 1, coef: null, state: null };
    const SP_OH = { formula: 'OH', atoms: { O: 1, H: 1 }, charge: -1, coef: null, state: null };
    const SP_E = { formula: 'e', atoms: {}, charge: -1, electron: true, coef: null, state: null };

    /** @param {bigint} a @param {bigint} b */
    const lcm = (a, b) => {
        const A = a < 0n ? -a : a, Bb = b < 0n ? -b : b;
        return A === 0n || Bb === 0n ? 0n : (A / Qm().gcd(A, Bb)) * Bb;
    };
    /** @param {any} t */
    const spKey = (t) => (t.electron ? 'e^-1' : t.formula + '^' + t.charge);
    const MED_KEYS = new Set(['H2O^0', 'H^1', 'OH^-1']);
    /** @param {any} t */
    const isMed = (t) => MED_KEYS.has(spKey(t));
    /** @param {any} r */
    const isIonic = (r) => C().allTerms(r).some((/** @type {any} */ t) => t.charge !== 0 && !t.electron);
    /** @param {any} r */
    const hasElectron = (r) => C().allTerms(r).some((/** @type {any} */ t) => !!t.electron);

    /** @param {any} r @returns {Medium|null} */
    function inferMedium(r) {
        if (r.medium) return r.medium;
        const ks = new Set(C().allTerms(r).map(spKey));
        const hasH = ks.has('H^1'), hasOH = ks.has('OH^-1'), hasW = ks.has('H2O^0');
        if (hasH && !hasOH) return 'acidic';
        if (hasOH && !hasH) return 'basic';
        if (hasW && !hasH && !hasOH) return 'neutral';
        return null;
    }

    /** strażnik zachowania atomów i ładunku dla jednej połówki @param {HalfEq} h */
    function isHalfBalanced(h) {
        /** @type {Record<string, bigint>} */ const atoms = {};
        let ch = 0n;
        for (const it of h.left) {
            if (it.coef <= 0n) return false;
            for (const [el, n] of Object.entries(it.sp.atoms)) atoms[el] = (atoms[el] || 0n) + it.coef * BigInt(n);
            ch += it.coef * BigInt(it.sp.charge);
        }
        for (const it of h.right) {
            if (it.coef <= 0n) return false;
            for (const [el, n] of Object.entries(it.sp.atoms)) atoms[el] = (atoms[el] || 0n) - it.coef * BigInt(n);
            ch -= it.coef * BigInt(it.sp.charge);
        }
        return ch === 0n && Object.values(atoms).every((v) => v === 0n);
    }

    /** dzieli współczynniki połówki przez ich NWD, gdy > 1 @param {HalfEq} h @returns {HalfEq} */
    function reduceHalf(h) {
        const all = h.left.concat(h.right);
        const d = all.reduce((acc, it) => Qm().gcd(acc, it.coef), 0n) || 1n;
        if (d <= 1n) return h;
        return {
            left: h.left.map((it) => ({ sp: it.sp, coef: it.coef / d })),
            right: h.right.map((it) => ({ sp: it.sp, coef: it.coef / d })),
        };
    }

    /** klucz mapy (pierwiastek, stopień) @param {string} el @param {Q} x */
    const oxKey = (el, x) => el + ':' + x[0] + '/' + x[1];

    // ── K2b: bilans elektronowy ─────────────────────────────────────────────────
    /**
     * Wyznacza bilans elektronowy (utlenianie, redukcja, elektrony na jednostkę, NWW, mnożniki,
     * indeksy substancji do bezpośredniego przeniesienia na reakcję).
     * Zwraca null, gdy reakcja nie jest pełnym redoksem lub nie przechodzi strażnika e⁻.
     * @param {any} r @param {any} [rxIn]
     */
    function electronBalance(r, rxIn) {
        const rx = rxIn || OX().redox(r);
        if (!rx || !rx.changes || !rx.changes.length) return null;
        if (rx.type === 'połówka' || rx.type === 'niepełna') return null;
        const { q, add, sub, mul, div, gcd } = Qm();
        const ts = C().allTerms(r), nL = r.left.length;
        const oxChanges = rx.changes.filter((/** @type {any} */ c) => c.kind === 'utlenianie');
        const redChanges = rx.changes.filter((/** @type {any} */ c) => c.kind === 'redukcja');
        if (!oxChanges.length || !redChanges.length) return null;

        // 1. Dokładna suma oddanych i przyjętych elektronów na zbilansowanej reakcji (strażnik)
        let eOxTot = q(0n), eRedTot = q(0n);
        for (const c of oxChanges) eOxTot = add(eOxTot, mul(sub(c.to, c.from), q(BigInt(c.n))));
        for (const c of redChanges) eRedTot = add(eRedTot, mul(sub(c.from, c.to), q(BigInt(c.n))));
        if (eOxTot[0] !== eRedTot[0] || eOxTot[1] !== eRedTot[1] || eOxTot[1] !== 1n || eOxTot[0] <= 0n) return null;
        /** @type {bigint} */ const E = eOxTot[0];

        // stopnie pozostające (widzowie, np. Cl⁻ w HCl → KCl + MnCl₂)
        const staySet = new Set((rx.stays || []).map((/** @type {any} */ s) => oxKey(s.el, s.q)));
        // liczba wystąpień (el, stopień) po lewej i po prawej stronie (unikalność substancji dla danej roli)
        /** @type {Map<string, number[]>} */ const sideTermsL = new Map();
        /** @type {Map<string, number[]>} */ const sideTermsR = new Map();
        for (let i = 0; i < ts.length; i++) {
            const sideMap = i < nL ? sideTermsL : sideTermsR;
            const seen = new Set();
            for (const entry of rx.an[i].log) {
                const k = oxKey(entry.el, entry.q);
                if (seen.has(k)) continue;
                seen.add(k);
                const list = sideMap.get(k) || [];
                list.push(i);
                sideMap.set(k, list);
            }
        }

        const oxTerms = new Set(oxChanges.flatMap((/** @type {any} */ c) => c.fromTerms.concat(c.toTerms)));
        const redTerms = new Set(redChanges.flatMap((/** @type {any} */ c) => c.fromTerms.concat(c.toTerms)));

        /**
         * Największy dzielnik dla jednej połówki (utleniania albo redukcji) dający całkowite liczby atomów,
         * całkowite elektrony na jednostkę i całkowite współczynniki wyłącznych substancji tej połówki.
         * @param {any[]} list @param {Set<number>} otherTerms @param {boolean} isOx @returns {bigint}
         */
        function unitDivisor(list, otherTerms, isOx) {
            let gDiv = E;
            for (const c of list) {
                gDiv = gcd(gDiv, BigInt(c.n));
                const dE = mul(isOx ? sub(c.to, c.from) : sub(c.from, c.to), q(BigInt(c.n)));
                if (dE[1] === 1n) gDiv = gcd(gDiv, dE[0]);
                for (const i of c.fromTerms) {
                    if (otherTerms.has(i)) continue;
                    const k = oxKey(c.el, c.from);
                    if (!staySet.has(k) && (sideTermsL.get(k) || []).length === 1) gDiv = gcd(gDiv, rx.coefs[i]);
                }
                for (const i of c.toTerms) {
                    if (otherTerms.has(i)) continue;
                    const k = oxKey(c.el, c.to);
                    if (!staySet.has(k) && (sideTermsR.get(k) || []).length === 1) gDiv = gcd(gDiv, rx.coefs[i]);
                }
            }
            return gDiv > 0n ? gDiv : 1n;
        }

        const gOx = unitDivisor(oxChanges, redTerms, true);
        const gRed = unitDivisor(redChanges, oxTerms, false);
        /** @type {bigint} */ const eOx = E / gOx;
        /** @type {bigint} */ const eRed = E / gRed;
        const lcmE = lcm(eOx, eRed);
        const multOx = lcmE / eOx;
        const multRed = lcmE / eRed;
        const scale = E / lcmE; // dokładny iloraz (gdy współczynniki widzów wymagają późniejszego przemnożenia całości)
        if (eOx * multOx !== eRed * multRed || eOx * multOx !== lcmE) return null;

        /** @param {any[]} list @param {bigint} gDiv @param {boolean} isOx */
        const buildItems = (list, gDiv, isOx) => list.map((c) => {
            const perAtom = isOx ? sub(c.to, c.from) : sub(c.from, c.to);
            const atoms = BigInt(c.n) / gDiv;
            const e = mul(perAtom, q(atoms));
            // czy w zapisie szkolnym piszemy cząsteczkę dwuatomową (Cl₂⁰, O₂⁰, I₂⁰, N₂⁰, H₂⁰)
            const singleFrom = c.fromTerms.length === 1 ? ts[c.fromTerms[0]] : null;
            const singleTo = c.toTerms.length === 1 ? ts[c.toTerms[0]] : null;
            const fromSub = singleFrom && Object.keys(singleFrom.atoms).length === 1 && singleFrom.charge === 0 && singleFrom.atoms[c.el] > 1 ? singleFrom.atoms[c.el] : 1;
            const toSub = singleTo && Object.keys(singleTo.atoms).length === 1 && singleTo.charge === 0 && singleTo.atoms[c.el] > 1 ? singleTo.atoms[c.el] : 1;
            return { el: c.el, from: c.from, to: c.to, atoms, perAtom, e, fromSub, toSub, fromTerms: c.fromTerms, toTerms: c.toTerms };
        });

        // Które substancje dostają współczynnik wprost z bilansu elektronów (reszta: „po kolei”)
        /** @type {number[]} */ const seedIdx = [];
        for (let i = 0; i < ts.length; i++) {
            const isLeft = i < nL;
            const sideMap = isLeft ? sideTermsL : sideTermsR;
            const participates = rx.changes.some((/** @type {any} */ c) => (isLeft ? c.fromTerms : c.toTerms).includes(i));
            if (!participates) continue;
            let canSeed = false;
            for (const c of rx.changes) {
                if (!(isLeft ? c.fromTerms : c.toTerms).includes(i)) continue;
                const k = oxKey(c.el, isLeft ? c.from : c.to);
                if (!staySet.has(k) && (sideMap.get(k) || []).length === 1) { canSeed = true; break; }
            }
            if (canSeed) seedIdx.push(i);
        }

        /** @type {(Q|null)[]} */
        const seedCoefs = ts.map((_t, i) => (seedIdx.includes(i) ? div(q(rx.coefs[i]), q(scale)) : null));

        return {
            rx,
            ox: { items: buildItems(oxChanges, gOx, true), e: eOx, g: gOx },
            red: { items: buildItems(redChanges, gRed, false), e: eRed, g: gRed },
            lcmE,
            multOx,
            multRed,
            scale,
            totalE: E,
            seedIdx,
            seedCoefs,
        };
    }

    // ── K2c: metoda jonowo-elektronowa (OpenStax 2e rozdz. 17.1) ───────────────
    /**
     * Bilansuje jedną szkieletową połówkę L -> R metodą OpenStax:
     * 1) pierwiastki poza H i O, 2) tlen przez H₂O, 3) wodór przez H⁺, 4) ładunek przez e⁻,
     * 5) w środowisku zasadowym: +n OH⁻ po obu stronach, H⁺ + OH⁻ → H₂O, skrócenie H₂O.
     * @param {any[]} L @param {any[]} R @param {'acidic'|'basic'} mode
     */
    function balanceHalf(L, R, mode) {
        const { toInts } = Qm();
        const all = L.concat(R);
        if (!all.length) return null;

        // 1. Uzgodnienie pierwiastków innych niż H i O
        /** @type {string[]} */ const nonHO = [];
        for (const t of all) for (const el of Object.keys(t.atoms)) if (el !== 'H' && el !== 'O' && !nonHO.includes(el)) nonHO.push(el);

        /** @type {bigint[]} */ let baseCoefs;
        if (nonHO.length) {
            const rows = nonHO.map((el) => all.map((t, j) => BigInt(t.atoms[el] || 0) * (j < L.length ? 1n : -1n)));
            const ns = B().nullspace(rows, all.length);
            if (ns.length !== 1) return null;
            let v = toInts(ns[0]);
            if (v[0] < 0n) v = v.map((x) => -x);
            if (!v.every((x) => x > 0n)) return null;
            baseCoefs = v;
        } else {
            // połówka z samym H/O (np. H2O2 -> O2, H2O2 -> [H2O], O2 -> [H2O], [H+] -> H2)
            baseCoefs = all.map(() => 1n);
        }

        /** @type {HalfTerm[]} */ const leftCore = L.map((sp, i) => ({ sp, coef: baseCoefs[i] }));
        /** @type {HalfTerm[]} */ const rightCore = R.map((sp, i) => ({ sp, coef: baseCoefs[L.length + i] }));

        // 2. Tlen przez H2O
        let oL = 0n, oR = 0n, hL = 0n, hR = 0n, qL = 0n, qR = 0n;
        for (const it of leftCore) { oL += it.coef * BigInt(it.sp.atoms.O || 0); hL += it.coef * BigInt(it.sp.atoms.H || 0); qL += it.coef * BigInt(it.sp.charge); }
        for (const it of rightCore) { oR += it.coef * BigInt(it.sp.atoms.O || 0); hR += it.coef * BigInt(it.sp.atoms.H || 0); qR += it.coef * BigInt(it.sp.charge); }

        const dO = oL - oR; // > 0 → brakuje O po prawej → +dO H2O po prawej
        const wLeft = dO < 0n ? -dO : 0n;
        const wRight = dO > 0n ? dO : 0n;
        hL += wLeft * 2n;
        hR += wRight * 2n;

        // 3. Wodór przez H+
        const dH = hL - hR; // > 0 → brakuje H po prawej → +dH H+ po prawej
        const hLeft = dH < 0n ? -dH : 0n;
        const hRight = dH > 0n ? dH : 0n;
        qL += hLeft;
        qR += hRight;

        // 4. Ładunek przez e- (elektron ma ładunek -1)
        const dQ = qL - qR; // > 0 → za duży ładunek po lewej → +dQ e- po lewej (redukcja)
        if (dQ === 0n) return null; // brak wymiany elektronów
        const kind = dQ > 0n ? 'redukcja' : 'utlenianie';
        const eCount = dQ > 0n ? dQ : -dQ;

        /** @type {HalfEq} */
        const acidicRaw = {
            left: leftCore.slice()
                .concat(wLeft > 0n ? [{ sp: SP_H2O, coef: wLeft }] : [])
                .concat(hLeft > 0n ? [{ sp: SP_H, coef: hLeft }] : [])
                .concat(kind === 'redukcja' ? [{ sp: SP_E, coef: eCount }] : []),
            right: rightCore.slice()
                .concat(wRight > 0n ? [{ sp: SP_H2O, coef: wRight }] : [])
                .concat(hRight > 0n ? [{ sp: SP_H, coef: hRight }] : [])
                .concat(kind === 'utlenianie' ? [{ sp: SP_E, coef: eCount }] : []),
        };
        const acidic = reduceHalf(acidicRaw);
        if (!isHalfBalanced(acidic)) return null;

        // Liczba elektronów po ewentualnym skróceniu NWD
        const acidicE = (kind === 'redukcja' ? acidic.left : acidic.right).find((it) => it.sp.electron);
        if (!acidicE) return null;

        if (mode === 'acidic') {
            return {
                kind,
                skeleton: { left: L, right: R },
                coreCoefs: { left: leftCore, right: rightCore },
                addedO: dO !== 0n ? { side: dO > 0n ? 'right' : 'left', n: dO > 0n ? dO : -dO } : null,
                addedH: dH !== 0n ? { side: dH > 0n ? 'right' : 'left', n: dH > 0n ? dH : -dH } : null,
                e: acidicE.coef,
                acidic: null,
                neutralizedOH: 0n,
                cancelledH2O: 0n,
                final: acidic,
            };
        }

        // 5. Środowisko zasadowe: +nH OH- po obu stronach (nH = liczba H+ w acidic)
        const hTermL = acidic.left.find((it) => spKey(it.sp) === 'H^1');
        const hTermR = acidic.right.find((it) => spKey(it.sp) === 'H^1');
        const nH = hTermL ? hTermL.coef : hTermR ? hTermR.coef : 0n;
        if (nH === 0n) {
            return {
                kind,
                skeleton: { left: L, right: R },
                coreCoefs: { left: leftCore, right: rightCore },
                addedO: dO !== 0n ? { side: dO > 0n ? 'right' : 'left', n: dO > 0n ? dO : -dO } : null,
                addedH: null,
                e: acidicE.coef,
                acidic: null,
                neutralizedOH: 0n,
                cancelledH2O: 0n,
                final: acidic,
            };
        }

        // Po stronie z H+: H+ + OH- → H2O; po drugiej stronie pojawia się nH OH-
        const wTermL = acidic.left.find((it) => spKey(it.sp) === 'H2O^0');
        const wTermR = acidic.right.find((it) => spKey(it.sp) === 'H2O^0');
        let bwL = (wTermL ? wTermL.coef : 0n) + (hTermL ? nH : 0n);
        let bwR = (wTermR ? wTermR.coef : 0n) + (hTermR ? nH : 0n);
        const cancelW = bwL < bwR ? bwL : bwR;
        bwL -= cancelW;
        bwR -= cancelW;

        const stripHW = (/** @type {HalfTerm[]} */ list) => list.filter((it) => spKey(it.sp) !== 'H^1' && spKey(it.sp) !== 'H2O^0' && !it.sp.electron);
        /** @type {HalfEq} */
        const basicRaw = {
            left: stripHW(acidic.left)
                .concat(hTermR ? [{ sp: SP_OH, coef: nH }] : [])
                .concat(bwL > 0n ? [{ sp: SP_H2O, coef: bwL }] : [])
                .concat(kind === 'redukcja' ? [{ sp: SP_E, coef: acidicE.coef }] : []),
            right: stripHW(acidic.right)
                .concat(hTermL ? [{ sp: SP_OH, coef: nH }] : [])
                .concat(bwR > 0n ? [{ sp: SP_H2O, coef: bwR }] : [])
                .concat(kind === 'utlenianie' ? [{ sp: SP_E, coef: acidicE.coef }] : []),
        };
        const basic = reduceHalf(basicRaw);
        if (!isHalfBalanced(basic)) return null;
        const basicE = (kind === 'redukcja' ? basic.left : basic.right).find((it) => it.sp.electron);
        if (!basicE) return null;

        return {
            kind,
            skeleton: { left: L, right: R },
            coreCoefs: { left: leftCore, right: rightCore },
            addedO: dO !== 0n ? { side: dO > 0n ? 'right' : 'left', n: dO > 0n ? dO : -dO } : null,
            addedH: dH !== 0n ? { side: dH > 0n ? 'right' : 'left', n: dH > 0n ? dH : -dH } : null,
            e: basicE.coef,
            acidic,
            neutralizedOH: nH,
            cancelledH2O: cancelW,
            final: basic,
        };
    }

    /**
     * Rozdziela reakcję jonową na dwa szkielety połówek (składowe spójne po pierwiastkach poza H/O,
     * dysproporcjonowanie, synproporcjonowanie oraz połówki z samym H/O takie jak H₂O₂, O₂, H₂).
     * @param {any} r @returns {[{L: any[], R: any[]}, {L: any[], R: any[]}]|null}
     */
    function splitSkeletons(r) {
        const coreL = r.left.filter((/** @type {any} */ t) => !isMed(t));
        const coreR = r.right.filter((/** @type {any} */ t) => !isMed(t));
        if (!coreL.length && !coreR.length) return null;

        const nonHO = (/** @type {any} */ t) => Object.keys(t.atoms).filter((el) => el !== 'H' && el !== 'O');
        const mainL = coreL.filter((/** @type {any} */ t) => nonHO(t).length > 0);
        const mainR = coreR.filter((/** @type {any} */ t) => nonHO(t).length > 0);
        const hoL = coreL.filter((/** @type {any} */ t) => nonHO(t).length === 0);
        const hoR = coreR.filter((/** @type {any} */ t) => nonHO(t).length === 0);

        // Składowe spójne grafu dwudzielnego (mainL ∪ mainR) łączone przez wspólny pierwiastek spoza H, O
        const nodes = mainL.map((/** @type {any} */ t) => ({ side: 'L', t, els: nonHO(t) }))
            .concat(mainR.map((/** @type {any} */ t) => ({ side: 'R', t, els: nonHO(t) })));
        const vis = new Set();
        /** @type {{L: any[], R: any[]}[]} */ const comps = [];
        for (let i = 0; i < nodes.length; i++) {
            if (vis.has(i)) continue;
            /** @type {{L: any[], R: any[]}} */ const comp = { L: [], R: [] };
            const q = [i];
            vis.add(i);
            while (q.length) {
                const u = /** @type {number} */ (q.shift());
                const nu = nodes[u];
                (nu.side === 'L' ? comp.L : comp.R).push(nu.t);
                for (let v = 0; v < nodes.length; v++) {
                    if (!vis.has(v) && nu.els.some((el) => nodes[v].els.includes(el))) { vis.add(v); q.push(v); }
                }
            }
            comps.push(comp);
        }

        // Każdy pierwiastek spoza H/O musi występować po obu stronach swojej składowej
        if (comps.some((c) => !c.L.length || !c.R.length)) return null;

        if (comps.length === 2 && !hoL.length && !hoR.length) {
            return [comps[0], comps[1]];
        }
        if (comps.length === 1 && !hoL.length && !hoR.length) {
            const c = comps[0];
            // Dysproporcjonowanie: 1 substrat → 2 produkty (Cl2 -> Cl- + ClO3-, P4 -> PH3 + H2PO2-, NO2 -> NO2- + NO3-)
            if (c.L.length === 1 && c.R.length === 2) return [{ L: [c.L[0]], R: [c.R[0]] }, { L: [c.L[0]], R: [c.R[1]] }];
            // Synproporcjonowanie: 2 substraty → 1 produkt (I- + IO3- -> I2)
            if (c.L.length === 2 && c.R.length === 1) return [{ L: [c.L[0]], R: [c.R[0]] }, { L: [c.L[1]], R: [c.R[0]] }];
            return null;
        }
        if (comps.length === 1 && (hoL.length || hoR.length)) {
            // Druga połówka to para oparta na H/O (H2O2 -> O2, H2O2 -> H2O, O2 -> H2O, H+ -> H2)
            if (hoL.length <= 1 && hoR.length <= 1) return [comps[0], { L: hoL, R: hoR }];
        }
        return null;
    }

    /**
     * Składa dwie zbilansowane połówki (utlenianie i redukcja) w jedną reakcję:
     * NWW elektronów, dodanie stronami, skrócenie e⁻ oraz wspólnych H₂O/H⁺/OH⁻, podział przez NWD.
     * Zachowuje kolejność substancji z wejścia r i oznacza dopisane gatunki (addedLeft/addedRight).
     * @param {any} r @param {any} ox @param {any} red
     */
    function combineHalves(r, ox, red) {
        const { gcd } = Qm();
        const lcmE = lcm(ox.e, red.e);
        const multOx = lcmE / ox.e;
        const multRed = lcmE / red.e;

        /** @type {Map<string, {sp: any, coef: bigint}>} */ const leftMap = new Map();
        /** @type {Map<string, {sp: any, coef: bigint}>} */ const rightMap = new Map();
        const addSide = (/** @type {Map<string, {sp: any, coef: bigint}>} */ m, /** @type {HalfTerm[]} */ list, /** @type {bigint} */ k) => {
            for (const it of list) {
                if (it.sp.electron) continue;
                const key = spKey(it.sp);
                const cur = m.get(key);
                if (cur) cur.coef += it.coef * k;
                else m.set(key, { sp: it.sp, coef: it.coef * k });
            }
        };
        addSide(leftMap, ox.final.left, multOx);
        addSide(leftMap, red.final.left, multRed);
        addSide(rightMap, ox.final.right, multOx);
        addSide(rightMap, red.final.right, multRed);

        // Skrócenie wspólnych substancji po obu stronach (H2O, H+, OH-…)
        /** @type {{sp: any, n: bigint}[]} */ const cancelled = [];
        for (const [key, lItem] of [...leftMap.entries()]) {
            const rItem = rightMap.get(key);
            if (!rItem) continue;
            const cut = lItem.coef < rItem.coef ? lItem.coef : rItem.coef;
            cancelled.push({ sp: lItem.sp, n: cut });
            lItem.coef -= cut;
            rItem.coef -= cut;
            if (lItem.coef === 0n) leftMap.delete(key);
            if (rItem.coef === 0n) rightMap.delete(key);
        }

        // Podział przez wspólny dzielnik (np. Cl2 + OH- -> Cl- + ClO- + H2O daje 2Cl2 + 4OH- → dzielimy przez 2)
        const allVals = [...leftMap.values(), ...rightMap.values()];
        if (!allVals.length) return null;
        const divG = allVals.reduce((acc, it) => gcd(acc, it.coef), 0n) || 1n;
        if (divG > 1n) for (const it of allVals) it.coef /= divG;

        // Ułożenie w kolejności substancji z wejścia r; dopisane H+/OH-/H2O na końcu strony
        const origL = new Set(r.left.map(spKey));
        const origR = new Set(r.right.map(spKey));
        /** @type {any[]} */ const leftTerms = [];
        /** @type {bigint[]} */ const leftCoefs = [];
        /** @type {any[]} */ const rightTerms = [];
        /** @type {bigint[]} */ const rightCoefs = [];
        /** @type {any[]} */ const addedLeft = [];
        /** @type {any[]} */ const addedRight = [];

        const fillSide = (
            /** @type {any[]} */ origList,
            /** @type {Map<string, {sp: any, coef: bigint}>} */ map,
            /** @type {Set<string>} */ origSet,
            /** @type {any[]} */ outTerms,
            /** @type {bigint[]} */ outCoefs,
            /** @type {any[]} */ added
        ) => {
            const used = new Set();
            for (const t of origList) {
                const k = spKey(t);
                const hit = map.get(k);
                if (!hit) return false; // substancja z wejścia zniknęła (np. zły wpis H+/OH-)
                used.add(k);
                outTerms.push(Object.assign({}, t, { coef: null }));
                outCoefs.push(hit.coef);
            }
            // Kolejność dopisywanych: H+/OH- najpierw, potem H2O
            const rest = [...map.entries()].filter(([k]) => !used.has(k))
                .sort(([a], [b]) => (a === 'H2O^0' ? 1 : 0) - (b === 'H2O^0' ? 1 : 0));
            for (const [k, hit] of rest) {
                outTerms.push(Object.assign({}, hit.sp, { coef: null, state: null }));
                outCoefs.push(hit.coef);
                if (!origSet.has(k)) added.push(hit.sp);
            }
            return true;
        };

        if (!fillSide(r.left, leftMap, origL, leftTerms, leftCoefs, addedLeft)) return null;
        if (!fillSide(r.right, rightMap, origR, rightTerms, rightCoefs, addedRight)) return null;

        const combR = { left: leftTerms, right: rightTerms, arrow: r.arrow };
        const combCoefs = leftCoefs.concat(rightCoefs);
        if (!B().isBalanced(combR, combCoefs)) return null;

        return {
            lcmE,
            multOx,
            multRed,
            cancelled,
            divG,
            addedLeft,
            addedRight,
            combined: { r: combR, coefs: combCoefs },
        };
    }

    /**
     * Buduje pełne rozwiązanie metodą jonowo-elektronową dla reakcji jonowej r.
     * @param {any} r @param {Medium} [explicitMedium]
     */
    function halfReactions(r, explicitMedium) {
        if (!isIonic(r) || hasElectron(r)) return null;
        const sks = splitSkeletons(r);
        if (!sks) return null;

        const requested = explicitMedium || inferMedium(r);

        /** @param {'acidic'|'basic'} mode */
        const runMode = (mode) => {
            const h1 = balanceHalf(sks[0].L, sks[0].R, mode);
            const h2 = balanceHalf(sks[1].L, sks[1].R, mode);
            if (!h1 || !h2 || h1.kind === h2.kind) return null;
            const ox = h1.kind === 'utlenianie' ? h1 : h2;
            const red = h1.kind === 'redukcja' ? h1 : h2;
            const comb = combineHalves(r, ox, red);
            if (!comb) return null;
            return { ox, red, mode, ...comb };
        };

        if (requested === 'acidic' || requested === 'basic') {
            const res = runMode(requested);
            return res ? Object.assign(res, { medium: requested }) : null;
        }
        if (requested === 'neutral') {
            // W środowisku obojętnym po lewej dopuszczamy tylko H₂O (nie H⁺ ani OH⁻)
            const a = runMode('acidic');
            if (a && !a.combined.r.left.some((/** @type {any} */ t) => spKey(t) === 'H^1')) {
                return Object.assign(a, { medium: /** @type {Medium} */ ('neutral') });
            }
            const b = runMode('basic');
            if (b && !b.combined.r.left.some((/** @type {any} */ t) => spKey(t) === 'OH^-1')) {
                return Object.assign(b, { medium: /** @type {Medium} */ ('neutral') });
            }
            return null;
        }

        // Brak środowiska (requested === null): wolno tylko, gdy nie trzeba dopisywać H⁺/OH⁻/H₂O (np. Zn + Cu²⁺ → Zn²⁺ + Cu)
        const a = runMode('acidic');
        if (a && !a.addedLeft.length && !a.addedRight.length && !a.ox.addedO && !a.ox.addedH && !a.red.addedO && !a.red.addedH) {
            return Object.assign(a, { medium: /** @type {Medium|null} */ (null) });
        }
        return null;
    }

    // ── Decyzja 3: wiele rozwiązań (KMnO₄ + H₂O₂ + H₂SO₄) ──────────────────────
    /**
     * Dla układu o wymiarze > 1 sprawdza, czy istnieje JEDYNE prymitywne dodatnie rozwiązanie
     * o minimalnej liczbie par zmieniających stopień utlenienia (np. cały O₂ z H₂O₂ w KMnO₄ + H₂O₂).
     * Dla reakcji naprawdę wieloznacznych (C + O₂ → CO + CO₂, H₂ + O₂ → H₂O + H₂O₂) zwraca null.
     * @param {any} r @param {bigint[][]} basis
     * @returns {{coefs: bigint[], dim: number}|null}
     */
    function resolveMany(r, basis) {
        if (!basis || basis.length < 2 || basis.length > 3) return null;
        const ts = C().allTerms(r), nL = r.left.length, { gcd } = Qm();
        /** @type {any[]} */ const an = [];
        for (const t of ts) { const a = OX().analyze(t); if (!a) return null; an.push(a); }

        // Mapa pierwiastek → stopień → liczba atomów w drobinie
        const per = an.map((a) => {
            /** @type {Map<string, Map<string, {q: Q, n: number}>>} */ const m = new Map();
            for (const e of a.log) {
                const s = m.get(e.el) || new Map(), k = e.q[0] + '/' + e.q[1], cur = s.get(k) || { q: e.q, n: 0 };
                cur.n += e.tot || e.n; s.set(k, cur); m.set(e.el, s);
            }
            return m;
        });

        /** zlicza pary zmian stopni utlenienia dla kandydata v @param {bigint[]} v */
        const countPairs = (v) => {
            /** @type {Map<string, {L: Map<string, number>, R: Map<string, number>}>} */ const by = new Map();
            per.forEach((m, i) => {
                for (const [el, states] of m) {
                    const o = by.get(el) || { L: new Map(), R: new Map() }, side = i < nL ? o.L : o.R;
                    for (const [k, val] of states) side.set(k, (side.get(k) || 0) + Number(v[i]) * val.n);
                    by.set(el, o);
                }
            });
            let pairs = 0;
            for (const { L, R } of by.values()) {
                let gone = 0, made = 0;
                for (const k of new Set([...L.keys(), ...R.keys()])) {
                    const d = (R.get(k) || 0) - (L.get(k) || 0);
                    if (d < 0) gone++;
                    if (d > 0) made++;
                }
                if (gone && made) pairs += Math.max(gone, made);
            }
            return pairs;
        };

        const R = basis.length === 2 ? 12 : 6;
        let minPairs = Infinity;
        /** @type {Map<string, bigint[]>} */ const bestMap = new Map();
        const go = (/** @type {bigint[]} */ acc, /** @type {number} */ d) => {
            if (d === basis.length) {
                if (!acc.every((x) => x > 0n)) return;
                const gAll = acc.reduce((p, x) => gcd(p, x));
                const v = acc.map((x) => x / gAll);
                const p = countPairs(v);
                if (p < minPairs) { minPairs = p; bestMap.clear(); bestMap.set(v.join(), v); }
                else if (p === minPairs) bestMap.set(v.join(), v);
                return;
            }
            for (let k = -R; k <= R; k++) go(acc.map((x, i) => x + BigInt(k) * basis[d][i]), d + 1);
        };
        go(ts.map(() => 0n), 0);
        // Jednoznaczność: dokładnie jedno rozwiązanie daje minimalną liczbę par zmian (i jest redoksem)
        if (bestMap.size !== 1 || minPairs < 2) return null;
        const coefs = /** @type {bigint[]} */ (bestMap.values().next().value);
        return { coefs, dim: basis.length };
    }

    // ── Półreakcja jako wpis (K2c pkt 12) ──────────────────────────────────────
    /**
     * Analizuje wpisaną półreakcję (z e⁻) metodą OpenStax, żeby wygenerować kroki połówki.
     * @param {any} r @param {bigint[]} coefs
     */
    function analyzeHalfInput(r, coefs) {
        if (!hasElectron(r)) return null;
        const ts = C().allTerms(r);
        const mode = ts.some((/** @type {any} */ t) => spKey(t) === 'OH^-1') ? 'basic' : 'acidic';
        const skL = r.left.filter((/** @type {any} */ t) => !t.electron && !isMed(t));
        const skR = r.right.filter((/** @type {any} */ t) => !t.electron && !isMed(t));
        const h = balanceHalf(skL, skR, mode);
        if (!h) return null;
        // Sprawdź zgodność z bilansem K1
        /** @type {Map<string, bigint>} */
        const mapGot = new Map(h.final.left.map((it) => /** @type {[string, bigint]} */ (['L:' + spKey(it.sp), it.coef]))
            .concat(h.final.right.map((it) => /** @type {[string, bigint]} */ (['R:' + spKey(it.sp), it.coef]))));
        /** @type {Map<string, bigint>} */
        const mapWant = new Map(ts.map((/** @type {any} */ t, /** @type {number} */ i) => /** @type {[string, bigint]} */ ([(i < r.left.length ? 'L:' : 'R:') + spKey(t), coefs[i]])));
        if (mapGot.size !== mapWant.size || ![...mapWant.entries()].every(([k, v]) => mapGot.get(k) === v)) return null;
        return { mode, half: h };
    }

    // ── Jedno wejście dla chem-balance.js i chem-steps.js ──────────────────────
    /**
     * Rozwiązuje reakcję (z uwzględnieniem dopisywania H₂O/H⁺/OH⁻, pytania o środowisko i decyzji 3).
     * @param {string|any} rawOrR
     */
    function resolve(rawOrR) {
        const P = C();
        const r = typeof rawOrR === 'string' ? P.parseReaction(rawOrR) : rawOrR;
        if (!r) return null;
        const b = B().balance(r);
        if (b.kind === 'ok') {
            const rx = OX().redox(r);
            return { kind: 'ok', r, origR: r, coefs: b.coefs, rx, medium: inferMedium(r), addedLeft: [], addedRight: [], many: false };
        }
        if (b.kind === 'many') {
            const m = resolveMany(r, b.basis);
            if (m) {
                const rx = OX().redox(r);
                if (rx && rx.coefs.join() === m.coefs.join()) {
                    return { kind: 'ok', r, origR: r, coefs: m.coefs, rx, medium: inferMedium(r), addedLeft: [], addedRight: [], many: true, basis: b.basis };
                }
            }
            return { kind: 'many', basis: b.basis };
        }
        // Brak rozwiązania lub zła strona: dla reakcji jonowej sprawdź środowisko i dopisywanie H₂O/H⁺/OH⁻
        if (isIonic(r) && !hasElectron(r)) {
            const med = inferMedium(r);
            if (med) {
                const hr = halfReactions(r, med);
                if (hr) {
                    const rx = OX().redox(hr.combined.r);
                    return { kind: 'ok', r: hr.combined.r, origR: r, coefs: hr.combined.coefs, rx, medium: med, halfResult: hr, addedLeft: hr.addedLeft, addedRight: hr.addedRight, many: false };
                }
            } else {
                // Decyzja 2: wpis jonowy bez środowiska — sprawdź, czy po podaniu środowiska da się zbilansować
                const ha = halfReactions(r, 'acidic');
                const hb = halfReactions(r, 'basic');
                if (ha || hb) return { kind: 'need-medium', r };
            }
        }
        return b;
    }

    /** opis słowny środowiska po polsku @param {Medium|null|undefined} m @param {'mianownik'|'miejscownik'} [cas] */
    function mediumLabel(m, cas = 'mianownik') {
        if (m === 'acidic') return cas === 'miejscownik' ? 'kwaśnym' : 'kwaśne';
        if (m === 'basic') return cas === 'miejscownik' ? 'zasadowym' : 'zasadowe';
        if (m === 'neutral') return cas === 'miejscownik' ? 'obojętnym' : 'obojętne';
        return '';
    }

    const API = { resolve, electronBalance, halfReactions, balanceHalf, resolveMany, analyzeHalfInput, inferMedium, isIonic, isHalfBalanced, mediumLabel, lcm };
    g.MATM0_CHEM_REDOX = API;
    if (typeof module !== 'undefined' && module.exports) module.exports = API;
})();
