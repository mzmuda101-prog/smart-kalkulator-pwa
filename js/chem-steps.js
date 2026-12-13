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

    /** rozwiązanie do szuflady Kroki (js/solution-model.js); null = nie reakcja albo nie da się zbilansować @param {string} zadanie */
    function solution(zadanie) {
        const r = C().parseReaction(zadanie);
        if (!r) return null;
        const nat = REG().solveNative({ zadanie, tytuł: 'Reakcja' });
        const sposoby = nat.sposoby.filter((/** @type {any} */ s) => s.id.indexOf('chem-') === 0);
        if (!sposoby.length || !nat.wynik) return null;
        if (!sposoby.some((/** @type {any} */ s) => s.polecany)) sposoby[0].polecany = true;
        return { zadanie: { ce: C().reactionCe(r, C().allTerms(r).map((/** @type {any} */ t) => t.coef)), tekst: C().reactionText(r, C().allTerms(r).map((/** @type {any} */ t) => t.coef || '1')) },
            wynik: nat.wynik, tytuł: 'Reakcja', sposoby };
    }

    const API = { solution, state, order };
    g.MATM0_CHEM_STEPS = API;
    if (typeof module !== 'undefined' && module.exports) module.exports = API;
})();
