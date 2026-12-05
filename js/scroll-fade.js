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
        if (typeof ResizeObserver !== 'undefined') new ResizeObserver(() => sync(e)).observe(e);
    }
    function scan() {
        timer = 0;
        document.querySelectorAll('body *').forEach((n) => {
            const e = /** @type {HTMLElement} */ (n);
            if (bound.has(e)) { sync(e); return; }
            if (e.scrollWidth <= e.clientWidth + 2 || e.closest(OWN)) return; // szybki odsiew przed getComputedStyle
            const ox = getComputedStyle(e).overflowX;
            if (ox === 'auto' || ox === 'scroll') bind(e);
        });
    }
    let timer = 0;
    // po zmianach DOM i rozmiaru okna — zbiorczo, w wolnej chwili (pisanie w kalkulatorze nie zwalnia)
    const later = () => { if (!timer) timer = window.setTimeout(scan, 250); };
    const start = () => {
        scan();
        new MutationObserver(later).observe(document.body, { childList: true, subtree: true });
        window.addEventListener('resize', later, { passive: true });
    };
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
    /** @type {any} */ (window).MATM0_SCROLL_FADE = { scan, sync };
})();
