// @ts-check
(function () {
    'use strict';
    // LaTeX z PP-FormulaNet → zapis parsera kalkulatora („lim n→∞ (2n+1)/(6n+5)”).
    // Zwraca { expr } albo { error } — nigdy nie zgaduje po cichu. Nieznana komenda (np. minus odczytany jako \\|)
    // daje „?” w zapisie i { uncertain: true }: skaner pokaże to i wstawi do pola dopiero po zgodzie.
    const SKIP = new Set(['\\,', '\\;', '\\:', '\\!', '\\ ', '\\quad', '\\qquad', '\\displaystyle', '\\textstyle',
        '\\scriptstyle', '\\left', '\\right', '\\big', '\\Big', '\\bigg', '\\Bigg', '\\bigl', '\\bigr', '\\Bigl', '\\Bigr',
        '\\biggl', '\\biggr', '\\Biggl', '\\Biggr', '~', '\\limits', '\\nolimits',
        '\\bf', '\\rm', '\\sf', '\\tt', '\\it', '\\boldmath']);
    // jawny odstęp: między cyframi znaczy, że model widział przerwę (zwykła spacja nic nie znaczy, bo rozdziela każdy znak)
    const RE_GAPS = /(?<!\\)(?:\\[ ,;:]|\\q?quad(?![a-zA-Z])|~)(?:\s|\\[ ,;:]|\\q?quad(?![a-zA-Z])|~)*/g;
    const RE_STYLE = /\\(?:math|text|display|script|bold|bf|rm|sf|tt|it)[a-z]*|\\!/g;
    const WORD = { '\\infty': '∞', '\\to': '→', '\\rightarrow': '→', '\\longrightarrow': '→', '\\cdot': '*', '\\times': '*', '\\ast': '*',
        '\\div': '/', '\\%': '%', '\\vert': '|',
        '\\pi': 'pi', '\\{': '(', '\\}': ')', '\\lbrace': '(', '\\rbrace': ')', '\\lbrack': '(', '\\rbrack': ')',
        '\\cdots': null, '\\ldots': null,
        // równania i nierówności (zgłoszenie 2026-12-01: „2x² − 5x − 3 = 0” z ekranu — model czytał dobrze, tłumacz odrzucał „=”);
        // kalkulator rozwiązuje je wprost (x^2-4<=0, 2x^2-5x-3=0)
        '\\approx': '≈', '\\simeq': '≈', '\\prime': "'",
        '\\leq': '≤', '\\le': '≤', '\\leqslant': '≤', '\\geq': '≥', '\\ge': '≥', '\\geqslant': '≥', '\\lt': '<', '\\gt': '>' };
    // [EN] D2: nazwy z rejestru funkcji (arcctg, cosec, sec, tgh…) — ta sama lista co w kalkulatorze i rysunku
    const _g = /** @type {any} */ (typeof window !== 'undefined' ? window : typeof self !== 'undefined' ? self : globalThis);
    const FNS = _g.MATM0_FNS || (typeof module !== 'undefined' && module.exports ? require('./math-fns.js') : { list: [] });
    const FUNCS = new Set(['sin', 'cos', 'tan', 'tg', 'cot', 'ctg', 'ln', 'log', 'exp', 'arcsin', 'arccos', 'arctan', 'arctg', 'sinh', 'cosh', 'tanh', 'sign', 'sgn', 'lim']
        .concat(...FNS.list.map((/** @type {any} */ F) => F.names)));
    const FRAC = new Set(['\\frac', '\\dfrac', '\\tfrac']);
    // funkcja (także z potęgą: cos^2, sin^(-1)) na końcu zapisu, czekająca na argument
    const FN_START = new RegExp('^(?:' + [...FUNCS].filter((f) => f !== 'lim').sort((a, b) => b.length - a.length).join('|') + ')');
    const FN_END = new RegExp('(?<![a-zA-Z_])(?:' + [...FUNCS].filter((f) => f !== 'lim').sort((a, b) => b.length - a.length).join('|') + ')(?:\\^(?:\\d+|\\([^()]*\\)))?\\s*$');
    const FUNC_STRIP = new RegExp('sqrt|pi|' + [...FUNCS].sort((a, b) => b.length - a.length).join('|'), 'g');
    const FONT_WRAP = new Set(['\\mathrm', '\\text', '\\mathbf', '\\mathsf', '\\mathtt', '\\mathit', '\\boldsymbol', '\\textbf', '\\textit', '\\textnormal']);
    // jednostka po liczbie (3½ cm); jednoliterowych (m, g, l) nie zgadujemy, bo to może być zmienna
    const UNITS = new Set(['mm', 'cm', 'dm', 'km', 'mg', 'dag', 'kg', 'ml', 'cl', 'dl', 'hl']);
    // jawna spacja LaTeX-owa (model rozróżnia przerwę po punkcie listy „2 . \ 5” od ułamka „2 . 5”)
    const LSP = '(?:\\\\(?:[ ,;:!]|q?quad)|~)';
    const BIN_OP = '(?:[+\\-*/=^_<>]|\\\\(?:cdot|times|ast|div|pm|mp|leq?|geq?|leqslant|geqslant|neq?)(?![a-zA-Z]))';
    const WRAP_OPEN = '(?:\\\\(?:operatorname\\*?|math[a-z]*|text[a-z]*)\\s*\\{\\s*)?';
    const RE_LBL_STUTTER = new RegExp(`^\\s*(?:${LSP}\\s*)*${WRAP_OPEN}[a-zA-Z]\\s*\\}?\\s*\\(\\s*${WRAP_OPEN}[a-zA-Z0-9]\\s*\\}?\\s*\\)\\s*(?:${LSP}\\s*)+(?=[fghy]\\s*\\(|\\\\(?:lim|frac|sqrt))`);
    const RE_LBL_RPAREN = new RegExp(`^\\s*(?:${LSP}\\s*)*${WRAP_OPEN}[a-zA-Z0-9](?:\\s*[a-zA-Z0-9]){0,2}\\s*\\}?\\s*\\)\\s*(?:${LSP}\\s*)*(?=\\S)`);
    const RE_LBL_PARENS_SP = new RegExp(`^\\s*(?:${LSP}\\s*)*${WRAP_OPEN}\\(\\s*${WRAP_OPEN}[a-zA-Z0-9](?:\\s*[a-zA-Z0-9])?\\s*\\}?\\s*\\)\\s*\\}?\\s*\\.?\\s*(?:${LSP}\\s*)+(?!${BIN_OP})(?=\\S)`);
    const RE_LBL_PARENS_OP = new RegExp(`^\\s*(?:${LSP}\\s*)*${WRAP_OPEN}\\(\\s*${WRAP_OPEN}[a-zA-Z0-9](?:\\s*[a-zA-Z0-9])?\\s*\\}?\\s*\\)\\s*\\}?\\s*\\.?\\s*(?=\\\\(?:lim|operatorname|mathop|mathrm|underset|frac|dfrac|tfrac|sqrt|left|int|sum|binom|log|ln|sin|cos|tan|cot|exp)(?![a-zA-Z])|lim)`);
    const RE_LBL_NUM_SP = new RegExp(`^\\s*(?:${LSP}\\s*)*[1-9](?:\\s*\\d)?\\s*[.,]\\s*(?:${LSP}\\s*)+(?!${BIN_OP})(?=\\S)`);
    const RE_LBL_NUM_NONDIG = new RegExp(`^\\s*(?:${LSP}\\s*)*[1-9](?:\\s*\\d)?\\s*\\.\\s*(?![\\d.,]|${BIN_OP})(?=\\S)`);
    const RE_LBL_ALPHA_SP = new RegExp(`^\\s*(?:${LSP}\\s*)*[a-zA-Z]\\s*\\.\\s*(?:${LSP}\\s*)+(?!${BIN_OP})(?=\\S)`);

    /** Zdejmuje etykietę zadania/podpunktu na początku LaTeX-a (przed wyrzuceniem spacji \\ , \\, , \\;):
     * „4. x²…”, „2. \\ 5(x+2)…”, „a) …”, „1) …”, „(a) \\ …”, „(2) \\frac…”, „a. \\ …”. Nie rusza ułamków („2.5x”, „0.5x”) ani „(a)+b”.
     * @param {string} s */
    function stripLabelPrefix(s) {
        for (const re of [RE_LBL_STUTTER, RE_LBL_RPAREN, RE_LBL_PARENS_SP, RE_LBL_PARENS_OP, RE_LBL_NUM_SP, RE_LBL_NUM_NONDIG, RE_LBL_ALPHA_SP]) {
            const next = s.replace(re, '');
            if (next !== s) return next;
        }
        return s;
    }

    /** Czy zdjęta etykieta mogła być częścią działania. 2: na pewno do sprawdzenia („3, 5+2” to też 3,5+2, „,5·8” to resztka 2,5·8; „(2x) (x+1)” i „(x) (x+1)” to iloczyny);
     * 1: do sprawdzenia, chyba że dalej stoi równanie („2. 5x = 3”, „(1) 4+3 = 7” to zwykłe numery zadań); 0: zwykła etykieta („a)”, „(ii)”, „1. x”).
     * @param {string} label @param {string} rest */
    function labelDoubt(label, rest) {
        const core = label.replace(/\\[a-zA-Z]+\*?|\\.|[\s{}~]/g, '');
        if (/^\d*[.,]$/.test(core)) return !/^\d/.test(bare(rest)) ? 0 : core.endsWith(',') ? 2 : 1;
        const inside = (/\((\w+)\)\.?$/.exec(core) || ['', ''])[1];
        return /^\d+$/.test(inside) ? 1 : /^[xyz]$|^(?![ivx]+$)\w{2,}$/.test(inside) ? 2 : 0;
    }

    /** Sama treść bez klamer, czcionek i spacji; granica dwóch grup „}{” zostaje jako „|”, przerwa jako „_”. @param {string} s */
    const bare = (s) => s.replace(RE_GAPS, '_').replace(RE_STYLE, '').replace(/\}\s*\{/g, '|').replace(/[\s{}]/g, '').replace(/([.,])_/g, '$1;').replace(/(?<!\d)_/g, '');

    /** Jedna postać przerwy, zanim zajrzy tu którakolwiek reguła: Texo pisze „~”, nasz model „\\ ”. Zostaje tylko tam, gdzie coś znaczy:
     * po numerze zadania, przed ułamkiem i między cyframi, które nie są poprawnym zapisem tysięcy. @param {string} latex */
    function oneGap(latex) {
        return latex.replace(RE_GAPS, (gap, at) => {
            const l = bare(latex.slice(0, at)), r = bare(latex.slice(at + gap.length));
            const keep = /\d$/.test(l) && /^\d/.test(r) ? !isThousands(l, r) : (/\d$/.test(l) && /^\\[dt]?frac/.test(r)) || (/[.,)]$/.test(l) && /^(?!\\right|[)\]])./.test(r));
            return keep ? (gap.includes('quad') ? ' \\quad ' : ' \\ ') : ' ';
        });
    }

    const GROUP = '\\{(?:[^{}]|\\{(?:[^{}]|\\{[^{}]*\\})*\\})*\\}';
    const RE_DER = /^\\(?:[dt]?frac)\s*\{\s*(?:\\mathrm\s*\{\s*d\s*\}|d)(\s*\^\s*\{?\s*2\s*\}?)?\s*\}\s*\{\s*(?:\\mathrm\s*\{\s*d\s*\}|d)\s*([a-zA-Z])(?:\s*\^\s*\{?\s*2\s*\}?)?\s*\}\s*([\s\S]+)$/;
    const RE_DER_HEAD = new RegExp(RE_DER.source.slice(1).replace('([\\s\\S]+)$', ''), 'g');
    const RE_FN_GROUP = /\\(?:operatorname\*?|mathrm|text|mathop)\s*\{([a-z\s]+)\}/g;
    // nagłówek granicy i sumy oraz indeks logarytmu: po nich stoi argument, więc przerwa jest zwykła
    const RE_LIM_INDEX = new RegExp(`_\\s*(?=\\{[^_^]*\\\\(?:to|rightarrow)(?![a-zA-Z]))${GROUP}`, 'g');
    const RE_SUM_HEAD = new RegExp(`\\\\(?:sum|prod)(?![a-zA-Z])(?:\\s*\\\\limits)?(?:\\s*[_^]\\s*(?:${GROUP}|\\\\?\\w+))*`, 'g');
    const RE_LOG_INDEX = new RegExp(`(\\\\log)\\s*_\\s*(?:${GROUP}|\\w)`, 'g');

    /** Widoczna przerwa (poza pojedynczym \\, ze składu) między dwoma czynnikami: „9 \\ (−9)” to iloczyn albo suma ze zgubionym plusem (arkusz-01).
     * Po poleceniu, które czeka na argument (lim, Σ, log₂, sin, d/dx), przerwa jest zwykła. @param {string} latex bez etykiety zadania
     * @param {boolean} [thin] liczy też \\, (wiersz układu: „x² \\, x<1” to wzór i warunek) */
    function gapBetweenFactors(latex, thin) {
        latex = latex.replace(/\\(?:begin|end)\s*\{\s*array\s*\}(?:\s*\{[clr|\s]*\})?/g, ' ')
            .replace(RE_FN_GROUP, (all, name) => (FUNCS.has(name.replace(/\s+/g, '')) ? `\\${name.replace(/\s+/g, '')} ` : all))
            .replace(RE_GAPS, (gap, at, all) => (/^\s*\}/.test(all.slice(at + gap.length)) ? ' ' : gap))
            .replace(RE_LIM_INDEX, ' \\lim ').replace(RE_SUM_HEAD, '\\sum ').replace(RE_LOG_INDEX, '$1 ').replace(RE_DER_HEAD, '\\lim ')
            .replace(/\\(?:left|right|[Bb]igg?[lrm]?)(?![a-zA-Z])\s*\.?/g, ' ')
            .replace(/\[|\\\{|\\l(?:brack|brace)(?![a-zA-Z])/g, '(').replace(/\]|\\\}|\\r(?:brack|brace)(?![a-zA-Z])/g, ')').replace(/\\[lr]?vert(?![a-zA-Z])|\|/g, '¦');
        latex = latex.replace(/^[^\d=+]*?(?=\\lim(?![a-zA-Z]))/, ''); // przed granicą stoi tylko etykieta, czasem zniekształcona
        for (const m of latex.matchAll(RE_GAPS)) {
            const left = latex.slice(0, m.index), l = bare(left), r = bare(latex.slice(m.index + m[0].length));
            const inBars = (l.split('¦').length - 1) % 2 === 1; // kreska |…| na lewo jest jeszcze otwarta
            if ((!thin && m[0].trim() === '\\,') || !(/[\da-zA-Z)]$/.test(l) || (l.endsWith('¦') && !inBars))) continue;
            if (/\\(?!pi(?![a-zA-Z]))[a-zA-Z]+[\s}]*$/.test(left) || /lim$|^_*\(?\w?\)$/.test(l) || FN_END.test(l)) continue;
            if (/(?:^|[^a-zA-Z\\])[fgh]'*$/.test(l) && /^\([a-z]\)/.test(r)) continue; // f (x)
            if (/^(?:[a-zA-Z(]|\\(?:[dt]?frac|sqrt|pi|log)(?![a-zA-Z]))/.test(r) || (r[0] === '¦' && !inBars) || (/^\\[a-z]+/.test(r) && FN_START.test(r.slice(1)))) return true;
        }
        return false;
    }

    /** Przerwa między treścią a znakiem + albo −. @param {string} s */
    const gapBeforeSign = (s) => [...s.matchAll(RE_GAPS)].some((m) => bare(s.slice(0, m.index)) && /^[+-]/.test(bare(s.slice(m.index + m[0].length))));

    /** Przerwa w zapisie tysięcy: po prawej dokładnie 3 cyfry, po lewej 1 do 3, a dokładnie 3, gdy przed nimi też jest przerwa albo przecinek dziesiętny.
     * W parze (1 000, 2 000) przecinek dzieli liczby. @param {string} l @param {string} r */
    function isThousands(l, r) {
        return /^\d{3}(?!\d)/.test(r) && (/[_.,]\d{3}$|(?:^|[^\d_.,])[1-9]\d{0,2}$/.test(l) || (/\(\d{1,3}(?:_\d{3})+,[1-9]\d{0,2}$/.test(l) && /^\d{3}(?:_\d{3})*\)/.test(r)));
    }

    /** Odczyt odciętego lewego kawałka ma budowę wzoru (granica, suma, całka, ułamek, pierwiastek, indeks, potęga, relacja):
     * „\\lim_{x\\to 2^-}”, „K_{365} =” to część wzoru, nie etykieta. Samej etykiety nie sprawdzamy odczytem — model czyta
     * małe „10.” / „8,” jako „1” / „o,” (pomiar 2026-12-12), więc rozstrzyga obecność budowy wzoru, nie kształt etykiety.
     * @param {string} latex */
    function isFormulaPart(latex) {
        return /\\(?:lim|sum|int|prod|frac|d?frac|sqrt|to|rightarrow|approx|leq?|geq?)(?![a-zA-Z])|l\s*i\s*m|[_^=<>]/.test(String(latex || ''));
    }

    /** Dzieli zapis na ogniwa na znakach relacji poza nawiasami (Σ(k=1..n) zostaje całe). @param {string} s */
    function splitRelations(s) {
        const parts = [''], rels = [];
        let d = 0;
        for (let k = 0; k < s.length; k++) {
            const c = s[k];
            if (c === '(') d++;
            else if (c === ')') d--;
            if (d === 0 && '=<>≤≥≈'.includes(c)) {
                const two = (c === '<' || c === '>') && s[k + 1] === '=';
                rels.push(two ? c + '=' : c); parts.push(''); if (two) k++;
                continue;
            }
            parts[parts.length - 1] += c;
        }
        return { parts: parts.map((x) => x.trim()), rels };
    }
    // sama nazwa przed „=”: K_1, a_(n+1), f(x), f'(4), φ jako „?”, a także „lim n→∞ b_n” (granica nazwanego ciągu)
    const LABEL = /^(?:lim [a-z]→\S+ )?(?:[a-zA-Z]|\?)(?:_[a-zA-Z0-9]+|_\([^()]*\))?(?:\^\(-1\))?'*(?:\([^()]*\))?$/;
    const WORK = /[+\-*/^√∛∜'!]|lim |Σ|\b(?:sqrt|sin|cos|tg|tan|ctg|cot|ln|log|exp|arc[a-z]+)\b/;
    /**
     * Łańcuch przekształceń z wykładu/zeszytu („K_1 = 1000000·(1+0,06) = 1060000”, „lim A = lim B = 1/2”, „= lim … = 0”,
     * „(x^4)' = 4x^3”) → jedno zadanie: pierwsze ogniwo-działanie po nazwie. Zwykłe równanie i nierówność (jedna relacja,
     * działanie po obu stronach) zostają bez zmian; podwójna nierówność i same nazwy („x = y = 2”) — nadal błąd.
     * @param {string} s @returns {{expr: string, lostLim: boolean}|null}
     */
    function pickChainLink(s) {
        // „[1^∞]”, „[∞−∞]”, „[∞/∞]”, „[0/0]” = opis symbolu nieoznaczonego w łańcuchu, nie część zadania
        const { parts, rels } = splitRelations(s.replace(/\((?:1\^∞|∞-∞|\(?∞\)?\/\(?∞\)?|0\/0|0\*∞)\)/g, ''));
        if (!rels.length) return null;
        const eqs = rels.slice(0, -1).every((r) => r === '=' || r === '≈');
        const lastIneq = !['=', '≈'].includes(rels[rels.length - 1]);
        const one = rels.length === 1 && rels[0] === '=';
        // jedna relacja, a jednak łańcuch: „(x^4)' = 4x^3”, „lim … = 1”, „f'(4) = lim …”, „= …”, „A = lim B” (A bez lim)
        const single = one && (!parts[0] || /'$/.test(parts[0]) || /^lim /.test(parts[0]) || (LABEL.test(parts[0]) && /'|^lim /.test(parts[0]))
            || (/^lim /.test(parts[1]) && !/^lim /.test(parts[0]) && !LABEL.test(parts[0])));
        const isChain = rels.includes('≈') || (rels.length > 1 && eqs) || single;
        if (!isChain) return null;
        // ostatnia nierówność („… = −13/(…) < 0”) to wniosek, nie zadanie; podwójna nierówność to nie łańcuch
        if (lastIneq && rels.length > 1 && !eqs) return null;
        const links = parts.filter((p, k) => p && !(k === 0 && LABEL.test(p)) && !(lastIneq && k === parts.length - 1));
        const pick = links.find((p) => WORK.test(p) && !LABEL.test(p));
        if (!pick) throw new Error('kilka znaków relacji');
        // model zgubił „lim” w wybranym ogniwie, a dalsze je mają — wynik bez granicy byłby cicho zły
        const lostLim = !/^lim /.test(pick) && parts.some((p) => /^lim /.test(p) && !LABEL.test(p));
        // ogniwa jednej granicy mają ten sam nagłówek; inny („x→∞” obok „x→-∞”) = model pomylił jeden z nich
        const heads = new Set(parts.map((p) => (/^lim (\S+)/.exec(p) || [])[1]).filter(Boolean));
        return { expr: pick, lostLim: lostLim || heads.size > 1 };
    }

    /** @param {string} s */
    function tokenize(s) {
        const out = [];
        const re = /\\[a-zA-Z]+\*?|\\.|[^\s\\]/g;
        let m;
        while ((m = re.exec(s))) out.push(m[0].length > 1 ? m[0].replace(/\*$/, '') : m[0]);
        return out;
    }

    /** Dzieli LaTeX na znaczniku poza klamrami i zagnieżdżonymi środowiskami; null = nawiasy nie do pary.
     * @param {string} s @param {RegExp} sep jaki token dzieli @returns {string[]|null} */
    function splitOuter(s, sep) {
        const out = [];
        let d = 0, last = 0;
        for (const m of s.matchAll(/\\[a-zA-Z]+|\\[\s\S]|[{}&]/g)) {
            if (d === 0 && sep.test(m[0])) { out.push(s.slice(last, m.index)); last = m.index + m[0].length; }
            else if (m[0] === '{' || m[0] === '\\begin') d++;
            else if ((m[0] === '}' || m[0] === '\\end') && --d < 0) return null;
        }
        out.push(s.slice(last));
        return d ? null : out;
    }

    /** Zdejmuje klamry grupy { … } wokół całości. @param {string} s */
    function ungroup(s) {
        for (let g; (g = _readBraced(s, 0)) && !s.slice(g.end).trim();) s = g.inner;
        return s.trim();
    }

    /** Wiersz układu bez znaczników kolumn. null = między kolumnami nie ma znaku: „x² & x<1” (wzór i warunek funkcji przedziałami),
     * „3x & 2y=12” (zgubiony znak), „x+y=5 & (1)”. @param {string} row */
    function joinColumns(row) {
        const cells = (splitOuter(ungroup(row), /^(?:&|\\q?quad)$/) || []).filter((c) => bare(c));
        let out = cells[0] || '';
        for (const c of cells.slice(1)) {
            const l = bare(out).replace(/_+$/, ''), r = bare(c).replace(/^_+/, ''); // „_” to ślad przerwy
            // znak między kolumnami; w nierówności znak po kolumnie mógł zacząć warunek („x & −x > 0”)
            if (!(RE_COL_END.test(l) || RE_COL_START.test(r)) || (/^[+-]/.test(r) && RE_INEQ.test(r) && !/=/.test(l) && !RE_INEQ.test(l))) return null;
            out += ' ' + c;
        }
        return out;
    }
    const COL_OP = '(?:[+\\-*/=<>]|\\\\(?:cdot|times|ast|div|pm|mp|leq?|geq?|leqslant|geqslant|lt|gt|neq?)(?![a-zA-Z]))';
    const RE_COL_END = new RegExp(COL_OP + '$'), RE_COL_START = new RegExp('^' + COL_OP);
    const RE_INEQ = /[<>]|\\(?:leq?|geq?|leqslant|geqslant|lt|gt)(?![a-zA-Z])/;
    // „\\\\[2mm]”: dodatkowy odstęp pod wierszem
    const RE_ROW_SKIP = /\\\\\s*\[\s*-?[\d.\s]+(?:p\s*[tc]|[mc]\s*m|e\s*[mx]|i\s*n)\s*\]/g;

    /**
     * Układ równań w klamrze (\\left\\{ \\begin{array} … \\right., \\begin{cases}; zdjęcie 2027-01-01) → „3x-2y=12; x+4y=-10”, jak w polu.
     * Każdy wiersz czyta ten sam tłumacz; wiersz bez relacji, bez niewiadomej albo z błędem odrzuca całość. Bez klamry mogą to być
     * dwa zadania pod sobą albo przekształcenia, więc wtedy tylko przy kilku niewiadomych i zawsze „sprawdź”.
     * @param {string} latex @returns {Read|null} null = to nie układ, czyta zwykły tłumacz
     */
    function readSystem(latex) {
        let s = latex, brace = false, cut = false, doubt = 0, rows = null;
        while (!rows) {
            s = ungroup(s);
            const unlabeled = stripLabelPrefix(s), body = unlabeled.trim();
            doubt = Math.max(doubt, labelDoubt(s.slice(0, s.length - unlabeled.length), body));
            // „\\{ x + 1 \\}” to wzór w nawiasach klamrowych, nie układ
            const open = !brace && !/\\(?:\}|rbrace(?![a-zA-Z]))[\s.,;]*$/.test(body) && /^(\\left\s*)?\\(?:\{|lbrace(?![a-zA-Z]))([\s\S]*?)(\\right\s*\.?)?[\s.,;]*$/.exec(body);
            if (open) { brace = true; cut = !!open[1] && !/\.$/.test(open[3] || ''); s = open[2]; continue; }
            // \\begin{array}{l l}: opis kolumn tylko z liter l, c, r
            const env = /^\\begin\s*\{\s*(d?cases|array(?=\s*\}\s*\{[lcr|\s]*\})|matrix|aligned|align|gathered|split)\s*\*?\s*\}([\s\S]*)\\end\s*\{\s*\1\s*\*?\s*\}[\s.,;]*$/.exec(body);
            if (!env && !brace) return null;
            // bez środowiska „\\\\” tuż przed literą albo nawiasem to podwojony ukośnik modelu (\\\\frac), jak w latexToExpr
            const inside = env ? (env[1] === 'array' ? env[2].replace(/^\s*\{[^}]*\}/, '') : env[2]) : body.replace(/\\\\(?=[a-zA-Z])/g, '\\').replace(/\\\\(?=[()])/g, '');
            const parts = splitOuter(inside.replace(RE_ROW_SKIP, '\\\\ '), /^\\\\$/);
            if (!parts || (!env && parts.length < 2)) return null;
            if (env && /cases/.test(env[1])) brace = true;
            if (env && env[1] === 'matrix' && !brace) return null; // macierz
            if (parts.length > 1 && !parts[parts.length - 1].trim()) parts.pop(); // „\\\\” po ostatnim wierszu
            if (parts.length === 1) s = parts[0]; // tablica z jednym wierszem wokół klamry (tak pisze Texo)
            else rows = parts;
        }
        // klamra wczytana do pierwszego wiersza: „{ \\{ 3x-2y=12 } \\\\ { x+4y=-10 }”, także \\left\\{ … \\right. i \\left. … \\right. w każdym wierszu osobno
        const inRow = !brace && /^(?:\\left\s*)?\\(?:\{|lbrace(?![a-zA-Z]))(?![\s\S]*\\(?:\}|rbrace(?![a-zA-Z])))/.exec(ungroup(rows[0]));
        if (inRow) {
            brace = true;
            const bodies = rows.map(ungroup), count = (/** @type {RegExp} */ re) => bodies.filter((b) => re.test(b)).length;
            // każde \\left musi mieć swoje \\right. z kropką, inaczej koniec wiersza mógł się uciąć
            cut = count(/\\right\s*$/) > 0 || count(/^\\left(?![a-zA-Z])\s*(?:\.|\\\{|\\lbrace)/) > count(/\\right\s*\.\s*$/);
            rows = bodies.map((b, k) => b.slice(k ? 0 : inRow[0].length).replace(/^\\left\s*\./, '').replace(/\\right\s*\.?\s*$/, ''));
        }
        const wrong = (/** @type {string} */ why) => (brace ? { error: 'układ: ' + why } : null);
        if (rows.length > 6) return wrong('za dużo wierszy'); // tyle przyjmuje kalkulator
        /** @type {Read[]} */ const reads = [], vars = new Set();
        for (const row of rows) {
            const joined = /\\begin(?![a-zA-Z])/.test(row) ? null : joinColumns(row);
            const source = ungroup(joined || '');
            const r = joined === null ? { error: 'kolumny bez znaku między nimi' } : latexToExpr(joined);
            if (r.error || !r.expr) return wrong(r.error || 'pusty wiersz');
            const rels = splitRelations(r.expr).rels, names = r.expr.replace(FUNC_STRIP, ' ').match(/[a-zA-Z](?:_\w+)?/g);
            if (rels.length !== 1 || rels[0] === '≈' || !names) return wrong('wiersz nie jest równaniem');
            const ineq = rels[0] !== '=', left = r.expr.split(/[=<>≤≥]/)[0], gap = gapBetweenFactors(source, true);
            // „x², x<1”, „x² x<1”, „1, 0<x” (czytane jako 1,0): wzór z warunkiem, czyli funkcja przedziałami
            if (/(^|[^0-9]),|,(?![0-9])/.test(r.expr) || (ineq && (gap || /,0$/.test(left)))) return wrong('wiersz z warunkiem');
            names.forEach((n) => vars.add(n));
            // zdjęty „numer zadania” w środku układu to raczej czynnik (2·x czytane „2.x”); „(2) x-y=1”, „x-y=1 (2)”: numer równania
            // wyszedłby jako mnożenie przez 2; przecinek albo przerwa przed nierównością („2 \\, −x>0”) mogły oddzielać wzór od warunku
            const shaky = gap || stripLabelPrefix(source) !== source || /^(?:\s|~|\\[,;:! ])*[),*!.:;]/.test(source) || /^\(\d+\)(?![*/^=<>≤≥])|[\da-zA-Z)]\(\d+\)$/.test(r.expr) || (ineq && (left.includes(',') || gapBeforeSign(source.split(RE_INEQ)[0])));
            reads.push(!r.uncertain && shaky ? { ...r, uncertain: true, check: 'suspect' } : r);
        }
        if (!brace && vars.size < 2) return null;
        const expr = reads.map((r) => r.expr).join('; '), first = reads.find((r) => r.uncertain);
        if ((expr.match(/\?/g) || []).length > 2) return wrong('za dużo niepewnych miejsc');
        cut = cut || reads.some((r) => r.cut);
        const colon = reads.some((r) => r.colon) ? { colon: true } : {};
        // askSecond: w niepewnym układzie worker pyta drugi model (zgubiona klamra bywa razem ze zgubioną cyfrą: „{3x” → „x”)
        if (first || cut) return { expr, system: rows.length, uncertain: true, askSecond: true, ...colon, ...(cut ? { cut: true } : {}), ...(first && first.check ? { check: first.check } : {}) };
        // więcej liter niż równań: zwykle jedna litera czytana na dwa sposoby (y i g)
        return !brace || doubt === 2 || vars.size > rows.length ? { expr, system: rows.length, uncertain: true, askSecond: true, check: 'suspect' } : { expr, system: rows.length };
    }

    /** @typedef {{ expr?: string, full?: string, error?: string, uncertain?: boolean, cut?: boolean, colon?: boolean, askSecond?: boolean, system?: number, check?: string }} Read system = liczba wierszy układu */
    /** @param {string} latex @param {'none' | 'marked'} [mode] tylko dla wklejania: 'none' = 3½ zostaje iloczynem 3*1/2 (zapis sprzed
     *  v1.09.82), 'marked' = liczba mieszana tylko tam, gdzie markMixed zostawił znacznik
     *  @returns {Read} */
    function latexToExpr(latex, mode) {
        const noMixed = mode === 'none';
        const system = mode ? null : readSystem(latex);
        if (system) return system;
        const raw = latex;
        if (!mode) latex = oneGap(latex); // wklejanie nie pokaże „?” ani „sprawdź”, więc tam przerwy nic nie znaczą
        // znane potknięcia modelu: \\left, \\(, „sqrt” bez ukośnika; głowa granicy ze zdjęcia pod kątem
        // (\mathop\{ {lim} }, {mathop\mathrm{lim}}, \ operatorname\* {l i i}, \mathop\underset…) → \lim; reszta bez zmian
        // na początku same litery/polecenia (bez cyfr, nawiasów, \\frac, \\sqrt), potem _{x \\to …} — to zawsze granica
        // etykieta podpunktu przed dowolnym wzorem: „4.”, „2. \\ 5…”, „(a) \\ …”, „k) …”, „1) …” (przed usunięciem spacji LaTeX-a)
        // tablica z jednym wierszem wokół całego wzoru („\\begin{array}{r} {K_{365} = …} \\end{array}”, pomiar 2026-12-12) to sam wzór;
        // kilka wierszy (\\\\) zostaje odrzucone niżej jako układ
        const arr = /^\s*\\begin\s*\{\s*array\s*\}\s*\{[^{}]*\}([\s\S]*)\\end\s*\{\s*array\s*\}([\s.,]*)$/.exec(latex);
        if (arr && !arr[1].includes('\\\\')) latex = arr[1] + arr[2];
        // „div” z samych liter (też „:div”) to \\div bez ukośnika (zgłoszenia 2026-12-12: „3 6 :div ( 4 + 2 )”); inaczej po
        // zamianie „:” na dzielenie zostawało ciche „36/d i v(4+2)”
        latex = latex.replace(/(^|[^\\a-zA-Z]):?\s*div(?![a-zA-Z])/g, '$1 \\div ');
        // „=” na końcu (zeszyt 2026-12-12: „48:6·(7−4)+√64−2³=”) = „policz to”; z niewiadomą prawa strona mogła się urwać (niżej)
        const trailEq = /[^\s=<>]\s*=\s*\??\s*$/.test(latex);
        if (trailEq) latex = latex.replace(/\s*=\s*\??\s*$/, '');
        const unlabeled = stripLabelPrefix(latex), label = latex.slice(0, latex.length - unlabeled.length);
        let doubt = labelDoubt(label, unlabeled);
        const gapped = !mode && gapBetweenFactors(stripLabelPrefix(raw));
        // „x \\lim …”: litera bez nawiasu przed granicą to raczej czynnik niż zniekształcona etykieta „(f)”
        const lostHead = (/** @type {string} */ p) => { if (!/[()]/.test(p) && /[a-zA-Z]/.test(p.replace(/\\?(?:math|text|display|operatorname)[a-z]*/g, ''))) doubt = 2; return ''; };
        let head = unlabeled
            // zniekształcona etykieta „(f)” przed głową granicy: „\\ mathrm (( operatorname) ) \\ \\operatorname*{l i m}_{n \\to …”
            // (ramka z etykietą, 2026-11-30) — przedrostek bez cyfr i bez struktury (frac, sqrt, left) przed lim_{zmienna \\to} znika
            .replace(/^(?![^_]*\\(?:frac|sqrt|left|begin))[\s{}()*~\\a-zA-Z]{1,60}?(?=\\?(?:operatorname|lim|mathop)(?![a-zA-Z])[^_()]{0,40}_[\s,]*\{+\s*[a-z]\s*\\(?:to|rightarrow)(?![a-zA-Z]))/, lostHead)
            .replace(/^(?:\s|[),*!.:;]|\\[,;:! _])+/, (p, _at, all) => { doubt = Math.max(doubt, labelDoubt(p, all.slice(p.length))); return ''; })
            .replace(/^\|(?=[\s\\{]*(?:\\lim|\\mathop|\\operatorname|\\mathrm|operatorname|\\underset))/, '')
            .replace(/^(?![^_]*\\(?:frac|sqrt|left|begin))[\s{}*~\\a-zA-Z]{0,60}?[\s}]*(?=_[\s,]*\{+\s*[a-z]\s*\\(?:to|rightarrow)(?![a-zA-Z]))/, '\\lim')
            .replace(/^\\lim\s*_[\s,]+\{/, '\\lim_{').replace(/^\s*\\mathop\s*(?=\\underset)/, '');
        // dublowane tokeny z dekodowania (PDF 2026-11-30): \\left((, \\\\(((, \\Big(( — nadmiarowe „(” tuż po otwarciu,
        // tylko gdy nawiasy się nie bilansują; \\fracfrac = obok mogło się zdublować coś jeszcze („x x^3”) → odczyt niepewny
        let dup = /\\(frac|sqrt)(?:\1)+(?![a-zA-Z])/.test(head) || (!mode && /\\sqrt\s*\\sqrt/.test(head)); // prawdziwy √√3 to \\sqrt { \\sqrt { 3 } }
        const bal = (x) => (x.match(/\(/g) || []).length - (x.match(/\)/g) || []).length;
        if (bal(head) > 0) {
            const fixed = head.replace(/(\\(?:left|[Bb]igg?l?)\s*\(|\\\\\(|(?:^|[^\\])\()(\s*\()+/g, (m0, open) => open);
            if (fixed !== head) { dup = true; head = fixed; } // „((” bywa zgubioną literą: (n − √…) czytane jako ((  − √…)
        }
        // model gubi zamykający nawias przy cienkim „)” na końcu: \\left( … \\right. albo urwane \\right → \\right)
        const opens = (head.match(/\\left\s*\(/g) || []).length, closes = (head.match(/\\right\s*\)/g) || []).length;
        // \\right. = model skończył (pewne); urwane \\right mogło uciąć np. wykładnik — odczyt niepewny (cut), do pola po zgodzie
        let cut = false;
        if (opens > closes && /\\right\s*\.?\s*$/.test(head)) { cut = !/\\right\s*\.\s*$/.test(head); head = head.replace(/\\right\s*\.?\s*$/, '\\right)'); }
        // całe równanie/funkcja w \lceil … \rceil (artefakt krawędzi zdjęcia, np. \lceil f(x) = … \rceil)
        head = head.replace(/^\s*(?:\\left\s*)?\\lceil\s*([\s\S]*?=[\s\S]*?)(?:\\right\s*)?\\rceil\s*[.,]?\s*$/, '$1');
        // operator pochodnej \frac{d}{dx} … / \frac{d^2}{dx^2} … również w głównym tłumaczu (skaner + wklejanie)
        const derHead = RE_DER.exec(head.trim());
        if (derHead) {
            const inner = latexToExpr(derHead[3], mode);
            if (inner.error) return inner;
            if (inner.system) return { error: 'pochodna układu' };
            const ord2 = !!derHead[1], dv = derHead[2].toLowerCase();
            const expr = ord2 ? 'pochodna druga ' + inner.expr : (dv === 'x' ? 'pochodna ' + inner.expr : 'pochodna ' + inner.expr + ' po ' + dv);
            return Object.assign({}, inner, { expr }, !mode && (doubt || gapped) && !inner.uncertain ? { uncertain: true, check: 'suspect' } : {}, cut ? { uncertain: true, cut: true } : {});
        }
        // cały wzór w „\\left[ … \\right]” (granice 6c, 6d przy ponownym odczycie) — nawias wokół granicy znika
        head = head.replace(/^\s*\\left\s*\[\s*(?=\\(?:operatorname|lim|mathop))([\s\S]*?)\\right\s*\]\s*[.,]?\s*$/, '$1');
        // pusty ogranicznik wokół całości: „\\left. ( … ) \\right\\|” (zestaw 3a, ponowny odczyt) — oba znikają
        if (/\\left\s*\./.test(head) && /\\right\s*\\?[|.]\s*$/.test(head)) head = head.replace(/\\left\s*\./, ' ').replace(/\\right\s*\\?[|.]\s*$/, '');
        // samotne „\\left.” (pusty ogranicznik) bez pary — znika, ale odczyt niepewny (3a: „lim n→∞ .((…))”)
        if (/\\left\s*\.(?![\s\S]*\\right\s*\\?[|.]\s*$)/.test(head)) { dup = true; head = head.replace(/\\left\s*\./g, ' '); }
        // „|” na końcu bez pary (4g: „…+5)|”) — model dopisał kreskę; niepewny
        if (/\|\s*[.,]?\s*$/.test(head) && ((head.match(/\|/g) || []).length % 2)) { dup = true; head = head.replace(/(?:\\[Bb]igg?[lr]?\s*)?\\?\|\s*[.,]?\s*$/, ''); }
        // stopień pierwiastka pusty albo literą (\\sqrt[ ]{…}, \\sqrt[n]{…}) — model zgubił „3”/„4” (granice 2f, 5d): niepewny
        if (/\\sqrt\s*\[\s*\]/.test(head)) dup = true;
        // ⁿ√n bywa prawdziwe (lim ⁿ√n = 1), ale model myli ∛ z ⁿ√ — do sprawdzenia, z własnym komunikatem
        const rootCheck = /\\sqrt\s*\[\s*[a-z]\s*\]/.test(head);
        // zdublowane „]” po stopniu pierwiastka: \\sqrt [ 4 ] ] { … } (zestaw 5g) — poprawione, ale odczyt niepewny
        if (/\\sqrt\s*\[\s*\d\s*\]\s*\]/.test(head)) { dup = true; head = head.replace(/(\\sqrt\s*\[\s*\d\s*\])\s*\]/g, '$1'); }
        // sklejony token „n8 ^ { 3 }” (granice 5b: 8n^3 czytane jako 8 n8^3) — zdublowana cyfra, zapis niepewny
        if (/(?:^|[\s{(])[a-z]\d\s*\^/.test(head)) dup = true;
        // zdublowany minus „} - - \\sqrt” (ramka z etykietą 2026-11-30) — jeden minus, odczyt niepewny
        if (/(?:^|[^-])-\s+-(?!-)/.test(head)) { dup = true; head = head.replace(/(^|[^-])-\s+-(?!-)/g, '$1-'); }
        // pusty nawias „{ }” po argumencie = zgubiony znak (9n: \\sqrt[4]{x + 1}{ } } - 2 — „3” zgubione, − 2 poza ułamkiem)
        if (/\{\s*\}/.test(head)) dup = true;
        // klamry bez pary (nagranie Mateusza 2026-11-30: „…+2)}}” w polu): nadmiarowe „}” na końcu = śmieć po wzorze
        // → zdjęte, odczyt niepewny; nadmiar w środku = zgubiona struktura → błąd. Wcześniej każdy nieznany token szedł do pola jako tekst.
        {
            const bare = head.replace(/\\[{}]/g, ''), opn = (bare.match(/\{/g) || []).length, cls = (bare.match(/\}/g) || []).length;
            if (cls > opn) {
                let extra = cls - opn, h = head;
                while (extra > 0 && /\}(?:\s|\\[,;:! ]|[.,])*$/.test(h)) { h = h.replace(/\}((?:\s|\\[,;:! ]|[.,])*)$/, '$1'); extra--; }
                if (extra) return { error: 'klamry bez pary' };
                head = h; dup = true;
            }
        }
        // kropka/przecinek zdania z PDF-u przed zamknięciem: „6n } \\, , \\right)” (zestaw 4b)
        head = head.replace(/(?:\\[,;:! ]|\s)*[,.](?:\\[,;:! ]|\s)*(?=\\right\s*[)\]])/g, ' ');
        // gołe „sqrt n 1” / „frac a b” bez { } — model zgubił strukturę; „naprawa” dawała zły wzór (sqrt(n)1), więc to błąd
        if (/(^|[^\\a-zA-Z])(?:sqrt|frac)(?![a-zA-Z])(?!\s*[{[])/.test(head)) return { error: 'zgubiona struktura' };
        // model podwaja ukośnik: \\\\frac, \\\\left, \\\\( → \\frac, \\left, (
        const t = tokenize(head.replace(/\\\\(?=[a-zA-Z])/g, '\\').replace(/\\\\([()])/g, '$1').replace(/\\(frac|sqrt)(?:\1)+(?![a-zA-Z])/g, '\\$1') // \\fracfrac
            .replace(/(^|[^\\a-zA-Z])(sqrt|frac)(?![a-zA-Z])/g, '$1\\$2'));
        let i = 0, unsure = false, atomFrac = false, chainLim = false, paramLim = false, colonDiv = false, fracPost = false, fnArg = false, mixedDoubt = false, atomBare = false, atomMixed = false;
        const peek = () => t[i];
        const fail = (/** @type {string} */ why) => { throw new Error(why); };

        // Jedna „cegiełka” jako argument: {…} albo pojedynczy znak/komenda.
        function arg() {
            while (SKIP.has(peek())) i++;
            if (peek() === '{') { i++; const s = seq('}'); i++; return s; }
            if (peek() === undefined) { if (t[i - 1] === '^') return ''; fail('brak argumentu'); }
            return atom();
        }
        // Tekst grupy liter, np. \operatorname*{l i m} → "lim"
        function name() {
            if (peek() !== '{') fail('zła nazwa');
            i++; let s = '';
            while (peek() !== '}' && peek() !== undefined) { const x = t[i++]; if (/^[a-zA-Z]$/.test(x)) s += x; else if (x !== '{' && x !== '}') fail('zła nazwa: ' + x); }
            i++; return s;
        }
        // Komenda czcionki (\mathbf, \mathsf, \mathrm, \text…): jeśli w klamrach same litery → funkcja/zmienna (a zwykłe słowo
        // typu „dla”/„Poziom” = błąd); jeśli zapis matematyczny (\mathrm{0.5x^2-1.5x+1=0}) → parsujemy normalnie jak grupę.
        function fontGroup() {
            if (peek() !== '{') return '';
            let j = i + 1, d = 1, letters = '', pureWord = true;
            while (j < t.length && d > 0) {
                const tok = t[j++];
                if (tok === '{') d++;
                else if (tok === '}') d--;
                else if (SKIP.has(tok)) continue;
                else if (/^[a-zA-Z]$/.test(tok)) letters += tok;
                else pureWord = false;
            }
            if (d !== 0) fail('brak }');
            if (pureWord && letters) {
                i = j;
                if (letters === 'lim') return limit();
                if (FUNCS.has(letters)) return func(letters);
                if (letters.length === 1) return subscript(letters);
                fail('nieznana nazwa ' + letters);
            }
            i++;
            const s = seq('}');
            i++;
            return s;
        }
        /** Jednostka zaraz za liczbą: \\mathrm{cm}, \\, \\mathbf{c m} → 'cm' (i przesuwa odczyt), inaczej ''. */
        function unit() {
            let j = i, name = '';
            while (SKIP.has(t[j])) j++;
            if (!FONT_WRAP.has(t[j]) || t[j + 1] !== '{') return '';
            for (j += 2; t[j] !== '}'; j++) { if (SKIP.has(t[j])) continue; if (!/^[a-z]$/.test(t[j] || '')) return ''; name += t[j]; }
            if (!UNITS.has(name)) return '';
            i = j + 1;
            return name;
        }
        /** „(1+7/50)” → „1.14”; ułamek okresowy (2⅓ cm) nie ma skończonego zapisu. */
        function decimal(/** @type {string} */ mixed) {
            const [whole, a, b] = mixed.match(/\d+/g) || [], num = Number(a), den = Number(b);
            for (let k = 1, pow = 10; k <= 9; k++, pow *= 10) {
                if ((num * pow) % den === 0) return whole + '.' + String(num * pow / den).padStart(k, '0');
            }
            return fail('ułamek okresowy z jednostką');
        }
        // bez nawiasu tylko jedna liczba albo jedna litera: 1/(2n), n^(2n)
        // pierwiastek z jednym nawiasem obejmującym całość też jest atomem: x/sqrt(…)
        const isCall = (/** @type {string} */ s) => {
            const m = /^(sqrt|∛|∜)\(/.exec(s);
            if (!m) return false;
            let d = 0;
            for (let k = m[1].length; k < s.length; k++) {
                d += s[k] === '(' ? 1 : s[k] === ')' ? -1 : 0;
                if (d === 0) return k === s.length - 1;
            }
            return false;
        };
        const MIXED = noMixed ? /(?!)/ : /^\((\d+\+\d+\/\d+)\)$/; // sama liczba mieszana, już w nawiasie
        const wrap = (/** @type {string} */ s) => /^(\d+(\.\d+)?|[a-z]|∞)$/.test(s) || MIXED.test(s) || isCall(s) ? s : '(' + s + ')';

        function limit() {
            while (SKIP.has(peek())) i++;
            if (peek() === '}') { let j = i + 1; while (SKIP.has(t[j])) j++; if (t[j] === '_') return 'lim'; }
            if (peek() !== '_') fail('lim bez dolnego indeksu');
            i++;
            // strona granicy jako wykładnik celu („x \\to 2^{-}” → 2^(-)) to ten sam zapis co „x→2-”
            const was = unsure, sub = arg().replace(/\s+/g, '').replace(/\^\(?([+-])\)?$/, '$1');
            const m = /^([a-z])→(-?(?:[\d.]+|∞))([+-])?$/.exec(sub);
            if (m) return `lim ${m[1]}→${m[2]}${m[3] || ''} `;
            // mała litera pod „lim” bywa czytana jako \imath, \iota, 1, \upsilon… — cel granicy jest czytelny,
            // a zmienną ustala ciało wzoru (koniec latexToExpr); „§” = litera do ustalenia (zgłoszenie 2026-11-30, PDF)
            const g = /^.*?(?:→|to)(-?(?:[\d.]+|∞))([+-])?$/.exec(sub);
            if (!g) fail('dziwny indeks granicy: ' + sub);
            unsure = was;
            return `lim §→${g[1]}${g[2] || ''} `;
        }

        function atom() {
            atomFrac = atomBare = atomMixed = false;
            const x = t[i++];
            if (SKIP.has(x)) return '';
            if (x in WORD) { if (WORD[x] === null) fail('nieobsługiwane ' + x); return WORD[x]; }
            if (x === '{') {
                const s = seq('}'); i++;
                // Model potrafi owinąć nazwę przed indeksem dolnym w klamry: { \log } _ { 3 }, { a } _ { n }, { \lim } _ { … }
                if (s === 'log') return func('log');
                if (/^[a-zA-Z]$/.test(s)) return subscript(s);
                if (s === 'lim') { let j = i; while (SKIP.has(t[j])) j++; if (t[j] === '_') return limit(); }
                return s;
            }
            if (x === '^') { const a = arg(); return /^'+$/.test(a) ? a : a ? '^' + wrap(a) : ''; }  // ^{\prime} = pochodna; „^” na końcu — pomijamy
            if (x === '_') fail('indeks dolny poza lim/log');
            if (FRAC.has(x)) { const a = arg(), b = arg(); atomFrac = atomBare = true; return wrap(a) + '/' + wrap(b); }
            if (x === '\\binom' || x === '\\dbinom' || x === '\\tbinom') { const a = arg(), b = arg(); return 'C(' + a + '; ' + b + ')'; }
            if (x === '\\sum') {
                let lo = '', hi = '';
                for (let s = 0; s < 2; s++) {
                    while (SKIP.has(peek())) i++;
                    if (peek() === '_' && !lo) { i++; lo = arg().replace(/\s+/g, ''); }
                    else if (peek() === '^' && !hi) { i++; hi = arg().replace(/\s+/g, ''); }
                }
                const sm = /^([a-z])=(.+)$/.exec(lo);
                if (!sm || !hi) fail('niepełna suma sigma');
                if (/\(\d+\+\d+\/\d+\)/.test(lo + hi)) mixedDoubt = true; // Σ do 3½
                return 'Σ(' + sm[1] + '=' + sm[2] + '..' + hi + ') ';
            }
            if (x === '\\sqrt') {
                let n = '';
                if (peek() === '[') { i++; n = seq(']'); i++; }
                const a = '(' + arg().replace(MIXED, '$1') + ')';
                if (!n || n === '2') return 'sqrt' + a;
                if (n === '3') return '∛' + a;
                if (n === '4') return '∜' + a;
                return a + '^(1/' + n + ')';
            }
            if (x === '\\lim') return limit();
            if (x === '\\operatorname' || x === '\\mathop') { // \\mathop{lim}: zdjęcie pod kątem
                if (peek() === '*') i++;
                const nm = name();
                if (nm === 'lim') return limit();
                if (FUNCS.has(nm)) return func(nm);
                if (/^[a-zA-Z]$/.test(nm)) return subscript(nm);
                fail('nieznana nazwa ' + nm);
            }
            if (FONT_WRAP.has(x)) return fontGroup();
            if (x === '\\underset') { const sub = arg(); const what = arg(); if (what.replace(/\s+/g, '') !== 'lim') fail('underset bez lim'); t.splice(i, 0, '_', '{', ...tokenize(sub), '}'); return limit(); }
            if (/^\\[a-zA-Z]+$/.test(x) && FUNCS.has(x.slice(1))) return func(x.slice(1));
            if (x === '\\begin' || x === '\\end') fail('nieobsługiwane ' + x); // tablice, układy — to nie jeden znak
            if (x.startsWith('\\')) { unsure = true; return ' ? '; }
            // polska szkoła: „36 : 4” to dzielenie (zgłoszenia 2026-12-12: oba modele czytają „:”, tłumacz odrzucał cały odczyt);
            // zawsze „do sprawdzenia”: model czyta też kropkę mnożenia jako „:” (pomiar hme_200: „53·1” → „53:1”).
            // Inne użycia (f: R→R, {x : …}) i tak odpadają na strzałce albo klamrze
            if (x === ':') { colonDiv = true; return '/'; }
            if (x === '[' ) return '(';
            if (x === ']') return ')';
            if (/^[a-zA-Z]$/.test(x)) return subscript(x);
            return x;
        }
        // indeks dolny po literze: a_n, a_{1}, a_{n+1} → a_n, a_1, a_(n+1)
        function subscript(/** @type {string} */ ch) {
            while (SKIP.has(peek())) i++;
            let sub = null;
            if (peek() === '{' && t[i + 1] === '_') { i += 2; sub = arg().replace(/\s+/g, ''); if (peek() !== '}') fail('zły indeks dolny'); i++; }
            else if (peek() === '_') { i++; sub = arg().replace(/\s+/g, ''); }
            if (sub == null) return ch;
            if (!sub || /→|to/.test(sub)) fail('zły indeks dolny: ' + sub);
            return /^[a-zA-Z0-9]+$/.test(sub) ? ch + '_' + sub : ch + '_(' + sub + ')';
        }
        /** Czy całość to jeden nawias: (1/2) tak, (1/2)/(3/4) nie. */
        function oneParen(/** @type {string} */ b) {
            let d = 0;
            for (let k = 0; k < b.length; k++) {
                if (b[k] === '(') d++; else if (b[k] === ')') d--;
                if (!d) return k > 0 && k === b.length - 1;
            }
            return false;
        }
        // \log_{2}( … ) → log_2( … ); \log{_{4}} też; \log_{2} 8 → log_2(8) (kalkulator wymaga nawiasu po log_b)
        function func(/** @type {string} */ f) {
            while (SKIP.has(peek())) i++;
            if (f === 'log' && (peek() === '_' || (peek() === '{' && t[i + 1] === '_'))) {
                let b;
                if (peek() === '{') { i += 2; b = arg(); if (peek() !== '}') fail('log{_…}'); i++; }
                else { i++; b = arg(); }
                if (b.includes('/') && !oneParen(b)) b = '(' + b + ')'; // podstawa ½: log_(1/2)(x), bez drugiej pary nawiasów
                while (SKIP.has(peek())) i++;
                const nx = peek();
                if (nx !== undefined && nx !== '(' && nx !== '[' && nx !== ')' && nx !== ']' && nx !== '}' && nx !== '^') {
                    let a = arg();
                    if (/^[0-9.]$/.test(a)) while (peek() && /^[0-9.]$/.test(peek())) a += t[i++];
                    if (peek() === '^') { i++; const p = arg(); if (p) a += '^' + wrap(p); }
                    return 'log_' + b + '(' + a.replace(MIXED, '$1') + ')';
                }
                return 'log_' + b;
            }
            return f;
        }
        /** Czy cyfra kończąca s i cyfra zaczynająca kawałek od tokenu `at` to dwie liczby bez znaku między nimi: „7 \\ 2”, „x ^ { 2 } 3”.
         * Przerwy w poprawnym zapisie tysięcy zdjął już oneGap. */
        function lostSign(/** @type {string} */ s, /** @type {number} */ at) {
            let a = at - 1, b = at;
            while (a > 0 && !/^\d$/.test(t[a])) a--;
            while (b < t.length && !/^\d$/.test(t[b])) b++;
            return /[\^_]\d+$/.test(s) || t.slice(a, b).some((x) => x === '\\ ' || x === '\\quad'); // potęga albo indeks już się skończył
        }
        function seq(/** @type {string} */ end) {
            let s = '', prevFrac = false, parts = 0, lastFrac = false, lastBare = false, fracAt = 0, bare = false, divided = false, afterFn = false;
            // otwarty argument funkcji po ułamku: letters = litery (bez π) w ułamku i dalszych czynnikach, more = czynnik po ułamku
            /** @type {{ letters: number, inFrac: boolean, more: boolean } | null} */ let open = null;
            // liczba mieszana: numAt = początek liczby z samych cyfr kończącej s (-1: brak), mixedAt = początek „(3+1/2)” kończącego s (-1: brak),
            // wide = odstęp \\quad, unitEnd = s kończy się jednostką
            let numAt = -1, mixedAt = -1, wide = false, unitEnd = false, marked = '';
            while (peek() !== undefined && peek() !== end) {
                const head = peek(), from = i, u = mixedAt >= 0 && unit();
                if (mode === 'marked' && head === MIXED_MARK) { i++; marked = arg(); continue; }
                if (u) { // kalkulator nie zna „(3+1/2) cm”, więc przy jednostce liczba dziesiętna
                    const dec = decimal(s.slice(mixedAt)) + ' ' + u, before = s.slice(0, mixedAt);
                    s = before + (FN_END.test(before) ? '(' + dec + ')' : (/\d$/.test(before) ? '*' : '') + dec);
                    mixedDoubt = unitEnd = true; mixedAt = -1; parts++; lastFrac = lastBare = prevFrac = false;
                    continue;
                }
                let piece = atom();
                const direct = !mode || (marked !== '' && marked === s.slice(numAt)); // liczba tuż przy ułamku, oznaczona przez markMixed
                marked = '';
                const curFrac = atomFrac, curMixed = atomMixed && (head === '{' || FONT_WRAP.has(head));
                if (!piece) { wide = wide || /quad$/.test(head || ''); continue; }
                // po 2⅓ pewny jest tylko koniec, znak działania, relacja albo zamknięcie: 2⅓x, 2⅓(x+1), 2⅓² są dwuznaczne
                if (mixedAt >= 0 && !(piece === '|' ? s.split('|').length % 2 === 0 : /^[)+\-*/=<>≤≥≈,.;]/.test(piece))) { mixedDoubt = true; if (/^\d/.test(piece)) s += '*'; }
                if (unitEnd && /^[\da-zA-Z]/.test(piece)) s += '*'; // „3,5 cm 2” to nie cm²
                if (curMixed && /[a-zA-Z\d)]$/.test(s)) mixedDoubt = true; // 2{3¼}: 23¼ czy 2·3¼
                if (mixedAt > 0 && piece === ')' && s[mixedAt - 1] === '(') s = s.slice(0, mixedAt) + s.slice(mixedAt + 1, -1); // (3½) ma już swój nawias
                mixedAt = -1; unitEnd = false;
                // sam ułamek a/b; ułamek w wykładniku, pod pierwiastkiem albo w podstawie logarytmu ma już swój nawias
                const curBare = curFrac && atomBare && (head === '{' || FRAC.has(head) || FONT_WRAP.has(head));
                if (afterFn) { afterFn = false; if (!FN_START.test(piece)) fnArg = true; }
                if (open) {
                    if (/^(?:[a-zA-Z](?:_\w+|_\([^()]*\))?|pi)$/.test(piece)) { // cos ⅓π → cos(1/3*pi), sin ½x → sin(1/2*x)
                        s += '*' + piece;
                        open.more = true;
                        if (piece !== 'pi') open.letters++;
                        if (piece === 'e' || open.letters > 1 || (open.inFrac && open.letters)) fnArg = true; // sin (x/2)·y czy sin(x/2·y)? cos ⅓π·eˣ?
                        parts++; lastFrac = lastBare = prevFrac = false;
                        continue;
                    }
                    if (open.more && piece[0] === '^') { s += piece; continue; } // sin ½x² → sin(1/2*x^2)
                    s += ')';
                    // pewne tylko, gdy zaraz po argumencie wyrażenie się kończy, idzie + - / albo znak relacji, albo następna funkcja;
                    // nawias, |x|, pierwiastek, liczba, drugi ułamek, exp i nieznany znak (α) mogły należeć do argumentu;
                    // „|” zamyka moduł na pewno tylko jako ostatnia kreska wzoru: |sin ½| tak, |sin ½|x|| nie
                    if (piece === '*') afterFn = !open.letters && !open.inFrac; // cos ⅔·π: rozstrzyga następny czynnik; sin(x/2)·3 jest jasne
                    else if (piece === 'exp' || (!FN_START.test(piece) && !(piece === '|' ? s.split('|').length % 2 === 0 && !t.slice(i).some((x) => x === '|' || WORD[x] === '|') : /^[)+\-/=<>≤≥≈,.;]/.test(piece)))) fnArg = true;
                    open = null;
                }
                // kreska ułamkowa trzyma ułamek w całości, a zapis „a/b” nie: 2 ÷ ½ → 2/(1/2), sin ½x → sin(1/2*x)
                const inFn = curBare && FN_END.test(s), whole = inFn || (curBare && s.endsWith('/'));
                if (inFn && /\^\(-1\)\s*$/.test(s)) fnArg = true; // sin⁻¹ ½ to w druku arcsin, a kalkulator liczy 1/sin
                if (whole) piece = '(' + piece + (inFn ? '' : ')');
                // potęga, silnia, prim albo % zaraz po ułamku dotyczą całości; w druku byłby nawias, więc odczyt do sprawdzenia
                if (prevFrac && lastBare && /^[\^!'%]/.test(piece)) { fracPost = true; if (bare) s = s.slice(0, fracAt) + '(' + s.slice(fracAt) + ')'; }
                // 2 : ½x to 2:(½x) czy (2:½)·x? Też do sprawdzenia
                if (divided && (curFrac || /^\s*[a-zA-Z(\d√∛∜?]/.test(piece))) fracPost = true;
                divided = whole && !inFn;
                parts++; lastFrac = curFrac; lastBare = curBare;
                // 3½ w druku to 3+½, nie 3·½; całkowita stoi po działaniu, relacji, nawiasie, otwierającej kresce |, nagłówku lim/Σ albo na początku
                const mix = !noMixed && curBare && !prevFrac && /\d$/.test(s) && /^(\d+)\/(\d+)$/.exec(piece);
                if (mix) {
                    const before = s.slice(0, Math.max(0, numAt)), fn = FN_END.test(before);
                    if (numAt >= 0 && direct && /^[1-9]/.test(s.slice(numAt)) && Number(mix[1]) > 0 && Number(mix[1]) < Number(mix[2])
                        && (fn || (before.endsWith('|') ? before.split('|').length % 2 === 0 : /(?:^|[+\-*/=<>≤≥≈(?]|^lim \S+ |Σ\(\S+\) )$/.test(before)))) {
                        if (fn || wide) mixedDoubt = true; // sin 3½, „3   ½” z dużą przerwą
                        s = before + '(' + s.slice(numAt) + '+' + piece + ')';
                        mixedAt = before.length; numAt = -1; prevFrac = wide = lastBare = lastFrac = false;
                        continue;
                    }
                    if (!/[_^]\(?\w*$/.test(s)) mixedDoubt = true; // 3 5/2, 3,5 ½, 0 ½: ani mnożenie, ani liczba mieszana nie jest pewna
                }
                if (/^\d+$/.test(piece)) { if (numAt < 0 || wide) numAt = /[\d.,]$/.test(s) ? -1 : s.length; } else numAt = -1;
                wide = false;
                // oddzielenie ułamka od sąsiedniej cyfry/litery/ułamka: 2\frac{1}{3} → 2*1/3 (nie 21/3), \frac{1}{2}3 → 1/2*3 (nie 1/23)
                if ((curFrac && ((/[0-9a-zA-Z]$/.test(s) && /^[0-9]/.test(piece)) || (prevFrac && piece[0] !== '^')))
                    || (prevFrac && /^[0-9]/.test(piece))) {
                    s += '*';
                    if (!mode && !curFrac) fracPost = true; // ½ 3: w druku stałby tu znak, więc model go zgubił
                }
                else if (!mode && /\d$/.test(s) && /^\d/.test(piece)) { // wklejanie nie pokaże „?”
                    if (FN_END.test(s)) s += ' '; // cos² 2x → cos^2 2x, nie cos^22x
                    else if (lostSign(s, from)) { unsure = true; numAt = /^\d+$/.test(piece) ? s.length + 1 : -1; piece = '?' + piece; }
                }
                else if ((/[a-zA-Z]$/.test(s) || /(?:sin|cos|tan|tg|cot|ctg|ln|log|sec|csc|sinh|cosh|tanh)\^\d+$/.test(s)) && /^[a-zA-Z∛∜]/.test(piece)) s += ' ';
                if (curFrac) { fracAt = s.length; bare = !whole; }
                if (curMixed) mixedAt = s.length;
                s += piece;
                if (inFn) { const inFrac = /[a-zA-Z]/.test(piece.replace(/pi/g, '')); open = { letters: 0, inFrac, more: false }; }
                prevFrac = curFrac;
            }
            if (open) s += ')';
            if (end && peek() !== end) fail('brak ' + end);
            atomFrac = parts === 1 && lastFrac;
            atomBare = parts === 1 && lastBare;
            atomMixed = mixedAt === 0;
            return s;
        }
        try {
            let s = seq('').trim().replace(/[.,;^]+$/, '').trim();
            // odczyt ze zdjęcia zastępuje całe pole, więc samo 3½ może być bez nawiasu; wklejenie trafia w środek działania, a nawias z druku zostaje
            if (!mode && !t.includes('(') && !t.includes('[')) s = s.replace(MIXED, '$1');
            if (!noMixed && /^\d+\/\d+$/.test(s) && /^\s*\(\s*\d+\s*\)/.test(latex)) mixedDoubt = true; // samo (3)½: numer zadania czy mnożenie
            if (unsure) {
                s = s.replace(/\s{2,}/g, ' ').replace(/\( \?/g, '(?').replace(/\? \)/g, '?)').replace(/[\s?.,;]+$/, '').trim(); // „?” na końcu: śmieć po wzorze
                const q = (s.match(/\?/g) || []).length;
                // rozsypane litery („? f r a c”) albo kilka „?” — to nie jeden zły znak, tylko zły odczyt
                if (q > 2 || /(?:^|[^a-zA-Z])[a-zA-Z] [a-zA-Z] [a-zA-Z](?![a-zA-Z])/.test(s)) fail('za dużo niepewnych miejsc');
                unsure = q > 0;
            }
            if (!s || /^[\s?]*$/.test(s)) fail('pusty odczyt');
            let flat = s; // bez wnętrza nawiasów
            for (let p = ''; p !== flat;) { p = flat; flat = p.replace(/\([^()]*\)/g, ''); }
            // „a = = b”: łańcuch po cichu gubił jedną stronę. Nie ma czego zgubić tylko przy nazwie funkcji: „y = = b”, „f(x) = = b”
            const named = /^(?:[\d.]+\.)?\s*(?:(y)|([fgh])\([a-z]\))\s*=\s*=([^=≈<>≤≥]+)$/.exec(s);
            const twoRels = !mode && /[=≈]\s*[=≈<>≤≥]/.test(s) && !(named && !named[3].includes(named[1] || named[2]));
            // to nie są zapisy: „=” wewnątrz |…| (kreski to krawędzie karty nad i pod wzorem) i średnik poza nawiasem (źle odczytany dwukropek, 24:6 → 24;6)
            const notMath = !mode && (/;/.test(flat) || flat.split(/[=≈<>≤≥]/).some((side) => (side.split('|').length - 1) % 2 === 1));
            const ch = pickChainLink(s);
            // przecinek poza liczbą i nawiasem = kilka wzorów w linii („dy/dz=3z², dz/du=cos u, …”, podręcznik 2026-12-14), nie łańcuch
            // jednego zadania: ogniwo nigdy pewne (odrzucona reszta zabierała przecinek, który niżej daje „sprawdź”)
            if (ch && /(^|[^0-9]),|,(?![0-9])/.test(flat)) chainLim = true;
            if (ch) { s = ch.expr; if (ch.lostLim) chainLim = true; if (unsure && !s.includes('?')) unsure = false; } // „?” był tylko w nazwie (φ)
            if (/^lim \S+→\S+$/.test(s)) fail('brak wyrażenia pod granicą');
            // zdublowany nagłówek „lim n→∞ lim n→∞ …” (model powtórzył głowę granicy, raz z \sum): jeden zostaje, odczyt niepewny
            if (/^lim \S+ lim \S+ /.test(s)) { s = s.replace(/^lim \S+ (?=lim )/, ''); chainLim = true; } // granice 9e jpeg30: „lim x→1” i nic
            if (/\(\)|\(\s*$/.test(s)) fail('pusty nawias');
            // śmieci z rozsypanego odczytu: (+), (.), --, +*, działanie na początku/końcu albo zaraz po „(”
            if (/\(\s*[+\-*/.^,]\s*\)|^\s*[*/^]|\(\s*[*/^]|[+\-*/]\s*[+\-*/]|[+\-*/^]$|[(^]\s*\^|[+\-*/^]\s*\)/.test(s)) fail('śmieci w odczycie');
            // obca litera w granicy („lim x→3 … r^3”) to zły odczyt zmiennej
            // shortcut: granice z parametrem (sin(ax)/x) są przez to odrzucane; przy skanowaniu takich — lista dozwolonych liter
            const lm = /^lim ([a-z§])→(\S+) (.*)$/.exec(s);
            if (lm) {
                const body = lm[3].replace(FUNC_STRIP, '');
                const vars = [...new Set(body.match(/[a-df-z]/g) || [])];
                // zmienna spod „lim”, której nie ma we wzorze, przy jednej literze w ciele = zły odczyt indeksu: bierzemy tę literę
                if ((lm[1] === '§' || !vars.includes(lm[1])) && vars.length === 1) s = 'lim ' + vars[0] + '→' + lm[2] + ' ' + lm[3];
                else if (lm[1] === '§') fail('dziwny indeks granicy');
                // inna litera = parametr (kalkulator liczy od v1.08.74) albo zły odczyt zmiennej — nigdy pewny wynik
                else if (vars.some((x) => x !== lm[1])) paramLim = true;
            }
            // strzałka „→” ma sens tylko w nagłówku granicy „lim x→…”
            if (s.replace(/\blim [a-z]→\S+/g, 'lim').includes('→')) fail('śmieci w odczycie');
            // ostatnia kontrola: do pola idą tylko znaki zapisu kalkulatora; każdy inny (klamra, ukośnik, &, \\) to resztka
            // LaTeX-a, której tłumacz nie zrozumiał — nigdy nie trafia do pola jako „pewny” wzór (przyczyna „}}”, nie jeden przypadek)
            const alien = /[^a-zA-Z0-9 +\-*/^().,;_?!|%→∞√∛∜=<>≤≥Σ']/.exec(s);
            if (alien) fail('obcy znak w zapisie: ' + alien[0]);
            // najwyżej jeden znak relacji (pomijając „=” wewnątrz nagłówka Σ(k=…)), na poziomie 0 nawiasów, z treścią po obu stronach
            const relStr = s.replace(/Σ\([a-z]=(?:\(\d+\+\d+\/\d+\)|[^)])+\)/g, 'Σ');
            // kropka poza liczbą dziesiętną („4.x”, „x.”, „2..5”, „1.2.3”) albo wielokrotny przecinek („3,13,39”) to zawsze błąd składni
            if (/(^|[^0-9])\.|\.(?![0-9])|\d+\.\d+\./.test(relStr)) fail('błędna kropka w zapisie');
            if (/\d+,\d+,/.test(relStr)) fail('błędny przecinek w zapisie');
            const rels = relStr.match(/<=|>=|[=<>≤≥]/g) || [];
            if (rels.length > 1) fail('kilka znaków relacji');
            if (rels.length && /^\s*(<=|>=|[=<>≤≥])|(<=|>=|[=<>≤≥])\s*$|[+\-*/^(,]\s*(<=|>=|[=<>≤≥])|(<=|>=|[=<>≤≥])\s*[*/^),]/.test(relStr)) fail('śmieci przy znaku relacji');
            let depth = 0;
            for (const c of relStr) {
                if (c === '(') depth++;
                else if (c === ')') { depth--; if (depth < 0) fail('nawiasy'); }
                else if (depth > 0 && '=<>≤≥'.includes(c)) fail('śmieci przy znaku relacji');
            }
            if (depth) fail('nawiasy');
            // wartość bezwzględna |…| zawsze parami (nieparzyste „|” w środku to np. „1” albo „/” odczytane jako |)
            if (((relStr.match(/\|/g) || []).length % 2) !== 0) fail('nieparzysty znak |');
            // bez treści: same nawiasy, kreski |…| i „?” to nie wzór (szum dawał „| ? |” do „Wstaw i popraw”, test 2026-12-01)
            if (!/[a-zA-Z0-9∞√∛∜]/.test(s)) fail('brak treści wzoru');
            // zwykły tekst czytany litera po literze (np. nagłówek „Oto losowe równanie…” → „o s o o r o o n a n i e”) albo
            // zapętlony dekoder („1000000000000000…”): nigdy nie jest wzorem; odrzucenie pozwala workerowi spróbować kolejnej linii
            if (/(?:^|[^a-zA-Z])[a-zA-Z](?: [a-zA-Z]){3,}(?![a-zA-Z])/.test(s)) fail('tekst zamiast wzoru');
            if (/(\d)\1{14,}/.test(s)) fail('zapętlony odczyt');
            // filtr podejrzanych (pomiar 2026-11-30, zepsute obrazy): zapisy, których nie ma w druku, a model je produkuje.
            // Ramka |…| wokół całości (4a), samotna „1” przed literą/pierwiastkiem (2f: „1sqrt(n)”), „(+” (6b),
            // przecinek poza liczbą (9e: „,(sqrt”), liczba do potęgi liczby (5b: „8^83”), zlepek litera/nawias + cyfra („2^a3”, „sqrt(n)1”)
            const noFn = relStr.replace(new RegExp('(?<![a-zA-Z])(?:sqrt|' + [...FUNCS].filter((f) => f !== 'lim').sort((a, b) => b.length - a.length).join('|') + ')(?=[0-9(^ ])', 'g'), ' ');
            // funkcja bez argumentu („(cos x+5^x-arcsin)'”, pomiar 2026-12-11): model zgubił „x” — nigdy pewny odczyt; potęga funkcji z argumentem (sin^5 x) jest poprawna
            const noArg = new RegExp('(?<![a-zA-Z])(?:' + [...FUNCS].filter((f) => f !== 'lim').sort((a, b) => b.length - a.length).join('|') + ')(?:\\^(?:\\d+|\\([^)]+\\)))?(?=\\s*(?:$|[)+\\-*/=,<>≤≥]))').test(s.replace(/\blog_\w+|\blog_\([^)]*\)/g, 'L'));
            const suspect = noArg || /^\|\s*lim/.test(s) || /(^|[^0-9.])1(?=[a-zA-Z∛∜√(])/.test(s) || /\(\+/.test(s)
                || /(^|[^0-9]),|,(?![0-9])/.test(s) || /(^|[^a-zA-Z0-9.])[0-9]+\^[0-9]/.test(s)
                || /[a-zA-Z)]\d/.test(noFn)
                || (!mode && /(^|[^\d.,])0\d/.test(s)); // „022”: zgubiony przecinek
            // dwukropek jest zawsze „sprawdź”, więc powtórny odczyt, który go znów zobaczy, niczego nie zmieni (worker go wtedy nie robi)
            // urwane \\right zostaje „ucięte” przy każdym powodzie niepewności: bez tego zapis szedł do pola bez zgody
            const marks = { ...(colonDiv ? { colon: true } : {}), ...(cut ? { cut: true } : {}) };
            // równość samych liczb, która się nie zgadza, to zły odczyt, nawet gdy oba modele widzą to samo (karta 2026-12-23:
            // „6×(4+2)−3×(5−1) = ?” → „8×… = 2”); samotne 2 albo 7 to wtedy zwykle „?”, więc zostaje samo działanie (full: całość, dla wklejania ze schowka)
            if (falseEquality(s)) return { expr: s.replace(/=[27]$/, ''), full: s, uncertain: true, ...marks, check: 'suspect' };
            if (mixedDoubt || (!mode && (doubt === 2 || (doubt === 1 && !splitRelations(s).rels.length)))) return { expr: s, uncertain: true, ...marks, check: 'suspect' };
            if (chainLim || paramLim || colonDiv || fracPost || fnArg || gapped || twoRels || notMath || (trailEq && /[a-zA-Z]/.test(noFn))) return { expr: s, uncertain: true, ...marks, check: 'suspect' };
            return cut ? { expr: s, uncertain: true, cut: true } : unsure ? { expr: s, uncertain: true } : dup ? { expr: s, uncertain: true, cut: true } : rootCheck ? { expr: s, uncertain: true, check: 'root' } : suspect ? { expr: s, uncertain: true, check: 'suspect' } : { expr: s };
        } catch (e) { return { error: /** @type {Error} */ (e).message }; }
    }

    /**
     * Czy to równość samych liczb o różnych stronach („8*3=2”). Inny zapis niż + - * / ^ ( ) daje false, bo nie wiadomo.
     * Strona zaokrąglona („1/3=0.33”) zgadza się do jednostki ostatniego miejsca.
     * @param {string} s @param {boolean} [roots] liczy też pierwiastki i |…| (wklejanie) @returns {boolean}
     */
    function falseEquality(s, roots) {
        if (roots) s = s.replace(/\|([^|]+)\|/g, '¦($1)').replace(/sqrt/g, '√');
        const sides = s.replace(/ /g, '').replace(/\(\d+,\d+\)|(\d),(?=\d)/g, (m, d) => (d ? d + '.' : m)).split('='); // (15,13)=195 to para (NWW), nie ułamek dziesiętny
        if (sides.length !== 2 || !sides.every((x) => (roots ? /^[\d.+\-*/^()√∛∜¦]+$/ : /^[\d.+\-*/^()]+$/).test(x))) return false;
        const value = (/** @type {string} */ t) => {
            let i = 0;
            /** @returns {number} */
            const sum = () => { let v = prod(); while (t[i] === '+' || t[i] === '-') v = t[i++] === '+' ? v + prod() : v - prod(); return v; };
            /** @returns {number} */
            const prod = () => { let v = sign(); while (t[i] === '*' || t[i] === '/') v = t[i++] === '*' ? v * sign() : v / sign(); return v; };
            /** @returns {number} */
            const sign = () => { if (t[i] === '-') { i++; return -sign(); } const v = atom(); if (t[i] !== '^') return v; i++; return v ** sign(); };
            /** @returns {number} */
            const atom = () => {
                const fn = '¦√∛∜'.indexOf(t[i] || ' ');
                if (fn >= 0) { i++; const v = atom(); return fn ? v ** (1 / (fn + 1)) : Math.abs(v); }
                if (t[i] === '(') { i++; const v = sum(); return t[i++] === ')' ? v : NaN; }
                const m = /^\d+(?:\.\d+)?/.exec(t.slice(i));
                i += m ? m[0].length : 0;
                return m ? Number(m[0]) : NaN;
            };
            const v = sum();
            return i === t.length ? v : NaN;
        };
        const [a, b] = sides.map(value), places = sides.map((x) => (/^-?\d+\.(\d+)$/.exec(x) || ['', ''])[1].length);
        const tol = Math.max(1e-9 * Math.max(1, Math.abs(a)), ...places.map((n) => (n ? 1.000001 * 10 ** -n : 0)));
        return Number.isFinite(a) && Number.isFinite(b) && Math.abs(a - b) > tol;
    }

    /**
     * Stopień pierwiastka zgubiony przy ponownym odczycie: wcześniejszy odczyt tego samego wycinka miał \\sqrt[3]/[4]
     * (albo nawias stopnia w ogóle), a ostateczny nie ma tego stopnia (granice 2f, 5d; listopad 5g: ∜ → sqrt po pomniejszeniu).
     * @param {string[]} earlier LaTeX wcześniejszych odczytów @param {string} fin LaTeX wyniku @returns {boolean}
     */
    function rootLost(earlier, fin) {
        const degs = (/** @type {string} */ l) => [...(l || '').matchAll(/\\sqrt\s*\[\s*([0-9]?)/g)].map((m) => m[1] || '?');
        const f = degs(fin);
        return earlier.some((l) => degs(l).some((d) => (d === '?' ? !f.length : !f.includes(d))));
    }

    /**
     * Dwa odczyty dają ten sam zapis (głosowanie dwóch modeli w workerze): bez spacji i znaków mnożenia (poza tymi między cyframi), bez nawiasów
     * wokół całości i podwójnych „((…))”. Celowo nie sprawdza równoważności matematycznej — „4/125=0.19” i „24/125=0.19”
     * mają ten sam zbiór rozwiązań, a to inne odczyty (pomiar B2 2026-12-12).
     * @param {string} a @param {string} b @returns {boolean}
     */
    function sameRead(a, b) {
        const canon = (/** @type {string} */ x) => {
            const t = String(x || '').replace(/·/g, '*').replace(/\s+/g, ' ').replace(/(?<!\d) | (?!\d)/g, '').replace(/(?<!\d)\*|\*(?!\d)/g, ''); // 7*2 i 72, cos^2 2x i cos^22x to różne odczyty
            /** @type {number[]} */ const match = [], stack = [];
            for (let i = 0; i < t.length; i++) {
                if (t[i] === '(') stack.push(i);
                else if (t[i] === ')' && stack.length) { const o = /** @type {number} */ (stack.pop()); match[o] = i; match[i] = o; }
            }
            const drop = new Set();
            for (let i = 0; i < t.length; i++) {
                const j = t[i] === '(' ? match[i] : undefined;
                if (j === undefined) continue;
                if ((i === 0 && j === t.length - 1) || (t[i + 1] === '(' && match[i + 1] === j - 1)) { drop.add(i); drop.add(j); }
            }
            return [...t].filter((_, i) => !drop.has(i)).join('');
        };
        return !!a && !!b && canon(a) === canon(b);
    }

    // ── Inteligentne wklejanie ze schowka (Paczka A): LaTeX, MathML, ChatGPT $…$, ** ──
    const PASTE_TEX_CMD_RE = /\\(?:[dtc]?frac|sqrt|lim|int|sum|binom|left|right|cdot|times|div|pm|leqslant?|geqslant?|leq?|geq?|neq?|ne\b|approx|to\b|rightarrow|longrightarrow|implies|sin|cos|tan|cot|tg|ctg|arcsin|arccos|arctan|arctg|sinh|cosh|tanh|ln|log|begin|mathrm|mathbf|mathsf|operatorname|pi\b|infty|displaystyle|textstyle)\b/;

    function _unescapeXml(s) {
        const named = { lt: '<', gt: '>', amp: '&', quot: '"', apos: "'", nbsp: ' ', minus: '-', times: '×', divide: '÷', middot: '·', plusmn: '±', le: '≤', ge: '≥', ne: '≠', rarr: '→', infin: '∞', pi: 'π' };
        return s.replace(/&(#x?[0-9a-fA-F]+|[a-zA-Z]+);/g, function (_, e) {
            if (e[0] === '#') {
                const cp = e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
                return isFinite(cp) ? String.fromCodePoint(cp) : _;
            }
            return Object.prototype.hasOwnProperty.call(named, e) ? named[e] : _;
        });
    }

    function _readBraced(s, i) {
        while (i < s.length && /\s/.test(s[i])) i++;
        if (s[i] !== '{') return null;
        let d = 0, j = i;
        for (; j < s.length; j++) {
            if (s[j] === '\\' && j + 1 < s.length) { j++; continue; }
            if (s[j] === '{') d++;
            else if (s[j] === '}' && --d === 0) return { inner: s.slice(i + 1, j), end: j + 1 };
        }
        return null;
    }

    function _splitTop(s, delimRe) {
        const out = [];
        let d = 0, p = 0, last = 0;
        for (let i = 0; i < s.length; i++) {
            const c = s[i];
            if (c === '\\') {
                delimRe.lastIndex = i;
                const m = delimRe.exec(s);
                if (m && m.index === i && d === 0 && p === 0) {
                    out.push(s.slice(last, i));
                    last = i + m[0].length;
                    i = last - 1;
                    continue;
                }
                i++;
                continue;
            }
            if (c === '{') d++;
            else if (c === '}') d = Math.max(0, d - 1);
            else if (c === '(') p++;
            else if (c === ')') p = Math.max(0, p - 1);
            else if (d === 0 && p === 0) {
                delimRe.lastIndex = i;
                const m = delimRe.exec(s);
                if (m && m.index === i) {
                    out.push(s.slice(last, i));
                    last = i + m[0].length;
                    i = last - 1;
                }
            }
        }
        out.push(s.slice(last));
        return out;
    }

    const MIXED_MARK = '\\mixednum';
    /**
     * Znacznik za liczbą całkowitą, która stoi bezpośrednio przy ułamku z samych cyfr (3\\frac{1}{2}, w MathML też z U+2064 między nimi).
     * Działa na surowym zapisie: po usunięciu \\quad, \\, albo & nie widać już, że między liczbą a ułamkiem coś stało.
     * @param {string} tex
     */
    function markMixed(tex) {
        return tex.replace(/(?<![\d.,][ \t\n]*)(\d+)[ \t\n]*\u2064?[ \t\n]*(?=\\[dtc]?frac[ \t\n]*(?:\{\s*(\d+)\s*\}|(\d))[ \t\n]*(?:\{\s*(\d+)\s*\}|(\d)))/g,
            (m, n, a, a1, b, b1) => (Number(a || a1) < Number(b || b1) ? n + MIXED_MARK + '{' + n + '} ' : m));
    }

    /** @param {string} xml @param {boolean} [mark] zapis ze znacznikami markMixed zamiast zwykłego ('' = wątpliwy) */
    function _mathmlToLatex(xml, mark) {
        if (mark) xml = xml.replace(/&nbsp;/g, '&#xa0;'); // zwykła spacja nic nie znaczy, a ta to przerwa
        const ann = /<annotation\b[^>]*encoding=["'](?:application\/x-tex|TeX|LaTeX)["'][^>]*>([\s\S]*?)<\/annotation>/i.exec(xml);
        if (ann && ann[1].trim()) { const tex = _unescapeXml(ann[1]).trim(); return mark ? markMixed(tex) : tex; }
        const root = { tag: 'root', attrs: '', children: [] };
        const stack = [root];
        const tokRe = /<(\/?)(?:[a-z]+:)?([a-zA-Z0-9-]+)([^>]*)>|([^<]+)/g;
        let m;
        while ((m = tokRe.exec(xml))) {
            const top = stack[stack.length - 1];
            if (m[4] != null) {
                const raw = _unescapeXml(m[4]);
                // przy szukaniu liczb mieszanych odstęp i niewidoczne znaki zostają do końca (U+2063 = przerwa)
                const txt = mark ? raw.replace(/[\u00a0\u2000-\u200b\u202f\u205f\u2061\u3000]/g, '\u2063') : raw.replace(/[\u2061-\u2064]/g, '');
                if (txt.trim()) top.children.push({ text: txt });
                continue;
            }
            const closing = m[1] === '/', tag = m[2].toLowerCase(), attrs = m[3] || '';
            if (closing) {
                while (stack.length > 1 && stack[stack.length - 1].tag !== tag) stack.pop();
                if (stack.length > 1) stack.pop();
            } else {
                const node = { tag: tag, attrs: attrs, children: [] };
                top.children.push(node);
                if (!/\/\s*$/.test(attrs)) stack.push(node);
            }
        }
        const mapSym = (t) => t.replace(/\u2212|−/g, '-').replace(/×/g, '\\times ').replace(/÷/g, '\\div ')
            .replace(/[⋅·]/g, '\\cdot ').replace(/≤/g, '\\leq ').replace(/≥/g, '\\geq ')
            .replace(/≠/g, '\\neq ').replace(/→/g, '\\to ').replace(/∞/g, '\\infty ').replace(/π/g, '\\pi ');
        function emit(n) {
            if (n.text != null) return mapSym(n.text);
            if (n.tag === 'annotation' || n.tag === 'annotation-xml') return '';
            const k = n.children.map(emit), glue = mark ? ' ' : ''; // osobne <mn>6</mn><mn>6</mn> nie mogą wyglądać jak 66
            const rawTxt = () => n.children.map(function (c) { return c.text != null ? c.text : emit(c); }).join('').trim();
            switch (n.tag) {
                case 'mi': case 'mn': case 'mo': case 'mtext': case 'ms': return mapSym(rawTxt());
                case 'mspace': return mark ? '\u2063' : k.join(' ');
                case 'mfrac': return k.length >= 2 ? '\\frac{' + k[0] + '}{' + k[1] + '}' : k.join('');
                case 'msqrt': return '\\sqrt{' + k.join(glue) + '}';
                case 'mroot': return k.length >= 2 ? '\\sqrt[' + k[1] + ']{' + k[0] + '}' : '\\sqrt{' + k.join('') + '}';
                case 'msup': {
                    const b = (k[0] || '').trim(), e = (k[1] || '').trim();
                    const wrap = b && !/^[a-zA-Z0-9]+$/.test(b) && !(b[0] === '(' && b[b.length - 1] === ')');
                    return (wrap ? '(' + b + ')' : b) + '^{' + e + '}';
                }
                case 'msub': {
                    const b = (k[0] || '').trim(), sub = (k[1] || '').trim();
                    return (/^log$/i.test(b) ? '\\log' : b) + '_{' + sub + '}';
                }
                case 'msubsup': case 'munderover': {
                    const b = (k[0] || '').trim(), lo = (k[1] || '').trim(), hi = (k[2] || '').trim();
                    if (/^(?:∑|\\sum)$/.test(b)) return '\\sum_{' + lo + '}^{' + hi + '} ';
                    if (/^(?:∫|\\int)$/.test(b)) return '\\int_{' + lo + '}^{' + hi + '} ';
                    if (/^lim$/i.test(b)) return '\\lim_{' + lo + '} ';
                    return b + (lo ? '_{' + lo + '}' : '') + (hi ? '^{' + hi + '}' : '');
                }
                case 'munder': {
                    const b = (k[0] || '').trim(), lo = (k[1] || '').trim();
                    return /lim/i.test(b) ? '\\lim_{' + lo + '} ' : b + '_{' + lo + '}';
                }
                case 'mfenced': {
                    const om = /\bopen=["']([^"']+)["']/.exec(n.attrs), cm = /\bclose=["']([^"']+)["']/.exec(n.attrs);
                    const op = om ? om[1] : '(', cl = cm ? cm[1] : ')';
                    return op + k.join(', ') + cl;
                }
                case 'mtable': return '\\begin{cases}' + k.join(' \\\\ ') + '\\end{cases}';
                case 'mtr': return k.join(' & ');
                case 'mtd': return k.join(glue);
                default: return k.join(' ');
            }
        }
        let tex = emit(root);
        if (mark) {
            tex = markMixed(tex);
            // nieużyty niewidoczny plus albo znak niewidoczny czy przerwa między cyframi (2·3 skleiłoby się w 23): bez liczb mieszanych
            if (/\u2064|[\d}]\s*[\u2062\u2063][\s\u2062\u2063]*\d/.test(tex)) return '';
            // niewidoczne mnożenie U+2062 przed ułamkiem z cyfr to na pewno iloczyn, więc nie budzi wątpliwości
            tex = tex.replace(/(\d)\s*\u2062\s*(?=\\frac\{\s*\d+\s*\}\{\s*\d+\s*\})/g, '$1 \\cdot ').replace(/[\u2062\u2063]/g, '');
        }
        return tex.replace(/\s+/g, ' ').trim();
    }

    function _unwrapPasteTeX(s) {
        let t = s.trim();
        for (let pass = 0; pass < 3; pass++) {
            if (/^\$\$[\s\S]+\$\$$/.test(t)) t = t.slice(2, -2).trim();
            else if (/^\\\[[\s\S]+\\\]$/.test(t)) t = t.slice(2, -2).trim();
            else if (/^\\\([\s\S]+\\\)$/.test(t)) t = t.slice(2, -2).trim();
            else if (/^\$[^$\n]+\$$/.test(t)) t = t.slice(1, -1).trim();
            else break;
        }
        return t
            .replace(/\\(?:display|text|script)style\b/g, ' ')
            .replace(/\\(?:allowbreak|quad|qquad|big[lr]?|Big[lr]?|bigg[lr]?|Bigg[lr]?)\b/g, ' ')
            .replace(/\\left\s*\./g, ' ').replace(/\\right\s*\./g, ' ')
            .replace(/\\[,;!]/g, ' ')
            .replace(/\\(?:d|t|c)frac\b/g, '\\frac')
            .replace(/\\leqslant\b/g, '\\leq').replace(/\\geqslant\b/g, '\\geq')
            .replace(/\\(?:longrightarrow|Rightarrow|implies|rightarrow)\b/g, '\\to')
            .replace(/\\ne(?![a-zA-Z])/g, '\\neq');
    }

    function _pasteTexToExpr(tex, mode) {
        const t = _unwrapPasteTeX(tex);
        if (!t) return null;

        // 1. Środowiska klamrowe i układy (\begin{cases}...\end{cases}, aligned, array)
        const env = /^\\begin\{([a-zA-Z*]+)\}(?:\{[^}]*\})?([\s\S]*)\\end\{\1\}$/.exec(t);
        if (env) {
            const name = env[1].replace(/\*$/, ''), body = env[2].trim();
            const rows = _splitTop(body, /\\\\/g).map(function (r) { return r.trim(); }).filter(Boolean);
            if (!rows.length) return null;
            const out = [];
            for (const row of rows) {
                const cols = _splitTop(row, /&/g);
                if (name === 'cases' && cols.length === 2 && !/^\s*=/.test(cols[1])) {
                    const valExpr = _pasteTexToExpr(cols[0], mode);
                    let rawCond = cols[1].replace(/\\(?:text|mbox|mathrm)\s*\{([^}]*)\}/g, '$1').trim();
                    rawCond = rawCond.replace(/^(?:dla|gdy|if|for|when)\s+/i, '');
                    if (/^(?:pozosta[lł]ych(?:\s+x)?|otherwise|else|innych(?:\s+x)?)$/i.test(rawCond)) {
                        if (!valExpr) return null;
                        out.push(valExpr + ' dla pozostałych');
                    } else {
                        const condExpr = _pasteTexToExpr(rawCond, mode);
                        if (!valExpr || !condExpr) return null;
                        out.push(valExpr + ' dla ' + condExpr);
                    }
                } else {
                    const rowExpr = _pasteTexToExpr(cols.join(' '), mode);
                    if (!rowExpr) return null;
                    out.push(rowExpr);
                }
            }
            return out.join('; ');
        }

        // 2. Całka (\int lub \int_{a}^{b} f(x) dx)
        if (/^\\int(?![a-zA-Z])/.test(t)) {
            let p = t.replace(/^\\int\s*(?:\\limits\s*)?/, ''), from = null, to = null;
            for (let k = 0; k < 2; k++) {
                p = p.trimStart();
                if (p[0] !== '_' && p[0] !== '^') break;
                const kind = p[0];
                let val = '', end = 1;
                const br = _readBraced(p, 1);
                if (br) { val = br.inner; end = br.end; }
                else {
                    const tok = /^(?:\\[a-zA-Z]+|[a-zA-Z0-9+-])/.exec(p.slice(1).trimStart());
                    if (!tok) break;
                    val = tok[0];
                    end = 1 + (p.length - 1 - p.slice(1).trimStart().length) + tok[0].length;
                }
                if (kind === '_') from = val; else to = val;
                p = p.slice(end);
            }
            let dv = '';
            const dMatch = /(?:\s*(?:\\cdot\s*)?(?:\\(?:mathrm|operatorname)\s*\{d\}|(?<=[^a-zA-Z])d|d(?=[a-zA-Z]\s*$)))\s*([a-zA-Z])\s*$/.exec(p);
            if (dMatch && (p.slice(0, dMatch.index).trim())) {
                dv = dMatch[1];
                p = p.slice(0, dMatch.index);
            }
            const body = _pasteTexToExpr(p.trim(), mode);
            if (!body) return null;
            if (from != null && to != null) {
                const fExpr = _pasteTexToExpr(from, mode), tExpr = _pasteTexToExpr(to, mode);
                if (!fExpr || !tExpr) return null;
                return 'całka ' + body + ' od ' + fExpr + ' do ' + tExpr;
            }
            return 'całka ' + body + (dv ? ' d' + dv : '');
        }

        // 3. Pochodna (\frac{d}{dx} ... lub \frac{d^2}{dx^2} ...)
        const der = /^\\frac\s*\{\s*(?:\\mathrm\{d\}|d)(\^\{?2\}?)?\s*\}\s*\{\s*(?:\\mathrm\{d\}|d)\s*([a-zA-Z])(?:\^\{?2\}?)?\s*\}\s*([\s\S]+)$/.exec(t);
        if (der) {
            const ord2 = !!der[1], v = der[2], rest = _pasteTexToExpr(der[3].trim(), mode);
            if (!rest) return null;
            if (ord2) return 'pochodna druga ' + rest;
            return v === 'x' ? 'pochodna ' + rest : 'pochodna ' + rest + ' po ' + v;
        }

        // 4. Nierówność ≠ (\neq), której ścisły skaner nie mapuje
        const neParts = _splitTop(t, /\\neq(?![a-zA-Z])/g);
        if (neParts.length >= 2) {
            const conv = neParts.map((x) => _pasteTexToExpr(x, mode));
            if (conv.some(function (x) { return !x; })) return null;
            return conv.join('≠');
        }

        // 5. Główny tłumacz LaTeX → wyrażenie
        const r = latexToExpr(t, mode);
        if (!r || r.error || !r.expr || /\?/.test(r.expr)) return null;
        if (mode === 'marked' && (r.uncertain || falseEquality(r.expr, true))) return null; // wklejanie nie pokaże „sprawdź”, więc całość idzie bez liczb mieszanych
        return 'full' in r && r.full ? r.full : r.expr;
    }

    /** Zapis sprzed v1.09.82, chyba że surowy zapis ma jednoznaczne liczby mieszane, a tłumacz nie zgłasza wątpliwości.
     * Nowy odczyt może się różnić od dawnego tylko liczbą mieszaną w nawiasie: (3+1/2) zamiast 3*1/2.
     * @param {string} tex @param {string} marked ten sam zapis po markMixed */
    function _pasteTex(tex, marked) {
        const old = _pasteTexToExpr(tex, 'none'), r = old && marked.includes(MIXED_MARK) && _pasteTexToExpr(marked, 'marked');
        const same = (/** @type {string} */ s) => s.replace(/\((\d+)\+(\d+\/\d+)\)/g, '$1*$2').replace(/[()]/g, '');
        return r && same(r) === same(old) ? r : old;
    }

    /** Konwertuje wklejony ze schowka LaTeX, MathML, zapis ChatGPT ($…$) lub Pythona (x**2) na zapis kalkulatora.
     * Dla zwykłego tekstu, kwot w $ i ścieżek zwraca null (wkleja się surowy tekst).
     * @param {string} raw @returns {string | null} */
    function clipboardToExpr(raw) {
        const s = String(raw || '').trim();
        if (!s || s.length > 4000) return null;
        if (/<(?:[a-z]+:)?math\b/i.test(s)) {
            const tex = _mathmlToLatex(s);
            return tex ? _pasteTex(tex, _mathmlToLatex(s, true)) : null;
        }
        const wrapped = /^\$\$[\s\S]+\$\$$/.test(s) || /^\\\[[\s\S]+\\\]$/.test(s) || /^\\\([\s\S]+\\\)$/.test(s) ||
            (/^\$(?!\d)[^$\n]+\$$/.test(s) && /(?:\\[a-zA-Z]+|\^\{|_\{|\{)/.test(s));
        if (wrapped || PASTE_TEX_CMD_RE.test(s) || /\^\{|_\{/.test(s)) {
            return _pasteTex(s, markMixed(s));
        }
        if (/\*\*/.test(s) && !/[={}]{2}|=>|\b(?:const|let|var|function|return|def|import|from|class)\b|;/.test(s)) {
            return s.replace(/\*\*/g, '^');
        }
        return null;
    }

    var API = { latexToExpr: latexToExpr, clipboardToExpr: clipboardToExpr, rootLost: rootLost, isFormulaPart: isFormulaPart, sameRead: sameRead };
    /** @type {any} */ (typeof window !== 'undefined' ? window : globalThis).MATM0_LATEX = API; // w Workerze nie ma window
    if (typeof module !== 'undefined' && module.exports) module.exports = API;
})();
