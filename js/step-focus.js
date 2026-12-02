// @ts-check
// Kroki-fragmenty (rachunek tylko na liczniku, mianowniku, pod pierwiastkiem) chowamy pod najbliższy krok z całym
// wyrażeniem — jak „Pokaż kroki” w Photomath (spec docs/superpowers/specs/2026-12-01-kroki-kontekst-design.md).
// Lista kroków zostaje płaska (SymPy, dymki, uczeń widzą wszystko): fragment dostaje `sub: true`,
// krok główny `focus: { n }`. Krok „Wstawiamy do granicy” staje się „W liczniku: …” z całością przed = po,
// a zmieniony kawałek ma stały kolor: licznik ⦃…⦄, mianownik ⦅…⦆.
(function () {
    'use strict';
    /** @typedef {{label: string, math: string, sub?: boolean, focus?: {n: number, where?: string, whole?: boolean}, linkColor?: 'formula'|'a'|'b', formula?: any}} Step */
    const MARKS = /[⟦⟧⦃⦄⦅⦆⟪⟫]/g;
    /** @param {string} s */
    const strip = (s) => s.replace(MARKS, '');

    /** cała granica z ostatniej głównej linii kroku z „lim” (bez szczegółów ↳, linii z rachunkiem 0/0 i dopisku [0/0]);
     * null, gdy ta linia kończy się liczbą @param {string} math */
    function lastWhole(math) {
        const lines = String(math).split('\n').filter((l) => !/^↳/.test(l) && l.includes('lim('));
        if (!lines.length) return null;
        const pieces = strip(lines[lines.length - 1]).replace(/ {2}\[[^\]]*\]$/, '').split(' = ');
        const last = pieces[pieces.length - 1];
        return /^lim\(/.test(last) ? last : null;
    }

    /** @param {string} s @param {number} open indeks „(” @returns {number} indeks pasującego „)” albo -1 */
    function closeOf(s, open) {
        for (let d = 0, i = open; i < s.length; i++) {
            if (s[i] === '(') d++;
            else if (s[i] === ')' && !--d) return i;
        }
        return -1;
    }

    /**
     * najmniejszy nawias, w którym a i b się różnią (reszta identyczna): zwraca a i b z tym nawiasem w kolorze
     * i miejsce (licznik / mianownik / wykładnik). null, gdy zmiana nie siedzi w jednym nawiasie.
     * @param {string} a @param {string} b
     */
    function markChange(a, b) {
        if (a === b) return null;
        let p = 0;
        while (p < a.length && a[p] === b[p]) p++;
        let s = 0;
        while (s < a.length - p && s < b.length - p && a[a.length - 1 - s] === b[b.length - 1 - s]) s++;
        let q = -1, ca = -1;
        for (let i = p - 1; i >= 0; i--) { // [EN] najbliższy „(” na lewo od zmiany, który zamyka się za nią
            if (a[i] !== '(') continue;
            const c = closeOf(a, i);
            if (c >= a.length - s) { q = i; ca = c; break; }
        }
        if (q < 0 || a.slice(0, q).endsWith('lim')) return null; // [EN] zmiana w samym „lim(n→∞)” to nie fragment
        const cb = b.length - (a.length - ca);
        if (b[cb] !== ')' || closeOf(b, q) !== cb) return null;
        const before = a.slice(0, q);
        // [EN] strona głównej kreski ułamkowej: „/” na zerowym poziomie nawiasów za „lim(…) ”
        const body = a.indexOf(') ') + 2;
        let bar = -1;
        for (let d = 0, i = body; i < a.length && bar < 0; i++) {
            if (a[i] === '(') d++; else if (a[i] === ')') d--; else if (a[i] === '/' && !d) bar = i;
        }
        const where = before.endsWith('^') ? 'wykładnik' : bar < 0 ? '' : q < bar ? 'licznik' : 'mianownik';
        const [o, c] = where === 'mianownik' ? ['⦅', '⦆'] : ['⦃', '⦄'];
        // [EN] kolor obejmuje nawias (⦃(a − b)⦄), inaczej rysunek gubi nawias: n(⦃a − b⦄) → n√a − √b (SymPy 2026-12-01);
        // cały licznik / mianownik bez nawiasu — tam grupuje kreska ułamkowa
        const bare = (q === body && ca === bar - 1) || (q === bar + 1 && ca === a.length - 1);
        const wrap = (/** @type {string} */ x, /** @type {number} */ end) => bare
            ? x.slice(0, q + 1) + o + x.slice(q + 1, end) + c + x.slice(end)
            : x.slice(0, q) + o + x.slice(q, end + 1) + c + x.slice(end + 1);
        return { a: wrap(a, ca), b: wrap(b, cb), where };
    }

    const WHERE = { licznik: 'W liczniku', mianownik: 'W mianowniku', 'wykładnik': 'W wykładniku' };
    /** cel zamiast nazwy czynności (etykieta-cel, jak w przykładach rozwiązanych) @param {string} label */
    const goal = (label) => /^Mnożymy przez sprzężenie$/.test(label) ? 'pozbywamy się różnicy pierwiastków'
        : /^Sprowadzamy do wspólnego mianownika$/.test(label) ? 'łączymy ułamki w jeden'
            : label.charAt(0).toLowerCase() + label.slice(1).replace(/ w (liczniku|mianowniku)$/, '');

    /** lewa strona pierwszej linii kroku (bez znaczników) @param {Step} s */
    const lhs = (s) => strip(String(s.math).split('\n')[0]).split(' = ')[0];
    /** @param {string} x */
    const bare = (x) => x.replace(/\s+/g, '').replace(/^\((.*)\)$/, '$1');
    /**
     * czy krok dotyczy całego wyrażenia: zaczyna się od „lim”/„→”, to Wynik, albo jego lewa strona to całe bieżące
     * wyrażenie („Wyłączam liczbę przed nawias”, „Reguła de l'Hospitala” bez „lim” z przodu)
     * @param {Step[]} L @returns {{flags: boolean[], cur: string[]}} cur = całe wyrażenie (bez „lim”) po każdym kroku
     */
    function wholeFlags(L) {
        let cur = '';
        /** @type {string[]} */ const after = [];
        /** @param {Step} s */
        const isWhole = (s) => {
            const first = strip(String(s.math).split('\n')[0]);
            const w = lastWhole(s.math);
            // [EN] krok kończący się całą granicą też jest „cały” (np. „Grupujemy w dwie różnice”: a, b, c i lim [(a − b) − (b − c)]),
            // inaczej nazwy a, b, c zostałyby schowane, a główny tok ich używa (słaby uczeń g110)
            if (s.label === 'Wynik' || /^(lim|→)/.test(first) || w) {
                if (w) cur = w.slice(w.indexOf(') ') + 2);
                return true;
            }
            if (cur && bare(lhs(s)) === bare(cur)) {
                const pieces = first.split(' = ');
                cur = pieces[pieces.length - 1];
                return true;
            }
            return false;
        };
        // [EN] kroki, które silnik sam schował (sub) pod swój krok (np. każda para w „Rozbijamy na dwie różnice”), zostają, jak są
        const flags = L.map((s, i) => { const f = s.sub || isWhole(s); after[i] = cur; return f; });
        return { flags, cur: after };
    }

    /** @param {Step[]} L */
    function groupSteps(L) {
        const W = wholeFlags(L), whole = W.flags;
        const head0 = (/lim\([^)]*\) /.exec(strip(String(L[0] && L[0].math))) || [''])[0];
        for (let i = 1; i < L.length; i++) {
            if (whole[i] || !whole[i - 1]) continue;
            let j = i;
            while (j < L.length && !whole[j]) j++;
            if (!L[j] || L[j].label === 'Wynik') { i = j; continue; } // [EN] rachunek tuż przed wynikiem zostaje na wierzchu
            for (let k = i; k <= j; k++) L[k] = Object.assign({}, L[k]); // [EN] kopie: ten sam krok bywa w kilku sposobach
            const head = L[j];
            for (let k = i; k < j; k++) L[k].sub = true;
            head.focus = { n: j - i };
            const before = lastWhole(L[i - 1].math) || (head0 && W.cur[i - 1] ? head0 + W.cur[i - 1] : null), after = lastWhole(head.math);
            if (head.label === 'Wstawiamy do granicy' && before && after) {
                const m = markChange(before, after);
                // [EN] tylko gdy zmiana siedzi w jednym nawiasie: inaczej silnik mógł liczyć granicę części sumy osobno i „przed = po” byłoby fałszem
                if (m) head.math = m.a + ' = ' + m.b;
                if (m && m.where) {
                    head.focus.where = m.where;
                    head.label = WHERE[/** @type {'licznik'} */ (m.where)] + ': ' + goal(L[i].label);
                } else if (/^(Mnożymy przez sprzężenie|Sprowadzamy do wspólnego mianownika)$/.test(L[i].label)) {
                    const gl = goal(L[i].label); // [EN] różnica to całe wyrażenie: sam cel, bez „w liczniku”
                    head.label = gl.charAt(0).toUpperCase() + gl.slice(1);
                }
            }
            // [EN] krok „Pokaż, jak” z jednoczesnym ⟪…⟫/↳ na wierzchu (np. Wyłączamy n³ przed nawias):
            // przenosimy linie ↳ jako ostatni podkrok, żeby na wierzchu był jeden czysty poziom rozwijania (spec 2026-12-01-kroki-klikalne-calosc)
            if (String(head.math).includes('⟪')) {
                const lines = String(head.math).split('\n');
                const main = lines.filter((l) => !/^↳\d+ /.test(l)).map((l) => l.replace(/[⟪⟫]/g, ''));
                const det = lines.filter((l) => /^↳\d+ /.test(l)).map((l) => l.replace(/^↳\d+ /, ''));
                if (det.length) {
                    head.math = main.join('\n');
                    const subStep = /** @type {Step} */ ({ label: 'Wyłączamy potęgę z każdego wyrazu', math: det.join('\n'), sub: true });
                    if (head.formula) subStep.formula = head.formula;
                    L.splice(j, 0, subStep);
                    whole.splice(j, 0, false);
                    W.cur.splice(j, 0, W.cur[j - 1] || '');
                    j++;
                    head.focus.n++;
                }
            }
            if (!/[⦃⦅⟦]/.test(head.math)) head.focus.whole = true; // [EN] zmieniła się całość: cały wyraz po lim jest kolorowy i klikalny
            i = j;
        }
    }

    /** kolorowe podwyrażenia w pierwszej linii kroku (ściśle część jednej strony „=”, nie cała strona równania) @param {string} math */
    function markedSubSpans(math) {
        const first = String(math).split('\n')[0];
        const sides = strip(first).split(' = ').map(bare);
        /** @type {{kind: 'formula'|'a'|'b', text: string}[]} */ const out = [];
        /** @type {[string, 'formula'|'a'|'b'][]} */ const marks = [['⟦', 'formula'], ['⦃', 'a'], ['⦅', 'b']];
        for (const [open, kind] of marks) {
            let idx = 0;
            while ((idx = first.indexOf(open, idx)) >= 0) {
                let d = 0, j = idx;
                for (; j < first.length; j++) {
                    if ('([⟦⟨⦃⦅⟪'.includes(first[j])) d++;
                    else if (')]⟧⟩⦄⦆⟫'.includes(first[j]) && --d === 0) break;
                }
                if (j < first.length) {
                    const text = first.slice(idx + 1, j);
                    if (!sides.includes(bare(text))) out.push({ kind, text });
                }
                idx = j + 1;
            }
        }
        return out;
    }

    /**
     * ciągłość koloru: gdy krok liczy dalej podwyrażenie zaznaczone kolorem w poprzednim kroku
     * (np. niebieski licznik ze sprzężenia → redukcja wyrazów podobnych), dostaje ten sam kolor (bez fałszywego dymku).
     * @param {Step[]} L
     */
    function linkColors(L) {
        /** @type {'formula'|'a'|'b'|null} */ let prevLink = null;
        for (let i = 1; i < L.length; i++) {
            const a = L[i - 1], b = L[i];
            const firstB = String(b.math).split('\n')[0];
            if (/[⟦⦃⦅]/.test(firstB) || b.label === 'Sprawdzenie' || b.label === 'Wynik' || b.label === 'Odpowiedź' || firstB.includes(':  ')) {
                prevLink = null; continue;
            }
            const lhsB = strip(firstB).split(' = ')[0];
            const nl = bare(lhsB);
            if (nl.length < 2 || /^lim\(/.test(lhsB)) { prevLink = null; continue; }
            /** @type {'formula'|'a'|'b'|null} */ let kind = null;
            for (const sp of markedSubSpans(a.math)) {
                if (bare(sp.text) === nl) { kind = sp.kind; break; }
            }
            if (!kind && prevLink) {
                const rhsA = strip(String(a.math).split('\n')[0]).split(' = ').pop() || '';
                if (bare(rhsA) === nl) kind = prevLink;
            }
            prevLink = kind;
            if (kind) L[i] = Object.assign({}, b, { linkColor: kind });
        }
    }

    /** @param {{explain?: {title?: string, steps: Step[], methods?: {steps: Step[]}[]}} | null | undefined} res */
    function groupFocus(res) {
        const ex = res && res.explain;
        if (!ex || !ex.steps) return;
        const isLimit = /^Granica/.test(ex.title || ''); // [EN] najpierw granice dla „Pokaż, jak”; ciągłość koloru działa wszędzie
        const seen = new Set();
        (ex.methods || []).map((m) => m.steps).concat([ex.steps]).forEach((L) => {
            if (seen.has(L) || L.some((s) => s.sub || s.focus || s.linkColor)) return; // [EN] ta sama tablica w kilku sposobach / drugi przebieg
            seen.add(L);
            if (isLimit) groupSteps(L);
            linkColors(L);
        });
    }

    const API = { groupFocus: groupFocus, markChange: markChange, lastWhole: lastWhole, wholeFlags: wholeFlags, linkColors: linkColors };
    const g = /** @type {any} */ (typeof window !== 'undefined' ? window : globalThis);
    g.MATM0_FOCUS = API;
    if (typeof module !== 'undefined' && module.exports) module.exports = API;
})();
