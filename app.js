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
            settings: { defaultCurrency: 'PLN', fxEngine: 'auto', fxBackup: true, onlineQueries: true,
                        /** @type {Record<string, string>} */
                        defaultUnits: { speed: '__auto__', length: '__auto__', mass: '__auto__', volume: '__auto__',
                                      time: '__auto__', area: '__auto__', data: '__auto__', angle: '' },
                        notepadFold: false, // notatnik: zwijaj wyrażenia do wyników (tryb fold)
                        scannerAuto: false, // skaner: „Łap sam” (bez klikania spustu; domyślnie wyłączone od v1.07.87 — tryb hybrydowy)
                        scannerAutoDefaultV2: true, // znacznik jednorazowej migracji domyślnej (patrz loadFromStorage)
                        scannerHints: true, // skaner: obramowania wzorów przez ~1 s po pokazaniu strony
                        scannerSecond: true, // skaner: „Dokładniejszy odczyt” — drugi model (Texo) głosuje przy zdjęciach; nowe pole, bez migracji
                        stepsMode: 'list', // kroki: 'list' | 'player' (odtwarzacz); nowe pole, bez migracji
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
                        calcTextWhileEditing: false, // [EN] v1.07.16: domyślnie false (kursor w rysunku + przytrzymanie/lupka jak w Photomath); true = stuknięcie przełącza na tekst
                        calcTextWhileEditingDefaultV3: true, // znacznik jednorazowej migracji domyślnej (patrz loadState)
                        equalsOpensSteps: false, // [EN] „=” przy zadaniach z krokami: wynik do pola jak w kalkulatorze; true = od razu kroki (dawne zachowanie, v1.06.08)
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
            /** @type {{graph?: any[], engineering?: any[]}} */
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

        // Notatnik (nakładka) — reszta elementów DOM żyje w js/notepad-ui.js
        const npHelpOpen = $('#npHelpOpen');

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
        const settingEqualsSteps = $('#settingEqualsSteps');
        const settingCalcTextEdit = $('#settingCalcTextEdit');
        const settingCurrencyCompactSymbols = $('#settingCurrencyCompactSymbols');
        const settingUnitNames = $('#settingUnitNames');
        const settingUnitSelects = Array.prototype.slice.call(document.querySelectorAll('#settingDefaultUnits select[data-unit-cat]'));
        const settingFxBackup = $('#settingFxBackup');
        const settingFxBackupRow = $('#settingFxBackupRow');
        const settingOnlineQueries = $('#settingOnlineQueries');
        const settingNotepadFold = $('#settingNotepadFold');
        const settingScannerHints = $('#settingScannerHints');
        const settingScannerAuto = $('#settingScannerAuto');
        const settingScannerSecond = $('#settingScannerSecond');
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

        // Help drawer
        const commandHelpClose = $('#commandHelpClose');
        const stepsView = $('#stepsView');
        const commandHelpBackdrop = $('#commandHelpBackdrop');
        const commandHelpDrawer = $('#commandHelpDrawer');
        const commandHelpTitle = $('#commandHelpTitle');
        const helpSearch = $('#helpSearch');
        let activeCommandTarget = 'graph';

        // Komenda canvas & UI (szczegółowe referencje w js/graph-ui.js)
        const graphCommand = $('#graphCommand');
        const graphCommandError = $('#graphCommandError');
        const graphRecentCommands = $('#graphRecentCommands');
        const graphResult = $('#graphResult');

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
            session: 'matm0_session',     // K15: wyrażenie w polu, ostatni widok, pozycja notatki, pola Warsztatu (iOS ubija PWA w tle)
            sessionTry: 'matm0_session_try', // ile razy z rzędu odtwarzanie sesji nie dotrwało do końca
            handbookLast: 'matm0_handbook_last', // Audyt #30: ostatnio czytane hasło/dział w Podręczniku
        };

        // [EN] Ustawiane przez loadFromStorage, gdy jednorazowa migracja domyślnych podniosła opcję.
        //      Musi zostać ZAPISANE, inaczej migracja odpali się znowu i cofnie świadome wyłączenie.
        var _settingsNeedMigrationSave = false;

        // K27 — każdy klucz wczytywany osobno: uszkodzony JSON jednego (np. historii) nie
        // przerywa wczytania notatek i ustawień. Surową wartość odkładamy do
        // „<klucz>_corrupt_<czas>”, bo kolejny zapis nadpisałby ją wartością domyślną.
        var _storageCorruptKeys = [];
        // Najwyżej `keep` najnowszych kopii uszkodzonego klucza — starsze zjadałyby miejsce notatkom (audyt 2026-12-05).
        function _pruneCorrupt(key, keep) {
            var mine = [];
            for (var i = 0; i < localStorage.length; i++) {
                var k = localStorage.key(i);
                if (k && k.indexOf(key + '_corrupt_') === 0) mine.push(k);
            }
            mine.sort(function(a, b) { return Number(b.slice(key.length + 9)) - Number(a.slice(key.length + 9)); });
            mine.slice(keep).forEach(function(k) { localStorage.removeItem(k); });
        }
        /** Odkłada uszkodzony zapis; razem z nim zostają najwyżej 3 kopie (test/e2e/qol-theme-undo.spec.js). Rzuca, gdy brak miejsca. */
        function _keepCorrupt(key, raw) {
            _pruneCorrupt(key, 2);
            localStorage.setItem(key + '_corrupt_' + Date.now(), raw);
        }
        function _loadStoredJSON(key, apply, onFail) {
            var raw = null;
            try { raw = localStorage.getItem(key); } catch (e) { return; }
            if (raw == null || raw === '') return;
            try {
                apply(JSON.parse(raw));
            } catch (e) {
                try { _keepCorrupt(key, raw); } catch (e2) {}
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
            var npLoad = _getNotepadUI();
            if (npLoad) npLoad.loadStorage(_loadStoredJSON);
            _loadStoredJSON(STORAGE_KEYS.settings, function(stObj) {
                if (stObj && typeof stObj === 'object') {
                    if (stObj.defaultCurrency) STATE.settings.defaultCurrency = String(stObj.defaultCurrency).toUpperCase();
                    if (stObj.fxEngine) STATE.settings.fxEngine = stObj.fxEngine;
                    if (typeof stObj.fxBackup === 'boolean') STATE.settings.fxBackup = stObj.fxBackup;
                    if (typeof stObj.onlineQueries === 'boolean') STATE.settings.onlineQueries = stObj.onlineQueries;
                    if (typeof stObj.notepadFold === 'boolean') STATE.settings.notepadFold = stObj.notepadFold;
                    if (typeof stObj.scannerAuto === 'boolean') STATE.settings.scannerAuto = stObj.scannerAuto;
                    // Migracja (v1.07.87): domyślnie tryb hybrydowy (lekki celownik + spust), „Łap sam” bez klikania opcjonalne w ⚙️.
                    if (stObj.scannerAutoDefaultV2 !== true) {
                        STATE.settings.scannerAuto = false;
                        _settingsNeedMigrationSave = true;
                    }
                    if (typeof stObj.scannerHints === 'boolean') STATE.settings.scannerHints = stObj.scannerHints;
                    if (typeof stObj.scannerSecond === 'boolean') STATE.settings.scannerSecond = stObj.scannerSecond;
                    if (stObj.stepDetails === 'collapsed' || stObj.stepDetails === 'expanded') STATE.settings.stepDetails = stObj.stepDetails;
                    if (stObj.stepsMode === 'list' || stObj.stepsMode === 'player') STATE.settings.stepsMode = stObj.stepsMode;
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
                    if (typeof stObj.equalsOpensSteps === 'boolean') STATE.settings.equalsOpensSteps = stObj.equalsOpensSteps;
                    if (typeof stObj.calcTextWhileEditing === 'boolean') STATE.settings.calcTextWhileEditing = stObj.calcTextWhileEditing;
                    // [EN] Migracja v1.07.16: kursor w rysunku + lupka domyślnie ON (calcTextWhileEditing=false); stare true z v1.07.14 cofamy raz
                    if (stObj.calcTextWhileEditingDefaultV3 !== true) {
                        STATE.settings.calcTextWhileEditing = false;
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
                return true;
            } catch (e) {
                showToast('Brak miejsca na stałe', 'error');
                return false;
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
        // Kalkulator: dół ekranu to klawisze i narzędzia, więc dymek siada na górnym pasku. Notatnik, wykres na pełnym ekranie i Ustawienia zostają przy dole.
        function _toastAtTop() {
            var b = document.body.classList;
            return STATE.activeTab === 'calculator' && !b.contains('notepad-open') && !b.contains('graph-fs-open') && !b.contains('settings-open');
        }
        function _positionToast() {
            if (!toast) return;
            var vv = window.visualViewport;
            var viewportWidth = vv ? vv.width : window.innerWidth;
            toast.style.left = ''; toast.style.maxWidth = '';
            if (toast.hasAttribute('data-top')) {
                toast.style.top = ''; toast.style.bottom = '';
                // Telefon: dymek z „Cofnij” mieści się na lewo od przycisków nagłówka (motyw, Ustawienia), żeby nie przejmował ich stuknięć.
                var firstBtn = viewportWidth < 640 && toast.classList.contains('has-action')
                    && Array.from(document.querySelectorAll('.header-actions > button')).find(function(b) { return b.getBoundingClientRect().width > 0; });
                if (firstBtn) {
                    var room = Math.max(202, firstBtn.getBoundingClientRect().left);
                    toast.style.left = room / 2 + 'px';
                    toast.style.maxWidth = (room - 12) + 'px';
                }
                return;
            }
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
        // Zmiana ekranu przy widocznym dymku: staje na nowym miejscu od razu, a „Cofnij” dalej działa.
        function _toastFollow() {
            if (!toast || !toast.classList.contains('show')) return;
            // [EN] rada o klawiszach dotyczy tylko ekranu z klawiszami: na innym znika, zamiast iść za użytkownikiem
            if (toast.classList.contains('is-key-tip') && !_toastAtTop()) { clearTimeout(toastTimer); _clearToastMorph(); toast.classList.remove('show'); return; }
            if (toast.hasAttribute('data-top') === _toastAtTop()) return;
            _clearToastMorph();
            toast.style.transition = 'none';
            toast.toggleAttribute('data-top', _toastAtTop());
            _positionToast();
            void toast.offsetWidth;
            toast.style.transition = '';
        }
        if (typeof MutationObserver === 'function') new MutationObserver(_toastFollow).observe(document.body, { attributes: true, attributeFilter: ['class'] }); // Notatnik, Ustawienia, wykres na pełnym ekranie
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
        var toastMorphTimer = null;
        var toastMorphAnim = null;
        function _clearToastMorph() {
            if (toastMorphTimer) { clearTimeout(toastMorphTimer); toastMorphTimer = null; }
            if (toastMorphAnim) { try { toastMorphAnim.cancel(); } catch (_) {} toastMorphAnim = null; }
            toast.style.width = ''; toast.style.transition = ''; toast.classList.remove('is-morphing');
        }
        function showToast(message, type, opts) {
            if (toastTimer) clearTimeout(toastTimer);
            var wasShown = toast.classList.contains('show');
            var canMorph = wasShown && !_isReducedMotion();
            var oldW = canMorph ? toast.getBoundingClientRect().width : 0;
            _clearToastMorph();
            toast.className = 'toast ' + (type || '');
            toast.toggleAttribute('data-top', _toastAtTop());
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
                    _clearToastMorph();
                    toast.classList.remove('show');
                    opts.onAction();
                }, { once: true });
                toast.appendChild(actBtn);
                toast.classList.add('has-action');
            }
            if (canMorph && oldW) {
                toast.classList.add('show');
                _positionToast();
                var rect = toast.getBoundingClientRect(), newW = rect.width;
                if (newW && Math.abs(newW - oldW) >= 2 && rect.height <= 56) {
                    var toastDur = Math.max(80, Math.min(800, Math.round(_nfMs(toast) * 0.42)));
                    // [EN] GPU clip-path reveal (0 Layout/Paint w locie zamiast animacji width)
                    if (newW > oldW && !_isReducedMotion() && typeof toast.animate === 'function') {
                        var dw2 = ((newW - oldW) / 2).toFixed(1);
                        toastMorphAnim = toast.animate(
                            [
                                { clipPath: 'inset(0 ' + dw2 + 'px 0 ' + dw2 + 'px round 999px)' },
                                { clipPath: 'inset(0 0 0 0 round 999px)' }
                            ],
                            { duration: toastDur, easing: _NF_EASE, composite: 'replace' }
                        );
                    }
                    msgSpan.classList.add('is-swap');
                    toastMorphTimer = setTimeout(function() {
                        _clearToastMorph();
                        msgSpan.classList.remove('is-swap');
                    }, toastDur + 30);
                }
            } else {
                // [EN] Force reflow to restart animation; bez przejścia, żeby po zmianie krawędzi (góra/dół) dymek nie jechał przez cały ekran
                toast.style.transition = 'none';
                void toast.offsetWidth;
                toast.style.transition = '';
                toast.classList.add('show');
                _positionToast();
            }
            toastTimer = setTimeout(function() {
                _clearToastMorph();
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
        var _prefersReducedMotionMQ = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;
        function _isReducedMotion() { return !!(_prefersReducedMotionMQ && _prefersReducedMotionMQ.matches); }
        function _smoothOrAuto() { return _isReducedMotion() ? 'auto' : 'smooth'; } // [EN] audyt R17: przewijanie bez animacji przy „ogranicz ruch”
        function hapticTap(pattern) {
            if (_isReducedMotion()) return;
            if (navigator.vibrate) {
                navigator.vibrate(pattern == null ? 15 : pattern);
            }
        }

        // [EN] Fallback płynnego akordeonu <details> dla WebKit/Safari (brak interpolate-size: allow-keywords)
        (function _initDetailsAccordionFallback() {
            if (typeof CSS !== 'undefined' && typeof CSS.supports === 'function' && CSS.supports('interpolate-size', 'allow-keywords')) return;
            document.addEventListener('click', function(e) {
                var target = /** @type {Element} */ (e.target);
                if (!target || !target.closest) return;
                var summary = target.closest('details.command-panel > summary, details.section-panel > summary');
                if (!summary) return;
                var det = /** @type {HTMLDetailsElement & {_detAnim?: Animation}} */ (summary.parentElement);
                if (!det || det.tagName !== 'DETAILS' || typeof det.animate !== 'function' || _isReducedMotion()) return;
                e.preventDefault();
                if (det._detAnim) {
                    try { det._detAnim.cancel(); } catch (_) {}
                    det._detAnim = null;
                }
                var cs = getComputedStyle(det);
                var startH = det.getBoundingClientRect().height;
                var closedH = summary.getBoundingClientRect().height
                    + (parseFloat(cs.borderTopWidth) || 0)
                    + (parseFloat(cs.borderBottomWidth) || 0)
                    + (parseFloat(cs.paddingTop) || 0);
                var opening = !det.open;
                if (opening) {
                    det.open = true;
                    var endH = det.getBoundingClientRect().height;
                    if (Math.abs(endH - startH) < 2) return;
                    det.style.overflow = 'hidden';
                    var openAnim = det.animate(
                        [{ height: startH.toFixed(1) + 'px' }, { height: endH.toFixed(1) + 'px' }],
                        { duration: 220, easing: 'cubic-bezier(0.23, 1, 0.32, 1)' }
                    );
                    det._detAnim = openAnim;
                    var finishOpen = function() {
                        if (det._detAnim === openAnim) { det._detAnim = null; det.style.overflow = ''; }
                    };
                    openAnim.onfinish = finishOpen;
                    openAnim.oncancel = finishOpen;
                } else {
                    if (Math.abs(startH - closedH) < 2) { det.open = false; return; }
                    det.style.overflow = 'hidden';
                    var closeAnim = det.animate(
                        [{ height: startH.toFixed(1) + 'px' }, { height: closedH.toFixed(1) + 'px' }],
                        { duration: 180, easing: 'cubic-bezier(0.23, 1, 0.32, 1)' }
                    );
                    det._detAnim = closeAnim;
                    closeAnim.onfinish = function() {
                        if (det._detAnim !== closeAnim) return;
                        det._detAnim = null;
                        det.open = false;
                        det.style.overflow = '';
                    };
                    closeAnim.oncancel = function() {
                        if (det._detAnim === closeAnim) { det._detAnim = null; det.style.overflow = ''; }
                    };
                }
            });
        })();

        /* ============================================================
           [EN] Tryb ciemny. Atrybut [data-theme="dark"] na <html> ustawia już
           wczesny skrypt inline w <head> (anty-FOUC) — tu tylko: synchronizacja
           ikony przycisku, przełączanie, zapis wyboru i kolor paska przeglądarki.
           Klucz 'matm0_theme': 'dark' | 'light' | brak = auto (śledzi system).
           ============================================================ */
        var THEME_PREF_KEY = 'matm0_theme';
        var THEME_META_COLOR = { light: '#ffffff', dark: '#101217' };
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
            if (typeof refreshGraphThemeColors === 'function') refreshGraphThemeColors();
            if (typeof STATE !== 'undefined' && STATE && STATE.activeTab === 'komenda') {
                try {
                    var gTheme = _getGraphUI();
                    if (gTheme) gTheme.redrawOnThemeChange();
                } catch (e) {}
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

        /** @returns {Promise<void>} */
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
                } else if (ch === '&') out += '&amp;';
                else if (ch === '<') out += '&lt;';
                else if (ch === '>') out += '&gt;';
                else if (ch === '"') out += '&quot;';
                else if (ch === "'") out += '&#39;';
                else out += ch;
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
        function _appendAnimatedDigits(parent, text, keep) { // keep(i): znak zostaje (TextFlow dowiezie go FLIP-em), bez animacji wejścia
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
                span.className = keep && keep(i) ? 'tf-ch' : 'calc-result-new'; // [EN] jeden span na cyfrę — Samsung-style
                span.setAttribute('data-tf-i', String(i));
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
        var _ROLL_MS = 340; // [EN] domyślna baza (= --nf-base-ms w styles.css)
        var _NF_EASE = 'cubic-bezier(0.22, 1, 0.36, 1)';
        var _NF_BRIDGE = (typeof window !== 'undefined' && window.MATM0_NF) || null;
        // [EN] Jedno źródło czasu dla JS (WAAPI FLIP, flowWidth, _markResultAnim) z CSS --nf-base-ms / --nf-speed.
        // Bezpiecznie ścięte do [80, 1200] ms: suwak prędkości nigdy nie rozjedzie ani nie zawiesi animacji.
        function _nfMs(el) {
            if (_NF_BRIDGE && typeof _NF_BRIDGE.readMs === 'function') {
                return Math.min(1200, _NF_BRIDGE.readMs(el, _ROLL_MS));
            }
            return _ROLL_MS;
        }
        function _rollSeq(from, to, dir) { // [EN] cyfry mijane po drodze, góra→dół kolumny
            var steps = [], d = from;
            while (d !== to && steps.length < 10) { steps.push(d); d = (d + dir + 10) % 10; }
            return dir > 0 ? steps : steps.reverse();
        }
        function _flowNum(core) { // [EN] wartość wiodącej liczby (kierunek toczenia) albo NaN
            var m = /^[−-]?\d+(?:[.,]\d+)?/.exec(core);
            return m ? parseFloat(m[0].replace('−', '-').replace(',', '.')) : NaN;
        }
        var _NF_SINGLE = /^([^0-9−+-]*)([−+-]?)(\d+)(?:([.,])(\d+))?([^0-9]*)$/;
        var _NF_MATH_SYM = /[√∛∜π∞∑∫∏/()^]/;
        // [EN] ops[i] dla i-tego znaku `next` bez białych: 'keep' | 'new' | cyfra startowa (toczenie).
        // keys[i]: stabilny klucz semantyczny znaku (i0..iN od prawej, dec, f0..fN od lewej, sign, pre, suf) dla poziomego FLIP-a.
        // null = brak cyfr albo niekompatybilny układ wieloliczbowy / skok na wynik symboliczny (√3 ↔ liczba).
        function _flowOps(prev, next) {
            var pc = String(prev).replace(/\s/g, ''), nc = String(next).replace(/\s/g, '');
            var ops = [], keys = [], ghosts = [], firstRoll = null;
            var pm = _NF_SINGLE.exec(pc), nm = _NF_SINGLE.exec(nc);
            if (pm && nm) {
                var pPre = pm[1], pSign = pm[2], pInt = pm[3], pSep = pm[4] || '', pFrac = pm[5] || '', pSuf = pm[6];
                var nPre = nm[1], nSign = nm[2], nInt = nm[3], nSep = nm[4] || '', nFrac = nm[5] || '', nSuf = nm[6];
                // [EN] Skok między zwykłą liczbą a wynikiem symbolicznym (978 ↔ √3) nie toczy cyfr na przełaj.
                if (pPre !== nPre && (_NF_MATH_SYM.test(pPre) || _NF_MATH_SYM.test(nPre))) return null;
                if (pPre && !nPre) ghosts.push({ at: ops.length, text: pPre, side: 'lead' });
                for (var j = 0; j < nPre.length; j++) {
                    ops.push(pPre === nPre || (j < pPre.length && pPre.slice(0, j + 1) === nPre.slice(0, j + 1)) ? 'keep' : 'new');
                    keys.push('pre' + j);
                }
                var leadIntGhost = pInt.length > nInt.length ? pInt.slice(0, pInt.length - nInt.length) : '';
                if (pSign && !nSign) {
                    ghosts.push({ at: ops.length, text: pSign + leadIntGhost, side: 'lead' });
                    leadIntGhost = '';
                }
                var signAt = ops.length;
                if (nSign) { ops.push(pSign === nSign ? 'keep' : 'new'); keys.push('sign'); }
                // [EN] Gdy znak zostaje lub wchodzi (−26 000 → −6 000, 19 000 → −1 000), duch nadmiarowej cyfry idzie
                //      PRZED znak, żeby z direction:rtl nie przykrył minusa.
                if (leadIntGhost) ghosts.push({ at: nSign ? signAt : ops.length, text: leadIntGhost, side: 'lead' });
                for (var j2 = 0; j2 < nInt.length; j2++) {
                    var idx = j2 - (nInt.length - pInt.length);
                    if (idx < 0 || idx >= pInt.length) ops.push('new');
                    else if (pInt.charAt(idx) === nInt.charAt(j2)) ops.push('keep');
                    else { ops.push(+pInt.charAt(idx)); if (firstRoll === null) firstRoll = [+pInt.charAt(idx), +nInt.charAt(j2)]; }
                    keys.push('i' + (nInt.length - 1 - j2));
                }
                if (pSep && !nSep) ghosts.push({ at: ops.length, text: pSep + pFrac, side: 'trail' });
                if (nSep) { ops.push(pSep === nSep ? 'keep' : 'new'); keys.push('dec'); }
                if (nFrac) {
                    if (pSep && pFrac.length > nFrac.length) ghosts.push({ at: ops.length + nFrac.length, text: pFrac.slice(nFrac.length), side: 'trail' });
                    for (var jf = 0; jf < nFrac.length; jf++) {
                        if (!pSep || jf >= pFrac.length) ops.push('new');
                        else if (pFrac.charAt(jf) === nFrac.charAt(jf)) ops.push('keep');
                        else { ops.push(+pFrac.charAt(jf)); if (firstRoll === null) firstRoll = [+pFrac.charAt(jf), +nFrac.charAt(jf)]; }
                        keys.push('f' + jf);
                    }
                }
                if (pSuf && !nSuf) ghosts.push({ at: ops.length, text: pSuf, side: 'trail' });
                for (var js = 0; js < nSuf.length; js++) {
                    ops.push(pSuf === nSuf || (js < pSuf.length && pSuf.slice(0, js + 1) === nSuf.slice(0, js + 1)) ? 'keep' : 'new');
                    keys.push('suf' + js);
                }
                var vpS = (pSign === '−' || pSign === '-' ? -1 : 1) * parseFloat(pInt + (pFrac ? '.' + pFrac : ''));
                var vnS = (nSign === '−' || nSign === '-' ? -1 : 1) * parseFloat(nInt + (nFrac ? '.' + nFrac : ''));
                var dirS = (isFinite(vpS) && isFinite(vnS) && vpS !== vnS) ? (vnS > vpS ? 1 : -1)
                    : (firstRoll && (firstRoll[1] < firstRoll[0]) !== (nSign === '−' || nSign === '-') ? -1 : 1);
                return { ops: ops, keys: keys, dir: dirS, ghosts: ghosts };
            }
            var pt = pc.match(/\d+|\D+/g) || [], nt = nc.match(/\d+|\D+/g) || [];
            if (!pt.length || pt.length !== nt.length) return null;
            for (var t = 0; t < nt.length; t++) {
                var a = pt[t], b = nt[t], isNum = /\d/.test(b.charAt(0));
                if (isNum !== /\d/.test(a.charAt(0))) return null;
                var leftAlign = isNum && t > 0 && /,$/.test(nt[t - 1]); // [EN] cyfry po przecinku
                if (isNum && a.length > b.length) { // [EN] cyfry bez pary w nowym wyniku gasną (1 000 → 999)
                    ghosts.push(leftAlign ? { at: ops.length + b.length, text: a.slice(b.length), side: 'trail' }
                        : { at: ops.length, text: a.slice(0, a.length - b.length), side: 'lead' });
                }
                for (var jt = 0; jt < b.length; jt++) {
                    if (!isNum) {
                        ops.push(a === b || (jt < a.length && a.slice(0, jt + 1) === b.slice(0, jt + 1)) ? 'keep' : 'new');
                        keys.push('t' + t + 'c' + jt);
                        continue;
                    }
                    var i = leftAlign ? jt : jt - (b.length - a.length);
                    if (i < 0 || i >= a.length) ops.push('new');
                    else if (a.charAt(i) === b.charAt(jt)) ops.push('keep');
                    else { ops.push(+a.charAt(i)); if (firstRoll === null) firstRoll = [+a.charAt(i), +b.charAt(jt)]; }
                    keys.push('t' + t + (leftAlign ? 'f' + jt : 'i' + (b.length - 1 - jt)));
                }
            }
            var vp = _flowNum(pc), vn = _flowNum(nc), dir;
            // biome-ignore lint/suspicious/noSelfCompare: x === x to celowy test „nie NaN”
            if (vp === vp && vn === vn && vp !== vn) dir = vn > vp ? 1 : -1;
            else dir = firstRoll && (firstRoll[1] < firstRoll[0]) !== /^[−-]/.test(nc) ? -1 : 1;
            return { ops: ops, keys: keys, dir: dir, ghosts: ghosts };
        }
        // [EN] Wychodzący znak: pusty span (nie zmienia textContent), tekst rysuje ::before i gaśnie w kierunku toczenia.
        function _flowGhost(parent, text, side, dir) {
            var g = document.createElement('span');
            g.className = 'nf-ghost nf-ghost--' + side;
            g.setAttribute('aria-hidden', 'true');
            g.dataset.ghost = text;
            if (dir) g.style.setProperty('--nf-ghost-y', dir > 0 ? '-0.32em' : '0.32em');
            parent.appendChild(g);
        }
        function _flowAppendText(el, plain) { el.appendChild(document.createTextNode(plain)); }
        function _flowSpaceNode(ch, prevCh, nextCh, key, useTight) {
            var sep = document.createElement('span');
            if (useTight) {
                sep.className = (ch === '\u00a0' ? 'num-grp-sep' : ((prevCh === '=' || nextCh === '=') ? 'eq-sep' : 'txt-sep')) + ' nf-ch';
                if (ch === '\u00a0') sep.innerHTML = '\u00a0'; else sep.textContent = ch;
            } else {
                sep.className = 'nf-ch';
                sep.textContent = ch;
            }
            if (key) sep.dataset.nfK = key;
            return sep;
        }
        function _renderFlow(el, prev, next, markup) {
            var f = _flowOps(prev, next);
            if (!f) return false;
            var useTight = !markup || markup === _appendResultMarkup;
            var hasNL = prev.indexOf('\n') >= 0 || next.indexOf('\n') >= 0;
            var canFlip = !hasNL && typeof el.animate === 'function' && el.isConnected && !(_reduceMotion && _reduceMotion.matches);
            // 1. READ (przed zmianą DOM): zapamiętaj pozycje X/Y każdej cyfry, spacji, znaku i sąsiadów (≈)
            var oldRects = null, approxBefore = null;
            if (canFlip) {
                oldRects = new Map();
                el.querySelectorAll('[data-nf-k]').forEach(function(n) {
                    oldRects.set(n.dataset.nfK, n.getBoundingClientRect());
                });
                if (el === calcResult && calcApprox && !calcApprox.hidden) {
                    approxBefore = calcApprox.getBoundingClientRect();
                }
            }
            // 2. WRITE (jedna zmiana DOM): każdy znak dostaje stabilny data-nf-k bez ruszania textContent
            el.textContent = '';
            var ci = 0, gi = 0, spIdx = 0, rolled = false, entered = false;
            var enterY = f.dir > 0 ? '0.34em' : '-0.34em';
            function ghostsAt(at) {
                while (gi < f.ghosts.length && f.ghosts[gi].at === at) { _flowGhost(el, f.ghosts[gi].text, f.ghosts[gi].side, f.dir); gi++; }
            }
            for (var k = 0; k < next.length; k++) {
                var ch = next.charAt(k);
                if (ch === '\n') { el.appendChild(document.createTextNode('\n')); continue; }
                if (/\s/.test(ch)) {
                    var nextKey = ci < f.keys.length ? f.keys[ci] : '';
                    var spKey = /^i(\d+)$/.test(nextKey) ? ('s' + (parseInt(nextKey.slice(1), 10) + 1)) : ('sp' + (spIdx++));
                    var prevCh = k > 0 ? next.charAt(k - 1) : '', nextCh = k < next.length - 1 ? next.charAt(k + 1) : '';
                    el.appendChild(_flowSpaceNode(ch, prevCh, nextCh, spKey, useTight));
                    continue;
                }
                ghostsAt(ci);
                var op = f.ops[ci], key = f.keys[ci];
                ci++;
                if (op === 'keep') {
                    var ks = document.createElement('span');
                    ks.className = 'nf-ch';
                    ks.dataset.nfK = key;
                    ks.textContent = ch;
                    el.appendChild(ks);
                    continue;
                }
                if (op === 'new') {
                    var ns = document.createElement('span');
                    var isLead = key === 'sign' || key.indexOf('pre') === 0 || key.charAt(0) === 'i';
                    ns.className = 'calc-result-new nf-enter ' + (isLead ? 'nf-enter--lead' : 'nf-enter--trail');
                    ns.style.setProperty('--nf-enter-y', enterY);
                    ns.dataset.nfK = key;
                    ns.textContent = ch;
                    el.appendChild(ns);
                    entered = true;
                    continue;
                }
                var seq = _rollSeq(op, +ch, f.dir);
                var outer = document.createElement('span');
                outer.className = 'calc-result-new calc-roll' + (f.dir > 0 ? ' calc-roll--up' : ' calc-roll--down');
                outer.dataset.nfK = key;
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
            var ms = _nfMs(el);
            // 3. READ + 4. ANIMATE (composite-only WAAPI FLIP, przerywalny przez composite: 'accumulate')
            var delayedTrail = false;
            if (canFlip) {
                var moveTiming = { duration: Math.round(ms * 0.95), easing: _NF_EASE, composite: 'accumulate' };
                var intShiftLeft = 0;
                if (oldRects && oldRects.size) {
                    var moves = [];
                    el.querySelectorAll('[data-nf-k]').forEach(function(n) {
                        var pr = oldRects.get(n.dataset.nfK);
                        if (!pr) return;
                        var nr = n.getBoundingClientRect();
                        var dx = pr.left - nr.left;
                        if (n.dataset.nfK === 'i0' && dx > intShiftLeft) intShiftLeft = dx;
                        if (Math.abs(dx) >= 0.5) moves.push([n, dx]);
                    });
                    for (var mi = 0; mi < moves.length; mi++) {
                        moves[mi][0].animate(
                            [{ transform: 'translate3d(' + moves[mi][1].toFixed(2) + 'px,0,0)' }, { transform: 'translate3d(0,0,0)' }],
                            moveTiming
                        );
                    }
                }
                // [EN] Gdy część całkowita odjeżdża w lewo pod nowy ułamek/jednostkę (641 290 → 106 881,666667),
                //      nowe znaki z prawej czekają chwilę z opacity:0, aż zrobi się dla nich puste miejsce.
                if (intShiftLeft > 12) {
                    el.querySelectorAll('.nf-enter--trail').forEach(function(tn) {
                        tn.classList.add('nf-enter--delay');
                        delayedTrail = true;
                    });
                }
                if (approxBefore && calcApprox && !calcApprox.hidden) {
                    var approxDx = approxBefore.left - calcApprox.getBoundingClientRect().left;
                    if (Math.abs(approxDx) >= 0.5) {
                        if (calcApprox._nfApproxAnim) { try { calcApprox._nfApproxAnim.cancel(); } catch (_) {} }
                        calcApprox._nfApproxAnim = calcApprox.animate(
                            [{ transform: 'translate3d(' + approxDx.toFixed(2) + 'px,0,0)' }, { transform: 'translate3d(0,0,0)' }],
                            { duration: moveTiming.duration, easing: moveTiming.easing, composite: 'replace' }
                        );
                    }
                }
            }
            if ((rolled || entered) && el === calcResult) _markResultAnim(Math.round(ms * (delayedTrail ? 1.08 : 1)) + 40);
            return true;
        }
        // [EN] number-flow dla dowolnego elementu z liczbą (licznik, suma, chipy Notatnika):
        //      używa oficjalnego <number-flow> (js/vendor/number-flow.js + js/nf-bridge.js) dla pojedynczych liczb,
        //      z fallbackiem na _renderFlow/statyczny zapis dla dat i wyrażeń nieliczbowych. textContent zawsze = `next`.
        function numberFlow(el, next, markup, prevW) {
            if (!el) return;
            next = String(next == null ? '' : next);
            var prev = el.textContent;
            var first = !el.hasAttribute('data-nf');
            el.setAttribute('data-nf', '');
            if (prev === next && !first) return;
            var oldW = prevW != null ? prevW : (!first && el.hasAttribute('data-nf-w') ? el.getBoundingClientRect().width : 0);
            // [EN] setki cyfr (1000! w Notatniku) to zwykły tekst: element na każdą cyfrę blokował ekran na sekundy, a dymek i tak je ucina
            var tooLong = Math.max(prev.length, next.length) > 120;
            var usedOfficial = !tooLong && _NF_BRIDGE && _NF_BRIDGE.sync(el, next, { animate: !first && !!prev, prevText: prev });
            if (!usedOfficial) {
                if (tooLong) el.textContent = next;
                else if (first || !prev || !_renderFlow(el, prev, next, markup || _flowAppendText)) {
                    el.textContent = '';
                    (markup || _flowAppendText)(el, next);
                }
            }
            if (oldW) flowWidth(el, oldW);
        }
        // [EN] Płynna szerokość pigułki bez animowania `width` (0 Layout w locie, 0 wymuszonego reflow):
        //      przy poszerzaniu odkrywamy krawędź przez WAAPI `clip-path: inset(...)` (GPU), a cyfry toczy <number-flow>.
        var _reduceMotion = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;
        function flowWidth(el, oldW, ms) { // ms: ile zostało (kontynuacja przerwanej animacji)
            if (!el || !oldW || (_reduceMotion && _reduceMotion.matches)) return;
            if (el._nfWAnim) { try { el._nfWAnim.cancel(); } catch (_) {} el._nfWAnim = null; }
            var newW = el.getBoundingClientRect().width;
            var dw = newW - oldW;
            if (!newW || dw < 1 || typeof el.animate !== 'function') return;
            var baseMs = _nfMs(el);
            var dur = ms != null ? ms : Math.round(baseMs * 0.85);
            var centered = el.classList && el.classList.contains('history-count');
            var fromClip = centered
                ? ('inset(0 ' + (dw / 2).toFixed(1) + 'px 0 ' + (dw / 2).toFixed(1) + 'px round 999px)')
                : ('inset(0 0 0 ' + dw.toFixed(1) + 'px round 999px)');
            var anim = el.animate(
                [{ clipPath: fromClip }, { clipPath: 'inset(0 0 0 0 round 999px)' }],
                { duration: dur, easing: _NF_EASE, composite: 'replace' }
            );
            el._nfWAnim = anim;
            anim.finished.then(function() { if (el._nfWAnim === anim) el._nfWAnim = null; }, function() {});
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
            var skip = NO_HAPTIC.some(function(sel) { return !!(/** @type {Element} */ (e.target)).closest(sel); });
            if (skip) return;

            /* Sprawdź czy element w ogóle powinien wibrować */
            if (!(/** @type {Element} */ (e.target)).closest('button, .history-item, .calc-result, input[type="button"]')) return;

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
        function _ensureCalcBtnGlow(btn) {
            var glow = btn._calcGlowEl;
            if (glow && glow.parentNode === btn) return glow;
            glow = document.createElement('span');
            glow.className = 'calc-btn-glow';
            glow.setAttribute('aria-hidden', 'true');
            if (btn.classList.contains('calc-btn--equals')) glow.dataset.kind = 'equals';
            else if (btn.classList.contains('calc-btn--operator')) glow.dataset.kind = 'operator';
            else if (btn.classList.contains('clear') || btn.classList.contains('calc-btn--clear')) glow.dataset.kind = 'clear';
            else if (btn.classList.contains('calc-btn--fn')) glow.dataset.kind = 'fn';
            btn.appendChild(glow);
            btn._calcGlowEl = glow;
            return glow;
        }
        function _spawnCalcBtnGlow(btn, clientX, clientY, rect) {
            if (!btn || (_reduceMotion && _reduceMotion.matches)) return;
            var r = rect || btn.getBoundingClientRect();
            if (r.width < 4 || r.height < 4) return;
            var glow = _ensureCalcBtnGlow(btn);
            if (typeof glow.animate !== 'function') return;
            var dx = Math.round((clientX - r.left) * 10) / 10;
            var dy = Math.round((clientY - r.top) * 10) / 10;
            if (glow._calcGlowAnim) {
                try { glow._calcGlowAnim.cancel(); } catch (err) {}
            }
            glow._calcGlowAnim = glow.animate([
                { transform: 'translate3d(' + dx + 'px,' + dy + 'px,0) scale(0.12)', opacity: 0.9 },
                { transform: 'translate3d(' + dx + 'px,' + dy + 'px,0) scale(2.8)', opacity: 0 }
            ], { duration: 380, easing: 'cubic-bezier(0.2, 0.85, 0.3, 1)', fill: 'none' });
        }
        function _bindCalcBtnPressFeedback(grid) {
            if (!grid || grid.dataset.pressFxBound) return;
            grid.dataset.pressFxBound = '1';
            // [EN] Pre-mount glow spans once so taps never append/remove DOM nodes or allocate CALayers mid-spin
            if (!(_reduceMotion && _reduceMotion.matches)) {
                var btns = grid.querySelectorAll('.calc-btn');
                for (var i = 0; i < btns.length; i++) _ensureCalcBtnGlow(btns[i]);
            }
            grid.addEventListener('pointerdown', function(e) {
                if (e.button !== undefined && e.button !== 0) return;
                var btn = e.target.closest('.calc-btn');
                if (!btn || !grid.contains(btn)) return;
                // [EN] Read button rect BEFORE toggling .is-pressed so we never force a synchronous UpdateLayoutTree
                var rect = (_reduceMotion && _reduceMotion.matches) ? null : btn.getBoundingClientRect();
                _clearCalcBtnPress();
                _pressedCalcBtn = btn;
                _setCalcBtnPressed(btn, true);
                _spawnCalcBtnGlow(btn, e.clientX, e.clientY, rect);
            }, { passive: true });
            ['pointerup', 'pointercancel'].forEach(function(ev) {
                grid.addEventListener(ev, _clearCalcBtnPress, { passive: true });
            });
            document.addEventListener('pointerup', _clearCalcBtnPress, { passive: true }); // [EN] release poza gridem
        }

        /* ============================================================
           [EN] Tab Navigation
           ============================================================ */
        var _switchGraphTimer = 0;
        function switchTab(tabName) {
            if (tabName !== 'komenda') { var gFs = _getGraphUI(); if (gFs) gFs.exitFsIfActive(); }
            // [EN] Gdyby user wskoczył w inną zakładkę zanim tło się dogrzało — domknij resztę
            // kawałków OD RAZU (flush), żeby zakładka była kompletna; każde zadanie i tak raz.
            if (tabName !== 'calculator') flushDeferredInit();
            STATE.activeTab = tabName;
            _toastFollow();
            var titles = {
                calculator: 'Kalkulator — Smart Kalkulator',
                komenda:    'Wykresy i komendy — Smart Kalkulator',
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
                clearTimeout(_switchGraphTimer);
                _switchGraphTimer = setTimeout(function() { _switchGraphTimer = 0; updateGraph(); }, 50);
            }
            if (tabName === 'constants') {
                renderConstants();
            }
            if (tabName === 'podrecznik' && hbView) {
                if (!_hbRestored) _hbRestoreLast();
                if (!hbView.firstChild || (_hbStack[_hbStack.length - 1].fromSteps && !_hbStepsValid())) _hbRender(null); // [EN] kroki już nieaktualne: bez „Wróć do kroków”
            }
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
                document.body.classList.remove('calc-landscape-split');
            }
        }

        tabBtns.forEach(function(btn) {
            btn.addEventListener('click', function() {
                var target = btn.getAttribute('data-tab');
                if (target === 'podrecznik' && STATE.activeTab === 'podrecznik') {
                    _hbResetHome();
                    return;
                }
                switchTab(target);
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
                inline: 'center', // [EN] jak scroll-snap-align w styles.css; „nearest” stawało obok punktu przyciągania i pasek dociągał się do sąsiada, ucinając aktywną
                block: 'nearest',
                behavior: smooth && !_isReducedMotion() ? 'smooth' : 'auto',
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
            var kc = /** @type {HTMLDetailsElement|null} */ (document.getElementById('komendaInputCard'));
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
            if (headerGripEl) headerGripEl.setAttribute('aria-expanded', on ? 'false' : 'true');
            _headerAnimating = true;
            if (STATE.activeTab === 'calculator') {
                requestAnimationFrame(function() {
                    _calcBtnScale = 1;
                    fitCalcLayout();
                    fitCalcDisplay();
                });
            }
            clearTimeout(_headerAnimTimer);
            _headerAnimTimer = setTimeout(function() {
                _headerAnimating = false;
            }, 180);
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
                var btnAria = { AC: 'Wyczyść wszystko', '()': 'Nawias', '%': 'Procent', '÷': 'Dzielenie', '×': 'Mnożenie', '−': 'Minus', '+': 'Plus', '.': 'Przecinek dziesiętny', '⌫': 'Usuń znak', '=': 'Wynik' };
                calcButtons.forEach(function(row) {
                    for (var i = 0; i < row.length; i += 2) {
                        var btn = document.createElement('button');
                        btn.type = 'button';
                        btn.className = 'calc-btn calc-btn--' + row[i + 1];
                        btn.textContent = row[i] === '.' ? ',' : row[i];
                        btn.setAttribute('data-action', row[i]);
                        if (btnAria[row[i]]) btn.setAttribute('aria-label', btnAria[row[i]]);
                        calcGrid.appendChild(btn);
                    }
                });
            }
            calcGrid.addEventListener('click', function(e) {
                if (_fkAbcSuppressClick) { _fkAbcSuppressClick = false; return; } // [EN] click po przytrzymaniu abc (paleta) nie otwiera klawiatury OS
                if (_fkPage === 'calc') return;
                var util = e.target.closest('.calc-kb-util-btn[data-kb-util="abc"]');
                if (util && calcGrid.contains(util)) _fkFocusText({ force: true });
            });
            calcGrid.addEventListener('mousedown', function(e) {
                // [EN] Android Chrome: kliknięcie <button> (←, →, ⌫, klawisze) nie kradnie fokusu #calcExpr (abc otwiera OS klawiaturę w click)
                if (e.target.closest('.calc-kb-util-btn[data-kb-util="abc"]')) return;
                if (e.target.closest('.calc-kb-util-btn, .calc-btn, .calc-kb-tab')) e.preventDefault();
            });
            // [EN] press + halo PRZED pointerdown akcji — czyta czysty rect klawisza bez wymuszania dodatkowego reflow po liveEval()
            _bindCalcBtnPressFeedback(calcGrid);
            calcGrid.addEventListener('pointerdown', function(e) {
                if (e.button !== undefined && e.button !== 0) return;
                var tab = e.target.closest('.calc-kb-tab');
                if (tab && calcGrid.contains(tab)) {
                    _fkFlushPendingTap();
                    _fkClosePop();
                    _renderFkTabKeys(tab.dataset.kbTab);
                    hapticTap(6);
                    return;
                }
                var util = e.target.closest('.calc-kb-util-btn');
                if (util && calcGrid.contains(util)) {
                    if (util.dataset.kbUtil !== 'abc') e.preventDefault();
                    _fkFlushPendingTap();
                    _fkClosePop();
                    _fkUtilDown(e, util);
                    return;
                }
                var btn = e.target.closest('.calc-btn');
                if (!btn || !calcGrid.contains(btn)) return;
                if (_fkPage === 'wzory') e.preventDefault();
                if (btn.dataset.fk != null || btn.getAttribute('data-action') === '=') { _fkPointerDown(e, btn); return; } // „Wzory” i „=” (przytrzymanie wstawia znak =)
                _fkFlushPendingTap();
                handleCalcAction(btn.getAttribute('data-action'));
            });
            calcGrid.addEventListener('pointermove', _fkPointerMove);
            calcGrid.addEventListener('pointerup', function(e) { _fkStopRepeat(); _fkPointerUp(e); });
            calcGrid.addEventListener('pointercancel', function(e) { _fkStopRepeat(); _fkPointerCancel(e); });
            calcGrid.addEventListener('keydown', function(e) { // [EN] klawiatura fizyczna / czytnik: Enter/Spacja/strzałki
                var tab = e.target.closest('.calc-kb-tab');
                if (tab && calcGrid.contains(tab)) {
                    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
                        e.preventDefault();
                        var tabs = Array.prototype.slice.call(calcGrid.querySelectorAll('.calc-kb-tab'));
                        var idx = tabs.indexOf(tab);
                        var next = tabs[(idx + (e.key === 'ArrowRight' ? 1 : -1) + tabs.length) % tabs.length];
                        if (next) { _renderFkTabKeys(next.dataset.kbTab, { animate: false }); next.focus(); }
                        return;
                    }
                    if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        e.stopPropagation();
                        _renderFkTabKeys(tab.dataset.kbTab, { animate: false });
                        return;
                    }
                }
                var util = e.target.closest('.calc-kb-util-btn');
                if (util && calcGrid.contains(util) && (e.key === 'Enter' || e.key === ' ')) {
                    e.preventDefault();
                    e.stopPropagation();
                    _fkRunUtil(util.dataset.kbUtil, { keepFocus: true });
                    return;
                }
                var btn = e.target.closest('.calc-btn');
                if (!btn || btn.dataset.fk == null || (e.key !== 'Enter' && e.key !== ' ')) return;
                e.preventDefault();
                e.stopPropagation(); // [EN] globalny skrót Enter = „=” nie może zjeść wyboru klawisza
                _fkDo(_fkKeyAt(btn), { keepFocus: true });
            });
            calcGrid.addEventListener('contextmenu', function(e) { if (_fkPage !== 'calc' || e.target.closest('[data-action="="]')) e.preventDefault(); }); // [EN] Android: przytrzymanie ≠ menu
        }

        var _calcInputBound = false;
        // [EN] Krok 2 przebudowy edytora Wzorów: aktywne drzewo slotów MATM0_FTREE zsynchronizowane z #calcExpr
        var _ftState = null;   // EditorState { tree, cursor, undoStack, redoStack } | null
        var _ftExpr = '';      // ostatni tekst #calcExpr, dla którego _ftState jest aktualne
        var _ftExact = false;  // true gdy FT.toExpr(_ftState.tree) === _ftExpr (1:1 kursor i edycja)
        var _ftVarSel = false; // true gdy ← w lim x→… na poz. 0 zaznaczył 1-znakową zmienną (#90)
        var _fxIsTree = false; // true gdy bieżący rysunek #calcFormula pochodzi z MATM0_FTREE.toLatex

        function _ftIsChem(v) {
            if (!v || !window.MATM0_CHEM) return false;
            var s = String(v);
            if (!/(?:^|[^a-z])lim\s/i.test(s) && (s.indexOf('->') >= 0 || s.indexOf('⇌') >= 0 || s.indexOf('→') >= 0)) return true;
            if (typeof window.MATM0_CHEM.parseSpecies === 'function' && /(?:^|[^a-zA-Z])(?:[A-Z][a-z]?\d+|[A-Z][a-z](?![a-z]))/.test(s)) {
                var tok = s.trim().split(/\s*\+\s*/)[0].replace(/^\d+\s*/, '');
                if (tok && window.MATM0_CHEM.parseSpecies(tok)) return true;
            }
            return false;
        }
        function _ftReset() {
            _ftState = null;
            _ftExpr = '';
            _ftExact = false;
            _ftVarSel = false;
        }
        function _ftSyncFromField(opts) {
            var FT = window.MATM0_FTREE;
            if (!FT || !calcExpr || document.body.classList.contains('calc-sentence')) { _ftReset(); return null; }
            var v = calcExpr.value;
            if (!v) {
                if (!_ftState || _ftExpr !== '' || !_ftExact) { _ftState = FT.createState(); _ftExpr = ''; _ftExact = true; }
                _ftVarSel = false;
                return _ftState;
            }
            if (_ftIsChem(v)) { _ftReset(); return null; }
            if (_ftState && _ftExpr === v) {
                if (_ftExact && opts && opts.syncCursor) {
                    var sel = (opts.sel) || (document.activeElement === calcExpr && calcExpr.selectionStart != null
                        ? { start: calcExpr.selectionStart, end: calcExpr.selectionEnd }
                        : _kbReadSel());
                    var isSlotSel = sel.end === sel.start + 1 && v.charAt(sel.start) === FT.SLOT;
                    if (sel.start !== sel.end && !isSlotSel && !_ftVarSel) return _ftState;
                    var curRange = FT.cursorToRange(_ftState.tree, _ftState.cursor);
                    if (curRange.start === sel.start && curRange.end === sel.end) return _ftState;
                    var cur = FT.cursorFromRange(_ftState.tree, sel.start, sel.end);
                    if (cur.slotId !== _ftState.cursor.slotId || cur.index !== _ftState.cursor.index) {
                        _ftState = FT.setCursor(_ftState, cur);
                        _ftVarSel = false;
                    }
                }
                return _ftState;
            }
            var parsed = FT.fromExpr(v);
            if (!parsed) { _ftReset(); return null; }
            if (_ftState && _ftState.tree) parsed = FT.reconcileIds(_ftState.tree, parsed);
            var exact = FT.toExpr(parsed) === v;
            var sel2 = (opts && opts.sel) || (document.activeElement === calcExpr && calcExpr.selectionStart != null
                ? { start: calcExpr.selectionStart, end: calcExpr.selectionEnd }
                : _kbReadSel());
            var cur2 = exact ? FT.cursorFromRange(parsed, sel2.start, sel2.end) : { slotId: parsed.root.id, index: parsed.root.items.length };
            _ftState = FT.createState(parsed, cur2);
            _ftExpr = v;
            _ftExact = exact;
            _ftVarSel = false;
            return _ftState;
        }
        function _ftActive(syncCursor) {
            var st = _ftSyncFromField(syncCursor ? { syncCursor: true } : undefined);
            return st && _ftExact ? st : null;
        }
        function _ftIsLimRootFirstVar(st) {
            if (!st || !st.tree || !st.tree.root.items.length) return false;
            var first = st.tree.root.items[0];
            return first.kind === 'lim' && first.slots[0] && first.slots[0].id === st.cursor.slotId;
        }
        function _fkApplySel(start, end, keepFocus, focusText) {
            if (focusText) { _kbSetSel(start, end); _fkFocusText(); return; }
            if (!keepFocus && _fkPage === 'wzory') { _fkFocusNone(start, end); return; }
            _kbSetSel(start, end);
            if (keepFocus || document.activeElement === calcExpr) {
                try { calcExpr.setSelectionRange(start, end); } catch (err) {}
            }
        }
        function _fkMaybeAutoReturn(fromTab, k, keepFocus) {
            var FK = window.MATM0_FKEYS;
            if (_fkPage !== 'wzory' || fromTab === 'basic' || !FK || !FK.shouldAutoReturn || !FK.shouldAutoReturn(fromTab, k)) return;
            _renderFkTabKeys('basic', keepFocus ? { animate: false } : undefined);
            if (keepFocus && !k.focus) {
                var basicTab = calcGrid && calcGrid.querySelector('.calc-kb-tab[data-kb-tab="basic"]');
                if (basicTab) basicTab.focus();
            }
        }
        function _ftCommit(nextSt, opts) {
            var FT = window.MATM0_FTREE;
            if (!FT || !calcExpr || !nextSt) return;
            var o = opts || {};
            var prevFt = (_ftState && _ftExact) ? { tree: _ftState.tree, cursor: _ftState.cursor } : null;
            var expr = FT.toExpr(nextSt.tree);
            var range = o.range || FT.cursorToRange(nextSt.tree, nextSt.cursor);
            var changed = calcExpr.value !== expr;
            _ftState = nextSt;
            _ftExpr = expr;
            _ftExact = true;
            _ftVarSel = !!o.varSel;
            _calcExitPos = -1;
            if (changed) {
                _calcCommitValue(expr, range.start, range.end, {
                    skipSel: true, noUndo: !!o.noUndo, carry: _carryTree(prevFt, nextSt.tree),
                    ftPrev: prevFt, ftNext: { tree: nextSt.tree, cursor: nextSt.cursor }
                });
            }
            _fkApplySel(range.start, range.end, !!o.keepFocus, !!o.focusText);
            if (changed) liveEval();
            else { _syncCalcDrawn(); _placeInlineHint(); }
        }
        /** Znak (nie klocek) tuż przed kursorem w drzewie albo ''. */
        function _ftPrevVal(st) {
            var sl = window.MATM0_FTREE.findSlot(st.tree, st.cursor.slotId), it = sl && sl.items[st.cursor.index - 1];
            return (it && it.value) || '';
        }
        function _ftOvertypeEq(st) {
            var FT = window.MATM0_FTREE;
            if (!FT || !st) return null;
            var path = FT.findPath(st.tree, st.cursor.slotId);
            var top = path && path[path.length - 1];
            if (!top || !top.parentBlock || st.cursor.index !== top.slot.items.length) return null;
            var blk = top.parentBlock;
            if ((blk.kind === 'rows' && blk.meta && blk.meta.equations && top.slot.name === 'lhs') ||
                (blk.kind === 'seq' && top.slot.name === 'idx')) {
                return FT.moveRight(st);
            }
            return null;
        }
        function _ftMoveHoriz(st, dir, keepFocus) {
            var FT = window.MATM0_FTREE;
            if (!FT || !st) return false;
            if (dir < 0 && _ftVarSel && _ftIsLimRootFirstVar(st)) {
                var spStay = FT.toExprMap(st.tree).slots[st.cursor.slotId];
                if (spStay) _ftCommit(st, { keepFocus: keepFocus, range: { start: spStay.start, end: spStay.end }, varSel: true });
                return true;
            }
            var next;
            if (dir > 0 && _ftVarSel && _ftIsLimRootFirstVar(st)) {
                var vSl = FT.findSlot(st.tree, st.cursor.slotId);
                next = FT.moveRight(FT.setCursor(st, { slotId: st.cursor.slotId, index: vSl ? vSl.items.length : 1 }));
            } else {
                next = dir > 0 ? FT.moveRight(st) : FT.moveLeft(st);
            }
            // [EN] #90: ← w granicy lim na początku pola zaznacza 1-znakową zmienną (np. x) i nie wychodzi przed „lim”
            if (dir < 0 && _ftIsLimRootFirstVar(next)) {
                var vSlot = FT.findSlot(next.tree, next.cursor.slotId);
                if (vSlot && vSlot.items.length === 1) {
                    var spVar = FT.toExprMap(next.tree).slots[vSlot.id];
                    if (spVar) {
                        _ftCommit(FT.setCursor(next, { slotId: vSlot.id, index: 1 }), {
                            keepFocus: keepFocus, range: { start: spVar.start, end: spVar.end }, varSel: true
                        });
                        return true;
                    }
                }
            }
            if (dir < 0 && _ftIsLimRootFirstVar(st) && next.cursor.slotId === st.tree.root.id && next.cursor.index === 0) {
                var spKeep = FT.toExprMap(st.tree).slots[st.cursor.slotId];
                if (spKeep) _ftCommit(st, { keepFocus: keepFocus, range: { start: spKeep.start, end: spKeep.end }, varSel: true });
                return true;
            }
            if (dir > 0 && next.cursor.slotId === next.tree.root.id && next.cursor.index === next.tree.root.items.length) _calcTapText = false;
            _ftCommit(next, { keepFocus: keepFocus });
            return true;
        }
        function _ftActiveEmptySlotId() {
            if (!_fxIsTree || !_ftState || !_ftExact || !window.MATM0_FTREE) return null;
            var sl = window.MATM0_FTREE.findSlot(_ftState.tree, _ftState.cursor.slotId);
            return sl && sl.id !== _ftState.tree.root.id && sl.items.length === 0 ? sl.id : null;
        }
        function _ftActiveScopeSlotId() {
            if (!_fxIsTree || !_ftState || !_ftExact || !window.MATM0_FTREE || !_calcShowCaret()) return null;
            var sl = window.MATM0_FTREE.findSlot(_ftState.tree, _ftState.cursor.slotId);
            return sl && sl.id !== _ftState.tree.root.id && sl.items.length > 0 ? sl.id : null;
        }
        function _calcMarkTreeSlot(root, slotId) {
            if (!root) return;
            var slots = root.querySelectorAll('.calc-slot:not(.calc-slot--ghost)');
            for (var i = 0; i < slots.length; i++) {
                var host = slots[i].closest('[data-id]');
                slots[i].classList.toggle('calc-slot--active', !!(slotId && host && host.getAttribute('data-id') === slotId));
            }
        }
        function _calcMarkTreeScope(root, slotId) {
            if (!root) return;
            var prev = root.querySelectorAll('[data-scope].is-active-scope');
            for (var i = 0; i < prev.length; i++) {
                if (!slotId || prev[i].getAttribute('data-slot') !== slotId) prev[i].classList.remove('is-active-scope');
            }
            if (!slotId) return;
            var el = root.querySelector('[data-slot="' + slotId + '"][data-scope]');
            if (el) el.classList.add('is-active-scope');
        }
        /** Programowe wstawienie wyrażenia do #calcExpr (skaner, autouzupełnianie, testy). */
        function setCalcExpression(expr, opts) {
            if (!calcExpr) return null;
            var val = expr == null ? '' : String(expr);
            if (val.length > CALC_MAX_EXPR_CHARS) { _calcLimitNotice('chars'); return calcExpr; } // pole i historia ⌘Z zostają bez zmian
            var o = opts || {};
            var ns = o.selStart != null ? o.selStart : val.length;
            var ne = o.selEnd != null ? o.selEnd : ns;
            if (!o.keepEvalState) _clearCalcEvalState();
            _ftVarSel = false;
            _calcCommitValue(val, ns, ne, { noUndo: !!o.noUndo, skipSel: !o.focus, carry: o.carry, edit: o.edit, doubt: o.doubt });
            if (o.focus) {
                try { calcExpr.focus({ preventScroll: !!o.preventScroll }); } catch (err) { try { calcExpr.focus(); } catch (e2) {} }
                try { calcExpr.setSelectionRange(ns, ne); } catch (err) {}
            }
            _kbSetSel(ns, ne);
            _ftSyncFromField({ syncCursor: true, sel: { start: ns, end: ne } });
            if (o.eval !== false) {
                liveEval();
                if (!_fxLatex) _syncCalcDrawn();
            }
            return calcExpr;
        }

        // [EN] Jeden kontroler wejścia #calcExpr (zamiast rozproszonych listenerów w 4 sekcjach):
        //      jawna kolejność na `input`: _kbSyncSel() → stan po '=' / undo → liveEval() → _syncCalcDrawn() (tylko gdy brak rysunku) → AC.
        function bindCalcInputController() {
            if (!calcExpr || _calcInputBound) return;
            _calcInputBound = true;
            var ac = initCalcAutocomplete(calcExpr, calcExprAC);

            // [EN] helper wspólnej ścieżki edycji diffem dla beforeinput (pamięta 1 krok ⌘Z tylko przy realnej zmianie)
            function _calcApplyEditDiff(v, nextVal, ns, ne, edit) { // [EN] edit(tekst) → { value }: ta sama zmiana, do odszukania wyniku po „=”
                if (nextVal === v) {
                    _calcPlaceCaret(ns, ne);
                    if (!_fkRefreshFormulaSlot() || !_fxLatex) _syncCalcDrawn();
                    return;
                }
                var ia = 0, ibc = v.length, ibn = nextVal.length;
                while (ia < ibc && ia < ibn && v.charAt(ia) === nextVal.charAt(ia)) ia++;
                while (ibc > ia && ibn > ia && v.charAt(ibc - 1) === nextVal.charAt(ibn - 1)) { ibc--; ibn--; }
                _calcEditRange(ia, ibc, nextVal.slice(ia, ibn), edit && { carry: _carryFollow(edit) });
                _calcPlaceCaret(ns, ne);
                _ftSyncFromField({ syncCursor: true, sel: { start: ns, end: ne } });
                liveEval();
                if (!_fxLatex) _syncCalcDrawn();
            }

            // [EN] Zaznaczenie tokenu przy szybkim dwukliku w narysowanym wzorze (mobile i desktop) → natywne Wytnij/Kopiuj/Wklej
            function _calcTokenRangeAt(v, pos) {
                if (!v) return null;
                var n = v.length, p = Math.max(0, Math.min(pos, n));
                if (p === n && p > 0) p--;
                var TOK = /[0-9a-zA-ZąćęłńóśźżĄĆĘŁŃÓŚŹŻπ.,_□]/;
                if (!TOK.test(v.charAt(p))) {
                    if (p > 0 && TOK.test(v.charAt(p - 1))) p--;
                    else if (p + 1 < n && TOK.test(v.charAt(p + 1))) p++;
                    else return { s: 0, e: n };
                }
                var a = p, b = p + 1;
                while (a > 0 && TOK.test(v.charAt(a - 1))) a--;
                while (b < n && TOK.test(v.charAt(b))) b++;
                if (window.MATM0_FKEYS && b - a === 1 && v.charAt(a) === window.MATM0_FKEYS.SLOT && n > 1) {
                    return { s: 0, e: n };
                }
                return { s: a, e: b };
            }

            // [EN] strzałki + Tab w rysunku (komputer, iPad) — model 2D i skoki między okienkami □
            function _handleFormulaKeydown(e) {
                if (e.isComposing || e.altKey || e.metaKey || e.ctrlKey) return false;
                var FK = window.MATM0_FKEYS, FT = window.MATM0_FTREE, nv = calcExpr.value;
                var s0 = calcExpr.selectionStart, e0 = calcExpr.selectionEnd;
                var acOpenK = !!(calcExprAC && calcExprAC.classList.contains('open'));
                if (e.key === 'Tab' && !acOpenK) {
                    var ftTab = _ftActive(true);
                    if (ftTab && FT && !FT.isTreeEmpty(ftTab.tree)) {
                        var nextTab = e.shiftKey ? FT.prevPlaceholder(ftTab, { wrap: false }) : FT.nextPlaceholder(ftTab, { wrap: false });
                        if (nextTab !== ftTab) {
                            e.preventDefault();
                            _ftCommit(nextTab, { keepFocus: true });
                            return true;
                        }
                        return false;
                    }
                    if (FK && typeof FK.nextSlot === 'function') {
                        var sl = FK.nextSlot(nv, s0, e0, e.shiftKey ? -1 : 1);
                        if (sl) {
                            e.preventDefault();
                            _calcExitPos = -1;
                            try { calcExpr.setSelectionRange(sl.selStart, sl.selEnd); } catch (err) {}
                            _kbSyncSel();
                            if (!_fkRefreshFormulaSlot() || !_fxLatex) _syncCalcDrawn();
                            return true;
                        }
                    }
                    return false;
                }
                if (e.shiftKey) return false;
                if ((e.key === 'ArrowUp' || e.key === 'ArrowDown') && !acOpenK) {
                    if (!_calcDrawnEdit() || !_calcFormulaCover()) return false;
                    if (!_calcVertical(e.key === 'ArrowDown')) return false;
                    e.preventDefault();
                    return true;
                }
                if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return false;
                if (e.key === 'ArrowRight' && _calcChemPlus({ start: s0, end: e0 }, true)) { e.preventDefault(); return true; }
                if (!_calcDrawnEdit() || !_calcFormulaCover()) return false;
                var dir = e.key === 'ArrowRight' ? 1 : -1;
                var ftH = _ftActive(true);
                if (ftH && FT && !FT.isTreeEmpty(ftH.tree)) {
                    var isFtSel = s0 === e0 || (e0 === s0 + 1 && nv.charAt(s0) === FT.SLOT) || _ftVarSel;
                    if (isFtSel) {
                        e.preventDefault();
                        _ftMoveHoriz(ftH, dir, true);
                        return true;
                    }
                }
                var model = _calcModelFor(nv);
                var isSlotSel = s0 !== e0 && ((FK && e0 === s0 + 1 && nv.charAt(s0) === FK.SLOT)
                    || (model && model.stops.some(function(st) { return st.slot && st.pos === s0 && st.end === e0; })));
                if (s0 !== e0 && !isSlotSel) return false;
                if (model) {
                    e.preventDefault();
                    var ms = _calcClampLimLeft(nv, s0, e0, dir, window.MATM0_FMODEL.step(model, s0, e0, _calcExitPos === s0 && s0 === e0, dir));
                    _calcExitPos = ms.exit ? ms.selStart : -1;
                    try { calcExpr.setSelectionRange(ms.selStart, ms.selEnd); } catch (err) {}
                    _kbSyncSel();
                    if (!_fkRefreshFormulaSlot() || !_fxLatex) _syncCalcDrawn();
                    return true;
                }
                if (s0 !== e0 || (FK && nv.indexOf(FK.SLOT) >= 0)) return false;
                e.preventDefault();
                var st = _calcDrawnStep(nv, s0, dir);
                _calcExitPos = st.exit ? st.pos : -1;
                try { calcExpr.setSelectionRange(st.pos, st.pos); } catch (err) {}
                _kbSyncSel();
                _syncCalcDrawn();
                return true;
            }

            // 1. pointerdown — świadoma edycja po '=' + przełączenie inputmode
            calcExpr.addEventListener('pointerdown', function(e) {
                // Tap w tekst oznacza świadomą edycję wyniku po '=', nie nowy kalkulatorowy wpis.
                _clearCalcEvalState();
                // [EN] Wzory + palec na narysowanym wzorze: zostaje klawiatura kalkulatora (systemowa przez „abc”);
                //      na pustym polu albo zwykłym tekście (bez rysunku) stuknięcie otwiera klawiaturę OS jak w Liczbach
                if (_fkPage === 'wzory' && e.pointerType !== 'mouse' && _calcDrawnMode()) return;
                if (calcExpr.getAttribute('inputmode') === 'none') {
                    var wasFocused = document.activeElement === calcExpr;
                    calcExpr.setAttribute('inputmode', 'text');
                    // [EN] iOS Safari: pole już sfokusowane z inputmode="none" po stuknięciu otwiera menu Kopiuj zamiast klawiatury OS — blur daje świeży focus z tego tapu
                    if (wasFocused && e.pointerType !== 'mouse') {
                        _kbSyncSel();
                        try { calcExpr.blur(); } catch (err) {}
                    }
                }
            });

            // [EN] wpisanie albo wklejenie w miejsce zaznaczonego wyniku (nawet tych samych cyfr) to nowa liczba — liczy się to, co widać
            calcExpr.addEventListener('beforeinput', function(e) {
                if (/^history/.test(e.inputType || '') || calcExpr.selectionStart === calcExpr.selectionEnd) return; // [EN] Cofnij/Ponów mają zapis w swoim stosie
                if (!_carryEdit(calcExpr.selectionStart, calcExpr.selectionEnd).edit) _calcCarry = null;
                _calcPrev = null;
            });

            // 2. paste — konwersja LaTeX / MathML ze schowka
            calcExpr.addEventListener('paste', function(e) {
                var L = window.MATM0_LATEX;
                if (!L || typeof L.clipboardToExpr !== 'function' || !e.clipboardData) return;
                var raw = e.clipboardData.getData('text/plain');
                var conv = raw ? L.clipboardToExpr(raw) : null;
                if (!conv) {
                    var html = e.clipboardData.getData('text/html');
                    if (html && /<(?:[a-z]+:)?math\b/i.test(html)) conv = L.clipboardToExpr(html);
                }
                if (!conv || (raw && conv === raw.trim())) return;
                e.preventDefault();
                var v = calcExpr.value;
                var s = calcExpr.selectionStart != null ? calcExpr.selectionStart : v.length;
                var en = calcExpr.selectionEnd != null ? calcExpr.selectionEnd : s;
                if (STATE.calc.justEvaluated && s === 0 && en === v.length) STATE.calc.justEvaluated = false;
                var next = v.slice(0, s) + conv + v.slice(en);
                _calcCommitValue(next, s + conv.length, s + conv.length, _carryEdit(s, en));
                _kbSyncSel();
                liveEval();
            });

            // 3. beforeinput — undo/redo, mądre ⌫ przy □, szablony i podmiana □
            calcExpr.addEventListener('beforeinput', function(e) {
                if ((e.inputType === 'historyUndo' || e.inputType === 'historyRedo') && e.cancelable) {
                    e.preventDefault();
                    _calcApplyUndo(e.inputType === 'historyRedo');
                    return;
                }
                var FK = window.MATM0_FKEYS, FT = window.MATM0_FTREE;
                if (e.inputType === 'insertText' && e.cancelable && !e.isComposing && /^[\^²³]/.test(e.data || '') && _wrapExactForPow() && !(e.data === '^' && _ftActive(true))) {
                    e.preventDefault(); // [EN] pole zmienione w beforeinput: WebKit gubi wtedy wpisywany znak, więc wstawiamy go sami
                    _insertCalcExprText(e.data);
                    return;
                }
                // [EN] ⌫ systemowe (także Gboard bez keydown 8) przy □ — drzewo MATM0_FTREE albo fallback smartBackspace
                // [EN] !cancelable / isComposing (IME Gboard): preventDefault nic nie da — natywne kasowanie zostaje, nie dokładamy swojego
                if (e.inputType === 'deleteContentBackward' && e.cancelable && !e.isComposing) {
                    var bs = calcExpr.selectionStart, be = calcExpr.selectionEnd, bv = calcExpr.value;
                    if (bs == null) return;
                    var ftBk = FT ? _ftActive(true) : null;
                    if (ftBk && !FT.isTreeEmpty(ftBk.tree) && (bs === be || (be === bs + 1 && bv.charAt(bs) === FT.SLOT) || _ftVarSel)) {
                        e.preventDefault();
                        var bkNext = FT.backspace(ftBk);
                        if (_ftPrevVal(ftBk)) {
                            var bkAt = _calcCaretBefore(FT.toExpr(bkNext.tree), FT.cursorToRange(bkNext.tree, bkNext.cursor).start);
                            if (bkAt >= 0) bkNext = FT.setCursor(bkNext, FT.cursorFromRange(bkNext.tree, bkAt));
                        }
                        _ftCommit(bkNext, { keepFocus: true });
                        return;
                    }
                    if (!FK) return;
                    // [EN] przejmujemy tylko, gdy mądre kasowanie robi coś innego niż zwykłe (□, klocek lim, powrót □ w „()”)
                    var plain = bs !== be ? bv.slice(0, bs) + bv.slice(be) : bv.slice(0, Math.max(0, bs - 1)) + bv.slice(bs);
                    var isPlain = FK.smartBackspace(bv, bs, be).value === plain && !_calcUnitBksp(bv, bs, be);
                    var backAt = isPlain && bs === be ? _calcCaretBefore(plain, bs - 1) : -1;
                    if (isPlain && (backAt < 0 || backAt === bs - 1)) return;
                    e.preventDefault();
                    _calcSmartBackspace(bs, be);
                    if (backAt >= 0) _calcPlaceCaret(backAt, backAt);
                    liveEval();
                    return;
                }
                if (e.inputType === 'insertText' && e.data && e.data.length === 1 && e.cancelable && !e.isComposing && FT) {
                    var fts = calcExpr.selectionStart, fte = calcExpr.selectionEnd, ftv = calcExpr.value;
                    var ftIn = _ftActive(true);
                    if (ftIn && (_ftVarSel || fts === fte || (fte === fts + 1 && ftv.charAt(fts) === FT.SLOT))) {
                        var chIn = e.data;
                        if (_ftVarSel && /^[a-z]$/i.test(chIn)) {
                            e.preventDefault();
                            _ftCommit(FT.insertChar(FT.backspace(ftIn), chIn), { keepFocus: true });
                            return;
                        }
                        var prevVal = _ftPrevVal(ftIn);
                        // [EN] 100/4+20: pole skończone wpisanym znakiem zostawiamy za sobą — reguła wspólna ze ścieżką tekstową niżej
                        var exitFt = function(st, ch) {
                            return FK ? FT.exitFields(st, function(kind, text, hasNext) { return FK.fieldEnds(kind, text, ch, hasNext && _calcCaretMoved()); }) : st;
                        };
                        if (chIn === '=' && (prevVal === '<' || prevVal === '>' || prevVal === '!')) {
                            e.preventDefault();
                            var relCh = prevVal === '<' ? '≤' : prevVal === '>' ? '≥' : '≠';
                            _ftCommit(FT.insertChar(exitFt(FT.backspace(ftIn), relCh), relCh), { keepFocus: true });
                            return;
                        }
                        ftIn = exitFt(ftIn, chIn);
                        var curSl = FT.findSlot(ftIn.tree, ftIn.cursor.slotId);
                        var prevIt = curSl && ftIn.cursor.index > 0 ? curSl.items[ftIn.cursor.index - 1] : null;
                        var isUnitPre = /(?:^|\d\s*)[a-zA-Z]{1,3}$/.test(ftv.slice(0, FT.cursorToRange(ftIn.tree, ftIn.cursor).start));
                        if (chIn === '/' && !isUnitPre && (!prevIt || prevIt.kind !== 'fn')) {
                            e.preventDefault();
                            _ftCommit(FT.insertNode(ftIn, 'frac'), { keepFocus: true });
                            return;
                        }
                        if (chIn === '^' && !isUnitPre) {
                            e.preventDefault();
                            _ftCommit(FT.insertNode(ftIn, 'pow'), { keepFocus: true });
                            return;
                        }
                        if (chIn === '>' && prevVal === '-') {
                            e.preventDefault();
                            _ftCommit(FT.insertChar(FT.backspace(ftIn), '→'), { keepFocus: true });
                            return;
                        }
                        if (chIn === '=') {
                            var ovEq = _ftOvertypeEq(ftIn);
                            if (ovEq) {
                                e.preventDefault();
                                _ftCommit(ovEq, { keepFocus: true });
                                return;
                            }
                        }
                        if (/^[0-9.,+\-−*×÷=]$/.test(chIn)) {
                            e.preventDefault();
                            _ftCommit(FT.insertChar(ftIn, chIn), { keepFocus: true });
                            return;
                        }
                    }
                }
                if (!FK || e.inputType !== 'insertText' || !e.data) return;
                var s = calcExpr.selectionStart, en = calcExpr.selectionEnd;
                var v = calcExpr.value;
                if (s == null || (s !== en && !(en === s + 1 && v.charAt(s) === FK.SLOT))) return; // [EN] zaznaczone puste □ to też kursor: „(” ma dać (□), nie samo „(”
                var exitPre = _calcExitPrefix(e.data);
                if (e.cancelable && !e.isComposing && (exitPre || e.data.length === 1)) {
                    var onSlot = v.charAt(s) === FK.SLOT || (s > 0 && v.charAt(s - 1) === FK.SLOT);
                    if (!exitPre && typeof FK.physicalBeforeInput === 'function') {
                        var C = window.MATM0_CHEM;
                        var resEl = document.getElementById('calcResult');
                        var isChem = !!(C && resEl && resEl.classList.contains('is-chem'));
                        var isChemPre = !!(C && s > 0 && v.charAt(s - 1) === '-' && (function() {
                            var left = v.slice(0, s - 1).trim();
                            if (!left) return false;
                            return left.split(/\s*\+\s*/).some(function(tk) {
                                tk = tk.replace(/^\d+\s*/, '');
                                return !!(C.parseSpecies && C.parseSpecies(tk));
                            });
                        })());
                        var moved = _calcCaretMoved();
                        var editP = function(t) {
                            return FK.physicalBeforeInput(t, s, en, e.data, {
                                isSentence: document.body.classList.contains('calc-sentence'),
                                isChem: isChem || isChemPre,
                                isChemPrefix: isChemPre,
                                moved: moved
                            });
                        };
                        var phys = editP(v);
                        if (phys) {
                            e.preventDefault();
                            _calcApplyEditDiff(v, phys.value, phys.selStart, phys.selEnd, editP);
                            return;
                        }
                    }
                    var plainIns = v.slice(0, s) + e.data + v.slice(en);
                    var editI = function(t) { return FK.insertTemplate(t, s, en, { label: e.data, ins: exitPre + e.data }); };
                    var fkIns = !onSlot ? editI(v) : null;
                    if (fkIns && (fkIns.value !== plainIns || fkIns.selStart !== s + e.data.length)) {
                        e.preventDefault();
                        _calcApplyEditDiff(v, fkIns.value, fkIns.selStart, fkIns.selEnd, editI);
                        return;
                    }
                    if (exitPre) {
                        e.preventDefault();
                        _calcEditRange(s, en, exitPre + e.data);
                        liveEval();
                        return;
                    }
                }
                if (v.charAt(s) === FK.SLOT) { try { calcExpr.setSelectionRange(s, s + 1); } catch (err) {} }
                else if (s > 0 && v.charAt(s - 1) === FK.SLOT) { try { calcExpr.setSelectionRange(s - 1, s); } catch (err) {} }
            });

            // 4. input — pojedynczy potok bez podwójnego przerysowania wzoru
            //    Treść pola zmieniona po „=” (klawiatura telefonu, chip, przykład) → to już nowe działanie,
            //    więc kolejne „=” ma zapisać się do historii (wcześniej flaga zostawała i „=” nic nie robiło).
            calcExpr.addEventListener('input', function() {
                _kbSyncSel();
                if (STATE.calc.justEvaluated && calcExpr.value !== STATE.calc._evalText) {
                    _clearCalcEvalState();
                }
                _ftSyncFromField({ syncCursor: true });
                _calcUndoSync({ native: true });
                liveEval();
                if (!_fxLatex) _syncCalcDrawn();
                if (ac) ac.onInput();
            });

            // 5. keyup / select / click — synchronizacja selekcji i okienek □
            ['keyup', 'select'].forEach(function(ev) {
                calcExpr.addEventListener(ev, function() {
                    _kbSyncSel();
                    _ftSyncFromField({ syncCursor: true });
                    if (!_fkRefreshFormulaSlot() || !_fxLatex) _syncCalcDrawn();
                });
            });
            calcExpr.addEventListener('click', function() {
                if (STATE.settings && STATE.settings.calcTextWhileEditing && calcFormula && !calcFormula.hidden &&
                    !(window.MATM0_FKEYS && window.MATM0_FKEYS.activeSlotIndex(calcExpr.value, calcExpr.selectionStart, calcExpr.selectionEnd) >= 0)) {
                    _calcTapText = true;
                }
                _kbSyncSel();
                _ftSyncFromField({ syncCursor: true });
                if (!_fkRefreshFormulaSlot() || !_fxLatex) _syncCalcDrawn();
            });

            // 6. focus / blur — rysunek, układ wyświetlacza, pasek skrótów zdania, autouzupełnianie
            calcExpr.addEventListener('focus', function() {
                if (!(_calcDrag && _calcDrag.active)) _syncCalcDrawn();
                fitCalcDisplay();
                setTimeout(_syncCalcKeyBar, 0);
            });
            calcExpr.addEventListener('blur', function() {
                _kbSyncSel();
                _calcTapText = false;
                _calcExitPos = -1;
                _calcDragEnd(false);
                _syncCalcDrawn();
                setTimeout(fitCalcDisplay, 120);
                setTimeout(_syncCalcKeyBar, 0);
                if (ac) ac.onBlur();
            });

            // 7. keydown — nawigacja 2D w rysunku → skróty / historia / '=' → autouzupełnianie
            calcExpr.addEventListener('keydown', function(e) {
                if (_handleFormulaKeydown(e)) return;
                if ((e.metaKey || e.ctrlKey) && !e.altKey) {
                    var kl = (e.key || '').toLowerCase();
                    if (kl === 'z' && !e.shiftKey) { e.preventDefault(); _calcApplyUndo(false); return; }
                    if ((kl === 'z' && e.shiftKey) || (kl === 'y' && !e.shiftKey)) { e.preventDefault(); _calcApplyUndo(true); return; }
                }
                if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
                    e.preventDefault();
                    copyCurrentCalcResult();
                    return;
                }
                if (!e.metaKey && !e.ctrlKey && !e.altKey) _calcKeyAfterEquals(e.key);
                if (e.defaultPrevented) return;
                var acOpen = !!(calcExprAC && calcExprAC.classList.contains('open'));
                if ((e.key === 'ArrowUp' || e.key === 'ArrowDown') && !e.shiftKey && !e.altKey && !e.metaKey && !e.ctrlKey && !acOpen) {
                    if (_calcHistoryStep(e.key === 'ArrowUp' ? 1 : -1)) { e.preventDefault(); return; }
                }
                if (e.key === 'Enter' && e.shiftKey) return; // [EN] Shift+Enter — nowa linia w wyrażeniu
                if (acOpen && (e.key === 'Enter' || e.key === 'Tab')) {
                    if (ac) ac.onKeydown(e);
                    return; // [EN] AC wybiera sugestię
                }
                if (e.key === 'Enter') {
                    e.preventDefault();
                    if (_fxIsTree && _ftState && _ftExact && window.MATM0_FTREE && calcExpr.value.indexOf('\u25A1') >= 0) {
                        var mPath = window.MATM0_FTREE.findPath(_ftState.tree, _ftState.cursor.slotId);
                        if (mPath && mPath.some(function(f) { return f.parentBlock && f.parentBlock.kind === 'matrix'; })) {
                            var nxtM = window.MATM0_FTREE.nextPlaceholder(_ftState, { wrap: false });
                            if (nxtM && nxtM.cursor.slotId !== _ftState.cursor.slotId) {
                                _ftCommit(nxtM, { keepFocus: true });
                                return;
                            }
                        }
                    }
                    handleCalcAction('=');
                    return;
                } // [EN] Enter = następne pole macierzy albo oblicz
                if (e.key === '=') { e.preventDefault(); _insertCalcExprText('='); return; } // [EN] „100%=20" — literal =, nie 100%→1
                if (e.key === 'Escape' && !_escHadLayer) { handleCalcAction('AC'); }
                if (ac) ac.onKeydown(e);
            });

            // 8. Zdarzenia pomocnicze: ruch kursora, focusin, tap/lupka na kontenerze rysunku
            // [EN] A1: ruch kursora (strzałki systemowe, stuknięcie, ⌫) i fokus przełączają rysunek ↔ tekst
            document.addEventListener('selectionchange', function() { if (document.activeElement === calcExpr && !(_calcDrag && _calcDrag.active)) _syncCalcDrawn(); });
            // [EN] Wzory: gdy kursor spoczynkowy (.is-resting) świeci po zamknięciu klawiatury OS, a fokus wejdzie w inny input/modal — schowaj kreskę
            document.addEventListener('focusin', function(e) {
                if (_fkPage === 'wzory' && e.target !== calcExpr && calcFormula && calcFormula.classList.contains('is-resting')) _syncCalcDrawn();
            });
            if (calcExpr.parentElement) {
                var _exprWrap = calcExpr.parentElement;
                // [EN] A1: stuknięcie w rysunek poza samym polem (obszar zapisu jest wyższy niż pole) — fokus synchronicznie
                //      w geście (iOS: klawiatura nie może się schować); inputmode bez zmian (pad zostaje padem)
                _exprWrap.addEventListener('click', function(e) {
                    if (Date.now() < _calcSuppressClickUntil) return;
                    if (e.target === calcExpr || e.target.closest('.calc-ac-dropdown, button, a')) return;
                    if (!_calcDrawnMode()) { _fkFocusText(); return; } // [EN] zwykły tekst / puste pole poza linią textarea — otwiera klawiaturę OS / Wklej
                    // [EN] najpierw pomiar pozycji na rysunku, potem sprawdzenie dwukliku albo ustawienie kursora
                    var n = calcExpr.value.length, pick = _calcDrawnTap() ? _calcPickStop(e.clientX, e.clientY) : null;
                    var now = Date.now(), dt = now - _calcLastTap.ts;
                    var dist = Math.hypot(e.clientX - _calcLastTap.x, e.clientY - _calcLastTap.y);
                    var ptr = e.pointerType || _calcLastTap.ptr || 'mouse';
                    var isDbl = ptr === 'mouse'
                        ? (e.detail >= 2)
                        : (_calcLastTap.ts > 0 && dt > 0 && dt <= 320 && dist <= 22);
                    if (_calcDrawnTap() && n > 0 && isDbl) {
                        _calcLastTap.ts = 0;
                        var tok = _calcTokenRangeAt(calcExpr.value, pick ? pick.s : n);
                        if (tok && tok.e > tok.s) {
                            _calcTapText = false;
                            _calcExitPos = -1;
                            calcExpr.focus();
                            try { calcExpr.setSelectionRange(tok.s, tok.e); } catch (err) {}
                            _kbSyncSel();
                            if (!_fkRefreshFormulaSlot() || !_fxLatex) _syncCalcDrawn();
                            return;
                        }
                    }
                    _calcLastTap = { ts: now, x: e.clientX, y: e.clientY, ptr: ptr };
                    var isSlot = !!(pick && pick.s !== pick.e);
                    _calcTapText = !!(STATE.settings && STATE.settings.calcTextWhileEditing && !isSlot);
                    // [EN] w trybie Liczby po wcześniejszej lupce przywróć inputmode="text" przy zwykłym stuknięciu
                    if (_fkPage !== 'wzory' && calcExpr.getAttribute('inputmode') === 'none') calcExpr.setAttribute('inputmode', 'text');
                    _calcGoToStop(pick || { s: n, e: n });
                });
                // [EN] v1.07.16/20: przytrzymanie (~0,28 s) i przesuwanie kursora 1:1 z lupką nad palcem (styl Photomath)
                _exprWrap.addEventListener('contextmenu', function(e) {
                    // [EN] Android Chrome: przytrzymanie ~500 ms odpalało contextmenu + pointercancel i zamykało lupkę w locie
                    if (_calcDrawnEdit() || (_calcDrag && _calcDrag.active)) e.preventDefault();
                });
                _exprWrap.addEventListener('touchmove', function(e) {
                    if (_calcDrag && _calcDrag.active && e.cancelable) e.preventDefault();
                }, { passive: false });
                _exprWrap.addEventListener('pointerdown', function(e) {
                    _calcLastTap.ptr = e.pointerType || 'mouse';
                    if (e.button > 0 || e.target === calcExpr || e.target.closest('.calc-ac-dropdown, button, a')) return;
                    if (!_calcDrawnMode()) {
                        if (calcExpr.getAttribute('inputmode') === 'none') {
                            if (document.activeElement === calcExpr) { _kbSyncSel(); try { calcExpr.blur(); } catch (err) {} }
                            calcExpr.setAttribute('inputmode', 'text');
                        }
                        return;
                    }
                    if (!_calcDrawnEdit()) return;
                    _calcDragEnd(false);
                    var d = { id: e.pointerId, x0: e.clientX, y0: e.clientY, x: e.clientX, y: e.clientY, scroll0: calcFormula ? calcFormula.scrollLeft : 0, active: false, panned: false, snap: null, edgeRaf: 0, timer: 0 };
                    d.timer = setTimeout(function() {
                        if (_calcDrag !== d) return;
                        _calcDragStart(d, _exprWrap);
                    }, 280);
                    _calcDrag = d;
                });
                window.addEventListener('pointermove', function(e) {
                    var d = _calcDrag;
                    if (!d || e.pointerId !== d.id) return;
                    d.x = e.clientX; d.y = e.clientY;
                    if (!d.active) {
                        var dx = d.x - d.x0, dy = d.y - d.y0;
                        // [EN] 16 px tolerancji drgnięcia kciuka na Androidzie podczas 280 ms przytrzymania
                        if (d.panned || (dx * dx + dy * dy) > 256) {
                            if (d.timer) { clearTimeout(d.timer); d.timer = 0; }
                            if (calcFormula && calcFormula.scrollWidth > calcFormula.clientWidth + 2) {
                                d.panned = true;
                                calcFormula.scrollLeft = d.scroll0 - dx;
                            } else {
                                _calcDragEnd(false);
                            }
                        }
                        return;
                    }
                    _calcDragMove(d);
                });
                ['pointerup', 'pointercancel'].forEach(function(ev) {
                    window.addEventListener(ev, function(/** @type {PointerEvent} */ e) {
                        var d = _calcDrag;
                        if (!d || (e.pointerId != null && e.pointerId !== d.id)) return;
                        _calcDragEnd(true);
                    });
                });
                // [EN] stuknięcie w rysunek nie zabiera fokusu polu (klawiatura nie mruga, Android nie chowa kreski)
                _exprWrap.addEventListener('mousedown', function(e) {
                    if (e.target === calcExpr || e.target.closest('.calc-ac-dropdown, button, a')) return;
                    if (_calcDrawnTap()) e.preventDefault();
                });
            }
        }

        /* ── Klawiatura matematyczna „Wzory” (spec 2026-12-02): stały pasek narzędzi (abc, ←, →, AC, ⌫),
           4 zakładki-chipy (+ − × ÷, f(x) log, sin cos, lim ∫), hybrydowy cornerHint (mini-znak / kropka),
           poziomy dymek wariantów i szablony z polami □. Dane: js/formula-keys.js (MATM0_FKEYS). ── */
        var _calcGridHtml = null, _fkPage = 'calc', _fkTab = 'basic', _fkHold = null, _fkPop = null, _fkSlideTipShown = false;
        var _kbBuilt = { calc: null, wzory: null }; // [EN] klawiatura poza ekranem (DocumentFragment) — renderCalcKeys
        var _fkRepeatTimer = 0, _fkRepeatIv = 0;
        var _kbSel = { start: 0, end: 0 }, _kbSelVal = '';
        var _calcIncompleteHint = null;
        var _calcChemEnvChips = null;
        var _calcLastTap = { ts: 0, x: 0, y: 0, ptr: '' };
        var FK_HOLD_MS = 360; // [EN] przytrzymanie: dłużej niż zwykłe stuknięcie, krócej niż systemowe menu

        function _kbSetSel(start, end) {
            _kbSel = { start: start, end: end };
            _kbSelVal = calcExpr ? calcExpr.value : '';
        }
        function _kbSyncSel() {
            if (!calcExpr) return;
            var len = calcExpr.value.length;
            var s = calcExpr.selectionStart != null ? Math.min(calcExpr.selectionStart, len) : len;
            var e = calcExpr.selectionEnd != null ? Math.min(calcExpr.selectionEnd, len) : s;
            _kbSetSel(s, e);
        }
        function _kbReadSel() {
            if (!calcExpr) return { start: 0, end: 0 };
            var len = calcExpr.value.length;
            if (document.activeElement === calcExpr && calcExpr.selectionStart != null) {
                return { start: Math.min(calcExpr.selectionStart, len), end: Math.min(calcExpr.selectionEnd, len) };
            }
            // [EN] Jeśli wartość zmieniła się poza padem Wzory (np. Liczby, historia, chip przykładu), kursor stoi na końcu
            if (_kbSelVal !== calcExpr.value) return { start: len, end: len };
            return { start: Math.min(_kbSel.start, len), end: Math.min(_kbSel.end, len) };
        }
        function _fkFocusNone(selStart, selEnd) {
            if (!calcExpr) return;
            calcExpr.setAttribute('inputmode', 'none');
            try { calcExpr.focus({ preventScroll: true }); } catch (err) { try { calcExpr.focus(); } catch (e2) {} }
            try { calcExpr.setSelectionRange(selStart, selEnd); } catch (err) {}
            _kbSetSel(selStart, selEnd);
        }
        function _fkFocusText(opts) {
            if (!calcExpr) return;
            var sel = _kbReadSel();
            // [EN] iOS Safari / Android Chrome: force blur tylko z przycisku abc albo gdy pole miało inputmode="none" — inaczej blur ubija dwuklik „Wklej”
            var forceBlur = !!(opts && opts.force) || calcExpr.getAttribute('inputmode') === 'none';
            if (document.activeElement === calcExpr && forceBlur) { try { calcExpr.blur(); } catch (err) {} }
            calcExpr.setAttribute('inputmode', 'text');
            try { calcExpr.focus(); } catch (err) {}
            try { calcExpr.setSelectionRange(sel.start, sel.end); } catch (err) {}
            _kbSyncSel();
            if (typeof _syncKbOpen === 'function') _syncKbOpen();
        }
        function _fkActiveSlotIdx(raw) {
            var FK = window.MATM0_FKEYS;
            if (!FK || !raw || raw.indexOf(FK.SLOT) < 0) return -1;
            var sel = _kbReadSel();
            return FK.activeSlotIndex(raw, sel.start, sel.end);
        }
        function _fkRefreshFormulaSlot() {
            if (_fxIsTree && _ftState && _ftExact) { _syncCalcDrawn(); return true; }
            if (!calcExpr || !window.MATM0_FKEYS) return false;
            if (calcExpr.value.indexOf(window.MATM0_FKEYS.SLOT) < 0) return false;
            updateCalcFormula(calcExpr.value);
            return true;
        }
        function _fkStopRepeat() {
            if (_fkRepeatTimer) { clearTimeout(_fkRepeatTimer); _fkRepeatTimer = 0; }
            if (_fkRepeatIv) { clearInterval(_fkRepeatIv); _fkRepeatIv = 0; }
        }
        var _fkAbcTimer = 0, _fkAbcSuppressClick = false, _fkAbcCancel = null;
        function _fkAbcDisarm() {
            if (_fkAbcTimer) { clearTimeout(_fkAbcTimer); _fkAbcTimer = 0; }
            if (_fkAbcCancel) { _fkAbcCancel(); _fkAbcCancel = null; }
        }
        // [EN] przytrzymanie abc >= FK_HOLD_MS: paleta liter; krótkie stuknięcie zostaje synchronicznym click -> _fkFocusText (iOS)
        function _fkAbcArm(e, btn) {
            _fkAbcDisarm();
            _fkAbcSuppressClick = false;
            var x0 = e ? e.clientX : 0, y0 = e ? e.clientY : 0;
            var onMove = function(ev) { if (Math.hypot(ev.clientX - x0, ev.clientY - y0) > 8) _fkAbcDisarm(); };
            _fkAbcCancel = function() {
                btn.removeEventListener('pointerup', _fkAbcDisarm);
                btn.removeEventListener('pointercancel', _fkAbcDisarm);
                btn.removeEventListener('pointerleave', _fkAbcDisarm);
                btn.removeEventListener('pointermove', onMove);
            };
            btn.addEventListener('pointerup', _fkAbcDisarm);
            btn.addEventListener('pointercancel', _fkAbcDisarm);
            btn.addEventListener('pointerleave', _fkAbcDisarm);
            btn.addEventListener('pointermove', onMove);
            _fkAbcTimer = setTimeout(function() {
                _fkAbcTimer = 0;
                _fkAbcDisarm();
                _fkAbcSuppressClick = true;
                if (calcExpr) calcExpr.setAttribute('inputmode', 'none');
                hapticTap(10);
                _fkOpenAbcSheet(btn);
            }, FK_HOLD_MS);
        }
        function _fkOpenAbcSheet(anchorBtn) {
            var FK = window.MATM0_FKEYS;
            if (!FK || !FK.ABC_VARS) return;
            _fkClosePop();
            var pop = document.createElement('div');
            pop.className = 'calc-alt-pop calc-abc-pop'; // [EN] wygląd i ruch jak każdy dymek wariantów
            pop.setAttribute('role', 'dialog');
            pop.setAttribute('aria-label', 'Paleta zmiennych a–z');
            FK.ABC_VARS.forEach(function(ch) {
                var o = document.createElement('button');
                o.type = 'button';
                o.className = 'calc-alt-opt calc-abc-opt no-haptic';
                o.textContent = ch;
                o.setAttribute('aria-label', 'litera ' + ch);
                pop.appendChild(o);
            });
            pop.addEventListener('mousedown', function(ev) { ev.preventDefault(); });
            pop.addEventListener('click', function(ev) {
                var o = (/** @type {Element} */ (ev.target)).closest('.calc-abc-opt');
                if (!o) return;
                _fkClosePop();
                _fkDo({ label: o.textContent, ins: o.textContent, fresh: true });
                if (_fkPage === 'wzory' && _fkTab !== 'basic') _renderFkTabKeys('basic');
            });
            document.body.appendChild(pop);
            _fkPop = pop; // [EN] wspólne zamykanie: _fkClosePop, klik poza paletą, Escape
            var r = anchorBtn.getBoundingClientRect(), pw = pop.offsetWidth, ph = pop.offsetHeight;
            var left = Math.min(Math.max(8, r.left + r.width / 2 - pw / 2), window.innerWidth - pw - 8);
            // [EN] audyt #89: paleta liter otwiera się pod paskiem narzędzi (nad klawiszami), żeby nie zasłaniać pola wzoru
            var below = r.bottom + ph + 8 <= window.innerHeight - 8;
            var top = below ? r.bottom + 8 : Math.max(8, Math.min(r.top - ph - 8, window.innerHeight - ph - 8));
            var originX = Math.max(12, Math.min(pw - 12, Math.round(r.left + r.width / 2 - left)));
            pop.style.left = Math.round(left) + 'px';
            pop.style.top = Math.round(top) + 'px';
            pop.style.setProperty('--pop-origin', originX + 'px ' + (below ? '0%' : '100%'));
            requestAnimationFrame(function() { if (_fkPop === pop) pop.classList.add('is-open'); });
        }
        function _fkUtilDown(e, utilBtn) {
            var id = utilBtn.dataset.kbUtil;
            if (id === 'abc') {
                // [EN] blur + inputmode="text" już w pointerdown, a focus() wyłącznie w click (iOS Safari wymaga click do wysunięcia klawiatury OS; osobna klatka = WebKit nie scala blur+focus)
                if (calcExpr) {
                    var vv = window.visualViewport;
                    var kbVis = !!vv && (window.innerHeight - vv.height > 120);
                    if (document.activeElement === calcExpr && (calcExpr.getAttribute('inputmode') === 'none' || !kbVis)) {
                        _kbSyncSel();
                        try { calcExpr.blur(); } catch (err) {}
                    }
                    calcExpr.setAttribute('inputmode', 'text');
                }
                _fkAbcArm(e, utilBtn);
                return;
            }
            var FK = window.MATM0_FKEYS;
            var utilDef = FK && FK.UTILITY_KEYS ? FK.UTILITY_KEYS.find(function(u) { return u.id === id; }) : null;
            if (utilDef && utilDef.alts && utilDef.alts.length) {
                _fkPointerDown(e, utilBtn, utilDef);
                return;
            }
            _fkRunUtil(id, { keepFocus: false });
            if (id === 'bksp') {
                _fkStopRepeat();
                _fkRepeatTimer = setTimeout(function() {
                    _fkRepeatTimer = 0;
                    _fkRepeatIv = setInterval(function() { _fkRunUtil('bksp', { keepFocus: false }); }, 65);
                }, 420);
            }
        }
        // [EN] audyt #90: ArrowLeft/← wewnątrz początkowego „lim …” nie wychodzi przed „lim” na poz. 0 (wpisanie litery dawało „nlim”)
        function _calcClampLimLeft(v, s0, e0, dir, ms) {
            if (dir < 0 && s0 > 0 && ms && ms.selStart === 0 && ms.selEnd === 0 && /^\s*lim\s+/i.test(v)) {
                return { selStart: s0, selEnd: e0, exit: false };
            }
            return ms;
        }
        // [EN] reakcja: „CO2+” na samym końcu to na razie ładunek (CO₂⁺, mały kursor u góry) — → robi z niego plus między wzorami
        function _calcChemPlus(sel, keepFocus) {
            var C = window.MATM0_CHEM, v = calcExpr ? calcExpr.value : '';
            if (!C || !sel || sel.start !== sel.end || sel.start !== v.length) return false;
            var t = C.chargeTail(v);
            if (!t) return false;
            var nv = v.slice(0, t.at) + ' +';
            STATE.calc.justEvaluated = false;
            _calcCommitValue(nv, nv.length, nv.length, { skipSel: true });
            _fkApplySel(nv.length, nv.length, keepFocus);
            liveEval();
            return true;
        }
        function _fkRunUtil(id, opts) {
            _calcLastTap.ts = 0;
            var keepFocus = !!(opts && opts.keepFocus);
            var FK = window.MATM0_FKEYS;
            if (!calcExpr) return;
            if (id === 'abc') { _fkFocusText({ force: true }); return; }
            if (id === 'ac') { handleCalcAction('AC'); _kbSetSel(0, 0); return; }
            if (id === 'right' && _calcChemPlus(_kbReadSel(), keepFocus)) return;
            if (id === 'up' || id === 'down') {
                _calcVertical(id === 'down', { keepFocus: keepFocus });
                return;
            }
            if (id === 'left' || id === 'right') {
                var ftLR = _ftActive(true);
                if (ftLR && window.MATM0_FTREE && !window.MATM0_FTREE.isTreeEmpty(ftLR.tree)) {
                    _ftMoveHoriz(ftLR, id === 'right' ? 1 : -1, keepFocus);
                    return;
                }
                if (!FK) return;
                var sel = _kbReadSel(), dir = id === 'right' ? 1 : -1;
                var model = _calcDrawnEdit() ? _calcModelFor(calcExpr.value) : null;
                var next;
                if (model) {
                    var ms = _calcClampLimLeft(calcExpr.value, sel.start, sel.end, dir, window.MATM0_FMODEL.step(model, sel.start, sel.end, _calcExitPos === sel.start && sel.start === sel.end, dir));
                    _calcExitPos = ms.exit ? ms.selStart : -1;
                    next = { selStart: ms.selStart, selEnd: ms.selEnd };
                } else {
                    next = FK.moveCursor(calcExpr.value, sel.start, sel.end, dir);
                    if (sel.start === sel.end && next.selStart === next.selEnd && _calcDrawnEdit()) { // [EN] rysunek (urwany ogon): krok po przystankach DOM
                        var st = _calcDrawnStep(calcExpr.value, sel.start, dir);
                        _calcExitPos = st.exit ? st.pos : -1;
                        next = { selStart: st.pos, selEnd: st.pos };
                    } else {
                        _calcExitPos = -1;
                    }
                }
                if (id === 'right' && sel.start < calcExpr.value.length && next.selStart === calcExpr.value.length) _calcTapText = false;
                _fkApplySel(next.selStart, next.selEnd, keepFocus);
                _fkRefreshFormulaSlot();
                _syncCalcDrawn();
                return;
            }
            if (id === 'bksp' || id === 'row') {
                STATE.calc.justEvaluated = false;
                _calcExitPos = -1;
                var ftBR = _ftActive(true);
                if (ftBR && window.MATM0_FTREE && !window.MATM0_FTREE.isTreeEmpty(ftBR.tree)) {
                    var nextBR = id === 'row' ? window.MATM0_FTREE.newRow(ftBR) : window.MATM0_FTREE.backspace(ftBR);
                    _ftCommit(nextBR, { keepFocus: keepFocus });
                    return;
                }
                if (!FK) { if (id === 'bksp') handleCalcAction('⌫'); return; }
                var curSel = _kbReadSel();
                var editBR = function(v) {
                    return id === 'row' ? FK.newRow(v, curSel.start, curSel.end) // [EN] ↵: nowy wiersz klamry / kolejne pole listy
                        : _calcUnitBksp(v, curSel.start, curSel.end) || FK.smartBackspace(v, curSel.start, curSel.end);
                };
                var res = editBR(calcExpr.value);
                var valChanged = calcExpr.value !== res.value;
                if (valChanged) _calcCommitValue(res.value, res.selStart, res.selEnd, { skipSel: true, carry: _carryFollow(editBR) });
                _fkApplySel(res.selStart, res.selEnd, keepFocus);
                if (!valChanged) { _fkRefreshFormulaSlot(); _syncCalcDrawn(); }
                liveEval();
            }
        }
        function _fkKeyAt(btn) { // [EN] widok klawisza: klawisz zmiennej zależy od pola (lim n→… → n)
            var FK = window.MATM0_FKEYS, pages = FK && FK.PAGES;
            var host = btn && btn.closest ? btn.closest('[data-kb-page]') : null;
            var tabId = (host && host.dataset.kbPage) || _fkTab;
            var raw = pages && pages[tabId] ? pages[tabId][+btn.dataset.fk] : null;
            return raw ? FK.view(raw, calcExpr ? calcExpr.value : '') : null;
        }
        // [EN] Kropkowane pole □ (jednakowe na iOS/Android/macOS, zachowuje „□” w textContent) i piętrowe symbole na klawiszach
        function _fkSr(ch) {
            var s = document.createElement('span');
            s.className = 'fk-slot-ch';
            s.textContent = ch;
            return s;
        }
        function _fkSlotNode() {
            var box = document.createElement('span');
            box.className = 'fk-slot';
            box.appendChild(_fkSr('\u25A1'));
            return box;
        }
        function _fkInline(str) {
            var frag = document.createDocumentFragment();
            var parts = str.split('\u25A1');
            for (var i = 0; i < parts.length; i++) {
                if (parts[i]) frag.appendChild(document.createTextNode(parts[i]));
                if (i < parts.length - 1) frag.appendChild(_fkSlotNode());
            }
            return frag;
        }
        function _fkExprInline(str) {
            var powM = /^(.+)\^(.+)$/.exec(str);
            if (powM) {
                var fragP = document.createDocumentFragment();
                fragP.appendChild(_fkInline(powM[1]));
                var supP = document.createElement('span');
                supP.className = 'fk-sup';
                supP.appendChild(_fkSr('^'));
                supP.appendChild(_fkInline(powM[2]));
                fragP.appendChild(supP);
                return fragP;
            }
            var supU = /^(.+)([²³])$/.exec(str);
            if (supU) {
                var fragU = document.createDocumentFragment();
                fragU.appendChild(_fkInline(supU[1]));
                var supN = document.createElement('span');
                supN.className = 'fk-sup';
                supN.dataset.v = supU[2] === '²' ? '2' : '3';
                supN.appendChild(_fkSr(supU[2]));
                fragU.appendChild(supN);
                return fragU;
            }
            return _fkInline(str);
        }
        function _fkFracNode(numStr, denStr) {
            var frac = document.createElement('span');
            frac.className = 'fk-frac';
            var num = document.createElement('span');
            num.className = 'fk-frac-num';
            num.appendChild(_fkExprInline(numStr));
            var bar = document.createElement('span');
            bar.className = 'fk-frac-bar';
            bar.appendChild(_fkSr('/'));
            var den = document.createElement('span');
            den.className = 'fk-frac-den';
            den.appendChild(_fkExprInline(denStr));
            frac.append(num, bar, den);
            return frac;
        }
        function _fkSetLabel(el, text) {
            // 0. Macierz [2×2] / [3×3] — miniaturowa siatka slotów w nawiasach (textContent zostaje [2×2]/[3×3])
            var matM = /^\[(\d)×(\d)\]$/.exec(text);
            if (matM) {
                var mr = +matM[1], mc = +matM[2];
                var wrapM = document.createElement('span');
                wrapM.className = 'fk-mat fk-mat--' + mr;
                var gridM = document.createElement('span');
                gridM.className = 'fk-mat-grid';
                gridM.style.gridTemplateColumns = 'repeat(' + mc + ', 1fr)';
                for (var mi = 0; mi < mr * mc; mi++) {
                    var cellM = document.createElement('span');
                    cellM.className = 'fk-mat-cell';
                    gridM.appendChild(cellM);
                }
                wrapM.append(_fkSr(text), gridM);
                el.replaceChildren(wrapM);
                return;
            }
            // 1. Granice piętrowe: lim_{x→□}, lim_{x→□⁺}, lim_{x→□⁻}
            var limM = /^lim_\{(.+)\}$/.exec(text);
            if (limM) {
                var lim = document.createElement('span');
                lim.className = 'fk-lim';
                var limOp = document.createElement('span');
                limOp.className = 'fk-lim-op';
                limOp.textContent = 'lim';
                var limSub = document.createElement('span');
                limSub.className = 'fk-lim-sub';
                limSub.appendChild(_fkInline(limM[1]));
                lim.append(limOp, _fkSr('_{'), limSub, _fkSr('}'));
                el.replaceChildren(lim);
                return;
            }
            // 2. Pochodne piętrowe: d/dx □, d²/dx² □, d^□/dx^□ □, d/d□ □
            var derivM = /^(d(?:\^\u25A1|[²³])?)\/(d(?:x(?:\^\u25A1|[²³])?|\u25A1)) (\u25A1)$/.exec(text);
            if (derivM) {
                var wrapD = document.createElement('span');
                wrapD.className = 'fk-deriv';
                wrapD.append(_fkFracNode(derivM[1], derivM[2]), _fkSr(' '), _fkSlotNode());
                el.replaceChildren(wrapD);
                return;
            }
            // 3. Całka oznaczona ∫_□^□ i suma Σ_k=□^□ — znak z granicami w stosiku (dolna, górna)
            var intM = /^([∫Σ])_(.+)\^(.+)$/.exec(text);
            if (intM) {
                var wrapI = document.createElement('span');
                wrapI.className = intM[1] === 'Σ' ? 'fk-int fk-int--sum' : 'fk-int';
                var sym = document.createElement('span');
                sym.className = 'fk-int-sym';
                sym.textContent = intM[1];
                var stack = document.createElement('span');
                stack.className = 'fk-op-stack';
                var lo = document.createElement('span');
                lo.className = 'fk-op-sub';
                lo.append(_fkSr('_'), _fkInline(intM[2]));
                var hi = document.createElement('span');
                hi.className = 'fk-op-sup';
                hi.append(_fkSr('^'), _fkInline(intM[3]));
                if (intM[1] === 'Σ') wrapI.append(hi, sym, lo); // [EN] Σ: granice nad i pod znakiem, jak na kartce
                else { stack.append(lo, hi); wrapI.append(sym, stack); }
                el.replaceChildren(wrapI);
                return;
            }
            // 4. Ułamki piętrowe: □ □/□, □/□, 1/□
            var mixM = /^(\u25A1) (\u25A1)\/(\u25A1)$/.exec(text);
            if (mixM) {
                var mix = document.createElement('span');
                mix.className = 'fk-mixed';
                mix.append(_fkSlotNode(), _fkSr(' '), _fkFracNode(mixM[2], mixM[3]));
                el.replaceChildren(mix);
                return;
            }
            var fracM = /^(\u25A1|1|π)\/(\u25A1|\d)$/.exec(text); // [EN] też π/2…π/6 (warianty π) piętrowo
            if (fracM) {
                el.replaceChildren(_fkFracNode(fracM[1], fracM[2]));
                return;
            }
            // 5. Pierwiastki: ^□√□ oraz √□, ∛□, ∜□, ⁿ√□ — jeden spójny znak √ ze stopniem w „haczyku”
            var nthRootM = /^\^(\u25A1)√(.*)$/.exec(text);
            if (nthRootM) {
                var nr = document.createElement('span');
                nr.className = 'fk-root fk-root--nth';
                var ni = document.createElement('span');
                ni.className = 'fk-root-idx';
                ni.append(_fkSr('^'), _fkSlotNode());
                nr.append(ni, document.createTextNode('√'));
                var nFrag = document.createDocumentFragment();
                nFrag.append(nr, _fkInline(nthRootM[2]));
                el.replaceChildren(nFrag);
                return;
            }
            var m = /^(ⁿ√|[√∛∜])(.*)$/.exec(text);
            if (m) {
                var idx = { 'ⁿ√': 'n', '∛': '3', '∜': '4' }[m[1]];
                var r = document.createElement('span');
                r.className = 'fk-root';
                if (idx) { var i = document.createElement('span'); i.className = 'fk-root-idx'; i.textContent = idx; r.appendChild(i); }
                r.appendChild(document.createTextNode('√'));
                var rFrag = document.createDocumentFragment();
                rFrag.append(r, _fkInline(m[2]));
                el.replaceChildren(rFrag);
                return;
            }
            // 6. Potęgi i indeksy górne: □^□, e^□, □², □³, sin², cos², tg²
            if (/^.+\^.+$/.test(text) || /^.+[²³]$/.test(text)) {
                el.replaceChildren(_fkExprInline(text));
                return;
            }
            // 7. Indeks dolny: □_□, log_□, a_n, a_1, a_n= („=” za indeksem, nie w nim)
            var sub = /^([^_]+)_([^=]+)(=?)$/.exec(text);
            if (sub) { // [EN] □_□, log_□: drugie pole niżej i mniejsze — „_” nie mówił, że to indeks dolny (2026-12-07)
                var s = document.createElement('span');
                s.className = 'fk-sub';
                s.appendChild(_fkInline(sub[2]));
                var subFrag = document.createDocumentFragment();
                subFrag.append(_fkInline(sub[1]), s);
                if (sub[3]) subFrag.append(document.createTextNode('='));
                if (sub[2].indexOf('\u25A1') < 0) { // [EN] etykieta klawisza jest flexem, a w nim vertical-align nie działa: „n” stało na linii litery
                    var subLine = document.createElement('span');
                    subLine.appendChild(subFrag);
                    el.replaceChildren(subLine);
                    return;
                }
                el.replaceChildren(subFrag);
                return;
            }
            // 8. Pozostałe etykiety z □: (□), |□|, □°□′, □°□′□″, ∫ □ dx, (□)′
            if (text.indexOf('\u25A1') >= 0) {
                el.replaceChildren(_fkInline(text));
                return;
            }
            el.textContent = text;
        }
        function _syncFkScrollFade(el) {
            if (!el) return;
            var max = el.scrollWidth - el.clientWidth, sl = Math.abs(el.scrollLeft);
            el.classList.toggle('can-scroll-start', max > 2 && sl > 2);
            el.classList.toggle('can-scroll-end', max > 2 && max - sl > 2);
        }
        function _fkFillKey(b, k) { // [EN] napis, hybrydowy cornerHint (mini-znak albo kropka) i aria
            var FK = window.MATM0_FKEYS;
            b.replaceChildren();
            b.classList.remove('has-alt-dot');
            var lab = document.createElement('span');
            lab.className = 'calc-btn-label';
            _fkSetLabel(lab, k.label);
            b.appendChild(lab);
            var hint = FK.cornerHint(k);
            if (hint.dot) {
                b.classList.add('has-alt-dot');
            } else {
                ['tl', 'tr'].forEach(function(c) {
                    if (!hint[c]) return;
                    var s = document.createElement('span');
                    s.className = 'calc-btn-alt calc-btn-alt--' + c;
                    s.setAttribute('aria-hidden', 'true');
                    _fkSetLabel(s, hint[c]);
                    b.appendChild(s);
                });
            }
            var aria = k.aria || k.label;
            if (k.alts && k.alts.length) aria += '; przytrzymaj: ' + k.alts.map(function(a) { return a.aria || a.label; }).join(', ');
            b.setAttribute('aria-label', aria);
        }
        function _fkRefreshVar() { // [EN] po każdej zmianie pola: klawisz zmiennej pokazuje literę z granicy (wszystkie pre-mounted strony)
            if (_fkPage === 'calc' || !calcGrid) return;
            calcGrid.querySelectorAll('.calc-btn[data-var]').forEach(function(b) {
                var k = _fkKeyAt(b);
                if (k && b.dataset.var !== k.label) { b.dataset.var = k.label; _fkFillKey(b, k); }
            });
        }
        function _fkMakeSvg(id) {
            var svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
            svg.setAttribute('class', 'ui-icon');
            svg.setAttribute('aria-hidden', 'true');
            var use = document.createElementNS('http://www.w3.org/2000/svg', 'use');
            use.setAttribute('href', '#' + id);
            svg.appendChild(use);
            return svg;
        }
        var _fkPageAnims = [];
        var _fkAnimGen = 0;
        function _fkStopPageAnims() {
            _fkAnimGen++;
            while (_fkPageAnims.length) {
                var a = _fkPageAnims.pop();
                try { a.cancel(); } catch (_) {}
            }
            if (!calcGrid) return;
            calcGrid.querySelectorAll('.calc-kb-page').forEach(function(pg) {
                pg.classList.remove('is-leaving');
                pg.style.willChange = '';
            });
        }
        function _fkTabClip(idx, count) {
            var n = count || 4;
            var pct = 100 / n;
            var rIdx = (n - 1) - idx;
            return 'inset(0px calc(' + (rIdx * pct) + '% + ' + rIdx + 'px) 0px calc(' + (idx * pct) + '% + ' + idx + 'px) round 9px)';
        }
        function _renderFkTabKeys(tabId, opts) {
            var FK = window.MATM0_FKEYS;
            if (!FK || !calcGrid) return;
            var prevTab = _fkTab;
            var prevIdx = FK.TABS.findIndex(function(t) { return t.id === prevTab; });
            var nextIdx = FK.TABS.findIndex(function(t) { return t.id === tabId; });
            if (nextIdx < 0) nextIdx = 0;
            var tabDef = FK.TABS[nextIdx];
            var animate = !(opts && opts.animate === false) && prevIdx >= 0 && prevIdx !== nextIdx;
            _fkTab = tabDef.id;
            _fkStopPageAnims();
            var activeLayer = calcGrid.querySelector('.calc-kb-tabs-active');
            if (activeLayer) {
                var targetClip = _fkTabClip(nextIdx, FK.TABS.length);
                if (!animate) {
                    activeLayer.style.transition = 'none';
                    activeLayer.style.clipPath = targetClip;
                    void activeLayer.offsetWidth;
                    activeLayer.style.transition = '';
                } else {
                    activeLayer.style.clipPath = targetClip;
                }
            }
            calcGrid.querySelectorAll('.calc-kb-tab').forEach(function(el) {
                var on = el.dataset.kbTab === _fkTab;
                el.classList.toggle('is-active', on);
                el.setAttribute('aria-selected', on ? 'true' : 'false');
                el.tabIndex = on ? 0 : -1;
            });
            var prevPage = null;
            var nextPage = null;
            calcGrid.querySelectorAll('.calc-kb-page').forEach(function(pg) {
                var id = pg.dataset.kbPage;
                var on = id === _fkTab;
                if (id === prevTab) prevPage = pg;
                if (on) nextPage = pg;
                pg.classList.toggle('calc-kb-keys', on);
                pg.setAttribute('aria-hidden', on ? 'false' : 'true');
                if ('inert' in pg) pg.inert = !on;
            });
            if (animate && nextPage && typeof nextPage.animate === 'function') {
                var gen = _fkAnimGen;
                var reduced = _isReducedMotion();
                var dir = nextIdx > prevIdx ? 1 : -1;
                if (prevPage && prevPage !== nextPage && typeof prevPage.animate === 'function') {
                    prevPage.classList.add('is-leaving');
                    prevPage.style.willChange = reduced ? 'opacity' : 'transform, opacity';
                    var outKf = reduced
                        ? [{ opacity: 1 }, { opacity: 0 }]
                        : [{ transform: 'translate3d(0,0,0)', opacity: 1 }, { transform: 'translate3d(' + (-dir * 16) + 'px,0,0)', opacity: 0 }];
                    var outAnim = prevPage.animate(outKf, {
                        duration: reduced ? 70 : 140,
                        easing: 'cubic-bezier(0.23, 1, 0.32, 1)',
                        fill: 'forwards',
                        composite: 'replace'
                    });
                    _fkPageAnims.push(outAnim);
                    var finishOut = function() {
                        if (gen !== _fkAnimGen) return;
                        prevPage.classList.remove('is-leaving');
                        prevPage.style.willChange = '';
                        try { outAnim.cancel(); } catch (_) {}
                    };
                    outAnim.onfinish = finishOut;
                    outAnim.oncancel = function() { prevPage.style.willChange = ''; };
                }
                nextPage.style.willChange = reduced ? 'opacity' : 'transform, opacity';
                var inKf = reduced
                    ? [{ opacity: 0 }, { opacity: 1 }]
                    : [{ transform: 'translate3d(' + (dir * 16) + 'px,0,0)', opacity: 0 }, { transform: 'translate3d(0,0,0)', opacity: 1 }];
                var inAnim = nextPage.animate(inKf, {
                    duration: reduced ? 90 : 220,
                    easing: 'cubic-bezier(0.23, 1, 0.32, 1)',
                    composite: 'replace'
                });
                _fkPageAnims.push(inAnim);
                inAnim.onfinish = function() { if (gen === _fkAnimGen) nextPage.style.willChange = ''; };
                inAnim.oncancel = function() { nextPage.style.willChange = ''; };
            }
            _fkRefreshVar();
            if (tabDef.scroll && nextPage) {
                if (prevTab !== tabDef.id) nextPage.scrollLeft = 0;
                _syncFkScrollFade(nextPage);
            }
        }
        function renderCalcKeys(page) {
            if (!calcGrid) return;
            if (_calcGridHtml === null) _calcGridHtml = calcGrid.innerHTML;
            _fkClosePop();
            _fkStopRepeat();
            var FK = window.MATM0_FKEYS;
            var isWzory = page === 'wzory' && FK && FK.PAGES;
            var nextPage = isWzory ? 'wzory' : 'calc';
            // [EN] zbudowana klawiatura czeka w pamięci (pomiar 2026-12-11: budowa Wzory od zera w tym samym zadaniu
            //      co animacja przełącznika = 30–55 ms w WebKicie); listenery są delegowane na calcGrid, więc węzły wracają żywe
            if (nextPage !== _fkPage && calcGrid.firstChild) {
                _clearCalcBtnPress();
                var stash = document.createDocumentFragment();
                while (calcGrid.firstChild) stash.appendChild(calcGrid.firstChild);
                _kbBuilt[_fkPage] = stash;
            }
            _fkPage = nextPage;
            calcGrid.classList.toggle('calc-grid--wzory', !!isWzory);
            var kept = _kbBuilt[nextPage];
            _kbBuilt[nextPage] = null;
            if (!isWzory) {
                if (calcExpr && calcExpr.getAttribute('inputmode') === 'none') calcExpr.setAttribute('inputmode', 'text');
                if (kept) calcGrid.replaceChildren(kept); else calcGrid.innerHTML = _calcGridHtml;
                _syncCalcDrawn();
                requestAnimationFrame(function() { fitCalcLayout(); });
                return;
            }
            calcGrid.replaceChildren(kept || _buildWzoryKeys());
            _fkRefreshVar(); // [EN] klawisz zmiennej zależy od pola (lim n→… → n); zbudowana wcześniej klawiatura ma x
            _renderFkTabKeys(_fkTab, { animate: false });
            requestAnimationFrame(function() { fitCalcLayout(); });
        }
        function _buildWzoryKeys() { // [EN] klawiatura Wzory jako fragment: renderCalcKeys albo z wyprzedzeniem w wolnej chwili (pierwsze przełączenie bez budowy)
            var FK = window.MATM0_FKEYS;
            var utilBar = document.createElement('div');
            utilBar.className = 'calc-kb-util';
            utilBar.setAttribute('role', 'toolbar');
            utilBar.setAttribute('aria-label', 'Narzędzia klawiatury');
            FK.UTILITY_KEYS.forEach(function(u) {
                var b = document.createElement('button');
                b.type = 'button';
                b.className = 'calc-kb-util-btn calc-kb-util-btn--' + u.id + ' no-haptic';
                b.dataset.kbUtil = u.id;
                b.setAttribute('aria-label', u.id === 'abc' ? 'Klawiatura tekstowa (pisz po polsku); przytrzymaj: szybka paleta liter a–z' : u.aria);
                if (u.id === 'abc') b.classList.add('has-alt-dot');
                if (u.icon) b.appendChild(_fkMakeSvg(u.icon));
                else b.textContent = u.label;
                if (u.alts && u.alts.length) {
                    var uh = FK.cornerHint(u);
                    if (uh.tr) {
                        var us = document.createElement('span');
                        us.className = 'calc-btn-alt calc-btn-alt--tr';
                        us.setAttribute('aria-hidden', 'true');
                        us.textContent = uh.tr;
                        b.appendChild(us);
                    }
                }
                utilBar.appendChild(b);
            });
            var tabBar = document.createElement('div');
            tabBar.className = 'calc-kb-tabs';
            tabBar.setAttribute('role', 'tablist');
            tabBar.setAttribute('aria-label', 'Kategorie klawiatury matematycznej');
            var activeLayer = document.createElement('div');
            activeLayer.className = 'calc-kb-tabs-active';
            activeLayer.setAttribute('aria-hidden', 'true');
            FK.TABS.forEach(function(t) {
                var b = document.createElement('button');
                b.type = 'button';
                b.className = 'calc-kb-tab no-haptic';
                b.setAttribute('role', 'tab');
                b.dataset.kbTab = t.id;
                b.textContent = t.label;
                b.setAttribute('aria-label', t.aria);
                tabBar.appendChild(b);
                var copy = document.createElement('span');
                copy.className = 'calc-kb-tab-copy';
                copy.textContent = t.label;
                activeLayer.appendChild(copy);
            });
            tabBar.appendChild(activeLayer);
            // [EN] Pre-mount wszystkich 4 stron klawiatury Wzory raz w jednej komórce grid (0 DOM/reflow przy zmianie zakładki)
            var viewport = document.createElement('div');
            viewport.className = 'calc-kb-viewport';
            var exprVal = calcExpr ? calcExpr.value : '';
            FK.TABS.forEach(function(t) {
                var pg = document.createElement('div');
                pg.className = 'calc-kb-page calc-kb-page--cols-' + t.cols + (t.scroll ? ' calc-kb-page--scroll h-fade' : '');
                pg.dataset.kbPage = t.id;
                var container = pg;
                if (t.scroll) {
                    pg.setAttribute('data-no-fade', '');
                    var inner = document.createElement('div');
                    inner.className = 'calc-kb-scroll-grid';
                    pg.appendChild(inner);
                    container = inner;
                    pg.addEventListener('scroll', function() { _syncFkScrollFade(pg); }, { passive: true });
                    // [EN] Gdy po przytrzymaniu na trig otworzy się dymek wariantów, ruch palca po dymku nie może uruchomić natywnego scrollu pan-x + pointercancel
                    pg.addEventListener('touchmove', function(e) {
                        if (_fkPop && _fkHold && _fkHold.inScroll && e.cancelable) e.preventDefault();
                    }, { passive: false });
                    if (typeof ResizeObserver !== 'undefined') {
                        new ResizeObserver(function() { _syncFkScrollFade(pg); }).observe(pg);
                    }
                }
                var keys = FK.PAGES[t.id] || [];
                keys.forEach(function(raw, i) {
                    if (raw.gap) { // [EN] puste pole siatki: nie klawisz, nic nie robi
                        var g = document.createElement('span');
                        g.className = 'calc-kb-gap';
                        g.setAttribute('aria-hidden', 'true');
                        container.appendChild(g);
                        return;
                    }
                    var k = FK.view(raw, exprVal);
                    var b = document.createElement('button');
                    b.type = 'button';
                    // [EN] audyt #91: równe rozmiary dla wszystkich funkcji odwrotnych/area (arctg, artgh jak arcsin, arsinh)
                    var isLongWord = k.cls === 'word' && (k.label.length > 5 || /^ar[a-z]{3,}$/.test(k.label)) && !/^lim_\{/.test(k.label);
                    var isCompactFn = k.cls === 'fn' && k.label.length >= 4 && !/^(?:d(?:\^\u25A1|[²³])?\/|∫_)/.test(k.label);
                    b.className = 'calc-btn ' + (k.cls === 'word'
                        ? 'calc-btn--fn calc-btn--word' + (isLongWord ? ' calc-btn--long' : '')
                        : 'calc-btn--' + (k.cls || 'fn') + (isCompactFn ? ' calc-btn--compact' : ''));
                    b.dataset.fk = String(i);
                    if (raw.var) b.dataset.var = k.label;
                    _fkFillKey(b, k);
                    container.appendChild(b);
                });
                viewport.appendChild(pg);
            });
            var frag = document.createDocumentFragment();
            frag.append(utilBar, tabBar, viewport);
            return frag;
        }
        // [EN] zaznaczony fragment (nie puste □ ani zmienna w lim): klawisz go zastępuje, jak przy pisaniu, a drzewo zna tylko kursor
        function _fkOverRange(sel) {
            return sel.start !== sel.end && !_ftVarSel && !(sel.end === sel.start + 1 && calcExpr.value.charAt(sel.start) === window.MATM0_FKEYS.SLOT);
        }
        // [EN] Wynik w postaci dokładnej (2√3, 23/20) to jedna liczba, a potęga wzięłaby z niego tylko koniec (2√3² = 6) — zaraz po „=” obejmuje całość
        function _wrapExactForPow() {
            var v = calcExpr.value, sel = _calcReadCurSel();
            if (!STATE.calc.justEvaluated || !_equalsStepsKept || _equalsStepsKept.field !== v || sel.s !== v.length || sel.e !== v.length) return false;
            if (!/[√∛∜/+\-−·×]/.test(v.slice(1)) || /^\([^()]*\)$/.test(v)) return false;
            setCalcExpression('(' + v + ')', { focus: document.activeElement === calcExpr });
            _kbSetSel(v.length + 2, v.length + 2);
            return true;
        }
        function _fkDo(k, opts) {
            if (!k || !calcExpr) return;
            if (k.ins === '^' || /^pow/.test(k.smart || '')) _wrapExactForPow();
            if (k.util) { _fkRunUtil(k.util, opts); return; }
            var keepFocus = !!(opts && opts.keepFocus);
            var fromTab = _fkTab;
            var FK = window.MATM0_FKEYS, FT = window.MATM0_FTREE;
            if (k.act) {
                if (k.act === '=' || k.act === 'AC' || k.act === '⌫' || k.act === '()') {
                    handleCalcAction(k.act);
                    _kbSyncSel();
                    return;
                }
                // [EN] Cyfry, przecinek, % i działania w trybie Wzory: przez drzewo MATM0_FTREE (z fallbackiem insertTemplate)
                if ((k.act >= '0' && k.act <= '9') || k.act === '.') _beginFreshCalcAfterEquals();
                else STATE.calc.justEvaluated = false;
                var selA = _kbReadSel();
                var overA = _calcExceededLimit(calcExpr.value, selA.start, selA.end, k.act);
                if (overA) { _calcLimitNotice(overA); return; }
                var ftA = FT && !_fkOverRange(selA) ? _ftActive(true) : null;
                if (ftA) {
                    var baseA = _ftVarSel ? FT.backspace(ftA) : ftA;
                    _ftCommit(FT.insertChar(baseA, k.act), { keepFocus: keepFocus });
                    return;
                }
                var insA = _calcExitPrefix(k.act) + k.act;
                var editA = function(v) { return FK.insertTemplate(v, selA.start, selA.end, { label: k.label, ins: insA }); };
                var resA = editA(calcExpr.value);
                _calcCommitValue(resA.value, resA.selStart, resA.selEnd, { skipSel: true, carry: _carryFollow(editA) });
                _fkApplySel(resA.selStart, resA.selEnd, keepFocus);
                liveEval();
                return;
            }
            if (k.fresh) _beginFreshCalcAfterEquals(); else STATE.calc.justEvaluated = false;
            var sel = _kbReadSel();
            _calcExitPos = -1;
            var ftK = FT && !_fkOverRange(sel) ? _ftActive(true) : null;
            if (ftK) {
                var baseK = _ftVarSel ? FT.backspace(ftK) : ftK;
                var nextK = null;
                if (k.smart === 'frac') nextK = FT.insertNode(baseK, 'frac');
                else if (k.smart === 'pow') nextK = FT.insertNode(baseK, 'pow');
                else if (k.smart === 'pow2') nextK = FT.insertNode(baseK, 'pow', { exp: '2' });
                else if (k.smart === 'pow3') nextK = FT.insertNode(baseK, 'pow', { exp: '3' });
                else if (k.smart === 'sub') nextK = FT.insertNode(baseK, 'sub');
                else if (k.tpl) nextK = FT.insertTemplate(baseK, k.tpl);
                else if (k.ins) {
                    if (k.ins === ' mod ') nextK = FT.insertChar(baseK, 'mod');
                    else if (k.ins === '-∞') nextK = FT.insertText(baseK, '-∞');
                    else if (k.ins === '=') nextK = _ftOvertypeEq(baseK) || FT.insertChar(baseK, '=');
                    else if (k.ins.length === 1 && k.ins !== '→' && k.ins !== '⇌') nextK = FT.insertChar(baseK, k.ins);
                    else if (/^(?:π\/\d|a_[1n])$/.test(k.ins)) nextK = FT.insertTemplate(baseK, k.ins);
                }
                if (nextK) {
                    _ftCommit(nextK, { keepFocus: keepFocus, focusText: !!k.focus });
                    _fkMaybeAutoReturn(fromTab, k, keepFocus);
                    return;
                }
            }
            var editK = function(v) { return FK.insertTemplate(v, sel.start, sel.end, k); };
            var res = editK(calcExpr.value);
            _calcCommitValue(res.value, res.selStart, res.selEnd, { skipSel: true, carry: _carryFollow(editK) });
            _fkApplySel(res.selStart, res.selEnd, keepFocus, !!k.focus);
            _ftSyncFromField({ syncCursor: true, sel: { start: res.selStart, end: res.selEnd } });
            liveEval();
            _fkMaybeAutoReturn(fromTab, k, keepFocus);
        }
        var _fkDocMoveBound = false;
        function _fkFlushPendingTap() {
            // [EN] Szybkie pisanie dwoma kciukami: wciśnięcie kolejnego klawisza przed puszczeniem klawisza z wariantami (×, ÷, √□…) nie gubi pierwszego znaku
            if (_fkHold && !_fkPop) {
                var h = _fkHold;
                var hadTimer = !!h.timer;
                if (h.timer) clearTimeout(h.timer);
                _fkHold = null;
                if (!h.inScroll && hadTimer) _fkDo(h.key);
            }
        }
        function _fkPointerDown(e, btn, overrideKey) {
            var k = overrideKey || (btn.dataset.fk != null ? _fkKeyAt(btn) : window.MATM0_FKEYS && window.MATM0_FKEYS.EQ);
            _fkFlushPendingTap();
            _fkClosePop();
            if (!k) return;
            var scrollEl = btn.closest ? btn.closest('.calc-kb-page--scroll') : null;
            var hasHold = !!((k.alts && k.alts.length) || k.steps);
            if (!scrollEl && !hasHold) { _fkDo(k); return; } // nieprzewijane karty bez wariantów i gestu Kroki: 0 ms opóźnienia
            var hold = {
                btn: btn,
                key: k,
                hot: null,
                sticky: false,
                timer: 0,
                inScroll: !!scrollEl,
                scrollEl: scrollEl,
                startScrollLeft: scrollEl ? scrollEl.scrollLeft : 0,
                startX: e ? e.clientX : 0,
                startY: e ? e.clientY : 0,
                moved: false,
                pointerId: e ? e.pointerId : null
            };
            if (hasHold) {
                hold.timer = setTimeout(function() {
                    hold.timer = 0;
                    if (_fkHold !== hold || hold.moved) return;
                    if (hold.scrollEl && Math.abs(hold.scrollEl.scrollLeft - hold.startScrollLeft) > 4) { hold.moved = true; return; }
                    if (k.alts && k.alts.length) {
                        _fkOpenPop(hold);
                        if (hold.inScroll && hold.pointerId != null) {
                            try { btn.setPointerCapture(hold.pointerId); } catch (err) {}
                        }
                    }
                    hapticTap(10);
                }, FK_HOLD_MS);
            }
            _fkHold = hold;
            // [EN] Na przewijanej karcie trig NIE przechwytujemy pointera przed otwarciem dymku — inaczej iOS/Android przerywa płynny scroll palcem
            if (!scrollEl && e && e.pointerId != null) {
                try { btn.setPointerCapture(e.pointerId); } catch (err) {}
            }
        }
        function _fkSetHot(h, opt) {
            if (h.hot === opt) return;
            if (h.hot) h.hot.classList.remove('is-hot');
            h.hot = opt;
            if (opt) { opt.classList.add('is-hot'); hapticTap(6); }
        }
        function _fkPointerMove(e) {
            var h = _fkHold;
            if (!h) return;
            if (h.pointerId != null && e && e.pointerId != null && e.pointerId !== h.pointerId) return;
            if (h.inScroll && !_fkPop) {
                var dx = e.clientX - h.startX, dy = e.clientY - h.startY;
                if (Math.hypot(dx, dy) > 8) {
                    h.moved = true;
                    if (h.timer) { clearTimeout(h.timer); h.timer = 0; }
                    _clearCalcBtnPress();
                }
                return;
            }
            if (!_fkPop || h.sticky) return;
            var el = document.elementFromPoint(e.clientX, e.clientY);
            var opt = el && el.closest ? el.closest('.calc-alt-opt') : null;
            _fkSetHot(h, opt && _fkPop.contains(opt) ? opt : null);
        }
        function _fkPointerUp(e) {
            var h = _fkHold;
            if (!h) return;
            if (h.pointerId != null && e && e.pointerId != null && e.pointerId !== h.pointerId) return;
            if (h.inScroll && !_fkPop) {
                if (h.timer) { clearTimeout(h.timer); h.timer = 0; }
                _fkHold = null;
                var movedNow = h.moved || (e && (Math.abs(e.clientX - h.startX) >= 8 || Math.abs(e.clientY - h.startY) >= 8 || Math.hypot(e.clientX - h.startX, e.clientY - h.startY) > 8));
                var scrolled = !!(h.scrollEl && Math.abs(h.scrollEl.scrollLeft - h.startScrollLeft) > 4);
                if (!movedNow && !scrolled) _fkDo(h.key);
                return;
            }
            if (h.timer) { clearTimeout(h.timer); _fkHold = null; _fkDo(h.key); return; } // krótkie stuknięcie = główny znak
            if (h.hot) { var choice = h.key.alts[+h.hot.dataset.alt]; _fkClosePop(); _fkDo(choice); return; } // przesunięcie na wariant
            var el = e && document.elementFromPoint(e.clientX, e.clientY);
            // [EN] pomysł Mateusza 2026-11-29: „=” przytrzymane i puszczone na klawiszu (bez przesunięcia na znak „=”) — kroki od razu
            if (h.key.steps && el && h.btn.contains(el)) { // [EN] każdy „=” (także EQ_PLAIN na kartach f(x), sin, lim — audyt #63)
                _fkClosePop();
                if (_equalsStepsKept && calcExpr && _equalsStepsKept.field === calcExpr.value) { openStepsView(_equalsStepsKept.explain); return; } // [EN] po „=” w polu już wynik
                _equalsStepsOnce = true;
                handleCalcAction('=');
                _equalsStepsOnce = false;
                return;
            }
            // [EN] Decyzja Mateusza (2026-12-02, testy iPhone): puszczenie bez wyboru wariantu zamyka dymek, żeby nie zasłaniał klawiszy
            var releasedOnKey = !!(el && h.btn && h.btn.contains(el) && h.key && h.key.alts && h.key.alts.length && !h.key.steps);
            _fkClosePop();
            if (releasedOnKey && !_fkSlideTipShown) {
                _fkSlideTipShown = true;
                showToast('Przesuń palec na wariant i puść', 'is-key-tip');
            }
        }
        function _fkPointerCancel(e) {
            if (_fkHold && _fkHold.pointerId != null && e && e.pointerId != null && e.pointerId !== _fkHold.pointerId) return;
            _fkClosePop();
        }
        function _fkOpenPop(h) {
            _fkClosePop(true);
            var FK = window.MATM0_FKEYS;
            var pop = document.createElement('div');
            pop.className = 'calc-alt-pop';
            pop.setAttribute('role', 'group');
            pop.setAttribute('aria-label', 'Warianty klawisza ' + (h.key.aria || h.key.label));
            // [EN] decyzja Mateusza 2027-01-01: bez powtórki głównego znaku, bo stuknięcie i tak go wstawia, a puszczenie poza wariantami anuluje
            h.key.alts.forEach(function(a, i) {
                var o = document.createElement('button');
                o.type = 'button';
                o.className = 'calc-alt-opt no-haptic' + (a.cls ? ' calc-alt-opt--' + a.cls : '');
                o.dataset.alt = String(i);
                if (a.icon) o.appendChild(_fkMakeSvg(a.icon));
                else _fkSetLabel(o, a.label);
                if (a.aria) o.setAttribute('aria-label', a.aria);
                pop.appendChild(o);
            });
            pop.addEventListener('mousedown', function(e) { e.preventDefault(); });
            pop.addEventListener('click', function(e) {
                var o = /** @type {HTMLElement|null} */ ((/** @type {Element} */ (e.target)).closest('.calc-alt-opt'));
                if (!o || !_fkHold) return;
                var choice = _fkHold.key.alts[Number(o.dataset.alt)];
                _fkClosePop();
                _fkDo(choice);
            });
            document.body.appendChild(pop);
            _fkBalancePop(pop);
            _fkPlacePop(pop, h.btn);
            if (h.inScroll && !_fkDocMoveBound) {
                _fkDocMoveBound = true;
                document.addEventListener('pointermove', _fkPointerMove);
            }
        }
        function _fkPlacePop(pop, btn, below) { // [EN] below — dół tego, pod czym dymek ma stanąć
            _fkPop = pop;
            var r = btn.getBoundingClientRect(), pw = pop.offsetWidth, ph = pop.offsetHeight;
            var left = Math.min(Math.max(8, r.left + r.width / 2 - pw / 2), window.innerWidth - pw - 8);
            var above = !below && r.top - ph - 8 >= 8;
            var top = above ? r.top - ph - 8 : below ? Math.max(8, Math.min(below + 10, window.innerHeight - ph - 8)) : r.bottom + 8; // nad klawiszem, a gdy brak miejsca — pod
            var originX = Math.max(12, Math.min(pw - 12, Math.round(r.left + r.width / 2 - left)));
            pop.style.left = Math.round(left) + 'px';
            pop.style.top = Math.round(top) + 'px';
            pop.style.setProperty('--pop-origin', originX + 'px ' + (above ? '100%' : '0%'));
            requestAnimationFrame(function() { if (_fkPop === pop) pop.classList.add('is-open'); });
        }
        // [EN] dymek, który się zawija, dzieli przyciski na równe rzędy (4+4, nie 7+1 z samotnym „b”): najwęższa szerokość
        //      mieszcząca tyle samo rzędów co pełna — liczone z prawdziwych szerokości przycisków
        function _fkBalancePop(pop) {
            var kids = pop.children, n = kids.length;
            if (n < 3) return;
            var cs = getComputedStyle(pop), gap = parseFloat(cs.columnGap) || 0;
            var pad = parseFloat(cs.paddingLeft) + parseFloat(cs.paddingRight) + parseFloat(cs.borderLeftWidth) + parseFloat(cs.borderRightWidth);
            // [EN] dokładne (ułamkowe) szerokości bez skali wejścia — dymek wchodzi ze scale(0.95), offsetWidth zaokrągla
            var k0 = pop.getBoundingClientRect().width / (pop.offsetWidth || 1) || 1, w = [];
            for (var i = 0; i < n; i++) w.push(kids[i].getBoundingClientRect().width / k0);
            var rowsAt = function(inner) {
                var rows = 1, line = 0;
                for (var j = 0; j < n; j++) {
                    var add = (line ? gap : 0) + w[j];
                    if (line && line + add > inner + 1) { rows++; line = w[j]; } else line += add; // [EN] 1 px na zaokrąglenia
                }
                return rows;
            };
            var maxInner = pop.getBoundingClientRect().width / k0 - pad;
            var rows = rowsAt(maxInner);
            if (rows < 2) return;
            var total = w.reduce(function(a, b) { return a + b; }, 0) + gap * (n - 1);
            for (var inner = Math.ceil(total / rows); inner < maxInner; inner += 2) {
                if (rowsAt(inner) <= rows) { pop.style.maxInlineSize = Math.ceil(inner + pad + 1) + 'px'; return; }
            }
        }
        function _fkClosePop(keepHold) {
            if (_fkDocMoveBound) {
                _fkDocMoveBound = false;
                document.removeEventListener('pointermove', _fkPointerMove);
            }
            if (_fkPop) { _fkPop.remove(); _fkPop = null; }
            calcDoubtBtn.setAttribute('aria-expanded', 'false');
            if (!keepHold && _fkHold) { if (_fkHold.timer) clearTimeout(_fkHold.timer); _fkHold = null; }
        }
        document.addEventListener('pointerdown', function(e) { // [EN] stuknięcie poza dymkiem i klawiszem zamyka dymek
            if (_fkPop && !_fkPop.contains(/** @type {Node} */ (e.target)) && !(_fkHold && _fkHold.btn.contains(/** @type {Node} */ (e.target))) && !calcDoubtBtn.contains(/** @type {Node} */ (e.target))) _fkClosePop();
        }, true);
        document.addEventListener('pointerup', function(e) {
            if (!_fkHold) return;
            if (_fkHold.pointerId != null && e && e.pointerId != null && e.pointerId !== _fkHold.pointerId) return;
            if (_fkPop) { _fkPointerUp(e); return; }
            if (_fkHold.inScroll) _fkClosePop();
        });
        document.addEventListener('pointercancel', function(e) {
            if (_fkHold) _fkPointerCancel(e);
        });
        document.addEventListener('keydown', function(e) { if (e.key === 'Escape' && _fkPop) _fkClosePop(); });
        function _syncCalcKeysToggles(animate) {
            var on = _fkPage !== 'calc', label = on ? 'Liczby' : 'Wzory';
            document.querySelectorAll('.calc-keys-toggle').forEach(function(/** @type {HTMLElement} */ b) {
                var lab = b.querySelector('.calc-keys-toggle-label') || b;
                if (lab.textContent !== label) {
                    lab.textContent = label;
                    // [EN] częsta akcja (Mateusz 2026-12-11: litery + animacja width były „toporne” na iPhonie): stała szerokość
                    //      z CSS, napis tylko przygasa jak klawiatura obok — sama opacity, więc na GPU także w Chromium
                    if (animate && !_isReducedMotion() && typeof lab.animate === 'function') lab.animate([{ opacity: 0.3 }, { opacity: 1 }], { duration: 160, easing: _NF_EASE });
                }
                var use = b.querySelector('use');
                if (use) use.setAttribute('href', on ? '#i-keypad' : '#i-formula');
                b.setAttribute('aria-pressed', on ? 'true' : 'false');
                b.title = on ? 'Wróć do prostego kalkulatora 4×5' : 'Klawiatura matematyczna: ułamki, pierwiastki, trygonometria, granice';
            });
        }
        function setCalcKeys(mode) {
            STATE.settings.calcKeys = mode === 'wzory' ? 'wzory' : 'calc';
            renderCalcKeys(STATE.settings.calcKeys);
            _syncCalcKeysToggles(true);
            // [EN] częsta akcja: bez ruchu, tylko krótkie przygaśnięcie nowej klawiatury zamiast podmiany w jednej klatce
            if (calcGrid && !_isReducedMotion() && typeof calcGrid.animate === 'function') calcGrid.animate([{ opacity: 0.3 }, { opacity: 1 }], { duration: 160, easing: _NF_EASE });
            if (STATE.settings.calcKeys === 'wzory' && !STATE.settings.calcKeysTip) {
                STATE.settings.calcKeysTip = true;
                showToast('Przytrzymaj klawisz z kropką lub znaczkiem — warianty.', 'is-key-tip');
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
        var _PARSER = /** @type {import('./js/smart-parser').Matm0Parser} */ ((typeof window !== 'undefined' && window.MATM0_PARSER) || {}); // [EN] single parser handle for units + currency + time
        var _NUMERIC = (typeof window !== 'undefined' && window.MATM0_NUMERIC) || {}; // [EN] faza 3 — BigInt + compileExpression
        function groupBigIntStr(str) { return _NUMERIC.groupBigIntStr(str); }
        function compileGraphExpression(raw) { return _NUMERIC.compileGraphExpression(raw); }
        function stripFunctionPrefix(raw) { return _NUMERIC.stripFunctionPrefix(raw); }
        var _unitRegistry = _PARSER.buildUnitRegistry(CALC_UNIT_CATEGORIES);

        // Płaska mapa: nazwa jednostki (lowercase) → { cat, factor, base }
        var CALC_UNITS = _unitRegistry.units || {};
        var CALC_UNITS_EXACT = _unitRegistry.exact || {};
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
            var r = evalCalcExpression(String(c.value), { preview: true });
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

        // ── Limity wpisywania ── chronią szybkość (parser i rysunek wzoru przy każdym znaku), nie dokładność: długie liczby liczy
        // MATM0_NUMERIC.tryExactCalc, a czego nie policzy dokładnie, dostaje „≈”. Pole nigdy nie obcina tego, co już w nim stoi.
        var CALC_MAX_DIGITS = 30;        // [EN] jedna liczba z klawiszy
        var CALC_MAX_EXPR_CHARS = 240;   // [EN] całe wyrażenie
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
        // K18 — odmowa nie może być cicha: dymek mówi dlaczego; najwyżej raz na 3 s, żeby
        // przytrzymane „9” nie zasypało ekranu komunikatami.
        var _calcLimitNoticeAt = 0;
        function _calcLimitNotice(kind) {
            var now = Date.now();
            if (now - _calcLimitNoticeAt < 3000) return;
            _calcLimitNoticeAt = now;
            if (kind === 'chars') showToast('Za długie: najwyżej ' + CALC_MAX_EXPR_CHARS + ' znaków', '');
            else showToast('Liczba może mieć najwyżej ' + CALC_MAX_DIGITS + ' cyfr', '');
        }
        function _calcExceededLimit(val, start, end, ch) { // 'chars' | 'digits' | null — cyfra z klawisza, która się nie mieści
            if (!/^\d$/.test(ch)) return null;
            var next = val.slice(0, start) + ch + val.slice(end);
            if (next.length > CALC_MAX_EXPR_CHARS) return 'chars';
            return _calcDigitRunBounds(next, start + ch.length - 1).len > CALC_MAX_DIGITS ? 'digits' : null;
        }
        // [EN] Zmiana ponad limit (wklejka, klawisz w środku) cofa się w całości — obcięcie końcówki po cichu dawało inną liczbę.
        var _calcLastFitting = '', _calcLastFitCarry = null;
        function _calcRejectTooLong() {
            var v = calcExpr.value;
            if (v.length <= CALC_MAX_EXPR_CHARS) { _calcLastFitting = v; _calcLastFitCarry = _carryNow(); return; }
            _calcLimitNotice('chars');
            var back = _calcLastFitting, pos = Math.min(calcExpr.selectionStart == null ? back.length : calcExpr.selectionStart, back.length);
            if (calcExpr.selectionStart >= v.length) pos = back.length;
            calcExpr.value = back;
            _calcCarry = _calcLastFitCarry;
            if (document.activeElement === calcExpr) { try { calcExpr.setSelectionRange(pos, pos); } catch (e) { /* pole bez zaznaczenia */ } }
            if (_calcUndo.length && _calcUndo[_calcUndo.length - 1].v === back) _calcUndo.pop(); // odrzucona zmiana nie zajmuje kroku ⌘Z
            _calcUndoSync({ replaceTop: true });
            _kbSyncSel();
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
                sure: !!o._exactKnown, // [EN] policzone na ułamkach z dokładnych liczb, bez błędu floata
                ratio: o.ratio || null, // [EN] dokładny ułamek „1÷30”, gdy na ekranie nie widać całej liczby
                exactText: o.exactText != null ? o.exactText : null,  // dokładna wartość „z czego" zaokrąglono (≈)
                preciseValue: o.preciseValue != null ? o.preciseValue : null, // [EN] przed zaokr. waluty do groszy — hint ≈
                pendingFx: !!o.pendingFx,
                pendingOnline: !!o.pendingOnline,
                onlineQuery: o.onlineQuery || null,
                onlineLabel: o.onlineLabel || null,
                _staleOnline: o._staleOnline || null,
                big: !!o.big,
                bigStr: o.bigStr != null ? o.bigStr : null,
                explain: o.explain || null, // { title, rows: [[etykieta, kwota]] } — rozpisanie pod wynikiem (PIT/pensja); { title, steps } — MATM0_STEPS
                chemHint: o.chemHint || null, // [EN] reakcja w trakcie pisania: podpowiedź-pigułka („Wpisz następny wzór”, „CO₂⁺ to jon…”)
                chemEnvPrompt: !!o.chemEnvPrompt, // [EN] chemia K2c (decyzja 2): wpis jonowy bez środowiska — przyciski „kwaśne / zasadowe / obojętne”
                _debugCode: o._debugCode != null ? o._debugCode : null, // [EN] tylko gdy opts.debug w evaluate
                _debugDetail: o._debugDetail != null ? o._debugDetail : null
            };
        }
        function _parserEvaluateOpts(extra) { // [EN] faza 5 — opts dla MATM0_PARSER.evaluate
            extra = extra || {};
            return {
                firstUnitWins: !!extra.firstUnitWins,
                notepad: !!extra.notepad,
                keepWorkCurrency: !!extra.keepWorkCurrency,
                fxRates: (STATE.fx && STATE.fx.rates) || {},
                fxReady: _fxReady(),
                defaultCurrency: (STATE.settings && STATE.settings.defaultCurrency) || 'PLN',
                currencyCompactSymbols: !(STATE.settings && STATE.settings.currencyCompactSymbols === false),
                constants: STATE.constants,
                lastAnswer: STATE.calc.ans,
                lastAnswerRatio: STATE.calc.ansOf && STATE.calc.ansOf.ans === STATE.calc.ans ? STATE.calc.ansOf.ratio : undefined,
                evalConstNumeric: _evalConstNumeric,
                unitDefs: extra.unitDefs || CALC_UNITS,
                unitExact: extra.unitExact || CALC_UNITS_EXACT,
                unitDisplay: extra.unitDisplay || CALC_UNIT_DISPLAY,
                unitNamesRe: extra.unitNamesRe != null ? extra.unitNamesRe : _UNIT_NAMES_RE,
                defaultUnits: (STATE.settings && STATE.settings.defaultUnits) || {},
                readbackUnit: extra.readbackUnit || null,
                literals: extra.literals || null,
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
        var _CALC_PLAIN_NUM_RE = /^[+\-−]?(?:\d{1,15}|\d{0,9}[.,]\d{1,6})$/;
        function _callsSavedFunction(src) {
            return src.indexOf('(') >= 0 && (STATE.constants || []).some(function (c) {
                return c && c.name && new RegExp('(^|[^\\p{L}_])' + c.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\s*\\(', 'iu').test(src) && _isFuncConst(c);
            });
        }
        function evalCalcExpression(raw, opts) {
            opts = opts || {};
            var longRes = _PARSER.evaluateLong(raw, opts); // [EN] setki cyfr ze zmiennej notatnika — przed wzorcami kroków i parsera
            if (longRes) {
                if (!opts.preview) _syncCalcStateFromResult(longRes);
                return makeVal(longRes);
            }
            // [EN] puste □ w funkcjach z listą (mediana(2; 4; □)) to „nie wpisałem więcej” — wspólne wejście kroków i parsera (audyt #66)
            var original = _PARSER.dropEmptyListSlots(String(raw || '').trim());
            var isPlainNum = original && _CALC_PLAIN_NUM_RE.test(original);
            var stepsApi = !isPlainNum ? window.MATM0_STEPS : null;
            var stepsRes = stepsApi ? stepsApi.run(original) : null; // [EN] „rozwiąż …”, „uprość …”, „kroki …”
            if (stepsRes) return makeVal(stepsRes);
            var r = _PARSER.evaluate(original, _parserEvaluateOpts(opts));
            if (!r) return makeVal({});
            // [EN] gołe „2x + 3 = 7” — tylko gdy parser nic z tego nie zrobił
            if (stepsApi && r.value == null && r.text == null && !r.pendingFx) {
                // [EN] f zapisana w Moich Stałych: „f(2) = 5” to nie f·2 = 5; gdy wywołania nie umiemy policzyć (f(1/2)), lepiej brak wyniku niż zły
                var bareSrc = _PARSER.resolveFunctionConstants(original, _parserEvaluateOpts(opts));
                var bareSteps = _callsSavedFunction(bareSrc) ? null : stepsApi.runBare(bareSrc);
                if (bareSteps) return makeVal(bareSteps);
            }
            // [PL] Zapytania online na żądanie (pogoda, dojazd, akcje/krypto) — tylko gdy offline parser nic nie zwrócił.
            var onlineApi = window.MATM0_ONLINE;
            if (onlineApi && r.value == null && r.text == null && !r.pendingFx && !r.error) {
                var onlineRes = onlineApi.resolveSync(original, {
                    enabled: !(STATE.settings && STATE.settings.onlineQueries === false),
                    fxRates: (STATE.fx && STATE.fx.rates) || {},
                });
                if (onlineRes) {
                    if (!opts.preview && !onlineRes.pendingOnline && !onlineRes.pendingFx) _syncCalcStateFromResult(onlineRes);
                    return makeVal(onlineRes);
                }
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
        function _calcEqualsExprText(res) { // [EN] pole po = — sama liczba (+ j.m.), albo zwięzły format docelowy (0xFF, 3/4, 15 dni)
            if (!res || res.pendingFx) return null;
            if (res.big) return res.text || res.bigStr || null;
            if (res.value === null) {
                if (res.text == null) return null;
                return String(res.text).replace(/\n/g, ' ').trim();
            }
            if (res.text != null) {
                var cleanT = String(res.text).replace(/\n/g, ' ').trim();
                if (/^[−-]?0[xbo][0-9a-f]+$/i.test(cleanT) || /^[−-]?\d+\/\d+$/.test(cleanT) || (res.kind === 'date' && cleanT && !/[()]/.test(cleanT))) {
                    return cleanT;
                }
            }
            var money = res.kind === 'money' || _isCurrencyDisplayUnit(res.unit);
            var str = money ? formatMoneyNumber(res.value) : formatLocaleNumber(res.value, 6);
            if (res.unit) str += '\u202f' + inflectDisplayUnit(res.value, res.unit);
            return str.replace(/\n/g, ' ').trim();
        }
        // [EN] wynik ≥ 10^15, w którym nie wszystkie cyfry są prawdziwe (float albo ułamek bez końca)
        function _isRoundedBig(res) {
            return !!res && res.exact === false && (res.big || Math.abs(res.value) >= 1e15);
        }
        // [EN] Pole po „=”. Wynik, który się w nim nie mieści albo jest tylko przybliżony, nie może tam trafić jako cyfry — dalsze
        //      liczenie szłoby na innej liczbie. Zostaje wtedy samo działanie, w nawiasie, żeby „÷2” objęło całość: 2+2^1000 → (2+2^1000).
        function _calcFieldAfterEquals(expr, res, txt, carry) { // [EN] carry — z historii; bez niego zapis z pola
            if (txt && txt.length <= CALC_MAX_EXPR_CHARS && !_isRoundedBig(res)) return txt;
            var e = expr.trim(), w = '(' + e + ')';
            if (/^(?:\d+!?|\([^()]*\))$/.test(e) || w.length > CALC_MAX_EXPR_CHARS) return e;
            var back = _evalWithCarry(_carryKept(carry || _calcCarry, expr, w), w, { preview: true });
            if (formatCalcResult(back) === formatCalcResult(res)) return w;
            return res.big && txt && txt.length <= CALC_MAX_EXPR_CHARS ? txt : e; // [EN] działanie, które w nawiasie znaczy co innego („(…)+5%”): lepszy wynik do 6 miejsc
        }
        // [EN] zapis, gdy po „=” w polu zostało samo działanie, najwyżej w nawiasie; inny tekst (wynik) → null
        function _carryKept(c, expr, field) {
            var e = expr.trim(), by = field === e ? 0 : field === '(' + e + ')' ? 1 : -1;
            return c && c.field === expr && by >= 0 ? _CARRY.place(c, field, c.at + by - expr.indexOf(e)) : null;
        }
        // ── Pełna wartość pod wynikiem w polu (js/result-carry.js) ──
        var _CARRY = window.MATM0_CARRY, _calcCarry = null; // [EN] _calcCarry.field = tekst pola, dla którego zapis jest ważny
        function _carryNow() { return _calcCarry && calcExpr && _calcCarry.field === calcExpr.value ? _calcCarry : null; }
        function _carryFollow(edit) { return _CARRY.follow(_carryNow(), function(v) { return (edit(v) || { value: '' }).value; }); } // [EN] edit(tekst) → { value }, jak w MATM0_FKEYS
        function _carryTree(prev, nextTree) { // [EN] edycja drzewa: wynik poznajemy po jego ostatniej cyfrze
            var c = prev && _carryNow(), last = c ? c.at + c.len - 1 : 0;
            return c ? _CARRY.place(c, window.MATM0_FTREE.toExpr(nextTree), window.MATM0_FTREE.trackPos(prev.tree, nextTree, last) - c.len + 1) : null;
        }
        // [EN] opts dla _calcCommitValue: dopisek obok wyniku. Tekst w miejsce zaznaczonych cyfr wyniku to już nowa liczba, nawet z tych samych cyfr
        function _carryEdit(s, en) {
            var c = _carryNow();
            return { edit: !(c && s !== en && s < c.at + c.len && en > c.at) };
        }
        function _carryOf(text, res) { return res.kind === 'money' ? null : _CARRY.make(text, res.value, res.ratio, res.exact); } // [EN] kwota jest zaokrąglona do groszy
        function _setAns(ans, ratio) { STATE.calc.ans = ans; STATE.calc.ansOf = { ans: ans, ratio: ratio }; } // [EN] ratio jak lastAnswerRatio w silniku
        function _ansRatio(res) { return res.ratio || (res.sure ? '' : null); }
        // [EN] Działanie z pola, w którym wynik po „=” liczy się w całości. Zadania z krokami liczą to, co widać — kroki pokazują te same cyfry.
        function _evalCalcField(expr, opts) { return _evalWithCarry(_calcCarry, expr, opts); }
        function _evalWithCarry(carry, expr, opts) {
            var run = function(near) {
                var o = _CARRY.open(carry, expr, near);
                return o && evalCalcExpression(o.text, Object.assign({}, opts, { literals: o.literals }, near ? { preview: true } : null));
            };
            var res = run(false);
            if (!res || res.kind === 'steps' || (res.value === null && res.text == null)) return evalCalcExpression(expr, opts);
            return res.sure || res.kind === 'money' || (res.text != null && !res.big) ? res : _CARRY.settle(res, run(true)); // [EN] kwota jest zaokrąglona do groszy
        }
        function _histResultText(res) { return (_isRoundedBig(res) ? '≈ ' : '') + formatCalcResult(res); }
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
                    plain: res.bigStr ? res.bigStr.replace('.', ',') : bt,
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
            return buildCopyFormats(_evalCalcField(calcExpr.value), calcExpr.value);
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
            if (!_calcCopyMenu) return;
            var items = [];
            if (fm && fm.plain && fm.withUnit && fm.plain !== fm.withUnit) {
                items.push({ key: 'plain', label: 'Sama liczba', text: fm.plain });
            }
            if (fm && fm.withUnit) items.push({ key: 'withUnit', label: 'Z jednostką', text: fm.withUnit });
            if (fm && fm.expression && fm.expression !== fm.withUnit && fm.expression !== fm.plain) {
                items.push({ key: 'expression', label: 'Wyrażenie = wynik', text: fm.expression });
            }
            var rawExpr = calcExpr ? calcExpr.value.trim() : '';
            var latexCopy = rawExpr && typeof _calcCleanLatex === 'function' ? _calcCleanLatex(rawExpr) : '';
            var mathmlCopy = latexCopy && typeof _calcMathMl === 'function' ? _calcMathMl(rawExpr) : '';
            if (latexCopy) items.push({ key: 'latex', label: 'Kopiuj wzór (LaTeX)', text: latexCopy });
            if (mathmlCopy) items.push({ key: 'mathml', label: 'Kopiuj do Worda (MathML)', text: mathmlCopy });
            if (!items.length) return false;
            // K26 — na telefonie wynik często idzie dalej (Wiadomości, mail): „Udostępnij…”.
            if (typeof navigator.share === 'function') {
                items.push({ key: 'share', label: 'Udostępnij…', text: (fm && (fm.expression || fm.withUnit || fm.plain)) || latexCopy, share: true });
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
            var ox = Math.max(8, Math.min(rect.width - 8, Math.round(clientX - left)));
            var oy = Math.max(8, Math.min(rect.height - 8, Math.round(clientY - top)));
            _calcCopyMenu.style.setProperty('--pop-origin', ox + 'px ' + oy + 'px');
            _calcCopyMenu.style.left = left + 'px';
            _calcCopyMenu.style.top = top + 'px';
            return true;
        }
        function bindCalcResultCopy(el) { // [EN] tap = withUnit; long-press = menu formatów (T1-3)
            if (!el) return;
            var timer = null, longFired = false, lastPtr = 'mouse';
            function clearTimer() { if (timer) clearTimeout(timer); timer = null; }
            // K26 — prawy klawisz otwiera to samo menu formatów (palcem: przytrzymanie niżej).
            el.addEventListener('contextmenu', function(e) {
                e.preventDefault();
                if (lastPtr === 'touch' || lastPtr === 'pen') return;
                _showCalcCopyMenu(e.clientX, e.clientY, _calcCopyFormatsNow() || {});
            });
            el.addEventListener('pointerdown', function(e) {
                lastPtr = e.pointerType;
                if (e.button !== 0) return;
                longFired = false;
                clearTimer();
                timer = setTimeout(function() {
                    if (!_showCalcCopyMenu(e.clientX, e.clientY, _calcCopyFormatsNow() || {})) return;
                    longFired = true;
                    el.dataset.longPressed = 'true';
                    hapticTap(35);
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
            return k === 'fuzzy' || k === 'intent' || k === 'graph' || k === 'unknown';
        }
        var _assistLayoutRaf = 0;

        function _calcAssistWide() { // [EN] desktop assist UI (chips + AC dropdown) ≥600px
            if (_calcSentence()) return true; // tryb zdania: chipy w ekraniku także na telefonie (miejsce jest)
            // [EN] media query zamiast visualViewport.width: tamten odczyt wymuszał układ w środku dopasowania wyniku (co stuknięcie)
            if (!_calcWideMq && window.matchMedia) _calcWideMq = window.matchMedia('(min-width: 600px)');
            return _calcWideMq ? _calcWideMq.matches : window.innerWidth >= 600;
        }
        var _calcWideMq = null;
        // [EN] audyt #82: przy klawiaturze chipy i „Czy chodziło o…” stoją W ekraniku (wolne miejsce, jak na telefonie) na każdej
        //      szerokości — osobny rząd pod wynikiem dokładał wysokość i spychał klawisze. Rząd zostaje w trybie zdania (bez klawiatury).
        function _calcChipsInline() { return !_calcSentence(); }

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
        // [EN] Liczba wierszy po zawijaniu na spacjach i \n (zwykłe ceil(tw/maxW) zaniżało o 1 przy krótkim „lim n→∞ ” przed długim nawiasem)
        function _countWrappedLines(ctx, text, maxW, ls) {
            var mw = Math.max(1, maxW), paras = String(text || '').split('\n'), lines = 0;
            var measure = function(s) { return ctx.measureText(s).width + ls * s.length; };
            for (var p = 0; p < paras.length; p++) {
                lines++;
                var toks = paras[p].match(/[^\s-]+-?|\s+/g);
                if (!toks) continue;
                var lw = 0;
                for (var i = 0; i < toks.length; i++) {
                    var w = measure(toks[i]);
                    if (/^\s+$/.test(toks[i])) { lw += w; continue; }
                    if (lw > 0 && lw + w > mw) { lines++; lw = 0; }
                    if (w > mw) { var extra = Math.floor((w - 0.5) / mw); lines += extra; lw = w - extra * mw; }
                    else lw += w;
                }
            }
            return Math.max(1, lines);
        }
        function _placeInlineHint() { _placeHintChips(); _placePrevLine(); }

        // ── Niepewny odczyt ze skanera: znaczek „?” przy wyniku ──
        // [EN] Jedyny stan niepewności: { read, scan }, czyli odczyt i powód. Znaczek widać, gdy odczyt stoi w polu (MATM0_CARRY.stands), więc edycje
        //      niczego nie pilnują. opts.doubt podaje tylko ten, kto wstawia nowe działanie albo wynik; Cofnij oddaje odczyt razem z tekstem.
        //      scan = { why, ok, photo } z js/scanner.js — wspólny dla działania i jego wyniku, więc „Jest dobrze” (ok) gasi oba naraz.
        var calcDoubtBtn = document.getElementById('calcDoubt'), calcDoubtSr = document.getElementById('calcDoubtSr'), _calcDoubt = null;
        function _doubtNow() { return _calcDoubt && !_calcDoubt.scan.ok && _CARRY.stands(_calcDoubt.read, calcExpr.value) ? _calcDoubt : null; }
        function _syncDoubt() {
            if (!calcExpr.value) _calcDoubt = null;
            var d = _doubtNow(), say = d ? 'Niepewny odczyt. ' + d.scan.why : '';
            if (calcDoubtBtn.hidden === !!d) calcDoubtBtn.hidden = !d;
            if (calcDoubtSr.textContent !== say) calcDoubtSr.textContent = say;
            if (_fkPop && _fkPop._doubt && (!d || _fkPop._doubt !== calcExpr.value)) _fkClosePop();
        }
        function _openDoubtPop(byKey) {
            var d = _doubtNow();
            if (!d) return;
            _fkClosePop();
            var pop = /** @type {HTMLDivElement & {_doubt?: string}} */ (document.createElement('div')), name = document.createElement('strong'), why = document.createElement('p'), foot = document.createElement('div');
            pop.className = 'calc-alt-pop calc-doubt-pop';
            pop.setAttribute('role', 'dialog');
            pop.setAttribute('aria-label', 'Niepewny odczyt');
            pop._doubt = calcExpr.value;
            name.textContent = 'Niepewny odczyt';
            why.textContent = d.scan.why;
            var add = function(label, cls, run) {
                var b = document.createElement('button');
                b.type = 'button';
                b.className = 'calc-alt-opt no-haptic' + cls;
                b.textContent = label;
                b.addEventListener('click', function() { _fkClosePop(); run(); });
                foot.appendChild(b);
            };
            if (!d.scan.photo) d.scan.onPhoto = function() { if (_fkPop === pop) _openDoubtPop(pop.contains(document.activeElement)); }; // [EN] zdjęcie z „Zrób” zapisuje się chwilę po odczycie
            if (d.scan.photo) add('Pokaż zdjęcie', '', function() {
                window.loadScanner().then(function() { window.MATM0_SCANNER.open({ opener: calcDoubtBtn, photo: d.scan.photo }); }, function() { showToast('Nie udało się wczytać skanera. Sprawdź połączenie.', 'error'); });
            });
            add('Jest dobrze', ' calc-alt-opt--primary', function() {
                d.scan.ok = true;
                _syncDoubt();
                fitCalcDisplay();
                if (byKey) calcExpr.focus(); // [EN] znaczek zniknął, fokus wraca do pola
            });
            pop.append(name, why, foot);
            pop.addEventListener('mousedown', function(e) { e.preventDefault(); });
            pop.addEventListener('keydown', function(e) { if (e.key === 'Escape') calcDoubtBtn.focus(); });
            document.body.appendChild(pop);
            _fkPlacePop(pop, calcDoubtBtn, Math.max.apply(null, [calcDoubtBtn, calcResult, document.getElementById('calcResultDraw')].map(function(el) { return el ? el.getBoundingClientRect().bottom : 0; }))); // [EN] pod znaczkiem i wynikiem (bywa w 2 linijkach): działanie i wynik mają być widać do porównania
            calcDoubtBtn.setAttribute('aria-expanded', 'true');
            if (byKey) (/** @type {HTMLElement} */ (foot.firstElementChild)).focus();
        }
        calcDoubtBtn.addEventListener('mousedown', function(e) { e.preventDefault(); }); // [EN] fokus zostaje w polu (klawiatura telefonu nie znika)
        calcDoubtBtn.addEventListener('click', function(e) { if (_fkPop && _fkPop._doubt) _fkClosePop(); else _openDoubtPop(e.detail === 0); });
        window.addEventListener('resize', function() { if (_fkPop && _fkPop._doubt) _fkClosePop(); });

        // ── Szara linijka „(120+80)·15% =” po „=” ──
        var calcPrevBtn = document.getElementById('calcPrev'), _calcPrev = null, _prevTimer = 0, _prevSpot = ''; // [EN] _calcPrev: { field, expr, carry }, ważne tylko, póki w polu stoi ten wynik
        var _PREV_H = 40, _PREV_GAP = 4;
        function _keepPrevLine(expr, carry, doubt) { // [EN] po wpisaniu wyniku do pola; bez linijki, gdy działanie i tak w nim zostało albo była tam sama liczba
            var e = expr.trim();
            _calcPrev = calcExpr.value.indexOf(e) >= 0 || _sameNumber(e, calcExpr.value) ? null : { field: calcExpr.value, expr: expr, carry: carry, doubt: doubt };
        }
        // [EN] Sama liczba, ewentualnie z jednostką: { n, unit }; działanie, 50%, π, data = null
        function _loneNumber(text) {
            var t = String(text).trim(), t0;
            do { t0 = t; t = t.replace(/^([+\-−]?)\(\s*([^()]*|\(.*?)\s*\)?$/, '$1$2').trim(); } while (t !== t0); // [EN] (5), ((5)), niedomknięte (5
            var m = /^([+\-−]?)\s*(\d[\d\s]*(?:[.,][\d\s]*)?|[.,]\d+)(e[+\-−]?\d+)?\s*([a-ząćęłńóśźżµμω°€$£²³/]*[23]?)$/i.exec(t);
            return m && { n: Number((m[1] + m[2] + (m[3] || '')).replace(/\s/g, '').replace(',', '.').replace(/−/g, '-')), unit: m[4].toLowerCase() };
        }
        // [EN] „0,50” → „0,5”, „25,0 kg” → „25 kg”: linijka powtórzyłaby tę samą liczbę. Zamiana (1000 g → 1 kg, 5 mln → 5 000 000) zostaje
        function _sameNumber(expr, field) {
            var a = _loneNumber(expr), b = a && _loneNumber(field);
            return !!a && (!a.unit || !!b && (a.n === b.n || a.unit === b.unit));
        }
        function _hidePrevLine() { clearTimeout(_prevTimer); _prevSpot = ''; if (calcPrevBtn && !calcPrevBtn.hidden) calcPrevBtn.hidden = true; }
        // [EN] Miejsce: pas między zapisem a wynikiem, a gdy za niski — wolna lewa strona wiersza wyniku. Kolizja z czymkolwiek
        //      (wzór, kursor, wynik, ≈, Kroki, chipy) → linijki nie ma; sama nigdy nie zmienia układu. „Zdanie” ma to samo w taśmie nad polem.
        function _placePrevLine(again) {
            if (!calcPrevBtn) return;
            if (!_calcPrev || _calcPrev.field !== calcExpr.value || _calcSentence()) { _hidePrevLine(); return; }
            clearTimeout(_prevTimer);
            if (calcPrevBtn.hidden && _resultAnimActive()) { _prevTimer = setTimeout(_placePrevLine, 80); return; } // [EN] wchodzi raz, na gotowy układ
            var disp = calcExpr.closest('.calc-display'), d = disp.getBoundingClientRect(), w = calcExpr.parentElement.getBoundingClientRect();
            var draw = document.getElementById('calcResultDraw'), q = (draw && !draw.hidden ? draw : calcResult).getBoundingClientRect();
            var tb = _calcTextBottom(disp, w), drawn = tb.drawn;
            var text = !drawn && tb.lines === 1 && tb.tw + tb.padX <= w.width ? w.top + tb.padT + tb.lh : tb.bottom; // [EN] pole bywa wyższe niż jedna linia tekstu
            var caret = drawn ? calcFormula.querySelector('.calc-caret:not([hidden])') : null;
            if (caret) text = Math.max(text, caret.getBoundingClientRect().bottom);
            var words = _prettyExpr(_calcPrev.expr).replace(/\s+/g, ' ').trim(), named = /[a-ząćęłńóśźż]{3,}/i.test(words.replace(/sqrt|sin|cos|tan|ctg|log/g, ''));
            // [EN] klawisz „,” wpisuje kropkę, a wynik ma przecinek; bez zmian: daty 25.12.2026 i lista po przecinku, np. log(2.5, 8)
            if (!named && !/(?:^|[^a-z])(?!(?:sqrt|sin|cos|tan|ctg|tg|ln)\()[a-z]+\([^()]*,|\[/i.test(words)) words = words.replace(/(^|[^\d.])(\d+)\.(\d+)(?![\d.])/g, '$1$2,$3');
            calcPrevBtn.firstElementChild.textContent = words.replace(/[*×]/g, '·').replace(/-/g, '−').replace(/sqrt\(/g, '√(');
            (/** @type {HTMLElement} */ (calcPrevBtn.lastElementChild)).hidden = words.indexOf('=') >= 0; // [EN] „rozwiąż 2x+3=7” ma już swoje „=”
            calcPrevBtn.setAttribute('aria-label', 'Przywróć działanie: ' + words);
            calcPrevBtn.classList.toggle('is-words', named);
            var wasHidden = calcPrevBtn.hidden;
            calcPrevBtn.hidden = false;
            calcPrevBtn.style.setProperty('--prev-w', 'none');
            var need = calcPrevBtn.offsetWidth, left = w.left - (drawn ? 2 : 8); // [EN] odstęp w środku 8 px: napis równo z zapisem w polu
            var walls = [];
            [calcResult, draw, calcApprox, calcDoubtBtn, calcCopyBtn, calcExplainTip, document.getElementById('calcStepsNote'), calcLiveHint, calcExplain, calcEmptySuggest].forEach(function(el) {
                if (!el || el.hidden || el.classList.contains('is-noroom')) return;
                var b = el.getBoundingClientRect();
                if (b.width > 1 && b.height > 1) walls.push(b);
            });
            var fits = function(top, width) {
                if (top < text + _PREV_GAP || top + _PREV_H > d.bottom - 1 || width < Math.min(need, 120)) return false;
                var right = left + Math.min(need, width);
                return !walls.some(function(b) { return b.left < right && b.right > left && b.top < top + _PREV_H && b.bottom > top; });
            };
            var spot = [[q.top - _PREV_H, w.right - left], [(q.top + q.bottom - _PREV_H) / 2, walls.reduce(function(m, b) { return b.left > left && b.bottom > q.top ? Math.min(m, b.left) : m; }, w.right) - left - 12]]
                .filter(function(s) { return fits(s[0], s[1]); })[0];
            if (!spot) { _hidePrevLine(); return; }
            if (wasHidden && !(again === true && _prevSpot === spot.join())) { // [EN] układ jeszcze się dosuwa (rząd rozpisania, skala wzoru) — pokaż, gdy po chwili miejsce jest to samo
                _hidePrevLine(); _prevSpot = spot.join();
                _prevTimer = setTimeout(function() { _placePrevLine(true); }, 120);
                return;
            }
            calcPrevBtn.style.setProperty('--prev-top', Math.round(spot[0] - d.top - disp.clientTop) + 'px');
            calcPrevBtn.style.setProperty('--prev-left', Math.round(left - d.left - disp.clientLeft) + 'px');
            calcPrevBtn.style.setProperty('--prev-w', Math.floor(spot[1]) + 'px');
            if (wasHidden) { calcPrevBtn.style.animation = 'none'; void calcPrevBtn.offsetWidth; calcPrevBtn.style.animation = ''; }
        }
        if (calcPrevBtn) {
            calcPrevBtn.addEventListener('mousedown', function(e) { e.preventDefault(); }); // [EN] fokus zostaje tam, gdzie był (na telefonie nie otwiera klawiatury)
            calcPrevBtn.addEventListener('click', function(e) {
                var p = _calcPrev;
                if (!p) return;
                if (e.detail === 0) calcExpr.focus(); // [EN] Enter na linijce: przycisk zaraz zniknie, fokus wraca do pola
                _calcCommitValue(p.expr, p.expr.length, p.expr.length, { carry: p.carry, doubt: p.doubt }); // [EN] zwykła zmiana pola: Cofnij oddaje wynik
                STATE.calc.justEvaluated = false;
                _kbSetSel(p.expr.length, p.expr.length);
                liveEval();
            });
        }

        // [EN] dół tego, co widać w polu (rysunek albo tekst) — pod nim jest wolne miejsce na chipy i na linijkę po „=”
        function _calcTextBottom(disp, w) {
            var cs = getComputedStyle(calcExpr);
            var fs = parseFloat(cs.fontSize) || 16;
            var lh = parseFloat(cs.lineHeight) || fs * 1.3;
            var padT = parseFloat(cs.paddingTop) || 0;
            var padX = (parseFloat(cs.paddingLeft) || 0) + (parseFloat(cs.paddingRight) || 0);
            // [EN] Linie z prawdziwego zawijania wyrazów, nie ze scrollHeight — pole ma min-height 44 px, więc 1 linia „wyglądała” na 2.
            if (!_inlineHintCtx) _inlineHintCtx = document.createElement('canvas').getContext('2d');
            _inlineHintCtx.font = cs.fontStyle + ' ' + cs.fontWeight + ' ' + cs.fontSize + ' ' + cs.fontFamily;
            var ls = parseFloat(cs.letterSpacing) || 0;
            var tw = _inlineHintCtx.measureText(calcExpr.value).width + ls * calcExpr.value.length;
            var lines = _countWrappedLines(_inlineHintCtx, calcExpr.value, w.width - padX, ls);
            var padB = parseFloat(cs.paddingBottom) || 0;
            // [EN] Prawdziwa wysokość z textarea (scrollHeight) łapie łamanie długich tokenów bez spacji (np. +sqrt…),
            //      gdy ręczne zliczanie słów zaniży o 1 wiersz; dla 1 linii scrollHeight może mieć min-height 44 px, stąd próg > 1.5*lh.
            var realTextH = calcExpr.scrollHeight > Math.max(48, padT + padB + lh * 1.5)
                ? (calcExpr.scrollHeight - padB)
                : (padT + lines * lh);
            var textBottom = w.top + Math.min(Math.max(padT + lines * lh, realTextH), w.height);
            // [EN] A1: przy rysunku zapisem jest rysunek — podpowiedź pod jego dołem, nigdy obok ani na nim
            var drawn = disp.classList.contains('is-drawn') && calcFormula && !calcFormula.hidden;
            if (drawn) {
                // [EN] mianownik ułamka wystaje poza pudełko rysunku — dół liczony po wszystkich częściach
                textBottom = Math.min(w.bottom, _calcInkRect(calcFormula.firstElementChild).bottom); // [EN] bez podpórek MathLive
            }
            return { bottom: textBottom, lines: lines, tw: tw, padX: padX, padT: padT, lh: lh, drawn: drawn };
        }
        function _placeHintChips() {
            if (!calcLiveHint || calcLiveHint.hidden || !calcLiveHint.classList.contains('is-inline') || !calcExpr || !calcResult) return;
            var disp = calcLiveHint.closest('.calc-display'), wrap = calcExpr.parentElement, row = calcResult.closest('.calc-result-row');
            if (!disp || !wrap || !row) return;
            calcLiveHint.classList.remove('is-noroom', 'is-beside');
            var d = disp.getBoundingClientRect(), w = wrap.getBoundingClientRect(), r = row.getBoundingClientRect();
            var tb = _calcTextBottom(disp, w), textBottom = tb.bottom, lines = tb.lines, tw = tb.tw, padX = tb.padX, padT = tb.padT, lh = tb.lh, drawn = tb.drawn;
            var set = function(top, left, width) { // top/left od krawędzi wewnętrznej panelu (bez ramki)
                calcLiveHint.style.setProperty('--lh-top', Math.round(top - disp.clientTop) + 'px');
                calcLiveHint.style.setProperty('--lh-left', Math.round(left - disp.clientLeft) + 'px');
                calcLiveHint.style.setProperty('--lh-w', Math.max(0, Math.round(width)) + 'px');
                calcLiveHint.classList.toggle('can-scroll', calcLiveHint.scrollWidth > calcLiveHint.clientWidth + 1);
            };
            // [EN] A1: chipy trzymają się dołu ekranika — bez wyniku (niewidoczny / samo „—”) przy samej dolnej krawędzi
            //      po lewej od pola wyniku; przy widocznym wyniku pełny rząd tuż nad wynikiem (bez skoku i kolizji).
            var chipH = Math.max(_INLINE_CHIP_H, calcLiveHint.offsetHeight || 0);
            var resBox = calcResult.getBoundingClientRect();
            var resTop = Math.max(r.top, resBox.top);
            var faded = disp.classList.contains('is-faded');
            var noVal = faded || calcResult.classList.contains('is-noparse');
            if (noVal && r.bottom - chipH >= textBottom + 4) {
                // [EN] przy is-faded stary wynik jest niewidoczny (opacity: 0), więc cały wiersz wyniku jest wolny dla podpowiedzi
                var availLeft = !faded && resBox.width > 0 ? Math.min(w.width, resBox.left - w.left - 8) : w.width;
                var fc = calcLiveHint.firstElementChild;
                var minNeed = fc ? Math.min(w.width, fc.offsetWidth + 4) : 120;
                if (!calcDoubtBtn.hidden) { availLeft = Math.min(availLeft, calcDoubtBtn.getBoundingClientRect().left - w.left - 14); minNeed = Math.min(minNeed, 120); } // [EN] węższy rząd przewija się w bok
                if (availLeft >= minNeed) {
                    set(r.bottom - d.top - chipH, w.left - d.left, availLeft);
                    return;
                }
            }
            // [EN] dwie linijki: do 6 px pustego marginesu podpowiedzi (widoczna pigułka jest niższa) może zajść na puste pudełko czcionki okienka □
            var slack = drawn && calcFormula.firstElementChild._fxLines === 2 ? 6 : 0;
            if (resTop - textBottom + slack >= chipH + 4) { // wolny pas nad wynikiem → pełny rząd przyklejony do dołu pasa
                set(resTop - d.top - chipH - 4, w.left - d.left, w.width);
                return;
            }
            if (!drawn && lines === 1 && calcExpr.value) { // obok wyrażenia: prawa, wolna część wiersza (A1: wyrażenie stoi z lewej)
                var free = w.width - tw - padX - 12;
                var firstChip = calcLiveHint.firstElementChild; // krótki chip („To pensja?”) mieści się w mniejszej szczelinie
                var need = _inlineHintKind === 'incomplete'
                    ? (firstChip ? firstChip.offsetWidth + 8 : 130)
                    : Math.min(96, firstChip ? firstChip.offsetWidth + 4 : 96);
                if (free >= need) {
                    calcLiveHint.classList.add('is-beside');
                    set(w.top - d.top + padT + (lh - chipH) / 2, w.right - d.left - free, free);
                    return;
                }
            }
            // [EN] brak miejsca: podpowiedź (także „Uzupełnij …”) znika pierwsza — zapis i wynik zostają (spec A1, cel 5)
            calcLiveHint.classList.add('is-noroom');
        }

        function _calcAssistExtraPx() { // T4-17/19 — miejsce na chipy/przykłady pod wynikiem (tylko szeroki ekran)
            if (!_calcAssistWide()) return 0;
            var px = 0;
            if (calcLiveHint && !calcLiveHint.hidden && !calcLiveHint.classList.contains('is-inline')) px += Math.max(28, calcLiveHint.offsetHeight || 0);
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

        function _openGraphWith(cmd) { // [EN] z kalkulatora do „Wykresy i komendy” z gotowym wzorem (chip „Wykres” i wpisane „wykres …”)
            graphCommand.value = cmd;
            updateGraphCmdBadge(cmd);
            // [EN] audyt #87: na wąskim ekranie zwiń panel wejścia, żeby narysowany wykres był od razu widoczny
            var kc = /** @type {HTMLDetailsElement|null} */ (document.getElementById('komendaInputCard'));
            if (kc && cmd && !(_wideMQ && _wideMQ.matches)) kc.open = false;
            switchTab('komenda');
            if (panelsEl) panelsEl.scrollTop = 0;
            updateGraph();
        }

        // [EN] chipy samej funkcji: tylko te, które po stuknięciu dadzą wynik (bez „Jeszcze tego nie rozwiążę”)
        var _chipWorksFor = '', _chipWorks = {};
        function _workingChips(chips, raw) {
            if (!window.MATM0_HINT.isFunctionOfX(raw)) return chips;
            if (_chipWorksFor !== raw) { _chipWorksFor = raw; _chipWorks = {}; }
            return chips.filter(function (c) {
                if (c.save) {
                    var old = STATE.constants[_savedConstAt(c.save.name)];
                    return _isFuncConst(c.save) && !_nameTaken(c.save.name) && !(old && _noSpaces(old.value) === _noSpaces(c.save.value));
                }
                if (!c.replace) return true;
                if (!(c.replace in _chipWorks)) {
                    var r = evalCalcExpression(c.replace, { preview: true });
                    _chipWorks[c.replace] = r.kind === 'steps' && !!r.text && r.text !== _UNSUPPORTED_TXT && !(r.text === 'D = ∅' && _hasValueSomewhere(raw));
                }
                return _chipWorks[c.replace];
            });
        }
        function _savedConstAt(name) {
            return STATE.constants.findIndex(function (c) { return !!c && String(c.name).toLowerCase() === name.toLowerCase(); });
        }
        function _noSpaces(s) { return String(s).replace(/\s+/g, ''); }
        // [EN] literę zajmuje stała liczbowa („F = 96485”) albo własna jednostka: funkcja nie może jej po cichu skasować
        function _nameTaken(name) {
            var low = name.toLowerCase();
            return STATE.constants.some(function (c) {
                return !!c && (String(c.name).toLowerCase() === low || (c.kind === 'unit' && String(c.unit).toLowerCase() === low)) && (c.kind === 'unit' || !_isFuncConst(c));
            });
        }
        // [EN] silnik podaje dla floor, round i x! dziedzinę pustą, choć funkcja ma wartości — takiej odpowiedzi nie proponujemy
        function _hasValueSomewhere(raw) {
            var d = window.MATM0_HINT.functionDef(raw), fn = window.MATM0_NUMERIC.compileGraphExpression(d ? d.bodyX : raw);
            return [-2.3, 0.4, 1.37, 5, 20].some(function (x) { try { return isFinite(fn(x)); } catch (e) { return false; } });
        }
        function _constsChanged() { var saved = saveConstants(); registerCustomUnits(); renderConstants(); liveEval(); return saved; }
        // [EN] chip „Zapisz f(x)”: funkcja trafia do Moich Stałych, ta sama nazwa jest podmieniana, a Cofnij oddaje poprzedni wpis
        function _saveFunctionConst(fn) {
            if (_nameTaken(fn.name)) return;
            var at = _savedConstAt(fn.name), old = STATE.constants[at], entry = { name: fn.name, value: fn.value, unit: '' };
            if (at >= 0) STATE.constants[at] = entry; else STATE.constants.push(entry);
            var back = function () {
                var now = STATE.constants.indexOf(entry);
                if (now < 0) return;
                if (old) STATE.constants[now] = old; else STATE.constants.splice(now, 1);
                _constsChanged();
            };
            if (!_constsChanged()) { // [EN] brak miejsca: komunikat błędu zostaje, a lista wraca do tego, co naprawdę jest zapisane
                if (old) STATE.constants[at] = old; else STATE.constants.pop();
                registerCustomUnits(); renderConstants(); liveEval();
                return;
            }
            showToast((old ? 'Zmieniono ' : 'Zapisano ') + fn.name + '(' + fn.v + '), użyj np. ' + fn.name + '(2)', 'success', {
                action: 'Cofnij',
                onAction: back
            });
        }

        function _makeLiveHintChip(c) {
            var btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'calc-hint-chip' + (c.replace != null || c.graph || c.save ? ' calc-hint-chip--suggest' : ''); // długi podpis → wielokropek, nie wyjazd za ekran
            btn.textContent = c.label || c;
            if (c.title) { btn.title = c.title; btn.setAttribute('aria-label', c.title); }
            btn.addEventListener('mousedown', function (e) { e.preventDefault(); }); // fokus zostaje w polu
            btn.addEventListener('click', function () {
                if (!calcExpr) return;
                if (c.save) { _saveFunctionConst(c.save); return; }
                if (c.graph && graphCommand) { _openGraphWith(c.graph); return; } // [EN] chip „Wykres” przy samej funkcji
                if (c.replace != null) { // chip „Jako pensja / Jako VAT” podmienia całe wyrażenie
                    _calcCommitValue(c.replace, c.replace.length, c.replace.length);
                } else {
                    var ins = c.insert != null ? c.insert : (' ' + c);
                    var focused = document.activeElement === calcExpr;
                    var pos = focused && calcExpr.selectionStart != null ? calcExpr.selectionStart : calcExpr.value.length;
                    var before = calcExpr.value.slice(0, pos);
                    if (/^\s/.test(ins) && /\s$/.test(before)) ins = ins.replace(/^\s+/, '');
                    else if (ins && !/^\s/.test(ins) && before.length > 0 && !/\s$/.test(before)) ins = ' ' + ins;
                    insertAtCursor(calcExpr, ins);
                }
                liveEval();
            });
            return btn;
        }
        function updateCalcLiveHint() {
            _cancelLiveHintBubble();
            if (!calcLiveHint) return;
            // Chemia K2c (decyzja 2): wpis jonowy bez środowiska — klikalne przyciski dopisują środowisko do pola
            if (_calcChemEnvChips && _calcChemEnvChips.length) {
                var makeEnv = function(box) {
                    _calcChemEnvChips.forEach(function(c) { box.appendChild(_makeLiveHintChip(c)); });
                };
                if (_calcAssistBubbleKind) _hideCalcAssistBubble();
                if (_calcChipsInline()) {
                    _showInlineHint('incomplete', makeEnv);
                    return;
                }
                _hideInlineHint();
                calcLiveHint.replaceChildren();
                makeEnv(calcLiveHint);
                calcLiveHint.hidden = false;
                _scheduleAssistLayout(true);
                return;
            }
            // Łagodna podpowiedź przy niepełnym zapisie (puste □ / urwany szablon) — niezależna od standardLiveHint
            if (_calcIncompleteHint) {
                var makeInc = function(box) {
                    var pill = document.createElement('span');
                    pill.className = 'calc-incomplete-hint';
                    pill.textContent = _calcIncompleteHint;
                    box.appendChild(pill);
                };
                if (_calcAssistBubbleKind) _hideCalcAssistBubble();
                if (_calcChipsInline()) {
                    _showInlineHint('incomplete', makeInc);
                    return;
                }
                _hideInlineHint();
                calcLiveHint.replaceChildren();
                makeInc(calcLiveHint);
                calcLiveHint.hidden = false;
                _scheduleAssistLayout(true);
                return;
            }
            var hadIncomplete = _inlineHintKind === 'incomplete' || (calcLiveHint && !!calcLiveHint.querySelector('.calc-incomplete-hint'));
            if (_inlineHintKind === 'incomplete') _hideInlineHint();
            if (!(STATE.settings && STATE.settings.standardLiveHint)) {
                calcLiveHint.hidden = true;
                calcLiveHint.replaceChildren();
                if (_calcAssistBubbleKind === 'live') _hideCalcAssistBubble();
                _scheduleAssistLayout(hadIncomplete);
                return;
            }
            var HINT = window.MATM0_HINT;
            if (!HINT || typeof HINT.getLiveHints !== 'function') {
                calcLiveHint.hidden = true;
                if (_calcAssistBubbleKind === 'live') _hideCalcAssistBubble();
                _scheduleAssistLayout();
                return;
            }
            var exprNow = calcExpr ? calcExpr.value : '';
            var chips = _workingChips(HINT.getLiveHints(exprNow), exprNow);

            if (_calcChipsInline()) { // klawisze — chipy w panelu (_showInlineHint), nie dymek nad kartą ani rząd pod wynikiem
                if (_calcAssistBubbleKind === 'live') _hideCalcAssistBubble();
                if (_inlineHintKind && _inlineHintKind !== 'live' && !(_inlineHintKind === 'unknown' && chips.length)) return; // „Czy chodziło o…” ma pierwszeństwo
                if (!chips.length) { if (_inlineHintKind === 'live') _hideInlineHint(); return; }
                _showInlineHint('live', function(box) { chips.forEach(function(c) { box.appendChild(_makeLiveHintChip(c)); }); });
                return;
            }
            _hideInlineHint();

            if (_calcAssistBubbleKind) _hideCalcAssistBubble();
            if (!chips.length) { calcLiveHint.hidden = true; calcLiveHint.replaceChildren(); _scheduleAssistLayout(); return; }
            if (calcEmptySuggest && !calcEmptySuggest.hidden && calcEmptySuggest.querySelector('.is-unknown')) {
                calcEmptySuggest.hidden = true;
            }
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
            'sum','suma','min','max','avg','mean','mediana','median','odchylenie','wariancja',
            'sind','cosd','tand','asind','acosd','atand',
            'mod'].concat((window.MATM0_FNS || { names: [] }).names); // [EN] nazwy funkcji z jednego źródła (js/math-fns.js)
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
            'stala','avogadra','plancka','boltzmanna','hz','nute','note','masa','molowa','molar','mass',
            // komendy matematyczne i różniczki (niekompletny wzór nie może winić „lim”)
            'lim','granica','pochodna','calka','calkuj','rozwiaz','uprosc','rozloz','rozwin','wspolny','mianownik','dx','dy','dt','dn','oo','inf',
            // komendy online i język naturalny (spec §3.1.1 — bez fałszywego „Nie rozumiem” na znanych słowach)
            'pogoda','pogode','pogody','prognoza','prognoze','weather','forecast','temperatura','temperature','temperatury','temp',
            'odczuwalna','odczuwalne','feels','like',
            'dojazd','dojazdu','podrozy','przejazdu','travel','odleglosc','dystans','distance',
            'autem','samochodem','rowerem','pieszo','piechota','driving','cycling','walking',
            'akcje','akcji','akcja','gielda','notowania','stock','etf','kurs','czas',
            'kosztuje','kosztuja','sprawdz','pokaz','wyznacz',
            'przelicz','zamien','konwertuj','convert','rachunek','rozdziel',
            'druga','drugiego','rzedu','szescienny','kwadratowy','osemkowo',
            'celsjusza','fahrenheita','czynniki','kwadratu','szescianu','miedzy','pomiedzy','between'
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
            // [EN] rozdziel zmienną sklejoną z nazwą funkcji (np. ręcznie wpisane „2nsqrt(n)”, „xsin(x)” — inaczej zgłaszało „Nie rozumiem jednostki nsqrt”)
            var scanRaw = raw.replace(/(^|[^A-Za-zÀ-ſ])([xyzntkab])(arcsin|arccos|arcctg|arctg|arctan|sinh|cosh|tanh|sin|cos|ctg|cot|tg|tan|cosec|sec|ln|log|sqrt|cbrt|abs)(?=\s*[\(_^0-9]|$)/gi, '$1$2 $3');
            var words = scanRaw.match(/[A-Za-zÀ-ſ]+/g) || [];
            for (var i = 0; i < words.length; i++) {
                var w = fold(words[i]);
                if (known[w] || live[w]) continue;
                var esc = words[i].replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
                var isUnitPos = new RegExp('(?:\\d\\s*' + esc + '|\\b(?:na|do|to|in|w)\\s+' + esc + ')(?![A-Za-zÀ-ſ])', 'i').test(raw);
                if (w.length < 2) {
                    if (isUnitPos && !/^[xyzntkieabcm]$/.test(w)) {
                        return 'Nie rozumiem jednostki „' + words[i] + '”. Zobacz instrukcję';
                    }
                    continue;
                }
                if (isUnitPos) return 'Nie rozumiem jednostki „' + words[i] + '”. Zobacz instrukcję';
                return 'Nie rozumiem słowa „' + words[i] + '”. Zobacz instrukcję';
            }
            // [EN] poprawny zapis równania/układu, którego solver jeszcze nie umie: nie „Nie rozumiem” (zrzut 2026-12-12 22:12 — „czy źle napisałem?”)
            //      każdy wiersz „;” to relacja, której obie strony parser rozumie; śmieci (x=+*, (x) dalej dostają „Nie rozumiem”
            var ST = window.MATM0_STEPS;
            if (ST && ST._core && /[=<>≤≥≠]/.test(raw) && raw.split(/\s*;\s*/).every(function (row) {
                var sides = row.split(/<=|>=|[=<>≤≥≠]/);
                if (sides.length < 2) return false;
                try { return sides.every(function (sd) { return !!sd.trim() && !!ST._core.parse(sd.trim()); }); } catch (e) { return false; }
            })) return 'Zapis jest dobry, ale tego jeszcze nie rozwiążę';
            return 'Nie rozumiem tego zapisu. Zobacz instrukcję';
        }
        function updateCalcEmptySuggest(res) {
            if (!calcEmptySuggest) return;
            _clearEmptySuggestTimers();
            if (_calcIncompleteHint || (_calcChemEnvChips && _calcChemEnvChips.length)) {
                calcEmptySuggest.hidden = true;
                if (_isEmptySuggestBubble(_calcAssistBubbleKind)) _hideCalcAssistBubble();
                return;
            }
            if (!(STATE.settings && STATE.settings.suggestOnEmpty) || !calcExpr || !calcExpr.value.trim()) {
                _hideEmptySuggest();
                return;
            }
            // [EN] Urwany zapis w trakcie pisania (_fxIsTail: 2*(5+), sqrt(12+), 2*() ma już ducha □/domknięcie — nie strasz „Nie rozumiem”
            if (!res || res.value !== null || res.text != null || res.pendingFx || res.pendingOnline || _fxIsTail) {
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
            if (_inlineHintKind && _inlineHintKind !== 'live' && _inlineHintKind !== 'incomplete') _hideInlineHint();
            if (_isEmptySuggestBubble(_calcAssistBubbleKind)) _hideCalcAssistBubble();
            _scheduleAssistLayout();
        }

        // Treść podpowiedzi → { label, applyValue, kind } albo null. Bez DOM-u, żeby
        // dało się ją policzyć wcześnie i pokazać później (dwa progi czasowe).
        function _buildEmptySuggest(exprSnap) {
            var HINT = window.MATM0_HINT;

            // [EN] „wykres x^2-3”: wykresy rysuje druga zakładka — jedno stuknięcie przenosi tam z gotowym wzorem
            var gr = /^\s*(?:(?:na)?rysuj|plot|wykresy?)(?:(?:\s+wykresy?(?:\s+funkcj[ięe])?|\s+funkcj[ięe])?\s*:?\s*|(?:(?:\s+wykresy?(?:\s+funkcj[ięe])?|\s+funkcj[ięe])(?:\s*:\s*|\s+(?![\s:*/^=]|\+\s))|(?:\s*:\s*|\s+(?![\s:*/^=]|[+\-−]\s)))(\S.*))$/i.exec(exprSnap); // ten sam wzór co CMD_LEAD_RE w js/graph-ui.js
            if (gr) return { label: 'Narysuj w „Wykresy i komendy” ›', applyValue: (gr[1] || '').trim(), kind: 'graph' };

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
            // [EN] „f(2) = 5” przy zapisanej f: równości nie ma czego rozwiązywać, ale wartość f(2) jest policzalna
            var call = /^([^=<>≤≥≠]+)=[^=<>≤≥≠]*$/.exec(exprSnap), lhs = call ? call[1].trim() : '';
            if (lhs && _PARSER.resolveFunctionConstants(lhs, _parserEvaluateOpts({})) !== lhs) {
                var fv = evalCalcExpression(lhs, { preview: true });
                if (fv && fv.value !== null) return { label: 'Rozumiem to jako: ' + lhs + ' = ' + formatCalcResult(fv), applyValue: lhs, kind: 'intent' };
            }
            // [EN] Fallback — korekta literówki znanej komendy (Warstwa A).
            if (HINT && typeof HINT.fuzzySuggest === 'function') {
                var sug = HINT.fuzzySuggest(exprSnap);
                if (sug) return { label: 'Czy chodziło o: ' + sug + '?', applyValue: sug, kind: 'fuzzy' };
            }
            // [EN] sama funkcja z x: rozumiemy ją — zamiast „Nie rozumiem” są chipy poleceń (getLiveHints)
            if (HINT && typeof HINT.isFunctionOfX === 'function' && HINT.isFunctionOfX(exprSnap)) return null;
            // [EN] żywe chipy (np. pogoda, pit, pensja, ile dni) prowadzą dalej — nie nadpisuj ich przez „Nie rozumiem”
            if (STATE.settings && STATE.settings.standardLiveHint && HINT && typeof HINT.getLiveHints === 'function' && HINT.getLiveHints(exprSnap).length > 0) return null;
            // [EN] Ostatnia deska: powiedz WPROST, że nie rozumiemy (i czego).
            var expl = _explainNoResult(exprSnap);
            return expl ? { label: expl, applyValue: null, kind: 'unknown' } : null;
        }

        function _makeInfoIcon() {
            var svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
            svg.setAttribute('class', 'ui-icon calc-info-icon');
            svg.setAttribute('aria-hidden', 'true');
            var use = document.createElementNS('http://www.w3.org/2000/svg', 'use');
            use.setAttribute('href', '#i-info');
            svg.appendChild(use);
            return svg;
        }

        function _renderEmptySuggest(sug, exprSnap) {
            var label = sug.label, applyValue = sug.applyValue, kind = sug.kind;
            var apply = function () {
                if (kind === 'unknown') {   // nie ma czego podstawić — otwórz instrukcję
                    ensureHelpSystem();
                    activeCommandTarget = 'calculator';
                    openCommandHelp();
                    return;
                }
                if (kind === 'graph') { _calcAssistBubbleKind = null; _openGraphWith(applyValue); return; }
                _calcCommitValue(applyValue, applyValue.length, applyValue.length);
                _calcAssistBubbleKind = null;
                liveEval();
            };

            if (_calcChipsInline()) { // klawisze — jeden klikalny chip w panelu (to samo miejsce co chipy na żywo)
                calcEmptySuggest.hidden = true;
                _cancelLiveHintBubble();
                if (_calcAssistBubbleKind) _hideCalcAssistBubble();
                _showInlineHint(kind, function(box) {
                    var btn = document.createElement('button');
                    btn.type = 'button';
                    btn.className = 'calc-hint-chip calc-hint-chip--suggest is-' + kind;
                    if (kind === 'unknown') {
                        var txt = document.createElement('span');
                        txt.className = 'calc-suggest-text';
                        // [EN] telefon: samo sedno, bo pełne zdanie urywało się na „Nie rozumiem sło…”; do instrukcji prowadzi ikona „i”
                        txt.textContent = _isCalcMobileLayout() ? label.replace(/ (?:słowa|jednostki) (?=„)/, ' ').replace('. Zobacz instrukcję', '') : label;
                        btn.appendChild(txt);
                        if (txt.textContent !== label) { // [EN] czytnik ekranu słyszy też, dokąd prowadzi stuknięcie
                            var more = document.createElement('span');
                            more.className = 'sr-only';
                            more.textContent = '. Zobacz instrukcję';
                            btn.appendChild(more);
                        }
                        btn.appendChild(_makeInfoIcon());
                    } else {
                        btn.textContent = label;
                    }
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
            if (kind === 'unknown') btn.appendChild(_makeInfoIcon());
            btn.addEventListener('click', apply);
            calcEmptySuggest.appendChild(btn);
            calcEmptySuggest.hidden = false;
            _scheduleAssistLayout();
        }

        // [EN] Jednolity stos Cofnij/Ponów dla #calcExpr: spina wpisy z klawiatury fizycznej/OS,
        //      padu 4×5, klawiatury Wzory, „=” i „AC” (bez kruchego execCommand i bez utraty historii).
        var _CALC_UNDO_MAX = 80;
        var _calcUndo = [];
        var _calcRedo = [];
        var _calcUndoSnap = { v: '', s: 0, e: 0, ts: 0, native: false, dir: 0 };
        var _calcFreshCleared = false;
        function _calcReadCurSel() {
            if (!calcExpr) return { s: 0, e: 0 };
            var v = calcExpr.value;
            if (document.activeElement === calcExpr && calcExpr.selectionStart != null) {
                return { s: calcExpr.selectionStart, e: calcExpr.selectionEnd != null ? calcExpr.selectionEnd : calcExpr.selectionStart };
            }
            if (typeof _kbReadSel === 'function') {
                var ks = _kbReadSel();
                return { s: ks.start, e: ks.end };
            }
            return { s: v.length, e: v.length };
        }
        function _calcUndoPushSnap(snap) {
            var top = _calcUndo.length ? _calcUndo[_calcUndo.length - 1] : null;
            if (top && top.v === snap.v && top.s === snap.s && top.e === snap.e) { top.c = snap.c || null; top.d = snap.d || null; return; }
            _calcUndo.push({ v: snap.v, s: snap.s, e: snap.e, c: snap.c || null, d: snap.d || null });
            if (_calcUndo.length > _CALC_UNDO_MAX) _calcUndo.shift();
        }
        function _calcUndoSync(opts) {
            if (!calcExpr) return;
            var cur = calcExpr.value;
            var sel = _calcReadCurSel();
            var now = Date.now();
            _calcCarry = _CARRY.move(_calcCarry, cur, sel.e);
            if (opts && opts.reset) {
                _calcUndo = [];
                _calcRedo = [];
                _calcFreshCleared = false;
                _calcUndoSnap = { v: cur, s: sel.s, e: sel.e, ts: now, native: false, dir: 0, c: _calcCarry, d: _calcDoubt };
                return;
            }
            if (opts && opts.replaceTop) {
                _calcFreshCleared = false;
                _calcUndoSnap = { v: cur, s: sel.s, e: sel.e, ts: now, native: false, dir: 0, c: _calcCarry, d: _calcDoubt };
                return;
            }
            if (cur === _calcUndoSnap.v) {
                _calcUndoSnap.s = sel.s;
                _calcUndoSnap.e = sel.e;
                _calcUndoSnap.c = _calcCarry; // [EN] nadpisane tymi samymi cyframi: tekst bez zmian, a pełnej wartości już nie ma
                return;
            }
            var native = !!(opts && opts.native);
            var diff = cur.length - _calcUndoSnap.v.length;
            var dir = diff === 1 ? 1 : (diff === -1 ? -1 : 0);
            var wordBreak = dir === 1 && /\s$/.test(cur) && !/\s$/.test(_calcUndoSnap.v);
            var coalesce = !_calcFreshCleared && native && _calcUndoSnap.native && dir !== 0 &&
                dir === _calcUndoSnap.dir && (now - _calcUndoSnap.ts) < 450 && !wordBreak;
            if (!coalesce) {
                _calcUndoPushSnap(_calcUndoSnap);
                _calcRedo = [];
            }
            _calcFreshCleared = false;
            _calcUndoSnap = { v: cur, s: sel.s, e: sel.e, ts: now, native: native, dir: dir, c: _calcCarry, d: _calcDoubt };
        }
        /** Kursor przestawiony pisaniem (np. „)” przechodzi za nawias), nie strzałką — zapamiętany jak po edycji. */
        function _calcPlaceCaret(s, e) {
            try { calcExpr.setSelectionRange(s, e); } catch (err) {}
            _kbSyncSel();
            if (calcExpr.value === _calcUndoSnap.v) { _calcUndoSnap.s = s; _calcUndoSnap.e = e; }
        }
        /** Czy od ostatniej edycji kursor przestawiono strzałką albo stuknięciem (wtedy człowiek celowo wszedł do pola). */
        function _calcCaretMoved() {
            var sel = _calcReadCurSel();
            return calcExpr.value === _calcUndoSnap.v && (sel.s !== _calcUndoSnap.s || sel.e !== _calcUndoSnap.e);
        }
        /** ⌫ po znaku, który wyszedł z pola (100/4+⌫0): gdzie stał kursor, zanim ten znak wpisano; −1 = nie wiadomo albo to nie koniec pola. */
        function _calcCaretBefore(text, at) {
            for (var i = _calcUndo.length - 1; i >= 0; i--) {
                var u = _calcUndo[i];
                if (u.v === text) return u.s === u.e && u.s <= at && /^\)*$/.test(text.slice(u.s, at)) ? u.s : -1;
            }
            return -1;
        }
        function _calcCommitValue(nextVal, nextStart, nextEnd, opts) {
            _calcLastTap.ts = 0;
            if (!calcExpr) return;
            var cur = calcExpr.value;
            var ns = nextStart != null ? nextStart : nextVal.length;
            var ne = nextEnd != null ? nextEnd : ns;
            var carry = _carryNow();
            if (nextVal !== cur || (_calcFreshCleared && nextVal !== _calcUndoSnap.v)) {
                if (!(opts && opts.noUndo)) {
                    var before;
                    if (_calcFreshCleared) {
                        before = _calcUndoSnap;
                    } else if (cur === _calcUndoSnap.v) {
                        var cs = _calcReadCurSel();
                        before = { v: cur, s: cs.s, e: cs.e, ft: (opts && opts.ftPrev) || _calcUndoSnap.ft || null, c: carry, d: _calcDoubt };
                    } else {
                        before = { v: cur, s: cur.length, e: cur.length, ft: (opts && opts.ftPrev) || null, c: carry, d: _calcDoubt };
                    }
                    if (before.v !== nextVal) {
                        _calcUndoPushSnap(before);
                        _calcRedo = [];
                    }
                }
                calcExpr.value = nextVal;
            }
            _calcFreshCleared = false;
            // [EN] Nowy tekst nie ma pełnej wartości, chyba że poda ją „=”, historia albo szablon (carry) lub jest to edycja obok wyniku (edit)
            _calcCarry = opts && opts.edit ? _CARRY.move(carry, nextVal, ne) : (opts && opts.carry) || null;
            if (opts && opts.doubt !== undefined) _calcDoubt = opts.doubt && !opts.doubt.scan ? { read: nextVal, scan: opts.doubt } : opts.doubt; // [EN] sam powód: niepewny jest cały nowy tekst
            _calcUndoSnap = { v: nextVal, s: ns, e: ne, ts: Date.now(), native: false, dir: 0, ft: (opts && opts.ftNext) || null, c: _calcCarry, d: _calcDoubt };
            if (!(opts && opts.skipSel) && document.activeElement === calcExpr) {
                try { calcExpr.setSelectionRange(ns, ne); } catch (e) {}
            }
        }
        function _clearCalcEvalState() {
            STATE.calc.justEvaluated = false;
            STATE.calc._evalText = null;
            STATE.calc._evalUnit = null;
            STATE.calc._evalDisplayText = null;
        }
        function _calcApplyUndo(isRedo) {
            if (!calcExpr) return false;
            if (!_calcFreshCleared && calcExpr.value !== _calcUndoSnap.v) _calcUndoSync({ native: false });
            _calcFreshCleared = false;
            var from = isRedo ? _calcRedo : _calcUndo;
            var to = isRedo ? _calcUndo : _calcRedo;
            if (!from.length) return false;
            var curSel = _calcReadCurSel();
            var curFt = (_ftState && _ftExact && _ftExpr === calcExpr.value) ? { tree: _ftState.tree, cursor: _ftState.cursor } : null;
            to.push({ v: calcExpr.value, s: curSel.s, e: curSel.e, ft: curFt, c: _carryNow(), d: _calcDoubt });
            if (to.length > _CALC_UNDO_MAX) to.shift();
            var target = from.pop();
            calcExpr.value = target.v;
            _calcCarry = target.c || null;
            _calcDoubt = target.d || null;
            _calcUndoSnap = { v: target.v, s: target.s, e: target.e, ts: Date.now(), native: false, dir: 0, ft: target.ft || null, c: _calcCarry, d: _calcDoubt };
            _clearCalcEvalState();
            _calcExitPos = -1;
            _calcTapText = false;
            if (target.ft && window.MATM0_FTREE) {
                _ftState = window.MATM0_FTREE.createState(target.ft.tree, target.ft.cursor);
                _ftExpr = target.v;
                _ftExact = true;
                _ftVarSel = false;
            } else {
                _ftReset();
            }
            if (_fkPage === 'wzory' && calcExpr.getAttribute('inputmode') === 'none') {
                _fkFocusNone(target.s, target.e);
            } else {
                _kbSetSel(target.s, target.e);
                if (document.activeElement === calcExpr) {
                    try { calcExpr.setSelectionRange(target.s, target.e); } catch (err) {}
                }
            }
            if (!target.ft) _ftSyncFromField({ syncCursor: true, sel: { start: target.s, end: target.e } });
            liveEval();
            _fkRefreshFormulaSlot();
            _syncCalcDrawn();
            return true;
        }

        function insertAtCursor(input, text) {
            var focused = document.activeElement === input;
            var start = focused && input.selectionStart != null ? input.selectionStart : input.value.length;
            var end   = focused && input.selectionEnd   != null ? input.selectionEnd   : input.value.length;
            var next  = input.value.slice(0, start) + text + input.value.slice(end);
            if (input === calcExpr) {
                _calcCommitValue(next, start + text.length, start + text.length, _carryEdit(start, end));
            } else {
                input.value = next;
                try { input.setSelectionRange(start + text.length, start + text.length); } catch(e) {}
            }
        }
        function _insertCalcExprText(text) {
            text = _calcExitPrefix(text) + text;
            var wasFocused = document.activeElement === calcExpr; // [EN] pad nie focusuje — inaczej mobile otwiera klawiaturę co tap
            var FK = window.MATM0_FKEYS;
            if (FK && calcExpr && calcExpr.value && text.length === 1) {
                var s = wasFocused && calcExpr.selectionStart != null ? calcExpr.selectionStart : calcExpr.value.length;
                var en = wasFocused && calcExpr.selectionEnd != null ? calcExpr.selectionEnd : calcExpr.value.length;
                if (text === '=' && typeof FK.physicalBeforeInput === 'function') {
                    var editEq = function(v) { return FK.physicalBeforeInput(v, s, en, '=', { isSentence: document.body.classList.contains('calc-sentence') }); };
                    var eqPhys = editEq(calcExpr.value);
                    if (eqPhys) {
                        _calcCommitValue(eqPhys.value, eqPhys.selStart, eqPhys.selEnd, { carry: _carryFollow(editEq) });
                        if (!wasFocused && calcExpr && document.activeElement === calcExpr) calcExpr.blur();
                        _kbSyncSel();
                        liveEval();
                        return;
                    }
                }
                var editT = function(v) { return FK.insertTemplate(v, s, en, { label: text, ins: text }); };
                var res = editT(calcExpr.value);
                if (res.value !== calcExpr.value.slice(0, s) + text + calcExpr.value.slice(en)) {
                    _calcCommitValue(res.value, res.selStart, res.selEnd, { carry: _carryFollow(editT) });
                    if (!wasFocused && calcExpr && document.activeElement === calcExpr) calcExpr.blur();
                    _kbSyncSel();
                    liveEval();
                    return;
                }
            }
            insertAtCursor(calcExpr, text);
            if (!wasFocused && calcExpr && document.activeElement === calcExpr) calcExpr.blur(); // [EN] fallback gdy platforma sama da focus
            _kbSyncSel();
            liveEval();
        }

        // [EN] Jedna ścieżka ⌫ (klawisze Liczby, Backspace fizyczny i systemowy): szablony □ przez smartBackspace,
        //      zmiana zapisana przez _calcEditRange (zostaje ⌘Z), potem kursor/zaznaczenie z wyniku.
        function _calcSmartBackspace(s, e) {
            _calcExitPos = -1;
            var FT = window.MATM0_FTREE, FK = window.MATM0_FKEYS, cur = calcExpr.value;
            var ftSt = FT ? _ftSyncFromField({ syncCursor: true, sel: { start: s, end: e } }) : null;
            if (ftSt && _ftExact && !FT.isTreeEmpty(ftSt.tree) && (s === e || (e === s + 1 && cur.charAt(s) === FT.SLOT) || _ftVarSel)) {
                var nextSt = FT.backspace(ftSt);
                var prevFt = { tree: ftSt.tree, cursor: ftSt.cursor };
                var nextExpr = FT.toExpr(nextSt.tree);
                var nextRange = FT.cursorToRange(nextSt.tree, nextSt.cursor);
                _ftState = nextSt; _ftExpr = nextExpr; _ftExact = true; _ftVarSel = false;
                if (nextExpr !== cur) {
                    _calcCommitValue(nextExpr, nextRange.start, nextRange.end, { carry: _carryTree(prevFt, nextSt.tree), ftPrev: prevFt, ftNext: { tree: nextSt.tree, cursor: nextSt.cursor } });
                } else if (document.activeElement === calcExpr) {
                    try { calcExpr.setSelectionRange(nextRange.start, nextRange.end); } catch (err) {}
                }
                _kbSetSel(nextRange.start, nextRange.end);
                return;
            }
            if (!FK) { if (s !== e) _calcEditRange(s, e, ''); else if (s > 0) _calcEditRange(s - 1, s, ''); return; }
            var editB = function(v) { return _calcUnitBksp(v, s, e) || FK.smartBackspace(v, s, e); };
            var res = editB(cur), nx = res.value;
            if (nx !== cur) _calcCommitValue(nx, res.selStart, res.selEnd, { carry: _carryFollow(editB) });
            else if (document.activeElement === calcExpr) { try { calcExpr.setSelectionRange(res.selStart, res.selEnd); } catch (err) {} }
            _kbSetSel(res.selStart, res.selEnd);
        }
        function _calcEditRange(start, end, text, opts) {
            var cur = calcExpr.value;
            var next = cur.slice(0, start) + text + cur.slice(end);
            _calcCommitValue(next, start + text.length, start + text.length, opts || _carryEdit(start, end));
        }
        // AC z padu kasuje bez fokusu, więc ⌘Z nie pomoże — przy dłuższym wyrażeniu dymek „Cofnij”.
        // Krótkie wpisy (do 12 znaków) i sam wynik po „=” czyścimy po cichu, jak zwykły kalkulator.
        var _CALC_AC_UNDO_MIN = 12;

        // ↑/↓ w polu = poprzednie/następne działanie z historii (jak w terminalu).
        // ↑ działa w pierwszej linii pola, ↓ w ostatniej — wielolinijkowe wyrażenie
        // dalej da się przechodzić strzałkami. Własna edycja pola kończy przeglądanie,
        // a ↓ za najnowszym wpisem oddaje to, co było wpisane przed pierwszym ↑.
        var _calcHistNav = { idx: -1, draft: '', draftCarry: null, draftDoubt: null, shown: null };
        function _calcHistoryExprs() {
            var out = [];
            STATE.history.forEach(function(it) {
                var raw = String(it && it.text || '').split(' = ')[0], ex = raw.trim(), c = it && it.carry;
                if (ex && (!out.length || out[out.length - 1].text !== ex)) out.push({ text: ex, carry: _CARRY.load(c && Object.assign({}, c, { at: c.at - raw.indexOf(ex) }), ex) });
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
            if (_calcHistNav.idx < 0) { _calcHistNav.draft = val; _calcHistNav.draftCarry = _carryNow(); _calcHistNav.draftDoubt = _calcDoubt; }
            _calcHistNav.idx = next;
            var item = next < 0 ? { text: _calcHistNav.draft, carry: _calcHistNav.draftCarry, doubt: _calcHistNav.draftDoubt } : list[next];
            _calcEditRange(0, val.length, item.text, { carry: item.carry, doubt: item.doubt || null });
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
            _calcFreshCleared = true; // [EN] trzyma poprzedni wynik w _calcUndoSnap, więc „5 → nowy wpis” jest 1 krokiem ⌘Z
            calcExpr.value = '';
            _calcCarry = null;
            _calcDoubt = null;
            _ftReset();
            if (document.activeElement === calcExpr) { try { calcExpr.setSelectionRange(0, 0); } catch (e) {} }
            _clearCalcEvalState();
        }

        // Fizyczna klawiatura ma te same zasady co pad: po „=” cyfra/tekst zaczyna nową
        // kalkulację, operator kontynuuje na wyniku. Kliknięcie w pole wyłącza ten stan, więc ręczna edycja pozostaje możliwa.
        function _calcKeyAfterEquals(key) {
            if (!STATE.calc.justEvaluated) return;
            if (['+', '-', '*', '/', '×', '÷', '%'].indexOf(key) !== -1) {
                STATE.calc.justEvaluated = false;
            } else if (key !== '=' && key.length === 1) {
                _beginFreshCalcAfterEquals();
            } else if (key === 'Backspace' || key === 'Delete') {
                STATE.calc.justEvaluated = false;
            }
        }

        // Pisanie bez kursora w polu: fokus w keydown, bez preventDefault — przeglądarka wstawia ten sam znak już do pola,
        // więc idzie tą samą drogą co zwykłe pisanie (nawiasy, ułamki, potęgi, litery), bez osobnej listy dozwolonych znaków.
        function _calcTypeIntoField(key) {
            _calcKeyAfterEquals(key);
            calcExpr.focus({ preventScroll: true });
        }

        // Placeholder: na wąsko — marquee; gdy jest miejsce w pionie — zawijanie (2 linie, wyrównane do prawej).
        var _calcPh = null, _calcPhInner = null, _calcPhWrapProbe = null, _calcPhShown = true;
        function updatePlaceholderMarquee() {
            if (!_calcPh || !_calcPhInner) return;
            var wrap = calcExpr && calcExpr.parentElement;
            var empty = !calcExpr.value;
            if (!empty && !_calcPhShown && !_calcPh.classList.contains('is-visible')) return;
            _calcPhShown = empty;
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
        // Skaner wzoru ze zdjęcia (js/scanner.js): przycisk aparatu w pasku narzędzi pod klawiaturą (mobile) i pasku trybu (desktop).
        (function () {
            var scanBtns = document.querySelectorAll('.calc-scan-btn');
            // Skrypty skanera ładują się dopiero przy pierwszym dotknięciu (zero kosztu na starcie).
            var loading = null;
            window.loadScanner = function () {
                if (window.MATM0_SCANNER && window.MATM0_FIMG && window.MATM0_FIMG.isWasmReady()) return Promise.resolve();
                if (!loading) {
                    var scriptsReady = (window.MATM0_SCANNER && window.MATM0_FIMG)
                        ? Promise.resolve()
                        : Promise.all(['js/formula-image.js', 'js/scanner-view.js', 'js/scanner-auto.js', 'js/scanner.js'].map(function (src) {
                            return new Promise(function (ok, fail) {
                                var el = document.createElement('script');
                                el.src = src; // bez ?v: tak je ma precache SW (offline po aktualizacji); świeżość daje wersjonowany cache
                                el.onload = ok; el.onerror = function () { fail(new Error(src)); };
                                document.head.appendChild(el);
                            });
                        }));
                    loading = scriptsReady.then(function () {
                        return window.MATM0_FIMG.initWasm().then(function (ok) {
                            if (!ok) throw new Error('js/wasm/formula-image.wasm');
                        });
                    }).catch(function (e) { loading = null; throw e; });
                }
                return loading;
            };
            scanBtns.forEach(function (btn) {
                btn.addEventListener('click', function () {
                    window.loadScanner().then(function () { window.MATM0_SCANNER.open({ opener: btn }); }, function () {
                        showToast('Nie udało się wczytać skanera. Sprawdź połączenie.', 'error');
                    });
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
                _calcResizeRaf = requestAnimationFrame(function() {
                    _calcResizeRaf = 0;
                    _calcBtnScale = 1;
                    updatePlaceholderMarquee();
                    fitCalcLayout();
                });
            };
            window.addEventListener('resize', onResize);
            window.addEventListener('orientationchange', onResize);
            if (window.visualViewport) {
                window.visualViewport.addEventListener('resize', onResize);
            }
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
            if (window.MATM0_TEXTFLOW && _calcPh.classList.contains('is-visible')) window.MATM0_TEXTFLOW.swap(_calcPhInner, txt); // [EN] „np. …” zostaje, reszta się wymienia
            else _calcPhInner.textContent = txt;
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

        /* ============================================================
           [EN] Pomiar i dopasowanie ekranika — wydzielony moduł js/calc-display-fit.js (MATM0_CALC_FIT)
           ============================================================ */
        var _calcResultTargetDisplay = ''; // [EN] latest formatted result — ustawia TYLKO showCalcScreen (test/result-screen-guard.js)
        var _calcFitApi = null;
        function _getCalcFit() {
            if (_calcFitApi) return _calcFitApi;
            if (!window.MATM0_CALC_FIT || typeof window.MATM0_CALC_FIT.create !== 'function') return null;
            _calcFitApi = window.MATM0_CALC_FIT.create({
                calcExpr: calcExpr,
                calcResult: calcResult,
                calcApprox: calcApprox,
                calcFormula: calcFormula,
                calcLiveHint: calcLiveHint,
                calcEmptySuggest: calcEmptySuggest,
                calcExplain: calcExplain,
                calcExplainTip: calcExplainTip,
                nfBridge: _NF_BRIDGE,
                reduceMotion: _reduceMotion,
                getCalcPh: function() { return _calcPh; },
                getTargetDisplay: function() { return _calcResultTargetDisplay; },
                clearWasLoading: function() { _wasCalcLoading = false; },
                applyResultMarkupFromFit: _applyResultMarkupFromFit,
                renderCalcResult: renderCalcResult,
                setResultMarkup: _setResultMarkup,
                calcResultSiblings: _calcResultSiblings,
                calcAssistWide: _calcAssistWide,
                calcSentence: _calcSentence,
                isCalcMobileLayout: _isCalcMobileLayout,
                usesCalcFlexSplit: _usesCalcFlexSplit,
                getCalcLayoutTune: getCalcLayoutTune,
                fitCalcLayout: fitCalcLayout,
                placeInlineHint: _placeInlineHint,
                updatePlaceholderMarquee: updatePlaceholderMarquee,
                loadFormulaLib: _loadFormulaLib,
                needsTightMarkup: _needsTightMarkup,
                htmlTightResult: _htmlTightResult,
                groupBigIntStr: groupBigIntStr,
            });
            return _calcFitApi;
        }
        function fitCalcDisplay() { var f = _getCalcFit(); if (f) f.fitCalcDisplay(); }
        function _invalidateCalcMaxWCache() { var f = _getCalcFit(); if (f) f.invalidateMaxWCache(); }
        function _markResultAnim(ms) { var f = _getCalcFit(); if (f) f.markResultAnim(ms); }
        function _resultAnimActive() { var f = _getCalcFit(); return f ? f.resultAnimActive() : false; }
        function _resetCalcResultFont() { var f = _getCalcFit(); if (f) f.resetCalcResultFont(); }
        function _syncResultWrapLayout(display) { var f = _getCalcFit(); if (f) f.syncResultWrapLayout(display); }
        function _calcResultFullText() { var f = _getCalcFit(); return f ? f.calcResultFullText() : (calcResult ? (calcResult.textContent || '') : ''); }
        function _calcResultWrapLinePx() { var f = _getCalcFit(); return f ? f.calcResultWrapLinePx() : 0; }
        function _calcWrappedDisplayMinH(display) { var f = _getCalcFit(); return f ? f.calcWrappedDisplayMinH(display) : 0; }
        function _calcPanelScrollNeeded(t, availDetail, budget, wrapMin) { var f = _getCalcFit(); return f ? f.calcPanelScrollNeeded(t, availDetail, budget, wrapMin) : false; }
        function _setCalcPanelScroll(on) { var f = _getCalcFit(); if (f) f.setCalcPanelScroll(on); }
        function _calcFitState() { var f = _getCalcFit(); return f ? f.state : null; }
        // [EN] Mobile layout — values in js/calc-layout-tune.js (CALC_LAYOUT_TUNE.mobile).
        var _calcBtnScale = 1;
        var _calcWasEmpty = true;
        function _isCalcMobileLayout() {
            return (window.calcViewportWidth ? window.calcViewportWidth() : window.innerWidth) < 640; // [EN] bez wymuszania układu (calc-layout-tune.js)
        }
        function _isCalcLandscapeLayout() {
            // [EN] z pamięci (calc-layout-tune.js): fitCalcLayout leci przy każdym zawinięciu wyniku, a odczyt innerWidth/Height wymusza układ
            var w = window.calcViewportWidth ? window.calcViewportWidth() : window.innerWidth;
            var h = window.calcViewportHeight ? window.calcViewportHeight() : window.innerHeight;
            return w >= 560 && h <= 460;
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
            document.body.classList.remove('calc-landscape-split');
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
            _invalidateCalcMaxWCache();
            var panel = document.getElementById('panel-calculator');
            if (!panel || !calcGrid) return;
            var card = /** @type {HTMLElement|null} */ (panel.querySelector('.card'));
            var display = /** @type {HTMLElement|null} */ (card && card.querySelector('.calc-display'));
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
            // [EN] audyt #85: telefon w poziomie (np. iPhone 844×390) — układ 2-kolumnowy obok siebie (ekranik | klawiatura),
            //      bez przewijania strony i ze wszystkimi klawiszami ≥ 44 px
            if (_isCalcLandscapeLayout()) {
                document.body.classList.remove('calc-panel-active', 'header-collapsed');
                document.body.classList.add('calc-split-active', 'calc-landscape-split');
                _setCalcPanelScroll(false);
                applyCalcLayoutTune(card);
                card.style.height = '';
                card.style.removeProperty('--calc-card-min-h');
                display.style.removeProperty('height');
                display.style.removeProperty('min-height');
                display.style.removeProperty('max-height');
                display.style.removeProperty('flex');
                calcGrid.style.removeProperty('flex');
                calcGrid.style.removeProperty('min-height');
                requestAnimationFrame(function() {
                    _syncKeypadFontScale(card, window.innerHeight);
                    if (_resultAnimActive()) {
                        var _fSt1 = _calcFitState();
                        setTimeout(function() { fitCalcDisplay(); }, Math.max(280, (_fSt1 ? _fSt1.animUntil : 0) - Date.now() + 40));
                    } else fitCalcDisplay();
                });
                return;
            }
            document.body.classList.remove('calc-landscape-split');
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
            var _wrapLinesNow = (_calcFitState() && _calcFitState().wrapLines) || 1;
            var budget = typeof window.resolveCalcDisplayBudget === 'function'
                ? window.resolveCalcDisplayBudget(availH, true, t, { // [EN] audyt #82: budżet „przy pisaniu” także dla pustego pola — pierwsza cyfra nie przesuwa klawiszy
                    resultExtraLines: Math.max(0, _wrapLinesNow - 1),
                    resultLinePx: _calcResultWrapLinePx(),
                })
                : { height: 120, maxPx: 160, wrapExtraPx: 0 };
            var wrapMin = _wrapLinesNow > 1 ? _calcWrappedDisplayMinH(display) : 0;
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
                    var _fSt2 = _calcFitState();
                    setTimeout(function() { fitCalcDisplay(); }, Math.max(280, (_fSt2 ? _fSt2.animUntil : 0) - Date.now() + 40));
                } else fitCalcDisplay();
            });
        }

        var _onlineFetchTimer = 0;

        function liveEval() {
            _calcRejectTooLong();
            _syncDoubt(); // [EN] przed pomiarem wyniku: znaczek zajmuje miejsce w jego wierszu
            if (_calcPrev && _calcPrev.field !== calcExpr.value) { _calcPrev = null; _hidePrevLine(); } // [EN] nowe działanie
            var empty = !calcExpr.value;
            _calcWasEmpty = empty;
            var dispEl = calcExpr && calcExpr.closest('.calc-display');
            if (dispEl) dispEl.classList.toggle('is-empty', empty);
            if (empty) {
                var _fStE = _calcFitState();
                if (_fStE) _fStE.wrapLines = 1;
                _resetCalcResultFont();
                if (calcExpr) calcExpr.style.removeProperty('font-size');
                if (_calcPh) _calcPh.style.removeProperty('font-size');
                var dispE = calcExpr && calcExpr.closest('.calc-display');
                if (dispE) _syncResultWrapLayout(dispE);
            }
            updatePlaceholderMarquee();
            // fitCalcLayout poza zmianą pusty/aktywny tylko przy resize/zakładce (unika skakania UI).
            var isReadback = STATE.calc.justEvaluated && calcExpr.value === STATE.calc._evalText;
            var readbackUnit = isReadback ? STATE.calc._evalUnit : null;
            // [EN] sam wynik w polu pokazuje to, co widać (ekran po „=” bez zmian); pełna wartość liczy się, gdy dojdzie dalsze działanie
            var res = (_calcCarry && _calcCarry.src === calcExpr.value.replace(/[\s+\-−×÷*/]+$/, '') ? evalCalcExpression : _evalCalcField)(calcExpr.value, readbackUnit ? { readbackUnit: readbackUnit } : null);
            if (isReadback && STATE.calc._evalDisplayText && res && !res.error) {
                res.text = STATE.calc._evalDisplayText;
            }
            // [EN] Przy komunikacie błędu („Liczba za duża”, „Nie dzielimy przez 0”) nie wciskaj mikro-wzoru po lewej
            updateCalcFormula(res && res.error && res.kind !== 'chem' ? null : calcExpr.value); // [EN] reakcja w trakcie pisania („-> CO2”) zostaje rysunkiem mimo komunikatu
            calcResult.classList.toggle('is-chem', !!(res && res.kind === 'chem')); // [EN] reakcja: czcionka z O ≠ 0 i znakami ⁺⁻ (styles.css)
            _fkRefreshVar();
            // Waluty: kursów brak/przeterminowane — pobierz; zapytania online (pogoda, dojazd, akcje): pobierz z debounce 650 ms.
            if (res.pendingFx) {
                clearTimeout(_onlineFetchTimer);
                if (window.MATM0_ONLINE && typeof window.MATM0_ONLINE.abortPending === 'function') window.MATM0_ONLINE.abortPending(null);
                ensureFxRates();
                showCalcScreen({ kind: 'pending', res: res, display: STATE.fx.error && !_fxReady() ? 'Kursy: brak połączenia' : 'Pobieram kursy…' });
                return;
            }
            if (res.pendingOnline && res.onlineQuery && window.MATM0_ONLINE) {
                clearTimeout(_onlineFetchTimer);
                var qPending = res.onlineQuery;
                if (typeof window.MATM0_ONLINE.abortPending === 'function') window.MATM0_ONLINE.abortPending(qPending.key);
                _onlineFetchTimer = setTimeout(function() {
                    window.MATM0_ONLINE.fetchQuery(qPending, function() {
                        requestAnimationFrame(function() { if (typeof liveEval === 'function') liveEval(); });
                    });
                }, 650);
                showCalcScreen({ kind: 'pending', res: res, display: 'Pobieram: ' + (res.onlineLabel || 'dane online') + '…' });
                return;
            }
            clearTimeout(_onlineFetchTimer);
            if (window.MATM0_ONLINE && typeof window.MATM0_ONLINE.abortPending === 'function') {
                window.MATM0_ONLINE.abortPending(res._staleOnline ? res._staleOnline.key : null);
            }
            // Stary wynik online z cache: pokazujemy od razu, a w tle cicho odświeżamy.
            if (res._staleOnline && window.MATM0_ONLINE) {
                window.MATM0_ONLINE.fetchQuery(res._staleOnline, function() {
                    requestAnimationFrame(function() { if (typeof liveEval === 'function') liveEval(); });
                });
            }
            // Mamy kursy, ale warto odświeżyć w tle, gdy stare (wynik z cache pokazujemy od razu).
            if (calcExpr.value && _fxReady() && !_fxFresh() && _inputHasCurrency(calcExpr.value)) ensureFxRates();
            var hasResult = res.value !== null || res.text != null;
            var incHint = res.chemHint || (!hasResult && window.MATM0_FKEYS ? window.MATM0_FKEYS.incompleteHint(calcExpr.value) : null);
            if (!incHint && !hasResult && window.MATM0_HINT && typeof window.MATM0_HINT.getIncompleteNlHint === 'function') {
                var hasLiveChips = !!(STATE.settings && STATE.settings.standardLiveHint && window.MATM0_HINT.getLiveHints(calcExpr.value).length);
                if (!hasLiveChips) incHint = window.MATM0_HINT.getIncompleteNlHint(calcExpr.value);
            }
            _calcIncompleteHint = incHint || null;
            _calcChemEnvChips = res.chemEnvPrompt ? [
                { label: 'kwaśne', replace: calcExpr.value.trim() + ' w środowisku kwaśnym', title: 'Dopisuje środowisko kwaśne (H⁺, H₂O)' },
                { label: 'zasadowe', replace: calcExpr.value.trim() + ' w środowisku zasadowym', title: 'Dopisuje środowisko zasadowe (OH⁻, H₂O)' },
                { label: 'obojętne', replace: calcExpr.value.trim() + ' w środowisku obojętnym', title: 'Dopisuje środowisko obojętne (H₂O)' },
            ] : null;
            showCalcScreen(_calcScreenState(res, calcExpr.value));
        }

        /* ── STAN EKRANIKA (2026-12-16): jedna reguła — ostatni dobry wynik zostaje, dopóki nie ma nowego dobrego wyniku
           albo pewnego błędu. _calcScreenState klasyfikuje wejście, showCalcScreen jako JEDYNE miejsce ustawia, co pokazuje
           wynik (tekst do narysowania, przygaszenie, ≈, Kopiuj, Kroki, podpowiedź); rysuje i animuje potem fitCalcResultSize
           (NumberFlow dla liczb, ResultFlow dla rysunku, przenikanie przy zmianie tekst ↔ rysunek). Strażnik: test/result-screen-guard.js.
             empty      — puste pole: „0”
             value      — wynik: pokazany, ruch od poprzedniego
             incomplete — puste □, urwany szablon albo nawias: stary wynik przygaszony CALC_HOLD_INCOMPLETE_MS, potem niewidoczny
                          (zostaje w DOM jako punkt startu ruchu do następnego wyniku)
             formula    — wzór z x bez wartości (x² − 5x): jak incomplete, ale krótko
             error      — „Nie rozumiem”, ÷0, „Jeszcze tego nie rozwiążę”: stary wynik przygaszony do przerwy w pisaniu, potem błąd;
                          po „=” od razu (_calcHoldSkip)
             pending    — kursy / online: napis ładowania ── */
        var CALC_HOLD_INCOMPLETE_MS = 2500, CALC_HOLD_MS = 700;
        var _X_FREE_RE = /(^|[^a-ząćęłńóśźż])x(?![a-ząćęłńóśźż])/i;
        var _UNSUPPORTED_TXT = 'Jeszcze tego nie rozwiążę'; // [EN] js/math-steps.js UNSUPPORTED — komunikat, nie wynik
        function _calcScreenState(res, v) {
            if (!v.trim()) return { kind: 'empty', res: res, display: '0' };
            var hasResult = res.value !== null || res.text != null;
            var isMsg = !!res.error || (res.kind === 'steps' && res.value == null && res.text === _UNSUPPORTED_TXT);
            if (hasResult && !isMsg) return { kind: 'value', res: res, display: formatCalcResult(res) };
            if (hasResult) return { kind: 'error', res: res, display: formatCalcResult(res) };
            var open = (v.match(/\(/g) || []).length - (v.match(/\)/g) || []).length;
            if (_calcIncompleteHint || v.indexOf('□') >= 0 || _fxIsTail || open > 0) return { kind: 'incomplete', res: res, display: '' };
            if (_fxLatex || _X_FREE_RE.test(v)) return { kind: 'formula', res: res, display: '' };
            return { kind: 'error', res: res, display: '—' };
        }
        // [EN] ostatni dobry wynik (tekst do pokazania) i czekanie: _holdField = pole, przy którym tyka zegar; _holdDone = czekanie minęło
        //      (do następnego wyniku nie wracamy do przygaszonego — bez mrugania „—” ↔ stary wynik przy dalszym pisaniu)
        var _lastGoodText = '', _holdField = null, _holdTimer = 0, _holdDone = false, _calcHoldSkip = null;
        function _calcHoldPhase(st) { // [EN] 'hold' = pokaż stary wynik przygaszony, 'done' = pokaż stan sam w sobie
            var v = calcExpr.value;
            if (st.kind === 'value' || st.kind === 'empty' || st.kind === 'pending') {
                clearTimeout(_holdTimer); _holdField = null; _holdDone = false; _calcHoldSkip = null;
                return 'done';
            }
            if (!_lastGoodText || _holdDone || _calcHoldSkip === v) { clearTimeout(_holdTimer); _holdDone = true; return 'done'; }
            if (_holdField !== v) { // [EN] każda zmiana pola od nowa liczy przerwę w pisaniu
                _holdField = v;
                clearTimeout(_holdTimer);
                _holdTimer = setTimeout(function () { _holdDone = true; liveEval(); }, st.kind === 'incomplete' ? CALC_HOLD_INCOMPLETE_MS : CALC_HOLD_MS);
            }
            return 'hold';
        }
        function showCalcScreen(st) {
            var res = st.res, dispEl = calcExpr && calcExpr.closest('.calc-display');
            var phase = _calcHoldPhase(st);
            var shown = st.kind === 'value' || st.kind === 'empty' || st.kind === 'pending' || (st.kind === 'error' && phase === 'done');
            var stale = phase === 'hold';
            var faded = !shown && !stale; // [EN] incomplete/formula po czekaniu: stary wynik niewidoczny, ale na miejscu (ruch do następnego)
            var display = shown ? st.display : (_lastGoodText || '—');
            var _fStS = _calcFitState();
            if (st.kind === 'value') { _lastGoodText = display; if (_fStS) _fStS.mathText = res.kind === 'steps' ? String(display).trim() : null; }
            else if (st.kind === 'empty') _lastGoodText = '';
            if (st.kind === 'pending') _calcIncompleteHint = null;
            var wasLoading = !!(calcResult && calcResult.classList.contains('is-loading'));
            if (calcResult) {
                calcResult.classList.toggle('is-loading', st.kind === 'pending');
                calcResult.classList.toggle('is-noparse', st.kind === 'error' && shown && display === '—');
            }
            if (wasLoading && st.kind !== 'pending') _wasCalcLoading = true;
            if (st.kind === 'pending') _wasCalcLoading = false;
            if (dispEl) { dispEl.classList.toggle('is-stale', stale); dispEl.classList.toggle('is-faded', faded); }
            _calcResultTargetDisplay = display;
            var hasValue = st.kind === 'value';
            var fxMeta = hasValue ? _fxMetaForResult(res, calcExpr.value) : null;
            _lastCopyFormats = st.kind === 'pending' ? null : buildCopyFormats(res, calcExpr.value);
            if (calcCopyBtn) calcCopyBtn.classList.toggle('is-unavailable', !hasValue && !(st.kind === 'error' && shown && display !== '—'));
            if (!stale) _setApproxMark(hasValue && (res.exact === false || !!fxMeta), res, fxMeta); // [EN] przygaszony: ≈ i pigułka zostają jak były
            // [EN] po „=” jak w kalkulatorze: w polu jest już wynik (1/e⁶), a „Kroki” dalej otwierają rozwiązanie policzonego zadania
            var keptSteps = _equalsStepsKept && _equalsStepsKept.field === calcExpr.value ? _equalsStepsKept.explain : null;
            if (!keptSteps) _equalsStepsKept = null;
            if (hasValue) _tagSteps(res, calcExpr.value);
            if (!stale) renderCalcExplain(keptSteps || (hasValue || (st.kind === 'error' && shown) ? res.explain : null));
            fitCalcDisplay();
            if (!(_fStS && _fStS.fitPending)) _wasCalcLoading = false;
            updateCalcEmptySuggest(res);
            updateCalcLiveHint();
        }

        // Rysunek wzoru jak na kartce (spec 5.9, etap 1): zapis → LaTeX z drzewa parsera (MATM0_TEX),
        // rysuje MathLive (sam renderer, 111 KB gzip) wczytany leniwie przy pierwszym wzorze; SW trzyma go potem offline.
        var _fxLib = null, _fxMlMod = null, _fxLatex = null, _fxRaw = '', _fxGhostClose = '', _fxIsTail = false, _fxObs = null, _calcTapText = false, _calcExitPos = -1;
        var _calcDrag = null, _calcLoupe = null, _calcLoupeHideTimer = 0, _calcSuppressClickUntil = 0;
        var _calcCaretTypingTimer = 0, _calcCaretLastSig = '';
        // [EN] v1.07.18: wyjście z potęgi/ułamka bez nawiasu (5n^3 |, 1/2 |) — cyfra wstawia mnożenie zamiast doklejać się do wykładnika/mianownika
        function _calcExitPrefix(text) {
            var hit = _calcExitPos >= 0 && calcExpr && calcExpr.selectionStart === _calcExitPos && calcExpr.selectionEnd === _calcExitPos;
            _calcExitPos = -1;
            if (!hit || !text) return '';
            return /^[0-9.,]/.test(text) ? '×' : '';
        }
        // Miejsce na rysunek: okienko wyniku stale wyższe o FX_ROOM (od v1.06.64 jedyna wersja ekranika — decyzja Mateusza),
        // klawisze oddają to miejsce. Zależy tylko od rozmiaru ekranu, więc nic nie skacze w trakcie pisania.
        var FX_ROOM = 56, _fxExtra = 0;
        // [EN] tylko telefon: tablet i komputer mają duże okienko z własnym zapasem; niski telefon (SE) — bez dopłaty,
        //      bo 6 rzędów „Wzory” zeszłoby poniżej 44 px, a przełączanie Wzory ↔ Liczby ma trzymać tę samą wysokość
        function _fxRoomMax() {
            var w = window.innerWidth || 400, h = window.innerHeight || 800;
            // [EN] etap klamry: stałe +20 px także na telefonach 640–699 px (więcej zabrałoby klawiszom cel dotykowy 44 px — test responsywności)
            if (w >= 640 || h < 640) return 0;
            return h >= 780 ? FX_ROOM : h >= 700 ? 40 : 20;
        }
        function _applyFormulaRoom() {
            var px = _fxRoomMax();
            if (px === _fxExtra) return;
            _fxExtra = px; // [EN] A1: dodatkowe miejsce trafia do obszaru zapisu (rząd 1 siatki), nie do wiersza wyniku
            var disp = calcFormula && calcFormula.closest('.calc-display');
            if (disp) disp.classList.toggle('fx-room', px >= 40); // [EN] pusty ekran: przykłady w dwóch rzędach
            requestAnimationFrame(fitCalcLayout);
        }
        function _loadFormulaLib() {
            if (!_fxLib) {
                var css = document.createElement('link');
                css.rel = 'stylesheet'; css.href = 'vendor/mathlive/mathlive-static.css';
                // [EN] duże nawiasy, √ i □ rysują czcionki KaTeX_Size*/AMS; bez wczytania z góry iOS nie rysuje ich, póki się nie pobiorą
                //      (nawiasy i √ znikały na chwilę po wstawieniu √ albo ułamka — nagranie 2026-12-09 17:01)
                css.onload = function () {
                    if (!document.fonts || !document.fonts.load) return;
                    ['KaTeX_Size1', 'KaTeX_Size2', 'KaTeX_Size3', 'KaTeX_Size4', 'KaTeX_AMS'].forEach(function (f) { document.fonts.load('1em ' + f).catch(function () {}); });
                };
                document.head.appendChild(css);
                _fxLib = import('./vendor/mathlive/mathlive-ssr.min.mjs').then(function (ml) {
                    // [EN] jedno wejście dla każdego rysunku (pole, Kroki, ściąga, skaner): ułamek w ułamku i w potędze nie maleje (MATM0_TEX.keepSize)
                    var conv = ml.convertLatexToMarkup, TEX = window.MATM0_TEX;
                    _fxMlMod = Object.assign({}, ml, { convertLatexToMarkup: function (tex, o) { return conv(TEX ? TEX.keepSize(tex) : tex, o); } });
                    return _fxMlMod;
                }).catch(function (e) { _fxLib = null; throw e; });
            }
            return _fxLib;
        }
        function _calcStripTexWrappers(tex) {
            if (!tex) return '';
            var out = String(tex), prev = '';
            for (var p = 0; p < 8 && out !== prev; p++) {
                prev = out;
                out = out.replace(/\\(?:htmlClass|htmlData|htmlStyle|class)\s*\{/g, '\u0001wrap:');
                var pos = out.indexOf('\u0001wrap:');
                if (pos < 0) break;
                var rebuilt = '', i = 0;
                while (i < out.length) {
                    var at = out.indexOf('\u0001wrap:', i);
                    if (at < 0) { rebuilt += out.slice(i); break; }
                    rebuilt += out.slice(i, at);
                    var j = at + 6, d = 1;
                    while (j < out.length && d > 0) {
                        if (out[j] === '\\' && j + 1 < out.length) { j += 2; continue; }
                        if (out[j] === '{') d++; else if (out[j] === '}') d--;
                        j++;
                    }
                    while (j < out.length && out[j] === ' ') j++;
                    if (out[j] === '{') {
                        var k = j + 1, d2 = 1;
                        while (k < out.length && d2 > 0) {
                            if (out[k] === '\\' && k + 1 < out.length) { k += 2; continue; }
                            if (out[k] === '{') d2++; else if (out[k] === '}') d2--;
                            k++;
                        }
                        rebuilt += out.slice(j + 1, k - 1);
                        i = k;
                    } else {
                        i = j;
                    }
                }
                out = rebuilt;
            }
            return out.replace(/\\mathrel\{([=<>≤≥≠→])\}/g, '$1').trim();
        }
        function _calcCleanLatex(raw) {
            var s = String(raw || '').trim();
            if (!s) return '';
            var tex = window.MATM0_TEX ? window.MATM0_TEX.exprToLatex(s) : null;
            if (!tex && _ftState && _ftExpr === s && window.MATM0_FTREE && !window.MATM0_FTREE.isTreeEmpty(_ftState.tree)) {
                tex = window.MATM0_FTREE.toLatex(_ftState.tree, null, { caret: false });
            }
            return tex ? _calcStripTexWrappers(tex) : '';
        }
        function _calcMathMl(raw, mod) {
            var m = mod || _fxMlMod;
            if (!m || typeof m.convertLatexToMathMl !== 'function') return '';
            var clean = _calcCleanLatex(raw);
            if (!clean) return '';
            try {
                var inner = m.convertLatexToMathMl(clean);
                if (!inner || !inner.trim()) return '';
                return '<math xmlns="http://www.w3.org/1998/Math/MathML" display="block">' + inner + '</math>';
            } catch (_) { return ''; }
        }
        function _calcSyncFormulaA11y(raw, mod) {
            var sr = document.getElementById('calcFormulaSr');
            if (!sr) return;
            var mml = raw ? _calcMathMl(raw, mod) : '';
            if (mml) { if (sr.innerHTML !== mml) sr.innerHTML = mml; }
            else if (sr.firstChild) sr.replaceChildren();
        }
        // Skaner (js/scanner.js, karta „złapane”): ten sam rysunek wzoru co przy wyniku; null = brak rysunku (zostaje tekst).
        window.matm0FormulaMarkup = function (expr) {
            var latex = window.MATM0_TEX ? window.MATM0_TEX.exprToLatex(expr) : null;
            if (!latex) return Promise.resolve(null);
            return _loadFormulaLib().then(function (ml) { return ml.convertLatexToMarkup(latex); }).catch(function () { return null; });
        };
        // A1 „Kartka”: rysunek zastępuje pole, gdy kursor stoi na końcu albo w okienku □ (albo pole nie ma fokusu);
        // kursor w środku wzoru → widać tekst (wydanie 2: kursor w dowolnym miejscu rysunku).
        function _calcDrawnMode() {
            if (!calcFormula || calcFormula.hidden || !calcExpr) return false;
            if (document.body.classList.contains('calc-sentence')) return false; // [EN] tryb „Zdanie” bez rysunku (CSS go chowa)
            if (document.activeElement !== calcExpr) return true;
            var v = calcExpr.value, s = calcExpr.selectionStart, e = calcExpr.selectionEnd;
            var FK = window.MATM0_FKEYS;
            if (_ftActiveEmptySlotId()) return true;
            if (FK && FK.activeSlotIndex(v, s, e) >= 0) return true;
            if (_calcTapText && STATE.settings && STATE.settings.calcTextWhileEditing) return false;
            if (s === v.length && e === v.length) return true;
            if (s !== e) {
                if (_fxIsTree && _ftVarSel) return true;
                var mSel = _calcModelFor(v);
                if (mSel && mSel.stops.some(function(st) { return st.slot && st.pos === s && st.end === e; })) return true;
                return false; // [EN] zaznaczenie kilku znaków — tekst
            }
            // [EN] wydanie 2: kursor w rysunku, gdy wiadomo, gdzie go narysować (zakresy data-at); ustawienie → tylko przed domknięciami
            var cover = _calcFormulaCover();
            if (!cover) return _calcCaretAtEnd(v, s, e);
            if (STATE.settings && STATE.settings.calcTextWhileEditing) return _calcCaretAtEnd(v, s, e);
            // [EN] kursor w środku klocka (np. w „lim”) — tekst tylko poza trybem drzewa MATM0_FTREE (w drzewie każdy slot jest edytowalny w rysunku)
            if (!_fxIsTree && _calcUnits().some(function (u) { return u.a < s && s < u.b; })) return false;
            return (s >= cover[0] && s <= cover[1]) || _calcCaretAtEnd(v, s, e);
        }
        // [EN] Jeden model drzewa kontenerów (js/formula-model.js), cache 1-elementowy na czas klatki/gestu
        var _calcModelCache = { raw: null, model: null };
        function _calcModelFor(raw) {
            var FM = window.MATM0_FMODEL;
            if (!FM || !raw) return null;
            if (_calcModelCache.raw === raw) return _calcModelCache.model;
            var m = FM.build(raw);
            _calcModelCache = { raw: raw, model: m };
            return m;
        }
        // [EN] klocki rysunku (nagłówek „lim n→∞ ”, „całka ”, „pochodna ”): kursor tylko przed albo za, ⌫ za klockiem kasuje cały klocek
        function _calcUnits() {
            var out = [], seen = Object.create(null);
            var els = calcFormula ? calcFormula.querySelectorAll('[data-unit]') : [];
            for (var i = 0; i < els.length; i++) {
                var r = els[i].getAttribute('data-at').split('-'), k = r[0] + '-' + r[1];
                if (!seen[k]) { seen[k] = true; out.push({ a: +r[0], b: +r[1] }); }
            }
            var m = calcExpr ? _calcModelFor(calcExpr.value) : null;
            if (m && m.units) {
                for (var j = 0; j < m.units.length; j++) {
                    var u = m.units[j], uk = u[0] + '-' + u[1];
                    if (!seen[uk]) { seen[uk] = true; out.push({ a: u[0], b: u[1] }); }
                }
            }
            return out;
        }
        // [EN] ⌫ z kursorem tuż za klockiem → bez klocka (treść pod granicą zostaje); null = zwykłe kasowanie
        function _calcUnitBksp(v, s, e) {
            if (s !== e || !_calcDrawnEdit()) return null;
            var u = _calcUnits().filter(function (x) { return x.b === s; })[0];
            if (!u) return null;
            return { value: v.slice(0, u.a) + v.slice(u.b), selStart: u.a, selEnd: u.a };
        }
        // [EN] v1.07.18: strzałka w rysunku idzie po tej samej tabeli przystanków co stuknięcie i lupka
        //      (w tym wyjście z potęgi/ułamka bez nawiasów oraz kontenerów √, ⁿ√, ułamków)
        function _calcDrawnStep(v, pos, dir) {
            var snap = _calcSnapshotRects(), stops = snap && snap.stops;
            if (!stops || !stops.length) return { pos: Math.max(0, Math.min(v.length, pos + dir)), exit: false };
            var curExit = _calcExitPos === pos, idx = -1;
            for (var i = 0; i < stops.length; i++) {
                if (stops[i].s === pos && !!stops[i].exit === curExit) { idx = i; break; }
            }
            if (idx < 0) {
                for (var j = 0; j < stops.length; j++) {
                    if (dir > 0 && stops[j].s > pos) return { pos: stops[j].s, exit: !!stops[j].exit };
                    if (dir < 0 && stops[j].s < pos) idx = j;
                }
                if (dir < 0 && idx >= 0) return { pos: stops[idx].s, exit: !!stops[idx].exit };
                return { pos: dir > 0 ? v.length : 0, exit: false };
            }
            var ni = idx + dir;
            if (ni < 0) return { pos: 0, exit: false };
            if (ni >= stops.length) return { pos: v.length, exit: false };
            return { pos: stops[ni].s, exit: !!stops[ni].exit };
        }
        var _STACKED_SCOPES = { numer: 1, denom: 1, num: 1, den: 1, from: 1, to: 1, lo: 1, hi: 1, row: 1, lhs: 1, rhs: 1, order: 1, deg: 1, n: 1, k: 1 };
        // [EN] ↑/↓ z klawiatury i z pada Wzory (pad = { keepFocus }): linijka licznika/mianownika → piętro wzoru → linijka działania.
        //      true = obsłużone; na krawędzi ułamka, granic i klamry też, żeby historia nie nadpisała wzoru
        function _calcVertical(down, pad) {
            if (_calcLineStep(down, true, pad)) return true;
            var FT = window.MATM0_FTREE, FM = window.MATM0_FMODEL, from = _calcCaretRect(), ft = _ftActive(true);
            if (ft && FT && !FT.isTreeEmpty(ft.tree)) {
                var next = down ? FT.moveDown(ft) : FT.moveUp(ft);
                if (next !== ft) {
                    _ftCommit(next, { keepFocus: !pad || pad.keepFocus });
                    _calcEnterCell(from, down, pad);
                    return true;
                }
                if ((FT.findPath(ft.tree, ft.cursor.slotId) || []).some(function (p, i) { return i > 0 && _STACKED_SCOPES[p.slot.name]; })) return true;
                return _calcLineStep(down, false, pad);
            }
            var sel = _kbReadSel(), model = _calcDrawnEdit() ? _calcModelFor(calcExpr.value) : null;
            if (!model || !FM) return false;
            var exit = _calcExitPos === sel.start && sel.start === sel.end;
            var mv = typeof FM.stepVertical === 'function' ? FM.stepVertical(model, sel.start, sel.end, exit, down ? 1 : -1) : null;
            if (mv) {
                _calcGoToStop({ s: mv.selStart, e: mv.selEnd, exit: mv.exit }, pad);
                _calcEnterCell(from, down, pad);
                return true;
            }
            var sc = FM.activeScope(model, sel.start, sel.end, exit);
            if (!sc && sel.start !== sel.end && model.stops) {
                var sl = model.stops.find(function (st) { return st.slot && st.pos === sel.start && st.end === sel.end; });
                sc = sl ? model.scopes[sl.scopeId] : null;
            }
            for (; sc && sc.kind !== 'root'; sc = sc.parentId >= 0 ? model.scopes[sc.parentId] : null) if (_STACKED_SCOPES[sc.kind]) return true;
            return _calcLineStep(down, false, pad);
        }
        function _calcCaretRect() {
            var at = calcFormula.querySelector('.calc-caret:not([hidden]), .calc-slot--active');
            return at && at.getBoundingClientRect();
        }
        // [EN] Do sąsiedniej linijki w tym samym miejscu; z brzegowej linijki false. cell: linijki licznika/mianownika
        function _calcLineStep(down, cell, pad) {
            var snap = _calcSnapshotRects(), brk = snap ? snap.whole.brk : [], r = brk.length ? _calcCaretRect() : null;
            if (!r) return false;
            var x = (r.left + r.right) / 2, pick;
            if (cell) {
                var b = brk.find(function (k) { return _fxInCell(k, r) && _fxBelow(k, r) !== down; });
                pick = b && !_fxInnerStep(b, r, down) && _fxCellStop(b, down, x, snap);
            } else {
                var ys = brk.filter(function (k) { return !k.cell && _fxBelow(k, r) !== down; }).map(function (k) { return k.y; });
                if (!ys.length) return false;
                ys.sort(function (a, c) { return down ? a - c : c - a; });
                pick = _calcPickStop(x, ys.length > 1 ? ys[1] + (down ? -2 : 2) : down ? snap.whole.bottom : snap.whole.top, snap); // [EN] dalszy brzeg sąsiedniej linijki
            }
            if (!pick) return false;
            _calcGoToStop(pick, pad);
            return true;
        }
        // [EN] Po przejściu licznik ↔ mianownik: w złamanym piętrze staje w linijce przy kresce, w tym samym miejscu, a nie na końcu piętra
        function _calcEnterCell(from, down, pad) {
            var snap = from && _calcSnapshotRects(), spot = snap && snap.whole.brk.length ? _calcCaretSpot(_kbReadSel().start, snap) : null;
            if (!spot) return;
            var q = { left: spot.x, right: spot.x, top: spot.top, bottom: spot.bottom };
            var b = snap.whole.brk.find(function (k) { return _fxInCell(k, q) && !_fxInCell(k, from); });
            var pick = b && _fxCellStop(b, !down, (from.left + from.right) / 2, snap);
            if (pick) _calcGoToStop(pick, pad);
        }
        // [EN] kursor na przystanek rysunku (stuknięcie, ↑/↓); pad = strzałka z ekranu: bez wysuwania klawiatury systemu
        function _calcGoToStop(pick, pad) {
            _calcExitPos = pick.exit && !_calcTapText ? pick.s : -1;
            if (pick.slotId != null && _ftState && _ftExact && window.MATM0_FTREE) {
                _ftState = window.MATM0_FTREE.setCursor(_ftState, { slotId: pick.slotId, index: pick.index });
                _ftVarSel = false;
            }
            if (pad) _fkApplySel(pick.s, pick.e, pad.keepFocus);
            else {
                calcExpr.focus();
                try { calcExpr.setSelectionRange(pick.s, pick.e); } catch (err) {}
                _kbSyncSel();
            }
            if (!_fkRefreshFormulaSlot() || !_fxLatex) _syncCalcDrawn();
        }
        // [EN] stuknięcia trafiają w rysunek (pole przepuszcza je dalej), gdy rysunek ma mapowanie
        function _calcDrawnTap() {
            var disp = calcFormula && calcFormula.closest('.calc-display');
            return !!(disp && disp.classList.contains('drawn-tap'));
        }
        // [EN] edycja w samym rysunku (strzałki, ⌫ za klockiem): tylko przy włączonej opcji kursora w rysunku
        function _calcDrawnEdit() {
            return _calcDrawnTap() && !(STATE.settings && STATE.settings.calcTextWhileEditing);
        }
        // [EN] gdzie w rysunku stoi pozycja pos (fallback DOM bez modelu; pomija owijki data-scope)
        function _calcSpotIn(items, pos, useExit) {
            if (useExit) {
                var eBest = null;
                for (var ei = 0; ei < items.length; ei++) {
                    var ex = items[ei];
                    if (ex.scope) continue;
                    if (ex.exit && ex.b === pos && (!eBest || (ex.b - ex.a) > (eBest.b - eBest.a))) eBest = ex;
                }
                if (eBest) { var eq = eBest.q.tail || eBest.q; return { x: eq.right + 4, top: eq.top, bottom: eq.bottom }; }
            }
            var best = null, bestRank = null;
            for (var i = 0; i < items.length; i++) {
                var it = items[i];
                if (it.exit || it.scope) continue;
                var size = it.b - it.a, rk, sd, off = 0;
                if (it.leaf && it.a < pos && pos < it.b) { rk = [0, 0]; sd = it.unit ? (pos - it.a < it.b - pos ? 0 : 1) : (pos - it.a) / size; }
                else if (it.b === pos) { rk = [1, -size]; sd = 1; if (!it.leaf && !it.unit) off = 3; }
                else if (it.a === pos) { rk = [2, -size]; sd = 0; if (!it.leaf && !it.unit && it.a === 0) off = -3; }
                else { rk = [3, Math.min(Math.abs(pos - it.a), Math.abs(pos - it.b))]; sd = Math.abs(pos - it.a) <= Math.abs(pos - it.b) ? 0 : 1; }
                if (!bestRank || rk[0] < bestRank[0] || (rk[0] === bestRank[0] && rk[1] < bestRank[1])) { best = { q: it.q, side: sd, off: off }; bestRank = rk; }
            }
            if (!best) return null;
            if (best.q.head) best.q = best.side ? best.q.tail : best.q.head;
            return { x: best.q.left + (best.q.right - best.q.left) * best.side + best.off, top: best.q.top, bottom: best.q.bottom };
        }
        // [EN] Projekcja jednego przystanku z formula-model na prostokąt w DOM MathLive
        function _calcSpotForModelStop(mst, items) {
            if (mst.anchorAt) {
                var a = mst.anchorAt[0], b = mst.anchorAt[1], hit = null;
                for (var i = 0; i < items.length; i++) {
                    var it = items[i];
                    if (it.a !== a || it.b !== b) continue;
                    // [EN] Preferuj prawdziwy klocek/liść nad owijką data-scope (poza log_b, gdzie base siedzi na liściu)
                    if (it.scope && !it.leaf) continue;
                    if (mst.anchorAtom) {
                        if (!hit || (!it.leaf && hit.leaf) || (it.exit === !!mst.exit && hit.exit !== !!mst.exit)) hit = it;
                    } else {
                        if (!hit || (it.leaf && !hit.leaf)) hit = it;
                    }
                }
                if (hit) {
                    if (hit.leaf && mst.pos > a && mst.pos < b && b > a) {
                        var frac = (mst.pos - a) / (b - a);
                        return { x: hit.q.left + (hit.q.right - hit.q.left) * frac, top: hit.q.top, bottom: hit.q.bottom };
                    }
                    if (mst.anchorSide === 0) {
                        var offL = mst.anchorAtom ? (mst.pos === 0 ? -3 : -2) : 0;
                        var hq = hit.q.head || hit.q;
                        return { x: hq.left + offL, top: hq.top, bottom: hq.bottom };
                    }
                    if (mst.anchorSide === 1) {
                        var offR = mst.exit ? 4 : (mst.anchorAtom && !hit.unit ? 3 : 0);
                        var tq = hit.q.tail || hit.q;
                        return { x: tq.right + offR, top: tq.top, bottom: tq.bottom };
                    }
                }
            }
            return _calcSpotIn(items, mst.pos, !!mst.exit);
        }
        // [EN] Strefy pionowe i rozdzielenie x przystanków (wspólne dla modelu drzewa i fallbacku DOM)
        function _calcFinishStops(stops, whole, scale) {
            var sc = Math.max(0.5, scale || 1);
            for (var hi = 0; hi < stops.length; hi++) stops[hi].hx = stops[hi].x;
            var minGap = 5 * sc;
            for (var hi2 = 1; hi2 < stops.length; hi2++) {
                var p0 = stops[hi2 - 1], p1 = stops[hi2];
                if (!p0.slot && !p1.slot && Math.abs(p1.hx - p0.hx) < minGap &&
                    Math.abs((p0.top + p0.bottom) / 2 - (p1.top + p1.bottom) / 2) < 10 * sc) {
                    var hMid = (p0.hx + p1.hx) / 2;
                    if (p0.hx <= p1.hx) { p0.hx = hMid - minGap / 2; p1.hx = hMid + minGap / 2; }
                    else { p0.hx = hMid + minGap / 2; p1.hx = hMid - minGap / 2; }
                }
            }
            for (var k = 0; k < stops.length; k++) {
                var a1 = stops[k], ht = whole.top, hb = whole.bottom;
                var cy1 = (a1.top + a1.bottom) / 2, h1 = Math.max(1, a1.bottom - a1.top);
                for (var m = 0; m < stops.length; m++) {
                    if (k === m) continue;
                    var b1 = stops[m];
                    var cy2 = (b1.top + b1.bottom) / 2, h2 = Math.max(1, b1.bottom - b1.top);
                    if (Math.abs(cy1 - cy2) <= Math.max(h1, h2) * 0.75) continue;
                    var nearX = a1.slot || b1.slot ? Math.abs(a1.x - b1.x) <= 22 * sc : Math.abs(a1.x - b1.x) <= 14 * sc;
                    if (!nearX) continue;
                    var mid = (cy1 + cy2) / 2;
                    if (cy2 < cy1) { if (mid > ht) ht = mid; }
                    else { if (mid < hb) hb = mid; }
                }
                a1.ht = ht; a1.hb = hb;
            }
            return stops;
        }
        // [EN] v1.09: jedna tabela przystanków — z drzewa MATM0_FMODEL (wszystkie legalne poziomy, zero pułapek)
        //      albo fallback DOM dla urwanego ogona w trakcie pisania (tailToLatex)
        function _calcBuildStops(items, leaves, whole, model, scale) {
            var sc = Math.max(0.5, scale || 1);
            if (model && model.stops && model.stops.length) {
                var mStops = [];
                for (var mi = 0; mi < model.stops.length; mi++) {
                    var mst = model.stops[mi];
                    if (mst.slot) {
                        var slItem = null;
                        for (var si0 = 0; si0 < items.length; si0++) {
                            if (items[si0].slot && items[si0].a === mst.pos && items[si0].b === mst.end) { slItem = items[si0]; break; }
                        }
                        if (slItem) {
                            mStops.push({ s: mst.pos, e: mst.end, exit: false, slot: true, scopeId: mst.scopeId, x: (slItem.q.left + slItem.q.right) / 2, top: slItem.q.top, bottom: slItem.q.bottom, q: slItem.q });
                        }
                        continue;
                    }
                    var sp0 = _calcSpotForModelStop(mst, items);
                    if (!sp0) continue;
                    var prev0 = mStops.length ? mStops[mStops.length - 1] : null;
                    // [EN] wyjście z zagnieżdżonego klocka tuż za poprzednim przystankiem (np. 5|) dostaje +3 px odstępu, żeby oba były rozróżnialne palcem i okiem
                    if (prev0 && !prev0.slot && mst.anchorAtom && mst.anchorSide === 1 && Math.abs(sp0.x - prev0.x) < 2.5 && Math.abs(sp0.bottom - prev0.bottom) < 8 * sc) {
                        sp0.x = prev0.x + 3;
                    }
                    mStops.push({ s: mst.pos, e: mst.end, exit: !!mst.exit, slot: false, scopeId: mst.scopeId, x: sp0.x, top: sp0.top, bottom: sp0.bottom });
                }
                if (mStops.length) return _calcFinishStops(mStops, whole, sc);
            }
            var posSet = Object.create(null), units = [], slots = [], exits = Object.create(null);
            for (var i = 0; i < items.length; i++) {
                var it = items[i];
                if (it.scope && !it.leaf) continue;
                if (it.unit) units.push(it);
                if (it.slot) { slots.push(it); continue; }
                if (it.exit) { exits[it.b] = true; continue; }
                if (it.leaf) {
                    if (it.unit) { posSet[it.a] = true; posSet[it.b] = true; }
                    else { for (var p = it.a; p <= it.b; p++) posSet[p] = true; }
                } else {
                    var sameLeaf = false;
                    for (var li = 0; li < leaves.length; li++) {
                        var lq = leaves[li].q;
                        if (Math.abs(it.q.left - lq.left) < 2 && Math.abs(it.q.right - lq.right) < 2 &&
                            Math.abs(it.q.top - lq.top) < 2 && Math.abs(it.q.bottom - lq.bottom) < 2) { sameLeaf = true; break; }
                    }
                    if (!sameLeaf) { posSet[it.a] = true; posSet[it.b] = true; }
                }
            }
            var posList = Object.keys(posSet).map(Number).filter(function (p) {
                for (var ui = 0; ui < units.length; ui++) if (units[ui].a < p && p < units[ui].b) return false;
                for (var si = 0; si < slots.length; si++) if (slots[si].a <= p && p <= slots[si].b) return false;
                return true;
            }).sort(function (a, b) { return a - b; });
            var stops = [];
            for (var si2 = 0; si2 < slots.length; si2++) {
                var sl = slots[si2];
                stops.push({ s: sl.a, e: sl.b, exit: false, slot: true, x: (sl.q.left + sl.q.right) / 2, top: sl.q.top, bottom: sl.q.bottom, q: sl.q });
            }
            for (var pi = 0; pi < posList.length; pi++) {
                var pos = posList[pi], sp = _calcSpotIn(items, pos, false);
                if (sp) {
                    var prev = stops.length ? stops[stops.length - 1] : null;
                    var dup = prev && !prev.slot && Math.abs(prev.x - sp.x) < 1.5 && Math.abs(prev.top - sp.top) < 1.5 && Math.abs(prev.bottom - sp.bottom) < 1.5;
                    if (!dup) {
                        if (prev && prev.exit && Math.abs(sp.x - prev.x) < 3 && Math.abs(sp.bottom - prev.bottom) < 8) sp.x = prev.x + 4;
                        stops.push({ s: pos, e: pos, exit: false, slot: false, x: sp.x, top: sp.top, bottom: sp.bottom });
                    }
                }
                if (exits[pos]) {
                    var ex = _calcSpotIn(items, pos, true);
                    if (ex) stops.push({ s: pos, e: pos, exit: true, slot: false, x: ex.x, top: ex.top, bottom: ex.bottom });
                }
            }
            stops.sort(function (a, b) { return a.s !== b.s ? a.s - b.s : (a.exit ? 1 : 0) - (b.exit ? 1 : 0); });
            return _calcFinishStops(stops, whole, sc);
        }
        // [EN] Tabela przystanków (kursor, stuknięcie, lupka 1,45×) zbudowana wprost z drzewa MATM0_FTREE i [data-id] w DOM
        function _calcTreeSnapshotRects() {
            var FT = window.MATM0_FTREE;
            var ink = calcFormula && calcFormula.firstElementChild;
            if (!FT || !ink || !_ftState || !_ftExact) return null;
            var idEls = ink.querySelectorAll('[data-id]');
            if (!idEls.length) return null;
            var fr = calcFormula.getBoundingClientRect(), ir = ink.getBoundingClientRect(), whole = _calcInkRect(ink);
            whole.brk = _fxBreaks(ink);
            var fxScale = ink._fxScale || parseFloat(ink.style.getPropertyValue('--fx-scale')) || 1;
            var idRects = Object.create(null);
            for (var i = 0; i < idEls.length; i++) {
                var idVal = idEls[i].getAttribute('data-id');
                if (idVal && !idRects[idVal]) idRects[idVal] = _calcInkRect(idEls[i]);
            }
            var exprMap = FT.toExprMap(_ftState.tree);
            var stops = [];
            var isBlk = function(it) { return !!it && it.kind !== 'ch' && it.kind !== 'sym'; };
            function walkSlot(sl) {
                var sp = exprMap.slots[sl.id];
                if (!sp) return;
                var radMinTop = null;
                if (sl.name === 'rad') {
                    var radEl = ink.querySelector('[data-slot="' + sl.id + '"]');
                    var vlist = radEl && radEl.closest('.ML__vlist');
                    var sqLine = vlist && vlist.querySelector('.ML__sqrt-line');
                    if (sqLine) {
                        var lr = sqLine.getBoundingClientRect();
                        if (lr.height > 0) radMinTop = lr.bottom + 1;
                    }
                }
                if (!sl.items.length) {
                    if (sl.id === _ftState.tree.root.id) return;
                    var sq = idRects[sl.id];
                    if (sq) {
                        stops.push({ s: sp.start, e: sp.end, exit: false, slot: true, slotId: sl.id, index: 0, x: (sq.left + sq.right) / 2, top: sq.top, bottom: sq.bottom, q: sq });
                    }
                    return;
                }
                // [EN] Prostokąty pozycji dla każdego itemu (z podziałem zgrupowanego ciągu cyfr na równe kawałki)
                var rects = new Array(sl.items.length);
                for (var k = 0; k < sl.items.length; k++) {
                    var it = sl.items[k];
                    if (idRects[it.id]) {
                        if (!isBlk(it) && it.kind === 'ch' && /^[0-9]$/.test(it.value)) {
                            var runEnd = k + 1;
                            while (runEnd < sl.items.length) {
                                var nx = sl.items[runEnd];
                                if (isBlk(nx) || nx.kind !== 'ch' || !/^[0-9]$/.test(nx.value) || idRects[nx.id]) break;
                                runEnd++;
                            }
                            var runQ = idRects[it.id], cnt = runEnd - k, rw = runQ.right - runQ.left;
                            for (var rk = 0; rk < cnt; rk++) {
                                rects[k + rk] = { left: runQ.left + (rw * rk) / cnt, right: runQ.left + (rw * (rk + 1)) / cnt, top: runQ.top, bottom: runQ.bottom };
                            }
                            k = runEnd - 1;
                        } else {
                            rects[k] = idRects[it.id];
                        }
                    }
                }
                for (var idx = 0; idx <= sl.items.length; idx++) {
                    var L = idx > 0 ? rects[idx - 1] : null;
                    var R = idx < sl.items.length ? rects[idx] : null;
                    if (L && L.tail) L = L.tail; // [EN] klocek na dwóch linijkach: za nim kursor stoi w ostatniej, przed nim w pierwszej
                    if (R && R.head) R = R.head;
                    var prevBlk = idx > 0 && isBlk(sl.items[idx - 1]);
                    var nextBlk = idx < sl.items.length && isBlk(sl.items[idx]);
                    var x = null, top = whole.top, bottom = whole.bottom;
                    if (idx === 0 && R) {
                        x = R.left - (sl.id === _ftState.tree.root.id && nextBlk ? 2 : 0);
                        top = R.top; bottom = R.bottom;
                        if (nextBlk && sl.items[idx].kind === 'lim' && sl.items[idx].slots[0] && sl.items[idx].slots[0].items[0]) {
                            var limSubQ = idRects[sl.items[idx].slots[0].items[0].id];
                            if (limSubQ && limSubQ.top > R.top + 4) bottom = limSubQ.top;
                        }
                    } else if (idx === sl.items.length && L) {
                        x = L.right + (prevBlk ? 2 : 0);
                        top = L.top; bottom = L.bottom;
                    } else if (L && R && _fxSplit(whole.brk, L, R)) {
                        x = L.right + (prevBlk ? 2 : 0); // [EN] złamanie linijki: kursor przed znakiem działania stoi na końcu pierwszej
                        top = L.top; bottom = L.bottom;
                    } else if (L && R) {
                        x = R.left > L.right ? (L.right + R.left) / 2 : L.right;
                        top = prevBlk ? R.top : Math.min(L.top, R.top);
                        bottom = prevBlk ? R.bottom : Math.max(L.bottom, R.bottom);
                    } else if (L) {
                        x = L.right; top = L.top; bottom = L.bottom;
                    } else if (R) {
                        x = R.left; top = R.top; bottom = R.bottom;
                    }
                    if (x !== null) {
                        if (radMinTop !== null && top < radMinTop) top = Math.min(radMinTop, bottom - 8);
                        var pos = sp.offsets[idx] != null ? sp.offsets[idx] : sp.end;
                        stops.push({ s: pos, e: pos, exit: false, slot: false, slotId: sl.id, index: idx, x: x, top: top, bottom: bottom });
                    }
                    if (idx < sl.items.length && isBlk(sl.items[idx])) {
                        var blk = sl.items[idx];
                        for (var si = 0; si < blk.slots.length; si++) walkSlot(blk.slots[si]);
                    }
                }
            }
            walkSlot(_ftState.tree.root);
            if (!stops.length) return null;
            _calcFinishStops(stops, whole, fxScale);
            return {
                isTree: true, fr: fr, inkLeft: ir.left, inkTop: ir.top, whole: whole, items: [], leaves: [], stops: stops, model: null,
                cover: [0, exprMap.expr.length], hasEndExit: false, scroll0: calcFormula.scrollLeft,
                fxScale: fxScale, fontSize: getComputedStyle(ink).fontSize
            };
        }
        // [EN] jednorazowy zrzut geometrii rysunku na czas gestu przeciągania (zero powtórnych reflow podczas ruchu palca)
        function _calcSnapshotRects() {
            if (_fxIsTree && _ftState && _ftExact) {
                var ts = _calcTreeSnapshotRects();
                if (ts) return ts;
            }
            var ink = calcFormula && calcFormula.firstElementChild;
            if (!ink) return null;
            var els = calcFormula.querySelectorAll('[data-at]');
            if (!els.length) return null;
            var fr = calcFormula.getBoundingClientRect(), ir = ink.getBoundingClientRect(), whole = _calcInkRect(ink);
            whole.brk = _fxBreaks(ink);
            var items = [], leaves = [], aMin = Infinity, bMax = -Infinity;
            for (var i = 0; i < els.length; i++) {
                var el = els[i], r = el.getAttribute('data-at').split('-'), a = +r[0], b = +r[1];
                var scope = el.getAttribute('data-scope') || '';
                var leaf = !el.querySelector('[data-at]'), q = _calcInkRect(el);
                var item = { a: a, b: b, leaf: leaf, scope: scope, unit: el.hasAttribute('data-unit'), exit: el.hasAttribute('data-exit'), slot: leaf && !!el.querySelector('.calc-slot'), q: q };
                items.push(item);
                if (leaf) leaves.push(item);
                if (a < aMin) aMin = a;
                if (b > bMax) bMax = b;
            }
            var fxScale = ink._fxScale || parseFloat(ink.style.getPropertyValue('--fx-scale')) || 1;
            var model = calcExpr ? _calcModelFor(calcExpr.value) : null;
            var stops = _calcBuildStops(items, leaves, whole, model, fxScale);
            var vLen = calcExpr ? calcExpr.value.length : bMax;
            var hasEndExit = stops.some(function (st) { return st.exit && st.s === vLen; });
            return {
                fr: fr, inkLeft: ir.left, inkTop: ir.top, whole: whole, items: items, leaves: leaves, stops: stops, model: model,
                cover: [aMin, bMax], hasEndExit: hasEndExit, scroll0: calcFormula.scrollLeft,
                fxScale: fxScale,
                fontSize: getComputedStyle(ink).fontSize
            };
        }
        // [EN] punkt stuknięcia/palca → najbliższy przystanek { s, e, exit, slot, q } z jednolitej tabeli przystanków
        function _calcPickStop(x, y, snap) {
            snap = snap || _calcSnapshotRects();
            if (!snap || !snap.stops.length) return null;
            var v = calcExpr.value, ds = calcFormula.scrollLeft - snap.scroll0, sx = x + ds;
            // [EN] kilka linijek: palec wybiera linijkę, a przystanki szukane są tylko w niej (na prawo od pierwszej = jej koniec, nie koniec działania)
            var brk = snap.whole.brk, pt = { x: Math.max(snap.whole.left, Math.min(snap.whole.right, sx)), top: y, bottom: y };
            var last = !brk.some(function (b) { return _fxIn(b, pt) && !_fxBelow(b, pt); }), first = !brk.some(function (b) { return _fxIn(b, pt) && _fxBelow(b, pt); });
            if (sx > snap.whole.right + 6 && last) {
                return snap.isTree && _ftState
                    ? { s: v.length, e: v.length, exit: false, slot: false, slotId: _ftState.tree.root.id, index: _ftState.tree.root.items.length }
                    : { s: v.length, e: v.length, exit: snap.hasEndExit, slot: false };
            }
            if (sx < snap.whole.left - 4 && first) {
                return snap.isTree && _ftState
                    ? { s: 0, e: 0, exit: false, slot: false, slotId: _ftState.tree.root.id, index: 0 }
                    : { s: 0, e: 0, exit: false, slot: false };
            }
            // [EN] obok złamanego licznika/mianownika: brzeg trafionej linijki, a nie miejsce przed całym ułamkiem albo za nim
            //      (na prawo od pierwszej, na lewo od drugiej; tylko gdy w tej linijce działania nic więcej z tej strony nie stoi)
            var sameLine = function (r) { return !brk.some(function (k) { return !k.cell && _fxBelow(k, r) !== _fxBelow(k, pt); }); };
            var beside = brk.find(function (b) {
                var right = sx > b.r;
                return b.cell && (right ? sx > b.r + 6 : sx < b.l - 6) && y >= b.t && y <= b.b && _fxBelow(b, pt) !== right && sameLine({ top: b.y, bottom: b.y }) &&
                    !snap.stops.some(function (st) { return sameLine(st) && (right ? st.hx > b.r + 10 : st.hx < b.l - 10); });
            });
            var edge = beside && _fxCellStop(beside, _fxBelow(beside, pt), sx, snap);
            if (edge) return edge;
            // [EN] klocek (np. „lim n→∞”): stuknięcie w jego wnętrze trafia w lewą albo prawą krawędź klocka
            for (var ui = 0; ui < snap.leaves.length; ui++) {
                var u = snap.leaves[ui];
                if (u.unit && !_fxSplit(brk, u.q, pt) && sx >= u.q.left && sx <= u.q.right && y >= snap.whole.top - 12 && y <= snap.whole.bottom + 36) {
                    var upos = (sx - u.q.left) / Math.max(1, u.q.right - u.q.left) < 0.5 ? u.a : u.b;
                    return { s: upos, e: upos, exit: false, slot: false };
                }
            }
            var best = null, bestD = Infinity;
            for (var i = 0; i < snap.stops.length; i++) {
                var st = snap.stops[i];
                if (_fxSplit(brk, st, pt)) continue;
                var dx = st.slot ? (sx < st.q.left ? st.q.left - sx : sx > st.q.right ? sx - st.q.right : 0) : Math.abs(sx - st.hx);
                var dy = y < st.ht ? st.ht - y : y > st.hb ? y - st.hb : 0;
                var d2 = dx * dx + dy * dy;
                if (d2 < bestD) { bestD = d2; best = st; }
            }
            return best;
        }
        // [EN] [najmniejszy początek, największy koniec] zakresów data-at (lub pełny zakres w trybie drzewa MATM0_FTREE)
        function _calcFormulaCover() {
            if (_fxIsTree && _ftState && _ftExact && calcFormula && calcFormula.querySelector('[data-id]')) {
                return [0, calcExpr ? calcExpr.value.length : 0];
            }
            var els = calcFormula ? calcFormula.querySelectorAll('[data-at]') : [];
            if (!els.length) return null;
            var a = Infinity, b = -Infinity;
            for (var i = 0; i < els.length; i++) { var r = els[i].getAttribute('data-at').split('-'); a = Math.min(a, +r[0]); b = Math.max(b, +r[1]); }
            return [a, b];
        }
        // [EN] prostokąt elementu rysunku razem z dziećmi (MathLive przesuwa części ułamka względem rodzica)
        //      Klocek złamany w środku (nawias na dwóch linijkach) ma też head i tail: swoją część w pierwszej i w ostatniej linijce.
        function _calcInkRect(el) {
            var all = Array.prototype.slice.call(el.querySelectorAll('*')), q = _calcUnionRect(all, el.getBoundingClientRect());
            var brs = all.filter(function (e) { return e.className === 'fx-br' && e.closest('.fx-num, .fx-den') === el.closest('.fx-num, .fx-den'); });
            if (!brs.length) return q;
            var leaves = all.filter(function (e) { return !e.firstElementChild && e.className !== 'fx-br'; }), at = function (e) { return all.indexOf(e); };
            var a = at(brs[0]), b = at(brs[brs.length - 1]);
            var part = function (f) { var u = _calcUnionRect(leaves.filter(f)); return isFinite(u.left) ? u : q; };
            q.head = part(function (e) { return at(e) < a; });
            q.tail = part(function (e) { return at(e) > b; });
            return q;
        }
        function _calcUnionRect(els, own) {
            var L = own ? own.left : Infinity, R = own ? own.right : -Infinity, T = own ? own.top : Infinity, B = own ? own.bottom : -Infinity;
            els.forEach(function (e) {
                var r = e.getBoundingClientRect();
                if (!r.width || !r.height) return; // [EN] podpórki MathLive (pstrut): zero szerokości, duża wysokość
                L = Math.min(L, r.left); R = Math.max(R, r.right); T = Math.min(T, r.top); B = Math.max(B, r.bottom);
            });
            return { left: L, right: R, top: T, bottom: B };
        }
        function _calcCaretSpot(pos, snap) {
            snap = snap || _calcSnapshotRects();
            if (!snap) return null;
            var ds = calcFormula.scrollLeft - snap.scroll0;
            if (snap.isTree && _ftState && snap.stops) {
                for (var ti = 0; ti < snap.stops.length; ti++) {
                    var tst = snap.stops[ti];
                    if (!tst.slot && tst.slotId === _ftState.cursor.slotId && tst.index === _ftState.cursor.index) {
                        return { x: tst.x - ds, top: tst.top, bottom: tst.bottom };
                    }
                }
                return null;
            }
            var useExit = _calcExitPos === pos, sp = null;
            // [EN] Kursor stoi dokładnie na przystanku z jednolitej tabeli (zero rozjazdu z ←/→ i lupką)
            if (snap.model && snap.stops) {
                for (var i = 0; i < snap.stops.length; i++) {
                    var st = snap.stops[i];
                    if (!st.slot && st.s === pos && !!st.exit === useExit) { sp = { x: st.x, top: st.top, bottom: st.bottom }; break; }
                }
            }
            if (!sp) sp = _calcSpotIn(snap.items, pos, useExit);
            if (!sp) return null;
            return { x: sp.x - ds, top: sp.top, bottom: sp.bottom };
        }
        // [EN] Delikatne podświetlenie aktywnego kontenera (wnętrze √, mianownik, wykładnik…) — styl MathField (.ML__contains-caret)
        function _calcDesiredScope(v, sel, model) {
            if (!v || !window.MATM0_FMODEL || !_calcShowCaret() || !sel || sel.start == null || sel.start !== sel.end) return null;
            var FK = window.MATM0_FKEYS;
            if (FK && FK.activeSlotIndex(v, sel.start, sel.start) >= 0) return null;
            return window.MATM0_FMODEL.activeScope(model || _calcModelFor(v), sel.start, sel.end, _calcExitPos === sel.start);
        }
        function _calcMarkScope(root, scope) {
            if (!root) return;
            var activeKey = scope ? (scope.kind + '|' + scope.inStart + '-' + scope.inEnd) : '';
            var prev = root.querySelectorAll('[data-scope].is-active-scope');
            for (var i = 0; i < prev.length; i++) {
                var pk = prev[i].getAttribute('data-scope') + '|' + prev[i].getAttribute('data-at');
                if (pk !== activeKey) prev[i].classList.remove('is-active-scope');
            }
            if (!scope) return;
            var el = root.querySelector('[data-scope="' + scope.kind + '"][data-at="' + scope.inStart + '-' + scope.inEnd + '"]');
            if (el) el.classList.add('is-active-scope');
        }
        // [EN] Wzory: po zamknięciu klawiatury OS (blur) klawiatura kalkulatora nadal jest gotowa — zostawiamy
        //      widoczną kreskę (.is-resting) w ostatniej pozycji _kbSel, żeby było widać, gdzie wpadnie kolejny klawisz
        function _calcShowCaret() {
            if (!calcExpr) return false;
            if (document.activeElement === calcExpr) return true;
            if (_fkPage !== 'wzory' || !calcExpr.value) return false;
            var ae = document.activeElement;
            if (ae && ae !== document.body && ae !== document.documentElement && (!calcGrid || !calcGrid.contains(ae))) return false;
            var panel = calcExpr.closest('.tab-panel');
            if (panel && !panel.classList.contains('active')) return false;
            return true;
        }
        function _placeCalcCaret(on, snap) {
            if (!calcFormula) return;
            var c = calcFormula.querySelector('.calc-caret');
            var focused = document.activeElement === calcExpr;
            var show = _calcShowCaret();
            var v = calcExpr ? calcExpr.value : '';
            var sel = focused ? { start: calcExpr.selectionStart, end: calcExpr.selectionEnd } : _kbReadSel();
            var s = sel.start;
            var FK = window.MATM0_FKEYS;
            var activeEmptyId = _ftActiveEmptySlotId();
            if (_fxIsTree && _ftState && _ftExact) {
                _calcMarkTreeSlot(calcFormula, on && show ? activeEmptyId : null);
                if (_calcLoupe && !_calcLoupe.root.hidden) _calcMarkTreeSlot(_calcLoupe.ink, on && show ? activeEmptyId : null);
            }
            var want = on && show && !activeEmptyId && (s === sel.end || (_fxIsTree && _ftVarSel)) && s != null &&
                !(FK && FK.activeSlotIndex(v, s, s) >= 0);
            var cover = want ? (snap ? snap.cover : _calcFormulaCover()) : null;
            // [EN] poza zakresami (ogon „′”, „dx” bez mapowania) — bez kreski w środku; na końcu rysuje ją has-caret-end (recenzja wydania 2)
            if (!cover || s < cover[0] || s > cover[1]) want = false;
            var spot = want ? _calcCaretSpot(s, snap) : null;
            if (_fxIsTree && _ftState && _ftExact) {
                var treeScopeId = spot ? _ftActiveScopeSlotId() : null;
                if (_fxRaw === v || !v || !on || !show) _calcMarkTreeScope(calcFormula, treeScopeId);
                if (_calcLoupe && !_calcLoupe.root.hidden) _calcMarkTreeScope(_calcLoupe.ink, treeScopeId);
            } else {
                var activeSc = want && window.MATM0_FMODEL ? window.MATM0_FMODEL.activeScope((snap && snap.model) || _calcModelFor(v), s, sel.end, _calcExitPos === s) : null;
                // [EN] Nie zdejmuj .is-active-scope ze starego DOM-u w oknie 1 mikrozadania między wpisem a podmianą innerHTML (brak mignięcia podświetlenia)
                if (_fxRaw === v || !v || !on || !show) _calcMarkScope(calcFormula, spot ? activeSc : null);
                if (_calcLoupe && !_calcLoupe.root.hidden) _calcMarkScope(_calcLoupe.ink, spot ? activeSc : null);
            }
            if (!spot) { if (c) { c.hidden = true; c.classList.remove('is-resting', 'is-typing'); } return false; }
            if (!c) { c = document.createElement('span'); c.className = 'calc-caret'; c.setAttribute('aria-hidden', 'true'); calcFormula.appendChild(c); }
            var fr = snap ? snap.fr : calcFormula.getBoundingClientRect();
            var h = Math.max(8, spot.bottom - spot.top);
            // [EN] Margines 1 px chroni kreskę przed ścięciem przez overflow:hidden/auto na lewej lub górnej krawędzi pola
            var leftPx = Math.max(1, Math.round(spot.x - fr.left + calcFormula.scrollLeft - 1));
            var topPx = Math.max(1, Math.round(spot.top - fr.top - (h - (spot.bottom - spot.top)) / 2));
            c.style.left = leftPx + 'px';
            c.style.top = topPx + 'px';
            c.style.height = Math.round(h) + 'px';
            c.classList.toggle('is-resting', !focused);
            c.hidden = false;
            var sig = v + '|' + s + '|' + leftPx + '|' + topPx;
            if (focused && sig !== _calcCaretLastSig) {
                _calcCaretLastSig = sig;
                c.classList.add('is-typing');
                if (_calcCaretTypingTimer) clearTimeout(_calcCaretTypingTimer);
                _calcCaretTypingTimer = setTimeout(function () {
                    _calcCaretTypingTimer = 0;
                    var cur = calcFormula && calcFormula.querySelector('.calc-caret');
                    if (cur) cur.classList.remove('is-typing');
                }, 550);
            } else if (!focused) {
                c.classList.remove('is-typing');
            }
            return spot;
        }
        // [EN] v1.07.16: lupka nad palcem + przesuwanie kursora 1:1 po rysunku (styl Photomath)
        function _calcLoupeEnsure() {
            if (_calcLoupe) return _calcLoupe;
            var root = document.createElement('div');
            root.className = 'calc-loupe';
            root.hidden = true;
            root.setAttribute('aria-hidden', 'true');
            root.innerHTML = '<div class="calc-loupe-box"><div class="calc-loupe-stage"><div class="calc-loupe-ink"></div><span class="calc-loupe-caret" hidden></span></div></div>';
            document.body.appendChild(root);
            _calcLoupe = {
                root: root,
                stage: root.querySelector('.calc-loupe-stage'),
                ink: root.querySelector('.calc-loupe-ink'),
                caret: root.querySelector('.calc-loupe-caret')
            };
            return _calcLoupe;
        }
        function _calcMarkSlot(root, atKey) {
            if (!root) return;
            var slots = root.querySelectorAll('.calc-slot');
            for (var i = 0; i < slots.length; i++) {
                var host = slots[i].closest('[data-at]');
                slots[i].classList.toggle('calc-slot--active', !!(atKey && host && host.getAttribute('data-at') === atKey));
            }
        }
        function _loupeOpen(d) {
            if (!d.snap || !calcFormula || !calcFormula.firstElementChild) return;
            if (_calcLoupeHideTimer) { clearTimeout(_calcLoupeHideTimer); _calcLoupeHideTimer = 0; }
            var lp = _calcLoupeEnsure();
            lp.ink.innerHTML = calcFormula.firstElementChild.innerHTML;
            lp.ink.style.fontSize = d.snap.fontSize;
            lp.ink.style.transform = 'scale(' + d.snap.fxScale + ')';
            lp.root.hidden = false;
            lp.root.classList.remove('is-open');
            requestAnimationFrame(function() { if (_calcDrag === d && d.active) lp.root.classList.add('is-open'); });
        }
        function _loupeUpdate(d, spot, slotRect) {
            if (!_calcLoupe || _calcLoupe.root.hidden || !d.snap) return;
            var W = 152, H = 72, Z = 1.45, GAP = 54;
            var ds = calcFormula.scrollLeft - d.snap.scroll0;
            var fx, fy;
            if (slotRect) {
                fx = (slotRect.left + slotRect.right) / 2 - d.snap.inkLeft;
                fy = (slotRect.top + slotRect.bottom) / 2 - d.snap.inkTop;
                _calcLoupe.caret.hidden = true;
            } else if (spot) {
                fx = (spot.x + ds) - d.snap.inkLeft;
                fy = (spot.top + spot.bottom) / 2 - d.snap.inkTop;
                var ch = Math.max(8, spot.bottom - spot.top);
                _calcLoupe.caret.style.left = Math.round(fx - 1) + 'px';
                _calcLoupe.caret.style.top = Math.round(spot.top - d.snap.inkTop - (ch - (spot.bottom - spot.top)) / 2) + 'px';
                _calcLoupe.caret.style.height = Math.round(ch) + 'px';
                _calcLoupe.caret.hidden = false;
            } else {
                fx = (d.x + ds) - d.snap.inkLeft;
                fy = d.y - d.snap.inkTop;
                _calcLoupe.caret.hidden = true;
            }
            var tx = Math.round(W / 2 - fx * Z), ty = Math.round(H / 2 - fy * Z);
            _calcLoupe.stage.style.transform = 'translate3d(' + tx + 'px,' + ty + 'px,0) scale(' + Z + ')';
            var lx = Math.round(Math.max(8, Math.min((window.innerWidth || 400) - W - 8, d.x - W / 2)));
            var ly = Math.round(Math.max(8, d.y - H - GAP));
            _calcLoupe.root.style.transform = 'translate3d(' + lx + 'px,' + ly + 'px,0)';
        }
        function _loupeClose() {
            if (!_calcLoupe) return;
            _calcLoupe.root.classList.remove('is-open');
            if (_calcLoupeHideTimer) clearTimeout(_calcLoupeHideTimer);
            if (_isReducedMotion()) { _calcLoupe.root.hidden = true; return; }
            _calcLoupeHideTimer = setTimeout(function() {
                _calcLoupeHideTimer = 0;
                if (_calcLoupe && !_calcLoupe.root.classList.contains('is-open')) _calcLoupe.root.hidden = true;
            }, 145);
        }
        function _calcDragStart(d, wrap) {
            if (!_calcDrawnEdit()) { _calcDragEnd(false); return; }
            var snap = _calcSnapshotRects();
            if (!snap) { _calcDragEnd(false); return; }
            d.active = true; d.timer = 0; d.snap = snap;
            try { wrap.setPointerCapture(d.id); } catch (err) {}
            try { if (navigator.vibrate) navigator.vibrate(10); } catch (err) {}
            // [EN] v1.07.20: jeśli klawiatura systemowa nie była otwarta (Samsung Liczby / iPad), nie wysuwaj jej w trakcie lupki
            var osKbOpen = document.activeElement === calcExpr && calcExpr.getAttribute('inputmode') !== 'none';
            if (!osKbOpen) calcExpr.setAttribute('inputmode', 'none');
            try { calcExpr.focus({ preventScroll: true }); } catch (err) { try { calcExpr.focus(); } catch (e2) {} }
            var disp = calcFormula && calcFormula.closest('.calc-display');
            if (disp) disp.classList.add('is-dragging');
            _loupeOpen(d);
            _calcDragMove(d);
        }
        function _calcDragMove(d) {
            if (!d || !d.active || !d.snap) return;
            var pick = _calcPickStop(d.x, d.y, d.snap);
            var spot = null, slotRect = null;
            if (pick) {
                _calcExitPos = pick.exit ? pick.s : -1;
                if (pick.slotId != null && _ftState && _ftExact && window.MATM0_FTREE) {
                    _ftState = window.MATM0_FTREE.setCursor(_ftState, { slotId: pick.slotId, index: pick.index });
                    _ftVarSel = false;
                }
                if (calcExpr.selectionStart !== pick.s || calcExpr.selectionEnd !== pick.e) {
                    try { calcExpr.setSelectionRange(pick.s, pick.e); } catch (err) {}
                    _kbSyncSel();
                }
                if (pick.s !== pick.e) {
                    if (d.snap.isTree && pick.slotId != null) {
                        _calcMarkTreeSlot(calcFormula, pick.slotId);
                        _calcMarkTreeScope(calcFormula, null);
                        if (_calcLoupe) { _calcMarkTreeSlot(_calcLoupe.ink, pick.slotId); _calcMarkTreeScope(_calcLoupe.ink, null); }
                    } else {
                        var atKey = pick.s + '-' + pick.e;
                        _calcMarkSlot(calcFormula, atKey);
                        _calcMarkScope(calcFormula, null);
                        if (_calcLoupe) { _calcMarkSlot(_calcLoupe.ink, atKey); _calcMarkScope(_calcLoupe.ink, null); }
                    }
                    var cr = calcFormula.querySelector('.calc-caret');
                    if (cr) cr.hidden = true;
                    slotRect = pick.q || null;
                } else {
                    if (d.snap.isTree) {
                        _calcMarkTreeSlot(calcFormula, null);
                        if (_calcLoupe) _calcMarkTreeSlot(_calcLoupe.ink, null);
                    } else {
                        _calcMarkSlot(calcFormula, null);
                        if (_calcLoupe) _calcMarkSlot(_calcLoupe.ink, null);
                    }
                    spot = _placeCalcCaret(true, d.snap) || null;
                }
            }
            _loupeUpdate(d, spot, slotRect);
            // [EN] szerokie wzory: łagodne auto-przewijanie przy lewej/prawej krawędzi ekranika (tempo niezależne od Hz)
            if (calcFormula.scrollWidth > calcFormula.clientWidth + 2) {
                var edge = 28, fr = d.snap.fr;
                var dir = d.x < fr.left + edge ? -1 : d.x > fr.right - edge ? 1 : 0;
                if (dir && !d.edgeRaf) {
                    var lastT = performance.now();
                    var tick = function(now) {
                        if (_calcDrag !== d || !d.active) { d.edgeRaf = 0; return; }
                        var curDir = d.x < fr.left + edge ? -1 : d.x > fr.right - edge ? 1 : 0;
                        if (!curDir) { d.edgeRaf = 0; return; }
                        var dt = Math.min(0.05, Math.max(0.001, (now - lastT) / 1000));
                        lastT = now;
                        var prev = calcFormula.scrollLeft;
                        calcFormula.scrollLeft = prev + curDir * 360 * dt;
                        if (calcFormula.scrollLeft !== prev) _calcDragMove(d);
                        d.edgeRaf = requestAnimationFrame(tick);
                    };
                    d.edgeRaf = requestAnimationFrame(tick);
                }
            }
        }
        function _calcDragEnd(sync) {
            var d = _calcDrag;
            if (!d) return;
            _calcDrag = null;
            if (d.timer) { clearTimeout(d.timer); d.timer = 0; }
            if (d.edgeRaf) { cancelAnimationFrame(d.edgeRaf); d.edgeRaf = 0; }
            var disp = calcFormula && calcFormula.closest('.calc-display');
            if (disp) disp.classList.remove('is-dragging');
            if (d.active || d.panned) _calcSuppressClickUntil = Date.now() + 350;
            if (d.active) {
                _loupeClose();
                if (sync) {
                    try { calcExpr.focus({ preventScroll: true }); } catch (err) {}
                    _kbSyncSel(); _fkRefreshFormulaSlot(); _syncCalcDrawn();
                }
            }
        }
        // [EN] „Koniec” = za ostatnim znakiem albo przed samymi domknięciami — pisanie w mianowniku „(6|)” nie przeskakuje na tekst
        function _calcCaretAtEnd(v, s, e) { return s === e && s != null && /^[)\]}]*$/.test(v.slice(s)); }
        function _syncCalcDrawn() {
            var disp = calcFormula && calcFormula.closest('.calc-display');
            if (!disp) return;
            if (!calcExpr || !calcExpr.value) { _calcTapText = false; _calcExitPos = -1; }
            else if (_calcExitPos >= 0 && (calcExpr.selectionStart !== _calcExitPos || calcExpr.selectionEnd !== _calcExitPos)) _calcExitPos = -1;
            var on = _calcDrawnMode();
            var hasCover = !!_calcFormulaCover();
            disp.classList.toggle('is-drawn', on);
            disp.classList.toggle('drawn-tap', on && hasCover);
            disp.classList.toggle('drawn-edit', on && hasCover && !(STATE.settings && STATE.settings.calcTextWhileEditing));
            var FK = window.MATM0_FKEYS, v = calcExpr ? calcExpr.value : '';
            var focused = document.activeElement === calcExpr;
            var show = _calcShowCaret();
            var sel = focused ? { start: calcExpr.selectionStart, end: calcExpr.selectionEnd } : _kbReadSel();
            var endCaret = on && show && _calcCaretAtEnd(v, sel.start, sel.end) &&
                !(FK && FK.activeSlotIndex(v, sel.start, sel.start) >= 0);
            var drawnCaret = !!_placeCalcCaret(on);
            calcFormula.classList.toggle('has-caret-end', endCaret && !drawnCaret); // [EN] kreska na końcu tylko bez mapowania
            calcFormula.classList.toggle('is-resting', show && !focused);
            if (on) _fitCalcFormula();
        }
        // [EN] Wysoki wzór (fx-rows): pole wzoru sięga dna ekranika (styles.css), a wynik, przyciski i chipy leżą na nim.
        //      Największa skala, przy której rysunek (od lewego górnego rogu) nie nachodzi na żaden z nich: może zejść obok wyniku,
        //      ale nad wynikiem kończy się na jego górnej linii. Rząd na całą szerokość liczy się przez swoje dzieci (wynik po prawej).
        function _fxObstacleScale(disp, w, h) {
            var fr = calcFormula.getBoundingClientRect(), s = 1, GAP = 8;
            var wrap = calcFormula.parentElement, kids = disp.children;
            for (var i = 0; i < kids.length; i++) {
                var c = kids[i];
                if (c === wrap || c === calcPrevBtn || c.classList.contains('is-inline')) continue; // [EN] chipy przy końcu wzoru jadą razem z nim
                var parts = c.children.length ? c.children : [c];
                for (var j = 0; j < parts.length; j++) {
                    var o = parts[j].getBoundingClientRect();
                    if (o.width < 3 || o.height < 3 || o.bottom <= fr.top || o.top >= fr.bottom || o.right <= fr.left || o.left >= fr.right) continue;
                    s = Math.min(s, Math.max((o.left - fr.left - 6 - GAP) / w, (o.top - fr.top - 3 - GAP) / h));
                }
            }
            return s;
        }
        // ── Długie działanie w polu (v1.09.81): pełna wielkość → lekko mniejsza (0,8×) → dwie linijki → przewijanie w bok ──
        //    Znaki nie schodzą z szerokości poniżej FX_MIN_PX. Wybór zależy tylko od działania i miejsca, nie od tego, co było
        //    chwilę wcześniej, więc przy tej samej długości układ jest zawsze ten sam (wpisywanie i kasowanie, bez migania).
        var FX_MIN_PX = 17, FX_FRAC_MIN_PX = 15, FX_SHORT_PX = 16, FX_SHORT_FRAC_PX = 11, FX_LINE_SHRINK = 0.8;
        // [EN] Granice między linijkami (px ekranu) odczytane z rysunku. Każda działa w swoim obszarze: w całym polu albo w liczniku/mianowniku.
        function _fxBreaks(ink) {
            return Array.prototype.map.call(ink.querySelectorAll('.fx-br'), function (br) {
                var r = br.getBoundingClientRect(), cell = br.closest('.fx-num, .fx-den'), y = (r.top + r.bottom) / 2;
                if (!cell) return { y: y, cell: false, l: -Infinity, r: Infinity, t: -Infinity, b: Infinity };
                var c = cell.getBoundingClientRect(), f = cell.closest('.ML__mfrac').getBoundingClientRect(), num = cell.classList.contains('fx-num');
                var bar = _fxBar(cell.closest('.ML__mfrac'));
                return { y: y, cell: true, el: cell, num: num, bar: bar, ft: f.top, fb: f.bottom, l: f.left, r: f.right, t: num ? -Infinity : c.top, b: num ? c.bottom : Infinity };
            });
        }
        /** @param {Element} f */
        function _fxBar(f) { // [EN] własna kreska ułamka, nie kreska ułamka stojącego w jego mianowniku (ten jest w DOM wcześniej)
            var line = f.querySelector(':scope > .ML__vlist-t > .ML__vlist-r > .ML__vlist > span > .ML__frac-line');
            if (line) return line.getBoundingClientRect().top;
            var r = f.getBoundingClientRect(); // [EN] symbol Newtona C(n;k) to ułamek bez kreski: granicą pięter jest jego środek
            return (r.top + r.bottom) / 2;
        }
        // [EN] Czy kursor stoi w mniejszym ułamku tego piętra i ↑/↓ ma w nim drugie piętro (1/2 w liczniku): ono jest bliżej niż następna linijka
        function _fxInnerStep(b, r, down) {
            var x = (r.left + r.right) / 2, y = (r.top + r.bottom) / 2;
            return Array.prototype.some.call(b.el.querySelectorAll('.ML__mfrac'), function (f) {
                var q = f.getBoundingClientRect(), bar = _fxBar(f);
                return x >= q.left - 3 && x <= q.right + 3 && y > q.top - 6 && y < q.bottom + 6 && (y < bar) === down && !(r.top < bar - 8 && r.bottom > bar + 8);
            });
        }
        function _fxIn(b, r) { var x = r.x != null ? r.x : (r.left + r.right) / 2, y = (r.top + r.bottom) / 2; return x >= b.l - 6 && x <= b.r + 6 && y >= b.t && y <= b.b; }
        function _fxBelow(b, r) { return (r.top + r.bottom) / 2 > b.y; }
        // [EN] Czy r (kursor, przystanek) stoi w tym liczniku/mianowniku. Miejsca przed ułamkiem i za nim są wysokie na cały ułamek: przecinają kreskę
        function _fxInCell(b, r) {
            var x = r.x != null ? r.x : (r.left + r.right) / 2, y = (r.top + r.bottom) / 2;
            return b.cell && x >= b.l - 6 && x <= b.r + 6 && (b.num ? y < b.bar && y > b.ft - 6 : y > b.bar && y < b.fb + 6) && !(r.top < b.bar - 8 && r.bottom > b.bar + 8);
        }
        function _fxCellStop(b, low, x, snap) { // [EN] najbliższy przystanek w linijce tego piętra (low = druga)
            var best = null, bestD = Infinity;
            snap.stops.forEach(function (st) {
                if (!_fxInCell(b, st) || _fxBelow(b, st) !== low) return;
                var d = Math.abs(st.hx - x) + Math.abs((st.top + st.bottom) / 2 - b.y) / 10;
                if (d < bestD) { bestD = d; best = st; }
            });
            return best;
        }
        function _fxSplit(brks, p, q) { // [EN] czy między p i q przebiega złamanie linijki
            return brks.some(function (b) { return _fxIn(b, p) && _fxIn(b, q) && _fxBelow(b, p) !== _fxBelow(b, q); });
        }
        // [EN] Miejsca złamania: przed znakiem działania, także w nawiasach (top = poza nawiasami). Liczba, ułamek, potęga i pierwiastek
        //      to całe klocki MathLive, więc złamanie nie ma jak wypaść w środku; minus liczby ujemnej (na początku, po znaku, po „(”) odpada.
        function _fxOps(root) {
            var out = [], afterOp = true, x0 = _fxLeft(root);
            (function walk(box, top) {
                for (var c = box.firstElementChild; c; c = c.nextElementSibling) {
                    var t = c.textContent.replace(/\u200b/g, '').trim();
                    if (!t) continue; // [EN] odstęp
                    if (/^[+\-−±·⋅×÷=]$/.test(t)) {
                        if (!afterOp) out.push({ el: c, x: _fxLeft(c) - x0, top: top, sum: /[+\-−±=]/.test(t) });
                        afterOp = true;
                    } else if (c.hasAttribute('data-unit')) afterOp = false; // [EN] klocek (np. „lim x→−∞”): całość
                    else if (c.classList.contains('ML__left-right') || (c.firstElementChild && !/ML__/.test(c.className))) walk(c, false);
                    else afterOp = c.classList.contains('ML__open');
                }
            })(root, true);
            return out;
        }
        function _fxLeft(el) { // [EN] położenie w układzie, bez transformacji (w trakcie animacji FormulaFlow prostokąty kłamią)
            for (var x = 0; el && el !== calcFormula; el = el.offsetParent) x += el.offsetLeft;
            return x;
        }
        function _fxTop(el) {
            for (var y = 0; el && el !== calcFormula; el = el.offsetParent) y += el.offsetTop;
            return y;
        }
        // [EN] Linijki zapełniają się po kolei do końca. force = co najmniej jedno złamanie; null = nie mieści się w n linijkach
        function _fxFill(ops, total, cap, n, force) {
            var at = [], start = 0, w = 0;
            while (total - start > cap || (force && !at.length)) {
                var o = at.length < n - 1 && ops.filter(function (p) { return p.x > start && p.x - start <= cap; }).pop();
                if (!o) return null;
                w = Math.max(w, o.x - start); at.push(o); start = o.x;
            }
            return { at: at, w: Math.max(w, total - start) };
        }
        // [EN] Najpierw przed + − = poza nawiasami, potem przed · ÷ poza nawiasami (gdy pierwsza linijka nie zostaje prawie pusta), potem + − =
        //      w nawiasach. Rodzaj miejsc wybiera najmniejszy rozmiar (capMin), żeby znaki nie przeskakiwały między rozmiarami.
        function _fxPick(ops, total, cap, capMin, n, force) {
            var kinds = [function (o) { return o.top && o.sum; }, function (o) { return o.top; }, function (o) { return o.sum; }, function () { return true; }];
            for (var i = 0; i < kinds.length; i++) {
                var list = ops.filter(kinds[i]), f = _fxFill(list, total, capMin, n, force);
                if (f && !(i === 1 && f.at.length && f.at[0].x < capMin / 2)) return _fxFill(list, total, cap, n, force);
            }
            return null;
        }
        function _fxBreakAt(root, at, gap) {
            root.classList.add('fx-two');
            // [EN] dwa ułamki jeden pod drugim wypełniają linijki po brzegi: bez odstępu mianownik styka się z licznikiem niżej
            var x0 = _fxLeft(root), fracs = Array.prototype.map.call(root.querySelectorAll('.ML__mfrac'), function (f) { return _fxLeft(f) - x0; });
            var has = function (a, b) { return fracs.some(function (x) { return x >= a && x < b; }); };
            var gaps = at.map(function (o, i) { return has(i ? at[i - 1].x : 0, o.x) && has(o.x, at[i + 1] ? at[i + 1].x : Infinity) ? Math.max(gap, 0.25) : gap; });
            at.forEach(function (o, i) {
                var br = document.createElement('span');
                br.className = 'fx-br';
                br.style.height = gaps[i] + 'em';
                o.el.parentNode.insertBefore(br, o.el);
                for (var p = o.el.parentNode; p !== root; p = p.parentNode) if (p.classList.contains('ML__left-right')) p.classList.add('fx-flow');
            });
        }
        function _fxUnbreak(base) { // [EN] z powrotem jedna linijka
            base.querySelectorAll('.fx-br').forEach(function (e) { e.remove(); });
            base.querySelectorAll('.fx-pad').forEach(function (e) { e.style.padding = ''; e.classList.remove('fx-pad'); });
            [base].concat(Array.prototype.slice.call(base.querySelectorAll('.fx-two, .fx-flow'))).forEach(function (e) { if (e.classList.contains('fx-num')) e.style.marginTop = ''; e.classList.remove('fx-two', 'fx-flow', 'fx-num', 'fx-den'); });
        }
        // [EN] Liczniki i mianowniki ułamków stojących w linijce (nie w potędze, pierwiastku ani w innym ułamku; w nawiasie też nie, bo
        //      MathLive daje nawiasowi stałą wysokość jednej linijki)
        function _fxCells(base) {
            var out = [];
            base.querySelectorAll('.ML__mfrac').forEach(function (f) {
                if (f.parentElement.closest('.ML__vlist-t, .ML__left-right')) return;
                var rows = f.querySelectorAll(':scope > .ML__vlist-t > .ML__vlist-r > .ML__vlist'), mid = rows[0] ? rows[0].querySelectorAll(':scope > .ML__center') : [];
                if (rows.length < 2 || mid.length !== 2) return;
                [mid[1], mid[0]].forEach(function (c, i) { out.push({ el: c.lastElementChild, num: !i, grow: rows[i], w: c.lastElementChild.offsetWidth, side: f.offsetWidth - rows[0].offsetWidth }); });
            });
            return out;
        }
        function _fxBreakCell(c, at, gap) { // [EN] licznik rośnie w górę, mianownik w dół; kreska zostaje na osi
            var h = c.el.offsetHeight; // [EN] przed klasami: one same podnoszą pudełko (block-size: auto)
            c.el.classList.add('fx-two', c.num ? 'fx-num' : 'fx-den');
            _fxBreakAt(c.el, at, gap);
            if (c.num) c.el.style.marginTop = h - c.el.offsetHeight + 'px'; // [EN] dla MathLive licznik ma dalej wysokość jednej linijki — wyższy niż podpórka (3em) zsuwałby się na kreskę
            // [EN] odstęp = tyle, ile piętro naprawdę wystaje poza tabelkę ułamka (przyrost wysokości myli się przy ułamku w liczniku)
            var out = _fxTop(c.grow) - _fxTop(c.el);
            if (!c.num) out = -out + c.el.offsetHeight - c.grow.offsetHeight;
            else if (!c.el.querySelector('.ML__vlist-t')) out -= 0.3 * parseFloat(getComputedStyle(c.el).fontSize); // [EN] nad samymi cyframi linijka ma puste miejsce
            c.grow.classList.add('fx-pad');
            c.grow.style[c.num ? 'paddingTop' : 'paddingBottom'] = Math.max(0, out) + 'px';
        }
        // [EN] Czy pod rysunkiem o tej wysokości zostaje miejsce na podpowiedzi i szarą linijkę po „=” (leżą między zapisem a wynikiem)
        function _fxRoomBelow(disp, inkH) {
            var need = 0, row = calcResult.closest('.calc-result-row').getBoundingClientRect();
            if (calcLiveHint && !calcLiveHint.hidden && calcLiveHint.classList.contains('is-inline')) need = calcLiveHint.offsetHeight + 8;
            if (_calcPrev && _calcPrev.field === calcExpr.value) need = Math.max(need, _PREV_H + _PREV_GAP);
            var noVal = calcDoubtBtn.hidden && (disp.classList.contains('is-faded') || calcResult.classList.contains('is-noparse')); // [EN] ze znaczkiem „?” wiersz wyniku nie jest pusty
            var end = noVal ? row.bottom : Math.max(row.top, calcResult.getBoundingClientRect().top);
            return end - calcFormula.getBoundingClientRect().top - 3 - inkH >= need;
        }
        // [EN] Układ na n linijek w skali s, od razu wstawiony w rysunek; null = nie mieści się na szerokość. Najpierw łamie się samo działanie,
        //      a gdy ułamek jest na to za szeroki: jego licznik i mianownik, tak żeby reszta działania została obok, a jak się nie da, to na całe pole.
        function _fxLayoutAt(base, w, W, min, s, gap, n) {
            var cap = W / s, capMin = W / min, ink = calcFormula.firstElementChild;
            _fxUnbreak(base);
            var w0 = ink.offsetWidth, f = _fxPick(_fxOps(base), w, cap, capMin, n, true);
            if (f) { _fxBreakAt(base, f.at, gap); return f.w; }
            var cells = _fxCells(base), wide = cells.reduce(function (m, c) { return Math.max(m, c.w); }, 0);
            var rest = [w - wide, cells.length ? cells[0].side : 0]; // [EN] miejsce w linijce poza licznikiem: reszta działania albo same brzegi ułamka
            for (var i = 0; wide && i < rest.length; i++) {
                _fxUnbreak(base);
                var plan = cells.filter(function (c) { return c.w > cap - rest[i]; }).map(function (c) { return { c: c, f: _fxPick(_fxOps(c.el), c.w, cap - rest[i], capMin - rest[i], 2, true) }; }); // [EN] piętro ułamka: najwyżej dwie linijki (Mateusz 2026-12-25), dalej przewijanie w bok
                if (!plan.length || plan.some(function (p) { return !p.f; })) continue;
                plan.forEach(function (p) { _fxBreakCell(p.c, p.f.at, gap); });
                var w1 = w - (w0 - ink.offsetWidth);
                if (w1 <= cap) return w1;
                f = _fxPick(_fxOps(base), w1, cap, capMin, n, true);
                if (f && f.at[0].x >= cap / 2) { _fxBreakAt(base, f.at, gap); return f.w; } // [EN] „5” samo nad ułamkiem wygląda jak osobne działanie
            }
            _fxUnbreak(base);
            return null;
        }
        function _fxHigh(base) { return base.offsetTop + base.offsetHeight; }
        // [EN] Najciaśniejszy układ: ile linijek i jaka wysokość (px). Zależy tylko od zapisu i szerokości, więc wynik może oddać to miejsce bez pętli.
        function _fxTight(base, w, W, min) {
            for (var n = 2; n <= 3; n++) if (_fxLayoutAt(base, w, W, min, min, 0, n) != null) {
                var h = _fxHigh(base) * min;
                _fxUnbreak(base);
                return { n: n, h: h, min: min, gap: 0, H: 0 };
            }
            return null;
        }
        // [EN] Dwa stałe rozmiary zamiast płynnego malenia, żeby znaki nie przeskakiwały między linijkami co klawisz. null = nie mieszczą się.
        //      Trzecia linijka (nie w ułamku) tylko wtedy, gdy dwie nie wystarczą, a wynik i podpowiedzi nic nie tracą.
        function _fxTwoLines(base, tight, w, W, H, disp, rowsOn, oneH) {
            var n = tight.n, min = tight.min, need = n === 2 ? Math.ceil(tight.h) + 2 : 0; // [EN] pełne piksele z zapasem: wynik przelicza się dopiero przy zmianie o cały piksel
            var sizes = tight.H ? [[min, tight.gap]] : [[FX_LINE_SHRINK, 0.25], [FX_LINE_SHRINK, 0], [min, 0]], oneFits = _fxRoomBelow(disp, oneH);
            for (var i = 0; i < sizes.length; i++) {
                var s = sizes[i][0], w2 = s < min ? null : _fxLayoutAt(base, w, W, min, s, sizes[i][1], n);
                if (w2 == null) continue;
                var h2 = _fxHigh(base), all = Array.prototype.slice.call(base.querySelectorAll('*'));
                if (h2 * s + 6 <= H && ((n === 2 && !oneFits) || _fxRoomBelow(disp, h2 * s)) && (!rowsOn || _fxObstacleScale(disp, w2, h2) >= s)) {
                    return { s: s, w: w2, key: Array.prototype.map.call(base.querySelectorAll('.fx-br'), function (e) { return all.indexOf(e); }) + '/' + sizes[i][1], need: need };
                }
            }
            _fxUnbreak(base);
            return { s: 0, need: need };
        }
        // [EN] Najmniejszy telefon (320 px): dwie linijki w FX_MIN_PX są wyższe niż pole, więc początek działania uciekał za krawędź.
        //      Wynik oddaje wtedy 1/4 wysokości (fx-rows), a znaki schodzą do FX_SHORT_PX, w samych długich ułamkach do FX_SHORT_FRAC_PX. H z pełnej wielkości wyniku,
        //      nie z bieżącej, więc bez skakania tam i z powrotem. null = zwykłe dopasowanie.
        function _fxShort(base, w, W, fpx, disp) {
            var fit = _getCalcFit(), row = calcResult.closest('.calc-result-row');
            if (!fit || !row || !disp || _calcSentence() || (window.calcViewportWidth ? window.calcViewportWidth() : window.innerWidth) >= 360) return null;
            var full = fit.resultBaseFontPx() / (disp.classList.contains('fx-rows') ? 0.75 : 1) * 1.1;
            var room = row.getBoundingClientRect().bottom - calcFormula.getBoundingClientRect().top - 6;
            if (room - full >= 3.2 * FX_MIN_PX) return null; // [EN] zwykłe dwie linijki mieszczą się bez tego
            var H = Math.floor(room - full * 0.75);
            for (var i = 0; i < (base.querySelector('.ML__mfrac') ? 4 : 2); i++) for (var px = i < 2 ? FX_MIN_PX : FX_SHORT_PX - 0.5; px >= (i < 2 ? FX_SHORT_PX : FX_SHORT_FRAC_PX); px -= 0.5) {
                var s = px / fpx, gap = i % 2 ? 0 : 0.25; // [EN] z odstępem licznik z drugiej linijki nie wchodzi na pierwszą
                if (W / w >= s) return { n: 1, h: 0, min: s, H: H, gap: 0 };
                if (_fxLayoutAt(base, w, W, s, s, gap, 2) == null) continue;
                var h = _fxHigh(base) * s;
                _fxUnbreak(base);
                if (h + 6 <= H) return { n: 2, h: h, min: s, H: H, gap: gap };
            }
            return null;
        }
        function _fitCalcFormula() { // [EN] A1: pełna szerokość obszaru zapisu; za długie: 0,8×, dwie linijki, na końcu przewijanie w bok
            if (!calcFormula || calcFormula.hidden) return;
            var ink = calcFormula.firstElementChild, base = ink.querySelector('.ML__base');
            var free = calcFormula.clientWidth, H = calcFormula.clientHeight;
            if (!base || !ink.offsetWidth || !free || !H) return;
            if (base.querySelector('.fx-br')) _fxUnbreak(base); // [EN] pomiar zawsze na jednej linijce
            var w = ink.offsetWidth, h = ink.offsetHeight;
            var fpx = parseFloat(getComputedStyle(ink).fontSize) || 20, minW = Math.min(1, FX_MIN_PX / fpx), W = Math.max(1, free - 16);
            // [EN] okienko-duch po „·” jest szersze od cyfry, która je zastąpi — liczone jak cyfra, żeby „12·□” i „12·4” miały ten sam układ
            var ghost = base.querySelector('.calc-slot--ghost');
            if (ghost && W / w < 1) w -= Math.max(0, ghost.offsetWidth - 0.5 * fpx);
            // [EN] wysoki wzór (piętrowy ułamek, lim/∫ z ułamkiem; wyżej niż 2em przed skalą) dostaje miejsce jak klamra: wynik ×0,75 (fx-rows).
            //      Naturalna wysokość nie zależy od fx-rows, więc bez pętli; zwykły ułamek (1,84em) zostaje jak był
            var brace = (_fxLatex || '').indexOf('calc-brace') >= 0;
            var rowsDisp = calcFormula.closest('.calc-display'), tight = !brace && W / w < FX_LINE_SHRINK ? _fxTight(base, w, W, minW) : null;
            // [EN] licznikowi brakuje odrobiny do dwóch linijek: lekko mniejsze znaki zamiast przewijania. Tylko sam ułamek: znaki obok niego nie schodzą poniżej FX_MIN_PX
            var frac = base.querySelector('.ML__mfrac'), ink0 = function (e) { return e.textContent.replace(/[\s\u200b]/g, ''); };
            if (!tight && !brace && W / w < FX_LINE_SHRINK && frac && ink0(frac) === ink0(base)) tight = _fxTight(base, w, W, Math.min(1, FX_FRAC_MIN_PX / fpx));
            var short = !brace && W / w < minW ? _fxShort(base, w, W, fpx, rowsDisp) : null;
            if (short) { minW = short.min; tight = short.n === 2 ? short : null; }
            // [EN] złamany ułamek wyższy niż trzy zwykłe linijki też jest wysokim wzorem
            var rowsWas = !!rowsDisp && rowsDisp.classList.contains('fx-rows'), rowsTall = !(brace || h > 2 * fpx) && !!tight && (!!short || tight.h > 2.6 * fpx), rowsOn = brace || h > 2 * fpx || rowsTall;
            var setRows = function (on) { if (rowsDisp && rowsDisp.classList.contains('fx-rows') !== on) { rowsDisp.classList.toggle('fx-rows', on); return true; } return false; };
            if (setRows(rowsOn) && rowsTall) H = calcFormula.clientHeight;
            if (short) H = Math.max(H, short.H); // [EN] wynik zmaleje w najbliższej klatce
            // [EN] Szerokie wzory trzymają podłogę FX_MIN_PX i przewijają się w bok; wysokie podwójne ułamki ((1/2)/(3/4)) mogą zejść do 0,34×, żeby nie ścinało góry/dołu
            //      Odstępy 16 px (6 px lewy na kreskę na poz. 0 + 10 px prawy) i 6 px pion (3 px góra/dół na poświatę aktywnego klocka)
            var sW = Math.max(minW, Math.min(1, W / w));
            var oneS = function () { return Math.min(sW, Math.max(0.34, Math.min(1, Math.max(1, H - 6) / h, rowsOn ? _fxObstacleScale(rowsDisp, w, h) : 1))); };
            var s = oneS();
            var two = tight ? _fxTwoLines(base, tight, w, W, H, rowsDisp, rowsOn, h * s) : null, need2 = two ? two.need : 0;
            // [EN] złamany ułamek nie wszedł nawet z miejscem oddanym przez wynik: zostaje jedna linijka, więc wynik wraca do pełnej wielkości.
            //      Zawsze liczone od układu z fx-rows, więc bez skakania tam i z powrotem
            if (rowsTall && !two.s) { rowsOn = false; setRows(false); H = calcFormula.clientHeight; s = oneS(); }
            if (rowsOn !== rowsWas) requestAnimationFrame(fitCalcDisplay);
            ink._fxNeed = need2 || h * sW; // [EN] miejsce, które rysowany wynik zostawia zapisowi (js/calc-display-fit.js); nie zależy od H, więc bez pętli
            if (ink._fxNeed2 !== need2) { ink._fxNeed2 = need2; if (rowsDisp && rowsDisp.classList.contains('has-draw')) requestAnimationFrame(fitCalcDisplay); }
            if (two && !two.s) two = null;
            if (two) { s = two.s; w = two.w; }
            var layout = two ? two.key : '1', moved = ink._fxLayout !== layout || (!!two && ink._fxFitGen !== ink._fxGen), turned = moved && ink._fxFitGen === ink._fxGen && !!ink._fxLayout, glide = false;
            if (turned && window.MATM0_FORMULA_FLOW) window.MATM0_FORMULA_FLOW.fadeIn(ink); // [EN] ten sam zapis, inne miejsce (obrót, wynik na dwie linie)
            ink._fxLayout = layout;
            ink._fxLines = two ? 2 : 1; // [EN] 2 = złamane (także na trzy)
            if (ink._fxScale !== s) {
                var s0 = ink._fxScale, from = ink.style.transform;
                ink._fxScale = s; moved = true;
                // [EN] Bezpośredni transform + nie-dziedziczone @property --fx-scale: 0 RecalcStyle na 50–96 dzieciach MathLive
                ink.style.setProperty('--fx-scale', String(s));
                ink.style.transform = s === 1 ? 'scale(1)' : ('scale(' + s + ')');
                // [EN] ten sam rysunek, mniej miejsca (pojawił się wynik): skala dojeżdża zamiast skoku; nowy rysunek animuje FormulaFlow
                glide = !!s0 && !turned && ink._fxFitGen === ink._fxGen && typeof ink.animate === 'function' && !(_reduceMotion && _reduceMotion.matches);
                if (glide) ink.animate([{ transform: from }, { transform: ink.style.transform }], { duration: 280, easing: 'cubic-bezier(0.25, 0.1, 0.25, 1)' }).onfinish = _syncCalcDrawn;
            }
            // [EN] kursor stanął przed zmianą układu (_syncCalcDrawn): po każdej zmianie skali, liczby linijek albo miejsca złamania stawiamy go
            //      od nowa; także w nowym rysunku o tym samym układzie (to samo działanie wklejone drugi raz). Bez tego po „=” zostawał w środku liczby, a po obrocie telefonu poza ekranem (ta sama skala, inne linijki)
            if (moved && !glide) { var crS = calcFormula.querySelector('.calc-caret'); if (crS && !crS.hidden) _placeCalcCaret(true); }
            ink._fxFitGen = ink._fxGen;
            // [EN] 6 px z lewej + 10 px na kreskę z prawej — tyle samo co w sW: dopasowany wzór nie wystaje ani o piksel, więc pole
            //      nie przewija się przy każdym znaku i nie miga mgłą (iPhone gubił wtedy cały rysunek na czas animacji, nagranie 2026-12-13)
            var restW = Math.floor(w * s) + 16, nextInkW = restW + 'px';
            if (calcFormula._fxInkW !== nextInkW) {
                calcFormula._fxInkW = nextInkW;
                calcFormula.style.setProperty('--fx-ink-w', nextInkW); // [EN] szerokość do przewijania + miejsce na kreskę za wzorem (bez 4 px skoku)
            }
            calcFormula._fxOver = Math.max(0, restW - free);
            // [EN] wzór mieści się w polu → zawsze od lewej. Kawałki w trakcie animacji FormulaFlow chwilowo wystają za pole i reguła
            //      „kreska 16 px od krawędzi” przewijała wtedy o kilka px przy każdym znaku (mgła włącz/wyłącz, iPhone gubił rysunek)
            if (!calcFormula._fxOver) { if (calcFormula.scrollLeft) calcFormula.scrollLeft = 0; _fxFog(); return; }
            // [EN] widoczne miejsce pisania: aktywne okienko □, a bez niego koniec zapisu
            var slot = calcFormula.querySelector('.calc-slot--active');
            if (!slot) { var cr = calcFormula.querySelector('.calc-caret'); if (cr && !cr.hidden) _placeCalcCaret(true); slot = cr && !cr.hidden ? cr : null; }
            if (!slot) { calcFormula.scrollLeft = calcFormula.scrollWidth; _fxFog(); return; }
            var fr = calcFormula.getBoundingClientRect(), sr = slot.getBoundingClientRect(), pad = 16;
            if (sr.left < fr.left + pad) calcFormula.scrollLeft += sr.left - fr.left - pad;
            else if (sr.right > fr.right - pad) calcFormula.scrollLeft += sr.right - fr.right + pad;
            _fxFog();
        }
        // [EN] mgła pola wzoru ze spoczętego układu (_fxOver z dopasowania), nie z chwilowych pomiarów: w trakcie animacji kawałki
        //      i kreska wystają za pole, a js/scroll-fade.js zapalał wtedy mgłę i zostawiał ją do następnej zmiany (pole ma data-no-fade)
        function _fxFog() {
            var over = calcFormula._fxOver || 0, sl = calcFormula.scrollLeft;
            calcFormula.classList.toggle('can-scroll-start', over > 2 && sl > 2);
            calcFormula.classList.toggle('can-scroll-end', over > 2 && over - sl > 2);
        }
        if (calcFormula) calcFormula.addEventListener('scroll', _fxFog, { passive: true });
        // [EN] Domknięcie dopisane do urwanego zapisu (tailToLatex) przygaszone jak okienko-duch — rysunek nie udaje niewpisanego „)”.
        //      Grupa kończąca się na nim (data-at …-koniec, od nawiasu albo wcześniej, np. abs(), sin()) i jej własny nawias na końcu.
        function _fxMarkGhostClose() {
            var ink = calcFormula.firstElementChild;
            ink.querySelectorAll('.calc-ghost-close').forEach(function (e) { e.classList.remove('calc-ghost-close'); });
            if (!_fxGhostClose) return;
            var groups = Array.prototype.filter.call(ink.querySelectorAll('[data-at]'), function (g) {
                return !g.hasAttribute('data-scope');
            }).map(function (g) {
                var r = g.getAttribute('data-at').split('-'); return { g: g, a: +r[0], b: +r[1] };
            });
            _fxGhostClose.split(',').forEach(function (key) {
                var k = key.split('-'), p = +k[0], end = +k[1];
                var cands = groups.filter(function (x) { return x.b === end && x.a <= p; }).sort(function (x, y) { return y.a - x.a; });
                for (var i = 0; i < cands.length; i++) {
                    var g = cands[i].g, lr = g.closest('.ML__left-right');
                    if (!lr || lr.querySelector('[data-at]') !== g) { // [EN] nawias w grupie (|x−3|, sin(…)) — ostatni, który sięga końca grupy
                        var own = Array.prototype.filter.call(g.querySelectorAll('.ML__left-right'), function (l) { return l.parentElement.closest('[data-at]') === g; });
                        lr = own[own.length - 1];
                        var last = g.querySelectorAll('[data-at]');
                        if (lr && last.length && !lr.contains(last[last.length - 1])) lr = null;
                    }
                    var c = lr && lr.lastElementChild;
                    if (c && c.classList.contains('ML__close') && !c.classList.contains('ML__nulldelimiter')) { c.classList.add('calc-ghost-close'); break; }
                }
            });
        }
        function updateCalcFormula(raw) {
            if (!calcFormula) return;
            var FT = window.MATM0_FTREE, TEX = window.MATM0_TEX;
            var slotIdx = raw ? _fkActiveSlotIdx(raw) : -1;
            var ftSt = raw ? _ftSyncFromField() : null;
            var latex = null, tail = null, ftUse = false;
            var ftHasBlock = !!(ftSt && ftSt.tree.root.items.some(function(it) { return it.kind !== 'ch' && it.kind !== 'sym'; }));
            var ftDrawOk = ftHasBlock || !/^[a-zA-Z]+$|\s[a-zA-Z]+$/.test(String(raw || '').trim());
            if (ftSt && FT && !FT.isTreeEmpty(ftSt.tree) && _ftExact && ftDrawOk) {
                latex = FT.toLatex(ftSt.tree, null, { caret: false });
                ftUse = !!latex;
            }
            if (!latex) {
                latex = raw && TEX ? TEX.exprToLatex(raw, slotIdx, { at: true }) : null;
                if (!latex && ftSt && FT && !FT.isTreeEmpty(ftSt.tree) && ftDrawOk) {
                    // [EN] Niszowe wzory (np. 1 + lim …, d^10/dx^10): rysuje drzewo zamiast zrzutu do tekstu
                    latex = FT.toLatex(ftSt.tree, null, { caret: false });
                    ftUse = !!latex;
                }
                // [EN] Urwany zapis (x² −, √(12, (1+2)/(3, cos) zostaje rysunkiem po dokończeniu: okienko-duch □ i brakujące
                //      domknięcia — bez skoku tekst ↔ rysunek co znak, więc FormulaFlow animuje każde wpisanie
                tail = !latex && raw && TEX ? TEX.tailToLatex(raw, slotIdx) : null;
                if (tail) latex = tail.latex;
            }
            var gClose = tail ? tail.ghostClose.join() : '';
            // [EN] w trybie drzewa rysuje drzewo (tail = null), ale urwany zapis 2*(5+) nadal nie jest błędem — flaga wycisza „Nie rozumiem”
            _fxIsTail = !!tail || !!(ftUse && raw && TEX && TEX.tailToLatex(raw, slotIdx));
            _fxIsTree = ftUse;
            if (latex === _fxLatex) { // [EN] „)” albo ruch kursora w drzewie — ten sam rysunek, ale kursor i podpowiedź muszą się przeliczyć
                if (latex) { _fxRaw = raw; if (gClose !== _fxGhostClose) { _fxGhostClose = gClose; _fxMarkGhostClose(); } _syncCalcDrawn(); _placeInlineHint(); }
                return;
            }
            _fxLatex = latex;
            _fxGhostClose = gClose;
            // [EN] Etap klamry: wiersze z klamrą są wysokie — wynik oddaje im część swojego miejsca (_calcResultBaseFontPx), bez zmiany wysokości ekranika
            //      Wysoki wzór bez klamry włącza fx-rows w _fitCalcFormula (dopiero po pomiarze) — tu tylko klamra i puste pole, żeby nie migało przy każdym znaku
            var rowsDisp = calcFormula.closest('.calc-display'), rowsOn = !!latex && latex.indexOf('calc-brace') >= 0;
            if (rowsDisp && (rowsOn || !latex) && rowsDisp.classList.contains('fx-rows') !== rowsOn) { rowsDisp.classList.toggle('fx-rows', rowsOn); requestAnimationFrame(fitCalcDisplay); }
            if (!latex) { calcFormula.hidden = true; _calcSyncFormulaA11y('', null); _syncCalcDrawn(); return; }
            _loadFormulaLib().then(function (ml) {
                if (_fxLatex !== latex) return; // [EN] spóźnione wczytanie — pole już ma inny wzór
                var FF = window.MATM0_FORMULA_FLOW, disp = calcFormula.closest('.calc-display');
                // [EN] FormulaFlow: tylko rysunek → rysunek (przejście tekst ↔ rysunek zostaje natychmiastowe)
                var ffSnap = FF && !calcFormula.hidden && disp && disp.classList.contains('is-drawn') ? FF.snapshot(calcFormula.firstElementChild, _fxRaw) : null;
                var lines0 = calcFormula.firstElementChild._fxLines, scale0 = calcFormula.firstElementChild._fxScale, sl0 = calcFormula.scrollLeft;
                calcFormula.firstElementChild.innerHTML = ml.convertLatexToMarkup(latex); // [EN] LaTeX z naszego drzewa (litery, liczby)
                calcFormula.firstElementChild._fxGen = (calcFormula.firstElementChild._fxGen || 0) + 1; // [EN] nowy rysunek: skalę od razu, ruch robi FormulaFlow
                _fxRaw = raw;
                calcFormula.classList.toggle('has-empty-slot', raw.indexOf('\u25A1') >= 0);
                calcFormula.hidden = false;
                // [EN] Zaznacz aktywną gałąź PRZED pierwszym odczytem geometrii (_syncCalcDrawn/_fitCalcFormula),
                //      żeby przeglądarka policzyła styl od razu jako podświetlony i nie puszczała 140 ms migania transparent → niebieski co cyfrę
                _calcSyncFormulaA11y(raw, ml);
                if (_calcDrawnMode()) {
                    if (_fxIsTree && _ftState && _ftExact) {
                        _calcMarkTreeSlot(calcFormula, _ftActiveEmptySlotId());
                        _calcMarkTreeScope(calcFormula, _ftActiveScopeSlotId());
                    } else {
                        var preFocused = document.activeElement === calcExpr;
                        var preSel = preFocused ? { start: calcExpr.selectionStart, end: calcExpr.selectionEnd } : _kbReadSel();
                        _calcMarkScope(calcFormula, _calcDesiredScope(raw, preSel));
                    }
                }
                _fxMarkGhostClose();
                if (!_fxObs && window.ResizeObserver) {
                    _fxObs = new ResizeObserver(_fitCalcFormula);
                    _fxObs.observe(calcFormula); _fxObs.observe(calcFormula.firstElementChild);
                    // [EN] przeszkody wysokiego wzoru (_fxObstacleScale): wynik i chipy zmieniają miejsce później niż rysunek
                    ['calcResult', 'calcResultDraw', 'calcLiveHint'].forEach(function (id) { var el = document.getElementById(id); if (el) _fxObs.observe(el); });
                }
                _syncCalcDrawn();
                _placeInlineHint(); // [EN] podpowiedź liczona przed narysowaniem stała na rysunku (wyścig przy pierwszym wczytaniu)
                if (document.fonts) document.fonts.ready.then(function () { _fitCalcFormula(); _placeInlineHint(); }); // [EN] czcionki KaTeX zmieniają rozmiar
                // [EN] start po pomiarach wyżej (ta sama kolejka mikrozadań, przed malowaniem): daszek √ i kreski gonią cyfry
                if (ffSnap) (document.fonts ? document.fonts.ready : Promise.resolve()).then(function () {
                    if (_fxLatex !== latex) return;
                    var ink = calcFormula.firstElementChild;
                    var two = lines0 === 2 || ink._fxLines === 2;
                    var fade = two && (ink._fxLines === lines0 ? ink._fxScale !== scale0 : calcFormula.scrollLeft !== sl0);
                    FF.play(ffSnap, ink, raw, { scale: ink._fxScale || 1, lines: two, fade: fade, onSettle: function () { _syncCalcDrawn(); _placeInlineHint(); } });
                });
            }).catch(function () { calcFormula.hidden = true; _fxLatex = null; _calcSyncFormulaA11y('', null); _syncCalcDrawn(); }); // [EN] offline bez cache — bez rysunku
        }
        // [EN] Rozgrzewka ścieżki pisania (pomiar scripts/perf 2026-12-11): pierwszy klawisz po starcie płacił 130–180 ms
        //      (WebKit) za wczytanie MathLive i czcionek KaTeX oraz pierwsze uruchomienie parsera i rysunku. Robimy to raz,
        //      w wolnej chwili: rachunki „na podgląd” (bez STATE.calc) i wzór w niewidocznej kopii .calc-formula obok
        //      prawdziwej — te same style i czcionki, bez wspólnego stanu z rysunkiem. Ktoś już pisze → nic (ścieżka ciepła).
        var _CALC_WARM_EXPRS = ['12+3', '1234567+', '(12+3)×4%', '√(2)+1/3×4^2', 'sin(30)+cos(60)'];
        function _warmCalcPath() {
            if (!calcFormula || !calcFormula.parentElement || !calcExpr || calcExpr.value) return;
            var TEX = window.MATM0_TEX;
            _CALC_WARM_EXPRS.forEach(function (e) {
                try { evalCalcExpression(e, { preview: true }); if (TEX) TEX.exprToLatex(e, -1, { at: true }); } catch (err) {}
            });
            var latex = TEX ? TEX.exprToLatex(_CALC_WARM_EXPRS[3], -1, { at: true }) : null;
            if (!latex) return;
            _loadFormulaLib().then(function (ml) {
                var warm = document.createElement('div');
                warm.className = 'calc-formula';
                warm.setAttribute('aria-hidden', 'true');
                warm.style.visibility = 'hidden';
                warm.innerHTML = '<span class="calc-formula-ink">' + ml.convertLatexToMarkup(latex) + '</span>';
                calcFormula.parentElement.appendChild(warm);
                void warm.offsetWidth; // [EN] układ teraz: czcionki KaTeX zaczynają się wczytywać
                (document.fonts ? document.fonts.ready : Promise.resolve()).then(function () { warm.remove(); });
            }).catch(function () {});
        }
        // Rozpisanie wyniku (PIT, pensja…) — tytuł „jak to zrozumiałem" + wiersze kwot.
        // Pokazujemy tylko, gdy silnik je dał; zwykłe działania zostają bez zmian.
        var _calcExplainKey = '';
        var _calcStepsExplain = null;
        var _stepsHistoryExpr = null;
        function _explainAmount(x, unit) {
            var v = Number(x);
            var u = unit === undefined ? 'zł' : String(unit || '');
            return (v < 0 ? '− ' : '') + formatMoneyNumber(Math.abs(v)) + (u ? ' ' + u : '');
        }
        // [EN] pasek pod wynikiem („Kroki” / „Rozpisz” / brak): na niskim telefonie zmniejsza wynik, więc zmiana paska = nowe dopasowanie
        function _setTipClass(disp, cls) {
            if (!disp) return;
            var was = disp.className;
            disp.classList.toggle('has-steps-tip', cls === 'has-steps-tip');
            disp.classList.toggle('has-breakdown-tip', cls === 'has-breakdown-tip');
            if (disp.className !== was) requestAnimationFrame(fitCalcDisplay);
        }
        function renderCalcExplain(explain) {
            if (!calcExplain) return;
            var key = explain ? JSON.stringify(explain) : '';
            if (key === _calcExplainKey) return;
            _calcExplainKey = key;
            _calcStepsExplain = explain && explain.steps ? explain : null;
            var disp = calcExplain.closest('.calc-display');
            var stepsNoteEl = disp ? disp.querySelector('#calcStepsNote') : null;
            if (stepsNoteEl) {
                var pNote = _calcStepsExplain && _calcStepsExplain.paramNote ? _calcStepsExplain.paramNote : '';
                stepsNoteEl.textContent = pNote;
                stepsNoteEl.hidden = !pNote;
            }
            if (calcExplainTip) {
                calcExplainTip.classList.toggle('is-steps', !!_calcStepsExplain);
                calcExplainTip.textContent = _calcStepsExplain ? 'Kroki' : (explain && explain.tip) || 'Rozpisz';
                calcExplainTip.setAttribute('aria-label', _calcStepsExplain ? 'Pokaż rozwiązanie krok po kroku' : (explain && explain.tip) || 'Rozpisz wynik');
            }
            if (_calcStepsExplain) { // [EN] kroki bywają długie — szuflada zamiast dymku
                calcExplain.hidden = true;
                calcExplain.textContent = '';
                if (calcExplainTip) { delete calcExplainTip.dataset.eq; calcExplainTip.hidden = false; }
                _setTipClass(disp, 'has-steps-tip');
                _scheduleAssistLayout(true);
                return;
            }
            var hasNumRows = !!(explain && explain.rows && explain.rows.length);
            var hasTextRows = !!(explain && explain.textRows && explain.textRows.length);
            if (!hasNumRows && !hasTextRows && !(explain && explain.color)) {
                calcExplain.hidden = true;
                calcExplain.textContent = '';
                if (calcExplainTip) { calcExplainTip.hidden = true; delete calcExplainTip.dataset.eq; }
                _setTipClass(disp, '');
                _scheduleAssistLayout(true);
                return;
            }
            _setTipClass(disp, 'has-breakdown-tip');
            if (hasTextRows || (explain && explain.color)) {
                var tRows = explain.textRows || [];
                if (calcExplainTip) {
                    calcExplainTip.dataset.eq = [explain.title || 'Szczegóły'].concat(tRows.map(function(row) {
                        return row[0] + ': ' + row[1];
                    })).join('/|');
                    calcExplainTip.dataset.hintClass = 'calc-eq';
                    calcExplainTip.hidden = false;
                }
                var fragT = document.createDocumentFragment();
                var headT = document.createElement('div');
                headT.className = 'calc-explain-title';
                if (explain.color && explain.color.type === 'swatch') {
                    var sw = document.createElement('span');
                    sw.className = 'calc-color-swatch';
                    sw.style.background = explain.color.css;
                    sw.setAttribute('aria-hidden', 'true');
                    headT.appendChild(sw);
                } else if (explain.color && explain.color.type === 'contrast') {
                    var chip = document.createElement('span');
                    chip.className = 'calc-color-contrast';
                    chip.style.color = explain.color.fg;
                    chip.style.background = explain.color.bg;
                    chip.textContent = 'Aa';
                    chip.setAttribute('aria-hidden', 'true');
                    headT.appendChild(chip);
                }
                headT.appendChild(document.createTextNode(explain.title || ''));
                fragT.appendChild(headT);
                if (tRows.length) {
                    var listT = document.createElement('dl');
                    listT.className = 'calc-explain-rows calc-explain-rows--text';
                    var canCopyColor = !!(explain && explain.color);
                    tRows.forEach(function(row) {
                        var dtT = document.createElement('dt');
                        dtT.textContent = row[0];
                        var ddT = document.createElement('dd');
                        var valStr = String(row[1]);
                        if (canCopyColor) {
                            var cBtn = document.createElement('button');
                            cBtn.type = 'button';
                            cBtn.className = 'calc-explain-copy';
                            cBtn.setAttribute('aria-label', 'Kopiuj ' + row[0] + ': ' + valStr);
                            cBtn.title = 'Kopiuj ' + row[0];
                            var cTxt = document.createElement('span');
                            cTxt.textContent = valStr;
                            cBtn.appendChild(cTxt);
                            cBtn.appendChild(_uiIcon('i-copy'));
                            cBtn.addEventListener('click', function(ev) {
                                ev.stopPropagation();
                                copyText(valStr).then(function() { _toastCopied(valStr); }).catch(function() {
                                    showToast('Nie udało się skopiować', 'error');
                                });
                            });
                            ddT.appendChild(cBtn);
                        } else {
                            ddT.textContent = valStr;
                        }
                        listT.appendChild(dtT);
                        listT.appendChild(ddT);
                    });
                    fragT.appendChild(listT);
                }
                calcExplain.textContent = '';
                calcExplain.appendChild(fragT);
                calcExplain.hidden = false;
                _scheduleAssistLayout(true);
                return;
            }
            // Telefon: ekranik nie ma miejsca na wiersze — przycisk „Rozpisz” obok wyniku
            // otwiera ten sam dymek co ≈ (cursor-hint, linie rozdzielone „/|”).
            var expUnit = explain.unit;
            if (calcExplainTip) {
                calcExplainTip.dataset.eq = [explain.title].concat(explain.rows.map(function(row) {
                    return row[0] + ': ' + _explainAmount(row[1], expUnit);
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
                explain.rows.forEach(function(row, ri) { numberFlow(oldDd[ri], _explainAmount(row[1], expUnit)); });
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
                numberFlow(dd, _explainAmount(row[1], expUnit));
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
        function _applyResultMarkupFromFit(prev, next, beforeMutate) { // [EN] zawsze diff+anim — finalize nie nadpisuje _setResultMarkup
            if (next === '' || next === prev) return;
            renderCalcResult(prev, next, beforeMutate);
        }
        var _flowBase = null; // [EN] wynik sprzed ostatniego toczenia (ponowny render po zawinięciu)
        var _flowLastReal = ''; // [EN] ostatni wynik inny niż „—”/„0” (baza toczenia po „—”)
        var _wasCalcLoading = false; // [EN] wyjście ze stanu .is-loading — bez ducha „Pobieram: …” nad nowym wynikiem
        function _calcResultSiblings() {
            // [EN] #calcExplainTip stoi już na stałe pod wynikiem po prawej (bez poziomego FLIP);
            //      w linii wyniku pływa tylko znak ≈ tuż przed liczbą.
            var arr = [];
            if (calcApprox) arr.push(calcApprox);
            if (!calcDoubtBtn.hidden) arr.push(calcDoubtBtn);
            return arr;
        }
        function renderCalcResult(prev, next, beforeMutate) {
            var isLoading = !!(calcResult && calcResult.classList.contains('is-loading'));
            var fromLoading = _wasCalcLoading;
            _wasCalcLoading = false;
            if (next === '') {
                if (typeof beforeMutate === 'function') beforeMutate();
                _setResultMarkup(calcResult, next);
                return;
            }
            if (next === prev) return; // [EN] drugi fit — nie kasuj świeżych spanów animacji
            var sibs = _calcResultSiblings();
            if (isLoading) { // [EN] napis ładowania: czysta podmiana (bez toczenia liter)
                _flowBase = null;
                _flowLastReal = (isLoading || next === '—' || next === '0') ? '' : next;
                if (isLoading || !_NF_BRIDGE || !_NF_BRIDGE.sync(calcResult, next, { animate: false, fractions: true, beforeMutate: beforeMutate })) {
                    if (typeof beforeMutate === 'function') beforeMutate();
                    _setResultMarkup(calcResult, next);
                }
                return;
            }
            // [EN] Komendy w trakcie pisania („dziś + 3 d…” → „—”): po powrocie wyniku toczymy od
            // ostatniego prawdziwego wyniku, a nie rysujemy wszystkiego od nowa.
            if (!fromLoading && prev === '—' && _flowLastReal) {
                var base = _flowLastReal;
                _flowLastReal = next;
                if (base.replace(/\s/g, '') === next.replace(/\s/g, '') && !(_NF_BRIDGE && _NF_BRIDGE.parseFraction && _NF_BRIDGE.parseFraction(next))) { if (typeof beforeMutate === 'function') beforeMutate(); calcResult.textContent = ''; _appendAnimatedDigits(calcResult, next); return; }
                var durFromDash = _NF_BRIDGE ? _NF_BRIDGE.sync(calcResult, next, { animate: true, prevText: base, siblings: sibs, fractions: true, beforeMutate: beforeMutate }) : 0;
                if (durFromDash) { _flowBase = base; _markResultAnim(durFromDash + 60); return; }
                if (typeof beforeMutate === 'function') beforeMutate();
                if (_renderFlow(calcResult, base, next)) { _flowBase = base; return; }
            }
            _flowLastReal = (next === '—') ? _flowLastReal : (next === '0' ? '' : next);
            var pFlow = prev.replace(/\s/g, ''), nFlow = next.replace(/\s/g, '');
            var prevNL = prev.indexOf('\n') >= 0, nextNL = next.indexOf('\n') >= 0;
            var exprFlat = calcExpr ? calcExpr.value.replace(/\s/g, '').replace(/\./g, ',') : '';
            var isFirstBare = !!(exprFlat && exprFlat === nFlow && (!pFlow || pFlow === '0'));
            if (pFlow === nFlow && prevNL === nextNL) {
                if (_flowBase !== null && _resultAnimActive()) return;
            } else {
                // [EN] tekst → liczba (x₁ = 2, x₂ = 3 → 6): bęben nie ma z czego toczyć — liczba wchodzi, stary napis gaśnie jako duch.
                //      Po stanie ładowania („Pobieram: …”) NIE tworzymy ducha, żeby napis ładowania nigdy nie nakładał się na wynik.
                var fromText = !!(_NF_BRIDGE && window.MATM0_TEXTFLOW && !fromLoading && !isFirstBare && pFlow && pFlow !== '0' &&
                    !calcResult.querySelector('number-flow') && !_NF_BRIDGE.parseData(prev));
                var leaveOld = fromText ? window.MATM0_TEXTFLOW.leave(calcResult) : null;
                var nfDur = _NF_BRIDGE ? _NF_BRIDGE.sync(calcResult, next, { animate: !isFirstBare, enterFirst: isFirstBare || fromText || fromLoading, prevText: fromLoading ? '' : prev, siblings: sibs, fractions: true, beforeMutate: beforeMutate }) : 0;
                if (nfDur && leaveOld) leaveOld(nfDur);
                if (nfDur) {
                    _flowBase = (isFirstBare || fromLoading) ? null : prev;
                    if (!isFirstBare) _markResultAnim(nfDur + 60);
                    return;
                }
                // [EN] Uproszczenie: w kalkulatorze poza oficjalnym <number-flow> NIE wracamy do starego _renderFlow
                //      (dla dat, tekstów, „—” — czysta podmiana + płynny przesuw „≈”, bez błędów zmniejszania fontu).
                var savedSibs = _NF_BRIDGE ? _NF_BRIDGE.captureSiblings(sibs) : null;
                _flowBase = null;
                if (fromLoading) {
                    if (typeof beforeMutate === 'function') beforeMutate();
                    _setResultMarkup(calcResult, next);
                    var reducedM = typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
                    if (!reducedM && typeof calcResult.animate === 'function') {
                        calcResult.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 160, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' });
                    }
                    if (savedSibs) _NF_BRIDGE.animateSiblings(savedSibs, calcResult);
                    return;
                }
                if (!nextNL && !prevNL) {
                    var TF = window.MATM0_TEXTFLOW;
                    if (TF && next.length <= 60) { // [EN] jak NumberFlow dla liter: wspólne części dojeżdżają, reszta gaśnie/wchodzi
                        var tfMs = _nfMs(calcResult);
                        TF.swap(calcResult, next, { build: _appendAnimatedDigits, beforeMutate: beforeMutate, ms: tfMs });
                        _markResultAnim(tfMs + 60);
                    } else {
                        if (typeof beforeMutate === 'function') beforeMutate();
                        _setResultMarkup(calcResult, next);
                    }
                    if (savedSibs) _NF_BRIDGE.animateSiblings(savedSibs, calcResult);
                    return;
                }
            }
            if (typeof beforeMutate === 'function') beforeMutate();
            _flowBase = null;
            if (nextNL && !prevNL) { // [EN] wrap 1→2 linie dla wyników nie-liczbowych (np. z „=”)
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
                // [EN] liveEval single-line format — nie zwijaj 2 wierszy przed fit; ale gdy fit już wybrał 1 linię (nowrap),
                //      „\n” musi zniknąć: przy nowrap staje się szeroką spacją, wynik wystaje i fit łamał go znów, co klatkę
                //      w nieskończoność (wynik tekstowy, np. reakcja „C₃H₈ + 5O₂ → 3CO₂ + 4H₂O” na 390 px)
                if (!nextNL && prevNL && pCore === nCore) {
                    if (((_calcFitState() && _calcFitState().wrapLines) || 1) > 1) return;
                    _setResultMarkup(calcResult, next);
                    return;
                }
                // [EN] samo złamanie 1→2 wiersz — animuj każdą cyfrę drugiej linii
                if (!prevNL && nextNL && pCore === nCore) {
                    var nlIdx = next.indexOf('\n');
                    calcResult.textContent = '';
                    _appendResultMarkup(calcResult, next.slice(0, nlIdx));
                    calcResult.appendChild(document.createTextNode('\n'));
                    _appendAnimatedDigits(calcResult, next.slice(nlIdx + 1));
                    return;
                }
                _setResultMarkup(calcResult, next);
                return;
            }
            var splitIdx = _formattedIdxForCoreCount(next, c);
            var prefix = next.slice(0, splitIdx);
            var suffix = next.slice(splitIdx);
            calcResult.textContent = '';
            _appendResultMarkup(calcResult, prefix);
            _appendAnimatedDigits(calcResult, suffix);
        }
        // *---------------------------------------------------------------------------------*
        var _equalsStepsOnce = false; // [EN] przytrzymanie „=” bez przesunięcia: jednorazowo kroki zamiast wyniku do pola
        var _equalsStepsKept = null; // [EN] { field, explain } — kroki zadania, którego wynik stoi w polu po „=”
        // [EN] Jedno miejsce czyszczenia stanu przejściowego kalkulatora (AC) — bez „duchów” poprzedniego działania.
        function resetCalcTransientState() {
            _clearCalcEvalState();
            STATE.calc.lastResult = null;
            STATE.calc.lastUnit = null;
            STATE.calc.ans = null;
            _calcTapText = false;
            _calcExitPos = -1;
            _equalsStepsOnce = false;
            _equalsStepsKept = null;
            _stepsHistoryExpr = null;
            var _fStR = _calcFitState();
            if (_fStR) _fStR.mathText = null;
            _calcIncompleteHint = null;
            clearTimeout(_holdTimer);
            _holdTimer = 0;
            _lastGoodText = '';
            _holdField = null;
            _holdDone = false;
            _calcHoldSkip = null;
            _flowBase = null;
            _flowLastReal = '';
            _wasCalcLoading = false;
            _calcHistNav.idx = -1;
            _calcHistNav.draft = '';
            _calcHistNav.shown = null;
        }
        function handleCalcAction(action) {
            if (_fkPop && _fkPop._doubt) _fkClosePop(); // [EN] „=” z klawiatury nie dotyka ekranu, a dymek mówi o tym, co było przed nim
            var expr = calcExpr.value;

            if ((action >= '0' && action <= '9') || action === '.') {
                _beginFreshCalcAfterEquals();
                expr = calcExpr.value;
                if (action >= '0' && action <= '9') {
                    var focusedD = document.activeElement === calcExpr;
                    var sd = focusedD && calcExpr.selectionStart != null ? calcExpr.selectionStart : calcExpr.value.length;
                    var ed = focusedD && calcExpr.selectionEnd != null ? calcExpr.selectionEnd : calcExpr.value.length;
                    var over = _calcExceededLimit(calcExpr.value, sd, ed, action);
                    if (over) { _calcLimitNotice(over); return; }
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
                _calcSmartBackspace(s, eb);
                liveEval();
                return;
            }

            if (action === 'AC') {
                var clearedExpr = calcExpr.value, clearedCarry = _carryNow(), clearedDoubt = _calcDoubt;
                var wasResult = STATE.calc.justEvaluated;
                var hasOsKb = document.activeElement === calcExpr && calcExpr.getAttribute('inputmode') !== 'none';
                if (clearedExpr) _calcEditRange(0, clearedExpr.length, '');
                if (!hasOsKb && !wasResult && clearedExpr.trim().length >= _CALC_AC_UNDO_MIN) {
                    showToast('Wyczyszczono działanie', '', {
                        action: 'Cofnij',
                        onAction: function() {
                            if (calcExpr.value) return; // użytkownik zaczął już nowe działanie
                            _calcCommitValue(clearedExpr, clearedExpr.length, clearedExpr.length, { carry: clearedCarry, doubt: clearedDoubt });
                            liveEval();
                        }
                    });
                }
                resetCalcTransientState();
                liveEval();
                if (calcExpr && ((typeof _calcSentence === 'function' && _calcSentence()) || !window.matchMedia || !window.matchMedia('(pointer: coarse)').matches)) {
                    try { calcExpr.focus({ preventScroll: true }); } catch (e) {}
                }
                return;
            }

            if (action === '+' || action === '−' || action === '×' || action === '÷') {
                STATE.calc.justEvaluated = false;
                _insertCalcExprText(action);
                return;
            }

            if (action === '=') {
                _calcTapText = false; _calcExitPos = -1;
                var res = _evalCalcField(expr), exprCarry = _carryNow(), doubt = _doubtNow();
                var putResult = function(text, carry) {
                    _calcCommitValue(text, text.length, text.length, { carry: carry, doubt: doubt && doubt.scan }); // [EN] wynik niepewnego odczytu jest tak samo niepewny
                    _keepPrevLine(expr, exprCarry, doubt);
                };
                if (!expr.trim()) return;
                // [EN] „=” nie czeka na przerwę w pisaniu: błąd albo brak wartości widać od razu (stan ekranika, showCalcScreen)
                _calcHoldSkip = expr;
                if (calcExpr.closest('.calc-display').classList.contains('is-stale')) liveEval();
                // [EN] Aktywny błąd obliczenia (div0, overflow, NaN): nie zapisuj błędu do historii i nie nadpisuj pola wyrażenia
                if (res.error) return;
                // [EN] audyt #79: „=” bez wartości (puste □, wyrażenie z x) już nie milczy
                if (res.value == null && res.text == null && res.kind !== 'steps') { _calcEqualsNoValue(expr); return; }
                res = _calcExactForm(expr, res) || res;
                _tagSteps(res, expr);
                // Nie twórz śmieciowego duplikatu historii przy kolejnym '=' na już zatwierdzonym wyniku.
                if (STATE.calc.justEvaluated) return;
                // [EN] Kroki: „=” daje wynik do pola (jak kalkulator) albo — z ustawieniem — od razu rozwiązanie.
                if (res.kind === 'steps' || (res.explain && res.explain.chem)) { // [EN] reakcja jak zadanie z krokami: „=” jej nie podmienia, historia bez „ = ” w środku
                    if (!res.explain) return;
                    if (_stepsHistoryExpr !== expr) { // historia dzieli wpis po „ = ”, więc znaki w środku bez spacji
                        var compactEq = function(t) { return String(t).replace(/\s*=\s*/g, '='); };
                        addHistory(compactEq(expr) + ' = ' + compactEq(res.text));
                        _stepsHistoryExpr = expr;
                    }
                    if (res.value !== null) _setAns(res.value, _ansRatio(res));
                    if (_equalsStepsOnce || (STATE.settings && STATE.settings.equalsOpensSteps)) { openStepsView(res.explain); return; }
                    // [EN] „=” jak w kalkulatorze (pomysł Mateusza 2026-11-28, v1.06.08): liczba trafia do pola i liczymy dalej;
                    //      kroki pod przyciskiem „Kroki”. Postać dokładna (1/e⁶), gdy silnik czyta ją z powrotem jako tę samą liczbę.
                    if (res.value === null || !isFinite(res.value)) { STATE.calc.justEvaluated = true; return; } // [EN] równanie, pochodna, ∞: zadanie zostaje
                    var back = _stepsResultToField(res);
                    _equalsStepsKept = { field: back, explain: res.explain };
                    putResult(back, _carryOf(back, res));
                    STATE.calc.justEvaluated = true;
                    STATE.calc._evalText = back;
                    STATE.calc._evalUnit = null;
                    STATE.calc._evalDisplayText = null;
                    liveEval();
                    return;
                }
                // Duża liczba całkowita (BigInt) — grouped text w polu (nie surowy bigStr)
                if (res.big) {
                    addHistory(expr + ' = ' + _histResultText(res), exprCarry, res);
                    _setAns(res.bigStr, _ansRatio(res));
                    var bigField = _calcFieldAfterEquals(expr, res, _calcEqualsExprText(res));
                    putResult(bigField, _carryKept(exprCarry, expr, bigField)); // [EN] za długi wynik zostawia w polu działanie
                    STATE.calc.justEvaluated = true;
                    STATE.calc._evalText = calcExpr.value;
                    STATE.calc._evalUnit = null;
                    STATE.calc._evalDisplayText = null;
                    liveEval();
                    return;
                }
                // Wynik daty/czasu / tekst — historia + wynik w polu gdy da się go sensownie wpisać
                if (res.text != null) {
                    addHistory(expr + ' = ' + res.text, exprCarry, res);
                    if (res.value !== null) _setAns(res.value, _ansRatio(res));
                    var rawResText = String(res.text).replace(/\n/g, ' ').trim();
                    var txtAns = _calcEqualsExprText(res);
                    if (txtAns) putResult(txtAns, _carryOf(txtAns, res));
                    STATE.calc.justEvaluated = true;
                    STATE.calc._evalText = calcExpr.value;
                    STATE.calc._evalUnit = null;
                    STATE.calc._evalDisplayText = (txtAns && txtAns === rawResText) ? rawResText : null;
                    liveEval();
                    return;
                }
                if (res.value !== null) {
                    var ansText = _calcFieldAfterEquals(expr, res, _calcEqualsExprText(res));
                    addHistory(expr + ' = ' + _histResultText(res), exprCarry, res);
                    _setAns(res.value, _ansRatio(res));
                    if (ansText) putResult(ansText, _isRoundedBig(res) ? _carryKept(exprCarry, expr, ansText) : _carryOf(ansText, res));
                    STATE.calc.justEvaluated = true;
                    STATE.calc._evalText = calcExpr.value;
                    STATE.calc._evalUnit = res.kind === 'physical' || res.kind === 'duration' ? res.unit : null;
                    STATE.calc._evalDisplayText = null;
                    liveEval();
                }
                return;
            }
        }

        // [EN] audyt #80: √50 → 5√2, 3/4+2/5 → 23/20 — postać dokładna z tego samego silnika co „uprość” (z krokami).
        //      Dalej idzie ścieżką kroków: „=” wstawia ją do pola (wynik pod spodem zostaje dziesiętny), przytrzymanie „=” — Kroki.
        //      Tylko pierwiastki i ułamki zwykłe bez liter i bez ułamków dziesiętnych (0,5 + 1/4 zostaje dziesiętne).
        function _calcExactForm(expr, res) {
            if (!res || res.kind !== 'number' || res.value == null || !isFinite(res.value) || Number.isInteger(res.value)) return null;
            if (!/[√∛∜/]|sqrt|root/.test(expr) || /\d[.,]\d/.test(expr) || /[a-zA-Ząćęłńóśźż]{2,}/.test(expr.replace(/sqrt|root/g, ''))) return null;
            var ex = null;
            try { ex = evalCalcExpression('uprość ' + expr); } catch (e) { return null; }
            if (!ex || ex.kind !== 'steps' || !ex.explain || ex.value == null || Math.abs(ex.value - res.value) > 1e-9 * (1 + Math.abs(res.value))) return null;
            return ex;
        }
        // [EN] audyt #79: „=”, które nie ma czego wstawić — puste □: kursor na pierwsze puste pole i szturchnięcie podpowiedzi;
        //      wyrażenie z x: najpierw „uprość” (sin²x + cos²x → 1), inaczej krótko, co można z nim zrobić
        function _calcEqualsNoValue(expr) {
            var FK = window.MATM0_FKEYS;
            if (FK && expr.indexOf(FK.SLOT) >= 0) {
                var nx = FK.nextSlot(expr, 0, 0, 1);
                if (nx) { try { calcExpr.setSelectionRange(nx.selStart, nx.selEnd); } catch (e) { /* pole bez zaznaczenia */ } _kbSyncSel(); _fkRefreshFormulaSlot(); _syncCalcDrawn(); }
                var pill = /** @type {HTMLElement|null} */ (document.querySelector('.calc-incomplete-hint'));
                if (pill) { pill.classList.remove('is-nudge'); void pill.offsetWidth; pill.classList.add('is-nudge'); }
                return;
            }
            var HINT = window.MATM0_HINT;
            if (HINT && typeof HINT.isFunctionOfX === 'function' && HINT.isFunctionOfX(expr)) {
                var simp = null;
                try { simp = evalCalcExpression('uprość ' + expr); } catch (e) { simp = null; }
                var flat = function (t) { return String(t || '').replace(/[⁰¹²³⁴⁵⁶⁷⁸⁹]/g, function (c) { return String('⁰¹²³⁴⁵⁶⁷⁸⁹'.indexOf(c)); }).replace(/[^0-9a-ząćęłńóśźżπ]/gi, ''); };
                if (simp && simp.kind === 'steps' && simp.explain && simp.text && flat(simp.text) !== flat(expr)) {
                    var cmd = 'uprość ' + expr;
                    _calcCommitValue(cmd, cmd.length, cmd.length);
                    liveEval();
                    return;
                }
                showToast(HINT.functionDef(expr) ? 'To wzór funkcji, więc nie ma jednej wartości. Wybierz polecenie pod wzorem.'
                    : 'Wyrażenie z x nie ma jednej wartości. Dopisz „= 0”, żeby rozwiązać, albo wybierz polecenie pod wynikiem.', '');
            }
        }

        // [EN] Wynik kroków do pola: dokładny zapis, gdy parser daje z niego tę samą wartość; inaczej liczba dziesiętna.
        function _stepsResultToField(res) {
            var t = String(res.text || '').replace(/\n/g, ' ').trim();
            // [EN] równanie z jednym rozwiązaniem: do pola idzie sama wartość — „y = 2” czytało się jak przypisanie, „n = 2” nie (audyt #70)
            t = t.replace(/^[a-zA-Zα-ω][a-zA-Z0-9_α-ω]*\s*=\s*(?=[^=]+$)/, '');
            try {
                var r = t ? evalCalcExpression(t) : null;
                if (r && r.value !== null && Math.abs(r.value - res.value) <= 1e-9 * (1 + Math.abs(res.value))) return t;
            } catch (e) { /* [EN] nieczytelny zapis — liczba dziesiętna */ }
            return _calcEqualsExprText({ value: res.value, unit: null, text: null, kind: 'number' }) || String(res.value);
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
            var left = Math.min(Math.max(8, x), window.innerWidth - rect.width - 8);
            var top = Math.min(Math.max(8, y), window.innerHeight - rect.height - 8);
            var ox = Math.max(8, Math.min(rect.width - 8, Math.round(x - left)));
            var oy = Math.max(8, Math.min(rect.height - 8, Math.round(y - top)));
            _itemMenu.style.setProperty('--pop-origin', ox + 'px ' + oy + 'px');
            _itemMenu.style.left = left + 'px';
            _itemMenu.style.top = top + 'px';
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
        if (calcCopyBtn) {
            calcCopyBtn.addEventListener('click', copyCurrentCalcResult);
            calcCopyBtn.addEventListener('contextmenu', function(e) {
                var fm = _calcCopyFormatsNow() || {};
                e.preventDefault();
                _showCalcCopyMenu(e.clientX, e.clientY, fm);
            });
        }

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
            var it = { text: (item && item.text) || '', pinned: !!(item && item.pinned), ts: ts };
            var part = _splitHistEntry(it.text), c = _CARRY.load(item && item.carry, part.expr), out = _CARRY.load(item && item.out, part.result);
            if (c) it.carry = c;
            if (out) it.out = out; // [EN] pełna wartość wyniku z chwili liczenia — ans, kurs i stałe mogły się potem zmienić
            return it;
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
            /** @type {Intl.DateTimeFormatOptions} */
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
        function _prettyExpr(s) { var FT = window.MATM0_FTREE; return FT ? FT.prettyExpr(s) : s; } // [EN] tylko do pokazania; w polu, we wpisie, przy kopiowaniu i w notatce zostaje pełny zapis
        function _ansOf(res) { return res.big ? res.bigStr : res.value; }
        function _historyReusableText(resultPart, exprPart, item) {
            var cands = [], exprCarry = item.carry || null;
            function add(t) {
                t = String(t == null ? '' : t).trim();
                if (t && cands.indexOf(t) === -1) cands.push(t);
            }
            // Najpierw SUROWY tekst wyniku - silnik umie go odczytac, a w polu
            // wyglada tak, jak w historii („30.1.2026 (piatek)", nie „30.1.2026(piatek)").
            // [EN] wynik za długi na pole albo przybliżony („≈”): licz dalej na samym działaniu, nie na uciętych cyfrach
            var resTxt = String(resultPart || '').trim();
            if (exprPart && (resTxt.length > CALC_MAX_EXPR_CHARS || resTxt.charAt(0) === '≈')) {
                var resH = _evalWithCarry(exprCarry, exprPart, { preview: true });
                var again = _calcFieldAfterEquals(exprPart, resH, null, exprCarry);
                return { text: again, isResult: true, ans: _ansOf(resH), ansRatio: _ansRatio(resH), carry: _carryKept(exprCarry, exprPart, again) };
            }
            add(resultPart);
            add(String(resultPart || '').replace(/\s*\([^)]*\)\s*$/, '')); // bez opisu w nawiasie
            add(normalizeNumberText(resultPart).replace(/\u00b2/g, '2').replace(/\u00b3/g, '3'));
            for (var i = 0; i < cands.length; i++) {
                try {
                    var r = evalCalcExpression(cands[i], { preview: true });
                    if (r && !r.pendingFx && (r.value !== null || r.text != null || r.big)) {
                        var c = _CARRY.load(item.out, cands[i]);
                        return { text: cands[i], isResult: true, ans: c ? _CARRY.value(c) : _ansOf(r), ansRatio: c ? c.ratio || null : _ansRatio(r), carry: c };
                    }
                } catch (e) { /* próbuj następnego kandydata */ }
            }
            return exprPart ? { text: exprPart, isResult: false } : null;
        }
        // [EN] do notatki idzie pełna liczba — tam nie ma „wartości pod spodem”, a wynik ma wyjść ten sam co w historii
        function _histFullExpr(item) { return _CARRY.apply(item.carry || null, _splitHistEntry(item.text).expr); }
        // Powtórka tego samego działania nie dubluje wpisu: nieprzypięty wraca na górę,
        // przypięty zostaje na swoim miejscu (tylko odświeża czas).
        function addHistory(entry, carry, res) { // [EN] carry — pełna wartość liczby z działania, które zaczęło się od wyniku; res — policzony wynik
            var now = Date.now();
            var dup = null, fresh = _histNormalize({ text: entry, pinned: false, ts: now, carry: carry, out: res ? _carryOf(_splitHistEntry(entry).result, res) : null });
            STATE.history.forEach(function(it) { if (!dup && it.text === entry) dup = it; });
            if (dup && dup.pinned) {
                dup.ts = now;
                dup.carry = fresh.carry; dup.out = fresh.out; // [EN] te same cyfry mogły powstać z innej liczby — ważne ostatnie liczenie
            } else {
                if (dup) STATE.history.splice(STATE.history.indexOf(dup), 1);
                STATE.history.unshift(fresh);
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

        // P3: wynik dłuższy niż HIST_LONG_DIGITS cyfr w jednej linii („≈ 1,071509 · 10³⁰¹”, pod spodem „302 cyfry”). Pełna liczba
        // zostaje w item.text, więc kopiowanie i szukanie widzą wszystkie cyfry.
        var HIST_LONG_DIGITS = 30;
        function _fillHistResult(el, resultPart, withCount) {
            var sci = _NUMERIC.bigToSci(resultPart.replace(/^≈\s*/, ''), HIST_LONG_DIGITS + 1);
            el.textContent = sci ? '≈ ' + sci.text : resultPart;
            if (!sci) return;
            el.classList.add('is-sci');
            if (!withCount) return;
            var n = sci.digits, few = n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 12 || n % 100 > 14);
            var small = document.createElement('small');
            small.textContent = ' ' + n + (few ? ' cyfry' : ' cyfr');
            el.appendChild(small);
        }

        function renderHistory() {
            if (typeof renderCalcTape === 'function') renderCalcTape();
            numberFlow(historyCount, STATE.history.length > 99 ? '99+' : String(STATE.history.length));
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
            if (q) ordered = ordered.filter(function(it) { return _plFold(it.text).indexOf(q) !== -1 || _plFold(_prettyExpr(it.text)).indexOf(q) !== -1; });
            if (ordered.length === 0) {
                historyList.appendChild(_histEmptyState('i-search', 'Brak wyników dla „' + _historyQuery + '”'));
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
                var li = /** @type {HTMLLIElement & {_swipeHandled?: boolean, _swipeJustOpened?: number}} */ (document.createElement('li'));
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
                spanExpr.textContent = _prettyExpr(exprPart);
                var spanResult = document.createElement('span');
                spanResult.className = 'result';
                _fillHistResult(spanResult, resultPart, true);
                // [EN] Wiersz historii ma DWIE polowy i kazda robi co innego:
                // dotkniesz dzialania - wraca to, co bylo WPISANE (mozna poprawic i policzyc
                // jeszcze raz); dotkniesz wyniku - wraca WYNIK (liczysz dalej).
                // Wczesniej caly wiersz dawal tylko wynik i nie dalo sie odzyskac wejscia.
                if (exprPart) {
                    spanExpr.setAttribute('data-hint', 'Wróć do tego działania');
                    spanExpr.setAttribute('role', 'button');
                    spanExpr.setAttribute('tabindex', '0');
                    spanExpr.setAttribute('aria-label', 'Przywróć działanie: ' + spanExpr.textContent);
                }
                if (resultPart) {
                    spanResult.setAttribute('data-hint', 'Licz dalej na tym wyniku');
                    spanResult.setAttribute('role', 'button');
                    spanResult.setAttribute('tabindex', '0');
                    spanResult.setAttribute('aria-label', 'Użyj wyniku: ' + spanResult.textContent);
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
                    appendToNotepad(_histFullExpr(item).trim(), { open: true, focus: true });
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
                    var onExpr = !!(e && e.target && (/** @type {Element} */ (e.target)).closest('.expr'));
                    var reuse = _reuseHistoryPart(exprPart, resultPart, onExpr, item);
                    if (reuse) {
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
                    var half = /** @type {HTMLElement|null} */ ((/** @type {Element} */ (e.target)).closest('.expr, .result'));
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
            var startX = 0, startY = 0, lastX = 0, lastT = 0, velX = 0, dragging = false, decided = false, horizontal = false, curX = 0;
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
                startX = lastX = e.clientX; startY = e.clientY; lastT = performance.now(); velX = 0;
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
                var now = performance.now();
                var dt = now - lastT;
                if (dt > 0) velX = (e.clientX - lastX) / dt;
                lastX = e.clientX; lastT = now;
                var base = li.classList.contains('swiped') ? _HIST_SWIPE_OPEN : 0;
                var x = base + dx;
                if (x > 0) x = Math.min(18, x * 0.15);                  // delikatny rubber-band przy ciągnięciu w prawo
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
                if (curX <= _HIST_SWIPE_OPEN / 2 || (curX < -16 && velX < -0.45)) {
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
            if (typeof _stopGraphParamAnim === 'function') _stopGraphParamAnim();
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
        // [EN] Treść zamkniętej szuflady przestaje się rysować (content-visibility w CSS) dopiero, gdy szuflada dojedzie w dół.
        //      Wcześniej znikała w chwili zamknięcia, więc szybkie machnięcie pokazywało pustą kartę (Mateusz 2026-11-30).
        //      Jeden mechanizm dla każdej drogi zamykania (przycisk, Escape, tło, przeciągnięcie).
        function _drawerParkWhenClosed(drawer, openClass) {
            if (!drawer) return;
            var sync = function () { drawer.classList.toggle('drawer-parked', !document.body.classList.contains(openClass)); };
            sync();
            drawer.addEventListener('transitionend', function (e) { if (e.target === drawer && e.propertyName === 'transform') sync(); });
            drawer.addEventListener('transitioncancel', function (e) { if (e.target === drawer && e.propertyName === 'transform') sync(); });
        }
        _drawerParkWhenClosed(document.getElementById('historyDrawer'), 'history-open');
        _drawerParkWhenClosed(document.getElementById('commandHelpDrawer'), 'help-open');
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
                e.preventDefault();
                closeHistoryDrawer();
                e.stopImmediatePropagation();
                return;
            }
            if (e.key === 'Escape' && document.body.classList.contains('help-open')) {
                e.preventDefault();
                if (_stepsViewApi && _stepsViewApi.escape()) { e.stopImmediatePropagation(); return; } // [EN] otwarty dymek: Esc zamyka tylko dymek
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
           [EN] Graph UI / Geometry / Engineering Canvas — js/graph-ui.js (MATM0_GRAPH_UI)
           ============================================================ */
        var _graphUIApi = null;
        function _getGraphUI() {
            if (_graphUIApi) return _graphUIApi;
            if (!window.MATM0_GRAPH_UI || typeof window.MATM0_GRAPH_UI.create !== "function") return null;
            _graphUIApi = window.MATM0_GRAPH_UI.create({
                state: STATE,
                numeric: _NUMERIC,
                graphCommand: graphCommand,
                graphResult: graphResult,
                loadFormulaLib: function () { return _loadFormulaLib(); },
                smoothOrAuto: function () { return _smoothOrAuto(); },
                clearSwitchGraphTimer: function () { if (_switchGraphTimer) { clearTimeout(_switchGraphTimer); _switchGraphTimer = 0; } },
                calculatePegPositions: calculatePegPositions,
                compileGraphExpression: compileGraphExpression,
                formatNum: formatNum,
                formatRawNum: formatRawNum,
                getPlacementModeLabel: getPlacementModeLabel,
                getUnitLabel: getUnitLabel,
                hapticTap: hapticTap,
                isDarkTheme: isDarkTheme,
                normalizeNumberText: normalizeNumberText,
                parseSpacingList: parseSpacingList,
                recordRecentCommand: recordRecentCommand,
                setCommandError: setCommandError,
                showToast: showToast,
                stripFunctionPrefix: stripFunctionPrefix,
            });
            return _graphUIApi;
        }
        function refreshGraphThemeColors() { var g = _getGraphUI(); if (g) g.refreshThemeColors(); }
        function redrawGraphView() { var g = _getGraphUI(); if (g) g.redrawView(); }
        function updateGraph() { var g = _getGraphUI(); if (g) g.updateGraph(); }
        function updateGraphCmdBadge(raw) { var g = _getGraphUI(); if (g) g.updateCmdBadge(raw); }
        function parseGraphNumber(value, fallback) { var g = _getGraphUI(); return g ? g.parseGraphNumber(value, fallback) : fallback; }
        function resolveCommandConstants(cmd) { var g = _getGraphUI(); return g ? g.resolveCommandConstants(cmd) : cmd; }
        function looksLikeCommand(text) { var g = _getGraphUI(); return g ? g.looksLikeCommand(text) : false; }
        function parseCommandSeries(raw) { var g = _getGraphUI(); return g ? g.parseCommandSeries(raw) : []; }
        function _stopGraphParamAnim() { var g = _getGraphUI(); if (g) g.stopParamAnim(); }
        function exitGraphFs() { var g = _getGraphUI(); if (g) g.exitFs(); }
        function _splitCmdParts(s) { var g = _getGraphUI(); return g ? g.splitCmdParts(s) : []; }
        function _splitCmdRanges(s) { var g = _getGraphUI(); return g ? g.splitCmdRanges(s) : []; }

        /* ============================================================
           [EN] Warsztat + Kreator — wydzielony moduł js/warsztat.js (MATM0_WARSZTAT)
           ============================================================ */
        var _warsztatApi = null;
        function _getWarsztat() {
            if (_warsztatApi) return _warsztatApi;
            if (!window.MATM0_WARSZTAT || typeof window.MATM0_WARSZTAT.create !== 'function') return null;
            _warsztatApi = window.MATM0_WARSZTAT.create({
                state: STATE,
                normalizeNumberText: normalizeNumberText,
                formatLocaleNumber: formatLocaleNumber,
                formatMoneyNumber: formatMoneyNumber,
                formatNum: formatNum,
                formatRawNum: formatRawNum,
                parseSpacingList: parseSpacingList,
                calculatePegPositions: calculatePegPositions,
                showToast: showToast,
                toastCopied: _toastCopied,
                copyText: copyText,
                hapticTap: hapticTap,
                smoothOrAuto: _smoothOrAuto,
                appendToNotepad: appendToNotepad,
                evalNotepadLines: evalNotepadLines,
                evalCalcExpression: evalCalcExpression,
                applyKreatorCommand: function (cmd) {
                    if (graphCommand) {
                        graphCommand.value = cmd;
                        if (typeof updateGraphCmdBadge === 'function') updateGraphCmdBadge(cmd);
                    }
                    // [EN] Kreator żyje teraz w zakładce Warsztat — pokaż wynik na canvasie w Komendzie
                    switchTab('komenda');
                    updateGraph();
                    var canvas = $('#graphContainer');
                    if (canvas) canvas.scrollIntoView({ behavior: _smoothOrAuto(), block: 'nearest' });
                },
            });
            return _warsztatApi;
        }

        var _HELP_DRAWER_TITLES = { calculator: 'Instrukcja — kalkulator', notepad: 'Instrukcja — notatnik', komenda: 'Instrukcja — wykresy i komendy', graph: 'Instrukcja — wykresy i komendy' };

        function openCommandHelp() {
            _resetStepsDrawerContent(); // [EN] instrukcja, nie kroki (zamknięcie kroków przełącza treść dopiero po zjeździe)
            document.body.classList.add('help-open');
            if (commandHelpDrawer) void commandHelpDrawer.offsetHeight; // [EN] Chromium 149: zdejmuje content-visibility: hidden przed odczytami układu
            dialogOpened(commandHelpDrawer, commandHelpClose);
            if (commandHelpDrawer) commandHelpDrawer.setAttribute('aria-hidden', 'false');
            if (commandHelpTitle) commandHelpTitle.textContent = _HELP_DRAWER_TITLES[activeCommandTarget] || 'Instrukcja';

            document.querySelectorAll('.help-section').forEach(function(/** @type {HTMLElement} */ section) {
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
        // Ekran kroków: js/steps-view.js (jedyny renderer kroków). Tu tylko wejście: explain → Rozwiązanie → widok.
        function _stepsRich(el, ml, text) { return window.MATM0_STEPS_VIEW.rich(el, ml, text); } // [EN] zdania z $…$ (podręcznik)
        function _stepsEl(tag, cls, text) {
            var el = document.createElement(tag);
            el.className = cls;
            if (text != null) el.textContent = text;
            return el;
        }
        function _stepsScroller() { return stepsView && stepsView.closest('.command-help-content'); }
        var _stepsViewApi = stepsView && window.MATM0_STEPS_VIEW ? window.MATM0_STEPS_VIEW.create(stepsView, {
            loadMath: function () { return _loadFormulaLib(); },
            formulas: function () { return (window.MATM0_FORMULAS && window.MATM0_FORMULAS.FORMULAS) || {}; },
            onHandbook: function (id) { hbOpenFromSteps(id); },
            settings: function () { return STATE.settings; },
            save: function () { saveSettings(); },
            scroller: _stepsScroller
        }) : null;
        // Podręcznik (spec 2026-11-23-podrecznik-design.md): start → dział → hasło, stos do „Wróć”.
        // Dane i wyszukiwanie: MATM0_HANDBOOK (js/handbook.js); rysunki: ten sam MathLive co w krokach.
        var hbView = $('#hbView'), hbSearch = $('#hbSearch'), hbStatus = $('#hbStatus');
        var _hbStack = [{ view: 'home' }];
        var _hbRestored = false;
        var _hbFromSteps = null; // [EN] { list, scroll, expr, title } — kroki, do których wraca „Wróć do kroków”
        function _hbSaveLast() {
            try {
                var top = _hbStack[_hbStack.length - 1];
                if (!top || top.view === 'home') {
                    localStorage.removeItem(STORAGE_KEYS.handbookLast);
                    return;
                }
                if (top.view === 'entry' || top.view === 'chapter') {
                    localStorage.setItem(STORAGE_KEYS.handbookLast, JSON.stringify({ view: top.view, id: top.id }));
                }
            } catch (e) {}
        }
        function _hbRestoreLast() {
            _hbRestored = true;
            if (!window.MATM0_HANDBOOK) return;
            if (_hbStack.length > 1 || (hbSearch && hbSearch.value.trim())) return;
            var saved = null;
            try { saved = JSON.parse(localStorage.getItem(STORAGE_KEYS.handbookLast) || 'null'); } catch (e) {}
            if (!saved || !saved.id) return;
            if (saved.view === 'entry') {
                var g = window.MATM0_HANDBOOK.get(saved.id);
                if (g && g.entry) {
                    _hbStack = [{ view: 'home' }, { view: 'chapter', id: g.entry.dzial }, { view: 'entry', id: saved.id }];
                }
            } else if (saved.view === 'chapter') {
                var ch = window.MATM0_HANDBOOK.chapters().find(function (x) { return x.id === saved.id; });
                if (ch) _hbStack = [{ view: 'home' }, { view: 'chapter', id: saved.id }];
            }
        }
        function _hbResetHome() {
            _hbFromSteps = null;
            _hbStack = [{ view: 'home' }];
            if (hbSearch) hbSearch.value = '';
            _hbSaveLast();
            _hbRender('back');
        }
        function _hbBreadcrumbs(top) {
            if (!top || top.view === 'home' || !window.MATM0_HANDBOOK) return null;
            var nav = document.createElement('nav');
            nav.className = 'hb-crumbs';
            nav.setAttribute('aria-label', 'Ścieżka w podręczniku');
            var homeBtn = _hbButton('hb-crumb-btn', _hbResetHome);
            homeBtn.textContent = 'Wszystkie działy';
            nav.appendChild(homeBtn);
            function sep() {
                var s = _stepsEl('span', 'hb-crumb-sep', '›');
                s.setAttribute('aria-hidden', 'true');
                return s;
            }
            if (top.view === 'chapter') {
                var c = window.MATM0_HANDBOOK.chapters().find(function (x) { return x.id === top.id; });
                nav.appendChild(sep());
                var curC = _stepsEl('span', 'hb-crumb-cur', c ? c.name : '');
                curC.setAttribute('aria-current', 'page');
                nav.appendChild(curC);
                return nav;
            }
            if (top.view === 'entry') {
                var g = window.MATM0_HANDBOOK.get(top.id);
                if (!g) return null;
                var chObj = window.MATM0_HANDBOOK.chapters().find(function (x) { return x.id === g.entry.dzial; });
                if (chObj) {
                    nav.appendChild(sep());
                    var chBtn = _hbButton('hb-crumb-btn', function () {
                        _hbFromSteps = null;
                        _hbStack = [{ view: 'home' }, { view: 'chapter', id: chObj.id }];
                        _hbSaveLast();
                        _hbRender('back');
                    });
                    chBtn.textContent = chObj.name;
                    nav.appendChild(chBtn);
                }
                nav.appendChild(sep());
                var curE = _stepsEl('span', 'hb-crumb-cur', g.entry.name);
                curE.setAttribute('aria-current', 'page');
                nav.appendChild(curE);
                return nav;
            }
            return null;
        }
        var _hbMl; // [EN] undefined = jeszcze nie próbowano, null = brak biblioteki (offline bez cache)
        var _hbGen = 0;
        var _hbLevel = 'all'; // Audyt #60: filtr poziomu w Podręczniku ('all' | 'lp' | 'lr' | 'st')
        var _HB_LEVELS = { lp: 'liceum', lr: 'rozszerzenie', st: 'studia' };
        var _HB_LEVEL_FILTERS = [
            { id: 'all', label: 'Wszystkie' },
            { id: 'lp', label: 'Liceum' },
            { id: 'lr', label: 'Rozszerzenie' },
            { id: 'st', label: 'Studia' },
        ];
        function _hbEntriesFiltered(chapterId) {
            var all = window.MATM0_HANDBOOK.entries(chapterId);
            if (_hbLevel === 'all') return all;
            return all.filter(function (x) { return x.entry && x.entry.poziom === _hbLevel; });
        }
        function _hbFilterBar() {
            var bar = _stepsEl('div', 'hb-level-bar');
            bar.setAttribute('role', 'group');
            bar.setAttribute('aria-label', 'Filtruj poziom');
            _HB_LEVEL_FILTERS.forEach(function (lf) {
                var b = _hbButton('hb-level-chip', function () {
                    if (_hbLevel === lf.id) return;
                    _hbLevel = lf.id;
                    _hbRender(null);
                });
                b.dataset.level = lf.id;
                b.setAttribute('aria-pressed', _hbLevel === lf.id ? 'true' : 'false');
                b.textContent = lf.label;
                bar.appendChild(b);
            });
            return bar;
        }
        function _hbCount(n) { // [EN] 1 hasło, 2–4 hasła, 5+ haseł (12–14 haseł)
            var t = n % 10, h = n % 100;
            return n + (n === 1 ? ' hasło' : (t >= 2 && t <= 4 && (h < 12 || h > 14)) ? ' hasła' : ' haseł');
        }
        function _hbTex(el, ml, tex) {
            if (ml && window.MATM0_STEPS_VIEW && window.MATM0_STEPS_VIEW.renderTex) return window.MATM0_STEPS_VIEW.renderTex(el, ml, tex);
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
        function _hbEntryRow(id, entry, chapter, fromSearch) {
            var side = _stepsEl('span', 'hb-row-side', chapter || _HB_LEVELS[entry.poziom] || '');
            return _hbRow(entry.name, side, function () {
                if (fromSearch) {
                    var curTop = _hbStack[_hbStack.length - 1];
                    if (!curTop || curTop.view !== 'search' || curTop.query !== fromSearch) {
                        _hbStack.push({ view: 'search', query: fromSearch });
                    }
                }
                hbSearch.value = '';
                hbShow('entry', id, { push: true });
            });
        }
        function _hbBackLabel() {
            var prev = _hbStack[_hbStack.length - 2];
            if (!prev || prev.view === 'home') return 'Wszystkie działy';
            if (prev.view === 'search') return 'Wyniki: „' + prev.query + '”';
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
            var visibleCh = ch.map(function (c) {
                return { id: c.id, name: c.name, count: _hbEntriesFiltered(c.id).length };
            }).filter(function (c) { return c.count > 0; });
            var total = visibleCh.reduce(function (s, c) { return s + c.count; }, 0);
            box.appendChild(_stepsEl('h2', 'hb-title', 'Podręcznik'));
            box.appendChild(_stepsEl('p', 'hb-lead', _hbCount(total) + ' w ' + visibleCh.length + ' działach. Przy każdym przykład, który od razu policzysz krok po kroku.'));
            box.appendChild(_hbFilterBar());
            visibleCh.forEach(function (c) {
                list.appendChild(_hbRow(c.name, _stepsEl('span', 'hb-row-side', _hbCount(c.count)), function () { hbShow('chapter', c.id, { push: true }); }));
            });
            box.appendChild(list);
        }
        function _hbChapter(box, id) {
            var c = window.MATM0_HANDBOOK.chapters().find(function (x) { return x.id === id; });
            box.appendChild(_stepsEl('h2', 'hb-title', c ? c.name : ''));
            box.appendChild(_hbFilterBar());
            var entries = _hbEntriesFiltered(id);
            if (!entries.length) {
                var emp = _stepsEl('div', 'hb-empty-level');
                emp.appendChild(_stepsEl('p', '', 'W tym dziale nie ma haseł na wybranym poziomie.'));
                var rst = _hbButton('hb-level-chip', function () { _hbLevel = 'all'; _hbRender(null); });
                rst.textContent = 'Pokaż wszystkie poziomy';
                emp.appendChild(rst);
                box.appendChild(emp);
                return;
            }
            var list = _stepsEl('div', 'hb-list');
            entries.forEach(function (x) { list.appendChild(_hbEntryRow(x.id, x.entry)); });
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
            // Audyt #60: nawigacja Poprzednie / Następne w ramach bieżącego działu
            var sibs = _hbEntriesFiltered(f.dzial);
            if (!sibs.some(function (x) { return x.id === id; })) sibs = window.MATM0_HANDBOOK.entries(f.dzial);
            var sIdx = -1;
            for (var si = 0; si < sibs.length; si++) { if (sibs[si].id === id) { sIdx = si; break; } }
            if (sIdx >= 0 && sibs.length > 1) {
                var nav = document.createElement('nav');
                nav.className = 'hb-entry-nav';
                nav.setAttribute('aria-label', 'Sąsiednie hasła w dziale');
                if (sIdx > 0) {
                    var prevItem = sibs[sIdx - 1];
                    var prevBtn = _hbButton('hb-nav-btn hb-nav-prev', function () { hbShow('entry', prevItem.id, { push: false }); });
                    prevBtn.appendChild(_stepsEl('span', 'hb-nav-dir', '‹ Poprzednie'));
                    prevBtn.appendChild(_stepsEl('span', 'hb-nav-name', prevItem.entry.name));
                    nav.appendChild(prevBtn);
                }
                if (sIdx < sibs.length - 1) {
                    var nextItem = sibs[sIdx + 1];
                    var nextBtn = _hbButton('hb-nav-btn hb-nav-next', function () { hbShow('entry', nextItem.id, { push: false }); });
                    nextBtn.appendChild(_stepsEl('span', 'hb-nav-dir', 'Następne ›'));
                    nextBtn.appendChild(_stepsEl('span', 'hb-nav-name', nextItem.entry.name));
                    nav.appendChild(nextBtn);
                }
                box.appendChild(nav);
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
            hits.forEach(function (h) { list.appendChild(_hbEntryRow(h.id, h.entry, h.chapter, q)); });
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
                    var crumbs = _hbBreadcrumbs(top);
                    if (crumbs) box.appendChild(crumbs);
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
            _hbSaveLast();
            _hbRender('fwd');
        }
        function hbBack() {
            if (_hbStack[_hbStack.length - 1].fromSteps && _hbStepsValid()) { hbReturnToSteps(); return; }
            if (_hbStack.length < 2) return;
            _hbStack.pop();
            var top = _hbStack[_hbStack.length - 1];
            if (top && top.view === 'search') {
                _hbStack.pop();
                if (hbSearch) hbSearch.value = top.query;
            }
            _hbSaveLast();
            _hbRender('back');
        }
        function hbOpenFromSteps(id) { // [EN] „Więcej” w dymku: to samo hasło w podręczniku, kroki czekają na powrót
            var g = window.MATM0_HANDBOOK && window.MATM0_HANDBOOK.get(id);
            if (!g || !stepsView || !stepsView.firstChild) return;
            _hbRestored = true;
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
            if (hbView) hbView.textContent = '';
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
            var sr = stepsView.querySelector('.steps-item:has(> .steps-math.is-open) :is(.steps-rule-link, .steps-formula-sr)');
            if (sr) {
                sr.focus({ preventScroll: true });
                requestAnimationFrame(function () { sr.focus({ preventScroll: true }); }); // [EN] po klatce dialogOpened (fokus na ×)
            }
        }
        function hbTry(id) {
            var g = window.MATM0_HANDBOOK.get(id);
            if (!g || !calcExpr) return;
            _calcCommitValue(g.entry.try, g.entry.try.length, g.entry.try.length, { doubt: null });
            liveEval();
            switchTab('calculator');
            _syncBottomNav();
        }
        if (hbSearch) hbSearch.addEventListener('input', function () { _hbRender(null); });

        function openStepsView(explain) { // [EN] ta sama szuflada co ściąga: Esc, tło, × i przeciąganie już działają
            if (!stepsView || !commandHelpDrawer || !_stepsViewApi) return;
            _hbFromSteps = null; // [EN] nowe kroki: stara lista do „Wróć do kroków” już nieaktualna
            var T = window.MATM0_SOLUTION, task = explain.__task || {};
            // [EN] natywne rozwiązanie (np. liczby zespolone) albo reakcja chemiczna (js/chem-steps.js)
            var sol = explain.solution ? explain.solution
                : (explain.chem && window.MATM0_CHEM_STEPS ? window.MATM0_CHEM_STEPS.solution(task.zadanie || '') : null);
            if (!sol) {
                sol = window.MATM0_LEGACY.legacyToSolution(explain, { zadanie: task.zadanie || '', wynik: task.wynik, przybliżenie: task.przybliżenie });
                if (window.MATM0_METHODS) sol = window.MATM0_METHODS.mergeNative(sol, { zadanie: task.zadanie || '', tytuł: String(explain.title || '') }); // [EN] sposoby natywne (E2)
            }
            var opts = { rules: (window.MATM0_FORMULAS && window.MATM0_FORMULAS.FORMULAS) || {}, concepts: (window.MATM0_CONCEPTS || {}).CONCEPTS };
            // [EN] sposób z błędem walidatora pomijamy (spec 6.3) — nie wywraca widoku
            sol.sposoby = sol.sposoby.filter(function (sp) {
                var e = T.validateSolution(Object.assign({}, sol, { sposoby: [sp] }), opts);
                if (e.length && window.console) console.warn('kroki: pominięty sposób', sp.nazwa, e.slice(0, 3));
                return !e.length;
            });
            _stepsViewApi.show(sol);
            _showStepsDrawer(explain.title + ' krok po kroku');
            var sc = _stepsScroller();
            if (sc) sc.scrollTop = 0;
        }
        // [EN] zadanie i wynik do kroków (sprawdzenie, przybliżenie e/π) — dopinane tam, gdzie powstaje wynik
        function _tagSteps(res, expr) {
            if (res && res.explain && res.explain.steps) res.explain.__task = { zadanie: expr, wynik: res.text, przybliżenie: res.value };
        }
        var _stepsResetTimer = 0;
        function _resetStepsDrawerContent() { // [EN] kroki → ściąga; na zaparkowanej szufladzie (content-visibility: hidden) bez kosztu
            clearTimeout(_stepsResetTimer); _stepsResetTimer = 0;
            if (stepsView) stepsView.hidden = true;
            if (commandHelpDrawer) commandHelpDrawer.classList.remove('is-steps');
        }
        function _showStepsDrawer(title) {
            clearTimeout(_stepsResetTimer); _stepsResetTimer = 0; // [EN] ponowne otwarcie kroków w trakcie zjazdu — kroki zostają
            stepsView.hidden = false;
            commandHelpDrawer.classList.add('is-steps');
            if (commandHelpTitle) commandHelpTitle.textContent = title;
            if (commandHelpClose) commandHelpClose.setAttribute('aria-label', 'Zamknij kroki');
            document.body.classList.add('help-open');
            // [EN] Chromium 149: gdy tuż przed otwarciem zniknął bezpośredni element <body> (.calc-alt-pop) i mikrotask kroków
            //      czyta clientWidth wewnątrz szuflady schowanej przez content-visibility: hidden, silnik gubi przeliczenie
            //      stylów potomków <body> i szuflada zostaje poza ekranem. Odczyt zdejmuje blokadę przed mikrotaskiem.
            void commandHelpDrawer.offsetHeight;
            dialogOpened(commandHelpDrawer, commandHelpClose);
            commandHelpDrawer.setAttribute('aria-hidden', 'false');
        }

        function closeCommandHelp() {
            var wasOpen = document.body.classList.contains('help-open');
            document.body.classList.remove('help-open');
            // [EN] kroki zostają do końca zjazdu: przełączone od razu na ściągę (~2900 elementów) układały się i malowały
            //      w trakcie animacji zamykania (WebKit: przerwa ok. 120 ms, pomiar scripts/perf 2026-12-11)
            if (commandHelpDrawer && commandHelpDrawer.classList.contains('is-steps')) { clearTimeout(_stepsResetTimer); _stepsResetTimer = setTimeout(_resetStepsDrawerContent, 400); }
            else _resetStepsDrawerContent();
            if (commandHelpClose) commandHelpClose.setAttribute('aria-label', 'Zamknij instrukcję');
            if (commandHelpDrawer) {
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
                    { syntax: 'od A do B co S', command: 'od {A0} do {Af} co {S}', description: 'podział zakresu.', terms: ['od A do B co S'] },
                    { syntax: 'podziel L na N [od krańców]', command: 'podziel {L} na {N} od krańców', description: 'podział po polsku.', terms: ['podziel L na N'] },
                    { syntax: '@between / @edges / @centered', command: 'x={L}/{N} | @edges', description: 'tryby rozmieszczenia punktow.', terms: ['edges'] },
                    { syntax: 'm=A/B', command: 'x={L}/{N} | m={A}/{B}', description: 'margines start/koniec.', terms: ['m=A/B'] },
                    { syntax: '<-A / ->B', command: 'x={L}/{N} | <-{A} | ->{B}', description: 'marginesy strzalkami.', terms: ['<-A'] },
                    { syntax: 'ms=A / me=B', command: 'x={L}/{N} | ms={A} | me={B}', description: 'margines jednostronny.', terms: ['ms=A'] },
                    { syntax: 'origin=Z', command: 'x={L}/{N} | origin={O}', description: 'przesuniecie poczatku osi.', terms: ['origin=Z'] },
                    { syntax: 'x=D / y=D', command: 'y={Ly}/{Ny} | x={D}', description: 'przesuniecie serii na drugiej osi.', terms: ['x=D'] },
                    { syntax: 'r=P', command: 'x={L}/{N} | r={P}', description: 'promien punktu.', terms: ['r=P'] },
                    { syntax: 'u=mm', command: 'x={L}/{N} | u=mm', description: 'jednostka wyniku.', terms: ['u=mm'] },
                    { syntax: 'opis=T', command: 'x={L}/{N} | opis={T}', description: 'nazwa serii.', terms: ['opis=T'] },
                ],
                graph: [
                    { syntax: 'f(x)=wyrażenie', command: 'f(x)=x^2', description: 'funkcja matematyczna.', terms: ['f(x)='] },
                    { syntax: 'tg ctg sin cos tan sqrt cbrt abs log ln exp', command: 'f(x)=sqrt(abs(x))', description: 'funkcje wykresów.', terms: ['sqrt cbrt abs'] },
                    { syntax: 'y < … / x >= …', command: 'y <= x^2 - 1', description: 'nierówności i półpłaszczyzny.', terms: ['y <= x^2 - 1'] },
                    { syntax: '{a <= x <= b} / dla / gdy', command: 'sin(x) {0 <= x <= 2*pi}', description: 'dziedzina funkcji.', terms: ['{0 <= x <= 2*pi}'] },
                    { syntax: 'a*sin(b*x + c)', command: 'a*sin(b*x + c)', description: 'parametry z suwakami.', terms: ['a*sin(b*x + c)'] },
                    { syntax: 'pi / π / e / φ', command: 'f(x)=sin(pi*x)', description: 'stale matematyczne.', terms: ['pi'] },
                    { syntax: 'punkt=x;y', command: 'punkt={Xp};{Yp} | opis=A', description: 'punkt 2D.', terms: ['punkt=x;y'] },
                    { syntax: 'prostokąt=WxH / rect=WxH', command: 'prostokąt={W}x{H}', description: 'prostokat 2D.', terms: ['rect=WxH'] },
                    { syntax: 'okrąg=R / koło=R / circle=R', command: 'okrąg={R}', description: 'okrag.', terms: ['okrąg=R'] },
                    { syntax: 'wielokat=N;R', command: 'wielokat={Ns};{R}', description: 'wielokat foremny.', terms: ['wielokat=N;R'] },
                    { syntax: 'trojkat= / pitagoras=', command: 'pitagoras={a};{b}', description: 'trójkąt i pitagoras.', terms: ['pitagoras=a;b'] },
                    { syntax: 'ox=A / oy=B / z=H', command: 'rect={W}x{H} | ox={Ox} | oy={Oy}', description: 'przesuniecie geometrii.', terms: ['ox=A'] },
                    { syntax: 'siatka=WxH', command: 'siatka={W}x{H} | co={dx}x{dy}', description: 'siatka punktow.', terms: ['siatka=WxH'] },
                    { syntax: 'kamera=x;y | kąt=K | zasięg=Z', command: 'kamera={Xp};{Yp} | kąt={K} | zasięg={Zr}', description: 'pole widzenia 2D.', terms: ['kamera=x;y'] },
                    { syntax: ';;', command: 'f(x)=sin(x) ;; f(x)=cos(x)', description: 'wiele serii na wykresie.', terms: [';;'] },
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
                row.setAttribute('role', 'button');
                row.tabIndex = 0;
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
        var HELP_GROUPS = ['Podstawy', 'Procenty i pieniądze', 'Równania', 'Jednostki', 'Daty i czas', 'Liczby', 'Kolory', 'Online', 'Moje stałe'];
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
        var _helpView = 'start', _helpSecs = [], _helpSearchPinView = false;
        // [EN] Pasek chipów z widocznych instrukcji (kalkulator: działy; komenda: grupy; reszta: sekcja = chip).
        function buildHelpChips() {
            var bar = document.getElementById('helpChips');
            if (!bar) {
                var search = document.querySelector('.command-help-content .help-search');
                if (!search) return;
                bar = document.createElement('div');
                bar.id = 'helpChips';
                bar.className = 'help-chips';
                bar.setAttribute('role', 'group');
                bar.setAttribute('aria-label', 'Działy instrukcji');
                search.after(bar);
            }
            _helpSecs = [];
            var keys = [], labels = {}, seenTitle = {};
            document.querySelectorAll('.help-section').forEach(function(/** @type {HTMLElement} */ hs) {
                if (hs.style.display === 'none') return;
                var type = hs.getAttribute('data-help');
                hs.querySelectorAll(':scope > section').forEach(function(/** @type {HTMLElement} */ sec) {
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
            _helpSearchPinView = false;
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
                var inView = s.key === _helpView || (searching && !_helpSearchPinView), hits = 0;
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
            document.querySelectorAll('.help-start, .help-legend').forEach(function(/** @type {HTMLElement} */ el) { el.hidden = !startShown; });
            var bar = document.getElementById('helpChips');
            if (bar) bar.querySelectorAll('.help-chip').forEach(function(/** @type {HTMLElement} */ b) {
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
                var legend = null; // [EN] kalkulator: notka + legenda zwinięte w „Jak czytać instrukcję”
                if (helpType === 'calculator') {
                    legend = document.createElement('details');
                    legend.className = 'help-legend';
                    var sum = document.createElement('summary');
                    sum.textContent = 'Jak czytać instrukcję';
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
                missingTitle.textContent = 'Dodatkowe polecenia';
                missingSection.appendChild(missingTitle);
                var intro = document.createElement('p');
                intro.className = 'parser-gap-note';
                intro.textContent = 'Polecenia działające w zakładce „Wykresy i komendy”, poza główną listą powyżej.';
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

            if (helpSearch) helpSearch.addEventListener('input', function() { _helpSearchPinView = false; applyHelpView(); });

            /* ============================================================
               [EN] Command Help — Click To Apply
            ============================================================ */

            var helpContent = document.querySelector('.command-help-content');
            if (helpContent) helpContent.addEventListener('click', function(e) {
                var go = /** @type {HTMLElement|null} */ ((/** @type {Element} */ (e.target)).closest('[data-go]'));
                if (go && helpContent.contains(go)) {
                    _helpView = go.dataset.go;
                    if (go.classList.contains('help-card-title') || go.classList.contains('help-card-all')) {
                        if (helpSearch) helpSearch.value = '';
                        _helpSearchPinView = false;
                    } else {
                        _helpSearchPinView = !!(helpSearch && helpSearch.value.trim()) && _helpView !== 'start';
                    }
                    applyHelpView();
                    helpContent.scrollTop = 0;
                    return;
                }
                var item = (/** @type {Element} */ (e.target)).closest('.help-command');
                if (!item || !helpContent.contains(item)) return;
                (function() {

                    var command = item.getAttribute('data-command');

                    if (!command) return;

                    if (activeCommandTarget === 'komenda' || activeCommandTarget === 'graph') {

                        graphCommand.value = command;
                        if (typeof updateGraphCmdBadge === 'function') updateGraphCmdBadge(command);
                        updateGraph();

                    } else if (activeCommandTarget === 'calculator') {

                        _calcCommitValue(command, command.length, command.length, { doubt: null });
                        liveEval();
                        switchTab('calculator');

                    } else if (activeCommandTarget === 'notepad') {

                        var npHelp = _getNotepadUI();
                        if (npHelp) npHelp.insertTextFromHelp(command);

                    }

                    closeCommandHelp();

                    showToast('Wstawiono', 'success');

                })();

            });
            helpContent.addEventListener('keydown', function(/** @type {KeyboardEvent} */ e) {
                if (e.key !== 'Enter' && e.key !== ' ') return;
                var item = /** @type {HTMLElement|null} */ ((/** @type {Element} */ (e.target)).closest('.help-command[data-command]'));
                if (!item || !helpContent.contains(item)) return;
                e.preventDefault();
                item.click();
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
        var _keyBarH = 0, _keyBarWatchUntil = 0, _keyBarStableFrames = 0;
        function _placeCalcKeyBar(refreshH) {
            if (!calcKeyBar) return false;
            var floating = _calcSentence() && document.activeElement === calcExpr && _calcKeyboardOpen();
            calcKeyBar.classList.toggle('is-floating', floating);
            // Pływający pasek mieszka w <body>: przodek z transform (animacje paneli) robi z siebie
            // blok zawierający dla position:fixed i pasek lądował o wysokość nagłówka za nisko.
            if (floating && calcKeyBar.parentNode !== document.body) document.body.appendChild(calcKeyBar);
            if (!floating && _keyBarHome && calcKeyBar.parentNode === document.body) _keyBarHome.parentNode.insertBefore(calcKeyBar, _keyBarHome);
            if (!floating) {
                if (calcKeyBar.style.transform) calcKeyBar.style.transform = '';
                _keyBarTop = NaN;
                _keyBarH = 0;
                return false;
            }
            var vv = window.visualViewport;
            if (refreshH || !_keyBarH) _keyBarH = calcKeyBar.offsetHeight || 52;
            var top = vv ? vv.offsetTop + vv.height - _keyBarH : window.innerHeight - _keyBarH;
            if (top !== _keyBarTop) {
                _keyBarTop = top;
                _keyBarStableFrames = 0;
                calcKeyBar.style.transform = 'translate3d(0,' + Math.round(top) + 'px,0)';
            } else {
                _keyBarStableFrames++;
            }
            return true;
        }
        function _watchCalcKeyBar() {
            _keyBarFrame = 0;
            // [EN] Pilnuj wjazdu klawiatury max 420 ms (lub do 3 stałych klatek) zamiast nieskończonego rAF 60–120 Hz
            if (!_placeCalcKeyBar(false)) return;
            if (Date.now() < _keyBarWatchUntil && _keyBarStableFrames < 4) {
                _keyBarFrame = requestAnimationFrame(_watchCalcKeyBar);
            }
        }
        function _syncCalcKeyBar() {
            if (_keyBarFrame) { cancelAnimationFrame(_keyBarFrame); _keyBarFrame = 0; }
            _keyBarStableFrames = 0;
            _keyBarWatchUntil = Date.now() + 420;
            if (_placeCalcKeyBar(true)) _keyBarFrame = requestAnimationFrame(_watchCalcKeyBar);
        }
        function _syncCalcLayoutToggles() {
            var on = _calcSentence();
            document.querySelectorAll('.calc-layout-toggle').forEach(function(/** @type {HTMLElement} */ b) {
                var icon = on ? 'keypad' : 'text-cursor';
                var label = on ? 'Klawisze' : (b.classList.contains('calc-layout-toggle--tools') ? 'Zdanie' : 'Tryb zdania');
                b.innerHTML = '<svg class="ui-icon" aria-hidden="true"><use href="#i-' + icon + '"/></svg><span>' + label + '</span>';
                b.setAttribute('aria-pressed', on ? 'true' : 'false');
                b.setAttribute('aria-label', label);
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
        // klawiatura wjeżdża PO focusie — dopiero resize/scroll visualViewport mówi, że jest otwarta lub przesunięta
        if (window.visualViewport) {
            window.visualViewport.addEventListener('resize', function() { if (_calcSentence()) _syncCalcKeyBar(); });
            window.visualViewport.addEventListener('scroll', function() { if (_calcSentence()) _syncCalcKeyBar(); });
        }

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
        function _reuseHistoryPart(exprPart, resultPart, onExpr, item) {
            var reuse = (onExpr && exprPart) ? { text: exprPart, isResult: false } : _historyReusableText(resultPart, exprPart, item);
            if (!reuse) return false;
            _calcPrev = null; // [EN] inny wpis z tym samym wynikiem to już inne działanie
            _calcCommitValue(reuse.text, reuse.text.length, reuse.text.length, { carry: reuse.isResult ? reuse.carry : _CARRY.load(item.carry, reuse.text), doubt: null });
            STATE.calc.justEvaluated = !!reuse.isResult;
            if (reuse.isResult && reuse.ans != null) _setAns(reuse.ans, reuse.ansRatio); // [EN] z silnika: parseFloat(„1 267 650…”) dawał 1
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
                be.textContent = _prettyExpr(p.expr);
                be.setAttribute('aria-label', 'Wróć do działania: ' + be.textContent);
                be.addEventListener('click', function() { _reuseHistoryPart(p.expr, p.result, true, item); });
                var br = document.createElement('button');
                br.type = 'button';
                br.className = 'calc-tape-res';
                _fillHistResult(br, p.result, false);
                br.setAttribute('aria-label', 'Użyj wyniku: ' + br.textContent);
                br.addEventListener('click', function() { _reuseHistoryPart(p.expr, p.result, false, item); });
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
            var lines = recent.map(_histFullExpr).filter(Boolean);
            if (!lines.length) return;
            var d = new Date();
            var pad = function(n) { return (n < 10 ? '0' : '') + n; };
            // „# …” = nagłówek sekcji → nie liczy się (bez tego „12:58” w tytule dawało wynik „58”)
            var title = '# Obliczenia ' + d.getDate() + '.' + pad(d.getMonth() + 1) + ', ' + pad(d.getHours()) + ':' + pad(d.getMinutes());
            var npTape = _getNotepadUI();
            if (npTape) npTape.createAndOpenNote([title].concat(lines).join('\n'));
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
            var sub = /** @type {HTMLElement|null} */ (document.querySelector('.app-header .subtitle'));
            if (sub) {
                if (!sub.dataset.tagline) sub.dataset.tagline = sub.textContent;
                var names = { komenda: 'Wykresy i komendy', warsztat: 'Warsztat · przeliczniki', constants: 'Moje stałe · wartości i jednostki', podrecznik: 'Podręcznik · wzory i działy' };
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
                var target = it.getAttribute('data-tab');
                if (target === 'podrecznik' && STATE.activeTab === 'podrecznik' && !document.body.classList.contains('notepad-open')) {
                    _hbResetHome();
                    _syncBottomNav();
                    return;
                }
                if (document.body.classList.contains('notepad-open')) closeNotepad(); // Narzędzia z ekranu Notatek
                switchTab(target);
                _syncBottomNav();
            });
        }
        document.addEventListener('pointerdown', function(e) {
            if (!toolsSheet || toolsSheet.hidden) return;
            if ((/** @type {Element} */ (e.target)).closest('#toolsSheet, #bottomNav')) return;
            closeToolsSheet();
        }, true);
        document.addEventListener('keydown', function(e) { if (e.key === 'Escape') closeToolsSheet(); });
        // Klawiatura ekranowa otwarta → chowamy dolny pasek (zjadałby miejsce nad klawiaturą).
        // iOS: visualViewport kurczy się wiarygodnie (z poprawką na skalę vv.scale), a klawiatura
        // jest otwarta tylko przy fokusie w polu tekstowym; po „Gotowe” (focusout) lub schowaniu
        // bez focusout (SwiftKey) ponawiamy sprawdzenie po zakończeniu animacji (180/450/750 ms).
        // Android (resizes-content): śledzimy bazową wysokość ekranu w danej orientacji, więc gdy
        // ekran wróci do pełnej wysokości po schowaniu klawiatury bez blur, pasek wraca.
        var _kbIsIOS = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
        var _kbBaseW = window.innerWidth;
        var _kbBaseH = window.innerHeight;
        var _kbRecheckTimers = [];
        function _kbUpdateBaseHeight(layoutVvH) {
            var w = window.innerWidth;
            var h = Math.max(window.innerHeight || 0, layoutVvH || 0);
            if (Math.abs(w - _kbBaseW) > 40) {
                _kbBaseW = w;
                _kbBaseH = h;
            } else if (h > _kbBaseH) {
                _kbBaseH = h;
            }
        }
        function _kbIsTypingEl(ae) {
            if (!ae || ae === document.body || ae === document.documentElement) return false;
            if (ae.getAttribute && ae.getAttribute('inputmode') === 'none') return false;
            if (ae.tagName === 'TEXTAREA') return true;
            if (ae.tagName === 'INPUT' && !/^(button|checkbox|radio|range|submit|reset|file|image)$/i.test(ae.type)) return true;
            return !!ae.isContentEditable;
        }
        function _syncKbOpen() {
            var vv = window.visualViewport;
            var layoutVvH = vv ? (vv.height * (vv.scale || 1)) : window.innerHeight;
            _kbUpdateBaseHeight(layoutVvH);
            var refH = Math.min(_kbBaseH || window.innerHeight, window.innerHeight || _kbBaseH);
            var minDrop = refH <= 500 ? 90 : 120;
            var vvShrunk = !!vv && (window.innerHeight - layoutVvH > minDrop);
            var baseShrunk = (_kbBaseH - layoutVvH > minDrop);
            var typing = _kbIsTypingEl(document.activeElement);
            var isOpen = _kbIsIOS ? (vvShrunk && typing) : ((vvShrunk || baseShrunk) && (typing || vvShrunk));
            var was = document.body.classList.contains('kb-open');
            document.body.classList.toggle('kb-open', !!isOpen);
            if (was && !isOpen && ((window.scrollY || document.documentElement.scrollTop || (vv && vv.offsetTop) || 0) > 0)) {
                window.scrollTo(0, 0);
            }
            if (was !== isOpen && typeof _queueToastPosition === 'function') _queueToastPosition();
            if (document.body.classList.contains('notepad-open') && typeof _npSyncViewport === 'function') {
                _npSyncViewport(); // przelicz zawsze: po animacji klawiatury mogło zmienić się vv.height/offsetTop
            }
        }
        function _scheduleKbRecheck() {
            for (var i = 0; i < _kbRecheckTimers.length; i++) clearTimeout(_kbRecheckTimers[i]);
            _kbRecheckTimers = [
                setTimeout(_syncKbOpen, 180),
                setTimeout(_syncKbOpen, 450),
                setTimeout(_syncKbOpen, 750)
            ];
        }
        if (window.visualViewport) {
            window.visualViewport.addEventListener('resize', function() { _syncKbOpen(); _scheduleKbRecheck(); });
            window.visualViewport.addEventListener('scroll', function() {
                if (document.body.classList.contains('kb-open')) { _syncKbOpen(); _scheduleKbRecheck(); }
            });
        }
        window.addEventListener('resize', function() { _syncKbOpen(); _scheduleKbRecheck(); });
        window.addEventListener('orientationchange', function() { _scheduleKbRecheck(); });
        document.addEventListener('focusin', function() { setTimeout(_syncKbOpen, 0); _scheduleKbRecheck(); });
        document.addEventListener('focusout', function() { setTimeout(_syncKbOpen, 50); _scheduleKbRecheck(); });
        document.addEventListener('touchend', function() {
            if (document.body.classList.contains('kb-open')) { _syncKbOpen(); _scheduleKbRecheck(); }
        }, { passive: true });
        document.addEventListener('visibilitychange', function() {
            if (!document.hidden) { _syncKbOpen(); _scheduleKbRecheck(); }
        });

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
        function bindCalcExampleChips() {
            renderCalcStart();
            document.querySelectorAll('.calc-example-chip, .calc-start-chip').forEach(function(chip) {
                chip.addEventListener('click', function() {
                    var expr = chip.getAttribute('data-expr') || '';
                    if (!expr) return;
                    _calcCommitValue(expr, expr.length, expr.length, { doubt: null });
                    STATE.calc.justEvaluated = false;
                    liveEval();
                    calcExpr.focus();
                    try { calcExpr.setSelectionRange(expr.length, expr.length); } catch (_e) {}
                });
            });
        }

        // [EN] Moduł wykresów 2D, geometrii i komend przeniesiony do js/graph-ui.js (MATM0_GRAPH_UI)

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

        var _editingConstIdx = -1;
        var cancelConstEditBtn = $('#cancelConstEditBtn');
        function _syncConstEditUI() {
            var editing = _editingConstIdx >= 0 && _editingConstIdx < STATE.constants.length;
            var labelSpan = addConstBtn ? addConstBtn.querySelector('span') : null;
            if (labelSpan) labelSpan.textContent = editing ? 'Zapisz zmiany' : 'Zapisz stałą';
            if (cancelConstEditBtn) cancelConstEditBtn.hidden = !editing;
        }
        function _clearConstEditMode(clearFields) {
            _editingConstIdx = -1;
            if (clearFields !== false) {
                constName.value = '';
                constValue.value = '';
                constUnit.value = '';
                if (constUnitDimensionless) constUnitDimensionless.checked = true;
            }
            _syncConstEditUI();
            renderConstants();
        }
        function _beginConstEdit(idx) {
            var c = STATE.constants[idx];
            if (!c) return;
            _editingConstIdx = idx;
            constName.value = c.name || '';
            constValue.value = c.kind === 'unit' ? '' : String(c.value != null ? c.value : '');
            constUnit.value = c.unit || '';
            if (constUnitDimensionless) constUnitDimensionless.checked = c.dimensionless !== false;
            _syncConstEditUI();
            renderConstants();
            var form = $('#constForm');
            if (form && form.scrollIntoView) form.scrollIntoView({ behavior: _smoothOrAuto(), block: 'nearest' });
            var focusTarget = c.kind === 'unit' ? constUnit : constValue;
            if (focusTarget) {
                focusTarget.focus();
                try { focusTarget.select(); } catch (e) {}
            }
        }
        if (cancelConstEditBtn) {
            cancelConstEditBtn.addEventListener('click', function() {
                _clearConstEditMode(true);
            });
        }

        function renderConstants() {
            if (_editingConstIdx >= STATE.constants.length) {
                _editingConstIdx = -1;
                _syncConstEditUI();
            }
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
                li.className = 'const-item' + (idx === _editingConstIdx ? ' is-editing' : '');

                // Własna jednostka (kind:'unit') — token bez wartości. Prosty wiersz: nazwa +
                // etykieta + edycja i kosz (bez quick-calc i „Użyj" — nie ma czego mnożyć).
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
                    var uEdit = document.createElement('button');
                    uEdit.type = 'button';
                    uEdit.className = 'btn btn-sm btn-secondary edit-const';
                    uEdit.setAttribute('data-idx', String(idx));
                    uEdit.appendChild(_uiIcon('i-edit')); uEdit.setAttribute('aria-label', 'Edytuj jednostkę');
                    var uDel = document.createElement('button');
                    uDel.type = 'button';
                    uDel.className = 'btn btn-sm btn-danger del-const';
                    uDel.setAttribute('data-idx', String(idx));
                    uDel.appendChild(_uiIcon('i-trash')); uDel.setAttribute('aria-label', 'Usuń jednostkę');
                    uActions.appendChild(uEdit);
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
                useBtn.type = 'button';
                useBtn.className = 'btn btn-sm btn-primary use-const';
                useBtn.setAttribute('data-idx', String(idx));
                useBtn.textContent = 'Użyj';
                var editBtn = document.createElement('button');
                editBtn.type = 'button';
                editBtn.className = 'btn btn-sm btn-secondary edit-const';
                editBtn.setAttribute('data-idx', String(idx));
                editBtn.appendChild(_uiIcon('i-edit')); editBtn.setAttribute('aria-label', 'Edytuj stałą');
                editBtn.title = 'Edytuj stałą';
                var delBtn = document.createElement('button');
                delBtn.type = 'button';
                delBtn.className = 'btn btn-sm btn-danger del-const';
                delBtn.setAttribute('data-idx', String(idx));
                delBtn.appendChild(_uiIcon('i-trash')); delBtn.setAttribute('aria-label', 'Usuń stałą');
                actionsDiv.appendChild(useBtn);
                actionsDiv.appendChild(editBtn);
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
                    var editBtn = e.target.closest('.edit-const');
                    if (editBtn) {
                        var eIdx = parseInt(editBtn.getAttribute('data-idx'), 10);
                        if (!isNaN(eIdx)) _beginConstEdit(eIdx);
                        return;
                    }

                    var delBtn = e.target.closest('.del-const');
                    if (delBtn) {
                        var idx = parseInt(delBtn.getAttribute('data-idx'), 10);
                        var removedConst = STATE.constants[idx];
                        var name = removedConst ? removedConst.name : '';
                        STATE.constants.splice(idx, 1);
                        if (_editingConstIdx === idx) {
                            _editingConstIdx = -1;
                            constName.value = ''; constValue.value = ''; constUnit.value = '';
                            if (constUnitDimensionless) constUnitDimensionless.checked = true;
                            _syncConstEditUI();
                        } else if (_editingConstIdx > idx) {
                            _editingConstIdx--;
                        }
                        saveConstants();
                        registerCustomUnits(); // gdy to była własna jednostka — wycofaj z silnika
                        renderConstants();
                        liveEval();
                        showToast('Usunięto: ' + (name || 'stałą'), '', !removedConst ? null : {
                            action: 'Cofnij',
                            onAction: function() {
                                if (STATE.constants.indexOf(removedConst) !== -1) return;
                                STATE.constants.splice(Math.min(idx, STATE.constants.length), 0, removedConst);
                                saveConstants();
                                registerCustomUnits();
                                renderConstants();
                                liveEval();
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
                                _calcCommitValue(insF, insF.length, insF.length, { doubt: null });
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
                            _calcCommitValue(insert, insert.length, insert.length, { doubt: null });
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

            var isEditing = _editingConstIdx >= 0 && _editingConstIdx < STATE.constants.length;
            var editIdx = isEditing ? _editingConstIdx : -1;

            // Własna jednostka (wariant A): PUSTA wartość + podana j.m. → rejestrujemy token jako
            // jednostkę (np. „os."). Nazwa opcjonalna (domyślnie = token). Bez konwersji — jedzie
            // z liczbą i sumuje się z samą sobą. [[project_kalkulator_notepad_planning]]
            if (!valueStr && unit) {
                var uKey = unit.toLowerCase();
                if (CALC_UNITS[uKey] && !CALC_UNITS[uKey].custom) {
                    showToast('„' + unit + '" to już wbudowana jednostka', 'error'); return;
                }
                if (STATE.constants.some(function(c, ci) { return ci !== editIdx && c.kind === 'unit' && String(c.unit).toLowerCase() === uKey; })) {
                    showToast('Taka jednostka już istnieje', 'error'); return;
                }
                var dimensionless = constUnitDimensionless ? constUnitDimensionless.checked : true;
                var unitEntry = { name: name || unit, value: '', unit: unit, kind: 'unit', dimensionless: dimensionless };
                if (isEditing) STATE.constants[editIdx] = unitEntry;
                else STATE.constants.push(unitEntry);
                _editingConstIdx = -1;
                _syncConstEditUI();
                saveConstants();
                registerCustomUnits();
                renderConstants();
                liveEval();
                constName.value = ''; constValue.value = ''; constUnit.value = '';
                if (constUnitDimensionless) constUnitDimensionless.checked = true; // reset do domyślnego
                showToast((isEditing ? 'Zaktualizowano jednostkę: ' : 'Dodano jednostkę: ') + unit + (dimensionless ? ' (bezwymiarowa)' : ' (wymiarowa)'), 'success');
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
            // [EN] nieznana j.m. wcześniej po cichu znikała i stała liczyła się bez niej (audyt #62)
            if (unit && !_knownConstUnit(unit)) {
                showToast('Nie znam jednostki „' + unit + '” — wpisz np. zł/h, m/s², kg albo dodaj ją jako własną (pusta wartość)', 'error');
                return;
            }

            var constEntry = { name: name, value: valueStr, unit: unit };
            if (isEditing) STATE.constants[editIdx] = constEntry;
            else STATE.constants.push(constEntry);
            _editingConstIdx = -1;
            _syncConstEditUI();
            saveConstants();
            registerCustomUnits();
            renderConstants();
            liveEval();
            constName.value = '';
            constValue.value = '';
            constUnit.value = '';
            // [EN] nazwa = jednostka („g”, „h”): po liczbie zostaje jednostką, sama — stałą (smart-parser resolveCalcConstants)
            var nameIsUnit = !!_knownConstUnit(name);
            showToast((isEditing ? 'Zaktualizowano: ' : 'Dodano: ') + name
                + (nameIsUnit ? ' — „' + name + '” to też jednostka: „2 ' + name + '” zostaje jednostką, samo „' + name + '” to Twoja stała' : ''),
                'success', nameIsUnit ? { duration: 6000 } : undefined);
        });
        // [EN] Enter w polach formularza zapisuje stałą (audyt #74)
        [constName, constValue, constUnit].forEach(function(inp) {
            if (inp) inp.addEventListener('keydown', function(e) {
                if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); addConstBtn.click(); }
            });
        });

        /* ============================================================
           [EN] Keyboard Support for Calculator
           ============================================================ */
        // [EN] Esc zamyka to, co leży nad kalkulatorem, i nic więcej. Stan zapisujemy w fazie „capture”, bo warstwa zamyka się
        //      własnym nasłuchem, zanim klawisz dojdzie tutaj — wtedy wyglądało, jakby nic nie było otwarte, i Esc kasował działanie.
        var _escHadLayer = false;
        function _layerOverCalc() {
            var bc = document.body.classList;
            return bc.contains('settings-open') || bc.contains('help-open') || bc.contains('history-open') || bc.contains('notepad-open') ||
                !!(_itemMenu && !_itemMenu.hidden) || !!(_calcCopyMenu && !_calcCopyMenu.hidden) || !!_fkPop ||
                !!(toolsSheet && !toolsSheet.hidden) || !!(calcExprAC && calcExprAC.classList.contains('open')) ||
                !!document.querySelector('dialog[open]');
        }
        document.addEventListener('keydown', function(e) { _escHadLayer = e.key === 'Escape' && _layerOverCalc(); }, true);
        document.addEventListener('keydown', function(e) {
            if (STATE.activeTab !== 'calculator') return;
            var el = /** @type {HTMLElement} */ (e.target);
            // [EN] Ignore if user is typing in an input
            if (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT' || el.isContentEditable) return;
            // Otwarte okno (⚙️, ściąga, historia, notatnik, menu, natywny <dialog> np. Skaner) ma własne klawisze;
            // Esc zamykał okno i jednocześnie czyścił działanie.
            if (_escHadLayer || _layerOverCalc()) return;
            // ⌘/Ctrl+Z i Shift+⌘/Ctrl+Z działają też po klikaniu klawiszy ekranowych (bez fokusu na #calcExpr).
            if ((e.metaKey || e.ctrlKey) && !e.altKey) {
                var kl = (e.key || '').toLowerCase();
                if (kl === 'z' && !e.shiftKey) { if (_calcApplyUndo(false)) e.preventDefault(); return; }
                if ((kl === 'z' && e.shiftKey) || (kl === 'y' && !e.shiftKey)) { if (_calcApplyUndo(true)) e.preventDefault(); return; }
            }
            // Skróty z modyfikatorem (⌘C, Ctrl+R…) nie są pisaniem. Wyjątek: „zł” — polskie litery to Alt (Mac) albo AltGr (Windows).
            var typedWithAlt = e.altKey && !e.metaKey && (!e.ctrlKey || e.getModifierState('AltGraph')) && /^[ąćęłńóśźż€]$/i.test(e.key);
            if ((e.metaKey || e.ctrlKey || e.altKey) && !typedWithAlt) return;
            // Enter/spacja na przycisku poza padem (⚙️, Historia, Ściąga…) mają go nacisnąć,
            // a nie liczyć „=”. Przycisk padu z fokusem dalej działa jak klawiatura kalkulatora.
            if ((e.key === 'Enter' || e.key === ' ') && el.closest &&
                el.closest('button, a[href], [role="button"], [role="menuitem"], [role="tab"]') &&
                !el.closest('#calcGrid')) return;

            var key = e.key;
            if (key === 'Enter') { handleCalcAction('='); e.preventDefault(); return; }
            if (key === 'Escape') { handleCalcAction('AC'); return; }
            if (key === 'Backspace') { handleCalcAction('⌫'); e.preventDefault(); return; }
            if (key.length === 1 && !e.defaultPrevented) _calcTypeIntoField(key);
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
        /** @returns {Promise<any>} */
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
        /** @returns {Promise<any>} */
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
        var _hardRefreshBusy = false;
        function forceHardCacheRefresh(opts) { // [EN] przycisk odśwież — pełne czyszczenie SW + cache + reload
            opts = opts || {};
            if (_hardRefreshBusy) return;
            _hardRefreshBusy = true;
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
            if (swApplyReloadTimer) { clearTimeout(swApplyReloadTimer); swApplyReloadTimer = null; }
            if (swWaitingWorker) {
                // Nowy SW już zcache'ował świeże pliki w install — NIE kasujemy mu ich przed przeładowaniem
                // (stare wersje usunie jego własny activate przez isStaleCache).
                try { swWaitingWorker.postMessage({ action: 'skip-waiting' }); } catch (e) {}
                swApplyReloadTimer = setTimeout(function() {
                    if (!swRefreshing) return;
                    markAssetBustForReload();
                    purgeAppCaches().then(unregisterAllServiceWorkers).finally(function() { hardReloadApp('refresh'); });
                }, 3500);
                return;
            }
            // [EN] soft update — serwer ma nowszą wersję, ale SW jeszcze nie przeszedł w waiting
            markAssetBustForReload();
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
                hardReloadApp();
            });
            navigator.serviceWorker.addEventListener('message', function(event) {
                if (!event.data || event.data.action !== 'sw-updated' || !swHadController || !swRefreshing) return;
                if (swApplyReloadTimer) { clearTimeout(swApplyReloadTimer); swApplyReloadTimer = null; }
                hardReloadApp();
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
        var SESSION_MAX_TRIES = 2;
        // Odtwarzanie idzie na raty (Warsztat w bezczynności, notatnik po starcie). Czego jeszcze nie nałożono, to zapis przepisuje bez zmian.
        var _wsSaved = null, _notesSaved = false;
        var _sesRaw = null;    // odtwarzany zapis: gdy coś rzuci błędem, idzie do kopii _corrupt
        var _sesTries = 0;     // nieudane starty przed tym
        var _sesLocked = false; // kopia się nie zmieściła: nie nadpisuj jedynego egzemplarza
        function _setSessionTries(n) {
            try { if (n) localStorage.setItem(STORAGE_KEYS.sessionTry, String(n)); else localStorage.removeItem(STORAGE_KEYS.sessionTry); } catch (e) {}
        }
        function _sessionSettled() {
            if (_wsSaved || _notesSaved) { setTimeout(_sessionSettled, 1000); return; } // jeszcze nie wszystko nałożone
            _sesRaw = null;
            _setSessionTries(0);
        }
        /** Zapis, który psuje odtwarzanie, próbujemy tylko raz: idzie do kopii, a apka dalej zapisuje bieżący stan. */
        function _sessionFailed(e) {
            console.warn('[EN] session restore failed:', e);
            _wsSaved = null; _notesSaved = false;
            if (_sesRaw) _sessionSetAside(_sesRaw);
            _sesRaw = null;
        }
        function _sessionSetAside(raw) {
            try { _keepCorrupt(STORAGE_KEYS.session, raw); } catch (e) { _sesLocked = true; return; } // zostaje oryginał i licznik
            try { localStorage.removeItem(STORAGE_KEYS.session); } catch (e) {}
            _setSessionTries(0);
        }
        function saveSession() {
            if (_sesLocked) return;
            _setSessionTries(_wsSaved || _notesSaved ? _sesTries : 0); // strona działa, skoro doszła tutaj: ten start się nie liczy
            try {
                var np = _getNotepadUI();
                localStorage.setItem(STORAGE_KEYS.session, JSON.stringify({
                    expr: calcExpr ? calcExpr.value : '',
                    carry: _carryNow(),
                    doubt: _calcDoubt && !_calcDoubt.scan.ok ? { read: _calcDoubt.read, why: _calcDoubt.scan.why } : null,
                    graphCmd: graphCommand ? graphCommand.value : '',
                    tab: STATE.activeTab || 'calculator',
                    notes: _notesSaved || document.body.classList.contains('notepad-open'),
                    npScroll: np ? np.getScroll() : null,
                    ws: _wsSaved || (_warsztatApi ? _warsztatApi.getState() : null),
                    ts: Date.now(),
                }));
            } catch (e) {}
        }
        /* Bezpiecznik: zapis, który wiesza albo wywraca start, odtwarzałby się w kółko. Licznik rośnie przed odtworzeniem
           i znika, gdy strona przeżyje 3 s z całym zapisem; po SESSION_MAX_TRIES nieudanych startach sesja idzie do kopii _corrupt. */
        function _sessionLoops() {
            var raw = localStorage.getItem(STORAGE_KEYS.session);
            if (!raw) return false;
            _sesTries = Number(localStorage.getItem(STORAGE_KEYS.sessionTry)) || 0;
            if (_sesTries >= SESSION_MAX_TRIES) { _sessionSetAside(raw); return true; }
            _sesRaw = raw;
            _setSessionTries(_sesTries + 1);
            setTimeout(_sessionSettled, 3000);
            return false;
        }
        function restoreSession() {
            var ses = null;
            try { if (_sessionLoops()) return; } catch (e) {}
            try { ses = JSON.parse(localStorage.getItem(STORAGE_KEYS.session) || 'null'); } catch (e) {}
            var age = ses && typeof ses === 'object' ? Date.now() - Number(ses.ts) : NaN;
            if (!(age >= 0 && age < SESSION_MAX_AGE)) return;
            if (typeof ses.expr === 'string' && ses.expr && calcExpr && !calcExpr.value) {
                calcExpr.value = ses.expr.slice(0, 2000);
                _calcCarry = _CARRY.load(ses.carry, calcExpr.value);
                var sd = ses.doubt;
                _calcDoubt = sd && typeof sd.why === 'string' && typeof sd.read === 'string' ? { read: sd.read, scan: { why: sd.why.slice(0, 200), ok: false, photo: null } } : null; // [EN] zdjęcie żyje tylko do zamknięcia aplikacji
                _calcUndoSync({ reset: true });
                liveEval();
            }
            if (typeof ses.graphCmd === 'string' && ses.graphCmd && graphCommand && !graphCommand.value) {
                graphCommand.value = ses.graphCmd.slice(0, 2000);
                if (typeof updateGraphCmdBadge === 'function') updateGraphCmdBadge(graphCommand.value.trim());
            }
            _wsSaved = ses.ws || null; // przed switchTab: wejście w inną zakładkę od razu uruchamia initWarsztat
            var np = _getNotepadUI();
            if (np) np.restoreScroll(ses.npScroll);
            if (ses.tab && ses.tab !== 'calculator' && Object.prototype.hasOwnProperty.call(panels, ses.tab)) switchTab(ses.tab);
            _notesSaved = !!ses.notes;
            if (_notesSaved) setTimeout(function() {
                if (!_notesSaved) return; // odtwarzanie padło po drodze
                try { if (!document.body.classList.contains('notepad-open')) openNotepad(); _notesSaved = false; } catch (e) { _sessionFailed(e); }
            }, 0);
        }
        document.addEventListener('visibilitychange', function() {
            if (document.visibilityState === 'hidden') {
                if (typeof _stopGraphParamAnim === 'function') _stopGraphParamAnim();
                saveSession();
            }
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
        // Wszystko albo nic: gdy zapis jednego klucza się nie uda (brak miejsca), wracają stare dane i leci błąd —
        // inaczej historia byłaby z kopii, a notatki stare, przy komunikacie „Wczytano” (audyt 2026-12-05).
        function restoreBackup(backup) {
            var old = {};
            BACKUP_KEYS.forEach(function(k) { try { old[k] = localStorage.getItem(k); } catch (e) { old[k] = null; } });
            try {
                BACKUP_KEYS.forEach(function(k) {
                    if (Object.prototype.hasOwnProperty.call(backup.data, k)) localStorage.setItem(k, backup.data[k]);
                    else localStorage.removeItem(k);
                });
            } catch (e) {
                BACKUP_KEYS.forEach(function(k) {
                    try { if (old[k] == null) localStorage.removeItem(k); else localStorage.setItem(k, old[k]); } catch (e2) {}
                });
                throw new Error('Za mało miejsca w przeglądarce — kopia nie została wczytana, dane bez zmian.');
            }
            var npFrz = _getNotepadUI();
            if (npFrz) npFrz.freezePersist();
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
                try { restoreBackup(pending); }
                catch (err) { hideConfirm(); showToast(err.message, 'error'); return; }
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
            Promise.all(['formulanet-s', 'texo-int8'].map(function(n) { return window.MATM0_MODELS.status(n); })).then(function(sts) {
                var have = sts[0].haveBytes + sts[1].haveBytes;
                modelRow.hidden = !(have > 0);
                if (have > 0) $('#settingsModelSize').textContent = (have / 1e6).toFixed(1).replace('.', ',') + ' MB';
            }, function() { modelRow.hidden = true; });
        }
        if (modelRow) {
            $('#settingsModelRemove').addEventListener('click', function() { modelConfirm.hidden = false; });
            $('#settingsModelConfirmNo').addEventListener('click', function() { modelConfirm.hidden = true; });
            $('#settingsModelConfirmYes').addEventListener('click', function() {
                Promise.all([window.MATM0_MODELS.remove('formulanet-s'), window.MATM0_MODELS.remove('texo-int8')]).then(function() {
                    modelRow.hidden = true; modelConfirm.hidden = true;
                    showToast('Model usunięty', 'success');
                }, function() { showToast('Nie udało się usunąć modelu', 'error'); });
            });
        }
        // Skróty do działów w Ustawieniach: przyciski powstają z nagłówków w treści, więc nazwy zawsze są te same.
        var _setNav = document.getElementById('settingsNav');
        var _setHeads = _setNav ? Array.from(settingsModal.querySelectorAll('.settings-section')) : []; // [EN] bez rzędu (starszy HTML z pamięci service workera) aplikacja ma wstać normalnie
        var _setNow = -1, _setTapped = false; // po stuknięciu podświetlenie stoi na wybranym dziale, aż człowiek sam przewinie
        function _setNavShow(b) {
            _setNav.scrollTo({ left: b.offsetLeft - (_setNav.clientWidth - b.offsetWidth) / 2, behavior: _smoothOrAuto() });
        }
        function _setNavMark(i) {
            if (i === _setNow) return;
            _setNow = i;
            Array.from(_setNav.children).forEach(function(b, k) { if (k === i) b.setAttribute('aria-current', 'true'); else b.removeAttribute('aria-current'); });
            _setNavShow(_setNav.children[i]);
        }
        function _setNavSync() {
            if (!_setNav) return;
            var head = _setNav.parentElement.offsetHeight, view = settingsModal.clientHeight - head;
            settingsModal.style.scrollPaddingTop = head + 'px'; // Tab też nie chowa pola pod rzędem
            if (_setTapped) return;
            // Linia czytania zjeżdża na dół okna na ostatnim ekranie, więc krótkie działy z końca też się podświetlą.
            var left = settingsModal.scrollHeight - settingsModal.clientHeight - settingsModal.scrollTop;
            var line = settingsModal.scrollTop + head + 24 + Math.max(0, view - 24 - left), i = 0;
            _setHeads.forEach(function(h, k) { if (h.offsetTop <= line) i = k; });
            _setNavMark(i);
        }
        _setHeads.forEach(function(h, i) {
            var b = document.createElement('button');
            b.type = 'button';
            b.className = 'settings-nav-btn';
            b.textContent = h.textContent;
            b.addEventListener('click', function() {
                _setTapped = true;
                _setNavMark(i);
                settingsModal.scrollTo({ top: h.offsetTop - _setNav.parentElement.offsetHeight - 12, behavior: _isReducedMotion() ? 'auto' : 'smooth' });
            });
            // Tab: przeglądarka dosuwa rząd tylko częściowo. Mysz i palec pomijamy, bo rząd uciekłby spod stuknięcia.
            b.addEventListener('focus', function() { if (b.matches(':focus-visible')) requestAnimationFrame(function() { _setNavShow(b); }); });
            _setNav.appendChild(b);
        });
        settingsModal.addEventListener('scroll', _setNavSync, { passive: true });
        ['wheel', 'touchmove', 'keydown', 'pointerdown'].forEach(function(t) {
            settingsModal.addEventListener(t, function(e) { if (t === 'wheel' || t === 'touchmove' || !_setNav || !_setNav.contains(e.target)) _setTapped = false; }, { passive: true });
        });
        function openSettings() {
            buildCurrencyOptions();
            syncUnitProfileSelect();
            buildUnitOptions();
            // Zaznacz aktualny silnik.
            var radios = /** @type {NodeListOf<HTMLInputElement>} */ (document.querySelectorAll('#settingFxEngine input[name="fxEngine"]'));
            radios.forEach(function(r) { r.checked = (r.value === STATE.settings.fxEngine); });
            syncFxBackupRow();
            if (settingOnlineQueries) settingOnlineQueries.checked = STATE.settings.onlineQueries !== false;
            syncFoldSetting(STATE.settings.notepadFold);
            if (settingNotepadAutoUnit) settingNotepadAutoUnit.value = STATE.settings.notepadAutoUnit || 'safe';
            if (settingNotepadUnitMix) settingNotepadUnitMix.value = STATE.settings.notepadUnitMix || 'strict';
            if (settingNotepadSumUnit) settingNotepadSumUnit.value = STATE.settings.notepadSumUnit || 'inherit'; // domyślne od v1.04.24
            if (settingCalcLayout) settingCalcLayout.value = STATE.settings.calcLayout === 'sentence' ? 'sentence' : 'keypad';
            if (settingStandardLiveHint) settingStandardLiveHint.checked = !!STATE.settings.standardLiveHint;
            if (settingStandardAutocomplete) settingStandardAutocomplete.checked = !!STATE.settings.standardAutocomplete;
            if (settingSuggestOnEmpty) settingSuggestOnEmpty.checked = !!STATE.settings.suggestOnEmpty;
            if (settingEqualsSteps) settingEqualsSteps.checked = !!STATE.settings.equalsOpensSteps;
            if (settingCalcTextEdit) settingCalcTextEdit.checked = !!STATE.settings.calcTextWhileEditing;
            if (settingCurrencyCompactSymbols) settingCurrencyCompactSymbols.checked = STATE.settings.currencyCompactSymbols !== false;
            if (settingUnitNames) settingUnitNames.value = STATE.settings.unitNames || 'typed';
            _npSyncFontSize(true);
            updateFxStatusLine();
            syncModelRow();
            if (settingsVersion) settingsVersion.textContent = 'Wersja ' + (window.APP_VERSION || '—');
            document.body.classList.add('settings-open');
            _setTapped = false; _setNavSync();
            settingsModal.setAttribute('aria-hidden', 'false'); settingsModal.inert = false;
            dialogOpened(settingsModal, settingsClose);
            settingsBackdrop.setAttribute('aria-hidden', 'false');
            // Kursy mogą być stare/niepobrane — odśwież w tle, by status był aktualny.
            ensureFxRates();
        }
        function closeSettings(fromKeyboard) {
            if (!document.body.classList.contains('settings-open')) return;
            document.body.classList.remove('settings-open');
            settingsModal.setAttribute('aria-hidden', 'true'); settingsModal.inert = true; // zamknięte = poza Tabem
            settingsBackdrop.setAttribute('aria-hidden', 'true');
            dialogClosed(settingsModal);
            if (!fromKeyboard && STATE.activeTab === 'calculator' && calcExpr && (!window.matchMedia || !window.matchMedia('(pointer: coarse)').matches)) {
                try { calcExpr.focus({ preventScroll: true }); } catch (e) {}
            }
        }

        if (settingsBtn) settingsBtn.addEventListener('click', openSettings);
        if (settingsClose) settingsClose.addEventListener('click', function() { closeSettings(false); });
        if (settingsCheckUpdate) settingsCheckUpdate.addEventListener('click', function() {
            if (typeof window.__checkForUpdates === 'function') window.__checkForUpdates(true);
            else showToast('Aktualizacje niedostępne (brak SW)', '');
        });
        if (settingsBackdrop) settingsBackdrop.addEventListener('click', function() { closeSettings(false); });
        document.addEventListener('keydown', function(e) {
            if (e.key === 'Escape' && document.body.classList.contains('settings-open')) closeSettings(true);
        });

        /* ============================================================
           [EN] Notatnik (nakładka) — wydzielony moduł js/notepad-ui.js (MATM0_NOTEPAD_UI)
           ============================================================ */
        var _npHintCtl = (window.MateuszCursorHint && window.MateuszCursorHint.createCursorHintController)
            ? window.MateuszCursorHint.createCursorHintController({
                cursorHint: document.getElementById('cursorHint'),
                prefersReducedMotion: window.matchMedia('(prefers-reduced-motion: reduce)').matches,
                getFallbackHint: function() { return ''; }
            })
            : null;
        if (_npHintCtl && calcApprox) _npHintCtl.setupCursorHint(calcExplainTip ? [calcApprox, calcExplainTip] : [calcApprox]); // dymek dokładnej wartości przy ≈ + rozpisanie (telefon)

        var _notepadUIApi = null;
        function _getNotepadUI() {
            if (_notepadUIApi) return _notepadUIApi;
            if (!window.MATM0_NOTEPAD_UI || typeof window.MATM0_NOTEPAD_UI.create !== 'function') return null;
            _notepadUIApi = window.MATM0_NOTEPAD_UI.create({
                state: STATE,
                storageKeys: STORAGE_KEYS,
                calcUnits: CALC_UNITS,
                calcUnitsExact: CALC_UNITS_EXACT,
                calcUnitDisplay: CALC_UNIT_DISPLAY,
                getUnitNamesRe: function() { return _UNIT_NAMES_RE; },
                parser: _PARSER,
                hintCtl: _npHintCtl,
                nfEase: _NF_EASE,
                appendResultMarkup: _appendResultMarkup,
                bindItemContextMenu: _bindItemContextMenu,
                currencyDisplay: _currencyDisplay,
                currencyTokenMap: _currencyTokenMap,
                fxReady: _fxReady,
                isCurrencyDisplayUnit: _isCurrencyDisplayUnit,
                isDateUnit: _isDateUnit,
                isDeleteKey: _isDeleteKey,
                isReducedMotion: _isReducedMotion,
                knownConstUnit: _knownConstUnit,
                nfMs: _nfMs,
                plFold: _plFold,
                stopGraphParamAnim: _stopGraphParamAnim,
                syncBottomNav: _syncBottomNav,
                copyText: copyText,
                ensureFxRates: ensureFxRates,
                evalCalcExpression: evalCalcExpression,
                formatCalcResult: formatCalcResult,
                formatFxMeta: formatFxMeta,
                formatLocaleNumber: formatLocaleNumber,
                formatMoneyNumber: formatMoneyNumber,
                hapticTap: hapticTap,
                inflectDisplayUnit: inflectDisplayUnit,
                numberFlow: numberFlow,
                openHelp: function() {
                    ensureHelpSystem();
                    activeCommandTarget = 'notepad';
                    openCommandHelp();
                },
                rebuildUnitNamesRe: rebuildUnitNamesRe,
                saveSettings: saveSettings,
                showToast: showToast,
            });
            return _notepadUIApi;
        }
        function openNotepad() { var np = _getNotepadUI(); if (np) np.openNotepad(); }
        function closeNotepad() { var np = _getNotepadUI(); if (np) np.closeNotepad(); }
        function appendToNotepad(lineOrLines, opts) { var np = _getNotepadUI(); return np ? np.appendToNotepad(lineOrLines, opts) : false; }
        function evalNotepadLines(text) { var np = _getNotepadUI(); return np ? np.evalNotepadLines(text) : []; }
        function npRecompute(opts) { var np = _getNotepadUI(); if (np) np.npRecompute(opts); }
        function npBuildRows(lines, infos) { var np = _getNotepadUI(); return np ? np.npBuildRows(lines, infos) : []; }
        function npExport(kind) { var np = _getNotepadUI(); if (np) np.npExport(kind); }
        function npCloseList() { var np = _getNotepadUI(); if (np) np.npCloseList(); }
        function setupNpEditor() { var np = _getNotepadUI(); if (np) np.setupNpEditor(); }
        function npSwitchNote(id) { var np = _getNotepadUI(); if (np) np.npSwitchNote(id); }
        function npNewNote() { var np = _getNotepadUI(); if (np) np.npNewNote(); }
        function npDeleteNote(id) { var np = _getNotepadUI(); if (np) np.npDeleteNote(id); }
        function scheduleNotepadPersist() { var np = _getNotepadUI(); if (np) np.scheduleNotepadPersist(); }
        function flushNotepadPersist(force) { var np = _getNotepadUI(); if (np) np.flushNotepadPersist(force); }
        function syncFoldSetting(on) { var np = _getNotepadUI(); if (np) np.syncFoldSetting(on); }
        function updateFoldBtn() { var np = _getNotepadUI(); if (np) np.updateFoldBtn(); }
        function _npSyncFontSize(onlyLabel) { var np = _getNotepadUI(); if (np) np.syncFontSize(onlyLabel); }
        function _npClampFontSize(v) { var np = _getNotepadUI(); return np ? np.clampFontSize(v) : 1; }
        function _npSyncViewport() { var np = _getNotepadUI(); if (np) np.syncViewport(); }
        function _npBuildWorkerCtx() { var np = _getNotepadUI(); return np ? np.buildWorkerCtx() : {}; }
        function _npRunEditorAction(action, arg) { var np = _getNotepadUI(); return np ? np.runEditorAction(action, arg) : false; }
        _getNotepadUI();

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

        var fxEngineRadios = /** @type {NodeListOf<HTMLInputElement>} */ (document.querySelectorAll('#settingFxEngine input[name="fxEngine"]'));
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
        if (settingOnlineQueries) {
            settingOnlineQueries.addEventListener('change', function() {
                STATE.settings.onlineQueries = settingOnlineQueries.checked;
                saveSettings();
                if (typeof liveEval === 'function') liveEval();
                showToast(settingOnlineQueries.checked ? 'Zapytania online włączone' : 'Tryb offline (bez pogody, tras i giełdy)', '');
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
        _bindAssistSetting(settingEqualsSteps, 'equalsOpensSteps');
        if (settingCalcTextEdit) {
            settingCalcTextEdit.addEventListener('change', function () {
                STATE.settings.calcTextWhileEditing = settingCalcTextEdit.checked;
                _calcTapText = false; _calcExitPos = -1;
                _calcDragEnd(false);
                saveSettings();
                _syncCalcDrawn();
            });
        }
        _applyFormulaRoom(); // [EN] start: od razu wyższe okienko
        var _roomTimer = 0;
        window.addEventListener('resize', function () { // [EN] obrót / inny ekran — limit miejsca zależy od wysokości
            clearTimeout(_roomTimer);
            _roomTimer = window.setTimeout(function () { _applyFormulaRoom(); _fitCalcFormula(); }, 150);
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

        window.matm0ScannerAuto = function () { return !!(STATE.settings && STATE.settings.scannerAuto === true); };
        if (settingScannerAuto) {
            settingScannerAuto.checked = window.matm0ScannerAuto();
            settingScannerAuto.addEventListener('change', function() { STATE.settings.scannerAuto = settingScannerAuto.checked; saveSettings(); });
        }

        // skaner pyta, czy drugi model ma głosować; „Nie” w pytaniu o pobranie wyłącza to ustawienie (matm0SetScannerSecond)
        window.matm0ScannerSecond = function () { return !(STATE.settings && STATE.settings.scannerSecond === false); };
        window.matm0SetScannerSecond = function (on) {
            STATE.settings.scannerSecond = !!on; saveSettings();
            if (settingScannerSecond) settingScannerSecond.checked = !!on;
        };
        if (settingScannerSecond) {
            settingScannerSecond.checked = window.matm0ScannerSecond();
            settingScannerSecond.addEventListener('change', function() { window.matm0SetScannerSecond(settingScannerSecond.checked); });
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
            var el = /** @type {Element} */ (e.target);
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

        // [EN] Zoom & Pan, eksport i resize canvasa przeniesione do js/graph-ui.js (MATM0_GRAPH_UI)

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
                if (!syntax) return;
                var syn = String(syntax);
                if (/^zapis w podpowiedziach/i.test(syn)) return;
                var key = syn.toLowerCase().replace(/\s+/g, '');
                if (seen[key]) return;
                seen[key] = true;
                list.push({ syntax: expandTokens(syn), description: description || '', command: command ? expandHelpCommand(command) : null });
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
            function add(syntax, description, carry) {
                var key = String(syntax).toLowerCase().replace(/\s+/g, '');
                if (!key || seen[key]) return;
                seen[key] = true;
                list.push({ syntax: syntax, description: description || '', carry: carry });
            }
            var HINT = window.MATM0_HINT;
            if (HINT && HINT.KNOWN_COMMANDS) HINT.KNOWN_COMMANDS.forEach(function (c) { add(c, ''); });
            (STATE.history || []).forEach(function (h) {
                if (!h || !h.text) return;
                var expr = String(h.text).split('=')[0].trim();
                if (expr) add(expr, 'historia', h.carry);
            });
            document.querySelectorAll('.help-command[data-command]').forEach(function (el) {
                add(el.getAttribute('data-command'), 'instrukcja');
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
                        var nextVal, cut = val.length;
                        if (query && val.slice(-query.length).toLowerCase() === query) {
                            cut -= query.length;
                            nextVal = val.slice(0, cut) + item.syntax;
                        } else {
                            nextVal = val + (val && !/\s$/.test(val) ? ' ' : '') + item.syntax;
                        }
                        if (inputEl === calcExpr) {
                            setCalcExpression(nextVal, Object.assign({ focus: true }, item.carry && item.carry.field === nextVal ? { carry: item.carry } : _carryEdit(cut, val.length))); // [EN] dokończone słowo za wynikiem to dopisek
                        } else {
                            inputEl.value = nextVal;
                            inputEl.focus();
                            inputEl.dispatchEvent(new Event('input', { bubbles: true }));
                        }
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
            return {
                onInput: function () {
                    if (!_calcAssistWide()) { closeAC(); return; } // T4-16 — AC tylko na szerokim ekranie
                    if (!(STATE.settings && STATE.settings.standardAutocomplete)) { closeAC(); return; }
                    var query = stdAcQueryFromInput(inputEl.value);
                    if (!query || query.length < 1) { closeAC(); return; }
                    var matches = acFilterStdSuggestions(query);
                    if (!matches.length) { closeAC(); return; }
                    openAC(matches);
                },
                onKeydown: function (e) {
                    if (!dropdownEl.classList.contains('open')) return;
                    var rows = dropdownEl.querySelectorAll('.autocomplete-item');
                    if (e.key === 'ArrowDown') { e.preventDefault(); setActiveItem(Math.min(activeIdx + 1, rows.length - 1)); }
                    else if (e.key === 'ArrowUp') { e.preventDefault(); setActiveItem(Math.max(activeIdx - 1, 0)); }
                    else if (e.key === 'Enter' || e.key === 'Tab') {
                        if (activeIdx >= 0 && rows[activeIdx]) { e.preventDefault(); rows[activeIdx].dispatchEvent(new MouseEvent('mousedown', { bubbles: true })); }
                        else closeAC();
                    } else if (e.key === 'Escape') closeAC();
                },
                onBlur: function () { setTimeout(closeAC, 150); }
            };
        }

        function acQueryFromInput(val) {
            var parts = val.split(';;');
            var lastSeries = parts[parts.length - 1];
            var params = _splitCmdParts(lastSeries);
            var lastParam = (params[params.length - 1] || '').trim();
            return lastParam.toLowerCase();
        }

        function acFilterSuggestions(query) {
            if (!query || query.length < 1) return [];
            var sug = getACSuggestions();
            var q = helpFoldText(query);
            var results = [];
            sug.forEach(function(s) {
                var synLower = helpFoldText(s.syntax);
                var descLower = helpFoldText(s.description);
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
                var segRanges = _splitCmdRanges(lastSeries);
                var lastR = segRanges[segRanges.length - 1] || [0, lastSeries.length];
                var toInsert = item.command || item.syntax;
                var prefix = lastSeries.slice(0, lastR[0]);
                var leading = (segRanges.length > 1 || seriesParts.length > 1) ? ' ' : '';
                seriesParts[seriesParts.length - 1] = prefix + leading + toInsert;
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

        // Warsztat przeniesiony do js/warsztat.js (MATM0_WARSZTAT)
        function initWarsztat() {
            var ws = _getWarsztat();
            if (!ws) return;
            ws.init();
            if (!_wsSaved) return;
            try { ws.setState(_wsSaved); _wsSaved = null; } catch (e) { _sessionFailed(e); }
        }

        // Ekran ładowania (logo) — chowamy gdy kalkulator gotowy, ale z minimalnym czasem
        // pokazania, by nie mignął przy szybkim (cache'owanym) starcie. Po fade usuwamy z układu
        // (hidden) → zero kosztu i zero przechwytywania dotyku. Tylko transform/opacity (GPU).
        function hideSplash() {
            var el = document.getElementById('appSplash');
            if (!el || el.hidden) return;
            if (document.documentElement.hasAttribute('data-no-splash')) { el.hidden = true; return; } // js/theme-init.js: grał w ostatnich 12 h
            try { localStorage.setItem('matm0_splash_ts', String(Date.now())); } catch (e) {}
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
            try {
                /* [EN] Wrap graph canvas for CSS zoom/pan */
                var gInit = _getGraphUI();
                if (gInit) gInit.mountFsExitBtn();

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
                setupPlaceholderMarquee();
                bindCalcInputController();
                try { restoreSession(); } catch (e) { _sessionFailed(e); } // zły zapis nie może zatrzymać startu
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
            } catch (err) {
                console.error('init() error:', err);
            } finally {
                hideSplash(); // kalkulator gotowy (lub awaryjnie przy błędzie) → zgaś ekran ładowania
            }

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
                function () { _warmCalcPath(); }, // [EN] pierwszy ekran = kalkulator: pierwszy klawisz bez zacięcia
                function () { if (_fkPage === 'calc' && !_kbBuilt.wzory && window.MATM0_FKEYS && window.MATM0_FKEYS.PAGES) _kbBuilt.wzory = _buildWzoryKeys(); }, // [EN] Wzory gotowe przed pierwszym przełączeniem
                function () { ensureHelpSystem(); }, // [EN] help DOM/search/commands — off critical path (open buttons call ensureHelpSystem lazily)
                function () { if (STATE.activeTab === 'komenda' || (graphCommand && graphCommand.value.trim())) updateGraph(); },
                function () { renderConstants(); renderAllRecentCommands(); },
                function () { initAutocomplete(graphCommand, $('#graphCommandAC')); },
                function () { initWarsztat(); },
                function () {
                    var ws = _getWarsztat();
                    if (ws) {
                        ws.updateKreatorModeUI();
                        ws.updateKreatorPreview();
                    }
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
                evalCalcExpression: evalCalcExpression,
                setCalcExpression: setCalcExpression,
            calcEqualsExprText: _calcEqualsExprText, // tekst wracajacy do pola po = (test readback)
                evalNotepadLines: evalNotepadLines,
                npBuildWorkerCtx: _npBuildWorkerCtx,
                summarizeNotepad: function(infos) { var np = _getNotepadUI(); return np ? np.npEngine().summarize(infos) : null; }, // [EN] test: pasek Łącznie
                notepadSectionTotals: function(infos) { var np = _getNotepadUI(); return np ? np.npEngine().sectionTotals(infos) : []; },
                npRecompute: npRecompute,
                npBuildRows: npBuildRows,
                npSyncFontSize: _npSyncFontSize,
                npLayoutState: function() { var np = _getNotepadUI(); return np ? np.getLayoutState() : { seq: 0, pending: 0 }; }, // [EN] e2e: czekaj na pending===0 zamiast na timeout
                npRunEditorAction: _npRunEditorAction,
                loadFxRates: loadFxRates,
                resolveCalcCurrency: resolveCalcCurrency,
                formatFxMeta: formatFxMeta,
                buildCopyFormats: buildCopyFormats,
                appendToNotepad: appendToNotepad,
                npExport: npExport,
                workingChips: function (expr) { return _workingChips(window.MATM0_HINT.getLiveHints(expr), expr); },
                saveFunctionConst: _saveFunctionConst,
                getLiveHints: function (expr) { var H = window.MATM0_HINT; return H && H.getLiveHints ? H.getLiveHints(expr) : []; },
                fuzzySuggest: function (expr) { var H = window.MATM0_HINT; return H && H.fuzzySuggest ? H.fuzzySuggest(expr) : null; },
                acFilterStdSuggestions: acFilterStdSuggestions,
                // [EN] Cienki mostek dla test/smoke-browser-runner.js (same testy żyją poza produkcyjnym app.js)
                _smoke: {
                    compileGraphExpression: compileGraphExpression,
                    applyUnitProfile: applyUnitProfile,
                    registerCustomUnits: registerCustomUnits,
                    fxSourceLabel: fxSourceLabel,
                    resultUsedFx: _resultUsedFx,
                    npEngine: function() { var np = _getNotepadUI(); return np ? np.npEngine.apply(np, arguments) : null; },
                    npListVars: function() { var np = _getNotepadUI(); return np ? np.npListVars.apply(np, arguments) : null; },
                    npRebuildGlobals: function() { var np = _getNotepadUI(); return np ? np.npRebuildGlobals.apply(np, arguments) : undefined; },
                    npTitle: function() { var np = _getNotepadUI(); return np ? np.npTitle.apply(np, arguments) : ''; },
                    npCurrentNote: function() { var np = _getNotepadUI(); return np ? np.npCurrentNote.apply(np, arguments) : null; },
                    npExportBody: function() { var np = _getNotepadUI(); return np ? np.npExportBody.apply(np, arguments) : ''; },
                    npClampFontSize: _npClampFontSize,
                    npFillMirrorFormatted: function() { var np = _getNotepadUI(); return np ? np.npFillMirrorFormatted.apply(np, arguments) : undefined; },
                    get npTemplates() { var np = _getNotepadUI(); return np ? np.npTemplates : []; },
                    setupNpEditor: setupNpEditor,
                    npSwitchNote: npSwitchNote,
                    scheduleNotepadPersist: scheduleNotepadPersist,
                    npNewNote: npNewNote,
                    npDeleteNote: npDeleteNote,
                    get npNotes() { var np = _getNotepadUI(); return np ? np.npNotes : []; },
                    set npNotes(v) { var np = _getNotepadUI(); if (np) np.npNotes = v; },
                    get npCurrentId() { var np = _getNotepadUI(); return np ? np.npCurrentId : null; },
                    set npCurrentId(v) { var np = _getNotepadUI(); if (np) np.npCurrentId = v; },
                    get npGlobals() { var np = _getNotepadUI(); return np ? np.npGlobals : {}; },
                    set npGlobals(v) { var np = _getNotepadUI(); if (np) np.npGlobals = v; },
                    get npGlobalUnits() { var np = _getNotepadUI(); return np ? np.npGlobalUnits : {}; },
                    set npGlobalUnits(v) { var np = _getNotepadUI(); if (np) np.npGlobalUnits = v; },
                    get npBody() { var np = _getNotepadUI(); return np ? np.npBody : null; },
                },
            };
        }

    })();
