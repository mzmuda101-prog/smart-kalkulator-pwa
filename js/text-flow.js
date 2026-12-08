// @ts-check
/* ============================================================
 * TextFlow (2026-12-08, plan animacje-ciaglosc-w1): napis zmienia się jak NumberFlow, ale dla liter.
 * Wspólny początek i koniec zostają i dojeżdżają na nowe miejsce (FLIP), wycięty środek gaśnie w starym
 * miejscu (duch bez tekstu — textContent = dokładnie nowy napis), nowe litery wchodzą (CSS .tf-in).
 * Tylko początek/koniec, nie LCS: litery nie przelatują przez cały napis, ruch zostaje spokojny.
 * ============================================================ */
(function (root) {
    'use strict';
    var EASE = 'cubic-bezier(0.22, 1, 0.36, 1)'; // [EN] jak _NF_EASE / --nf-ease (bębny)
    var REDUCED = typeof matchMedia === 'function' ? matchMedia('(prefers-reduced-motion: reduce)') : null;

    /** Wspólny początek i koniec (koniec nie zachodzi na początek). @param {string} prev @param {string} next */
    function match(prev, next) {
        var a = String(prev), b = String(next), n = Math.min(a.length, b.length), pre = 0, suf = 0;
        while (pre < n && a.charAt(pre) === b.charAt(pre)) pre++;
        while (suf < n - pre && a.charAt(a.length - 1 - suf) === b.charAt(b.length - 1 - suf)) suf++;
        return { pre: pre, suf: suf };
    }

    /** Prostokąty kolejnych znaków textContent; null, gdy tekst nie jest rysowany zwykłymi węzłami (<number-flow>). @param {Element} el */
    function charRects(el) {
        if (el.querySelector('number-flow')) return null;
        var out = [], w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT), r = document.createRange(), n;
        while ((n = /** @type {Text|null} */ (w.nextNode()))) {
            for (var i = 0; i < n.data.length; i++) { r.setStart(n, i); r.setEnd(n, i + 1); out.push(r.getBoundingClientRect()); }
        }
        return out;
    }
    /** @param {Element} el */
    function contentBox(el) {
        var r = document.createRange();
        r.selectNodeContents(el);
        return r.getBoundingClientRect();
    }

    /** Domyślna budowa: litera = span (transform wymaga inline-block), odstępy jako tekst. */
    function defaultBuild(/** @type {Element} */ parent, /** @type {string} */ text, /** @type {(i: number) => boolean} */ keep) {
        for (var i = 0; i < text.length; i++) {
            var ch = text.charAt(i);
            if (/\s/.test(ch)) { parent.appendChild(document.createTextNode(ch)); continue; }
            var s = document.createElement('span');
            s.className = keep(i) ? 'tf-ch' : 'tf-ch tf-in';
            s.setAttribute('data-tf-i', String(i));
            s.textContent = ch;
            parent.appendChild(s);
        }
    }

    function ghost(/** @type {HTMLElement} */ el, /** @type {string} */ text, /** @type {DOMRect} */ at, /** @type {number} */ ms) {
        var g = document.createElement('span');
        g.className = 'tf-ghost';
        g.setAttribute('aria-hidden', 'true');
        g.setAttribute('data-ghost', text);
        el.appendChild(g);
        var host = /** @type {HTMLElement} */ (g.offsetParent || el), hr = host.getBoundingClientRect();
        g.style.left = (at.left - hr.left - host.clientLeft + host.scrollLeft) + 'px';
        g.style.top = (at.top - hr.top - host.clientTop + host.scrollTop) + 'px';
        // [EN] wyjście szybsze niż wejście; rozmycie 2px maskuje chwilę, gdy stary i nowy napis stoją na sobie
        var a = g.animate([{ opacity: 1 }, { opacity: 0, transform: 'translateY(-0.2em)', filter: 'blur(2px)' }],
            { duration: Math.round(ms * 0.55), easing: EASE, fill: 'forwards' });
        a.onfinish = a.oncancel = function () { g.remove(); };
    }

    /**
     * Podmienia napis elementu z animacją. Zwraca false, gdy napis się nie zmienił.
     * @param {HTMLElement} el
     * @param {string} next
     * @param {{ build?: (parent: Element, text: string, keep: (i: number) => boolean) => void, ms?: number, beforeMutate?: () => void }} [opts]
     */
    function swap(el, next, opts) {
        opts = opts || {};
        next = String(next);
        var prev = el.textContent || '';
        if (prev === next) return false;
        var animate = !(REDUCED && REDUCED.matches) && el.isConnected && typeof el.animate === 'function';
        var old = animate ? charRects(el) : null;
        var box = animate ? contentBox(el) : null;
        var m = old ? match(prev, next) : { pre: 0, suf: 0 };
        var keep = function (/** @type {number} */ i) { return i < m.pre || i >= next.length - m.suf; };
        if (opts.beforeMutate) opts.beforeMutate();
        el.textContent = '';
        /** @type {HTMLElement} */
        var target = el;
        // [EN] w kontenerze flex/grid litery byłyby osobnymi elementami z odstępem (gap) — jedno opakowanie
        if (!opts.build && /flex|grid/.test(getComputedStyle(el).display)) { target = document.createElement('span'); el.appendChild(target); }
        (opts.build || defaultBuild)(target, next, keep);
        var token = {};
        /** @type {any} */ (el)._tfToken = token;
        if (!animate) return true;
        var ms = opts.ms || 260, gone = prev.slice(m.pre, prev.length - m.suf), shift = prev.length - next.length;
        // [EN] mikrozadanie: po fit (który może zmienić font) a przed malowaniem — bez klatki w złym miejscu
        Promise.resolve().then(function () {
            if (/** @type {any} */ (el)._tfToken !== token) return;
            if (old) {
                var spans = el.querySelectorAll('[data-tf-i]');
                for (var k = 0; k < spans.length; k++) {
                    var i = +(spans[k].getAttribute('data-tf-i') || 0);
                    if (!keep(i)) continue;
                    var o = old[i < m.pre ? i : i + shift];
                    if (!o) continue;
                    var r = spans[k].getBoundingClientRect(), dx = o.left - r.left, dy = o.top - r.top;
                    if (Math.abs(dx) < 0.5 && Math.abs(dy) < 0.5) continue;
                    spans[k].animate([{ transform: 'translate(' + dx + 'px,' + dy + 'px)' }, { transform: 'none' }], { duration: ms, easing: EASE });
                }
            }
            var at = old ? old[m.pre] : box;
            if (gone.trim() && at && at.width + at.height > 0) ghost(el, gone, at, ms);
        });
        // [EN] domyślna budowa: po animacji z powrotem zwykły tekst (bez łamania wiersza między literami)
        if (!opts.build) setTimeout(function () { if (/** @type {any} */ (el)._tfToken === token) el.textContent = next; }, ms + 40);
        return true;
    }

    /**
     * Zapamiętuje obecny napis; zwrócona funkcja (wywołana po podmianie przez inny silnik, np. <number-flow>)
     * zostawia go w starym miejscu jako gasnącego ducha. @param {HTMLElement} el
     */
    function leave(el) {
        var prev = el.textContent || '', box = contentBox(el);
        var on = !(REDUCED && REDUCED.matches) && typeof el.animate === 'function' && !!prev.trim() && box.width > 0;
        return function (/** @type {number} */ ms) { if (on) Promise.resolve().then(function () { ghost(el, prev, box, ms || 260); }); };
    }

    var api = { match: match, swap: swap, leave: leave };
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
    if (root) /** @type {any} */ (root).MATM0_TEXTFLOW = api;
})(typeof window !== 'undefined' ? window : null);
