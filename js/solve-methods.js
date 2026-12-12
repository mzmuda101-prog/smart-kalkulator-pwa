// @ts-check
(function () {
    'use strict';
    // Rejestr sposobów-wtyczek (spec 2026-12-05-przebudowa-krokow, 6.1). Wtyczka: { id, nazwa, opis, rodzaj, polecany?, dział,
    // plan (albo plan(kontekst) dla sposobów złożonych), pasuje(zadanie) → kontekst albo null, rozwiąż(kontekst, b), zastępuje?: string[], bezLiczb?: string }; b = budowniczy.
    // Sposób natywny zastępuje w widoku stary sposób o tej samej nazwie (i o nazwach z `zastępuje`, gdy stary nosi ogólną nazwę
    // dla tego samego pomysłu); reszta starych zostaje (adapter kurczy się zasięgiem). `bezLiczb` = powód, czemu żaden krok
    // nie ma „na liczbach” (np. de l'Hospital zmienia granicę, a nie wyrażenie) — czyta go bramka w test/solve-methods.js.

    const g = /** @type {any} */ (typeof window !== 'undefined' ? window : globalThis);
    const M = () => g.MATM0_SOLUTION || require('./solution-model.js');

    /** @type {any[]} */ const REG = [];
    /** @param {any} m wtyczka */
    function register(m) { if (!REG.some((x) => x.id === m.id)) REG.push(m); }

    /**
     * sposoby natywne dla zadania; wtyczka, która rzuci błąd, po prostu się nie pokazuje (nie wywraca widoku)
     * @param {{zadanie: string, tytuł: string}} task @returns {{sposoby: any[], wynik: any, zastępuje: Set<string>}}
     */
    function solveNative(task) {
        /** @type {any[]} */ const sposoby = [];
        /** @type {Set<string>} */ const zastępuje = new Set();
        let wynik = null;
        for (const m of REG) {
            try {
                const ctx = m.pasuje(task);
                if (!ctx) continue;
                const b = M().createBuilder();
                m.rozwiąż(ctx, b);
                const r = b.gotowe();
                /** @type {any} */
                const sp = { id: m.id, nazwa: m.nazwa, opis: m.opis || '', rodzaj: m.rodzaj, plan: typeof m.plan === 'function' ? m.plan(ctx) : m.plan.slice(), elementy: r.elementy, ściąga: [], zapis: [], natywny: true };
                if (typeof m.polecany === 'function' ? m.polecany(ctx) : m.polecany) sp.polecany = true;
                sposoby.push(sp);
                (m.zastępuje || []).forEach((/** @type {string} */ n) => zastępuje.add(n));
                if (!wynik && r.wynik) wynik = r.wynik;
            } catch (e) {
                if (g.console && typeof window !== 'undefined') console.warn('kroki: wtyczka', m.id, e);
            }
        }
        // polecany jest jeden: pierwszy w kolejności rejestracji (starsze, szkolne sposoby stoją wcześniej)
        sposoby.filter((s) => s.polecany).slice(1).forEach((s) => { delete s.polecany; });
        return { sposoby, wynik, zastępuje };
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
        const dne = nat.wynik && 'drzewo' in nat.wynik && T.isDNE(nat.wynik.drzewo);
        if (nat.wynik && 'drzewo' in nat.wynik && !isFinite(w) && !dne && sol.przybliżenie == null) { // wynik z parametrem (eˣ): ten sam wzór co kalkulator
            if (!sameWithParams(nat.wynik.drzewo, sol.wynik && sol.wynik.zapis, T)) return sol;
        } else if (dne ? !(sol.przybliżenie == null && /nie istnieje/.test(String(sol.wynik && sol.wynik.zapis))) : !(L === w && Math.abs(L) === Infinity) && !(isFinite(L) && isFinite(w) && Math.abs(L - w) <= 1e-9 * Math.max(1, Math.abs(L)))) return sol; // ±∞ tylko ten sam
        const names = new Set([...nat.sposoby.map((s) => s.nazwa), ...nat.zastępuje]);
        const kept = sol.sposoby.filter((/** @type {any} */ s) => !names.has(s.nazwa)).map((/** @type {any} */ s) => Object.assign({}, s));
        // polecany jest jeden i stoi pierwszy: polecany natywny wygrywa (nowy silnik zastępuje stary); gdy natywny nie ma polecanego,
        // zostaje polecany kalkulatora; gdy nikt nie jest polecany — pierwszy z kalkulatora, a bez niego pierwszy natywny
        const nat2 = nat.sposoby.map((s) => Object.assign({}, s));
        if (nat2.some((s) => s.polecany)) kept.forEach((/** @type {any} */ s) => { delete s.polecany; });
        else if (kept.length && !kept.some((/** @type {any} */ s) => s.polecany)) kept[0].polecany = true;
        else if (!kept.length) nat2[0].polecany = true;
        nat2.sort((a, b) => (b.polecany ? 1 : 0) - (a.polecany ? 1 : 0)); // stabilnie: polecany na początek, reszta w kolejności rejestru
        return Object.assign({}, sol, { sposoby: nat2.some((s) => s.polecany) ? nat2.concat(kept) : kept.concat(nat2) });
    }

    /** wzór-drzewo i zapis kalkulatora dają to samo dla próbnych wartości liter @param {any} tree @param {any} zapis @param {any} T */
    function sameWithParams(tree, zapis, T) {
        let other;
        try { other = T.parse(String(zapis).replace(/^[^=]*=\s*/, '')); } catch { return false; } // „f′(x) = 2x” → 2x
        const names = /** @type {string[]} */ ([]);
        (function walk(/** @type {any} */ n) { if (!n || typeof n !== 'object') return; if (n.k === 'var' && !names.includes(n.v)) names.push(n.v); walk(n.a); walk(n.b); })(tree);
        return names.length > 0 && [0.7318, -1.2913].every((base) => {
            const env = Object.fromEntries(names.map((q, i) => [q, base + 0.1093 * i]));
            const a = T.evalTree(tree, env), b = T.evalTree(other, env);
            return isFinite(a) && isFinite(b) && Math.abs(a - b) <= 1e-9 * Math.max(1, Math.abs(a));
        });
    }

    const API = { register, solveNative, mergeNative, sameWithParams, REG };
    g.MATM0_METHODS = API;
    if (typeof module !== 'undefined' && module.exports) module.exports = API;
})();
