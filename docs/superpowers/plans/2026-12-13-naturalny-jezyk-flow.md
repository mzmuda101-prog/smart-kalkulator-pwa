# Naturalny język poleceń, flow pisania i „Instrukcja” — Plan wdrożenia

> **STATUS: WDROŻONE (v1.09.06 / v1.09.26)**

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Zapewnić swobodną kolejność słów (naprzemienność) w komendach naturalnego języka (online i offline), usunąć błędy UX pisania z nagrania (przedwczesne „Nie rozumiem”, duch błędu nad `Pobieram:…`, nerwowy fetch, MathLive na polskich zdaniach) oraz ujednolicić nazwę „Ściąga” → „Instrukcja” z ikoną SVG `#i-info`.

**Architecture:** Mały deterministyczny ekstraktor slotów w `js/online-live.js` zastępuje sztywne regexy dla pogody/trasy/giełdy/czasu i dokłada `AbortController` na zamianie zapytania. Strona offline rozszerza istniejący kontrakt fallback w `js/synonyms.js` + polskie miejscowniki w `js/data-tables.js` + punktowe poprawki szyku w `math-*`/`color-calc.js`, z zerowym dryfem `baseline-snapshot.json`. Flow UI naprawia `expr-to-latex.js`, spina `LIVE_RULES` + `getIncompleteNlHint` + stan `.is-loading` w `app.js`/`styles.css` i wymienia etykiety na `Instrukcja` + `#i-info`.

**Tech Stack:** Vanilla ES/JS (bez frameworka i bundlera), HTML5, CSS3, Node test runner (`scripts/run-tests.mjs`), Playwright E2E, Biome lint.

