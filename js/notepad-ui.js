// @ts-check
/* ============================================================
   [PL] Notatnik (nakładka) — edytor wieloliniowy, formatowanie,
        wyniki na marginesie, pasek Łącznie, zmienne, wiele notatek,
        szablony, eksport (TXT/MD/CSV/XLSX/HTML), synchronizacja z workerem.
   [EN] Notepad UI & multi-note controller (MATM0_NOTEPAD_UI).
   ============================================================ */
(function () {
    'use strict';

    /**
     * @typedef {Object} NotepadUIDeps
     * @property {any} state
     * @property {Record<string, string>} storageKeys
     * @property {Record<string, any>} calcUnits
     * @property {Record<string, any>} calcUnitsExact
     * @property {Record<string, string>} calcUnitDisplay
     * @property {() => string} getUnitNamesRe
     * @property {any} parser
     * @property {any} hintCtl
     * @property {string} nfEase
     * @property {(el: any, html: string) => void} appendResultMarkup
     * @property {(el: any, onDelete: any, opts?: any) => void} bindItemContextMenu
     * @property {(code: string) => string} currencyDisplay
     * @property {() => Record<string, string>} currencyTokenMap
     * @property {() => boolean} fxReady
     * @property {(unit: string) => boolean} isCurrencyDisplayUnit
     * @property {(unit: string) => boolean} isDateUnit
     * @property {(e: any) => boolean} isDeleteKey
     * @property {() => boolean} isReducedMotion
     * @property {(val: any) => any} knownConstUnit
     * @property {(ms: number) => number} nfMs
     * @property {(s: string) => string} plFold
     * @property {() => void} stopGraphParamAnim
     * @property {() => void} syncBottomNav
     * @property {(text: string) => Promise<any>} copyText
     * @property {() => void} ensureFxRates
     * @property {(expr: string) => any} evalCalcExpression
     * @property {(res: any) => string} formatCalcResult
     * @property {() => string} formatFxMeta
     * @property {(val: number, maxDec?: number) => string} formatLocaleNumber
     * @property {(val: number) => string} formatMoneyNumber
     * @property {(ms?: number) => void} hapticTap
     * @property {(unit: string, val: number) => string} inflectDisplayUnit
     * @property {any} numberFlow
     * @property {() => void} openHelp
     * @property {() => void} rebuildUnitNamesRe
     * @property {() => void} saveSettings
     * @property {(msg: string, type?: string, opts?: any) => void} showToast
     */

    /** @param {string} sel @returns {any} */
    function $(sel) { return document.querySelector(sel); }

    /** @param {NotepadUIDeps} deps */
    function create(deps) {
        var STATE = deps.state;
        var STORAGE_KEYS = deps.storageKeys;
        var CALC_UNITS = deps.calcUnits;
        var CALC_UNITS_EXACT = deps.calcUnitsExact;
        var CALC_UNIT_DISPLAY = deps.calcUnitDisplay;
        var _PARSER = deps.parser;
        var _NF_EASE = deps.nfEase;
        var _appendResultMarkup = deps.appendResultMarkup;
        var _bindItemContextMenu = deps.bindItemContextMenu;
        var _currencyDisplay = deps.currencyDisplay;
        var _currencyTokenMap = deps.currencyTokenMap;
        var _fxReady = deps.fxReady;
        var _isCurrencyDisplayUnit = deps.isCurrencyDisplayUnit;
        var _isDateUnit = deps.isDateUnit;
        var _isDeleteKey = deps.isDeleteKey;
        var _isReducedMotion = deps.isReducedMotion;
        var _knownConstUnit = deps.knownConstUnit;
        var _nfMs = deps.nfMs;
        var _plFold = deps.plFold;
        var _stopGraphParamAnim = deps.stopGraphParamAnim;
        var _syncBottomNav = deps.syncBottomNav;
        var copyText = deps.copyText;
        var ensureFxRates = deps.ensureFxRates;
        var evalCalcExpression = deps.evalCalcExpression;
        var formatCalcResult = deps.formatCalcResult;
        var formatFxMeta = deps.formatFxMeta;
        var formatLocaleNumber = deps.formatLocaleNumber;
        var formatMoneyNumber = deps.formatMoneyNumber;
        var hapticTap = deps.hapticTap;
        var inflectDisplayUnit = deps.inflectDisplayUnit;
        var numberFlow = deps.numberFlow;
        var rebuildUnitNamesRe = deps.rebuildUnitNamesRe;
        var saveSettings = deps.saveSettings;
        var showToast = deps.showToast;

        var notepadBtn = $('#notepadBtn');
        var notepadModal = $('#notepadModal');
        var notepadClose = $('#notepadClose');
        var npBackdrop = $('#npBackdrop');
        var npEditor = $('#npEditor');
        var npListBtn = $('#npListBtn');
        var npFoldBtn = $('#npFoldBtn');
        var npNewBtn = $('#npNewBtn');
        var npExportBtn = $('#npExportBtn');
        var npExportMenu = $('#npExportMenu');
        var npTemplateList = $('#npTemplateList');
        var npLearnExampleBtn = $('#npLearnExampleBtn');
        var npTitleBtn = $('#npTitleBtn');
        var npTitleInput = $('#npTitleInput');
        var npListPanel = $('#npListPanel');
        var npListUl = $('#npListUl');
        var npListSearch = $('#npListSearch');
        var npVarsPanel = $('#npVarsPanel');
        var npVarsBtn = $('#npVarsBtn');
        var npTotalBar = $('#npTotalBar');
        var npTotalVal = $('#npTotalVal');
        var npVarsGlobal = $('#npVarsGlobal');
        var npVarsLocal = $('#npVarsLocal');
        var npVarsGlobalChips = $('#npVarsGlobalChips');
        var npVarsLocalChips = $('#npVarsLocalChips');
        var settingNotepadFold = $('#settingNotepadFold');
        var settingNotepadFontSize = $('#settingNotepadFontSize');
        var settingNotepadFontFace = $('#settingNotepadFontFace');
        var settingNotepadFontVal = $('#settingNotepadFontVal');

        /* ============================================================
           [EN] NOTATNIK (nakładka) — notatnik obliczeniowy Soulver-like:
           każda linia liczy się sama (reużywa evalCalcExpression), wynik na
           marginesie. „Etykieta: działanie" pomija etykietę. Słowo „razem"/
           „suma" = suma SUROWYCH pozycji powyżej (działa też w działaniu:
           „na osobę: razem / 5 os."). Własne jednostki z Fazy 0 działają tu
           tak samo. Stan zapisywany lokalnie (autosave). [[project_kalkulator_notepad_planning]]
           ============================================================ */
        // Etykieta musi zawierać literę (żeby „16:9" nie udawało etykiety); bierzemy część
        // po pierwszym dwukropku jako działanie.
        var _npNotes = [];                             // wiele notatek: [{id, text, updatedAt}]
        var _npCurrentId = null;                       // id aktywnej notatki
        var _npGlobals = {};                           // zmienne DZIELONE między notatkami (@nazwa) — TYLKO notatnik
        var _npGlobalUnits = {};                       // jednostki/waluty zmiennych globalnych (@nazwa)
        var _npListQuery = '';                         // filtr wyszukiwania na liście notatek
        // T3-13 — wbudowane szablony (surowy tekst notatki)
        var _NP_TEMPLATES = [
            // [PL] Każda linia MUSI się liczyć przy DOMYŚLNYCH ustawieniach (notepadUnitMix 'strict').
            // Stary tekst (5,60pln×100km, razem(usd) z pozycji w zł) dawał „—" i „1 150 $" z 1150 zł —
            // przykład do nauki pokazywał błędy. Pilnuje tego smoke „learn example computes".
            { id: 'przyklad-jednostki', title: 'Przykład: wyjazd', learn: true, text: 'Nocleg: 115 usd × 4 os\nPaliwo: 5,60 usd × 40\nrazem(usd)\nNa osobę: @razem / 4\nW złotych: @razem na zł\n' },
            { id: 'remont', title: 'Remont', text: 'Farba: \nGips: \nTaśma: \nRazem\n' },
            { id: 'wyjazd', title: 'Koszty auta (paliwo)', text: 'Dystans km: \nSpalanie l/100: \nPaliwo l: \nKoszt: \nRazem\n' },
            { id: 'faktura', title: 'Faktura VAT', text: 'Netto: \nVAT 23%: \nBrutto: \n' },
            // Roczny PIT na skali — liczby przykładowe (każda linia liczy się od razu; podmień na swoje).
            { id: 'pit', title: 'PIT (skala)', text: 'Przychód: 120 000 zł\nKoszty: 20 000 zł\nSkładki: 10 000 zł\nDochód: @przychód - @koszty - @składki\nPodatek: pit @dochód\nZaliczki: 7 000 zł\nDopłata: @podatek - @zaliczki\nLiniowo byłoby: pit liniowy @dochód\n' }
        ];
        var npBody = null, npMirror = null, npGutter = null, npFoldLayer = null, npWrapLayer = null, npEditorInner = null; // [EN] jedno pole — zaznaczanie wielu linii
        function appendToNotepad(lineOrLines, opts) { // T1-2 — dopisz linię(e) do aktywnej notatki
            opts = opts || {};
            var lines = (Array.isArray(lineOrLines) ? lineOrLines : [lineOrLines])
                .map(function(l) { return String(l == null ? '' : l).trim(); }).filter(Boolean);
            if (!lines.length) return false;
            if (!_npNotes.length) {
                _npNotes = [{ id: _npNewId(), text: '', updatedAt: Date.now() }];
                _npCurrentId = _npNotes[0].id;
            }
            var notepadOpen = document.body.classList.contains('notepad-open');
            if (notepadOpen) {
                setupNpEditor();
                _npStashCurrent();
                var curOpen = npBody.value;
                var addOpen = lines.join('\n');
                npBody.value = curOpen ? (curOpen.replace(/\n$/, '') + '\n' + addOpen) : addOpen;
                _npCommit();
                if (opts.focus !== false) {
                    npBody.focus();
                    var L = npBody.value.length;
                    try { npBody.setSelectionRange(L, L); } catch (e) {}
                    requestAnimationFrame(function() { try { npBody.scrollIntoView({ block: 'nearest' }); } catch (e2) {} });
                }
            } else {
                var n = _npCurrentNote();
                if (!n) { npNewNote(); n = _npCurrentNote(); }
                var cur = String(n.text || '');
                var add = lines.join('\n');
                n.text = cur ? (cur.replace(/\n$/, '') + '\n' + add) : add;
                n.updatedAt = Date.now();
                flushNotepadPersist();
            }
            if (opts.open) openNotepad(true);
            if (!opts.silent) showToast('Dodano do notatnika', 'success');
            return true;
        }
        function _npExportLineWithResult(rawLine, info, format) { // T3-14 v2 — dopisz wynik obok linii
            if (!info || !info.text) return rawLine;
            if (format === 'md') return rawLine + '  **→ ' + info.text + '**';
            return rawLine + '\t→ ' + info.text;
        }
        function _npExportNoteContent(noteText, format, withResults) {
            var text = String(noteText || '');
            if (!withResults) return text.trim();
            var evald = evalNotepadLines(text);
            var rawLines = text.split('\n');
            var parts = [];
            for (var i = 0; i < rawLines.length; i++) parts.push(_npExportLineWithResult(rawLines[i], evald[i], format));
            return parts.join('\n').trim();
        }
        function _npExportBody(format, withResults) { // T3-14 — surowy tekst lub z wyliczonymi wynikami (v2)
            _npStashCurrent();
            if (withResults) _npRebuildGlobals();
            var fmt = format === 'md' ? 'md' : 'txt';
            if (fmt === 'md') {
                return _npNotes.map(function(n) {
                    return '## ' + _npTitleFull(n) + '\n\n' + _npExportNoteContent(n.text, fmt, withResults);
                }).join('\n\n');
            }
            return _npNotes.map(function(n, i) {
                var head = '--- ' + _npTitleFull(n) + ' ---';
                return (i ? '\n\n' : '') + head + '\n' + _npExportNoteContent(n.text, fmt, withResults);
            }).join('');
        }
        function _npExportFilename(format, withResults) {
            var d = new Date();
            var pad = function(n) { return n < 10 ? '0' + n : '' + n; };
            var stamp = d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
            var tag = withResults ? '-wyniki' : '';
            return 'notatnik-' + stamp + tag + (format === 'md' ? '.md' : '.txt');
        }
        // K13 — bieżąca notatka jako TEKST z wynikami (nie plik, nie wszystkie notatki):
        // w Wiadomościach/Mailu ląduje jako treść, a nie załącznik.
        function _npCurrentNoteWithResults() {
            _npStashCurrent();
            _npRebuildGlobals();
            var cur = _npCurrentNote();
            return cur ? _npExportNoteContent(cur.text || '', 'txt', true) : '';
        }
        function npCopyCurrentNote() {
            var body = _npCurrentNoteWithResults();
            if (!body.trim()) { showToast('Notatka jest pusta', 'error'); return; }
            copyText(body).then(function() {
                showToast('Skopiowano notatkę z wynikami', 'success');
            }).catch(function() { showToast('Nie udało się skopiować', 'error'); });
        }
        function npShareCurrentNote() {
            var body = _npCurrentNoteWithResults();
            if (!body.trim()) { showToast('Notatka jest pusta', 'error'); return; }
            if (typeof navigator.share !== 'function') { npCopyCurrentNote(); return; } // komputer bez share → schowek
            var cur = _npCurrentNote();
            navigator.share({ title: cur ? _npTitleFull(cur) : 'Notatka', text: body }).catch(function(err) {
                if (err && err.name !== 'AbortError') npCopyCurrentNote();
            });
        }
        function npExport(format) { // T3-14 — .txt / .md / share (+ warianty z wynikami i pojedyncza notatka #58)
            if (format === 'copy-current') { npCopyCurrentNote(); return; }
            if (format === 'share-current') { npShareCurrentNote(); return; }
            var isCurrent = format === 'current-txt' || format === 'current-md';
            var withResults = isCurrent || String(format || '').indexOf('-computed') >= 0;
            var fmt = format === 'md' || format === 'md-computed' || format === 'current-md' ? 'md' : 'txt';
            var body = '';
            var fname = '';
            if (isCurrent) {
                _npStashCurrent();
                _npRebuildGlobals();
                var cur = _npCurrentNote();
                var curTitle = cur ? _npTitleFull(cur) : 'Notatka';
                var curContent = cur ? _npExportNoteContent(cur.text || '', fmt, true) : '';
                if (!curContent.trim()) { showToast('Notatka jest pusta', 'error'); return; }
                body = fmt === 'md' ? ('## ' + curTitle + '\n\n' + curContent) : ('--- ' + curTitle + ' ---\n' + curContent);
                var slug = _plFold(curTitle).replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 32) || 'notatka';
                var dNow = new Date(), p2 = function(n) { return n < 10 ? '0' + n : '' + n; };
                fname = slug + '-' + dNow.getFullYear() + '-' + p2(dNow.getMonth() + 1) + '-' + p2(dNow.getDate()) + '.' + fmt;
            } else {
                body = _npExportBody(fmt, withResults);
                if (!body.trim()) { showToast('Notatnik jest pusty', 'error'); return; }
                fname = _npExportFilename(fmt, withResults);
            }
            var mime = fmt === 'md' ? 'text/markdown' : 'text/plain';
            function downloadFallback() {
                try {
                    var blob = new Blob([body], { type: mime + ';charset=utf-8' });
                    var url = URL.createObjectURL(blob);
                    var a = document.createElement('a');
                    a.href = url; a.download = fname; a.rel = 'noopener';
                    document.body.appendChild(a); a.click(); document.body.removeChild(a);
                    setTimeout(function() { try { URL.revokeObjectURL(url); } catch (_) {} }, 1000);
                    showToast('Zapisano plik ' + fmt.toUpperCase() + ': ' + fname, 'success', { duration: 3500 });
                } catch (e) { showToast('Nie udało się zapisać', 'error'); }
            }
            if (format === 'share' && typeof navigator.share === 'function') {
                var shared = false;
                if (typeof File !== 'undefined' && navigator.canShare) {
                    try {
                        var file = new File([body], fname, { type: mime + ';charset=utf-8' });
                        if (navigator.canShare({ files: [file] })) {
                            navigator.share({ files: [file], title: 'Notatnik Smart Kalkulator' }).then(function() {
                                showToast('Udostępniono', 'success');
                            }).catch(function(err) {
                                if (err && err.name !== 'AbortError') downloadFallback();
                            });
                            shared = true;
                        }
                    } catch (e) {}
                }
                if (!shared) {
                    navigator.share({ title: 'Notatnik', text: body }).then(function() {
                        showToast('Udostępniono', 'success');
                    }).catch(function(err) {
                        if (err && err.name !== 'AbortError') downloadFallback();
                    });
                }
                return;
            }
            downloadFallback();
        }
        function npNewFromTemplate(tplId) { // T3-13
            var tpl = _NP_TEMPLATES.filter(function(t) { return t.id === tplId; })[0];
            if (!tpl) return;
            var prevId = _npCurrentId;
            _npCancelPersistTimer();
            _npStashToNote(prevId);
            var n = { id: _npNewId(), text: tpl.text, updatedAt: Date.now() };
            _npNotes.unshift(n);
            _npCurrentId = n.id;
            flushNotepadPersist(true);
            _npLoadCurrent();
            npRenderList();
            npCloseList();
            if (!document.body.classList.contains('notepad-open')) openNotepad();
            showToast('' + tpl.title, 'success');
        }
        function npInsertLearnExample() { // [EN] fill empty note or spawn new one from learn template
            npCloseVars();
            var tpl = _NP_TEMPLATES.filter(function(t) { return t.id === 'przyklad-jednostki'; })[0];
            if (!tpl) return;
            _npStashCurrent();
            var cur = _npCurrentNote();
            if (cur && !String(cur.text || '').trim()) {
                cur.text = tpl.text;
                cur.updatedAt = Date.now();
                flushNotepadPersist(true);
                _npLoadCurrent();
                npCloseList();
                if (!document.body.classList.contains('notepad-open')) openNotepad();
                showToast('Wstawiono przykład', 'success');
                return;
            }
            npNewFromTemplate('przyklad-jednostki');
        }
        function npRenderTemplates() {
            if (!npTemplateList) return;
            npTemplateList.replaceChildren();
            _NP_TEMPLATES.forEach(function(tpl) {
                var btn = document.createElement('button');
                btn.type = 'button';
                btn.className = 'np-template-btn';
                btn.setAttribute('data-tpl', tpl.id);
                btn.setAttribute('role', 'listitem');
                btn.textContent = tpl.title;
                npTemplateList.appendChild(btn);
            });
        }
        var _NP_FMT = (typeof window !== 'undefined' && window.MATM0_NP_FMT) || null;
        var _NP_ALIGN_MAP = { left: '', center: '< ', right: '> ', justify: '| ' }; // T6-4 — prefixy wyrównania linii
        var _npEngineInst = null;
        function _npEngineDeps() { // [EN] MATM0_NP_ENGINE — mutable refs + getters dla globals/settings
            return {
                get globals() { return _npGlobals; },
                get globalUnits() { return _npGlobalUnits; },
                get settings() { return STATE.settings || {}; },
                get constants() { return STATE.constants || []; },
                calcUnits: CALC_UNITS,
                calcUnitsExact: CALC_UNITS_EXACT,
                calcUnitDisplay: CALC_UNIT_DISPLAY,
                evalCalc: evalCalcExpression,
                formatCalcResult: formatCalcResult,
                formatLocaleNumber: formatLocaleNumber,
                inflectDisplayUnit: inflectDisplayUnit,
                currencyTokenMap: _currencyTokenMap,
                currencyDisplay: _currencyDisplay,
                knownConstUnit: _knownConstUnit,
                isDateUnit: _isDateUnit,
                rebuildUnitNamesRe: rebuildUnitNamesRe,
            };
        }
        function _npEngine() {
            var NP = (typeof window !== 'undefined' && window.MATM0_NP_ENGINE) || null;
            if (!NP || !NP.createEngine) throw new Error('MATM0_NP_ENGINE missing');
            if (!_npEngineInst) _npEngineInst = NP.createEngine(_npEngineDeps());
            return _npEngineInst;
        }
        function _npPrepareLine(raw) { return _npEngine().prepareLine(raw); }
        function _npLineActive(ctx) { // [EN] kursor/zaznaczenie w bieżącej linii — prefix wyrównania też wtedy
            if (!ctx) return false;
            var ls = ctx.lineStart, le = ctx.lineEnd;
            if (ctx.caret != null && ctx.caret >= ls && ctx.caret <= le) return true;
            if (ctx.selStart != null && ctx.selEnd != null && ctx.selStart !== ctx.selEnd) {
                if (!(ctx.selEnd <= ls || ctx.selStart >= le)) return true;
            }
            return false;
        }
        function _npPushMirrorSpan(container, text, className, g0, g1, ctx) { // [EN] split selection highlight on mirror
            if (!text) return;
            var selA = ctx && ctx.selStart != null ? ctx.selStart : -1;
            var selB = ctx && ctx.selEnd != null ? ctx.selEnd : -1;
            if (selA === selB || selB <= g0 || selA >= g1) {
                var sp = document.createElement('span');
                if (className) sp.className = className;
                sp.textContent = text;
                container.appendChild(sp);
                return;
            }
            var chunks = [
                { a: g0, b: Math.min(g1, selA), hl: false },
                { a: Math.max(g0, selA), b: Math.min(g1, selB), hl: true },
                { a: Math.max(g0, selB), b: g1, hl: false }
            ];
            chunks.forEach(function(c) {
                if (c.a >= c.b) return;
                var sp = document.createElement('span');
                sp.className = (className || '') + (c.hl ? ' np-sel-hl' : '');
                sp.textContent = text.slice(c.a - g0, c.b - g0);
                container.appendChild(sp);
            });
        }
        function _npFillMirrorFormatted(container, text, ctx, globalOff) { // T6-5/6 — mirror via MATM0_NP_FMT
            if (_NP_FMT && typeof _NP_FMT.fillMirror === 'function') {
                _NP_FMT.fillMirror(container, text, ctx, globalOff, {
                    pushSpan: _npPushMirrorSpan,
                    lineActive: _npLineActive
                });
                return;
            }
            if (globalOff == null) container.replaceChildren();
            if (!text) return;
            var base = globalOff || 0;
            var s = text, i = 0;
            function pushPlain(end) {
                if (end > i) _npPushMirrorSpan(container, s.slice(i, end), '', base + i, base + end, ctx);
                i = end;
            }
            while (i < s.length) {
                var prev = i;
                if (s.startsWith('**', i)) {
                    var eb = s.indexOf('**', i + 2);
                    if (eb > i) {
                        pushPlain(i);
                        var bIn = i + 2;
                        _npPushMirrorSpan(container, s.slice(bIn, eb), 'np-fmt-bold', base + bIn, base + eb, ctx);
                        i = eb + 2;
                        continue;
                    }
                    if (_npLineActive(ctx)) pushPlain(i + 2);
                    else i += 2;
                    continue;
                }
                if (s.startsWith('__', i)) {
                    var eu = s.indexOf('__', i + 2);
                    if (eu > i) {
                        pushPlain(i);
                        var uIn = i + 2;
                        _npPushMirrorSpan(container, s.slice(uIn, eu), 'np-fmt-underline', base + uIn, base + eu, ctx);
                        i = eu + 2;
                        continue;
                    }
                    if (_npLineActive(ctx)) pushPlain(i + 2);
                    else i += 2;
                    continue;
                }
                if (s[i] === '_' && s[i + 1] !== '_') {
                    var ei = s.indexOf('_', i + 1);
                    if (ei > i) {
                        pushPlain(i);
                        var iIn = i + 1;
                        _npPushMirrorSpan(container, s.slice(iIn, ei), 'np-fmt-italic', base + iIn, base + ei, ctx);
                        i = ei + 1;
                        continue;
                    }
                    if (_npLineActive(ctx)) pushPlain(i + 1);
                    else i += 1;
                    continue;
                }
                var next = s.length;
                var p1 = s.indexOf('**', i); if (p1 >= 0 && p1 < next) next = p1;
                var p2 = s.indexOf('__', i); if (p2 >= 0 && p2 < next) next = p2;
                var p3 = s.indexOf('_', i); if (p3 >= 0 && p3 < next) next = p3;
                pushPlain(next);
                if (i === prev) { i++; }
            }
        }
        function _npMirrorCtxForLine(lineIdx, lines) {
            var lineStart = 0, li = 0;
            for (; li < lineIdx && li < lines.length; li++) lineStart += lines[li].length + 1;
            var lineText = lines[lineIdx] != null ? lines[lineIdx] : '';
            var prep = _npPrepareLine(lineText);
            var bodyStart = lineText.indexOf(prep.body);
            if (bodyStart < 0) bodyStart = 0;
            var selStart = npBody && npBody.selectionStart != null ? npBody.selectionStart : 0;
            var selEnd = npBody && npBody.selectionEnd != null ? npBody.selectionEnd : selStart;
            return {
                selStart: selStart,
                selEnd: selEnd,
                caret: selStart,
                lineStart: lineStart,
                lineEnd: lineStart + lineText.length,
                bodyStart: lineStart + bodyStart,
                bodyText: prep.body,
                prefixText: lineText.slice(0, bodyStart),
                align: prep.align
            };
        }
        function _npFillMirrorLine(container, lineText, ctx) {
            container.replaceChildren();
            if (!lineText) { container.appendChild(document.createTextNode('\u00a0')); return; }
            var pfx = ctx.prefixText || '';
            if (pfx && _npLineActive(ctx)) {
                _npPushMirrorSpan(container, pfx, '', ctx.lineStart, ctx.lineStart + pfx.length, ctx); // [EN] prefix wyrównania widoczny przy edycji linii
            }
            if (ctx.bodyText.length) _npFillMirrorFormatted(container, ctx.bodyText, ctx, ctx.bodyStart);
            else container.appendChild(document.createTextNode('\u00a0'));
        }
        function _npRefreshMirrorFmt() { // [EN] tylko mirror — bez eval/gutter (szybkie zaznaczenie)
            if (!npBody || !npMirror || !document.body.classList.contains('notepad-open')) return;
            var lines = npBody.value.split('\n');
            var mirrorLines = npMirror.querySelectorAll('.np-mirror-line');
            lines.forEach(function(line, i) {
                var md = mirrorLines[i];
                if (!md) return;
                var mctx = _npMirrorCtxForLine(i, lines);
                md.className = 'np-mirror-line np-align-' + mctx.align;
                _npFillMirrorLine(md, line, mctx);
                var inf = _npLastChrome && _npLastChrome.infos ? _npLastChrome.infos[i] : null; // podkreślenia zmiennych bez „@”
                if (inf && inf.isHeading && _npLastChrome.lines[i] === line) { md.classList.add('np-sec-heading'); _npDimHashMarks(md); }
                if (inf && inf.bareVars && inf.bareVars.length && _npLastChrome.lines[i] === line) _npMarkBareVars(md, inf.bareVars, (inf.labelPart || '').length);
            });
        }
        var _NP_SUM_WORDS_RE = /\b(razem|suma|total|subtotal|półsuma|podsuma)\b/giu;
        function _npLooksLikeMath(s) { // [EN] heuristic — math attempt vs prose header
            return /[\d+\-×÷*/%=()]/.test(s) || _NP_SUM_WORDS_RE.test(s);
        }
        function _npRebuildGlobals() {
            var gd = _npEngine().rebuildGlobalData(_npNotes);
            _npGlobals = gd.globals;
            _npGlobalUnits = gd.globalUnits;
        }
        function saveGlobals() {
            try { localStorage.setItem(STORAGE_KEYS.notepadGlobals, JSON.stringify(_npGlobals)); } catch (e) {}
        }
        function evalNotepadLines(text) { return _npEngine().evalLines(text); }
        function _npListVars(text) { return _npEngine().listVars(text); }

        var NP_WARN_DELAY_MS = 700, _npTypingAt = 0, _npWarnTimer = 0;
        function _npLineKind(info, lineTrim) {
            if (info.isHeading) return 'header'; // nagłówek sekcji — wygląda jak tekst, ale zeruje „razem”
            if (info.isSection) return 'section';
            if (info.isSubtotal) return 'subtotal';
            if (info.isTotal) return 'total';
            if (info.text) return 'calc';
            if (info.pendingFx) return 'pending';
            if (!lineTrim) return 'empty';
            if (info.exprPart && _npLooksLikeMath(info.exprPart)) return 'warn';
            return 'header';
        }

        // ── Edytor: jedno textarea (zaznaczanie wielu linii) + gutter z wynikami per linia [[project_kalkulator_notepad_planning]]
        function setupNpEditor() {
            if (!npEditor || npBody) return;
            npEditor.replaceChildren();
            var inner = document.createElement('div');
            inner.className = 'np-editor-inner';
            npEditorInner = inner;
            npMirror = document.createElement('div');
            npMirror.className = 'np-mirror';
            npMirror.setAttribute('aria-hidden', 'true');
            npFoldLayer = document.createElement('div');
            npFoldLayer.className = 'np-fold-layer';
            npFoldLayer.setAttribute('aria-hidden', 'true');
            npWrapLayer = document.createElement('div');
            npWrapLayer.className = 'np-wrap-layer';
            npWrapLayer.setAttribute('aria-hidden', 'true');
            npBody = document.createElement('textarea');
            npBody.className = 'np-text'; // [EN] not .np-body — that class is the modal shell in index.html
            npBody.setAttribute('aria-label', 'Notatnik');
            npBody.setAttribute('enterkeyhint', 'enter');
            // Placeholder w kilku liniach = mini-ściąga trybu smart (zwykłe zdania też się liczą).
            npBody.setAttribute('placeholder', 'Pisz zwykłymi zdaniami, np.\nNocleg: 3 * 180 zł\nJedzenie 4 osoby po 60 zł\nZaliczka od Ani 200 zł\nrazem');
            npBody.spellcheck = false;
            npBody.autocapitalize = 'off';
            npBody.autocomplete = 'off';
            npBody.rows = 1;
            npGutter = document.createElement('div');
            npGutter.className = 'np-gutter';
            inner.appendChild(npMirror);
            inner.appendChild(npWrapLayer);
            inner.appendChild(npFoldLayer);
            inner.appendChild(npBody);
            inner.appendChild(npGutter);
            npEditor.appendChild(inner);
            npBody.addEventListener('copy', function(e) {
                if (!npBody || npBody.selectionStart === npBody.selectionEnd) return;
                var slice = npBody.value.slice(npBody.selectionStart, npBody.selectionEnd);
                var plain = (_NP_FMT && typeof _NP_FMT.exportPlainText === 'function')
                    ? _NP_FMT.exportPlainText(slice) : slice;
                if (plain === slice) return;
                e.preventDefault();
                if (e.clipboardData) e.clipboardData.setData('text/plain', plain);
            });
            npBody.addEventListener('input', function() {
                _npTypingAt = Date.now(); // [EN] „?” przy linii dopiero po NP_WARN_DELAY_MS bez pisania
                if (_NP_FMT && typeof _NP_FMT.sanitizeLoadedMarkers === 'function' && npBody) {
                    var raw = npBody.value;
                    var clean = _NP_FMT.sanitizeLoadedMarkers(raw);
                    if (clean !== raw) {
                        var a = npBody.selectionStart, b = npBody.selectionEnd;
                        var visA = _npDisplayPrefix(raw, a).length;
                        var visB = _npDisplayPrefix(raw, b).length;
                        npBody.value = clean;
                        function _npBufAtVis(s, vis) {
                            for (var p = 0; p <= s.length; p++) {
                                if (_npDisplayPrefix(s, p).length >= vis) return p;
                            }
                            return s.length;
                        }
                        try { npBody.setSelectionRange(_npBufAtVis(clean, visA), _npBufAtVis(clean, visB)); } catch (_) {}
                    }
                }
                _npCommit();
                _npUpdateVisualCaret();
                requestAnimationFrame(_npEnsureCaretVisible);
            });
            npBody.addEventListener('select', _npOnFmtSelectionLive);
            npBody.addEventListener('keyup', _npOnFmtSelectionEnd);
            // Skróty jak w Wordzie/Notatkach: ⌘/Ctrl+B, I, U; ⌘/Ctrl+Shift+X = przekreślenie.
            // e.code (fizyczny klawisz) — działa też na polskim układzie i przy włączonym Caps Lock.
            npBody.addEventListener('keydown', function(e) {
                if (!(e.metaKey || e.ctrlKey) || e.altKey) return;
                var act = null;
                if (!e.shiftKey && e.code === 'KeyB') act = 'bold';
                else if (!e.shiftKey && e.code === 'KeyI') act = 'italic';
                else if (!e.shiftKey && e.code === 'KeyU') act = 'underline';
                else if (e.shiftKey && e.code === 'KeyX') act = 'strike';
                if (!act || npBody.selectionStart === npBody.selectionEnd) return;
                e.preventDefault();
                _npRunEditorAction(act);
                _npScheduleSelectionFmtMenu();
            });
            npBody.addEventListener('keydown', function() {
                requestAnimationFrame(function() {
                    _npUpdateVisualCaret();
                    _npRefreshMirrorFmt();
                    _npEnsureCaretVisible();
                });
            });
            npBody.addEventListener('pointerdown', _npOnCaretPointerDown);
            npBody.addEventListener('mousedown', _npOnCaretPointerDown);
            npBody.addEventListener('touchstart', _npOnCaretPointerDown, { passive: true });
            npBody.addEventListener('mouseup', _npOnFmtPointerUp);
            npBody.addEventListener('pointerup', _npOnFmtPointerUp);
            npBody.addEventListener('touchend', _npOnFmtPointerUp);
            document.addEventListener('selectionchange', function() {
                if (document.activeElement === npBody) _npOnFmtSelectionLive();
            });
            ['pointerdown', 'touchstart', 'wheel', 'keydown'].forEach(function(ev) { npEditor.addEventListener(ev, _npCancelScrollTo, { passive: true }); });
            npEditor.addEventListener('scroll', function() { _npSyncEditorScroll(); npHideTip(); _npScheduleSelectionFmtMenu(); _npUpdateVisualCaret(); });
            npBody.addEventListener('focus', function() {
                if (npEditor) npEditor.classList.add('np-editing');
                _npSyncKbBar();
                requestAnimationFrame(function() { try { npBody.scrollIntoView({ block: 'nearest' }); } catch (_) {} _npRefreshMirrorFmt(); _npUpdateVisualCaret(); });
            });
            npBody.addEventListener('blur', function() {
                if (npEditor) npEditor.classList.remove('np-editing');
                _npSyncKbBar();
                _npUpdateVisualCaret();
            });
            npFoldLayer.addEventListener('click', function(e) {
                var row = e.target.closest('[data-np-line]');
                if (row) _npFocusLine(parseInt(row.getAttribute('data-np-line'), 10));
            });
            window.addEventListener('resize', function() {
                if (npBody && document.body.classList.contains('notepad-open')) npRecompute();
            });
            document.addEventListener('visibilitychange', function() { // [EN] powrót z innej apki — odśwież mirror + caret (jednorazowy drift)
                if (document.hidden || !npBody || !document.body.classList.contains('notepad-open')) return;
                requestAnimationFrame(function() { _npRefreshMirrorFmt(); _npUpdateVisualCaret(); });
            });
            _npBindGutterPanelSwipe();
            _npSyncGutterHidden();
            _npEnsureMirrorResizeObserver();
            _npSyncFontSize(true);
            _npBindPanelCtx(npEditor);
            if (npGutter) _npBindPanelCtx(npGutter);
            _npBindSelectionFmtMenu(npBody);
            // [PL] Czcionka-cień NpMarkers (znaczniki formatowania = 0 px, styles.css @font-face).
            // Ładuje się leniwie przy pierwszym znaczniku — dociągamy ją od razu, a po wczytaniu
            // przeliczamy układ, żeby textarea i podgląd od startu miały tę samą geometrię.
            if (document.fonts && typeof document.fonts.load === 'function') {
                document.fonts.load('1em NpMarkers', '').then(function() {
                    if (npBody && document.body.classList.contains('notepad-open')) npRecompute();
                }).catch(function() {});
            }
        }
        function _npSyncGutterHidden() {
            var hidden = !!(STATE.settings && STATE.settings.notepadGutterHidden);
            if (npEditorInner) npEditorInner.classList.toggle('gutter-hidden', hidden);
            if (npEditor) npEditor.classList.toggle('gutter-hidden', hidden);
            _npSetGutterDragOffset(0);
            _npSetGutterDragPreview(false);
        }
        function _npSetGutterDragPreview(on) {
            if (!npEditorInner) return;
            npEditorInner.classList.toggle('gutter-drag-preview', !!on);
        }
        function _npSetGutterDragOffset(px) {
            if (!npGutter) return;
            var v = Math.round(Number(px) || 0);
            // [EN] Bezpośredni transform na .np-gutter (nie dziedziczona zmienna CSS na rodzicu) — 0 przeliczania stylów linii podczas gestu
            npGutter.style.transform = v ? ('translate3d(' + v + 'px,0,0)') : '';
        }
        function _npMeasureGutterWidth() {
            if (!npGutter) return 96;
            var w = Math.ceil(npGutter.getBoundingClientRect().width || npGutter.offsetWidth || 0);
            if (w > 24) return w;
            return 96;
        }
        function _npClampFontSize(v) {
            v = parseFloat(v);
            if (!isFinite(v)) return 1;
            return Math.round(Math.max(0.6, Math.min(1.3, v)) * 20) / 20; // [EN] step 0.05 — 60–130%
        }
        function _npSyncFontSize(skipRecompute) {
            var fs = _npClampFontSize((STATE.settings && STATE.settings.notepadFontSize) || 1);
            STATE.settings.notepadFontSize = fs;
            if (npEditor) npEditor.style.setProperty('--np-font-size', fs + 'rem');
            var mono = !!(STATE.settings && STATE.settings.notepadFontMono);
            if (npEditor) npEditor.classList.toggle('np-mono', mono);
            if (settingNotepadFontFace) settingNotepadFontFace.querySelectorAll('.settings-seg-btn').forEach(function(b) {
                var sel = (b.dataset.val === 'mono') === mono;
                b.classList.toggle('active', sel);
                b.setAttribute('aria-pressed', sel ? 'true' : 'false');
            });
            if (settingNotepadFontSize) settingNotepadFontSize.value = String(fs);
            if (settingNotepadFontVal) settingNotepadFontVal.textContent = Math.round(fs * 100) + '%';
            if (!npBody || !document.body.classList.contains('notepad-open')) return;
            if (!skipRecompute) npRecompute();
            else {
                _npRefreshMirrorFmt();
                requestAnimationFrame(function() {
                    _npUpdateVisualCaret();
                    _npScheduleSelectionFmtMenu();
                });
            }
        }
        function _npLineIndexAt(pos) {
            if (!npBody) return 0;
            var val = npBody.value, line = 0;
            for (var i = 0; i < pos && i < val.length; i++) if (val[i] === '\n') line++;
            return line;
        }
        function _npLineBounds(lineIdx) {
            if (!npBody) return { start: 0, end: 0, text: '' };
            var parts = npBody.value.split('\n');
            var start = 0;
            for (var i = 0; i < lineIdx && i < parts.length; i++) start += parts[i].length + 1;
            var text = parts[lineIdx] != null ? parts[lineIdx] : '';
            return { start: start, end: start + text.length, text: text };
        }
        function _npReplaceRange(start, end, insert) {
            if (!npBody) return;
            var val = npBody.value;
            var next = val.slice(0, start) + insert + val.slice(end);
            if (_NP_FMT && typeof _NP_FMT.sanitizeLoadedMarkers === 'function') next = _NP_FMT.sanitizeLoadedMarkers(next);
            // Przez execCommand, nie „value =”: przypisanie value czyściło historię cofania przeglądarki
            // (⌘Z / Ctrl+Z nie cofało pogrubienia, a do tego przepadało wcześniejsze pisanie).
            var viaCmd = false;
            try {
                if (document.activeElement !== npBody) npBody.focus({ preventScroll: true });
                npBody.setSelectionRange(start, end);
                viaCmd = insert
                    ? document.execCommand('insertText', false, insert)
                    : (start === end || document.execCommand('delete', false));
            } catch (_) { viaCmd = false; }
            if (!viaCmd || npBody.value !== next) npBody.value = next; // brak execCommand / sanitizer coś poprawił
            _npCommit();
        }
        function _npMarkerEnvelope(val, start, end, open, close) {
            if (_NP_FMT && typeof _NP_FMT.markerEnvelope === 'function') {
                return _NP_FMT.markerEnvelope(val, start, end, open, close);
            }
            return { wrapped: false, uStart: start, uEnd: end, inner: val.slice(start, end) };
        }
        var _npSelSnapGuard = false;
        function _npSnapFmtSelection() { // [EN] snap zaznaczenia do treści — markery ** __ ~~ :: _ poza zasięgiem
            if (_npSelSnapGuard || !npBody) return false;
            var start = npBody.selectionStart, end = npBody.selectionEnd;
            if (start == null || end == null || start === end) return false;
            if (!_NP_FMT || typeof _NP_FMT.normalizeSelectionRange !== 'function') return false;
            var norm = _NP_FMT.normalizeSelectionRange(npBody.value, start, end);
            if (!norm.changed || norm.start === start && norm.end === end) return false;
            _npSelSnapGuard = true;
            try { npBody.setSelectionRange(norm.start, norm.end); } catch (_) {}
            _npSelSnapGuard = false;
            return true;
        }
        function _npOnFmtSelectionLive() { // [EN] podgląd zaznaczenia w mirrorze podczas przeciągania
            if (_npSelSnapGuard) return;
            _npRefreshMirrorFmt();
            _npScheduleSelectionFmtMenu();
            _npUpdateVisualCaret();
        }
        function _npOnFmtSelectionEnd() { // [EN] po puszczeniu — snap poza markery, potem mirror + toolbar
            if (_npSelSnapGuard) return;
            _npSnapFmtSelection();
            _npRefreshMirrorFmt();
            _npScheduleSelectionFmtMenu();
            _npUpdateVisualCaret();
        }
        function _npWrapSelection(open, close) { // T6-5 — owijanie zaznaczenia markerami (toggle)
            if (!npBody) return;
            var start = npBody.selectionStart, end = npBody.selectionEnd;
            if (start === end && _npFmtSel) { start = _npFmtSel.start; end = _npFmtSel.end; } // [EN] fallback gdy tap na toolbar zwinął selection
            if (start === end) return;
            try { npBody.setSelectionRange(start, end); } catch (_) {}
            var val = npBody.value, oLen = open.length, cLen = close.length;
            var env = _npMarkerEnvelope(val, start, end, open, close);
            var partial = _NP_FMT && typeof _NP_FMT.partialUnwrap === 'function'
                ? _NP_FMT.partialUnwrap(val, start, end, open, close) : null;
            if (partial) {
                _npReplaceRange(partial.uStart, partial.uEnd, partial.text);
                try { npBody.setSelectionRange(start, end); } catch (_) {}
            } else if (env.wrapped) {
                _npReplaceRange(env.uStart, env.uEnd, env.inner);
                try { npBody.setSelectionRange(env.uStart, env.uStart + env.inner.length); } catch (_) {}
            } else {
                _npReplaceRange(start, end, open + env.inner + close);
                try { npBody.setSelectionRange(start + oLen, start + oLen + env.inner.length); } catch (_) {}
            }
            _npSaveFmtSelection(); // [EN] utrzymaj zakres po wrap — kolejny tap B/I/U działa na tym samym fragmencie
            npBody.focus();
            _npUpdateVisualCaret();
        }
        function _npSetLineAlign(mode) { // T6-4 — prefix bieżącej linii (tap ten sam = wyłącz)
            if (!npBody) return;
            var lineIdx = _npLineIndexAt(npBody.selectionStart);
            var b = _npLineBounds(lineIdx);
            var prep = _NP_FMT && typeof _NP_FMT.parseAlign === 'function'
                ? _NP_FMT.parseAlign(b.text)
                : { align: 'left', body: String(b.text || '') };
            var body = prep.body;
            var newLine = (prep.align === mode) ? body : ((_NP_ALIGN_MAP[mode] || '') + body);
            _npReplaceRange(b.start, b.end, newLine);
            var caret = b.start + newLine.length;
            try { npBody.setSelectionRange(caret, caret); } catch (_) {}
            npBody.focus();
        }
        function _npSelectionHeadingLevel() {
            if (!npBody || !_NP_FMT || typeof _NP_FMT.selectionHeadingLevel !== 'function') return 0;
            var start = npBody.selectionStart, end = npBody.selectionEnd;
            if (start === end && _npFmtSel) { start = _npFmtSel.start; end = _npFmtSel.end; }
            if (start == null || end == null || start === end) return 0;
            return _NP_FMT.selectionHeadingLevel(npBody.value, start, end) || 0;
        }
        function _npApplyHeadingToSelection(level) {
            if (!npBody || !_NP_FMT || typeof _NP_FMT.applyHeadingToRange !== 'function') return;
            var start = npBody.selectionStart, end = npBody.selectionEnd;
            if (start === end && _npFmtSel) { start = _npFmtSel.start; end = _npFmtSel.end; }
            if (start == null || end == null || start === end) return;
            var patched = _NP_FMT.applyHeadingToRange(npBody.value, start, end, level);
            _npReplaceRange(patched.start, patched.end, patched.text);
            try { npBody.setSelectionRange(patched.selStart, patched.selEnd); } catch (_) {}
            npBody.focus();
            _npSaveFmtSelection();
            _npUpdateVisualCaret();
        }
        function _npCycleHeadingSelection(step) {
            var cur = _npSelectionHeadingLevel();
            var next = (cur + (step || 1) + 4) % 4;
            _npApplyHeadingToSelection(next);
            hapticTap(10);
        }
        function _npFontStep(delta) {
            STATE.settings.notepadFontSize = _npClampFontSize((STATE.settings.notepadFontSize || 1) + delta);
            saveSettings();
            _npSyncFontSize();
            hapticTap(10);
        }
        function _npFontResetKb() {
            STATE.settings.notepadFontSize = 1;
            saveSettings();
            _npSyncFontSize();
            hapticTap(12);
        }
        function _npRunEditorAction(act) {
            if (!act) return;
            var wrap = _NP_FMT && _NP_FMT.wrapByAct(act);
            if (wrap) { _npWrapSelection(wrap.open, wrap.close); return; }
            if (act === 'align-left') _npSetLineAlign('left');
            else if (act === 'align-center') _npSetLineAlign('center');
            else if (act === 'align-right') _npSetLineAlign('right');
            else if (act === 'align-justify') _npSetLineAlign('justify');
            else if (act === 'font-down') _npFontStep(-0.05);
            else if (act === 'font-up') _npFontStep(0.05);
            else if (act === 'font-reset') _npFontResetKb();
            else if (act === 'heading-cycle') _npCycleHeadingSelection(1);
            else if (act === 'heading-cycle-back') _npCycleHeadingSelection(-1);
        }
        var npKbBar = null;
        function _npEnsureKbBar() { // T6-KB — pasek nad klawiaturą (tablety)
            if (npKbBar) return;
            npKbBar = document.createElement('div');
            npKbBar.className = 'np-kb-bar';
            npKbBar.setAttribute('role', 'toolbar');
            npKbBar.setAttribute('aria-label', 'Formatowanie notatnika');
            npKbBar.hidden = true;
            var specs = (_NP_FMT && typeof _NP_FMT.kbBarSpecs === 'function' ? _NP_FMT.kbBarSpecs() : (
                (_NP_FMT && typeof _NP_FMT.kbInlineItems === 'function' ? _NP_FMT.kbInlineItems() : [
                    ['bold', 'B', 'Pogrubienie'], ['italic', 'I', 'Kursywa'], ['underline', 'U', 'Podkreślenie']
                ]).concat([
                    ['sep'],
                    ['align-left', '◀', 'Wyrównaj do lewej'], ['align-center', '≡', 'Wyśrodkuj'], ['align-right', '▶', 'Wyrównaj do prawej'], ['align-justify', '⊞', 'Wyjustuj'],
                    ['sep'],
                    ['font-down', 'A−', 'Mniejsza czcionka'], ['font-up', 'A+', 'Większa czcionka'], ['font-reset', '↺', 'Domyślna czcionka']
                ])
            ));
            specs.forEach(function(sp) {
                if (sp[0] === 'sep') {
                    var sep = document.createElement('span');
                    sep.className = 'np-kb-sep';
                    sep.setAttribute('aria-hidden', 'true');
                    npKbBar.appendChild(sep);
                    return;
                }
                var btn = document.createElement('button');
                btn.type = 'button';
                btn.className = 'np-kb-btn';
                btn.setAttribute('data-np-act', sp[0]);
                btn.textContent = sp[1];
                btn.title = sp[2];
                btn.setAttribute('aria-label', sp[2]);
                btn.addEventListener('pointerdown', function(e) { e.preventDefault(); }); // [EN] nie zabieraj fokusu z textarea
                btn.addEventListener('click', function(e) {
                    e.preventDefault();
                    e.stopPropagation();
                    _npRunEditorAction(sp[0]);
                });
                npKbBar.appendChild(btn);
            });
            document.body.appendChild(npKbBar);
        }
        function _npSyncKbBar() {
            _npEnsureKbBar();
            if (!npKbBar || !document.body.classList.contains('notepad-open')) {
                if (npKbBar) npKbBar.hidden = true;
                return;
            }
            var vv = window.visualViewport;
            var wide = vv ? vv.width >= 600 : window.innerWidth >= 600;
            var focused = document.activeElement === npBody;
            var kbOpen = vv && (vv.height * (vv.scale || 1)) < window.innerHeight * 0.75;
            var show = wide && focused && kbOpen;
            npKbBar.hidden = !show;
            if (!show) return;
            var bottom = window.innerHeight - vv.offsetTop - vv.height;
            npKbBar.style.bottom = Math.max(0, bottom) + 'px';
            npKbBar.style.left = vv.offsetLeft + 'px';
            npKbBar.style.width = vv.width + 'px';
        }
        var npCtxMenu = null, _npCtxMenuMode = null, _npSelMenuRaf = null, _npSelMenuSig = '', _npFmtSel = null;
        function _npSaveFmtSelection() { // [EN] cache range — toolbar tap steals textarea focus/selection
            if (!npBody) return;
            var s = npBody.selectionStart, e = npBody.selectionEnd;
            if (s != null && e != null && s !== e) _npFmtSel = { start: s, end: e };
        }
        function _npRestoreFmtSelection() {
            if (!npBody || !_npFmtSel) return false;
            try {
                npBody.focus({ preventScroll: true });
                npBody.setSelectionRange(_npFmtSel.start, _npFmtSel.end);
            } catch (_) {}
            return npBody.selectionStart !== npBody.selectionEnd;
        }
        function _npHideCtxMenu() {
            if (npCtxMenu) npCtxMenu.hidden = true;
            _npCtxMenuMode = null;
            _npSelMenuSig = '';
            _npFmtSel = null;
            if (npCtxMenu) npCtxMenu.classList.remove('is-selection');
        }
        function _npIsCoarsePointer() { // [EN] touch — long-press + double-tap; natywne menu obok naszego
            return !!(window.matchMedia && window.matchMedia('(pointer: coarse)').matches);
        }
        var _npCaretMirror = null, _npVisualCaret = null;
        function _npDisplayPrefix(val, index) { // [EN] bufor → tekst wizualny (bez zamkniętych markerów)
            if (_NP_FMT && typeof _NP_FMT.displayPrefix === 'function') return _NP_FMT.displayPrefix(val, index);
            return String(val || '').substring(0, index == null ? 0 : index);
        }
        function _npLogicalLineAtClientY(ta, clientY) { // [EN] soft-wrap — Y vs getBoundingClientRect mirror (nie taRect+offsetHeight)
            if (npMirror) {
                var rows = npMirror.querySelectorAll('.np-mirror-line');
                if (rows.length) {
                    var best = 0, bestD = Infinity;
                    for (var i = 0; i < rows.length; i++) {
                        var r = rows[i].getBoundingClientRect();
                        if (r.height <= 0 && r.width <= 0) continue;
                        if (clientY >= r.top && clientY <= r.bottom) return i;
                        var cy = (r.top + r.bottom) * 0.5;
                        var d = Math.abs(clientY - cy);
                        if (d < bestD) { bestD = d; best = i; }
                    }
                    return best;
                }
            }
            if (!ta) return 0;
            var taRect = ta.getBoundingClientRect();
            var padT = parseFloat(getComputedStyle(ta).paddingTop) || 0;
            var y = clientY - taRect.top + ta.scrollTop - padT;
            var lh = parseFloat(getComputedStyle(ta).lineHeight) || 20;
            var n = Math.max(1, ta.value.split('\n').length);
            return Math.max(0, Math.min(n - 1, Math.floor(y / lh)));
        }
        function _npBufferIndexFromPoint(ta, clientX, clientY) { // [EN] klik/tap → indeks bufora (wrap + markery toolbar)
            if (!ta) return 0;
            var val = ta.value, len = val.length;
            var lineIdx = _npLogicalLineAtClientY(ta, clientY);
            var bounds = _npLineBounds(lineIdx);
            var lo = bounds.start, hi = bounds.end;
            var best = lo, bestD = Infinity;
            for (var i = lo; i <= hi + 1; i++) {
                var idx = Math.min(i, len);
                var r = _npCaretClientRect(ta, idx);
                if (!r) continue;
                var cy = (r.top + r.bottom) * 0.5;
                var cx = r.left;
                var d = (clientY - cy) * (clientY - cy) + (clientX - cx) * (clientX - cx);
                if (d < bestD) { bestD = d; best = idx; }
            }
            if (_NP_FMT && typeof _NP_FMT.listRegions === 'function' && npMirror) {
                var regs = _NP_FMT.listRegions(val);
                for (var ri = 0; ri < regs.length; ri++) {
                    var rg = regs[ri];
                    if (best <= rg.innerEnd || best > rg.uEnd) continue;
                    var mLine = npMirror.querySelectorAll('.np-mirror-line')[lineIdx];
                    var fmtEl = mLine && mLine.querySelector('.' + rg.fmt.cls);
                    if (!fmtEl) break;
                    var fr = fmtEl.getBoundingClientRect();
                    best = clientX <= fr.right - 2 ? rg.innerEnd : rg.uEnd;
                    break;
                }
            }
            return Math.max(0, Math.min(best, len));
        }
        var _npCaretTap = null;
        function _npOnCaretPointerDown(e) {
            if (e.button != null && e.button !== 0) return;
            var pt = e.touches && e.touches[0] ? e.touches[0] : e;
            _npCaretTap = {
                x: pt.clientX,
                y: pt.clientY,
                pointerType: e.pointerType || (e.touches ? 'touch' : 'mouse')
            };
        }
        function _npCaretTapSlop(tap) { // [EN] telefon: palec zwykle >8px drift; desktop zostaje ciasny
            if (!tap) return 8;
            if (tap.pointerType === 'touch' || _npIsCoarsePointer()) return 28;
            return 8;
        }
        function _npPlaceCaretFromClientPoint(clientX, clientY) {
            if (!npBody) return null;
            var idx = _npBufferIndexFromPoint(npBody, clientX, clientY);
            _npSelSnapGuard = true;
            try { npBody.setSelectionRange(idx, idx); } catch (_) {}
            _npSelSnapGuard = false;
            _npUpdateVisualCaret();
            return idx;
        }
        // Podwójne/potrójne kliknięcie i przytrzymanie palcem ZAZNACZAJĄ słowo natywnie — własne
        // ustawienie kursora po „tapnięciu” zwijało to zaznaczenie (dwuklik nie zaznaczał słowa,
        // menu formatowania się nie pokazywało). Natywne zaznaczenie zostawiamy w spokoju.
        function _npKeepNativeSelection(e) {
            if (e && e.detail >= 2) return true;
            return !!(npBody && npBody.selectionStart !== npBody.selectionEnd);
        }
        function _npOnFmtPointerUp(e) { // [EN] tap — kursor z metryk mirror (H/B/I); textarea kłamie przy innym font-size
            var pt = e.changedTouches && e.changedTouches[0] ? e.changedTouches[0] : e;
            if (_npKeepNativeSelection(e)) { _npCaretTap = null; _npOnFmtSelectionEnd(); return; }
            // [EN] pointerup + mouseup/touchend na tym samym geście — konsumuj down tylko raz
            if (!_npCaretTap) {
                // [EN] Android bywa: touchend bez pointerdown — i tak ustaw z up coords
                if ((e.type === 'touchend' || e.pointerType === 'touch') && npBody) {
                    _npPlaceCaretFromClientPoint(pt.clientX, pt.clientY);
                }
                _npOnFmtSelectionEnd();
                return;
            }
            var dist = Math.hypot(pt.clientX - _npCaretTap.x, pt.clientY - _npCaretTap.y);
            var isTap = dist <= _npCaretTapSlop(_npCaretTap);
            _npCaretTap = null;
            if (isTap) _npPlaceCaretFromClientPoint(pt.clientX, pt.clientY);
            _npOnFmtSelectionEnd();
        }
        function _npNeedsVisualCaret(val, index) {
            // [PL] 2026-10-01: nakładka kursora WYŁĄCZONA — kursor jest zawsze natywny.
            // Dawniej włączała się w KAŻDEJ linii po jakimkolwiek znaczniku formatowania w notatce
            // (displayPrefix ≠ index), bo textarea i podgląd miały różną geometrię (większe H1,
            // znaczniki PUA o pełnej szerokości). Na iOS z klawiaturą jej position:fixed lądowała
            // o visualViewport.offsetTop obok ([[reference_ios_visual_viewport_fixed]]) — kursor
            // „wisiał" dwie linie wyżej, choć edycja trafiała gdzie indziej.
            // Teraz geometria jest identyczna (czcionka NpMarkers = znaczniki 0 px, nagłówki bez
            // zmiany rozmiaru), więc natywny kursor stoi dokładnie tam, gdzie widać tekst.
            // Strażnik: test/e2e/notepad-geometry.spec.js.
            return false;
        }
        function _npEnsureVisualCaret() {
            if (_npVisualCaret) return _npVisualCaret;
            _npVisualCaret = document.createElement('span');
            _npVisualCaret.className = 'np-visual-caret';
            _npVisualCaret.setAttribute('aria-hidden', 'true');
            _npVisualCaret.hidden = true;
            (npEditorInner || document.body).appendChild(_npVisualCaret);
            return _npVisualCaret;
        }
        function _npUpdateVisualCaret() { // [EN] natywny kursor w plain tekście; overlay tylko przy ukrytych markerach
            var caret = _npEnsureVisualCaret();
            if (!npBody || document.activeElement !== npBody || !document.body.classList.contains('notepad-open')) {
                caret.hidden = true;
                if (npBody) npBody.classList.remove('np-visual-caret-on');
                return;
            }
            var a = npBody.selectionStart, b = npBody.selectionEnd;
            if (a == null || b == null || a !== b) {
                caret.hidden = true;
                npBody.classList.remove('np-visual-caret-on');
                return;
            }
            var val = npBody.value || '';
            var needVisual = _npNeedsVisualCaret(val, a);
            npBody.classList.toggle('np-visual-caret-on', needVisual);
            if (!needVisual) { caret.hidden = true; return; }
            var r = _npCaretClientRect(npBody, a);
            if (!r) { caret.hidden = true; return; }
            caret.hidden = false;
            caret.style.left = r.left + 'px';
            caret.style.top = r.top + 'px';
            caret.style.height = Math.max(14, r.bottom - r.top) + 'px';
        }
        function _npEnsureCaretMirror() { // [EN] off-screen clone for textarea caret/selection coords
            if (_npCaretMirror) return _npCaretMirror;
            _npCaretMirror = document.createElement('div');
            _npCaretMirror.setAttribute('aria-hidden', 'true');
            _npCaretMirror.style.cssText = 'position:absolute;left:-9999px;top:0;visibility:hidden;white-space:pre-wrap;word-wrap:break-word;overflow:hidden;';
            document.body.appendChild(_npCaretMirror);
            return _npCaretMirror;
        }
        function _npSyncCaretMirrorStyle(ta, div) {
            var cs = getComputedStyle(ta);
            ['fontFamily', 'fontSize', 'fontWeight', 'fontStyle', 'letterSpacing', 'textTransform',
                'fontKerning', 'fontVariantLigatures', 'fontFeatureSettings', 'fontVariantNumeric', // v1.04.50 krój proporcjonalny
                'wordSpacing', 'textIndent', 'boxSizing', 'borderLeftWidth', 'borderRightWidth',
                'borderTopWidth', 'borderBottomWidth', 'paddingLeft', 'paddingRight', 'paddingTop',
                'paddingBottom', 'lineHeight', 'whiteSpace', 'overflowWrap', 'wordBreak'].forEach(function(p) { div.style[p] = cs[p]; });
            div.style.width = ta.clientWidth + 'px';
        }
        function _npCaretRectFromMirror(ta, index) { // [EN] pozycja kursora z mirror — H1/H2/H3 mają inną szerokość niż plain
            if (!ta || !npMirror || !document.body.classList.contains('notepad-open')) return null;
            var lineIdx = _npLineIndexAt(index);
            var mLine = npMirror.querySelectorAll('.np-mirror-line')[lineIdx];
            if (!mLine) return null;
            var val = String(ta.value || '');
            var bounds = _npLineBounds(lineIdx);
            var visLine = _npDisplayPrefix(val, index).length - _npDisplayPrefix(val, bounds.start).length;
            var acc = 0, targetNode = null, targetOff = 0;
            var walker = document.createTreeWalker(mLine, NodeFilter.SHOW_TEXT);
            var node;
            while ((node = walker.nextNode())) {
                var len = (node.textContent || '').length;
                if (acc + len >= visLine) { targetNode = node; targetOff = visLine - acc; break; }
                acc += len;
            }
            try {
                var range = document.createRange();
                if (targetNode) range.setStart(targetNode, Math.max(0, Math.min(targetOff, targetNode.length)));
                else { range.selectNodeContents(mLine); range.collapse(false); }
                range.collapse(true);
                /** @type {{ left: number, top: number, right: number, bottom: number, height: number, width: number }} */
                var r = range.getBoundingClientRect();
                if ((!r.height && !r.width) || (r.top === 0 && r.bottom === 0 && r.left === 0 && r.right === 0)) {
                    var rects = range.getClientRects();
                    if (rects && rects.length) r = rects[0];
                }
                // [EN] collapsed range w H bywa 0×0 — weź prawą krawędź poprzedniego glyfu
                if ((!r.height && !r.width) && targetNode && targetOff > 0) {
                    range.setStart(targetNode, targetOff - 1);
                    range.setEnd(targetNode, targetOff);
                    var br = range.getBoundingClientRect();
                    if (br.height || br.width) {
                        r = { left: br.right, top: br.top, right: br.right, bottom: br.bottom, height: br.height, width: 0 };
                    }
                }
                if (!r.height && !r.width) return null;
                return { left: r.left, top: r.top, right: r.right, bottom: r.bottom };
            } catch (_) { return null; }
        }
        function _npLineHasFmtMetrics(val, index) { // [EN] H/B/I/U… — mirror ≠ textarea metrics
            if (!_NP_FMT || typeof _NP_FMT.listRegions !== 'function') return false;
            var b = _npLineBounds(_npLineIndexAt(index));
            return _NP_FMT.listRegions(String(val || '').slice(b.start, b.end)).length > 0;
        }
        function _npCaretRectFmtProbe(ta, index) { // [EN] probe z computed style glyfu w mirrorze (H+B/I nested)
            if (!ta || !npMirror) return null;
            var lineIdx = _npLineIndexAt(index);
            var mLine = npMirror.querySelectorAll('.np-mirror-line')[lineIdx];
            if (!mLine) return null;
            var val = String(ta.value || '');
            var bounds = _npLineBounds(lineIdx);
            var vis = _npDisplayPrefix(val, index).length - _npDisplayPrefix(val, bounds.start).length;
            var walker = document.createTreeWalker(mLine, NodeFilter.SHOW_TEXT);
            var acc = 0, targetNode = null, targetOff = 0, node;
            while ((node = walker.nextNode())) {
                var len = (node.textContent || '').length;
                if (acc + len >= vis) { targetNode = node; targetOff = vis - acc; break; }
                acc += len;
            }
            var host = (targetNode && targetNode.parentElement) || mLine.querySelector('.np-h1, .np-h2, .np-h3, .np-fmt-bold, .np-fmt-italic') || mLine;
            var cs = getComputedStyle(host);
            var div = _npEnsureCaretMirror();
            ['fontFamily', 'fontSize', 'fontWeight', 'fontStyle', 'letterSpacing', 'textTransform', 'fontKerning', 'fontVariantLigatures', 'fontFeatureSettings', 'fontVariantNumeric',
                'wordSpacing', 'textIndent', 'lineHeight', 'whiteSpace', 'overflowWrap', 'wordBreak'].forEach(function (p) {
                div.style[p] = cs[p];
            });
            var taCs = getComputedStyle(ta);
            div.style.boxSizing = taCs.boxSizing;
            div.style.paddingLeft = taCs.paddingLeft;
            div.style.paddingRight = taCs.paddingRight;
            div.style.paddingTop = taCs.paddingTop;
            div.style.paddingBottom = taCs.paddingBottom;
            div.style.width = ta.clientWidth + 'px';
            var lineVis = _npDisplayPrefix(val, bounds.end).length - _npDisplayPrefix(val, bounds.start).length;
            var full = _npDisplayPrefix(val, bounds.end).slice(_npDisplayPrefix(val, bounds.start).length);
            div.replaceChildren();
            div.appendChild(document.createTextNode(full.slice(0, Math.max(0, vis))));
            var span = document.createElement('span');
            span.textContent = '\u200b';
            div.appendChild(span);
            if (vis < lineVis) div.appendChild(document.createTextNode(full.slice(vis)));
            var taRect = ta.getBoundingClientRect();
            return {
                left: taRect.left + span.offsetLeft - ta.scrollLeft,
                top: taRect.top + span.offsetTop - ta.scrollTop,
                right: taRect.left + span.offsetLeft + span.offsetWidth - ta.scrollLeft,
                bottom: taRect.top + span.offsetTop + span.offsetHeight - ta.scrollTop
            };
        }
        function _npCaretClientRect(ta, index) {
            if (!ta) return null;
            var mirrorR = _npCaretRectFromMirror(ta, index);
            if (mirrorR) return mirrorR;
            var val = String(ta.value || '');
            if (_npLineHasFmtMetrics(val, index)) {
                var hp = _npCaretRectFmtProbe(ta, index);
                if (hp) return hp;
            }
            var div = _npEnsureCaretMirror();
            _npSyncCaretMirrorStyle(ta, div);
            var i = Math.max(0, Math.min(index == null ? 0 : index, val.length));
            div.replaceChildren();
            div.appendChild(document.createTextNode(_npDisplayPrefix(val, i)));
            var span = document.createElement('span');
            span.textContent = '\u200b';
            div.appendChild(span);
            var taRect = ta.getBoundingClientRect();
            return {
                left: taRect.left + span.offsetLeft - ta.scrollLeft,
                top: taRect.top + span.offsetTop - ta.scrollTop,
                right: taRect.left + span.offsetLeft + span.offsetWidth - ta.scrollLeft,
                bottom: taRect.top + span.offsetTop + span.offsetHeight - ta.scrollTop
            };
        }
        function _npSelectionClientRect(ta) {
            if (!ta || ta.selectionStart == null || ta.selectionEnd == null) return null;
            var a = Math.min(ta.selectionStart, ta.selectionEnd);
            var b = Math.max(ta.selectionStart, ta.selectionEnd);
            if (a === b) return null;
            var r0 = _npCaretClientRect(ta, a);
            var r1 = _npCaretClientRect(ta, b);
            if (!r0 || !r1) return null;
            return {
                left: Math.min(r0.left, r1.left),
                top: Math.min(r0.top, r1.top),
                right: Math.max(r0.right, r1.right),
                bottom: Math.max(r0.bottom, r1.bottom)
            };
        }
        function _npCtxPointForSelection() { // [EN] Signal-style — above selection, fallback below/side; nie zasłania uchwytów
            var rect = _npSelectionClientRect(npBody);
            if (!rect) return { x: 8, y: 8 };
            var menuW = (npCtxMenu && !npCtxMenu.hidden) ? npCtxMenu.offsetWidth : 220;
            var menuH = (npCtxMenu && !npCtxMenu.hidden) ? npCtxMenu.offsetHeight : 44;
            var vw = window.innerWidth, vh = window.innerHeight, pad = 8, gap = 10;
            var topLimit = _npMenuTopLimit();
            var cx = (rect.left + rect.right) / 2;
            var x = Math.min(Math.max(pad, cx - menuW / 2), vw - menuW - pad);
            var yAbove = rect.top - menuH - gap;
            var yBelow = rect.bottom + gap;
            if (_npIsCoarsePointer()) {
                // Dotyk: systemowe menu (Kopiuj/Wklej) iOS i Androida wyskakuje NAD zaznaczeniem —
                // nasz pasek idzie POD, z zapasem na uchwyty zaznaczenia (wcześniej oba nachodziły).
                var vvH = window.visualViewport ? window.visualViewport.height : vh;
                var yBelowTouch = rect.bottom + 30;
                if (yBelowTouch + menuH <= vvH - pad) return { x: x, y: yBelowTouch };
            }
            if (yAbove >= topLimit) return { x: x, y: yAbove };
            if (yBelow + menuH <= vh - pad) return { x: x, y: yBelow };
            if (_npIsCoarsePointer()) { // [EN] obok zaznaczenia — nie koliduje z natywnym callout Kopiuj/Wytnij
                var ySide = Math.min(Math.max(topLimit, rect.top), vh - menuH - pad);
                var xRight = rect.right + gap;
                if (xRight + menuW <= vw - pad) return { x: xRight, y: ySide };
                var xLeft = rect.left - menuW - gap;
                if (xLeft >= pad) return { x: xLeft, y: ySide };
            }
            return { x: x, y: Math.min(Math.max(topLimit, yBelow), vh - menuH - pad) };
        }
        // [EN] Pasek przy zaznaczeniu nie wchodzi na nagłówek notatki (tytuł, przyciski) — „nad zaznaczeniem”
        // liczone od dolnej krawędzi .np-head, nie od góry okna (zaznacz wszystko → pasek przykrywał tytuł).
        function _npMenuTopLimit() {
            var head = /** @type {HTMLElement | null} */ (document.querySelector('.np-head'));
            var hb = head && head.offsetParent ? head.getBoundingClientRect().bottom : 0;
            return Math.max(8, hb + 4);
        }
        function _npCtxPointForPanel(fallbackX, fallbackY) {
            if (_npIsCoarsePointer()) return { x: fallbackX, y: fallbackY + 12 };
            return { x: fallbackX, y: fallbackY - 48 };
        }
        function _npBindLongPress(el, onHold, opts) {
            if (!el || el._npLongPressBound) return;
            el._npLongPressBound = true;
            opts = opts || {};
            var holdMs = opts.holdMs != null ? opts.holdMs : 520;
            var movePx = opts.movePx != null ? opts.movePx : 10;
            var timer = null, sx = 0, sy = 0;
            function clearT() { if (timer) clearTimeout(timer); timer = null; }
            el.addEventListener('pointerdown', function(e) {
                if (e.pointerType === 'mouse' && e.button !== 0) return;
                if (typeof opts.allow === 'function' && !opts.allow(e)) return;
                clearT();
                sx = e.clientX; sy = e.clientY;
                timer = setTimeout(function() {
                    timer = null;
                    if (typeof opts.validate === 'function' && !opts.validate()) return;
                    hapticTap(18);
                    onHold(sx, sy);
                }, holdMs);
            });
            el.addEventListener('pointermove', function(e) {
                if (!timer) return;
                if (Math.abs(e.clientX - sx) > movePx || Math.abs(e.clientY - sy) > movePx) clearT();
            });
            ['pointerup', 'pointercancel', 'pointerleave'].forEach(function(ev) {
                el.addEventListener(ev, clearT);
            });
        }
        function _npBindDoubleTap(el, onTap, opts) {
            if (!el || el._npDblTapBound) return;
            el._npDblTapBound = true;
            opts = opts || {};
            var windowMs = opts.windowMs != null ? opts.windowMs : 380;
            var movePx = opts.movePx != null ? opts.movePx : 20;
            var lastTap = 0, lastX = 0, lastY = 0, lastKey = '';
            var downX = 0, downY = 0;
            function tapKey() {
                if (opts.selectionKey && npBody) return String(npBody.selectionStart) + ':' + String(npBody.selectionEnd);
                return '';
            }
            el.addEventListener('pointerdown', function(e) {
                if (e.pointerType === 'mouse' && e.button !== 0) return;
                downX = e.clientX; downY = e.clientY;
            });
            el.addEventListener('pointerup', function(e) {
                if (!_npIsCoarsePointer()) return;
                if (e.pointerType === 'mouse' && e.button !== 0) return;
                if (Math.abs(e.clientX - downX) > movePx || Math.abs(e.clientY - downY) > movePx) return;
                if (typeof opts.allow === 'function' && !opts.allow(e)) return;
                var now = Date.now();
                var key = tapKey();
                if (now - lastTap < windowMs && key === lastKey) {
                    lastTap = 0; lastKey = '';
                    hapticTap(18);
                    onTap(e);
                    return;
                }
                lastTap = now;
                lastX = e.clientX; lastY = e.clientY;
                lastKey = key;
            });
        }
        function _npSelMenuSignature(acts) {
            return (acts || []).map(function(a) {
                return a[0] === 'heading-slot' ? (a[0] + ':' + a[1]) : a[0];
            }).join('|');
        }
        function _npAppendHeadingSlotBtn() { // [EN] slot H — drag pionowy; wheel wyłączony (TODO przyszłość)
            var SLOT_ITEM = 16;
            var SLOT_WIN = 44;
            var SLOT_PEEK = (SLOT_WIN - SLOT_ITEM) * 0.5;
            var SNAP_FRAC = 0.38;
            var DRAG_SENS = 0.62; // [EN] <1 = wolniej — więcej precyzji przy T/H1/H2/H3
            var btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'np-ctx-btn np-ctx-heading-slot';
            btn.setAttribute('role', 'menuitem');
            btn.setAttribute('data-np-act', 'heading-slot');
            var win = document.createElement('span');
            win.className = 'np-heading-slot-window';
            var reel = document.createElement('span');
            reel.className = 'np-heading-slot-reel';
            ['T', 'H1', 'H2', 'H3'].forEach(function(lbl) {
                var it = document.createElement('span');
                it.className = 'np-heading-slot-item';
                it.textContent = lbl;
                reel.appendChild(it);
            });
            win.appendChild(reel);
            btn.appendChild(win);
            var st = { level: _npSelectionHeadingLevel(), dragPx: 0, active: false, moved: false, pid: null, lastY: 0 };
            function clampLv(lv) { return Math.max(0, Math.min(3, lv)); }
            function paint(anim) {
                var rawLv = st.level - (st.dragPx / SLOT_ITEM);
                var lv = clampLv(rawLv);
                var snap = Math.round(lv);
                reel.style.transition = (anim && !_isReducedMotion()) ? 'transform 180ms var(--ease-out)' : 'none';
                reel.style.transform = 'translateY(' + (-lv * SLOT_ITEM + SLOT_PEEK) + 'px)';
                reel.querySelectorAll('.np-heading-slot-item').forEach(function(it, idx) {
                    it.classList.toggle('is-active', idx === snap);
                    it.classList.toggle('is-near', Math.abs(idx - snap) === 1);
                });
            }
            function labelFor(lv) {
                return (_NP_FMT && typeof _NP_FMT.headingLevelLabel === 'function')
                    ? _NP_FMT.headingLevelLabel(lv) : (lv ? 'H' + lv : 'T');
            }
            function syncMeta() {
                var lbl = labelFor(st.level);
                btn.title = 'Nagłówek: ' + lbl + ' — przesuń w pionie';
                btn.setAttribute('aria-label', btn.title);
            }
            function commitLevel(lv) {
                var next = clampLv(lv | 0); // [EN] bez modulo — T/H1/H2/H3 to skończona lista
                var prev = st.level;
                st.level = next;
                st.dragPx = 0;
                paint(true);
                syncMeta();
                if (next === prev) return;
                if (_npCtxMenuMode === 'selection' && npBody && npBody.selectionStart === npBody.selectionEnd) _npRestoreFmtSelection();
                _npApplyHeadingToSelection(st.level);
                if (_npCtxMenuMode === 'selection') {
                    _npSaveFmtSelection();
                    _npScheduleSelectionFmtMenu();
                }
            }
            function snapFromDrag() {
                var rawLv = st.level - st.dragPx / SLOT_ITEM;
                var target = clampLv(Math.round(rawLv));
                if (target === st.level && Math.abs(st.dragPx) < SLOT_ITEM * SNAP_FRAC) {
                    st.dragPx = 0;
                    paint(true);
                    return;
                }
                commitLevel(target);
            }
            paint(false);
            syncMeta();
            btn.addEventListener('pointerdown', function(e) {
                if (e.button != null && e.button !== 0) return;
                st.active = true;
                st.moved = false;
                st.dragPx = 0;
                st.lastY = e.clientY;
                st.pid = e.pointerId;
                try { btn.setPointerCapture(e.pointerId); } catch (_) {}
                e.preventDefault();
            });
            btn.addEventListener('pointermove', function(e) {
                if (!st.active || st.pid !== e.pointerId) return;
                var dy = e.clientY - st.lastY;
                st.lastY = e.clientY;
                if (Math.abs(dy) > 1) st.moved = true;
                st.dragPx += dy * DRAG_SENS;
                paint(false);
                e.preventDefault();
            });
            function endPointer(e) {
                if (!st.active || (e && st.pid !== e.pointerId)) return;
                st.active = false;
                if (st.moved) snapFromDrag();
                st.pid = null;
                if (e) { try { btn.releasePointerCapture(e.pointerId); } catch (_) {} }
            }
            btn.addEventListener('pointerup', endPointer);
            btn.addEventListener('pointercancel', endPointer);
            btn.addEventListener('lostpointercapture', function() { st.active = false; });
            // TODO: wheel/trackpad reel — wyłączone tymczasowo (Mac trackpad irytuje); drag palcem/myszą OK
            btn.addEventListener('wheel', function(e) { e.preventDefault(); e.stopPropagation(); }, { passive: false });
            npCtxMenu.appendChild(btn);
        }
        function _npPositionCtxMenu(x, y) {
            if (!npCtxMenu || npCtxMenu.hidden) return;
            npCtxMenu.style.left = '0';
            npCtxMenu.style.top = '0';
            var rect = npCtxMenu.getBoundingClientRect();
            var vw = window.innerWidth, vh = window.innerHeight;
            var left = Math.min(Math.max(8, x), vw - rect.width - 8);
            var top = Math.min(Math.max(_npCtxMenuMode === 'selection' ? _npMenuTopLimit() : 8, y), vh - rect.height - 8);
            var ox = Math.max(8, Math.min(rect.width - 8, Math.round(x - left)));
            var oy = Math.max(8, Math.min(rect.height - 8, Math.round(y - top)));
            npCtxMenu.style.setProperty('--pop-origin', ox + 'px ' + oy + 'px');
            npCtxMenu.style.left = left + 'px';
            npCtxMenu.style.top = top + 'px';
        }
        function _npEnsureCtxMenu() { // T6-CTX — panel: long-press/PPM; zaznaczenie: Signal-style toolbar
            if (npCtxMenu) return;
            npCtxMenu = document.createElement('div');
            npCtxMenu.className = 'np-ctx-menu';
            npCtxMenu.hidden = true;
            npCtxMenu.setAttribute('role', 'menu');
            document.body.appendChild(npCtxMenu);
            document.addEventListener('pointerdown', function(e) {
                if (!npCtxMenu || npCtxMenu.hidden) return;
                if (npCtxMenu.contains(e.target)) return;
                if (_npCtxMenuMode === 'selection' && _npHasTextSelection() && document.activeElement === npBody) return; // [EN] trzymaj przy aktywnym zaznaczeniu
                _npHideCtxMenu();
            });
            document.addEventListener('keydown', function(e) {
                if (e.key === 'Escape' && _npCtxMenuMode === 'panel') _npHideCtxMenu();
            });
        }
        function _npShowCtxMenu(x, y, acts, opts) {
            _npEnsureCtxMenu();
            if (!npCtxMenu || !acts.length) return;
            opts = opts || {};
            var sig = _npSelMenuSignature(acts);
            var rebuild = sig !== _npSelMenuSig || npCtxMenu.hidden;
            if (rebuild) {
                npCtxMenu.replaceChildren();
                acts.forEach(function(sp) {
                    if (sp[0] === 'heading-slot') { _npAppendHeadingSlotBtn(); return; }
                    var btn = document.createElement('button');
                    btn.type = 'button';
                    btn.className = 'np-ctx-btn';
                    btn.setAttribute('role', 'menuitem');
                    btn.setAttribute('data-np-act', sp[0]);
                    btn.textContent = sp[1];
                    btn.title = sp[2] || sp[1];
                    btn.addEventListener('pointerdown', function(e) {
                        e.preventDefault(); // [EN] tap na toolbar nie może zabrać focusu ani zwinąć zaznaczenia w textarea
                    });
                    btn.addEventListener('mousedown', function(e) { e.preventDefault(); });
                    btn.addEventListener('click', function(e) {
                        e.preventDefault();
                        e.stopPropagation();
                        if (_npCtxMenuMode === 'selection' && npBody.selectionStart === npBody.selectionEnd) _npRestoreFmtSelection(); // [EN] nie nadpisuj świeżego zaznaczenia użytkownika
                        _npRunEditorAction(sp[0]);
                        if (_npCtxMenuMode === 'selection') {
                            _npSaveFmtSelection();
                            _npScheduleSelectionFmtMenu();
                        } else _npHideCtxMenu();
                    });
                    npCtxMenu.appendChild(btn);
                });
                _npSelMenuSig = sig;
            }
            _npCtxMenuMode = opts.mode || 'panel';
            npCtxMenu.classList.toggle('is-selection', _npCtxMenuMode === 'selection');
            if (_npCtxMenuMode === 'selection') _npSyncCtxActiveStates();
            npCtxMenu.hidden = false;
            _npPositionCtxMenu(x, y);
        }
        // Przycisk formatu pokazuje, że format JUŻ obejmuje zaznaczenie (B podświetlone = pogrubione;
        // kliknięcie zdejmie). Wcześniej przyciski wyglądały zawsze tak samo.
        function _npSyncCtxActiveStates() {
            if (!npCtxMenu || !npBody || !_NP_FMT || typeof _NP_FMT.wrapByAct !== 'function') return;
            var st = npBody.selectionStart, en = npBody.selectionEnd;
            if (st === en && _npFmtSel) { st = _npFmtSel.start; en = _npFmtSel.end; }
            npCtxMenu.querySelectorAll('.np-ctx-btn[data-np-act]').forEach(function(btn) {
                var w = _NP_FMT.wrapByAct(btn.getAttribute('data-np-act'));
                if (!w) return;
                var on = st !== en && !!_npMarkerEnvelope(npBody.value, st, en, w.open, w.close).wrapped;
                btn.classList.toggle('is-on', on);
                btn.setAttribute('aria-pressed', on ? 'true' : 'false');
            });
        }
        function _npScheduleSelectionFmtMenu() {
            if (_npSelMenuRaf) cancelAnimationFrame(_npSelMenuRaf);
            _npSelMenuRaf = requestAnimationFrame(function() {
                _npSelMenuRaf = null;
                _npSyncSelectionFmtMenu();
            });
        }
        function _npSyncSelectionFmtMenu() { // [EN] Signal-style — pokaż/ukryj/przesuń przy zaznaczeniu
            if (!npBody || document.activeElement !== npBody) {
                if (_npCtxMenuMode === 'selection') _npHideCtxMenu();
                return;
            }
            if (!_npHasTextSelection()) {
                if (_npCtxMenuMode === 'selection') _npHideCtxMenu();
                return;
            }
            _npSaveFmtSelection();
            var pt = _npCtxPointForSelection();
            _npShowCtxMenu(pt.x, pt.y, _npCtxActsForSelection(), { mode: 'selection' });
        }
        function _npCtxActsForPanel() {
            if (_NP_FMT && typeof _NP_FMT.panelMenuItems === 'function') return _NP_FMT.panelMenuItems();
            return [
                ['align-left', '◀', 'Lewo'], ['align-center', '≡', 'Środek'], ['align-right', '▶', 'Prawo'], ['align-justify', '⊞', 'Justuj'],
                ['font-down', 'A−', ''], ['font-up', 'A+', ''], ['font-reset', '↺', 'Reset czcionki']
            ];
        }
        function _npSelectionIsSingleLine() { // [EN] same line index for caret/selection ends — Faza B align in fmt menu
            if (!npBody) return false;
            var start = npBody.selectionStart, end = npBody.selectionEnd;
            if (start == null || end == null) return false;
            return _npLineIndexAt(start) === _npLineIndexAt(end);
        }
        function _npCtxActsForSelection() { // T6-CTX — formatowanie zaznaczenia (rejestr MATM0_NP_FMT)
            if (_NP_FMT && typeof _NP_FMT.selectionMenuItems === 'function') {
                return _NP_FMT.selectionMenuItems({
                    singleLine: _npSelectionIsSingleLine(),
                    headingLevel: _npSelectionHeadingLevel()
                });
            }
            return [
                ['bold', 'B', 'Pogrubienie'], ['italic', 'I', 'Kursywa'], ['underline', 'U', 'Podkreślenie']
            ];
        }
        function _npHasTextSelection() {
            if (!npBody) return false;
            var start = npBody.selectionStart, end = npBody.selectionEnd;
            return start != null && end != null && start !== end;
        }
        function _npBindSelectionFmtMenu(el) { // [EN] Signal-style — toolbar przy zaznaczeniu, bez blokady natywnego menu
            if (!el || el._npSelFmtBound) return;
            el._npSelFmtBound = true;
            el.addEventListener('blur', function(e) {
                if (_npCtxMenuMode !== 'selection') return;
                var rt = e.relatedTarget;
                if (rt && npCtxMenu && npCtxMenu.contains(rt)) return; // [EN] focus na przycisku toolbara ≠ koniec zaznaczenia
                _npHideCtxMenu();
            });
            el.addEventListener('scroll', _npScheduleSelectionFmtMenu);
        }
        function _npBindPanelCtx(el) { // T6-CTX — long-press + double-tap (mobile) / long-press + PPM (desktop)
            if (!el || el._npPanelCtxBound) return;
            el._npPanelCtxBound = true;
            function isTextTarget(node) {
                return !!(node && node.closest && node.closest('.np-text, textarea.np-text'));
            }
            function panelAllowed(e) {
                if (isTextTarget(e.target)) return false;
                if (e.target.closest('.np-res') || e.target.closest('.np-kb-bar')) return false;
                return true;
            }
            function showPanelMenu(fx, fy) {
                var pt = _npCtxPointForPanel(fx, fy);
                _npShowCtxMenu(pt.x, pt.y, _npCtxActsForPanel(), { mode: 'panel' });
            }
            _npBindDoubleTap(el, function(e) {
                if (!panelAllowed(e)) return;
                showPanelMenu(e.clientX, e.clientY);
            }, { allow: panelAllowed });
            _npBindLongPress(el, showPanelMenu, {
                holdMs: 500,
                allow: panelAllowed
            });
            el.addEventListener('contextmenu', function(e) {
                if (_npIsCoarsePointer()) return;
                if (isTextTarget(e.target) || e.target.closest('.np-res')) return;
                e.preventDefault();
                var pt = _npCtxPointForPanel(e.clientX, e.clientY);
                _npShowCtxMenu(pt.x, pt.y, _npCtxActsForPanel(), { mode: 'panel' });
            });
        }
        var _npGutterPanelSwipeBound = false;
        function _npBindGutterPanelSwipe() {
            if (!npGutter || !npEditor || _npGutterPanelSwipeBound) return;
            _npGutterPanelSwipeBound = true;
            var _NP_GUTTER_HIDE = 44;
            var _NP_GUTTER_EDGE = (window.matchMedia && window.matchMedia('(pointer: coarse)').matches) ? 34 : 28;
            var gStartX = 0, gStartY = 0, gDrag = false, gDecided = false, gHoriz = false;
            npGutter.addEventListener('pointerdown', function(e) {
                if (STATE.settings.notepadGutterHidden) return;
                gStartX = e.clientX; gStartY = e.clientY;
                gDrag = true; gDecided = false; gHoriz = false;
            });
            npGutter.addEventListener('pointermove', function(e) {
                if (!gDrag || STATE.settings.notepadGutterHidden) return;
                var dx = e.clientX - gStartX, dy = e.clientY - gStartY;
                if (!gDecided) {
                    if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return;
                    gDecided = true;
                    gHoriz = Math.abs(dx) > Math.abs(dy);
                    if (!gHoriz || dx < 0) { gDrag = false; return; } // [EN] only right swipe hides panel
                }
                if (!gHoriz) return;
                _npSetGutterDragOffset(Math.max(0, dx));
                if (dx >= _NP_GUTTER_HIDE) {
                    gDrag = false;
                    STATE.settings.notepadGutterHidden = true;
                    saveSettings();
                    _npSyncGutterHidden();
                    hapticTap(20);
                }
            });
            ['pointerup', 'pointercancel', 'pointerleave'].forEach(function(ev) {
                npGutter.addEventListener(ev, function() {
                    gDrag = false;
                    _npSetGutterDragOffset(0);
                });
            });
            var sStartX = 0, sDrag = false, sDecided = false, sHoriz = false;
            var sWidth = 96;
            npEditor.addEventListener('pointerdown', function(e) {
                if (!STATE.settings.notepadGutterHidden) return;
                if (e.target.closest('.np-res')) return;
                var rect = npEditor.getBoundingClientRect();
                if (e.clientX < rect.right - _NP_GUTTER_EDGE) return;
                sStartX = e.clientX;
                sWidth = _npMeasureGutterWidth();
                if (npEditorInner) npEditorInner.style.setProperty('--np-gutter-preview-width', sWidth + 'px');
                _npSetGutterDragPreview(true);
                _npSetGutterDragOffset(sWidth);
                sDrag = true; sDecided = false; sHoriz = false;
            });
            npEditor.addEventListener('pointermove', function(e) {
                if (!sDrag || !STATE.settings.notepadGutterHidden) return;
                var dx = e.clientX - sStartX;
                if (!sDecided) {
                    if (Math.abs(dx) < 8) return;
                    sDecided = true;
                    sHoriz = true;
                    if (dx > 0) { sDrag = false; return; } // [EN] only left swipe reveals panel
                }
                if (!sHoriz) return;
                _npSetGutterDragOffset(Math.max(0, sWidth + dx));
                if (dx <= -_NP_GUTTER_HIDE) {
                    sDrag = false;
                    STATE.settings.notepadGutterHidden = false;
                    saveSettings();
                    _npSyncGutterHidden();
                    hapticTap(15);
                }
            });
            ['pointerup', 'pointercancel'].forEach(function(ev) {
                npEditor.addEventListener(ev, function() {
                    sDrag = false;
                    _npSetGutterDragPreview(false);
                    _npSetGutterDragOffset(0);
                });
            });
        }
        function _npSerialize() {
            return npBody ? npBody.value : '';
        }
        function _npFocusLine(idx) {
            if (!npBody || !isFinite(idx)) return;
            var parts = npBody.value.split('\n');
            var pos = 0;
            for (var i = 0; i < idx && i < parts.length; i++) pos += parts[i].length + 1;
            npBody.focus();
            try { npBody.setSelectionRange(pos, pos); } catch (e) {}
        }
        // [PL] Linia z kursorem zawsze widoczna w edytorze. textarea ma auto-wysokość wewnątrz
        // przewijanego .np-editor, więc iOS NIE przewija za kursorem sam — po wysunięciu klawiatury
        // (nakładka kurczy się do visualViewport) edytowana linia lądowała pod klawiaturą.
        function _npEnsureCaretVisible() {
            if (!npEditor || !npBody || document.activeElement !== npBody || _npScrollTo) return; // najpierw pozycja, na którą notatka czeka
            var a = npBody.selectionStart, b = npBody.selectionEnd;
            if (a == null || b == null || a !== b) return;
            var r = _npCaretRectFromMirror(npBody, a);
            if (!r) return;
            var er = npEditor.getBoundingClientRect();
            var pad = 8;
            if (r.bottom > er.bottom - pad) npEditor.scrollTop += Math.ceil(r.bottom - (er.bottom - pad));
            else if (r.top < er.top + pad) npEditor.scrollTop -= Math.ceil((er.top + pad) - r.top);
        }
        /** Pozycja otwieranej notatki. Czeka, aż wiersze staną (od 120 linii liczy je worker, ok. 1 s): wcześniej przeglądarka przycięłaby ją do 0.
         * Gaśnie po nałożeniu, gdy układ się uspokoi albo gdy użytkownik sam ruszy edytor. caret: przenieś kreskę do widocznego miejsca.
         * y null: użytkownik przewinął sam, zostało tylko przenieść kreskę.
         * @type {{ id: string, y: number | null, caret: boolean, ready: boolean } | null} */
        var _npScrollTo = null;
        /** @param {Event} [e] */
        function _npCancelScrollTo(e) {
            if (e && e.type === 'wheel' && _npScrollTo && _npScrollTo.caret) _npScrollTo.y = null;
            else _npScrollTo = null;
        }
        /** @param {boolean} [last] układ stoi: dalej się nie przewinie (np. węższy ekran niż przed restartem), zostaje najbliższe miejsce */
        function _npApplyScrollTo(last) {
            var p = _npScrollTo;
            if (!p || !p.ready || p.id !== _npCurrentId || !npEditor || !npBody) return;
            var y = p.y == null ? npEditor.scrollTop : p.y;
            _npResetEditorScroll(y);
            if (!last && Math.abs(npEditor.scrollTop - y) > 1) return;
            _npScrollTo = null;
            if (!p.caret) return;
            // Po restarcie kreska stoi na końcu notatki i pierwszy klawisz przewinąłby tam widok.
            var top = npEditor.getBoundingClientRect().top + 8, line = _npLineBounds(_npLogicalLineAtClientY(npBody, top + _npLineHeightPx()));
            var pos = line.start, hi = line.end; // długi akapit zaczyna się nad widokiem: pierwszy znak w pełni widocznego wiersza (połowienie, bo każdy pomiar kosztuje)
            while (pos < hi) {
                var mid = (pos + hi) >> 1, r = _npCaretClientRect(npBody, mid);
                if (r && r.top < top) pos = mid + 1; else hi = mid;
            }
            try { npBody.setSelectionRange(pos, pos); } catch (e) {}
            _npResetEditorScroll(y);
        }
        function _npSyncEditorScroll() {
            if (!npEditor) return;
            var st = npEditor.scrollTop;
            if (npMirror) npMirror.scrollTop = st;
            if (npWrapLayer) npWrapLayer.scrollTop = st;
            if (npFoldLayer) npFoldLayer.scrollTop = st;
            if (npGutter) npGutter.scrollTop = st;
        }
        function _npEditorTextWidth() { // [EN] szerokość kolumny tekstu — mirror > textarea > inner−gutter
            if (npMirror && npMirror.clientWidth > 0) return npMirror.clientWidth;
            if (npBody && npBody.clientWidth > 0) return npBody.clientWidth;
            if (npEditorInner) {
                var innerW = npEditorInner.clientWidth || 0;
                var gutterW = (STATE.settings && STATE.settings.notepadGutterHidden) ? 0 : _npMeasureGutterWidth();
                return Math.max(0, innerW - gutterW);
            }
            return 0;
        }
        function _npResetEditorScroll(pixels) {
            if (!npEditor) return;
            npEditor.scrollTop = Math.max(0, Number(pixels) || 0);
            _npSyncEditorScroll();
        }
        function _npScheduleEditorRelayout() { // [EN] po zmianie notatki / mobile reflow — ponów pomiar wrap
            if (!npBody || !document.body.classList.contains('notepad-open')) return;
            var snap = npBody.value;
            requestAnimationFrame(function() {
                if (!npBody || npBody.value !== snap) return;
                npRecompute();
                requestAnimationFrame(function() {
                    if (!npBody || npBody.value !== snap) return;
                    npRecompute();
                });
            });
        }
        // [EN] Toczenie chipów: pamięć tekstu per linia, ważna tylko dla tej samej notatki i liczby linii
        // (dopisana linia przesuwa wyniki — nie toczymy cudzej liczby). Kolumna układa się kilka razy pod rząd;
        // ułożenie w trakcie toczenia toczy znowu od tej samej starej liczby, zamiast uciąć animację.
        var _npChipMemo = { note: null, count: -1, map: {} };
        var _npLastLayoutSig = '';
        function _npChipFlow(chip, key, shown) {
            var map = _npChipMemo.map, prev = map[key], now = Date.now();
            var rollMs = _nfMs(npGutter);
            var changed = !!prev && prev.text !== shown;
            var from = changed ? prev.text : (prev && now < prev.until ? prev.from : null);
            map[key] = from == null ? { text: shown, from: null, until: 0 }
                : { text: shown, from: from, until: changed ? now + rollMs : prev.until };
            chip.dataset.npKey = key;
            if (from == null) return;
            chip.textContent = from;
            chip.setAttribute('data-nf', '');
            numberFlow(chip, shown, _appendResultMarkup);
            chip.dataset.nfRoll = '1'; // [EN] po wstawieniu do kolumny: płynna szerokość (flowWidth)
            // [EN] kolejne ułożenie w trakcie toczenia: animacja idzie DALEJ (ujemne opóźnienie), nie od nowa —
            //      restart pokazywał starą liczbę jeszcze raz (nagranie Mateusza 2026-11-30: miganie 120 000 ↔ 10 000)
            var left = map[key].until - now;
            if (!changed && left < rollMs) {
                chip.style.setProperty('--nf-delay', -(rollMs - left) + 'ms');
                chip.dataset.nfLeft = String(Math.max(0, left));
            }
        }
        function _npFxRateNote(info) {
            if (!info || !info.exprPart || !_fxReady() || !_PARSER || !_PARSER.currencyCodesInInput) return '';
            var rates = (STATE.fx && STATE.fx.rates) || {};
            var codes = _PARSER.currencyCodesInInput(info.exprPart, { fxRates: rates });
            if (!codes || !codes.length) return '';
            var dstCode = (STATE.settings && STATE.settings.defaultCurrency) || 'PLN';
            if (info.unit) {
                var uMap = _currencyTokenMap();
                var uKey = String(info.unit).trim().toLowerCase();
                if (uMap[uKey]) dstCode = uMap[uKey];
                else if (rates[String(info.unit).trim().toUpperCase()]) dstCode = String(info.unit).trim().toUpperCase();
            }
            var srcCode = null;
            for (var i = 0; i < codes.length; i++) {
                if (codes[i] !== dstCode && rates[codes[i]] > 0) { srcCode = codes[i]; break; }
            }
            if (!srcCode || !(rates[dstCode] > 0)) return '';
            var rate = rates[srcCode] / rates[dstCode];
            var dstDisp = _currencyDisplay(dstCode);
            var meta = formatFxMeta();
            return 'Kurs: 1 ' + srcCode + ' = ' + formatLocaleNumber(rate, 4) + ' ' + dstDisp + (meta ? ' (' + meta + ')' : '');
        }
        function _npApplyResChipMeta(res, info, kind) {
            var shown = String(info.text).replace(/\s*\((poniedziałek|wtorek|środa|czwartek|piątek|sobota|niedziela)\)/, '');
            if (shown !== String(info.text)) res.dataset.eqFull = '1';
            else delete res.dataset.eqFull;
            // [EN] 1000! ucięte krawędzią dymka wyglądało jak zwykła liczba „402 387 260 077 093”; pełna stoi w podpowiedzi („= …”)
            var sci = window.MATM0_NUMERIC.bigToSci(shown.replace(/^≈\s*/, ''), 31);
            if (sci) shown = '≈ ' + sci.text;
            if (info.negated) shown = '− ' + shown; // zaliczka / rabat / zwrot — odejmowane od sumy
            res.classList.toggle('np-res-minus', !!info.negated);
            res.classList.toggle('np-res-smart', !!info.smart);
            res.classList.toggle('np-res-grand', !!info.isGrand);
            res.classList.toggle('np-res-partial', !!(info.sumSkipped && info.sumSkipped.length));
            if (kind === 'total' || kind === 'subtotal') res.setAttribute('data-nf-w', '');
            else res.removeAttribute('data-nf-w');
            res.dataset.eq = info.resolved || info.exprPart || '';
            if (String(info.text).length > 14 || res.dataset.eqFull) res.dataset.eq = (res.dataset.eq ? res.dataset.eq + '/|' : '') + '= ' + info.text;
            var fxNote = _npFxRateNote(info);
            if (fxNote) res.dataset.eq = (res.dataset.eq ? res.dataset.eq + '/|' : '') + fxNote;
            if (info.negated) res.dataset.eq = (res.dataset.eq ? res.dataset.eq + '/|' : '') + 'Odejmuje się od sumy (zaliczka / rabat / zwrot). Chcesz dodać? Napisz „+” przed kwotą.';
            if (info.isGrand) res.dataset.eq = (res.dataset.eq ? res.dataset.eq + '/|' : '') + 'Suma całej notatki (wszystkie sekcje)';
            if (info.sumSkipped && info.sumSkipped.length) {
                var n = info.sumSkipped.length;
                var word = n === 1 ? 'linię' : (n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 12 || n % 100 > 14) ? 'linie' : 'linii');
                res.dataset.eq = (res.dataset.eq ? res.dataset.eq + '/|' : '') +
                    'Uwaga: pominięto ' + n + ' ' + word + ' bez wyniku (nr ' + info.sumSkipped.join(', ') + ')';
            }
            if (info.sumExcluded && info.sumExcluded.length) res.dataset.eq = (res.dataset.eq ? res.dataset.eq + '/|' : '') + _npExcludedNote(info.sumExcluded);
            res.setAttribute('aria-label', 'Wynik ' + info.text + (res.dataset.eq ? ', z: ' + res.dataset.eq.replace(/\/\|/g, '. ') : ''));
            return shown;
        }
        // [EN] gołe liczby przy kwotach (osoby: 6) nie wchodzą do sumy — mówimy to wprost (audyt #64, notepad-engine _npSumParts)
        function _npExcludedNote(nos) {
            return 'Bez linii nr ' + nos.join(', ') + ' — to nie kwota (liczba bez jednostki albo w innej jednostce)';
        }
        function _npApplySectionChipMeta(res, sec) {
            var eq = 'Suma sekcji „' + sec.name + '”: ' + sec.count + ' ' + _npPlural(sec.count, 'pozycja', 'pozycje', 'pozycji');
            res.classList.toggle('np-res-partial', !!(sec.skipped && sec.skipped.length));
            if (sec.skipped && sec.skipped.length) {
                eq += '/|Uwaga: pominięto ' + sec.skipped.length + ' ' + _npPlural(sec.skipped.length, 'linię', 'linie', 'linii') + ' bez wyniku (nr ' + sec.skipped.join(', ') + ')';
            }
            if (sec.excluded && sec.excluded.length) eq += '/|' + _npExcludedNote(sec.excluded);
            res.dataset.eq = eq;
            res.setAttribute('aria-label', eq.replace(/\/\|/g, '. ') + ' — ' + sec.text);
        }
        function _npChipOut(chip) { // [EN] wynik znikający z linii gaśnie zamiast zniknąć w jednej klatce
            if (_isReducedMotion() || typeof chip.animate !== 'function') { chip.remove(); return; }
            chip.classList.add('np-res--out');
            var a = chip.animate([{ opacity: 1 }, { opacity: 0, transform: 'scale(0.96)' }], { duration: 120, easing: _NF_EASE, fill: 'forwards' });
            a.onfinish = a.oncancel = function () { chip.remove(); };
        }
        function _npMakeResChip(info, kind, key) {
            var res = document.createElement('button');
            res.type = 'button';
            res.className = 'np-res';
            res.tabIndex = -1;
            res.setAttribute('data-hint', '');
            res.setAttribute('data-hint-from', 'data-eq');
            res.setAttribute('data-hint-anchor', 'element');
            res.setAttribute('data-hint-touch', 'on');
            res.setAttribute('data-hint-tap', '');
            res.setAttribute('data-hint-fade', '');
            res.setAttribute('data-hint-class', 'np-eq');
            if (kind === 'warn') {
                res.textContent = '?';
                res.classList.add('np-res-warn');
                res.dataset.eq = info && info.noResultHint
                    ? 'Zmienną zapisz z dwukropkiem:/|„' + info.noResultHint + '”'
                    : 'Nie umiem policzyć tej linii./|Spróbuj zapisu „Nazwa: 2 * 95 zł”./|Pełna lista: ⋯ → Instrukcja notatnika';
                res.setAttribute('aria-label', 'Linia bez wyniku — ' + res.dataset.eq.replace(/\/\|/g, ' '));
            } else if (kind === 'pending') {
                res.textContent = '…';
                res.classList.add('np-res-warn');
                res.dataset.eq = 'Pobieram kursy walut…';
            } else if (kind === 'calc' || kind === 'total' || kind === 'subtotal') {
                var shown = _npApplyResChipMeta(res, info, kind);
                if (key != null) res.dataset.npKey = key;
                numberFlow(res, shown, _appendResultMarkup);
            }
            if (kind === 'warn' || kind === 'pending') { if (key != null) delete _npChipMemo.map[key]; }
            return res;
        }
        function _npMakeSectionChip(sec, key) { // suma sekcji w pasku nagłówka (B3) — bez pisania „razem”
            var res = document.createElement('button');
            res.type = 'button';
            res.className = 'np-res np-res-section';
            res.tabIndex = -1;
            ['data-hint', 'data-hint-tap', 'data-hint-fade'].forEach(function(a) { res.setAttribute(a, ''); });
            res.setAttribute('data-hint-from', 'data-eq');
            res.setAttribute('data-hint-anchor', 'element');
            res.setAttribute('data-hint-touch', 'on');
            res.setAttribute('data-hint-class', 'np-eq');
            res.setAttribute('data-nf-w', '');
            if (key != null) res.dataset.npKey = key;
            _npApplySectionChipMeta(res, sec);
            numberFlow(res, sec.text, _appendResultMarkup);
            return res;
        }
        function _npLineHeightPx() {
            if (!npMirror) return 32;
            var cs = getComputedStyle(npMirror);
            var lh = parseFloat(cs.lineHeight);
            if (!isFinite(lh) || lh <= 0) lh = (parseFloat(cs.fontSize) || 16) * 2;
            return lh;
        }
        var _npWrapProbe = null;
        function _npEnsureWrapProbe() { // [EN] pomiar zawijania — pełny tekst linii, nie mirror (markery PU)
            if (_npWrapProbe) return _npWrapProbe;
            _npWrapProbe = document.createElement('div');
            _npWrapProbe.className = 'np-wrap-probe';
            _npWrapProbe.setAttribute('aria-hidden', 'true');
            _npWrapProbe.style.cssText = 'position:absolute;left:-99999px;top:0;visibility:hidden;pointer-events:none;';
            if (npEditor) npEditor.appendChild(_npWrapProbe);
            return _npWrapProbe;
        }
        function _npSyncWrapProbeStyles(probe) {
            if (!npMirror || !npBody || !probe) return;
            var mcs = getComputedStyle(npMirror);
            var ml = npMirror.querySelector('.np-mirror-line');
            var mlcs = ml ? getComputedStyle(ml) : mcs;
            probe.style.fontFamily = mcs.fontFamily;
            probe.style.fontSize = mcs.fontSize;
            probe.style.lineHeight = mlcs.lineHeight || mcs.lineHeight;
            probe.style.letterSpacing = mcs.letterSpacing;
            probe.style.fontKerning = mcs.fontKerning; probe.style.fontVariantLigatures = mcs.fontVariantLigatures; probe.style.fontFeatureSettings = mcs.fontFeatureSettings;
            probe.style.width = (_npEditorTextWidth() || npBody.clientWidth) + 'px';
            probe.style.padding = '0'; // [EN] mirror-line nie ma paddingu — padding textarea zawyżał każdą linię
            probe.style.margin = '0';
            probe.style.boxSizing = 'border-box';
            probe.style.minHeight = mlcs.minHeight || 'calc(2 * var(--np-font-size))';
            probe.style.whiteSpace = mlcs.whiteSpace || 'pre-wrap';
            probe.style.overflowWrap = mlcs.overflowWrap || 'anywhere';
            probe.style.wordBreak = mlcs.wordBreak || 'normal';
        }
        var _npLastChrome = { lines: [''], infos: [] };
        // [EN] Stan układania chrome notatnika. _npLayoutPending liczy zaplanowane, jeszcze
        // niewykonane dopasowania (podwójny rAF po renderze + settle 50/150/300 ms + retry
        // pomiarowy + reakcja ResizeObservera). Zero = layout stoi. Testy e2e czekają na ten
        // warunek zamiast na sztywny timeout; NP_LAYOUT_RETRY_BUDGET jest twardym limitem
        // dopasowań, żeby niezbieżny pomiar nie kręcił rAF-a w nieskończoność.
        var _npLayoutSeq = 0;
        var _npLayoutPending = 0;
        var NP_LAYOUT_RETRY_BUDGET = 8;
        var _npMirrorRO = null;
        var _npMirrorLayoutRaf = 0;
        function _npMirrorBlockH(el) { // [EN] wysokość bloku mirror po reflow — źródło prawdy dla gutter/wrap-bar
            if (!el) return 0;
            void el.offsetHeight;
            return Math.max(Math.ceil(el.getBoundingClientRect().height || 0), el.offsetHeight || 0, el.scrollHeight || 0);
        }
        function _npEnsureMirrorResizeObserver() {
            if (_npMirrorRO || !npMirror || typeof ResizeObserver !== 'function') return;
            _npMirrorRO = new ResizeObserver(function(entries) {
                if (!npBody || !document.body.classList.contains('notepad-open')) return;
                var needs = false;
                for (var i = 0; i < entries.length; i++) {
                    if (entries[i].target.classList && entries[i].target.classList.contains('np-mirror-line')) { needs = true; break; }
                }
                if (!needs && entries.length === 1 && entries[0].target === npMirror) needs = true;
                if (!needs) return;
                if (_npMirrorLayoutRaf) { cancelAnimationFrame(_npMirrorLayoutRaf); _npMirrorLayoutRaf = 0; _npLayoutPending--; }
                _npLayoutPending++;
                _npMirrorLayoutRaf = requestAnimationFrame(function() {
                    _npMirrorLayoutRaf = 0;
                    try {
                        var snap = _npLastChrome;
                        if (!snap.lines || !snap.lines.length) return;
                        _npLayoutLineChrome(snap.lines, snap.infos);
                    } finally { _npLayoutPending--; }
                });
            });
            _npMirrorRO.observe(npMirror);
            if (npBody) _npMirrorRO.observe(npBody);
        }
        function _npObserveMirrorLines() { // [EN] RO per linia — parent mirror czasem nie łapie wzrostu dziecka
            if (!_npMirrorRO || !npMirror) return;
            npMirror.querySelectorAll('.np-mirror-line').forEach(function(line) {
                try { _npMirrorRO.observe(line); } catch (e) {}
            });
        }
        function _npScheduleLayoutSettle() { // [EN] mobile — mirror wrap kończy się po pierwszym layout pass
            var snap = { lines: _npLastChrome.lines.slice(), infos: _npLastChrome.infos };
            [50, 150, 300].forEach(function(ms) {
                _npLayoutPending++;
                setTimeout(function() {
                    try {
                        if (!npBody || !document.body.classList.contains('notepad-open')) return;
                        if (npBody.value.split('\n').length !== snap.lines.length) return;
                        _npLayoutLineChrome(snap.lines, snap.infos);
                    } finally { _npLayoutPending--; }
                    if (!_npLayoutPending) _npApplyScrollTo(true);
                }, ms);
            });
        }
        function _npPrimeEditorHeight() { // [EN] textarea przed pomiarem caret — inaczej wrap liczy złą wysokość
            if (!npBody || !npMirror) return;
            npBody.style.height = 'auto';
            npBody.style.height = Math.max(npMirror.scrollHeight, 48) + 'px';
        }
        function _npMeasureTaLineBlock(lineIdx) { // [EN] źródło prawdy: caret start/end linii logicznej w textarea
            var lineH = _npLineHeightPx();
            if (!npBody) return { h: lineH, wrapped: false };
            var bounds = _npLineBounds(lineIdx);
            var r0 = _npCaretClientRect(npBody, bounds.start);
            var r1 = _npCaretClientRect(npBody, bounds.end > bounds.start ? bounds.end : bounds.start);
            if (!r0 || !r1) return { h: lineH, wrapped: false };
            var h = Math.max(lineH, Math.ceil(r1.bottom - r0.top));
            return { h: h, wrapped: h > lineH * 1.35 };
        }
        function _npMeasureLineBlock(lineText) {
            var lineH = _npLineHeightPx();
            if (!npBody) return { h: lineH, wrapped: false };
            var probe = _npEnsureWrapProbe();
            _npSyncWrapProbeStyles(probe);
            var displayText = lineText;
            if (_NP_FMT && typeof _NP_FMT.stripMarkers === 'function') displayText = _NP_FMT.stripMarkers(lineText); // [EN] jak mirror — bez markerów PU
            probe.textContent = displayText.length ? displayText : '\u00a0';
            var h = Math.max(probe.offsetHeight || 0, probe.scrollHeight || 0) || lineH;
            return { h: h, wrapped: h > lineH * 1.35 };
        }
        // [EN] Soft-wrap only — Enter = new logical line without a wrap bar.
        function _npIsSoftWrapped(el, lineH) {
            return _npMirrorBlockH(el) > lineH * 1.35;
        }
        function _npLayoutLineChrome(lines, infos, retriesLeft) { // [EN] gutter + wrap-bar; wysokość z probe + mirror (batch przed chrome)
            if (!npBody || !npMirror || !npGutter || !npFoldLayer || !npWrapLayer) return;
            _npPrimeEditorHeight();
            var folded = !!(STATE.settings && STATE.settings.notepadFold);
            var lineH = _npLineHeightPx();
            var mirrorLines = npMirror.querySelectorAll('.np-mirror-line');
            if (!lines.length) lines = [''];
            if (!mirrorLines.length) return; // [EN] RO/settle między replaceChildren a append — nie czyść guttera
            void npMirror.offsetHeight; // [EN] wymuś wrap reflow — inaczej linia 0 mierzyła 1 wiersz w pętli
            var blockHs = [];
            for (var bi = 0; bi < mirrorLines.length; bi++) {
                var bText = lines[bi] != null ? lines[bi] : '';
                var probeH = _npMeasureLineBlock(bText).h;
                var mirrorH0 = _npMirrorBlockH(mirrorLines[bi]);
                blockHs[bi] = Math.max(lineH, probeH, mirrorH0, _npMeasureTaLineBlock(bi).h);
            }
            var canReuseGutter = _npChipMemo.note === _npCurrentId && _npChipMemo.count === mirrorLines.length && npGutter.childElementCount === mirrorLines.length;
            if (!canReuseGutter) {
                _npChipMemo = { note: _npCurrentId, count: mirrorLines.length, map: {} };
                _npLastLayoutSig = '';
            }
            // B3: sekcje jako bloki — nagłówek = pasek z sumą sekcji, linie sekcji = szyna z lewej
            var eng = _npEngine();
            var secs = eng && eng.sectionTotals ? eng.sectionTotals(infos) : {};
            // [EN] Jeśli po rAF/settle (50/150/300 ms) wysokości linii i wyniki się nie zmieniły, nie ruszaj guttera.
            var sigParts = [_npCurrentId || '', folded ? '1' : '0', blockHs.join(','), Date.now() - _npTypingAt < NP_WARN_DELAY_MS ? 'hold' : '']; // [EN] koniec wstrzymania „?” = inny podpis
            for (var si = 0; si < mirrorLines.length; si++) {
                var infS = infos[si] || {};
                var ltS = String((infS.raw != null ? infS.raw : lines[si]) || '').trim();
                var secS = secs[si];
                sigParts.push(_npLineKind(infS, ltS) + ':' + (infS.text || '') + ':' + (infS.negated ? '1' : '0') + ':' + (infS.isSumLine ? '1' : '0') + ':' + (infS.sumSkipped ? infS.sumSkipped.length : 0) + ':' + (secS ? secS.text : '') + ':' + (folded ? ltS : ''));
            }
            var layoutSig = sigParts.join('|');
            if (_npLastLayoutSig === layoutSig && npGutter.childElementCount === mirrorLines.length) {
                npBody.style.height = 'auto';
                npBody.style.height = Math.max(npMirror.scrollHeight, 48) + 'px';
                _npSyncEditorScroll();
                _npApplyScrollTo();
                _npLayoutSeq++;
                return;
            }
            _npLastLayoutSig = layoutSig;
            npWrapLayer.replaceChildren();
            if (!canReuseGutter) npGutter.replaceChildren();
            npFoldLayer.replaceChildren();
            var inSec = [];
            Object.keys(secs).forEach(function(k) {
                for (var li = secs[k].head + 1; li <= secs[k].last; li++) inSec[li] = true;
            });
            mirrorLines.forEach(function(md, i) {
                var lineText = lines[i] != null ? lines[i] : '';
                var h = blockHs[i] || Math.max(lineH, _npMeasureLineBlock(lineText).h, _npMirrorBlockH(md));
                var wrapped = h > lineH * 1.35;
                md.classList.toggle('np-wrapped', wrapped);
                var wrapSlot = document.createElement('div');
                wrapSlot.className = 'np-wrap-line' + (wrapped ? ' np-wrapped' : '');
                wrapSlot.style.height = h + 'px';
                wrapSlot.style.minHeight = h + 'px';
                if (wrapped) {
                    var bar = document.createElement('span');
                    bar.className = 'np-wrap-bar';
                    bar.setAttribute('aria-hidden', 'true');
                    wrapSlot.appendChild(bar);
                }
                npWrapLayer.appendChild(wrapSlot);
                var info = infos[i] || {};
                var lineTrim = String((info.raw != null ? info.raw : lines[i]) || '').trim();
                var kind = _npLineKind(info, lineTrim);
                // kreska nad „razem” przez całą szerokość (tekst + wynik) — jak podsumowanie na rachunku
                var sumCls = !info.isSumLine ? '' : (info.isGrand ? ' np-k-grand' : ' np-k-sum'); // „na osobę: razem / 4” to zwykły wynik
                var sec = secs[i];
                var wrapSumCls = sumCls + (sec ? ' np-k-head' : '');
                var gutterSumCls = sumCls + (sec && sec.text ? ' np-k-head' : '');
                if (wrapSumCls) wrapSlot.className += wrapSumCls;
                if (inSec[i]) wrapSlot.className += ' np-in-sec';
                var gWrap = canReuseGutter ? npGutter.children[i] : document.createElement('div');
                gWrap.className = 'np-gutter-wrap' + (wrapped ? ' np-wrapped' : '') + gutterSumCls;
                gWrap.style.height = h + 'px';
                gWrap.style.minHeight = h + 'px';
                var gRow = canReuseGutter ? gWrap.firstElementChild : document.createElement('div');
                var existingChip = canReuseGutter ? gRow.querySelector('.np-res:not(.np-res--out)') : null;
                // [EN] „?” nie mruga przy każdej literze: przy pisaniu poprzedni wynik zostaje przygaszony (albo pusto), „?” po chwili bez pisania
                var sinceType = Date.now() - _npTypingAt;
                var holdWarn = kind === 'warn' && sinceType < NP_WARN_DELAY_MS && !(existingChip && existingChip.classList.contains('np-res-warn'));
                if (holdWarn) {
                    clearTimeout(_npWarnTimer);
                    _npWarnTimer = setTimeout(function () {
                        var s = _npLastChrome;
                        if (npBody && s.lines && s.lines.length && document.body.classList.contains('notepad-open')) _npLayoutLineChrome(s.lines, s.infos);
                    }, NP_WARN_DELAY_MS - sinceType + 20);
                }
                gRow.className = 'np-gutter-row np-' + kind + (kind === 'calc' || kind === 'total' || kind === 'subtotal' ? ' np-has' : '') + (kind === 'warn' && !holdWarn ? ' np-warn' : '') + (info.isSumLine ? ' np-pure-sum' : '');
                var isNumKind = kind === 'calc' || kind === 'total' || kind === 'subtotal';
                var hasChip = isNumKind || kind === 'warn' || kind === 'pending';
                if (existingChip) existingChip.classList.toggle('is-stale', holdWarn);
                // [EN] nowy wynik w linii wchodzi; przy przebudowie całego marginesu (nowa linia) bez animacji — te same chipy w tym samym miejscu
                var chipIn = function (el) { if (canReuseGutter) el.classList.add('np-res--in'); return el; };
                if (holdWarn) {
                    // [EN] zostaje, co było (przygaszone przez is-stale)
                } else if (hasChip) {
                    if (isNumKind && existingChip && existingChip.dataset.npKey === String(i) && !existingChip.classList.contains('np-res-warn') && !existingChip.classList.contains('np-res-section')) {
                        // [EN] Aktualizacja istniejącego chipu w miejscu — żywy <number-flow> toczy się bez przebudowy DOM
                        var shownUpd = _npApplyResChipMeta(existingChip, info, kind);
                        numberFlow(existingChip, shownUpd, _appendResultMarkup);
                    } else {
                        gRow.replaceChildren(chipIn(_npMakeResChip(info, kind, String(i))));
                    }
                } else if (sec && sec.text) {
                    if (existingChip && existingChip.dataset.npKey === 's' + i && existingChip.classList.contains('np-res-section')) {
                        _npApplySectionChipMeta(existingChip, sec);
                        numberFlow(existingChip, sec.text, _appendResultMarkup);
                    } else {
                        gRow.replaceChildren(chipIn(_npMakeSectionChip(sec, 's' + i)));
                    }
                } else if (canReuseGutter && existingChip) {
                    _npChipOut(existingChip);
                }
                if (!canReuseGutter) {
                    gWrap.appendChild(gRow);
                    npGutter.appendChild(gWrap);
                }
                if (folded) {
                    var fRow = document.createElement('button');
                    fRow.type = 'button';
                    fRow.className = 'np-fold-row np-align-' + (info.align || 'left');
                    fRow.setAttribute('data-np-line', String(i));
                    fRow.style.height = h + 'px';
                    fRow.style.minHeight = h + 'px';
                    var labelTxt = (info.labelPart && info.labelPart.replace(/:\s*$/, '').trim())
                        || (info.smartLabel && String(info.smartLabel).trim())
                        || '';
                    if (!labelTxt && (info.smart || kind === 'calc')) {
                        var smartLead = lineTrim.match(/^([\p{L}][\p{L}\s.'-]*?)\s+\d/u);
                        if (smartLead) {
                            var leadCand = smartLead[1].trim();
                            if (!/^(?:sin|cos|tan|tg|ctg|cot|ln|log|exp|sqrt|cbrt|abs|pit|brutto|netto|vat|ile|od|do|czas|razem|suma|łącznie|lacznie|oblicz|policz|rozwiąż|rozwiaz|pochodna|całka|calka|uprość|uprosc|granica|lim|nwd|nww|gcd|lcm|z|za|dla)$/i.test(leadCand)) {
                                labelTxt = leadCand;
                            }
                        }
                    }
                    if (kind === 'section') {
                        labelTxt = '— — —';
                        fRow.classList.add('np-fold-section');
                    } else if (info.isHeading) {
                        labelTxt = info.sectionName || lineTrim.replace(/^#{1,3}\s+/, '').replace(/:\s*$/, '').trim();
                        fRow.classList.add('np-fold-heading');
                    } else if (kind === 'total' || kind === 'subtotal') {
                        labelTxt = labelTxt || lineTrim;
                        fRow.classList.add('np-fold-total');
                    } else if (!labelTxt && kind === 'calc') {
                        labelTxt = '⋯';
                        fRow.classList.add('np-fold-expr');
                        fRow.setAttribute('aria-label', 'Edytuj działanie: ' + lineTrim);
                        fRow.title = lineTrim;
                    } else if (!labelTxt) {
                        labelTxt = lineTrim;
                    }
                    fRow.textContent = labelTxt || '\u00a0';
                    npFoldLayer.appendChild(fRow);
                }
            });
            npBody.style.height = 'auto';
            npBody.style.height = Math.max(npMirror.scrollHeight, 48) + 'px';
            _npSyncEditorScroll();
            _npApplyScrollTo();
            // Chipy wyników powstają TU (w rAF, po przeliczeniu) — dymki trzeba podpiąć po zbudowaniu
            // kolumny. Wcześniej npBindHints() szło za wcześnie i żaden chip nie miał dymka
            // (na telefonie nie dało się zobaczyć pełnego, uciętego wyniku ani rozpisania).
            npBindHints();
            var snap = _npLastChrome;
            var retry = false;
            for (var ri = 0; ri < mirrorLines.length; ri++) {
                var gwEl = npGutter.children[ri];
                if (!gwEl) continue;
                if (_npMirrorBlockH(mirrorLines[ri]) > (gwEl.offsetHeight || 0) + 2) { retry = true; break; }
            }
            _npLayoutSeq++;
            // [EN] Budżet dopasowań: pomiar mirror vs gutter potrafi NIE zbiec (ułamkowe
            // wysokości, zmiana fontu w trakcie) — bez limitu ten rAF kręci się w kółko
            // i zjada główny wątek. Po wyczerpaniu budżetu zostawiamy ostatni układ.
            var budget = retriesLeft == null ? NP_LAYOUT_RETRY_BUDGET : retriesLeft;
            if (retry && budget > 0 && snap.lines && snap.lines.length) {
                _npLayoutPending++;
                requestAnimationFrame(function() {
                    try { _npLayoutLineChrome(snap.lines, snap.infos, budget - 1); }
                    finally { _npLayoutPending--; }
                });
            }
        }
        // Smart notatki: nazwy zmiennych użyte bez „@” („nocleg * 2”) dostają podkreślenie w lustrze,
        // żeby było widać, że to odwołanie, a nie zwykłe słowo. Tylko kolor/dekoracja — szerokość
        // znaków bez zmian, więc kursor w przezroczystym polu dalej trafia w litery.
        function _npFoldWord(t) { return String(t || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/ł/g, 'l'); }
        function _npMarkBareVars(md, names, skipChars) {
            var wanted = {};
            var offset = 0; // znaki przed „:” (etykieta) — tam to zwykłe słowo, nie odwołanie
            names.forEach(function(n) { wanted[_npFoldWord(n)] = 1; });
            var walker = document.createTreeWalker(md, NodeFilter.SHOW_TEXT, null);
            var nodes = [], n;
            while ((n = walker.nextNode())) nodes.push(n);
            nodes.forEach(function(tn) {
                var txt = tn.nodeValue, re = /[\p{L}][\p{L}\p{N}_]*/gu, m, last = 0, frag = null;
                var base = offset;
                offset += txt.length;
                if (tn.parentNode && tn.parentNode.classList && tn.parentNode.classList.contains('np-comment')) return; // komentarz nie ma odwołań
                while ((m = re.exec(txt)) !== null) {
                    var prev = m.index > 0 ? txt.charAt(m.index - 1) : '';
                    if (base + m.index < (skipChars || 0)) continue;
                    if (prev === '@' || !wanted[_npFoldWord(m[0])]) continue;
                    if (!frag) frag = document.createDocumentFragment();
                    frag.appendChild(document.createTextNode(txt.slice(last, m.index)));
                    var sp = document.createElement('span');
                    sp.className = 'np-var-ref';
                    sp.textContent = m[0];
                    frag.appendChild(sp);
                    last = m.index + m[0].length;
                }
                if (!frag) return;
                frag.appendChild(document.createTextNode(txt.slice(last)));
                tn.parentNode.replaceChild(frag, tn);
            });
        }
        // „# ” / „## ” przed nazwą sekcji — przygaszone, żeby nagłówek czytał się jak nagłówek.
        // Tylko kolor w osobnym spanie: znaki zostają, geometria lustra = textarea.
        function _npDimHashMarks(md) {
            var walker = document.createTreeWalker(md, NodeFilter.SHOW_TEXT);
            var tn = walker.nextNode();
            while (tn && !tn.nodeValue.length) tn = walker.nextNode();
            if (!tn) return;
            var m = tn.nodeValue.match(/^#{1,3}\s+/);
            if (!m) return;
            var sp = document.createElement('span');
            sp.className = 'np-hash-mark';
            sp.textContent = m[0];
            tn.nodeValue = tn.nodeValue.slice(m[0].length);
            tn.parentNode.insertBefore(sp, tn);
        }
        // „// komentarz” — przygaszony do końca linii (silnik go nie liczy: notepad-engine _NP_COMMENT_RE). Tylko kolor, znaki bez zmian.
        function _npDimComment(md) {
            var walker = document.createTreeWalker(md, NodeFilter.SHOW_TEXT), nodes = [], tn, prev = '', on = false;
            while ((tn = walker.nextNode())) nodes.push(tn);
            nodes.forEach(function(t) {
                var txt = t.nodeValue, at = 0;
                if (!on) {
                    var m = (prev + txt).search(/(^|\s)\/\//);
                    prev += txt;
                    if (m < 0) return;
                    at = Math.max(0, m - (prev.length - txt.length));
                    if (/\s/.test(txt.charAt(at)) && txt.charAt(at + 1) === '/') at++;
                    on = true;
                }
                var sp = document.createElement('span');
                sp.className = 'np-comment';
                sp.textContent = txt.slice(at);
                if (at) t.nodeValue = txt.slice(0, at); else t.nodeValue = '';
                t.parentNode.insertBefore(sp, t.nextSibling);
            });
        }
        var _npChromeRenderSeq = 0;
        function _npRenderEditorChrome(lines, infos) {
            if (!npBody || !npMirror || !npGutter || !npFoldLayer || !npWrapLayer) return;
            var renderSeq = ++_npChromeRenderSeq;
            _npLastChrome = { lines: lines.slice(), infos: infos.slice() };
            npMirror.replaceChildren();
            if (!lines.length) lines = [''];
            lines.forEach(function(line, i) {
                var mctx = _npMirrorCtxForLine(i, lines);
                var md = document.createElement('div');
                md.className = 'np-mirror-line np-align-' + mctx.align;
                _npFillMirrorLine(md, line, mctx);
                if (line.indexOf('//') >= 0) _npDimComment(md);
                if (infos[i] && infos[i].bareVars && infos[i].bareVars.length) _npMarkBareVars(md, infos[i].bareVars, (infos[i].labelPart || '').length);
                if (infos[i] && infos[i].isHeading) { md.classList.add('np-sec-heading'); _npDimHashMarks(md); }
                npMirror.appendChild(md);
            });
            function relayout() { _npLayoutLineChrome(lines, infos); _npObserveMirrorLines(); }
            _npLayoutPending++;
            requestAnimationFrame(function() {
                relayout();
                if (renderSeq === _npChromeRenderSeq) npRenderTotalBar(infos); // [EN] „Łącznie” rusza w tej samej klatce co wiersze
                requestAnimationFrame(function() {
                    try {
                        relayout();
                        _npScheduleLayoutSettle();
                    } finally { _npLayoutPending--; }
                });
            });
        }
        var _npWorker = null;
        var _npWorkerSeq = 0;
        function _npWorkerThreshold() {
            var NP = (typeof window !== 'undefined' && window.MATM0_NP_ENGINE) || null;
            return (NP && NP.LINE_THRESHOLD) || 120;
        }
        function _npBuildWorkerCtx() { // [EN] serializable snapshot — worker nie ma STATE/CALC_UNITS z closure
            return {
                globals: _npGlobals,
                globalUnits: _npGlobalUnits,
                settings: STATE.settings || {},
                constants: STATE.constants || [],
                calcUnits: CALC_UNITS,
                calcUnitsExact: CALC_UNITS_EXACT,
                calcUnitDisplay: CALC_UNIT_DISPLAY,
                unitNamesRe: deps.getUnitNamesRe(),
                fxRates: (STATE.fx && STATE.fx.rates) || {},
                fxReady: _fxReady(),
                defaultCurrency: (STATE.settings && STATE.settings.defaultCurrency) || 'PLN',
                currencyCompactSymbols: !(STATE.settings && STATE.settings.currencyCompactSymbols === false),
                defaultUnits: (STATE.settings && STATE.settings.defaultUnits) || {},
                lastAnswer: STATE.calc.ans,
            };
        }
        function _npGetWorker() {
            if (_npWorker) return _npWorker;
            if (typeof Worker === 'undefined' || !window.MATM0_NP_ENGINE) return null;
            try {
                _npWorker = new Worker('js/notepad-worker.js');
                _npWorker.onmessage = function (e) {
                    var msg = e.data || {};
                    if (msg.type !== 'eval' || msg.id !== _npWorkerSeq) return;
                    if (!npBody) return;
                    var text = npBody.value;
                    if (!msg.ok) { _npRecomputeSync(text); return; }
                    _npFinishRecompute(text, msg.infos || []);
                };
                _npWorker.onerror = function () { _npWorker = null; };
            } catch (err) { _npWorker = null; }
            return _npWorker;
        }
        function _npFinishRecompute(text, infos) {
            var lines = text.split('\n');
            if (_npScrollTo) _npScrollTo.ready = true;
            // Waluty bez kursów: notatnik sam je pobiera (wcześniej robił to tylko kalkulator,
            // więc „100 eur na zł” zostawało „—”, dopóki ktoś nie wpisał waluty w kalkulatorze).
            if ((infos || []).some(function(inf) { return inf && inf.pendingFx; })) ensureFxRates();
            _npRenderEditorChrome(lines, infos);
            if (npEditor) npEditor.classList.toggle('np-fold', !!(STATE.settings && STATE.settings.notepadFold));
            _npSyncGutterHidden();
            if (!npGutter || typeof requestAnimationFrame !== 'function') npRenderTotalBar(infos);
            npBindHints();
            npRenderVarsPanel();
            if (notepadModal) notepadModal.classList.toggle('np-is-empty', !String(text).trim());
            _npUpdateVisualCaret();
        }
        function _npPlural(n, one, few, many) {
            if (n === 1) return one;
            return (n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 12 || n % 100 > 14)) ? few : many;
        }
        // Pasek „Łącznie” pod edytorem — suma całej notatki zawsze na widoku (wariant A, v1.04.50).
        function npRenderTotalBar(infos) {
            if (!npTotalBar || !npTotalVal) return;
            var eng = _npEngine();
            var sum = eng && eng.summarize ? eng.summarize(infos || []) : null;
            npTotalBar.hidden = !sum;
            if (!sum) return;
            var parts = ['Suma ' + sum.count + ' pozycji z całej notatki'];
            if (sum.sections.length > 1) sum.sections.forEach(function(sct) { parts.push(sct.name + ': ' + sct.text); });
            var partial = !!(sum.skipped && sum.skipped.length);
            if (partial) {
                var n = sum.skipped.length;
                parts.push('Uwaga: pominięto ' + n + ' ' + _npPlural(n, 'linię', 'linie', 'linii') + ' bez wyniku (nr ' + sum.skipped.join(', ') + ')');
            }
            if (sum.excluded && sum.excluded.length) parts.push(_npExcludedNote(sum.excluded));
            // [EN] Pomiar starej szerokości PRZED przełączeniem .np-res-partial (!), a nowa szerokość już Z (!),
            //      żeby flowWidth nie ucinało pierwszej cyfry na 340 ms (nagranie 2026-12-01 18:08).
            var prevW = npTotalVal.hasAttribute('data-nf') && npTotalVal.hasAttribute('data-nf-w') ? npTotalVal.getBoundingClientRect().width : 0;
            npTotalVal.classList.toggle('np-res-partial', partial);
            numberFlow(npTotalVal, sum.text, _appendResultMarkup, prevW); // [EN] suma toczy się przy pisaniu notatki
            npTotalVal.dataset.eq = parts.join('/|');
            npTotalVal.setAttribute('aria-label', 'Łącznie ' + sum.text + '. ' + parts.join('. '));
        }
        function _npRecomputeSync(text) {
            var lines = text.split('\n');
            var infos = evalNotepadLines(text);
            _npFinishRecompute(text, infos);
        }
        function npRecompute() {
            if (!npBody) return;
            var text = npBody.value;
            var lineCount = text.split('\n').length;
            var w = _npGetWorker();
            if (w && lineCount >= _npWorkerThreshold()) {
                _npWorkerSeq += 1;
                var id = _npWorkerSeq;
                try {
                    w.postMessage({ type: 'eval', id: id, text: text, ctx: _npBuildWorkerCtx() });
                    return;
                } catch (err) { _npWorker = null; }
            }
            _npRecomputeSync(text);
        }
        function npBuildRows(text) {
            setupNpEditor();
            if (!npBody) return;
            var raw = String(text == null ? '' : text);
            if (_NP_FMT && _NP_FMT.migrateLegacyMarkers) raw = _NP_FMT.migrateLegacyMarkers(raw);
            if (_NP_FMT && typeof _NP_FMT.sanitizeLoadedMarkers === 'function') raw = _NP_FMT.sanitizeLoadedMarkers(raw);
            npBody.value = raw;
            _npResetEditorScroll(0);
            npRecompute();
            _npScheduleEditorRelayout();
        }
        function npRenderVarsPanel() {
            if (!npVarsPanel) return;
            var rawText = _npSerialize();
            var data = _npListVars(rawText);
            var gKeys = Object.keys(data.globals || {}).sort();
            var lKeys = Object.keys(data.locals || {}).sort();
            var evald = evalNotepadLines(rawText);
            var eng = _npEngine();
            var grandSum = eng && eng.summarize ? eng.summarize(evald) : null;
            var hasSections = evald.some(function(inf) { return inf && (inf.isHeading || inf.isSection); });
            var hasGrandChip = !!(grandSum && grandSum.text && !Object.prototype.hasOwnProperty.call(data.locals || {}, 'łącznie'));
            var hasAny = gKeys.length || lKeys.length || hasGrandChip;
            // Zmienne = popover pod ikoną {x} w nagłówku (v1.04.50) — wcześniej stały pasek nad edytorem.
            if (npVarsBtn) npVarsBtn.hidden = !hasAny;
            if (!hasAny) { npCloseVars(); return; }
            function fillChips(container, keys, map, units, global) {
                if (!container) return;
                container.replaceChildren();
                keys.forEach(function(k) {
                    var btn = document.createElement('button');
                    btn.type = 'button';
                    btn.className = 'np-var-chip';
                    btn.setAttribute('data-var', k);
                    var val = map[k];
                    var uRaw = units && units[k] ? units[k] : '';
                    var u = uRaw ? (' ' + uRaw) : '';
                    btn.appendChild(document.createTextNode((global ? '@' : '') + k + ' '));
                    var sm = document.createElement('small');
                    var valBig = typeof val === 'string' ? window.MATM0_NUMERIC.groupBigIntStr(val) : null, valSci = valBig && window.MATM0_NUMERIC.bigToSci(valBig, 31);
                    var valStr = (valSci ? '≈ ' + valSci.text : valBig ? valBig : _isCurrencyDisplayUnit(uRaw) ? formatMoneyNumber(val) : formatLocaleNumber(val, 10)) + u;
                    // Audyt #58: podpowiedź, że „razem”/„półsuma” sumuje bieżącą sekcję
                    if (!global && hasSections && /^(?:razem|suma|półsuma|polsuma)$/i.test(k)) {
                        valStr += ' · sekcja';
                    }
                    sm.textContent = valStr;
                    btn.appendChild(sm);
                    btn.addEventListener('click', function() { _npInsertVarName(k, global); npCloseVars(); });
                    container.appendChild(btn);
                });
                // Audyt #58: żeton „łącznie” w panelu {} sumujący całą notatkę
                if (!global && hasGrandChip) {
                    var gBtn = document.createElement('button');
                    gBtn.type = 'button';
                    gBtn.className = 'np-var-chip';
                    gBtn.setAttribute('data-var', 'łącznie');
                    gBtn.appendChild(document.createTextNode('łącznie '));
                    var gsm = document.createElement('small');
                    gsm.textContent = grandSum.text + (hasSections ? ' · całość' : '');
                    gBtn.appendChild(gsm);
                    gBtn.addEventListener('click', function() { _npInsertVarName('łącznie', false); npCloseVars(); });
                    container.appendChild(gBtn);
                }
            }
            if (npVarsGlobal) npVarsGlobal.hidden = !gKeys.length;
            if (npVarsLocal) npVarsLocal.hidden = !(lKeys.length || hasGrandChip);
            fillChips(npVarsGlobalChips, gKeys, data.globals, data.globalUnits, true);
            fillChips(npVarsLocalChips, lKeys, data.locals, data.localUnits, false);
        }
        function npCloseExportMenu() {
            if (!npExportMenu) return;
            npExportMenu.hidden = true;
            if (npExportBtn) npExportBtn.setAttribute('aria-expanded', 'false');
        }
        function npOpenVars() {
            if (!npVarsPanel || !npVarsBtn || npVarsBtn.hidden) return;
            npCloseExportMenu();
            npVarsPanel.hidden = false;
            npVarsPanel.classList.add('open');
            npVarsBtn.setAttribute('aria-expanded', 'true');
            npVarsBtn.classList.add('is-on');
        }
        function npCloseVars() {
            if (!npVarsPanel) return;
            npVarsPanel.classList.remove('open');
            npVarsPanel.hidden = true;
            if (npVarsBtn) { npVarsBtn.setAttribute('aria-expanded', 'false'); npVarsBtn.classList.remove('is-on'); }
        }
        // Lokalne zmienne wstawiamy bez „@” (działają od v1.04.24), globalne zostają z „@”.
        function _npInsertVarName(name, global) {
            if (!npBody) return;
            var token = (global === false ? '' : '@') + String(name || '').replace(/^@+/, '');
            var start = npBody.selectionStart != null ? npBody.selectionStart : npBody.value.length;
            var end = npBody.selectionEnd != null ? npBody.selectionEnd : start;
            var v = npBody.value;
            npBody.value = v.slice(0, start) + token + v.slice(end);
            var pos = start + token.length;
            try { npBody.focus(); npBody.setSelectionRange(pos, pos); } catch (e) {}
            _npCommit();
        }
        // ── Wiele notatek ─────────────────────────────────────────────
        function _npNewId() { return 'n' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }
        function _npNoteById(id) {
            if (!id) return null;
            return _npNotes.filter(function(x) { return x.id === id; })[0] || null;
        }
        function _npCurrentNote() {
            var n = _npNoteById(_npCurrentId);
            if (!n) { n = _npNotes[0]; _npCurrentId = n ? n.id : null; }
            return n || null;
        }
        // Auto-tytuł = pierwsza niepusta linia (jak Apple Notes); fallback „Pusta notatka".
        function _npTitle(note) {
            if (!note) return 'Notatka';
            if (note.title && String(note.title).trim()) {
                var ct = String(note.title).trim();
                return ct.length > 38 ? ct.slice(0, 38) + '…' : ct;
            }
            var first = String(note.text || '').split('\n').map(function(s) { return s.trim(); }).filter(Boolean)[0];
            if (first && _NP_FMT && typeof _NP_FMT.plainDisplayText === 'function') first = _NP_FMT.plainDisplayText(first);
            else if (first && _NP_FMT && typeof _NP_FMT.stripMarkers === 'function') first = _NP_FMT.stripMarkers(first);
            if (first) first = first.replace(/^#{1,3}\s+/, '').replace(/:\s*$/, ''); // nagłówek sekcji „# …” / „Nazwa:” bez znaczników
            if (!first) return 'Pusta notatka';
            return first.length > 38 ? first.slice(0, 38) + '…' : first;
        }
        function _npTitleFull(note) {
            if (!note) return 'Notatka';
            if (note.title && String(note.title).trim()) return String(note.title).trim();
            return _npTitle(note);
        }
        function saveNotepad() {
            try { localStorage.setItem(STORAGE_KEYS.notepads, JSON.stringify({ notes: _npNotes, currentId: _npCurrentId })); }
            catch (e) { showToast('Brak miejsca na notatnik', 'error'); }
        }
        var _npPersistTimer = null;
        function _npCancelPersistTimer() {
            if (_npPersistTimer) { clearTimeout(_npPersistTimer); _npPersistTimer = null; }
        }
        function scheduleNotepadPersist() { // [EN] Debounce localStorage — npRecompute stays sync on each keystroke
            _npCancelPersistTimer();
            _npPersistTimer = setTimeout(function() {
                _npPersistTimer = null;
                _npStashCurrent();
                saveGlobals();
                saveNotepad();
            }, 450);
        }
        var _npPersistFrozen = false; // K14: po wczytaniu kopii — pagehide nie może nadpisać przywróconych notatek
        function flushNotepadPersist(skipStash) { // [EN] skipStash=true after _npCurrentId change — editor still shows previous note
            _npCancelPersistTimer();
            if (_npPersistFrozen) return;
            if (!skipStash) _npStashCurrent();
            saveGlobals();
            saveNotepad();
        }
        // localStorage jest synchroniczne, więc możemy bezpiecznie opróżnić debounce
        // zanim karta przejdzie w tło albo zostanie odłożona przez system.
        document.addEventListener('visibilitychange', function() {
            if (document.visibilityState === 'hidden') flushNotepadPersist();
        });
        window.addEventListener('pagehide', function() { flushNotepadPersist(); });
        function _npStashToNote(noteId) { // [EN] explicit id — safe before _npCurrentId changes
            var n = noteId ? _npNoteById(noteId) : _npCurrentNote();
            if (!n || !npEditor) return;
            if (!document.body.classList.contains('notepad-open')) return; // [EN] closed overlay — keep stored text (Node tests + append)
            n.text = _npSerialize(); n.updatedAt = Date.now();
        }
        function _npStashCurrent() { _npStashToNote(_npCurrentId); } // zapisz treść z edytora do bieżącej notatki (bez przerysowania)
        function _npCommit() { _npStashCurrent(); _npRebuildGlobals(); npRecompute(); npRenderTitle(); scheduleNotepadPersist(); }
        function npRenderTitle() {
            var note = _npCurrentNote();
            var t = _npTitleFull(note);
            if (npTitleBtn) { npTitleBtn.textContent = t; npTitleBtn.hidden = false; }
            if (npTitleInput && document.activeElement !== npTitleInput) {
                npTitleInput.value = note && note.title ? note.title : t;
                npTitleInput.hidden = true;
            }
        }
        function _npBeginTitleEdit() {
            var note = _npCurrentNote();
            if (!npTitleInput || !npTitleBtn) return;
            npTitleBtn.hidden = true;
            npTitleInput.hidden = false;
            npTitleInput.value = (note && note.title) ? note.title : _npTitleFull(note);
            npTitleInput.focus();
            npTitleInput.select();
        }
        function _npFinishTitleEdit(save) {
            if (!npTitleInput || !npTitleBtn) return;
            var note = _npCurrentNote();
            if (save && note) {
                var v = String(npTitleInput.value || '').trim();
                note.title = v || undefined;
                if (!note.title) delete note.title;
                note.updatedAt = Date.now();
                flushNotepadPersist();
                npRenderList();
            }
            npTitleInput.hidden = true;
            npTitleBtn.hidden = false;
            npRenderTitle();
        }
        /** @param {typeof _npScrollTo} [scrollTo] bez niego notatka zaczyna od góry */
        function _npLoadCurrent(scrollTo) {
            _npScrollTo = scrollTo || null;
            _npRebuildGlobals();   // świeże globalne (@nazwa z innych notatek) jako seed
            var n = _npCurrentNote();
            npBuildRows(n ? n.text : '');
            npRenderTitle();
        }
        function _npReloadFromStorage() { // [EN] other tab saved notepads — sync model + editor if open
            try {
                var raw = localStorage.getItem(STORAGE_KEYS.notepads);
                if (!raw) return;
                var obj = JSON.parse(raw);
                if (!obj || !Array.isArray(obj.notes)) return;
                var seen = {};
                _npNotes = obj.notes.filter(function(n) {
                    if (!n || typeof n.id !== 'string' || seen[n.id]) return false;
                    seen[n.id] = 1;
                    return true;
                });
                if (!_npNotes.length) return;
                var nextId = _npNoteById(obj.currentId) ? obj.currentId : _npNotes[0].id;
                var idChanged = nextId !== _npCurrentId;
                _npCurrentId = nextId;
                if (document.body.classList.contains('notepad-open')) _npLoadCurrent();
                else if (idChanged) npRenderTitle();
                if (npListPanel && npListPanel.classList.contains('open')) npRenderList();
            } catch (e) {}
        }
        function npSwitchNote(id) {
            if (id === _npCurrentId) { npCloseList(); return; }
            var prevId = _npCurrentId;
            _npCancelPersistTimer();
            _npStashToNote(prevId);         // [EN] zawsze do poprzedniej — nie polegaj na _npCurrentId
            _npCurrentId = id;
            flushNotepadPersist(true);      // [EN] nie stashuj — textarea ma jeszcze treść poprzedniej notatki
            _npLoadCurrent();
            npRenderList();
            npCloseList();
            var f = npBody;
            if (f) {
                f.focus();
                var L = f.value.length;
                try { f.setSelectionRange(L, L); } catch (_) {}
                requestAnimationFrame(function() {
                    if (!npEditor || !npBody || _npCurrentId !== id) return;
                    npEditor.scrollTop = npEditor.scrollHeight;
                    _npSyncEditorScroll();
                });
            }
        }
        function npNewNote() {
            var prevId = _npCurrentId;
            _npCancelPersistTimer();
            _npStashToNote(prevId);
            var cur = _npCurrentNote();
            // Audyt #58: tapnięcie „+” na już pustej notatce nie mnoży pustych duplikatów — pokazuje jasny komunikat.
            if (cur && !String(cur.text || '').trim() && !String(cur.title || '').trim()) {
                npCloseList();
                if (npBody) npBody.focus();
                showToast('Bieżąca notatka jest już pusta', '');
                return;
            }
            var n = { id: _npNewId(), text: '', updatedAt: Date.now() };
            _npNotes.unshift(n);
            _npCurrentId = n.id;
            flushNotepadPersist(true);
            _npLoadCurrent();
            npRenderList();
            npCloseList();
            if (npBody) npBody.focus();
        }
        // Zwraca dane do npRestoreNote (Cofnij) albo null, gdy notatki nie było.
        function npDeleteNote(id) {
            var wasCurrent = id === _npCurrentId;
            var idx = -1;
            _npNotes.forEach(function(x, i) { if (x.id === id) idx = i; });
            if (idx === -1) return null;
            var removed = _npNotes[idx];
            var placeholderId = null;
            _npNotes = _npNotes.filter(function(x) { return x.id !== id; });
            if (!_npNotes.length) {
                placeholderId = _npNewId();
                _npNotes = [{ id: placeholderId, text: '', updatedAt: Date.now() }];
            }
            if (wasCurrent) {
                _npCurrentId = _npNotes[0].id;
                flushNotepadPersist(true);
                _npLoadCurrent();
            } else {
                flushNotepadPersist();
            }
            npRenderList();
            return { note: removed, index: idx, wasCurrent: wasCurrent, placeholderId: placeholderId };
        }
        function _npDeleteNoteWithUndo(id) {
            hapticTap(30);
            var delInfo = npDeleteNote(id);
            showToast('Usunięto notatkę', '', !delInfo ? null : {
                action: 'Cofnij',
                onAction: function() {
                    npRestoreNote(delInfo);
                    showToast('Przywrócono notatkę', 'success');
                }
            });
        }
        function npDuplicateNote(id) {
            _npStashCurrent();
            var src = _npNoteById(id);
            if (!src) return null;
            var copy = { id: _npNewId(), text: src.text || '', title: _npTitleFull(src) + ' (kopia)', updatedAt: Date.now() };
            _npNotes.splice(_npNotes.indexOf(src) + 1, 0, copy);
            flushNotepadPersist();
            npRenderList();
            showToast('Zduplikowano notatkę', 'success');
            return copy;
        }
        function npRestoreNote(info) {
            if (!info || _npNotes.some(function(x) { return x.id === info.note.id; })) return;
            // Pusta notatka-zastępstwo (po usunięciu ostatniej) znika, jeśli nikt w niej nie pisał.
            if (info.placeholderId) {
                _npNotes = _npNotes.filter(function(x) { return x.id !== info.placeholderId || (x.text || '').trim(); });
            }
            _npNotes.splice(Math.min(info.index, _npNotes.length), 0, info.note);
            var placeholderGone = info.placeholderId && _npCurrentId === info.placeholderId &&
                !_npNotes.some(function(x) { return x.id === info.placeholderId; });
            if (info.wasCurrent || placeholderGone) {
                _npCurrentId = info.note.id;
                flushNotepadPersist(true);
                _npLoadCurrent();
            } else {
                flushNotepadPersist();
            }
            npRenderList();
        }

        // Panel listy notatek (slajd nad edytorem). Swipe w lewo → potwierdzenie (jak historia).
        function _npFmtWhen(ts) {
            if (!ts) return '';
            var d = new Date(ts);
            var pad = function(n) { return n < 10 ? '0' + n : '' + n; };
            return pad(d.getDate()) + '.' + pad(d.getMonth() + 1) + ' ' + pad(d.getHours()) + ':' + pad(d.getMinutes());
        }
        var _NP_NOTE_SWIPE_OPEN = -84;
        var _npNoteConfirmTimer = null;
        function _npNoteSetX(content, x, animate) {
            content.style.transition = animate ? '' : 'none';
            content.style.transform = x ? ('translateX(' + x + 'px)') : '';
        }
        function _npNoteSwipeClose(li, content) {
            li.classList.remove('swiped', 'swiping', 'confirming');
            if (_npNoteConfirmTimer) { clearTimeout(_npNoteConfirmTimer); _npNoteConfirmTimer = null; }
            _npNoteSetX(content, 0, true);
        }
        function _npNoteSwipeOpen(li, content, markFresh) {
            li.classList.remove('swiping');
            li.classList.add('swiped');
            _npNoteSetX(content, _NP_NOTE_SWIPE_OPEN, true);
            if (markFresh) li._swipeJustOpened = Date.now();
        }
        function _npNoteArmConfirmAutoClose(li, content) {
            if (_npNoteConfirmTimer) clearTimeout(_npNoteConfirmTimer);
            _npNoteConfirmTimer = setTimeout(function() { _npNoteSwipeClose(li, content); }, 5000);
        }
        function _bindNpNoteSwipe(li, content, note) {
            var delBtn = li.querySelector('.np-note-delete');
            var startX = 0, startY = 0, lastX = 0, lastT = 0, velX = 0, dragging = false, decided = false, horizontal = false, curX = 0;
            function _openConfirmFromRelease(e) {
                if (!delBtn || li.classList.contains('confirming')) return;
                var rect = delBtn.getBoundingClientRect();
                if (e.clientX >= rect.left && e.clientX <= rect.right &&
                    e.clientY >= rect.top && e.clientY <= rect.bottom) {
                    li.classList.add('confirming');
                    hapticTap(15);
                    _npNoteArmConfirmAutoClose(li, content);
                }
            }
            if (delBtn) {
                delBtn.addEventListener('pointerdown', function(e) {
                    e.preventDefault(); e.stopPropagation();
                    if (!li.classList.contains('swiped') && !li.classList.contains('swiping')) return;
                    li.classList.add('confirming');
                    hapticTap(15);
                    _npNoteArmConfirmAutoClose(li, content);
                });
            }
            var noBtn = li.querySelector('.np-note-confirm .history-confirm-btn.no');
            var yesBtn = li.querySelector('.np-note-confirm .history-confirm-btn.yes');
            if (noBtn) noBtn.addEventListener('click', function(e) {
                e.stopPropagation();
                _npNoteSwipeClose(li, content);
            });
            if (yesBtn) yesBtn.addEventListener('click', function(e) {
                e.stopPropagation();
                _npDeleteNoteWithUndo(note.id);
            });
            content.addEventListener('click', function() {
                if (li._swipeHandled) return;
                if (li._swipeJustOpened && (Date.now() - li._swipeJustOpened) < 400) return;
                if (li.classList.contains('swiped') || li.classList.contains('confirming')) {
                    _npNoteSwipeClose(li, content);
                    return;
                }
                npSwitchNote(note.id);
            });
            content.addEventListener('pointerdown', function(e) {
                if (e.pointerType === 'mouse' && e.button !== 0) return;
                startX = lastX = e.clientX; startY = e.clientY; lastT = performance.now(); velX = 0;
                dragging = true; decided = false; horizontal = false;
                curX = li.classList.contains('swiped') ? _NP_NOTE_SWIPE_OPEN : 0;
            });
            content.addEventListener('pointermove', function(e) {
                if (!dragging) return;
                var dx = e.clientX - startX, dy = e.clientY - startY;
                if (!decided) {
                    if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return;
                    decided = true;
                    horizontal = Math.abs(dx) > Math.abs(dy);
                    if (horizontal) {
                        try { content.setPointerCapture(e.pointerId); } catch (_) {}
                        li.classList.remove('confirming');
                        li.classList.add('swiping');
                    }
                }
                if (!horizontal) return;
                e.preventDefault();
                var now = performance.now();
                var dt = now - lastT;
                if (dt > 0) velX = (e.clientX - lastX) / dt;
                lastX = e.clientX; lastT = now;
                var base = li.classList.contains('swiped') ? _NP_NOTE_SWIPE_OPEN : 0;
                var x = base + dx;
                if (x > 0) x = Math.min(18, x * 0.15);
                if (x < _NP_NOTE_SWIPE_OPEN - 24) x = _NP_NOTE_SWIPE_OPEN - 24;
                curX = x;
                _npNoteSetX(content, x, false);
            });
            function settle(e) {
                if (!dragging) return;
                dragging = false;
                if (!horizontal) return;
                li._swipeHandled = true;
                setTimeout(function() { li._swipeHandled = false; }, 60);
                if (curX <= _NP_NOTE_SWIPE_OPEN / 2 || (curX < -16 && velX < -0.45)) {
                    _npNoteSwipeOpen(li, content, true);
                    if (e) _openConfirmFromRelease(e);
                } else _npNoteSwipeClose(li, content);
            }
            content.addEventListener('pointerup', settle);
            content.addEventListener('pointercancel', function(e) {
                if (!dragging) return;
                dragging = false;
                if (horizontal) {
                    if (curX <= _NP_NOTE_SWIPE_OPEN / 2) {
                        _npNoteSwipeOpen(li, content, true);
                        if (e) _openConfirmFromRelease(e);
                    } else _npNoteSwipeClose(li, content);
                }
            });
        }
        function _npNoteListSummary(note) {
            var txt = String(note && note.text || '');
            if (!txt.trim()) return '';
            try {
                var evald = evalNotepadLines(txt);
                var eng = _npEngine();
                var sum = eng && eng.summarize ? eng.summarize(evald) : null;
                if (sum && sum.text) return sum.text;
                var lastTot = null;
                var itemTexts = [];
                for (var i = 0; i < evald.length; i++) {
                    var inf = evald[i];
                    if (!inf || !inf.text) continue;
                    if (inf.isTotal || inf.isGrand) lastTot = inf.text;
                    else if (inf.isItem) itemTexts.push(inf.text);
                }
                if (lastTot) return lastTot;
                if (itemTexts.length === 1) return itemTexts[0];
            } catch (e) {}
            return '';
        }
        function npRenderList() {
            if (!npListUl) return;
            npListUl.replaceChildren();
            var q = _plFold((_npListQuery || '').trim());
            var sorted = _npNotes.slice().sort(function(a, b) { return (b.updatedAt || 0) - (a.updatedAt || 0); });
            if (q) {
                sorted = sorted.filter(function(note) {
                    var hay = _plFold(_npTitleFull(note) + '\n' + String(note.text || ''));
                    return hay.indexOf(q) !== -1;
                });
            }
            if (!sorted.length && q) {
                var empty = document.createElement('li');
                empty.className = 'np-list-empty';
                empty.textContent = 'Brak wyników dla „' + _npListQuery + '”';
                npListUl.appendChild(empty);
                return;
            }
            sorted.forEach(function(note) {
                var li = document.createElement('li');
                li.className = 'np-note-item' + (note.id === _npCurrentId ? ' is-current' : '');
                li.setAttribute('data-id', note.id);
                var delBtn = document.createElement('button');
                delBtn.type = 'button';
                delBtn.className = 'np-note-delete';
                delBtn.textContent = 'Usuń';
                delBtn.title = 'Usuń notatkę';
                delBtn.setAttribute('aria-label', 'Usuń notatkę');
                delBtn.tabIndex = -1;
                var content = document.createElement('div');
                content.className = 'np-note-content';
                var t = document.createElement('span');
                t.className = 'np-note-title';
                t.textContent = _npTitle(note);
                var totalText = _npNoteListSummary(note);
                var when = document.createElement('span');
                when.className = 'np-note-when';
                when.textContent = _npFmtWhen(note.updatedAt);
                content.appendChild(t);
                if (totalText) {
                    var tot = document.createElement('span');
                    tot.className = 'np-note-total';
                    tot.textContent = totalText;
                    content.appendChild(tot);
                }
                content.appendChild(when);
                // Fokus z klawiatury: Enter/spacja otwiera, Delete usuwa, klawisz menu / prawy klik = akcje.
                content.setAttribute('role', 'button');
                content.tabIndex = 0;
                content.setAttribute('aria-label', 'Otwórz notatkę: ' + _npTitleFull(note));
                content.addEventListener('keydown', function(e) {
                    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); content.click(); }
                    else if (_isDeleteKey(e)) { e.preventDefault(); _npDeleteNoteWithUndo(note.id); }
                });
                _bindItemContextMenu(content, function() {
                    return [
                        { label: 'Otwórz', run: function() { npSwitchNote(note.id); } },
                        { label: 'Zmień tytuł', run: function() { npSwitchNote(note.id); _npBeginTitleEdit(); } },
                        { label: 'Duplikuj', run: function() { npDuplicateNote(note.id); } },
                        { label: 'Usuń', danger: true, run: function() { _npDeleteNoteWithUndo(note.id); } },
                    ];
                }, 'Notatka');
                var confirm = document.createElement('div');
                confirm.className = 'np-note-confirm';
                var confirmMsg = document.createElement('span');
                confirmMsg.className = 'np-note-confirm-msg';
                confirmMsg.textContent = 'Usunąć notatkę?';
                var noBtn = document.createElement('button');
                noBtn.type = 'button';
                noBtn.className = 'history-confirm-btn no';
                noBtn.textContent = 'Anuluj';
                noBtn.setAttribute('aria-label', 'Anuluj usuwanie notatki');
                var yesBtn = document.createElement('button');
                yesBtn.type = 'button';
                yesBtn.className = 'history-confirm-btn yes';
                yesBtn.textContent = 'Usuń';
                yesBtn.setAttribute('aria-label', 'Potwierdź usunięcie notatki');
                confirm.appendChild(confirmMsg);
                confirm.appendChild(noBtn);
                confirm.appendChild(yesBtn);
                li.appendChild(delBtn);
                li.appendChild(content);
                li.appendChild(confirm);
                _bindNpNoteSwipe(li, content, note);
                npListUl.appendChild(li);
            });
        }
        function npOpenList() {
            if (!npListPanel) return;
            _npStashCurrent(); flushNotepadPersist();
            npRenderTemplates();
            npRenderList();
            npListPanel.classList.add('open');
            npListPanel.setAttribute('aria-hidden', 'false');
            if ('inert' in npListPanel) npListPanel.inert = false;
            if (npListBtn) { // [EN] open list button
                npListBtn.classList.add('is-open');
                npListBtn.setAttribute('aria-expanded', 'true');
            }
        }
        function npCloseList(preferFocus) {
            if (!npListPanel) return;
            var active = document.activeElement;
            if (active && npListPanel.contains(active)) {
                var target = preferFocus || npListBtn || notepadClose;
                if (target && typeof target.focus === 'function') target.focus();
            }
            npListPanel.classList.remove('open');
            npListPanel.setAttribute('aria-hidden', 'true');
            if ('inert' in npListPanel) npListPanel.inert = true;
            if (npListBtn) { // [EN] open list button
                npListBtn.classList.remove('is-open');
                npListBtn.setAttribute('aria-expanded', 'false');
            }
        }
        function npToggleList() { if (npListPanel && npListPanel.classList.contains('open')) npCloseList(); else npOpenList(); }

        // Fold (zwijanie wyrażeń do wyników) jako przełącznik on/off W NOTATNIKU — bez wychodzenia
        // do ⚙️. Działa od razu (npRecompute przerysowuje), zsynchronizowany z ustawieniem.
        // Odbij stan fold na segmentowym przełączniku w ⚙️ (Wył/Wł).
        function syncFoldSetting(on) {
            if (settingNotepadFold) settingNotepadFold.checked = !!on;
        }
        function updateFoldBtn() {
            if (!npFoldBtn) return;
            var on = !!(STATE.settings && STATE.settings.notepadFold);
            npFoldBtn.classList.toggle('is-on', on); // pozycja menu ⋯ (v1.04.50) — ✓ przy włączonym
            npFoldBtn.setAttribute('aria-checked', on ? 'true' : 'false');
        }
        function npToggleFold() {
            STATE.settings.notepadFold = !STATE.settings.notepadFold;
            saveSettings();
            syncFoldSetting(STATE.settings.notepadFold); // sync ⚙️
            updateFoldBtn();
            npRecompute(); // natychmiast, bez zamykania notatnika
            showToast(STATE.settings.notepadFold ? 'Same wyniki — kliknij wiersz, aby edytować' : 'Pokazano pełne działania', '');
        }

        // Dymek z rozpisanym równaniem obsługuje silnik cursor-hint (js/cursor-hint.js):
        // hover (desktop, kotwica nad chipem), tap = zerknięcie, przytrzymanie = trzymaj.
        // Chipy .np-res same noszą atrybuty data-hint-* (patrz _npMakeResChip). Wiążemy je LOKALNIE
        // po każdym przeliczeniu wierszy (idempotentnie — silnik pomija już-podpięte), zamiast
        // globalnego MutationObserver na body — kalkulator ma za dużo zmian DOM przy pisaniu.
        var _npHintCtl = deps.hintCtl || null;
        function npBindHints() {
            if (!_npHintCtl || !npEditor) return;
            var els = Array.prototype.slice.call(npEditor.querySelectorAll('.np-res'));
            if (npTotalVal) els.push(npTotalVal);
            _npHintCtl.setupCursorHint(els);
        }
        function npHideTip() { if (_npHintCtl && _npHintCtl.hideHint) _npHintCtl.hideHint(); }
        // Klawiatura ekranowa na telefonie zasłaniałaby dolne wiersze (nakładka jest fixed/inset:0,
        // więc rośnie pod klawiaturę). Kurczymy nakładkę do OBSZARU WIDOCZNEGO (visualViewport) —
        // tak jak natywny notatnik: pisana linia zawsze nad klawiaturą. Brak API = no-op (desktop OK).
        var _npVVBound = false;
        // B1 (v1.04.51): na telefonie Notatki to EKRAN nad dolnym paskiem, nie nakładka na całość —
        // pasek zostaje, dopóki nie wysunie się klawiatura (body.kb-open go chowa).
        function _npNavInset() {
            var nav = document.getElementById('bottomNav');
            if (!nav || document.body.classList.contains('kb-open')) return 0;
            if (getComputedStyle(nav).display === 'none') return 0;
            return nav.getBoundingClientRect().height || 0;
        }
        function _npIsScreenMode() { return _npNavInset() > 0 || (window.innerWidth < 640 && !!document.getElementById('bottomNav')); }
        function _npSyncViewport() {
            if (!notepadModal || !document.body.classList.contains('notepad-open')) return;
            var vv = window.visualViewport;
            if (!vv) return;
            var top = vv.offsetTop || 0;
            var bottomEdge = top + vv.height;
            var nav = document.getElementById('bottomNav');
            if (nav && !document.body.classList.contains('kb-open') && getComputedStyle(nav).display !== 'none') {
                var navRect = nav.getBoundingClientRect();
                if (navRect.height > 0) {
                    // Krawędź nad dolnym paskiem: nie zostawia szczeliny w trakcie animacji zjeżdżającej
                    // klawiatury (top + vv.height < navRect.top) i nie zasłania paska przy różnicy dvh/vv.
                    bottomEdge = navRect.top > top
                        ? Math.min(bottomEdge, navRect.top)
                        : Math.max(top, bottomEdge - navRect.height);
                }
            }
            notepadModal.style.top = top + 'px';
            notepadModal.style.height = Math.max(0, bottomEdge - top) + 'px';
            notepadModal.style.bottom = 'auto';     // bez tego top+bottom:0 zignorowałyby height
            _npSyncKbBar();
            _npScheduleSelectionFmtMenu();
            requestAnimationFrame(_npEnsureCaretVisible); // klawiatura wysunięta → pisana linia nad nią
        }
        function _npClearViewport() {
            if (!notepadModal) return;
            notepadModal.style.top = '';
            notepadModal.style.height = '';
            notepadModal.style.bottom = '';
        }
        function _npBindViewport() {
            var vv = window.visualViewport;
            if (!vv || _npVVBound) return;
            vv.addEventListener('resize', _npSyncViewport);
            vv.addEventListener('scroll', _npSyncViewport);
            _npVVBound = true;
            _npSyncViewport();
        }
        function _npUnbindViewport() {
            var vv = window.visualViewport;
            if (vv && _npVVBound) {
                vv.removeEventListener('resize', _npSyncViewport);
                vv.removeEventListener('scroll', _npSyncViewport);
            }
            _npVVBound = false;
            _npClearViewport();
            if (npKbBar) npKbBar.hidden = true;
            _npHideCtxMenu();
        }
        /** @param {any} [atEnd] true: po dopisaniu, kreska i widok na końcu (listenery podają tu zdarzenie) */
        function openNotepad(atEnd) {
            if (!notepadModal) return;
            if (typeof _stopGraphParamAnim === 'function') _stopGraphParamAnim();
            document.body.classList.add('notepad-open');
            notepadModal.setAttribute('aria-hidden', 'false'); notepadModal.inert = false;
            if (typeof _syncBottomNav === 'function') _syncBottomNav();
            if (npBackdrop) npBackdrop.setAttribute('aria-hidden', 'false');
            npCloseList();
            updateFoldBtn();
            // Ekran Notatek (dotyk) NIE dostaje fokusu sam — to przełączenie widoku, nie „pisz”.
            // Dotyczy też PUSTEJ notatki: iOS nie wysuwa klawiatury przy fokusie z setTimeout
            // (poza gestem), a fokus i tak włączał kb-open → znikał dolny pasek, podpowiedź
            // i „Przykład: wyjazd”, został pusty ekran bez wyjścia. Desktop dostaje fokus jak dotąd.
            var touchScreen = _npIsScreenMode() && window.matchMedia('(pointer: coarse)').matches;
            var cur = _npCurrentNote(), openedId = cur && cur.id, y = atEnd === true ? NP_SCROLL_END : (openedId && _npScrollMemo[openedId]) || 0;
            var toEnd = !y || y === NP_SCROLL_END;
            _npLoadCurrent(openedId && y ? { id: openedId, y: y, caret: !toEnd && !touchScreen && _npRestoredId === openedId, ready: false } : null);
            _npRestoredId = null;
            _npSyncGutterHidden();
            npHideTip();
            _npBindViewport();   // kurcz nakładkę do obszaru nad klawiaturą (telefon)
            _npSyncViewport();   // ekran Notatek kończy się nad dolnym paskiem
            if (touchScreen) return;
            // Fokus odroczony (po animacji). Guard: jeśli zamknięto w międzyczasie — nie fokusuj
            // ukrytego pola (inaczej aria-hidden + fokus = ostrzeżenie a11y).
            setTimeout(function() {
                if (!document.body.classList.contains('notepad-open') || _npCurrentId !== openedId) return;
                if (npBody) {
                    npBody.focus({ preventScroll: !toEnd });
                    var L = npBody.value.length;
                    try { if (toEnd) npBody.setSelectionRange(L, L); } catch (_) {}
                }
            }, 60);
        }
        var _npScrollMemo = {}; // przewinięcie per notatka — powrót z „Licz” zostawia notatkę tam, gdzie była
        /** @type {string | null} */
        var _npRestoredId = null; // notatka z pozycją z poprzedniego uruchomienia, jeszcze nieotwierana
        var NP_SCROLL_END = 1e9;
        /** Pozycja bieżącej notatki do zapisu sesji (K15). @returns {{id: string, y: number} | null} */
        function getScroll() {
            if (!_npCurrentId) return null;
            var y = _npScrollTo && _npScrollTo.id === _npCurrentId && _npScrollTo.y != null ? _npScrollTo.y
                : npEditor && document.body.classList.contains('notepad-open') ? npEditor.scrollTop : _npScrollMemo[_npCurrentId];
            return { id: _npCurrentId, y: Math.round(y || 0) };
        }
        /** @param {any} pos */
        function restoreScroll(pos) {
            if (!pos || pos.id !== _npCurrentId || !(pos.y > 0) || !isFinite(pos.y)) return;
            _npScrollMemo[pos.id] = pos.y;
            _npRestoredId = pos.id;
        }
        function closeNotepad() {
            // KOLEJNOŚĆ KLUCZOWA dla a11y: najpierw fokus POZA modal (do przycisku otwierającego),
            // dopiero potem aria-hidden — inaczej ostrzeżenie „aria-hidden na elemencie z fokusem".
            npHideTip();
            _npUnbindViewport();   // przywróć pełną wysokość nakładki
            _npStashCurrent(); flushNotepadPersist();   // zapisz bieżącą treść przy wyjściu
            var pos = getScroll();
            if (pos) _npScrollMemo[pos.id] = pos.y;
            _npScrollTo = null;
            setTimeout(function() { if (typeof _syncBottomNav === 'function') _syncBottomNav(); }, 0);
            npCloseList();
            var active = document.activeElement;
            var returnBtn = (notepadBtn && notepadBtn.offsetParent !== null)
                ? notepadBtn
                : document.querySelector('.bottom-nav-btn.is-active, .bottom-nav-btn');
            if (returnBtn && typeof returnBtn.focus === 'function') returnBtn.focus();
            var activeEl = /** @type {HTMLElement | null} */ (document.activeElement);
            if (active && notepadModal && notepadModal.contains(activeEl) && activeEl && activeEl.blur) activeEl.blur();
            document.body.classList.remove('notepad-open');
            if (notepadModal) { notepadModal.setAttribute('aria-hidden', 'true'); notepadModal.inert = true; } // zamknięty = poza Tabem
            if (npBackdrop) npBackdrop.setAttribute('aria-hidden', 'true');
        }
        if (notepadBtn) notepadBtn.addEventListener('click', openNotepad);
        if (notepadClose) notepadClose.addEventListener('click', closeNotepad);
        if (npBackdrop) npBackdrop.addEventListener('click', closeNotepad);
        if (npListBtn) npListBtn.addEventListener('click', npToggleList);
        if (npListPanel && 'inert' in npListPanel) npListPanel.inert = true; // [EN] a11y — no focus trap when panel closed
        if (npFoldBtn) npFoldBtn.addEventListener('click', npToggleFold);
        if (npTitleBtn) npTitleBtn.addEventListener('click', _npBeginTitleEdit);
        if (npTitleInput) {
            npTitleInput.addEventListener('keydown', function(e) {
                if (e.key === 'Enter') { e.preventDefault(); _npFinishTitleEdit(true); }
                if (e.key === 'Escape') { e.preventDefault(); _npFinishTitleEdit(false); }
            });
            npTitleInput.addEventListener('blur', function() { _npFinishTitleEdit(true); });
        }
        if (npListSearch) {
            npListSearch.addEventListener('input', function() {
                _npListQuery = npListSearch.value;
                npRenderList();
            });
        }
        if (npVarsBtn) {
            npVarsBtn.addEventListener('click', function(e) {
                e.stopPropagation();
                if (npVarsPanel && npVarsPanel.classList.contains('open')) npCloseVars(); else npOpenVars();
            });
            document.addEventListener('click', function(e) {
                if (!npVarsPanel || !npVarsPanel.classList.contains('open')) return;
                if (npVarsPanel.contains(e.target) || npVarsBtn.contains(e.target)) return;
                npCloseVars();
            });
            document.addEventListener('keydown', function(e) { // Esc stopniowo: najpierw popover, notatnik dopiero następnym
                if (e.key !== 'Escape' || !npVarsPanel || !npVarsPanel.classList.contains('open')) return;
                npCloseVars();
                e.stopImmediatePropagation();
            });
        }
        if (npNewBtn) npNewBtn.addEventListener('click', npNewNote);
        if (npLearnExampleBtn) npLearnExampleBtn.addEventListener('click', npInsertLearnExample);
        window.addEventListener('storage', function(e) { // [EN] sync notepads when another tab writes localStorage
            if (!e || e.storageArea !== localStorage || e.key !== STORAGE_KEYS.notepads) return;
            _npReloadFromStorage();
        });
        if (npTemplateList) {
            npTemplateList.addEventListener('click', function(e) {
                var btn = e.target.closest('.np-template-btn');
                if (btn) npNewFromTemplate(btn.getAttribute('data-tpl'));
            });
        }
        function setupNpExportMenu() { // T3-14
            if (!npExportBtn || !npExportMenu) return;
            function closeExp() { npCloseExportMenu(); }
            npExportBtn.addEventListener('click', function(e) {
                e.stopPropagation();
                if (npExportMenu.hidden) {
                    npCloseVars();
                    npExportMenu.hidden = false;
                    npExportBtn.setAttribute('aria-expanded', 'true');
                } else closeExp();
            });
            npExportMenu.querySelectorAll('[data-export]').forEach(function(btn) {
                btn.addEventListener('click', function(e) {
                    e.stopPropagation();
                    npExport(btn.getAttribute('data-export'));
                    closeExp();
                });
            });
            // Menu ⋯ zbiera też to, co wcześniej leżało w nagłówku/stopce: fold, przykład, ściąga.
            npExportMenu.querySelectorAll('[data-np-action]').forEach(function(btn) {
                btn.addEventListener('click', function(e) {
                    e.stopPropagation();
                    closeExp();
                    var act = btn.getAttribute('data-np-action');
                    if (act === 'duplicate') {
                        var curNote = _npCurrentNote();
                        if (curNote) {
                            var dup = npDuplicateNote(curNote.id);
                            if (dup) npSwitchNote(dup.id);
                        }
                    } else if (act === 'example') npInsertLearnExample();
                    else if (act === 'help') {
                        npCloseList();
                        deps.openHelp();
                    }
                });
            });
            if (npFoldBtn) npFoldBtn.addEventListener('click', function() { closeExp(); });
            document.addEventListener('click', function(e) {
                if (npExportMenu.hidden) return;
                if (npExportMenu.contains(e.target) || e.target === npExportBtn) return;
                closeExp();
            });
            document.addEventListener('keydown', function(e) { // Esc zamyka samo menu, nie cały notatnik
                if (e.key !== 'Escape' || npExportMenu.hidden) return;
                closeExp();
                e.stopImmediatePropagation();
            });
        }
        setupNpExportMenu();
        if (npEditor) {
            npEditor.addEventListener('click', function(e) {
                if (e.target.closest('.np-res')) { e.stopPropagation(); return; }
                npHideTip();
                // Dotknięcie pustego miejsca pod tekstem (pole ma wysokość treści) → kursor na końcu,
                // jak w Notatkach Apple/Samsunga. Wcześniej nic się nie działo i trzeba było trafić w linię.
                if (!npBody || e.target === npBody || e.target.closest('button, a, input, .np-fold-row')) return;
                if (window.getSelection && String(window.getSelection())) return; // zaznaczanie — nie przeszkadzaj
                try {
                    npBody.focus();
                    var end = npBody.value.length;
                    npBody.setSelectionRange(end, end);
                } catch (err) {}
            });
        }
        document.addEventListener('keydown', function(e) {
            if (e.key === 'Escape' && document.body.classList.contains('notepad-open')) {
                if (npListPanel && npListPanel.classList.contains('open')) { npCloseList(); return; } // najpierw lista
                var ch = document.getElementById('cursorHint');
                if (ch && ch.classList.contains('is-visible')) { npHideTip(); return; }  // potem dymek
                closeNotepad();
            }
        });

        /** @param {(key: string, onOk: (val: any) => void, onErr?: () => void) => void} loadStoredJSON */
        function loadStorage(loadStoredJSON) {
            loadStoredJSON(STORAGE_KEYS.notepads, function (npObj) {
                if (npObj && Array.isArray(npObj.notes)) {
                    _npNotes = npObj.notes.filter(function (n) { return n && typeof n.id === 'string'; });
                    _npCurrentId = npObj.currentId || (_npNotes[0] && _npNotes[0].id) || null;
                }
            }, function () { _npNotes = []; });
            if (!_npNotes.length) {
                // Migracja starej pojedynczej notatki (matm0_notepad) → pierwsza notatka tablicy.
                var npOld = localStorage.getItem(STORAGE_KEYS.notepad);
                _npNotes = [{ id: _npNewId(), text: npOld != null ? npOld : '', updatedAt: Date.now() }];
                _npCurrentId = _npNotes[0].id;
            }
            /** @type {Record<string, number>} */
            var seenIds = {};
            _npNotes = _npNotes.filter(function (n) {
                if (!n || typeof n.id !== 'string' || seenIds[n.id]) return false;
                seenIds[n.id] = 1;
                return true;
            });
            if (!_npNotes.length) {
                _npNotes = [{ id: _npNewId(), text: '', updatedAt: Date.now() }];
                _npCurrentId = _npNotes[0].id;
            }
            loadStoredJSON(STORAGE_KEYS.notepadGlobals, function (go) {
                if (go && typeof go === 'object') _npGlobals = go;
            });
        }

        /** @param {string} command */
        function insertTextFromHelp(command) {
            setupNpEditor();
            _npStashCurrent();
            if (npBody) {
                var cur = npBody.value;
                var ins = command;
                var needNl = cur.length > 0 && !cur.endsWith('\n');
                npBody.value = needNl ? (cur + '\n' + ins) : (cur ? cur + ins : ins);
                _npCommit();
                npBody.focus();
                var L = npBody.value.length;
                try { npBody.setSelectionRange(L, L); } catch (e) {}
            }
        }

        /** @param {string} text */
        function createAndOpenNote(text) {
            if (document.body.classList.contains('notepad-open')) _npStashCurrent();
            var note = { id: _npNewId(), text: text, updatedAt: Date.now() };
            _npNotes.unshift(note);
            _npCurrentId = note.id;
            flushNotepadPersist(true);
            openNotepad();
        }

        function freezePersist() {
            _npPersistFrozen = true;
        }

        return {
            openNotepad: openNotepad,
            closeNotepad: closeNotepad,
            appendToNotepad: appendToNotepad,
            evalNotepadLines: evalNotepadLines,
            npRecompute: npRecompute,
            npBuildRows: npBuildRows,
            npExport: npExport,
            npCloseList: npCloseList,
            setupNpEditor: setupNpEditor,
            npSwitchNote: npSwitchNote,
            npNewNote: npNewNote,
            npDeleteNote: npDeleteNote,
            scheduleNotepadPersist: scheduleNotepadPersist,
            flushNotepadPersist: flushNotepadPersist,
            syncFoldSetting: syncFoldSetting,
            updateFoldBtn: updateFoldBtn,
            syncFontSize: _npSyncFontSize,
            clampFontSize: _npClampFontSize,
            syncViewport: _npSyncViewport,
            buildWorkerCtx: _npBuildWorkerCtx,
            runEditorAction: _npRunEditorAction,
            getLayoutState: function () { return { seq: _npLayoutSeq, pending: _npLayoutPending }; },
            loadStorage: loadStorage,
            insertTextFromHelp: insertTextFromHelp,
            createAndOpenNote: createAndOpenNote,
            freezePersist: freezePersist,
            getScroll: getScroll,
            restoreScroll: restoreScroll,
            npEngine: _npEngine,
            npListVars: _npListVars,
            npRebuildGlobals: _npRebuildGlobals,
            npTitle: _npTitle,
            npCurrentNote: _npCurrentNote,
            npExportBody: _npExportBody,
            npFillMirrorFormatted: _npFillMirrorFormatted,
            npTemplates: _NP_TEMPLATES,
            get npNotes() { return _npNotes; },
            set npNotes(v) { _npNotes = v; },
            get npCurrentId() { return _npCurrentId; },
            set npCurrentId(v) { _npCurrentId = v; },
            get npGlobals() { return _npGlobals; },
            set npGlobals(v) { _npGlobals = v; },
            get npGlobalUnits() { return _npGlobalUnits; },
            set npGlobalUnits(v) { _npGlobalUnits = v; },
            get npBody() { return npBody; },
        };
    }

    if (typeof window !== 'undefined') {
        window.MATM0_NOTEPAD_UI = { create: create };
    }
})();
