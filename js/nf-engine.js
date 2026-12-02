// @ts-check
/* ============================================================
 * Smart Kalkulator — Compositor-Only NumberFlow Engine (js/nf-engine.js)
 *
 * Drop-in <number-flow> custom element with the same .data / timing / event API
 * as official number-flow, engineered for 100% off-main-thread GPU animation:
 *  - 1 DOM text node per digit (5-copy 0..9 vertical strip during spin, 1 char at rest)
 *  - ZERO @property / inherited CSS custom properties → ~0 RecalcStyle during flight
 *  - ZERO CSS mod() / round() → works smoothly even on older Android browsers (< Chrome 125)
 *  - Direct WAAPI translate3d + opacity with composite: 'accumulate' (interruptible at 120 Hz)
 *  - Closed Shadow DOM + unslotted light DOM → el.textContent stays 100% verbatim
 *  - Vertical-only mask + clip-path: inset(0 -100vw) → soft fade, zero baseline shift, free X-FLIP
 * ============================================================ */
(function () {
    'use strict';
    if (typeof window === 'undefined' || typeof document === 'undefined' || typeof HTMLElement === 'undefined') return;
    if (typeof customElements === 'undefined' || customElements.get('number-flow')) return;

    var DEFAULT_SPRING = 'linear(0,.005,.019,.039,.066,.096,.129,.165,.202,.24,.278,.316,.354,.39,.426,.461,.494,.526,.557,.586,.614,.64,.665,.689,.711,.731,.751,.769,.786,.802,.817,.831,.844,.856,.867,.877,.887,.896,.904,.912,.919,.925,.931,.937,.942,.947,.951,.955,.959,.962,.965,.968,.971,.973,.976,.978,.98,.981,.983,.984,.986,.987,.988,.989,.99,.991,.992,.992,.993,.994,.994,.995,.995,.996,.996,.9963,.9967,.9969,.9972,.9975,.9977,.9979,.9981,.9982,.9984,.9985,.9987,.9988,.9989,1)';
    var FALLBACK_EASE = 'cubic-bezier(0.22, 1, 0.36, 1)';
    var SUPPORTS_LINEAR = (function () {
        try {
            var a = document.createElement('div').animate({ opacity: [0, 1] }, { duration: 1, easing: 'linear(0, 1)' });
            a.cancel();
            return true;
        } catch (_) {
            return false;
        }
    })();
    var REDUCED_MQ = typeof matchMedia === 'function' ? matchMedia('(prefers-reduced-motion: reduce)') : null;

    // [EN] 5 copies of 0..9 (indices 0..49, home copy 20..29 → ±20 rows of headroom for accumulated rapid taps)
    var STEP_EM = 1.5; // [EN] > 1 + 2*maskH (0.25em): sąsiednie cyfry w bębnie nie wystają w strefę fade podczas hamowania
    var STRIP_50 = (function () {
        var rows = [];
        for (var c = 0; c < 5; c++) {
            for (var d = 0; d < 10; d++) rows.push(String(d));
        }
        return rows.join('\n');
    })();

    var SHADOW_CSS = [
        ':host{display:inline-block;direction:ltr;white-space:nowrap;line-height:inherit;vertical-align:baseline}',
        '.nf-root{display:inline-flex;align-items:baseline;position:relative;isolation:isolate}',
        '.nf-sec{display:inline-flex;align-items:baseline;position:relative}',
        '.nf-item{display:inline-block;position:relative;line-height:inherit}',
        '.nf-digit{text-align:center}',
        '.nf-sizer{display:inline-block;visibility:hidden;line-height:1}',
        '.nf-reel{position:absolute;top:calc(-1 * var(--number-flow-mask-height,0.25em));bottom:calc(-1 * var(--number-flow-mask-height,0.25em));left:-0.06em;right:-0.06em;pointer-events:none}',
        '.nf-digit.is-spinning .nf-reel{overflow:hidden;',
        '-webkit-mask-image:linear-gradient(to bottom,transparent 0,#000 var(--number-flow-mask-height,0.25em),#000 calc(100% - var(--number-flow-mask-height,0.25em)),transparent 100%);',
        'mask-image:linear-gradient(to bottom,transparent 0,#000 var(--number-flow-mask-height,0.25em),#000 calc(100% - var(--number-flow-mask-height,0.25em)),transparent 100%)}',
        '.nf-strip{position:absolute;top:calc(50% - 0.75em);left:0;right:0;text-align:center;line-height:1.5;white-space:pre;pointer-events:none}',
        '.nf-sym{white-space:pre;line-height:1}',
        '.nf-exit{position:absolute;pointer-events:none;z-index:-1}',
        ':host([data-will-change]) .nf-item,:host([data-will-change]) .nf-strip{will-change:transform}'
    ].join('');

    function safeEasing(easing) {
        if (!easing) return SUPPORTS_LINEAR ? DEFAULT_SPRING : FALLBACK_EASE;
        if (!SUPPORTS_LINEAR && String(easing).indexOf('linear(') === 0) return FALLBACK_EASE;
        return easing;
    }

    /**
     * @param {number} prev
     * @param {number} next
     * @param {number} trend
     */
    function calcDigitDelta(prev, next, trend) {
        var diff = next - prev;
        if (!diff) return 0;
        var dir = trend || (diff > 0 ? 1 : -1);
        if (dir > 0 && next < prev) return 10 - prev + next;
        if (dir < 0 && next > prev) return next - 10 - prev;
        return diff;
    }

    /**
     * @typedef {{ type: string, value: string | number, key: string, pos?: number }} NFPart
     * @typedef {{ el: HTMLSpanElement, isDigit: boolean, strip: HTMLSpanElement | null, sizer: HTMLSpanElement | null, value: string | number, key: string, sec: string, exiting: boolean, spinning: boolean, prevLeft: number }} NFEntry
     */

    class NumberFlowElement extends HTMLElement {
        constructor() {
            super();
            /** @type {any} */
            this._data = null;
            this._animated = true;
            this._respectMotionPreference = true;
            this._willChange = false;
            /** @type {number | ((oldVal: number, newVal: number) => number)} */
            this.trend = function (oldVal, newVal) { return Math.sign(newVal - oldVal); };
            this.transformTiming = { duration: 650, easing: DEFAULT_SPRING };
            /** @type {{ duration: number, easing?: string } | undefined} */
            this.spinTiming = undefined;
            this.opacityTiming = { duration: 325, easing: 'ease-out' };
            /** @type {ShadowRoot | null} */
            this._sr = null;
            /** @type {Record<string, HTMLSpanElement>} */
            this._secs = {};
            /** @type {Map<string, NFEntry>} */
            this._entries = new Map();
            this._animGen = 0;
            this._animating = false;
            this._created = false;
        }

        get animated() { return this._animated; }
        set animated(v) {
            var next = !!v;
            if (this._animated !== next) {
                this._animated = next;
                if (!next) this._finishAllAnims();
            }
        }

        get respectMotionPreference() { return this._respectMotionPreference; }
        set respectMotionPreference(v) { this._respectMotionPreference = !!v; }

        get willChange() { return this._willChange; }
        set willChange(v) {
            this._willChange = !!v;
            if (this._willChange) this.setAttribute('data-will-change', '');
            else this.removeAttribute('data-will-change');
        }

        get data() { return this._data; }
        set data(nextData) {
            if (!nextData || nextData === this._data) return;
            if (!this._created) {
                this._mount(nextData);
                return;
            }
            this._update(nextData);
        }

        _canAnimate() {
            if (!this._animated) return false;
            if (this._respectMotionPreference && REDUCED_MQ && REDUCED_MQ.matches) return false;
            if (this.ownerDocument && this.ownerDocument.visibilityState !== 'visible') return false;
            return this.offsetWidth > 0 && this.offsetHeight > 0;
        }

        /** @param {any} data */
        _mount(data) {
            this._data = data;
            this._sr = this.attachShadow({ mode: 'closed' });
            var style = document.createElement('style');
            style.textContent = SHADOW_CSS;
            this._sr.appendChild(style);

            var root = document.createElement('span');
            root.className = 'nf-root';
            root.setAttribute('role', 'img');
            root.setAttribute('aria-label', String(data.valueAsString || ''));
            this._root = root;

            var pre = this._makeSec('nf-pre', 'left');
            var num = this._makeSec('nf-num', 'number');
            var intSec = this._makeSec('nf-int', 'integer');
            var fracSec = this._makeSec('nf-frac', 'fraction');
            var post = this._makeSec('nf-post', 'right');
            num.appendChild(intSec);
            num.appendChild(fracSec);
            root.appendChild(pre);
            root.appendChild(num);
            root.appendChild(post);
            this._sr.appendChild(root);

            this._secs = { pre: pre, integer: intSec, fraction: fracSec, post: post };
            this._numEl = num;
            this._fillSection('pre', data.pre || []);
            this._fillSection('integer', data.integer || []);
            this._fillSection('fraction', data.fraction || []);
            this._fillSection('post', data.post || []);
            this._created = true;
        }

        /**
         * @param {string} cls
         * @param {string} part
         */
        _makeSec(cls, part) {
            var s = document.createElement('span');
            s.className = 'nf-sec ' + cls;
            s.setAttribute('part', part);
            return s;
        }

        /**
         * @param {string} secName
         * @param {NFPart} part
         * @returns {NFEntry}
         */
        _createEntry(secName, part) {
            var isDigit = part.type === 'integer' || part.type === 'fraction';
            var el = document.createElement('span');
            var strVal = String(part.value);
            /** @type {HTMLSpanElement | null} */
            var strip = null;
            /** @type {HTMLSpanElement | null} */
            var sizer = null;
            if (isDigit) {
                el.className = 'nf-item nf-digit';
                el.setAttribute('part', 'digit ' + part.type + '-digit');
                sizer = document.createElement('span');
                sizer.className = 'nf-sizer';
                sizer.textContent = strVal;
                var reel = document.createElement('span');
                reel.className = 'nf-reel';
                reel.setAttribute('aria-hidden', 'true');
                strip = document.createElement('span');
                strip.className = 'nf-strip';
                strip.textContent = strVal;
                reel.appendChild(strip);
                el.appendChild(sizer);
                el.appendChild(reel);
            } else {
                el.className = 'nf-item nf-sym';
                el.setAttribute('part', 'symbol ' + part.type);
                el.textContent = strVal;
            }
            return {
                el: el,
                isDigit: isDigit,
                strip: strip,
                sizer: sizer,
                value: isDigit ? Number(part.value) : strVal,
                key: secName + '|' + part.key,
                sec: secName,
                exiting: false,
                spinning: false,
                prevLeft: 0
            };
        }

        /**
         * @param {string} secName
         * @param {NFPart[]} parts
         */
        _fillSection(secName, parts) {
            var secEl = this._secs[secName];
            for (var i = 0; i < parts.length; i++) {
                var entry = this._createEntry(secName, parts[i]);
                this._entries.set(entry.key, entry);
                secEl.appendChild(entry.el);
            }
        }

        _finishAllAnims() {
            if (!this._sr) return;
            var anims = typeof this._sr.getAnimations === 'function' ? this._sr.getAnimations() : [];
            for (var i = 0; i < anims.length; i++) {
                try { anims[i].finish(); } catch (_) {}
            }
            this._cleanupAfterAnims();
        }

        _cleanupAfterAnims() {
            var toDelete = [];
            this._entries.forEach(function (entry, k) {
                if (entry.exiting) {
                    if (entry.el.parentNode) entry.el.parentNode.removeChild(entry.el);
                    toDelete.push(k);
                } else if (entry.spinning && entry.strip) {
                    entry.spinning = false;
                    entry.el.classList.remove('is-spinning');
                    entry.strip.textContent = String(entry.value);
                    entry.strip.style.transform = '';
                }
            });
            for (var i = 0; i < toDelete.length; i++) this._entries.delete(toDelete[i]);
        }

        /** @param {any} nextData */
        _update(nextData) {
            var prevData = this._data;
            this._data = nextData;
            if (this._root) this._root.setAttribute('aria-label', String(nextData.valueAsString || ''));

            var animate = this._canAnimate();
            var trend = typeof this.trend === 'function'
                ? this.trend(Number(prevData.value || 0), Number(nextData.value || 0))
                : Number(this.trend || 0);

            /** @type {Array<{ sec: string, parts: NFPart[] }>} */
            var secList = [
                { sec: 'pre', parts: nextData.pre || [] },
                { sec: 'integer', parts: nextData.integer || [] },
                { sec: 'fraction', parts: nextData.fraction || [] },
                { sec: 'post', parts: nextData.post || [] }
            ];

            /** @type {Set<string>} */
            var nextKeys = new Set();
            for (var s0 = 0; s0 < secList.length; s0++) {
                var sp = secList[s0];
                for (var p0 = 0; p0 < sp.parts.length; p0++) {
                    nextKeys.add(sp.sec + '|' + sp.parts[p0].key);
                }
            }

            // 1. READ BEFORE: capture viewport left of every live entry, local coords (anchored right for pre/integer!), and num left
            /** @type {Map<string, { left: number, localLeft: number, localRight: number, localTop: number }>} */
            var beforePos = new Map();
            var prevNumLeft = 0;
            if (animate) {
                if (this._numEl) prevNumLeft = this._numEl.getBoundingClientRect().left;
                var selfSecs = this._secs;
                this._entries.forEach(function (entry, k) {
                    if (entry.exiting) return;
                    var r = entry.el.getBoundingClientRect();
                    var parentW = selfSecs[entry.sec] ? selfSecs[entry.sec].offsetWidth : 0;
                    beforePos.set(k, {
                        left: r.left,
                        localLeft: entry.el.offsetLeft,
                        localRight: Math.max(0, parentW - entry.el.offsetLeft - entry.el.offsetWidth),
                        localTop: entry.el.offsetTop
                    });
                });
            }

            // 2. WRITE DOM: mark exiting, create/reuse live entries in exact target order
            /** @type {NFEntry[]} */
            var exitingNow = [];
            /** @type {NFEntry[]} */
            var enteringNow = [];
            /** @type {Array<{ entry: NFEntry, delta: number }>} */
            var spinningNow = [];
            /** @type {NFEntry[]} */
            var symbolChanged = [];
            /** @type {NFEntry[]} */
            var liveEntries = [];

            var self = this;
            var toDropSync = [];
            this._entries.forEach(function (entry, k) {
                if (!nextKeys.has(k)) {
                    if (!animate) {
                        if (entry.el.parentNode) entry.el.parentNode.removeChild(entry.el);
                        toDropSync.push(k);
                    } else if (!entry.exiting) {
                        var bp = beforePos.get(k);
                        entry.exiting = true;
                        entry.el.classList.add('nf-exit');
                        if (bp) {
                            // [EN] pre i integer rosną/kurczą się od prawej — kotwiczenie do right trzyma gasnące cyfry w ich starym miejscu!
                            if (entry.sec === 'integer' || entry.sec === 'pre') {
                                entry.el.style.left = '';
                                entry.el.style.right = bp.localRight + 'px';
                            } else {
                                entry.el.style.right = '';
                                entry.el.style.left = bp.localLeft + 'px';
                            }
                            entry.el.style.top = bp.localTop + 'px';
                        }
                        exitingNow.push(entry);
                    }
                }
            });
            for (var td = 0; td < toDropSync.length; td++) this._entries.delete(toDropSync[td]);

            for (var si = 0; si < secList.length; si++) {
                var secObj = secList[si];
                var secEl = this._secs[secObj.sec];
                var parts = secObj.parts;
                // [EN] Kursor kolejności żywych dzieci (pomijamy .nf-exit): nie przenosimy węzłów już stojących na miejscu (Safari/WebKit!)
                /** @type {ChildNode | null} */
                var cursor = secEl.firstChild;
                while (cursor && cursor.nodeType === 1 && /** @type {Element} */ (cursor).classList.contains('nf-exit')) {
                    cursor = cursor.nextSibling;
                }
                for (var pi = 0; pi < parts.length; pi++) {
                    var part = parts[pi];
                    var key = secObj.sec + '|' + part.key;
                    var entry = this._entries.get(key);
                    if (!entry) {
                        entry = this._createEntry(secObj.sec, part);
                        this._entries.set(key, entry);
                        secEl.insertBefore(entry.el, cursor);
                        enteringNow.push(entry);
                        if (animate && entry.isDigit && entry.strip) {
                            // [EN] Krótki, spójny obrót nowej cyfry (±2 kroki w kierunku trendu) — bez wiodących zer „001” i przelotu przez „−9 071”
                            var startDelta = (trend || 1) * 2;
                            entry.spinning = true;
                            entry.el.classList.add('is-spinning');
                            entry.strip.textContent = STRIP_50;
                            entry.strip.style.transform = 'translate3d(0,' + (-(20 + Number(entry.value)) * STEP_EM) + 'em,0)';
                            spinningNow.push({ entry: entry, delta: startDelta });
                        }
                    } else {
                        var wasExiting = entry.exiting;
                        if (wasExiting) {
                            entry.exiting = false;
                            entry.el.classList.remove('nf-exit');
                            entry.el.style.left = '';
                            entry.el.style.right = '';
                            entry.el.style.top = '';
                            if (typeof entry.el.getAnimations === 'function') {
                                var ea = entry.el.getAnimations();
                                for (var eai = 0; eai < ea.length; eai++) ea[eai].cancel();
                            }
                            enteringNow.push(entry);
                        }
                        if (entry.el === cursor) {
                            cursor = cursor.nextSibling;
                            while (cursor && cursor.nodeType === 1 && /** @type {Element} */ (cursor).classList.contains('nf-exit')) {
                                cursor = cursor.nextSibling;
                            }
                        } else {
                            secEl.insertBefore(entry.el, cursor);
                        }
                        if (entry.isDigit && entry.strip) {
                            var nextNum = Number(part.value);
                            var prevNum = Number(entry.value);
                            if (nextNum !== prevNum) {
                                entry.value = nextNum;
                                if (entry.sizer) entry.sizer.textContent = String(nextNum);
                                if (animate) {
                                    var delta = calcDigitDelta(prevNum, nextNum, trend);
                                    if (delta) {
                                        if (!entry.spinning) {
                                            entry.spinning = true;
                                            entry.el.classList.add('is-spinning');
                                            entry.strip.textContent = STRIP_50;
                                        }
                                        entry.strip.style.transform = 'translate3d(0,' + (-(20 + nextNum) * STEP_EM) + 'em,0)';
                                        spinningNow.push({ entry: entry, delta: delta });
                                    }
                                } else {
                                    entry.spinning = false;
                                    entry.el.classList.remove('is-spinning');
                                    entry.strip.textContent = String(nextNum);
                                    entry.strip.style.transform = '';
                                }
                            }
                        } else {
                            var nextStr = String(part.value);
                            if (entry.value !== nextStr) {
                                entry.value = nextStr;
                                entry.el.textContent = nextStr;
                                if (animate) symbolChanged.push(entry);
                            }
                        }
                    }
                    liveEntries.push(entry);
                }
            }

            if (!animate) {
                this._finishAllAnims();
                return;
            }

            // 3. READ AFTER: single batch of getBoundingClientRect() before any .animate()
            /** @type {Array<{ entry: NFEntry, dx: number }>} */
            var flips = [];
            for (var li = 0; li < liveEntries.length; li++) {
                var le = liveEntries[li];
                var prev = beforePos.get(le.key);
                if (!prev) continue;
                var nr = le.el.getBoundingClientRect();
                var dx = prev.left - nr.left;
                if (Math.abs(dx) >= 0.5) flips.push({ entry: le, dx: dx });
            }
            var growLeft = (this._numEl && prevNumLeft) ? (prevNumLeft - this._numEl.getBoundingClientRect().left) : 0;

            if (!flips.length && !spinningNow.length && !enteringNow.length && !exitingNow.length && !symbolChanged.length) {
                return;
            }

            // 4. ANIMATE (100% GPU compositor: translate3d + opacity + clip-path only)
            var tCfg = this.transformTiming || { duration: 650, easing: DEFAULT_SPRING };
            var sCfg = this.spinTiming || tCfg;
            var oCfg = this.opacityTiming || { duration: Math.round((tCfg.duration || 650) * 0.5), easing: 'ease-out' };

            var moveTiming = {
                duration: tCfg.duration || 650,
                easing: safeEasing(tCfg.easing),
                composite: /** @type {CompositeOperation} */ ('accumulate')
            };
            var spinTiming = {
                duration: sCfg.duration || tCfg.duration || 650,
                easing: safeEasing(sCfg.easing || tCfg.easing),
                composite: /** @type {CompositeOperation} */ ('accumulate')
            };
            var opInTiming = {
                duration: oCfg.duration || 300,
                easing: safeEasing(oCfg.easing || 'ease-out')
            };
            var opOutTiming = {
                duration: Math.max(110, Math.round((tCfg.duration || 650) * 0.36)),
                easing: safeEasing(oCfg.easing || 'ease-out'),
                fill: /** @type {FillMode} */ ('forwards')
            };

            /** @type {Animation[]} */
            var anims = [];
            // [EN] Kurtyna clip-path przy rozszerzaniu w lewo: nowe cyfry wyłaniają się dokładnie za jadącym w lewo znakiem „−” (0 nachodzenia!)
            if (this._numEl && growLeft > 1) {
                anims.push(this._numEl.animate(
                    [
                        { clipPath: 'inset(-0.6em -100vw -0.6em ' + growLeft.toFixed(1) + 'px)' },
                        { clipPath: 'inset(-0.6em -100vw -0.6em 0px)' }
                    ],
                    { duration: moveTiming.duration, easing: moveTiming.easing }
                ));
            }
            for (var fi = 0; fi < flips.length; fi++) {
                var f = flips[fi];
                anims.push(f.entry.el.animate(
                    [{ transform: 'translate3d(' + f.dx.toFixed(2) + 'px,0,0)' }, { transform: 'translate3d(0,0,0)' }],
                    moveTiming
                ));
            }
            for (var spI = 0; spI < spinningNow.length; spI++) {
                var spItem = spinningNow[spI];
                if (spItem.entry.strip) {
                    anims.push(spItem.entry.strip.animate(
                        [{ transform: 'translate3d(0,' + (spItem.delta * STEP_EM) + 'em,0)' }, { transform: 'translate3d(0,0,0)' }],
                        spinTiming
                    ));
                }
            }
            for (var ei = 0; ei < enteringNow.length; ei++) {
                anims.push(enteringNow[ei].el.animate([{ opacity: 0 }, { opacity: 1 }], opInTiming));
            }
            for (var xi = 0; xi < exitingNow.length; xi++) {
                anims.push(exitingNow[xi].el.animate([{ opacity: 1 }, { opacity: 0 }], opOutTiming));
            }
            for (var sci = 0; sci < symbolChanged.length; sci++) {
                anims.push(symbolChanged[sci].el.animate([{ opacity: 0.25 }, { opacity: 1 }], opInTiming));
            }

            var gen = ++this._animGen;
            if (!this._animating) {
                this._animating = true;
                this.dispatchEvent(new Event('animationsstart'));
            }
            Promise.all(anims.map(function (a) { return a.finished.catch(function () {}); })).then(function () {
                if (gen !== self._animGen) return;
                self._animating = false;
                self._cleanupAfterAnims();
                self.dispatchEvent(new Event('animationsfinish'));
            });
        }
    }

    customElements.define('number-flow', NumberFlowElement);
})();