**Spec:** [2026-12-13-naturalny-jezyk-flow-design.md](file:///Users/mateuszuser/orca/workspaces/smart-kalkulator-pwa/fix-naturalny-język-poleceń-w-kalkulaotrze-naprzemienność/docs/superpowers/specs/2026-12-13-naturalny-jezyk-flow-design.md)

## Global Constraints

- Czysty JS + HTML + CSS, bez nowych zależności i kroku budowania; nowe pliki JS zaczynają się od `// @ts-check`.
- Zero emoji w UI, kodzie i commitach; każde `:hover` w `@media (hover: hover)`; animacje respektują `prefers-reduced-motion`.
- Offline-first: zero zapytań sieciowych na starcie ani dla gołych słów bez komendy; `test/baseline.js` musi mieć 0 dryfu.
- Każda reguła w `js/synonyms.js` musi być zakotwiczona `^…$` (`test/synonyms.js`).
- Wszystkie przykłady w `command-definitions.js` muszą przechodzić `test/help-examples.js`.
- Nie ruszamy `js/vendor/decimal.js`, `js/methods-limits.js:2304` (czasownik „ściąga”), klucza schematu `sp.ściąga` w `js/solution-model.js` ani istniejącego błędu TS w `js/latex-to-expr.js:21`.
- Commity po polsku, bez dopisków o AI; finałowy commit z podbitą wersją w `version.js` i po `npm run sync-version`.

## Review Focus

1. **Pogoda z dniem tygodnia równym dzisiejszemu** (np. w niedzielę `pogoda wrocław w niedzielę`): `dayOffset` = 0 pokazuje dzisiejszą pogodę bez crasha (`Task 1`).
2. **Wpisywanie `czas dojazdu` znak po znaku (`czas`, `czas d`, `czas doj`, `czas dojazdu`)**: `placeTime` nie strzela w geokoder, a chipy trasy nie znikają (`Task 1`, `Task 4`).
3. **Wyłączone `standardLiveHint = false` na prefiksach NL (`pogoda`, `przelicz`)**: zamiast „Nie rozumiem…” pojawia się łagodna wskazówka z `MATM0_HINT.getIncompleteNlHint` (`Task 4`).
4. **Stary wpis cache pogody (bez `data.daily` i bez `feelsC` w `hourly`)**: zapytania `jutro` / `jutro odczuwalna` / `za 4 h odczuwalna` robią łagodny fallback na `data.tomorrow` / `tempC` bez `TypeError` (`Task 1`).
5. **Zdania NL z przyimkami i zegarem (`pogoda na jutro wrocław`, `dojazd z gdańska do krakowa`, `od 8:00 do 16:30`)**: `exprToLatex` i `tailToLatex` zwracają `null`, pole zostaje tekstem (`.is-drawn` = false) (`Task 3`, `Task 6`).

---

## File Structure

| Plik | Odpowiedzialność w tej zmianie |
|---|---|
| `js/online-live.js` | Ekstraktor slotów (`_parseWeatherSlots`, `_parseRouteSlots`, `_parseQuoteSlots`, `_parsePlaceTime`), `forecast_days=7` + `apparent_temperature`, rozszerzony `PL_CITY_NOM`, `abortPending(keepKey)`, krótszy cooldown `3000 ms` dla `Nie znaleziono`. |
| `js/synonyms.js` | Rozszerzenie zakotwiczonych reguł fallback (`przelicz`/`zamień`, `między…a…`, odwrócone daty/strefy/finanse/potęgi/systemy liczbowe). |
| `js/data-tables.js` | Brakujące polskie miejscowniki w `PL_UNIT_GRAMMAR.parse` oraz `UNIT_CATEGORIES`/`UNIT_DISPLAY_ALIAS`; polskie miejscowniki miast w `TZ_CITY`. |
| `js/smart-parser.js` | `_tzLookup` z `_plFold` (obsługa z/bez polskich znaków). |
| `js/math-calculus.js`, `js/math-limits.js`, `js/math-steps.js`, `js/color-calc.js` | Punktowe poprawki szyku (`druga pochodna`, naprzemienne `w punkcie`/`po v`, `całka od a do b z …`, `granica przy x→0 …`, `rozłóż na czynniki`, `wyznacz prostą przez …`, `przyciemnij o 20% #…`). |
| `js/expr-to-latex.js` | Ograniczenie `cmdMixed` wyłącznie do prawdziwych poleceń matematycznych (blokada zdań NL i `HH:MM`). |
| `js/hint-rules.js` | Chipy PL/EN dla pogody (przed `hasCompleteTransform`), prefiksów online, modyfikatorów miasta; nowa funkcja `getIncompleteNlHint(expr)`; aktualizacja `KNOWN_COMMANDS`. |
| `app.js` | `_CALC_KEYWORDS`, priorytet `LIVE_RULES` / `getIncompleteNlHint`, `|| res.pendingOnline` w `updateCalcEmptySuggest`, fix `_calcResultTargetDisplay` + `.is-loading` + debounce 650 ms + `abortPending`, brak ducha `TextFlow` przy zejściu z `.is-loading`, etykiety `Instrukcja` + SVG `#i-info` w `_renderEmptySuggest`, nowe smoke-testy. |
| `index.html`, `styles.css`, `js/steps-view.js`, `command-definitions.js` | Symbol `#i-info`, zmiana widocznych etykiet `Ściąga` → `Instrukcja`, kompaktowy `#calcHelpOpen` (`< 480 px` samo `#i-info` ≥ 44×44 px), style `.is-loading` i `.calc-info-icon`, dopisanie naprzemiennych wariantów w `command-definitions.js`. |
| `test/color-online.js`, `test/synonyms.js`, `test/pl-unit-grammar.js`, `test/timezone-regression.js`, `test/expr-to-latex.js`, `test/hint-rules.js`, `test/math-calculus.js`, `test/math-limits.js`, `test/math-steps.js`, `test/e2e/nl-flow.spec.js` | Testy TDD + regresje + E2E scenariusza z nagrania i `Instrukcja`/`#i-info`. |
| `version.js`, `sw.js` | Podbicie `APP_VERSION` (`1.09.05` → `1.09.06`) i `npm run sync-version`. |

---

### Task 1: Ekstraktor slotów i `AbortController` w `js/online-live.js`

**Files:**
- Modify: `js/online-live.js:14-775`
- Test: `test/color-online.js`

**Interfaces:**
- Consumes: `window.MATM0_PL_FOLD.plFold`, `window.MATM0_FMT.formatLocaleNumber`, `localStorage`, `AbortController`, `fetch`.
- Produces:
  - `MATM0_ONLINE.parseOnlineQuery(raw: string): OnlineQuery | null` (z polami `feels?: boolean`, `dayOffset?: number`, `dayLabel?: string`, `mode: 'current' | 'tomorrow' | 'day' | 'hours'` dla pogody — zachowana zgodność `key: 'weather:' + _fold(city)`).
  - `MATM0_ONLINE.abortPending(keepKey?: string | null): void` (anuluje aktywne `AbortController` dla wszystkich kluczy ≠ `keepKey`).
  - `MATM0_ONLINE._formatQueryResult(q, data, ts, fresh, fxRates)` (obsługuje `daily[]`, `feels`, `unit: 'F'|'C'` oraz fallback na stary format cache bez `daily` / `feelsC`).

- [ ] **Step 1: Write failing tests in `test/color-online.js`**

Dodać sekcję testów na końcu `test/color-online.js` (przed `process.exit(0)`), pokrywającą:
1. Naprzemienność pogody (`parseOnlineQuery` + `_formatQueryResult` z cache `weather:wroclaw` z `daily[0..6]` i `hourly`):
   - `pogoda wrocław jutro`, `pogoda jutro wrocław`, `jutro pogoda wrocław`, `pogoda na jutro we Wrocławiu`, `wrocław pogoda jutro`, `weather Paris tomorrow`, `tomorrow weather Paris` → `kind === 'weather'`, `mode === 'tomorrow'`, `city === 'Wrocław'` / `'Paris'`.
   - `pogoda wrocław pojutrze`, `pojutrze pogoda we Wrocławiu`, `pogoda wrocław za 3 dni`, `pogoda za 4 h Wrocław`, `pogoda wrocław za 4h`, `za 4h pogoda we Wrocławiu`.
   - Dzień tygodnia: `pogoda wrocław w piątek`, `pogoda w niedzielę Wrocław` (w tym dzisiejszy dzień tygodnia → `dayOffset === 0` lub `mode === 'current'`, wynik bez błędu).
   - Łączenie modyfikatorów: `odczuwalna wrocław na F`, `pogoda wrocław jutro odczuwalna`, `pogoda wrocław jutro na F`, `temperatura wrocław` (bez `na F`!), `sprawdź pogodę we Wrocławiu`.
   - Stary cache (tylko `tempC`/`feelsC`/`tomorrow` bez `daily` i `hourly[4].feelsC`): `pogoda w Paryżu jutro odczuwalna` i `pogoda za 4 h w Paryżu odczuwalna` nie rzucają błędu i zwracają czytelny wynik.
2. Trasa/odległość: `autem dojazd z Gdańska do Krakowa`, `rowerem z Gdańska do Krakowa`, `dojazd autem z Gdańska do Krakowa`, `ile km z Warszawy do Berlina`, `odległość między Warszawą a Berlinem`.
3. Giełda/krypto + ochrona przed fałszywym trafieniem w sieć:
   - `akcje AAPL w zł`, `25 akcji AAPL w zł`, `cena akcji Apple`, `ile kosztuje $AAPL`, `przelicz 1 BTC na PLN`, `cena BTC`, `kurs bitcoin`, `w zł 1 BTC` → `kind === 'quote'`.
   - `cena paliwa`, `kurs euro`, `wrocław`, `jutro`, `apple` → `parseOnlineQuery(...) === null`!
4. `placeTime` + ochrona `czas dojazdu`:
   - `czas w Chamonix`, `jaka godzina w Chamonix`, `Chamonix czas`, `Chamonix teraz` → `kind === 'placeTime'`.
   - `czas dojazdu`, `czas doj`, `czas podróży`, `czas pracy`, `czas za 2 h` → `parseOnlineQuery(...) === null`!
5. `abortPending`: wywołanie `O.abortPending('weather:wroclaw')` istnieje (`typeof O.abortPending === 'function'`) i anuluje poprzedni `AbortController` (mock `global.fetch` w teście sprawdza `signal.aborted === true` i że anulowany fetch NIE zapisuje błędu w `_errors`).

- [ ] **Step 2: Run test to verify it fails**

Run: `node test/color-online.js`
Expected: FAIL na nowych asercjach naprzemienności / `abortPending`.

- [ ] **Step 3: Implement slot parsers, `forecast_days=7`, `PL_CITY_NOM`, and `abortPending` in `js/online-live.js`**

1. Rozszerzyć `PL_CITY_NOM` o polskie i zagraniczne miejscowniki/dopełniacze ze specyfikacji (§1.1).
2. Dodać mapę `_controllers` oraz funkcję `abortPending(keepKey)` i wyeksportować ją w `API`. W `_fetchJson(url, extCtrl)` wspierać zewnętrzny `AbortController` + 8 s timeout; w `fetchQuery` tworzyć kontroler dla `q.key`, przy `err.name === 'AbortError'` nie zapisywać `_errors[q.key]` i nie wołać `onDone()`. Dla błędów `/Nie znaleziono/i` użyć krótszego cooldownu `RETRY_NOT_FOUND_MS = 3000` (reszta nadal `RETRY_MS = 10000`).
3. W `parseOnlineQuery(raw)` najpierw zdjąć opcjonalny wypełniacz początkowy (`ile kosztuje`, `ile kosztują`, `przelicz`, `zamień`, `konwertuj`, `convert`, `sprawdź`, `pokaż`, `ile to`, `jaka jest`, `what is`, `whats`, `how much is`), zachowując dopasowanie oryginału. Następnie wywołać w kolejności: `_parseWeatherSlots`, `_parseRouteSlots`, `_parseQuoteSlots`, `_parsePlaceTime`.
4. Zaimplementować `_parseWeatherSlots(s, low)` wg specyfikacji §1.1 (jawny warunek obecności słowa-klucza pogody; niezależne wyłuskanie `feels`, `unit`, `hours` / `dayOffset` / `tomorrow` / `current` / dzień tygodnia; zdjęcie luźnych przyimków `w|we|in|dla|for|na|o` z brzegów reszty; `_normCity`).
5. Zaimplementować `_parseRouteSlots(s, low)` (wyłuskanie trybu transportu z dowolnej pozycji; `ile km z A do B`, `odległość między A a B`), `_parseQuoteSlots(s, low)` (waluta docelowa z `zł`/`$`/`€`/`£` także na początku, ścisła granica dla gołego `cena`/`kurs` — tylko `CRYPTO_NAMES` i `COMPANY_TICKERS`), `_parsePlaceTime(s, low)` (`w|we|in` wymagane dla prefiksu `czas`/`godzina`/`teraz`, sufiks `<miasto> czas|teraz` ze ścisłą listą wykluczeń).
6. W `_fetchWeather`: `forecast_days=7`, `hourly=temperature_2m,apparent_temperature,weather_code`, `daily=temperature_2m_max,temperature_2m_min,apparent_temperature_max,apparent_temperature_min,weather_code`; zapisać `data.daily` (7 elementów) + `data.tomorrow = daily[1]` + `hourly[h].feelsC`.
7. W `_formatQueryResult`: obsłużyć `mode === 'day'`, `feels` na każdym trybie (z fallbackiem na `tempC`/`minC`/`maxC` gdy stary cache nie ma `feels*`), oraz `unit === 'F'` na `current`, `tomorrow`, `day` i `hours`.

- [ ] **Step 4: Run tests to verify they pass**

Run: `node test/color-online.js && node test/smoke-node.js && node test/baseline.js`
Expected: wszystkie PASS, 0 diff w baseline.

- [ ] **Step 5: Commit**

```bash
git add js/online-live.js test/color-online.js
git commit -m "feat(kalkulator): parser slotowy online z naprzemiennością szyku i abortPending"
```

---

### Task 2: Naprzemienność offline, polskie miejscowniki jednostek i poprawki domenowe

**Files:**
- Modify: `js/synonyms.js:87-194`
- Modify: `js/data-tables.js:13-207, 248-370`
- Modify: `js/smart-parser.js:1929-1939`
- Modify: `js/math-calculus.js:957-988`
- Modify: `js/math-limits.js:211-214`
- Modify: `js/math-steps.js:4334-4390`
- Modify: `js/color-calc.js:683-695`
- Modify: `app.js` (`runCalcSmokeTests` — dopisanie smoke-testów nowych wariantów)
- Test: `test/synonyms.js`, `test/pl-unit-grammar.js`, `test/timezone-regression.js`, `test/math-calculus.js`, `test/math-limits.js`, `test/math-steps.js`, `test/color-online.js`

**Interfaces:**
- Consumes: istniejące `_evaluateCore` (`js/smart-parser.js`), `MATM0_PL_FOLD.plFold`, `_mergeUnitParseAliases` (`js/data-tables.js`).
- Produces: rozszerzone `MATM0_SYN.RULES` (każda zakotwiczona `^…$`), pełne miejscowniki PL w `MATM0_DATA`, folding w `_tzLookup`, naprzemienne szyki w `math-calculus`, `math-limits`, `math-steps`, `color-calc`.

- [ ] **Step 1: Write failing tests across domain test files**

Dodać przypadki testowe:
- `test/synonyms.js` (`WORKS`):
  - `przelicz 2 kg na lb` (`4.409245`, `'lb'`), `zamień 100 eur na pln` (`430`), `konwertuj 5 km na m` (`5000`), `ile kosztuje 100 eur w zł` (`430`)
  - `ile godzin między 8:00 a 16:30` (`8.5`), `ile dni między 1.01 a 11.01` (`10`)
  - `do 25.12 ile dni` (`DAYS_TO_XMAS`), `do 25.12 ile tygodni` (`DAYS_TO_XMAS / 7`)
  - `25.12.2026 jaki dzień tygodnia` (text zawiera `piątek`), `w jaki dzień tygodnia wypada 25.12.2026` (text zawiera `piątek`)
  - `Tokio czas`, `w Tokio która godzina`, `jaka godzina w Tokio` (text zawiera `(Tokio`)
  - `5000 na rękę` (wynik taki sam jak `pensja netto 5000`), `7000 netto pensja` (jak `pensja netto 7000`)
  - `pit od 90000 wspólnie` (jak `pit wspólnie 90000`), `90000 pit liniowy` (jak `pit liniowy 90000`)
  - `brutto z 1000` (`1230`), `150 - 20% rabatu` (`120`), `150 z rabatem 20%` (`120`)
  - `połowa z 300` (`150`), `pierwiastek 144` (`12`), `3 do kwadratu` (`9`), `2 do sześcianu` (`8`)
  - `binarnie 255` (text `'0b11111111'` lub wynik jak `255 na bin`), `hex 255` (jak `255 na hex`)
  - Do `SILENT` dodać strażników: `w 5 minut`, `przelicz`, `zamień`.
- `test/pl-unit-grammar.js`: `2000 ml w litrach` → `2 litry`, `2 kg w funtach` → `funta`/`lb`, `1 m w stopach`, `10 cm w calach`, `5 km w milach`, `1 bar w paskalach` → `Pa`, `2000 J w kaloriach` / `1 kcal w dżulach` → `J`.
- `test/timezone-regression.js`: `czas we Wrocławiu`, `czas we wroclawiu`, `czas w Łodzi`, `czas w lodzi`, `czas w Sztokholmie`, `czas w Pradze`.
- `test/math-calculus.js`: `druga pochodna x^4`, `pochodna x^3 w x=2 po x`, `całka od 0 do 1 z x^2`.
- `test/math-limits.js`: `granica przy x→0 sin(x)/x`.
- `test/math-steps.js`: `rozłóż na czynniki x^2-4`, `wyznacz prostą przez (1;2) i (3;6)`.
- `test/color-online.js`: `przyciemnij o 20% #12F999` (`#04A160`), `lighten by 10% #12F999` (`#44FAAE`).

- [ ] **Step 2: Run targeted tests to verify they fail**

Run: `node test/synonyms.js; node test/pl-unit-grammar.js; node test/timezone-regression.js; node test/math-calculus.js; node test/math-limits.js; node test/math-steps.js; node test/color-online.js`
Expected: FAIL na nowych przypadkach.

- [ ] **Step 3: Implement offline naprzemienność & unit locatives**

1. `js/synonyms.js`: dopisać wszystkie 14 reguł (wszystkie `^…$`) ze specyfikacji §2.1, bez ruszania istniejących reguł (poza rozszerzeniem `question-filler` o `przelicz`, `zamie[nń]`, `konwertuj`, `convert`, `ile\s+kosztuje`).
   - Uwaga na `test/synonyms.js`: część `WORKS` sprawdza `.value`, a część nowych (np. `Tokio czas`, `25.12.2026 jaki dzień tygodnia`, `binarnie 255`) zwraca `.text` przy `value: null` — w `test/synonyms.js` dodać małą sekcję `WORKS_TEXT` (jak w `UNCHANGED` dla `17:00 + 3h`).
2. `js/data-tables.js`:
   - W `PL_UNIT_GRAMMAR[k].parse`: dodać miejscowniki `stopach`, `calach`, `milach`, `jardach`, `funtach`, `uncjach`, `litrach`, `galonach`, `szklankach`, `łyżkach`/`lyzkach`, `łyżeczkach`/`lyzeczkach`, `stopniach`, `radianach`, `węzłach`/`wezlach`.
   - W `UNIT_CATEGORIES` + `UNIT_DISPLAY_ALIAS`: dodać miejscowniki `mililitrach`, `miligramach`, `dekagramach`, `paskalach`, `barach`, `kaloriach`, `kilokaloriach`, `dżulach`/`dzulach`, `pikselach`, `niutonach`, `woltach`, `amperach`, `omach`.
   - W `TZ_CITY`: dodać brakujące polskie miejscowniki miast (`wroclawiu`, `lodzi`, `gdansku`, `poznaniu`, `krakowie`, `sztokholmie`, `helsinkach`, `pradze`, `wiedniu`).
3. `js/smart-parser.js`: `_tzLookup(name)` używa `_plFold(String(name).trim())` (z fallbackiem na `toLowerCase()`).
4. `js/math-calculus.js:957-987`:
   - Przyjmować `(?:druga|drugiego\s+rzedu|second)\s+` przed `pochodna` LUB po niej.
   - W pętli (max 2 iteracje) zdejmować z końca `body0` w dowolnej kolejności `w punkcie|w|dla|at ...` oraz `po|wzgledem|with respect to [a-z]`.
   - W całce po `head` (`od a do b`) zdejmować opcjonalne `^(?:z|of)\s+`.
5. `js/math-limits.js:212`: w `HEAD_RE` dodać opcjonalne `(?:(?:przy|dla|gdy|as|when|for)\s+)?` przed `([a-z])`.
6. `js/math-steps.js`: `HEADS` dla `factor` dopuszcza opcjonalne `(?:\s+na\s+czynniki)?`; `line` dopuszcza opcjonalne `(?:wyznacz\s+)?`.
7. `js/color-calc.js:688`: po `op` przyjmować także `^(?:by|o)\s+([\d.,]+)\s*%?\s+(.+)$` (procent przed kolorem).
8. `app.js` (`runCalcSmokeTests`): dopisać zestaw reprezentatywnych smoke-testów nowych wariantów (`przelicz 2 kg na lb`, `2000 ml w litrach`, `brutto z 1000`, `150 - 20% rabatu`, `druga pochodna x^4`, `granica przy x→0 sin(x)/x`, `rozłóż na czynniki x^2-4`, `przyciemnij o 20% #12F999`).

- [ ] **Step 4: Run full offline test gate**

Run: `node test/synonyms.js && node test/pl-unit-grammar.js && node test/timezone-regression.js && node test/math-calculus.js && node test/math-limits.js && node test/math-steps.js && node test/color-online.js && node test/readback.js && node test/raycast-parity.js && node test/baseline.js && node test/smoke-node.js`
Expected: wszystkie PASS, 0 diff w `baseline.js`.

- [ ] **Step 5: Commit**

```bash
git add js/synonyms.js js/data-tables.js js/smart-parser.js js/math-calculus.js js/math-limits.js js/math-steps.js js/color-calc.js app.js test/synonyms.js test/pl-unit-grammar.js test/timezone-regression.js test/math-calculus.js test/math-limits.js test/math-steps.js test/color-online.js
git commit -m "feat(kalkulator): naprzemienność szyku offline, miejscowniki jednostek i warianty matmy"
```

---

### Task 3: Ochrona zdań NL przed MathLive (`js/expr-to-latex.js`)

**Files:**
- Modify: `js/expr-to-latex.js:24-36, 481-505`
- Test: `test/expr-to-latex.js`

**Interfaces:**
- Consumes: `MATM0_FKEYS.PAGES` (`js/formula-keys.js`), `MATM0_STEPS`.
- Produces: `exprToLatex(raw, activeSlotIdx, opts)` i `tailToLatex(raw, activeSlotIdx)` zwracające `null` dla zdań NL (w tym z `na`/`do`/`od`/`po`/`w`/`i` i formatu `HH:MM`), przy 100% zachowaniu rysowania wzorów matematycznych.

- [ ] **Step 1: Write failing tests in `test/expr-to-latex.js`**

Dodać blok asercji sprawdzający, że zarówno `exprToLatex(q, -1, { at: true })` jak i `tailToLatex(q, -1)` zwracają `null` dla:
- `'pogoda na jutro wroclaw'`
- `'pogoda na jutro we Wrocławiu'`
- `'dojazd z gdanska do krakowa'`
- `'odległość z Warszawy do Berlina'`
- `'od 8:00 do 16:30'`
- `'17:00 w Londynie na Tokio'`
- `'ile dni do 25.12'`
- `'przelicz 2 kg na lb'`
- `'czas w Tokio'`
- `'150 - 20% rabatu'`
Oraz że wzory z przyimkami nadal się rysują: `'255 na bin'`, `'x^2 + 1 dla x=3'`, `'styczna x^2 w x=1'`, `'czy 97 jest pierwsza'`, `'całka x^2 od 0 do 1'`, `'pochodna druga x^3'`, `'druga pochodna x^3'`, `'rozłóż na czynniki x^2-4'`.

- [ ] **Step 2: Run test to verify it fails**

Run: `node test/expr-to-latex.js`
Expected: FAIL na `'pogoda na jutro wroclaw'`, `'dojazd z gdanska do krakowa'`, `'od 8:00 do 16:30'`.

- [ ] **Step 3: Refine `cmdMixed` guard in `js/expr-to-latex.js`**

1. W `js/expr-to-latex.js`: zdefiniować zbiór pomocniczych spójników/przyimków `AUX_CMD_WORDS = new Set(['na', 'do', 'od', 'po', 'dla', 'w', 'we', 'i', 'z', 'ze', 'czy', 'jest', 'funkcji', 'punkcie', 'przez', 'przy', 'gdy', 'wykresu'])` oraz strażnik zdań nieliczbowych `NL_NON_MATH_RE` (zegar `\d{1,2}:\d{2}` lub słowa NL: `pogoda`, `prognoza`, `weather`, `forecast`, `temperatura`, `odczuwalna`, `dojazd`, `trasa`, `jutro`, `pojutrze`, `wczoraj`, `dzis`, `dzisiaj`, `czas`, `godzina`, `akcje`, `gielda`, `kurs`, `dni`, `godzin`, `minut`, `tygodni`, `miesiecy`, `lat`, `brutto`, `netto`, `vat`, `pit`, `pensja`, `rabat`, `rabatu`, `napiwek`, `przelicz`, `zamien`, `podziel`, `srednia`, `mediana`).
2. W `cmdMixed(s, at)`:
   - Jeśli `NL_NON_MATH_RE.test(fold(s))` → `return null;`.
   - Dla `odległość`: przepuszczaj tylko gdy w `s` są nawiasy punktów `\(.*\).*\(.*\)`.
   - Wymagać albo co najmniej jednego prawdziwego wyzwalacza matematycznego (`isCmd(t, false) && !AUX_CMD_WORDS.has(t.toLowerCase())`), albo obecności jawnego przypisania/slotu matematycznego (`[=□^√∫Σ]`) obok spójnika (np. `x^2+1 dla x=3`).
   - W `mathTex(seg, base)`: odrzucić segment (rzucić, by `toLatex` zwróciło `null`), jeśli zawiera goły wyraz ≥ 3 liter spoza znanych nazw funkcji `FN_ALT` (i nie jest liczbą rzymską przy `arabskie`) — żadne `wroclaw` ani `gdanska` nigdy nie zmieni się w `w r o c l a w`!
3. Upewnić się, że `druga pochodna x^3` i `rozłóż na czynniki x^2-4` także ładnie się rysują (dodać obsługę `druga pochodna` w ścieżce pochodnej `expr-to-latex.js` jeśli tam jest dopasowanie `pochodna druga`).

- [ ] **Step 4: Run tests to verify they pass**

Run: `node test/expr-to-latex.js && node test/smoke-node.js`
Expected: PASS (0 failures, wszystkie 58 granic + szablony `#67` + nowe przypadki NL zielone).

- [ ] **Step 5: Commit**

```bash
git add js/expr-to-latex.js test/expr-to-latex.js
git commit -m "fix(kalkulator): chroń zdania języka naturalnego przed trybem rysunku MathLive"
```

---

### Task 4: Chipy na żywo, `getIncompleteNlHint`, brak ducha błędu i stan ładowania (`js/hint-rules.js`, `app.js`, `styles.css`)

**Files:**
- Modify: `js/hint-rules.js:19-229, 357-370`
- Modify: `app.js:3348-3505, 5109-5175, 5405-5495, 6535-6565`
- Modify: `styles.css:1189-1200`
- Test: `test/hint-rules.js`

**Interfaces:**
- Consumes: `MATM0_ONLINE.abortPending` (Task 1), `MATM0_HINT.getLiveHints`, `MATM0_FKEYS.incompleteHint`.
- Produces:
  - `MATM0_HINT.getIncompleteNlHint(expr: string): string | null`
  - `MATM0_HINT.getLiveHints(expr: string)` z chipami PL/EN dla pogody (prefiks + modyfikatory miasta) oraz prefiksów `dojazd`/`odległość`/`akcje`/`kurs`/`czas w`.
  - Poprawiony cykl `liveEval` ↔ `fitCalcResultSize` ↔ `renderCalcResult` ↔ `updateCalcEmptySuggest` dla `pendingOnline` / `pendingFx` (klasa `.is-loading`, debounce 650 ms, brak ducha `TextFlow`, brak ducha „Nie rozumiem”).

- [ ] **Step 1: Write failing unit tests in `test/hint-rules.js`**

Dodać asercje do `test/hint-rules.js`:
1. `H.getLiveHints('pogoda')` zawiera chipy `Wrocław`, `Warszawa`, `jutro`, `za 4 h`.
2. `H.getLiveHints('pogoda na jutro')` (mimo `na`!) zwraca chipy miast (`Wrocław`, `Warszawa`, `Kraków`).
3. `H.getLiveHints('weather in Paris')` (mimo `in`!) zwraca angielskie chipy modyfikatorów (`tomorrow`, `in 4 h`, `feels like`).
4. `H.getLiveHints('pogoda wrocław')` zwraca polskie chipy modyfikatorów (`jutro`, `pojutrze`, `za 4 h`, `odczuwalna`).
5. `H.getLiveHints('pogoda wrocław jutro')` i `H.getLiveHints('temperatura w Paryżu na F')` zwracają `[]` (kompletne polecenie z modyfikatorem/jednostką).
6. `H.getLiveHints('czas dojazdu')` → chipy trasy; `H.getLiveHints('akcje')` → `AAPL`/`CDR.WA`/`NVDA`; `H.getLiveHints('kurs')` → `BTC`/`ETH`; `H.getLiveHints('czas w')` → `Tokio`/`Londyn`.
7. `typeof H.getIncompleteNlHint === 'function'`:
   - `H.getIncompleteNlHint('pogoda') === 'Wpisz miasto'`
   - `H.getIncompleteNlHint('pogoda jutro') === 'Wpisz miasto'`
   - `H.getIncompleteNlHint('czas dojazdu') === 'Wpisz trasę: z A do B'`
   - `H.getIncompleteNlHint('akcje') === 'Wpisz spółkę lub ticker'`
   - `H.getIncompleteNlHint('przelicz')` zawiera `'jednostkę'`
   - `H.getIncompleteNlHint('pogoda wrocław') === null`
   - `H.getIncompleteNlHint('abcdef') === null`

- [ ] **Step 2: Run test to verify it fails**

Run: `node test/hint-rules.js`
Expected: FAIL na nowych asercjach.

- [ ] **Step 3: Implement `js/hint-rules.js` rules + `getIncompleteNlHint`**

1. W `js/hint-rules.js`:
   - Dodać `WEATHER_RULES` (odpalane w `getLiveHints` PRZED `hasCompleteTransform`, blokowane dopiero gdy jest już jednostka temp. `/\b(?:na|w|do|in|to)\s+°?(?:c|f|celsjus|fahrenheit)/` lub modyfikator czasu+miasto).
   - Dodać reguły prefiksowe `dojazd`/`odległość`/`akcje`/`kurs`/`czas w` do `LIVE_RULES` (z uwagą: `czas w` ma dopasowanie na `in`/`w` — sprawdzić, czy nie koliduje z `hasCompleteTransform`, bo `czas w` nie ma `na|to|in`, a `time in` wymaga sprawdzenia przed `hasCompleteTransform` lub w tej samej grupie prefiksów).
   - Dodać `getIncompleteNlHint(expr)` i wyeksportować w `API`.
   - Dopisać nowe wzorcowe komendy do `KNOWN_COMMANDS` (`pogoda wrocław jutro`, `pogoda pojutrze w Krakowie`, `przelicz 2 kg na lb`, `akcje AAPL w zł`).

- [ ] **Step 4: Implement typing & loading flow fixes in `app.js` and `styles.css`**

1. `app.js` (`_CALC_KEYWORDS`, ~3348-3378): dopisać wszystkie słowa komend online i NL ze specyfikacji §3.1.1.
2. `app.js` (`updateCalcEmptySuggest`, ~3449):
   - Zmienić warunek ukrywania na: `if (!res || res.value !== null || res.text != null || res.pendingFx || res.pendingOnline || _fxIsTail)`!
   - W `_buildEmptySuggest(exprSnap)` (~3500): przed `_explainNoResult(exprSnap)`, jeśli `STATE.settings && STATE.settings.standardLiveHint && HINT && typeof HINT.getLiveHints === 'function' && HINT.getLiveHints(exprSnap).length > 0`, zwrócić `null` (żywe chipy nie zostają nadpisane przez „Nie rozumiem…”).
3. `app.js` (`liveEval`, ~5406-5468):
   - Dla `res.pendingFx` i `res.pendingOnline`:
     - Reset stanu stale (`_calcStaleStep(false)`), `if (dispEl) dispEl.classList.remove('is-stale')`, `calcResult.classList.remove('is-noparse', 'is-blank')`, `calcResult.classList.add('is-loading')`.
     - Ustawić `var loadingMsg = ...;` oraz **`_calcResultTargetDisplay = loadingMsg;`** PRZED `fitCalcDisplay()`, nie wpisywać surowego `calcResult.textContent` w konflikcie z `fitCalcResultSize` (ustawić `calcResult.textContent = loadingMsg;` tylko gdy nie przechodzi przez `fitCalcDisplay`, albo pozwolić `fitCalcDisplay()` wyrenderować `loadingMsg` bez animacji `TextFlow` przy pomocy `_skipNextFlow = true`!).
     - Dla `pendingOnline`: debounce `650` ms (zamiast `450`), wywołać `window.MATM0_ONLINE.abortPending(qPending.key)` przy zaplanowaniu oraz `window.MATM0_ONLINE.abortPending(null)` w linii ~5443 gdy wpis nie jest już `pendingOnline`.
   - Dla ścieżki poza `pendingOnline` / `pendingFx`:
     - Zapamiętać `var wasLoading = calcResult && calcResult.classList.contains('is-loading');` i zdjąć `calcResult.classList.remove('is-loading')` dopiero przy `renderCalcResult` (albo przekazać flagę `_wasCalcLoading = true` przed `fitCalcDisplay()`, którą `renderCalcResult` skonsumuje, by pominąć `MATM0_TEXTFLOW.leave(calcResult)` oraz `TextFlow.swap` z poprzednim `Pobieram:…` — zamiast tego czyste wejście nowego wyniku!).
     - Priorytet `_calcIncompleteHint` (~5453):
       ```js
       var incHint = !hasResult && window.MATM0_FKEYS ? window.MATM0_FKEYS.incompleteHint(calcExpr.value) : null;
       if (!incHint && !hasResult && window.MATM0_HINT && typeof window.MATM0_HINT.getIncompleteNlHint === 'function') {
           var hasLiveChips = !!(STATE.settings && STATE.settings.standardLiveHint && window.MATM0_HINT.getLiveHints(calcExpr.value).length);
           if (!hasLiveChips) incHint = window.MATM0_HINT.getIncompleteNlHint(calcExpr.value);
       }
       _calcIncompleteHint = incHint || null;
       ```
4. `styles.css`: dodać `.calc-result.is-loading { color: var(--text-muted); transition: opacity 160ms var(--ease-out); }` (spokojne, czytelne, bez mrugania i w zgodzie z `prefers-reduced-motion`).

- [ ] **Step 5: Run tests to verify they pass**

Run: `node test/hint-rules.js && node test/dates-regression.js && node test/smoke-node.js && node test/color-online.js`
Expected: wszystkie PASS.

- [ ] **Step 6: Commit**

```bash
git add js/hint-rules.js app.js styles.css test/hint-rules.js
git commit -m "fix(kalkulator): chipy prefiksów NL, brak ducha błędu i płynny stan ładowania"
```

---

### Task 5: Zmiana „Ściąga” → „Instrukcja”, ikona SVG `#i-info` i aktualizacja instrukcji

**Files:**
- Modify: `index.html:55-58, 250-272, 310-313, 1140-1175, 1228-1300`
- Modify: `app.js:3415-3436, 3520-3552, 8554-8564, 9020-9028, 9220-9226, 9340-9350, 15415-15422, 17575-17582`
- Modify: `js/steps-view.js:275-280`
- Modify: `command-definitions.js:446-454`
- Modify: `styles.css` (style `.calc-help-label` przy `< 480 px`, cel dotykowy `#calcHelpOpen` ≥ 44×44 px, `.calc-info-icon` i `.calc-suggest-text`)

**Interfaces:**
- Consumes: istniejący sprite SVG `.ui-icon` w `index.html` i `js/cursor-hint.js` (`data-hint`).
- Produces: `<symbol id="i-info">` w `index.html`, spójne teksty `Instrukcja` / `instrukcję` / `instrukcji` we wszystkich widocznych miejscach UI, nieucinana ikona `#i-info` w chipie „Nie rozumiem…”.

- [ ] **Step 1: Add `#i-info` SVG symbol and update all HTML labels in `index.html`**

1. W sprite SVG (`index.html`, obok `#i-book`): dodać `<symbol id="i-info" viewBox="0 0 24 24"><circle cx="12" cy="12" r="10"/><path d="M12 16v-4M12 8h.01"/></symbol>`.
2. Zaktualizować wszystkie 15 miejsc w `index.html`:
   - `#calcHelpOpen`: `aria-label="Instrukcja komend kalkulatora" data-hint="Instrukcja"` + `<svg class="ui-icon" aria-hidden="true"><use href="#i-info"/></svg><span class="calc-help-label">Instrukcja</span>`.
   - `#calcHelpOpenWide`: `Otwórz pełną instrukcję`.
   - `#graphCommandHelpOpen`: `<svg class="ui-icon" aria-hidden="true"><use href="#i-info"/></svg> Instrukcja`.
   - `#commandHelpTitle`: `Instrukcja komend`; `#commandHelpClose`: `aria-label="Zamknij instrukcję"`.
   - Komunikaty ładowania w `.help-section`: `Ładowanie instrukcji z <code>command-definitions.js</code>…`.
   - Sekcja notatnika (`.help-section[data-help="notepad"]`): `Pełna instrukcja: <strong>⋯</strong> → <strong>Instrukcja notatnika</strong>.` oraz `…przykład, instrukcja, eksport, udostępnij.`.
   - `#npExportBtn`: `aria-label="Więcej: widok, przykład, instrukcja, eksport"`.
   - `#npExportMenu [data-np-action="help"]`: `Instrukcja notatnika`.
   - `#npHelpOpen`: `aria-label="Instrukcja notatnika"` + `<svg class="ui-icon" aria-hidden="true"><use href="#i-info"/></svg> Instrukcja` (usuwa Unicode `ⓘ`!).

- [ ] **Step 2: Update all UI strings & unknown-suggest SVG rendering in `app.js`, `js/steps-view.js`, `command-definitions.js`**

1. `app.js` (`_explainNoResult`, ~3419-3434):
   - `'Nie rozumiem jednostki „' + words[i] + '”. Zobacz instrukcję'`
   - `'Nie rozumiem słowa „' + words[i] + '”. Zobacz instrukcję'`
   - `'Nie rozumiem tego zapisu. Zobacz instrukcję'`
   (bez `ⓘ` w stringu!)
2. `app.js` (`_renderEmptySuggest`, ~3520-3551):
   - Dodać mały pomocnik `_makeInfoIcon()` tworzący `<svg class="ui-icon calc-info-icon" aria-hidden="true"><use href="#i-info"/></svg>` przez `createElementNS`.
   - W wariancie mobilnym (`!_calcAssistWide()`) dla `kind === 'unknown'`: zamiast `btn.textContent = label`, wstawić `<span class="calc-suggest-text">` (z `label`) + `_makeInfoIcon()`.
   - W wariancie desktopowym dla `kind === 'unknown'`: dodać `_makeInfoIcon()` obok `<code>`.
3. `app.js`:
   - `_HELP_DRAWER_TITLES`: `{ calculator: 'Instrukcja — kalkulator', notepad: 'Instrukcja — notatnik', komenda: 'Instrukcja — komenda', graph: 'Instrukcja — komenda' }`.
   - Fallback `#commandHelpTitle` (`8562`): `'Instrukcja komend'`.
   - `#commandHelpClose` `aria-label` (`9024`): `'Zamknij instrukcję'`.
   - `#helpChips` `aria-label` (`9223`): `'Działy instrukcji'`.
   - `.help-legend > summary` (`9346`): `'Jak czytać instrukcję'`.
   - Tooltip notatnika (`15418`): `…Pełna lista: ⋯ → Instrukcja notatnika`.
   - Tag źródła autocomplete (`17579`): `'instrukcja'`.
4. `js/steps-view.js:277`: `'Instrukcja: ' + sp.nazwa.toLowerCase()` (klucz `sp.ściąga` nietknięty!).
5. `command-definitions.js:449-453`: dopisać w `syntaxAlt` / `description` sekcji Online naprzemienność i nowe warianty (`pogoda wrocław jutro`, `pogoda pojutrze`, `za 3 dni`, `autem dojazd z A do B`, `akcje AAPL w zł`), zachowując istniejące główne `command` z `STATEFUL`.

- [ ] **Step 3: Style compact `#calcHelpOpen`, `#npHelpOpen`, and `.calc-info-icon` in `styles.css`**

1. `@media (max-width: 479px)`: `.calc-help-btn .calc-help-label { display: none; }` oraz `.calc-help-btn { min-width: 44px; min-height: 44px; padding: 0; justify-content: center; }` (sprawdzić kolejność kaskady z istniejącymi `@media (max-width: 639px)` i `@media (max-width: 340px)` w `styles.css`, żeby nic nie nadpisywało 44×44 px!).
2. `.np-help-btn`: `display: inline-flex; align-items: center; gap: 6px;` (żeby ikona `#i-info` równo siedziała przy napisie `Instrukcja`).
3. `.calc-live-hint.is-inline .calc-hint-chip--suggest.is-unknown`: `display: inline-flex; align-items: center; gap: 4px;`; `.calc-suggest-text { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; min-width: 0; }`; `.calc-info-icon { width: 14px; height: 14px; flex-shrink: 0; }`; desktop `.calc-suggest-btn.is-unknown { display: inline-flex; align-items: center; gap: 4px; }`.

- [ ] **Step 4: Run verification checks & grep audit**

Run: `node test/help-examples.js && node test/help-bilingual.js && node test/smoke-node.js`
And check no stray visible `ściąg` or `ⓘ`:
Run: `grep -rn -i "ściąg\|sciag\|ⓘ" index.html js/steps-view.js`
Expected: 0 trafień w widocznych tekstach UI (w `js/steps-view.js` tylko klucz `sp.ściąga` i komentarze).

- [ ] **Step 5: Commit**

```bash
git add index.html app.js js/steps-view.js command-definitions.js styles.css
git commit -m "feat(ui): zamiana Ściągi na Instrukcję i spójna ikona informacyjna #i-info"
```

---

### Task 6: Testy E2E Playwright, wersja wydania i pełna bramka

**Files:**
- Create: `test/e2e/nl-flow.spec.js`
- Modify: `version.js`
- Modify: `sw.js` (wygenerowane przez `npm run sync-version`)

**Interfaces:**
- Consumes: pełna działająca aplikacja po Taskach 1–5.
- Produces: nowy strażnik E2E `test/e2e/nl-flow.spec.js`, zsynchronizowana wersja `v1.09.06` i zielona pełna bramka testów.

- [ ] **Step 1: Write Playwright E2E test `test/e2e/nl-flow.spec.js`**

Testy w `test/e2e/nl-flow.spec.js` (mock Open-Meteo przez `page.route('**/*open-meteo.com/**', ...)` — zero realnego ruchu sieciowego):
1. **Scenariusz z nagrania (mobile 393×852):**
   - Wpisanie `pogoda` + pauza 600 ms → widoczne chipy (`Wrocław`, `Warszawa`, `jutro`, `za 4 h`), **brak** „Nie rozumiem”.
   - Wpisanie `pogoda wrocław` → w trakcie ładowania (`Pobieram: Pogoda…`) **brak** chipa „Nie rozumiem” w `.calc-live-hint`, brak nadpisania wyniku; po odpowiedzi wynik zawiera `°C`, widoczne chipy modyfikatorów (`jutro`, `pojutrze`).
   - Naprzemienność szyku: `pogoda wrocław jutro`, `pogoda jutro wrocław`, `jutro pogoda wrocław`, `pogoda wrocław pojutrze` → wszystkie zwracają prognozę, zero błędu „Nie znaleziono miejscowości”.
   - `pogoda na jutro wrocław` oraz `od 8:00 do 16:30` → `.calc-display` NIE ma klasy `is-drawn` (zostaje czysty tekst!).
2. **Anulowanie w locie (debounce + abort):**
   - Z opóźnionym mockiem Open-Meteo (400 ms dla `wroc`, 50 ms dla `wrocław`): wpisanie `pogoda wroc`, po 700 ms dopisanie `ław` → końcowy wynik jest z `Wrocław`, bez mignięcia błędu.
3. **Instrukcja + `#i-info` + cele dotykowe (320×568 SE i 393×852 iPhone):**
   - `#calcHelpOpen` widoczny, tekst `.calc-help-label` ukryty (`display: none`), `<use href="#i-info">` widoczne, `rect.width >= 44 && rect.height >= 44`, `document.body.scrollWidth <= document.documentElement.clientWidth + 1`.
   - Klik `#calcHelpOpen` otwiera szufladę z tytułem `Instrukcja — kalkulator` (zero słowa `Ściąga`).
   - Wpisanie `abcdef` + pauza 600 ms → chip zawiera `instrukcję` i widoczne `<svg class="ui-icon calc-info-icon">` wewnątrz granic chipa (nieucięte).

- [ ] **Step 2: Run the new E2E test + existing E2E regression specs**

Run: `npx playwright test nl-flow calc-ui layout-guard ui-polish anim-continuity help-sections`
Expected: wszystkie PASS na mobile i desktop.

- [ ] **Step 3: Bump `APP_VERSION` in `version.js` and sync service worker**

Sprawdzić `git log -3`, podbić `APP_VERSION` w `version.js` z `1.09.05` na `1.09.06`, potem:
Run: `npm run sync-version`

- [ ] **Step 4: Run full verification gate**

Run: `npm test && npm run lint && npx playwright test nl-flow calc-ui layout-guard ui-polish anim-continuity help-sections`
Expected: `WSZYSTKIE ZESTAWY: PASS`, `biome lint` 0 błędów, Playwright PASS.

- [ ] **Step 5: Commit**

```bash
git add test/e2e/nl-flow.spec.js version.js sw.js
git commit -m "feat(kalkulator): naturalny język (naprzemienność), flow pisania i Instrukcja (v1.09.06)"
```
