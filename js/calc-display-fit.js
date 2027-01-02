// @ts-check
/* ============================================================
   [PL] Pomiar i dopasowanie ekranika kalkulatora: rozmiar czcionki
        wyrażenia i wyniku, łamanie na 2 linie, canvas-pomiar szerokości,
        rysowanie wyniku-wzoru (MathLive + ResultFlow) oraz budżet wysokości.
   [EN] Calculator display measurement & auto-fit subsystem (MATM0_CALC_FIT).
   ============================================================ */
(function () {
    'use strict';

    /**
     * @typedef {Object} CalcFitDeps
     * @property {any} calcExpr
     * @property {any} calcResult
     * @property {any} calcApprox
     * @property {any} calcFormula
     * @property {any} calcLiveHint
     * @property {any} calcEmptySuggest
     * @property {any} calcExplain
     * @property {any} calcExplainTip
     * @property {any} nfBridge
     * @property {any} reduceMotion
     * @property {() => any} getCalcPh
     * @property {() => string} getTargetDisplay
     * @property {() => void} clearWasLoading
     * @property {(prev: string, next: string, beforeMutate?: () => void) => void} applyResultMarkupFromFit
     * @property {(prev: string, next: string, beforeMutate?: () => void) => void} renderCalcResult
     * @property {(el: any, text: string) => void} setResultMarkup
     * @property {() => any[]} calcResultSiblings
     * @property {() => boolean} calcAssistWide
     * @property {() => boolean} calcSentence
     * @property {() => boolean} isCalcMobileLayout
     * @property {() => boolean} usesCalcFlexSplit
     * @property {() => any} getCalcLayoutTune
     * @property {() => void} fitCalcLayout
     * @property {() => void} placeInlineHint
     * @property {() => void} updatePlaceholderMarquee
     * @property {() => Promise<any>} loadFormulaLib
     * @property {(s: string) => boolean} needsTightMarkup
     * @property {(s: string) => string} htmlTightResult
     * @property {(s: string) => string} groupBigIntStr
     */

    /** @param {string} sel @returns {any} */
    function $(sel) { return document.querySelector(sel); }

    /** @param {CalcFitDeps} deps */
    function create(deps) {
        var calcExpr = deps.calcExpr;
        var calcResult = deps.calcResult;
        var calcApprox = deps.calcApprox;
        var calcFormula = deps.calcFormula;
        var calcLiveHint = deps.calcLiveHint;
        var calcEmptySuggest = deps.calcEmptySuggest;
        var calcExplain = deps.calcExplain;
        var calcExplainTip = deps.calcExplainTip;
        var _NF_BRIDGE = deps.nfBridge;
        var _reduceMotion = deps.reduceMotion;
        var _applyResultMarkupFromFit = deps.applyResultMarkupFromFit;
        var renderCalcResult = deps.renderCalcResult;
        var _setResultMarkup = deps.setResultMarkup;
        var _calcResultSiblings = deps.calcResultSiblings;
        var _calcAssistWide = deps.calcAssistWide;
        var _calcSentence = deps.calcSentence;
        var _isCalcMobileLayout = deps.isCalcMobileLayout;
        var _usesCalcFlexSplit = deps.usesCalcFlexSplit;
        var getCalcLayoutTune = deps.getCalcLayoutTune;
        var fitCalcLayout = deps.fitCalcLayout;
        var _placeInlineHint = deps.placeInlineHint;
        var updatePlaceholderMarquee = deps.updatePlaceholderMarquee;
        var _loadFormulaLib = deps.loadFormulaLib;
        var _needsTightMarkup = deps.needsTightMarkup;
        var _htmlTightResult = deps.htmlTightResult;
        var groupBigIntStr = deps.groupBigIntStr;

        // [EN] Padding ekranika z pamięci: zależy od klas, zmiennych ustawianych w JS i rozmiaru (ResizeObserver ekranika zeruje).
        //      getComputedStyle tuż po zapisie fontu/klasy przeliczał styl ~11× przy łamaniu wyniku na 2 linie.
        var _calcDispPadKey = '', _calcDispPad = 0;
        function _calcDisplayPad(display) {
            if (!display) return 0;
            var card = display.closest('.card');
            var key = (document.body ? document.body.className : '') + '|' + display.className + '|' +
                display.style.getPropertyValue('--calc-display-pad-bottom') + '|' +
                (card ? card.className + '|' + card.style.getPropertyValue('--calc-display-pad-y') : '');
            if (key !== _calcDispPadKey) {
                var cs = getComputedStyle(display);
                _calcDispPad = (parseFloat(cs.paddingTop) || 0) + (parseFloat(cs.paddingBottom) || 0);
                _calcDispPadKey = key;
            }
            return _calcDispPad;
        }
        function _calcIsEmpty() {
            return !calcExpr || !calcExpr.value;
        }
        // [EN] clientHeight ekranika z pamięci, zerowanej ResizeObserverem (jak szerokość wiersza w _calcResultMaxWidth;
        //      zmianę rozmiaru i tak dopasowuje onResize). Odczyt w środku dopasowania wyniku, po zapisach fontu i klas,
        //      wymuszał pełny układ 25+ kolumn toczenia kilka razy na stuknięcie (ok. 30 ms przy łamaniu na 2 linie).
        var _calcDispHObs = null, _calcDispHEl = null, _calcDispH = -1;
        function _calcDisplayClientH(display) {
            if (typeof ResizeObserver !== 'function') return display.clientHeight;
            if (_calcDispHEl !== display) {
                if (!_calcDispHObs) _calcDispHObs = new ResizeObserver(function() { _calcDispH = -1; _calcDispPadKey = ''; });
                if (_calcDispHEl) _calcDispHObs.unobserve(_calcDispHEl);
                _calcDispHEl = display;
                _calcDispH = -1;
                _calcDispHObs.observe(display);
            }
            if (_calcDispH < 0) _calcDispH = display.clientHeight;
            return _calcDispH;
        }
        function _calcDisplayInnerH(display) {
            if (!display) return 0;
            return Math.max(0, _calcDisplayClientH(display) - _calcDisplayPad(display));
        }
        function _calcResultReserve(display, resultRow) {
            var t = getCalcLayoutTune();
            var gap = t.exprResultGap != null ? t.exprResultGap : 6;
            var rh = _calcResultStableRowPx(); // [EN] bazowy font × linie — bez yo-yo przy shrink / separatorze
            if (_calcIsEmpty()) {
                if (t.resultReserveEmpty != null) return t.resultReserveEmpty;
                var slackE = t.resultAnimSlackEmpty != null ? t.resultAnimSlackEmpty : 0;
                return rh + gap + slackE;
            }
            if (t.resultReserveActive != null) return t.resultReserveActive;
            var slack = t.resultAnimSlack != null ? t.resultAnimSlack : 4;
            var minR = t.resultReserveMin != null ? t.resultReserveMin : 36;
            return Math.max(minR, rh) + gap + slack;
        }
        // [EN] Wysokość wiersza — malowana w DOM (inline shrink), nie sztywno 2× base font
        function _calcResultStableRowPx() {
            if (_drawH) return _drawH; // [EN] wynik-rysunek ma wysokość z własnego układu (_drawCalcResult)
            if (calcResult) {
                var painted = _calcResultPaintedHeight();
                if (painted > 0) return painted;
            }
            var fs = _calcResultBaseFontPx();
            if (calcResult) {
                var inlineFs = parseFloat(calcResult.style.fontSize);
                if (isFinite(inlineFs) && inlineFs > 0) fs = inlineFs;
            }
            return _calcResultStableLinePx(fs) * (_calcResultWrapLines || 1);
        }
        function _syncResultRowStable(display) {
            if (!display) return 0;
            var rh = _calcResultStableRowPx();
            var nextMin = rh + 'px';
            if (display.style.getPropertyValue('--calc-result-row-min') !== nextMin) {
                display.style.setProperty('--calc-result-row-min', nextMin);
            }
            return rh;
        }
        // [EN] Stable row height when JS fitted inline font — avoids reserve yo-yo during CSS transition
        function _calcResultStableLinePx(fsPx) {
            // [EN] W 2 liniach line-height = var(--calc-result-wrap-lh) × font, a zmienna to _wrapResultLineMul() —
            //      liczymy wprost zamiast getComputedStyle (przeliczenie stylu po każdym zapisie fontu).
            var fs = fsPx;
            if (!isFinite(fs) || fs <= 0) {
                if (!calcResult) return 44;
                fs = parseFloat(getComputedStyle(calcResult).fontSize) || 40;
            }
            var mul = (calcResult && (_calcResultWrapLines || 1) > 1) ? _wrapResultLineMul() : 1.1;
            return Math.ceil(fs * mul);
        }
        function _calcResultRowHeight() {
            if (!calcResult) return 0;
            var inlineFs = parseFloat(calcResult.style.fontSize);
            if (isFinite(inlineFs) && inlineFs > 0) {
                return _calcResultStableLinePx(inlineFs) * (_calcResultWrapLines || 1);
            }
            var row = calcResult.closest('.calc-result-row');
            return Math.max(calcResult.offsetHeight || 0, row ? row.offsetHeight : 0);
        }
        function _calcResultPaintedHeight() {
            if (!calcResult) return 0;
            var inlineFs = parseFloat(calcResult.style.fontSize);
            if (isFinite(inlineFs) && inlineFs > 0) {
                return _calcResultStableLinePx(inlineFs) * (_calcResultWrapLines || 1);
            }
            return Math.ceil(calcResult.getBoundingClientRect().height || calcResult.offsetHeight || 0);
        }
        function _applyResultFontPx(px) {
            if (!calcResult || !isFinite(px)) return;
            var nextFs = px + 'px';
            if (calcResult.style.fontSize !== nextFs) calcResult.style.fontSize = nextFs;
            if (calcResult.style.minHeight) calcResult.style.removeProperty('min-height');
            if (calcApprox && !calcApprox.hidden) { // [EN] scale ≈ with result — keeps vertical center on all viewports
                var nextApprox = Math.max(13, Math.round(px * 0.58)) + 'px';
                if (calcApprox.style.fontSize !== nextApprox) calcApprox.style.fontSize = nextApprox;
            }
        }
        function _setCssPropIfChanged(el, prop, val) {
            if (el.style.getPropertyValue(prop) !== val) el.style.setProperty(prop, val);
        }
        function _syncResultReserve(display, resultRow) {
            if (!display || !calcResult) return;
            var rh = _syncResultRowStable(display);
            var nextRes = rh > 0 ? (rh + 'px') : 'auto';
            _setCssPropIfChanged(display, '--calc-result-reserve', nextRes);
        }
        // [EN] 2-line result: bez powiększania ekranika — expr 1–2 linie @ mniejszym fontcie
        function _syncResultWrapLayout(display) {
            if (!display) return;
            var lines = _calcResultWrapLines || 1;
            var wasWrap = display.classList.contains('calc-result-wrap');
            if (lines <= 1 && !wasWrap) {
                _syncResultReserve(display, null);
                return;
            }
            var t = getCalcLayoutTune();
            var df = _displayFontTune();
            // [EN] Klasa tylko na ekraniku: kopia na .card nie miała żadnej reguły, a przeliczała styl całej karty z klawiaturą.
            if ((lines > 1) !== wasWrap) display.classList.toggle('calc-result-wrap', lines > 1);
            if (lines > 1 && calcResult) {
                var padBottom = t.resultWrapPadBottom != null ? t.resultWrapPadBottom : 6;
                var wrapExprRem = df.resultWrapExprRem != null ? df.resultWrapExprRem : 1.05;
                var wrapExprMinRem = df.resultWrapExprMinRem != null ? df.resultWrapExprMinRem : 0.82;
                var exprMaxLines = df.resultWrapExprMaxLines != null ? df.resultWrapExprMaxLines : 2;
                var rootFs = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
                var linePx = Math.ceil(wrapExprRem * rootFs * 1.3);
                _setCssPropIfChanged(display, '--calc-display-pad-bottom', padBottom + 'px');
                _setCssPropIfChanged(display, '--calc-expr-font', wrapExprRem + 'rem');
                _setCssPropIfChanged(display, '--calc-expr-min-rem', wrapExprMinRem + 'rem');
                _setCssPropIfChanged(display, '--calc-expr-wrap-lines', String(exprMaxLines));
                _setCssPropIfChanged(display, '--calc-expr-max-h', (linePx * exprMaxLines) + 'px');
                _setCssPropIfChanged(display, '--calc-expr-min', Math.min(t.exprMinHeight != null ? t.exprMinHeight : 44, linePx) + 'px');
            } else {
                display.style.removeProperty('--calc-display-pad-bottom');
                display.style.removeProperty('--calc-expr-font');
                display.style.removeProperty('--calc-expr-min-rem');
                display.style.removeProperty('--calc-expr-wrap-lines');
                display.style.removeProperty('--calc-expr-max-h');
                display.style.removeProperty('--calc-expr-min');
            }
            _syncResultReserve(display, null);
        }
        function _calcResultWrapLinePx() {
            if (!calcResult) return _calcResultLineHeightPx();
            var lines = _calcResultWrapLines || 1;
            if (lines > 1 && calcResult.offsetHeight > 0) return Math.ceil(calcResult.offsetHeight / lines);
            return _calcResultLineHeightPx();
        }
        function _calcWrappedDisplayMinH(display) {
            if (!display || !calcResult || (_calcResultWrapLines || 1) <= 1) return 0;
            var wrap = calcExpr && calcExpr.parentElement;
            if (!wrap) return 0;
            var t = getCalcLayoutTune();
            var gap = t.exprResultGap != null ? t.exprResultGap : 6;
            var padTop = t.displayPadY != null ? t.displayPadY : 12;
            var padBottom = t.resultWrapPadBottom != null ? t.resultWrapPadBottom : 6;
            var exprMin = t.resultWrapExprMinPx != null ? t.resultWrapExprMinPx : 28;
            var resultH = _calcResultPaintedHeight();
            if (resultH < 8) resultH = _calcResultWrapLinePx() * (_calcResultWrapLines || 2);
            return padTop + padBottom + Math.max(wrap.offsetHeight || 0, exprMin) + gap + resultH;
        }
        function _setCalcPanelScroll(on) {
            document.body.classList.toggle('calc-panel-scroll', !!on);
        }
        function _calcPanelScrollNeeded(t, availDetail, budget, wrapMin) {
            var c = (t.displayCurve || {}).scrollOverflow || {};
            var visible = availDetail && availDetail.visibleH > 0 ? availDetail.visibleH : 0;
            var compact = c.compactViewportPx != null ? c.compactViewportPx : 500;
            if (!_isCalcMobileLayout()) {
                // [PL] Desktop/tablet. UWAGA: `enabled` znaczy tu co innego niż na mobile
                // (tam = wymuś scroll; tu = wolno karcie wystawać), więc NIE używamy go
                // jako wyzwalacza — od tego jest forceScroll.
                if (c.forceScroll) return true;
                // Ściskamy klawiaturę dopóki jest sensownie; przy niskim oknie (np. 1280x600)
                // lepiej oddać scroll niż zejść z klawiszami do ~26 px.
                return visible > 0 && visible < compact;
            }
            if (c.enabled) return true;
            if (visible > 0 && visible < compact) return true;
            if (wrapMin > 0 && budget) {
                var df = t.displayFont || {};
                var internalWrap = df.resultWrapMaxExtraLines === 0; // [EN] wrap w budżecie — bez scrolla całego panelu
                if (!internalWrap) {
                    var cap = (budget.maxPx || 160) + (budget.wrapExtraPx || 0);
                    if (wrapMin > cap + 4) return true;
                }
            }
            return false;
        }
        function _syncExprFieldToWrap(wrap, skipMaxH) {
            if (!calcExpr || !wrap) return 0;
            if (calcExpr.style.width !== '100%') calcExpr.style.width = '100%';
            if (!_usesCalcFlexSplit()) {
                if (calcExpr.style.height) calcExpr.style.height = '';
                if (!skipMaxH && calcExpr.style.maxHeight) calcExpr.style.maxHeight = '';
                return Math.max(wrap.clientHeight, wrap.scrollHeight, 28);
            }
            if (calcExpr.style.height !== '100%') calcExpr.style.height = '100%';
            if (!skipMaxH && calcExpr.style.maxHeight !== '100%') calcExpr.style.maxHeight = '100%';
            return wrap.clientHeight || 0;
        }
        // [EN] Pusty ekran: budżet placeholdera. Aktywny: grid przydziela wiersz — bez sztucznego max.
        function _syncExprWrapBounds(display, resultRow) {
            var wrap = calcExpr && calcExpr.parentElement;
            if (!display || !wrap) return 0;
            if (!_usesCalcFlexSplit()) {
                if (wrap.style.minHeight) wrap.style.minHeight = '';
                if (wrap.style.maxHeight) wrap.style.maxHeight = '';
                return _calcExprMaxH(display, resultRow, wrap);
            }
            var t = getCalcLayoutTune();
            if (!_calcIsEmpty()) {
                if (wrap.style.minHeight) wrap.style.minHeight = '';
                if (wrap.style.maxHeight) wrap.style.maxHeight = '';
                return _calcExprMaxH(display, resultRow, wrap);
            }
            var innerH = _calcDisplayInnerH(display);
            var reserve = _calcResultReserve(display, resultRow);
            var boost = t.exprBudgetBoost != null ? t.exprBudgetBoost : 0;
            var exprMin = t.exprMinHeight != null ? t.exprMinHeight : 28;
            var maxH = Math.max(exprMin, innerH - reserve + boost);
            var wrapH = _isCalcMobileLayout() ? wrap.clientHeight : 0;
            if (wrapH >= exprMin) maxH = Math.max(maxH, wrapH);
            var nextMax = maxH + 'px';
            if (wrap.style.maxHeight !== nextMax) wrap.style.maxHeight = nextMax;
            if (wrap.style.minHeight) wrap.style.minHeight = '';
            if (t.debug) {
                console.log('[calc-expr-bounds]', { innerH: innerH, reserve: reserve, maxH: maxH, empty: true });
            }
            return maxH;
        }
        // [EN] Active: mobile grid row height; desktop uses display budget (not current wrap — avoids ~28px trap).
        function _calcExprMaxH(display, resultRow, wrap) {
            var t = getCalcLayoutTune();
            var boost = t.exprBudgetBoost != null ? t.exprBudgetBoost : 0;
            var exprMin = t.exprMinHeight != null ? t.exprMinHeight : 28;
            var innerH = _calcDisplayInnerH(display);
            var reserve = _calcResultReserve(display, resultRow);
            var budget = Math.max(exprMin, innerH - reserve + boost);
            var wrapH = (_usesCalcFlexSplit() && wrap) ? wrap.clientHeight : 0;
            if (wrapH >= exprMin) return Math.max(budget, wrapH);
            return budget;
        }
        // [EN] Last resort: wynik wyszedł poza .calc-display — zmniejsz textarea.
        function _clampResultInDisplay() {
            if (!calcExpr || !calcResult || _calcSentence()) return false; // [EN] „Zdanie”: panel rośnie, nic nie przycinamy
            var display = calcExpr.closest('.calc-display');
            var resultRow = display && display.querySelector('.calc-result-row');
            if (!display || !resultRow) return false;
            var dr = display.getBoundingClientRect();
            var rr = resultRow.getBoundingClientRect();
            if (rr.bottom <= dr.bottom + 1) return false;
            var over = Math.ceil(rr.bottom - dr.bottom) + 2;
            var wrap = calcExpr.parentElement;
            if (wrap && wrap.clientHeight > 22) {
                wrap.style.maxHeight = Math.max(22, wrap.clientHeight - over) + 'px';
            }
            var maxH = _syncExprFieldToWrap(wrap);
            if (!maxH) return false;
            var h = maxH;
            calcExpr.classList.toggle('is-clipped', calcExpr.scrollHeight > h + 1);
            calcExpr.scrollTop = calcExpr.scrollHeight - h;
            return true;
        }
        // [EN] Expr height: mieści się w wyświetlaczu; nadmiar ucinany od góry, wynik zawsze w boxie.
        function fitCalcExpr() {
            if (!calcExpr) return;
            if (_calcSentence()) { // pole rośnie w pionie (CSS), nie zmniejszamy fontu
                calcExpr.style.fontSize = '';
                calcExpr.style.maxHeight = '';
                calcExpr.style.height = ''; // [EN] po trybie klawiszy zostawało height:100% + max-height 48 px na opakowaniu → 1. linia ucięta
                if (calcExpr.parentElement) calcExpr.parentElement.style.maxHeight = '';
                var _ph = deps.getCalcPh(); if (_ph) _ph.style.fontSize = '';
                calcExpr.classList.remove('is-clipped');
                return;
            }
            var display = calcExpr.closest('.calc-display');
            var resultRow = display && display.querySelector('.calc-result-row');
            var wrap = calcExpr.parentElement;
            var wrapMode = (_calcResultWrapLines || 1) > 1;
            var hasVal = !!calcExpr.value;
            if (!wrapMode) {
                if (calcExpr.style.fontSize) calcExpr.style.fontSize = '';
                if (!hasVal && calcExpr.style.maxHeight) calcExpr.style.maxHeight = '';
                var _phC = deps.getCalcPh(); if (_phC && _phC.style.fontSize) _phC.style.fontSize = '';
            }
            if (calcExpr.classList.contains('is-clipped')) calcExpr.classList.remove('is-clipped');
            if (display && resultRow) {
                _syncResultReserve(display, resultRow);
                _syncExprWrapBounds(display, resultRow);
            }
            var maxExprH = _syncExprFieldToWrap(wrap, hasVal);
            var df = _displayFontTune();
            var wrapMaxH = wrapMode ? parseFloat(getComputedStyle(display || calcExpr).getPropertyValue('--calc-expr-max-h')) : 0;
            if (wrapMode && isFinite(wrapMaxH) && wrapMaxH > 0) maxExprH = Math.min(maxExprH || wrapMaxH, wrapMaxH);
            if (!maxExprH) {
                if (calcExpr.style.height) calcExpr.style.height = '';
                if (calcExpr.style.maxHeight) calcExpr.style.maxHeight = '';
                if (calcExpr.style.width) calcExpr.style.width = '';
                return;
            }
            if (!hasVal) return;
            var fs = df.exprRem != null ? df.exprRem : 1.25;
            if (wrapMode && df.resultWrapExprRem != null) fs = df.resultWrapExprRem;
            var minFs = wrapMode
                ? (df.resultWrapExprMinRem != null ? df.resultWrapExprMinRem : 0.82)
                : (df.exprMinRem != null ? df.exprMinRem : (_isCalcMobileLayout() ? 1 : 0.9));
            var minPx = df.exprMinPx != null ? df.exprMinPx : 16;
            var nextMaxExprH = maxExprH + 'px';
            if (calcExpr.style.maxHeight !== nextMaxExprH) calcExpr.style.maxHeight = nextMaxExprH;
            var sh = calcExpr.scrollHeight;
            var fsChanged = false;
            while (sh > maxExprH + 1 && fs > minFs) {
                fs = Math.round((fs - 0.04) * 100) / 100;
                calcExpr.style.fontSize = fs + 'rem';
                var _ph = deps.getCalcPh(); if (_ph) _ph.style.fontSize = fs + 'rem';
                sh = calcExpr.scrollHeight;
                fsChanged = true;
            }
            if (calcExpr.style.fontSize && parseFloat(calcExpr.style.fontSize) * (parseFloat(getComputedStyle(document.documentElement).fontSize) || 16) < minPx) {
                calcExpr.style.fontSize = minPx + 'px'; // [EN] iOS — bez zoomu przy focus
                var _ph = deps.getCalcPh(); if (_ph) _ph.style.fontSize = minPx + 'px';
                fsChanged = true;
            }
            if (fsChanged) sh = calcExpr.scrollHeight;
            var clipped = sh > maxExprH + 1;
            if (calcExpr.classList.contains('is-clipped') !== clipped) calcExpr.classList.toggle('is-clipped', clipped);
            var atEnd = document.activeElement === calcExpr
                && calcExpr.selectionStart != null
                && calcExpr.selectionStart >= calcExpr.value.length;
            var nextScrollTop = (clipped || atEnd) ? Math.max(0, sh - maxExprH) : 0;
            if (calcExpr.scrollTop !== nextScrollTop) calcExpr.scrollTop = nextScrollTop;
        }
        var _calcFitProbe = null;
        var _calcFitProbeWrap = null; // [EN] probe w .calc-result-wrap — inline sep ma inną szerokość niż inline-block
        var _calcResultWrapLines = 1;
        var _calcWrapStableFontPx = 0; // [EN] cache — stabilny font w trybie 2 linii (bez tańca)
        var _calcWrapBudgetKey = '';
        var _calcResultFitPending = 0; // [EN] Bounded rAF retries when result row width not ready yet
        var _calcFitTargetKey = ''; // [EN] ten sam target w trakcie anim — pomiń drugi fit z fitCalcLayout
        var _resultAnimUntil = 0; // [EN] calcCharIn ~200ms — finalize nie może skasować .calc-result-new wcześniej
        var _resultFitFinalizeTimer = null;
        var _RESULT_FIT_SLACK = 4; // [EN] safety px — probe/tight-seps underestimate vs live DOM clip
        var _RESULT_PROBE_FUDGE = 3; // [EN] tight-sep spans są szersze w DOM niż w probe — wcześniejszy shrink/wrap
        function _markResultAnim(ms) { _resultAnimUntil = Date.now() + (ms || 240); } // [EN] margines ponad anim 200ms (toczenie 300ms) w CSS
        function _resultAnimActive() { return Date.now() < _resultAnimUntil; }
        function _scheduleResultFinalize(row, flat, floorPx, basePx) {
            clearTimeout(_resultFitFinalizeTimer);
            _resultFitFinalizeTimer = setTimeout(function() {
                _resultFitFinalizeTimer = null;
                _finalizeResultFit(row, flat, floorPx, basePx, _calcResultFullText());
            }, Math.max(240, _resultAnimUntil - Date.now()));
        }
        function _resultCoreLen(flat) { // [EN] cyfry/znaki bez separatorów — decyzja wrap vs 1 linia
            return String(flat || '').replace(/[\s\u00a0\u202f\n]/g, '').length;
        }
        // [EN] „0”: AC / puste pole — od razu; policzone 0 (5 − 5) przy niepustym polu toczy się jak każdy wynik
        function _renderZeroResult() {
            var reset = function () { _resetCalcResultFont(); _calcResultWrapLines = 1; _syncResultWhiteSpace(); };
            var prevTxt = _calcResultFullText().trim();
            if (calcExpr && calcExpr.value.trim() && prevTxt && prevTxt !== '0') { renderCalcResult(prevTxt, '0', reset); return; }
            deps.clearWasLoading();
            reset();
            _setResultMarkup(calcResult, '0');
        }
        function _calcResultFullText() {
            return calcResult ? (calcResult.textContent || '') : '';
        }
        var _calcMaxWCacheKey = '', _calcMaxWCacheVal = 0, _calcMaxWRowObs = null, _calcMaxWRowEl = null, _calcMaxWRowW = -1;
        function _invalidateCalcMaxWCache() { _calcMaxWCacheKey = ''; }
        function _calcResultMaxWKey(row) {
            var disp = calcResult && calcResult.closest('.calc-display');
            // [EN] Zero layout-triggering reads (no innerWidth/innerHeight); ResizeObserver on row handles any size change
            var key = (document.body ? document.body.className : '') + '|' +
                // [EN] bez calc-result-wrap: zmienia tylko pion — inaczej łamanie na 2 linie liczyło szerokość od nowa (wymuszony układ)
                (disp ? (' ' + disp.className + ' ').replace(' calc-result-wrap ', ' ') : '') + '|' +
                (calcApprox ? (calcApprox.hidden ? '0' : '1:' + calcApprox.style.fontSize) : '') + '|' +
                (calcExplainTip ? (calcExplainTip.hidden ? '0' : '1:' + calcExplainTip.textContent) : '');
            var kids = row.children, nKids = +kids.length || 0;
            key += '|' + nKids;
            for (var i = 0; i < nKids; i++) {
                var c = kids[i];
                if (!c || c === calcResult) continue;
                key += ',' + (c.hidden ? 'h' : 'v') + ':' + (c.className || '');
            }
            return key;
        }
        function _calcResultMaxWidth(row) {
            if (!row) return 0;
            var canCache = typeof ResizeObserver === 'function';
            var cacheKey = '';
            if (canCache) {
                if (_calcMaxWRowEl !== row) {
                    if (_calcMaxWRowObs) _calcMaxWRowObs.disconnect();
                    _calcMaxWRowEl = row;
                    _calcMaxWCacheKey = '';
                    _calcMaxWRowObs = new ResizeObserver(function(entries) { // [EN] wysokość wiersza zmienia się z fontem — liczy się tylko szerokość
                        var w = entries[entries.length - 1].contentRect.width;
                        if (w !== _calcMaxWRowW) { _calcMaxWRowW = w; _invalidateCalcMaxWCache(); }
                    });
                    _calcMaxWRowObs.observe(row);
                }
                cacheKey = _calcResultMaxWKey(row);
                if (cacheKey === _calcMaxWCacheKey && _calcMaxWCacheVal > 0) return _calcMaxWCacheVal;
            }
            // [EN] Wynik ma szerokość treści (≈ stoi tuż przy liczbie, nie na lewym brzegu), więc miejsce
            // liczymy jawnie: wiersz minus widoczni sąsiedzi w przepływie (≈, Rozpisz, Kopiuj) i odstępy.
            var maxW = row.clientWidth;
            var gap = parseFloat(getComputedStyle(row).columnGap) || 6;
            var kids = row.children, nKids = +kids.length || 0; // [EN] indeks, nie nextElementSibling — skończona pętla także w atrapie DOM testów
            for (var ki = 0; ki < nKids; ki++) {
                var c = kids[ki];
                if (!c || c === calcResult || c === calcResultDraw || c.hidden || !c.offsetWidth) continue;
                var pos = getComputedStyle(c).position;
                if (pos === 'absolute' || pos === 'fixed') continue;
                maxW -= c.offsetWidth + gap;
            }
            // [EN] Własny padding wyniku (0.08em) NIE tutaj: jest w em, więc liczy go pomiar tekstu (_measureCalcResultWidth).
            //      Odjęty tu zależał od bieżącego fontu — fit po animacji dostawał inne maxW i drugi raz zmieniał font.
            var res = Math.max(0, maxW - _RESULT_FIT_SLACK);
            if (canCache && res > 0) {
                _calcMaxWCacheKey = cacheKey;
                _calcMaxWCacheVal = res;
            }
            return res;
        }
        // [EN] Measure one result line width (probe — bez skracania fontu).
        function _useWrapResultProbe(text, wrapProbe) {
            if (wrapProbe === true) return true;
            if (wrapProbe === false) return false;
            if ((_calcResultWrapLines || 1) > 1) return true;
            if (String(text || '').indexOf('\n') >= 0) return true;
            var disp = calcResult && calcResult.closest('.calc-display');
            return !!(disp && disp.classList.contains('calc-result-wrap'));
        }
        var _calcMeasureCtx = null;
        function _parseEmToken(raw, fallback) {
            var v = parseFloat(raw);
            return isFinite(v) && v > 0 ? v : fallback;
        }
        function _canvasResultWidth100(s, inWrap, m) { // [EN] szerokość linii wyniku przy foncie 100 px
            var ctx = _calcMeasureCtx;
            if (ctx.font !== m.font) ctx.font = m.font;
            var lsPx = m.lsEm * 100;
            var total = 0, runStart = -1;
            var flushRun = function(end) {
                if (runStart < 0) return;
                var run = s.slice(runStart, end);
                total += ctx.measureText(run).width + lsPx * run.length;
                runStart = -1;
            };
            for (var i = 0; i < s.length; i++) {
                var ch = s.charAt(i);
                if (ch === '\u00a0') {
                    flushRun(i);
                    total += m.grpEm * 100;
                } else if (!inWrap && (ch === ' ' || ch === '\u202f')) {
                    flushRun(i);
                    var prev = i > 0 ? s.charAt(i - 1) : '';
                    var next = i < s.length - 1 ? s.charAt(i + 1) : '';
                    total += ((prev === '=' || next === '=') ? m.eqEm : m.txtEm) * 100;
                } else if (runStart < 0) {
                    runStart = i;
                }
            }
            flushRun(s.length);
            return total;
        }
        // [EN] Pamięć pomiarów na JEDEN przebieg dopasowania (czyszczona mikrozadaniem): styl wyniku czytany raz,
        //      a szerokość tekstu raz na 1 px fontu — wszystko w em, więc szerokość ∝ fontSize. Bisekcje fontu
        //      przy długim wyniku robiły setki measureText + getComputedStyle po zapisie fontu na każde stuknięcie.
        var _calcMeasureMemo = null;
        function _measureCalcResultWidth(text, fontSizePx, row, wrapProbe) {
            if (!calcResult || !row || !text) return 0;
            var inWrap = _useWrapResultProbe(text, wrapProbe);
            // [EN] Pomiar na 2D canvas: 0 mutacji DOM, 0 innerHTML i 0 wymuszonych reflowów (wcześniej 38× offsetWidth na 1 tap przy ≥18 cyfrach!).
            if (!_calcMeasureCtx && typeof document !== 'undefined') {
                try { _calcMeasureCtx = document.createElement('canvas').getContext('2d'); } catch (e) { _calcMeasureCtx = null; }
            }
            if (_calcMeasureCtx) {
                var m = _calcMeasureMemo;
                if (!m) {
                    var mcs = getComputedStyle(calcResult);
                    var mFs = parseFloat(mcs.fontSize) || 16, mLs = parseFloat(mcs.letterSpacing);
                    m = _calcMeasureMemo = {
                        padEm: ((parseFloat(mcs.paddingLeft) || 0) + (parseFloat(mcs.paddingRight) || 0)) / mFs,
                        font: mcs.fontStyle + ' ' + mcs.fontWeight + ' 100px ' + mcs.fontFamily,
                        lsEm: isFinite(mLs) ? (mLs / mFs) : 0,
                        grpEm: _parseEmToken(mcs.getPropertyValue('--calc-num-grp-sep'), 0.25),
                        txtEm: _parseEmToken(mcs.getPropertyValue('--calc-txt-sep'), 0.26),
                        eqEm: _parseEmToken(mcs.getPropertyValue('--calc-eq-sep'), 0.08),
                        w: Object.create(null)
                    };
                    queueMicrotask(function() { _calcMeasureMemo = null; });
                }
                var probeFs = fontSizePx != null ? fontSizePx : (parseFloat(getComputedStyle(calcResult).fontSize) || 16);
                var memoKey = (inWrap ? 'w' : 'n') + text;
                var perPx = m.w[memoKey];
                if (perPx == null) perPx = m.w[memoKey] = _canvasResultWidth100(String(text), inWrap, m) / 100 + m.padEm;
                return Math.ceil(perPx * probeFs);
            }
            var cs = getComputedStyle(calcResult);
            var curFs = parseFloat(cs.fontSize) || 16;
            var probeFs = fontSizePx != null ? fontSizePx : curFs;
            var ls = parseFloat(cs.letterSpacing);
            var lsEm = isFinite(ls) ? (ls / curFs) : 0;
            var probeEl;
            if (inWrap) {
                if (!_calcFitProbeWrap || !_calcFitProbeWrap.isConnected) {
                    _calcFitProbeWrap = document.createElement('div');
                    _calcFitProbeWrap.className = 'calc-display calc-result-wrap';
                    _calcFitProbeWrap.setAttribute('aria-hidden', 'true');
                    _calcFitProbeWrap.style.cssText = 'position:fixed;left:-9999px;top:0;opacity:0;pointer-events:none;contain:layout style;';
                    var inner = document.createElement('span');
                    inner.className = 'calc-result-probe';
                    inner.style.whiteSpace = 'nowrap';
                    _calcFitProbeWrap.appendChild(inner);
                    document.body.appendChild(_calcFitProbeWrap);
                }
                probeEl = _calcFitProbeWrap.querySelector('.calc-result-probe');
            } else {
                if (!_calcFitProbe || !_calcFitProbe.isConnected) {
                    _calcFitProbe = document.createElement('span');
                    _calcFitProbe.setAttribute('aria-hidden', 'true');
                    _calcFitProbe.style.cssText = 'position:fixed;left:-9999px;top:0;opacity:0;white-space:nowrap;pointer-events:none;contain:layout style;';
                    document.body.appendChild(_calcFitProbe);
                }
                probeEl = _calcFitProbe;
            }
            probeEl.style.fontFamily = cs.fontFamily;
            probeEl.style.fontWeight = cs.fontWeight;
            probeEl.style.fontStyle = cs.fontStyle;
            probeEl.style.fontSize = probeFs + 'px';
            probeEl.style.letterSpacing = isFinite(ls) ? (lsEm + 'em') : cs.letterSpacing;
            if (_needsTightMarkup(text)) probeEl.innerHTML = _htmlTightResult(text);
            else probeEl.textContent = text;
            return probeEl.offsetWidth + Math.ceil(((parseFloat(cs.paddingLeft) || 0) + (parseFloat(cs.paddingRight) || 0)) / curFs * probeFs);
        }
        function _calcResultLineHeightPx() {
            if (!calcResult) return 44;
            var cs = getComputedStyle(calcResult);
            var fs = parseFloat(cs.fontSize) || 40;
            var lh = parseFloat(cs.lineHeight);
            if (!isFinite(lh) || lh < 2) lh = fs * 1.1;
            return Math.ceil(lh);
        }
        function _displayFontTune() {
            var t = getCalcLayoutTune();
            return t.displayFont || {};
        }
        function _wrapResultLineMul() { // [EN] leading 2 linii wyniku — tune resultWrapLineHeight
            var df = _displayFontTune();
            return df.resultWrapLineHeight != null ? df.resultWrapLineHeight : 1;
        }
        function _wrapExprBudgetPx(t) { // [EN] min. wys. paska wpisywania gdy wynik ma 2 linie
            t = t || getCalcLayoutTune();
            var df = _displayFontTune();
            var min = t.exprMinHeight != null ? t.exprMinHeight : 28;
            if (t.resultWrapExprMinPx != null) min = Math.max(min, t.resultWrapExprMinPx);
            var rootFs = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
            var wrapMinRem = df.resultWrapExprMinRem != null ? df.resultWrapExprMinRem : 0.82;
            min = Math.max(min, Math.ceil(wrapMinRem * rootFs * 1.2));
            return min;
        }
        function _assistRowsPx(display) { // [EN] chipy/suggest w desktop grid (wiersze 2 i 4)
            if (!_calcAssistWide()) return 0;
            var gap = getCalcLayoutTune().exprResultGap != null ? getCalcLayoutTune().exprResultGap : 6;
            var px = 0;
            if (calcLiveHint && !calcLiveHint.hidden && !calcLiveHint.classList.contains('is-inline')) px += Math.max(28, calcLiveHint.offsetHeight || 0) + gap;
            if (calcEmptySuggest && !calcEmptySuggest.hidden) px += Math.max(20, calcEmptySuggest.offsetHeight || 0);
            if (calcExplain && !calcExplain.hidden) px += calcExplain.offsetHeight || 0;
            return px;
        }
        function _displayRowGapsPx() { // [EN] CSS grid gap między wierszami ekranika (hidden też liczą szczelinę)
            var gap = getCalcLayoutTune().exprResultGap != null ? getCalcLayoutTune().exprResultGap : 6;
            if (_isCalcMobileLayout()) return gap; // mobile: 2 wiersze → 1 szczelina
            return gap * 3; // desktop/tablet: 4 wiersze → 3 szczeliny
        }
        function _wrapBudgetKey(display) { // [EN] klucz budżetu — recompute stable font tylko gdy się zmieni
            if (!display) return '';
            return [
                Math.round(_calcDisplayInnerH(display)),
                _wrapExprBudgetPx(),
                _displayRowGapsPx(),
                _assistRowsPx(display),
                _calcMaxWRowW, // [EN] szerokość wiersza z ResizeObservera — window.innerWidth wymuszało tu układ co stuknięcie
            ].join(':');
        }
        function _wrapMaxResultPx(display) {
            var innerH = _calcDisplayInnerH(display);
            return Math.max(28, innerH - _wrapExprBudgetPx() - _displayRowGapsPx() - _assistRowsPx(display));
        }
        function _clearWrapStableFont() {
            _calcWrapStableFontPx = 0;
            _calcWrapBudgetKey = '';
        }
        function _computeWrapStableFontPx(display, maxResultH, floorPx, basePx) {
            var df = _displayFontTune();
            var rootFs = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
            var prefPx = df.resultWrapFontRem != null ? df.resultWrapFontRem * rootFs : 0;
            var hi = prefPx > 0 ? Math.min(basePx, prefPx) : basePx;
            var lo = floorPx;
            var lines = _calcResultWrapLines || 2;
            var mul = _wrapResultLineMul();
            var best = lo;
            while (hi - lo > 0.35) {
                var mid = (lo + hi) / 2;
                if (Math.ceil(mid * mul) * lines <= maxResultH + 0.5) { best = mid; lo = mid; }
                else hi = mid;
            }
            return Math.round(best * 100) / 100;
        }
        function _getWrapStableFontPx(display) {
            var key = _wrapBudgetKey(display);
            if (_calcWrapBudgetKey === key && _calcWrapStableFontPx > 0) return _calcWrapStableFontPx;
            var maxResultH = _wrapMaxResultPx(display);
            _calcWrapStableFontPx = _computeWrapStableFontPx(display, maxResultH, _calcResultFloorPx(), _calcResultBaseFontPx());
            _calcWrapBudgetKey = key;
            return _calcWrapStableFontPx;
        }
        function _applyWrapStableFont(display) { // [EN] jeden stabilny rozmiar w wrap — bez skoków co cyfrę
            if (!display || !calcResult || (_calcResultWrapLines || 1) <= 1) return 0;
            var stablePx = _getWrapStableFontPx(display);
            var curFs = parseFloat(calcResult.style.fontSize);
            if (!isFinite(curFs) || curFs <= 0) curFs = _calcResultBaseFontPx();
            // [EN] Sufit, nie wartość docelowa: obniża za duży font, ale nie podnosi mniejszego, który layout
            // policzył dla za szerokich linii (2^100: 25,5 px → wracało 31,8 px i druga linia wystawała 67 px).
            var lineFit = calcResult.style.fontSize && curFs < stablePx - 0.4 && !_resultHorizOverflows(calcResult.closest('.calc-result-row'));
            if (!lineFit && Math.abs(curFs - stablePx) > 0.4) _applyResultFontPx(stablePx);
            else if (!lineFit && Math.abs(stablePx - _calcResultBaseFontPx()) < 0.5) calcResult.style.removeProperty('font-size');
            _syncResultRowStable(display);
            return stablePx;
        }
        function _applyResultFontFromLayout(layout, basePx) { // [EN] wrap → stable cap; 1 linia → layout.fontPx
            if (!calcResult || !layout) return;
            var wrapLines = layout.wrapLines != null ? layout.wrapLines : (_calcResultWrapLines || 1);
            if (wrapLines > 1) {
                var disp = calcResult.closest('.calc-display');
                var stable = disp ? _applyWrapStableFont(disp) : 0;
                // [EN] font wysokości to sufit; gdy linie są za szerokie, layout policzył mniejszy — bierzemy go od razu
                if (layout.fontPx > 0 && (!stable || layout.fontPx < stable - 0.25)) _applyResultFontPx(layout.fontPx);
                return;
            }
            if (layout.fontPx >= basePx - 0.5) calcResult.style.removeProperty('font-size');
            else _applyResultFontPx(layout.fontPx);
        }
        // [EN] Niski ekranik + wrap 2 linii — stabilny font wyniku, expr zachowuje minimum
        function _rebalanceWrapDisplayBudget(display) {
            if (!display || !calcResult || !calcExpr || (_calcResultWrapLines || 1) <= 1) {
                _clearWrapStableFont();
                return;
            }
            _applyWrapStableFont(display);
        }
        // [EN] Max 2 lines at thousand groups; never a 3rd row — shrink font only if both rows overflow.
        function _resultMaxLines() {
            var df = _displayFontTune();
            return df.resultWrapMaxLines != null ? df.resultWrapMaxLines : 2;
        }
        // [EN] Prefer semantic split at '=' — label (100%=) on top, value below (Samsung-style).
        function _trySplitResultAtEquals(text, maxW, row, fontSizePx) {
            var s = String(text || '');
            var eq = s.indexOf('=');
            if (eq < 0) return null;
            var l1 = s.slice(0, eq + 1).replace(/[\s\u00a0\u202f]+$/g, '');
            var l2 = s.slice(eq + 1).replace(/^[\s\u00a0\u202f]+/g, '');
            if (!l1 || !l2) return null;
            if (!_calcResultOverflows(maxW, row, l1, fontSizePx, true, true)
                && !_calcResultOverflows(maxW, row, l2, fontSizePx, true, true)) return [l1, l2];
            return null;
        }
        // [EN] audyt #84: wzór w wyniku (pochodna) łamany jak na kartce — przy „ + ” / „ − ” poza nawiasami, znak zaczyna 2. wiersz;
        //      wybór najbardziej wyrównanego podziału. Wcześniej łamanie na dowolnej spacji rwało składnik („3x² ·” | „sin(x)”).
        function _trySplitResultAtTopOp(text, maxW, row, fontSizePx) {
            var s = String(text || ''), best = null, bestW = Infinity, d = 0;
            for (var i = 1; i < s.length - 2; i++) {
                var c = s.charAt(i);
                if (c === '(') d++;
                else if (c === ')') d--;
                else if (!d && (c === '+' || c === '−') && /[\s\u00a0\u202f]/.test(s.charAt(i - 1)) && /[\s\u00a0\u202f]/.test(s.charAt(i + 1))) {
                    var l1 = s.slice(0, i).replace(/[\s\u00a0\u202f]+$/g, ''), l2 = s.slice(i);
                    var w = Math.max(_measureCalcResultWidth(l1, fontSizePx, row, true), _measureCalcResultWidth(l2, fontSizePx, row, true));
                    if (w + _RESULT_PROBE_FUDGE <= maxW && w < bestW) { bestW = w; best = [l1, l2]; }
                }
            }
            return best;
        }
        function _resultCanvasOverflowsAt(text, wrapLines, maxW, row, fs) {
            if (wrapLines > 1) {
                var lines = text.split('\n');
                for (var i = 0; i < lines.length; i++) {
                    var ln = lines[i].replace(/[\s\u00a0\u202f]+$/g, '').replace(/^[\s\u00a0\u202f]+/g, '');
                    if (ln && _measureCalcResultWidth(ln, fs, row, true) + _RESULT_PROBE_FUDGE > maxW) return true;
                }
                return false;
            }
            var line = text.replace(/\n/g, ' ').trim();
            return !!(line && _measureCalcResultWidth(line, fs, row) + _RESULT_PROBE_FUDGE > maxW);
        }
        function _resultHorizOverflows(row, maxWOverride) {
            if (!calcResult) return false;
            row = row || calcResult.closest('.calc-result-row');
            var maxW = maxWOverride > 0 ? maxWOverride : _calcResultMaxWidth(row);
            if (maxW <= 0) return calcResult.scrollWidth > calcResult.clientWidth + 1;
            var fs = parseFloat(calcResult.style.fontSize);
            if (!isFinite(fs) || fs <= 0) fs = _calcResultBaseFontPx();
            // [EN] Tylko canvas (jak przy 2 liniach): scrollWidth tuż po zapisie cyfr do <number-flow> wymuszał pełny układ
            //      25+ kolumn toczenia na każde stuknięcie (5–7 ms). Prawdziwy DOM sprawdza _guardResultDomFit po animacji.
            return _resultCanvasOverflowsAt(_calcResultFullText(), _calcResultWrapLines || 1, maxW, row, fs);
        }
        function _splitChunkTwoLines(text, maxW, row, fontSizePx) { // [EN] wrap w jednym tokenie — gdy brak separatorów tysięcy
            var s = String(text || '').trim();
            if (!s) return [''];
            if (!_calcResultOverflows(maxW, row, s, fontSizePx, true)) return [s];
            var cuts = [];
            for (var c = 1; c < s.length; c++) {
                if (/\s/.test(s.charAt(c - 1)) || /\s/.test(s.charAt(c))) cuts.push(c);
            }
            if (!cuts.length) for (var d = 1; d < s.length; d++) cuts.push(d);
            var best = null, bestW1 = 0;
            for (var ci = 0; ci < cuts.length; ci++) {
                var cut = cuts[ci];
                var l1 = s.slice(0, cut).replace(/[\s\u00a0\u202f]+$/g, '');
                var l2 = s.slice(cut).replace(/^[\s\u00a0\u202f]+/g, '');
                if (!l1 || !l2) continue;
                if (_calcResultOverflows(maxW, row, l1, fontSizePx, true, true)) break;
                if (_calcResultOverflows(maxW, row, l2, fontSizePx, true, true)) continue;
                var w1 = _measureCalcResultWidth(l1, fontSizePx, row, true);
                if (w1 >= bestW1) { bestW1 = w1; best = [l1, l2]; }
            }
            if (best) return best;
            var splitAt = 1;
            for (var j = 1; j < s.length; j++) {
                var head = s.slice(0, j).replace(/[\s\u00a0\u202f]+$/g, '');
                if (head && !_calcResultOverflows(maxW, row, head, fontSizePx, true, true)) splitAt = j;
                else break;
            }
            splitAt = Math.min(Math.max(1, splitAt), s.length - 1);
            return [s.slice(0, splitAt).replace(/[\s\u00a0\u202f]+$/g, ''), s.slice(splitAt).replace(/^[\s\u00a0\u202f]+/g, '')];
        }
        function _wrapCalcResultLines(text, maxW, row, maxLines, fontSizePx) {
            maxLines = maxLines != null ? maxLines : _resultMaxLines();
            if (!text || maxW <= 0) return [''];
            if (maxLines > 1) {
                var eqSplit = _trySplitResultAtEquals(text, maxW, row, fontSizePx);
                if (eqSplit) return eqSplit;
            }
            // [EN] Najpierw po przecinku z odst\u0119pem \u2014 pozycja wyniku zostaje w ca\u0142o\u015bci (\u201eMn: +VII \u2192 +II (redukcja), Cl: \u2212I \u2192 0\u201d,
            //      \u201eK +I, Cr +VI, O \u2212II\u201d), zamiast \u201e\u2026, Cl:\u201d / \u201e\u2212I \u2192 0\u201d. Przecinek dziesi\u0119tny (\u201e1 234,56\u201d) nie ma odst\u0119pu, wi\u0119c go nie rusza.
            var items = maxLines > 1 ? String(text).trim().split(/,[ \u00a0]+/) : [];
            if (items.length > 1) {
                var bestC = null, bestCW = 0;
                for (var ci = 1; ci < items.length; ci++) {
                    var c1 = items.slice(0, ci).join(', ') + ',', c2 = items.slice(ci).join(', ');
                    var cw = _measureCalcResultWidth(c1, fontSizePx, row, true);
                    if (cw + _RESULT_PROBE_FUDGE > maxW) break;
                    if (_calcResultOverflows(maxW, row, c2, fontSizePx, true, true)) continue;
                    if (cw >= bestCW) { bestCW = cw; bestC = [c1, c2]; }
                }
                if (bestC && _calcResultOverflows(maxW, row, String(text).trim(), fontSizePx, true)) return bestC;
            }
            // [EN] Split at thousand-group boundaries (space or NBSP between groups).
            var tokens = String(text).trim().split(/[ \t\r\n\u00a0\u202f]+/).filter(Boolean);
            if (!tokens.length) return [''];
            var full = tokens.join('\u00a0');
            if (!_calcResultOverflows(maxW, row, full, fontSizePx, true)) return [full]; // [EN] conservative — spójne z _resolveResultLayout (wrap dopiero gdy nie mieści się @ base)
            if (maxLines <= 1) return [full];
            if (tokens.length === 1) return _splitChunkTwoLines(full, maxW, row, fontSizePx); // [EN] brak grup — split w tokenie, nie shrink 1 linii
            var best = null, bestW1 = 0; // [EN] maks. cyfr w linii 1 zanim wrap — wynik do prawej krawędzi
            for (var i = 1; i < tokens.length; i++) {
                var l1 = tokens.slice(0, i).join('\u00a0');
                var w1 = _measureCalcResultWidth(l1, fontSizePx, row, true);
                if (w1 + _RESULT_PROBE_FUDGE > maxW) break; // [EN] wrap probe — inline sep w live DOM
                var l2 = tokens.slice(i).join('\u00a0');
                if (_calcResultOverflows(maxW, row, l2, fontSizePx, true, true)) continue;
                if (w1 >= bestW1) { bestW1 = w1; best = [l1, l2]; }
            }
            if (best) return best;
            // Żaden podział nie mieści się @ tym foncie (i tak będzie shrink) — bierzemy najbardziej
            // ZRÓWNOWAŻONY (najkrótsza dłuższa linia), np. 5+5 grup zamiast 4+6: mniejszy shrink,
            // a przy złej sondzie druga linia nie wystaje (iPhone, 30 cyfr).
            var bestSplit = 1, bestMax = Infinity;
            for (var j = 1; j < tokens.length; j++) {
                var wa = _measureCalcResultWidth(tokens.slice(0, j).join('\u00a0'), fontSizePx, row, true);
                var wb = _measureCalcResultWidth(tokens.slice(j).join('\u00a0'), fontSizePx, row, true);
                var mx = Math.max(wa, wb);
                if (mx < bestMax) { bestMax = mx; bestSplit = j; }
            }
            return [tokens.slice(0, bestSplit).join('\u00a0'), tokens.slice(bestSplit).join('\u00a0')];
        }
        // [EN] Jedna zasada dla każdego wyniku (Mateusz 2026-12-15): może zmaleć o 20%, zanim się złamie na 2 wiersze
        //      albo zacznie przewijać w bok — próg „1 wiersz zamiast 2” i dolna granica fontu biorą ją stąd
        var RESULT_SHRINK = 0.8;
        function _calcResultFloorPx() {
            var df = _displayFontTune();
            var rootFs = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
            var minRem = df.resultShrinkMinRem != null ? df.resultShrinkMinRem : 1.2;
            return Math.max(12, rootFs * minRem * RESULT_SHRINK); // [EN] jeden próg — bez drugiego „hard min"
        }
        /** @param {boolean} [drawn] wynik-rysunek ma własny zapas wysokości, pasek pod nim go nie zmniejsza */
        function _calcResultBaseFontPx(drawn) {
            var rootFs = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
            var df = _displayFontTune();
            var rem = df.resultRem != null ? df.resultRem : (_isCalcMobileLayout() ? 2.5 : 3);
            var card = calcResult && calcResult.closest('.card');
            if (card) {
                var cssRem = parseFloat(getComputedStyle(card).getPropertyValue('--calc-result-font'));
                if (isFinite(cssRem) && cssRem > 0) rem = cssRem;
            }
            // [EN] klamra w polu (fx-rows): wynik mniejszy o ~1/4, żeby wiersze nie spadały do 0,36× — z umiarem, wynik dalej duży
            var dispR = calcResult && calcResult.closest('.calc-display');
            if (dispR && dispR.classList.contains('fx-rows')) rem *= 0.75;
            // [EN] najmniejszy telefon z paskiem „Kroki”/„Rozpisz” pod wynikiem: bez tego wynik prawie na nim leży (ta sama reguła w styles.css)
            else if (!drawn && !document.body.classList.contains('calc-sentence') && dispR && /has-(steps|breakdown)-tip/.test(dispR.className) && window.matchMedia('(max-width: 359px) and (max-height: 700px)').matches) rem *= 0.85;
            return rem * rootFs;
        }
        function _isDefaultResultFlat(flat) {
            var core = String(flat || '').replace(/[\s\u00a0\u202f]/g, '');
            return !core || core === '0';
        }
        function _resetCalcResultFont() {
            _clearWrapStableFont();
            if (!calcResult) return;
            calcResult.style.removeProperty('font-size');
            calcResult.style.removeProperty('min-height');
            calcResult.style.removeProperty('white-space');
            if (calcApprox) calcApprox.style.removeProperty('font-size');
            var disp = calcResult.closest('.calc-display');
            if (disp) _syncResultRowStable(disp);
        }
        function _syncResultWhiteSpace() {
            if (!calcResult) return;
            // [EN] pre — tylko jawne \n (2 linie); pre-line owija spacje → mignięcie 3. linii przed shrink
            var nextWs = (_calcResultWrapLines || 1) > 1 ? 'pre' : 'nowrap';
            if (calcResult.style.whiteSpace !== nextWs) calcResult.style.whiteSpace = nextWs;
        }
        function _normalizeResultFlat(flat) { // [EN] fit mierzy jak DOM — surowe cyfry bez spacji zaniżają probe vs groupBigIntStr
            var s = String(flat || '').replace(/\n/g, ' ').trim();
            if (!s || /[ \t\u00a0\u202f]/.test(s)) return s;
            // [EN] Grupujemy TYLKO gołą liczbę całkowitą (≥ 4 cyfry) — nie zdejmujemy symboli (√8985, 2√2000, 20:00, 3/4, 1000π)!
            if (/^[−-]?\d{4,}$/.test(s)) return (s.charAt(0) === '−' ? '−' : '') + groupBigIntStr(s.replace(/^−/, ''));
            return s;
        }
        function _joinCalcResultFlat(flat) {
            var tokens = String(flat || '').trim().split(/[ \t\r\n\u00a0\u202f]+/).filter(Boolean);
            return tokens.length ? tokens.join('\u00a0') : String(flat || '');
        }
        function _calcResultOverflows(maxW, row, text, fontSizePx, conservative, wrapProbe) {
            if (!text || maxW <= 0) return false;
            var w = _measureCalcResultWidth(text, fontSizePx, row, wrapProbe);
            return conservative ? w + _RESULT_PROBE_FUDGE > maxW : w > maxW;
        }
        function _linesOverflow(maxW, row, lines, fontSizePx) {
            for (var i = 0; i < lines.length; i++) {
                if (_calcResultOverflows(maxW, row, lines[i], fontSizePx, true, true)) return true;
            }
            return false;
        }
        // [EN] Largest font in [floor, base] — probe (scrollWidth lies when overflow:hidden). Bez stosowania.
        // [EN] Zawsze sonda JEDNEJ linii i ten sam margines co decyzja w _resolveResultLayout — inaczej
        // stan „złamany” mierzy szerzej (pełne spacje) i decyzja przełącza się 1↔2 co przebieg (pętla fit).
        function _largestLineFitPx(maxW, floorPx, basePx, line, row) {
            var wBase = _measureCalcResultWidth(line, basePx, row, false);
            if (wBase + _RESULT_PROBE_FUDGE <= maxW) return basePx;
            // [EN] Proporcjonalny skok (szerokość ∝ fontSize) zawęża bisekcję z 9 do 2–3 wywołań sondy!
            var avail = Math.max(1, maxW - _RESULT_PROBE_FUDGE);
            var est = wBase > 0 ? (basePx * avail / wBase) : floorPx;
            var lo = Math.max(floorPx, Math.min(basePx, est - 1.2));
            var hi = Math.max(lo, Math.min(basePx, est + 1.2));
            if (lo > floorPx && _calcResultOverflows(maxW, row, line, lo, true, false)) lo = floorPx;
            if (hi < basePx && !_calcResultOverflows(maxW, row, line, hi, true, false)) hi = basePx;
            var best = lo;
            while (hi - lo > 0.15) {
                var mid = (lo + hi) / 2;
                if (_calcResultOverflows(maxW, row, line, mid, true, false)) hi = mid;
                else { best = mid; lo = mid; }
            }
            return Math.round(best * 100) / 100;
        }
        function _largestResultFontForLine(maxW, floorPx, basePx, line, row) {
            var best = _largestLineFitPx(maxW, floorPx, basePx, line, row);
            if (best >= basePx) {
                calcResult.style.removeProperty('font-size');
                calcResult.style.removeProperty('min-height');
                return basePx;
            }
            _applyResultFontPx(best);
            return best;
        }
        // [EN] Font, jaki dostałyby 2 linie w tej wysokości panelu (bez cache — liczone jak przy wrap).
        function _wrapFontCapPx() {
            var disp = calcResult && calcResult.closest('.calc-display');
            if (!disp) return 0;
            if ((_calcResultWrapLines || 1) > 1) return _getWrapStableFontPx(disp);
            // [EN] Poza trybem 2 linii panel ma większy dolny padding niż w nim (resultWrapPadBottom) — doliczamy różnicę,
            // inaczej decyzja liczy niższy sufit (23 px) niż ten, który potem dostaje wynik (26 px).
            var t = getCalcLayoutTune();
            var padNow = parseFloat(getComputedStyle(disp).paddingBottom) || 0;
            var padWrap = t.resultWrapPadBottom != null ? t.resultWrapPadBottom : 6;
            var keep = _calcResultWrapLines;
            _calcResultWrapLines = 2;
            var cap = _computeWrapStableFontPx(disp, _wrapMaxResultPx(disp) + Math.max(0, padNow - padWrap), _calcResultFloorPx(), _calcResultBaseFontPx());
            _calcResultWrapLines = keep;
            return cap;
        }
        function _largestResultFontForLines(maxW, floorPx, basePx, lines, row) {
            if (!_linesOverflow(maxW, row, lines, basePx)) {
                calcResult.style.removeProperty('font-size');
                calcResult.style.removeProperty('min-height');
                return basePx;
            }
            var lo = floorPx, hi = basePx, best = floorPx;
            while (hi - lo > 0.35) {
                var mid = (lo + hi) / 2;
                if (_linesOverflow(maxW, row, lines, mid)) hi = mid;
                else { best = mid; lo = mid; }
            }
            _applyResultFontPx(best);
            return best;
        }
        // [EN] Po renderze 2 linii — shrink dopóki któraś linia overflow (tight probe); stabilizuje odstęp 15+ cyfr
        function _shrinkWrapUntilLinesFit(row, floorPx, basePx, markupText, maxWOverride) {
            if ((_calcResultWrapLines || 1) <= 1 || !calcResult || !row) return basePx;
            var maxW = maxWOverride > 0 ? maxWOverride : _calcResultMaxWidth(row);
            if (maxW <= 0) return basePx;
            var src = markupText != null ? String(markupText) : _calcResultFullText();
            var parts = src.split('\n');
            if (parts.length < 2) return basePx;
            var disp = calcResult.closest('.calc-display');
            var stablePx = disp ? _getWrapStableFontPx(disp) : basePx;
            var fs = parseFloat(calcResult.style.fontSize);
            if (!isFinite(fs) || fs <= 0) fs = stablePx;
            if (fs > stablePx + 0.35) fs = stablePx;
            // [EN] Cała pętla na 2D canvas w pamięci — jeden zapis font-size na końcu (0 wymuszonych layoutów w locie).
            while (fs > floorPx + 0.35) {
                var ok = true;
                for (var i = 0; i < parts.length; i++) {
                    var ln = parts[i].replace(/[\s\u00a0\u202f]+$/g, '').replace(/^[\s\u00a0\u202f]+/g, '');
                    if (ln && _calcResultOverflows(maxW, row, ln, fs, true, true)) { ok = false; break; }
                }
                if (ok) break;
                fs = Math.round((fs - 0.5) * 100) / 100;
            }
            if (fs >= stablePx - 0.5) fs = stablePx;
            _applyResultFontPx(fs);
            if (disp) _syncResultRowStable(disp);
            return fs;
        }
        var _oneLineAfterWrapKey = ''; // [EN] treść|szerokość|font, która po złamaniu wróciła do 1 linii (patrz niżej)
        function _resolveResultLayout(flat, maxW, row, floorPx, basePx) {
            // [EN] 1) base font + 1 linia jeśli się mieści; 2) base + wrap 2 linie; 3) shrink dopiero gdy 2 linie @ base overflow (3. rząd)
            var line = _joinCalcResultFlat(flat);
            var maxLines = _resultMaxLines();
            var liveWrap = (_calcResultWrapLines || 1) > 1;
            if (!liveWrap && !_resultAnimActive()) { // [EN] nowrap reset w trakcie wrap anim psuje calcCharInWrap
                _calcResultWrapLines = 1;
                _syncResultWhiteSpace();
            }
            if (!_calcResultOverflows(maxW, row, line, basePx, true)) { // [EN] conservative — jak tight-sep szersze w DOM, idziemy w wrap zamiast shrink 1 linii
                return { targetMarkup: line, wrapLines: 1, fontPx: basePx };
            }
            if (maxLines <= 1) {
                var fsOnly = _largestResultFontForLine(maxW, floorPx, basePx, line, row);
                return { targetMarkup: line, wrapLines: 1, fontPx: fsOnly };
            }
            // [EN] Jedna linia, dopóki jej font nie spadnie poniżej fontu dwóch linii: łamanie ma dawać
            // WIĘKSZE cyfry, nie dwie krótkie linie mniejszym krojem (1 234 / 567,89 przy 26 px zamiast
            // 1 234 567,89 przy 36 px). Mały zapas przy już złamanym wyniku — bez migotania 1↔2 przy kasowaniu.
            var fsLine = _largestLineFitPx(maxW, floorPx, basePx, line, row);
            var wrapCap = _wrapFontCapPx();
            // [EN] znaczek „?” zabiera miejsce, ale sam nie łamie liczby: próg liczymy jak dla wiersza bez niego
            var mark = row.querySelector && row.querySelector('#calcDoubt');
            var shrink = RESULT_SHRINK * (maxW / (maxW + (mark && !mark.hidden ? mark.offsetWidth + (parseFloat(getComputedStyle(row).columnGap) || 0) : 0)));
            var lineKey = line + '|' + maxW + '|' + basePx + '|' + window.innerHeight; // [EN] inna wysokość (klawiatura, podział ekranu) = decyzja od nowa
            var lineFits = !_calcResultOverflows(maxW, row, line, fsLine, true, false);
            // [EN] Poza trybem 2 linii pułap jest szacunkiem; po złamaniu ekranik oddaje miejsce rysunkowi wzoru i prawdziwy
            //      pułap bywa dużo niższy (reakcja na iPhonie 13: szacunek 31,8 px, po złamaniu 23 px). Gdy wynik po złamaniu
            //      wrócił przez to do 1 linii, pamiętamy to dla tej treści — inaczej łamał i prostował się co ~300 ms bez końca.
            if (lineFits && !liveWrap && _oneLineAfterWrapKey === lineKey) return { targetMarkup: line, wrapLines: 1, fontPx: fsLine };
            if (fsLine >= wrapCap * (liveWrap ? shrink + 0.06 : shrink) && lineFits) { // [EN] łam dopiero, gdy 1 wiersz musiałby zmaleć o > 20%
                if (liveWrap) _oneLineAfterWrapKey = lineKey;
                if (!_resultAnimActive()) { _calcResultWrapLines = 1; _syncResultWhiteSpace(); }
                return { targetMarkup: line, wrapLines: 1, fontPx: fsLine };
            }
            // [EN] Podział liczony przy foncie, który NAPRAWDĘ będzie widać (font dwóch linii), a nie przy
            // bazowym — przy 40 px podział nie pasował do 26 px i druga linia wystawała, aż poprawił ją fit po animacji.
            var fsWrap = Math.max(floorPx, Math.min(basePx, wrapCap || basePx));
            var eqSplit = _trySplitResultAtEquals(flat, maxW, row, fsWrap) || _trySplitResultAtTopOp(flat, maxW, row, fsWrap);
            var wrapped = eqSplit || _wrapCalcResultLines(flat, maxW, row, maxLines, fsWrap);
            if (wrapped.length <= 1) wrapped = _splitChunkTwoLines(line, maxW, row, fsWrap);
            if (wrapped.length <= 1) {
                var fsFallback = _largestResultFontForLine(maxW, floorPx, basePx, line, row);
                return { targetMarkup: line, wrapLines: 1, fontPx: fsFallback };
            }
            var fsMulti = fsWrap;
            var maxLineW = 0;
            for (var wi = 0; wi < wrapped.length; wi++) {
                var ww = _measureCalcResultWidth(wrapped[wi], fsWrap, row, true);
                if (ww > maxLineW) maxLineW = ww;
            }
            if (maxLineW + _RESULT_PROBE_FUDGE > maxW) { // [EN] obie linie za szerokie nawet przy foncie wysokości → proporcjonalny skok + krótka bisekcja
                var estM = maxLineW > 0 ? (fsWrap * Math.max(1, maxW - _RESULT_PROBE_FUDGE) / maxLineW) : floorPx;
                var lo = Math.max(floorPx, Math.min(fsWrap, estM - 1.2));
                var hi = Math.max(lo, Math.min(fsWrap, estM + 1.2));
                if (lo > floorPx && _linesOverflow(maxW, row, wrapped, lo)) lo = floorPx;
                if (hi < fsWrap && !_linesOverflow(maxW, row, wrapped, hi)) hi = fsWrap;
                fsMulti = lo;
                while (hi - lo > 0.15) {
                    var mid = (lo + hi) / 2;
                    if (_linesOverflow(maxW, row, wrapped, mid)) hi = mid; else { fsMulti = mid; lo = mid; }
                }
                fsMulti = Math.round(fsMulti * 100) / 100;
            }
            return { targetMarkup: wrapped.join('\n'), wrapLines: wrapped.length, fontPx: fsMulti };
        }
        function _clearResultAnimClasses() {
            if (!calcResult) return;
            calcResult.querySelectorAll('.calc-result-new').forEach(function(el) { el.classList.remove('calc-result-new'); });
        }
        function _syncResultFontToBox(row, floorPx, basePx, maxWOverride) {
            if (!calcResult) return;
            row = row || calcResult.closest('.calc-result-row');
            var wrapLines = _calcResultWrapLines || 1;
            if (wrapLines <= 1 && _resultMaxLines() > 1) { // [EN] najpierw wrap @ base — sync nie shrinkuje 1 linii
                var dispSkip = calcResult.closest('.calc-display');
                if (dispSkip) _syncResultRowStable(dispSkip);
                return;
            }
            var disp = calcResult.closest('.calc-display');
            var capPx = basePx;
            if (wrapLines > 1 && disp) capPx = _getWrapStableFontPx(disp);
            var fs = parseFloat(calcResult.style.fontSize);
            if (!isFinite(fs) || fs <= 0) fs = capPx;
            var maxW = maxWOverride > 0 ? maxWOverride : _calcResultMaxWidth(row);
            if (maxW > 0) {
                // [EN] Jeden odczyt maxW + pętla wyłącznie na 2D canvas: 0 wymuszonych layoutów (wcześniej 17–30 przy 2 liniach / 2^100!).
                var text = _calcResultFullText();
                var guard = 0;
                while (guard++ < 80 && fs > floorPx && _resultCanvasOverflowsAt(text, wrapLines, maxW, row, fs)) {
                    fs = Math.max(floorPx, Math.round((fs - 0.45) * 100) / 100);
                }
                guard = 0;
                while (guard++ < 80 && fs < capPx - 0.35 && !_resultCanvasOverflowsAt(text, wrapLines, maxW, row, fs)) {
                    var tryFs = Math.min(capPx, Math.round((fs + 0.5) * 100) / 100);
                    if (_resultCanvasOverflowsAt(text, wrapLines, maxW, row, tryFs)) break;
                    fs = tryFs;
                }
            } else {
                var guardFb = 0;
                while (guardFb++ < 80 && fs > floorPx && _resultHorizOverflows(row)) {
                    fs -= 0.45;
                    calcResult.style.fontSize = fs + 'px';
                }
            }
            if (wrapLines <= 1 && fs >= basePx - 0.5) {
                if (calcResult.style.fontSize) calcResult.style.removeProperty('font-size');
            } else if (wrapLines > 1 && fs >= capPx - 0.5) {
                _applyResultFontPx(capPx);
            } else {
                _applyResultFontPx(fs);
            }
            if (disp) _syncResultRowStable(disp);
        }
        // Strażnik „prawdy z DOM”: sondy szerokości (_measureCalcResultWidth) potrafią się różnić od
        // faktycznego renderu (znaczniki animacji, wąskie odstępy) — na iPhonie druga linia 30-cyfrowego
        // wyniku wystawała poza ramkę i była ucięta („…573 764 7”). Mierzymy prawdziwe linie tekstu
        // (Range → getClientRects) i zmniejszamy font, aż żadna nie wystaje.
        function _resultDomOverflowPx() {
            if (!calcResult || !calcResult.firstChild) return 0;
            var box = calcResult.getBoundingClientRect();
            if (!box.width) return 0;
            // [EN] Ułamek piętrowy (.nf-frac): flex-kolumna z ukrytym '/' — Range.getClientRects() daje fałszywy prostokąt za prawym brzegiem
            var fracEl = calcResult.firstElementChild;
            if (fracEl && fracEl.classList && fracEl.classList.contains('nf-frac')) {
                var row = calcResult.closest('.calc-result-row');
                var maxW = row ? _calcResultMaxWidth(row) : box.width;
                return maxW > 0 ? Math.max(0, fracEl.getBoundingClientRect().width - maxW) : 0;
            }
            var cs = getComputedStyle(calcResult);
            var left = box.left + (parseFloat(cs.paddingLeft) || 0);
            var right = box.right - (parseFloat(cs.paddingRight) || 0);
            var rg = document.createRange();
            rg.selectNodeContents(calcResult);
            var rects = rg.getClientRects(), over = 0;
            for (var i = 0; i < rects.length; i++) {
                if (!rects[i].width) continue;
                over = Math.max(over, rects[i].right - right, left - rects[i].left);
            }
            return over;
        }
        var _resultDomGuardTimer = null;
        function _guardResultDomFit(floorPx) {
            if (!calcResult) return;
            if (_resultAnimActive()) { // animacja cyfr trwa dłużej niż finalizacja (240 ms) — sprawdź tuż po niej
                clearTimeout(_resultDomGuardTimer);
                _resultDomGuardTimer = setTimeout(function() { _guardResultDomFit(floorPx); }, Math.max(30, _resultAnimUntil - Date.now() + 30));
                return;
            }
            var fs = parseFloat(getComputedStyle(calcResult).fontSize);
            var guard = 0;
            while (guard++ < 60 && fs > floorPx && _resultDomOverflowPx() > 0.5) {
                fs = Math.max(floorPx, fs - 0.5);
                calcResult.style.fontSize = fs + 'px';
            }
        }
        function _finalizeResultFit(row, flat, floorPx, basePx, prevRendered, maxWOverride) {
            _finalizeResultFitCore(row, flat, floorPx, basePx, prevRendered, maxWOverride);
            _guardResultDomFit(floorPx);
            // [EN] za szeroki nawet przy dolnej granicy fontu: klasa budzi js/scroll-fade.js (mgła + przewijanie w bok jako zapas)
            if (calcResult) calcResult.classList.toggle('is-overflow', calcResult.scrollWidth > calcResult.clientWidth + 2);
        }
        function _finalizeResultFitCore(row, flat, floorPx, basePx, prevRendered, maxWOverride) {
            if (!calcResult || !row) return;
            var maxW = maxWOverride > 0 ? maxWOverride : _calcResultMaxWidth(row);
            if (_resultAnimActive()) { // [EN] nie przerywaj calcCharIn — font sync + shrink wrap na gotowym DOM
                if ((_calcResultWrapLines || 1) > 1) {
                    _syncResultFontToBox(row, floorPx, basePx, maxW);
                    _shrinkWrapUntilLinesFit(row, floorPx, basePx, null, maxW);
                }
                return;
            }
            if (_calcResultWrapLines === 1 && _resultMaxLines() > 1) { // [EN] wrap @ base zanim sync zmniejszy 1 linię
                var flatLine = _joinCalcResultFlat(flat);
                var fitsAtBase = maxW > 0 && !_calcResultOverflows(maxW, row, flatLine, basePx, true);
                if (fitsAtBase) {
                    if (calcResult.style.fontSize) calcResult.style.removeProperty('font-size');
                } else {
                    var layoutPre = _resolveResultLayout(flat, maxW, row, floorPx, basePx);
                    // [EN] 1 linia: od razu font z layoutu — bez zbędnego zdejmowania inline font-size i powrotnego reflow
                    if (layoutPre.wrapLines <= 1) _applyResultFontFromLayout(layoutPre, basePx);
                    if (layoutPre.wrapLines > 1) {
                        _calcResultWrapLines = layoutPre.wrapLines;
                        _syncResultWhiteSpace();
                        _applyResultFontFromLayout(layoutPre, basePx);
                        _applyResultMarkupFromFit(_calcResultFullText(), layoutPre.targetMarkup);
                        _syncResultWhiteSpace();
                        var dispPre = calcResult.closest('.calc-display');
                        if (dispPre) _syncResultWrapLayout(dispPre);
                    }
                }
            }
            _syncResultFontToBox(row, floorPx, basePx, maxW);
            if ((_calcResultWrapLines || 1) > 1) _shrinkWrapUntilLinesFit(row, floorPx, basePx, null, maxW);
            if (!_resultHorizOverflows(row, maxW)) return;
            if (_calcResultWrapLines === 1 && _resultMaxLines() > 1) { // [EN] sync zmniejszył 1 linię — najpierw wrap @ base, nie dalszy shrink
                var layout2 = _resolveResultLayout(flat, maxW, row, floorPx, basePx);
                if (layout2.wrapLines > 1) {
                    _calcResultWrapLines = layout2.wrapLines;
                    _syncResultWhiteSpace();
                    _applyResultFontFromLayout(layout2, basePx);
                    _applyResultMarkupFromFit(_calcResultFullText(), layout2.targetMarkup);
                    _syncResultWhiteSpace();
                    var disp2 = calcResult.closest('.calc-display');
                    if (disp2) _syncResultWrapLayout(disp2);
                    _syncResultFontToBox(row, floorPx, basePx, maxW);
                    if (!_resultHorizOverflows(row, maxW)) return;
                }
            }
            _forceResultToFit(row, flat, maxW, floorPx, basePx, prevRendered || _calcResultFullText());
            _syncResultFontToBox(row, floorPx, basePx, maxW);
            _clearResultAnimClasses(); // [EN] po fit — animacja już minęła; kolejny klawisz znów diff
        }
        function _forceResultToFit(row, flat, maxW, floorPx, basePx, prevRendered) {
            if (!calcResult || !row || calcResult.querySelector('.calc-result-new')) return;
            if (!_resultHorizOverflows(row, maxW)) return;
            var layout = _resolveResultLayout(flat, maxW, row, floorPx, basePx);
            _calcResultWrapLines = layout.wrapLines;
            _syncResultWhiteSpace();
            _applyResultFontFromLayout(layout, basePx);
            if (layout.targetMarkup.replace(/\n/g, ' ') !== _joinCalcResultFlat(flat) || layout.wrapLines > 1) {
                _applyResultMarkupFromFit(_calcResultFullText(), layout.targetMarkup);
                _syncResultWhiteSpace();
            }
            var disp = calcResult.closest('.calc-display');
            if (disp) {
                if (layout.wrapLines > 1) _syncResultWrapLayout(disp);
                else _syncResultRowStable(disp);
            }
        }
        // [EN] Audyt 2026-11-29 (S02): wielka liczba całkowita, która nie mieści się w 2 liniach nawet najmniejszą czcionką,
        //      była ucięta bez śladu (100!, 2^200). Wtedy na ekranie ≈ 9,332622 · 10¹⁵⁷ jak w kalkulatorze iPhone'a;
        //      dokładne cyfry zostają w ans, historii i polu po „=”.
        var _bigSciCtx = null;
        function _bigSciFlat(flat, maxW, floorPx) {
            var sci = calcResult && maxW > 0 ? window.MATM0_NUMERIC.bigToSci(flat, 16) : null;
            if (!sci) return flat;
            var cx = _bigSciCtx || (_bigSciCtx = document.createElement('canvas').getContext('2d'));
            var cs = getComputedStyle(calcResult);
            cx.font = cs.fontWeight + ' ' + floorPx + 'px ' + cs.fontFamily;
            if (cx.measureText(flat).width <= 2 * maxW * 0.95) return flat;
            var approxOn = _calcResultSiblings().some(function (el) { return !el.hidden; }); // [EN] osobny znak ≈ już stoi przed wynikiem
            return (approxOn ? '' : '≈ ') + sci.text;
        }
        // ===== Wynik jak wzór (v1.09.50, Mateusz 2026-12-15) =====
        // [EN] Wynik silnika matematycznego (kind 'steps') ze strukturą (ułamek, potęga, pierwiastek, funkcja, indeks) rysuje MathLive
        //      tym samym LaTeX-em co Kroki (MATM0_TEX.stepToLatex). Liczby, kwoty, jednostki i daty zostają tekstem z animacją cyfr.
        //      Zasada (Mateusz, po próbie z łamaniem): jeden wiersz, może zmaleć najwyżej o 20% (RESULT_SHRINK), dalej przewija się
        //      w bok palcem i kółkiem z mgłą. Bez łamania. Wynik bierze wysokość, której wzór nie potrzebuje; gdy obu brakuje miejsca
        //      (wysoki wzór, wysoki wynik), wynik dostaje do połowy panelu, a wzór dopasowuje się do reszty.
        //      Szerokość rysunku rośnie liniowo z czcionką, więc mierzymy raz w rozmiarze bazowym, a skalę liczymy, nie zgadujemy.
        var _calcResultMathText = null; // [EN] tekst ostatniego wyniku silnika matematycznego — tylko on może zostać rysunkiem
        var calcResultDraw = document.getElementById('calcResultDraw');
        var _drawKey = '', _drawH = 0, _drawMl = null, _drawMlLoading = false;
        var _DRAW_STRUCT = /\\begin\{|\\frac|\^|_|\\sqrt|\\left|\\operatorname|\\(?:sin|cos|ln|log|exp|arcsin|arccos|sinh|cosh|sec)(?![a-z])/;
        var _DRAW_REL = /^(?:=|<|>|\\ne|\\le|\\ge|\\to|\\approx|\\in)/;
        function _resultDrawTex(flat) {
            var TEX = window.MATM0_TEX;
            if (!TEX || !flat || flat !== _calcResultMathText) return null;
            // [EN] liczba (też 2√2, √898) i ułamek liczbowy (−1/8 ma już piętrowy rysunek <number-flow>) zostają tekstem z animacją cyfr
            if (/^[−-]?[\d\s\u00a0\u202f,]*√?[\d\s\u00a0\u202f,]+$/.test(flat) || (_NF_BRIDGE && _NF_BRIDGE.parseFraction && _NF_BRIDGE.parseFraction(flat))) return null;
            var parts;
            try { parts = TEX.stepToLatex(flat); } catch (e) { return null; }
            if (!parts || !parts.length) return null;
            for (var i = 0; i < parts.length; i++) if (parts[i].charAt(0) === '\n' || parts[i].indexOf('\\text') >= 0) return null; // [EN] zdanie ze wzorem w środku zostaje tekstem
            var tex = parts.map(function (p, j) { return j && !_DRAW_REL.test(p) ? '\\ ' + p : p; }).join(''); // [EN] po przecinku odstęp (x₁ = 2, x₂ = 3)
            return _DRAW_STRUCT.test(tex) ? tex : null;
        }
        // [EN] Przejście tekst ↔ rysunek (stan ekranika): stary wygląd gaśnie na swoim miejscu, a nowy wchodzi — przenikanie zamiast przeskoku
        function _resultSwapGhost(src) {
            var row = calcResult && calcResult.closest('.calc-result-row');
            if (!row || !src || src.hidden || (_reduceMotion && _reduceMotion.matches) || typeof src.animate !== 'function') return;
            var r = src.getBoundingClientRect(), rr = row.getBoundingClientRect(), op = getComputedStyle(src).opacity;
            if (!r.width || !r.height || !(+op > 0)) return;
            var g = document.createElement('div'), c = /** @type {HTMLElement} */ (src.cloneNode(true));
            c.removeAttribute('id'); c.scrollLeft = src.scrollLeft;
            g.className = 'calc-swap-ghost'; g.setAttribute('aria-hidden', 'true');
            g.style.cssText = 'position:absolute;pointer-events:none;overflow:hidden;left:' + (r.left - rr.left) + 'px;top:' + (r.top - rr.top) + 'px;width:' + r.width + 'px;height:' + r.height + 'px';
            g.appendChild(c);
            row.appendChild(g);
            var a = g.animate([{ opacity: op }, { opacity: 0 }], { duration: 180, easing: 'ease-out', fill: 'forwards' });
            a.onfinish = a.oncancel = function () { g.remove(); };
        }
        function _clearResultDraw() {
            if (!_drawKey && !_drawH) return;
            _drawKey = ''; _drawH = 0;
            _resultSwapGhost(calcResultDraw);
            var row = calcResult && calcResult.closest('.calc-result-row'), disp = row && row.closest('.calc-display');
            if (row) row.classList.remove('has-draw');
            if (disp) disp.classList.remove('has-draw');
            if (calcResultDraw) { calcResultDraw.hidden = true; calcResultDraw.textContent = ''; }
        }
        // [EN] Wysokość dla wyniku: wnętrze panelu minus pozostałe wiersze siatki, odstępy i to, czego potrzebuje wzór w swojej skali,
        //      (_fxNeed z _fitCalcFormula w app.js: jedna linijka w skali z szerokości albo dwie, gdy zapis się na nie łamie). Z panelu, nie z bieżących wierszy — te bywają po starym układzie.
        function _resultDrawAvailH(row, disp, basePx) {
            if (_calcSentence()) return basePx * 4; // [EN] „Zdanie”: panel rośnie razem z wynikiem
            var wrap = calcExpr && calcExpr.parentElement, cs = getComputedStyle(disp), gap = parseFloat(cs.rowGap) || 0;
            var free = disp.clientHeight - (parseFloat(cs.paddingTop) || 0) - (parseFloat(cs.paddingBottom) || 0), n = 0;
            for (var i = 0; i < disp.children.length; i++) {
                var c = disp.children[i];
                if (c.hidden || !c.getClientRects().length || /^(absolute|fixed)$/.test(getComputedStyle(c).position)) continue;
                n++;
                if (c !== wrap && c !== row) free -= c.getBoundingClientRect().height;
            }
            var need = 44;
            if (calcFormula && !calcFormula.hidden && calcFormula.firstElementChild) {
                var ink = calcFormula.firstElementChild;
                need = (ink._fxNeed || ink.offsetHeight) + 6;
            }
            free -= Math.max(0, n - 1) * gap;
            return Math.max(free / 2, free - need); // [EN] gdy obu brakuje miejsca, wynik bierze do połowy panelu, a wzór (wysoki: lim, ∫ z ułamkiem) oddaje resztę
        }
        // [EN] true = wynik narysowany — tekstowe dopasowanie nie rusza
        function _drawCalcResult(row, flat) {
            var tex = calcResultDraw && !calcResult.classList.contains('is-noparse') ? _resultDrawTex(flat) : null;
            if (!tex) { _clearResultDraw(); return false; }
            if (!_drawMl) {
                if (!_drawMlLoading) { _drawMlLoading = true; _loadFormulaLib().then(function (ml) { _drawMl = ml; fitCalcDisplay(); }).catch(function () {}); }
                return false; // [EN] pierwszy raz, zanim wczyta się MathLive: tekst
            }
            var disp = row.closest('.calc-display'), wasDrawn = !!_drawKey;
            if (!wasDrawn) _resultSwapGhost(calcResult); // [EN] tekst → rysunek: stary napis gaśnie, rysunek wchodzi (niżej)
            if (calcResult.textContent !== flat) calcResult.textContent = flat; // [EN] tekst dla kopiowania, testów i historii
            _resetCalcResultFont(); _calcResultWrapLines = 1; _syncResultWhiteSpace();
            calcResult.classList.remove('is-overflow');
            row.classList.add('has-draw'); disp.classList.add('has-draw');
            calcResultDraw.hidden = false;
            var basePx = _calcResultBaseFontPx(true), W = _calcResultMaxWidth(row), H = _resultDrawAvailH(row, disp, basePx);
            var key = tex + '|' + W + '|' + Math.round(H) + '|' + basePx;
            if (key === _drawKey) return true;
            _drawKey = key;
            var ink = /** @type {any} */ (calcResultDraw.firstElementChild), RF = window.MATM0_RESULT_FLOW;
            // [EN] ResultFlow: zdjęcie starego rysunku przed podmianą (tylko rysunek → rysunek; tekst → rysunek to krótkie rozjaśnienie niżej)
            var rfSnap = wasDrawn && RF && _NF_BRIDGE ? RF.snapshot(ink, disp) : null;
            var rfSibs = rfSnap ? _NF_BRIDGE.captureSiblings(_calcResultSiblings()) : null;
            if (!ink || ink._tex !== tex) {
                ink = document.createElement('div');
                ink.className = 'calc-result-draw-ink';
                ink.innerHTML = _drawMl.convertLatexToMarkup(tex);
                ink._tex = tex;
                calcResultDraw.textContent = '';
                calcResultDraw.appendChild(ink);
            }
            ink.style.fontSize = basePx + 'px'; // [EN] jeden pomiar w rozmiarze bazowym
            var r = ink.getBoundingClientRect();
            // [EN] szerokość: najwyżej −20%, dalej przewijanie w bok; pionu nie da się przewinąć, więc wysoki wynik (ułamek w ułamku)
            //      maleje do dolnej granicy, żeby zmieścić się pod wzorem w jego własnej skali
            var s = Math.min(1, Math.max(RESULT_SHRINK, W / Math.max(1, r.width)), Math.max(_calcResultFloorPx() / basePx, (H - 8) / Math.max(1, r.height)));
            if (s < 1) ink.style.fontSize = (basePx * s) + 'px';
            calcResultDraw.scrollLeft = 0;
            _drawH = Math.ceil(r.height * s) + 8; // [EN] + padding-block .calc-result-draw
            _syncResultRowStable(disp);
            if (rfSnap) {
                var rfMs = _NF_BRIDGE.readMs(calcResult);
                RF.play(rfSnap, ink, calcResultDraw, disp, { ms: rfMs, easing: _NF_BRIDGE.safeEasing() });
                _NF_BRIDGE.animateSiblings(rfSibs, calcResult, rfMs);
            }
            if (!wasDrawn && typeof ink.animate === 'function' && !(_reduceMotion && _reduceMotion.matches))
                ink.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 160, easing: 'cubic-bezier(0.23, 1, 0.32, 1)' }); // [EN] tylko przejście tekst → rysunek; przy pisaniu bez mrugania
            return true;
        }
        function fitCalcResultSize() {
            if (!calcResult) return;
            if (calcResult.scrollLeft) calcResult.scrollLeft = 0; // [EN] nowy wynik od początku (przewijanie w bok to tylko zapas)
            calcResult.classList.remove('small', 'xsmall', 'xxsmall');
            var row = calcResult.closest('.calc-result-row');
            if (!row) return;
            if (_drawCalcResult(row, String(deps.getTargetDisplay() ?? '').trim())) return;
            var flatSrcEarly = deps.getTargetDisplay() ?? _calcResultFullText();
            var fitKeyEarly = String(flatSrcEarly) + '|' + (_calcResultWrapLines || 1);
            if (_resultAnimActive() && fitKeyEarly === _calcFitTargetKey) return; // [EN] fitCalcLayout rAF — nie resetuj wrap/nowrap
            // [EN] „0” / pusto nie potrzebuje szerokości — a na pustym ekranie wiersz zajmują przykłady (#calcStart),
            // więc maxW = 0 i fit czekał 12 klatek (~300 ms), zanim AC pokazało „0”.
            if (_isDefaultResultFlat(_normalizeResultFlat(String(flatSrcEarly).replace(/\n/g, ' ').trim()))) {
                _renderZeroResult();
                var dispZ = calcResult.closest('.calc-display');
                if (dispZ) _syncResultWrapLayout(dispZ);
                _calcFitTargetKey = '0|1';
                return;
            }
            var maxW = _calcResultMaxWidth(row);
            if (maxW <= 0) {
                if (_calcResultFitPending < 12) {
                    _calcResultFitPending++;
                    requestAnimationFrame(fitCalcResultSize);
                    return;
                }
                var disp = calcResult.closest('.calc-display');
                maxW = Math.max(0, (disp && disp.clientWidth) || row.clientWidth || 280);
                if (maxW <= 0) return;
            }
            _calcResultFitPending = 0;
            var prevLines = _calcResultWrapLines;
            var basePx = _calcResultBaseFontPx();
            var floorPx = _calcResultFloorPx();
            var flatSrc = deps.getTargetDisplay() ?? _calcResultFullText(); // [EN] '' = brak wyniku (nieprawidłowe wyrażenie), nie fallback na stary DOM
            var flat = _bigSciFlat(_normalizeResultFlat(String(flatSrc).replace(/\n/g, ' ').trim()), maxW, floorPx);
            var prevRendered = _calcResultFullText(); // [EN] stan sprzed tego fit — jeden render z animacją
            if (_isDefaultResultFlat(flat)) {
                calcResult.classList.remove('small', 'xsmall', 'xxsmall');
                _renderZeroResult(); // [EN] AC / puste pole — wynik też na 0, nie stary wynik
                var disp0 = calcResult.closest('.calc-display');
                if (disp0) _syncResultWrapLayout(disp0);
                return;
            }
            var layout = _resolveResultLayout(flat, maxW, row, floorPx, basePx);
            var targetMarkup = layout.targetMarkup;
            _calcResultWrapLines = layout.wrapLines;
            // [EN] Zmianę font-size/white-space wykonujemy Wewnątrz nf-engine (po READ BEFORE, przed READ AFTER),
            //      żeby przy kasowaniu długiej liczby (16→15 cyfr, wzrost fontu) FLIP nie wypychał cyfr za prawą krawędź!
            var fontApplied = false;
            var applyFontNow = function() {
                if (fontApplied) return;
                fontApplied = true;
                _syncResultWhiteSpace();
                if (_calcResultWrapLines > 1) {
                    var dispEarly = calcResult.closest('.calc-display');
                    if (dispEarly) _syncResultWrapLayout(dispEarly);
                }
                _applyResultFontFromLayout(layout, basePx);
                if (_calcResultWrapLines > 1) _shrinkWrapUntilLinesFit(row, floorPx, basePx, targetMarkup, maxW); // [EN] shrink przed DOM — bez mignięcia 3. linii
            };
            _applyResultMarkupFromFit(prevRendered, targetMarkup, applyFontNow);
            applyFontNow();
            _syncResultWhiteSpace();
            if (_calcResultWrapLines > 1) _shrinkWrapUntilLinesFit(row, floorPx, basePx, null, maxW);
            if (!calcResult.querySelector('.calc-result-new') && !(_resultAnimActive() && (_calcResultWrapLines || 1) === 1)) {
                _finalizeResultFit(row, flat, floorPx, basePx, prevRendered, maxW);
                _forceResultToFit(row, flat, maxW, floorPx, basePx, prevRendered);
            } else if ((_calcResultWrapLines || 1) > 1) {
                _forceResultToFit(row, flat, maxW, floorPx, basePx, prevRendered);
            }
            var fitRow = row, fitFlat = flat, fitPrev = prevRendered;
            requestAnimationFrame(function() { // [EN] po layout — dopasowanie na żywym DOM (1 i 2 linie)
                requestAnimationFrame(function() {
                    if (_resultAnimActive()) return; // [EN] anim trwa — pass robi setTimeout
                    _finalizeResultFit(fitRow, fitFlat, floorPx, basePx, fitPrev);
                });
            });
            _scheduleResultFinalize(fitRow, fitFlat, floorPx, basePx);
            if (_calcResultWrapLines !== prevLines) {
                _clearWrapStableFont();
                // [EN] W klatce, przed malowaniem: w środku stuknięcia odczyt wysokości panelu wymuszał drugi pełny układ
                //      (po nim dopasowanie wyrażenia znów brudzi styl); w rAF zastępuje układ, który klatka i tak robi.
                if (!_wrapLayoutRaf) _wrapLayoutRaf = requestAnimationFrame(function() { _wrapLayoutRaf = 0; fitCalcLayout(); });
            }
            var dispFit = calcResult.closest('.calc-display');
            if (dispFit) _syncResultRowStable(dispFit);
            _calcFitTargetKey = String(deps.getTargetDisplay() ?? flatSrc) + '|' + (_calcResultWrapLines || 1);
        }
        // [EN] Sync result + expr — jeden przebieg fit na żywo DOM.
        var _wrapLayoutRaf = 0;
        function fitCalcDisplay() {
            fitCalcResultSize();
            var display = calcExpr && calcExpr.closest('.calc-display');
            fitCalcExpr();
            if (display) {
                var isWrap = (_calcResultWrapLines || 1) > 1 || display.classList.contains('calc-result-wrap');
                if (isWrap) {
                    _syncResultWrapLayout(display);
                    _rebalanceWrapDisplayBudget(display); // [EN] niski budżet + 2 linie — expr przed wynikiem
                    fitCalcExpr();
                    _syncResultRowStable(display);
                } else {
                    _clearWrapStableFont();
                }
            }
            updatePlaceholderMarquee();
            _clampResultInDisplay();
            _placeInlineHint(); // [EN] chipy w panelu idą za wyrażeniem/wynikiem po każdym dopasowaniu
        }

        var state = {
            get wrapLines() { return _calcResultWrapLines; },
            set wrapLines(v) { _calcResultWrapLines = v; },
            get fitPending() { return _calcResultFitPending; },
            set fitPending(v) { _calcResultFitPending = v; },
            get mathText() { return _calcResultMathText; },
            set mathText(v) { _calcResultMathText = v; },
            get animUntil() { return _resultAnimUntil; },
            set animUntil(v) { _resultAnimUntil = v; },
        };

        return {
            state: state,
            fitCalcDisplay: fitCalcDisplay,
            fitCalcResultSize: fitCalcResultSize,
            fitCalcExpr: fitCalcExpr,
            invalidateMaxWCache: _invalidateCalcMaxWCache,
            markResultAnim: _markResultAnim,
            resultAnimActive: _resultAnimActive,
            resultBaseFontPx: _calcResultBaseFontPx,
            resetCalcResultFont: _resetCalcResultFont,
            syncResultWrapLayout: _syncResultWrapLayout,
            calcResultFullText: _calcResultFullText,
            calcResultWrapLinePx: _calcResultWrapLinePx,
            calcWrappedDisplayMinH: _calcWrappedDisplayMinH,
            calcPanelScrollNeeded: _calcPanelScrollNeeded,
            setCalcPanelScroll: _setCalcPanelScroll,
        };
    }

    if (typeof window !== 'undefined') {
        window.MATM0_CALC_FIT = { create: create };
    }
})();
