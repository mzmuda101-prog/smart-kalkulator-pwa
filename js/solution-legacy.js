// @ts-check
(function () {
    'use strict';
    // Adapter starych kroków → model rozwiązania (spec 2026-12-05-przebudowa-krokow, części 6.4 i 9).
    // JEDYNE miejsce, które czyta stare pola kroków (sub, focus, variant, formula, horner…). Zapis kroku (math ze znacznikami
    // ⟦⦃⟪↳) przechodzi bez zmian jako Wyr { zapis } i rysuje go expr-to-latex. Kurczy się z każdym przeniesionym działem,
    // znika w E6. Parytet ze starym widokiem pilnuje test/solution-legacy.js.

    /** rodzaj i „polecany” starych sposobów, klucz „tytuł|nazwa” (spec 9.2); nieznany = inne, `extra` bez wpisu = studia */
    /** @type {Record<string, {rodzaj: string, polecany?: boolean}>} */
    const METHOD_KINDS = {
        'Granica|Dorabianie jedynki': { rodzaj: 'studia', polecany: true },
        'Całka|Dwa razy przez części': { rodzaj: 'studia', polecany: true }, // [EN] C2: tak uczą na ćwiczeniach; wzór to skrót
        'Całka|Gotowy wzór': { rodzaj: 'studia' },
        'Granica|Najwyższa potęga': { rodzaj: 'studia', polecany: true },
        'Granica|Sprzężenie': { rodzaj: 'studia', polecany: true },
        'Granica|Rozkład na czynniki': { rodzaj: 'szkoła', polecany: true },
        'Granica|Różnica sześcianów': { rodzaj: 'szkoła', polecany: true },
        'Granica|Różnica czwartych potęg': { rodzaj: 'szkoła', polecany: true },
        'Granica|Wzór skrócony': { rodzaj: 'studia' },
        "Granica|de l'Hospital": { rodzaj: 'studia' },
        'Granica|Dwie granice z e': { rodzaj: 'studia' },
        'Granica|Znana granica': { rodzaj: 'studia' },
        'Równanie|Delta': { rodzaj: 'szkoła', polecany: true },
        'Równanie|Suma i iloczyn': { rodzaj: 'szkoła' },
        'Równanie|Rozkład na czynniki': { rodzaj: 'szkoła' },
        'Układ równań|Podstawianie': { rodzaj: 'szkoła' },
        'Układ równań|Przeciwne współczynniki': { rodzaj: 'szkoła' },
        'Układ równań|Wyznaczniki': { rodzaj: 'studia' },
        'Rozkład na czynniki|Suma i iloczyn': { rodzaj: 'szkoła' },
        'Rozkład na czynniki|Delta': { rodzaj: 'szkoła' },
        'Rozkład na czynniki|Wzór od razu': { rodzaj: 'szkoła' },
        'Rozkład na czynniki|Najpierw liczba przed nawias': { rodzaj: 'szkoła' },
    };

    /** @param {string} s */
    const slug = (s) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/ł/g, 'l').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'sposob';
    const plural = (/** @type {number} */ n) => n === 2 ? 'dwa sposoby' : n === 3 ? 'trzy sposoby' : n === 4 ? 'cztery sposoby' : n + ' sposobów';

    /** stary krok → Krok (bez podkroków) @param {any} s @param {string} why */
    function toKrok(s, why) {
        const { label, math, formula, sub, ...rest } = s;
        if (formula && formula.here) rest.here = formula.here;
        /** @type {any} */
        const k = { etap: 0, co: label, po: { zapis: String(math) }, relacja: ':', dlaczego: why };
        if (formula && formula.id) k.reguła = formula.id; else k.stwierdzenie = true;
        if (Object.keys(rest).length) k.dawne = rest; // horner, trig, parabola, snake, focus, final… — czyta tylko renderer przejściowy
        return k;
    }

    /** kroki starej metody → [{krok, key}]; podkroki (sub) tuż przed krokiem focus idą do zmiana.jak @param {any[]} steps @param {string} title */
    function toItems(steps, title) {
        const W = /** @type {any} */ (typeof window !== 'undefined' ? window : globalThis).MATM0_WHY;
        const why = (/** @type {any} */ s, /** @type {number} */ i) => (W && W.whyFor ? W.whyFor(s, title, { steps }, i) : '') || '';
        /** @type {{krok: any, key: string}[]} */ const out = [];
        /** @type {{s: any, i: number}[]} */ let pend = [];
        const flush = () => { pend.forEach((p) => out.push({ krok: toKrok(p.s, why(p.s, p.i)), key: JSON.stringify(p.s) })); pend = []; };
        steps.forEach((s, i) => {
            if (s.sub) { pend.push({ s, i }); return; }
            const k = toKrok(s, why(s, i));
            if (s.focus && pend.length) {
                k.zmiana = { jak: pend.map((p) => toKrok(p.s, why(p.s, p.i))) };
                if (s.focus.whole) k.zmiana.cała = true;
                out.push({ krok: k, key: JSON.stringify(pend.map((p) => p.s).concat([s])) });
                pend = [];
                return;
            }
            flush();
            out.push({ krok: k, key: JSON.stringify(s) });
        });
        flush();
        return out;
    }

    /**
     * @param {any} explain stare rozwiązanie z silnika ({title, steps, methods?})
     * @param {{zadanie: string, wynik?: string, przybliżenie?: number|null}} o zapis zadania i wyniku (wynik domyślnie = zapis ostatniego kroku), wartość liczbowa wyniku
     * @returns {any} Rozwiązanie (js/solution-model.js)
     */
    function legacyToSolution(explain, o) {
        const title = String(explain.title || '');
        /** @type {any[]} */
        // wynik policzył sam nowy silnik (math-limits runNative): starych sposobów nie ma, wszystkie dokłada mergeNative
        const methods = explain.natywne ? [] : explain.methods && explain.methods.length ? explain.methods : [{ steps: explain.steps }];
        /** @type {any[][]} */ const groups = [];
        methods.forEach((m) => { const g = groups.find((x) => x[0].label === m.label); if (g) g.push(m); else groups.push([m]); });
        const ids = new Set();
        const sposoby = groups.map((g) => {
            const nazwa = String(g[0].label || title || 'Rozwiązanie');
            let id = slug(nazwa);
            while (ids.has(id)) id += '-2';
            ids.add(id);
            const kind = METHOD_KINDS[title + '|' + nazwa] || { rodzaj: g[0].extra ? 'studia' : 'inne' };
            // warianty od najkrótszego (widoczne kroki; remis → kolejność silnika) — domyślny wariant 0 to najkrótsza droga
            const byLen = g.map((m) => ({ m, l: toItems(m.steps, title) })).map((x, i) => Object.assign(x, { i }))
                .sort((a, b) => a.l.length - b.l.length || a.i - b.i);
            g = byLen.map((x) => x.m);
            const lists = byLen.map((x) => x.l);
            let elementy;
            if (lists.length === 1) elementy = lists[0].map((x) => x.krok);
            else {
                // wspólny początek wszystkich wariantów, dalej rozwidlenie (spłaszczony wariant i = stara metoda i)
                let fork = Infinity;
                for (const l of lists.slice(1)) { let k = 0; while (k < l.length && k < lists[0].length && l[k].key === lists[0][k].key) k++; fork = Math.min(fork, k); }
                elementy = lists[0].slice(0, fork).map((x) => x.krok).concat([{
                    pytanie: 'Dalej można na ' + plural(lists.length),
                    warianty: lists.map((l, i) => ({ nazwa: String(g[i].variant || (l[fork] || l[l.length - 1]).krok.co), elementy: l.slice(fork).map((x) => x.krok) })),
                }]);
            }
            /** @type {any} */
            const sp = { id, nazwa, opis: '', rodzaj: kind.rodzaj, plan: ['Kroki'], elementy, ściąga: [], zapis: [] };
            if (kind.polecany) sp.polecany = true;
            if (g[0].extra) sp.dodatkowy = true; // sposób dodatkowy (np. wyznaczniki) nigdy nie jest „najkrótszym” domyślnym
            return sp;
        });
        // najwyżej jeden polecany: przy dwóch (różnica sześcianów + rozkład Hornerem) zostaje pierwszy w kolejności silnika
        sposoby.filter((s) => s.polecany).slice(1).forEach((s) => { delete s.polecany; });
        const last = explain.steps && explain.steps.length ? explain.steps[explain.steps.length - 1]
            : methods[0].steps[methods[0].steps.length - 1];
        /** @type {any} */
        const sol = {
            zadanie: { zapis: String(o.zadanie) },
            wynik: { zapis: o.wynik != null ? String(o.wynik) : String(last ? last.math : '') },
            tytuł: title,
            sposoby,
        };
        if (typeof o.przybliżenie === 'number' && !isNaN(o.przybliżenie)) sol.przybliżenie = o.przybliżenie;
        return sol;
    }

    const API = { legacyToSolution, METHOD_KINDS };
    const g = /** @type {any} */ (typeof window !== 'undefined' ? window : globalThis);
    g.MATM0_LEGACY = API;
    if (typeof module !== 'undefined' && module.exports) module.exports = API;
})();
