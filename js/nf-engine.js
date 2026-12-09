// @ts-check
/* ============================================================
 * Smart Kalkulator — Compositor-Only NumberFlow Engine (js/nf-engine.js)
 *
 * Drop-in <number-flow> custom element with the same .data / timing / event API
 * as official number-flow, engineered for 100% off-main-thread GPU animation:
 *  - 1 DOM text node per digit (21-row 0..9 strip during spin = <4096px GPU tile even at 40px @3x DPR, 1 char at rest)
 *  - ZERO @property / inherited CSS custom properties → ~0 RecalcStyle during flight
 *  - ZERO CSS mod() / round() → works smoothly even on older Android browsers (< Chrome 125)
 *  - Direct WAAPI translate3d + opacity with composite: 'replace' (true GPU compositor in Blink & WebKit,
 *    interruptible at 120 Hz via live visual read before cancel)
 *  - 2-layer GPU counter-slide curtain (overflow: clip + translate3d ±dx) → 0 CPU Paints on left-expand
 *  - Closed Shadow DOM + unslotted light DOM → el.textContent stays 100% verbatim
 * ============================================================ */
(function () {
    'use strict';
    if (typeof window === 'undefined' || typeof document === 'undefined' || typeof HTMLElement === 'undefined') return;
    if (typeof customElements === 'undefined' || customElements.get('number-flow')) return;

    // [EN] Critically-damped spring (ω=9.22) znormalizowana do [0,1] bez 11-krotnego schodka .9989→1 na końcu
    var DEFAULT_SPRING = 'linear(0,.005,.0187,.0394,.0655,.0958,.1292,.1648,.2018,.2396,.2777,.3157,.3533,.39,.4258,.4605,.4939,.526,.5567,.5859,.6137,.6401,.665,.6885,.7106,.7314,.7509,.7692,.7863,.8023,.8172,.8311,.8441,.8561,.8673,.8777,.8874,.8963,.9046,.9122,.9193,.9259,.9319,.9375,.9427,.9475,.9518,.9559,.9596,.963,.9662,.9691,.9718,.9742,.9765,.9785,.9804,.9822,.9838,.9852,.9866,.9878,.9889,.99,.9909,.9918,.9926,.9933,.994,.9946,.9952,.9957,.9961,.9966,.9969,.9973,.9976,.9979,.9982,.9984,.9987,.9989,.9991,.9992,.9994,.9995,.9997,.9998,.9999,1)';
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

    // [EN] 21 rows (0..9, 0..9, 0): mieści każdy obrót ±9 i płynne przejęcie w locie, a przy 40px @3x DPR zajmuje 3906px (< 4096px 1 kafelek GPU na iOS!)
    var STEP_EM = 1.55; // [EN] > 1 + 2*maskH (0.32em): sąsiednie cyfry w bębnie nie stoją dwiema połówkami naraz w oknie maski
    var STRIP_21 = (function () {
        var rows = [];
        for (var i = 0; i < 21; i++) rows.push(String(i % 10));
        return rows.join('\n');
    })();

    var SHADOW_CSS = [
        ':host{display:inline-block;direction:ltr;white-space:nowrap;line-height:inherit;vertical-align:baseline}',
        '.nf-root{display:inline-flex;align-items:baseline;position:relative;isolation:isolate}',
        '.nf-clip{display:inline-flex;align-items:baseline;position:relative;padding-block:0.4em;margin-block:-0.4em}',
        '.nf-clip.is-curtain{overflow:clip}',
        '.nf-sec{display:inline-flex;align-items:baseline;position:relative}',
        '.nf-item{display:inline-block;position:relative;line-height:inherit}',
        '.nf-digit{text-align:center}',
        '.nf-sizer{display:inline-block;visibility:hidden;line-height:1}',
        '.nf-reel{position:absolute;top:calc(-1 * var(--number-flow-mask-height,0.32em));bottom:calc(-1 * var(--number-flow-mask-height,0.32em));left:-0.06em;right:-0.06em;pointer-events:none}',
        '.nf-digit.is-spinning .nf-reel{overflow:hidden;',
        '-webkit-mask-image:linear-gradient(to bottom,transparent 0,rgba(0,0,0,0.32) calc(var(--number-flow-mask-height,0.32em) * 0.48),#000 var(--number-flow-mask-height,0.32em),#000 calc(100% - var(--number-flow-mask-height,0.32em)),rgba(0,0,0,0.32) calc(100% - var(--number-flow-mask-height,0.32em) * 0.48),transparent 100%);',
        'mask-image:linear-gradient(to bottom,transparent 0,rgba(0,0,0,0.32) calc(var(--number-flow-mask-height,0.32em) * 0.48),#000 var(--number-flow-mask-height,0.32em),#000 calc(100% - var(--number-flow-mask-height,0.32em)),rgba(0,0,0,0.32) calc(100% - var(--number-flow-mask-height,0.32em) * 0.48),transparent 100%)}',
        '.nf-strip{position:absolute;top:calc(50% - 0.775em);left:0;right:0;text-align:center;line-height:1.55;white-space:pre;pointer-events:none}',
        '.nf-sym{white-space:pre;line-height:1}',
        '.nf-exit{position:absolute;pointer-events:none;z-index:-1}',
        '.nf-swap-exit{position:absolute;left:0;top:0;display:inline-flex;align-items:baseline;pointer-events:none;z-index:-1;white-space:nowrap}',
        '.nf-root.is-swapping{padding-block:var(--number-flow-mask-height,0.32em);margin-block:calc(-1 * var(--number-flow-mask-height,0.32em));padding-left:var(--nf-sw-l,0px);margin-left:calc(-1 * var(--nf-sw-l,0px));padding-right:var(--nf-sw-r,0px);margin-right:calc(-1 * var(--nf-sw-r,0px));overflow:clip;',
        '-webkit-mask-image:linear-gradient(to bottom,transparent 0,rgba(0,0,0,0.32) calc(var(--number-flow-mask-height,0.32em) * 0.48),#000 var(--number-flow-mask-height,0.32em),#000 calc(100% - var(--number-flow-mask-height,0.32em)),rgba(0,0,0,0.32) calc(100% - var(--number-flow-mask-height,0.32em) * 0.48),transparent 100%);',
        'mask-image:linear-gradient(to bottom,transparent 0,rgba(0,0,0,0.32) calc(var(--number-flow-mask-height,0.32em) * 0.48),#000 var(--number-flow-mask-height,0.32em),#000 calc(100% - var(--number-flow-mask-height,0.32em)),rgba(0,0,0,0.32) calc(100% - var(--number-flow-mask-height,0.32em) * 0.48),transparent 100%)}',
        // [EN] Stała promocja warstw GPU dla #calcResult/#npTotalVal (.nf-strip włącznie — rozgrzana taśma STRIP_21):
        //      zero tworzenia/niszczenia warstw CALayer i maski w klatce 0 startu bębna na iOS Safari.
        ':host([data-will-change]) .nf-clip,:host([data-will-change]) .nf-num,:host([data-will-change]) .nf-item,:host([data-will-change]) .nf-strip{will-change:transform}'
    ].join('');

    function safeEasing(easing) {
        if (!easing) return SUPPORTS_LINEAR ? DEFAULT_SPRING : FALLBACK_EASE;
        if (!SUPPORTS_LINEAR && String(easing).indexOf('linear(') === 0) return FALLBACK_EASE;
        return easing;
    }

    /**
     * [EN] Extract live translateY in px from computed transform matrix (works in Blink & WebKit).
     * @param {Element} el
     * @returns {number}
     */
    function readTranslateYPx(el) {
        var tr = getComputedStyle(el).transform;
        if (!tr || tr === 'none') return 0;
        var m3 = /^matrix3d\(([^)]+)\)$/.exec(tr);
        if (m3) {
            var p3 = m3[1].split(',');
            return parseFloat(p3[13]) || 0;
        }
        var m2 = /^matrix\(([^)]+)\)$/.exec(tr);
        if (m2) {
            var p2 = m2[1].split(',');
            return parseFloat(p2[5]) || 0;
        }
        return 0;
    }

    /**
     * [EN] Compute [fromIdx, toIdx] inside STRIP_21 (0..20) for any starting visual index (fractional when interrupted)
     *      and target digit next (0..9) moving in direction trend.
     * @param {number} startVal
     * @param {number} next
     * @param {number} trend
     * @returns {{ fromIdx: number, toIdx: number } | null}
     */
    function calcSpinRange(startVal, next, trend) {
        var curMod = ((startVal % 10) + 10) % 10;
        var rawDiff = next - curMod;
        if (Math.abs(rawDiff) < 0.001 || Math.abs(Math.abs(rawDiff) - 10) < 0.001) return null;
        var dir = trend;
        if (!dir) {
            var shortest = ((rawDiff + 15) % 10) - 5;
            dir = shortest >= 0 ? 1 : -1;
        }
        if (dir > 0) {
            var distUp = rawDiff < 0 ? rawDiff + 10 : rawDiff;
            var toUp = 10 + next;
            return { fromIdx: toUp - distUp, toIdx: toUp };
        }
        var distDn = rawDiff > 0 ? rawDiff - 10 : rawDiff;
        var toDn = next;
        return { fromIdx: toDn - distDn, toIdx: toDn };
    }

    /** @param {Animation | null | undefined} a */
    function cancelAnim(a) {
        if (a) { try { a.cancel(); } catch (_) {} }
    }

    /**
     * @typedef {{ type: string, value: string | number, key: string, pos?: number }} NFPart
     * @typedef {{ el: HTMLSpanElement, isDigit: boolean, strip: HTMLSpanElement | null, sizer: HTMLSpanElement | null, value: string | number, key: string, sec: string, exiting: boolean, spinning: boolean, flipAnim: Animation | null, spinAnim: Animation | null }} NFEntry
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
            /** @type {Animation[]} */
            this._curtainAnims = [];
            /** @type {HTMLElement | null} */
            this._swapGhost = null;
            /** @type {Animation[]} */
            this._swapAnims = [];
            this._animGen = 0;
            this._animating = false;
            /** @type {ReturnType<typeof setTimeout> | null} */
            this._settleTimer = null;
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

        _isWarm() {
            return !!(this._willChange && !(this._respectMotionPreference && REDUCED_MQ && REDUCED_MQ.matches));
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
            var clip = document.createElement('span');
            clip.className = 'nf-clip';
            var num = this._makeSec('nf-num', 'number');
            var intSec = this._makeSec('nf-int', 'integer');
            var fracSec = this._makeSec('nf-frac', 'fraction');
            var post = this._makeSec('nf-post', 'right');
            num.appendChild(intSec);
            num.appendChild(fracSec);
            clip.appendChild(num);
            root.appendChild(pre);
            root.appendChild(clip);
            root.appendChild(post);
            this._sr.appendChild(root);

            this._secs = { pre: pre, integer: intSec, fraction: fracSec, post: post };
            this._clipEl = clip;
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
            var warm = isDigit && this._isWarm();
            if (isDigit) {
                el.className = warm ? 'nf-item nf-digit is-spinning' : 'nf-item nf-digit';
                el.setAttribute('part', 'digit ' + part.type + '-digit');
                sizer = document.createElement('span');
                sizer.className = 'nf-sizer';
                sizer.textContent = strVal;
                var reel = document.createElement('span');
                reel.className = 'nf-reel';
                reel.setAttribute('aria-hidden', 'true');
                strip = document.createElement('span');
                strip.className = 'nf-strip';
                strip.textContent = warm ? STRIP_21 : strVal;
                if (warm) strip.style.transform = 'translate3d(0,' + (-Number(part.value) * STEP_EM).toFixed(4) + 'em,0)';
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
                spinning: warm,
                flipAnim: null,
                spinAnim: null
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

        /** @param {boolean} [keepClass] */
        _clearCurtain(keepClass) {
            for (var i = 0; i < this._curtainAnims.length; i++) cancelAnim(this._curtainAnims[i]);
            this._curtainAnims.length = 0;
            if (!keepClass && this._clipEl) this._clipEl.classList.remove('is-curtain');
        }

        _clearSwap() {
            for (var i = 0; i < this._swapAnims.length; i++) cancelAnim(this._swapAnims[i]);
            this._swapAnims.length = 0;
            if (this._swapGhost) {
                if (this._swapGhost.parentNode) this._swapGhost.parentNode.removeChild(this._swapGhost);
                this._swapGhost = null;
            }
            if (this._root) {
                this._root.classList.remove('is-swapping');
                this._root.style.removeProperty('--nf-sw-l');
                this._root.style.removeProperty('--nf-sw-r');
            }
        }

        _cancelSettle() {
            if (this._settleTimer !== null) {
                clearTimeout(this._settleTimer);
                this._settleTimer = null;
            }
        }

        _settleSpins() {
            var keepWarm = this._isWarm();
            this._entries.forEach(function (entry) {
                if (!entry.exiting && entry.spinning && entry.strip) {
                    if (keepWarm) {
                        // [EN] Zostawiamy taśmę STRIP_21 i maskę rozgrzane na GPU (0 przebudowy w klatce 0), tylko wracamy na wiersze 0..9
                        entry.strip.style.transform = 'translate3d(0,' + (-Number(entry.value) * STEP_EM).toFixed(4) + 'em,0)';
                    } else {
                        entry.spinning = false;
                        entry.el.classList.remove('is-spinning');
                        entry.strip.textContent = String(entry.value);
                        entry.strip.style.transform = '';
                    }
                }
            });
        }

        _scheduleSettle() {
            this._cancelSettle();
            var self = this;
            // [EN] Zdejmujemy maskę i STRIP_21 dopiero po 120 ms bezruchu — bez skoku ostrości warstwy GPU w klatce lądowania na iOS
            this._settleTimer = setTimeout(function () {
                self._settleTimer = null;
                if (!self._animating) self._settleSpins();
            }, 120);
        }

        _finishAllAnims() {
            this._cancelSettle();
            this._clearCurtain();
            this._clearSwap();
            if (!this._sr) return;
            var anims = typeof this._sr.getAnimations === 'function' ? this._sr.getAnimations() : [];
            for (var i = 0; i < anims.length; i++) {
                try { anims[i].finish(); } catch (_) {}
            }
            this._animating = false;
            this._cleanupAfterAnims(false);
        }

        /** @param {boolean} [keepSpins] */
        _cleanupAfterAnims(keepSpins) {
            this._clearCurtain();
            this._clearSwap();
            var keepWarm = this._isWarm();
            var toDelete = [];
            this._entries.forEach(function (entry, k) {
                entry.flipAnim = null;
                entry.spinAnim = null;
                if (entry.exiting) {
                    if (entry.el.parentNode) entry.el.parentNode.removeChild(entry.el);
                    toDelete.push(k);
                } else if (!keepSpins && entry.spinning && entry.strip) {
                    if (keepWarm) {
                        entry.strip.style.transform = 'translate3d(0,' + (-Number(entry.value) * STEP_EM).toFixed(4) + 'em,0)';
                    } else {
                        entry.spinning = false;
                        entry.el.classList.remove('is-spinning');
                        entry.strip.textContent = String(entry.value);
                        entry.strip.style.transform = '';
                    }
                }
            });
            for (var i = 0; i < toDelete.length; i++) this._entries.delete(toDelete[i]);
        }

        /**
         * [EN] Pionowa wymiana całego wyniku w stylu NumberFlow (np. zwykła liczba ↔ notacja naukowa · 10ⁿ, zwykła ↔ √):
         *      stary zapis schodzi w górę/dół dokładnie z miejsca, w którym stał (0.0 px przesunięcia przed ruchem),
         *      a nowy wjeżdża z przeciwnej strony na tej samej krzywej sprężyny — zero przelotu cyfr przez ekran.
         * @param {any} prevData @param {any} nextData @param {boolean} animate @param {number} trend
         */
        _swapWhole(prevData, nextData, animate, trend) {
            var self = this;
            var ghost = null;
            var oldRect = null;
            if (animate && this._root) {
                var oldCs = getComputedStyle(this);
                oldRect = this._root.getBoundingClientRect();
                ghost = /** @type {HTMLElement} */ (this._root.cloneNode(true));
                var stale = ghost.querySelectorAll('.nf-exit,.nf-swap-exit');
                for (var si = 0; si < stale.length; si++) stale[si].remove();
                var curts = ghost.querySelectorAll('.is-curtain');
                for (var ci = 0; ci < curts.length; ci++) curts[ci].classList.remove('is-curtain');
                ghost.className = 'nf-swap-exit';
                ghost.removeAttribute('role');
                ghost.removeAttribute('aria-label');
                ghost.setAttribute('aria-hidden', 'true');
                ghost.style.fontSize = oldCs.fontSize;
                ghost.style.letterSpacing = oldCs.letterSpacing;
            }
            if (typeof nextData._beforeMutate === 'function') nextData._beforeMutate();
            this._finishAllAnims();
            this._entries.clear();
            var secNames = ['pre', 'integer', 'fraction', 'post'];
            for (var s = 0; s < secNames.length; s++) {
                var nm = secNames[s];
                if (this._secs[nm]) this._secs[nm].textContent = '';
                this._fillSection(nm, nextData[nm] || []);
            }
            if (!animate || !ghost || !oldRect || !this._root) return;

            var contentRect = this._root.getBoundingClientRect();
            var extraL = Math.max(0, Math.ceil(contentRect.left - oldRect.left) + 2);
            var extraR = Math.max(0, Math.ceil(oldRect.right - contentRect.right) + 2);
            if (extraL > 0) this._root.style.setProperty('--nf-sw-l', extraL + 'px');
            if (extraR > 0) this._root.style.setProperty('--nf-sw-r', extraR + 'px');
            // [EN] Pionowa maska zanikania (jak .nf-reel) + wspólny skok 1.05× wysokości: stary zapis wyjeżdża
            //      za krawędź maski, a nowy wjeżdża tuż za nim — dwa pełne napisy nigdy nie nakładają się na siebie.
            this._root.classList.add('is-swapping');
            var maskRect = this._root.getBoundingClientRect();
            ghost.style.left = (oldRect.left - maskRect.left).toFixed(1) + 'px';
            ghost.style.top = (oldRect.top - maskRect.top).toFixed(1) + 'px';
            this._root.appendChild(ghost);
            this._swapGhost = ghost;

            var tCfg = this.transformTiming || { duration: 650, easing: DEFAULT_SPRING };
            var oCfg = this.opacityTiming || { duration: Math.round((tCfg.duration || 650) * 0.5), easing: 'ease-out' };
            var dur = tCfg.duration || 650;
            var ease = safeEasing(tCfg.easing);
            var opEase = safeEasing(oCfg.easing || 'ease-out');
            var dir = trend || (Number(nextData.value || 0) >= Number(prevData.value || 0) ? 1 : -1);
            var stepPx = Math.max(12, Math.max(oldRect.height, contentRect.height) * 1.05);
            var enterY = (dir > 0 ? stepPx : -stepPx).toFixed(1) + 'px';
            var exitY = (dir > 0 ? -stepPx : stepPx).toFixed(1) + 'px';
            var moveTiming = { duration: dur, easing: ease };
            var moveOutTiming = { duration: dur, easing: ease, fill: /** @type {FillMode} */ ('forwards') };
            var opOutTiming = { duration: Math.max(90, Math.round(dur * 0.55)), easing: opEase, fill: /** @type {FillMode} */ ('forwards') };
            var opInTiming = { duration: Math.max(90, Math.round(dur * 0.55)), easing: opEase };

            /** @type {Animation[]} */
            var anims = [
                ghost.animate([{ opacity: 1 }, { opacity: 0 }], opOutTiming),
                ghost.animate([{ transform: 'translate3d(0,0,0)' }, { transform: 'translate3d(0,' + exitY + ',0)' }], moveOutTiming)
            ];
            var targets = [this._secs.pre, this._clipEl, this._secs.post];
            for (var ti = 0; ti < targets.length; ti++) {
                var el = targets[ti];
                if (!el || !el.childNodes.length) continue;
                anims.push(el.animate([{ opacity: 0 }, { opacity: 1 }], opInTiming));
                anims.push(el.animate([{ transform: 'translate3d(0,' + enterY + ',0)' }, { transform: 'translate3d(0,0,0)' }], moveTiming));
            }
            this._swapAnims = anims;

            var gen = ++this._animGen;
            if (!this._animating) {
                this._animating = true;
                this.dispatchEvent(new Event('animationsstart'));
            }
            Promise.all(anims.map(function (a) { return a.finished.catch(function () {}); })).then(function () {
                if (gen !== self._animGen) return;
                self._clearSwap();
                self._animating = false;
                self._scheduleSettle();
                self.dispatchEvent(new Event('animationsfinish'));
            });
        }

        /** @param {any} nextData */
        _update(nextData) {
            this._cancelSettle();
            this._clearSwap();
            var prevData = this._data;
            this._data = nextData;
            if (this._root) this._root.setAttribute('aria-label', String(nextData.valueAsString || ''));

            var animate = this._canAnimate();
            var trend = typeof this.trend === 'function'
                ? this.trend(Number(prevData.value || 0), Number(nextData.value || 0))
                : Number(this.trend || 0);
            if (nextData._swap) {
                this._swapWhole(prevData, nextData, animate, trend);
                return;
            }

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

            // 1. READ BEFORE: live visual viewport left of every entry, local coords ONLY for exiting entries,
            //    live curtain edge, and live mid-flight spin row (only for already-spinning digits).
            /** @type {Map<string, { left: number, localLeft?: number, localRight?: number, localTop?: number }>} */
            var beforePos = new Map();
            /** @type {Map<string, number>} */
            var beforeSpinIdx = new Map();
            var prevClipLeft = 0;
            if (animate) {
                if (this._clipEl) prevClipLeft = this._clipEl.getBoundingClientRect().left;
                var selfSecs = this._secs;
                var stepPx = 0;
                this._entries.forEach(function (entry, k) {
                    if (entry.exiting) return;
                    var r = entry.el.getBoundingClientRect();
                    if (!nextKeys.has(k)) {
                        var parentW = selfSecs[entry.sec] ? selfSecs[entry.sec].offsetWidth : 0;
                        beforePos.set(k, {
                            left: r.left,
                            localLeft: entry.el.offsetLeft,
                            localRight: Math.max(0, parentW - entry.el.offsetLeft - entry.el.offsetWidth),
                            localTop: entry.el.offsetTop
                        });
                    } else {
                        beforePos.set(k, { left: r.left });
                    }
                    if (entry.spinning && entry.strip) {
                        if (!stepPx) {
                            var fs = parseFloat(getComputedStyle(entry.strip).fontSize) || 16;
                            stepPx = fs * STEP_EM;
                        }
                        if (stepPx > 0) beforeSpinIdx.set(k, -readTranslateYPx(entry.strip) / stepPx);
                    }
                });
            }

            // 2. WRITE DOM: cancel old horizontal FLIPs + curtain animations before mutating so step 3 reads clean layout targets.
            //    [EN] Najpierw ewentualna zmiana font-size/white-space (po READ BEFORE, przed READ AFTER — 0 ucięcia przy prawej krawędzi!).
            //    [EN] Nie zdejmujemy .is-curtain przed krokiem 4 — podczas szybkiego dopisywania unikamy przebudowy warstwy clip co tap (1-klatkowy skok na iOS).
            if (typeof nextData._beforeMutate === 'function') nextData._beforeMutate();
            if (animate) this._clearCurtain(true);

            /** @type {NFEntry[]} */
            var exitingNow = [];
            /** @type {NFEntry[]} */
            var enteringNow = [];
            /** @type {Array<{ entry: NFEntry, fromIdx: number, toIdx: number }>} */
            var spinningNow = [];
            /** @type {Animation[]} */
            var carryAnims = [];
            /** @type {NFEntry[]} */
            var symbolChanged = [];
            /** @type {NFEntry[]} */
            var liveEntries = [];

            var self = this;
            var toDropSync = [];
            this._entries.forEach(function (entry, k) {
                if (!nextKeys.has(k)) {
                    if (!animate) {
                        cancelAnim(entry.flipAnim);
                        cancelAnim(entry.spinAnim);
                        if (entry.el.parentNode) entry.el.parentNode.removeChild(entry.el);
                        toDropSync.push(k);
                    } else if (!entry.exiting) {
                        var bp = beforePos.get(k);
                        cancelAnim(entry.flipAnim);
                        entry.flipAnim = null;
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
                    } else {
                        if (animate && entry.flipAnim) {
                            cancelAnim(entry.flipAnim);
                            entry.flipAnim = null;
                        }
                        var wasExiting = entry.exiting;
                        if (wasExiting) {
                            entry.exiting = false;
                            entry.el.classList.remove('nf-exit');
                            entry.el.style.left = '';
                            entry.el.style.right = '';
                            entry.el.style.top = '';
                            cancelAnim(entry.spinAnim);
                            entry.spinAnim = null;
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
                                    var startVal = beforeSpinIdx.has(key) ? /** @type {number} */ (beforeSpinIdx.get(key)) : prevNum;
                                    var range = calcSpinRange(startVal, nextNum, trend);
                                    cancelAnim(entry.spinAnim);
                                    entry.spinAnim = null;
                                    if (range) {
                                        if (!entry.spinning) {
                                            entry.spinning = true;
                                            entry.el.classList.add('is-spinning');
                                            entry.strip.textContent = STRIP_21;
                                        }
                                        entry.strip.style.transform = 'translate3d(0,' + (-range.toIdx * STEP_EM) + 'em,0)';
                                        spinningNow.push({ entry: entry, fromIdx: range.fromIdx, toIdx: range.toIdx });
                                    }
                                } else {
                                    cancelAnim(entry.spinAnim);
                                    entry.spinAnim = null;
                                    if (this._isWarm() && entry.spinning) {
                                        entry.strip.style.transform = 'translate3d(0,' + (-nextNum * STEP_EM).toFixed(4) + 'em,0)';
                                    } else {
                                        entry.spinning = false;
                                        entry.el.classList.remove('is-spinning');
                                        entry.strip.textContent = String(nextNum);
                                        entry.strip.style.transform = '';
                                    }
                                }
                            } else if (animate && entry.spinAnim && entry.spinAnim.playState === 'running') {
                                // [EN] Cyfra się nie zmieniła, ale wciąż kończy wcześniejszy obrót — nie przerywamy i czekamy z cleanupem
                                carryAnims.push(entry.spinAnim);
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

            // 3. READ AFTER: single batch of getBoundingClientRect() on clean target layout before any .animate()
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
            var growLeft = (this._clipEl && prevClipLeft) ? (prevClipLeft - this._clipEl.getBoundingClientRect().left) : 0;

            // [EN] Kurtyna clip+counter-slide jest potrzebna TYLKO gdy po lewej jedzie prefiks (−, √, $):
            //      przy gołej liczbie dodatniej (6 → 64 → 645) nic nie stoi z lewej, więc bez niej unikamy
            //      dwóch przeciwstawnych warstw CALayer (+gx/−gx) i ścinania wchodzącej cyfry na iOS WebKit!
            var hasPre = !!(nextData.pre && nextData.pre.length);
            var wantCurtain = !!(hasPre && this._clipEl && this._numEl && growLeft > 1);
            if (this._clipEl) this._clipEl.classList.toggle('is-curtain', wantCurtain);
            if (!flips.length && !spinningNow.length && !enteringNow.length && !exitingNow.length && !symbolChanged.length && !wantCurtain) {
                if (!this._animating) this._scheduleSettle();
                return;
            }

            // 4. ANIMATE (100% GPU compositor: translate3d + opacity, composite: 'replace' — zero CPU style/paint in flight!)
            var tCfg = this.transformTiming || { duration: 650, easing: DEFAULT_SPRING };
            var sCfg = this.spinTiming || tCfg;
            var oCfg = this.opacityTiming || { duration: Math.round((tCfg.duration || 650) * 0.5), easing: 'ease-out' };

            var moveTiming = {
                duration: tCfg.duration || 650,
                easing: safeEasing(tCfg.easing)
            };
            var spinTiming = {
                duration: sCfg.duration || tCfg.duration || 650,
                easing: safeEasing(sCfg.easing || tCfg.easing)
            };
            var opInTiming = {
                duration: oCfg.duration || 300,
                easing: safeEasing(oCfg.easing || 'ease-out')
            };
            var opOutTiming = {
                duration: Math.max(80, Math.round((tCfg.duration || 650) * 0.42)),
                easing: safeEasing(oCfg.easing || 'ease-out'),
                fill: /** @type {FillMode} */ ('forwards')
            };
            var moveOutTiming = {
                duration: moveTiming.duration,
                easing: moveTiming.easing,
                fill: /** @type {FillMode} */ ('forwards')
            };

            /** @type {Animation[]} */
            var anims = carryAnims.slice();
            // [EN] Dwuwarstwowa kurtyna GPU przy rozszerzaniu w lewo: .nf-clip (overflow: clip) jedzie +growLeft→0
            //      dokładnie razem ze znakiem „−”, a .nf-num jedzie −growLeft→0 — 0 Paintów na CPU, 0 przesunięcia baseline!
            if (wantCurtain && this._clipEl && this._numEl) {
                var gx = growLeft.toFixed(2);
                var cAnim = this._clipEl.animate(
                    [{ transform: 'translate3d(' + gx + 'px,0,0)' }, { transform: 'translate3d(0,0,0)' }],
                    moveTiming
                );
                var nAnim = this._numEl.animate(
                    [{ transform: 'translate3d(-' + gx + 'px,0,0)' }, { transform: 'translate3d(0,0,0)' }],
                    moveTiming
                );
                this._curtainAnims.push(cAnim, nAnim);
                anims.push(cAnim, nAnim);
            }
            for (var fi = 0; fi < flips.length; fi++) {
                var f = flips[fi];
                var fAnim = f.entry.el.animate(
                    [{ transform: 'translate3d(' + f.dx.toFixed(2) + 'px,0,0)' }, { transform: 'translate3d(0,0,0)' }],
                    moveTiming
                );
                f.entry.flipAnim = fAnim;
                anims.push(fAnim);
            }
            for (var spI = 0; spI < spinningNow.length; spI++) {
                var spItem = spinningNow[spI];
                if (spItem.entry.strip) {
                    var sAnim = spItem.entry.strip.animate(
                        [
                            { transform: 'translate3d(0,' + (-spItem.fromIdx * STEP_EM).toFixed(4) + 'em,0)' },
                            { transform: 'translate3d(0,' + (-spItem.toIdx * STEP_EM).toFixed(4) + 'em,0)' }
                        ],
                        spinTiming
                    );
                    spItem.entry.spinAnim = sAnim;
                    anims.push(sAnim);
                }
            }
            var enterDelta = (trend || 1) > 0 ? 0.38 : -0.38;
            var opInFast = {
                duration: Math.max(80, Math.round((tCfg.duration || 650) * 0.42)),
                easing: safeEasing(oCfg.easing || 'ease-out')
            };
            for (var ei = 0; ei < enteringNow.length; ei++) {
                var ent = enteringNow[ei];
                anims.push(ent.el.animate([{ opacity: 0 }, { opacity: 1 }], opInFast));
                // [EN] Wejście nowej cyfry: przesuw o ±0.38em wokół pozycji spoczynkowej (obsługuje też rozgrzany STRIP_21)
                if (ent.isDigit && ent.strip && !ent.spinAnim) {
                    var baseEm = ent.spinning ? (-Number(ent.value) * STEP_EM) : 0;
                    var eSlide = ent.strip.animate(
                        [
                            { transform: 'translate3d(0,' + (baseEm + enterDelta).toFixed(4) + 'em,0)' },
                            { transform: 'translate3d(0,' + baseEm.toFixed(4) + 'em,0)' }
                        ],
                        moveTiming
                    );
                    ent.spinAnim = eSlide;
                    anims.push(eSlide);
                }
            }
            var exitY = (trend || 1) > 0 ? '-0.38em' : '0.38em';
            for (var xi = 0; xi < exitingNow.length; xi++) {
                var ex = exitingNow[xi];
                anims.push(ex.el.animate([{ opacity: 1 }, { opacity: 0 }], opOutTiming));
                // [EN] Lustrzana symetria z enteringNow: wychodząca cyfra jedzie w pionie o ±0.38em (działa też gdy strip czeka na settle)
                if (ex.isDigit) {
                    anims.push(ex.el.animate(
                        [{ transform: 'translate3d(0,0,0)' }, { transform: 'translate3d(0,' + exitY + ',0)' }],
                        moveOutTiming
                    ));
                }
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
                self._cleanupAfterAnims(true);
                self._scheduleSettle();
                self.dispatchEvent(new Event('animationsfinish'));
            });
        }
    }

    customElements.define('number-flow', NumberFlowElement);
})();
