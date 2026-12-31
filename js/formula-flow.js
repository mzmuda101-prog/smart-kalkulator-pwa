// @ts-check
/* ============================================================
 * FormulaFlow (2026-12-08, wydanie 3 — fizyka iOS/Photomath): rysunek wzoru (MathLive) zmienia się płynnie i naturalnie.
 * - Krzywa startowa cubic-bezier(0.25, 0.1, 0.25, 1) (łagodny start, płynny środek, miękkie wyhamowanie), a w szybkiej
 *   serii wpisów (<= 170 ms) krzywa podtrzymująca pęd cubic-bezier(0.22, 0.61, 0.36, 1) bez zatrzymywania w locie.
 * - Czas skaluje się łagodnie z dystansem zmiany (240–340 ms): pojedynczy znak jedzie spokojnie, duży skok (ułamek,
 *   zagnieżdżony √, lim) przyspiesza proporcjonalnie do odległości.
 * - Nowo dopisana cyfra/litera wewnątrz liścia (64 → 646) wchodzi delikatnym pojawieniem w miejscu (opacity 0→1 +
 *   scale 0.92→1, 190 ms) zsynchronizowanym z doganianiem daszka/kreski.
 * - Rozciągane znaki (√, nawiasy (), moduł |…|, klamra {) są pojedynczymi klockami d:*, więc płynnie rosną w pionie
 *   i poziomie nawet gdy MathLive przełączy ML__delim-size1 → size3 → delim-mult / <svg>.
 * ============================================================ */
