// @ts-check
(function () {
    'use strict';
    // Zapis chemiczny (etap chemii K1, spec docs/superpowers/specs/2026-12-13-chemia-reakcje-design.md).
    // Wzór → atomy i ładunek, reakcja → dwie listy substancji. Zapis jak w mhchem (\ce), bo nim rysujemy:
    // cyfry za symbolem = indeks, ładunek `^2+` albo znak tuż za wzorem (`OH-`, `H+`), hydrat `*`/`·`/`.`,
    // stany (s) (l) (g) (aq), elektron `e-`. Zwykła matematyka (`x + y = 2`, `B + C = BC`) nie jest reakcją: test chemShape.

    const g = /** @type {any} */ (typeof window !== 'undefined' ? window : globalThis);
    /** @returns {Record<string, {z: number, pl: string, mass: number, en: number|null, stable?: false}>} */
    const EL = () => g.MATM0_CHEM_ELEMENTS || require('./chem-elements.js');

    /**
     * @typedef {{formula: string, atoms: Record<string, number>, charge: number, electron?: boolean}} Species
     * @typedef {Species & {coef: string|null, state: string|null}} Term coef = współczynnik wpisany przez użytkownika
     * @typedef {{left: Term[], right: Term[], arrow: '->'|'<=>'}} Reaction
     */

    const SUB = '₀₁₂₃₄₅₆₇₈₉', SUP = '⁰¹²³⁴⁵⁶⁷⁸⁹';
    const ARROWS = /\s*(<=>|<->|⇌|⇄|↔|->|=>|→|⟶)\s*/g; // bez „-->”: „OH-->” to jon OH⁻ i strzałka
    // niemetale i półmetale: „O2-” może być O²⁻ albo O₂⁻ (pytamy), a w „po kolei” idą po metalach
    const NONMETALS = new Set(['H', 'He', 'B', 'C', 'N', 'O', 'F', 'Ne', 'Si', 'P', 'S', 'Cl', 'Ar', 'As', 'Se', 'Br', 'Kr', 'Te', 'I', 'Xe', 'At', 'Rn']);

    /** znaki z klawiatury, kopiowania i skanera → zapis mhchem @param {string} s */
    function normalize(s) {
        return String(s)
            .replace(/[₀-₉]/g, (c) => String(SUB.indexOf(c)))
            .replace(/([⁰¹²³⁴⁵⁶⁷⁸⁹]*)([⁺⁻])/g, (_m, d, sg) => '^' + Array.from(String(d), (c) => SUP.indexOf(c)).join('') + (sg === '⁺' ? '+' : '-'))
            .replace(/[−–]/g, '-')
            .replace(/[·•⋅∙]/g, '*')
            .replace(ARROWS, (_m, a) => (/^(?:<=>|<->|⇌|⇄|↔)$/.test(a) ? ' <=> ' : ' -> '))
            .replace(/\s+/g, ' ')
            .trim();
    }

    /** @param {Record<string, number>} to @param {Record<string, number>} from @param {number} k */
    function addAtoms(to, from, k) { for (const s in from) to[s] = (to[s] || 0) + from[s] * k; }

    /** jednostki wzoru do zamknięcia nawiasu (albo końca wzoru) @param {string} str @param {number} i @param {string|null} close @returns {{atoms: Record<string, number>, end: number}|null} */
    function group(str, i, close) {
        /** @type {Record<string, number>} */ const atoms = {};
        let j = i;
        while (j < str.length) {
            const c = str[j];
            if (c === '(' || c === '[') {
                if (/^\((?:s|l|g|aq)\)/.test(str.slice(j))) break; // stan skupienia, nie grupa
                const end = c === '(' ? ')' : ']';
                const r = group(str, j + 1, end);
                if (!r || r.end === j + 1) return null;
                j = r.end + 1;
                const d = /^\d+/.exec(str.slice(j));
                if (d) j += d[0].length;
                addAtoms(atoms, r.atoms, d ? +d[0] : 1);
            } else if (c >= 'A' && c <= 'Z') {
                const sym = /** @type {RegExpExecArray} */ (/^[A-Z][a-z]?/.exec(str.slice(j)))[0];
                if (!EL()[sym]) return null;
                j += sym.length;
                const d = /^\d+/.exec(str.slice(j));
                if (d) j += d[0].length;
                atoms[sym] = (atoms[sym] || 0) + (d ? +d[0] : 1);
            } else break;
        }
        if (close && str[j] !== close) return null;
        return { atoms, end: j };
    }

    /** substancja od pozycji i (bez współczynnika i stanu) @param {string} str @param {number} i @returns {{sp: Species, end: number}|null} */
    function speciesAt(str, i) {
        const em = /^e(?:\^\{-\}|\^-|-)/.exec(str.slice(i));
        if (em) return { sp: { formula: 'e', atoms: {}, charge: -1, electron: true }, end: i + em[0].length };
        /** @type {Record<string, number>} */ const atoms = {};
        let j = i, first = true;
        for (;;) { // części hydratu: CuSO4*5H2O
            let mult = 1;
            if (!first) { const m = /^\d+/.exec(str.slice(j)); if (m) { mult = +m[0]; j += m[0].length; } }
            const r = group(str, j, null);
            if (!r || r.end === j) return null;
            addAtoms(atoms, r.atoms, mult);
            j = r.end;
            if (str[j] === '*' || (str[j] === '.' && /[\dA-Z([]/.test(str[j + 1] || ''))) { j++; first = false; continue; }
            break;
        }
        const formula = str.slice(i, j).replace(/\./g, '*');
        let charge = 0;
        const rest = str.slice(j);
        let m;
        if ((m = /^\^\{?(\d*)([+-])\}?/.exec(rest))) { charge = (m[2] === '+' ? 1 : -1) * (m[1] ? +m[1] : 1); j += m[0].length; }
        else if ((m = /^\^\{?([+-])(\d+)\}?/.exec(rest))) { charge = (m[1] === '+' ? 1 : -1) * +m[2]; j += m[0].length; }
        else if (rest[0] === '-') { charge = -1; j++; }
        // „H+ + OH-” i „Na+” to jony, a „H2+O2” to plus między substancjami: znak jest ładunkiem, gdy dalej nic albo „+”, stan, strzałka gazu/osadu
        else if (rest[0] === '+' && /^\+\s*(?:$|\+|\((?:s|l|g|aq)\)|[↑↓])/.test(rest)) { charge = 1; j++; }
        for (const s in atoms) if (!atoms[s]) delete atoms[s];
        if (!Object.keys(atoms).length) return null;
        // „Zn2+”, „Fe3+” z klawiatury telefonu: jeden metal, cyfry i sam znak (bez ^) to ładunek jonu, nie indeks (mhchem czytałby Zn₂⁺).
        // Niemetal („O2-”, „S2-”, „I3-”) bywa i tym, i tym (O²⁻ / O₂⁻), więc nie zgadujemy: ambiguousIon podpowie zapis z ^.
        const mono = /^([A-Z][a-z]?)(\d+)$/.exec(formula);
        if (mono && charge && !/^\^/.test(rest)) {
            if (NONMETALS.has(mono[1])) return null;
            return { sp: { formula: mono[1], atoms: { [mono[1]]: 1 }, charge: charge * +mono[2] }, end: j };
        }
        return { sp: { formula, atoms, charge }, end: j };
    }

    /** jedna strona reakcji: „2H2 + O2” @param {string} str @returns {Term[]|null} */
    function parseSide(str) {
        /** @type {Term[]} */ const terms = [];
        const n = str.length;
        let i = 0;
        const ws = () => { while (i < n && str[i] === ' ') i++; };
        for (;;) {
            ws();
            let coef = null;
            const cm = /^(\d+(?:\/\d+)?) ?/.exec(str.slice(i));
            if (cm && /[A-Z([e]/.test(str[i + cm[0].length] || '')) { coef = cm[1]; i += cm[0].length; }
            const r = speciesAt(str, i);
            if (!r) return null;
            i = r.end;
            const st = /^ ?\((s|l|g|aq)\)/.exec(str.slice(i));
            if (st) i += st[0].length;
            if (str[i] === '↑' || str[i] === '↓') i++; // znak gazu/osadu: tylko zapis, nie zmienia bilansu
            terms.push(Object.assign({}, r.sp, { coef, state: st ? st[1] : null }));
            ws();
            if (i >= n) return terms;
            if (str[i] !== '+') return null;
            i++;
        }
    }

    /** coś, czego matematyka nie zapisze tak samo: indeks, nawias, ładunek, stan, hydrat albo dwuliterowy symbol @param {Term} t */
    // sama gwiazdka nie świadczy o chemii („P = U*I” to fizyka); prawdziwy hydrat ma cyfrę (CuSO4*5H2O)
    const chemShape = (t) => !!t.electron || t.charge !== 0 || !!t.state || /[\d()[\]]/.test(t.formula) || Object.keys(t.atoms).some((s) => s.length === 2);

    /** cała reakcja; null = to nie reakcja (albo zapis z błędem) @param {string} raw @returns {Reaction|null} */
    function parseReaction(raw) {
        const s = normalize(raw).replace(/^(?:zbilansuj|zbilansować|bilansuj|balance) /i, '').replace(/ ?[=?]+$/, ''); // „… -> H2O =” jak w kalkulatorze
        let parts, arrow = /** @type {'->'|'<=>'} */ ('->');
        if (/ (?:->|<=>) /.test(s)) {
            parts = s.split(/ (->|<=>) /);
            if (parts.length !== 3) return null;
            arrow = /** @type {any} */ (parts[1]);
            parts = [parts[0], parts[2]];
        } else {
            parts = s.split('=');
            if (parts.length !== 2) return null;
        }
        const left = parseSide(parts[0].trim()), right = parseSide(parts[1].trim());
        if (!left || !right || !left.length || !right.length) return null;
        if (!left.concat(right).some(chemShape)) return null; // „300 K -> C”, „B + C = BC”: jednostki i litery, nie chemia
        return { left, right, arrow };
    }

    /** sam wzór (masa molowa): „CuSO4*5H2O”, „SO4^2-” @param {string} raw @returns {Species|null} */
    function parseSpecies(raw) {
        const s = normalize(raw);
        const r = speciesAt(s, 0);
        return r && r.end === s.length && !r.sp.electron ? r.sp : null;
    }

    /** @param {Species} sp */
    const molarMass = (sp) => Object.keys(sp.atoms).reduce((sum, s) => sum + EL()[s].mass * sp.atoms[s], 0);

    const chargeCe = (/** @type {number} */ q) => q ? '^{' + (Math.abs(q) > 1 ? Math.abs(q) : '') + (q > 0 ? '+' : '-') + '}' : '';
    /** substancja w zapisie mhchem (bez współczynnika) @param {Term|Species} t */
    function speciesCe(t) {
        if (t.electron) return 'e-';
        const st = /** @type {Term} */ (t).state;
        return t.formula + chargeCe(t.charge) + (st ? '(' + st + ')' : '');
    }
    const supDigits = (/** @type {string} */ d) => Array.from(d, (c) => SUP[+c]).join('');
    /** substancja tekstem z indeksami Unicode: CuSO₄·5H₂O, SO₄²⁻ @param {Term|Species} t */
    function speciesText(t) {
        if (t.electron) return 'e⁻';
        const f = t.formula.replace(/(\*)?(\d+)/g, (_m, dot, d) => (dot ? '·' + d : Array.from(String(d), (c) => SUB[+c]).join(''))).replace(/\*/g, '·');
        const q = t.charge ? (Math.abs(t.charge) > 1 ? supDigits(String(Math.abs(t.charge))) : '') + (t.charge > 0 ? '⁺' : '⁻') : '';
        const st = /** @type {Term} */ (t).state;
        return f + q + (st ? '(' + st + ')' : '');
    }

    /** wszystkie substancje po kolei: lewa, potem prawa @param {Reaction} r */
    const allTerms = (r) => r.left.concat(r.right);

    /**
     * reakcja w zapisie mhchem; coefs[i] = gotowy kawałek \ce przed i-tą substancją (null = bez współczynnika)
     * @param {Reaction} r @param {(string|null)[]} coefs
     */
    function reactionCe(r, coefs) {
        const side = (/** @type {Term[]} */ ts, /** @type {number} */ off) => ts.map((t, i) => (coefs[off + i] || '') + speciesCe(t)).join(' + ');
        return side(r.left, 0) + (r.arrow === '<=>' ? ' <=> ' : ' -> ') + side(r.right, r.left.length);
    }
    /** reakcja tekstem: „C₃H₈ + 5O₂ → 3CO₂ + 4H₂O” (1 nie piszemy) @param {Reaction} r @param {(string|number|bigint)[]} coefs */
    function reactionText(r, coefs) {
        const c = (/** @type {number} */ i) => { const v = String(coefs[i]); return v === '1' ? '' : v; };
        const side = (/** @type {Term[]} */ ts, /** @type {number} */ off) => ts.map((t, i) => c(off + i) + speciesText(t)).join(' + ');
        return side(r.left, 0) + (r.arrow === '<=>' ? ' ⇌ ' : ' → ') + side(r.right, r.left.length);
    }

    /**
     * rysunek pola („Kartka”): cała reakcja z wpisanymi współczynnikami, także w trakcie pisania — strzałka już jest,
     * strona może być pusta albo kończyć się „+” („C3H8 + O2 ->”, „… -> CO2 +”); null = to nie chemia @param {string} raw
     */
    function drawCe(raw) {
        const r = parseReaction(raw);
        if (r) return reactionCe(r, allTerms(r).map((t) => t.coef));
        const parts = normalize(raw).split(/ ?(->|<=>) ?/);
        if (parts.length !== 3) return null;
        const sides = [parts[0], parts[2]].map((x) => x.replace(/ ?\+$/, '').trim());
        if (!sides[0]) return null;
        const ts = sides.map((x) => (x ? parseSide(x) : []));
        if (!ts[0] || !ts[1] || !ts[0].concat(ts[1]).some(chemShape)) return null;
        const plus = [parts[0], parts[2]].map((x) => (/\+ ?$/.test(x) ? ' +' : '')); // wpisany „+” zostaje na rysunku
        const side = (/** @type {Term[]} */ xs) => xs.map((t) => (t.coef || '') + speciesCe(t)).join(' + ');
        return (side(ts[0]) + plus[0] + ' ' + parts[1] + ' ' + side(ts[1]) + plus[1]).trim();
    }

    /**
     * dlaczego wpis ze strzałką nie jest poprawną reakcją — tylko gdy to wyraźnie próba chemii (któryś wzór jest poprawny
     * albo całość z wielkimi literami jest reakcją); „lim x->0”, „5 km -> m” dają null @param {string} raw @returns {string|null}
     */
    function whyNot(raw) {
        const s = normalize(raw).replace(/^(?:zbilansuj|zbilansować|bilansuj|balance) /i, '').replace(/ ?[=?]+$/, '');
        const parts = s.split(/ (?:->|<=>) /);
        if (parts.length !== 2 || !parts[0].trim() || !parts[1].trim()) return null;
        const toks = parts.join(' + ').split(/ ?\+ (?=\S)/).map((x) => x.trim().replace(/^\d+(?:\/\d+)? ?/, '').replace(/ ?\((?:s|l|g|aq)\)$|[↑↓]$/, '')).filter(Boolean);
        const bad = toks.find((x) => { const r = speciesAt(x, 0); return !r || r.end !== x.length; });
        if (!bad) return null;
        const someOk = toks.some((x) => { const r = speciesAt(x, 0); return !!r && r.end === x.length && chemShape(/** @type {any} */ (Object.assign({ state: null }, r.sp))); });
        const upper = parseReaction(s.replace(/[a-z]+/g, (w) => w.toUpperCase()));
        if (!someOk && !upper) return null;
        const amb = /^([A-Z][a-z]?)(\d+)([+-])$/.exec(bad);
        if (amb && NONMETALS.has(amb[1])) return 'Zapis ' + bad + ' jest niejednoznaczny: ' + amb[1] + '^' + amb[2] + amb[3] + ' (jeden atom) czy ' + amb[1] + amb[2] + '^' + amb[3] + ' (cząsteczka)?';
        if (/^[a-z]/.test(bad)) return 'Symbole pierwiastków piszemy wielką literą, np. CO2, NaCl (nie ' + bad + ')';
        const sym = (bad.match(/[A-Z][a-z]?/g) || []).find((x) => !EL()[x]);
        if (sym) return 'Nie znam pierwiastka ' + sym + ' (we wzorze ' + bad + '). Druga litera symbolu jest mała: Cl, Na, Fe';
        return 'Nie umiem przeczytać wzoru ' + bad;
    }

    const API = { NONMETALS, whyNot, normalize, parseReaction, drawCe, parseSpecies, molarMass, speciesCe, speciesText, reactionCe, reactionText, allTerms };
    g.MATM0_CHEM = API;
    if (typeof module !== 'undefined' && module.exports) module.exports = API;
})();
