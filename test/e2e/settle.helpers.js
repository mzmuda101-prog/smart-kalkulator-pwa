// [PL] Czekanie na SKUTEK zamiast stałej pauzy: ekran „uspokojony” = układ i zapis w polu nie zmieniają się
// przez kilka klatek z rzędu i nie biegnie żadna animacja skończona (nieskończone, np. miganie kreski, pomijamy).
// Stała pauza (waitForTimeout) na wolnym CI bywa za krótka (test pada), a na szybkim komputerze za długa.
// [EN] Wait for the effect instead of a fixed sleep: layout + field state unchanged for N frames, no finite animation running.

/**
 * @param {import('playwright/test').Page} page
 * @param {{frames?: number, timeout?: number}} [opts]
 */
async function settle(page, opts = {}) {
  const frames = opts.frames || 4;
  const timeout = opts.timeout || 10000;
  await page.evaluate(({ frames, timeout }) => new Promise((resolve, reject) => {
    const q = (s) => document.querySelector(s);
    const rect = (el) => { if (!el) return '-'; const b = el.getBoundingClientRect(); return [b.left, b.top, b.width, b.height].map((n) => Math.round(n * 10)).join(','); };
    const sig = () => {
      const ex = q('#calcExpr'), f = q('#calcFormula'), res = q('#calcResult');
      return [
        '.calc-display', '#calcGrid', '#calcFormula', '.calc-formula-ink', '#calcResult', '#calcLiveHint', '#calcStart', '.calc-caret', '.calc-loupe',
      ].map((s) => rect(q(s))).join('|')
        + '#' + (ex ? ex.value + ex.selectionStart + ex.selectionEnd + (document.activeElement === ex) : '')
        + '#' + (f ? f.innerHTML.length + f.className : '') + '#' + (q('.calc-display') ? q('.calc-display').className : '')
        + '#' + (res ? res.textContent + getComputedStyle(res).fontSize : '')
        + '#' + Math.round(window.scrollY) + ',' + Math.round(window.scrollX); // przewijanie (smooth scrollIntoView) też jest ruchem
    };
    const running = (a) => a.playState === 'running' && a.effect && a.effect.getComputedTiming().iterations !== Infinity;
    // <number-flow> (js/nf-engine.js) ma własną flagę _animating do zdarzenia animationsfinish; nowa zmiana w jego trakcie nie daje animationsstart
    const busy = () => document.getAnimations().some(running) || [...document.querySelectorAll('number-flow')].some((nf) => nf._animating);
    const t0 = performance.now();
    let last = null, still = 0;
    const tick = () => {
      if (performance.now() - t0 > timeout) { reject(new Error('settle: ekran nie uspokoił się w ' + timeout + ' ms')); return; }
      const s = sig();
      if (s === last && !busy()) still++; else { still = 0; last = s; }
      if (still >= frames) resolve(undefined); else requestAnimationFrame(tick);
    };
    requestAnimationFrame(() => requestAnimationFrame(tick));
  }), { frames, timeout });
}

/** [PL] Lupka otwiera się po przytrzymaniu — czekamy na jej otwarcie, nie na upływ czasu. */
async function waitLoupeOpen(page) {
  await page.waitForSelector('.calc-loupe.is-open');
  await settle(page);
}

/** [PL] Jeden element: czeka, aż jego prostokąt nie zmieni się przez kilka klatek (np. po obrocie ekranu). */
async function settleBox(page, selector, frames = 4) {
  await page.waitForFunction(({ selector, frames }) => {
    const el = document.querySelector(selector);
    if (!el) return false;
    const b = el.getBoundingClientRect();
    const key = [b.left, b.top, b.width, b.height].map((n) => Math.round(n * 10)).join(',');
    const st = window.__settleBox || (window.__settleBox = { key: null, n: 0 });
    if (st.key === key) st.n++; else { st.key = key; st.n = 0; }
    return st.n >= frames;
  }, { selector, frames }, { polling: 'raf' });
  await page.evaluate(() => { window.__settleBox = null; });
}

module.exports = { settle, waitLoupeOpen, settleBox };
