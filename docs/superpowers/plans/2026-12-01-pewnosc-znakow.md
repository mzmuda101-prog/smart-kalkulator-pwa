# Pewność znaków modelu → mądrzejsze „sprawdź” — plan wykonania

> **STATUS: ZAMKNIĘTE / NIE WDROŻONE (decyzja „nie idziemy” po pomiarze w `docs/superpowers/research/pewnosc-znakow-2026-12-01.md`)**

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Model wzorów oddaje pewność każdego znaku (i drugi najlepszy znak); worker decyduje „sprawdź” z progu pewności; stary model aktualizowany przez propozycję w tle, która nie znika.

**Architecture:** Operacja na grafie ONNX w budowie modelu (`scripts/formula-onnx/addscores.py`) dokłada wyjścia pętli dekodowania; Task 1 to pomiar „idziemy / nie idziemy”. Worker czyta nowe wyjścia, gdy są (stary model → dzisiejszy `weakCheck`). `js/model-store.js` dostaje porównanie wersji i bezpieczną podmianę.

**Tech Stack:** onnx (Python, `~/.venvs/paddle-onnx`, uruchamiać `-I`), onnxruntime-web (WASM), czysty JS, Playwright.

**Spec:** `docs/superpowers/specs/2026-12-01-pewnosc-znakow-design.md`

## Global Constraints
- Bramka: 0 cicho złych na poziomach realistycznych `degrade-bench` (oba PDF-y: clean blur08 blur15 jpeg60 jpeg30 down2 down3 noise dark phone); czysty listopad 69/69 z identycznym zapisem.
- Numery tokenów z nowego modelu identyczne jak ze starego (Python ORT **i** onnxruntime-web).
- Czas odczytu na nowym modelu ≤ 105 % starego.
- Próg ustalany na listopadzie, sprawdzany na granicach i klatkach iPhone'a (klatki = cel, nie twarda bramka).
- Do gita tylko ostateczny model (`models/formulanet-s/`); pliki pośrednie w scratchpadzie.
- Stary model działa do czasu pobrania nowego; skaner nigdy nie czeka na aktualizację; silnik onnxruntime-web nie pobiera się ponownie.
- Teksty: propozycja „Jest nowsza wersja modelu (ok. 53 MB): mniej zbędnych „sprawdź”. Pobrać?” [Pobierz] [Nie teraz]; Ustawienia „Model wzorów: dostępna nowsza wersja (53 MB)” [Pobierz]; powód „Nie jestem pewien jednego znaku — sprawdź:”. Bez emoji; cele ≥ 44 px; `:hover` w `@media (hover: hover)`.
- Nowe pliki JS od `// @ts-check`; commity po polsku bez dopisków o AI; wersji i wydania nie robi implementer.

## Review Focus
1. Aktualizacja offline / serwer nie odpowiada — brak błędów, stary model działa, propozycja się nie pokazuje (Task 3 test „offline: brak propozycji, odczyt działa”).
2. Pobieranie nowej wersji przerwane (błąd części) — stary model zostaje i czyta (Task 3 test „przerwana aktualizacja”).
3. Stary model bez wyjść pewności w cache — worker nie wybucha, działa `weakCheck` (Task 2 test „stary model: bez scores → weakCheck”).
4. Odczyt w toku podczas podmiany modelu — worker kończy na starym, następny odczyt na nowym (Task 3: podmiana resetuje workera dopiero po zakończeniu odczytu; test).
5. Mało miejsca w pamięci przeglądarki (QuotaExceeded) przy pobieraniu nowej — komunikat, stary model zostaje (Task 3 test z wymuszonym błędem zapisu).

---

### Task 1: Model z pewnością znaków + pomiar „idziemy / nie idziemy”

**Files:**
- Create: `scripts/formula-onnx/addscores.py`, `scripts/formula-onnx/conf-bench.py` (pomiar pewności na wycinkach w Python ORT)
- Modify: `scripts/formula-onnx/build-model.sh` (krok `addscores.py` przed `pack.py`), `scripts/formula-onnx/pack.py` (manifest: `"version": 2`, `"outputs": {"tokens": "fetch_name_0", "scores": "<nazwa>", "alt": "<nazwa>"}`), `scripts/formula-onnx/README.md`
- Modify (tylko przy decyzji „idziemy”): `models/formulanet-s/*` (nowe części + manifest)
- Create: `docs/superpowers/research/pewnosc-znakow-2026-12-01.md`

