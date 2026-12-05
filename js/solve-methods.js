// @ts-check
(function () {
    'use strict';
    // Rejestr sposobów-wtyczek (spec 2026-12-05-przebudowa-krokow, 6.1). Wtyczka: { id, nazwa, opis, rodzaj, polecany?, dział,
    // plan, pasuje(zadanie) → kontekst albo null, rozwiąż(kontekst, b) }; b = budowniczy z solution-model.js.
    // Sposób natywny zastępuje w widoku stary sposób o tej samej nazwie; reszta starych zostaje (adapter kurczy się zasięgiem).

    const g = /** @type {any} */ (typeof window !== 'undefined' ? window : globalThis);
    const M = () => g.MATM0_SOLUTION || require('./solution-model.js');

    /** @type {any[]} */ const REG = [];
    /** @param {any} m wtyczka */
    function register(m) { if (!REG.some((x) => x.id === m.id)) REG.push(m); }

    /**
     * sposoby natywne dla zadania; wtyczka, która rzuci błąd, po prostu się nie pokazuje (nie wywraca widoku)
     * @param {{zadanie: string, tytuł: string}} task @returns {{sposoby: any[], wynik: any}}
     */
    function solveNative(task) {
        /** @type {any[]} */ const sposoby = [];
        let wynik = null;
        for (const m of REG) {
            try {
                const ctx = m.pasuje(task);
                if (!ctx) continue;
                const b = M().createBuilder();
                m.rozwiąż(ctx, b);
                const r = b.gotowe();
                /** @type {any} */
                const sp = { id: m.id, nazwa: m.nazwa, opis: m.opis || '', rodzaj: m.rodzaj, plan: m.plan.slice(), elementy: r.elementy, ściąga: [], zapis: [], natywny: true };
                if (m.polecany) sp.polecany = true;
                sposoby.push(sp);
                if (!wynik && r.wynik) wynik = r.wynik;
            } catch (e) {
                if (g.console && typeof window !== 'undefined') console.warn('kroki: wtyczka', m.id, e);
            }
        }
        return { sposoby, wynik };
    }

    /**
     * dokleja sposoby natywne do rozwiązania z adaptera: ta sama nazwa = zastąpienie, polecany tylko jeden.
     * Bezpiecznik (anty-cel „sposób z innym wynikiem”): wynik natywny musi zgadzać się z wartością kalkulatora.
     * @param {any} sol @param {{zadanie: string, tytuł: string}} task @returns {any}
     */
    function mergeNative(sol, task) {
        const nat = solveNative(task);
        if (!nat.sposoby.length) return sol;
        const T = g.MATM0_TREE || require('./solve-tree.js');
        const L = Number(sol.przybliżenie), w = nat.wynik && 'drzewo' in nat.wynik ? T.evalTree(nat.wynik.drzewo, {}) : NaN;
        if (!(isFinite(L) && isFinite(w) && Math.abs(L - w) <= 1e-9 * Math.max(1, Math.abs(L)))) return sol;
        const names = new Set(nat.sposoby.map((s) => s.nazwa));
        const kept = sol.sposoby.filter((/** @type {any} */ s) => !names.has(s.nazwa));
        if (nat.sposoby.some((s) => s.polecany)) kept.forEach((/** @type {any} */ s) => { delete s.polecany; });
        return Object.assign({}, sol, { sposoby: nat.sposoby.concat(kept) });
    }

    const API = { register, solveNative, mergeNative, REG };
    g.MATM0_METHODS = API;
    if (typeof module !== 'undefined' && module.exports) module.exports = API;
})();
