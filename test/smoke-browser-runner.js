/* ============================================================
   Smoke-test runners (parser, projekcja 3D, kalkulator + notatnik).
   Wydzielone z produkcyjnego app.js — ładowane tylko w testach
   (test/smoke-node.js i test/e2e/calc-ui.spec.js), poza ścieżką
   produkcyjną i precache Service Workera.
   ============================================================ */
(function (root) {
    'use strict';

    function attachSmokeRunners(api) {
        if (!api || !api._smoke) {
            throw new Error('window.__matm0._smoke niedostępne');
        }
        var STATE = api.state;
        var S = api._smoke;
        var parseCommandSeries = api.parseCommandSeries;
        var evalCalcExpression = api.evalCalcExpression;
        var evalNotepadLines = api.evalNotepadLines;
        var acFilterStdSuggestions = api.acFilterStdSuggestions;
        var appendToNotepad = api.appendToNotepad;
        var npBuildRows = api.npBuildRows;
        var formatFxMeta = api.formatFxMeta;
        var buildCopyFormats = api.buildCopyFormats;
        var compileGraphExpression = S.compileGraphExpression;
        var applyUnitProfile = S.applyUnitProfile;
        var registerCustomUnits = S.registerCustomUnits;
        var fxSourceLabel = S.fxSourceLabel;
        var _resultUsedFx = S.resultUsedFx;
        var _npEngine = S.npEngine;
        var _npListVars = S.npListVars;
        var _npRebuildGlobals = S.npRebuildGlobals;
        var _npTitle = S.npTitle;
        var _npCurrentNote = S.npCurrentNote;
        var _npExportBody = S.npExportBody;
        var _npClampFontSize = S.npClampFontSize;
        var _npFillMirrorFormatted = S.npFillMirrorFormatted;
        var _NP_TEMPLATES = S.npTemplates;
        var setupNpEditor = S.setupNpEditor;
        var npSwitchNote = S.npSwitchNote;
        var scheduleNotepadPersist = S.scheduleNotepadPersist;
        var npNewNote = S.npNewNote;
        var npDeleteNote = S.npDeleteNote;
        var _PARSER = (typeof window !== 'undefined' && window.MATM0_PARSER) || null;
        var _NP_FMT = (typeof window !== 'undefined' && window.MATM0_NP_FMT) || null;

        function runParserSmokeTests() {
            var cases = [
                { name: 'podzial z liczba punktow', command: 'x=120/4 | m=10/10 | @edges', expect: 'division' },
                { name: 'podzial staly bez /liczby', command: 'x=120 | co=20 | opis=otwory', expect: 'division' },
                { name: 'wieloseria', command: 'x=120/4 ;; x=120/6 | y=30', expectCount: 2 },
                { name: 'geometria punkt', command: 'punkt=150;200 | label=A', expect: 'geometry' },
                { name: 'kamera pozycyjna + kat HxV', command: 'kamera=0;0;4 | kąt=90;55 | cel=-1,5;10 | zasięg=30', expect: 'geometry' },
                { name: 'geometria siatka', command: 'siatka=400x300 | co=100x100', expect: 'geometry' },
                { name: 'funkcja sinus', command: 'f(x)=sin(x)', expect: 'function' },
                { name: 'słowo „wykres” opcjonalne', command: 'wykres x^2-3', expect: 'function' },
                { name: 'narysuj', command: 'narysuj x^2 - 3', expect: 'function' },
                { name: 'dwa wykresy po średniku', command: 'sin(x); cos(x)', expectCount: 2 },
                { name: 'prostokąt bez „=”', command: 'prostokąt 100x50', expect: 'geometry' },
                // audyt #65: tekst, którego nie rozumiemy, nie udaje funkcji (był „Tryb: funkcja” i pusty wykres)
                { name: 'nieznany tekst = unknown', command: 'podziel 240 cm na 5', expect: 'unknown' },
                { name: 'nieznany tekst w wieloserii', command: 'f(x)=x^2 ;; pole koła r=30 cm', expectCount: 2, expectLast: 'unknown' },
                { name: 'funkcja bez f(x)=', command: 'x^2-4', expect: 'function' },
            ];
            return cases.map(function(test) {
                try {
                    var parsed = parseCommandSeries(test.command);
                    var pass = !!parsed.length;
                    if (test.expect) pass = pass && parsed[0].type === test.expect;
                    if (test.expectCount) pass = pass && parsed.length === test.expectCount;
                    if (test.expectLast) pass = pass && parsed[parsed.length - 1].type === test.expectLast;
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
                // moc i energia + czas złożony w mnożeniu + skracanie stawek (Raycast 2.14–2.15)
                { expr: '2 kW * 3 h 30 min', value: 7, unit: 'kWh', tol: 1e-6 },
                { expr: '500 W * 30 min', value: 250, unit: 'Wh', tol: 1e-6 },
                { expr: '500 W na kW', value: 0.5, unit: 'kW', tol: 1e-6 },
                { expr: '10 kWh na MJ', value: 36, unit: 'MJ', tol: 1e-6 },
                { expr: '1000 J / 2 s', value: 500, unit: 'W', tol: 1e-6 },
                { expr: '7 kWh / 2 kW', value: 3.5, unit: 'h', tol: 1e-6 },
                { expr: '2 h 30 min * 2', value: 5, unit: 'h', tol: 1e-6 },
                { expr: '(2 s / 1 frame) * (50 frame / 1 s)', value: 100, unit: null, tol: 1e-6 },
                { expr: '1234 as % on 123 to 4 dp', value: 1003.252, unit: '%', tol: 1e-6 },
                { expr: '1/3 do 2 miejsc', value: 0.33, unit: null, tol: 1e-6 },
                { expr: 'hue of #12F999', value: 155.1, unit: '°', tol: 0.2 },
                { expr: 'luminance of #ffffff', value: 1, unit: null, tol: 1e-6 },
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
                // wykład AIE (paczka B): podstawienie t = n! i t = ∛(n + 1) — „dowolny ciąg aₙ → ∞”
                { expr: 'lim n→∞ 5/(3+n!)', value: 0, tol: 1e-12 },
                { expr: 'lim n→∞ (1+e/n!)^(n!)', value: Math.exp(Math.E), tol: 1e-9 },
                { expr: 'lim n→∞ (1+1/∛(n+1))^(∛(n+1))', value: Math.E, tol: 1e-12 },
                // etap C1: nowy silnik — 0 · ∞, potęga przez e (0⁰, 1^∞ z funkcjami), de l'Hospital z eˣ i ln, znane granice
                { expr: 'lim x→∞ x*e^(-x)', value: 0, tol: 1e-12 },
                { expr: 'lim x→0+ x*ln(x)', value: 0, tol: 1e-12 },
                { expr: 'lim x→0+ x^x', value: 1, tol: 1e-12 },
                { expr: 'lim x→0 cos(x)^(1/x^2)', value: Math.exp(-0.5), tol: 1e-12 },
                { expr: 'lim x→∞ x^2/e^x', value: 0, tol: 1e-12 },
                { expr: 'lim x→0 (x-sin(x))/x^3', value: 1 / 6, tol: 1e-9 },
                { expr: 'lim x→0 sin(5x)/sin(2x)', value: 2.5, tol: 1e-9 },
                // etap C2: pole między krzywymi i pod wykresem, biegun po skróceniu, sinh w granicy
                { expr: 'pole między x^2 i x', value: 1 / 6, tol: 1e-12 },
                { expr: 'pole między x^3 i x', value: 0.5, tol: 1e-12 },        // dwa kawałki, wykresy zamieniają się miejscami
                { expr: 'pole pod x^2-1 od 0 do 2', value: 2, tol: 1e-12 },    // część pod osią liczona z minusem
                { expr: 'pole pod sin(x) od 0 do pi', value: 2, tol: 1e-9 },
                { expr: 'lim x→0 sinh(x)/x', value: 1, tol: 1e-12 },
                // etap D3c: zapis f′(a) z wykładu (pochodna w punkcie, dokładny pierwiastek: 1/(2√4) = 1/4)
                { expr: "f(x)=√x, f'(4)", value: 0.25, tol: 1e-12 },
                { expr: "f'(2) dla f(x)=x^3", value: 12, tol: 1e-12 },
                // etap D3a: podstawienie t = 1/x, znana granica z u = c·tᵏ
                { expr: 'lim x→∞ x*sin(1/x)', value: 1, tol: 1e-12 },
                { expr: 'lim x→∞ x^2*(1-cos(1/x))', value: 0.5, tol: 1e-12 }, // podstawienie, potem de l'Hospital dwa razy
                { expr: 'lim x→0 sin(3x^2)/x^2', value: 3, tol: 1e-12 },
                // etap D4b: suma sinusów (cosinusów) na iloczyn w „uprość”; wcześniej „nie rozwiążę”
                { expr: 'uprość sin(3x) - sin(x)', text: '2cos(2x) · sin(x)' },
                { expr: 'uprość cos(x)+cos(3x)', text: '2cos(2x) · cos(x)' },
                { expr: 'uprość cos(x)-cos(2x)', text: '2sin(3x/2) · sin(x/2)' }, // minus z kąta: sin(−x/2) = −sin(x/2)
                // etap D4a: ciągłość w punkcie (jeden wzór, kilka wzorów, parametr)
                { expr: 'ciągłość (x^2-1)/(x-1) w punkcie 1', text: 'Funkcja nie jest ciągła w x = 1' }, // f(1) nie istnieje, granica 2
                { expr: 'ciągłość f(x) = x^2 dla x<1; 2x-1 dla x≥1 w punkcie 1', text: 'Funkcja jest ciągła w x = 1' },
                { expr: 'czy funkcja x^2 dla x<1, 3x dla x>=1 jest ciągła w x=1', text: 'Funkcja nie jest ciągła w x = 1' }, // skok 1 ≠ 3
                { expr: 'dla jakiego a funkcja ax+1 dla x<1; x^2 dla x≥1 jest ciągła w punkcie 1', text: 'a = 0' },
                { expr: 'całka e^x*sin(x) od 0 do pi', value: (Math.exp(Math.PI) + 1) / 2, tol: 1e-9 }, // całka cykliczna
                { expr: 'uprość √8', value: 2 * Math.SQRT2, tol: 1e-9 },
                // podręcznik: przykłady „Spróbuj” z liczbą w wyniku (js/step-formulas.js)
                { expr: 'kroki 20% z 150', value: 30 },
                { expr: 'kroki 150 + 20%', value: 180 },
                { expr: 'nwd(12, 18)', value: 6 },
                // etap B v1.08.28: okres funkcji (wartość T w radianach) i jedynka trygonometryczna z liczbą
                { expr: 'okres sin(2x)+cos(3x)', value: 2 * Math.PI, tol: 1e-9 },
                { expr: 'okres tg(3x)', value: Math.PI / 3, tol: 1e-9 },
                // klawiatura „Wzory” (etap 2a): polskie nazwy funkcji, |x|, n!, log o podstawie, sin²x, mod
                { expr: 'tg(pi/4)', value: 1, tol: 1e-9 },
                { expr: 'φ^2 - φ', value: 1, tol: 1e-12 },        // złota liczba (wykład AIE): φ² = φ + 1
                { expr: '2phi', value: 3.2360679775, tol: 1e-9 },
                { expr: 'π²', value: 9.8696044011, tol: 1e-9 },     // indeks górny po π/φ to potęga
                { expr: 'ctg(pi/4)', value: 1, tol: 1e-9 },
                { expr: 'arctg(1)', value: 45, tol: 1e-9 },     // domyślnie stopnie (decyzja 2026-11-24)
                { expr: 'arcsin(1)', value: 90, tol: 1e-9 },
                { expr: 'arcctg(1)', value: 45, tol: 1e-9 },    // klawisz arcctg (2026-12-07); wartości w (0°, 180°)
                { expr: 'arcctg(-1)', value: 135, tol: 1e-9 },
                { expr: 'sec(60)', value: 2, tol: 1e-9 },
                { expr: 'sin(29°60′)', value: 0.5, tol: 1e-12 },  // klawisz ′: minuty kątowe (30°30′ = 30,5°)
                { expr: 'tg(44°59′60″)', value: 1, tol: 1e-12 },
                { expr: 'cosec(30)', value: 2, tol: 1e-9 },     // csc/cosec też w stopniach (wcześniej csc(30) w radianach)
                // etap D1 (wykład, 2026-12-11): stopnie rozstrzyga argument funkcji, nie tekst — √ i nawiasy w środku to dalej stopnie
                { expr: 'arcsin(√2/2)', value: 45, tol: 1e-9 },  // wcześniej 0,785 (radiany) — klasa „nawias/√ w argumencie”
                { expr: 'sin(√900)', value: 0.5, tol: 1e-12 },
                { expr: 'sin(arcsin(0,5))', value: 0.5, tol: 1e-12 },
                { expr: 'sin(1 rad)', value: Math.sin(1), tol: 1e-12 }, // jawne radiany zostają radianami
                { expr: 'arc tg(1)', value: 45, tol: 1e-9 },     // zapis z wykładu (ze spacją); wcześniej 0,01745
                { expr: 'pochodna arcctg(x) w punkcie 1', value: -0.5, tol: 1e-12 }, // wcześniej „−acr/sin²(x)”
                // etap D2 (wykład): odwrotna, ZW i dziedzina z rejestru funkcji (js/math-fns.js)
                { expr: 'funkcja odwrotna 2^x', text: 'f⁻¹(x) = log₂(x), x > 0' },
                { expr: 'odwrotna e^x', text: 'f⁻¹(x) = ln(x), x > 0' },
                { expr: 'odwrotna x^3', text: 'f⁻¹(x) = ∛x' },
                { expr: 'odwrotna ln(x)', text: 'f⁻¹(x) = e^x' },
                { expr: 'zbiór wartości arcsin(x)', text: 'ZW = ⟨−π/2, π/2⟩' },
                { expr: 'zbiór wartości arcctg(x)', text: 'ZW = (0, π)' },
                { expr: 'dziedzina arcctg(x)', text: 'D = ℝ' },            // wcześniej „nie rozwiążę” (lista nazw zamiast rejestru)
                // etap D2b: różnowartościowość (kontrprzykład z wykładu), suma arcusów, pochodna potęgi
                { expr: 'różnowartościowość x/(x^2+1)', text: 'Funkcja nie jest różnowartościowa' },
                { expr: 'czy funkcja x^3 jest różnowartościowa', text: 'Funkcja różnowartościowa' },
                { expr: 'uprość arcsin(x)+arccos(x)', text: 'π/2' },
                { expr: 'pochodna ∛x', text: 'f′(x) = 1/(3∛x²)' },
                { expr: 'pochodna x^a', text: 'f′(x) = a · x^(a − 1)' },
                { expr: 'pochodna ∛x w x=8', value: 1 / 12, tol: 1e-12 },
                // etap kotwic: klawisze pochodnych wstawiają zapis Leibniza — d/dx z punktem i d^2/dx^2 liczą jak „pochodna …”
                { expr: 'd/dx x^2 w x=3', value: 6, tol: 1e-12 },
                { expr: 'd/dt t^3', text: 'f′(t) = 3t²' },
                { expr: 'd^2/dx^2 x^3', text: 'f″(x) = 6x' },
                { expr: 'lim t→2 t^2', value: 4, tol: 1e-12 }, // wariant lim □→□: zmienna wpisana w okienko
                // pochodne kompleksowo (pierwiastki n-tego stopnia, log_b, zapis z kartki, przesunięte dziedziny)
                { expr: 'pochodna ⁵√x', text: 'f′(x) = 1/(5x^(4/5))' },
                { expr: 'pochodna root(5, x)', text: 'f′(x) = 1/(5x^(4/5))' },
                { expr: 'pochodna log₂ x', text: 'f′(x) = 1/(x · ln(2))' },
                { expr: 'pochodna log_(1/2)(x)', text: 'f′(x) = 1/(x · ln(1/2))' },
                { expr: 'obliczyć pochodną funkcji f(x) = x^3 sin x', text: 'f′(x) = 3x² · sin(x) + x³ · cos(x)' },
                { expr: "f(x) = sin^5 x, f'(x)", text: 'f′(x) = 5 · cos(x) · sin⁴(x)' },
                { expr: 'pochodna arcsin(3x) w x=0', value: 3, tol: 1e-12 },
                { expr: 'pochodna ln(x - 10) w x=12', value: 0.5, tol: 1e-12 },
                { expr: 'pochodna √(x^2) w x=-3', value: -1, tol: 1e-12 },
                { expr: 'pochodna arctan(sqrt(ln(x))) w x=2', value: 1 / (4 * Math.sqrt(Math.log(2)) * (Math.log(2) + 1)), tol: 1e-6 },
                { expr: 'odchylenie(2; 4; 4; 4; 5; 5; 7; 9)', value: 2, tol: 1e-12 }, // całej grupy, jak w liceum
                { expr: 'wariancja(1; 2; 3)', value: 2 / 3, tol: 1e-12 },
                { expr: 'delta x^2-4x+3', value: 4 },
                { expr: '0,1(6) na ułamek', value: 1 / 6, tol: 1e-12 }, // etap A: ułamek okresowy
                { expr: 'XIV na arabskie', value: 14 },
                { expr: 'odległość (1;2) i (4;6)', value: 5, tol: 1e-12 },
                { expr: 'rozwiąż e^x=5', value: Math.log(5), tol: 1e-12 },   // etap A: e i ln w równaniach
                { expr: 'rozwiąż log(x)+log(x-3)=1', value: 5 },
                { expr: 'schemat Bernoulliego n=5 k=2 p=1/2', value: 5 / 16, tol: 1e-12 },
                { expr: 'suma 10 wyrazów a_n=2n+1', value: 120 },
                { expr: 'x^2+1 dla x=3', value: 10 },           // klawisz f(a)
                { expr: 'pochodna x^3 w x=2', value: 12 },      // klawisz f′(a)
                { expr: 'pochodna druga x^4 w x=1', value: 12 },
                { expr: 'pochodna sinh(x) w x=1', value: Math.cosh(1), tol: 1e-9 }, // etap C1: hiperboliczne
                { expr: 'pochodna tgh(x) w x=0', value: 1, tol: 1e-9 },
                { expr: 'pochodna x^x w x=2', value: 4 * (Math.log(2) + 1), tol: 1e-9 }, // u^w = e^(w ln u)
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
                // K1+K2: pełna trygonometria/hiperboliczne, sign, log o podstawie ułamkowej
                { expr: 'sign(-3)', value: -1 },
                { expr: 'ctgh(1)', value: 1 / Math.tanh(1), tol: 1e-12 },
                { expr: 'arsinh(0)', value: 0, tol: 1e-12 },
                { expr: 'log_(1/2)(8)', value: -3, tol: 1e-12 },
                { expr: 'cos²(0)', value: 1, tol: 1e-12 },
                { expr: 'sin^2(pi/2)+cos^2(pi/2)', value: 1, tol: 1e-12 },
                { expr: '10 mod 3', value: 1 },
                { expr: '-7 mod 3', value: 2 },                          // reszta matematyczna (≥ 0), jak na lekcji
                // naprzemienność szyku offline, miejscowniki jednostek i warianty matmy (Task 2)
                { expr: 'przelicz 2 kg na lb', value: 4.409245243697551, unit: 'lb', tol: 1e-5 },
                { expr: '2000 ml w litrach', value: 2, unit: 'litry' },
                { expr: 'brutto z 1000', value: 1230 },
                { expr: '150 - 20% rabatu', value: 120 },
                { expr: 'granica przy x→0 sin(x)/x', value: 1, tol: 1e-9 },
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
            // etap D3b: granica z parametrem — wynik jest wzorem (bramka liczbowa dla kilku wartości parametru w runNative)
            results.push({ expr: 'lim n→∞ (1+x/n)^n → e^x', pass: wdText('lim n→∞ (1+x/n)^n') === 'e^x', got: wdText('lim n→∞ (1+x/n)^n') });
            results.push({ expr: 'lim t→0 (sin(x+t)-sin(x))/t → cos(x)', pass: wdText('lim t→0 (sin(x+t)-sin(x))/t') === 'cos(x)', got: wdText('lim t→0 (sin(x+t)-sin(x))/t') });
            results.push({ expr: 'lim x→0 1/x → granica nie istnieje', pass: wdText('lim x→0 1/x') === 'granica nie istnieje', got: wdText('lim x→0 1/x') });
            results.push({ expr: 'najbliższy poniedziałek → poniedziałek', pass: /poniedzia[łl]ek/.test(wdText('najbliższy poniedziałek')), got: wdText('najbliższy poniedziałek') });
            results.push({ expr: 'następna środa → środa', pass: /środa/.test(wdText('następna środa')), got: wdText('następna środa') });
            results.push({ expr: 'poprzedni piątek → piątek', pass: /pi[ąa]tek/.test(wdText('poprzedni piątek')), got: wdText('poprzedni piątek') });
            results.push({ expr: 'który dzień tygodnia 25.12.2026 → piątek', pass: /25\.12\.2026.*pi[ąa]tek/.test(wdText('który dzień tygodnia 25.12.2026')), got: wdText('który dzień tygodnia 25.12.2026') });
            // Strefy czasowe — offset Londyn↔Tokio zależy od DST (8h lato / 9h zima), więc nie
            // sprawdzamy konkretnej godziny; sprawdzamy format HH:MM + etykietę strefy docelowej.
            results.push({ expr: '17:00 w Londynie na Tokio → HH:MM (Tokio)', pass: /^\d{2}:\d{2} \(Tokio(, jutro|, wczoraj)?\)$/.test(wdText('17:00 w Londynie na Tokio')), got: wdText('17:00 w Londynie na Tokio') });
            results.push({ expr: 'która godzina w Tokio → HH:MM (Tokio)', pass: /^\d{2}:\d{2} \(Tokio(, jutro|, wczoraj)?\)$/.test(wdText('która godzina w Tokio')), got: wdText('która godzina w Tokio') });
            // Naprzemienność szyku z wynikiem tekstowym (Task 2) i pochodna wyższego rzędu (K1+K2)
            results.push({ expr: 'druga pochodna x^4 → f″(x) = 12x²', pass: wdText('druga pochodna x^4') === 'f″(x) = 12x²', got: wdText('druga pochodna x^4') });
            results.push({ expr: 'd^3/dx^3 x^4 → f‴(x) = 24x', pass: wdText('d^3/dx^3 x^4') === 'f‴(x) = 24x', got: wdText('d^3/dx^3 x^4') });
            results.push({ expr: 'rozłóż na czynniki x^2-4 → (x − 2)(x + 2)', pass: wdText('rozłóż na czynniki x^2-4') === '(x − 2)(x + 2)', got: wdText('rozłóż na czynniki x^2-4') });
            results.push({ expr: 'przyciemnij o 20% #12F999 → #04A160', pass: wdText('przyciemnij o 20% #12F999') === '#04A160', got: wdText('przyciemnij o 20% #12F999') });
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
            // Moduł abs(...), indeksy dolne i ciągi (Paczka 1+2)
            [
                { expr: 'abs(x-2)=5', text: 'x₁ = −3, x₂ = 7' },
                { expr: 'abs(x-2)<=3', text: 'x ∈ ⟨−1, 5⟩' },
                { expr: '2a_1+4=10', text: 'a₁ = 3' },
                { expr: 'a_1+r=5; a_1+3r=11', text: 'a₁ = 2, r = 3' },
                { expr: 'a_n=2n+1', text: 'a₁ = 3, a₂ = 5, a₃ = 7, a₄ = 9, a₅ = 11' },
                { expr: 'a_n=1/sqrt(5)(((1+sqrt(5))/2)^n-((1-sqrt(5))/2)^n)', text: 'a₁ = 1, a₂ = 1, a₃ = 2, a₄ = 3, a₅ = 5' },
                { expr: 'C(5; 2)', text: '10' },
                { expr: 'V(5; 2)', text: '20' },
                { expr: 'P(5)', text: '120' },
                { expr: 'Σ(k=1..5) k^2', text: '55' },
                { expr: 'Σ k=1..10 k²', text: '385' }, // audyt #90: suma sigma bez nawiasu wokół granic
                { expr: 'Σ(k=1..n) k', text: 'n(n + 1)/2' },
                { expr: 'ciąg 2; 5; 8; 11', text: 'aₙ = 3n − 1, kolejny: 14' },
                { expr: 'ciąg 3; 6; 12; 24', text: 'aₙ = 3 · 2^(n − 1), kolejny: 48' },
                // wykład AIE (paczka C): monotoniczność przez znak aₙ₊₁ − aₙ, ciąg z ułamków, liczby pierwsze
                { expr: 'monotoniczność (2n+5)/(3n+1)', text: 'ciąg malejący, ograniczony' },
                { expr: 'ciąg 3/2; 4/3; 5/4; 6/5', text: 'aₙ = (n + 2)/(n + 1), kolejny: 7/6' }
            ].forEach(function(t) {
                try {
                    var rs = evalCalcExpression(t.expr);
                    results.push({ expr: t.expr + ' (indeksy/moduł)', pass: rs.text === t.text, got: rs.text });
                } catch (err) { results.push({ expr: t.expr + ' (indeksy/moduł)', pass: false, error: err.message }); }
            });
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
            // audyt #64: goła liczba przy kwotach to parametr (osoby: 6) — poza sumą, suma zostaje w zł, dymek wskazuje pominiętą linię
            results.push({ expr: 'sum-unit: goła liczba przy kwotach poza sumą → 100 zł', pass: sumMix[2].value === 100 && /zł/i.test(sumMix[2].text) && JSON.stringify(sumMix[2].sumExcluded) === '[2]', got: sumMix[2].text + ' ' + JSON.stringify(sumMix[2].sumExcluded) });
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
            var savedGlobals = S.npGlobals, savedGlobalUnits = S.npGlobalUnits, savedNotesG = S.npNotes;
            // (a) w obrębie jednej notatki: @def + użycie poniżej; @def nie jest pozycją sumy
            S.npGlobals = {}; S.npGlobalUnits = {};
            var gl = evalNotepadLines(['@stawka: 50', 'Koszt: @stawka * 3', 'razem'].join('\n'));
            results.push({ expr: 'globalne: @stawka → koszt=150', pass: gl[1].value === 150, got: gl[1].text });
            results.push({ expr: 'globalne: @def nie wlicza się do „razem" (=150)', pass: gl[2].value === 150, got: gl[2].text });
            // (b) cross-notatka: globalna z innej notatki widoczna po seedzie _npGlobals
            S.npGlobals = { stawka: 50 }; S.npGlobalUnits = {};
            var gl2 = evalNotepadLines('Wycena: @stawka * 4');
            results.push({ expr: 'globalne: cross-notatka @stawka*4=200', pass: gl2[0].value === 200, got: gl2[0].text });
            // (c) izolacja: zmienna LOKALNA nie staje się globalna; @def-y tak (wraz z walutą/jednostką)
            S.npNotes = [{ id: 'a', text: '@stawka: 180 zł\nPaliwo: 100' }, { id: 'b', text: 'Czynsz: 2000' }];
            _npRebuildGlobals();
            var glUnit = evalNotepadLines('Praca: @stawka * 16');
            var glList = _npListVars('Praca: @stawka * 16');
            results.push({ expr: 'globalne: rebuild zbiera tylko @ (stawka), nie lokalne (paliwo/czynsz)', pass: S.npGlobals.stawka === 180 && S.npGlobals.paliwo === undefined && S.npGlobals.czynsz === undefined, got: JSON.stringify(S.npGlobals) });
            results.push({ expr: 'globalne: cross-notatka zachowuje walutę (@stawka: 180 zł → 2 880,00 zł)', pass: glUnit[0].value === 2880 && glUnit[0].unit === 'zł' && glList.globalUnits.stawka === 'zł', got: JSON.stringify({ text: glUnit[0].text, unit: glUnit[0].unit, gu: glList.globalUnits }) });
            S.npGlobals = savedGlobals; S.npGlobalUnits = savedGlobalUnits; S.npNotes = savedNotesG;
        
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
            var savedNotesB = JSON.parse(JSON.stringify(S.npNotes)), savedIdB = S.npCurrentId;
            S.npNotes = [{ id: 'tappend', text: '2+2', updatedAt: Date.now() }];
            S.npCurrentId = 'tappend';
            appendToNotepad('3+3', { open: false, focus: false, silent: true });
            var noteApp = _npCurrentNote();
            var appendOk = noteApp && noteApp.text.indexOf('3+3') >= 0 &&
                evalNotepadLines(noteApp.text).some(function(x) { return x.value === 6; });
            results.push({ expr: 'T1-2 appendToNotepad', pass: appendOk, got: noteApp ? noteApp.text : null });
            S.npNotes = savedNotesB; S.npCurrentId = savedIdB;
            // Przełączanie notatek — treść docelowej nie może zostać nadpisana przez poprzednią
            var savedNotesSw = JSON.parse(JSON.stringify(S.npNotes)), savedIdSw = S.npCurrentId;
            var hadNotepadOpen = document.body.classList.contains('notepad-open');
            S.npNotes = [
                { id: 'sw-a', text: 'Treść notatki A', updatedAt: 1 },
                { id: 'sw-b', text: 'Treść notatki B', updatedAt: 2 }
            ];
            S.npCurrentId = 'sw-a';
            document.body.classList.add('notepad-open');
            setupNpEditor();
            npBuildRows('Treść notatki A');
            npSwitchNote('sw-b');
            var noteA = S.npNotes.filter(function(x) { return x.id === 'sw-a'; })[0];
            var noteB = S.npNotes.filter(function(x) { return x.id === 'sw-b'; })[0];
            var switchOk = S.npCurrentId === 'sw-b' && noteA && noteB &&
                noteA.text === 'Treść notatki A' && noteB.text === 'Treść notatki B' &&
                S.npBody && S.npBody.value === 'Treść notatki B';
            if (!hadNotepadOpen) document.body.classList.remove('notepad-open');
            S.npNotes = savedNotesSw; S.npCurrentId = savedIdSw;
            results.push({ expr: 'npSwitchNote nie nadpisuje docelowej', pass: switchOk, got: switchOk ? 'ok' : JSON.stringify({ a: noteA && noteA.text, b: noteB && noteB.text, ed: S.npBody && S.npBody.value }) });
            // Debounce persist — szybka nowa notatka nie może wlać starej treści do świeżej
            var savedNotesDb = JSON.parse(JSON.stringify(S.npNotes)), savedIdDb = S.npCurrentId;
            var hadOpenDb = document.body.classList.contains('notepad-open');
            S.npNotes = [{ id: 'db-a', text: 'DEB_A', updatedAt: 1 }];
            S.npCurrentId = 'db-a';
            document.body.classList.add('notepad-open');
            setupNpEditor();
            npBuildRows('DEB_A_EDIT');
            scheduleNotepadPersist();
            npNewNote();
            var dbA = S.npNotes.filter(function(x) { return x.id === 'db-a'; })[0];
            var dbNew = _npCurrentNote();
            var debounceOk = dbA && dbA.text === 'DEB_A_EDIT' && dbNew && dbNew.text === '';
            if (!hadOpenDb) document.body.classList.remove('notepad-open');
            S.npNotes = savedNotesDb; S.npCurrentId = savedIdDb;
            results.push({ expr: 'npNewNote + debounce persist', pass: debounceOk, got: debounceOk ? 'ok' : JSON.stringify({ a: dbA && dbA.text, n: dbNew && dbNew.text }) });
            // T3-14 — eksport Markdown
            var savedNotesE = JSON.parse(JSON.stringify(S.npNotes)), savedIdE = S.npCurrentId;
            S.npNotes = [{ id: 'e1', text: 'Netto: 100\nVAT: 23', updatedAt: Date.now() }];
            S.npCurrentId = 'e1';
            var mdOut = _npExportBody('md');
            results.push({ expr: 'T3-14 _npExportBody(md)', pass: mdOut.indexOf('## ') === 0 && mdOut.indexOf('Netto') > 0, got: mdOut.slice(0, 48) });
            S.npNotes = [{ id: 'e2', text: 'A: 100\nB: 50\nrazem', updatedAt: Date.now() }];
            S.npCurrentId = 'e2';
            var mdComp = _npExportBody('md', true);
            var mdCompOk = mdComp.indexOf('→') > 0 && /\b150\b/.test(mdComp);
            results.push({ expr: 'T3-14 v2 _npExportBody(md, wyniki)', pass: mdCompOk, got: mdComp.replace(/\n/g, ' | ').slice(0, 72) });
            var txtComp = _npExportBody('txt', true);
            results.push({ expr: 'T3-14 v2 _npExportBody(txt, wyniki)', pass: txtComp.indexOf('\t→ ') > 0 && /\b150\b/.test(txtComp), got: txtComp.replace(/\n/g, ' | ').slice(0, 72) });
            S.npNotes = savedNotesE; S.npCurrentId = savedIdE;
            // T3-13 — szablon faktury ma „Razem" / linie VAT
            var tplVat = _NP_TEMPLATES.filter(function(t) { return t.id === 'faktura'; })[0];
            results.push({ expr: 'T3-13 szablon faktura', pass: !!(tplVat && tplVat.text.indexOf('VAT') >= 0), got: tplVat && tplVat.title });
            // T6-2 — usunięcie wiersza (symulacja splice) nie psuje evalNotepadLines
            var t6lines = 'A: 10\nB: 20\nrazem'.split('\n');
            t6lines.splice(1, 1);
            var t6eval = evalNotepadLines(t6lines.join('\n'));
            results.push({ expr: 'T6-2 delete line eval', pass: t6eval[1] && t6eval[1].value === 10, got: t6eval[1] && t6eval[1].value });
            // T6-2 — npDeleteNote zostawia co najmniej jedną notatkę
            var savedNotesT6 = JSON.parse(JSON.stringify(S.npNotes)), savedIdT6 = S.npCurrentId;
            S.npNotes = [{ id: 'n1', text: 'x', updatedAt: 1 }, { id: 'n2', text: 'y', updatedAt: 2 }];
            S.npCurrentId = 'n1';
            npDeleteNote('n1');
            var t6delOk = S.npNotes.length >= 1 && S.npCurrentId === 'n2';
            S.npNotes = savedNotesT6; S.npCurrentId = savedIdT6;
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
            // Miks waluty z jednostką fizyczną w sumie — NIE liczymy na siłę (value i unit = null).
            // „12 zł / 2 kg” to stawka 6 zł/kg (audyt #62: waluta jako wymiar) — test w test/engine-units.js.
            ['12 gb - 12 zł', '12 zł + 5 kg'].forEach(function(ex) {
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
                { expr: '1\u00a0111\u00a0111\u00a011', value: 111111111, unit: null }, // audyt #78: wynik po „=” w polu i ⌫ — nasz separator (NBSP) po edycji
                { expr: '12\u00a034\u00a05 + 1', value: 12346, unit: null },          // cyfra dopisana w środku grupy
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
                { expr: 'brutto 1230 na netto', value: 1000 }, // audyt #46
                { expr: 'netto z 1230', value: 1000 },         // audyt #46
                { expr: '176,666667 °C', value: 176.666667 },  // audyt #34 round-trip
                { expr: '-10 °F', value: -10 },                // audyt #34 round-trip
                { expr: '2 cups to ml', value: 473.176473 },   // audyt #55 kuchnia EN
                { expr: '2 szklanki na ml', value: 500 },      // audyt #55 kuchnia PL
                { expr: '12 V * 2,5 A', value: 30 },           // audyt #56 elektryka V*A=W
                { expr: '100 km/h * 1/2 h', value: 50, unit: 'km' },          // ułamek przy jednostce: pół godziny
                { expr: '100 km / 2 h', value: 50, unit: 'km/h' },            // tu kreska dzieli przez 2 h
                { expr: '2000 W / 230 V', value: 8.695652, unit: 'A', tol: 1e-5 }, // nie 8695,652 mA
                { expr: '2000 W / 230 V na A', value: 8.695652, unit: 'A', tol: 1e-5 },
                { expr: '500 N / 2 m^2', value: 250 },         // audyt #56 ciśnienie N/m²=Pa
                { expr: '100 kPa na bar', value: 1 },          // audyt #56 ciśnienie kPa→bar
                { expr: '180 zł + 15% napiwku na 4 osoby', value: 51.75 }, // audyt #57 rachunek z napiwkiem
                { expr: '15% napiwku od 180 zł na 4', value: 51.75 },      // audyt #57 bez słowa „osoby”
                { expr: '100 zł netto', value: 81.3 },        // samo „netto” = netto z tej kwoty (bez zmian)
                { expr: '2+2?', value: 4 },                   // pytajnik na końcu to nie działanie
                { expr: '12:00 - 13:30', text: '-1 h 30 min' }, // odejmowanie, nie przez północ
                { expr: '-1 h 30 min', value: -1.5 },         // nasz wynik po „=” wraca w całości ujemny
                { expr: '1 lb', value: 453.59237 },           // w g, nie 453 592,37 mg
                { expr: '10 km / 3', value: 3333.333333333333 }, // w m, nie mm
                { expr: 'C3H8 + O2 -> CO2 + H2O', text: 'C₃H₈ + 5O₂ → 3CO₂ + 4H₂O' }, // chemia K1: bilansowanie
                { expr: 'H2+O2->H2O', text: '2H₂ + O₂ → 2H₂O' }, // plus bez spacji to plus, nie ładunek; reakcja tylko ze strzałką
                { expr: 'MnO4^- + Fe^2+ + H^+ -> Mn^2+ + Fe^3+ + H2O', text: 'MnO₄⁻ + 5Fe²⁺ + 8H⁺ → Mn²⁺ + 5Fe³⁺ + 4H₂O' }, // jony: bilans ładunku
                { expr: 'Na + Cl2 -> NaBr', text: 'Nie da się zbilansować: Cl jest tylko po lewej stronie' }, // komunikat zamiast zgadywania
                { expr: 'M(H2O)', value: 18.015 }, // audyt 2027-01
                { expr: '20 procent ze 150', value: 30 },
                { expr: 'wzrost z 80 na 100', value: 25 },
                { expr: '5000 na rękę na brutto', value: 6850.14 },
                { expr: '4 m x 5 m', value: 20 },
                { expr: '2000 W przez 3 godziny po 1,10 zł za kWh', value: 6.6 },
                { expr: 'masa molowa CuSO4*5H2O', value: 249.677 }, // hydrat, masy CIAAW
                { expr: 'stopnie utlenienia K2Cr2O7', text: 'K\u00a0+I, Cr\u00a0+VI, O\u00a0−II' }, // chemia K2a: reguły IUPAC, jon Cr₂O₇²⁻ osobno
                { expr: 'stopnie utlenienia NH4NO3', text: 'N\u00a0−III\u00a0(NH₄⁺), N\u00a0+V\u00a0(NO₃⁻), H\u00a0+I, O\u00a0−II' }, // ten sam pierwiastek w dwóch jonach
                { expr: 'stopnie utlenienia FeS2', text: 'Fe\u00a0+II, S\u00a0−I' }, // piryt: Fe +IV nie istnieje, więc S −I
                { expr: 'stopień utlenienia Mn w KMnO4', text: 'Mn\u00a0+VII' }, // jeden pierwiastek
                { expr: 'stopnie utlenienia Cu + HNO3 -> Cu(NO3)2 + NO + H2O', text: 'Cu:\u00a00\u00a0→\u00a0+II\u00a0(utlenianie), N:\u00a0+V\u00a0→\u00a0+II\u00a0(redukcja)' }, // rozpoznanie redoksu
                { expr: 'KMnO4 + HCl -> KCl + MnCl2 + Cl2 + H2O', text: '2KMnO₄ + 16HCl → 2KCl + 2MnCl₂ + 5Cl₂ + 8H₂O' }, // chemia K2b: bilans elektronowy
                { expr: 'MnO4^- + Fe^2+ -> Mn^2+ + Fe^3+ w środowisku kwaśnym', text: 'MnO₄⁻ + 5Fe²⁺ + 8H⁺ → Mn²⁺ + 5Fe³⁺ + 4H₂O' }, // chemia K2c: dopisywanie H⁺ i H₂O
                { expr: 'Cl2 -> Cl^- + ClO3^- w środowisku zasadowym', text: '3Cl₂ + 6OH⁻ → 5Cl⁻ + ClO₃⁻ + 3H₂O' }, // chemia K2c: dysproporcjonowanie w zasadzie
                { expr: 'MnO4^- + I^- -> MnO2 + IO3^- w środowisku obojętnym', text: '2MnO₄⁻ + I⁻ + H₂O → 2MnO₂ + IO₃⁻ + 2OH⁻' }, // chemia K2c: środowisko obojętne
                { expr: 'KMnO4 + H2O2 + H2SO4 -> K2SO4 + MnSO4 + O2 + H2O', text: '2KMnO₄ + 5H₂O₂ + 3H₂SO₄ → K₂SO₄ + 2MnSO₄ + 5O₂ + 8H₂O' }, // decyzja 3: bilans elektronowy przy wielu rozwiązaniach
                { expr: 'MnO4^- + Fe^2+ -> Mn^2+ + Fe^3+', text: 'Podaj środowisko' }, // decyzja 2: nie zgadujemy środowiska
            ].forEach(function(t) {
                var r = evalCalcExpression(t.expr) || {};
                var pass = 'text' in t && t.text !== null ? r.text === t.text
                    : t.value === null ? r.value == null && !r.text
                    : r.value != null && Math.abs(r.value - t.value) <= (t.tol || 1e-6) && (!('unit' in t) || r.unit === t.unit);
                results.push({ expr: t.expr + ' (sens wyniku)', pass: pass, got: r.text || r.value + ' ' + r.unit });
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
            var sDegRad = evalCalcExpression('sin(30° rad)'); // audyt #81: brak znaku ° w wyniku
            results.push({ expr: 'sin(30° rad)', pass: Math.abs(sDegRad.value - Math.sin(30)) < 1e-9 && !sDegRad.unit, got: sDegRad.value + ' ' + sDegRad.unit });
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
            // Task 2 (klawiatura K1+K2): pochodna n-tego rzędu, log_□(□), mieszane / okresowe / C(n;k) w wyrażeniach
            [
                { expr: 'log_(1/2)(8)', value: -3 }, // podstawa wymierna logarytmu
                { expr: 'log_(0,5)(4)', value: -2 }, // podstawa dziesiętna logarytmu
                { expr: 'log_0.5(4)', value: -2 }, // nieopakowana podstawa dziesiętna z kropką (nie ułamek okresowy)
                { expr: 'log_0,5(4)', value: -2 }, // nieopakowana podstawa dziesiętna z przecinkiem
                { expr: 'log0.5(4)', value: -2 }, // podstawa dziesiętna bez podkreślnika
                { expr: 'log_(0.(3))(9)', value: -2, tol: 1e-9 }, // okresowy w podstawie w nawiasie
                { expr: 'log_10.5(1)', value: 0, tol: 1e-9 }, // dwucyfrowa podstawa dziesiętna z całkowitym argumentem
                { expr: 'log_12.5(12.5)', value: 1, tol: 1e-9 }, // dwucyfrowa podstawa dziesiętna
                { expr: '1 2/3 + 1/3', value: 2 },
                { expr: '1 2/3 − 1/3', value: 4 / 3, tol: 1e-9 }, // liczba mieszana z minusem typograficznym
                { expr: '5 − 1 2/3', value: 10 / 3, tol: 1e-9 },
                { expr: '6 ÷ 1 1/2', value: 4, tol: 1e-9 },
                { expr: '2 · 1 1/2', value: 3, tol: 1e-9 },
                { expr: '0.(3) + 1/3', value: 2 / 3, tol: 1e-9 }, // okresowy w wyrażeniu
                { expr: '0,1(6) + 5/6', value: 1, tol: 1e-9 },
                { expr: 'C(5;2) + C(5;3)', value: 20 }, // kombinatoryka jako funkcja numeryczna
                { expr: '2 * C(5;2)', value: 20 },
            ].forEach(function(t) {
                var r2 = evalCalcExpression(t.expr);
                var tol2 = t.tol || 1e-12;
                results.push({ expr: t.expr, pass: r2 && r2.value != null && Math.abs(r2.value - t.value) <= tol2, got: r2 && r2.value });
            });
            try {
                var logXFn = compileGraphExpression('log_x(9)');
                results.push({ expr: 'compileGraphExpression("log_x(9)")(3)', pass: Math.abs(logXFn(3) - 2) < 1e-9 && Number.isNaN(logXFn(1)), got: logXFn(3) });
            } catch (err) {
                results.push({ expr: 'compileGraphExpression("log_x(9)")(3)', pass: false, error: err.message });
            }
            [
                { expr: 'log_0.5(4)', value: -2 },
                { expr: 'log_0,5(4)', value: -2 },
                { expr: 'log0.5(4)', value: -2 },
                { expr: 'log_(0.(3))(9)', value: -2 },
            ].forEach(function(t) {
                try {
                    var gVal = compileGraphExpression(t.expr)(0);
                    results.push({ expr: 'compileGraphExpression("' + t.expr + '")', pass: Math.abs(gVal - t.value) < 1e-9, got: gVal });
                } catch (err) {
                    results.push({ expr: 'compileGraphExpression("' + t.expr + '")', pass: false, error: err.message });
                }
            });
            var perStandalone = evalCalcExpression('zamień 0.(3) na ułamek');
            results.push({ expr: 'zamień 0.(3) na ułamek (kroki zachowane)', pass: perStandalone && perStandalone.text === '1/3' && perStandalone.explain && perStandalone.explain.title === 'Ułamek okresowy', got: perStandalone && perStandalone.text });
            [
                { expr: 'pochodna rzędu 3 z x^4', text: 'f‴(x) = 24x' },
                { expr: 'd^3/dx^3 x^4', text: 'f‴(x) = 24x' },
                { expr: 'd^4/dx^4 sin(x)', text: 'f⁽⁴⁾(x) = sin(x)' },
                { expr: 'pochodna rzędu 3 z x^4 w x=2', value: 48 },
            ].forEach(function(t) {
                var r3 = evalCalcExpression(t.expr);
                var pass3 = t.text != null ? (r3 && r3.text === t.text) : (r3 && r3.value === t.value);
                results.push({ expr: t.expr, pass: !!pass3, got: r3 && (r3.text || r3.value) });
            });
            STATE.fx.rates = savedFx; STATE.fx.ts = savedFxTs;
            return results;
        }

        api.runParserSmokeTests = runParserSmokeTests;
        api.runProjectionSmokeTests = runProjectionSmokeTests;
        api.runCalcSmokeTests = runCalcSmokeTests;
        return api;
    }

    if (root && root.__matm0) {
        attachSmokeRunners(root.__matm0);
    }
    if (typeof module !== 'undefined' && module.exports) {
        module.exports = { attachSmokeRunners: attachSmokeRunners };
    }
})(typeof window !== 'undefined' ? window : globalThis);