(function (root) {
    'use strict';
    var EASE_FRESH = 'cubic-bezier(0.25, 0.1, 0.25, 1)'; // [EN] krzywa iOS/Photomath: łagodny start, miękkie lądowanie
    var EASE_BURST = 'cubic-bezier(0.22, 0.61, 0.36, 1)'; // [EN] w szybkiej serii podtrzymuje pęd zamiast zwalniać do zera
    var MS_MIN = 240;
    var MS_MAX = 340;
    var MS_ENTER = 190;
    var BURST_GAP_MS = 170;
    var MAX_ANIM = 64;
    var REDUCED = typeof matchMedia === 'function' ? matchMedia('(prefers-reduced-motion: reduce)') : null;
    var SIDES = ['Top', 'Right', 'Bottom', 'Left'];
    var _lastPlayTs = 0;

    /** @typedef {{ left: number, top: number, width: number, height: number }} Box */
    /** @param {Element} ink */
    function inkScale(ink) {
        var st = /** @type {HTMLElement} */ (ink).style;
        return /** @type {any} */ (ink)._fxScale || (st ? parseFloat(st.getPropertyValue('--fx-scale')) : 0) || 1;
    }
    /** @param {DOMRect} r @param {DOMRect} inkRect @returns {Box} */
    function relBox(r, inkRect) {
        return {
            left: r.left - inkRect.left,
            top: r.top - inkRect.top,
            width: r.width,
            height: r.height
        };
    }
    /** Czas dopasowany do skali przesunięcia/rozciągnięcia: mały ruch spokojny, duży automatycznie żwawszy.
     * @param {number} dist @returns {number} */
    function durFor(dist) {
        return Math.round(Math.min(MS_MAX, Math.max(MS_MIN, 220 + dist * 0.75)));
    }
    /** Czy element ma wyłącznie tekst i ewentualne chwilowe owijki .ff-ch (z szybkiego wpisywania). @param {Element} el */
    function isTextLeaf(el) {
        var hasText = false;
        for (var n = el.firstChild; n; n = n.nextSibling) {
            if (n.nodeType === 3) {
                if ((/** @type {Text} */ (n).data || '').replace(/\u200b/g, '').trim()) hasText = true;
            } else if (n.nodeType === 1 && /** @type {Element} */ (n).classList.contains('ff-ch')) {
                hasText = true;
            } else {
                return false;
            }
        }
        return hasText;
    }
    /** Czyta tekst liścia (włącznie z chwilowymi owijkami .ff-ch). @param {Element} el */
    function leafText(el) {
        return (el.textContent || '').replace(/\u200b/g, '').trim();
    }
    /** Rozpoznaje rozciągany znak/ogranicznik MathLive jako jeden kawałek (niezależnie od rozmiaru size1..4 / delim-mult / svg).
     * @param {Element} c @returns {string|null} */
    function delimKind(c) {
        var cl = c.classList;
        if (!cl || !cl.length) return null;
        if (cl.contains('ML__nulldelimiter')) return null;
        if (cl.contains('ML__sqrt-sign')) return 'd:sqrt';
        if (cl.contains('ML__open')) return 'd:open';
        if (cl.contains('ML__close')) return 'd:close';
        if (c.closest('.calc-brace') && (cl.contains('ML__delim-mult') || cl.contains('ML__delim-size4') || cl.contains('ML__delim-size3'))) {
            return 'd:brace';
        }
        return null;
    }
    /** Czy element (albo jego ::before/::after) maluje coś: widoczne tło lub obramowanie. @param {Element} el */
    function paints(el) {
        var pes = [null, '::before', '::after'];
        for (var i = 0; i < pes.length; i++) {
            var cs = getComputedStyle(el, pes[i]);
            if (pes[i] && (cs.content === 'none' || cs.content === 'normal')) continue;
            var bg = cs.backgroundColor;
            if (bg && bg !== 'transparent' && !/^rgba\(.*,\s*0\)$/.test(bg)) return true; // [EN] tylko kanał alfa = 0 (rgb(0, 0, 0) to czerń)
            for (var k = 0; k < SIDES.length; k++) {
                if (parseFloat(cs.getPropertyValue('border-' + SIDES[k].toLowerCase() + '-width')) > 0 &&
                    cs.getPropertyValue('border-' + SIDES[k].toLowerCase() + '-style') !== 'none') return true;
            }
        }
        return false;
    }
    /** Najbliższy węzeł [data-id] z drzewa MATM0_FTREE (stabilne id między klatkami). @param {Element} el */
    function dataIdHost(el) {
        return el.closest('[data-id]');
    }
    /** Najbliższy węzeł [data-at] z pominięciem nie-liściowych owijek [data-scope]. @param {Element} el */
    function dataAtHost(el) {
        var at = el.closest('[data-at]');
        while (at && at.hasAttribute('data-scope') && at.querySelector('[data-at]')) {
            at = at.parentElement ? at.parentElement.closest('[data-at]') : null;
        }
        return at;
    }
    /** Kawałki rysunku, które nie zawierają się w sobie (inaczej przesunięcia by się dodawały). @param {Element} ink */
    function pieces(ink) {
        /** @type {{el: HTMLElement, id: string|null, idOrd: number, a: number|null, kind: string, ord: number, txt?: string}[]} */
        var out = [];
        /** @type {Record<string, number>} */
        var seen = {};
        /** @type {Record<string, number>} */
        var seenId = {};
        /** @param {Element} el @param {string} kind @param {string} [txt] */
        function add(el, kind, txt) {
            var idEl = dataIdHost(el), id = idEl ? idEl.getAttribute('data-id') : null;
            var at = dataAtHost(el), a = at ? +(at.getAttribute('data-at') || '').split('-')[0] : null;
            var k = a + '|' + kind;
            seen[k] = (seen[k] || 0) + 1;
            var idOrd = 0;
            if (id) {
                var ik = id + '|' + kind;
                seenId[ik] = (seenId[ik] || 0) + 1;
                idOrd = seenId[ik];
            }
            out.push({ el: /** @type {HTMLElement} */ (el), id: id, idOrd: idOrd, a: a, kind: kind, ord: seen[k], txt: txt });
        }
        /** @type {Element[]} */
        var texts = [];
        /** @type {Element[]} */
        var leaves = [];
        (function walk(/** @type {Element} */ parent) {
            for (var c = parent.firstElementChild; c; c = c.nextElementSibling) {
                if (c.tagName.toLowerCase() === 'svg') { add(c, 's'); continue; }
                var dk = delimKind(c);
                if (dk) {
                    add(c, dk);
                    texts.push(c);
                    continue;
                }
                if (isTextLeaf(c)) {
                    var txt = leafText(c);
                    var host = dataIdHost(c) || dataAtHost(c);
                    // [EN] liść zapisu (12 → 123): ten sam kawałek mimo innego tekstu; operator/nawias: tylko ten sam znak
                    var isTl = !!(host && (host.textContent || '').replace(/\u200b/g, '').trim() === txt);
                    add(c, isTl ? 'tl' : 't:' + txt, isTl ? txt : undefined);
                    texts.push(c);
                    continue;
                }
                if (!c.firstElementChild) { leaves.push(c); continue; }
                // shortcut: malowany pojemnik z treścią (tło okienka □, \boxed) nie jedzie sam — tylko jego treść; dopisać, gdy taki zapis się pojawi
                walk(c);
            }
        })(ink);
        // [EN] najpierw wszystkie odczyty, potem zapisy (display: inline-block przed pomiarem — spójna geometria i zero pomijanej 1. klatki WebKit)
        var inline = texts.filter(function (c) { return getComputedStyle(c).display === 'inline'; });
        leaves.forEach(function (c) {
            var r = c.getBoundingClientRect();
            if ((r.width > 0 || r.height > 0) && paints(c)) add(c, r.width >= r.height ? 'bh' : 'bv');
        });
        inline.forEach(function (c) { /** @type {HTMLElement} */ (c).style.display = 'inline-block'; });
        return out;
    }

    /** Delikatne pojawienie pojedynczego nowo dopisanego znaku wewnątrz liścia (np. 64 → 646).
     * @param {HTMLElement} el @param {string} oldTxt @param {string} newTxt */
    function animateInsertedChars(el, oldTxt, newTxt) {
        if (!oldTxt || !newTxt || newTxt.length <= oldTxt.length) return;
        var insLen = newTxt.length - oldTxt.length;
        if (insLen > 4) return;
        var raw = el.firstChild && el.firstChild.nodeType === 3 && !el.firstChild.nextSibling ? (/** @type {Text} */ (el.firstChild).data || '') : '';
        if (!raw || raw.replace(/\u200b/g, '').trim() !== newTxt) return;
        var lp = 0, ls = 0;
        while (lp < oldTxt.length && oldTxt.charAt(lp) === raw.charAt(lp)) lp++;
        while (ls < oldTxt.length - lp && oldTxt.charAt(oldTxt.length - 1 - ls) === raw.charAt(raw.length - 1 - ls)) ls++;
        if (lp + ls !== oldTxt.length) return;
        var insEnd = raw.length - ls;
        if (insEnd <= lp) return;
        var doc = el.ownerDocument;
        var sp = doc.createElement('span');
        sp.className = 'ff-ch';
        sp.textContent = raw.slice(lp, insEnd);
        el.textContent = '';
        if (lp > 0) el.appendChild(doc.createTextNode(raw.slice(0, lp)));
        el.appendChild(sp);
        if (insEnd < raw.length) el.appendChild(doc.createTextNode(raw.slice(insEnd)));
        var anim = sp.animate(
            [{ opacity: 0, transform: 'scale(0.92)' }, { transform: 'none' }],
            { duration: MS_ENTER, easing: EASE_FRESH }
        );
        var cleanup = function () {
            if (!sp.parentNode) return;
            var parent = sp.parentNode;
            parent.replaceChild(doc.createTextNode(sp.textContent || ''), sp);
            parent.normalize();
        };
        anim.onfinish = cleanup;
        anim.oncancel = cleanup;
    }

    /** Zapamiętuje obecny rysunek przed podmianą. @param {Element|null} ink @param {string} raw */
    function snapshot(ink, raw) {
        if (!ink || (REDUCED && REDUCED.matches) || !ink.firstElementChild) return null;
        var ps = pieces(ink);
        if (!ps.length) return null;
        var inkRect = ink.getBoundingClientRect();
        return {
            raw: String(raw || ''),
            items: ps.map(function (p) {
                return { id: p.id, idOrd: p.idOrd, a: p.a, kind: p.kind, ord: p.ord, txt: p.txt, r: relBox(p.el.getBoundingClientRect(), inkRect) };
            })
        };
    }

    /** Inny układ całego zapisu (dwie linijki ↔ przewijanie, inny rozmiar dwóch linijek, obrót): linijki musiałyby przejechać po sobie,
     *  więc zapis rozjaśnia się od razu na nowym miejscu; bez przesunięć kursor mierzy prawdziwe położenie. @param {HTMLElement} ink */
    function fadeIn(ink) {
        if ((REDUCED && REDUCED.matches) || typeof ink.animate !== 'function') return;
        ink.animate([{ opacity: 0.3 }, { opacity: 1 }], { duration: MS_MIN, easing: EASE_FRESH });
    }

    var _settleTimer = 0;
    /**
     * Po podmianie rysunku: zostające kawałki dojeżdżają, kreski i ograniczniki rozciągają się, nowe znaki miękko wchodzą.
     * @param {ReturnType<typeof snapshot>} snap @param {HTMLElement} ink @param {string} raw @param {{ scale?: number, lines?: boolean, fade?: boolean, onSettle?: () => void }} [opts]
     *   lines: działanie na dwie linijki; fade: cały układ inny (patrz fadeIn)
     */
    function play(snap, ink, raw, opts) {
        if (!snap || !ink || (REDUCED && REDUCED.matches) || typeof ink.animate !== 'function') return;
        opts = opts || {};
        if (opts.fade) { fadeIn(ink); return; }
        var now = typeof performance !== 'undefined' && performance.now ? performance.now() : Date.now();
        var burst = _lastPlayTs > 0 && (now - _lastPlayTs) <= BURST_GAP_MS;
        _lastPlayTs = now;
        var moveEase = burst ? EASE_BURST : EASE_FRESH;

        var a0 = snap.raw, a1 = String(raw || ''), n = Math.min(a0.length, a1.length), pre = 0, suf = 0;
        while (pre < n && a0.charAt(pre) === a1.charAt(pre)) pre++;
        while (suf < n - pre && a0.charAt(a0.length - 1 - suf) === a1.charAt(a1.length - 1 - suf)) suf++;
        var cut = a0.length - suf, shift = a1.length - a0.length;
        /** @type {Record<string, {kind: string, txt?: string, r: Box, used?: boolean}>} */
        var oldById = {};
        /** @type {Record<string, {kind: string, txt?: string, r: Box, used?: boolean}>} */
        var old = {};
        /** @type {{kind: string, txt?: string, r: Box, used?: boolean}[]} */
        var pool = [];
        snap.items.forEach(function (it) {
            var a = it.a, o = { kind: it.kind, txt: it.txt, r: it.r };
            pool.push(o);
            if (it.id) oldById[it.id + '|' + it.kind + '|' + it.idOrd] = o;
            if (a !== null) a = a < pre ? a : (a >= cut ? a + shift : null);
            else a = -1;
            if (a === null) return; // [EN] kawałek z wyciętego/zmienionego miejsca — tylko zapas niżej
            old[(a < 0 ? 'null' : a) + '|' + it.kind + '|' + it.ord] = o;
        });
        var ps = pieces(ink), inkRect = ink.getBoundingClientRect(), s = opts.scale || inkScale(ink);
        var hit = ps.map(function (p) {
            var o = null;
            if (p.id) {
                var byId = oldById[p.id + '|' + p.kind + '|' + p.idOrd];
                if (byId && !byId.used) o = byId;
            }
            if (!o && p.a !== null) {
                var byAt = old[p.a + '|' + p.kind + '|' + p.ord];
                if (byAt && !byAt.used) o = byAt;
            }
            if (!o && !p.id && p.a === null) {
                var byNull = old['null|' + p.kind + '|' + p.ord];
                if (byNull && !byNull.used) o = byNull;
            }
            if (o) o.used = true;
            return o;
        });
        /** Zapas: ten sam znak/kreska bez pary po pozycji (nawias wokół ułamka zmienił grupę) — najbliższy wolny. @param {{el: HTMLElement, kind: string}} p @param {Box} nr */
        function nearest(p, nr) {
            if (p.kind === 'tl') return null; // [EN] liść (cyfry, litery) bez pary to naprawdę nowy wpis — wchodzi
            var best = null, bd = Infinity;
            pool.forEach(function (o) {
                if (o.used || o.kind !== p.kind) return;
                var d = Math.abs(o.r.left - nr.left) + Math.abs(o.r.top - nr.top);
                if (d < bd) { bd = d; best = o; }
            });
            if (best) best.used = true;
            return best;
        }
        // [EN] najpierw wszystkie odczyty, potem animacje: animate() unieważnia styl, więc odczyt po nim liczył styl od nowa
        //      dla każdego kawałka (pomiar scripts/perf 2026-12-11). Kawałki się nie zawierają, więc prostokąty są te same.
        var plan = ps.map(function (p, i) {
            var m = hit[i];
            if (m) return { p: p, m: m, o: m.r, nr: relBox(p.el.getBoundingClientRect(), inkRect) };
            if (p.kind === 'tl') return { p: p, m: null, o: /** @type {Box|null} */ (null), nr: /** @type {Box|null} */ (null) };
            var nr = relBox(p.el.getBoundingClientRect(), inkRect);
            m = nearest(p, nr);
            return { p: p, m: m, o: m ? m.r : null, nr: m ? nr : null };
        });
        /** @type {{el: HTMLElement, box: boolean, oldPiece: boolean, frames: Keyframe[], duration: number, easing: string}[]} */
        var cand = [];
        /** @type {{el: HTMLElement, oldTxt: string, newTxt: string}[]} */
        var charEnters = [];
        var movedOld = 0;
        var maxDur = 0;
        plan.forEach(function (x) {
            var p = x.p, o = x.o, el = p.el;
            var isDelim = p.kind.slice(0, 2) === 'd:';
            var box = p.kind === 'bh' || p.kind === 'bv' || p.kind === 's' || isDelim;
            if (!o) {
                // [EN] nowy kawałek: znaki pojawiają się miękko w miejscu (Photomath), kreski i ograniczniki rosną od krawędzi
                var grow = p.kind === 'bh' ? 'scaleX(0.25)' : (p.kind === 'bv' || isDelim) ? 'scaleY(0.45)' : 'scale(0.92)';
                var durNew = box ? MS_MIN : MS_ENTER;
                cand.push({
                    el: el, box: box, oldPiece: false,
                    frames: [{ opacity: 0, transform: grow }, { transform: 'none' }],
                    duration: durNew,
                    easing: EASE_FRESH
                });
                return;
            }
            if (p.kind === 'tl' && x.m && x.m.txt && p.txt && p.txt.length > x.m.txt.length) {
                charEnters.push({ el: el, oldTxt: x.m.txt, newTxt: p.txt });
            }
            var nr = /** @type {Box} */ (x.nr);
            // [EN] punkt zaczepienia transform-origin: 0 100% (lewy dół) — dla pionowego rozciągania (sy ≠ 1) liczymy dy po dolnej krawędzi
            var dx = (o.left - nr.left) / s;
            // [EN] dwie linijki: kawałek, który przeszedł do innej linijki na drugi brzeg, pojawia się w miejscu zamiast lecieć przez cały zapis
            if (opts.lines && !box && Math.abs(o.top - nr.top) > Math.max(o.height, nr.height) * 0.7 && Math.abs(dx) > 48) {
                cand.push({ el: el, box: false, oldPiece: false, frames: [{ opacity: 0 }, { opacity: 1 }], duration: MS_MIN, easing: EASE_FRESH });
                return;
            }
            var sx = box && nr.width > 0.5 ? o.width / nr.width : 1;
            var sy = box && nr.height > 0.5 ? o.height / nr.height : 1;
            var dy = Math.abs(sy - 1) >= 0.01
                ? ((o.top + o.height) - (nr.top + nr.height)) / s
                : (o.top - nr.top) / s;
            if (Math.abs(dx) < 0.3 && Math.abs(dy) < 0.3 && Math.abs(sx - 1) < 0.01 && Math.abs(sy - 1) < 0.01) return;
            var dist = Math.max(Math.abs(dx), Math.abs(dy), Math.abs(o.width - nr.width) / s, Math.abs(o.height - nr.height) / s);
            var dur = durFor(dist);
            if (dur > maxDur) maxDur = dur;
            movedOld++;
            cand.push({
                el: el, box: box, oldPiece: true,
                frames: [
                    { transform: 'translate(' + dx + 'px,' + dy + 'px) scale(' + sx + ',' + sy + ')' },
                    { transform: 'none' }
                ],
                duration: dur,
                easing: moveEase
            });
        });
        var skipOldText = movedOld > MAX_ANIM;
        var anims = skipOldText ? cand.filter(function (c) { return !c.oldPiece || c.box; }) : cand;
        var moved = 0;
        // [EN] punkt zaczepienia (lewy dół) stoi w CSS (.calc-formula-ink *), nie w klatkach — w klatkach same transform/opacity
        for (var m = 0; m < anims.length; m++) {
            var a = anims[m];
            if (a.oldPiece) moved++;
            a.el.animate(a.frames, { duration: a.duration, easing: a.easing });
        }
        // [EN] miękkie wejście nowo dopisanej cyfry/litery wewnątrz istniejącego liścia (po animacji liścia — zero wpływu na pomiar)
        for (var ci = 0; ci < charEnters.length; ci++) {
            animateInsertedChars(charEnters[ci].el, charEnters[ci].oldTxt, charEnters[ci].newTxt);
        }
        // [EN] po dojechaniu: kursor i podpowiedź liczone jeszcze raz na spoczętym rysunku
        if (moved && opts.onSettle) {
            clearTimeout(_settleTimer);
            _settleTimer = setTimeout(opts.onSettle, (maxDur || MS_MIN) + 30);
        }
    }

    var api = { snapshot: snapshot, play: play, fadeIn: fadeIn };
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
    if (root) /** @type {any} */ (root).MATM0_FORMULA_FLOW = api;
})(typeof window !== 'undefined' ? window : null);
