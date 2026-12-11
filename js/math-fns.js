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

    /** @typedef {{ id: string, names: string[], show: string, kind: 'trig'|'arc'|'hyp'|'log'|'exp', f: (x: number) => number }} MathFn */
    /** @type {MathFn[]} */
    var LIST = [
        { id: 'sin', names: ['sin'], show: 'sin', kind: 'trig', f: Math.sin },
        { id: 'cos', names: ['cos'], show: 'cos', kind: 'trig', f: Math.cos },
        { id: 'tan', names: ['tg', 'tan'], show: 'tg', kind: 'trig', f: Math.tan },
        { id: 'cot', names: ['ctg', 'cot', 'cotg'], show: 'ctg', kind: 'trig', f: function (x) { return 1 / Math.tan(x); } },
        { id: 'sec', names: ['sec'], show: 'sec', kind: 'trig', f: function (x) { return 1 / Math.cos(x); } },
        { id: 'csc', names: ['cosec', 'csc'], show: 'cosec', kind: 'trig', f: function (x) { return 1 / Math.sin(x); } },
        { id: 'asin', names: ['arcsin', 'asin'], show: 'arcsin', kind: 'arc', f: Math.asin },
        { id: 'acos', names: ['arccos', 'acos'], show: 'arccos', kind: 'arc', f: Math.acos },
        { id: 'atan', names: ['arctg', 'arctan', 'atan'], show: 'arctg', kind: 'arc', f: Math.atan },
        // [EN] arcctg ma wartości w (0, π), jak na wykładzie — nie atan(1/x)
        { id: 'acot', names: ['arcctg', 'arccot', 'arccotg', 'acot'], show: 'arcctg', kind: 'arc', f: function (x) { return Math.PI / 2 - Math.atan(x); } },
        { id: 'sinh', names: ['sinh'], show: 'sinh', kind: 'hyp', f: Math.sinh },
        { id: 'cosh', names: ['cosh'], show: 'cosh', kind: 'hyp', f: Math.cosh },
        { id: 'tanh', names: ['tgh', 'tanh'], show: 'tgh', kind: 'hyp', f: Math.tanh },
        { id: 'ln', names: ['ln'], show: 'ln', kind: 'log', f: Math.log },
        { id: 'log', names: ['log'], show: 'log', kind: 'log', f: Math.log10 },
        { id: 'exp', names: ['exp'], show: 'exp', kind: 'exp', f: Math.exp },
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
    var SPACED_RE = /\barc(?:us)?\s+(sin|cos|tg|ctg|tan|cot|cotg)(?![a-z])/gi;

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

    var API = {
        list: LIST, byId: BY_ID, names: NAMES,
        /** alternatywa wszystkich nazw do RegExp, najdłuższe najpierw */
        alt: ALT,
        id: id, show: show, joinSpaced: joinSpaced, piText: piText,
    };
    if (typeof window !== 'undefined') /** @type {any} */ (window).MATM0_FNS = API;
    if (typeof self !== 'undefined') /** @type {any} */ (self).MATM0_FNS = API;
    if (typeof module !== 'undefined' && module.exports) module.exports = API;
})();
