// [PL] Wykrywacz „teleportów” (2026-12-08, plan animacje-ciaglosc-w1): co klatkę patrzy na wybrane elementy
//      i notuje zmianę tekstu, pojawienie się albo skok pozycji (> 3 px), gdy w tej klatce nic w ich
//      poddrzewie ani wyżej nie animuje się. Znikanie wolno (wyjście może być natychmiastowe).
'use strict';

function detectorSource(hosts) {
    const tp = (window.__tp = { events: [], label: '' });
    const prev = new Map();
    let scrolled = 0;
    addEventListener('scroll', () => { scrolled = 2; }, true);
    // <number-flow> ma zamknięty shadow DOM — jego animacji nie widać w getAnimations(), tylko w zdarzeniach
    const nfBusy = new Set();
    document.addEventListener('animationsstart', (e) => nfBusy.add(e.target), true);
    document.addEventListener('animationsfinish', (e) => nfBusy.delete(e.target), true);
    function tick() {
        const anim = new Set(nfBusy);
        for (const a of document.getAnimations()) {
            if (a.playState !== 'running') continue;
            // cel w shadow DOM (<number-flow>) liczy się jako animacja jego hosta
            for (let t = a.effect && a.effect.target; t; t = t.getRootNode().host) anim.add(t);
        }
        const moving = (el) => {
            for (let e = el; e; e = e.parentElement) if (anim.has(e)) return true;
            for (const t of anim) if (el.contains(t)) return true;
            return false;
        };
        for (const sel of hosts) {
            const el = document.querySelector(sel);
            if (!el) { prev.delete(sel); continue; }
            const r = el.getBoundingClientRect();
            const vis = r.width > 0 && r.height > 0 && el.checkVisibility({ opacityProperty: true, visibilityProperty: true });
            const cur = { el, x: r.left, y: r.top, vis, txt: (el.textContent || '').replace(/\s+/g, ' ').trim() };
            const p = prev.get(sel);
            prev.set(sel, cur);
            if (!p || p.el !== el) continue;
            let kind = '';
            if (!p.vis && vis) kind = 'appear';
            else if (p.vis && vis && cur.txt !== p.txt) kind = 'text';
            else if (p.vis && vis && !scrolled && (Math.abs(cur.x - p.x) > 3 || Math.abs(cur.y - p.y) > 3)) kind = 'jump';
            if (kind && !moving(el)) tp.events.push({ kind, sel, label: tp.label, from: p.txt.slice(0, 40), to: cur.txt.slice(0, 40) });
        }
        if (scrolled) scrolled--;
        requestAnimationFrame(tick);
    }
    requestAnimationFrame(tick);
}

async function installDetector(page, hosts) {
    await page.evaluate(detectorSource, hosts);
}
async function setLabel(page, label) {
    await page.evaluate((l) => { window.__tp.label = l; }, label);
}
async function readEvents(page) {
    return page.evaluate(() => window.__tp.events.slice());
}

module.exports = { installDetector, setLabel, readEvents };
