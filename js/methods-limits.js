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
            const k = t.deg(Ds), top = termsOver(Ns, k, v), bot = termsOver(Ds, k, v);
            const one = bot.k === 'num' && c.eq(bot.v, c.ONE);
            const body = one ? top : top.k === 'neg' ? t.neg(t.div(top.a, bot)) : t.div(top, bot);
            const vk = k === 1 ? v : v + '^{' + k + '}';
            step({ co: 'Dzielimy licznik i mianownik przez $' + vk + '$', po: W(wrap(t.lim(v, x.t, body))), zmiana: { gdzie: [[1, 0]] }, reguła: 'granica-najwyzsza-potega',
                dlaczego: 'Dzielimy przez najwyższą [[potegi|potęgę]] mianownika. Wtedy każdy wyraz z $' + v + '$ ma $' + v + '$ na dole ułamka.' });
            step({ co: 'Wyrazy z $' + v + '$ w mianowniku dążą do 0', po: W(wrap(t.N(L))), zmiana: { gdzie: [[1]] }, reguła: 'granica-ilorazu',
                dlaczego: 'Ułamek $\\frac{c}{' + v + '}$ dla bardzo dużego $' + v + '$ jest bliski 0. Zostają same liczby, więc granica wykładnika to $' + texR(L) + '$.' });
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

    const API = { METHODS, analyze, frac, simplify, termsOver, TGT };
    g.MATM0_METHODS_LIMITS = API;
    if (node) module.exports = API;
})();
