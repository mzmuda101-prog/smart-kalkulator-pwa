// @ts-check
// Kroki-fragmenty (rachunek tylko na liczniku, mianowniku, pod pierwiastkiem) chowamy pod najbliższy krok z całym
// wyrażeniem — jak „Pokaż kroki” w Photomath (spec docs/superpowers/specs/2026-12-01-kroki-kontekst-design.md).
// Lista kroków zostaje płaska (SymPy, dymki, uczeń widzą wszystko): fragment dostaje `sub: true`,
// krok główny `focus: { n }`. Krok „Wstawiamy do granicy” staje się „W liczniku: …” z całością przed = po,
// a zmieniony kawałek ma stały kolor: licznik ⦃…⦄, mianownik ⦅…⦆.
(function () {
    'use strict';
    /** @typedef {{label: string, math: string, sub?: boolean, focus?: {n: number, where?: string, whole?: boolean}, linkColor?: 'formula'|'a'|'b', formula?: any}} Step */
    const MARKS = /[⟦⟧⦃⦄⦅⦆⦇⦈⟪⟫]/g;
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
                    if ('([⟦⟨⦃⦅⦇⟪'.includes(first[j])) d++;
                    else if (')]⟧⟩⦄⦆⦈⟫'.includes(first[j]) && --d === 0) break;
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

    // [EN] krok, który tylko porządkuje wynik poprzedniego (redukcja wyrazów, wymnażanie, wciąganie liczby), dokleja się do niego:
    // poprzedni kończy się od razu prostym wynikiem ⟪…⟫, a rachunek porządkowania jest pod nim do rozwinięcia
    // (zrzut Mateusza 2026-12-02: 4n² − 20n³ pojawiało się w kroku głównym, a liczyło dopiero dwa kroki niżej)
    const TIDY = /^(Redukujemy wyrazy podobne w (liczniku|mianowniku)|Wymnażamy licznik|Łączymy wyrazy podobne w liczniku|Wciągam liczbę do nawias(u|ów)( w (liczniku|mianowniku))?)$/;
    /** bez znaczników dymku i szczegółów; kolory par zostają (widać, który iloczyn jest który) @param {string} x */
    const plainRow = (x) => x.replace(/[⟦⟧⟪⟫]/g, '');
    /** czy krok ma główną linię z całą granicą (wtedy sam utrzymuje kontekst i nie zwijamy go w poprzedni) @param {Step} st */
    const hasWholeLine = (st) => String(st.math).split('\n').some((l) => !/^↳/.test(l) && /^(lim\(|→)/.test(strip(l)));
    /**
     * gdy prawa strona kroku ma parę kolorów ⦃A⦄ ± ⦅B⦆ (wspólny mianownik), a ostatni krok ciągu łączy oba te kolory
     * tym samym znakiem, zwraca dokładny zakres [from, to] całego wyrażenia A ± B w strip(rawR)
     * @param {string} rawR @param {string} lastFirst @returns {[number, number] | null}
     */
    function pairRange(rawR, lastFirst) {
        const mA = rawR.match(/⦃[^⦃⦄]*⦄/g), mB = rawR.match(/⦅[^⦅⦆]*⦆/g);
        const lA = lastFirst.match(/⦃[^⦃⦄]*⦄/g), lB = lastFirst.match(/⦅[^⦅⦆]*⦆/g);
        if (!mA || mA.length !== 1 || !mB || mB.length !== 1 || !lA || lA.length !== 1 || !lB || lB.length !== 1) return null;
        const pA = rawR.indexOf(mA[0]), pB = rawR.indexOf(mB[0]);
        const s1 = Math.min(pA, pB), e1 = pA < pB ? pA + mA[0].length : pB + mB[0].length;
        const s2 = Math.max(pA, pB), e2 = pA < pB ? pB + mB[0].length : pA + mA[0].length;
        const opR = strip(rawR.slice(e1, s2));
        if (opR !== ' + ' && opR !== ' − ') return null;
        const qA = lastFirst.indexOf(lA[0]), qB = lastFirst.indexOf(lB[0]);
        const le1 = qA < qB ? qA + lA[0].length : qB + lB[0].length, ls2 = Math.max(qA, qB);
        if (strip(lastFirst.slice(le1, ls2)) !== opR) return null;
        return [strip(rawR.slice(0, s1)).length, strip(rawR.slice(0, e2)).length];
    }
    /** @param {Step[]} L */
    function foldTidy(L) {
        for (let i = 1; i < L.length; i++) {
            const a = L[i - 1], sub = !!a.sub;
            if (!TIDY.test(L[i].label) || !!L[i].sub !== sub || hasWholeLine(L[i])) continue;
            let j = i;
            while (j < L.length && TIDY.test(L[j].label) && !!L[j].sub === sub && !hasWholeLine(L[j])) j++;
            const run = L.slice(i, j);
            const al = String(a.math).split('\n');
            let m = -1;
            for (let k = al.length - 1; k >= 0; k--) if (!/^↳/.test(al[k])) { m = k; break; }
            if (m < 0) continue;
            const ap = al[m].split(' = ');
            if (ap.length < 2) continue;
            const rawR = ap[ap.length - 1], R = strip(rawR);
            const lastRaw = String(run[run.length - 1].math).split('\n').filter((l) => !/^↳/.test(l));
            /** @type {string[]} */ const lastJoined = [];
            lastRaw.forEach((l) => { if (/^= /.test(l) && lastJoined.length) lastJoined[lastJoined.length - 1] += ' ' + l; else lastJoined.push(l); });
            const lastMain = lastJoined[lastJoined.length - 1] || '';
            const lastParts = strip(lastMain).split(' = ');
            const Y = lastParts.length >= 2 ? lastParts[lastParts.length - 1] : '';
            if (!Y) continue;
            let range = pairRange(rawR, (lastJoined[0] || '').split(' = ')[0]);
            if (!range && run.length === 1) {
                const X = lastParts[0], at = R.indexOf(X);
                if (at >= 0 && R.indexOf(X, at + 1) < 0) {
                    const before = at > 0 ? R[at - 1] : '', after = at + X.length < R.length ? R[at + X.length] : '';
                    if ((!before && !after) || (before === '(' && after === ')')) range = [at, at + X.length];
                }
            }
            if (!range) continue;
            const [from, to] = range;
            /** @type {string[]} */ const rows = [];
            run.forEach((st) => String(st.math).split('\n').forEach((l) => {
                const t = plainRow(l.replace(/^↳\d+ /, ''));
                if (/^= /.test(t) && rows.length) rows[rows.length - 1] += ' ' + t; else rows.push(t);
            }));
            const n = (String(a.math).match(/⟪/g) || []).length + 1;
            al[m] = al[m] + ' = ' + R.slice(0, from) + '⟪' + Y + '⟫' + R.slice(to);
            const keep = al.filter((l) => /^↳/.test(l)), main = al.filter((l) => !/^↳/.test(l));
            L[i - 1] = Object.assign({}, a, { math: main.concat(keep, rows.map((r) => '↳' + n + ' ' + r)).join('\n') }); // [EN] kopia: krok bywa w kilku sposobach
            const cut = j - i;
            L.splice(i, cut);
            if (sub) {
                let p = i;
                while (p < L.length && L[p].sub) p++;
                if (L[p] && L[p].focus) L[p] = Object.assign({}, L[p], { focus: Object.assign({}, L[p].focus, { n: L[p].focus.n - cut }) });
            }
            i--;
        }
    }

    /** @type {WeakSet<Step[]>} */
    const processed = new WeakSet();

    /** @param {{explain?: {title?: string, steps: Step[], methods?: {steps: Step[]}[]}} | null | undefined} res */
    function groupFocus(res) {
        const ex = res && res.explain;
        if (!ex || !ex.steps) return;
        const isLimit = /^Granica/.test(ex.title || ''); // [EN] najpierw granice dla „Pokaż, jak”; ciągłość koloru działa wszędzie
        const seen = new Set();
        (ex.methods || []).map((m) => m.steps).concat([ex.steps]).forEach((L) => {
            if (seen.has(L) || processed.has(L)) return; // [EN] ta sama tablica w kilku sposobach / drugi przebieg
            seen.add(L);
            processed.add(L);
            foldTidy(L);
            if (isLimit) groupSteps(L);
            linkColors(L);
        });
    }

    const API = { groupFocus: groupFocus, markChange: markChange, lastWhole: lastWhole, wholeFlags: wholeFlags, linkColors: linkColors };
    const g = /** @type {any} */ (typeof window !== 'undefined' ? window : globalThis);
    g.MATM0_FOCUS = API;
    if (typeof module !== 'undefined' && module.exports) module.exports = API;
})();
