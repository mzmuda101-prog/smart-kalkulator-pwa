    (function() {
        'use strict';

        /* ============================================================
           [EN] SPIS TREŚCI app.js — skacz przez Ctrl-F do „[EN] <nazwa>".
           Dane (jednostki, miesiące, waluty) wydzielone do js/data-tables.js;
           definicje komend w command-definitions.js. Reszta to jeden IIFE
           ze wspólnym domknięciem (STATE + helpery) — sekcje:

             FUNDAMENT      Syntax Tokens · App State · DOM References
                            Persistence — LocalStorage · Toast · Haptic'stics
                            Tab Navigation
             KALKULATOR     STANDARD CALCULATOR — Button Layout
                            Calculator Logic (Raycast-style evaluator)
                            Daty i czas · Waluty (NBP) · Calculator History
             INŻYNIERIA     ENGINEERING MODULE — Logic · Event Binding
             POMOC          Help System (Search · Drawer · Command Help)
             WYKRES/GEOM    GRAPH MODULE · GRAPH 2D — Geometry parser
                            SCENA RYSUNKU · ANTY-NAKŁADANIE ETYKIET
             STAŁE          CONSTANTS MODULE (klasyfikator simple/op/expr)
             PWA/UI         Keyboard · Service Worker · Install Prompt
                            Lock body scroll · Canvas Zoom & Pan · Resize
             START          Initialization
             WARSZTAT       Sekcja 1: Powierzchnie i pokrycia (…)
             DEBUG          Expose minimal API (window.__matm0)
           ============================================================ */

        /* ============================================================
            [EN] Syntax Tokens
            ============================================================ */
        var SYNTAX = { PIPE: ',,', SERIES: ';;', MODE: '@' };
        function expandTokens(s) {
            return s.replace(/\{PIPE\}/g, SYNTAX.PIPE).replace(/\{SERIES\}/g, SYNTAX.SERIES).replace(/\{MODE\}/g, SYNTAX.MODE);
        }
        function expandHelpCommand(s) { // [EN] syntax tokens first, then HELP_DEFAULTS placeholders
            var filled = window.fillHelpDefaults ? window.fillHelpDefaults(expandTokens(s)) : expandTokens(s);
            return filled;
        }

        /* ============================================================
           [EN] App State
           ============================================================ */
        const STATE = {
            activeTab: 'calculator',
            // Calculator
            calc: {
                lastResult: null,
                lastUnit: null,
                ans: null, // ostatni ZATWIERDZONY wynik (=) — dla słowa „ans"/„wynik"
                justEvaluated: false, // następna cyfra z pada zaczyna nowe działanie; operator ciągnie wynik dalej
            },
            // Kursy walut (NBP + Frankfurter, opcjonalnie online — działa offline z cache)
            // source: 'nbp' | 'frankfurter' | 'merge' | 'cache' — co dostarczyło aktualne kursy.
            fx: { rates: null, ts: null, date: null, loading: false, error: null, source: null },
            // Ustawienia użytkownika (waluta domyślna, silnik kursów). Trwałe w localStorage.
            //   defaultCurrency — kod ISO waluty, do której zwijają się gołe sumy walutowe.
            //   fxEngine — 'auto' (NBP priorytet, Frankfurter dla reszty+backup) | 'nbp' | 'frankfurter'.
            //   fxBackup — dla trybów 'nbp'/'frankfurter': gdy główny silnik padnie, dobierz z drugiego.
            //   defaultUnits — domyślna jednostka WYŚWIETLANIA per kategoria; '__auto__' = czytelny autodobór.
            settings: { defaultCurrency: 'PLN', fxEngine: 'auto', fxBackup: true,
                        defaultUnits: { speed: '__auto__', length: '__auto__', mass: '__auto__', volume: '__auto__',
                                      time: '__auto__', area: '__auto__', data: '__auto__', angle: '' },
                        notepadFold: false, // notatnik: zwijaj wyrażenia do wyników (tryb fold)
                        scannerHints: true, // skaner: obramowania wzorów przez ~1 s po pokazaniu strony
                        stepDetails: 'collapsed', // kroki: szczegóły pod ⟪fragmentem⟫ zwinięte albo 'expanded' (przełącznik w widoku kroków)
                        notepadAutoUnit: 'safe', // notatnik: auto-jednostki niezdefiniowane — 'safe' | 'full'
                        notepadUnitMix: 'strict', // notatnik: miks jednostek — 'strict' | 'first'
                        notepadSumUnit: 'inherit', // notatnik: jednostka przy razem/suma — 'off' | 'inherit' (domyślnie 'inherit' od v1.04.24)
                        notepadSumUnitDefaultV2: true, // znacznik jednorazowej migracji domyślnej (patrz loadState)
                        notepadGutterHidden: false, // notatnik: panel chipów schowany (T6-3)
                        notepadFontSize: 1, // notatnik: rozmiar czcionki 0.6–1.3 (T6-1)
                        notepadFontMono: false, // notatnik: stała szerokość zamiast kroju proporcjonalnego (v1.04.50)
                        unitProfile: 'default', // T2-10: preset domyślnych jednostek
                        standardLiveHint: true, // T4-17: chipy pod polem Standard — domyślnie ON od v1.04.19
                        standardLiveHintDefaultV2: true, // znacznik jednorazowej migracji domyślnej (patrz loadState)
                        standardAutocomplete: false, // T4-16: lista podpowiedzi Standard
                        suggestOnEmpty: true, // T4-19: fuzzy gdy brak wyniku — domyślnie ON od v1.02.81
                        calcFormulaRoomAlways: true, // [EN] okienko wyniku stale wyższe pod rysunek wzoru — domyślnie ON od v1.05.10 (Mateusz)
                        equalsOpensSteps: false, // [EN] „=” przy zadaniach z krokami: wynik do pola jak w kalkulatorze; true = od razu kroki (dawne zachowanie, v1.06.08)
                        calcFormulaRoomDefaultV2: true, // znacznik jednorazowej migracji domyślnej (patrz loadState)
                        suggestOnEmptyDefaultV2: true, // znacznik jednorazowej migracji domyślnej (patrz loadState)
                        currencyCompactSymbols: true, // T4-20: $ € zamiast kodów ISO
                        unitNames: 'typed', // K10: nazwy jednostek w wyniku: typed (jak wpisano) / short / long
                        calcLayout: 'keypad', // układ Standard: 'keypad' (klawisze) | 'sentence' („zdanie najpierw”)
                        calcKeys: 'calc', // klawiatura: 'calc' (kalkulator) | 'wzory' (plan 2026-11-22, etap 2b)
                        calcKeysTip: false }, // jednorazowa podpowiedź o przytrzymaniu klawiszy „Wzory”
            // Komenda tab (merged Engineering + Graph)
            eng: { unit: 'cm', axis: 'X', mode: 'between' }, // used by drawEngineeringCanvas
            graph: {
                command: '',
                xMin: -10,
                xMax: 10,
                yMin: -10,
                yMax: 10,
            },
            // Constants
            constants: [],
            // History
            history: [],
            recentCommands: {
                graph: [], // unified (was: engineering + graph)
            },
        };

        /* ============================================================
           [EN] DOM References
           ============================================================ */
        const $ = (sel) => document.querySelector(sel);
        const $$ = (sel) => document.querySelectorAll(sel);

        // Tabs
        const tabBtns = $$('.tab-btn');
        const panels = {
            calculator: $('#panel-calculator'),
            komenda:    $('#panel-komenda'),
            warsztat:   $('#panel-warsztat'),
            constants:  $('#panel-constants'),
            podrecznik: $('#panel-podrecznik'),
        };

        // Calculator
        const calcExpr = $('#calcExpr');
        const calcExprAC = $('#calcExprAC');
        const calcLiveHint = $('#calcLiveHint');
        const calcFormula = $('#calcFormula');
        const calcEmptySuggest = $('#calcEmptySuggest');
        const calcResult = $('#calcResult');
        const calcCopyBtn = $('#calcCopyBtn');
        const calcApprox = $('#calcApprox');
        const calcExplain = $('#calcExplain');
        const calcExplainTip = $('#calcExplainTip');
        const calcStart = $('#calcStart');
        const calcGrid = $('#calcGrid');
        const historyList = $('#historyList');
        const historySearch = $('#historySearch');
        const clearHistoryBtn = $('#clearHistory');
        const openHistoryBtn = $('#openHistory');
        const closeHistoryBtn = $('#closeHistory');
        const historyBackdrop = $('#historyBackdrop');
        const historyDrawer = $('#historyDrawer');
        const historyCount = $('#historyCount');
        const cacheRefreshBtn = $('#cacheRefreshBtn');
        const installAppBtn = $('#installAppBtn');

        // Notatnik (nakładka) [[project_kalkulator_notepad_planning]]
        const notepadBtn = $('#notepadBtn');
        const notepadModal = $('#notepadModal');
        const notepadClose = $('#notepadClose');
        const npBackdrop = $('#npBackdrop');
        const npEditor = $('#npEditor');
        const npListBtn = $('#npListBtn');
        const npFoldBtn = $('#npFoldBtn');
        const npNewBtn = $('#npNewBtn');
        const npExportBtn = $('#npExportBtn');
        const npExportMenu = $('#npExportMenu');
        const npTemplateList = $('#npTemplateList');
        const npLearnExampleBtn = $('#npLearnExampleBtn');
        const npHelpOpen = $('#npHelpOpen');
        const npTitleBtn = $('#npTitleBtn');
        const npTitleInput = $('#npTitleInput');
        const npListPanel = $('#npListPanel');
        const npListUl = $('#npListUl');
        const npListSearch = $('#npListSearch');
        const npVarsPanel = $('#npVarsPanel');
        const npVarsBtn = $('#npVarsBtn');
        const npTotalBar = $('#npTotalBar');
        const npTotalVal = $('#npTotalVal');
        const npVarsGlobal = $('#npVarsGlobal');
        const npVarsLocal = $('#npVarsLocal');
        const npVarsGlobalChips = $('#npVarsGlobalChips');
        const npVarsLocalChips = $('#npVarsLocalChips');

        // Settings modal
        const settingsBtn = $('#settingsBtn');
        const settingsModal = $('#settingsModal');
        const settingsBackdrop = $('#settingsBackdrop');
        const settingsClose = $('#settingsClose');
        const settingDefaultCurrency = $('#settingDefaultCurrency');
        const settingUnitProfile = $('#settingUnitProfile');
        const settingStandardLiveHint = $('#settingStandardLiveHint');
        const settingStandardAutocomplete = $('#settingStandardAutocomplete');
        const settingSuggestOnEmpty = $('#settingSuggestOnEmpty');
        const settingCalcFormulaRoom = $('#settingCalcFormulaRoom');
        const settingEqualsSteps = $('#settingEqualsSteps');
        const settingCurrencyCompactSymbols = $('#settingCurrencyCompactSymbols');
        const settingUnitNames = $('#settingUnitNames');
        const settingUnitSelects = Array.prototype.slice.call(document.querySelectorAll('#settingDefaultUnits select[data-unit-cat]'));
        const settingFxBackup = $('#settingFxBackup');
        const settingFxBackupRow = $('#settingFxBackupRow');
        const settingNotepadFold = $('#settingNotepadFold');
        const settingScannerHints = $('#settingScannerHints');
        const settingNotepadAutoUnit = $('#settingNotepadAutoUnit');
        const settingNotepadUnitMix = $('#settingNotepadUnitMix');
        const settingNotepadSumUnit = $('#settingNotepadSumUnit');
        const settingCalcLayout = $('#settingCalcLayout');
        const settingNotepadFontSize = $('#settingNotepadFontSize');
        const settingNotepadFontFace = $('#settingNotepadFontFace');
        const settingNotepadFontReset = $('#settingNotepadFontReset');
        const settingNotepadFontVal = $('#settingNotepadFontVal');
        const settingsFxStatus = $('#settingsFxStatus');
        const settingsVersion = $('#settingsVersion');
        const settingsCheckUpdate = $('#settingsCheckUpdate');

        // Update banner
        const updateBanner = $('#updateBanner');
        const updateBannerBtn = $('#updateBannerBtn');
        const updateBannerClose = $('#updateBannerClose');

        // Kreator (form fields in Komenda tab)
        const engLength = $('#engLength');
        const engOrigin = $('#engOrigin');
        const engCount = $('#engCount');
        const engSpacing = $('#engSpacing');
        const engMarginStart = $('#engMarginStart');
        const engMarginEnd = $('#engMarginEnd');
        const unitToggle = $('#unitToggle');
        const axisToggle = $('#axisToggle');
        const spacingModeToggle = $('#spacingModeToggle');
        const fixedSpacingGroup = $('#fixedSpacingGroup');

        // Help drawer
        const commandHelpClose = $('#commandHelpClose');
        const stepsView = $('#stepsView');
        const commandHelpBackdrop = $('#commandHelpBackdrop');
        const commandHelpDrawer = $('#commandHelpDrawer');
        const commandHelpTitle = $('#commandHelpTitle');
        const helpSearch = $('#helpSearch');
        let activeCommandTarget = 'graph';

        // Komenda canvas & UI
        const graphCommand = $('#graphCommand');
        const graphCommandHL = $('#graphCommandHL');
        const graphCommandError = $('#graphCommandError');
        const graphRecentCommands = $('#graphRecentCommands');
        const graphCmdModeBadge = $('#graphCmdModeBadge');
        const graphXMin = $('#graphXMin');
        const graphXMax = $('#graphXMax');
        const graphYMin = $('#graphYMin');
        const graphYMax = $('#graphYMax');
        const graphXStep = $('#graphXStep');
        const graphYStep = $('#graphYStep');
        const graphDrawBtn = $('#graphDrawBtn');
        const graphCanvas = $('#graphCanvas');
        const graphCtx = graphCanvas.getContext('2d');
        const graphResult = $('#graphResult');
        const komendaViewCard = $('#komendaViewCard');

        // Constants
        const constName = $('#constName');
        const constValue = $('#constValue');
        const constUnit = $('#constUnit');
        const constUnitDimensionless = $('#constUnitDimensionless');
        const constList = $('#constList');
        const addConstBtn = $('#addConstBtn');

        // Toast
        const toast = $('#toast');

        /* ============================================================
           [EN] Persistence — LocalStorage
           ============================================================ */
        const STORAGE_KEYS = {
            history: 'matm0_calc_history',
            constants: 'matm0_calc_constants',
            recentCommands: 'matm0_recent_commands',
            fxRates: 'matm0_fx_rates',
            settings: 'matm0_settings',
            notepad: 'matm0_notepad',     // (legacy: pojedyncza notatka — migrowana do notepads)
            notepads: 'matm0_notepads',   // wiele notatek: { notes:[{id,text,updatedAt}], currentId }
            notepadGlobals: 'matm0_notepad_globals', // zmienne DZIELONE między notatkami (@nazwa)
            session: 'matm0_session',     // K15: wyrażenie w polu + ostatni widok (iOS ubija PWA w tle)
        };

        // [EN] Ustawiane przez loadFromStorage, gdy jednorazowa migracja domyślnych podniosła opcję.
        //      Musi zostać ZAPISANE, inaczej migracja odpali się znowu i cofnie świadome wyłączenie.
        var _settingsNeedMigrationSave = false;

        // K27 — każdy klucz wczytywany osobno: uszkodzony JSON jednego (np. historii) nie
        // przerywa wczytania notatek i ustawień. Surową wartość odkładamy do
        // „<klucz>_corrupt_<czas>”, bo kolejny zapis nadpisałby ją wartością domyślną.
        var _storageCorruptKeys = [];
        function _loadStoredJSON(key, apply, onFail) {
            var raw = null;
            try { raw = localStorage.getItem(key); } catch (e) { return; }
            if (raw == null || raw === '') return;
            try {
                apply(JSON.parse(raw));
            } catch (e) {
                try { localStorage.setItem(key + '_corrupt_' + Date.now(), raw); } catch (e2) {}
                _storageCorruptKeys.push(key);
                if (onFail) onFail();
            }
        }
        function _requireArray(v) {
            if (!Array.isArray(v)) throw new TypeError('expected array');
            return v;
        }
        function loadFromStorage() {
            _loadStoredJSON(STORAGE_KEYS.history, function(h) {
                STATE.history = _requireArray(h).map(_histNormalize).filter(function(it) { return it.text; });
            }, function() { STATE.history = []; });
            _loadStoredJSON(STORAGE_KEYS.constants, function(c) {
                STATE.constants = _requireArray(c);
            }, function() { STATE.constants = []; });
            _loadStoredJSON(STORAGE_KEYS.recentCommands, function(r) {
                if (!r || typeof r !== 'object') throw new TypeError('expected object');
                STATE.recentCommands = r;
            }, function() { STATE.recentCommands = { graph: [] }; });
            // Migrate old engineering+graph split into unified graph list
            if (!STATE.recentCommands) STATE.recentCommands = {};
            if (!Array.isArray(STATE.recentCommands.graph)) {
                var old = [].concat(STATE.recentCommands.engineering || [], STATE.recentCommands.graph || []);
                STATE.recentCommands.graph = old.slice(0, 6);
            }
            if (Object.prototype.hasOwnProperty.call(STATE.recentCommands, 'engineering')) delete STATE.recentCommands.engineering;
            _loadStoredJSON(STORAGE_KEYS.fxRates, function(fxObj) {
                if (fxObj && fxObj.rates) { STATE.fx.rates = fxObj.rates; STATE.fx.ts = fxObj.ts; STATE.fx.date = fxObj.date; STATE.fx.source = fxObj.source || 'cache'; }
            });
            _loadStoredJSON(STORAGE_KEYS.notepads, function(npObj) {
                if (npObj && Array.isArray(npObj.notes)) {
                    _npNotes = npObj.notes.filter(function(n) { return n && typeof n.id === 'string'; });
                    _npCurrentId = npObj.currentId || (_npNotes[0] && _npNotes[0].id) || null;
                }
            }, function() { _npNotes = []; });
            if (!_npNotes.length) {
                // Migracja starej pojedynczej notatki (matm0_notepad) → pierwsza notatka tablicy.
                const npOld = localStorage.getItem(STORAGE_KEYS.notepad);
                _npNotes = [{ id: _npNewId(), text: npOld != null ? npOld : '', updatedAt: Date.now() }];
                _npCurrentId = _npNotes[0].id;
            }
            var _npSeenIds = {};
            _npNotes = _npNotes.filter(function(n) {
                if (!n || typeof n.id !== 'string' || _npSeenIds[n.id]) return false;
                _npSeenIds[n.id] = 1;
                return true;
            });
            if (!_npNotes.length) {
                _npNotes = [{ id: _npNewId(), text: '', updatedAt: Date.now() }];
                _npCurrentId = _npNotes[0].id;
            }
            _loadStoredJSON(STORAGE_KEYS.notepadGlobals, function(go) {
                if (go && typeof go === 'object') _npGlobals = go;
            });
            _loadStoredJSON(STORAGE_KEYS.settings, function(stObj) {
                if (stObj && typeof stObj === 'object') {
                    if (stObj.defaultCurrency) STATE.settings.defaultCurrency = String(stObj.defaultCurrency).toUpperCase();
                    if (stObj.fxEngine) STATE.settings.fxEngine = stObj.fxEngine;
                    if (typeof stObj.fxBackup === 'boolean') STATE.settings.fxBackup = stObj.fxBackup;
                    if (typeof stObj.notepadFold === 'boolean') STATE.settings.notepadFold = stObj.notepadFold;
                    if (typeof stObj.scannerHints === 'boolean') STATE.settings.scannerHints = stObj.scannerHints;
                    if (stObj.stepDetails === 'collapsed' || stObj.stepDetails === 'expanded') STATE.settings.stepDetails = stObj.stepDetails;
                    if (stObj.notepadAutoUnit === 'safe' || stObj.notepadAutoUnit === 'full') STATE.settings.notepadAutoUnit = stObj.notepadAutoUnit;
                    if (stObj.notepadUnitMix === 'strict' || stObj.notepadUnitMix === 'first') STATE.settings.notepadUnitMix = stObj.notepadUnitMix;
                    if (stObj.notepadSumUnit === 'off' || stObj.notepadSumUnit === 'inherit') STATE.settings.notepadSumUnit = stObj.notepadSumUnit;
                    // Migracja (v1.04.24): „razem” dziedziczy jednostkę pozycji („720 zł”, nie „720”).
                    // Stare „off” zapisywało się u każdego, kto ruszył ⚙️ — podnosimy raz; późniejszy wybór zostaje.
                    if (stObj.notepadSumUnitDefaultV2 !== true) {
                        STATE.settings.notepadSumUnit = 'inherit';
                        _settingsNeedMigrationSave = true;
                    }
                    if (typeof stObj.notepadGutterHidden === 'boolean') STATE.settings.notepadGutterHidden = stObj.notepadGutterHidden;
                    if (typeof stObj.notepadFontSize === 'number' && isFinite(stObj.notepadFontSize)) STATE.settings.notepadFontSize = stObj.notepadFontSize;
                    if (typeof stObj.notepadFontMono === 'boolean') STATE.settings.notepadFontMono = stObj.notepadFontMono;
                    if (stObj.defaultUnits && typeof stObj.defaultUnits === 'object') {
                        Object.keys(STATE.settings.defaultUnits).forEach(function(cat) {
                            if (typeof stObj.defaultUnits[cat] === 'string') STATE.settings.defaultUnits[cat] = stObj.defaultUnits[cat];
                        });
                    }
                    if (stObj.unitProfile === 'default' || stObj.unitProfile === 'build' || stObj.unitProfile === 'it' || stObj.unitProfile === 'travel' || stObj.unitProfile === 'custom') {
                        STATE.settings.unitProfile = stObj.unitProfile;
                    }
                    if (typeof stObj.standardLiveHint === 'boolean') STATE.settings.standardLiveHint = stObj.standardLiveHint;
                    if (typeof stObj.standardAutocomplete === 'boolean') STATE.settings.standardAutocomplete = stObj.standardAutocomplete;
                    if (typeof stObj.suggestOnEmpty === 'boolean') STATE.settings.suggestOnEmpty = stObj.suggestOnEmpty;
                    if (typeof stObj.calcFormulaRoomAlways === 'boolean') STATE.settings.calcFormulaRoomAlways = stObj.calcFormulaRoomAlways;
                    if (typeof stObj.equalsOpensSteps === 'boolean') STATE.settings.equalsOpensSteps = stObj.equalsOpensSteps;
                    // [EN] Migracja v1.05.10: „Zawsze więcej miejsca na wzór” domyślnie ON; w v1.05.08–09 OFF zapisywało się
                    //      u każdego, kto ruszył ⚙️ — podnosimy raz, świadome wyłączenie po migracji zostaje.
                    if (stObj.calcFormulaRoomDefaultV2 !== true) {
                        STATE.settings.calcFormulaRoomAlways = true;
                        _settingsNeedMigrationSave = true;
                    }
                    // [EN] Migracja T4-19 (v1.02.81): do v1.02.80 opcja była domyślnie OFF i zapisywała się
                    //      jako false u KAŻDEGO, kto ruszył cokolwiek w ⚙️ — sama zmiana domyślnej by ich ominęła.
                    //      Podnosimy ją raz; świadome wyłączenie PO migracji zostaje (znacznik już zapisany).
                    if (stObj.suggestOnEmptyDefaultV2 !== true) {
                        STATE.settings.suggestOnEmpty = true;
                        _settingsNeedMigrationSave = true;
                    }
                    // [EN] Migracja T4-17 (v1.04.19): chipy pod polem domyślnie ON — jak wyżej, raz;
                    //      świadome wyłączenie po migracji zostaje.
                    if (stObj.standardLiveHintDefaultV2 !== true) {
                        STATE.settings.standardLiveHint = true;
                        _settingsNeedMigrationSave = true;
                    }
                    if (typeof stObj.currencyCompactSymbols === 'boolean') STATE.settings.currencyCompactSymbols = stObj.currencyCompactSymbols;
                    if (stObj.unitNames === 'typed' || stObj.unitNames === 'short' || stObj.unitNames === 'long') STATE.settings.unitNames = stObj.unitNames;
                    STATE.settings.calcLayout = stObj.calcLayout === 'sentence' ? 'sentence' : 'keypad'; // nieznane → klawisze
                    STATE.settings.calcKeys = stObj.calcKeys === 'wzory' ? 'wzory' : 'calc';
                    STATE.settings.calcKeysTip = stObj.calcKeysTip === true;
                }
            });
            if (_storageCorruptKeys.length) {
                // Po splashu, żeby dymek był widoczny. Dane nie przepadły — leżą w kopii _corrupt.
                setTimeout(function() {
                    showToast('Część zapisanych danych była uszkodzona — zachowano kopię, reszta wczytana', 'error');
                }, 1800);
            }
            // [EN] Utrwal znacznik migracji od razu — także gdy inny klucz był uszkodzony,
            //      żeby migracja nie została „wisząca" na kolejny start.
            if (_settingsNeedMigrationSave) {
                _settingsNeedMigrationSave = false;
                saveSettings();
            }
        }

        function saveHistory() {
            try {
                localStorage.setItem(STORAGE_KEYS.history, JSON.stringify(STATE.history));
            } catch (e) {
                showToast('Brak miejsca — wyczyść historię', 'error');
            }
        }

        function saveConstants() {
            try {
                localStorage.setItem(STORAGE_KEYS.constants, JSON.stringify(STATE.constants));
            } catch (e) {
                showToast('Brak miejsca na stałe', 'error');
            }
        }

        function saveRecentCommands() {
            try {
                localStorage.setItem(STORAGE_KEYS.recentCommands, JSON.stringify(STATE.recentCommands));
            } catch (e) {}
        }

        function saveSettings() {
            try {
                localStorage.setItem(STORAGE_KEYS.settings, JSON.stringify(STATE.settings));
            } catch (e) {}
        }

        /* ============================================================
           [EN] Toast Notification
           ============================================================ */
        let toastTimer = null;
        function _positionToast() {
            if (!toast) return;
            var vv = window.visualViewport;
            var viewportWidth = vv ? vv.width : window.innerWidth;
            if (viewportWidth >= 640) {
                toast.style.top = '';
                toast.style.bottom = '';
                return;
            }
            var nav = document.getElementById('bottomNav');
            var keyboardOpen = document.body.classList.contains('kb-open');
            // Stan kb-open może zmienić się klatkę przed regułą CSS. Kierujemy się
            // tym, czy pasek FAKTYCZNIE zajmuje miejsce, nie samą klasą na body.
            if (nav && getComputedStyle(nav).display !== 'none' && nav.getBoundingClientRect().height > 0) {
                var navTop = nav.getBoundingClientRect().top;
                toast.style.top = '';
                // iOS potrafi inaczej mapować visual i layout viewport. Mierzymy
                // wynikowy prostokąt, więc dymek kończy się zawsze 16 px nad paskiem.
                toast.style.bottom = '16px';
                // Prostokąt zawiera translateY chowania (100 px) — odejmujemy go, inaczej
                // schowany dymek ląduje tuż nad paskiem jako pusta czarna pigułka.
                var shiftY = new DOMMatrix(getComputedStyle(toast).transform).m42 || 0;
                var overlap = toast.getBoundingClientRect().bottom - shiftY - (navTop - 16);
                toast.style.bottom = Math.max(16, 16 + overlap) + 'px';
                return;
            }
            if (keyboardOpen && vv) {
                toast.style.bottom = 'auto';
                toast.style.top = Math.max(12, vv.offsetTop + vv.height - toast.offsetHeight - 16) + 'px';
                return;
            }
            toast.style.top = '';
            toast.style.bottom = '';
        }
        function _queueToastPosition() { requestAnimationFrame(_positionToast); }
        window.addEventListener('resize', _queueToastPosition);
        if (window.visualViewport) window.visualViewport.addEventListener('resize', _queueToastPosition);
        // opts.action + opts.onAction → przycisk w dymku (np. „Cofnij"). Dymek z akcją
        // przyjmuje dotyk i wisi dłużej (5 s), żeby dało się zdążyć. Nowy dymek zastępuje
        // poprzedni — jego akcja po prostu wygasa (usunięcie zostaje).
        // K21 — jeden wygląd dymków: emoji z początku tekstu (⚠️, ✅, 🗑️…) zdejmujemy,
        // a ikonę dobiera TYP (sukces ✓, błąd ⚠ jako SVG ze sprite'u, info bez ikony).
        // Wywołania mogą zostać z emoji — to wygląd, a nie treść.
        var TOAST_ICON = { success: 'i-check', error: 'i-alert' };
        var _toastLeadEmoji = null;
        try { _toastLeadEmoji = new RegExp('^\\p{Extended_Pictographic}[\\uFE0F\\u20E3]?\\s*', 'u'); } catch (e) {}
        function _toastPlainText(message) {
            var t = String(message == null ? '' : message);
            return _toastLeadEmoji ? t.replace(_toastLeadEmoji, '') : t;
        }
        function _toastCopied(text) {
            var t = String(text || '').replace(/\s+/g, ' ').trim();
            showToast('Skopiowano: ' + (t.length > 40 ? t.slice(0, 39) + '…' : t), 'success');
        }
        function showToast(message, type, opts) {
            if (toastTimer) clearTimeout(toastTimer);
            toast.className = 'toast ' + (type || '');
            var msgSpan = document.createElement('span');
            msgSpan.className = 'toast-msg';
            msgSpan.textContent = _toastPlainText(message);
            toast.replaceChildren(msgSpan);
            if (TOAST_ICON[type]) {
                var ic = _uiIcon(TOAST_ICON[type]);
                ic.classList.add('toast-icon');
                toast.insertBefore(ic, msgSpan);
            }
            var hasAction = !!(opts && opts.action && typeof opts.onAction === 'function');
            if (hasAction) {
                var actBtn = document.createElement('button');
                actBtn.type = 'button';
                actBtn.className = 'toast-action';
                actBtn.textContent = opts.action;
                actBtn.addEventListener('click', function(e) {
                    e.stopPropagation();
                    if (toastTimer) { clearTimeout(toastTimer); toastTimer = null; }
                    toast.classList.remove('show');
                    opts.onAction();
                }, { once: true });
                toast.appendChild(actBtn);
                toast.classList.add('has-action');
            }
            // [EN] Force reflow to restart animation
            void toast.offsetWidth;
            toast.classList.add('show');
            _positionToast();
            toastTimer = setTimeout(function() {
                toast.classList.remove('show');
                toastTimer = null;
            }, (opts && opts.duration) || (hasAction ? 5000 : 2000));
            // Haptyka TYLKO przy znaczących zdarzeniach: potwierdzenie (sukces) i błąd.
            // Neutralne info ('') nie wibruje — żeby nie była natrętna. Cyfry/operatory
            // mają już natywny feedback systemu, więc tu ich celowo nie dublujemy.
            if (type === 'success') hapticTap(12);
            else if (type === 'error') hapticTap([0, 28, 50, 28]);
        }

        // Wzór wibracji jako sygnał dotykowy — łagodny, opcjonalny. Akceptuje liczbę
        // (ms) lub wzór (tablica). Respektuje „ogranicz ruch/animacje" (dostępność).
        var _prefersReducedMotion = window.matchMedia &&
            window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        function _smoothOrAuto() { return _prefersReducedMotion ? 'auto' : 'smooth'; } // [EN] audyt R17: przewijanie bez animacji przy „ogranicz ruch”
        function hapticTap(pattern) {
            if (_prefersReducedMotion) return;
            if (navigator.vibrate) {
                navigator.vibrate(pattern == null ? 15 : pattern);
            }
        }

        /* ============================================================
           [EN] Tryb ciemny. Atrybut [data-theme="dark"] na <html> ustawia już
           wczesny skrypt inline w <head> (anty-FOUC) — tu tylko: synchronizacja
           ikony przycisku, przełączanie, zapis wyboru i kolor paska przeglądarki.
           Klucz 'matm0_theme': 'dark' | 'light' | brak = auto (śledzi system).
           ============================================================ */
        var THEME_PREF_KEY = 'matm0_theme';
        var THEME_META_COLOR = { light: '#2563eb', dark: '#0e1217' };
        function isDarkTheme() {
            return document.documentElement.getAttribute('data-theme') === 'dark';
        }
        function applyTheme(dark, persist) {
            document.documentElement.setAttribute('data-theme', dark ? 'dark' : 'light');
            var btn = $('#themeToggleBtn');
            if (btn) {
                // Pokazujemy ikonę DOCELOWĄ (co zrobi tap): w ciemnym → słońce (włącz jasny).
                btn.innerHTML = '<svg class="ui-icon" aria-hidden="true"><use href="#i-' + (dark ? 'sun' : 'moon') + '"/></svg>';
                btn.setAttribute('aria-pressed', dark ? 'true' : 'false');
                btn.title = dark ? 'Tryb jasny' : 'Tryb ciemny';
                btn.setAttribute('aria-label', 'Przełącz na ' + (dark ? 'tryb jasny' : 'tryb ciemny'));
            }
            var meta = document.getElementById('metaThemeColor');
            if (meta) meta.setAttribute('content', dark ? THEME_META_COLOR.dark : THEME_META_COLOR.light);
            if (persist) {
                try { localStorage.setItem(THEME_PREF_KEY, dark ? 'dark' : 'light'); } catch (e) {}
            }
        }
        // 'auto' | 'light' | 'dark' — 'auto' = brak klucza (śledzi system).
        function getThemePref() {
            var pref = null;
            try { pref = localStorage.getItem(THEME_PREF_KEY); } catch (e) {}
            return pref === 'dark' || pref === 'light' ? pref : 'auto';
        }
        function systemPrefersDark() {
            return !!(window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches);
        }
        // Segment „Motyw" w ⚙️ pokazuje ZAPISANY wybór, nie bieżący wygląd —
        // przy „Systemowy" w ciemnym systemie aktywny zostaje „Systemowy".
        function syncThemeSetting() {
            var seg = $('#settingTheme');
            if (!seg) return;
            var pref = getThemePref();
            seg.querySelectorAll('.settings-seg-btn').forEach(function(b) {
                var sel = b.dataset.val === pref;
                b.classList.toggle('active', sel);
                b.setAttribute('aria-pressed', sel ? 'true' : 'false');
            });
        }
        function setThemePref(pref) {
            if (pref === 'light' || pref === 'dark') {
                applyTheme(pref === 'dark', true);
            } else {
                try { localStorage.removeItem(THEME_PREF_KEY); } catch (e) {}
                applyTheme(systemPrefersDark(), false);
            }
            syncThemeSetting();
        }
        function initTheme() {
            // Inline-skrypt już ustawił atrybut; tu dociągamy ikonę/meta do realnego stanu.
            applyTheme(isDarkTheme(), false);
            syncThemeSetting();
            var btn = $('#themeToggleBtn');
            if (btn) btn.addEventListener('click', function() {
                setThemePref(isDarkTheme() ? 'light' : 'dark');   // ręczny wybór = zapamiętaj
                hapticTap(12);
            });
            var seg = $('#settingTheme');
            if (seg) seg.addEventListener('click', function(e) {
                var b = e.target.closest('.settings-seg-btn');
                if (!b) return;
                setThemePref(b.dataset.val);
                hapticTap(12);
            });
            // Bez ręcznego wyboru śledź zmianę motywu systemu na żywo.
            if (window.matchMedia) {
                var mq = window.matchMedia('(prefers-color-scheme: dark)');
                var onSys = function(e) {
                    if (getThemePref() === 'auto') applyTheme(e.matches, false);
                };
                if (mq.addEventListener) mq.addEventListener('change', onSys);
                else if (mq.addListener) mq.addListener(onSys);
            }
        }

        function copyText(text) {
            if (navigator.clipboard && navigator.clipboard.writeText) {
                return navigator.clipboard.writeText(text);
            }
            return new Promise(function(resolve, reject) {
                var textarea = document.createElement('textarea');
                textarea.value = text;
                textarea.setAttribute('readonly', '');
                textarea.style.position = 'fixed';
                textarea.style.left = '-9999px';
                document.body.appendChild(textarea);
                textarea.select();
                try {
                    document.execCommand('copy');
                    document.body.removeChild(textarea);
                    resolve();
                } catch (err) {
                    document.body.removeChild(textarea);
                    reject(err);
                }
            });
        }

        function normalizeNumberText(text) {
            return String(text || '').replace(/\s/g, '').replace(',', '.');
        }

        function formatLocaleNumber(num, maxDigits, minDigits) {
            var F = (typeof window !== 'undefined' && window.MATM0_FMT) || {};
            if (F.formatLocaleNumber) return F.formatLocaleNumber(num, maxDigits, minDigits);
            if (!isFinite(num)) return String(num);
            return String(num);
        }
        function formatMoneyNumber(num) { // [EN] waluty zawsze XX,XX (grosze)
            var F = (typeof window !== 'undefined' && window.MATM0_FMT) || {};
            if (F.formatMoneyNumber) return F.formatMoneyNumber(num);
            return formatLocaleNumber(num, 2, 2);
        }
        function _isCurrencyDisplayUnit(unit) { // [EN] zł / EUR / $ — panel zmiennych i notatnik
            if (!unit) return false;
            var s = String(unit).trim();
            if (!s) return false;
            var map = _currencyTokenMap();
            if (map[s.toLowerCase()]) return true;
            var upper = s.toUpperCase();
            var codes = {};
            Object.keys(map).forEach(function (tok) { codes[map[tok]] = true; });
            if (codes[upper]) return true;
            for (var code in codes) {
                if (_currencyDisplay(code) === s) return true;
            }
            return false;
        }
        function _roundMoney(n) { // [EN] grosze — decimal.js when loaded, else float fallback
            var M = (typeof window !== 'undefined' && window.MATM0_MONEY) || null;
            if (M && typeof M.roundMoney === 'function') return M.roundMoney(n);
            if (!isFinite(n)) return n;
            return Math.round(n * 100) / 100;
        }
        // [EN] Tight display gaps — CSS clip inside fixed-width spans; copy via textContent unchanged.
        function _needsTightMarkup(text) { return !!text && /[\u00a0 \u202f]/.test(String(text)); }
        function _htmlTightResult(text) {
            var out = '';
            var s = String(text);
            for (var i = 0; i < s.length; i++) {
                var ch = s.charAt(i);
                if (ch === '\u00a0') out += '<span class="num-grp-sep">\u00a0</span>';
                else if (ch === '\u202f' || ch === ' ') {
                    var prev = i > 0 ? s.charAt(i - 1) : '';
                    var next = i < s.length - 1 ? s.charAt(i + 1) : '';
                    var cls = (prev === '=' || next === '=') ? 'eq-sep' : 'txt-sep'; // [EN] tighter gap around =
                    out += '<span class="' + cls + '">' + ch + '</span>';
                } else out += ch;
            }
            return out;
        }
        function _appendResultMarkup(el, plain) {
            if (!el || !plain) return;
            var parts = String(plain).split('\n');
            parts.forEach(function(line, i) {
                if (i > 0) el.appendChild(document.createTextNode('\n'));
                if (!_needsTightMarkup(line)) el.appendChild(document.createTextNode(line));
                else {
                    var wrap = document.createElement('span');
                    wrap.innerHTML = _htmlTightResult(line); // [EN] tight seps — copy via textContent still works
                    while (wrap.firstChild) el.appendChild(wrap.firstChild);
                }
            });
        }
        function _formattedIdxForCoreCount(text, coreCount) {
            var idx = 0, counted = 0;
            while (idx < text.length && counted < coreCount) {
                if (!/\s/.test(text.charAt(idx))) counted++;
                idx++;
            }
            while (idx < text.length && /\s/.test(text.charAt(idx))) idx++;
            return idx;
        }
        function _setResultMarkup(el, plain) {
            if (!el) return;
            el.textContent = '';
            if (plain) _appendResultMarkup(el, plain);
        }
        function _appendAnimatedDigits(parent, text) {
            if (!parent || !text) return;
            var s = String(text);
            for (var i = 0; i < s.length; i++) {
                var ch = s.charAt(i);
                if (ch === '\n') { parent.appendChild(document.createTextNode('\n')); continue; }
                if (ch === '\u00a0' || ch === '\u202f' || ch === ' ') {
                    var sep = document.createElement('span');
                    var prevCh = i > 0 ? s.charAt(i - 1) : '';
                    var nextCh = i < s.length - 1 ? s.charAt(i + 1) : '';
                    sep.className = ch === '\u00a0' ? 'num-grp-sep'
                        : ((prevCh === '=' || nextCh === '=') ? 'eq-sep' : 'txt-sep');
                    if (ch === '\u00a0') sep.innerHTML = '\u00a0'; else sep.textContent = ch;
                    parent.appendChild(sep);
                    continue;
                }
                var span = document.createElement('span');
                span.className = 'calc-result-new'; // [EN] jeden span na cyfrę — Samsung-style
                span.textContent = ch;
                parent.appendChild(span);
            }
            _markResultAnim();
        }
        // [EN] Toczące się cyfry (po swojemu wg number-flow): poprzedni i nowy wynik dzielimy (bez spacji
        // i łamań) na ciągi cyfr i resztę. Ten sam układ ciągów → cyfry parujemy jak number-flow:
        // część całkowita od prawej, cyfry po przecinku od lewej. Zmieniona cyfra toczy się kolumną
        // (zawinięcie 9→0), cyfra bez pary (999→1 000) wjeżdża, zmieniony tekst (dzień tygodnia) też.
        // textContent = dokładnie `next` (kopiowanie, fit); kolumnę rysuje ::before z data-seq (styles.css .calc-roll).
        var _ROLL_MS = 340; // [EN] = czas .calc-roll-col w styles.css
        function _rollSeq(from, to, dir) { // [EN] cyfry mijane po drodze, góra→dół kolumny
            var steps = [], d = from;
            while (d !== to && steps.length < 10) { steps.push(d); d = (d + dir + 10) % 10; }
            return dir > 0 ? steps : steps.reverse();
        }
        function _flowNum(core) { // [EN] wartość wiodącej liczby (kierunek toczenia) albo NaN
            var m = /^[−-]?\d+(?:,\d+)?/.exec(core);
            return m ? parseFloat(m[0].replace('−', '-').replace(',', '.')) : NaN;
        }
        // [EN] ops[i] dla i-tego znaku `next` bez białych: 'keep' | 'new' | cyfra startowa (toczenie). null = inny układ.
        function _flowOps(prev, next) {
            var pc = String(prev).replace(/\s/g, ''), nc = String(next).replace(/\s/g, '');
            var pt = pc.match(/\d+|\D+/g) || [], nt = nc.match(/\d+|\D+/g) || [];
            if (!pt.length || pt.length !== nt.length) return null;
            var ops = [], ghosts = [], firstRoll = null;
            for (var t = 0; t < nt.length; t++) {
                var a = pt[t], b = nt[t], isNum = /\d/.test(b.charAt(0));
                if (isNum !== /\d/.test(a.charAt(0))) return null;
                var leftAlign = isNum && t > 0 && /,$/.test(nt[t - 1]); // [EN] cyfry po przecinku
                if (isNum && a.length > b.length) { // [EN] cyfry bez pary w nowym wyniku gasną (1 000 → 999)
                    ghosts.push(leftAlign ? { at: ops.length + b.length, text: a.slice(b.length), side: 'trail' }
                        : { at: ops.length, text: a.slice(0, a.length - b.length), side: 'lead' });
                }
                for (var j = 0; j < b.length; j++) {
                    if (!isNum) { ops.push(a === b || (j < a.length && a.slice(0, j + 1) === b.slice(0, j + 1)) ? 'keep' : 'new'); continue; }
                    var i = leftAlign ? j : j - (b.length - a.length);
                    if (i < 0 || i >= a.length) ops.push('new');
                    else if (a.charAt(i) === b.charAt(j)) ops.push('keep');
                    else { ops.push(+a.charAt(i)); if (firstRoll === null) firstRoll = [+a.charAt(i), +b.charAt(j)]; }
                }
            }
            var vp = _flowNum(pc), vn = _flowNum(nc), dir;
            // biome-ignore lint/suspicious/noSelfCompare: x === x to celowy test „nie NaN”
            if (vp === vp && vn === vn && vp !== vn) dir = vn > vp ? 1 : -1;
            else dir = firstRoll && (firstRoll[1] < firstRoll[0]) !== /^[−-]/.test(nc) ? -1 : 1;
            return { ops: ops, dir: dir, ghosts: ghosts };
        }
        // [EN] Wychodzący znak: pusty span (nie zmienia textContent), tekst rysuje ::before i gaśnie.
        function _flowGhost(parent, text, side) {
            var g = document.createElement('span');
            g.className = 'nf-ghost nf-ghost--' + side;
            g.setAttribute('aria-hidden', 'true');
            g.dataset.ghost = text;
            parent.appendChild(g);
        }
        function _flowAppendText(el, plain) { el.appendChild(document.createTextNode(plain)); }
        function _renderFlow(el, prev, next, markup) {
            var f = _flowOps(prev, next);
            if (!f) return false;
            markup = markup || _appendResultMarkup;
            el.textContent = '';
            var plain = '', fresh = '', ci = 0, rolled = false, gi = 0;
            function flush() {
                if (plain) { markup(el, plain); plain = ''; }
                if (fresh) { _appendAnimatedDigits(el, fresh); fresh = ''; }
            }
            function ghostsAt(at) {
                while (gi < f.ghosts.length && f.ghosts[gi].at === at) { flush(); _flowGhost(el, f.ghosts[gi].text, f.ghosts[gi].side); gi++; }
            }
            for (var k = 0; k < next.length; k++) {
                var ch = next.charAt(k);
                if (/\s/.test(ch)) { if (fresh) fresh += ch; else plain += ch; continue; }
                ghostsAt(ci);
                var op = f.ops[ci++];
                if (op === 'keep') { if (fresh) flush(); plain += ch; continue; }
                if (op === 'new') { if (plain) flush(); fresh += ch; continue; }
                flush();
                var seq = _rollSeq(op, +ch, f.dir);
                var outer = document.createElement('span');
                outer.className = 'calc-result-new calc-roll' + (f.dir > 0 ? ' calc-roll--up' : ' calc-roll--down');
                var col = document.createElement('span');
                col.className = 'calc-roll-col';
                col.dataset.seq = seq.join('\n');
                col.style.setProperty('--k', String(seq.length));
                col.textContent = ch;
                outer.appendChild(col);
                el.appendChild(outer);
                rolled = true;
            }
            ghostsAt(ci);
            flush();
            if (rolled && el === calcResult) _markResultAnim(_ROLL_MS + 40);
            return true;
        }
        // [EN] number-flow dla dowolnego elementu z liczbą (licznik, suma): pierwsze ustawienie bez
        // animacji, potem toczenie tylko zmienionych cyfr. textContent zawsze = `next`.
        function numberFlow(el, next, markup) {
            if (!el) return;
            next = String(next == null ? '' : next);
            var prev = el.textContent;
            var first = !el.hasAttribute('data-nf');
            el.setAttribute('data-nf', '');
            if (prev === next && !first) return;
            var oldW = !first && el.hasAttribute('data-nf-w') ? el.getBoundingClientRect().width : 0;
            if (first || !prev || !_renderFlow(el, prev, next, markup || _flowAppendText)) {
                el.textContent = '';
                (markup || _flowAppendText)(el, next);
            }
            if (oldW) flowWidth(el, oldW);
        }
        // [EN] Płynna szerokość (jak number-flow „shuffle”): pigułka z tłem dochodzi od starej szerokości do nowej
        // razem z toczeniem cyfr. Animujemy `width` jednego małego elementu — tanie; po końcu inline width znika.
        var _reduceMotion = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;
        function flowWidth(el, oldW, ms) { // ms: ile zostało (kontynuacja przerwanej animacji)
            if (!el || !oldW || (_reduceMotion && _reduceMotion.matches)) return;
            // [EN] treść przyczepiona do prawej (pigułka rośnie w lewo): owijka ltr w kontenerze rtl, bez „…”
            var inner = el.childNodes.length === 1 && el.firstChild.className === 'nf-w-in' ? el.firstChild : null;
            if (!inner) {
                inner = document.createElement('span');
                inner.className = 'nf-w-in';
                while (el.firstChild) inner.appendChild(el.firstChild);
                el.appendChild(inner);
            }
            el.style.transition = 'none';
            el.style.width = '';
            var newW = el.getBoundingClientRect().width;
            if (!newW || Math.abs(newW - oldW) < 1) { unwrap(); return; }
            el.classList.add('nf-w');
            el.style.width = oldW + 'px';
            void el.offsetWidth; // [EN] start od starej szerokości
            el.style.transition = 'width ' + (ms != null ? ms : _ROLL_MS - 50) + 'ms cubic-bezier(0.2, 0, 0, 1)';
            el.style.width = newW + 'px';
            clearTimeout(el._nfW);
            el._nfW = setTimeout(function() { el.style.width = el.style.transition = ''; el.classList.remove('nf-w'); unwrap(); }, ms != null ? ms + 50 : _ROLL_MS);
            function unwrap() {
                if (inner.parentNode !== el) return;
                while (inner.firstChild) el.insertBefore(inner.firstChild, inner);
                inner.remove();
            }
        }
        // [EN] Fuzja przy wpisywaniu/kasowaniu: nowa cyfra pojawia się jak dotąd, a reszta wyniku
        // (wyrównana do prawej) nie skacze o szerokość cyfry, tylko dojeżdża (FLIP w em — fit może zmienić font).
        // [EN] FLIP po pozycji początku treści, nie po szerokości — działa przy wyrównaniu do prawej
        // (klawisze) i do lewej („Zdanie”, tam prefiks stoi w miejscu i nic nie jedzie).
        function _contentLeft(el) {
            var r = document.createRange();
            r.selectNodeContents(el);
            return r.getBoundingClientRect().left;
        }
        function _flowShiftFrom(el, wrap, oldLeft) {
            var fs = parseFloat(getComputedStyle(el).fontSize) || 16;
            var dx = (oldLeft - wrap.getBoundingClientRect().left) / fs;
            if (Math.abs(dx) < 0.02) return;
            wrap.style.setProperty('--nf-dx', dx.toFixed(3) + 'em');
            wrap.classList.add('nf-shift');
        }

        /* ============================================================
           [EN] Haptic'stics — Selective Vibration on Interactions
           ============================================================ */

        /* ---- Haptyka: tylko przy kliknięciu, nie przy scrollowaniu ---- */
        /* Lista elementów które NIE wibrują (niezależnie od kliknięcia) */
        var NO_HAPTIC = [
            '.zoom-btn',          /* przyciski zoom na canvasie */
            '.sign-toggle',       /* przycisk ± przy polach marginesów */
            '#cacheRefreshBtn',   /* przycisk odświeżania cache */
            '#installAppBtn',     /* przycisk instalacji PWA */
            '#settingsBtn',       /* przycisk ustawień */
            '.no-haptic',         /* klasa-parasol — dodaj ją w HTML do dowolnego buttona */
        ];

        var _hapticDown = null;

        document.addEventListener('pointerdown', function(e) {
            /* Sprawdź czy element jest na liście wykluczeń */
            var skip = NO_HAPTIC.some(function(sel) { return !!e.target.closest(sel); });
            if (skip) return;

            /* Sprawdź czy element w ogóle powinien wibrować */
            if (!e.target.closest('button, .history-item, .calc-result, input[type="button"]')) return;

            /* Zapamiętaj pozycję palca/kursora */
            _hapticDown = { x: e.clientX, y: e.clientY };
        }, { passive: true });

        document.addEventListener('pointerup', function(e) {
            if (!_hapticDown) return;
            /* Sprawdź czy palec się nie przesunął (czyli to był scroll, nie klik) */
            var dx = Math.abs(e.clientX - _hapticDown.x);
            var dy = Math.abs(e.clientY - _hapticDown.y);
            var czyScroll = (dx > 8 || dy > 8); /* próg 8px */
            if (!czyScroll) {
                hapticTap(15); /* wibruj tylko przy prawdziwym kliknięciu */
            }
            _hapticDown = null;
        }, { passive: true });

        document.addEventListener('pointercancel', function() {
            /* Przeglądarka anulowała touch (np. zaczął się scroll strony) */
            _hapticDown = null;
        }, { passive: true });
        /* ============================================================
           [EN] Calc keypad — Samsung-style press glow (pointer origin)
           ============================================================ */
        var _pressedCalcBtn = null;
        function _setCalcBtnPressed(btn, on) {
            if (!btn) return;
            btn.classList.toggle('is-pressed', !!on);
        }
        function _clearCalcBtnPress() {
            if (_pressedCalcBtn) {
                _setCalcBtnPressed(_pressedCalcBtn, false);
                _pressedCalcBtn = null;
            }
        }
        function _spawnCalcBtnGlow(btn, clientX, clientY) {
            if (!btn || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
            var rect = btn.getBoundingClientRect();
            if (rect.width < 4 || rect.height < 4) return;
            var glow = document.createElement('span');
            glow.className = 'calc-btn-glow';
            glow.setAttribute('aria-hidden', 'true');
            glow.style.left = (clientX - rect.left) + 'px';
            glow.style.top = (clientY - rect.top) + 'px';
            if (btn.classList.contains('calc-btn--equals')) glow.dataset.kind = 'equals';
            else if (btn.classList.contains('calc-btn--operator')) glow.dataset.kind = 'operator';
            else if (btn.classList.contains('clear') || btn.classList.contains('calc-btn--clear')) glow.dataset.kind = 'clear';
            else if (btn.classList.contains('calc-btn--fn')) glow.dataset.kind = 'fn';
            btn.appendChild(glow);
            glow.addEventListener('animationend', function() { glow.remove(); }, { once: true });
        }
        function _bindCalcBtnPressFeedback(grid) {
            if (!grid || grid.dataset.pressFxBound) return;
            grid.dataset.pressFxBound = '1';
            grid.addEventListener('pointerdown', function(e) {
                if (e.button !== undefined && e.button !== 0) return;
                var btn = e.target.closest('.calc-btn');
                if (!btn || !grid.contains(btn)) return;
                _clearCalcBtnPress();
                _pressedCalcBtn = btn;
                _setCalcBtnPressed(btn, true);
                _spawnCalcBtnGlow(btn, e.clientX, e.clientY);
            }, { passive: true });
            ['pointerup', 'pointercancel'].forEach(function(ev) {
                grid.addEventListener(ev, _clearCalcBtnPress, { passive: true });
            });
            document.addEventListener('pointerup', _clearCalcBtnPress, { passive: true }); // [EN] release poza gridem
        }

        /* ============================================================
           [EN] Tab Navigation
           ============================================================ */
        function switchTab(tabName) {
            // [EN] Gdyby user wskoczył w inną zakładkę zanim tło się dogrzało — domknij resztę
            // kawałków OD RAZU (flush), żeby zakładka była kompletna; każde zadanie i tak raz.
            if (tabName !== 'calculator') flushDeferredInit();
            STATE.activeTab = tabName;
            var titles = {
                calculator: 'Kalkulator — Smart Kalkulator',
                komenda:    'Komenda — Smart Kalkulator',
                warsztat:   'Warsztat — Smart Kalkulator',
                constants:  'Moje Stałe — Smart Kalkulator',
                podrecznik: 'Podręcznik — Smart Kalkulator',
            };
            document.title = titles[tabName] || 'Smart Kalkulator';
            if (typeof _syncBottomNav === 'function') setTimeout(_syncBottomNav, 0);
            tabBtns.forEach(function(btn) {
                var isActive = btn.getAttribute('data-tab') === tabName;
                btn.classList.toggle('active', isActive);
                btn.setAttribute('aria-selected', isActive ? 'true' : 'false');
            });
            Object.keys(panels).forEach(function(key) {
                panels[key].classList.toggle('active', key === tabName);
            });
            scrollActiveTabIntoView(true);
            if (tabName === 'komenda') {
                setTimeout(function() { updateGraph(); }, 50);
            }
            if (tabName === 'constants') {
                renderConstants();
            }
            if (tabName === 'podrecznik' && hbView && (!hbView.firstChild
                || (_hbStack[_hbStack.length - 1].fromSteps && !_hbStepsValid()))) _hbRender(null); // [EN] kroki już nieaktualne: bez „Wróć do kroków”
            if (tabName === 'calculator') {
                setTimeout(function() {
                    _calcBtnScale = 1;
                    updatePlaceholderMarquee();
                    fitCalcLayout();
                    fitCalcDisplay();
                }, 0);
            } else {
                document.body.classList.remove('calc-panel-active');
                document.body.classList.remove('calc-split-active');
            }
        }

        tabBtns.forEach(function(btn) {
            btn.addEventListener('click', function() {
                switchTab(btn.getAttribute('data-tab'));
            });
        });

        /* ── Pasek zakładek: przewijanie w bok + wygaszenie krawędzi ──────────────
           Zasada: wygaszamy KRAWĘDŹ TYLKO wtedy, gdy po tej stronie realnie coś jest.
           Maska = warstwa kompozytora, więc przy 4 zakładkach mieszczących się na
           ekranie nie zakładamy jej w ogóle. */
        var tabNav = document.querySelector('.tab-nav');
        function syncTabNavOverflow() {
            if (!tabNav) return;
            var max = tabNav.scrollWidth - tabNav.clientWidth;
            var x = tabNav.scrollLeft;
            // 2px tolerancji — subpikselowe zaokrąglenia przy zoomie/DPR
            tabNav.classList.toggle('can-scroll-start', max > 2 && x > 2);
            tabNav.classList.toggle('can-scroll-end', max > 2 && x < max - 2);
        }
        function scrollActiveTabIntoView(smooth) {
            if (!tabNav) return;
            var active = tabNav.querySelector('.tab-btn.active');
            if (!active) return;
            if (tabNav.scrollWidth - tabNav.clientWidth <= 2) return; // nie ma czego przewijać
            active.scrollIntoView({
                inline: 'nearest',
                block: 'nearest',
                behavior: smooth && !_prefersReducedMotion ? 'smooth' : 'auto',
            });
        }
        if (tabNav) {
            tabNav.addEventListener('scroll', syncTabNavOverflow, { passive: true });
            window.addEventListener('resize', syncTabNavOverflow);
            if (typeof ResizeObserver === 'function') {
                new ResizeObserver(syncTabNavOverflow).observe(tabNav);
            }
            syncTabNavOverflow();
        }

        // [EN] Dostosowania układu do SZEROKIEGO ekranu (≥1024px). Robione na starcie i przy
        // przekroczeniu progu media-query (nie ciągle, więc ręczne zmiany usera zostają).
        var _wideMQ = typeof matchMedia === 'function' ? matchMedia('(min-width: 1024px)') : null;
        var _historyHome = null; // pierwotne miejsce szuflady historii (do przywrócenia na wąskim)
        function syncWideLayout() {
            var wide = _wideMQ && _wideMQ.matches;
            // 1) Panel WEJŚCIA komendy domyślnie rozwinięty (sterowanie od razu widoczne obok wykresu).
            var kc = document.getElementById('komendaInputCard');
            if (kc && wide) kc.open = true;
            // 2) Historia jako STAŁY panel boczny kalkulatora (dok) zamiast wysuwanej szuflady.
            //    Przenosimy <aside> do #panel-calculator; CSS .history-drawer w środku panelu robi z niej
            //    statyczny panel. Na wąskim wracamy do bottom-sheet w pierwotnym miejscu.
            var panel = document.getElementById('panel-calculator');
            var drawer = document.getElementById('historyDrawer');
            if (panel && drawer) {
                if (wide && drawer.parentElement !== panel) {
                    _historyHome = { parent: drawer.parentElement, next: drawer.nextSibling };
                    document.body.classList.remove('history-open');
                    dialogClosed(drawer);
                    panel.appendChild(drawer);
                    drawer.removeAttribute('role'); drawer.removeAttribute('aria-modal'); // [EN] na szerokim to stały panel, nie okno
                    drawer.setAttribute('aria-hidden', 'false');
                } else if (!wide && _historyHome && drawer.parentElement === panel) {
                    _historyHome.parent.insertBefore(drawer, _historyHome.next);
                    document.body.classList.remove('history-open');
                    dialogClosed(drawer);
                    drawer.setAttribute('role', 'dialog'); drawer.setAttribute('aria-modal', 'true');
                    drawer.setAttribute('aria-hidden', 'true');
                }
            }
        }
        if (_wideMQ) {
            syncWideLayout();
            if (_wideMQ.addEventListener) _wideMQ.addEventListener('change', syncWideLayout);
            else if (_wideMQ.addListener) _wideMQ.addListener(syncWideLayout);
        }

        // [EN] Zwijany górny pasek na mobilkach (≤1023px): grip tapem zwija/rozwija; scroll w dół
        // zwija, w górę rozwija. --header-h = zmierzona wysokość rozwiniętego paska (płynne zwijanie).
        // Na desktopie pasek zostaje na stałe (CSS i guard niżej). Odzyskane miejsce idzie do treści.
        var _narrowMQ = typeof matchMedia === 'function' ? matchMedia('(max-width: 1023px)') : null;
        var appHeaderEl = document.querySelector('.app-header');
        var headerGripEl = document.getElementById('headerGrip');
        var panelsEl = document.querySelector('.panels');
        function measureHeaderH() {
            if (!appHeaderEl || document.body.classList.contains('header-collapsed')) return;
            var h = appHeaderEl.getBoundingClientRect().height;
            if (h) document.documentElement.style.setProperty('--header-h', Math.round(h) + 'px');
        }
        // Guard: zwijanie/rozwijanie belki reflowuje treść → odpala scroll-eventy, które
        // BEZ tej blokady napędzały pętlę (belka „nie wie" czy się otworzyć czy zamknąć =
        // shuttering przy stykowych pozycjach). Po zmianie stanu ignorujemy scroll na czas
        // tranzycji (0.28s + bufor), żeby reflow nie przełączał belki z powrotem.
        var _headerAnimating = false, _headerAnimTimer = 0;
        function setHeaderCollapsed(on) {
            if (_narrowMQ && !_narrowMQ.matches) on = false; // desktop: zawsze rozwinięty
            on = !!on;
            if (document.body.classList.contains('header-collapsed') === on) return; // bez zmiany → nie ruszaj
            document.body.classList.toggle('header-collapsed', on);
            _headerAnimating = true;
            clearTimeout(_headerAnimTimer);
            _headerAnimTimer = setTimeout(function() {
                _headerAnimating = false;
                if (STATE.activeTab === 'calculator') {
                    _calcBtnScale = 1;
                    fitCalcLayout();
                    fitCalcDisplay();
                }
            }, 360);
        }
        if (appHeaderEl) {
            measureHeaderH();
            window.addEventListener('resize', function() {
                if (!document.body.classList.contains('header-collapsed')) measureHeaderH();
                if (_narrowMQ && !_narrowMQ.matches) setHeaderCollapsed(false);
            });
            if (headerGripEl) {
                headerGripEl.addEventListener('click', function() {
                    setHeaderCollapsed(!document.body.classList.contains('header-collapsed'));
                });
            }
            if (panelsEl) {
                var _lastScrollY = 0;
                panelsEl.addEventListener('scroll', function() {
                    if (_narrowMQ && !_narrowMQ.matches) return;
                    if (_headerAnimating) return;      // pomiń reflow-scroll w trakcie tranzycji
                    var y = panelsEl.scrollTop;
                    var dy = y - _lastScrollY;
                    // Histereza: zwiń dopiero po wyraźnym ruchu w dół poniżej progu; rozwiń tylko
                    // przy ruchu w górę blisko szczytu — między progami jest martwa strefa, więc
                    // drobny jitter na „stykowej" pozycji już nie przełącza belki.
                    if (dy > 8 && y > 48) setHeaderCollapsed(true);
                    else if (dy < -8) setHeaderCollapsed(false);
                    _lastScrollY = y;
                }, { passive: true });
            }
        }

        // [EN] Most bezpiecznego dołu (safe-area). env(safe-area-inset-bottom) bywa chwilowo 0
        // zaraz po PROGRAMOWYM reloadzie (po „Odśwież" z banera aktualizacji) — zanim chrome PWA
        // zaraportuje inserty. Skutek: dolne przyciski/obwódka kalkulatora minimalnie wchodzą pod
        // belkę nawigacji, a wyjście+wejście do apki to naprawia (resize re-mierzy inset). Tu robimy
        // to automatycznie: mierzymy realny inset SONDĄ i zapisujemy do --safe-bottom (inline na
        // <html> wygrywa z :root env), re-mierząc po każdym sygnale ustabilizowania widoku oraz w
        // kilku opóźnionych klatkach po starcie. Rotacja/klawiatura też trafiają (resize/vv/orient).
        (function setupSafeBottomSync() {
            var probe = document.createElement('div');
            probe.setAttribute('aria-hidden', 'true');
            probe.style.cssText = 'position:fixed;left:0;bottom:0;width:1px;' +
                'height:env(safe-area-inset-bottom,0px);visibility:hidden;pointer-events:none;z-index:-1;';
            document.body.appendChild(probe);
            var _lastSB = -1;
            function syncSafeBottom() {
                var h = Math.round(probe.getBoundingClientRect().height * 100) / 100;
                if (h === _lastSB) return;                 // bez zmiany → nie dotykaj layoutu
                _lastSB = h;
                document.documentElement.style.setProperty('--safe-bottom', h + 'px');
            }
            ['resize', 'orientationchange', 'pageshow'].forEach(function(ev) {
                window.addEventListener(ev, syncSafeBottom, { passive: true });
            });
            document.addEventListener('visibilitychange', function() {
                if (document.visibilityState === 'visible') syncSafeBottom();
            });
            if (window.visualViewport) window.visualViewport.addEventListener('resize', syncSafeBottom, { passive: true });
            // Opóźnione próby — inset bywa 0 przez 1-2 klatki po reloadzie; re-pomiar wymusza repaint.
            requestAnimationFrame(function() { requestAnimationFrame(syncSafeBottom); });
            setTimeout(syncSafeBottom, 150);
            setTimeout(syncSafeBottom, 500);
            setTimeout(syncSafeBottom, 1200);
            syncSafeBottom();
        })();

        /* ============================================================
           [EN] STANDARD CALCULATOR — Button Layout
           ============================================================ */
        const calcButtons = [
            ['AC', 'fn clear', '()', 'fn', '%', 'fn', '÷', 'operator'],
            ['7', 'number', '8', 'number', '9', 'number', '×', 'operator'],
            ['4', 'number', '5', 'number', '6', 'number', '−', 'operator'],
            ['1', 'number', '2', 'number', '3', 'number', '+', 'operator'],
            ['0', 'number', '.', 'number', '⌫', 'fn', '=', 'equals'],
        ];

        function buildCalcButtons() {
            // Grid jest STATYCZNY w HTML (maluje się przy pierwszym paint, jeszcze przed app.js).
            // Tu tylko podpinamy JEDEN delegowany listener zamiast 20 osobnych. Fallback: gdyby grid
            // był pusty (stary cache HTML), odtwórz przyciski z danych calcButtons (źródło zapasowe).
            if (!calcGrid.querySelector('.calc-btn')) {
                calcButtons.forEach(function(row) {
                    for (var i = 0; i < row.length; i += 2) {
                        var btn = document.createElement('button');
                        btn.className = 'calc-btn calc-btn--' + row[i + 1];
                        btn.textContent = row[i];
                        btn.setAttribute('data-action', row[i]);
                        calcGrid.appendChild(btn);
                    }
                });
            }
            calcGrid.addEventListener('pointerdown', function(e) {
                if (e.button !== undefined && e.button !== 0) return;
                var btn = e.target.closest('.calc-btn');
                if (!btn || !calcGrid.contains(btn)) return;
                if (btn.dataset.fk != null || btn.getAttribute('data-action') === '=') { _fkPointerDown(e, btn); return; } // „Wzory” i „=” (przytrzymanie wstawia znak =)
                handleCalcAction(btn.getAttribute('data-action'));
            });
            calcGrid.addEventListener('pointermove', _fkPointerMove);
            calcGrid.addEventListener('pointerup', _fkPointerUp);
            calcGrid.addEventListener('pointercancel', _fkPointerCancel);
            calcGrid.addEventListener('keydown', function(e) { // [EN] klawiatura fizyczna / czytnik: Enter/Spacja na klawiszu „Wzory”
                var btn = e.target.closest('.calc-btn');
                if (!btn || btn.dataset.fk == null || (e.key !== 'Enter' && e.key !== ' ')) return;
                e.preventDefault();
                e.stopPropagation(); // [EN] globalny skrót Enter = „=” nie może zjeść wyboru klawisza
                _fkDo(_fkKeyAt(btn));
            });
            calcGrid.addEventListener('contextmenu', function(e) { if (_fkPage !== 'calc' || e.target.closest('[data-action="="]')) e.preventDefault(); }); // [EN] Android: przytrzymanie ≠ menu
            _bindCalcBtnPressFeedback(calcGrid); // [EN] press + halo — osobny listener (passive, bez blokowania akcji)
        }

        /* ── Klawiatura „Wzory” (plan 2026-11-22, etap 2b): karty „wzory”/„funkcje”, warianty pod przytrzymaniem.
           Dane i tekst wstawek: js/formula-keys.js (MATM0_FKEYS). Klawiatura kalkulatora jest statyczna w HTML
           i wraca z zapamiętanego HTML — jeden delegowany listener obsługuje obie. ── */
        var _calcGridHtml = null, _fkPage = 'calc', _fkHold = null, _fkPop = null;
        var FK_HOLD_MS = 380; // [EN] przytrzymanie: dłużej niż zwykłe stuknięcie, krócej niż systemowe menu
        function _fkKeyAt(btn) { // [EN] widok klawisza: klawisz zmiennej zależy od pola (lim n→… → n)
            var FK = window.MATM0_FKEYS, pages = FK && FK.PAGES;
            var raw = pages && pages[_fkPage] ? pages[_fkPage][+btn.dataset.fk] : null;
            return raw ? FK.view(raw, calcExpr ? calcExpr.value : '') : null;
        }
        function _fkFillKey(b, k) { // [EN] napis, znaczki w rogach i aria — przy rysowaniu i przy zmianie zmiennej
            var FK = window.MATM0_FKEYS;
            b.replaceChildren();
            var lab = document.createElement('span');
            lab.className = 'calc-btn-label';
            lab.textContent = k.label;
            b.appendChild(lab);
            var hint = FK.cornerHint(k);
            ['tl', 'tr'].forEach(function(c) {
                if (!hint[c]) return;
                var s = document.createElement('span');
                s.className = 'calc-btn-alt calc-btn-alt--' + c;
                s.setAttribute('aria-hidden', 'true');
                s.textContent = hint[c];
                b.appendChild(s);
            });
            var aria = k.aria || k.label;
            if (k.alts && k.alts.length) aria += '; przytrzymaj: ' + k.alts.map(function(a) { return a.aria || a.label; }).join(', ');
            b.setAttribute('aria-label', aria);
        }
        function _fkRefreshVar() { // [EN] po każdej zmianie pola: klawisz zmiennej pokazuje literę z granicy
            if (_fkPage === 'calc' || !calcGrid) return;
            var b = calcGrid.querySelector('.calc-btn[data-var]');
            if (!b) return;
            var k = _fkKeyAt(b);
            if (k && b.dataset.var !== k.label) { b.dataset.var = k.label; _fkFillKey(b, k); }
        }
        function renderCalcKeys(page) {
            if (!calcGrid) return;
            if (_calcGridHtml === null) _calcGridHtml = calcGrid.innerHTML;
            _fkClosePop();
            var FK = window.MATM0_FKEYS, keys = page !== 'calc' && FK ? FK.PAGES[page] : null;
            _fkPage = keys ? page : 'calc';
            calcGrid.classList.toggle('calc-grid--wzory', !!keys);
            requestAnimationFrame(function() { fitCalcLayout(); }); // [EN] 6 rzędów = niższe klawisze → skala czcionek
            if (!keys) { calcGrid.innerHTML = _calcGridHtml; return; }
            calcGrid.replaceChildren();
            keys.forEach(function(raw, i) {
                var k = FK.view(raw, calcExpr ? calcExpr.value : '');
                var b = document.createElement('button');
                b.type = 'button';
                b.className = 'calc-btn ' + (k.cls === 'word' ? 'calc-btn--fn calc-btn--word' + (k.label.length > 5 ? ' calc-btn--long' : '') : 'calc-btn--' + (k.cls || 'fn'));
                b.dataset.fk = String(i);
                if (raw.var) b.dataset.var = k.label;
                _fkFillKey(b, k);
                calcGrid.appendChild(b);
            });
        }
        function _fkDo(k) {
            if (!k || !calcExpr) return;
            if (k.page) { renderCalcKeys(k.page); return; }
            if (k.act) { handleCalcAction(k.act); return; }
            if (k.fresh) _beginFreshCalcAfterEquals(); else STATE.calc.justEvaluated = false;
            var pos = document.activeElement === calcExpr && calcExpr.selectionStart != null ? calcExpr.selectionStart : calcExpr.value.length;
            var text = window.MATM0_FKEYS.insertText(k, calcExpr.value.slice(0, pos));
            if (text) _insertCalcExprText(text);
            if (k.focus) { // „lim x→ …”: własny punkt — fokus w polu otwiera klawiaturę telefonu
                calcExpr.focus();
                try { calcExpr.setSelectionRange(calcExpr.value.length, calcExpr.value.length); } catch (err) {}
            }
        }
        function _fkPointerDown(e, btn) {
            var k = btn.dataset.fk != null ? _fkKeyAt(btn) : window.MATM0_FKEYS && window.MATM0_FKEYS.EQ;
            _fkClosePop();
            if (!k) return;
            if (!k.alts || !k.alts.length) { _fkDo(k); return; } // bez wariantów: od razu, jak zwykły klawisz
            var hold = { btn: btn, key: k, hot: null, sticky: false, timer: 0 };
            hold.timer = setTimeout(function() { hold.timer = 0; _fkOpenPop(hold); hapticTap(10); }, FK_HOLD_MS);
            _fkHold = hold;
            try { btn.setPointerCapture(e.pointerId); } catch (err) {}
        }
        function _fkSetHot(h, opt) {
            if (h.hot === opt) return;
            if (h.hot) h.hot.classList.remove('is-hot');
            h.hot = opt;
            if (opt) { opt.classList.add('is-hot'); hapticTap(6); }
        }
        function _fkPointerMove(e) {
            var h = _fkHold;
            if (!h || !_fkPop || h.sticky) return;
            var el = document.elementFromPoint(e.clientX, e.clientY);
            var opt = el && el.closest ? el.closest('.calc-alt-opt') : null;
            _fkSetHot(h, opt && _fkPop.contains(opt) ? opt : null);
        }
        function _fkPointerUp(e) {
            var h = _fkHold;
            if (!h || h.sticky) return;
            if (h.timer) { clearTimeout(h.timer); _fkHold = null; _fkDo(h.key); return; } // krótkie stuknięcie = główny znak
            if (h.hot) { var alt = h.key.alts[+h.hot.dataset.alt]; _fkClosePop(); _fkDo(alt); return; } // przesunięcie na wariant
            // puszczone na dymku albo na klawiszu: dymek zostaje do stuknięcia; gdzie indziej (rozmyślił się) — zamknij
            var el = e && document.elementFromPoint(e.clientX, e.clientY);
            // [EN] pomysł Mateusza 2026-11-29: „=” przytrzymane i puszczone na klawiszu (bez przesunięcia na znak „=”) — kroki od razu
            if (window.MATM0_FKEYS && h.key === window.MATM0_FKEYS.EQ && el && h.btn.contains(el)) {
                _fkClosePop();
                if (_equalsStepsKept && calcExpr && _equalsStepsKept.field === calcExpr.value) { openStepsView(_equalsStepsKept.explain); return; } // [EN] po „=” w polu już wynik
                _equalsStepsOnce = true;
                handleCalcAction('=');
                _equalsStepsOnce = false;
                return;
            }
            if (el && ((_fkPop && _fkPop.contains(el)) || h.btn.contains(el))) h.sticky = true;
            else _fkClosePop();
        }
        function _fkPointerCancel() {
            var h = _fkHold;
            if (!h) return;
            if (h.timer) { clearTimeout(h.timer); _fkHold = null; return; }
            if (!h.sticky) h.sticky = true; // przewijanie/system przerwał gest — dymek zostaje do stuknięcia
        }
        function _fkOpenPop(h) {
            _fkClosePop(true);
            var pop = document.createElement('div');
            pop.className = 'calc-alt-pop';
            pop.setAttribute('role', 'group');
            pop.setAttribute('aria-label', 'Warianty klawisza ' + (h.key.aria || h.key.label));
            h.key.alts.forEach(function(a, i) {
                var o = document.createElement('button');
                o.type = 'button';
                o.className = 'calc-alt-opt no-haptic';
                o.dataset.alt = String(i);
                o.textContent = a.label;
                if (a.aria) o.setAttribute('aria-label', a.aria);
                pop.appendChild(o);
            });
            pop.addEventListener('click', function(e) {
                var o = e.target.closest('.calc-alt-opt');
                if (!o || !_fkHold) return;
                var alt = _fkHold.key.alts[+o.dataset.alt];
                _fkClosePop();
                _fkDo(alt);
            });
            document.body.appendChild(pop);
            _fkPop = pop;
            var r = h.btn.getBoundingClientRect(), pw = pop.offsetWidth, ph = pop.offsetHeight;
            var left = Math.min(Math.max(8, r.left + r.width / 2 - pw / 2), window.innerWidth - pw - 8);
            var top = r.top - ph - 8 >= 8 ? r.top - ph - 8 : r.bottom + 8; // nad klawiszem, a gdy brak miejsca — pod
            pop.style.left = Math.round(left) + 'px';
            pop.style.top = Math.round(top) + 'px';
        }
        function _fkClosePop(keepHold) {
            if (_fkPop) { _fkPop.remove(); _fkPop = null; }
            if (!keepHold && _fkHold) { if (_fkHold.timer) clearTimeout(_fkHold.timer); _fkHold = null; }
        }
        document.addEventListener('pointerdown', function(e) { // [EN] stuknięcie poza dymkiem i klawiszem zamyka dymek
            if (_fkPop && !_fkPop.contains(e.target) && !(_fkHold && _fkHold.btn.contains(e.target))) _fkClosePop();
        }, true);
        document.addEventListener('keydown', function(e) { if (e.key === 'Escape' && _fkPop) _fkClosePop(); });
        function _syncCalcKeysToggles() {
            var on = _fkPage !== 'calc';
            document.querySelectorAll('.calc-keys-toggle').forEach(function(b) {
                b.textContent = on ? 'Liczby' : 'Wzory';
                b.setAttribute('aria-pressed', on ? 'true' : 'false');
                b.title = on ? 'Wróć do klawiatury kalkulatora' : 'Klawiatura do wzorów: granice, pierwiastki, potęgi, funkcje';
            });
        }
        function setCalcKeys(mode) {
            STATE.settings.calcKeys = mode === 'wzory' ? 'wzory' : 'calc';
            renderCalcKeys(STATE.settings.calcKeys);
            _syncCalcKeysToggles();
            if (STATE.settings.calcKeys === 'wzory' && !STATE.settings.calcKeysTip) {
                STATE.settings.calcKeysTip = true;
                showToast('Przytrzymaj klawisz ze znaczkiem w rogu — są tam dodatkowe znaki.');
            }
            saveSettings();
        }
        document.querySelectorAll('.calc-keys-toggle').forEach(function(b) {
            b.addEventListener('click', function() { setCalcKeys(_fkPage === 'calc' ? 'wzory' : 'calc'); });
        });

        /* ============================================================
           [EN] Calculator Logic — Raycast-style expression evaluator
           ============================================================ */

        // ── Jednostki konwersji (kategorie) ─────────────────────────
        // factor = ile jednostek bazowych kategorii mieści się w 1 tej jednostce.
        // Temperatura jest skalą afiniczną (offset) → osobna obsługa niżej.
        // Tablice danych przeniesione do js/data-tables.js (clean look) — czytamy z namespace.
        var CALC_UNIT_CATEGORIES = (window.MATM0_DATA || {}).UNIT_CATEGORIES || {};
        var _PARSER = (typeof window !== 'undefined' && window.MATM0_PARSER) || {}; // [EN] single parser handle for units + currency + time
        var _NUMERIC = (typeof window !== 'undefined' && window.MATM0_NUMERIC) || {}; // [EN] faza 3 — BigInt + compileExpression
        function groupBigIntStr(str) { return _NUMERIC.groupBigIntStr(str); }
        function compileGraphExpression(raw) { return _NUMERIC.compileGraphExpression(raw); }
        function stripFunctionPrefix(raw) { return _NUMERIC.stripFunctionPrefix(raw); }
        var _unitRegistry = _PARSER.buildUnitRegistry(CALC_UNIT_CATEGORIES);

        // Płaska mapa: nazwa jednostki (lowercase) → { cat, factor, base }
        var CALC_UNITS = _unitRegistry.units || {};
        var CALC_UNIT_DISPLAY = _unitRegistry.display || {}; // lowercase → oryginalna pisownia (np. „mb" → „MB")

        // PL: odmiana jednostek słownych w wyniku (1 stopa · 2 stopy · 5 stóp).
        // ⚙️ „Jednostki w wyniku” → silnik odmiany (data-tables.js). Worker notatnika
        // dostaje tryb w ctx.settings i ustawia go u siebie (osobny zakres globalny).
        function applyUnitNameMode() {
            var D = window.MATM0_DATA;
            if (D && D.setUnitNameMode) D.setUnitNameMode(STATE.settings && STATE.settings.unitNames);
        }
        function inflectDisplayUnit(value, unit) {
            var F = (typeof window !== 'undefined' && window.MATM0_FMT) || {};
            if (F.inflectDisplayUnit) return F.inflectDisplayUnit(value, unit);
            return unit;
        }

        function _plFold(s) { // [EN] PL diacritics → ASCII before NL regex (MATM0_PL_FOLD)
            var F = (typeof window !== 'undefined' && window.MATM0_PL_FOLD) || null;
            return F && F.foldLower ? F.foldLower(s) : String(s || '').toLowerCase();
        }

        // Regex nazw jednostek — najdłuższe najpierw, żeby „m2" nie złapało się jako „m".
        // Przebudowywalny: własne jednostki użytkownika (stałe kind:'unit') dochodzą po
        // wczytaniu i przy każdej zmianie. [[project_kalkulator_notepad_planning]]
        var _UNIT_NAMES_RE = '';
        function rebuildUnitNamesRe() {
            _UNIT_NAMES_RE = Object.keys(CALC_UNITS)
                .sort(function(a, b) { return b.length - a.length; })
                .map(function(u) { return u.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); })
                .join('|');
        }
        // Własne jednostki (wariant A): token bez wartości, BEZ konwersji — każda to OSOBNA
        // kategoria (factor 1), więc tylko sumuje się z samą sobą i jedzie z liczbą; liczbowa
        // stała może ją nieść (jak „zł" przy „cena"). Furtka na B (kompozycja „zł/os.") zostaje
        // na przyszłość. Idempotentne: czyści poprzednio wstrzyknięte i wstrzykuje aktualne.
        function registerCustomUnits() {
            Object.keys(CALC_UNITS).forEach(function(k) {
                if (CALC_UNITS[k] && CALC_UNITS[k].custom) { delete CALC_UNITS[k]; delete CALC_UNIT_DISPLAY[k]; }
            });
            (STATE.constants || []).forEach(function(c) {
                if (!c || c.kind !== 'unit') return;
                var orig = String(c.unit || '').trim();
                var key = orig.toLowerCase();
                if (!key || CALC_UNITS[key]) return; // nie nadpisuj wbudowanej jednostki
                // dimensionless (domyślnie true — istniejące jednostki bez flagi = liczniki):
                // licznik (np. os./szt.) NIE blokuje waluty/innych; wymiarowa (false) trzyma wymiar.
                CALC_UNITS[key] = { cat: 'custom:' + key, factor: 1, base: orig, custom: true, dimensionless: c.dimensionless !== false };
                CALC_UNIT_DISPLAY[key] = orig;
            });
            rebuildUnitNamesRe();
        }
        rebuildUnitNamesRe();

        /* ============================================================
           [EN] Silnik eval — MATM0_PARSER.evaluate (fazy 1–5 ekstrakcji).
           app.js: makeVal + STATE + opts z FX/ustawień. Szczegóły pipeline → docs/ENGINE-PREPROCESS-RULES.md
           ============================================================ */
        function classifyConstValue(val) { return _PARSER.classifyConstValue(val); }
        function _isFuncConst(c) { return _PARSER.isFuncConst(c); }
        function _knownConstUnit(u) {
            return _PARSER.knownConstUnit(u, {
                unitDefs: CALC_UNITS,
                fxRates: (STATE.fx && STATE.fx.rates) || {},
            });
        }
        function _evalConstNumeric(c) { // [EN] callback for func-const args — stays in app (uses full eval)
            if (_isFuncConst(c)) return NaN;
            if (typeof c.value === 'number') return c.value;
            var r = evalCalcExpression(String(c.value));
            return r && typeof r.value === 'number' && isFinite(r.value) ? r.value : NaN;
        }
        var _isDateUnit = _PARSER.isDateUnit; // notatnik — tokeny dat vs auto-jednostki

        /* ============================================================
           [EN] Waluty — „12 zł + 20 eur", „20 eur na zł" (kursy NBP, offline z cache)
           ============================================================ */
        // Aliasy → kod ISO. Kody z NBP (np. CZK) dochodzą dynamicznie z pobranych kursów.
        // UWAGA: NIE mapujemy „funt" na GBP — „funt" to już jednostka masy.
        var FX_TTL_MS = 6 * 3600 * 1000; // 6 h — po tym czasie odśwież w tle

        function _currencyTokenMap() {
            return _PARSER.currencyTokenMap((STATE.fx && STATE.fx.rates) || {});
        }
        function _currencyDisplay(code) {
            return _PARSER.currencyDisplay(code, {
                currencyCompactSymbols: !(STATE.settings && STATE.settings.currencyCompactSymbols === false),
            });
        }
        function _fxReady() { return STATE.fx.rates && Object.keys(STATE.fx.rates).length > 1; }
        function _fxFresh() { return STATE.fx.ts && (Date.now() - STATE.fx.ts) < FX_TTL_MS; }

        function _currencyTokenRe() {
            return _PARSER.currencyTokenRe(_currencyTokenMap());
        }
        function _inputHasCurrency(raw) {
            return _PARSER.hasCurrencyInInput(raw, { fxRates: (STATE.fx && STATE.fx.rates) || {} });
        }

        function resolveCalcCurrency(raw) {
            return _PARSER.resolveCurrencyExpression(raw, {
                fxRates: (STATE.fx && STATE.fx.rates) || {},
                fxReady: _fxReady(),
                defaultCurrency: (STATE.settings && STATE.settings.defaultCurrency) || 'PLN',
                currencyCompactSymbols: !(STATE.settings && STATE.settings.currencyCompactSymbols === false),
            });
        }

        // ── Dwa silniki kursów ──────────────────────────────────────────
        // Oba normalizują do tej SAMEJ osi co reszta kodu: rates[CODE] = ile PLN
        // za 1 jednostkę waluty (PLN:1). Dzięki temu resolveCalcCurrency jest wspólne.
        //
        //   • NBP (api.nbp.pl, tabela A, kursy średnie) — oficjalny polski kurs.
        //   • Frankfurter (api.frankfurter.app, dane EBC) — szeroki, „europejski".
        //
        // Tryb (STATE.settings.fxEngine):
        //   'auto'        → NBP priorytet dla par z PLN; Frankfurter dopełnia braki
        //                   i jest siatką bezpieczeństwa (merge, NBP wygrywa kolizje).
        //   'nbp'         → tylko NBP.
        //   'frankfurter' → Frankfurter priorytet, NBP jako backup (jak w pomyśle z wycinka).

        // NBP → { rates, date }. rates[CODE] = PLN za 1 jednostkę.
        function _fetchNbp() {
            return fetch('https://api.nbp.pl/api/exchangerates/tables/A?format=json')
                .then(function(r) { if (!r.ok) throw new Error('NBP HTTP ' + r.status); return r.json(); })
                .then(function(data) {
                    var table = data && data[0];
                    if (!table || !table.rates) throw new Error('NBP bad-data');
                    var rates = { PLN: 1 };
                    table.rates.forEach(function(x) { rates[x.code] = x.mid; });
                    return { rates: rates, date: table.effectiveDate || null };
                });
        }
        // Frankfurter → { rates, date }. API zwraca „X za 1 PLN", więc odwracamy na „PLN za 1 X".
        // Kanoniczny host to api.frankfurter.dev (stary api.frankfurter.app bywa niedostępny/bez CORS).
        function _fetchFrankfurter() {
            return fetch('https://api.frankfurter.dev/v1/latest?base=PLN')
                .then(function(r) { if (!r.ok) throw new Error('FR HTTP ' + r.status); return r.json(); })
                .then(function(data) {
                    if (!data || !data.rates) throw new Error('FR bad-data');
                    var rates = { PLN: 1 };
                    Object.keys(data.rates).forEach(function(code) {
                        var v = data.rates[code];
                        if (v > 0) rates[code] = 1 / v; // PLN za 1 jednostkę
                    });
                    return { rates: rates, date: data.date || null };
                });
        }

        function _commitFxRates(rates, date, source) {
            STATE.fx.rates = rates;
            STATE.fx.ts = Date.now();
            STATE.fx.date = date || null;
            STATE.fx.source = source;
            STATE.fx.error = null;
            try { localStorage.setItem(STORAGE_KEYS.fxRates, JSON.stringify({ rates: rates, ts: STATE.fx.ts, date: STATE.fx.date, source: source })); } catch (e) {}
        }

        // Pobranie kursów wg wybranego silnika. Cache + fallback offline.
        function loadFxRates() {
            if (STATE.fx.loading) return;
            if (typeof fetch !== 'function') { STATE.fx.error = 'no-fetch'; return; }
            STATE.fx.loading = true; STATE.fx.error = null;
            STATE.fx.lastTry = Date.now(); // [EN] Throttle anchor — ensureFxRates skips retry right after failure
            var mode = (STATE.settings && STATE.settings.fxEngine) || 'auto';

            function done() {
                STATE.fx.loading = false;
                // [EN] Defer liveEval — sync chain loadFx→done→liveEval→loadFx zatyka wątek (np. 50eur bez cache).
                try { document.dispatchEvent(new CustomEvent('matm0-fx-updated')); } catch (e) {}
                requestAnimationFrame(function() {
                    if (typeof liveEval === 'function') liveEval();
                });
            }
            function fail(err) { STATE.fx.error = (err && err.message) || 'fetch-error'; }

            var backup = !(STATE.settings && STATE.settings.fxBackup === false); // domyślnie wł.
            var job;
            if (mode === 'nbp') {
                // NBP główny; gdy padnie i backup wł. — dobierz z Frankfurtera.
                job = _fetchNbp().then(function(n) { _commitFxRates(n.rates, n.date, 'nbp'); });
                if (backup) job = job.catch(function() { return _fetchFrankfurter().then(function(f) { _commitFxRates(f.rates, f.date, 'frankfurter'); }); });
            } else if (mode === 'frankfurter') {
                // Frankfurter główny; gdy padnie i backup wł. — NBP jako koło ratunkowe.
                job = _fetchFrankfurter().then(function(f) { _commitFxRates(f.rates, f.date, 'frankfurter'); });
                if (backup) job = job.catch(function() { return _fetchNbp().then(function(n) { _commitFxRates(n.rates, n.date, 'nbp'); }); });
            } else {
                // auto: oba równolegle, NBP wygrywa kolizje, Frankfurter dopełnia braki.
                job = Promise.allSettled([_fetchNbp(), _fetchFrankfurter()]).then(function(res) {
                    var nbp = res[0].status === 'fulfilled' ? res[0].value : null;
                    var fr  = res[1].status === 'fulfilled' ? res[1].value : null;
                    if (!nbp && !fr) throw new Error('both-failed');
                    if (nbp && fr) {
                        var merged = {};
                        Object.keys(fr.rates).forEach(function(c) { merged[c] = fr.rates[c]; });
                        Object.keys(nbp.rates).forEach(function(c) { merged[c] = nbp.rates[c]; }); // NBP nadpisuje
                        _commitFxRates(merged, nbp.date || fr.date, 'merge');
                    } else if (nbp) {
                        _commitFxRates(nbp.rates, nbp.date, 'nbp');
                    } else {
                        _commitFxRates(fr.rates, fr.date, 'frankfurter');
                    }
                });
            }
            job.catch(fail).then(done);
        }

        // Etykieta źródła kursów do UI (status, modal).
        function fxSourceLabel(src) {
            if (src === 'nbp') return 'NBP';
            if (src === 'frankfurter') return 'Frankfurter (EBC)';
            if (src === 'merge') return 'NBP + Frankfurter';
            if (src === 'cache') return 'cache (offline)';
            return '—';
        }
        function _formatFxDatePl(iso) { // [EN] NBP/Frankfurter ISO → DD.MM.YYYY for PL UI
            if (!iso) return '';
            var m = String(iso).match(/^(\d{4})-(\d{2})-(\d{2})/);
            return m ? (m[3] + '.' + m[2] + '.' + m[1]) : String(iso);
        }
        function formatFxMeta() { // [EN] FX source + date for ≈ hint (cursor-hint)
            if (!_fxReady()) return '';
            var src = fxSourceLabel(STATE.fx.source);
            var date = _formatFxDatePl(STATE.fx.date);
            return src + (date ? ' · ' + date : '');
        }
        // Kurs (≈) tylko gdy naprawdę coś przeliczono: w grze ≥ 2 waluty (wejście ∪ wynik).
        // „1000 zł + vat" czy „pit 90000" nie dotykają kursów — wcześniej i tak dostawały ≈.
        function _resultUsedFx(res, rawExpr) {
            if (!_PARSER.currencyCodesInInput) return true;
            var fxOpts = { fxRates: (STATE.fx && STATE.fx.rates) || {} };
            var codes = _PARSER.currencyCodesInInput(rawExpr, fxOpts).slice();
            if (res.kind === 'money' && res.unit) {
                var rc = _PARSER.currencyCodeOfUnit(res.unit, fxOpts);
                if (!rc) return true;                 // etykieta niejednoznaczna („kr") — zostaw ≈
                if (codes.indexOf(rc) < 0) codes.push(rc);
            }
            if (!codes.length && res.kind === 'money') {
                // kwota bez waluty w wejściu („pit 90000") — wynik w walucie domyślnej, bez kursu
                return false;
            }
            return codes.length > 1;
        }
        function _fxMetaForResult(res, rawExpr) {
            if (!res || res.pendingFx) return '';
            if (res.value === null && res.text == null) return '';
            if (res.kind !== 'money' && !_inputHasCurrency(rawExpr)) return '';
            if (!_resultUsedFx(res, rawExpr)) return '';
            return formatFxMeta();
        }
        // Pobierz gdy trzeba: brak kursów lub przeterminowane (i nie trwa już pobieranie).
        var FX_RETRY_MS = 10 * 1000; // [EN] Po nieudanym fetchu nie ponawiaj częściej niż co 10 s (anty-pętla przy offline/CSP)
        function ensureFxRates() {
            if (STATE.fx.loading) return;
            if (_fxReady() && _fxFresh()) return;
            if (STATE.fx.error && STATE.fx.lastTry && (Date.now() - STATE.fx.lastTry) < FX_RETRY_MS) return;
            loadFxRates();
        }

        // ── Limity wpisywania (jak zaawansowane kalkulatory: Samsung ~15, tu więcej dzięki BigInt) ──
        var CALC_MAX_DIGITS_BIGINT = 30; // [EN] +, −, ×, () — dokładna ścieżka BigInt
        var CALC_MAX_DIGITS_FLOAT = 15;  // [EN] float / jednostki — sensowna precyzja JS
        var CALC_MAX_EXPR_CHARS = 240;   // [EN] całe wyrażenie (wklejka, historia)
        function _calcExprBigEligible(val) {
            return /^[\s0-9+\-*()×−]+$/.test(val) && /\d/.test(val);
        }
        function _calcMaxDigitsPerRun(val) {
            return _calcExprBigEligible(val) ? CALC_MAX_DIGITS_BIGINT : CALC_MAX_DIGITS_FLOAT;
        }
        function _calcDigitRunBounds(val, idx) {
            var start = Math.max(0, Math.min(idx, val.length - 1));
            if (!val.length || !/\d/.test(val.charAt(start))) {
                start = Math.min(idx, val.length);
                var end0 = start;
                while (start > 0 && /\d/.test(val.charAt(start - 1))) start--;
                while (end0 < val.length && /\d/.test(val.charAt(end0))) end0++;
                return { start: start, end: end0, len: end0 - start };
            }
            var end = start + 1;
            while (start > 0 && /\d/.test(val.charAt(start - 1))) start--;
            while (end < val.length && /\d/.test(val.charAt(end))) end++;
            return { start: start, end: end, len: end - start };
        }
        function clampCalcExprInput(val) {
            if (!val) return val;
            var maxD = _calcMaxDigitsPerRun(val);
            var re = new RegExp('\\d{' + (maxD + 1) + ',}', 'g');
            var out = val.replace(re, function(run) { return run.slice(0, maxD); });
            if (out.length > CALC_MAX_EXPR_CHARS) out = out.slice(0, CALC_MAX_EXPR_CHARS);
            return out;
        }
        // K18 — obcięcie nie może być ciche: wklejka „traciła” cyfry bez słowa, a cyfra z padu
        // po prostu nie wchodziła. Dymek mówi dlaczego; najwyżej raz na 3 s, żeby
        // przytrzymane „9” nie zasypało ekranu komunikatami.
        var _calcLimitNoticeAt = 0;
        function _calcLimitNotice(val, kind) {
            var now = Date.now();
            if (now - _calcLimitNoticeAt < 3000) return;
            _calcLimitNoticeAt = now;
            if (kind === 'chars') showToast('Działanie skrócone do ' + CALC_MAX_EXPR_CHARS + ' znaków', '');
            else showToast('Liczba może mieć najwyżej ' + _calcMaxDigitsPerRun(val) + ' cyfr — dalej tracimy dokładność', '');
        }
        function _calcClampReason(val) {
            if (!val) return null;
            if (new RegExp('\\d{' + (_calcMaxDigitsPerRun(val) + 1) + ',}').test(val)) return 'digits';
            return val.length > CALC_MAX_EXPR_CHARS ? 'chars' : null;
        }
        function _calcWouldExceedDigitLimit(val, start, end, ch) {
            if (!/^\d$/.test(ch)) return false;
            var next = val.slice(0, start) + ch + val.slice(end);
            if (next.length > CALC_MAX_EXPR_CHARS) return true;
            var run = _calcDigitRunBounds(next, start + ch.length - 1);
            return run.len > _calcMaxDigitsPerRun(next);
        }

        // ── Kanoniczny WYNIK silnika (pkt 1: spójność modelu wartości) ──
        // JEDEN kształt produkowany przez wszystkie ścieżki evalCalcExpression. Nadzbiór dawnych
        // kluczy (value/unit/text/error + przelotki pendingFx/big/bigStr), żeby NIC u callerów nie
        // pękło. Dokłada:
        //   • kind  — typ wartości: number | duration | clock | date | money | physical | null
        //   • exact — czy wyświetlana forma jest DOKŁADNA (false = stratne zaokrąglenie; baza pod
        //             sygnał „≈", [[A2]]). UWAGA: czyszczenie szumu float (toPrecision) zostaje exact.
        // Docelowo to zalążek „typowanej wielkości" — patrz project_kalkulator_unified_engine_direction.
        function makeVal(o) {
            o = o || {};
            return {
                value: o.value == null ? null : o.value,
                unit: o.unit == null ? null : o.unit,
                text: o.text == null ? null : o.text,
                error: o.error == null ? null : o.error,
                kind: o.kind || null,
                exact: o.exact !== false,
                exactText: o.exactText != null ? o.exactText : null,  // dokładna wartość „z czego" zaokrąglono (≈)
                preciseValue: o.preciseValue != null ? o.preciseValue : null, // [EN] przed zaokr. waluty do groszy — hint ≈
                pendingFx: !!o.pendingFx,
                big: !!o.big,
                bigStr: o.bigStr != null ? o.bigStr : null,
                explain: o.explain || null, // { title, rows: [[etykieta, kwota]] } — rozpisanie pod wynikiem (PIT/pensja); { title, steps } — MATM0_STEPS
                _debugCode: o._debugCode != null ? o._debugCode : null, // [EN] tylko gdy opts.debug w evaluate
                _debugDetail: o._debugDetail != null ? o._debugDetail : null
            };
        }
        function _parserEvaluateOpts(extra) { // [EN] faza 5 — opts dla MATM0_PARSER.evaluate
            extra = extra || {};
            return {
                firstUnitWins: !!extra.firstUnitWins,
                keepWorkCurrency: !!extra.keepWorkCurrency,
                fxRates: (STATE.fx && STATE.fx.rates) || {},
                fxReady: _fxReady(),
                defaultCurrency: (STATE.settings && STATE.settings.defaultCurrency) || 'PLN',
                currencyCompactSymbols: !(STATE.settings && STATE.settings.currencyCompactSymbols === false),
                constants: STATE.constants,
                lastAnswer: STATE.calc.ans,
                evalConstNumeric: _evalConstNumeric,
                unitDefs: CALC_UNITS,
                unitDisplay: CALC_UNIT_DISPLAY,
                unitNamesRe: _UNIT_NAMES_RE,
                defaultUnits: (STATE.settings && STATE.settings.defaultUnits) || {},
                readbackUnit: extra.readbackUnit || null,
                debug: !!extra.debug,
            };
        }
        function _syncCalcStateFromResult(r) { // [EN] STATE.calc — jak dawny evalCalcExpression per ścieżka
            if (!r || r.pendingFx) return;
            if (r._stateClear) { STATE.calc.lastResult = null; STATE.calc.lastUnit = null; return; }
            if (r.big) { STATE.calc.lastResult = r.bigStr; STATE.calc.lastUnit = null; return; }
            if (Object.prototype.hasOwnProperty.call(r, 'value')) {
                STATE.calc.lastResult = r.value;
                STATE.calc.lastUnit = r.unit != null ? r.unit : null;
            }
        }
        function evalCalcExpression(raw, opts) {
            opts = opts || {};
            var original = String(raw || '').trim();
            var stepsApi = window.MATM0_STEPS;
            var stepsRes = stepsApi ? stepsApi.run(original) : null; // [EN] „rozwiąż …”, „uprość …”, „kroki …”
            if (stepsRes) return makeVal(stepsRes);
            var r = _PARSER.evaluate(original, _parserEvaluateOpts(opts));
            if (!r) return makeVal({});
            // [EN] gołe „2x + 3 = 7” — tylko gdy parser nic z tego nie zrobił
            if (stepsApi && r.value == null && r.text == null && !r.pendingFx) {
                var bareSteps = stepsApi.runBare(original);
                if (bareSteps) return makeVal(bareSteps);
            }
            // [EN] opts.preview — ewaluacja tylko na PODGLĄD (B3): nie dotykaj STATE.calc
            // (ans/lastResult), bo user jeszcze nie zaakceptował interpretacji.
            if (!opts.preview) _syncCalcStateFromResult(r);
            return makeVal(r);
        }

        function formatCalcResult(res) {
            if (!res) return '';
            if (res.text != null) return res.text; // wynik daty/czasu
            if (res.value === null) return '';
            var money = res.kind === 'money' || _isCurrencyDisplayUnit(res.unit);
            var str = money ? formatMoneyNumber(res.value) : formatLocaleNumber(res.value, 6);
            if (res.unit) str += ' ' + inflectDisplayUnit(res.value, res.unit);
            return str;
        }
        function _calcEqualsExprText(res) { // [EN] pole po = — sama liczba (+ j.m.), nie 100%= ani daty tekstowe z display
            if (!res || res.pendingFx) return null;
            if (res.big) return res.text || res.bigStr || null;
            if (res.value === null) {
                if (res.text == null) return null;
                return String(res.text).replace(/\n/g, ' ').trim();
            }
            var money = res.kind === 'money' || _isCurrencyDisplayUnit(res.unit);
            var str = money ? formatMoneyNumber(res.value) : formatLocaleNumber(res.value, 6);
            if (res.unit) str += '\u202f' + inflectDisplayUnit(res.value, res.unit);
            return str.replace(/\n/g, ' ').trim();
        }
        function _formatFxHintValue(v, unit) { // [EN] 6 miejsc — precyzja kursu, bez szumu float i bez groszy z ekranu
            if (!isFinite(v)) return null;
            var cleaned = parseFloat(Number(v).toPrecision(12));
            var str = formatLocaleNumber(cleaned, 6);
            str = str.replace(/(\,\d*?)0+$/, '$1').replace(/\,$/, ''); // obetnij końcowe zera po przecinku
            if (unit) str += '\u202f' + inflectDisplayUnit(cleaned, unit);
            return str;
        }
        function _hintResultText(res) { // [EN] Dolna linia dymka ≈ — kurs dokładny, nie zaokr. do 2 miejsc
            if (!res) return null;
            if (res.text != null) return res.text;
            if (res.preciseValue != null && isFinite(res.preciseValue)) {
                return _formatFxHintValue(res.preciseValue, res.unit);
            }
            if (res.exactText) return res.exactText;
            if (res.value === null || !isFinite(res.value)) return null;
            if (res.kind === 'money') return _formatFxHintValue(res.value, res.unit);
            var str = formatLocaleNumber(res.value, 10);
            if (res.unit) str += '\u202f' + inflectDisplayUnit(res.value, res.unit);
            return str;
        }
        function buildCopyFormats(res, expr) { // [EN] T1-3 — plain / withUnit / expression for copy menu
            if (!res || res.pendingFx) return null;
            if (res.text != null) {
                var ex0 = String(expr || '').trim();
                var t = String(res.text).replace(/\n/g, ' ').trim();
                return { plain: t, withUnit: t, expression: ex0 ? (ex0 + ' = ' + t) : t };
            }
            if (res.big) {
                var bt = res.text || res.bigStr || '';
                var exB = String(expr || '').trim();
                return {
                    plain: res.bigStr || bt,
                    withUnit: bt,
                    expression: exB ? (exB + ' = ' + bt) : ('= ' + bt),
                };
            }
            if (res.value === null) return null;
            var display = formatCalcResult(res);
            var money = res.kind === 'money' || _isCurrencyDisplayUnit(res.unit);
            var plain = money ? formatMoneyNumber(res.value) : formatLocaleNumber(res.value, 6);
            var ex = String(expr || '').trim();
            return {
                plain: plain,
                withUnit: display,
                expression: ex ? (ex + ' = ' + display) : ('= ' + display),
            };
        }
        var _lastCopyFormats = null;
        var _calcCopyMenu = null;
        function _calcCopyFormatsNow() { // [EN] live or cached formats for result row gestures
            if (_lastCopyFormats) return _lastCopyFormats;
            if (!calcExpr) return null;
            return buildCopyFormats(evalCalcExpression(calcExpr.value), calcExpr.value);
        }
        function _hideCalcCopyMenu() {
            if (_calcCopyMenu) _calcCopyMenu.hidden = true;
        }
        function _ensureCalcCopyMenu() {
            if (_calcCopyMenu) return;
            _calcCopyMenu = document.createElement('div');
            _calcCopyMenu.className = 'calc-copy-menu np-ctx-menu';
            _calcCopyMenu.hidden = true;
            _calcCopyMenu.setAttribute('role', 'menu');
            _calcCopyMenu.setAttribute('aria-label', 'Format kopiowania');
            document.body.appendChild(_calcCopyMenu);
            document.addEventListener('pointerdown', function(e) {
                if (!_calcCopyMenu || _calcCopyMenu.hidden) return;
                if (!_calcCopyMenu.contains(e.target)) _hideCalcCopyMenu();
            });
            document.addEventListener('keydown', function(e) {
                if (e.key === 'Escape') _hideCalcCopyMenu();
            });
        }
        function _showCalcCopyMenu(clientX, clientY, fm) {
            _ensureCalcCopyMenu();
            if (!_calcCopyMenu || !fm) return;
            var items = [];
            if (fm.plain && fm.withUnit && fm.plain !== fm.withUnit) {
                items.push({ key: 'plain', label: 'Sama liczba', text: fm.plain });
            }
            if (fm.withUnit) items.push({ key: 'withUnit', label: 'Z jednostką', text: fm.withUnit });
            if (fm.expression && fm.expression !== fm.withUnit && fm.expression !== fm.plain) {
                items.push({ key: 'expression', label: 'Wyrażenie = wynik', text: fm.expression });
            }
            if (!items.length) return;
            // K26 — na telefonie wynik często idzie dalej (Wiadomości, mail): „Udostępnij…”.
            if (typeof navigator.share === 'function') {
                items.push({ key: 'share', label: 'Udostępnij…', text: fm.expression || fm.withUnit || fm.plain, share: true });
            }
            _calcCopyMenu.replaceChildren();
            items.forEach(function(it) {
                var btn = document.createElement('button');
                btn.type = 'button';
                btn.className = 'np-ctx-btn calc-copy-menu-btn';
                btn.setAttribute('role', 'menuitem');
                btn.textContent = it.label;
                btn.title = it.text;
                btn.addEventListener('click', function(e) {
                    e.preventDefault();
                    e.stopPropagation();
                    _hideCalcCopyMenu();
                    if (it.share) {
                        navigator.share({ text: it.text }).catch(function() {});
                        return;
                    }
                    copyText(it.text).then(function() { _toastCopied(it.text); })
                        .catch(function() { showToast('Nie udało się skopiować', 'error'); });
                });
                _calcCopyMenu.appendChild(btn);
            });
            _calcCopyMenu.hidden = false;
            _calcCopyMenu.style.left = '0';
            _calcCopyMenu.style.top = '0';
            var rect = _calcCopyMenu.getBoundingClientRect();
            var vw = window.innerWidth, vh = window.innerHeight;
            var left = Math.min(Math.max(8, clientX), vw - rect.width - 8);
            var top = Math.min(Math.max(8, clientY), vh - rect.height - 8);
            _calcCopyMenu.style.left = left + 'px';
            _calcCopyMenu.style.top = top + 'px';
        }
        function bindCalcResultCopy(el) { // [EN] tap = withUnit; long-press = menu formatów (T1-3)
            if (!el) return;
            var timer = null, longFired = false, lastPtr = 'mouse';
            function clearTimer() { if (timer) clearTimeout(timer); timer = null; }
            // K26 — prawy klawisz otwiera to samo menu formatów (palcem: przytrzymanie niżej).
            el.addEventListener('contextmenu', function(e) {
                e.preventDefault();
                if (lastPtr === 'touch' || lastPtr === 'pen') return;
                var fm = _calcCopyFormatsNow();
                if (fm) _showCalcCopyMenu(e.clientX, e.clientY, fm);
            });
            el.addEventListener('pointerdown', function(e) {
                lastPtr = e.pointerType;
                if (e.button !== 0) return;
                longFired = false;
                clearTimer();
                timer = setTimeout(function() {
                    var fm = _calcCopyFormatsNow();
                    if (!fm) return;
                    longFired = true;
                    el.dataset.longPressed = 'true';
                    hapticTap(35);
                    _showCalcCopyMenu(e.clientX, e.clientY, fm);
                }, 550);
            });
            ['pointerup', 'pointercancel', 'pointerleave'].forEach(function(ev) {
                el.addEventListener(ev, clearTimer);
            });
            el.addEventListener('click', function(e) {
                if (longFired || el.dataset.longPressed === 'true') {
                    if (longFired) { e.preventDefault(); e.stopPropagation(); }
                    setTimeout(function() { delete el.dataset.longPressed; longFired = false; }, 0);
                    return;
                }
                var fm = _calcCopyFormatsNow();
                if (!fm || !fm.withUnit) return;
                e.preventDefault();
                copyText(fm.withUnit).then(function() { _toastCopied(fm.withUnit); })
                    .catch(function() { showToast('Nie udało się skopiować', 'error'); });
            });
        }
        var _emptySuggestTimer = null;
        var _emptySuggestSlowTimer = null;
        /* [EN] DWA PROGI zamiast jednego.
           Stare 300 ms dla wszystkiego oznaczało, że przy normalnym tempie pisania
           (~220 ms/znak) timer resetował się przy każdym znaku i podpowiedź nie
           pojawiała się NIGDY — widać ją było tylko przy przypadkowej pauzie.
           - podpowiedź DO KLIKNIĘCIA („czy chodziło o…", „rozumiem to jako…") jest
             warta pokazania szybko: mieści się między znakami,
           - „Nie rozumiem…" niczego nie poprawia jednym tapnięciem, więc czeka
             dłużej — ma się pojawić, gdy ktoś UTKNĄŁ, a nie przerywać pisanie. */
        var EMPTY_SUGGEST_MS_ACTION = 140;
        var EMPTY_SUGGEST_MS_UNKNOWN = 450;
        function _clearEmptySuggestTimers() {
            clearTimeout(_emptySuggestTimer);
            clearTimeout(_emptySuggestSlowTimer);
        }
        var _liveHintBubbleTimer = null;
        var _calcAssistBubbleKind = null; // [EN] 'live' | 'fuzzy' | 'intent' | 'unknown' — mobile cursor-hint assist
        // [EN] Dymki „podpowiedzi przy pustym wyniku". MUSZĄ zniknąć w chwili, gdy
        // wyrażenie zaczyna się liczyć — inaczej „Nie rozumiem…" wisi nad poprawnym
        // wynikiem aż do własnego autoHide (6 s) i myli użytkownika.
        // Wyliczanie rodzajów było powtórzone w 3 miejscach i przy dodaniu 'unknown'
        // jedno z nich zostało nieuzupełnione — stąd ten helper.
        function _isEmptySuggestBubble(k) {
            return k === 'fuzzy' || k === 'intent' || k === 'unknown';
        }
        var _assistLayoutRaf = 0;

        function _calcAssistWide() { // [EN] desktop assist UI (chips + AC dropdown) ≥600px
            if (_calcSentence()) return true; // tryb zdania: chipy w ekraniku także na telefonie (miejsce jest)
            var vv = window.visualViewport;
            return vv ? vv.width >= 600 : window.innerWidth >= 600;
        }

        function _calcAssistAnchor() {
            return calcExpr ? calcExpr.closest('.calc-expr-wrap') : null;
        }

        function _hideCalcAssistBubble() {
            if (typeof _npHintCtl !== 'undefined' && _npHintCtl && _npHintCtl.hideHint) _npHintCtl.hideHint();
            _calcAssistBubbleKind = null;
        }

        function _cancelLiveHintBubble() {
            clearTimeout(_liveHintBubbleTimer);
            _liveHintBubbleTimer = null;
        }

        // [EN] Telefon (tryb z klawiaturą): podpowiedzi W panelu zamiast dymka — dymek kotwiczył nad polem
        // wyrażenia, czyli nad kartą, i zasłaniał nagłówek, a „+ 90 dni” nie dało się stuknąć.
        // Miejsce: rząd pod wyrażeniem, gdy jest wolny pas; inaczej obok krótkiego wyrażenia (z lewej);
        // gdy nie ma ani tego, ani tego — ukryte. Absolutnie, więc nie rusza dopasowania wyniku.
        var _inlineHintKind = null; // 'live' | rodzaj podpowiedzi „Czy chodziło o…” | null
        var _inlineHintCtx = null;
        var _INLINE_CHIP_H = 28;
        function _showInlineHint(kind, fill) {
            if (!calcLiveHint) return;
            calcLiveHint.replaceChildren();
            fill(calcLiveHint);
            calcLiveHint.classList.add('is-inline');
            calcLiveHint.hidden = false;
            _inlineHintKind = kind;
            var disp = calcLiveHint.closest('.calc-display');
            if (disp) disp.classList.add('has-inline-hint');
            _placeInlineHint();
        }
        function _hideInlineHint() {
            _inlineHintKind = null;
            if (!calcLiveHint || !calcLiveHint.classList.contains('is-inline')) return;
            calcLiveHint.hidden = true;
            calcLiveHint.replaceChildren();
            calcLiveHint.classList.remove('is-inline', 'is-noroom', 'is-beside', 'can-scroll');
            var disp = calcLiveHint.closest('.calc-display');
            if (disp) disp.classList.remove('has-inline-hint');
        }
        function _placeInlineHint() {
            if (!calcLiveHint || calcLiveHint.hidden || !calcLiveHint.classList.contains('is-inline') || !calcExpr || !calcResult) return;
            var disp = calcLiveHint.closest('.calc-display'), wrap = calcExpr.parentElement, row = calcResult.closest('.calc-result-row');
            if (!disp || !wrap || !row) return;
            calcLiveHint.classList.remove('is-noroom', 'is-beside');
            var d = disp.getBoundingClientRect(), w = wrap.getBoundingClientRect(), r = row.getBoundingClientRect();
            var cs = getComputedStyle(calcExpr);
            var fs = parseFloat(cs.fontSize) || 16;
            var lh = parseFloat(cs.lineHeight) || fs * 1.3;
            var padT = parseFloat(cs.paddingTop) || 0;
            var padX = (parseFloat(cs.paddingLeft) || 0) + (parseFloat(cs.paddingRight) || 0);
            // [EN] Linie z szerokości tekstu, nie ze scrollHeight — pole ma min-height 44 px, więc 1 linia „wyglądała” na 2.
            if (!_inlineHintCtx) _inlineHintCtx = document.createElement('canvas').getContext('2d');
            _inlineHintCtx.font = cs.fontStyle + ' ' + cs.fontWeight + ' ' + cs.fontSize + ' ' + cs.fontFamily;
            var tw = _inlineHintCtx.measureText(calcExpr.value).width + (parseFloat(cs.letterSpacing) || 0) * calcExpr.value.length;
            var lines = Math.max(1, Math.ceil(tw / Math.max(1, w.width - padX)));
            var textBottom = w.top + Math.min(padT + lines * lh, w.height);
            var set = function(top, left, width) { // top/left od krawędzi wewnętrznej panelu (bez ramki)
                calcLiveHint.style.setProperty('--lh-top', Math.round(top - disp.clientTop) + 'px');
                calcLiveHint.style.setProperty('--lh-left', Math.round(left - disp.clientLeft) + 'px');
                calcLiveHint.style.setProperty('--lh-w', Math.max(0, Math.round(width)) + 'px');
                calcLiveHint.classList.toggle('can-scroll', calcLiveHint.scrollWidth > calcLiveHint.clientWidth + 1);
            };
            if (r.top - textBottom >= _INLINE_CHIP_H + 4) { // wolny pas pod wyrażeniem → pełny rząd
                set(textBottom - d.top + 2, w.left - d.left, w.width);
                return;
            }
            if (lines === 1 && calcExpr.value) { // obok wyrażenia: lewa, wolna część wiersza (wyrażenie stoi z prawej)
                var free = w.width - tw - padX - 12;
                var firstChip = calcLiveHint.firstElementChild; // krótki chip („To pensja?”) mieści się w mniejszej szczelinie
                var need = Math.min(96, firstChip ? firstChip.offsetWidth + 4 : 96);
                if (free >= need) {
                    calcLiveHint.classList.add('is-beside');
                    set(w.top - d.top + padT + (lh - _INLINE_CHIP_H) / 2, w.left - d.left, free);
                    return;
                }
            }
            calcLiveHint.classList.add('is-noroom');
        }

        function _calcAssistExtraPx() { // T4-17/19 — dodatkowa wysokość display przy hint/suggest (tylko desktop)
            if (!_calcAssistWide()) return 0;
            var px = 0;
            if (calcLiveHint && !calcLiveHint.hidden) px += Math.max(28, calcLiveHint.offsetHeight || 0);
            if (calcEmptySuggest && !calcEmptySuggest.hidden) px += Math.max(20, calcEmptySuggest.offsetHeight || 0);
            if (calcExplain && !calcExplain.hidden) px += calcExplain.offsetHeight || 0;
            return px;
        }

        function _scheduleAssistLayout(force) { // [EN] reflow display budget after assist rows show/hide
            if (!_calcAssistWide()) return;
            if (!force && !(STATE.settings && (STATE.settings.standardLiveHint || STATE.settings.suggestOnEmpty))) return;
            if (!_usesCalcFlexSplit()) return;
            if (_assistLayoutRaf) cancelAnimationFrame(_assistLayoutRaf);
            _assistLayoutRaf = requestAnimationFrame(function () {
                _assistLayoutRaf = 0;
                fitCalcLayout();
            });
        }

        function _makeLiveHintChip(c) {
            var btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'calc-hint-chip' + (c.replace != null ? ' calc-hint-chip--suggest' : ''); // długi podpis → wielokropek, nie wyjazd za ekran
            btn.textContent = c.label || c;
            if (c.title) { btn.title = c.title; btn.setAttribute('aria-label', c.title); }
            btn.addEventListener('mousedown', function (e) { e.preventDefault(); }); // fokus zostaje w polu
            btn.addEventListener('click', function () {
                if (!calcExpr) return;
                if (c.replace != null) { // chip „Jako pensja / Jako VAT” podmienia całe wyrażenie
                    calcExpr.value = c.replace;
                    try { calcExpr.setSelectionRange(c.replace.length, c.replace.length); } catch (_e) { /* pole bez zaznaczenia */ }
                } else {
                    insertAtCursor(calcExpr, c.insert != null ? c.insert : (' ' + c));
                }
                liveEval();
            });
            return btn;
        }
        function updateCalcLiveHint() {
            _cancelLiveHintBubble();
            if (!calcLiveHint) return;
            if (!(STATE.settings && STATE.settings.standardLiveHint)) {
                calcLiveHint.hidden = true;
                if (_calcAssistBubbleKind === 'live') _hideCalcAssistBubble();
                _scheduleAssistLayout();
                return;
            }
            var HINT = window.MATM0_HINT;
            if (!HINT || typeof HINT.getLiveHints !== 'function') {
                calcLiveHint.hidden = true;
                if (_calcAssistBubbleKind === 'live') _hideCalcAssistBubble();
                _scheduleAssistLayout();
                return;
            }
            var chips = HINT.getLiveHints(calcExpr ? calcExpr.value : '');

            if (!_calcAssistWide()) { // telefon, klawisze — chipy w panelu (_showInlineHint), nie dymek nad kartą
                if (_calcAssistBubbleKind === 'live') _hideCalcAssistBubble();
                if (_inlineHintKind && _inlineHintKind !== 'live') return; // „Czy chodziło o…” ma pierwszeństwo
                if (!chips.length) { if (_inlineHintKind === 'live') _hideInlineHint(); return; }
                _showInlineHint('live', function(box) { chips.forEach(function(c) { box.appendChild(_makeLiveHintChip(c)); }); });
                return;
            }
            _hideInlineHint();

            if (_calcAssistBubbleKind) _hideCalcAssistBubble();
            if (!chips.length) { calcLiveHint.hidden = true; calcLiveHint.replaceChildren(); _scheduleAssistLayout(); return; }
            calcLiveHint.replaceChildren();
            chips.forEach(function (c) { calcLiveHint.appendChild(_makeLiveHintChip(c)); });
            calcLiveHint.hidden = false;
            _scheduleAssistLayout();
        }

        /* [EN] „Nie rozumiem” — ostatnia deska ratunku, gdy ani normalizeIntent (B3),
           ani fuzzySuggest (A) nic nie podpowiedzą. Wcześniej użytkownik dostawał
           w takiej sytuacji CISZĘ i mylące „0” w polu wyniku, więc nie miał jak się
           domyślić, które słowo rozwaliło wyrażenie. Tu wskazujemy pierwszy wyraz
           spoza słownika silnika; gdy takiego nie ma — mówimy to wprost. */
        var _calcKnownWordsCache = null;
        var _CALC_FUNC_WORDS = ['sin','cos','tan','asin','acos','atan','sinh','cosh','tanh',
            'cot','csc','sqrt','abs','log','ln','exp','floor','ceil','round','pi','e','x',
            'sum','suma','min','max','avg','mean',
            'sind','cosd','tand','asind','acosd','atand',
            'tg','ctg','arcsin','arccos','arctg','arctan','mod'];
        var _CALC_KEYWORDS = [
            // łączniki i przyimki, na których stoi składnia PL/EN
            'na','do','w','we','z','ze','od','za','i','oraz','a','to','in','of','at','on','off','per',
            // pytania i wypełniacze
            'ile','co','ktora','ktory','jaka','jaki','jest','sa','to','ans','czy','jak',
            // domeny: procenty, vat, czas, daty
            'procent','proc','vat','brutto','netto','podatek','stawka','tip','napiwek',
            'pit','liniowy','ryczalt','wspolnie','malzonkow','pensja','uop','wynagrodzenie','wyplata','reke',
            'znizki','znizka','rabat','rabatu','taniej','drozej','roznica','stosunek','ratio',
            'srednia','average','mean','suma','sum','power','root','pierwiastek','kwadrat',
            'teraz','dzis','dzisiaj','jutro','wczoraj','pojutrze','przedwczoraj',
            'now','today','tomorrow','yesterday','time','date','godzina','godzinie','minelo','minal',
            'przy','ppi','dpi','px','tys','tysiac','tysiace','mln','mio','mld','bln',
            // odmiana jednostek czasu — bez niej wina spadała na „dniach” zamiast na
            // faktycznie nieznane słowo w zdaniu
            'dni','dnia','dniach','dniami','doby','dob','dobie',
            'godzin','godzinach','godzinami','minut','minutach','sekund','sekundach',
            'tygodni','tygodniach','miesiac','miesiace','miesiecy','miesiacach',
            'lat','lata','latach','roku','rocznie','roczny',
            'spalanie','paliwo','trasa','koszt','cena','km',
            // parytet z Raycast 2.12 — słowa nowych komend (inaczej „Nie rozumiem” wini poprawne słowo)
            'napiwku','napiwkiem','split','podziel','osoby','osob','mniej','wiecej','decrease','increase','less','more',
            'konca','zostalo','pozostalo','left','remaining','until','since','tydzien','tygodnia','numer','week',
            'zaokraglij','najblizszej','nearest','cwiartki','polowki','dziesiatek','setek','tysiecy','miejsca','miejsc',
            'jako','as','ulamek','liczba','mieszana','improper','fraction','mixed',
            'hex','bin','oct','dec','systemie','system','base','binarnie','szesnastkowo',
            'tempo','tempie','pace','transfer','mbps','gbps','kbps','predkosc','swiatla','dzwieku','light','sound','speed',
            'stala','avogadra','plancka','boltzmanna','hz','nute','note','masa','molowa','molar','mass'
        ];
        function _calcKnownWords() {
            if (_calcKnownWordsCache) return _calcKnownWordsCache;
            var set = Object.create(null);
            var fold = (window.MATM0_PL_FOLD && window.MATM0_PL_FOLD.foldLower) ||
                function (s) { return String(s || '').toLowerCase(); };
            function add(w) { if (w) set[fold(w)] = true; }
            var D = window.MATM0_DATA || {};
            Object.keys(CALC_UNITS || {}).forEach(add);
            Object.keys(D.CUR_ALIAS || {}).forEach(add);
            Object.keys(D.PL_MONTHS || {}).forEach(add);
            (D.PL_WEEKDAYS || []).forEach(add);
            Object.keys(D.TZ_CITY || {}).forEach(add);
            _CALC_FUNC_WORDS.forEach(add);
            _CALC_KEYWORDS.forEach(add);
            _calcKnownWordsCache = set;
            return set;
        }
        function _explainNoResult(expr) {
            var raw = String(expr == null ? '' : expr).trim();
            if (!raw) return null;
            var fold = (window.MATM0_PL_FOLD && window.MATM0_PL_FOLD.foldLower) ||
                function (s) { return String(s || '').toLowerCase(); };
            var known = _calcKnownWords();
            // słownik żywy (kursy + stałe użytkownika) — poza cache, bo się zmienia
            var live = Object.create(null);
            Object.keys((STATE.fx && STATE.fx.rates) || {}).forEach(function (c) { live[fold(c)] = true; });
            (STATE.constants || []).forEach(function (c) {
                if (c && c.name) live[fold(c.name)] = true;
                if (c && c.unit) live[fold(c.unit)] = true;
            });
            var words = raw.match(/[A-Za-zÀ-ſ][A-Za-zÀ-ſ]*/g) || [];
            for (var i = 0; i < words.length; i++) {
                var w = fold(words[i]);
                if (w.length < 2) continue;                       // „w”, „z”, „x” — za krótkie, by winić
                if (known[w] || live[w]) continue;
                return 'Nie rozumiem słowa „' + words[i] + '”. Zobacz ściągę ⓘ';
            }
            return 'Nie rozumiem tego zapisu. Zobacz ściągę ⓘ';
        }
        function updateCalcEmptySuggest(res) {
            if (!calcEmptySuggest) return;
            _clearEmptySuggestTimers();
            if (!(STATE.settings && STATE.settings.suggestOnEmpty) || !calcExpr || !calcExpr.value.trim()) {
                _hideEmptySuggest();
                return;
            }
            if (!res || res.value !== null || res.text != null || res.pendingFx) {
                _hideEmptySuggest();
                return;
            }
            var exprSnap = calcExpr.value;
            // Etap 1 (szybki): czy mamy podpowiedź, którą da się KLIKNĄĆ? Jeśli tak —
            // pokazujemy od razu. Jeśli wyszło tylko „Nie rozumiem…", trzymamy ją
            // w ręku i czekamy, aż człowiek naprawdę przestanie pisać (etap 2).
            _emptySuggestTimer = setTimeout(function () {
                if (!calcExpr || calcExpr.value !== exprSnap) return;
                var sug = _buildEmptySuggest(exprSnap);
                if (!sug) { _hideEmptySuggest(); return; }
                if (sug.kind !== 'unknown') { _renderEmptySuggest(sug, exprSnap); return; }
                _emptySuggestSlowTimer = setTimeout(function () {
                    if (!calcExpr || calcExpr.value !== exprSnap) return;
                    _renderEmptySuggest(sug, exprSnap);
                }, EMPTY_SUGGEST_MS_UNKNOWN - EMPTY_SUGGEST_MS_ACTION);
            }, EMPTY_SUGGEST_MS_ACTION);
        }

        function _hideEmptySuggest() {
            if (calcEmptySuggest) calcEmptySuggest.hidden = true;
            if (_inlineHintKind && _inlineHintKind !== 'live') _hideInlineHint();
            if (_isEmptySuggestBubble(_calcAssistBubbleKind)) _hideCalcAssistBubble();
            _scheduleAssistLayout();
        }

        // Treść podpowiedzi → { label, applyValue, kind } albo null. Bez DOM-u, żeby
        // dało się ją policzyć wcześnie i pokazać później (dwa progi czasowe).
        function _buildEmptySuggest(exprSnap) {
            var HINT = window.MATM0_HINT;

            // [EN] Warstwa B / B3 — najpierw spróbuj ZROZUMIEĆ swobodne zdanie: znormalizuj
            // („ile to 5 plus 5" → „5 + 5") i POLICZ na podgląd. Pokaż tylko, gdy realnie
            // się liczy — zła interpretacja = brak podglądu, nigdy cichy błąd.
            if (HINT && typeof HINT.normalizeIntent === 'function') {
                var cand = HINT.normalizeIntent(exprSnap);
                if (cand && cand !== String(exprSnap).trim()) {
                    var pr = evalCalcExpression(cand, { preview: true });
                    if (pr && !pr.pendingFx && (pr.value !== null || pr.text != null)) {
                        var out = formatCalcResult(pr);
                        if (out) return { label: 'Rozumiem to jako: ' + cand + ' = ' + out, applyValue: cand, kind: 'intent' };
                    }
                }
            }
            // [EN] Fallback — korekta literówki znanej komendy (Warstwa A).
            if (HINT && typeof HINT.fuzzySuggest === 'function') {
                var sug = HINT.fuzzySuggest(exprSnap);
                if (sug) return { label: 'Czy chodziło o: ' + sug + '?', applyValue: sug, kind: 'fuzzy' };
            }
            // [EN] Ostatnia deska: powiedz WPROST, że nie rozumiemy (i czego).
            var expl = _explainNoResult(exprSnap);
            return expl ? { label: expl, applyValue: null, kind: 'unknown' } : null;
        }

        function _renderEmptySuggest(sug, exprSnap) {
            var label = sug.label, applyValue = sug.applyValue, kind = sug.kind;
            var apply = function () {
                if (kind === 'unknown') {   // nie ma czego podstawić — otwórz ściągę
                    ensureHelpSystem();
                    activeCommandTarget = 'calculator';
                    openCommandHelp();
                    return;
                }
                calcExpr.value = applyValue;
                _calcAssistBubbleKind = null;
                liveEval();
            };

            if (!_calcAssistWide()) { // telefon — jeden klikalny chip w panelu (to samo miejsce co chipy na żywo)
                calcEmptySuggest.hidden = true;
                _cancelLiveHintBubble();
                if (_calcAssistBubbleKind) _hideCalcAssistBubble();
                _showInlineHint(kind, function(box) {
                    var btn = document.createElement('button');
                    btn.type = 'button';
                    btn.className = 'calc-hint-chip calc-hint-chip--suggest is-' + kind;
                    btn.textContent = label;
                    btn.title = label;
                    btn.addEventListener('mousedown', function (e) { e.preventDefault(); });
                    btn.addEventListener('click', function() { _hideInlineHint(); apply(); });
                    box.appendChild(btn);
                });
                return;
            }

            // desktop — wiersz w gridzie; cały tekst klikalny
            _cancelLiveHintBubble();
            if (_calcAssistBubbleKind === 'live') _hideCalcAssistBubble();
            calcEmptySuggest.replaceChildren();
            var btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'calc-suggest-btn is-' + kind;
            var code = document.createElement('code');
            code.textContent = label;
            btn.appendChild(code);
            btn.addEventListener('click', apply);
            calcEmptySuggest.appendChild(btn);
            calcEmptySuggest.hidden = false;
            _scheduleAssistLayout();
        }

        function insertAtCursor(input, text) {
            var focused = document.activeElement === input;
            var start = focused && input.selectionStart != null ? input.selectionStart : input.value.length;
            var end   = focused && input.selectionEnd   != null ? input.selectionEnd   : input.value.length;
            input.value = input.value.slice(0, start) + text + input.value.slice(end);
            try { input.setSelectionRange(start + text.length, start + text.length); } catch(e) {}
        }
        function _insertCalcExprText(text) {
            var wasFocused = document.activeElement === calcExpr; // [EN] pad nie focusuje — inaczej mobile otwiera klawiaturę co tap
            insertAtCursor(calcExpr, text);
            if (!wasFocused && calcExpr && document.activeElement === calcExpr) calcExpr.blur(); // [EN] fallback gdy platforma sama da focus
            liveEval();
        }

        // Zamiana fragmentu pola. Przy fokusie przez execCommand, nie „value =”: przypisanie
        // value kasuje natywną historię cofania, więc ⌘/Ctrl+Z nie przywróciłoby tekstu
        // (ta sama zasada co w notatniku). Bez fokusu (pad na telefonie) — zwykłe przypisanie.
        function _calcEditRange(start, end, text) {
            var cur = calcExpr.value;
            var next = cur.slice(0, start) + text + cur.slice(end);
            var viaCmd = false;
            if (document.activeElement === calcExpr && (start !== end || text)) {
                try {
                    calcExpr.setSelectionRange(start, end);
                    viaCmd = text
                        ? document.execCommand('insertText', false, text)
                        : document.execCommand('delete', false);
                } catch (e) { viaCmd = false; }
            }
            if (!viaCmd || calcExpr.value !== next) calcExpr.value = next;
            try { calcExpr.setSelectionRange(start + text.length, start + text.length); } catch (e) {}
        }
        // AC z padu kasuje bez fokusu, więc ⌘Z nie pomoże — przy dłuższym wyrażeniu dymek „Cofnij”.
        // Krótkie wpisy (do 12 znaków) i sam wynik po „=” czyścimy po cichu, jak zwykły kalkulator.
        var _CALC_AC_UNDO_MIN = 12;

        // ↑/↓ w polu = poprzednie/następne działanie z historii (jak w terminalu).
        // ↑ działa w pierwszej linii pola, ↓ w ostatniej — wielolinijkowe wyrażenie
        // dalej da się przechodzić strzałkami. Własna edycja pola kończy przeglądanie,
        // a ↓ za najnowszym wpisem oddaje to, co było wpisane przed pierwszym ↑.
        var _calcHistNav = { idx: -1, draft: '', shown: null };
        function _calcHistoryExprs() {
            var out = [];
            STATE.history.forEach(function(it) {
                var ex = String(it && it.text || '').split(' = ')[0].trim();
                if (ex && out[out.length - 1] !== ex) out.push(ex);
            });
            return out;
        }
        function _calcHistoryStep(dir) {
            var val = calcExpr.value;
            var s0 = calcExpr.selectionStart, s1 = calcExpr.selectionEnd;
            if (s0 !== s1) return false;
            if (dir > 0 && val.slice(0, s0).indexOf('\n') !== -1) return false;
            if (dir < 0 && val.slice(s0).indexOf('\n') !== -1) return false;
            if (_calcHistNav.shown !== val) _calcHistNav.idx = -1; // pole zmienione ręcznie
            var list = _calcHistoryExprs();
            var next = _calcHistNav.idx + dir;
            if (dir > 0 && next >= list.length) return list.length > 0 && _calcHistNav.idx >= 0; // koniec listy: zostań
            if (dir < 0 && _calcHistNav.idx < 0) return false;
            if (_calcHistNav.idx < 0) _calcHistNav.draft = val;
            _calcHistNav.idx = next;
            var text = next < 0 ? _calcHistNav.draft : list[next];
            _calcEditRange(0, val.length, text);
            // execCommand wywołuje „input”, a ten otwiera autouzupełnianie — kolejne ↑
            // trafiłoby w listę zamiast w historię.
            if (calcExprAC) calcExprAC.classList.remove('open');
            _calcHistNav.shown = calcExpr.value;
            STATE.calc.justEvaluated = false;
            liveEval();
            return true;
        }

        // Po '=' pole zawiera już wynik (np. „123,00 zł”). Dopisanie do niego cyfry z pada
        // dawało tekst typu „123,00 zł5”, który parser odczytywał jako 123,005 zł. Zachowanie
        // zgodne ze zwykłym kalkulatorem: liczba zaczyna kolejne działanie, operator używa wyniku.
        function _beginFreshCalcAfterEquals() {
            if (!STATE.calc.justEvaluated || !calcExpr) return;
            calcExpr.value = '';
            try { calcExpr.setSelectionRange(0, 0); } catch (e) {}
            STATE.calc.justEvaluated = false;
        }

        // Placeholder: na wąsko — marquee; gdy jest miejsce w pionie — zawijanie (2 linie, wyrównane do prawej).
        var _calcPh = null, _calcPhInner = null, _calcPhWrapProbe = null;
        function updatePlaceholderMarquee() {
            if (!_calcPh || !_calcPhInner) return;
            var wrap = calcExpr && calcExpr.parentElement;
            var empty = !calcExpr.value;
            _calcPh.classList.toggle('is-visible', empty);
            // Podpowiedź leży DOKŁADNIE tam, gdzie zacznie się pisany tekst: ta sama wysokość linii
            // i górny odstęp co w polu (każdy układ — telefon/tablet/komputer — ma inne wartości).
            // Wcześniej była przyklejona do dołu, a kursor stał u góry pola (kilkanaście px wyżej).
            if (empty && calcExpr) {
                var tcs = getComputedStyle(calcExpr);
                _calcPh.style.lineHeight = tcs.lineHeight;
                _calcPh.style.paddingTop = tcs.paddingTop;
            }
            _calcPh.classList.remove('is-scrolling', 'is-wrapped');
            _calcPh.style.removeProperty('--ph-shift');
            if (!empty) {
                if (wrap) wrap.style.minHeight = '';
                return;
            }
            var phWidth = _calcPh.clientWidth;
            if (phWidth <= 0) return;
            if (!_calcPhWrapProbe) {
                _calcPhWrapProbe = document.createElement('span');
                _calcPhWrapProbe.setAttribute('aria-hidden', 'true');
                _calcPhWrapProbe.style.cssText = 'position:absolute;left:-9999px;top:0;visibility:hidden;white-space:normal;text-align:right;';
                _calcPh.appendChild(_calcPhWrapProbe);
            }
            _calcPhWrapProbe.style.width = phWidth + 'px';
            _calcPhWrapProbe.style.font = getComputedStyle(_calcPh).font;
            _calcPhWrapProbe.style.lineHeight = getComputedStyle(_calcPh).lineHeight;
            _calcPhWrapProbe.textContent = _calcPhInner.textContent;
            var wrappedH = _calcPhWrapProbe.offsetHeight;
            var lineH = _calcPhInner.offsetHeight || wrappedH;
            var needH = Math.max(lineH, wrappedH);
            if (wrap) wrap.style.minHeight = needH + 'px';
            var over = _calcPhInner.offsetWidth - phWidth;
            if (over > 2 && wrappedH <= needH + 1) {
                _calcPh.classList.add('is-wrapped');
                return;
            }
            if (over > 2) {
                _calcPh.style.setProperty('--ph-shift', over + 'px');
                _calcPh.classList.add('is-scrolling');
            }
        }
        // Skaner wzoru ze zdjęcia (js/scanner.js): ikona aparatu w polu.
        (function () {
            var scanBtn = document.getElementById('calcScanBtn');
            // Skrypty skanera ładują się dopiero przy pierwszym dotknięciu (zero kosztu na starcie).
            var loading = null;
            window.loadScanner = function () {
                if (window.MATM0_SCANNER) return Promise.resolve();
                if (!loading) loading = Promise.all(['js/formula-image.js', 'js/scanner-view.js', 'js/scanner.js'].map(function (src) {
                    return new Promise(function (ok, fail) {
                        var el = document.createElement('script');
                        el.src = src; // bez ?v: tak je ma precache SW (offline po aktualizacji); świeżość daje wersjonowany cache
                        el.onload = ok; el.onerror = function () { fail(new Error(src)); };
                        document.head.appendChild(el);
                    });
                })).catch(function (e) { loading = null; throw e; });
                return loading;
            };
            if (scanBtn) scanBtn.addEventListener('click', function () {
                window.loadScanner().then(function () { window.MATM0_SCANNER.open(); }, function () {
                    showToast('Nie udało się wczytać skanera. Sprawdź połączenie.', 'error');
                });
            });
        })();
        function setupPlaceholderMarquee() {
            _calcPh = document.getElementById('calcPh');
            if (!_calcPh || !calcExpr) return;
            _calcPhInner = _calcPh.firstElementChild;
            if (calcExpr.parentElement) calcExpr.parentElement.classList.add('has-ph');
            // Zmiana szerokości zmienia zawijanie → przelicz też auto-wysokość pola.
            var _calcResizeRaf = 0;
            var onResize = function() {
                if (_calcResizeRaf) return; // [EN] Coalesce RO + resize — jeden fitCalcLayout na klatkę
                if (calcDisplay && calcDisplay.classList.contains('fx-anim')) return; // [EN] audyt R02: w trakcie animacji wysokości pomiar łapie pośrednie wartości; timer w _setFormulaRoom liczy po niej
                _calcResizeRaf = requestAnimationFrame(function() {
                    _calcResizeRaf = 0;
                    _calcBtnScale = 1;
                    updatePlaceholderMarquee();
                    fitCalcLayout();
                });
            };
            var onExprFocusChange = function() {
                fitCalcDisplay();
            };
            window.addEventListener('resize', onResize);
            window.addEventListener('orientationchange', onResize);
            if (window.visualViewport) {
                window.visualViewport.addEventListener('resize', onResize);
            }
            calcExpr.addEventListener('focus', onExprFocusChange);
            calcExpr.addEventListener('blur', function() {
                setTimeout(onExprFocusChange, 120);
            });
            if (document.fonts && document.fonts.ready) document.fonts.ready.then(onResize).catch(function(){});
            var calcDisplay = calcExpr.closest('.calc-display');
            var calcPanel = document.getElementById('panel-calculator');
            if (calcDisplay && typeof ResizeObserver !== 'undefined') {
                var ro = new ResizeObserver(function() { onResize(); });
                ro.observe(calcDisplay);
                if (calcGrid) ro.observe(calcGrid);
                if (calcPanel) ro.observe(calcPanel); // zwinięcie belki zmienia wysokość panelu
            }
            updatePlaceholderMarquee();
            autoGrowExpr();
            startPlaceholderExamples();
            setTimeout(onResize, 300); // po ustaleniu layoutu/fontów
        }

        /* ── Placeholder = witryna możliwości silnika ─────────────────────────────
           Było „Lub wpisz wyrażenie ręcznie…" — samo słowo „Lub" degradowało pole
           tekstowe do ścieżki pobocznej, a to ono jest przewagą tej apki nad zwykłym
           kalkulatorem. Teraz pole samo pokazuje, co potrafi.

           Każdy przykład jest sprawdzony na silniku (test/placeholder-examples.js) —
           placeholder nie może obiecywać czegoś, czego parser nie policzy. */
        var CALC_PH_EXAMPLES = [
            '100 zł + 23% vat',
            'ile dni do 25.12',
            'czas w Tokio',
            'od 8:00 do 16:30',
            '2 kg na lb',
            '17:00 + 3h',
            '5 km * 5 km',
            'mediana 12 4 18 8',
            '145 min czytelnie',
            '15% napiwku od 80 zł',
            'ile dni do końca roku',
            '5:00 min/km na km/h',
            '255 na hex',
        ];
        var CALC_PH_INTERVAL_MS = 4500;
        var _phExIdx = 0, _phExTimer = 0;
        function _setPlaceholderText(txt) {
            if (!_calcPh || !_calcPhInner || !calcExpr) return;
            _calcPhInner.textContent = txt;
            calcExpr.setAttribute('placeholder', txt); // a11y + natywny fallback
            updatePlaceholderMarquee();
        }
        function _phExamplesShouldRun() {
            return STATE.activeTab === 'calculator'
                && calcExpr && !calcExpr.value
                && document.visibilityState !== 'hidden'
                && document.activeElement !== calcExpr; // przy pisaniu nie podmieniamy
        }
        function _phExamplesTick() {
            if (!_phExamplesShouldRun()) return;
            _phExIdx = (_phExIdx + 1) % CALC_PH_EXAMPLES.length;
            _setPlaceholderText('np. ' + CALC_PH_EXAMPLES[_phExIdx]);
        }
        function startPlaceholderExamples() {
            if (!_calcPh || !_calcPhInner || _phExTimer) return;
            _setPlaceholderText('np. ' + CALC_PH_EXAMPLES[_phExIdx]);
            _phExTimer = setInterval(_phExamplesTick, CALC_PH_INTERVAL_MS);
            // Zakładka w tle nie ma po co mielić timera.
            document.addEventListener('visibilitychange', function() {
                if (document.visibilityState === 'visible') _phExamplesTick();
            });
        }

        function autoGrowExpr() { fitCalcDisplay(); } // alias — starsze wywołania

        function _calcDisplayPad(display) {
            if (!display) return 0;
            var cs = getComputedStyle(display);
            return (parseFloat(cs.paddingTop) || 0) + (parseFloat(cs.paddingBottom) || 0);
        }
        function _calcIsEmpty() {
            return !calcExpr || !calcExpr.value;
        }
        function _calcDisplayInnerH(display) {
            if (!display) return 0;
            return Math.max(0, display.clientHeight - _calcDisplayPad(display));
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
            if (!display) return;
            display.style.setProperty('--calc-result-row-min', _calcResultStableRowPx() + 'px');
        }
        // [EN] Stable row height when JS fitted inline font — avoids reserve yo-yo during CSS transition
        function _calcResultStableLinePx(fsPx) {
            if (calcResult && (_calcResultWrapLines || 1) > 1) {
                var lh = parseFloat(getComputedStyle(calcResult).lineHeight);
                if (isFinite(lh) && lh > 2) return Math.ceil(lh);
            }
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
            calcResult.style.fontSize = px + 'px';
            calcResult.style.removeProperty('min-height');
            if (calcApprox && !calcApprox.hidden) { // [EN] scale ≈ with result — keeps vertical center on all viewports
                calcApprox.style.fontSize = Math.max(13, Math.round(px * 0.58)) + 'px';
            }
        }
        function _syncResultReserve(display, resultRow) {
            if (!display || !calcResult) return;
            _syncResultRowStable(display);
            var rh = _calcResultStableRowPx();
            display.style.setProperty('--calc-result-reserve', rh > 0 ? (rh + 'px') : 'auto');
        }
        // [EN] 2-line result: bez powiększania ekranika — expr 1–2 linie @ mniejszym fontcie
        function _syncResultWrapLayout(display) {
            if (!display) return;
            var t = getCalcLayoutTune();
            var df = _displayFontTune();
            var lines = _calcResultWrapLines || 1;
            var card = display.closest('.card');
            display.classList.toggle('calc-result-wrap', lines > 1);
            if (card) card.classList.toggle('calc-result-wrap', lines > 1);
            if (lines > 1 && calcResult) {
                var padBottom = t.resultWrapPadBottom != null ? t.resultWrapPadBottom : 6;
                var wrapExprRem = df.resultWrapExprRem != null ? df.resultWrapExprRem : 1.05;
                var wrapExprMinRem = df.resultWrapExprMinRem != null ? df.resultWrapExprMinRem : 0.82;
                var exprMaxLines = df.resultWrapExprMaxLines != null ? df.resultWrapExprMaxLines : 2;
                var rootFs = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
                var linePx = Math.ceil(wrapExprRem * rootFs * 1.3);
                display.style.paddingBottom = padBottom + 'px';
                display.style.setProperty('--calc-expr-font', wrapExprRem + 'rem');
                display.style.setProperty('--calc-expr-min-rem', wrapExprMinRem + 'rem');
                display.style.setProperty('--calc-expr-wrap-lines', String(exprMaxLines));
                display.style.setProperty('--calc-expr-max-h', (linePx * exprMaxLines) + 'px');
                display.style.setProperty('--calc-expr-min', Math.min(t.exprMinHeight != null ? t.exprMinHeight : 44, linePx) + 'px');
                _syncResultRowStable(display);
            } else {
                display.style.removeProperty('padding-bottom');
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
        function _syncExprFieldToWrap(wrap) {
            if (!calcExpr || !wrap) return 0;
            calcExpr.style.width = '100%';
            if (!_usesCalcFlexSplit()) {
                calcExpr.style.height = '';
                calcExpr.style.maxHeight = '';
                return Math.max(wrap.clientHeight, wrap.scrollHeight, 28);
            }
            calcExpr.style.height = '100%';
            calcExpr.style.maxHeight = '100%';
            return wrap.clientHeight || 0;
        }
        // [EN] Pusty ekran: budżet placeholdera. Aktywny: grid przydziela wiersz — bez sztucznego max.
        function _syncExprWrapBounds(display, resultRow) {
            var wrap = calcExpr && calcExpr.parentElement;
            if (!display || !wrap) return 0;
            if (!_usesCalcFlexSplit()) {
                wrap.style.minHeight = '';
                wrap.style.maxHeight = '';
                return _calcExprMaxH(display, resultRow, wrap);
            }
            var t = getCalcLayoutTune();
            if (!_calcIsEmpty()) {
                wrap.style.minHeight = '';
                wrap.style.maxHeight = '';
                return _calcExprMaxH(display, resultRow, wrap);
            }
            var innerH = _calcDisplayInnerH(display);
            var reserve = _calcResultReserve(display, resultRow);
            var boost = t.exprBudgetBoost != null ? t.exprBudgetBoost : 0;
            var exprMin = t.exprMinHeight != null ? t.exprMinHeight : 28;
            var maxH = Math.max(exprMin, innerH - reserve + boost);
            if (_isCalcMobileLayout() && wrap.clientHeight >= exprMin) maxH = Math.max(maxH, wrap.clientHeight);
            wrap.style.maxHeight = maxH + 'px';
            wrap.style.minHeight = '';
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
            if (_usesCalcFlexSplit() && wrap && wrap.clientHeight >= exprMin) return Math.max(budget, wrap.clientHeight);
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
                if (_calcPh) _calcPh.style.fontSize = '';
                calcExpr.classList.remove('is-clipped');
                return;
            }
            var display = calcExpr.closest('.calc-display');
            var resultRow = display && display.querySelector('.calc-result-row');
            var wrap = calcExpr.parentElement;
            var wrapMode = (_calcResultWrapLines || 1) > 1;
            if (!wrapMode) {
                calcExpr.style.fontSize = '';
                calcExpr.style.maxHeight = '';
                if (_calcPh) _calcPh.style.fontSize = '';
            }
            calcExpr.classList.remove('is-clipped');
            if (display && resultRow) {
                _syncResultReserve(display, resultRow);
                _syncExprWrapBounds(display, resultRow);
            }
            var maxExprH = _syncExprFieldToWrap(wrap);
            var df = _displayFontTune();
            var wrapMaxH = wrapMode ? parseFloat(getComputedStyle(display || calcExpr).getPropertyValue('--calc-expr-max-h')) : 0;
            if (wrapMode && isFinite(wrapMaxH) && wrapMaxH > 0) maxExprH = Math.min(maxExprH || wrapMaxH, wrapMaxH);
            if (!maxExprH) {
                calcExpr.style.height = '';
                calcExpr.style.maxHeight = '';
                calcExpr.style.width = '';
                return;
            }
            if (!calcExpr.value) return;
            var fs = df.exprRem != null ? df.exprRem : 1.25;
            if (wrapMode && df.resultWrapExprRem != null) fs = df.resultWrapExprRem;
            var minFs = wrapMode
                ? (df.resultWrapExprMinRem != null ? df.resultWrapExprMinRem : 0.82)
                : (df.exprMinRem != null ? df.exprMinRem : (_isCalcMobileLayout() ? 1 : 0.9));
            var minPx = df.exprMinPx != null ? df.exprMinPx : 16;
            calcExpr.style.maxHeight = maxExprH + 'px';
            var sh = calcExpr.scrollHeight;
            while (sh > maxExprH + 1 && fs > minFs) {
                fs = Math.round((fs - 0.04) * 100) / 100;
                calcExpr.style.fontSize = fs + 'rem';
                if (_calcPh) _calcPh.style.fontSize = fs + 'rem';
                sh = calcExpr.scrollHeight;
            }
            if (parseFloat(calcExpr.style.fontSize) * (parseFloat(getComputedStyle(document.documentElement).fontSize) || 16) < minPx) {
                calcExpr.style.fontSize = minPx + 'px'; // [EN] iOS — bez zoomu przy focus
                if (_calcPh) _calcPh.style.fontSize = minPx + 'px';
            }
            var clipped = calcExpr.scrollHeight > maxExprH + 1;
            calcExpr.classList.toggle('is-clipped', clipped);
            var atEnd = document.activeElement === calcExpr
                && calcExpr.selectionStart != null
                && calcExpr.selectionStart >= calcExpr.value.length;
            calcExpr.scrollTop = (clipped || atEnd) ? calcExpr.scrollHeight - maxExprH : 0;
        }
        var _calcFitProbe = null;
        var _calcFitProbeWrap = null; // [EN] probe w .calc-result-wrap — inline sep ma inną szerokość niż inline-block
        var _calcResultWrapLines = 1;
        var _calcWrapStableFontPx = 0; // [EN] cache — stabilny font w trybie 2 linii (bez tańca)
        var _calcWrapBudgetKey = '';
        var _calcResultFitPending = 0; // [EN] Bounded rAF retries when result row width not ready yet
        var _calcResultTargetDisplay = ''; // [EN] latest formatted result — fit renders markup from this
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
        function _calcResultFullText() {
            return calcResult ? (calcResult.textContent || '') : '';
        }
        function _calcResultMaxWidth(row) {
            if (!row) return 0;
            // [EN] Wynik ma szerokość treści (≈ stoi tuż przy liczbie, nie na lewym brzegu), więc miejsce
            // liczymy jawnie: wiersz minus widoczni sąsiedzi w przepływie (≈, Rozpisz, Kopiuj) i odstępy.
            var maxW = row.clientWidth;
            var gap = parseFloat(getComputedStyle(row).columnGap) || 6;
            var kids = row.children, nKids = +kids.length || 0; // [EN] indeks, nie nextElementSibling — skończona pętla także w atrapie DOM testów
            for (var ki = 0; ki < nKids; ki++) {
                var c = kids[ki];
                if (!c || c === calcResult || c.hidden || !c.offsetWidth) continue;
                var pos = getComputedStyle(c).position;
                if (pos === 'absolute' || pos === 'fixed') continue;
                maxW -= c.offsetWidth + gap;
            }
            if (calcResult) { // [EN] własny padding wyniku (margines na ostatnią cyfrę) też zabiera miejsce
                var rcs = getComputedStyle(calcResult);
                maxW -= (parseFloat(rcs.paddingLeft) || 0) + (parseFloat(rcs.paddingRight) || 0);
            }
            return Math.max(0, maxW - _RESULT_FIT_SLACK);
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
        function _measureCalcResultWidth(text, fontSizePx, row, wrapProbe) {
            if (!calcResult || !row) return 0;
            var cs = getComputedStyle(calcResult);
            var inWrap = _useWrapResultProbe(text, wrapProbe);
            var probeEl;
            if (inWrap) {
                if (!_calcFitProbeWrap || !_calcFitProbeWrap.isConnected) {
                    _calcFitProbeWrap = document.createElement('div');
                    _calcFitProbeWrap.className = 'calc-display calc-result-wrap';
                    _calcFitProbeWrap.setAttribute('aria-hidden', 'true');
                    _calcFitProbeWrap.style.cssText = 'position:absolute;left:-9999px;top:0;opacity:0;pointer-events:none;';
                    var inner = document.createElement('span');
                    inner.className = 'calc-result-probe';
                    inner.style.whiteSpace = 'nowrap';
                    _calcFitProbeWrap.appendChild(inner);
                    document.body.appendChild(_calcFitProbeWrap);
                }
                probeEl = _calcFitProbeWrap.querySelector('.calc-result-probe');
            } else {
                if (!_calcFitProbe || !_calcFitProbe.isConnected) { // [EN] renderCalcResult textContent='' orphanuje probe → w=0, brak wrap
                    _calcFitProbe = document.createElement('span');
                    _calcFitProbe.setAttribute('aria-hidden', 'true');
                    _calcFitProbe.style.cssText = 'position:absolute;left:-9999px;top:0;opacity:0;white-space:nowrap;pointer-events:none;';
                    document.body.appendChild(_calcFitProbe); // [EN] poza .calc-result — probe nie psuje textContent
                }
                probeEl = _calcFitProbe;
            }
            // [EN] Kopia longhandów, nie `cs.font`: przy tabular-nums skrót `font` jest PUSTY (Chrome i Safari),
            // więc sonda mierzyła zwykłym krojem strony i zaniżała szerokość o ~15% — stąd wynik za szeroki
            // przez pierwsze klatki i skok fontu po animacji. letter-spacing w em (CSS: -0.06em), nie w px
            // z bieżącego rozmiaru — inaczej sonda przy innym rozmiarze liczy zły odstęp.
            var curFs = parseFloat(cs.fontSize) || 16;
            var probeFs = fontSizePx != null ? fontSizePx : curFs;
            probeEl.style.fontFamily = cs.fontFamily;
            probeEl.style.fontWeight = cs.fontWeight;
            probeEl.style.fontStyle = cs.fontStyle;
            probeEl.style.fontStretch = cs.fontStretch;
            probeEl.style.fontVariantNumeric = cs.fontVariantNumeric;
            probeEl.style.fontFeatureSettings = cs.fontFeatureSettings;
            probeEl.style.fontKerning = cs.fontKerning;
            probeEl.style.fontSize = probeFs + 'px';
            var ls = parseFloat(cs.letterSpacing);
            probeEl.style.letterSpacing = isFinite(ls) ? ((ls / curFs) + 'em') : cs.letterSpacing;
            probeEl.style.wordSpacing = cs.wordSpacing;
            if (_needsTightMarkup(text)) probeEl.innerHTML = _htmlTightResult(text);
            else probeEl.textContent = text;
            return probeEl.offsetWidth;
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
            if (calcLiveHint && !calcLiveHint.hidden) px += Math.max(28, calcLiveHint.offsetHeight || 0) + gap;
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
                window.innerWidth | 0,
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
        function _resultHorizOverflows(row) {
            if (!calcResult) return false;
            row = row || calcResult.closest('.calc-result-row');
            var maxW = _calcResultMaxWidth(row);
            if (maxW <= 0) return calcResult.scrollWidth > calcResult.clientWidth + 1;
            var fs = parseFloat(calcResult.style.fontSize);
            if (!isFinite(fs) || fs <= 0) fs = _calcResultBaseFontPx();
            var wrapLines = _calcResultWrapLines || 1;
            var text = _calcResultFullText();
            if (wrapLines > 1) { // [EN] pre-line — scrollWidth kłamie; każda linia osobno
                var lines = text.split('\n');
                for (var i = 0; i < lines.length; i++) {
                    var ln = lines[i].replace(/[\s\u00a0\u202f]+$/g, '').replace(/^[\s\u00a0\u202f]+/g, '');
                    if (ln && _measureCalcResultWidth(ln, fs, row, true) + _RESULT_PROBE_FUDGE > maxW) return true;
                }
                return false;
            }
            if (calcResult.scrollWidth > calcResult.clientWidth + 1) return true;
            var line = text.replace(/\n/g, ' ').trim();
            if (line && _measureCalcResultWidth(line, fs, row) + _RESULT_PROBE_FUDGE > maxW) return true;
            return false;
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
                var l2 = tokens.slice(i).join('\u00a0');
                if (_calcResultOverflows(maxW, row, l1, fontSizePx, true, true)) break; // [EN] wrap probe — inline sep w live DOM
                if (_calcResultOverflows(maxW, row, l2, fontSizePx, true, true)) continue;
                var w1 = _measureCalcResultWidth(l1, fontSizePx, row, true);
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
        function _calcResultFloorPx() {
            var df = _displayFontTune();
            var rootFs = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
            var minRem = df.resultShrinkMinRem != null ? df.resultShrinkMinRem : 1.2;
            return Math.max(12, rootFs * minRem); // [EN] jeden próg — bez drugiego „hard min"
        }
        function _calcResultBaseFontPx() {
            var rootFs = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
            var df = _displayFontTune();
            var rem = df.resultRem != null ? df.resultRem : (_isCalcMobileLayout() ? 2.5 : 3);
            var card = calcResult && calcResult.closest('.card');
            if (card) {
                var cssRem = parseFloat(getComputedStyle(card).getPropertyValue('--calc-result-font'));
                if (isFinite(cssRem) && cssRem > 0) rem = cssRem;
            }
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
            calcResult.style.whiteSpace = (_calcResultWrapLines || 1) > 1 ? 'pre' : 'nowrap';
        }
        function _normalizeResultFlat(flat) { // [EN] fit mierzy jak DOM — surowe cyfry bez spacji zaniżają probe vs groupBigIntStr
            var s = String(flat || '').replace(/\n/g, ' ').trim();
            if (!s || /[ \t\u00a0\u202f]/.test(s)) return s;
            if (/[,.]\d/.test(s)) return s; // [EN] ułamek dziesiętny — nie zdejmuj przecinka (0,0486 ≠ 00486)
            // [EN] Godzina to NIE liczba: „20:00" po zdjęciu dwukropka wygląda jak 2000,
            // więc grupowanie tysięcy robiło z niej „2 000" (a z 23:00+2h — „0 100").
            // Dotyczyło każdego wyniku zegarowego bez spacji w tekście.
            // [EN] Ułamek z kroków („3800/9009”) to samo: bez kreski byłby „38 009 009”.
            if (s.indexOf(':') !== -1 || s.indexOf('/') !== -1) return s;
            var core = s.replace(/[^\d-]/g, '');
            if (/^-?\d+$/.test(core) && core.replace('-', '').length >= 4) return groupBigIntStr(core);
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
            if (!_calcResultOverflows(maxW, row, line, basePx, true, false)) return basePx;
            var lo = floorPx, hi = basePx, best = floorPx;
            while (hi - lo > 0.1) { // [EN] 0,1 px — późniejszy sync (+0,5 px) nie ma czego „dopompować” (skok po 250 ms)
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
        function _shrinkWrapUntilLinesFit(row, floorPx, basePx, markupText) {
            if ((_calcResultWrapLines || 1) <= 1 || !calcResult || !row) return basePx;
            var maxW = _calcResultMaxWidth(row);
            if (maxW <= 0) return basePx;
            var src = markupText != null ? String(markupText) : _calcResultFullText();
            var parts = src.split('\n');
            if (parts.length < 2) return basePx;
            var disp = calcResult.closest('.calc-display');
            var stablePx = disp ? _getWrapStableFontPx(disp) : basePx;
            var fs = parseFloat(calcResult.style.fontSize);
            if (!isFinite(fs) || fs <= 0) fs = stablePx;
            if (fs > stablePx + 0.35) { fs = stablePx; _applyResultFontPx(fs); }
            while (fs > floorPx + 0.35) {
                var ok = true;
                for (var i = 0; i < parts.length; i++) {
                    var ln = parts[i].replace(/[\s\u00a0\u202f]+$/g, '').replace(/^[\s\u00a0\u202f]+/g, '');
                    if (ln && _calcResultOverflows(maxW, row, ln, fs, true, true)) { ok = false; break; }
                }
                if (ok) break;
                fs = Math.round((fs - 0.5) * 100) / 100;
                _applyResultFontPx(fs);
            }
            if (fs >= stablePx - 0.5) _applyResultFontPx(stablePx);
            if (disp) _syncResultRowStable(disp);
            return fs;
        }
        function _resolveResultLayout(flat, maxW, row, floorPx, basePx) {
            // [EN] 1) base font + 1 linia jeśli się mieści; 2) base + wrap 2 linie; 3) shrink dopiero gdy 2 linie @ base overflow (3. rząd)
            var line = _joinCalcResultFlat(flat);
            var maxLines = _resultMaxLines();
            var liveWrap = (_calcResultWrapLines || 1) > 1;
            calcResult.style.removeProperty('font-size');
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
            if (fsLine >= wrapCap * (liveWrap ? 0.94 : 0.88) && !_calcResultOverflows(maxW, row, line, fsLine, true, false)) { // [EN] łam tylko za wyraźny zysk (≥12%), inaczej 1 234 / 567,891011
                if (!_resultAnimActive()) { _calcResultWrapLines = 1; _syncResultWhiteSpace(); }
                return { targetMarkup: line, wrapLines: 1, fontPx: fsLine };
            }
            // [EN] Podział liczony przy foncie, który NAPRAWDĘ będzie widać (font dwóch linii), a nie przy
            // bazowym — przy 40 px podział nie pasował do 26 px i druga linia wystawała, aż poprawił ją fit po animacji.
            var fsWrap = Math.max(floorPx, Math.min(basePx, wrapCap || basePx));
            var eqSplit = _trySplitResultAtEquals(flat, maxW, row, fsWrap);
            var wrapped = eqSplit || _wrapCalcResultLines(flat, maxW, row, maxLines, fsWrap);
            if (wrapped.length <= 1) wrapped = _splitChunkTwoLines(line, maxW, row, fsWrap);
            if (wrapped.length <= 1) {
                var fsFallback = _largestResultFontForLine(maxW, floorPx, basePx, line, row);
                return { targetMarkup: line, wrapLines: 1, fontPx: fsFallback };
            }
            var fsMulti = fsWrap;
            if (_linesOverflow(maxW, row, wrapped, fsWrap)) { // [EN] obie linie za szerokie nawet przy foncie wysokości → mniejszy, PRZED malowaniem
                var lo = floorPx, hi = fsWrap; fsMulti = floorPx;
                while (hi - lo > 0.1) {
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
        function _syncResultFontToBox(row, floorPx, basePx) {
            if (!calcResult) return;
            row = row || calcResult.closest('.calc-result-row');
            if ((_calcResultWrapLines || 1) <= 1 && _resultMaxLines() > 1) { // [EN] najpierw wrap @ base — sync nie shrinkuje 1 linii
                var dispSkip = calcResult.closest('.calc-display');
                if (dispSkip) _syncResultRowStable(dispSkip);
                return;
            }
            var disp = calcResult.closest('.calc-display');
            var capPx = basePx;
            if ((_calcResultWrapLines || 1) > 1 && disp) capPx = _getWrapStableFontPx(disp);
            var fs = parseFloat(calcResult.style.fontSize);
            if (!isFinite(fs) || fs <= 0) fs = capPx;
            var guard = 0;
            while (guard++ < 80 && fs > floorPx && _resultHorizOverflows(row)) { // [EN] getBoundingClientRect — overflow:hidden kłamie scrollWidth
                fs -= 0.45;
                calcResult.style.fontSize = fs + 'px';
            }
            guard = 0;
            while (guard++ < 80 && fs < capPx - 0.35 && !_resultHorizOverflows(row)) { // [EN] wrap — nie odtwarzaj base, tylko stable cap
                var tryFs = Math.min(capPx, Math.round((fs + 0.5) * 100) / 100);
                calcResult.style.fontSize = tryFs + 'px';
                if (_resultHorizOverflows(row)) { calcResult.style.fontSize = fs + 'px'; break; }
                fs = tryFs;
            }
            if ((_calcResultWrapLines || 1) <= 1 && fs >= basePx - 0.5) calcResult.style.removeProperty('font-size');
            else if ((_calcResultWrapLines || 1) > 1 && fs >= capPx - 0.5) _applyResultFontPx(capPx);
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
        function _finalizeResultFit(row, flat, floorPx, basePx, prevRendered) {
            _finalizeResultFitCore(row, flat, floorPx, basePx, prevRendered);
            _guardResultDomFit(floorPx);
        }
        function _finalizeResultFitCore(row, flat, floorPx, basePx, prevRendered) {
            if (!calcResult || !row) return;
            if (_resultAnimActive()) { // [EN] nie przerywaj calcCharIn — font sync + shrink wrap na gotowym DOM
                if ((_calcResultWrapLines || 1) > 1) {
                    _syncResultFontToBox(row, floorPx, basePx);
                    _shrinkWrapUntilLinesFit(row, floorPx, basePx);
                }
                return;
            }
            if (_calcResultWrapLines === 1 && _resultMaxLines() > 1) { // [EN] wrap @ base zanim sync zmniejszy 1 linię
                calcResult.style.removeProperty('font-size');
                if (_resultHorizOverflows(row)) {
                    var maxWPre = _calcResultMaxWidth(row);
                    var layoutPre = _resolveResultLayout(flat, maxWPre, row, floorPx, basePx);
                    // [EN] 1 linia: od razu font z layoutu — inaczej zostawał bazowy (zdjęty wyżej), a strażnik DOM
                    // zjeżdżał krokami 0,5 px do innej wartości niż layout (29,36 → 30 → 29,36 px po animacji).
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
            _syncResultFontToBox(row, floorPx, basePx);
            if ((_calcResultWrapLines || 1) > 1) _shrinkWrapUntilLinesFit(row, floorPx, basePx);
            if (!_resultHorizOverflows(row)) return;
            if (_calcResultWrapLines === 1 && _resultMaxLines() > 1) { // [EN] sync zmniejszył 1 linię — najpierw wrap @ base, nie dalszy shrink
                var maxW2 = _calcResultMaxWidth(row);
                var layout2 = _resolveResultLayout(flat, maxW2, row, floorPx, basePx);
                if (layout2.wrapLines > 1) {
                    _calcResultWrapLines = layout2.wrapLines;
                    _syncResultWhiteSpace();
                    _applyResultFontFromLayout(layout2, basePx);
                    _applyResultMarkupFromFit(_calcResultFullText(), layout2.targetMarkup);
                    _syncResultWhiteSpace();
                    var disp2 = calcResult.closest('.calc-display');
                    if (disp2) _syncResultWrapLayout(disp2);
                    _syncResultFontToBox(row, floorPx, basePx);
                    if (!_resultHorizOverflows(row)) return;
                }
            }
            _forceResultToFit(row, flat, _calcResultMaxWidth(row), floorPx, basePx, prevRendered || _calcResultFullText());
            _syncResultFontToBox(row, floorPx, basePx);
            _clearResultAnimClasses(); // [EN] po fit — animacja już minęła; kolejny klawisz znów diff
        }
        function _forceResultToFit(row, flat, maxW, floorPx, basePx, prevRendered) {
            if (!calcResult || !row || calcResult.querySelector('.calc-result-new')) return;
            if (!_resultHorizOverflows(row)) return;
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
        function _bigSciFlat(flat, maxW, floorPx) {
            var m = /^([−-]?)(\d{16,})$/.exec(String(flat).replace(/[\s\u00a0\u202f]/g, ''));
            if (!m || !calcResult || !(maxW > 0)) return flat;
            var cx = _bigSciFlat._c || (_bigSciFlat._c = document.createElement('canvas').getContext('2d'));
            var cs = getComputedStyle(calcResult);
            cx.font = cs.fontWeight + ' ' + floorPx + 'px ' + cs.fontFamily;
            if (cx.measureText(flat).width <= 2 * maxW * 0.95) return flat;
            var d = m[2], e = d.length - 1, rs = ((BigInt(d.slice(0, 8)) + 5n) / 10n).toString(); // [EN] 7 cyfr, zaokrąglone
            if (rs.length > 7) { rs = rs.slice(0, 7); e++; }
            var SUP = '⁰¹²³⁴⁵⁶⁷⁸⁹', mant = rs.charAt(0) + (rs.slice(1).replace(/0+$/, '') ? ',' + rs.slice(1).replace(/0+$/, '') : '');
            return '≈ ' + (m[1] ? '−' : '') + mant + ' · 10' + String(e).replace(/\d/g, function (c) { return SUP.charAt(+c); });
        }
        function fitCalcResultSize() {
            if (!calcResult) return;
            calcResult.classList.remove('small', 'xsmall', 'xxsmall');
            var row = calcResult.closest('.calc-result-row');
            if (!row) return;
            var flatSrcEarly = _calcResultTargetDisplay ?? _calcResultFullText();
            var fitKeyEarly = String(flatSrcEarly) + '|' + (_calcResultWrapLines || 1);
            if (_resultAnimActive() && fitKeyEarly === _calcFitTargetKey) return; // [EN] fitCalcLayout rAF — nie resetuj wrap/nowrap
            // [EN] „0” / pusto nie potrzebuje szerokości — a na pustym ekranie wiersz zajmują przykłady (#calcStart),
            // więc maxW = 0 i fit czekał 12 klatek (~300 ms), zanim AC pokazało „0”.
            if (_isDefaultResultFlat(_normalizeResultFlat(String(flatSrcEarly).replace(/\n/g, ' ').trim()))) {
                _resetCalcResultFont();
                _calcResultWrapLines = 1;
                _syncResultWhiteSpace();
                _setResultMarkup(calcResult, '0');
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
            var flatSrc = _calcResultTargetDisplay ?? _calcResultFullText(); // [EN] '' = brak wyniku (nieprawidłowe wyrażenie), nie fallback na stary DOM
            var flat = _bigSciFlat(_normalizeResultFlat(String(flatSrc).replace(/\n/g, ' ').trim()), maxW, floorPx);
            var prevRendered = _calcResultFullText(); // [EN] stan sprzed tego fit — jeden render z animacją
            if (_isDefaultResultFlat(flat)) {
                _resetCalcResultFont();
                _calcResultWrapLines = 1;
                _syncResultWhiteSpace();
                calcResult.classList.remove('small', 'xsmall', 'xxsmall');
                _setResultMarkup(calcResult, '0'); // [EN] AC / puste pole — wynik też na 0, nie stary wynik
                var disp0 = calcResult.closest('.calc-display');
                if (disp0) _syncResultWrapLayout(disp0);
                return;
            }
            var layout = _resolveResultLayout(flat, maxW, row, floorPx, basePx);
            var targetMarkup = layout.targetMarkup;
            _calcResultWrapLines = layout.wrapLines;
            _syncResultWhiteSpace();
            if (_calcResultWrapLines > 1) {
                var dispEarly = calcResult.closest('.calc-display');
                if (dispEarly) _syncResultWrapLayout(dispEarly);
            }
            _applyResultFontFromLayout(layout, basePx);
            if (_calcResultWrapLines > 1) _shrinkWrapUntilLinesFit(row, floorPx, basePx, targetMarkup); // [EN] shrink przed DOM — bez mignięcia 3. linii
            _applyResultMarkupFromFit(prevRendered, targetMarkup);
            _syncResultWhiteSpace();
            if (_calcResultWrapLines > 1) _shrinkWrapUntilLinesFit(row, floorPx, basePx);
            if (!calcResult.querySelector('.calc-result-new')) _finalizeResultFit(row, flat, floorPx, basePx, prevRendered);
            _forceResultToFit(row, flat, maxW, floorPx, basePx, prevRendered);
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
                fitCalcLayout();
            }
            var dispFit = calcResult.closest('.calc-display');
            if (dispFit) _syncResultRowStable(dispFit);
            _calcFitTargetKey = String(_calcResultTargetDisplay ?? flatSrc) + '|' + (_calcResultWrapLines || 1);
        }
        // [EN] Sync result + expr — jeden przebieg fit na żywo DOM.
        function fitCalcDisplay() {
            fitCalcResultSize();
            var display = calcExpr && calcExpr.closest('.calc-display');
            fitCalcExpr();
            if (display) {
                _syncResultRowStable(display);
                _syncResultWrapLayout(display);
                _rebalanceWrapDisplayBudget(display); // [EN] niski budżet + 2 linie — expr przed wynikiem
                fitCalcExpr();
                _syncResultRowStable(display);
            }
            updatePlaceholderMarquee();
            _clampResultInDisplay();
            _placeInlineHint(); // [EN] chipy w panelu idą za wyrażeniem/wynikiem po każdym dopasowaniu
        }
        // [EN] Mobile layout — values in js/calc-layout-tune.js (CALC_LAYOUT_TUNE.mobile).
        var _calcBtnScale = 1;
        var _calcWasEmpty = true;
        function _isCalcMobileLayout() {
            return window.innerWidth < 640;
        }
        function _usesCalcFlexSplit() {
            return document.body.classList.contains('calc-panel-active')
                || document.body.classList.contains('calc-split-active');
        }
        function getCalcLayoutTune() {
            if (typeof window.getCalcLayoutTuneSection === 'function') {
                return window.getCalcLayoutTuneSection();
            }
            var root = window.CALC_LAYOUT_TUNE;
            if (!root) return {};
            return window.innerWidth < 640 ? (root.mobile || {}) : (root.desktop || root.mobile || {});
        }
        function applyCalcLayoutTune(card) {
            if (typeof window.applyCalcLayoutTuneTokens === 'function') {
                window.applyCalcLayoutTuneTokens(card, getCalcLayoutTune());
            }
        }
        function _syncKeypadFontScale(card, panelH) {
            if (!calcGrid || !card || !_usesCalcFlexSplit()) return;
            var t = getCalcLayoutTune();
            var base = t.btnRowBase != null ? t.btnRowBase : 56;
            var btn = calcGrid.querySelector('.calc-btn');
            if (!btn) return;
            var rowH = btn.getBoundingClientRect().height;
            if (rowH < 8) return;
            var rowScale = rowH / base;
            var scale = typeof window.resolveKeypadFontScale === 'function'
                ? window.resolveKeypadFontScale(panelH || 640, rowScale, t)
                : rowScale;
            _calcBtnScale = scale;
            card.style.setProperty('--calc-btn-scale', String(scale));
            applyCalcLayoutTune(card);
        }
        function _clearCalcLayoutInline(card, display) {
            document.body.classList.remove('calc-panel-active');
            document.body.classList.remove('calc-split-active');
            _setCalcPanelScroll(false);
            if (!card || !display) return;
            card.style.removeProperty('--calc-btn-scale');
            card.style.removeProperty('--calc-font-base');
            card.style.removeProperty('--calc-card-min-h');
            ['fn', 'number', 'operator', 'equals', 'clear'].forEach(function(n) {
                card.style.removeProperty('--calc-g-' + n + '-font');
            });
            display.style.removeProperty('max-height');
            display.style.removeProperty('min-height');
            display.style.removeProperty('height');
            display.style.removeProperty('flex');
            if (calcGrid) {
                calcGrid.style.removeProperty('flex');
                calcGrid.style.removeProperty('min-height');
            }
            card.style.removeProperty('--calc-expr-min');
            card.style.removeProperty('--calc-display-gap');
            card.style.removeProperty('--calc-grid-gap');
            card.style.removeProperty('--calc-display-pad-y');
            card.style.removeProperty('--calc-display-pad-x');
            card.style.removeProperty('--calc-expr-font');
            card.style.removeProperty('--calc-expr-min-rem');
            card.style.removeProperty('--calc-expr-min-px');
            card.style.removeProperty('--calc-result-font');
            card.style.removeProperty('--calc-approx-font');
            _calcBtnScale = 1;
        }
        function fitCalcLayout() {
            var panel = document.getElementById('panel-calculator');
            if (!panel || !calcGrid) return;
            var card = panel.querySelector('.card');
            var display = card && card.querySelector('.calc-display');
            if (!card || !display) return;
            document.body.classList.remove('calc-expr-focused');
            calcGrid.style.removeProperty('display');
            if (!panel.classList.contains('active')) {
                _clearCalcLayoutInline(card, display);
                requestAnimationFrame(function() { fitCalcDisplay(); });
                return;
            }
            if (_calcSentence()) {
                // „Zdanie najpierw”: bez klawiatury — ekranik po prostu wypełnia kartę (CSS),
                // budżety wysokości z calc-layout-tune nie mają tu czego dzielić.
                var isMobileS = _isCalcMobileLayout();
                _clearCalcLayoutInline(card, display);
                document.body.classList.toggle('calc-panel-active', isMobileS);
                document.body.classList.toggle('calc-split-active', !isMobileS);
                requestAnimationFrame(function() { fitCalcDisplay(); });
                return;
            }
            var t = getCalcLayoutTune();
            var useSplit = t.flexSplit !== false;
            if (!useSplit) {
                _clearCalcLayoutInline(card, display);
                requestAnimationFrame(function() { fitCalcDisplay(); });
                return;
            }
            var isMobile = _isCalcMobileLayout();
            document.body.classList.toggle('calc-panel-active', isMobile);
            document.body.classList.toggle('calc-split-active', !isMobile);
            applyCalcLayoutTune(card);
            var availDetail = typeof window.resolveCalcAvailHeightDetail === 'function'
                ? window.resolveCalcAvailHeightDetail(panel, card, t)
                : { height: panel.clientHeight, visibleH: panel.clientHeight };
            var availH = availDetail.height;
            if (availH < 120) return;
            var isEmpty = !calcExpr || !calcExpr.value;
            var budget = typeof window.resolveCalcDisplayBudget === 'function'
                ? window.resolveCalcDisplayBudget(availH, !isEmpty, t, {
                    resultExtraLines: Math.max(0, (_calcResultWrapLines || 1) - 1),
                    resultLinePx: _calcResultWrapLinePx(),
                })
                : { height: 120, maxPx: 160, wrapExtraPx: 0 };
            var wrapMin = (_calcResultWrapLines || 1) > 1 ? _calcWrappedDisplayMinH(display) : 0;
            var needScroll = _calcPanelScrollNeeded(t, availDetail, budget, wrapMin);
            _setCalcPanelScroll(needScroll);
            if (needScroll) {
                card.style.setProperty('--calc-card-min-h', (availDetail.visibleH || availH) + 'px');
                card.style.height = 'auto';
            } else {
                card.style.height = '';
                card.style.setProperty('--calc-card-min-h', availH + 'px');
            }
            var displayH = budget.height + _calcAssistExtraPx() + _fxExtra; // [EN] + miejsce na rysunek wzoru
            // [EN] wrap 2 linii — realokacja w środku ekranika, bez podbijania wysokości displayH
            display.style.flex = '0 0 auto';
            display.style.height = displayH + 'px';
            display.style.minHeight = displayH + 'px';
            display.style.maxHeight = displayH + 'px';
            calcGrid.style.flex = needScroll ? '0 0 auto' : '1 1 auto';
            var scrollC = (t.displayCurve || {}).scrollOverflow || {};
            calcGrid.style.minHeight = needScroll ? ((scrollC.keypadMinPx != null ? scrollC.keypadMinPx : 280) + 'px') : '0';
            if (t.debug) {
                console.log('[calc-layout]', {
                    section: isMobile ? 'mobile' : 'desktop',
                    empty: isEmpty, displayH: displayH, share: budget.sharePct, limit: budget.limit,
                    availH: availH, scroll: needScroll, wrapMin: wrapMin,
                });
            }
            requestAnimationFrame(function() {
                _syncKeypadFontScale(card, availH);
                if (_resultAnimActive()) { // [EN] po wrap — layout refit po animacji, nie w trakcie
                    setTimeout(function() { fitCalcDisplay(); }, Math.max(280, _resultAnimUntil - Date.now() + 40));
                } else fitCalcDisplay();
            });
        }

        function liveEval() {
            var empty = !calcExpr.value;
            _calcWasEmpty = empty;
            var dispEl = calcExpr && calcExpr.closest('.calc-display');
            if (dispEl) dispEl.classList.toggle('is-empty', empty);
            if (empty) {
                _calcResultWrapLines = 1;
                _resetCalcResultFont();
                if (calcExpr) calcExpr.style.removeProperty('font-size');
                if (_calcPh) _calcPh.style.removeProperty('font-size');
                var dispE = calcExpr && calcExpr.closest('.calc-display');
                if (dispE) _syncResultWrapLayout(dispE);
            }
            updatePlaceholderMarquee();
            // fitCalcLayout poza zmianą pusty/aktywny tylko przy resize/zakładce (unika skakania UI).
            // Wyrażenia z samych liczb całkowitych i +,−,×,() liczymy BigInt-em (dokładnie,
            // do CALC_MAX_DIGITS_BIGINT cyfr). Pozostałe idą przez float — krótszy limit cyfr.
            var rawVal = calcExpr.value;
            var clamped = clampCalcExprInput(rawVal);
            if (clamped !== calcExpr.value) {
                _calcLimitNotice(rawVal, _calcClampReason(rawVal));
                var atEnd = calcExpr.selectionStart >= calcExpr.value.length;
                calcExpr.value = clamped;
                if (atEnd) { try { calcExpr.setSelectionRange(clamped.length, clamped.length); } catch (e) {} }
            }
            updateCalcFormula(calcExpr.value);
            _fkRefreshVar();
            // Po „=” wynik wraca do pola jako normalny, edytowalny tekst. Przez
            // pierwsze przeliczenie zachowujemy jednostkę wybraną przez jawną
            // konwersję; następna zmiana użytkownika wraca do zwykłego auto-trybu.
            var readbackUnit = STATE.calc.justEvaluated && calcExpr.value === STATE.calc._evalText
                ? STATE.calc._evalUnit : null;
            var res = evalCalcExpression(calcExpr.value, readbackUnit ? { readbackUnit: readbackUnit } : null);
            // Waluty: kursów brak/przeterminowane — pobierz i pokaż status zamiast wyniku.
            if (res.pendingFx) {
                ensureFxRates();
                calcResult.textContent = STATE.fx.error && !_fxReady() ? 'Kursy: brak połączenia' : 'Pobieram kursy…';
                calcResult.classList.remove('small', 'xsmall', 'xxsmall');
                calcResult.classList.add('small');
                _lastCopyFormats = null;
                if (calcCopyBtn) calcCopyBtn.classList.add('is-unavailable');
                fitCalcDisplay();
                _setApproxMark(false, null, null);
                renderCalcExplain(null);
                updateCalcLiveHint();
                updateCalcEmptySuggest(res);
                return;
            }
            // Mamy kursy, ale warto odświeżyć w tle, gdy stare (wynik z cache pokazujemy od razu).
            if (calcExpr.value && _fxReady() && !_fxFresh() && _inputHasCurrency(calcExpr.value)) ensureFxRates();
            var hasResult = res.value !== null || res.text != null;
            // [EN] Puste pole → „0”. Pole NIEPUSTE bez wyniku → „—”, nigdy „0”:
            // zero wygląda jak policzony wynik i użytkownik nie wie, że silnik nie zrozumiał.
            var noParse = !hasResult && calcExpr.value.trim() !== '';
            var display = hasResult ? formatCalcResult(res) : (noParse ? '—' : '0');
            if (calcResult) calcResult.classList.toggle('is-noparse', noParse);
            _calcResultTargetDisplay = display;
            var fxMeta = _fxMetaForResult(res, calcExpr.value);
            _lastCopyFormats = buildCopyFormats(res, calcExpr.value);
            // K26 — „Kopiuj” przy „—” nie ma czego kopiować; przycisk znika (miejsce zostaje).
            if (calcCopyBtn) calcCopyBtn.classList.toggle('is-unavailable', !hasResult);
            _setApproxMark(hasResult && (res.exact === false || fxMeta), res, fxMeta);
            // [EN] po „=” jak w kalkulatorze: w polu jest już wynik (1/e⁶), a „Kroki” dalej otwierają rozwiązanie policzonego zadania
            var keptSteps = _equalsStepsKept && _equalsStepsKept.field === calcExpr.value ? _equalsStepsKept.explain : null;
            if (!keptSteps) _equalsStepsKept = null;
            renderCalcExplain(keptSteps || (hasResult ? res.explain : null));
            fitCalcDisplay();
            updateCalcLiveHint();
            updateCalcEmptySuggest(res);
        }
        // Rysunek wzoru jak na kartce (spec 5.9, etap 1): zapis → LaTeX z drzewa parsera (MATM0_TEX),
        // rysuje MathLive (sam renderer, 111 KB gzip) wczytany leniwie przy pierwszym wzorze; SW trzyma go potem offline.
        var _fxLib = null, _fxLatex = null, _fxObs = null;
        // Miejsce na rysunek (decyzja Mateusza 2026-11-22): okienko rośnie tylko, gdy wzór by się zmniejszył
        // (najwyżej o FX_ROOM), klawisze oddają to miejsce; ustawienie „zawsze” daje pełne FX_ROOM na stałe.
        var FX_ROOM = 56, _fxExtra = 0;
        // [EN] mały ekran (iPhone SE 667 px): mniej miejsca, żeby klawisze nie zeszły poniżej ~50 px
        // [EN] tylko telefon: tablet i komputer mają duże okienko z własnym zapasem; niski telefon (SE) — bez dopłaty,
        //      bo 6 rzędów „Wzory” zeszłoby poniżej 44 px, a przełączanie Wzory ↔ Liczby ma trzymać tę samą wysokość
        function _fxRoomMax() {
            var w = window.innerWidth || 400, h = window.innerHeight || 800;
            if (w >= 640 || h < 700) return 0;
            return h >= 780 ? FX_ROOM : 40;
        }
        function _fxRoomAlways() { return !!(STATE.settings && STATE.settings.calcFormulaRoomAlways); }
        function _setFormulaRoom(px) {
            px = Math.min(_fxRoomMax(), _fxRoomAlways() ? FX_ROOM : px);
            if (px === _fxExtra) return;
            _fxExtra = px;
            var row = calcFormula && calcFormula.parentElement;
            if (row) row.style.minHeight = px ? 'calc(var(--calc-result-row-min, calc(var(--calc-result-font, 2.5rem) * 1.1)) + ' + px + 'px)' : '';
            var disp = row && row.closest('.calc-display');
            if (disp) disp.classList.toggle('fx-room', px >= 40); // [EN] pusty ekran: przykłady w dwóch rzędach
            if (disp) { // [EN] płynnie tylko ta zmiana; inne (obrót, klawiatura) bez animacji — kod układu mierzy od razu
                disp.classList.add('fx-anim');
                clearTimeout(_setFormulaRoom._t);
                // [EN] audyt R02: układ klawiszy liczony raz, po animacji wysokości (onResize w jej trakcie czeka)
                _setFormulaRoom._t = setTimeout(function () { disp.classList.remove('fx-anim'); requestAnimationFrame(function () { fitCalcLayout(); fitCalcDisplay(); _fitCalcFormula(); }); }, 260);
                return;
            }
            requestAnimationFrame(fitCalcLayout);
        }
        function _loadFormulaLib() {
            if (!_fxLib) {
                var css = document.createElement('link');
                css.rel = 'stylesheet'; css.href = 'vendor/mathlive/mathlive-static.css';
                document.head.appendChild(css);
                _fxLib = import('./vendor/mathlive/mathlive-ssr.min.mjs').catch(function (e) { _fxLib = null; throw e; });
            }
            return _fxLib;
        }
        function _fitCalcFormula() { // [EN] szerokość = wolne miejsce na lewo od wyniku; skala do niego; poniżej ~10 px — chowamy
            if (!calcFormula || calcFormula.hidden) return;
            var row = calcFormula.parentElement, left = row.getBoundingClientRect().left, edge = Infinity;
            for (var i = 0; i < row.children.length; i++) {
                var el = row.children[i];
                if (el === calcFormula || !el.getClientRects().length) continue;
                var r = el.getBoundingClientRect();
                if (r.width) edge = Math.min(edge, r.left);
            }
            var free = Math.max(0, (edge === Infinity ? row.clientWidth + left : edge) - left - 12);
            calcFormula.style.setProperty('--fx-w', free + 'px');
            var ink = calcFormula.firstElementChild, w = ink.offsetWidth, h = ink.offsetHeight;
            if (!w || !h) return;
            var s = Math.min(1, free / w, calcFormula.clientHeight / h);
            // [EN] próg chowania liczony w px, nie w skali: rysunek 1,6 rem nie znika tam, gdzie 1,25 rem się mieścił (min ≈ 10 px)
            var minS = 10 / (parseFloat(getComputedStyle(ink).fontSize) || 20);
            calcFormula.classList.toggle('is-tight', s < minS);
            ink.style.setProperty('--fx-scale', String(Math.max(s, minS)));
            // [EN] ile wysokości brakuje, żeby wzór nie malał (szerokość i tak może go zmniejszyć); drobiazg < 8 px — bez ruszania klawiszy
            var lack = Math.ceil(h * Math.min(1, free / w) - (calcFormula.clientHeight - _fxExtra));
            var want = lack >= 8 ? Math.min(_fxRoomMax(), lack) : 0;
            // [EN] w trakcie animacji wysokości (fx-anim) pomiar łapie pośrednie wartości i okienko bujało się 0 ↔ 8 ↔ 12 px
            //      co ~270 ms (nagranie Mateusza 2026-11-29, iPhone); decyzja dopiero po animacji (timer w _setFormulaRoom)
            var disp = row.closest('.calc-display');
            if (disp && disp.classList.contains('fx-anim')) return;
            // [EN] próg 4 px: inne metryki czcionek (iPhone) nie mogą bujać okienkiem o 1–2 px przy każdym przeliczeniu
            if (!(want && _fxExtra && Math.abs(want - _fxExtra) < 4)) _setFormulaRoom(want);
        }
        function updateCalcFormula(raw) {
            if (!calcFormula) return;
            var latex = raw && window.MATM0_TEX ? window.MATM0_TEX.exprToLatex(raw) : null;
            if (latex === _fxLatex) return;
            _fxLatex = latex;
            if (!latex) { calcFormula.hidden = true; _setFormulaRoom(0); return; }
            _loadFormulaLib().then(function (ml) {
                if (_fxLatex !== latex) return; // [EN] spóźnione wczytanie — pole już ma inny wzór
                calcFormula.firstElementChild.innerHTML = ml.convertLatexToMarkup(latex); // [EN] LaTeX z naszego drzewa (litery, liczby)
                calcFormula.hidden = false;
                if (!_fxObs && window.ResizeObserver) {
                    _fxObs = new ResizeObserver(_fitCalcFormula);
                    _fxObs.observe(calcFormula.parentElement); _fxObs.observe(calcFormula.firstElementChild);
                    if (calcResult) _fxObs.observe(calcResult); // [EN] wynik rośnie/maleje → mniej/więcej miejsca
                }
                _fitCalcFormula();
                if (document.fonts) document.fonts.ready.then(_fitCalcFormula); // [EN] czcionki KaTeX zmieniają rozmiar
            }).catch(function () { calcFormula.hidden = true; _fxLatex = null; _setFormulaRoom(0); }); // [EN] offline bez cache — bez rysunku
        }
        // Rozpisanie wyniku (PIT, pensja…) — tytuł „jak to zrozumiałem" + wiersze kwot.
        // Pokazujemy tylko, gdy silnik je dał; zwykłe działania zostają bez zmian.
        var _calcExplainKey = '';
        var _calcStepsExplain = null;
        var _stepsHistoryExpr = null;
        function _explainAmount(x) { var v = Number(x); return (v < 0 ? '− ' : '') + formatMoneyNumber(Math.abs(v)) + ' zł'; }
        function renderCalcExplain(explain) {
            if (!calcExplain) return;
            var key = explain ? JSON.stringify(explain) : '';
            if (key === _calcExplainKey) return;
            _calcExplainKey = key;
            _calcStepsExplain = explain && explain.steps ? explain : null;
            if (calcExplainTip) {
                calcExplainTip.classList.toggle('is-steps', !!_calcStepsExplain);
                calcExplainTip.textContent = _calcStepsExplain ? 'Kroki' : 'Rozpisz';
                calcExplainTip.setAttribute('aria-label', _calcStepsExplain ? 'Pokaż rozwiązanie krok po kroku' : 'Rozpisz wynik');
            }
            if (_calcStepsExplain) { // [EN] kroki bywają długie — szuflada zamiast dymku
                calcExplain.hidden = true;
                calcExplain.textContent = '';
                if (calcExplainTip) { delete calcExplainTip.dataset.eq; calcExplainTip.hidden = false; }
                _scheduleAssistLayout(true);
                return;
            }
            if (!explain || !explain.rows || !explain.rows.length) {
                calcExplain.hidden = true;
                calcExplain.textContent = '';
                if (calcExplainTip) { calcExplainTip.hidden = true; delete calcExplainTip.dataset.eq; }
                _scheduleAssistLayout(true);
                return;
            }
            // Telefon: ekranik nie ma miejsca na wiersze — przycisk „Rozpisz” obok wyniku
            // otwiera ten sam dymek co ≈ (cursor-hint, linie rozdzielone „/|”).
            if (calcExplainTip) {
                calcExplainTip.dataset.eq = [explain.title].concat(explain.rows.map(function(row) {
                    var v = Number(row[1]);
                    return row[0] + ': ' + (v < 0 ? '− ' : '') + formatMoneyNumber(Math.abs(v)) + ' zł';
                })).join('/|');
                calcExplainTip.dataset.hintClass = 'calc-eq';
                calcExplainTip.hidden = false;
            }
            // [EN] Te same etykiety co poprzednio (pensja 7000 → 7500): kwoty toczą się w miejscu.
            var oldDt = calcExplain.hidden ? [] : calcExplain.querySelectorAll('.calc-explain-rows dt');
            var oldDd = calcExplain.querySelectorAll('.calc-explain-rows dd');
            var oldTitle = calcExplain.querySelector('.calc-explain-title');
            if (oldTitle && oldDt.length === explain.rows.length && oldDd.length === oldDt.length &&
                explain.rows.every(function(row, ri) { return oldDt[ri].textContent === row[0]; })) {
                oldTitle.textContent = explain.title || '';
                explain.rows.forEach(function(row, ri) { numberFlow(oldDd[ri], _explainAmount(row[1])); });
                _scheduleAssistLayout(true);
                return;
            }
            var frag = document.createDocumentFragment();
            var title = document.createElement('div');
            title.className = 'calc-explain-title';
            title.textContent = explain.title || '';
            frag.appendChild(title);
            var list = document.createElement('dl');
            list.className = 'calc-explain-rows';
            explain.rows.forEach(function(row) {
                var dt = document.createElement('dt');
                dt.textContent = row[0];
                var dd = document.createElement('dd');
                numberFlow(dd, _explainAmount(row[1]));
                list.appendChild(dt);
                list.appendChild(dd);
            });
            frag.appendChild(list);
            calcExplain.textContent = '';
            calcExplain.appendChild(frag);
            calcExplain.hidden = false;
            _scheduleAssistLayout(true);
        }
        // Znacznik „≈" — kurs (góra) + pełna wartość (dół) w cursor-hint via /|. [[A2]]
        function _setApproxMark(on, res, fxMeta) {
            if (!calcApprox) return;
            var show = !!on || !!fxMeta;
            if (show) {
                var hintParts = [];
                if (fxMeta) hintParts.push('Kurs: ' + fxMeta);
                var exactLine = _hintResultText(res);
                if (exactLine) hintParts.push(exactLine);
                calcApprox.dataset.eq = hintParts.join('/|');
                calcApprox.dataset.hintClass = 'calc-eq';
                if (exactLine) calcApprox.dataset.exact = exactLine; else delete calcApprox.dataset.exact;
                calcApprox.setAttribute('aria-label', fxMeta ? 'Kurs i dokładna wartość — dotknij' : 'Dokładna wartość — dotknij');
                calcApprox.hidden = false;
            } else {
                calcApprox.hidden = true;
                delete calcApprox.dataset.eq;
                delete calcApprox.dataset.exact;
                delete calcApprox.dataset.hintClass;
                calcApprox.style.removeProperty('font-size');
            }
        }
        // *------------ Logika Animacji pojawiania się liczb/wyrażeń/wyniku* ----------------*
        // [EN] Render wyniku z lekką animacją pojawienia (Samsung-style) TYLKO zmienionej końcówki —
        // animuje się dodany/zmieniony znak, nie cała linijka. Statyczny wspólny prefiks zostaje
        // tekstem, a różnica trafia do ŚWIEŻEGO <span> (nowy element sam odpala animację CSS przy
        // wstawieniu — bez hacka z reflow). Definicja animacji + reduced-motion żyją w styles.css.
        // textContent czytany gdzie indziej (kopiowanie, „=") nadal zwraca pełny wynik.
        function _applyResultMarkupFromFit(prev, next) { // [EN] zawsze diff+anim — finalize nie nadpisuje _setResultMarkup
            if (next === '' || next === prev) return;
            renderCalcResult(prev, next);
        }
        var _flowBase = null; // [EN] wynik sprzed ostatniego toczenia (ponowny render po zawinięciu)
        var _flowLastReal = ''; // [EN] ostatni wynik inny niż „—”/„0” (baza toczenia po „—”)
        function renderCalcResult(prev, next) {
            if (next === '') {
                _setResultMarkup(calcResult, next);
                return;
            }
            if (next === prev) return; // [EN] drugi fit — nie kasuj świeżych spanów animacji
            // [EN] Toczenie (reduced-motion: CSS wyłącza). Dopisywanie na końcu (wpisywanie cyfr) zostaje
            // „Samsung-style” niżej. Samo przełamanie wiersza w trakcie toczenia → rysujemy toczenie
            // jeszcze raz z tej samej bazy, inaczej drugi fit uciąłby animację.
            // [EN] Komendy w trakcie pisania („dziś + 3 d…” → „—”): po powrocie wyniku toczymy od
            // ostatniego prawdziwego wyniku, a nie rysujemy wszystkiego od nowa.
            if (prev === '—' && _flowLastReal) {
                var base = _flowLastReal;
                _flowLastReal = next;
                // [EN] Ten sam wynik po „—” (dzi → dzis) wjeżdża jak przy pierwszym pokazaniu — bez animacji wyglądało,
                // jakby komenda nie zadziałała. Inny wynik toczy się od poprzedniego prawdziwego.
                if (base.replace(/\s/g, '') === next.replace(/\s/g, '')) { calcResult.textContent = ''; _appendAnimatedDigits(calcResult, next); return; }
                if (_renderFlow(calcResult, base, next)) { _flowBase = base; return; }
            }
            _flowLastReal = (next === '—') ? _flowLastReal : (next === '0' ? '' : next);
            var pFlow = prev.replace(/\s/g, ''), nFlow = next.replace(/\s/g, '');
            if (pFlow === nFlow) {
                if (_flowBase !== null && _resultAnimActive() && _renderFlow(calcResult, _flowBase, next)) return;
            } else if (!(pFlow && (nFlow.indexOf(pFlow) === 0 || pFlow.indexOf(nFlow) === 0)) && _renderFlow(calcResult, prev, next)) {
                // [EN] dopisanie/skasowanie na końcu (wpisywanie) → fuzja niżej, nie toczenie całej liczby
                _flowBase = prev;
                return;
            }
            _flowBase = null;
            var prevNL = prev.indexOf('\n') >= 0;
            var nextNL = next.indexOf('\n') >= 0;
            if (nextNL && !prevNL) { // [EN] wrap 1→2 linie — diff końcówki by zignorował \n (np. 12→13 cyfr)
                if (_calcResultFullText().replace(/\s/g, '') === next.replace(/\s/g, '') && _calcResultFullText().indexOf('\n') >= 0) return;
                var nlAt = next.indexOf('\n');
                calcResult.textContent = '';
                _appendResultMarkup(calcResult, next.slice(0, nlAt));
                calcResult.appendChild(document.createTextNode('\n'));
                _appendAnimatedDigits(calcResult, next.slice(nlAt + 1));
                return;
            }
            // [EN] Diff on digit core (ignore sep shuffles); animate each new digit — also with tight markup
            var pCore = prev.replace(/\s/g, ''), nCore = next.replace(/\s/g, '');
            var c = 0, lim = Math.min(pCore.length, nCore.length);
            while (c < lim && pCore.charAt(c) === nCore.charAt(c)) c++;
            if (c >= nCore.length) {
                // [EN] liveEval single-line format — nie zwijaj 2 wierszy przed fit
                if (!nextNL && prevNL && pCore === nCore) return;
                // [EN] samo złamanie 1→2 wiersz — animuj każdą cyfrę drugiej linii
                if (!prevNL && nextNL && pCore === nCore) {
                    var nlIdx = next.indexOf('\n');
                    calcResult.textContent = '';
                    _appendResultMarkup(calcResult, next.slice(0, nlIdx));
                    calcResult.appendChild(document.createTextNode('\n'));
                    _appendAnimatedDigits(calcResult, next.slice(nlIdx + 1));
                    return;
                }
                if (pCore.length > nCore.length && !prevNL && !nextNL) { // [EN] kasowanie: ostatnie znaki gasną, reszta dojeżdża
                    var oldWd = _contentLeft(calcResult);
                    calcResult.textContent = '';
                    var wrapD = document.createElement('span');
                    _appendResultMarkup(wrapD, next);
                    _flowGhost(wrapD, pCore.slice(nCore.length), 'trail');
                    calcResult.appendChild(wrapD);
                    _flowShiftFrom(calcResult, wrapD, oldWd);
                    _markResultAnim();
                    return;
                }
                _setResultMarkup(calcResult, next);
                return;
            }
            var splitIdx = _formattedIdxForCoreCount(next, c);
            var prefix = next.slice(0, splitIdx);
            var suffix = next.slice(splitIdx);
            var oldW = (prefix && !prevNL && !nextNL) ? _contentLeft(calcResult) : null;
            calcResult.textContent = '';
            var wrapP = calcResult;
            if (oldW !== null) { wrapP = document.createElement('span'); calcResult.appendChild(wrapP); }
            _appendResultMarkup(wrapP, prefix);
            _appendAnimatedDigits(calcResult, suffix);
            if (oldW !== null) _flowShiftFrom(calcResult, wrapP, oldW);
        }
        // *---------------------------------------------------------------------------------*
        function handleCalcAction(action) {
            var expr = calcExpr.value;

            if ((action >= '0' && action <= '9') || action === '.') {
                _beginFreshCalcAfterEquals();
                expr = calcExpr.value;
                if (action >= '0' && action <= '9') {
                    var focusedD = document.activeElement === calcExpr;
                    var sd = focusedD && calcExpr.selectionStart != null ? calcExpr.selectionStart : calcExpr.value.length;
                    var ed = focusedD && calcExpr.selectionEnd != null ? calcExpr.selectionEnd : calcExpr.value.length;
                    if (_calcWouldExceedDigitLimit(calcExpr.value, sd, ed, action)) {
                        var nextVal = calcExpr.value.slice(0, sd) + action + calcExpr.value.slice(ed);
                        _calcLimitNotice(nextVal, nextVal.length > CALC_MAX_EXPR_CHARS ? 'chars' : 'digits');
                        return;
                    }
                }
                _insertCalcExprText(action);
                return;
            }

            // Smart „()" jak w Samsungu: domknij nawias, gdy jest co domknąć i poprzedni
            // znak to liczba / ) / „.", w przeciwnym razie otwórz nowy.
            if (action === '()') {
                _beginFreshCalcAfterEquals();
                var focused = document.activeElement === calcExpr;
                var pos = focused && calcExpr.selectionStart != null ? calcExpr.selectionStart : calcExpr.value.length;
                var before = calcExpr.value.slice(0, pos);
                var opens = (before.match(/\(/g) || []).length;
                var closes = (before.match(/\)/g) || []).length;
                var prev = before.slice(-1);
                // zamknij po liczbie, „)”, zmiennej, ∞, π, ! — „(1+n” → „(1+n)”; samo „(” albo „+” → otwórz nowy
                var canClose = opens > closes && /[\d.)a-zA-Zπ∞!²³]/.test(prev);
                _insertCalcExprText(canClose ? ')' : '(');
                return;
            }

            if (action === '%') {
                STATE.calc.justEvaluated = false;
                // [EN] Insert literal '%' — parseNaturalShortcuts already implements the Samsung
                // semantics („100+10%" = 110, łańcuch „100+10%+5%" = 115,5) POPRAWNIE. Wcześniejsze
                // rozwijanie w tym miejscu dublowało tę logikę z błędem (baza bez nawiasów → „210,5"),
                // psuło drugi tap % i zawsze przeskakiwało kursor na koniec.
                _insertCalcExprText('%');
                return;
            }

            if (action === '⌫') {
                STATE.calc.justEvaluated = false;
                var focused = document.activeElement === calcExpr;
                var s = focused ? calcExpr.selectionStart : expr.length;
                var eb = focused ? calcExpr.selectionEnd : expr.length;
                if (s !== eb) _calcEditRange(s, eb, '');
                else if (s > 0) _calcEditRange(s - 1, s, '');
                liveEval();
                return;
            }

            if (action === 'AC') {
                var clearedExpr = calcExpr.value;
                var wasResult = STATE.calc.justEvaluated;
                var acFocused = document.activeElement === calcExpr;
                if (clearedExpr) _calcEditRange(0, clearedExpr.length, '');
                if (!acFocused && !wasResult && clearedExpr.trim().length >= _CALC_AC_UNDO_MIN) {
                    showToast('Wyczyszczono działanie', '', {
                        action: 'Cofnij',
                        onAction: function() {
                            if (calcExpr.value) return; // użytkownik zaczął już nowe działanie
                            calcExpr.value = clearedExpr;
                            liveEval();
                        }
                    });
                }
                STATE.calc.lastResult = null;
                STATE.calc.lastUnit = null;
                STATE.calc.ans = null;
                STATE.calc.justEvaluated = false;
                liveEval();
                return;
            }

            if (action === '+' || action === '−' || action === '×' || action === '÷') {
                STATE.calc.justEvaluated = false;
                _insertCalcExprText(action);
                return;
            }

            if (action === '=') {
                var res = evalCalcExpression(expr);
                if (!expr.trim()) return;
                // Nie twórz śmieciowego duplikatu historii przy kolejnym '=' na już zatwierdzonym wyniku.
                if (STATE.calc.justEvaluated) return;
                // [EN] Kroki: „=” daje wynik do pola (jak kalkulator) albo — z ustawieniem — od razu rozwiązanie.
                if (res.kind === 'steps') {
                    if (!res.explain) return;
                    if (_stepsHistoryExpr !== expr) { // historia dzieli wpis po „ = ”, więc znaki w środku bez spacji
                        var compactEq = function(t) { return String(t).replace(/\s*=\s*/g, '='); };
                        addHistory(compactEq(expr) + ' = ' + compactEq(res.text));
                        _stepsHistoryExpr = expr;
                    }
                    if (res.value !== null) STATE.calc.ans = res.value;
                    if (_equalsStepsOnce || (STATE.settings && STATE.settings.equalsOpensSteps)) { openStepsView(res.explain); return; }
                    // [EN] „=” jak w kalkulatorze (pomysł Mateusza 2026-11-28, v1.06.08): liczba trafia do pola i liczymy dalej;
                    //      kroki pod przyciskiem „Kroki”. Postać dokładna (1/e⁶), gdy silnik czyta ją z powrotem jako tę samą liczbę.
                    if (res.value === null || !isFinite(res.value)) { STATE.calc.justEvaluated = true; return; } // [EN] równanie, pochodna, ∞: zadanie zostaje
                    var back = _stepsResultToField(res);
                    _equalsStepsKept = { field: back, explain: res.explain };
                    calcExpr.value = back;
                    calcExpr.setSelectionRange(back.length, back.length);
                    STATE.calc.justEvaluated = true;
                    STATE.calc._evalText = back;
                    STATE.calc._evalUnit = null;
                    liveEval();
                    return;
                }
                // Duża liczba całkowita (BigInt) — grouped text w polu (nie surowy bigStr)
                if (res.big) {
                    addHistory(expr + ' = ' + res.text);
                    STATE.calc.ans = res.bigStr;
                    calcExpr.value = _calcEqualsExprText(res) || res.text;
                    calcExpr.setSelectionRange(calcExpr.value.length, calcExpr.value.length);
                    STATE.calc.justEvaluated = true;
                    STATE.calc._evalText = calcExpr.value;
                    STATE.calc._evalUnit = null;
                    liveEval();
                    return;
                }
                // Wynik daty/czasu / tekst — historia + wynik w polu gdy da się go sensownie wpisać
                if (res.text != null) {
                    addHistory(expr + ' = ' + res.text);
                    if (res.value !== null) STATE.calc.ans = res.value;
                    var txtAns = _calcEqualsExprText(res);
                    if (txtAns) {
                        calcExpr.value = txtAns;
                        calcExpr.setSelectionRange(calcExpr.value.length, calcExpr.value.length);
                    }
                    STATE.calc.justEvaluated = true;
                    STATE.calc._evalText = calcExpr.value;
                    STATE.calc._evalUnit = null;
                    liveEval();
                    return;
                }
                if (res.value !== null) {
                    var ansText = _calcEqualsExprText(res);
                    addHistory(expr + ' = ' + formatCalcResult(res));
                    STATE.calc.ans = res.value;
                    if (ansText) {
                        calcExpr.value = ansText;
                        calcExpr.setSelectionRange(calcExpr.value.length, calcExpr.value.length);
                    }
                    STATE.calc.justEvaluated = true;
                    STATE.calc._evalText = calcExpr.value;
                    STATE.calc._evalUnit = res.kind === 'physical' || res.kind === 'duration' ? res.unit : null;
                    liveEval();
                }
                return;
            }
        }

        var _equalsStepsOnce = false; // [EN] przytrzymanie „=” bez przesunięcia: jednorazowo kroki zamiast wyniku do pola
        var _equalsStepsKept = null; // [EN] { field, explain } — kroki zadania, którego wynik stoi w polu po „=”
        // [EN] Wynik kroków do pola: dokładny zapis, gdy parser daje z niego tę samą wartość; inaczej liczba dziesiętna.
        function _stepsResultToField(res) {
            var t = String(res.text || '').replace(/\n/g, ' ').trim();
            try {
                var r = t ? evalCalcExpression(t) : null;
                if (r && r.value !== null && Math.abs(r.value - res.value) <= 1e-9 * (1 + Math.abs(res.value))) return t;
            } catch (e) { /* [EN] nieczytelny zapis — liczba dziesiętna */ }
            return _calcEqualsExprText({ value: res.value, unit: null, text: null, kind: 'number' }) || String(res.value);
        }
        function formatNumber(str) {
            var num = parseFloat(normalizeNumberText(str));
            if (isNaN(num)) return str;
            return formatLocaleNumber(num, 10);
        }

        function updateCalcDisplay() {
            liveEval();
        }

        /* ── K12 — menu pozycji (historia, lista notatek) pod prawym klawiszem i z klawiatury
           (klawisz menu / Shift+F10, Delete). Dotyk zostaje przy własnych gestach
           (przytrzymanie = kopiuj, przesunięcie = usuń), więc contextmenu z palca
           (Android) tylko tłumimy. Wygląd i zamykanie jak menu formatów kopiowania. */
        var _itemMenu = null, _itemMenuReturn = null;
        function _hideItemMenu(restoreFocus) {
            if (!_itemMenu || _itemMenu.hidden) return;
            _itemMenu.hidden = true;
            if (restoreFocus && _itemMenuReturn && _itemMenuReturn.isConnected) _itemMenuReturn.focus();
            _itemMenuReturn = null;
        }
        function _ensureItemMenu() {
            if (_itemMenu) return;
            _itemMenu = document.createElement('div');
            _itemMenu.className = 'np-ctx-menu calc-copy-menu item-ctx-menu';
            _itemMenu.hidden = true;
            _itemMenu.setAttribute('role', 'menu');
            document.body.appendChild(_itemMenu);
            document.addEventListener('pointerdown', function(e) {
                if (_itemMenu && !_itemMenu.hidden && !_itemMenu.contains(e.target)) _hideItemMenu(false);
            });
            _itemMenu.addEventListener('keydown', function(e) {
                var btns = Array.prototype.slice.call(_itemMenu.querySelectorAll('button'));
                var i = btns.indexOf(document.activeElement);
                if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); _hideItemMenu(true); }
                else if (e.key === 'ArrowDown') { e.preventDefault(); btns[(i + 1) % btns.length].focus(); }
                else if (e.key === 'ArrowUp') { e.preventDefault(); btns[(i - 1 + btns.length) % btns.length].focus(); }
                else if (e.key === 'Tab') _hideItemMenu(false);
            });
        }
        // items: [{ label, run, danger }]
        function _showItemMenu(x, y, items, opts) {
            _ensureItemMenu();
            opts = opts || {};
            if (!items || !items.length) return;
            _itemMenu.replaceChildren();
            _itemMenu.setAttribute('aria-label', opts.label || 'Akcje');
            items.forEach(function(it) {
                var btn = document.createElement('button');
                btn.type = 'button';
                btn.className = 'np-ctx-btn calc-copy-menu-btn' + (it.danger ? ' is-danger' : '');
                btn.setAttribute('role', 'menuitem');
                btn.textContent = it.label;
                btn.addEventListener('click', function(e) {
                    e.preventDefault();
                    e.stopPropagation();
                    _hideItemMenu(false);
                    it.run();
                });
                _itemMenu.appendChild(btn);
            });
            _itemMenu.hidden = false;
            _itemMenu.style.left = '0';
            _itemMenu.style.top = '0';
            var rect = _itemMenu.getBoundingClientRect();
            _itemMenu.style.left = Math.min(Math.max(8, x), window.innerWidth - rect.width - 8) + 'px';
            _itemMenu.style.top = Math.min(Math.max(8, y), window.innerHeight - rect.height - 8) + 'px';
            _itemMenuReturn = opts.returnFocus || null;
            if (opts.focusFirst) _itemMenu.querySelector('button').focus();
        }
        function _bindItemContextMenu(el, getItems, label) {
            var kbOpenedAt = 0;
            function open(kb, x, y) {
                var from = document.activeElement && el.contains(document.activeElement) ? document.activeElement : el;
                if (kb) { var r = from.getBoundingClientRect(); x = r.left + 12; y = r.bottom + 4; }
                _showItemMenu(x, y, getItems(), { label: label, focusFirst: kb, returnFocus: from });
            }
            el.addEventListener('pointerdown', function(e) { el._ctxPtr = e.pointerType; });
            // Shift+F10 / klawisz menu obsługujemy sami — Mac nie ma klawisza menu, a natywne
            // contextmenu z klawiatury nie wszędzie przychodzi. F10 to tylko alias (tablety).
            el.addEventListener('keydown', function(e) {
                el._ctxPtr = 'keyboard';
                if (e.key === 'ContextMenu' || (e.key === 'F10' && e.shiftKey)) {
                    e.preventDefault();
                    kbOpenedAt = Date.now();
                    open(true);
                }
            });
            el.addEventListener('contextmenu', function(e) {
                e.preventDefault();
                if (el._ctxPtr === 'touch' || el._ctxPtr === 'pen') return;
                if (Date.now() - kbOpenedAt < 400) return; // już otwarte z keydown
                open(el._ctxPtr === 'keyboard' || (e.clientX === 0 && e.clientY === 0), e.clientX, e.clientY);
            });
        }
        function _isDeleteKey(e) {
            return (e.key === 'Delete' || e.key === 'Backspace') && !e.metaKey && !e.ctrlKey && !e.altKey;
        }

        function bindLongPressCopy(el, getText) {
            if (!el) return;
            var timer = null;
            var copied = false;
            function clearTimer() {
                if (timer) clearTimeout(timer);
                timer = null;
            }
            el.addEventListener('pointerdown', function() {
                copied = false;
                clearTimer();
                timer = setTimeout(function() {
                    var text = getText ? getText() : el.textContent.trim();
                    if (!text) return;
                    copied = true;
                    el.dataset.longPressed = 'true';
                    hapticTap(35);
                    copyText(text).then(function() {
                        _toastCopied(text);
                    }).catch(function() {
                        showToast('Nie udało się skopiować', 'error');
                    });
                }, 550);
            });
            ['pointerup', 'pointercancel', 'pointerleave'].forEach(function(eventName) {
                el.addEventListener(eventName, clearTimer);
            });
            el.addEventListener('click', function(e) {
                if (!copied && el.dataset.longPressed !== 'true') return;
                e.preventDefault();
                e.stopPropagation();
                setTimeout(function() {
                    delete el.dataset.longPressed;
                    copied = false;
                }, 0);
            }, true);
        }

        bindCalcResultCopy(calcResult);

        // [PL] Szybka akcja w stylu launchera: zwykły Enter nadal zatwierdza działanie
        // (naturalne dla kalkulatora), a Cmd/Ctrl+Enter kopiuje bieżący wynik bez zmiany wyrażenia.
        function copyCurrentCalcResult() {
            var fm = _calcCopyFormatsNow();
            if (!fm || !fm.withUnit) return;
            copyText(fm.withUnit).then(function() { _toastCopied(fm.withUnit); })
                .catch(function() { showToast('Nie udało się skopiować', 'error'); });
        }
        if (calcCopyBtn) calcCopyBtn.addEventListener('click', copyCurrentCalcResult);

        bindLongPressCopy(calcApprox, function() {
            if (calcApprox.dataset.exact) return calcApprox.dataset.exact;
            if (STATE.calc.lastResult !== null) return String(STATE.calc.lastResult);
            return calcResult.textContent.trim();
        });

        function bindCopyBox(el) {
            bindLongPressCopy(el, function() {
                var text = el.textContent.trim();
                if (!text) return;
                return text;
            });
        }
        bindCopyBox(graphResult);

        /* ============================================================
           [EN] Calculator History
           ============================================================ */
        // Pozycja historii to obiekt {text, pinned}. Stare wpisy (czyste stringi) migrują w locie.
        // ts: czas ostatniego policzenia (K19); 0 = wpis sprzed wersji z datami → „Wcześniej”.
        function _histNormalize(item) {
            if (typeof item === 'string') return { text: item, pinned: false, ts: 0 };
            var ts = item && typeof item.ts === 'number' && isFinite(item.ts) ? item.ts : 0;
            return { text: (item && item.text) || '', pinned: !!(item && item.pinned), ts: ts };
        }
        // Przypięte NIE liczą się do limitu i nigdy nie wypadają; trzymamy 50 najnowszych nieprzypiętych.
        var HISTORY_CAP = 50;
        function _histEnforceCap() {
            var kept = 0;
            STATE.history = STATE.history.filter(function(it) {
                if (it.pinned) return true;
                kept++;
                return kept <= HISTORY_CAP;
            });
        }
        // Nagłówek grupy dnia: Dziś / Wczoraj / „5 lis” (inny rok: „5 lis 2025”).
        function _histDayLabel(ts) {
            if (!ts) return 'Wcześniej';
            var d = new Date(ts), now = new Date();
            var day0 = function(x) { return new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime(); };
            var diff = Math.round((day0(now) - day0(d)) / 86400000);
            if (diff === 0) return 'Dziś';
            if (diff === 1) return 'Wczoraj';
            var opts = { day: 'numeric', month: 'short' };
            if (d.getFullYear() !== now.getFullYear()) opts.year = 'numeric';
            return d.toLocaleDateString('pl-PL', opts);
        }
        function _histGroupHeader(label) {
            var li = document.createElement('li');
            li.className = 'history-day';
            li.setAttribute('role', 'presentation');
            li.textContent = label;
            return li;
        }
        /* [EN] Klik w historię = „użyj tego dalej". Wstawiany tekst MUSI być czymś,
           co silnik umie policzyć — inaczej w polu lądował śmieć. Realny przypadek:
           „30.1 = 30.1.2026 (piątek)" → klik wstawiał „30.1.2026(piątek)" i wynik „—",
           bo opisowy nawias z nazwą dnia nie jest częścią wyrażenia.
           Kolejność prób: wynik → wynik bez opisu w nawiasie → samo działanie. */
        function _historyReusableText(resultPart, exprPart) {
            var cands = [];
            function add(t) {
                t = String(t == null ? '' : t).trim();
                if (t && cands.indexOf(t) === -1) cands.push(t);
            }
            // Najpierw SUROWY tekst wyniku - silnik umie go odczytac, a w polu
            // wyglada tak, jak w historii („30.1.2026 (piatek)", nie „30.1.2026(piatek)").
            add(resultPart);
            add(String(resultPart || '').replace(/\s*\([^)]*\)\s*$/, '')); // bez opisu w nawiasie
            add(normalizeNumberText(resultPart).replace(/\u00b2/g, '2').replace(/\u00b3/g, '3'));
            for (var i = 0; i < cands.length; i++) {
                try {
                    var r = evalCalcExpression(cands[i], { preview: true });
                    if (r && !r.pendingFx && (r.value !== null || r.text != null || r.big)) {
                        return { text: cands[i], isResult: true };
                    }
                } catch (e) { /* próbuj następnego kandydata */ }
            }
            return exprPart ? { text: exprPart, isResult: false } : null;
        }
        // Powtórka tego samego działania nie dubluje wpisu: nieprzypięty wraca na górę,
        // przypięty zostaje na swoim miejscu (tylko odświeża czas).
        function addHistory(entry) {
            var now = Date.now();
            var dup = null;
            STATE.history.forEach(function(it) { if (!dup && it.text === entry) dup = it; });
            if (dup && dup.pinned) {
                dup.ts = now;
            } else {
                if (dup) STATE.history.splice(STATE.history.indexOf(dup), 1);
                STATE.history.unshift({ text: entry, pinned: false, ts: now });
            }
            _histEnforceCap();
            saveHistory();
            renderHistory();
            invalidateStdACSuggestions();
        }

        // focusNext: usunięcie z klawiatury przenosi fokus na sąsiedni wpis (lista się przerysowuje).
        function _histDeleteWithUndo(item, focusNext) {
            var idx = STATE.history.indexOf(item);
            if (idx !== -1) { STATE.history.splice(idx, 1); saveHistory(); }
            hapticTap(30);
            renderHistory();
            if (focusNext) {
                var halves = historyList.querySelectorAll('.history-item .expr[tabindex], .history-item .result[tabindex]');
                var target = halves[Math.min(idx * 2, halves.length - 1)];
                if (target) target.focus();
            }
            showToast('Usunięto wpis', '', idx === -1 ? null : {
                action: 'Cofnij',
                onAction: function() {
                    if (STATE.history.indexOf(item) !== -1) return;
                    STATE.history.splice(Math.min(idx, STATE.history.length), 0, item);
                    saveHistory();
                    renderHistory();
                    showToast('Przywrócono wpis', 'success');
                }
            });
        }
        var _historyQuery = '';
        // Ikona UI ze sprite'u (jak w nagłówku) — zamiast emoji, które każdy system rysuje inaczej.
        function _uiIcon(id) {
            var svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
            svg.setAttribute('class', 'ui-icon');
            svg.setAttribute('aria-hidden', 'true');
            var use = document.createElementNS('http://www.w3.org/2000/svg', 'use');
            use.setAttribute('href', '#' + id);
            svg.appendChild(use);
            return svg;
        }
        function _histEmptyState(iconId, msg) {
            var li = document.createElement('li');
            li.className = 'empty-state';
            var iconDiv = document.createElement('div');
            iconDiv.className = 'icon';
            iconDiv.appendChild(_uiIcon(iconId));
            var p = document.createElement('p');
            p.textContent = msg;
            li.appendChild(iconDiv);
            li.appendChild(p);
            return li;
        }

        function renderHistory() {
            if (typeof renderCalcTape === 'function') renderCalcTape();
            numberFlow(historyCount, String(STATE.history.length));
            // „Wyczyść" nieaktywne, gdy nie ma czego czyścić (puste albo same przypięte).
            if (clearHistoryBtn) clearHistoryBtn.disabled = !STATE.history.some(function(it) { return !it.pinned; });
            historyList.replaceChildren();
            if (STATE.history.length === 0) {
                historyList.appendChild(_histEmptyState('i-history', 'Brak historii — zacznij liczyć!'));
                return;
            }
            // Przypięte na górze (zachowując kolejność), reszta poniżej; potem filtr szukania.
            var pinned = STATE.history.filter(function(it) { return it.pinned; });
            var rest = STATE.history.filter(function(it) { return !it.pinned; });
            var ordered = pinned.concat(rest);
            // „zlot” znajduje „złoty” — porównanie bez polskich znaków (K20).
            var q = _plFold(_historyQuery || '');
            if (q) ordered = ordered.filter(function(it) { return _plFold(it.text).indexOf(q) !== -1; });
            if (ordered.length === 0) {
                historyList.appendChild(_histEmptyState('i-search', 'Brak wyników dla „' + _historyQuery + '"'));
                return;
            }
            var lastGroup = null;
            ordered.forEach(function(item) {
                var group = item.pinned ? 'Przypięte' : _histDayLabel(item.ts);
                if (group !== lastGroup) {
                    // Jedna grupa „Dziś” bez przypiętych — nagłówek nic nie mówi, pomijamy.
                    var only = !pinned.length && lastGroup === null && rest.every(function(it) { return _histDayLabel(it.ts) === group; });
                    if (!only) historyList.appendChild(_histGroupHeader(group));
                    lastGroup = group;
                }
                var li = document.createElement('li');
                li.className = 'history-item' + (item.pinned ? ' is-pinned' : '');
                var parts = item.text.split(' = ');
                var exprPart = parts[0] || item.text;
                var resultPart = parts.length > 1 ? parts.slice(1).join(' = ') : '';

                // Warstwa treści, która zjeżdża w lewo przy swipe (pod nią czerwone „Usuń").
                var content = document.createElement('div');
                content.className = 'history-item-content';
                // [EN] Safe DOM creation — no innerHTML, no XSS
                var spanExpr = document.createElement('span');
                spanExpr.className = 'expr';
                spanExpr.textContent = exprPart;
                var spanResult = document.createElement('span');
                spanResult.className = 'result';
                spanResult.textContent = resultPart;
                // [EN] Wiersz historii ma DWIE polowy i kazda robi co innego:
                // dotkniesz dzialania - wraca to, co bylo WPISANE (mozna poprawic i policzyc
                // jeszcze raz); dotkniesz wyniku - wraca WYNIK (liczysz dalej).
                // Wczesniej caly wiersz dawal tylko wynik i nie dalo sie odzyskac wejscia.
                if (exprPart) {
                    spanExpr.setAttribute('data-hint', 'Wróć do tego działania');
                    spanExpr.setAttribute('role', 'button');
                    spanExpr.setAttribute('tabindex', '0');
                    spanExpr.setAttribute('aria-label', 'Przywróć działanie: ' + exprPart);
                }
                if (resultPart) {
                    spanResult.setAttribute('data-hint', 'Licz dalej na tym wyniku');
                    spanResult.setAttribute('role', 'button');
                    spanResult.setAttribute('tabindex', '0');
                    spanResult.setAttribute('aria-label', 'Użyj wyniku: ' + resultPart);
                }

                // Akcje pozycji: przypnij + kopiuj. stopPropagation, by nie odpalić reuse na klik wiersza.
                var actions = document.createElement('div');
                actions.className = 'history-item-actions';
                var pinBtn = document.createElement('button');
                pinBtn.type = 'button';
                pinBtn.className = 'history-item-btn hist-pin';
                pinBtn.appendChild(_uiIcon('i-pin'));
                pinBtn.title = item.pinned ? 'Odepnij' : 'Przypnij';
                pinBtn.setAttribute('aria-label', item.pinned ? 'Odepnij' : 'Przypnij');
                pinBtn.setAttribute('aria-pressed', item.pinned ? 'true' : 'false');
                pinBtn.addEventListener('click', function(e) {
                    e.stopPropagation();
                    item.pinned = !item.pinned;
                    _histEnforceCap();
                    saveHistory();
                    renderHistory();
                });
                var copyBtn = document.createElement('button');
                copyBtn.type = 'button';
                copyBtn.className = 'history-item-btn hist-copy';
                copyBtn.appendChild(_uiIcon('i-copy'));
                copyBtn.title = 'Kopiuj';
                copyBtn.setAttribute('aria-label', 'Kopiuj pozycję');
                copyBtn.addEventListener('click', function(e) {
                    e.stopPropagation();
                    copyText(item.text).then(function() { _toastCopied(item.text); })
                        .catch(function() { showToast('Nie udało się skopiować', 'error'); });
                });
                var npBtn = document.createElement('button');
                npBtn.type = 'button';
                npBtn.className = 'history-item-btn hist-notepad';
                npBtn.appendChild(_uiIcon('i-notes'));
                npBtn.title = 'Do notatnika';
                npBtn.setAttribute('aria-label', 'Wyślij do notatnika');
                npBtn.addEventListener('click', function(e) {
                    e.stopPropagation();
                    appendToNotepad(exprPart.trim(), { open: true, focus: true });
                });
                actions.appendChild(pinBtn);
                actions.appendChild(copyBtn);
                actions.appendChild(npBtn);

                content.appendChild(spanExpr);
                content.appendChild(spanResult);
                content.appendChild(actions);

                // Czerwony przycisk „Usuń" odsłaniany swipe'em w lewo (siedzi POD warstwą treści).
                var delBtn = document.createElement('button');
                delBtn.type = 'button';
                delBtn.className = 'history-item-delete';
                delBtn.textContent = 'Usuń';
                delBtn.title = 'Usuń wpis';
                delBtn.setAttribute('aria-label', 'Usuń wpis');
                delBtn.tabIndex = -1;

                // Nakładka potwierdzenia („mały ekranik": Usunąć? Anuluj / Usuń) — chroni przed przypadkiem.
                var confirm = document.createElement('div');
                confirm.className = 'history-item-confirm';
                var confirmMsg = document.createElement('span');
                confirmMsg.className = 'history-item-confirm-msg';
                confirmMsg.textContent = 'Usunąć wpis?';
                var noBtn = document.createElement('button');
                noBtn.type = 'button';
                noBtn.className = 'history-confirm-btn no';
                noBtn.textContent = 'Anuluj';
                noBtn.setAttribute('aria-label', 'Anuluj usuwanie');
                var yesBtn = document.createElement('button');
                yesBtn.type = 'button';
                yesBtn.className = 'history-confirm-btn yes';
                yesBtn.textContent = 'Usuń';
                yesBtn.setAttribute('aria-label', 'Potwierdź usunięcie');
                confirm.appendChild(confirmMsg);
                confirm.appendChild(noBtn);
                confirm.appendChild(yesBtn);

                li.appendChild(delBtn);
                li.appendChild(content);
                li.appendChild(confirm);

                bindLongPressCopy(content, function() { return item.text; });
                content.addEventListener('click', function(e) {
                    if (content.dataset.longPressed === 'true') {
                        delete content.dataset.longPressed;
                        return;
                    }
                    if (li._swipeHandled) return;                       // świeży swipe — nie traktuj jako klik
                    if (li._swipeJustOpened && (Date.now() - li._swipeJustOpened) < 400) return; // [EN] tap right after swipe ≠ close
                    if (li.classList.contains('swiped') || li.classList.contains('confirming')) {
                        _histSwipeClose(li, content);                  // odsłonięte → klik chowa, nie przywraca
                        return;
                    }
                    // [EN] Klik w lewa polowe = wroc do DZIALANIA, w prawa = uzyj WYNIKU.
                    var onExpr = !!(e && e.target && e.target.closest && e.target.closest('.expr'));
                    var reuse = (onExpr && exprPart)
                        ? { text: exprPart, isResult: false }
                        : _historyReusableText(resultPart, exprPart);
                    if (reuse) {
                        var reusedNorm = reuse.text;
                        calcExpr.value = reusedNorm;
                        STATE.calc.justEvaluated = !!reuse.isResult;
                        if (reuse.isResult) {
                            var reusedNum = parseFloat(reusedNorm);
                            // Duża liczba całkowita: trzymaj dokładny string (nie float, by nie zgubić cyfr).
                            if (/^-?\d+$/.test(reusedNorm) && reusedNorm.replace('-', '').length > 15) {
                                STATE.calc.ans = reusedNorm;
                            } else if (isFinite(reusedNum)) {
                                STATE.calc.ans = reusedNum;
                            }
                        }
                        calcExpr.setSelectionRange(calcExpr.value.length, calcExpr.value.length);
                        liveEval();
                        switchTab('calculator');
                        closeHistoryDrawer();
                        showToast(reuse.isResult ? 'Przywrócono wynik' : 'Przywrócono działanie', 'success');
                    }
                });
                delBtn.addEventListener('pointerdown', function(e) {
                    e.preventDefault();
                    e.stopPropagation();
                    if (!li.classList.contains('swiped') && !li.classList.contains('swiping')) return;
                    li.classList.add('confirming');
                    hapticTap(15);
                    _histArmConfirmAutoClose(li, content);
                });
                noBtn.addEventListener('click', function(e) {
                    e.stopPropagation();
                    _histSwipeClose(li, content);
                });
                yesBtn.addEventListener('click', function(e) {
                    e.stopPropagation();
                    _histDeleteWithUndo(item);
                });
                _bindItemContextMenu(content, function() {
                    return [
                        { label: item.pinned ? 'Odepnij' : 'Przypnij', run: function() { pinBtn.click(); } },
                        { label: 'Kopiuj', run: function() { copyBtn.click(); } },
                        { label: 'Do notatnika', run: function() { npBtn.click(); } },
                        { label: 'Usuń', danger: true, run: function() { _histDeleteWithUndo(item); } },
                    ];
                }, 'Wpis historii');
                // Połówki mają role=button — Enter/spacja działa jak klik; Delete usuwa wpis.
                content.addEventListener('keydown', function(e) {
                    var half = e.target.closest && e.target.closest('.expr, .result');
                    if (half && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); half.click(); }
                    else if (_isDeleteKey(e)) { e.preventDefault(); _histDeleteWithUndo(item, true); }
                });
                _bindHistorySwipe(li, content);
                historyList.appendChild(li);
            });
            // Limit ucinał starsze wpisy po cichu — przy pełnej liście mówimy o nim wprost.
            if (!q && rest.length >= HISTORY_CAP) {
                var cap = document.createElement('li');
                cap.className = 'history-cap-note';
                cap.textContent = 'Pokazano ' + HISTORY_CAP + ' ostatnich obliczeń — przypnij wpis, by zachować go na stałe.';
                historyList.appendChild(cap);
            }
        }

        // ── Swipe-to-delete dla wpisu historii ──────────────────────────────
        // Treść jedzie w lewo, odsłaniając „Usuń"; klik „Usuń" pokazuje nakładkę potwierdzenia.
        // Pionowy scroll listy zostaje natywny (touch-action: pan-y); poziomy gest przejmujemy.
        var _HIST_SWIPE_OPEN = -84;     // px odsłonięcia przycisku „Usuń"
        var _histConfirmTimer = null;
        function _histSetX(content, x, animate) {
            content.style.transition = animate ? '' : 'none';
            content.style.transform = x ? ('translateX(' + x + 'px)') : '';
        }
        function _histSwipeClose(li, content) {
            li.classList.remove('swiped', 'swiping', 'confirming');
            if (_histConfirmTimer) { clearTimeout(_histConfirmTimer); _histConfirmTimer = null; }
            _histSetX(content, 0, true);
        }
        function _histSwipeOpen(li, content, markFresh) {
            li.classList.remove('swiping');
            li.classList.add('swiped');
            _histSetX(content, _HIST_SWIPE_OPEN, true);
            if (markFresh) li._swipeJustOpened = Date.now();
        }
        function _histArmConfirmAutoClose(li, content) {
            if (_histConfirmTimer) clearTimeout(_histConfirmTimer);
            _histConfirmTimer = setTimeout(function() { _histSwipeClose(li, content); }, 5000);
        }
        function _bindHistorySwipe(li, content) {
            var delBtn = li.querySelector('.history-item-delete');
            var startX = 0, startY = 0, dragging = false, decided = false, horizontal = false, curX = 0;
            function _openConfirmFromRelease(e) {
                if (!delBtn || li.classList.contains('confirming')) return;
                var rect = delBtn.getBoundingClientRect();
                if (e.clientX >= rect.left && e.clientX <= rect.right &&
                    e.clientY >= rect.top && e.clientY <= rect.bottom) {
                    li.classList.add('confirming');
                    hapticTap(15);
                    _histArmConfirmAutoClose(li, content);
                }
            }
            content.addEventListener('pointerdown', function(e) {
                if (e.pointerType === 'mouse' && e.button !== 0) return;
                startX = e.clientX; startY = e.clientY;
                dragging = true; decided = false; horizontal = false;
                curX = li.classList.contains('swiped') ? _HIST_SWIPE_OPEN : 0;
            });
            content.addEventListener('pointermove', function(e) {
                if (!dragging) return;
                var dx = e.clientX - startX, dy = e.clientY - startY;
                if (!decided) {
                    if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return;   // za mały ruch — czekaj
                    decided = true;
                    horizontal = Math.abs(dx) > Math.abs(dy);
                    if (horizontal) {
                        // Przejmujemy gest: ubij długie-przytrzymanie-kopiuj (nasłuchuje 'pointerleave').
                        try { content.dispatchEvent(new Event('pointerleave')); } catch (_) {}
                        try { content.setPointerCapture(e.pointerId); } catch (_) {}
                        li.classList.remove('confirming');
                        li.classList.add('swiping'); // odsłoń „Usuń" dopiero TERAZ (w spoczynku ukryty — bez prześwitu)
                    }
                }
                if (!horizontal) return;        // gest pionowy → zostaw natywnemu scrollowi
                e.preventDefault();
                var base = li.classList.contains('swiped') ? _HIST_SWIPE_OPEN : 0;
                var x = base + dx;
                if (x > 0) x = 0;                                       // tylko w lewo
                if (x < _HIST_SWIPE_OPEN - 24) x = _HIST_SWIPE_OPEN - 24; // lekki opór za progiem
                curX = x;
                _histSetX(content, x, false);
            });
            function settle(e) {
                if (!dragging) return;
                dragging = false;
                if (!horizontal) return;
                li._swipeHandled = true;                                // zablokuj klik-reuse tuż po swipe
                setTimeout(function() { li._swipeHandled = false; }, 60);
                if (curX <= _HIST_SWIPE_OPEN / 2) {
                    _histSwipeOpen(li, content, true);
                    if (e) _openConfirmFromRelease(e);                  // [EN] release on „Usuń" = confirm in one gesture
                } else _histSwipeClose(li, content);
            }
            content.addEventListener('pointerup', settle);
            content.addEventListener('pointercancel', function(e) {
                if (!dragging) return;
                dragging = false;
                if (horizontal) {
                    if (curX <= _HIST_SWIPE_OPEN / 2) {
                        _histSwipeOpen(li, content, true);
                        if (e) _openConfirmFromRelease(e);
                    } else _histSwipeClose(li, content);
                }
            });
        }

        /* ── K24 — fokus w oknach (⚙️, historia, ściąga) ─────────────────────────
           Z klawiatury: po otwarciu fokus idzie na przycisk zamknięcia, Tab krąży w oknie,
           po zamknięciu wraca tam, skąd okno otwarto. Przy dotyku/myszy nic nie ruszamy:
           iOS zostawia fokus w polu kalkulatora, a oddanie go wysunęłoby klawiaturę. */
        var _inputModality = 'pointer';
        document.addEventListener('keydown', function(e) {
            if (e.key === 'Tab' || e.key === 'Enter' || e.key === ' ' || e.key === 'Escape') _inputModality = 'keyboard';
        }, true);
        document.addEventListener('pointerdown', function() { _inputModality = 'pointer'; }, true);
        // Tablica może być jeszcze nieprzypisana: układ historii (dok/szuflada) liczy się przy
        // starcie, zanim wykonanie dojdzie do tej linii — stąd `|| []` w obu funkcjach niżej.
        var _dialogStack = [];
        function _dialogFocusables(el) {
            return Array.prototype.filter.call(el.querySelectorAll(
                'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
            ), function(x) { return !x.hidden && x.getClientRects().length > 0; });
        }
        function dialogOpened(el, initial) {
            if (!el) return;
            _dialogStack = (_dialogStack || []).filter(function(d) { return d.el !== el; });
            _dialogStack.push({ el: el, ret: document.activeElement });
            if (_inputModality !== 'keyboard') return;
            requestAnimationFrame(function() {
                var t = initial || _dialogFocusables(el)[0];
                if (t) t.focus({ preventScroll: true });
            });
        }
        function dialogClosed(el) {
            var entry = null;
            _dialogStack = (_dialogStack || []).filter(function(d) { if (d.el === el) { entry = d; return false; } return true; });
            if (entry && _inputModality === 'keyboard' && entry.ret && entry.ret.isConnected && entry.ret.focus) {
                entry.ret.focus({ preventScroll: true });
            }
        }
        document.addEventListener('keydown', function(e) {
            if (e.key !== 'Tab' || !_dialogStack || !_dialogStack.length) return;
            var top = _dialogStack[_dialogStack.length - 1].el;
            var list = _dialogFocusables(top);
            if (!list.length) return;
            var first = list[0], last = list[list.length - 1];
            if (!top.contains(document.activeElement)) { e.preventDefault(); first.focus(); }
            else if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
            else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
        });

        // [EN] audyt S13: wynik ma animowane cyfry w osobnych spanach — czytnik dostaje jedno zdanie 700 ms po ostatniej zmianie
        (function () {
            var res = document.getElementById('calcResult'), sr = document.getElementById('calcResultSr'), t = 0, last = '';
            if (!res || !sr || typeof MutationObserver !== 'function') return;
            new MutationObserver(function () {
                clearTimeout(t);
                t = setTimeout(function () {
                    var txt = res.textContent.replace(/\s+/g, ' ').trim();
                    if (!txt || txt === '0' || txt === last) return;
                    last = txt; sr.textContent = 'Wynik: ' + txt;
                }, 700);
            }).observe(res, { childList: true, subtree: true, characterData: true });
        })();
        // [EN] Audyt 2026-11-29 (D01, skill gestures): szuflady zamykane przeciągnięciem w dół za uchwyt lub nagłówek.
        //      Palec w dół: szuflada idzie 1:1 za palcem (transform wprost, bez przejścia), w górę z oporem.
        //      Puszczenie: zamyka po 35% wysokości albo przy szybkim ruchu (> 0,5 px/ms); inaczej wraca. Koniec ruchu robią
        //      istniejące przejścia CSS (zamykanie 0,2 s, przy „ogranicz ruch” natychmiast).
        function _drawerDragClose(drawer, openClass, close) {
            if (!drawer || !window.PointerEvent) return;
            var grips = drawer.querySelectorAll('.drawer-handle, .history-header');
            var st = null;
            var onMove = function (e) {
                if (!st || e.pointerId !== st.id) return;
                var dy = e.clientY - st.y0;
                if (!st.on) { if (Math.abs(dy) < 6) return; st.on = true; drawer.style.transition = 'none'; }
                var y = dy > 0 ? dy : dy * 0.2; // [EN] opór w górę
                drawer.style.transform = 'translate(-50%, ' + y + 'px)';
                var now = performance.now();
                st.v = (e.clientY - st.lastY) / Math.max(1, now - st.lastT); st.lastY = e.clientY; st.lastT = now;
            };
            var onUp = function (e) {
                if (!st || e.pointerId !== st.id) return;
                var was = st; st = null;
                window.removeEventListener('pointermove', onMove); window.removeEventListener('pointerup', onUp); window.removeEventListener('pointercancel', onUp);
                if (!was.on) return;
                var dy = e.clientY - was.y0, h = drawer.getBoundingClientRect().height || 1;
                drawer.style.transition = '';
                var shut = e.type !== 'pointercancel' && (dy > h * 0.35 || (dy > 24 && was.v > 0.5));
                // [EN] przejście CSS jedzie od bieżącego przesunięcia do stanu docelowego (zamkniętego albo otwartego)
                drawer.style.transform = '';
                if (shut) close();
            };
            grips.forEach(function (g) {
                g.style.touchAction = 'none';
                g.addEventListener('pointerdown', function (e) {
                    if (!document.body.classList.contains(openClass) || e.button > 0) return;
                    if (e.target.closest('button, input, a, select, textarea')) return; // [EN] przyciski w nagłówku działają normalnie
                    st = { id: e.pointerId, y0: e.clientY, lastY: e.clientY, lastT: performance.now(), v: 0, on: false };
                    window.addEventListener('pointermove', onMove); window.addEventListener('pointerup', onUp); window.addEventListener('pointercancel', onUp);
                });
            });
        }
        _drawerDragClose(document.getElementById('historyDrawer'), 'history-open', function () { closeHistoryDrawer(); });
        _drawerDragClose(document.getElementById('commandHelpDrawer'), 'help-open', function () { if (typeof closeCommandHelp === 'function') closeCommandHelp(); });
        // [EN] audyt S05: zamknięta szuflada poza Tabem i czytnikiem — inert idzie za aria-hidden (każda ścieżka otwierania/zamykania je ustawia)
        ['historyDrawer', 'commandHelpDrawer'].forEach(function (id) {
            var el = document.getElementById(id);
            if (!el || !('inert' in el) || typeof MutationObserver !== 'function') return;
            var sync = function () { el.inert = el.getAttribute('aria-hidden') === 'true'; };
            new MutationObserver(sync).observe(el, { attributes: true, attributeFilter: ['aria-hidden'] });
            sync();
        });
        function openHistoryDrawer() {
            document.body.classList.add('history-open');
            dialogOpened(historyDrawer, closeHistoryBtn);
            if (historyDrawer) historyDrawer.setAttribute('aria-hidden', 'false');
            if (openHistoryBtn) openHistoryBtn.setAttribute('aria-expanded', 'true');
        }

        function closeHistoryDrawer() {
            if (!document.body.classList.contains('history-open')) return;
            document.body.classList.remove('history-open');
            dialogClosed(historyDrawer);
            if (historyDrawer) historyDrawer.setAttribute('aria-hidden', 'true');
            if (openHistoryBtn) openHistoryBtn.setAttribute('aria-expanded', 'false');
        }

        clearHistoryBtn.addEventListener('click', function() {
            var before = STATE.history.slice();
            if (!before.some(function(it) { return !it.pinned; })) return; // nic do czyszczenia
            var hadPins = before.some(function(it) { return it.pinned; });
            STATE.history = STATE.history.filter(function(it) { return it.pinned; }); // przypięte zostają
            saveHistory();
            renderHistory();
            showToast(hadPins ? 'Wyczyszczono (przypięte zostają)' : 'Historia wyczyszczona', '', {
                action: 'Cofnij',
                onAction: function() {
                    // Wpisy dodane po wyczyszczeniu zostają na górze, reszta wraca w starej kolejności.
                    var added = STATE.history.filter(function(it) { return before.indexOf(it) === -1; });
                    STATE.history = added.concat(before);
                    saveHistory();
                    renderHistory();
                    showToast('Przywrócono historię', 'success');
                }
            });
        });
        if (historySearch) {
            historySearch.addEventListener('input', function() {
                _historyQuery = historySearch.value.trim().toLowerCase();
                renderHistory();
            });
        }

        if (openHistoryBtn) openHistoryBtn.addEventListener('click', openHistoryDrawer);
        if (closeHistoryBtn) closeHistoryBtn.addEventListener('click', closeHistoryDrawer);
        if (historyBackdrop) historyBackdrop.addEventListener('click', closeHistoryDrawer);
        document.addEventListener('keydown', function(e) {
            if (e.key === 'Escape' && document.body.classList.contains('history-open')) {
                closeHistoryDrawer();
            }
            if (e.key === 'Escape' && document.body.classList.contains('help-open')) {
                e.preventDefault();
                if (_stepsPopEscape()) { e.stopImmediatePropagation(); return; } // [EN] otwarty dymek: Esc zamyka tylko dymek
                closeCommandHelp();
                e.stopImmediatePropagation(); // [EN] don't close notepad on same Esc
            }
        });

        function escapeHTML(str) {
            var div = document.createElement('div');
            div.textContent = str;
            return div.innerHTML;
        }

        function getCommandErrorEl() {
            return graphCommandError;
        }

        function setCommandError(message) {
            var el = getCommandErrorEl();
            if (!el) return;
            el.textContent = message || '';
        }

        function recordRecentCommand(command) {
            var value = String(command || '').trim();
            if (!value) return;
            if (!STATE.recentCommands) STATE.recentCommands = { graph: [] };
            var list = STATE.recentCommands.graph || [];
            list = [value].concat(list.filter(function(item) { return item !== value; })).slice(0, 6);
            STATE.recentCommands.graph = list;
            saveRecentCommands();
            renderRecentCommands();
        }

        function renderRecentCommands() {
            var box = graphRecentCommands;
            if (!box) return;
            var list = (STATE.recentCommands && STATE.recentCommands.graph) || [];
            box.replaceChildren();
            box.classList.toggle('has-items', list.length > 0);
            list.forEach(function(command) {
                var btn = document.createElement('button');
                btn.type = 'button';
                btn.className = 'recent-command-btn no-haptic';
                btn.textContent = command;
                btn.title = command;
                btn.addEventListener('click', function() {
                    graphCommand.value = command;
                    if (typeof updateGraphCmdBadge === 'function') updateGraphCmdBadge(command);
                    updateGraph();
                });
                box.appendChild(btn);
            });
        }

        function renderAllRecentCommands() {
            renderRecentCommands();
        }

        /* ============================================================
           [EN] ENGINEERING MODULE — Logic
           ============================================================ */
        function getUnitMultiplier() {
            switch (STATE.eng.unit) {
                case 'mm': return 1;
                case 'cm': return 10;
                case 'm': return 1000;
                default: return 10;
            }
        }

        function getUnitLabel() {
            return STATE.eng.unit;
        }

        // [EN] Zamienia "20" lub "20;30" na tablicę dodatnich odstępów (naprzemiennych).
        function parseSpacingList(value) {
            return String(value == null ? '' : value)
                .split(';')
                .map(function (s) { return parseGraphNumber(s, NaN); })
                .filter(function (n) { return isFinite(n) && n > 0; });
        }

        function calculatePegPositions(totalLength, count, marginStart, marginEnd, fixedSpacing, mode) {
            var usableLength = totalLength - marginStart - marginEnd;
            var positions = [];
            var step = 0;

            if (mode === 'fixed') {
                // fixedSpacing może być liczbą (stały odstęp) lub tablicą (naprzemienny: x, y, x, y…)
                var spacings = (Array.isArray(fixedSpacing) ? fixedSpacing : [fixedSpacing]).filter(function (s) { return s > 0; });
                if (!spacings.length) {
                    return { error: 'Podaj dodatni stały odstęp między podziałami.' };
                }
                var start = marginStart;
                var end = totalLength - marginEnd;
                var safety = 0, idx = 0;
                for (var pos = start; pos <= end + 1e-9 && safety < 500; safety++) {
                    positions.push(parseFloat(pos.toFixed(6)));
                    pos += spacings[idx % spacings.length];
                    idx++;
                }
                if (positions.length === 0) {
                    return { error: 'Stały odstęp nie mieści żadnego podziału w zadanym polu.' };
                }
                return { positions: positions, step: spacings.length === 1 ? spacings[0] : spacings.slice() };
            }

            if (mode === 'edges') {
                if (count === 1) {
                    positions.push(marginStart + usableLength / 2);
                    return { positions: positions, step: usableLength };
                }
                step = usableLength / (count - 1);
                for (var i = 0; i < count; i++) {
                    positions.push(marginStart + step * i);
                }
                return { positions: positions, step: step };
            }

            step = usableLength / (count + 1);
            for (var j = 1; j <= count; j++) {
                positions.push(marginStart + step * j);
            }
            return { positions: positions, step: step };
        }

        function getPlacementModeLabel(mode) {
            switch (mode) {
                case 'edges': return 'pierwszy i ostatni na granicach pola';
                case 'fixed': return 'stały odstęp od marginesu startowego';
                default: return 'równo wewnątrz pola';
            }
        }

        function formatNum(val) {
            var num = Number(val);
            if (!isFinite(num)) return '0';
            if (num === 0) return '0';
            // [EN] Smart formatting: remove trailing zeros but keep reasonable precision
            var formatted = parseFloat(num.toFixed(6));
            return formatLocaleNumber(formatted, 6);
        }

        function formatRawNum(val) {
            var num = Number(val);
            if (!isFinite(num)) return '0';
            if (num === 0) return '0';
            return String(parseFloat(num.toFixed(6)));
        }

        /* ============================================================
           [EN] Canvas theme tokens — engineering + graph drawing
           ============================================================ */
        var GRAPH_LABEL_PLATE = 'rgba(255, 255, 255, 0.25)';
        var GRAPH_SERIES_COLORS = ['#2563eb', '#dc2626', '#16a34a', '#d97706', '#7c3aed', '#0891b2'];
        var ENGINEERING_SERIES_COLORS = ['#2563eb', '#e11d48', '#16a34a', '#d97706', '#7c3aed', '#0891b2'];
        var ENGINEERING_THEME_COLORS = {
            warningText: '#94a3b8',
            panelBg: '#ffffff',
            helperGrid: 'rgba(226,232,240,0.7)',
            axisGuide: '#cbd5e1',
            board: '#e8d5b7',
            boardStroke: '#b8956a',
            marginFill: 'rgba(100, 116, 139, 0.3)',
            marginDash: '#94a3b8',
            marginLabel: '#d97706',
            marginWarn: 'rgba(251,191,36,0.12)',
            marginWarnStroke: '#fbbf24',
            hole: '#dc2626',
            holeStroke: '#991b1b',
            dim: '#475569',
            label: '#0f172a',
            chipText: '#1e293b',
            shadowSoft: 'rgba(0,0,0,0.06)',
            woodGrain: 'rgba(184, 149, 106, 0.25)',
            alignGuide: 'rgba(148, 163, 184, 0.4)',
            alignGuideStrong: 'rgba(148, 163, 184, 0.5)',
            holeCenter: '#fff',
            labelPlate: 'rgba(255, 255, 255, 0.55)'
        };
        var GRAPH_THEME_DEFAULTS = {
            paper: '#f8fafc',
            grid: '#e2e8f0',
            axisText: '#64748b',
            axisStroke: '#475569',
            pointFill: '#dc2626',
            pointStroke: '#991b1b',
            pointLabel: '#0f172a',
            labelPlate: 'rgba(255,255,255,0.55)',
            alert: '#dc2626'
        };
        var GRAPH_THEME_COLORS = Object.assign({}, GRAPH_THEME_DEFAULTS);
        function refreshGraphThemeColors() { // [EN] read CSS vars with hard fallbacks (light/dark)
            if (typeof window === 'undefined' || !window.getComputedStyle || !document || !document.documentElement) return;
            var rootStyles = window.getComputedStyle(document.documentElement);
            function _readVar(name, fallback) {
                var v = rootStyles.getPropertyValue(name);
                v = v ? String(v).trim() : '';
                return v || fallback;
            }
            GRAPH_THEME_COLORS.paper = _readVar('--graph-canvas-paper', GRAPH_THEME_DEFAULTS.paper);
            GRAPH_THEME_COLORS.grid = _readVar('--graph-canvas-grid', GRAPH_THEME_DEFAULTS.grid);
            GRAPH_THEME_COLORS.axisText = _readVar('--graph-canvas-axis-text', GRAPH_THEME_DEFAULTS.axisText);
            GRAPH_THEME_COLORS.axisStroke = _readVar('--graph-canvas-axis-stroke', GRAPH_THEME_DEFAULTS.axisStroke);
            GRAPH_THEME_COLORS.pointFill = _readVar('--graph-canvas-point-fill', GRAPH_THEME_DEFAULTS.pointFill);
            GRAPH_THEME_COLORS.pointStroke = _readVar('--graph-canvas-point-stroke', GRAPH_THEME_DEFAULTS.pointStroke);
            GRAPH_THEME_COLORS.pointLabel = _readVar('--graph-canvas-point-label', GRAPH_THEME_DEFAULTS.pointLabel);
            GRAPH_THEME_COLORS.labelPlate = _readVar('--graph-canvas-label-plate', GRAPH_THEME_DEFAULTS.labelPlate);
            GRAPH_THEME_COLORS.alert = _readVar('--graph-canvas-alert', GRAPH_THEME_DEFAULTS.alert);
            GRAPH_LABEL_PLATE = _readVar('--graph-canvas-smart-label-bg', GRAPH_LABEL_PLATE);
        }

        function drawEmptyCanvas(_canvas, _ctx) {
            refreshGraphThemeColors();
            var ctx = _ctx || graphCtx;
            var dims = setCanvasHiDPI(_canvas || graphCanvas, ctx);
            var w = dims.w;
            var h = dims.h;
            ctx.clearRect(0, 0, w, h);
            ctx.fillStyle = ENGINEERING_THEME_COLORS.warningText;
            ctx.font = lblFont('600', 16);
            ctx.textAlign = 'center';
            ctx.fillText('Nieprawidłowe dane', w / 2, h / 2);
        }

        function drawEngineeringCanvasMulti(L, ms, me, allSeries, origin, _canvas, _ctx) {
            var ctx = _ctx || graphCtx;
            var dims = setCanvasHiDPI(_canvas || graphCanvas, ctx);
            var W = dims.w;
            var H = dims.h;
            ctx.clearRect(0, 0, W, H);

            var PAD_L = 56, PAD_R = 36, PAD_T = 52, PAD_B = 48;
            var drawW = W - PAD_L - PAD_R;
            var unit = getUnitLabel();
            var displayL = L + (origin || 0);
            var scale = drawW / Math.max(displayL, 1);
            function toX(pos) { return PAD_L + (pos - (origin || 0)) * scale; }
            function ptVal(p) { return (p && p.x !== undefined) ? p.x : p; }

            // Tło
            ctx.fillStyle = ENGINEERING_THEME_COLORS.panelBg;
            ctx.fillRect(0, 0, W, H);

            // Delikatna siatka pomocnicza
            ctx.strokeStyle = ENGINEERING_THEME_COLORS.helperGrid;
            ctx.lineWidth = 1;
            var nLines = 8;
            for (var gi = 0; gi <= nLines; gi++) {
                var gx = PAD_L + (gi / nLines) * drawW;
                ctx.beginPath(); ctx.moveTo(gx, PAD_T); ctx.lineTo(gx, H - PAD_B); ctx.stroke();
            }

            // Linia bazowa (oś)
            var axisY = PAD_T + (H - PAD_T - PAD_B) / 2;
            ctx.strokeStyle = ENGINEERING_THEME_COLORS.axisGuide; ctx.lineWidth = 1; ctx.setLineDash([]);
            ctx.beginPath(); ctx.moveTo(PAD_L, axisY); ctx.lineTo(PAD_L + drawW, axisY); ctx.stroke();

            // Belka — wąski prostokąt z zaokrąglonymi końcami
            var beamH = 14;
            var beamY = axisY - beamH / 2;
            ctx.fillStyle = ENGINEERING_THEME_COLORS.board;
            ctx.strokeStyle = ENGINEERING_THEME_COLORS.boardStroke;
            ctx.lineWidth = 1.5;
            ctx.beginPath();
            ctx.roundRect(PAD_L, beamY, drawW, beamH, 3);
            ctx.fill(); ctx.stroke();

            // Etykiety 0 i L pod belką
            ctx.fillStyle = ENGINEERING_THEME_COLORS.warningText;
            ctx.font = lblFont('', 10);
            ctx.textBaseline = 'top'; ctx.textAlign = 'center';
            ctx.fillText('0', PAD_L, axisY + beamH / 2 + 4);
            ctx.fillText(formatNum(L) + ' ' + unit, PAD_L + drawW, axisY + beamH / 2 + 4);

            // Marginesy — półprzezroczyste strefy
            if (ms > 0) {
                var msX = toX(ms);
                ctx.fillStyle = ENGINEERING_THEME_COLORS.marginWarn;
                ctx.fillRect(PAD_L, beamY, msX - PAD_L, beamH);
                ctx.strokeStyle = ENGINEERING_THEME_COLORS.marginWarnStroke; ctx.lineWidth = 1; ctx.setLineDash([3, 3]);
                ctx.beginPath(); ctx.moveTo(msX, PAD_T - 4); ctx.lineTo(msX, H - PAD_B + 4); ctx.stroke();
                ctx.setLineDash([]);
                ctx.fillStyle = ENGINEERING_THEME_COLORS.marginLabel; ctx.font = 'bold 10px ' + getComputedStyle(document.body).fontFamily;
                ctx.textAlign = 'center'; ctx.textBaseline = 'bottom';
                ctx.fillText(formatNum(ms), (PAD_L + msX) / 2, beamY - 2);
            }
            if (me > 0) {
                var meX = toX(L - me);
                ctx.fillStyle = ENGINEERING_THEME_COLORS.marginWarn;
                ctx.fillRect(meX, beamY, PAD_L + drawW - meX, beamH);
                ctx.strokeStyle = ENGINEERING_THEME_COLORS.marginWarnStroke; ctx.lineWidth = 1; ctx.setLineDash([3, 3]);
                ctx.beginPath(); ctx.moveTo(meX, PAD_T - 4); ctx.lineTo(meX, H - PAD_B + 4); ctx.stroke();
                ctx.setLineDash([]);
                ctx.fillStyle = ENGINEERING_THEME_COLORS.marginLabel; ctx.font = 'bold 10px ' + getComputedStyle(document.body).fontFamily;
                ctx.textAlign = 'center'; ctx.textBaseline = 'bottom';
                ctx.fillText(formatNum(me), (meX + PAD_L + drawW) / 2, beamY - 2);
            }

            // Serie — każda nad/pod osią na przemian
            var DOT_R = 11;
            allSeries.forEach(function(series, si) {
                var color = ENGINEERING_SERIES_COLORS[si % ENGINEERING_SERIES_COLORS.length];
                var above = si % 2 === 0;
                var rowOffset = above ? -(DOT_R + beamH / 2 + 10) : (DOT_R + beamH / 2 + 10);
                var pts = series.points;

                // Linie odstępów między sąsiednimi punktami (pod/nad belką)
                if (pts.length > 1) {
                    var spacingY = axisY + rowOffset + (above ? -DOT_R - 8 : DOT_R + 8);
                    for (var pi = 0; pi < pts.length - 1; pi++) {
                        var p1 = ptVal(pts[pi]);
                        var p2 = ptVal(pts[pi + 1]);
                        var x1 = toX(p1);
                        var x2 = toX(p2);
                        var gap = p2 - p1;
                        var midX = (x1 + x2) / 2;

                        // Linia z grotikami
                        ctx.strokeStyle = color; ctx.lineWidth = 1; ctx.setLineDash([]);
                        ctx.beginPath(); ctx.moveTo(x1 + 2, spacingY); ctx.lineTo(x2 - 2, spacingY); ctx.stroke();
                        // Małe grotki
                        ctx.fillStyle = color;
                        ctx.beginPath(); ctx.moveTo(x1 + 2, spacingY); ctx.lineTo(x1 + 7, spacingY - 3); ctx.lineTo(x1 + 7, spacingY + 3); ctx.closePath(); ctx.fill();
                        ctx.beginPath(); ctx.moveTo(x2 - 2, spacingY); ctx.lineTo(x2 - 7, spacingY - 3); ctx.lineTo(x2 - 7, spacingY + 3); ctx.closePath(); ctx.fill();
                        // Etykieta odstępu
                        ctx.fillStyle = color;
                        ctx.font = lblFont('600', 9);
                        ctx.textAlign = 'center'; ctx.textBaseline = above ? 'bottom' : 'top';
                        ctx.fillText(formatNum(gap), midX, spacingY + (above ? -2 : 2));
                    }
                }

                // Pionowe kreski na belkę + numerowane kółka
                pts.forEach(function(pt, pi) {
                    var pVal = ptVal(pt);
                    var px = toX(pVal);
                    var cy = axisY + rowOffset;

                    // Pionowa kreska łącząca kółko z belką
                    ctx.strokeStyle = color + '88'; ctx.lineWidth = 1.5; ctx.setLineDash([]);
                    ctx.beginPath();
                    ctx.moveTo(px, above ? cy + DOT_R : cy - DOT_R);
                    ctx.lineTo(px, above ? axisY - beamH / 2 : axisY + beamH / 2);
                    ctx.stroke();

                    // Wypełnione kółko z numerem
                    ctx.beginPath();
                    ctx.arc(px, cy, DOT_R, 0, Math.PI * 2);
                    ctx.fillStyle = color;
                    ctx.fill();
                    ctx.strokeStyle = ENGINEERING_THEME_COLORS.holeCenter; ctx.lineWidth = 2;
                    ctx.stroke();

                    // Numer wewnątrz kółka
                    ctx.fillStyle = ENGINEERING_THEME_COLORS.holeCenter;
                    ctx.font = 'bold ' + (DOT_R > 9 ? '11' : '9') + 'px ' + getComputedStyle(document.body).fontFamily;
                    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
                    ctx.fillText(pi + 1, px, cy);

                    // Wartość pozycji pod/nad kółkiem
                    ctx.fillStyle = ENGINEERING_THEME_COLORS.label;
                    ctx.font = lblFont('600', 10);
                    ctx.textAlign = 'center';
                    ctx.textBaseline = above ? 'bottom' : 'top';
                    ctx.fillText(formatNum(pVal) + ' ' + unit,
                        px, cy + (above ? -DOT_R - 3 : DOT_R + 3));
                });

                // Legenda — kolorowy punkt + nazwa serii
                var legendX = PAD_L + si * 110;
                ctx.beginPath(); ctx.arc(legendX + 6, 16, 5, 0, Math.PI * 2);
                ctx.fillStyle = color; ctx.fill();
                ctx.fillStyle = ENGINEERING_THEME_COLORS.chipText; ctx.font = lblFont('600', 11);
                ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
                ctx.fillText(series.label || ('Seria ' + (si + 1)), legendX + 14, 16);
            });

            // Wymiar całkowitej długości — strzałka na górze
            var dimY = PAD_T - 22;
            ctx.strokeStyle = ENGINEERING_THEME_COLORS.dim; ctx.lineWidth = 1; ctx.setLineDash([]);
            ctx.beginPath(); ctx.moveTo(PAD_L, dimY); ctx.lineTo(PAD_L + drawW, dimY); ctx.stroke();
            drawArrow(ctx, PAD_L, dimY, 'left');
            drawArrow(ctx, PAD_L + drawW, dimY, 'right');
            ctx.fillStyle = ENGINEERING_THEME_COLORS.label; ctx.font = 'bold 12px ' + getComputedStyle(document.body).fontFamily;
            ctx.textAlign = 'center'; ctx.textBaseline = 'bottom';
            ctx.fillText(formatNum(L) + ' ' + unit, PAD_L + drawW / 2, dimY - 3);
        }

        function drawEngineeringCanvas(totalLength, marginStart, marginEnd, positions, count, step, origin, _canvas, _ctx) {
            var ctx = _ctx || graphCtx;
            var dims = setCanvasHiDPI(_canvas || graphCanvas, ctx);
            var w = dims.w;
            var h = dims.h;
            ctx.clearRect(0, 0, w, h);

            var isHorizontal = STATE.eng.axis === 'X';
            var unit = getUnitLabel();
            origin = origin || 0;

            if (isHorizontal) {
                // ================================================================
                // [EN] HORIZONTAL LAYOUT
                // ================================================================
                var boardLeft = 110;
                var boardRight = w - 50;
                var boardWidth = boardRight - boardLeft;
                var boardThickness = 70;
                var boardTop = h / 2 - boardThickness / 2;
                var boardBottom = boardTop + boardThickness;
                var boardMidY = h / 2;

                // [EN] Board shadow
                ctx.fillStyle = ENGINEERING_THEME_COLORS.shadowSoft;
                ctx.beginPath();
                ctx.roundRect(boardLeft + 3, boardTop + 3, boardWidth, boardThickness, 6);
                ctx.fill();

                // [EN] Board body
                ctx.fillStyle = ENGINEERING_THEME_COLORS.board;
                ctx.strokeStyle = ENGINEERING_THEME_COLORS.boardStroke;
                ctx.lineWidth = 2;
                ctx.beginPath();
                ctx.roundRect(boardLeft, boardTop, boardWidth, boardThickness, 6);
                ctx.fill();
                ctx.stroke();

                // [EN] Wood grain lines (subtle)
                ctx.strokeStyle = ENGINEERING_THEME_COLORS.woodGrain;
                ctx.lineWidth = 0.5;
                for (var gy = boardTop + 8; gy < boardBottom; gy += 7) {
                    ctx.beginPath();
                    ctx.moveTo(boardLeft + 4, gy);
                    ctx.lineTo(boardRight - 4, gy + ((Math.sin(gy * 0.3) * 2)));
                    ctx.stroke();
                }

                // [EN] Margin shading
                if (marginStart > 0) {
                    var msX = boardLeft + (marginStart / totalLength) * boardWidth;
                    ctx.fillStyle = ENGINEERING_THEME_COLORS.marginFill;
                    ctx.fillRect(boardLeft, boardTop, msX - boardLeft, boardThickness);
                    // [EN] Margin label
                    ctx.fillStyle = ENGINEERING_THEME_COLORS.dim;
                    ctx.font = lblFont('600', 11);
                    ctx.textAlign = 'center';
                    ctx.fillText(formatNum(marginStart) + ' ' + unit, boardLeft + (msX - boardLeft) / 2, boardTop - 10);
                    // [EN] Dashed line at margin end
                    ctx.setLineDash([4, 3]);
                    ctx.strokeStyle = ENGINEERING_THEME_COLORS.marginDash;
                    ctx.lineWidth = 1;
                    ctx.beginPath();
                    ctx.moveTo(msX, boardTop - 15);
                    ctx.lineTo(msX, boardBottom + 15);
                    ctx.stroke();
                    ctx.setLineDash([]);
                }
                if (marginEnd > 0) {
                    var meX = boardRight - (marginEnd / totalLength) * boardWidth;
                    ctx.fillStyle = ENGINEERING_THEME_COLORS.marginFill;
                    ctx.fillRect(meX, boardTop, boardRight - meX, boardThickness);
                    ctx.fillStyle = ENGINEERING_THEME_COLORS.dim;
                    ctx.font = lblFont('600', 11);
                    ctx.textAlign = 'center';
                    ctx.fillText(formatNum(marginEnd) + ' ' + unit, meX + (boardRight - meX) / 2, boardTop - 10);
                    ctx.setLineDash([4, 3]);
                    ctx.strokeStyle = ENGINEERING_THEME_COLORS.marginDash;
                    ctx.lineWidth = 1;
                    ctx.beginPath();
                    ctx.moveTo(meX, boardTop - 15);
                    ctx.lineTo(meX, boardBottom + 15);
                    ctx.stroke();
                    ctx.setLineDash([]);
                }

                // [EN] Dimension line above board
                ctx.strokeStyle = ENGINEERING_THEME_COLORS.dim;
                ctx.lineWidth = 1;
                ctx.setLineDash([]);
                var dimY = boardTop - 30;
                ctx.beginPath();
                ctx.moveTo(boardLeft, dimY);
                ctx.lineTo(boardRight, dimY);
                ctx.stroke();
                // [EN] Arrows
                drawArrow(ctx, boardLeft, dimY, 'left');
                drawArrow(ctx, boardRight, dimY, 'right');
                // [EN] Total length label above dimension line
                ctx.fillStyle = ENGINEERING_THEME_COLORS.label;
                ctx.font = lblFont('700', 12);
                ctx.textAlign = 'center';
                ctx.fillText(formatNum(totalLength) + ' ' + unit, (boardLeft + boardRight) / 2, dimY - 10);

                // [EN] Draw holes with smart labels
                var labelRows = [
                    boardTop - 50, // Row 1 (further above)
                    boardTop - 68, // Row 2 (even further)
                ];
                var prevLabelEnd = [boardLeft - 999, boardLeft - 999]; // [EN] Track where last label in each row ends

                positions.forEach(function(pos, idx) {
                    var localPos = pos - origin;
                    var x = boardLeft + (localPos / totalLength) * boardWidth;

                    // [EN] Dashed alignment line from hole to top
                    ctx.setLineDash([2, 4]);
                    ctx.strokeStyle = ENGINEERING_THEME_COLORS.alignGuide;
                    ctx.lineWidth = 0.8;
                    ctx.beginPath();
                    ctx.moveTo(x, boardMidY);
                    ctx.lineTo(x, boardTop - 20);
                    ctx.stroke();
                    ctx.setLineDash([]);

                    // [EN] Hole
                    var holeRadius = 7;
                    ctx.fillStyle = ENGINEERING_THEME_COLORS.hole;
                    ctx.strokeStyle = ENGINEERING_THEME_COLORS.holeStroke;
                    ctx.lineWidth = 1.5;
                    ctx.beginPath();
                    ctx.arc(x, boardMidY, holeRadius, 0, Math.PI * 2);
                    ctx.fill();
                    ctx.stroke();
                    // [EN] Hole center dot
                    ctx.fillStyle = ENGINEERING_THEME_COLORS.holeCenter;
                    ctx.beginPath();
                    ctx.arc(x, boardMidY, 1.5, 0, Math.PI * 2);
                    ctx.fill();

                    // [EN] Label text
                    var labelText = formatNum(pos);
                    ctx.font = lblFont('600', 11);
                    var textWidth = ctx.measureText(labelText + ' ' + unit).width + 8;

                    // [EN] Pick best row to avoid overlap
                    var rowIdx = 0;
                    if (x - textWidth / 2 < prevLabelEnd[0] + 4) {
                        rowIdx = 1;
                        if (x - textWidth / 2 < prevLabelEnd[1] + 4) {
                            rowIdx = 0; // [EN] Fallback — slight overlap is acceptable
                        }
                    }

                    var labelY = labelRows[rowIdx];
                    prevLabelEnd[rowIdx] = x + textWidth / 2;

                    // [EN] Label background (semi-transparent for readability)
                    ctx.fillStyle = ENGINEERING_THEME_COLORS.labelPlate;
                    ctx.fillRect(x - textWidth / 2 - 2, labelY - 10, textWidth + 4, 16);
                    ctx.fillStyle = ENGINEERING_THEME_COLORS.label;
                    ctx.textAlign = 'center';
                    ctx.textBaseline = 'middle';
                    ctx.fillText(labelText + ' ' + unit, x, labelY - 2);

                    // [EN] Small tick on dimension line
                    ctx.strokeStyle = ENGINEERING_THEME_COLORS.dim;
                    ctx.lineWidth = 1;
                    ctx.beginPath();
                    ctx.moveTo(x, dimY - 4);
                    ctx.lineTo(x, dimY + 4);
                    ctx.stroke();
                });

            } else {
                // ================================================================
                // [EN] VERTICAL LAYOUT
                // ================================================================
                var boardTopV = 55;
                var boardBottomV = h - 30;
                var boardHeightV = boardBottomV - boardTopV;
                var boardThicknessV = 70;
                var boardLeftV = w / 2 - boardThicknessV / 2;
                var boardRightV = boardLeftV + boardThicknessV;
                var boardMidX = w / 2;

                // [EN] Board shadow
                ctx.fillStyle = ENGINEERING_THEME_COLORS.shadowSoft;
                ctx.beginPath();
                ctx.roundRect(boardLeftV + 3, boardTopV + 3, boardThicknessV, boardHeightV, 6);
                ctx.fill();

                // [EN] Board body
                ctx.fillStyle = ENGINEERING_THEME_COLORS.board;
                ctx.strokeStyle = ENGINEERING_THEME_COLORS.boardStroke;
                ctx.lineWidth = 2;
                ctx.beginPath();
                ctx.roundRect(boardLeftV, boardTopV, boardThicknessV, boardHeightV, 6);
                ctx.fill();
                ctx.stroke();

                // [EN] Wood grain (vertical)
                ctx.strokeStyle = ENGINEERING_THEME_COLORS.woodGrain;
                ctx.lineWidth = 0.5;
                for (var gx = boardLeftV + 8; gx < boardRightV; gx += 7) {
                    ctx.beginPath();
                    ctx.moveTo(gx, boardTopV + 4);
                    ctx.lineTo(gx + ((Math.sin(gx * 0.3) * 2)), boardBottomV - 4);
                    ctx.stroke();
                }

                // [EN] Margin shading
                if (marginStart > 0) {
                    var msY = boardTopV + (marginStart / totalLength) * boardHeightV;
                    ctx.fillStyle = ENGINEERING_THEME_COLORS.marginFill;
                    ctx.fillRect(boardLeftV, boardTopV, boardThicknessV, msY - boardTopV);
                    ctx.fillStyle = ENGINEERING_THEME_COLORS.dim;
                    ctx.font = lblFont('600', 11);
                    ctx.textAlign = 'right';
                    ctx.fillText(formatNum(marginStart) + ' ' + unit, boardLeftV - 12, boardTopV + (msY - boardTopV) / 2 + 4);
                    ctx.setLineDash([4, 3]);
                    ctx.strokeStyle = ENGINEERING_THEME_COLORS.marginDash;
                    ctx.lineWidth = 1;
                    ctx.beginPath();
                    ctx.moveTo(boardLeftV - 18, msY);
                    ctx.lineTo(boardRightV + 18, msY);
                    ctx.stroke();
                    ctx.setLineDash([]);
                }
                if (marginEnd > 0) {
                    var meY = boardBottomV - (marginEnd / totalLength) * boardHeightV;
                    ctx.fillStyle = ENGINEERING_THEME_COLORS.marginFill;
                    ctx.fillRect(boardLeftV, meY, boardThicknessV, boardBottomV - meY);
                    ctx.fillStyle = ENGINEERING_THEME_COLORS.dim;
                    ctx.font = lblFont('600', 11);
                    ctx.textAlign = 'right';
                    ctx.fillText(formatNum(marginEnd) + ' ' + unit, boardLeftV - 12, meY + (boardBottomV - meY) / 2 + 4);
                    ctx.setLineDash([4, 3]);
                    ctx.strokeStyle = ENGINEERING_THEME_COLORS.marginDash;
                    ctx.lineWidth = 1;
                    ctx.beginPath();
                    ctx.moveTo(boardLeftV - 18, meY);
                    ctx.lineTo(boardRightV + 18, meY);
                    ctx.stroke();
                    ctx.setLineDash([]);
                }

                // [EN] Dimension line to the right
                var dimX = boardRightV + 35;
                ctx.strokeStyle = ENGINEERING_THEME_COLORS.dim;
                ctx.lineWidth = 1;
                ctx.setLineDash([]);
                ctx.beginPath();
                ctx.moveTo(dimX, boardTopV);
                ctx.lineTo(dimX, boardBottomV);
                ctx.stroke();
                drawArrow(ctx, dimX, boardTopV, 'up');
                drawArrow(ctx, dimX, boardBottomV, 'down');
                // [EN] Total length label
                ctx.save();
                ctx.fillStyle = ENGINEERING_THEME_COLORS.label;
                ctx.font = lblFont('700', 12);
                ctx.textAlign = 'left';
                ctx.translate(dimX + 12, (boardTopV + boardBottomV) / 2);
                ctx.rotate(0);
                ctx.fillText(formatNum(totalLength) + ' ' + unit, 0, 4);
                ctx.restore();

                // [EN] Draw holes with smart labels
                var labelColsX = [
                    boardRightV + 55, // Col 1
                    boardRightV + 78, // Col 2
                ];
                var prevLabelBottom = [-999, -999];

                positions.forEach(function(pos, idx) {
                    var localPosV = pos - origin;
                    var y = boardTopV + (localPosV / totalLength) * boardHeightV;

                    // [EN] Dashed alignment line
                    ctx.setLineDash([2, 4]);
                    ctx.strokeStyle = ENGINEERING_THEME_COLORS.alignGuide;
                    ctx.lineWidth = 0.8;
                    ctx.beginPath();
                    ctx.moveTo(boardMidX, y);
                    ctx.lineTo(boardRightV + 20, y);
                    ctx.stroke();
                    ctx.setLineDash([]);

                    // [EN] Hole
                    var holeRadius = 7;
                    ctx.fillStyle = ENGINEERING_THEME_COLORS.hole;
                    ctx.strokeStyle = ENGINEERING_THEME_COLORS.holeStroke;
                    ctx.lineWidth = 1.5;
                    ctx.beginPath();
                    ctx.arc(boardMidX, y, holeRadius, 0, Math.PI * 2);
                    ctx.fill();
                    ctx.stroke();
                    ctx.fillStyle = ENGINEERING_THEME_COLORS.holeCenter;
                    ctx.beginPath();
                    ctx.arc(boardMidX, y, 1.5, 0, Math.PI * 2);
                    ctx.fill();

                    // [EN] Label
                    var labelText = formatNum(pos);
                    ctx.font = lblFont('600', 11);
                    var textHeight = 14;
                    var labelYCenter = y;

                    var colIdx = 0;
                    if (labelYCenter - textHeight / 2 < prevLabelBottom[0] + 4) {
                        colIdx = 1;
                        if (labelYCenter - textHeight / 2 < prevLabelBottom[1] + 4) {
                            colIdx = 0;
                        }
                    }

                    var labelX = labelColsX[colIdx];
                    prevLabelBottom[colIdx] = labelYCenter + textHeight / 2;

                    // [EN] Connector line from hole to label
                    ctx.strokeStyle = ENGINEERING_THEME_COLORS.alignGuideStrong;
                    ctx.lineWidth = 0.5;
                    ctx.beginPath();
                    ctx.moveTo(boardRightV + 20, y);
                    ctx.lineTo(labelX - 4, y);
                    ctx.stroke();

                    ctx.fillStyle = ENGINEERING_THEME_COLORS.labelPlate;
                    ctx.fillRect(labelX - 4, labelYCenter - 8, ctx.measureText(labelText + ' ' + unit).width + 10, 16);
                    ctx.fillStyle = ENGINEERING_THEME_COLORS.label;
                    ctx.textAlign = 'left';
                    ctx.textBaseline = 'middle';
                    ctx.fillText(labelText + ' ' + unit, labelX + 1, labelYCenter);
                });
            }
        }

        /* [EN] Helper: draw small arrowheads */
        function drawArrow(ctx, x, y, direction) {
            ctx.fillStyle = ENGINEERING_THEME_COLORS.dim;
            ctx.beginPath();
            var s = 5;
            switch (direction) {
                case 'left':
                    ctx.moveTo(x, y);
                    ctx.lineTo(x + s, y - s / 2);
                    ctx.lineTo(x + s, y + s / 2);
                    break;
                case 'right':
                    ctx.moveTo(x, y);
                    ctx.lineTo(x - s, y - s / 2);
                    ctx.lineTo(x - s, y + s / 2);
                    break;
                case 'up':
                    ctx.moveTo(x, y);
                    ctx.lineTo(x - s / 2, y + s);
                    ctx.lineTo(x + s / 2, y + s);
                    break;
                case 'down':
                    ctx.moveTo(x, y);
                    ctx.lineTo(x - s / 2, y - s);
                    ctx.lineTo(x + s / 2, y - s);
                    break;
            }
            ctx.closePath();
            ctx.fill();
        }

        /* [EN] Polyfill roundRect if not supported */
        if (!CanvasRenderingContext2D.prototype.roundRect) {
            CanvasRenderingContext2D.prototype.roundRect = function(x, y, w, h, r) {
                if (typeof r === 'number') r = { tl: r, tr: r, br: r, bl: r };
                this.beginPath();
                this.moveTo(x + r.tl, y);
                this.lineTo(x + w - r.tr, y);
                this.quadraticCurveTo(x + w, y, x + w, y + r.tr);
                this.lineTo(x + w, y + h - r.br);
                this.quadraticCurveTo(x + w, y + h, x + w - r.br, y + h);
                this.lineTo(x + r.bl, y + h);
                this.quadraticCurveTo(x, y + h, x, y + h - r.bl);
                this.lineTo(x, y + r.tl);
                this.quadraticCurveTo(x, y, x + r.tl, y);
                this.closePath();
            };
        }

        /* ============================================================
           [EN] Engineering — Event Binding
           ============================================================ */
        /* ============================================================
           Kreator — generuje komendę z formularza i uruchamia updateGraph
           ============================================================ */
        function updateKreatorModeUI() {
            var isFixed = STATE.eng.mode === 'fixed';
            if (fixedSpacingGroup) fixedSpacingGroup.classList.toggle('active', isFixed);
            if (engCount) engCount.disabled = isFixed;
        }

        /* Mini diagram — aktualizuje się natychmiast przy każdej zmianie pola */
        function updateKreatorPreview() {
            var preview = $('#kreatorPreview');
            var infoEl  = $('#kreatorPreviewInfo');
            if (!preview) return;

            var length  = parseFloat(normalizeNumberText(engLength  ? engLength.value  : '120')) || 120;
            var count   = parseInt(engCount ? engCount.value : '4', 10) || 4;
            var ms      = parseFloat(normalizeNumberText(engMarginStart ? engMarginStart.value : '0')) || 0;
            var me      = parseFloat(normalizeNumberText(engMarginEnd   ? engMarginEnd.value   : '0')) || 0;
            var spacingList = parseSpacingList(engSpacing ? engSpacing.value : '20');
            var spacingArg = spacingList.length ? (spacingList.length === 1 ? spacingList[0] : spacingList) : 20;
            var mode    = STATE.eng.mode || 'between';
            var unit    = STATE.eng.unit || 'cm';

            var placement = calculatePegPositions(length, count, ms, me, spacingArg, mode);
            preview.classList.toggle('kreator-preview--error', !!placement.error);

            while (preview.firstChild) preview.removeChild(preview.firstChild);

            if (placement.error || !placement.positions || !placement.positions.length) {
                if (infoEl) infoEl.textContent = 'Sprawdź wartości';
                return;
            }

            var positions = placement.positions;

            // Belka
            var beam = document.createElement('div');
            beam.className = 'kreator-preview-beam';
            preview.appendChild(beam);

            // Marginesy
            if (ms > 0) {
                var msEl = document.createElement('div');
                msEl.className = 'kreator-preview-margin';
                msEl.style.left  = '0';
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

            // Kropki
            positions.forEach(function(pos) {
                var dot = document.createElement('div');
                dot.className = 'kreator-preview-dot';
                dot.style.left = Math.max(0, Math.min(100, (pos / length) * 100)) + '%';
                preview.appendChild(dot);
            });

            // Info: "4 punkty · co 30 cm"
            if (infoEl) {
                var n = positions.length;
                var step = placement.step;
                var stepStr = Array.isArray(step) ? step.map(function (s) { return formatNum(s); }).join('/') : formatNum(step);
                var nStr = n + (n === 1 ? ' punkt' : n < 5 ? ' punkty' : ' punktów');
                infoEl.textContent = nStr + '  ·  co ' + stepStr + ' ' + unit;
            }
        }

        function generateCommandFromForm() {
            var length  = parseFloat(normalizeNumberText(engLength  ? engLength.value  : '120')) || 120;
            var count   = parseInt(engCount ? engCount.value : '4', 10) || 4;
            var origin  = parseFloat(normalizeNumberText(engOrigin  ? engOrigin.value  : '0'))  || 0;
            var ms      = parseFloat(normalizeNumberText(engMarginStart ? engMarginStart.value : '0')) || 0;
            var me      = parseFloat(normalizeNumberText(engMarginEnd   ? engMarginEnd.value   : '0')) || 0;
            var spacingList = parseSpacingList(engSpacing ? engSpacing.value : '20');
            if (!spacingList.length) spacingList = [20];
            var axis    = STATE.eng.axis || 'X';
            var mode    = STATE.eng.mode || 'between';
            var unit    = STATE.eng.unit || 'cm';

            var axisKey = axis.toLowerCase() === 'y' ? 'y' : 'x';
            var parts = [axisKey + '=' + formatRawNum(length) + '/' + count];
            if (ms > 0 || me > 0) parts.push('m=' + formatRawNum(ms) + '/' + formatRawNum(me));
            if (origin !== 0) parts.push('origin=' + formatRawNum(origin));
            if (mode === 'edges') parts.push('@edges');
            else if (mode === 'fixed') parts.push('co=' + spacingList.map(function (s) { return formatRawNum(s); }).join(';'));
            parts.push('u=' + unit);

            var cmd = parts.join(' ,, ');
            if (graphCommand) {
                graphCommand.value = cmd;
                if (typeof updateGraphCmdBadge === 'function') updateGraphCmdBadge(cmd);
            }
            // [EN] Kreator żyje teraz w zakładce Warsztat — pokaż wynik na canvasie w Komendzie
            switchTab('komenda');
            updateGraph();
            // Przewiń do canvasu na mobile
            var canvas = $('#graphContainer');
            if (canvas) canvas.scrollIntoView({ behavior: _smoothOrAuto(), block: 'nearest' });
        }

        // Kreator: zmiany pól → tylko mini preview (NIE canvas główny)
        [engLength, engOrigin, engCount, engSpacing, engMarginStart, engMarginEnd].forEach(function(el) {
            if (el) el.addEventListener('input', updateKreatorPreview);
        });

        if (unitToggle) {
            unitToggle.addEventListener('click', function(e) {
                var btn = e.target.closest('.unit-btn');
                if (!btn) return;
                unitToggle.querySelectorAll('.unit-btn').forEach(function(b) { b.classList.remove('active'); });
                btn.classList.add('active');
                STATE.eng.unit = btn.getAttribute('data-unit');
                updateKreatorPreview();
            });
        }

        if (axisToggle) {
            axisToggle.addEventListener('click', function(e) {
                var btn = e.target.closest('.axis-btn');
                if (!btn) return;
                axisToggle.querySelectorAll('.axis-btn').forEach(function(b) { b.classList.remove('active'); });
                btn.classList.add('active');
                STATE.eng.axis = btn.getAttribute('data-axis');
                updateKreatorPreview();
            });
        }

        if (spacingModeToggle) {
            spacingModeToggle.addEventListener('click', function(e) {
                var btn = e.target.closest('.mode-btn');
                if (!btn) return;
                spacingModeToggle.querySelectorAll('.mode-btn').forEach(function(b) { b.classList.remove('active'); });
                btn.classList.add('active');
                STATE.eng.mode = btn.getAttribute('data-mode');
                updateKreatorModeUI();
                updateKreatorPreview();
            });
        }

        // Przycisk "Wynik" → dopiero teraz aktualizuje główny canvas
        var kreatorApplyBtn = $('#kreatorApplyBtn');
        if (kreatorApplyBtn) {
            kreatorApplyBtn.addEventListener('click', generateCommandFromForm);
        }

        var _HELP_DRAWER_TITLES = { calculator: 'Ściąga — kalkulator', notepad: 'Ściąga — notatnik', komenda: 'Ściąga — komenda', graph: 'Ściąga — komenda' };

        function openCommandHelp() {
            document.body.classList.add('help-open');
            dialogOpened(commandHelpDrawer, commandHelpClose);
            if (commandHelpDrawer) commandHelpDrawer.setAttribute('aria-hidden', 'false');
            if (commandHelpTitle) commandHelpTitle.textContent = _HELP_DRAWER_TITLES[activeCommandTarget] || 'Ściąga komend';

            document.querySelectorAll('.help-section').forEach(function(section) {
                var type = section.getAttribute('data-help');
                var visible;
                if (activeCommandTarget === 'komenda') {
                    // Komenda tab: show engineering + graph sections
                    visible = (type === 'engineering' || type === 'graph');
                } else {
                    visible = (type === activeCommandTarget);
                }
                section.style.display = visible ? 'block' : 'none';
            });
            if (helpSearch) helpSearch.placeholder = activeCommandTarget === 'notepad' ? 'Szukaj: suma, zmienna, sekcja…'
                : activeCommandTarget === 'calculator' ? 'Szukaj: vat, pensja, data, pierwiastek…' : 'Szukaj: edges, kamera, sin…';
            if (_helpSystemReady) buildHelpChips();
        }

        // Kroki rysowane jak na kartce (spec 5.12): tekst kroku → kawałki LaTeX (MATM0_TEX.stepToLatex, z drzewa parsera),
        // rysuje ten sam MathLive co wzór obok wyniku. Bez biblioteki (offline bez cache) zostaje tekst.
        // Fragment ⟦…⟧ to miejsce użycia wzoru: podkreślony, stuknięcie → dymek, „Więcej” → widok z „Wróć”.
        var _stepsGen = 0; // [EN] numer widoku: spóźnione wczytanie biblioteki nie podmienia nowszych kroków
        function _stepsFormulas() { return (window.MATM0_FORMULAS && window.MATM0_FORMULAS.FORMULAS) || {}; }
        function _stepsRich(el, ml, text) { // [EN] tekst z $…$ → zdania z narysowanymi wzorami (bez zapisu z klawiatury)
            String(text).split('$').forEach(function (part, i) {
                if (!(i % 2)) { el.appendChild(document.createTextNode(part)); return; }
                var tex = document.createElement('span');
                tex.className = 'steps-tex';
                if (ml) tex.innerHTML = ml.convertLatexToMarkup(part); // [EN] LaTeX z naszego słownika
                else tex.textContent = part.replace(/\\[a-z]+|[{}]/gi, ' '); // shortcut: offline bez biblioteki — surowy zapis, rzadki przypadek
                el.appendChild(tex);
            });
            return el;
        }
        // [EN] schemat Hornera jak na kartce: współczynniki, iloczyny po skosie (strzałka), sumy pod kreską; r po lewej
        var _HORNER_ARROW = '<svg viewBox="0 0 24 24" width="12" height="12" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M7 17 17 7M8 7h9v9"/></svg>';
        function _stepsHorner(h) {
            var t = _stepsEl('table', 'steps-horner');
            t.setAttribute('aria-label', (h.name ? h.name.charAt(0).toUpperCase() + h.name.slice(1) + ': ' : '') + 'Schemat Hornera dla r = ' + h.r + ': współczynniki ' + h.top.join(', ') + '; iloczyny ' + h.mid.slice(1).join(', ')
                + '; iloraz ' + h.bot.slice(0, -1).join(', ') + '; reszta ' + h.bot[h.bot.length - 1]);
            [['', h.top], [h.r, h.mid], ['', h.bot]].forEach(function (row, ri) {
                var tr = _stepsEl('tr', ri === 2 ? 'is-sum' : '');
                tr.appendChild(_stepsEl('td', 'steps-horner-r', row[0]));
                row[1].forEach(function (x, ci) {
                    var td = _stepsEl('td', '', x);
                    if (ri === 1 && x !== '') td.insertAdjacentHTML('afterbegin', _HORNER_ARROW); // [EN] z dołu poprzedniej kolumny, razy r
                    if (ri === 2 && ci === row[1].length - 1) td.className = 'steps-horner-rest';
                    tr.appendChild(td);
                });
                t.appendChild(tr);
            });
            return t;
        }
        function _stepsEl(tag, cls, text) {
            var el = document.createElement(tag);
            el.className = cls;
            if (text != null) el.textContent = text;
            return el;
        }
        function _stepsScroller() { return stepsView && stepsView.closest('.command-help-content'); }
        function _closeStepsPop() {
            if (!stepsView) return;
            stepsView.querySelectorAll('.steps-pop').forEach(function (p) { p.remove(); });
            stepsView.querySelectorAll('.steps-formula-sr[aria-expanded="true"], .steps-rule-btn[aria-expanded="true"]').forEach(function (b) { b.setAttribute('aria-expanded', 'false'); });
            stepsView.querySelectorAll('.steps-math.is-open').forEach(function (m) { m.classList.remove('is-open'); });
        }
        function _stepsPopEscape() { // [EN] zamyka otwarty dymek, fokus na fragment wzoru; false = nie było dymku
            var open = stepsView && !stepsView.hidden && stepsView.querySelector('.steps-math.is-open');
            if (!open) return false;
            var sr = open.closest('.steps-item').querySelector('.steps-rule-btn, .steps-formula-sr');
            _closeStepsPop();
            if (sr) sr.focus({ preventScroll: true });
            return true;
        }
        function _stepsHere(li, ml) { // [EN] „W tym zadaniu: a = 1, b = −5, c = 6” — rysowane jak krok
            var here = li.dataset.formulaHere;
            if (!here) return null;
            var p = _stepsEl('p', 'steps-pop-here');
            p.appendChild(_stepsEl('span', 'steps-pop-here-label', 'W tym zadaniu:'));
            p.appendChild(_stepsEl('span', 'steps-sr', here)); // [EN] czytnik ekranu: liczby jako tekst (rysunek ma aria-hidden)
            var ink = _stepsEl('span', 'steps-pop-here-ink', here);
            ink.setAttribute('aria-hidden', 'true');
            try {
                if (ml && window.MATM0_TEX) ink.innerHTML = here.split(', ').map(function (pair) { // [EN] każda para „a = 1” osobno, z odstępem
                    return '<span class="steps-pop-here-pair">' + ml.convertLatexToMarkup(window.MATM0_TEX.stepToLatex(pair).join('')) + '</span>';
                }).join('');
            } catch (e) { /* zostaje tekst */ }
            p.appendChild(ink);
            return p;
        }
        function _openStepsPop(li, id) {
            var f = _stepsFormulas()[id], math = li.querySelector('.steps-math');
            if (!f || !math) return;
            var wasOpen = math.classList.contains('is-open');
            _closeStepsPop();
            if (wasOpen) return; // [EN] drugie stuknięcie w ten sam fragment zamyka dymek
            math.classList.add('is-open'); // [EN] od razu: dwa szybkie stuknięcia przy wczytywaniu nie dadzą dwóch dymków
            var gen = _stepsGen;
            _loadFormulaLib().catch(function () { return null; }).then(function (ml) {
                if (gen !== _stepsGen || !math.classList.contains('is-open')) return; // [EN] w międzyczasie zamknięty albo nowe kroki
                var pop = _stepsEl('div', 'steps-pop');
                pop.setAttribute('role', 'group');
                pop.setAttribute('aria-label', f.name);
                pop.appendChild(_stepsEl('div', 'steps-pop-name', f.name));
                var tex = _stepsEl('div', 'steps-pop-tex');
                tex.setAttribute('aria-hidden', 'true');
                if (ml) tex.innerHTML = ml.convertLatexToMarkup(f.tex);
                pop.appendChild(tex);
                var here = _stepsHere(li, ml);
                if (here) pop.appendChild(here);
                pop.appendChild(_stepsRich(_stepsEl('p', 'steps-pop-why'), ml, f.why));
                var foot = _stepsEl('div', 'steps-pop-foot');
                foot.appendChild(_stepsEl('span', 'steps-pop-level', f.level));
                var more = _stepsEl('button', 'steps-pop-more', 'W podręczniku'); // [EN] każde hasło jest w podręczniku
                more.type = 'button';
                more.dataset.formulaMore = id;
                more.insertAdjacentHTML('beforeend', '<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m9 18 6-6-6-6"/></svg>');
                foot.appendChild(more);
                pop.appendChild(foot);
                // [EN] strzałka dymku i punkt, z którego rośnie, celują w podkreślony fragment
                var hit = li.querySelector('.steps-rule-btn') || math.querySelector('.steps-ink [data-formula]') || math;
                var lr = li.getBoundingClientRect(), hr = hit.getBoundingClientRect();
                pop.style.setProperty('--pop-x', Math.max(16, Math.min(lr.width - 16, hr.left + hr.width / 2 - lr.left)) + 'px');
                math.after(pop);
                var sr = li.querySelector('.steps-rule-btn, .steps-formula-sr');
                if (sr) sr.setAttribute('aria-expanded', 'true');
            });
        }
        // Podręcznik (spec 2026-11-23-podrecznik-design.md): start → dział → hasło, stos do „Wróć”.
        // Dane i wyszukiwanie: MATM0_HANDBOOK (js/handbook.js); rysunki: ten sam MathLive co w krokach.
        var hbView = $('#hbView'), hbSearch = $('#hbSearch'), hbStatus = $('#hbStatus');
        var _hbStack = [{ view: 'home' }];
        var _hbFromSteps = null; // [EN] { list, scroll, expr, title } — kroki, do których wraca „Wróć do kroków”
        var _hbMl; // [EN] undefined = jeszcze nie próbowano, null = brak biblioteki (offline bez cache)
        var _hbGen = 0;
        var _HB_LEVELS = { lp: 'liceum', lr: 'rozszerzenie', st: 'studia' };
        function _hbCount(n) { // [EN] 1 hasło, 2–4 hasła, 5+ haseł (12–14 haseł)
            var t = n % 10, h = n % 100;
            return n + (n === 1 ? ' hasło' : (t >= 2 && t <= 4 && (h < 12 || h > 14)) ? ' hasła' : ' haseł');
        }
        function _hbTex(el, ml, tex) {
            if (ml) el.innerHTML = ml.convertLatexToMarkup(tex); // [EN] LaTeX z naszego słownika
            else el.textContent = tex;
            return el;
        }
        function _hbButton(cls, onClick) {
            var b = _stepsEl('button', cls);
            b.type = 'button';
            b.addEventListener('click', onClick);
            return b;
        }
        function _hbRow(name, side, onClick) {
            var b = _hbButton('hb-row', onClick);
            b.appendChild(_stepsEl('span', 'hb-row-name', name));
            if (side) b.appendChild(side);
            return b;
        }
        function _hbEntryRow(id, entry, chapter) {
            var side = _stepsEl('span', 'hb-row-side', chapter || _HB_LEVELS[entry.poziom] || '');
            return _hbRow(entry.name, side, function () { hbSearch.value = ''; hbShow('entry', id, { push: true }); });
        }
        function _hbBackLabel() {
            var prev = _hbStack[_hbStack.length - 2];
            if (!prev || prev.view === 'home') return 'Wszystkie działy';
            var H = window.MATM0_HANDBOOK;
            if (prev.view === 'chapter') { var c = H.chapters().find(function (x) { return x.id === prev.id; }); return c ? c.name : 'Wróć'; }
            var g = H.get(prev.id);
            return g ? g.entry.name : 'Wróć';
        }
        function _hbStepsValid() { // [EN] kroki aktualne tylko, dopóki w kalkulatorze jest to samo wyrażenie
            if (_hbFromSteps && calcExpr && calcExpr.value === _hbFromSteps.expr) return true;
            _hbFromSteps = null;
            _hbStack.forEach(function (x) { delete x.fromSteps; });
            return false;
        }
        function _hbBackButton() {
            var top = _hbStack[_hbStack.length - 1];
            if (top.fromSteps && _hbStepsValid()) {
                var s = _hbButton('hb-back hb-back-steps', hbReturnToSteps);
                s.innerHTML = '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m15 18-6-6 6-6"/></svg>';
                s.appendChild(document.createTextNode('Wróć do kroków'));
                return s;
            }
            var b = _hbButton('hb-back', hbBack);
            b.innerHTML = '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m15 18-6-6 6-6"/></svg>';
            b.appendChild(document.createTextNode(_hbBackLabel()));
            b.setAttribute('aria-label', 'Wróć: ' + _hbBackLabel());
            return b;
        }
        function _hbHome(box) {
            var list = _stepsEl('div', 'hb-list'), ch = window.MATM0_HANDBOOK.chapters();
            var total = ch.reduce(function (s, c) { return s + c.count; }, 0);
            box.appendChild(_stepsEl('h2', 'hb-title', 'Podręcznik'));
            box.appendChild(_stepsEl('p', 'hb-lead', _hbCount(total) + ' w ' + ch.length + ' działach. Przy każdym przykład, który od razu policzysz krok po kroku.'));
            ch.forEach(function (c) {
                list.appendChild(_hbRow(c.name, _stepsEl('span', 'hb-row-side', _hbCount(c.count)), function () { hbShow('chapter', c.id, { push: true }); }));
            });
            box.appendChild(list);
        }
        function _hbChapter(box, id) {
            var c = window.MATM0_HANDBOOK.chapters().find(function (x) { return x.id === id; });
            box.appendChild(_stepsEl('h2', 'hb-title', c ? c.name : ''));
            var list = _stepsEl('div', 'hb-list');
            window.MATM0_HANDBOOK.entries(id).forEach(function (x) { list.appendChild(_hbEntryRow(x.id, x.entry)); });
            box.appendChild(list);
        }
        function _hbEntry(box, id, ml) {
            var g = window.MATM0_HANDBOOK.get(id);
            if (!g) return;
            var f = g.entry;
            box.appendChild(_stepsEl('h2', 'hb-title', f.name));
            var tex = _hbTex(_stepsEl('div', 'hb-tex'), ml, f.tex);
            if (ml) tex.setAttribute('aria-hidden', 'true');
            box.appendChild(tex);
            box.appendChild(_stepsRich(_stepsEl('p', 'hb-why'), ml, f.why));
            (f.more || []).forEach(function (t) { box.appendChild(_stepsRich(_stepsEl('p', 'hb-p'), ml, t)); });
            var meta = _stepsEl('p', 'hb-meta');
            meta.appendChild(_stepsEl('span', 'hb-level', _HB_LEVELS[f.poziom] || ''));
            meta.appendChild(document.createTextNode(f.level));
            box.appendChild(meta);
            var tryBtn = _hbButton('hb-try', function () { hbTry(id); });
            tryBtn.appendChild(_stepsEl('span', 'hb-try-label', 'Spróbuj'));
            tryBtn.appendChild(_stepsEl('code', 'hb-try-expr', f.try));
            box.appendChild(tryBtn);
            if (f.related && f.related.length) {
                var rel = _stepsEl('section', 'hb-related');
                rel.appendChild(_stepsEl('h3', 'hb-sub', 'Powiązane'));
                f.related.forEach(function (rid) {
                    var r = window.MATM0_HANDBOOK.get(rid);
                    if (r) rel.appendChild(_hbRow(r.entry.name, null, function () { hbShow('entry', rid, { push: true }); }));
                });
                box.appendChild(rel);
            }
        }
        function _hbSearchResults(box, q) {
            var hits = window.MATM0_HANDBOOK.search(q);
            if (hbStatus) {
                hbStatus.textContent = hits.length ? 'Znaleziono: ' + _hbCount(hits.length)
                    : 'Nic nie pasuje do „' + q + '”. Spróbuj innego słowa, np. delta, pochodna, procent.';
                hbStatus.classList.toggle('is-empty', !hits.length);
            }
            if (!hits.length) return;
            var list = _stepsEl('div', 'hb-list');
            hits.forEach(function (h) { list.appendChild(_hbEntryRow(h.id, h.entry, h.chapter)); });
            box.appendChild(list);
        }
        function _hbRender(dir) {
            if (!hbView || !window.MATM0_HANDBOOK) return;
            var gen = ++_hbGen, top = _hbStack[_hbStack.length - 1], q = hbSearch ? hbSearch.value.trim() : '';
            var draw = function (ml) {
                if (gen !== _hbGen) return; // [EN] w międzyczasie inny widok
                var box = _stepsEl('div', 'hb-page');
                if (hbStatus && !q) { hbStatus.textContent = ''; hbStatus.classList.remove('is-empty'); }
                if (q) _hbSearchResults(box, q);
                else {
                    if (_hbStack.length > 1) box.appendChild(_hbBackButton());
                    if (top.view === 'home') _hbHome(box);
                    else if (top.view === 'chapter') _hbChapter(box, top.id);
                    else _hbEntry(box, top.id, ml);
                }
                if (dir) box.classList.add(dir === 'back' ? 'hb-in-back' : 'hb-in');
                hbView.textContent = '';
                hbView.appendChild(box);
                if (dir && !q) {
                    var h = box.querySelector('.hb-back-steps') || box.querySelector('h2');
                    if (h) { if (h.tagName === 'H2') h.tabIndex = -1; h.focus({ preventScroll: true }); }
                    else if (hbSearch) hbSearch.focus({ preventScroll: true });
                    var panel = $('#panel-podrecznik');
                    if (panel) panel.scrollIntoView({ block: 'start' });
                }
            };
            if (q || top.view !== 'entry' || _hbMl !== undefined) { draw(_hbMl || null); return; }
            _loadFormulaLib().then(function (ml) { _hbMl = ml; draw(ml); }, function () { _hbMl = null; draw(null); });
        }
        function hbShow(view, id, opts) {
            var item = { view: view, id: id };
            if (opts && opts.push) _hbStack.push(item); else _hbStack[_hbStack.length - 1] = item;
            _hbRender('fwd');
        }
        function hbBack() {
            if (_hbStack[_hbStack.length - 1].fromSteps && _hbStepsValid()) { hbReturnToSteps(); return; }
            if (_hbStack.length < 2) return;
            _hbStack.pop();
            _hbRender('back');
        }
        function hbOpenFromSteps(id) { // [EN] „Więcej” w dymku: to samo hasło w podręczniku, kroki czekają na powrót
            var g = window.MATM0_HANDBOOK && window.MATM0_HANDBOOK.get(id);
            if (!g || !stepsView || !stepsView.firstChild) return;
            var scroller = _stepsScroller();
            var d = (_dialogStack || []).filter(function (x) { return x.el === commandHelpDrawer; })[0];
            _hbFromSteps = { nodes: Array.prototype.slice.call(stepsView.childNodes), // [EN] przełącznik sposobów + lista, nie tylko pierwszy węzeł
                 scroll: scroller ? scroller.scrollTop : 0, expr: calcExpr ? calcExpr.value : '',
                title: commandHelpTitle ? commandHelpTitle.textContent : '', ret: d ? d.ret : null };
            closeCommandHelp();
            if (hbSearch) hbSearch.value = '';
            _hbStack = [{ view: 'home' }, { view: 'chapter', id: g.entry.dzial }, { view: 'entry', id: id, fromSteps: true }];
            switchTab('podrecznik');
            _syncBottomNav();
            _hbRender('fwd');
        }
        function hbReturnToSteps() {
            var b = _hbFromSteps;
            _hbFromSteps = null;
            _hbStack.forEach(function (x) { delete x.fromSteps; });
            if (!b || !stepsView || !commandHelpDrawer) return;
            switchTab('calculator');
            _syncBottomNav();
            stepsView.textContent = '';
            b.nodes.forEach(function (n) { stepsView.appendChild(n); });
            _showStepsDrawer(b.title);
            var top = _dialogStack && _dialogStack[_dialogStack.length - 1];
            if (top && top.el === commandHelpDrawer && b.ret) top.ret = b.ret; // [EN] Esc wraca tam, skąd otwarto kroki, nie do ukrytego podręcznika
            var scroller = _stepsScroller();
            if (scroller) scroller.scrollTop = b.scroll; // [EN] to samo miejsce w krokach, dymek dalej otwarty
            var sr = stepsView.querySelector('.steps-item:has(.steps-math.is-open) :is(.steps-rule-btn, .steps-formula-sr)');
            if (sr) {
                sr.focus({ preventScroll: true });
                requestAnimationFrame(function () { sr.focus({ preventScroll: true }); }); // [EN] po klatce dialogOpened (fokus na ×)
            }
        }
        function hbTry(id) {
            var g = window.MATM0_HANDBOOK.get(id);
            if (!g || !calcExpr) return;
            calcExpr.value = g.entry.try;
            calcExpr.setSelectionRange(g.entry.try.length, g.entry.try.length);
            liveEval();
            switchTab('calculator');
            _syncBottomNav();
        }
        if (hbSearch) hbSearch.addEventListener('input', function () { _hbRender(null); });

        if (stepsView) stepsView.addEventListener('click', function (e) {
            var t = e.target;
            var more = t.closest('[data-formula-more]');
            if (more) { hbOpenFromSteps(more.dataset.formulaMore); return; }
            if (t.closest('.steps-pop')) return;
            var det = t.closest('.steps-ink [data-detail]'); // fragment ze szczegółami (spec 2026-11-30-interaktywnosc-krokow)
            if (det && !t.closest('[data-formula]')) { _toggleStepDetail(det.closest('.steps-item'), det.getAttribute('data-detail')); return; }
            var hit = t.closest('[data-formula]');
            if (hit) { _openStepsPop(hit.closest('.steps-item'), hit.dataset.formula); return; }
            _closeStepsPop();
        });
        /** Szczegóły nr n w kroku: rozwiń/zwiń (open = undefined → przełącz). Fragment, linie i przycisk klawiatury razem. */
        function _toggleStepDetail(li, n, open) {
            if (!li) return;
            var box = li.querySelector('.steps-details[data-for="' + n + '"]');
            if (!box) return;
            var on = open === undefined ? !box.classList.contains('is-open') : !!open;
            box.classList.toggle('is-open', on);
            li.querySelectorAll('.steps-ink [data-detail="' + n + '"]').forEach(function (a) { a.classList.toggle('is-open', on); });
            var b = li.querySelector('.steps-detail-sr[data-n="' + n + '"]');
            if (b) b.setAttribute('aria-expanded', on ? 'true' : 'false');
        }
        function _stepDetailsAll(on) {
            if (!stepsView) return;
            stepsView.querySelectorAll('.steps-item').forEach(function (li) {
                li.querySelectorAll('.steps-details').forEach(function (box) { _toggleStepDetail(li, box.getAttribute('data-for'), on); });
            });
        }
        function renderStepsView(explain) {
            _hbFromSteps = null; // [EN] nowe kroki: stara lista do „Wróć do kroków” już nieaktualna
            var gen = ++_stepsGen;
            var list = document.createElement('ol');
            list.className = 'steps-list';
            var formulas = _stepsFormulas(), toDraw = [], whys = [];
            var W = window.MATM0_WHY;
            explain.steps.forEach(function(step, i) {
                var li = document.createElement('li');
                li.className = 'steps-item' + (step.final ? ' is-final' : '');
                var label = document.createElement('div');
                label.className = 'steps-label';
                label.textContent = (i + 1) + '. ' + step.label;
                var math = document.createElement('div');
                math.className = 'steps-math';
                var plain = String(step.math).replace(/[⟦⟧⦃⦄⦅⦆⟪⟫]/g, '').replace(/^↳\d+ /gm, ''); // [EN] czytnik dostaje też szczegóły (zawsze dostępne)
                var sr = _stepsEl('span', 'steps-sr', plain); // [EN] czytnik czyta zapis, rysunek jest aria-hidden
                var ink = _stepsEl('span', 'steps-ink', plain);
                ink.setAttribute('aria-hidden', 'true');
                math.appendChild(sr);
                math.appendChild(ink);
                var fid = step.formula && formulas[step.formula.id] ? step.formula.id : '';
                var ruleBtn = null;
                if (fid && String(step.math).indexOf('⟦') < 0) { // [EN] wzór bez koloru w zapisie: widoczny przycisk z książką w wierszu etykiety (jedna kontrolka na dymek)
                    ruleBtn = _stepsEl('button', 'steps-rule-btn');
                    ruleBtn.type = 'button';
                    ruleBtn.dataset.formula = fid;
                    ruleBtn.setAttribute('aria-label', 'Reguła: ' + formulas[fid].name);
                    ruleBtn.setAttribute('aria-expanded', 'false');
                    ruleBtn.innerHTML = '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 7v14"/><path d="M3 18a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h5a4 4 0 0 1 4 4 4 4 0 0 1 4-4h5a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1h-6a3 3 0 0 0-3 3 3 3 0 0 0-3-3z"/></svg>';
                    if (step.formula.here) li.dataset.formulaHere = step.formula.here;
                    label.appendChild(ruleBtn);
                }
                if (fid && !ruleBtn) { // [EN] klawiatura i czytnik: niewidoczny przycisk; fokus rysuje obwódkę na podkreślonym fragmencie
                    var btn = _stepsEl('button', 'steps-formula-sr', formulas[fid].name + ', wyjaśnienie');
                    btn.type = 'button';
                    btn.dataset.formula = fid;
                    if (step.formula.here) li.dataset.formulaHere = step.formula.here; // [EN] liczby z zadania do dymku
                    btn.setAttribute('aria-expanded', 'false');
                    math.appendChild(btn);
                }
                // [EN] klawiatura: niewidoczny przycisk na każdy fragment ⟪…⟫ (fokus obrysowuje fragment, Enter rozwija)
                (String(step.math).match(/⟪[^⟫]*⟫/g) || []).forEach(function (frag, k) {
                    var db = _stepsEl('button', 'steps-detail-sr', 'Szczegóły: ' + frag.slice(1, -1).replace(/[⦃⦄⦅⦆⟦⟧]/g, ''));
                    db.type = 'button'; db.dataset.n = String(k + 1);
                    db.setAttribute('aria-expanded', 'false');
                    db.addEventListener('click', function () { _toggleStepDetail(li, db.dataset.n); });
                    math.appendChild(db);
                });
                li.appendChild(label);
                var whyText = W ? W.whyFor(step, explain.title, explain, i) : ''; // [EN] jedno zdanie „po co” pod etykietą (plan kroków 3c)
                if (whyText) {
                    var why = _stepsEl('p', 'steps-why');
                    li.appendChild(why);
                    whys.push({ el: why, text: whyText });
                }
                li.appendChild(math);
                if (step.horner) { // [EN] szeroka tabelka przewija się w swoim pudełku (krawędź pokazuje, że jest dalej)
                    [].concat(step.horner).forEach(function (h) { // [EN] równania: jeden obiekt; granice: licznik i mianownik
                        if (h.name) {
                            var hn = _stepsEl('p', 'steps-horner-name', h.name.charAt(0).toUpperCase() + h.name.slice(1));
                            hn.setAttribute('aria-hidden', 'true'); // [EN] nazwę czyta już aria-label tabelki
                            li.appendChild(hn);
                        }
                        var hw = _stepsEl('div', 'steps-horner-wrap');
                        hw.appendChild(_stepsHorner(h));
                        li.appendChild(hw);
                    });
                }
                list.appendChild(li);
                toDraw.push({ ink: ink, step: step, fid: fid });
            });
            stepsView.textContent = '';
            var ways = explain.methods && explain.methods.length > 1 ? explain.methods : null;
            if (ways) { // [EN] kilka sposobów (rozkład / de l'Hospital): przełącznik nad krokami, ten sam wygląd co w ustawieniach
                var bar = _stepsEl('div', 'settings-seg steps-methods');
                bar.setAttribute('role', 'group');
                bar.setAttribute('aria-label', 'Sposób rozwiązania');
                var shortest = ways.reduce(function (best, m) { return m.steps.length < best.steps.length ? m : best; });
                var school = ways.filter(function (m) { return m !== shortest && m.label === 'Rozkład na czynniki'; });
                var order = [shortest].concat(school, ways.filter(function (m) { return m !== shortest && school.indexOf(m) < 0; })); // [EN] najkrótszy, szkolny, reszta wg silnika
                order.forEach(function(m) {
                    var b = _stepsEl('button', 'settings-seg-btn' + (m.steps === explain.steps ? ' active' : ''), m.label);
                    b.type = 'button';
                    b.setAttribute('aria-pressed', m.steps === explain.steps ? 'true' : 'false');
                    b.addEventListener('click', function() {
                        if (m.steps === explain.steps) return;
                        explain.steps = m.steps;
                        renderStepsView(explain);
                        var again = stepsView.querySelector('.steps-methods .active');
                        if (again) again.focus();
                    });
                    bar.appendChild(b);
                });
                stepsView.appendChild(bar);
            }
            if (explain.steps.some(function (st) { return String(st.math).indexOf('⟪') >= 0; })) { // [EN] tylko gdy są szczegóły
                var expanded = STATE.settings && STATE.settings.stepDetails === 'expanded';
                var all = _stepsEl('button', 'steps-details-all', 'Wszystkie szczegóły');
                all.type = 'button'; all.setAttribute('aria-pressed', expanded ? 'true' : 'false');
                all.addEventListener('click', function () {
                    var on = all.getAttribute('aria-pressed') !== 'true';
                    all.setAttribute('aria-pressed', on ? 'true' : 'false');
                    STATE.settings.stepDetails = on ? 'expanded' : 'collapsed'; saveSettings();
                    _stepDetailsAll(on);
                });
                stepsView.appendChild(all);
            }
            stepsView.appendChild(list);
            var fillWhys = function (ml) { whys.forEach(function (w) { _stepsRich(w.el, ml, w.text); }); };
            if (!window.MATM0_TEX || !window.MATM0_TEX.stepToLatex) { fillWhys(null); return; }
            _loadFormulaLib().catch(function () { return null; }).then(function (ml) {
                if (gen !== _stepsGen) return;
                fillWhys(ml);
                if (!ml) return; // [EN] offline bez cache — zostaje tekst kroków
                toDraw.forEach(function (d) {
                    try { // [EN] jeden nietypowy krok zostaje tekstem, reszta i tak się rysuje
                        var parts = window.MATM0_TEX.stepToLatex(d.step.math, d.fid);
                        if (!parts.length) return;
                        var html = '', openN = null, BR = '<span class="steps-br" aria-hidden="true"></span>';
                        parts.forEach(function (tex) { // [EN] kawałek na „=”: długi krok zawija się jak na kartce
                            if (tex.indexOf('\n↳') === 0) { // [EN] linia szczegółów: zwinięty blok pod fragmentem ⟪…⟫
                                var n = tex.slice(2);
                                if (openN !== n) { if (openN) html += '</span></span>'; html += '<span class="steps-details" data-for="' + n + '"><span class="steps-details-in">'; openN = n; }
                                html += BR; return;
                            }
                            if (tex === '\n') { if (openN) { html += '</span></span>'; openN = null; } html += BR; return; } // [EN] x₁ i x₂ w osobnych liniach
                            html += '<span class="steps-chunk">' + ml.convertLatexToMarkup(tex) + '</span>';
                        });
                        if (openN) html += '</span></span>';
                        d.ink.innerHTML = html;
                        if (STATE.settings && STATE.settings.stepDetails === 'expanded') d.ink.querySelectorAll('.steps-details').forEach(function (b) { _toggleStepDetail(d.ink.closest('.steps-item'), b.getAttribute('data-for'), true); });
                        d.ink.classList.add('is-drawn');
                        d.ink.querySelectorAll('.steps-chunk').forEach(function (c) { // [EN] kawałek szerszy niż karta: najpierw mniejsze pismo, dopiero potem przewijanie w bok
                            var room = d.ink.clientWidth, w = c.scrollWidth;
                            if (!room || w <= room + 1) return;
                            c.style.fontSize = Math.max(0.75, room / w).toFixed(3) + 'em';
                            if (c.scrollWidth > room + 1) c.classList.add('is-wide');
                        });
                    } catch (e) { /* zostaje tekst kroku */ }
                });
            }).catch(function () {}); // [EN] offline bez cache — zostaje tekst
        }
        function openStepsView(explain) { // [EN] ta sama szuflada co ściąga: Esc, tło, × i przeciąganie już działają
            if (!stepsView || !commandHelpDrawer) return;
            if (explain.methods && explain.methods.length > 1 && !explain.picked) { // [EN] domyślnie najkrótszy sposób (remis → kolejność silnika)
                explain.picked = true;
                explain.steps = explain.methods.filter(function (m) { return !m.extra; }).reduce(function (best, m) { return m.steps.length < best.steps.length ? m : best; }).steps; // [EN] sposób dodatkowy (studencki, np. wyznaczniki) nigdy domyślny
            }
            renderStepsView(explain);
            _showStepsDrawer(explain.title + ' krok po kroku');
        }
        function _showStepsDrawer(title) {
            stepsView.hidden = false;
            commandHelpDrawer.classList.add('is-steps');
            if (commandHelpTitle) commandHelpTitle.textContent = title;
            if (commandHelpClose) commandHelpClose.setAttribute('aria-label', 'Zamknij kroki');
            document.body.classList.add('help-open');
            dialogOpened(commandHelpDrawer, commandHelpClose);
            commandHelpDrawer.setAttribute('aria-hidden', 'false');
        }

        function closeCommandHelp() {
            var wasOpen = document.body.classList.contains('help-open');
            document.body.classList.remove('help-open');
            if (stepsView) stepsView.hidden = true;
            if (commandHelpClose) commandHelpClose.setAttribute('aria-label', 'Zamknij ściągę');
            if (commandHelpDrawer) {
                commandHelpDrawer.classList.remove('is-steps');
                // Blur focused element inside drawer before hiding — prevents aria-hidden warning
                var focused = commandHelpDrawer.querySelector(':focus');
                if (focused) focused.blur();
                commandHelpDrawer.setAttribute('aria-hidden', 'true');
            }
            if (wasOpen) dialogClosed(commandHelpDrawer);
            if (helpSearch) helpSearch.value = ''; // [EN] widok i szukanie od nowa przy następnym otwarciu (buildHelpChips)
        }

        function getParserCapabilities() {
            // [EN] Katalog zdolności parsera dla gap-detektora ściągi (display-only — NIE wpływa
            // na właściwe regexy parsera). Każda pozycja ma JEDEN kanoniczny `term` (symboliczny),
            // który musi istnieć w ściądze (command-definitions.js). Dzięki temu sekcja
            // „Parser umie więcej" zostaje pusta, dopóki nie dojdzie naprawdę nieudokumentowana
            // funkcja. Synonimy (step=, every=, kolo=, dia=, kątXY=, hfov=, wys=, tilt= …) wciąż
            // działają w parserze — po prostu nie zaśmiecają ściągi.
            return {
                engineering: [
                    { syntax: 'x=L/N', command: 'x={L}/{N}', description: 'podstawowy podzial osi X.', terms: ['x=L/N'] },
                    { syntax: 'y=L/N', command: 'y={Ly}/{Ny}', description: 'podstawowy podzial osi Y.', terms: ['y=L/N'] },
                    { syntax: 'L/N', command: '{L}/{N}', description: 'skrot bez nazwy osi.', terms: ['L/N'] },
                    { syntax: 'co=S', command: 'x={L} | co={S}', description: 'staly odstep.', terms: ['co=S'] },
                    { syntax: 'co=S1;S2', command: 'x={L} | co={S1};{S2}', description: 'naprzemienny odstep.', terms: ['co=S1;S2'] },
                    { syntax: '@between / @edges / @centered', command: 'x={L}/{N} | @edges', description: 'tryby rozmieszczenia punktow.', terms: ['edges'] },
                    { syntax: 'm=A/B', command: 'x={L}/{N} | m={A}/{B}', description: 'margines start/koniec.', terms: ['m=A/B'] },
                    { syntax: '<-A / ->B', command: 'x={L}/{N} | <-{A} | ->{B}', description: 'marginesy strzalkami.', terms: ['<-A'] },
                    { syntax: 'ms=A / me=B', command: 'x={L}/{N} | ms={A} | me={B}', description: 'margines jednostronny.', terms: ['ms=A'] },
                    { syntax: 'origin=Z', command: 'x={L}/{N} | origin={O}', description: 'przesuniecie poczatku osi.', terms: ['origin=Z'] },
                    { syntax: 'x=D / y=D', command: 'y={Ly}/{Ny} | x={D}', description: 'przesuniecie serii na drugiej osi.', terms: ['x=D'] },
                    { syntax: 'r=P', command: 'x={L}/{N} | r={P}', description: 'promien punktu.', terms: ['r=P'] },
                    { syntax: 'u=mm', command: 'x={L}/{N} | u=mm', description: 'jednostka wyniku.', terms: ['u=mm'] },
                    { syntax: 'opis=T', command: 'x={L}/{N} | opis={T}', description: 'nazwa serii.', terms: ['opis=T'] },
                    { syntax: ';;', command: 'x={L}/{N} ;; x={L2}/{N2} | y={D}', description: 'wiele serii.', terms: [';;'] },
                ],
                graph: [
                    { syntax: 'f(x)=wyrażenie', command: 'f(x)=x^2', description: 'funkcja matematyczna.', terms: ['f(x)='] },
                    { syntax: 'sin cos tan sqrt abs log ln exp', command: 'f(x)=sqrt(abs(x))', description: 'obslugiwane funkcje w wykresach.', terms: ['sin cos tan sqrt abs log ln exp'] },
                    { syntax: 'asin acos atan sinh cosh tanh cot csc', command: 'f(x)=asin(x)', description: 'odwrotna i hiperboliczna trygonometria w wykresach.', terms: ['asin acos atan sinh cosh tanh'] },
                    { syntax: 'floor ceil round', command: 'f(x)=floor(x)', description: 'zaokraglenia.', terms: ['floor ceil round'] },
                    { syntax: 'pi / π / e', command: 'f(x)=sin(pi*x)', description: 'stale matematyczne.', terms: ['pi'] },
                    { syntax: 'punkt=x;y', command: 'punkt={Xp};{Yp} | opis=A', description: 'punkt 2D.', terms: ['punkt=x;y'] },
                    { syntax: 'rect=WxH / prostokat=WxH', command: 'prostokat={W}x{H}', description: 'prostokat 2D.', terms: ['prostokat=WxH'] },
                    { syntax: 'okrąg=R / circle=R', command: 'okrąg={R}', description: 'okrag.', terms: ['okrąg=R'] },
                    { syntax: 'wielokat=N;R', command: 'wielokat={Ns};{R}', description: 'wielokat foremny.', terms: ['wielokat=N;R'] },
                    { syntax: 'ox=A / oy=B', command: 'rect={W}x{H} | ox={Ox} | oy={Oy}', description: 'przesuniecie geometrii.', terms: ['ox=A'] },
                    { syntax: 'siatka=WxH', command: 'siatka={W}x{H} | co={dx}x{dy}', description: 'siatka punktow.', terms: ['siatka=WxH'] },
                    { syntax: 'kamera=x;y | kąt=K | zasięg=Z', command: 'kamera={Xp};{Yp} | kąt={K} | zasięg={Zr}', description: 'pole widzenia 2D.', terms: ['kamera=x;y'] },
                    { syntax: ';;', command: 'f(x)=sin(x) ;; punkt=0;0', description: 'wiele serii na wykresie.', terms: [';;'] },
                ],
            };
        }

        function normalizeHelpText(text) {
            return String(text || '')
                .toLowerCase()
                .normalize('NFD')
                .replace(/[\u0300-\u036f]/g, '')
                .replace(/\s+/g, ' ')
                .trim();
        }

        // [EN] Szukanie w ściądze: bez ogonków (ł osobno — NFD go nie rozkłada), każde słowo od początku wyrazu.
        function helpFoldText(text) { return normalizeHelpText(text).replace(/ł/g, 'l'); }
        function helpQueryMatch(hay, tokens) {
            return tokens.every(function(t) {
                return /^[a-z0-9]/.test(t) ? new RegExp('(^|[^a-z0-9])' + escapeRegExp(t)).test(hay) : hay.indexOf(t) !== -1;
            });
        }

        function definitionSearchText(groups) {
            var chunks = [];
            (groups || []).forEach(function(group) {
                (group.items || []).forEach(function(item) {
                    chunks.push(item.syntax || '', item.command || '', item.yields || '', item.description || '');
                });
            });
            return normalizeHelpText(chunks.join(' | '));
        }

        function getMissingHelpCapabilities(target) {
            var definitions = window.MATM0_COMMAND_DEFINITIONS || {};
            var capabilities = getParserCapabilities()[target] || [];
            var text = definitionSearchText(definitions[target] || []);
            return capabilities.filter(function(capability) {
                var terms = capability.terms || [capability.syntax];
                return terms.some(function(term) {
                    return text.indexOf(normalizeHelpText(term)) === -1;
                });
            });
        }

        function createHelpCommandRow(item) {
            if (item.prose) {
                var proseRow = document.createElement('p');
                proseRow.innerHTML = item.prose;
                return proseRow;
            }

            var row = document.createElement('p');
            if (item.command) {
                row.className = 'help-command';
                row.setAttribute('data-command', expandHelpCommand(item.command));
                row.title = 'Kliknij, aby wstawić komendę';
            }

            var syntaxText = expandTokens(item.syntax || item.command || '');
            if (item.syntaxAlt) {
                var pair = document.createElement('span');
                pair.className = 'help-pair';
                var codes = [syntaxText].concat(Array.isArray(item.syntaxAlt) ? item.syntaxAlt : [item.syntaxAlt]);
                codes.forEach(function(text, i) {
                    if (i > 0) {
                        var sep = document.createElement('span');
                        sep.className = 'help-sep';
                        sep.textContent = '·';
                        pair.appendChild(sep);
                    }
                    var code = document.createElement('code');
                    code.textContent = text;
                    pair.appendChild(code);
                });
                row.appendChild(pair);
            } else if (syntaxText) {
                var codeEl = document.createElement('code');
                codeEl.textContent = syntaxText;
                row.appendChild(codeEl);
            }

            if (item.yields) {
                var yieldsWrap = document.createElement('span');
                yieldsWrap.className = 'help-yields';
                yieldsWrap.appendChild(document.createTextNode('→ '));
                var yieldsCode = document.createElement('code');
                yieldsCode.textContent = item.yields;
                yieldsWrap.appendChild(yieldsCode);
                row.appendChild(yieldsWrap);
            }

            if (item.description) {
                var descSpan = document.createElement('span');
                descSpan.className = 'help-desc';
                descSpan.textContent = item.description;
                row.appendChild(descSpan);
            }
            return row;
        }

        // K25 — klawisz modyfikatora wg platformy: „⌘” na Macu/iOS, „Ctrl” gdzie indziej.
        // Teksty w HTML i w command-definitions.js piszą „⌘/Ctrl” albo „⌘” — tu je zawężamy.
        var IS_APPLE_KBD = /Mac|iPhone|iPad|iPod/.test(navigator.platform || '') || /Mac OS X/.test(navigator.userAgent || '');
        function localizeModKeys(root) {
            var mod = IS_APPLE_KBD ? '⌘' : 'Ctrl';
            (root || document).querySelectorAll('kbd').forEach(function(k) {
                var t = k.textContent;
                if (t === '⌘/Ctrl' || t === '⌘') k.textContent = mod;
            });
            var copyBtn = document.getElementById('calcCopyBtn');
            if (copyBtn && copyBtn.title) copyBtn.title = copyBtn.title.replace('⌘', mod);
        }
        // [EN] Działy ściągi kalkulatora (kolejność chipów); sekcje mają `group` w command-definitions.js.
        var HELP_GROUPS = ['Podstawy', 'Procenty i pieniądze', 'Równania', 'Jednostki', 'Daty i czas', 'Liczby', 'Moje stałe'];
        function _helpGoButton(cls, text, key) {
            var b = document.createElement('button');
            b.type = 'button'; b.className = cls; b.textContent = text; b.dataset.go = key;
            return b;
        }
        // [EN] Start: karta na dział z 2–3 przykładami `featured` i „Wszystkie (N) ›”.
        function buildHelpStart(groups) {
            var wrap = document.createElement('div');
            wrap.className = 'help-start';
            HELP_GROUPS.forEach(function(g) {
                var secs = groups.filter(function(x) { return x.group === g; });
                if (!secs.length) return;
                var items = [].concat.apply([], secs.map(function(x) { return x.items || []; }));
                var card = document.createElement('div');
                card.className = 'help-card';
                card.appendChild(_helpGoButton('help-card-title', g, g));
                items.filter(function(it) { return it.featured; }).forEach(function(it) { card.appendChild(createHelpCommandRow(it)); });
                var n = items.filter(function(it) { return it.command; }).length;
                card.appendChild(_helpGoButton('help-card-all', 'Wszystkie (' + n + ') ›', g));
                wrap.appendChild(card);
            });
            return wrap;
        }
        var _helpView = 'start', _helpSecs = [];
        // [EN] Pasek chipów z widocznych ściąg (kalkulator: działy; reszta: sekcja = chip). Przy otwarciu szuflady.
        function buildHelpChips() {
            var bar = document.getElementById('helpChips');
            if (!bar) {
                var search = document.querySelector('.command-help-content .help-search');
                if (!search) return;
                bar = document.createElement('div');
                bar.id = 'helpChips';
                bar.className = 'help-chips';
                bar.setAttribute('role', 'group');
                bar.setAttribute('aria-label', 'Działy ściągi');
                search.after(bar);
            }
            _helpSecs = [];
            var keys = [], labels = {}, seenTitle = {};
            document.querySelectorAll('.help-section').forEach(function(hs) {
                if (hs.style.display === 'none') return;
                var type = hs.getAttribute('data-help');
                hs.querySelectorAll(':scope > section').forEach(function(sec) {
                    var h = sec.querySelector('h4'), title = h ? h.textContent : '';
                    var key = sec.dataset.group || (type + '|' + title), label = sec.dataset.group || title;
                    if (!sec.dataset.group && seenTitle[title] && seenTitle[title] !== type) label = title + (type === 'graph' ? ' · wykresy' : ' · inżynieria');
                    if (!sec.dataset.group) seenTitle[title] = seenTitle[title] || type;
                    sec.dataset.key = key;
                    _helpSecs.push({ el: sec, key: key, hay: helpFoldText(title + ' ' + (sec.dataset.group || '') + ' ' + (sec.dataset.kw || '')) });
                    if (keys.indexOf(key) === -1) { keys.push(key); labels[key] = label; }
                });
            });
            var hasStart = !!document.querySelector('.help-section[data-help="calculator"]:not([style*="none"]) .help-start');
            if (hasStart) keys.sort(function(a, b) { return HELP_GROUPS.indexOf(a) - HELP_GROUPS.indexOf(b); });
            if (hasStart) { keys.unshift('start'); labels.start = 'Start'; }
            bar.replaceChildren();
            keys.forEach(function(k) {
                var b = _helpGoButton('help-chip', labels[k], k);
                var cnt = document.createElement('span');
                cnt.className = 'help-chip-n';
                b.appendChild(cnt);
                bar.appendChild(b);
            });
            _helpView = keys[0] || 'start';
            applyHelpView();
        }
        // [EN] Podświetlenie po węzłach tekstu (nie regex na innerHTML — nie trafi w znaczniki).
        function _helpHighlight(row, tokens) {
            var walker = document.createTreeWalker(row, NodeFilter.SHOW_TEXT), nodes = [], n;
            while ((n = walker.nextNode())) nodes.push(n);
            nodes.forEach(function(node) {
                var text = node.nodeValue, fold = helpFoldText(text), marks = [];
                if (fold.length !== text.length) return; // shortcut: rzadkie znaki zmieniające długość (np. ß) — bez podświetlenia
                tokens.forEach(function(t) {
                    var i = -1;
                    while ((i = fold.indexOf(t, i + 1)) !== -1) {
                        if (/^[a-z0-9]/.test(t) && i > 0 && /[a-z0-9]/.test(fold.charAt(i - 1))) continue;
                        marks.push([i, i + t.length]);
                    }
                });
                if (!marks.length) return;
                marks.sort(function(a, b) { return a[0] - b[0]; });
                var frag = document.createDocumentFragment(), at = 0;
                marks.forEach(function(m) {
                    if (m[0] < at) return;
                    frag.appendChild(document.createTextNode(text.slice(at, m[0])));
                    var span = document.createElement('span');
                    span.className = 'help-highlight';
                    span.textContent = text.slice(m[0], m[1]);
                    frag.appendChild(span);
                    at = m[1];
                });
                frag.appendChild(document.createTextNode(text.slice(at)));
                node.parentNode.replaceChild(frag, node);
            });
        }
        function applyHelpView() {
            var q = helpSearch ? helpFoldText(helpSearch.value) : '';
            var tokens = q ? q.split(' ') : [], searching = tokens.length > 0, counts = {}, total = 0;
            _helpSecs.forEach(function(s) {
                var inView = s.key === _helpView || (searching && _helpView === 'start'), hits = 0;
                s.el.querySelectorAll('p').forEach(function(row) {
                    if (row.dataset.originalHtml != null && row.dataset.hl) { row.innerHTML = row.dataset.originalHtml; delete row.dataset.hl; }
                    var ok = !searching || helpQueryMatch(s.hay + ' ' + helpFoldText(row.textContent), tokens);
                    row.hidden = !ok;
                    if (ok && searching) {
                        hits++;
                        if (row.dataset.originalHtml == null) row.dataset.originalHtml = row.innerHTML;
                        row.dataset.hl = '1';
                        _helpHighlight(row, tokens);
                    }
                });
                counts[s.key] = (counts[s.key] || 0) + hits;
                if (inView) total += hits;
                s.el.hidden = !inView || (searching && !hits);
            });
            var startShown = !searching && _helpView === 'start';
            document.querySelectorAll('.help-start, .help-legend').forEach(function(el) { el.hidden = !startShown; });
            var bar = document.getElementById('helpChips');
            if (bar) bar.querySelectorAll('.help-chip').forEach(function(b) {
                b.setAttribute('aria-pressed', String(b.dataset.go === _helpView));
                var n = b.dataset.go === 'start' ? Object.keys(counts).reduce(function(a, k) { return a + counts[k]; }, 0) : (counts[b.dataset.go] || 0);
                b.querySelector('.help-chip-n').textContent = searching ? String(n) : '';
                b.classList.toggle('is-empty', searching && !n);
            });
            var empty = document.getElementById('helpEmpty');
            if (!empty && bar) {
                empty = document.createElement('p');
                empty.id = 'helpEmpty';
                empty.className = 'help-empty';
                bar.after(empty);
            }
            if (empty) {
                var labels = bar ? [].slice.call(bar.querySelectorAll('.help-chip')).map(function(b) { return b.firstChild.nodeValue; }).filter(function(l) { return l !== 'Start'; }) : [];
                empty.hidden = !(searching && !total);
                empty.textContent = 'Nic nie ma — spróbuj: ' + labels.slice(0, 3).join(', ').toLowerCase() + '.';
            }
        }

        function renderCommandHelpDefinitions() {
            var definitions = window.MATM0_COMMAND_DEFINITIONS;
            if (!definitions) return;

            var allMissing = [];
            var lastGapSection = null;

            ['calculator', 'engineering', 'graph'].forEach(function(helpType) {
                var helpSection = document.querySelector('.help-section[data-help="' + helpType + '"]');
                var groups = definitions[helpType];
                if (!helpSection || !Array.isArray(groups)) return;

                helpSection.replaceChildren();
                var legend = null; // [EN] kalkulator: notka + legenda zwinięte w „Jak czytać ściągę”
                if (helpType === 'calculator') {
                    legend = document.createElement('details');
                    legend.className = 'help-legend';
                    var sum = document.createElement('summary');
                    sum.textContent = 'Jak czytać ściągę';
                    legend.appendChild(sum);
                    helpSection.appendChild(legend);
                    helpSection.appendChild(buildHelpStart(groups));
                }
                groups.forEach(function(group) {
                    if (group.langNote) {
                        var note = document.createElement('p');
                        note.className = 'help-lang-note';
                        note.innerHTML = group.langNote;
                        (legend || helpSection).appendChild(note);
                        return;
                    }

                    var section = document.createElement('section');
                    if (group.group) section.dataset.group = group.group;
                    if (group.keywords) section.dataset.kw = group.keywords;
                    if (group.title) {
                        var title = document.createElement('h4');
                        title.textContent = group.title;
                        section.appendChild(title);
                    }
                    if (group.intro) {
                        var intro = document.createElement('p');
                        intro.innerHTML = group.intro;
                        section.appendChild(intro);
                    }
                    (group.items || []).forEach(function(item) {
                        section.appendChild(createHelpCommandRow(item));
                    });
                    if (group.legend && legend) {
                        while (section.firstChild) legend.appendChild(section.firstChild);
                        return;
                    }
                    helpSection.appendChild(section);
                });

                if (helpType === 'engineering' || helpType === 'graph') {
                    var missing = getMissingHelpCapabilities(helpType);
                    allMissing = allMissing.concat(missing);
                    lastGapSection = helpSection;
                }
            });

            if (allMissing.length && lastGapSection) {
                var missingSection = document.createElement('section');
                missingSection.className = 'parser-gap-section';
                var missingTitle = document.createElement('h4');
                missingTitle.textContent = 'Parser umie więcej';
                missingSection.appendChild(missingTitle);
                var intro = document.createElement('p');
                intro.className = 'parser-gap-note';
                intro.textContent = 'Wpisy wykryte przez parser, nieujęte jeszcze w głównej ściądze. Lista pomocnicza — nie ograniczenie silnika.';
                missingSection.appendChild(intro);
                allMissing.forEach(function(item) {
                    missingSection.appendChild(createHelpCommandRow(item));
                });
                lastGapSection.appendChild(missingSection);
            }
            localizeModKeys(document.querySelector('.command-help-content'));
        }

        function escapeRegExp(text) {
            return String(text).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        }

        /* ============================================================
           [EN] Help System
        ============================================================ */

        var _helpSystemReady = false;
        function initHelpSystem() {
            if (_helpSystemReady) return;
            _helpSystemReady = true;
            renderCommandHelpDefinitions();
            invalidateStdACSuggestions(); // T4-16 — ściąga doładowana po deferred init


            /* ============================================================
               [EN] Help Search
            ============================================================ */

            if (helpSearch) helpSearch.addEventListener('input', applyHelpView);

            /* ============================================================
               [EN] Command Help — Click To Apply
            ============================================================ */

            var helpContent = document.querySelector('.command-help-content');
            if (helpContent) helpContent.addEventListener('click', function(e) {
                var go = e.target.closest('[data-go]');
                if (go && helpContent.contains(go)) {
                    _helpView = go.dataset.go;
                    if (go.classList.contains('help-card-title') || go.classList.contains('help-card-all')) { if (helpSearch) helpSearch.value = ''; }
                    applyHelpView();
                    helpContent.scrollTop = 0;
                    return;
                }
                var item = e.target.closest('.help-command');
                if (!item || !helpContent.contains(item)) return;
                (function() {

                    var command = item.getAttribute('data-command');

                    if (!command) return;

                    if (activeCommandTarget === 'komenda' || activeCommandTarget === 'graph') {

                        graphCommand.value = command;
                        if (typeof updateGraphCmdBadge === 'function') updateGraphCmdBadge(command);
                        updateGraph();

                    } else if (activeCommandTarget === 'calculator') {

                        calcExpr.value = command;
                        calcExpr.setSelectionRange(command.length, command.length);
                        liveEval();
                        switchTab('calculator');

                    } else if (activeCommandTarget === 'notepad') {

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

                    closeCommandHelp();

                    showToast('Wstawiono', 'success');

                })();

            });

        }

        function ensureHelpSystem() { initHelpSystem(); } // [EN] idempotent — heavy help init deferred off critical path

        [$('#calcHelpOpen'), $('#calcHelpOpenWide')].forEach(function(btn) {
            if (!btn) return;
            btn.addEventListener('click', function() {
                ensureHelpSystem();
                activeCommandTarget = 'calculator';
                openCommandHelp();
            });
        });
        var graphCommandHelpOpen = $('#graphCommandHelpOpen');
        if (graphCommandHelpOpen) {
            graphCommandHelpOpen.addEventListener('click', function() {
                ensureHelpSystem();
                activeCommandTarget = 'komenda';
                openCommandHelp();
            });
        }
        if (npHelpOpen) {
            npHelpOpen.addEventListener('click', function() {
                ensureHelpSystem();
                activeCommandTarget = 'notepad';
                npCloseList();
                openCommandHelp();
            });
        }
        if (commandHelpClose) commandHelpClose.addEventListener('click', closeCommandHelp);
        if (calcExplainTip) calcExplainTip.addEventListener('click', function() {
            if (_calcStepsExplain) openStepsView(_calcStepsExplain);
        });
        if (commandHelpBackdrop) commandHelpBackdrop.addEventListener('click', closeCommandHelp);

        /* ============================================================
           Układ „zdanie najpierw” (etap 2 przebudowy UI) — opcja obok klasycznych klawiszy.
           Duże pole wyrównane do lewej, wynik + rozpisanie, podpowiedzi i pasek skrótów.
           Na telefonie pasek przykleja się nad klawiaturę systemu (ta sama technika co
           key-bar w Sheet Workbench: position:fixed + transform z visualViewport — GOTCHA iOS:
           fixed żyje w layout viewport, więc do top dodajemy vv.offsetTop).
           ============================================================ */
        function _calcSentence() { return !!(STATE.settings && STATE.settings.calcLayout === 'sentence'); }
        var CALC_KEY_BAR_KEYS = [
            { k: '=', act: '=', cls: 'is-eq', label: '=' },
            { k: 'AC', act: 'AC', cls: 'is-clear', label: 'AC' },
            { k: ' + ', label: '+' }, { k: ' − ', label: '−' }, { k: ' × ', label: '×' }, { k: ' ÷ ', label: '÷' },
            { k: '(', label: '(' }, { k: ')', label: ')' }, { k: '%', label: '%' }, { k: ',', label: ',' },
            { k: 'zł', word: true, label: 'zł' }, { k: 'vat', word: true, label: 'vat' },
            { k: 'dni', word: true, label: 'dni' }, { k: 'h', word: true, label: 'h' }, { k: 'km', word: true, label: 'km' },
            { k: '1' }, { k: '2' }, { k: '3' }, { k: '4' }, { k: '5' }, { k: '6' }, { k: '7' }, { k: '8' }, { k: '9' }, { k: '0' }
        ];
        var calcKeyBar = $('#calcKeyBar');
        var _keyBarHome = calcKeyBar ? calcKeyBar.nextElementSibling : null; // miejsce w karcie (przed .calc-tools)
        var _keyBarFrame = 0, _keyBarTop = NaN;
        function _buildCalcKeyBar() {
            if (!calcKeyBar || calcKeyBar.childElementCount) return;
            var row = document.createElement('div');
            row.className = 'calc-key-bar-row';
            CALC_KEY_BAR_KEYS.forEach(function(key, i) {
                var b = document.createElement('button');
                b.type = 'button';
                b.tabIndex = -1;
                b.className = 'calc-key-bar-key no-haptic' + (key.cls ? ' ' + key.cls : '') + (/^\d$/.test(key.k) ? ' is-digit' : '');
                b.dataset.idx = String(i);
                b.textContent = key.label || key.k;
                if (key.act === 'AC') b.setAttribute('aria-label', 'Wyczyść');
                row.appendChild(b);
            });
            calcKeyBar.appendChild(row);
            // Fokus zostaje w polu (klawiatura systemu się nie chowa): blokujemy mousedown,
            // NIE touchstart — tamto zablokowałoby przewijanie rzędu palcem.
            calcKeyBar.addEventListener('mousedown', function(e) { e.preventDefault(); });
            calcKeyBar.addEventListener('click', function(e) {
                var b = e.target.closest('.calc-key-bar-key');
                if (!b) return;
                var key = CALC_KEY_BAR_KEYS[+b.dataset.idx];
                if (!key) return;
                hapticTap(8);
                if (key.act) { handleCalcAction(key.act); return; }
                if (STATE.calc.justEvaluated && /^\d$/.test(key.k)) _beginFreshCalcAfterEquals();
                STATE.calc.justEvaluated = false;
                var text = key.k;
                var pos = calcExpr.selectionStart != null ? calcExpr.selectionStart : calcExpr.value.length;
                var prev = calcExpr.value.charAt(pos - 1);
                if (key.word) {
                    if (prev && !/\s/.test(prev)) text = ' ' + text;
                    text += ' ';
                }
                // bez podwójnych spacji („100 zł ” + „ + ”) i bez spacji na początku pola
                if (/^\s/.test(text) && (!prev || /\s/.test(prev))) text = text.replace(/^\s+/, '');
                insertAtCursor(calcExpr, text);
                liveEval();
            });
        }
        function _calcKeyboardOpen() {
            var vv = window.visualViewport;
            if (window.__calcKeyBarForce) return true; // testy — w przeglądarce bez okna nie ma klawiatury
            return !!vv && window.innerHeight - vv.height > 120;
        }
        function _placeCalcKeyBar() {
            if (!calcKeyBar) return;
            var floating = _calcSentence() && document.activeElement === calcExpr && _calcKeyboardOpen();
            calcKeyBar.classList.toggle('is-floating', floating);
            // Pływający pasek mieszka w <body>: przodek z transform (animacje paneli) robi z siebie
            // blok zawierający dla position:fixed i pasek lądował o wysokość nagłówka za nisko.
            if (floating && calcKeyBar.parentNode !== document.body) document.body.appendChild(calcKeyBar);
            if (!floating && _keyBarHome && calcKeyBar.parentNode === document.body) _keyBarHome.parentNode.insertBefore(calcKeyBar, _keyBarHome);
            if (!floating) {
                if (calcKeyBar.style.transform) calcKeyBar.style.transform = '';
                _keyBarTop = NaN;
                return false;
            }
            var vv = window.visualViewport;
            var h = calcKeyBar.offsetHeight || 52;
            var top = vv ? vv.offsetTop + vv.height - h : window.innerHeight - h;
            if (top !== _keyBarTop) {
                _keyBarTop = top;
                calcKeyBar.style.transform = 'translate3d(0,' + Math.round(top) + 'px,0)';
            }
            return true;
        }
        function _watchCalcKeyBar() {
            _keyBarFrame = 0;
            // Klawiatura wjeżdża animacją, a iOS nie zawsze daje zdarzenie — póki pasek pływa, pilnujemy w rAF.
            if (_placeCalcKeyBar()) _keyBarFrame = requestAnimationFrame(_watchCalcKeyBar);
        }
        function _syncCalcKeyBar() {
            if (_keyBarFrame) { cancelAnimationFrame(_keyBarFrame); _keyBarFrame = 0; }
            if (_placeCalcKeyBar()) _keyBarFrame = requestAnimationFrame(_watchCalcKeyBar);
        }
        function _syncCalcLayoutToggles() {
            var on = _calcSentence();
            document.querySelectorAll('.calc-layout-toggle').forEach(function(b) {
                var icon = on ? 'keypad' : 'text-cursor';
                var label = on ? 'Klawisze' : (b.classList.contains('calc-layout-toggle--tools') ? 'Zdanie' : 'Tryb zdania');
                b.innerHTML = '<svg class="ui-icon" aria-hidden="true"><use href="#i-' + icon + '"/></svg><span>' + label + '</span>';
                b.setAttribute('aria-pressed', on ? 'true' : 'false');
                b.title = on ? 'Wróć do klasycznych klawiszy' : 'Tryb „zdanie najpierw”: duże pole, wynik z rozpisaniem, pasek skrótów';
            });
        }
        function applyCalcLayout() {
            var on = _calcSentence();
            document.body.classList.toggle('calc-sentence', on);
            if (on) _buildCalcKeyBar();
            _syncCalcLayoutToggles();
            _calcExplainKey = ''; // przerysuj rozpisanie (na telefonie w tym trybie widać je wprost)
            renderCalcTape();
            fitCalcLayout();
            liveEval();
            _syncCalcKeyBar();
        }
        function setCalcLayout(mode) {
            STATE.settings.calcLayout = mode === 'sentence' ? 'sentence' : 'keypad';
            if (settingCalcLayout) settingCalcLayout.value = STATE.settings.calcLayout;
            saveSettings();
            applyCalcLayout();
            if (_calcSentence() && !window.matchMedia('(pointer: coarse)').matches && calcExpr) calcExpr.focus();
        }
        document.querySelectorAll('.calc-layout-toggle').forEach(function(b) {
            b.addEventListener('click', function() { setCalcLayout(_calcSentence() ? 'keypad' : 'sentence'); });
        });
        if (calcExpr) {
            calcExpr.addEventListener('focus', function() { setTimeout(_syncCalcKeyBar, 0); });
            calcExpr.addEventListener('blur', function() { setTimeout(_syncCalcKeyBar, 0); });
        }
        // klawiatura wjeżdża PO focusie — dopiero resize visualViewport mówi, że jest otwarta
        if (window.visualViewport) window.visualViewport.addEventListener('resize', function() { if (_calcSentence()) _syncCalcKeyBar(); });

        /* ── Faza 3: taśma historii (tryb zdania) ─────────────────────────────────
           Ostatnie obliczenia nad polem, jak w notatniku: najstarsze u góry, najnowsze tuż nad
           polem. Dotknięcie działania = wróć do działania, dotknięcie wyniku = użyj wyniku
           (ta sama logika co w szufladzie Historii). „Zapisz jako notatkę” = nowa notatka
           z działaniami (notatnik sam je przeliczy). */
        var CALC_TAPE_MAX = 8;
        var calcTape = $('#calcTape');
        function _splitHistEntry(text) {
            var parts = String(text || '').split(' = ');
            return { expr: parts[0] || '', result: parts.length > 1 ? parts.slice(1).join(' = ') : '' };
        }
        function _reuseHistoryPart(exprPart, resultPart, onExpr) {
            var reuse = (onExpr && exprPart) ? { text: exprPart, isResult: false } : _historyReusableText(resultPart, exprPart);
            if (!reuse) return false;
            calcExpr.value = reuse.text;
            STATE.calc.justEvaluated = !!reuse.isResult;
            if (reuse.isResult) {
                var n = parseFloat(reuse.text);
                if (/^-?\d+$/.test(reuse.text) && reuse.text.replace('-', '').length > 15) STATE.calc.ans = reuse.text;
                else if (isFinite(n)) STATE.calc.ans = n;
            }
            try { calcExpr.setSelectionRange(calcExpr.value.length, calcExpr.value.length); } catch (e) {}
            liveEval();
            return reuse;
        }
        function renderCalcTape() {
            if (!calcTape) return;
            var on = _calcSentence() && STATE.history && STATE.history.length;
            if (!on) { calcTape.hidden = true; calcTape.textContent = ''; return; }
            var recent = STATE.history.slice(0, CALC_TAPE_MAX).reverse(); // chronologicznie
            var frag = document.createDocumentFragment();
            var head = document.createElement('div');
            head.className = 'calc-tape-head';
            var lab = document.createElement('span');
            lab.textContent = 'Ostatnie obliczenia';
            var save = document.createElement('button');
            save.type = 'button';
            save.className = 'calc-tape-save no-haptic';
            save.innerHTML = '<svg class="ui-icon" aria-hidden="true"><use href="#i-save"/></svg><span>Zapisz jako notatkę</span>';
            save.addEventListener('click', saveTapeAsNote);
            head.appendChild(lab);
            head.appendChild(save);
            frag.appendChild(head);
            recent.forEach(function(item) {
                var p = _splitHistEntry(item.text);
                var row = document.createElement('div');
                row.className = 'calc-tape-row';
                var be = document.createElement('button');
                be.type = 'button';
                be.className = 'calc-tape-expr';
                be.textContent = p.expr;
                be.setAttribute('aria-label', 'Wróć do działania: ' + p.expr);
                be.addEventListener('click', function() { _reuseHistoryPart(p.expr, p.result, true); });
                var br = document.createElement('button');
                br.type = 'button';
                br.className = 'calc-tape-res';
                br.textContent = p.result;
                br.setAttribute('aria-label', 'Użyj wyniku: ' + p.result);
                br.addEventListener('click', function() { _reuseHistoryPart(p.expr, p.result, false); });
                row.appendChild(be);
                row.appendChild(br);
                frag.appendChild(row);
            });
            calcTape.textContent = '';
            calcTape.appendChild(frag);
            calcTape.hidden = false;
            calcTape.scrollTop = calcTape.scrollHeight; // najnowsze przy polu
        }
        function saveTapeAsNote() {
            var recent = STATE.history.slice(0, CALC_TAPE_MAX).reverse();
            var lines = recent.map(function(it) { return _splitHistEntry(it.text).expr; }).filter(Boolean);
            if (!lines.length) return;
            var d = new Date();
            var pad = function(n) { return (n < 10 ? '0' : '') + n; };
            // „# …” = nagłówek sekcji → nie liczy się (bez tego „12:58” w tytule dawało wynik „58”)
            var title = '# Obliczenia ' + d.getDate() + '.' + pad(d.getMonth() + 1) + ', ' + pad(d.getHours()) + ':' + pad(d.getMinutes());
            if (typeof _npStashCurrent === 'function' && document.body.classList.contains('notepad-open')) _npStashCurrent();
            var note = { id: _npNewId(), text: [title].concat(lines).join('\n'), updatedAt: Date.now() };
            _npNotes.unshift(note);
            _npCurrentId = note.id;
            flushNotepadPersist(true);
            openNotepad();
            showToast('Zapisano ' + lines.length + (lines.length === 1 ? ' obliczenie' : (lines.length < 5 ? ' obliczenia' : ' obliczeń')) + ' w notatce', 'success');
        }

        /* ── Faza 3: dolna nawigacja (telefon) ─────────────────────────────────── */
        var bottomNav = $('#bottomNav');
        var toolsSheet = $('#toolsSheet');
        function _syncBottomNav() {
            if (!bottomNav) return;
            var tab = STATE.activeTab || 'calculator';
            var notesOpen = document.body.classList.contains('notepad-open');
            var which = notesOpen ? 'notes' : (tab === 'calculator' ? 'calc' : 'tools');
            // Bez górnych zakładek (telefon) podtytuł nagłówka mówi, gdzie jesteś.
            var sub = document.querySelector('.app-header .subtitle');
            if (sub) {
                if (!sub.dataset.tagline) sub.dataset.tagline = sub.textContent;
                var names = { komenda: 'Komenda · wykresy i podziały', warsztat: 'Warsztat · przeliczniki', constants: 'Moje stałe · wartości i jednostki', podrecznik: 'Podręcznik · wzory i działy' };
                sub.textContent = (window.innerWidth < 640 && names[tab]) ? names[tab] : sub.dataset.tagline;
            }
            bottomNav.querySelectorAll('.bottom-nav-btn').forEach(function(b) {
                var on = b.getAttribute('data-nav') === which;
                b.classList.toggle('is-active', on);
                if (on) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current');
            });
        }
        function closeToolsSheet() {
            if (!toolsSheet || toolsSheet.hidden) return;
            toolsSheet.hidden = true;
            var tb = bottomNav && bottomNav.querySelector('[data-nav="tools"]');
            if (tb) tb.setAttribute('aria-expanded', 'false');
        }
        function openToolsSheet() {
            if (!toolsSheet) return;
            toolsSheet.querySelectorAll('.tools-sheet-item').forEach(function(it) {
                it.classList.toggle('is-active', it.getAttribute('data-tab') === STATE.activeTab);
            });
            toolsSheet.hidden = false;
            var tb = bottomNav && bottomNav.querySelector('[data-nav="tools"]');
            if (tb) tb.setAttribute('aria-expanded', 'true');
        }
        if (bottomNav) {
            bottomNav.addEventListener('click', function(e) {
                var b = e.target.closest('.bottom-nav-btn');
                if (!b) return;
                var nav = b.getAttribute('data-nav');
                if (nav === 'tools') {
                    if (toolsSheet && !toolsSheet.hidden) closeToolsSheet(); else openToolsSheet();
                    return;
                }
                closeToolsSheet();
                if (nav === 'calc') {
                    if (document.body.classList.contains('notepad-open')) closeNotepad();
                    switchTab('calculator');
                } else if (nav === 'notes') {
                    openNotepad();
                }
                _syncBottomNav();
            });
        }
        if (toolsSheet) {
            toolsSheet.addEventListener('click', function(e) {
                var it = e.target.closest('.tools-sheet-item');
                if (!it) return;
                closeToolsSheet();
                if (document.body.classList.contains('notepad-open')) closeNotepad(); // Narzędzia z ekranu Notatek
                switchTab(it.getAttribute('data-tab'));
                _syncBottomNav();
            });
        }
        document.addEventListener('pointerdown', function(e) {
            if (!toolsSheet || toolsSheet.hidden) return;
            if (e.target.closest('#toolsSheet, #bottomNav')) return;
            closeToolsSheet();
        }, true);
        document.addEventListener('keydown', function(e) { if (e.key === 'Escape') closeToolsSheet(); });
        // Klawiatura ekranowa otwarta → chowamy dolny pasek (zjadałby miejsce nad klawiaturą na Androidzie).
        // iOS: visualViewport kurczy się wiarygodnie, więc liczy się TYLKO on. Sam fokus nie
        // znaczy, że klawiatura jest (fokus poza gestem, klawiatura sprzętowa iPada) — wtedy
        // pasek zostaje. Fallback „fokus w polu na dotyku” zostaje dla Androida (resizes-content).
        var _kbIsIOS = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
        function _syncKbOpen() {
            var vv = window.visualViewport;
            var open = !!vv && (window.innerHeight - vv.height > 120);
            var ae = document.activeElement;
            var typing = ae && (ae.tagName === 'TEXTAREA' || (ae.tagName === 'INPUT' && !/^(button|checkbox|radio|range|submit)$/i.test(ae.type)));
            var was = document.body.classList.contains('kb-open');
            document.body.classList.toggle('kb-open', !!(open || (!_kbIsIOS && typing && window.matchMedia('(pointer: coarse)').matches)));
            if (was !== document.body.classList.contains('kb-open') && typeof _npSyncViewport === 'function') _npSyncViewport(); // pasek znika/wraca → wysokość ekranu Notatek
        }
        if (window.visualViewport) window.visualViewport.addEventListener('resize', _syncKbOpen);
        document.addEventListener('focusin', function() { setTimeout(_syncKbOpen, 0); });
        document.addEventListener('focusout', function() { setTimeout(_syncKbOpen, 50); });

        // Pusty ekran: przykłady w kategoriach — panel „Spróbuj" (≥1024) i pasek w miejscu „0".
        function renderCalcStart() {
            var cats = (window.MATM0_HINT && window.MATM0_HINT.START_CATEGORIES) || [];
            if (!cats.length) return;
            function icon(name) {
                var svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
                svg.setAttribute('class', 'ui-icon');
                svg.setAttribute('aria-hidden', 'true');
                var use = document.createElementNS('http://www.w3.org/2000/svg', 'use');
                use.setAttribute('href', '#i-' + name);
                svg.appendChild(use);
                return svg;
            }
            function chipBtn(expr, cls) {
                var b = document.createElement('button');
                b.type = 'button';
                b.className = cls;
                b.setAttribute('data-expr', expr);
                b.textContent = expr;
                return b;
            }
            var wide = $('#calcExamplesChips');
            if (wide) {
                wide.textContent = '';
                cats.forEach(function(cat) {
                    var group = document.createElement('div');
                    group.className = 'calc-examples-group';
                    var head = document.createElement('p');
                    head.className = 'calc-examples-cat';
                    head.appendChild(icon(cat.icon));
                    head.appendChild(document.createTextNode(cat.label));
                    group.appendChild(head);
                    cat.examples.forEach(function(ex) { group.appendChild(chipBtn(ex, 'calc-example-chip')); });
                    wide.appendChild(group);
                });
            }
            if (calcStart) {
                calcStart.textContent = '';
                var track = document.createElement('div');
                track.className = 'calc-start-track';
                cats.forEach(function(cat) {
                    var lab = document.createElement('span');
                    lab.className = 'calc-start-cat';
                    lab.title = cat.label;
                    lab.appendChild(icon(cat.icon));
                    track.appendChild(lab);
                    cat.examples.forEach(function(ex) { track.appendChild(chipBtn(ex, 'calc-start-chip')); });
                });
                calcStart.appendChild(track);
            }
        }
        // Warsztat — wyszukiwarka przeliczników. Dopasowanie po słowach (bez polskich znaków):
        // tytuł + data-ws-keywords + etykiety pól. Każde słowo zapytania musi pasować (AND).
        // Sekcja bez trafień chowa też swój nagłówek; jedno trafienie rozwija się samo.
        function _wsFold(t) {
            return String(t || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/ł/g, 'l');
        }
        function filterWarsztat(query) {
            var panel = $('#panel-warsztat');
            if (!panel) return 0;
            var words = _wsFold(query).split(/\s+/).filter(Boolean);
            var tools = panel.querySelectorAll('details.section-panel');
            var shown = [];
            tools.forEach(function(d) {
                if (!d._wsHay) {
                    var sum = d.querySelector('summary');
                    var labels = Array.prototype.map.call(d.querySelectorAll('label'), function(l) { return l.textContent; }).join(' ');
                    d._wsHay = _wsFold((sum ? sum.textContent : '') + ' ' + (d.getAttribute('data-ws-keywords') || '') + ' ' + labels);
                }
                var ok = words.every(function(w) { return d._wsHay.indexOf(w) >= 0; });
                d.hidden = !ok;
                if (ok) shown.push(d);
            });
            panel.querySelectorAll('.ws-section-title').forEach(function(h) {
                var any = false;
                for (var el = h.nextElementSibling; el && !el.classList.contains('ws-section-title'); el = el.nextElementSibling) {
                    if (el.matches('details.section-panel') && !el.hidden) { any = true; break; }
                }
                h.hidden = !any;
            });
            if (words.length && shown.length === 1) shown[0].open = true;
            var empty = $('#wsSearchEmpty');
            if (empty) empty.hidden = !(words.length && !shown.length);
            return shown.length;
        }
        (function bindWarsztatSearch() {
            var inp = $('#wsSearch');
            if (!inp) return;
            inp.addEventListener('input', function() { filterWarsztat(inp.value); });
            inp.addEventListener('keydown', function(e) {
                if (e.key === 'Escape' && inp.value) { inp.value = ''; filterWarsztat(''); e.stopPropagation(); }
            });
        })();

        function bindCalcExampleChips() {
            renderCalcStart();
            document.querySelectorAll('.calc-example-chip, .calc-start-chip').forEach(function(chip) {
                chip.addEventListener('click', function() {
                    var expr = chip.getAttribute('data-expr') || '';
                    if (!expr) return;
                    calcExpr.value = expr;
                    STATE.calc.justEvaluated = false;
                    calcExpr.setSelectionRange(expr.length, expr.length);
                    liveEval();
                    calcExpr.focus();
                });
            });
        }

        var graphCmdModeLabel = graphCmdModeBadge ? graphCmdModeBadge.querySelector('.mode-label') : null;

        function graphModeLabelFromParsed(parsed) {
            if (!parsed || !parsed.length) return 'Tryb: pusty';
            if (parsed.length > 1) return 'Tryb: wieloseria ' + parsed.length + '×';
            switch (parsed[0].type) {
                case 'geometry': return 'Tryb: geometria 2D';
                case 'division': return 'Tryb: podział osi';
                default: return 'Tryb: funkcja';
            }
        }

        function updateGraphCmdBadge(raw) {
            var active = false;
            var label = 'Tryb: pusty';
            if (raw.length > 0) {
                try {
                    var parsed = parseCommandSeries(raw);
                    active = parsed.length > 0;
                    label = graphModeLabelFromParsed(parsed);
                } catch(e) {
                    active = false;
                    label = 'Tryb: komenda niekompletna…';
                }
            }
            graphCommand.classList.toggle('cmd-active', active);
            if (graphCmdModeBadge) graphCmdModeBadge.classList.toggle('cmd-active', active);
            if (graphCmdModeLabel) graphCmdModeLabel.textContent = label;
            refreshCmdHL();
            refreshCmdSyntaxHint();
        }

        // [PL] Live podpowiedź składni (jak w Excelu/Google Sheets): w trakcie pisania
        // pokazuje wzór komendy lub aktualnie wpisywanego parametru pod polem. Sygnatury są
        // statyczne (nasze, bezpieczne do wstrzyknięcia) — nie wstawiamy tu tekstu użytkownika.
        var graphCmdSyntaxEl = document.getElementById('graphCmdSyntax');
        var CMD_SIGNATURES = [
            { test: /^f\s*\(|^y\s*=/, head: 'f(x)=', sig: 'f(x)=<b>wyrażenie</b>', desc: 'wykres funkcji. Działa: + − * / ^, sin cos tan sqrt abs log ln exp, stałe π e.' },
            { test: /^(kamera|widok|fov|pole|stozek|sto[zż]ek)/, head: 'kamera', sig: 'kamera=<b>x;y[;z]</b> ,, kąt=<b>H[;V]</b> ,, zasięg=<b>Z</b> ,, [cel=x;y;z | azymut=A[;V] | kierunek=A[;V] | krawędźL=x;y | krawędźP=x;y] ,, [pochył=P] ,, [na=D1;D2]', desc: 'pole widzenia. z = wysokość, V = pionowy FOV. Skrót pozycyjny: kamera=x;y;z;kąt;zasięg. Kąt z optyki: ogniskowa= + matryca=.' },
            { test: /^(siatka|grid)/, head: 'siatka', sig: 'siatka=<b>WxH</b> ,, co=<b>dx x dy</b> ,, [ox= ,, oy=]', desc: 'siatka punktów w polu W×H (dx, dy = odstępy).' },
            { test: /^(rect|prostokat)/, head: 'rect', sig: 'rect=<b>WxH</b> ,, [ox= ,, oy= ,, label=]', desc: 'prostokąt; lewy dolny róg w 0;0.' },
            { test: /^(okrag|kolo|circle|okr[aą]g|ko[lł]o)/, head: 'okrag', sig: 'okrag=<b>R</b> ,, [ox= ,, oy=]', desc: 'okrąg o promieniu R, środek w 0;0.' },
            { test: /^(wielokat|wielok[aą]t|poly|figura)/, head: 'wielokat', sig: 'wielokat=<b>N;R</b>  |  wielokat=<b>x;y/x;y/…</b>', desc: 'foremny (N boków, promień R) lub nieforemny (lista wierzchołków przez /).' },
            { test: /^(trojkat|tr[oó]jk[aą]t|triangle)/, head: 'trojkat', sig: 'trojkat=<b>x;y/x;y/x;y</b>', desc: '3 wierzchołki → boki, kąty, pole, obwód.' },
            { test: /^(pitagoras|pythagoras)/, head: 'pitagoras', sig: 'pitagoras=<b>a;b</b>', desc: 'przyprostokątne a;b → przeciwprostokątna c.' },
            { test: /^(punkt|p)\s*=/, head: 'punkt', sig: 'punkt=<b>x;y</b> ,, [label=T ,, r=P ,, z=H]', desc: 'punkt 2D w (x;y).' },
            { test: /^x\s*\(|^[xy]\s*=/, head: 'oś / podział', sig: '<b>x=L/N</b>  |  x=L ,, co=<b>S</b> ,, [m=A/B ,, @edges ,, u=mm]', desc: 'podział osi: L = długość, N = liczba punktów, co = odstęp.' },
        ];
        var PARAM_ALIASES = {
            hfov: 'kąt', kat: 'kąt', katxy: 'kątxy', kat_poziomy: 'kątxy', 'kąt_poziomy': 'kątxy', kat_poz: 'kątxy', 'kąt_poz': 'kątxy',
            vfov: 'kątz', katz: 'kątz', pion: 'kątz', kat_pionowy: 'kątz', 'kąt_pionowy': 'kątz', kat_pion: 'kątz', 'kąt_pion': 'kątz', fovv: 'kątz', fov_v: 'kątz',
            fov: 'kąt', fov_h: 'kąt', angle: 'kąt',
            range: 'zasięg', zasieg: 'zasięg', tilt: 'pochył', pochyl: 'pochył', pochylenie: 'pochył', spad: 'pochył', 'spąd': 'pochył',
            wys: 'z', wysokosc: 'z', 'wysokość': 'z', h: 'z', target: 'cel', patrz: 'cel', bearing: 'azymut', kompas: 'azymut', dir: 'kierunek', kat_kier: 'kierunek',
            krawedzl: 'krawędźL', 'krawędźl': 'krawędźL', lewy: 'krawędźL', lewa: 'krawędźL', brzegl: 'krawędźL', rogl: 'krawędźL', left: 'krawędźL', edgel: 'krawędźL',
            krawedzp: 'krawędźP', 'krawędźp': 'krawędźP', prawy: 'krawędźP', prawa: 'krawędźP', brzegp: 'krawędźP', rogp: 'krawędźP', right: 'krawędźP', edger: 'krawędźP',
            ognisk: 'ogniskowa', ogn: 'ogniskowa', focal: 'ogniskowa', matrica: 'matryca', sensor: 'matryca', przetwornik: 'matryca', ccd: 'matryca', cmos: 'matryca',
            opis: 'label', nazwa: 'label', step: 'co', krok: 'co', every: 'co', odstep: 'co', co_x: 'co', margin: 'm', margines: 'm',
            przy: 'na', odl: 'na', dystans: 'na',
            x0: 'ox', od_x: 'ox', y0: 'oy', od_y: 'oy',
            unit: 'u', jednostka: 'u', dia: 'r', fi: 'r', 'ø': 'r',
            zero: 'origin', offset: 'origin', od: 'origin', ms: 'origin', start: 'origin', me: 'origin', end: 'origin',
        };
        var PARAM_SIGNATURES = {
            'cel':      { sig: 'cel=<b>x;y[;z]</b>', desc: 'wyceluj kamerę w punkt; z = wysokość celu.' },
            'azymut':   { sig: 'azymut=<b>A[;V]</b>', desc: 'A = kompas (0=płn., zgodnie z zegarem), V = pion (+ w górę).' },
            'kierunek': { sig: 'kierunek=<b>A[;V]</b>', desc: 'A = matematyczny (0=prawo, przeciwnie do zegara), V = pion (+ w górę).' },
            'krawędźL': { sig: 'krawędźL=<b>x;y</b>', desc: 'przypnij LEWY brzeg FOV do punktu (alias edgeL). Płasko: dolicza oś. Z z= i kąt=H;V: traktuje punkt jak bliski narożnik na ziemi i wylicza azymut, pochył ORAZ cel= (pokazany na rysunku).' },
            'krawędźP': { sig: 'krawędźP=<b>x;y</b>', desc: 'przypnij PRAWY brzeg FOV do punktu (alias edgeR). Płasko: dolicza oś. Z z= i kąt=H;V: traktuje punkt jak bliski narożnik na ziemi i wylicza azymut, pochył ORAZ cel= (pokazany na rysunku).' },
            'ogniskowa': { sig: 'ogniskowa=<b>mm</b>', desc: 'kąt z optyki: w parze z matryca= liczy FOV = 2·atan(wymiar/(2·f)). Bez matryca= zakłada pełną klatkę 36×24.' },
            'matryca': { sig: 'matryca=<b>W[;H]</b>', desc: 'wymiary matrycy w mm (szer.;wys.) do trybu „z ogniskowej". Alias: sensor, przetwornik.' },
            'kąt':      { sig: 'kąt=<b>H[;V]</b>', desc: 'H = poziomy FOV, V = pionowy (skrót zamiast kątZ).' },
            'kątxy':    { sig: 'kątXY=<b>H</b>', desc: 'poziomy FOV (płaszczyzna XY).' },
            'kątz':     { sig: 'kątZ=<b>V</b>', desc: 'pionowy FOV (oś Z) — potrzebny do rzutu na ziemię.' },
            'zasięg':   { sig: 'zasięg=<b>Z</b>', desc: 'zasięg widzenia (promień).' },
            'pochył':   { sig: 'pochył=<b>P</b>', desc: 'pochylenie w dół (0=poziomo, 90=prosto w dół).' },
            'na':       { sig: 'na=<b>D1[;D2;D3]</b>', desc: 'poprzeczne linie granic na podanych odległościach.' },
            'z':        { sig: 'z=<b>H</b>', desc: 'wysokość montażu nad ziemią (alias: wys, h).' },
            'co':       { sig: 'co=<b>S</b> | <b>S1;S2</b> | <b>dx x dy</b>', desc: 'odstęp: stały, naprzemienny lub siatka.' },
            'm':        { sig: 'm=<b>A/B</b>', desc: 'margines: A od początku, B od końca.' },
            'label':    { sig: 'label=<b>T</b>', desc: 'podpis serii/figury (opis/nazwa).' },
            'ox':       { sig: 'ox=<b>A</b>', desc: 'przesunięcie figury w poziomie (od 0;0). Alias: x0, od_x.' },
            'oy':       { sig: 'oy=<b>B</b>', desc: 'przesunięcie figury w pionie (od 0;0). Alias: y0, od_y.' },
            'r':        { sig: 'r=<b>P</b>', desc: 'promień kółka punktu / rozmiar znacznika. Alias: dia, fi, ø.' },
            'u':        { sig: 'u=<b>mm | cm | m</b>', desc: 'jednostka pokazywana w wynikach.' },
            'origin':   { sig: 'origin=<b>Z</b>', desc: 'wartość punktu zerowego osi. Alias: zero, offset, od.' },
        };
        // Konteksty: ten sam zapis znaczy co innego zależnie od komendy.
        // (np. w kamerze 'r' = zasięg, gdzie indziej = promień punktu).
        var PARAM_CONTEXT = {
            kamera: { r: 'zasięg', d: 'zasięg', 'długość': 'zasięg', dlugosc: 'zasięg' },
        };
        // Znajduje przedziały [start,end) rozdzielone wzorcem `re` (z zachowaniem offsetów w `text`).
        function splitRanges(text, re) {
            var ranges = [], last = 0, m;
            re.lastIndex = 0;
            while ((m = re.exec(text))) { ranges.push([last, m.index]); last = m.index + m[0].length; }
            ranges.push([last, text.length]);
            return ranges;
        }
        // Który przedział obejmuje kursor (caret); domyślnie ostatni.
        function rangeAtCaret(ranges, caret) {
            for (var i = 0; i < ranges.length; i++) {
                if (caret >= ranges[i][0] && caret <= ranges[i][1]) return { r: ranges[i], i: i };
            }
            return { r: ranges[ranges.length - 1], i: ranges.length - 1 };
        }
        // Sygnatura komendy/parametru — ŚWIADOMA KURSORA: bierze serię (;;) i parametr (,, |),
        // w którym aktualnie stoi caret, a nie zawsze ostatni.
        function cmdSyntaxFor(raw, caret) {
            if (!raw || !raw.trim()) return null;
            if (caret == null || caret < 0 || caret > raw.length) caret = raw.length;
            // 1) seria pod kursorem
            var sr = rangeAtCaret(splitRanges(raw, /;;/g), caret).r;
            var seriesText = raw.slice(sr[0], sr[1]);
            var caretInSeries = caret - sr[0];
            // 2) parametr pod kursorem w tej serii
            var segRanges = splitRanges(seriesText, /,,|\|/g);
            var hit = rangeAtCaret(segRanges, caretInSeries);
            var headSeg = seriesText.slice(segRanges[0][0], segRanges[0][1]).trim().toLowerCase();
            // Komenda-głowa tej serii (do okruszka „komenda › parametr" i fallbacku).
            var cmd = null;
            for (var i = 0; i < CMD_SIGNATURES.length; i++) {
                if (CMD_SIGNATURES[i].test.test(headSeg)) { cmd = CMD_SIGNATURES[i]; break; }
            }
            // 3) caret w dalszym parametrze (nie w głowie) → sygnatura tego parametru
            if (hit.i > 0) {
                var curKey = seriesText.slice(hit.r[0], hit.r[1]).trim().toLowerCase().split('=')[0].trim();
                if (curKey) {
                    // kontekst komendy potrafi przemapować (np. w kamerze r = zasięg)
                    var ctx = cmd && PARAM_CONTEXT[cmd.head];
                    var key = (ctx && ctx[curKey]) || PARAM_ALIASES[curKey] || curKey;
                    var bc = cmd ? cmd.head + ' › ' + key : key;          // okruszek
                    if (PARAM_SIGNATURES[key]) return { head: bc, sig: PARAM_SIGNATURES[key].sig, desc: PARAM_SIGNATURES[key].desc };
                    // nieznany parametr — pokaż komendę z notką, żeby user wiedział, że literówka/brak
                    if (cmd) return { head: cmd.head + ' › ' + curKey, sig: cmd.sig, desc: 'Parametr „' + curKey + '" — nierozpoznany lub bez osobnej podpowiedzi. ' + cmd.desc };
                }
            }
            // 4) inaczej (caret w głowie) → sygnatura komendy
            return cmd;
        }
        function refreshCmdSyntaxHint() {
            if (!graphCmdSyntaxEl) return;
            var info = null;
            try {
                var caret = (document.activeElement === graphCommand) ? graphCommand.selectionStart : null;
                info = cmdSyntaxFor(graphCommand.value, caret);
            } catch (e) { info = null; }
            if (!info) { graphCmdSyntaxEl.hidden = true; graphCmdSyntaxEl.innerHTML = ''; return; }
            // Kontekstowa legenda zapisu — tylko gdy w sygnaturze są symbole, które wymagają wyjaśnienia.
            var leg = [];
            if (/\[/.test(info.sig)) leg.push('[ ] = opcjonalne');
            if (/\|/.test(info.sig)) leg.push('| = albo');
            if (/;/.test(info.sig)) leg.push('; oddziela liczby (przecinek = ułamek)');
            graphCmdSyntaxEl.hidden = false;
            graphCmdSyntaxEl.innerHTML = '<span class="cs-head">' + info.head + '</span>'
                + '<span class="cs-sig">' + info.sig + '</span>'
                + (info.desc ? '<span class="cs-desc">' + info.desc + '</span>' : '')
                + (leg.length ? '<span class="cs-legend">' + leg.join(' · ') + '</span>' : '');
        }

        // [EN] Koloryzacja składni w polu komendy — podświetla separatory (;; serie,
        // ,, oraz | parametry) i znak =, żeby od razu było widać rozgraniczniki. Warstwa
        // .cmd-hl leży pod przezroczystą textareą; tekst budujemy jednym przebiegiem regex
        // (bez ponownego skanowania wstawionego HTML).
        // Podświetla nazwy zdefiniowanych stałych w polu komendy osobnym tokenem .cmd-const,
        // żeby było widać, że „belka"/„vat" są rozpoznane jako Twoje stałe. Działa na już
        // zescapowanym tekście serii; granice słowa odporne na polskie znaki (jak w resolverach).
        function highlightCmdConstants(escSegment) {
            var cs = STATE.constants;
            if (!cs || !cs.length) return escSegment;
            var names = cs.map(function(c) { return c.name; }).filter(Boolean)
                .sort(function(a, b) { return b.length - a.length; })
                .map(function(n) { return n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); });
            if (!names.length) return escSegment;
            var re = new RegExp('(^|[^\\p{L}\\p{N}_])(' + names.join('|') + ')(?![\\p{L}\\p{N}_])', 'giu');
            return escSegment.replace(re, function(_m, pre, name) {
                return pre + '<span class="cmd-const">' + name + '</span>';
            });
        }

        function refreshCmdHL() {
            if (!graphCommandHL || !graphCommand) return;
            var text = graphCommand.value;
            var esc = text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
            var parts = esc.split(/(;;)/);           // [seria0, ';;', seria1, ';;', …]
            var hasMulti = parts.length > 1;         // pas serii tylko gdy jest wiele serii
            var serIdx = 0;
            graphCommandHL.innerHTML = parts.map(function(part) {
                if (part === ';;') return '<span class="sep-series">;;</span>';
                // najpierw stałe (na czystym tekście), potem separatory — kolejność chroni przed
                // wstrzykiwaniem znaczników w już wstawione <span>.
                var inner = highlightCmdConstants(part).replace(/(,,|\|)/g, '<span class="sep">$1</span>');
                var cls = 'ser' + (serIdx % 6) + (hasMulti ? ' band' : '');
                serIdx++;
                return '<span class="' + cls + '">' + inner + '</span>';
            }).join('');
            graphCommandHL.scrollTop = graphCommand.scrollTop;
            graphCommandHL.scrollLeft = graphCommand.scrollLeft;
        }

        graphCommand.addEventListener('input', function() { updateGraphCmdBadge(graphCommand.value.trim()); });
        graphCommand.addEventListener('change', function() { updateGraphCmdBadge(graphCommand.value.trim()); });
        // Ruch kursora (klik, strzałki, zaznaczenie) — odśwież podpowiedź pod aktualną pozycją.
        ['keyup', 'click', 'select', 'focus'].forEach(function(ev) {
            graphCommand.addEventListener(ev, refreshCmdSyntaxHint);
        });
        graphCommand.addEventListener('scroll', function() {
            if (graphCommandHL) { graphCommandHL.scrollTop = graphCommand.scrollTop; graphCommandHL.scrollLeft = graphCommand.scrollLeft; }
        });
        refreshCmdHL();

        /* [PL] Własny uchwyt zmiany wysokości pola komendy — większy cel dotykowy niż
           natywny róg textarei. Pointer Events: jednolicie mysz / dotyk / pióro. */
        (function initCmdResize() {
            var grip = document.getElementById('graphCmdResize');
            if (!grip || !graphCommand) return;
            var startY = 0, startH = 0, active = false;
            function clampH(h) { return Math.max(60, Math.min(h, Math.round(window.innerHeight * 0.6))); }
            function onMove(e) {
                if (!active) return;
                graphCommand.style.height = clampH(startH + (e.clientY - startY)) + 'px';
                if (graphCommandHL) graphCommandHL.scrollTop = graphCommand.scrollTop;
                e.preventDefault();
            }
            function onUp(e) {
                active = false;
                grip.classList.remove('dragging');
                try { grip.releasePointerCapture(e.pointerId); } catch (_) {}
                window.removeEventListener('pointermove', onMove);
                window.removeEventListener('pointerup', onUp);
            }
            grip.addEventListener('pointerdown', function(e) {
                active = true;
                startY = e.clientY;
                startH = graphCommand.offsetHeight;
                grip.classList.add('dragging');
                try { grip.setPointerCapture(e.pointerId); } catch (_) {}
                window.addEventListener('pointermove', onMove);
                window.addEventListener('pointerup', onUp);
                e.preventDefault();
            });
            // A11y: strzałki góra/dół zmieniają wysokość, gdy uchwyt ma fokus.
            grip.addEventListener('keydown', function(e) {
                if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return;
                graphCommand.style.height = clampH(graphCommand.offsetHeight + (e.key === 'ArrowDown' ? 24 : -24)) + 'px';
                if (graphCommandHL) graphCommandHL.scrollTop = graphCommand.scrollTop;
                e.preventDefault();
            });
            // Dwuklik/dwa tapnięcia w uchwyt — reset do wysokości domyślnej.
            grip.addEventListener('dblclick', function() { graphCommand.style.height = ''; });
        })();

        /* [EN] Sign toggle buttons for margin inputs */
        document.addEventListener('click', function(e) {
            var btn = e.target.closest('.sign-toggle');
            if (!btn) return;
            var targetId = btn.getAttribute('data-target');
            var input = document.getElementById(targetId);
            if (!input) return;
            /* [EN] Toggle sign: tap ± to quickly swap between positive and negative */
            var raw = input.value.trim();
            if (raw === '' || raw === '-') {
                input.value = '0';
            } else if (raw.charAt(0) === '-') {
                input.value = raw.slice(1);
            } else {
                input.value = '-' + raw;
            }
            /* [EN] Trigger input event so updateEngineering() fires */
            input.dispatchEvent(new Event('input', { bubbles: true }));
            /* [EN] Refocus the input so user can keep typing */
            input.focus();
        });

        /* ============================================================
           [EN] GRAPH MODULE — functions, commands, and easy X division
           ============================================================ */
        function parseGraphNumber(value, fallback) {
            var n = parseFloat(normalizeNumberText(value));
            return isFinite(n) ? n : fallback;
        }

        // [PL] Rozdziela składowe wartości (współrzędne, listy) po ';'. Średnik jest JEDYNYM
        // separatorem składowych — dzięki temu ',' jest wolny jako przecinek dziesiętny
        // (np. cel=10,5;8 → (10.5, 8); kąt=90;55 → poziom 90, pion 55).
        function splitVals(value) {
            return String(value == null ? '' : value).split(';').map(function(t) { return t.trim(); });
        }

        // [EN] Twarda sanityzacja zakresu osi — żadne pole nie może rozwalić renderu:
        // wartości skończone i ograniczone co do wielkości (±1e9), odwrócone min/max
        // automatycznie zamieniane, a rozpiętość nigdy mniejsza niż 1e-6 (żeby mianowniki
        // w worldToScreen nie eksplodowały ani nie dzieliły przez ~0). To fundament,
        // na którym opiera się cała reszta zabezpieczeń.
        var GRAPH_AXIS_LIMIT = 1e9;
        function getGraphBounds() {
            function clampAxis(v, fb) {
                if (!isFinite(v)) return fb;
                return Math.max(-GRAPH_AXIS_LIMIT, Math.min(GRAPH_AXIS_LIMIT, v));
            }
            var xMin = clampAxis(parseGraphNumber(graphXMin.value, -10), -10);
            var xMax = clampAxis(parseGraphNumber(graphXMax.value, 10), 10);
            var yMin = clampAxis(parseGraphNumber(graphYMin.value, -10), -10);
            var yMax = clampAxis(parseGraphNumber(graphYMax.value, 10), 10);
            if (xMin > xMax) { var tx = xMin; xMin = xMax; xMax = tx; }
            if (yMin > yMax) { var ty = yMin; yMin = yMax; yMax = ty; }
            if (xMax - xMin < 1e-6) xMax = xMin + 1e-6;
            if (yMax - yMin < 1e-6) yMax = yMin + 1e-6;
            return { xMin: xMin, xMax: xMax, yMin: yMin, yMax: yMax };
        }

        // [EN] Kadr dopasowany do chmury punktów (fit-to-content): bbox + ~12% marginesu.
        // Dla zdegenerowanych przypadków (pojedynczy punkt / zerowa rozpiętość) daje sensowne
        // okno wokół. Zwraca null, gdy brak skończonych punktów.
        function fitBoundsToPoints(points) {
            var minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
            for (var i = 0; i < points.length; i++) {
                var p = points[i];
                if (!p || !isFinite(p.x) || !isFinite(p.y)) continue;
                if (p.x < minX) minX = p.x;
                if (p.x > maxX) maxX = p.x;
                if (p.y < minY) minY = p.y;
                if (p.y > maxY) maxY = p.y;
            }
            if (!isFinite(minX)) return null;
            var spanX = maxX - minX, spanY = maxY - minY;
            var padX = spanX > 0 ? spanX * 0.12 : Math.max(1, Math.abs(maxX) * 0.5);
            var padY = spanY > 0 ? spanY * 0.12 : Math.max(1, Math.abs(maxY) * 0.5);
            return { xMin: minX - padX, xMax: maxX + padX, yMin: minY - padY, yMax: maxY + padY };
        }

        // [EN] Zrównuje skalę px/jednostkę na obu osiach (okrąg = okrąg, nie elipsa).
        // Tylko POWIĘKSZA zakres osi o większej skali — nic nie przycina.
        function equalizeGraphAspect() {
            var b = getGraphBounds();
            // [EN] Proporcje liczymy z AKTUALNEGO rozmiaru canvasa (a nie ze starych
            // GRAPH_LOGICAL_W/H sprzed poprzedniego renderu) — inaczej po zmianie rozmiaru
            // (portret/fullscreen/obrót) okrąg robi się elipsą, a stożki/prostokąty się rozciągają.
            var rect = graphCanvas.getBoundingClientRect();
            var cw = Math.round(rect.width) || GRAPH_LOGICAL_W;
            var ch = Math.round(rect.height) || GRAPH_LOGICAL_H;
            var drawW = cw - 2 * GRAPH_PAD;
            var drawH = ch - 2 * GRAPH_PAD;
            if (drawW <= 0 || drawH <= 0) return;
            var xRange = b.xMax - b.xMin;
            var yRange = b.yMax - b.yMin;
            if (xRange <= 0 || yRange <= 0) return;
            var xScale = drawW / xRange;
            var yScale = drawH / yRange;
            var target = Math.min(xScale, yScale);
            var needX = drawW / target;
            var needY = drawH / target;
            if (needX > xRange + 1e-9) {
                var cx = (b.xMin + b.xMax) / 2;
                graphXMin.value = formatRawNum(cx - needX / 2);
                graphXMax.value = formatRawNum(cx + needX / 2);
            }
            if (needY > yRange + 1e-9) {
                var cy = (b.yMin + b.yMax) / 2;
                graphYMin.value = formatRawNum(cy - needY / 2);
                graphYMax.value = formatRawNum(cy + needY / 2);
            }
        }

        function graphToScreen(x, y, bounds, w, h, pad) {
            var sx = pad + ((x - bounds.xMin) / (bounds.xMax - bounds.xMin)) * (w - pad * 2);
            var sy = h - pad - ((y - bounds.yMin) / (bounds.yMax - bounds.yMin)) * (h - pad * 2);
            return { x: sx, y: sy };
        }

        function niceGridStep(range) {
            var raw = range / 8;
            var pow = Math.pow(10, Math.floor(Math.log10(raw || 1)));
            var normalized = raw / pow;
            if (normalized >= 5) return 5 * pow;
            if (normalized >= 2) return 2 * pow;
            return pow;
        }

        var GRAPH_PAD = 46;
        var GRAPH_LOGICAL_W = 900, GRAPH_LOGICAL_H = 520;
        var graphShowGrid = true;   // pasek narzędzi: siatka wł/wył (osie i liczby zostają)

        // [EN] Etykiety wizualizacji: w viewporcie świata mają STAŁĄ wielkość na ekranie
        // (graphLabelScale=1) — zoom zmienia zakres, nie skaluje bitmapy. Flaga szczegółu
        // steruje gęstością podpisów zależnie od dostępnego miejsca (ekran/mobilka/fullscreen).
        var graphLabelScale = 1;
        var showLabelDetail = true;
        var labelDetailLevel = 1;   // 0 = mniej podpisów (wąsko), 1 = normalnie, 2 = więcej (fullscreen)
        var graphLabelGap = 2;      // wymagany luz między etykietami; większy na małym canvasie = szybsze chowanie
        function computeLabelScale() {
            // [EN] Viewport świata: zoom zmienia widoczny zakres i przerysowuje wektorowo,
            // więc 1 px logiczny = 1 px CSS. Etykiety mają STAŁĄ wielkość (graphLabelScale=1)
            // i zawsze są ostre — koniec z dzieleniem fontu przez skalę CSS.
            graphLabelScale = 1;
            var fs = (typeof isGraphFsMode !== 'undefined' && isGraphFsMode);
            var compact = !fs && (typeof window !== 'undefined') &&
                ((window.matchMedia && window.matchMedia('(pointer: coarse)').matches) || window.innerWidth < 620);
            // Poziom szczegółu zależy od dostępnego miejsca (ekran), nie od zoomu:
            // pełny ekran = więcej podpisów, wąsko/mobilka = mniej (mniej tłoku).
            labelDetailLevel = fs ? 2 : (compact ? 0 : 1);
            showLabelDetail = labelDetailLevel >= 1;
            // Mało miejsca (mobilka / mały canvas) → większy wymagany luz, więc etykiety
            // szybciej się chowają zamiast nachodzić. Zoom/fullscreen → mniejszy luz, więcej pokazane.
            var tiny = (GRAPH_LOGICAL_W < 430 || GRAPH_LOGICAL_H < 330);
            graphLabelGap = (!fs && (compact || tiny)) ? 7 : 2;
        }
        function lblFont(weight, px) {
            var size = Math.max(8, Math.round(px * graphLabelScale));
            return (weight ? weight + ' ' : '') + size + 'px ' + getComputedStyle(document.body).fontFamily;
        }

        // [EN] HiDPI/retina: bufor canvasa = logiczny rozmiar × skala (devicePixelRatio
        // z lekkim supersamplingiem), a kontekst skalujemy. Dzięki temu twarde piksele
        // kodu (pad, fonty, grubości linii) pozostają logiczne, a obraz jest ostry —
        // mniej pikselozy, zwłaszcza przy zoomie CSS i dużych liczbach. Limit ×3, by nie
        // tworzyć gigantycznego bufora. Zwraca logiczne wymiary do rysowania.
        function setCanvasHiDPI(canvas, ctx) {
            canvas = canvas || graphCanvas;
            ctx = ctx || graphCtx;
            // [EN] Rozmiar logiczny = realny rozmiar CSS canvasa (responsywny — wypełnia
            // kontener). Gdy element jest ukryty (rect=0), używamy ostatniego znanego /
            // domyślnego, by nie rysować do bufora 0×0.
            var rect = canvas.getBoundingClientRect();
            var logicalW = Math.round(rect.width)  || canvas._logicalW || 900;
            var logicalH = Math.round(rect.height) || canvas._logicalH || 520;
            canvas._logicalW = logicalW;
            canvas._logicalH = logicalH;
            // Trzymaj globalne wymiary rysowania w zgodzie (czytane przez funkcje rysujące).
            if (canvas === graphCanvas) { GRAPH_LOGICAL_W = logicalW; GRAPH_LOGICAL_H = logicalH; }
            // Bufor = rozmiar logiczny × DPR (ostro na retinie). Brak supersamplingu — nie
            // skalujemy już bitmapy CSS, więc nie ma potrzeby nadpróbkowania.
            var dpr = window.devicePixelRatio || 1;
            var scale = Math.min(Math.max(dpr, 1), 2.5);
            // Limit bufora: na bardzo dużych ekranach/fullscreenie nie pozwól, by bok bufora
            // przekroczył 4096 px — inaczej rośnie zużycie pamięci GPU i pojawiają się lagi.
            var maxSide = Math.max(logicalW, logicalH) * scale;
            if (maxSide > 4096) scale *= 4096 / maxSide;
            var W = Math.round(logicalW * scale);
            var H = Math.round(logicalH * scale);
            if (canvas.width !== W || canvas.height !== H) { canvas.width = W; canvas.height = H; }
            ctx.setTransform(scale, 0, 0, scale, 0, 0);
            computeLabelScale();   // skala etykiet aktualna przed każdym malowaniem canvasa
            return { w: logicalW, h: logicalH };
        }

        function drawGraphBase(bounds) {
            refreshGraphThemeColors();
            var ctx = graphCtx;
            var dims = setCanvasHiDPI(graphCanvas, ctx);
            var w = dims.w;
            var h = dims.h;
            var pad = GRAPH_PAD;
            computeLabelScale();
            resetGraphLabels();   // nowy render → czysty rejestr boksów etykiet (anty-nakładanie)
            ctx.clearRect(0, 0, w, h);
            ctx.fillStyle = GRAPH_THEME_COLORS.paper;
            ctx.fillRect(0, 0, w, h);

            var xStepCustom = graphXStep ? parseFloat(graphXStep.value) : NaN;
            var yStepCustom = graphYStep ? parseFloat(graphYStep.value) : NaN;
            var xStep = (isFinite(xStepCustom) && xStepCustom > 0) ? xStepCustom : niceGridStep(bounds.xMax - bounds.xMin);
            var yStep = (isFinite(yStepCustom) && yStepCustom > 0) ? yStepCustom : niceGridStep(bounds.yMax - bounds.yMin);

            ctx.lineWidth = 1;
            ctx.strokeStyle = GRAPH_THEME_COLORS.grid;
            ctx.fillStyle = GRAPH_THEME_COLORS.axisText;
            ctx.font = lblFont('600', 11);
            ctx.textAlign = 'center';
            ctx.textBaseline = 'top';

            var xStart = Math.ceil(bounds.xMin / xStep) * xStep;
            for (var x = xStart; x <= bounds.xMax + xStep * 0.25; x += xStep) {
                var xs = graphToScreen(x, 0, bounds, w, h, pad).x;
                if (graphShowGrid) {
                    ctx.beginPath();
                    ctx.moveTo(xs, pad);
                    ctx.lineTo(xs, h - pad);
                    ctx.stroke();
                }
                ctx.fillText(formatNum(x), xs, h - pad + 8);
            }

            ctx.textAlign = 'right';
            ctx.textBaseline = 'middle';
            var yStart = Math.ceil(bounds.yMin / yStep) * yStep;
            for (var y = yStart; y <= bounds.yMax + yStep * 0.25; y += yStep) {
                var ys = graphToScreen(0, y, bounds, w, h, pad).y;
                if (graphShowGrid) {
                    ctx.beginPath();
                    ctx.moveTo(pad, ys);
                    ctx.lineTo(w - pad, ys);
                    ctx.stroke();
                }
                ctx.fillText(formatNum(y), pad - 8, ys);
            }

            ctx.strokeStyle = GRAPH_THEME_COLORS.axisStroke;
            ctx.lineWidth = 2;
            if (bounds.yMin <= 0 && bounds.yMax >= 0) {
                var axisY = graphToScreen(0, 0, bounds, w, h, pad).y;
                ctx.beginPath();
                ctx.moveTo(pad, axisY);
                ctx.lineTo(w - pad, axisY);
                ctx.stroke();
            }
            if (bounds.xMin <= 0 && bounds.xMax >= 0) {
                var axisX = graphToScreen(0, 0, bounds, w, h, pad).x;
                ctx.beginPath();
                ctx.moveTo(axisX, pad);
                ctx.lineTo(axisX, h - pad);
                ctx.stroke();
            }

            return pad;
        }

        function drawFunction(command, bounds) {
            var fn = compileGraphExpression(command);
            var ctx = graphCtx;
            var w = GRAPH_LOGICAL_W;
            var h = GRAPH_LOGICAL_H;
            var pad = drawGraphBase(bounds);
            var started = false;
            var samples = Math.max(300, w - pad * 2);
            var validCount = 0;

            ctx.strokeStyle = GRAPH_SERIES_COLORS[0];
            ctx.lineWidth = 3;
            ctx.beginPath();

            for (var i = 0; i <= samples; i++) {
                var x = bounds.xMin + (i / samples) * (bounds.xMax - bounds.xMin);
                var y = fn(x);
                if (!isFinite(y) || Math.abs(y) > 1e8) {
                    started = false;
                    continue;
                }
                var p = graphToScreen(x, y, bounds, w, h, pad);
                if (!started) {
                    ctx.moveTo(p.x, p.y);
                    started = true;
                } else {
                    ctx.lineTo(p.x, p.y);
                }
                validCount++;
            }
            ctx.stroke();
            return validCount;
        }

        function drawPoints(points, bounds, labelPrefix) {
            var ctx = graphCtx;
            var w = GRAPH_LOGICAL_W;
            var h = GRAPH_LOGICAL_H;
            var pad = drawGraphBase(bounds);

            ctx.fillStyle = GRAPH_THEME_COLORS.pointFill;
            ctx.strokeStyle = GRAPH_THEME_COLORS.pointStroke;
            ctx.lineWidth = 2;
            ctx.font = lblFont('700', 12);
            ctx.textAlign = 'center';
            ctx.textBaseline = 'bottom';

            points.forEach(function(pt, idx) {
                var p = graphToScreen(pt.x, pt.y, bounds, w, h, pad);
                if (p.x < pad || p.x > w - pad || p.y < pad || p.y > h - pad) return;
                var radius = pt.r || 7;
                ctx.beginPath();
                ctx.arc(p.x, p.y, radius, 0, Math.PI * 2);
                ctx.fill();
                ctx.stroke();
                ctx.fillStyle = GRAPH_THEME_COLORS.pointLabel;
                ctx.fillText((pt.label || labelPrefix || 'P') + (idx + 1), p.x, p.y - radius - 5);
                ctx.fillStyle = GRAPH_THEME_COLORS.pointFill;
            });
        }

        function splitCommandSeries(raw) {
            return String(raw || '')
                .split(/\s*;;\s*|\n+/)
                .map(function(s) { return s.trim(); })
                .filter(Boolean);
        }

        // Stała może też trzymać WYRYWEK KOMENDY (np. belka = „x=120/4 ,, @edges"). W komendach
        // podstawiamy DOSŁOWNIE (bez owijania w nawias — inaczej składnia komendy by się rozsypała),
        // z tymi samymi granicami słowa odpornymi na polskie znaki. Iteracja: stała w stałej.
        function resolveCommandConstants(raw, constants) {
            if (!constants || !constants.length) return String(raw || '');
            var result = String(raw || '');
            for (var pass = 0; pass < 5; pass++) {
                var before = result;
                constants.forEach(function(c) {
                    if (!c.name) return;
                    var escaped = c.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
                    var re = new RegExp('(^|[^\\p{L}\\p{N}_])(' + escaped + ')(?![\\p{L}\\p{N}_])', 'giu');
                    result = result.replace(re, function(_m, pre) { return pre + String(c.value); });
                });
                if (result === before) break;
            }
            return result;
        }

        function looksLikeCommand(s) {
            if (/,,|;;|@|\|/.test(s)) return true;
            try {
                return parseCommandSeries(s, true).some(function(p) { return p.type === 'geometry' || p.type === 'division'; });
            } catch (e) { return false; }
        }

        function parseCommandSeries(raw, _noConst) {
            // Rozwiń stałe-komendy PRZED podziałem na serie (stała może wstrzyknąć całą serię z „;;").
            // _noConst=true pomija rozwijanie (używane w looksLikeCommand, by uniknąć rekurencji).
            if (!_noConst) raw = resolveCommandConstants(raw, STATE.constants);
            var series = splitCommandSeries(raw);
            return series.map(function(item) {
                var geo = parseGeometryCommand(item);
                if (geo) return { type: 'geometry', raw: item, data: geo };

                var division = parseDivisionCommand(item);
                if (division) return { type: 'division', raw: item, data: division };

                return { type: 'function', raw: item, data: item };
            });
        }

        function parsePipeCommand(command) {
            var raw = String(command || '').trim();
            if (raw.indexOf('|') === -1 && raw.indexOf(',,') === -1 && !/^(?:[xy]\s*(?:\(|[:=])|\d)/i.test(raw)) return null;

            var parts = raw.split(/\s*(?:,,|\|)\s*/).map(function(part) { return part.trim(); }).filter(Boolean);
            var head = parts.shift() || '';
            var headMatch = head.match(/^(?:([xy])\s*(?:\(\s*([^)]+)\s*\))?\s*[:=]\s*)?(-?\d+(?:[.,]\d+)?)(?:\s*\/\s*(\d+))?/i);
            if (!headMatch) return null;

            var config = {
                axis: (headMatch[1] || 'x').toUpperCase(),
                name: (headMatch[2] || 'd').trim(),
                length: parseGraphNumber(headMatch[3], 0),
                count: parseInt(headMatch[4] || '0', 10),
                marginStart: 0,
                marginEnd: 0,
                mode: 'between',
                spacing: 0,
                spacings: null,
                x: 0,
                y: 0,
                r: 7,
                label: 'P',
                unit: null,
                origin: 0,
            };

            parts.forEach(function(part) {
                var p = part.trim();
                var lower = p.toLowerCase();
                var simple = lower.normalize ? lower.normalize('NFD').replace(/[\u0300-\u036f]/g, '') : lower;
                simple = simple.replace(/^\./, '@');
                var num;

                if (/^<-\s*/.test(simple)) {
                    num = parseGraphNumber(p.replace(/^<-\s*/, ''), 0);
                    config.marginStart = num;
                    return;
                }
                if (/^->\s*/.test(simple)) {
                    num = parseGraphNumber(p.replace(/^->\s*/, ''), 0);
                    config.marginEnd = num;
                    return;
                }
                if (/^(m|margin|margines)\s*=/.test(simple)) {
                    var marginRaw = p.split('=')[1] || '0';
                    var marginParts = marginRaw.split(/[/:]/);
                    config.marginStart = parseGraphNumber(marginParts[0], 0);
                    config.marginEnd = parseGraphNumber(marginParts.length > 1 ? marginParts[1] : marginParts[0], config.marginStart);
                    return;
                }
                if (/^(ms|start|left|dol)\s*=/.test(simple)) {
                    config.marginStart = parseGraphNumber(p.split('=')[1], 0);
                    return;
                }
                if (/^(me|end|right|gora)\s*=/.test(simple)) {
                    config.marginEnd = parseGraphNumber(p.split('=')[1], 0);
                    return;
                }
                if (simple === '@edges' || simple === '@krance' || simple === '@krawedzie') {
                    config.mode = 'edges';
                    return;
                }
                if (simple === '@between' || simple === '@inside' || simple === '@pole' || simple === '@center' || simple === '@srodek') {
                    config.mode = 'between';
                    return;
                }
                if (simple.indexOf('@every:') === 0) {
                    config.mode = 'fixed';
                    config.spacings = parseSpacingList(p.split(':').slice(1).join(':'));
                    config.spacing = config.spacings[0] || 0;
                    return;
                }
                if (/^(co|step|every|odstep)\s*=/.test(simple)) {
                    config.mode = 'fixed';
                    config.spacings = parseSpacingList(p.split('=').slice(1).join('='));
                    config.spacing = config.spacings[0] || 0;
                    return;
                }
                if (/^(origin|zero|offset|od)\s*=/.test(simple)) {
                    config.origin = parseGraphNumber(p.split('=')[1], 0);
                    return;
                }
                if (simple === '@centered' || simple === '@center' || simple === '@srodek') {
                    config.origin = -config.length / 2;
                    return;
                }
                if (simple.indexOf('axis=') === 0 || simple.indexOf('os=') === 0) {
                    var axisVal = simple.split('=')[1];
                    if (axisVal === 'x' || axisVal === 'y') config.axis = axisVal.toUpperCase();
                    return;
                }
                if (simple.indexOf('y=') === 0) {
                    config.y = parseGraphNumber(p.slice(2), 0);
                    return;
                }
                if (simple.indexOf('x=') === 0) {
                    config.x = parseGraphNumber(p.slice(2), 0);
                    return;
                }
                if (simple.indexOf('r=') === 0 || simple.indexOf('dia=') === 0 || simple.indexOf('fi=') === 0 || simple.indexOf('ø=') === 0) {
                    config.r = Math.max(2, parseGraphNumber(p.split('=')[1], 7));
                    return;
                }
                if (simple.indexOf('u=') === 0 || simple.indexOf('unit=') === 0 || simple.indexOf('jednostka=') === 0) {
                    var unit = p.split('=')[1].trim();
                    if (unit === 'mm' || unit === 'cm' || unit === 'm') config.unit = unit;
                    return;
                }
                if (simple.indexOf('label=') === 0 || simple.indexOf('opis=') === 0 || simple.indexOf('nazwa=') === 0) {
                    config.label = p.split('=').slice(1).join('=').trim() || 'P';
                }
            });

            if (config.length <= 0) {
                throw new Error('Komenda wymaga dodatniej długości, np. x=120/4 albo x=120 | co=20.');
            }
            if (config.mode === 'fixed') {
                if (config.spacing <= 0) {
                    throw new Error('Dla stałego odstępu dopisz co=20 albo @every:20.');
                }
                if (config.count <= 0) config.count = 1;
            } else if (config.count <= 0) {
                throw new Error('Dopisz liczbę punktów, np. x=120/4.');
            }
            return config;
        }

        function pointsFromPipeCommand(config) {
            /* Poprawka @every — jeśli podano stały odstęp a count=0, oblicz count automatycznie */
            if (config.mode === 'fixed' && config.spacing > 0 && config.count <= 0) {
                var usable = config.length - config.marginStart - config.marginEnd;
                config.count = Math.max(1, Math.floor(usable / config.spacing) + 1);
            }
            var placement = calculatePegPositions(
                config.length,
                config.count,
                config.marginStart,
                config.marginEnd,
                (config.spacings && config.spacings.length > 1) ? config.spacings : config.spacing,
                config.mode
            );
            if (placement.error) throw new Error(placement.error);
            return placement.positions.map(function(pos) {
                var shifted = pos + (config.origin || 0);
                if (config.axis === 'Y') {
                    return { x: config.x, y: shifted, r: config.r, label: config.label };
                }
                return { x: shifted, y: config.y, r: config.r, label: config.label };
            });
        }

        function commandSummary(config, points) {
            var axisName = config.axis === 'Y' ? 'Y' : 'X';
            return 'Komenda: oś ' + axisName +
                '\nTryb: ' + getPlacementModeLabel(config.mode) +
                '\nPoczątek osi: ' + formatNum(config.origin || 0) +
                '\nDługość: ' + formatNum(config.length) +
                '\nPunkty: ' + points.length;
        }

        /* ============================================================
        [EN] GRAPH 2D — Geometry command parser
        Rozpoznaje: punkt=, rect=, siatka=
        ============================================================ */
        function parseGeometryCommand(raw) {
            var str = String(raw || '').trim();
            var lower = str.toLowerCase();

            // --- punkt=x,y | label=... | r=... ---
            if (/^punkt\s*=\s*-?[\d.]/.test(lower) || /^p\s*=\s*-?[\d.]/.test(lower)) {
                var body = str.replace(/^[^=]+=/, '').trim();
                var parts = body.split(',,').map(function(s) { return s.trim(); });
                var coords = splitVals(parts[0]);
                var x = parseGraphNumber(coords[0], 0);
                var y = parseGraphNumber(coords[1] || '0', 0);
                var label = 'P'; var r = 7; var oz = 0;
                parts.slice(1).forEach(function(p) {
                    var pl = p.toLowerCase();
                    if (/^(label|opis|nazwa)=/.test(pl)) label = p.split('=').slice(1).join('=').trim();
                    if (/^r=/.test(pl)) r = Math.max(2, parseGraphNumber(p.split('=')[1], 7));
                    if (/^(z|wys|wysoko[sść]c?|wysoko[sść][cć]|h)=/.test(pl)) oz = parseGraphNumber(p.split('=')[1], 0);
                });
                return { type: 'punkt', x: x, y: y, label: label, r: r, oz: oz };
            }

            // --- rect=szerokoscxwysokosc | label=... ---
            if (/^rect\s*=/.test(lower) || /^prostokat\s*=/.test(lower)) {
                var body = str.replace(/^[^=]+=/, '').trim();
                var parts = body.split(',,').map(function(s) { return s.trim(); });
                var dims = parts[0].toLowerCase().split('x');
                var w = parseGraphNumber(dims[0], 100);
                var h = parseGraphNumber(dims[1] || dims[0], 100);
                var ox = 0; var oy = 0; var label = ''; var oz = 0;
                parts.slice(1).forEach(function(p) {
                    var pl = p.toLowerCase();
                    if (/^(label|opis|nazwa)=/.test(pl)) label = p.split('=').slice(1).join('=').trim();
                    if (/^(ox|x0|od_x)=/.test(pl)) ox = parseGraphNumber(p.split('=')[1], 0);
                    if (/^(oy|y0|od_y)=/.test(pl)) oy = parseGraphNumber(p.split('=')[1], 0);
                    if (/^(z|wys|wysoko[sść]c?|wysoko[sść][cć]|h)=/.test(pl)) oz = parseGraphNumber(p.split('=')[1], 0);
                });
                return { type: 'rect', w: w, h: h, ox: ox, oy: oy, label: label, oz: oz };
            }

            // --- siatka=szerokoscxwysokosc | co=dxdy | label=... ---
            if (/^(siatka|grid)\s*=/.test(lower)) {
                var body = str.replace(/^[^=]+=/, '').trim();
                var parts = body.split(',,').map(function(s) { return s.trim(); });
                var dims = parts[0].toLowerCase().split('x');
                var w = parseGraphNumber(dims[0], 100);
                var h = parseGraphNumber(dims[1] || dims[0], 100);
                var dx = w; var dy = h; var ox = 0; var oy = 0; var oz = 0;
                var label = 'P'; var r = 7;
                parts.slice(1).forEach(function(p) {
                    var pl = p.toLowerCase();
                    if (/^(co|step|krok|co_x)=/.test(pl)) {
                        var coVal = p.split('=')[1].toLowerCase().split('x');
                        dx = parseGraphNumber(coVal[0], w);
                        dy = parseGraphNumber(coVal[1] || coVal[0], h);
                    }
                    if (/^(label|opis|nazwa)=/.test(pl)) label = p.split('=').slice(1).join('=').trim();
                    if (/^(ox|x0)=/.test(pl)) ox = parseGraphNumber(p.split('=')[1], 0);
                    if (/^(oy|y0)=/.test(pl)) oy = parseGraphNumber(p.split('=')[1], 0);
                    if (/^r=/.test(pl)) r = Math.max(2, parseGraphNumber(p.split('=')[1], 7));
                    if (/^(z|wys|wysoko[sść]c?|wysoko[sść][cć]|h)=/.test(pl)) oz = parseGraphNumber(p.split('=')[1], 0);
                });
                return { type: 'siatka', w: w, h: h, dx: dx, dy: dy, ox: ox, oy: oy, label: label, r: r, oz: oz };
            }

            // --- okrag=R / kolo=R / circle=R [,, ox=... ,, oy=...] ---
            if (/^(okrag|kolo|circle|okr[aą]g|ko[lł]o)\s*=/.test(lower)) {
                var body = str.replace(/^[^=]+=/, '').trim();
                var parts = body.split(',,').map(function(s) { return s.trim(); });
                var r = Math.abs(parseGraphNumber(parts[0], 50));
                var ox = 0; var oy = 0; var label = ''; var oz = 0;
                parts.slice(1).forEach(function(p) {
                    var pl = p.toLowerCase();
                    if (/^(label|opis|nazwa)=/.test(pl)) label = p.split('=').slice(1).join('=').trim();
                    if (/^(ox|x0|od_x)=/.test(pl)) ox = parseGraphNumber(p.split('=')[1], 0);
                    if (/^(oy|y0|od_y)=/.test(pl)) oy = parseGraphNumber(p.split('=')[1], 0);
                    if (/^(z|wys|wysoko[sść]c?|wysoko[sść][cć]|h)=/.test(pl)) oz = parseGraphNumber(p.split('=')[1], 0);
                });
                return { type: 'okrag', r: r, ox: ox, oy: oy, label: label, oz: oz };
            }

            // --- wielokat=N,R (foremny)  LUB  wielokat=x,y/x,y/x,y (nieforemny) ---
            if (/^(wielokat|wielok[aą]t|poly|figura)\s*=/.test(lower)) {
                var body = str.replace(/^[^=]+=/, '').trim();
                var parts = body.split(',,').map(function(s) { return s.trim(); });
                var ox = 0; var oy = 0; var label = ''; var oz = 0;
                parts.slice(1).forEach(function(p) {
                    var pl = p.toLowerCase();
                    if (/^(label|opis|nazwa)=/.test(pl)) label = p.split('=').slice(1).join('=').trim();
                    if (/^(ox|x0|od_x)=/.test(pl)) ox = parseGraphNumber(p.split('=')[1], 0);
                    if (/^(oy|y0|od_y)=/.test(pl)) oy = parseGraphNumber(p.split('=')[1], 0);
                    if (/^(z|wys|wysoko[sść]c?|wysoko[sść][cć]|h)=/.test(pl)) oz = parseGraphNumber(p.split('=')[1], 0);
                });

                // Nieforemny: lista wierzchołków rozdzielona "/" (każdy jako x,y)
                if (parts[0].indexOf('/') !== -1) {
                    var vertices = parts[0].split('/').map(function(v) {
                        var c = splitVals(v);
                        return { x: parseGraphNumber(c[0], 0), y: parseGraphNumber(c[1] || '0', 0) };
                    }).filter(function(v) { return isFinite(v.x) && isFinite(v.y); });
                    if (vertices.length >= 2) {
                        return { type: 'wielokat', vertices: vertices, n: vertices.length, ox: ox, oy: oy, label: label, irregular: true, oz: oz };
                    }
                }

                // Foremny: N boków wpisany w okrąg o promieniu R
                var mainParts = splitVals(parts[0]);
                var n = Math.max(3, Math.round(parseGraphNumber(mainParts[0], 6)));
                var r = Math.abs(parseGraphNumber(mainParts[1] || '100', 100));
                return { type: 'wielokat', n: n, r: r, ox: ox, oy: oy, label: label, oz: oz };
            }

            // --- trojkat=x,y/x,y/x,y — trójkąt z 3 wierzchołków (analiza boków, kątów, pola) ---
            if (/^(trojkat|tr[oó]jk[aą]t|triangle)\s*=/.test(lower)) {
                var body = str.replace(/^[^=]+=/, '').trim();
                var parts = body.split(',,').map(function(s) { return s.trim(); });
                var ox = 0; var oy = 0; var label = ''; var oz = 0;
                parts.slice(1).forEach(function(p) {
                    var pl = p.toLowerCase();
                    if (/^(label|opis|nazwa)=/.test(pl)) label = p.split('=').slice(1).join('=').trim();
                    if (/^(ox|x0|od_x)=/.test(pl)) ox = parseGraphNumber(p.split('=')[1], 0);
                    if (/^(oy|y0|od_y)=/.test(pl)) oy = parseGraphNumber(p.split('=')[1], 0);
                    if (/^(z|wys|wysoko[sść]c?|wysoko[sść][cć]|h)=/.test(pl)) oz = parseGraphNumber(p.split('=')[1], 0);
                });
                var verts = parts[0].split('/').map(function(v) {
                    var c = splitVals(v);
                    return { x: parseGraphNumber(c[0], 0), y: parseGraphNumber(c[1] || '0', 0) };
                }).filter(function(v) { return isFinite(v.x) && isFinite(v.y); });
                if (verts.length !== 3) {
                    return { type: 'trojkat', error: 'Trójkąt wymaga dokładnie 3 wierzchołków (x;y/x;y/x;y).' };
                }
                return { type: 'trojkat', vertices: verts, ox: ox, oy: oy, label: label, oz: oz };
            }

            // --- pitagoras=a,b — trójkąt prostokątny z dwóch przyprostokątnych ---
            if (/^(pitagoras|pythagoras)\s*=/.test(lower)) {
                var body = str.replace(/^[^=]+=/, '').trim();
                var parts = body.split(',,').map(function(s) { return s.trim(); });
                var ox = 0; var oy = 0; var label = ''; var oz = 0;
                parts.slice(1).forEach(function(p) {
                    var pl = p.toLowerCase();
                    if (/^(label|opis|nazwa)=/.test(pl)) label = p.split('=').slice(1).join('=').trim();
                    if (/^(ox|x0|od_x)=/.test(pl)) ox = parseGraphNumber(p.split('=')[1], 0);
                    if (/^(oy|y0|od_y)=/.test(pl)) oy = parseGraphNumber(p.split('=')[1], 0);
                    if (/^(z|wys|wysoko[sść]c?|wysoko[sść][cć]|h)=/.test(pl)) oz = parseGraphNumber(p.split('=')[1], 0);
                });
                var legs = parts[0].split(/[;/]/);
                var a = Math.abs(parseGraphNumber(legs[0], 0));
                var b = Math.abs(parseGraphNumber(legs[1] || '0', 0));
                if (!(a > 0) || !(b > 0)) {
                    return { type: 'trojkat', error: 'Pitagoras wymaga dwóch przyprostokątnych, np. pitagoras=3;4.' };
                }
                // Wierzchołki trójkąta prostokątnego: kąt prosty w (0,0)
                var verts = [
                    { x: 0, y: 0 },
                    { x: a, y: 0 },
                    { x: 0, y: b },
                ];
                return { type: 'trojkat', vertices: verts, ox: ox, oy: oy, label: label, pythagoras: true, oz: oz };
            }

            // --- kamera=x,y / widok / fov / pole widzenia — stożek (wycinek) pola widzenia ---
            // Kierunek: cel=x;y[;z] (patrz w punkt), azymut=A[;V] (kompas: 0°=góra, zgodnie z zegarem),
            // kierunek=A[;V] (matematyczny: 0°=prawo, przeciwnie do zegara). Domyślnie 0° (w prawo).
            // Druga liczba V w azymut/kierunek = pion (dodatni = w górę, ujemny = w dół), analogicznie do z w cel.
            // Separator składowych = ';' (przecinek wolny na ułamki: cel=10,5;8). Skrót: kamera=x;y;z;kąt;zasięg.
            if (/^(kamera|widok|fov|pole[_ ]?widzenia|stozek|sto[zż]ek)\s*=/.test(lower)) {
                var body = str.replace(/^[^=]+=/, '').trim();
                var parts = body.split(',,').map(function(s) { return s.trim(); });
                var posC = splitVals(parts[0].split('/')[0]);
                var ox = parseGraphNumber(posC[0], 0);
                var oy = parseGraphNumber(posC[1] || '0', 0);
                // Skrót pozycyjny: kamera=x;y;z;kąt;zasięg — wysokość (z), kąt poziomy i zasięg
                // można podać od razu w pozycji. Jawne parametry (kąt=, zasięg=, z=) i tak nadpiszą.
                function posNum(i) { return posC[i] != null && posC[i] !== '' ? posC[i] : null; }
                var oz = posNum(2) != null ? Math.abs(parseGraphNumber(posC[2], 0)) : 0;
                var fov = posNum(3) != null ? Math.abs(parseGraphNumber(posC[3], 90)) : 90;
                var range = posNum(4) != null ? Math.abs(parseGraphNumber(posC[4], 10)) : 10;
                var fovExplicit = posNum(3) != null;   // czy kąt poziomy podano jawnie (blokuje wyliczenie z ogniskowej)
                var rangeExplicit = posNum(4) != null; // czy zasięg podano jawnie (inaczej można go wziąć z krawędzi)
                var label = '', markDists = [];
                var dirRad = 0, dirMode = 'kierunek', dirValue = 0, targetTxt = null;
                var targetX = null, targetY = null; // punkt celu (do narysowania znacznika „cel")
                var fovV = 0;                 // pionowy FOV (analogicznie do poziomego `kąt`)
                var tilt = null, tiltMode = 'brak'; // pochylenie osi w dół (°), jawne lub z celu
                var dirTilt = null;           // pion z azymut=A,V / kierunek=A,V (down-positive po przeliczeniu z elewacji)
                var targetZ = 0, targetHorizDist = null; // do auto-pochylenia z celu
                var edgeX = null, edgeY = null, edgeSide = null; // krawędźL=/krawędźP= — przypnij jeden brzeg FOV do punktu
                var edgeSolvedTilt = null, edgeCelX = null, edgeCelY = null; // tryb 3D: rozwiązany pochył + wyliczony cel osi na ziemi
                var focal = 0, sensorW = 0, sensorH = 0;         // tryb „z ogniskowej": kąt z ogniskowej (mm) i matrycy (mm)
                parts.slice(1).forEach(function(p) {
                    var pl = p.toLowerCase();
                    var val = p.split('=').slice(1).join('=').trim();
                    if (/^(k[aą]tz|katz|k[aą]t_pion|k[aą]t_pionowy|kat_pion|kat_pionowy|fovv|fov_v|vfov|pion)=/.test(pl)) {
                        fovV = Math.abs(parseGraphNumber(val, 0));
                    } else if (/^(k[aą]t|kat|k[aą]txy|katxy|k[aą]t_poziomy|kat_poziomy|k[aą]t_poz|kat_poz|fov|hfov|fov_h|angle)=/.test(pl)) {
                        // kąt=H lub kąt=H;V — H = kąt poziomy, V (opcjonalnie) = kąt pionowy (jak kątZ=)
                        var kc = splitVals(val);
                        fov = Math.abs(parseGraphNumber(kc[0], 90)); fovExplicit = true;
                        if (kc[1] != null && kc[1] !== '') fovV = Math.abs(parseGraphNumber(kc[1], 0));
                    } else if (/^(pochy[lł]|pochylenie|tilt|sp[aą]d|wd[oó][lł])=/.test(pl)) {
                        tilt = parseGraphNumber(val, 0); tiltMode = 'jawny';
                    } else if (/^(z|wys|wysoko[sść]c?|wysoko[sść][cć]|h)=/.test(pl)) {
                        oz = Math.abs(parseGraphNumber(val, 0));
                    } else if (/^(na|przy|odl|dystans)=/.test(pl)) {
                        // na=5 lub na=5;10;15 — jedna lub wiele poprzecznych linii granic FOV.
                        splitVals(val).forEach(function(d) { var n = Math.abs(parseGraphNumber(d, 0)); if (n > 0) markDists.push(n); });
                    } else if (/^(zasi[eę]g|zasieg|range|d[lł]ugo[sś][cć]|r)=/.test(pl)) {
                        range = Math.abs(parseGraphNumber(val, 10)); rangeExplicit = true;
                    } else if (/^(ognisk\w*|focal|f_?mm|ogn)=/.test(pl)) {
                        // ogniskowa= (mm) — w parze z matryca= policzymy kąt: 2·atan(wymiar/(2·f)).
                        focal = Math.abs(parseGraphNumber(val, 0));
                    } else if (/^(matryca|matrica|sensor|przetwornik|ccd|cmos)=/.test(pl)) {
                        // matryca=W lub matryca=W;H — szerokość;wysokość matrycy w mm (do trybu „z ogniskowej").
                        var mv = splitVals(val);
                        sensorW = Math.abs(parseGraphNumber(mv[0], 0));
                        if (mv[1] != null && mv[1] !== '') sensorH = Math.abs(parseGraphNumber(mv[1], 0));
                    } else if (/^(kraw[eę]d[zź][_ ]?l|krawedzl|lewy|lewa|brzeg[_ ]?l|brzegl|rog[_ ]?l|rogl|edge[_ ]?l|left)=/.test(pl)) {
                        // krawędźL=x;y — przypnij LEWY brzeg FOV do punktu (oś = brzeg − kąt/2).
                        var el = splitVals(val);
                        edgeX = parseGraphNumber(el[0], 0); edgeY = parseGraphNumber(el[1] || '0', 0); edgeSide = 'L';
                    } else if (/^(kraw[eę]d[zź][_ ]?p|krawedzp|prawy|prawa|brzeg[_ ]?p|brzegp|rog[_ ]?p|rogp|edge[_ ]?r|right)=/.test(pl)) {
                        // krawędźP=x;y — przypnij PRAWY brzeg FOV do punktu (oś = brzeg + kąt/2).
                        var er = splitVals(val);
                        edgeX = parseGraphNumber(er[0], 0); edgeY = parseGraphNumber(er[1] || '0', 0); edgeSide = 'P';
                    } else if (/^(cel|target|patrz)=/.test(pl)) {
                        var c = splitVals(val);
                        var cx = parseGraphNumber(c[0], 0), cy = parseGraphNumber(c[1] || '0', 0);
                        if (c[2] != null && c[2] !== '') targetZ = parseGraphNumber(c[2], 0);
                        dirRad = Math.atan2(cy - oy, cx - ox); dirMode = 'cel';
                        targetX = cx; targetY = cy;
                        targetHorizDist = Math.hypot(cx - ox, cy - oy);
                        targetTxt = formatNum(cx) + '; ' + formatNum(cy) + (c[2] != null && c[2] !== '' ? '; ' + formatNum(targetZ) : '');
                    } else if (/^(azymut|bearing|kompas)=/.test(pl)) {
                        // azymut=A lub azymut=A;V — A = kierunek poziomy (kompas), V = pion (dodatni = w górę)
                        var av = splitVals(val);
                        dirValue = parseGraphNumber(av[0], 0);
                        dirRad = (90 - dirValue) * Math.PI / 180; dirMode = 'azymut';
                        if (av[1] != null && av[1] !== '') dirTilt = -parseGraphNumber(av[1], 0);
                    } else if (/^(kierunek|dir|kat_kier)=/.test(pl)) {
                        // kierunek=A lub kierunek=A;V — A = kierunek poziomy (matematyczny), V = pion (dodatni = w górę)
                        var kv = splitVals(val);
                        dirValue = parseGraphNumber(kv[0], 0);
                        dirRad = dirValue * Math.PI / 180; dirMode = 'kierunek';
                        if (kv[1] != null && kv[1] !== '') dirTilt = -parseGraphNumber(kv[1], 0);
                    } else if (/^(label|opis|nazwa)=/.test(pl)) {
                        label = val;
                    }
                });

                // Tryb „z ogniskowej": jeśli nie podano kąta jawnie, policz poziomy (i pionowy)
                // FOV z ogniskowej i wymiarów matrycy: FOV = 2·atan(wymiar / (2·ogniskowa)).
                // Bez matryca= zakładamy pełną klatkę 36×24 mm (i tak to sygnalizujemy w opisie).
                var fovFromLens = false;
                if (focal > 0 && !fovExplicit) {
                    var haveSensor = sensorW > 0;
                    var swMm = haveSensor ? sensorW : 36;
                    var shMm = sensorH > 0 ? sensorH : (haveSensor ? 0 : 24);
                    fov = 2 * Math.atan(swMm / (2 * focal)) * 180 / Math.PI;
                    if (shMm > 0 && !(fovV > 0)) fovV = 2 * Math.atan(shMm / (2 * focal)) * 180 / Math.PI;
                    fovFromLens = true;
                }

                if (!(fov > 0)) fov = 90;
                if (fov > 360) fov = 360;
                if (!(range > 0)) range = 10;

                // krawędźL=/krawędźP= — przypnij jeden brzeg pola widzenia do punktu na canvasie.
                // DWA tryby:
                //  • płaski (z=0 lub brak pionowego FOV): brzeg = azymut poziomy; oś = brzeg ∓ kąt/2
                //    (L: −, P: +, bo cone rozpina się symetrycznie ±kąt/2 wokół osi, CCW dodatnio).
                //  • 3D (z>0 i pionowy FOV>0): punkt to realny BLISKI narożnik pokrycia na ziemi.
                //    Mając wysokość h, poziomy H i pionowy V, rozwiązujemy azymut φ i pochył θ
                //    tak, by promień narożnika (sh=±1, sv=−1=dół) trafił dokładnie w ten punkt
                //    (2 równania = x,y; 2 niewiadome = φ,θ). Z orientacji liczymy CEL (oś na ziemi).
                // Strona: krawędźL = +uH (CCW, sh=+1), krawędźP = −uH (CW, sh=−1) — spójnie z płaskim.
                if (edgeSide && edgeX != null) {
                    var sh3d = edgeSide === 'L' ? 1 : -1;
                    var pose = (oz > 0 && fovV > 0) ? solveEdgePose(ox, oy, oz, fov, fovV, edgeX, edgeY, sh3d) : null;
                    dirMode = 'krawędź';
                    if (pose) {
                        dirRad = pose.phi;
                        dirValue = ((dirRad * 180 / Math.PI) % 360 + 360) % 360;
                        edgeSolvedTilt = pose.th * 180 / Math.PI; // pochył (w dół dodatni), °
                        if (pose.th > 1e-6) { // oś patrzy w dół → trafia w ziemię = wyliczony cel
                            edgeCelX = ox + oz * Math.cos(pose.phi) / Math.tan(pose.th);
                            edgeCelY = oy + oz * Math.sin(pose.phi) / Math.tan(pose.th);
                        }
                        if (!rangeExplicit) { // domyślny zasięg tak, by footprint (do celu) był widoczny
                            var dCel = edgeCelX != null ? Math.hypot(edgeCelX - ox, edgeCelY - oy) : Math.hypot(edgeX - ox, edgeY - oy);
                            if (dCel > 1e-9) range = dCel * 1.4;
                        }
                    } else { // płaski: azymut z brzegu, oś = brzeg ∓ kąt/2
                        var halfFovR = (fov * Math.PI / 180) / 2;
                        var edgeAng = Math.atan2(edgeY - oy, edgeX - ox);
                        dirRad = edgeSide === 'L' ? edgeAng - halfFovR : edgeAng + halfFovR;
                        dirValue = ((dirRad * 180 / Math.PI) % 360 + 360) % 360;
                        if (!rangeExplicit) { var edgeDist = Math.hypot(edgeX - ox, edgeY - oy); if (edgeDist > 1e-9) range = edgeDist; }
                    }
                    targetX = edgeX; targetY = edgeY; // marker w przypiętym brzegu (rysowany jak „cel", podpis „brzeg L/P")
                }

                // Pochylenie osi w pionie: jawne `pochył` ma pierwszeństwo; w przeciwnym razie
                // policz je z celu na ziemi (kamera nad celem) — θ = atan(Δh / dystans poziomy).
                // Pierwszeństwo: jawny `pochył` > pion z `azymut`/`kierunek` > wyliczony z celu.
                var theta = null; // ° pod poziomem
                if (tiltMode === 'jawny') {
                    theta = tilt;
                } else if (dirTilt != null) {
                    theta = dirTilt; tiltMode = 'jawny';
                } else if (edgeSolvedTilt != null) {
                    theta = edgeSolvedTilt; tiltMode = 'krawędź'; // pochył rozwiązany z przypiętego narożnika
                } else if (oz > 0 && targetHorizDist != null && targetHorizDist > 1e-9) {
                    theta = Math.atan2(oz - targetZ, targetHorizDist) * 180 / Math.PI;
                    tiltMode = 'cel';
                }

                // Czy pole widzenia w ogóle obejmuje ziemię? theta = pochylenie w dół (°),
                // dodatnie = w dół. Najbardziej „w dół" promień = theta + fovV/2. Gdy nawet on
                // jest nad horyzontem (≤ 0), kamera patrzy w niebo → ZERO pokrycia ziemi.
                // (fovV pominięty ⇒ traktujemy oś jak cienki promień: β=0.)
                var groundVanished = false;
                if (theta != null) {
                    var aBottomDeg = theta + (fovV > 0 ? fovV : 0) / 2;
                    if (aBottomDeg <= 1e-9) groundVanished = true;
                }

                // Footprint (rzut pola widzenia na ziemię) — gdy kamera jest podniesiona,
                // znamy pionowy FOV i choć część kadru patrzy pod horyzont. Inaczej płaski
                // wycinek (gdy brak pochylenia) albo nic (gdy patrzy w górę — groundVanished).
                var footprint = null;
                if (!groundVanished && oz > 0 && theta != null && fovV > 0 && (theta + fovV / 2) > 1e-9) {
                    var fovVr = fovV * Math.PI / 180;
                    var aBottom = theta * Math.PI / 180 + fovVr / 2; // najbardziej stromy promień (bliski brzeg)
                    var aTop = theta * Math.PI / 180 - fovVr / 2;    // najpłytszy promień (daleki brzeg)
                    var dNear = aBottom >= Math.PI / 2 ? 0 : oz / Math.tan(aBottom);
                    if (!(dNear >= 0) || !isFinite(dNear)) dNear = 0;
                    var dFar, farClamped = false, farHorizon = false;
                    if (aTop <= 1e-6) { dFar = range; farClamped = true; farHorizon = true; } // górny promień ≥ poziom → brzeg po horyzont (cięty zasięgiem)
                    else {
                        dFar = oz / Math.tan(aTop);
                        if (dFar > range) { dFar = range; farClamped = true; }    // ucięte do zasięgu sensora
                    }

                    // Wierny rzut na ziemię (keystone): 4 narożniki stożka widzenia rzutowane na
                    // płaszczyznę z=0 pełną projekcją 3D. Bliski brzeg i daleki (gdy ogranicza go
                    // pionowy kąt) wychodzą prostymi; daleki staje się łukiem tylko gdy ucina go zasięg.
                    var th = theta * Math.PI / 180;
                    var bh = fov * Math.PI / 360, bv = fovVr / 2;
                    var fwd = [Math.cos(dirRad) * Math.cos(th), Math.sin(dirRad) * Math.cos(th), -Math.sin(th)];
                    var uH = [-Math.sin(dirRad), Math.cos(dirRad), 0];          // poziomy bok (oś pozioma obrazu)
                    var vUp = [fwd[1] * uH[2] - fwd[2] * uH[1],                 // oś pionowa obrazu = fwd × uH
                               fwd[2] * uH[0] - fwd[0] * uH[2],
                               fwd[0] * uH[1] - fwd[1] * uH[0]];
                    function groundCorner(sh, sv) {
                        var d0 = fwd[0] + Math.tan(bh) * sh * uH[0] + Math.tan(bv) * sv * vUp[0];
                        var d1 = fwd[1] + Math.tan(bh) * sh * uH[1] + Math.tan(bv) * sv * vUp[1];
                        var d2 = fwd[2] + Math.tan(bh) * sh * uH[2] + Math.tan(bv) * sv * vUp[2];
                        var az = Math.atan2(d1, d0);
                        if (d2 >= -1e-9) {
                            // Promień ponad horyzontem nie sięga ziemi — rzut „przy horyzoncie" na
                            // zasięg. Nie może wypaść ZA kamerę: tniemy azymut do przedniej półsfery
                            // (±90° od kierunku), inaczej kadr za zenitem zawija pokrycie do tyłu.
                            var rel = Math.atan2(Math.sin(az - dirRad), Math.cos(az - dirRad));
                            if (rel > Math.PI / 2) rel = Math.PI / 2;
                            else if (rel < -Math.PI / 2) rel = -Math.PI / 2;
                            var azC = dirRad + rel;
                            return { x: ox + range * Math.cos(azC), y: oy + range * Math.sin(azC), az: azC, clamped: true };
                        }
                        var t = oz / (-d2);
                        var gx = ox + t * d0, gy = oy + t * d1;
                        if (Math.hypot(t * d0, t * d1) > range) return { x: ox + range * Math.cos(az), y: oy + range * Math.sin(az), az: az, clamped: true };
                        return { x: gx, y: gy, az: az, clamped: false };
                    }
                    var nA = groundCorner(-1, -1), nB = groundCorner(1, -1);    // bliski brzeg (dół kadru)
                    var fA = groundCorner(-1, 1), fB = groundCorner(1, 1);      // daleki brzeg (góra kadru)
                    // Daleki brzeg jako wierna krzywa rzutu: próbkujemy górną krawędź kadru (sv=+1)
                    // w poprzek poziomego FOV i rzutujemy każdy promień na ziemię. Punkty obcięte
                    // zasięgiem siadają na okręgu zasięgu (łuk), reszta na prawdziwej krzywej rzutu
                    // (perspektywa wybrzusza brzeg). Jeden łańcuch obsługuje keystone, łuk i mieszane.
                    var FAR_STEPS = 32;
                    var farEdge = [];                                            // od fA (sh=-1) do fB (sh=+1)
                    for (var fe = 0; fe <= FAR_STEPS; fe++) farEdge.push(groundCorner(-1 + 2 * fe / FAR_STEPS, 1));
                    var farArc = fA.clamped || fB.clamped;                       // czy daleki brzeg dotyka zasięgu
                    var nearWidth = Math.hypot(nB.x - nA.x, nB.y - nA.y);
                    var farWidth = Math.hypot(fB.x - fA.x, fB.y - fA.y);
                    // Pole — wzór Gaussa (shoelace) po wiernym wielokącie: bliski brzeg + krzywy daleki.
                    var poly = [nA, nB].concat(farEdge.slice().reverse()), area2 = 0;
                    for (var qi = 0; qi < poly.length; qi++) { var q1 = poly[qi], q2 = poly[(qi + 1) % poly.length]; area2 += q1.x * q2.y - q2.x * q1.y; }

                    footprint = { dNear: dNear, dFar: dFar, farClamped: farClamped, farHorizon: farHorizon,
                                  nA: nA, nB: nB, fA: fA, fB: fB, farEdge: farEdge, farArc: farArc, range: range,
                                  nearWidth: nearWidth, farWidth: farWidth, area: Math.abs(area2) / 2 };
                }

                return { type: 'widok', ox: ox, oy: oy, fov: fov, range: range, dir: dirRad,
                         dirMode: dirMode, dirValue: dirValue, targetTxt: targetTxt, label: label, markDists: markDists,
                         targetX: targetX, targetY: targetY, edgeSide: edgeSide,
                         celCalcX: edgeCelX, celCalcY: edgeCelY, // wyliczony cel osi (3D edge) — TYLKO do rysunku/opisu
                         fovFromLens: fovFromLens, focal: focal, sensorW: sensorW, sensorH: sensorH,
                         oz: oz, fovV: fovV, tilt: theta, tiltMode: tiltMode, targetZ: targetZ,
                         footprint: footprint, groundVanished: groundVanished };
            }

            return null;
        }

        // [EN] Pomiary wielokąta z listy wierzchołków (zamknięty): boki, obwód, pole, kąty wewn.
        function analyzePolygon(pts) {
            var n = pts.length;
            var sides = [];      // długości boków (bok i = od wierzchołka i do i+1)
            var perimeter = 0;
            for (var i = 0; i < n; i++) {
                var p1 = pts[i];
                var p2 = pts[(i + 1) % n];
                var len = Math.hypot(p2.x - p1.x, p2.y - p1.y);
                sides.push(len);
                perimeter += len;
            }
            // Pole — wzór Gaussa (shoelace), wartość bezwzględna
            var area2 = 0;
            for (var i = 0; i < n; i++) {
                var p1 = pts[i];
                var p2 = pts[(i + 1) % n];
                area2 += p1.x * p2.y - p2.x * p1.y;
            }
            var area = Math.abs(area2) / 2;
            // Kąty wewnętrzne przy każdym wierzchołku
            var angles = [];
            for (var i = 0; i < n; i++) {
                var prev = pts[(i - 1 + n) % n];
                var cur = pts[i];
                var next = pts[(i + 1) % n];
                var ux = prev.x - cur.x, uy = prev.y - cur.y;
                var wx = next.x - cur.x, wy = next.y - cur.y;
                var dot = ux * wx + uy * wy;
                var mag = Math.hypot(ux, uy) * Math.hypot(wx, wy);
                var ang = mag > 0 ? Math.acos(Math.max(-1, Math.min(1, dot / mag))) * 180 / Math.PI : 0;
                angles.push(ang);
            }
            // Wykrycie kąta prostego (najbliżej 90°)
            var rightVertex = -1;
            for (var i = 0; i < n; i++) {
                if (Math.abs(angles[i] - 90) < 0.5) { rightVertex = i; break; }
            }
            return { sides: sides, perimeter: perimeter, area: area, angles: angles, rightVertex: rightVertex };
        }

        // [EN] Tekstowe podsumowanie trójkąta (boki, kąty, pole, Pitagoras)
        function describeTriangle(pts, isPythagoras) {
            if (pts.length !== 3) return 'Trójkąt wymaga 3 wierzchołków.';
            var a = analyzePolygon(pts);
            var V = ['A', 'B', 'C'];
            var sideNames = ['AB', 'BC', 'CA'];
            var lines = [];
            lines.push('Trójkąt ABC');
            lines.push('Wierzchołki: A(' + formatNum(pts[0].x) + ',' + formatNum(pts[0].y) + ') '
                + 'B(' + formatNum(pts[1].x) + ',' + formatNum(pts[1].y) + ') '
                + 'C(' + formatNum(pts[2].x) + ',' + formatNum(pts[2].y) + ')');
            lines.push('Boki: ' + sideNames.map(function(nm, i) { return nm + '=' + formatNum(a.sides[i]); }).join(', '));
            lines.push('Kąty: ' + V.map(function(v, i) {
                return v + '=' + (a.rightVertex === i ? '90' : formatNum(a.angles[i])) + '°';
            }).join(', '));
            lines.push('Obwód: ' + formatNum(a.perimeter) + '   Pole: ' + formatNum(a.area));
            if (a.rightVertex >= 0) {
                // przeciwprostokątna = bok naprzeciw kąta prostego
                var hypLen = a.sides[(a.rightVertex + 1) % 3];
                lines.push('✓ Prostokątny (kąt prosty przy ' + V[a.rightVertex] + '). Przeciwprostokątna = ' + formatNum(hypLen));
            }
            if (isPythagoras) {
                var legs = a.sides.slice().sort(function(x, y) { return x - y; });
                lines.push('Pitagoras: ' + formatNum(legs[0]) + '² + ' + formatNum(legs[1]) + '² = ' + formatNum(legs[2]) + '²');
            }
            return lines.join('\n');
        }

        // [EN] Tekstowe podsumowanie wielokąta nieforemnego (boki, obwód, pole, kąty)
        function describeIrregularPolygon(pts) {
            var n = pts.length;
            var a = analyzePolygon(pts);
            var lines = [];
            lines.push('Wielokąt nieforemny (' + n + ' wierzch.)');
            lines.push('Obwód: ' + formatNum(a.perimeter) + '   Pole: ' + formatNum(a.area));
            lines.push('Boki: ' + a.sides.map(function(s) { return formatNum(s); }).join(', '));
            lines.push('Kąty: ' + a.angles.map(function(ang) { return formatNum(ang) + '°'; }).join(', '));
            return lines.join('\n');
        }

        // [EN] Rozwiązuje orientację kamery (azymut φ, pochył θ) tak, by BLISKI narożnik kadru
        // (poziomy znak sh, pionowy sv=−1 = dół) trafił dokładnie w punkt na ziemi (ex,ey).
        // Mając wysokość h oraz poziomy/pionowy FOV (fov,fovV) to 2 równania (x,y) na 2 niewiadome.
        // Newton 2D z numerycznym Jakobianem. Zwraca null, gdy nie zbiega albo narożnik wypada
        // nad horyzont (brak realnego rozwiązania — wtedy świadomie NIE udajemy wyniku).
        // Wektory fwd/uH/vUp i znaki IDENTYCZNE jak w rzucie footprintu, więc rozwiązany narożnik
        // pokrywa się 1:1 z rysowanym narożnikiem pokrycia.
        function solveEdgePose(ox, oy, h, fov, fovV, ex, ey, sh) {
            var bh = fov * Math.PI / 360, bv = fovV * Math.PI / 360;
            var tex = ex - ox, tey = ey - oy;
            function cornerGround(phi, th) {
                var cph = Math.cos(phi), sph = Math.sin(phi), cth = Math.cos(th), sth = Math.sin(th);
                var fwd = [cph * cth, sph * cth, -sth];
                var uH = [-sph, cph, 0];
                var vUp = [fwd[1] * uH[2] - fwd[2] * uH[1], fwd[2] * uH[0] - fwd[0] * uH[2], fwd[0] * uH[1] - fwd[1] * uH[0]];
                var d0 = fwd[0] + Math.tan(bh) * sh * uH[0] - Math.tan(bv) * vUp[0]; // sv = −1 (dolny narożnik)
                var d1 = fwd[1] + Math.tan(bh) * sh * uH[1] - Math.tan(bv) * vUp[1];
                var d2 = fwd[2] + Math.tan(bh) * sh * uH[2] - Math.tan(bv) * vUp[2];
                if (d2 >= -1e-9) return null;              // promień nad horyzontem — nie dotyka ziemi
                var t = h / (-d2);
                return [t * d0, t * d1];
            }
            var horiz = Math.hypot(tex, tey) || 1e-6;
            var phi = Math.atan2(tey, tex);               // start: oś mniej-więcej ku punktowi
            var th = Math.atan2(h, horiz);
            for (var it = 0; it < 80; it++) {
                var g = cornerGround(phi, th);
                if (!g) { th += 0.05; if (th > Math.PI / 2 - 1e-4) th = Math.PI / 2 - 1e-4; continue; }
                var rx = g[0] - tex, ry = g[1] - tey;
                if (Math.abs(rx) < 1e-10 && Math.abs(ry) < 1e-10) break;
                var eps = 1e-6;
                var gp = cornerGround(phi + eps, th), gt = cornerGround(phi, th + eps);
                if (!gp || !gt) { th -= 0.02; continue; }
                var j00 = (gp[0] - g[0]) / eps, j01 = (gt[0] - g[0]) / eps;
                var j10 = (gp[1] - g[1]) / eps, j11 = (gt[1] - g[1]) / eps;
                var det = j00 * j11 - j01 * j10;
                if (Math.abs(det) < 1e-14) break;
                phi -= (j11 * rx - j01 * ry) / det;
                th -= (-j10 * rx + j00 * ry) / det;
                if (th > Math.PI / 2 - 1e-4) th = Math.PI / 2 - 1e-4;
                if (th < -Math.PI / 2 + 1e-4) th = -Math.PI / 2 + 1e-4;
            }
            var gF = cornerGround(phi, th);
            if (!gF || Math.hypot(gF[0] - tex, gF[1] - tey) > 1e-3) return null;
            return { phi: phi, th: th };
        }

        // [EN] Opis pola widzenia (stożka/wycinka) — kąt, kierunek, szerokość pokrycia, pole, łuk.
        function describeFov(geo) {
            var rad = geo.fov * Math.PI / 180;
            var dirTxt;
            if (geo.dirMode === 'cel') dirTxt = 'cel (' + geo.targetTxt + ')';
            else if (geo.dirMode === 'azymut') dirTxt = 'azymut ' + formatNum(geo.dirValue) + '°';
            else if (geo.dirMode === 'krawędź') dirTxt = 'brzeg ' + (geo.edgeSide === 'L' ? 'lewy' : 'prawy')
                + ' (' + formatNum(geo.targetX) + ', ' + formatNum(geo.targetY) + ') → oś ' + formatNum(geo.dirValue) + '°';
            else dirTxt = 'kierunek ' + formatNum(geo.dirValue) + '°';
            var lines = [];
            var fovTxt = formatNum(geo.fov) + '°';
            if (geo.fovFromLens) fovTxt += ' (z ogniskowej ' + formatNum(geo.focal) + ' mm'
                + (geo.sensorW > 0 ? ', matryca ' + formatNum(geo.sensorW) + (geo.sensorH > 0 ? '×' + formatNum(geo.sensorH) : '') + ' mm' : ', pełna klatka 36×24 mm')
                + ')';
            lines.push('Pole widzenia (poziom) ' + fovTxt + ' → ' + dirTxt);
            var mountTxt = 'Montaż: (' + formatNum(geo.ox) + ', ' + formatNum(geo.oy) + ')';
            if (geo.oz > 0) mountTxt += ' na wys. ' + formatNum(geo.oz);
            mountTxt += ', zasięg ' + formatNum(geo.range);
            lines.push(mountTxt);
            // Tryb krawędź 3D: parser rozwiązał orientację z przypiętego narożnika → pokaż wyliczony cel.
            if (geo.dirMode === 'krawędź' && geo.celCalcX != null)
                lines.push('Wyliczony cel (oś na ziemi): (' + formatNum(geo.celCalcX) + ', ' + formatNum(geo.celCalcY) + ')');

            // Pionowy opis osi (tilt jest down-positive → tekst góra/dół).
            function vAimTxt(tiltDown) {
                if (tiltDown == null) return 'poziomo (0°)';
                var e = -tiltDown; // elewacja: dodatnia = w górę
                if (Math.abs(e) < 1e-9) return 'poziomo (0°)';
                return e > 0 ? formatNum(e) + '° w górę' : formatNum(-e) + '° w dół';
            }

            // Kamera patrzy w górę / nad horyzont — pole widzenia nie sięga ziemi.
            if (geo.groundVanished) {
                lines.push('Pion: ' + vAimTxt(geo.tilt));
                lines.push('Pole widzenia nie obejmuje ziemi — brak pokrycia (kamera patrzy w górę).');
                if (geo.oz > 0 && !(geo.fovV > 0))
                    lines.push('Jeśli ma obejmować grunt: zmniejsz kąt w górę albo dodaj kątZ= (pionowy FOV).');
                return lines.join('\n');
            }

            // Tryb przestrzenny: znamy pochylenie i pionowy FOV → wierny trapez na ziemi.
            if (geo.footprint) {
                var f = geo.footprint;
                var pochSrc = geo.tiltMode === 'cel' ? ' (z celu)' : '';
                lines.push('Oś pionowo: ' + vAimTxt(geo.tilt) + pochSrc + ', pionowy FOV ' + formatNum(geo.fovV) + '°');
                lines.push('Pokrycie na ziemi: od ' + formatNum(f.dNear) + ' do ' + formatNum(f.dFar)
                    + (f.farClamped ? (f.farHorizon ? ' (do horyzontu, ucięte zasięgiem)' : ' (ucięte do zasięgu)') : '') + ' — głębokość ' + formatNum(f.dFar - f.dNear));
                if (f.dNear > 0) lines.push('Martwa strefa pod kamerą: 0 – ' + formatNum(f.dNear));
                lines.push('Szerokość pokrycia: bliski brzeg ' + formatNum(f.nearWidth)
                    + ', daleki brzeg ' + formatNum(f.farWidth) + (f.farArc ? ' (łuk zasięgu)' : ''));
                lines.push('Pole pokrycia: ' + formatNum(f.area));
            } else {
                var tiltSet = geo.tilt != null && Math.abs(geo.tilt) > 1e-9;
                if (tiltSet) lines.push('Pion: ' + vAimTxt(geo.tilt));
                if (geo.oz > 0) {
                    if (!(geo.fovV > 0))
                        lines.push('Dodaj kąt_pionowy= (lub kątZ=), by policzyć martwą strefę i rzut na ziemię.');
                    else
                        lines.push('Dodaj cel= na ziemi lub pochył=, by policzyć pokrycie na ziemi.');
                } else if (tiltSet) {
                    lines.push('Pochylenie podane, ale bez z= (wysokość) i kątZ= (pionowy FOV) rzut na ziemię się nie policzy — liczby niżej to płaskie uproszczenie (bez pochylenia).');
                }
                if (geo.fov < 180) {
                    lines.push('Szerokość na wprost (na zasięgu): ' + formatNum(2 * geo.range * Math.tan(rad / 2)));
                }
                lines.push('Pole pokrycia' + (tiltSet ? ' (płasko)' : '') + ': ' + formatNum(0.5 * geo.range * geo.range * rad));
                lines.push('Łuk na zasięgu: ' + formatNum(geo.range * rad));
            }
            if (geo.markDists && geo.markDists.length && geo.fov < 180) {
                geo.markDists.forEach(function(md) {
                    lines.push('Na odległości ' + formatNum(md) + ': szerokość ' + formatNum(2 * md * Math.tan(rad / 2)));
                });
            }
            return lines.join('\n');
        }

        function buildGeometryPoints(geo) {
            if (geo.type === 'punkt') {
                return [{ x: geo.x, y: geo.y, r: geo.r, label: geo.label }];
            }
            if (geo.type === 'rect') {
                // Cztery rogi prostokąta
                return [
                    { x: geo.ox,          y: geo.oy,          r: 5, label: geo.label || 'A' },
                    { x: geo.ox + geo.w,  y: geo.oy,          r: 5, label: geo.label || 'B' },
                    { x: geo.ox + geo.w,  y: geo.oy + geo.h,  r: 5, label: geo.label || 'C' },
                    { x: geo.ox,          y: geo.oy + geo.h,  r: 5, label: geo.label || 'D' },
                ];
            }
            if (geo.type === 'okrag') {
                // 4 punkty skrajne (tylko do dopasowania zakresu osi — nie rysowane) + środek
                var pts = [
                    { x: geo.ox + geo.r, y: geo.oy, r: 0, label: '', _hidden: true },
                    { x: geo.ox - geo.r, y: geo.oy, r: 0, label: '', _hidden: true },
                    { x: geo.ox, y: geo.oy + geo.r, r: 0, label: '', _hidden: true },
                    { x: geo.ox, y: geo.oy - geo.r, r: 0, label: '', _hidden: true },
                    { x: geo.ox, y: geo.oy, r: 5, label: geo.label || 'O' },
                ];
                return pts;
            }
            if (geo.type === 'trojkat') {
                if (geo.error || !geo.vertices) return [];
                return geo.vertices.map(function(v, i) {
                    return {
                        x: parseFloat((geo.ox + v.x).toFixed(6)),
                        y: parseFloat((geo.oy + v.y).toFixed(6)),
                        r: 5,
                        label: 'ABC'.charAt(i) || String.fromCharCode(65 + i),
                    };
                });
            }
            if (geo.type === 'wielokat' && geo.vertices) {
                // Nieforemny — wierzchołki podane jawnie (+ ewentualne przesunięcie ox/oy)
                return geo.vertices.map(function(v, i) {
                    return {
                        x: parseFloat((geo.ox + v.x).toFixed(6)),
                        y: parseFloat((geo.oy + v.y).toFixed(6)),
                        r: 5,
                        label: geo.label || String.fromCharCode(65 + (i % 26)),
                    };
                });
            }
            if (geo.type === 'wielokat') {
                var pts = [];
                for (var i = 0; i < geo.n; i++) {
                    var angle = (2 * Math.PI * i) / geo.n - Math.PI / 2;
                    pts.push({
                        x: parseFloat((geo.ox + geo.r * Math.cos(angle)).toFixed(6)),
                        y: parseFloat((geo.oy + geo.r * Math.sin(angle)).toFixed(6)),
                        r: 5,
                        label: geo.label || String.fromCharCode(65 + (i % 26)),
                    });
                }
                return pts;
            }
            if (geo.type === 'siatka') {
                var pts = [];
                var ix = 0;
                for (var x = geo.ox; x <= geo.ox + geo.w + 1e-9; x += geo.dx) {
                    var iy = 0;
                    for (var y = geo.oy; y <= geo.oy + geo.h + 1e-9; y += geo.dy) {
                        pts.push({ x: parseFloat(x.toFixed(6)), y: parseFloat(y.toFixed(6)), r: geo.r, label: geo.label || 'P', _ix: ix, _iy: iy });
                        iy++;
                    }
                    ix++;
                }
                return pts;
            }
            if (geo.type === 'widok') {
                // Punkty tylko do dopasowania zakresu (wierzchołek + próbki łuku) — rysowane osobno.
                var pts = [{ x: geo.ox, y: geo.oy, r: 0, label: '', _hidden: true }];
                var half = geo.fov * Math.PI / 360;
                // Kamera patrzy w górę — brak pokrycia ziemi, do zakresu liczy się tylko kamera.
                if (geo.groundVanished) return pts;
                // Tryb przestrzenny — dopasuj zakres do narożników keystone (+ szczyt łuku gdy zasięg).
                if (geo.footprint) {
                    var f = geo.footprint;
                    [f.nA, f.nB, f.fA, f.fB].forEach(function(c) {
                        pts.push({ x: parseFloat(c.x.toFixed(6)), y: parseFloat(c.y.toFixed(6)), r: 0, label: '', _hidden: true });
                    });
                    if (f.farArc) {
                        var amid = (f.fA.az + f.fB.az) / 2;
                        pts.push({ x: parseFloat((geo.ox + f.range * Math.cos(amid)).toFixed(6)),
                                   y: parseFloat((geo.oy + f.range * Math.sin(amid)).toFixed(6)),
                                   r: 0, label: '', _hidden: true });
                    }
                    return pts;
                }
                var steps = 12;
                for (var i = 0; i <= steps; i++) {
                    var a = geo.dir - half + (2 * half) * i / steps;
                    pts.push({
                        x: parseFloat((geo.ox + geo.range * Math.cos(a)).toFixed(6)),
                        y: parseFloat((geo.oy + geo.range * Math.sin(a)).toFixed(6)),
                        r: 0, label: '', _hidden: true,
                    });
                }
                return pts;
            }
            return [];
        }

        function drawGeometry(geos, bounds) {
            // geos = tablica obiektów { geo, points, color }
            var ctx = graphCtx;
            var w = GRAPH_LOGICAL_W;
            var h = GRAPH_LOGICAL_H;
            var pad = drawGraphBase(bounds);
            var colors = GRAPH_SERIES_COLORS;

            geos.forEach(function(item, si) {
                var geo = item.geo;
                var points = item.points;
                var color = item.color || colors[si % colors.length];

                // Narysuj okrąg
                if (geo.type === 'okrag') {
                    var center = graphToScreen(geo.ox, geo.oy, bounds, w, h, pad);
                    var edgeX = graphToScreen(geo.ox + geo.r, geo.oy, bounds, w, h, pad);
                    var edgeY = graphToScreen(geo.ox, geo.oy + geo.r, bounds, w, h, pad);
                    // Osobny promień w pikselach dla X i Y — skale osi mogą się różnić,
                    // więc koło w danych rysujemy jako elipsę na ekranie (nie ucina się w Y)
                    var screenRx = Math.abs(edgeX.x - center.x);
                    var screenRy = Math.abs(edgeY.y - center.y);
                    ctx.strokeStyle = color;
                    ctx.lineWidth = 2;
                    ctx.setLineDash([]);
                    ctx.beginPath();
                    ctx.ellipse(center.x, center.y, screenRx, screenRy, 0, 0, Math.PI * 2);
                    ctx.stroke();
                    // Promień — linia + etykieta
                    ctx.setLineDash([4, 3]);
                    ctx.lineWidth = 1;
                    ctx.beginPath();
                    ctx.moveTo(center.x, center.y);
                    ctx.lineTo(center.x + screenRx, center.y);
                    ctx.stroke();
                    ctx.setLineDash([]);
                    ctx.fillStyle = color;
                    ctx.font = lblFont('', 11);
                    ctx.textAlign = 'center';
                    ctx.textBaseline = 'bottom';
                    ctx.fillText('r=' + formatNum(geo.r), center.x + screenRx / 2, center.y - 4);
                }

                // Narysuj wielokąt jako zamkniętą linię
                if (geo.type === 'wielokat') {
                    ctx.strokeStyle = color;
                    ctx.lineWidth = 2;
                    ctx.setLineDash([]);
                    ctx.beginPath();
                    points.slice(0, geo.n).forEach(function(pt, i) {
                        var p = graphToScreen(pt.x, pt.y, bounds, w, h, pad);
                        if (i === 0) ctx.moveTo(p.x, p.y); else ctx.lineTo(p.x, p.y);
                    });
                    ctx.closePath();
                    ctx.stroke();
                    // Nieforemny: podpisz długość każdego boku w jego środku
                    if (geo.vertices) {
                        var poly = points.slice(0, geo.n);
                        ctx.fillStyle = color;
                        ctx.font = lblFont('600', 10);
                        ctx.textAlign = 'center';
                        ctx.textBaseline = 'middle';
                        poly.forEach(function(pt, i) {
                            var nx = poly[(i + 1) % poly.length];
                            var len = Math.hypot(nx.x - pt.x, nx.y - pt.y);
                            var midData = { x: (pt.x + nx.x) / 2, y: (pt.y + nx.y) / 2 };
                            var midScr = graphToScreen(midData.x, midData.y, bounds, w, h, pad);
                            ctx.fillStyle = GRAPH_THEME_COLORS.labelPlate;
                            var tw = ctx.measureText(formatNum(len)).width + 6;
                            ctx.fillRect(midScr.x - tw / 2, midScr.y - 7, tw, 14);
                            ctx.fillStyle = color;
                            ctx.fillText(formatNum(len), midScr.x, midScr.y);
                        });
                    }
                }

                // Narysuj trójkąt — boki z długościami + kąty przy wierzchołkach
                if (geo.type === 'trojkat' && points.length === 3) {
                    var P = points.map(function(pt) { return graphToScreen(pt.x, pt.y, bounds, w, h, pad); });
                    // Wypełnienie + obrys
                    ctx.fillStyle = color + '1a';
                    ctx.strokeStyle = color;
                    ctx.lineWidth = 2;
                    ctx.setLineDash([]);
                    ctx.beginPath();
                    ctx.moveTo(P[0].x, P[0].y);
                    ctx.lineTo(P[1].x, P[1].y);
                    ctx.lineTo(P[2].x, P[2].y);
                    ctx.closePath();
                    ctx.fill();
                    ctx.stroke();

                    var analysis = analyzePolygon(points);
                    var centroid = {
                        x: (P[0].x + P[1].x + P[2].x) / 3,
                        y: (P[0].y + P[1].y + P[2].y) / 3,
                    };

                    // Długości boków w środkach
                    ctx.font = lblFont('600', 11);
                    ctx.textAlign = 'center';
                    ctx.textBaseline = 'middle';
                    P.forEach(function(pScr, i) {
                        var nScr = P[(i + 1) % 3];
                        var mx = (pScr.x + nScr.x) / 2, my = (pScr.y + nScr.y) / 2;
                        var label = formatNum(analysis.sides[i]);
                        ctx.fillStyle = GRAPH_THEME_COLORS.labelPlate;
                        var tw = ctx.measureText(label).width + 6;
                        ctx.fillRect(mx - tw / 2, my - 8, tw, 16);
                        ctx.fillStyle = color;
                        ctx.fillText(label, mx, my);
                    });

                    // Kąty przy wierzchołkach (oraz znacznik kąta prostego)
                    ctx.font = lblFont('600', 10);
                    P.forEach(function(vScr, i) {
                        // przesuń etykietę kąta do środka trójkąta
                        var dx = centroid.x - vScr.x, dy = centroid.y - vScr.y;
                        var d = Math.hypot(dx, dy) || 1;
                        var lx = vScr.x + (dx / d) * 24, ly = vScr.y + (dy / d) * 24;
                        var txt = (analysis.rightVertex === i ? '90°' : formatNum(analysis.angles[i]) + '°');
                        ctx.fillStyle = GRAPH_THEME_COLORS.labelPlate;
                        var tw = ctx.measureText(txt).width + 6;
                        ctx.fillRect(lx - tw / 2, ly - 7, tw, 14);
                        ctx.fillStyle = analysis.rightVertex === i ? GRAPH_THEME_COLORS.alert : GRAPH_THEME_COLORS.axisStroke;
                        ctx.fillText(txt, lx, ly);
                    });
                }

                // Narysuj prostokąt jako linię
                if (geo.type === 'rect') {
                    var corners = points;
                    ctx.strokeStyle = color;
                    ctx.lineWidth = 2;
                    ctx.setLineDash([6, 3]);
                    ctx.beginPath();
                    var first = graphToScreen(corners[0].x, corners[0].y, bounds, w, h, pad);
                    ctx.moveTo(first.x, first.y);
                    [1, 2, 3, 0].forEach(function(i) {
                        var p = graphToScreen(corners[i].x, corners[i].y, bounds, w, h, pad);
                        ctx.lineTo(p.x, p.y);
                    });
                    ctx.closePath();
                    ctx.stroke();
                    ctx.setLineDash([]);
                    // Wymiary — drugorzędne: anty-kolizja, znikają przy tłoku (force:false), wracają przy zoomie.
                    if (showLabelDetail) {
                        var mid = graphToScreen(geo.ox + geo.w / 2, geo.oy, bounds, w, h, pad);
                        drawSmartLabel(ctx, formatNum(geo.w), mid.x, mid.y, { font: lblFont('', 11), fill: color, bg: GRAPH_LABEL_PLATE, gap: 8, key: 'rw' + item.si });
                        var midL = graphToScreen(geo.ox, geo.oy + geo.h / 2, bounds, w, h, pad);
                        drawSmartLabel(ctx, formatNum(geo.h), midL.x, midL.y, { font: lblFont('', 11), fill: color, bg: GRAPH_LABEL_PLATE, gap: 8, key: 'rh' + item.si });
                    }
                }

                // Narysuj pole widzenia (stożek/wycinek)
                if (geo.type === 'widok') {
                    var apex = graphToScreen(geo.ox, geo.oy, bounds, w, h, pad);
                    var half = geo.fov * Math.PI / 360;
                    var steps = 64;
                    var axisLen = geo.range; // dokąd sięga oś kierunku (na ekranie)
                    if (geo.groundVanished) {
                        // Kamera patrzy w górę — pole widzenia nie sięga ziemi. Nie rysujemy
                        // wypełnionego wycinka (byłby fałszem). Tylko krótka oś + marker „brak pokrycia".
                        // Stub ma STAŁĄ długość ekranową (zoom-niezależną), bo zakres zwija się do kamery.
                        var dTip = graphToScreen(geo.ox + Math.cos(geo.dir), geo.oy + Math.sin(geo.dir), bounds, w, h, pad);
                        var ddx = dTip.x - apex.x, ddy = dTip.y - apex.y, dlen = Math.hypot(ddx, ddy) || 1;
                        var skyEnd = { x: apex.x + ddx / dlen * 70, y: apex.y + ddy / dlen * 70 };
                        ctx.setLineDash([6, 5]); ctx.lineWidth = 2; ctx.strokeStyle = color + 'aa';
                        ctx.beginPath(); ctx.moveTo(apex.x, apex.y); ctx.lineTo(skyEnd.x, skyEnd.y); ctx.stroke();
                        ctx.setLineDash([]);
                        var elevUp = geo.tilt != null ? -geo.tilt : 0; // w górę dodatnia
                        var skyTxt = '↑ ' + formatNum(elevUp) + '° w górę — brak pokrycia ziemi';
                        drawSmartLabel(ctx, skyTxt, skyEnd.x, skyEnd.y, { font: lblFont('700', 10), fill: color, bg: GRAPH_LABEL_PLATE, key: 'sky' + item.si });
                    } else if (geo.footprint) {
                        // Wierny keystone: bliski brzeg + boki jako proste; daleki brzeg prosty
                        // (gdy ogranicza go pionowy kąt) albo łuk zasięgu (gdy ucina go zasięg).
                        var f = geo.footprint;
                        function gs(p) { return graphToScreen(p.x, p.y, bounds, w, h, pad); }
                        var sNA = gs(f.nA), sNB = gs(f.nB), sFA = gs(f.fA), sFB = gs(f.fB);
                        ctx.beginPath();
                        ctx.moveTo(sNA.x, sNA.y);
                        ctx.lineTo(sNB.x, sNB.y);        // bliski brzeg (prosty)
                        // bok B + wierny daleki brzeg (krzywa rzutu fB→fA) + bok A; closePath domyka do nA.
                        if (f.farEdge && f.farEdge.length) {
                            for (var fi = f.farEdge.length - 1; fi >= 0; fi--) {
                                var pe = gs(f.farEdge[fi]);
                                ctx.lineTo(pe.x, pe.y);
                            }
                        } else {
                            ctx.lineTo(sFB.x, sFB.y);    // bok B (prosty)
                            ctx.lineTo(sFA.x, sFA.y);    // daleki brzeg (prosty) — awaryjnie
                        }
                        ctx.closePath();                 // bok A z powrotem do bliskiego brzegu
                        ctx.fillStyle = color + '22';
                        ctx.fill();
                        ctx.strokeStyle = color; ctx.lineWidth = 2; ctx.setLineDash([]);
                        ctx.stroke();
                        // Martwa strefa pod kamerą — delikatne linie od kamery do narożników bliskiego brzegu.
                        if (f.dNear > 0) {
                            ctx.setLineDash([3, 3]); ctx.lineWidth = 1; ctx.strokeStyle = color + '99';
                            ctx.beginPath();
                            ctx.moveTo(apex.x, apex.y); ctx.lineTo(sNA.x, sNA.y);
                            ctx.moveTo(apex.x, apex.y); ctx.lineTo(sNB.x, sNB.y);
                            ctx.stroke();
                            ctx.setLineDash([]);
                            // Poziom 2 (z bliska) — podpis martwej strefy na bliskim brzegu.
                            if (labelDetailLevel >= 2) {
                                var nm = gs({ x: (f.nA.x + f.nB.x) / 2, y: (f.nA.y + f.nB.y) / 2 });
                                var dzTxt = 'martwa ' + formatNum(Math.round(f.dNear * 10) / 10);
                                drawSmartLabel(ctx, dzTxt, nm.x, nm.y, { font: lblFont('600', 9), fill: color, bg: GRAPH_LABEL_PLATE, key: 'dz' + item.si });
                            }
                        }
                        axisLen = f.dFar;
                    } else {
                        // Wypełniony wycinek (wierzchołek → łuk → wierzchołek)
                        ctx.beginPath();
                        ctx.moveTo(apex.x, apex.y);
                        for (var i = 0; i <= steps; i++) {
                            var a = geo.dir - half + (2 * half) * i / steps;
                            var pd = graphToScreen(geo.ox + geo.range * Math.cos(a), geo.oy + geo.range * Math.sin(a), bounds, w, h, pad);
                            ctx.lineTo(pd.x, pd.y);
                        }
                        ctx.closePath();
                        ctx.fillStyle = color + '22';
                        ctx.fill();
                        ctx.strokeStyle = color;
                        ctx.lineWidth = 2;
                        ctx.setLineDash([]);
                        ctx.stroke();
                    }
                    // Oś kierunku (przerywana) — przy „w górę" już narysowana wyżej, nie dubluj.
                    if (!geo.groundVanished) {
                        var axisEnd = graphToScreen(geo.ox + axisLen * Math.cos(geo.dir), geo.oy + axisLen * Math.sin(geo.dir), bounds, w, h, pad);
                        ctx.setLineDash([5, 4]);
                        ctx.lineWidth = 1;
                        ctx.beginPath(); ctx.moveTo(apex.x, apex.y); ctx.lineTo(axisEnd.x, axisEnd.y); ctx.stroke();
                        ctx.setLineDash([]);
                    }
                    // Poprzeczne linie granic FOV na zadanych odległościach (na=5;10;15)
                    if (!geo.groundVanished && geo.markDists && geo.markDists.length && geo.fov < 180) {
                        var uxN = Math.cos(geo.dir), uyN = Math.sin(geo.dir);  // oś
                        var pxu = -uyN, pyu = uxN;                            // prostopadła do osi
                        geo.markDists.forEach(function(md, mi) {
                            var halfW = md * Math.tan(half);
                            var cxD = geo.ox + md * uxN, cyD = geo.oy + md * uyN;
                            var mL = graphToScreen(cxD + halfW * pxu, cyD + halfW * pyu, bounds, w, h, pad);
                            var mR = graphToScreen(cxD - halfW * pxu, cyD - halfW * pyu, bounds, w, h, pad);
                            var mC = graphToScreen(cxD, cyD, bounds, w, h, pad);
                            ctx.strokeStyle = color; ctx.lineWidth = 1.5; ctx.setLineDash([2, 2]);
                            ctx.beginPath(); ctx.moveTo(mL.x, mL.y); ctx.lineTo(mR.x, mR.y); ctx.stroke();
                            ctx.setLineDash([]);
                            var wTxt = formatNum(2 * halfW) + ' @ ' + formatNum(md);
                            drawSmartLabel(ctx, wTxt, mC.x, mC.y, { font: lblFont('600', 10), fill: color, bg: GRAPH_LABEL_PLATE, key: 'mark' + item.si + '_' + mi });
                        });
                    }
                    // Etykieta kąta — drugorzędna (anty-kolizja, znika przy tłoku, wraca przy zoomie).
                    // Pomijamy gdy „w górę" (brak wycinka — etykietę zastępuje znacznik nieba).
                    if (!geo.groundVanished) {
                        var midA = graphToScreen(geo.ox + axisLen * 0.28 * Math.cos(geo.dir), geo.oy + axisLen * 0.28 * Math.sin(geo.dir), bounds, w, h, pad);
                        var angLabel = formatNum(geo.fov) + '°' + (geo.footprint ? '↔ ' + formatNum(geo.fovV) + '°↕' : '');
                        drawSmartLabel(ctx, angLabel, midA.x, midA.y, { font: lblFont('600', 11), fill: color, bg: GRAPH_LABEL_PLATE, key: 'ang' + item.si });
                    }
                    // Marker kamery (wierzchołek)
                    ctx.beginPath(); ctx.arc(apex.x, apex.y, 6, 0, Math.PI * 2);
                    ctx.fillStyle = color; ctx.fill();
                    ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.5; ctx.stroke();
                    var camTxt = geo.label || 'Kamera';
                    if (geo.oz > 0) camTxt += ' ↑' + formatNum(geo.oz);
                    // Marker kamery — kluczowy (force:true): zawsze widoczny, odsuwany od innych.
                    drawSmartLabel(ctx, camTxt, apex.x, apex.y, { font: lblFont('700', 10), fill: GRAPH_THEME_COLORS.pointLabel, bg: GRAPH_LABEL_PLATE, anchorR: 6, gap: 5, force: true, key: 'cam' + item.si });

                    // Znacznik celu — żeby od razu było widać, gdzie kamera celuje (bez zgadywania z siatki).
                    if (geo.targetX != null && geo.targetY != null) {
                        var tp = graphToScreen(geo.targetX, geo.targetY, bounds, w, h, pad);
                        ctx.beginPath(); ctx.arc(tp.x, tp.y, 5, 0, Math.PI * 2);
                        ctx.fillStyle = color; ctx.fill();
                        ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.5; ctx.stroke();
                        var celTxt = (geo.dirMode === 'krawędź')
                            ? ('brzeg ' + (geo.edgeSide === 'L' ? 'L' : 'P') + ' (' + formatNum(geo.targetX) + ', ' + formatNum(geo.targetY) + ')')
                            : ('cel (' + formatNum(geo.targetX) + ', ' + formatNum(geo.targetY)
                                + (geo.targetZ ? ', ' + formatNum(geo.targetZ) : '') + ')');
                        // Cel/brzeg — drugorzędny (anty-kolizja, znika przy tłoku, wraca przy zoomie).
                        drawSmartLabel(ctx, celTxt, tp.x, tp.y, { font: lblFont('600', 10), fill: color, bg: GRAPH_LABEL_PLATE, anchorR: 5, gap: 4, key: 'cel' + item.si });
                    }

                    // Wyliczony CEL osi (tryb krawędź 3D) — kropka + współrzędne, dokładnie jak gdy
                    // cel= podano w komendzie. Liczony przez parser z orientacji, NIE wpisywany do pola.
                    if (geo.celCalcX != null && geo.celCalcY != null) {
                        var cp = graphToScreen(geo.celCalcX, geo.celCalcY, bounds, w, h, pad);
                        ctx.beginPath(); ctx.arc(cp.x, cp.y, 5, 0, Math.PI * 2);
                        ctx.fillStyle = color; ctx.fill();
                        ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.5; ctx.stroke();
                        drawSmartLabel(ctx, 'cel (' + formatNum(geo.celCalcX) + ', ' + formatNum(geo.celCalcY) + ')',
                            cp.x, cp.y, { font: lblFont('600', 10), fill: color, bg: GRAPH_LABEL_PLATE, anchorR: 5, gap: 4, key: 'celc' + item.si });
                    }
                }

                // Narysuj punkty
                ctx.fillStyle = color;
                ctx.strokeStyle = color === '#2563eb' ? '#1d4ed8' : color;
                ctx.lineWidth = 1.5;
                ctx.font = lblFont('700', 11);
                ctx.textAlign = 'center';
                ctx.textBaseline = 'bottom';

                points.forEach(function(pt, idx) {
                    if (pt._hidden) return;
                    var p = graphToScreen(pt.x, pt.y, bounds, w, h, pad);
                    if (p.x < pad - 10 || p.x > w - pad + 10 || p.y < pad - 10 || p.y > h - pad + 10) return;
                    var radius = pt.r || 6;
                    ctx.beginPath();
                    ctx.arc(p.x, p.y, radius, 0, Math.PI * 2);
                    ctx.fill();
                    ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.5;
                    ctx.stroke();
                    ctx.fillStyle = color;
                    // Dla siatki — pokaż indeks; dla trójkąta czyste A/B/C; dla reszty label+numer
                    var txt;
                    if (geo.type === 'siatka') {
                        txt = (pt.label || 'P') + '(' + pt._ix + ',' + pt._iy + ')';
                    } else if (geo.type === 'trojkat') {
                        txt = pt.label || 'P';
                    } else {
                        txt = (pt.label || 'P') + (points.length > 1 ? (idx + 1) : '');
                    }
                    // Podpis punktu — szuka wolnego miejsca, by nie nakładać się na inne (force=kluczowy).
                    drawSmartLabel(ctx, txt, p.x, p.y, { font: lblFont('700', 10), fill: GRAPH_THEME_COLORS.pointLabel, anchorR: radius, gap: 3, force: true, key: 'pt' + item.si + '_' + idx });
                    // Plakietka wysokości (oś z) — drugorzędna, pomijana gdy brak miejsca.
                    if (geo.oz && showLabelDetail) {
                        drawSmartLabel(ctx, '▲z=' + formatNum(geo.oz), p.x, p.y, { font: lblFont('600', 9), fill: '#7c3aed', anchorR: radius, gap: 3, key: 'z' + item.si + '_' + idx });
                    }
                    // Poziom 2 (z bliska) — współrzędne, drugorzędne, pomijane przy kolizji.
                    if (labelDetailLevel >= 2 && geo.type === 'punkt') {
                        drawSmartLabel(ctx, '(' + formatNum(pt.x) + ', ' + formatNum(pt.y) + ')', p.x, p.y, { font: lblFont('600', 8), fill: '#64748b', anchorR: radius, gap: 3, key: 'co' + item.si + '_' + idx });
                    }
                    ctx.fillStyle = color;
                });
            });
        }


        function parseDivisionCommand(command) {
            var pipe = parsePipeCommand(command);
            if (pipe) return pipe;

            var text = String(command || '').toLowerCase().replace(/,/g, '.');
            var yMatch = text.match(/\by\s*=\s*(-?\d+(?:\.\d+)?)/);
            var y = yMatch ? parseFloat(yMatch[1]) : 0;

            var fixed = text.match(/od\s+(-?\d+(?:\.\d+)?)\s+do\s+(-?\d+(?:\.\d+)?)\s+co\s+(\d+(?:\.\d+)?)/);
            if (fixed) {
                var startVal = parseFloat(fixed[1]);
                var endVal = parseFloat(fixed[2]);
                var spacingVal = parseFloat(fixed[3]);
                // Use Math.ceil to ensure the last division is included and avoid zero count
                var countVal = Math.max(1, Math.ceil((endVal - startVal) / spacingVal));
                return {
                    start: startVal,
                    length: endVal - startVal,
                    spacing: spacingVal,
                    count: countVal,
                    mode: 'fixed',
                    y: y,
                };
            }

            var split = text.match(/podziel\s+(\d+(?:\.\d+)?)\s+na\s+(\d+)/);
            if (!split) return null;

            var mode = 'between';
            if (text.indexOf('kranc') !== -1 || text.indexOf('krańc') !== -1 || text.indexOf('od kraw') !== -1) mode = 'edges';
            if (text.indexOf('co ') !== -1 || text.indexOf('staly') !== -1 || text.indexOf('stały') !== -1) mode = 'fixed';

            var spacingMatch = text.match(/\bco\s+(\d+(?:\.\d+)?)/);
            return {
                start: 0,
                length: parseFloat(split[1]),
                count: parseInt(split[2], 10),
                spacing: spacingMatch ? parseFloat(spacingMatch[1]) : 0,
                mode: mode,
                y: y,
            };
        }

        function buildDivisionPoints(config) {
            if (config.axis) {
                return pointsFromPipeCommand(config);
            }
            var length = Math.abs(config.length || 0);
            var start = config.start || 0;
            var y = config.y || 0;
            var positions;

            if (config.mode === 'fixed') {
                var spacing = config.spacing || 20;
                var placement = calculatePegPositions(length, 1, 0, 0, spacing, 'fixed');
                if (placement.error) throw new Error(placement.error);
                positions = placement.positions;
            } else {
                var count = config.count || 1;
                var placement2 = calculatePegPositions(length, count, 0, 0, 0, config.mode || 'between');
                if (placement2.error) throw new Error(placement2.error);
                positions = placement2.positions;
            }

            return positions.map(function(pos) {
                return { x: start + pos, y: y };
            });
        }

        function isEngineeringCommand(parsedSeries) {
            return parsedSeries.length > 0 &&
                   parsedSeries.every(function(s) { return s.type === 'division' && s.data && s.data.axis; });
        }

        function renderAsEngineering(parsedSeries) {
            if (komendaViewCard) komendaViewCard.style.display = 'none';

            var cfg = parsedSeries[0].data;
            var L  = cfg.length;
            var ms = cfg.marginStart || 0;
            var me = cfg.marginEnd   || 0;
            var n  = cfg.count;
            var spacing = (cfg.spacings && cfg.spacings.length > 1) ? cfg.spacings : (cfg.spacing || 0);
            var mode   = cfg.mode || 'between';
            var origin = cfg.origin || 0;
            var unit   = cfg.unit   || STATE.eng.unit || 'cm';

            STATE.eng.axis = cfg.axis || 'X';
            STATE.eng.unit = unit;

            if (L <= 0) {
                drawEmptyCanvas();
                graphResult.textContent = 'Podaj dodatnią długość.';
                return;
            }

            if (parsedSeries.length > 1) {
                var allSeries = [];
                parsedSeries.forEach(function(item) {
                    try {
                        var pts = pointsFromPipeCommand(item.data);
                        allSeries.push({ points: pts, label: item.data.label || 'P', r: item.data.r });
                    } catch(e) {}
                });
                drawEngineeringCanvasMulti(L, ms, me, allSeries, origin);
            } else {
                var placement = calculatePegPositions(L, n, ms, me, spacing, mode);
                if (placement.error) {
                    drawEmptyCanvas();
                    graphResult.textContent = placement.error;
                    return;
                }
                var positions = placement.positions.map(function(p) { return p + origin; });
                drawEngineeringCanvas(L, ms, me, positions, positions.length, placement.step, origin);
            }

            var unit2 = unit;
            var placement2 = calculatePegPositions(L, n, ms, me, spacing, mode);
            var step2 = placement2.step || 0;
            var step2Str = Array.isArray(step2) ? step2.map(function (s) { return formatNum(s); }).join('/') : formatNum(step2);
            var positions2 = (placement2.positions || []).map(function(p) { return p + origin; });
            var txt = '' + formatNum(L) + ' ' + unit2;
            if (ms > 0 || me > 0) txt += '  ↔ marginesy: ' + formatNum(ms) + '/' + formatNum(me) + ' ' + unit2;
            txt += '\nOdstęp: ' + step2Str + (Array.isArray(step2) ? ' (naprzemiennie)' : '') + ' ' + unit2;
            txt += '\n\nPozycje:\n';
            positions2.forEach(function(pos, i) {
                txt += '  ' + (i + 1) + ': ' + formatNum(pos) + ' ' + unit2 + '\n';
            });
            graphResult.textContent = txt;
        }

        // [EN] Gdy true, updateGraph NIE auto-dopasowuje zakresu osi —
        // ustawiane przy ręcznej edycji pól "Zakres widoku", żeby ich nie nadpisywać.
        var skipBoundsFit = false;

        /* ============================================================
           [EN] SCENA RYSUNKU — rozdzielenie PARSOWANIA od RYSOWANIA.
           updateGraph() parsuje komendę raz i buduje `graphScene` (geometrie,
           podziały, funkcje, legenda). renderGraphScene() rysuje scenę w danym
           zakresie. Dzięki temu zoom/pan tylko przerysowują scenę w nowym
           zakresie (ostro, bez ponownego parsowania i bez auto-dopasowania),
           a dodanie nowego typu rysunku = nowy wpis sceny + gałąź renderu.
           ============================================================ */
        var graphScene = null;
        var graphHome  = null;   // zakres „domowy" (po auto-dopasowaniu) — do resetu i % zoomu
        var graphHiddenSeries = {};   // indeksy serii ukrytych klikiem w legendę
        var graphLegendEl = $('#graphLegend');

        function setGraphHome(b) {
            graphHome = { xMin: b.xMin, xMax: b.xMax, yMin: b.yMin, yMax: b.yMax, spanX: b.xMax - b.xMin };
            updateZoomLabel();
        }
        function updateZoomLabel() {
            if (typeof graphZoomLabel === 'undefined' || !graphZoomLabel) return;
            var b = getGraphBounds();
            var cur = b.xMax - b.xMin;
            var pct = (graphHome && graphHome.spanX > 0 && cur > 0) ? Math.round(graphHome.spanX / cur * 100) : 100;
            graphZoomLabel.textContent = pct + '%';
        }

        // [EN] Nagłówek „Zakres X/Y" liczony z bieżącego zakresu — odświeżany też przy zoom/pan,
        // żeby tekst pod rysunkiem zawsze zgadzał się z tym, co widać.
        function graphRangeHeader(bounds) {
            var xStepRaw = parseFloat(graphXStep && graphXStep.value);
            var yStepRaw = parseFloat(graphYStep && graphYStep.value);
            var xs = (isFinite(xStepRaw) && xStepRaw > 0) ? xStepRaw : niceGridStep(bounds.xMax - bounds.xMin);
            var ys = (isFinite(yStepRaw) && yStepRaw > 0) ? yStepRaw : niceGridStep(bounds.yMax - bounds.yMin);
            return 'Zakres X: ' + formatNum(bounds.xMin) + ' → ' + formatNum(bounds.xMax) + '   |   krok: ' + formatNum(xs) + '\n' +
                   'Zakres Y: ' + formatNum(bounds.yMin) + ' → ' + formatNum(bounds.yMax) + '   |   krok: ' + formatNum(ys) + '\n';
        }
        function setGraphResultText(scene, bounds) {
            if (!scene || scene.type !== 'graph' || typeof scene.bodyText !== 'string') return;
            graphResult.textContent = graphRangeHeader(bounds) + '\n' + scene.bodyText;
        }

        /* ============================================================
           [EN] ANTY-NAKŁADANIE ETYKIET — czytelność na pierwszym miejscu.
           Każda etykieta szuka wolnego miejsca wokół swojego punktu (góra/dół/
           bok/skos). Jeśli wszędzie koliduje z już narysowaną etykietą, jest
           pomijana (opts.force=true → mimo wszystko rysuje, dla podpisów
           kluczowych). Rejestr boksów zerujemy na starcie każdego renderu.
           ============================================================ */
        var graphLabelBoxes = [];
        var graphRenderedLabels = [];   // narysowane etykiety tej klatki (do klikania): {x1,y1,x2,y2,key}
        var graphPinnedLabels = {};     // klucze etykiet „przypiętych" — rysują linię do swojej kotwicy
        function resetGraphLabels() { graphLabelBoxes = []; graphRenderedLabels = []; }
        function graphRectsOverlap(a, b, m) {
            m = m || 0;
            return !(a.x2 + m < b.x1 || a.x1 - m > b.x2 || a.y2 + m < b.y1 || a.y1 - m > b.y2);
        }
        function graphRegisterLabelBox(box) { graphLabelBoxes.push(box); }
        // Rysuje `text` blisko (ax, ay), próbując kolejnych pozycji aż znajdzie wolną.
        // opts: { font, fill, anchorR (promień markera), gap, force }. Zwraca true jeśli narysowano.
        function drawSmartLabel(ctx, text, ax, ay, opts) {
            opts = opts || {};
            if (opts.font) ctx.font = opts.font;
            var tw = ctx.measureText(text).width;
            var th = opts.lineHeight || 12;
            var r = opts.anchorR || 0;
            var gap = (opts.gap != null) ? opts.gap : 4;
            var off = r + gap;
            var candidates = [
                { dx: 0,    dy: -off, align: 'center', base: 'bottom' },
                { dx: 0,    dy:  off, align: 'center', base: 'top'    },
                { dx:  off, dy: 0,    align: 'left',   base: 'middle' },
                { dx: -off, dy: 0,    align: 'right',  base: 'middle' },
                { dx:  off, dy: -off, align: 'left',   base: 'bottom' },
                { dx: -off, dy: -off, align: 'right',  base: 'bottom' },
                { dx:  off, dy:  off, align: 'left',   base: 'top'    },
                { dx: -off, dy:  off, align: 'right',  base: 'top'    }
            ];
            function boxFor(c) {
                var cx = ax + c.dx, cy = ay + c.dy, x1, x2, y1, y2;
                if (c.align === 'center') { x1 = cx - tw / 2; x2 = cx + tw / 2; }
                else if (c.align === 'left') { x1 = cx; x2 = cx + tw; }
                else { x1 = cx - tw; x2 = cx; }
                if (c.base === 'bottom') { y1 = cy - th; y2 = cy; }
                else if (c.base === 'top') { y1 = cy; y2 = cy + th; }
                else { y1 = cy - th / 2; y2 = cy + th / 2; }
                return { x1: x1, y1: y1, x2: x2, y2: y2, cx: cx, cy: cy, c: c };
            }
            function paint(box) {
                graphLabelBoxes.push(box);
                var key = opts.key || text;
                var pinned = !!graphPinnedLabels[key];
                var accent = opts.fill || GRAPH_THEME_COLORS.axisStroke;
                var bx = box.x1 - 3, by = box.y1 - 2, bw = (box.x2 - box.x1) + 6, bh = (box.y2 - box.y1) + 4;
                // Przypięta etykieta: linia do kotwicy (pod plakietką) + kropka na kotwicy.
                if (pinned) {
                    ctx.save();
                    ctx.strokeStyle = accent; ctx.lineWidth = 1; ctx.setLineDash([3, 2]);
                    ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo((box.x1 + box.x2) / 2, (box.y1 + box.y2) / 2); ctx.stroke();
                    ctx.setLineDash([]);
                    ctx.beginPath(); ctx.arc(ax, ay, 2.5, 0, Math.PI * 2); ctx.fillStyle = accent; ctx.fill();
                    ctx.restore();
                }
                if (opts.bg) {   // plakietka pod tekstem — oddziela go od linii i innych etykiet
                    ctx.fillStyle = opts.bg;
                    if (ctx.roundRect) { ctx.beginPath(); ctx.roundRect(bx, by, bw, bh, 3); ctx.fill(); }
                    else ctx.fillRect(bx, by, bw, bh);
                }
                if (opts.fill) ctx.fillStyle = opts.fill;
                ctx.textAlign = box.c.align; ctx.textBaseline = box.c.base;
                ctx.fillText(text, box.cx, box.cy);
                if (pinned) {   // obwódka — widać, że etykieta jest zaznaczona
                    ctx.save();
                    ctx.strokeStyle = accent; ctx.lineWidth = 1.5;
                    if (ctx.roundRect) { ctx.beginPath(); ctx.roundRect(bx, by, bw, bh, 3); ctx.stroke(); }
                    else ctx.strokeRect(bx, by, bw, bh);
                    ctx.restore();
                }
                // Rejestr do klikania (najświeższa klatka).
                graphRenderedLabels.push({ x1: box.x1, y1: box.y1, x2: box.x2, y2: box.y2, key: key });
            }
            for (var i = 0; i < candidates.length; i++) {
                var box = boxFor(candidates[i]);
                var hit = false;
                for (var j = 0; j < graphLabelBoxes.length; j++) {
                    if (graphRectsOverlap(box, graphLabelBoxes[j], graphLabelGap)) { hit = true; break; }
                }
                if (!hit) { paint(box); return true; }
            }
            // Brak wolnego miejsca → etykieta się chowa (także „kluczowe" — gdy naprawdę
            // jest za ciasno, zwłaszcza na telefonie). force tylko delikatnie ją ratuje:
            // rysuje na pierwszej pozycji wyłącznie gdy nie nachodzi mocno na inne.
            if (opts.force) {
                var fb = boxFor(candidates[0]);
                var clash = false;
                for (var k = 0; k < graphLabelBoxes.length; k++) {
                    if (graphRectsOverlap(fb, graphLabelBoxes[k], 0)) { clash = true; break; }
                }
                if (!clash) { paint(fb); return true; }
            }
            return false;
        }

        // [EN] Legenda smart jako HTML (lekki UI): zawsze czytelna, zawija się, a klik w chip
        // pokazuje/ukrywa serię (graphHiddenSeries). Nie zasłania rysunku jak legenda na canvasie.
        function renderGraphLegendDOM(legend) {
            if (!graphLegendEl) return;
            if (!legend || !legend.length) { graphLegendEl.hidden = true; graphLegendEl.textContent = ''; return; }
            graphLegendEl.hidden = false;
            graphLegendEl.textContent = '';
            legend.forEach(function(item) {
                var hidden = !!graphHiddenSeries[item.si];
                var chip = document.createElement('button');
                chip.type = 'button';
                chip.className = 'legend-chip' + (hidden ? ' is-hidden' : '');
                chip.setAttribute('aria-pressed', hidden ? 'false' : 'true');
                chip.title = hidden ? 'Pokaż serię' : 'Ukryj serię';
                var dot = document.createElement('span');
                dot.className = 'legend-dot';
                dot.style.background = item.color;
                var label = document.createElement('span');
                label.className = 'legend-text';
                label.textContent = item.text;
                chip.appendChild(dot);
                chip.appendChild(label);
                chip.addEventListener('click', function() {
                    graphHiddenSeries[item.si] = !graphHiddenSeries[item.si];
                    redrawGraphView();   // przerysuje canvas i odświeży stan chipów
                });
                graphLegendEl.appendChild(chip);
            });
        }

        function renderGraphScene(scene, bounds) {
            if (!scene || scene.type === 'empty') { drawGraphBase(bounds); updateZoomLabel(); return; }
            if (scene.type === 'engineering') { if (scene.render) scene.render(); return; }

            drawGraphBase(bounds);
            var ctx = graphCtx;
            var w = GRAPH_LOGICAL_W, h = GRAPH_LOGICAL_H, pad = GRAPH_PAD;

            // Filtr widoczności serii (klik w legendę chowa/pokazuje).
            var visibleGeos = (scene.geos || []).filter(function(g) { return !graphHiddenSeries[g.si]; });
            if (visibleGeos.length) drawGeometry(visibleGeos, bounds);

            (scene.divisions || []).forEach(function(item) {
                if (graphHiddenSeries[item.si]) return;
                var pts = item.points, color = item.color, labelPrefix = item.labelPrefix || 'P';
                pts.forEach(function(pt, idx) {
                    var p = graphToScreen(pt.x, pt.y, bounds, w, h, pad);
                    if (p.x < pad || p.x > w - pad || p.y < pad || p.y > h - pad) return;
                    var radius = pt.r || 7;
                    ctx.beginPath(); ctx.arc(p.x, p.y, radius, 0, Math.PI * 2);
                    ctx.fillStyle = color; ctx.fill();
                    ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.5; ctx.stroke();
                    drawSmartLabel(ctx, (pt.label || labelPrefix) + (idx + 1), p.x, p.y,
                        { font: lblFont('700', 12), fill: GRAPH_THEME_COLORS.pointLabel, anchorR: radius, gap: 4, force: true, key: 'div' + item.si + '_' + idx });
                });
            });

            (scene.functions || []).forEach(function(item) {
                if (graphHiddenSeries[item.si]) return;
                var fn;
                try { fn = compileGraphExpression(item.cmd); } catch (e) { return; }
                // Próbki ~1/px, ale z górnym limitem — chroni przed zbędnym kosztem na
                // bardzo szerokim kadrze (4K/fullscreen) i przy wielu funkcjach naraz.
                var samples = Math.min(2400, Math.max(300, w - pad * 2));
                var started = false;
                ctx.strokeStyle = item.color; ctx.lineWidth = 3; ctx.beginPath();
                for (var ii = 0; ii <= samples; ii++) {
                    var xi = bounds.xMin + (ii / samples) * (bounds.xMax - bounds.xMin);
                    var yi;
                    try { yi = fn(xi); } catch (e2) { started = false; continue; }
                    if (!isFinite(yi) || Math.abs(yi) > 1e8) { started = false; continue; }
                    var p = graphToScreen(xi, yi, bounds, w, h, pad);
                    if (!started) { ctx.moveTo(p.x, p.y); started = true; } else { ctx.lineTo(p.x, p.y); }
                }
                ctx.stroke();
            });

            renderGraphLegendDOM(scene.legend);

            updateZoomLabel();
        }

        function updateGraph() {
            var command = graphCommand.value.trim();
            var bounds = getGraphBounds();
            setCommandError('');
            // Domyślnie kadr wykresu (pion na mobilce); belka 1D ustawi sobie szeroki kadr niżej.
            if (typeof graphContainer !== 'undefined' && graphContainer) graphContainer.classList.remove('scene-eng');
            // Nowa komenda = świeża widoczność serii i odpięte etykiety; legendę pokaże render.
            graphHiddenSeries = {};
            graphPinnedLabels = {};
            if (graphLegendEl) { graphLegendEl.hidden = true; graphLegendEl.textContent = ''; }
            if (typeof updateGraphCmdBadge === 'function') updateGraphCmdBadge(command);
            STATE.graph.command = command;
            STATE.graph.xMin = bounds.xMin;
            STATE.graph.xMax = bounds.xMax;
            STATE.graph.yMin = bounds.yMin;
            STATE.graph.yMax = bounds.yMax;

            if (!command) {
                if (komendaViewCard) komendaViewCard.style.display = '';
                graphScene = { type: 'empty' };
                setGraphHome(bounds);
                drawGraphBase(bounds);
                graphResult.textContent = '';
                return;
            }

            try {
                // --- Wieloseria: wspólny parser komend ---
                var parsedSeries = parseCommandSeries(command);

                // Inteligentny routing: podział 1D → belka drewniana
                if (isEngineeringCommand(parsedSeries)) {
                    graphScene = { type: 'engineering', render: function() { renderAsEngineering(parsedSeries); } };
                    // Szeroki, krótki kadr dla poziomej belki (przed rysowaniem — by rozmiar canvasa był poprawny).
                    if (typeof graphContainer !== 'undefined' && graphContainer) graphContainer.classList.add('scene-eng');
                    renderAsEngineering(parsedSeries);
                    recordRecentCommand(command);
                    return;
                }

                // Wykres / geometria → pokaż Zakres widoku
                if (komendaViewCard) komendaViewCard.style.display = '';

                var rawSeries = parsedSeries.map(function(item) { return item.raw; });

                // Zbierz wszystkie punkty i geometrie ze wszystkich serii
                var allGeos = [];
                var resultLines = [];
                var colors = GRAPH_SERIES_COLORS;
                var hasDivision = false;
                var hasFunction = false;
                var hasProportional = false; // okrąg/wielokąt — wymaga równej skali osi
                var fnCommands = [];
                var fitPoints = [];          // punkty do fit-to-content (dopasowanie po pętli)

                parsedSeries.forEach(function(item, si) {
                    var s = item.raw;
                    var color = colors[si % colors.length];

                    // 1. Geometria 2D?
                    if (item.type === 'geometry') {
                        var geo = item.data;
                        if (geo.error) throw new Error(geo.error);
                        var pts = buildGeometryPoints(geo);
                        if (geo.type === 'okrag' || geo.type === 'wielokat' || geo.type === 'trojkat' || geo.type === 'widok') hasProportional = true;
                        allGeos.push({ geo: geo, points: pts, color: color, si: si });
                        var summary;
                        if (geo.type === 'rect') {
                            summary = 'Prostokąt ' + formatNum(geo.w) + '×' + formatNum(geo.h);
                        } else if (geo.type === 'siatka') {
                            summary = 'Siatka ' + formatNum(geo.w) + '×' + formatNum(geo.h) + ', co ' + formatNum(geo.dx) + '×' + formatNum(geo.dy) + ' (' + pts.length + ' pkt)';
                        } else if (geo.type === 'okrag') {
                            summary = 'Okrąg r=' + formatNum(geo.r) + ', środek (' + formatNum(geo.ox) + ', ' + formatNum(geo.oy) + ')';
                        } else if (geo.type === 'trojkat') {
                            summary = describeTriangle(pts, geo.pythagoras);
                        } else if (geo.type === 'wielokat' && geo.irregular) {
                            summary = describeIrregularPolygon(pts);
                        } else if (geo.type === 'wielokat') {
                            summary = 'Wielokąt foremny ' + geo.n + '-boczny, r=' + formatNum(geo.r) + ', środek (' + formatNum(geo.ox) + ', ' + formatNum(geo.oy) + ')';
                        } else if (geo.type === 'widok') {
                            summary = describeFov(geo);
                        } else {
                            summary = 'Punkt (' + formatNum(geo.x) + ', ' + formatNum(geo.y) + ')';
                        }
                        resultLines.push(summary);
                        // Zbierz punkty — fit-to-content nastąpi raz, po całej pętli.
                        for (var gi = 0; gi < pts.length; gi++) fitPoints.push(pts[gi]);
                        return;
                    }

                    // 2. Komenda podziału 1D?
                    if (item.type === 'division') {
                        hasDivision = true;
                        var division = item.data;
                        var pts = buildDivisionPoints(division);
                        allGeos.push({ geo: { type: 'division', division: division }, points: pts, color: color, si: si });
                        resultLines.push(commandSummary(division, pts));
                        // Podziały (belka 1D w trybie wykresu) — punkty też do fit-to-content,
                        // plus zero na osi X, by oś początku była widoczna.
                        for (var di = 0; di < pts.length; di++) fitPoints.push(pts[di]);
                        if (pts.length) fitPoints.push({ x: 0, y: pts[0].y });
                        return;
                    }

                    // 3. Funkcja matematyczna
                    hasFunction = true;
                    fnCommands.push({ cmd: s, color: color, si: si });
                });

                // Fit-to-content: dopasuj kadr do treści OD ZERA (nie zostawiamy zakresu po
                // poprzedniej komendzie). Tylko geometria/podziały; funkcje korzystają z pól
                // „Zakres widoku". Pomijamy przy ręcznej edycji pól (skipBoundsFit).
                if (!skipBoundsFit && fitPoints.length) {
                    var fitB = fitBoundsToPoints(fitPoints);
                    if (fitB) { setGraphBounds(fitB); bounds = getGraphBounds(); }
                }

                // Okrąg/wielokąt — zrównaj skalę osi, żeby koło było okrągłe (nie elipsa)
                if (hasProportional && !skipBoundsFit) {
                    equalizeGraphAspect();
                    bounds = getGraphBounds();
                }

                // Złóż scenę (parse→scene) i wyrenderuj. Zoom/pan przerysują ją
                // bez ponownego parsowania i bez auto-dopasowania zakresu.
                var geosToRender = allGeos.filter(function(item) { return item.geo.type !== 'division'; });
                var divisionsToRender = allGeos.filter(function(item) { return item.geo.type === 'division'; });

                fnCommands.forEach(function(item) {
                    resultLines.push('f(x) = ' + stripFunctionPrefix(item.cmd));
                });

                graphScene = {
                    type: 'graph',
                    proportional: hasProportional,   // okrąg/wielokąt/trójkąt/FOV — wymaga równej skali osi
                    geos: geosToRender,
                    divisions: divisionsToRender.map(function(item) {
                        return {
                            points: item.points,
                            color: item.color,
                            si: item.si,
                            labelPrefix: (item.geo.division && item.geo.division.label) || 'P'
                        };
                    }),
                    functions: fnCommands,
                    legend: (rawSeries.length > 1)
                        ? rawSeries.map(function(s, si) { return { text: s, color: colors[si % colors.length], si: si }; })
                        : null
                };

                bounds = getGraphBounds();
                setGraphHome(bounds);
                graphScene.bodyText = resultLines.join('\n\n') || ('Rysuję: ' + stripFunctionPrefix(command));
                renderGraphScene(graphScene, bounds);
                setGraphResultText(graphScene, bounds);
                recordRecentCommand(command);

            } catch (err) {
                graphScene = { type: 'empty' };
                drawGraphBase(bounds);
                setCommandError(err.message || 'Nieprawidłowa komenda.');
                graphResult.textContent = '' + err.message +
                    '\n\nPrzykłady:\n  f(x)=sin(x)\n  rect=400x300\n  siatka=400x300 | co=100x100\n  punkt=150;200 | label=A\n  x(d)=120/4 | m=10 | y=0';
            }
        }

        // [PL] Po „Uruchom" przewiń płynnie do karty wizualizacji (QoL — od razu widać efekt).
        function scrollToGraph() {
            var card = (graphCanvas && graphCanvas.closest) ? graphCanvas.closest('.card') : null;
            var target = card || document.getElementById('graphContainer') || graphCanvas;
            if (target && target.scrollIntoView) target.scrollIntoView({ behavior: _smoothOrAuto(), block: 'start' });
        }
        graphDrawBtn.addEventListener('click', function() {
            updateGraph();
            // poczekaj na układ po narysowaniu, potem przewiń
            requestAnimationFrame(scrollToGraph);
        });
        graphCommand.addEventListener('keydown', function(e) {
            if (e.key === 'Enter' && !e.shiftKey) {
                // Otwarte podpowiedzi — Enter wybiera sugestię (obsługuje autouzupełnianie), nie uruchamiaj
                var ac = document.getElementById('graphCommandAC');
                if (ac && ac.classList.contains('open')) return;
                e.preventDefault(); // textarea: nie wstawiaj nowej linii, tylko uruchom
                updateGraph();
            }
        });
        [graphXMin, graphXMax, graphYMin, graphYMax, graphXStep, graphYStep].forEach(function(input) {
            if (input) input.addEventListener('input', function() {
                // [EN] Ręczna zmiana zakresu — nie pozwól auto-dopasowaniu nadpisać wpisanej wartości
                skipBoundsFit = true;
                try { updateGraph(); } finally { skipBoundsFit = false; }
            });
        });
        document.addEventListener('click', function(e) {
            var chip = e.target.closest('.example-chip');
            if (!chip) return;
            var command = chip.getAttribute('data-command') || '';
            graphCommand.value = command;
            if (typeof updateGraphCmdBadge === 'function') updateGraphCmdBadge(command);
            updateGraph();
        });

        /* ============================================================
           [EN] CONSTANTS MODULE
           ============================================================ */
        // Liczbowa wartość stałej — liczba wprost albo wynik policzenia wartości-wyrażenia
        // („23%”→0.23, „5+5*2”→15). NaN, gdy nie sprowadza się do liczby poza kontekstem użycia.
        function constNumericValue(c) {
            if (_isFuncConst(c)) return NaN; // funkcja f(x) — nie ma jednej wartości
            if (typeof c.value === 'number') return c.value;
            var r = evalCalcExpression(String(c.value));
            return r && typeof r.value === 'number' && isFinite(r.value) ? r.value : NaN;
        }

        function renderConstants() {
            if (STATE.constants.length === 0) {
                // [EN] Safe DOM creation — no innerHTML, no XSS
                var emptyLi = document.createElement('li');
                emptyLi.className = 'empty-state';
                var iconDiv = document.createElement('div');
                iconDiv.className = 'icon';
                iconDiv.appendChild(_uiIcon('i-inbox'));
                var emptyP = document.createElement('p');
                emptyP.textContent = 'Brak zdefiniowanych stałych';
                emptyLi.appendChild(iconDiv);
                emptyLi.appendChild(emptyP);
                constList.replaceChildren();
                constList.appendChild(emptyLi);
                return;
            }

            constList.replaceChildren();
            STATE.constants.forEach(function(c, idx) {
                var li = document.createElement('li');
                li.className = 'const-item';

                // Własna jednostka (kind:'unit') — token bez wartości. Prosty wiersz: nazwa +
                // etykieta + sam kosz (bez quick-calc i „Użyj" — nie ma czego mnożyć).
                if (c.kind === 'unit') {
                    var uInfo = document.createElement('div');
                    uInfo.className = 'info';
                    var uName = document.createElement('div');
                    uName.className = 'name';
                    uName.textContent = c.name || c.unit;
                    var uDet = document.createElement('div');
                    uDet.className = 'detail';
                    uDet.textContent = 'własna jednostka · ' + c.unit + ' · ' + (c.dimensionless !== false ? 'bezwymiarowa' : 'wymiarowa');
                    uInfo.appendChild(uName);
                    uInfo.appendChild(uDet);
                    var uActions = document.createElement('div');
                    uActions.className = 'actions';
                    var uDel = document.createElement('button');
                    uDel.className = 'btn btn-sm btn-danger del-const';
                    uDel.setAttribute('data-idx', idx);
                    uDel.appendChild(_uiIcon('i-trash')); uDel.setAttribute('aria-label', 'Usuń jednostkę');
                    uActions.appendChild(uDel);
                    li.appendChild(uInfo);
                    li.appendChild(uActions);
                    constList.appendChild(li);
                    return;
                }

                // [EN] Safe DOM creation — no innerHTML, no XSS
                var infoDiv = document.createElement('div');
                infoDiv.className = 'info';
                var nameDiv = document.createElement('div');
                nameDiv.className = 'name';
                nameDiv.textContent = c.name;
                var detailDiv = document.createElement('div');
                detailDiv.className = 'detail';
                var rawVal = String(c.value);
                var isPlainNum = /^-?[\d.,]+$/.test(rawVal);
                var clsInfo = classifyConstValue(rawVal);
                detailDiv.textContent = (isPlainNum ? formatNum(parseFloat(rawVal.replace(',', '.'))) : rawVal)
                    + (c.unit ? ' ' + c.unit : '')
                    + (clsInfo.mode === 'op' ? '  ·  operacja'
                       : clsInfo.mode === 'func' ? '  ·  funkcja f(x)' : '');
                infoDiv.appendChild(nameDiv);
                infoDiv.appendChild(detailDiv);

                var actionsDiv = document.createElement('div');
                actionsDiv.className = 'actions';
                var useBtn = document.createElement('button');
                useBtn.className = 'btn btn-sm btn-primary use-const';
                useBtn.setAttribute('data-idx', idx);
                useBtn.textContent = 'Użyj';
                var delBtn = document.createElement('button');
                delBtn.className = 'btn btn-sm btn-danger del-const';
                delBtn.setAttribute('data-idx', idx);
                delBtn.appendChild(_uiIcon('i-trash')); delBtn.setAttribute('aria-label', 'Usuń stałą');
                actionsDiv.appendChild(useBtn);
                actionsDiv.appendChild(delBtn);

                li.appendChild(infoDiv);
                li.appendChild(actionsDiv);

                // [EN] Quick-calc row
                var quickDiv = document.createElement('div');
                quickDiv.className = 'quick-calc';
                // [EN] Safe DOM creation — no innerHTML, no XSS
                var multLabel = document.createElement('span');
                multLabel.style.fontSize = '0.75rem';
                multLabel.style.color = 'var(--text-muted)';
                multLabel.textContent = 'Pomnóż przez:';
                var multInput = document.createElement('input');
                multInput.type = 'number';
                multInput.className = 'quick-mult';
                multInput.value = '1';
                multInput.step = 'any';
                multInput.inputMode = 'decimal';
                multInput.setAttribute('aria-label', 'Mnożnik');
                var resultSpan = document.createElement('span');
                resultSpan.className = 'quick-result';
                resultSpan.id = 'quickResult' + idx;
                var nv0 = constNumericValue(c);
                resultSpan.textContent = '= ' + (isFinite(nv0) ? formatNum(nv0) : rawVal);
                quickDiv.appendChild(multLabel);
                quickDiv.appendChild(multInput);
                quickDiv.appendChild(resultSpan);
                li.appendChild(quickDiv);

                constList.appendChild(li);
            });

            if (!constList.dataset.bound) {
                constList.dataset.bound = 'true';
                // [EN] Quick-calc events — use event delegation once
                constList.addEventListener('input', function(e) {
                    var input = e.target.closest('.quick-mult');
                    if (!input) return;
                    var li = input.closest('.const-item');
                    var useBtn = li.querySelector('.use-const');
                    var idx = parseInt(useBtn.getAttribute('data-idx'), 10);
                    var mult = parseFloat(input.value) || 1;
                    var resultSpan = li.querySelector('.quick-result');
                    if (resultSpan && STATE.constants[idx]) {
                        var nv = constNumericValue(STATE.constants[idx]);
                        var result = nv * mult;
                        resultSpan.textContent = isFinite(result)
                            ? '= ' + formatNum(result) + (STATE.constants[idx].unit ? ' ' + STATE.constants[idx].unit : '')
                            : '= ?';
                    }
                });

                constList.addEventListener('click', function(e) {
                    var delBtn = e.target.closest('.del-const');
                    if (delBtn) {
                        var idx = parseInt(delBtn.getAttribute('data-idx'), 10);
                        var removedConst = STATE.constants[idx];
                        var name = removedConst ? removedConst.name : '';
                        STATE.constants.splice(idx, 1);
                        saveConstants();
                        registerCustomUnits(); // gdy to była własna jednostka — wycofaj z silnika
                        renderConstants();
                        showToast('Usunięto: ' + (name || 'stałą'), '', !removedConst ? null : {
                            action: 'Cofnij',
                            onAction: function() {
                                if (STATE.constants.indexOf(removedConst) !== -1) return;
                                STATE.constants.splice(Math.min(idx, STATE.constants.length), 0, removedConst);
                                saveConstants();
                                registerCustomUnits();
                                renderConstants();
                                showToast('Przywrócono: ' + (name || 'stałą'), 'success');
                            }
                        });
                        return;
                    }

                    var useBtn = e.target.closest('.use-const');
                    if (useBtn) {
                        var idx2 = parseInt(useBtn.getAttribute('data-idx'), 10);
                        var c = STATE.constants[idx2];
                        if (c) {
                            var li = useBtn.closest('.const-item');
                            var multInput = li.querySelector('.quick-mult');
                            var mult = parseFloat(multInput.value) || 1;
                            var nv = constNumericValue(c);
                            // Stała-FUNKCJA → wstaw „nazwa(" do kalkulatora, kursor w nawiasie (podaj x).
                            if (_isFuncConst(c)) {
                                var insF = c.name + '(';
                                calcExpr.value = insF;
                                switchTab('calculator');
                                calcExpr.focus();
                                calcExpr.setSelectionRange(insF.length, insF.length);
                                showToast('' + c.name + '( … ) — podaj x', '');
                                return;
                            }
                            // Stała-KOMENDA (nieliczbowa, wygląda jak komenda) → do pola Komendy,
                            // nie do kalkulatora. Wstawiamy nazwę — rozwinie ją resolveCommandConstants.
                            if (!isFinite(nv) && looksLikeCommand(String(c.value))) {
                                graphCommand.value = c.name;
                                switchTab('komenda');
                                updateGraph();
                                if (typeof updateGraphCmdBadge === 'function') updateGraphCmdBadge(graphCommand.value.trim());
                                showToast('Wstawiono komendę: ' + c.name, 'success');
                                return;
                            }
                            // Mnożnik 1 → wstaw symbolicznie nazwę (rozwinie się na żywo i zostaje czytelna).
                            // Inaczej: iloczyn liczbowy, a gdy wartość niesprowadzalna do liczby — „mult*nazwa".
                            // Stała-OPERACJA (np. „×5+2%") potrzebuje lewego operandu — wstawiamy samą
                            // nazwę (mnożnik nie ma sensu: „2*marża" → „2**5+2” byłoby błędne).
                            var insert, toastVal;
                            var isOpConst = classifyConstValue(String(c.value)).mode === 'op';
                            if (isOpConst || mult === 1) { insert = c.name; toastVal = isFinite(nv) ? formatNum(nv) : c.name; }
                            else if (isFinite(nv)) { insert = String(nv * mult); toastVal = formatNum(nv * mult); }
                            else { insert = String(mult) + '*' + c.name; toastVal = insert; }
                            calcExpr.value = insert;
                            calcExpr.setSelectionRange(calcExpr.value.length, calcExpr.value.length);
                            liveEval();
                            switchTab('calculator');
                            showToast('' + c.name + ' × ' + mult + ' = ' + toastVal, 'success');
                        }
                    }
                });
            }
        }

        addConstBtn.addEventListener('click', function() {
            var name = constName.value.trim();
            var valueStr = constValue.value.trim();
            var unit = constUnit.value.trim();

            // Własna jednostka (wariant A): PUSTA wartość + podana j.m. → rejestrujemy token jako
            // jednostkę (np. „os."). Nazwa opcjonalna (domyślnie = token). Bez konwersji — jedzie
            // z liczbą i sumuje się z samą sobą. [[project_kalkulator_notepad_planning]]
            if (!valueStr && unit) {
                var uKey = unit.toLowerCase();
                if (CALC_UNITS[uKey] && !CALC_UNITS[uKey].custom) {
                    showToast('„' + unit + '" to już wbudowana jednostka', 'error'); return;
                }
                if (STATE.constants.some(function(c) { return c.kind === 'unit' && String(c.unit).toLowerCase() === uKey; })) {
                    showToast('Taka jednostka już istnieje', 'error'); return;
                }
                var dimensionless = constUnitDimensionless ? constUnitDimensionless.checked : true;
                STATE.constants.push({ name: name || unit, value: '', unit: unit, kind: 'unit', dimensionless: dimensionless });
                saveConstants();
                registerCustomUnits();
                renderConstants();
                constName.value = ''; constValue.value = ''; constUnit.value = '';
                if (constUnitDimensionless) constUnitDimensionless.checked = true; // reset do domyślnego
                showToast('Dodano jednostkę: ' + unit + (dimensionless ? ' (bezwymiarowa)' : ' (wymiarowa)'), 'success');
                return;
            }

            if (!name) { showToast('Podaj nazwę stałej', 'error'); return; }
            if (!valueStr) { showToast('Podaj wartość stałej', 'error'); return; }

            // Wartość: liczba ALBO wyrażenie/komenda/operacja („23%", „5+5*2", „5+5*vat",
            // „100 - 23%", „×5+2%"). Akceptujemy, jeśli da się policzyć w bieżącym kontekście
            // albo zawiera „%" (wynik zależny od kontekstu użycia). Zapisujemy SUROWY tekst —
            // rozwija się przy każdym użyciu.
            var cls = classifyConstValue(valueStr);
            var valueOk;
            if (cls.mode === 'func') {
                // Funkcja jednej zmiennej x — _valueIsFunc już potwierdził kompilację jako f(x).
                valueOk = true;
            } else if (cls.mode === 'op') {
                // Niedokończona operacja — sama się nie policzy. Sprawdzamy po doklejeniu
                // operandu (np. „×5+2%" → „1*5+2%"), żeby odrzucić śmieci typu „**5".
                var probeOp = evalCalcExpression('1' + cls.norm);
                valueOk = !!(probeOp && (probeOp.value !== null || probeOp.big)) || /%/.test(valueStr);
            } else {
                var probe = evalCalcExpression(valueStr);
                valueOk = (probe && (probe.value !== null || probe.text != null || probe.big))
                    || /%/.test(valueStr)
                    || looksLikeCommand(valueStr); // wyrywek komendy, np. „x=120/4 ,, @edges"
            }
            if (!valueOk) { showToast('Nieprawidłowa wartość, wyrażenie, operacja lub komenda', 'error'); return; }

            STATE.constants.push({ name: name, value: valueStr, unit: unit });
            saveConstants();
            renderConstants();
            constName.value = '';
            constValue.value = '';
            constUnit.value = '';
            showToast('Dodano: ' + name, 'success');
        });

        /* ============================================================
           [EN] Keyboard Support for Calculator
           ============================================================ */
        document.addEventListener('keydown', function(e) {
            if (STATE.activeTab !== 'calculator') return;
            // [EN] Ignore if user is typing in an input
            if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA' || e.target.tagName === 'SELECT') return;
            // Skróty z modyfikatorem (⌘C, Ctrl+R…) nie są klawiszami kalkulatora — „c” z ⌘ robiło AC.
            if (e.metaKey || e.ctrlKey || e.altKey) return;
            // Otwarte okno (⚙️, ściąga, historia, notatnik, menu) ma własne klawisze;
            // Esc zamykał okno i jednocześnie czyścił działanie.
            var bc = document.body.classList;
            if (bc.contains('settings-open') || bc.contains('help-open') || bc.contains('history-open') || bc.contains('notepad-open') ||
                (_itemMenu && !_itemMenu.hidden) || (_calcCopyMenu && !_calcCopyMenu.hidden)) return;
            // Enter/spacja na przycisku poza padem (⚙️, Historia, Ściąga…) mają go nacisnąć,
            // a nie liczyć „=”. Przycisk padu z fokusem dalej działa jak klawiatura kalkulatora.
            if ((e.key === 'Enter' || e.key === ' ') && e.target.closest &&
                e.target.closest('button, a[href], [role="button"], [role="menuitem"], [role="tab"]') &&
                !e.target.closest('#calcGrid')) return;

            var key = e.key;
            if (key >= '0' && key <= '9') { handleCalcAction(key); return; }
            if (key === '.') { handleCalcAction('.'); return; }
            if (key === '+') { handleCalcAction('+'); e.preventDefault(); return; }
            if (key === '-') { handleCalcAction('−'); e.preventDefault(); return; }
            if (key === '*') { handleCalcAction('×'); e.preventDefault(); return; }
            if (key === '/') { handleCalcAction('÷'); e.preventDefault(); return; }
            if (key === 'Enter') { handleCalcAction('='); e.preventDefault(); return; }
            if (key === '=') { _insertCalcExprText('='); e.preventDefault(); return; } // [EN] klawiatura — wpisz =, nie evaluate
            if (key === 'Escape' || key === 'c' || key === 'C') { handleCalcAction('AC'); return; }
            if (key === 'Backspace') { handleCalcAction('⌫'); e.preventDefault(); return; }
            if (key === '%') { handleCalcAction('%'); return; }
        });

        /* ============================================================
           [EN] PWA — Service Worker Registration
           ============================================================ */
        function isDebugOrigin() {
            // e2e ścieżki produkcyjnej: SW zostaje także na localhost
            try { if (localStorage.getItem('matm0_sw_local') === '1') return false; } catch (e) {}
            var host = window.location.hostname;
            return (
                window.location.protocol !== 'https:' ||
                host === 'localhost' ||
                host === '127.0.0.1' ||
                host === '0.0.0.0' ||
                host === '::1'
            );
        }

        function clearLocalServiceWorker() {
            var cleanupKey = 'matm0_dev_sw_cleanup_done';
            var tasks = [];

            if ('serviceWorker' in navigator) {
                tasks.push(
                    navigator.serviceWorker.getRegistrations().then(function(registrations) {
                        return Promise.all(registrations.map(function(reg) {
                            return reg.unregister();
                        }));
                    })
                );
            }

            if ('caches' in window) {
                tasks.push(
                    caches.keys().then(function(names) {
                        return Promise.all(names.map(function(name) {
                            if (name.indexOf('matm0-calc') === 0) {
                                return caches.delete(name);
                            }
                            return Promise.resolve(false);
                        }));
                    })
                );
            }

            return Promise.all(tasks).then(function() {
                if (navigator.serviceWorker && navigator.serviceWorker.controller && !sessionStorage.getItem(cleanupKey)) {
                    sessionStorage.setItem(cleanupKey, 'true');
                    window.location.replace(window.location.pathname + '?dev-cache-clear=' + Date.now());
                }
            });
        }

        /* ============================================================
           [EN] Graceful PWA update — baner zgody zamiast nagłego reloadu
           ───────────────────────────────────────────────────────────
           Wzorzec: nowy SW czeka (waiting) → pokazujemy baner „Odśwież" →
           klik wysyła skip-waiting → nowy SW przejmuje kontrolę →
           controllerchange przeładowuje stronę DOKŁADNIE RAZ (bez pętli,
           bez gubienia wpisanego wyrażenia w trakcie pisania).
           ============================================================ */
        var swRegistration = null;
        var swRefreshing = false;
        var swWaitingWorker = null;
        var swSoftUpdateVersion = null; // [EN] nowsza wersja na serwerze bez waiting SW (sam version.js się zmienił)

        function fetchRemoteAppVersion() {
            return fetch('./version.js?_v=' + Date.now(), { cache: 'no-store' })
                .then(function(r) { return r.ok ? r.text() : ''; })
                .then(function(text) {
                    var m = text && text.match(/APP_VERSION\s*=\s*['"]([^'"]+)['"]/);
                    return m ? m[1] : null;
                })
                .catch(function() { return null; });
        }
        function getCachedAppVersions() {
            if (!('caches' in window)) return Promise.resolve([]);
            return caches.keys().then(function(keys) {
                return keys
                    .filter(function(k) { return k.indexOf('matm0-calc-') === 0; })
                    .map(function(k) { return k.replace(/^matm0-calc-/, ''); });
            });
        }
        function newestVersionLabel(labels) {
            if (!labels || !labels.length) return null;
            var cmp = typeof compareAppVersions === 'function' ? compareAppVersions : null;
            var best = labels[0];
            if (!cmp) return best;
            for (var i = 1; i < labels.length; i++) {
                if (cmp(labels[i], best) > 0) best = labels[i];
            }
            return best;
        }
        function showUpdateBanner(worker, remoteVer) {
            swWaitingWorker = worker || (swRegistration && swRegistration.waiting) || null;
            swSoftUpdateVersion = (!swWaitingWorker && remoteVer) ? remoteVer : null;
            if (!updateBanner || (!swWaitingWorker && !swSoftUpdateVersion)) return;
            updateBanner.classList.add('is-visible');
            updateBanner.setAttribute('aria-hidden', 'false'); updateBanner.inert = false;
            var label = updateBanner.querySelector('.update-banner-text');
            var verLabel = remoteVer || swSoftUpdateVersion;
            if (label && verLabel) label.textContent = 'Dostępna wersja ' + verLabel;
            else if (label) fetchRemoteAppVersion().then(function(ver) {
                if (label && ver) label.textContent = 'Dostępna wersja ' + ver;
            });
        }
        function hideUpdateBanner() {
            if (!updateBanner) return;
            updateBanner.classList.remove('is-visible');
            updateBanner.setAttribute('aria-hidden', 'true'); updateBanner.inert = true; // ukryte = poza Tabem i czytnikiem
            swSoftUpdateVersion = null;
        }
        function purgeAppCaches() { // [EN] wyczyść Cache Storage przed przeładowaniem po update (model OCR zostaje)
            if (!('caches' in window)) return Promise.resolve();
            return caches.keys().then(function(keys) {
                return Promise.all(keys.map(function(k) { return window.isModelsCache(k) ? false : caches.delete(k); }));
            });
        }
        function markAssetBustForReload() { // [EN] wymusza świeże URL-e JS/CSS po przeładowaniu
            try { sessionStorage.setItem('matm0_asset_bust', String(Date.now())); } catch (e) {}
        }
        function postMessageToAllSwWorkers(action) {
            if (!('serviceWorker' in navigator)) return Promise.resolve();
            if (navigator.serviceWorker.controller) {
                try { navigator.serviceWorker.controller.postMessage({ action: action }); } catch (e) {}
            }
            return navigator.serviceWorker.getRegistrations().then(function(regs) {
                regs.forEach(function(reg) {
                    [reg.active, reg.waiting, reg.installing].forEach(function(worker) {
                        if (!worker) return;
                        try { worker.postMessage({ action: action }); } catch (e) {}
                    });
                });
            });
        }
        function unregisterAllServiceWorkers() {
            if (!('serviceWorker' in navigator)) return Promise.resolve();
            return navigator.serviceWorker.getRegistrations().then(function(regs) {
                return Promise.all(regs.map(function(reg) { return reg.unregister(); }));
            });
        }
        function hardReloadApp(bustKey) { // [EN] pełny reload z cache-bust — jeden param, bez stosu refresh= w URL
            var path = window.location.pathname || './';
            var hash = window.location.hash || '';
            var key = bustKey || '_sw';
            var params = new URLSearchParams(window.location.search || '');
            ['_sw', '_refresh', 'refresh', 'dev-cache-clear'].forEach(function (k) { params.delete(k); });
            params.set(key, String(Date.now()));
            var qs = params.toString();
            window.location.replace(path + (qs ? '?' + qs : '') + hash);
        }
        function forceHardCacheRefresh(opts) { // [EN] przycisk odśwież — pełne czyszczenie SW + cache + reload
            opts = opts || {};
            if (forceHardCacheRefresh._busy) return;
            forceHardCacheRefresh._busy = true;
            var btn = cacheRefreshBtn;
            if (btn && !opts.silent) btn.classList.add('spinning');
            swRefreshing = true;
            hideUpdateBanner();
            if (!opts.silent) showToast('Czyszczenie cache…', '');
            markAssetBustForReload();
            var fallbackTimer = setTimeout(function() {
                console.warn('[EN] forceHardCacheRefresh timeout — reloading anyway');
                hardReloadApp('refresh');
            }, 8000);
            return postMessageToAllSwWorkers('purge-caches')
                .then(function() { return purgeAppCaches(); })
                .then(unregisterAllServiceWorkers)
                .then(function() { return purgeAppCaches(); })
                .then(function() {
                    clearTimeout(fallbackTimer);
                    if (!opts.silent) showToast('Przeładowuję…', '');
                    hardReloadApp('refresh');
                })
                .catch(function(err) {
                    clearTimeout(fallbackTimer);
                    console.warn('[EN] forceHardCacheRefresh failed, reloading anyway:', err);
                    hardReloadApp('refresh');
                });
        }
        var swApplyReloadTimer = null;
        function applyUpdate() {
            if (!swWaitingWorker && !swSoftUpdateVersion) { hideUpdateBanner(); return; }
            hideUpdateBanner();
            showToast('Aktualizuję…', '');
            swRefreshing = true;
            markAssetBustForReload();
            if (swApplyReloadTimer) { clearTimeout(swApplyReloadTimer); swApplyReloadTimer = null; }
            if (swWaitingWorker) {
                postMessageToAllSwWorkers('purge-caches');
                function postSkip() { swWaitingWorker.postMessage({ action: 'skip-waiting' }); }
                purgeAppCaches().then(postSkip).catch(postSkip);
                swApplyReloadTimer = setTimeout(function() {
                    if (!swRefreshing) return;
                    purgeAppCaches().then(unregisterAllServiceWorkers).finally(function() { hardReloadApp('refresh'); });
                }, 3500);
                return;
            }
            // [EN] soft update — serwer ma nowszą wersję, ale SW jeszcze nie przeszedł w waiting
            purgeAppCaches().then(function() {
                if (swRegistration) return swRegistration.unregister();
            }).catch(function() {}).finally(function() { hardReloadApp('refresh'); });
        }
        function resolveUpdateNotice(remoteVer, installedVer, showFeedback) {
            var localVer = window.APP_VERSION || 'v0';
            var cmp = typeof compareAppVersions === 'function' ? compareAppVersions : null;
            var serverNewer = remoteVer && cmp && cmp(remoteVer, localVer) > 0;
            var cacheStale = remoteVer && cmp && cmp(remoteVer, installedVer) > 0;
            if (!navigator.serviceWorker.controller) return false;
            if (swRegistration && swRegistration.waiting) {
                showUpdateBanner(swRegistration.waiting, remoteVer);
                if (showFeedback) showToast('Dostępna wersja ' + (remoteVer || installedVer), '');
                return true;
            }
            if (serverNewer || cacheStale) {
                showUpdateBanner(null, remoteVer);
                if (showFeedback) showToast('Dostępna wersja ' + (remoteVer || ''), '');
                return true;
            }
            return false;
        }
        function checkForUpdates(showFeedback) {
            if (!swRegistration) { if (showFeedback) showToast('Brak aktywnej aktualizacji', ''); return; }
            if (showFeedback) showToast('Sprawdzam aktualizacje…', '');
            var localVer = window.APP_VERSION || 'v0';
            Promise.all([
                swRegistration.update(),
                fetchRemoteAppVersion(),
                getCachedAppVersions()
            ]).then(function(results) {
                var remoteVer = results[1];
                var cacheVers = results[2];
                var installedVer = newestVersionLabel(cacheVers) || localVer;
                if (resolveUpdateNotice(remoteVer, installedVer, showFeedback)) return;
                var attempts = 0;
                function pollForWaiting() {
                    if (resolveUpdateNotice(remoteVer, installedVer, showFeedback)) return;
                    if (attempts++ < 6) { setTimeout(pollForWaiting, 400); return; }
                    if (showFeedback) showToast('Masz najnowszą wersję (' + localVer + ')', 'success');
                }
                pollForWaiting();
            }).catch(function() {});
        }
        window.__checkForUpdates = checkForUpdates;

        if (updateBannerBtn) updateBannerBtn.addEventListener('click', applyUpdate);
        if (updateBannerClose) updateBannerClose.addEventListener('click', hideUpdateBanner);

        if ('serviceWorker' in navigator) {
            // Reload RAZ po przejęciu kontroli przez nowy SW — tylko gdy wcześniej
            // już był jakiś kontroler (czyli to AKTUALIZACJA, nie pierwsza instalacja).
            var swHadController = !!navigator.serviceWorker.controller;
            navigator.serviceWorker.addEventListener('controllerchange', function() {
                if (!swHadController || !swRefreshing) return;
                if (swApplyReloadTimer) { clearTimeout(swApplyReloadTimer); swApplyReloadTimer = null; }
                purgeAppCaches().finally(hardReloadApp);
            });
            navigator.serviceWorker.addEventListener('message', function(event) {
                if (!event.data || event.data.action !== 'sw-updated' || !swHadController || !swRefreshing) return;
                if (swApplyReloadTimer) { clearTimeout(swApplyReloadTimer); swApplyReloadTimer = null; }
                purgeAppCaches().finally(hardReloadApp);
            });

            window.addEventListener('load', function() {
                if (isDebugOrigin()) {
                    clearLocalServiceWorker().catch(function(err) {
                        console.warn('[EN] Local Service Worker cleanup failed:', err);
                    });
                    return;
                }

                navigator.serviceWorker.register('sw.js', { scope: './', updateViaCache: 'none' })
                    .then(function(reg) {
                        swRegistration = reg;
                        console.log('[EN] Service Worker registered:', reg.scope);
                        // Update już czeka (np. zainstalowany w innej karcie).
                        if (reg.waiting && navigator.serviceWorker.controller) showUpdateBanner(reg.waiting, null);
                        // Nowy update w trakcie tej sesji.
                        reg.addEventListener('updatefound', function() {
                            var newWorker = reg.installing;
                            if (!newWorker) return;
                            newWorker.addEventListener('statechange', function() {
                                if (newWorker.state === 'installed' && navigator.serviceWorker.controller) {
                                    fetchRemoteAppVersion().then(function(ver) {
                                        showUpdateBanner(newWorker, ver);
                                    });
                                }
                            });
                        });
                        checkForUpdates(false); // sprawdź od razu po starcie
                    })
                    .catch(function(err) {
                        console.warn('[EN] Service Worker registration failed:', err);
                    });

                // Auto-sprawdzanie po powrocie do karty (długo otwarte karty też złapią update).
                document.addEventListener('visibilitychange', function() {
                    if (document.visibilityState === 'visible') checkForUpdates(false);
                });
            });
        }

        // [EN] Cache Refresh Button — pełne czyszczenie SW + Cache Storage + bust assetów
        /* ── K15 — sesja: iOS często ubija PWA w tle, a po powrocie pole było puste
           i widok wracał do kalkulatora. Zapis przy ukryciu strony, odczyt przy starcie;
           starsza niż doba sesja jest pomijana (wczorajsze działanie już nikomu nie pomaga). */
        var SESSION_MAX_AGE = 24 * 3600 * 1000;
        function saveSession() {
            try {
                localStorage.setItem(STORAGE_KEYS.session, JSON.stringify({
                    expr: calcExpr ? calcExpr.value : '',
                    tab: STATE.activeTab || 'calculator',
                    notes: document.body.classList.contains('notepad-open'),
                    ts: Date.now(),
                }));
            } catch (e) {}
        }
        function restoreSession() {
            var ses = null;
            try { ses = JSON.parse(localStorage.getItem(STORAGE_KEYS.session) || 'null'); } catch (e) {}
            if (!ses || typeof ses !== 'object' || !(Date.now() - (ses.ts || 0) < SESSION_MAX_AGE)) return;
            if (typeof ses.expr === 'string' && ses.expr && calcExpr && !calcExpr.value) {
                calcExpr.value = ses.expr.slice(0, 2000);
                liveEval();
            }
            if (ses.tab && ses.tab !== 'calculator' && panels[ses.tab]) switchTab(ses.tab);
            if (ses.notes) setTimeout(function() { if (!document.body.classList.contains('notepad-open')) openNotepad(); }, 0);
        }
        document.addEventListener('visibilitychange', function() {
            if (document.visibilityState === 'hidden') saveSession();
        });
        window.addEventListener('pagehide', saveSession);

        /* ── K14 — kopia zapasowa danych (.json) + trwała pamięć ──────────────────
           Safari potrafi skasować localStorage strony nieużywanej przez 7 dni (także
           gdy apkę otwiera się w przeglądarce, a nie z ekranu głównego). persist()
           prosi o wyłączenie tego sprzątania; kopia w pliku to druga linia obrony.
           Kopia trzyma SUROWE wartości kluczy — przy wczytaniu nic nie trzeba
           przeliczać, a loadFromStorage po przeładowaniu robi zwykłe migracje. */
        var BACKUP_KEYS = [STORAGE_KEYS.notepads, STORAGE_KEYS.notepadGlobals, STORAGE_KEYS.history,
            STORAGE_KEYS.constants, STORAGE_KEYS.settings, STORAGE_KEYS.recentCommands, THEME_PREF_KEY];
        var BACKUP_APP = 'smart-kalkulator';
        function _requestPersistentStorage() {
            try {
                if (navigator.storage && navigator.storage.persisted && navigator.storage.persist) {
                    navigator.storage.persisted().then(function(on) { if (!on) return navigator.storage.persist(); })
                        .catch(function() {});
                }
            } catch (e) {}
        }
        function buildBackup() {
            flushNotepadPersist();
            var data = {};
            BACKUP_KEYS.forEach(function(k) {
                try { var v = localStorage.getItem(k); if (v != null) data[k] = v; } catch (e) {}
            });
            return { app: BACKUP_APP, version: window.APP_VERSION || '', createdAt: new Date().toISOString(), data: data };
        }
        // Zwraca { backup, summary } albo rzuca Error z komunikatem dla użytkownika.
        function parseBackup(text) {
            var obj;
            try { obj = JSON.parse(text); } catch (e) { throw new Error('To nie jest plik kopii (zły JSON).'); }
            if (!obj || obj.app !== BACKUP_APP || !obj.data || typeof obj.data !== 'object') {
                throw new Error('To nie jest kopia Smart Kalkulatora.');
            }
            var notes = 0, hist = 0;
            Object.keys(obj.data).forEach(function(k) {
                if (BACKUP_KEYS.indexOf(k) === -1) delete obj.data[k];   // obce klucze pomijamy
                else if (typeof obj.data[k] !== 'string') delete obj.data[k];
            });
            try { notes = (JSON.parse(obj.data[STORAGE_KEYS.notepads] || '{}').notes || []).length; } catch (e) {}
            try { hist = JSON.parse(obj.data[STORAGE_KEYS.history] || '[]').length; } catch (e) {}
            return { backup: obj, notes: notes, history: hist };
        }
        function restoreBackup(backup) {
            _npPersistFrozen = true;
            BACKUP_KEYS.forEach(function(k) {
                try {
                    if (Object.prototype.hasOwnProperty.call(backup.data, k)) localStorage.setItem(k, backup.data[k]);
                    else localStorage.removeItem(k);
                } catch (e) {}
            });
        }
        function _backupFilename() {
            var d = new Date();
            var pad = function(n) { return n < 10 ? '0' + n : '' + n; };
            return 'smart-kalkulator-kopia-' + d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()) + '.json';
        }
        (function initBackupUI() {
            var saveBtn = $('#settingsBackupSave');
            var loadBtn = $('#settingsBackupLoad');
            var fileIn = $('#settingsBackupFile');
            var confirmBox = $('#settingsBackupConfirm');
            var confirmText = $('#settingsBackupConfirmText');
            var pending = null;
            function hideConfirm() { pending = null; if (confirmBox) confirmBox.hidden = true; }
            if (saveBtn) saveBtn.addEventListener('click', function() {
                try {
                    var blob = new Blob([JSON.stringify(buildBackup(), null, 1)], { type: 'application/json' });
                    var url = URL.createObjectURL(blob);
                    var a = document.createElement('a');
                    a.href = url; a.download = _backupFilename(); a.rel = 'noopener';
                    document.body.appendChild(a); a.click(); document.body.removeChild(a);
                    setTimeout(function() { URL.revokeObjectURL(url); }, 1000);
                    showToast('⬇ Zapisano kopię danych', 'success');
                } catch (e) { showToast('Nie udało się zapisać kopii', 'error'); }
            });
            if (loadBtn && fileIn) loadBtn.addEventListener('click', function() { fileIn.value = ''; fileIn.click(); });
            if (fileIn) fileIn.addEventListener('change', function() {
                var f = fileIn.files && fileIn.files[0];
                if (!f) return;
                f.text().then(function(text) {
                    var parsed = parseBackup(text);
                    pending = parsed.backup;
                    var when = '';
                    try { when = new Date(parsed.backup.createdAt).toLocaleString('pl-PL', { dateStyle: 'short', timeStyle: 'short' }); } catch (e) {}
                    if (confirmText) confirmText.textContent = 'Kopia' + (when ? ' z ' + when : '') + ' — notatki: ' +
                        parsed.notes + ', wpisy historii: ' + parsed.history + '. Zastąpi obecne dane na tym urządzeniu.';
                    if (confirmBox) confirmBox.hidden = false;
                }).catch(function(err) {
                    hideConfirm();
                    showToast('' + ((err && err.message) || 'Nie udało się wczytać pliku'), 'error');
                });
            });
            var yes = $('#settingsBackupConfirmYes'), no = $('#settingsBackupConfirmNo');
            if (no) no.addEventListener('click', hideConfirm);
            if (yes) yes.addEventListener('click', function() {
                if (!pending) return;
                restoreBackup(pending);
                hideConfirm();
                showToast('Wczytano kopię — przeładowuję', 'success');
                setTimeout(function() { location.reload(); }, 600);
            });
        })();
        _requestPersistentStorage();

        if (cacheRefreshBtn) {
            cacheRefreshBtn.addEventListener('click', function() {
                forceHardCacheRefresh();
            });
        }

        /* ============================================================
           [EN] Settings Modal — domyślna waluta + silnik kursów
           ============================================================ */
        // Lista podpowiadana w selectcie: zawsze popularne + cokolwiek mamy w kursach.
        var COMMON_CURRENCIES = ['PLN', 'EUR', 'USD', 'GBP', 'CHF', 'CZK', 'NOK', 'SEK', 'DKK', 'JPY', 'CAD', 'AUD', 'UAH', 'HUF'];

        function buildCurrencyOptions() {
            if (!settingDefaultCurrency) return;
            var seen = {};
            var codes = [];
            function add(c) { c = String(c).toUpperCase(); if (!seen[c]) { seen[c] = 1; codes.push(c); } }
            COMMON_CURRENCIES.forEach(add);
            var rates = STATE.fx.rates || {};
            Object.keys(rates).forEach(add);
            add(STATE.settings.defaultCurrency); // gdyby ktoś miał egzotyk z poza listy
            // PLN na górze, reszta alfabetycznie.
            codes.sort(function(a, b) {
                if (a === 'PLN') return -1; if (b === 'PLN') return 1;
                return a < b ? -1 : a > b ? 1 : 0;
            });
            settingDefaultCurrency.innerHTML = '';
            codes.forEach(function(c) {
                var opt = document.createElement('option');
                opt.value = c;
                opt.textContent = c === 'PLN' ? 'PLN — zł (domyślnie)' : c;
                settingDefaultCurrency.appendChild(opt);
            });
            settingDefaultCurrency.value = STATE.settings.defaultCurrency;
        }

        // Wypełnia selecty domyślnych jednostek z CALC_UNIT_CATEGORIES (DRY — bez listy w HTML).
        // Pierwsza opcja = „Bazowa (auto)" (''); dalej po jednej pozycji na DISTINCT współczynnik
        // (aliasy typu kn/kt/węzły zwijają się do jednej). Sama baza pomijana (jest jako „auto").
        // Kategorie z sensownym autodoborem (drabinka ≥2 sensowne stopnie). Kąt: tylko deg — pomijamy.
        var _AUTO_UNIT_CATS = { speed: 1, length: 1, mass: 1, volume: 1, time: 1, area: 1, data: 1 };

        // T2-10 — presety domyślnych jednostek (⚙️); „custom" = ręczna edycja selectów.
        var _UNIT_PROFILE_PRESETS = {
            default: { speed: '__auto__', length: '__auto__', mass: '__auto__', volume: '__auto__', time: '__auto__', area: '__auto__', data: '__auto__', angle: '' },
            build: { speed: 'km/h', length: 'm', mass: 'kg', volume: 'l', time: 'h', area: 'm2', data: '__auto__', angle: '' },
            it: { speed: '__auto__', length: '__auto__', mass: '__auto__', volume: '__auto__', time: '__auto__', area: '__auto__', data: 'gb', angle: '' },
            travel: { speed: 'km/h', length: 'km', mass: '__auto__', volume: 'l', time: 'h', area: '__auto__', data: '__auto__', angle: '' }
        };

        function _unitsMatchProfile(units, preset) { // [EN] Compare current defaultUnits with a preset map
            return Object.keys(preset).every(function(cat) {
                return (units[cat] || '') === (preset[cat] || '');
            });
        }

        function _detectUnitProfile() { // [EN] Infer profile id from saved defaultUnits (fallback when unitProfile missing)
            var du = STATE.settings.defaultUnits || {};
            var keys = Object.keys(_UNIT_PROFILE_PRESETS);
            for (var i = 0; i < keys.length; i++) {
                if (_unitsMatchProfile(du, _UNIT_PROFILE_PRESETS[keys[i]])) return keys[i];
            }
            return 'custom';
        }

        function applyUnitProfile(profileId, opts) { // T2-10 — nadpisz defaultUnits presetem (bez „custom")
            opts = opts || {};
            if (profileId === 'custom' || !_UNIT_PROFILE_PRESETS[profileId]) return;
            var preset = _UNIT_PROFILE_PRESETS[profileId];
            if (!STATE.settings.defaultUnits) STATE.settings.defaultUnits = {};
            Object.keys(preset).forEach(function(cat) { STATE.settings.defaultUnits[cat] = preset[cat]; });
            STATE.settings.unitProfile = profileId;
            if (!opts.silent) saveSettings();
        }

        function syncUnitProfileSelect() {
            if (!settingUnitProfile) return;
            var prof = STATE.settings.unitProfile;
            if (prof !== 'custom' && !_UNIT_PROFILE_PRESETS[prof]) prof = _detectUnitProfile();
            if (prof !== 'custom' && prof !== STATE.settings.unitProfile) STATE.settings.unitProfile = prof;
            settingUnitProfile.value = prof === 'custom' || _UNIT_PROFILE_PRESETS[prof] ? prof : 'custom';
        }

        function buildUnitOptions() {
            if (!settingUnitSelects.length) return;
            settingUnitSelects.forEach(function(sel) {
                var cat = sel.getAttribute('data-unit-cat');
                var def = CALC_UNIT_CATEGORIES[cat];
                if (!def) return;
                sel.innerHTML = '';
                var base = document.createElement('option');
                base.value = '';
                base.textContent = 'Jednostka robocza (pierwsza wpisana)';
                sel.appendChild(base);
                if (_AUTO_UNIT_CATS[cat]) {
                    var autoOpt = document.createElement('option');
                    autoOpt.value = '__auto__';
                    autoOpt.textContent = 'Czytelnie (auto-dobór)';
                    sel.appendChild(autoOpt);
                }
                var baseKey = String(def.base).toLowerCase();
                var seenFactor = {};
                Object.keys(def.units).forEach(function(u) {
                    var f = def.units[u];
                    if (seenFactor[f]) return;        // zwiń aliasy o tym samym współczynniku
                    seenFactor[f] = 1;
                    var key = u.toLowerCase();
                    if (key === baseKey) return;       // baza już jest jako „auto"
                    var opt = document.createElement('option');
                    opt.value = key;
                    opt.textContent = CALC_UNIT_DISPLAY[key] || u;
                    sel.appendChild(opt);
                });
                sel.value = (STATE.settings.defaultUnits && STATE.settings.defaultUnits[cat]) || '';
            });
        }

        // K23 — ręczne odświeżenie kursów (wcześniej tylko przy starcie / po czasie).
        (function initFxRefreshBtn() {
            var btn = $('#settingsFxRefresh');
            if (!btn) return;
            btn.addEventListener('click', function() {
                if (STATE.fx.loading) return;
                STATE.fx.error = null;
                document.addEventListener('matm0-fx-updated', function onFx() {
                    document.removeEventListener('matm0-fx-updated', onFx);
                    btn.disabled = false;
                    updateFxStatusLine();
                    if (STATE.fx.error && !_fxReady()) showToast('Nie udało się pobrać kursów — sprawdź połączenie', 'error');
                    else showToast('Kursy odświeżone' + (STATE.fx.date ? ' (' + _formatFxDatePl(STATE.fx.date) + ')' : ''), 'success');
                });
                btn.disabled = true;
                loadFxRates();
                updateFxStatusLine();
                if (!STATE.fx.loading) { // loadFxRates wyszedł od razu (np. brak fetch) — „done” nie przyjdzie
                    document.dispatchEvent(new CustomEvent('matm0-fx-updated'));
                }
            });
        })();
        function updateFxStatusLine() {
            if (!settingsFxStatus) return;
            var msg;
            if (STATE.fx.loading) msg = 'Pobieram kursy…';
            else if (!_fxReady()) msg = STATE.fx.error ? 'Kursy: brak połączenia (offline)' : 'Kursy jeszcze niepobrane';
            else msg = 'Źródło kursów: ' + fxSourceLabel(STATE.fx.source) + (STATE.fx.date ? ' · ' + _formatFxDatePl(STATE.fx.date) : '');
            settingsFxStatus.textContent = msg;
        }

        // Checkbox zapasowego źródła: w trybie 'auto' backup jest wbudowany (merge), więc N/A.
        function syncFxBackupRow() {
            if (!settingFxBackup) return;
            settingFxBackup.checked = STATE.settings.fxBackup !== false;
            var isAuto = STATE.settings.fxEngine === 'auto';
            settingFxBackup.disabled = isAuto;
            if (settingFxBackupRow) settingFxBackupRow.classList.toggle('is-na', isAuto);
        }

        // Wiersz „Model odczytu wzorów”: widoczny, gdy cokolwiek z modelu jest w cache (też przerwane pobranie), z zajętym rozmiarem (js/model-store.js).
        var modelRow = $('#settingsModelRow'), modelConfirm = $('#settingsModelConfirm');
        function syncModelRow() {
            if (!modelRow || !window.MATM0_MODELS) return;
            modelConfirm.hidden = true;
            window.MATM0_MODELS.status('formulanet-s').then(function(st) {
                modelRow.hidden = !(st.haveBytes > 0);
                if (st.haveBytes > 0) $('#settingsModelSize').textContent = (st.haveBytes / 1e6).toFixed(1).replace('.', ',') + ' MB';
            }, function() { modelRow.hidden = true; });
        }
        if (modelRow) {
            $('#settingsModelRemove').addEventListener('click', function() { modelConfirm.hidden = false; });
            $('#settingsModelConfirmNo').addEventListener('click', function() { modelConfirm.hidden = true; });
            $('#settingsModelConfirmYes').addEventListener('click', function() {
                window.MATM0_MODELS.remove('formulanet-s').then(function() {
                    modelRow.hidden = true; modelConfirm.hidden = true;
                    showToast('Model usunięty', 'success');
                }, function() { showToast('Nie udało się usunąć modelu', 'error'); });
            });
        }
        function openSettings() {
            buildCurrencyOptions();
            syncUnitProfileSelect();
            buildUnitOptions();
            // Zaznacz aktualny silnik.
            var radios = document.querySelectorAll('#settingFxEngine input[name="fxEngine"]');
            radios.forEach(function(r) { r.checked = (r.value === STATE.settings.fxEngine); });
            syncFxBackupRow();
            syncFoldSetting(STATE.settings.notepadFold);
            if (settingNotepadAutoUnit) settingNotepadAutoUnit.value = STATE.settings.notepadAutoUnit || 'safe';
            if (settingNotepadUnitMix) settingNotepadUnitMix.value = STATE.settings.notepadUnitMix || 'strict';
            if (settingNotepadSumUnit) settingNotepadSumUnit.value = STATE.settings.notepadSumUnit || 'inherit'; // domyślne od v1.04.24
            if (settingCalcLayout) settingCalcLayout.value = STATE.settings.calcLayout === 'sentence' ? 'sentence' : 'keypad';
            if (settingStandardLiveHint) settingStandardLiveHint.checked = !!STATE.settings.standardLiveHint;
            if (settingStandardAutocomplete) settingStandardAutocomplete.checked = !!STATE.settings.standardAutocomplete;
            if (settingSuggestOnEmpty) settingSuggestOnEmpty.checked = !!STATE.settings.suggestOnEmpty;
            if (settingCalcFormulaRoom) settingCalcFormulaRoom.checked = !!STATE.settings.calcFormulaRoomAlways;
            if (settingEqualsSteps) settingEqualsSteps.checked = !!STATE.settings.equalsOpensSteps;
            if (settingCurrencyCompactSymbols) settingCurrencyCompactSymbols.checked = STATE.settings.currencyCompactSymbols !== false;
            if (settingUnitNames) settingUnitNames.value = STATE.settings.unitNames || 'typed';
            _npSyncFontSize(true);
            updateFxStatusLine();
            syncModelRow();
            if (settingsVersion) settingsVersion.textContent = 'Wersja ' + (window.APP_VERSION || '—');
            document.body.classList.add('settings-open');
            settingsModal.setAttribute('aria-hidden', 'false'); settingsModal.inert = false;
            dialogOpened(settingsModal, settingsClose);
            settingsBackdrop.setAttribute('aria-hidden', 'false');
            // Kursy mogą być stare/niepobrane — odśwież w tle, by status był aktualny.
            ensureFxRates();
        }
        function closeSettings() {
            if (!document.body.classList.contains('settings-open')) return;
            document.body.classList.remove('settings-open');
            settingsModal.setAttribute('aria-hidden', 'true'); settingsModal.inert = true; // zamknięte = poza Tabem
            settingsBackdrop.setAttribute('aria-hidden', 'true');
            dialogClosed(settingsModal);
        }

        if (settingsBtn) settingsBtn.addEventListener('click', openSettings);
        if (settingsClose) settingsClose.addEventListener('click', closeSettings);
        if (settingsCheckUpdate) settingsCheckUpdate.addEventListener('click', function() {
            if (typeof window.__checkForUpdates === 'function') window.__checkForUpdates(true);
            else showToast('Aktualizacje niedostępne (brak SW)', '');
        });
        if (settingsBackdrop) settingsBackdrop.addEventListener('click', closeSettings);
        document.addEventListener('keydown', function(e) {
            if (e.key === 'Escape' && document.body.classList.contains('settings-open')) closeSettings();
        });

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
        var _npListQuery = '';                         // filtr wyszukiwania na liście notatek
        // T3-13 — wbudowane szablony (surowy tekst notatki)
        var _NP_TEMPLATES = [
            // [PL] Każda linia MUSI się liczyć przy DOMYŚLNYCH ustawieniach (notepadUnitMix 'strict').
            // Stary tekst (5,60pln×100km, razem(usd) z pozycji w zł) dawał „—" i „1 150 $" z 1150 zł —
            // przykład do nauki pokazywał błędy. Pilnuje tego smoke „learn example computes".
            { id: 'przyklad-jednostki', title: 'Przykład: wyjazd', learn: true, text: 'Nocleg: 115 usd × 4 os\nPaliwo: 5,60 usd × 40\nrazem(usd)\nNa osobę: @razem / 4\nW złotych: @razem na zł\n' },
            { id: 'remont', title: 'Remont', text: 'Farba: \nGips: \nTaśma: \nRazem\n' },
            { id: 'wyjazd', title: 'Wyjazd', text: 'Dystans km: \nSpalanie l/100: \nPaliwo l: \nKoszt: \nRazem\n' },
            { id: 'faktura', title: 'Faktura VAT', text: 'Netto: \nVAT 23%: \nBrutto: \n' },
            // Roczny PIT na skali — liczby przykładowe (każda linia liczy się od razu; podmień na swoje).
            { id: 'pit', title: 'PIT (skala)', text: 'Przychód: 120 000 zł\nKoszty: 20 000 zł\nSkładki: 10 000 zł\nDochód: @przychód - @koszty - @składki\nPodatek: pit @dochód\nZaliczki: 7 000 zł\nDopłata: @podatek - @zaliczki\nLiniowo byłoby: pit liniowy @dochód\n' }
        ];
        var _NP_WS_LABELS = { // T1-2 — etykiety wyników Warsztatu przy wysyłce do notatnika
            wsAreaResult: 'Pole netto', wsCovResult: 'Pokrycie', wsVolResult: 'Objętość',
            wsGridResult: 'Siatka', wsSlResult: 'Nachylenie', wsPyResult: 'Piramida',
            wsFovResult: 'FOV', wsFovNeedResult: 'FOV potrzebny', wsElResult: 'Przewód',
            wsEnResult: 'Energia', wsVdResult: 'Spadek napięcia', wsConvResult: 'Konwersja'
        };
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
            if (opts.open) openNotepad();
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
        function npExport(format) { // T3-14 — .txt / .md / share (+ warianty z wynikami)
            if (format === 'copy-current') { npCopyCurrentNote(); return; }
            if (format === 'share-current') { npShareCurrentNote(); return; }
            var withResults = String(format || '').indexOf('-computed') >= 0;
            var fmt = format === 'md' || format === 'md-computed' ? 'md' : 'txt';
            var body = _npExportBody(fmt, withResults);
            if (!body.trim()) { showToast('Notatnik jest pusty', 'error'); return; }
            var fname = _npExportFilename(fmt, withResults);
            var mime = fmt === 'md' ? 'text/markdown' : 'text/plain';
            function downloadFallback() {
                try {
                    var blob = new Blob([body], { type: mime + ';charset=utf-8' });
                    var url = URL.createObjectURL(blob);
                    var a = document.createElement('a');
                    a.href = url; a.download = fname; a.rel = 'noopener';
                    document.body.appendChild(a); a.click(); document.body.removeChild(a);
                    URL.revokeObjectURL(url);
                    showToast('⬇ Zapisano ' + fname, 'success');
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
        var _NP_LABEL_RE = /^([^:]*\p{L}[^:]*):\s*(.+)$/u;
        // „@nazwa: wartość" → zmienna dzielona między wszystkimi notatkami (ale NIE w kalkulatorze).
        var _NP_GLOBAL_RE = /^@\s*([\p{L}][\p{L}\p{N}_]*)\s*:\s*(.+)$/u;
        var _NP_TOTAL_RE = /^(razem|suma|total)$/i;
        var _NP_SUBTOTAL_RE = /^(subtotal|półsuma|podsuma)$/i;
        var _NP_FMT = (typeof window !== 'undefined' && window.MATM0_NP_FMT) || null;
        var _NP_SECTION_RE = /^-{3,}\s*$/;
        var _NP_ALIGN_MAP = { left: '', center: '< ', right: '> ', justify: '| ' }; // T6-4 — prefixy wyrównania linii
        var _npEngineInst = null;
        function _npEngineDeps() { // [EN] MATM0_NP_ENGINE — mutable refs + getters dla globals/settings
            return {
                get globals() { return _npGlobals; },
                get settings() { return STATE.settings || {}; },
                get constants() { return STATE.constants || []; },
                calcUnits: CALC_UNITS,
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
        function _npParseAlign(line) {
            var s = String(line || '');
            if (s.startsWith('> ')) return { align: 'right', body: s.slice(2) };
            if (s.startsWith('< ')) return { align: 'center', body: s.slice(2) };
            if (s.startsWith('| ')) return { align: 'justify', body: s.slice(2) };
            return { align: 'left', body: s };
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
            _npGlobals = _npEngine().rebuildGlobals(_npNotes);
        }
        function saveGlobals() {
            try { localStorage.setItem(STORAGE_KEYS.notepadGlobals, JSON.stringify(_npGlobals)); } catch (e) {}
        }
        function evalNotepadLines(text) { return _npEngine().evalLines(text); }
        function _npListVars(text) { return _npEngine().listVars(text); }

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
            if (!npEditorInner) return;
            var v = Math.round(Number(px) || 0);
            npEditorInner.style.setProperty('--np-gutter-drag-x', v + 'px');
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
            var prep = _npParseAlign(b.text);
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
            var kbOpen = vv && vv.height < window.innerHeight * 0.75;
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
            var head = document.querySelector('.np-head');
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
                reel.style.transition = anim ? 'transform 180ms cubic-bezier(.22,.9,.28,1)' : 'none';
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
            if (!npEditor || !npBody || document.activeElement !== npBody) return;
            var a = npBody.selectionStart, b = npBody.selectionEnd;
            if (a == null || b == null || a !== b) return;
            var r = _npCaretRectFromMirror(npBody, a);
            if (!r) return;
            var er = npEditor.getBoundingClientRect();
            var pad = 8;
            if (r.bottom > er.bottom - pad) npEditor.scrollTop += Math.ceil(r.bottom - (er.bottom - pad));
            else if (r.top < er.top + pad) npEditor.scrollTop -= Math.ceil((er.top + pad) - r.top);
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
        function _npChipFlow(chip, key, shown) {
            var map = _npChipMemo.map, prev = map[key], now = Date.now();
            var changed = !!prev && prev.text !== shown;
            var from = changed ? prev.text : (prev && now < prev.until ? prev.from : null);
            map[key] = from == null ? { text: shown, from: null, until: 0 }
                : { text: shown, from: from, until: changed ? now + _ROLL_MS : prev.until };
            chip.dataset.npKey = key;
            if (from == null) return;
            chip.textContent = from;
            chip.setAttribute('data-nf', '');
            numberFlow(chip, shown, _appendResultMarkup);
            chip.dataset.nfRoll = '1'; // [EN] po wstawieniu do kolumny: płynna szerokość (flowWidth)
            // [EN] kolejne ułożenie w trakcie toczenia: animacja idzie DALEJ (ujemne opóźnienie), nie od nowa —
            //      restart pokazywał starą liczbę jeszcze raz (nagranie Mateusza 2026-11-30: miganie 120 000 ↔ 10 000)
            var left = map[key].until - now;
            if (!changed && left < _ROLL_MS) {
                chip.style.setProperty('--nf-delay', -(_ROLL_MS - left) + 'ms');
                chip.dataset.nfLeft = String(Math.max(0, left));
            }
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
                // „?” zamiast „—”: linia wygląda na działanie, ale się nie policzyła — dymek mówi, co zrobić.
                res.textContent = '?';
                res.classList.add('np-res-warn');
                res.dataset.eq = 'Nie umiem policzyć tej linii./|Spróbuj zapisu „Nazwa: 2 * 95 zł”./|Pełna lista: ⋯ → Ściąga notatnika';
                res.setAttribute('aria-label', 'Linia bez wyniku — ' + res.dataset.eq.replace(/\/\|/g, ' '));
            } else if (kind === 'pending') {
                res.textContent = '…';
                res.classList.add('np-res-warn');
                res.dataset.eq = 'Pobieram kursy walut…';
            } else if (kind === 'calc' || kind === 'total' || kind === 'subtotal') {
                // W kolumnie sama data — dzień tygodnia rozpychał kolumnę i łamał tekst obok (telefon);
                // pełny wynik z dniem tygodnia jest w dymku („= 2.11.2026 (poniedziałek)”).
                var shown = String(info.text).replace(/\s*\((poniedziałek|wtorek|środa|czwartek|piątek|sobota|niedziela)\)/, '');
                if (shown !== String(info.text)) res.dataset.eqFull = '1';
                if (info.negated) shown = '− ' + shown; // zaliczka / rabat / zwrot — odejmowane od sumy
                if (_needsTightMarkup(shown)) _setResultMarkup(res, shown);
                else res.textContent = shown;
                if (key != null) _npChipFlow(res, key, shown);
                if (info.negated) res.classList.add('np-res-minus');
                res.dataset.eq = info.resolved || info.exprPart || '';
                if (info.smart) res.classList.add('np-res-smart'); // policzone z „zwykłego zdania” — dymek mówi jak
                // długi wynik (np. data z dniem tygodnia) jest w kolumnie ucięty „…” — pełny tekst w dymku
                if (String(info.text).length > 14 || res.dataset.eqFull) res.dataset.eq = (res.dataset.eq ? res.dataset.eq + '/|' : '') + '= ' + info.text;
                if (info.negated) res.dataset.eq = (res.dataset.eq ? res.dataset.eq + '/|' : '') + 'Odejmuje się od sumy (zaliczka / rabat / zwrot). Chcesz dodać? Napisz „+” przed kwotą.';
                if (info.isGrand) {
                    res.classList.add('np-res-grand');
                    res.dataset.eq = (res.dataset.eq ? res.dataset.eq + '/|' : '') + 'Suma całej notatki (wszystkie sekcje)';
                }
                // „razem” pominęło linie bez wyniku — nie udajemy pełnej sumy
                if (info.sumSkipped && info.sumSkipped.length) {
                    var n = info.sumSkipped.length;
                    res.classList.add('np-res-partial');
                    var word = n === 1 ? 'linię' : (n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 12 || n % 100 > 14) ? 'linie' : 'linii');
                    res.dataset.eq = (res.dataset.eq ? res.dataset.eq + '/|' : '') +
                        'Uwaga: pominięto ' + n + ' ' + word + ' bez wyniku (nr ' + info.sumSkipped.join(', ') + ')';
                }
                res.setAttribute('aria-label', 'Wynik ' + info.text + (res.dataset.eq ? ', z: ' + res.dataset.eq.replace(/\/\|/g, '. ') : ''));
            }
            else if (key != null) delete _npChipMemo.map[key]; // [EN] „?” / „…” nie toczy i nie jest punktem startu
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
            if (_needsTightMarkup(sec.text)) _setResultMarkup(res, sec.text); else res.textContent = sec.text;
            if (key != null) _npChipFlow(res, key, sec.text);
            var eq = 'Suma sekcji „' + sec.name + '”: ' + sec.count + ' ' + _npPlural(sec.count, 'pozycja', 'pozycje', 'pozycji');
            if (sec.skipped.length) {
                res.classList.add('np-res-partial');
                eq += '/|Uwaga: pominięto ' + sec.skipped.length + ' ' + _npPlural(sec.skipped.length, 'linię', 'linie', 'linii') + ' bez wyniku (nr ' + sec.skipped.join(', ') + ')';
            }
            res.dataset.eq = eq;
            res.setAttribute('aria-label', eq.replace(/\/\|/g, '. ') + ' — ' + sec.text);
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
            if (_npChipMemo.note !== _npCurrentId || _npChipMemo.count !== mirrorLines.length) {
                _npChipMemo = { note: _npCurrentId, count: mirrorLines.length, map: {} };
            }
            var oldChipW = {}; // [EN] szerokości chipów sprzed przebudowy — start płynnej szerokości
            npGutter.querySelectorAll('[data-np-key]').forEach(function(c) { oldChipW[c.dataset.npKey] = c.getBoundingClientRect().width; });
            npWrapLayer.replaceChildren();
            npGutter.replaceChildren();
            npFoldLayer.replaceChildren();
            // B3: sekcje jako bloki — nagłówek = pasek z sumą sekcji, linie sekcji = szyna z lewej
            var eng = _npEngine();
            var secs = eng && eng.sectionTotals ? eng.sectionTotals(infos) : {};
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
                if (sec) sumCls += ' np-k-head';
                if (sumCls) wrapSlot.className += sumCls;
                if (inSec[i]) wrapSlot.className += ' np-in-sec';
                var gWrap = document.createElement('div');
                gWrap.className = 'np-gutter-wrap' + (wrapped ? ' np-wrapped' : '') + sumCls;
                gWrap.style.height = h + 'px';
                gWrap.style.minHeight = h + 'px';
                var gRow = document.createElement('div');
                gRow.className = 'np-gutter-row np-' + kind + (kind === 'calc' || kind === 'total' || kind === 'subtotal' ? ' np-has' : '') + (kind === 'warn' ? ' np-warn' : '') + (info.isSumLine ? ' np-pure-sum' : '');
                var hasChip = kind === 'calc' || kind === 'total' || kind === 'subtotal' || kind === 'warn' || kind === 'pending';
                if (hasChip) gRow.appendChild(_npMakeResChip(info, kind, String(i)));
                else if (sec && sec.text) gRow.appendChild(_npMakeSectionChip(sec, 's' + i));
                gWrap.appendChild(gRow);
                npGutter.appendChild(gWrap);
                if (folded) {
                    var fRow = document.createElement('button');
                    fRow.type = 'button';
                    fRow.className = 'np-fold-row';
                    fRow.setAttribute('data-np-line', String(i));
                    fRow.style.height = h + 'px';
                    fRow.style.minHeight = h + 'px';
                    var labelTxt = (info.labelPart && info.labelPart.replace(/:\s*$/, '').trim()) || lineTrim;
                    if (kind === 'section') labelTxt = '— — —';
                    if (info.isHeading && info.sectionName) labelTxt = info.sectionName;
                    fRow.textContent = labelTxt || '\u00a0';
                    npFoldLayer.appendChild(fRow);
                }
            });
            npGutter.querySelectorAll('[data-nf-roll]').forEach(function(c) { flowWidth(c, oldChipW[c.dataset.npKey], c.dataset.nfLeft != null ? +c.dataset.nfLeft : null); });
            npBody.style.height = 'auto';
            npBody.style.height = Math.max(npMirror.scrollHeight, 48) + 'px';
            _npSyncEditorScroll();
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
        function _npRenderEditorChrome(lines, infos) {
            if (!npBody || !npMirror || !npGutter || !npFoldLayer || !npWrapLayer) return;
            _npLastChrome = { lines: lines.slice(), infos: infos.slice() };
            npMirror.replaceChildren();
            if (!lines.length) lines = [''];
            lines.forEach(function(line, i) {
                var mctx = _npMirrorCtxForLine(i, lines);
                var md = document.createElement('div');
                md.className = 'np-mirror-line np-align-' + mctx.align;
                _npFillMirrorLine(md, line, mctx);
                if (infos[i] && infos[i].bareVars && infos[i].bareVars.length) _npMarkBareVars(md, infos[i].bareVars, (infos[i].labelPart || '').length);
                if (infos[i] && infos[i].isHeading) { md.classList.add('np-sec-heading'); _npDimHashMarks(md); }
                npMirror.appendChild(md);
            });
            function relayout() { _npLayoutLineChrome(lines, infos); _npObserveMirrorLines(); }
            _npLayoutPending++;
            requestAnimationFrame(function() {
                relayout();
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
                settings: STATE.settings || {},
                constants: STATE.constants || [],
                calcUnits: CALC_UNITS,
                calcUnitDisplay: CALC_UNIT_DISPLAY,
                unitNamesRe: _UNIT_NAMES_RE,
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
            // Waluty bez kursów: notatnik sam je pobiera (wcześniej robił to tylko kalkulator,
            // więc „100 eur na zł” zostawało „—”, dopóki ktoś nie wpisał waluty w kalkulatorze).
            if ((infos || []).some(function(inf) { return inf && inf.pendingFx; })) ensureFxRates();
            _npRenderEditorChrome(lines, infos);
            if (npEditor) npEditor.classList.toggle('np-fold', !!(STATE.settings && STATE.settings.notepadFold));
            _npSyncGutterHidden();
            npRenderTotalBar(infos);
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
            numberFlow(npTotalVal, sum.text, _appendResultMarkup); // [EN] suma toczy się przy pisaniu notatki
            var parts = ['Suma ' + sum.count + ' pozycji z całej notatki'];
            if (sum.sections.length > 1) sum.sections.forEach(function(sct) { parts.push(sct.name + ': ' + sct.text); });
            var partial = sum.skipped && sum.skipped.length;
            if (partial) {
                var n = sum.skipped.length;
                parts.push('Uwaga: pominięto ' + n + ' ' + _npPlural(n, 'linię', 'linie', 'linii') + ' bez wyniku (nr ' + sum.skipped.join(', ') + ')');
            }
            npTotalVal.dataset.eq = parts.join('/|');
            npTotalVal.classList.toggle('np-res-partial', !!partial);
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
            var data = _npListVars(_npSerialize());
            var gKeys = Object.keys(data.globals || {}).sort();
            var lKeys = Object.keys(data.locals || {}).sort();
            var hasAny = gKeys.length || lKeys.length;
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
                    sm.textContent = (_isCurrencyDisplayUnit(uRaw) ? formatMoneyNumber(val) : formatLocaleNumber(val, 10)) + u;
                    btn.appendChild(sm);
                    btn.addEventListener('click', function() { _npInsertVarName(k, global); npCloseVars(); });
                    container.appendChild(btn);
                });
            }
            if (npVarsGlobal) npVarsGlobal.hidden = !gKeys.length;
            if (npVarsLocal) npVarsLocal.hidden = !lKeys.length;
            fillChips(npVarsGlobalChips, gKeys, data.globals, {}, true);
            fillChips(npVarsLocalChips, lKeys, data.locals, data.localUnits, false);
        }
        function npOpenVars() {
            if (!npVarsPanel || !npVarsBtn || npVarsBtn.hidden) return;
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
        function _npLoadCurrent() {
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
            if (!src) return;
            var copy = { id: _npNewId(), text: src.text || '', title: _npTitleFull(src) + ' (kopia)', updatedAt: Date.now() };
            _npNotes.splice(_npNotes.indexOf(src) + 1, 0, copy);
            flushNotepadPersist();
            npRenderList();
            showToast('Zduplikowano notatkę', 'success');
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
            var startX = 0, startY = 0, dragging = false, decided = false, horizontal = false, curX = 0;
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
                startX = e.clientX; startY = e.clientY;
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
                var base = li.classList.contains('swiped') ? _NP_NOTE_SWIPE_OPEN : 0;
                var x = base + dx;
                if (x > 0) x = 0;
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
                if (curX <= _NP_NOTE_SWIPE_OPEN / 2) {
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
                empty.textContent = 'Brak wyników dla „' + _npListQuery + '"';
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
                var when = document.createElement('span');
                when.className = 'np-note-when';
                when.textContent = _npFmtWhen(note.updatedAt);
                content.appendChild(t);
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
        }

        // Dymek z rozpisanym równaniem obsługuje silnik cursor-hint (js/cursor-hint.js):
        // hover (desktop, kotwica nad chipem), tap = zerknięcie, przytrzymanie = trzymaj.
        // Chipy .np-res same noszą atrybuty data-hint-* (patrz _npMakeResChip). Wiążemy je LOKALNIE
        // po każdym przeliczeniu wierszy (idempotentnie — silnik pomija już-podpięte), zamiast
        // globalnego MutationObserver na body — kalkulator ma za dużo zmian DOM przy pisaniu.
        var _npHintCtl = (window.MateuszCursorHint && window.MateuszCursorHint.createCursorHintController)
            ? window.MateuszCursorHint.createCursorHintController({
                cursorHint: document.getElementById('cursorHint'),
                prefersReducedMotion: window.matchMedia('(prefers-reduced-motion: reduce)').matches,
                getFallbackHint: function() { return ''; }
            })
            : null;
        function npBindHints() {
            if (!_npHintCtl || !npEditor) return;
            var els = Array.prototype.slice.call(npEditor.querySelectorAll('.np-res'));
            if (npTotalVal) els.push(npTotalVal);
            _npHintCtl.setupCursorHint(els);
        }
        if (_npHintCtl && calcApprox) _npHintCtl.setupCursorHint(calcExplainTip ? [calcApprox, calcExplainTip] : [calcApprox]); // dymek dokładnej wartości przy ≈ + rozpisanie (telefon)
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
            notepadModal.style.top = vv.offsetTop + 'px';
            notepadModal.style.height = Math.max(0, vv.height - _npNavInset()) + 'px';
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
        function openNotepad() {
            if (!notepadModal) return;
            document.body.classList.add('notepad-open');
            notepadModal.setAttribute('aria-hidden', 'false'); notepadModal.inert = false;
            if (typeof _syncBottomNav === 'function') _syncBottomNav();
            if (npBackdrop) npBackdrop.setAttribute('aria-hidden', 'false');
            npCloseList();
            updateFoldBtn();
            _npLoadCurrent();
            _npSyncGutterHidden();
            npHideTip();
            _npBindViewport();   // kurcz nakładkę do obszaru nad klawiaturą (telefon)
            _npSyncViewport();   // ekran Notatek kończy się nad dolnym paskiem
            var memo = _npCurrentId && _npScrollMemo[_npCurrentId];
            if (memo) requestAnimationFrame(function() { requestAnimationFrame(function() { _npResetEditorScroll(memo); }); });
            // Ekran Notatek (dotyk) NIE dostaje fokusu sam — to przełączenie widoku, nie „pisz”.
            // Dotyczy też PUSTEJ notatki: iOS nie wysuwa klawiatury przy fokusie z setTimeout
            // (poza gestem), a fokus i tak włączał kb-open → znikał dolny pasek, podpowiedź
            // i „Przykład: wyjazd”, został pusty ekran bez wyjścia. Desktop dostaje fokus jak dotąd.
            var touchScreen = _npIsScreenMode() && window.matchMedia('(pointer: coarse)').matches;
            if (touchScreen) return;
            // Fokus odroczony (po animacji). Guard: jeśli zamknięto w międzyczasie — nie fokusuj
            // ukrytego pola (inaczej aria-hidden + fokus = ostrzeżenie a11y).
            setTimeout(function() {
                if (!document.body.classList.contains('notepad-open')) return;
                if (npBody) {
                    npBody.focus({ preventScroll: !!memo });
                    var L = npBody.value.length;
                    try { if (!memo) npBody.setSelectionRange(L, L); } catch (_) {}
                }
            }, 60);
        }
        var _npScrollMemo = {}; // przewinięcie per notatka — powrót z „Licz” zostawia notatkę tam, gdzie była
        function closeNotepad() {
            // KOLEJNOŚĆ KLUCZOWA dla a11y: najpierw fokus POZA modal (do przycisku otwierającego),
            // dopiero potem aria-hidden — inaczej ostrzeżenie „aria-hidden na elemencie z fokusem".
            npHideTip();
            _npUnbindViewport();   // przywróć pełną wysokość nakładki
            _npStashCurrent(); flushNotepadPersist();   // zapisz bieżącą treść przy wyjściu
            if (_npCurrentId && npEditor) _npScrollMemo[_npCurrentId] = npEditor.scrollTop;
            setTimeout(function() { if (typeof _syncBottomNav === 'function') _syncBottomNav(); }, 0);
            npCloseList();
            var active = document.activeElement;
            if (notepadBtn && typeof notepadBtn.focus === 'function') notepadBtn.focus();
            if (active && notepadModal && notepadModal.contains(document.activeElement)) document.activeElement.blur();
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
            function closeExp() { npExportMenu.hidden = true; npExportBtn.setAttribute('aria-expanded', 'false'); }
            npExportBtn.addEventListener('click', function(e) {
                e.stopPropagation();
                if (npExportMenu.hidden) { npExportMenu.hidden = false; npExportBtn.setAttribute('aria-expanded', 'true'); }
                else closeExp();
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
                    if (act === 'example') npInsertLearnExample();
                    else if (act === 'help') {
                        ensureHelpSystem();
                        activeCommandTarget = 'notepad';
                        npCloseList();
                        openCommandHelp();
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
        function bindLongPressNotepad(el, getLine) { // T1-2 — Warsztat: przytrzymaj → do notatnika
            if (!el) return;
            var timer = null, fired = false;
            function clearTimer() { if (timer) clearTimeout(timer); timer = null; }
            el.addEventListener('pointerdown', function() {
                fired = false;
                clearTimer();
                timer = setTimeout(function() {
                    var line = getLine ? getLine() : el.textContent.trim();
                    if (!line) return;
                    fired = true;
                    el.dataset.longPressed = 'true';
                    hapticTap(35);
                    appendToNotepad(line, { open: true, focus: true });
                }, 650);
            });
            ['pointerup', 'pointercancel', 'pointerleave'].forEach(function(ev) {
                el.addEventListener(ev, clearTimer);
            });
            el.addEventListener('click', function(e) {
                if (!fired && el.dataset.longPressed !== 'true') return;
                if (fired) { e.preventDefault(); e.stopPropagation(); }
                setTimeout(function() { delete el.dataset.longPressed; fired = false; }, 0);
            }, true);
        }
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

        if (settingDefaultCurrency) {
            settingDefaultCurrency.addEventListener('change', function() {
                STATE.settings.defaultCurrency = settingDefaultCurrency.value.toUpperCase();
                saveSettings();
                // Domyślna waluta inna niż PLN może wymagać kursu, którego jeszcze nie mamy.
                ensureFxRates();
                if (typeof liveEval === 'function') liveEval();
                updateFxStatusLine();
            });
        }

        if (settingUnitProfile) {
            settingUnitProfile.addEventListener('change', function() {
                var pid = settingUnitProfile.value;
                if (pid === 'custom') {
                    STATE.settings.unitProfile = 'custom';
                    saveSettings();
                    return;
                }
                applyUnitProfile(pid);
                buildUnitOptions();
                if (typeof liveEval === 'function') liveEval();
            });
        }

        settingUnitSelects.forEach(function(sel) {
            sel.addEventListener('change', function() {
                var cat = sel.getAttribute('data-unit-cat');
                if (!STATE.settings.defaultUnits) STATE.settings.defaultUnits = {};
                STATE.settings.defaultUnits[cat] = sel.value; // '' = bazowa (auto)
                STATE.settings.unitProfile = 'custom'; // T2-10 — ręczna zmiana → profil własny
                syncUnitProfileSelect();
                saveSettings();
                if (typeof liveEval === 'function') liveEval();
            });
        });

        var fxEngineRadios = document.querySelectorAll('#settingFxEngine input[name="fxEngine"]');
        fxEngineRadios.forEach(function(radio) {
            radio.addEventListener('change', function() {
                if (!radio.checked) return;
                STATE.settings.fxEngine = radio.value;
                saveSettings();
                syncFxBackupRow();
                // Zmiana silnika = wymuś świeże pobranie z nowego źródła.
                STATE.fx.ts = null;
                updateFxStatusLine();
                loadFxRates();
                showToast('Silnik kursów: ' + radio.value.toUpperCase(), '');
            });
        });

        if (settingFxBackup) {
            settingFxBackup.addEventListener('change', function() {
                STATE.settings.fxBackup = settingFxBackup.checked;
                saveSettings();
                // Zmiana zapasu może zmienić wynik tylko gdy główny silnik akurat pada —
                // odśwież, by stan był aktualny przy następnej próbie.
                STATE.fx.ts = null;
                loadFxRates();
            });
        }

        function _bindAssistSetting(el, key, onChange) {
            if (!el) return;
            el.addEventListener('change', function () {
                STATE.settings[key] = el.type === 'checkbox' ? el.checked : el.value;
                saveSettings();
                if (typeof onChange === 'function') onChange();
            });
        }
        _bindAssistSetting(settingStandardLiveHint, 'standardLiveHint', function () { updateCalcLiveHint(); });
        _bindAssistSetting(settingStandardAutocomplete, 'standardAutocomplete');
        _bindAssistSetting(settingSuggestOnEmpty, 'suggestOnEmpty', function () { liveEval(); });
        // [EN] „zawsze” od razu daje pełne miejsce; wyłączenie — wraca do tego, ile potrzebuje bieżący wzór
        _bindAssistSetting(settingCalcFormulaRoom, 'calcFormulaRoomAlways', function () { _setFormulaRoom(0); _fitCalcFormula(); });
        _bindAssistSetting(settingEqualsSteps, 'equalsOpensSteps');
        _setFormulaRoom(0); // [EN] start: przy „zawsze” od razu wyższe okienko
        window.addEventListener('resize', function () { // [EN] obrót / inny ekran — limit miejsca zależy od wysokości
            clearTimeout(_setFormulaRoom._r);
            _setFormulaRoom._r = setTimeout(function () { _setFormulaRoom(0); _fitCalcFormula(); }, 150);
        });
        _bindAssistSetting(settingCurrencyCompactSymbols, 'currencyCompactSymbols', function () { liveEval(); });
        if (settingUnitNames) {
            settingUnitNames.addEventListener('change', function() {
                var v = settingUnitNames.value;
                STATE.settings.unitNames = v === 'short' || v === 'long' ? v : 'typed';
                saveSettings();
                applyUnitNameMode();
                liveEval();
                if (document.body.classList.contains('notepad-open')) npRecompute();
            });
        }

        // skaner (js/scanner.js) pyta przez tę funkcję, czy pokazać podpowiedź, gdzie są wzory
        window.matm0ScannerHints = function () { return !(STATE.settings && STATE.settings.scannerHints === false); };
        if (settingScannerHints) {
            settingScannerHints.checked = window.matm0ScannerHints();
            settingScannerHints.addEventListener('change', function() { STATE.settings.scannerHints = settingScannerHints.checked; saveSettings(); });
        }

        if (settingNotepadFold) {
            settingNotepadFold.addEventListener('change', function() {
                STATE.settings.notepadFold = settingNotepadFold.checked;
                saveSettings();
                syncFoldSetting(STATE.settings.notepadFold);
                updateFoldBtn(); // zsynchronizuj też przycisk ⊟/⊞ w nagłówku notatnika
                if (document.body.classList.contains('notepad-open')) npRecompute(); // przerysuj tryb na żywo
            });
        }
        if (settingNotepadFontFace) {
            settingNotepadFontFace.addEventListener('click', function(e) {
                var btn = e.target.closest('.settings-seg-btn');
                if (!btn) return;
                STATE.settings.notepadFontMono = btn.dataset.val === 'mono';
                saveSettings();
                _npSyncFontSize();
            });
        }
        if (settingNotepadAutoUnit) {
            settingNotepadAutoUnit.addEventListener('change', function() {
                STATE.settings.notepadAutoUnit = settingNotepadAutoUnit.value === 'full' ? 'full' : 'safe';
                saveSettings();
                if (document.body.classList.contains('notepad-open')) npRecompute(); // przelicz na żywo
            });
        }
        if (settingNotepadUnitMix) {
            settingNotepadUnitMix.addEventListener('change', function() {
                STATE.settings.notepadUnitMix = settingNotepadUnitMix.value === 'first' ? 'first' : 'strict';
                saveSettings();
                if (document.body.classList.contains('notepad-open')) npRecompute();
            });
        }
        if (settingCalcLayout) {
            settingCalcLayout.addEventListener('change', function() {
                setCalcLayout(settingCalcLayout.value);
            });
        }
        if (settingNotepadSumUnit) {
            settingNotepadSumUnit.addEventListener('change', function() {
                STATE.settings.notepadSumUnit = settingNotepadSumUnit.value === 'inherit' ? 'inherit' : 'off';
                saveSettings();
                if (document.body.classList.contains('notepad-open')) npRecompute();
            });
        }
        if (settingNotepadFontSize) {
            settingNotepadFontSize.addEventListener('input', function() {
                STATE.settings.notepadFontSize = _npClampFontSize(settingNotepadFontSize.value);
                saveSettings();
                _npSyncFontSize();
            });
        }
        if (settingNotepadFontReset) {
            settingNotepadFontReset.addEventListener('click', function() {
                STATE.settings.notepadFontSize = 1;
                saveSettings();
                _npSyncFontSize();
                hapticTap(12);
            });
        }

        // Po zakończeniu pobierania kursów odśwież status, jeśli modal otwarty.
        document.addEventListener('matm0-fx-updated', function() {
            if (document.body.classList.contains('settings-open')) { buildCurrencyOptions(); updateFxStatusLine(); }
            if (document.body.classList.contains('notepad-open') && typeof npRecompute === 'function') npRecompute(); // kursy przyszły → przelicz notatkę
        });

        /* ============================================================
           [EN] PWA — Install Prompt (deferred)
           ============================================================ */
        var deferredPrompt = null;
        function isStandaloneMode() {
            return window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true;
        }

        function updateInstallButton() {
            if (!installAppBtn) return;
            installAppBtn.hidden = isStandaloneMode() || !deferredPrompt;
        }

        window.addEventListener('beforeinstallprompt', function(e) {
            if (isStandaloneMode() || !installAppBtn) return; // [EN] let browser banner show if no custom UI
            e.preventDefault(); // [EN] custom install via header button — Chrome may log dev info until prompt()
            deferredPrompt = e;
            updateInstallButton();
        });

        window.addEventListener('appinstalled', function() {
            deferredPrompt = null;
            updateInstallButton();
            showToast('Aplikacja zainstalowana', 'success');
        });

        if (installAppBtn) {
            installAppBtn.addEventListener('click', function() {
                if (!deferredPrompt) {
                    showToast('W Samsung Internet użyj menu ⋮ i wybierz Dodaj do ekranu głównego', '');
                    return;
                }
                deferredPrompt.prompt();
                deferredPrompt.userChoice.then(function(choice) {
                    if (choice.outcome === 'accepted') {
                        showToast('Instalowanie aplikacji', 'success');
                    }
                    deferredPrompt = null;
                    updateInstallButton();
                });
            });
            updateInstallButton();
        }

        /* ============================================================
           [EN] Lock body scroll on touch devices (PWA)
               Allow scroll only inside scrollable containers
           ============================================================ */
        // Przewijalny w DANEJ osi: overflow auto/scroll/overlay i treść faktycznie większa.
        function _isScrollableAxis(style, el, axis) {
            var ov = axis === 'x' ? style.overflowX : style.overflowY;
            if (ov !== 'auto' && ov !== 'scroll' && ov !== 'overlay') return false;
            return axis === 'x' ? el.scrollWidth > el.clientWidth + 1 : el.scrollHeight > el.clientHeight;
        }
        document.addEventListener('touchmove', function(e) {
            /* [EN] Find the closest scrollable ancestor, if any.
               Bug 2026-10-19 (zgłoszenie z telefonu): sprawdzaliśmy TYLKO oś Y, więc paski
               przewijane w bok (przykłady na pustym ekranie, pasek skrótów, chipy podpowiedzi,
               zakładki, pasek notatnika) dostawały preventDefault i nie dało się ich przesunąć
               palcem. Na komputerze (kółko/trackpad) tego nie widać. */
            var el = e.target;
            while (el && el !== document.body) {
                var style = window.getComputedStyle(el);
                if (_isScrollableAxis(style, el, 'y') || _isScrollableAxis(style, el, 'x')) {
                    /* [EN] Container is scrollable — let the event through */
                    return;
                }
                el = el.parentElement;
            }
            /* [EN] No scrollable container found — block the scroll */
            e.preventDefault();
        }, { passive: false });

        /* ============================================================
           [EN] Canvas Zoom & Pan — shared utilities + Komenda canvas
           ============================================================ */
        function clamp(v, min, max) { return Math.max(min, Math.min(max, v)); }
        /* ============================================================
           Zoom & Pan — Komenda canvas (viewport świata)
           Zoom/pan zmieniają widoczny zakres (pola „Zakres widoku") i
           przerysowują scenę wektorowo — bez transformacji CSS bitmapy.
        ============================================================ */
        var graphContainer    = $('#graphContainer');
        var graphCanvasWrapper = $('#graphCanvasWrapper');
        var graphZoomInBtn    = $('#graphZoomInBtn');
        var graphZoomOutBtn   = $('#graphZoomOutBtn');
        var graphZoomResetBtn = $('#graphZoomResetBtn');
        var graphZoomLabel    = $('#graphZoomLabel');
        var graphFsBtn        = $('#graphFsBtn');
        var graphFsExitBtn    = $('#graphFsExitBtn');
        var isGraphFsMode     = false;

        // Limity rozpiętości zakresu — ochrona przed zoomem w nieskończoność i błędami float.
        var GRAPH_MIN_SPAN = 1e-6, GRAPH_MAX_SPAN = 1e9;
        // Czułość zoomu (im bliżej 1, tym łagodniej). Kółko/trackpad: krok na „ząbek".
        // Pinch: tłumienie surowego stosunku odległości palców (0..1, mniej = wolniej).
        var GRAPH_WHEEL_STEP = 1.06;
        var GRAPH_PINCH_SENS = 0.45;

        function graphCanvasSize() {
            var r = graphCanvas.getBoundingClientRect();
            return {
                w: Math.round(r.width)  || graphCanvas._logicalW || GRAPH_LOGICAL_W,
                h: Math.round(r.height) || graphCanvas._logicalH || GRAPH_LOGICAL_H
            };
        }
        // Piksel ekranu (logiczny, w canvasie) → współrzędne świata.
        function graphScreenToWorld(sx, sy) {
            var b = getGraphBounds(), s = graphCanvasSize(), pad = GRAPH_PAD;
            var iw = Math.max(1, s.w - pad * 2), ih = Math.max(1, s.h - pad * 2);
            return {
                x: b.xMin + ((sx - pad) / iw) * (b.xMax - b.xMin),
                y: b.yMin + (((s.h - pad) - sy) / ih) * (b.yMax - b.yMin)
            };
        }
        function setGraphBounds(b) {
            graphXMin.value = formatRawNum(b.xMin);
            graphXMax.value = formatRawNum(b.xMax);
            graphYMin.value = formatRawNum(b.yMin);
            graphYMax.value = formatRawNum(b.yMax);
        }
        function graphSpanOk(b) {
            var sx = b.xMax - b.xMin, sy = b.yMax - b.yMin;
            return sx > GRAPH_MIN_SPAN && sx < GRAPH_MAX_SPAN && sy > GRAPH_MIN_SPAN && sy < GRAPH_MAX_SPAN;
        }

        function redrawGraphView() {
            if (typeof STATE !== 'undefined' && STATE.activeTab && STATE.activeTab !== 'komenda') return;
            var b = getGraphBounds();
            // Bariera bezpieczeństwa: błąd w rysowaniu sceny (np. nietypowe dane) NIE może
            // wywalić interakcji ani zamrozić strony — w razie czego rysujemy samą bazę.
            try {
                renderGraphScene(graphScene, b);
                if (graphScene && graphScene.type === 'graph') setGraphResultText(graphScene, b);
            } catch (e) {
                if (window.console && console.warn) console.warn('[graph] render error:', e);
                try { drawGraphBase(b); } catch (_) {}
            }
        }

        // [EN] Koalescencja renderu do jednej klatki (requestAnimationFrame). Zoom/pan/pinch
        // potrafią wystrzelić dziesiątki zdarzeń na sekundę — bez tego każde robiłoby pełny
        // redraw i ciężka scena by lagowała. Tu wiele zmian w jednej klatce = jeden render
        // (na najświeższym zakresie). Fallback na setTimeout, gdy brak rAF.
        var _graphRedrawPending = false;
        var _graphRAF = (typeof window !== 'undefined' && window.requestAnimationFrame)
            ? window.requestAnimationFrame.bind(window)
            : function(cb) { return setTimeout(cb, 16); };
        function scheduleGraphRedraw() {
            if (_graphRedrawPending) return;
            _graphRedrawPending = true;
            _graphRAF(function() {
                _graphRedrawPending = false;
                redrawGraphView();
            });
        }

        var GraphView = {
            // factor > 1 = przybliż (mniejszy zakres) wokół punktu ekranu (sx, sy w px logicznych canvasa).
            zoomAt: function(sx, sy, factor) {
                if (!isFinite(factor) || factor <= 0) return;
                var b = getGraphBounds(), wpt = graphScreenToWorld(sx, sy);
                var nb = {
                    xMin: wpt.x - (wpt.x - b.xMin) / factor,
                    xMax: wpt.x + (b.xMax - wpt.x) / factor,
                    yMin: wpt.y - (wpt.y - b.yMin) / factor,
                    yMax: wpt.y + (b.yMax - wpt.y) / factor
                };
                if (!graphSpanOk(nb)) return;
                setGraphBounds(nb);
                scheduleGraphRedraw();
            },
            // Przesuń widok o (dxPx, dyPx) w pikselach ekranu — treść podąża za kursorem/palcem.
            panByScreen: function(dxPx, dyPx) {
                if (!isFinite(dxPx) || !isFinite(dyPx)) return;
                var b = getGraphBounds(), s = graphCanvasSize(), pad = GRAPH_PAD;
                var wx = (b.xMax - b.xMin) / Math.max(1, s.w - pad * 2);
                var wy = (b.yMax - b.yMin) / Math.max(1, s.h - pad * 2);
                var dX = -dxPx * wx, dY = dyPx * wy;
                setGraphBounds({ xMin: b.xMin + dX, xMax: b.xMax + dX, yMin: b.yMin + dY, yMax: b.yMax + dY });
                scheduleGraphRedraw();
            }
        };
        // Stub zgodności (dawniej skalował bitmapę przez CSS — teraz viewport renderuje świat).
        function applyGraphTransform() {}

        function graphCanvasCenter() { var s = graphCanvasSize(); return { x: s.w / 2, y: s.h / 2 }; }
        if (graphZoomInBtn)  graphZoomInBtn.addEventListener('click',  function() { var c = graphCanvasCenter(); GraphView.zoomAt(c.x, c.y, 1.25); });
        if (graphZoomOutBtn) graphZoomOutBtn.addEventListener('click', function() { var c = graphCanvasCenter(); GraphView.zoomAt(c.x, c.y, 1 / 1.25); });
        if (graphZoomResetBtn) graphZoomResetBtn.addEventListener('click', function() {
            if (graphHome) { setGraphBounds(graphHome); redrawGraphView(); }
            else { updateGraph(); }
        });

        // Pasek narzędzi: siatka wł/wył + eksport PNG
        var graphGridBtn   = $('#graphGridBtn');
        var graphExportBtn = $('#graphExportBtn');
        if (graphGridBtn) graphGridBtn.addEventListener('click', function() {
            graphShowGrid = !graphShowGrid;
            graphGridBtn.setAttribute('aria-pressed', graphShowGrid ? 'true' : 'false');
            graphGridBtn.classList.toggle('zoom-btn-off', !graphShowGrid);
            redrawGraphView();
        });
        function exportGraphPNG() {
            try {
                var doDownload = function(url) {
                    var a = document.createElement('a');
                    a.href = url;
                    a.download = 'wizualizacja-' + new Date().toISOString().slice(0, 10) + '.png';
                    document.body.appendChild(a); a.click(); document.body.removeChild(a);
                };
                if (graphCanvas.toBlob) {
                    graphCanvas.toBlob(function(blob) {
                        if (!blob) return;
                        var url = URL.createObjectURL(blob);
                        doDownload(url);
                        setTimeout(function() { URL.revokeObjectURL(url); }, 4000);
                    }, 'image/png');
                } else {
                    doDownload(graphCanvas.toDataURL('image/png'));
                }
                if (typeof showToast === 'function') showToast('⬇ Zapisano PNG', '');
            } catch (e) {
                if (typeof showToast === 'function') showToast('Nie udało się zapisać PNG', '');
            }
        }
        if (graphExportBtn) graphExportBtn.addEventListener('click', exportGraphPNG);

        /* Pełny ekran */
        function enterGraphFs() {
            if (!graphContainer) return;
            graphContainer.classList.add('fs-mode');
            isGraphFsMode = true;
            if (graphFsBtn) graphFsBtn.style.display = 'none';
            if (graphContainer.requestFullscreen) graphContainer.requestFullscreen().catch(function(){});
            if (screen.orientation && typeof screen.orientation.lock === 'function') {
                screen.orientation.lock('landscape').catch(function() {});
            }
            setTimeout(function() { updateGraph(); }, 80);
            showToast('⛶ Pełny ekran — naciśnij ✕ żeby wyjść', '');
        }
        function exitGraphFs() {
            if (!graphContainer) return;
            graphContainer.classList.remove('fs-mode');
            isGraphFsMode = false;
            if (graphFsBtn) graphFsBtn.style.display = '';
            if (document.fullscreenElement) document.exitFullscreen().catch(function(){});
            if (screen.orientation && typeof screen.orientation.unlock === 'function') {
                screen.orientation.unlock();
            }
            setTimeout(function() { updateGraph(); }, 80);
        }
        if (graphFsBtn)     graphFsBtn.addEventListener('click',     enterGraphFs);
        if (graphFsExitBtn) graphFsExitBtn.addEventListener('click', exitGraphFs);
        document.addEventListener('keydown', function(e) {
            if (e.key === 'Escape' && isGraphFsMode) exitGraphFs();
        });

        // [EN] Kliknięcie (bez przeciągania) w etykietę → przypnij/odepnij ją: rysuje
        // linię łączącą opis z obiektem, którego dotyczy (leader line jak w CAD). Klik w
        // puste miejsce odpina wszystko. Hit-test po `graphRenderedLabels` ostatniej klatki.
        function handleGraphTap(clientX, clientY) {
            var r = graphCanvas.getBoundingClientRect();
            var x = clientX - r.left, y = clientY - r.top;
            for (var i = graphRenderedLabels.length - 1; i >= 0; i--) {
                var L = graphRenderedLabels[i];
                if (x >= L.x1 - 4 && x <= L.x2 + 4 && y >= L.y1 - 3 && y <= L.y2 + 3) {
                    graphPinnedLabels[L.key] = !graphPinnedLabels[L.key];
                    redrawGraphView();
                    return;
                }
            }
            if (Object.keys(graphPinnedLabels).length) { graphPinnedLabels = {}; redrawGraphView(); }
        }

        /* Pan — mysz (1:1 ze światem, bez tłumienia) */
        var isGraphDragging = false;
        var gDragLastX = 0, gDragLastY = 0;
        var gDownX = 0, gDownY = 0;   // pozycja wciśnięcia — do odróżnienia kliknięcia od przeciągnięcia

        if (graphContainer) {
            graphContainer.addEventListener('mousedown', function(e) {
                if (e.button !== 0) return;
                isGraphDragging = true;
                graphContainer.classList.add('dragging');
                gDragLastX = e.clientX; gDragLastY = e.clientY;
                gDownX = e.clientX; gDownY = e.clientY;
                e.preventDefault();
            });
        }
        window.addEventListener('mousemove', function(e) {
            if (!isGraphDragging) return;
            GraphView.panByScreen(e.clientX - gDragLastX, e.clientY - gDragLastY);
            gDragLastX = e.clientX; gDragLastY = e.clientY;
        });
        window.addEventListener('mouseup', function(e) {
            if (!isGraphDragging) return;
            isGraphDragging = false;
            if (graphContainer) graphContainer.classList.remove('dragging');
            // Ledwie ruszony kursor = kliknięcie, nie przeciągnięcie.
            if (Math.abs(e.clientX - gDownX) < 5 && Math.abs(e.clientY - gDownY) < 5) handleGraphTap(e.clientX, e.clientY);
        });

        /* Pan + pinch — dotyk (zoom do środka palców, jednoczesny przesuw) */
        var gPinchLastDist = 0, gPinchLastMidX = 0, gPinchLastMidY = 0;
        var gWasPinch = false;   // czy gest był szczypaniem (wtedy touchend nie jest tapnięciem)

        // [EN] Martwe pasy na krawędziach canvasu (telefon): dotyk zaczęty przy brzegu
        // przewija STRONĘ (do tekstu pod wykresem) zamiast panować wykresem. Robimy to
        // ręcznie (scroll najbliższego scrollowalnego rodzica lub okna), bo touch-action:none
        // na kontenerze blokuje natywne przewijanie nad canvasem.
        var GRAPH_EDGE_BAND = 26;
        var gEdgeScroll = false, gEdgeScroller = null;
        function graphTouchInEdge(clientX, clientY) {
            var r = graphCanvas.getBoundingClientRect();
            var m = GRAPH_EDGE_BAND;
            return clientX < r.left + m || clientX > r.right - m || clientY < r.top + m || clientY > r.bottom - m;
        }
        function graphScrollParent() {
            var node = graphContainer ? graphContainer.parentElement : null;
            while (node && node !== document.body && node !== document.documentElement) {
                var s = getComputedStyle(node);
                if (/(auto|scroll)/.test(s.overflowY) && node.scrollHeight > node.clientHeight + 1) return node;
                node = node.parentElement;
            }
            return null;   // null → przewijamy oknem
        }

        if (graphContainer) {
            graphContainer.addEventListener('touchstart', function(e) {
                if (e.touches.length === 1) {
                    if (e.target.closest('.fs-exit-btn')) return;
                    isGraphDragging = true;
                    gWasPinch = false;
                    // Start przy krawędzi → ten gest przewija stronę, nie panuje wykresem.
                    gEdgeScroll = !isGraphFsMode && graphTouchInEdge(e.touches[0].clientX, e.touches[0].clientY);
                    gEdgeScroller = gEdgeScroll ? graphScrollParent() : null;
                    graphContainer.classList.add('dragging');
                    gDragLastX = e.touches[0].clientX; gDragLastY = e.touches[0].clientY;
                    gDownX = e.touches[0].clientX; gDownY = e.touches[0].clientY;
                    e.preventDefault();
                } else if (e.touches.length === 2) {
                    gEdgeScroll = false;
                    isGraphDragging = false;
                    gWasPinch = true;
                    graphContainer.classList.remove('dragging');
                    var dx = e.touches[1].clientX - e.touches[0].clientX;
                    var dy = e.touches[1].clientY - e.touches[0].clientY;
                    gPinchLastDist = Math.sqrt(dx*dx + dy*dy);
                    gPinchLastMidX = (e.touches[0].clientX + e.touches[1].clientX) / 2;
                    gPinchLastMidY = (e.touches[0].clientY + e.touches[1].clientY) / 2;
                    e.preventDefault();
                }
            }, { passive: false });

            graphContainer.addEventListener('touchmove', function(e) {
                if (e.touches.length === 1 && isGraphDragging) {
                    if (gEdgeScroll) {
                        // Pas krawędziowy → przewiń stronę (treść podąża za palcem).
                        var dyS = e.touches[0].clientY - gDragLastY;
                        if (gEdgeScroller) gEdgeScroller.scrollTop -= dyS; else window.scrollBy(0, -dyS);
                        gDragLastX = e.touches[0].clientX; gDragLastY = e.touches[0].clientY;
                        e.preventDefault();
                        return;
                    }
                    GraphView.panByScreen(e.touches[0].clientX - gDragLastX, e.touches[0].clientY - gDragLastY);
                    gDragLastX = e.touches[0].clientX; gDragLastY = e.touches[0].clientY;
                    e.preventDefault();
                } else if (e.touches.length === 2) {
                    var dx = e.touches[1].clientX - e.touches[0].clientX;
                    var dy = e.touches[1].clientY - e.touches[0].clientY;
                    var dist = Math.sqrt(dx*dx + dy*dy);
                    var midClientX = (e.touches[0].clientX + e.touches[1].clientX) / 2;
                    var midClientY = (e.touches[0].clientY + e.touches[1].clientY) / 2;
                    var r = graphCanvas.getBoundingClientRect();
                    if (gPinchLastDist > 0 && dist > 0) {
                        // Tłumienie: surowy stosunek odległości palców → łagodniejszy współczynnik.
                        var ratio = dist / gPinchLastDist;
                        var factor = 1 + (ratio - 1) * GRAPH_PINCH_SENS;
                        GraphView.zoomAt(midClientX - r.left, midClientY - r.top, factor);
                    }
                    GraphView.panByScreen(midClientX - gPinchLastMidX, midClientY - gPinchLastMidY);
                    gPinchLastDist = dist; gPinchLastMidX = midClientX; gPinchLastMidY = midClientY;
                    e.preventDefault();
                }
            }, { passive: false });

            graphContainer.addEventListener('touchend', function(e) {
                if (e.touches.length === 0) {
                    isGraphDragging = false;
                    graphContainer.classList.remove('dragging');
                    gPinchLastDist = 0;
                    // Tapnięcie (pojedynczy palec, bez przesunięcia, nie pinch, nie pas krawędzi) → klik w etykietę.
                    var ct = e.changedTouches && e.changedTouches[0];
                    if (ct && !gWasPinch && !gEdgeScroll && Math.abs(ct.clientX - gDownX) < 6 && Math.abs(ct.clientY - gDownY) < 6) {
                        handleGraphTap(ct.clientX, ct.clientY);
                    }
                    gEdgeScroll = false;
                } else if (e.touches.length === 1) {
                    // Z pinch wracamy do przesuwu jednym palcem.
                    isGraphDragging = true;
                    gEdgeScroll = false;
                    gDragLastX = e.touches[0].clientX; gDragLastY = e.touches[0].clientY;
                    gPinchLastDist = 0;
                }
            });

            /* Scroll kółkiem na desktopie — zoom do kursora */
            graphContainer.addEventListener('wheel', function(e) {
                e.preventDefault();
                var r = graphCanvas.getBoundingClientRect();
                var factor = e.deltaY < 0 ? GRAPH_WHEEL_STEP : 1 / GRAPH_WHEEL_STEP;
                GraphView.zoomAt(e.clientX - r.left, e.clientY - r.top, factor);
            }, { passive: false });
        }

        /* ============================================================
           [EN] Handle canvas resize
           ============================================================ */
        function handleCanvasResize() {
            if (STATE.activeTab !== 'komenda') return;
            // Sceny proporcjonalne (okrąg/FOV/wielokąt/trójkąt) muszą przeliczyć równą skalę
            // osi pod nowy rozmiar canvasa — pełny re-render (fit+equalize z aktualnymi
            // wymiarami). Inaczej po obrocie / wejściu w fullscreen proporcje się psują.
            // Pozostałe sceny zachowują bieżący zoom/pan.
            if (graphScene && graphScene.proportional) { updateGraph(); return; }
            if (graphScene && graphScene.type !== 'empty') redrawGraphView();
            else updateGraph();
        }

        window.addEventListener('resize', function() {
            clearTimeout(window._resizeTimer);
            window._resizeTimer = setTimeout(handleCanvasResize, 200);
        });

        /* ============================================================
           [EN] Initialization
           ============================================================ */
        /* ============================================================
           Autocomplete — Raycast-style suggestion dropdown
        ============================================================ */
        function buildACSuggestions() {
            var seen = {};
            var list = [];
            function add(syntax, description, command) {
                var key = String(syntax).toLowerCase().replace(/\s+/g, '');
                if (seen[key]) return;
                seen[key] = true;
                list.push({ syntax: expandTokens(syntax), description: description || '', command: command ? expandHelpCommand(command) : null });
            }

            var caps = getParserCapabilities();
            ['engineering', 'graph'].forEach(function(k) {
                (caps[k] || []).forEach(function(c) { add(c.syntax, c.description, c.command); });
            });

            var defs = window.MATM0_COMMAND_DEFINITIONS || {};
            ['engineering', 'graph'].forEach(function(k) {
                (defs[k] || []).forEach(function(group) {
                    (group.items || []).forEach(function(item) {
                        add(item.syntax, item.description, item.command);
                    });
                });
            });
            return list;
        }

        var _acSuggestions = null;
        function getACSuggestions() {
            if (!_acSuggestions) _acSuggestions = buildACSuggestions();
            return _acSuggestions;
        }

        /* T4-16 — autocomplete Standard (historia + znane komendy + ściąga) */
        var _stdAcSuggestions = null;
        function buildStdACSuggestions() {
            var seen = {}, list = [];
            function add(syntax, description) {
                var key = String(syntax).toLowerCase().replace(/\s+/g, '');
                if (!key || seen[key]) return;
                seen[key] = true;
                list.push({ syntax: syntax, description: description || '' });
            }
            var HINT = window.MATM0_HINT;
            if (HINT && HINT.KNOWN_COMMANDS) HINT.KNOWN_COMMANDS.forEach(function (c) { add(c, ''); });
            (STATE.history || []).forEach(function (h) {
                if (!h || !h.text) return;
                var expr = String(h.text).split('=')[0].trim();
                if (expr) add(expr, 'historia');
            });
            document.querySelectorAll('.help-command[data-command]').forEach(function (el) {
                add(el.getAttribute('data-command'), 'ściąga');
            });
            return list;
        }
        function getStdACSuggestions() {
            if (!_stdAcSuggestions) _stdAcSuggestions = buildStdACSuggestions();
            return _stdAcSuggestions;
        }
        function invalidateStdACSuggestions() { _stdAcSuggestions = null; }

        function stdAcQueryFromInput(val) {
            var HINT = window.MATM0_HINT;
            if (HINT && typeof HINT.lastToken === 'function') return HINT.lastToken(val).toLowerCase();
            var m = String(val || '').trim().match(/([^\s]+)\s*$/);
            return m ? m[1].toLowerCase() : '';
        }

        function acFilterStdSuggestions(query) {
            if (!query || query.length < 1) return [];
            var foldFn = (window.MATM0_PL_FOLD && window.MATM0_PL_FOLD.foldLower) ||
                function (x) { return String(x || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, ''); };
            var q = foldFn(query);
            var results = [];
            getStdACSuggestions().forEach(function (s) {
                var synLower = foldFn(s.syntax);
                var descLower = foldFn(s.description || '');
                if (synLower.startsWith(q)) results.unshift(s);
                else if (synLower.includes(q)) results.push(s);
                else if (descLower.includes(q) && results.length < 8) results.push(s);
            });
            return results.slice(0, 7);
        }

        // [EN] Lista podpowiedzi kończy się nad pływającym paskiem skrótów („Zdanie”) albo nad klawiaturą — wcześniej
        // sięgała pod nie i dolne pozycje były zasłonięte (iPhone). Rect-y na iOS są względem widocznego obszaru
        // (0 … vv.height), więc granica w tym samym układzie. Reszta przewija się w liście.
        function _acRestoreHome(dropdownEl) {
            dropdownEl.classList.remove('is-above');
            dropdownEl.style.maxHeight = dropdownEl.style.top = dropdownEl.style.left = dropdownEl.style.width = '';
            if (dropdownEl._acHome && dropdownEl.parentNode !== dropdownEl._acHome) dropdownEl._acHome.appendChild(dropdownEl);
        }
        function _fitAcToViewport(dropdownEl) {
            if (!dropdownEl) return;
            if (!dropdownEl._acHome) dropdownEl._acHome = dropdownEl.parentNode;
            _acRestoreHome(dropdownEl);
            var anchor = dropdownEl._acHome;
            if (!anchor || !anchor.getBoundingClientRect) return;
            var a = anchor.getBoundingClientRect();
            var vv = window.visualViewport;
            var limit = vv ? vv.height : window.innerHeight; // rect-y na iOS: względem widocznego obszaru (0 … vv.height)
            var kb = document.getElementById('calcKeyBar');
            if (kb && kb.classList.contains('is-floating')) limit = Math.min(limit, kb.getBoundingClientRect().top);
            var cssMax = parseFloat(getComputedStyle(dropdownEl).maxHeight) || 260;
            var want = Math.min(cssMax, dropdownEl.scrollHeight || cssMax);
            var below = Math.floor(limit - a.bottom - 12);
            var above = Math.floor(a.top - 12);
            // [EN] Pole tuż nad paskiem skrótów (iPhone, historia nad polem): pod spodem brak miejsca — lista NAD polem.
            // Nad polem wychodzi poza przewijany panel, który ją przycinał, więc na czas otwarcia mieszka w <body>
            // jako position:fixed (jak pływający pasek skrótów); fixed liczy od layout viewportu → + vv.offsetTop.
            if (below < Math.min(want, 160) && above > below) {
                var h = Math.min(want, above);
                document.body.appendChild(dropdownEl);
                dropdownEl.classList.add('is-above');
                dropdownEl.style.maxHeight = h + 'px';
                dropdownEl.style.width = a.width + 'px';
                dropdownEl.style.left = (a.left + (vv ? vv.offsetLeft : 0)) + 'px';
                dropdownEl.style.top = (a.top - 4 - h + (vv ? vv.offsetTop : 0)) + 'px';
                return;
            }
            if (below < want) dropdownEl.style.maxHeight = Math.max(0, below) + 'px';
        }
        function initCalcAutocomplete(inputEl, dropdownEl) {
            if (!inputEl || !dropdownEl) return;
            var activeIdx = -1;
            function closeAC() { dropdownEl.classList.remove('open'); activeIdx = -1; }
            function openAC(items) {
                dropdownEl.replaceChildren();
                activeIdx = -1;
                items.forEach(function (item) {
                    var row = document.createElement('div');
                    row.className = 'autocomplete-item';
                    row.setAttribute('role', 'option');
                    var code = document.createElement('code');
                    code.textContent = item.syntax;
                    row.appendChild(code);
                    if (item.description) {
                        var desc = document.createElement('span');
                        desc.className = 'ac-desc';
                        desc.textContent = item.description;
                        row.appendChild(desc);
                    }
                    row.addEventListener('mousedown', function (e) {
                        e.preventDefault();
                        var val = inputEl.value;
                        var query = stdAcQueryFromInput(val);
                        if (query && val.slice(-query.length).toLowerCase() === query) {
                            inputEl.value = val.slice(0, val.length - query.length) + item.syntax;
                        } else {
                            inputEl.value = val + (val && !/\s$/.test(val) ? ' ' : '') + item.syntax;
                        }
                        inputEl.focus();
                        inputEl.dispatchEvent(new Event('input', { bubbles: true }));
                        closeAC();
                    });
                    dropdownEl.appendChild(row);
                });
                dropdownEl.classList.add('open');
                _fitAcToViewport(dropdownEl);
            }
            // [EN] klawiatura wjeżdża / strona się przesuwa (iOS dosuwa pole) — lista dalej mieści się w widoku
            var refit = function() { if (dropdownEl.classList.contains('open')) _fitAcToViewport(dropdownEl); };
            if (window.visualViewport) {
                window.visualViewport.addEventListener('resize', refit);
                window.visualViewport.addEventListener('scroll', refit);
            }
            document.addEventListener('scroll', refit, { capture: true, passive: true }); // scroll nie bąbelkuje
            function setActiveItem(idx) {
                var rows = dropdownEl.querySelectorAll('.autocomplete-item');
                rows.forEach(function (r) { r.classList.remove('active'); });
                if (idx >= 0 && idx < rows.length) { rows[idx].classList.add('active'); rows[idx].scrollIntoView({ block: 'nearest' }); }
                activeIdx = idx;
            }
            inputEl.addEventListener('input', function () {
                if (!_calcAssistWide()) { closeAC(); return; } // T4-16 — AC tylko na szerokim ekranie
                if (!(STATE.settings && STATE.settings.standardAutocomplete)) { closeAC(); return; }
                var query = stdAcQueryFromInput(inputEl.value);
                if (!query || query.length < 1) { closeAC(); return; }
                var matches = acFilterStdSuggestions(query);
                if (!matches.length) { closeAC(); return; }
                openAC(matches);
            });
            inputEl.addEventListener('keydown', function (e) {
                if (!dropdownEl.classList.contains('open')) return;
                var rows = dropdownEl.querySelectorAll('.autocomplete-item');
                if (e.key === 'ArrowDown') { e.preventDefault(); setActiveItem(Math.min(activeIdx + 1, rows.length - 1)); }
                else if (e.key === 'ArrowUp') { e.preventDefault(); setActiveItem(Math.max(activeIdx - 1, 0)); }
                else if (e.key === 'Enter' || e.key === 'Tab') {
                    if (activeIdx >= 0 && rows[activeIdx]) { e.preventDefault(); rows[activeIdx].dispatchEvent(new MouseEvent('mousedown', { bubbles: true })); }
                    else closeAC();
                } else if (e.key === 'Escape') closeAC();
            });
            inputEl.addEventListener('blur', function () { setTimeout(closeAC, 150); });
        }

        function acQueryFromInput(val) {
            // Extract the last segment after ;; or the last parameter after ,,
            var parts = val.split(';;');
            var lastSeries = parts[parts.length - 1];
            var params = lastSeries.split(',,');
            var lastParam = params[params.length - 1].trim();
            return lastParam.toLowerCase();
        }

        function acFilterSuggestions(query) {
            if (!query || query.length < 1) return [];
            var sug = getACSuggestions();
            var q = query.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
            var results = [];
            sug.forEach(function(s) {
                var synLower = s.syntax.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
                var descLower = s.description.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
                // Prioritise: starts-with > contains in syntax > contains in description
                if (synLower.startsWith(q)) { results.unshift(s); }
                else if (synLower.includes(q)) { results.push(s); }
                else if (descLower.includes(q) && results.length < 8) { results.push(s); }
            });
            return results.slice(0, 7);
        }

        function initAutocomplete(inputEl, dropdownEl) {
            if (!inputEl || !dropdownEl) return;
            var activeIdx = -1;

            function closeAC() {
                dropdownEl.classList.remove('open');
                activeIdx = -1;
            }

            function openAC(items) {
                dropdownEl.replaceChildren();
                activeIdx = -1;
                items.forEach(function(item) {
                    var row = document.createElement('div');
                    row.className = 'autocomplete-item';
                    row.setAttribute('role', 'option');
                    var code = document.createElement('code');
                    code.textContent = item.syntax;
                    var desc = document.createElement('span');
                    desc.className = 'ac-desc';
                    desc.textContent = item.description;
                    row.appendChild(code);
                    row.appendChild(desc);

                    row.addEventListener('mousedown', function(e) {
                        e.preventDefault();
                        insertACSuggestion(item);
                        closeAC();
                    });
                    dropdownEl.appendChild(row);
                });
                dropdownEl.classList.add('open');
                _fitAcToViewport(dropdownEl);
            }
            // [EN] klawiatura wjeżdża / strona się przesuwa (iOS dosuwa pole) — lista dalej mieści się w widoku
            var refit = function() { if (dropdownEl.classList.contains('open')) _fitAcToViewport(dropdownEl); };
            if (window.visualViewport) {
                window.visualViewport.addEventListener('resize', refit);
                window.visualViewport.addEventListener('scroll', refit);
            }
            document.addEventListener('scroll', refit, { capture: true, passive: true }); // scroll nie bąbelkuje

            function insertACSuggestion(item) {
                var val = inputEl.value;
                var seriesParts = val.split(';;');
                var lastSeries = seriesParts[seriesParts.length - 1];
                var paramParts = lastSeries.split(',,');
                // Replace last param with selected command (or syntax if no command)
                var toInsert = item.command || item.syntax;
                paramParts[paramParts.length - 1] = ' ' + toInsert;
                seriesParts[seriesParts.length - 1] = paramParts.join(',,');
                inputEl.value = seriesParts.join(';;');
                inputEl.focus();
                // Trigger live update
                inputEl.dispatchEvent(new Event('input', { bubbles: true }));
            }

            function setActiveItem(idx) {
                var rows = dropdownEl.querySelectorAll('.autocomplete-item');
                rows.forEach(function(r) { r.classList.remove('active'); });
                if (idx >= 0 && idx < rows.length) {
                    rows[idx].classList.add('active');
                    rows[idx].scrollIntoView({ block: 'nearest' });
                }
                activeIdx = idx;
            }

            inputEl.addEventListener('input', function() {
                var query = acQueryFromInput(inputEl.value);
                if (!query) { closeAC(); return; }
                var matches = acFilterSuggestions(query);
                if (!matches.length) { closeAC(); return; }
                openAC(matches);
            });

            inputEl.addEventListener('keydown', function(e) {
                if (!dropdownEl.classList.contains('open')) return;
                var rows = dropdownEl.querySelectorAll('.autocomplete-item');
                if (e.key === 'ArrowDown') {
                    e.preventDefault();
                    setActiveItem(Math.min(activeIdx + 1, rows.length - 1));
                } else if (e.key === 'ArrowUp') {
                    e.preventDefault();
                    setActiveItem(Math.max(activeIdx - 1, 0));
                } else if (e.key === 'Enter' || e.key === 'Tab') {
                    if (activeIdx >= 0 && rows[activeIdx]) {
                        e.preventDefault();
                        rows[activeIdx].dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
                    } else {
                        closeAC();
                    }
                } else if (e.key === 'Escape') {
                    closeAC();
                }
            });

            inputEl.addEventListener('blur', function() {
                // Small delay so mousedown on item fires first
                setTimeout(closeAC, 150);
            });

            document.addEventListener('click', function(e) {
                if (!dropdownEl.contains(e.target) && e.target !== inputEl) closeAC();
            });
        }

        /* ============================================================
           [EN] WARSZTAT — Sekcja 1: Powierzchnie i pokrycia
           Generic engine: licz pole figury, potem ile materiału je pokryje.
           ============================================================ */
        function initWarsztat() {
            var panel = $('#panel-warsztat');
            if (!panel) return;

            var wsState = {
                shape: 'rect', dimUnit: 'm', covMode: 'perUnit',
                volShape: 'box', volDimUnit: 'm',
                gridUnit: 'cm', gridMode: 'count',
                slMode: 'dims', pyMode: 'legs',
                elMode: 'UI', vdMat: 'cu', vdPhase: '1', convCat: 'length',
            };

            // [EN] Liczba z pola — pusty/niepoprawny zwraca fallback
            function num(sel, fallback) {
                var el = $(sel);
                if (!el) return fallback;
                var v = parseFloat(normalizeNumberText(el.value));
                return isFinite(v) ? v : fallback;
            }

            // [EN] Współczynnik zamiany wymiaru na metry
            function dimToMeters() { return wsState.dimUnit === 'cm' ? 0.01 : 1; }

            /* ---- Generyczny przełącznik (unit-toggle) ---- */
            function bindToggle(toggleSel, dataAttr, onPick) {
                var toggle = $(toggleSel);
                if (!toggle) return;
                toggle.addEventListener('click', function(e) {
                    var btn = e.target.closest('.unit-btn');
                    if (!btn) return;
                    toggle.querySelectorAll('.unit-btn').forEach(function(b) { b.classList.remove('active'); });
                    btn.classList.add('active');
                    onPick(btn.getAttribute(dataAttr));
                });
            }

            /* ---- Tool 1A: Pole powierzchni ---- */
            function rawArea() {
                var k = dimToMeters();
                if (wsState.shape === 'rect') {
                    var w = num('#wsRectW', 0) * k, h = num('#wsRectH', 0) * k;
                    return { area: w * h, ok: w > 0 && h > 0 };
                }
                if (wsState.shape === 'circle') {
                    var d = num('#wsCircleD', 0) * k, r = d / 2;
                    return { area: Math.PI * r * r, ok: d > 0 };
                }
                // triangle
                var base = num('#wsTriBase', 0) * k, th = num('#wsTriH', 0) * k;
                return { area: 0.5 * base * th, ok: base > 0 && th > 0 };
            }

            function netArea() {
                var ra = rawArea();
                var count = num('#wsAreaCount', 1) || 1;
                var subtract = num('#wsAreaSubtract', 0) || 0;
                var net = Math.max(0, ra.area * count - subtract);
                return { net: net, single: ra.area, ok: ra.ok, count: count, subtract: subtract };
            }

            function renderArea() {
                var el = $('#wsAreaResult');
                var r = netArea();
                if (!r.ok) { el.textContent = 'Podaj wymiary…'; return; }
                var lines = [];
                lines.push('Pole: ' + formatNum(r.net) + ' m²');
                if (r.count !== 1 || r.subtract) {
                    lines.push('(1 szt.: ' + formatNum(r.single) + ' m² × ' + formatNum(r.count) +
                        (r.subtract ? ' − ' + formatNum(r.subtract) + ' m²' : '') + ')');
                }
                lines.push(formatNum(r.net * 10000) + ' cm²');
                el.textContent = lines.join('\n');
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
                if (!(area > 0) || !(rate > 0)) { el.textContent = 'Podaj pole i wydajność…'; return; }

                var base = wsState.covMode === 'perArea' ? area * rate : area / rate;
                var layers = num('#wsCovLayers', 1) || 1;
                var waste = num('#wsCovWaste', 0) || 0;
                var qty = base * layers * (1 + waste / 100);
                var unit = ($('#wsCovUnit').value || 'szt.').trim() || 'szt.';

                var lines = [];
                lines.push('Potrzeba: ' + formatNum(qty) + ' ' + unit);
                if (layers !== 1 || waste) {
                    lines.push('(' + formatNum(base) + ' bazowo × ' + formatNum(layers) + ' warstw' +
                        (waste ? ' +' + formatNum(waste) + '%' : '') + ')');
                }

                var perPack = num('#wsCovPerPack', 0);
                var packs = null;
                if (perPack > 0) {
                    packs = Math.ceil(qty / perPack);
                    lines.push('Opakowania: ' + packs + ' szt. (po ' + formatNum(perPack) + ' ' + unit + ')');
                }

                var price = num('#wsCovPrice', 0);
                if (price > 0 && packs != null) {
                    lines.push('Koszt: ' + formatMoneyNumber(packs * price) + ' zł');
                } else if (price > 0) {
                    lines.push('Koszt: podaj „na opakowanie", by policzyć liczbę paczek');
                }
                el.textContent = lines.join('\n');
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
                // areaThick: pole w m², grubość w cm (stałe)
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
                if (!r.ok) { el.textContent = 'Podaj wymiary…'; return; }
                var lines = [];
                lines.push('Objętość: ' + formatNum(r.total) + ' m³');
                if (r.count !== 1) lines.push('(1 szt.: ' + formatNum(r.single) + ' m³ × ' + formatNum(r.count) + ')');
                lines.push(formatNum(r.total * 1000) + ' litrów');
                el.textContent = lines.join('\n');
            }

            /* ---- Tool 3B: Siatka punktów (2D) ---- */
            function renderGrid() {
                var el = $('#wsGridResult');
                var unit = wsState.gridUnit;
                var W = num('#wsGridW', 0), H = num('#wsGridH', 0);
                if (!(W > 0) || !(H > 0)) { el.textContent = 'Podaj wymiary pola…'; return; }

                var cols, rows, dx, dy, lines = [];
                if (wsState.gridMode === 'spacing') {
                    dx = num('#wsGridDx', 0); dy = num('#wsGridDy', 0);
                    if (!(dx > 0) || !(dy > 0)) { el.textContent = 'Podaj odstępy dx i dy…'; return; }
                    cols = Math.floor(W / dx + 1e-9) + 1;
                    rows = Math.floor(H / dy + 1e-9) + 1;
                    lines.push('Punktów: ' + (cols * rows) + ' (' + cols + ' × ' + rows + ')');
                    lines.push('Odstęp: ' + formatNum(dx) + ' × ' + formatNum(dy) + ' ' + unit);
                    var lx = W - (cols - 1) * dx, ly = H - (rows - 1) * dy;
                    if (lx > 1e-6 || ly > 1e-6) lines.push('Zapas: X=' + formatNum(lx) + ', Y=' + formatNum(ly) + ' ' + unit);
                } else {
                    cols = Math.max(1, Math.round(num('#wsGridCols', 1) || 1));
                    rows = Math.max(1, Math.round(num('#wsGridRows', 1) || 1));
                    dx = cols > 1 ? W / (cols - 1) : 0;
                    dy = rows > 1 ? H / (rows - 1) : 0;
                    lines.push('Punktów: ' + (cols * rows) + ' (' + cols + ' × ' + rows + ')');
                    lines.push('Odstęp: dx=' + formatNum(dx) + ' × dy=' + formatNum(dy) + ' ' + unit);
                }
                el.textContent = lines.join('\n');
            }

            /* ---- Tool 4A: Spadek / nachylenie ---- */
            function updateSlVarLabel() {
                var lab = $('#wsSlVarLabel'), inp = $('#wsSlVar');
                if (!lab) return;
                if (wsState.slMode === 'percent') { lab.textContent = 'Spadek (%)'; if (inp) inp.placeholder = 'np. 2'; }
                else if (wsState.slMode === 'deg') { lab.textContent = 'Kąt (°)'; if (inp) inp.placeholder = 'np. 30'; }
                else { lab.textContent = 'Różnica wysokości'; if (inp) inp.placeholder = 'np. 15'; }
            }

            function renderSlope() {
                var el = $('#wsSlResult');
                var L = num('#wsSlLength', NaN);
                var v = num('#wsSlVar', NaN);
                if (!(L > 0) || isNaN(v)) { el.textContent = 'Podaj wartości…'; return; }

                var pct, ang, H;
                if (wsState.slMode === 'percent') { pct = v; ang = Math.atan(pct / 100); H = L * pct / 100; }
                else if (wsState.slMode === 'deg') { ang = v * Math.PI / 180; pct = Math.tan(ang) * 100; H = L * Math.tan(ang); }
                else { H = v; ang = Math.atan2(H, L); pct = H / L * 100; }

                var angDeg = ang * 180 / Math.PI;
                var skos = Math.sqrt(L * L + H * H);
                var lines = [];
                lines.push('Spadek: ' + formatNum(pct) + ' %');
                lines.push('Kąt: ' + formatNum(angDeg) + ' °');
                lines.push(Math.abs(H) > 1e-9 ? 'Stosunek: 1 : ' + formatNum(Math.abs(L / H)) : 'Stosunek: płasko');
                lines.push('Różnica wysokości: ' + formatNum(H));
                lines.push('Długość skosu: ' + formatNum(skos));
                el.textContent = lines.join('\n');
            }

            /* ---- Tool 4B: Kąt prosty (Pitagoras) ---- */
            function updatePyLabels() {
                var la = $('#wsPyALabel'), lb = $('#wsPyBLabel'), ia = $('#wsPyA'), ib = $('#wsPyB');
                if (!la) return;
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
                    if (!(a > 0) || !(b > 0)) { el.textContent = 'Podaj przeciwprostokątną i ramię…'; return; }
                    if (a <= b) { el.textContent = 'Przeciwprostokątna musi być większa od ramienia'; return; }
                    el.textContent = 'Brakujące ramię: ' + formatNum(Math.sqrt(a * a - b * b));
                } else {
                    if (!(a > 0) || !(b > 0)) { el.textContent = 'Podaj boki…'; return; }
                    el.textContent = 'Przeciwprostokątna (przekątna): ' + formatNum(Math.sqrt(a * a + b * b));
                }
            }

            /* ---- Tool 4C: Pole widzenia (kamera / czujnik / reflektor) ---- */
            function renderFov() {
                var el = $('#wsFovResult');
                var ang = num('#wsFovAngle', NaN), r = num('#wsFovRange', NaN);
                var az = num('#wsFovAzimuth', NaN);
                updateFovPreview(ang, isFinite(az) ? az : 0);
                if (ang > 0 && r > 0) {
                    var rad = Math.min(ang, 360) * Math.PI / 180;
                    var lines = [];
                    if (ang < 180) {
                        lines.push('Szerokość na wprost (na zasięgu ' + formatNum(r) + '): ' + formatNum(2 * r * Math.tan(rad / 2)));
                    } else {
                        lines.push('Kąt ≥ 180° — brak „szerokości na wprost" (widok dookolny).');
                    }
                    lines.push('Pole pokrycia: ' + formatNum(0.5 * r * r * rad));
                    lines.push('Łuk na zasięgu: ' + formatNum(r * rad));
                    if (isFinite(az)) {
                        lines.push('Kierunek: azymut ' + formatNum(az) + '°');
                        if (ang < 360) {
                            var norm360 = function (d) { d = d % 360; return d < 0 ? d + 360 : d; };
                            lines.push('Azymut rogów: lewy ' + formatNum(norm360(az - ang / 2)) + '°, prawy ' + formatNum(norm360(az + ang / 2)) + '°');
                        }
                    }
                    el.textContent = lines.join('\n');
                } else {
                    el.textContent = 'Podaj kąt i zasięg…';
                }
                // Dobór kąta (odwrotnie): szerokość + odległość → potrzebny kąt widzenia.
                var nEl = $('#wsFovNeedResult');
                if (nEl) {
                    var nw = num('#wsFovNeedWidth', NaN), nd = num('#wsFovNeedDist', NaN);
                    if (nw > 0 && nd > 0) {
                        var need = 2 * Math.atan2(nw / 2, nd) * 180 / Math.PI;
                        nEl.textContent = 'Potrzebny kąt widzenia: ≈ ' + formatNum(need) + '°' +
                            '\n(by z ' + formatNum(nd) + ' objąć szerokość ' + formatNum(nw) + ')';
                    } else {
                        nEl.textContent = 'Podaj szerokość i odległość…';
                    }
                }
            }

            // Mini-podgląd: klin o danym kącie, wierzchołek na środku, obrócony wg azymutu (kompas).
            function updateFovPreview(ang, azimuth) {
                var path = $('#wsFovWedge');
                if (!path) return;
                if (!(ang > 0)) { path.setAttribute('d', ''); return; }
                var capped = Math.min(ang, 360);
                var cx = 80, cy = 50, R = 38;
                var half = capped * Math.PI / 360;
                // 0° = góra (płn.); azymut rośnie zgodnie z zegarem (ekran: oś Y w dół)
                var base = (-90 + (azimuth || 0)) * Math.PI / 180;
                var a1 = base - half, a2 = base + half;
                var p1x = (cx + R * Math.cos(a1)).toFixed(2), p1y = (cy + R * Math.sin(a1)).toFixed(2);
                var p2x = (cx + R * Math.cos(a2)).toFixed(2), p2y = (cy + R * Math.sin(a2)).toFixed(2);
                var largeArc = capped > 180 ? 1 : 0;
                path.setAttribute('d', 'M' + cx + ',' + cy + ' L' + p1x + ',' + p1y +
                    ' A' + R + ',' + R + ' 0 ' + largeArc + ' 1 ' + p2x + ',' + p2y + ' Z');
            }

            /* ---- Tool 5A: Moc / prąd / napięcie (Ohm) ---- */
            function updateElLabels() {
                var la = $('#wsElALabel'), lb = $('#wsElBLabel'), ia = $('#wsElA'), ib = $('#wsElB');
                if (!la) return;
                if (wsState.elMode === 'PU') { la.textContent = 'Moc (W)'; ia.placeholder = 'np. 2000'; lb.textContent = 'Napięcie (V)'; ib.placeholder = 'np. 230'; }
                else if (wsState.elMode === 'PI') { la.textContent = 'Moc (W)'; ia.placeholder = 'np. 2000'; lb.textContent = 'Prąd (A)'; ib.placeholder = 'np. 10'; }
                else { la.textContent = 'Napięcie (V)'; ia.placeholder = 'np. 230'; lb.textContent = 'Prąd (A)'; ib.placeholder = 'np. 10'; }
            }

            function renderEl() {
                var el = $('#wsElResult');
                var a = num('#wsElA', NaN), b = num('#wsElB', NaN);
                if (!(a > 0) || !(b > 0)) { el.textContent = 'Podaj wartości…'; return; }
                var U, I, P;
                if (wsState.elMode === 'PU') { P = a; U = b; I = U !== 0 ? P / U : 0; }
                else if (wsState.elMode === 'PI') { P = a; I = b; U = I !== 0 ? P / I : 0; }
                else { U = a; I = b; P = U * I; }
                var R = I > 0 ? U / I : null;
                var lines = [
                    'Napięcie: ' + formatNum(U) + ' V',
                    'Prąd: ' + formatNum(I) + ' A',
                    'Moc: ' + formatNum(P) + ' W',
                ];
                if (R != null) lines.push('Opór: ' + formatNum(R) + ' Ω');
                el.textContent = lines.join('\n');
            }

            /* ---- Tool 5B: Koszt energii ---- */
            function renderEnergy() {
                var el = $('#wsEnResult');
                var power = num('#wsEnPower', 0), hours = num('#wsEnHours', 0), days = num('#wsEnDays', 0);
                if (!(power > 0) || !(hours > 0) || !(days > 0)) { el.textContent = 'Podaj moc i czas…'; return; }
                var kwh = power / 1000 * hours * days;
                var lines = ['Zużycie: ' + formatNum(kwh) + ' kWh'];
                var price = num('#wsEnPrice', 0);
                if (price > 0) lines.push('Koszt: ' + formatMoneyNumber(kwh * price) + ' zł');
                el.textContent = lines.join('\n');
            }

            /* ---- Tool 5C: Spadek napięcia na kablu ---- */
            function renderVd() {
                var el = $('#wsVdResult');
                var L = num('#wsVdLen', 0), I = num('#wsVdCurrent', 0), S = num('#wsVdSection', 0), U = num('#wsVdVoltage', 230);
                if (!(L > 0) || !(I > 0) || !(S > 0)) { el.textContent = 'Podaj dane kabla…'; return; }
                var rho = wsState.vdMat === 'al' ? 0.0282 : 0.0175; // Ω·mm²/m
                var factor = wsState.vdPhase === '3' ? Math.sqrt(3) : 2;
                var dU = factor * L * I * rho / S;
                var lines = ['Spadek napięcia: ' + formatNum(dU) + ' V'];
                if (U > 0) lines.push('Spadek: ' + formatNum(dU / U * 100) + ' %');
                el.textContent = lines.join('\n');
            }

            /* ---- Tool 6A: Przelicznik jednostek ---- */
            var WS_UNITS = {
                length: { units: { 'mm': 0.001, 'cm': 0.01, 'm': 1, 'km': 1000, 'cal': 0.0254, 'stopa': 0.3048 }, def: ['m', 'cm'] },
                area:   { units: { 'mm²': 1e-6, 'cm²': 1e-4, 'm²': 1, 'ar': 100, 'ha': 10000, 'km²': 1e6 }, def: ['m²', 'cm²'] },
                volume: { units: { 'ml': 0.001, 'l': 1, 'cm³': 0.001, 'm³': 1000 }, def: ['m³', 'l'] },
                weight: { units: { 'g': 0.001, 'kg': 1, 't': 1000 }, def: ['kg', 'g'] },
            };

            function populateConvSelects() {
                var cat = WS_UNITS[wsState.convCat];
                var fromSel = $('#wsConvFrom'), toSel = $('#wsConvTo');
                if (!fromSel || !toSel) return;
                fromSel.replaceChildren();
                toSel.replaceChildren();
                Object.keys(cat.units).forEach(function(u) {
                    var o1 = document.createElement('option'); o1.value = u; o1.textContent = u; fromSel.appendChild(o1);
                    var o2 = document.createElement('option'); o2.value = u; o2.textContent = u; toSel.appendChild(o2);
                });
                fromSel.value = cat.def[0];
                toSel.value = cat.def[1];
            }

            function renderConv() {
                var el = $('#wsConvResult');
                var v = num('#wsConvValue', NaN);
                if (isNaN(v)) { el.textContent = 'Podaj wartość…'; return; }
                var units = WS_UNITS[wsState.convCat].units;
                var from = $('#wsConvFrom').value, to = $('#wsConvTo').value;
                if (!(from in units) || !(to in units)) { el.textContent = 'Podaj wartość…'; return; }
                var result = v * units[from] / units[to];
                el.textContent = formatNum(v) + ' ' + from + ' = ' + formatNum(result) + ' ' + to;
            }

            /* ---- Tool 6B: Zaokrąglenie do opakowań ---- */
            function renderAll() { renderArea(); renderCoverage(); renderVolume(); renderGrid(); renderSlope(); renderPy(); renderFov(); renderEl(); renderEnergy(); renderVd(); renderConv(); }

            /* ---- Pokaż pola właściwe dla kształtu ---- */
            function applyShapeVisibility() {
                panel.querySelectorAll('[data-shape-fields]').forEach(function(box) {
                    box.hidden = box.getAttribute('data-shape-fields') !== wsState.shape;
                });
            }

            function applyVolShapeVisibility() {
                panel.querySelectorAll('[data-volshape-fields]').forEach(function(box) {
                    box.hidden = box.getAttribute('data-volshape-fields') !== wsState.volShape;
                });
                // [EN] „Pole × grubość" nie używa jednostki wymiarów (pole=m², grubość=cm)
                var dimGroup = $('#wsVolDimUnitGroup');
                if (dimGroup) dimGroup.hidden = wsState.volShape === 'areaThick';
            }

            function applyGridModeVisibility() {
                var countGroup = $('#wsGridCountGroup'), spacingGroup = $('#wsGridSpacingGroup');
                if (countGroup) countGroup.hidden = wsState.gridMode === 'spacing';
                if (spacingGroup) spacingGroup.hidden = wsState.gridMode !== 'spacing';
            }

            /* ---- Wiązania ---- */
            bindToggle('#wsShapeToggle', 'data-shape', function(v) { wsState.shape = v; applyShapeVisibility(); renderArea(); });
            bindToggle('#wsDimUnitToggle', 'data-dimunit', function(v) { wsState.dimUnit = v; renderArea(); });
            bindToggle('#wsCovModeToggle', 'data-covmode', function(v) { wsState.covMode = v; updateCovRateLabel(); renderCoverage(); });
            bindToggle('#wsVolShapeToggle', 'data-volshape', function(v) { wsState.volShape = v; applyVolShapeVisibility(); renderVolume(); });
            bindToggle('#wsVolDimUnitToggle', 'data-voldimunit', function(v) { wsState.volDimUnit = v; renderVolume(); });
            bindToggle('#wsGridUnitToggle', 'data-gridunit', function(v) { wsState.gridUnit = v; renderGrid(); });
            bindToggle('#wsGridModeToggle', 'data-gridmode', function(v) { wsState.gridMode = v; applyGridModeVisibility(); renderGrid(); });
            bindToggle('#wsSlModeToggle', 'data-slmode', function(v) { wsState.slMode = v; updateSlVarLabel(); renderSlope(); });
            bindToggle('#wsPyModeToggle', 'data-pymode', function(v) { wsState.pyMode = v; updatePyLabels(); renderPy(); });
            bindToggle('#wsElModeToggle', 'data-elmode', function(v) { wsState.elMode = v; updateElLabels(); renderEl(); });
            bindToggle('#wsVdMatToggle', 'data-vdmat', function(v) { wsState.vdMat = v; renderVd(); });
            bindToggle('#wsVdPhaseToggle', 'data-vdphase', function(v) {
                wsState.vdPhase = v;
                var volt = $('#wsVdVoltage'); if (volt) volt.value = v === '3' ? '400' : '230';
                renderVd();
            });
            bindToggle('#wsConvCatToggle', 'data-convcat', function(v) { wsState.convCat = v; populateConvSelects(); renderConv(); });
            var convFrom = $('#wsConvFrom'), convTo = $('#wsConvTo');
            if (convFrom) convFrom.addEventListener('change', renderConv);
            if (convTo) convTo.addEventListener('change', renderConv);

            panel.addEventListener('input', function(e) {
                if (!e.target.matches('input')) return;
                renderAll();
            });

            var toCov = $('#wsAreaToCoverageBtn');
            if (toCov) toCov.addEventListener('click', function() {
                var r = netArea();
                if (!r.ok) { showToast('Najpierw podaj wymiary', 'error'); return; }
                $('#wsCovArea').value = formatRawNum(r.net);
                renderCoverage();
                $('#wsCovArea').scrollIntoView({ behavior: _smoothOrAuto(), block: 'center' });
                showToast('▽ Przeniesiono pole: ' + formatNum(r.net) + ' m²', 'success');
            });


            // [EN] Tap wyniku = kopiuj; przytrzymaj = do notatnika (T1-2)
            ['#wsAreaResult', '#wsCovResult', '#wsVolResult', '#wsGridResult', '#wsSlResult', '#wsPyResult', '#wsFovResult', '#wsFovNeedResult', '#wsElResult', '#wsEnResult', '#wsVdResult', '#wsConvResult'].forEach(function(sel) {
                var el = $(sel);
                if (!el) return;
                el.addEventListener('click', function(e) {
                    if (el.dataset.longPressed === 'true') { delete el.dataset.longPressed; return; }
                    var t = el.textContent.trim();
                    if (!t || t.indexOf('Podaj') === 0) return;
                    copyText(t).then(function() { _toastCopied(t); }).catch(function() {});
                });
                bindLongPressNotepad(el, function() {
                    var t = el.textContent.trim();
                    if (!t || t.indexOf('Podaj') === 0) return '';
                    var lbl = _NP_WS_LABELS[el.id] || 'Wynik';
                    return lbl + ': ' + t.replace(/\s+/g, ' ');
                });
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

        // Ekran ładowania (logo) — chowamy gdy kalkulator gotowy, ale z minimalnym czasem
        // pokazania, by nie mignął przy szybkim (cache'owanym) starcie. Po fade usuwamy z układu
        // (hidden) → zero kosztu i zero przechwytywania dotyku. Tylko transform/opacity (GPU).
        function hideSplash() {
            var el = document.getElementById('appSplash');
            if (!el || el.hidden) return;
            var MIN_SHOW = 450;
            var go = function () {
                el.classList.add('is-hiding');
                var done = function () { el.hidden = true; };
                el.addEventListener('transitionend', done, { once: true });
                setTimeout(done, 700); // fallback gdyby transitionend nie przyszedł
            };
            var elapsed = (window.performance && performance.now) ? performance.now() : MIN_SHOW;
            if (elapsed >= MIN_SHOW) go(); else setTimeout(go, MIN_SHOW - elapsed);
        }

        function init() {
            /* [EN] Wrap graph canvas for CSS zoom/pan */
            var graphFsExitEl = $('#graphFsExitBtn');
            if (graphFsExitEl && graphContainer) graphContainer.appendChild(graphFsExitEl);

            loadFromStorage();
            applyUnitNameMode();
            if (STATE.settings.unitProfile !== 'custom') STATE.settings.unitProfile = _detectUnitProfile(); // T2-10 — sync etykiety z defaultUnits
            initTheme(); // tryb ciemny: synchronizuj ikonę przełącznika + podłącz reakcje
            registerCustomUnits(); // własne jednostki użytkownika rozpoznawalne od razu w kalkulatorze

            // [EN] FAZA 1 — tylko kalkulator standardowy. Stawiamy go natychmiast, żeby był
            // interaktywny od razu po otwarciu PWA (osoba „wpadam policzyć i wypadam" nie czeka
            // na inicjalizację wykresu/Warsztatu/parsera, które są częścią innych zakładek).
            buildCalcButtons();
            if (STATE.settings.calcKeys === 'wzory') renderCalcKeys('wzory');
            _syncCalcKeysToggles();
            bindCalcExampleChips(); // [EN] chips on calc panel — sync in phase 1 (not deferred with help DOM)
            applyCalcLayout(); // układ Standard z ustawień (klawisze / „zdanie najpierw”)
            calcExpr.addEventListener('pointerdown', function() {
                // Tap w tekst oznacza świadomą edycję wyniku po '=', nie nowy kalkulatorowy wpis.
                STATE.calc.justEvaluated = false;
                STATE.calc._evalUnit = null;
            });
            // Treść pola zmieniona po „=” (klawiatura telefonu, chip, przykład) → to już nowe działanie,
            // więc kolejne „=” ma zapisać się do historii (wcześniej flaga zostawała i „=” nic nie robiło).
            calcExpr.addEventListener('input', function() {
                if (STATE.calc.justEvaluated && calcExpr.value !== STATE.calc._evalText) {
                    STATE.calc.justEvaluated = false;
                    STATE.calc._evalUnit = null;
                }
                liveEval();
            });
            calcExpr.addEventListener('keydown', function(e) {
                if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
                    e.preventDefault();
                    copyCurrentCalcResult();
                    return;
                }
                if (STATE.calc.justEvaluated && !e.metaKey && !e.ctrlKey && !e.altKey) {
                    // Fizyczna klawiatura ma te same zasady co pad: cyfra/tekst zaczyna nową
                    // kalkulację, operator kontynuuje na wyniku. Kliknięcie w pole powyżej
                    // wyłącza ten stan, więc ręczna edycja pozostaje możliwa.
                    if (['+', '-', '*', '/', '×', '÷', '%'].indexOf(e.key) !== -1) {
                        STATE.calc.justEvaluated = false;
                    } else if (e.key !== '=' && e.key.length === 1) {
                        _beginFreshCalcAfterEquals();
                    } else if (e.key === 'Backspace' || e.key === 'Delete') {
                        STATE.calc.justEvaluated = false;
                    }
                }
                if ((e.key === 'ArrowUp' || e.key === 'ArrowDown') && !e.shiftKey && !e.altKey && !e.metaKey && !e.ctrlKey &&
                    !(calcExprAC && calcExprAC.classList.contains('open'))) {
                    if (_calcHistoryStep(e.key === 'ArrowUp' ? 1 : -1)) { e.preventDefault(); return; }
                }
                if (e.key === 'Enter' && e.shiftKey) return; // [EN] Shift+Enter — nowa linia w wyrażeniu
                if (calcExprAC && calcExprAC.classList.contains('open') && (e.key === 'Enter' || e.key === 'Tab')) return; // [EN] AC wybiera sugestię
                if (e.key === 'Enter') { e.preventDefault(); handleCalcAction('='); return; } // [EN] Enter = oblicz
                if (e.key === '=') { e.preventDefault(); _insertCalcExprText('='); return; } // [EN] „100%=20" — literal =, nie 100%→1
                if (e.key === 'Escape') { handleCalcAction('AC'); }
            });
            setupPlaceholderMarquee();
            initCalcAutocomplete(calcExpr, calcExprAC);
            restoreSession();
            localizeModKeys(document);
            function _onCalcAssistViewport() { // [EN] przełącz mobile bubble ↔ desktop chips przy resize
                if (_calcAssistWide()) _hideCalcAssistBubble();
                else if (calcExprAC) calcExprAC.classList.remove('open');
                liveEval();
            }
            window.addEventListener('resize', _onCalcAssistViewport);
            if (window.visualViewport) window.visualViewport.addEventListener('resize', _onCalcAssistViewport);
            liveEval();
            requestAnimationFrame(function() { fitCalcLayout(); fitCalcDisplay(); }); // [EN] budżet ekranika od razu — bez skoku przy 1→2 linii wyniku
            renderHistory();
            hideSplash(); // kalkulator gotowy → zgaś ekran ładowania (z minimalnym czasem pokazu)

            // [EN] FAZA 2 — reszta (wykres, stałe, ostatnie komendy, autouzupełnianie, Warsztat,
            // kreator, badge). Poza krytyczną ścieżką: w bezczynności, a najpóźniej przy pierwszym
            // wejściu w inną zakładkę (switchTab woła runDeferredInit). Główny wątek wolny dla kalkulatora.
            if ('requestIdleCallback' in window) requestIdleCallback(runDeferredInit, { timeout: 400 });
            else setTimeout(runDeferredInit, 0);
        }

        // [EN] Faza 2 „po cichu wstaje" w tle, ale POCIĘTA na kawałki — każdy w osobnym oknie
        // bezczynności (requestIdleCallback), żeby tło rozgrzewało się łagodnie i NIGDY nie zajęło
        // wątku na tyle długo, by spowolnić odczucie kalkulatora standardowego. Klik w inną zakładkę
        // domyka resztę natychmiast (flushDeferredInit). _deferredQueue: null=niewystartowane,
        // []=skończone, [..]=w trakcie sączenia.
        var _deferredQueue = null;
        function runDeferredInit() {
            if (_deferredQueue !== null) return;
            _deferredQueue = [
                function () { ensureHelpSystem(); }, // [EN] help DOM/search/commands — off critical path (open buttons call ensureHelpSystem lazily)
                function () { updateGraph(); },
                function () { renderConstants(); renderAllRecentCommands(); },
                function () { initAutocomplete(graphCommand, $('#graphCommandAC')); },
                function () { initWarsztat(); },
                function () {
                    updateKreatorModeUI();
                    updateKreatorPreview();
                    if (typeof updateGraphCmdBadge === 'function') updateGraphCmdBadge(graphCommand.value.trim());
                },
            ];
            scheduleDeferredChunk();
        }
        function scheduleDeferredChunk() {
            if (!_deferredQueue || !_deferredQueue.length) return;
            var run = function () {
                if (!_deferredQueue || !_deferredQueue.length) return;
                var task = _deferredQueue.shift();
                try { task(); } catch (e) {}
                scheduleDeferredChunk(); // następny kawałek dopiero w kolejnym oknie bezczynności
            };
            if ('requestIdleCallback' in window) requestIdleCallback(run, { timeout: 600 });
            else setTimeout(run, 0);
        }
        // [EN] User wszedł w zakładkę zanim tło się dogrzało → dokończ pozostałe kawałki OD RAZU.
        function flushDeferredInit() {
            if (_deferredQueue === null) runDeferredInit();
            while (_deferredQueue && _deferredQueue.length) {
                var task = _deferredQueue.shift();
                try { task(); } catch (e) {}
            }
        }

        init();

        document.querySelectorAll('[data-command]').forEach(function(el) {
            el.setAttribute('data-command', expandHelpCommand(el.getAttribute('data-command')));
        });

        function runParserSmokeTests() {
            var cases = [
                { name: 'podzial z liczba punktow', command: 'x=120/4 | m=10/10 | @edges', expect: 'division' },
                { name: 'podzial staly bez /liczby', command: 'x=120 | co=20 | opis=otwory', expect: 'division' },
                { name: 'wieloseria', command: 'x=120/4 ;; x=120/6 | y=30', expectCount: 2 },
                { name: 'geometria punkt', command: 'punkt=150;200 | label=A', expect: 'geometry' },
                { name: 'kamera pozycyjna + kat HxV', command: 'kamera=0;0;4 | kąt=90;55 | cel=-1,5;10 | zasięg=30', expect: 'geometry' },
                { name: 'geometria siatka', command: 'siatka=400x300 | co=100x100', expect: 'geometry' },
                { name: 'funkcja sinus', command: 'f(x)=sin(x)', expect: 'function' },
            ];
            return cases.map(function(test) {
                try {
                    var parsed = parseCommandSeries(test.command);
                    var pass = !!parsed.length;
                    if (test.expect) pass = pass && parsed[0].type === test.expect;
                    if (test.expectCount) pass = pass && parsed.length === test.expectCount;
                    if (test.command === 'f(x)=sin(x)') {
                        var y = compileGraphExpression(test.command)(Math.PI / 2);
                        pass = pass && Math.abs(y - 1) < 1e-9;
                    }
                    return { name: test.name, pass: pass, parsed: parsed };
                } catch (err) {
                    return { name: test.name, pass: false, error: err.message };
                }
            });
        }

        // [EN] Auto-testy WIERNOŚCI rzutu x,y,z → x,y dla kamery na wysokości.
        // Każdy przypadek ma ZNANY wynik policzony z geometrii (zamknięta forma), więc
        // udowadnia, że to realna projekcja perspektywiczna, nie schemat. Sprawdzamy też
        // spójność: tekst (dNear/dFar po osi) vs. rysowany wielokąt (narożniki na canvasie).
        function runProjectionSmokeTests() {
            function geoOf(cmd) {
                var parsed = parseCommandSeries(cmd);
                if (!parsed.length || parsed[0].type !== 'geometry') throw new Error('nie sparsowano geometrii');
                return parsed[0].data;
            }
            function near(a, b, tol) { return Math.abs(a - b) <= (tol == null ? 1e-6 : tol); }
            var T = [];

            // A) Zamknięta forma głębokości po osi: oz=10, pochył=45°, pionowy FOV=30°.
            //    dNear = 10/tan(60°) = 5.773503,  dFar = 10/tan(30°) = 17.320508.
            T.push(function() {
                var g = geoOf('kamera=0;0;10 ,, kierunek=0 ,, kąt=60;30 ,, pochył=45 ,, zasięg=100');
                if (!g.footprint) return { name: 'A: footprint istnieje', pass: false };
                var f = g.footprint;
                return { name: 'A: dNear/dFar po osi (zamknięta forma)',
                    pass: !g.groundVanished && near(f.dNear, 10 / Math.tan(60 * Math.PI / 180), 1e-3)
                        && near(f.dFar, 10 / Math.tan(30 * Math.PI / 180), 1e-3) && !f.farClamped,
                    got: 'dNear=' + f.dNear.toFixed(4) + ' dFar=' + f.dFar.toFixed(4) };
            });

            // B) Daleki brzeg ucięty do zasięgu sensora (zasięg=12 < 17.32).
            T.push(function() {
                var g = geoOf('kamera=0;0;10 ,, kierunek=0 ,, kąt=60;30 ,, pochył=45 ,, zasięg=12');
                var f = g.footprint;
                return { name: 'B: daleki brzeg ucięty do zasięgu',
                    pass: !!f && f.farClamped === true && near(f.dFar, 12, 1e-6) && near(f.dNear, 10 / Math.tan(60 * Math.PI / 180), 1e-3),
                    got: f ? 'dFar=' + f.dFar.toFixed(4) + ' clamp=' + f.farClamped : 'brak footprint' };
            });

            // C) Kamera patrzy w GÓRĘ (V=45° w górę) → pole nie sięga ziemi: zero pokrycia.
            T.push(function() {
                var g = geoOf('kamera=0;0;4 ,, kąt=90;30 ,, kierunek=0;45 ,, zasięg=20');
                return { name: 'C: patrzy w górę → znika ziemia',
                    pass: g.groundVanished === true && g.footprint == null,
                    got: 'groundVanished=' + g.groundVanished + ' footprint=' + (g.footprint ? 'jest' : 'null') };
            });

            // D) Pochylenie WYLICZONE z celu: kamera 10 m nad ziemią celuje w punkt 10 m dalej
            //    → θ = atan(10/10) = 45°.
            T.push(function() {
                var g = geoOf('kamera=0;0;10 ,, cel=10;0');
                return { name: 'D: pochył z celu = atan(Δh/dyst) = 45°',
                    pass: g.tilt != null && near(g.tilt, 45, 1e-6),
                    got: 'tilt=' + (g.tilt == null ? 'null' : g.tilt.toFixed(4)) };
            });

            // E) Spójność TEKST vs RYSUNEK + symetria: dla kierunku 0° środek bliskiego brzegu
            //    (narożniki nA,nB rzutowane pełną projekcją 3D) ma x == dNear z opisu, a y symetryczne.
            T.push(function() {
                var g = geoOf('kamera=0;0;10 ,, kierunek=0 ,, kąt=60;30 ,, pochył=45 ,, zasięg=100');
                var f = g.footprint;
                var midX = (f.nA.x + f.nB.x) / 2;
                return { name: 'E: środek rysowanego bliskiego brzegu == dNear (tekst==rysunek)',
                    pass: near(midX, f.dNear, 1e-3) && near(f.nA.x, f.nB.x, 1e-6)
                        && near(f.nA.y, -f.nB.y, 1e-6) && f.dFar > f.dNear,
                    got: 'midX=' + midX.toFixed(4) + ' dNear=' + f.dNear.toFixed(4) + ' nA.y=' + f.nA.y.toFixed(3) };
            });

            // F) Wariant płaski (bez z=): brak rzutu na ziemię (footprint null), płaski wycinek.
            T.push(function() {
                var g = geoOf('kamera=0;0 ,, kierunek=0 ,, kąt=90 ,, zasięg=10');
                return { name: 'F: bez wysokości → płaski wycinek (footprint null)',
                    pass: g.footprint == null && near(g.oz, 0) && !g.groundVanished,
                    got: 'oz=' + g.oz + ' footprint=' + (g.footprint ? 'jest' : 'null') };
            });

            // G) krawędźP — przypięcie PRAWEGO brzegu w (10;0) przy kąt=90: oś = brzeg + 45° = 45°,
            //    zasięg = odległość do punktu = 10 (bo zasięg= nie podany).
            T.push(function() {
                var g = geoOf('kamera=0;0 ,, kąt=90 ,, krawędźP=10;0');
                var degDir = ((g.dir * 180 / Math.PI) % 360 + 360) % 360;
                return { name: 'G: krawędźP=10;0 @kąt90 → oś 45°, zasięg 10',
                    pass: g.dirMode === 'krawędź' && g.edgeSide === 'P' && near(degDir, 45, 1e-6) && near(g.range, 10, 1e-6),
                    got: 'oś=' + degDir.toFixed(3) + '° zasięg=' + g.range.toFixed(3) + ' tryb=' + g.dirMode };
            });

            // H) krawędźL — LEWY brzeg w (0;10) przy kąt=90: oś = brzeg − 45° = 90 − 45 = 45°.
            //    Ten sam stożek co w G (środek 45°, rozpięty 0…90°), tylko przypięty drugą krawędzią.
            T.push(function() {
                var g = geoOf('kamera=0;0 ,, kąt=90 ,, krawędźL=0;10');
                var degDir = ((g.dir * 180 / Math.PI) % 360 + 360) % 360;
                return { name: 'H: krawędźL=0;10 @kąt90 → oś 45°',
                    pass: g.dirMode === 'krawędź' && g.edgeSide === 'L' && near(degDir, 45, 1e-6) && near(g.range, 10, 1e-6),
                    got: 'oś=' + degDir.toFixed(3) + '° zasięg=' + g.range.toFixed(3) };
            });

            // I) „z ogniskowej": ogniskowa=50, matryca=36;24 → poziomy FOV = 2·atan(36/100),
            //    pionowy FOV = 2·atan(24/100). Jawny zasięg ma zostać nietknięty przez tryb optyki.
            T.push(function() {
                var g = geoOf('kamera=0;0 ,, ogniskowa=50 ,, matryca=36;24 ,, zasięg=25');
                var expH = 2 * Math.atan(36 / (2 * 50)) * 180 / Math.PI;
                var expV = 2 * Math.atan(24 / (2 * 50)) * 180 / Math.PI;
                return { name: 'I: kąt z ogniskowej 50 mm + matryca 36×24',
                    pass: g.fovFromLens === true && near(g.fov, expH, 1e-4) && near(g.fovV, expV, 1e-4) && near(g.range, 25, 1e-9),
                    got: 'fov=' + g.fov.toFixed(3) + ' (oczek. ' + expH.toFixed(3) + ') fovV=' + g.fovV.toFixed(3) };
            });

            // J) Etykieta „do horyzontu": górny promień kadru ≥ poziom (pochył 10° < pionowy FOV/2 = 15°)
            //    → daleki brzeg sięga horyzontu i jest ucięty zasięgiem (farHorizon).
            T.push(function() {
                var g = geoOf('kamera=0;0;10 ,, kierunek=0 ,, kąt=60;30 ,, pochył=10 ,, zasięg=100');
                var f = g.footprint;
                return { name: 'J: daleki brzeg do horyzontu (farHorizon)',
                    pass: !!f && f.farHorizon === true && f.farClamped === true && near(f.dFar, 100, 1e-6) && !g.groundVanished,
                    got: f ? 'farHorizon=' + f.farHorizon + ' dFar=' + f.dFar.toFixed(3) : 'brak footprint' };
            });

            // K) Tryb krawędź 3D (round-trip): bierzemy znaną pozę (azymut 0°, pochył 30°), czytamy
            //    jej BLISKI-LEWY narożnik na ziemi, podajemy go jako krawędźL — solver MUSI odzyskać
            //    pochył 30°, oś 0° i wyliczyć cel = trafienie osi w ziemię = 10/tan(30°) = 17,3205.
            T.push(function() {
                var pl = function(n) { return n.toFixed(5).replace('.', ','); };
                var base = geoOf('kamera=0;0;10 ,, kierunek=0 ,, kąt=60;40 ,, pochył=30 ,, zasięg=300');
                if (!base.footprint) return { name: 'K: 3D edge round-trip', pass: false, got: 'brak base footprint' };
                var nb = base.footprint.nB; // bliski-lewy narożnik (sh=+1)
                var g = geoOf('kamera=0;0;10 ,, kąt=60;40 ,, krawędźL=' + pl(nb.x) + ';' + pl(nb.y));
                var degDir = ((g.dir * 180 / Math.PI) % 360 + 360) % 360;
                var dDir = Math.min(degDir, 360 - degDir); // odległość kątowa od 0°
                var celExp = 10 / Math.tan(30 * Math.PI / 180);
                var celOK = g.celCalcX != null && near(g.celCalcX, celExp, 1e-2) && near(g.celCalcY, 0, 1e-2);
                return { name: 'K: krawędźL 3D odzyskuje pochył/azymut/cel z narożnika',
                    pass: g.dirMode === 'krawędź' && g.tilt != null && near(g.tilt, 30, 1e-2) && near(dDir, 0, 1e-2) && celOK,
                    got: 'tilt=' + (g.tilt == null ? 'null' : g.tilt.toFixed(3)) + ' oś=' + degDir.toFixed(3)
                        + ' cel=(' + (g.celCalcX == null ? '—' : g.celCalcX.toFixed(3)) + ',' + (g.celCalcY == null ? '—' : g.celCalcY.toFixed(3)) + ')' };
            });

            return T.map(function(fn) {
                try { return fn(); } catch (err) { return { name: 'wyjątek', pass: false, error: err.message }; }
            });
        }

        function runCalcSmokeTests() {
            function _smokeCurUnit(code) { // T4-20 — oczekiwana etykieta waluty w smoke
                if (code === 'PLN') return 'zł';
                var SYM = (window.MATM0_DATA || {}).CUR_DISPLAY_SYM || {};
                if (STATE.settings.currencyCompactSymbols !== false && SYM[code]) return SYM[code];
                return code;
            }
            function _smokeCurInText(text, code) {
                var u = _smokeCurUnit(code);
                if (u.length <= 2) return text.indexOf(u) >= 0 || new RegExp(code, 'i').test(text);
                return new RegExp(u.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i').test(text);
            }
            var cases = [
                // długość — domyślnie __auto__ (czytelny autodobór); Raycast-style konwersje jawne
                { expr: '2 cm + 5 mm', value: 2.5, unit: 'cm' },
                { expr: '5 km na mile', value: 3.106856, unit: 'mili', tol: 1e-3 }, // ułamek → dopełniacz lp. (3,1 mili)
                { expr: "5' + 6\"", value: 167.64, unit: 'cm' }, // 5 ft 6 in → 1676,4 mm → 167,64 cm
                { expr: '6 cali na mm', value: 152.4, unit: 'mm' },   // PL formy cala: cal/cale/cali
                // masa
                { expr: '2 kg + 300 g', value: 2.3, unit: 'kg' },
                { expr: '5 funtow na kg', value: 2.267962, unit: 'kg', tol: 1e-4 },
                // czas
                { expr: '90 min na h', value: 1.5, unit: 'h' },
                { expr: '2 h + 30 min', value: 2.5, unit: 'h' },   // @auto: text „2 h 30 min", value nadal 2,5 h
                // temperatura (offset)
                { expr: '20 C na F', value: 68, unit: '°F' },
                { expr: '100 C na K', value: 373.15, unit: 'K' },
                { expr: '32 F na C', value: 0, unit: '°C' },
                // dane (binarnie)
                { expr: '2 GB na MB', value: 2000, unit: 'MB' }, // SI: 1 GB = 1000 MB (binarnie: GiB/MiB)
                // objętość
                { expr: '1.5 l na ml', value: 1500, unit: 'ml' },
                // pole
                { expr: '2 ha na m2', value: 20000, unit: 'm²' },
                // kąt
                { expr: '180 deg na rad', value: Math.PI, unit: 'rad', tol: 1e-6 },
                // prędkość (oś m/s) — tokeny ze slashem łapane jako jeden token
                { expr: '100 km/h na m/s', value: 27.777778, unit: 'm/s', tol: 1e-5 },
                { expr: '10 m/s na km/h', value: 36, unit: 'km/h', tol: 1e-6 },
                { expr: '1 km/s na km/h', value: 3600, unit: 'km/h', tol: 1e-6 },
                { expr: '1 km/h na m/h', value: 1000, unit: 'm/h', tol: 1e-6 },
                { expr: '60 mph na km/h', value: 96.56064, unit: 'km/h', tol: 1e-4 },
                { expr: '100 kph na m/s', value: 27.777778, unit: 'm/s', tol: 1e-5 }, // alias kph=km/h
                { expr: '10 knots na km/h', value: 18.52, unit: 'km/h', tol: 1e-6 },
                { expr: '1 węzeł na km/h', value: 1.852, unit: 'km/h', tol: 1e-6 },
                { expr: '10 kn na m/s', value: 5.144444, unit: 'm/s', tol: 1e-5 },
                { expr: '1 ft/s na cm/s', value: 30.48, unit: 'cm/s', tol: 1e-6 },
                { expr: '36 km/h', value: 36, unit: 'km/h', tol: 1e-9 },               // jednostka robocza km/h
                { expr: '2 mil na km', value: 3.218688, unit: 'km', tol: 1e-6 },      // regresja: „mil" dalej = mile (długość)
                // miks kategorii → brak konwersji (nie wybucha, po prostu bez wyniku jednostkowego)
                { expr: '2 kg + 3 cm', unit: null },
                { expr: '36 km/h + 5 kg', unit: null },                               // prędkość + masa → miks
                // finanse PL (VAT) — „vat" = poprawna operacja (÷/×1,23), nie alias 23%
                { expr: 'brutto 1000', value: 1230 },              // netto→brutto ×1,23
                { expr: '1000 brutto', value: 1230 },
                { expr: 'brutto 1000 8%', value: 1080 },           // własna stawka 8%
                { expr: 'netto 1230', value: 1000 },               // brutto→netto ÷1,23
                { expr: '1230 netto', value: 1000 },
                { expr: 'netto 1230 8%', value: 1230 / 1.08, tol: 1e-6 },
                { expr: '1560 - vat', value: 1560 / 1.23, tol: 1e-6 }, // usuń VAT z brutta = 1268,29
                { expr: '100 - vat', value: 100 / 1.23, tol: 1e-6 },   // = 81,30 (nie 77!)
                { expr: '50 - vat 20%', value: 50 / 1.2, tol: 1e-6 },  // ÷1,20 = 41,67
                { expr: '1000 + vat', value: 1230 },               // dodaj VAT = ×1,23
                { expr: '50 + vat 20%', value: 60 },               // ×1,20
                { expr: '1000 + vat 8%', value: 1080 },
                { expr: 'vat od 1000', value: 230 },               // sama kwota podatku
                { expr: 'vat 8% od 1000', value: 80 },
                { expr: 'gross 1000', value: 1230 },
                { expr: 'net 1230', value: 1000 },
                { expr: 'tax on 1000', value: 230 },
                { expr: '1560 - tax', value: 1560 / 1.23, tol: 1e-6 },
                // odwrócona kolejność stawki: "B ± P% vat" ≡ "B ± vat P%"
                { expr: '100 + 23% vat', value: 123, tol: 1e-6 },
                { expr: '100 - 23% vat', value: 100 / 1.23, tol: 1e-6 }, // usuń VAT, NIE 77
                { expr: '50 + 20% vat', value: 60, tol: 1e-6 },
                { expr: '1000 + 8% tax', value: 1080, tol: 1e-6 },
                { expr: '100+23%vat', value: 123, tol: 1e-6 },           // bez spacji
                { expr: '100 + 23 % vat', value: 123, tol: 1e-6 },       // spacja przed %
                { expr: '100 + 23%', value: 123, tol: 1e-6 },            // regresja: goły % bez „vat" nietknięty
                { expr: '100 - 23%', value: 77, tol: 1e-6 },             // regresja: goły − % to NIE usunięcie VAT
                // procent OD bazy + operatory (regresja: procent nie może „gubić się", gdy coś idzie po nim)
                { expr: '537 + 12%', value: 601.44, tol: 1e-6 },        // procent od liczby
                { expr: '3*160 + 12%', value: 537.6, tol: 1e-6 },       // procent od DZIAŁANIA
                { expr: '537 + 12% + 5', value: 606.44, tol: 1e-6 },    // (537+12%) potem +5 — NIE 542,12
                { expr: '537 + 12% - 5', value: 596.44, tol: 1e-6 },
                { expr: '100 + 10% + 10%', value: 121, tol: 1e-6 },     // łańcuch: każdy procent od bieżącej bazy
                { expr: '200 + 10% + 10%', value: 242, tol: 1e-6 },
                { expr: '100 + 10% + 5%', value: 115.5, tol: 1e-6 },
                { expr: '100 + 20 + 10%', value: 132, tol: 1e-6 },      // baza = cała lewa strona (120)
                { expr: '537*12 + 12%', value: 7217.28, tol: 1e-6 },    // procent od iloczynu
                { expr: '537 + 12%*12', value: 538.44, tol: 1e-6 },     // po „×" procent ZOSTAJE ułamkiem
                { expr: '100*50%', value: 50, tol: 1e-6 },              // 50% jako ułamek przy mnożeniu
                { expr: '100/50%', value: 200, tol: 1e-6 },
                { expr: '12%*100', value: 12, tol: 1e-6 },
                // „ile %" — kierunek ODWROTNY (wynik = procent, unit '%')
                { expr: 'ile % stanowi 25 z 200', value: 12.5, tol: 1e-6, unit: '%' },
                { expr: '25 z 200 stanowi ile %', value: 12.5, tol: 1e-6, unit: '%' },
                { expr: 'jaki procent stanowi 25 z 200', value: 12.5, tol: 1e-6, unit: '%' },
                { expr: '150 z 20%', value: 30, tol: 1e-6 },
                { expr: 'napiwek 15% na 42', value: 48.3, tol: 1e-6 },
                { expr: 'odejmij 20% od 150', value: 120, tol: 1e-6 },
                { expr: '300 połowa', value: 150 },
                { expr: '3 do 5 proporcja', value: 0.6, tol: 1e-6 },
                { expr: 'ile procent to 25 z 200', value: 12.5, tol: 1e-6, unit: '%' },
                { expr: '25 z 200 to ile %', value: 12.5, tol: 1e-6, unit: '%' },
                { expr: '5,99 z 9,99 ile procent', value: 5.99 / 9.99 * 100, tol: 1e-6, unit: '%' },
                { expr: '5,99 z 9,99 ile to procent', value: 5.99 / 9.99 * 100, tol: 1e-6, unit: '%' },
                { expr: 'średnia z 10 15 20 35 40', value: 24, tol: 1e-6 },
                { expr: 'average of 10 15 20 35 40', value: 24, tol: 1e-6 },
                { expr: 'mean of 10, 15, 20', value: 15, tol: 1e-6 },
                { expr: '25 to ile % z 200', value: 12.5, tol: 1e-6, unit: '%' },
                { expr: 'ile % stanowi 50 z 50', value: 100, tol: 1e-6, unit: '%' },
                // baza procentowa — znasz X% = Y, szukasz Z% (domyślnie 100%)
                { expr: '8,5% to 20, ile 100%', value: 20 * 100 / 8.5, tol: 1e-6 },
                { expr: '8,5%=20;100%', value: 20 * 100 / 8.5, tol: 1e-6 },
                { expr: '8,5%=20', value: 20 * 100 / 8.5, tol: 1e-6 },
                { expr: '8,5% to 20, ile 50%', value: 20 * 50 / 8.5, tol: 1e-6 },
                { expr: '8,5%=20;50%', value: 20 * 50 / 8.5, tol: 1e-6 },
                { expr: 'ile to 50% gdy 8,5% to 20', value: 20 * 50 / 8.5, tol: 1e-6 },
                { expr: '20 is 8.5% of what', value: 20 * 100 / 8.5, tol: 1e-6 },
                { expr: 'what is 50% if 8.5% is 20', value: 20 * 50 / 8.5, tol: 1e-6 },
                { expr: 'ile to 100% gdy 8,5% to 20', value: 20 * 100 / 8.5, tol: 1e-6 },
                { expr: '8,5% to 80pln', value: Math.round(80 * 100 / 8.5 * 100) / 100, unit: 'zł' },
                { expr: '80pln to 8,5%', value: Math.round(80 * 100 / 8.5 * 100) / 100, unit: 'zł' },
                { expr: '80pln=8,5%', value: Math.round(80 * 100 / 8.5 * 100) / 100, unit: 'zł' },
                { expr: '20pln to 8,5%', value: Math.round(20 * 100 / 8.5 * 100) / 100, unit: 'zł' },
                { expr: 'ile to 50% gdy 20pln to 8,5%', value: Math.round(20 * 50 / 8.5 * 100) / 100, unit: 'zł' },
                { expr: '8,5% to 80 pln, ile 50%', value: Math.round(80 * 50 / 8.5 * 100) / 100, unit: 'zł' },
                { expr: '80 pln to 8,5% z czego', value: Math.round(80 * 100 / 8.5 * 100) / 100, unit: 'zł' },
                { expr: '20% z 100', value: 20, tol: 1e-6 },            // FORWARD nadal liczba (nie %)
                { expr: '89% z 6%', value: 5.34, tol: 1e-6, unit: '%' },
                { expr: '89% of 6%', value: 5.34, tol: 1e-6, unit: '%' },
                { expr: '81%*6%', value: 0.0486, tol: 1e-6 },
                // daty — deterministyczny zakres
                { expr: 'ile dni od 1.01.2026 do 1.02.2026', value: 31 },
                // koszt trasy/paliwa (deterministyczny): 300/100·7=21 l · 6,50 = 136,50 zł
                { expr: 'koszt trasy 300 km 7 l/100km 6,50 zł/l', value: 136.5, tol: 1e-6, unit: 'zł' },
                { expr: 'paliwo na 100 km 8 l/100 7 zł/l', value: 56, tol: 1e-6, unit: 'zł' },
                // kroki (MATM0_STEPS): jawna komenda i gołe równanie
                { expr: 'rozwiąż 2x + 3 = 7', value: 2 },
                { expr: '3(x - 2) = x + 4', value: 5 },
                { expr: 'solve x^2 = 0', value: 0 },
                { expr: 'kroki 1/2 + 1/3', value: 5 / 6, tol: 1e-9 },
                { expr: 'kroki 2 + 3 * 4', value: 14 },
                { expr: '2 * (3 + 4)^2 krok po kroku', value: 98 },
                { expr: 'całka x^2 od 0 do 3', value: 9, tol: 1e-9 },
                { expr: 'całka od 0 do pi sin(x)', value: 2, tol: 1e-9 },
                // granice (MATM0_LIMITS): rozkład 0/0, najwyższa potęga, liczba e, pierwiastki
                { expr: 'lim x→4 (x^2-6x+8)/(3x^2-10x-8)', value: 1 / 7, tol: 1e-9 },
                { expr: 'lim n→∞ (2n+1)/(6n+5)', value: 1 / 3, tol: 1e-9 },
                { expr: 'lim n→∞ (n/(n+3))^(2n)', value: Math.exp(-6), tol: 1e-12 },
                // zestaw listopad 2026: iloczyn potęg o wykładnikach różnych o stałą (6g, 6h, 6k) i √a − 2√b + √c (5b)
                { expr: 'lim n→∞ ((3n+2)^n(5n+1)^n)/((5n+6)^n(3n+8)^n)', value: Math.exp(-3), tol: 1e-12 },
                { expr: 'lim n→∞ (((8n+7)/(2n-3))^(n+1)((2n+5)/(8n-1))^n)', value: 4 * Math.exp(5), tol: 1e-9 },
                { expr: 'lim n→∞ ((n+3)^(n+1)(n+4)^(n-1))/((n^2-3n+8)^n)', value: Math.exp(10), tol: 1e-6 },
                { expr: 'lim n→∞ (sqrt(4n^4+5n^3)-2sqrt(4n^4+3n^3)+sqrt(4n^4+n^3))', value: -1 / 8, tol: 1e-12 },
                { expr: 'granica sin(3x)/x przy x → 0', value: 3, tol: 1e-9 },
                { expr: 'uprość √8', value: 2 * Math.SQRT2, tol: 1e-9 },
                // podręcznik: przykłady „Spróbuj” z liczbą w wyniku (js/step-formulas.js)
                { expr: 'kroki 20% z 150', value: 30 },
                { expr: 'kroki 150 + 20%', value: 180 },
                { expr: 'nwd(12, 18)', value: 6 },
                // klawiatura „Wzory” (etap 2a): polskie nazwy funkcji, |x|, n!, log o podstawie, sin²x, mod
                { expr: 'tg(pi/4)', value: 1, tol: 1e-9 },
                { expr: 'ctg(pi/4)', value: 1, tol: 1e-9 },
                { expr: 'arctg(1)', value: 45, tol: 1e-9 },     // domyślnie stopnie (decyzja 2026-11-24)
                { expr: 'arcsin(1)', value: 90, tol: 1e-9 },
                { expr: 'sin(30)', value: 0.5, tol: 1e-12 },        // gołe liczby = stopnie, jak w szkole
                { expr: 'sin^2(30)', value: 0.25, tol: 1e-12 },
                { expr: 'sin(1 rad)', value: Math.sin(1), tol: 1e-12 }, // jawne radiany
                { expr: 'sin(pi/6)', value: 0.5, tol: 1e-12 },      // z π = radiany
                { expr: '|-3|', value: 3 },
                { expr: '|2-5|*2', value: 6 },
                { expr: '5!', value: 120 },
                { expr: '0!', value: 1 },
                { expr: '3!+1', value: 7 },
                { expr: 'log_2(8)', value: 3, tol: 1e-12 },
                { expr: 'log_3(81)', value: 4, tol: 1e-12 },
                { expr: 'cos²(0)', value: 1, tol: 1e-12 },
                { expr: 'sin^2(pi/2)+cos^2(pi/2)', value: 1, tol: 1e-12 },
                { expr: '10 mod 3', value: 1 },
                { expr: '-7 mod 3', value: 2 },                          // reszta matematyczna (≥ 0), jak na lekcji
                // parser dalej wygrywa ze zwykłymi działaniami
                { expr: '2+2', value: 4 },
            ];
            var results = cases.map(function(test) {
                try {
                    var res = evalCalcExpression(test.expr);
                    var pass = true;
                    if (test.value != null) pass = pass && Math.abs(res.value - test.value) <= (test.tol || 1e-9);
                    if (test.hasOwnProperty('unit')) pass = pass && res.unit === test.unit;
                    return { expr: test.expr, pass: pass, got: res.value, unit: res.unit };
                } catch (err) {
                    return { expr: test.expr, pass: false, error: err.message };
                }
            });
            // Dni tygodnia (kotwice) — wynik zależy od „dziś", więc sprawdzamy POPRAWNY DZIEŃ
            // (tekst zawiera właściwą nazwę), nie konkretną datę. Deterministyczne mimo dnia uruchomienia.
            function wdText(expr) { try { var r = evalCalcExpression(expr); return r && r.text || ''; } catch (e) { return 'ERR'; } }
            // granice jednostronne i bez granicy — wynik tekstem (+∞, „granica nie istnieje”); w testach Node
            // to pilnuje też, że silnik liczy na prawdziwym Decimal, nie na atrapie window (bramka „nigdy błędnego wyniku”)
            results.push({ expr: 'lim x→0+ 1/x → +∞', pass: wdText('lim x→0+ 1/x') === '+∞', got: wdText('lim x→0+ 1/x') });
            results.push({ expr: 'lim x→0 1/x → granica nie istnieje', pass: wdText('lim x→0 1/x') === 'granica nie istnieje', got: wdText('lim x→0 1/x') });
            results.push({ expr: 'najbliższy poniedziałek → poniedziałek', pass: /poniedzia[łl]ek/.test(wdText('najbliższy poniedziałek')), got: wdText('najbliższy poniedziałek') });
            results.push({ expr: 'następna środa → środa', pass: /środa/.test(wdText('następna środa')), got: wdText('następna środa') });
            results.push({ expr: 'poprzedni piątek → piątek', pass: /pi[ąa]tek/.test(wdText('poprzedni piątek')), got: wdText('poprzedni piątek') });
            results.push({ expr: 'który dzień tygodnia 25.12.2026 → piątek', pass: /25\.12\.2026.*pi[ąa]tek/.test(wdText('który dzień tygodnia 25.12.2026')), got: wdText('który dzień tygodnia 25.12.2026') });
            // Strefy czasowe — offset Londyn↔Tokio zależy od DST (8h lato / 9h zima), więc nie
            // sprawdzamy konkretnej godziny; sprawdzamy format HH:MM + etykietę strefy docelowej.
            results.push({ expr: '17:00 w Londynie na Tokio → HH:MM (Tokio)', pass: /^\d{2}:\d{2} \(Tokio(, jutro|, wczoraj)?\)$/.test(wdText('17:00 w Londynie na Tokio')), got: wdText('17:00 w Londynie na Tokio') });
            results.push({ expr: 'która godzina w Tokio → HH:MM (Tokio)', pass: /^\d{2}:\d{2} \(Tokio(, jutro|, wczoraj)?\)$/.test(wdText('która godzina w Tokio')), got: wdText('która godzina w Tokio') });
            // Domyślne jednostki wyświetlania (ustawienia) — gołe sumy zwijają się do preferowanej;
            // jawne „X na Y" wygrywa. Zapis/odtworzenie stanu, by nie wpłynąć na inne testy.
            var savedDU = STATE.settings.defaultUnits;
            STATE.settings.defaultUnits = { speed: 'km/h', length: 'm', mass: 'kg', volume: 'l', time: 'h' };
            var duCases = [
                { expr: '36 km/h', value: 36, unit: 'km/h' },          // baza m/s → preferowana km/h (był 10 m/s)
                { expr: '2 m/s + 5 km/h', value: 12.2, unit: 'km/h', tol: 1e-6 }, // (2*3,6)+5
                { expr: '10 m/s na km/h', value: 36, unit: 'km/h' },   // jawne „na" wygrywa (i tak km/h)
                { expr: '100 km/h na m/s', value: 27.777778, unit: 'm/s', tol: 1e-5 }, // jawne „na" → m/s mimo domyślnej km/h
                { expr: '5 m + 200 cm', value: 7, unit: 'm' },         // 7000 mm → 7 m (baza była mm)
                { expr: '2 kg + 300 g', value: 2.3, unit: 'kg' },      // 2300 g → 2,3 kg
                { expr: '500 ml + 1 l', value: 1.5, unit: 'l' },       // 1500 ml → 1,5 l
                { expr: '5h', value: 5, unit: 'h' },                   // czas: goła suma w domyślnej (h) zamiast „18000 s"
                { expr: '90 min', value: 1.5, unit: 'h' },             // 5400 s → 1,5 h
                { expr: '300 s na min', value: 5, unit: 'min' },       // jawne „na" wygrywa
            ];
            duCases.forEach(function(t) {
                var r = evalCalcExpression(t.expr);
                var pass = r.unit === t.unit && Math.abs(r.value - t.value) <= (t.tol || 1e-9);
                results.push({ expr: t.expr + ' (domyślna jednostka)', pass: pass, got: r.value + ' ' + r.unit });
            });
            // Pusta domyślna = jednostka robocza (pierwsza wpisana), nie baza kategorii.
            STATE.settings.defaultUnits = { speed: '', length: '', mass: '', volume: '', time: '', area: '', data: '', angle: '' };
            var rAuto = evalCalcExpression('36 km/h');
            results.push({ expr: '36 km/h @auto (robocza)', pass: rAuto.unit === 'km/h' && Math.abs(rAuto.value - 36) < 1e-9, got: rAuto.value + ' ' + rAuto.unit });
            var rFtIn = evalCalcExpression("5' + 6\"");
            results.push({ expr: "5' + 6\" @robocza (ft)", pass: rFtIn.unit === 'ft' && Math.abs(rFtIn.value - 5.5) < 1e-9, got: rFtIn.value + ' ' + rFtIn.unit });
            var rTimeAuto = evalCalcExpression('5h');
            results.push({ expr: '5h @time:robocza (h)', pass: rTimeAuto.unit === 'h' && rTimeAuto.value === 5, got: rTimeAuto.value + ' ' + rTimeAuto.unit });
            // Niepasująca jednostka w ustawieniu (np. speed='kg') → ignorowana, jednostka robocza.
            STATE.settings.defaultUnits = { speed: 'kg', length: '', mass: '', volume: '' };
            var rBad = evalCalcExpression('36 km/h');
            results.push({ expr: "36 km/h @speed='kg' (ignoruje)", pass: rBad.unit === 'km/h' && Math.abs(rBad.value - 36) < 1e-9, got: rBad.value + ' ' + rBad.unit });
            STATE.settings.defaultUnits = savedDU;
            // T2-10 — profil budowy: jawne m (nie auto-km); 108m+900m = 1008 m
            (function() {
                var savedProf = STATE.settings.unitProfile;
                var savedDU3 = STATE.settings.defaultUnits;
                applyUnitProfile('build', { silent: true });
                var rBuild = evalCalcExpression('108m+900m');
                results.push({ expr: 'T2-10 build 108m+900m', pass: rBuild.unit === 'm' && Math.abs(rBuild.value - 1008) < 1e-9, got: rBuild.value + ' ' + rBuild.unit });
                var rBuildKm = evalCalcExpression('1000m');
                results.push({ expr: 'T2-10 build 1000m stays m', pass: rBuildKm.unit === 'm' && Math.abs(rBuildKm.value - 1000) < 1e-9, got: rBuildKm.value + ' ' + rBuildKm.unit });
                applyUnitProfile('it', { silent: true });
                var rIt = evalCalcExpression('2GB+512MB');
                results.push({ expr: 'T2-10 it 2GB+512MB', pass: rIt.unit === 'GB' && Math.abs(rIt.value - 2.512) < 1e-6, got: rIt.value + ' ' + rIt.unit });
                STATE.settings.unitProfile = savedProf;
                STATE.settings.defaultUnits = savedDU3;
            })();
            // T2-7 — konwersja PPI (px przy zadanym DPI)
            [
                { expr: '2 in na px przy 96 ppi', value: 192, unit: 'px' },
                { expr: '10 cal na px @ 72 ppi', value: 720, unit: 'px' },
                { expr: '2.54 cm na px przy 96 ppi', value: 96, unit: 'px', tol: 1e-6 }
            ].forEach(function(t) {
                var r = evalCalcExpression(t.expr);
                var pass = r.unit === t.unit && Math.abs(r.value - t.value) <= (t.tol || 1e-9);
                results.push({ expr: 'T2-7 ' + t.expr, pass: pass, got: r.value + ' ' + r.unit });
            });
            // Faza D — podpowiedzi i symbole walut
            var Hsm = window.MATM0_HINT;
            var hDzis = Hsm && Hsm.getLiveHints('dziś') || [];
            results.push({ expr: 'T4-17 dziś hint', pass: hDzis.some(function (c) { return String(c.label || c).indexOf('90 dni') >= 0; }), got: hDzis.length ? (hDzis[0].label || hDzis[0]) : 'brak' });
            results.push({ expr: 'T4-19 fuzzy tokjo', pass: Hsm && Hsm.fuzzySuggest('czas w tokjo') === 'czas w Tokio', got: Hsm && Hsm.fuzzySuggest('czas w tokjo') });
            var stdAc = acFilterStdSuggestions('czas');
            results.push({ expr: 'T4-16 ac czas', pass: stdAc.length > 0 && stdAc.some(function (s) { return /czas/i.test(s.syntax); }), got: stdAc.length });
            (function () {
                var savedFxD = STATE.fx.rates, savedFxTs = STATE.fx.ts, savedCompact = STATE.settings.currencyCompactSymbols;
                var savedDefD = STATE.settings.defaultCurrency;
                STATE.fx.rates = { PLN: 1, USD: 3.95, EUR: 4.3 };
                STATE.fx.ts = Date.now();
                STATE.settings.defaultCurrency = 'USD';
                STATE.settings.currencyCompactSymbols = true;
                var rSym = evalCalcExpression('20 usd + 10 usd');
                results.push({ expr: 'T4-20 30 usd $', pass: rSym.unit === '$' && Math.abs(rSym.value - 30) < 1e-9, got: rSym.value + ' ' + rSym.unit });
                STATE.settings.currencyCompactSymbols = false;
                var rIso = evalCalcExpression('20 usd + 10 usd');
                results.push({ expr: 'T4-20 30 usd ISO', pass: rIso.unit === 'USD', got: rIso.unit });
                STATE.fx.rates = savedFxD; STATE.fx.ts = savedFxTs;
                STATE.settings.currencyCompactSymbols = savedCompact;
                STATE.settings.defaultCurrency = savedDefD;
            })();
            // REGRESJE jednostek (2026-06-27):
            //  1) Autodobór NIE awansuje do większej jednostki, gdy psuje to czytelność:
            //     „108 m + 900 m" = 1008 m (NIE mylące „1,008 km" wyglądające jak 1008 km).
            //  2) Sumy jednostek o dużym rozstępie skali nie wstrzykują notacji 1e-… do
            //     wyrażenia (parser brał „e" za stałą Eulera): „1 ha + 1 mm²" = 10000,000001 m².
            (function() {
                var savedDU2 = STATE.settings.defaultUnits;
                STATE.settings.defaultUnits = { length: '__auto__', mass: '__auto__', volume: '__auto__', area: '', data: '', time: '', speed: '' };
                var autoCases = [
                    { expr: '108m+900m', value: 1008, unit: 'm' },
                    { expr: '999m+10m', value: 1009, unit: 'm' },
                    { expr: '1000m', value: 1, unit: 'km' },
                    { expr: '500m+600m', value: 1.1, unit: 'km' },
                    { expr: '5km+300m', value: 5.3, unit: 'km' },
                    { expr: '1008g', value: 1008, unit: 'g' },
                ];
                autoCases.forEach(function(t) {
                    var r = evalCalcExpression(t.expr);
                    results.push({ expr: t.expr + ' (autodobór czytelny)', pass: r.unit === t.unit && Math.abs(r.value - t.value) <= 1e-9, got: r.value + ' ' + r.unit });
                });
                STATE.settings.defaultUnits = { length: '', mass: '', volume: '', area: '', data: '', time: '', speed: '' };
                var sciCases = [
                    { expr: '1ha+1mm2', value: 1.0000000001, unit: 'ha' },
                    { expr: '1km+1mm', value: 1.000001, unit: 'km' },
                    { expr: '1t+1mg', value: 1.000000001, unit: 't' },
                    { expr: '1GB+1B', value: 1.00000000093132, unit: 'GB' },
                    { expr: '1000km+1mm', value: 1000.000001, unit: 'km' },
                ];
                sciCases.forEach(function(t) {
                    var r = evalCalcExpression(t.expr);
                    var pass = Math.abs(r.value - t.value) <= Math.max(1e-6, Math.abs(t.value) * 1e-9);
                    if (t.unit) pass = pass && r.unit === t.unit;
                    results.push({ expr: t.expr + ' (bez 1e-… → Euler)', pass: pass, got: r.value + ' ' + r.unit });
                });
                STATE.settings.defaultUnits = savedDU2;
            })();
            // „ans"/„wynik" — z zapisem i odtworzeniem stanu, by nie zaśmiecić STATE.calc.ans
            var savedAns = STATE.calc.ans;
            STATE.calc.ans = null;
            results.push({ expr: 'ans*2 (bez wyniku)', pass: evalCalcExpression('ans*2').value === null, got: null });
            STATE.calc.ans = 15;
            results.push({ expr: 'ans*2 (ans=15)', pass: evalCalcExpression('ans*2').value === 30, got: evalCalcExpression('ans*2').value });
            results.push({ expr: 'wynik+5 (ans=15)', pass: evalCalcExpression('wynik + 5').value === 20, got: evalCalcExpression('wynik + 5').value });
            STATE.calc.ans = savedAns;
            // Czas zegarowy
            [
                { expr: '17:00 + 3h', text: '20:00' },
                { expr: '17:00 + 90 min', text: '18:30' },
                { expr: '9:30 + 1h30', text: '11:00' },
                { expr: '23:00 + 3h', text: '02:00' },        // zawijanie przez północ
                { expr: '08:15 - 45 min', text: '07:30' },
                { expr: 'od 9:30 do 17:15', text: '7 h 45 min' },
                { expr: 'od 22:00 do 6:00', text: '8 h' },     // nocna zmiana (przez północ)
                { expr: '17:00 - 9:30', text: '7 h 30 min' },  // różnica dwóch zegarów
                { expr: '10:00 + 2:30', text: '12:30' },       // trwanie w formacie H:MM
                { expr: '12:30 + 300s', text: '12:35' },       // sekundy (300 s = 5 min)
                { expr: '12:00 + 1h 120 s', text: '13:02' },   // złożone h+s (120 s = 2 min)
                { expr: '10:00 + 1:30:00', text: '11:30' }     // trwanie H:MM:SS
            ].forEach(function(t) {
                try {
                    var rc = evalCalcExpression(t.expr);
                    results.push({ expr: t.expr + ' (zegar)', pass: rc.text === t.text, got: rc.text });
                } catch (err) { results.push({ expr: t.expr + ' (zegar)', pass: false, error: err.message }); }
            });
            // Czas: „16:9" to proporcja, NIE zegar (1-cyfrowe minuty) → zegar zwraca null
            results.push({ expr: '16:9 nie jest zegarem', pass: _PARSER.evalClockExpression('16:9') === null, got: String(_PARSER.evalClockExpression('16:9')) });
            // Kanoniczny model wartości (pkt 1): kind + exact na różnych ścieżkach
            [
                { expr: '2+2', kind: 'number', exact: true },
                { expr: '5 km + 300 m', kind: 'physical', exact: true },
                { expr: '17:00 + 3h', kind: 'clock', exact: true },
                { expr: '15:00 + 30s', kind: 'clock', exact: false },   // 30 s → ułamek minuty → zaokrąglone
                { expr: 'od 9:30 do 17:15', kind: 'duration', exact: true },
                { expr: 'za 3 dni', kind: 'date', exact: true },
                { expr: '1/3', kind: 'number', exact: false },          // długi ułamek ucięty na wyświetlaniu
                { expr: '10/4', kind: 'number', exact: true },          // 2,5 — krótki, dokładny
                { expr: '0,1 + 0,2', kind: 'number', exact: true }      // szum float wyczyszczony → NIE ≈
            ].forEach(function(t) {
                try {
                    var rv = evalCalcExpression(t.expr);
                    var ok = rv.kind === t.kind && rv.exact === t.exact && rv.hasOwnProperty('value') && rv.hasOwnProperty('unit');
                    results.push({ expr: t.expr + ' (kind/exact)', pass: ok, got: rv.kind + '/' + rv.exact });
                } catch (err) { results.push({ expr: t.expr + ' (kind/exact)', pass: false, error: err.message }); }
            });
            // ≈ niesie dokładniejszą wartość (exactText) tam, gdzie zaokrąglamy
            results.push({ expr: '15:30 + 40s → exactText 15:30:40', pass: evalCalcExpression('15:30 + 40s').exactText === '15:30:40', got: evalCalcExpression('15:30 + 40s').exactText });
            results.push({ expr: '1/3 → exactText ustawiony', pass: !!evalCalcExpression('1/3').exactText, got: evalCalcExpression('1/3').exactText });
            results.push({ expr: '10/4 → brak exactText (dokładny)', pass: evalCalcExpression('10/4').exactText === null, got: String(evalCalcExpression('10/4').exactText) });
            // Stałe-OPERACJE (niedokończone równania) — podstawianie DOSŁOWNE bez nawiasów.
            // Wstrzykujemy zestaw stałych, sprawdzamy użycie, przywracamy oryginalne.
            var savedConsts = STATE.constants;
            STATE.constants = [
                { name: 'marża',    value: '×5+2',  unit: '' },   // operacja: ×5+2
                { name: 'narzut',   value: '*1,23', unit: '' },   // operacja z przecinkiem
                { name: 'bonus',    value: '+10',   unit: '' },   // operacja: +10
                { name: 'ćwiartka', value: '/4',    unit: '' },   // operacja: /4 (polskie znaki)
                { name: 'marpct',   value: '×5+2%', unit: '' },   // operacja z procentem
                { name: 'ujemna',   value: '-5',    unit: '' },   // LICZBA -5 (nie operacja)
                { name: 'wyr15',    value: '5+5*2', unit: '' },   // wyrażenie (owijane w nawias)
            ];
            var constCases = [
                { expr: '100 marża',   value: 502 },      // 100×5+2
                { expr: '100 narzut',  value: 123 },      // 100*1,23
                { expr: '50 bonus',    value: 60 },       // 50+10
                { expr: '200 ćwiartka', value: 50 },      // 200/4
                { expr: '100 marpct',  value: 510 },      // 100×5 + 2% = 500 + 2%·500 (procent OD bazy)
                { expr: '100 ujemna',  value: 95 },       // 100 -5 — „-5" to LICZBA, podstawiana dosłownie
                { expr: '2*wyr15',     value: 30 },       // 2*(5+5*2) — wyrażenie wciąż w nawiasie
            ];
            constCases.forEach(function(t) {
                try {
                    var v = evalCalcExpression(t.expr).value;
                    results.push({ expr: t.expr + ' (stała-op)', pass: Math.abs(v - t.value) <= 1e-9, got: v });
                } catch (err) {
                    results.push({ expr: t.expr + ' (stała-op)', pass: false, error: err.message });
                }
            });
            // Stałe z JEDNOSTKĄ — jednostka doklejana do podstawienia (luka #1 ToDo pkt 5).
            // Waluty wymagają kursów → mockujemy fx na czas testów (zapis/odtworzenie).
            var savedFx0 = STATE.fx.rates, savedFxTs0 = STATE.fx.ts;
            STATE.fx.rates = { PLN: 1, EUR: 4.30, USD: 3.95 }; STATE.fx.ts = Date.now();
            STATE.constants = [
                { name: 'cena', value: '4,80', unit: 'zł' },   // liczba + waluta
                { name: 'dł',   value: '120',  unit: 'cm' },   // liczba + jednostka długości
                { name: 'sztuk', value: '5',   unit: 'szt' },  // NIEROZPOZNANA jednostka → ignorowana
            ];
            var unitCases = [
                { expr: 'cena * 12',  value: 57.6, unit: 'zł' },   // 4,80 zł × 12 = 57,6 zł
                { expr: 'cena na eur', value: Math.round(4.80 / 4.30 * 100) / 100, unit: _smokeCurUnit('EUR') }, // konwersja waluty (grosze: 2 miejsca)
                { expr: 'dł na m',    value: 1.2,  unit: 'm' },    // 120 cm = 1,2 m
                { expr: 'sztuk * 12', value: 60,   unit: null },   // „szt" ignorowane → czysta liczba
            ];
            unitCases.forEach(function(t) {
                try {
                    var r = evalCalcExpression(t.expr);
                    var pass = Math.abs(r.value - t.value) <= 1e-6 && r.unit === t.unit;
                    results.push({ expr: t.expr + ' (stała-jednostka)', pass: pass, got: r.value + ' ' + r.unit });
                } catch (err) {
                    results.push({ expr: t.expr + ' (stała-jednostka)', pass: false, error: err.message });
                }
            });
            STATE.fx.rates = savedFx0; STATE.fx.ts = savedFxTs0;

            // Własne jednostki (wariant A): token bez wartości — rejestrujemy, jedzie z liczbą,
            // sumuje się z samą sobą, BEZ konwersji; liczbowa stała może ją nieść; nie miesza
            // kategorii. Sprzątamy rejestr po teście. [[project_kalkulator_notepad_planning]]
            var savedConstCU = STATE.constants;
            STATE.constants = [
                { name: 'os.', value: '', unit: 'os.', kind: 'unit' }, // własna jednostka
                { name: 'ludzie', value: '5', unit: 'os.' },           // liczba niosąca własną jednostkę
            ];
            registerCustomUnits();
            var cuCases = [
                { expr: '3 os. + 2 os.', value: 5,  unit: 'os.' }, // sumowanie z samą sobą
                { expr: '10 os. - 4 os.', value: 6, unit: 'os.' },
                { expr: 'ludzie * 2',    value: 10, unit: 'os.' }, // stała niesie własną jednostkę
            ];
            cuCases.forEach(function(t) {
                try {
                    var rcu = evalCalcExpression(t.expr);
                    var passcu = Math.abs(rcu.value - t.value) <= 1e-6 && rcu.unit === t.unit;
                    results.push({ expr: t.expr + ' (własna jednostka)', pass: passcu, got: rcu.value + ' ' + rcu.unit });
                } catch (err) {
                    results.push({ expr: t.expr + ' (własna jednostka)', pass: false, error: err.message });
                }
            });
            try {
                var rMix = evalCalcExpression('3 os. + 2 m'); // miks z jednostką FIZYCZNĄ → brak wyniku jednostkowego
                results.push({ expr: '3 os. + 2 m (miks fizyczny → brak jednostki)', pass: rMix.unit === null, got: String(rMix.unit) });
            } catch (err) { results.push({ expr: '3 os. + 2 m (miks)', pass: false, error: err.message }); }
            // Własna jednostka (bezwymiarowa) × WALUTA: licznik nie blokuje waluty → wygrywa zł.
            var savedFxCU = STATE.fx.rates, savedFxTsCU = STATE.fx.ts;
            STATE.fx.rates = { PLN: 1, EUR: 4.30 }; STATE.fx.ts = Date.now();
            try {
                var rCur = evalCalcExpression('3 os. * 180 zł'); // = 540 zł (os. = licznik)
                results.push({ expr: '3 os. * 180 zł (licznik × waluta = 540 zł)', pass: Math.abs(rCur.value - 540) < 1e-9 && rCur.unit === 'zł', got: rCur.value + ' ' + rCur.unit });
            } catch (err) { results.push({ expr: '3 os. * 180 zł', pass: false, error: err.message }); }
            // Własna jednostka WYMIAROWA (dimensionless:false) — trzyma wymiar, blokuje miks z walutą.
            STATE.constants = [{ name: 'pkt', value: '', unit: 'pkt', kind: 'unit', dimensionless: false }];
            registerCustomUnits();
            try {
                var rDim = evalCalcExpression('3 pkt * 180 zł'); // wymiarowa + waluta → brak wyniku
                results.push({ expr: '3 pkt * 180 zł (wymiarowa + waluta → brak)', pass: rDim.value === null && rDim.unit === null, got: rDim.value + ' ' + rDim.unit });
            } catch (err) { results.push({ expr: '3 pkt * 180 zł', pass: false, error: err.message }); }
            STATE.fx.rates = savedFxCU; STATE.fx.ts = savedFxTsCU;
            STATE.constants = savedConstCU;
            registerCustomUnits(); // sprzątanie: usuń testowe jednostki z CALC_UNITS

            // Notatnik (Faza 1): per-linia, strip etykiety „Etykieta: działanie", słowo „razem"
            // = suma surowych pozycji powyżej (też w działaniu); własna jednostka „os." z Fazy 0.
            var savedConstNP = STATE.constants;
            STATE.constants = [{ name: 'os.', value: '', unit: 'os.', kind: 'unit' }];
            registerCustomUnits();
            var npLines = evalNotepadLines(['Wyjazd w góry', 'Paliwo: 100 + 194', 'Nocleg: 3 * 180', 'razem', 'na osobę: razem / 5 os.', '16:9'].join('\n'));
            var npCases = [
                { label: 'nagłówek bez wyniku', pass: npLines[0].text === '', got: '"' + npLines[0].text + '"' },
                { label: 'Paliwo (strip etykiety) = 294', pass: npLines[1].value === 294, got: npLines[1].text },
                { label: 'Nocleg = 540', pass: npLines[2].value === 540, got: npLines[2].text },
                { label: 'razem = 834 (suma surowych)', pass: npLines[3].value === 834 && npLines[3].isTotal, got: npLines[3].text },
                { label: 'na osobę = razem/5 = 166,8 os.', pass: Math.abs(npLines[4].value - 166.8) < 1e-6 && /os\./.test(npLines[4].text), got: npLines[4].text },
                { label: '16:9 NIE etykieta (brak wyniku)', pass: npLines[5].text === '', got: '"' + npLines[5].text + '"' },
                // resolved = rozpisane równanie do dymka
                { label: 'dymek razem = „294 + 540"', pass: npLines[3].resolved === '294 + 540', got: '"' + npLines[3].resolved + '"' },
                { label: 'dymek na osobę = „834 / 5 os."', pass: npLines[4].resolved === '834 / 5 os.', got: '"' + npLines[4].resolved + '"' },
                { label: 'labelPart Nocleg', pass: /Nocleg/.test(npLines[2].labelPart), got: '"' + npLines[2].labelPart + '"' },
            ];
            npCases.forEach(function(t) { results.push({ expr: 'notatnik: ' + t.label, pass: t.pass, got: t.got }); });
            STATE.constants = savedConstNP;
            registerCustomUnits();

            // Auto-jednostki w notatniku (niezdefiniowany token „liczba+słowo" = bezwymiarowy).
            var savedAUmode = STATE.settings.notepadAutoUnit;
            var savedConstAU = STATE.constants, savedFxAU = STATE.fx.rates, savedFxTsAU = STATE.fx.ts;
            STATE.constants = []; registerCustomUnits();                 // żadnych zdefiniowanych jednostek
            STATE.fx.rates = { PLN: 1, EUR: 4.30 }; STATE.fx.ts = Date.now();
            STATE.settings.notepadAutoUnit = 'safe';
            var auSafe = evalNotepadLines('3 os * 180 zł\n3 koty\nmam 3 koty i biegam');
            results.push({ expr: 'auto-jedn safe: 3 os * 180 zł = 540 zł', pass: Math.abs(auSafe[0].value - 540) < 1e-9 && /540/.test(auSafe[0].text) && /zł/.test(auSafe[0].text), got: auSafe[0].text });
            results.push({ expr: 'auto-jedn safe: 3 koty = „3 koty"', pass: auSafe[1].value === 3 && /koty/.test(auSafe[1].text), got: auSafe[1].text });
            results.push({ expr: 'auto-jedn safe: proza „mam 3 koty i biegam" → brak', pass: auSafe[2].text === '', got: '"' + auSafe[2].text + '"' });
            STATE.settings.notepadAutoUnit = 'full';
            var auFull = evalNotepadLines('mam 3 koty');
            results.push({ expr: 'auto-jedn full: „mam 3 koty" → 3 koty (zdjęte „mam")', pass: auFull[0].value === 3 && /koty/.test(auFull[0].text), got: auFull[0].text });
            STATE.settings.notepadAutoUnit = savedAUmode;
            STATE.fx.rates = savedFxAU; STATE.fx.ts = savedFxTsAU;
            STATE.constants = savedConstAU; registerCustomUnits();

            // Notatnik: miks jednostek — strict (jak kalkulator) vs first (pierwsza jednostka wygrywa)
            var savedMix = STATE.settings.notepadUnitMix;
            var savedFxMix = STATE.fx.rates, savedFxTsMix = STATE.fx.ts;
            STATE.fx.rates = { PLN: 1, EUR: 4.30 }; STATE.fx.ts = Date.now();
            STATE.settings.notepadUnitMix = 'strict';
            var mixStrict = evalNotepadLines('10 pln × 5 km');
            results.push({ expr: 'unit-mix strict: 10 pln × 5 km → brak', pass: mixStrict[0].text === '', got: '"' + mixStrict[0].text + '"' });
            results.push({ expr: 'unit-mix calc strict bez zmian', pass: evalCalcExpression('10 pln × 5 km').value === null, got: evalCalcExpression('10 pln × 5 km').value });
            STATE.settings.notepadUnitMix = 'first';
            var mixFirst = evalNotepadLines('10 pln × 5 km');
            results.push({ expr: 'unit-mix first: 10 pln × 5 km = 50', pass: mixFirst[0].value === 50 && /zł|pln/i.test(mixFirst[0].text), got: mixFirst[0].text });
            var mixFirstKm = evalNotepadLines('5 km × 10 pln');
            results.push({ expr: 'unit-mix first: 5 km × 10 pln = 50 km', pass: mixFirstKm[0].value === 50 && /km/i.test(mixFirstKm[0].text), got: mixFirstKm[0].text });
            STATE.settings.notepadUnitMix = savedMix;
            STATE.fx.rates = savedFxMix; STATE.fx.ts = savedFxTsMix;

            // Notatnik: jednostka przy razem — inherit / ręczna razem(zł)
            var savedSumU = STATE.settings.notepadSumUnit;
            STATE.settings.notepadUnitMix = 'first';
            STATE.settings.notepadSumUnit = 'off';
            var sumOff = evalNotepadLines('Nocleg: 110pln×10os\npaliwo: 5,60pln×100km\nrazem');
            results.push({ expr: 'sum-unit off: razem bez zł', pass: sumOff[2].value === 1660 && !/zł|pln/i.test(sumOff[2].text), got: sumOff[2].text });
            STATE.settings.notepadSumUnit = 'inherit';
            var sumInh = evalNotepadLines('Nocleg: 110pln×10os\npaliwo: 5,60pln×100km\nrazem');
            results.push({ expr: 'sum-unit inherit: razem = 1660 zł', pass: sumInh[2].value === 1660 && /zł/i.test(sumInh[2].text), got: sumInh[2].text });
            var sumMan = evalNotepadLines('A: 100 zł\nB: 50 zł\nrazem(usd)');
            results.push({ expr: 'sum-unit manual razem(usd)', pass: sumMan[2].value === 150 && _smokeCurInText(sumMan[2].text, 'USD'), got: sumMan[2].text });
            var sumMix = evalNotepadLines('A: 100 zł\nB: 50\nrazem');
            results.push({ expr: 'sum-unit inherit mixed units → brak zł', pass: sumMix[2].value === 150 && !/zł/i.test(sumMix[2].text), got: sumMix[2].text });
            var sumVar = evalNotepadLines('A: 100 zł\nB: 50 zł\nrazem\ntest: @razem × 2');
            results.push({ expr: 'sum-unit @razem×2 z dziedziczonym zł', pass: sumVar[3].value === 300 && /zł/i.test(sumVar[3].text), got: sumVar[3].text });
            var savedFxUsd = STATE.fx.rates, savedFxTsUsd = STATE.fx.ts;
            STATE.fx.rates = { PLN: 1, USD: 4.0 }; STATE.fx.ts = Date.now();
            var usdLines = evalNotepadLines('A: 100 usd\nrazem(usd)\nT: @razem × 2\nC: @razem na zł');
            STATE.fx.rates = savedFxUsd; STATE.fx.ts = savedFxTsUsd;
            results.push({ expr: 'sum-unit @razem×2 z ręcznym USD', pass: usdLines[2].value === 200 && _smokeCurInText(usdLines[2].text, 'USD'), got: usdLines[2].text });
            results.push({ expr: 'sum-unit @razem na zł (jawna konwersja)', pass: usdLines[3].value === 400 && /zł/i.test(usdLines[3].text), got: usdLines[3].text });
            STATE.settings.notepadSumUnit = savedSumU;

            // Etykiety-zmienne: odwołanie przez @nazwa (bez @ = brak podstawienia).
            var vlines = evalNotepadLines(['Paliwo: 100 + 194', 'Podwojone: @paliwo * 2', 'Budżet: 5000', 'Zostało: @budżet - @paliwo', 'Przed: @y + 1', 'Y: 10'].join('\n'));
            results.push({ expr: 'zmienne: paliwo=294', pass: vlines[0].value === 294, got: vlines[0].text });
            results.push({ expr: 'zmienne: @paliwo*2=588', pass: vlines[1].value === 588, got: vlines[1].text });
            results.push({ expr: 'zmienne: dymek „294 * 2"', pass: vlines[1].resolved === '294 * 2', got: '"' + vlines[1].resolved + '"' });
            results.push({ expr: 'zmienne: @budżet-@paliwo=4706', pass: vlines[3].value === 4706, got: vlines[3].text });
            results.push({ expr: 'zmienne: odwołanie w przód (@y przed def) → brak', pass: vlines[4].text === '', got: '"' + vlines[4].text + '"' });
            // Smart notatki (v1.04.24): nazwa bez „@” podstawia się, gdy CAŁA linia jest działaniem…
            var bareV = evalNotepadLines('Paliwo: 100\nX: paliwo * 2')[1];
            results.push({ expr: 'zmienne: bare paliwo*2 = 200 (smart)', pass: bareV.value === 200 && bareV.smart === 'zmienne', got: bareV.text + ' ' + bareV.smart });
            // ── Smart notatki (v1.04.24): zwykłe zdania, ostrzeżenie przy „razem”, jednostka w „razem / n” ──
            (function() {
                var savedSU = STATE.settings.notepadSumUnit, savedMix2 = STATE.settings.notepadUnitMix, savedAuto = STATE.settings.notepadAutoUnit;
                STATE.settings.notepadSumUnit = 'inherit'; STATE.settings.notepadUnitMix = 'strict'; STATE.settings.notepadAutoUnit = 'safe';
                var trip = evalNotepadLines([
                    'Wyjazd do Zakopanego',                       // 0 nagłówek
                    'Nocleg: 3 * 180 zł',                         // 1 540 zł
                    'Paliwo: 420 km * 7 l/100 km * 6,50 zł',      // 2 191,10 zł (paliwo bez „/l”)
                    'Jedzenie 4 osoby po 60 zł przez 3 dni',      // 3 720 zł (iloczyn)
                    'Bilety: 4 * 45 zł',                          // 4 180 zł
                    'razem',                                      // 5 1631,10 zł
                    'Na osobę: razem / 4',                        // 6 407,775 zł (jednostka z „razem”)
                    'Zaliczka od Ani 200 zł',                     // 7 200 zł (kwota w zdaniu)
                    'Drugi nocleg: nocleg * 2',                   // 8 1080 zł (zmienna bez @)
                    'spotkanie o 15 z Anią',                      // 9 brak — bez jednostki nie zgadujemy
                    'mam 3 koty',                                 // 10 brak
                    '3 paczki po 2 kg',                           // 11 6 kg
                    'Kawa 12,50 zł'                               // 12 12,50 zł
                ].join('\n'));
                function chk(i, val, unitRe, smart, label) {
                    var r = trip[i] || {};
                    var ok = val === null ? !r.text : (r.value != null && Math.abs(r.value - val) < 1e-6 && (!unitRe || unitRe.test(r.text)));
                    if (ok && smart !== undefined) ok = (r.smart || null) === smart;
                    results.push({ expr: 'smart notatka: ' + label, pass: ok, got: r.text + ' [' + (r.smart || '-') + ']' });
                }
                chk(0, null, null, undefined, 'nagłówek bez wyniku');
                chk(2, 191.1, /zł/, null, 'paliwo 420 km × 7 l/100 × 6,50 zł = 191,10 zł');
                chk(3, 720, /zł/, 'iloczyn', '4 osoby po 60 zł przez 3 dni = 720 zł');
                chk(5, 1631.1, /zł/, undefined, 'razem z jednostką = 1 631,10 zł');
                chk(6, 407.78, /zł/, undefined, 'razem / 4 niesie zł (grosze)');
                chk(7, 200, /zł/, 'kwota', 'Zaliczka od Ani 200 zł = 200 zł');
                chk(8, 1080, /zł/, 'zmienne', 'nocleg * 2 bez @ = 1080 zł');
                chk(9, null, null, undefined, 'spotkanie o 15 → brak (nie zgaduje)');
                chk(10, null, null, undefined, 'mam 3 koty → brak (bez jednostki)');
                chk(11, 6, /kg/, 'iloczyn', '3 paczki po 2 kg = 6 kg');
                chk(12, 12.5, /zł/, 'kwota', 'Kawa 12,50 zł');
                results.push({ expr: 'smart notatka: bareVars = [nocleg]', pass: JSON.stringify(trip[8].bareVars) === '["nocleg"]', got: JSON.stringify(trip[8].bareVars) });
                results.push({ expr: 'smart notatka: dymek „Zrozumiałem jako: 4 × 60 zł × 3”', pass: /Zrozumiałem jako: 4 × 60 zł × 3/.test(trip[3].resolved), got: trip[3].resolved });
                results.push({ expr: 'smart notatka: dymek z polskim przecinkiem', pass: /12,50 zł/.test(trip[12].resolved), got: trip[12].resolved });
                // etykieta bez dwukropka przed działaniem („Termy 2 * 95 zł”) — v1.04.50
                var lead = evalNotepadLines([
                    'Termy 2 * 95 zł',                 // 0 190 zł
                    'Taxi 35 zł + 20 zł',              // 1 55 zł
                    'Kolejka linowa 4 * 89 zł',        // 2 356 zł (etykieta z dwóch słów)
                    'termy / 2',                       // 3 95 zł (zmienna z etykiety bez dwukropka)
                    'spotkanie o 15 z Anią',           // 4 brak — bez operatora nie zgadujemy
                    'Zwrot za bilet 2 * 20 zł',        // 5 40 zł, odejmowane od sumy
                    'razem'                            // 6 190 + 55 + 356 + 95 − 40
                ].join('\n'));
                function chkL(i, val, unitRe, smart, label) {
                    var r = lead[i] || {};
                    var ok = val === null ? !r.text : (r.value != null && Math.abs(r.value - val) < 1e-6 && (!unitRe || unitRe.test(r.text)));
                    if (ok && smart !== undefined) ok = (r.smart || null) === smart;
                    results.push({ expr: 'smart notatka: ' + label, pass: ok, got: r.text + ' [' + (r.smart || '-') + ']' });
                }
                chkL(0, 190, /zł/, 'etykieta', 'Termy 2 * 95 zł = 190 zł');
                chkL(1, 55, /zł/, 'etykieta', 'Taxi 35 zł + 20 zł = 55 zł');
                chkL(2, 356, /zł/, 'etykieta', 'Kolejka linowa 4 * 89 zł = 356 zł');
                chkL(3, 95, /zł/, 'zmienne', 'termy / 2 = 95 zł (zmienna z etykiety)');
                chkL(4, null, null, undefined, 'spotkanie o 15 z Anią → brak');
                chkL(5, 40, /zł/, 'etykieta', 'Zwrot za bilet 2 * 20 zł = 40 zł');
                chkL(6, 656, /zł/, undefined, 'razem z etykietami i zwrotem = 656 zł');
                results.push({ expr: 'smart notatka: zwrot z etykietą bez dwukropka odejmuje się', pass: lead[5].negated === true, got: String(lead[5].negated) });
                results.push({ expr: 'smart notatka: dymek „Zrozumiałem jako: 2 × 95 zł”', pass: /Zrozumiałem jako: 2 × 95 zł/.test(lead[0].resolved), got: lead[0].resolved });
                var leadVars = _npEngine().listVars('Termy 2 * 95 zł\nNocleg: 3 noce po 180 zł');
                results.push({ expr: 'panel Zmienne: termy i nocleg ze zdań', pass: leadVars.locals.termy === 190 && leadVars.locals.nocleg === 540, got: JSON.stringify(leadVars.locals) });
                // B3 + pasek „Łącznie” (v1.04.50–53): sumy sekcji i całej notatki
                var secInfos = evalNotepadLines(['# Nocleg', 'Hotel: 2 * 300 zł', 'Zaliczka 100 zł', '', '## Atrakcje', 'Termy 2 * 95 zł', 'Parking 3 * nieznana', '---', 'Kawa 12 zł'].join('\n'));
                var secT = _npEngine().sectionTotals(secInfos);
                results.push({ expr: 'sekcje-bloki: „Nocleg” = 500 zł (zaliczka na minus), zasięg do linii 3', pass: secT[0] && Math.abs(secT[0].value - 500) < 1e-9 && /zł/.test(secT[0].text) && secT[0].last === 2, got: JSON.stringify(secT[0]) });
                results.push({ expr: 'sekcje-bloki: „Atrakcje” = 190 zł, pominięta linia 7, koniec na „---”', pass: secT[4] && secT[4].value === 190 && JSON.stringify(secT[4].skipped) === '[7]' && secT[4].last === 6, got: JSON.stringify(secT[4]) });
                var sumAll = _npEngine().summarize(secInfos);
                results.push({ expr: 'Łącznie: 702 zł z 4 pozycji', pass: sumAll && Math.abs(sumAll.value - 702) < 1e-9 && sumAll.count === 4 && /zł/.test(sumAll.text), got: JSON.stringify(sumAll && { v: sumAll.value, c: sumAll.count, t: sumAll.text }) });
                results.push({ expr: 'Łącznie: miks zł + kg → brak paska', pass: _npEngine().summarize(evalNotepadLines('A: 10 zł\nB: 2 kg')) === null, got: 'ok' });
                // dotychczasowe linie liczą się jak wcześniej (smart = tylko fallback)
                results.push({ expr: 'smart notatka: zwykłe działanie bez znacznika smart', pass: trip[1].value === 540 && !trip[1].smart, got: trip[1].text + ' ' + trip[1].smart });
                // „razem” pomija linie bez wyniku → lista numerów (ostrzeżenie „!” w UI)
                var part = evalNotepadLines('Nocleg: 3 * 180 zł\nParking: 3 * nieznanacena\nBilety: 4 * 45 zł\nrazem');
                results.push({ expr: 'razem: pominięta linia 2 → sumSkipped [2]', pass: part[3].value === 720 && JSON.stringify(part[3].sumSkipped) === '[2]', got: part[3].text + ' ' + JSON.stringify(part[3].sumSkipped) });
                var full = evalNotepadLines('A: 100 zł\nTekst bez liczb\nB: 50 zł\nrazem');
                results.push({ expr: 'razem: tekst bez liczb nie jest „pominięty”', pass: full[3].value === 150 && !full[3].sumSkipped, got: JSON.stringify(full[3].sumSkipped) });
                var sect = evalNotepadLines('X: 3 * nieznanacena\n---\nA: 10 zł\nrazem');
                results.push({ expr: 'razem: sekcja --- zeruje pominięte', pass: !sect[3].sumSkipped && sect[3].value === 10, got: JSON.stringify(sect[3].sumSkipped) });
                // waluta bez kursów → pendingFx (app.js pobiera kursy i przelicza)
                var savedR = STATE.fx.rates, savedT = STATE.fx.ts;
                STATE.fx.rates = null; STATE.fx.ts = null;
                var pend = evalNotepadLines('100 eur na zł');
                results.push({ expr: 'notatka: waluta bez kursów → pendingFx', pass: pend[0].pendingFx === true && !pend[0].text, got: JSON.stringify(pend[0].pendingFx) });
                STATE.fx.rates = savedR; STATE.fx.ts = savedT;
                // ── Faza 2: sekcje (nagłówki), suma całej notatki, pozycje na minus ──
                var sec = evalNotepadLines([
                    'Wyjazd do Zakopanego',                    // 0 zwykły tekst — NIE dzieli sum
                    '# Transport',                             // 1 nagłówek → sekcja
                    'Paliwo: 420 km * 7 l/100 km * 6,50 zł',   // 2 191,10
                    'Bilety: 4 * 45 zł',                       // 3 180
                    'razem',                                   // 4 371,10 (tylko Transport)
                    'Noclegi:',                                // 5 etykieta bez wartości → sekcja
                    'Nocleg: 3 * 180 zł',                      // 6 540
                    'Zaliczka od Ani 200 zł',                  // 7 −200 w sumie (wartość linii 200)
                    'razem',                                   // 8 340
                    'kupić prezent dla Ani',                   // 9 tekst
                    'suma wszystkiego',                        // 10 711,10
                    'Na osobę: łącznie / 4',                   // 11 177,78 zł
                    'Zwrot: +30 zł',                           // 12 jawny „+” → dodatnie
                    'ogółem'                                   // 13 741,10
                ].join('\n'));
                function chk2(i, val, label, extra) {
                    var r = sec[i] || {};
                    var ok = r.value != null && Math.abs(r.value - val) < 0.006 && (!extra || extra(r));
                    results.push({ expr: 'sekcje: ' + label, pass: ok, got: r.text + ' ' + JSON.stringify({ neg: r.negated, grand: r.isGrand, head: r.isHeading }) });
                }
                results.push({ expr: 'sekcje: „# Transport” = nagłówek', pass: sec[1].isHeading === true && sec[1].sectionName === 'Transport', got: JSON.stringify(sec[1].sectionName) });
                results.push({ expr: 'sekcje: „Noclegi:” = nagłówek', pass: sec[5].isHeading === true && sec[5].sectionName === 'Noclegi', got: JSON.stringify(sec[5].sectionName) });
                results.push({ expr: 'sekcje: zwykły tekst NIE jest nagłówkiem', pass: !sec[0].isHeading && !sec[9].isHeading, got: sec[0].isHeading + ' ' + sec[9].isHeading });
                chk2(4, 371.1, 'razem Transport = 371,10 zł', function(r) { return /zł/.test(r.text); });
                chk2(7, 200, 'zaliczka: wartość linii 200, odejmowana', function(r) { return r.negated === true; });
                chk2(8, 340, 'razem Noclegi = 540 − 200 = 340 zł');
                chk2(10, 711.1, 'suma wszystkiego = 711,10 zł', function(r) { return r.isGrand === true && /zł/.test(r.text); });
                chk2(11, 177.78, 'łącznie / 4 = 177,78 zł (niesie zł)', function(r) { return /zł/.test(r.text); });
                chk2(12, 30, 'jawny „+30 zł” przy „Zwrot” NIE odejmuje', function(r) { return !r.negated; });
                chk2(13, 741.1, 'ogółem = 741,10 zł');
                var neg2 = evalNotepadLines('A: 100 zł\nRabat: 20 zł\nZwrot za bilety: 15 zł\nBon 10 zł\nrazem');
                results.push({ expr: 'minus: rabat/zwrot/bon odejmowane → 55 zł', pass: neg2[4].value === 55, got: neg2[4].text });
                var dash = evalNotepadLines('A: 10\n---\nB: 5\nrazem\nłącznie');
                results.push({ expr: 'sekcje: --- zeruje razem, nie łącznie', pass: dash[3].value === 5 && dash[4].value === 15, got: dash[3].text + ' / ' + dash[4].text });
                var grandSkip = evalNotepadLines('A: 10\nB: 3 * nieznanacena\n# Druga\nC: 5\nłącznie');
                results.push({ expr: 'łącznie: pominięta linia z innej sekcji → „!”', pass: grandSkip[4].value === 15 && JSON.stringify(grandSkip[4].sumSkipped) === '[2]', got: JSON.stringify(grandSkip[4].sumSkipped) });
                STATE.settings.notepadSumUnit = savedSU; STATE.settings.notepadUnitMix = savedMix2; STATE.settings.notepadAutoUnit = savedAuto;
            })();
            // …ale nie w zdaniu: „paliwo po 6,50 zł za litr” to 6,50 zł (jedna kwota), nie 100 × 6,50 zł
            var bareProse = evalNotepadLines('Paliwo: 100\npaliwo po 6,50 zł za litr')[1];
            results.push({ expr: 'zmienne: nazwa w zdaniu nie liczy się jako liczba', pass: bareProse.value === 6.5, got: bareProse.text });

            // Zmienne GLOBALNE (@nazwa) — dzielone między notatkami, izolacja zmiennych lokalnych.
            var savedGlobals = _npGlobals, savedNotesG = _npNotes;
            // (a) w obrębie jednej notatki: @def + użycie poniżej; @def nie jest pozycją sumy
            _npGlobals = {};
            var gl = evalNotepadLines(['@stawka: 50', 'Koszt: @stawka * 3', 'razem'].join('\n'));
            results.push({ expr: 'globalne: @stawka → koszt=150', pass: gl[1].value === 150, got: gl[1].text });
            results.push({ expr: 'globalne: @def nie wlicza się do „razem" (=150)', pass: gl[2].value === 150, got: gl[2].text });
            // (b) cross-notatka: globalna z innej notatki widoczna po seedzie _npGlobals
            _npGlobals = { stawka: 50 };
            var gl2 = evalNotepadLines('Wycena: @stawka * 4');
            results.push({ expr: 'globalne: cross-notatka @stawka*4=200', pass: gl2[0].value === 200, got: gl2[0].text });
            // (c) izolacja: zmienna LOKALNA nie staje się globalna; @def-y tak
            _npNotes = [{ id: 'a', text: '@stawka: 50\nPaliwo: 100' }, { id: 'b', text: 'Czynsz: 2000' }];
            _npRebuildGlobals();
            results.push({ expr: 'globalne: rebuild zbiera tylko @ (stawka), nie lokalne (paliwo/czynsz)', pass: _npGlobals.stawka === 50 && _npGlobals.paliwo === undefined && _npGlobals.czynsz === undefined, got: JSON.stringify(_npGlobals) });
            _npGlobals = savedGlobals; _npNotes = savedNotesG;

            var secLines = evalNotepadLines('A: 10\nB: 20\n---\nC: 5\nrazem');
            results.push({ expr: 'sekcja --- reset sumy (razem=5)', pass: secLines[4].value === 5, got: secLines[4].value });
            results.push({ expr: 'sekcja --- flag', pass: secLines[2].isSection === true, got: secLines[2].isSection });
            var subLines = evalNotepadLines('X: 100\nY: 50\npółsuma');
            results.push({ expr: 'półsuma = 150', pass: subLines[2].value === 150 && subLines[2].isSubtotal, got: subLines[2].text });
            var sumVars = _npListVars('Farba: 120\nGips: 80\npółsuma\nsuma: suma');
            results.push({ expr: 'półsuma/suma w panelu zmiennych', pass: sumVars.locals.półsuma === 200 && sumVars.locals.suma === 200, got: JSON.stringify(sumVars.locals) });
            var montLines = evalNotepadLines('Farba: 120\nGips: 80\npółsuma\nsuma: suma\n---\nMontaż: @gips + @półsuma + @suma');
            results.push({ expr: 'Montaż: @gips+@półsuma+@suma=480', pass: montLines[5].value === 480, got: montLines[5].text });
            results.push({ expr: '_npTitle custom', pass: _npTitle({ id: 't', text: 'foo', title: 'Moja notatka' }) === 'Moja notatka', got: _npTitle({ id: 't', text: 'foo', title: 'Moja notatka' }) });

            // T1-2 — append nie psuje evalNotepadLines
            var savedNotesB = JSON.parse(JSON.stringify(_npNotes)), savedIdB = _npCurrentId;
            _npNotes = [{ id: 'tappend', text: '2+2', updatedAt: Date.now() }];
            _npCurrentId = 'tappend';
            appendToNotepad('3+3', { open: false, focus: false, silent: true });
            var noteApp = _npCurrentNote();
            var appendOk = noteApp && noteApp.text.indexOf('3+3') >= 0 &&
                evalNotepadLines(noteApp.text).some(function(x) { return x.value === 6; });
            results.push({ expr: 'T1-2 appendToNotepad', pass: appendOk, got: noteApp ? noteApp.text : null });
            _npNotes = savedNotesB; _npCurrentId = savedIdB;
            // Przełączanie notatek — treść docelowej nie może zostać nadpisana przez poprzednią
            var savedNotesSw = JSON.parse(JSON.stringify(_npNotes)), savedIdSw = _npCurrentId;
            var hadNotepadOpen = document.body.classList.contains('notepad-open');
            _npNotes = [
                { id: 'sw-a', text: 'Treść notatki A', updatedAt: 1 },
                { id: 'sw-b', text: 'Treść notatki B', updatedAt: 2 }
            ];
            _npCurrentId = 'sw-a';
            document.body.classList.add('notepad-open');
            setupNpEditor();
            npBuildRows('Treść notatki A');
            npSwitchNote('sw-b');
            var noteA = _npNotes.filter(function(x) { return x.id === 'sw-a'; })[0];
            var noteB = _npNotes.filter(function(x) { return x.id === 'sw-b'; })[0];
            var switchOk = _npCurrentId === 'sw-b' && noteA && noteB &&
                noteA.text === 'Treść notatki A' && noteB.text === 'Treść notatki B' &&
                npBody && npBody.value === 'Treść notatki B';
            if (!hadNotepadOpen) document.body.classList.remove('notepad-open');
            _npNotes = savedNotesSw; _npCurrentId = savedIdSw;
            results.push({ expr: 'npSwitchNote nie nadpisuje docelowej', pass: switchOk, got: switchOk ? 'ok' : JSON.stringify({ a: noteA && noteA.text, b: noteB && noteB.text, ed: npBody && npBody.value }) });
            // Debounce persist — szybka nowa notatka nie może wlać starej treści do świeżej
            var savedNotesDb = JSON.parse(JSON.stringify(_npNotes)), savedIdDb = _npCurrentId;
            var hadOpenDb = document.body.classList.contains('notepad-open');
            _npNotes = [{ id: 'db-a', text: 'DEB_A', updatedAt: 1 }];
            _npCurrentId = 'db-a';
            document.body.classList.add('notepad-open');
            setupNpEditor();
            npBuildRows('DEB_A_EDIT');
            scheduleNotepadPersist();
            npNewNote();
            var dbA = _npNotes.filter(function(x) { return x.id === 'db-a'; })[0];
            var dbNew = _npCurrentNote();
            var debounceOk = dbA && dbA.text === 'DEB_A_EDIT' && dbNew && dbNew.text === '';
            if (!hadOpenDb) document.body.classList.remove('notepad-open');
            _npNotes = savedNotesDb; _npCurrentId = savedIdDb;
            results.push({ expr: 'npNewNote + debounce persist', pass: debounceOk, got: debounceOk ? 'ok' : JSON.stringify({ a: dbA && dbA.text, n: dbNew && dbNew.text }) });
            // T3-14 — eksport Markdown
            var savedNotesE = JSON.parse(JSON.stringify(_npNotes)), savedIdE = _npCurrentId;
            _npNotes = [{ id: 'e1', text: 'Netto: 100\nVAT: 23', updatedAt: Date.now() }];
            _npCurrentId = 'e1';
            var mdOut = _npExportBody('md');
            results.push({ expr: 'T3-14 _npExportBody(md)', pass: mdOut.indexOf('## ') === 0 && mdOut.indexOf('Netto') > 0, got: mdOut.slice(0, 48) });
            _npNotes = [{ id: 'e2', text: 'A: 100\nB: 50\nrazem', updatedAt: Date.now() }];
            _npCurrentId = 'e2';
            var mdComp = _npExportBody('md', true);
            var mdCompOk = mdComp.indexOf('→') > 0 && /\b150\b/.test(mdComp);
            results.push({ expr: 'T3-14 v2 _npExportBody(md, wyniki)', pass: mdCompOk, got: mdComp.replace(/\n/g, ' | ').slice(0, 72) });
            var txtComp = _npExportBody('txt', true);
            results.push({ expr: 'T3-14 v2 _npExportBody(txt, wyniki)', pass: txtComp.indexOf('\t→ ') > 0 && /\b150\b/.test(txtComp), got: txtComp.replace(/\n/g, ' | ').slice(0, 72) });
            _npNotes = savedNotesE; _npCurrentId = savedIdE;
            // T3-13 — szablon faktury ma „Razem" / linie VAT
            var tplVat = _NP_TEMPLATES.filter(function(t) { return t.id === 'faktura'; })[0];
            results.push({ expr: 'T3-13 szablon faktura', pass: !!(tplVat && tplVat.text.indexOf('VAT') >= 0), got: tplVat && tplVat.title });
            // T6-2 — usunięcie wiersza (symulacja splice) nie psuje evalNotepadLines
            var t6lines = 'A: 10\nB: 20\nrazem'.split('\n');
            t6lines.splice(1, 1);
            var t6eval = evalNotepadLines(t6lines.join('\n'));
            results.push({ expr: 'T6-2 delete line eval', pass: t6eval[1] && t6eval[1].value === 10, got: t6eval[1] && t6eval[1].value });
            // T6-2 — npDeleteNote zostawia co najmniej jedną notatkę
            var savedNotesT6 = JSON.parse(JSON.stringify(_npNotes)), savedIdT6 = _npCurrentId;
            _npNotes = [{ id: 'n1', text: 'x', updatedAt: 1 }, { id: 'n2', text: 'y', updatedAt: 2 }];
            _npCurrentId = 'n1';
            npDeleteNote('n1');
            var t6delOk = _npNotes.length >= 1 && _npCurrentId === 'n2';
            _npNotes = savedNotesT6; _npCurrentId = savedIdT6;
            results.push({ expr: 'T6-2 npDeleteNote', pass: t6delOk, got: t6delOk ? 'ok' : 'fail' });
            // T6-3 — ustawienie gutter hidden (domyślnie widoczny)
            var savedGutterT6 = STATE.settings.notepadGutterHidden;
            STATE.settings.notepadGutterHidden = true;
            var t63set = STATE.settings.notepadGutterHidden === true;
            STATE.settings.notepadGutterHidden = savedGutterT6;
            results.push({ expr: 'T6-3 notepadGutterHidden', pass: t63set && savedGutterT6 !== true, got: t63set ? 'ok' : 'fail' });
            // T6-1 — clamp rozmiaru czcionki
            results.push({ expr: 'T6-1 font clamp 1.15', pass: _npClampFontSize(1.15) === 1.15, got: _npClampFontSize(1.15) });
            results.push({ expr: 'T6-1 font clamp max', pass: _npClampFontSize(9) === 1.3, got: _npClampFontSize(9) });
            results.push({ expr: 'T6-1 font clamp min', pass: _npClampFontSize(0.1) === 0.6, got: _npClampFontSize(0.1) });
            // T6-4 — prefix wyrównania nie psuje liczenia
            var t64 = evalNotepadLines('> 100+200');
            results.push({ expr: 'T6-4 align right sum', pass: t64[0] && t64[0].value === 300, got: t64[0] && t64[0].value });
            // T6-5 — markery toolbar strip przed eval (legacy ** też)
            var _BO = '\uE000', _BC = '\uE001', _IO = '\uE002', _IC = '\uE003';
            var _UO = '\uE004', _UC = '\uE005', _SO = '\uE006', _SC = '\uE007';
            var _AO = '\uE008', _AC = '\uE009';
            var t65 = evalNotepadLines(_BO + '2+2' + _BC);
            results.push({ expr: 'T6-5 bold eval', pass: t65[0] && t65[0].value === 4, got: t65[0] && t65[0].value });
            var t65i = evalNotepadLines(_IO + '3*3' + _IC);
            results.push({ expr: 'T6-5 italic eval', pass: t65i[0] && t65i[0].value === 9, got: t65i[0] && t65i[0].value });
            var t65u = evalNotepadLines(_UO + '10+5' + _UC);
            results.push({ expr: 'T6-5 underline eval', pass: t65u[0] && t65u[0].value === 15, got: t65u[0] && t65u[0].value });
            var t65m = evalNotepadLines('> ' + _BO + 'Nocleg:' + _BC + ' 3 * 180');
            results.push({ expr: 'T6-5 align+bold eval', pass: t65m[0] && t65m[0].value === 540, got: t65m[0] && t65m[0].value });
            // T6-5b — pogrubienie przez kilka linii: samotny znacznik zamknięcia w ostatniej linii nie psuje przeliczenia
            var t65ml = evalNotepadLines(_BO + '2+2\n1 km na m' + _BC);
            results.push({ expr: 'T6-5b multi-line bold keeps conversion', pass: !!(t65ml[1] && /1\s?000\s*m/.test(String(t65ml[1].text || '').replace(/\u00a0|\u202f/g, ' '))), got: t65ml[1] && t65ml[1].text });
            var t66s = evalNotepadLines(_SO + '2+2' + _SC);
            results.push({ expr: 'T6-6 strike eval', pass: t66s[0] && t66s[0].value === 4, got: t66s[0] && t66s[0].value });
            var t66a = evalNotepadLines(_AO + '10+5' + _AC);
            results.push({ expr: 'T6-6 accent eval', pass: t66a[0] && t66a[0].value === 15, got: t66a[0] && t66a[0].value });
            if (_NP_FMT && typeof _NP_FMT.applyHeadingToRange === 'function') {
                var h1open = _NP_FMT.headingByLevel(1).open, h1close = _NP_FMT.headingByLevel(1).close;
                var h1line = h1open + 'Budżet' + h1close;
                var t67 = evalNotepadLines(h1line + '\n100+200');
                results.push({ expr: 'T6-7 h1 prose no eval', pass: t67[0] && !t67[0].value && t67[1] && t67[1].value === 300, got: (t67[0] && t67[0].value) + '|' + (t67[1] && t67[1].value) });
                var h2open = _NP_FMT.headingByLevel(2).open, h2close = _NP_FMT.headingByLevel(2).close;
                var t67b = evalNotepadLines(h2open + '2+2' + h2close);
                results.push({ expr: 'T6-7 h2 calc eval', pass: t67b[0] && t67b[0].value === 4, got: t67b[0] && t67b[0].value });
                var mig = _NP_FMT.migrateLineHeadingMarkers('\uE010Budżet');
                results.push({ expr: 'T6-7 legacy line h1 migrate', pass: mig.indexOf(h1open) >= 0 && mig.indexOf('\uE010') < 0, got: mig });
                var dirty = h1open + 'bold' + h1close + h1close + 'tail';
                var clean = _NP_FMT.sanitizeLoadedMarkers(dirty);
                results.push({ expr: 'T6-7 orphan close sanitize', pass: clean === h1open + 'bold' + h1close + 'tail', got: clean });
                var wrapped = h1open + 'word' + h1close;
                var toPlain = _NP_FMT.applyHeadingToRange(wrapped, 1, 5, 0);
                results.push({
                    expr: 'T6-7 T strips heading wrap',
                    pass: toPlain.text === 'word' && toPlain.start === 0 && toPlain.end === wrapped.length,
                    got: toPlain.text + '@' + toPlain.start + '-' + toPlain.end
                });
            }
            results.push({ expr: 'T6-5 legacy ** eval', pass: (evalNotepadLines('**2+2**')[0] || {}).value === 4, got: (evalNotepadLines('**2+2**')[0] || {}).value });
            (function() {
                var cases = [_BO, _BO + 'otwarte', _UO, _IO + 'kurs', _SO, _AO + 'otw'];
                for (var ci = 0; ci < cases.length; ci++) {
                    var el = document.createElement('div');
                    var t0 = Date.now();
                    _npFillMirrorFormatted(el, cases[ci], null);
                    var ms = Date.now() - t0;
                    results.push({ expr: 'T6-5 mirror open', pass: ms < 80, got: ms + 'ms' });
                }
                var el2 = document.createElement('div');
                t0 = Date.now();
                _npFillMirrorFormatted(el2, _BO + 'bold' + _BC, { selStart: 2, selEnd: 6, caret: 2 }, 0);
                ms = Date.now() - t0;
                results.push({ expr: 'T6-5 mirror paired bold', pass: ms < 80, got: ms + 'ms' });
            })();
            (function() {
                if (!_NP_FMT || typeof _NP_FMT.markerEnvelope !== 'function' || !_NP_FMT.wrapByAct) {
                    results.push({ expr: 'T6-5 unwrap inner bold', pass: false, got: 'no fmt api' });
                    return;
                }
                var w = _NP_FMT.wrapByAct('bold');
                var sample = w.open + 'hmm' + w.close;
                var env = _NP_FMT.markerEnvelope(sample, 1, 4, w.open, w.close);
                results.push({ expr: 'T6-5 unwrap inner bold', pass: env.wrapped && env.inner === 'hmm', got: env.inner });
            })();
            (function() {
                if (!_NP_FMT || typeof _NP_FMT.normalizeSelectionRange !== 'function') {
                    results.push({ expr: 'T6-5 snap markers', pass: false, got: 'no fmt api' });
                    return;
                }
                var snapCases = [
                    [_BO + 'tekst' + _BC, 0, 7, 1, 6],
                    [_BO + 'tekst' + _BC, 0, 6, 0, 6],
                    [_AO + '_a_' + _AC, 0, 5, 1, 4],
                    ['plain', 0, 5, 0, 5]
                ];
                var snapOk = true, snapGot = '';
                for (var si = 0; si < snapCases.length; si++) {
                    var sc = snapCases[si];
                    var sn = _NP_FMT.normalizeSelectionRange(sc[0], sc[1], sc[2]);
                    if (sn.start !== sc[3] || sn.end !== sc[4]) { snapOk = false; snapGot = sc[0] + '→' + sn.start + ',' + sn.end; break; }
                }
                results.push({ expr: 'T6-5 snap markers', pass: snapOk, got: snapGot || 'ok' });
            })();
            (function() {
                if (!_NP_FMT || typeof _NP_FMT.migrateLegacyMarkers !== 'function' || typeof _NP_FMT.displayPrefix !== 'function') {
                    results.push({ expr: 'T6-5 migrate toolbar-only', pass: false, got: 'no fmt api' });
                    return;
                }
                var mig = _NP_FMT.migrateLegacyMarkers('**tekst**');
                var migOk = mig === (_BO + 'tekst' + _BC);
                var kbEmpty = _NP_FMT.kbInlineItems().length === 0;
                var sample = _BO + 'tekst' + _BC;
                var dpOk = _NP_FMT.displayPrefix(sample, 7) === 'tekst' && _NP_FMT.displayPrefix(sample, 4) === 'tek';
                var ok = migOk && kbEmpty && dpOk;
                results.push({ expr: 'T6-5 migrate toolbar-only', pass: ok, got: ok ? 'ok' : JSON.stringify({ migOk: migOk, kbEmpty: kbEmpty, dpOk: dpOk }) });
            })();
            (function() {
                if (!_NP_FMT || typeof _NP_FMT.partialUnwrap !== 'function') {
                    results.push({ expr: 'T6-5 partial unwrap bold', pass: false, got: 'no partialUnwrap' });
                    return;
                }
                var line = _BO + 'hello world' + _BC;
                var wStart = 1 + 'hello '.length;
                var wEnd = wStart + 'world'.length;
                var pu = _NP_FMT.partialUnwrap(line, wStart, wEnd, _BO, _BC);
                var want = _BO + 'hello ' + _BC + 'world';
                results.push({ expr: 'T6-5 partial unwrap bold', pass: !!(pu && pu.text === want), got: pu && pu.text });
            })();
            (function() {
                if (!_NP_FMT || typeof _NP_FMT.listRegions !== 'function') {
                    results.push({ expr: 'T6-5 mirror nested formats', pass: false, got: 'no listRegions' });
                    return;
                }
                var nested = _BO + _IO + 'bi' + _IC + _BC;
                var plain = _NP_FMT.stripMarkers(nested);
                var regs = _NP_FMT.listRegions(nested);
                var hasBold = regs.some(function (r) { return r.fmt && r.fmt.act === 'bold'; });
                var hasItalic = regs.some(function (r) { return r.fmt && r.fmt.act === 'italic'; });
                var hasPUA = /[\uE000-\uE009]/.test(plain);
                results.push({
                    expr: 'T6-5 mirror nested formats',
                    pass: plain === 'bi' && hasBold && hasItalic && !hasPUA,
                    got: plain + (hasPUA ? '+PUA' : '')
                });
            })();
            (function() {
                if (!_NP_FMT || typeof _NP_FMT.plainDisplayText !== 'function') {
                    results.push({ expr: 'T6-5 title plainDisplayText', pass: false, got: 'no plainDisplayText' });
                    return;
                }
                var t = _NP_FMT.plainDisplayText(_BO + 'Tytuł' + _BC);
                var noteT = _npTitle({ id: 'fmt', text: _BO + 'Moja notatka' + _BC + '\n2+2' });
                results.push({ expr: 'T6-5 title plainDisplayText', pass: t === 'Tytuł' && noteT === 'Moja notatka', got: t + '|' + noteT });
            })();
            (function() {
                if (!_NP_FMT || typeof _NP_FMT.collapseEmptyMarkers !== 'function') {
                    results.push({ expr: 'T6-5 collapse empty markers', pass: false, got: 'no collapse' });
                    return;
                }
                var emptyNest = _BO + _IO + _IC + _BC;
                var collapsed = _NP_FMT.collapseEmptyMarkers(emptyNest);
                var dp = _NP_FMT.displayPrefix(_BO + 'ab' + _BC, 3);
                results.push({
                    expr: 'T6-5 collapse empty markers',
                    pass: collapsed === '' && dp === 'ab',
                    got: collapsed + '|' + dp
                });
            })();

            // Stałe-FUNKCJE f(x) — wywołania w kalkulatorze (test(3)/test 3/3 test), argument-stała,
            // oraz bezpieczne NIE-liczenie form dwuznacznych/bezargumentowych.
            STATE.constants = [
                { name: 'fnt',  value: '50-(20x+5)', unit: '' }, // f(x)=50-(20x+5)
                { name: 'kw',   value: 'x^2',        unit: '' }, // f(x)=x^2
                { name: 'baza', value: '4',          unit: '' }, // zwykła stała = argument
            ];
            var funcCases = [
                { expr: 'fnt(3)',     value: -15 },   // 50-(20*3+5)
                { expr: 'fnt 3',      value: -15 },   // sąsiedztwo po
                { expr: '3 fnt',      value: -15 },   // sąsiedztwo przed
                { expr: '5 + fnt(3)', value: -10 },   // w wyrażeniu
                { expr: 'fnt 3 + 4',  value: -11 },   // arg po, potem +4
                { expr: 'kw(4)',      value: 16 },
                { expr: 'kw 5',       value: 25 },
                { expr: '2*kw(3)',    value: 18 },
                { expr: 'fnt baza',   value: -35 },   // argument = stała (4) → 50-(80+5)
            ];
            funcCases.forEach(function(t) {
                try {
                    var v = evalCalcExpression(t.expr).value;
                    results.push({ expr: t.expr + ' (stała-funkcja)', pass: Math.abs(v - t.value) <= 1e-6, got: v });
                } catch (err) {
                    results.push({ expr: t.expr + ' (stała-funkcja)', pass: false, error: err.message });
                }
            });
            // Formy, które MAJĄ się nie policzyć (bezpieczeństwo): dwuznaczność i brak argumentu.
            ['5 fnt 3', 'fnt'].forEach(function(ex) {
                var v = evalCalcExpression(ex).value;
                results.push({ expr: ex + ' (funkcja: NIE liczy)', pass: v === null || !isFinite(v), got: v });
            });
            STATE.constants = savedConsts;
            // BigInt — dokładne duże liczby całkowite (+, −, ×)
            results.push({ expr: '99999999999999999+1 (BigInt)', pass: evalCalcExpression('99999999999999999+1').bigStr === '100000000000000000', got: evalCalcExpression('99999999999999999+1').bigStr });
            results.push({ expr: '123456789012345678+876543210987654322 (BigInt)', pass: evalCalcExpression('123456789012345678+876543210987654322').bigStr === '1000000000000000000', got: evalCalcExpression('123456789012345678+876543210987654322').bigStr });
            results.push({ expr: '10000000000000000-9999999999999999 (BigInt)', pass: evalCalcExpression('10000000000000000-9999999999999999').bigStr === '1', got: evalCalcExpression('10000000000000000-9999999999999999').bigStr });
            results.push({ expr: '99999999999*99999999999 (BigInt)', pass: evalCalcExpression('99999999999*99999999999').bigStr === '9999999999800000000001', got: evalCalcExpression('99999999999*99999999999').bigStr });
            // [EN] silnia dokładna (audyt 2026-11-29): float dawał 25! = …3331000000000000
            results.push({ expr: '25! (BigInt)', pass: evalCalcExpression('25!').bigStr === '15511210043330985984000000', got: evalCalcExpression('25!').bigStr });
            results.push({ expr: '20!+1 (BigInt)', pass: evalCalcExpression('20!+1').bigStr === '2432902008176640001', got: evalCalcExpression('20!+1').bigStr });
            results.push({ expr: '100! (BigInt, 158 cyfr)', pass: (evalCalcExpression('100!').bigStr || '').length === 158 && /^93326215443944152681/.test(evalCalcExpression('100!').bigStr), got: evalCalcExpression('100!').bigStr });
            results.push({ expr: '2+2 (zostaje float)', pass: evalCalcExpression('2+2').value === 4 && !evalCalcExpression('2+2').big, got: evalCalcExpression('2+2').value });
            // daty względne — sprawdzamy tylko, że zwracają sformatowaną datę (zależą od „dziś")
            results.push({ expr: 'za 3 tygodnie (data)', pass: !!evalCalcExpression('za 3 tygodnie').text, got: evalCalcExpression('za 3 tygodnie').text });
            results.push({ expr: 'jutro (data)', pass: !!evalCalcExpression('jutro').text, got: evalCalcExpression('jutro').text });
            results.push({ expr: 'ile dni do 1.09 (liczba)', pass: typeof evalCalcExpression('ile dni do 1.09').value === 'number', got: evalCalcExpression('ile dni do 1.09').text });
            // „ile godzin do <data>” liczy od TERAZ do północy tej daty (było: dni × 24 → o 19:15 dzień wcześniej wychodziło 24 h)
            (function () {
                var nowT = new Date(), jutroT = new Date(nowT.getFullYear(), nowT.getMonth(), nowT.getDate() + 1);
                var hJ = (jutroT - nowT) / 3600000, dJ = jutroT.getDate() + '.' + (jutroT.getMonth() + 1);
                [['ile godzin do ' + dJ, hJ], ['ile godzin do jutra', hJ], ['ile minut do ' + dJ, hJ * 60], ['how many hours until tomorrow', hJ],
                 ['ile godzin do ' + dJ + ' 12:00', hJ + 12]].forEach(function (c) {
                    var r = evalCalcExpression(c[0]), v = r && r.value;
                    results.push({ expr: c[0] + ' (od teraz)', pass: typeof v === 'number' && Math.abs(v - c[1]) < (c[1] > 100 || /minut/.test(c[0]) ? 2 : 0.05), got: r && r.text }); // minuty zaokrąglone do całych: przed północą „58 min” to nie błąd
                });
            })();
            // regresja: kompaktowe zapisy i godziny na „dziś" (wcześniej zwracały null)
            function rdKind(ex) { try { var r = evalCalcExpression(ex); return r && r.kind || ''; } catch (e) { return 'ERR'; } }
            // „dziś za 3 tygodnie” — chip pod „dziś” dokleja „za 3 tygodnie”; każdy chip po „dziś” ma dawać datę
            ['dziś + 90 dni', 'dzis+5dni', 'dzis-2dni', 'dziś + 20h', 'dzis + 20h', 'za3tygodnie', '3dnitemu',
                'dziś za 3 tygodnie', 'dzis za 3 tygodnie', 'dziś - 2 dni', 'today in 3 weeks'].forEach(function(ex) {
                var rd = evalCalcExpression(ex);
                results.push({ expr: ex + ' (data/kompakt)', pass: rd && rd.kind === 'date' && !!rd.text, got: rd && rd.text });
            });
            // „teraz" — format DD.M.RR HH:MM (dzień tyg.) — zależy od bieżącego momentu
            results.push({ expr: 'teraz → DD.M.RR HH:MM (dzień)', pass: /^\d+\.\d+\.\d{2} \d{2}:\d{2} \(.+\)$/.test(wdText('teraz')), got: wdText('teraz') });
            results.push({ expr: 'teraz - 2 dni (data)', pass: rdKind('teraz - 2 dni') === 'date' && !!wdText('teraz - 2 dni'), got: wdText('teraz - 2 dni') });
            // waluty — z zamockowanymi kursami (zapis/odtworzenie stanu fx)
            var savedFx = STATE.fx.rates, savedFxTs = STATE.fx.ts;
            STATE.fx.rates = { PLN: 1, EUR: 4.30, USD: 3.95 }; STATE.fx.ts = Date.now();
            results.push({ expr: '12 zł + 20 eur', pass: Math.abs(evalCalcExpression('12 zł + 20 eur').value - 98) < 1e-9, got: evalCalcExpression('12 zł + 20 eur').value });
            results.push({ expr: '20 eur na zł', pass: Math.abs(evalCalcExpression('20 eur na zł').value - 86) < 1e-9, got: evalCalcExpression('20 eur na zł').value });
            var cUnit = evalCalcExpression('100 zł na eur');
            results.push({ expr: '100 zł na eur (jednostka)', pass: cUnit.unit === _smokeCurUnit('EUR') && Math.abs(cUnit.value - Math.round(100 / 4.30 * 100) / 100) < 1e-6, got: cUnit.value + ' ' + cUnit.unit });
            // Miks waluty z jednostką fizyczną — NIE liczymy na siłę (value i unit = null).
            ['12 gb - 12 zł', '12 zł + 5 kg', '12 zł / 2 kg'].forEach(function(ex) {
                var r = evalCalcExpression(ex);
                results.push({ expr: ex + ' (miks waluta+jednostka: NIE liczy)', pass: r.value === null && r.unit === null, got: r.value + ' ' + r.unit });
            });
            // Waluta KOMPONUJE się z finansami/procentami (waluta liczona PRZED parserem naturalnym).
            var compCases = [
                { expr: '12pln - vat', value: Math.round(12 / 1.23 * 100) / 100, unit: 'zł' },     // VAT z kwoty walutowej (glued token)
                { expr: 'brutto 12pln', value: 12 * 1.23, unit: 'zł' },    // brutto + glued token
                { expr: 'brutto 12 zł', value: 12 * 1.23, unit: 'zł' },    // brutto + token ze spacją
                { expr: 'netto 1230 zł', value: 1000, unit: 'zł' },        // netto na kwocie walutowej
                { expr: '1000 zł + vat', value: 1000 * 1.23, unit: 'zł' }, // dodaj VAT do kwoty walutowej
                { expr: '100 usd - vat', value: Math.round((100 * 3.95) / 1.23 * 100) / 100, unit: 'zł' }, // obca waluta: VAT po przeliczeniu na PLN
                { expr: '20% z 100 zł', value: 20, unit: 'zł' },           // procent z kwoty walutowej
                { expr: 'połowa 100 zł', value: 50, unit: 'zł' },          // ułamek z kwoty walutowej
            ];
            compCases.forEach(function(t) {
                var r = evalCalcExpression(t.expr);
                var pass = t.value === null
                    ? (r.value === null)
                    : (r.unit === t.unit && Math.abs(r.value - t.value) < 1e-6);
                results.push({ expr: t.expr + ' (waluta+operacja)', pass: pass, got: r.value + ' ' + r.unit });
            });
            // Spacja tysięcy (2026-10-19): reguły VAT/walut/% widziały tylko OSTATNIĄ grupę cyfr
            // → cichy zły wynik („1 000 zł" = 10 zł, „netto 12 300 zł" = 2 926,83 zł).
            // Warianty z NBSP/U+202F = to, co apka sama wypisuje (wynik wraca z historii / po =).
            var thouCases = [
                { expr: '1 000 zł', value: 1000, unit: 'zł' },
                { expr: '1 000 zł', value: 1000, unit: 'zł' },
                { expr: '1 000 zł', value: 1000, unit: 'zł' },
                { expr: '5 000 zł * 2', value: 10000, unit: 'zł' },
                { expr: '1 000 zł + 1 000 zł', value: 2000, unit: 'zł' },
                { expr: '12 345,67 zł', value: 12345.67, unit: 'zł' },
                { expr: 'netto 12 300 zł', value: 10000, unit: 'zł' },
                { expr: 'netto 1 230 zł', value: 1000, unit: 'zł' },
                { expr: '1 230 zł - vat', value: 1000, unit: 'zł' },
                { expr: 'brutto 12 345,67 zł', value: Math.round(12345.67 * 1.23 * 100) / 100, unit: 'zł' },
                { expr: '1 000 zł + 8% vat', value: 1080, unit: 'zł' },
                { expr: 'vat 8% od 1 000 zł', value: 80, unit: 'zł' },
                { expr: '20% z 1 500 zł', value: 300, unit: 'zł' },
                { expr: '100 000 zł * 12%', value: 12000, unit: 'zł' },
                { expr: '1 000 usd - vat', value: Math.round((1000 * 3.95) / 1.23 * 100) / 100, unit: 'zł' },
                { expr: 'brutto 1 000', value: 1230, unit: null },
                { expr: 'netto 1 230', value: 1000, unit: null },
                { expr: 'vat od 1 000', value: 230, unit: null },
                { expr: '1 000 + 23% vat', value: 1230, unit: null },
                { expr: '12% z 100 000', value: 12000, unit: null },
                { expr: '1 000 000 / 4', value: 250000, unit: null },
                { expr: '1 000 km na m', value: 1000000, unit: 'm' },
                // listy w agregatach to NIE grupowanie tysięcy
                { expr: 'suma z 100 200 300', value: 600, unit: null },
                { expr: 'suma 100 200 300', value: 600, unit: null },
                { expr: 'średnia 100 200 300', value: 200, unit: null },
                { expr: 'max 100 200', value: 200, unit: null },
            ];
            thouCases.forEach(function(t) {
                var r = evalCalcExpression(t.expr);
                var pass = r.value != null && Math.abs(r.value - t.value) < 1e-6 && (r.unit || null) === t.unit;
                results.push({ expr: t.expr + ' (spacja tysięcy)', pass: pass, got: r.value + ' ' + r.unit });
            });
            // „P% od B" = P% × B (dawniej B − P% → cichy zły wynik przy podatkach/odsetkach).
            [
                { expr: '8% od 1000', value: 80, unit: null },
                { expr: '12% od 120 000 zł', value: 14400, unit: 'zł' },
                { expr: '5% od 1000 zł', value: 50, unit: 'zł' },
                { expr: 'odejmij 20% od 150', value: 120, unit: null },   // jawne odejmowanie zostaje
                { expr: '20% rabatu na 150', value: 120, unit: null },
            ].forEach(function(t) {
                var r = evalCalcExpression(t.expr);
                var pass = r.value != null && Math.abs(r.value - t.value) < 1e-6 && (r.unit || null) === t.unit;
                results.push({ expr: t.expr + ' (P% od B)', pass: pass, got: r.value + ' ' + r.unit });
            });
            // Sens wyniku (audyt 2026-11-24): każdy z tych dawał cicho zły wynik.
            [
                { expr: '-2^2', value: -4 },                 // znak słabszy niż potęga (było 4)
                { expr: '-2^2+1', value: -3 },
                { expr: '2*-3^2', value: -18 },
                { expr: '2^-2', value: 0.25 },
                { expr: '(-2)^2', value: 4 },
                { expr: '(100 + 10%) * 2', value: 220 },     // P% w nawiasie (było 200,2)
                { expr: '2 * (100 - 20%)', value: 160 },
                { expr: '23% vat od 100', value: 23 },        // stawka przed „vat” (było 5,29)
                { expr: 'średnia 2,5 3,5', value: 3 },        // przecinek dziesiętny w liście (było 3,75)
                { expr: '3 1/2', value: 3.5 },                // liczba mieszana (było 15,5)
                { expr: '2 3', value: null },                 // dwie liczby to nie 23
                { expr: '12 5 zł', value: null },
                { expr: '100 Mb na MB', value: null },        // bity ≠ bajty (było 100 MB)
                { expr: '29.02.2026', value: null, text: null }, // nie ma takiej daty (było 1.3.2026)
                { expr: '1/0', value: null, text: 'Nie dzielimy przez 0' },   // brak wyniku, nie ∞ (granice podpowiada chip)
                { expr: '-1÷0', value: null, text: 'Nie dzielimy przez 0' },
                { expr: '1/(2-2)', value: null, text: 'Nie dzielimy przez 0' },
                { expr: '0/0', value: null, text: 'nieokreślone' },
                { expr: 'ile dni do 31.04', value: null },
                { expr: '31.01.2026 + 1 miesiąc', text: '28.2.2026 (sobota)' }, // koniec miesiąca (było 3.3)
                { expr: '31.03.2026 - 1 miesiąc', text: '28.2.2026 (sobota)' },
                { expr: '29.02.2028 + 1 rok', text: '28.2.2029 (środa)' },
                // decyzje Mateusza 2026-11-24
                { expr: '1.5', value: 1.5 },                  // liczba, nie 1 maja
                { expr: '12.5', value: 12.5 },
                { expr: '100 zł netto ile brutto', value: 123 }, // kwota JEST netto
                { expr: '123 brutto na netto', value: 100 },
                { expr: '100 zł netto', value: 81.3 },        // samo „netto” = netto z tej kwoty (bez zmian)
                { expr: '2+2?', value: 4 },                   // pytajnik na końcu to nie działanie
                { expr: '12:00 - 13:30', text: '-1 h 30 min' }, // odejmowanie, nie przez północ
                { expr: '-1 h 30 min', value: -1.5 },         // nasz wynik po „=” wraca w całości ujemny
                { expr: '1 lb', value: 453.59237 },           // w g, nie 453 592,37 mg
                { expr: '10 km / 3', value: 3333.333333333333 }, // w m, nie mm
            ].forEach(function(t) {
                var r = evalCalcExpression(t.expr) || {};
                var pass = 'text' in t && t.text !== null ? r.text === t.text
                    : t.value === null ? r.value == null && !r.text
                    : r.value != null && Math.abs(r.value - t.value) < 1e-6;
                results.push({ expr: t.expr + ' (sens wyniku)', pass: pass, got: r.text || r.value });
            });
            // PIT / pensja (parametry 2026, _TAX_PL). Wartości pensji = publikowane kalkulatory
            // wynagrodzeń (2026 min. 4 806 → 3 605,85; 2025 min. 4 666 → 3 510,92).
            [
                { expr: 'pit 90000', value: 7200 },                    // 12% × 90 000 − 3 600
                { expr: 'pit 90 000 zł', value: 7200 },
                { expr: 'podatek od 90000', value: 7200 },
                { expr: 'pit skala 150000', value: 20400 },            // 10 800 + 32% × 30 000
                { expr: 'pit od dochodu 120000', value: 10800 },       // dokładnie próg
                { expr: 'pit 30000', value: 0 },                       // kwota wolna
                { expr: 'pit 20000', value: 0 },                       // nie schodzi poniżej zera
                { expr: 'pit 90000,49', value: 7200 },                 // podstawa do pełnych zł (w dół)
                { expr: 'pit 90004,50', value: 7201 },                 // 90 005 × 12% − 3 600 = 7 200,60 → 7 201
                { expr: 'pit liniowy 100000', value: 19000 },
                { expr: 'podatek liniowy od 100 000 zł', value: 19000 },
                { expr: 'pit wspólnie 200000', value: 16800 },         // 2 × (12% × 100 000 − 3 600)
                { expr: 'pit małżonków 150000', value: 10800 },
                { expr: 'ryczałt 12% od 100000', value: 12000 },
                { expr: 'ryczałt 100 000 zł 8,5%', value: 8500 },
                { expr: 'ryczalt 8,5% od 12345', value: 1049 },        // 1 049,33 → 1 049
                { expr: 'pit 19% z 50000 zł', value: 9500 },
                { expr: 'pensja 4806', value: 3605.85 },
                { expr: 'pensja 4666', value: 3510.92 },
                { expr: 'pensja 7000', value: 5101.67 },
                { expr: 'uop 7000 brutto', value: 5101.67 },
                { expr: '7000 brutto na rękę', value: 5101.67 },
                { expr: 'na rękę z 7000 brutto', value: 5101.67 },
                { expr: 'wynagrodzenie 10 000 zł', value: 7147.39 },
                { expr: 'pensja 4806 do 26', value: 3773.85 },         // bez zaliczki PIT (168 zł)
                { expr: 'pensja netto 5101,67', value: 7000, tol: 0.02 },
                { expr: 'ile brutto dla 7147,39 na rękę', value: 10000, tol: 0.02 },
                { expr: '5101,67 na rękę ile brutto', value: 7000, tol: 0.02 },
            ].forEach(function(t) {
                var r = evalCalcExpression(t.expr);
                var pass = r.value != null && Math.abs(r.value - t.value) <= (t.tol || 1e-6) && r.unit === 'zł' && r.kind === 'money';
                results.push({ expr: t.expr + ' (PIT/pensja)', pass: pass, got: r.value + ' ' + r.unit + ' ' + r.kind });
            });
            // brutto → netto → brutto wraca do tej samej pensji (co do grosza ± zaokrąglenie zaliczki)
            [3000, 4806, 6500, 8000, 12000].forEach(function(g) {
                var n = evalCalcExpression('pensja ' + g).value;
                var back = evalCalcExpression('pensja netto ' + String(n).replace('.', ',')).value;
                var nBack = evalCalcExpression('pensja ' + String(back).replace('.', ',')).value;
                results.push({ expr: 'pensja ' + g + ' ↔ netto (round-trip)', pass: Math.abs(nBack - n) < 0.005 && back === g, got: n + ' → ' + back + ' → ' + nBack });
            });
            // Rozpisanie wyniku (explain): wiersze sumują się do wyniku, tytuł niepusty.
            ['pensja 7000', 'pensja 4806 do 26', 'pensja netto 5000', 'pit 150000', 'pit 90000', 'pit liniowy 100000',
             'ryczałt 12% od 100000', 'pit wspólnie 200000'].forEach(function(ex) {
                var r = evalCalcExpression(ex);
                var ok = !!(r.explain && r.explain.title && r.explain.rows && r.explain.rows.length);
                if (ok && /^pensja/.test(ex)) {
                    // brutto − składki − zaliczka = netto; przy „pensja netto N" wynik to brutto (1. wiersz), a suma = N
                    var sum = r.explain.rows.reduce(function(a, row) { return a + row[1]; }, 0);
                    ok = /netto/.test(ex)
                        ? Math.abs(sum - 5000) < 0.005 && r.explain.rows[0][1] === r.value
                        : Math.abs(sum - r.value) < 0.005;
                } else if (ok && /^pit \d/.test(ex)) {
                    var tax = r.explain.rows.slice(1).reduce(function(a, row) { return a + row[1]; }, 0);
                    ok = Math.abs(Math.max(0, Math.round(tax)) - r.value) < 0.005;
                } else if (ok) {
                    ok = Math.abs(r.explain.rows[r.explain.rows.length - 1][1] - r.value) < 0.5;
                }
                results.push({ expr: ex + ' (rozpisanie sumuje się do wyniku)', pass: ok, got: JSON.stringify(r.explain) });
            });
            // VAT: rozpisanie netto/VAT/brutto + informacja o stawce domyślnej 23%
            [['100 zł netto', 81.3, true], ['brutto 100', 123, true], ['vat od 100', 23, true],
             ['100 + 23% vat', 123, false], ['100 zł brutto 8%', 108, false], ['100 brutto 8%', 108, false]].forEach(function (c) {
                var r = evalCalcExpression(c[0]), ex = r.explain;
                var ok = r.value != null && Math.abs(r.value - c[1]) < 0.01 && !!ex && ex.rows.length === 3 &&
                    Math.abs(ex.rows[0][1] + ex.rows[1][1] - ex.rows[2][1]) < 0.02 && /domyślna/.test(ex.title) === c[2];
                results.push({ expr: c[0] + ' (rozpisanie VAT)', pass: ok, got: r.value + ' ' + JSON.stringify(ex) });
            });
            results.push({ expr: '100 + vat + 50 (bez rozpisania VAT)', pass: !evalCalcExpression('100 + vat + 50').explain, got: JSON.stringify(evalCalcExpression('100 + vat + 50').explain) });
            results.push({ expr: '2 + 2 (bez rozpisania)', pass: evalCalcExpression('2 + 2').explain === null, got: String(evalCalcExpression('2 + 2').explain) });
            // Pusty ekran: każdy przykład z kategorii (MATM0_HINT.START_CATEGORIES) daje wynik.
            ((window.MATM0_HINT && window.MATM0_HINT.START_CATEGORIES) || []).forEach(function(cat) {
                cat.examples.forEach(function(ex) {
                    var r = evalCalcExpression(ex);
                    results.push({ expr: 'start [' + cat.id + '] ' + ex, pass: r.value != null || r.text != null, got: r.value + ' ' + (r.text || '') });
                });
            });
            results.push({ expr: 'START_CATEGORIES: 4 kategorie', pass: ((window.MATM0_HINT || {}).START_CATEGORIES || []).length === 4, got: ((window.MATM0_HINT || {}).START_CATEGORIES || []).length });
            // Słowa VAT bez słów pensji zostają VAT-em (nie łapie ich moduł PIT).
            [
                { expr: '7000 zł brutto', value: 8610 },
                { expr: 'netto 1230', value: 1000 },
                { expr: 'brutto 1000', value: 1230 },
            ].forEach(function(t) {
                var r = evalCalcExpression(t.expr);
                results.push({ expr: t.expr + ' (VAT, nie pensja)', pass: Math.abs(r.value - t.value) < 1e-6, got: r.value });
            });
            // Szablon notatnika „PIT (skala)" liczy się w całości przy domyślnych ustawieniach.
            var tplPit = _NP_TEMPLATES.filter(function(t) { return t.id === 'pit'; })[0];
            var pitRows = tplPit ? ((evalNotepadLines(tplPit.text) || {}).lines || evalNotepadLines(tplPit.text) || []) : [];
            var pitVals = pitRows.map(function(row) { return row ? row.value : null; });
            results.push({ expr: 'szablon PIT: dochód 90 000, podatek 7 200, dopłata 200, liniowo 17 100', pass: pitVals[3] === 90000 && pitVals[4] === 7200 && pitVals[6] === 200 && pitVals[7] === 17100, got: pitVals.slice(0, 8).join(' | ') });
            // ≈ (kurs) tylko gdy coś przeliczono: ≥ 2 waluty w grze (wejście ∪ wynik).
            [
                { expr: '1000 zł + vat', fx: false },
                { expr: 'pit 90000', fx: false },
                { expr: 'netto 12 300 zł', fx: false },
                { expr: '20 eur na zł', fx: true },
                { expr: '12 zł + 20 eur', fx: true },
                { expr: '100 usd - vat', fx: true },
                { expr: '100 $', fx: true },
                { expr: '100 zł na eur', fx: true },
            ].forEach(function(t) {
                var r = evalCalcExpression(t.expr);
                var used = _resultUsedFx(r, t.expr);
                results.push({ expr: t.expr + ' (≈ kursu: ' + (t.fx ? 'tak' : 'nie') + ')', pass: used === t.fx, got: used + ' | ' + r.value + ' ' + r.unit });
            });
            // Notatnik idzie tym samym silnikiem — kwoty ze spacją w etykietach i działaniach.
            var npThou = evalNotepadLines('Przychód: 120 000 zł\nKoszty: 30 000 zł\nDochód: @przychód - @koszty\nPodatek: @dochód * 12% - 3 600 zł');
            var npThouRows = (npThou && npThou.lines) || npThou || [];
            var npThouVals = [0, 2, 3].map(function(i) { var row = npThouRows[i]; return row ? row.value : null; });
            results.push({ expr: 'notatnik: 120 000 zł − 30 000 zł, 12% − 3 600 zł (spacja tysięcy)', pass: npThouVals[0] === 120000 && npThouVals[1] === 90000 && Math.abs(npThouVals[2] - 7200) < 1e-6, got: npThouVals.join(' | ') });
            // Kurs krzyżowy (para bez PLN) — przez pivot PLN: 100 USD → EUR = 100*3,95/4,30.
            var cross = evalCalcExpression('100 usd na eur');
            results.push({ expr: '100 usd na eur (cross)', pass: cross.unit === _smokeCurUnit('EUR') && Math.abs(cross.value - Math.round(100 * 3.95 / 4.30 * 100) / 100) < 1e-6, got: cross.value + ' ' + cross.unit });
            results.push({ expr: '100 usd na eur preciseValue', pass: cross.preciseValue != null && Math.abs(cross.preciseValue - cross.value) > 1e-4, got: cross.preciseValue });
            // Domyślna waluta — gołe sumy zwijają się do ustawionej waluty (nie PLN).
            var savedDef = STATE.settings.defaultCurrency;
            STATE.settings.defaultCurrency = 'EUR';
            var dc1 = evalCalcExpression('20 eur + 10 eur'); // 30 EUR (129 PLN / 4,30)
            results.push({ expr: '20 eur + 10 eur @EUR (domyślna)', pass: dc1.unit === _smokeCurUnit('EUR') && Math.abs(dc1.value - 30) < 1e-6, got: dc1.value + ' ' + dc1.unit });
            var dc2 = evalCalcExpression('43 zł'); // 43 PLN / 4,30 = 10 EUR
            results.push({ expr: '43 zł @EUR (domyślna)', pass: dc2.unit === _smokeCurUnit('EUR') && Math.abs(dc2.value - 10) < 1e-6, got: dc2.value + ' ' + dc2.unit });
            var dc3 = evalCalcExpression('20 eur na zł'); // jawny cel „na zł" WYGRYWA nad domyślną
            results.push({ expr: '20 eur na zł @EUR (jawny cel wygrywa)', pass: dc3.unit === 'zł' && Math.abs(dc3.value - 86) < 1e-9, got: dc3.value + ' ' + dc3.unit });
            STATE.settings.defaultCurrency = 'PLN';
            var dc4 = evalCalcExpression('12 zł + 20 eur'); // z powrotem zł
            results.push({ expr: '12 zł + 20 eur @PLN (domyślna)', pass: dc4.unit === 'zł' && Math.abs(dc4.value - 98) < 1e-9, got: dc4.value + ' ' + dc4.unit });
            STATE.settings.defaultCurrency = savedDef;
            // Etykiety źródeł kursów.
            results.push({ expr: 'fxSourceLabel(merge)', pass: fxSourceLabel('merge') === 'NBP + Frankfurter', got: fxSourceLabel('merge') });
            results.push({ expr: 'fxSourceLabel(frankfurter)', pass: fxSourceLabel('frankfurter') === 'Frankfurter (EBC)', got: fxSourceLabel('frankfurter') });
            // T1-4 — meta kursu (źródło + data) pod wynikiem walutowym
            var savedFxDate = STATE.fx.date, savedFxSrc = STATE.fx.source;
            STATE.fx.date = '2026-07-06'; STATE.fx.source = 'nbp';
            results.push({ expr: 'formatFxMeta(nbp+date)', pass: formatFxMeta() === 'NBP · 06.07.2026', got: formatFxMeta() });
            STATE.fx.date = savedFxDate; STATE.fx.source = savedFxSrc;
            // T1-3 — formaty kopiowania wyniku
            var cf = buildCopyFormats(evalCalcExpression('20 eur na zł'), '20 eur na zł');
            results.push({ expr: 'buildCopyFormats(20 eur na zł).expression', pass: cf && cf.expression.indexOf('20 eur na zł = ') === 0 && cf.withUnit.indexOf('zł') >= 0, got: cf && cf.expression });
            results.push({ expr: 'buildCopyFormats(20 eur na zł).withUnit', pass: cf && /^\d/.test(cf.withUnit), got: cf && cf.withUnit });
            results.push({ expr: 'buildCopyFormats(20 eur na zł).plain', pass: cf && cf.plain && cf.plain.indexOf('zł') < 0 && /^\d/.test(cf.plain), got: cf && cf.plain });
            // regresja Raycast-style (07.2026): stopnie w trig, k+waluta, jednostka robocza
            var sDeg = evalCalcExpression('sin(30 deg)');
            results.push({ expr: 'sin(30 deg)', pass: Math.abs(sDeg.value - 0.5) < 1e-9 && !sDeg.unit, got: sDeg.value + ' ' + sDeg.unit });
            var sKzl = evalCalcExpression('2,5k zł');
            results.push({ expr: '2,5k zł', pass: sKzl.unit === 'zł' && Math.abs(sKzl.value - 2500) < 1e-6, got: sKzl.value + ' ' + sKzl.unit });
            var sPctU = evalCalcExpression('19m + 47%');
            results.push({ expr: '19m + 47%', pass: sPctU.unit === 'm' && Math.abs(sPctU.value - 27.93) < 1e-6, got: sPctU.value + ' ' + sPctU.unit });
            // Raycast luki (07.2026 v0.99.29): trig rozszerzony, waluta k, daty, procent okresu, timespan
            var aSin = evalCalcExpression('asin(0.5)');
            results.push({ expr: 'asin(0.5)', pass: Math.abs(aSin.value - 30) < 1e-9, got: aSin.value }); // stopnie
            var sInd = evalCalcExpression('sind(30)');
            results.push({ expr: 'sind(30)', pass: Math.abs(sInd.value - 0.5) < 1e-9, got: sInd.value });
            var usdK = evalCalcExpression('1k usd');
            results.push({ expr: '1k usd', pass: usdK.unit === 'zł' && Math.abs(usdK.value - 3950) < 1e-6, got: usdK.value + ' ' + usdK.unit });
            var usdK2 = evalCalcExpression('usd 1k');
            results.push({ expr: 'usd 1k', pass: usdK2.unit === 'zł' && Math.abs(usdK2.value - 3950) < 1e-6, got: usdK2.value + ' ' + usdK2.unit });
            var pctDiff = evalCalcExpression('różnica % między 30 a 90');
            results.push({ expr: 'różnica % między 30 a 90', pass: pctDiff.unit === '%' && Math.abs(pctDiff.value - 200) < 1e-6, got: pctDiff.value + ' ' + pctDiff.unit });
            var pctDiffEn = evalCalcExpression('percent difference between 30 and 90');
            results.push({ expr: 'percent difference between 30 and 90', pass: pctDiffEn.unit === '%' && Math.abs(pctDiffEn.value - 200) < 1e-6, got: pctDiffEn.value + ' ' + pctDiffEn.unit });
            var pctDiffZ = evalCalcExpression('z 8 na 5 to ile %');
            results.push({ expr: 'z 8 na 5 to ile %', pass: pctDiffZ.unit === '%' && Math.abs(pctDiffZ.value - (-37.5)) < 1e-6, got: pctDiffZ.value + ' ' + pctDiffZ.unit });
            var pctDiffOd = evalCalcExpression('od 8 do 5 o ile procent');
            results.push({ expr: 'od 8 do 5 o ile procent', pass: pctDiffOd.unit === '%' && Math.abs(pctDiffOd.value - (-37.5)) < 1e-6, got: pctDiffOd.value + ' ' + pctDiffOd.unit });
            var plFoldDiff = evalCalcExpression('roznica % miedzy 8 a 5');
            results.push({ expr: 'roznica % miedzy 8 a 5', pass: plFoldDiff.unit === '%' && Math.abs(plFoldDiff.value - (-37.5)) < 1e-6, got: plFoldDiff.value + ' ' + plFoldDiff.unit });
            var plFoldDisc = evalCalcExpression('20% znizki na 150');
            results.push({ expr: '20% znizki na 150', pass: plFoldDisc.value === 120, got: plFoldDisc.value });
            var plFoldHalf = evalCalcExpression('polowa 100');
            results.push({ expr: 'polowa 100', pass: plFoldHalf.value === 50, got: plFoldHalf.value });
            var savedTRead = STATE.settings.defaultUnits.time;
            STATE.settings.defaultUnits.time = '__auto__';
            var dur145 = evalCalcExpression('145 min');
            results.push({ expr: '145 min (czytelny @auto)', pass: dur145.text === '2 h 25 min', got: dur145.text });
            var dur1000h = evalCalcExpression('1000h');
            results.push({ expr: '1000h (@auto → tyg+dni+h)', pass: dur1000h.text === '5 tyg 6 dni 16 h', got: dur1000h.text });
            var dur1000min = evalCalcExpression('1000min');
            results.push({ expr: '1000min (@auto → h+min)', pass: dur1000min.text === '16 h 40 min', got: dur1000min.text });
            STATE.settings.defaultUnits.time = savedTRead;
            var conv800s = evalCalcExpression('800min na s');
            results.push({ expr: '800min na s (jawna → s, nie readable)', pass: conv800s.unit === 's' && conv800s.value === 48000 && conv800s.text == null, got: conv800s.value + ' ' + conv800s.unit + ' text=' + conv800s.text });
            var savedDUtime = STATE.settings.defaultUnits.time;
            STATE.settings.defaultUnits.time = 's';
            var dur145s = evalCalcExpression('145 min');
            results.push({ expr: '145 min @default s (liczba, nie readable)', pass: dur145s.unit === 's' && dur145s.value === 8700 && dur145s.text == null, got: dur145s.value + ' ' + dur145s.unit });
            STATE.settings.defaultUnits.time = savedDUtime;
            var _parser = (typeof window !== 'undefined' && window.MATM0_PARSER) || null;
            if (_parser && _parser.setTodayForTests) {
                _parser.setTodayForTests(new Date(2026, 6, 1));
                var wdOff = evalCalcExpression('poniedziałek za 3 tygodnie');
                results.push({ expr: 'poniedziałek za 3 tygodnie', pass: /27\.7\.2026.*poniedzia[łl]ek/.test(wdOff.text || ''), got: wdOff.text });
                _parser.setNowForTests(new Date(2026, 6, 1, 12, 0, 0));
                var dayPct = evalCalcExpression('ile % dnia');
                results.push({ expr: 'ile % dnia @ południe', pass: dayPct.unit === '%' && Math.abs(dayPct.value - 50) < 0.5, got: dayPct.value + ' ' + dayPct.unit });
                _parser.clearTodayForTests();
                _parser.clearNowForTests();
            }
            var isoRes = evalCalcExpression('2026-03-15T14:30:00Z');
            results.push({ expr: '2026-03-15T14:30:00Z (ISO Zulu)', pass: isoRes.kind === 'date' && /15\.3\.(2026|26)/.test(isoRes.text || ''), got: isoRes.text });
            STATE.fx.rates = savedFx; STATE.fx.ts = savedFxTs;
            return results;
        }

        function getHelpCoverageReport() {
            return {
                engineering: getMissingHelpCapabilities('engineering'),
                graph: getMissingHelpCapabilities('graph'),
            };
        }

        /* ============================================================
           [EN] Expose minimal API for debugging
           ============================================================ */
        if (typeof window !== 'undefined') {
            window.__matm0 = {
                state: STATE,
                loadFromStorage: loadFromStorage, // [EN] test migracji domyślnych ustawień
                saveSettings: saveSettings,
                fitCalcLayout: fitCalcLayout,
                fitCalcDisplay: fitCalcDisplay,
                rollSeq: _rollSeq, flowOps: _flowOps, numberFlow: numberFlow, helpFoldText: helpFoldText, helpQueryMatch: helpQueryMatch, // [EN] test/result-roll.js
                calcLayoutTune: function() { return window.CALC_LAYOUT_TUNE; },
                getCalcLayoutTune: getCalcLayoutTune,
                reapplyCalcTune: window.reapplyCalcLayoutTune,
                previewCurrentCalcLayout: window.previewCurrentCalcLayout,
                resolveAvailHeight: window.resolveCalcAvailHeight,
                resolveAvailHeightDetail: window.resolveCalcAvailHeightDetail,
                previewDisplayCurve: window.previewCalcDisplayCurve,
                plotDisplayCurve: window.plotCalcDisplayCurve,
                previewKeypadFontCurve: window.previewKeypadFontCurve,
                resolveDisplayBudget: window.resolveCalcDisplayBudget,
                resolveKeypadFontScale: window.resolveKeypadFontScale,
                switchTab: switchTab,
                calcPlaceholderExamples: CALC_PH_EXAMPLES, // bramka: test/placeholder-examples.js
                updateGraph: updateGraph,
                renderConstants: renderConstants,
                renderHistory: renderHistory,
                parseCommandSeries: parseCommandSeries,
                getParserCapabilities: getParserCapabilities,
                getHelpCoverageReport: getHelpCoverageReport,
                runParserSmokeTests: runParserSmokeTests,
                runProjectionSmokeTests: runProjectionSmokeTests,
                runCalcSmokeTests: runCalcSmokeTests,
                evalCalcExpression: evalCalcExpression,
            calcEqualsExprText: _calcEqualsExprText, // tekst wracajacy do pola po = (test readback)
                evalNotepadLines: evalNotepadLines,
                npRecompute: npRecompute,
                npBuildRows: npBuildRows,
                npSyncFontSize: _npSyncFontSize,
                npLayoutState: function() { return { seq: _npLayoutSeq, pending: _npLayoutPending }; }, // [EN] e2e: czekaj na pending===0 zamiast na timeout
                npRunEditorAction: _npRunEditorAction,
                loadFxRates: loadFxRates,
                resolveCalcCurrency: resolveCalcCurrency,
                formatFxMeta: formatFxMeta,
                buildCopyFormats: buildCopyFormats,
                appendToNotepad: appendToNotepad,
                npExport: npExport,
                getLiveHints: function (expr) { var H = window.MATM0_HINT; return H && H.getLiveHints ? H.getLiveHints(expr) : []; },
                fuzzySuggest: function (expr) { var H = window.MATM0_HINT; return H && H.fuzzySuggest ? H.fuzzySuggest(expr) : null; },
                acFilterStdSuggestions: acFilterStdSuggestions,
            };
        }

    })();
