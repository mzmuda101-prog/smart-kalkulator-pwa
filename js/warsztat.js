// @ts-check
/* ============================================================
   [PL] Warsztat — przeliczniki techniczne (powierzchnie, pokrycia,
        objętość, siatka 2D, spadek, Pitagoras, FOV, Ohm, energia,
        spadek napięcia, konwerter jednostek), wyszukiwarka oraz Kreator
        podziału (generuje komendę na canvas w zakładce Komenda).
   [EN] Workshop tab UI & calculators (MATM0_WARSZTAT).
   ============================================================ */
(function () {
    'use strict';

    /**
     * @typedef {Object} WarsztatDeps
     * @property {{ eng: { unit: string, axis: string, mode: string } }} state
     * @property {(val: any) => string} normalizeNumberText
     * @property {(val: number, maxDec?: number) => string} formatLocaleNumber
     * @property {(val: number) => string} formatMoneyNumber
     * @property {(val: number) => string} formatNum
     * @property {(val: number) => string} formatRawNum
     * @property {(val: any) => number[]} parseSpacingList
     * @property {(len: number, count: number, ms: number, me: number, spacing: number|number[], mode: string) => any} calculatePegPositions
     * @property {(msg: string, type?: string) => void} showToast
     * @property {(text: string) => void} toastCopied
     * @property {(text: string) => Promise<any>} copyText
     * @property {(ms?: number) => void} hapticTap
     * @property {() => ScrollBehavior} smoothOrAuto
     * @property {(line: string | string[], opts?: any) => any} appendToNotepad
     * @property {(text: string) => any[]} evalNotepadLines
     * @property {(expr: string) => any} evalCalcExpression
     * @property {(cmd: string) => void} applyKreatorCommand
     */

    /** @type {Record<string, string>} */
    var NP_WS_LABELS = {
        wsAreaResult: 'Pole netto', wsCovResult: 'Pokrycie', wsVolResult: 'Objętość',
        wsGridResult: 'Siatka', wsSlResult: 'Nachylenie', wsPyResult: 'Pitagoras',
        wsFovResult: 'FOV', wsFovNeedResult: 'FOV potrzebny', wsElResult: 'Prawo Ohma',
        wsEnResult: 'Energia', wsVdResult: 'Spadek napięcia', wsConvResult: 'Konwersja',
    };

    /** @param {string} sel @returns {HTMLElement | null} */
    function $(sel) { return document.querySelector(sel); }

    /** @param {string} sel @returns {HTMLInputElement | null} */
    function $input(sel) { return /** @type {HTMLInputElement | null} */ (document.querySelector(sel)); }

    /** @param {string} sel @returns {HTMLSelectElement | null} */
    function $select(sel) { return /** @type {HTMLSelectElement | null} */ (document.querySelector(sel)); }

    /** @param {any} t @returns {string} */
    function wsFold(t) {
        return String(t || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/ł/g, 'l');
    }

    /** @param {WarsztatDeps} deps */
    function create(deps) {
        var engLength = $input('#engLength');
        var engOrigin = $input('#engOrigin');
        var engCount = $input('#engCount');
        var engSpacing = $input('#engSpacing');
        var engMarginStart = $input('#engMarginStart');
        var engMarginEnd = $input('#engMarginEnd');
        var unitToggle = $('#unitToggle');
        var axisToggle = $('#axisToggle');
        var spacingModeToggle = $('#spacingModeToggle');
        var fixedSpacingGroup = $('#fixedSpacingGroup');

        var _initialized = false;

        /* ── Kreator — generuje komendę z formularza i uruchamia updateGraph ── */
        function updateKreatorModeUI() {
            var isFixed = deps.state.eng.mode === 'fixed';
            if (fixedSpacingGroup) fixedSpacingGroup.classList.toggle('active', isFixed);
            if (engCount) engCount.disabled = isFixed;
        }

        function updateKreatorPreview() {
            var preview = $('#kreatorPreview');
            var infoEl = $('#kreatorPreviewInfo');
            if (!preview) return;

            var length = parseFloat(deps.normalizeNumberText(engLength ? engLength.value : '120')) || 120;
            var count = parseInt(engCount ? engCount.value : '4', 10) || 4;
            var ms = parseFloat(deps.normalizeNumberText(engMarginStart ? engMarginStart.value : '0')) || 0;
            var me = parseFloat(deps.normalizeNumberText(engMarginEnd ? engMarginEnd.value : '0')) || 0;
            var spacingList = deps.parseSpacingList(engSpacing ? engSpacing.value : '20');
            var spacingArg = spacingList.length ? (spacingList.length === 1 ? spacingList[0] : spacingList) : 20;
            var mode = deps.state.eng.mode || 'between';
            var unit = deps.state.eng.unit || 'cm';

            var placement = deps.calculatePegPositions(length, count, ms, me, spacingArg, mode);
            preview.classList.toggle('kreator-preview--error', !!placement.error);

            while (preview.firstChild) preview.removeChild(preview.firstChild);

            if (placement.error || !placement.positions || !placement.positions.length) {
                if (infoEl) infoEl.textContent = 'Sprawdź wartości';
                return;
            }

            /** @type {number[]} */
            var positions = placement.positions;

            var beam = document.createElement('div');
            beam.className = 'kreator-preview-beam';
            preview.appendChild(beam);

            if (ms > 0) {
                var msEl = document.createElement('div');
                msEl.className = 'kreator-preview-margin';
                msEl.style.left = '0';
                msEl.style.width = Math.min(100, (ms / length) * 100) + '%';
                preview.appendChild(msEl);
            }
            if (me > 0) {
                var meEl = document.createElement('div');
                meEl.className = 'kreator-preview-margin';
                meEl.style.right = '0';
                meEl.style.width = Math.min(100, (me / length) * 100) + '%';
                preview.appendChild(meEl);
            }

            positions.forEach(function (pos) {
                var dot = document.createElement('div');
                dot.className = 'kreator-preview-dot';
                dot.style.left = Math.max(0, Math.min(100, (pos / length) * 100)) + '%';
                preview.appendChild(dot);
            });

            if (infoEl) {
                var n = positions.length;
                var step = placement.step;
                var stepStr = Array.isArray(step)
                    ? step.map(function (/** @type {number} */ s) { return deps.formatNum(s); }).join('/')
                    : deps.formatNum(step);
                var nStr = n + (n === 1 ? ' punkt' : n < 5 ? ' punkty' : ' punktów');
                infoEl.textContent = nStr + '  ·  co ' + stepStr + ' ' + unit;
            }
        }

        function generateCommandFromForm() {
            var length = parseFloat(deps.normalizeNumberText(engLength ? engLength.value : '120')) || 120;
            var count = parseInt(engCount ? engCount.value : '4', 10) || 4;
            var origin = parseFloat(deps.normalizeNumberText(engOrigin ? engOrigin.value : '0')) || 0;
            var ms = parseFloat(deps.normalizeNumberText(engMarginStart ? engMarginStart.value : '0')) || 0;
            var me = parseFloat(deps.normalizeNumberText(engMarginEnd ? engMarginEnd.value : '0')) || 0;
            var spacingList = deps.parseSpacingList(engSpacing ? engSpacing.value : '20');
            if (!spacingList.length) spacingList = [20];
            var axis = deps.state.eng.axis || 'X';
            var mode = deps.state.eng.mode || 'between';
            var unit = deps.state.eng.unit || 'cm';

            var axisKey = axis.toLowerCase() === 'y' ? 'y' : 'x';
            var parts = [axisKey + '=' + deps.formatRawNum(length) + '/' + count];
            if (ms > 0 || me > 0) parts.push('m=' + deps.formatRawNum(ms) + '/' + deps.formatRawNum(me));
            if (origin !== 0) parts.push('origin=' + deps.formatRawNum(origin));
            if (mode === 'edges') parts.push('@edges');
            else if (mode === 'fixed') parts.push('co=' + spacingList.map(function (s) { return deps.formatRawNum(s); }).join(';'));
            parts.push('u=' + unit);

            deps.applyKreatorCommand(parts.join(' ,, '));
        }

        function bindKreatorEvents() {
            [engLength, engOrigin, engCount, engSpacing, engMarginStart, engMarginEnd].forEach(function (el) {
                if (el) el.addEventListener('input', updateKreatorPreview);
            });
            if (unitToggle) {
                unitToggle.addEventListener('click', function (e) {
                    var target = /** @type {Element | null} */ (e.target);
                    var btn = target && target.closest('.unit-btn');
                    if (!btn || !unitToggle) return;
                    unitToggle.querySelectorAll('.unit-btn').forEach(function (b) { b.classList.remove('active'); });
                    btn.classList.add('active');
                    deps.state.eng.unit = btn.getAttribute('data-unit') || 'cm';
                    updateKreatorPreview();
                });
            }
            if (axisToggle) {
                axisToggle.addEventListener('click', function (e) {
                    var target = /** @type {Element | null} */ (e.target);
                    var btn = target && target.closest('.axis-btn');
                    if (!btn || !axisToggle) return;
                    axisToggle.querySelectorAll('.axis-btn').forEach(function (b) { b.classList.remove('active'); });
                    btn.classList.add('active');
                    deps.state.eng.axis = btn.getAttribute('data-axis') || 'X';
                    updateKreatorPreview();
                });
            }
            if (spacingModeToggle) {
                spacingModeToggle.addEventListener('click', function (e) {
                    var target = /** @type {Element | null} */ (e.target);
                    var btn = target && target.closest('.mode-btn');
                    if (!btn || !spacingModeToggle) return;
                    spacingModeToggle.querySelectorAll('.mode-btn').forEach(function (b) { b.classList.remove('active'); });
                    btn.classList.add('active');
                    deps.state.eng.mode = btn.getAttribute('data-mode') || 'between';
                    updateKreatorModeUI();
                    updateKreatorPreview();
                });
            }
            var kreatorApplyBtn = $('#kreatorApplyBtn');
            if (kreatorApplyBtn) {
                kreatorApplyBtn.addEventListener('click', generateCommandFromForm);
            }
        }

        /* ── Wyszukiwarka przeliczników + zaznaczanie pól liczbowych przy wejściu ── */
        /** @param {string} query @returns {number} */
        function filterWarsztat(query) {
            var panel = $('#panel-warsztat');
            if (!panel) return 0;
            var words = wsFold(query).split(/\s+/).filter(Boolean);
            var tools = panel.querySelectorAll('details.section-panel');
            /** @type {HTMLDetailsElement[]} */
            var shown = [];
            tools.forEach(function (node) {
                var d = /** @type {HTMLDetailsElement & { _wsHay?: string }} */ (node);
                if (!d._wsHay) {
                    var sum = d.querySelector('summary');
                    var labels = Array.prototype.map.call(d.querySelectorAll('label'), function (/** @type {Element} */ l) {
                        return l.textContent;
                    }).join(' ');
                    d._wsHay = wsFold((sum ? sum.textContent : '') + ' ' + (d.getAttribute('data-ws-keywords') || '') + ' ' + labels);
                }
                var hay = d._wsHay;
                var ok = words.every(function (w) { return hay.indexOf(w) >= 0; });
                d.hidden = !ok;
                if (ok) shown.push(d);
            });
            panel.querySelectorAll('.ws-section-title').forEach(function (node) {
                var h = /** @type {HTMLElement} */ (node);
                var any = false;
                for (var el = h.nextElementSibling; el && !el.classList.contains('ws-section-title'); el = el.nextElementSibling) {
                    if (el.matches('details.section-panel') && !(/** @type {HTMLElement} */ (el)).hidden) { any = true; break; }
                }
                h.hidden = !any;
            });
            if (words.length && shown.length === 1) shown[0].open = true;
            // Audyt #60: szukanie „farba” / „malowanie” ustawia domyślną jednostkę pokrycia na „litr”
            var covUnitEl = $input('#wsCovUnit');
            if (covUnitEl && !covUnitEl.dataset.userEdited && /(?:farb|malow|lakier|grunt|impregnat)/.test(wsFold(query || '')) && covUnitEl.value.trim() === 'szt.') {
                covUnitEl.value = 'litr';
                covUnitEl.dispatchEvent(new Event('input', { bubbles: true }));
            }
            var empty = $('#wsSearchEmpty');
            if (empty) empty.hidden = !(words.length && !shown.length);
            return shown.length;
        }

        function bindWarsztatSelectOnFocus() {
            var panel = $('#panel-warsztat');
            if (!panel) return;
            /** @type {HTMLInputElement | null} */
            var justFocused = null;
            panel.addEventListener('focusin', function (e) {
                var t = e.target;
                if (!(t instanceof HTMLInputElement) || t.type !== 'number' || !t.value) return;
                var inpEl = t;
                justFocused = inpEl;
                try { inpEl.select(); } catch (err) {}
                requestAnimationFrame(function () { if (document.activeElement === inpEl) try { inpEl.select(); } catch (err) {} });
            });
            panel.addEventListener('mouseup', function (e) {
                if (justFocused && e.target === justFocused) e.preventDefault();
                justFocused = null;
            });
        }

        function bindWarsztatSearch() {
            var inp = $input('#wsSearch');
            if (!inp) return;
            inp.addEventListener('input', function () { filterWarsztat(inp ? inp.value : ''); });
            inp.addEventListener('keydown', function (e) {
                if (e.key === 'Escape' && inp && inp.value) { inp.value = ''; filterWarsztat(''); e.stopPropagation(); }
            });
        }

        /** @param {HTMLElement | null} el @param {() => string} getLine */
        function bindLongPressNotepad(el, getLine) {
            if (!el) return;
            /** @type {ReturnType<typeof setTimeout> | null} */
            var timer = null;
            var fired = false;
            function clearTimer() { if (timer) clearTimeout(timer); timer = null; }
            el.addEventListener('pointerdown', function () {
                fired = false;
                clearTimer();
                timer = setTimeout(function () {
                    var line = getLine ? getLine() : (el.textContent || '').trim();
                    if (!line) return;
                    fired = true;
                    el.dataset.longPressed = 'true';
                    deps.hapticTap(35);
                    deps.appendToNotepad(line, { open: true, focus: true });
                }, 650);
            });
            ['pointerup', 'pointercancel', 'pointerleave'].forEach(function (ev) {
                el.addEventListener(ev, clearTimer);
            });
            el.addEventListener('click', function (e) {
                if (!fired && el.dataset.longPressed !== 'true') return;
                if (fired) { e.preventDefault(); e.stopPropagation(); }
                setTimeout(function () { delete el.dataset.longPressed; fired = false; }, 0);
            }, true);
        }

        /* ── Przeliczniki Warsztatu (Sekcje 1–6) ── */
        function init() {
            if (_initialized) return;
            var panel = $('#panel-warsztat');
            if (!panel) return;
            _initialized = true;

            var wsState = {
                shape: 'rect', dimUnit: 'm', covMode: 'perUnit',
                volShape: 'box', volDimUnit: 'm',
                gridUnit: 'cm', gridMode: 'count',
                slMode: 'dims', pyMode: 'legs',
                elMode: 'UI', vdMat: 'cu', vdPhase: '1', convCat: 'length',
            };

            /** @param {string} sel @param {number} fallback @returns {number} */
            function num(sel, fallback) {
                var el = $input(sel);
                if (!el) return fallback;
                var v = parseFloat(deps.normalizeNumberText(el.value));
                return isFinite(v) ? v : fallback;
            }

            /** @param {number} v @param {number} [maxDec] @returns {string} */
            function wsNum(v, maxDec) {
                if (!isFinite(v)) return deps.formatNum(v);
                var abs = Math.abs(v);
                var d = maxDec != null ? maxDec : (abs > 0 && abs < 0.01 ? 4 : (abs > 0 && abs < 0.1 ? 3 : 2));
                return deps.formatLocaleNumber(v, d);
            }

            /** @param {number} n @param {string} one @param {string} few @param {string} many @param {string} [frac] */
            function wsPlural(n, one, few, many, frac) {
                var a = Math.abs(Number(n) || 0);
                if (Math.abs(a - Math.round(a)) > 1e-9) return frac || few;
                var k = Math.round(a), t = k % 10, h = k % 100;
                if (k === 1) return one;
                if (t >= 2 && t <= 4 && (h < 12 || h > 14)) return few;
                return many;
            }

            /** @type {Record<string, HTMLElement>} */
            var _wsActionBars = {};
            /** @param {HTMLElement | null} el @param {string} text @param {boolean} ok */
            function setWsResult(el, text, ok) {
                if (!el) return;
                el.textContent = text;
                var bar = _wsActionBars[el.id];
                if (bar) bar.hidden = !ok;
            }

            function dimToMeters() { return wsState.dimUnit === 'cm' ? 0.01 : 1; }

            /** @param {string} toggleSel @param {string} dataAttr @param {(val: string) => void} onPick */
            function bindToggle(toggleSel, dataAttr, onPick) {
                var toggle = $(toggleSel);
                if (!toggle) return;
                toggle.addEventListener('click', function (e) {
                    var target = /** @type {Element | null} */ (e.target);
                    var btn = target && target.closest('.unit-btn');
                    if (!btn || !toggle) return;
                    toggle.querySelectorAll('.unit-btn').forEach(function (b) { b.classList.remove('active'); });
                    btn.classList.add('active');
                    onPick(btn.getAttribute(dataAttr) || '');
                });
            }

            /* ---- Tool 1A: Pole powierzchni ---- */
            function rawArea() {
                var k = dimToMeters();
                if (wsState.shape === 'rect') {
                    var w = num('#wsRectW', 0) * k, h = num('#wsRectH', 0) * k;
                    return { area: w * h, ok: w > 0 && h > 0, walls: 0, ceil: 0, hasCeil: false };
                }
                if (wsState.shape === 'room') {
                    var rl = num('#wsRoomL', 0) * k, rw = num('#wsRoomW', 0) * k, rh = num('#wsRoomH', 0) * k;
                    var walls = 2 * (rl + rw) * rh;
                    var ceilCb = $input('#wsRoomCeiling');
                    var hasCeil = !!(ceilCb && ceilCb.checked);
                    var ceil = hasCeil ? rl * rw : 0;
                    return { area: walls + ceil, walls: walls, ceil: ceil, hasCeil: hasCeil, ok: rl > 0 && rw > 0 && rh > 0 };
                }
                if (wsState.shape === 'circle') {
                    var d = num('#wsCircleD', 0) * k, r = d / 2;
                    return { area: Math.PI * r * r, ok: d > 0, walls: 0, ceil: 0, hasCeil: false };
                }
                var base = num('#wsTriBase', 0) * k, th = num('#wsTriH', 0) * k;
                return { area: 0.5 * base * th, ok: base > 0 && th > 0, walls: 0, ceil: 0, hasCeil: false };
            }

            function netArea() {
                var ra = rawArea();
                var count = num('#wsAreaCount', 1) || 1;
                var subtract = num('#wsAreaSubtract', 0) || 0;
                var net = Math.max(0, ra.area * count - subtract);
                return {
                    net: net, single: ra.area, ok: ra.ok, count: count, subtract: subtract,
                    walls: ra.walls, ceil: ra.ceil, hasCeil: ra.hasCeil,
                };
            }

            function renderArea() {
                var el = $('#wsAreaResult');
                var r = netArea();
                if (!r.ok) { setWsResult(el, 'Podaj wymiary…', false); return; }
                var lines = [];
                lines.push('Pole: ' + wsNum(r.net) + ' m²');
                if (wsState.shape === 'room') {
                    lines.push('Ściany: ' + wsNum(r.walls) + ' m²' + (r.hasCeil ? ' · sufit: ' + wsNum(r.ceil) + ' m²' : ''));
                }
                if (r.count !== 1 || r.subtract) {
                    lines.push('(1 szt.: ' + wsNum(r.single) + ' m² × ' + wsNum(r.count) +
                        (r.subtract ? ' − ' + wsNum(r.subtract) + ' m²' : '') + ')');
                }
                lines.push(wsNum(r.net * 10000) + ' cm²');
                setWsResult(el, lines.join('\n'), true);
            }

            /* ---- Tool 1B: Ilość materiału (pokrycie) ---- */
            function updateCovRateLabel() {
                var lab = $('#wsCovRateLabel');
                if (lab) lab.textContent = wsState.covMode === 'perArea' ? 'Zużycie (jedn./m²)' : 'Wydajność (m²/jedn.)';
            }

            function renderCoverage() {
                var el = $('#wsCovResult');
                var area = num('#wsCovArea', 0);
                var rate = num('#wsCovRate', 0);
                if (!(area > 0) || !(rate > 0)) { setWsResult(el, 'Podaj pole i wydajność…', false); return; }

                var base = wsState.covMode === 'perArea' ? area * rate : area / rate;
                var layers = num('#wsCovLayers', 1) || 1;
                var waste = num('#wsCovWaste', 0) || 0;
                var qty = base * layers * (1 + waste / 100);
                var unitInp = $input('#wsCovUnit');
                var unit = ((unitInp && unitInp.value) || 'szt.').trim() || 'szt.';

                var lines = [];
                lines.push('Potrzeba: ' + wsNum(qty) + ' ' + unit);
                if (layers !== 1 || waste) {
                    lines.push('(' + wsNum(base) + ' bazowo × ' + wsNum(layers) + ' ' + wsPlural(layers, 'warstwa', 'warstwy', 'warstw', 'warstwy') +
                        (waste ? ' +' + wsNum(waste) + '%' : '') + ')');
                }

                var perPack = num('#wsCovPerPack', 0);
                /** @type {number | null} */
                var packs = null;
                if (perPack > 0) {
                    packs = Math.ceil(qty / perPack);
                    lines.push('Opakowania: ' + packs + ' szt. (po ' + wsNum(perPack) + ' ' + unit + ')');
                }

                var price = num('#wsCovPrice', 0);
                if (price > 0 && packs != null) {
                    lines.push('Koszt: ' + deps.formatMoneyNumber(packs * price) + ' zł');
                } else if (price > 0) {
                    lines.push('Koszt: podaj „na opakowanie", by policzyć liczbę paczek');
                }
                setWsResult(el, lines.join('\n'), true);
            }

            /* ---- Tool 2A: Objętość ---- */
            function volDimToMeters() { return wsState.volDimUnit === 'cm' ? 0.01 : 1; }

            function rawVolume() {
                var k = volDimToMeters();
                if (wsState.volShape === 'box') {
                    var l = num('#wsVolL', 0) * k, w = num('#wsVolW', 0) * k, d = num('#wsVolD', 0) * k;
                    return { vol: l * w * d, ok: l > 0 && w > 0 && d > 0 };
                }
                if (wsState.volShape === 'cylinder') {
                    var dia = num('#wsVolDia', 0) * k, h = num('#wsVolH', 0) * k, r = dia / 2;
                    return { vol: Math.PI * r * r * h, ok: dia > 0 && h > 0 };
                }
                var area = num('#wsVolArea', 0), thick = num('#wsVolThick', 0) * 0.01;
                return { vol: area * thick, ok: area > 0 && thick > 0 };
            }

            function totalVolume() {
                var rv = rawVolume();
                var count = num('#wsVolCount', 1) || 1;
                return { total: rv.vol * count, single: rv.vol, ok: rv.ok, count: count };
            }

            function renderVolume() {
                var el = $('#wsVolResult');
                var r = totalVolume();
                if (!r.ok) { setWsResult(el, 'Podaj wymiary…', false); return; }
                var lines = [];
                var useCm3 = r.total > 0 && (r.total < 0.01 || (wsState.volDimUnit === 'cm' && r.total < 0.1));
                if (useCm3) {
                    lines.push('Objętość: ' + wsNum(r.total * 1e6) + ' cm³');
                    if (r.count !== 1) lines.push('(1 szt.: ' + wsNum(r.single * 1e6) + ' cm³ × ' + wsNum(r.count) + ')');
                } else {
                    lines.push('Objętość: ' + wsNum(r.total) + ' m³');
                    if (r.count !== 1) lines.push('(1 szt.: ' + wsNum(r.single) + ' m³ × ' + wsNum(r.count) + ')');
                }
                var liters = r.total * 1000;
                lines.push(wsNum(liters) + ' ' + wsPlural(liters, 'litr', 'litry', 'litrów', 'litra'));
                var perBag = num('#wsVolPerBag', 0);
                /** @type {number | null} */
                var bags = null;
                if (perBag > 0) {
                    bags = Math.ceil(liters / perBag);
                    lines.push('Worki: ' + bags + ' szt. (po ' + wsNum(perBag) + ' l)');
                }
                var bagPrice = num('#wsVolBagPrice', 0);
                if (bagPrice > 0 && bags != null) {
                    lines.push('Koszt: ' + deps.formatMoneyNumber(bags * bagPrice) + ' zł');
                } else if (bagPrice > 0) {
                    lines.push('Koszt: podaj „litry z worka”, by policzyć liczbę worków');
                }
                setWsResult(el, lines.join('\n'), true);
            }

            /* ---- Tool 3B: Siatka punktów (2D) ---- */
            function renderGrid() {
                var el = $('#wsGridResult');
                var unit = wsState.gridUnit;
                var W = num('#wsGridW', 0), H = num('#wsGridH', 0);
                if (!(W > 0) || !(H > 0)) { setWsResult(el, 'Podaj wymiary pola…', false); return; }

                var cols, rows, dx, dy, lines = [];
                if (wsState.gridMode === 'spacing') {
                    dx = num('#wsGridDx', 0); dy = num('#wsGridDy', 0);
                    if (!(dx > 0) || !(dy > 0)) { setWsResult(el, 'Podaj odstępy dx i dy…', false); return; }
                    cols = Math.floor(W / dx + 1e-9) + 1;
                    rows = Math.floor(H / dy + 1e-9) + 1;
                    lines.push('Punktów: ' + (cols * rows) + ' (' + cols + ' × ' + rows + ')');
                    lines.push('Odstęp: ' + wsNum(dx) + ' × ' + wsNum(dy) + ' ' + unit);
                    var lx = W - (cols - 1) * dx, ly = H - (rows - 1) * dy;
                    if (lx > 1e-6 || ly > 1e-6) lines.push('Zapas: X=' + wsNum(lx) + ', Y=' + wsNum(ly) + ' ' + unit);
                } else {
                    cols = Math.max(1, Math.round(num('#wsGridCols', 1) || 1));
                    rows = Math.max(1, Math.round(num('#wsGridRows', 1) || 1));
                    dx = cols > 1 ? W / (cols - 1) : 0;
                    dy = rows > 1 ? H / (rows - 1) : 0;
                    lines.push('Punktów: ' + (cols * rows) + ' (' + cols + ' × ' + rows + ')');
                    lines.push('Odstęp: dx=' + wsNum(dx) + ' × dy=' + wsNum(dy) + ' ' + unit);
                }
                setWsResult(el, lines.join('\n'), true);
            }

            /* ---- Tool 4A: Spadek / nachylenie ---- */
            function updateSlVarLabel() {
                var lab = $('#wsSlVarLabel'), inp = $input('#wsSlVar');
                if (!lab) return;
                if (wsState.slMode === 'percent') { lab.textContent = 'Spadek (%)'; if (inp) inp.placeholder = 'np. 2'; }
                else if (wsState.slMode === 'deg') { lab.textContent = 'Kąt (°)'; if (inp) inp.placeholder = 'np. 30'; }
                else { lab.textContent = 'Różnica wysokości'; if (inp) inp.placeholder = 'np. 15'; }
            }

            function renderSlope() {
                var el = $('#wsSlResult');
                var L = num('#wsSlLength', NaN);
                var v = num('#wsSlVar', NaN);
                if (!(L > 0) || isNaN(v)) { setWsResult(el, 'Podaj wartości…', false); return; }

                var pct, ang, H;
                if (wsState.slMode === 'percent') { pct = v; ang = Math.atan(pct / 100); H = L * pct / 100; }
                else if (wsState.slMode === 'deg') { ang = v * Math.PI / 180; pct = Math.tan(ang) * 100; H = L * Math.tan(ang); }
                else { H = v; ang = Math.atan2(H, L); pct = H / L * 100; }

                var angDeg = ang * 180 / Math.PI;
                if (Math.abs(Math.cos(ang)) < 1e-9) { // tan(90°) nie istnieje: pion nie ma spadku w % ani długości w poziomie
                    setWsResult(el, 'Kąt: ' + wsNum(angDeg) + ' °\nSpadek: pionowo', true);
                    return;
                }
                var skos = Math.sqrt(L * L + H * H);
                var lines = [];
                lines.push('Spadek: ' + wsNum(pct) + ' %');
                lines.push('Kąt: ' + wsNum(angDeg) + ' °');
                lines.push(Math.abs(H) > 1e-9 ? 'Stosunek: 1 : ' + wsNum(Math.abs(L / H)) : 'Stosunek: płasko');
                lines.push('Różnica wysokości: ' + wsNum(H));
                lines.push('Długość skosu: ' + wsNum(skos));
                setWsResult(el, lines.join('\n'), true);
            }

            /* ---- Tool 4B: Kąt prosty (Pitagoras) ---- */
            function updatePyLabels() {
                var la = $('#wsPyALabel'), lb = $('#wsPyBLabel'), ia = $input('#wsPyA'), ib = $input('#wsPyB');
                if (!la || !lb) return;
                if (wsState.pyMode === 'leg') {
                    la.textContent = 'Przeciwprostokątna c'; if (ia) ia.placeholder = 'np. 5';
                    lb.textContent = 'Znane ramię a'; if (ib) ib.placeholder = 'np. 3';
                } else {
                    la.textContent = 'Bok a'; if (ia) ia.placeholder = 'np. 3';
                    lb.textContent = 'Bok b'; if (ib) ib.placeholder = 'np. 4';
                }
            }

            function renderPy() {
                var el = $('#wsPyResult');
                var a = num('#wsPyA', NaN), b = num('#wsPyB', NaN);
                if (wsState.pyMode === 'leg') {
                    if (!(a > 0) || !(b > 0)) { setWsResult(el, 'Podaj przeciwprostokątną i ramię…', false); return; }
                    if (a <= b) { setWsResult(el, 'Przeciwprostokątna musi być większa od ramienia', false); return; }
                    setWsResult(el, 'Brakujące ramię: ' + wsNum(Math.sqrt(a * a - b * b)), true);
                } else {
                    if (!(a > 0) || !(b > 0)) { setWsResult(el, 'Podaj boki…', false); return; }
                    setWsResult(el, 'Przeciwprostokątna (przekątna): ' + wsNum(Math.sqrt(a * a + b * b)), true);
                }
            }

            /* ---- Tool 4C: Pole widzenia (kamera / czujnik / reflektor) ---- */
            /** @param {number} ang @param {number} azimuth */
            function updateFovPreview(ang, azimuth) {
                var path = $('#wsFovWedge');
                if (!path) return;
                if (!(ang > 0)) { path.setAttribute('d', ''); return; }
                var capped = Math.min(ang, 360);
                var cx = 80, cy = 50, R = 38;
                var half = capped * Math.PI / 360;
                var base = (-90 + (azimuth || 0)) * Math.PI / 180;
                var a1 = base - half, a2 = base + half;
                var p1x = (cx + R * Math.cos(a1)).toFixed(2), p1y = (cy + R * Math.sin(a1)).toFixed(2);
                var p2x = (cx + R * Math.cos(a2)).toFixed(2), p2y = (cy + R * Math.sin(a2)).toFixed(2);
                var largeArc = capped > 180 ? 1 : 0;
                path.setAttribute('d', 'M' + cx + ',' + cy + ' L' + p1x + ',' + p1y +
                    ' A' + R + ',' + R + ' 0 ' + largeArc + ' 1 ' + p2x + ',' + p2y + ' Z');
            }

            function renderFov() {
                var el = $('#wsFovResult');
                var ang = num('#wsFovAngle', NaN), r = num('#wsFovRange', NaN);
                var az = num('#wsFovAzimuth', NaN);
                updateFovPreview(ang, isFinite(az) ? az : 0);
                if (ang > 0 && r > 0) {
                    var rad = Math.min(ang, 360) * Math.PI / 180;
                    var lines = [];
                    if (ang < 180) {
                        lines.push('Szerokość na wprost (na zasięgu ' + wsNum(r) + '): ' + wsNum(2 * r * Math.tan(rad / 2)));
                    } else {
                        lines.push('Kąt ≥ 180° — brak „szerokości na wprost" (widok dookolny).');
                    }
                    lines.push('Pole pokrycia: ' + wsNum(0.5 * r * r * rad));
                    lines.push('Łuk na zasięgu: ' + wsNum(r * rad));
                    if (isFinite(az)) {
                        lines.push('Kierunek: azymut ' + wsNum(az) + '°');
                        if (ang < 360) {
                            var norm360 = function (/** @type {number} */ d) { d = d % 360; return d < 0 ? d + 360 : d; };
                            lines.push('Azymut rogów: lewy ' + wsNum(norm360(az - ang / 2)) + '°, prawy ' + wsNum(norm360(az + ang / 2)) + '°');
                        }
                    }
                    setWsResult(el, lines.join('\n'), true);
                } else {
                    setWsResult(el, 'Podaj kąt i zasięg…', false);
                }
                var nEl = $('#wsFovNeedResult');
                if (nEl) {
                    var nw = num('#wsFovNeedWidth', NaN), nd = num('#wsFovNeedDist', NaN);
                    if (nw > 0 && nd > 0) {
                        var need = 2 * Math.atan2(nw / 2, nd) * 180 / Math.PI;
                        setWsResult(nEl, 'Potrzebny kąt widzenia: ≈ ' + wsNum(need) + '°' +
                            '\n(by z ' + wsNum(nd) + ' objąć szerokość ' + wsNum(nw) + ')', true);
                    } else {
                        setWsResult(nEl, 'Podaj szerokość i odległość…', false);
                    }
                }
            }

            /* ---- Tool 5A: Moc / prąd / napięcie (Ohm) ---- */
            function updateElLabels() {
                var la = $('#wsElALabel'), lb = $('#wsElBLabel'), ia = $input('#wsElA'), ib = $input('#wsElB');
                if (!la || !lb) return;
                if (wsState.elMode === 'PU') {
                    la.textContent = 'Moc (W)'; if (ia) ia.placeholder = 'np. 2000';
                    lb.textContent = 'Napięcie (V)'; if (ib) ib.placeholder = 'np. 230';
                } else if (wsState.elMode === 'PI') {
                    la.textContent = 'Moc (W)'; if (ia) ia.placeholder = 'np. 2000';
                    lb.textContent = 'Prąd (A)'; if (ib) ib.placeholder = 'np. 10';
                } else {
                    la.textContent = 'Napięcie (V)'; if (ia) ia.placeholder = 'np. 230';
                    lb.textContent = 'Prąd (A)'; if (ib) ib.placeholder = 'np. 10';
                }
            }

            function renderEl() {
                var el = $('#wsElResult');
                var a = num('#wsElA', NaN), b = num('#wsElB', NaN);
                if (!(a > 0) || !(b > 0)) { setWsResult(el, 'Podaj wartości…', false); return; }
                var U, I, P;
                if (wsState.elMode === 'PU') { P = a; U = b; I = U !== 0 ? P / U : 0; }
                else if (wsState.elMode === 'PI') { P = a; I = b; U = I !== 0 ? P / I : 0; }
                else { U = a; I = b; P = U * I; }
                var R = I > 0 ? U / I : null;
                var lines = [
                    'Napięcie: ' + wsNum(U) + ' V',
                    'Prąd: ' + wsNum(I) + ' A',
                    'Moc: ' + wsNum(P) + ' W',
                ];
                if (R != null) lines.push('Opór: ' + wsNum(R) + ' Ω');
                setWsResult(el, lines.join('\n'), true);
            }

            /* ---- Tool 5B: Koszt energii ---- */
            function renderEnergy() {
                var el = $('#wsEnResult');
                var power = num('#wsEnPower', 0), hours = num('#wsEnHours', 0), days = num('#wsEnDays', 0);
                if (!(power > 0) || !(hours > 0) || !(days > 0)) { setWsResult(el, 'Podaj moc i czas…', false); return; }
                var kwh = power / 1000 * hours * days;
                var lines = ['Zużycie: ' + wsNum(kwh) + ' kWh'];
                var price = num('#wsEnPrice', 0);
                if (price > 0) lines.push('Koszt: ' + deps.formatMoneyNumber(kwh * price) + ' zł');
                setWsResult(el, lines.join('\n'), true);
            }

            /* ---- Tool 5C: Spadek napięcia na kablu ---- */
            function renderVd() {
                var el = $('#wsVdResult');
                var L = num('#wsVdLen', 0), I = num('#wsVdCurrent', 0), S = num('#wsVdSection', 0), U = num('#wsVdVoltage', 230);
                if (!(L > 0) || !(I > 0) || !(S > 0)) { setWsResult(el, 'Podaj dane kabla…', false); return; }
                var rho = wsState.vdMat === 'al' ? 0.0282 : 0.0175; // Ω·mm²/m
                var factor = wsState.vdPhase === '3' ? Math.sqrt(3) : 2;
                var dU = factor * L * I * rho / S;
                var lines = ['Spadek napięcia: ' + wsNum(dU) + ' V'];
                if (U > 0) lines.push('Spadek: ' + wsNum(dU / U * 100) + ' %');
                setWsResult(el, lines.join('\n'), true);
            }

            /* ---- Tool 6A: Przelicznik jednostek ---- */
            /** @type {Record<string, { units: Record<string, number>, def: [string, string] }>} */
            var WS_UNITS = {
                length: { units: { 'mm': 0.001, 'cm': 0.01, 'm': 1, 'km': 1000, 'cal': 0.0254, 'stopa': 0.3048 }, def: ['m', 'cm'] },
                area:   { units: { 'mm²': 1e-6, 'cm²': 1e-4, 'm²': 1, 'ar': 100, 'ha': 10000, 'km²': 1e6 }, def: ['m²', 'cm²'] },
                volume: { units: { 'ml': 0.001, 'l': 1, 'cm³': 0.001, 'm³': 1000 }, def: ['m³', 'l'] },
                weight: { units: { 'g': 0.001, 'kg': 1, 't': 1000 }, def: ['kg', 'g'] },
            };

            function populateConvSelects() {
                var cat = WS_UNITS[wsState.convCat];
                var fromSel = $select('#wsConvFrom'), toSel = $select('#wsConvTo');
                if (!cat || !fromSel || !toSel) return;
                fromSel.replaceChildren();
                toSel.replaceChildren();
                Object.keys(cat.units).forEach(function (u) {
                    var o1 = document.createElement('option'); o1.value = u; o1.textContent = u; fromSel.appendChild(o1);
                    var o2 = document.createElement('option'); o2.value = u; o2.textContent = u; toSel.appendChild(o2);
                });
                fromSel.value = cat.def[0];
                toSel.value = cat.def[1];
            }

            function renderConv() {
                var el = $('#wsConvResult');
                var v = num('#wsConvValue', NaN);
                if (isNaN(v)) { setWsResult(el, 'Podaj wartość…', false); return; }
                var cat = WS_UNITS[wsState.convCat];
                var fromSel = $select('#wsConvFrom'), toSel = $select('#wsConvTo');
                if (!cat || !fromSel || !toSel) { setWsResult(el, 'Podaj wartość…', false); return; }
                var units = cat.units;
                var from = fromSel.value, to = toSel.value;
                if (!(from in units) || !(to in units)) { setWsResult(el, 'Podaj wartość…', false); return; }
                var result = v * units[from] / units[to];
                setWsResult(el, wsNum(v, 4) + ' ' + from + ' = ' + wsNum(result, 4) + ' ' + to, true);
            }

            function renderAll() {
                renderArea(); renderCoverage(); renderVolume(); renderGrid();
                renderSlope(); renderPy(); renderFov(); renderEl();
                renderEnergy(); renderVd(); renderConv();
            }

            function applyShapeVisibility() {
                if (!panel) return;
                panel.querySelectorAll('[data-shape-fields]').forEach(function (node) {
                    var box = /** @type {HTMLElement} */ (node);
                    box.hidden = box.getAttribute('data-shape-fields') !== wsState.shape;
                });
            }

            function applyVolShapeVisibility() {
                if (!panel) return;
                panel.querySelectorAll('[data-volshape-fields]').forEach(function (node) {
                    var box = /** @type {HTMLElement} */ (node);
                    box.hidden = box.getAttribute('data-volshape-fields') !== wsState.volShape;
                });
                var dimGroup = $('#wsVolDimUnitGroup');
                if (dimGroup) dimGroup.hidden = wsState.volShape === 'areaThick';
            }

            function applyGridModeVisibility() {
                var countGroup = $('#wsGridCountGroup'), spacingGroup = $('#wsGridSpacingGroup');
                if (countGroup) countGroup.hidden = wsState.gridMode === 'spacing';
                if (spacingGroup) spacingGroup.hidden = wsState.gridMode !== 'spacing';
            }

            /* ---- Wiązania ---- */
            bindToggle('#wsShapeToggle', 'data-shape', function (v) { wsState.shape = v; applyShapeVisibility(); renderArea(); });
            bindToggle('#wsDimUnitToggle', 'data-dimunit', function (v) { wsState.dimUnit = v; renderArea(); });
            bindToggle('#wsCovModeToggle', 'data-covmode', function (v) { wsState.covMode = v; updateCovRateLabel(); renderCoverage(); });
            bindToggle('#wsVolShapeToggle', 'data-volshape', function (v) { wsState.volShape = v; applyVolShapeVisibility(); renderVolume(); });
            bindToggle('#wsVolDimUnitToggle', 'data-voldimunit', function (v) { wsState.volDimUnit = v; renderVolume(); });
            bindToggle('#wsGridUnitToggle', 'data-gridunit', function (v) { wsState.gridUnit = v; renderGrid(); });
            bindToggle('#wsGridModeToggle', 'data-gridmode', function (v) { wsState.gridMode = v; applyGridModeVisibility(); renderGrid(); });
            bindToggle('#wsSlModeToggle', 'data-slmode', function (v) { wsState.slMode = v; updateSlVarLabel(); renderSlope(); });
            bindToggle('#wsPyModeToggle', 'data-pymode', function (v) { wsState.pyMode = v; updatePyLabels(); renderPy(); });
            bindToggle('#wsElModeToggle', 'data-elmode', function (v) { wsState.elMode = v; updateElLabels(); renderEl(); });
            bindToggle('#wsVdMatToggle', 'data-vdmat', function (v) { wsState.vdMat = v; renderVd(); });
            bindToggle('#wsVdPhaseToggle', 'data-vdphase', function (v) {
                wsState.vdPhase = v;
                var volt = $input('#wsVdVoltage');
                if (volt && (!volt.value.trim() || (!volt.dataset.userEdited && /^(?:230|400)$/.test(volt.value.trim())))) { // własne napięcie zostaje
                    volt.value = v === '3' ? '400' : '230';
                    delete volt.dataset.userEdited;
                }
                renderVd();
            });
            bindToggle('#wsConvCatToggle', 'data-convcat', function (v) { wsState.convCat = v; populateConvSelects(); renderConv(); });
            var convFrom = $select('#wsConvFrom'), convTo = $select('#wsConvTo');
            if (convFrom) convFrom.addEventListener('change', renderConv);
            if (convTo) convTo.addEventListener('change', renderConv);

            panel.addEventListener('input', function (e) {
                var t = /** @type {HTMLElement | null} */ (e.target);
                if (!t || !t.matches('input')) return;
                if ((t.id === 'wsCovUnit' || t.id === 'wsVdVoltage') && e.isTrusted) t.dataset.userEdited = '1';
                renderAll();
            });
            panel.addEventListener('change', function (e) {
                var t = /** @type {HTMLElement | null} */ (e.target);
                if (!t || !t.matches('input[type="checkbox"]')) return;
                renderAll();
            });

            var toCov = $('#wsAreaToCoverageBtn');
            if (toCov) toCov.addEventListener('click', function () {
                var r = netArea();
                if (!r.ok) { deps.showToast('Najpierw podaj wymiary', 'error'); return; }
                var covArea = $input('#wsCovArea');
                if (covArea) {
                    covArea.value = deps.formatRawNum(r.net);
                    renderCoverage();
                    covArea.scrollIntoView({ behavior: deps.smoothOrAuto(), block: 'center' });
                }
                deps.showToast('▽ Przeniesiono pole: ' + wsNum(r.net) + ' m²', 'success');
            });

            // [EN] Tap wyniku = kopiuj; przytrzymaj = do notatnika (T1-2) + jawne przyciski Kopiuj / Do notatki (audyt #16)
            ['#wsAreaResult', '#wsCovResult', '#wsVolResult', '#wsGridResult', '#wsSlResult', '#wsPyResult', '#wsFovResult', '#wsFovNeedResult', '#wsElResult', '#wsEnResult', '#wsVdResult', '#wsConvResult'].forEach(function (sel) {
                var el = $(sel);
                if (!el) return;
                function wsResultText() {
                    if (!el) return '';
                    var t = (el.textContent || '').trim();
                    if (!t || t.indexOf('Podaj') === 0) return '';
                    return t;
                }
                function wsNoteLine() {
                    if (!el) return '';
                    var t = wsResultText();
                    if (!t) return '';
                    var lbl = NP_WS_LABELS[el.id] || 'Wynik';
                    var first = t.split('\n')[0].trim();
                    if (el.id === 'wsConvResult' && first.indexOf('=') !== -1) {
                        first = (first.split('=').pop() || '').trim();
                    } else {
                        first = first.replace(/^[^:]+:\s*/, '');
                    }
                    first = first.replace(/^≈\s*/, '').replace(/\s*\([^)]*\)\s*$/, '').trim();
                    var candidate = lbl + ': ' + first;
                    var npOk = false;
                    try {
                        if (typeof deps.evalNotepadLines === 'function') {
                            var npRes = deps.evalNotepadLines(candidate)[0];
                            npOk = !!(npRes && !npRes.noResult && (npRes.value !== null || npRes.text));
                        } else if (typeof deps.evalCalcExpression === 'function') {
                            var probe = deps.evalCalcExpression(first);
                            npOk = !!(probe && (probe.value !== null || probe.text != null || probe.big));
                        }
                    } catch (e) {}
                    if (npOk) return candidate;
                    var numUnit = first.match(/^(-?\d[\d\s\u00a0\u202f]*(?:[.,]\d+)?)\s*(.*)$/);
                    if (numUnit) {
                        var numClean = numUnit[1].replace(/[\s\u00a0\u202f]+/g, ' ').trim();
                        var unitTail = (numUnit[2] || '').trim();
                        return unitTail ? (lbl + ' (' + unitTail + '): ' + numClean) : (lbl + ': ' + numClean);
                    }
                    return candidate;
                }
                el.addEventListener('click', function () {
                    if (!el) return;
                    if (el.dataset.longPressed === 'true') { delete el.dataset.longPressed; return; }
                    var t = wsResultText();
                    if (!t) return;
                    deps.copyText(t).then(function () { deps.toastCopied(t); }).catch(function () {});
                });
                bindLongPressNotepad(el, wsNoteLine);

                var bar = document.createElement('div');
                bar.className = 'ws-result-actions';
                bar.hidden = true;
                var copyBtn = document.createElement('button');
                copyBtn.type = 'button';
                copyBtn.className = 'ws-res-btn';
                copyBtn.innerHTML = '<svg class="ui-icon" aria-hidden="true"><use href="#i-copy"/></svg><span>Kopiuj</span>';
                copyBtn.addEventListener('click', function () {
                    var t = wsResultText();
                    if (t) deps.copyText(t).then(function () { deps.toastCopied(t); }).catch(function () {});
                });
                var noteBtn = document.createElement('button');
                noteBtn.type = 'button';
                noteBtn.className = 'ws-res-btn';
                noteBtn.innerHTML = '<svg class="ui-icon" aria-hidden="true"><use href="#i-notes"/></svg><span>Do notatki</span>';
                noteBtn.addEventListener('click', function () {
                    var line = wsNoteLine();
                    if (line) deps.appendToNotepad(line);
                });
                bar.appendChild(copyBtn);
                bar.appendChild(noteBtn);
                el.insertAdjacentElement('afterend', bar);
                _wsActionBars[el.id] = bar;
            });

            applyShapeVisibility();
            applyVolShapeVisibility();
            applyGridModeVisibility();
            updateCovRateLabel();
            updateSlVarLabel();
            updatePyLabels();
            updateElLabels();
            populateConvSelects();
            renderAll();
        }

        /* ── Stan pól do zapisu sesji (K15, app.js) ── */
        /** Pola z id, bez wyszukiwarki. @returns {(HTMLInputElement | HTMLSelectElement)[]} */
        function stateFields() {
            return Array.from(document.querySelectorAll('#panel-warsztat input[id]:not([type="search"]), #panel-warsztat select[id]'));
        }
        /** Przełączniki (jednostka, kształt, tryb): przyciski w kontenerze z id. @returns {HTMLElement[]} */
        function stateToggles() {
            return Array.from(document.querySelectorAll('#panel-warsztat .unit-toggle[id], #panel-warsztat .axis-toggle[id], #panel-warsztat .mode-toggle[id]'));
        }
        /** Przelicznik poznajemy po pierwszym polu, bo <details> nie mają id. @param {Element} d */
        function toolKey(d) { var f = d.querySelector('input[id]'); return f ? f.id : ''; }

        /** Przed init() listy jednostek są puste, więc nie ma czego zapisywać. */
        function getState() {
            if (!_initialized) return null;
            /** @type {{ f: Record<string, string | boolean>, t: Record<string, number>, open: string[] }} */
            var s = { f: {}, t: {}, open: [] };
            stateFields().forEach(function (el) { s.f[el.id] = el instanceof HTMLInputElement && el.type === 'checkbox' ? el.checked : el.value; });
            stateToggles().forEach(function (box) { s.t[box.id] = Array.from(box.querySelectorAll('button')).findIndex(function (b) { return b.classList.contains('active'); }); });
            document.querySelectorAll('#panel-warsztat details[open]').forEach(function (d) { s.open.push(toolKey(d)); });
            return s;
        }
        /** Po init(). Dane pochodzą z localStorage: nieznane albo złe wartości są pomijane. @param {any} s */
        function setState(s) {
            if (!s || typeof s !== 'object') return;
            var f = s.f || {}, t = s.t || {}, open = Array.isArray(s.open) ? s.open : [];
            // najpierw przełączniki: zmieniają listy jednostek i domyślne napięcie, a wpisane wartości mają wygrać
            stateToggles().forEach(function (box) {
                var i = t[box.id], btn = Number.isInteger(i) && box.querySelectorAll('button')[i];
                if (btn && !btn.classList.contains('active')) btn.click();
            });
            stateFields().forEach(function (el) {
                var v = f[el.id];
                if (el instanceof HTMLInputElement && el.type === 'checkbox') { if (typeof v === 'boolean') el.checked = v; return; }
                if (typeof v !== 'string') return;
                var before = el.value;
                el.value = v.slice(0, 200);
                if (!el.value && (v || el instanceof HTMLSelectElement)) el.value = before; // np. litery w polu liczbowym albo jednostka spoza listy
            });
            document.querySelectorAll('#panel-warsztat details').forEach(function (d) {
                if (open.indexOf(toolKey(d)) !== -1) /** @type {HTMLDetailsElement} */ (d).open = true;
            });
            if (engLength) engLength.dispatchEvent(new Event('input', { bubbles: true })); // przelicza Kreator i wszystkie wyniki
        }

        // Wiązania niezależne od opóźnionego init() (tak samo jak wcześniej w app.js)
        bindKreatorEvents();
        bindWarsztatSelectOnFocus();
        bindWarsztatSearch();

        return {
            init: init,
            filter: filterWarsztat,
            getState: getState,
            setState: setState,
            updateKreatorModeUI: updateKreatorModeUI,
            updateKreatorPreview: updateKreatorPreview,
            generateCommandFromForm: generateCommandFromForm,
        };
    }

    /** @type {any} */ (window).MATM0_WARSZTAT = { create: create };
})();
