// @ts-check
/* ============================================================
 * FormulaFlow (2026-12-08, wydanie 2 animacji): rysunek wzoru (MathLive) zmienia się płynnie jak w Photomacie.
 * Przed nowym rysunkiem zapamiętujemy położenie kawałków, po nim te, które zostały, dojeżdżają ze starego miejsca
 * (FLIP), a kreski i rysunki rozciągają się od starego rozmiaru — daszek √ „goni” wpisywane cyfry. Cyfry pojawiają
 * się od razu (pisanie bez opóźnienia), nowe kawałki lekko wchodzą.
 * Kawałek rozpoznajemy po tym, CO RYSUJE, nie po nazwie: znak (tekst), malowana ramka (tło/obramowanie elementu albo
 * jego ::before/::after — kreski √, ułamka, nad/pod) albo <svg>. Każdy nowy zapis MathLive dostaje animację sam.
 * Klucz kawałka: pozycja w zapisie (data-at) przeniesiona przez zmianę pola + rodzaj + kolejny numer.
 * ============================================================ */
(function (root) {
    'use strict';
    var EASE = 'cubic-bezier(0.22, 1, 0.36, 1)'; // [EN] jak bębny (--nf-ease)
    var MS = 260;
    var REDUCED = typeof matchMedia === 'function' ? matchMedia('(prefers-reduced-motion: reduce)') : null;
    var SIDES = ['Top', 'Right', 'Bottom', 'Left'];

    function ownText(/** @type {Element} */ el) {
        var t = '';
        for (var n = el.firstChild; n; n = n.nextSibling) if (n.nodeType === 3) t += /** @type {Text} */ (n).data;
        return t.replace(/\u200b/g, '').trim();
    }
    /** Czy element (albo jego ::before/::after) maluje coś: widoczne tło lub obramowanie. @param {Element} el */
    function paints(el) {
        var pes = [null, '::before', '::after'];
        for (var i = 0; i < pes.length; i++) {
            var cs = getComputedStyle(el, pes[i]);
            if (pes[i] && (cs.content === 'none' || cs.content === 'normal')) continue;
            var bg = cs.backgroundColor;
            if (bg && bg !== 'transparent' && !/^rgba\(.*,\s*0\)$/.test(bg)) return true; // [EN] tylko kanał alfa = 0 (rgb(0, 0, 0) to czerń)
            for (var k = 0; k < SIDES.length; k++) {
                if (parseFloat(cs.getPropertyValue('border-' + SIDES[k].toLowerCase() + '-width')) > 0 &&
                    cs.getPropertyValue('border-' + SIDES[k].toLowerCase() + '-style') !== 'none') return true;
            }
        }
        return false;
    }
    /** Kawałki rysunku, które nie zawierają się w sobie (inaczej przesunięcia by się dodawały). @param {Element} ink */
    function pieces(ink) {
        /** @type {{el: HTMLElement, a: number|null, kind: string, ord: number}[]} */
        var out = [];
        /** @type {Record<string, number>} */
        var seen = {};
        function add(/** @type {Element} */ el, /** @type {string} */ kind) {
            var at = el.closest('[data-at]'), a = at ? +(at.getAttribute('data-at') || '').split('-')[0] : null;
            var k = a + '|' + kind;
            seen[k] = (seen[k] || 0) + 1;
            out.push({ el: /** @type {HTMLElement} */ (el), a: a, kind: kind, ord: seen[k] });
        }
        /** @type {Element[]} */
        var texts = [], leaves = [];
        (function walk(/** @type {Element} */ parent) {
            for (var c = parent.firstElementChild; c; c = c.nextElementSibling) {
                if (c.tagName.toLowerCase() === 'svg') { add(c, 's'); continue; }
                var txt = ownText(c);
                if (txt) {
                    var host = c.closest('[data-at]');
                    // [EN] liść zapisu (12 → 123): ten sam kawałek mimo innego tekstu; operator/nawias: tylko ten sam znak
                    add(c, host && (host.textContent || '').replace(/\u200b/g, '').trim() === txt ? 'tl' : 't:' + txt);
                    texts.push(c);
                    continue;
                }
                if (!c.firstElementChild) { leaves.push(c); continue; }
                // shortcut: malowany pojemnik z treścią (tło okienka □, \boxed) nie jedzie sam — tylko jego treść; dopisać, gdy taki zapis się pojawi
                walk(c);
            }
        })(ink);
        // [EN] najpierw same odczyty, potem zapisy — jeden przelicz stylu i układu zamiast jednego na każdy kawałek (słabe telefony)
        var inline = texts.filter(function (c) { return getComputedStyle(c).display === 'inline'; });
        leaves.forEach(function (c) {
            var r = c.getBoundingClientRect();
            if ((r.width > 0 || r.height > 0) && paints(c)) add(c, r.width >= r.height ? 'bh' : 'bv');
        });
        // [EN] transform nie działa na elementach inline — tekst MathLive jest inline
        inline.forEach(function (c) { /** @type {HTMLElement} */ (c).style.display = 'inline-block'; });
        return out;
    }

    /** Zapamiętuje obecny rysunek przed podmianą. @param {Element|null} ink @param {string} raw */
    function snapshot(ink, raw) {
        if (!ink || (REDUCED && REDUCED.matches) || !ink.firstElementChild) return null;
        var ps = pieces(ink);
        if (!ps.length) return null;
        return { raw: String(raw || ''), items: ps.map(function (p) { return { a: p.a, kind: p.kind, ord: p.ord, r: p.el.getBoundingClientRect() }; }) };
    }

    var _settleTimer = 0;
    /**
     * Po podmianie rysunku: zostające kawałki dojeżdżają, kreski się rozciągają, nowe wchodzą.
     * @param {ReturnType<typeof snapshot>} snap @param {HTMLElement} ink @param {string} raw @param {{ scale?: number, onSettle?: () => void }} [opts]
     */
    function play(snap, ink, raw, opts) {
        if (!snap || !ink || (REDUCED && REDUCED.matches) || typeof ink.animate !== 'function') return;
        opts = opts || {};
        var a0 = snap.raw, a1 = String(raw || ''), n = Math.min(a0.length, a1.length), pre = 0, suf = 0;
        while (pre < n && a0.charAt(pre) === a1.charAt(pre)) pre++;
        while (suf < n - pre && a0.charAt(a0.length - 1 - suf) === a1.charAt(a1.length - 1 - suf)) suf++;
        var cut = a0.length - suf, shift = a1.length - a0.length;
        /** @type {Record<string, {kind: string, r: DOMRect, used?: boolean}>} */
        var old = {};
        /** @type {{kind: string, r: DOMRect, used?: boolean}[]} */
        var pool = [];
        snap.items.forEach(function (it) {
            var a = it.a, o = { kind: it.kind, r: it.r };
            pool.push(o);
            if (a !== null) a = a < pre ? a : (a >= cut ? a + shift : null);
            else a = -1;
            if (a === null) return; // [EN] kawałek z wyciętego/zmienionego miejsca — tylko zapas niżej
            old[(a < 0 ? 'null' : a) + '|' + it.kind + '|' + it.ord] = o;
        });
        var s = opts.scale || 1, moved = 0, ps = pieces(ink);
        var hit = ps.map(function (p) { var o = old[p.a + '|' + p.kind + '|' + p.ord]; if (o) o.used = true; return o; });
        /** Zapas: ten sam znak/kreska bez pary po pozycji (nawias wokół ułamka zmienił grupę) — najbliższy wolny. @param {{el: HTMLElement, kind: string}} p */
        function nearest(p) {
            if (p.kind === 'tl') return null; // [EN] liść (cyfry, litery) bez pary to naprawdę nowy wpis — wchodzi
            var r = p.el.getBoundingClientRect(), best = null, bd = Infinity;
            pool.forEach(function (o) {
                if (o.used || o.kind !== p.kind) return;
                var d = Math.abs(o.r.left - r.left) + Math.abs(o.r.top - r.top);
                if (d < bd) { bd = d; best = o; }
            });
            if (best) best.used = true;
            return best;
        }
        // [EN] najpierw wszystkie odczyty, potem animacje: animate() unieważnia styl, więc odczyt po nim liczył styl od nowa
        //      dla każdego kawałka (pomiar scripts/perf 2026-12-11). Kawałki się nie zawierają, więc prostokąty są te same.
        var plan = ps.map(function (p, i) {
            var m = hit[i] || nearest(p);
            return { p: p, o: m && m.r, r: m ? p.el.getBoundingClientRect() : null };
        });
        // [EN] punkt zaczepienia (lewy dół) stoi w CSS (.calc-formula-ink *), nie w klatkach — w klatkach same transform/opacity
        plan.forEach(function (x) {
            var p = x.p, o = x.o, el = p.el, box = p.kind === 'bh' || p.kind === 'bv' || p.kind === 's';
            if (!o) {
                // [EN] nowy kawałek: lekkie wejście; nowa kreska rośnie od początku (pozioma od lewej, pionowa od dołu)
                var grow = p.kind === 'bh' ? 'scaleX(0.3)' : p.kind === 'bv' ? 'scaleY(0.3)' : 'translateY(0.12em)';
                el.animate([{ opacity: 0, transform: grow }, { opacity: 1, transform: 'none' }],
                    { duration: box ? MS : 140, easing: EASE });
                return;
            }
            var r = /** @type {DOMRect} */ (x.r), dx = (o.left - r.left) / s, dy = (o.top - r.top) / s;
            // [EN] ramki i rysunki rozciągają się od starego rozmiaru (daszek √ goni cyfry); znaki tylko jadą — bez rozmytych liter
            var sx = box && r.width > 0.5 ? o.width / r.width : 1;
            var sy = box && r.height > 0.5 ? o.height / r.height : 1;
            if (Math.abs(dx) < 0.3 && Math.abs(dy) < 0.3 && Math.abs(sx - 1) < 0.01 && Math.abs(sy - 1) < 0.01) return;
            moved++;
            el.animate([
                { transform: 'translate(' + dx + 'px,' + dy + 'px) scale(' + sx + ',' + sy + ')' },
                { transform: 'none' }
            ], { duration: MS, easing: EASE });
        });
        // [EN] po dojechaniu: kursor i podpowiedź liczone jeszcze raz na spoczętym rysunku
        if (moved && opts.onSettle) {
            clearTimeout(_settleTimer);
            _settleTimer = setTimeout(opts.onSettle, MS + 30);
        }
    }

    var api = { snapshot: snapshot, play: play };
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
    if (root) /** @type {any} */ (root).MATM0_FORMULA_FLOW = api;
})(typeof window !== 'undefined' ? window : null);
