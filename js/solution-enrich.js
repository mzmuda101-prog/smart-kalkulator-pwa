// @ts-check
(function () {
    'use strict';
    // Wzbogacanie rozwiązania (spec 2026-12-05-przebudowa-krokow, 6.5–6.6): „Pokaż na liczbach”, pytania „Dopytaj”, sprawdzenie
    // na końcu. Bez DOM, liczone dopiero przy otwarciu kroków (pisanie w kalkulatorze nie zwalnia). Nic nie zmyślamy:
    // gdy liczby się nie zgadzają albo wyrażenie się nie liczy — pytania albo karty po prostu nie ma.

    const g = /** @type {any} */ (typeof window !== 'undefined' ? window : globalThis);
    /** @param {string} name @param {string} file */
    const mod = (name, file) => g[name] || (typeof module !== 'undefined' && module.exports ? require(file) : null);
    const core = () => mod('MATM0_STEPS', './math-steps.js')._core;
    const limits = () => mod('MATM0_LIMITS', './math-limits.js');
    const tree = () => mod('MATM0_TREE', './solve-tree.js');

    /** zadania, w których linia kroku to łańcuch tożsamości (w równaniach strony nie są sobie równe) */
    const IDENTITY_TITLES = ['Granica', 'Rozkład na czynniki'];

    /** zapis bez znaczników kolorów, reguł i szczegółów @param {string} s */
    const clean = (s) => String(s).replace(/⟪\d+\|/g, '').replace(/[⟦⟧⦃⦄⦅⦆⦇⦈⟪⟫]/g, '');
    /** podział po „ = ” poza nawiasami @param {string} line @returns {string[]} */
    function splitTop(line) {
        const out = [];
        let depth = 0, cur = '';
        for (let i = 0; i < line.length; i++) {
            const c = line[i];
            if ('([{'.includes(c)) depth++;
            if (')]}'.includes(c)) depth--;
            if (depth === 0 && line.startsWith(' = ', i)) { out.push(cur); cur = ''; i += 2; continue; }
            cur += c;
        }
        return out.concat(cur);
    }
    /** kawałek bez głowy lim(…) i dopisku [typ] na końcu @param {string} p */
    const stripHead = (p) => p.replace(/^lim\([^)]*\)\s*/, '').replace(/\s*\[[^\]]*\]\s*$/, '').trim();
    /** @param {string} s @returns {any} drzewo albo null */
    function parseSafe(s) {
        if (!s || /[,:→≈✓<>≤≥±∞′∫]/.test(s)) return null;
        try { return core().parse(s); } catch { return null; }
    }
    /** zmienne drzewa @param {any} n @param {Set<string>} [out] */
    function varsOf(n, out = new Set()) {
        if (!n || typeof n !== 'object') return out;
        if (n.k === 'var') out.add(n.v);
        if (n.k === 'idx') out.add('?'); // aₙ — nie umiemy wstawić liczby
        for (const v of Object.values(n)) {
            if (Array.isArray(v)) v.forEach((x) => varsOf(x, out));
            else if (v && typeof v === 'object' && typeof v.k === 'string') varsOf(v, out);
        }
        return out;
    }
    /** @param {any} t @param {string} v @param {number} x */
    const valueAt = (t, v, x) => { try { return core().evalNum(t, { [v]: x }); } catch { return NaN; } };
    const close = (/** @type {number} */ a, /** @type {number} */ b) => isFinite(a) && isFinite(b) && Math.abs(a - b) <= 1e-9 * Math.max(1, Math.abs(a), Math.abs(b));

    /**
     * kontekst liczenia: zmienna i dwa punkty próbne (spec 6.5: n = 10; x z dziedziny)
     * @param {any} sol @returns {{tytuł: string, v: string|null, at: number[], lim: any}}
     */
    function contextOf(sol) {
        const tytuł = String(sol.tytuł || '');
        const zad = sol.zadanie && 'zapis' in sol.zadanie ? sol.zadanie.zapis : '';
        const d = tytuł === 'Granica' && limits() ? limits().detect(zad) : null;
        if (d) {
            const t = d.target.at;
            const at = t === 'inf' ? [10, 7] : t === '-inf' ? [-10, -7] : [t + 0.5, t + 1.3];
            return { tytuł, v: d.v, at, lim: d };
        }
        return { tytuł, v: null, at: [1.7, 2.6], lim: null };
    }
    /** ostatni kawałek ze zmienną w linii kroku (stan wyrażenia po kroku) @param {any} krok */
    function piecesOf(krok) {
        const z = krok && krok.po && 'zapis' in krok.po ? krok.po.zapis : null;
        if (typeof z !== 'string') return [];
        return splitTop(clean(z.split('\n')[0])).map(stripHead).map((p) => ({ p, t: parseSafe(p) })).filter((x) => x.t);
    }
    /**
     * „Pokaż na liczbach”: ten sam fragment przed i po w dwóch punktach. Para z linii (pierwszy i ostatni kawałek ze zmienną)
     * albo — gdy linia ma jeden kawałek — stan po poprzednim kroku i po tym kroku.
     * @param {any} krok @param {{tytuł: string, v: string|null, at: number[]}} ctx @param {any} [prev] poprzedni krok
     * @returns {{v: string, at: number, przed: string, po: string, a: number, b: number} | null}
     */
    function numbersFor(krok, ctx, prev) {
        if (krok && krok.po && 'drzewo' in krok.po) return nativeNumbers(krok, ctx);
        if (!IDENTITY_TITLES.includes(ctx.tytuł)) return null;
        const only = (/** @type {any} */ x) => { const s = varsOf(x.t); return s.size === 1 && !s.has('?') && (!ctx.v || s.has(ctx.v)); };
        const cur = piecesOf(krok).filter(only);
        if (!cur.length) return null;
        let A = cur[0];
        const B = cur[cur.length - 1];
        if (cur.length < 2) {
            const before = prev ? piecesOf(prev).filter(only) : [];
            if (!before.length) return null;
            A = before[before.length - 1];
        }
        const bare = (/** @type {string} */ s) => s.replace(/[()\s]/g, '');
        if (bare(A.p) === bare(B.p)) return null; // różnią się tylko nawiasami — nic do pokazania
        const v = ctx.v || [...varsOf(B.t)][0];
        if (![...varsOf(A.t)].every((x) => x === v)) return null;
        for (const x of ctx.at) if (!close(valueAt(A.t, v, x), valueAt(B.t, v, x))) return null;
        const at = ctx.at.find((x) => Math.abs(valueAt(A.t, v, x)) > 1e-9); // „0 = 0” niczego nie pokazuje
        if (at === undefined) return null;
        return { v, at, przed: A.p, po: B.p, a: valueAt(A.t, v, at), b: valueAt(B.t, v, at) };
    }

    /**
     * „na liczbach” w kroku natywnym: schodzimy po wspólnej części przed i po (lim, e^…, ten sam drugi czynnik),
     * a zmieniony fragment liczymy w dwóch punktach; wszystkie litery dostają tę samą wartość (n → x w de l'Hospitalu)
     * @param {any} krok @param {{v: string|null, at: number[]}} ctx
     */
    function nativeNumbers(krok, ctx) {
        if (krok.relacja !== '=' || !krok.przed || !('drzewo' in krok.przed)) return null;
        const T = tree();
        let a = krok.przed.drzewo, b = krok.po.drzewo;
        for (let guard = 0; guard < 50; guard++) {
            if (a.k === 'lim' && b.k === 'lim') { a = a.a; b = b.a; continue; }
            if (a.k === b.k && a.a && a.b && b.a && b.b) {
                if (T.treeText(a.a) === T.treeText(b.a)) { a = a.b; b = b.b; continue; }
                if (T.treeText(a.b) === T.treeText(b.b)) { a = a.a; b = b.a; continue; }
            }
            break;
        }
        if (T.hasLim(a) || T.hasLim(b)) return null;
        const vs = new Set([...varsOf(a), ...varsOf(b)]);
        if (!vs.size || vs.has('?')) return null;
        const env = (/** @type {number} */ x) => Object.fromEntries([...vs].map((k) => [k, x]));
        const va = (/** @type {number} */ x) => T.evalTree(a, env(x)), vb = (/** @type {number} */ x) => T.evalTree(b, env(x));
        for (const x of ctx.at) if (!close(va(x), vb(x))) return null;
        const at = ctx.at.find((x) => Math.abs(va(x)) > 1e-9);
        if (at === undefined) return null;
        return { v: [...vs].join(', '), at, przed: T.treeText(a), po: T.treeText(b), a: va(at), b: vb(at) };
    }

    /** LaTeX wyrażenia z modelu @param {any} w */
    function texOf(w) {
        const T = g.MATM0_TEX;
        if (!w || !T) return null;
        if ('zapis' in w) { const t = T.stepToLatex(String(w.zapis)); return t.length ? t.join('') : null; }
        return 'drzewo' in w && T.treeToLatex ? T.treeToLatex(w.drzewo) : null;
    }
    /** szablon pytania reguły: «f» → $LaTeX f$ z wiązań kroku; brak wiązania → null (pytanie pominięte) @param {string} t @param {Record<string, any>} [w] */
    function fillTemplate(t, w) {
        let ok = true;
        const out = String(t).replace(/«([A-Za-z_]\w*)»/g, (_m, name) => {
            const tex = w && w[name] ? texOf(w[name]) : null;
            if (tex == null) { ok = false; return ''; }
            return '$' + tex + '$';
        });
        return ok ? out : null;
    }
    /**
     * pytania „Dopytaj” kroku w kolejności: z kroku → „Powiedz prościej” z reguły → pytania reguły → „Pokaż na liczbach”
     * @param {any} krok @param {any} rule wpis słownika reguł albo null @param {any} liczby wynik numbersFor
     * @returns {{pytanie: string, odp: string, liczby?: any}[]}
     */
    function askFor(krok, rule, liczby) {
        /** @type {{pytanie: string, odp: string, liczby?: any}[]} */ const out = [];
        (krok.dopytaj || []).forEach((/** @type {any} */ d) => out.push({ pytanie: d.pytanie, odp: d.odp }));
        if (rule && rule.prościej) {
            const o = fillTemplate(rule.prościej, krok.wiązania);
            if (o) out.push({ pytanie: 'Powiedz prościej', odp: o });
        }
        const said = (krok.dlaczego || '') + (krok.po && krok.po.zapis || '') + (krok.co || '');
        if (rule && Array.isArray(rule.pytania)) rule.pytania.forEach((/** @type {[string, string, string[]?]} */ [p, o, gdy]) => {
            if (gdy && !gdy.some((s) => said.includes(s))) return;
            const P = fillTemplate(p, krok.wiązania), O = fillTemplate(o, krok.wiązania);
            if (P && O) out.push({ pytanie: P, odp: O });
        });
        if (liczby) out.push({ pytanie: 'Pokaż na liczbach', odp: '', liczby });
        return out;
    }

    /**
     * sprawdzenie na końcu (spec 6.6): wartości zadania coraz bliżej celu; tylko gdy naprawdę zbliżają się do wyniku
     * @param {any} sol @returns {{kind: 'seq'|'fn', v: string, cols: {nazwa: string, rows: {x: number, y: number}[]}[], wynik: number, wykres?: {n: number, y: number}[]} | null}
     */
    function checkFor(sol) {
        const ctx = contextOf(sol), d = ctx.lim, L = Number(sol.przybliżenie);
        if (!d || !(isFinite(L) || Math.abs(L) === Infinity)) return null;
        let tree;
        try { tree = core().parse(d.src); } catch { return null; }
        const vs = varsOf(tree);
        if (vs.size !== 1 || !vs.has(d.v)) return null;
        const f = (/** @type {number} */ x) => valueAt(tree, d.v, x);
        const t = d.target.at, seq = t === 'inf' && d.v === 'n';
        /** @type {number[][]} */ let xs;
        /** @type {string[]} */ let names;
        if (t === 'inf') { xs = [[10, 100, 1000, 10000]]; names = ['']; }
        else if (t === '-inf') { xs = [[-10, -100, -1000, -10000]]; names = ['']; }
        else {
            const L3 = [0.1, 0.01, 0.001], side = d.target.side || 0;
            xs = []; names = [];
            if (side <= 0) { xs.push(L3.map((h) => t - h)); names.push('z lewej'); }
            if (side >= 0) { xs.push(L3.map((h) => t + h)); names.push('z prawej'); }
        }
        const cols = xs.map((col, i) => ({ nazwa: names[i], rows: col.map((x) => ({ x, y: f(x) })).filter((r) => isFinite(r.y)) }));
        if (cols.some((c) => c.rows.length < 2)) return null;
        const approaches = (/** @type {{y: number}[]} */ rows) => {
            const a = rows[0].y, z = rows[rows.length - 1].y;
            if (isFinite(L)) return Math.abs(z - L) <= Math.abs(a - L) && Math.abs(z - L) <= 0.05 * Math.max(1, Math.abs(L));
            return Math.sign(z) === Math.sign(L) && Math.abs(z) > Math.abs(a);
        };
        if (!cols.every((c) => approaches(c.rows))) return null;
        /** @type {any} */ const out = { kind: seq ? 'seq' : 'fn', v: d.v, cols, wynik: L };
        if (seq && isFinite(L)) {
            out.wykres = [];
            for (let n = 1; n <= 60; n++) { const y = f(n); if (isFinite(y)) out.wykres.push({ n, y }); }
            if (out.wykres.length < 10) delete out.wykres;
        }
        return out;
    }

    /**
     * dopina do kroków (także podkroków i wariantów) liczby, „przed” do „Pokaż przejście” i pytania; zwraca sprawdzenie
     * @param {any} sol @param {(id: string) => any} ruleOf wpis słownika reguł
     */
    function enrich(sol, ruleOf) {
        const ctx = contextOf(sol);
        /** @param {any[]} els @param {any} prev */
        const walk = (els, prev) => {
            for (const e of els) {
                if (e && Array.isArray(e.warianty)) { e.warianty.forEach((/** @type {any} */ w) => walk(w.elementy, prev)); continue; }
                if (e.zmiana && e.zmiana.jak) walk(e.zmiana.jak, prev);
                const liczby = numbersFor(e, ctx, prev);
                if (liczby && !e.przed) e.przed = { zapis: liczby.przed };
                e.pytania = askFor(e, e.reguła ? ruleOf(e.reguła) : null, liczby);
                prev = e;
            }
        };
        sol.sposoby.forEach((/** @type {any} */ s) => walk(s.elementy, null));
        return checkFor(sol);
    }

    const API = { contextOf, numbersFor, fillTemplate, askFor, checkFor, enrich, splitTop };
    g.MATM0_ENRICH = API;
    if (typeof module !== 'undefined' && module.exports) module.exports = API;
})();
