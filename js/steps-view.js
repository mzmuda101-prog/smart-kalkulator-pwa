// @ts-check
(function () {
    'use strict';
    // Ekran kroków (spec docs/superpowers/specs/2026-12-05-przebudowa-krokow-design.md, 6.7; wzorzec: research/makieta-krokow-3.html).
    // Rysuje Rozwiązanie (js/solution-model.js): karty sposobów, lista albo odtwarzacz, rozwidlenia, „Pokaż przejście”,
    // „Pokaż, jak”, karta reguły pod wzorem, pojęcia w tekście, Dopytaj, sprawdzenie, ściąga. Jedyny renderer kroków w apce.
    // Wzory: zapis kroku → MATM0_TEX.stepToLatex → MathLive (hooks.loadMath). Bez biblioteki (offline bez cache) zostaje tekst.
    // Zdarzenia delegowane na korzeń: „W podręczniku” → „Wróć do kroków” przenosi węzły i wszystko dalej działa.

    const g = /** @type {any} */ (window);
    const EASE_SWAP_MS = 280;
    const HORNER_ARROW = '<svg viewBox="0 0 24 24" width="12" height="12" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M7 17 17 7M8 7h9v9"/></svg>';
    const CHEV = '<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m9 18 6-6-6-6"/></svg>';
    const reduced = () => !!(g.matchMedia && g.matchMedia('(prefers-reduced-motion: reduce)').matches);

    /** @param {string} tag @param {string} [cls] @param {string|null} [text] @returns {HTMLElement} */
    function el(tag, cls, text) {
        const e = document.createElement(tag);
        if (cls) e.className = cls;
        if (text != null) e.textContent = text;
        return e;
    }
    /** @param {string} cls @param {string|null} [text] @returns {HTMLButtonElement} */
    function btn(cls, text) { const b = /** @type {HTMLButtonElement} */ (el('button', cls, text)); b.type = 'button'; return b; }
    /** 1 krok, 2–4 kroki, 5+ kroków @param {number} n */
    function kroki(n) {
        const t = n % 10, h = n % 100;
        return n + (n === 1 ? ' krok' : t >= 2 && t <= 4 && (h < 12 || h > 14) ? ' kroki' : ' kroków');
    }
    /** liczba po polsku @param {number} x */
    function num(x) {
        if (!isFinite(x)) return x > 0 ? '+∞' : x < 0 ? '−∞' : '—';
        const a = Math.abs(x);
        const s = a !== 0 && (a >= 1e9 || a < 1e-5) ? x.toExponential(4).replace('e', ' · 10^').replace('.', ',')
            : x.toLocaleString('pl-PL', { maximumSignificantDigits: 7 });
        return s.replace('-', '−');
    }
    /** zapis bez znaczników (czytnik, tekst zastępczy) @param {string} s */
    const plain = (s) => String(s).replace(/⟪\d+\|/g, '').replace(/[⟦⟧⦃⦄⦅⦆⦇⦈⟪⟫]/g, '').replace(/^↳\d+ /gm, '');
    const isTree = (/** @type {any} */ w) => !!w && typeof w === 'object' && 'drzewo' in w;
    /** tekst wyrażenia z modelu (czytnik, tekst zastępczy) @param {any} w */
    const isCe = (/** @type {any} */ w) => !!w && typeof w === 'object' && 'ce' in w;
    const wyrText = (w) => isTree(w) ? g.MATM0_TREE.treeText(w.drzewo) : isCe(w) ? w.tekst : plain(w.zapis);
    /**
     * reakcja: mhchem (\ce{}) albo gotowy LaTeX (latex: true — stopnie utlenienia nad symbolami, js/chem-ox.js);
     * fragment ⟦…⟧ w kolorze reguły, do stuknięcia jak ⟦…⟧ starych kroków @param {{ce: string, latex?: boolean}} w @param {string} fid
     */
    const ceParts = (w, fid) => {
        /** @type {string[]} */ const out = [];
        String(w.ce).split('\n').forEach((line, i) => {
            if (i) out.push('\n');
            out.push(w.latex ? line.replace(/⟦([^⟧]*)⟧/g, (_m, x) => (fid ? '\\htmlData{formula=' + fid + '}{' + x + '}' : x))
                : '\\ce{' + line.replace(/⟦([^⟧]*)⟧/g, (_m, x) => (fid ? '$\\htmlData{formula=' + fid + '}{' + x + '}$' : '$' + x + '$')) + '}');
        });
        return out;
    };
    /** kawałki LaTeX kroku natywnego: sam stan po kroku; podsumowanie (stwierdzenie z przed) jako „przed = po” @param {any} k @param {string} fid */
    function treeParts(k, fid) {
        const X = g.MATM0_TEX, o = { gdzie: k.zmiana && k.zmiana.gdzie, regułaGdzie: k.regułaGdzie, fid };
        if (k.stwierdzenie && isTree(k.przed) && k.relacja === '=') return [X.treeToLatex(k.przed.drzewo), '=' + X.treeToLatex(k.po.drzewo, o)];
        return [(k.relacja === '→' ? '\\to ' : '') + X.treeToLatex(k.po.drzewo, o)];
    }
    /** [[id|tekst]] → tekst @param {string} s */
    const noConcepts = (s) => String(s).replace(/\[\[([^\]|]+)(?:\|([^\]]*))?\]\]/g, (_m, id, t) => t || id);

    /**
     * tekst z $…$ (LaTeX) i [[pojęcie|tekst]] → zdania z narysowanymi wzorami i pogrubionymi pojęciami
     * @param {HTMLElement} host @param {any} ml MathLive albo null @param {string} text @param {Record<string, any>} [concepts]
     */
    function rich(host, ml, text, concepts) {
        String(text).split('$').forEach((part, i) => {
            if (i % 2) {
                const tex = el('span', 'steps-tex');
                if (ml) tex.innerHTML = ml.convertLatexToMarkup(part); // LaTeX z naszych słowników
                else tex.textContent = part.replace(/\\[a-z]+|[{}]/gi, ' '); // shortcut: offline bez biblioteki — surowy zapis, rzadki przypadek
                host.appendChild(tex);
                return;
            }
            // [EN] przecinek/kropka tuż po wzorze nie przeskakuje sama do nowej linii („= −2” / „, więc”)
            const glue = i ? /^[.,;:!?)”…]+/.exec(part) : null, prev = host.lastChild;
            if (glue && prev && /** @type {Element} */ (prev).classList && /** @type {Element} */ (prev).classList.contains('steps-tex')) {
                const nw = el('span', 'steps-nowrap');
                host.replaceChild(nw, prev);
                nw.append(prev, glue[0]);
                part = part.slice(glue[0].length);
            }
            let last = 0;
            for (const m of part.matchAll(/\[\[([^\]|]+)(?:\|([^\]]*))?\]\]/g)) {
                host.appendChild(document.createTextNode(part.slice(last, m.index)));
                const label = m[2] || m[1];
                if (concepts && concepts[m[1]]) {
                    const c = btn('steps-cpt', label);
                    c.dataset.concept = m[1];
                    c.setAttribute('aria-expanded', 'false');
                    host.appendChild(c);
                } else host.appendChild(document.createTextNode(label));
                last = (m.index || 0) + m[0].length;
            }
            host.appendChild(document.createTextNode(part.slice(last)));
        });
        return host;
    }

    /** schemat Hornera jak na kartce: współczynniki, iloczyny po skosie, sumy pod kreską; r po lewej @param {any} h */
    function horner(h) {
        const t = el('table', 'steps-horner');
        t.setAttribute('aria-label', (h.name ? h.name.charAt(0).toUpperCase() + h.name.slice(1) + ': ' : '') + 'Schemat Hornera dla r = ' + h.r + ': współczynniki ' + h.top.join(', ') + '; iloczyny ' + h.mid.slice(1).join(', ')
            + '; iloraz ' + h.bot.slice(0, -1).join(', ') + '; reszta ' + h.bot[h.bot.length - 1]);
        [['', h.top], [h.r, h.mid], ['', h.bot]].forEach((row, ri) => {
            const tr = el('tr', ri === 2 ? 'is-sum' : '');
            tr.appendChild(el('td', 'steps-horner-r', row[0]));
            row[1].forEach((/** @type {string} */ x, /** @type {number} */ ci) => {
                const td = el('td', '', x);
                if (ri === 1 && x !== '') td.insertAdjacentHTML('afterbegin', HORNER_ARROW);
                if (ri === 2 && ci === row[1].length - 1) td.className = 'steps-horner-rest';
                tr.appendChild(td);
            });
            t.appendChild(tr);
        });
        return t;
    }

    /** przewijane w bok: wygaszanie krawędzi tylko tam, gdzie realnie jest co przewinąć @param {any} e */
    function syncFade(e) {
        const sl = e.scrollLeft, max = e.scrollWidth - e.clientWidth;
        e.classList.toggle('can-scroll-start', max > 2 && sl > 2);
        e.classList.toggle('can-scroll-end', max > 2 && max - sl > 2);
    }
    /** @param {any} e */
    function bindFade(e) {
        syncFade(e);
        if (e._wideFade) return;
        e._wideFade = true;
        e.addEventListener('scroll', () => syncFade(e), { passive: true });
    }
    /** kawałek szerszy niż karta: najpierw mniejsze pismo, dopiero potem przewijanie w bok @param {Element} ink */
    function fitChunks(ink) {
        const sub = ink.closest('.steps-subbox');
        if (sub && !sub.classList.contains('is-open')) return; // zwinięty „Pokaż, jak”: dopasujemy po rozwinięciu
        ink.querySelectorAll('.steps-chunk').forEach((c) => {
            const ch = /** @type {HTMLElement} */ (c);
            const det = ch.closest('.steps-details');
            if (det && !det.classList.contains('is-open')) return; // WebKit przy grid-template-rows: 0fr przekłamuje pomiar
            const box = ch.closest('.steps-details-in'), room = box ? box.clientWidth - 12 : ink.clientWidth;
            if (!room || room < 40) return;
            if (ch.dataset.fitW !== String(room)) {
                ch.dataset.fitW = String(room);
                ch.style.fontSize = '';
                ch.classList.remove('is-wide', 'can-scroll-start', 'can-scroll-end');
                const w = ch.scrollWidth;
                if (w > room + 1) ch.style.fontSize = Math.max(0.75, Math.floor((room - 2) / w * 1000) / 1000) + 'em'; // w dół: toFixed zaokrąglał w górę i wzór wystawał o 1 px
            }
            if (ch.scrollWidth > room + 1) ch.classList.add('is-wide');
            if (ch.classList.contains('is-wide')) bindFade(ch);
        });
        const item = ink.closest('.steps-item');
        if (item) item.querySelectorAll(':scope > .steps-horner-wrap').forEach(bindFade);
        markBoxes(ink);
    }
    /**
     * Wspólne tło fragmentu reguły (i koloru zmiany w kroku z „Pokaż, jak”). MathLive rozdaje znacznik kilku elementom
     * (podstawa i wykładnik osobno), a wysokie części (ułamki, potęgi) wystają poza obrys elementu — tło CSS na elemencie
     * wychodziło pocięte i przesunięte (zgłoszenie 2026-12-05). Liczymy obrys wszystkich części i kładziemy pod nimi jedno
     * tło, które jest też celem stuknięcia (te same data-*, więc klik działa jak na samym wzorze).
     * @param {Element} ink
     */
    function markBoxes(ink) {
        const fonts = /** @type {any} */ (document).fonts;
        if (fonts && fonts.status !== 'loaded' && !(/** @type {any} */ (ink)).__hlWait) { // czcionki wzorów zmieniają obrys — policz jeszcze raz po wczytaniu (raz)
            (/** @type {any} */ (ink)).__hlWait = true;
            fonts.ready.then(() => markBoxes(ink));
        }
        const how = !!ink.closest('.steps-item.has-how > .steps-math');
        ink.querySelectorAll('.steps-chunk').forEach((c) => {
            const ch = /** @type {HTMLElement} */ (c);
            const cr = ch.getBoundingClientRect();
            if (!cr.width) return; // zwinięte — policzymy przy rozwinięciu
            /** @type {{attr: string, v: string, l: number, t: number, w: number, h: number}[]} */ const want = [];
            for (const [attr, on] of /** @type {[string, boolean][]} */ ([['formula', true], ['pair', how]])) {
                if (!on) continue;
                const sel = '[data-' + attr + ']';
                /** @type {{v: string, l: number, t: number, r: number, b: number}[]} */ const boxes = [];
                ch.querySelectorAll(sel).forEach((e) => {
                    if (e.parentElement && e.parentElement.closest(sel) && ch.contains(e.parentElement.closest(sel))) return; // tylko zewnętrzne
                    let l = Infinity, t = Infinity, r = -Infinity, b = -Infinity;
                    [e, ...e.querySelectorAll('*')].forEach((x) => {
                        const q = x.getBoundingClientRect();
                        if (q.width < 0.5 || q.height < 0.5) return;
                        l = Math.min(l, q.left); t = Math.min(t, q.top); r = Math.max(r, q.right); b = Math.max(b, q.bottom);
                    });
                    if (l < r) boxes.push({ v: /** @type {HTMLElement} */ (e).dataset[attr] || '', l, t, r, b });
                });
                boxes.sort((x, y) => x.l - y.l);
                /** @type {typeof boxes} */ const merged = [];
                for (const x of boxes) { // stykające się części jednego znacznika = jedno tło
                    const m = merged[merged.length - 1];
                    if (m && m.v === x.v && x.l <= m.r + 3) { m.r = Math.max(m.r, x.r); m.t = Math.min(m.t, x.t); m.b = Math.max(m.b, x.b); } else merged.push(Object.assign({}, x));
                }
                merged.forEach((m) => want.push({ attr, v: m.v, l: Math.round(m.l - cr.left + ch.scrollLeft - 3), t: Math.round(m.t - cr.top + ch.scrollTop - 2),
                    w: Math.round(m.r - m.l + 6), h: Math.round(m.b - m.t + 4) }));
            }
            // bez zmian = bez dotykania DOM (inaczej obserwator rozmiaru i ponowne liczenie kręciłyby się w kółko)
            const key = JSON.stringify(want);
            if (ch.dataset.hlKey === key) return;
            ch.dataset.hlKey = key;
            ch.querySelectorAll(':scope > .steps-hl').forEach((x) => x.remove());
            want.forEach((m) => {
                const hl = el('span', 'steps-hl' + (m.attr === 'pair' ? ' is-how' : ''));
                hl.setAttribute('aria-hidden', 'true');
                hl.dataset.hlFor = m.attr; hl.dataset.hlValue = m.v; // stuknięcie w tło = stuknięcie w sam fragment (click na nim)
                Object.assign(hl.style, { left: m.l + 'px', top: m.t + 'px', width: m.w + 'px', height: m.h + 'px' });
                ch.insertBefore(hl, ch.firstChild);
            });
        });
    }
    /** kawałki LaTeX kroku → HTML (kawałek na „=”, linie szczegółów ⟪⟫ zwinięte) @param {any} ml @param {string[]} parts */
    function drawHtml(ml, parts) {
        if (!parts.length) return '';
        let html = '', openN = null;
        const BR = '<span class="steps-br" aria-hidden="true"></span>';
        parts.forEach((/** @type {string} */ tex) => {
            if (tex.indexOf('\n↳') === 0) { // linia szczegółów: zwinięty blok pod fragmentem ⟪…⟫
                const n = tex.slice(2);
                if (openN !== n) { if (openN) html += '</span></span>'; html += '<span class="steps-details" data-for="' + n + '"><span class="steps-details-in">'; openN = n; return; }
                html += BR; return;
            }
            if (tex === '\n') { if (openN) { html += '</span></span>'; openN = null; } html += BR; return; }
            html += '<span class="steps-chunk">' + ml.convertLatexToMarkup(tex) + '</span>';
        });
        if (openN) html += '</span></span>';
        return html;
    }

    /**
     * @param {HTMLElement} root kontener widoku (#stepsView)
     * @param {{loadMath: () => Promise<any>, formulas: () => Record<string, any>, onHandbook: (id: string) => void,
     *   settings: () => any, save: () => void, scroller: () => HTMLElement|null}} hooks
     */
    function create(root, hooks) {
        const M = g.MATM0_SOLUTION, C = (g.MATM0_CONCEPTS || {}).CONCEPTS || {};
        /** @type {any} */ let sol = null;
        /** @type {any[]} */ let order = [];
        /** @type {any} */ let check = null;
        let cur = 0, pIdx = 0, gen = 0;
        /** @type {Record<string, number>} */ let forks = {};
        /** @type {number|null} */ let anchor = null;
        /** @type {any} */ let mlCache = null;
        /** @type {{ink: HTMLElement, parts: () => string[], li: HTMLElement}[]} */ let toDraw = [];
        /** @type {{host: HTMLElement, text: string}[]} */ let texts = [];
        /** @type {Map<HTMLElement, any>} */ const stepOf = new Map();
        const mode = () => (hooks.settings().stepsMode === 'player' ? 'player' : 'list');

        function show(/** @type {any} */ solution) {
            sol = solution;
            const E = g.MATM0_ENRICH;
            try { check = E ? E.enrich(sol, (/** @type {string} */ id) => hooks.formulas()[id]) : null; } catch { check = null; }
            order = M.orderSposoby(sol.sposoby);
            cur = 0; pIdx = 0; forks = {};
            render();
            const sc = hooks.scroller();
            if (sc) sc.scrollTop = 0;
        }

        /** elementy wybranego sposobu po wyborze wariantów → [{fork, key, at}] | krok @param {any} sp */
        function items(sp) {
            /** @type {any[]} */ const out = [];
            let fi = 0;
            const walk = (/** @type {any[]} */ els) => {
                for (const e of els) {
                    if (M.isFork(e)) {
                        const key = sp.id + ':' + fi++, sel = Math.min(forks[key] || 0, e.warianty.length - 1);
                        out.push({ fork: e, key, sel });
                        walk(e.warianty[sel].elementy);
                    } else out.push(e);
                }
            };
            walk(sp.elementy);
            return out;
        }
        const stepsOf = (/** @type {any} */ sp) => items(sp).filter((x) => !x.fork);

        function render() {
            const myGen = ++gen;
            root.textContent = '';
            stepOf.clear();
            toDraw = []; texts = [];
            if (!order.length) { root.appendChild(el('p', 'steps-empty', 'Nie udało się pokazać kroków.')); return; }
            const sp = order[cur], all = stepsOf(sp), m = mode();
            if (order.length > 1) root.appendChild(waysRow());
            const card = sposobCard(sp, all);
            if (card) root.appendChild(card);
            if (sp.plan.length >= 2) root.appendChild(planCard(sp, all));
            if (m === 'player' && all.length >= 2) root.appendChild(player(sp, all));
            else root.appendChild(list(sp));
            const ch = checkCard();
            if (ch) root.appendChild(ch);
            if (sp.ściąga.length) {
                const r = el('section', 'steps-card steps-recipe');
                r.appendChild(el('p', 'steps-card-lbl', 'Wskazówka: ' + sp.nazwa.toLowerCase()));
                const ol = el('ol');
                sp.ściąga.forEach((/** @type {string} */ t) => { const li = el('li'); texts.push({ host: li, text: t }); ol.appendChild(li); });
                r.appendChild(ol);
                root.appendChild(r);
            }
            draw(myGen);
        }

        function waysRow() {
            const row = el('div', 'steps-ways');
            row.setAttribute('role', 'group');
            row.setAttribute('aria-label', 'Sposób rozwiązania');
            const nonExtra = order.filter((s) => !s.dodatkowy);
            const minAll = nonExtra.length ? Math.min(...nonExtra.map((s) => M.visibleCount(s))) : Infinity;
            const cand = nonExtra.filter((s) => !s.polecany);
            const bestAlt = cand.length ? cand.reduce((b, s) => M.visibleCount(s) < M.visibleCount(b) ? s : b) : null;
            const short = bestAlt && M.visibleCount(bestAlt) <= minAll ? bestAlt : null;
            order.forEach((s, i) => {
                const b = btn('steps-way');
                b.dataset.way = String(i);
                b.setAttribute('aria-pressed', i === cur ? 'true' : 'false');
                b.appendChild(el('b', '', s.nazwa));
                const tags = [s.polecany ? 'polecany' : '', s === short ? 'najkrótszy' : '', s.rodzaj === 'inne' ? '' : s.rodzaj].filter(Boolean);
                b.appendChild(el('i', s.polecany ? 'is-rec' : '', tags.concat(kroki(M.visibleCount(s))).join(' · ')));
                row.appendChild(b);
            });
            return row;
        }
        /** @param {any} sp @param {any[]} all */
        function sposobCard(sp, all) {
            const hasDetails = sp && JSON.stringify(sp.elementy, (_k, v) => typeof v === 'bigint' ? String(v) : v).match(/"jak":|⟪/); // drzewa mają liczby BigInt
            if (order.length < 2 && !sp.opis && all.length < 2 && !hasDetails) return null;
            const c = el('section', 'steps-card');
            if (order.length > 1) c.appendChild(el('p', 'steps-card-lbl', 'Sposób ' + (cur + 1) + ' z ' + order.length));
            if (sp.opis) texts.push({ host: c.appendChild(el('p', 'steps-desc')), text: sp.opis });
            const row = el('div', 'steps-card-row');
            if (all.length >= 2) {
                const seg = el('div', 'steps-mode');
                seg.setAttribute('role', 'group');
                seg.setAttribute('aria-label', 'Widok kroków');
                [['list', 'Lista'], ['player', 'Odtwarzacz']].forEach(([v, t]) => {
                    const b = btn('steps-mode-btn', t);
                    b.dataset.mode = v;
                    b.setAttribute('aria-pressed', mode() === v ? 'true' : 'false');
                    seg.appendChild(b);
                });
                row.appendChild(seg);
            }
            if (hasDetails) { // jedno miejsce rozwijania wszystkiego
                const on = hooks.settings().stepDetails === 'expanded';
                const a = btn('steps-details-all', 'Wszystkie szczegóły');
                a.setAttribute('aria-pressed', on ? 'true' : 'false');
                row.appendChild(a);
            }
            if (row.childNodes.length) c.appendChild(row);
            return c;
        }
        /** @param {any} sp @param {any[]} all */
        function planCard(sp, all) {
            const c = el('section', 'steps-card');
            c.appendChild(el('p', 'steps-card-lbl', 'Plan'));
            const p = el('div', 'steps-plan');
            const on = mode() === 'player' && all[pIdx] ? all[pIdx].etap : -1;
            sp.plan.forEach((/** @type {string} */ t, /** @type {number} */ k) => {
                const b = btn('steps-plan-btn' + (k === on ? ' is-on' : ''));
                b.dataset.phase = String(k);
                b.appendChild(el('b', '', 'Etap ' + (k + 1)));
                b.appendChild(document.createTextNode(t));
                p.appendChild(b);
            });
            c.appendChild(p);
            return c;
        }
        /** @param {any} sp */
        function list(sp) {
            const ol = el('ol', 'steps-list');
            const its = items(sp);
            let n = 0;
            const lastStep = its.filter((x) => !x.fork).pop();
            its.forEach((x) => {
                if (x.fork) { ol.appendChild(forkRow(x)); return; }
                ol.appendChild(step(x, String(++n), { sp, final: x === lastStep }));
            });
            return ol;
        }
        /** @param {{fork: any, key: string, sel: number}} x */
        function forkRow(x) {
            const li = el('li', 'steps-fork');
            li.appendChild(el('p', 'steps-fork-title', x.fork.pytanie + ':'));
            const opts = el('div', 'steps-fork-opts');
            opts.setAttribute('role', 'group');
            opts.setAttribute('aria-label', x.fork.pytanie);
            x.fork.warianty.forEach((/** @type {any} */ w, /** @type {number} */ k) => {
                const b = btn('steps-fork-btn');
                b.dataset.fork = x.key;
                b.dataset.k = String(k);
                b.setAttribute('aria-pressed', k === x.sel ? 'true' : 'false');
                b.appendChild(el('span', 'steps-fork-name', w.nazwa));
                b.appendChild(el('span', 'steps-fork-n', kroki(M.flattenVariant(w.elementy).length)));
                opts.appendChild(b);
            });
            li.appendChild(opts);
            return li;
        }
        /** @param {any} sp @param {any[]} all */
        function player(sp, all) {
            pIdx = Math.max(0, Math.min(pIdx, all.length - 1));
            const s = el('section', 'steps-player');
            s.setAttribute('aria-label', 'Odtwarzacz kroków');
            const dots = el('div', 'steps-dots');
            all.forEach((_, k) => {
                const d = btn('steps-dot' + (k === pIdx ? ' is-on' : ''));
                d.dataset.go = String(k);
                d.setAttribute('aria-label', 'Krok ' + (k + 1));
                if (k === pIdx) d.setAttribute('aria-current', 'step');
                dots.appendChild(d);
            });
            s.appendChild(dots);
            const card = el('ol', 'steps-list steps-player-card');
            card.appendChild(step(all[pIdx], String(pIdx + 1), { sp, final: pIdx === all.length - 1 }));
            s.appendChild(card);
            const nav = el('div', 'steps-pnav');
            const prev = btn('steps-arr', '‹'); prev.dataset.go = String(pIdx - 1); prev.disabled = pIdx === 0; prev.setAttribute('aria-label', 'Poprzedni krok');
            const last = pIdx === all.length - 1;
            const next = btn('steps-next', last ? 'Od początku' : 'Dalej (' + (pIdx + 2) + ' z ' + all.length + ')'); next.dataset.go = String(last ? 0 : pIdx + 1);
            const fwd = btn('steps-arr', '›'); fwd.dataset.go = String(pIdx + 1); fwd.disabled = last; fwd.setAttribute('aria-label', 'Następny krok');
            nav.append(prev, next, fwd);
            s.appendChild(nav);
            return s;
        }

        /**
         * jeden krok (także podkrok „Pokaż, jak”)
         * @param {any} k @param {string} label numer @param {{sp: any, final?: boolean, sub?: boolean}} o
         */
        function step(k, label, o) {
            const d = k.dawne || {}, formulas = hooks.formulas();
            const li = /** @type {HTMLElement} */ (el('li', 'steps-item' + (o.final ? ' is-final' : '') + (o.sub ? ' is-sub' : '')));
            stepOf.set(li, k);
            const head = el('div', 'steps-head');
            head.appendChild(el('span', 'steps-num', label));
            if (o.sp.plan.length >= 2 && !o.sub) head.appendChild(el('span', 'steps-phase', o.sp.plan[k.etap] || ''));
            const co = el(o.sub ? 'p' : 'h3', 'steps-co');
            co.textContent = noConcepts(k.co);
            texts.push({ host: co, text: k.co });
            head.appendChild(co);
            li.appendChild(head);
            const tree = isTree(k.po), ce = isCe(k.po);
            const zapis = 'zapis' in k.po ? k.po.zapis : '';
            const fid = k.reguła && formulas[k.reguła] ? k.reguła : '';
            const marked = tree ? !!(fid && k.regułaGdzie) : ce ? k.po.ce.indexOf('⟦') >= 0 : zapis.indexOf('⟦') >= 0;
            const text = tree ? k.stwierdzenie && isTree(k.przed) && k.relacja === '=' ? wyrText(k.przed) + ' = ' + wyrText(k.po) : (k.relacja === '→' ? '→ ' : '') + wyrText(k.po) : ce ? k.po.tekst : plain(zapis);
            const hasFrom = tree ? isTree(k.przed) && !k.stwierdzenie : ce ? isCe(k.przed) && !k.stwierdzenie : !!(k.przed && 'zapis' in k.przed);
            if (d.here) li.dataset.formulaHere = d.here;
            const math = el('div', 'steps-math');
            if (d.linkColor) math.dataset.linkColor = d.linkColor; // ciągłość koloru z poprzedniego kroku (js/step-focus.js)
            math.appendChild(el('span', 'steps-sr', text));
            if (hasFrom) { // „Pokaż przejście”: wzór przed pod spodem, wzór po na wierzchu
                math.classList.add('has-from');
                const from = el('span', 'steps-from', wyrText(k.przed));
                from.setAttribute('aria-hidden', 'true');
                math.appendChild(from);
                toDraw.push({ ink: from, parts: () => isTree(k.przed) ? [g.MATM0_TEX.treeToLatex(k.przed.drzewo)] : isCe(k.przed) ? ceParts(k.przed, '') : g.MATM0_TEX.stepToLatex(k.przed.zapis, ''), li });
            }
            const ink = el('span', 'steps-ink', text);
            ink.setAttribute('aria-hidden', 'true');
            math.appendChild(ink);
            if (fid && marked) { // klawiatura i czytnik: niewidoczny przycisk; fokus rysuje obwódkę na niebieskim fragmencie
                const b = btn('steps-formula-sr', formulas[fid].name + ', reguła');
                b.dataset.formula = fid;
                b.setAttribute('aria-expanded', 'false');
                math.appendChild(b);
            }
            (zapis.match(/⟪[^⟫]*⟫/g) || []).forEach((/** @type {string} */ frag, /** @type {number} */ j) => { // klawiatura: przycisk na każdy fragment ⟪…⟫
                const db = btn('steps-detail-sr', 'Szczegóły: ' + plain(frag));
                db.dataset.n = String(j + 1);
                db.setAttribute('aria-expanded', 'false');
                math.appendChild(db);
            });
            const approx = o.final && !o.sub && typeof sol.przybliżenie === 'number' && isFinite(sol.przybliżenie)
                && /e|π/.test(text.split(' = ').pop() || '') && text.indexOf('≈') < 0; // e/π w samym wyniku
            if (approx) {
                math.dataset.approx = num(sol.przybliżenie);
                const ab = btn('steps-approx-sr', 'Pokaż przybliżenie wyniku');
                ab.setAttribute('aria-expanded', 'false');
                math.appendChild(ab);
            }
            li.appendChild(math);
            toDraw.push({ ink, parts: () => tree ? treeParts(k, fid) : ce ? ceParts(k.po, fid) : g.MATM0_TEX.stepToLatex(zapis, fid), li });
            [].concat(k.horner || d.horner || []).forEach((/** @type {any} */ h) => { // równania: jeden obiekt; granice: licznik i mianownik
                if (h.name) {
                    const hn = el('p', 'steps-horner-name', h.name.charAt(0).toUpperCase() + h.name.slice(1));
                    hn.setAttribute('aria-hidden', 'true');
                    li.appendChild(hn);
                }
                const hw = el('div', 'steps-horner-wrap');
                hw.appendChild(horner(h));
                li.appendChild(hw);
            });
            const links = el('div', 'steps-links');
            if (hasFrom) { const b = btn('steps-link', 'Pokaż przejście'); b.dataset.act = 'morph'; links.appendChild(b); }
            const jak = k.zmiana && k.zmiana.jak;
            if (fid && !marked) { // reguła bez niebieskiego fragmentu we wzorze: pogrubione łącze w rzędzie łączy
                const b = btn('steps-link steps-rule-link', 'Reguła: ' + formulas[fid].name);
                b.dataset.formula = fid;
                b.setAttribute('aria-expanded', 'false');
                links.appendChild(b);
            }
            /** @type {HTMLElement|null} */ let box = null;
            if (jak && jak.length) {
                li.classList.add('has-how');
                const pair = tree ? (k.zmiana.gdzie && k.zmiana.gdzie.length ? 'a' : '') : zapis.indexOf('⦅') >= 0 ? 'b' : (zapis.indexOf('⦃') >= 0 || k.zmiana.cała || (d.focus && d.focus.whole)) ? 'a' : '';
                if (pair) li.dataset.howPair = pair;
                if (k.zmiana.cała || (d.focus && d.focus.whole)) li.classList.add('has-how-whole');
                const how = btn('steps-how');
                how.appendChild(el('span', 'steps-how-text'));
                how.appendChild(el('span', 'steps-how-count'));
                const chev = el('span', 'steps-how-chev'); chev.setAttribute('aria-hidden', 'true');
                how.appendChild(chev);
                how.setAttribute('aria-expanded', 'false');
                setHow(how, jak.length, false);
                links.insertBefore(how, links.firstChild && hasFrom ? links.firstChild.nextSibling : links.firstChild);
                box = el('div', 'steps-subbox');
                const sub = el('ol', 'steps-list steps-sublist');
                jak.forEach((/** @type {any} */ s, /** @type {number} */ j) => {
                    const sli = step(s, label + '.' + (j + 1), { sp: o.sp, sub: true });
                    sli.style.setProperty('--i', String(Math.min(j, 6))); // kaskada, najwyżej ~0,4 s
                    sub.appendChild(sli);
                });
                const inner = el('div', 'steps-subbox-in');
                inner.appendChild(sub);
                box.appendChild(inner);
            }
            if (links.childNodes.length) li.appendChild(links);
            if (box) li.appendChild(box);
            if (k.dlaczego) {
                const why = el('p', 'steps-why', noConcepts(k.dlaczego));
                texts.push({ host: why, text: k.dlaczego });
                li.appendChild(why);
            }
            if (k.błąd) {
                const mist = el('div', 'steps-mist');
                mist.appendChild(el('b', '', 'Uwaga, częsty błąd. '));
                const t = el('span', '', noConcepts(k.błąd));
                texts.push({ host: t, text: k.błąd });
                mist.appendChild(t);
                li.appendChild(mist);
            }
            const qs = !o.sub && k.pytania;
            if (qs && qs.length) {
                const ask = el('div', 'steps-ask');
                ask.appendChild(el('p', 'steps-ask-lbl', 'Dopytaj'));
                const chips = el('div', 'steps-chips');
                qs.forEach((/** @type {any} */ q, /** @type {number} */ j) => {
                    const b = btn('steps-q', noConcepts(q.pytanie.replace(/\$/g, '')));
                    b.dataset.q = String(j);
                    chips.appendChild(b);
                });
                ask.appendChild(chips);
                const th = el('div', 'steps-thread');
                th.setAttribute('aria-live', 'polite');
                ask.appendChild(th);
                li.appendChild(ask);
            }
            return li;
        }
        /** „Pokaż, jak · 2 kroki” / „Zwiń” @param {Element} how @param {number} n @param {boolean} open */
        function setHow(how, n, open) {
            /** @type {HTMLElement} */ (how.querySelector('.steps-how-text')).textContent = open ? 'Zwiń' : 'Pokaż, jak';
            /** @type {HTMLElement} */ (how.querySelector('.steps-how-count')).textContent = open ? '' : '· ' + kroki(n);
        }
        /** @param {Element|null} li @param {boolean} [open] undefined = przełącz */
        function toggleHow(li, open) {
            const how = li && li.querySelector(':scope > .steps-links > .steps-how'), box = li && li.querySelector(':scope > .steps-subbox');
            if (!li || !how || !box) return;
            const on = open === undefined ? how.getAttribute('aria-expanded') !== 'true' : !!open;
            how.setAttribute('aria-expanded', on ? 'true' : 'false');
            setHow(how, box.querySelectorAll('.steps-sublist > .steps-item').length, on);
            li.classList.toggle('is-how-open', on);
            box.classList.toggle('is-open', on);
            if (on) box.querySelectorAll('.steps-ink.is-drawn, .steps-from.is-drawn').forEach(fitChunks); // „przed” podkroku też (inaczej wystaje przy przejściu)
        }
        /** szczegóły nr n w kroku (fragment ⟪…⟫ + linie ↳n) @param {Element|null} li @param {string|null} n @param {boolean} [open] */
        function toggleDetail(li, n, open) {
            if (!li) return;
            const box = li.querySelector(':scope > .steps-math .steps-details[data-for="' + n + '"]');
            if (!box) return;
            const on = open === undefined ? !box.classList.contains('is-open') : !!open;
            box.classList.toggle('is-open', on);
            li.querySelectorAll(':scope > .steps-math .steps-ink [data-detail="' + n + '"]').forEach((a) => a.classList.toggle('is-open', on));
            const b = li.querySelector(':scope > .steps-math .steps-detail-sr[data-n="' + n + '"]');
            if (b) b.setAttribute('aria-expanded', on ? 'true' : 'false');
            if (on) { const ink = li.querySelector(':scope > .steps-math .steps-ink.is-drawn'); if (ink) fitChunks(ink); }
        }
        /** @param {boolean} on */
        function detailsAll(on) {
            root.querySelectorAll('.steps-item').forEach((li) => {
                toggleHow(li, on);
                li.querySelectorAll(':scope > .steps-math .steps-details').forEach((b) => toggleDetail(li, b.getAttribute('data-for'), on));
            });
        }

        function checkCard() {
            if (!check) return null;
            const c = el('section', 'steps-card steps-check');
            c.appendChild(el('p', 'steps-card-lbl', 'Sprawdzenie'));
            const L = check.wynik;
            c.appendChild(el('p', 'steps-check-ok', isFinite(L)
                ? 'Wynik ≈ ' + num(L) + ' się zgadza: wartości coraz bliżej.'
                : 'Wartości rosną bez końca, zgodnie z wynikiem ' + num(L) + '.'));
            check.cols.forEach((/** @type {any} */ col) => {
                const wrap = el('div', 'steps-check-tbl');
                const t = el('table');
                const cap = check.kind === 'seq' ? 'n' : check.v + (col.nazwa ? ' (' + col.nazwa + ')' : '');
                t.innerHTML = '<thead><tr><th scope="col"></th><th scope="col">wartość</th></tr></thead>';
                /** @type {HTMLElement} */ (t.querySelector('th')).textContent = cap;
                const tb = el('tbody');
                col.rows.forEach((/** @type {any} */ r) => {
                    const tr = el('tr');
                    tr.appendChild(el('td', '', num(r.x)));
                    tr.appendChild(el('td', '', num(r.y)));
                    tb.appendChild(tr);
                });
                t.appendChild(tb);
                wrap.appendChild(t);
                c.appendChild(wrap);
            });
            if (check.wykres) {
                c.appendChild(el('p', 'steps-card-lbl', 'Dotknij wykresu: wartości dla kolejnych n'));
                const fig = el('div', 'steps-fig');
                c.appendChild(fig);
                figure(fig, check.wykres, L);
            }
            return c;
        }
        /** wykres n = 1…60 z linią wyniku; dotyk i przeciąganie pokazują wartość @param {HTMLElement} fig @param {{n: number, y: number}[]} pts @param {number} L */
        function figure(fig, pts, L) {
            let hot = pts[Math.min(pts.length - 1, 39)].n;
            const ys = pts.map((p) => p.y).concat(L);
            let lo = Math.min(...ys), hi = Math.max(...ys);
            if (hi - lo < 1e-9) { lo -= 1; hi += 1; }
            const pad = (hi - lo) * 0.08; lo -= pad; hi += pad;
            const N = pts[pts.length - 1].n, l = 44, r = 10, tp = 12, b = 22;
            const ns = 'http://www.w3.org/2000/svg';
            const paint = () => {
                const W = fig.clientWidth, H = fig.clientHeight;
                if (!W) return;
                const x = (/** @type {number} */ n) => l + (n - 1) / Math.max(1, N - 1) * (W - l - r), y = (/** @type {number} */ v) => tp + (1 - (v - lo) / (hi - lo)) * (H - tp - b);
                const h = pts.find((p) => p.n === hot) || pts[pts.length - 1];
                let s = '';
                [lo + pad, (lo + hi) / 2, hi - pad].forEach((v) => { s += '<line x1="' + l + '" x2="' + (W - r) + '" y1="' + y(v).toFixed(1) + '" y2="' + y(v).toFixed(1) + '" class="steps-fig-grid"/><text x="' + (l - 6) + '" y="' + (y(v) + 4).toFixed(1) + '" text-anchor="end">' + num(v) + '</text>'; });
                s += '<line x1="' + l + '" x2="' + (W - r) + '" y1="' + y(L).toFixed(1) + '" y2="' + y(L).toFixed(1) + '" class="steps-fig-limit"/>';
                s += '<line x1="' + x(h.n).toFixed(1) + '" x2="' + x(h.n).toFixed(1) + '" y1="' + tp + '" y2="' + (H - b) + '" class="steps-fig-cursor"/>';
                pts.forEach((p) => { s += '<circle cx="' + x(p.n).toFixed(1) + '" cy="' + y(p.y).toFixed(1) + '" r="' + (p.n === hot ? 5 : 2.4) + '" class="steps-fig-pt' + (p.n === hot ? ' is-hot' : '') + '"/>'; });
                [1, Math.round(N / 3), Math.round(2 * N / 3), N].forEach((n) => { s += '<text x="' + x(n).toFixed(1) + '" y="' + (H - 4) + '" text-anchor="middle">n=' + n + '</text>'; });
                const left = x(h.n) > W / 2;
                s += '<text x="' + (x(h.n) + (left ? -8 : 8)).toFixed(1) + '" y="' + Math.min(H - b - 4, y(h.y) + 18).toFixed(1) + '" text-anchor="' + (left ? 'end' : 'start') + '" class="steps-fig-val">n = ' + h.n + ': ' + num(h.y) + '</text>';
                const svg = document.createElementNS(ns, 'svg');
                svg.setAttribute('role', 'img');
                svg.setAttribute('aria-label', 'Wartości dla n od 1 do ' + N + ' zbliżają się do ' + num(L) + '. Dla n = ' + h.n + ': ' + num(h.y));
                svg.innerHTML = s;
                fig.textContent = '';
                fig.appendChild(svg);
            };
            const pick = (/** @type {PointerEvent} */ e) => {
                const rc = fig.getBoundingClientRect();
                const n = Math.round(1 + (e.clientX - rc.left - l) / Math.max(1, rc.width - l - r) * (N - 1));
                const near = pts.reduce((a, p) => Math.abs(p.n - n) < Math.abs(a.n - n) ? p : a);
                if (near.n !== hot) { hot = near.n; paint(); }
            };
            fig.addEventListener('pointerdown', (e) => { pick(e); try { fig.setPointerCapture(e.pointerId); } catch { /* bez przechwytu */ } });
            fig.addEventListener('pointermove', (e) => { if (e.buttons || e.pointerType === 'mouse') pick(e); });
            if (g.ResizeObserver) new g.ResizeObserver(paint).observe(fig); else requestAnimationFrame(paint);
        }

        /** wzory i zdania rysowane po wczytaniu MathLive; spóźnione wczytanie nie podmienia nowszego widoku @param {number} myGen */
        function draw(myGen) {
            const fill = (/** @type {any} */ ml) => texts.forEach((t) => { t.host.textContent = ''; rich(t.host, ml, t.text, C); });
            if (!g.MATM0_TEX || !g.MATM0_TEX.stepToLatex) { fill(null); keepAnchor(); anchor = null; return; }
            hooks.loadMath().catch(() => null).then((ml) => {
                if (myGen !== gen) return;
                mlCache = ml;
                fill(ml);
                if (!ml) { anchor = null; return; } // offline bez cache — zostaje tekst kroków
                const expanded = hooks.settings().stepDetails === 'expanded';
                toDraw.forEach((d) => {
                    try { // jeden nietypowy krok zostaje tekstem, reszta i tak się rysuje
                        const html = drawHtml(ml, d.parts());
                        if (!html) return;
                        d.ink.innerHTML = html;
                        d.ink.classList.add('is-drawn');
                        if (d.ink.classList.contains('steps-from')) { fitChunks(d.ink); return; }
                        if (expanded) {
                            if (d.li.classList.contains('has-how')) toggleHow(d.li, true);
                            d.ink.querySelectorAll('.steps-details').forEach((b) => toggleDetail(d.li, b.getAttribute('data-for'), true));
                        }
                        fitChunks(d.ink);
                    } catch { /* zostaje tekst kroku */ }
                });
                keepAnchor(); anchor = null;
            }).catch(() => { /* zostaje tekst */ });
        }
        /** rządek wariantów zostaje pod palcem: raz od razu, drugi raz po narysowaniu wzorów */
        function keepAnchor() {
            const row = root.querySelector('.steps-fork.is-anchor'), sc = hooks.scroller();
            if (anchor == null || !row || !sc) return;
            sc.scrollTop += row.getBoundingClientRect().top - anchor;
        }

        // ── karta reguły pod wzorem ──
        function closePop() {
            root.querySelectorAll('.steps-pop').forEach((p) => p.remove());
            root.querySelectorAll('[data-formula][aria-expanded="true"]').forEach((b) => b.setAttribute('aria-expanded', 'false'));
            root.querySelectorAll('.steps-math.is-open').forEach((m) => m.classList.remove('is-open'));
        }
        /** „W tym zadaniu: a = 1, b = −5” — rysowane jak krok @param {HTMLElement} li @param {any} ml */
        function here(li, ml) {
            const h = li.dataset.formulaHere;
            if (!h) return null;
            const p = el('p', 'steps-pop-here');
            p.appendChild(el('span', 'steps-pop-here-label', 'W tym zadaniu:'));
            p.appendChild(el('span', 'steps-sr', plain(h)));
            const ink = el('span', 'steps-pop-here-ink', plain(h));
            ink.setAttribute('aria-hidden', 'true');
            try {
                if (ml) ink.innerHTML = g.MATM0_FORMULAS.herePairs(h).map((/** @type {any[]} */ row) => row.map((p) => // każda para „a = 1” osobno; „\n” = nowy wiersz
                    '<span class="steps-pop-here-pair">' + (p.słowo ? p.słowo + ' ' : '') + ml.convertLatexToMarkup(g.MATM0_TEX.stepToLatex(p.zapis).join('')) + '</span>').join(''))
                    .join('<span class="steps-br" aria-hidden="true"></span>');
            } catch { /* zostaje tekst */ }
            p.appendChild(ink);
            return p;
        }
        /** @param {HTMLElement} li @param {string} id @param {Element} trigger */
        function openPop(li, id, trigger) {
            const own = stepOf.get(li), f = g.MATM0_FORMULAS.inLetters(hooks.formulas()[id], own && own.dawne && own.dawne.litery), math = li.querySelector(':scope > .steps-math');
            if (!f || !math) return;
            const wasOpen = math.classList.contains('is-open');
            closePop();
            if (wasOpen) return; // drugie stuknięcie zamyka kartę
            math.classList.add('is-open'); // od razu: dwa szybkie stuknięcia przy wczytywaniu nie dadzą dwóch kart
            const myGen = gen;
            hooks.loadMath().catch(() => null).then((ml) => {
                if (myGen !== gen || !math.classList.contains('is-open')) return;
                const pop = el('div', 'steps-pop');
                pop.setAttribute('role', 'group');
                pop.setAttribute('aria-label', f.name);
                pop.appendChild(el('div', 'steps-pop-name', f.name));
                const tex = el('div', 'steps-pop-tex');
                tex.setAttribute('aria-hidden', 'true');
                renderTex(tex, ml, f.tex);
                pop.appendChild(tex);
                if (f.kiedyWolno) { pop.appendChild(el('p', 'steps-pop-h', 'Kiedy wolno')); pop.appendChild(rich(el('p', 'steps-pop-why'), ml, f.kiedyWolno, C)); }
                const hr = here(li, ml);
                if (hr) pop.appendChild(hr);
                pop.appendChild(rich(el('p', 'steps-pop-why'), ml, f.why, C));
                if (f.skąd) { pop.appendChild(el('p', 'steps-pop-h', 'Skąd się bierze')); pop.appendChild(rich(el('p', 'steps-pop-why'), ml, f.skąd, C)); }
                const foot = el('div', 'steps-pop-foot');
                foot.appendChild(el('span', 'steps-pop-level', f.level));
                const more = btn('steps-pop-more', 'W podręczniku'); // każde hasło jest w podręczniku
                more.dataset.formulaMore = id;
                more.insertAdjacentHTML('beforeend', CHEV);
                foot.appendChild(more);
                pop.appendChild(foot);
                const hit = trigger.closest('.steps-links') ? trigger : (math.querySelector('.steps-ink [data-formula]') || math);
                const lr = li.getBoundingClientRect(), hr2 = hit.getBoundingClientRect();
                pop.style.setProperty('--pop-x', Math.max(16, Math.min(lr.width - 16, hr2.left + hr2.width / 2 - lr.left)) + 'px');
                (trigger.closest('.steps-links') || math).after(pop);
                li.querySelectorAll(':scope > .steps-math [data-formula], :scope > .steps-links [data-formula]').forEach((b) => { if (b.tagName === 'BUTTON') b.setAttribute('aria-expanded', 'true'); });
                requestAnimationFrame(() => {
                    try { pop.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); } catch (_) {}
                });
            });
        }

        // ── Dopytaj, pojęcia, przybliżenie ──
        /** @param {HTMLElement} li @param {number} j */
        function answer(li, j) {
            const k = stepOf.get(li), q = k && k.pytania && k.pytania[j], th = li.querySelector(':scope > .steps-ask .steps-thread');
            if (!q || !th) return;
            const ml = mlCache;
            th.appendChild(rich(el('div', 'steps-bq'), ml, q.pytanie, C));
            const a = el('div', 'steps-ba');
            if (q.liczby) {
                const n = q.liczby, T = g.MATM0_TEX;
                a.appendChild(rich(el('p'), ml, 'Wstawiam $' + n.v + ' = ' + num(n.at).replace(',', '{,}') + '$ do wyrażenia przed i po:', C));
                const f = el('div', 'steps-ba-math');
                const tx = (/** @type {string} */ s) => T.stepToLatex(s).join('');
                const val = (/** @type {number} */ x) => num(x).replace(',', '{,}').replace('−', '-');
                try {
                    if (ml && T) f.innerHTML = ml.convertLatexToMarkup(tx(n.przed) + '\\approx ' + val(n.a)) + '<br>' + ml.convertLatexToMarkup(tx(n.po) + '\\approx ' + val(n.b));
                    else f.textContent = n.przed + ' ≈ ' + num(n.a) + '   ' + n.po + ' ≈ ' + num(n.b);
                } catch { f.textContent = n.przed + ' ≈ ' + num(n.a) + '   ' + n.po + ' ≈ ' + num(n.b); }
                a.appendChild(f);
                a.appendChild(el('p', '', 'Wychodzi to samo, więc przekształcenie jest dobre.'));
                a.appendChild(el('small', '', 'Liczone automatycznie przez silnik.'));
            } else a.appendChild(rich(el('p'), ml, q.odp, C));
            th.appendChild(a);
        }
        /** @param {HTMLElement} c przycisk pojęcia */
        function toggleConcept(c) {
            const host = /** @type {HTMLElement} */ (c.closest('p, .steps-co, .steps-mist, .steps-ba') || c.parentElement);
            const next = host.nextElementSibling;
            const same = next && next.classList.contains('steps-cbox') && /** @type {HTMLElement} */ (next).dataset.concept === c.dataset.concept;
            if (next && next.classList.contains('steps-cbox')) next.remove();
            host.querySelectorAll('.steps-cpt[aria-expanded="true"]').forEach((b) => b.setAttribute('aria-expanded', 'false'));
            if (same) return;
            const k = C[c.dataset.concept || ''];
            if (!k) return;
            const box = el('div', 'steps-cbox');
            box.dataset.concept = c.dataset.concept;
            box.appendChild(el('b', '', 'Przypomnienie: ' + k.nazwa.toLowerCase() + '. '));
            rich(box, mlCache, k.krótko, C);
            host.after(box);
            c.setAttribute('aria-expanded', 'true');
        }
        /** @param {HTMLElement} math */
        function toggleApprox(math) {
            const ex = math.nextElementSibling;
            const sr = math.querySelector('.steps-approx-sr');
            if (ex && ex.classList.contains('steps-approx')) { ex.remove(); if (sr) sr.setAttribute('aria-expanded', 'false'); return; }
            math.after(el('p', 'steps-approx', '≈ ' + math.dataset.approx));
            if (sr) sr.setAttribute('aria-expanded', 'true');
        }
        /** „Pokaż przejście”: wzór przed zamienia się w wzór po w tym samym miejscu @param {HTMLElement} li */
        function morph(li) {
            const math = li.querySelector(':scope > .steps-math.has-from');
            if (!math) return;
            math.classList.remove('is-morph');
            void (/** @type {HTMLElement} */ (math)).offsetWidth; // ponowne odtworzenie przy kolejnym stuknięciu
            math.classList.add('is-morph');
            setTimeout(() => math.classList.remove('is-morph'), reduced() ? 1400 : 1000);
        }

        /** odtwarzacz: przejście do kroku k; animacja przejścia tylko przy palcu/myszy (klawiatura bez ruchu) @param {number} k @param {boolean} [anim] */
        function go(k, anim) {
            const all = stepsOf(order[cur]);
            if (k < 0 || k >= all.length) return;
            pIdx = k;
            render();
            const li = root.querySelector('.steps-player-card > .steps-item');
            if (anim && li && !reduced()) setTimeout(() => morph(/** @type {HTMLElement} */ (li)), 60);
            const next = root.querySelector('.steps-next');
            if (next && !anim) /** @type {HTMLElement} */ (next).focus({ preventScroll: true });
        }

        root.addEventListener('click', (e) => {
            const t = /** @type {HTMLElement} */ (e.target);
            // stuknięcie w tło fragmentu: trafiamy geometrycznie (nad tłem leżą warstwy MathLive, więc sam element tła rzadko dostaje klik)
            const chunk = t.closest('.steps-chunk');
            const hl = /** @type {HTMLElement|null} */ (t.closest('.steps-hl') || (chunk && Array.from(chunk.querySelectorAll(':scope > .steps-hl')).find((h) => {
                const q = h.getBoundingClientRect(), me = /** @type {MouseEvent} */ (e);
                return me.clientX >= q.left && me.clientX <= q.right && me.clientY >= q.top && me.clientY <= q.bottom
                    && !t.closest('[data-' + /** @type {HTMLElement} */ (h).dataset.hlFor + ']');
            })) || null);
            if (hl) {
                const real = /** @type {HTMLElement|null} */ (Array.from((hl.parentElement || root).querySelectorAll('[data-' + hl.dataset.hlFor + ']'))
                    .find((x) => /** @type {HTMLElement} */ (x).dataset[hl.dataset.hlFor || ''] === hl.dataset.hlValue) || null);
                if (real) real.click();
                return;
            }
            const more = /** @type {HTMLElement|null} */ (t.closest('[data-formula-more]'));
            if (more) { hooks.onHandbook(more.dataset.formulaMore || ''); return; }
            const cpt = /** @type {HTMLElement|null} */ (t.closest('.steps-cpt'));
            if (cpt) { toggleConcept(cpt); return; }
            if (t.closest('.steps-pop')) return;
            const way = /** @type {HTMLElement|null} */ (t.closest('.steps-way'));
            if (way) {
                const i = Number(way.dataset.way);
                if (i === cur) return;
                cur = i; pIdx = 0;
                render();
                const sc = hooks.scroller();
                if (sc) sc.scrollTop = 0;
                const again = /** @type {HTMLElement|null} */ (root.querySelector('.steps-way[aria-pressed="true"]'));
                if (again) { again.focus({ preventScroll: true }); again.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: reduced() ? 'auto' : 'smooth' }); }
                return;
            }
            const md = /** @type {HTMLElement|null} */ (t.closest('.steps-mode-btn'));
            if (md) {
                if (md.dataset.mode === mode()) return;
                hooks.settings().stepsMode = md.dataset.mode; hooks.save();
                pIdx = 0; render();
                const again = /** @type {HTMLElement|null} */ (root.querySelector('.steps-mode-btn[aria-pressed="true"]'));
                if (again) again.focus({ preventScroll: true });
                return;
            }
            const fk = /** @type {HTMLElement|null} */ (t.closest('.steps-fork-btn'));
            if (fk) {
                const key = fk.dataset.fork || '', k = Number(fk.dataset.k);
                if ((forks[key] || 0) === k) return;
                const row = /** @type {HTMLElement} */ (fk.closest('.steps-fork'));
                anchor = row.getBoundingClientRect().top;
                forks[key] = k;
                render();
                const rows = root.querySelectorAll('.steps-fork');
                const again = Array.from(rows).find((r) => r.querySelector('[data-fork="' + key + '"]'));
                if (!again) return;
                again.classList.add('is-anchor');
                keepAnchor();
                let j = 0;
                for (let x = again.nextElementSibling; x; x = x.nextElementSibling) { /** @type {HTMLElement} */ (x).style.setProperty('--j', String(Math.min(j++, 6))); x.classList.add('is-swapped'); }
                setTimeout(() => root.querySelectorAll('.is-swapped').forEach((x) => x.classList.remove('is-swapped')), EASE_SWAP_MS + 6 * 40);
                const act = /** @type {HTMLElement|null} */ (again.querySelector('[aria-pressed="true"]'));
                if (act) act.focus({ preventScroll: true });
                return;
            }
            const ph = /** @type {HTMLElement|null} */ (t.closest('.steps-plan-btn'));
            if (ph) {
                const all = stepsOf(order[cur]), k = all.findIndex((s) => s.etap === Number(ph.dataset.phase));
                if (k < 0) return;
                if (mode() === 'player') { go(k, true); return; }
                const target = root.querySelectorAll('.steps-list:not(.steps-sublist) > .steps-item')[k];
                if (target) target.scrollIntoView({ block: 'start', behavior: reduced() ? 'auto' : 'smooth' });
                return;
            }
            const goB = /** @type {HTMLElement|null} */ (t.closest('[data-go]'));
            if (goB) { go(Number(goB.dataset.go), true); return; }
            const all = /** @type {HTMLElement|null} */ (t.closest('.steps-details-all'));
            if (all) {
                const on = all.getAttribute('aria-pressed') !== 'true';
                all.setAttribute('aria-pressed', on ? 'true' : 'false');
                hooks.settings().stepDetails = on ? 'expanded' : 'collapsed'; hooks.save();
                detailsAll(on);
                return;
            }
            const li = /** @type {HTMLElement|null} */ (t.closest('.steps-item'));
            if (!li) { closePop(); return; }
            if (t.closest('[data-act="morph"]')) { morph(li); return; }
            if (t.closest('.steps-how')) { closePop(); toggleHow(li); return; }
            const q = /** @type {HTMLButtonElement|null} */ (t.closest('.steps-q'));
            if (q) { answer(li, Number(q.dataset.q)); q.disabled = true; return; }
            const dsr = /** @type {HTMLElement|null} */ (t.closest('.steps-detail-sr'));
            if (dsr) { toggleDetail(li, dsr.dataset.n || ''); return; }
            const det = t.closest('.steps-ink [data-detail]');
            if (det && !t.closest('[data-formula]')) { toggleDetail(li, det.getAttribute('data-detail')); return; }
            const hit = /** @type {HTMLElement|null} */ (t.closest('[data-formula]'));
            if (hit) { openPop(li, hit.dataset.formula || '', hit); return; }
            const ap = t.closest('.steps-approx-sr') || (t.closest('.steps-math[data-approx] .steps-ink') && !t.closest('.steps-sublist'));
            if (ap) { toggleApprox(/** @type {HTMLElement} */ (li.querySelector(':scope > .steps-math'))); return; }
            // „Pokaż, jak” ze wzoru tylko przez WIDOCZNY fioletowy fragment (albo cały wzór w kolorze zmiany); czarna reszta wzoru
            // nic nie robi — bez niewidocznych akcji obok niebieskiej reguły (Mateusz 2026-12-05)
            const howChunk = t.closest('.steps-item.has-how > .steps-math .steps-ink > .steps-chunk');
            if (howChunk && howChunk.closest('.steps-item') === li && (t.closest('[data-pair]') || li.classList.contains('has-how-whole'))) { closePop(); toggleHow(li); return; }
            closePop();
        });
        // odtwarzacz: przeciąganie palcem w bok
        /** @type {number|null} */ let sx = null;
        root.addEventListener('pointerdown', (e) => { sx = (/** @type {HTMLElement} */ (e.target)).closest('.steps-player-card') ? e.clientX : null; });
        root.addEventListener('pointerup', (e) => {
            if (sx == null) return;
            const dx = e.clientX - sx; sx = null;
            if (Math.abs(dx) > 60) go(pIdx + (dx < 0 ? 1 : -1), true);
        });
        // odtwarzacz: strzałki klawiatury, gdy kroki są na ekranie (bez animacji — klawiatura ma być natychmiastowa)
        document.addEventListener('keydown', (e) => {
            if (mode() !== 'player' || root.hidden || !root.isConnected || !root.querySelector('.steps-player')) return;
            const tg = /** @type {HTMLElement} */ (e.target);
            if (tg && (tg.tagName === 'INPUT' || tg.tagName === 'TEXTAREA' || tg.isContentEditable)) return;
            if (!root.closest('[aria-hidden="false"]') && root.closest('[aria-hidden]')) return;
            if (e.key === 'ArrowRight') { go(pIdx + 1, false); e.preventDefault(); }
            if (e.key === 'ArrowLeft') { go(pIdx - 1, false); e.preventDefault(); }
        });

        /** Esc: najpierw karta reguły, potem przypomnienie pojęcia; false = nic nie było otwarte */
        function onEscape() {
            if (root.hidden) return false;
            const open = root.querySelector('.steps-math.is-open');
            if (open) {
                const li = open.closest('.steps-item');
                const sr = li && /** @type {HTMLElement|null} */ (li.querySelector(':scope > .steps-math .steps-formula-sr, :scope > .steps-links .steps-rule-link'));
                closePop();
                if (sr) sr.focus({ preventScroll: true });
                return true;
            }
            const box = root.querySelector('.steps-cbox');
            if (box) {
                const host = box.previousElementSibling, c = host && /** @type {HTMLElement|null} */ (host.querySelector('.steps-cpt[aria-expanded="true"]'));
                box.remove();
                if (c) { c.setAttribute('aria-expanded', 'false'); c.focus({ preventScroll: true }); }
                return true;
            }
            return false;
        }
        return { show, escape: onEscape };
    }

    /** Dzieli listę wzorów po przecinku z odstępem na poziomie 0 (poza {}, \left…\right, \begin…\end),
     *  żeby długie zestawy (np. 7 symboli nieoznaczonych) zawijały się w wiersze na wąskim ekranie.
     *  @param {string} tex @returns {string[]} */
    function splitTexList(tex) {
        const s = String(tex || '');
        /** @type {string[]} */ const out = [];
        let depth = 0, env = 0, lr = 0, start = 0;
        for (let i = 0; i < s.length; i++) {
            const ch = s[i];
            if (ch === '\\') {
                if (s.startsWith('\\left', i) && !/[a-zA-Z]/.test(s[i + 5] || '')) { lr++; i += 4; continue; }
                if (s.startsWith('\\right', i) && !/[a-zA-Z]/.test(s[i + 6] || '')) { lr = Math.max(0, lr - 1); i += 5; continue; }
                if (s.startsWith('\\begin{', i)) { env++; i += 6; continue; }
                if (s.startsWith('\\end{', i)) { env = Math.max(0, env - 1); i += 4; continue; }
                i++;
                continue;
            }
            if (ch === '{') { depth++; continue; }
            if (ch === '}') { depth = Math.max(0, depth - 1); continue; }
            if (ch === ',' && depth === 0 && env === 0 && lr === 0) {
                const m = /^(?:\\qquad|\\quad|\\[ ;]| +)/.exec(s.slice(i + 1));
                if (m) {
                    const part = s.slice(start, i + 1).trim();
                    if (part) out.push(part);
                    i += m[0].length;
                    start = i + 1;
                }
            }
        }
        const tail = s.slice(start).trim();
        if (tail) out.push(tail);
        return out.length > 1 ? out : [s];
    }
    /** @param {HTMLElement} host @param {any} ml @param {string} tex */
    function renderTex(host, ml, tex) {
        if (!ml) { host.textContent = tex; return host; }
        const parts = splitTexList(tex);
        if (parts.length > 1) {
            host.classList.add('is-wrapped');
            host.innerHTML = parts.map((p) => '<span class="steps-tex-part">' + ml.convertLatexToMarkup(p) + '</span>').join('');
        } else {
            host.innerHTML = ml.convertLatexToMarkup(tex);
        }
        return host;
    }

    const API = { create, rich, renderTex };
    g.MATM0_STEPS_VIEW = API;
})();
