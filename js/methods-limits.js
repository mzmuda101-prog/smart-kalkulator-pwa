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
    /**
     * budowniczy-pośrednik dla sposobu wołanego przez inny: krok przechodzi przez `step` (null = pomiń), wynik przez `res`;
     * rozwidlenia też — każdy wariant dostaje ten sam pośrednik (inaczej sposób z wariantami, np. Rozkład/Horner, rzuca)
     * @param {any} b @param {(k: any) => any} step @param {(w: any) => any} [res] @returns {any}
     */
    function proxyBuilder(b, step, res = (w) => w) {
        /** @type {any} */ const pb = {
            krok: (/** @type {any} */ k) => { const s = step(k); if (s) b.krok(s); return pb; },
            wynik: (/** @type {any} */ w) => { b.wynik(res(w)); return pb; },
            rozwidlenie: (/** @type {string} */ pyt, /** @type {any[]} */ ...war) => {
                b.rozwidlenie(pyt, ...war.map(([n, fn]) => [n, (/** @type {any} */ w) => fn(proxyBuilder(w, step, res))]));
                return pb;
            },
        };
        return pb;
    }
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
        const t = T(), v = o.v, po = o.wrap(limT(o.L));
        if (o.L.inf) {
            b.krok({ etap: o.etap, co: 'Licznik ucieka do nieskończoności, mianownik dąży do liczby', przed: W(o.cur), po: W(po), relacja: '=', zmiana: { gdzie: [o.pre] }, reguła: 'granica-ilorazu',
                dlaczego: 'Wyrazy z $' + v + '$ na dole ułamka dążą do 0, ale w liczniku zostaje dodatnia potęga $' + v + '$. Coś, co ucieka do nieskończoności, podzielone przez liczbę różną od 0 też tam ucieka, więc ' + o.co + ' to $' + limTex(o.L) + '$.' });
            return po;
        }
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
    /** granica: liczba wymierna albo {inf: ±1} albo {dne: true} — drzewo i TeX @param {any} L */
    const limT = (L) => L.dne ? T().DNE() : L.inf ? T().INF(L.inf) : T().N(L);
    const limTex = (/** @type {any} */ L) => L.dne ? '\\text{nie istnieje}' : L.inf ? (L.inf < 0 ? '-' : '+') + '\\infty' : texR(L);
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
    /** granica P/Q (dokładnie): liczba wymierna, {inf: ±1, pole?} albo {dne: true, pole} @param {any[]} P @param {any[]} Q @param {any} x */
    function ratLimit(P, Q, x) {
        const t = T(), c = C();
        if (x.atInf) return t.deg(P) < t.deg(Q) ? c.ZERO : t.deg(P) === t.deg(Q) ? c.div(t.lead(P), t.lead(Q)) : { inf: sAt(P, x.t) * sAt(Q, x.t) };
        const [mP, P1] = t.pMult(P, x.a), [mQ, Q1] = t.pMult(Q, x.a);
        if (t.deg(P) < 0) return c.ZERO;
        if (mP < mQ) {
            const mRem = mQ - mP, numA = t.pAt(P1, x.a), denA = t.pAt(Q1, x.a);
            const sP = sgn(numA), sQ = sgn(denA), right = sP * sQ, left = right * (mRem % 2 ? -1 : 1);
            const pole = { mRem, numA, denA, sP, sQ, right, left };
            if (x.side) return { inf: x.side > 0 ? right : left, pole };
            return left === right ? { inf: right, pole } : { dne: true, pole };
        }
        return mP > mQ ? c.ZERO : c.div(t.pAt(P1, x.a), t.pAt(Q1, x.a));
    }
    /** składniki sumy ze znakiem: a − b + c → [{s: 1, n: a}, {s: −1, n: b}, {s: 1, n: c}] @param {any} n @param {number} [s] @returns {{s: number, n: any}[]} */
    const termsOf = (n, s = 1) => n.k === 'add' ? termsOf(n.a, s).concat(termsOf(n.b, s)) : n.k === 'sub' ? termsOf(n.a, s).concat(termsOf(n.b, -s))
        : n.k === 'neg' ? termsOf(n.a, -s) : [{ s, n }];

    /** rozpoznanie granicy wymiernej @param {{zadanie: string, tytuł: string}} task */
    /** wspólny początek analizy granicy: zmienna, cel (±∞ albo liczba wymierna), drzewo, węzeł lim @param {{zadanie: string, tytuł: string}} task @returns {any} */
    function headOf(task, sided = false) {
        if (task.tytuł !== 'Granica' || !LIM()) return null;
        const d = LIM().detect(task.zadanie);
        if (!d || (d.target.side && !sided)) return null;
        const t = T(), v = d.v, atInf = d.target.at === 'inf' || d.target.at === '-inf';
        let tree, a = null;
        try {
            tree = t.parse(d.src);
            if (!atInf) { const p = t.polyOf(t.parse(String(d.target.src != null ? d.target.src : d.target.at)), 'ζ'); a = p && t.deg(p) <= 0 ? p[0] : null; }
        } catch { return null; }
        if (!tree || (!atInf && !a)) return null;
        const x = { v, atInf, t: atInf ? d.target.at : a, src: atInf ? undefined : String(d.target.src != null ? d.target.src : d.target.at), a, tree, X: null, side: d.target.side || 0 };
        x.X = x.side ? Object.assign(t.lim(v, x.t, tree, x.src), { side: x.side }) : t.lim(v, x.t, tree, x.src);
        return x;
    }
    /** rozpoznanie granicy wymiernej @param {{zadanie: string, tytuł: string}} task */
    function analyzeRat(task) {
        const h = headOf(task, true);
        if (!h) return null;
        const t = T(), c = C(), { v, atInf, a, tree } = h;
        if (atInf && h.side) return null;
        const F = t.ratOf(tree, v);
        if (!F || t.deg(F.Q) < 0) return null;
        const x = Object.assign(h, { P: F.P, Q: F.Q });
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
    /** nawias (x − a) @param {any} x */
    const linOf = (x) => T().polyTree([C().neg(x.a), C().ONE], x.v);
    /** (x − a)^m @param {any} x @param {number} m */
    const linPow = (x, m) => m === 1 ? linOf(x) : T().pow(linOf(x), T().N(m));
    /**
     * wyłączenie (x − a)^m z wielomianu (podkrok „Dzielimy przez (x − a)”, gdy zapis się zmienia): {tree, m, rest, jak}
     * @param {any} x @param {any[]} p @param {any} tree @param {string} gdzie @param {number} etap
     */
    function splitLin(x, p, tree, gdzie, etap) {
        const t = T(), c = C(), v = x.v, lin = linOf(x);
        const [m, rest] = t.pMult(p, x.a);
        if (!m) return { tree: cl(tree), m: 0, rest: cl(tree), jak: [] };
        const restT = t.polyTree(rest, v), po = t.deg(rest) === 0 && c.eq(rest[0], c.ONE) ? linPow(x, m) : t.mul(linPow(x, m), restT);
        if (t.treeText(po) === t.treeText(tree)) return { tree: po, m, rest: restT, jak: [] }; // już jest (x − a)
        return { tree: po, m, rest: restT, jak: [{ etap, co: 'Dzielimy przez $' + tex(lin) + '$ ' + gdzie, przed: W(tree), po: W(po), relacja: '=', reguła: 'schemat-hornera',
            dlaczego: 'Dla $' + v + '=' + tgtTex(x) + '$ wyrażenie jest zerem, więc dzieli się przez $' + tex(lin) + '$ bez reszty' + (m > 1 ? ' (tu ' + m + ' razy)' : '') + '.' }] };
    }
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
        const res = limT(x.L);
        b.krok({ etap, co: 'Wynik', przed: W(x.X), po: W(res), relacja: '=', stwierdzenie: true,
            dlaczego: 'Granica wyszła równa $' + limTex(x.L) + '$. Sprawdzenie na liczbach jest niżej.' });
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
        const top = rest < 0 ? (n.body.k === 'num' ? vPow(v, -rest) : mulImp(vPow(v, -rest), cl(n.body))) : cl(n.body);
        const po2 = t.lim(v, x.t, fracT(top, rest > 0 ? (d.body.k === 'num' ? vPow(v, rest) : mulImp(vPow(v, rest), cl(d.body))) : cl(d.body)));
        b.krok({ etap: 1, co: 'Skracamy $' + vk(Math.min(n.K, d.K)) + '$', przed: W(cur), po: W(po2), relacja: '=', reguła: 'skracanie-ulamka', zmiana: { gdzie: [[0]] },
            dlaczego: 'Ten sam czynnik w liczniku i w mianowniku skracamy, bo dla dużego $' + v + '$ nie jest zerem.'
                + (rest > 0 ? ' W mianowniku zostaje $' + vk(rest) + '$, bo potęga na dole była wyższa.' : rest < 0 ? ' W liczniku zostaje $' + vk(-rest) + '$, bo potęga na górze była wyższa.' : '') });
        toNumber(b, { cur: po2, wrap: (e) => e, pre: [], v, L: x.L, etap: 2, co: 'granica' });
    }


    /**
     * skracanie po rozkładzie: wspólny czynnik z pierwiastkiem a (ten sam nawias na górze i na dole), reszta po skróceniu;
     * gdy mN < mD, po skróceniu zostaje biegun [c/0] (`pole`).
     * @param {any} x @param {any[]} sides [licznik, mianownik] z factorSide/hornerSide @returns {any} plan albo null
     */
    function cancelPlan(x, sides) {
        const t = T(), c = C(), F = FA(), [N, D] = sides;
        const hit = (/** @type {any} */ l) => l.c.length === 2 && c.isZero(t.pAt(l.c, x.a));
        const dl = D.leaves.find(hit), nl = N.leaves.find(hit);
        if (!dl || !nl || F.key(dl.c) !== F.key(nl.c)) return null;
        const mD = D.leaves.filter(hit).reduce((s, l) => s + l.n, 0), mN = N.leaves.filter(hit).reduce((s, l) => s + l.n, 0);
        const m = Math.min(mN, mD);
        if (m < 1) return null;
        const drop = (/** @type {any[]} */ ls, /** @type {number} */ cutTotal) => ls.map((l) => hit(l) ? { c: l.c, n: l.n } : l).reduce((/** @type {any[]} */ out, l) => {
            if (hit(l) && cutTotal > 0) { const cut = Math.min(cutTotal, l.n); cutTotal -= cut; if (l.n > cut) out.push({ c: l.c, n: l.n - cut }); } else out.push(l);
            return out;
        }, []);
        const nRest = drop(N.leaves, m), dRest = drop(D.leaves, m);
        return { N, D, lin: dl.c, m, nRest, dRest, pole: mN < mD ? x.L.pole : null,
            numT: F.facTree(N.k, nRest, x.v), denT: F.facTree(D.k, dRest, x.v), pa: F.valueAt(N.k, nRest, x.a), qa: F.valueAt(D.k, dRest, x.a) };
    }
    /**
     * biegun [c/0] po skróceniu (0/0 → c/0, ∞ − ∞ → c/0, de l'Hospital → c/0): granice jednostronne i wniosek (±∞ albo nie istnieje)
     * @param {any} b @param {any} x @param {any} bodyTree ułamek po skróceniu @param {any} pole @param {number} etap @param {string} [vName]
     */
    function poleAfterSteps(b, x, bodyTree, pole, etap, vName) {
        const t = T(), v = vName || x.v, a = tgtTex(x);
        const sideWhy = (/** @type {number} */ s) => {
            const sq = s > 0 ? pole.sQ : pole.sQ * (pole.mRem % 2 ? -1 : 1);
            const res = s > 0 ? pole.right : pole.left;
            return 'Dla $' + v + '$ trochę ' + (s > 0 ? 'większego' : 'mniejszego') + ' od $' + a + '$ mianownik jest bliski 0 i ' + (sq > 0 ? 'dodatni' : 'ujemny')
                + ', a licznik dąży do liczby ' + (pole.sP > 0 ? 'dodatniej' : 'ujemnej') + '. Iloraz ucieka więc do $' + inf(res) + '$.';
        };
        const one = (/** @type {number} */ s) => {
            const L = Object.assign(t.lim(v, x.t, cl(bodyTree), x.src), { side: s }), r = t.INF(s > 0 ? pole.right : pole.left);
            b.krok({ etap, co: s > 0 ? 'Granica prawostronna' : 'Granica lewostronna', przed: W(L), po: W(r), relacja: '=', reguła: 'granica-jednostronna', dlaczego: sideWhy(s) });
        };
        if (x.side) {
            one(x.side);
            fnResult(b, x, t.INF(x.side > 0 ? pole.right : pole.left), etap);
            return;
        }
        one(-1); one(1);
        if (pole.left === pole.right) {
            const r = t.INF(pole.right);
            b.krok({ etap, co: 'Obie strony dają to samo', przed: W(limX(x, v, cl(bodyTree))), po: W(r), relacja: '=', reguła: 'granica-jednostronna',
                dlaczego: 'Granica lewostronna i prawostronna są równe $' + inf(pole.right) + '$, więc granica też jest równa $' + inf(pole.right) + '$.' });
            fnResult(b, x, r, etap);
        } else {
            const r = t.DNE();
            b.krok({ etap, co: 'Strony dają co innego', po: W(r), relacja: ':', stwierdzenie: true,
                dlaczego: 'Z lewej wychodzi $' + inf(pole.left) + '$, a z prawej $' + inf(pole.right) + '$. Granica istnieje tylko wtedy, gdy obie strony dają to samo, więc tutaj granica nie istnieje.' });
            b.wynik(W(r));
        }
    }
    /** tekst po rozkładzie (do porównania wariantów) @param {any} p */
    const t3 = (p) => T().treeText(p.N.tree) + '|' + T().treeText(p.D.tree);
    /** zdanie o liczeniu po wstawieniu: wymienia tylko działania, które naprawdę stoją w zapisie, 1/(√(9 − 5) + 2) → pierwiastek, dodawanie, dzielenie @param {any} X */
    const rootsThen = (X) => {
        const ops = new Set();
        (function walk(/** @type {any} */ n) { if (!n || n.k === 'sqrt' || n.k === 'num') return; if (n.k !== 'pow') { ops.add(n.k); walk(n.a); walk(n.b); } else if (n.b.k === 'num' && n.b.v.d === 1n) walk(n.a); })(X);
        const rest = [['mul', 'mnożymy'], ['add', 'dodajemy'], ['sub', 'odejmujemy'], ['div', 'dzielimy']].filter((o) => ops.has(o[0])).map((o) => o[1]);
        return 'Najpierw liczymy [[pierwiastki|pierwiastki]]' + (rest.length ? ', potem ' + rest.join(', ').replace(/, ([^,]+)$/, ' i $1') : '') + '.';
    };
    /** zdanie o wstawieniu liczby; ułamek już skrócony pokazujemy raz, bez „1/4 = 1/4” @param {any} p @param {any} q @param {any} L */
    const putNumber = (p, q, L) => {
        const raw = '\\frac{' + texR(p) + '}{' + texR(q) + '}';
        return 'Mianownik nie jest już zerem, więc wstawiamy liczbę' + (raw === texR(L) ? ' i wychodzi $' : ': $' + raw + '=') + texR(L) + '$.';
    };
    /** rozkład → skracanie → podstawienie albo biegun c/0 @param {any} b @param {any} x @param {any} p plan z cancelPlan */
    function factorSteps(b, x, p) {
        const t = T(), F = FA(), v = x.v;
        const po1 = limX(x, v, t.div(p.N.tree, p.D.tree));
        const gdzie = [];
        if (p.N.steps.length) gdzie.push([0, 0]);
        if (p.D.steps.length) gdzie.push([0, 1]);
        if (gdzie.length) b.krok({ etap: 1, co: 'Rozkładamy na czynniki', przed: W(x.X), po: W(po1), relacja: '=', reguła: 'skladanie-rozkladu', zmiana: { gdzie, jak: p.N.steps.concat(p.D.steps) },
            dlaczego: 'Licznik i mianownik są zerami dla $' + v + '=' + tgtTex(x) + '$, więc oba mają czynnik z tym pierwiastkiem. Rozkład pokazuje go wprost.' });
        const lp = F.facTree(C().ONE, [{ c: p.lin, n: p.m }], v);
        const reduced = fracT(p.numT, p.denT);
        const po2 = limX(x, v, reduced);
        b.krok({ etap: 1, co: 'Skracamy $' + tex(lp) + '$', przed: W(gdzie.length ? po1 : x.X), po: W(po2), relacja: '=', reguła: 'skracanie-czynnika-w-granicy', zmiana: { gdzie: [[0]] },
            dlaczego: 'Przy $' + v + '\\to ' + tgtTex(x) + '$ nawias $' + tex(F.leafTree(p.lin, v)) + '$ nie jest zerem (zmienna tylko się zbliża), więc wolno go skrócić.' });
        if (p.pole) { poleAfterSteps(b, x, reduced, p.pole, 2); return; }
        b.krok({ etap: 2, co: 'Podstawiamy $' + v + '=' + tgtTex(x) + '$', przed: W(po2), po: W(t.N(x.L)), relacja: '=', reguła: 'granica-ciaglosc',
            dlaczego: putNumber(p.pa, p.qa, x.L) });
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
            id: 'n-rozklad', nazwa: 'Rozkład na czynniki', rodzaj: 'szkoła', polecany: true, dział: 'granice', zastępuje: ['Granica'],
            opis: 'Rozkładamy licznik i mianownik na czynniki. Nawias, który zeruje oba, skracamy, a potem wstawiamy liczbę albo badamy znak przy biegunie.',
            plan: ['Symbol', 'Rozkład', 'Wynik'],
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
                if (!x.L.pole) ratResult(b, x, 2);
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
                    const po = limX(x, x.v, t.div(pt, qt));
                    b.krok({ etap: 0, co: 'Wymnażamy nawiasy', przed: W(cur), po: W(po), relacja: '=', reguła: 'opuszczanie-nawiasow', zmiana: { gdzie: chg },
                        dlaczego: 'Pochodną wielomianu najłatwiej policzyć wyraz po wyrazie, więc najpierw [[nawiasy|opuszczamy nawiasy]] i redukujemy wyrazy podobne.' });
                    cur = po;
                }
                if (u !== x.v) {
                    const po = limX(x, u, t.div(t.polyTree(P, u), t.polyTree(Q, u)));
                    b.krok({ etap: 0, co: 'Przechodzimy do funkcji zmiennej $x$', przed: W(cur), po: W(po), relacja: '=', reguła: 'ciag-jako-funkcja',
                        dlaczego: 'Reguła de l\'Hospitala działa dla funkcji, a nie dla ciągów. Gdy granica funkcji przy $x\\to\\infty$ istnieje, ciąg dąży do tego samego.' });
                    cur = po;
                }
                const sym = x.kind === '0/0' ? '\\left[\\frac{0}{0}\\right]' : '\\left[\\frac{\\infty}{\\infty}\\right]';
                const still = () => x.atInf ? t.deg(P) >= 1 && t.deg(Q) >= 1 : c.isZero(t.pAt(P, x.a)) && c.isZero(t.pAt(Q, x.a));
                for (let i = 0; still() && i < 6; i++) {
                    const dP = t.pDer(P), dQ = t.pDer(Q);
                    const po = limX(x, u, t.deg(dQ) === 0 ? frac(dP, dQ, u) : t.div(t.polyTree(dP, u), t.polyTree(dQ, u))); // 3x²/1 → 3x²
                    b.krok({ etap: 1, co: i ? 'Znowu $' + sym + '$, więc stosujemy regułę jeszcze raz' : "Stosujemy regułę de l'Hospitala", przed: W(cur), po: W(po), relacja: '=', reguła: 'lhospital', regułaGdzie: [0],
                        wiązania: { f: W(t.polyTree(P, u)), g: W(t.polyTree(Q, u)) },
                        dlaczego: 'Liczymy [[pochodne|pochodną]] licznika i mianownika osobno: $\\left(' + tex(t.polyTree(P, u)) + '\\right)^{\\prime}=' + tex(t.polyTree(dP, u)) + '$ i $\\left(' + tex(t.polyTree(Q, u)) + '\\right)^{\\prime}=' + tex(t.polyTree(dQ, u)) + '$.' });
                    cur = po; P = dP; Q = dQ;
                }
                if (still()) throw new Error("de l'Hospital: symbol nie zniknął");
                if (x.L.pole) {
                    poleAfterSteps(b, x, t.deg(Q) === 0 ? frac(P, Q, u) : t.div(t.polyTree(P, u), t.polyTree(Q, u)), x.L.pole, 2, u);
                    return;
                }
                const res = limT(x.L);
                if (x.L.inf) {
                    b.krok({ etap: 2, co: 'Wielomian ucieka do nieskończoności', przed: W(cur), po: W(res), relacja: '=', reguła: 'granice-podstawowe',
                        dlaczego: 'Mianownik stał się liczbą, a w liczniku wciąż jest $' + u + '$ w dodatniej potędze. Taki wyraz rośnie bez końca, więc granica to $' + limTex(x.L) + '$.' });
                } else if (x.atInf) {
                    b.krok({ etap: 2, co: t.deg(P) === 0 && t.deg(Q) === 0 ? 'Zostają same liczby' : 'Liczba przez coś, co rośnie, dąży do 0', przed: W(cur), po: W(res), relacja: '=',
                        reguła: t.deg(Q) === 0 ? 'granica-ilorazu' : 'granice-podstawowe',
                        dlaczego: t.deg(Q) === 0 ? 'W ułamku nie ma już $' + u + '$, więc granica to po prostu ten ułamek: $' + texR(x.L) + '$.' : 'Licznik jest stały, a mianownik rośnie bez końca, więc ułamek jest coraz bliższy 0.' });
                } else {
                    const pa = t.pAt(P, x.a), qa = t.pAt(Q, x.a);
                    b.krok({ etap: 2, co: 'Podstawiamy $' + u + '=' + tgtTex(x) + '$', przed: W(cur), po: W(res), relacja: '=', reguła: 'granica-ciaglosc',
                        dlaczego: putNumber(pa, qa, x.L) });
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
                const po1 = limX(x, v, one);
                const jak = [{ etap: 1, co: 'Rozszerzamy ułamki', przed: W(x.tree), po: W(mid), relacja: '=', reguła: 'wspolny-mianownik',
                    dlaczego: 'Wspólny mianownik to iloczyn mianowników. Licznik każdego [[ulamki|ułamka]] mnożymy przez mianowniki, których mu brakuje.' }];
                let last = mid;
                if (t.treeText(mid2) !== t.treeText(mid)) {
                    jak.push({ etap: 1, co: 'Wymnażamy nawiasy w liczniku', przed: W(mid), po: W(mid2), relacja: '=', reguła: 'opuszczanie-nawiasow', zmiana: { gdzie: paths },
                        dlaczego: 'Każdy wyraz z jednego [[nawiasy|nawiasu]] mnożymy przez każdy wyraz z drugiego. Iloczyn odejmowany zostaje w nawiasie, żeby nie zgubić minusa.' });
                    last = mid2;
                }
                if (t.treeText(one) !== t.treeText(last)) jak.push({ etap: 1, co: 'Redukujemy wyrazy podobne', przed: W(last), po: W(one), relacja: '=', reguła: 'wyrazy-podobne', zmiana: { gdzie: [[0]] },
                    dlaczego: likeWhy(last, 'Dodajemy wyrazy z tą samą potęgą.') });
                b.krok({ etap: 1, co: 'Sprowadzamy do wspólnego mianownika', przed: W(x.X), po: W(po1), relacja: '=', reguła: 'wspolny-mianownik', zmiana: { gdzie: [[0]], jak },
                    dlaczego: 'Różnicy dwóch nieskończoności nie da się policzyć wprost. Po połączeniu w jeden [[ulamki|ułamek]] widać, co naprawdę zostaje.' });
                if (x.atInf) {
                    divideByTop(b, { cur: po1, wrap: (e) => e, pre: [], num: { P: NP }, den: { P: DP, F: dens.length > 1 ? dens.map((d) => ({ p: d.P, e: 1, tree: d.tree })) : null }, v, t: x.t, L: x.L, etap: 2, co: 'granica' });
                } else {
                    const lin = linOf(x), lp = (/** @type {number} */ m) => linPow(x, m);
                    const split = (/** @type {any[]} */ p, /** @type {any} */ tree, /** @type {string} */ gdzie) => splitLin(x, p, tree, gdzie, 2);
                    const top = split(NP, t.polyTree(NP, v), 'w liczniku');
                    const bots = dens.map((d) => split(d.P, d.tree, 'w mianowniku'));
                    const mD = bots.reduce((s, q) => s + q.m, 0);
                    const cut = Math.min(top.m, mD);
                    let reduced = one;
                    if (cut > 0) {
                        const po2 = limX(x, v, fracT(top.tree, prodOf(bots.map((q) => q.tree))));
                        b.krok({ etap: 2, co: 'Wyłączamy $' + tex(lin) + '$ w liczniku i mianowniku', przed: W(po1), po: W(po2), relacja: '=', reguła: 'skladanie-rozkladu',
                            zmiana: { gdzie: [[0]], jak: top.jak.concat(...bots.map((q) => q.jak)) },
                            dlaczego: 'Licznik i mianownik są zerami dla $' + v + '=' + tgtTex(x) + '$, więc oba mają czynnik $' + tex(lin) + '$. Wypisujemy go, żeby dało się skrócić.' });
                        const keepN = top.m - cut, keepD = mD - cut;
                        const numLeft = keepN ? (top.rest.k === 'num' && c.eq(top.rest.v, c.ONE) ? lp(keepN) : t.mul(lp(keepN), top.rest)) : top.rest;
                        const denFactors = (keepD ? [lp(keepD)] : []).concat(bots.map((q) => q.rest).filter((r) => !(r.k === 'num' && c.eq(r.v, c.ONE))));
                        const denLeft = prodOf(denFactors) || t.N(1);
                        reduced = fracT(numLeft, denLeft);
                        const po3 = limX(x, v, reduced);
                        b.krok({ etap: 2, co: 'Skracamy $' + tex(lp(cut)) + '$', przed: W(po2), po: W(po3), relacja: '=', reguła: 'skracanie-czynnika-w-granicy', zmiana: { gdzie: [[0]] },
                            dlaczego: 'Przy $' + v + '\\to ' + tgtTex(x) + '$ nawias $' + tex(lin) + '$ nie jest zerem (zmienna tylko się zbliża), więc wolno go skrócić.' });
                        if (x.L.pole) { poleAfterSteps(b, x, reduced, x.L.pole, 2); return; }
                        b.krok({ etap: 2, co: 'Podstawiamy $' + v + '=' + tgtTex(x) + '$', przed: W(po3), po: W(t.N(x.L)), relacja: '=', reguła: 'granica-ciaglosc',
                            dlaczego: 'Mianownik nie jest już zerem, więc granica to po prostu wartość w punkcie: $' + texR(x.L) + '$.' });
                    } else if (x.L.pole) {
                        poleAfterSteps(b, x, reduced, x.L.pole, 2);
                        return;
                    } else {
                        b.krok({ etap: 2, co: 'Podstawiamy $' + v + '=' + tgtTex(x) + '$', przed: W(po1), po: W(t.N(x.L)), relacja: '=', reguła: 'granica-ciaglosc',
                            dlaczego: 'Mianownik nie jest zerem, więc granica to po prostu wartość w punkcie: $' + texR(x.L) + '$.' });
                    }
                }
                ratResult(b, x, 2);
            },
        },
    ];
    RAT_METHODS.forEach((m) => REG().register(m));

    // ── E2d: sprzężenie z pierwiastkami kwadratowymi — ∞ − ∞ w ±∞ (para, mnożnik, pary G1) i 0/0 w punkcie (plan E2d) ──
    // Kawałek sumy to c·√P albo wielomian L; para A ± B mnożona przez sprzężenie A ∓ B daje A² − B² bez pierwiastków.

    /** @param {any} n @returns {boolean} */
    const hasSqrt = (n) => !!n && typeof n === 'object' && (n.k === 'sqrt' || hasSqrt(n.a) || hasSqrt(n.b));
    /** iloczyn bez kropki: 2n√…, (…)(…) @param {any} a @param {any} b */
    const imp = (a, b) => Object.assign(T().mul(a, b), { implicit: true });
    /** −x bez podwójnego minusa @param {any} a */
    const negT = (a) => a.k === 'neg' ? a.a : T().neg(a);
    /** suma ze znakami: [{s, t}] → a − b + c (minus z drzewa przechodzi na znak) @param {{s: number, t: any}[]} xs */
    function sumOf(xs) {
        const t = T();
        /** @type {any} */ let out = null;
        for (let { s, t: u } of xs) {
            if (u.k === 'neg') { s = -s; u = u.a; }
            out = !out ? (s < 0 ? t.neg(u) : u) : s < 0 ? t.sub(out, u) : t.add(out, u);
        }
        return out;
    }
    /** kawałek sumy: c·√P albo wielomian @param {{s: number, n: any}} q @param {string} v @returns {any} */
    function pieceOf(q, v) {
        const t = T(), c = C(), n = q.n;
        const rt = n.k === 'sqrt' ? { c: c.ONE, rad: n.a } : n.k === 'mul' && n.a.k === 'num' && n.b.k === 'sqrt' ? { c: n.a.v, rad: n.b.a } : null;
        if (rt) { const P = t.polyOf(rt.rad, v); return P && t.deg(P) >= 1 ? { s: q.s, root: true, c: rt.c, P, rad: rt.rad } : null; }
        const L = t.polyOf(n, v);
        return L ? { s: q.s, root: false, L, tree: n } : null;
    }
    /** kawałki sumy; wielomiany złączone w jeden (w miejscu pierwszego, znak z pierwszego) @param {any} n @param {string} v @returns {any[]|null} */
    function piecesOf(n, v) {
        const t = T(), c = C(), out = [];
        /** @type {any} */ let poly = null, many = false;
        for (const q of termsOf(n)) {
            const p = pieceOf(q, v);
            if (!p) return null;
            if (p.root) { out.push(p); continue; }
            if (!poly) { poly = Object.assign({}, p, { L: c.ONE && t.pScale(p.L, c.ONE) }); out.push(poly); continue; }
            many = true;
            poly.L = t.pAdd(poly.L, t.pScale(p.L, c.R(p.s * poly.s)));
        }
        if (poly && many) { if (t.deg(poly.L) < 0) return null; poly.tree = t.polyTree(poly.L, v); }
        return out;
    }
    /** para A + sg·B (A z plusem) @param {any} p @param {any} q */
    const mkPair = (p, q) => p.s > 0 ? { A: p, B: q, sg: q.s } : q.s > 0 ? { A: q, B: p, sg: p.s } : null;
    /** kawałek bez znaku jako drzewo @param {any} p */
    const pieceT = (p) => p.root ? (C().eq(p.c, C().ONE) ? T().sqrt(cl(p.rad)) : imp(T().N(p.c), T().sqrt(cl(p.rad)))) : cl(p.tree);
    /** kwadrat kawałka jako wielomian @param {any} p */
    const sqPoly = (p) => p.root ? T().pScale(p.P, C().mul(p.c, p.c)) : T().pMul(p.L, p.L);
    /** kwadrat kawałka po zniknięciu pierwiastka: x + 6, 4(n² + 1), 9 @param {any} p @param {string} v */
    const sqValT = (p, v) => p.root ? (C().eq(p.c, C().ONE) ? cl(p.rad) : T().mul(T().N(C().mul(p.c, p.c)), cl(p.rad))) : T().polyTree(sqPoly(p), v);
    /** A ± B (wielomian B rozpisany wyraz po wyrazie) @param {any} pr @param {number} sg */
    const pairT = (pr, sg) => sumOf([{ s: 1, t: pieceT(pr.A) }].concat(pr.B.root ? [{ s: sg, t: pieceT(pr.B) }] : termsOf(cl(pr.B.tree)).map((q) => ({ s: sg * q.s, t: q.n }))));
    /** (A)² − (B)² @param {any} pr */
    const sqDiff = (pr) => T().sub(T().pow(pieceT(pr.A), T().N(2)), T().pow(pieceT(pr.B), T().N(2)));
    /**
     * „dlaczego” redukcji: zdanie o minusie przed nawiasem tylko wtedy, gdy ten minus naprawdę stoi w zapisie (x + 15 − 16 go nie ma)
     * @param {any} przed drzewo przed redukcją @param {string} bez zdanie, gdy nawiasu z minusem nie ma
     */
    const likeWhy = (przed, bez) => /−\s?\d*\(/.test(T().treeText(przed)) ? 'Opuszczamy [[nawiasy|nawias]] z minusem (zmienia znak każdego wyrazu) i dodajemy wyrazy z tą samą potęgą.' : bez;
    /** po zniknięciu pierwiastków @param {string} gdzie 'w liczniku' | 'w mianowniku' */
    const goneWhy = (gdzie) => 'Pierwiastki już zniknęły, więc ' + gdzie + ' zostaje zwykłe odejmowanie.';
    /** podkroki „kwadrat pierwiastka znika, redukujemy” @param {any} pr @param {string} v @param {number} etap @param {string} gdzie 'w liczniku' | 'w mianowniku' */
    function sqJak(pr, v, etap, gdzie) {
        const t = T(), out = [];
        const s0 = sqDiff(pr), s1 = t.sub(sqValT(pr.A, v), sqValT(pr.B, v)), s2 = t.polyTree(t.pSub(sqPoly(pr.A), sqPoly(pr.B)), v);
        out.push({ etap, co: 'Kwadrat pierwiastka to liczba spod pierwiastka', przed: W(s0), po: W(s1), relacja: '=', reguła: 'sprzezenie',
            dlaczego: '$\\left(\\sqrt{a}\\right)^{2}=a$: [[pierwiastki|pierwiastek]] i kwadrat znoszą się.' });
        if (t.treeText(s2) !== t.treeText(s1)) out.push({ etap, co: 'Redukujemy wyrazy podobne', przed: W(s1), po: W(s2), relacja: '=', reguła: 'wyrazy-podobne',
            dlaczego: likeWhy(s1, goneWhy(gdzie)) });
        return out;
    }

    /** granica pary w ±∞ (z mnożnikiem M) dokładnie: {R, k, negOdd, L} albo null @param {any} pr @param {any[]|null} M @param {any} x */
    function pairInfo(pr, M, x) {
        const t = T(), c = C();
        const R = t.pMul(M || [c.ONE], t.pSub(sqPoly(pr.A), sqPoly(pr.B)));
        if (t.deg(R) < 0) return null;
        const dd = (/** @type {any} */ p) => p.root ? t.deg(p.P) : 2 * t.deg(p.L);
        const K2 = dd(pr.A);
        if (dd(pr.B) !== K2 || K2 < 1) return null;
        if (K2 % 2) { // √ stopnia nieparzystego: oba pierwiastki, takie same przody, stały licznik → 0
            if (!pr.A.root || !pr.B.root || pr.sg > 0 || t.deg(R) !== 0) return null;
            const mag = (/** @type {any} */ p) => t.surdEval(t.mul(t.N(p.c), t.sqrt(t.N(sgn(t.lead(p.P)) < 0 ? c.neg(t.lead(p.P)) : t.lead(p.P)))));
            const a = mag(pr.A), b = mag(pr.B);
            return a && b && a.r === b.r && c.eq(a.q, b.q) ? { R, k: K2 / 2, negOdd: false, L: { q: c.ZERO, r: 1n } } : null;
        }
        const k = K2 / 2, negOdd = x.t === '-inf' && k % 2 === 1;
        const val = (/** @type {any} */ p) => p.root ? t.mul(t.N(negOdd ? c.neg(p.c) : p.c), t.sqrt(t.N(t.lead(p.P)))) : t.N(t.lead(p.L));
        if (pr.A.root && sgn(t.lead(pr.A.P)) < 0 || pr.B.root && sgn(t.lead(pr.B.P)) < 0) return null;
        const orig = t.surdEval(pr.sg > 0 ? t.add(val(pr.A), val(pr.B)) : t.sub(val(pr.A), val(pr.B)));
        const Dt = pr.sg > 0 ? t.sub(val(pr.A), val(pr.B)) : t.add(val(pr.A), val(pr.B)), D = t.surdEval(Dt);
        if (!orig || !c.isZero(orig.q) || !D || c.isZero(D.q)) return null; // nie ∞ − ∞ albo mianownik nie rośnie jak v^k
        if (t.deg(R) > k) return null; // wynik nieskończony — adapter
        const L = t.deg(R) < k ? { q: c.ZERO, r: 1n } : t.surdEval(t.div(t.N(t.lead(R)), Dt));
        return L && { R, k, negOdd, L };
    }

    /**
     * łańcuch kroków jednej pary w ±∞: sprzężenie → a² − b² → wyłączanie spod pierwiastka → skracanie → liczba
     * @param {any} x @param {any} pr @param {any} info @param {any} Mtree mnożnik (drzewo) albo null @param {number} e1 @param {number} e2
     * @returns {{steps: any[], value: any}}
     */
    function pairChain(x, pr, info, Mtree, e1, e2) {
        const t = T(), c = C(), v = x.v, out = /** @type {any[]} */ ([]);
        const L = (/** @type {any} */ e) => t.lim(v, x.t, e);
        const step = (/** @type {any} */ k) => out.push(Object.assign({ relacja: '=' }, k));
        const withM = (/** @type {any} */ e) => Mtree ? mulImp(cl(Mtree), e) : e;
        const pt = pairT(pr, pr.sg), cj = pairT(pr, -pr.sg);
        const X0 = L(withM(pt)), X1 = L(t.mul(withM(pt), t.div(cl(cj), cl(cj))));
        step({ etap: e1, co: 'Mnożymy przez sprzężenie', przed: W(X0), po: W(X1), zmiana: { gdzie: [[0, 1]] }, reguła: 'sprzezenie',
            dlaczego: 'Mnożymy i dzielimy przez $' + tex(cj) + '$, czyli to samo wyrażenie ze zmienionym znakiem w środku. To mnożenie przez 1, więc granica się nie zmienia.' });
        const sqPath = Mtree ? [0, 0, 1] : [0, 0];
        const X2 = L(t.div(withM(sqDiff(pr)), cl(cj)));
        step({ etap: e1, co: 'Korzystamy ze wzoru $(a-b)(a+b)=a^{2}-b^{2}$', przed: W(X1), po: W(X2), zmiana: { gdzie: [sqPath] }, reguła: 'sprzezenie',
            dlaczego: 'W liczniku stoi iloczyn różnicy i sumy tych samych wyrażeń, więc to [[wzory-skrocone|różnica kwadratów]]. W mianowniku zostaje sprzężenie.' });
        const R = info.R, Rt = t.polyTree(R, v), D0 = t.polyTree(t.pSub(sqPoly(pr.A), sqPoly(pr.B)), v);
        const jak = sqJak(pr, v, e1, 'w liczniku');
        if (Mtree && t.treeText(withM(D0)) !== t.treeText(Rt)) jak.push({ etap: e1, co: 'Mnożymy przez $' + tex(Mtree) + '$', przed: W(withM(cl(D0))), po: W(Rt), relacja: '=', reguła: 'opuszczanie-nawiasow',
            dlaczego: 'Mnożymy każdy wyraz w [[nawiasy|nawiasie]] przez $' + tex(Mtree) + '$.' });
        const X3 = L(fracT(cl(Rt), cl(cj)));
        step({ etap: e1, co: 'Pierwiastki znikają', przed: W(X2), po: W(X3), reguła: 'wyrazy-podobne', zmiana: { gdzie: [X3.a.k === 'neg' ? [0, 0, 0] : [0, 0]], jak },
            dlaczego: 'Kwadrat [[pierwiastki|pierwiastka]] to liczba spod pierwiastka. W liczniku zostaje zwykły wielomian.' });
        if (t.deg(R) === 0) {
            step({ etap: e2, co: 'Liczba przez coś, co rośnie, dąży do 0', przed: W(X3), po: W(t.N(0)), reguła: 'granice-podstawowe',
                dlaczego: 'Licznik jest stały, a mianownik to suma [[pierwiastki|pierwiastków]], które rosną bez końca. Ułamek jest więc coraz bliższy 0.' });
            return { steps: out, value: { q: c.ZERO, r: 1n } };
        }
        const k = info.k, negOdd = info.negOdd, VK = vPow(v, k), vk = k === 1 ? v : v + '^{' + k + '}', v2k = v + '^{' + 2 * k + '}';
        const absK = x.t === '-inf' && k % 2 === 1;
        const roots = [pr.A, pr.B].filter((p) => p.root);
        const inside = (/** @type {any} */ p) => termsOver(p.P, 2 * k, v);
        /** c·front·√(…) @param {any} p @param {any} front */
        const outT = (p, front) => imp(c.eq(p.c, c.ONE) ? front : imp(t.N(p.c), front), t.sqrt(inside(p)));
        /** mianownik na kolejnych etapach: kawałki pary sprzężonej [{s, t}] @param {(p: any) => any} f */
        const denOf = (f) => sumOf([{ s: 1, t: f(pr.A) }].concat(pr.B.root ? [{ s: -pr.sg, t: f(pr.B) }] : termsOf(f(pr.B)).map((q) => ({ s: -pr.sg * q.s, t: q.n }))));
        // 1) wyłączamy v^{2k} spod pierwiastków
        const front = absK ? t.abs(vPow(v, k)) : vPow(v, k);
        const jak4 = [];
        for (const p of roots) {
            const body = inside(p), inT = mulImp(vPow(v, 2 * k), body);
            const r0 = pieceT(p), r1 = c.eq(p.c, C().ONE) ? t.sqrt(inT) : imp(t.N(p.c), t.sqrt(cl(inT)));
            if (body.k !== 'num') jak4.push({ etap: e2, co: 'Wyłączamy $' + v2k + '$ pod pierwiastkiem', przed: W(r0), po: W(r1), relacja: '=', reguła: 'wylaczanie-przed-nawias',
                dlaczego: 'Każdy wyraz pod [[pierwiastki|pierwiastkiem]] dzielimy przez $' + v2k + '$ i zapisujemy ją raz przed nawiasem.' });
            jak4.push({ etap: e2, co: 'Wyciągamy $' + v2k + '$ spod pierwiastka', przed: W(body.k !== 'num' ? r1 : r0), po: W(outT(p, front)), relacja: '=', reguła: absK ? 'pierwiastek-z-kwadratu' : 'pierwiastek-iloczynu',
                dlaczego: absK ? '$\\sqrt{' + v2k + '}=\\left|' + vk + '\\right|$, bo [[pierwiastki|pierwiastek]] nie daje liczby ujemnej.' : '$\\sqrt{' + v2k + '}=' + vk + '$, bo $' + v + '>0$. Reszta zostaje pod [[pierwiastki|pierwiastkiem]].' });
        }
        const den4 = denOf((p) => p.root ? outT(p, front) : cl(p.tree));
        let cur = L(fracT(cl(Rt), den4));
        const denPath = cur.a.k === 'neg' ? [0, 0, 1] : [0, 1];
        step({ etap: e2, co: 'Wyłączamy $' + v2k + '$ spod ' + (roots.length > 1 ? 'pierwiastków' : 'pierwiastka'), przed: W(X3), po: W(cur), zmiana: { gdzie: [denPath], jak: jak4 }, reguła: 'pierwiastek-iloczynu',
            dlaczego: 'Pod [[pierwiastki|pierwiastkiem]] wyłączamy najwyższą potęgę $' + v + '$ i wyciągamy ją przed pierwiastek. Zostają liczby i ułamki z $' + v + '$ na dole.' });
        // 2) x → −∞: |x| = −x
        if (absK) {
            const po = L(fracT(cl(Rt), denOf((p) => p.root ? t.neg(outT(p, vPow(v, k))) : cl(p.tree))));
            step({ etap: e2, co: 'Dla $' + v + '\\to-\\infty$ jest $\\left|' + vk + '\\right|=-' + vk + '$', przed: W(cur), po: W(po), zmiana: { gdzie: [denPath] }, reguła: 'pierwiastek-z-kwadratu',
                dlaczego: 'Gdy $' + v + '$ dąży do $-\\infty$, jest ujemne, a wartość bezwzględna liczby ujemnej to liczba przeciwna.' });
            cur = po;
        }
        // 3) v^k przed nawias w mianowniku (i w liczniku, gdy to nie jednomian)
        const sgnF = negOdd ? -1 : 1;
        const body = denOf((p) => p.root ? (c.eq(p.c, c.ONE) ? t.sqrt(inside(p)) : imp(t.N(p.c), t.sqrt(inside(p)))) : termsOver(t.pScale(p.L, c.R(sgnF)), k, v));
        const den5 = sgnF < 0 ? t.neg(mulImp(vPow(v, k), body)) : mulImp(vPow(v, k), body);
        const mono = t.trim(R).filter((q) => !c.isZero(q)).length === 1 && t.deg(R) === k;
        const numB = mono ? t.N(t.lead(R)) : termsOver(R, k, v);
        const num5 = mono ? cl(Rt) : mulImp(vPow(v, k), cl(numB));
        const X5 = L(fracT(num5, den5));
        step({ etap: e2, co: 'Wyłączamy $' + (sgnF < 0 ? '-' : '') + vk + '$ przed nawias' + (mono ? ' w mianowniku' : ' w liczniku i mianowniku'), przed: W(cur), po: W(X5), zmiana: { gdzie: [X5.a.k === 'neg' ? [0, 0] : [0]] }, reguła: 'wylaczanie-przed-nawias',
            dlaczego: 'Każdy składnik mianownika ma czynnik $' + vk + '$, więc zapisujemy go raz przed [[nawiasy|nawiasem]].' });
        // 4) skracamy v^k
        const X6 = L(sgnF < 0 ? negT(fracT(cl(numB), cl(body))) : fracT(cl(numB), cl(body)));
        step({ etap: e2, co: 'Skracamy $' + vk + '$', przed: W(X5), po: W(X6), zmiana: { gdzie: [[0]] }, reguła: 'skracanie-ulamka',
            dlaczego: 'Ten sam czynnik w liczniku i w mianowniku skracamy, bo dla ' + vWord(v).replace('dużego', 'dalekiego') + ' nie jest zerem.' + (sgnF < 0 ? ' Minus z mianownika idzie przed ułamek.' : '') });
        // 5) wyrazy z v na dole → 0
        const lv = (/** @type {any} */ p) => p.root ? t.surdTree(/** @type {any} */ (t.surdEval(t.mul(t.N(p.c), t.sqrt(t.N(t.lead(p.P))))))) : t.N(c.mul(c.R(sgnF), t.deg(p.L) === k ? t.lead(p.L) : c.ZERO));
        const denV = sumOf([{ s: 1, t: lv(pr.A) }, { s: -pr.sg, t: lv(pr.B) }]);
        const numV = t.N(t.deg(R) === k ? t.lead(R) : c.ZERO);
        const X7 = c.isZero(numV.k === 'num' ? numV.v : c.ONE) ? t.N(0) : sgnF < 0 ? negT(fracT(numV, denV)) : fracT(numV, denV);
        step({ etap: e2, co: 'Wyrazy z $' + v + '$ w mianowniku dążą do 0', przed: W(X6), po: W(X7), reguła: 'granica-ilorazu',
            dlaczego: 'Ułamek $\\frac{c}{' + v + '}$ jest coraz bliższy 0, a pod [[pierwiastki|pierwiastkiem]] zostaje sama liczba. Mianownik dąży do liczby różnej od 0.' });
        const V = t.surdEval(X7);
        if (!V) throw new Error('sprzężenie: wynik poza q√r');
        simplifySteps((k) => step(k), X7, numV, denV, sgnF, V, e2);
        return { steps: out, value: V };
    }
    /**
     * liczba → postać q√r: „Dodajemy w mianowniku”, „Usuwamy niewymierność” / „Skracamy”
     * @param {(k: any) => void} step @param {any} X liczba-drzewo @param {any} numV @param {any} denV @param {number} sg @param {any} V
     * @param {number} etap
     */
    function simplifySteps(step, X, numV, denV, sg, V, etap) {
        const t = T(), fin = t.surdTree(V);
        if (t.treeText(X) === t.treeText(fin)) return;
        const dv = t.surdEval(denV), nv = t.surdEval(numV), nT = nv ? t.surdTree(nv) : cl(numV);
        let cur = X;
        if (dv && !C().isZero(dv.q)) {
            const fr = fracT(nT, t.surdTree(dv)), mid = sg < 0 ? negT(fr) : fr;
            if (t.treeText(mid) !== t.treeText(X) && t.treeText(mid) !== t.treeText(fin)) {
                step({ etap, co: t.treeText(nT) === t.treeText(numV) ? 'Liczymy mianownik' : 'Liczymy licznik i mianownik', przed: W(X), po: W(mid), reguła: 'wyrazy-podobne',
                    dlaczego: 'Dodajemy liczby w mianowniku; takie same [[pierwiastki|pierwiastki]] dodajemy jak wyrazy podobne: $\\sqrt{a}+\\sqrt{a}=2\\sqrt{a}$.' });
                cur = mid;
            }
        }
        const irr = !!dv && dv.r > 1n;
        if (!irr && cur === X && /[+−]/.test(t.treeText(X).replace(/^−/, ''))) { // 1/(2 + 3) = 1/5: samo liczenie
            step({ etap, co: 'Liczymy', przed: W(cur), po: W(fin), reguła: 'kolejnosc-dzialan', dlaczego: 'Dodajemy liczby w liczniku i mianowniku, potem skracamy ułamek.' });
            return;
        }
        step({ etap, co: irr ? 'Usuwamy niewymierność z mianownika' : 'Skracamy ułamek', przed: W(cur), po: W(fin), reguła: irr ? 'usuwanie-niewymiernosci' : 'skracanie-ulamka',
            dlaczego: irr ? 'Mnożymy licznik i mianownik przez $\\sqrt{' + (dv ? String(dv.r) : '') + '}$, bo $\\sqrt{a}\\cdot\\sqrt{a}=a$. W mianowniku zostaje liczba bez [[pierwiastki|pierwiastka]], potem skracamy.'
                : 'Dzielimy licznik i mianownik przez ich wspólny dzielnik.' });
    }

    /** wynik q√r @param {any} b @param {any} x @param {any} V @param {number} etap */
    function rootResult(b, x, V, etap) {
        const res = T().surdTree(V);
        b.krok({ etap, co: 'Wynik', przed: W(x.X), po: W(res), relacja: '=', stwierdzenie: true,
            dlaczego: 'Granica wyszła równa $' + tex(res) + '$. Sprawdzenie na liczbach jest niżej.' });
        b.wynik(W(res));
    }

    /** rozpoznanie: ∞ − ∞ z pierwiastkami w ±∞ (para / mnożnik / pary) albo 0/0 w punkcie @param {{zadanie: string, tytuł: string}} task */
    function analyzeRoot(task) {
        const x = headOf(task);
        if (!x || !hasSqrt(x.tree)) return null;
        return x.atInf ? rootInf(x) : rootZero(x);
    }
    /** @param {any} x */
    function rootInf(x) {
        const t = T(), c = C(), v = x.v;
        let body = x.tree, M = null, Mtree = null;
        if (body.k === 'mul' && (body.b.k === 'add' || body.b.k === 'sub')) { M = t.polyOf(body.a, v); Mtree = body.a; body = body.b; if (!M || t.deg(M) < 1) return null; }
        if (body.k !== 'add' && body.k !== 'sub') return null;
        const ps = piecesOf(body, v);
        if (!ps || ps.length < 2 || !ps.some((p) => p.root)) return null;
        if (ps.length === 2) {
            const pr = mkPair(ps[0], ps[1]), info = pr && pairInfo(pr, M, x);
            if (!info) return null;
            const own = M ? pairInfo(pr, null, x) : info; // 0·∞, gdy sam nawias dąży do 0
            return Object.assign(x, { kind: 'pair', pr, info, Mtree, zeroInf: !!(M && own && c.isZero(own.L.q)), L: info.L });
        }
        if (M) return null;
        // G1: jeden kawałek z mnożnikiem m, m kawałków o przeciwnym znaku → m par
        const m = ps.length - 1;
        const bigI = ps.findIndex((p) => p.root && c.eq(p.c, c.R(m)));
        if (bigI < 0) return null;
        const big = ps[bigI], rest = ps.filter((p) => p !== big);
        // shortcut: przy −2n stary sposób ma też wariant „Sprzężenie całości” (podwójne sprzężenie) — do E2e zostaje adapter
        if (!big.root) return null;
        if (rest.some((p) => p.s !== -big.s || (p.root && !c.eq(p.c, c.ONE)))) return null;
        const unit = Object.assign({}, big, { c: c.ONE });
        const pairs = rest.map((p) => mkPair(p, unit));
        if (pairs.some((p) => !p)) return null;
        const infos = pairs.map((p) => pairInfo(p, null, x));
        if (infos.some((i) => !i)) return null;
        let L = /** @type {any} */ ({ q: c.ZERO, r: 1n });
        for (const i of infos) { L = t.surdEval(t.add(t.surdTree(L), t.surdTree(i.L))); if (!L) return null; }
        return Object.assign(x, { kind: 'pairs', big, unit, m, pairs, infos, L });
    }
    /** strona ułamka w 0/0: wielomian albo dwumian c√P ± L zerujący się w a @param {any} n @param {any} x @returns {any} */
    function zeroSide(n, x) {
        const t = T(), c = C(), v = x.v;
        const P = t.polyOf(n, v);
        if (P) return c.isZero(t.pAt(P, x.a)) && t.deg(P) >= 1 ? { root: false, P, tree: n } : null;
        const ps = piecesOf(n, v);
        if (!ps || ps.length !== 2 || ps.filter((p) => p.root).length !== 1) return null;
        const pr = mkPair(ps[0], ps[1]);
        if (!pr) return null;
        const val = (/** @type {any} */ p) => p.root ? t.surdEval(t.mul(t.N(p.c), t.sqrt(t.N(t.pAt(p.P, x.a))))) : { q: t.pAt(p.L, x.a), r: 1n };
        const a = val(pr.A), b = val(pr.B);
        if (!a || !b || a.r !== 1n || b.r !== 1n || c.isZero(a.q) || !c.isZero(c.add(a.q, c.mul(c.R(pr.sg), b.q)))) return null;
        return { root: true, pr, tree: n, P: t.pSub(sqPoly(pr.A), sqPoly(pr.B)), conjAt: c.add(a.q, a.q) };
    }
    /** @param {any} x */
    function rootZero(x) {
        const t = T(), c = C();
        if (x.tree.k !== 'div') return null;
        const N = zeroSide(x.tree.a, x), D = zeroSide(x.tree.b, x);
        if (!N || !D || (!N.root && !D.root)) return null;
        const [mN, rN] = t.pMult(N.P, x.a), [mD, rD] = t.pMult(D.P, x.a);
        if (!mD || mN < mD) return null;
        const L = mN > mD ? c.ZERO : c.div(c.mul(t.pAt(rN, x.a), D.root ? D.conjAt : c.ONE), c.mul(t.pAt(rD, x.a), N.root ? N.conjAt : c.ONE));
        return Object.assign(x, { kind: '0/0', N, D, L: { q: L, r: 1n } });
    }

    /** ∞ − ∞ w parach (G1) @param {any} b @param {any} x */
    function pairsSteps(b, x) {
        const t = T(), c = C(), v = x.v;
        const parts = x.pairs.map((/** @type {any} */ pr) => pairT(pr, pr.sg));
        const flat = sumOf(parts.flatMap((/** @type {any} */ p) => termsOf(p).map((q) => ({ s: q.s, t: q.n }))));
        const X1 = t.lim(v, x.t, flat);
        const bigT = pieceT(x.big), unitT = pieceT(x.unit);
        b.krok({ etap: 1, co: 'Rozbijamy $' + tex(bigT) + '$ na ' + x.m + ' równe części', przed: W(x.X), po: W(X1), relacja: '=', reguła: 'wyrazy-podobne', zmiana: { gdzie: [[0]] },
            dlaczego: '$' + tex(bigT) + '=' + Array(x.m).fill(tex(unitT)).join('+') + '$. Każdą część dobieramy w parę z jednym [[pierwiastki|pierwiastkiem]], który rośnie tak samo szybko.' });
        const lims = parts.map((/** @type {any} */ p) => t.lim(v, x.t, p));
        const X2 = sumOf(lims.map((/** @type {any} */ l) => ({ s: 1, t: l })));
        b.krok({ etap: 1, co: 'Granica sumy to suma granic', przed: W(X1), po: W(X2), relacja: '=', reguła: 'granica-sumy',
            dlaczego: 'Każda para ma skończoną [[granice|granicę]] (sprawdzimy to zaraz), więc granicę sumy wolno liczyć osobno dla każdej pary.' });
        // ścieżka i-tej granicy w łańcuchu ((l0 + l1) + l2) …
        const pathOf = (/** @type {number} */ i) => Array(Math.max(0, lims.length - 1 - Math.max(i, 1))).fill(0).concat(lims.length > 1 ? [i ? 1 : 0] : []);
        let cur = X2;
        const vals = [];
        x.pairs.forEach((/** @type {any} */ pr, /** @type {number} */ i) => {
            const ch = pairChain(x, pr, x.infos[i], null, 2, 2);
            vals.push(t.surdTree(ch.value));
            const po = sumOf(lims.map((/** @type {any} */ l, /** @type {number} */ j) => ({ s: 1, t: j <= i ? cl(vals[j]) : cl(l) })));
            b.krok({ etap: 2, co: (i ? 'Liczymy następną granicę' : 'Liczymy pierwszą granicę') + ' przez sprzężenie', przed: W(cur), po: W(po), relacja: '=', reguła: 'sprzezenie',
                zmiana: { gdzie: [pathOf(i)], jak: ch.steps }, dlaczego: 'Mnożymy parę przez sprzężenie, pozbywamy się [[pierwiastki|pierwiastków]] i wyłączamy najwyższą potęgę. Szczegóły w „Pokaż, jak”.' });
            cur = po;
        });
        const fin = t.surdTree(x.L);
        if (t.treeText(fin) !== t.treeText(cur)) b.krok({ etap: 2, co: 'Dodajemy', przed: W(cur), po: W(fin), relacja: '=', reguła: 'wyrazy-podobne',
            dlaczego: 'Zostaje suma liczb' + (x.L.r > 1n ? '; takie same pierwiastki dodajemy jak wyrazy podobne.' : '.') });
        void c;
    }

    /** 0/0 w punkcie: sprzężenie licznika i/lub mianownika @param {any} b @param {any} x */
    function zeroSteps(b, x) {
        const t = T(), c = C(), v = x.v, { N, D } = x;
        const L = (/** @type {any} */ e) => t.lim(v, x.t, e, x.src);
        const cjN = N.root ? pairT(N.pr, -N.pr.sg) : null, cjD = D.root ? pairT(D.pr, -D.pr.sg) : null;
        const K = cjN && cjD ? imp(cl(cjN), cl(cjD)) : cl(cjN || cjD);
        const X1 = L(t.mul(t.div(cl(N.tree), cl(D.tree)), t.div(K, cl(K))));
        const kto = cjN && cjD ? 'licznika i mianownika' : cjN ? 'licznika' : 'mianownika';
        b.krok({ etap: 1, co: 'Mnożymy przez sprzężenie ' + kto, przed: W(x.X), po: W(X1), relacja: '=', reguła: 'sprzezenie', zmiana: { gdzie: [[0, 1]] },
            dlaczego: 'Mnożymy i dzielimy przez $' + tex(K) + '$: ' + (cjN && cjD ? 'każdy dwumian z pierwiastkiem' : 'dwumian z pierwiastkiem') + ' ze zmienionym znakiem w środku. To mnożenie przez 1, a [[pierwiastki|pierwiastek]] zniknie ze wzoru $(a-b)(a+b)=a^{2}-b^{2}$.' });
        const side = (/** @type {any} */ S, /** @type {any} */ other) => { const a = S.root ? sqDiff(S.pr) : cl(S.tree); return other ? imp(a, cl(other)) : a; };
        const X2 = L(t.div(side(N, cjD), side(D, cjN)));
        const sqPaths = [];
        if (N.root) sqPaths.push(cjD ? [0, 0, 0] : [0, 0]);
        if (D.root) sqPaths.push(cjN ? [0, 1, 0] : [0, 1]);
        b.krok({ etap: 1, co: 'Mnożymy ułamki i korzystamy ze wzoru $(a-b)(a+b)=a^{2}-b^{2}$', przed: W(X1), po: W(X2), relacja: '=', reguła: 'sprzezenie', zmiana: { gdzie: sqPaths },
            dlaczego: 'Dwumian razy jego sprzężenie to [[wzory-skrocone|różnica kwadratów]]. Drugie sprzężenie zostaje po drugiej stronie kreski ułamkowej.' });
        const NP = t.polyTree(N.P, v), DP = t.polyTree(D.P, v);
        const sideP = (/** @type {any} */ S, /** @type {any} */ p, /** @type {any} */ other) => { const a = S.root ? cl(p) : cl(S.tree); return other ? imp(a, cl(other)) : a; };
        const X3 = L(t.div(sideP(N, NP, cjD), sideP(D, DP, cjN)));
        const jak = (N.root ? sqJak(N.pr, v, 1, 'w liczniku') : []).concat(D.root ? sqJak(D.pr, v, 1, 'w mianowniku') : []);
        b.krok({ etap: 1, co: 'Pierwiastki znikają', przed: W(X2), po: W(X3), relacja: '=', reguła: 'wyrazy-podobne', zmiana: { gdzie: sqPaths, jak },
            dlaczego: 'Kwadrat [[pierwiastki|pierwiastka]] to liczba spod pierwiastka. Zostaje zwykły wielomian, który też zeruje się dla $' + v + '=' + tgtTex(x) + '$.' });
        const top = splitLin(x, N.P, N.root ? NP : N.tree, 'w liczniku', 2), bot = splitLin(x, D.P, D.root ? DP : D.tree, 'w mianowniku', 2);
        const mk = (/** @type {any} */ a, /** @type {any} */ other) => other ? imp(a, cl(other)) : a;
        let cur = X3;
        if (top.jak.length || bot.jak.length) {
            const po = L(t.div(mk(cl(top.tree), cjD), mk(cl(bot.tree), cjN)));
            const gd = [];
            if (top.jak.length) gd.push(cjD ? [0, 0, 0] : [0, 0]);
            if (bot.jak.length) gd.push(cjN ? [0, 1, 0] : [0, 1]);
            b.krok({ etap: 2, co: 'Wyłączamy $' + tex(linOf(x)) + '$', przed: W(cur), po: W(po), relacja: '=', reguła: 'skladanie-rozkladu', zmiana: { gdzie: gd, jak: top.jak.concat(bot.jak) },
                dlaczego: 'Wielomian zeruje się dla $' + v + '=' + tgtTex(x) + '$, więc ma czynnik $' + tex(linOf(x)) + '$. Wypisujemy go, żeby dało się skrócić.' });
            cur = po;
        }
        const keep = top.m - bot.m, one = (/** @type {any} */ r) => r.k === 'num' && c.eq(r.v, c.ONE);
        const numL = keep ? (one(top.rest) ? linPow(x, keep) : t.mul(linPow(x, keep), top.rest)) : top.rest;
        const factors = (/** @type {any[]} */ xs) => { const f = xs.filter((q) => q && !one(q)); return f.length ? f.reduce((a, q) => imp(a, q)) : t.N(1); };
        const X5 = L(fracT(factors([numL, cjD && cl(cjD)]), factors([bot.rest, cjN && cl(cjN)])));
        b.krok({ etap: 2, co: 'Skracamy $' + tex(linPow(x, bot.m)) + '$', przed: W(cur), po: W(X5), relacja: '=', reguła: 'skracanie-czynnika-w-granicy', zmiana: { gdzie: [[0]] },
            dlaczego: 'Przy $' + v + '\\to ' + tgtTex(x) + '$ nawias $' + tex(linOf(x)) + '$ nie jest zerem (zmienna tylko się zbliża), więc wolno go skrócić.' });
        // x → a; „2x” po wstawieniu to „2 · 2”, więc mnożenie przez liczbę dostaje kropkę
        /** @param {any} n @returns {any} */
        const sub = (n) => {
            if (n.k === 'var' && n.v === v) return t.N(x.a);
            const o = Object.fromEntries(Object.entries(n).map(([k, q]) => [k, q && typeof q === 'object' && typeof q.k === 'string' ? sub(q) : q]));
            if (o.k === 'mul' && o.implicit && (o.b.k === 'num' || o.b.k === 'neg' || o.b.k === 'pow' && o.b.a.k !== 'var')) o.implicit = false;
            return o;
        };
        const Xs = sub(cl(X5.a));
        b.krok({ etap: 2, co: 'Wstawiamy $' + v + '=' + tgtTex(x) + '$', przed: W(X5), po: W(Xs), relacja: '=', reguła: 'granica-ciaglosc',
            dlaczego: 'Mianownik nie jest już zerem, więc [[granice|granica]] to po prostu wartość w punkcie.' });
        const fin = t.surdTree(x.L);
        if (t.treeText(fin) !== t.treeText(Xs)) b.krok({ etap: 2, co: 'Liczymy', przed: W(Xs), po: W(fin), relacja: '=', reguła: 'kolejnosc-dzialan',
            dlaczego: rootsThen(Xs) });
    }

    /** krok-diagnoza dla pierwiastków @param {any} b @param {any} x */
    function rootTypeStep(b, x) {
        if (x.kind === '0/0') return ratTypeStep(b, x);
        const sym = '[[granice|symbol nieoznaczony]]';
        const dl = x.zeroInf
            ? 'Nawias z pierwiastkami dąży do 0, a $' + tex(x.Mtree) + '$ rośnie bez końca. To ' + sym + ' $\\left[0\\cdot\\infty\\right]$: najpierw pozbywamy się różnicy pierwiastków.'
            : 'Składniki rosną bez końca, a odejmujemy je od siebie. To ' + sym + ' $\\left[\\infty-\\infty\\right]$: wynik zależy od tego, co dokładnie zostaje po odjęciu, więc pozbywamy się [[pierwiastki|pierwiastków]].';
        const co = x.t === 'inf' ? 'Sprawdzamy, co wychodzi dla bardzo ' + vWord(x.v) : 'Sprawdzamy, co wychodzi dla $' + x.v + '\\to-\\infty$';
        b.krok({ etap: 0, co, po: W(x.X), relacja: ':', stwierdzenie: true, reguła: 'nieoznaczone', dlaczego: dl });
    }

    /** @type {any[]} */
    const ROOT_METHODS = [
        {
            id: 'n-sprzezenie', nazwa: 'Sprzężenie', rodzaj: 'szkoła', polecany: true, dział: 'granice', zastępuje: ['Granica'],
            opis: 'Mnożymy i dzielimy przez to samo wyrażenie ze zmienionym znakiem w środku. Ze wzoru $(a-b)(a+b)=a^{2}-b^{2}$ pierwiastki znikają.',
            plan: ['Symbol', 'Sprzężenie', 'Liczba'],
            pasuje: analyzeRoot,
            rozwiąż(/** @type {any} */ x, /** @type {any} */ b) {
                rootTypeStep(b, x);
                if (x.kind === 'pair') { for (const k of pairChain(x, x.pr, x.info, x.Mtree, 1, 2).steps) b.krok(k); }
                else if (x.kind === 'pairs') pairsSteps(b, x);
                else zeroSteps(b, x);
                rootResult(b, x, x.L, 2);
            },
        },
    ];
    ROOT_METHODS.forEach((m) => REG().register(m));

    // ── E2e: ∞/∞ z pierwiastkami — „Najwyższa potęga” (plan E2e). Składnik: c·vᵏ·ʳ√P; rzędy liczone w dwunastych częściach ──

    /** pierwiastek r-tego stopnia z wymiernego, gdy wychodzi wymierny (∛8 = 2) @param {any} a @param {number} r @returns {any} */
    function rootQ(a, r) {
        const c = C();
        if (a.n < 0n) return null;
        const ir = (/** @type {bigint} */ n) => { let x = BigInt(Math.round(Number(n) ** (1 / r))); for (const y of [x - 1n, x, x + 1n]) if (y >= 0n && y ** BigInt(r) === n) return y; return null; };
        const p = ir(a.n), q = ir(a.d);
        return p !== null && q !== null ? c.div(c.R(p), c.R(q)) : null;
    }
    /** składnik ilorazu: {s, c, k, r, P, ord} (ord w dwunastych) albo null @param {{s: number, n: any}} q @param {string} v */
    function rterm(q, v) {
        const t = T(), c = C(), fs = /** @type {any[]} */ ([]);
        (function fl(/** @type {any} */ n) { if (n.k === 'mul') { fl(n.a); fl(n.b); } else fs.push(n); })(q.n);
        let co = c.ONE, k = 0, /** @type {any} */ root = null;
        for (const f of fs) {
            const ri = f.k === 'sqrt' ? { r: 2, rad: f.a } : f.k === 'pow' && f.b.k === 'num' && f.b.v.n === 1n && f.b.v.d >= 2n && f.b.v.d <= 4n ? { r: Number(f.b.v.d), rad: f.a } : null;
            if (ri) { const P = t.polyOf(ri.rad, v); if (root || !P) return null; root = Object.assign(ri, { P }); continue; }
            const p = t.polyOf(f, v);
            if (!p) return null;
            const nz = p.map((x, i) => [x, i]).filter(([x]) => !c.isZero(x));
            if (nz.length !== 1) return null; // tylko jednomiany: 3n, 2n√n
            co = c.mul(co, nz[0][0]); k += nz[0][1];
        }
        const s = sgn(co) < 0 ? -q.s : q.s;
        co = sgn(co) < 0 ? c.neg(co) : co;
        if (!root) return { s, c: co, k, r: 0, P: null, ord: 12 * k };
        const d = Math.max(0, t.deg(root.P));
        return { s, c: co, k, r: root.r, P: root.P, ord: 12 * k + 12 * d / root.r };
    }
    /** v^(e/12) dla e podzielnego przez 6: n, √n, n√n, n² @param {string} v @param {number} e */
    function powQ(v, e) {
        const t = T(), m = Math.floor(e / 12), half = e % 12 === 6;
        if (!half) return vPow(v, m);
        return m ? imp(vPow(v, m), t.sqrt(t.V(v))) : t.sqrt(t.V(v));
    }
    /** ʳ√(drzewo) @param {any} a @param {number} r */
    const rootT = (a, r) => r === 2 ? T().sqrt(a) : T().pow(Object.assign(a, { paren: true }), T().N(C().div(C().ONE, C().R(r))));
    /** wartość ʳ√a (√ → q√r, ∛ → tylko wymierne) jako q√r albo null @param {any} a @param {number} r */
    const rootVal = (a, r) => r === 2 ? T().surdOf(a) : (() => { const q = rootQ(a, r); return q && { q, r: 1n }; })();

    /** rozpoznanie ∞/∞ z pierwiastkami @param {{zadanie: string, tytuł: string}} task */
    function analyzeRootRat(task) {
        const x = headOf(task);
        if (!x || !x.atInf || x.tree.k !== 'div' || !hasRoot(x.tree)) return null;
        const t = T(), c = C(), v = x.v, neg = x.t === '-inf';
        const side = (/** @type {any} */ n) => { const ts = termsOf(n).map((q) => rterm(q, v)); return ts.some((q) => !q) ? null : ts; };
        const num = side(x.tree.a), den = side(x.tree.b);
        if (!num || !den) return null;
        const K = Math.max(...den.map((q) => q.ord)), Kn = Math.max(...num.map((q) => q.ord));
        if (K <= 0 || Kn > K || Kn <= 0 || K % 6 || (neg && K % 12)) return null; // stała przez ∞ i wynik ∞ — adapter
        for (const q of num.concat(den)) {
            if (!q.r || t.deg(q.P) < 1) continue;
            const tr = q.r * (K - 12 * q.k);
            if (tr % 12 || tr < 0) return null;
            q.t = tr / 12;
            if (neg) { // x → −∞: pierwiastek parzystego stopnia tylko z dodatniego, tylko bez xᵏ przed nim
                if (q.k || (q.r % 2 === 0 && sAt(q.P, x.t) < 0)) return null;
                if (q.r % 2 === 0 && (K / 12) % 2) q.flip = true;
            }
        }
        // wartości po przejściu do granicy (składniki niższego rzędu → 0)
        const val = (/** @type {any} */ q) => {
            if (q.ord !== K) return { q: c.ZERO, r: 1n };
            if (!q.r) return { q: c.mul(c.R(q.s), q.c), r: 1n };
            const lead = t.deg(q.P) < 1 ? q.P[0] : t.lead(q.P), rv = rootVal(lead, q.r);
            return rv && { q: c.mul(c.mul(c.R(q.s * (q.flip ? -1 : 1)), q.c), rv.q), r: rv.r };
        };
        const sum = (/** @type {any[]} */ qs) => { let a = /** @type {any} */ ({ q: c.ZERO, r: 1n }); for (const q of qs) { const b = val(q); if (!a || !b) return null; a = t.surdEval(t.add(t.surdTree(a), t.surdTree(b))); } return a; };
        const Nv = sum(num), Dv = sum(den);
        if (!Nv || !Dv || c.isZero(Dv.q)) return null;
        const L = t.surdEval(t.div(t.surdTree(Nv), t.surdTree(Dv)));
        return L && Object.assign(x, { kind: 'inf/inf', num, den, K, val, L });
    }
    /** @param {any} n @returns {boolean} */
    const hasRoot = (n) => !!n && typeof n === 'object' && (n.k === 'sqrt' || n.k === 'pow' && n.b && n.b.k === 'num' && n.b.v.n === 1n && n.b.v.d > 1n || hasRoot(n.a) || hasRoot(n.b));

    /** ∞/∞ z pierwiastkami: dzielimy przez v^K, wyrazy → 0, liczymy @param {any} b @param {any} x */
    function rootRatSteps(b, x) {
        const t = T(), c = C(), v = x.v, K = x.K, neg = x.t === '-inf';
        const VK = powQ(v, K), vk = tex(VK);
        const L = (/** @type {any} */ e) => t.lim(v, x.t, e);
        /** składnik bez znaku jako drzewo (jak w zadaniu) @param {any} q */
        const orig = (q) => {
            const coef = c.eq(q.c, c.ONE) && (q.k || q.r) ? null : t.N(q.c);
            const parts = [coef, q.k ? vPow(v, q.k) : null, q.r ? rootT(t.polyTree(q.P, v), q.r) : null].filter(Boolean);
            return parts.reduce((a, p) => imp(a, p));
        };
        /** składnik podzielony przez v^K @param {any} q */
        const over = (q) => {
            if (!q.r || t.deg(q.P) < 1) { // jednomian (może ze stałym pierwiastkiem)
                const coef = q.r ? (c.eq(q.c, c.ONE) ? rootT(t.N(q.P[0]), q.r) : imp(t.N(q.c), rootT(t.N(q.P[0]), q.r))) : t.N(q.c);
                const e = q.ord - K;
                if (!e) return coef;
                if (e > 0) return q.r || !c.eq(q.c, c.ONE) ? imp(coef, powQ(v, e)) : powQ(v, e);
                return t.div(coef, powQ(v, -e));
            }
            const nz = q.P.filter((/** @type {any} */ a) => !c.isZero(a)), rv = nz.length === 1 ? rootVal(t.lead(q.P), q.r) : null;
            if (rv && (q.ord - K) % 6 === 0) { // jednomian pod pierwiastkiem: 6√n/(n√n) = 6/n
                const coef = t.surdTree({ q: c.mul(q.c, rv.q), r: rv.r }), e = q.ord - K;
                return !e ? coef : e > 0 ? imp(coef, powQ(v, e)) : t.div(coef, powQ(v, -e));
            }
            const inside = q.t ? termsOver(q.P, q.t, v) : t.polyTree(q.P, v);
            const sv = inside.k === 'num' ? rootVal(inside.v, q.r) : null;
            if (sv) return t.surdTree({ q: c.mul(q.c, sv.q), r: sv.r }); // 3√n/√n = 3
            const rt = rootT(inside, q.r);
            return c.eq(q.c, c.ONE) ? rt : imp(t.N(q.c), rt);
        };
        const sideT = (/** @type {any[]} */ qs, /** @type {(q: any) => any} */ f) => sumOf(qs.map((q) => ({ s: q.s * (q.flip ? -1 : 1), t: f(q) })));
        // krok 0: symbol
        b.krok({ etap: 0, co: x.t === 'inf' ? 'Sprawdzamy, co wychodzi dla bardzo ' + vWord(v) : 'Sprawdzamy, co wychodzi dla $' + v + '\\to-\\infty$', po: W(x.X), relacja: ':', stwierdzenie: true, reguła: 'nieoznaczone',
            dlaczego: 'Licznik i mianownik rosną bez końca. To [[granice|symbol nieoznaczony]] $\\left[\\frac{\\infty}{\\infty}\\right]$: wynik zależy od tego, co rośnie najszybciej, więc dzielimy przez najszybciej rosnący składnik mianownika.' });
        // krok 1: dzielimy przez v^K (podkroki: pierwiastki)
        const jak = [];
        for (const q of x.num.concat(x.den)) {
            if (!q.r || t.deg(q.P) < 1) continue;
            const o = orig(q);
            if (neg) {
                if (!q.flip) continue;
                const po = imp(c.eq(q.c, c.ONE) ? t.abs(VK) : imp(t.N(q.c), t.abs(VK)), rootT(termsOver(q.P, q.t, v), q.r));
                jak.push({ etap: 1, co: 'Wyłączamy $' + v + '^{' + q.t + '}$ spod pierwiastka', przed: W(o), po: W(po), relacja: '=', reguła: 'pierwiastek-z-kwadratu',
                    dlaczego: '$\\sqrt{' + v + '^{' + q.t + '}}=\\left|' + vk + '\\right|$, bo [[pierwiastki|pierwiastek]] nie daje liczby ujemnej. Dla $' + v + '<0$ to $-' + vk + '$, więc po podzieleniu przez $' + vk + '$ zostaje minus.' });
            } else {
                jak.push({ etap: 1, co: 'Dzielimy pierwiastek przez $' + vk + '$', przed: W(t.div(o, cl(VK))), po: W(over(q)), relacja: '=', reguła: 'pierwiastek-iloczynu',
                    dlaczego: 'Dzielnik wchodzi pod [[pierwiastki|pierwiastek]] jako $' + (q.t ? v + (q.t > 1 ? '^{' + q.t + '}' : '') : '1') + '$, bo $' + vk + '=\\sqrt' + (q.r > 2 ? '[' + q.r + ']' : '') + '{' + (q.t ? v + (q.t > 1 ? '^{' + q.t + '}' : '') : '1') + '}$' + (q.k ? ' (po skróceniu $' + v + (q.k > 1 ? '^{' + q.k + '}' : '') + '$ przed pierwiastkiem)' : '') + '. Potem dzielimy wyraz po wyrazie.' });
            }
        }
        const X1 = L(t.div(sideT(x.num, over), sideT(x.den, over)));
        b.krok({ etap: 1, co: 'Dzielimy licznik i mianownik przez $' + vk + '$', przed: W(x.X), po: W(X1), relacja: '=', reguła: 'granica-najwyzsza-potega', zmiana: { gdzie: [[0]], jak },
            dlaczego: '$' + vk + '$ rośnie najszybciej w mianowniku. Po podzieleniu każdy wolniej rosnący składnik ma $' + v + '$ na dole i dąży do 0' + (neg ? '. Dla $' + v + '<0$ pierwiastek z $' + v + '^{2}$ to $-' + v + '$, stąd minusy.' : '.') });
        // krok 2: wyrazy z v na dole → 0
        const vt = (/** @type {any[]} */ qs) => { const xs = qs.map((q) => ({ s: 1, t: t.surdTree(/** @type {any} */ (x.val(q))) })).filter((p) => !(p.t.k === 'num' && c.isZero(p.t.v))); return xs.length ? sumOf(xs) : t.N(0); };
        const numV = vt(x.num), denV = vt(x.den);
        const X2 = numV.k === 'num' && c.isZero(numV.v) ? t.N(0) : fracT(numV, denV);
        b.krok({ etap: 2, co: 'Wyrazy z $' + v + '$ w mianowniku dążą do 0', przed: W(X1), po: W(X2), relacja: '=', reguła: 'granica-ilorazu',
            dlaczego: 'Ułamek z $' + v + '$ na dole jest coraz bliższy 0, a pod [[pierwiastki|pierwiastkiem]] zostaje sama liczba. Mianownik dąży do liczby różnej od 0.' });
        simplifySteps((k) => b.krok(Object.assign({ relacja: '=' }, k)), X2, numV, denV, 1, x.L, 2);
        rootResult(b, x, x.L, 2);
    }
    REG().register({
        id: 'n-najwyzsza-potega-pierw', nazwa: 'Najwyższa potęga', rodzaj: 'szkoła', polecany: true, dział: 'granice', zastępuje: ['Granica'],
        opis: 'Dzielimy licznik i mianownik przez najszybciej rosnący składnik mianownika (np. $n$ albo $\\sqrt{n}$). Reszta ma $n$ na dole i dąży do 0.',
        plan: ['Symbol', 'Najwyższa potęga', 'Liczba'],
        pasuje: analyzeRootRat,
        rozwiąż: (/** @type {any} */ x, /** @type {any} */ b) => rootRatSteps(b, x),
    });

    // ── E2f: sprzężenie z ∛ i ∜ (plan E2f). Kawałek pary: c·ʳ√P (r = 2, 3, 4) albo wielomian L. ──
    // Para a − b razy mnożnik daje aᵐ − bᵐ: ∛ — a² + ab + b² (m = 3); ∜ — dwa sprzężenia: (a + b) daje √P − √Q, potem
    // (√P + √Q); drugi sposób ∜ — od razu a³ + a²b + ab² + b³ (wzór a⁴ − b⁴). Jeden silnik „rund” dla ∞ − ∞ i 0/0.

    /** @param {any} n */
    const isRootPow = (n) => n.k === 'pow' && n.b.k === 'num' && !n.b.dec && n.b.v.n === 1n && (n.b.v.d === 3n || n.b.v.d === 4n);
    /** @param {any} a @param {number} e */
    const qPow = (a, e) => { let o = C().ONE; for (let i = 0; i < e; i++) o = C().mul(o, a); return o; };
    /** @param {any[]} p @param {number} e */
    const polyPow = (p, e) => { let o = [C().ONE]; for (let i = 0; i < e; i++) o = T().pMul(o, p); return o; };
    /** ʳ√a wymierny, też z ujemnej przy nieparzystym r @param {any} a @param {number} r */
    const rootQs = (a, r) => a.n < 0n ? (r % 2 ? (() => { const q = rootQ(C().neg(a), r); return q && C().neg(q); })() : null) : rootQ(a, r);
    /** @param {number} a @param {number} b @returns {number} */
    const gcdN = (a, b) => b ? gcdN(b, a % b) : a;

    /** kawałek pary @param {{s: number, n: any}} q @param {string} v */
    function pieceR(q, v) {
        const t = T(), c = C(), n = q.n;
        const rt = n.k === 'sqrt' ? { co: c.ONE, r: 2, rad: n.a } : isRootPow(n) ? { co: c.ONE, r: Number(n.b.v.d), rad: n.a }
            : n.k === 'mul' && n.a.k === 'num' && (n.b.k === 'sqrt' || isRootPow(n.b)) ? { co: n.a.v, r: n.b.k === 'sqrt' ? 2 : Number(n.b.b.v.d), rad: n.b.a } : null;
        if (rt) { const P = t.polyOf(rt.rad, v); return P && t.deg(P) >= 1 && sgn(rt.co) > 0 ? { s: q.s, root: true, c: rt.co, r: rt.r, P } : null; }
        const L = t.polyOf(n, v);
        return L && t.deg(L) >= 0 ? { s: q.s, root: false, L } : null;
    }
    /** para a − b z pierwiastkiem jednego stopnia: {A, B, r} @param {any} n @param {string} v */
    function pairR(n, v) {
        if (n.k !== 'add' && n.k !== 'sub') return null;
        const qs = termsOf(n);
        if (qs.length !== 2) return null;
        const ps = qs.map((q) => pieceR(q, v));
        if (!ps[0] || !ps[1]) return null;
        const rs = ps.filter((p) => p.root).map((p) => p.r);
        if (!rs.length || (rs.length === 2 && rs[0] !== rs[1])) return null;
        // a − b; przy ∛ także a + b (mnożnik a² − ab + b², wzór a³ + b³)
        const pr = ps[0].s > 0 && ps[1].s < 0 ? { A: ps[0], B: ps[1], sg: -1 } : ps[1].s > 0 && ps[0].s < 0 ? { A: ps[1], B: ps[0], sg: -1 }
            : rs[0] === 3 && ps[0].s > 0 && ps[1].s > 0 ? { A: ps[0].root ? ps[0] : ps[1], B: ps[0].root ? ps[1] : ps[0], sg: 1 } : null;
        return pr && Object.assign(pr, { r: rs[0] });
    }
    /** kawałek bez znaku jako drzewo @param {any} p @param {string} v */
    const pieceRT = (p, v) => p.root ? (C().eq(p.c, C().ONE) ? rootT(T().polyTree(p.P, v), p.r) : imp(T().N(p.c), rootT(T().polyTree(p.P, v), p.r))) : T().polyTree(p.L, v);
    /** a − b @param {any} pr @param {string} v */
    const pairRT = (pr, v) => sumOf([{ s: 1, t: pieceRT(pr.A, v) }, { s: pr.sg > 0 ? 1 : -1, t: pieceRT(pr.B, v) }]);

    /** aⁱbʲ jako składnik {c, L|null, r, rad: [{P, e}]}; ∜(P²) → √P @param {any} pr @param {number} i @param {number} j */
    function monoOf(pr, i, j) {
        const t = T(), c = C(), rad = [];
        let co = c.ONE, L = [c.ONE];
        for (const [p, e] of /** @type {[any, number][]} */ ([[pr.A, i], [pr.B, j]])) {
            if (!e) continue;
            if (p.root) { co = c.mul(co, qPow(p.c, e)); rad.push({ P: p.P, e }); } else L = t.pMul(L, polyPow(p.L, e));
        }
        const g = rad.reduce((a, x) => gcdN(a, x.e), pr.r);
        /** @type {any} */ let Lo = L;
        if (t.deg(L) <= 0) { co = c.mul(co, L[0]); Lo = null; }
        return { c: co, L: Lo, r: rad.length ? pr.r / g : 0, rad: rad.map((x) => ({ P: x.P, e: x.e / g })) };
    }
    /** pod pierwiastkiem: P, Pᵉ, P·Q… @param {{P: any[], e: number}[]} rad @param {(P: any[]) => any} f */
    const radT = (rad, f) => rad.map((x) => x.e > 1 ? T().pow(f(x.P), T().N(x.e)) : f(x.P)).reduce((a, b) => imp(a, b));
    /** składnik jako drzewo @param {any} m @param {string} v */
    function monoT(m, v) {
        const t = T(), c = C(), parts = [];
        if (!c.eq(m.c, c.ONE) || (!m.L && !m.rad.length)) parts.push(t.N(m.c));
        if (m.L) parts.push(t.polyTree(m.L, v));
        if (m.rad.length) parts.push(rootT(radT(m.rad, (P) => t.polyTree(P, v)), m.r));
        return parts.reduce((a, p) => imp(a, p));
    }
    /** rząd wzrostu składnika (potęga v) albo null, gdy ułamkowy @param {any} m */
    function monoGrowth(m) {
        const t = T(), top = m.rad.reduce((s, /** @type {any} */ x) => s + x.e * t.deg(x.P), 0);
        if (m.r && top % m.r) return null;
        return (m.L ? t.deg(m.L) : 0) + (m.r ? top / m.r : 0);
    }
    /** składnik podzielony przez v^(rząd): 3n∛(27n³ + 15n²)/n² = 3∛(27 + 15/n) @param {any} m @param {string} v */
    function monoOverT(m, v) {
        const t = T(), c = C(), parts = [];
        const ov = (/** @type {any[]} */ P) => termsOver(P, t.deg(P), v);
        const mono = m.L && m.L.filter((/** @type {any} */ a) => !c.isZero(a)).length === 1;
        const co = mono ? c.mul(m.c, t.lead(m.L)) : m.c;
        if (!c.eq(co, c.ONE) || ((!m.L || mono) && !m.rad.length)) parts.push(t.N(co));
        if (m.L && !mono) parts.push(ov(m.L));
        if (m.rad.length) parts.push(rootT(radT(m.rad, ov), m.r));
        return parts.reduce((a, p) => imp(a, p));
    }
    /** granica składnika po podzieleniu (v → ∞) @param {any} m */
    function monoLim(m) {
        const t = T(), c = C();
        let co = m.L ? c.mul(m.c, t.lead(m.L)) : m.c;
        if (!m.rad.length) return co;
        const q = rootQs(m.rad.reduce((a, /** @type {any} */ x) => c.mul(a, qPow(t.lead(x.P), x.e)), c.ONE), m.r);
        return q && c.mul(co, q);
    }
    /** wartość składnika w punkcie a @param {any} m @param {any} a */
    function monoAt(m, a) {
        const t = T(), c = C();
        const co = m.L ? c.mul(m.c, t.pAt(m.L, a)) : m.c;
        if (!m.rad.length) return co;
        const q = rootQs(m.rad.reduce((s, /** @type {any} */ x) => c.mul(s, qPow(t.pAt(x.P, a), x.e)), c.ONE), m.r);
        return q && c.mul(co, q);
    }
    /** mnożnik etapu m: aᵐ⁻¹ + aᵐ⁻²b + … + bᵐ⁻¹ @param {any} pr @param {number} m */
    const factorOf = (pr, m) => Array.from({ length: m }, (_, j) => { const q = monoOf(pr, m - 1 - j, j); return pr.sg > 0 && j % 2 ? Object.assign(q, { c: C().neg(q.c) }) : q; });
    /** @param {any[]} f @param {string} v */
    const factorT = (f, v) => sumOf(f.map((m) => sgn(m.c) < 0 ? { s: -1, t: monoT(Object.assign({}, m, { c: C().neg(m.c) }), v) } : { s: 1, t: monoT(m, v) }));
    /** po etapie m: wielomian aᵐ − bᵐ (m = r) albo nowa para ʳᐟᵐ√ @param {any} pr @param {number} m */
    function stageUp(pr, m) {
        const t = T(), c = C();
        const up = (/** @type {any} */ p) => p.root ? { s: p.s, root: true, c: qPow(p.c, m), r: p.r / m, P: p.P } : { s: p.s, root: false, L: polyPow(p.L, m) };
        if (m !== pr.r) return { pair: { A: up(pr.A), B: up(pr.B), r: pr.r / m, sg: pr.sg } };
        const val = (/** @type {any} */ p) => p.root ? t.pScale(p.P, qPow(p.c, m)) : polyPow(p.L, m);
        void c;
        return { poly: pr.sg > 0 ? t.pAdd(val(pr.A), val(pr.B)) : t.pSub(val(pr.A), val(pr.B)) };
    }
    /** etapy strony: ∛ [3], √ [2], ∜ [2, 2] albo [4] (wzór a⁴ − b⁴) @param {number} r @param {boolean} alt */
    const stagesOf = (r, alt) => r === 4 ? (alt ? [4] : [2, 2]) : [r];
    /** a + b przy ∛: mnożnik a² − ab + b², wzór a³ + b³ */
    const SUM3 = { tex: '(a+b)\\left(a^{2}-ab+b^{2}\\right)=a^{3}+b^{3}', rule: 'suma-szescianow', mul: '$a^{2}-ab+b^{2}$' };
    const IDENT = /** @type {Record<number, {tex: string, rule: string, mul: string}>} */ ({
        2: { tex: '(a-b)(a+b)=a^{2}-b^{2}', rule: 'sprzezenie', mul: 'sprzężenie' },
        3: { tex: '(a-b)\\left(a^{2}+ab+b^{2}\\right)=a^{3}-b^{3}', rule: 'roznica-szescianow', mul: '$a^{2}+ab+b^{2}$' },
        4: { tex: '(a-b)\\left(a^{3}+a^{2}b+ab^{2}+b^{3}\\right)=a^{4}-b^{4}', rule: 'roznica-czwartych', mul: '$a^{3}+a^{2}b+ab^{2}+b^{3}$' },
    });

    /** strona ułamka: wielomian zerujący się w a (0/0) albo para @param {any} n @param {any} x @param {boolean} alt */
    function sideR(n, x, alt) {
        const t = T(), c = C(), v = x.v;
        const P = t.polyOf(n, v);
        if (P) return x.atInf ? null : c.isZero(t.pAt(P, x.a)) && t.deg(P) >= 1 ? { poly: P, tree: n, ext: [], st: [] } : null;
        const pr = pairR(n, v);
        if (!pr) return null;
        if (!x.atInf) {
            if (pr.sg > 0) return null; // a + b z ∛ tylko w ±∞
            const a = monoAt(monoOf(pr, 1, 0), x.a), b = monoAt(monoOf(pr, 0, 1), x.a);
            if (!a || !b || c.isZero(a) || !c.eq(a, b)) return null;
        }
        return { pair: pr, tree: n, ext: [], st: stagesOf(pr.r, alt) };
    }
    /** przebieg rund na kopii stron (bez kroków): końcowe wielomiany i mnożniki @param {any} x @param {any} N @param {any} D */
    function simulate(x, N, D) {
        const t = T(), v = x.v, S = [N, D].map((s) => ({ pair: s.pair, poly: s.poly, ext: [] }));
        const rounds = Math.max(N.st.length, D.st.length);
        for (let k = 0; k < rounds; k++) {
            [N, D].forEach((s0, i) => {
                const m = s0.st[k];
                if (!m) return;
                const s = S[i], f = factorOf(s.pair, m);
                S[1 - i].ext.push(f);
                const u = stageUp(s.pair, m);
                if (u.pair) s.pair = u.pair; else { s.pair = null; s.poly = u.poly; }
            });
        }
        void t; void v;
        return S;
    }

    /** rozpoznanie: ∞ − ∞ albo 0/0 z ∛/∜ @param {{zadanie: string, tytuł: string}} task @param {boolean} alt */
    function analyzeRoot34(task, alt) {
        const x = headOf(task);
        if (!x || !hasRoot(x.tree)) return null;
        const t = T(), c = C(), v = x.v;
        let N, D;
        if (x.atInf) {
            N = sideR(x.tree, x, alt);
            if (!N || !N.pair) return null;
            // x → −∞ tylko z ∛: ∛ jest nieparzysty, więc ∛P/x = ∛(P/x³) i rachunek jest ten sam co przy +∞
            if (x.t !== 'inf' && N.pair.r !== 3) return null;
            D = { poly: [c.ONE], tree: t.N(1), ext: [], st: [] };
            const pr = N.pair, gA = monoGrowth(monoOf(pr, 1, 0)), gB = monoGrowth(monoOf(pr, 0, 1));
            if (gA === null || gA !== gB || gA < 1) return null;
            const a0 = monoLim(monoOf(pr, 1, 0)), b0 = monoLim(monoOf(pr, 0, 1));
            if (!a0 || !b0 || (pr.r % 2 === 0 && sgn(a0) <= 0) || !c.eq(a0, pr.sg > 0 ? c.neg(b0) : b0)) return null; // inaczej to nie ∞ − ∞
        } else {
            if (x.tree.k !== 'div') return null;
            N = sideR(x.tree.a, x, alt); D = sideR(x.tree.b, x, alt);
            if (!N || !D || (!N.pair && !D.pair)) return null;
        }
        if (![N.pair, D.pair].some((p) => p && p.r >= 3)) return null; // same √ — E2d
        if (alt && ![N.pair, D.pair].some((p) => p && p.r === 4)) return null;
        const [sN, sD] = simulate(x, N, D);
        if (x.atInf) {
            const R = sN.poly, G = sD.ext.reduce((s, /** @type {any[]} */ f) => { const g = monoGrowth(f[0]); return g === null || s === null ? null : s + g; }, /** @type {number|null} */ (0));
            if (G === null || t.deg(R) > G || sD.ext.some((/** @type {any[]} */ f) => f.some((m) => monoGrowth(m) !== monoGrowth(f[0])))) return null;
            const vals = sD.ext.map((/** @type {any[]} */ f) => f.map(monoLim));
            if (vals.some((/** @type {any[]} */ f) => f.some((q) => !q))) return null;
            const den = vals.reduce((p, /** @type {any[]} */ f) => c.mul(p, f.reduce((s, q) => c.add(s, q), c.ZERO)), c.ONE);
            if (c.isZero(den)) return null;
            const L = t.deg(R) < G ? c.ZERO : c.div(t.lead(R), den);
            return Object.assign(x, { kind: 'pair34', N, D, G, R, vals, L: { q: L, r: 1n }, alt });
        }
        const [mN, rN] = t.pMult(sN.poly, x.a), [mD, rD] = t.pMult(sD.poly, x.a);
        if (!mD || mN < mD) return null;
        const extAt = (/** @type {any[][]} */ ex) => ex.reduce((p, f) => { const s = f.reduce((q, m) => { const w = monoAt(m, x.a); return q && w ? c.add(q, w) : null; }, c.ZERO); return p && s ? c.mul(p, s) : null; }, c.ONE);
        const eN = extAt(sN.ext), eD = extAt(sD.ext);
        if (!eN || !eD || c.isZero(eD) || c.isZero(t.pAt(rD, x.a))) return null;
        const L = mN > mD ? c.ZERO : c.div(c.mul(t.pAt(rN, x.a), eN), c.mul(t.pAt(rD, x.a), eD));
        return Object.assign(x, { kind: '0/0', N, D, L: { q: L, r: 1n }, alt });
    }

    /** rundy mnożenia: każda strona z parą dostaje swój mnożnik, druga strona go zbiera @param {any} b @param {any} x */
    function roundsSteps(b, x) {
        const t = T(), c = C(), v = x.v;
        const L = (/** @type {any} */ e) => t.lim(v, x.t, e, x.src);
        const S = [x.N, x.D].map((s) => ({ pair: s.pair, poly: s.poly, core: cl(s.tree), ext: /** @type {any[]} */ ([]), st: s.st }));
        const one = (/** @type {any} */ n) => n.k === 'num' && c.eq(n.v, c.ONE);
        /** rdzeń × mnożniki; 1 znika @param {any} core @param {any[]} ext */
        const sideT = (core, ext) => { const xs = [core].concat(ext.map((f) => factorT(f, v))).filter((q) => !one(q)); return xs.length ? xs.map(cl).reduce((a, q) => imp(a, q)) : t.N(1); };
        const frac = () => L(fracT(sideT(S[0].core, S[0].ext), sideT(S[1].core, S[1].ext)));
        const who = (/** @type {number} */ i) => x.atInf ? '' : i ? ' mianownika' : ' licznika';
        let cur = x.X;
        const rounds = Math.max(S[0].st.length, S[1].st.length);
        for (let k = 0; k < rounds; k++) {
            const act = [0, 1].filter((i) => S[i].st[k]);
            const fs = act.map((i) => ({ i, m: S[i].st[k], pr: S[i].pair, f: factorOf(S[i].pair, S[i].st[k]) }));
            const K = fs.map((q) => factorT(q.f, v)).reduce((a, q) => imp(a, q));
            // 1) mnożenie przez 1
            const X1 = L(t.mul(fracT(sideT(S[0].core, S[0].ext), sideT(S[1].core, S[1].ext)), t.div(K, cl(K))));
            const names = fs.map((q) => q.m === 2 ? 'sprzężenie' + who(q.i) : (q.pr.sg > 0 ? SUM3 : IDENT[q.m]).mul + (who(q.i) ? ' dla' + who(q.i) : ''));
            const ab = fs.map((q) => 'Tu $a=' + tex(pieceRT(q.pr.A, v)) + '$, $b=' + tex(pieceRT(q.pr.B, v)) + '$.').join(' ');
            const aim = fs.map((q) => q.m === q.pr.r ? (q.m === 3 ? 'Ze wzoru na [[wzory-skrocone|' + (q.pr.sg > 0 ? 'sumę' : 'różnicę') + ' sześcianów]] pierwiastek trzeciego stopnia zniknie.' : q.m === 4 ? 'Ze wzoru na różnicę czwartych potęg pierwiastek czwartego stopnia zniknie.' : 'Ze wzoru na [[wzory-skrocone|różnicę kwadratów]] pierwiastek zniknie.')
                : 'Ze wzoru na [[wzory-skrocone|różnicę kwadratów]] pierwiastek czwartego stopnia zmieni się w zwykły pierwiastek, bo $\\left(\\sqrt[4]{a}\\right)^{2}=\\sqrt{a}$.').filter((s, i, a) => a.indexOf(s) === i).join(' ');
            b.krok({ etap: 1, co: (k ? 'Mnożymy jeszcze raz przez ' : 'Mnożymy przez ') + names.join(' i '), przed: W(cur), po: W(X1), relacja: '=', reguła: (fs[0].pr.sg > 0 ? SUM3 : IDENT[fs[0].m]).rule, zmiana: { gdzie: [[0, 1]] },
                dlaczego: ab + ' Mnożymy i dzielimy przez $' + tex(K) + '$. To mnożenie przez 1, więc [[granice|granica]] się nie zmienia. ' + aim });
            // 2) wzór: (a − b)·mnożnik = aᵐ − bᵐ; mnożnik drugiej strony przechodzi na drugą stronę kreski
            const diffs = /** @type {any[]} */ ([null, null]);
            for (const q of fs) {
                diffs[q.i] = (q.pr.sg > 0 ? t.add : t.sub)(t.pow(pieceRT(q.pr.A, v), t.N(q.m)), t.pow(pieceRT(q.pr.B, v), t.N(q.m)));
                S[1 - q.i].ext.push(q.f);
            }
            const X2 = L(fracT(sideT(diffs[0] || S[0].core, S[0].ext), sideT(diffs[1] || S[1].core, S[1].ext)));
            const forms = fs.map((q) => '$' + (q.pr.sg > 0 ? SUM3.tex : IDENT[q.m].tex) + '$').filter((s, i, a) => a.indexOf(s) === i);
            b.krok({ etap: 1, co: (x.atInf && k === 0 ? 'Korzystamy ze wzoru ' : 'Mnożymy ułamki i korzystamy ze wzoru ') + forms.join(' i '), przed: W(X1), po: W(X2), relacja: '=', reguła: IDENT[fs[0].m].rule, zmiana: { gdzie: [[0]] },
                dlaczego: (fs.some((q) => q.pr.sg > 0) ? 'Suma razy dobrany nawias daje ' : 'Różnica razy dobrany nawias daje ') + fs.map((q) => '$a^{' + q.m + '}' + (q.pr.sg > 0 ? '+' : '-') + 'b^{' + q.m + '}$').filter((s, i, a) => a.indexOf(s) === i).join(' i ') + '. ' + (x.atInf ? 'W mianowniku zostaje mnożnik.' : 'Mnożnik drugiej strony zostaje po drugiej stronie kreski ułamkowej.') });
            // 3) pierwiastki znikają (albo ∜ → √)
            const jak = [];
            let full = false;
            for (const q of fs) {
                const s = S[q.i], u = stageUp(q.pr, q.m);
                const valT = (/** @type {any} */ p) => p.root ? (C().eq(qPow(p.c, q.m), C().ONE) ? (u.pair ? rootT(t.polyTree(p.P, v), p.r / q.m) : t.polyTree(p.P, v)) : imp(t.N(qPow(p.c, q.m)), u.pair ? rootT(t.polyTree(p.P, v), p.r / q.m) : t.polyTree(p.P, v))) : t.polyTree(polyPow(p.L, q.m), v);
                const s1 = (q.pr.sg > 0 ? t.add : t.sub)(valT(q.pr.A), valT(q.pr.B));
                if (u.pair) {
                    jak.push({ etap: 1, co: 'Kwadrat pierwiastka czwartego stopnia to pierwiastek kwadratowy', przed: W(diffs[q.i]), po: W(s1), relacja: '=', reguła: 'sprzezenie',
                        dlaczego: '$\\sqrt[4]{a}=\\sqrt{\\sqrt{a}}$ (pierwiastek z pierwiastka), więc $\\left(\\sqrt[4]{a}\\right)^{2}=\\sqrt{a}$: kwadrat zdejmuje zewnętrzny [[pierwiastki|pierwiastek]].' });
                    s.pair = u.pair; s.core = pairRT(u.pair, v);
                } else {
                    full = true;
                    const s2 = t.polyTree(u.poly, v);
                    const rr = q.pr.r, pw = rr === 2 ? '\\left(\\sqrt{a}\\right)^{2}=a' : '\\left(\\sqrt[' + rr + ']{a}\\right)^{' + rr + '}=a';
                    jak.push({ etap: 1, co: rr === 2 ? 'Kwadrat pierwiastka to liczba spod pierwiastka' : rr === 3 ? 'Sześcian pierwiastka trzeciego stopnia to liczba spod pierwiastka' : 'Czwarta potęga pierwiastka czwartego stopnia to liczba spod pierwiastka',
                        przed: W(diffs[q.i]), po: W(s1), relacja: '=', reguła: IDENT[q.m].rule, dlaczego: '$' + pw + '$: [[pierwiastki|pierwiastek]] i potęga tego samego stopnia znoszą się.' });
                    if (t.treeText(s2) !== t.treeText(s1)) jak.push({ etap: 1, co: 'Redukujemy wyrazy podobne', przed: W(s1), po: W(s2), relacja: '=', reguła: 'wyrazy-podobne',
                        dlaczego: likeWhy(s1, goneWhy(q.i ? 'w mianowniku' : 'w liczniku')) });
                    s.pair = null; s.poly = u.poly; s.core = s2;
                }
                s.st = s.st.slice();
            }
            const X3 = frac();
            b.krok({ etap: 1, co: full ? 'Pierwiastki znikają' : 'Zostaje różnica pierwiastków kwadratowych', przed: W(X2), po: W(X3), relacja: '=', reguła: full ? 'wyrazy-podobne' : 'sprzezenie', zmiana: { gdzie: [[0]], jak },
                dlaczego: full ? 'Potęga zjada [[pierwiastki|pierwiastek]] tego samego stopnia. ' + (x.atInf ? 'W liczniku zostaje zwykły wielomian.' : 'Zostaje zwykły wielomian, który też zeruje się dla $' + v + '=' + tgtTex(x) + '$.')
                    : 'Kwadrat pierwiastka czwartego stopnia to zwykły [[pierwiastki|pierwiastek]]. Różnica dalej daje $\\infty-\\infty$' + (x.atInf ? '' : ' (albo 0)') + ', więc mnożymy jeszcze raz przez sprzężenie.' });
            cur = X3;
        }
        return { cur, S };
    }

    /** ∞ − ∞: po rundach dzielimy przez v^G, wyrazy → 0, liczymy @param {any} b @param {any} x @param {any} cur @param {any[]} S */
    function pair34Inf(b, x, cur, S) {
        const t = T(), c = C(), v = x.v, G = x.G, R = x.R, VG = vPow(v, G), vk = tex(VG);
        const L = (/** @type {any} */ e) => t.lim(v, x.t, e);
        const fsD = S[1].ext;
        const absM = (/** @type {any} */ m) => sgn(m.c) < 0 ? Object.assign({}, m, { c: C().neg(m.c) }) : m;
        const overD = fsD.map((/** @type {any[]} */ f) => sumOf(f.map((m) => ({ s: sgn(m.c) < 0 ? -1 : 1, t: monoOverT(absM(m), v) })))).reduce((a, q) => imp(a, q));
        const numO = termsOver(R, G, v);
        const X1 = L(fracT(numO, overD));
        const jak = [], seen = new Set();
        for (const f of fsD) for (const m of f) {
            if (!m.rad.length) continue;
            const g = /** @type {number} */ (monoGrowth(m)), pre = t.div(monoT(absM(m), v), vPow(v, g)), po = monoOverT(absM(m), v);
            if (seen.has(t.treeText(pre))) continue;
            seen.add(t.treeText(pre));
            const gr = g - (m.L ? t.deg(m.L) : 0), idx = m.r === 2 ? '' : '[' + m.r + ']';
            jak.push({ etap: 2, co: 'Dzielimy składnik przez $' + tex(vPow(v, g)) + '$', przed: W(pre), po: W(po), relacja: '=', reguła: 'pierwiastek-iloczynu',
                dlaczego: (gr ? '$' + tex(vPow(v, gr)) + '=\\sqrt' + idx + '{' + tex(vPow(v, gr * m.r)) + '}$, więc pod [[pierwiastki|pierwiastkiem]] dzielimy przez $' + tex(vPow(v, gr * m.r)) + '$: każdy nawias przez najwyższą potęgę $' + v + '$ w nim.' : '')
                    + (m.L ? ' Wielomian przed pierwiastkiem dzielimy przez $' + tex(vPow(v, t.deg(m.L))) + '$.' : '') });
        }
        const two = fsD.length > 1;
        b.krok({ etap: 2, co: 'Dzielimy licznik i mianownik przez $' + vk + '$', przed: W(cur), po: W(X1), relacja: '=', reguła: 'granica-najwyzsza-potega', zmiana: { gdzie: [[0]], jak },
            dlaczego: 'Mianownik rośnie jak $' + vk + '$' + (two ? ' (iloczyn nawiasów: ' + fsD.map((/** @type {any[]} */ f) => '$' + tex(vPow(v, /** @type {number} */ (monoGrowth(f[0])))) + '$').join(' razy ') + '; każdy nawias dzielimy przez jego potęgę)' : '') + '. Po podzieleniu wyrazy z $' + v + '$ na dole dążą do 0, a reszta do liczb.' });
        const numQ = t.deg(R) === G ? t.lead(R) : c.ZERO, numV = t.N(numQ);
        const denV = x.vals.map((/** @type {any[]} */ f) => sumOf(f.map((q) => ({ s: 1, t: t.N(q) })))).reduce((a, q) => imp(a, q));
        const X2 = c.isZero(numQ) ? t.N(0) : fracT(numV, denV);
        b.krok({ etap: 2, co: 'Wyrazy z $' + v + '$ w mianowniku dążą do 0', przed: W(X1), po: W(X2), relacja: '=', reguła: 'granica-ilorazu',
            dlaczego: 'Ułamek z $' + v + '$ na dole jest coraz bliższy 0, a pod [[pierwiastki|pierwiastkiem]] zostaje sama liczba, z której pierwiastek wychodzi dokładnie. Mianownik dąży do liczby różnej od 0.' });
        if (!c.isZero(numQ)) simplifySteps((k) => b.krok(Object.assign({ relacja: '=' }, k)), X2, numV, denV, 1, x.L, 2);
    }

    /** 0/0: po rundach wyłączamy (x − a), skracamy, wstawiamy @param {any} b @param {any} x @param {any} cur @param {any[]} S */
    function pair34Zero(b, x, cur, S) {
        const t = T(), c = C(), v = x.v;
        const L = (/** @type {any} */ e) => t.lim(v, x.t, e, x.src);
        const one = (/** @type {any} */ r) => r.k === 'num' && c.eq(r.v, c.ONE);
        const exts = (/** @type {any} */ s) => s.ext.map((/** @type {any[]} */ f) => factorT(f, v));
        const mk = (/** @type {any} */ a, /** @type {any[]} */ ex) => { const xs = [a].concat(ex).filter((q) => !one(q)); return xs.length ? xs.reduce((p, q) => imp(p, q)) : t.N(1); };
        const mk2 = (/** @type {any[]} */ xs) => { const f = xs.filter((q) => q && !one(q)); return f.length ? f.reduce((a, q) => imp(a, q)) : t.N(1); };
        const top = splitLin(x, S[0].poly, S[0].core, 'w liczniku', 2), bot = splitLin(x, S[1].poly, S[1].core, 'w mianowniku', 2);
        if (top.jak.length || bot.jak.length) {
            const po = L(fracT(mk(cl(top.tree), exts(S[0])), mk(cl(bot.tree), exts(S[1]))));
            b.krok({ etap: 2, co: 'Wyłączamy $' + tex(linOf(x)) + '$', przed: W(cur), po: W(po), relacja: '=', reguła: 'skladanie-rozkladu', zmiana: { gdzie: [[0]], jak: top.jak.concat(bot.jak) },
                dlaczego: 'Wielomian zeruje się dla $' + v + '=' + tgtTex(x) + '$, więc ma czynnik $' + tex(linOf(x)) + '$. Wypisujemy go, żeby dało się skrócić.' });
            cur = po;
        }
        const keep = top.m - bot.m;
        const numL = keep ? (one(top.rest) ? linPow(x, keep) : t.mul(linPow(x, keep), top.rest)) : top.rest;
        const X5 = L(fracT(mk2([numL].concat(exts(S[0]))), mk2([bot.rest].concat(exts(S[1])))));
        b.krok({ etap: 2, co: 'Skracamy $' + tex(linPow(x, bot.m)) + '$', przed: W(cur), po: W(X5), relacja: '=', reguła: 'skracanie-czynnika-w-granicy', zmiana: { gdzie: [[0]] },
            dlaczego: 'Przy $' + v + '\\to ' + tgtTex(x) + '$ nawias $' + tex(linOf(x)) + '$ nie jest zerem (zmienna tylko się zbliża), więc wolno go skrócić.' });
        /** @param {any} n @returns {any} */
        const sub = (n) => {
            if (n.k === 'var' && n.v === v) return t.N(x.a);
            const o = Object.fromEntries(Object.entries(n).map(([k, q]) => [k, q && typeof q === 'object' && typeof q.k === 'string' ? sub(q) : q]));
            if (o.k === 'mul' && o.implicit && (o.b.k === 'num' || o.b.k === 'neg' || o.b.k === 'pow' && o.b.a.k !== 'var')) o.implicit = false;
            return o;
        };
        const Xs = sub(cl(X5.a));
        b.krok({ etap: 2, co: 'Wstawiamy $' + v + '=' + tgtTex(x) + '$', przed: W(X5), po: W(Xs), relacja: '=', reguła: 'granica-ciaglosc',
            dlaczego: 'Mianownik nie jest już zerem, więc [[granice|granica]] to po prostu wartość w punkcie.' });
        const fin = t.surdTree(x.L);
        if (t.treeText(fin) !== t.treeText(Xs)) b.krok({ etap: 2, co: 'Liczymy', przed: W(Xs), po: W(fin), relacja: '=', reguła: 'kolejnosc-dzialan',
            dlaczego: rootsThen(Xs) });
    }

    /** @param {any} x @param {any} b */
    function root34Steps(x, b) {
        if (x.kind === '0/0') ratTypeStep(b, x); else rootTypeStep(b, Object.assign(x, { zeroInf: false }));
        const { cur, S } = roundsSteps(b, x);
        if (x.atInf) pair34Inf(b, x, cur, S); else pair34Zero(b, x, cur, S);
        rootResult(b, x, x.L, 2);
    }
    REG().register({
        id: 'n-sprzezenie-34', nazwa: 'Sprzężenie', rodzaj: 'szkoła', polecany: true, dział: 'granice', zastępuje: ['Granica'],
        opis: 'Mnożymy i dzielimy przez nawias dobrany tak, żeby ze wzoru skróconego mnożenia pierwiastek zniknął: przy pierwiastku trzeciego stopnia to $a^{2}+ab+b^{2}$, przy czwartego stopnia dwa razy sprzężenie.',
        plan: ['Symbol', 'Sprzężenie', 'Liczba'],
        pasuje: (/** @type {any} */ task) => analyzeRoot34(task, false),
        rozwiąż: root34Steps,
    });
    REG().register({
        id: 'n-wzor-czwartych', nazwa: 'Wzór a⁴ − b⁴', rodzaj: 'studia', dział: 'granice',
        opis: 'Od razu mnożymy przez $a^{3}+a^{2}b+ab^{2}+b^{3}$: ze wzoru $a^{4}-b^{4}$ pierwiastek czwartego stopnia znika za jednym razem.',
        plan: ['Symbol', 'Wzór a⁴ − b⁴', 'Liczba'],
        pasuje: (/** @type {any} */ task) => analyzeRoot34(task, true),
        rozwiąż: root34Steps,
    });

    // ── E2g: reszta granic z pierwiastkami (plan E2g) ──

    /** czy w drzewie jest zmienna @param {any} n @returns {boolean} */
    const usesVar = (n) => !!n && typeof n === 'object' && (n.k === 'var' || usesVar(n.a) || usesVar(n.b));
    /**
     * do jakiej nieskończoności dąży suma składników c·vᵏ·ʳ√P: ±1, albo 0 (nie rośnie, nie wiadomo, ∞ − ∞)
     * @param {any} n @param {any} x
     */
    function growSign(n, x) {
        const t = T(), c = C(), v = x.v;
        if (x.t === '-inf') { const P = t.polyOf(n, v); return P && t.deg(P) >= 1 ? sAt(P, x.t) : 0; }
        // n! rośnie szybciej niż każda potęga n, więc jedna silnia sama decyduje o znaku (reszta: wielomiany i pierwiastki)
        const ts = termsOf(n), fs = ts.filter((q) => q.n.k === 'fact' && q.n.a.k === 'var' && q.n.a.v === v);
        if (fs.length === 1) return ts.every((q) => q === fs[0] || rterm(q, v)) ? fs[0].s : 0;
        const qs = termsOf(n).map((q) => rterm(q, v));
        if (qs.some((q) => !q || (q.r && t.deg(q.P) >= 1 && q.r % 2 === 0 && sgn(t.lead(q.P)) < 0))) return 0;
        const K = Math.max(...qs.map((q) => /** @type {any} */ (q).ord));
        if (K <= 0) return 0;
        // tylko znak: wiodące składniki liczone na liczbach (dokładna wartość nie jest potrzebna)
        const s = qs.filter((q) => q && q.ord === K).reduce((a, q) => a + q.s * Number(q.c.n) / Number(q.c.d) * (q.r ? Math.pow(Math.abs(Number(t.lead(q.P).n) / Number(t.lead(q.P).d)), 1 / q.r) * (sgn(t.lead(q.P)) < 0 ? -1 : 1) : 1), 0);
        void c;
        return Math.abs(s) < 1e-12 ? 0 : s > 0 ? 1 : -1;
    }
    /** stała przez ±∞ @param {{zadanie: string, tytuł: string}} task */
    function analyzeConstOver(task) {
        const x = headOf(task);
        if (!x || !x.atInf) return null;
        let n = x.tree;
        if (n.k === 'neg') n = n.a;
        if (n.k !== 'div' || usesVar(n.a) || !usesVar(n.b)) return null;
        const t = T(), top = t.evalTree(n.a, {});
        if (!isFinite(top) || top === 0) return null;
        const s = growSign(n.b, x);
        return s ? Object.assign(x, { kind: 'c/inf', num: n.a, s, L: { q: C().ZERO, r: 1n } }) : null;
    }
    REG().register({
        id: 'n-stala-przez-nieskonczonosc', nazwa: 'Liczba przez nieskończoność', rodzaj: 'szkoła', polecany: true, dział: 'granice', zastępuje: ['Granica'],
        opis: 'Licznik się nie zmienia, a mianownik ucieka do nieskończoności, więc ułamek dąży do 0. To nie jest symbol nieoznaczony.',
        plan: ['Symbol', 'Liczba'],
        bezLiczb: 'granica wprost: licznik stały, mianownik ucieka do nieskończoności — nie ma przekształcenia, które dałoby się sprawdzić na liczbach',
        pasuje: analyzeConstOver,
        rozwiąż(/** @type {any} */ x, /** @type {any} */ b) {
            const t = T(), v = x.v;
            b.krok({ etap: 0, co: x.t === 'inf' ? 'Sprawdzamy, co wychodzi dla bardzo ' + vWord(v) : 'Sprawdzamy, co wychodzi dla $' + v + '\\to-\\infty$', po: W(x.X), relacja: ':', stwierdzenie: true, reguła: 'granice-podstawowe',
                dlaczego: 'Licznik to stała liczba $' + tex(x.num) + '$, a mianownik dąży do $' + inf(x.s) + '$. To nie jest [[granice|symbol nieoznaczony]]: $\\left[\\frac{c}{\\infty}\\right]$ zawsze daje 0.' });
            b.krok({ etap: 1, co: 'Liczba przez nieskończoność dąży do 0', przed: W(x.X), po: W(t.N(0)), relacja: '=', reguła: 'granice-podstawowe',
                dlaczego: 'Mianownik rośnie bez końca (co do wartości bezwzględnej), a licznik stoi w miejscu, więc ułamek jest coraz bliższy 0: $\\frac{1}{1000}$, $\\frac{1}{1000000}$ i tak dalej.' });
            rootResult(b, x, x.L, 1);
        },
    });

    // ── E2g: „Sprzężenie całości” — √A + √C − T (T wielomian albo k√B), gdy pary osobno uciekają do ∞ albo T to wielomian.
    // (√A + √C)² − T² = 2√(AC) − 2M, potem drugie sprzężenie √(AC) + M. Mianownik to iloczyn dwóch nawiasów (jak w E2f).

    /** @param {{zadanie: string, tytuł: string}} task */
    function analyzeWhole(task) {
        const x = headOf(task);
        if (!x || x.t !== 'inf' || !hasSqrt(x.tree) || x.tree.k !== 'add' && x.tree.k !== 'sub') return null;
        if (analyzeRoot(task)) return null; // pary wystarczą — krócej
        const t = T(), c = C(), v = x.v;
        const ps = termsOf(x.tree).map((q) => pieceR(q, v));
        if (ps.length !== 3 || ps.some((p) => !p)) return null;
        const pos = ps.filter((p) => p.s > 0 && p.root && p.r === 2 && c.eq(p.c, c.ONE)), neg = ps.filter((p) => p.s < 0);
        if (pos.length !== 2 || neg.length !== 1 || (neg[0].root && neg[0].r !== 2) || (!neg[0].root && t.deg(neg[0].L) < 1)) return null;
        const [A, Cc] = pos, Tp = neg[0];
        const T2 = Tp.root ? t.pScale(Tp.P, c.mul(Tp.c, Tp.c)) : t.pMul(Tp.L, Tp.L);
        const AC = t.pMul(A.P, Cc.P), M = t.pScale(t.pSub(T2, t.pAdd(A.P, Cc.P)), c.R(1n, 2n));
        if (t.deg(M) < 1 || sgn(t.lead(M)) <= 0 || t.deg(AC) !== 2 * t.deg(M) || !c.eq(t.lead(AC), c.mul(t.lead(M), t.lead(M)))) return null;
        const R = t.pScale(t.pSub(AC, t.pMul(M, M)), c.R(2));
        const mRoot = (/** @type {any[]} */ P, /** @type {any} */ k) => ({ c: k, L: null, r: 2, rad: [{ P, e: 1 }] });
        const mPoly = (/** @type {any[]} */ L) => ({ c: c.ONE, L, r: 0, rad: [] });
        const f2 = [mRoot(A.P, c.ONE), mRoot(Cc.P, c.ONE), Tp.root ? mRoot(Tp.P, Tp.c) : mPoly(Tp.L)];
        const f1 = [mRoot(AC, c.ONE), mPoly(M)];
        const gs = [f2, f1].map((f) => f.map(monoGrowth));
        if (gs.some((g0) => g0.some((q) => q === null || q !== g0[0]))) return null;
        const G = /** @type {number} */ (gs[0][0]) + /** @type {number} */ (gs[1][0]);
        if (t.deg(R) < 0 || t.deg(R) > G) return null; // zero albo nieskończoność — adapter
        const vals = [f2, f1].map((f) => f.map(monoLim));
        if (vals.some((f) => f.some((q) => !q))) return null;
        const den = vals.reduce((p, f) => c.mul(p, f.reduce((s, q) => c.add(s, q), c.ZERO)), c.ONE);
        if (c.isZero(den)) return null;
        const L = t.deg(R) < G ? c.ZERO : c.div(t.lead(R), den);
        return Object.assign(x, { kind: 'whole', A, Cc, Tp, T2, AC, M, R, f1, f2, G, vals, L: { q: L, r: 1n }, zeroInf: false });
    }
    /** @param {any} x @param {any} b */
    function wholeSteps(x, b) {
        const t = T(), c = C(), v = x.v;
        const L = (/** @type {any} */ e) => t.lim(v, x.t, e);
        const P = (/** @type {any[]} */ p) => t.polyTree(p, v);
        const rA = t.sqrt(P(x.A.P)), rC = t.sqrt(P(x.Cc.P));
        const Tt = x.Tp.root ? (c.eq(x.Tp.c, c.ONE) ? t.sqrt(P(x.Tp.P)) : imp(t.N(x.Tp.c), t.sqrt(P(x.Tp.P)))) : P(x.Tp.L);
        const minusT = (/** @type {any} */ e) => sumOf([{ s: 1, t: e }].concat(termsOf(cl(Tt)).map((q) => ({ s: -q.s, t: q.n }))));
        rootTypeStep(b, x);
        let cur = x.X;
        const S0 = minusT(t.add(cl(rA), cl(rC)));
        if (t.treeText(S0) !== t.treeText(x.tree)) {
            const po = L(S0);
            b.krok({ etap: 1, co: 'Ustawiamy pierwiastki obok siebie', przed: W(cur), po: W(po), relacja: '=', reguła: 'wyrazy-podobne', zmiana: { gdzie: [[0]] },
                dlaczego: 'Dodawanie jest przemienne, więc przestawiamy składniki: dwa [[pierwiastki|pierwiastki]] z plusem razem, odejmowany składnik na końcu.' });
            cur = po;
        }
        const K = factorT(x.f2, v);
        const X1 = L(t.mul(cl(S0), t.div(cl(K), cl(K))));
        b.krok({ etap: 1, co: 'Mnożymy przez sprzężenie całości', przed: W(cur), po: W(X1), relacja: '=', reguła: 'sprzezenie', zmiana: { gdzie: [[0, 1]] },
            dlaczego: 'Traktujemy sumę pierwiastków jako jedno $a=' + tex(t.add(cl(rA), cl(rC))) + '$, a $b=' + tex(Tt) + '$. Mnożymy i dzielimy przez $a+b$: to mnożenie przez 1, a ze wzoru $(a-b)(a+b)=a^{2}-b^{2}$ zniknie część pierwiastków.' });
        const X2 = L(t.div(t.sub(t.pow(t.add(cl(rA), cl(rC)), t.N(2)), t.pow(cl(Tt), t.N(2))), cl(K)));
        b.krok({ etap: 1, co: 'Korzystamy ze wzoru $(a-b)(a+b)=a^{2}-b^{2}$', przed: W(X1), po: W(X2), relacja: '=', reguła: 'sprzezenie', zmiana: { gdzie: [[0, 0]] },
            dlaczego: 'W liczniku stoi iloczyn różnicy i sumy tych samych wyrażeń, więc to [[wzory-skrocone|różnica kwadratów]]. W mianowniku zostaje sprzężenie.' });
        // (√A + √C)² = A + 2√(AC) + C; T² — wielomian
        const ACt = t.sqrt(P(x.AC)), M = x.M;
        const Q1 = t.pSub(t.pAdd(x.A.P, x.Cc.P), x.T2);
        const sq0 = t.pow(t.add(cl(rA), cl(rC)), t.N(2));
        const sq1 = sumOf(termsOf(P(x.A.P)).map((q) => ({ s: q.s, t: q.n })).concat([{ s: 1, t: imp(imp(t.N(2), cl(rA)), cl(rC)) }], termsOf(P(x.Cc.P)).map((q) => ({ s: q.s, t: q.n }))));
        const num3 = sumOf([{ s: 1, t: imp(t.N(2), cl(ACt)) }].concat(termsOf(P(Q1)).map((q) => ({ s: q.s, t: q.n }))));
        const t2 = t.pow(cl(Tt), t.N(2));
        const jak = [
            { etap: 1, co: 'Podnosimy sumę pierwiastków do kwadratu', przed: W(sq0), po: W(sq1), relacja: '=', reguła: 'kwadrat-sumy',
                dlaczego: '$(a+b)^{2}=a^{2}+2ab+b^{2}$, a kwadrat [[pierwiastki|pierwiastka]] to liczba spod pierwiastka.' },
            { etap: 1, co: 'Łączymy pierwiastki w jeden', przed: W(imp(imp(t.N(2), cl(rA)), cl(rC))), po: W(imp(t.N(2), cl(ACt))), relacja: '=', reguła: 'pierwiastek-iloczynu',
                dlaczego: '$\\sqrt{a}\\cdot\\sqrt{b}=\\sqrt{ab}$, więc mnożymy wyrażenia spod [[pierwiastki|pierwiastków]].' },
            { etap: 1, co: 'Podnosimy do kwadratu odejmowany składnik', przed: W(t2), po: W(P(x.T2)), relacja: '=', reguła: x.Tp.root ? 'sprzezenie' : 'potega-iloczynu',
                dlaczego: x.Tp.root ? 'Liczbę przed pierwiastkiem podnosimy do kwadratu, a kwadrat [[pierwiastki|pierwiastka]] to liczba spod pierwiastka.' : 'Do kwadratu podnosimy każdy czynnik: liczbę i [[potegi|potęgę]] zmiennej.' },
        ];
        const X3 = L(t.div(num3, cl(K)));
        b.krok({ etap: 1, co: 'Podnosimy do kwadratu i redukujemy', przed: W(X2), po: W(X3), relacja: '=', reguła: 'kwadrat-sumy', zmiana: { gdzie: [[0, 0]], jak },
            dlaczego: 'Zostaje jeden [[pierwiastki|pierwiastek]] i wielomian. Wielomiany dodajemy, a pierwiastek zostawiamy na razie w spokoju.' });
        const inner = sumOf([{ s: 1, t: cl(ACt) }].concat(termsOf(P(M)).map((q) => ({ s: -q.s, t: q.n }))));
        const X4 = L(t.div(imp(t.N(2), inner), cl(K)));
        b.krok({ etap: 1, co: 'Wyłączamy 2 przed nawias', przed: W(X3), po: W(X4), relacja: '=', reguła: 'wylaczanie-przed-nawias', zmiana: { gdzie: [[0, 0]] },
            dlaczego: 'Każdy składnik licznika dzieli się przez 2, więc zapisujemy je raz przed [[nawiasy|nawiasem]]. W nawiasie widać znów różnicę: pierwiastek minus wielomian.' });
        const K2 = factorT(x.f1, v);
        const X5 = L(t.mul(t.div(imp(t.N(2), cl(inner)), cl(K)), t.div(cl(K2), cl(K2))));
        b.krok({ etap: 2, co: 'Mnożymy przez sprzężenie licznika', przed: W(X4), po: W(X5), relacja: '=', reguła: 'sprzezenie', zmiana: { gdzie: [[0, 1]] },
            dlaczego: 'Różnica $' + tex(inner) + '$ dalej daje $\\infty-\\infty$, więc mnożymy i dzielimy przez $' + tex(K2) + '$. Pierwiastek zniknie ze wzoru $(a-b)(a+b)=a^{2}-b^{2}$.' });
        const X6 = L(t.div(imp(t.N(2), t.sub(t.pow(cl(ACt), t.N(2)), t.pow(P(M), t.N(2)))), imp(cl(K), cl(K2))));
        b.krok({ etap: 2, co: 'Mnożymy ułamki i korzystamy ze wzoru $(a-b)(a+b)=a^{2}-b^{2}$', przed: W(X5), po: W(X6), relacja: '=', reguła: 'sprzezenie', zmiana: { gdzie: [[0]] },
            dlaczego: 'Licznik razy licznik, mianownik razy mianownik. W liczniku iloczyn różnicy i sumy daje [[wzory-skrocone|różnicę kwadratów]].' });
        const s1 = imp(t.N(2), t.sub(P(x.AC), P(t.pMul(M, M))));
        const jak7 = [
            { etap: 2, co: 'Kwadrat pierwiastka to liczba spod pierwiastka', przed: W(X6.a.a), po: W(s1), relacja: '=', reguła: 'kwadrat-roznicy',
                dlaczego: '$\\left(\\sqrt{a}\\right)^{2}=a$, a wielomian podnosimy do kwadratu ze wzoru $(a-b)^{2}=a^{2}-2ab+b^{2}$.' },
            { etap: 2, co: 'Redukujemy wyrazy podobne', przed: W(s1), po: W(P(x.R)), relacja: '=', reguła: 'wyrazy-podobne',
                dlaczego: likeWhy(s1, goneWhy('w liczniku')) + ' Na koniec mnożymy przez 2.' },
        ];
        const X7 = L(fracT(P(x.R), imp(cl(K), cl(K2))));
        b.krok({ etap: 2, co: 'Pierwiastki znikają', przed: W(X6), po: W(X7), relacja: '=', reguła: 'wyrazy-podobne', zmiana: { gdzie: [X7.a.k === 'neg' ? [0, 0, 0] : [0, 0]], jak: jak7 },
            dlaczego: 'Kwadrat [[pierwiastki|pierwiastka]] to liczba spod pierwiastka. W liczniku zostaje zwykły wielomian.' });
        pair34Inf(b, x, X7, [{ ext: [] }, { ext: [x.f2, x.f1] }]);
        rootResult(b, x, x.L, 2);
    }
    REG().register({
        id: 'n-sprzezenie-calosci', nazwa: 'Sprzężenie całości', rodzaj: 'szkoła', polecany: true, dział: 'granice', zastępuje: ['Granica'],
        opis: 'Sumę dwóch pierwiastków traktujemy jak jedną liczbę i mnożymy przez sprzężenie całości. Zostaje jeden pierwiastek, który usuwamy drugim sprzężeniem.',
        plan: ['Symbol', 'Pierwsze sprzężenie', 'Drugie sprzężenie'],
        pasuje: analyzeWhole,
        rozwiąż: wholeSteps,
    });

    // ── E2g: iloczyny i ilorazy z różnicą pierwiastków w ±∞ (1/(√P − √Q), zagnieżdżone √(n + √n), ilorazy różnic,
    // mnożnik √(7 − 2x)(…) przy −∞). Rachunek w w: v = w² (v → +∞, w = √v, więc √n i n√n to zwykłe potęgi w)
    // albo v = −w² (v → −∞, w = √(−v)). Czynnik = suma składników c·wᵉ·√P(w); para A − B z ∞ − ∞ → sprzężenie.

    /** drzewo → wielomian w w albo null @param {any} n @param {any} x @returns {any[]|null} */
    function wPolyOf(n, x) {
        const t = T(), c = C(), v = x.v, neg = x.t === '-inf';
        if (!n) return null;
        switch (n.k) {
            case 'num': return [n.v];
            case 'var': return n.v === v ? [c.ZERO, c.ZERO, neg ? c.neg(c.ONE) : c.ONE] : null;
            case 'sqrt': return !neg && n.a.k === 'var' && n.a.v === v ? [c.ZERO, c.ONE] : null;
            case 'add': case 'sub': case 'mul': { const a = wPolyOf(n.a, x), b = wPolyOf(n.b, x); return a && b ? (n.k === 'add' ? t.pAdd(a, b) : n.k === 'sub' ? t.pSub(a, b) : t.pMul(a, b)) : null; }
            case 'neg': { const a = wPolyOf(n.a, x); return a && t.pNeg(a); }
            case 'div': { const a = wPolyOf(n.a, x), b = wPolyOf(n.b, x); return a && b && t.deg(b) === 0 ? t.pScale(a, c.div(c.ONE, b[0])) : null; }
            case 'pow': { const a = wPolyOf(n.a, x); return a && n.b.k === 'num' && c.isInt(n.b.v) && n.b.v.n >= 0n && n.b.v.n <= 12n ? polyPow(a, Number(n.b.v.n)) : null; }
            default: return null;
        }
    }
    /** wielomian w w (same parzyste potęgi) → wielomian w v przy v = −w² @param {any[]} p */
    const wToX = (p) => { const c = C(); return T().trim(p.filter((_, i) => i % 2 === 0).map((a, j) => j % 2 ? c.neg(a) : a)); };
    /** wielomian w w jako drzewo w v: 2n + 7√n, n√n + 1 (przy −∞ zwykły wielomian w x) @param {any[]} p @param {any} x */
    function wTree(p, x) {
        const t = T(), c = C(), v = x.v;
        if (x.t === '-inf') return t.polyTree(wToX(p), v);
        const q = t.trim(p), xs = [];
        for (let i = q.length - 1; i >= 0; i--) {
            if (c.isZero(q[i]) && (i || xs.length)) continue;
            const a = sgn(q[i]) < 0 ? c.neg(q[i]) : q[i];
            xs.push({ s: sgn(q[i]) < 0 ? -1 : 1, t: !i ? t.N(a) : c.eq(a, c.ONE) ? powQ(v, 6 * i) : imp(t.N(a), powQ(v, 6 * i)) });
        }
        return sumOf(xs);
    }
    /** wielomian w w podzielony przez wᵏ: przy +∞ 2 + 7/√n, przy −∞ (k parzyste) przez (−x)^(k/2) @param {any[]} p @param {number} k @param {any} x */
    function wOver(p, k, x) {
        const t = T(), c = C(), v = x.v;
        if (x.t === '-inf') { const j = k / 2; return termsOver(t.pScale(wToX(p), c.R(j % 2 ? -1 : 1)), j, v); }
        const q = t.trim(p), xs = [];
        for (let i = q.length - 1; i >= 0; i--) {
            if (c.isZero(q[i])) continue;
            const a = sgn(q[i]) < 0 ? c.neg(q[i]) : q[i], e = i - k;
            xs.push({ s: sgn(q[i]) < 0 ? -1 : 1, t: !e ? t.N(a) : e > 0 ? (c.eq(a, c.ONE) ? powQ(v, 6 * e) : imp(t.N(a), powQ(v, 6 * e))) : t.div(t.N(a), powQ(v, -6 * e)) });
        }
        return xs.length ? sumOf(xs) : t.N(0);
    }
    /** składnik c·wᵉ·√P: {s, c, e, P, rad (drzewo spod √), n (drzewo), g (wzrost w w), lv (wartość wiodąca q√r)} @param {{s: number, n: any}} q @param {any} x */
    function wTerm(q, x) {
        const t = T(), c = C(), fs = /** @type {any[]} */ ([]);
        (function fl(/** @type {any} */ n) { if (n.k === 'mul') { fl(n.a); fl(n.b); } else fs.push(n); })(q.n);
        let co = c.ONE, e = 0, /** @type {any} */ P = null, /** @type {any} */ rad = null;
        for (const f of fs) {
            const inner = f.k === 'sqrt' ? wPolyOf(f, x) : null;
            if (f.k === 'sqrt' && !inner) { if (P) return null; P = wPolyOf(f.a, x); rad = f.a; if (!P || t.deg(P) < 0 || t.deg(P) % 2 || sgn(t.lead(P)) < 0) return null; continue; }
            const p = inner || wPolyOf(f, x);
            if (!p) return null;
            const nz = p.map((a, i) => [a, i]).filter(([a]) => !c.isZero(a));
            if (nz.length !== 1) return null;
            co = c.mul(co, nz[0][0]); e += nz[0][1];
        }
        const s = sgn(co) < 0 ? -q.s : q.s;
        co = sgn(co) < 0 ? c.neg(co) : co;
        const g = e + (P ? t.deg(P) / 2 : 0);
        const lv = t.surdEval(P ? t.mul(t.N(c.mul(c.R(s), co)), t.sqrt(t.N(t.lead(P)))) : t.N(c.mul(c.R(s), co)));
        return lv && { s, c: co, e, P, rad, n: q.n, g, lv };
    }
    /** czynnik: suma składników albo para ∞ − ∞ @param {any} n @param {any} x */
    function wFactor(n, x) {
        const t = T(), c = C();
        const ts = termsOf(n).map((q) => wTerm(q, x));
        if (ts.some((q) => !q)) return null;
        const terms = /** @type {any[]} */ (ts), g = Math.max(...terms.map((q) => q.g));
        let lv = /** @type {any} */ ({ q: c.ZERO, r: 1n });
        for (const q of terms) if (q.g === g) { lv = t.surdEval(t.add(t.surdTree(lv), t.surdTree(q.lv))); if (!lv) return null; }
        if (!c.isZero(lv.q)) return { terms, g, lv, tree: n };
        // ∞ − ∞: dwa składniki tego samego wzrostu, co najmniej jeden z pierwiastkiem → sprzężenie
        if (terms.length !== 2 || terms[0].s === terms[1].s || !terms.some((q) => q.P) || g < 1) return null;
        const [A, B] = terms[0].s > 0 ? terms : [terms[1], terms[0]];
        const sq = (/** @type {any} */ q) => t.pMul(t.pScale(polyPow([c.ZERO, c.ONE], 2 * q.e), c.mul(q.c, q.c)), q.P || [c.ONE]);
        const R = t.pSub(sq(A), sq(B));
        if (t.deg(R) < 0) return null;
        const conj = { terms: [A, Object.assign({}, B, { s: 1, lv: { q: c.neg(B.lv.q), r: B.lv.r } })], g, lv: t.surdEval(t.add(t.surdTree(A.lv), t.surdTree({ q: c.neg(B.lv.q), r: B.lv.r }))), tree: sumOf([{ s: 1, t: A.n }, { s: 1, t: B.n }]) };
        const rf = wFactor(wTree(R, x), x);
        return rf && conj.lv && !c.isZero(conj.lv.q) && { pair: true, A, B, R, rf, conj, tree: n };
    }
    /** czynniki iloczynu: (…)(…) → lista @param {any} n @returns {any[]} */
    const prodList = (n) => n.k === 'mul' && (n.a.k === 'add' || n.a.k === 'sub' || n.b.k === 'add' || n.b.k === 'sub' || n.b.k === 'sqrt' && n.a.k === 'sqrt') ? prodList(n.a).concat(prodList(n.b)) : [n];

    /** @param {{zadanie: string, tytuł: string}} task @param {boolean} withPair */
    function analyzeWQ(task, withPair) {
        const x = headOf(task);
        if (!x || !x.atInf || !hasSqrt(x.tree)) return null;
        const t = T(), c = C();
        let sgnAll = 1, n = x.tree;
        if (n.k === 'neg') { sgnAll = -1; n = n.a; }
        const [top, bot] = n.k === 'div' ? [n.a, n.b] : [n, t.N(1)];
        const nf = prodList(top).map((f) => wFactor(f, x)), df = prodList(bot).map((f) => wFactor(f, x));
        if (nf.some((f) => !f) || df.some((f) => !f)) return null;
        const pairs = nf.concat(df).filter((f) => f && f.pair).length;
        if (withPair ? !pairs : pairs || x.t === 'inf') return null; // bez par przy +∞: „Najwyższa potęga” (E2e)
        if (pairs ? analyzeRoot(task) || analyzeRoot34(task, false) : analyzeRootRat(task)) return null; // tym zajmują się E2d–E2f
        // po sprzężeniu: para → wielomian R, a jej suma A + B idzie na drugą stronę kreski
        const after = (/** @type {any[]} */ own, /** @type {any[]} */ other) => own.map((f) => f.pair ? f.rf : f).concat(other.filter((f) => f.pair).map((f) => f.conj));
        const N = after(/** @type {any[]} */ (nf), /** @type {any[]} */ (df)), D = after(/** @type {any[]} */ (df), /** @type {any[]} */ (nf));
        const Gn = N.reduce((s, f) => s + f.g, 0), Gd = D.reduce((s, f) => s + f.g, 0);
        if (Gn > Gd || Gd < 1) return null; // wynik nieskończony albo nic nie rośnie
        // przy −∞ wyrazy poza pierwiastkiem muszą dzielić się przez (−x)ʲ (parzysta potęga w)
        if (x.t === '-inf' && N.concat(D).some((f) => f.terms.some((q) => !q.P && (f.g - q.e) % 2))) return null;
        const prodV = (/** @type {any[]} */ fs) => fs.reduce((a, f) => a && t.surdEval(t.mul(t.surdTree(a), t.surdTree(f.lv))), /** @type {any} */ ({ q: c.ONE, r: 1n }));
        const pn = prodV(N), pd = prodV(D);
        if (!pn || !pd || c.isZero(pd.q)) return null;
        let L = Gn < Gd ? { q: c.ZERO, r: 1n } : t.surdEval(t.div(t.surdTree(pn), t.surdTree(pd)));
        if (!L) return null;
        if (sgnAll < 0) L = { q: c.neg(L.q), r: L.r };
        return Object.assign(x, { kind: 'wq', nf, df, N, D, G: Gd, sgnAll, L, zeroInf: false });
    }
    /** wᵍ jako LaTeX: n, √n, n√n; przy −∞: √(−x), −x @param {any} x @param {number} G */
    const wTex = (x, G) => x.t === '-inf' ? (G === 1 ? '\\sqrt{-' + x.v + '}' : G === 2 ? '\\left(-' + x.v + '\\right)' : '\\left(-' + x.v + '\\right)^{' + (G / 2) + '}') : tex(powQ(x.v, 6 * G));
    /** składnik podzielony przez wᵍ (g = wzrost czynnika) @param {any} q @param {number} g @param {any} x */
    function wTermOver(q, g, x) {
        const t = T(), c = C(), k = g - q.e;
        if (q.P) {
            const inside = wOver(q.P, 2 * k, x);
            if (inside.k === 'num') { const sv = t.surdEval(t.sqrt(cl(inside))); if (sv) return { s: 1, t: t.surdTree({ q: c.mul(q.c, sv.q), r: sv.r }) }; }
            return { s: 1, t: c.eq(q.c, c.ONE) ? t.sqrt(inside) : imp(t.N(q.c), t.sqrt(inside)) };
        }
        if (x.t === '-inf') { const j = k / 2; return { s: j % 2 ? -1 : 1, t: !j ? t.N(q.c) : t.div(t.N(q.c), vPow(x.v, j)) }; }
        return { s: 1, t: !k ? t.N(q.c) : t.div(t.N(q.c), powQ(x.v, 6 * k)) };
    }
    /** @param {any} x @param {any} b */
    function wqSteps(x, b) {
        const t = T(), c = C(), v = x.v;
        const L = (/** @type {any} */ e) => t.lim(v, x.t, x.sgnAll < 0 ? negT(e) : e);
        const one = (/** @type {any} */ n) => n.k === 'num' && c.eq(n.v, c.ONE);
        // liczby z przodu: 12√(7 − 2x), nie √(7 − 2x)12
        const prod = (/** @type {any[]} */ xs) => { const f = xs.filter((q) => !one(q)).sort((a, q) => (q.k === 'num' ? 1 : 0) - (a.k === 'num' ? 1 : 0)); return f.length ? f.reduce((a, q) => imp(a, q)) : t.N(1); };
        const frac2 = (/** @type {any[]} */ a, /** @type {any[]} */ d) => fracT(prod(a), prod(d));
        const pairs = x.nf.concat(x.df).filter((/** @type {any} */ f) => f.pair);
        // 0) symbol
        const co = x.t === 'inf' ? 'Sprawdzamy, co wychodzi dla bardzo ' + vWord(v) : 'Sprawdzamy, co wychodzi dla $' + v + '\\to-\\infty$';
        const dl = pairs.length
            ? 'Różnica $' + pairs.map((/** @type {any} */ f) => tex(f.tree)).join('$ i $') + '$ to [[granice|symbol nieoznaczony]] $\\left[\\infty-\\infty\\right]$: oba [[pierwiastki|pierwiastki]] rosną tak samo szybko, więc nie widać, co zostaje po odjęciu. Pozbywamy się różnicy przez sprzężenie.'
            : 'Licznik i mianownik rosną bez końca. To [[granice|symbol nieoznaczony]] $\\left[\\frac{\\infty}{\\infty}\\right]$: dzielimy przez najszybciej rosnący składnik.';
        b.krok({ etap: 0, co, po: W(x.X), relacja: ':', stwierdzenie: true, reguła: 'nieoznaczone', dlaczego: dl });
        let cur = x.X;
        const treesOf = (/** @type {any[]} */ fs) => fs.map((f) => cl(f.tree));
        if (pairs.length) {
            // 1) mnożymy przez sprzężenia
            const cN = x.nf.filter((/** @type {any} */ f) => f.pair).map((/** @type {any} */ f) => f.conj.tree), cD = x.df.filter((/** @type {any} */ f) => f.pair).map((/** @type {any} */ f) => f.conj.tree);
            const K = prod(cN.concat(cD).map(cl));
            const X1 = L(t.mul(frac2(treesOf(x.nf), treesOf(x.df)), t.div(K, cl(K))));
            const kto = cN.length && cD.length ? 'licznika i mianownika' : cN.length ? (x.df.length === 1 && one(x.df[0].tree) ? '' : 'licznika') : 'mianownika';
            b.krok({ etap: 1, co: 'Mnożymy przez sprzężenie' + (kto ? ' ' + kto : ''), przed: W(cur), po: W(X1), relacja: '=', reguła: 'sprzezenie', zmiana: { gdzie: [x.sgnAll < 0 ? [0, 0, 1] : [0, 1]] },
                dlaczego: 'Mnożymy i dzielimy przez $' + tex(K) + '$: ' + (pairs.length > 1 ? 'każdą różnicę pierwiastków' : 'różnicę pierwiastków') + ' ze zmienionym znakiem w środku. To mnożenie przez 1, a [[pierwiastki|pierwiastki]] znikną ze wzoru $(a-b)(a+b)=a^{2}-b^{2}$.' });
            // 2) wzór a² − b²; sprzężenia przechodzą na drugą stronę kreski
            const sqD = (/** @type {any} */ f) => t.sub(t.pow(cl(f.A.n), t.N(2)), t.pow(cl(f.B.n), t.N(2)));
            const side2 = (/** @type {any[]} */ own, /** @type {any[]} */ conj) => own.map((f) => f.pair ? sqD(f) : cl(f.tree)).concat(conj.map(cl));
            const X2 = L(frac2(side2(x.nf, cD), side2(x.df, cN)));
            b.krok({ etap: 1, co: 'Mnożymy ułamki i korzystamy ze wzoru $(a-b)(a+b)=a^{2}-b^{2}$', przed: W(X1), po: W(X2), relacja: '=', reguła: 'sprzezenie', zmiana: { gdzie: [x.sgnAll < 0 ? [0, 0] : [0]] },
                dlaczego: 'Różnica razy sprzężenie to [[wzory-skrocone|różnica kwadratów]]. Sprzężenie zostaje po drugiej stronie kreski ułamkowej.' });
            // 3) pierwiastki znikają
            const sqVal = (/** @type {any} */ q) => q.P && !q.e ? (c.eq(q.c, c.ONE) ? cl(q.rad) : imp(t.N(c.mul(q.c, q.c)), cl(q.rad))) : wTree(t.pMul(t.pScale(polyPow([c.ZERO, c.ONE], 2 * q.e), c.mul(q.c, q.c)), q.P || [c.ONE]), x);
            const jak = [];
            for (const f of pairs) {
                const s1 = t.sub(sqVal(f.A), sqVal(f.B)), s2 = wTree(f.R, x);
                jak.push({ etap: 1, co: 'Kwadrat pierwiastka to liczba spod pierwiastka', przed: W(sqD(f)), po: W(s1), relacja: '=', reguła: 'sprzezenie',
                    dlaczego: '$\\left(\\sqrt{a}\\right)^{2}=a$: [[pierwiastki|pierwiastek]] i kwadrat znoszą się.' });
                if (t.treeText(s2) !== t.treeText(s1)) jak.push({ etap: 1, co: 'Redukujemy wyrazy podobne', przed: W(s1), po: W(s2), relacja: '=', reguła: 'wyrazy-podobne',
                    dlaczego: likeWhy(s1, goneWhy('w nawiasie')) });
            }
            const side3 = (/** @type {any[]} */ own, /** @type {any[]} */ conj) => own.map((f) => f.pair ? wTree(f.R, x) : cl(f.tree)).concat(conj.map(cl));
            const X3 = L(frac2(side3(x.nf, cD), side3(x.df, cN)));
            b.krok({ etap: 1, co: 'Pierwiastki znikają', przed: W(X2), po: W(X3), relacja: '=', reguła: 'wyrazy-podobne', zmiana: { gdzie: [x.sgnAll < 0 ? [0, 0] : [0]], jak },
                dlaczego: 'Kwadrat [[pierwiastki|pierwiastka]] to liczba spod pierwiastka. Zostaje zwykłe odejmowanie, a w nim wyrazy się redukują.' });
            cur = X3;
        }
        // 4) dzielimy każdy czynnik przez jego najwyższą potęgę
        const overF = (/** @type {any} */ f) => sumOf(f.terms.map((/** @type {any} */ q) => { const o = wTermOver(q, f.g, x); return { s: q.s * o.s, t: o.t }; }));
        const jak4 = [];
        for (const f of x.N.concat(x.D)) for (const q of f.terms) {
            if (!q.P || t.deg(q.P) < 1) continue;
            const o = wTermOver(q, f.g, x);
            jak4.push({ etap: 2, co: 'Dzielimy pierwiastek przez $' + wTex(x, f.g) + '$', przed: W(t.div(cl(q.n), x.t === '-inf' ? (f.g === 1 ? t.sqrt(t.neg(t.V(v))) : t.pow(t.neg(t.V(v)), t.N(f.g / 2))) : powQ(v, 6 * f.g))), po: W(o.s < 0 ? negT(o.t) : o.t), relacja: '=', reguła: 'pierwiastek-iloczynu',
                dlaczego: 'Dzielnik wchodzi pod [[pierwiastki|pierwiastek]] jako swój kwadrat: $\\frac{\\sqrt{a}}{' + wTex(x, f.g) + '}=\\sqrt{\\frac{a}{' + (x.t === '-inf' && f.g % 2 ? '-' : '') + tex(vPow(v, f.g)) + '}}$' + (x.t === '-inf' ? ' (dla $' + v + '<0$ liczba $-' + v + '$ jest dodatnia)' : '') + '. Pod pierwiastkiem dzielimy wyraz po wyrazie.' });
        }
        const X4 = L(frac2(x.N.map(overF), x.D.map(overF)));
        const many = x.N.length + x.D.length > 2;
        b.krok({ etap: 2, co: 'Dzielimy licznik i mianownik przez $' + wTex(x, x.G) + '$', przed: W(cur), po: W(X4), relacja: '=', reguła: 'granica-najwyzsza-potega', zmiana: { gdzie: [x.sgnAll < 0 ? [0, 0] : [0]], jak: jak4 },
            dlaczego: 'Mianownik rośnie jak $' + wTex(x, x.G) + '$' + (many ? '; każdy nawias dzielimy przez jego najwyższą potęgę' : '') + '. Po podzieleniu wyrazy z $' + v + '$ na dole dążą do 0.' });
        // 5) liczby
        const valT = (/** @type {any} */ f) => { const xs = f.terms.filter((/** @type {any} */ q) => q.g === f.g).map((/** @type {any} */ q) => ({ s: 1, t: t.surdTree(q.lv) })); return xs.length ? sumOf(xs) : t.N(0); };
        const numV = prod(x.N.map(valT)), denV = prod(x.D.map(valT));
        const zero = x.N.reduce((s, /** @type {any} */ f) => s + f.g, 0) < x.G;
        const X5 = zero ? t.N(0) : x.sgnAll < 0 ? negT(fracT(numV, denV)) : fracT(numV, denV);
        b.krok({ etap: 2, co: 'Wyrazy z $' + v + '$ w mianowniku dążą do 0', przed: W(X4), po: W(X5), relacja: '=', reguła: 'granica-ilorazu',
            dlaczego: 'Ułamek z $' + v + '$ na dole jest coraz bliższy 0, a pod [[pierwiastki|pierwiastkiem]] zostaje sama liczba. Mianownik dąży do liczby różnej od 0.' });
        if (!zero) simplifySteps((k) => b.krok(Object.assign({ relacja: '=' }, k)), X5, numV, denV, x.sgnAll, x.L, 2);
        rootResult(b, x, x.L, 2);
    }
    REG().register({
        id: 'n-sprzezenie-iloraz', nazwa: 'Sprzężenie', rodzaj: 'szkoła', polecany: true, dział: 'granice', zastępuje: ['Granica'],
        opis: 'Różnicę pierwiastków mnożymy przez sprzężenie, czyli to samo ze zmienionym znakiem w środku. Potem dzielimy licznik i mianownik przez najszybciej rosnący składnik.',
        plan: ['Symbol', 'Sprzężenie', 'Liczba'],
        pasuje: (/** @type {any} */ task) => analyzeWQ(task, true),
        rozwiąż: wqSteps,
    });
    REG().register({
        id: 'n-najwyzsza-potega-minus', nazwa: 'Najwyższa potęga', rodzaj: 'szkoła', polecany: true, dział: 'granice', zastępuje: ['Granica'],
        opis: 'Dzielimy licznik i mianownik przez najszybciej rosnący składnik mianownika. Dla $x\\to-\\infty$ to $\\sqrt{-x}$ albo $-x$, bo $x$ jest ujemne.',
        plan: ['Symbol', 'Najwyższa potęga', 'Liczba'],
        pasuje: (/** @type {any} */ task) => analyzeWQ(task, false),
        rozwiąż: wqSteps,
    });

    // ── E2g: 1^∞ z pierwiastkami. Pierwiastek U (√(3n² + 5), ∛n) albo √n (wtedy n = u²) zastępujemy literą u → ∞;
    // zadanie staje się wymierne w u i liczą je zwykłe sposoby 1^∞ (E2a). Każdy krok wraca potem do zapisu z n:
    // to te same równości (u to tylko skrót zapisu), więc „na liczbach” i SymPy sprawdzają je jak zwykle.

    /** @param {any} n @param {string} v @returns {boolean} */
    const hasVarName = (n, v) => !!n && typeof n === 'object' && (n.k === 'var' && n.v === v || hasVarName(n.a, v) || hasVarName(n.b, v));
    /** @param {any} n */
    const isRootNode = (n) => n.k === 'sqrt' || n.k === 'pow' && n.b && n.b.k === 'num' && n.b.v.n === 1n && n.b.v.d > 1n && n.b.v.d <= 4n;
    /** @param {{zadanie: string, tytuł: string}} task */
    function atomOf(task) {
        const x = headOf(task);
        if (!x || x.t !== 'inf' || !hasRoot(x.tree) || hasVarName(x.tree, 'u')) return null;
        const t = T(), v = x.v, roots = /** @type {any[]} */ ([]);
        (function walk(/** @type {any} */ n) { if (!n || typeof n !== 'object' || !n.k) return; if (isRootNode(n)) roots.push(n); walk(n.a); walk(n.b); })(x.tree);
        for (const R of roots) {
            const key = t.treeText(R), half = R.k === 'sqrt' && R.a.k === 'var' && R.a.v === v;
            /** @param {any} n @returns {any} */
            const sub = (n) => {
                if (!n || typeof n !== 'object' || !n.k) return n;
                if (t.treeText(n) === key) return t.V('u');
                if (half && n.k === 'var' && n.v === v) return t.pow(t.V('u'), t.N(2));
                return Object.fromEntries(Object.entries(n).map(([k, q]) => [k, q && typeof q === 'object' && q.k ? sub(q) : q]));
            };
            const at = sub(cl(x.tree));
            if (hasVarName(at, v) || (!half && growSign(R, x) <= 0)) continue;
            return { v, R, half, fake: 'lim u→∞ ' + t.treeText(at) };
        }
        return null;
    }
    /** krok w u → krok w v: drzewa (lim, u, uᵏ) i LaTeX w tekstach @param {any} k @param {any} a */
    function deatom(k, a) {
        const t = T(), c = C(), v = a.v;
        const Rt = () => cl(a.R);
        const uPow = (/** @type {number} */ e) => a.half ? powQ(v, 6 * e) : t.pow(Object.assign(Rt(), { paren: true }), t.N(e));
        /** @param {any} n @returns {any} */
        const tree = (n) => {
            if (n.k === 'lim' && n.v === 'u') return Object.assign({}, n, { v, a: tree(n.a) });
            if (n.k === 'var' && n.v === 'u') return Rt();
            if (n.k === 'pow' && n.a.k === 'var' && n.a.v === 'u' && n.b.k === 'num' && c.isInt(n.b.v) && n.b.v.n > 1n) return uPow(Number(n.b.v.n));
            return Object.fromEntries(Object.entries(n).map(([kk, q]) => [kk, q && typeof q === 'object' && typeof q.k === 'string' ? tree(q) : q]));
        };
        const Rtex = a.half ? '\\sqrt{' + v + '}' : tex(a.R);
        /** @param {string} s */
        const text = (s) => (a.half ? s.replace(/Wyrazy z \$u\$/g, 'Wyrazy z $' + v + '$') : s).replace(/dużego \$u\$/g, vWord(v)).replace(/\$[^$]*\$/g, (m) => m
            .replace(/(?<![a-zA-Z\\])u\^\{(\d+)\}/g, (_, e) => a.half ? tex(powQ(v, 6 * Number(e))) : '\\left(' + Rtex + '\\right)^{' + e + '}')
            .replace(/(?<![a-zA-Z\\])u(?![a-zA-Z])/g, Rtex));
        /** @param {any} o @returns {any} */
        const walk = (o) => {
            if (typeof o === 'string') return o.includes('$') ? text(o) : o;
            if (Array.isArray(o)) return o.map(walk);
            if (!o || typeof o !== 'object') return o;
            if (typeof o.k === 'string') return tree(o);
            return Object.fromEntries(Object.entries(o).map(([kk, q]) => [kk, kk === 'gdzie' ? q : walk(q)]));
        };
        return walk(k);
    }
    // de l'Hospital liczyłby pochodne po u, a w zapisie z n wyglądałyby jak pochodne po n — bez tego sposobu
    // z wymiernych tylko ∞ − ∞ ułamków (√n w mianownikach); ∞/∞ z pierwiastkami ma własną „Najwyższą potęgę” (E2e)
    METHODS.filter((m) => m.id !== 'n-logarytm-lhospital').concat(RAT_METHODS.filter((m) => m.id === 'n-wspolny-mianownik')).forEach((m) => REG().register(Object.assign({}, m, {
        id: m.id + '-pierw',
        pasuje(/** @type {any} */ task) {
            const a = atomOf(task);
            const ctx = a && m.pasuje({ zadanie: a.fake, tytuł: 'Granica' });
            return ctx && { a, ctx };
        },
        rozwiąż(/** @type {any} */ x, /** @type {any} */ b) {
            m.rozwiąż(x.ctx, proxyBuilder(b, (k) => deatom(k, x.a), (w) => deatom(w, x.a)));
        },
    })));

    // ── E2g: G8 — 0/0 z jednym √(ax + b): podstawienie t = √(ax + b), x = (t² − b)/a; dalej „Rozkład na czynniki” w t ──

    /** @param {{zadanie: string, tytuł: string}} task */
    function analyzeSubst(task) {
        const x = headOf(task);
        if (!x || x.atInf || x.tree.k !== 'div' || !hasSqrt(x.tree) || hasVarName(x.tree, 't')) return null;
        const t = T(), c = C(), v = x.v, roots = /** @type {any[]} */ ([]);
        (function walk(/** @type {any} */ n) { if (!n || typeof n !== 'object' || !n.k) return; if (n.k === 'sqrt') roots.push(n); else { walk(n.a); walk(n.b); } })(x.tree);
        const key = t.treeText(roots[0]);
        if (roots.some((r) => t.treeText(r) !== key)) return null;
        const P = t.polyOf(roots[0].a, v);
        if (!P || t.deg(P) !== 1) return null;
        const t0 = t.surdEval(t.sqrt(t.N(t.pAt(P, x.a))));
        if (!t0 || t0.r !== 1n) return null;
        const xOfT = t.pScale([c.neg(P[0]), c.ZERO, c.ONE], c.div(c.ONE, P[1])); // x = (t² − b)/a
        /** @param {any} n @returns {any[]|null} */
        const inT = (n) => {
            if (n.k === 'sqrt') return t.treeText(n) === key ? [c.ZERO, c.ONE] : null;
            if (n.k === 'var') return n.v === v ? xOfT : null;
            if (n.k === 'num') return [n.v];
            const a = n.a && inT(n.a), b = n.b && inT(n.b);
            switch (n.k) {
                case 'add': return a && b && t.pAdd(a, b);
                case 'sub': return a && b && t.pSub(a, b);
                case 'neg': return a && t.pNeg(a);
                case 'mul': return a && b && t.pMul(a, b);
                case 'div': return a && b && t.deg(b) === 0 ? t.pScale(a, c.div(c.ONE, b[0])) : null;
                case 'pow': return a && n.b.k === 'num' && c.isInt(n.b.v) && n.b.v.n >= 0n && n.b.v.n <= 6n ? polyPow(a, Number(n.b.v.n)) : null;
                default: return null;
            }
        };
        const Nt = inT(x.tree.a), Dt = inT(x.tree.b);
        if (!Nt || !Dt) return null;
        const g0 = t.div(t.polyTree(Nt, 't'), t.polyTree(Dt, 't'));
        const tgt = c.fmt(t0.q);
        const fake = { zadanie: 'lim t→' + tgt + ' ' + t.treeText(g0), tytuł: 'Granica' };
        const rozk = RAT_METHODS.find((m) => m.id === 'n-rozklad');
        const ctx = rozk && rozk.pasuje(fake);
        return ctx && Object.assign(x, { kind: '0/0', rozk, ctx, root: roots[0], P, t0, g0, xOfT });
    }
    REG().register({
        id: 'n-podstawienie-pierw', nazwa: 'Podstawienie', rodzaj: 'studia', dział: 'granice',
        opis: 'Oznaczamy pierwiastek nową literą $t$. Wtedy $x$ wyraża się przez $t^{2}$, pierwiastek znika i zostaje zwykły ułamek, który rozkładamy na czynniki.',
        plan: ['Symbol', 'Podstawienie', 'Liczba'],
        pasuje: analyzeSubst,
        rozwiąż(/** @type {any} */ x, /** @type {any} */ b) {
            const t = T(), c = C(), v = x.v;
            ratTypeStep(b, x);
            const tT = t.lim('t', x.t0.q, x.g0, c.fmt(x.t0.q));
            const xT = t.polyTree(x.xOfT, 't'), at = t.pAt(x.P, x.a);
            b.krok({ etap: 1, co: 'Podstawiamy $t=' + tex(x.root) + '$', przed: W(x.X), po: W(tT), relacja: '=', reguła: 'podstawienie-w-granicy', zmiana: { gdzie: [[0]] },
                dlaczego: 'Oznaczamy $t=' + tex(x.root) + '$. Wtedy $t^{2}=' + tex(x.root.a) + '$, czyli $' + v + '=' + tex(xT) + '$. Gdy $' + v + '\\to ' + tgtTex(x) + '$, to $t\\to\\sqrt{' + texR(at) + '}=' + texR(x.t0.q) + '$. [[pierwiastki|Pierwiastek]] znika i zostaje zwykły ułamek z $t$.' });
            x.rozk.rozwiąż(x.ctx, subBuilder(b, x.X));
        },
    });

    // ── C1: granice z funkcjami (sin, ln, eˣ, arcsin …): znane granice, de l'Hospital, 0 · ∞, potęga przez e, biegun ──
    // Pochodne liczy math-calculus (ten sam rachunek co „pochodna …”), wynik wraca do drzewa przez zapis i parser.
    // Rodzaj granicy części wyrażenia (`kind`) to diagnoza drogi; wynik i tak przechodzi bezpiecznik liczbowy.

    const CALC = () => (g.MATM0_CALC || require('./math-calculus.js'))._core;
    /** pochodna drzewa po v @param {any} n @param {string} v */
    function dTree(n, v) { const c = CALC(); c.setVar(v); return T().parse(c.show(c.dExpr(c.fromAst(n), v, null))); }
    /** wartość dokładna w punkcie a (drzewo) albo null @param {any} n @param {string} v @param {any} a */
    function exactAt(n, v, a) {
        const c = CALC();
        try {
            const e = c.mapExpr(c.fromAst(n), (/** @type {any} */ at) => at.k === 'var' && at.v === v ? c.num(a) : null);
            if (c.hasVar(e, v)) return null;
            const out = T().parse(c.show(e));
            return isFinite(T().evalTree(out, parEnv(out, PAR_A))) ? out : null;
        } catch { return null; }
    }
    /**
     * granica skończona przez wyzerowanie części dążących do 0 (x/n → 0 przy n → ∞): x/(1 + x/n) → x; drzewo bez zmiennej albo null
     * @param {any} n @param {any} x
     */
    function zeroLimit(n, x) {
        const z = (/** @type {any} */ q) => {
            if (!hasVarName(q, x.v)) return q;
            const k = kind(q, x);
            if (k && k.z) return T().N(0);
            if (!q.a) throw new Error('zmienna bez granicy');
            return Object.assign({}, q, { a: z(q.a) }, q.b ? { b: z(q.b) } : {});
        };
        try {
            const out = tidy(z(n));
            return !hasVarName(out, x.v) && isFinite(T().evalTree(out, parEnv(out, PAR_A))) ? out : null;
        } catch { return null; }
    }
    /** to samo wyrażenie po uproszczeniu (math-calculus) @param {any} n */
    const tidy = (n) => { const c = CALC(); try { return T().parse(c.show(c.fromAst(n))); } catch { return n; } };

    // rodzaj: {f: liczba ≠ 0} | {z: 1, s: znak, z którego zera nadchodzi (0 = nie wiadomo)} | {inf: ±1} | null (symbol albo nie wiadomo)
    /** @param {number} v */ const F = (v) => Math.abs(v) < 1e-12 ? { z: 1, s: 0 } : isFinite(v) ? { f: v } : null;
    /** @param {any} a */ const sgK = (a) => a.inf ? a.inf : a.z ? a.s : Math.sign(a.f);
    /** @param {any} a */ const negK = (a) => a.inf ? { inf: -a.inf } : a.z ? { z: 1, s: -a.s } : { f: -a.f };
    const SMALL = { sin: 1, tan: 1, asin: 1, atan: 1, sinh: 1, tanh: 1 }; // f(u) ≈ u przy u → 0 (ten sam znak)
    /** dokąd dąży wyrażenie przy v → cel @param {any} n @param {any} x @returns {any} */
    function kind(n, x) {
        switch (n.k) {
            case 'num': return F(Number(n.v.n) / Number(n.v.d));
            case 'const': return n.v === 'e' ? F(Math.E) : n.v === 'pi' ? F(Math.PI) : null;
            case 'var': return n.v !== x.v ? (x.par && n.v in x.par ? F(x.par[n.v]) : null) : x.atInf ? { inf: x.t === 'inf' ? 1 : -1 } : x.aN === 0 ? { z: 1, s: x.side } : F(x.aN);
            case 'neg': { const a = kind(n.a, x); return a && negK(a); }
            case 'add': case 'sub': {
                const a = kind(n.a, x), b0 = kind(n.b, x), b = b0 && (n.k === 'sub' ? negK(b0) : b0);
                if (!a || !b) return null;
                if (a.inf && b.inf) return a.inf === b.inf ? a : null;
                if (a.inf || b.inf) return a.inf ? a : b;
                if (a.z && b.z) return { z: 1, s: a.s === b.s ? a.s : !a.s ? b.s : !b.s ? a.s : 0 };
                return a.z ? b : b.z ? a : F(a.f + b.f);
            }
            case 'mul': {
                const a = kind(n.a, x), b = kind(n.b, x);
                if (!a || !b || (a.z && b.inf) || (a.inf && b.z)) return null;
                if (a.inf || b.inf) return { inf: sgK(a) * sgK(b) };
                if (a.z || b.z) return { z: 1, s: sgK(a) * sgK(b) };
                return F(a.f * b.f);
            }
            case 'div': {
                const a = kind(n.a, x), b = kind(n.b, x);
                if (!a || !b || (a.z && b.z) || (a.inf && b.inf)) return null;
                if (b.inf) return { z: 1, s: a.z ? 0 : sgK(a) * b.inf };
                if (b.z) return b.s && !a.z ? { inf: sgK(a) * b.s } : null;
                if (a.inf) return { inf: a.inf * Math.sign(b.f) };
                return a.z ? { z: 1, s: a.s * Math.sign(b.f) } : F(a.f / b.f);
            }
            case 'sqrt': {
                const a = kind(n.a, x);
                if (!a || sgK(a) < 0) return null;
                return a.inf ? a : a.z ? (a.s > 0 ? { z: 1, s: 1 } : null) : F(Math.sqrt(a.f));
            }
            case 'pow': return powKind(kind(n.a, x), kind(n.b, x), n);
            case 'fn': return fnKind(n.f, kind(n.a, x));
            case 'abs': { const a = kind(n.a, x); return !a ? null : a.inf ? { inf: 1 } : a.z ? { z: 1, s: 1 } : F(Math.abs(a.f)); } // |u| ≥ 0 (audyt #68)
            default: return null;
        }
    }
    /** @param {any} a @param {any} e @param {any} n */
    function powKind(a, e, n) {
        if (!a || !e) return null;
        const usesE = usesVar(n.b);
        if (!usesE) { // stały wykładnik k
            if (e.z) return null;
            const k = e.f, odd = Number.isInteger(k) && Math.abs(k) % 2 === 1, intK = Number.isInteger(k);
            const sgn0 = (/** @type {number} */ s) => s > 0 ? 1 : intK ? (odd ? -1 : 1) : 0;
            if (a.inf) { const s = sgn0(a.inf); return !s ? null : k > 0 ? { inf: s } : { z: 1, s }; }
            if (a.z) { const s = a.s ? sgn0(a.s) : 0; return k > 0 ? { z: 1, s } : s ? { inf: s } : null; }
            return a.f < 0 && !intK ? null : F(Math.pow(a.f, k));
        }
        if (a.f === undefined || a.f <= 0) return null; // 0⁰, ∞⁰ i zmienna podstawa → potęga przez e (osobny sposób)
        if (Math.abs(a.f - 1) < 1e-12) return e.inf ? null : { f: 1 };
        if (e.inf) return (a.f > 1) === (e.inf > 0) ? { inf: 1 } : { z: 1, s: 1 };
        return F(Math.pow(a.f, e.z ? 0 : e.f));
    }
    /** @param {string} f @param {any} a */
    function fnKind(f, a) {
        if (!a) return null;
        if (f === 'ln' || f === 'log' || f === 'logb') {
            if (a.inf) return a.inf > 0 ? { inf: 1 } : null;
            if (a.z) return a.s > 0 ? { inf: -1 } : null;
            return a.f > 0 ? F(Math.log(a.f)) : null;
        }
        if (f === 'exp') return a.inf ? (a.inf > 0 ? { inf: 1 } : { z: 1, s: 1 }) : F(Math.exp(a.z ? 0 : a.f));
        if (a.z) return SMALL[/** @type {'sin'} */ (f)] ? { z: 1, s: a.s } : f === 'cos' || f === 'cosh' ? F(1) : null;
        if (a.inf) return f === 'atan' ? F(a.inf * Math.PI / 2) : f === 'tanh' ? F(a.inf) : f === 'sinh' ? a : f === 'cosh' ? { inf: 1 } : null;
        const M = /** @type {any} */ (Math)[f];
        return typeof M === 'function' ? F(M(a.f)) : f === 'cot' ? F(1 / Math.tan(a.f)) : null;
    }
    /** nagłówek granicy z funkcjami (bez czysto wymiernych — te mają własne sposoby) @param {{zadanie: string, tytuł: string}} task */
    function headFn(task) {
        const x = headOf(task, true);
        if (!x) return null;
        x.aN = x.atInf ? NaN : Number(x.a.n) / Number(x.a.d);
        const pars = varNames(x.tree).filter((q) => q !== x.v);
        if (pars.length) { // parametr = stała ≠ 0: diagnozy dla dwóch prób o przeciwnych znakach muszą wyjść tak samo
            x.par = parEnv(x.tree, PAR_A, x.v);
            const a = kind(x.tree, x), b = kind(x.tree, Object.assign({}, x, { par: parEnv(x.tree, PAR_B, x.v) }));
            if (kindType(a) !== kindType(b)) return null; // wynik zależy od znaku parametru (np. a·n → ±∞) — na razie odmawiamy
        }
        return x;
    }
    /** litery w drzewie @param {any} n @param {string[]} [acc] @returns {string[]} */
    function varNames(n, acc = []) {
        if (!n || typeof n !== 'object') return acc;
        if (n.k === 'var' && !acc.includes(n.v)) acc.push(n.v);
        varNames(n.a, acc); varNames(n.b, acc);
        return acc;
    }
    // próbne wartości parametrów (nie „ładne” liczby, żeby nic nie skróciło się przypadkiem); druga próba ma przeciwny znak
    const PAR_A = 0.7318, PAR_B = -1.2913;
    /** środowisko z próbnymi wartościami liter (poza `skip`) @param {any} n @param {number} base @param {string} [skip] */
    const parEnv = (n, base, skip) => Object.fromEntries(varNames(n).filter((q) => q !== skip).map((q, i) => [q, base + 0.1093 * i]));
    /** rodzaj granicy do porównania prób: f+, f−, z, inf+, inf−, null @param {any} k */
    const kindType = (k) => !k ? 'null' : k.inf ? 'inf' + k.inf : k.z ? 'z' : 'f' + Math.sign(k.f);
    /** lim z tym samym celem (także jednostronnym) @param {any} x @param {string} v @param {any} body */
    const limX = (x, v, body) => x.side ? Object.assign(T().lim(v, x.t, body, x.src), { side: x.side }) : T().lim(v, x.t, body, x.src);
    const tgtSide = (/** @type {any} */ x) => tgtTex(x) + (x.side > 0 ? '^{+}' : x.side < 0 ? '^{-}' : '');
    const goes = (/** @type {any} */ x) => x.atInf ? 'dla $' + x.v + '\\to' + TGT(x.t) + '$' : 'dla $' + x.v + '\\to ' + tgtSide(x) + '$';
    /** czy w drzewie jest funkcja, e^… albo zmienny wykładnik (inaczej wymierna/pierwiastki — stare sposoby) @param {any} n @returns {boolean} */
    const transc = (n) => !!n && typeof n === 'object' && (n.k === 'fn' || n.k === 'pow' && (usesVar(n.b) || n.a.k === 'const') || transc(n.a) || transc(n.b));
    /** ułamek a/b, a gdy b = 1 — samo a @param {any} a @param {any} b */
    const over = (a, b) => b.k === 'num' && C().eq(b.v, C().ONE) ? a : T().div(a, b);
    /** ta sama litera pod inną nazwą (n → x przed de l'Hospitalem) @param {any} n @param {string} a @param {string} z @returns {any} */
    const renameVar = (n, a, z) => n.k === 'var' && n.v === a ? T().V(z) : Object.fromEntries(Object.entries(n).map(([k, q]) => [k, q && typeof q === 'object' && typeof q.k === 'string' ? renameVar(q, a, z) : q]));
    /** wynik: krok „Wynik” i wynik sposobu @param {any} b @param {any} x @param {any} res @param {number} etap */
    function fnResult(b, x, res, etap) {
        b.krok({ etap, co: 'Wynik', przed: W(x.X), po: W(res), relacja: '=', stwierdzenie: true,
            dlaczego: 'Granica wyszła równa $' + tex(res) + '$. Sprawdzenie na liczbach jest niżej.' });
        b.wynik(W(res));
    }
    /** krok-diagnoza dla 0/0, ∞/∞, 0 · ∞ @param {any} b @param {any} x @param {string} form */
    function fnTypeStep(b, x, form) {
        const sym = '[[granice|symbol nieoznaczony]]';
        const co = x.atInf ? 'Sprawdzamy, co wychodzi ' + goes(x) : x.side ? 'Sprawdzamy, co wychodzi ' + goes(x) : 'Sprawdzamy, co wychodzi po wstawieniu $' + x.v + '=' + tgtTex(x) + '$';
        const dl = form === '0/0' ? 'Licznik i mianownik dążą do 0. To ' + sym + ' $\\left[\\frac{0}{0}\\right]$: wynik może być dowolny, więc trzeba przekształcić wyrażenie.'
            : form === 'inf/inf' ? 'Licznik i mianownik uciekają do nieskończoności. To ' + sym + ' $\\left[\\frac{\\infty}{\\infty}\\right]$: wynik zależy od tego, co rośnie szybciej.'
            : form === '0*inf' ? 'Jeden czynnik dąży do 0, a drugi ucieka do nieskończoności. To ' + sym + ' $\\left[0\\cdot\\infty\\right]$: zero „ściąga” iloczyn w dół, nieskończoność w górę, więc wynik nie jest oczywisty.'
            : 'Podstawa i wykładnik dają ' + sym + ' $' + form + '$: z samego wstawienia nic nie wynika.';
        b.krok({ etap: 0, co, po: W(x.X), relacja: ':', stwierdzenie: true, reguła: 'nieoznaczone', dlaczego: dl });
    }

    // ── znane granice przy u → 0: sin u/u, tg u/u, arcsin u/u, arctg u/u, sinh u/u, tgh u/u, ln(1+u)/u, (eᵘ − 1)/u ──
    const KNOWN = { sin: ['sinu', '\\frac{\\sin u}{u}'], tan: ['tgu', '\\frac{\\operatorname{tg} u}{u}'], asin: ['arcsinu', '\\frac{\\arcsin u}{u}'], atan: ['arctgu', '\\frac{\\operatorname{arctg} u}{u}'], sinh: ['sinhu', '\\frac{\\sinh u}{u}'], tanh: ['tghu', '\\frac{\\operatorname{tgh} u}{u}'] };
    /** u = c·vᵏ (c wymierne ≠ 0, k ≥ 1) → {c, e: k} albo null; znana granica działa dla każdego u → 0, więc także sin(t²)/t² @param {any} n @param {string} v */
    const monoC = (n, v) => {
        const p = T().polyOf(n, v), k = p ? T().deg(p) : 0;
        return k >= 1 && p.slice(0, k).every((/** @type {any} */ q) => C().isZero(q)) ? { c: p[k], e: k } : null;
    };
    /** czynnik znanej granicy: {rule, u, c, e, tree} albo null @param {any} n @param {string} v */
    function knownOf(n, v) {
        const t = T(), c = C();
        const mk = (/** @type {any} */ m, /** @type {string} */ rule, /** @type {string} */ wz, /** @type {any} */ u) => m && { rule, wz, u, c: m.c, e: m.e, tree: n };
        if (n.k === 'fn' && KNOWN[/** @type {'sin'} */ (n.f)]) return mk(monoC(n.a, v), KNOWN[/** @type {'sin'} */ (n.f)][0], KNOWN[/** @type {'sin'} */ (n.f)][1], n.a);
        if (n.k === 'fn' && n.f === 'ln') { // ln(1 + u)
            const p = t.polyOf(n.a, v);
            if (!p || !c.eq(p[0], c.ONE)) return null;
            const u = t.polyTree([c.ZERO].concat(p.slice(1)), v);
            return mk(monoC(u, v), 'ln1u', '\\frac{\\ln(1+u)}{u}', u);
        }
        if (n.k === 'sub' && n.b.k === 'num' && c.eq(n.b.v, c.ONE) && n.a.k === 'pow' && n.a.a.k === 'const' && n.a.a.v === 'e') // eᵘ − 1
            return mk(monoC(n.a.b, v), 'eu', '\\frac{e^{u}-1}{u}', n.a.b);
        return null;
    }
    /** @param {{zadanie: string, tytuł: string}} task */
    function analyzeKnown(task) {
        const x = headFn(task);
        if (!x || x.atInf || x.aN !== 0 || x.tree.k !== 'div') return null;
        const v = x.v, N0 = x.tree.a, D0 = x.tree.b, kd = knownOf(D0, v), k1 = knownOf(N0, v);
        /** @type {any[]} */ let kns = k1 ? [k1] : [];
        let rest = null, restVal = null, cN = C().ONE;
        if (!k1 && !kd && (N0.k === 'mul' || N0.k === 'neg')) { // c · g · sin u · sin w, g ciągła i ≠ 0 w punkcie: granica iloczynu = iloczyn granic
            const P = flatProd(N0), hits = P.f.filter((q) => q.e > 0 && knownOf(q.n, v));
            if (!hits.length || P.f.some((q) => q.e < 0)) return null;
            kns = hits.map((q) => knownOf(q.n, v));
            const others = P.f.filter((q) => !hits.includes(q)).map((q) => cl(q.n));
            if (others.length) {
                rest = prodOf(others);
                const kr = kind(rest, x);
                restVal = kr && kr.f !== undefined ? exactAt(rest, v, x.a) : null;
                if (!restVal) return null;
            }
            cN = P.c;
        }
        const mn = kns.length ? { c: kns.reduce((acc, q) => C().mul(acc, q.c), cN), e: kns.reduce((acc, q) => acc + q.e, 0) } : monoC(N0, v), md = kd || monoC(D0, v);
        if ((!kns.length && !kd) || !mn || !md || mn.e !== md.e) return null; // ta sama potęga u góry i u dołu, inaczej granica to 0 albo ∞
        return Object.assign(x, { kns, kd, k: C().div(mn.c, md.c), rest, restVal });
    }
    /** iloczyn razy liczba k; minus idzie na początek: −2 · (…) @param {any} prod @param {any} k */
    function scaleBy(prod, k) {
        const t = T(), c = C(), neg = sgn(k) < 0, a = neg ? c.neg(k) : k;
        const body = c.eq(a, c.ONE) ? prod : t.mul(prod, t.N(a));
        return neg ? t.neg(body) : body;
    }
    REG().register({
        id: 'n-znana-granica', nazwa: 'Znana granica', rodzaj: 'studia', polecany: true, dział: 'granice', zastępuje: ['Granica'],
        bezLiczb: 'gdy nic nie trzeba dopisywać (np. (eˣ − 1)/x), jedynym krokiem jest sama znana granica; arcsin(2x) poza [−1, 1] nie ma wartości w punktach próbnych',
        opis: 'Doprowadzamy ułamek do postaci znanej granicy, np. $\\frac{\\sin u}{u}\\to 1$ przy $u\\to 0$. Brakujący mnożnik dopisujemy, mnożąc i dzieląc przez tę samą liczbę.',
        plan: ['Symbol', 'Znana granica', 'Liczba'],
        pasuje: analyzeKnown,
        rozwiąż(/** @type {any} */ x, /** @type {any} */ b) {
            const t = T(), c = C(), v = x.v;
            fnTypeStep(b, x, '0/0');
            /** @type {any[]} */ const parts = x.kns.map((/** @type {any} */ q) => t.div(cl(q.tree), cl(q.u)));
            if (x.kd) parts.push(t.div(cl(x.kd.u), cl(x.kd.tree)));
            if (x.rest) parts.unshift(cl(x.rest));
            const one = c.eq(x.k, c.ONE), body = scaleBy(prodOf(parts), x.k);
            const po1 = limX(x, v, body), all = x.kns.concat(x.kd ? [x.kd] : []), main = all[0];
            const us = all.map((/** @type {any} */ q) => '$' + tex(q.u) + '$').join(' i ');
            if (t.treeText(body) !== t.treeText(x.tree)) {
                b.krok({ etap: 1, co: 'Dopisujemy brakujący mnożnik', przed: W(x.X), po: W(po1), relacja: '=', reguła: main.rule, wiązania: { u: W(cl(main.u)) },
                    dlaczego: 'Znana granica $' + main.wz + '\\to 1$ wymaga, żeby to samo $u$ stało w funkcji i w mianowniku. Tu $u=$ ' + us + '. Mnożymy i dzielimy przez ten sam [[ulamki|czynnik]], więc wartość się nie zmienia.' });
            }
            const ones = parts.map((q, i) => x.rest && !i ? cl(x.restVal) : t.N(1));
            const po2 = scaleBy(prodOf(ones), x.k);
            const res = x.rest ? tidy(scaleBy(cl(x.restVal), x.k)) : t.N(x.k);
            const restWhy = x.rest ? ' Czynnik $' + tex(x.rest) + '$ nie robi kłopotu: jest [[granice|ciągły]], więc dąży do swojej wartości w punkcie, $' + tex(x.restVal) + '$ (granica iloczynu to iloczyn granic).' : '';
            b.krok({ etap: 1, co: 'Korzystamy ze znanej granicy', przed: W(po1), po: W(po2), relacja: '=', reguła: main.rule, wiązania: { u: W(cl(main.u)) },
                dlaczego: 'Gdy $' + v + '\\to 0$, to także ' + us + ' dąży do 0, więc każdy kolorowy ułamek dąży do 1.' + restWhy + (x.rest ? '' : ' Zostaje ' + (one ? '1.' : 'liczba $' + texR(x.k) + '$.')) });
            if (t.treeText(po2) !== t.treeText(res)) b.krok({ etap: 2, co: 'Mnożymy', przed: W(po2), po: W(res), relacja: '=', reguła: 'kolejnosc-dzialan', dlaczego: 'Mnożenie przez 1 nie zmienia wartości.' });
            fnResult(b, x, res, 2);
        },
    });

    // ── de l'Hospital dla funkcji: [0/0], [∞/∞], a [0 · ∞] po zamianie iloczynu na ułamek ──
    /** iloczyn 0 · ∞ → ułamek: e^(−u) idzie na dół jako e^u, ln/arc zostaje na górze, reszta na dół jako 1/(…) @param {any} a @param {any} bb */
    function prodToFrac(a, bb) {
        const t = T();
        for (const [p, q] of [[a, bb], [bb, a]]) if (p.k === 'pow' && p.a.k === 'const' && p.b.k === 'neg') return t.div(cl(q), t.pow(cl(p.a), cl(p.b.a)));
        const keep = (/** @type {any} */ n) => n.k === 'fn';
        const [top, bot] = keep(a) && !keep(bb) ? [a, bb] : keep(bb) ? [bb, a] : [a, bb];
        return t.div(cl(top), recip(cl(bot)));
    }
    /** 1/a; 1/(1/D) = D @param {any} a */
    const recip = (a) => a.k === 'div' && a.a.k === 'num' && C().eq(a.a.v, C().ONE) ? a.b : T().div(T().N(1), a);
    /** [N, D] z ułamka; rodzaj symbolu @param {any} n @param {any} x */
    function fracForm(n, x) {
        if (n.k !== 'div') return null;
        const a = kind(n.a, x), bb = kind(n.b, x);
        return a && bb && a.z && bb.z ? '0/0' : a && bb && a.inf && bb.inf ? 'inf/inf' : null;
    }
    /** iloczyn/iloraz jako współczynnik wymierny i czynniki z wykładnikiem ±1 @param {any} n @returns {{c: any, f: {n: any, e: number}[]}} */
    function flatProd(n) {
        const c = C();
        if (n.k === 'num') return { c: n.v, f: [] };
        if (n.k === 'neg') { const a = flatProd(n.a); return { c: c.neg(a.c), f: a.f }; }
        if (n.k === 'mul' || n.k === 'div') {
            const a = flatProd(n.a), b = flatProd(n.b);
            return n.k === 'mul' ? { c: c.mul(a.c, b.c), f: a.f.concat(b.f) } : { c: c.div(a.c, b.c), f: a.f.concat(b.f.map((q) => ({ n: q.n, e: -q.e }))) };
        }
        return { c: c.ONE, f: [{ n, e: 1 }] };
    }
    /** skraca takie same czynniki licznika i mianownika: 2t·cos(t²)/(2t) → cos(t²); {tree, what} albo null, gdy nie ma czego skracać @param {any} n */
    function cancelCommon(n) {
        if (n.k !== 'div') return null;
        const t = T(), c = C(), P = flatProd(n), f = P.f.slice(), what = /** @type {any[]} */ ([]);
        for (let i = 0; i < f.length; i++) {
            if (!f[i]) continue;
            const key = t.treeText(f[i].n), j = f.findIndex((q, k) => k > i && q && q.e === -f[i].e && t.treeText(q.n) === key);
            if (j >= 0) { what.push(f[i].n); f[i] = /** @type {any} */ (null); f[j] = /** @type {any} */ (null); }
        }
        if (!what.length) return null;
        const live = f.filter(Boolean), abs = sgn(P.c) < 0 ? c.neg(P.c) : P.c;
        const top = prodOf([].concat(abs.n !== 1n ? [t.N({ n: abs.n, d: 1n })] : [], live.filter((q) => q.e > 0).map((q) => cl(q.n)))) || t.N(1);
        const bot = prodOf([].concat(abs.d !== 1n ? [t.N({ n: abs.d, d: 1n })] : [], live.filter((q) => q.e < 0).map((q) => cl(q.n))));
        const body = bot ? t.div(top, bot) : top;
        return { tree: sgn(P.c) < 0 ? t.neg(body) : body, what };
    }
    /** @param {{zadanie: string, tytuł: string}} task */
    function analyzeLH(task) {
        const x = headFn(task);
        if (!x || !transc(x.tree)) return null;
        let fr = x.tree, form = fracForm(fr, x);
        if (!form && x.tree.k === 'mul') {
            const a = kind(x.tree.a, x), bb = kind(x.tree.b, x);
            if (!(a && bb && ((a.z && bb.inf) || (a.inf && bb.z)))) return null;
            fr = prodToFrac(x.tree.a, x.tree.b); form = '0*inf';
            if (!fracForm(fr, x)) return null;
        }
        if (!form) return null;
        if (kind(x.tree, x)) return null; // to nie symbol (np. biegun z jednej strony)
        return Object.assign(x, { form, fr, known: !!analyzeKnown(task), recip: x.atInf && !!(analyzeRecip(task) || {}).pol, sumProd: !x.atInf && !!analyzeSumProd(task) });
    }
    /**
     * reguła de l'Hospitala na ułamku `fr` aż symbol zniknie; kroki w `wrap` (np. e^(…)); zwraca drzewo-granicę albo rzuca
     * @param {any} b @param {any} x @param {{cur: any, fr: any, wrap: (e: any) => any, pre: number[], etap: number, u: string, note?: string}} o
     */
    function lhChain(b, x, o) {
        const t = T();
        let cur = o.cur, fr = o.fr;
        const xu = Object.assign({}, x, { v: o.u });
        const lim = (/** @type {any} */ body) => o.wrap(limX(x, o.u, body));
        for (let i = 0; i < 4; i++) {
            const form = fracForm(fr, xu);
            if (!form) break;
            const sym = form === '0/0' ? '\\left[\\frac{0}{0}\\right]' : '\\left[\\frac{\\infty}{\\infty}\\right]';
            const dN = dTree(fr.a, o.u), dD = dTree(fr.b, o.u);
            let nf = over(dN, dD);
            const po = lim(nf);
            b.krok({ etap: o.etap, co: i ? 'Znowu $' + sym + '$, więc stosujemy regułę jeszcze raz' : "Stosujemy regułę de l'Hospitala", przed: W(cur), po: W(po), relacja: '=', reguła: 'lhospital', regułaGdzie: o.pre,
                wiązania: { f: W(cl(fr.a)), g: W(cl(fr.b)) },
                dlaczego: 'Liczymy [[pochodne|pochodną]] licznika i mianownika osobno: $\\left(' + tex(fr.a) + '\\right)^{\\prime}=' + tex(dN) + '$ i $\\left(' + tex(fr.b) + '\\right)^{\\prime}=' + tex(dD) + '$.' + (i ? '' : o.note || '') });
            cur = po;
            const R = t.ratOf(nf, o.u); // ułamek piętrowy z potęg zmiennej → upraszczamy
            if (R && t.deg(R.Q) >= 0) {
                const [Ps, Qs] = simplify(R.P, R.Q), simp = frac(Ps, Qs, o.u);
                if (t.treeText(simp) !== t.treeText(nf)) {
                    const po2 = lim(simp);
                    b.krok({ etap: o.etap, co: 'Upraszczamy ułamek', przed: W(cur), po: W(po2), relacja: '=', reguła: 'dzielenie-ulamkow', zmiana: { gdzie: [o.pre] },
                        dlaczego: 'Dzielenie przez [[ulamki|ułamek]] to mnożenie przez ułamek odwrócony. Potem skracamy wspólne potęgi $' + o.u + '$.' });
                    cur = po2; nf = simp;
                }
            } else {
                const cc = cancelCommon(nf);
                if (cc) {
                    const po2 = lim(cc.tree);
                    b.krok({ etap: o.etap, co: 'Skracamy ' + cc.what.map((/** @type {any} */ q) => '$' + tex(q) + '$').join(' i '), przed: W(cur), po: W(po2), relacja: '=', reguła: 'skracanie-ulamka', zmiana: { gdzie: [o.pre] },
                        dlaczego: 'Ten sam czynnik stoi w liczniku i w mianowniku, więc go [[ulamki|skracamy]]. Przy liczeniu granicy zmienna jest blisko celu, ale różna od niego, więc skracany czynnik nie jest zerem.' });
                    cur = po2; nf = cc.tree;
                }
            }
            fr = nf;
        }
        if (fr.k === 'div' && fracForm(fr, xu)) throw new Error("de l'Hospital: symbol nie zniknął");
        const kd = kind(fr, xu);
        if (!kd) throw new Error("de l'Hospital: nie wiadomo, dokąd dąży");
        let res, why, rule;
        if (kd.inf) { res = t.INF(kd.inf); rule = 'granica-ilorazu'; why = 'Licznik ucieka do nieskończoności, a mianownik nie, więc cały ułamek też: $' + inf(kd.inf) + '$.'; }
        else if (kd.z && x.atInf) { res = t.N(0); rule = 'granice-podstawowe'; why = 'Licznik zostaje ograniczony, a mianownik rośnie bez końca, więc ułamek jest coraz bliższy 0.'; }
        else if (!x.atInf) {
            res = exactAt(fr, o.u, x.a); rule = 'granica-ciaglosc';
            if (!res) throw new Error("de l'Hospital: brak wartości dokładnej");
            why = 'Symbol zniknął, więc wstawiamy $' + o.u + '=' + tgtTex(x) + '$ i liczymy: wychodzi $' + tex(res) + '$.';
        } else {
            const R = t.ratOf(fr, o.u), L = R && ratLimit(R.P, R.Q, Object.assign({}, x, { atInf: true }));
            if (L && !L.inf) { res = t.N(L); rule = 'granica-ilorazu'; why = 'W ułamku zostały liczby (wyrazy z $' + o.u + '$ na dole dążą do 0), więc granica to $' + texR(L) + '$.'; }
            else {
                res = zeroLimit(fr, xu);
                if (!res) throw new Error("de l'Hospital: granica w ∞ nie wymierna");
                rule = 'granice-podstawowe'; why = 'Wyrazy z $' + o.u + '$ na dole ułamka dążą do 0, więc zostaje $' + tex(res) + '$.';
            }
        }
        const po = o.wrap(res);
        b.krok({ etap: o.etap + 1, co: 'Liczymy granicę', przed: W(cur), po: W(po), relacja: '=', reguła: rule, dlaczego: why });
        return res;
    }
    REG().register({
        // przy znanej granicy albo podstawieniu t = 1/x polecane są one (krótsze)
        id: 'n-lhospital-fn', nazwa: "de l'Hospital", rodzaj: 'studia', polecany: (/** @type {any} */ x) => !x.known && !x.recip && !x.sumProd, dział: 'granice', zastępuje: ['Granica'],
        bezLiczb: "reguła de l'Hospitala zmienia granicę (pochodne), a nie samo wyrażenie, więc kroków nie da się sprawdzić jednym podstawieniem",
        opis: 'Liczymy osobno pochodną licznika i mianownika, aż symbol nieoznaczony zniknie. Iloczyn $0\\cdot\\infty$ najpierw zamieniamy na ułamek.',
        plan: ['Symbol', "de l'Hospital", 'Liczba'],
        pasuje: analyzeLH,
        rozwiąż(/** @type {any} */ x, /** @type {any} */ b) {
            const t = T(), v = x.v;
            fnTypeStep(b, x, x.form);
            let cur = x.X;
            if (x.form === '0*inf') {
                const po = limX(x, v, x.fr);
                const viaE = x.fr.b.k === 'pow';
                b.krok({ etap: 0, co: 'Zamieniamy iloczyn na ułamek', przed: W(cur), po: W(po), relacja: '=', reguła: viaE ? 'iloraz-poteg' : 'dzielenie-ulamkow', zmiana: { gdzie: [[0]] },
                    dlaczego: viaE ? 'Potęga o ujemnym wykładniku to ułamek: $e^{-u}=\\frac{1}{e^{u}}$. Teraz licznik i mianownik uciekają do nieskończoności, czyli $\\left[\\frac{\\infty}{\\infty}\\right]$.'
                        : 'Mnożenie przez $a$ to dzielenie przez $\\frac{1}{a}$ ([[ulamki|ułamek]] odwrócony). Dostajemy ułamek, w którym działa reguła de l\'Hospitala.' });
                cur = po;
            }
            const u = x.atInf && v === 'n' ? 'x' : v;
            let fr = x.fr;
            if (u !== v) {
                fr = renameVar(fr, v, u);
                const po = limX(x, u, fr);
                b.krok({ etap: 0, co: 'Przechodzimy do funkcji zmiennej $x$', przed: W(cur), po: W(po), relacja: '=', reguła: 'ciag-jako-funkcja',
                    dlaczego: 'Reguła de l\'Hospitala działa dla funkcji, a nie dla ciągów. Gdy granica funkcji przy $x\\to\\infty$ istnieje, ciąg dąży do tego samego.' });
                cur = po;
            }
            // granica z definicji pochodnej (parametr + wzór na iloczyn): de l'Hospital zakłada pochodną, którą ta granica definiuje
            const note = x.sumProd && x.par ? ' Uwaga: ta granica to definicja pochodnej, więc jako dowód to błędne koło — korzystamy z pochodnej, którą właśnie liczymy. Sposób „Suma na iloczyn” tego nie robi.' : '';
            const res = lhChain(b, x, { cur, fr, wrap: (/** @type {any} */ e) => e, pre: [0], etap: 1, u, note });
            fnResult(b, x, res, 2);
        },
    });

    // ── potęga ze zmienną podstawą i wykładnikiem: 0⁰, ∞⁰, 1^∞ (x^x, x^(1/x), (1 + sin x)^(1/x)) → e^(lim g · ln f) ──
    /** @param {{zadanie: string, tytuł: string}} task */
    function analyzePowE(task) {
        const x = headFn(task);
        if (!x || x.tree.k !== 'pow' || !usesVar(x.tree.a) || !usesVar(x.tree.b)) return null;
        // wykładnik 1/x przy x → 0: z każdej strony inna nieskończoność, ale symbol ten sam (1^∞) — wystarczy jedna strona
        const f = kind(x.tree.a, x), e = kind(x.tree.b, x) || (!x.side && !x.atInf ? kind(x.tree.b, Object.assign({}, x, { side: 1 })) : null);
        if (!f || !e) return null;
        const form = f.z && f.s > 0 && e.z ? '0^{0}' : f.inf > 0 && e.z ? '\\infty^{0}' : f.f !== undefined && Math.abs(f.f - 1) < 1e-12 && e.inf ? '1^{\\infty}' : null;
        if (!form) return null;
        if (form === '1^{\\infty}' && T().ratOf(x.tree.a, x.v) && T().polyOf(x.tree.b, x.v)) return null; // wymierne 1^∞ — sposoby E2a
        const g0 = cl(x.tree.b), lnf = T().fn('ln', cl(x.tree.a));
        const ex = T().mul(g0, lnf);
        // ln f zawsze na górze: 0⁰ i ∞⁰ dają [∞/∞], 1^∞ daje [0/0]
        const fr = T().div(lnf, recip(g0));
        if (!kind(lnf, x) || !fracForm(fr, Object.assign({}, x, { side: x.side || 1 }))) return null;
        return Object.assign(x, { form, ex, fr });
    }
    REG().register({
        // bez funkcji (1 + π/n)^n szkolną drogą jest „Dorabianie jedynki” (kalkulator); przez e polecamy, gdy w środku jest sin, ln…
        id: 'n-potega-przez-e-fn', nazwa: 'Potęga przez e', rodzaj: 'studia', polecany: (/** @type {any} */ x) => hasFn(x.tree), dział: 'granice', zastępuje: ['Granica'],
        bezLiczb: "w wykładniku działa reguła de l'Hospitala (pochodne), a zamiana na e jest sprawdzana przy liczbach tylko w pierwszym kroku",
        opis: 'Zapisujemy potęgę jako $e^{g\\ln f}$. Granicę wykładnika liczymy regułą de l\'Hospitala, a na końcu podnosimy $e$ do wyniku.',
        plan: ['Symbol', 'Logarytm', "de l'Hospital", 'Wykładnik'],
        pasuje: analyzePowE,
        rozwiąż(/** @type {any} */ x, /** @type {any} */ b) {
            const t = T(), v = x.v;
            fnTypeStep(b, x, x.form);
            const wrap = (/** @type {any} */ e) => t.pow(t.E(), e);
            const po1 = wrap(limX(x, v, x.ex));
            b.krok({ etap: 1, co: 'Zapisujemy potęgę przez $e$ i logarytm', przed: W(x.X), po: W(po1), relacja: '=', reguła: 'potega-przez-e', zmiana: { gdzie: [[1, 0]] },
                dlaczego: 'Każdą dodatnią liczbę można zapisać jako $e$ do potęgi jej [[ln|logarytmu naturalnego]]: $f^{g}=e^{g\\ln f}$. Funkcja $e^{t}$ jest ciągła, więc granica wchodzi do wykładnika.' });
            const po2 = wrap(limX(x, v, x.fr));
            b.krok({ etap: 1, co: 'Robimy z wykładnika ułamek', przed: W(po1), po: W(po2), relacja: '=', reguła: 'dzielenie-ulamkow', zmiana: { gdzie: [[1, 0]] },
                dlaczego: 'Wykładnik to iloczyn $\\left[0\\cdot\\infty\\right]$. Mnożenie przez $a$ to dzielenie przez $\\frac{1}{a}$, więc dostajemy ułamek, w którym działa reguła de l\'Hospitala.' });
            const L = lhChain(b, x, { cur: po2, fr: x.fr, wrap, pre: [1, 0], etap: 2, u: v });
            const res = tidy(t.pow(t.E(), L));
            const last = wrap(L);
            if (t.treeText(res) !== t.treeText(last)) b.krok({ etap: 3, co: 'Liczymy potęgę', przed: W(last), po: W(res), relacja: '=', reguła: 'potega-przez-e', dlaczego: 'Wykładnik wyszedł równy $' + tex(L) + '$, więc wynik to $e^{' + tex(L) + '}=' + tex(res) + '$.' });
            fnResult(b, x, res, 3);
        },
    });

    // ── biegun: lim x→a P/Q, Q(a) = 0, P(a) ≠ 0 → ±∞ z każdej strony; dwie różne strony → granica nie istnieje ──
    /** @param {{zadanie: string, tytuł: string}} task */
    function analyzePole(task) {
        const x = headOf(task, true);
        if (!x || x.atInf) return null;
        // [0/0] ze skróceniem do [c/0] liczy stary silnik („Rozkład na czynniki” z rozkładem i stronami) — tu tylko c/0 od razu
        const t = T(), c = C(), F0 = t.ratOf(x.tree, x.v);
        if (!F0 || t.deg(F0.Q) < 1 || c.isZero(t.pAt(F0.P, x.a))) return null;
        const [m, Q1] = t.pMult(F0.Q, x.a);
        if (!m) return null;
        const sP = sgn(t.pAt(F0.P, x.a)), sQ = sgn(t.pAt(Q1, x.a));
        const right = sP * sQ, left = right * (m % 2 ? -1 : 1);
        return Object.assign(x, { m, P: F0.P, sP, sQ, right, left });
    }
    REG().register({
        id: 'n-granice-jednostronne', nazwa: 'Granice jednostronne', rodzaj: 'szkoła', polecany: true, dział: 'granice', zastępuje: ['Granica'],
        bezLiczb: 'granica wprost: licznik dąży do liczby, a mianownik do 0 — liczymy znak, nie przekształcamy wyrażenia',
        opis: 'Licznik dąży do liczby różnej od 0, a mianownik do 0, więc ułamek ucieka do nieskończoności. Znak odczytujemy osobno z lewej i z prawej strony punktu.',
        plan: ['Symbol', 'Strony', 'Wynik'],
        pasuje: analyzePole,
        rozwiąż(/** @type {any} */ x, /** @type {any} */ b) {
            const t = T(), v = x.v, a = tgtTex(x);
            const num = t.pAt(x.P, x.a);
            b.krok({ etap: 0, co: x.side ? 'Sprawdzamy, co wychodzi ' + goes(x) : 'Sprawdzamy, co wychodzi po wstawieniu $' + v + '=' + a + '$', po: W(x.X), relacja: ':', stwierdzenie: true, reguła: 'granica-jednostronna',
                dlaczego: 'Licznik dąży do $' + texR(num) + '$, a mianownik do 0. To nie jest [[granice|symbol nieoznaczony]] $\\left[\\frac{c}{0}\\right]$: ułamek ucieka do nieskończoności, a znak zależy od strony, z której $' + v + '$ zbliża się do $' + a + '$.' });
            const sideWhy = (/** @type {number} */ s) => {
                const sq = s > 0 ? x.sQ : x.sQ * (x.m % 2 ? -1 : 1);
                return 'Dla $' + v + '$ trochę ' + (s > 0 ? 'większego' : 'mniejszego') + ' od $' + a + '$ mianownik jest bliski 0 i ' + (sq > 0 ? 'dodatni' : 'ujemny') + ', a licznik jest bliski $' + texR(num) + '$. '
                    + 'Liczba ' + (x.sP > 0 ? 'dodatnia' : 'ujemna') + ' podzielona przez coraz mniejszą liczbę ' + (sq > 0 ? 'dodatnią' : 'ujemną') + ' daje $' + inf((s > 0 ? x.right : x.left)) + '$.';
            };
            const one = (/** @type {number} */ s) => { const L = Object.assign(t.lim(v, x.t, cl(x.tree), x.src), { side: s }), r = t.INF(s > 0 ? x.right : x.left);
                b.krok({ etap: 1, co: s > 0 ? 'Granica prawostronna' : 'Granica lewostronna', przed: W(L), po: W(r), relacja: '=', reguła: 'granica-jednostronna', dlaczego: sideWhy(s) }); };
            if (x.side) { one(x.side); fnResult(b, x, t.INF(x.side > 0 ? x.right : x.left), 2); return; }
            one(-1); one(1);
            if (x.left === x.right) {
                const r = t.INF(x.right);
                b.krok({ etap: 2, co: 'Obie strony dają to samo', przed: W(x.X), po: W(r), relacja: '=', reguła: 'granica-jednostronna',
                    dlaczego: 'Granica lewostronna i prawostronna są równe $' + inf(x.right) + '$, więc granica też jest równa $' + inf(x.right) + '$.' });
                fnResult(b, x, r, 2);
            } else {
                const r = T().DNE();
                b.krok({ etap: 2, co: 'Strony dają co innego', po: W(r), relacja: ':', stwierdzenie: true,
                    dlaczego: 'Z lewej wychodzi $' + inf(x.left) + '$, a z prawej $' + inf(x.right) + '$. Granica istnieje tylko wtedy, gdy obie strony dają to samo, więc tutaj granica nie istnieje.' });
                b.wynik(W(r));
            }
        },
    });

    // ── ∞ − ∞ w wielomianie przy x → ±∞: wyłączamy najwyższą potęgę, nawias dąży do liczby, całość do ±∞ ──
    /** @param {{zadanie: string, tytuł: string}} task */
    function analyzePolyInf(task) {
        const x = headOf(task);
        if (!x || !x.atInf || (x.tree.k !== 'add' && x.tree.k !== 'sub')) return null;
        const t = T(), P = t.polyOf(x.tree, x.v);
        if (!P || t.deg(P) < 2) return null;
        const big = termsOf(x.tree).map((q) => { const p = t.polyOf(q.n, x.v); return p && t.deg(p) >= 1 ? q.s * sAt(p, x.t) : 0; }).filter(Boolean);
        if (new Set(big).size < 2) return null; // bez ∞ − ∞ nie ma czego liczyć
        return Object.assign(x, { P, k: t.deg(P), s: sAt(P, x.t) });
    }
    REG().register({
        id: 'n-wylaczenie-potegi', nazwa: 'Najwyższa potęga', rodzaj: 'szkoła', polecany: true, dział: 'granice', zastępuje: ['Granica'],
        opis: 'Wyłączamy przed nawias najwyższą potęgę zmiennej. W nawiasie zostaje liczba, a potęga ucieka do nieskończoności.',
        plan: ['Symbol', 'Najwyższa potęga', 'Wynik'],
        pasuje: analyzePolyInf,
        rozwiąż(/** @type {any} */ x, /** @type {any} */ b) {
            const t = T(), c = C(), v = x.v, k = x.k;
            b.krok({ etap: 0, co: 'Sprawdzamy, co wychodzi ' + goes(x), po: W(x.X), relacja: ':', stwierdzenie: true, reguła: 'nieoznaczone',
                dlaczego: 'Składniki uciekają do nieskończoności z przeciwnymi znakami. To [[granice|symbol nieoznaczony]] $\\left[\\infty-\\infty\\right]$: wynik zależy od tego, co rośnie szybciej.' });
            const lc = t.lead(x.P), inner = termsOver(t.pScale(x.P, c.div(c.ONE, lc)), k, v);
            const head = c.eq(lc, c.ONE) ? vPow(v, k) : sgn(lc) < 0 && c.eq(lc, c.neg(c.ONE)) ? t.neg(vPow(v, k)) : t.mul(t.N(lc), vPow(v, k));
            const body = head.k === 'neg' ? t.neg(mulImp(head.a, inner)) : mulImp(head, inner);
            const po1 = t.lim(v, x.t, body);
            b.krok({ etap: 1, co: 'Wyłączamy $' + tex(vPow(v, k)) + '$ przed nawias', przed: W(x.X), po: W(po1), relacja: '=', reguła: 'wylaczanie-przed-nawias', zmiana: { gdzie: [[0]] },
                dlaczego: 'Wyłączamy najwyższą [[potegi|potęgę]] $' + v + '$. W nawiasie każdy wyraz poza pierwszym ma $' + v + '$ na dole ułamka.' });
            const res = t.INF(x.s);
            b.krok({ etap: 2, co: 'Liczymy granicę', przed: W(po1), po: W(res), relacja: '=', reguła: 'granice-podstawowe',
                dlaczego: 'Wyrazy z $' + v + '$ na dole dążą do 0, więc nawias dąży do 1' + (c.eq(lc, c.ONE) ? '' : ' (razy $' + texR(lc) + '$)') + ', a $' + tex(vPow(v, k)) + '$ ucieka do nieskończoności. Razem: $' + inf(x.s) + '$.' });
            fnResult(b, x, res, 2);
        },
    });

    // ── D3: składanie sposobów — przekształcenie daje nową granicę, którą liczy najlepszy sposób z rejestru ──
    const SOL = () => g.MATM0_SOLUTION || require('./solution-model.js');
    /**
     * sposób dla granicy-zadania: polecany przed resztą, sprawdzony próbnym rozwiązaniem (sposób, który by rzucił, odpada)
     * @param {string} zadanie @param {string[]} skip id sposobów do pominięcia (np. własne — bez pętli) @returns {{m: any, ctx: any}|null}
     */
    let subDepth = 0; // sposób złożony może wołać złożony (definicja → suma na iloczyn → znana granica), ale nie bez końca
    function subLimit(zadanie, skip) {
        if (subDepth >= 3) return null;
        const task = { zadanie, tytuł: 'Granica' };
        /** @type {any} */ let best = null;
        subDepth++;
        try {
            for (const m of REG().REG) {
                const r = (!best || !best.pol) && tryLimit(m, task, skip);
                if (r && (!best || r.pol)) best = r;
            }
            return best && { m: best.m, ctx: best.m.pasuje(task) }; // świeży kontekst: próba mogła go zmienić
        } finally { subDepth--; }
    }
    const planOf = (/** @type {{m: any, ctx: any}} */ sub) => typeof sub.m.plan === 'function' ? sub.m.plan(sub.ctx) : sub.m.plan;
    /** czy etap 0 sposobu podrzędnego to przekształcenie (sposób złożony), a nie diagnoza „Symbol” @param {{m: any, ctx: any}} sub */
    const subShift = (sub) => planOf(sub)[0] !== 'Symbol';
    /** etapy sposobu podrzędnego do doklejenia za własnym (najwyżej 3, bo plan ma 1–4 etapy) @param {{m: any, ctx: any}} sub */
    const subPlan = (sub) => (subShift(sub) ? planOf(sub) : planOf(sub).slice(1)).slice(0, 3);
    /** czy sposób naprawdę rozwiązuje granicę (próba na boku): {m, pol} albo null @param {any} m @param {any} task @param {string[]} skip */
    function tryLimit(m, task, skip) {
        if (m.dział !== 'granice' || skip.includes(m.id)) return null;
        try {
            const ctx = m.pasuje(task);
            if (!ctx) return null;
            const pol = typeof m.polecany === 'function' ? m.polecany(ctx) : !!m.polecany;
            const probe = SOL().createBuilder();
            m.rozwiąż(ctx, probe);
            return probe.gotowe().wynik ? { m, pol } : null;
        } catch { return null; } // ten sposób nie daje rady
    }
    /**
     * pośrednik: kroki sposobu podrzędnego bez jego diagnozy, „Wynik” liczony od pierwotnej granicy. Gdy podrzędny sam jest złożony
     * (etap 0 to przekształcenie, nie „Symbol”), jego etapy idą o jeden dalej — zgodnie z `subPlan`.
     * @param {any} b @param {any} X @param {{m: any, ctx: any}} [sub]
     */
    function subBuilder(b, X, sub) {
        const shift = sub && subShift(sub);
        return proxyBuilder(b, (k) => k.etap === 0 && (!shift || k.stwierdzenie) ? null
            : Object.assign({}, k, { etap: Math.min(k.etap + (shift ? 1 : 0), 3) }, k.co === 'Wynik' ? { przed: W(X) } : {}));
    }
    /** symbol nieoznaczony całego wyrażenia (do kroku-diagnozy) albo null @param {any} n @param {any} x */
    function symForm(n, x) {
        const fr = fracForm(n, x);
        if (fr) return fr;
        const a = n.a && kind(n.a, x), bb = n.b && kind(n.b, x);
        if (n.k === 'mul' && a && bb && ((a.z && bb.inf) || (a.inf && bb.z))) return '0*inf';
        if (n.k === 'pow' && a && bb && usesVar(n.b)) return a.f !== undefined && Math.abs(a.f - 1) < 1e-12 && bb.inf ? '1^{\\infty}' : a.z && bb.z ? '0^{0}' : a.inf && bb.z ? '\\infty^{0}' : null;
        return null;
    }
    /** w drzewie jest funkcja (sin, ln, …) @param {any} n @returns {boolean} */
    const hasFn = (n) => !!n && typeof n === 'object' && (n.k === 'fn' || hasFn(n.a) || hasFn(n.b));
    /** zmienna stoi w mianowniku w argumencie funkcji albo w wykładniku: sin(1/x), e^(1/x²) @param {any} n @param {string} v @returns {boolean} */
    function recipUnder(n, v) {
        const inDen = (/** @type {any} */ q) => !!q && typeof q === 'object' && (q.k === 'div' && hasVarName(q.b, v) || inDen(q.a) || inDen(q.b));
        return !!n && typeof n === 'object' && ((n.k === 'fn' && inDen(n.a)) || (n.k === 'pow' && inDen(n.b)) || recipUnder(n.a, v) || recipUnder(n.b, v));
    }
    /** zamienia zmienną na wyrażenie @param {any} n @param {string} v @param {any} by @returns {any} */
    const substVar = (n, v, by) => n.k === 'var' && n.v === v ? cl(by) : Object.fromEntries(Object.entries(n).map(([k, q]) => [k, q && typeof q === 'object' && typeof q.k === 'string' ? substVar(q, v, by) : q]));

    // podstawienie t = 1/x przy x → ±∞: x·sin(1/x) → sin t / t przy t → 0⁺; nową granicę liczy dowolny sposób z rejestru
    const RECIP_ID = 'n-podstawienie-odwrotnosc';
    /** @param {{zadanie: string, tytuł: string}} task */
    function analyzeRecip(task) {
        const x = headFn(task);
        if (!x || !x.atInf || hasVarName(x.tree, 't') || !recipUnder(x.tree, x.v) || kind(x.tree, x)) return null;
        const form = symForm(x.tree, x);
        if (!form) return null;
        const s = x.t === 'inf' ? 1 : -1, t = T();
        const raw = tidy(substVar(x.tree, x.v, t.div(t.N(1), t.V('t'))));
        // −(cos t − 1)/t² → (1 − cos t)/t²: minus wchodzi do licznika, żeby ułamek był ułamkiem dla kolejnych sposobów
        const body = raw.k === 'neg' && raw.a.k === 'div' ? t.div(raw.a.a.k === 'sub' ? t.sub(raw.a.a.b, raw.a.a.a) : t.neg(raw.a.a), raw.a.b) : raw;
        if (hasVarName(body, x.v)) return null;
        const sub = subLimit('lim t→0' + (s > 0 ? '+' : '-') + ' ' + t.treeText(body), [RECIP_ID]);
        if (!sub) return null;
        // polecane przed de l'Hospitalem, ale nie przed innym polecanym sposobem dla tej samej granicy (np. potęga przez e)
        const pol = !REG().REG.some((/** @type {any} */ m) => m.id !== 'n-lhospital-fn' && (tryLimit(m, task, [RECIP_ID]) || {}).pol);
        return Object.assign(x, { form, s, body, sub, pol });
    }
    REG().register({
        id: RECIP_ID, nazwa: 'Podstawienie', rodzaj: 'studia', polecany: (/** @type {any} */ x) => x.pol, dział: 'granice', zastępuje: ['Granica'],
        bezLiczb: 'podstawienie zmienia zmienną granicy (x → t), więc kroki nie są tym samym wyrażeniem przy jednym x',
        opis: 'Oznaczamy $t=\\frac{1}{x}$. Gdy $x$ ucieka do nieskończoności, $t$ dąży do 0, a granica zamienia się w znaną postać przy $t\\to 0$.',
        plan: (/** @type {any} */ x) => ['Podstawienie'].concat(subPlan(x.sub)),
        pasuje: analyzeRecip,
        rozwiąż(/** @type {any} */ x, /** @type {any} */ b) {
            const t = T(), v = x.v;
            fnTypeStep(b, x, x.form);
            const tT = Object.assign(t.lim('t', C().ZERO, cl(x.body), '0'), { side: x.s });
            b.krok({ etap: 0, co: 'Podstawiamy $t=\\frac{1}{' + v + '}$', przed: W(x.X), po: W(tT), relacja: '=', reguła: 'podstawienie-odwrotnosc', zmiana: { gdzie: [[0]] },
                dlaczego: 'Oznaczamy $t=\\frac{1}{' + v + '}$, czyli $' + v + '=\\frac{1}{t}$. Gdy $' + v + '\\to' + TGT(x.t) + '$, to $t\\to 0^{' + (x.s > 0 ? '+' : '-') + '}$ (odwrotność coraz większej liczby jest coraz bliższa 0). Wstawiamy $\\frac{1}{t}$ wszędzie tam, gdzie stało $' + v + '$, i upraszczamy.' });
            x.sub.m.rozwiąż(x.sub.ctx, subBuilder(b, x.X, x.sub));
        },
    });

    // ── D3b: suma i różnica sinusów/cosinusów na iloczyn (jedna reguła „suma-na-iloczyn”, wspólna z „uprość” w D4) ──
    /**
     * sin α ± sin β, cos α ± cos β → iloczyn z połowami kątów; drzewo albo null
     * @param {any} n @returns {any}
     */
    function sumToProduct(n) {
        const t = T();
        if ((n.k !== 'add' && n.k !== 'sub') || n.a.k !== 'fn' || n.b.k !== 'fn' || n.a.f !== n.b.f || (n.a.f !== 'sin' && n.a.f !== 'cos')) return null;
        const half = (/** @type {any} */ q) => tidy(t.div(q, t.N(2)));
        const P = half(t.add(cl(n.a.a), cl(n.b.a))), Mi = half(t.sub(cl(n.a.a), cl(n.b.a))), minus = n.k === 'sub';
        const [f1, f2] = n.a.f === 'sin' ? (minus ? ['cos', 'sin'] : ['sin', 'cos']) : (minus ? ['sin', 'sin'] : ['cos', 'cos']);
        const prod = t.mul(t.mul(t.N(2), t.fn(f1, P)), t.fn(f2, Mi));
        return n.a.f === 'cos' && minus ? t.neg(prod) : prod;
    }
    // (sin(x + t) − sin x)/t przy t → 0: wzór na iloczyn, potem znana granica sin u/u (jak na wykładzie — bez pochodnej sinusa)
    const SUMPROD_ID = 'n-suma-na-iloczyn';
    /** @param {{zadanie: string, tytuł: string}} task */
    function analyzeSumProd(task) {
        const x = headFn(task);
        if (!x || x.atInf || x.tree.k !== 'div' || fracForm(x.tree, x) !== '0/0') return null;
        const prod = sumToProduct(x.tree.a);
        if (!prod) return null;
        const t = T(), body = t.div(prod, cl(x.tree.b));
        const sub = subLimit('lim ' + x.v + '→' + (x.src || '0') + (x.side > 0 ? '+' : x.side < 0 ? '-' : '') + ' ' + t.treeText(body), [SUMPROD_ID, 'n-lhospital-fn']);
        return sub && Object.assign(x, { body, sub });
    }
    REG().register({
        id: SUMPROD_ID, nazwa: 'Suma na iloczyn', rodzaj: 'studia', polecany: true, dział: 'granice', zastępuje: ['Granica'],
        opis: 'Różnicę sinusów (albo cosinusów) zamieniamy wzorem na iloczyn. Połowa różnicy kątów dąży do 0, więc dalej działa znana granica $\\frac{\\sin u}{u}\\to 1$.',
        plan: (/** @type {any} */ x) => ['Wzór'].concat(subPlan(x.sub)),
        pasuje: analyzeSumProd,
        rozwiąż(/** @type {any} */ x, /** @type {any} */ b) {
            const v = x.v;
            fnTypeStep(b, x, '0/0');
            const po = limX(x, v, cl(x.body));
            b.krok({ etap: 0, co: 'Zamieniamy różnicę na iloczyn', przed: W(x.X), po: W(po), relacja: '=', reguła: 'suma-na-iloczyn', zmiana: { gdzie: [[0]] },
                dlaczego: 'Ze wzoru na różnicę sinusów $\\sin\\alpha-\\sin\\beta=2\\cos\\frac{\\alpha+\\beta}{2}\\sin\\frac{\\alpha-\\beta}{2}$ (dla cosinusów podobnie). Połowa różnicy kątów dąży do 0 razem z $' + v + '$.' });
            x.sub.m.rozwiąż(x.sub.ctx, subBuilder(b, x.X, x.sub));
        },
    });

    // ── D3c: wielomian z parametrem przy h → 0: ((x + h)² − x²)/h — wymnażamy, skracamy h, wstawiamy h = 0 ──
    /** licznik jako wielomian w v o współczynnikach z parametrami: [drzewo przy v⁰, v¹, …] albo null @param {any} n @param {string} v */
    function paramPoly(n, v) {
        const c = CALC(), out = /** @type {any[]} */ ([]);
        let list;
        try { list = c.expandExpr(c.fromAst(n)); } catch { return null; }
        for (const tm of list) {
            let k = 0;
            const rest = /** @type {any[]} */ ([]);
            for (const f of tm.fs) {
                if (f.b.k === 'var' && f.b.v === v) { if (!C().isInt(f.e) || f.e.n < 0n) return null; k += Number(f.e.n); }
                else if (c.hasVar([c.term(C().ONE, [f])], v)) return null;
                else rest.push(f);
            }
            const coef = T().parse(c.show([c.term(tm.c, rest)]));
            out[k] = out[k] ? T().add(out[k], coef) : coef;
        }
        return out.map((q) => q && tidy(q));
    }
    /** drzewo równe 0 dla obu prób parametrów @param {any} n */
    const zeroTree = (n) => [PAR_A, PAR_B].every((base) => Math.abs(T().evalTree(n, parEnv(n, base))) < 1e-12);
    const EXPAND_ID = 'n-wymnazanie';
    /** @param {{zadanie: string, tytuł: string}} task */
    function analyzeExpand(task) {
        const x = headFn(task);
        if (!x || !x.par || x.atInf || x.aN !== 0 || x.tree.k !== 'div') return null; // bez parametru robi to „Rozkład na czynniki”
        const md = monoC(x.tree.b, x.v), P = md && paramPoly(x.tree.a, x.v);
        if (!P || !P[md.e] || zeroTree(P[md.e]) || P.slice(0, md.e).some((q) => q && !zeroTree(q))) return null;
        return Object.assign(x, { md, P });
    }
    REG().register({
        id: EXPAND_ID, nazwa: 'Wymnażanie', rodzaj: 'szkoła', polecany: true, dział: 'granice', zastępuje: ['Granica'],
        opis: 'Wymnażamy nawiasy w liczniku. Wyrazy bez $h$ się redukują, więc każdy wyraz ma $h$ i można je skrócić z mianownikiem.',
        plan: ['Symbol', 'Wymnażanie', 'Liczba'],
        pasuje: analyzeExpand,
        rozwiąż(/** @type {any} */ x, /** @type {any} */ b) {
            const t = T(), c = C(), v = x.v, m = x.md.e;
            fnTypeStep(b, x, '0/0');
            const pw = (/** @type {number} */ k) => k === 0 ? null : k === 1 ? t.V(v) : t.pow(t.V(v), t.N(k));
            const sum = (/** @type {number} */ shift) => x.P.map((q, k) => q && k >= m ? (pw(k - shift) ? t.mul(cl(q), pw(k - shift)) : cl(q)) : null).filter(Boolean).reduce((acc, q) => acc ? t.add(acc, q) : q, null);
            const po1 = limX(x, v, t.div(tidy(sum(0)), cl(x.tree.b)));
            b.krok({ etap: 1, co: 'Wymnażamy licznik', przed: W(x.X), po: W(po1), relacja: '=', reguła: 'opuszczanie-nawiasow', zmiana: { gdzie: [[0]] },
                dlaczego: 'Wymnażamy nawiasy ([[wzory-skrocone|wzory skróconego mnożenia]]). Wyrazy bez $' + v + '$ się redukują — tak musi być, bo licznik dąży do 0.' });
            const lc = x.md.c, po2 = limX(x, v, tidy(c.eq(lc, c.ONE) ? sum(m) : t.div(sum(m), t.N(lc))));
            b.krok({ etap: 1, co: 'Skracamy $' + tex(pw(m)) + '$', przed: W(po1), po: W(po2), relacja: '=', reguła: 'skracanie-czynnika-w-granicy', zmiana: { gdzie: [[0]] },
                dlaczego: 'Każdy wyraz licznika ma czynnik $' + tex(pw(m)) + '$, więc dzielimy go przez mianownik. Przy liczeniu granicy $' + v + '\\ne 0$, więc wolno skracać.' });
            const res = tidy(c.eq(lc, c.ONE) ? cl(x.P[m]) : t.div(cl(x.P[m]), t.N(lc)));
            b.krok({ etap: 2, co: 'Wstawiamy $' + v + '=0$', przed: W(po2), po: W(res), relacja: '=', reguła: 'granica-ciaglosc',
                dlaczego: 'Symbol zniknął: wyrazy z $' + v + '$ dążą do 0 i zostaje $' + tex(res) + '$.' });
            fnResult(b, x, res, 2);
        },
    });

    // ── D3c: pochodna z definicji: f′(a) = lim h→0 (f(a + h) − f(a))/h; granicę liczy rejestr (bez de l'Hospitala — błędne koło) ──
    const DEF_ID = 'n-z-definicji';
    const NO_LH = () => REG().REG.filter((/** @type {any} */ m) => /lhospital/.test(m.id)).map((/** @type {any} */ m) => m.id);
    /** @param {{zadanie: string, tytuł: string}} task */
    function analyzeDef(task) {
        const pt = task.tytuł === 'Pochodna w punkcie';
        if (!pt && task.tytuł !== 'Pochodna') return null;
        const CA = g.MATM0_CALC || require('./math-calculus.js'), d = CA.detect(task.zadanie), t = T();
        if (!d || d.kind !== 'd' || (d.order || 1) !== 1 || (d.at != null) !== pt) return null;
        let f;
        try { f = t.parse(String(d.src).replace(/^(?:y|f\s*\(\s*[a-z]\s*\))\s*=\s*/, '')); } catch { return null; }
        const names = varNames(f), v = d.v || names[0] || 'x';
        if (names.some((q) => q !== v) || hasVarName(f, 'h')) return null;
        let aT, fa, a = null;
        if (pt) {
            let p;
            try { p = t.polyOf(t.parse(String(d.at).replace(',', '.')), 'ζ'); } catch { return null; }
            if (!p || t.deg(p) > 0) return null;
            a = p[0]; aT = t.N(a); fa = exactAt(f, v, a);
            if (!fa) return null;
        } else { aT = t.V(v); fa = cl(f); }
        const fah = substVar(f, v, a && C().isZero(a) ? t.V('h') : t.add(cl(aT), t.V('h'))); // f(0 + h) = f(h)
        const body = t.div(fa.k === 'num' && C().isZero(fa.v) ? fah : t.sub(fah, fa), t.V('h'));
        const sub = subLimit('lim h→0 ' + t.treeText(body), [DEF_ID].concat(NO_LH()));
        if (!sub) return null;
        return { v, a, aT, f, sub, X: t.lim('h', C().ZERO, body, '0'), pol: /z\s+definicji/i.test(task.zadanie) };
    }
    REG().register({
        id: DEF_ID, nazwa: 'Z definicji', rodzaj: 'studia', polecany: (/** @type {any} */ x) => x.pol, dział: 'pochodne',
        bezLiczb: 'definicja zamienia pochodną w granicę ilorazu różnicowego — dalej liczy sposób granicy, z własnym sprawdzeniem',
        opis: 'Pochodna to granica ilorazu różnicowego: $f^{\\prime}(a)=\\lim_{h\\to 0}\\frac{f(a+h)-f(a)}{h}$. Liczymy tę granicę bez gotowych wzorów na pochodne.',
        plan: (/** @type {any} */ x) => ['Definicja'].concat(subPlan(x.sub)),
        pasuje: analyzeDef,
        rozwiąż(/** @type {any} */ x, /** @type {any} */ b) {
            const v = x.v, at = x.a ? texR(x.a) : v;
            b.krok({ etap: 0, co: 'Zapisujemy definicję pochodnej', po: W(x.X), relacja: ':', stwierdzenie: true, reguła: 'pochodna-z-definicji',
                dlaczego: 'Z definicji $f^{\\prime}(' + at + ')=\\lim_{h\\to 0}\\frac{f(' + at + '+h)-f(' + at + ')}{h}$, gdzie $f(' + v + ')=' + tex(x.f) + '$. To nachylenie siecznej przez punkty odległe o $h$, gdy $h$ maleje do 0.' });
            x.sub.m.rozwiąż(x.sub.ctx, subBuilder(b, x.X, x.sub));
        },
    });

    // ── Audyt #68: granice OZNACZONE z funkcją wykładniczą i z modułem. Wszystkie wcześniejsze sposoby zaczynają od symbolu
    //    nieoznaczonego, więc „lim x→∞ eˣ”, „lim x→0⁺ |x|/x” nie miały żadnej drogi. ──

    /** lim (ta sama strona co zadanie albo `s`) @param {any} x @param {any} body @param {number} [s] */
    const limS = (x, body, s) => s ? Object.assign(T().lim(x.v, x.t, body, x.src), { side: s }) : limX(x, x.v, body);
    /** x z inną stroną (−1, 1) albo bez zmian (0) @param {any} x @param {number} s */
    const atSide = (x, s) => s ? Object.assign({}, x, { side: s }) : x;
    /** „dla x → a⁺” w zdaniu @param {any} x @param {number} s */
    const goesS = (x, s) => goes(atSide(x, s));

    // aᵍ, eᵍ, exp(g): stała podstawa > 0, ≠ 1, wykładnik ze zmienną → {base, g, c} albo null
    const EXP_ID = 'n-funkcja-wykladnicza';
    /** @param {any} n @param {string} v */
    function expParts(n, v) {
        if (n.k === 'fn' && n.f === 'exp') return { base: T().E(), g: n.a, c: Math.E };
        if (n.k !== 'pow' || hasVarName(n.a, v) || !hasVarName(n.b, v)) return null;
        const c = T().evalTree(n.a, {});
        return isFinite(c) && c > 0 && Math.abs(c - 1) > 1e-12 ? { base: n.a, g: n.b, c } : null;
    }
    /** wynik aᵍ, gdy wykładnik ma rodzaj k (z danej strony) @param {any} e @param {any} k @param {any} x @param {number} s */
    function expRes(e, k, x, s) {
        const t = T();
        if (k.inf) return (e.c > 1) === (k.inf > 0) ? t.INF(1) : t.N(0);
        const xs = atSide(x, s), L = k.z ? t.N(0) : x.atInf || xs.side ? zeroLimit(e.g, xs) : exactAt(e.g, x.v, x.a);
        return L ? { L, res: tidy(t.pow(cl(e.base), L)) } : null;
    }
    /** @param {{zadanie: string, tytuł: string}} task */
    function analyzeExp(task) {
        const x = headFn(task);
        if (!x || x.par) return null;
        const t = T();
        let tree = x.tree, merged = null;
        if (tree.k === 'div') { // aᵍ/bᵍ → (a/b)ᵍ: ten sam wykładnik (3ⁿ/2ⁿ)
            const p = expParts(tree.a, x.v), q = expParts(tree.b, x.v);
            if (!p || !q || t.treeText(p.g) !== t.treeText(q.g)) return null;
            merged = t.pow(tidy(t.div(cl(p.base), cl(q.base))), cl(p.g));
            tree = merged;
        }
        const e = expParts(tree, x.v);
        if (!e) return null;
        const two = !x.atInf && !x.side;
        const k0 = kind(e.g, x);
        const parts = (k0 || !two ? [x.side || 0] : [-1, 1]).map((s) => ({ s, k: s && !x.side ? kind(e.g, atSide(x, s)) : k0 }));
        if (parts.some((p) => !p.k)) return null;
        // w skończonym punkcie z wykładnikiem dążącym do liczby to zwykła ciągłość — liczy ją podstawianie
        if (!merged && !x.atInf && parts.every((p) => !p.k.inf)) return null;
        for (const p of parts) {
            const r = expRes(e, p.k, x, p.s);
            if (!r) return null;
            Object.assign(p, r.res ? r : { res: r });
        }
        return Object.assign(x, { e, merged, parts });
    }
    /** zdanie „dlaczego” dla aᵍ przy wykładniku o rodzaju k @param {any} x @param {any} p */
    function expWhy(x, p) {
        const a = tex(x.e.base), big = x.e.c > 1, k = p.k;
        if (!k.inf) return 'Funkcja wykładnicza jest [[granica-ciaglosc|ciągła]], więc granica wchodzi do wykładnika: $' + a + '^{g}\\to ' + a + '^{' + tex(p.L) + '}=' + tex(p.res) + '$.';
        const up = k.inf > 0;
        return 'Podstawa $' + a + '$ jest ' + (big ? 'większa od 1' : 'mniejsza od 1 (i dodatnia)') + ', a wykładnik ucieka do $' + inf(k.inf) + '$. '
            + (big === up ? 'Każde kolejne mnożenie przez $' + a + '$ powiększa wynik, więc potęga rośnie bez ograniczeń: $+\\infty$.'
                : (up ? 'Każde kolejne mnożenie przez $' + a + '$ zmniejsza wynik' : 'Ujemny wykładnik to odwrotność: $' + a + '^{-t}=\\frac{1}{' + a + '^{t}}$, a mianownik rośnie bez końca') + ', więc potęga dąży do 0 (zawsze zostaje dodatnia).');
    }
    REG().register({
        id: EXP_ID, nazwa: 'Funkcja wykładnicza', rodzaj: 'szkoła', polecany: true, dział: 'granice', zastępuje: ['Granica'],
        opis: 'Granica potęgi o stałej podstawie zależy od tego, dokąd dąży wykładnik: dla podstawy większej od 1 wykładnik $+\\infty$ daje $+\\infty$, a $-\\infty$ daje 0; dla podstawy między 0 a 1 odwrotnie. Skończony wykładnik po prostu wstawiamy.',
        plan: ['Podstawa', 'Wykładnik', 'Potęga'],
        bezLiczb: 'granica wprost: wykładnik ucieka do nieskończoności albo dąży do liczby, a potęga idzie za nim — kroki to granice, nie przekształcenia wyrażenia',
        pasuje: analyzeExp,
        rozwiąż(/** @type {any} */ x, /** @type {any} */ b) {
            const t = T(), v = x.v, body = x.merged || x.tree;
            let cur = x.X;
            if (x.merged) {
                cur = limX(x, v, cl(x.merged));
                b.krok({ etap: 0, co: 'Łączymy potęgi o tym samym wykładniku', przed: W(x.X), po: W(cur), relacja: '=', reguła: 'potega-ilorazu', zmiana: { gdzie: [[0]] },
                    dlaczego: 'Licznik i mianownik mają ten sam wykładnik, więc ułamek potęg to potęga ułamka: $\\frac{a^{g}}{b^{g}}=\\left(\\frac{a}{b}\\right)^{g}$. Zostaje jedna potęga o stałej podstawie $' + tex(x.e.base) + '$.' });
            }
            const plain = x.e.g.k === 'var';
            for (const p of x.parts) {
                const gL = p.k.inf ? t.INF(p.k.inf) : p.L;
                if (!plain) b.krok({ etap: 1, co: 'Sprawdzamy, dokąd dąży wykładnik' + (x.parts.length > 1 ? ' ' + goesS(x, p.s) : ''), przed: W(limS(x, cl(x.e.g), p.s)), po: W(gL), relacja: '=',
                    reguła: p.s && !x.atInf ? 'granica-jednostronna' : p.k.inf ? 'granice-podstawowe' : 'granica-ciaglosc',
                    dlaczego: 'Wykładnik $' + tex(x.e.g) + '$ ' + (p.k.inf ? 'ucieka do $' + inf(p.k.inf) + '$' : 'dąży do $' + tex(p.L) + '$') + ' ' + goesS(x, p.s) + '.' });
                const sideCo = x.parts.length > 1 ? (p.s > 0 ? 'Granica prawostronna' : 'Granica lewostronna') : 'Liczymy granicę potęgi';
                b.krok({ etap: 2, co: sideCo, przed: W(x.parts.length > 1 ? limS(x, cl(body), p.s) : cur), po: W(p.res), relacja: '=', reguła: 'granica-wykladnicza', dlaczego: expWhy(x, p) });
            }
            if (x.parts.length === 1) { fnResult(b, x, x.parts[0].res, 2); return; }
            const [L, R] = x.parts;
            if (t.treeText(L.res) === t.treeText(R.res)) {
                b.krok({ etap: 2, co: 'Obie strony dają to samo', przed: W(x.X), po: W(R.res), relacja: '=', reguła: 'granica-jednostronna',
                    dlaczego: 'Granica lewostronna i prawostronna są równe $' + tex(R.res) + '$, więc granica też jest równa $' + tex(R.res) + '$.' });
                fnResult(b, x, R.res, 2);
            } else {
                b.krok({ etap: 2, co: 'Strony dają co innego', po: W(t.DNE()), relacja: ':', stwierdzenie: true,
                    dlaczego: 'Z lewej wychodzi $' + tex(L.res) + '$, a z prawej $' + tex(R.res) + '$. Granica istnieje tylko wtedy, gdy obie strony dają to samo, więc tutaj granica nie istnieje.' });
                b.wynik(W(t.DNE()));
            }
        },
    });

    // |u| tuż przy celu ma stały znak: |u| = u albo −u; potem granicę liczy rejestr (albo wstawienie). W punkcie z dwóch stron osobno.
    const ABS_ID = 'n-wartosc-bezwzgledna';
    const hasAbs = (/** @type {any} */ n) => !!n && typeof n === 'object' && (n.k === 'abs' || hasAbs(n.a) || hasAbs(n.b));
    /** znak u tuż przy celu z danej strony (liczbowo, trzy coraz bliższe punkty); 0 = zmienny albo zero @param {any} u @param {any} x @param {number} s */
    function signNear(u, x, s) {
        const pts = x.atInf ? [1e3, 1e5, 1e7].map((q) => x.t === 'inf' ? q : -q) : [1e-3, 1e-5, 1e-7].map((h) => x.aN + s * h);
        let sg = 0;
        for (const q of pts) {
            const y = T().evalTree(u, { [x.v]: q });
            if (!isFinite(y) || y === 0 || (sg && Math.sign(y) !== sg)) return 0;
            sg = Math.sign(y);
        }
        return sg;
    }
    /** drzewo bez modułów dla strony s (|u| → u albo −u), lista zdjętych {u, sg}; null, gdy znak nieznany @param {any} n @param {any} x @param {number} s @param {any[]} out */
    function dropAbs(n, x, s, out) {
        if (!n || typeof n !== 'object' || typeof n.k !== 'string') return n;
        if (n.k === 'abs') {
            const sg = signNear(n.a, x, s);
            if (!sg) throw new Error('znak');
            out.push({ u: n.a, sg });
            const inner = dropAbs(n.a, x, s, out);
            return sg > 0 ? inner : T().neg(inner);
        }
        return Object.assign({}, n, n.a ? { a: dropAbs(n.a, x, s, out) } : {}, n.b ? { b: dropAbs(n.b, x, s, out) } : {});
    }
    /** granica wyrażenia bez modułu z danej strony: wartość wprost albo sposób z rejestru @param {any} body @param {any} x @param {number} s */
    function sideLimit(body, x, s) {
        const t = T(), xs = atSide(x, s);
        if (!hasVarName(body, x.v)) return { res: tidy(body) };
        if (!x.atInf) { const at = exactAt(body, x.v, x.a); if (at) return { res: tidy(at), plug: true }; }
        const k = kind(body, xs);
        if (k && k.inf) return { res: t.INF(k.inf), plug: true };
        // jednostronna granica wyrażenia bez modułu; gdy sposoby jej nie biorą (wymierne 0/0 liczą tylko obustronnie),
        // a obustronna istnieje — jednostronna jest jej równa
        const tgts = x.atInf ? [x.t === 'inf' ? '∞' : '-∞'] : [String(x.src) + (s > 0 ? '+' : s < 0 ? '-' : '')].concat(s ? [String(x.src)] : []);
        for (const tgt of tgts) {
            const q = 'lim ' + x.v + '→' + tgt + ' ' + t.treeText(body), sub = subLimit(q, [ABS_ID]);
            if (!sub) continue;
            const probe = SOL().createBuilder();
            try { sub.m.rozwiąż(sub.ctx, probe); } catch { continue; }
            const w = probe.gotowe().wynik;
            if (w && w.drzewo && !T().isDNE(w.drzewo)) return { res: w.drzewo, sub: subLimit(q, [ABS_ID]) };
        }
        return null;
    }
    /** @param {{zadanie: string, tytuł: string}} task */
    function analyzeAbs(task) {
        const x = headFn(task);
        if (!x || x.par || !hasAbs(x.tree)) return null;
        const sides = x.atInf || x.side ? [x.side || 0] : [-1, 1];
        const parts = [];
        for (const s of sides) {
            /** @type {any[]} */ const drops = [];
            let raw;
            try { raw = dropAbs(x.tree, x, s || x.side || 1, drops); } catch { return null; }
            const t0 = tidy(raw);
            // −(P)/Q → (−P)/Q: minus w liczniku, żeby ułamek był ułamkiem dla sposobów wymiernych (jak w „Podstawieniu”)
            const body = t0.k === 'neg' && t0.a.k === 'div' ? T().div(t0.a.a.k === 'sub' ? T().sub(t0.a.a.b, t0.a.a.a) : T().neg(t0.a.a), t0.a.b) : t0;
            if (hasAbs(body)) return null;
            const r = sideLimit(body, x, s);
            if (!r) return null;
            parts.push(Object.assign({ s, raw, body, drops }, r));
        }
        // ten sam zapis z obu stron (|x| przy x → 2): jedna droga, bez rozbijania na strony
        const one = parts.length === 2 && T().treeText(parts[0].raw) === T().treeText(parts[1].raw);
        return Object.assign(x, { parts: one ? [Object.assign(parts[1], { s: 0 })] : parts });
    }
    /** „dlaczego” dla zdjęcia modułów @param {any} x @param {any} p */
    function absWhy(x, p) {
        const near = x.atInf ? 'Dla bardzo ' + (x.t === 'inf' ? 'dużych' : 'małych (ujemnych)') + ' $' + x.v + '$'
            : 'Dla $' + x.v + '$ trochę ' + ((p.s || x.side) > 0 ? 'większego' : 'mniejszego') + ' od $' + tgtTex(x) + '$';
        return near + ' ' + p.drops.map((d) => 'wyrażenie $' + tex(d.u) + '$ jest ' + (d.sg > 0 ? 'dodatnie, więc $|' + tex(d.u) + '|=' + tex(d.u) + '$' : 'ujemne, więc $|' + tex(d.u) + '|=' + tex(T().neg(cl(d.u))) + '$')).join(', a ')
            + ' — tak działa wartość bezwzględna.';
    }
    REG().register({
        id: ABS_ID, nazwa: 'Wartość bezwzględna', rodzaj: 'szkoła', polecany: true, dział: 'granice', zastępuje: ['Granica'],
        opis: 'Tuż przy punkcie (albo w nieskończoności) wyrażenie pod modułem ma stały znak, więc moduł znika: $|u|=u$ dla $u>0$ i $|u|=-u$ dla $u<0$. Gdy znak zależy od strony, liczymy granicę z lewej i z prawej osobno.',
        plan: ['Moduł', 'Granica', 'Wynik'],
        pasuje: analyzeAbs,
        rozwiąż(/** @type {any} */ x, /** @type {any} */ b) {
            const t = T();
            for (const p of x.parts) {
                const lim = (/** @type {any} */ body) => p.s ? limS(x, cl(body), p.s) : limX(x, x.v, cl(body));
                const X0 = p.s ? limS(x, cl(x.tree), p.s) : x.X, Xr = lim(p.raw);
                b.krok({ etap: 0, co: (p.s ? (p.s > 0 ? 'Z prawej strony: ' : 'Z lewej strony: ') : '') + 'opuszczamy moduł', przed: W(X0), po: W(Xr), relacja: '=', reguła: 'wartosc-bezwzgledna', zmiana: { gdzie: [[0]] },
                    dlaczego: absWhy(x, p) });
                const bare = !hasVarName(p.body, x.v), X1 = bare ? cl(p.body) : lim(p.body);
                if (t.treeText(p.raw) !== t.treeText(p.body)) b.krok({ etap: 1, co: bare ? 'Skracamy — zostaje liczba' : 'Opuszczamy nawias z minusem', przed: W(Xr), po: W(X1), relacja: '=', reguła: bare ? 'skracanie-ulamka' : 'opuszczanie-nawiasow',
                    dlaczego: bare ? 'Po opuszczeniu modułu zmienna się skraca (blisko celu $' + x.v + '\\ne ' + (x.atInf ? '0' : tgtTex(x)) + '$, więc wolno skracać), więc zostaje stała $' + tex(p.body) + '$, a granica stałej to ta stała.' : 'Minus przed nawiasem zmienia znaki w środku, np. $-(x-3)=3-x$. Wartość się nie zmienia, a zapis jest prostszy do liczenia granicy.' });
                if (bare) continue;
                if (p.sub) {
                    const sub = p.sub;
                    p.sub.m.rozwiąż(sub.ctx, proxyBuilder(b, (k) => k.etap === 0 && k.stwierdzenie ? null : Object.assign({}, k, { etap: 1 }, k.co === 'Wynik' ? { przed: W(X1), co: 'Granica' + (p.s ? (p.s > 0 ? ' prawostronna' : ' lewostronna') : '') } : {}), () => null));
                } else {
                    b.krok({ etap: 1, co: p.plug && !x.atInf ? 'Wstawiamy $' + x.v + '=' + tgtTex(x) + '$' : 'Liczymy granicę bez modułu', przed: W(X1), po: W(p.res), relacja: '=', reguła: x.atInf || !p.plug ? 'granice-podstawowe' : 'granica-ciaglosc',
                        dlaczego: 'Bez modułu to zwykłe wyrażenie: ' + (p.plug && !x.atInf ? 'wstawiamy $' + x.v + '=' + tgtTex(x) + '$ i wychodzi $' + tex(p.res) + '$.' : 'wychodzi $' + tex(p.res) + '$.') });
                }
            }
            if (x.parts.length === 1) { fnResult(b, x, x.parts[0].res, 2); return; }
            const [L, R] = x.parts;
            if (t.treeText(L.res) === t.treeText(R.res)) {
                b.krok({ etap: 2, co: 'Obie strony dają to samo', przed: W(x.X), po: W(R.res), relacja: '=', reguła: 'granica-jednostronna',
                    dlaczego: 'Granica lewostronna i prawostronna są równe $' + tex(R.res) + '$, więc granica też jest równa $' + tex(R.res) + '$.' });
                fnResult(b, x, R.res, 2);
            } else {
                b.krok({ etap: 2, co: 'Strony dają co innego', po: W(t.DNE()), relacja: ':', stwierdzenie: true,
                    dlaczego: 'Z lewej wychodzi $' + tex(L.res) + '$, a z prawej $' + tex(R.res) + '$. Granica istnieje tylko wtedy, gdy obie strony dają to samo, więc tutaj granica nie istnieje.' });
                b.wynik(W(t.DNE()));
            }
        },
    });

    // ── Zaległości C1: granice hiperboliczne przy ±∞ przez definicję wykładniczą (tgh u, sinh u/e^u, cosh u/e^u, sinh u/cosh u) ──
    /** czy dwa wielomiany są równe @param {any[]} a @param {any[]} b */
    const samePoly = (a, b) => a.length === b.length && a.every((q, i) => C().eq(q, b[i]));
    /** a·core + b dla a ≠ 0, b wymiernych @param {any} inner @param {any} a @param {any} b */
    function wrapAffineT(inner, a, b) {
        const t = T(), c = C(), negA = sgn(a) < 0, absA = negA ? c.neg(a) : a;
        const scaled = c.eq(absA, c.ONE) ? inner : t.mul(t.N(absA), inner);
        const leadT = negA ? t.neg(scaled) : scaled;
        if (c.isZero(b)) return leadT;
        return sgn(b) < 0 ? t.sub(leadT, t.N(c.neg(b))) : t.add(leadT, t.N(b));
    }
    /** rozbija a·f + b na {a, b, node} albo null @param {any} n */
    function splitAffine(n) {
        const c = C(), parts = termsOf(n);
        let b = c.ZERO, varPart = null;
        for (const p of parts) {
            if (!usesVar(p.n)) {
                const v = T().polyOf(p.n, 'ζ');
                if (!v || T().deg(v) > 0) return null;
                b = c.add(b, p.s < 0 ? c.neg(v[0]) : v[0]);
            } else {
                if (varPart) return null;
                varPart = p;
            }
        }
        if (!varPart) return null;
        const P = flatProd(varPart.n);
        if (P.f.length !== 1 || P.f[0].e !== 1) return null;
        const a = varPart.s < 0 ? c.neg(P.c) : P.c;
        return { a, b, node: P.f[0].n };
    }
    /** rozpoznaje c·e^W jako {c, W} albo null @param {any} n @param {string} v */
    function expPolyOf(n, v) {
        const t = T(), P = flatProd(n);
        if (P.f.length !== 1 || P.f[0].e !== 1) return null;
        const f = P.f[0].n;
        if (f.k === 'pow' && f.a.k === 'const' && f.a.v === 'e') {
            const W = t.polyOf(f.b, v);
            return W && t.deg(W) >= 1 ? { c: P.c, W } : null;
        }
        if (f.k === 'fn' && f.f === 'exp') {
            const W = t.polyOf(f.a, v);
            return W && t.deg(W) >= 1 ? { c: P.c, W } : null;
        }
        return null;
    }
    /** rozpoznaje c·(sinh|cosh)(U) jako {c, fn, U} albo null @param {any} n @param {string} v */
    function hypTermOf(n, v) {
        const t = T(), P = flatProd(n);
        if (P.f.length !== 1 || P.f[0].e !== 1) return null;
        const f = P.f[0].n;
        if (f.k === 'fn' && (f.f === 'sinh' || f.f === 'cosh')) {
            const U = t.polyOf(f.a, v);
            return U && t.deg(U) >= 1 ? { c: P.c, fn: f.f, U } : null;
        }
        return null;
    }
    /** @param {{zadanie: string, tytuł: string}} task */
    function analyzeHypDef(task) {
        const x = headFn(task);
        if (!x || !x.atInf || x.par) return null;
        const t = T(), c = C(), v = x.v;
        // wariant 1: a·tanh(U) + b
        const af = splitAffine(x.tree);
        if (af && af.node.k === 'fn' && af.node.f === 'tanh') {
            const U = t.polyOf(af.node.a, v);
            if (!U || t.deg(U) < 1) return null;
            const su = sAt(U, x.t);
            const L = c.add(c.mul(af.a, c.R(su)), af.b);
            return Object.assign(x, { mode: 'tanh', a: af.a, b: af.b, U, su, L });
        }
        // wariant 2: ułamek z sinh/cosh w liczniku i e^W albo cosh/sinh w mianowniku
        if (x.tree.k === 'div') {
            const num = hypTermOf(x.tree.a, v);
            if (!num) return null;
            const su = sAt(num.U, x.t);
            // 2a: c·sinh(U) / (d·cosh(U)) albo c·cosh(U) / (d·sinh(U))
            const denH = hypTermOf(x.tree.b, v);
            if (denH && denH.fn !== num.fn && samePoly(num.U, denH.U)) {
                const k = c.div(num.c, denH.c);
                const L = c.mul(k, c.R(su));
                return Object.assign(x, { mode: num.fn === 'sinh' ? 'tanh' : 'coth', a: k, b: c.ZERO, U: num.U, su, L, fromRatio: true });
            }
            // 2b: c·sinh(U) / (d·e^W) albo c·cosh(U) / (d·e^W), gdzie W = su·U
            const denE = expPolyOf(x.tree.b, v);
            if (denE) {
                const domU = su > 0 ? num.U : t.pNeg(num.U);
                if (!samePoly(denE.W, domU)) return null;
                const k = c.div(num.c, denE.c);
                const sign = num.fn === 'sinh' && su < 0 ? -1 : 1;
                const L = c.div(c.mul(k, c.R(sign)), c.R(2));
                return Object.assign(x, { mode: 'overExp', fn: num.fn, k, U: num.U, W: denE.W, su, L });
            }
        }
        return null;
    }
    REG().register({
        id: 'n-hiperboliczne-def', nazwa: 'Definicja funkcji hiperbolicznych', rodzaj: 'studia', polecany: true, dział: 'granice', zastępuje: ['Granica'],
        opis: 'Zamieniamy funkcje hiperboliczne z definicji na potęgi liczby $e$, a potem dzielimy przez rosnącą potęgę $e^{u}$.',
        plan: ['Definicja', 'Potęgi e', 'Wynik'],
        pasuje: analyzeHypDef,
        rozwiąż(/** @type {any} */ x, /** @type {any} */ b) {
            const t = T(), c = C(), v = x.v;
            const uT = t.polyTree(x.U, v), negUT = t.polyTree(t.pNeg(x.U), v);
            const eu = t.pow(t.E(), cl(uT)), emu = t.pow(t.E(), cl(negUT));
            const e2 = t.pow(t.E(), t.polyTree(t.pScale(x.U, c.R(x.su > 0 ? -2 : 2)), v));
            const domExp = x.su > 0 ? eu : emu;
            if (x.mode === 'tanh' || x.mode === 'coth') {
                b.krok({ etap: 0, co: 'Sprawdzamy, co wychodzi ' + goes(x), po: W(x.X), relacja: ':', stwierdzenie: true, reguła: 'definicja-hiperbolicznych',
                    dlaczego: 'Gdy $' + v + '\\to ' + TGT(x.t) + '$, argument $' + tex(uT) + '\\to ' + inf(x.su) + '$. Zamieniamy funkcję hiperboliczną z definicji przez $e^{u}$ i $e^{-u}$.' });
                const topDef = x.mode === 'tanh' ? t.sub(cl(eu), cl(emu)) : t.add(cl(eu), cl(emu));
                const botDef = x.mode === 'tanh' ? t.add(cl(eu), cl(emu)) : t.sub(cl(eu), cl(emu));
                const body1 = wrapAffineT(t.div(topDef, botDef), x.a, x.b);
                const po1 = t.lim(v, x.t, body1);
                b.krok({ etap: 0, co: 'Zapisujemy z definicji przez $e$', przed: W(x.X), po: W(po1), relacja: '=', reguła: 'definicja-hiperbolicznych', zmiana: { gdzie: [[0]] },
                    dlaczego: x.fromRatio ? 'Wstawiamy $\\sinh u=\\frac{e^{u}-e^{-u}}{2}$ i $\\cosh u=\\frac{e^{u}+e^{-u}}{2}$; dwójki w mianownikach się skracają.'
                        : 'Z definicji $\\operatorname{tgh} u=\\frac{e^{u}-e^{-u}}{e^{u}+e^{-u}}$ dla $u=' + tex(uT) + '$.' });
                const topDiv = x.su > 0
                    ? (x.mode === 'tanh' ? t.sub(t.N(1), cl(e2)) : t.add(t.N(1), cl(e2)))
                    : (x.mode === 'tanh' ? t.sub(cl(e2), t.N(1)) : t.add(cl(e2), t.N(1)));
                const botDiv = x.su > 0
                    ? (x.mode === 'tanh' ? t.add(t.N(1), cl(e2)) : t.sub(t.N(1), cl(e2)))
                    : (x.mode === 'tanh' ? t.add(cl(e2), t.N(1)) : t.sub(cl(e2), t.N(1)));
                const body2 = wrapAffineT(t.div(topDiv, botDiv), x.a, x.b);
                const po2 = t.lim(v, x.t, body2);
                b.krok({ etap: 1, co: 'Dzielimy licznik i mianownik przez $' + tex(domExp) + '$', przed: W(po1), po: W(po2), relacja: '=', reguła: 'iloraz-poteg', zmiana: { gdzie: [[0]] },
                    dlaczego: 'Dzielimy przez szybciej rosnącą potęgę $' + tex(domExp) + '$. Przy dzieleniu potęg odejmujemy wykładniki, więc zostaje potęga $' + tex(e2) + '$, która dąży do 0.' });
                const res = t.N(x.L);
                b.krok({ etap: 2, co: 'Potęga $' + tex(e2) + '$ dąży do 0', przed: W(po2), po: W(res), relacja: '=', reguła: 'granice-podstawowe',
                    dlaczego: 'Wykładnik ucieka do $-\\infty$, więc $' + tex(e2) + '\\to 0$. Zostają same liczby i granica wynosi $' + texR(x.L) + '$.' });
                fnResult(b, x, res, 2);
                return;
            }
            // overExp: k · sinh(U) / e^W lub k · cosh(U) / e^W
            fnTypeStep(b, x, 'inf/inf');
            const halfK = c.div(x.k, c.R(2)), negH = sgn(halfK) < 0, absH = negH ? c.neg(halfK) : halfK;
            const pair = x.fn === 'sinh' ? t.sub(cl(eu), cl(emu)) : t.add(cl(eu), cl(emu));
            const ew = t.pow(t.E(), t.polyTree(x.W, v));
            const num1 = absH.n === 1n ? pair : t.mul(t.N(absH.n), pair);
            const den1 = absH.d === 1n ? cl(ew) : t.mul(t.N(absH.d), cl(ew));
            const frac1 = negH ? t.neg(t.div(num1, den1)) : t.div(num1, den1);
            const po1 = t.lim(v, x.t, frac1);
            b.krok({ etap: 0, co: 'Zapisujemy $' + (x.fn === 'sinh' ? '\\sinh' : '\\cosh') + '$ z definicji', przed: W(x.X), po: W(po1), relacja: '=', reguła: 'definicja-hiperbolicznych', zmiana: { gdzie: [[0]] },
                dlaczego: 'Z definicji $\\' + x.fn + ' u=\\frac{e^{u}' + (x.fn === 'sinh' ? '-' : '+') + 'e^{-u}}{2}$ dla $u=' + tex(uT) + '$.' });
            const qPair = x.su > 0
                ? (x.fn === 'sinh' ? t.sub(t.N(1), cl(e2)) : t.add(t.N(1), cl(e2)))
                : (x.fn === 'sinh' ? t.sub(cl(e2), t.N(1)) : t.add(cl(e2), t.N(1)));
            const num2 = absH.n === 1n ? qPair : t.mul(t.N(absH.n), qPair);
            const body2 = absH.d === 1n ? (negH ? t.neg(num2) : num2) : (negH ? t.neg(t.div(num2, t.N(absH.d))) : t.div(num2, t.N(absH.d)));
            const po2 = t.lim(v, x.t, body2);
            b.krok({ etap: 1, co: 'Dzielimy każdy wyraz przez $' + tex(ew) + '$', przed: W(po1), po: W(po2), relacja: '=', reguła: 'iloraz-poteg', zmiana: { gdzie: [[0]] },
                dlaczego: 'Przy dzieleniu potęg o tej samej podstawie odejmujemy wykładniki. Dominująca potęga skraca się do 1, a druga daje $' + tex(e2) + '\\to 0$.' });
            const res = t.N(x.L);
            b.krok({ etap: 2, co: 'Potęga $' + tex(e2) + '$ dąży do 0', przed: W(po2), po: W(res), relacja: '=', reguła: 'granice-podstawowe',
                dlaczego: 'Gdy $' + v + '\\to ' + TGT(x.t) + '$, mamy $' + tex(e2) + '\\to 0$, więc zostaje $' + texR(x.L) + '$.' });
            fnResult(b, x, res, 2);
        },
    });

    const API = { sumToProduct, METHODS, RAT_METHODS, ROOT_METHODS, analyzeRoot, analyzeRootRat, analyzeRoot34, analyze, analyzeRat, frac, simplify, termsOver, TGT };
    const STEPS = g.MATM0_STEPS || (node ? require('./math-steps.js') : null);
    if (STEPS && typeof STEPS.registerLimitsMethods === 'function') STEPS.registerLimitsMethods(API);
    g.MATM0_METHODS_LIMITS = API;
    if (node) module.exports = API;
})();
