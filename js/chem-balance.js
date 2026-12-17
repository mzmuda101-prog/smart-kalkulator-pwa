// @ts-check
(function () {
    'use strict';
    // Bilansowanie reakcji (etap chemii K1): macierz składu (pierwiastki + ładunek), jej przestrzeń zerowa na dokładnych
    // ułamkach (BigInt). Thorne, Chem. Educator 15 (2010), arXiv:1110.4321. Wymiar 1 = jedno zbilansowanie, 0 = nie da się,
    // więcej = kilka niezależnych reakcji (wtedy nie zgadujemy). Zbiór kontrolny: test/fixtures/chem-reactions.json (SymPy).

    const g = /** @type {any} */ (typeof window !== 'undefined' ? window : typeof self !== 'undefined' ? self : globalThis);
    const C = () => g.MATM0_CHEM || require('./chem-parse.js');
    const RX = () => g.MATM0_CHEM_REDOX || (typeof module !== 'undefined' && module.exports ? require('./chem-redox.js') : null);

    /** @typedef {[bigint, bigint]} Q ułamek [licznik, mianownik > 0], zawsze skrócony */
    /** @param {bigint} a @param {bigint} b */
    function gcd(a, b) { a = a < 0n ? -a : a; b = b < 0n ? -b : b; while (b) [a, b] = [b, a % b]; return a; }
    /** @param {bigint} n @param {bigint} [d] @returns {Q} */
    function q(n, d = 1n) { if (d < 0n) { n = -n; d = -d; } const k = gcd(n, d) || 1n; return [n / k, d / k]; }
    /** @param {Q} a @param {Q} b */ const add = (a, b) => q(a[0] * b[1] + b[0] * a[1], a[1] * b[1]);
    /** @param {Q} a @param {Q} b */ const sub = (a, b) => q(a[0] * b[1] - b[0] * a[1], a[1] * b[1]);
    /** @param {Q} a @param {Q} b */ const mul = (a, b) => q(a[0] * b[0], a[1] * b[1]);
    /** @param {Q} a @param {Q} b */ const div = (a, b) => q(a[0] * b[1], a[1] * b[0]);
    /** napis ułamka: „13/2”, „3” @param {Q} a */ const qText = (a) => a[1] === 1n ? String(a[0]) : a[0] + '/' + a[1];
    /** najmniejsze liczby całkowite o tych samych proporcjach @param {Q[]} v @returns {bigint[]} */
    function toInts(v) {
        const l = v.reduce((m, x) => m / gcd(m, x[1]) * x[1], 1n);
        const ints = v.map((x) => x[0] * (l / x[1]));
        const k = ints.reduce((m, x) => gcd(m, x), 0n) || 1n;
        return ints.map((x) => x / k);
    }

    /** przestrzeń zerowa macierzy (wiersze BigInt) przez postać schodkową zredukowaną @param {bigint[][]} M @param {number} ncols @returns {Q[][]} */
    function nullspace(M, ncols) {
        const A = M.map((row) => row.map((v) => q(v)));
        /** @type {number[]} */ const piv = [];
        let r = 0;
        for (let c = 0; c < ncols && r < A.length; c++) {
            let p = r;
            while (p < A.length && A[p][c][0] === 0n) p++;
            if (p === A.length) continue;
            [A[r], A[p]] = [A[p], A[r]];
            const inv = A[r][c];
            A[r] = A[r].map((x) => div(x, inv));
            for (let i = 0; i < A.length; i++) {
                if (i === r || A[i][c][0] === 0n) continue;
                const f = A[i][c];
                A[i] = A[i].map((x, j) => sub(x, mul(f, A[r][j])));
            }
            piv.push(c);
            r++;
        }
        const free = [];
        for (let c = 0; c < ncols; c++) if (!piv.includes(c)) free.push(c);
        return free.map((f) => {
            /** @type {Q[]} */ const v = Array.from({ length: ncols }, () => q(0n));
            v[f] = q(1n);
            piv.forEach((pc, i) => { v[pc] = q(-A[i][f][0], A[i][f][1]); });
            return v;
        });
    }

    /** pierwiastki w kolejności pojawiania się @param {any} r */
    function elementsOf(r) {
        /** @type {string[]} */ const out = [];
        C().allTerms(r).forEach((/** @type {any} */ t) => Object.keys(t.atoms).forEach((s) => { if (!out.includes(s)) out.push(s); }));
        return out;
    }

    /** wiersze macierzy: pierwiastek po pierwiastku, na końcu ładunek (gdy jest); produkty z minusem @param {any} r */
    function matrix(r) {
        const ts = C().allTerms(r), nL = r.left.length;
        const sign = (/** @type {number} */ j) => (j < nL ? 1n : -1n);
        const rows = elementsOf(r).map((el) => ts.map((/** @type {any} */ t, /** @type {number} */ j) => BigInt(t.atoms[el] || 0) * sign(j)));
        if (ts.some((/** @type {any} */ t) => t.charge)) rows.push(ts.map((/** @type {any} */ t, /** @type {number} */ j) => BigInt(t.charge) * sign(j)));
        return rows;
    }

    /**
     * @param {any} r reakcja z chem-parse
     * @returns {{kind: 'ok', coefs: bigint[]} | {kind: 'none', element?: string, side?: 'left'|'right', charge?: boolean}
     *   | {kind: 'many', basis: bigint[][]} | {kind: 'side', idx: number[], coefs: bigint[]}}
     */
    function balance(r) {
        const ts = C().allTerms(r);
        const basis = nullspace(matrix(r), ts.length);
        if (basis.length > 1) return { kind: 'many', basis: basis.map(toInts) };
        if (!basis.length) {
            for (const el of elementsOf(r)) { // najczęstsza przyczyna: pierwiastek tylko po jednej stronie (literówka we wzorze)
                const L = r.left.some((/** @type {any} */ t) => t.atoms[el]), R = r.right.some((/** @type {any} */ t) => t.atoms[el]);
                if (L !== R) return { kind: 'none', element: el, side: L ? 'left' : 'right' };
            }
            const without = nullspace(matrix(r).slice(0, elementsOf(r).length), ts.length);
            return without.length ? { kind: 'none', charge: true } : { kind: 'none' };
        }
        let v = toInts(basis[0]);
        const pos = v.filter((x) => x > 0n).length, neg = v.filter((x) => x < 0n).length;
        if (neg > pos || (neg === pos && v[0] < 0n)) v = v.map((x) => -x);
        const bad = v.map((x, i) => (x > 0n ? -1 : i)).filter((i) => i >= 0);
        return bad.length ? { kind: 'side', idx: bad, coefs: v } : { kind: 'ok', coefs: v };
    }

    /** liczba atomów każdego pierwiastka i ładunek po obu stronach — sprawdzenie i strażnik testów @param {any} r @param {(bigint|number|Q)[]} coefs */
    function counts(r, coefs) {
        const ts = C().allTerms(r), nL = r.left.length;
        const k = (/** @type {number} */ i) => { const c = coefs[i]; return Array.isArray(c) ? c : q(BigInt(c)); };
        /** @type {Record<string, [Q, Q]>} */ const out = {};
        for (const el of elementsOf(r).concat(ts.some((/** @type {any} */ t) => t.charge) ? ['ładunek'] : [])) {
            /** @type {[Q, Q]} */ const lr = [q(0n), q(0n)];
            ts.forEach((/** @type {any} */ t, /** @type {number} */ i) => {
                const n = el === 'ładunek' ? t.charge : t.atoms[el] || 0;
                if (n) lr[i < nL ? 0 : 1] = add(lr[i < nL ? 0 : 1], mul(k(i), q(BigInt(n))));
            });
            out[el] = lr;
        }
        return out;
    }
    /** @param {any} r @param {(bigint|number|Q)[]} coefs */
    const isBalanced = (r, coefs) => Object.values(counts(r, coefs)).every(([L, R]) => L[0] === R[0] && L[1] === R[1]);

    /**
     * wpis kalkulatora → wynik (ten sam kształt co MATM0_PARSER.evaluate); null = to nie reakcja.
     * Nie da się / kilka reakcji / zła strona: komunikat zamiast zgadywania (spec 2026-12-13-chemia-reakcje).
     * @param {string} raw @returns {any}
     */
    function evaluate(raw) {
        const P = C(), r = P.parseReaction(raw);
        // „… -> CO2+” w trakcie pisania: „+” na końcu to na razie ładunek. Podpowiedź mówi, jak to czytamy i jak zrobić plus;
        // przy błędzie zamiast „nie da się zbilansować”, przy wyniku obok niego (… + H2O+ bilansuje się jako 4H₂O⁺)
        const tail = P.chargeTail(raw), tailHint = tail ? tail.ion + ' to jon. Plus: spacja przed +' : null;
        const fail = (/** @type {string} */ msg) => (tailHint ? { value: null, unit: null, text: null, kind: 'chem', chemHint: tailHint }
            : { value: null, unit: null, text: msg, kind: 'chem', error: 'chem' });
        if (!r) {
            const why = P.whyNot(raw);
            if (why) return fail(why);
            // reakcja w trakcie pisania („-> ”, „-> CO2 +”): spokojna podpowiedź jak przy niedokończonym wzorze, nie „nie rozumiem”
            const part = P.drawCe(raw);
            return part ? { value: null, unit: null, text: null, kind: 'chem', chemHint: / (?:->|<=>)$/.test(part) ? 'Wpisz produkty reakcji' : 'Wpisz następny wzór' } : null;
        }
        const key = (/** @type {any} */ t) => t.formula + '^' + t.charge;
        for (const side of [r.left, r.right]) {
            const dup = side.find((/** @type {any} */ t, /** @type {number} */ i) => side.findIndex((/** @type {any} */ x) => key(x) === key(t)) !== i);
            if (dup) return fail(P.speciesText(dup) + ' jest dwa razy po tej samej stronie: wpisz raz');
        }
        const L = r.left.map(key).sort().join(), R = r.right.map(key).sort().join();
        if (L === R) return fail('Po obu stronach są te same substancje: to nie jest reakcja');
        const b = balance(r), all = P.allTerms(r);
        if (b.kind !== 'ok') {
            const rxMod = RX();
            const res = rxMod ? rxMod.resolve(r) : null;
            if (res && res.kind === 'ok') {
                const added = (res.addedLeft || []).concat(res.addedRight || []).map((/** @type {any} */ t) => P.speciesText(t));
                const extraHint = tailHint || (added.length
                    ? 'Dopisano ' + added.join(' i ') + (res.medium ? ' (środowisko ' + rxMod.mediumLabel(res.medium) + ')' : '')
                    : res.many ? 'Z bilansu elektronowego (układ ma więcej rozwiązań)' : null);
                return { value: null, unit: null, kind: 'chem', text: P.reactionText(res.r, res.coefs), explain: { title: 'Reakcja', steps: [], chem: true }, chemHint: extraHint };
            }
            if (res && res.kind === 'need-medium') {
                return tailHint ? fail('') : { value: null, unit: null, text: 'Podaj środowisko', kind: 'chem', error: 'chem', chemEnvPrompt: true };
            }
        }
        if (b.kind === 'none') {
            if (b.element) return fail('Nie da się zbilansować: ' + b.element + ' jest tylko po ' + (b.side === 'left' ? 'lewej' : 'prawej') + ' stronie');
            return fail(b.charge ? 'Nie da się zbilansować: ładunek się nie zgadza' : 'Nie da się zbilansować');
        }
        if (b.kind === 'many') return fail('To ' + b.basis.length + (b.basis.length < 5 ? ' niezależne reakcje' : ' niezależnych reakcji') + ' naraz: współczynniki nie są jednoznaczne');
        if (b.kind === 'side') {
            const zero = b.idx.filter((i) => b.coefs[i] === 0n);
            return fail(zero.length ? P.speciesText(all[zero[0]]) + ' nie bierze udziału w tej reakcji' : P.speciesText(all[b.idx[0]]) + ' powinno stać po drugiej stronie strzałki');
        }
        return { value: null, unit: null, kind: 'chem', text: P.reactionText(r, b.coefs), explain: { title: 'Reakcja', steps: [], chem: true }, chemHint: tailHint };
    }

    const API = { evaluate, balance, counts, isBalanced, matrix, nullspace, elementsOf, Q: { q, add, sub, mul, div, gcd, toInts, qText } };
    g.MATM0_CHEM_BALANCE = API;
    if (typeof module !== 'undefined' && module.exports) module.exports = API;
})();
