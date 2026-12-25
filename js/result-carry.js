// @ts-check
/* ============================================================
   [EN] Pełna wartość pod wynikiem, który „=” wpisało do pola (0,1÷3 → w polu 0,033333, pod spodem 0,03333333333333333).
   Zapis (Carry) jest ważny tylko dla dokładnie tego tekstu pola (field), a każda edycja przechodzi przez move() albo place():
   liczba nietknięta → zapis idzie z nią; zmieniona albo doklejona cyfra, inna jednostka → null i liczy się to, co widać.
   Tą samą drogą (trace) idzie niepewny odczyt ze skanera, czyli znaczek „?” przy wyniku.
   ============================================================ */
(function () {
    'use strict';
    /** @typedef {{ field: string, src: string, at: number, len: number, digits: string, ratio?: string|null }} Carry
     *  field — tekst pola, src — pole tuż po „=”, at/len — miejsce liczby (bez znaku), digits — pełna liczba (przecinek; minus tylko, gdy w polu widać 0),
     *  ratio — ta sama liczba dokładnie, bez znaku („1÷30”); bez niego digits to przybliżenie na 15 cyfrach */
    var GAP = '[ \\u00a0\\u202f]';

    /** @param {string} token */
    function _num(token) { return Number(token.replace(/[ \u00a0\u202f]/g, '').replace(',', '.')); }
    /** Czy digits po zaokrągleniu do tylu miejsc, ile widać, to dokładnie widoczna liczba. @param {string} token @param {string} digits */
    function _rounds(token, digits) {
        var places = (token.split(',')[1] || '').length, full = _num(digits);
        return Math.abs(_num(token) - full) <= 0.5 * Math.pow(10, -places) + Math.abs(full) * 1e-14;
    }
    /** @param {string} field @param {number} at @param {number} len */
    function _standsAlone(field, at, len) { // [EN] obok cyfry na brzegu nie ma cyfry ani przecinka — inaczej to już inna liczba
        return !(/\d/.test(field.charAt(at)) && /[\d.,]\s*$/.test(field.slice(0, at))) && !(/\d/.test(field.charAt(at + len - 1)) && /^(?:[.,]|\s*\d)/.test(field.slice(at + len)));
    }

    /** Liczba dodatnia bez „e-7”. @param {number} x */
    function _plain(x) {
        var m = /^(\d)(?:\.(\d+))?e-(\d+)$/.exec(String(x));
        return (m ? '0.' + '0'.repeat(+m[3] - 1) + m[1] + (m[2] || '') : String(x)).replace('.', ',');
    }
    /** @param {string} text */
    function _flat(text) { return text.replace(/[ \u00a0\u202f]/g, '').replace(/−/g, '-').replace(/\./g, ','); }

    /** Zapis dla wyniku wpisanego do pola; null, gdy w polu widać całą wartość albo nie jest to jedna liczba.
     *  @param {string|null} field @param {number|null} value @param {string|null} [ratio] @param {boolean} [exact] false: wynik przybliżony, nawet gdy widać wszystkie cyfry
     *  @returns {Carry|null} */
    function make(field, value, ratio, exact) {
        if (!field || typeof value !== 'number' || !(Math.abs(value) < 1e21)) return null;
        var all = field.match(new RegExp('\\d(?:' + GAP + '?\\d)*(?:,\\d+)?', 'g'));
        if (!all || all.length !== 1) return null;
        var token = all[0], at = field.indexOf(token), abs = Math.abs(value), digits = _plain(abs);
        // [EN] tylko „liczba” albo „liczba jednostka” z tym samym znakiem (ujemna widoczna jako 0 minusa nie ma);
        //      bez ułamka „0” (szum 1e-17) i różnica rzędu szumu float zostają, jak widać
        var hidden = value < 0 && at === 0 && !_num(token);
        if (!/^[-−]?$/.test(field.slice(0, at)) || (!hidden && (at === 1) !== (value < 0))) return null;
        var diff = Math.abs(_num(token) - abs); // [EN] zaokrąglenie do 6 miejsc bywa rzędu 1e-7 także przy dużych liczbach (666 666,666667)
        if (!ratio && (!_num(token) || (exact !== false && diff < 5e-8 && diff <= abs * 1e-12))) return null;
        return _rounds(token, digits) ? { field: field, src: field, at: at, len: token.length, digits: (hidden ? '-' : '') + digits, ratio: ratio || null } : null;
    }

    /** Czy za liczbą stoi dalej jednostka wyniku („mm”, nie „cm”, „m” ani „mm²”). @param {Carry} c @param {string} rest */
    function _sameUnit(c, rest) {
        var unit = c.src.replace(/^[-−]/, '').slice(c.len).trim(), now = rest.trim();
        return !unit || (now.indexOf(unit) === 0 && !/^[\p{L}\d²³^]/u.test(now.slice(unit.length)));
    }

    /** Zapis dla nowego tekstu pola, w którym wynik stoi od miejsca at; null, gdy tam nie stoi albo to już inna liczba.
     *  @param {Carry|null} c @param {string} next @param {number} at @returns {Carry|null} */
    function place(c, next, at) {
        if (!c || at < 0 || next.substr(at, c.len) !== c.field.substr(c.at, c.len)) return null;
        return _standsAlone(next, at, c.len) && _sameUnit(c, next.slice(at + c.len))
            ? { field: next, src: c.src, at: at, len: c.len, digits: c.digits, ratio: c.ratio } : null;
    }
    /** Edycja w jednym miejscu: znaki od from do end zastąpiono nowymi; null, gdy kursor do niej nie pasuje. @param {string} old @param {string} next @param {number} caret */
    function _diff(old, next, caret) {
        var end = old.length - (next.length - caret), from = 0, max = Math.min(end, caret);
        if (end < 0 || old.slice(end) !== next.slice(caret)) return null;
        while (from < max && old.charAt(from) === next.charAt(from)) from++;
        return { from: from, end: end };
    }
    /** Zapis po wpisaniu, wklejeniu albo skasowaniu czegoś w jednym miejscu; caret = kursor po edycji, mówi, które z takich samych cyfr zmieniono.
     *  @param {Carry|null} c @param {string} next @param {number|null} caret @returns {Carry|null} */
    function move(c, next, caret) {
        if (!c || next === c.field) return c;
        var e = caret == null ? null : _diff(c.field, next, caret);
        return e && place(c, next, e.from >= c.at + c.len ? c.at : e.end <= c.at ? c.at + next.length - c.field.length : -1);
    }
    /** Zapis po klawiszu z szablonem albo mądrym ⌫ (edit: tekst pola → nowy tekst). To samo działanie na polu z innymi cyframi wyniku
     *  różni się tylko nimi, i to jest miejsce wyniku; gdy choć jednej nie widać w różnicy, wynik został zastąpiony.
     *  @param {Carry|null} c @param {(field: string) => string} edit @returns {Carry|null} */
    function follow(c, edit) {
        if (!c) return null;
        var end = c.at + c.len, other = c.field.slice(c.at, end).replace(/\d/g, function (d) { return d === '7' ? '8' : '7'; });
        var a = edit(c.field), b = edit(c.field.slice(0, c.at) + other + c.field.slice(end)), at = 0;
        while (at < a.length && a.charAt(at) === b.charAt(at)) at++;
        return b.substr(at, c.len) === other && a.slice(at + c.len) === b.slice(at + c.len) ? place(c, a, at) : null;
    }

    /** @typedef {{ field: string, at: number, len: number, text: string, scan: any }} Doubt
     *  niepewny odczyt w polu: text — jego znaki, at/len — miejsce, gdzie stoją albo stały (zmienione czekają na powrót), scan — powód ze skanera */
    /** Czy niepewne znaki stoją w polu nieruszone. @param {Doubt|null} d */
    function shown(d) { return !!d && d.field.substr(d.at, d.len) === d.text && _standsAlone(d.field, d.at, d.len); }
    /** Miejsca, w których text stoi w polu osobno. @param {string} field @param {string} text */
    function _spots(field, text) {
        var out = [];
        for (var i = field.indexOf(text); i >= 0; i = field.indexOf(text, i + 1)) if (_standsAlone(field, i, text.length)) out.push(i);
        return out;
    }
    /** Niepewny odczyt po dowolnej zmianie pola: edycja obok go przesuwa, edycja w środku zmienia jego miejsce, a znaki wpisane z powrotem oddają.
     *  @param {Doubt|null} d @param {string} next @param {number|null} caret kursor po edycji @returns {Doubt|null} */
    function trace(d, next, caret) {
        if (!d || !next) return null;
        var old = d.field, grow = next.length - old.length, at = d.at, stop = d.at + d.len;
        if (next === old) return d;
        var e = caret == null ? null : _diff(old, next, caret);
        if (!e) { // [EN] szablon albo podmiana, kursor niczego nie mówi: bierzemy każde miejsce, w którym ta zmiana mogła zajść
            var most = Math.min(old.length, next.length), head = 0, tail = 0;
            while (head < most && old.charAt(head) === next.charAt(head)) head++;
            while (tail < most && old.charAt(old.length - 1 - tail) === next.charAt(next.length - 1 - tail)) tail++;
            e = { from: Math.min(head, most - tail), end: old.length - Math.min(tail, most - head) };
        }
        var edge = d.len < d.text.length ? 1 : 0; // [EN] brakuje znaków: wpisane na brzegu do niego należą
        if (e.end + edge <= at) { at += grow; stop += grow; }
        else if (e.from < stop + edge) { at = Math.min(at, e.from); stop = Math.max(stop, e.end) + grow; }
        if (next.slice(at, stop) !== d.text) {
            var now = _spots(next, d.text), mine = now[_spots(old, d.text).indexOf(d.at)]; // [EN] z takich samych cyfr ta, która jest tą samą z kolei
            var inside = now.filter(function (i) { return i >= at && i + d.text.length <= stop; });
            if (inside.length) { at = inside.indexOf(mine) >= 0 ? mine : inside[0]; stop = at + d.text.length; }
        }
        return { field: next, at: at, len: stop - at, text: d.text, scan: d.scan };
    }

    /** Czy to wynik odjęty od siebie (0,714286 − 0,714286): zostaje, jak widać, bo ma wyjść 0. @param {Carry} c @param {string} field */
    function _cancels(c, field) {
        var n = _flat(c.src).replace(/^-/, ''), f = _flat(field);
        return !!n && (f === n + '-' + n || f === '-' + n + '+' + n);
    }
    /** @param {Carry} c @param {string} field @param {string} text liczba bez znaku */
    function _put(c, field, text) { return field.slice(0, c.at) + (c.digits.charAt(0) === '-' ? '(-' + text + ')' : text) + field.slice(c.at + c.len); }
    /** Działanie z pełną wartością (do notatki). @param {Carry|null} c @param {string} field */
    function apply(c, field) { return !c || c.field !== field || _cancels(c, field) ? field : _put(c, field, c.digits.replace('-', '')); }
    /** Działanie do policzenia: pełna wartość w tekście i jej opis dla silnika (literals). null = liczy się to, co widać.
     *  Zera na końcu odróżniają ją od takiej samej liczby wpisanej ręcznie. near — ostatnia z 15 cyfr większa o 1: o ile zmieni wynik, tyle waży błąd zapisu.
     *  @param {Carry|null} c @param {string} field @param {boolean} [near] */
    function open(c, field, near) {
        if (!c || c.field !== field || _cancels(c, field)) return null;
        var text = c.digits.replace('-', ''), x = _num(text);
        if (near) text = _plain(Number((x + Math.pow(10, Math.floor(Math.log10(x)) - 14)).toPrecision(15)));
        text += (text.indexOf(',') < 0 ? ',' : '') + '0'.repeat(Math.max(2, 17 - text.replace(/^[0,]+|,/g, '').length));
        return { text: _put(c, field, text), literals: [{ text: text, ratio: near ? null : c.ratio || null }] };
    }

    /** @param {number} v @param {number} places */
    function _round(v, places) {
        var p = Math.pow(10, -places);
        return (places >= 0 ? Number(v.toFixed(places)) : Math.round(v / p) * p) + 0; // [EN] + 0: bez „-0”, a NaN zostaje NaN
    }
    /** Wynik policzony na przybliżeniu. Błąd = o ile zmienia go ruszenie ostatniej z 15 cyfr (near); dalej niż on cyfry nic nie znaczą.
     *  Liczba o 3 miejsca krótsza, która mieści się w błędzie, to prawdziwy wynik (√2 = ^2 → 2); inaczej wynik zostaje przybliżony („≈”).
     *  @param {any} res @param {any} near */
    function settle(res, near) {
        if (res.big && near.big && res.bigStr === near.bigStr) return res;
        var v = res.big ? Number(Number(res.bigStr).toPrecision(15)) : res.value, w = near.big ? Number(near.bigStr) : near.value;
        if (typeof v !== 'number' || typeof w !== 'number' || near.unit !== res.unit) return res;
        var err = Math.max(Math.abs(w - v), v ? Math.pow(10, Math.floor(Math.log10(Math.abs(v))) - 14) : 0);
        var places = err ? Math.floor(-Math.log10(err)) : 9, shown = _round(v, Math.min(6, places - 3)), exact = Math.abs(shown - v) <= err;
        if (![v, w, err, shown].every(isFinite)) return Object.assign({}, res, { exact: false, ratio: null }); // [EN] ponad zakresem floata: zostaje liczba z silnika
        return Object.assign({}, res, { value: exact ? shown : v, exact: exact, ratio: null }, exact ? { exactText: null } : null, res.big ? { big: false, bigStr: null, text: null, exactText: null } : null);
    }
    /** Pełna wartość ze znakiem, gdy w polu stoi sam wynik. @param {Carry} c */
    function value(c) { return (c.at ? -1 : 1) * _num(c.digits); } // [EN] at i minus w digits się wykluczają (make)

    /** Zapis z pamięci (historia, sesja): przechodzi tylko taki, który pasuje do liczby w tym polu. @param {any} c @param {string} field @returns {Carry|null} */
    function load(c, field) {
        if (!c || typeof c.digits !== 'string' || !/^-?\d+(?:,\d+)?$/.test(c.digits) || !(c.at >= 0) || !(c.len > 0)) return null;
        var token = field.substr(c.at, c.len), q = /^(\d{1,99})÷(\d{1,99})$/.exec(c.ratio || ''), full = Math.abs(_num(c.digits));
        if (q && !(Math.abs(Number(q[1]) / Number(q[2]) - full) <= full * 1e-13)) q = null;
        return new RegExp('^\\d(?:' + GAP + '?\\d)*(?:,\\d+)?$').test(token) && _standsAlone(field, c.at, c.len) && _rounds(token, c.digits)
            ? { field: field, src: typeof c.src === 'string' ? c.src : '', at: c.at, len: c.len, digits: c.digits, ratio: q && q[0] } : null;
    }

    var API = { make: make, place: place, move: move, follow: follow, trace: trace, shown: shown, open: open, settle: settle, apply: apply, value: value, load: load };
    if (typeof window !== 'undefined') /** @type {any} */ (window).MATM0_CARRY = API;
    if (typeof module !== 'undefined' && module.exports) module.exports = API;
})();