**Interfaces:**
- Produces: graf z wyjściami: `fetch_name_0` (bez zmian, nadal **pierwsze** wyjście — worker dziś czyta `outputNames[0]`), `scores` float32 `[kroki, 2]` = (p1 wybranego, p2 drugiego) po softmaxie po słowniku, `alt` int64 `[kroki]` = numer drugiego tokenu. Kroki zgodne 1:1 z tokenami `fetch_name_0`. Manifest: `version: 2`, `outputs` jak wyżej.
- Produces (raport dla kontrolera): tabela per poziom i PDF: min pewność dobrych vs złych odczytów, wynik bramki dla progów 0.3…0.95, proponowany `CONF_MIN`, lista reguł z Task 6 (weakSuspect / suspect / rootLost), które dalej coś łapią przy tym progu.

- [ ] **Step 1:** `addscores.py <wej.onnx> <wyj.onnx>`: w ciele `Loop.0` znaleźć jedyne `ArgMax`; z jego wejścia (logity) `Softmax` (oś słownika) → `TopK(k=2)`; dołożyć jako zbierane wyjścia pętli (scan outputs) i wyjścia grafu. Wybór etapu (przed `shrink.py` czy po `fixshapes.py`) — budowniczy, uzasadnienie w README.
- [ ] **Step 2:** Tożsamość w Python ORT: stary vs nowy model na wycinkach zestaw listopad + granice (tap-bench, środki) i `test/fixtures/formulas/*.png` — numery tokenów równe co do jednego. Wynik w raporcie.
- [ ] **Step 3:** Tożsamość i czas w onnxruntime-web: `scripts/formula-onnx/web/bench.mjs` (albo apka z podmienionym modelem lokalnie) — tokeny równe, czas ≤ 105 %.
- [ ] **Step 4:** `conf-bench.py`: dla poziomów `degrade.py` (oba PDF-y) policzyć min pewność (z pominięciem tokenów 0–3 i EOS) i kategorię odczytu (jak `score.js`, przez `latex-to-expr.js` — wolno wywołać node). Klatki iPhone'a: nagranie `ScreenRecording_11-30-2026 23-22-12_1.MP4` (skopiować do `test/fixtures-local/nagrania/`, plik nieufny — kopia do pustego folderu, ffmpeg), wycinki linii jak w Task 6 etapu „łap sam”.
- [ ] **Step 5:** Decyzja do raportu: „idziemy”, gdy istnieje próg z 0 cicho złych na realistycznych (listopad) **i** granice + klatki iPhone'a też bez cicho złych **i** „od razu dobrze” na blur08/down2/phone wyraźnie wyżej niż v1.06.32 (listopad 41/36/37). Inaczej „nie idziemy” — raport z liczbami, bez zmian w `models/`.
- [ ] **Step 6 (tylko „idziemy”):** zbudować ostateczny model `build-model.sh models/formulanet-s`, sprawdzić `node test/formula-model-manifest.js`.
- [ ] **Step 7: Commit** `feat(kalkulator): model wzorów z pewnością znaków (scores, alt) i pomiar progu`.

### Task 2: Worker — decyzja z pewności, zapas dla starego modelu

**Files:**
- Modify: `js/formula-image.js` (dekodowanie z pewnością), `js/formula-ocr-worker.js` (czytanie wyjść z `manifest.outputs`, decyzja), `js/scanner.js` (`unsureText` dla `check: 'conf'`), `scripts/formula-onnx/app-read.mjs`/`score.js` (raport min pewności, jeśli potrzebny)
- Test: `test/formula-image.js`, `test/e2e/scanner.spec.js`

**Interfaces:**
- Consumes: Task 1 manifest `outputs`, `scores` `[kroki,2]`, `alt` `[kroki]`, proponowany `CONF_MIN` i lista reguł do zachowania.
- Produces: `decodeWithConf(ids, scores, vocab, eosId) -> { latex: string, conf: number[], minConf: number }` w `js/formula-image.js` (pomija tokeny ≤ 3, kończy na EOS; `conf[i]` = p1 i-tego zapisanego tokenu; `minConf` = 1 dla pustego). Stała `CONF_MIN` (wartość z Task 1) eksportowana w `API`. Wynik odczytu workera: dotychczasowe pola + `minConf?: number`, `conf?: number[]`, przy `minConf < CONF_MIN` i braku innego powodu: `uncertain: true, check: 'conf'`.

