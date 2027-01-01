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
     * @typedef {'acidic'|'basic'|'neutral'} Medium
     * @typedef {{left: Term[], right: Term[], arrow: '->'|'<=>', medium?: Medium}} Reaction
     */

    const SUB = '₀₁₂₃₄₅₆₇₈₉', SUP = '⁰¹²³⁴⁵⁶⁷⁸⁹';
    // tylko strzałki (Mateusz 2026-12-13): „=” zostaje dla matematyki; bez „-->” („OH-->” to jon OH⁻ i strzałka), bez „↔” (rezonans, nie równowaga)
    const ARROW_AT = /^\s*(<=>|⇌|⇄|->|=>|→|⇒|⟶)\s*/; // „=>” i „⇒” to zwykła strzałka (audyt 2027-01)
    // niemetale i półmetale: „O2-” może być O²⁻ albo O₂⁻ (pytamy), a w „po kolei” idą po metalach
    const NONMETALS = new Set(['H', 'He', 'B', 'C', 'N', 'O', 'F', 'Ne', 'Si', 'P', 'S', 'Cl', 'Ar', 'As', 'Se', 'Br', 'Kr', 'Te', 'I', 'Xe', 'At', 'Rn']);

    /**
     * znaki z klawiatury, kopiowania i skanera → zapis mhchem, z mapą: znak k wyniku pochodzi z map[k] = [od, do) we wpisie
     * (rysunek w polu stawia kursor w miejscach tekstu, który pisze użytkownik) @param {string} raw @returns {{s: string, map: number[][]}}
     */
    function normalizeMap(raw) {
        const r = String(raw), out = /** @type {string[]} */ ([]), map = /** @type {number[][]} */ ([]);
        const push = (/** @type {string} */ t, /** @type {number} */ a, /** @type {number} */ b) => {
            for (const ch of t) {
                if (ch === ' ' && (!out.length || out[out.length - 1] === ' ')) continue; // jedna spacja, bez spacji na początku
                out.push(ch); map.push([a, b]);
            }
        };
        let i = 0, m;
        while (i < r.length) {
            const rest = r.slice(i), c = r[i];
            if ((m = ARROW_AT.exec(rest))) {
                const a = i + m[0].indexOf(m[1]);
                push(/^(?:<=>|⇌|⇄)$/.test(m[1]) ? ' <=> ' : ' -> ', a, a + m[1].length);
                i += m[0].length;
            } else if ((m = /^([⁰¹²³⁴⁵⁶⁷⁸⁹]*)([⁺⁻])/.exec(rest))) {
                push('^' + Array.from(m[1], (d) => SUP.indexOf(d)).join('') + (m[2] === '⁺' ? '+' : '-'), i, i + m[0].length);
                i += m[0].length;
            } else if ((m = /^\s+/.exec(rest))) { push(' ', i, i + m[0].length); i += m[0].length; }
            else {
                const k = SUB.indexOf(c);
                push(k >= 0 ? String(k) : /[−–]/.test(c) ? '-' : /[·•⋅∙]/.test(c) ? '*' : c, i, i + 1);
                i++;
            }
        }
        if (out[out.length - 1] === ' ') { out.pop(); map.pop(); }
        return { s: out.join(''), map };
    }
    /** @param {string} raw */
    const normalize = (raw) => normalizeMap(raw).s;
    /** @typedef {{k: string, a: number, b: number}} Tok kawałek zapisu (pozycje w napisie po normalize) */

    /** @param {Record<string, number>} to @param {Record<string, number>} from @param {number} k */
    function addAtoms(to, from, k) { for (const s in from) to[s] = (to[s] || 0) + from[s] * k; }

    /** jednostki wzoru do zamknięcia nawiasu (albo końca wzoru) @param {string} str @param {number} i @param {string|null} close @returns {{atoms: Record<string, number>, end: number}|null} */
    function group(str, i, close, tk = /** @type {Tok[]|null} */ (null)) {
        /** @type {Record<string, number>} */ const atoms = {};
        let j = i;
        while (j < str.length) {
            const c = str[j];
            if (c === '(' || c === '[') {
                if (/^\((?:s|l|g|aq)\)/.test(str.slice(j))) break; // stan skupienia, nie grupa
                const end = c === '(' ? ')' : ']';
                if (tk) tk.push({ k: 'open', a: j, b: j + 1 });
                const r = group(str, j + 1, end, tk);
                if (!r || r.end === j + 1) return null;
                if (tk) tk.push({ k: 'close', a: r.end, b: r.end + 1 });
                j = r.end + 1;
                const d = /^\d+/.exec(str.slice(j));
                if (d) { if (tk) tk.push({ k: 'sub', a: j, b: j + d[0].length }); j += d[0].length; }
                addAtoms(atoms, r.atoms, d ? +d[0] : 1);
            } else if (c >= 'A' && c <= 'Z') {
                const sym = /** @type {RegExpExecArray} */ (/^[A-Z][a-z]?/.exec(str.slice(j)))[0];
                if (!EL()[sym]) return null;
                if (tk) tk.push({ k: 'el', a: j, b: j + sym.length });
                j += sym.length;
                const d = /^\d+/.exec(str.slice(j));
                if (d) { if (tk) tk.push({ k: 'sub', a: j, b: j + d[0].length }); j += d[0].length; }
                atoms[sym] = (atoms[sym] || 0) + (d ? +d[0] : 1);
            } else break;
        }
        if (close && str[j] !== close) return null;
        return { atoms, end: j };
    }

    /** substancja od pozycji i (bez współczynnika i stanu) @param {string} str @param {number} i @returns {{sp: Species, end: number}|null} */
    function speciesAt(str, i, tk = /** @type {Tok[]|null} */ (null)) {
        const em = /^e(?:\^[{(]-[})]|\^-|-)/.exec(str.slice(i));
        if (em) {
            if (tk) tk.push({ k: 'el', a: i, b: i + 1 }, { k: 'chg', a: i + 1, b: i + em[0].length });
            return { sp: { formula: 'e', atoms: {}, charge: -1, electron: true }, end: i + em[0].length };
        }
        const loc = tk ? /** @type {Tok[]} */ ([]) : null; // kawałki dopiero po udanym odczycie całej substancji
        /** @type {Record<string, number>} */ const atoms = {};
        let j = i, first = true;
        for (;;) { // części hydratu: CuSO4*5H2O
            let mult = 1;
            if (!first) { const m = /^\d+/.exec(str.slice(j)); if (m) { mult = +m[0]; if (loc) loc.push({ k: 'mult', a: j, b: j + m[0].length }); j += m[0].length; } }
            const r = group(str, j, null, loc);
            if (!r || r.end === j) return null;
            addAtoms(atoms, r.atoms, mult);
            j = r.end;
            if (str[j] === '*' || (str[j] === '.' && /[\dA-Z([]/.test(str[j + 1] || ''))) { if (loc) loc.push({ k: 'dot', a: j, b: j + 1 }); j++; first = false; continue; }
            break;
        }
        const j0 = j;
        const formula = str.slice(i, j).replace(/\./g, '*');
        let charge = 0;
        const rest = str.slice(j);
        let m;
        // „^2+”, „^{2+}” (mhchem) i „^(2+)” (klawisz potęgi □ⁿ na „Wzorach”)
        if ((m = /^\^[{(]?(\d*)([+-])[})]?/.exec(rest))) { charge = (m[2] === '+' ? 1 : -1) * (m[1] ? +m[1] : 1); j += m[0].length; }
        else if ((m = /^\^[{(]?([+-])(\d+)[})]?/.exec(rest))) { charge = (m[1] === '+' ? 1 : -1) * +m[2]; j += m[0].length; }
        else if (rest[0] === '-') { charge = -1; j++; }
        // „H+ + OH-” i „Na+” to jony, a „H2+O2” to plus między substancjami: znak jest ładunkiem, gdy dalej nic albo „+”, stan, strzałka gazu/osadu
        else if (rest[0] === '+' && /^\+\s*(?:$|\+|\((?:s|l|g|aq)\)|[↑↓])/.test(rest)) { charge = 1; j++; }
        for (const s in atoms) if (!atoms[s]) delete atoms[s];
        if (!Object.keys(atoms).length) return null;
        if (loc && j > j0) loc.push({ k: 'chg', a: j0, b: j });
        // „Zn2+”, „Fe3+” z klawiatury telefonu: jeden metal, cyfry i sam znak (bez ^) to ładunek jonu, nie indeks (mhchem czytałby Zn₂⁺).
        // Niemetal („O2-”, „S2-”, „I3-”) bywa i tym, i tym (O²⁻ / O₂⁻), więc nie zgadujemy: ambiguousIon podpowie zapis z ^.
        const mono = /^([A-Z][a-z]?)(\d+)$/.exec(formula);
        if (mono && charge && !/^\^/.test(rest)) {
            if (NONMETALS.has(mono[1])) return null;
            if (tk && loc) tk.push(loc[0], { k: 'chg', a: loc[1].a, b: j }); // cyfry i znak to jeden ładunek: Zn²⁺
            return { sp: { formula: mono[1], atoms: { [mono[1]]: 1 }, charge: charge * +mono[2] }, end: j };
        }
        // „[Cu(NH3)4]2+”, „[Fe(CN)6]3-”: nawias kwadratowy na cały wzór, cyfry i sam znak to ładunek jonu kompleksowego, nie indeks
        const cx = /^\[(.*)\](\d+)$/.exec(formula);
        if (cx && charge && !/^\^/.test(rest) && group(cx[1], 0, null) && /** @type {{end: number}} */ (group(cx[1], 0, null)).end === cx[1].length) {
            const n = +cx[2];
            for (const s in atoms) atoms[s] /= n;
            if (tk && loc) tk.push(...loc.slice(0, -2), { k: 'chg', a: loc[loc.length - 2].a, b: j });
            return { sp: { formula: '[' + cx[1] + ']', atoms, charge: charge * n }, end: j };
        }
        if (tk && loc) tk.push(...loc);
        return { sp: { formula, atoms, charge }, end: j };
    }

    /** jedna strona reakcji: „2H2 + O2” @param {string} str @returns {Term[]|null} */
    function parseSide(str, tk = /** @type {Tok[]|null} */ (null)) {
        /** @type {Term[]} */ const terms = [];
        const n = str.length;
        let i = 0;
        const ws = () => { while (i < n && str[i] === ' ') i++; };
        for (;;) {
            ws();
            let coef = null;
            const cm = /^(\d+(?:\/\d+)?) ?/.exec(str.slice(i));
            if (cm && /[A-Z([e]/.test(str[i + cm[0].length] || '')) { coef = cm[1]; if (tk) tk.push({ k: 'coef', a: i, b: i + cm[1].length }); i += cm[0].length; }
            const r = speciesAt(str, i, tk);
            if (!r) return null;
            i = r.end;
            const st = /^ ?\((s|l|g|aq)\)/.exec(str.slice(i));
            if (st) { if (tk) tk.push({ k: 'state', a: i + st[0].indexOf('('), b: i + st[0].length }); i += st[0].length; }
            if (str[i] === '↑' || str[i] === '↓') { if (tk) tk.push({ k: str[i] === '↑' ? 'up' : 'down', a: i, b: i + 1 }); i++; } // znak gazu/osadu: tylko zapis, nie zmienia bilansu
            terms.push(Object.assign({}, r.sp, { coef, state: st ? st[1] : null }));
            ws();
            if (i >= n) return terms;
            if (str[i] !== '+') return null;
            if (tk) tk.push({ k: 'op', a: i, b: i + 1 });
            i++;
        }
    }
    /** strona z kawałkami przesuniętymi o start strony w całym napisie @param {string} str @param {number} base @param {Tok[]|null} tk */
    function sideAt(str, base, tk) {
        const loc = tk ? /** @type {Tok[]} */ ([]) : null, r = parseSide(str, loc);
        if (r && tk && loc) for (const t of loc) tk.push({ k: t.k, a: t.a + base, b: t.b + base });
        return r;
    }

    /** coś, czego matematyka nie zapisze tak samo: indeks, nawias, ładunek, stan, hydrat albo dwuliterowy symbol @param {Term} t */
    // sama gwiazdka nie świadczy o chemii („P = U*I” to fizyka); prawdziwy hydrat ma cyfrę (CuSO4*5H2O)
    const chemShape = (t) => !!t.electron || t.charge !== 0 || !!t.state || /[\d()[\]]/.test(t.formula) || Object.keys(t.atoms).some((s) => s.length === 2);

    // środowisko na końcu wpisu (K2c): „w środowisku kwaśnym / zasadowym / obojętnym”, „acidic / basic / neutral”
    const MEDIUM_TAIL = /(?:\s*[,;]\s*|\s+)(?:(?:w\s+)?[sś]rodowisk[uo]\s+|in\s+)?(kwa[sś]n(?:ym|e)|zasadow(?:ym|e)|oboj[eę]tn(?:ym|e)|acidic|basic|alkaline|neutral)(?:\s+(?:medium|solution))?$/i;
    /** napis do odczytu: normalize bez słowa „zbilansuj”/„uzgodnij”, środowiska na końcu i końcowego „=”/„?” („… -> H2O =”) @param {string} raw */
    function prep(raw) {
        const nm = normalizeMap(raw);
        const p = /^(?:zbilansuj|zbilansować|bilansuj|uzgodnij|balance)(?:: ?| )(?:(?:reakcj[eę]|r[oó]wnanie(?: reakcji)?)(?:: ?| ))?/i.exec(nm.s), t = / ?[=?]+$/.exec(nm.s);
        const from = p ? p[0].length : 0;
        let to = t ? t.index : nm.s.length;
        /** @type {Medium|null} */ let medium = null;
        /** @type {[number, number]|null} */ let mediumSpan = null;
        const body = nm.s.slice(from, Math.max(from, to));
        const mm = MEDIUM_TAIL.exec(body);
        if (mm) {
            const w = mm[1].toLowerCase();
            medium = /^kwa|^acid/.test(w) ? 'acidic' : /^zas|^bas|^alk/.test(w) ? 'basic' : 'neutral';
            const lead = /^\s*[,;]?\s*/.exec(mm[0]);
            const sIdx = from + mm.index + (lead ? lead[0].length : 0);
            if (sIdx < to && nm.map[sIdx] && nm.map[to - 1]) mediumSpan = [nm.map[sIdx][0], nm.map[to - 1][1]];
            to = from + mm.index;
        }
        return { s: nm.s.slice(from, Math.max(from, to)), map: nm.map.slice(from, Math.max(from, to)), word: p ? [nm.map[0][0], nm.map[p[0].trimEnd().length - 1][1]] : null, medium, mediumSpan };
    }
    /** @param {string} s @param {Tok[]|null} tk @param {Medium|null} [medium] @returns {Reaction|null} */
    function reactionIn(s, tk, medium = null) {
        const m = / (->|<=>) /.exec(s);
        if (!m || s.indexOf(' -> ', m.index + 1) >= 0 || s.indexOf(' <=> ', m.index + 1) >= 0) return null;
        const loc = tk ? /** @type {Tok[]} */ ([]) : null;
        const left = sideAt(s.slice(0, m.index), 0, loc), right = sideAt(s.slice(m.index + m[0].length), m.index + m[0].length, loc);
        if (!left || !right || !left.length || !right.length) return null;
        if (!left.concat(right).some(chemShape)) return null; // „300 K -> C”, „B + C -> BC”: jednostki i litery, nie chemia
        if (tk && loc) tk.push(...loc, { k: m[1] === '<=>' ? 'eq' : 'arrow', a: m.index + 1, b: m.index + 1 + m[1].length });
        /** @type {Reaction} */ const out = { left, right, arrow: /** @type {'->'|'<=>'} */ (m[1]) };
        if (medium) out.medium = medium;
        return out;
    }
    /** @param {string} raw @returns {Reaction|null} */
    const parseReaction = (raw) => { const P = prep(raw); return reactionIn(P.s, null, P.medium); };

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
        const d = scanDraw(raw);
        if (!d) return null;
        if (d.r) return reactionCe(d.r, allTerms(d.r).map((t) => t.coef));
        const side = (/** @type {Term[]} */ xs) => xs.map((t) => (t.coef || '') + speciesCe(t)).join(' + ');
        return (side(d.sides[0]) + d.plus[0] + ' ' + d.arrow + ' ' + side(d.sides[1]) + d.plus[1]).trim();
    }
    /**
     * odczyt do rysunku: cała reakcja albo reakcja w trakcie pisania (strzałka już jest, strona może być pusta albo kończyć się „+”);
     * tk = kawałki z pozycjami w prep(raw).s @param {string} raw @param {Tok[]|null} [tk]
     */
    function scanDraw(raw, tk = null) {
        const P = prep(raw), s = P.s, full = tk ? /** @type {Tok[]} */ ([]) : null;
        const r = reactionIn(s, full, P.medium);
        if (r) { if (tk && full) tk.push(...full); return { P, r, sides: [], plus: ['', ''], arrow: '' }; }
        const m = / ?(->|<=>) ?/.exec(s);
        if (!m || / ?(?:->|<=>)/.test(s.slice(m.index + m[0].length))) return null;
        const L = s.slice(0, m.index), R = s.slice(m.index + m[0].length), loc = tk ? /** @type {Tok[]} */ ([]) : null;
        const cut = (/** @type {string} */ x) => x.replace(/ ?\+ ?$/, '');
        const lt = cut(L).trim(), rt = cut(R).trim();
        if (!lt) return null;
        const sides = [sideAt(lt, L.length - L.trimStart().length, loc), rt ? sideAt(rt, m.index + m[0].length + (R.length - R.trimStart().length), loc) : []];
        if (!sides[0] || !sides[1] || !sides[0].concat(sides[1]).some(chemShape)) return null;
        const plus = [L, R].map((x) => (/\+ ?$/.test(x) ? ' +' : '')); // wpisany „+” zostaje na rysunku
        if (tk && loc) {
            tk.push(...loc, { k: m[1] === '<=>' ? 'eq' : 'arrow', a: m.index + m[0].indexOf(m[1]), b: m.index + m[0].indexOf(m[1]) + m[1].length });
            [[L, 0], [R, m.index + m[0].length]].forEach(([x, off]) => { const pm = /\+ ?$/.exec(/** @type {string} */ (x)); if (pm) tk.push({ k: 'op', a: /** @type {number} */ (off) + pm.index, b: /** @type {number} */ (off) + pm.index + 1 }); });
        }
        return { P, r: null, sides, plus, arrow: m[1] };
    }

    /**
     * rysunek pola („Kartka”) z mapą pozycji (\htmlData{at=od-do}) jak przy matematyce: kursor w środku reakcji, ←/→ po kawałkach,
     * mały kursor w indeksie i w ładunku. Te same zasady co odczyt (kawałki z parsera), null = to nie chemia @param {string} raw
     */
    function drawLatex(raw) {
        const tk = /** @type {Tok[]} */ ([]), d = scanDraw(raw, tk);
        if (!d) return null;
        const { s, map, word } = d.P;
        const at = (/** @type {Tok} */ t, /** @type {string} */ tex, extra = '') => '\\htmlData{at=' + map[t.a][0] + '-' + map[t.b - 1][1] + extra + '}{' + tex + '}';
        const txt = (/** @type {Tok} */ t) => s.slice(t.a, t.b);
        tk.sort((x, y) => x.a - y.a);
        let out = word ? '\\htmlData{at=' + word[0] + '-' + word[1] + ',unit=1}{\\text{' + String(raw).slice(word[0], word[1]) + '}}\\ ' : '';
        for (const t of tk) {
            const v = txt(t);
            if (t.k === 'el') out += at(t, '\\mathrm{' + v + '}');
            else if (t.k === 'sub') out += '_{' + at(t, v) + '}';
            else if (t.k === 'chg') { const q = /(\d*)([+-])(\d*)/.exec(v.replace(/[\^{}()]/g, '')) || ['', '', v, '']; out += '^{' + at(t, (q[1] || q[3]) + '{' + q[2] + '}') + '}'; }
            else if (t.k === 'open' || t.k === 'close') out += at(t, v === '[' ? '\\lbrack' : v === ']' ? '\\rbrack' : v);
            else if (t.k === 'dot') out += at(t, '\\cdot');
            else if (t.k === 'coef' || t.k === 'mult') out += at(t, v);
            else if (t.k === 'state') out += at(t, '\\mathrm{' + v + '}');
            else if (t.k === 'up' || t.k === 'down') out += at(t, t.k === 'up' ? '\\uparrow' : '\\downarrow');
            else if (t.k === 'op') out += '\\mathbin{' + at(t, '+') + '}'; // odstępy jak przy działaniu
            else if (t.k === 'arrow' || t.k === 'eq') out += '\\mathrel{' + at(t, t.k === 'eq' ? '\\rightleftharpoons' : '\\longrightarrow', ',unit=1') + '}';
        }
        if (d.P.mediumSpan) out += '\\ \\htmlData{at=' + d.P.mediumSpan[0] + '-' + d.P.mediumSpan[1] + ',unit=1}{\\text{' + String(raw).slice(d.P.mediumSpan[0], d.P.mediumSpan[1]) + '}}';
        return out;
    }
    /**
     * „CO2+” na samym końcu wpisu: „+” tuż za wzorem czytamy jak w mhchem — ładunek (CO₂⁺); w trakcie pisania to zwykle plus przed
     * następnym wzorem. { at: indeks „+” we wpisie, ion: jon tekstem } albo null (też „Zn2+”: cyfra i znak przy metalu to na pewno jon)
     * @param {string} raw @returns {{at: number, ion: string}|null}
     */
    function chargeTail(raw) {
        const r0 = String(raw);
        if (!/[A-Za-z0-9)\]]\+$/.test(r0)) return null;
        const tk = /** @type {Tok[]} */ ([]), d = scanDraw(r0, tk);
        if (!d || !d.r) return null;
        const last = tk.reduce((x, y) => (y.a > x.a ? y : x));
        if (last.k !== 'chg' || d.P.s.slice(last.a, last.b) !== '+' || d.P.map[last.a][0] !== r0.length - 1) return null;
        const t = allTerms(d.r).filter((x) => x.charge === 1).pop();
        return t ? { at: r0.length - 1, ion: speciesText(t) } : null;
    }

    /**
     * dlaczego wpis ze strzałką nie jest poprawną reakcją — tylko gdy to wyraźnie próba chemii (któryś wzór jest poprawny
     * albo całość z wielkimi literami jest reakcją); „lim x->0”, „5 km -> m” dają null @param {string} raw @returns {string|null}
     */
    function whyNot(raw) {
        const s = prep(raw).s;
        const parts = s.split(/ (?:->|<=>) /).map((x) => x.replace(/ \+$/, '')); // „CO2 +” przed strzałką albo na końcu: wpis w trakcie pisania, nie zły wzór
        if (parts.length !== 2 || !parts[0].trim() || !parts[1].trim()) return null;
        // „+” między wzorami jak w odczycie: przed następnym wzorem, także bez spacji (H2S+HNO3); „Na+ (aq)”, „Fe^(3+)” to ładunki
        const toks = parts.join(' + ').split(/ ?\+ ?(?=[A-Za-z0-9[(])(?!\((?:s|l|g|aq)\))/).map((x) => x.trim().replace(/^\d+(?:\/\d+)? ?/, '').replace(/ ?\((?:s|l|g|aq)\)$|[↑↓]$/, '')).filter(Boolean);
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

    /** małe litery, które po poprawieniu dają symbole pierwiastków: „h2o”, „fe2o3”, „ca(oh)2” @param {string} w */
    const lowerFormula = (w) => {
        const words = /^[a-z][a-z\d()]*$/.test(w) ? w.match(/[a-z]+/g) || [] : [];
        // ok[i] = reszta od i dzieli się na symbole; od końca, bo rekurencja na „cococo…z” rosła wykładniczo i zamrażała kartę
        const splits = (/** @type {string} */ s) => {
            const ok = new Array(s.length + 1).fill(false);
            ok[s.length] = true;
            for (let i = s.length - 1; i >= 0; i--) ok[i] = [1, 2].some((n) => i + n <= s.length && ok[i + n] && EL()[s[i].toUpperCase() + s.slice(i + 1, i + n)]);
            return ok[0];
        };
        return words.length > 0 && words.every(splits);
    };
    /**
     * wpis, który prawie jest chemią i nic innego go nie policzyło: „Fe + O2 = Fe2O3”, „fe + o2 -> fe2o3”, „masa molowa h2o”.
     * „+” i brak indeksu 1 odróżniają reakcję od wzorów z fizyki (P1V1 = P2V2) @param {string} raw
     */
    function nearMiss(raw) {
        const say = (/** @type {string} */ text) => ({ value: null, unit: null, text, kind: 'chem', error: 'chem' });
        const mass = /^(?:masa molowa|molar mass)(?: (?:of|z|dla))? (\S+)$/i.exec(raw);
        if (mass) return lowerFormula(mass[1]) ? say('Symbole pierwiastków piszemy wielką literą, np. H2O, NaCl') : null;
        if (raw.indexOf('+') < 0) return null;
        const eq = raw.split('=');
        if (eq.length === 2 && !/[<>]/.test(raw) && !/[A-Za-z]1(?!\d)/.test(raw)) {
            const fixed = eq[0].trim() + ' -> ' + eq[1].trim(), r = parseReaction(fixed);
            const terms = r ? allTerms(r) : [], isCompound = (/** @type {Species} */ t) => Object.keys(t.atoms).length > 1;
            // znak rozpoznawczy: związek z indeksem (Fe2O3) albo związek i cząsteczka pierwiastka (Na + Cl2 = NaCl); „A + B = C” i „F = m*a” nie mają żadnego
            if (terms.some((t) => isCompound(t) && /\d/.test(t.formula)) || (terms.some(isCompound) && terms.some((t) => /^(?:H|N|O|F|Cl|Br|I)2$/.test(t.formula)))) return say('Użyj strzałki -> zamiast =');
        }
        const sides = raw.split(/\s*(?:<=>|->|=>|→|⇌)\s*/);
        const toks = sides.join(' + ').split(/\s*\+\s*/).map((x) => x.replace(/^\d+ ?/, ''));
        return sides.length === 2 && toks.some((x) => /\d/.test(x)) && toks.every(lowerFormula) ? say('Symbole pierwiastków piszemy wielką literą, np. Fe, O2, H2O') : null;
    }
    /** składniki masy molowej w kolejności ze wzoru @param {Species} sp */
    const massParts = (sp) => Object.keys(sp.atoms).map((el) => ({ el, n: sp.atoms[el], mass: EL()[el].mass }));

    const API = { NONMETALS, nearMiss, massParts, whyNot, normalize, parseReaction, drawCe, drawLatex, chargeTail, parseSpecies, molarMass, speciesCe, speciesText, reactionCe, reactionText, allTerms };
    g.MATM0_CHEM = API;
    if (typeof module !== 'undefined' && module.exports) module.exports = API;
})();
