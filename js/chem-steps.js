// @ts-check
(function () {
    'use strict';
    // Kroki bilansowania (etap chemii K1, plan docs/superpowers/plans/2026-12-13-chemia-k1.md). Dwa sposoby-wtyczki
    // w rejestrze js/solve-methods.js: „Po kolei” (szkoła: pierwiastek po pierwiastku) i „Algebraicznie” (studia: układ równań).
    // Kroki liczą współczynniki same, na ułamkach; wynik musi być tym z chem-balance (inaczej sposób się nie pokazuje).
    // Stan reakcji w kroku to Wyr {ce, tekst}: ⟦…⟧ = współczynnik, którego dotyczy reguła (kolor + dymek).

    const g = /** @type {any} */ (typeof window !== 'undefined' ? window : globalThis);
    const C = () => g.MATM0_CHEM || require('./chem-parse.js');
    const B = () => g.MATM0_CHEM_BALANCE || require('./chem-balance.js');
    const EL = () => g.MATM0_CHEM_ELEMENTS || require('./chem-elements.js');
    const REG = () => g.MATM0_METHODS || require('./solve-methods.js');

    /** @typedef {[bigint, bigint]} Q */
    const Qm = () => B().Q;
    const CHARGE = 'ładunek';
    const LETTERS = 'abcdfghkmnpqrstuvwxyz'.split(''); // bez e (elektron) oraz i, j, l, o (mylą się z cyframi)

    /** @param {Q} x */ const qTex = (x) => (x[1] === 1n ? String(x[0]) : (x[0] < 0n ? '-' : '') + '\\frac{' + (x[0] < 0n ? -x[0] : x[0]) + '}{' + x[1] + '}');
    /** @param {Q} x */ const qTxt = (x) => Qm().qText(x);
    /** @param {Q} x */ const isOne = (x) => x[0] === 1n && x[1] === 1n;
    /** liczba atomów z odmianą: 1 atom, 3 atomy, 5 atomów, 13/2 atomu @param {Q} x */
    function atoms(x) {
        if (x[1] !== 1n) return qTxt(x) + ' atomu';
        const n = x[0] < 0n ? -x[0] : x[0], d = n % 10n, dd = n % 100n;
        return n + (n === 1n ? ' atom' : d >= 2n && d <= 4n && (dd < 12n || dd > 14n) ? ' atomy' : ' atomów');
    }
    /** dopełniacz po „brakuje”: 1 atomu, 13/2 atomu, 5 atomów, 3 atomów @param {Q} x */
    const atomsGen = (x) => qTxt(x) + (x[1] !== 1n || x[0] === 1n ? ' atomu' : ' atomów');
    /** „jest 1 atom”, „są 3 atomy”, „jest 8 atomów” — czasownik zgodny z liczbą @param {Q} x */
    const isAre = (x) => (/ atomy$/.test(atoms(x)) ? 'są ' : 'jest ') + atoms(x);
    /** ładunek ze znakiem: +2, −1, 0 @param {Q} x */
    const signed = (x) => (x[0] > 0n ? '+' : x[0] < 0n ? '−' : '') + qTxt(x[0] < 0n ? [-x[0], x[1]] : x);

    /**
     * stan reakcji: współczynniki (null = jeszcze nie znamy, rysowany □), zaznaczone indeksy w kolorze reguły
     * @param {any} r @param {(Q|null)[]} coefs @param {Set<number>} [mark] @param {string[]} [letters] zamiast liczb litery (sposób algebraiczny)
     * @returns {{ce: string, tekst: string}}
     */
    function state(r, coefs, mark = new Set(), letters) {
        const ce = coefs.map((c, i) => {
            if (letters) return '$' + letters[i] + '$';
            if (!c) return '$\\square$';
            if (mark.has(i)) return '⟦' + qTex(c) + '⟧';
            return isOne(c) ? null : c[1] === 1n ? String(c[0]) : '$' + qTex(c) + '$';
        });
        const tx = coefs.map((c, i) => (letters ? letters[i] : !c ? '□' : isOne(c) && !mark.has(i) ? '' : c[1] === 1n ? String(c[0]) : qTxt(c) + ' '));
        return { ce: C().reactionCe(r, ce), tekst: C().reactionText(r, tx.map((x) => x || '1')) };
    }
    /** gotowa reakcja bez zaznaczeń, 1 nie piszemy @param {any} r @param {bigint[]} ints */
    const finalState = (r, ints) => state(r, ints.map((x) => Qm().q(x)));

    /** pierwiastki w kolejności „po kolei”: metale, niemetale, H, O, ładunek @param {any} r */
    function order(r) {
        const els = B().elementsOf(r);
        const N = C().NONMETALS;
        const metals = els.filter((e) => !N.has(e)), non = els.filter((e) => N.has(e) && e !== 'H' && e !== 'O');
        return metals.concat(non, els.filter((e) => e === 'H'), els.filter((e) => e === 'O'),
            C().allTerms(r).some((/** @type {any} */ t) => t.charge) ? [CHARGE] : []);
    }
    /** @param {any} t @param {string} el */ const cnt = (t, el) => (el === CHARGE ? t.charge : t.atoms[el] || 0);
    /** liczba atomów cząsteczki (wybór wzoru, od którego zaczynamy) @param {any} t */
    const size = (t) => Object.values(t.atoms).reduce((/** @type {number} */ a, /** @type {any} */ b) => a + b, 0);
    /** @param {any} r */
    function anchorOf(r) { const ts = C().allTerms(r); let a = 0; ts.forEach((/** @type {any} */ t, /** @type {number} */ i) => { if (size(t) > size(ts[a])) a = i; }); return a; }
    /** zdanie sprawdzenia: „C: 3 = 3, H: 8 = 8” @param {any} r @param {bigint[]} ints */
    function checkSentence(r, ints) {
        const c = B().counts(r, ints);
        return Object.keys(c).map((el) => (el === CHARGE ? 'ładunek: ' + signed(c[el][0]) + ' = ' + signed(c[el][1]) : el + ': ' + qTxt(c[el][0]) + ' = ' + qTxt(c[el][1]))).join(', ') + '.';
    }
    const SCHEMAT = 'Wzorów nie zmieniamy, bo to konkretne substancje. Dobieramy tylko liczby przed nimi, czyli współczynniki.';

    /** współczynniki wpisane przez użytkownika (brak = 1) — zdanie do pierwszego kroku albo '' @param {any} r */
    function givenNote(r) {
        const ts = C().allTerms(r);
        if (!ts.some((/** @type {any} */ t) => t.coef)) return '';
        const { q, div } = Qm();
        const given = ts.map((/** @type {any} */ t) => { const [a, b] = String(t.coef || '1').split('/'); return div(q(BigInt(a)), q(BigInt(b || '1'))); });
        const c = B().counts(r, given);
        const bad = Object.keys(c).find((el) => qTxt(c[el][0]) !== qTxt(c[el][1]));
        return bad ? ' Twoje współczynniki nie zgadzają się dla ' + (bad === CHARGE ? 'ładunku' : bad) + ' (' + qTxt(c[bad][0]) + ' po lewej, ' + qTxt(c[bad][1]) + ' po prawej), więc liczymy od nowa.'
            : ' Twoje współczynniki są dobre; poniżej, skąd się biorą.';
    }

    // ── „Po kolei”: przyjmujemy 1 przed najbardziej złożonym wzorem, potem pierwiastek, który ma już tylko jedną niewiadomą
    /** @param {{r: any, coefs: bigint[]}} ctx @param {any} b */
    function solveInspection(ctx, b) {
        const { r } = ctx, ts = C().allTerms(r), nL = r.left.length, { q, add, sub, mul, div } = Qm();
        /** @type {(Q|null)[]} */ const coef = ts.map(() => null);
        const name = (/** @type {number} */ i) => C().speciesText(ts[i]);
        b.krok({ etap: 0, co: 'Zapisujemy schemat reakcji', po: state(r, ts.map(() => q(1n))), relacja: ':', stwierdzenie: true, dlaczego: SCHEMAT + givenNote(r) });
        const a = anchorOf(r);
        coef[a] = q(1n);
        const tie = ts.filter((/** @type {any} */ t) => size(t) === size(ts[a])).length > 1;
        b.krok({ etap: 0, co: 'Zaczynamy od ' + name(a), po: state(r, coef, new Set([a])), relacja: ':', stwierdzenie: true,
            dlaczego: (tie ? 'Żaden wzór nie ma więcej atomów od pozostałych, więc zaczynamy od pierwszego.'
                : 'To wzór z największą liczbą atomów, więc ustala najwięcej pierwiastków naraz.') + ' Przyjmujemy przed nim 1, a resztę liczymy od niego.' });
        const els = order(r);
        while (coef.some((c) => !c)) {
            const el = els.find((e) => { const idx = ts.map((_t, i) => i).filter((i) => cnt(ts[i], e)); const unk = idx.filter((i) => !coef[i]); return unk.length === 1 && idx.length > 1; });
            if (!el) throw new Error('po kolei: każdy pierwiastek ma dwie niewiadome'); // zwykle redoks — zostaje sposób algebraiczny
            const idx = ts.map((_t, i) => i).filter((i) => cnt(ts[i], el));
            const u = /** @type {number} */ (idx.find((i) => !coef[i]));
            let L = q(0n), R = q(0n);
            for (const i of idx) if (i !== u) { const v = mul(/** @type {Q} */ (coef[i]), q(BigInt(cnt(ts[i], el)))); if (i < nL) L = add(L, v); else R = add(R, v); }
            const uLeft = u < nL, nu = q(BigInt(cnt(ts[u], el))), other = uLeft ? R : L, same = uLeft ? L : R;
            const need = sub(other, same), val = div(need, nu);
            if (val[0] <= 0n) throw new Error('po kolei: współczynnik niedodatni');
            const before = state(r, coef);
            coef[u] = val;
            const sideO = uLeft ? 'prawej' : 'lewej', sideU = uLeft ? 'lewej' : 'prawej';
            let why;
            if (el === CHARGE) {
                why = 'Ładunek po ' + sideO + ' stronie to ' + signed(other) + ', a po ' + sideU + ' bez ' + name(u) + ' jest ' + signed(same) + '. '
                    + name(u) + ' ma ładunek ' + signed(nu) + ', więc przed nim piszemy $' + qTex(val) + '$.';
            } else {
                const ion = !!ts[u].charge, put = '$' + qTex(val) + '$';
                const share = isOne(nu) ? '' : (ion ? 'Jeden jon ' : 'Jedna cząsteczka ') + name(u) + ' ma ' + atoms(nu) + ' ' + el
                    + ', więc przed ' + (ion ? 'nim' : 'nią') + ' piszemy $' + qTex(need) + ':' + qTex(nu) + '=' + qTex(val) + '$.';
                if (!same[0]) why = 'Po ' + sideO + ' stronie ' + isAre(other) + ' ' + el + '. Po ' + sideU + ' ' + el + ' jest tylko w ' + name(u)
                    + (share ? '. ' + share : ', więc przed ' + name(u) + ' piszemy ' + put + '.');
                else why = 'Po ' + sideO + ' stronie ' + isAre(other) + ' ' + el + ', a po ' + sideU + ' poza ' + name(u) + ' '
                    + isAre(same).replace(/^(jest|są) /, '$1 już ') + ', więc brakuje ' + atomsGen(need) + '. ' + (share || 'Przed ' + name(u) + ' piszemy ' + put + '.');
            }
            b.krok({ etap: 1, co: 'Uzgadniamy ' + (el === CHARGE ? 'ładunek' : 'atomy ' + el + ' (' + EL()[el].pl + ')'), przed: before, po: state(r, coef, new Set([u])),
                relacja: ':', reguła: 'chem-bilans', dlaczego: why });
        }
        const ints = Qm().toInts(/** @type {Q[]} */ (coef));
        if (ints.join() !== ctx.coefs.join()) throw new Error('po kolei: inny wynik niż bilans');
        const k = ints[a];
        if (k !== 1n) {
            b.krok({ etap: 1, co: 'Mnożymy całą reakcję przez ' + k, przed: state(r, coef), po: state(r, ints.map((x) => q(x)), new Set(ints.map((_x, i) => i))),
                relacja: ':', reguła: 'chem-calosc',
                dlaczego: 'Ułamek przed wzorem znaczyłby część cząsteczki, a takiej nie ma. Mnożymy wszystkie współczynniki przez ' + k + ', więc każdy pierwiastek dalej się zgadza.' });
        }
        const fin = finalState(r, ints);
        b.krok({ etap: 2, co: 'Sprawdzamy atomy po obu stronach', po: fin, relacja: ':', stwierdzenie: true, dlaczego: checkSentence(r, ints) });
        b.wynik(fin);
    }

    // ── „Algebraicznie”: litery, równanie dla każdego pierwiastka, jedna litera = 1, reszta podstawianiem
    /** równanie pierwiastka: „3a = c”, „2b = 2c + d” @param {any} r @param {string} el @param {string[]} L */
    function equation(r, el, L) {
        const ts = C().allTerms(r), nL = r.left.length;
        const side = (/** @type {number} */ from, /** @type {number} */ to) => {
            const parts = [];
            for (let i = from; i < to; i++) { const n = cnt(ts[i], el); if (n) parts.push({ n, s: (Math.abs(n) === 1 ? '' : String(Math.abs(n))) + L[i] }); }
            if (!parts.length) return '0';
            return parts.map((p, j) => (p.n < 0 ? (j ? ' - ' : '-') : j ? ' + ' : '') + p.s).join('');
        };
        return side(0, nL) + ' = ' + side(nL, ts.length);
    }
    /** równanie pierwiastka po wstawieniu znanych liter: „2b + 7 = 3f + 2”; null, gdy nie ma w nim niewiadomych @param {any} r @param {string} el @param {string[]} L @param {(Q|null)[]} val */
    function reduced(r, el, L, val) {
        const ts = C().allTerms(r), nL = r.left.length, { q, add, mul } = Qm();
        const side = (/** @type {number} */ from, /** @type {number} */ to) => {
            let k = q(0n); const parts = [];
            for (let i = from; i < to; i++) {
                const n = cnt(ts[i], el);
                if (!n) continue;
                const v = val[i];
                if (v) k = add(k, mul(v, q(BigInt(n)))); else parts.push((parts.length ? (n < 0 ? ' - ' : ' + ') : n < 0 ? '-' : '') + (Math.abs(n) === 1 ? '' : Math.abs(n)) + L[i]);
            }
            return { t: parts.join(''), k, unk: parts.length };
        };
        const A = side(0, nL), Bs = side(nL, ts.length);
        if (!A.unk && !Bs.unk) return null;
        const show = (/** @type {{t: string, k: Q}} */ x) => (x.t ? x.t + (x.k[0] > 0n ? ' + ' + qTxt(x.k) : x.k[0] < 0n ? ' - ' + qTxt([-x.k[0], x.k[1]]) : '') : qTxt(x.k));
        return show(A) + ' = ' + show(Bs);
    }
    /** @param {{r: any, coefs: bigint[]}} ctx @param {any} b */
    function solveAlgebra(ctx, b) {
        const { r } = ctx, ts = C().allTerms(r), nL = r.left.length, { q, add, sub, mul, div } = Qm();
        if (ts.length > LETTERS.length) throw new Error('algebraicznie: za dużo substancji');
        const L = LETTERS.slice(0, ts.length), els = B().elementsOf(r).concat(ts.some((/** @type {any} */ t) => t.charge) ? [CHARGE] : []);
        const list = L.map((x) => '$' + x + '$');
        b.krok({ etap: 0, co: 'Oznaczamy współczynniki literami', po: state(r, ts.map(() => q(1n)), undefined, L), relacja: ':', stwierdzenie: true,
            dlaczego: 'Nie znamy liczb przed wzorami, więc oznaczamy je literami ' + list.slice(0, -1).join(', ') + ' i ' + list[list.length - 1] + '.' + givenNote(r) });
        const eqs = els.map((el) => equation(r, el, L));
        b.krok({ etap: 0, co: 'Układamy równanie dla każdego pierwiastka', po: { zapis: '⟦' + eqs[0] + '⟧' + (eqs.length > 1 ? '\n' + eqs.slice(1).join('\n') : '') },
            relacja: ':', reguła: 'chem-uklad',
            dlaczego: 'Kolejno dla ' + els.map((e) => (e === CHARGE ? 'ładunku' : e)).join(', ').replace(/, ([^,]*)$/, ' i $1')
                + ': współczynnik razy liczba atomów w cząsteczce, zsumowane po lewej, daje tyle samo co po prawej.' });
        const a = anchorOf(r);
        /** @type {(Q|null)[]} */ const val = ts.map(() => null);
        val[a] = q(1n);
        b.krok({ etap: 1, co: 'Przyjmujemy ' + L[a] + ' = 1', po: { zapis: L[a] + ' = 1' }, relacja: ':', stwierdzenie: true,
            dlaczego: 'Całą reakcję można pomnożyć przez dowolną liczbę, więc jedną literę ustalamy sami. Bierzemy tę przy wzorze ' + C().speciesText(ts[a])
                + (ts.filter((/** @type {any} */ t) => size(t) === size(ts[a])).length > 1 ? ', pierwszym z równie prostych.' : ', bo ma najwięcej atomów.') });
        let guard = 0;
        while (val.some((v) => !v) && guard++ < ts.length * els.length) {
            const el = els.find((e) => ts.map((_t, i) => i).filter((i) => cnt(ts[i], e) && !val[i]).length === 1);
            if (!el) break;
            const idx = ts.map((_t, i) => i).filter((i) => cnt(ts[i], el));
            const u = /** @type {number} */ (idx.find((i) => !val[i]));
            let KL = q(0n), KR = q(0n);
            for (const i of idx) if (i !== u) { const v = mul(/** @type {Q} */ (val[i]), q(BigInt(cnt(ts[i], el)))); if (i < nL) KL = add(KL, v); else KR = add(KR, v); }
            const nu = q(BigInt(cnt(ts[u], el))), uLeft = u < nL;
            const x = div(uLeft ? sub(KR, KL) : sub(KL, KR), nu);
            val[u] = x;
            const term = (isOne(nu) ? '' : qTex(nu)) + L[u];
            const withU = (/** @type {Q} */ K) => (K[0] ? qTex(K) + '+' : '') + term;
            const eqTex = uLeft ? withU(KL) + '=' + qTex(KR) : qTex(KL) + '=' + withU(KR);
            b.krok({ etap: 1, co: 'Liczymy ' + L[u] + ' z równania dla ' + (el === CHARGE ? 'ładunku' : el), po: { zapis: '⟦' + L[u] + ' = ' + qTxt(x) + '⟧' }, relacja: ':', reguła: 'chem-uklad',
                dlaczego: 'Wstawiamy znane już liczby do $' + equation(r, el, L).replace(/ /g, '') + '$' + (eqTex === L[u] + '=' + qTex(x) || eqTex === qTex(x) + '=' + L[u]
                    ? ' i od razu mamy $' + L[u] + '=' + qTex(x) + '$.' : ': wychodzi $' + eqTex + '$, więc $' + L[u] + '=' + qTex(x) + '$.') });
        }
        if (val.some((v) => !v)) { // każde równanie ma co najmniej dwie nowe litery: pokazujemy, co zostało, i rozwiązujemy razem
            const left = els.map((el) => reduced(r, el, L, val)).filter((x, i, all) => x && all.indexOf(x) === i);
            const sol = ctx.coefs.map((c) => div(q(c), q(ctx.coefs[a])));
            const rest = val.map((v, i) => (v ? -1 : i)).filter((i) => i >= 0);
            b.krok({ etap: 1, co: 'Zostaje układ z kilkoma literami naraz', po: { zapis: '⟦' + left[0] + '⟧' + (left.length > 1 ? '\n' + left.slice(1).join('\n') : '') }, relacja: ':', reguła: 'chem-uklad',
                dlaczego: 'Wstawiamy znane już liczby. Każde z tych równań ma co najmniej dwie nieznane litery, więc rozwiązujemy je razem: z jednego wyznaczamy literę i wstawiamy do drugiego (jak zwykły układ równań).' });
            rest.forEach((i) => { val[i] = sol[i]; });
            b.krok({ etap: 1, co: 'Rozwiązanie tego układu', po: { zapis: '⟦' + rest.map((i) => L[i] + ' = ' + qTxt(sol[i])).join(',  ') + '⟧' }, relacja: ':', reguła: 'chem-uklad',
                dlaczego: 'Wstawione do równań powyżej dają po obu stronach to samo, więc to właściwe liczby.' });
        }
        const ints = Qm().toInts(/** @type {Q[]} */ (val));
        if (ints.join() !== ctx.coefs.join()) throw new Error('algebraicznie: inny wynik niż bilans');
        if (ints[a] !== 1n) {
            b.krok({ etap: 1, co: 'Mnożymy wszystkie przez ' + ints[a], po: { zapis: '⟦' + L.map((x, i) => x + ' = ' + ints[i]).join(',  ') + '⟧' }, relacja: ':', reguła: 'chem-calosc',
                dlaczego: 'Współczynniki mają być liczbami całkowitymi, bo nie ma części cząsteczki. Mnożymy wszystkie przez ' + ints[a] + ', więc równania dalej są spełnione.' });
        }
        const fin = finalState(r, ints);
        b.krok({ etap: 2, co: 'Wstawiamy liczby do reakcji', po: fin, relacja: ':', stwierdzenie: true, dlaczego: 'Sprawdzenie: ' + checkSentence(r, ints) });
        b.wynik(fin);
    }

    /** @param {{zadanie: string, tytuł: string}} task */
    function pasuje(task) {
        if (task.tytuł !== 'Reakcja') return null;
        const r = C().parseReaction(task.zadanie);
        const bal = r ? B().balance(r) : null;
        return r && bal && bal.kind === 'ok' ? { r, coefs: bal.coefs } : null;
    }
    REG().register({ id: 'chem-po-kolei', nazwa: 'Po kolei', opis: 'Pierwiastek po pierwiastku, jak w szkole', rodzaj: 'szkoła', polecany: true, dział: 'chemia',
        plan: ['Schemat', 'Pierwiastki', 'Sprawdzenie'], pasuje, rozwiąż: solveInspection });
    REG().register({ id: 'chem-algebra', nazwa: 'Algebraicznie', opis: 'Układ równań dla współczynników', rodzaj: 'studia', dział: 'chemia',
        plan: ['Litery i równania', 'Rozwiązanie', 'Sprawdzenie'], pasuje, rozwiąż: solveAlgebra });

    // ── Stopnie utlenienia (K2a): „stopnie utlenienia K2Cr2O7” (sposób „Z reguł”) i „stopnie utlenienia <reakcja>” („Porównanie stopni”)
    const OX = () => g.MATM0_CHEM_OX || require('./chem-ox.js');
    /** rysunek z gotowego LaTeX-u (js/steps-view.js: latex) @param {string} tex @param {string} tekst */
    const texW = (tex, tekst) => ({ ce: tex, tekst, latex: true });
    /** @param {Q} x */ const st = (x) => OX().stateText(x);
    /** @param {Q} x */ const num = (x) => (x[0] > 0n ? '+' : '') + qTex(x);
    /** @param {string} el */ const pl = (el) => (EL()[el] ? EL()[el].pl : el);
    /** opis zasięgu sumy: „cząsteczce”, „jonie NO₃⁻”, „jonie kompleksowym” @param {any} e @param {any} sp */
    function where(e, sp) {
        if (e.scope && e.scope.complex) return 'jonie kompleksowym [' + C().speciesText({ formula: e.scope.text, charge: 0 }) + ']';
        if (e.scope) return (e.scope.charge[0] === 0n ? 'cząsteczce ' : 'jonie ') + C().speciesText({ formula: e.scope.text, charge: Number(e.scope.charge[0]) });
        return sp.charge ? 'jonie' : 'cząsteczce';
    }
    /** równanie sumy w TeX-u: „2\cdot(+1)+2x+7\cdot(-2)=0” @param {any} e */
    function sumTex(e) {
        const t = e.sum.terms.map((/** @type {any} */ x) => (x.q === null ? (x.n > 1 ? x.n : '') + 'x' : (x.n > 1 ? x.n + '\\cdot' : '') + '(' + num(x.q) + ')'));
        return t.join('+').replace(/\+\(-/g, '+(-') + '=' + qTex(e.sum.total);
    }
    /** zdanie reguły dla jednego ustalenia @param {any} e @param {any} sp @param {boolean} [short] */
    function oxWhy(e, sp, short = false) {
        const s = st(e.q), name = pl(e.el);
        const cap = (/** @type {string} */ x) => x[0].toUpperCase() + x.slice(1);
        switch (e.rule) {
            case 'wolny': return short ? e.el + ' w stanie wolnym: 0' : cap(name) + ' występuje tu jako pierwiastek w stanie wolnym, niezwiązany z innym pierwiastkiem, więc ma stopień 0.';
            case 'jednoatomowy': return short ? 'jon jednoatomowy: ' + s : 'To jon jednoatomowy: jego stopień utlenienia równa się ładunkowi jonu, czyli ' + s + '.';
            case 'jon-pierwiastka': return short ? e.el + ' średnio ' + s : 'Jon zbudowany z ' + e.n + ' atomów jednego pierwiastka: ładunek dzielimy po równo, więc każdy atom ma średnio ' + s + '.';
            case 'F': return short ? 'F zawsze −I' : 'Fluor jest najbardziej elektroujemnym pierwiastkiem, więc w związkach ma zawsze −I.';
            case 'grupa1': return short ? e.el + ' (litowiec) +I' : cap(name) + ' to litowiec (1. grupa). Litowce w związkach mają zawsze +I.';
            case 'grupa2': return short ? e.el + ' (berylowiec) +II' : cap(name) + ' to berylowiec (2. grupa). Berylowce w związkach mają zawsze +II.';
            case 'Al': return short ? 'Al zawsze +III' : 'Glin w związkach ma zawsze +III.';
            case 'Zn': return short ? 'Zn zawsze +II' : 'Cynk w związkach ma zawsze +II.';
            case 'H+': return short ? 'H z niemetalem +I' : 'Wodór połączony z niemetalem ma +I.';
            case 'H-': return short ? 'H w wodorku −I' : 'To wodorek: wodór jest tu bardziej elektroujemny od pozostałych pierwiastków, więc ma −I.';
            case 'elektroujemny': return short ? e.el + ' najbardziej elektroujemny' + (e.higher ? ' z pozostałych' : '') + ': ' + s
                : (e.el === 'O' ? 'Tlen jest ' + (e.higher ? 'najbardziej elektroujemny spośród pozostałych' : 'tu najbardziej elektroujemny') + ', więc ma swój typowy stopień −II (wyjątki: nadtlenki −I, związki z fluorem).'
                    : 'Najbardziej elektroujemny pierwiastek ' + (e.higher ? 'spośród pozostałych' : 'tutaj') + ' to ' + name + ' (' + String(EL()[e.el].en).replace('.', ',') + ' w skali Paulinga), więc dostaje swój typowy ujemny stopień ' + s + '.');
            case 'elektroujemny-alt': {
                const a = e.alt;
                const why = a ? 'Z typowym ' + st(a.q) + ' dla ' + e.el + ' wyszłoby ' + a.other + ' ' + st(a.otherQ) + ', a takiego stopnia ' + pl(a.other) + ' nie przyjmuje. ' : '';
                return short ? e.el + ' ' + s + ' (nie typowe ' + (a ? st(a.q) : '') + ')' : why + 'Dlatego ' + e.el + ' ma tu ' + s + (e.el === 'S' && e.q[0] === -1n ? ' (jon S₂²⁻, jak w pirycie FeS₂).' : '.');
            }
            case 'typowy': return short ? e.el + ' ' + s + ' (jedyne pasujące)' : cap(name) + ' może mieć różne stopnie. Jedyne połączenie typowych stopni, które daje właściwą sumę, to ' + e.el + ' ' + s + '.';
            case 'suma': {
                const eqx = '$' + sumTex(e) + '$', val = '$x=' + num(e.q) + '$';
                const notes = [];
                if (e.el === 'O' && e.q[0] === -1n && e.q[1] === 1n) notes.push('To nadtlenek: tlen ma tu −I, nie −II.');
                else if (e.el === 'O' && e.q[0] < 0n && e.q[1] !== 1n) notes.push('To ponadtlenek: tlen ma tu średnio ' + s + '.');
                else if (e.el === 'O' && e.q[0] > 0n) notes.push('Z fluorem tlen ma stopień dodatni.');
                if (e.avg && e.el !== 'O') notes.push('To średni stopień: atomy ' + e.el + ' mogą mieć różne stopnie, a ze wzoru znamy tylko średnią.');
                if (short) return e.el + ' z sumy: ' + eqx + ', ' + val;
                return 'Suma stopni utlenienia w ' + where(e, sp) + ' równa się ' + (e.sum.total[0] === 0n ? '0' : 'jego ładunkowi, ' + signed(e.sum.total)) + '. Za ' + e.el + ' piszemy $x$: '
                    + eqx + ', więc ' + val + '.' + (notes.length ? ' ' + notes.join(' ') : '');
            }
        }
        return '';
    }
    /** @param {{zadanie: string, tytuł: string}} task */
    function oxSpecies(task) {
        if (task.tytuł !== 'Stopnie utlenienia') return null;
        const cmd = OX().command(task.zadanie);
        if (!cmd || /(?:->|→|⟶|<=>|⇌|⇄)/.test(cmd.target)) return null;
        const sp = C().parseSpecies(cmd.target), a = sp && OX().analyze(sp);
        return a ? { sp, a, el: cmd.el } : null;
    }
    /** @param {{sp: any, a: {log: any[], at: Map<number, Q>}, el: string|null}} ctx @param {any} b */
    function solveOxSpecies(ctx, b) {
        const { sp, a } = ctx, name = C().speciesText(sp);
        /** @type {Map<number, Q>} */ const at = new Map();
        const draw = (/** @type {Set<number>} */ mark = new Set()) => texW(OX().speciesTex(sp, (p) => at.get(p), (p) => mark.has(p)), name);
        b.krok({ etap: 0, co: 'Zapisujemy wzór ' + name, po: draw(), relacja: ':', stwierdzenie: true,
            dlaczego: 'Stopień utlenienia to ładunek, jaki miałby atom, gdyby wszystkie jego wiązania były jonowe. Suma stopni wszystkich atomów równa się ładunkowi drobiny: '
                + (sp.charge ? 'tu ' + signed(Qm().q(BigInt(sp.charge))) + ', bo to jon.' : '0 dla obojętnej cząsteczki.') + (ctx.el ? ' Szukamy stopnia ' + ctx.el + ', ale po drodze ustalamy wszystkie.' : '') });
        let scope = '';
        for (const e of a.log) {
            const sk = e.scope ? e.scope.text + '|' + e.scope.charge.join('/') : '';
            if (sk && sk !== scope) {
                const ion = C().speciesText({ formula: e.scope.text, charge: Number(e.scope.charge[0]) });
                b.krok({ etap: 1, co: e.scope.complex ? 'Jon kompleksowy liczymy osobno' : 'Grupę ' + C().speciesText({ formula: e.scope.text, charge: 0 }) + ' liczymy osobno', po: draw(), relacja: ':', stwierdzenie: true,
                    dlaczego: e.scope.complex ? 'W nawiasie kwadratowym jest jon kompleksowy. Jego ładunek wynika z reszty wzoru: ' + signed(e.scope.charge) + '. Atomy w środku liczymy tak, żeby ich suma dała ten ładunek.'
                        : e.scope.name ? 'To jon ' + e.scope.name + ' ' + ion + ' o ładunku ' + signed(e.scope.charge) + '. Jego atomy liczymy osobno: suma ich stopni ma dać ' + signed(e.scope.charge) + '.'
                            : C().speciesText({ formula: e.scope.text, charge: 0 }) + ' to obojętna cząsteczka (ligand), więc suma stopni jej atomów to 0.' });
            }
            scope = sk;
            for (const p of e.pos) at.set(p, e.q);
            b.krok({ etap: 1, co: e.el + ': ' + st(e.q) + (e.avg ? ' (średni)' : ''), po: draw(new Set(e.pos)), relacja: ':', reguła: 'chem-stopnie', dlaczego: oxWhy(e, sp) });
        }
        const terms = a.log.slice().sort((x, y) => Math.min(...x.pos) - Math.min(...y.pos)).map((e) => ((e.tot || e.n) > 1 ? (e.tot || e.n) + '\\cdot' : '') + '(' + num(e.q) + ')').join('+');
        b.krok({ etap: 2, co: 'Sprawdzamy sumę', po: draw(), relacja: ':', stwierdzenie: true,
            dlaczego: 'Wszystkie atomy razem: $' + terms + '=' + (sp.charge || 0) + '$' + (sp.charge ? ', czyli ładunek jonu.' : '.') });
        b.wynik(texW(OX().speciesTex(sp, (p) => at.get(p), ctx.el ? (p) => a.log.some((e) => e.el === ctx.el && e.pos.includes(p)) : undefined), name + ': ' + OX().summary(a, ctx.el)));
    }

    /** @param {{zadanie: string, tytuł: string}} task */
    function oxReaction(task) {
        if (task.tytuł !== 'Stopnie utlenienia') return null;
        const cmd = OX().command(task.zadanie);
        const r = cmd && /(?:->|→|⟶|<=>|⇌|⇄)/.test(cmd.target) ? C().parseReaction(cmd.target) : null, rx = r && OX().redox(r);
        return rx ? { r, rx } : null;
    }
    /** @param {{r: any, rx: any}} ctx @param {any} b */
    function solveOxReaction(ctx, b) {
        const { r, rx } = ctx, ts = C().allTerms(r), coefs = ts.map((/** @type {any} */ t) => t.coef);
        const text = C().reactionText(r, coefs.map((/** @type {any} */ c) => c || '1'));
        /** @type {any[]} */ const shown = ts.map(() => null);
        const draw = (/** @type {(i: number, p: number) => boolean} */ mark = () => false) => texW(OX().reactionTex(r, coefs, shown, mark), text);
        b.krok({ etap: 0, co: 'Zapisujemy reakcję', po: draw(), relacja: ':', stwierdzenie: true,
            dlaczego: 'Reakcja redoks to taka, w której elektrony przechodzą z jednych atomów na inne. Poznamy to po stopniach utlenienia: ustalamy je w każdej substancji i porównujemy obie strony.'
                + (rx.many ? ' Ta reakcja ma wiele poprawnych zestawów współczynników. Przyjmujemy najprostszy przebieg: jak najmniej par stopni, które się zmieniają (' + C().reactionText(r, rx.coefs) + ').' : '') });
        ts.forEach((/** @type {any} */ t, /** @type {number} */ i) => {
            if (t.electron || ts.findIndex((/** @type {any} */ x) => x.formula === t.formula && x.charge === t.charge) < i) { shown[i] = rx.an[i]; return; }
            shown[i] = rx.an[i];
            const parts = rx.an[i].log.map((/** @type {any} */ e) => oxWhy(e, t, true));
            const lone = rx.an[i].log.length === 1 && Object.keys(t.atoms).length === 1; // Cu: 0, Cl⁻: −I
            b.krok({ etap: 1, co: C().speciesText(t) + ': ' + (lone ? st(rx.an[i].log[0].q) : OX().summary(rx.an[i])), po: draw((k, p) => k === i && rx.an[i].at.has(p)), relacja: ':', reguła: 'chem-stopnie',
                dlaczego: parts.length ? parts.join('; ').replace(/^./, (c) => c.toUpperCase()) + '.' : '' });
        });
        if (!rx.changes.length) {
            const mix = rx.mixed.map((/** @type {any} */ m) => 'Średni stopień ' + m.el + ' ' + m.from.map(st).join(', ') + ' to mieszanina stopni ' + m.to.map(st).join(' i ')
                + ': po reakcji te same atomy są na tych samych stopniach, tylko w osobnych substancjach.');
            b.krok({ etap: 2, co: 'To nie jest reakcja redoks', po: draw(), relacja: ':', stwierdzenie: true,
                dlaczego: mix.length ? mix.join(' ') + ' Łącznie nic się nie utlenia ani nie redukuje, więc elektrony nie przechodzą między atomami.'
                    : 'Żaden pierwiastek nie zmienia stopnia utlenienia, więc elektrony nie przechodzą między atomami.' });
            b.wynik(draw());
            return;
        }
        const changedAt = (/** @type {number} */ i, /** @type {number} */ p) => rx.changes.some((/** @type {any} */ c) => {
            const x = rx.an[i].at.get(p);
            if (!x) return false;
            const inTerm = (/** @type {number[]} */ list, /** @type {Q} */ v) => list.includes(i) && x[0] === v[0] && x[1] === v[1];
            return rx.an[i].log.some((/** @type {any} */ e) => e.el === c.el && e.pos.includes(p)) && (inTerm(c.fromTerms, c.from) || inTerm(c.toTerms, c.to));
        });
        const lines = rx.changes.map((/** @type {any} */ c) => {
            const d = Qm().sub(c.to, c.from), up = d[0] > 0n, dd = up ? d : [-d[0], d[1]];
            return c.el + ': ' + st(c.from) + ' → ' + st(c.to) + '. Stopień ' + (up ? 'rośnie' : 'maleje') + ' o ' + qTxt(/** @type {Q} */ (dd)) + ', więc ' + pl(c.el) + ' się '
                + (up ? 'utlenia, czyli oddaje' : 'redukuje, czyli przyjmuje') + ' ' + qTxt(/** @type {Q} */ (dd)) + ' e⁻ na atom.';
        });
        const stays = rx.stays.map((/** @type {any} */ s) => 'Część ' + s.el + ' zostaje na ' + st(s.q) + ' (w ' + s.terms.map((/** @type {number} */ i) => C().speciesText(ts[i])).join(', ') + ') i nie bierze udziału w wymianie elektronów.');
        b.krok({ etap: 2, co: 'Porównujemy stopnie po obu stronach', po: draw(changedAt), relacja: ':', reguła: 'chem-redoks', dlaczego: lines.concat(stays).join(' ') });
        const names = (/** @type {number[]} */ list) => list.map((i) => C().speciesText(ts[i])).join(' i ');
        /** symbole, które się redukują / utleniają w danych substancjach: „atomy Mn” @param {number[]} list @param {string} kind */
        const atomsIn = (list, kind) => 'atomy ' + [...new Set(rx.changes.filter((/** @type {any} */ c) => c.kind === kind && c.fromTerms.some((/** @type {number} */ i) => list.includes(i))).map((/** @type {any} */ c) => c.el))].join(' i ');
        const roles = () => 'Utleniaczem jest ' + names(rx.ox) + ': ' + atomsIn(rx.ox, 'redukcja') + ' się redukują, czyli zabierają elektrony. Reduktorem jest ' + names(rx.red)
            + ': ' + atomsIn(rx.red, 'utlenianie') + ' się utleniają, czyli oddają elektrony.';
        const self = () => { // NH₄NO₃: te same atomy N po obu stronach — bez „atomy N się redukują, a atomy N się utleniają”
            const dn = atomsIn(rx.both, 'redukcja'), up = atomsIn(rx.both, 'utlenianie');
            return names(rx.both) + (rx.both.length > 1 ? ' są' : ' jest') + ' jednocześnie utleniaczem i reduktorem' + (dn === up ? '.' : ': ' + dn + ' się redukują, a ' + up + ' się utleniają.');
        };
        const piv = rx.changes.filter((/** @type {any} */ c) => c.el === rx.pivot);
        let who;
        if (rx.type === 'połówka') {
            who = 'Elektrony są zapisane wprost, więc to połówka reakcji: ' + (r.left.some((/** @type {any} */ t) => t.electron) ? 'elektrony po lewej, czyli redukcja.' : 'elektrony po prawej, czyli utlenianie.');
        } else if (rx.type === 'niepełna') {
            const up = rx.changes.some((/** @type {any} */ c) => c.kind === 'utlenianie');
            who = 'Tu ' + atomsIn(up ? rx.red : rx.ox, up ? 'utlenianie' : 'redukcja') + (up ? ' tylko się utleniają (oddają elektrony)' : ' tylko się redukują (przyjmują elektrony)')
                + ', a elektronów nie ma w zapisie. To połówka reakcji bez elektronów: pełna reakcja potrzebuje też substancji, która je ' + (up ? 'przyjmie.' : 'odda.');
        } else if (rx.type === 'dysproporcjonowanie') {
            const from = piv[0].fromTerms;
            who = names(from) + (from.length > 1 ? ' są' : ' jest') + ' jednocześnie utleniaczem i reduktorem: część atomów ' + rx.pivot + ' z ' + st(piv[0].from)
                + ' się utlenia, a część redukuje. To dysproporcjonowanie.' + (rx.changes.length > piv.length ? ' ' + roles() : '');
        } else if (rx.type === 'synproporcjonowanie') {
            const to = piv[0].to, froms = [...new Set(piv.filter((/** @type {any} */ c) => c.to[0] === to[0] && c.to[1] === to[1]).map((/** @type {any} */ c) => st(c.from)))];
            who = (rx.both.length ? self() : roles()) + ' Atomy ' + rx.pivot + ' z dwóch różnych stopni (' + froms.join(' i ') + ') przechodzą na jeden wspólny ' + st(to)
                + ': to synproporcjonowanie' + (rx.both.length ? ' w jednej substancji.' : '.');
        } else if (rx.type === 'wewnątrzcząsteczkowy') {
            who = self() + ' To redoks wewnątrzcząsteczkowy: utleniacz i reduktor są w jednej substancji.'
                + (rx.ox.length > rx.both.length || rx.red.length > rx.both.length ? ' ' + roles() : '');
        } else who = roles();
        b.krok({ etap: 2, co: rx.type === 'połówka' ? 'Połówka reakcji' : rx.type === 'dysproporcjonowanie' ? 'Dysproporcjonowanie' : rx.type === 'niepełna' ? 'Brakuje drugiej połówki' : 'Utleniacz i reduktor',
            po: draw(changedAt), relacja: ':', stwierdzenie: true, dlaczego: who });
        b.wynik(draw());
    }
    REG().register({ id: 'chem-stopnie', nazwa: 'Z reguł', opis: 'Reguły po kolei, reszta z sumy', rodzaj: 'szkoła', polecany: true, dział: 'chemia',
        plan: ['Wzór', 'Stopnie', 'Sprawdzenie'], pasuje: oxSpecies, rozwiąż: solveOxSpecies });
    REG().register({ id: 'chem-redoks', nazwa: 'Porównanie stopni', opis: 'Stopnie w każdej substancji, potem co się zmienia', rodzaj: 'szkoła', polecany: true, dział: 'chemia',
        plan: ['Reakcja', 'Stopnie', 'Rozpoznanie'], pasuje: oxReaction, rozwiąż: solveOxReaction });

    /** rozwiązanie do szuflady Kroki (js/solution-model.js); null = nie reakcja albo nie da się zbilansować @param {string} zadanie */
    function solution(zadanie) {
        const cmd = OX().command(zadanie);
        if (cmd) {
            const nat = REG().solveNative({ zadanie, tytuł: 'Stopnie utlenienia' });
            const sposoby = nat.sposoby.filter((/** @type {any} */ s) => s.id === 'chem-stopnie' || s.id === 'chem-redoks');
            if (!sposoby.length || !nat.wynik) return null;
            sposoby[0].polecany = true;
            const r = /(?:->|→|⟶|<=>|⇌|⇄)/.test(cmd.target) ? C().parseReaction(cmd.target) : null, sp = r ? null : C().parseSpecies(cmd.target);
            const zad = r ? { ce: C().reactionCe(r, C().allTerms(r).map((/** @type {any} */ t) => t.coef)), tekst: C().reactionText(r, C().allTerms(r).map((/** @type {any} */ t) => t.coef || '1')) }
                : { ce: C().speciesCe(sp), tekst: C().speciesText(sp) };
            return { zadanie: zad, wynik: nat.wynik, tytuł: 'Stopnie utlenienia', sposoby };
        }
        const r = C().parseReaction(zadanie);
        if (!r) return null;
        const nat = REG().solveNative({ zadanie, tytuł: 'Reakcja' });
        const sposoby = nat.sposoby.filter((/** @type {any} */ s) => s.id.indexOf('chem-') === 0);
        if (!sposoby.length || !nat.wynik) return null;
        if (!sposoby.some((/** @type {any} */ s) => s.polecany)) sposoby[0].polecany = true;
        return { zadanie: { ce: C().reactionCe(r, C().allTerms(r).map((/** @type {any} */ t) => t.coef)), tekst: C().reactionText(r, C().allTerms(r).map((/** @type {any} */ t) => t.coef || '1')) },
            wynik: nat.wynik, tytuł: 'Reakcja', sposoby };
    }

    const API = { solution, state, order, oxWhy };
    g.MATM0_CHEM_STEPS = API;
    if (typeof module !== 'undefined' && module.exports) module.exports = API;
})();