- [ ] **Step 1: Testy (Node):** `decodeWithConf` na sztucznych danych: ids `[0, 10, 11, 2, 12]`, scores `[[.99,.01],[.98,.01],[.4,.3],[.9,.05],[.97,.01]]` → `conf` = `[.98, .4]`, `minConf` = .4 (pomija id 0, kończy na EOS 2); pusty odczyt → `minConf` 1; `latex` jak z `decodeTokens` na tych samych ids.
- [ ] **Step 2:** FAIL → implementacja → PASS.
- [ ] **Step 3:** Worker: `manifest.outputs?.scores` obecne → `decodeWithConf`, decyzja progu; reguły z Task 6 tylko te z listy Task 1; brak `outputs.scores` (stary model) → dzisiejsza ścieżka bez zmian (`weakCheck`). `unsureText('conf')` = „Nie jestem pewien jednego znaku — sprawdź:”.
- [ ] **Step 4: e2e:** (a) prawdziwy nowy model: `frac.png` → pole jak dziś (pewny); (b) „stary model: bez scores → weakCheck” — manifest bez `outputs` (podmiana przez `page.route`) i odczyt działa; (c) podstawiony wynik workera z `check: 'conf'` → karta z nowym tekstem, pole bez zmian.
- [ ] **Step 5:** `degrade-bench` oba PDF-y kodem apki: bramka z Global Constraints; „od razu dobrze” blur08/down2/phone listopad > 41/36/37. Liczby do raportu Task 1 (sekcja „apka”).
- [ ] **Step 6:** `node test/smoke-node.js`, `npm run lint`, `npm run check` (stare błędy tylko w `js/step-why.js`, `js/math-limits.js`), e2e `scanner.spec.js` + `scanner-camera.spec.js` (osobny port, nie w trakcie benchu).
- [ ] **Step 7: Commit** `feat(kalkulator): skaner — „sprawdź” z pewności znaków, stary model z filtrem słabego obrazu`.

### Task 3: Aktualizacja modelu w tle (propozycja + Ustawienia)

**Files:**
- Modify: `js/model-store.js`, `js/scanner.js` (propozycja przy otwarciu), `index.html` + `app.js` (wpis w Ustawieniach → Skaner wzorów obok `#settingScannerAuto:1432`), style
- Test: e2e w pliku testów model-store (wzór: `test/e2e/scanner.spec.js` testy (a)–(e) z `page.route`), ewentualnie nowy `test/e2e/model-update.spec.js`

**Interfaces:**
- Consumes: manifest `version` (1 → 2).
- Produces (`window.MATM0_MODELS`): `checkUpdate(name) -> Promise<null | { version: number, downloadBytes: number }>` (manifest z sieci, `cache: 'no-store'`, porównanie `version`; offline/błąd → null, bez wyjątku); `update(name, onProgress) -> Promise<void>` (części do osobnego cache `MODELS_CACHE + '-next'` albo kluczy z wersją — wybór budowniczego; sprawdzenie sum; przełączenie dopiero po komplecie; usunięcie starych części; silnik bez ponownego pobrania); `status(name)` dalej działa dla starej i nowej wersji. Zdarzenie po podmianie: worker odczytu tworzony od nowa przy następnym odczycie (nie w trakcie bieżącego).
- Stan „Nie teraz” per wersja: `localStorage` `matm0-model-skip-<name>` = wersja (try/catch; brak dostępu = propozycja może się pokazać ponownie, to dopuszczalne).

- [ ] **Step 1: Testy e2e:** „propozycja przy nowszej wersji” (cache v1, sieć v2 → propozycja z tekstem z Global Constraints); „Nie teraz” → przy kolejnym otwarciu brak propozycji, w Ustawieniach wpis z [Pobierz]; „Pobierz w Ustawieniach → po zakończeniu odczyt na v2, stare części usunięte, części silnika nie pobrane ponownie”; „offline: brak propozycji, odczyt działa”; „przerwana aktualizacja (część 500) → stary model czyta, wpis zostaje”; „QuotaExceeded przy zapisie → komunikat, stary model zostaje”; „odczyt w toku podczas podmiany kończy się poprawnie”; „nowy użytkownik → od razu v2 zwykłym oknem zgody, bez propozycji”.
- [ ] **Step 2:** FAIL → implementacja → PASS.
- [ ] **Step 3:** `npm run lint`, `npm run check`, cały `scanner*.spec.js` + nowy plik.
- [ ] **Step 4: Commit** `feat(kalkulator): aktualizacja modelu wzorów w tle — propozycja i wpis w Ustawieniach`.

### Task 4 (kontroler): przegląd całości i wydanie
- [ ] Przegląd całości (mocny model), poprawki jedną falą, `version.js` +1, `npm run sync-version`, `npm run test:predeploy`, commit + push; przekazanie i pamięć `ocr-token-confidence-todo` zaktualizowane (etap zrobiony / co zostało: wskazanie znaku na karcie).
