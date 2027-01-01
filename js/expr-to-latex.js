// @ts-check
(function () {
    'use strict';
    // Zapis pola kalkulatora / kroków / skanera → LaTeX (spec 5.9).
    // W edytorze Wzorów pełne wzory rysuje dziś MATM0_FTREE.toLatex (js/formula-tree.js);
    // MATM0_TEX obsługuje kroki (stepToLatex/treeToLatex), skaner, chemię, podgląd historii/A11y
    // oraz fallback dla urwanych wyrażeń poza drzewem (tailToLatex). Zwraca string albo null.
    const g = /** @type {any} */ (typeof window !== 'undefined' ? window : globalThis);
    /** @type {any} */ let S = g.MATM0_STEPS, L = g.MATM0_LIMITS, D = g.MATM0_CALC;
    if (typeof module !== 'undefined' && module.exports && !S) {
        S = require('./math-steps.js'); D = require('./math-calculus.js'); L = require('./math-limits.js');
    }

    // tg, ctg, arctg — zapis polskiej szkoły (nie tan, cot, arctan)
    // [EN] D2: każda funkcja z rejestru (js/math-fns.js) — znane komendy LaTeX-a, reszta szkolną nazwą (arcctg, cosec);
    //      wcześniej lista ręczna bez arcctg/sec/cosec i krok „arctg(x) + arcctg(x)” zostawał tekstem
    const FNS = g.MATM0_FNS || (typeof module !== 'undefined' && module.exports ? require('./math-fns.js') : { list: [] });
    /** @type {Record<string, string>} */
    const FN = { sin: '\\sin', cos: '\\cos', ln: '\\ln', log: '\\log', exp: '\\exp', asin: '\\arcsin', acos: '\\arccos', sinh: '\\sinh', cosh: '\\cosh', sec: '\\sec', sgn: '\\operatorname{sgn}', sign: '\\operatorname{sgn}' };
    FNS.list.forEach((/** @type {any} */ F) => { if (!FN[F.id]) FN[F.id] = '\\operatorname{' + F.show + '}'; });
    // [EN] wszystkie nazwy i aliasy z rejestru, najdłuższe najpierw (arcctg przed ctg) — do rozpoznawania słów-funkcji w krokach
    const FN_ALT = FNS.list.flatMap((/** @type {any} */ F) => F.names).concat(['arctan', 'sqrt', 'cbrt', 'abs', 'sign', 'sgn']).sort((/** @type {string} */ a, /** @type {string} */ b) => b.length - a.length).join('|');
    // [EN] Słowa poleceń z szablonów klawiatury Wzory („miejsca zerowe □”, „□ dla x=□”, „□ na bin”, „czy □ jest pierwsza”) —
    //      jedno źródło: nowy szablon na klawiaturze sam dostaje rysunek ze słowami tekstem (audyt #67). Nazwy funkcji i litery zmiennych zostają wzorem.
    /** @type {Set<string>|null} */ let CMD_WORDS = null;
    function cmdWords() {
        if (CMD_WORDS) return CMD_WORDS;
        const FK = g.MATM0_FKEYS || (typeof module !== 'undefined' && module.exports ? require('./formula-keys.js') : null);
        /** @type {Set<string>} */ const set = new Set();
        if (FK) Object.keys(FK.PAGES).forEach((id) => FK.PAGES[id].forEach((/** @type {any} */ k) => [k].concat(k.alts || []).forEach((/** @type {any} */ v) => {
            (String(v.tpl || '').match(/[a-ząćęłńóśźż]+/gi) || []).forEach((w) => set.add(w.toLowerCase()));
        })));
        // [EN] „po”, „druga” były w szablonach „pochodna □ po □” / „pochodna druga □” — klawisze wstawiają dziś d/d□ □ i d^2/dx^2 □,
        //      a ludzie dalej tak piszą; „dx” z szablonu d/dx □ to różniczka, nie słowo
        ['czynniki', 'rozwiń', 'oct', 'rzymskie', 'arabskie', 'gdy', 'przy', 'przez', 'punkcie', 'funkcji', 'wykres', 'wykresu', 'we', 'ze', 'po', 'druga'].forEach((w) => set.add(w));
        set.delete('dx');
        FN_ALT.split('|').concat(['lim', 'sum', 'avg', 'min', 'max', 'round', 'floor', 'ceil', 'mediana', 'odchylenie', 'wariancja', 'nwd', 'nww', 'sqrt', 'abs', 'det', 'tr', 'rank', 'inv'])
            .forEach((f) => set.delete(f.toLowerCase()));
        set.forEach((w) => { if (w.length === 1 && w !== 'w' && w !== 'i') set.delete(w); }); // x, n, e, k… to zmienne; „w”, „i” to spójniki
        return (CMD_WORDS = FK ? set : null);
    }
    const FN_WORD_RE = new RegExp('^(?:' + FN_ALT + ')$', 'i');
    /** Polecenie słowami + wzory („miejsca zerowe x”, „□ dla x=□”, „pole pod x od 0 do 1”): kawałki słów i matematyki.
     *  Jedno źródło dla rysunku (cmdMixed) i przystanków kursora (formula-model) — słowo to tekst, kursor staje tylko w matematyce.
     * @param {string} s @param {boolean} hasSlots @returns {{word: boolean, a: number, b: number}[] | null} */
    function cmdRuns(s, hasSlots) {
        const W = cmdWords();
        if (!W) return null;
        /** @type {{t: string, i: number}[]} */ const toks = [];
        const re = /\S+/g; let m;
        while ((m = re.exec(s))) toks.push({ t: m[0], i: m.index });
        const isCmd = (/** @type {string} */ t, /** @type {boolean} */ short) => /^[a-ząćęłńóśźż]+$/i.test(t) && W.has(t.toLowerCase()) && (short || t.length > 1);
        const hasTrigger = toks.some((k) => isCmd(k.t, false) && !AUX_CMD_WORDS.has(k.t.toLowerCase()));
        const hasAuxWithMath = toks.some((k) => isCmd(k.t, false)) && (/[=□^√∫Σ]/.test(s) || hasSlots);
        if (!hasTrigger && !hasAuxWithMath) return null;
        /** @type {{word: boolean, a: number, b: number}[]} */ const runs = [];
        for (const k of toks) {
            const w = isCmd(k.t, true), last = runs[runs.length - 1];
            if (last && last.word === w) last.b = k.i + k.t.length; else runs.push({ word: w, a: k.i, b: k.i + k.t.length });
        }
        return runs;
    }
    // [EN] Spójniki i przyimki same w sobie nie czynią zdania wzorem (np. „pogoda na jutro”, „od 8:00 do 16:30”);
    //      chronią przed trybem rysunku MathLive bez blokowania komend („255 na bin”, „x^2+1 dla x=3”).
    const AUX_CMD_WORDS = new Set(['na', 'do', 'od', 'po', 'dla', 'w', 'we', 'i', 'z', 'ze', 'czy', 'jest', 'funkcji', 'punkcie', 'przez', 'przy', 'gdy', 'wykresu']);
    /** @type {Record<string, string>} */
    const PL_FOLD = { 'ą': 'a', 'ć': 'c', 'ę': 'e', 'ł': 'l', 'ń': 'n', 'ó': 'o', 'ś': 's', 'ź': 'z', 'ż': 'z' };
    const fold = (/** @type {string} */ s) => String(s || '').toLowerCase().replace(/[ąćęłńóśźż]/g, (c) => PL_FOLD[c] || c);
    const NL_NON_MATH_RE = /\d{1,2}:\d{2}|(?:^|[^a-z])(?:pogoda|prognoza|weather|forecast|temperatura|odczuwalna|dojazd|trasa|jutro|pojutrze|wczoraj|dzis|dzisiaj|czas|godzina|akcje|gielda|kurs|dni|godzin|minut|tygodni|miesiecy|lat|brutto|netto|vat|pit|pensja|rabat|rabatu|napiwek|przelicz|zamien|podziel|srednia|mediana)(?![a-z])/;
    // siła wiązania: wyższa = mocniej; nawias, gdy dziecko wiąże słabiej niż wymaga rodzic
    const PREC = { add: 1, sub: 1, neg: 2, mul: 3, div: 4, pow: 5, lim: 2 };
    const prec = (/** @type {any} */ n) => PREC[/** @type {'add'} */ (n.k)] || 9;
    const big = (/** @type {string} */ s) => '\\left(' + s + '\\right)';

    /** @param {{n: bigint, d: bigint}} r @param {boolean} [dec] */
    function num(r, dec) {
        if (r.d === 1n) return String(r.n);
        if (dec) { // ułamek dziesiętny wpisany przez użytkownika: 2,5 zostaje 2,5
            const x = Number(r.n) / Number(r.d);
            return String(x).replace('.', '{,}');
        }
        return '\\frac{' + r.n + '}{' + r.d + '}';
    }

    // Wydanie 2 ekranika: liście (liczba, litera, stała, □) owinięte \htmlData{at=s-e}{…} — zakres w tekście pola.
    // AT = przeliczenie pozycji w src (po podstawieniu □) na pozycję w polu; null = bez owijek (kroki, testy, dotychczasowe wywołania).
    /** @type {((p: number) => number) | null} */ let AT = null;
    /** @type {Set<string> | null} */ let SLOT_NUMS = null; // [EN] liczby zastępcze pustych □ w bieżącym rysunku (nie są „gołą liczbą”)
    /** @type {number[]} */ let GHOST = []; // [EN] numery okienek □ rysowanych jako duch (miejsce na następny znak po operatorze), opts.ghost
    let KEEP_PAREN = false; // [EN] exprToLatex: zachowuj jawne nawiasy użytkownika (kroki: tylko wymuszone siłą wiązania)
    /** @param {any} n @param {string} s */
    const leaf = (n, s) => AT && n.at ? '\\htmlData{at=' + AT(n.at[0]) + '-' + AT(n.at[1]) + '}{' + s + '}' : s;
    // zdejmuje owijki at (dopasowanie klamer) — reguły odstępów w mnożeniu patrzą na sam zapis
    const bare = (/** @type {string} */ t) => {
        let out = t, i;
        while ((i = out.indexOf('\\htmlData{at=')) >= 0) {
            const open = out.indexOf('}{', i) + 1; let d = 0, j = open;
            for (; j < out.length; j++) { if (out[j] === '{') d++; else if (out[j] === '}' && --d === 0) break; }
            out = out.slice(0, i) + out.slice(open + 1, j) + out.slice(j + 1);
        }
        return out;
    };

    // zakres całego kawałka (ułamek, potęga, indeks dolny, pierwiastek, funkcja, moduł, nawias) — kursor za ułamkiem ≠ kursor w mianowniku
    const GROUP = { div: 1, pow: 1, idx: 1, sqrt: 1, abs: 1, fn: 1, neg: 1 };
    /** @param {any} n @param {boolean} [skipPp] @returns {number[]|null} */
    function span(n, skipPp) {
        if (!n || typeof n !== 'object' || !n.k) return null;
        let a = Infinity, b = -Infinity;
        for (const r of [n.at, skipPp ? null : n.pp, n.ps, span(n.a), span(n.b)]) if (r) { a = Math.min(a, r[0]); b = Math.max(b, r[1]); }
        return a <= b ? [a, b] : null;
    }
    /** @param {any} n @param {string} s @param {boolean} [skipPp] */
    function group(n, s, skipPp) {
        if (!AT || !(GROUP[/** @type {'div'} */ (n.k)] || (!skipPp && n.pp))) return s;
        const r = span(n, skipPp);
        if (!r) return s;
        // potęga/ułamek/indeks bez nawiasu wokół wykładnika/mianownika/indeksu (n^3, 1/2, a_n, (1)/(x^2)): koniec kontenera == koniec dziecka →
        // oznacz exit=1, żeby kursor miał oba przystanki: mały w środku i wysoki za całym klockiem
        const er = (n.k === 'pow' || n.k === 'div' || n.k === 'idx') && (skipPp || !n.pp) && !(n.b && n.b.pp) ? span(n.b) : null;
        const exit = er && er[1] === r[1] ? ',exit=1' : '';
        return '\\htmlData{at=' + AT(r[0]) + '-' + AT(r[1]) + exit + '}{' + s + '}';
    }
    /** Wnętrze gałęzi (kontenera) dla podświetlenia aktywnego klocka (styl MathField).
     * @param {any} n @param {boolean} [fromFnArg] @returns {[number, number] | null} */
    function branchIn(n, fromFnArg) {
        if (!AT || !n) return null;
        if (fromFnArg) {
            if (n.pp && n.pp[1] - n.pp[0] >= 2) return [n.pp[0] + 1, n.pp[1] - 1];
            return /** @type {[number, number] | null} */ (span(n));
        }
        if (n.paren && n.pps && n.pps.length) {
            const pr = n.pps[n.pps.length - 1];
            if (pr && pr[1] - pr[0] >= 2) return [pr[0] + 1, pr[1] - 1];
        }
        return /** @type {[number, number] | null} */ (span(n));
    }
    /** Owijka aktywnego kontenera (data-scope) wokół gałęzi z liśćmi data-at.
     * @param {string} kind @param {[number, number] | number[] | null} r @param {string} s */
    function scopeWrap(kind, r, s) {
        if (!AT || !r || r[1] < r[0] || s.indexOf('at=') < 0) return s;
        return '\\htmlData{at=' + AT(r[0]) + '-' + AT(r[1]) + ',scope=' + kind + '}{' + s + '}';
    }
    /**
     * Otacza węzeł nawiasami i zakresami data-at: w krokach tylko wymuszone siłą wiązania (minParen),
     * a w polu kalkulatora (KEEP_PAREN) też jawne nawiasy użytkownika (po zdjęciu peel warstw szablonu).
     * @param {any} n @param {string} s @param {number} [peel] @param {number} [minParen] @param {boolean} [keepOuterGroup]
     */
    function wrap(n, s, peel = 0, minParen = 0, keepOuterGroup = false) {
        const total = n.parens || (n.paren ? 1 : 0);
        const count = KEEP_PAREN ? Math.max(minParen, total - peel) : minParen;
        if (!count) {
            if (peel && !keepOuterGroup) return GROUP[/** @type {'div'} */ (n.k)] ? mark(n, group(n, s, true)) : mark(n, s);
            // [EN] Gdy gałąź ułamka (np. mianownik (sqrt(...))) otacza własny klocek GROUP (sqrt/pow/abs/fn/div/idx),
            //      zachowujemy OBA zakresy: wewnętrzny atom (sqrt: 5-19) i zewnętrzny nawias gałęzi (4-20) —
            //      dzięki temu kursor ma osobny przystanek po wyjściu z √, nadal w mianowniku.
            if (peel && keepOuterGroup && GROUP[/** @type {'div'} */ (n.k)] && n.pp) {
                return mark(n, group(n, group(n, s, true)));
            }
            return mark(n, group(n, s));
        }
        // [EN] kolor (mark) w środku nawiasu, nie na nim; węzeł-grupa (abs, div, sqrt…) zachowuje własny data-at wewnątrz nawiasów
        let out = mark(n, GROUP[/** @type {'div'} */ (n.k)] ? group(n, s, true) : s);
        const pps = n.pps && n.pps.length ? n.pps.slice(0, Math.max(0, n.pps.length - peel)) : null;
        if (pps && pps.length >= count) {
            for (let i = 0; i < count; i++) {
                const r = pps[i];
                const bodyIn = AT && r[1] - r[0] >= 2 ? scopeWrap('paren', [r[0] + 1, r[1] - 1], out) : out;
                out = AT ? '\\htmlData{at=' + AT(r[0]) + '-' + AT(r[1]) + '}{' + big(bodyIn) + '}' : big(out);
            }
            return peel && keepOuterGroup ? group(n, out) : out;
        }
        for (let i = 0; i < count; i++) out = big(out);
        return group(n, out);
    }
    // dziecko z 1 zdjętą warstwą nawiasów szablonu (ułamek, wykładnik, pierwiastek, indeks); dodatkowe nawiasy użytkownika zostają
    /** @param {any} n @param {boolean} [keepOuterGroup] @returns {string} */
    function peeled(n, keepOuterGroup = false) { return wrap(n, inner(n), 1, 0, keepOuterGroup); }
    // dziecko po fnArg (nawias funkcji/abs już zdjęty w parserze) — bez pułapek data-at, z zachowaniem dodatkowych nawiasów
    /** @param {any} n @returns {string} */
    function unwrapped(n) {
        const total = n.parens || (n.paren ? 1 : 0);
        return KEEP_PAREN && total > 0 ? wrap(n, inner(n), 0, 0, false) : GROUP[/** @type {'div'} */ (n.k)] ? mark(n, group(n, inner(n), true)) : mark(n, inner(n));
    }
    // [EN] szablon ułamka po ×/:/÷ z klawisza □/□ albo 1/□: ((□)/(□)) i (1/(□)) mają zewnętrzny nawias tylko dla parsera, nie do rysowania
    const tplFrac = (/** @type {any} */ n) => n.k === 'div' && !n.colon && !!n.b.paren && (!!n.a.paren || (n.a.k === 'num' && n.a.v.n === 1n && n.a.v.d === 1n && !n.a.dec));

    /** @param {any} n @param {number} [need] najmniejsza siła wiązania bez nawiasu @param {number} [peel] */
    function tex(n, need = 0, peel = 0) {
        return wrap(n, inner(n), peel, prec(n) < need ? 1 : 0, peel > 0);
    }

    /** @param {any} n @returns {string} */
    function node(n) { return wrap(n, inner(n), 0, 0, false); }
    // kroki natywne: węzły wskazane ścieżkami (zmiana.gdzie, regułaGdzie) owinięte tak jak znaczniki ⦃⦄ i ⟦⟧ starych kroków
    /** @type {Map<any, string>|null} */ let MARK = null;
    /** @param {any} n @param {string} s */
    const mark = (n, s) => MARK && MARK.has(n) ? '\\htmlData{' + MARK.get(n) + '}{' + s + '}' : s;

    /** @param {any} n @returns {string} */
    function inner(n) {
        switch (n.k) {
            case 'num': return leaf(n, num(n.v, n.dec));
            case 'var': return leaf(n, n.v);
            case 'const': return leaf(n, n.v === 'pi' ? '\\pi' : n.v === 'inf' ? '\\infty' : n.v === 'dne' ? '\\text{nie istnieje}' : 'e');
            // a + (−b), a − (−b): minus po plusie/minusie zawsze w nawiasie, jak na kartce
            case 'add': return tex(n.a, 1) + '+' + (n.b.k === 'neg' ? tex(n.b, 9) : tex(n.b, 1));
            case 'sub': return tex(n.a, 1) + '-' + (n.b.k === 'neg' ? tex(n.b, 9) : tex(n.b, 2));
            // −2(…)/(…): minus należy do liczby w liczniku — rysujemy go w liczniku, nie przed kreską (zrzut Mateusza 2026-12-02);
            // −(…)/(…) („Wyłączam minus przed ułamek”) zostaje przed ułamkiem
            case 'neg': return n.a.k === 'div' && !n.a.paren && !n.a.colon && n.a.a.k === 'mul' && !n.a.a.paren && n.a.a.a.k === 'num'
                ? '\\frac{-' + peeled(n.a.a, true) + '}{' + peeled(n.a.b, true) + '}' : '-' + tex(n.a, 3);
            case 'mul': {
                const a = tex(n.a, 3, tplFrac(n.a) ? 1 : 0), b = tex(n.b, 3, tplFrac(n.b) ? 1 : 0), a0 = AT ? bare(a) : a, b0 = AT ? bare(b) : b;
                // 2n, n√x — bez kropki; liczba po czymś (n·2), dwie liczby oraz osłonięty ułamek 6((1)/(2)) → 6·½ (nie „6½”) — z kropką
                const needDot = !n.implicit || /^\d/.test(b0) || tplFrac(n.b);
                return !needDot ? a + (/[a-zA-Z]$/.test(a0) && /^[a-zA-Z]/.test(b0) ? ' ' : '') + b : a + '\\cdot ' + b;
            }
            // a : b — znak dzielenia jak w zeszycie (3/5 : 9/10 to dwa ułamki, nie piętrowy ułamek)
            // a/b · (c)/d — dwa ułamki obok siebie (mnożenie przez sprzężenie), nie piętrowy ((a/b) · c)/d; wartość ta sama
            case 'div': if (!n.colon && n.a.k === 'mul' && !n.a.paren && !n.a.implicit && n.a.b.paren && n.a.a.k === 'div' && !n.a.a.colon) {
                // [EN] a/b · (c)/d — drugi ułamek nie jest węzłem drzewa; zakres [początek c, koniec d] jak przystanki w formula-model
                const fr = '\\frac{' + scopeWrap('numer', branchIn(n.a.b), peeled(n.a.b, true)) + '}{' + scopeWrap('denom', branchIn(n.b), peeled(n.b, true)) + '}';
                const c0 = AT ? span(n.a.b) : null, d0 = AT ? span(n.b) : null;
                return tex(n.a.a, 3) + '\\cdot ' + (AT && c0 && d0 ? '\\htmlData{at=' + AT(c0[0]) + '-' + AT(d0[1]) + '}{' + fr + '}' : fr);
            }
                return n.colon ? tex(n.a, 3, tplFrac(n.a) ? 1 : 0) + '{:}' + tex(n.b, 3, tplFrac(n.b) ? 1 : 0) : '\\frac{' + scopeWrap('numer', branchIn(n.a), peeled(n.a, true)) + '}{' + scopeWrap('denom', branchIn(n.b), peeled(n.b, true)) + '}';
            case 'sqrt': return '\\sqrt{' + scopeWrap('rad', branchIn(n.a), peeled(n.a)) + '}';
            case 'abs': {
                const absIn = n.ps && n.ps[1] - n.ps[0] >= 2 && (!n.a.pp || n.ps[1] > n.a.pp[1]) ? [n.ps[0] + 1, n.ps[1] - 1] : branchIn(n.a, true);
                return '\\left|' + scopeWrap('abs', absIn, unwrapped(n.a)) + '\\right|';
            }
            case 'idx': return tex(n.a, 6) + '_{' + scopeWrap('sub', branchIn(n.b), n.b.paren ? peeled(n.b) : node(n.b)) + '}';
            case 'fact': return (n.a.k === 'num' || n.a.k === 'var' ? node(n.a) : tex(n.a, 10)) + '!';
            case 'pow': {
                const e = n.b;
                // ∛u, ∜u (parser: u^(1/n)) — rysujemy jako pierwiastek, jak na kartce
                if (e.k === 'num' && e.v.n === 1n && e.v.d > 1n && e.v.d <= 9n && !e.dec)
                    return e.v.d === 2n ? '\\sqrt{' + scopeWrap('rad', branchIn(n.a), peeled(n.a)) + '}' : '\\sqrt[' + e.v.d + ']{' + scopeWrap('rad', branchIn(n.a), peeled(n.a)) + '}';
                // (a)^(1/(n)) z klawisza ⁿ√□ — rysujemy jako pierwiastek n-tego stopnia; !e.a.paren odróżnia od 2^((1)/(2))
                if (e.k === 'div' && e.a.k === 'num' && e.a.v.n === 1n && e.a.v.d === 1n && !e.a.dec && !e.a.paren && e.b.paren && (e.b.k === 'num' || e.b.k === 'var'))
                    return '\\sqrt[' + scopeWrap('deg', branchIn(e.b), peeled(e.b)) + ']{' + scopeWrap('rad', branchIn(n.a), peeled(n.a)) + '}';
                // sin²(x) — potęga przy nazwie; (sin(x))′ z jawnym nawiasem — potęga za nawiasem
                const fnSup = n.a.k === 'fn' && !n.a.paren;
                const expTex = scopeWrap('sup', branchIn(e), e.paren ? peeled(e) : node(e));
                const base = fnSup ? fnTex(n.a, '^{' + expTex + '}') : n.a.k === 'fn' ? tex(n.a, 10) : tex(n.a, 6);
                return fnSup ? base : base + '^{' + expTex + '}';
            }
            case 'fn': return fnTex(n, '');
            case 'lim': return '\\lim_{' + n.v + '\\to ' + limTarget(n) + '}' + tex(n.a, 2); // węzeł tylko z modelu kroków
            default: throw new Error('nieznany węzeł ' + n.k);
        }
    }
    /** @param {any} n */
    function logBaseFormat(n) {
        if (n.baseSrc != null) {
            const src = String(n.baseSrc);
            const frac = /^(\d+)\/(\d+)$/.exec(src);
            if (frac) return { src: src, tex: '\\frac{' + frac[1] + '}{' + frac[2] + '}' };
            if (/^\d+[.,]\d+$/.test(src)) return { src: src, tex: src.replace(/[.,]/g, '{,}') };
            return { src: src, tex: src };
        }
        if (typeof n.base !== 'object') {
            const raw = String(n.base);
            return { src: raw, tex: raw };
        }
        const b = n.base;
        if (b.d === 1n) {
            const s = String(b.n);
            return { src: s, tex: s };
        }
        return { src: b.n + '/' + b.d, tex: '\\frac{' + b.n + '}{' + b.d + '}' };
    }
    /** krok mówi wprost „cos(1 rad)” (liczby zespolone, js/math-complex.js): kąt w radianach, więc bez bladego „°” */
    let RADIANS = false;
    const ANGLE_FN = new Set(['sin', 'cos', 'tg', 'tan', 'ctg', 'cot', 'sec', 'csc', 'cosec']);
    /** poddrzewo z samych liczb (bez zmiennych, π, e i funkcji) @param {any} a @returns {boolean} */
    const onlyNums = (a) => !!a && ((a.k === 'num' && !(SLOT_NUMS && a.v && SLOT_NUMS.has(String(a.v.n)))) || (a.k !== 'var' && a.k !== 'const' && a.k !== 'fn' && a.a != null && onlyNums(a.a) && (a.b == null || onlyNums(a.b))));
    /** sin x, sin²(x), log₂(8n+1) @param {any} n @param {string} sup */
    function fnTex(n, sup) {
        let name;
        if (n.f === 'logb') {
            // [EN] podstawa logarytmu to liść z własnym zakresem w polu (koniec tokenu „log_35” / „log_(1/2)”), żeby kursor i stuknięcie trafiały w nią
            const bf = logBaseFormat(n);
            const baseEnd = n.ps ? n.ps[1] - (n.baseParen ? 1 : 0) : null;
            const baseR = baseEnd != null ? [baseEnd - bf.src.length, baseEnd] : null;
            const baseLeaf = AT && baseR ? '\\htmlData{at=' + AT(baseR[0]) + '-' + AT(baseR[1]) + ',scope=base}{' + bf.tex + '}' : bf.tex;
            name = '\\log_{' + baseLeaf + '}';
        } else {
            name = FN[/** @type {'sin'} */ (n.f)] || '\\operatorname{' + n.f + '}';
        }
        const a = n.a, simple = a.k === 'var' || a.k === 'num' || a.k === 'const';
        const argIn = branchIn(a, true);
        // [EN] goła liczba w sin/cos/tg… to stopnie (silnik: bez π, rad i liter) — blady „°” mówi to tam, gdzie się pisze (audyt #81)
        const deg = !RADIANS && ANGLE_FN.has(n.f) && onlyNums(a) ? '\\htmlClass{calc-ghost-deg}{{}^{\\circ}}' : '';
        return name + sup + (simple && !a.paren ? ' ' + scopeWrap('arg', argIn, node(a)) + deg : big(scopeWrap('arg', argIn, unwrapped(a)) + deg));
    }

    /** @param {any} t cel granicy z math-limits */
    /** cel węzła lim z modelu: ±∞, liczba jak w zadaniu (0,5) albo ułamek wymierny {n, d} @param {any} n */
    function limTarget(n) {
        const t = n.t;
        if (!t || typeof t !== 'object') return target({ at: t });
        if (n.src && !/\//.test(n.src)) return target({ at: 0, src: n.src, side: n.side });
        const a = t.n < 0n ? -t.n : t.n, sd = n.side > 0 ? '^{+}' : n.side < 0 ? '^{-}' : '';
        return (t.n < 0n ? '-' : '') + (t.d === 1n ? String(a) + sd : sd ? '\\left(\\frac{' + a + '}{' + t.d + '}\\right)' + sd : '\\frac{' + a + '}{' + t.d + '}');
    }
    function target(t) {
        if (t.at === 'inf') return '\\infty';
        if (t.at === '-inf') return '-\\infty';
        return String(t.src != null ? t.src : t.at).replace('.', '{,}') + (t.side > 0 ? '^{+}' : t.side < 0 ? '^{-}' : '');
    }
    // base = gdzie src zaczyna się w całym zapisie (null = nie wiadomo → bez zakresów)
    /** @param {any} n @param {number} base */
    const shiftAt = (n, base) => { if (!n || typeof n !== 'object') return n;
        for (const key of ['at', 'pp', 'ps']) if (n[key]) n[key] = [n[key][0] + base, n[key][1] + base];
        if (n.pps) n.pps = n.pps.map((/** @type {number[]} */ r) => [r[0] + base, r[1] + base]);
        shiftAt(n.a, base); shiftAt(n.b, base); return n; };
    const parseAt = (/** @type {string} */ src, /** @type {number|null} */ base) =>
        AT && base != null ? shiftAt(S._core.parsePos(src), base) : S._core.parse(src);
    const body = (/** @type {string} */ src, /** @type {number|null} */ base = null) => node(parseAt(src, base));
    // ciało granicy/całki: suma bez nawiasu czytałaby się jak „(lim A) − B”
    const whole = (/** @type {string} */ src, /** @type {number|null} */ base = null) => tex(parseAt(src, base), 3);
    // coś więcej niż prosta arytmetyka: dopiero wtedy rysunek coś daje
    const shaped = (/** @type {any} */ n) => !!n && typeof n === 'object' &&
        (['div', 'pow', 'idx', 'sqrt', 'abs', 'fn'].indexOf(n.k) >= 0 || shaped(n.a) || shaped(n.b));
    /** @type {Record<string, string>} */
    // [EN] „=” w równaniu ma kolor wariantu spod przytrzymania „=” (--eq-rel), żeby odróżniał się od „=” liczącego
    const REL_TEX = { '=': '\\mathrel{\\htmlClass{calc-eqrel}{=}}', '<=': '\\le ', '>=': '\\ge ', '≤': '\\le ', '≥': '\\ge ', '<': '<', '>': '>', '≠': '\\ne ' };
    /** Szuka pojedynczego znaku relacji na poziomie 0 nawiasów — jedno źródło dla rysunku i formula-model. @param {string} s */
    /** „ mod ” poza nawiasami, z niepustymi stronami @param {string} s @returns {{idx: number, len: number}|null} */
    function topMod(s) {
        let d = 0;
        for (let i = 0; i < s.length; i++) {
            if (s[i] === '(') d++;
            else if (s[i] === ')') d--;
            else if (!d && /^\s+mod\s+/.test(s.slice(i)) && s.slice(0, i).trim()) {
                const len = /^\s+mod\s+/.exec(s.slice(i))[0].length;
                return s.slice(i + len).trim() ? { idx: i, len } : null;
            }
        }
        return null;
    }
    function splitRel(s) {
        let d = 0, hit = null;
        for (let i = 0; i < s.length; i++) {
            const c = s[i];
            if (c === '(') d++;
            else if (c === ')') d--;
            else if (d === 0) {
                const two = s.slice(i, i + 2);
                if (two === '<=' || two === '>=') {
                    if (hit) return null;
                    hit = { idx: i, len: 2, op: two }; i++;
                } else if (c === '=' || c === '<' || c === '>' || c === '≤' || c === '≥' || c === '≠') {
                    if (hit) return null;
                    hit = { idx: i, len: 1, op: c };
                }
            }
        }
        return hit;
    }

    /** @param {string} raw zapis z pola @param {number} [activeSlotIdx] indeks 0-based aktywnego □
     * @param {{at?: boolean}} [opts] at: liście z zakresem w polu (\\htmlData{at=s-e}) @returns {string|null} */
    // [EN] ułamek okresowy 0,1(6): okres w nawiasie to nie mnożenie (było 0,1·6); liczba podmieniona na znacznik i z powrotem
    const PERIODIC = /(\d+)[.,](\d*)\((\d+)\)/g, PER_BASE = 876543210;
    /** @param {string} src @param {(s: string) => (string|null)} fn @returns {string|null} */
    function withPeriodic(src, fn) {
        /** @type {string[]} */ const per = [];
        const s = String(src).replace(PERIODIC, (_m, i, a, p) => { per.push(i + '{,}' + a + '(' + p + ')'); return String(PER_BASE + per.length - 1); });
        if (!per.length) return fn(s);
        const sign = /^\s*[−-]\s*/.exec(s), bare = s.replace(/^\s*[−-]\s*/, '').trim();
        if (per.length === 1 && bare === String(PER_BASE)) return (sign ? '-' : '') + per[0]; // [EN] sama liczba okresowa też ma wzór
        let out = fn(s);
        if (out) per.forEach((t, k) => { out = /** @type {string} */ (out).split(String(PER_BASE + k)).join(t); });
        return out;
    }
    function exprToLatex(raw, activeSlotIdx, opts) {
        const at = !!(opts && opts.at);
        // reakcja chemiczna (js/chem-parse.js): w polu rysunek z mapą pozycji (kursor w środku), gdzie indziej mhchem
        const ce = raw && g.MATM0_CHEM ? (at ? g.MATM0_CHEM.drawLatex(raw) : g.MATM0_CHEM.drawCe(raw)) : null;
        if (ce) return at ? ce : '\\ce{' + ce + '}';
        AT = null;
        GHOST = opts && opts.ghost != null ? [].concat(opts.ghost) : [];
        KEEP_PAREN = true;
        try { return raw && !at ? withPeriodic(raw, (s) => toLatex(s, activeSlotIdx, at)) : toLatex(raw, activeSlotIdx, at); } finally { AT = null; GHOST = []; KEEP_PAREN = false; SLOT_NUMS = null; }
    }
    /**
     * Urwany zapis w trakcie pisania (2026-12-09): rysunek po dokończeniu — rachunek też domyka nawiasy.
     * Okienko-duch □ za operatorem, otwartym nawiasem albo samą nazwą funkcji (cos → cos(□)), na końcu brakujące
     * domknięcia. Tylko gdy zapis z liczbą w miejscu ducha też ma rysunek (2*( zostaje tekstem, 1/( już nie).
     * ghostClose: data-at „nawias–dopisane domknięcie” — pole przygasza te domknięcia (rysunek nie udaje niewpisanego „)”).
     * @param {string} raw @param {number} [activeSlotIdx] @returns {{latex: string, ghostClose: string[]}|null}
     */
    function tailToLatex(raw, activeSlotIdx) {
        const src = String(raw || ''), filled = fillHoles(src);
        const full = tailBasic(filled) || structTail(filled) || rowsTail(filled) || (filled !== src ? filled : null);
        return full ? drawCompleted(src, full, activeSlotIdx) : null;
    }
    /**
     * Dziura w środku zapisu (⌫ skasował wyraz między działaniami): x+=3 → x+□=3, sin() → sin(□), C(5; ) → C(5; □), =3 → □=3.
     * Duch tam, gdzie po działaniu, relacji, „(” albo „;” stoi coś, co nie zaczyna wyrazu. Minus/plus mogą być znakiem liczby
     * (x=−3, x=+3), więc same dziury nie robią — poza plusem po plusie/minusie (x++z); <=, >= to jedna relacja. Koniec zapisu dokańcza tailBasic (tam też domknięcia).
     * @param {string} src @returns {string}
     */
    /** Parsuje literał macierzy `[[a, b], [c, d]]` lub rozszerzonej `[[a, b | c], [d, e | f]]` na LaTeX.
     * @param {string} raw @param {(cell: string) => string | null} renderCell @returns {string | null} */
    function matrixToLatex(raw, renderCell) {
        if (!raw || raw.length < 4 || raw[0] !== '[' || raw[raw.length - 1] !== ']') return null;
        const inner = raw.slice(1, -1).trim();
        if (!inner.startsWith('[')) return null;
        /** @param {string} s @param {string} sep @returns {string[]} */
        const splitLv = (s, sep) => {
            /** @type {string[]} */ const out = [];
            let d = 0, st = 0;
            for (let k = 0; k < s.length; k++) {
                const ch = s[k];
                if (ch === '(' || ch === '[' || ch === '{') d++;
                else if (ch === ')' || ch === ']' || ch === '}') d--;
                else if (ch === sep && d === 0) { out.push(s.slice(st, k)); st = k + 1; }
            }
            out.push(s.slice(st));
            return out;
        };
        const rowStrs = splitLv(inner, ',').map((r) => r.trim()).filter(Boolean);
        if (!rowStrs.length || !rowStrs.every((r) => r.startsWith('[') && r.endsWith(']'))) return null;
        let leftCols = -1, rightCols = 0, augmented = false;
        /** @type {string[]} */ const texRows = [];
        for (const rs of rowStrs) {
            const ri = rs.slice(1, -1);
            const sides = splitLv(ri, '|');
            if (sides.length > 2) return null;
            if (sides.length === 2) augmented = true;
            const lCells = splitLv(sides[0], ',').map((c) => c.trim());
            const rCells = sides.length === 2 ? splitLv(sides[1], ',').map((c) => c.trim()) : [];
            if (leftCols < 0) { leftCols = lCells.length; rightCols = rCells.length; }
            const rendered = lCells.concat(rCells).map((c) => (c === '' ? '\\square' : renderCell(c)));
            if (rendered.some((x) => x == null)) return null;
            texRows.push(rendered.join('&'));
        }
        if (augmented) {
            const spec = 'c'.repeat(Math.max(1, leftCols)) + '|' + 'c'.repeat(Math.max(1, rightCols));
            return '\\left(\\begin{array}{' + spec + '}' + texRows.join('\\\\') + '\\end{array}\\right)';
        }
        return '\\begin{pmatrix}' + texRows.join('\\\\') + '\\end{pmatrix}';
    }

    function fillHoles(src) {
        return src.replace(/(^|[+\-−*×·/÷:^=<>≤≥≠(\[;,])(\s*)(?=[*×·/÷:^=<>≤≥≠)\];,+])/g, (m, op, sp, off) => {
            const next = src[off + m.length];
            if ((op === '<' || op === '>') && next === '=') return m;
            if (next === '+' && '+-−'.indexOf(op) < 0) return m; // [EN] x=+3 to znak liczby; x++z (skasowane y) to dziura
            if (op === ',' && src.indexOf('[[') < 0) return m; // [EN] przecinek poza macierzą to ułamek dziesiętny
            return op + sp + '□';
        });
    }
    /**
     * Jeden rysunek dla każdego dokończenia (2026-12-12): sposoby dokończenia (tailBasic, structTail, rowsTail) zwracają tylko tekst,
     * a tu z porównania pole ↔ dokończenie wychodzą dopisane znaki: □ = duch, domknięcie = przygaszone (ghostClose), numery okienek.
     * Pozycje (data-at) zostają pozycjami w polu: znak dopisany PRZED prawdziwym tekstem (duch w wierszu wyżej) nie przesuwa tego,
     * co za nim — kursor i FormulaFlow trafiają w dalsze wiersze. Dopiski na końcu nic nie przesuwają (wpisanie ducha = ten sam rysunek).
     * @param {string} src zapis w polu @param {string} full src z dopisanymi znakami (same wstawki) @param {number} [activeSlotIdx]
     */
    function drawCompleted(src, full, activeSlotIdx) {
        /** @type {boolean[]} */ const added = [];
        let i = 0;
        for (let j = 0; j < full.length; j++) { const real = i < src.length && full[j] === src[i]; if (real) i++; added.push(!real); }
        if (i < src.length) return null; // [EN] dokończenie musi zawierać cały zapis pola w tej samej kolejności
        const lastReal = added.lastIndexOf(false);
        const map = (/** @type {number} */ p) => { let c = 0; for (let q = 0; q < p && q < lastReal; q++) if (added[q]) c++; return p - c; };
        /** @type {number[]} */ const ghosts = [];
        let n = 0, realN = 0, slot = activeSlotIdx;
        /** @type {number[]} */ const open = []; /** @type {string[]} */ const ghostClose = [];
        for (let j = 0; j < full.length; j++) {
            const ch = full[j];
            if (ch === '□') {
                if (added[j]) ghosts.push(n);
                else if (realN++ === activeSlotIdx) slot = n; // [EN] okienka za duchem mają w rysunku większy numer
                n++;
            }
            if ('([{'.indexOf(ch) >= 0 || (ch === '|' && full[open[open.length - 1]] !== '|')) open.push(j);
            else if (')]}|'.indexOf(ch) >= 0) { const o = open.pop(); if (added[j] && o != null) ghostClose.push(map(o) + '-' + map(j + 1)); }
        }
        let latex = exprToLatex(full, slot, { at: true, ghost: ghosts });
        if (latex && added.some((a, q) => a && q < lastReal))
            latex = latex.replace(/at=(\d+)-(\d+)/g, (_m, a, b) => { const a2 = map(+a), b2 = map(+b); return 'at=' + a2 + '-' + Math.max(b2, a2 + 1); });
        return latex ? { latex: latex, ghostClose: ghostClose } : null;
    }
    // [EN] urwana konstrukcja z klawiatury (⌫ w połowie granicy, sumy, całki, C/V): zapis to początek szablonu — reszta szablonu
    //      dopisana na końcu, okienka jako duchy. V = zmienna, której nie da się narysować pustej — bez niej (lim , Σ() zostaje tekst.
    const STRUCTS = [['lim ', 'V', '→', '□', ' ', '□'], ['Σ(', 'V', '=', '□', '..', '□', ') ', '□'], ['całka ', '□', ' od ', '□', ' do ', '□'],
        ['C(', '□', '; ', '□', ')'], ['V(', '□', '; ', '□', ')'], ['∫(', '□', ')']];
    /** @param {string} src @returns {string|null} */
    function structTail(src) {
        for (const T of STRUCTS) {
            let pos = 0, i = 0, rest = null;
            for (; i < T.length && rest == null; i++) {
                const t = T[i];
                if (t !== 'V' && t !== '□') { // [EN] stały kawałek: zgodny do końca albo zapis kończy się w jego środku
                    const n = Math.min(t.length, src.length - pos);
                    if (src.slice(pos, pos + n) !== t.slice(0, n) || (i === 0 && n < t.length)) break; // [EN] początek (lim , C() wpisany cały — „c” to nie całka
                    pos += n;
                    if (n < t.length) rest = t.slice(n);
                    continue;
                }
                const L = T[i + 1];
                let end = L ? src.indexOf(L, pos) : -1, k = 0;
                if (L && end < 0) for (k = L.length - 1; k > 0 && !src.endsWith(L.slice(0, k)); k--);
                if (end < 0) end = src.length - k;
                const body = src.slice(pos, end);
                if (t === 'V' && !/^[a-z]$/i.test(body)) break;
                if (!L) { if (!body) { rest = '□'; i++; } break; } // [EN] ostatnie okienko: puste = duch; z treścią to zwykły urwany zapis (tailBasic)
                pos = end;
                if (pos === src.length) rest = body ? '' : '□'; // [EN] zapis kończy się w okienku: z treścią zostaje, puste = duch
            }
            if (rest == null || T.slice(i).indexOf('V') >= 0) continue;
            // [EN] zapis urwany w okienku z treścią, która sama się nie rysuje (x→-): duch też w tym okienku (x→−□)
            for (const suffix of [rest + T.slice(i).join(''), rest === '' ? '□' + T.slice(i).join('') : null])
                if (suffix != null && exprToLatex(src + suffix, -1, { at: true })) return src + suffix;
        }
        return null;
    }
    /**
     * Wiersze klamry (etap klamry): każdy urwany wiersz dokończony osobno (25−x= → 25−x=□, pusty wiersz → □, sin( → sin(□)),
     * żeby jeden niedokończony wiersz nie zrzucał całej klamry do tekstu. Wiersz osobno często nie ma rysunku (x = 3 bez kształtu) —
     * kształt daje mu klamra, więc wiersze dokończone samym tekstem, a sprawdza je jeden rysunek całości (drawCompleted).
     * @param {string} src @returns {string|null}
     */
    function rowsTail(src) {
        const rows = splitRows(src);
        if (!rows) return null;
        const full = rows.map((r) => !r.t.trim() ? r.t + '□' : tailBasic(r.t, ANY_DRAW) || structTail(r.t) || r.t).join(';');
        return full !== src ? full : null;
    }
    const ANY_DRAW = () => true;
    /** Dokończenie zapisu urwanego na końcu: duch po operatorze/nazwie funkcji i brakujące domknięcia.
     *  @param {string} src @param {(probe: string, shaped: boolean) => any} [canDraw] czy zapis z liczbą w miejscu ducha ma rysunek @returns {string|null} */
    function tailBasic(src, canDraw = canDrawAlone) {
        // [EN] nazwa funkcji z urwaną potęgą/podstawą (sin^, sin^2, sin², log_, log_3, log_□) — ta sama klasa co goła nazwa:
        //      pusty wykładnik/podstawa = drugi duch □ (sin^ → sin^□(□)), inaczej duch tylko w argumencie
        const fx = new RegExp('(?:^|[^a-ząćęłńóśźż])(?:' + FN_ALT + ')(?:([\\^_])([\\d□]*)|[²³⁴-⁹]+)$', 'i').exec(src);
        if (fx) return fx[1] && !fx[2] ? closeTail(src + '□(', src.length + 2, canDraw, true) : closeTail(src + '(', src.length + 1, canDraw, true);
        // [EN] urwana macierz: po „],” brakuje otwarcia nowego wiersza „[”, a po „odwrotna [” brakuje drugiego „[”
        if (src.indexOf('[[') >= 0 && /\],\s*$/.test(src)) return closeTail(src + '[', src.length + 1, canDraw);
        if (/(?:^|\b(?:odwrotna|wyznacznik|det|transpozycja|rząd|ślad|tr|rank|inv)\s*\(?)\[\s*$/i.test(src)) return closeTail(src + '[', src.length + 1, canDraw);
        const op = /[+\-−*×·/÷:^_=<>≤≥≠(\[{;|,]\s*(?=[)\]}]*$)/.exec(src);
        if (op && (op[0][0] !== ',' || src.indexOf('[[') >= 0) && (op[0][0] !== '|' || (src.match(/\|/g) || []).length % 2)) return closeTail(src, op.index + op[0].length, canDraw);
        // [EN] najpierw same domknięcia (e^(2x → e^(2x)), dopiero potem nazwa funkcji bez nawiasu (cos → cos(□))
        //      cała nazwa funkcji na granicy słowa — „pln” w „450 eur na pln” nie kończy się funkcją „ln”.
        const TAIL_FN = new RegExp('(?:^|[^a-ząćęłńóśźż])(?:' + FN_ALT + ')$', 'i');
        return closeTail(src, -1, canDraw) || (TAIL_FN.test(src) ? closeTail(src + '(', src.length + 1, canDraw, true) : null);
    }
    /** zapis sam w polu ma rysunek (shaped: tylko z kształtem, np. funkcja) @param {string} probe @param {boolean} shaped */
    const canDrawAlone = (probe, shaped) => shaped ? toLatex(probe, -1, false) : exprToLatex(probe, -1, { at: true });
    /** @param {string} src @param {number} gAt miejsce ducha □ albo -1 @param {(probe: string, shaped: boolean) => any} canDraw
     *  @param {boolean} [shapedOnly] tylko zapis z kształtem (funkcja) @returns {string|null} */
    function closeTail(src, gAt, canDraw, shapedOnly) {
        /** @type {number[]} */
        const open = []; // [EN] pozycje niedomkniętych nawiasów
        for (let i = 0; i < src.length; i++) {
            const ch = src[i];
            if ('([{'.indexOf(ch) >= 0 || (ch === '|' && src[open[open.length - 1]] !== '|')) open.push(i);
            else if (')]}|'.indexOf(ch) >= 0) open.pop();
        }
        open.reverse();
        const close = open.map((p) => src[p] === '(' ? ')' : src[p] === '[' ? ']' : src[p] === '{' ? '}' : '|').join('');
        if (gAt < 0 && !close) return null;
        const at = gAt < 0 ? src.length : gAt, tail = src.slice(at) + close, head = src.slice(0, at);
        const probe = head + (gAt < 0 ? '' : '1') + tail;
        if (!canDraw(probe, !!shapedOnly)) return null;
        return head + (gAt < 0 ? '' : '□') + tail;
    }

    /** Same liczby, działania i nawiasy (bez liter) — w polu rysowane także bez kształtu. @param {string} s */
    const plainMath = (s) => /\d/.test(s) && !/[a-ząćęłńóśźż]/i.test(s);
    /** @param {string} raw @param {number|undefined} activeSlotIdx @param {boolean} withAt @returns {string|null} */
    function toLatex(raw, activeSlotIdx, withAt) {
        if (!S || !raw || !String(raw).trim()) return null;
        let src = String(raw);
        // [EN] Pole kalkulatora (withAt, 2026-12-09): cała matma jest rysunkiem — też goła liczba i działanie bez kształtu (2+2, (4646)),
        //      żeby każde wpisanie animował FormulaFlow. Bez kształtu tylko liczby i działania (plainMath): litery to zwykle jednostka
        //      albo słowo w trakcie pisania (5 m, 2 kg, k → kawa). Gdzie indziej (skaner) tylko przy kształcie: ułamek, potęga, √…
        if (!withAt && /^\s*[+\-−]?(?:\d+(?:[.,]\d*)?|[.,]\d+)\s*$/.test(src)) return null;
        // Funkcje numeryczne nieznane parserowi symbolicznemu (math-steps) — nie rozbijaj na iloczyn liter (r·o·u·n·d); sinh/cosh/tgh zna z rejestru (D1)
        if (/(?:^|[^a-zA-Z]|(?<![a-zA-Z])[xyzntkab])(?:round|floor|ceil|min|max|avg|sum|mediana|median|odchylenie|wariancja|nwd|nww)\s*\(/i.test(src)) return null;
        // Audyt #38: wieloliterowe jednostki fizyczne/waluty (np. 0,003 g/cm^3, 6 kg / 2 m^3) NIE idą w MathLive jako (0,003g/c)*m^3
        if (/(?:^|[\d\s/·*])(?:kg|mg|dg|dkg|km|cm|mm|dm|um|nm|ml|dl|cl|hl|kWh|MWh|Wh|kJ|MJ|GJ|kW|MW|GW|mW|Hz|kHz|MHz|GHz|Pa|hPa|kPa|MPa|bar|mbar|psi|atm|kN|mN|mV|kV|mA|kA|ohm|kohm|mohm|Ω|kΩ|MΩ|cup|cups|tbsp|tsp|floz|pint|pints|szklanka|szklanki|szklanek|łyżka|łyżki|łyżek|łyżeczka|łyżeczki|łyżeczek|mph|kph|kmh|lb|lbs|oz|ft|yd|mi|min|sek|sec|ms|dni|tyg|lat|px|pt|dpi|ppi|MiB|GiB|KiB|MB|GB|KB|TB|zł|pln|eur|usd|gbp|chf)(?![a-ząćęłńóśźż]|\s*\()/i.test(src)) return null; // [EN] przed „(” to funkcja (sec(x)), nie jednostka
        if (FNS.unitSlash && FNS.unitSlash(src)) return null; // jak wyżej, dla W, V, A, N, J, m, s
        const foldedSrc = fold(src);
        if (NL_NON_MATH_RE.test(foldedSrc)) return null;
        if (/(?:^|[^a-z])odleglosc(?![a-z])/.test(foldedSrc) && !/\(.*\).*\(.*\)/.test(src)) return null;
        /** @type {string[]} */
        const slotTokens = [];
        /** @type {number[]} */ const slotAt = []; // początki tokenów □ w src
        if (src.indexOf('\u25A1') >= 0) {
            // Podstawiamy unikalne duże liczby całkowite (BigInt-safe, działają w parse/lim/całka/log_N)
            let base = 987654300;
            while (src.indexOf(String(base).slice(0, 7)) >= 0) base += 1000;
            src = src.replace(/\u25A1/g, (_m, off) => {
                const tok = String(base + slotTokens.length);
                slotAt.push(off + slotTokens.length * (tok.length - 1));
                slotTokens.push(tok);
                return tok;
            });
        }
        SLOT_NUMS = slotTokens.length ? new Set(slotTokens) : null;
        if (withAt) AT = (p) => { // pozycja w src → pozycja w polu (token □ ma 9 znaków, □ jeden)
            let shift = 0;
            for (let k = 0; k < slotAt.length; k++) {
                const L = slotTokens[k].length;
                if (p >= slotAt[k] + L) shift += L - 1;
                else if (p > slotAt[k]) return slotAt[k] - shift + 1;
            }
            return p - shift;
        };
        /** polecenie słowami + wzory: słowa z szablonów tekstem, reszta wzorem (z pozycjami); null, gdy brak słowa polecenia
         * @param {string} s @param {number|null} at @returns {string|null} */
        const cmdMixed = (s, at) => {
            const runs = cmdRuns(s, slotTokens.length > 0);
            if (!runs) return null;
            const hasArabskie = /\barabskie\b/i.test(s);
            const mathTex = (/** @type {string} */ src, /** @type {number|null} */ base) => {
                const words = src.match(/[a-ząćęłńóśźż]{3,}/gi);
                if (words && words.some((w) => !FN_WORD_RE.test(w) && !(hasArabskie && /^[ivxlcdm]+$/i.test(w)))) throw new Error('word');
                const r = splitRel(src);
                if (!r) return node(parseAt(src, base));
                const l = src.slice(0, r.idx), rr = src.slice(r.idx + r.len);
                if (!l.trim() || !rr.trim()) throw new Error('rel');
                return node(parseAt(l, base)) + REL_TEX[r.op] + node(parseAt(rr, base == null ? null : base + r.idx + r.len));
            };
            return runs.map((r) => r.word ? '\\text{' + s.slice(r.a, r.b) + '}' : mathTex(s.slice(r.a, r.b), at == null ? null : at + r.a)).join('\\ ');
        };
        const render = (/** @type {string} */ s, /** @type {number|null} */ at = null) => {
            // Liczba mieszana: 1 2/3 lub □ □/□ (szablon z wariantu klawisza □/□)
            const mixM = /^\s*(-?\s*)(\d+)\s+(\d+)\s*\/\s*(\d+)\s*$/.exec(s);
            if (mixM) {
                const wIdx = s.indexOf(mixM[2]), nIdx = s.indexOf(mixM[3], wIdx + mixM[2].length), dIdx = s.indexOf(mixM[4], nIdx + mixM[3].length);
                const wT = body(mixM[2], at == null ? null : at + wIdx);
                const nAt = at == null ? null : at + nIdx, dAt = at == null ? null : at + dIdx;
                const nT = scopeWrap('numer', nAt == null ? null : [nAt, nAt + mixM[3].length], body(mixM[3], nAt));
                const dT = scopeWrap('denom', dAt == null ? null : [dAt, dAt + mixM[4].length], body(mixM[4], dAt));
                const fTex = AT && nAt != null && dAt != null
                    ? '\\htmlData{at=' + AT(nAt) + '-' + AT(dAt + mixM[4].length) + ',exit=1}{\\frac{' + nT + '}{' + dT + '}}'
                    : '\\frac{' + nT + '}{' + dT + '}';
                return (mixM[1] && mixM[1].trim() ? '-' : '') + wT + fTex;
            }
            // Kombinatoryka: C(n; k) / binom(n; k), V(n; k), P(n)
            const combM = /^\s*(?:(c|binom|v)\s*\(([^;]+);([^)]+)\)|(p)\s*\(([^)]+)\))\s*$/i.exec(s);
            if (combM) {
                const s0 = at == null ? null : at + (s.length - s.trimStart().length);
                const e0 = at == null ? null : at + s.trimEnd().length;
                const wrap = (/** @type {string} */ t) =>
                    AT && s0 != null && e0 != null && e0 > s0 && t.indexOf('\\htmlData{at=') >= 0
                        ? '\\htmlData{at=' + AT(s0) + '-' + AT(e0) + '}{' + t + '}' : t;
                if (combM[4]) {
                    const aStr = combM[5], aAt = at == null ? null : at + s.indexOf('(') + 1;
                    const aR = aAt == null ? null : [aAt + (aStr.length - aStr.trimStart().length), aAt + aStr.trimEnd().length];
                    return wrap('P_{' + scopeWrap('arg', aR, body(aStr, aAt)) + '}');
                }
                const fn = combM[1].toLowerCase(), aStr = combM[2], bStr = combM[3];
                const open = s.indexOf('('), semi = s.indexOf(';', open);
                const aAt = at == null ? null : at + open + 1, bAt = at == null ? null : at + semi + 1;
                const aR = aAt == null ? null : [aAt + (aStr.length - aStr.trimStart().length), aAt + aStr.trimEnd().length];
                const bR = bAt == null ? null : [bAt + (bStr.length - bStr.trimStart().length), bAt + bStr.trimEnd().length];
                const aTex = scopeWrap('arg', aR, body(aStr, aAt));
                const bTex = scopeWrap('arg', bR, body(bStr, bAt));
                return wrap(fn === 'v' ? 'V_{' + aTex + '}^{' + bTex + '}' : '\\binom{' + aTex + '}{' + bTex + '}');
            }
            // Suma sigma: Σ(k=a..b) wyrażenie albo Σ k=a..b wyrażenie (audyt #90)
            const sigM = /^\s*(?:Σ|σ|sigma)\s*\(\s*([a-z])\s*=\s*([^.]+?)\s*\.\.\s*([^)]+?)\s*\)\s*(.+)$/i.exec(s)
                || /^\s*(?:Σ|σ|sigma)\s+([a-z])\s*=\s*([^\s.]+?)\s*\.\.\s*(\S+)\s+(.+)$/i.exec(s);
            if (sigM) {
                const v = sigM[1], lo = sigM[2], hi = sigM[3], ex = sigM[4];
                const eqI = s.indexOf('='), ddI = s.indexOf('..', eqI);
                const hasParen = /^\s*(?:Σ|σ|sigma)\s*\(/i.test(s);
                const endHead = hasParen ? s.indexOf(')', ddI) + 1 : ddI + 2 + s.slice(ddI + 2).indexOf(hi) + hi.length;
                const loAt = at == null ? null : at + eqI + 1 + (s.slice(eqI + 1, ddI).indexOf(lo));
                const hiAt = at == null ? null : at + ddI + 2 + (s.slice(ddI + 2, endHead).indexOf(hi));
                const exAt = at == null ? null : at + endHead + (s.slice(endHead).indexOf(ex));
                const loTex = scopeWrap('lo', loAt == null ? null : [loAt, loAt + lo.length], body(lo, loAt));
                const hiTex = scopeWrap('hi', hiAt == null ? null : [hiAt, hiAt + hi.length], body(hi, hiAt));
                const headTex = '\\sum_{' + v + '=' + loTex + '}^{' + hiTex + '}';
                const s0 = at == null ? null : at + (s.length - s.trimStart().length);
                const head = AT && s0 != null && exAt != null && exAt > s0 && headTex.indexOf('\\htmlData{at=') >= 0
                    ? '\\htmlData{at=' + AT(s0) + '-' + AT(exAt) + '}{' + headTex + '}' : headTex;
                return head + ' ' + whole(ex, exAt);
            }
            const l = L && L.detectAt(s, slotTokens), lc = l && l.cont ? null : l; // [EN] ciągłość (D4a) to nie granica — rysują ją wiersze niżej
            if (lc) {
                const bIdx = l.bodyAt, bodyAt = at != null && bIdx >= 0 ? at + bIdx : null; // [EN] to samo źródło co formula-model
                const pad = s.length - s.trimStart().length, lead = at == null ? 0 : at + pad;
                const headSrc = at == null || bodyAt == null ? '' : s.slice(pad, bodyAt - at);
                const headSlots = slotTokens.filter(t => headSrc.indexOf(t) >= 0);
                // [EN] audyt #90: w szablonie z □ w nagłówku (lim x→□ …) zakotwicz literę zmiennej — ArrowLeft z celu trafia na [x] zamiast przed „lim”;
                //      gotowy nagłówek bez □ (lim n→∞ …) zostaje jednym klockiem unit=1 bez liścia w nagłówku
                const varM = headSlots.length && !l.varTok && headSrc ? /(?:lim|przy|dla|gdy)\s*\{?\s*([a-z])(?=\s*(?:→|->|do\b))/i.exec(headSrc) : null;
                const vAt = varM ? lead + varM.index + varM[0].length - 1 : -1;
                const varTex = AT && vAt >= 0 ? '\\htmlData{at=' + AT(vAt) + '-' + AT(vAt + 1) + '}{' + l.v + '}' : (l.varTok || l.v);
                let head = '\\lim_{' + varTex + '\\to ' + target(l.target) + '}'; // [EN] varTok: zmienna jako okienko □
                // nagłówek „lim n→∞ ” = jeden klocek (kursor przed/za nim, ⌫ za nim kasuje całe lim); z □ w celu — bez klocka,
                // za to z kotwicą nagłówka i okienka celu (te same zakresy co przystanki w formula-model)
                let anchored = head;
                if (AT && bodyAt != null && bodyAt > lead) {
                    if (!headSlots.length) anchored = '\\htmlData{at=' + AT(lead) + '-' + AT(bodyAt) + ',unit=1}{' + head + '}';
                    else {
                        for (const t of headSlots) {
                            const ts = lead + headSrc.indexOf(t);
                            head = head.split(t).join('\\htmlData{at=' + AT(ts) + '-' + AT(ts + t.length) + '}{' + t + '}');
                        }
                        anchored = '\\htmlData{at=' + AT(lead) + '-' + AT(bodyAt) + '}{' + head + '}';
                    }
                }
                return anchored + whole(l.src, bodyAt);
            }
            const c = D && D.detectAt(s, slotTokens);
            let dSpec = c && c.kind === 'd' ? c : null;
            let dSlotOrd1 = null, dSlotOrd2 = null;
            if (!dSpec && slotTokens.length) {
                const sm = /^\s*d\^(\d+)\/d([a-z])\^(\d+)(?:\s+|(?=\())(.+)$/i.exec(s);
                const pm = !sm ? /^\s*(?:oblicz\s+)?pochodna\s+rz[eę]du\s+(\d+)(?:\s+z(?=\s))?\s+(.+)$/i.exec(s) : null;
                const smOk = !!(sm && (slotTokens.indexOf(sm[1]) >= 0 || (+sm[1] >= 1 && +sm[1] <= 6)) && (slotTokens.indexOf(sm[3]) >= 0 || sm[3] === sm[1]));
                const pmOk = !!(pm && slotTokens.indexOf(pm[1]) >= 0);
                if (smOk || pmOk) {
                    const rawB = smOk ? /** @type {RegExpExecArray} */ (sm)[4] : /** @type {RegExpExecArray} */ (pm)[2];
                    let dBody = rawB.trim(), dAt = null, dVar = smOk ? /** @type {RegExpExecArray} */ (sm)[2] : null, atAt = null;
                    const bodyAt = s.length - rawB.length + (rawB.length - rawB.trimStart().length);
                    const pt = /\s+(?:w\s+punkcie|w|dla|at)\s+(?:[a-z]\s*=\s*)?(-?[\dπ.,/]+|pi(?:\/\d+)?|\d+)$/i.exec(dBody);
                    if (pt) { dAt = pt[1]; atAt = bodyAt + dBody.length - pt[1].length; dBody = dBody.slice(0, pt.index).trim(); }
                    if (pmOk) { const by = /\s+(?:po|wzgledem|względem)\s+([a-z])$/i.exec(dBody); if (by) { dVar = by[1]; dBody = dBody.slice(0, by.index).trim(); } }
                    if (dBody) {
                        const o1 = smOk ? /** @type {RegExpExecArray} */ (sm)[1] : /** @type {RegExpExecArray} */ (pm)[1];
                        const o2 = smOk ? /** @type {RegExpExecArray} */ (sm)[3] : o1;
                        dSpec = { kind: 'd', src: dBody, v: dVar, order: slotTokens.indexOf(o1) >= 0 ? o1 : +o1, at: dAt, bodyAt, atAt };
                        if (slotTokens.indexOf(o1) >= 0) dSlotOrd1 = o1;
                        if (slotTokens.indexOf(o2) >= 0) dSlotOrd2 = o2;
                    }
                }
            }
            if (dSpec) {
                // [EN] rząd, zmienna i punkt z detektora — wcześniej „pochodna druga” miała jedną kreskę, a „w x=3” znikało (audyt #67)
                // [EN] pozycje z detektora (D.detect / gałęzie z □ wyżej) — to samo źródło co przystanki w formula-model
                const atIdx = dSpec.atAt != null ? dSpec.atAt : -1;
                const bIdx = dSpec.bodyAt != null ? dSpec.bodyAt : -1;
                const dBase = at != null && bIdx >= 0 ? at + bIdx : null;
                const dAst = parseAt(dSpec.src, dBase);
                const inner = scopeWrap('body', dBase == null ? null : [dBase, dBase + dSpec.src.length], dSpec.order != null ? peeled(dAst) : node(dAst));
                const ord = typeof dSpec.order === 'number' ? dSpec.order : null;
                // [EN] zapis Leibniza, gdy tak go wpisano (d/dx, d^2/dx^2 — klawisze tak wstawiają) albo gdy kreski nie wystarczą
                const isLeibniz = dSlotOrd1 != null || dSlotOrd2 != null || (ord != null && ord >= 3) || (dSpec.v && dSpec.v !== 'x') || /^\s*d\s*[\^/]/i.test(s);
                let dTex;
                // [EN] szkielet zapisu „d” szary, zmienna i funkcja ciemne — od razu widać, czego i po czym pochodna (audyt #86, pomysł z Photomatha)
                const SKEL_D = '\\htmlClass{calc-skel}{d}';
                if (isLeibniz) {
                    const dv = dSpec.varTok && at != null && AT ? '\\htmlData{at=' + AT(at + dSpec.varAt) + '-' + AT(at + dSpec.varAt + dSpec.varTok.length) + '}{' + dSpec.varTok + '}' : (dSpec.varTok || dSpec.v || 'x');
                    if ((ord === 1 || dSpec.order == null) && !/^\s*d\^/i.test(s)) {
                        dTex = '\\frac{' + SKEL_D + '}{' + SKEL_D + dv + '}\\left(' + inner + '\\right)';
                    } else {
                        const o1 = dSlotOrd1 != null ? body(dSlotOrd1, at == null ? null : at + s.indexOf(dSlotOrd1)) : String(ord);
                        const o2 = dSlotOrd2 != null
                            ? (dSlotOrd2 === dSlotOrd1 ? dSlotOrd2 : body(dSlotOrd2, at == null ? null : at + s.lastIndexOf(dSlotOrd2)))
                            : String(ord);
                        dTex = '\\frac{' + SKEL_D + '^{' + o1 + '}}{' + SKEL_D + dv + '^{' + o2 + '}}\\left(' + inner + '\\right)';
                    }
                } else {
                    const prm = ord === 2 ? '\\prime\\prime' : '\\prime';
                    if (dSpec.fnName) {
                        const lhs = dSpec.fnName === 'y' ? 'y^{' + prm + '}' : dSpec.fnName + '^{' + prm + '}(' + (dSpec.v || 'x') + ')';
                        dTex = lhs + '=\\left(' + inner + '\\right)^{' + prm + '}';
                    } else {
                        dTex = '\\left(' + inner + '\\right)^{' + prm + '}';
                    }
                }
                if (dSpec.at != null) {
                    const aBase = at != null && atIdx >= 0 ? at + atIdx : null;
                    dTex = '\\left.' + dTex + '\\right|_{' + (dSpec.v || 'x') + '=' + scopeWrap('arg', aBase == null ? null : [aBase, aBase + dSpec.at.length], body(dSpec.at, aBase)) + '}';
                }
                const s0 = at == null ? null : at + (s.length - s.trimStart().length);
                const e0 = at == null ? null : at + s.trimEnd().length;
                return AT && s0 != null && e0 != null && e0 > s0 && dTex.indexOf('at=') >= 0
                    ? '\\htmlData{at=' + AT(s0) + '-' + AT(e0) + '}{' + dTex + '}' : dTex;
            }
            if (c && c.kind === 't') { // styczna f w x=a
                return '\\text{styczna do }y=' + body(c.src, at != null && c.bodyAt != null ? at + c.bodyAt : null) + '\\ \\text{w}\\ x=' + body(c.at, at != null && c.atAt != null ? at + c.atAt : null);
            }
            if (c && c.kind === 'i') {
                const v = c.v || 'x';
                const bBase = at != null && c.bodyAt != null ? at + c.bodyAt : null; // [EN] pozycje z detektora — jak w formula-model
                let lim = '';
                if (c.from != null && c.to != null) {
                    const fBase = at != null && c.fromAt != null ? at + c.fromAt : null;
                    const tBase = at != null && c.toAt != null ? at + c.toAt : null;
                    const fTex = scopeWrap('from', fBase == null ? null : [fBase, fBase + c.from.length], body(c.from, fBase));
                    const tTex = scopeWrap('to', tBase == null ? null : [tBase, tBase + c.to.length], body(c.to, tBase));
                    lim = '_{' + fTex + '}^{' + tTex + '}';
                }
                const bTex = scopeWrap('body', bBase == null ? null : [bBase, bBase + c.src.length], whole(c.src, bBase));
                const iTex = '\\int' + lim + ' ' + bTex + '\\,d' + v;
                const s0 = at == null ? null : at + (s.length - s.trimStart().length);
                const e0 = at == null ? null : at + s.trimEnd().length;
                return AT && s0 != null && e0 != null && e0 > s0 && iTex.indexOf('at=') >= 0
                    ? '\\htmlData{at=' + AT(s0) + '-' + AT(e0) + '}{' + iTex + '}' : iTex;
            }
            // [EN] etap klamry: wiersze „…; …” (układ równań, funkcja z kilku wzorów, pusty wiersz □) = klamra { — przed słowami poleceń,
            //      bo „dla” w wierszu funkcji to nie polecenie „□ dla x=□”
            const rows = splitRows(s);
            if (rows) {
                try {
                    return rowsTex(rows, at, (w) => cmdMixed(w, null) || '\\text{' + w.trim() + '}');
                } catch { return null; }
            }
            const mixed = cmdMixed(s, at);
            if (mixed) return mixed;
            const rel = splitRel(s);
            if (rel) {
                const lSrc = s.slice(0, rel.idx), rSrc = s.slice(rel.idx + rel.len);
                if (!lSrc.trim() || !rSrc.trim()) return null;
                const astL = parseAt(lSrc, at), astR = parseAt(rSrc, at == null ? null : at + rel.idx + rel.len);
                // [EN] znak relacji mówi „równanie/nierówność”: pojedyncze litery to niewiadome, nie jednostki (2x+1≥5, x≠2 — audyt #83)
                if ((withAt && (plainMath(s) || !/[a-ząćęłńóśźż]{2,}/i.test(s))) || shaped(astL) || shaped(astR) || slotTokens.length) return node(astL) + REL_TEX[rel.op] + node(astR);
                return null;
            }
            const mod = topMod(s); // [EN] reszta z dzielenia „a mod b” — działanie, nie słowo (2^10 mod 7 rysowane tekstem, audyt #83)
            if (mod) {
                const astL = parseAt(s.slice(0, mod.idx), at), astR = parseAt(s.slice(mod.idx + mod.len), at == null ? null : at + mod.idx + mod.len);
                return node(astL) + '\\bmod ' + node(astR);
            }
            const ast = parseAt(s, at); // zwykłe działanie: tylko gdy ma kształt (ułamek, potęga, pierwiastek, moduł, funkcja)
            if (shaped(ast) || (withAt && plainMath(s)) || slotTokens.length) return node(ast);
            return null;
        };
        // Audyt #45: zagnieżdżone całki wewnątrz nawiasu (np. „(całka □ od □ do □)/(□)”) —
        // podmieniamy na unikalne tokeny liczbowe jak przy ułamkach okresowych, renderujemy resztę i wstawiamy LaTeX całki.
        /** @type {Array<{tok: string, tex: string}>} */
        const nestedIntegrals = [];
        let renderSrc = src;
        if (D && /\bcałka\b/i.test(renderSrc) && !/^\s*całka\b/i.test(renderSrc)) {
            let ibase = 765432100;
            while (renderSrc.indexOf(String(ibase).slice(0, 7)) >= 0) ibase += 1000;
            renderSrc = renderSrc.replace(/\(\s*(całka\s+[^()]+?)\s*\)/gi, (full, innerInt) => {
                const det = D.detect(innerInt);
                if (!det || det.kind !== 'i') return full;
                const savedAt = AT;
                AT = null; // wewnętrzna całka używa własnych slotów bez przesunięć z podmienionego tokenu
                let iTex = null;
                try {
                    const v = det.v || 'x';
                    const lim = det.from != null ? '_{' + body(det.from, null) + '}^{' + body(det.to, null) + '}' : '';
                    iTex = '\\int' + lim + ' ' + whole(det.src, null) + '\\,d' + v;
                } catch { iTex = null; } finally { AT = savedAt; }
                if (!iTex) return full;
                const tok = String(ibase + nestedIntegrals.length);
                nestedIntegrals.push({ tok, tex: iTex });
                return '(' + tok + ')';
            });
        }
        /** @type {Array<{tok: string, tex: string}>} */
        const nestedMatrices = [];
        if (renderSrc.indexOf('[[') >= 0) {
            let mbase = 654321000;
            while (renderSrc.indexOf(String(mbase).slice(0, 7)) >= 0) mbase += 1000;
            let mi = 0, outM = '';
            while (mi < renderSrc.length) {
                if (renderSrc[mi] === '[' && renderSrc[mi + 1] === '[') {
                    let d = 0, mj = mi;
                    for (; mj < renderSrc.length; mj++) {
                        if (renderSrc[mj] === '[') d++;
                        else if (renderSrc[mj] === ']' && --d === 0) break;
                    }
                    if (d === 0) {
                        const rawM = renderSrc.slice(mi, mj + 1);
                        const savedAtM = AT;
                        AT = null;
                        let mTex = null;
                        try { mTex = matrixToLatex(rawM, (cell) => { try { return body(cell, null); } catch { return null; } }); } catch { mTex = null; } finally { AT = savedAtM; }
                        if (mTex) {
                            const tok = String(mbase + nestedMatrices.length);
                            nestedMatrices.push({ tok, tex: mTex });
                            outM += tok;
                            mi = mj + 1;
                            continue;
                        }
                    }
                }
                outM += renderSrc[mi++];
            }
            renderSrc = outM;
        }
        let out = null;
        try {
            out = render(renderSrc, 0);
        } catch {
            // [EN] Niedomknięty nawias (np. po ⌫ na końcu „lim n→∞ (…)”) NIE udaje istniejącego „)” na rysunku —
            //      natychmiast wraca do prawdziwego tekstu, żeby użytkownik widział, co faktycznie skasował.
            return null;
        }
        if (out && nestedMatrices.length) {
            for (const nm of nestedMatrices) out = out.split(nm.tok).join(nm.tex);
        }
        if (out && nestedIntegrals.length) {
            for (const ni of nestedIntegrals) out = out.split(ni.tok).join(ni.tex);
        }
        if (!out || !slotTokens.length) return out;
        for (let i = 0; i < slotTokens.length; i++) {
            const cls = i === activeSlotIdx ? 'calc-slot calc-slot--active' : GHOST.indexOf(i) >= 0 ? 'calc-slot calc-slot--ghost' : 'calc-slot';
            out = out.split(slotTokens[i]).join('\\htmlClass{' + cls + '}{\\square}');
        }
        return out;
    }

    // ── Kroki rozwiązania jak na kartce (spec 5.12) ───────────────────────────────
    // Kroki budują tekst z drzewa (C.show, limHead), który parser czyta z powrotem — więc rysujemy
    // z tego samego drzewa: każdy kawałek między „ = ”, „ → ”, „, ” idzie przez parse → node.
    // Kawałek, którego parser nie zna (słowa, „brak rozwiązań”), zostaje tekstem.
    // ⟦…⟧ = fragment, w którym działa wzór (step.formula) — rysowany w kolorze akcentu, do stuknięcia.
    const SEPS = [[', więc ', ',\\ \\text{więc}\\ '], [' lub ', '\\quad\\text{lub}\\quad '], [':  ', ':\\quad '],
        [': ', ':\\quad '], ['; ', ';\\quad '], [',  ', ',\\quad '], [', ', ',\\ '], [' = ', '='], [' ≈ ', '\\approx '], [' < ', '<'], [' > ', '>'], [' ≤ ', '\\le '], [' ≥ ', '\\ge '], [' ≠ ', '\\ne '], [' ∈ ', '\\in '], [' ∉ ', '\\notin '], [' → ', '\\to '], [' ← ', '\\leftarrow '], [' ↔ ', '\\leftrightarrow '], [' — ', '\\ \\text{—}\\ '],
        [' ✓', '\\ \\checkmark']];
    // ⦃…⦄, ⦅…⦆ i ⦇…⦈ = kolory a/b/c: ten sam fragment w kolejnych krokach (iloczyn → wynik, 3 pierwiastki); bez stukania
    // ⟪n|…⟫ = fragment ze szczegółami nr n (spec 2026-11-30-interaktywnosc-krokow; numer nadaje stepToLatex)
    const OPEN = '([{⟦⟨⦃⦅⦇⟪', CLOSE = ')]}⟧⟩⦄⦆⦈⟫';
    const SUBS = { '₀': '0', '₁': '1', '₂': '2', '₃': '3', '₄': '4', '₅': '5', '₆': '6', '₇': '7', '₈': '8', '₉': '9', 'ₙ': 'n', 'ₖ': 'k', 'ᵢ': 'i', 'ⱼ': 'j', '₊': '+', '₋': '-' };
    const SUPS = { '⁺': '+', '⁻': '-' };
    // słowo = 3+ litery albo krótkie polskie słowo; „at”, „2ab” to iloczyny; samotne „i” jest spójnikiem tylko między wyrazami ze spacjami po obu stronach (nie „2 + 3i”, „i · sin”)
    const WORD = /[a-ząćęłńóśźż]{3,}|(?:^|[^a-z])(?:do|od|na|to|po|ze|że)(?![a-z])|(?<=\s)i(?=\s+(?!(?:sin|cos|tg|tan|ctg|cot)\b)[a-ząćęłńóśźż0-9])/i, FNWORDS = new RegExp(FN_ALT + '|lim|Re|Im|arg|conj|det|tr|rząd|rank|inv', 'g');
    const textTex = (/** @type {string} */ s) => '\\text{' + s.replace(/[\\{}$&#^_%~]/g, '\\$&') + '}';

    // ── Model wierszy (etap klamry): „wiersz; wiersz” na poziomie 0 nawiasów = klamra { ──
    // [EN] Jeden zapis dla układu równań i funkcji z kilku wzorów — w polu (klawisz ↵ dopisuje „; □”) i w krokach.
    //      Wiersz funkcji = „wzór dla warunek” (ten sam czytnik co parsePieces w math-limits). C(5;2) i {1; 2} mają „;” w nawiasie.
    /** @param {string} s @returns {{a: number, t: string}[]|null} wiersze z początkiem w s; null = jeden wiersz */
    function splitRows(s) {
        /** @type {{a: number, t: string}[]} */ const out = [];
        let d = 0, bars = 0, start = 0;
        for (let i = 0; i < s.length; i++) {
            const c = s[i];
            if (OPEN.includes(c)) d++;
            else if (CLOSE.includes(c)) d--;
            else if (c === '|') bars++; // wyznacznik |2 3; 1 −1|
            else if (c === ';' && d === 0 && bars % 2 === 0) { out.push({ a: start, t: s.slice(start, i) }); start = i + 1; }
        }
        out.push({ a: start, t: s.slice(start) });
        return out.length > 1 && out.length <= 6 ? out : null;
    }
    const REL_RE = /<=|>=|[<>≤≥=≠]/g;
    /** wiersz bez słów: wyrażenie albo łańcuch relacji (x + y = 3, 0 < x ≤ 2, □) @param {string} t @param {number|null} b */
    function chainTex(t, b) {
        let out = '', last = 0, d = 0;
        const part = (/** @type {number} */ i, /** @type {number} */ j) => {
            if (!t.slice(i, j).trim()) throw new Error('row'); // pusty wiersz w polu to □, nie nic
            return node(parseAt(t.slice(i, j), b == null ? null : b + i));
        };
        for (let i = 0; i < t.length; i++) {
            if (t[i] === '(') d++; else if (t[i] === ')') d--;
            else if (!d) {
                REL_RE.lastIndex = i;
                const m = REL_RE.exec(t);
                if (m && m.index === i) { out += part(last, i) + (REL_TEX[m[0]] || '\\ne '); last = i + m[0].length; i = last - 1; }
            }
        }
        return out + part(last, t.length);
    }
    /**
     * wiersze → klamra; funkcja z kilku wzorów może mieć z przodu „polecenie f(x) =”, a z tyłu „w punkcie a”
     * @param {{a: number, t: string}[]} rows @param {number|null} at początek zapisu w polu @param {(w: string) => string} words słowa polecenia
     * @param {(t: string, b: number|null) => string} [row] rysunek wiersza (kroki: pieceTex); rzuca, gdy się nie da
     */
    function rowsTex(rows, at, words, row = chainTex) {
        const pos = (/** @type {number} */ k, /** @type {number} */ i) => at == null ? null : at + rows[k].a + i;
        const PIECE = /^(\s*)(.*?\S)\s+(?:dla|gdy)\s+(.*\S)\s*$/i, pieces = rows.some((r) => PIECE.test(r.t));
        let head = '', tail = '';
        const R = rows.map((r) => r.t);
        if (pieces) {
            const pm = /^(\s*(?:([a-ząćęłńóśźż]+(?:\s+[a-ząćęłńóśźż]+)*)\s+)?)([a-z]\s*\(\s*[a-z]\s*\)|y)\s*=\s*/i.exec(R[0]);
            if (pm) { head = (pm[2] ? words(pm[2]) + '\\ ' : '') + pm[3].replace(/\s+/g, '') + '='; R[0] = ' '.repeat(pm[0].length) + R[0].slice(pm[0].length); }
            const n = R.length - 1, sm = /\s+(w(?:\s+punkcie)?)\s+(x\s*=\s*)?(-?\d+(?:[.,]\d+)?(?:\/\d+)?)\s*\??\s*$/i.exec(R[n]);
            if (sm) { tail = '\\ \\text{' + sm[1] + '}\\ ' + (sm[2] ? 'x=' : '') + node(parseAt(sm[3], pos(n, sm.index + sm[0].indexOf(sm[3], sm[1].length)))); R[n] = R[n].slice(0, sm.index); }
        }
        const body = R.map((t, k) => {
            const m = PIECE.exec(t);
            const rSpan = at == null ? null : [at + rows[k].a + (t.length - t.trimStart().length), at + rows[k].a + t.trimEnd().length];
            if (!m) return scopeWrap('row', rSpan, row(t, pos(k, 0)));
            const ci = t.length - t.trimEnd().length, cs = t.length - ci - m[3].length;
            const cond = /^(?:pozosta[lł]ych|innych)(?:\s+x)?$/i.test(m[3]) ? '\\text{' + m[3] + '}' : row(m[3], pos(k, cs));
            return row(m[1] + m[2], pos(k, 0)) + '&\\text{dla }' + cond;
        });
        // [EN] calc-brace: klamra cienka i szara (styles.css), wiersze do lewej, wysokość wg treści — jak na kartce
        return head + '\\htmlClass{calc-brace}{\\begin{cases}' + body.join('\\\\') + '\\end{cases}}' + tail;
    }

    /** dzieli na kawałki na poziomie 0 nawiasów @param {string} s @returns {{sep: string, part: string}[]} */
    function splitTop(s) {
        const out = []; let depth = 0, bars = 0, start = 0, sep = '';
        if (s.startsWith('→ ')) { sep = '\\to '; start = 2; }
        for (let i = start; i < s.length; i++) {
            const c = s[i];
            if (OPEN.includes(c)) depth++;
            else if (CLOSE.includes(c)) depth--;
            else if (depth === 0 && c === '|') bars++;
            else if (depth === 0 && bars % 2 === 0) {
                // druga para kolorów zaczyna nowy kawałek przy długich wyrażeniach: długi licznik zawija się między kolorami, krótkie a³ − b³ nie pęka; {} = odstęp jak przy działaniu
                const pair = /^ (?:([−+·]) )?⦅/.exec(s.slice(i, i + 4));
                if (pair && !(!pair[1] && /[−+·]/.test(s[i - 1] || '')) && i - start >= 6) { out.push({ sep, part: s.slice(start, i) }); sep = pair[1] === '·' ? '{}\\cdot ' : '{}' + (pair[1] ? (pair[1] === '−' ? '-' : '+') + '\\:' : ''); start = i + pair[0].length - 1; i = start - 1; continue; } // {} = znacznik dalszego ciągu, \\: = odstęp działania
                if (s.startsWith('  [', i)) { out.push({ sep, part: s.slice(start, i) }); sep = '\\quad '; start = i + 2; i++; continue; }
                // [EN] „ : ” ze spacją przed to dzielenie (3/5 : 9/10), nie dwukropek po „x = 1:”
                const hit = SEPS.find(p => s.startsWith(p[0], i) && !(p[0][0] === ':' && s[i - 1] === ' '));
                if (hit) { out.push({ sep, part: s.slice(start, i) }); sep = hit[1]; start = i + hit[0].length; i = start - 1; }
            }
        }
        const lub = s.endsWith(' lub') && depth === 0 ? 4 : 0; // „x = … lub” na końcu linii: dalej kolejne rozwiązanie
        out.push({ sep, part: s.slice(start, s.length - lub) });
        if (lub) out.push({ sep: '\\quad\\text{lub}', part: '' });
        return out.filter(p => p.part.trim() || p.sep);
    }

    /** cel granicy z tekstu kroku: ∞, −∞, 0⁺, 2,5 */
    const targetTex = (/** @type {string} */ t) => t.replace('−', '-').replace('∞', '\\infty ').replace(',', '{,}')
        .replace(/[⁺⁻]$/, m => '^{' + SUPS[/** @type {'⁺'} */ (m)] + '}');

    /** zbiór rozwiązań nierówności: (2, +∞), ⟨−2, 2⟩, (−∞, 2⟩ ∪ ⟨3, +∞), ℝ, ℝ \ {2}, ∅, {2}; null, gdy to nie zbiór
     * @param {string} p @param {string} fid @returns {string|null} */
    function setTex(p, fid) {
        const end = (/** @type {string} */ e) => e === '−∞' ? '-\\infty ' : e === '+∞' ? '+\\infty ' : pieceTex(e, fid);
        const list = (/** @type {string} */ t) => { const xs = t.split(', ').map(e => pieceTex(e, fid)); return xs.some(e => e == null) ? null : xs.join(',\\,'); };
        // [EN] C3: różnica zbiorów z dowolnym zbiorem po lewej: ℝ \ {…}, ⟨0, +∞) \ {π/2 + kπ: k ∈ ℤ}, ⟨−2, 2⟩ \ {−π/2, π/2}
        const diff = /^(.+) \\ \{(.+)\}$/.exec(p);
        if (diff) {
            const lhs = setTex(diff[1], fid);
            if (lhs != null) {
                const gen = /^(.+): ([a-z]) ∈ ([ℤℕ])$/.exec(diff[2]);
                if (gen) {
                    const x = list(gen[1]);
                    if (x != null) return lhs + '\\setminus\\{' + x + ':\\ ' + gen[2] + '\\in ' + (gen[3] === 'ℤ' ? '\\mathbb{Z}' : '\\mathbb{N}') + '\\}';
                } else {
                    const x = list(diff[2]);
                    if (x != null) return lhs + '\\setminus\\{' + x + '\\}';
                }
            }
        }
        // [EN] suma i część wspólna (układ nierówności: (1, +∞) ∩ (−∞, 4)) — ten sam rysunek kawałków, między nimi ∪ albo ∩
        const ops = [...p.matchAll(/ ([∪∩]) /g)].map(m => m[1] === '∩' ? '\\cap ' : '\\cup ');
        const out = p.split(/ [∪∩] /).map(part => {
            if (part === 'ℝ') return '\\mathbb{R}';
            if (part === 'ℂ') return '\\mathbb{C}';
            if (part === '∅') return '\\varnothing ';
            if (part === 'ℤ') return '\\mathbb{Z}';
            if (part === 'ℕ') return '\\mathbb{N}';
            let m = /^\{(.+)\}$/.exec(part);
            if (m) { const x = list(m[1]); return x == null ? null : '\\{' + x + '\\}'; }
            m = /^([(⟨])(.+), (.+)([)⟩])$/.exec(part);
            if (!m) return null;
            const a = end(m[2]), b = end(m[3]);
            if (a == null || b == null) return null;
            return (m[1] === '(' ? '\\left(' : '\\left\\langle ') + a + ',\\,' + b + (m[4] === ')' ? '\\right)' : '\\right\\rangle ');
        });
        return out.some(x => x == null) ? null : out.reduce((acc, x, i) => acc + ops[i - 1] + x);
    }

    /** środek ⦃…⦄ / ⦅…⦆: nawias wokół całości i znak na początku zostają @param {string} s @param {string} fid @returns {string|null} */
    function pairTex(s, fid) {
        let d = 0, j = 0;
        if (s[0] === '(') for (; j < s.length; j++) { if (s[j] === '(') d++; else if (s[j] === ')' && --d === 0) break; }
        if (s[0] === '(' && j === s.length - 1) { const r = pieceTex(s.slice(1, -1), fid); return r == null ? null : '\\left(' + r + '\\right)'; }
        return pieceTex(s, fid);
    }

    /** pierwsze miejsce `needle` poza nawiasami; -1, gdy brak @param {string} s @param {string} needle */
    function topIndex(s, needle) {
        for (let i = 0, d = 0; i < s.length; i++) {
            if (OPEN.includes(s[i])) d++; else if (CLOSE.includes(s[i])) d--;
            else if (!d && s.startsWith(needle, i)) return i;
        }
        return -1;
    }

    /** jeden kawałek wzoru → LaTeX; null, gdy parser go nie zna @param {string} p @param {string} fid @returns {string|null} */
    function pieceTex(p, fid) {
        p = p.trim();
        if (!p) return '';
        // „=”, „→” w środku nawiasu (⟦(2x + 1)/2 = x + 0,5⟧) — ten sam podział co krok
        const parts = splitTop(p);
        if (parts.length > 1) { const xs = parts.map(q => pieceTex(q.part, fid)); return xs.some(x => x == null) ? null : parts.map((q, j) => q.sep + xs[j]).join(''); }
        // lim … · lim … — każda granica osobno
        const dot = /^lim\(/.test(p) ? topIndex(p, ' · lim(') : -1;
        if (dot > 0) { const a = pieceTex(p.slice(0, dot), fid), b = pieceTex(p.slice(dot + 3), fid); return a == null || b == null ? null : a + '\\cdot ' + b; }
        if (/^(ℝ|ℂ|ℤ|ℕ|∅|\{)/.test(p) || /^[(⟨][^()⟨⟩]*, [^()⟨⟩]*[)⟩]( [∪∩\\] |$)/.test(p)) { const st = setTex(p, fid); if (st != null) return st; }
        const lim = /^lim\((\w)→([^)]*)\)\s*([\s\S]*)$/.exec(p);
        if (lim) {
            const rest = pieceTex(lim[3], fid);
            return rest == null ? null : '\\lim_{' + lim[1] + '\\to ' + targetTex(lim[2]) + '}' + rest;
        }
        const sig = /^Σ\(([a-z])=([^.]+)\.\.([^)]+)\)\s*([\s\S]*)$/.exec(p);
        if (sig) {
            const lo = pieceTex(sig[2], fid), hi = pieceTex(sig[3], fid), rest = pieceTex(sig[4], fid);
            return lo == null || hi == null || rest == null ? null : '\\sum_{' + sig[1] + '=' + lo + '}^{' + hi + '} ' + rest;
        }
        const prm = /^P\(([^)]+)\)$/.exec(p);
        if (prm) {
            const a = pieceTex(prm[1], fid);
            if (a != null) return 'P_{' + a + '}';
        }
        const det = /^\|([^|; ]+) ([^|; ]+); ([^|; ]+) ([^|; ]+)\|$/.exec(p); // wyznacznik 2×2: |2 3; 1 −1|
        if (det) { const c = det.slice(1).map(x => pieceTex(x, fid)); if (c.every(x => x != null)) return '\\begin{vmatrix}' + c[0] + '&' + c[1] + '\\\\' + c[2] + '&' + c[3] + '\\end{vmatrix}'; }
        if (p[0] === '±' || p[0] === '+') { const r = pieceTex(p.slice(1), fid); return r == null ? null : (p[0] === '+' ? '+' : '\\pm ') + r; }
        if (p[0] === '⟦' && p.indexOf('⟧') === p.length - 1) { const r = pieceTex(p.slice(1, -1), fid); return r == null ? null : '\\htmlData{formula=' + fid + '}{' + r + '}'; }
        // uprość: wynik (dla x ≠ −2, x ≠ 1) — zastrzeżenie dziedziny rysowane obok wyniku
        const dla = /^([\s\S]*\S) \(dla ([^()]+)\)$/.exec(p);
        if (dla) {
            const head = pieceTex(dla[1], fid), conds = dla[2].split(', ').map(c => c.split(' ≠ ').map(x => pieceTex(x, fid)));
            if (head != null && conds.every(c => c.length === 2 && c[0] != null && c[1] != null))
                return head + '\\ \\left(\\text{dla}\\ ' + conds.map(c => c[0] + '\\ne ' + c[1]).join(',\\ ') + '\\right)';
        }
        if (WORD.test(p.replace(FNWORDS, ''))) return null;
        // (n + 4) − n: nawias pierwszej sumy zostaje, choć zbędny — widać, co od czego odejmujemy (licznik − mianownik)
        if (p[0] === '(') {
            let d = 0, j = 0;
            for (; j < p.length; j++) { if (p[j] === '(') d++; else if (p[j] === ')' && --d === 0) break; }
            const inner = p.slice(1, j);
            if (p.startsWith(') − ', j) && / [+−] /.test(inner)) {
                const a = pieceTex(inner, fid), b = pieceTex(p.slice(j + 2), fid);
                if (a != null && b != null) return '\\left(' + a + '\\right)' + b;
            }
        }
        // (x³ − 2x²) + (x − 2), x²(x − 2) + (x − 2): nawias wokół sumy w sumie zostaje (grupowanie wyrazów w pary)
        const terms = []; { let d = 0, st = 0;
            for (let j = 0; j < p.length; j++) {
                if (OPEN.includes(p[j])) d++; else if (CLOSE.includes(p[j])) d--;
                else if (!d && j && (p.startsWith(' + ', j) || p.startsWith(' − ', j))) { terms.push(p.slice(st, j)); terms.push(p[j + 1]); st = j + 3; j += 2; }
            }
            terms.push(p.slice(st)); }
        const wrapped = (/** @type {string} */ t) => { // cały kawałek w jednym nawiasie, w środku suma
            if (t[0] !== '(' || t[t.length - 1] !== ')') return null;
            let d = 0;
            for (let j = 0; j < t.length - 1; j++) { if (t[j] === '(') d++; else if (t[j] === ')' && --d === 0) return null; }
            return / [+−] /.test(t.slice(1, -1)) ? t.slice(1, -1) : null;
        };
        if (terms.length > 1 && terms.some((t, j) => !(j % 2) && wrapped(t) != null)) {
            const outT = terms.map((t, j) => {
                if (j % 2) return t === '+' ? '+' : '-';
                const w = wrapped(t), r = pieceTex(w != null ? w : t, fid);
                return r == null ? null : w != null ? '\\left(' + r + '\\right)' : r;
            });
            if (outT.every(x => x != null)) return outT.join('');
        }
        // n¹⁰ → n^(10) (tokenizer zna tylko jedną cyfrę ²…⁹), log₄( / log₂³( → log_4( / log_2³(
        p = p.replace(/(?:[⁰¹²³⁴⁵⁶⁷⁸⁹]{2,}|[⁰¹])(?![⁰¹²³⁴⁵⁶⁷⁸⁹]*√)/g, m => '^(' + m.split('').map(ch => '⁰¹²³⁴⁵⁶⁷⁸⁹'.indexOf(ch)).join('') + ')').replace(/ⁿ/g, '^(n)')
            .replace(/log([₀-₉]+)(?=[²³⁴⁵⁶⁷⁸⁹^(])/g, (m, b) => 'log_' + b.split('').map((/** @type {string} */ ch) => ch.charCodeAt(0) - 0x2080).join(''));
        // grupy, których parser nie zna ([…], ⟦…⟧, |…|, aₙ, ∞, Δ), zastępujemy wolną literą i wstawiamy po narysowaniu
        const free = 'qwzjkuyvhgfdsr'.split('').filter(ch => !p.includes(ch));
        /** @type {Record<string, string>} */ const ph = {};
        const hold = (/** @type {string} */ texOut) => { const ch = free.shift(); if (!ch) throw new Error('brak liter'); ph[ch] = texOut; return ch; };
        let s = '', i = 0;
        while (i < p.length) {
            const c = p[i];
            if (c === '⦃' || c === '⦅' || c === '⦇') {
                const j = p.indexOf(c === '⦃' ? '⦄' : c === '⦅' ? '⦆' : '⦈', i), body = j > 0 ? p.slice(i + 1, j) : '', sign = /^[−+] /.exec(body);
                const inner = j > 0 ? pairTex(sign ? body.slice(2) : body, fid) : null;
                if (inner == null) return null;
                if (sign) s += sign[0][0] === '−' ? '-' : '+'; // znak przed kolorem: w środku grupy MathLive gubi odstępy działania
                s += hold('\\htmlData{pair=' + (c === '⦃' ? 'a' : c === '⦅' ? 'b' : 'c') + '}{' + inner + '}'); i = j + 1; continue;
            }
            if (c === '⟪') { // fragment ze szczegółami: klikalny (data-detail), szczegóły w liniach ↳n
                const m = /^⟪(\d+)\|/.exec(p.slice(i)); let d = 0, j = i;
                for (; j < p.length; j++) { if (OPEN.includes(p[j])) d++; else if (CLOSE.includes(p[j]) && --d === 0) break; }
                const inner = pieceTex(p.slice(i + (m ? m[0].length : 1), j), fid);
                if (inner == null) return null;
                s += hold('\\htmlData{detail=' + (m ? m[1] : '0') + '}{' + inner + '}');
                i = j + 1; continue;
            }
            if (c === '[' || c === '⟦') {
                let d = 0, j = i;
                for (; j < p.length; j++) { if (OPEN.includes(p[j])) d++; else if (CLOSE.includes(p[j]) && --d === 0) break; }
                if (c === '[' && p[i + 1] === '[') {
                    const mTex = matrixToLatex(p.slice(i, j + 1), (cell) => pieceTex(cell, fid));
                    if (mTex != null) { s += hold(mTex); i = j + 1; continue; }
                }
                const inner = pieceTex(p.slice(i + 1, j), fid);
                if (inner == null) return null;
                s += hold(c === '[' ? '\\left[' + inner + '\\right]' : '\\htmlData{formula=' + fid + '}{' + inner + '}');
                i = j + 1; continue;
            }
            if (c === '%') { s += hold('\\%'); i++; continue; } // 100% — znak procentu po liczbie
            if (c === '|') {
                const j = p.indexOf('|', i + 1), inner = j > 0 ? pieceTex(p.slice(i + 1, j), fid) : null;
                if (inner == null) return null;
                s += hold('\\left|' + inner + '\\right|'); i = j + 1; continue;
            }
            if (/[a-zA-Z]/.test(c) && SUBS[/** @type {'ₙ'} */ (p[i + 1])]) {
                let j = i + 1, sub = '';
                while (SUBS[/** @type {'ₙ'} */ (p[j])]) sub += SUBS[/** @type {'ₙ'} */ (p[j++])];
                s += hold(c + '_{' + sub + '}'); i = j; continue;
            }
            if (/[A-Z]/.test(c) && p[i + 1] === '_' && /[a-z0-9]/.test(p[i + 2] || '') && !/[a-zA-Z]/.test(p[i - 1] || '')) {
                s += hold(c + '_{' + p[i + 2] + '}'); i += 3; continue;
            }
            if (c === '^' && p[i + 1] === 'T' && !/[a-zA-Z]/.test(p[i + 2] || '')) {
                s += '^' + hold('T'); i += 2; continue;
            }
            if (c === '∞') { s += hold('\\infty '); i++; continue; }
            if (c === '…') { s += hold('\\ldots '); i++; continue; }
            if ((c === 'C' || c === 'V') && p[i + 1] === '(' && !/[a-zA-Z]/.test(p[i - 1] || '')) { // C(n; k) — symbol Newtona, V(n; k) — wariacje
                let d = 0, j = i + 1;
                for (; j < p.length; j++) { if (OPEN.includes(p[j])) d++; else if (CLOSE.includes(p[j]) && --d === 0) break; }
                const body = p.slice(i + 2, j), semi = topIndex(body, '; ');
                if (semi > 0) {
                    const a = pieceTex(body.slice(0, semi), fid), b = pieceTex(body.slice(semi + 2), fid);
                    if (a == null || b == null) return null;
                    s += hold(c === 'C' ? '\\binom{' + a + '}{' + b + '}' : 'V_{' + a + '}^{' + b + '}'); i = j + 1; continue;
                }
            }
            // Re(z), Im(z), arg(z), conj(z), det(A), tr(A), rząd(A) — funkcje zespolone i macierzowe
            const cfn = /^(Re|Im|arg|conj|det|tr|rząd)\(/.exec(p.slice(i));
            if (cfn && !/[a-zA-Ząćęłńóśźż]/.test(p[i - 1] || '')) {
                let d = 0, j = i + cfn[0].length - 1;
                for (; j < p.length; j++) { if (p[j] === '(') d++; else if (p[j] === ')' && --d === 0) break; }
                const innerSrc = p.slice(i + cfn[0].length, j).trim();
                const inner = pieceTex(innerSrc, fid);
                if (inner == null) return null;
                const isMatArg = innerSrc.startsWith('[[');
                if (cfn[1] === 'conj') s += hold('\\overline{' + inner + '}');
                else if (cfn[1] === 'det') s += hold(isMatArg ? '\\det' + inner : '\\det\\left(' + inner + '\\right)');
                else s += hold(isMatArg ? '\\operatorname{' + cfn[1] + '}' + inner : '\\operatorname{' + cfn[1] + '}\\left(' + inner + '\\right)');
                i = j + 1; continue;
            }
            // f(x), F(1), f′(t), f‴(x), f⁽⁴⁾(x) — zapis funkcji, nie iloczyn f·x
            const fx = /^([fghA-Z])(′|″|‴|⁽[⁴⁵⁶]⁾)?\(/.exec(p.slice(i)) // f(x), F(1), W(x) — zapis funkcji
                || (i === 0 && /^(y)(′|″)?\((?=[−-]?[\d.,π/]+\)\s*$)/.exec(p)) // y(0), y′(0) jako cały kawałek przed „=” — warunek początkowy (C4d); 2y(3), x + y(3) to iloczyn
                || /^(y)(′|″)\((?=[−-]?[\d.,π/]+\))/.exec(p.slice(i)); // y′(0): prim przed nawiasem nigdy nie jest iloczynem
            if (fx && !/[a-zA-Z]/.test(p[i - 1] || '')) {
                let d = 0, j = i + fx[0].length - 1;
                for (; j < p.length; j++) { if (p[j] === '(') d++; else if (p[j] === ')' && --d === 0) break; }
                const inner = pieceTex(p.slice(i + fx[0].length, j), fid);
                if (inner == null) return null;
                const pMap = { '′': '\\prime', '″': '\\prime\\prime', '‴': '\\prime\\prime\\prime', '⁽⁴⁾': '(4)', '⁽⁵⁾': '(5)', '⁽⁶⁾': '(6)' };
                const supP = fx[2] ? '^{' + pMap[/** @type {'′'} */ (fx[2])] + '}' : '';
                s += hold(fx[1] + supP + '\\left(' + inner + '\\right)'); i = j + 1; continue;
            }
            if (/[A-Z]/.test(c) && !/[a-zA-Z]/.test(p[i + 1] || '')) { s += hold(c); i++; continue; } // L, P (lewa/prawa strona)
            if (c === '∫') { // ∫ … dx (do najbliższego „ dx” na tym samym poziomie); ∫(0→1) … dx — z granicami
                const m = /^∫(?:\(([^→)]*)→([^)]*)\))?\s*([\s\S]*?)\s+d([a-z])(?![a-z])/.exec(p.slice(i)), inner = m && pieceTex(m[3], fid);
                if (!m || inner == null) return null;
                const lo = m[1] != null ? pieceTex(m[1], fid) : '', hi = m[2] != null ? pieceTex(m[2], fid) : '';
                if (lo == null || hi == null) return null;
                const lim = m[1] != null ? '_{' + lo + '}^{' + hi + '}' : '';
                // ∫ (x + 1) dx: nawias wokół sumy zostaje (rysunek zewnętrzny nawias zdejmuje, a tu bez niego dx mnożyłoby tylko ostatni składnik)
                const body = m[3].trim(), core = body.slice(1, -1), sum = body[0] === '(' && body.slice(-1) === ')' && !/^[^(]*\)/.test(core) && (topIndex(core, ' + ') > 0 || topIndex(core, ' − ') > 0);
                s += hold('\\int' + lim + ' ' + (sum && !wrappedTex(inner) ? '\\left(' + inner + '\\right)' : inner) + '\\,d' + m[4]); i += m[0].length; continue;
            }
            if (c === 'd' && /^d[a-z](?![a-z])/.test(p.slice(i)) && !/[a-zA-Z]/.test(p[i - 1] || '')) { s += hold((i ? '\\,' : '') + 'd' + p[i + 1]); i += 2; continue; } // dx, dv — różniczka, nie d·x
            if (c === '⁺' || c === '⁻') { s += '^' + hold(c === '⁺' ? '+' : '-'); i++; continue; }
            if (c === 'Δ') { s += hold('\\Delta '); i++; continue; }
            if (c === 'φ') { s += hold('\\varphi '); i++; continue; }
            if (c === 'θ') { s += hold('\\theta '); i++; continue; }
            if (c === '′') { s += '^' + hold('\\prime'); i++; continue; }
            if (c === '″') { s += '^' + hold('\\prime\\prime'); i++; continue; } // y″ (C4d)
            if (c === 'μ') { s += hold('\\mu '); i++; continue; } // czynnik całkujący μ (C4d)
            s += c; i++;
        }
        let out;
        try { out = node(S._core.parse(s)); } catch { return null; }
        // kolorowy fragment pod potęgą: (⟦A^B⟧)^C — parser widzi literę bez nawiasu, więc nawias wraca tu; bez niego
        // MathLive rysował A^B^C z wykładnikiem B poza kolorem (zrzut Mateusza 2026-12-05)
        const needsParen = (/** @type {string} */ t) => /^\\htmlData\{(?:formula|pair|detail)=/.test(t) && /[\^+\-]|\\cdot|\\frac/.test(t.slice(t.indexOf('}{') + 2, -1));
        return out.replace(/(^|[^\\a-zA-Z])([a-z])(?![a-zA-Z])(?=(\^)?)/g, (m, pre, ch, up) => ph[ch] == null ? m
            : pre + (up && needsParen(ph[ch]) ? '\\left(' + ph[ch] + '\\right)' : ph[ch]));
    }

    const SHORT = /^(?:do|od|na|to|po|ze|że|i|bo|w|z|o|oraz|lub|czy|gdy)$/i;
    /** zdanie ze wzorami („licznik n² + n − 1 jest dodatni”, „mnożę przez 4/7”): słowa tekstem, wzory rysunkiem;
     * null, gdy nie ma w nim wzoru @param {string} p @param {string} fid @returns {string|null} */
    function mixedTex(p, fid) {
        const isWord = (/** @type {string} */ t) => { const w = t.replace(/^[„(]|[”),.;:]$/g, ''); return /^[a-ząćęłńóśźż]+$/i.test(w) && !new RegExp('^(?:' + FN_ALT + '|lim)$').test(w) && (w.length > 2 || SHORT.test(w)); };
        /** @type {{word: boolean, toks: string[]}[]} */ const runs = [];
        for (const t of p.trim().split(/\s+/)) { const w = isWord(t), last = runs[runs.length - 1]; if (last && last.word === w) last.toks.push(t); else runs.push({ word: w, toks: [t] }); }
        let math = false;
        const out = runs.map(r => { const t = r.toks.join(' '), x = r.word ? null : pieceTex(t, fid); if (x != null) math = true; return x != null ? x : textTex(t.replace(/⟪\d+\|/g, '').replace(/[⟦⟧⦃⦄⦅⦆⦇⦈⟫]/g, '')); });
        return math ? out.join('\\ ') : null;
    }

    /**
     * tekst kroku → kawałki LaTeX ('\n' = nowa linia kroku; każdy kawałek z własnym znakiem na początku, żeby długi krok zawijał się
     * między „=” jak na kartce) @param {string} math @param {string} [fid] id wzoru z ⟦…⟧
     * @returns {string[]}
     */
    function stepToLatex(math, fid) {
        const plain = String(math || '').replace(/((?:sin|cos)\((?:[^()]|\([^()]*\))*(?:\d|\([^()]*\))) rad\)/g, '$1)');
        RADIANS = plain !== String(math || '');
        try { return linesToLatex(plain, fid); } finally { RADIANS = false; }
    }
    /** czy pierwszy „\\left(” zamyka się dopiero na końcu, czyli jeden nawias obejmuje całość @param {string} tex */
    function wrappedTex(tex) {
        let d = 0;
        for (const m of tex.matchAll(/\\(left|right)(?![a-z])/g)) { d += m[1] === 'left' ? 1 : -1; if (!d) return tex.startsWith('\\left(') && /^\\right\)$/.test(tex.slice(m.index)); }
        return false;
    }
    /** @param {string} math @param {string} [fid] @returns {string[]} */
    function linesToLatex(math, fid) {
        if (!S || !math) return [];
        let k = 0; // fragmenty ⟪…⟫ numerowane po kolei w kroku: n-ty ⟪ ↔ linie „↳n …”
        const numbered = String(math).replace(/⟪/g, () => '⟪' + (++k) + '|');
        // kolejna linia kroku (x₁ …, x₂ …) zaczyna się od '\n' — rysunek łamie tam wiersz; „↳n …” = linia szczegółów (znacznik '\n↳n')
        return numbered.split('\n').flatMap((rawLine, li) => {
            const det = /^↳(\d+) /.exec(rawLine), lineText = det ? rawLine.slice(det[0].length) : rawLine;
            /** @type {string[]} */ const out = [];
            const lead = li && lineText.startsWith('= '); // wiersz „= …” (jedna postać na wiersz): znak równości na początku wiersza
            let glue = false; // [EN] „, aₙ” / „, r” po przecinku to nazwa — zawijanie nie oderwie jej od „= wartość”
            const rows = splitRows(lineText);
            if (rows) try { // [EN] etap klamry: wiersze „…; …” w kroku (układ, funkcja z kilku wzorów) = klamra, jak w polu
                out.push(rowsTex(rows, null, textTex, (t) => { const x = pieceTex(t, fid || ''); if (x == null) throw new Error('row'); return x; }));
                return li ? ['\n'].concat(out) : out;
            } catch { /* wiersz nie do narysowania — zwykły podział niżej */ }
            for (const { sep, part } of splitTop(lead ? lineText.slice(2) : lineText)) {
                let t = null;
                try { t = withPeriodic(part, (q) => pieceTex(q, fid || '')); } catch { t = null; } // za dużo grup na litery zastępcze — kawałek tekstem
                if (t == null) try { t = mixedTex(part, fid || ''); } catch { t = null; }
                const body = t != null ? t : textTex(part.replace(/⟪\d+\|/g, '').replace(/[⟦⟧⦃⦄⦅⦆⦇⦈⟫]/g, ''));
                // przecinek, dwukropek i średnik zostają przy poprzednim kawałku (zawijanie nie zostawi ich na początku linii)
                const punct = /^[,:;]/.test(sep) && out.length ? sep[0] : '';
                if (punct) out[out.length - 1] += punct === ':' ? '{:}' : punct; // {:} — dwukropek bez odstępów relacji
                // ✓ przy wyniku; po nazwie jej wartość; „→ ∞” przy tym, co dąży
                if (out.length && (sep === SEPS[SEPS.length - 1][1] || glue || /^[−-]?[±]?∞$/.test(part.trim()))) { out[out.length - 1] += sep + body; glue = false; continue; }
                out.push((punct ? sep.slice(1).replace(/^\\quad |^\\ /, '') : sep) + body);
                glue = (punct === ',' || out.length === 1) && /^[A-Za-zΔ][₀-₉ₙₖ]*$/.test(part.trim());
            }
            if (lead && out.length) out[0] = '=' + out[0];
            return det ? ['\n↳' + det[1]].concat(out) : li ? ['\n'].concat(out) : out;
        });
    }

    /**
     * drzewo kroku natywnego → LaTeX; ścieżki wskazują węzły jak w solution-model (nodeAt)
     * @param {any} tree @param {{gdzie?: number[][], regułaGdzie?: number[], fid?: string}} [o] @returns {string}
     */
    function treeToLatex(tree, o = {}) {
        const M = g.MATM0_SOLUTION || (typeof module !== 'undefined' && module.exports ? require('./solution-model.js') : null);
        const m = new Map();
        // kilka zmienionych miejsc: na zmianę fiolet i drugi kolor, żeby było widać, co skąd (jak dawne ⦃⦄ ⦅⦆)
        (o.gdzie || []).forEach((p, i) => { const x = M.nodeAt(tree, p); if (x) m.set(x, i % 2 ? 'pair=b' : 'pair=a'); });
        if (o.regułaGdzie) { const x = M.nodeAt(tree, o.regułaGdzie); if (x) m.set(x, 'formula=' + (o.fid || '')); }
        const prev = MARK, prevAt = AT;
        MARK = m.size ? m : null; AT = null;
        try { return node(tree); } finally { MARK = prev; AT = prevAt; }
    }

    /**
     * Rysunek bez maleńkich znaków (2026-12-12): MathLive, jak TeX, zmniejsza licznik i mianownik ułamka w ułamku do 0,7,
     * a ułamek albo potęgę w potędze do 0,5 — na telefonie maleńkie przy wolnym miejscu. Zasada: ułamek nie zmniejsza
     * swojego wnętrza (\dfrac poza indeksami, \scriptstyle w indeksie), a indeks w indeksie zostaje mały (0,7), nie maleńki.
     * Gdy zabraknie miejsca, całość równo zmniejsza dopasowanie skali (_fitCalcFormula). Stopień pierwiastka zostaje jak w TeX.
     * @param {string} tex @returns {string}
     */
    function keepSize(tex) {
        if (!tex || !/\\frac|\\binom|[\^_]/.test(tex)) return tex;
        const re = /\\(?:[a-zA-Z]+|.)|[\s\S]/g;
        const frames = [{ script: false, args: 0 }];
        let out = '', next = '', m;
        while ((m = re.exec(tex))) {
            const t = m[0], top = frames[frames.length - 1];
            if (/^\\(?:text|textrm|textbf|textit|mbox)$/.test(t) && tex[re.lastIndex] === '{') { // [EN] tekst przepisany bez zmian
                let d = 0, j = re.lastIndex;
                do { if (tex[j] === '\\') j++; else if (tex[j] === '{') d++; else if (tex[j] === '}') d--; j++; } while (d && j < tex.length);
                out += t + tex.slice(re.lastIndex, j); re.lastIndex = j; next = ''; continue;
            }
            if (t === '\\frac' || t === '\\binom') {
                if (top.script) { out += t; top.args = 2; } else out += '\\d' + t.slice(1);
                next = ''; continue;
            }
            if (t === '^' || t === '_') { out += t; next = 'script'; continue; }
            if (t === '{') {
                const arg = top.args > 0 && !next, script = next === 'script' || top.script;
                if (arg) top.args--;
                out += t + ((arg || (next === 'script' && top.script)) ? '\\scriptstyle ' : '');
                frames.push({ script: script, args: 0 });
                next = ''; continue;
            }
            if (t === '}') { if (frames.length > 1) frames.pop(); out += t; next = ''; continue; }
            if (next === 'script' && top.script && !/^\s$/.test(t)) { out += '{\\scriptstyle ' + t + '}'; next = ''; continue; } // x^{2^3}
            if (!/^\s$/.test(t)) { next = ''; top.args = 0; }
            out += t;
        }
        return out;
    }

    const API = { cmdRuns: cmdRuns, splitRel: splitRel, exprToLatex: exprToLatex, tailToLatex: tailToLatex, stepToLatex: stepToLatex, treeToLatex: treeToLatex, keepSize: keepSize };
    g.MATM0_TEX = API;
    if (typeof module !== 'undefined' && module.exports) module.exports = API;
})();
