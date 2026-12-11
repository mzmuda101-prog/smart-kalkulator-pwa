// @ts-check
// Palec do pomiarów: stuknięcie, przytrzymanie, przeciągnięcie (przewijanie, szuflady, warianty klawiszy), szczypanie.
// Chromium: prawdziwy dotyk przez CDP (Input.dispatchTouchEvent) — przeglądarka przewija i szczypie jak telefon.
// WebKit: Playwright umie tylko stuknąć; resztę składamy z PointerEvent + TouchEvent w stronie (jak
// scripts/tester/drive.mjs). Handlery apki dostają te same zdarzenia, ale natywnego przewijania strony nie ma.

/** @typedef {{ x: number, y: number }} Pt */

/**
 * @param {import('playwright').Page} page
 * @param {import('playwright').CDPSession | null} cdp  sesja CDP w Chromium, null w WebKicie
 */
export function makeFinger(page, cdp) {
    const sleep = (/** @type {number} */ ms) => new Promise((r) => setTimeout(r, ms));
    const lerp = (/** @type {Pt} */ a, /** @type {Pt} */ b, /** @type {number} */ t) => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });

    /** Kolejne położenia palców: frames[i] = punkty wszystkich palców w kroku i. @param {Pt[][]} frames */
    async function cdpPath(frames, gap = 16, hold = 0) {
        if (!cdp) return;
        const pts = (/** @type {Pt[]} */ f) => f.map((p, i) => ({ x: p.x, y: p.y, id: i + 1 }));
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: pts(frames[0]) });
        if (hold) await sleep(hold);
        for (const f of frames.slice(1)) { await sleep(gap); await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: pts(f) }); }
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    }

    /** @param {Pt[][]} frames */
    const jsPath = (frames, gap = 16, hold = 0) => page.evaluate(async ([frames, gap, hold]) => {
        const first = frames[0][0];
        const target = document.elementFromPoint(first.x, first.y);
        if (!target) return;
        const d = /** @type {any} */ (document);
        const touches = (/** @type {{x:number,y:number}[]} */ f) => {
            try {
                return f.map((p, i) => new Touch({ identifier: 31 + i, target, clientX: p.x, clientY: p.y, pageX: p.x + scrollX, pageY: p.y + scrollY, screenX: p.x, screenY: p.y }));
            } catch (_) { // WebKit: tylko stare API
                return d.createTouchList(...f.map((p, i) => d.createTouch(window, target, 31 + i, p.x + scrollX, p.y + scrollY, p.x, p.y)));
            }
        };
        const fire = (/** @type {'start'|'move'|'end'} */ kind, /** @type {{x:number,y:number}[]} */ f) => {
            const end = kind === 'end';
            f.forEach((p, i) => target.dispatchEvent(new PointerEvent(kind === 'start' ? 'pointerdown' : end ? 'pointerup' : 'pointermove', {
                bubbles: true, cancelable: true, composed: true, pointerId: 31 + i, pointerType: 'touch', isPrimary: i === 0,
                clientX: p.x, clientY: p.y, button: 0, buttons: end ? 0 : 1,
            })));
            try {
                const l = touches(f);
                const none = Array.isArray(l) ? [] : d.createTouchList();
                target.dispatchEvent(new TouchEvent('touch' + kind, { bubbles: true, cancelable: true, composed: true, touches: end ? none : l, targetTouches: end ? none : l, changedTouches: l }));
            } catch (_) { /* brak TouchEvent — zostają same zdarzenia pointer */ }
        };
        fire('start', frames[0]);
        if (hold) await new Promise((r) => setTimeout(r, hold));
        for (const f of frames.slice(1)) { await new Promise((r) => setTimeout(r, gap)); fire('move', f); }
        fire('end', frames[frames.length - 1]);
    }, /** @type {[Pt[][], number, number]} */ ([frames, gap, hold]));

    const path = (/** @type {Pt[][]} */ frames, gap = 16, hold = 0) => (cdp ? cdpPath(frames, gap, hold) : jsPath(frames, gap, hold));
    const line = (/** @type {Pt} */ a, /** @type {Pt} */ b, /** @type {number} */ steps) => Array.from({ length: steps + 1 }, (_, i) => [lerp(a, b, i / steps)]);

    return {
        /** Prawdziwe stuknięcie (oba silniki). @param {Pt} p */
        tap: (p) => page.touchscreen.tap(p.x, p.y),
        /** Przytrzymanie w miejscu. @param {Pt} p */
        hold: (p, ms = 600) => path([[p], [p]], 16, ms),
        /** Przeciągnięcie; hold = postój przed ruchem (np. wariant klawisza). @param {Pt} a @param {Pt} b */
        drag: (a, b, { steps = 12, gap = 16, hold = 0 } = {}) => path(line(a, b, steps), gap, hold),
        /** Dwa palce w poziomie wokół c: odległość d0 → d1 (d1 > d0 = powiększenie). @param {Pt} c */
        pinch: (c, d0, d1, { steps = 12, gap = 16 } = {}) => path(Array.from({ length: steps + 1 }, (_, i) => {
            const h = (d0 + (d1 - d0) * i / steps) / 2;
            return [{ x: c.x - h, y: c.y }, { x: c.x + h, y: c.y }];
        }), gap, 0),
    };
}
