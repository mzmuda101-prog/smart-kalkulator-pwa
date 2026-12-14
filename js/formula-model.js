// @ts-check
(function () {
    'use strict';
    // Jedno drzewo kontenerów (gałęzi) i legalnych przystanków kursora dla rysunku wzoru
    // (wzorowane na modelu Atom/Branch z MathLive/MathField, bez narzutu <math-field>).
    // Czysty JS, zero DOM — używa app.js (strzałki, lupka, podświetlenie aktywnego klocka)
    // i testuje test/formula-model.js (niezmienniki na wszystkich parach A wewnątrz B).
    const g = /** @type {any} */ (typeof window !== 'undefined' ? window : globalThis);
    /** @type {any} */ let S = g.MATM0_STEPS, L = g.MATM0_LIMITS, D = g.MATM0_CALC;
    if (typeof module !== 'undefined' && module.exports && !S) {
        S = require('./math-steps.js'); D = require('./math-calculus.js'); L = require('./math-limits.js');
    }

    /** @type {Record<string, string>} */
    const DERIV_FOLD_PL = { ą: 'a', ć: 'c', ę: 'e', ł: 'l', ń: 'n', ó: 'o', ś: 's', ź: 'z', ż: 'z' };
    const DERIV_ORD_RE = '(?:pierwsza|pierwszego\\s+rzedu|first|druga|drugiego\\s+rzedu|second|trzecia|trzeciego\\s+rzedu|third|czwarta|czwartego\\s+rzedu|fourth|piata|piatego\\s+rzedu|fifth|szosta|szostego\\s+rzedu|sixth)';
    const DERIV_H5_RE = new RegExp('^\\s*(?:oblicz\\s+)?(' + DERIV_ORD_RE + '\\s+)?(?:pochodna|derivative|diff)(?:\\s+funkcji)?(?:\\s+z\\s+definicji)?(?:\\s+of)?(?:\\s+z(?=\\s))?\\s*');
    const DERIV_O1_RE = new RegExp('^' + DERIV_ORD_RE + '\\s+');
    /** Pozycja ciała pochodnej w s: po nagłówku (d^n/dx^n, pochodna …) i przed ogonem (w x=a, po x).
     * @param {string} s @param {string} bodySrc */
    function derivBodyIdx(s, bodySrc) {
        const low = s.toLowerCase().replace(/[ąćęłńóśźż]/g, ch => DERIV_FOLD_PL[ch]);
        const target = bodySrc.toLowerCase().replace(/[ąćęłńóśźż]/g, ch => DERIV_FOLD_PL[ch]);
        let start = 0, end = low.length, allowTail = false, allowBy = false;
        const h2 = /^\s*d\^\d+\/d[a-z]\^\d+(?:\s+|(?=\())/.exec(low);
        const h3 = /^\s*d\/d[a-z]\s+/.exec(low);
        const h4 = /^\s*f\s*(?:\(\s*[a-z]\s*\)\s*=\s*|['′]\s*\([^)]*\)\s+(?:dla|gdy|for)\s+f\s*\(\s*[a-z]\s*\)\s*=\s*)/.exec(low);
        const h5 = DERIV_H5_RE.exec(low);
        const h1 = /^\s*\(/.exec(low);
        if (h2) { start = h2[0].length; allowTail = true; }
        else if (h3) { start = h3[0].length; }
        else if (h4) {
            start = h4[0].length;
            const tF = /\s*[,;]\s*f\s*['′]\s*\([^)]*\)\s*$/.exec(low.slice(start));
            if (tF) end = start + tF.index;
        } else if (h5) {
            start = h5[0].length;
            allowTail = true;
            allowBy = true;
            if (!h5[1]) {
                const rest = low.slice(start);
                const o1 = DERIV_O1_RE.exec(rest);
                if (o1) {
                    start += o1[0].length;
                    const z1 = /^z\s+(?![+*\/^·×÷=]|[−-]\s)/.exec(low.slice(start));
                    if (z1) start += z1[0].length;
                } else {
                    const o2 = /^(?:rzedu|of\s+order)\s+\d+(?:\s+(?:z|of))?\s+/.exec(rest);
                    if (o2) start += o2[0].length;
                }
            }
        } else if (h1) {
            start = h1[0].length;
            const t1 = /\)\s*['′]\s*$/.exec(low);
            if (t1) end = t1.index;
        }
        if (allowTail) {
            for (let k = 0; k < 2; k++) {
                const seg = low.slice(start, end);
                const pt = /\s+(?:w\s+punkcie|w|dla|at)\s+(?:[a-z]\s*=\s*)?(?:[-−]?[\dπ.,/]+|pi(?:\/\d+)?)\s*$/.exec(seg);
                if (pt) { end = start + pt.index; continue; }
                const by = allowBy ? /\s+(?:po|wzgledem|with respect to)\s+[a-z]\s*$/.exec(seg) : null;
                if (by) { end = start + by.index; continue; }
                break;
            }
        }
        const idx = low.indexOf(target, start);
        return idx >= start && idx + target.length <= end ? idx : -1;
    }

    const SLOT = '\u25A1'; // □
    const OPEN = '([{⟦⟨⦃⦅⦇⟪', CLOSE = ')]}⟧⟩⦄⦆⦈⟫';
    const REL_RE = /<=|>=|[<>≤≥=≠]/g;

    /**
     * @typedef {{
     *   id: number,
     *   kind: string,
     *   inStart: number,
     *   inEnd: number,
     *   outStart: number,
     *   outEnd: number,
     *   parentId: number,
     *   bare: boolean
     * }} Scope
     *
     * @typedef {{
     *   pos: number,
     *   end: number,
     *   scopeId: number,
     *   exit: boolean,
     *   slot: boolean,
     *   unit?: boolean,
     *   anchorAt: [number, number] | null,
     *   anchorSide?: 0 | 1,
     *   anchorAtom?: boolean
     * }} Stop
     *
     * @typedef {{
     *   raw: string,
     *   scopes: Scope[],
     *   stops: Stop[],
     *   units: Array<[number, number]>
     * }} FormulaModel
     */

    // [EN] Szablon ułamka po ×/:/÷ z klawisza □/□ albo 1/□: ((a)/(b)) i (1/(b)) mają zewnętrzny nawias tylko dla parsera.
    const tplFrac = (/** @type {any} */ n) => !!(n && n.k === 'div' && !n.colon && n.b.paren && (n.a.paren || (n.a.k === 'num' && n.a.v.n === 1n && n.a.v.d === 1n && !n.a.dec)));

    /** @param {any} n @param {boolean} [skipPp] @returns {[number, number] | null} */
    function span(n, skipPp) {
        if (!n || typeof n !== 'object' || !n.k) return null;
        let a = Infinity, b = -Infinity;
        for (const r of [n.at, skipPp ? null : n.pp, n.ps, span(n.a), span(n.b)]) {
            if (r) { a = Math.min(a, r[0]); b = Math.max(b, r[1]); }
        }
        return a <= b ? [a, b] : null;
    }

    /** @param {any} n @param {number} base */
    function shiftAt(n, base) {
        if (!n || typeof n !== 'object') return n;
        for (const key of ['at', 'pp', 'ps']) if (n[key]) n[key] = [n[key][0] + base, n[key][1] + base];
        if (n.pps) n.pps = n.pps.map((/** @type {number[]} */ r) => [r[0] + base, r[1] + base]);
        shiftAt(n.a, base); shiftAt(n.b, base);
        return n;
    }

    /** Szuka pojedynczego znaku relacji na poziomie 0 nawiasów (jak expr-to-latex). @param {string} s */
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
                } else if (c === '=' || c === '<' || c === '>' || c === '≤' || c === '≥') {
                    if (hit) return null;
                    hit = { idx: i, len: 1, op: c };
                }
            }
        }
        return hit;
    }

    /** @param {string} s @returns {{a: number, t: string}[]|null} */
    function splitRows(s) {
        /** @type {{a: number, t: string}[]} */ const out = [];
        let d = 0, bars = 0, start = 0;
        for (let i = 0; i < s.length; i++) {
            const c = s[i];
            if (OPEN.includes(c)) d++;
            else if (CLOSE.includes(c)) d--;
            else if (c === '|') bars++;
            else if (c === ';' && d === 0 && bars % 2 === 0) { out.push({ a: start, t: s.slice(start, i) }); start = i + 1; }
        }
        out.push({ a: start, t: s.slice(start) });
        return out.length > 1 && out.length <= 6 ? out : null;
    }

    // [EN] Funkcje nieznane parserowi symbolicznemu oraz jednostki fizyczne (jak expr-to-latex)
    const NON_SYM_FN = /(?:^|[^a-zA-Z]|(?<![a-zA-Z])[xyzntkab])(?:round|floor|ceil|min|max|avg|sum|mediana|median|odchylenie|wariancja|nwd|nww)\s*\(/i;
    const UNIT_RE = /(?:^|[\d\s/·*])(?:kg|mg|dg|dkg|km|cm|mm|dm|um|nm|ml|dl|cl|hl|kWh|MWh|kW|MW|GW|mW|Hz|kHz|MHz|GHz|Pa|hPa|kPa|MPa|bar|mbar|psi|atm|kN|mN|mV|kV|mA|kA|ohm|kohm|mohm|Ω|kΩ|MΩ|cup|cups|tbsp|tsp|floz|pint|pints|szklanka|szklanki|szklanek|łyżka|łyżki|łyżek|łyżeczka|łyżeczki|łyżeczek|mph|kph|kmh|lb|lbs|oz|ft|yd|mi|min|sek|sec|ms|dni|tyg|lat|px|pt|dpi|ppi|MiB|GiB|KiB|MB|GB|KB|TB|zł|pln|eur|usd|gbp|chf)(?![a-ząćęłńóśźż]|\s*\()/i;
    const MIXED_RE = /^\s*(-?\s*)(\d+)\s+(\d+)\s*\/\s*(\d+)\s*$/;

    /**
     * Buduje model kontenerów (scopes) i legalnych przystanków (stops) dla zapisu w polu.
     * Zwraca null, gdy zapis nie jest parsowalnym rysunkiem wzoru (wtedy działa tekst / fallback DOM).
     * @param {string} raw
     * @returns {FormulaModel | null}
     */
    function build(raw) {
        if (!S || !raw || !String(raw).trim()) return null;
        const orig = String(raw);
        if (NON_SYM_FN.test(orig) || UNIT_RE.test(orig)) return null;

        /** @type {string[]} */ const slotTokens = [];
        /** @type {number[]} */ const slotAt = [];
        /** @type {Set<string>} */ const slotSet = new Set();
        let src = orig;
        if (src.indexOf(SLOT) >= 0) {
            let base = 987654300;
            while (src.indexOf(String(base).slice(0, 7)) >= 0) base += 1000;
            src = src.replace(/\u25A1/g, (_m, off) => {
                const tok = String(base + slotTokens.length);
                slotAt.push(off + slotTokens.length * (tok.length - 1));
                slotTokens.push(tok);
                slotSet.add(tok);
                return tok;
            });
        }

        /** Pozycja w src → pozycja w orig. @param {number} p @returns {number} */
        const AT = (p) => {
            let shift = 0;
            for (let k = 0; k < slotAt.length; k++) {
                const len = slotTokens[k].length;
                if (p >= slotAt[k] + len) shift += len - 1;
                else if (p > slotAt[k]) return slotAt[k] - shift + 1;
            }
            return p - shift;
        };
        /** @param {[number, number] | null} r @returns {[number, number] | null} */
        const mapR = (r) => r ? [AT(r[0]), AT(r[1])] : null;

        /** @type {Scope[]} */ const scopes = [];
        /** @type {Stop[]} */ const stops = [];
        /** @type {Array<[number, number]>} */ const units = [];

        /** @param {string} kind @param {number} inStart @param {number} inEnd @param {number} outStart @param {number} outEnd @param {number} parentId @param {boolean} bare */
        function addScope(kind, inStart, inEnd, outStart, outEnd, parentId, bare) {
            const id = scopes.length;
            scopes.push({ id, kind, inStart, inEnd, outStart, outEnd, parentId, bare });
            return id;
        }
        const rootId = addScope('root', 0, orig.length, 0, orig.length, -1, false);

        /** @param {Stop} st */
        function pushStop(st) {
            const prev = stops.length ? stops[stops.length - 1] : null;
            if (prev) {
                if (prev.pos === st.pos && prev.end === st.end && !!prev.exit === !!st.exit && !!prev.slot === !!st.slot) {
                    // Ten sam przystanek: zostaw bardziej szczegółową kotwicę (atom przy wyjściu lub liść w środku)
                    if (st.anchorAtom && !prev.anchorAtom && st.scopeId === prev.scopeId) {
                        prev.anchorAt = st.anchorAt; prev.anchorSide = st.anchorSide; prev.anchorAtom = true;
                    }
                    return;
                }
                // Dwa wyjścia bare (exit=true) na tej samej pozycji (np. 1/x^2 na poz. 5): zostaje szersze wyjście
                if (prev.pos === st.pos && prev.exit && st.exit && !prev.slot && !st.slot) {
                    stops[stops.length - 1] = st;
                    return;
                }
                // Przystanki rozdzielone samą spacją w tym samym kontenerze (np. „2n| sqrt(n)” i „2n |sqrt(n)”) → jeden przystanek
                if (!prev.slot && !st.slot && !prev.exit && !st.exit && prev.scopeId === st.scopeId &&
                    st.pos > prev.pos && orig.slice(prev.pos, st.pos).trim() === '') {
                    return;
                }
            }
            stops.push(st);
        }

        /** @param {string} s @param {number} base */
        function parseAt(s, base) {
            return shiftAt(S._core.parsePos(s), base);
        }

        /** Czy węzeł jest pojedynczym okienkiem □. @param {any} n */
        function isSlotNode(n) {
            return !!n && n.k === 'num' && n.v && n.v.d === 1n && slotSet.has(String(n.v.n));
        }

        /**
         * Wnętrze gałęzi (kontenera) wokół dziecka n, po zdjęciu 1 warstwy nawiasu szablonu (jeśli ma).
         * @param {any} n @param {boolean} [fromFnArg] nawias już zdjęty z pps przez fnArg (siedzi w n.pp)
         * @returns {{ inStart: number, inEnd: number, outStart: number, outEnd: number, bare: boolean, peel: number } | null}
         */
        function branchRange(n, fromFnArg) {
            if (!n) return null;
            if (fromFnArg) {
                const pr = mapR(n.pp);
                if (pr && orig[pr[0]] === '(' && orig[pr[1] - 1] === ')') {
                    return { inStart: pr[0] + 1, inEnd: pr[1] - 1, outStart: pr[0], outEnd: pr[1], bare: false, peel: 0 };
                }
                const sp = mapR(span(n));
                return sp ? { inStart: sp[0], inEnd: sp[1], outStart: sp[0], outEnd: sp[1], bare: true, peel: 0 } : null;
            }
            if (n.paren && n.pps && n.pps.length) {
                const pr = mapR(n.pps[n.pps.length - 1]);
                if (pr && orig[pr[0]] === '(' && orig[pr[1] - 1] === ')') {
                    return { inStart: pr[0] + 1, inEnd: pr[1] - 1, outStart: pr[0], outEnd: pr[1], bare: false, peel: 1 };
                }
            }
            const sp = mapR(span(n));
            return sp ? { inStart: sp[0], inEnd: sp[1], outStart: sp[0], outEnd: sp[1], bare: true, peel: 0 } : null;
        }

        /**
         * Przechodzi gałąź (np. licznik, mianownik, środek √, wykładnik) w nowym kontenerze.
         * @param {string} kind @param {any} child @param {number} parentId @param {boolean} [fromFnArg] @returns {Scope | null}
         */
        function walkBranch(kind, child, parentId, fromFnArg) {
            const br = branchRange(child, fromFnArg);
            if (!br) return null;
            const scId = addScope(kind, br.inStart, br.inEnd, br.outStart, br.outEnd, parentId, br.bare);
            walkNode(child, scId, br.peel);
            return scopes[scId];
        }

        /** @param {any} n @param {number} scopeId @param {number} [peel] @param {[number, number] | null} [outerOverride] */
        function walkNode(n, scopeId, peel = 0, outerOverride = null) {
            if (!n || typeof n !== 'object') return;
            const total = n.parens || (n.paren ? 1 : 0);
            const vis = Math.max(0, total - peel);
            if (vis > 0 && n.pps && n.pps.length >= vis) {
                // Zewnętrzne widoczne nawiasy użytkownika — każdy otwiera własny kontener paren
                /** @type {Array<{ pr: [number, number], parentId: number }>} */ const stack = [];
                let curScope = scopeId;
                for (let k = vis - 1; k >= 0; k--) {
                    const pr = mapR(n.pps[k]);
                    if (!pr) continue;
                    pushStop({ pos: pr[0], end: pr[0], scopeId: curScope, exit: false, slot: false, anchorAt: pr, anchorSide: 0, anchorAtom: true });
                    stack.push({ pr, parentId: curScope });
                    curScope = addScope('paren', pr[0] + 1, pr[1] - 1, pr[0], pr[1], curScope, false);
                }
                walkInner(n, curScope, null);
                for (let k = stack.length - 1; k >= 0; k--) {
                    const it = stack[k];
                    pushStop({ pos: it.pr[1], end: it.pr[1], scopeId: it.parentId, exit: false, slot: false, anchorAt: it.pr, anchorSide: 1, anchorAtom: true });
                }
                return;
            }
            walkInner(n, scopeId, outerOverride);
        }

        /** @param {any} n @param {number} scopeId @param {[number, number] | null} [outerOverride] */
        function walkInner(n, scopeId, outerOverride = null) {
            const ownSpan = outerOverride || mapR(span(n, true));
            switch (n.k) {
                case 'num': {
                    const r = mapR(n.at);
                    if (!r) return;
                    if (isSlotNode(n)) {
                        pushStop({ pos: r[0], end: r[1], scopeId, exit: false, slot: true, anchorAt: r });
                        return;
                    }
                    for (let p = r[0]; p <= r[1]; p++) {
                        pushStop({ pos: p, end: p, scopeId, exit: false, slot: false, anchorAt: r, anchorSide: p === r[0] ? 0 : p === r[1] ? 1 : undefined });
                    }
                    return;
                }
                case 'var':
                case 'const': {
                    const r = mapR(n.at);
                    if (!r) return;
                    // Stała (pi, π, inf, e) lub litera: przystanki tylko przed i za całym symbolem
                    pushStop({ pos: r[0], end: r[0], scopeId, exit: false, slot: false, anchorAt: r, anchorSide: 0 });
                    pushStop({ pos: r[1], end: r[1], scopeId, exit: false, slot: false, anchorAt: r, anchorSide: 1 });
                    return;
                }
                case 'add':
                case 'sub': {
                    walkNode(n.a, scopeId, 0);
                    walkNode(n.b, scopeId, 0);
                    return;
                }
                case 'mul': {
                    const wA = tplFrac(n.a) && n.a.paren && n.a.pps && n.a.pps.length ? mapR(n.a.pps[n.a.pps.length - 1]) : null;
                    const wB = tplFrac(n.b) && n.b.paren && n.b.pps && n.b.pps.length ? mapR(n.b.pps[n.b.pps.length - 1]) : null;
                    walkNode(n.a, scopeId, wA ? 1 : 0, wA);
                    walkNode(n.b, scopeId, wB ? 1 : 0, wB);
                    return;
                }
                case 'neg': {
                    // −2(…)/(…) rysuje minus w liczniku
                    if (n.a.k === 'div' && !n.a.paren && !n.a.colon && n.a.a.k === 'mul' && !n.a.a.paren && n.a.a.a.k === 'num') {
                        if (ownSpan) pushStop({ pos: ownSpan[0], end: ownSpan[0], scopeId, exit: false, slot: false, anchorAt: ownSpan, anchorSide: 0, anchorAtom: true });
                        const nBr = branchRange(n.a.a, false);
                        if (nBr && ownSpan) {
                            const nSc = addScope('numer', ownSpan[0], nBr.inEnd, ownSpan[0], nBr.outEnd, scopeId, nBr.bare);
                            pushStop({ pos: ownSpan[0], end: ownSpan[0], scopeId: nSc, exit: false, slot: false, anchorAt: ownSpan, anchorSide: 0 });
                            walkNode(n.a.a, nSc, nBr.peel);
                        }
                        const dSc = walkBranch('denom', n.a.b, scopeId, false);
                        if (ownSpan) pushStop({ pos: ownSpan[1], end: ownSpan[1], scopeId, exit: !!(dSc && dSc.bare), slot: false, anchorAt: ownSpan, anchorSide: 1, anchorAtom: true });
                        return;
                    }
                    const ps = mapR(n.ps);
                    if (ps) pushStop({ pos: ps[0], end: ps[0], scopeId, exit: false, slot: false, anchorAt: ownSpan || ps, anchorSide: 0 });
                    walkNode(n.a, scopeId, 0);
                    return;
                }
                case 'div': {
                    if (n.colon) {
                        const wA = tplFrac(n.a) && n.a.paren && n.a.pps && n.a.pps.length ? mapR(n.a.pps[n.a.pps.length - 1]) : null;
                        const wB = tplFrac(n.b) && n.b.paren && n.b.pps && n.b.pps.length ? mapR(n.b.pps[n.b.pps.length - 1]) : null;
                        walkNode(n.a, scopeId, wA ? 1 : 0, wA);
                        walkNode(n.b, scopeId, wB ? 1 : 0, wB);
                        return;
                    }
                    // a/b · (c)/d — dwa ułamki obok siebie
                    if (n.a.k === 'mul' && !n.a.paren && !n.a.implicit && n.a.b.paren && n.a.a.k === 'div' && !n.a.a.colon) {
                        walkNode(n.a.a, scopeId, 0);
                        const bSpan = mapR(span(n.a.b)), dSpan = mapR(span(n.b));
                        const f2 = bSpan && dSpan ? /** @type {[number, number]} */ ([bSpan[0], dSpan[1]]) : ownSpan;
                        if (f2) pushStop({ pos: f2[0], end: f2[0], scopeId, exit: false, slot: false, anchorAt: f2, anchorSide: 0, anchorAtom: true });
                        walkBranch('numer', n.a.b, scopeId, false);
                        const dSc = walkBranch('denom', n.b, scopeId, false);
                        if (f2) pushStop({ pos: f2[1], end: f2[1], scopeId, exit: !!(dSc && dSc.bare), slot: false, anchorAt: f2, anchorSide: 1, anchorAtom: true });
                        return;
                    }
                    if (ownSpan) pushStop({ pos: ownSpan[0], end: ownSpan[0], scopeId, exit: false, slot: false, anchorAt: ownSpan, anchorSide: 0, anchorAtom: true });
                    walkBranch('numer', n.a, scopeId, false);
                    const dSc = walkBranch('denom', n.b, scopeId, false);
                    if (ownSpan) pushStop({ pos: ownSpan[1], end: ownSpan[1], scopeId, exit: !!(dSc && dSc.bare), slot: false, anchorAt: ownSpan, anchorSide: 1, anchorAtom: true });
                    return;
                }
                case 'sqrt': {
                    if (ownSpan) pushStop({ pos: ownSpan[0], end: ownSpan[0], scopeId, exit: false, slot: false, anchorAt: ownSpan, anchorSide: 0, anchorAtom: true });
                    const rSc = walkBranch('rad', n.a, scopeId, false);
                    if (ownSpan) pushStop({ pos: ownSpan[1], end: ownSpan[1], scopeId, exit: !!(rSc && rSc.bare), slot: false, anchorAt: ownSpan, anchorSide: 1, anchorAtom: true });
                    return;
                }
                case 'abs': {
                    if (ownSpan) pushStop({ pos: ownSpan[0], end: ownSpan[0], scopeId, exit: false, slot: false, anchorAt: ownSpan, anchorSide: 0, anchorAtom: true });
                    let aSc = null;
                    if (ownSpan && orig[ownSpan[0]] === '|' && orig[ownSpan[1] - 1] === '|') {
                        const scId = addScope('abs', ownSpan[0] + 1, ownSpan[1] - 1, ownSpan[0], ownSpan[1], scopeId, false);
                        walkNode(n.a, scId, 0);
                        aSc = scopes[scId];
                    } else {
                        aSc = walkBranch('abs', n.a, scopeId, true);
                    }
                    if (ownSpan) pushStop({ pos: ownSpan[1], end: ownSpan[1], scopeId, exit: !!(aSc && aSc.bare), slot: false, anchorAt: ownSpan, anchorSide: 1, anchorAtom: true });
                    return;
                }
                case 'idx': {
                    walkNode(n.a, scopeId, 0);
                    const sSc = walkBranch('sub', n.b, scopeId, false);
                    if (ownSpan) pushStop({ pos: ownSpan[1], end: ownSpan[1], scopeId, exit: !!(sSc && sSc.bare), slot: false, anchorAt: ownSpan, anchorSide: 1, anchorAtom: true });
                    return;
                }
                case 'fact': {
                    walkNode(n.a, scopeId, 0);
                    if (ownSpan) pushStop({ pos: ownSpan[1], end: ownSpan[1], scopeId, exit: false, slot: false, anchorAt: ownSpan, anchorSide: 1, anchorAtom: true });
                    return;
                }
                case 'pow': {
                    const e = n.b;
                    // ∛u, ∜u (parser: u^(1/d))
                    if (e.k === 'num' && e.v.n === 1n && e.v.d > 1n && e.v.d <= 9n && !e.dec) {
                        if (ownSpan) pushStop({ pos: ownSpan[0], end: ownSpan[0], scopeId, exit: false, slot: false, anchorAt: ownSpan, anchorSide: 0, anchorAtom: true });
                        const rSc = walkBranch('rad', n.a, scopeId, false);
                        if (ownSpan) pushStop({ pos: ownSpan[1], end: ownSpan[1], scopeId, exit: !!(rSc && rSc.bare), slot: false, anchorAt: ownSpan, anchorSide: 1, anchorAtom: true });
                        return;
                    }
                    // (a)^(1/(n)) z klawisza ⁿ√□ — !e.a.paren odróżnia od 2^((1)/(2))
                    if (e.k === 'div' && e.a.k === 'num' && e.a.v.n === 1n && e.a.v.d === 1n && !e.a.dec && !e.a.paren && e.b.paren && (e.b.k === 'num' || e.b.k === 'var')) {
                        if (ownSpan) pushStop({ pos: ownSpan[0], end: ownSpan[0], scopeId, exit: false, slot: false, anchorAt: ownSpan, anchorSide: 0, anchorAtom: true });
                        walkBranch('rad', n.a, scopeId, false);
                        walkBranch('deg', e.b, scopeId, false);
                        if (ownSpan) pushStop({ pos: ownSpan[1], end: ownSpan[1], scopeId, exit: false, slot: false, anchorAt: ownSpan, anchorSide: 1, anchorAtom: true });
                        return;
                    }
                    // sin²(x) — potęga przy nazwie funkcji
                    if (n.a.k === 'fn' && !n.a.paren) {
                        if (ownSpan) pushStop({ pos: ownSpan[0], end: ownSpan[0], scopeId, exit: false, slot: false, anchorAt: ownSpan, anchorSide: 0, anchorAtom: true });
                        walkBranch('sup', e, scopeId, false);
                        const aSc = walkBranch('arg', n.a.a, scopeId, true);
                        if (ownSpan) pushStop({ pos: ownSpan[1], end: ownSpan[1], scopeId, exit: !!(aSc && aSc.bare), slot: false, anchorAt: ownSpan, anchorSide: 1, anchorAtom: true });
                        return;
                    }
                    walkNode(n.a, scopeId, 0);
                    const sSc = walkBranch('sup', e, scopeId, false);
                    if (ownSpan) pushStop({ pos: ownSpan[1], end: ownSpan[1], scopeId, exit: !!(sSc && sSc.bare), slot: false, anchorAt: ownSpan, anchorSide: 1, anchorAtom: true });
                    return;
                }
                case 'fn': {
                    if (ownSpan) pushStop({ pos: ownSpan[0], end: ownSpan[0], scopeId, exit: false, slot: false, anchorAt: ownSpan, anchorSide: 0, anchorAtom: true });
                    if (n.f === 'logb' && n.ps && n.base != null) {
                        const bStr = typeof n.base === 'object'
                            ? (n.baseSrc != null ? String(n.baseSrc) : (n.base.d === 1n ? String(n.base.n) : n.base.n + '/' + n.base.d))
                            : String(n.base);
                        const bEnd = n.ps[1] - (n.baseParen ? 1 : 0);
                        const bLen = bStr.length;
                        const bR = mapR([bEnd - bLen, bEnd]);
                        if (bR) {
                            const bSc = addScope('base', bR[0], bR[1], bR[0], bR[1], scopeId, true);
                            if (slotSet.has(bStr)) {
                                pushStop({ pos: bR[0], end: bR[1], scopeId: bSc, exit: false, slot: true, anchorAt: bR });
                            } else {
                                for (let p = bR[0]; p <= bR[1]; p++) {
                                    pushStop({ pos: p, end: p, scopeId: bSc, exit: false, slot: false, anchorAt: bR, anchorSide: p === bR[0] ? 0 : p === bR[1] ? 1 : undefined });
                                }
                            }
                        }
                    }
                    const aSc = walkBranch('arg', n.a, scopeId, true);
                    if (ownSpan) pushStop({ pos: ownSpan[1], end: ownSpan[1], scopeId, exit: !!(aSc && aSc.bare), slot: false, anchorAt: ownSpan, anchorSide: 1, anchorAtom: true });
                    return;
                }
                default: return;
            }
        }

        /** @param {string} s @param {number} base @param {number} scopeId */
        function walkExprStr(s, base, scopeId) {
            const ast = parseAt(s, base);
            walkNode(ast, scopeId, 0);
        }

        /** @param {string} t @param {number} base @param {number} scopeId */
        function walkChain(t, base, scopeId) {
            let last = 0, d = 0;
            for (let i = 0; i < t.length; i++) {
                if (t[i] === '(') d++; else if (t[i] === ')') d--;
                else if (!d) {
                    REL_RE.lastIndex = i;
                    const m = REL_RE.exec(t);
                    if (m && m.index === i) {
                        const seg = t.slice(last, i);
                        if (!seg.trim()) throw new Error('row');
                        walkExprStr(seg, base + last, scopeId);
                        last = i + m[0].length; i = last - 1;
                    }
                }
            }
            const rest = t.slice(last);
            if (!rest.trim()) throw new Error('row');
            walkExprStr(rest, base + last, scopeId);
        }

        /** @param {string} s @param {number} base @param {number} scopeId @returns {boolean} */
        function walkTop(s, base, scopeId) {
            // 1. Liczba mieszana: 1 2/3 lub □ □/□
            const mix = MIXED_RE.exec(s);
            if (mix) {
                const wholeIdx = s.indexOf(mix[2]);
                const numIdx = s.indexOf(mix[3], wholeIdx + mix[2].length);
                const denIdx = s.indexOf(mix[4], numIdx + mix[3].length);
                if (mix[1] && mix[1].trim()) {
                    const mAt = AT(base + s.indexOf('-'));
                    pushStop({ pos: mAt, end: mAt, scopeId, exit: false, slot: false, anchorAt: [mAt, AT(base + s.trimEnd().length)], anchorSide: 0 });
                }
                walkExprStr(mix[2], base + wholeIdx, scopeId);
                const nR = mapR([base + numIdx, base + numIdx + mix[3].length]);
                const dR = mapR([base + denIdx, base + denIdx + mix[4].length]);
                if (nR) {
                    const nSc = addScope('numer', nR[0], nR[1], nR[0], nR[1], scopeId, true);
                    walkExprStr(mix[3], base + numIdx, nSc);
                }
                if (dR) {
                    const dSc = addScope('denom', dR[0], dR[1], dR[0], dR[1], scopeId, true);
                    walkExprStr(mix[4], base + denIdx, dSc);
                    const fR = mapR([base + numIdx, base + denIdx + mix[4].length]);
                    if (fR) pushStop({ pos: fR[1], end: fR[1], scopeId, exit: true, slot: false, anchorAt: fR, anchorSide: 1, anchorAtom: true });
                }
                return true;
            }
            // 2. Kombinatoryka: C(a; b), V(a; b), P(a)
            const combM = /^\s*(?:(c|binom|v)\s*\(([^;]+);([^)]+)\)|(p)\s*\(([^)]+)\))\s*$/i.exec(s);
            if (combM) {
                const s0 = AT(base + (s.length - s.trimStart().length));
                const e0 = AT(base + s.trimEnd().length);
                pushStop({ pos: s0, end: s0, scopeId, exit: false, slot: false, anchorAt: [s0, e0], anchorSide: 0, anchorAtom: true });
                const open = s.indexOf('(');
                if (combM[4]) {
                    const aStr = combM[5], aBase = base + open + 1;
                    const aR = mapR([aBase + (aStr.length - aStr.trimStart().length), aBase + aStr.trimEnd().length]);
                    const aSc = aR ? addScope('arg', aR[0], aR[1], aR[0], aR[1], scopeId, false) : scopeId;
                    walkExprStr(aStr, aBase, aSc);
                } else {
                    const aStr = combM[2], bStr = combM[3], semi = s.indexOf(';', open);
                    const aBase = base + open + 1, bBase = base + semi + 1;
                    const aR = mapR([aBase + (aStr.length - aStr.trimStart().length), aBase + aStr.trimEnd().length]);
                    const bR = mapR([bBase + (bStr.length - bStr.trimStart().length), bBase + bStr.trimEnd().length]);
                    const aSc = aR ? addScope('arg', aR[0], aR[1], aR[0], aR[1], scopeId, false) : scopeId;
                    walkExprStr(aStr, aBase, aSc);
                    const bSc = bR ? addScope('arg', bR[0], bR[1], bR[0], bR[1], scopeId, false) : scopeId;
                    walkExprStr(bStr, bBase, bSc);
                }
                pushStop({ pos: e0, end: e0, scopeId, exit: false, slot: false, anchorAt: [s0, e0], anchorSide: 1, anchorAtom: true });
                return true;
            }
            // 3. Suma sigma: Σ(k=lo..hi) ex
            const sigM = /^\s*(?:Σ|σ|sigma)\s*\(\s*([a-z])\s*=\s*([^.]+?)\s*\.\.\s*([^)]+?)\s*\)\s*(.+)$/i.exec(s);
            if (sigM) {
                const lo = sigM[2], hi = sigM[3], ex = sigM[4];
                const eqI = s.indexOf('='), ddI = s.indexOf('..', eqI), cpI = s.indexOf(')', ddI);
                const loAt = base + eqI + 1 + s.slice(eqI + 1, ddI).indexOf(lo);
                const hiAt = base + ddI + 2 + s.slice(ddI + 2, cpI).indexOf(hi);
                const exAt = base + cpI + 1 + s.slice(cpI + 1).indexOf(ex);
                const s0 = AT(base + (s.length - s.trimStart().length));
                const headEnd = AT(exAt);
                pushStop({ pos: s0, end: s0, scopeId, exit: false, slot: false, anchorAt: [s0, headEnd], anchorSide: 0, anchorAtom: true });
                const loR = mapR([loAt, loAt + lo.length]);
                const hiR = mapR([hiAt, hiAt + hi.length]);
                const loSc = loR ? addScope('lo', loR[0], loR[1], loR[0], loR[1], scopeId, false) : scopeId;
                walkExprStr(lo, loAt, loSc);
                const hiSc = hiR ? addScope('hi', hiR[0], hiR[1], hiR[0], hiR[1], scopeId, false) : scopeId;
                walkExprStr(hi, hiAt, hiSc);
                walkExprStr(ex, exAt, scopeId);
                return true;
            }
            // 4. Granica: lim v→target body
            const l = L && L.detect(s), lc = l && l.cont ? null : l;
            if (lc) {
                const bIdx = s.indexOf(lc.src);
                if (bIdx < 0) return false;
                const bodyAt = base + bIdx;
                const pad = s.length - s.trimStart().length, lead = base + pad;
                const headSrc = s.slice(pad, bIdx);
                const headHasSlot = slotTokens.some((t) => headSrc.indexOf(t) >= 0);
                const s0 = AT(lead), b0 = AT(bodyAt);
                if (!headHasSlot && b0 > s0) {
                    units.push([s0, b0]);
                    pushStop({ pos: s0, end: s0, scopeId, exit: false, slot: false, unit: true, anchorAt: [s0, b0], anchorSide: 0, anchorAtom: true });
                    pushStop({ pos: b0, end: b0, scopeId, exit: false, slot: false, unit: true, anchorAt: [s0, b0], anchorSide: 1, anchorAtom: true });
                } else {
                    pushStop({ pos: s0, end: s0, scopeId, exit: false, slot: false, anchorAt: [s0, b0], anchorSide: 0 });
                    // Okienko □ w celu granicy (lim x→□ …)
                    for (const t of slotTokens) {
                        const ti = headSrc.indexOf(t);
                        if (ti >= 0) {
                            const r = mapR([lead + ti, lead + ti + t.length]);
                            if (r) {
                                const tSc = addScope('target', r[0], r[1], r[0], r[1], scopeId, false);
                                pushStop({ pos: r[0], end: r[1], scopeId: tSc, exit: false, slot: true, anchorAt: r });
                            }
                        }
                    }
                }
                walkExprStr(lc.src, bodyAt, scopeId);
                return true;
            }
            // 5. Pochodna / styczna / całka
            const c = D && D.detect(s);
            if (c && c.kind === 'd') {
                const bIdx = derivBodyIdx(s, c.src);
                if (bIdx < 0) return false;
                const s0 = AT(base + (s.length - s.trimStart().length));
                const b0 = AT(base + bIdx);
                const bodyEnd = AT(base + bIdx + c.src.length);
                if (b0 > s0) {
                    units.push([s0, b0]);
                    pushStop({ pos: s0, end: s0, scopeId, exit: false, slot: false, unit: true, anchorAt: [s0, bodyEnd], anchorSide: 0, anchorAtom: true });
                }
                const bodySc = addScope('body', b0, bodyEnd, b0, bodyEnd, scopeId, false);
                walkExprStr(c.src, base + bIdx, bodySc);
                if (c.at != null) {
                    const atIdx = s.lastIndexOf(c.at);
                    if (atIdx >= 0) {
                        const aR = mapR([base + atIdx, base + atIdx + c.at.length]);
                        const aSc = aR ? addScope('arg', aR[0], aR[1], aR[0], aR[1], scopeId, false) : scopeId;
                        walkExprStr(c.at, base + atIdx, aSc);
                    }
                }
                const e0 = AT(base + s.trimEnd().length);
                pushStop({ pos: e0, end: e0, scopeId, exit: false, slot: false, anchorAt: [s0, e0], anchorSide: 1, anchorAtom: true });
                return true;
            }
            if (c && c.kind === 'i') {
                const bIdx = s.indexOf(c.src);
                if (bIdx < 0) return false;
                const s0 = AT(base + (s.length - s.trimStart().length));
                const b0 = AT(base + bIdx);
                const bodyEnd = AT(base + bIdx + c.src.length);
                const e0 = AT(base + s.trimEnd().length);
                if (b0 > s0) {
                    units.push([s0, b0]);
                    pushStop({ pos: s0, end: s0, scopeId, exit: false, slot: false, unit: true, anchorAt: [s0, e0], anchorSide: 0, anchorAtom: true });
                }
                const bodySc = addScope('body', b0, bodyEnd, b0, bodyEnd, scopeId, false);
                walkExprStr(c.src, base + bIdx, bodySc);
                if (c.from != null && c.to != null) {
                    const odM = /\bod\s+/i.exec(s);
                    const fromIdx = odM ? s.indexOf(c.from, odM.index + odM[0].length) : s.indexOf(c.from);
                    const doM = fromIdx >= 0 ? /\bdo\s+/i.exec(s.slice(fromIdx + c.from.length)) : null;
                    const toIdx = doM ? s.indexOf(c.to, fromIdx + c.from.length + doM.index + doM[0].length) : s.lastIndexOf(c.to);
                    if (fromIdx >= 0) {
                        const fR = mapR([base + fromIdx, base + fromIdx + c.from.length]);
                        const fSc = fR ? addScope('from', fR[0], fR[1], fR[0], fR[1], scopeId, false) : scopeId;
                        walkExprStr(c.from, base + fromIdx, fSc);
                    }
                    if (toIdx >= 0) {
                        const tR = mapR([base + toIdx, base + toIdx + c.to.length]);
                        const tSc = tR ? addScope('to', tR[0], tR[1], tR[0], tR[1], scopeId, false) : scopeId;
                        walkExprStr(c.to, base + toIdx, tSc);
                    }
                }
                pushStop({ pos: e0, end: e0, scopeId, exit: false, slot: false, anchorAt: [s0, e0], anchorSide: 1, anchorAtom: true });
                return true;
            }
            // 6. Wiersze klamry (układ równań / funkcja z kilku wzorów)
            const rows = splitRows(s);
            if (rows) {
                const PIECE = /^(\s*)(.*?\S)\s+(?:dla|gdy)\s+(.*\S)\s*$/i;
                const pieces = rows.some((r) => PIECE.test(r.t));
                const R = rows.map((r) => r.t);
                if (pieces) {
                    const pm = /^(\s*(?:([a-ząćęłńóśźż]+(?:\s+[a-ząćęłńóśźż]+)*)\s+)?)([a-z]\s*\(\s*[a-z]\s*\)|y)\s*=\s*/i.exec(R[0]);
                    if (pm) R[0] = ' '.repeat(pm[0].length) + R[0].slice(pm[0].length);
                    const last = R.length - 1;
                    const sm = /\s+(w(?:\s+punkcie)?)\s+(x\s*=\s*)?(-?\d+(?:[.,]\d+)?(?:\/\d+)?)\s*\??\s*$/i.exec(R[last]);
                    if (sm) R[last] = R[last].slice(0, sm.index);
                }
                for (let k = 0; k < R.length; k++) {
                    const t = R[k], rb = base + rows[k].a;
                    const rR = mapR([rb + (t.length - t.trimStart().length), rb + t.trimEnd().length]);
                    const rSc = rR ? addScope('row', rR[0], rR[1], rR[0], rR[1], scopeId, false) : scopeId;
                    const m = PIECE.exec(t);
                    if (!m) {
                        walkChain(t, rb, rSc);
                    } else {
                        walkChain(m[1] + m[2], rb, rSc);
                        const ci = t.length - t.trimEnd().length, cs = t.length - ci - m[3].length;
                        if (!/^(?:pozosta[lł]ych|innych)(?:\s+x)?$/i.test(m[3])) walkChain(m[3], rb + cs, rSc);
                    }
                }
                return true;
            }
            // 7. Pojedyncza relacja (=, <, >, ≤, ≥)
            const rel = splitRel(s);
            if (rel) {
                const lSrc = s.slice(0, rel.idx), rSrc = s.slice(rel.idx + rel.len);
                if (!lSrc.trim() || !rSrc.trim()) return false;
                walkExprStr(lSrc, base, scopeId);
                walkExprStr(rSrc, base + rel.idx + rel.len, scopeId);
                return true;
            }
            // 8. Zwykłe wyrażenie matematyczne
            walkExprStr(s, base, scopeId);
            return true;
        }

        try {
            if (!walkTop(src, 0, rootId)) return null;
        } catch {
            return null;
        }
        if (!stops.length) return null;

        // Sortowanie rosnąco po pozycji; przy równej pozycji: normalny (w środku) przed bare-exit (za klockiem)
        stops.sort((a, b) => a.pos !== b.pos ? a.pos - b.pos : (a.exit ? 1 : 0) - (b.exit ? 1 : 0));
        // Deduplikacja po sortowaniu (np. granice z ułamka/całki)
        /** @type {Stop[]} */ const clean = [];
        for (const st of stops) {
            const prev = clean.length ? clean[clean.length - 1] : null;
            if (prev && prev.pos === st.pos && prev.end === st.end && !!prev.exit === !!st.exit && !!prev.slot === !!st.slot) continue;
            // Jeśli istnieje slot □ na [p, p+1], nie dokładaj luzem przystanków na jego brzegach p ani p+1 w tym samym kontenerze
            if (prev && prev.slot && !st.slot && st.pos === prev.end && st.scopeId === prev.scopeId && !st.exit) continue;
            if (prev && !prev.slot && st.slot && prev.pos === st.pos && prev.scopeId === st.scopeId && !prev.exit) { clean[clean.length - 1] = st; continue; }
            clean.push(st);
        }
        return { raw: orig, scopes, stops: clean, units };
    }

    /**
     * Wylicza kolejny przystanek dla strzałki ← (-1) lub → (+1) po drzewie modelu.
     * Gdy wewnątrz zagnieżdżenia (np. (2n sqrt(n|))/(□)), → wychodzi o 1 poziom (do licznika),
     * a dopiero przy przejściu do mianownika wchodzi na □.
     * @param {FormulaModel} model @param {number} selStart @param {number} selEnd @param {boolean} isExit @param {-1 | 1} dir
     * @returns {{ selStart: number, selEnd: number, exit: boolean, scopeId: number, stop: Stop }}
     */
    function step(model, selStart, selEnd, isExit, dir) {
        const stops = model.stops;
        const len = model.raw.length;
        const s = Math.max(0, Math.min(selStart, len));
        const e = Math.max(s, Math.min(selEnd, len));

        // 1. Zaznaczenie: albo aktywne □ (traktowane jak pojedynczy przystanek), albo zwijamy do krawędzi
        let idx = -1;
        if (s !== e) {
            for (let i = 0; i < stops.length; i++) {
                if (stops[i].slot && stops[i].pos === s && stops[i].end === e) { idx = i; break; }
            }
            if (idx < 0) {
                const edge = dir < 0 ? s : e;
                return nearestStop(model, edge, false);
            }
        } else {
            for (let i = 0; i < stops.length; i++) {
                const st = stops[i];
                if (!st.slot && st.pos === s && !!st.exit === !!isExit) { idx = i; break; }
            }
            // Kursor stojący na krawędzi slotu □ (np. po kliknięciu/blurze)
            if (idx < 0) {
                for (let i = 0; i < stops.length; i++) {
                    const st = stops[i];
                    if (st.slot && (s === st.pos || s === st.end)) { idx = i; break; }
                }
            }
        }

        if (idx >= 0) {
            const ni = Math.max(0, Math.min(stops.length - 1, idx + dir));
            const next = stops[ni];
            return { selStart: next.pos, selEnd: next.end, exit: !!next.exit, scopeId: next.scopeId, stop: next };
        }

        // Pozycja spoza tabeli (np. programowo ustawiony kursor między przystankami)
        if (dir > 0) {
            for (let i = 0; i < stops.length; i++) {
                const st = stops[i];
                if (st.pos > s || (st.pos === s && st.exit && !isExit)) {
                    return { selStart: st.pos, selEnd: st.end, exit: !!st.exit, scopeId: st.scopeId, stop: st };
                }
            }
            const last = stops[stops.length - 1];
            return { selStart: last.pos, selEnd: last.end, exit: !!last.exit, scopeId: last.scopeId, stop: last };
        }
        for (let i = stops.length - 1; i >= 0; i--) {
            const st = stops[i];
            if (st.pos < s || (st.pos === s && !st.exit && isExit)) {
                return { selStart: st.pos, selEnd: st.end, exit: !!st.exit, scopeId: st.scopeId, stop: st };
            }
        }
        const first = stops[0];
        return { selStart: first.pos, selEnd: first.end, exit: !!first.exit, scopeId: first.scopeId, stop: first };
    }

    /** Najbliższy przystanek dla zadanej pozycji. @param {FormulaModel} model @param {number} pos @param {boolean} isExit */
    function nearestStop(model, pos, isExit) {
        let best = model.stops[0], bd = Infinity;
        for (const st of model.stops) {
            const d = Math.abs(st.pos - pos) * 2 + (!!st.exit === !!isExit ? 0 : 1);
            if (d < bd) { bd = d; best = st; }
        }
        return { selStart: best.pos, selEnd: best.end, exit: !!best.exit, scopeId: best.scopeId, stop: best };
    }

    /**
     * Aktywny kontener (scope) dla bieżącej pozycji kursora — do delikatnego podświetlenia w rysunku (styl MathField).
     * Zwraca null na poziomie głównym (root) albo na zaznaczonym okienku □ (ono ma już własny styl .calc-slot--active).
     * @param {FormulaModel} model @param {number} selStart @param {number} selEnd @param {boolean} isExit
     * @returns {Scope | null}
     */
    function activeScope(model, selStart, selEnd, isExit) {
        if (!model || !model.stops.length) return null;
        if (selStart !== selEnd) {
            // Na zaznaczonym okienku □ (np. (□)/(□)) nie dublujemy podświetlenia — ale gdy okienko jest częścią większego klocka? Nie, samo □ świeci.
            return null;
        }
        let hit = null;
        for (const st of model.stops) {
            if (!st.slot && st.pos === selStart && !!st.exit === !!isExit) { hit = st; break; }
        }
        if (hit) {
            const sc = model.scopes[hit.scopeId];
            return sc && sc.kind !== 'root' ? sc : null;
        }
        // Fallback: najwęższy kontener zawierający pozycję (z pominięciem root)
        /** @type {Scope | null} */ let best = null;
        for (const sc of model.scopes) {
            if (sc.kind === 'root') continue;
            if (selStart >= sc.inStart && selStart <= sc.inEnd) {
                if (!best || (sc.inEnd - sc.inStart) < (best.inEnd - best.inStart)) best = sc;
            }
        }
        return best;
    }

    /** Nawigacja pionowa ↑ (-1) / ↓ (+1) wewnątrz pięter 2D (ułamki, potęgi/indeksy, granice całki/Σ, wiersze klamry).
     * Zwraca null, gdy brak nadrzędnej struktury w tym kierunku (root → historia obliczeń).
     * @param {FormulaModel} model @param {number} selStart @param {number} selEnd @param {boolean} isExit @param {-1 | 1} dir
     * @returns {{ selStart: number, selEnd: number, exit: boolean, scopeId: number, stop: Stop } | null} */
    function stepVertical(model, selStart, selEnd, isExit, dir) {
        if (!model || !model.stops.length) return null;
        const stops = model.stops, scopes = model.scopes, len = model.raw.length;
        const s = Math.max(0, Math.min(selStart, len));
        const e = Math.max(s, Math.min(selEnd, len));

        /** @type {Stop | null} */ let curStop = null;
        if (s !== e) {
            curStop = stops.find((st) => st.slot && st.pos === s && st.end === e) || null;
        } else {
            curStop = stops.find((st) => !st.slot && st.pos === s && !!st.exit === !!isExit) ||
                stops.find((st) => st.slot && (s === st.pos || s === st.end)) || null;
        }
        let scId = curStop ? curStop.scopeId : -1;
        if (scId < 0) {
            let best = null;
            for (const sc of scopes) {
                if (sc.kind === 'root') continue;
                if (s >= sc.inStart && s <= sc.inEnd && (!best || (sc.inEnd - sc.inStart) < (best.inEnd - best.inStart))) best = sc;
            }
            scId = best ? best.id : 0;
        }

        const xPos = (s + e) / 2;
        /** @param {Scope} src @param {Scope} dst */
        const pickInScope = (src, dst) => {
            if (model.raw.slice(dst.inStart, dst.inEnd).trim() === SLOT) {
                const slotSt = stops.find((st) => st.slot && st.pos >= dst.inStart && st.end <= dst.inEnd);
                if (slotSt) return { selStart: slotSt.pos, selEnd: slotSt.end, exit: false, scopeId: slotSt.scopeId, stop: slotSt };
            }
            const rel = Math.max(0, Math.min(1, (xPos - src.inStart) / Math.max(1, src.inEnd - src.inStart)));
            const want = dst.inStart + rel * (dst.inEnd - dst.inStart);
            let best = null, bestScore = Infinity;
            for (const st of stops) {
                if (st.pos < dst.inStart || st.end > dst.inEnd) continue;
                if (!st.slot && st.exit && st.pos === dst.outEnd && dst.bare && dst.id !== st.scopeId) continue;
                const d = Math.abs(((st.pos + st.end) / 2) - want) * 4 + (st.scopeId === dst.id ? 0 : 1) + (st.slot ? -0.5 : 0);
                if (d < bestScore) { bestScore = d; best = st; }
            }
            return best ? { selStart: best.pos, selEnd: best.end, exit: !!best.exit, scopeId: best.scopeId, stop: best } : null;
        };

        while (scId >= 0) {
            const sc = scopes[scId];
            if (!sc || sc.kind === 'root') break;
            const sibs = scopes.filter((x) => x.parentId === sc.parentId);
            /** @type {Scope | null} */ let target = null;
            if (sc.kind === 'numer' && dir > 0) {
                target = sibs.find((x) => x.kind === 'denom' && x.id > sc.id && x.inStart >= sc.inEnd) || null;
            } else if (sc.kind === 'denom' && dir < 0) {
                for (let i = sibs.length - 1; i >= 0; i--) {
                    if (sibs[i].kind === 'numer' && sibs[i].id < sc.id && sibs[i].inEnd <= sc.inStart) { target = sibs[i]; break; }
                }
            } else if (sc.kind === 'lo' && dir < 0) {
                target = sibs.find((x) => x.kind === 'hi') || null;
            } else if (sc.kind === 'hi' && dir > 0) {
                target = sibs.find((x) => x.kind === 'lo') || null;
            } else if (sc.kind === 'from' && dir < 0) {
                target = sibs.find((x) => x.kind === 'to') || null;
            } else if (sc.kind === 'to' && dir > 0) {
                target = sibs.find((x) => x.kind === 'from') || null;
            } else if (sc.kind === 'row') {
                const rows = sibs.filter((x) => x.kind === 'row');
                const ri = rows.indexOf(sc);
                if (ri >= 0 && ri + dir >= 0 && ri + dir < rows.length) target = rows[ri + dir];
            } else if ((sc.kind === 'sup' && dir > 0) || (sc.kind === 'sub' && dir < 0)) {
                const st = stops.find((x) => x.pos === sc.outEnd && x.scopeId === sc.parentId) ||
                    stops.find((x) => x.pos === sc.outEnd) || null;
                if (st) return { selStart: st.pos, selEnd: st.end, exit: !!st.exit, scopeId: st.scopeId, stop: st };
            }
            if (target) {
                const hit = pickInScope(sc, target);
                if (hit) return hit;
            }
            scId = sc.parentId;
        }
        return null;
    }

    const API = { build, step, stepVertical, activeScope, nearestStop };
    g.MATM0_FMODEL = API;
    if (typeof module !== 'undefined' && module.exports) module.exports = API;
})();
