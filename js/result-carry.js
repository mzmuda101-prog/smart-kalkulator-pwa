// @ts-check
/* ============================================================
   [EN] Pełna wartość pod wynikiem, który „=” wpisało do pola (0,1÷3 → w polu 0,033333, pod spodem 0,03333333333333333).
   Zapis (Carry) jest ważny tylko dla dokładnie tego tekstu pola (field), a każda edycja przechodzi przez move():
   liczba nietknięta → zapis idzie z nią; zmieniona cyfra albo doklejona cyfra → null i liczy się to, co widać.
   ============================================================ */
(function () {
    'use strict';
    /** @typedef {{ field: string, src: string, at: number, len: number, digits: string }} Carry
     *  field — tekst pola, src — pole tuż po „=”, at/len — miejsce liczby (bez znaku), digits — pełna liczba (przecinek) */
    var GAP = '[ \\u00a0\\u202f]';

    /** @param {string} token */
    function _num(token) { return Number(token.replace(/[ \u00a0\u202f]/g, '').replace(',', '.')); }
    /** Czy digits po zaokrągleniu do tylu miejsc, ile widać, to dokładnie widoczna liczba. @param {string} token @param {string} digits */
    function _rounds(token, digits) {
        var places = (token.split(',')[1] || '').length, full = _num(digits);
        return Math.abs(_num(token) - full) <= 0.5 * Math.pow(10, -places) + Math.abs(full) * 1e-14;
    }
    /** @param {string} field @param {number} at @param {number} len */
    function _standsAlone(field, at, len) { // [EN] obok nie ma cyfry ani przecinka — inaczej to już inna liczba
        return !/[\d.,]\s*$/.test(field.slice(0, at)) && !/^(?:[.,]|\s*\d)/.test(field.slice(at + len));
    }

    /** Zapis dla wyniku wpisanego do pola; null, gdy w polu widać całą wartość albo nie jest to jedna liczba.
     *  @param {string|null} field @param {number|null} value @returns {Carry|null} */
    function make(field, value) {
        if (!field || typeof value !== 'number' || !isFinite(value)) return null;
        var all = field.match(new RegExp('\\d(?:' + GAP + '?\\d)*(?:,\\d+)?', 'g'));
        if (!all || all.length !== 1) return null;
        var token = all[0], at = field.indexOf(token), abs = Math.abs(value);
        // [EN] tylko „liczba” albo „liczba jednostka” z tym samym znakiem; „0” (szum 1e-17) i różnica rzędu szumu float zostają, jak widać
        if (!/^[-−]?$/.test(field.slice(0, at)) || (at === 1) !== (value < 0)) return null;
        var diff = Math.abs(_num(token) - abs); // [EN] zaokrąglenie do 6 miejsc bywa rzędu 1e-7 także przy dużych liczbach (666 666,666667)
        if (!_num(token) || (diff < 5e-8 && diff <= abs * 1e-12)) return null;
        var digits = abs.toFixed(22); // [EN] bez „e-7”
        digits = (abs < 1e-3 ? digits : String(abs)).replace(/0+$/, '').replace('.', ',');
        return _rounds(token, digits) ? { field: field, src: field, at: at, len: token.length, digits: digits } : null;
    }

    /** Zapis po edycji pola (caret = kursor po niej). @param {Carry|null} c @param {string} next @param {number|null} caret @returns {Carry|null} */
    function move(c, next, caret) {
        if (!c || next === c.field) return c;
        var old = c.field, token = old.substr(c.at, c.len), at = -1;
        var end = caret == null ? -1 : old.length - (next.length - caret);
        if (caret != null && end >= 0 && old.slice(end) === next.slice(caret)) { // [EN] kursor mówi, które z takich samych cyfr zmieniono
            var from = 0, max = Math.min(end, caret);
            while (from < max && old.charAt(from) === next.charAt(from)) from++;
            if (from >= c.at + c.len) at = c.at;
            else if (end <= c.at) at = c.at + caret - end;
        }
        var i;
        if (at < 0) { i = next.indexOf(old); if (i >= 0 && i === next.lastIndexOf(old)) at = i + c.at; } // [EN] pole objęte nawiasem, ułamkiem, √
        if (at < 0 && old.indexOf(token) === old.lastIndexOf(token)) { // [EN] szablon objął tylko część działania
            i = next.indexOf(token); if (i >= 0 && i === next.lastIndexOf(token)) at = i;
        }
        return at >= 0 && next.substr(at, c.len) === token && _standsAlone(next, at, c.len)
            ? { field: next, src: c.src, at: at, len: c.len, digits: c.digits } : null;
    }

    /** Działanie z pełną wartością — tylko dla dokładnie tego pola. @param {Carry|null} c @param {string} field */
    function apply(c, field) {
        return c && c.field === field ? field.slice(0, c.at) + c.digits + field.slice(c.at + c.len) : field;
    }

    /** Zapis z pamięci (historia, sesja): przechodzi tylko taki, który pasuje do liczby w tym polu. @param {any} c @param {string} field @returns {Carry|null} */
    function load(c, field) {
        if (!c || typeof c.digits !== 'string' || !/^\d+(?:,\d+)?$/.test(c.digits) || !(c.at >= 0) || !(c.len > 0)) return null;
        var token = field.substr(c.at, c.len);
        return new RegExp('^\\d(?:' + GAP + '?\\d)*(?:,\\d+)?$').test(token) && _standsAlone(field, c.at, c.len) && _rounds(token, c.digits)
            ? { field: field, src: typeof c.src === 'string' ? c.src : '', at: c.at, len: c.len, digits: c.digits } : null;
    }

    var API = { make: make, move: move, apply: apply, load: load };
    if (typeof window !== 'undefined') /** @type {any} */ (window).MATM0_CARRY = API;
    if (typeof module !== 'undefined' && module.exports) module.exports = API;
})();
