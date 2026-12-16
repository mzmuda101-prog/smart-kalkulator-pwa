// @ts-check
/* ============================================================
 * ResultFlow (v1.09.55): wynik-wzór (MathLive) żyje jak liczby w NumberFlow.
 * - Każdy znak rysunku dostaje własny <span class="rf-c">; kreski ułamka/√, nawiasy i <svg> są osobnymi kawałkami.
 * - Stary i nowy rysunek dopasowujemy po kolei (LCS) po kluczu: miejsce w strukturze (licznik, mianownik, potęga…)
 *   + znak; liczba (ciąg cyfr) to jedna jednostka bez wartości w kluczu, więc „3” w potędze spotyka „4” w potędze.
 * - Liczba, która zmieniła wartość, jedzie jak licznik NumberFlow: cyfry od prawej (od lewej przy dopisywaniu),
 *   taśma 0–9 przez kolejne wartości, w górę gdy rośnie, w dół gdy maleje; nowe cyfry wchodzą ±0,38 em, stare wychodzą.
 * - Ten sam znak dojeżdża na nowe miejsce (FLIP translate + scale od bieżącej pozycji — przerywalne, bez kolejki),
 *   litera albo słowo (cos → sin) podmienione w miejscu przenika się jak symbol w NumberFlow z lekkim dojazdem z boku:
 *   stare gaśnie szybciej, pod spodem, odjeżdżając w lewo, nowe wjeżdża z prawej chwilę później — obok siebie, nie jedno na drugim.
 *   Symbol, który dochodzi albo znika, przenika się z dojazdem od strony sąsiada, do którego przylega.
 * - Znikające znaki gra stary rysunek nałożony pod spodem jako duch (aria-hidden), sprzątany po końcu animacji.
 * - Czas i sprężyna jak liczby (--nf-base-ms / --nf-speed, nf-bridge); tylko transform i opacity.
 * ============================================================ */
