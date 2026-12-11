// @ts-nocheck — wstrzykiwane do strony przed apką (Playwright addInitScript), podmienia API przeglądarki
// Pomiar płynności: każda klatka (rAF), czas od dotyku do następnej klatki, wolne callbacki JS z etykietą,
// długie klatki (LoAF, tylko Chromium). Z window.__PERF_DETAIL także odczyty wymuszające układ z miejscem
// w kodzie, zmiany zmiennych CSS i spis animacji — to samo spowalnia stronę, więc tylko do szukania przyczyn.
(() => {
  const P = performance;
  const W = (window.__perf = { frames: [], slow: [], loaf: [], marks: [], inp: [], forced: [], vars: [], anims: {} });
  const raf0 = window.requestAnimationFrame.bind(window);
  const loop = () => { W.frames.push(P.now()); raf0(loop); };
  raf0(loop);
  W.mark = (name) => W.marks.push({ name, t: P.now() });

  // Wolne callbacki (≥ 3 ms): zdarzenia, rAF, timery, mikrozadania, obserwatory — z pierwszymi znakami funkcji
  const label = (fn) => ((fn && fn.name) || '?') + ' | ' + String(fn).slice(0, 110).replace(/\s+/g, ' ');
  const wrap = (kind, fn) => {
    if (typeof fn !== 'function') return fn;
    return function (...a) {
      const s = P.now();
      try { return fn.apply(this, a); } finally {
        const d = P.now() - s;
        if (d >= 3) W.slow.push({ kind, d: +d.toFixed(2), t: +s.toFixed(1), fn: label(fn) });
      }
    };
  };
  window.requestAnimationFrame = (fn) => raf0(wrap('raf', fn));
  const st0 = window.setTimeout;
  window.setTimeout = function (fn, ms, ...r) { return st0.call(window, typeof fn === 'function' ? wrap('timeout', fn) : fn, ms, ...r); };
  const qm0 = window.queueMicrotask;
  if (qm0) window.queueMicrotask = (fn) => qm0.call(window, wrap('microtask', fn));
  const map = new WeakMap();
  const add = EventTarget.prototype.addEventListener, rem = EventTarget.prototype.removeEventListener;
  const cap = (o) => (typeof o === 'boolean' ? o : !!(o && o.capture));
  EventTarget.prototype.addEventListener = function (type, fn, opts) {
    if (typeof fn !== 'function') return add.call(this, type, fn, opts);
    let m = map.get(fn); if (!m) { m = new Map(); map.set(fn, m); }
    const k = type + '|' + cap(opts);
    let w = m.get(k); if (!w) { w = wrap('ev:' + type, fn); m.set(k, w); }
    return add.call(this, type, w, opts);
  };
  EventTarget.prototype.removeEventListener = function (type, fn, opts) {
    const m = typeof fn === 'function' && map.get(fn);
    const w = m && m.get(type + '|' + cap(opts));
    return rem.call(this, type, w || fn, opts);
  };
  for (const name of ['ResizeObserver', 'MutationObserver', 'IntersectionObserver']) {
    const O = window[name]; if (!O) continue;
    window[name] = class extends O { constructor(cb, o) { super(wrap(name, cb), o); } };
  }

  // Od dotyku / klawisza do następnej klatki (jak INP): rAF, potem zadanie po malowaniu
  for (const type of ['pointerdown', 'keydown']) {
    add.call(window, type, (e) => {
      const t0 = e.timeStamp;
      raf0(() => { const mc = new MessageChannel(); mc.port1.onmessage = () => W.inp.push({ type, t: +t0.toFixed(1), d: +(P.now() - t0).toFixed(1) }); mc.port2.postMessage(0); });
    }, { capture: true, passive: true });
  }

  try {
    new PerformanceObserver((l) => {
      for (const e of l.getEntries()) W.loaf.push({ t: +e.startTime.toFixed(1), d: +e.duration.toFixed(1), block: +e.blockingDuration.toFixed(1) });
    }).observe({ type: 'long-animation-frame', buffered: true });
  } catch (_) { /* WebKit: brak LoAF */ }

  if (!window.__PERF_DETAIL) return;

  // Odczyty wymuszające układ (> 0,4 ms) z trzema najbliższymi miejscami w kodzie apki
  const where = () => (new Error().stack || '').split('\n')
    .filter((l) => /\.m?js/.test(l) && !/instrument\.js|bootstrap\.js/.test(l)).slice(0, 3)
    .map((l) => l.replace(/^\s*at\s+/, '').replace(/\(?https?:\/\/[^/]+\/([\w./-]+?)(\?[^:]*)?:(\d+):\d+\)?/, '$1:$3').trim()).join(' < ');
  const timeIt = (api, f) => function (...a) {
    const s = P.now(); const r = f.apply(this, a); const d = P.now() - s;
    if (d > 0.4) W.forced.push({ api, d: +d.toFixed(2), t: +s.toFixed(1), at: where() });
    return r;
  };
  for (const [proto, names] of [[Element.prototype, ['getBoundingClientRect', 'getClientRects', 'scrollIntoView']], [Range.prototype, ['getBoundingClientRect', 'getClientRects']], [HTMLElement.prototype, ['focus']]]) {
    for (const n of names) if (proto[n]) proto[n] = timeIt(n, proto[n]);
  }
  const getters = [
    [HTMLElement.prototype, ['offsetWidth', 'offsetHeight', 'offsetTop', 'offsetLeft', 'offsetParent', 'innerText'], ''],
    [Element.prototype, ['clientWidth', 'clientHeight', 'scrollWidth', 'scrollHeight', 'scrollTop', 'scrollLeft'], ''],
    [window, ['innerWidth', 'innerHeight', 'scrollX', 'scrollY'], 'window.'],
    [Window.prototype, ['innerWidth', 'innerHeight', 'scrollX', 'scrollY'], 'window.'],
    [window.visualViewport && Object.getPrototypeOf(window.visualViewport), ['width', 'height', 'offsetTop', 'offsetLeft'], 'vv.'],
  ];
  for (const [obj, names, pre] of getters) {
    if (!obj) continue;
    for (const n of names) {
      const dsc = Object.getOwnPropertyDescriptor(obj, n);
      if (dsc && dsc.get && dsc.configurable) Object.defineProperty(obj, n, { ...dsc, get: timeIt(pre + n, dsc.get) });
    }
  }
  const cs = CSSStyleDeclaration.prototype;
  cs.getPropertyValue = timeIt('cs.getPropertyValue', cs.getPropertyValue);
  for (const n of Object.getOwnPropertyNames(cs)) {
    const dsc = Object.getOwnPropertyDescriptor(cs, n);
    if (dsc && dsc.get && dsc.set && dsc.configurable && /^[a-z]/.test(n) && n !== 'cssText' && n !== 'length') Object.defineProperty(cs, n, { ...dsc, get: timeIt('cs.' + n, dsc.get) });
  }
  // Zmiana zmiennej CSS = przeliczenie stylu całego poddrzewa (na <html> w WebKicie ~26 ms)
  const sp = cs.setProperty;
  cs.setProperty = function (n, v, pr) {
    if (typeof n === 'string' && n.startsWith('--') && String(this.getPropertyValue(n)).trim() !== String(v == null ? '' : v).trim()) W.vars.push({ n, t: +P.now().toFixed(1), at: where() });
    return sp.call(this, n, v, pr);
  };
  // Spis animacji (getAnimations przelicza styl, więc próbkujemy co klatkę tylko tutaj)
  const sel = (el) => !el ? '?' : el.id ? '#' + el.id : el.tagName.toLowerCase() + (el.classList.length ? '.' + [...el.classList].slice(0, 3).join('.') : '');
  const seen = new WeakSet();
  const sample = () => {
    for (const a of document.getAnimations()) {
      if (seen.has(a)) continue; seen.add(a);
      const eff = a.effect; if (!eff) continue;
      let props;
      if (a.transitionProperty) props = [a.transitionProperty];
      else { try { props = [...new Set(eff.getKeyframes().flatMap((k) => Object.keys(k).filter((x) => !['offset', 'easing', 'composite', 'computedOffset'].includes(x))))]; } catch (_) { props = ['?']; } }
      const kind = a.transitionProperty ? 'css-transition' : a.animationName ? 'css-anim:' + a.animationName : 'waapi';
      const key = kind + ' ' + sel(eff.target) + (eff.pseudoElement || '') + ' [' + props.join(',') + '] ' + Math.round(eff.getTiming().duration || 0) + 'ms';
      W.anims[key] = (W.anims[key] || 0) + 1;
    }
    raf0(sample);
  };
  raf0(sample);
})();
