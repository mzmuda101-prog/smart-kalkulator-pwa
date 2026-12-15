// @ts-check
(function () {
    'use strict';
    // Mgła na krawędziach WSZĘDZIE, gdzie coś przewija się w bok (Mateusz 2026-12-06: „to powinno być zawsze”).
    // Sam znajduje elementy z overflow-x auto/scroll, które naprawdę się nie mieszczą, i przełącza can-scroll-start/-end
    // (mgła tylko po stronie, w którą jest co przewinąć). Miejsca z własną mgłą (pasek zakładek, wzory i tabelki kroków)
    // mają już te klasy — moduł ich nie dubluje. Wyłączenie dla elementu: data-no-fade.
    if (typeof document === 'undefined') return;

    const OWN = '.tab-nav, .steps-chunk, .steps-horner-wrap, [data-no-fade], input, textarea, select, [contenteditable]';
    /** @type {WeakSet<Element>} */ const bound = new WeakSet();

    /** @param {HTMLElement} e */
    function sync(e) {
        const max = e.scrollWidth - e.clientWidth, sl = Math.abs(e.scrollLeft);
        e.classList.toggle('can-scroll-start', max > 2 && sl > 2);
        e.classList.toggle('can-scroll-end', max > 2 && max - sl > 2);
    }
    /** @param {HTMLElement} e */
    function bind(e) {
        e.classList.add('h-fade');
        sync(e);
        if (bound.has(e)) return;
        bound.add(e);
        e.addEventListener('scroll', () => sync(e), { passive: true });
        // [EN] zwykłe kółko myszy (pion) przewija pasek w bok; na końcu paska przewija się dalej strona (Mateusz 2026-12-15)
        e.addEventListener('wheel', (ev) => {
            if (ev.ctrlKey || Math.abs(ev.deltaY) <= Math.abs(ev.deltaX) || e.scrollHeight > e.clientHeight + 2) return;
            const max = e.scrollWidth - e.clientWidth;
            const next = Math.max(0, Math.min(max, e.scrollLeft + ev.deltaY * (ev.deltaMode === 1 ? 16 : 1)));
            if (max <= 2 || next === e.scrollLeft) return;
            e.scrollLeft = next;
            ev.preventDefault();
        }, { passive: false });
        if (typeof ResizeObserver !== 'undefined') new ResizeObserver(() => sync(e)).observe(e);
    }
    /** @param {Element} n */
    function check(n) {
        const e = /** @type {HTMLElement} */ (n);
        // [EN] treść pominięta przez przeglądarkę (zaparkowana szuflada z content-visibility: hidden, display: none): odczyt
        //      scrollWidth kazałby ją ułożyć (ściąga ~2900 elementów = 80 ms na słabym telefonie, pomiar scripts/perf 2026-12-11),
        //      a mgły i tak nie widać; po pokazaniu zmiana klasy/hidden przegląda to miejsce od nowa
        if (e.checkVisibility && !e.checkVisibility()) return;
        if (bound.has(e)) { sync(e); return; }
        if (e.scrollWidth <= e.clientWidth + 2 || e.closest(OWN)) return; // szybki odsiew przed getComputedStyle
        const ox = getComputedStyle(e).overflowX;
        if (ox === 'auto' || ox === 'scroll') bind(e);
    }
    /** @type {Set<Element>} */ const dirty = new Set();
    let whole = true;
    // [EN] Cała strona tylko na starcie i po zmianie okna; po zmianach DOM — samo zmienione miejsce, jego przodkowie (treść urosła
    //      w istniejącym pojemniku) i nowe poddrzewo. Pełny przegląd tysięcy elementów co 250 ms dławił pisanie na słabych telefonach.
    function scan() {
        timer = 0;
        const roots = whole ? [document.body] : Array.from(dirty);
        whole = false;
        dirty.clear();
        /** @type {Set<Element>} */ const seen = new Set();
        const visit = (/** @type {Element} */ e) => { if (!seen.has(e)) { seen.add(e); check(e); } };
        for (const r of roots) {
            if (!r.isConnected) continue;
            for (let a = r.parentElement; a && a !== document.body && a !== document.documentElement; a = a.parentElement) visit(a);
            if (r !== document.body) visit(r);
            r.querySelectorAll('*').forEach(visit);
        }
    }
    let timer = 0;
    // po zmianach DOM i rozmiaru okna — zbiorczo, w wolnej chwili (pisanie w kalkulatorze nie zwalnia)
    const later = (/** @type {MutationRecord[] | null} */ recs) => {
        if (!recs) whole = true;
        else for (const m of recs) { const t = m.target.nodeType === 1 ? /** @type {Element} */ (m.target) : m.target.parentElement; if (t) dirty.add(t); }
        if (!timer) timer = window.setTimeout(scan, 250);
    };
    const start = () => {
        scan();
        // [EN] class/hidden: odsłonięta sekcja (zakładka, panel) ma w środku pojemnik, który dopiero teraz się nie mieści
        new MutationObserver(later).observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['class', 'hidden'] });
        window.addEventListener('resize', () => later(null), { passive: true });
    };
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
    /** @type {any} */ (window).MATM0_SCROLL_FADE = { scan, sync };
})();