(function (root) {
    'use strict';
    var REDUCED = typeof matchMedia === 'function' ? matchMedia('(prefers-reduced-motion: reduce)') : null;
    var MAX_TOK = 400; // [EN] powyżej: bez dopasowania (LCS n·m), sama podmiana
    var STEP_EM = 1.55; // [EN] wiersz taśmy jak w nf-engine (maska 0,32 em nie łapie sąsiednich cyfr)
    var STRIP = '0\n1\n2\n3\n4\n5\n6\n7\n8\n9\n0\n1\n2\n3\n4\n5\n6\n7\n8\n9\n0';
    var SLIDE_EM = 0.38;
    var NUDGE_EM = 0.3; // [EN] poziomy dojazd symbolu (więcej wjeżdża na sąsiadów: nawias, minus — klatki 2026-12-16)

    /** @typedef {{ el: HTMLElement, kind: string, txt: string, path: string }} Tok */
    /** @typedef {{ toks: number[], key: string, num: string, word?: string }} Unit  toks = indeksy kawałków; num = cyfry liczby albo ''; word = nazwa funkcji */
    /** @typedef {{ left: number, top: number, width: number, height: number }} Box */
    /** @typedef {{ p: number, trend: number }} Spin  widoczna pozycja taśmy (0..20, ułamkowa) w chwili zdjęcia */

    /** Owija każdy znak liścia tekstowego we własny span (raz na rysunek). @param {Element} ink */
    function splitChars(ink) {
        if (/** @type {any} */ (ink)._rfSplit) return;
        var doc = ink.ownerDocument, texts = /** @type {Text[]} */ ([]);
        var w = doc.createTreeWalker(ink, 4 /* SHOW_TEXT */);
        for (var n = w.nextNode(); n; n = w.nextNode()) texts.push(/** @type {Text} */ (n));
        texts.forEach(function (t) {
            var p = t.parentElement;
            if (!p || p.closest('svg') || isDelim(p)) return;
            var s = (t.data || '').replace(/​/g, '');
            if (!s.trim()) return;
            var frag = doc.createDocumentFragment();
            for (var i = 0; i < s.length; i++) {
                var c = doc.createElement('span');
                c.className = 'rf-c';
                c.textContent = s.charAt(i);
                frag.appendChild(c);
            }
            p.replaceChild(frag, t);
        });
        /** @type {any} */ (ink)._rfSplit = true;
    }
    /** @param {Element} el */
    function isDelim(el) {
        var cl = el.classList;
        return cl.contains('ML__sqrt-sign') || ((cl.contains('ML__open') || cl.contains('ML__close')) && !cl.contains('ML__nulldelimiter'));
    }
    /** Miejsce w strukturze: numer wiersza w każdym ML__vlist po drodze (licznik ≠ mianownik ≠ potęga ≠ indeks). @param {Element} el @param {Element} ink */
    function pathOf(el, ink) {
        var out = '';
        for (var a = el; a && a !== ink; a = /** @type {Element} */ (a.parentElement)) {
            var p = a.parentElement;
            if (p && p.classList.contains('ML__vlist')) out = Array.prototype.indexOf.call(p.children, a) + '.' + out;
        }
        return out;
    }
    /** Kawałki rysunku w kolejności DOM i jednostki do dopasowania (liczba = jedna jednostka). @param {Element} ink */
    function parse(ink) {
        splitChars(ink);
        /** @type {Tok[]} */
        var toks = [];
        (function walk(/** @type {Element} */ parent) {
            for (var c = parent.firstElementChild; c; c = c.nextElementSibling) {
                var kind = '', txt = '';
                if (c.tagName.toLowerCase() === 'svg') kind = 's';
                else if (isDelim(c)) { kind = 'd'; txt = (c.textContent || '').trim(); }
                else if (c.classList.contains('rf-c')) { kind = 'c'; txt = (c.firstChild && c.firstChild.nodeValue) || ''; } // [EN] bez tekstu taśmy
                else if (c.classList.contains('rf-reel')) continue;
                else if (!c.firstElementChild && /-line\b/.test(c.className)) kind = 'b';
                else { walk(c); continue; }
                toks.push({ el: /** @type {HTMLElement} */ (c), kind: kind, txt: txt, path: pathOf(c, ink) });
            }
        })(ink);
        /** @type {Unit[]} */
        var units = [];
        for (var i = 0; i < toks.length; i++) {
            var t = toks[i];
            if (t.kind === 'c' && /\d/.test(t.txt)) {
                var u = { toks: [i], key: t.path + '|n', num: t.txt };
                while (i + 1 < toks.length && toks[i + 1].kind === 'c' && /\d/.test(toks[i + 1].txt) && toks[i + 1].path === t.path &&
                    toks[i + 1].el.parentElement === t.el.parentElement) { i++; u.toks.push(i); u.num += toks[i].txt; }
                units.push(u);
            } else if (t.kind === 'c' && /[a-z]/i.test(t.txt) && t.el.nextElementSibling && /** @type {HTMLElement} */ (t.el.nextElementSibling).classList.contains('rf-c')) {
                // [EN] nazwa funkcji (cos, sin, ln, arctg) z jednego liścia = jedno słowo: cos → sin podmienia się w całości, nie literami
                var wd = { toks: [i], key: '', num: '', word: t.txt };
                while (i + 1 < toks.length && toks[i + 1].kind === 'c' && toks[i + 1].el.parentElement === t.el.parentElement) { i++; wd.toks.push(i); wd.word += toks[i].txt; }
                wd.key = t.path + '|w|' + wd.word;
                units.push(wd);
            } else units.push({ toks: [i], key: t.path + '|' + t.kind + '|' + t.txt, num: '' });
        }
        return { toks: toks, units: units };
    }
    /** @param {Element} el @param {DOMRect} ref @returns {Box} */
    function rel(el, ref) {
        var r = el.getBoundingClientRect();
        return { left: r.left - ref.left, top: r.top - ref.top, width: r.width, height: r.height };
    }
    /** Bieżąca (ułamkowa) pozycja taśmy toczącej się cyfry — przerwanie startuje stąd, jak w nf-engine. @param {HTMLElement} el @returns {Spin|null} */
    function readSpin(el) {
        var st = /** @type {any} */ (el)._rfSpin, strip = st && /** @type {HTMLElement|null} */ (el.querySelector('.rf-strip'));
        if (!strip) return null;
        var tr = getComputedStyle(strip).transform, fs = parseFloat(getComputedStyle(el).fontSize) || 16;
        var ty = tr && tr !== 'none' ? new DOMMatrixReadOnly(tr).m42 : -st.to * STEP_EM * fs;
        return { p: -ty / (STEP_EM * fs), trend: st.trend };
    }

    /** Zapamiętuje rysunek przed podmianą (pozycje z bieżącymi transformami — nowy ruch startuje tam, gdzie stary był).
     * @param {HTMLElement|null} ink @param {Element} refEl */
    function snapshot(ink, refEl) {
        if (!ink || (REDUCED && REDUCED.matches) || typeof ink.animate !== 'function') return null;
        var pr = parse(ink);
        if (!pr.toks.length || pr.toks.length > MAX_TOK) return null;
        var ref = refEl.getBoundingClientRect();
        return {
            ink: ink, toks: pr.toks, units: pr.units, inkBox: rel(ink, ref),
            boxes: pr.toks.map(function (t) { return rel(t.el, ref); }),
            spins: pr.toks.map(function (t) { return t.kind === 'c' ? readSpin(t.el) : null; })
        };
    }

    /** Najdłuższy wspólny podciąg kluczy → pary [i, j]. @param {{key: string}[]} A @param {{key: string}[]} B */
    function lcs(A, B) {
        var n = A.length, m = B.length, W = m + 1, L = new Uint16Array((n + 1) * W);
        for (var i = n - 1; i >= 0; i--) for (var j = m - 1; j >= 0; j--) {
            L[i * W + j] = A[i].key === B[j].key ? L[(i + 1) * W + j + 1] + 1 : Math.max(L[(i + 1) * W + j], L[i * W + j + 1]);
        }
        /** @type {number[][]} */
        var out = [];
        for (i = 0, j = 0; i < n && j < m;) {
            if (A[i].key === B[j].key) { out.push([i, j]); i++; j++; }
            else if (L[(i + 1) * W + j] >= L[i * W + j + 1]) i++;
            else j++;
        }
        return out;
    }
    /** Taśma od pozycji startVal (0..20, ułamkowa) do cyfry next w kierunku trend — kopia calcSpinRange z nf-engine.
     * @param {number} startVal @param {number} next @param {number} trend */
    function spinRange(startVal, next, trend) {
        var curMod = ((startVal % 10) + 10) % 10, rawDiff = next - curMod;
        if (Math.abs(rawDiff) < 0.001 || Math.abs(Math.abs(rawDiff) - 10) < 0.001) return null;
        if (trend > 0) { var up = rawDiff < 0 ? rawDiff + 10 : rawDiff; return { from: 10 + next - up, to: 10 + next }; }
        var dn = rawDiff > 0 ? rawDiff - 10 : rawDiff;
        return { from: next - dn, to: next };
    }
    /** Porównanie liczb zapisanych cyframi (bez przepełnienia przy długich). @param {string} a @param {string} b */
    function cmpNum(a, b) {
        a = a.replace(/^0+(?=\d)/, ''); b = b.replace(/^0+(?=\d)/, '');
        return a.length !== b.length ? (a.length < b.length ? -1 : 1) : (a < b ? -1 : a > b ? 1 : 0);
    }
    /** Zdejmuje taśmę z cyfry (tekst wraca). @param {HTMLElement} el */
    function dropReel(el) {
        var r = el.querySelector('.rf-reel');
        if (r) r.remove();
        el.classList.remove('rf-spin');
        /** @type {any} */ (el)._rfSpin = null;
    }

    var api = {
        snapshot: snapshot, play: play, _lcs: lcs, _spinRange: spinRange
    };
    var _ghost = /** @type {HTMLElement|null} */ (null), _gen = 0;

    /**
     * Po podmianie (albo zmianie rozmiaru) rysunku: ruch, toczenie i przenikanie tylko tego, co się zmieniło.
     * @param {ReturnType<typeof snapshot>} snap @param {HTMLElement} ink @param {HTMLElement} host pole wyniku (rodzic ink, position: relative)
     * @param {Element} refEl @param {{ ms: number, easing: string }} timing
     */
    function play(snap, ink, host, refEl, timing) {
        if (!snap || (REDUCED && REDUCED.matches)) return;
        // [EN] ten sam rysunek po zmianie rozmiaru: zdejmij stary ruch i taśmy, zanim zmierzysz
        ink.getAnimations({ subtree: true }).forEach(function (a) { a.cancel(); });
        ink.querySelectorAll('.rf-spin').forEach(function (e) { dropReel(/** @type {HTMLElement} */ (e)); });
        var nw = parse(ink), B = nw.toks;
        if (B.length > MAX_TOK) return;
        var A = snap.toks, ref = refEl.getBoundingClientRect();
        var nb = B.map(function (t) { return rel(t.el, ref); }); // [EN] najpierw wszystkie odczyty, potem zapisy i animacje
        var pairs = lcs(snap.units, nw.units);
        var whole = pairs.length < 0.5 * Math.max(snap.units.length, nw.units.length); // [EN] inny wynik: przenikanie całości, bez latania przypadkowych par
        if (whole) pairs = [];

        var ms = timing.ms, ease = timing.easing;
        var move = { duration: ms, easing: ease };
        var fadeIn = { duration: Math.round(ms * 0.48), easing: 'ease-out', fill: /** @type {FillMode} */ ('backwards') };
        var fadeOut = { duration: Math.max(80, Math.round(ms * 0.42)), easing: 'ease-out', fill: /** @type {FillMode} */ ('forwards') };
        // [EN] podmiana symbolu: stare gaśnie w 0,3 czasu, nowe startuje po 0,12 — oba naraz widać tylko przez krótką chwilę i słabo
        var swapIn = { duration: Math.round(ms * 0.48), delay: Math.round(ms * 0.12), easing: 'ease-out', fill: /** @type {FillMode} */ ('backwards') };
        var swapOut = { duration: Math.max(60, Math.round(ms * 0.3)), easing: 'ease-out', fill: /** @type {FillMode} */ ('forwards') };
        var moveOut = { duration: ms, easing: ease, fill: /** @type {FillMode} */ ('forwards') };

        /** @type {{ j: number, i: number, ob?: Box, spin?: {from: number, to: number, trend: number}, swap?: boolean }[]} */
        var moves = []; // [EN] nowy kawałek j przyjeżdża z miejsca starego i
        /** @type {{ j: number, slide: number }[]} */
        var enters = [];
        /** @type {Record<number, { j: number, slide: number, dx?: number, dy?: number, nx?: number, swap?: boolean }>} */
        var exits = {}; // [EN] stary kawałek i znika (w duchu), jadąc o dx/dy tam, gdzie stoi jego następca
        var usedOld = new Uint8Array(A.length), usedNew = new Uint8Array(B.length);
        /** @param {number} i @param {number} j @param {any} [extra] */
        function pair(i, j, extra) { usedOld[i] = 1; usedNew[j] = 1; moves.push(Object.assign({ j: j, i: i }, extra || {})); }

        pairs.forEach(function (p) {
            var ua = snap.units[p[0]], ub = nw.units[p[1]];
            if (!ub.num) return ua.toks.forEach(function (oi, k) { pair(oi, ub.toks[k]); }); // [EN] ten sam klucz = ten sam znak albo słowo
            var trend = cmpNum(ub.num, ua.num);
            // [EN] klucze cyfr jak nf-engine: od prawej (miejsca dziesiętne), od lewej przy dopisywaniu/kasowaniu na końcu
            var left = ub.num.indexOf(ua.num) === 0 || ua.num.indexOf(ub.num) === 0;
            var na = ua.toks.length, nbn = ub.toks.length, k;
            for (k = 0; k < Math.max(na, nbn); k++) {
                var ia = left ? k : na - 1 - k, jb = left ? k : nbn - 1 - k;
                if (ia >= 0 && ia < na && jb >= 0 && jb < nbn) {
                    var oi = ua.toks[ia], nj = ub.toks[jb], sp = snap.spins[oi];
                    var start = sp ? sp.p : +A[oi].txt, dir = trend || (sp ? sp.trend : 1);
                    var r = spinRange(start, +B[nj].txt, dir);
                    pair(oi, nj, r ? { spin: { from: r.from, to: r.to, trend: dir } } : null);
                } else if (jb >= 0 && jb < nbn) enters.push({ j: ub.toks[jb], slide: (trend || 1) * SLIDE_EM });
                else if (ia >= 0 && ia < na) { usedOld[ua.toks[ia]] = 1; exits[ua.toks[ia]] = { j: -1, slide: -(trend || 1) * SLIDE_EM }; }
            }
        });
        // [EN] litera podmieniona w miejscu: niedopasowane znaki między tymi samymi kotwicami, w tej samej części wzoru
        if (!whole) {
            var ai = 0, bj = 0;
            pairs.concat([[snap.units.length, nw.units.length]]).forEach(function (p) {
                var oi = ai, nj = bj;
                while (oi < p[0] && nj < p[1]) {
                    var ua = snap.units[oi], ub = nw.units[nj], ta = A[ua.toks[0]], tb = B[ub.toks[0]];
                    if (!ua.num && !ub.num && !ua.word === !ub.word && ta.kind === 'c' && tb.kind === 'c' && ta.path === tb.path) {
                        var o0 = snap.boxes[ua.toks[0]], n0 = nb[ub.toks[0]];
                        // [EN] słowo za słowo: wszystkie litery jadą razem z miejsca starego słowa (jedno przesunięcie dla całości)
                        ub.toks.forEach(function (j) {
                            usedNew[j] = 1;
                            var b = nb[j];
                            moves.push({ j: j, i: -1, swap: true, ob: { left: b.left + o0.left - n0.left, top: b.top + o0.top - n0.top, width: b.width, height: b.height } });
                        });
                        ua.toks.forEach(function (i) {
                            usedOld[i] = 1;
                            exits[i] = { j: -1, slide: 0, swap: true, nx: -NUDGE_EM, dx: n0.left - o0.left, dy: n0.top - o0.top };
                        });
                        oi++; nj++;
                    } else if (p[0] - oi > p[1] - nj) oi++;
                    else nj++;
                }
                ai = p[0] + 1; bj = p[1] + 1;
            });
        }
        B.forEach(function (t, j) {
            if (!usedNew[j] && !enters.some(function (e) { return e.j === j; })) enters.push({ j: j, slide: whole || !/\d/.test(t.txt) ? 0 : SLIDE_EM });
        });
        A.forEach(function (t, i) {
            if (!usedOld[i] && !exits[i]) exits[i] = { j: -1, slide: whole || !/\d/.test(t.txt) ? 0 : -SLIDE_EM };
        });

        // [EN] zapisy: taśmy dla toczonych cyfr (tekst pod spodem przezroczysty, taśma absolutna — linia bazowa stoi)
        var doc = ink.ownerDocument;
        moves.forEach(function (mv) {
            if (!mv.spin) return;
            var el = B[mv.j].el, reel = doc.createElement('span'), strip = doc.createElement('span');
            reel.className = 'rf-reel'; strip.className = 'rf-strip'; strip.textContent = STRIP;
            reel.appendChild(strip); el.appendChild(reel); el.classList.add('rf-spin');
            /** @type {any} */ (el)._rfSpin = mv.spin;
        });
        var gen = ++_gen;
        // [EN] na czas ruchu bez ucinania (znaki dojeżdżają spoza węższego pola) — tylko gdy wynik się mieści, inaczej przewijanie zostaje
        host.classList.toggle('rf-anim', ink.scrollWidth <= host.clientWidth + 1);

        moves.forEach(function (mv) {
            var t = B[mv.j], n = nb[mv.j], o = mv.ob || snap.boxes[mv.i];
            var sx = 1, sy = 1;
            if (t.kind === 'c') sx = sy = n.height > 0.5 ? o.height / n.height : 1;
            else { sx = n.width > 0.5 ? o.width / n.width : 1; sy = n.height > 0.5 ? o.height / n.height : 1; }
            var dx = o.left - n.left, dy = o.top - n.top;
            if (mv.spin) {
                var strip = /** @type {HTMLElement} */ (t.el.querySelector('.rf-strip'));
                strip.animate([
                    { transform: 'translateY(' + (-mv.spin.from * STEP_EM).toFixed(4) + 'em)' },
                    { transform: 'translateY(' + (-mv.spin.to * STEP_EM).toFixed(4) + 'em)' }
                ], { duration: ms, easing: ease, fill: 'forwards' });
            }
            if (mv.swap) t.el.animate([{ opacity: 0 }, { opacity: 1 }], swapIn);
            var nx = mv.swap ? NUDGE_EM : 0;
            if (!nx && Math.abs(dx) < 0.3 && Math.abs(dy) < 0.3 && Math.abs(sx - 1) < 0.01 && Math.abs(sy - 1) < 0.01) return;
            t.el.animate([
                { transform: 'translate(calc(' + dx.toFixed(2) + 'px + ' + nx + 'em),' + dy.toFixed(2) + 'px) scale(' + sx + ',' + sy + ')' },
                { transform: 'none' }
            ], move);
        });
        // [EN] szwy jak w NumberFlow: nowe i znikające kawałki jadą razem z sąsiadami (przesunięcie z położenia między
        //      najbliższym dopasowanym z lewej i z prawej), więc „2·” rozsuwa „=” i „cos”, zamiast wyrosnąć na nich
        /** @type {(number[]|null)[]} */
        var offN = B.map(function () { return null; }), offO = A.map(function () { return null; });
        moves.forEach(function (mv) {
            var o = mv.ob || snap.boxes[mv.i], n = nb[mv.j];
            offN[mv.j] = [o.left - n.left, o.top - n.top];
            if (!mv.ob) offO[mv.i] = [n.left - o.left, n.top - o.top];
        });
        /** @param {(number[]|null)[]} off @param {Box[]} bx @param {number} k @returns {number[]} */
        function seam(off, bx, k) {
            var a = k - 1, b = k + 1;
            while (a >= 0 && !off[a]) a--;
            while (b < off.length && !off[b]) b++;
            var pa = a >= 0 ? off[a] : null, pb = b < off.length ? off[b] : null;
            var side = pa ? -1 : pb ? 1 : 0; // [EN] strona sąsiada, do którego kawałek przylega (lewy ma pierwszeństwo)
            if (!pa || !pb) return (pa || pb || [0, 0]).concat(side);
            var w = bx[b].left - bx[a].left, f = w > 1 ? Math.min(1, Math.max(0, (bx[k].left - bx[a].left) / w)) : 0.5;
            return [pa[0] + (pb[0] - pa[0]) * f, pa[1] + (pb[1] - pa[1]) * f, side];
        }
        enters.forEach(function (e) {
            var t = B[e.j];
            t.el.animate([{ opacity: 0 }, { opacity: 1 }], fadeIn);
            if (whole) return;
            var d = seam(offN, nb, e.j), nx = !e.slide && (t.kind === 'c' || t.kind === 'd') ? d[2] * NUDGE_EM : 0;
            var from = 'translate(calc(' + d[0].toFixed(2) + 'px + ' + nx + 'em),calc(' + d[1].toFixed(2) + 'px + ' + e.slide + 'em))' + (t.kind === 'b' ? ' scaleX(0.3)' : '');
            t.el.animate([{ transform: from }, { transform: 'none' }], move);
        });
        if (!whole) Object.keys(exits).forEach(function (k) {
            var ex = exits[+k];
            if (ex.dx !== undefined) return;
            var d = seam(offO, snap.boxes, +k), t = A[+k];
            ex.dx = d[0]; ex.dy = d[1];
            if (!ex.slide && (t.kind === 'c' || t.kind === 'd')) ex.nx = d[2] * NUDGE_EM; // [EN] symbol wychodzi w stronę sąsiada
        });

        // [EN] sprzątanie po końcu ruchu (nie na zegarze — wolny telefon albo spowolnione animacje nie ucinają w locie)
        var done = function () {
            if (gen !== _gen) return; // [EN] przerwane nowym wynikiem — sprząta następne
            host.classList.remove('rf-anim');
            ink.querySelectorAll('.rf-spin').forEach(function (e) { dropReel(/** @type {HTMLElement} */ (e)); });
            if (_ghost) { _ghost.remove(); _ghost = null; }
        };
        var settle = function () {
            Promise.all(host.getAnimations({ subtree: true }).map(function (a) { return a.finished.catch(function () {}); })).then(done);
        };
        // [EN] duch starego rysunku: widać tylko znikające znaki
        var gone = Object.keys(exits);
        if (snap.ink === ink || !gone.length) return settle();
        if (_ghost) _ghost.remove();
        var hostBox = rel(host, ref), old = snap.ink;
        old.getAnimations({ subtree: true }).forEach(function (a) { a.cancel(); });
        old.querySelectorAll('.rf-spin').forEach(function (e) { dropReel(/** @type {HTMLElement} */ (e)); });
        var g = doc.createElement('div');
        g.className = 'rf-ghost';
        g.setAttribute('aria-hidden', 'true');
        old.style.position = 'absolute';
        old.style.left = (snap.inkBox.left - hostBox.left) + 'px';
        old.style.top = (snap.inkBox.top - hostBox.top) + 'px';
        g.appendChild(old);
        host.appendChild(g);
        _ghost = g;
        gone.forEach(function (k) {
            var i = +k, ex = exits[i], t = A[i], tr = 'translate(calc(' + (ex.dx || 0).toFixed(2) + 'px + ' + (ex.nx || 0) + 'em),calc(' + (ex.dy || 0).toFixed(2) + 'px + ' + ex.slide + 'em))';
            t.el.style.visibility = 'visible';
            if (tr !== 'translate(calc(0.00px + 0em),calc(0.00px + 0em))') t.el.animate([{ transform: 'none' }, { transform: tr }], moveOut);
            t.el.animate([{ opacity: 1 }, { opacity: 0 }], ex.swap ? swapOut : fadeOut);
        });
        settle();
    }

    if (typeof module !== 'undefined' && module.exports) module.exports = api;
    if (root) /** @type {any} */ (root).MATM0_RESULT_FLOW = api;
})(typeof window !== 'undefined' ? window : null);
