// @ts-check
/* ============================================================
   [EN] MATM0_FNS — jedno źródło prawdy o funkcjach elementarnych.
   Każdy silnik (liczby: numeric-eval, kroki: math-steps, pochodne: math-calculus,
   parser: smart-parser, podpowiedzi w app.js) bierze stąd nazwy, aliasy i wartości.
   Nowa funkcja = nowy wpis tutaj + jej pochodna w math-calculus (test/math-fns.js
   sprawdza każdy wpis w każdym silniku, więc brak wyjdzie od razu).
   ============================================================ */
(function () {
    'use strict';

    /* [EN] Własności z wykładu jako DANE (D2): z nich korzystają dziedzina, zbiór wartości, odwrotna
       i różnowartościowość w math-steps. Końce przedziałów to tekst: '-pi/2', '1', null = nieskończoność.
       dom: 'R' | 'pos' (> 0) | 'unit' (⟨−1, 1⟩) | 'cos≠0' | 'sin≠0'
       ran: [lo, hi, loDomknięty, hiDomknięty] przy argumencie przebiegającym całą dziedzinę (null = nie przedział)
       mono: 'inc' | 'dec' na całej dziedzinie, null = nie jest różnowartościowa
       inv: wzór odwrotnej w u; invOn: przedział, na którym ją bierzemy (gdy mono = null)
       same: dwa różne argumenty z tą samą wartością (kontrprzykład różnowartościowości)
       pair: { id: stała } — f(u) + g(u) = stała w dziedzinie f (arcsin u + arccos u = π/2), dla „uprość”
       test/math-fns.js sprawdza każdą z tych danych liczbowo. */
    /** @typedef {[string|null, string|null, boolean, boolean]} Iv */
    /** @typedef {{ id: string, names: string[], show: string, kind: 'trig'|'arc'|'hyp'|'log'|'exp', f: (x: number) => number,
     *   dom: 'R'|'pos'|'unit'|'cos≠0'|'sin≠0'|'nz'|'open-unit'|'ge1'|'abs-ge1'|'abs-gt1'|'unit-pos', ran: Iv|null, mono: 'inc'|'dec'|null, inv: string|null, invOn?: Iv, same?: [string, string], splitInj?: boolean, pair?: Record<string, string> }} MathFn */
    var R_ = /** @type {Iv} */ ([null, null, false, false]);
    /** @type {MathFn[]} */
    var LIST = [
        { id: 'sin', names: ['sin'], show: 'sin', kind: 'trig', f: Math.sin, dom: 'R', ran: ['-1', '1', true, true], mono: null, inv: 'arcsin(u)', invOn: ['-pi/2', 'pi/2', true, true], same: ['0', 'pi'] },
        { id: 'cos', names: ['cos'], show: 'cos', kind: 'trig', f: Math.cos, dom: 'R', ran: ['-1', '1', true, true], mono: null, inv: 'arccos(u)', invOn: ['0', 'pi', true, true], same: ['0', '2pi'] },
        { id: 'tan', names: ['tg', 'tan'], show: 'tg', kind: 'trig', f: Math.tan, dom: 'cos≠0', ran: R_, mono: null, inv: 'arctg(u)', invOn: ['-pi/2', 'pi/2', false, false], same: ['0', 'pi'] },
        { id: 'cot', names: ['ctg', 'cot', 'cotg'], show: 'ctg', kind: 'trig', f: function (x) { return 1 / Math.tan(x); }, dom: 'sin≠0', ran: R_, mono: null, inv: 'arcctg(u)', invOn: ['0', 'pi', false, false], same: ['pi/2', '3pi/2'] },
        { id: 'sec', names: ['sec'], show: 'sec', kind: 'trig', f: function (x) { return 1 / Math.cos(x); }, dom: 'cos≠0', ran: null, mono: null, inv: null, same: ['0', '2pi'] },
        { id: 'csc', names: ['cosec', 'csc'], show: 'cosec', kind: 'trig', f: function (x) { return 1 / Math.sin(x); }, dom: 'sin≠0', ran: null, mono: null, inv: null, same: ['pi/2', '5pi/2'] },
        { id: 'asin', names: ['arcsin', 'asin'], show: 'arcsin', kind: 'arc', f: Math.asin, dom: 'unit', ran: ['-pi/2', 'pi/2', true, true], mono: 'inc', inv: 'sin(u)', pair: { acos: 'pi/2' } },
        { id: 'acos', names: ['arccos', 'acos'], show: 'arccos', kind: 'arc', f: Math.acos, dom: 'unit', ran: ['0', 'pi', true, true], mono: 'dec', inv: 'cos(u)' },
        { id: 'atan', names: ['arctg', 'arctan', 'atan'], show: 'arctg', kind: 'arc', f: Math.atan, dom: 'R', ran: ['-pi/2', 'pi/2', false, false], mono: 'inc', inv: 'tg(u)', pair: { acot: 'pi/2' } },
        // [EN] arcctg ma wartości w (0, π), jak na wykładzie — nie atan(1/x)
        { id: 'acot', names: ['arcctg', 'arccot', 'arccotg', 'acot'], show: 'arcctg', kind: 'arc', f: function (x) { return Math.PI / 2 - Math.atan(x); }, dom: 'R', ran: ['0', 'pi', false, false], mono: 'dec', inv: 'ctg(u)' },
        { id: 'sinh', names: ['sinh'], show: 'sinh', kind: 'hyp', f: Math.sinh, dom: 'R', ran: R_, mono: 'inc', inv: null },
        { id: 'cosh', names: ['cosh'], show: 'cosh', kind: 'hyp', f: Math.cosh, dom: 'R', ran: ['1', null, true, false], mono: null, inv: null, same: ['-1', '1'] },
        { id: 'tanh', names: ['tgh', 'tanh'], show: 'tgh', kind: 'hyp', f: Math.tanh, dom: 'R', ran: ['-1', '1', false, false], mono: 'inc', inv: null },
        { id: 'coth', names: ['ctgh', 'coth'], show: 'ctgh', kind: 'hyp', f: function (x) { return 1 / Math.tanh(x); }, dom: 'nz', ran: null, mono: null, splitInj: true, inv: 'arctgh(u)' },
        { id: 'sech', names: ['sech'], show: 'sech', kind: 'hyp', f: function (x) { return 1 / Math.cosh(x); }, dom: 'R', ran: ['0', '1', false, true], mono: null, inv: 'arsech(u)', invOn: ['0', null, true, false], same: ['-1', '1'] },
        { id: 'csch', names: ['csch'], show: 'csch', kind: 'hyp', f: function (x) { return 1 / Math.sinh(x); }, dom: 'nz', ran: null, mono: null, splitInj: true, inv: 'arcsch(u)' },
        { id: 'asec', names: ['arcsec', 'asec'], show: 'arcsec', kind: 'arc', f: function (x) { return Math.acos(1 / x); }, dom: 'abs-ge1', ran: null, mono: null, splitInj: true, inv: 'sec(u)' },
        { id: 'acsc', names: ['arccosec', 'arccsc', 'acsc'], show: 'arccosec', kind: 'arc', f: function (x) { return Math.asin(1 / x); }, dom: 'abs-ge1', ran: null, mono: null, splitInj: true, inv: 'cosec(u)' },
        { id: 'asinh', names: ['arsinh', 'asinh'], show: 'arsinh', kind: 'hyp', f: Math.asinh, dom: 'R', ran: R_, mono: 'inc', inv: 'sinh(u)' },
        { id: 'acosh', names: ['arcosh', 'acosh'], show: 'arcosh', kind: 'hyp', f: Math.acosh, dom: 'ge1', ran: ['0', null, true, false], mono: 'inc', inv: 'cosh(u)' },
        { id: 'atanh', names: ['artgh', 'artanh', 'atanh'], show: 'artgh', kind: 'hyp', f: Math.atanh, dom: 'open-unit', ran: R_, mono: 'inc', inv: 'tgh(u)' },
        { id: 'acoth', names: ['arctgh', 'arcoth', 'acoth'], show: 'arctgh', kind: 'hyp', f: function (x) { return 0.5 * Math.log((x + 1) / (x - 1)); }, dom: 'abs-gt1', ran: null, mono: null, splitInj: true, inv: 'ctgh(u)' },
        { id: 'asech', names: ['arsech', 'asech'], show: 'arsech', kind: 'hyp', f: function (x) { return Math.acosh(1 / x); }, dom: 'unit-pos', ran: ['0', null, true, false], mono: 'dec', inv: 'sech(u)' },
        { id: 'acsch', names: ['arcsch', 'acsch'], show: 'arcsch', kind: 'hyp', f: function (x) { return Math.asinh(1 / x); }, dom: 'nz', ran: null, mono: null, splitInj: true, inv: 'csch(u)' },
        { id: 'ln', names: ['ln'], show: 'ln', kind: 'log', f: Math.log, dom: 'pos', ran: R_, mono: 'inc', inv: 'e^u' },
        { id: 'log', names: ['log'], show: 'log', kind: 'log', f: Math.log10, dom: 'pos', ran: R_, mono: 'inc', inv: '10^u' },
        { id: 'exp', names: ['exp'], show: 'exp', kind: 'exp', f: Math.exp, dom: 'R', ran: ['0', null, false, false], mono: 'inc', inv: 'ln(u)' },
    ];

    /** @type {Record<string, MathFn>} */
    var BY_ID = {};
    /** @type {Record<string, string>} */
    var ID_OF = {};
    LIST.forEach(function (F) {
        BY_ID[F.id] = F;
        F.names.forEach(function (n) { ID_OF[n] = F.id; });
    });
    // [EN] najdłuższe najpierw: „arcctg” przed „ctg” i „tg”, „cosh” przed „cos”, „cosec” przed „cos”
    var NAMES = Object.keys(ID_OF).sort(function (a, b) { return b.length - a.length || (a < b ? -1 : 1); });
    var ALT = NAMES.join('|');
    var SPACED_RE = /\barc(?:us)?\s+(sin|cos|tg|ctg|tan|cot|cotg|sec|cosec|csc)(?![a-z])/gi;

    /** id silnika dla nazwy lub aliasu („arcctg” → „acot”), albo null @param {string} name */
    function id(name) { var k = String(name || '').toLowerCase(); return Object.prototype.hasOwnProperty.call(ID_OF, k) ? ID_OF[k] : null; }
    /** szkolna nazwa do wyświetlania („atan” → „arctg”) @param {string} fid */
    function show(fid) { return BY_ID[fid] ? BY_ID[fid].show : fid; }
    /** „arc tg(1)”, „arcus sin x” (zapis z wykładu) → „arctg(1)”, „arcsin x” @param {string} s */
    function joinSpaced(s) { return String(s).replace(SPACED_RE, function (_, f) { return 'arc' + f.toLowerCase(); }); }
    /** kąt w radianach jako „π/6”, „−π/2”, „3π/4”, „0” — gdy to ułamek π o mianowniku do 12; inaczej null @param {number} rad */
    function piText(rad) {
        if (!isFinite(rad)) return null;
        var r = rad / Math.PI;
        for (var d = 1; d <= 12; d++) {
            var n = Math.round(r * d);
            if (Math.abs(r * d - n) > 1e-9) continue;
            if (n === 0) return '0';
            var a = Math.abs(n), top = (a === 1 ? '' : String(a)) + 'π';
            return (n < 0 ? '−' : '') + top + (d === 1 ? '' : '/' + d);
        }
        return null;
    }

    /** koniec przedziału z rejestru → liczba („-pi/2” → −π/2, null → ±∞ wg strony) @param {string|null} t @param {number} [inf] */
    function endNum(t, inf) {
        if (t === null) return inf === undefined ? NaN : inf;
        var m = /^(-?)(\d*)(pi)?(?:\/(\d+))?$/.exec(t);
        if (!m) return NaN;
        var k = m[2] ? +m[2] : 1, v = (m[3] ? k * Math.PI : +m[2]) / (m[4] ? +m[4] : 1);
        return m[1] ? -v : v;
    }

    /** podział na poziomie 0 nawiasów @param {string} s @param {string} sep @returns {string[]} */
    function splitFlat(s, sep) {
        /** @type {string[]} */ var out = [];
        var d = 0, start = 0;
        for (var i = 0; i < s.length; i++) {
            var c = s[i];
            if ('([{'.indexOf(c) >= 0) d++;
            else if (')]}'.indexOf(c) >= 0) d--;
            else if (c === sep && d === 0) { out.push(s.slice(start, i)); start = i + 1; }
        }
        out.push(s.slice(start));
        return out;
    }
    // „1,5” bez spacji; przy kropkach („1.5,2.5”) przecinek na pewno oddziela
    var TIGHT_COMMA_RE = /(?:^|[^.\d])\d+,\d+(?![.\d])/;
    /** przecinki w nawiasach okrągłych pomijamy: w „(1,5)” i „log(2,8)” nie oddzielają komórek @param {string} s */
    function hasTightComma(s) {
        var flat = '', d = 0;
        for (var i = 0; i < s.length; i++) {
            if (s[i] === '(' && d++ === 0) flat += '(';
            if (d === 0) flat += s[i];
            else if (s[i] === ')') d--;
        }
        return TIGHT_COMMA_RE.test(flat);
    }
    /** [PL] Wiersze macierzy (bez nawiasów) → komórki. Średnik oddziela zawsze, a przecinek jest wtedy dziesiętny („1,5; 2”).
     *  Bez średników przecinek oddziela („1,2” to dwie komórki). „1,5, 2” jest niejednoznaczne (1,5 i 2 czy 1, 5 i 2?) → null, bez zgadywania.
     * @param {string[]} rows @returns {string[][] | null} */
    function matrixCells(rows) {
        var semi = rows.some(function (r) { return splitFlat(r, ';').length > 1; });
        var clear = true;
        var out = rows.map(function (r) {
            var bySemi = splitFlat(r, ';');
            if (bySemi.length > 1) return bySemi;
            var cells = splitFlat(r, ','), tight = false, loose = false;
            for (var k = 1; k < cells.length; k++) {
                if (hasTightComma(cells[k - 1] + ',' + cells[k])) tight = true;
                if (/\s$/.test(cells[k - 1]) || /^\s/.test(cells[k])) loose = true;
            }
            if (tight && (loose || semi)) clear = false;
            return cells;
        });
        return clear ? out : null;
    }

    /** [PL] Jedna macierz ze średnikami, a w innej „2,5” bez spacji: [[1,5; 2], [3; 4]] * [[2,5], [1,5]] → nie wiadomo, 2,5 czy 2 i 5.
     * @param {string} src @returns {boolean} */
    function mixedCommas(src) {
        var semi = false, tight = false, d = 0, par = 0, start = 0, litSemi = false;
        for (var i = 0; i < src.length; i++) {
            if (src[i] === '(') par++;
            else if (src[i] === ')') par--;
            else if (src[i] === ';' && d > 0 && par === 0) litSemi = true; // średnik w max(1;2) rozdziela argumenty, nie komórki
            else if (src[i] === '[' && d++ === 0) { start = i; par = 0; litSemi = false; }
            else if (src[i] === ']' && d > 0 && --d === 0) {
                var lit = src.slice(start, i + 1);
                if (litSemi) semi = true;
                else if (hasTightComma(lit)) tight = true;
            }
        }
        return semi && tight;
    }

    // Zwykły „/” w zapisie z jednostkami: „2000 W / 230 V” czytane jak algebra rysowało się (2000W/230)·V. „1/2 h” i „2000W/(230V)” rysują się dobrze.
    var U_POW = '(?:\\^\\(?\\d\\)?|[²³])?\\s*', U_CAP = '[WVANJΩ\\u2126]';
    var UNIT_SLASH_RE = new RegExp('(?:[\\d)]\\s*' + U_CAP + '|[\\d)]\\s+[wvmshglj])' + U_POW + '[/÷]\\s*(?:\\d|$)' +
        '|\\d[mshgl]' + U_POW + '[/÷]\\s*\\d[\\d.,]*\\s*[mshgl](?![\\wÀ-ſ(])' +
        '|(?:' + U_CAP + '|\\s[wvmshglj])\\s*\\)\\s*[/÷]\\s*\\d[\\d.,]*\\s*(?:' + U_CAP + '|[wvmshglj])(?![\\wÀ-ſ(])');
    /** @param {string} src @returns {boolean} */
    function unitSlash(src) { return !/[a-ząćęłńóśźż]{3}|[=→]/i.test(src) && UNIT_SLASH_RE.test(src); }

    // [EN] całe nazwy, których nie wolno rozciąć przy podmianie zmiennej: „atan(a)” to arctg, a nie a·tan(a)
    var WHOLE = ALT.split('|').concat(['ctan', 'sqrt', 'cbrt', 'nthroot', 'root', 'abs', 'floor', 'ceil', 'round', 'sign', 'sgn', 'logb', 'binom', 'min', 'max', 'mod', 'phi', 'pi'])
        .sort(function (a, b) { return b.length - a.length; }).join('|');
    /** Podmienia samodzielną zmienną (także sklejoną: „tsin(t)”), nazw funkcji nie rusza.
     * @param {string} expr @param {string} v @param {string} to @returns {string} */
    function swapVar(expr, v, to) {
        return expr.replace(new RegExp(WHOLE + '|[a-z]', 'gi'), function (t) { return t === v ? to : t; });
    }

    var API = {
        swapVar: swapVar,
        list: LIST, byId: BY_ID, names: NAMES,
        /** alternatywa wszystkich nazw do RegExp, najdłuższe najpierw */
        alt: ALT,
        id: id, show: show, joinSpaced: joinSpaced, piText: piText, endNum: endNum, matrixCells: matrixCells, mixedCommas: mixedCommas, unitSlash: unitSlash,
    };
    if (typeof window !== 'undefined') /** @type {any} */ (window).MATM0_FNS = API;
    if (typeof self !== 'undefined') /** @type {any} */ (self).MATM0_FNS = API;
    if (typeof module !== 'undefined' && module.exports) module.exports = API;
})();
