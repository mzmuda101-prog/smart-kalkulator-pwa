// @ts-check
/* ============================================================
 * [EN] Bridge between Smart Kalkulator formatted strings and our compositor-only
 *      <number-flow> engine (js/nf-engine.js).
 *      Single source of truth for:
 *      - parsing Polish/symbolic single-number strings into NumberFlow Data
 *      - proportional speed scaling via CSS --nf-base-ms / --nf-speed
 *      - synchronized sibling FLIP (e.g. „Kroki” / „Rozpisz” / „≈”)
 * ============================================================ */
(function (root) {
    'use strict';

    var DEFAULT_BASE_MS = 650;
    // [EN] Critically-damped spring (ω=9.22) znormalizowana do [0,1] bez 11-krotnego schodka .9989→1 na końcu
    var SPRING_EASING = 'linear(0,.005,.0187,.0394,.0655,.0958,.1292,.1648,.2018,.2396,.2777,.3157,.3533,.39,.4258,.4605,.4939,.526,.5567,.5859,.6137,.6401,.665,.6885,.7106,.7314,.7509,.7692,.7863,.8023,.8172,.8311,.8441,.8561,.8673,.8777,.8874,.8963,.9046,.9122,.9193,.9259,.9319,.9375,.9427,.9475,.9518,.9559,.9596,.963,.9662,.9691,.9718,.9742,.9765,.9785,.9804,.9822,.9838,.9852,.9866,.9878,.9889,.99,.9909,.9918,.9926,.9933,.994,.9946,.9952,.9957,.9961,.9966,.9969,.9973,.9976,.9979,.9982,.9984,.9987,.9989,.9991,.9992,.9994,.9995,.9997,.9998,.9999,1)';
    var FALLBACK_EASING = 'cubic-bezier(0.22, 1, 0.36, 1)';
    var SUPPORTS_LINEAR = (function () {
        try {
            if (typeof document === 'undefined' || !document.createElement) return false;
            var a = document.createElement('div').animate({ opacity: [0, 1] }, { duration: 1, easing: 'linear(0, 1)' });
            a.cancel();
            return true;
        } catch (_) {
            return false;
        }
    })();
    function _safeEasing(easing) {
        if (!easing) return SUPPORTS_LINEAR ? SPRING_EASING : FALLBACK_EASING;
        if (!SUPPORTS_LINEAR && String(easing).indexOf('linear(') === 0) return FALLBACK_EASING;
        return easing;
    }
    var SINGLE_RE = /^([≈$€£¥₴₹\s]*)([−+-])?(\s*)(?:(\d*)([√∛∜]))?(\d+(?:[\s\u00a0\u202f]\d{3})*)(?:([.,])(\d+))?(?:(\s*[·×]\s*10)([⁻⁺⁰¹²³⁴⁵⁶⁷⁸⁹]+))?([^0-9]*)$/;
    var POST_OK_RE = /^(?:$|[\s\u00a0\u202f%°′″€$£¥₴₹‰])/;
    var SUP_MAP = { '⁰': '0', '¹': '1', '²': '2', '³': '3', '⁴': '4', '⁵': '5', '⁶': '6', '⁷': '7', '⁸': '8', '⁹': '9', '⁻': '-', '⁺': '+' };
    // [EN] Czysty ułamek matematyczny (−1/8, 3/4, 1 1/2, √2/2, 2√3/5, π/2, 1/e⁶): bez jednostek (km/h), dat i równań
    var FRAC_PART_RE = /^(?:\d+(?:[\u00a0\u202f]\d{3})*(?:[.,]\d+)?|(?:\d*)?(?:[√∛∜]\d+|[πe][⁻⁺⁰¹²³⁴⁵⁶⁷⁸⁹]*))$/;
    var FRAC_RE = /^([≈\s]*)([−+-])?(\s*)(?:(\d+(?:[\s\u00a0\u202f]\d{3})*)(\s+))?([^/\s]+)\/([^/\s]+)$/;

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
            return Math.max(80, Math.min(1800, Math.round(base / spd)));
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
        var sciBase = m[9] || '';
        var sciExp = m[10] || '';
        var postRaw = m[11] || '';
        if (!intRaw || !POST_OK_RE.test(postRaw)) return null;

        var counts = {};
        function keyOf(type) {
            counts[type] = (counts[type] != null ? counts[type] : -1) + 1;
            return type + ':' + counts[type];
        }

        function pushSpace(arr, str, keyPrefix) {
            for (var si = 0; si < str.length; si++) {
                var sc = str.charAt(si);
                var st = sc === '\u00a0' ? 'group' : 'space';
                arr.push({ type: st, value: sc, key: keyOf(keyPrefix) });
            }
        }

        var pre = [];
        for (var i = 0; i < preRaw.length; i++) {
            var ch = preRaw.charAt(i);
            if (/\s/.test(ch)) pushSpace(pre, ch, 'presep');
            else pre.push({ type: 'prefix', value: ch, key: keyOf('prefix') });
        }
        if (sign) pre.push({ type: 'sign', value: sign, key: keyOf('sign') });
        if (signGap) pushSpace(pre, signGap, 'presep');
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
        if (sciBase) {
            // [EN] Spacje wokół „·” jako osobne części group/space — ta sama szerokość co w zwykłym tekście i w _measureCalcResultWidth
            var sciToks = sciBase.split(/(\s+)/);
            for (var stI = 0; stI < sciToks.length; stI++) {
                var tok = sciToks[stI];
                if (!tok) continue;
                if (/^\s+$/.test(tok)) pushSpace(post, tok, 'postsep');
                else post.push({ type: 'literal', value: tok, key: keyOf('scibase') });
            }
            for (var se = 0; se < sciExp.length; se++) {
                post.push({ type: 'suffix', value: sciExp.charAt(se), key: 'sciexp:' + se });
            }
        }
        if (postRaw) {
            var spMatch = /^([\s\u00a0\u202f]+)(.*)$/.exec(postRaw);
            if (spMatch) {
                pushSpace(post, spMatch[1], 'postsep');
                if (spMatch[2]) post.push({ type: 'suffix', value: spMatch[2], key: keyOf('suffix') });
            } else {
                post.push({ type: 'suffix', value: postRaw, key: keyOf('suffix') });
            }
        }

        var numStr = (sign === '−' || sign === '-' ? '-' : '') + intRaw.replace(/[\s\u00a0\u202f]/g, '') + (fracRaw ? '.' + fracRaw : '');
        var val = parseFloat(numStr);
        if (!isFinite(val)) val = 0;
        if (sciExp) {
            // [EN] Porządek monotoniczny bez przepełnienia float (10^2080 = Infinity): 1e16 stawia każdą notację naukową powyżej zwykłych liczb
            var expStr = '';
            for (var ei = 0; ei < sciExp.length; ei++) expStr += SUP_MAP[sciExp.charAt(ei)] || '';
            var expNum = parseInt(expStr, 10);
            if (isFinite(expNum)) {
                var sgn = (sign === '−' || sign === '-' || val < 0) ? -1 : 1;
                val = sgn * (expNum * 1e16 + Math.abs(val));
            }
        }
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

    /**
     * [EN] Rodzaj zapisu wyniku: 'radical' (√), 'sci' (· 10ⁿ) albo 'plain'.
     *      Między różnymi rodzajami cyfry nie mają wspólnych rzędów (jedności ↔ pierwsza cyfra mantysy),
     *      więc zamiast przelotu cyfr przez ekran robimy pionową wymianę w stylu NumberFlow.
     * @param {any} data
     */
    function _formatKind(data) {
        if (!data) return 'plain';
        if (data.pre && data.pre.some(function (/** @type {any} */ p) { return p.type === 'radical'; })) return 'radical';
        if (data.post && data.post.some(function (/** @type {any} */ p) { return p.key && p.key.indexOf('scibase:') === 0; })) return 'sci';
        return 'plain';
    }

    /**
     * [EN] Klucze cyfr całości względem poprzedniej liczby (ten sam klucz = ta sama cyfra: toczy się i dojeżdża).
     *      Zwykle od prawej (rzędy: 999 → 1000 toczy się jak licznik), ale gdy nowa liczba to stara z dopisanymi albo
     *      skasowanymi cyframi na końcu (pisanie 4646 → 46464), od lewej: stare cyfry tylko się przesuwają, wchodzi/schodzi
     *      sama zmieniona cyfra — inaczej po każdym klawiszu kręciły się wszystkie (Mateusz 2026-12-09).
     * @param {any} prev @param {any} next @param {any} nf
     */
    function alignIntegerKeys(prev, next, nf) {
        var isDigit = function (/** @type {any} */ p) { return p.type === 'integer'; };
        var pd = (prev.integer || []).filter(isDigit), nd = (next.integer || []).filter(isDigit);
        if (!pd.length || !nd.length) return;
        var ps = pd.map(function (/** @type {any} */ p) { return p.value; }).join(''), ns = nd.map(function (/** @type {any} */ p) { return p.value; }).join('');
        // [EN] Dopasowanie od lewej (dopisywanie/kasowanie 4646 ↔ 46464) tylko w tym samym formacie bez zmiany ułamka
        //      i przy różnicy ≤2 cyfr — inaczej 280 204 032 → 2,399849 · 10⁹⁴ zostawiłoby lewe „2” w miejscu zamiast parować jedności.
        var samePlainInt = _formatKind(prev) === _formatKind(next) && !(prev.fraction && prev.fraction.length) && !(next.fraction && next.fraction.length) && Math.abs(nd.length - pd.length) <= 2;
        var off = samePlainInt && ps !== ns && (ns.indexOf(ps) === 0 || ps.indexOf(ns) === 0) ? 0 : nd.length - pd.length;
        for (var i = 0; i < nd.length; i++) {
            var o = pd[i - off];
            nd[i].key = o ? o.key : 'integer:n' + (nf._nfKeySeq = (nf._nfKeySeq || 0) + 1);
        }
    }

    /**
     * [EN] Parse a pure mathematical fraction (e.g. "-1/8", "1 1/2", "√2/2", "π/2", "1/e⁶").
     *      Returns null for units ("100 km/h"), dates ("12/05/2026"), equations, or multi-line strings.
     */
    function parseFraction(text) {
        var s = String(text == null ? '' : text);
        if (!s || s.indexOf('\n') >= 0 || s.indexOf('/') < 0) return null;
        var m = FRAC_RE.exec(s);
        if (!m) return null;
        var num = m[6], den = m[7];
        if (!FRAC_PART_RE.test(num) || !FRAC_PART_RE.test(den)) return null;
        return {
            pre: m[1] || '',
            sign: m[2] || '',
            signGap: m[3] || '',
            whole: m[4] || '',
            wholeGap: m[5] || '',
            num: num,
            den: den,
            valueAsString: s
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
        var timing = { duration: dur, easing: _safeEasing(SPRING_EASING) };
        for (var i = 0; i < saved.length; i++) {
            var s = saved[i][0];
            if (!s.isConnected || s.hidden || typeof s.animate !== 'function') continue;
            if (s._nfSibAnim) { try { s._nfSibAnim.cancel(); } catch (_) {} s._nfSibAnim = null; }
            var nr = s.getBoundingClientRect();
            if (nr.width <= 0) continue;
            var dx = saved[i][1] - nr.left;
            if (Math.abs(dx) >= 0.5) {
                s._nfSibAnim = s.animate(
                    [{ transform: 'translate3d(' + dx.toFixed(2) + 'px,0,0)' }, { transform: 'translate3d(0,0,0)' }],
                    timing
                );
            }
        }
    }

    function _findFlows(el) {
        if (!el) return [];
        var out = [];
        for (var i = 0; i < el.childNodes.length; i++) {
            var n = el.childNodes[i];
            if (n.nodeType === 1 && n.tagName === 'NUMBER-FLOW') out.push(n);
            else if (n.nodeType === 3 && n.nodeValue === '\n') continue;
            else return [];
        }
        return out;
    }

    function _createFlow(el) {
        var nf = /** @type {any} */ (document.createElement('number-flow')); // [EN] własny element (number-flow) z polami spoza HTMLElement
        nf.respectMotionPreference = true;
        if (el.id === 'calcResult' || el.id === 'npTotalVal') nf.willChange = true;
        nf.animated = false;
        return nf;
    }

    function _findFrac(el) {
        if (!el || el.childNodes.length !== 1) return null;
        var n = el.firstChild;
        return (n && n.nodeType === 1 && n.classList && n.classList.contains('nf-frac')) ? n : null;
    }

    function _setFracPart(slotEl, hostEl, text, animate) {
        var d = parseData(text);
        if (!d) {
            slotEl.textContent = text;
            return;
        }
        var nf = slotEl.firstChild && slotEl.firstChild.nodeType === 1 && slotEl.firstChild.tagName === 'NUMBER-FLOW' ? slotEl.firstChild : null;
        var created = false;
        if (!nf) {
            slotEl.textContent = '';
            nf = _createFlow(hostEl);
            slotEl.appendChild(nf);
            created = true;
        } else if (nf.textContent === d.valueAsString) {
            return;
        }
        applyTiming(nf, hostEl);
        nf.textContent = d.valueAsString;
        nf.animated = !created && animate;
        nf.data = d;
    }

    function _setFracPre(preEl, hostEl, frac, animate) {
        var head = frac.pre + frac.sign + frac.signGap + frac.whole;
        if (!frac.whole) {
            preEl.textContent = head;
            return;
        }
        var d = parseData(head);
        if (!d) {
            preEl.textContent = head + frac.wholeGap;
            return;
        }
        var nf = preEl.firstChild && preEl.firstChild.nodeType === 1 && preEl.firstChild.tagName === 'NUMBER-FLOW' ? preEl.firstChild : null;
        var created = false;
        if (!nf) {
            preEl.textContent = '';
            nf = _createFlow(hostEl);
            preEl.appendChild(nf);
            preEl.appendChild(document.createTextNode(frac.wholeGap));
            created = true;
        } else {
            if (preEl.childNodes.length !== 2 || preEl.lastChild.nodeValue !== frac.wholeGap) {
                while (preEl.childNodes.length > 1) preEl.removeChild(preEl.lastChild);
                preEl.appendChild(document.createTextNode(frac.wholeGap));
            }
            if (nf.textContent === d.valueAsString) return;
        }
        applyTiming(nf, hostEl);
        nf.textContent = d.valueAsString;
        nf.animated = !created && animate;
        nf.data = d;
    }

    function _syncFraction(el, frac, animate, siblings) {
        var saved = animate ? captureSiblings(siblings) : null;
        var wrap = _findFrac(el);
        var created = false;
        var oldBarW = 0;
        if (wrap) {
            if (el.textContent === frac.valueAsString) return 0;
            var oldLine = wrap.querySelector('.nf-frac-bar-line');
            if (animate && oldLine) oldBarW = oldLine.getBoundingClientRect().width;
        } else {
            el.textContent = '';
            wrap = document.createElement('span');
            wrap.className = 'nf-frac';
            var preEl = document.createElement('span');
            preEl.className = 'nf-frac-pre';
            var stackEl = document.createElement('span');
            stackEl.className = 'nf-frac-stack';
            var numEl = document.createElement('span');
            numEl.className = 'nf-frac-num';
            var barEl = document.createElement('span');
            barEl.className = 'nf-frac-bar';
            var slashEl = document.createElement('span');
            slashEl.className = 'nf-frac-bar-slash';
            slashEl.textContent = '/';
            var lineEl = document.createElement('span');
            lineEl.className = 'nf-frac-bar-line';
            lineEl.setAttribute('aria-hidden', 'true');
            barEl.appendChild(slashEl);
            barEl.appendChild(lineEl);
            var denEl = document.createElement('span');
            denEl.className = 'nf-frac-den';
            stackEl.appendChild(numEl);
            stackEl.appendChild(barEl);
            stackEl.appendChild(denEl);
            wrap.appendChild(preEl);
            wrap.appendChild(stackEl);
            el.appendChild(wrap);
            created = true;
        }
        var dur = readMs(el, DEFAULT_BASE_MS);
        var preNode = wrap.querySelector('.nf-frac-pre');
        var numNode = wrap.querySelector('.nf-frac-num');
        var denNode = wrap.querySelector('.nf-frac-den');
        var lineNode = wrap.querySelector('.nf-frac-bar-line');
        _setFracPre(preNode, el, frac, !created && animate);
        _setFracPart(numNode, el, frac.num, !created && animate);
        _setFracPart(denNode, el, frac.den, !created && animate);
        if (animate && lineNode && typeof lineNode.animate === 'function') {
            var fracEase = _safeEasing(SPRING_EASING);
            if (created) {
                // [EN] Kreska ułamkowa wyjeżdża z lewej na GPU, licznik i mianownik rozsuwają się wokół niej
                lineNode.animate(
                    [{ transform: 'scaleX(0)' }, { transform: 'scaleX(1)' }],
                    { duration: Math.round(dur * 0.72), easing: fracEase, composite: 'replace' }
                );
                if (numNode && typeof numNode.animate === 'function') {
                    numNode.animate(
                        [{ opacity: 0, transform: 'translate3d(0,0.2em,0)' }, { opacity: 1, transform: 'translate3d(0,0,0)' }],
                        { duration: Math.round(dur * 0.65), easing: fracEase, composite: 'replace' }
                    );
                }
                if (denNode && typeof denNode.animate === 'function') {
                    denNode.animate(
                        [{ opacity: 0, transform: 'translate3d(0,-0.2em,0)' }, { opacity: 1, transform: 'translate3d(0,0,0)' }],
                        { duration: Math.round(dur * 0.65), easing: fracEase, composite: 'replace' }
                    );
                }
                if (preNode && preNode.textContent && typeof preNode.animate === 'function') {
                    preNode.animate(
                        [{ opacity: 0 }, { opacity: 1 }],
                        { duration: Math.round(dur * 0.48), easing: 'ease-out', composite: 'replace' }
                    );
                }
            } else if (oldBarW > 1) {
                var newBarW = lineNode.getBoundingClientRect().width;
                if (newBarW > 1 && Math.abs(oldBarW - newBarW) >= 1) {
                    lineNode.animate(
                        [{ transform: 'scaleX(' + (oldBarW / newBarW).toFixed(4) + ')' }, { transform: 'scaleX(1)' }],
                        { duration: dur, easing: fracEase, composite: 'replace' }
                    );
                }
            }
        }
        if (saved && saved.length) animateSiblings(saved, el, dur);
        return dur;
    }

    function isAvailable() {
        return typeof customElements !== 'undefined' && !!customElements.get('number-flow');
    }

    /**
     * [EN] Update container `el` with official <number-flow> (1 line, scientific notation, or 2-line wrapped digits).
     *      Keeps `nf.textContent = line` in unslotted light DOM so `el.textContent` stays verbatim.
     *      Returns animation duration (ms) if rendered via <number-flow>, or 0/false if caller should fall back to static markup.
     */
    function sync(el, nextText, opts) {
        if (!el || !isAvailable()) return false;
        var raw = String(nextText == null ? '' : nextText);
        var o = opts || {};
        var animate = o.animate !== false && !_reducedMotion();

        // [EN] Ułamek piętrowy w wyniku kalkulatora (v1.07.19): kreska wyjeżdża z lewej, licznik/mianownik toczą się przez <number-flow>
        if (o.fractions && raw.indexOf('/') >= 0) {
            var frac = parseFraction(raw);
            if (frac) {
                if (typeof o.beforeMutate === 'function') o.beforeMutate();
                return _syncFraction(el, frac, animate, o.siblings);
            }
        }

        // [EN] Wynik 2-liniowy (duża liczba złamana na '\n'): dwa <number-flow> rozdzielone '\n' —
        //      ten sam silnik toczenia bez przełączania na stary kod, textContent zostaje 100% wierne.
        if (raw.indexOf('\n') >= 0) {
            var lines = raw.split('\n');
            if (lines.length !== 2) return false;
            var d1 = parseData(lines[0]);
            var d2 = parseData(lines[1]);
            if (!d1 || !d2) return false;
            var savedM = animate ? captureSiblings(o.siblings) : null;
            var existingM = _findFlows(el);
            var nf1 = existingM[0] || null;
            var nf2 = existingM[1] || null;
            var nf1New = false;
            var nf2New = false;
            if (!nf1) {
                el.textContent = '';
                nf1 = _createFlow(el);
                el.appendChild(nf1);
                nf1New = true;
            }
            if (!nf2) {
                // [EN] Przejście 1 linia → 2 linie: górny <number-flow> zostaje w DOM i toczy się płynnie, dolny dopinamy po '\n'
                while (el.childNodes.length > 1) el.removeChild(el.lastChild);
                el.appendChild(document.createTextNode('\n'));
                nf2 = _createFlow(el);
                el.appendChild(nf2);
                nf2New = true;
            } else if (nf1.textContent === d1.valueAsString && nf2.textContent === d2.valueAsString) {
                return 0;
            }
            var durM = applyTiming(nf1, el);
            applyTiming(nf2, el);
            if (typeof o.beforeMutate === 'function') d1._beforeMutate = o.beforeMutate;
            nf1.textContent = d1.valueAsString;
            nf1.animated = !nf1New && animate;
            nf1.data = d1;
            if (nf1New && typeof o.beforeMutate === 'function') o.beforeMutate();
            nf2.textContent = d2.valueAsString;
            nf2.animated = !nf2New && animate;
            nf2.data = d2;
            if (nf2New && animate && typeof nf2.animate === 'function') {
                nf2.animate(
                    [{ opacity: 0, transform: 'translate3d(0,0.22em,0)' }, { opacity: 1, transform: 'translate3d(0,0,0)' }],
                    { duration: Math.round(durM * 0.6), easing: 'ease-out' }
                );
            }
            if (savedM && savedM.length) animateSiblings(savedM, el, durM);
            return durM;
        }

        var data = parseData(raw);
        if (!data) return false;
        var saved = animate ? captureSiblings(o.siblings) : null;
        var existing = _findFlows(el);
        var nf = existing[0] || null;
        var createdNow = false;
        var seededPrev = false;
        if (existing.length > 1) {
            // [EN] Przejście 2 linie → 1 linia: zostawiamy górny <number-flow>, żeby płynnie toczył się dalej
            while (el.childNodes.length > 1) el.removeChild(el.lastChild);
        }
        if (!nf) {
            if (typeof o.beforeMutate === 'function') o.beforeMutate();
            var prevData = animate && o.prevText ? parseData(o.prevText) : null;
            // [EN] Nie tocz między różnymi formatami (978 ↔ √3, zwykła ↔ · 10ⁿ) przy pierwszym montażu
            if (prevData && _formatKind(prevData) !== _formatKind(data)) prevData = null;
            el.textContent = '';
            nf = _createFlow(el);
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
        }
        var dur = applyTiming(nf, el);
        if (!createdNow && typeof o.beforeMutate === 'function') data._beforeMutate = o.beforeMutate;
        if (nf.data) alignIntegerKeys(nf.data, data, nf);
        // [EN] Unslotted light DOM: invisible visually (shadowRoot has no <slot>),
        //      while keeping el.textContent === nextText verbatim for copy/fit/tests.
        nf.textContent = data.valueAsString;
        nf.animated = (!createdNow || seededPrev) && animate;
        nf.data = data;
        // [EN] Pierwsza cyfra z pustego ekranu ("" → "6"): lekki wjazd na GPU zamiast nagłego pojawienia (bez toczenia od 0).
        if (createdNow && !seededPrev && o.enterFirst && !_reducedMotion() && typeof nf.animate === 'function') {
            nf.animate(
                [{ opacity: 0, transform: 'translate3d(0,0.24em,0)' }, { opacity: 1, transform: 'translate3d(0,0,0)' }],
                { duration: 170, easing: 'cubic-bezier(0.23, 1, 0.32, 1)', composite: 'replace' }
            );
        }
        if (saved && saved.length) animateSiblings(saved, el, dur);
        return dur;
    }

    var api = {
        DEFAULT_BASE_MS: DEFAULT_BASE_MS,
        SPRING_EASING: SPRING_EASING,
        readMs: readMs,
        safeEasing: _safeEasing,
        parseData: parseData,
        parseFraction: parseFraction,
        formatKind: _formatKind,
        alignIntegerKeys: alignIntegerKeys,
        applyTiming: applyTiming,
        captureSiblings: captureSiblings,
        animateSiblings: animateSiblings,
        isAvailable: isAvailable,
        sync: sync
    };
    if (root) root.MATM0_NF = api;
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : this));
