// @ts-check
(function () {
    'use strict';
    // Model rozwiązania (spec docs/superpowers/specs/2026-12-05-przebudowa-krokow-design.md, część 6.2–6.3).
    // Same dane, bez DOM: z nich powstaje ekran kroków, odtwarzacz, bramka SymPy, dymki i „Dopytaj”.
    // Walidator zwraca listę błędów: w testach błąd = czerwono, w apce sposób z błędem zostaje pominięty.

    /**
     * @typedef {{drzewo: any} | {zapis: string} | {ce: string, tekst: string}} Wyr drzewo z _core.parse (sposoby natywne), stary napis
     *   (tylko adapter) albo reakcja chemiczna: zapis mhchem (⟦…⟧ = fragment reguły) i ten sam stan tekstem dla czytnika
     * @typedef {{gdzie?: number[][], jak?: Krok[], cała?: boolean}} Zmiana
     * @typedef {{etap: number, co: string, przed?: Wyr, po: Wyr, relacja: string, zmiana?: Zmiana, reguła?: string,
     *   regułaGdzie?: number[], wiązania?: Record<string, Wyr>, dlaczego: string, błąd?: string, dopytaj?: {pytanie: string, odp: string}[],
     *   stwierdzenie?: boolean, dawne?: Record<string, any>}} Krok
     * @typedef {{pytanie: string, warianty: {nazwa: string, elementy: Element[]}[]}} Rozwidlenie
     * @typedef {Krok | Rozwidlenie} Element
     * @typedef {{id: string, nazwa: string, opis: string, rodzaj: string, polecany?: boolean, dodatkowy?: boolean, plan: string[],
     *   elementy: Element[], ściąga: string[], zapis: Wyr[]}} Sposob
     * @typedef {{zadanie: Wyr, wynik: Wyr, przybliżenie?: number, tytuł: string, sposoby: Sposob[]}} Rozwiazanie
     */

    const RELACJE = ['=', '→', '⇔', ':'];
    const RODZAJE = ['studia', 'szkoła', 'inne'];

    /** budowniczy elementów sposobu: b.krok(…).rozwidlenie(pytanie, [nazwa, fn(b)]…).wynik(wyr); b.gotowe() */
    function createBuilder() {
        /** @type {Element[]} */ const list = [];
        /** @type {Wyr | undefined} */ let res;
        const b = {
            /** @param {Krok} k */
            krok(k) { list.push(k); return b; },
            /** gotowy element (krok albo rozwidlenie), np. z withVariants @param {Element} e */
            dodaj(e) { list.push(e); return b; },
            /** @param {string} pytanie @param {...[string, (b: any) => void]} warianty */
            rozwidlenie(pytanie, ...warianty) {
                list.push({ pytanie, warianty: warianty.map(([nazwa, fn]) => { const v = createBuilder(); fn(v); return { nazwa, elementy: v.gotowe().elementy }; }) });
                return b;
            },
            /** @param {Wyr} w */
            wynik(w) { res = w; return b; },
            gotowe() { return { elementy: list, wynik: res }; },
        };
        return b;
    }

    /** dzieci węzła drzewa _core.parse w kolejności pól (a, b, argumenty…) @param {any} node @returns {any[]} */
    function childrenOf(node) {
        /** @type {any[]} */ const out = [];
        if (!node || typeof node !== 'object') return out;
        for (const v of Object.values(node)) {
            if (Array.isArray(v)) v.forEach((x) => { if (x && typeof x === 'object' && typeof x.k === 'string') out.push(x); });
            else if (v && typeof v === 'object' && typeof v.k === 'string') out.push(v);
        }
        return out;
    }
    /** @param {any} tree @param {number[]} p @returns {any} węzeł albo null */
    function nodeAt(tree, p) {
        let n = tree;
        for (const i of p) { n = Number.isInteger(i) ? childrenOf(n)[i] : null; if (!n) return null; }
        return n;
    }

    /** @param {any} e @returns {e is Rozwidlenie} */
    const isFork = (e) => !!e && Array.isArray(e.warianty);
    /** kroki widoczne przy wyborze wariantów (kolejne rozwidlenia biorą kolejne indeksy; brak = 0) @param {Element[]} elementy @param {number[]} [wybor] @returns {Krok[]} */
    function flattenVariant(elementy, wybor = []) {
        /** @type {Krok[]} */ const out = [];
        let k = 0;
        const walk = (/** @type {Element[]} */ els) => {
            for (const e of els) {
                if (isFork(e)) { const w = e.warianty[wybor[k++] || 0] || e.warianty[0]; walk(w.elementy); } else out.push(e);
            }
        };
        walk(elementy);
        return out;
    }

    const plural = (/** @type {number} */ n) => n === 2 ? 'dwa sposoby' : n === 3 ? 'trzy sposoby' : n === 4 ? 'cztery sposoby' : n + ' sposobów';
    /**
     * kilka wariantów tego samego sposobu → elementy: wspólny początek, potem rozwidlenie; warianty od najkrótszego (remis: kolejność silnika)
     * @param {{nazwa: string, kroki: {krok: Krok, key: string}[]}[]} warianty @returns {Element[]}
     */
    function withVariants(warianty) {
        const v = warianty.map((w, i) => ({ w, i })).sort((a, b) => a.w.kroki.length - b.w.kroki.length || a.i - b.i).map((x) => x.w);
        const lists = v.map((w) => w.kroki);
        if (!lists.length) return [];
        let fork = Infinity;
        for (const l of lists.slice(1)) { let k = 0; while (k < l.length && k < lists[0].length && l[k].key === lists[0][k].key) k++; fork = Math.min(fork, k); }
        if (lists.every((l) => l.length <= fork)) return lists[0].map((x) => x.krok); // [EN] jeden wariant albo same jednakowe: nie ma czego rozwidlać
        return [...lists[0].slice(0, fork).map((x) => x.krok), {
            pytanie: 'Dalej można na ' + plural(lists.length),
            warianty: v.map((w) => ({ nazwa: w.nazwa || (w.kroki[fork] || w.kroki[w.kroki.length - 1]).krok.co, elementy: w.kroki.slice(fork).map((x) => x.krok) })),
        }];
    }

    /** liczba kroków na liście przy domyślnych wariantach (rachunek pod „Pokaż, jak” się nie liczy) @param {Sposob} s */
    const visibleCount = (s) => flattenVariant(s.elementy).length;
    /** kolejność sposobów (spec 2.): polecany → najkrótszy (spośród niedodatkowych) → reszta w kolejności silnika @param {Sposob[]} sposoby @returns {Sposob[]} */
    function orderSposoby(sposoby) {
        const rec = sposoby.filter((s) => s.polecany);
        const rest = sposoby.filter((s) => !s.polecany);
        const cand = rest.filter((s) => !(/** @type {any} */ (s).dodatkowy));
        const short = cand.length ? cand.reduce((best, s) => visibleCount(s) < visibleCount(best) ? s : best) : null;
        return rec.concat(short ? [short] : [], rest.filter((s) => s !== short));
    }

    /** @param {any} w */
    const isWyr = (w) => !!w && typeof w === 'object' && ['drzewo', 'zapis', 'ce'].filter((f) => f in w).length === 1
        && ('zapis' in w ? typeof w.zapis === 'string' : 'ce' in w ? typeof w.ce === 'string' && typeof w.tekst === 'string' : !!w.drzewo && typeof w.drzewo === 'object');
    const nonEmpty = (/** @type {any} */ s) => typeof s === 'string' && s.trim() !== '';

    /**
     * @param {any} sol rozwiązanie do sprawdzenia
     * @param {{rules?: Record<string, unknown>, concepts?: Record<string, unknown>}} [o] słowniki reguł i pojęć (bez nich te dwa sprawdzenia pomijane)
     * @returns {string[]} błędy; [] = poprawne
     */
    function validateSolution(sol, o = {}) {
        /** @type {string[]} */ const err = [];
        const bad = (/** @type {string} */ where, /** @type {string} */ msg) => err.push(where + ': ' + msg);
        if (!sol || typeof sol !== 'object') return ['rozwiązanie: brak'];
        if (!isWyr(sol.zadanie)) bad('rozwiązanie', 'zadanie nie jest Wyr');
        if (!isWyr(sol.wynik)) bad('rozwiązanie', 'wynik nie jest Wyr');
        if (typeof sol.tytuł !== 'string') bad('rozwiązanie', 'brak tytułu');
        if (!Array.isArray(sol.sposoby) || !sol.sposoby.length) return err.concat('rozwiązanie: brak sposobów');
        if (sol.sposoby.filter((/** @type {any} */ s) => s && s.polecany).length > 1) bad('rozwiązanie', 'więcej niż jeden polecany sposób');
        const ids = new Set();
        sol.sposoby.forEach((/** @type {any} */ s, si) => {
            const at = 'sposób ' + (s && s.id || si);
            if (!s || !nonEmpty(s.id)) { bad(at, 'brak id'); return; }
            if (ids.has(s.id)) bad(at, 'powtórzone id'); ids.add(s.id);
            if (!nonEmpty(s.nazwa)) bad(at, 'brak nazwy');
            if (typeof s.opis !== 'string') bad(at, 'opis nie jest napisem');
            if (!RODZAJE.includes(s.rodzaj)) bad(at, 'rodzaj spoza ' + RODZAJE.join('/'));
            if (!Array.isArray(s.plan) || s.plan.length < 1 || s.plan.length > 4 || !s.plan.every(nonEmpty)) bad(at, 'plan ma mieć 1–4 etapy');
            if (!Array.isArray(s.ściąga) || !Array.isArray(s.zapis) || !s.zapis.every(isWyr)) bad(at, 'ściąga/zapis');
            const nPlan = Array.isArray(s.plan) ? s.plan.length : 0;
            elements(s.elementy, at, nPlan);
        });
        return err;

        /** @param {any} els @param {string} at @param {number} nPlan */
        function elements(els, at, nPlan) {
            if (!Array.isArray(els) || !els.length) { bad(at, 'brak elementów'); return; }
            els.forEach((e, i) => {
                const here = at + ' › ' + (i + 1);
                if (isFork(e)) {
                    if (!nonEmpty(e.pytanie)) bad(here, 'rozwidlenie bez pytania');
                    if (e.warianty.length < 2) bad(here, 'rozwidlenie ma mniej niż 2 warianty');
                    e.warianty.forEach((/** @type {any} */ w, wi) => {
                        if (!w || !nonEmpty(w.nazwa)) bad(here, 'wariant ' + wi + ' bez nazwy');
                        elements(w && w.elementy, here + ' [' + (w && w.nazwa || wi) + ']', nPlan);
                    });
                } else step(e, here, nPlan);
            });
        }
        /** @param {any} k @param {string} at @param {number} nPlan */
        function step(k, at, nPlan) {
            if (!k || typeof k !== 'object') { bad(at, 'krok nie jest obiektem'); return; }
            if (!nonEmpty(k.co)) bad(at, 'brak „co”');
            if (typeof k.dlaczego !== 'string') bad(at, '„dlaczego” nie jest napisem');
            if (!isWyr(k.po)) bad(at, '„po” nie jest Wyr');
            if (!RELACJE.includes(k.relacja)) bad(at, 'relacja spoza ' + RELACJE.join(' '));
            if (k.relacja === '=' && !isWyr(k.przed)) bad(at, '„=” bez „przed”');
            if (k.przed !== undefined && !isWyr(k.przed)) bad(at, '„przed” nie jest Wyr');
            if (!Number.isInteger(k.etap) || k.etap < 0 || k.etap >= nPlan) bad(at, 'etap poza planem');
            if (k.stwierdzenie !== true) {
                if (!nonEmpty(k.reguła)) bad(at, 'krok-przekształcenie bez reguły');
                else if (o.rules && !Object.prototype.hasOwnProperty.call(o.rules, k.reguła)) bad(at, 'reguła „' + k.reguła + '” spoza słownika');
            }
            if (o.concepts) for (const t of [k.co, k.dlaczego, k.błąd]) {
                for (const m of String(t || '').matchAll(/\[\[([^\]|]+)(?:\|[^\]]*)?\]\]/g)) {
                    if (!Object.prototype.hasOwnProperty.call(o.concepts, m[1])) bad(at, 'pojęcie „' + m[1] + '” spoza słownika');
                }
            }
            if (k.dopytaj !== undefined && !(Array.isArray(k.dopytaj) && k.dopytaj.every((/** @type {any} */ d) => d && nonEmpty(d.pytanie) && nonEmpty(d.odp)))) bad(at, 'dopytaj');
            if (k.wiązania !== undefined && !(k.wiązania && typeof k.wiązania === 'object' && Object.values(k.wiązania).every(isWyr))) bad(at, 'wiązania');
            if (k.regułaGdzie !== undefined) { // niebieski fragment reguły (kroki natywne): jedna ścieżka w drzewie „po”
                if (!nonEmpty(k.reguła)) bad(at, 'regułaGdzie bez reguły');
                else if (!Array.isArray(k.regułaGdzie) || !(k.po && 'drzewo' in k.po) || !nodeAt(k.po.drzewo, k.regułaGdzie)) bad(at, 'regułaGdzie poza drzewem');
            }
            const z = k.zmiana;
            if (z === undefined) return;
            if (!z || typeof z !== 'object') { bad(at, 'zmiana nie jest obiektem'); return; }
            if (z.gdzie !== undefined) {
                if (!Array.isArray(z.gdzie) || !z.gdzie.every((/** @type {any} */ p) => Array.isArray(p))) bad(at, 'gdzie: lista ścieżek');
                else if (z.gdzie.length && !(k.po && 'drzewo' in k.po)) bad(at, 'ścieżki gdzie tylko przy „po” z drzewem');
                else z.gdzie.forEach((/** @type {number[]} */ p) => { if (!nodeAt(k.po.drzewo, p)) bad(at, 'ścieżka [' + p.join(',') + '] poza drzewem'); });
            }
            if (z.jak !== undefined) {
                if (!Array.isArray(z.jak) || !z.jak.length) bad(at, 'jak: pusta lista podkroków');
                else z.jak.forEach((/** @type {any} */ sk, j) => step(Object.assign({}, sk, { etap: k.etap }), at + '.' + (j + 1), nPlan));
            }
        }
    }

    /** schemat nowych, opcjonalnych pól słownika reguł (spec 6.5, 9.7) @param {string} id @param {any} f @returns {string[]} */
    function validateRuleExtras(id, f) {
        /** @type {string[]} */ const err = [];
        const tpl = (/** @type {string} */ field, /** @type {any} */ t) => {
            if (!nonEmpty(t)) { err.push(id + '.' + field + ': pusty albo nie napis'); return; }
            // wiązanie to «nazwa» (klamry {…} należą do LaTeX-a: \frac{1}{n}); klamry LaTeX-a muszą się domykać
            const rest = String(t).replace(/«[A-Za-z_]\w*»/g, '');
            if (/[«»]/.test(rest)) err.push(id + '.' + field + ': zły szablon «…» w „' + t + '”');
            if (String(t).split('$').some((p, i) => i % 2 === 1 && /«/.test(p))) err.push(id + '.' + field + ': wiązanie «…» w środku $…$ (wstawia własny wzór)');
            let depth = 0;
            for (const ch of String(t)) { if (ch === '{') depth++; else if (ch === '}' && --depth < 0) break; }
            if (depth !== 0) err.push(id + '.' + field + ': niedomknięta klamra w „' + t + '”');
        };
        if (!f || typeof f !== 'object') return [id + ': wpis nie jest obiektem'];
        for (const k of ['prościej', 'kiedyWolno', 'skąd']) if (f[k] !== undefined) tpl(k, f[k]);
        if (f.pytania !== undefined) {
            if (!Array.isArray(f.pytania)) err.push(id + '.pytania: nie lista');
            else f.pytania.forEach((/** @type {any} */ p, i) => {
                if (!Array.isArray(p) || p.length < 2 || p.length > 3) { err.push(id + '.pytania[' + i + ']: nie para [pytanie, odpowiedź]'); return; }
                // trzeci element: napisy, z których jeden musi stać w kroku (pytanie o jeden przypadek reguły)
                if (p.length === 3 && !(Array.isArray(p[2]) && p[2].length && p[2].every((/** @type {any} */ s) => typeof s === 'string' && s))) err.push(id + '.pytania[' + i + '][2]: warunek to niepusta lista napisów');
                tpl('pytania[' + i + '][0]', p[0]); tpl('pytania[' + i + '][1]', p[1]);
                if (/[$«]/.test(String(p[0]))) err.push(id + '.pytania[' + i + ']: pytanie to napis na przycisku — bez wzorów $…$ i wiązań');
            });
        }
        return err;
    }

    const API = { createBuilder, withVariants, validateSolution, validateRuleExtras, childrenOf, nodeAt, flattenVariant, isFork, visibleCount, orderSposoby, RELACJE, RODZAJE };
    const g = /** @type {any} */ (typeof window !== 'undefined' ? window : globalThis);
    g.MATM0_SOLUTION = API;
    if (typeof module !== 'undefined' && module.exports) module.exports = API;
})();
