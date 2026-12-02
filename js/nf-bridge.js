// @ts-check
/* ============================================================
 * [EN] Bridge between Smart Kalkulator formatted strings and official
 *      number-flow v0.6.2 (js/vendor/number-flow.js, MIT).
 *      Single source of truth for:
 *      - parsing Polish/symbolic single-number strings into NumberFlow Data
 *      - proportional speed scaling via CSS --nf-base-ms / --nf-speed
 *      - synchronized sibling FLIP (e.g. „Kroki” / „Rozpisz” / „≈”)
 * ============================================================ */
(function (root) {
    'use strict';

    var DEFAULT_BASE_MS = 650;
    // [EN] Official NumberFlow spring easing (linear()) — smooth physical deceleration, no abrupt snap
    var SPRING_EASING = 'linear(0,.005,.019,.039,.066,.096,.129,.165,.202,.24,.278,.316,.354,.39,.426,.461,.494,.526,.557,.586,.614,.64,.665,.689,.711,.731,.751,.769,.786,.802,.817,.831,.844,.856,.867,.877,.887,.896,.904,.912,.919,.925,.931,.937,.942,.947,.951,.955,.959,.962,.965,.968,.971,.973,.976,.978,.98,.981,.983,.984,.986,.987,.988,.989,.99,.991,.992,.992,.993,.994,.994,.995,.995,.996,.996,.9963,.9967,.9969,.9972,.9975,.9977,.9979,.9981,.9982,.9984,.9985,.9987,.9988,.9989,1)';
    var SINGLE_RE = /^([≈$€£¥₴₹\s]*)([−+-])?(\s*)(?:(\d*)([√∛∜]))?(\d+(?:[\s\u00a0\u202f]\d{3})*)(?:([.,])(\d+))?([^0-9]*)$/;
    var POST_OK_RE = /^(?:$|[\s\u00a0\u202f%°′″€$£¥₴₹‰])/;

    function _parseCssMs(raw, fallback) {
        var m = /^([\d.]+)\s*(m?s)$/i.exec(String(raw || '').trim());
        if (!m) return fallback;
        var v = parseFloat(m[1]) * (m[2].toLowerCase() === 's' ? 1000 : 1);
        return isFinite(v) && v > 0 ? v : fallback;
    }

    /**
     * [EN] Read effective animation duration (ms) from CSS --nf-base-ms / --nf-speed.
     *      Safely clamped to [120, 1800] ms so any future speed slider stays smooth.
     */
    function readMs(el, fallback) {
        var def = fallback || DEFAULT_BASE_MS;
        if (typeof getComputedStyle === 'function' && el && el.isConnected) {
            var cs = getComputedStyle(el);
            var base = _parseCssMs(cs.getPropertyValue('--nf-base-ms'), def);
            var spd = parseFloat(cs.getPropertyValue('--nf-speed'));
            if (!isFinite(spd) || spd <= 0) spd = 1;
            return Math.max(120, Math.min(1800, Math.round(base / spd)));
        }
        return def;
    }

    /**
     * [EN] Convert a single formatted Smart Kalkulator result string into official NumberFlow Data.
     *      Returns null for multi-line (\n), non-numeric, multi-number (dates, 2√2, 8 h 30 min),
     *      or hex/scientific strings so callers can render them cleanly without a digit drum.
     */
    function parseData(text) {
        var s = String(text == null ? '' : text);
        if (!s || s.indexOf('\n') >= 0) return null;
        var m = SINGLE_RE.exec(s);
        if (!m) return null;
        var preRaw = m[1] || '';
        var sign = m[2] || '';
        var signGap = m[3] || '';
        var coefRaw = m[4] || '';
        var radSym = m[5] || '';
        var intRaw = m[6] || '';
        var dec = m[7] || '';
        var fracRaw = m[8] || '';
        var postRaw = m[9] || '';
        if (!intRaw || !POST_OK_RE.test(postRaw)) return null;

        var counts = {};
        function keyOf(type) {
            counts[type] = (counts[type] != null ? counts[type] : -1) + 1;
            return type + ':' + counts[type];
        }

        var pre = [];
        for (var i = 0; i < preRaw.length; i++) {
            var ch = preRaw.charAt(i);
            var pType = /\s/.test(ch) ? 'literal' : 'prefix';
            pre.push({ type: pType, value: ch, key: keyOf(pType) });
        }
        if (sign) pre.push({ type: 'sign', value: sign, key: keyOf('sign') });
        if (signGap) pre.push({ type: 'literal', value: signGap, key: keyOf('literal') });
        if (coefRaw) {
            for (var ci = 0; ci < coefRaw.length; ci++) {
                pre.push({ type: 'coef', value: coefRaw.charAt(ci), key: 'coef:' + (coefRaw.length - 1 - ci) });
            }
        }
        if (radSym) pre.push({ type: 'radical', value: radSym, key: keyOf('radical') });

        // [EN] Integer digits & group separators keyed right-to-left (matches official formatToData)
        var intParts = [];
        for (var j = intRaw.length - 1; j >= 0; j--) {
            var c = intRaw.charAt(j);
            if (c >= '0' && c <= '9') {
                var k = keyOf('integer');
                intParts.unshift({ type: 'integer', value: parseInt(c, 10), key: k, pos: counts.integer });
            } else {
                intParts.unshift({ type: 'group', value: '\u00a0', key: keyOf('group') });
            }
        }

        var fraction = [];
        if (dec) {
            fraction.push({ type: 'decimal', value: dec, key: keyOf('decimal') });
            for (var f = 0; f < fracRaw.length; f++) {
                var fk = keyOf('fraction');
                fraction.push({ type: 'fraction', value: parseInt(fracRaw.charAt(f), 10), key: fk, pos: -1 - counts.fraction });
            }
        }

        var post = [];
        if (postRaw) {
            var spMatch = /^([\s\u00a0\u202f]+)(.*)$/.exec(postRaw);
            if (spMatch) {
                post.push({ type: 'literal', value: spMatch[1], key: keyOf('literal') });
                if (spMatch[2]) post.push({ type: 'suffix', value: spMatch[2], key: keyOf('suffix') });
            } else {
                post.push({ type: 'suffix', value: postRaw, key: keyOf('suffix') });
            }
        }

        var numStr = (sign === '−' || sign === '-' ? '-' : '') + intRaw.replace(/[\s\u00a0\u202f]/g, '') + (fracRaw ? '.' + fracRaw : '');
        var val = parseFloat(numStr);
        if (!isFinite(val)) val = 0;
        if (radSym && val >= 0) {
            var rootVal = radSym === '∛' ? Math.cbrt(val) : (radSym === '∜' ? Math.pow(val, 0.25) : Math.sqrt(val));
            var coefMul = coefRaw ? parseFloat(coefRaw) : 1;
            val = (sign === '−' || sign === '-' ? -1 : 1) * (isFinite(coefMul) ? coefMul : 1) * rootVal;
        }

        return {
            pre: pre,
            integer: intParts,
            fraction: fraction,
            post: post,
            valueAsString: s,
            value: val
        };
    }

    function _reducedMotion() {
        return typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    }

    function applyTiming(nf, hostEl) {
        var dur = readMs(hostEl, DEFAULT_BASE_MS);
        nf.transformTiming = { duration: dur, easing: SPRING_EASING };
        nf.spinTiming = undefined;
        nf.opacityTiming = { duration: Math.round(dur * 0.5), easing: 'ease-out' };
        return dur;
    }

    function captureSiblings(siblings) {
        var saved = [];
        if (!siblings || !siblings.length || _reducedMotion()) return saved;
        for (var i = 0; i < siblings.length; i++) {
            var s = siblings[i];
            if (!s || !s.isConnected || s.hidden) continue;
            var r = s.getBoundingClientRect();
            if (r.width > 0 && r.height > 0) saved.push([s, r.left]);
        }
        return saved;
    }

    function animateSiblings(saved, hostEl, durOverride) {
        if (!saved || !saved.length || _reducedMotion()) return;
        var dur = durOverride || readMs(hostEl, DEFAULT_BASE_MS);
        var timing = { duration: dur, easing: SPRING_EASING, composite: 'accumulate' };
        for (var i = 0; i < saved.length; i++) {
            var s = saved[i][0];
            if (!s.isConnected || s.hidden || typeof s.animate !== 'function') continue;
            var nr = s.getBoundingClientRect();
            if (nr.width <= 0) continue;
            var dx = saved[i][1] - nr.left;
            if (Math.abs(dx) >= 0.5) {
                s.animate(
                    [{ transform: 'translate3d(' + dx.toFixed(2) + 'px,0,0)' }, { transform: 'translate3d(0,0,0)' }],
                    timing
                );
            }
        }
    }

    function _findFlow(el) {
        if (!el || el.childNodes.length !== 1) return null;
        var c = el.firstElementChild;
        return c && c.tagName === 'NUMBER-FLOW' ? c : null;
    }

    function isAvailable() {
        return typeof customElements !== 'undefined' && !!customElements.get('number-flow');
    }

    /**
     * [EN] Update container `el` with official <number-flow> if `nextText` is a single number.
     *      Keeps `nf.textContent = nextText` in unslotted light DOM so `el.textContent` stays verbatim.
     *      Returns true if rendered via <number-flow>, false if caller should fall back to static markup.
     */
    function sync(el, nextText, opts) {
        if (!el || !isAvailable()) return false;
        var data = parseData(nextText);
        if (!data) return false;
        var o = opts || {};
        var animate = o.animate !== false && !_reducedMotion();
        var saved = animate ? captureSiblings(o.siblings) : null;
        var nf = _findFlow(el);
        var createdNow = false;
        var seededPrev = false;
        if (!nf) {
            var prevData = animate && o.prevText ? parseData(o.prevText) : null;
            // [EN] Nie tocz z gołej liczby na pierwiastek (978 → √3) ani odwrotnie przy pierwszym montażu
            if (prevData) {
                var pHasRad = prevData.pre.some(function (p) { return p.type === 'radical'; });
                var nHasRad = data.pre.some(function (p) { return p.type === 'radical'; });
                if (pHasRad !== nHasRad) prevData = null;
            }
            el.textContent = '';
            nf = document.createElement('number-flow');
            nf.respectMotionPreference = true;
            if (el.id === 'calcResult' || el.id === 'npTotalVal') nf.willChange = true;
            nf.animated = false;
            el.appendChild(nf);
            createdNow = true;
            if (prevData) {
                applyTiming(nf, el);
                nf.textContent = prevData.valueAsString;
                nf.data = prevData;
                void nf.offsetWidth; // [EN] zbuduj shadow DOM na starej wartości, by pierwszy przeskok (np. 65 → 585) od razu się toczył
                seededPrev = true;
            }
        } else {
            if (nf.textContent === data.valueAsString) return 0;
            // [EN] Skok między liczbą a pierwiastkiem (978 ↔ √3) na żywym <number-flow>: czysta podmiana bez przelotu cyfr
            var curRad = /[√∛∜]/.test(nf.textContent || '');
            var nextRad = data.pre.some(function (p) { return p.type === 'radical'; });
            if (curRad !== nextRad) animate = false;
        }
        var dur = applyTiming(nf, el);
        // [EN] Unslotted light DOM: invisible visually (shadowRoot has no <slot>),
        //      while keeping el.textContent === nextText verbatim for copy/fit/tests.
        nf.textContent = data.valueAsString;
        nf.animated = (!createdNow || seededPrev) && animate;
        nf.data = data;
        if (saved && saved.length) animateSiblings(saved, el, dur);
        return dur;
    }

    var api = {
        DEFAULT_BASE_MS: DEFAULT_BASE_MS,
        SPRING_EASING: SPRING_EASING,
        readMs: readMs,
        parseData: parseData,
        applyTiming: applyTiming,
        captureSiblings: captureSiblings,
        animateSiblings: animateSiblings,
        isAvailable: isAvailable,
        sync: sync
    };
    if (root) root.MATM0_NF = api;
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : this));
