// @ts-check
(function () {
    'use strict';
    // Sposoby natywne dla granic (plan docs/superpowers/plans/2026-12-05-kroki-e2-granice-natywnie.md). E2a: rodzina 1^∞.
    // Klasa zadań: lim v→±∞ f^g, f wymierna o współczynnikach wymiernych, f → 1, g wielomian → ±∞, granica wykładnika L
    // skończona. Wszystko liczone dokładnie na wielomianach (solve-tree.js); każdy krok „=” ma przed i po (SymPy, „na liczbach”).
    // Ścieżki w drzewie: dzieci jak w solution-model.childrenOf — pow [podstawa, wykładnik], lim [treść], fn [argument].

    const g = /** @type {any} */ (typeof window !== 'undefined' ? window : globalThis);
    const node = typeof module !== 'undefined' && module.exports;
    const T = () => g.MATM0_TREE || require('./solve-tree.js');
    const C = () => (g.MATM0_STEPS || require('./math-steps.js'))._core;
    const LIM = () => g.MATM0_LIMITS || (node ? (require('./math-calculus.js'), require('./math-limits.js')) : null);
    const REG = () => g.MATM0_METHODS || require('./solve-methods.js');
    const FA = () => g.MATM0_FACTOR || require('./solve-factor.js');

    /** głęboka kopia drzewa (ten sam węzeł w dwóch miejscach zaznaczyłby się dwa razy) @param {any} x @returns {any} */
    const cl = (x) => Array.isArray(x) ? x.map(cl) : x && typeof x === 'object' ? Object.fromEntries(Object.entries(x).map(([k, v]) => [k, cl(v)])) : x;
    const W = (/** @type {any} */ t) => ({ drzewo: cl(t) });
    const sgn = (/** @type {any} */ r) => r.n < 0n ? -1 : r.n > 0n ? 1 : 0;

    /** P/Q jako drzewo: mianownik z dodatnim przodem, minus przed ułamkiem, mianownik 1 znika @param {any[]} P @param {any[]} Q @param {string} v */
    function frac(P, Q, v) {
        const t = T(), c = C();
        if (sgn(t.lead(Q)) < 0) { P = t.pNeg(P); Q = t.pNeg(Q); }
        if (sgn(t.lead(P)) < 0) return t.neg(frac(t.pNeg(P), Q, v));
        if (t.deg(Q) === 0) return c.eq(Q[0], c.ONE) ? t.polyTree(P, v) : t.div(t.polyTree(P, v), t.N(Q[0]));
        return t.div(t.polyTree(P, v), t.polyTree(Q, v));
    }
    /** 1 + R/Q albo 1 − |R|/Q @param {any[]} R @param {any[]} Q @param {string} v */
    function onePlus(R, Q, v) {
        const t = T(), x = frac(R, Q, v);
        return x.k === 'neg' ? t.sub(t.N(1), x.a) : t.add(t.N(1), x);
    }
    /** wspólne potęgi zmiennej i stały mianownik skrócone @param {any[]} N @param {any[]} D @returns {[any[], any[]]} */
    function simplify(N, D) {
        const t = T(), c = C();
        N = t.trim(N); D = t.trim(D);
        while (N.length > 1 && D.length > 1 && c.isZero(N[0]) && c.isZero(D[0])) { N = N.slice(1); D = D.slice(1); }
        if (t.deg(D) === 0) return [t.pScale(N, c.div(c.ONE, D[0])), [c.ONE]];
        return [N, D];
    }
    /** Σ cᵢ vⁱ⁻ᵏ: dodatnie potęgi, stała, c/vʲ @param {any[]} p @param {number} k @param {string} v */
    function termsOver(p, k, v) {
        const t = T(), c = C();
        /** @type {any} */ let out = null;
        for (let i = p.length - 1; i >= 0; i--) {
            if (c.isZero(p[i])) continue;
            const a = sgn(p[i]) < 0 ? c.neg(p[i]) : p[i], e = i - k;
            const vp = Math.abs(e) === 1 ? t.V(v) : t.pow(t.V(v), t.N(Math.abs(e)));
            const term = e === 0 ? t.N(a) : e > 0 ? (c.eq(a, c.ONE) ? vp : t.mul(t.N(a), vp)) : t.div(t.N(a.n), a.d === 1n ? vp : t.mul(t.N(a.d), vp));
            out = !out ? (sgn(p[i]) < 0 ? t.neg(term) : term) : sgn(p[i]) < 0 ? t.sub(out, term) : t.add(out, term);
        }
        return out || t.N(0);
    }
    /** wynik e^L: e⁰ = 1, e¹ = e @param {any} L */
    function eTo(L) {
        const t = T(), c = C();
        if (c.isZero(L)) return t.N(1);
        if (sgn(L) < 0) return t.div(t.N(1), eTo(c.neg(L))); // jak kalkulator: 1/e⁶, nie e^(−6)
        return c.eq(L, c.ONE) ? t.E() : t.pow(t.E(), t.N(L));
    }
    /** znak wielomianu przy v → ±∞ @param {any[]} p @param {string} t */
    const sAt = (p, t) => { const T0 = T(); return sgn(T0.lead(p)) * (t === '-inf' && T0.deg(p) % 2 ? -1 : 1); };
    const inf = (/** @type {number} */ s) => s < 0 ? '-\\infty' : '\\infty';
    const vWord = (/** @type {string} */ v) => v === 'n' ? 'dużego $n$' : 'dużego $' + v + '$';
    const TGT = (/** @type {any} */ t) => t === 'inf' ? '\\infty' : '-\\infty';

    /**
     * rozpoznanie zadania 1^∞ z klasy natywnej
     * @param {{zadanie: string, tytuł: string}} task
     */
    function analyze(task) {
        if (task.tytuł !== 'Granica' || !LIM()) return null;
        const d = LIM().detect(task.zadanie);
        if (!d || (d.target.at !== 'inf' && d.target.at !== '-inf')) return null;
        const t = T(), c = C();
        let tree;
        try { tree = t.parse(d.src); } catch { return null; }
        if (!tree || tree.k !== 'pow') return null;
        const v = d.v, F = t.ratOf(tree.a, v), G = t.polyOf(tree.b, v);
        if (!F || !G || t.deg(G) < 1 || t.deg(F.P) < 1 || t.deg(F.P) !== t.deg(F.Q) || !c.eq(t.lead(F.P), t.lead(F.Q))) return null;
        const R = t.pSub(F.P, F.Q);
        if (t.deg(R) < 0) return null;
        const N = t.pMul(G, R), D = F.Q;
        if (t.deg(N) > t.deg(D)) return null; // wykładnik → ±∞: wynik 0 albo ∞ — na razie adapter
        const L = t.deg(N) < t.deg(D) ? c.ZERO : c.div(t.lead(N), t.lead(D));
        return { v, t: d.target.at, f: tree.a, g: tree.b, P: F.P, Q: F.Q, R, G, N, D, L, X: t.lim(v, d.target.at, tree) };
    }
    /** podstawa już w postaci 1 ± a/b @param {any} f */
    const isOnePlus = (f) => (f.k === 'add' || f.k === 'sub') && f.a.k === 'num' && C().eq(f.a.v, C().ONE);

    // ── kroki wspólne ──
    /** @param {any} b @param {any} x */
    function typeStep(b, x) {
        b.krok({ etap: 0, co: 'Sprawdzamy, co wychodzi dla bardzo ' + vWord(x.v), po: W(x.X), relacja: ':', stwierdzenie: true, reguła: 'nieoznaczone',
            dlaczego: 'Podstawa dąży do 1, a wykładnik do $' + inf(sAt(x.G, x.t)) + '$. To [[granice|symbol nieoznaczony]] $1^{\\infty}$: wynik wcale nie musi być równy 1, więc najpierw przekształcamy wyrażenie.' });
    }
    /** n, n² … @param {string} v @param {number} k */
    const vPow = (v, k) => k === 1 ? T().V(v) : T().pow(T().V(v), T().N(k));
    /**
     * strona ułamka podzielona przez vᵏ: iloczyn nawiasów (k = jego stopień) dzielimy nawias po nawiasie, wielomian wyraz po wyrazie
     * @param {{P: any[], F?: any[]|null}} side @param {number} k @param {string} v
     */
    function overPow(side, k, v) {
        const t = T();
        if (!side.F || t.deg(side.P) !== k) return termsOver(side.P, k, v);
        return prodOf(side.F.map((f) => { const d = t.deg(f.p), body = d > 0 ? termsOver(f.p, d, v) : cl(f.tree); return f.e > 1 ? t.pow(body, t.N(f.e)) : body; }));
    }
    /** a · b · c … @param {any[]} xs */
    const prodOf = (xs) => xs.reduce((acc, x) => acc ? T().mul(acc, x) : x, null);
    /** a/b; mianownik 1 znika; minus z przodu licznika wychodzi przed ułamek @param {any} a @param {any} b */
    function fracT(a, b) {
        const t = T(), c = C();
        if (b.k === 'num' && c.eq(b.v, c.ONE)) return a;
        return a.k === 'neg' ? t.neg(t.div(a.a, b)) : t.div(a, b);
    }
    /**
     * cegiełka „najwyższa potęga”: dzielimy licznik i mianownik przez vᵏ, potem wyrazy z v na dole dążą do 0 → liczba L.
     * Wspólna dla 1^∞ (wykładnik pod e^…), ∞/∞ i ∞ − ∞. `pre` = ścieżka do węzła lim w bieżącym wyrażeniu.
     * @param {any} b @param {{cur: any, wrap: (e: any) => any, pre: number[], num: any, den: any, v: string, t: any, src?: string, L: any, etap: number, co: string}} o
     */
    function divideByTop(b, o) {
        const t = T(), v = o.v, k = t.deg(o.den.P);
        const body = fracT(overPow(o.num, k, v), overPow(o.den, k, v));
        const vk = k === 1 ? v : v + '^{' + k + '}';
        const po1 = o.wrap(t.lim(v, o.t, body, o.src));
        b.krok({ etap: o.etap, co: 'Dzielimy licznik i mianownik przez $' + vk + '$', przed: W(o.cur), po: W(po1), relacja: '=', zmiana: { gdzie: [o.pre.concat(0)] }, reguła: 'granica-najwyzsza-potega',
            dlaczego: 'Dzielimy przez najwyższą [[potegi|potęgę]] mianownika. Wtedy każdy wyraz z $' + v + '$ ma $' + v + '$ na dole ułamka.' });
        return toNumber(b, Object.assign({}, o, { cur: po1 }));
    }
    /** krok „wyrazy z v na dole dążą do 0”: lim … = L @param {any} b @param {{cur: any, wrap: (e: any) => any, pre: number[], v: string, L: any, etap: number, co: string}} o */
    function toNumber(b, o) {
        const t = T(), v = o.v, po = o.wrap(t.N(o.L));
        b.krok({ etap: o.etap, co: 'Wyrazy z $' + v + '$ w mianowniku dążą do 0', przed: W(o.cur), po: W(po), relacja: '=', zmiana: { gdzie: [o.pre] }, reguła: 'granica-ilorazu',
            dlaczego: 'Ułamek $\\frac{c}{' + v + '}$ dla bardzo dużego $' + v + '$ jest bliski 0. Zostają same liczby, więc ' + o.co + ' to $' + texR(o.L) + '$.' });
        return po;
    }
    /**
     * granica wykładnika e^{lim N/D} aż do liczby + krok „Wynik”
     * @param {any} b @param {any} x analiza @param {any} cur bieżące wyrażenie (drzewo) @param {any} expTree wykładnik pod lim przed rachunkiem
     * @param {number} etap @param {number} last etap kroku „Wynik”
     */
    function finish(b, x, cur, expTree, etap, last) {
        const t = T(), c = C(), v = x.v;
        const [Ns, Ds] = simplify(x.N, x.D);
        const wrap = (/** @type {any} */ e) => t.pow(t.E(), e);
        const L = x.L;
        const step = (/** @type {any} */ k) => { const po = k.po.drzewo; b.krok(Object.assign({ etap, przed: W(cur), relacja: '=' }, k)); cur = po; };
        if (t.deg(Ds) === 0) { // po skróceniu zostaje liczba
            step({ co: 'Mnożymy i skracamy', po: W(wrap(t.N(L))), zmiana: { gdzie: [[1]] }, reguła: 'mnozenie-ulamkow',
                dlaczego: 'Po pomnożeniu ' + (v === 'n' ? '$n$' : '$' + v + '$') + ' się skraca i w wykładniku zostaje sama liczba, a [[granice|granica liczby]] to ta liczba.' });
        } else {
            const fr = frac(Ns, Ds, v);
            if (t.treeText(fr) !== t.treeText(expTree)) {
                step({ co: 'Mnożymy ułamki', po: W(wrap(t.lim(v, x.t, fr))), zmiana: { gdzie: [[1, 0]] }, reguła: 'mnozenie-ulamkow',
                    dlaczego: 'Zapisujemy wykładnik jako jeden [[ulamki|ułamek]]: licznik razy licznik, mianownik razy mianownik.' });
            }
            divideByTop(b, { cur, wrap, pre: [1], num: { P: Ns }, den: { P: Ds }, v, t: x.t, L, etap, co: 'granica wykładnika' });
        }
        const res = eTo(L);
        b.krok({ etap: last, co: 'Wynik', przed: W(x.X), po: W(res), relacja: '=', stwierdzenie: true,
            dlaczego: 'Granica typu $1^{\\infty}$ wyszła równa $' + g.MATM0_TEX.treeToLatex(res) + '$. Sprawdzenie na liczbach jest niżej.' });
        b.wynik(W(res));
    }
    /** liczba wymierna w LaTeX @param {any} r */
    const texR = (r) => (r.n < 0n ? '-' : '') + (r.d === 1n ? String(r.n < 0n ? -r.n : r.n) : '\\frac{' + (r.n < 0n ? -r.n : r.n) + '}{' + r.d + '}');
    /** e^{lim g·ln f} — wspólny początek sposobów z logarytmem @param {any} b @param {any} x */
    function logStep(b, x) {
        const t = T();
        const po = t.pow(t.E(), t.lim(x.v, x.t, t.mul(cl(x.g), t.fn('ln', cl(x.f)))));
        b.krok({ etap: 0, co: 'Zapisujemy potęgę przez $e$ i logarytm', przed: W(x.X), po: W(po), relacja: '=', reguła: 'potega-przez-e', zmiana: { gdzie: [[1, 0]] },
            dlaczego: 'Każdą dodatnią liczbę można zapisać jako $e$ do potęgi jej [[ln|logarytmu naturalnego]]. Wykładnik z góry schodzi wtedy przed logarytm jako mnożnik.' });
        return po;
    }

    // ── sposoby ──
    /** @type {any[]} */
    const METHODS = [
        {
            id: 'n-dorabianie-jedynki', nazwa: 'Dorabianie jedynki', rodzaj: 'studia', polecany: true, dział: 'granice',
            opis: 'Zapisujemy podstawę jako $1+\\frac{1}{a_n}$ i korzystamy z tego, że $\\left(1+\\frac{1}{a_n}\\right)^{a_n}\\to e$.',
            plan: ['Jedynka w podstawie', 'Liczba e', 'Wykładnik'],
            pasuje: analyze,
            rozwiąż(/** @type {any} */ x, /** @type {any} */ b) {
                const t = T(), v = x.v;
                typeStep(b, x);
                let cur = x.X;
                const base1 = onePlus(x.R, x.Q, v);
                if (!isOnePlus(x.f)) {
                    const num = sgn(t.lead(x.R)) < 0 ? t.sub(t.polyTree(x.Q, v), t.polyTree(t.pNeg(x.R), v)) : t.add(t.polyTree(x.Q, v), t.polyTree(x.R, v));
                    const po = t.lim(v, x.t, t.pow(cl(base1), cl(x.g)));
                    b.krok({ etap: 0, co: 'Wyciągamy jedynkę z ułamka', przed: W(cur), po: W(po), relacja: '=', reguła: 'dzielenie-sumy', zmiana: { gdzie: [[0, 0]], jak: [
                        { etap: 0, co: 'Zapisujemy licznik jako mianownik plus reszta', przed: W(x.f), po: W(t.div(num, t.polyTree(x.Q, v))), relacja: '=', reguła: 'dzielenie-sumy',
                            dlaczego: 'Licznik i mianownik różnią się o $' + g.MATM0_TEX.treeToLatex(frac(x.R, [C().ONE], v)) + '$, więc dopisujemy mianownik i resztę.' },
                        { etap: 0, co: 'Rozbijamy ułamek na dwa', przed: W(t.div(num, t.polyTree(x.Q, v))), po: W(base1), relacja: '=', reguła: 'dzielenie-sumy',
                            dlaczego: 'Mianownik podzielony przez siebie daje 1, zostaje jedynka i mały [[ulamki|ułamek]].' }] },
                        dlaczego: 'Podstawa dąży do 1, więc wyciągamy z niej tę jedynkę. Zostaje mały dodatek, który dąży do 0.' });
                    cur = po;
                }
                const aT = frac(x.Q, x.R, v);
                const inner = t.add(t.N(1), t.div(t.N(1), cl(aT)));
                const fr0 = frac(x.R, x.Q, v);
                if (!(fr0.k === 'div' && fr0.a.k === 'num' && C().eq(fr0.a.v, C().ONE))) {
                    const po = t.lim(v, x.t, t.pow(cl(inner), cl(x.g)));
                    b.krok({ etap: 0, co: 'Odwracamy resztę, żeby w liczniku była jedynka', przed: W(cur), po: W(po), relacja: '=', reguła: 'dzielenie-ulamkow', zmiana: { gdzie: [[0, 0, 1]] },
                        wiązania: { a: W(aT) },
                        dlaczego: 'Wzór na liczbę [[e|e]] potrzebuje postaci $1+\\frac{1}{a_n}$. Dzielenie przez [[ulamki|ułamek]] to mnożenie przez odwrotność, więc $a_n=' + g.MATM0_TEX.treeToLatex(aT) + '$.' });
                    cur = po;
                }
                const expo = t.mul(cl(x.g), cl(frac(x.R, x.Q, v))); // g · (R/Q): czytelniej i SymPy czyta
                const po3 = t.lim(v, x.t, t.pow(t.pow(cl(inner), cl(aT)), expo));
                b.krok({ etap: 1, co: 'Mnożymy wykładnik przez 1, żeby pojawiło się $a_n$', przed: W(cur), po: W(po3), relacja: '=', reguła: 'e', regułaGdzie: [0, 0], zmiana: { gdzie: [[0, 1]] },
                    wiązania: { a: W(aT) },
                    dlaczego: 'Wykładnik zapisujemy jako $a_n$ razy to, co trzeba dopisać, żeby nic się nie zmieniło: $a_n\\cdot\\frac{1}{a_n}=1$. To [[potegi|potęga potęgi]].' });
                const po4 = t.pow(t.E(), t.lim(v, x.t, cl(expo)));
                b.krok({ etap: 1, co: 'Środek dąży do $e$, zostaje wykładnik', przed: W(po3), po: W(po4), relacja: '=', reguła: 'e', zmiana: { gdzie: [[0]] },
                    dlaczego: 'Bo $a_n\\to ' + inf(sAt(x.Q, x.t) * sAt(x.R, x.t)) + '$, a $\\left(1+\\frac{1}{a_n}\\right)^{a_n}\\to$ [[e|liczba e]]. Liczymy jeszcze granicę wykładnika.' });
                finish(b, x, po4, expo, 2, 2);
            },
        },
        {
            id: 'n-wzor-skrocony', nazwa: 'Wzór skrócony', rodzaj: 'studia', dział: 'granice',
            opis: 'Od razu liczymy granicę wykładnika $g\\cdot(f-1)$ ze wzoru $\\lim f^{g}=e^{\\lim g(f-1)}$.',
            plan: ['Wzór', 'Wykładnik'],
            pasuje: analyze,
            rozwiąż(/** @type {any} */ x, /** @type {any} */ b) {
                const t = T(), v = x.v;
                typeStep(b, x);
                const po1 = t.pow(t.E(), t.lim(v, x.t, t.mul(cl(x.g), t.sub(cl(x.f), t.N(1)))));
                b.krok({ etap: 0, co: 'Używamy wzoru dla typu $1^{\\infty}$', przed: W(x.X), po: W(po1), relacja: '=', reguła: 'e-skrocony', zmiana: { gdzie: [[1, 0]] },
                    wiązania: { f: W(x.f), g: W(x.g) },
                    dlaczego: 'Gdy podstawa $f\\to 1$, a wykładnik $g\\to\\pm\\infty$, granica to $e$ do potęgi granicy $g\\cdot(f-1)$. To skrót [[e|wzoru na liczbę e]].' });
                const expo = t.mul(cl(x.g), frac(x.R, x.Q, v));
                const po2 = t.pow(t.E(), t.lim(v, x.t, cl(expo)));
                b.krok({ etap: 1, co: 'Odejmujemy 1 od podstawy', przed: W(po1), po: W(po2), relacja: '=', reguła: 'wspolny-mianownik', zmiana: { gdzie: [[1, 0, 1]], jak: [
                    { etap: 1, co: 'Sprowadzamy do wspólnego mianownika', przed: W(t.sub(cl(x.f), t.N(1))), po: W(frac(x.R, x.Q, v)), relacja: '=', reguła: 'wspolny-mianownik',
                        dlaczego: 'Jedynka to mianownik przez mianownik. Odejmujemy liczniki i [[nawiasy|opuszczamy nawias]] z minusem.' }] },
                    dlaczego: 'Liczymy $f-1$ jako jeden [[ulamki|ułamek]].' });
                finish(b, x, po2, expo, 1, 1);
            },
        },
        {
            id: 'n-dwie-granice-z-e', nazwa: 'Dwie granice z e', rodzaj: 'studia', dział: 'granice',
            opis: 'Dzielimy licznik i mianownik przez $n$: powstają dwie potęgi, a każda dąży do $e$ do jakiejś potęgi.',
            plan: ['Dwie potęgi', 'Liczba e'],
            pasuje(/** @type {any} */ task) {
                const x = analyze(task), t = T(), c = C();
                // tylko podstawa wpisana jako ułamek liniowy przez liniowy, wykładnik p·n (jak w starym sposobie)
                if (!x || x.f.k !== 'div' || t.deg(x.P) !== 1 || t.deg(x.G) !== 1 || !c.isZero(x.G[0])) return null;
                return x;
            },
            rozwiąż(/** @type {any} */ x, /** @type {any} */ b) {
                const t = T(), c = C(), v = x.v, a = x.P[1];
                const beta = c.div(x.P[0], a), gamma = c.div(x.Q[0], a), p = x.G[1];
                typeStep(b, x);
                const one = (/** @type {any} */ r) => { // 1 ± r/v
                    const m = sgn(r) < 0 ? c.neg(r) : r;
                    const q = t.div(t.N(m.n), m.d === 1n ? t.V(v) : t.mul(t.N(m.d), t.V(v)));
                    return sgn(r) < 0 ? t.sub(t.N(1), q) : t.add(t.N(1), q);
                };
                const part = (/** @type {any} */ r) => c.isZero(r) ? t.N(1) : t.pow(one(r), cl(x.g));
                const solo = c.isZero(gamma); // mianownik to samo a·n: jedna potęga
                const po1 = t.lim(v, x.t, solo ? part(beta) : t.div(part(beta), part(gamma)));
                const av = c.eq(a, c.ONE) ? v : texR(a) + v;
                b.krok({ etap: 0, co: 'Dzielimy licznik i mianownik przez $' + av + '$', przed: W(x.X), po: W(po1), relacja: '=', reguła: 'granica-najwyzsza-potega', zmiana: { gdzie: [[0]] },
                    dlaczego: 'Po podzieleniu licznik i mianownik mają postać $1+\\frac{c}{' + v + '}$. Potęga [[ulamki|ułamka]] to iloraz potęg, więc powstają dwie osobne potęgi.' });
                const ep = (/** @type {any} */ r) => c.isZero(r) ? t.N(1) : t.pow(t.E(), t.N(c.mul(r, p)));
                const po2 = solo ? ep(beta) : t.div(ep(beta), ep(gamma));
                b.krok({ etap: 1, co: solo ? 'Potęga dąży do $e$' : 'Każda potęga dąży do $e$', przed: W(po1), po: W(po2), relacja: '=', reguła: 'e', zmiana: { gdzie: solo ? [[]] : [[0], [1]] },
                    dlaczego: 'Znana granica: $\\left(1+\\frac{c}{' + v + '}\\right)^{' + v + '}\\to e^{c}$, a wykładnik ' + texR(p) + v + ' mnoży tę potęgę [[e|liczby e]].' });
                const po3 = t.pow(t.E(), t.N(x.L));
                if (!solo && !c.isZero(beta)) b.krok({ etap: 1, co: 'Dzielimy potęgi o tej samej podstawie', przed: W(po2), po: W(po3), relacja: '=', reguła: 'iloraz-poteg', zmiana: { gdzie: [[1]] },
                    dlaczego: 'Przy dzieleniu [[potegi|potęg]] o tej samej podstawie wykładniki odejmujemy.' });
                const res = eTo(x.L);
                b.krok({ etap: 1, co: 'Wynik', przed: W(x.X), po: W(res), relacja: '=', stwierdzenie: true,
                    dlaczego: 'Granica typu $1^{\\infty}$ wyszła równa $' + g.MATM0_TEX.treeToLatex(res) + '$. Sprawdzenie na liczbach jest niżej.' });
                b.wynik(W(res));
            },
        },
        {
            id: 'n-logarytm-lhospital', nazwa: "Logarytm i de l'Hospital", rodzaj: 'studia', dział: 'granice',
            opis: 'Zapisujemy potęgę przez $e^{g\\ln f}$, robimy z wykładnika ułamek $\\left[\\frac{0}{0}\\right]$ i stosujemy regułę de l\'Hospitala.',
            plan: ['Logarytm', "de l'Hospital", 'Wykładnik'],
            pasuje: analyze,
            rozwiąż(/** @type {any} */ x, /** @type {any} */ b) {
                const t = T(), c = C(), u = x.v === 'n' ? 'x' : x.v;
                typeStep(b, x);
                const po1 = logStep(b, x);
                const fx = t.ratTree({ P: x.P, Q: x.Q }, u), gx = t.polyTree(x.G, u);
                const po2 = t.pow(t.E(), t.lim(u, x.t, t.div(t.fn('ln', cl(fx)), t.div(t.N(1), cl(gx)))));
                b.krok({ etap: 0, co: 'Robimy ułamek $\\left[\\frac{0}{0}\\right]$' + (u !== x.v ? ' i przechodzimy do zmiennej $x$' : ''), przed: W(po1), po: W(po2), relacja: '=', reguła: 'dzielenie-ulamkow', zmiana: { gdzie: [[1, 0]] },
                    dlaczego: 'Mnożenie przez $g$ to dzielenie przez $\\frac{1}{g}$. Teraz licznik $\\ln f\\to\\ln 1=0$ i mianownik $\\frac{1}{g}\\to 0$.'
                        + (u !== x.v ? ' Reguła de l\'Hospitala działa dla funkcji, więc zamiast $n$ piszemy $x$; granica funkcji przy $x\\to\\infty$ daje tę samą granicę ciągu.' : '') });
                const dP = t.pDer(x.P), dQ = t.pDer(x.Q), dG = t.pDer(x.G);
                const top = t.sub(t.div(t.polyTree(dP, u), t.polyTree(x.P, u)), t.div(t.polyTree(dQ, u), t.polyTree(x.Q, u)));
                const bot = t.neg(t.div(t.polyTree(dG, u), t.pow(cl(gx), t.N(2))));
                const po3 = t.pow(t.E(), t.lim(u, x.t, t.div(top, bot)));
                b.krok({ etap: 1, co: "Stosujemy regułę de l'Hospitala", przed: W(po2), po: W(po3), relacja: '=', reguła: 'lhospital', regułaGdzie: [1, 0],
                    wiązania: { f: W(t.fn('ln', fx)), g: W(t.div(t.N(1), gx)) },
                    dlaczego: 'Liczymy [[pochodne|pochodną]] licznika i mianownika osobno: $(\\ln f)\'=\\frac{f\'}{f}$, a $\\ln\\frac{P}{Q}=\\ln P-\\ln Q$.' });
                // −g²(P′Q − Q′P) / (g′PQ)
                const Nn = t.pNeg(t.pMul(t.pMul(x.G, x.G), t.pSub(t.pMul(dP, x.Q), t.pMul(dQ, x.P))));
                const Dd = t.pMul(dG, t.pMul(x.P, x.Q));
                const [Ns, Ds] = simplify(Nn, Dd);
                const L2 = t.deg(Ns) < t.deg(Ds) ? c.ZERO : t.deg(Ns) === t.deg(Ds) ? c.div(t.lead(Ns), t.lead(Ds)) : null;
                if (!L2 || !c.eq(L2, x.L)) throw new Error('de l\'Hospital: inna granica wykładnika');
                const fr = frac(Ns, Ds, u);
                const po4 = t.pow(t.E(), t.lim(u, x.t, fr));
                b.krok({ etap: 1, co: 'Upraszczamy ułamek piętrowy', przed: W(po3), po: W(po4), relacja: '=', reguła: 'dzielenie-ulamkow', zmiana: { gdzie: [[1, 0]] },
                    dlaczego: 'Licznik sprowadzamy do wspólnego mianownika, a dzielenie przez [[ulamki|ułamek]] zamieniamy na mnożenie przez odwrotność.' });
                finish(b, Object.assign({}, x, { v: u, N: Ns, D: Ds }), po4, fr, 2, 2);
            },
        },
        {
            id: 'n-logarytm-ln1t', nazwa: 'Logarytm i ln(1+t)/t', rodzaj: 'studia', dział: 'granice',
            opis: 'Zapisujemy potęgę przez $e^{g\\ln f}$ i korzystamy ze znanej granicy $\\frac{\\ln(1+t)}{t}\\to 1$.',
            plan: ['Logarytm', 'Znana granica', 'Wykładnik'],
            pasuje: analyze,
            rozwiąż(/** @type {any} */ x, /** @type {any} */ b) {
                const t = T(), v = x.v;
                typeStep(b, x);
                let cur = logStep(b, x);
                const base1 = onePlus(x.R, x.Q, v);
                if (!isOnePlus(x.f)) {
                    const po = t.pow(t.E(), t.lim(v, x.t, t.mul(cl(x.g), t.fn('ln', cl(base1)))));
                    b.krok({ etap: 0, co: 'Wyciągamy jedynkę z ułamka', przed: W(cur), po: W(po), relacja: '=', reguła: 'dzielenie-sumy', zmiana: { gdzie: [[1, 0, 1, 0]] },
                        dlaczego: 'Podstawa dąży do 1, więc zapisujemy ją jako $1+t$, gdzie $t$ dąży do 0.' });
                    cur = po;
                }
                const tT = frac(x.R, x.Q, v);
                const po2 = t.pow(t.E(), t.lim(v, x.t, t.mul(t.mul(cl(x.g), cl(tT)), t.div(t.fn('ln', cl(base1)), cl(tT)))));
                b.krok({ etap: 1, co: 'Mnożymy i dzielimy przez $t$', przed: W(cur), po: W(po2), relacja: '=', reguła: 'ln1u', regułaGdzie: [1, 0, 1], zmiana: { gdzie: [[1, 0, 0, 1]] },
                    wiązania: { u: W(tT) },
                    dlaczego: 'Mnożenie i dzielenie przez to samo niczego nie zmienia, a pod [[ln|logarytmem]] powstaje znana granica $\\frac{\\ln(1+t)}{t}$ z $t=' + g.MATM0_TEX.treeToLatex(tT) + '\\to 0$.' });
                const expo = t.mul(cl(x.g), cl(tT));
                const po3 = t.pow(t.E(), t.lim(v, x.t, cl(expo)));
                b.krok({ etap: 1, co: 'Używamy granicy $\\frac{\\ln(1+t)}{t}\\to 1$', przed: W(po2), po: W(po3), relacja: '=', reguła: 'ln1u', zmiana: { gdzie: [[1, 0]] },
                    dlaczego: 'Gdy $t\\to 0$, ułamek $\\frac{\\ln(1+t)}{t}$ dąży do 1, więc w iloczynie zostaje sam wykładnik $g\\cdot t$.' });
                finish(b, x, po3, expo, 2, 2);
            },
        },
    ];
    METHODS.forEach((m) => REG().register(m));

    // ── E2b: granice funkcji wymiernych — ∞/∞ (±∞), 0/0 (w punkcie), ∞ − ∞ ułamków (plan E2b w pliku planu E2) ──
    // Klasa: f wymierna w v (ratOf), cel ±∞ albo liczba wymierna, bez granic jednostronnych, wynik skończony. Reszta → adapter.

    /** iloczyn bez kropki, gdy za potęgą zmiennej stoi nawias: n²(2 + 1/n) @param {any} a @param {any} b */
    const mulImp = (a, b) => Object.assign(T().mul(a, b), b.k === 'add' || b.k === 'sub' ? { implicit: true } : {});
    /** czynniki iloczynu nawiasów: [{p, e, tree}] albo null @param {any} n @param {string} v @returns {any[]|null} */
    function factorsOf(n, v) {
        const t = T(), c = C();
        if (n.k === 'mul') { const a = factorsOf(n.a, v), b = factorsOf(n.b, v); return a && b ? a.concat(b) : null; }
        if (n.k === 'pow' && n.b.k === 'num' && c.isInt(n.b.v) && n.b.v.n >= 1n && n.b.v.n <= 12n) {
            const p = t.polyOf(n.a, v);
            return p ? [{ p, e: Number(n.b.v.n), tree: n.a }] : null;
        }
        const p = t.polyOf(n, v);
        return p ? [{ p, e: 1, tree: n }] : null;
    }
    /** strona ułamka: drzewo, wielomian po wymnożeniu, czynniki (gdy to iloczyn nawiasów) @param {any} n @param {string} v */
    function sideOf(n, v) {
        const P = T().polyOf(n, v);
        if (!P) return null;
        const F = factorsOf(n, v);
        const prod = !!F && F.filter((f) => T().deg(f.p) >= 1).length > 0 && (F.length > 1 || F[0].e > 1);
        return { tree: n, P, F: prod ? F : null };
    }
    /** granica P/Q (dokładnie): liczba wymierna albo null (nieskończoność, brak granicy) @param {any[]} P @param {any[]} Q @param {any} x */
    function ratLimit(P, Q, x) {
        const t = T(), c = C();
        if (x.atInf) return t.deg(P) < t.deg(Q) ? c.ZERO : t.deg(P) === t.deg(Q) ? c.div(t.lead(P), t.lead(Q)) : null;
        const [mP, P1] = t.pMult(P, x.a), [mQ, Q1] = t.pMult(Q, x.a);
        if (t.deg(P) < 0) return c.ZERO;
        if (mP < mQ) return null;
        return mP > mQ ? c.ZERO : c.div(t.pAt(P1, x.a), t.pAt(Q1, x.a));
    }
    /** składniki sumy ze znakiem: a − b + c → [{s: 1, n: a}, {s: −1, n: b}, {s: 1, n: c}] @param {any} n @param {number} [s] @returns {{s: number, n: any}[]} */
    const termsOf = (n, s = 1) => n.k === 'add' ? termsOf(n.a, s).concat(termsOf(n.b, s)) : n.k === 'sub' ? termsOf(n.a, s).concat(termsOf(n.b, -s))
        : n.k === 'neg' ? termsOf(n.a, -s) : [{ s, n }];

    /** rozpoznanie granicy wymiernej @param {{zadanie: string, tytuł: string}} task */
    function analyzeRat(task) {
        if (task.tytuł !== 'Granica' || !LIM()) return null;
        const d = LIM().detect(task.zadanie);
        if (!d || d.target.side) return null;
        const t = T(), c = C(), v = d.v, atInf = d.target.at === 'inf' || d.target.at === '-inf';
        let tree, a = null;
        try {
            tree = t.parse(d.src);
            if (!atInf) { const p = t.polyOf(t.parse(String(d.target.src != null ? d.target.src : d.target.at)), 'ζ'); a = p && t.deg(p) <= 0 ? p[0] : null; }
        } catch { return null; }
        if (!tree || (!atInf && !a)) return null;
        const F = t.ratOf(tree, v);
        if (!F || t.deg(F.Q) < 0) return null;
        const x = /** @type {any} */ ({ v, atInf, t: atInf ? d.target.at : a, src: atInf ? undefined : String(d.target.src != null ? d.target.src : d.target.at), a, tree, P: F.P, Q: F.Q });
        x.X = t.lim(v, x.t, tree, x.src);
        const L = ratLimit(F.P, F.Q, x);
        if (!L) return null;
        x.L = L;
        if (tree.k === 'div') {
            const num = sideOf(tree.a, v), den = sideOf(tree.b, v);
            if (!num || !den) return null;
            x.num = num; x.den = den;
            if (atInf && t.deg(num.P) >= 1 && t.deg(den.P) >= 1) x.kind = 'inf/inf';
            else if (!atInf && t.deg(num.P) >= 1 && t.deg(den.P) >= 1 && c.isZero(t.pAt(num.P, a)) && c.isZero(t.pAt(den.P, a))) x.kind = '0/0';
            else return null;
            return x;
        }
        if (tree.k === 'add' || tree.k === 'sub') {
            const terms = termsOf(tree).map((q) => {
                const n = q.n.k === 'div' ? q.n : null;
                const top = n ? t.polyOf(n.a, v) : t.polyOf(q.n, v), bot = n ? t.polyOf(n.b, v) : [c.ONE];
                return top && bot ? { s: q.s, num: n ? n.a : q.n, den: n ? n.b : null, P: top, Q: bot } : null;
            });
            if (terms.some((q) => !q)) return null;
            // ∞ − ∞: co najmniej dwa składniki uciekają do nieskończoności (w ±∞ z przeciwnymi znakami, w punkcie — bieguny)
            const wild = terms.filter((q) => atInf ? t.deg(q.P) > t.deg(q.Q) : c.isZero(t.pAt(q.Q, a)) && !c.isZero(t.pAt(q.P, a)));
            const sg = new Set(wild.map((q) => q.s * sAt(q.P, x.t) * sAt(q.Q, x.t)));
            if (wild.length < 2 || (atInf && sg.size < 2) || !terms.some((q) => q.den)) return null;
            x.kind = 'inf-inf'; x.terms = terms;
            return x;
        }
        return null;
    }
    const tgtTex = (/** @type {any} */ x) => x.atInf ? TGT(x.t) : x.src && !/\//.test(x.src) ? x.src.replace('.', '{,}') : texR(x.a);
    const tex = (/** @type {any} */ n) => g.MATM0_TEX.treeToLatex(n);
    /** krok-diagnoza: jaki symbol wychodzi @param {any} b @param {any} x */
    function ratTypeStep(b, x) {
        const v = x.v, t = T(), c = C();
        const co = x.atInf ? 'Sprawdzamy, co wychodzi ' + (x.t === 'inf' ? 'dla bardzo ' + vWord(v) : 'dla $' + v + '\\to-\\infty$') : 'Sprawdzamy, co wychodzi po wstawieniu $' + v + '=' + tgtTex(x) + '$';
        const sym = '[[granice|symbol nieoznaczony]]';
        let dl;
        if (x.kind === 'inf/inf') dl = 'Licznik dąży do $' + inf(sAt(x.num.P, x.t)) + '$, a mianownik do $' + inf(sAt(x.den.P, x.t)) + '$. To ' + sym + ' $\\left[\\frac{\\infty}{\\infty}\\right]$: wyniku nie widać od razu, więc najpierw przekształcamy ułamek.';
        else if (x.kind === '0/0') dl = 'Licznik i mianownik dają 0. To ' + sym + ' $\\left[\\frac{0}{0}\\right]$: wynik może być dowolny, więc najpierw przekształcamy ułamek.';
        else dl = (x.atInf ? 'Składniki rosną bez końca, a mają przeciwne znaki.' : 'Mianowniki dążą do 0, więc ułamki uciekają do nieskończoności.') + ' To ' + sym + ' $\\left[\\infty-\\infty\\right]$: wynik zależy od tego, co szybciej rośnie, więc łączymy ułamki w jeden.';
        void t; void c;
        b.krok({ etap: 0, co, po: W(x.X), relacja: ':', stwierdzenie: true, reguła: 'nieoznaczone', dlaczego: dl });
    }
    /** krok „Wynik” @param {any} b @param {any} x @param {number} etap */
    function ratResult(b, x, etap) {
        const res = T().N(x.L);
        b.krok({ etap, co: 'Wynik', przed: W(x.X), po: W(res), relacja: '=', stwierdzenie: true,
            dlaczego: 'Granica wyszła równa $' + texR(x.L) + '$. Sprawdzenie na liczbach jest niżej.' });
        b.wynik(W(res));
    }
    /** wyłączenie najwyższej potęgi ze strony: {po, K, body, jak[]} @param {any} S @param {string} v @param {string} gdzie „w liczniku” */
    function pullSide(S, v, gdzie) {
        const t = T(), K = t.deg(S.P);
        if (!S.F) {
            const body = termsOver(S.P, K, v);
            if (body.k === 'num' || (body.k === 'neg' && body.a.k === 'num')) return { po: cl(S.tree), K, body, jak: [] }; // jednomian: nic do wyłączania
            const po = mulImp(vPow(v, K), body);
            return { po, K, body, jak: [{ etap: 0, co: 'Wyłączamy $' + (K === 1 ? v : v + '^{' + K + '}') + '$ ' + gdzie, przed: W(S.tree), po: W(po), relacja: '=', reguła: 'wylaczanie-przed-nawias',
                dlaczego: 'Każdy wyraz dzielimy przez $' + (K === 1 ? v : v + '^{' + K + '}') + '$ i zapisujemy ją raz przed [[nawiasy|nawiasem]].' }] };
        }
        const pieces = S.F.map((/** @type {any} */ f) => {
            const d = t.deg(f.p), body = d > 0 ? termsOver(f.p, d, v) : cl(f.tree);
            const piece = d > 0 ? mulImp(vPow(v, d), body) : body;
            return { mid: f.e > 1 ? t.pow(piece, t.N(f.e)) : piece, body: f.e > 1 ? t.pow(cl(body), t.N(f.e)) : cl(body) };
        });
        const mid = prodOf(pieces.map((q) => q.mid)), body = prodOf(pieces.map((q) => q.body));
        const po = t.mul(vPow(v, K), body);
        const vk = K === 1 ? v : v + '^{' + K + '}';
        return { po, K, body, jak: [
            { etap: 0, co: 'Wyłączamy $' + v + '$ z każdego nawiasu ' + gdzie, przed: W(S.tree), po: W(mid), relacja: '=', reguła: 'wylaczanie-przed-nawias',
                dlaczego: 'W każdym [[nawiasy|nawiasie]] dzielimy wyrazy przez najwyższą potęgę $' + v + '$ w tym nawiasie i wypisujemy ją przed nawias.' },
            { etap: 0, co: 'Zbieramy potęgi $' + v + '$ przed całość', przed: W(mid), po: W(po), relacja: '=', reguła: 'potega-iloczynu',
                dlaczego: 'Iloczyn podnosimy do [[potegi|potęgi]] czynnik po czynniku, a potęgi $' + v + '$ mnożymy, dodając wykładniki. Razem wychodzi $' + vk + '$.' }] };
    }
    /** wariant „Wyłączamy przed nawias”: wyłączenie, skrócenie, liczba @param {any} b @param {any} x */
    function pullOutSteps(b, x) {
        const t = T(), v = x.v;
        const n = pullSide(x.num, v, 'w liczniku'), d = pullSide(x.den, v, 'w mianowniku');
        const po1 = t.lim(v, x.t, t.div(n.po, d.po));
        const gdzie = [];
        if (n.jak.length) gdzie.push([0, 0]);
        if (d.jak.length) gdzie.push([0, 1]);
        const same = n.K === d.K, vk = (/** @type {number} */ k) => k === 1 ? v : v + '^{' + k + '}';
        if (gdzie.length) b.krok({ etap: 1, co: same ? 'Wyłączamy $' + vk(n.K) + '$ przed nawias' : 'Wyłączamy najwyższe potęgi przed nawias', przed: W(x.X), po: W(po1), relacja: '=',
            reguła: 'granica-najwyzsza-potega', zmiana: { gdzie, jak: n.jak.concat(d.jak) },
            dlaczego: 'Z licznika i z mianownika wyciągamy najszybciej rosnącą [[potegi|potęgę]] $' + v + '$. Wtedy w nawiasach zostają liczby i ułamki z $' + v + '$ na dole.' });
        const cur = gdzie.length ? po1 : x.X;
        const rest = d.K - n.K;
        const po2 = t.lim(v, x.t, fracT(cl(n.body), rest > 0 ? (d.body.k === 'num' ? vPow(v, rest) : mulImp(vPow(v, rest), cl(d.body))) : cl(d.body)));
        b.krok({ etap: 1, co: 'Skracamy $' + vk(n.K) + '$', przed: W(cur), po: W(po2), relacja: '=', reguła: 'skracanie-ulamka', zmiana: { gdzie: [[0]] },
            dlaczego: 'Ten sam czynnik w liczniku i w mianowniku skracamy, bo dla dużego $' + v + '$ nie jest zerem.'
                + (rest > 0 ? ' W mianowniku zostaje $' + vk(rest) + '$, bo potęga na dole była wyższa.' : '') });
        toNumber(b, { cur: po2, wrap: (e) => e, pre: [], v, L: x.L, etap: 2, co: 'granica' });
    }


    /**
     * skracanie po rozkładzie: wspólny czynnik z pierwiastkiem a (ten sam nawias na górze i na dole), reszta po skróceniu
     * @param {any} x @param {any[]} sides [licznik, mianownik] z factorSide/hornerSide @returns {any} plan albo null
     */
    function cancelPlan(x, sides) {
        const t = T(), c = C(), F = FA(), [N, D] = sides;
        const hit = (/** @type {any} */ l) => l.c.length === 2 && c.isZero(t.pAt(l.c, x.a));
        const dl = D.leaves.find(hit), nl = N.leaves.find(hit);
        if (!dl || !nl || F.key(dl.c) !== F.key(nl.c)) return null;
        const mD = D.leaves.filter(hit).reduce((s, l) => s + l.n, 0), mN = N.leaves.filter(hit).reduce((s, l) => s + l.n, 0);
        if (mN < mD) return null;
        const drop = (/** @type {any[]} */ ls, /** @type {number} */ m) => ls.map((l) => hit(l) ? { c: l.c, n: l.n } : l).reduce((/** @type {any[]} */ out, l) => {
            if (hit(l) && m > 0) { const cut = Math.min(m, l.n); m -= cut; if (l.n > cut) out.push({ c: l.c, n: l.n - cut }); } else out.push(l);
            return out;
        }, []);
        const nRest = drop(N.leaves, mD), dRest = drop(D.leaves, mD);
        return { N, D, lin: dl.c, m: mD, nRest, dRest,
            numT: F.facTree(N.k, nRest, x.v), denT: F.facTree(D.k, dRest, x.v), pa: F.valueAt(N.k, nRest, x.a), qa: F.valueAt(D.k, dRest, x.a) };
    }
    /** tekst po rozkładzie (do porównania wariantów) @param {any} p */
    const t3 = (p) => T().treeText(p.N.tree) + '|' + T().treeText(p.D.tree);
    /** rozkład → skracanie → podstawienie @param {any} b @param {any} x @param {any} p plan z cancelPlan */
    function factorSteps(b, x, p) {
        const t = T(), F = FA(), v = x.v;
        const po1 = t.lim(v, x.t, t.div(p.N.tree, p.D.tree), x.src);
        const gdzie = [];
        if (p.N.steps.length) gdzie.push([0, 0]);
        if (p.D.steps.length) gdzie.push([0, 1]);
        if (gdzie.length) b.krok({ etap: 1, co: 'Rozkładamy na czynniki', przed: W(x.X), po: W(po1), relacja: '=', reguła: 'skladanie-rozkladu', zmiana: { gdzie, jak: p.N.steps.concat(p.D.steps) },
            dlaczego: 'Licznik i mianownik są zerami dla $' + v + '=' + tgtTex(x) + '$, więc oba mają czynnik z tym pierwiastkiem. Rozkład pokazuje go wprost.' });
        const lp = F.facTree(C().ONE, [{ c: p.lin, n: p.m }], v);
        const po2 = t.lim(v, x.t, fracT(p.numT, p.denT), x.src);
        b.krok({ etap: 1, co: 'Skracamy $' + tex(lp) + '$', przed: W(gdzie.length ? po1 : x.X), po: W(po2), relacja: '=', reguła: 'skracanie-czynnika-w-granicy', zmiana: { gdzie: [[0]] },
            dlaczego: 'Przy $' + v + '\\to ' + tgtTex(x) + '$ nawias $' + tex(F.leafTree(p.lin, v)) + '$ nie jest zerem (zmienna tylko się zbliża), więc wolno go skrócić.' });
        b.krok({ etap: 2, co: 'Podstawiamy $' + v + '=' + tgtTex(x) + '$', przed: W(po2), po: W(t.N(x.L)), relacja: '=', reguła: 'granica-ciaglosc',
            dlaczego: 'Mianownik nie jest już zerem, więc wstawiamy liczbę: $\\frac{' + texR(p.pa) + '}{' + texR(p.qa) + '}=' + texR(x.L) + '$.' });
    }

    /** @type {any[]} */
    const RAT_METHODS = [
        {
            id: 'n-najwyzsza-potega', nazwa: 'Najwyższa potęga', rodzaj: 'szkoła', polecany: true, dział: 'granice', zastępuje: ['Granica'],
            opis: 'Wyciągamy przed nawias najszybciej rosnącą potęgę zmiennej, skracamy ją, a reszta ma postać $\\frac{c}{n}$ i dąży do 0.',
            plan: ['Symbol', 'Najwyższa potęga', 'Liczba'],
            pasuje: (/** @type {any} */ task) => { const x = analyzeRat(task); return x && x.kind === 'inf/inf' ? x : null; },
            rozwiąż(/** @type {any} */ x, /** @type {any} */ b) {
                ratTypeStep(b, x);
                if (x.num.F || x.den.F) pullOutSteps(b, x);
                else b.rozwidlenie('Najwyższą potęgę usuniesz na dwa sposoby',
                    ['Wyłączamy przed nawias', (/** @type {any} */ w) => pullOutSteps(w, x)],
                    ['Dzielimy przez najwyższą potęgę', (/** @type {any} */ w) => divideByTop(w, { cur: x.X, wrap: (e) => e, pre: [], num: x.num, den: x.den, v: x.v, t: x.t, L: x.L, etap: 1, co: 'granica' })]);
                ratResult(b, x, 2);
            },
        },
        {
            id: 'n-rozklad', nazwa: 'Rozkład na czynniki', rodzaj: 'szkoła', polecany: true, dział: 'granice',
            opis: 'Rozkładamy licznik i mianownik na czynniki. Nawias, który zeruje oba, skracamy, a potem wstawiamy liczbę.',
            plan: ['Symbol', 'Rozkład', 'Liczba'],
            pasuje: (/** @type {any} */ task) => { const x = analyzeRat(task); return x && x.kind === '0/0' ? x : null; },
            rozwiąż(/** @type {any} */ x, /** @type {any} */ b) {
                const F = FA(), v = x.v;
                ratTypeStep(b, x);
                const sides = (/** @type {(P: any[], o: any) => any} */ how) => [how(x.num.P, { gdzie: ' w liczniku', etap: 1, name: 'licznik' }), how(x.den.P, { gdzie: ' w mianowniku', etap: 1, name: 'mianownik' })];
                const school = sides((P, o) => F.factorSide(P, v, o)), horner = sides((P, o) => F.hornerSide(P, x.a, v, o));
                const sch = cancelPlan(x, school), hor = cancelPlan(x, horner);
                if (!hor) throw new Error('rozkład: brak wspólnego nawiasu');
                const same = !sch || t3(sch) === t3(hor);
                if (same) factorSteps(b, x, sch || hor);
                else b.rozwidlenie('Rozkład policzysz na dwa sposoby', ['Zwykły rozkład', (/** @type {any} */ w) => factorSteps(w, x, sch)], ['Schemat Hornera', (/** @type {any} */ w) => factorSteps(w, x, hor)]);
                ratResult(b, x, 2);
            },
        },
        {
            id: 'n-lhospital-wymierna', nazwa: "de l'Hospital", rodzaj: 'studia', dział: 'granice',
            bezLiczb: "reguła de l'Hospitala zmienia granicę (pochodne), a nie samo wyrażenie, więc kroków nie da się sprawdzić jednym podstawieniem",
            opis: 'Liczymy osobno pochodną licznika i mianownika, aż symbol nieoznaczony zniknie.',
            plan: ['Symbol', "de l'Hospital", 'Liczba'],
            pasuje(/** @type {any} */ task) {
                const x = analyzeRat(task), t = T();
                if (!x || (x.kind !== '0/0' && x.kind !== 'inf/inf')) return null;
                if (x.kind === 'inf/inf' && Math.max(t.deg(x.num.P), t.deg(x.den.P)) > 3) return null; // wyżej: zbyt wiele pochodnych, lepsza najwyższa potęga
                return x;
            },
            rozwiąż(/** @type {any} */ x, /** @type {any} */ b) {
                const t = T(), c = C();
                ratTypeStep(b, x);
                let cur = x.X, P = x.num.P, Q = x.den.P;
                const u = x.atInf && x.v === 'n' ? 'x' : x.v;
                const pt = t.polyTree(P, x.v), qt = t.polyTree(Q, x.v);
                const chg = [];
                if (t.treeText(pt) !== t.treeText(x.num.tree)) chg.push([0, 0]);
                if (t.treeText(qt) !== t.treeText(x.den.tree)) chg.push([0, 1]);
                if (chg.length) {
                    const po = t.lim(x.v, x.t, t.div(pt, qt), x.src);
                    b.krok({ etap: 0, co: 'Wymnażamy nawiasy', przed: W(cur), po: W(po), relacja: '=', reguła: 'opuszczanie-nawiasow', zmiana: { gdzie: chg },
                        dlaczego: 'Pochodną wielomianu najłatwiej policzyć wyraz po wyrazie, więc najpierw [[nawiasy|opuszczamy nawiasy]] i redukujemy wyrazy podobne.' });
                    cur = po;
                }
                if (u !== x.v) {
                    const po = t.lim(u, x.t, t.div(t.polyTree(P, u), t.polyTree(Q, u)));
                    b.krok({ etap: 0, co: 'Przechodzimy do funkcji zmiennej $x$', przed: W(cur), po: W(po), relacja: '=', reguła: 'podstawienie-w-granicy',
                        dlaczego: 'Reguła de l\'Hospitala działa dla funkcji, a nie dla ciągów. Gdy granica funkcji przy $x\\to\\infty$ istnieje, ciąg dąży do tego samego.' });
                    cur = po;
                }
                const sym = x.kind === '0/0' ? '\\left[\\frac{0}{0}\\right]' : '\\left[\\frac{\\infty}{\\infty}\\right]';
                const still = () => x.atInf ? t.deg(P) >= 1 && t.deg(Q) >= 1 : c.isZero(t.pAt(P, x.a)) && c.isZero(t.pAt(Q, x.a));
                for (let i = 0; still() && i < 6; i++) {
                    const dP = t.pDer(P), dQ = t.pDer(Q);
                    const po = t.lim(u, x.t, t.div(t.polyTree(dP, u), t.polyTree(dQ, u)), x.src);
                    b.krok({ etap: 1, co: i ? 'Znowu $' + sym + '$, więc stosujemy regułę jeszcze raz' : "Stosujemy regułę de l'Hospitala", przed: W(cur), po: W(po), relacja: '=', reguła: 'lhospital', regułaGdzie: [0],
                        wiązania: { f: W(t.polyTree(P, u)), g: W(t.polyTree(Q, u)) },
                        dlaczego: 'Liczymy [[pochodne|pochodną]] licznika i mianownika osobno: $\\left(' + tex(t.polyTree(P, u)) + '\\right)^{\\prime}=' + tex(t.polyTree(dP, u)) + '$ i $\\left(' + tex(t.polyTree(Q, u)) + '\\right)^{\\prime}=' + tex(t.polyTree(dQ, u)) + '$.' });
                    cur = po; P = dP; Q = dQ;
                }
                if (still()) throw new Error("de l'Hospital: symbol nie zniknął");
                const res = t.N(x.L);
                if (x.atInf) {
                    b.krok({ etap: 2, co: t.deg(P) === 0 && t.deg(Q) === 0 ? 'Zostają same liczby' : 'Liczba przez coś, co rośnie, dąży do 0', przed: W(cur), po: W(res), relacja: '=',
                        reguła: t.deg(Q) === 0 ? 'granica-ilorazu' : 'granice-podstawowe',
                        dlaczego: t.deg(Q) === 0 ? 'W ułamku nie ma już $' + u + '$, więc granica to po prostu ten ułamek: $' + texR(x.L) + '$.' : 'Licznik jest stały, a mianownik rośnie bez końca, więc ułamek jest coraz bliższy 0.' });
                } else {
                    const pa = t.pAt(P, x.a), qa = t.pAt(Q, x.a);
                    b.krok({ etap: 2, co: 'Podstawiamy $' + u + '=' + tgtTex(x) + '$', przed: W(cur), po: W(res), relacja: '=', reguła: 'granica-ciaglosc',
                        dlaczego: 'Mianownik nie jest już zerem, więc wstawiamy liczbę: $\\frac{' + texR(pa) + '}{' + texR(qa) + '}=' + texR(x.L) + '$.' });
                }
                ratResult(b, x, 2);
            },
        },
        {
            id: 'n-wspolny-mianownik', nazwa: 'Wspólny mianownik', rodzaj: 'szkoła', polecany: true, dział: 'granice', zastępuje: ['Granica'],
            opis: 'Łączymy ułamki w jeden, sprowadzając je do wspólnego mianownika. Potem symbol znika po wyłączeniu potęgi albo skróceniu nawiasu.',
            plan: ['Symbol', 'Jeden ułamek', 'Liczba'],
            pasuje: (/** @type {any} */ task) => { const x = analyzeRat(task); return x && x.kind === 'inf-inf' ? x : null; },
            rozwiąż(/** @type {any} */ x, /** @type {any} */ b) {
                const t = T(), c = C(), v = x.v;
                ratTypeStep(b, x);
                // wspólny mianownik = iloczyn różnych mianowników (jak na kartce, bez szukania NWW)
                /** @type {any[]} */ const dens = [];
                for (const q of x.terms) if (q.den && !dens.some((d) => t.treeText(d.tree) === t.treeText(q.den))) dens.push({ tree: q.den, P: q.Q });
                const denTree = prodOf(dens.map((d) => cl(d.tree))), DP = dens.reduce((acc, d) => t.pMul(acc, d.P), [c.ONE]);
                /** @type {any} */ let sum = null, exp = null, NP = [c.ZERO];
                const n = x.terms.length;
                /** @type {number[][]} */ const paths = [];
                x.terms.forEach((/** @type {any} */ q, /** @type {number} */ i) => {
                    const others = dens.filter((d) => !q.den || t.treeText(d.tree) !== t.treeText(q.den));
                    const one = q.num.k === 'num' && c.eq(q.num.v, c.ONE);
                    const parts = (one && others.length ? [] : [cl(q.num)]).concat(others.map((d) => cl(d.tree)));
                    const term = prodOf(parts), poly = others.reduce((acc, d) => t.pMul(acc, d.P), q.P);
                    const ex = parts.length > 1 ? t.polyTree(poly, v) : cl(term);
                    // ścieżka składnika w liczniku: łańcuch (((t0 ± t1) ± t2) …), minus przed pierwszym to węzeł neg
                    if (parts.length > 1) paths.push([0].concat(Array(Math.max(0, n - 1 - Math.max(i, 1))).fill(0), i ? [1] : (n > 1 ? [0] : []), !i && q.s < 0 ? [0] : []));
                    sum = !sum ? (q.s < 0 ? t.neg(term) : term) : q.s < 0 ? t.sub(sum, term) : t.add(sum, term);
                    exp = !exp ? (q.s < 0 ? t.neg(ex) : ex) : q.s < 0 ? t.sub(exp, ex) : t.add(exp, ex);
                    NP = t.pAdd(NP, t.pScale(poly, c.R(q.s)));
                });
                const mid = t.div(sum, cl(denTree)), mid2 = t.div(exp, cl(denTree)), one = fracT(t.polyTree(NP, v), denTree);
                const po1 = t.lim(v, x.t, one, x.src);
                const jak = [{ etap: 1, co: 'Rozszerzamy ułamki', przed: W(x.tree), po: W(mid), relacja: '=', reguła: 'wspolny-mianownik',
                    dlaczego: 'Wspólny mianownik to iloczyn mianowników. Licznik każdego [[ulamki|ułamka]] mnożymy przez mianowniki, których mu brakuje.' }];
                let last = mid;
                if (t.treeText(mid2) !== t.treeText(mid)) {
                    jak.push({ etap: 1, co: 'Wymnażamy nawiasy w liczniku', przed: W(mid), po: W(mid2), relacja: '=', reguła: 'opuszczanie-nawiasow', zmiana: { gdzie: paths },
                        dlaczego: 'Każdy wyraz z jednego [[nawiasy|nawiasu]] mnożymy przez każdy wyraz z drugiego. Iloczyn odejmowany zostaje w nawiasie, żeby nie zgubić minusa.' });
                    last = mid2;
                }
                if (t.treeText(one) !== t.treeText(last)) jak.push({ etap: 1, co: 'Redukujemy wyrazy podobne', przed: W(last), po: W(one), relacja: '=', reguła: 'wyrazy-podobne', zmiana: { gdzie: [[0]] },
                    dlaczego: 'Opuszczamy [[nawiasy|nawias]] z minusem (zmienia znak każdego wyrazu) i dodajemy wyrazy z tą samą potęgą.' });
                b.krok({ etap: 1, co: 'Sprowadzamy do wspólnego mianownika', przed: W(x.X), po: W(po1), relacja: '=', reguła: 'wspolny-mianownik', zmiana: { gdzie: [[0]], jak },
                    dlaczego: 'Różnicy dwóch nieskończoności nie da się policzyć wprost. Po połączeniu w jeden [[ulamki|ułamek]] widać, co naprawdę zostaje.' });
                if (x.atInf) {
                    divideByTop(b, { cur: po1, wrap: (e) => e, pre: [], num: { P: NP }, den: { P: DP, F: dens.length > 1 ? dens.map((d) => ({ p: d.P, e: 1, tree: d.tree })) : null }, v, t: x.t, L: x.L, etap: 2, co: 'granica' });
                } else {
                    const a = x.a, lin = t.polyTree([c.neg(a), c.ONE], v);
                    const lp = (/** @type {number} */ m) => m === 1 ? cl(lin) : t.pow(cl(lin), t.N(m));
                    const split = (/** @type {any[]} */ p, /** @type {any} */ tree, /** @type {string} */ gdzie) => {
                        const [m, rest] = t.pMult(p, a);
                        if (!m) return { tree: cl(tree), m: 0, rest: cl(tree), jak: [] };
                        const restT = t.polyTree(rest, v), po = t.deg(rest) === 0 && c.eq(rest[0], c.ONE) ? lp(m) : t.mul(lp(m), restT);
                        if (t.treeText(po) === t.treeText(tree)) return { tree: po, m, rest: restT, jak: [] }; // już jest (x − a)
                        return { tree: po, m, rest: restT, jak: [{ etap: 2, co: 'Dzielimy przez $' + tex(lin) + '$ ' + gdzie, przed: W(tree), po: W(po), relacja: '=', reguła: 'schemat-hornera',
                            dlaczego: 'Dla $' + v + '=' + tgtTex(x) + '$ wyrażenie jest zerem, więc dzieli się przez $' + tex(lin) + '$ bez reszty' + (m > 1 ? ' (tu ' + m + ' razy)' : '') + '.' }] };
                    };
                    const top = split(NP, t.polyTree(NP, v), 'w liczniku');
                    const bots = dens.map((d) => split(d.P, d.tree, 'w mianowniku'));
                    const mD = bots.reduce((s, q) => s + q.m, 0);
                    if (top.m < mD) throw new Error('wspólny mianownik: biegun');
                    const po2 = t.lim(v, x.t, fracT(top.tree, prodOf(bots.map((q) => q.tree))), x.src);
                    b.krok({ etap: 2, co: 'Wyłączamy $' + tex(lin) + '$ w liczniku i mianowniku', przed: W(po1), po: W(po2), relacja: '=', reguła: 'skladanie-rozkladu',
                        zmiana: { gdzie: [[0]], jak: top.jak.concat(...bots.map((q) => q.jak)) },
                        dlaczego: 'Licznik i mianownik są zerami dla $' + v + '=' + tgtTex(x) + '$, więc oba mają czynnik $' + tex(lin) + '$. Wypisujemy go, żeby dało się skrócić.' });
                    const keep = top.m - mD;
                    const numLeft = keep ? (top.rest.k === 'num' && c.eq(top.rest.v, c.ONE) ? lp(keep) : t.mul(lp(keep), top.rest)) : top.rest;
                    const denLeft = prodOf(bots.map((q) => q.rest).filter((r) => !(r.k === 'num' && c.eq(r.v, c.ONE)))) || t.N(1);
                    const po3 = t.lim(v, x.t, fracT(numLeft, denLeft), x.src);
                    b.krok({ etap: 2, co: 'Skracamy $' + tex(lp(mD)) + '$', przed: W(po2), po: W(po3), relacja: '=', reguła: 'skracanie-czynnika-w-granicy', zmiana: { gdzie: [[0]] },
                        dlaczego: 'Przy $' + v + '\\to ' + tgtTex(x) + '$ nawias $' + tex(lin) + '$ nie jest zerem (zmienna tylko się zbliża), więc wolno go skrócić.' });
                    b.krok({ etap: 2, co: 'Podstawiamy $' + v + '=' + tgtTex(x) + '$', przed: W(po3), po: W(t.N(x.L)), relacja: '=', reguła: 'granica-ciaglosc',
                        dlaczego: 'Mianownik nie jest już zerem, więc granica to po prostu wartość w punkcie: $' + texR(x.L) + '$.' });
                }
                ratResult(b, x, 2);
            },
        },
    ];
    RAT_METHODS.forEach((m) => REG().register(m));


    const API = { METHODS, RAT_METHODS, analyze, analyzeRat, frac, simplify, termsOver, TGT };
    g.MATM0_METHODS_LIMITS = API;
    if (node) module.exports = API;
})();
