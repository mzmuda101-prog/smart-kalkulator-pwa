# Skaner w trudnych warunkach + baza pod zeszyt — plan wykonania

> **STATUS: WDROŻONE (v1.06.33)**

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Poprawić odczyt skanera ze zdjęć pod kątem, w cieniu, na kratce/kropkach zeszytu i z daleka — w czystym JS (100 % offline, bez wymiany modelu), z pomiarem przed/po dla każdego mechanizmu.

**Architecture:** Rozszerzamy `degrade.py` / `degrade-bench.mjs` o 5 nowych poziomów + lokalny zestaw z notatek Mateusza (`zeszyt-mateusza`) i mierzymy baseline. Następnie wdrażamy po kolei w `js/formula-image.js`: mocniejsze `whitenBackground` + `cleanPaper` (kratka/kropki, także przy wykrywaniu w `js/scanner.js`), `deskew` (prostowanie obrotu w workerze) oraz `tooSmall` („Podejdź bliżej” w `js/scanner-auto.js` + `js/scanner.js`). Do apki wchodzi tylko to, co w pomiarze daje zysk bez regresji.

**Tech Stack:** czysty JS (bez budowania, `// @ts-check`), Python (`~/.venvs/paddle-onnx`, `-I`) do narzędzi pomiarowych, Node tests, Playwright e2e.

**Spec:** `docs/superpowers/specs/2026-12-01-skaner-trudne-warunki-design.md`

## Global Constraints
- 100 % offline w przeglądarce; zero zmian w `models/formulanet-s/` i bez nowego pobierania modelu.
- Bramka bez regresji: czysty listopad `clean` **69/69** od razu dobrze (0 cicho złych); czyste granice `clean` **56/58** (0 cicho złych); dotychczasowe 10 poziomów realistycznych `degrade-bench` ≤ v1.06.32 cicho złych (listopad ≤ 2, granice 0) i bez spadku `blur08 / down2 / phone`.
- Nowe poziomy (`rot6`, `persp`, `shadow`, `grid`, `dots`): 0 nowych cicho złych z `weakCheck`, wyraźna poprawa trafień względem baseline.
- Szybkość: cały preprocessing jednego wycinka w workerze ≤ 60 ms; `cleanPaper` w O(N) ≤ 20 ms na oknie wykrywania.
- Tekst podpowiedzi: `Podejdź bliżej` (bez emoji); przycisk `Zrób` nigdy nie jest blokowany przez `tooSmall`.
- Nowe pliki JS od `// @ts-check`; commity po polsku bez dopisków o AI; `:hover` w `@media (hover: hover)`.

## Review Focus
1. **Ciemnoniebieski długopis na niebieskiej kratce:** `cleanPaper` usuwa jasnoniebieską kratkę `(170, 200, 235)`, ale zachowuje ciemnoniebieski tusz `(20, 40, 140)` (Task 2 test).
2. **Mała ciemna kropka mnożenia `·` / kropka dziesiętna:** `cleanPaper` usuwa blade kropki tła (~195), ale zachowuje małą ciemną kropkę tuszu 2×2 px (Task 2 test).
3. **Ciemny motyw (zrzut ekranu):** `whitenBackground` → `cleanPaper` nie niszczy odwróconego tekstu z ciemnego motywu (Task 2 test).
4. **Powolne przybliżanie telefonu po „Podejdź bliżej” (`diff < MOVE_BIG`):** `tooSmall` nie zapisuje `st.snapRect`, więc po zbliżeniu `keepRect` nie blokuje ponownego wykrycia większej ramki (Task 4 test e2e).
5. **Prosty druk (0°) oraz wąski/kwadratowy wzór (`w < 2 * h`):** `deskew` zwraca obraz bez zmiany pikseli (0 utraty `inkBlur` i brak fałszywego obrotu) (Task 3 test).

---

### Task 1: Zestaw pomiarowy trudnych warunków + pomiar bazowy (baseline)

**Files:**
- Modify: `scripts/formula-onnx/degrade.py`
- Modify: `scripts/formula-onnx/degrade-bench.mjs`
- Create (lokalne, poza gitem): `test/fixtures-local/zeszyt-mateusza/crops/*.png`, `test/fixtures-local/zeszyt-mateusza/zestaw.json`
- Create: `docs/superpowers/research/trudne-warunki-2026-12-01.md`

**Interfaces:**
- Produces: nowe poziomy w `degrade.py`: `rot6` (obrót ±6° na białym rozszerzonym płótnie), `persp` (zwężenie góry o 6 % bezpośrednio na wycinku + obrót 3°), `shadow` (ukośny cień do ~0,42 + ciepłe światło), `grid` (niebieska kratka RGB `(170, 200, 235)` co 20 px), `dots` (kremowe tło `(248, 246, 238)` + szare kropki ~195 co 18 px, promień 1,5 px).
- Produces: `degrade-bench.mjs` akceptuje te poziomy (i osobny skrót `--hard` albo lista poziomów z CLI; domyślny zestaw 13 starych bez zmian, żeby stare porównania działały 1:1).
- Produces: baseline (v1.06.32) dla 5 nowych poziomów (oba PDF-y) + próbki ~15–20 wycinków z `zeszyt-mateusza` + diagnoza nagrania `2026-12-01-15-03-iphone-skaner.mp4` (wysokość ramki w px wideo i przyczyna ucięcia końca `4a` na `f_09`).

- [ ] **Step 1:** Dodać 5 deterministycznych poziomów (`rot6`, `persp`, `shadow`, `grid`, `dots`) do `scripts/formula-onnx/degrade.py` i dodać listę `HARD_NEW` (opcja `--new` lub argumenty nazw poziomów) w `scripts/formula-onnx/degrade-bench.mjs`.
- [ ] **Step 2:** Wyciąć ~15–20 czystych zadań (bez rozwiązań z prawej) z PDF-ów w `test/fixtures-local/zeszyt-mateusza/` do `test/fixtures-local/zeszyt-mateusza/crops/` i zapisać wzorzec `zestaw.json` w formacie `test/limits-zestaw-listopad.json` (poza gitem).
- [ ] **Step 3:** Sprawdzić nagranie `test/fixtures-local/nagrania/2026-12-01-15-03-iphone-skaner.mp4` (klatki 9 s i 13 s): zmierzyć realną wysokość wykrytej ramki w px klatki wideo i sprawdzić, dlaczego `findFormulaAt` na `4(a)` ucięło prawy brzeg `2)` — wynik do raportu (ustala `SMALL_H` dla Task 4 i ew. poprawkę `whitenBackground` w Task 2).
- [ ] **Step 4:** Uruchomić baseline kodem apki (`npm run dev` na osobnym porcie → `degrade-bench.mjs` na 5 nowych poziomach dla `listopad` i `granice`, `WEAKCHECK=1` + `app-read.mjs` / `score.js` na `zeszyt-mateusza`). Zapisać sekcję „Baseline (v1.06.32)” w `docs/superpowers/research/trudne-warunki-2026-12-01.md`.
- [ ] **Step 5: Commit** `chore(kalkulator): pomiar trudnych warunków (rot6, persp, shadow, grid, dots) — stan wyjściowy`.

---

### Task 2: Wzmocnienie cieni (`whitenBackground`) i usuwanie kratki/kropek (`cleanPaper`)

**Files:**
- Modify: `js/formula-image.js`
- Modify: `js/formula-ocr-worker.js`
- Modify: `js/scanner.js` (`autoTick`, `tapAt`, `showHints`)
- Test: `test/formula-image.js`

**Interfaces:**
- Produces in `MATM0_FIMG` (`js/formula-image.js`):
  - `cleanPaper(img: Img) -> Img` — usuwa niebieską kratkę i blade izolowane kropki tła po `whitenBackground`; czysty czarno-biały obraz zwraca bez modyfikacji (no-op); czas O(N) ≤ 20 ms na oknie wykrywania.
  - ulepszone `whitenBackground(img: Img) -> Img` — gęstsza siatka w poziomie i sąsiad brany tylko dla kafelków gęstych od tuszu (nie zamazuje cienia sąsiednim jasnym kafelkiem).

- [ ] **Step 1: Testy (Node) w `test/formula-image.js`:**
  - `cleanPaper` na czystym czarno-białym obrazie: bajt w bajt bez zmian.
  - `cleanPaper` na syntetycznej niebieskiej kratce `(170, 200, 235)` z czarnym tuszem ORAZ ciemnoniebieskim długopisem `(20, 40, 140)`: kratka → 255, oba tusze zachowane.
  - `cleanPaper` na kremowym tle z bladymi kropkami ~195 (2×2 px) i ciemną kropką mnożenia (2×2 px, jasność 20): blade kropki → 255, ciemna kropka zachowana.
  - `whitenBackground` + `cleanPaper` na ciemnym motywie (białe znaki na ciemnym tle): znaki zostają ciemne na białym tle.
  - `whitenBackground` na mocnym cieniu po prawej (jasność 0,4): tło po obu stronach ≥ 235, tusz ciemny.
  - `findFormulaAt` / `findAllFormulas` na obrazie z kratką i z kropkami po `whitenBackground` + `cleanPaper`: zwraca prostokąt samego wzoru, nie całej strony.
  - Czas `cleanPaper` na obrazie 1000×600: < 20 ms.
- [ ] **Step 2:** Uruchomić `node test/formula-image.js` → potwierdzić FAIL (brak `cleanPaper` / cień za szary).
- [ ] **Step 3:** Zaimplementować poprawkę `whitenBackground` i `cleanPaper` w `js/formula-image.js`; wyeksportować `cleanPaper` w `API`.
- [ ] **Step 4:** Wpiąć `cleanPaper` w:
  - `js/formula-ocr-worker.js` (`whitenBackground` → `cleanPaper` → `trimEdgeBlobs` → `lineCandidates`),
  - `js/scanner.js`: `autoTick` (po `whitenBackground`), `tapAt` i `showHints` (dla zdjęć `!st.page` oraz PDF-ów bez warstwy tekstu `!(st.words && st.words.length)`).
- [ ] **Step 5:** Uruchomić `node test/formula-image.js` → PASS; `npm run lint`, `npm run check`.
- [ ] **Step 6 (pomiar pośredni):** `degrade-bench` na `clean`, `shadow`, `grid`, `dots` (oba PDF-y) + `zeszyt-mateusza`. Jeśli któryś element nie daje zysku lub wprowadza regresję na `clean` — skorygować lub wycofać przed commitem. Dopisać liczby do `docs/superpowers/research/trudne-warunki-2026-12-01.md`.
- [ ] **Step 7: Commit** `feat(kalkulator): skaner — mocniejsze wyrównanie cieni i usuwanie kratki oraz kropek zeszytu`.

---

### Task 3: Prostowanie kąta (`deskew`) w `js/formula-image.js` + worker

**Files:**
- Modify: `js/formula-image.js`
- Modify: `js/formula-ocr-worker.js`
- Test: `test/formula-image.js`

**Interfaces:**
- Produces in `MATM0_FIMG` (`js/formula-image.js`):
  - `deskew(img: Img) -> { img: Img, angle: number }` — szuka kąta w `[-12°, +12°]` przez wariancję rzutowania poziomego tuszu; obraca dwuliniowo na rozszerzonym białym płótnie **tylko gdy** `inkBox.w >= 2 * inkBox.h`, `|angle| >= 1.5°` i wyraźny zysk wariancji; inaczej zwraca oryginalny `img` bez zmian i `angle: 0`.

- [ ] **Step 1: Testy (Node) w `test/formula-image.js`:**
  - syntetyczny szeroki wzór obrócony o `+6°` i `-6°`: `deskew` zwraca `|angle - (±6)| <= 1.2`, po wyprostowaniu tusz nie dotyka krawędzi (nic nie ucięte) i wysokość `inkBox.h` spada.
  - prosty wzór (`0°`): `angle === 0` i `out.img === img` (ta sama referencja, 0 zmienionych pikseli).
  - wąski/kwadratowy wzór (`w < 2 * h`) nawet obrócony: `angle === 0`, `out.img === img`.
  - czas `deskew` na wycinku 400×80: < 25 ms.
- [ ] **Step 2:** `node test/formula-image.js` → FAIL.
- [ ] **Step 3:** Zaimplementować `deskew` w `js/formula-image.js` i wpiąć w `js/formula-ocr-worker.js` (na wybranym kandydacie `cands[c]` przed `toTensor`, oraz dla `img` w trybie `?debug=1`). Sprawdzić pomiarem, czy `inkBlur` do `weakSuspect` liczyć przed czy po `deskew`, oraz czy `persp` po samym obrocie potrzebuje dodatkowego shear.
- [ ] **Step 4:** `node test/formula-image.js` → PASS; `npm run lint`, `npm run check`.
- [ ] **Step 5 (pomiar pośredni):** `degrade-bench` na `clean`, `rot6`, `persp` (oba PDF-y). Dopisać liczby do raportu; jeśli `deskew` psuje `clean` albo nie pomaga na `rot6`/`persp` — dostroić progi.
- [ ] **Step 6: Commit** `feat(kalkulator): skaner — prostowanie obróconych zdjęć wzorów (deskew)`.

---

### Task 4: Podpowiedź „Podejdź bliżej” w aparacie (`js/scanner-auto.js`, `js/scanner.js`)

**Files:**
- Modify: `js/scanner-auto.js`
- Modify: `js/scanner.js`
- Test: `test/scanner-auto.js`, `test/e2e/scanner-camera.spec.js`

**Interfaces:**
- Produces in `MATM0_SCAUTO` (`js/scanner-auto.js`):
  - `SMALL_H: number` (próg wysokości wzoru w pikselach kadru wideo — wartość dobrana w Task 1 z `down2`/`down3` i nagrań iPhone'a, wstępnie ~28–36 px),
  - `tooSmall(r: Rect) -> boolean` (`r.h < SMALL_H`).
- Consumes in `js/scanner.js` (`autoTick` za `touchesEdge`): jeśli `A.tooSmall(px)` → `setHint(u, 'Podejdź bliżej', 'small'); cat.result({ error: 'za daleko' }); return;` (bez zapisu `st.snapRect` i bez `st.detected`); `'small'` w `OWN_HINT`.

- [ ] **Step 1: Testy:**
  - Node (`test/scanner-auto.js`): `tooSmall({ x: 10, y: 10, w: 100, h: SMALL_H - 1 }) === true`, `h === SMALL_H` → `false`.
  - e2e (`test/e2e/scanner-camera.spec.js`): fałszywa kamera z bardzo małym wzorem → pojawia się podpowiedź `Podejdź bliżej`, odczyt workera nie startuje, przycisk `Zrób` nadal włączony; po powiększeniu wzoru na klatce (nawet przy małym ruchu) skaner wykrywa większą ramkę i łapie wzór bez blokady `keepRect`.
- [ ] **Step 2:** Uruchomić `node test/scanner-auto.js` i nowy test e2e → FAIL.
- [ ] **Step 3:** Zaimplementować `SMALL_H` i `tooSmall` w `js/scanner-auto.js` oraz podpięcie w `js/scanner.js`.
- [ ] **Step 4:** `node test/scanner-auto.js`, `npx playwright test test/e2e/scanner-camera.spec.js test/e2e/scanner.spec.js`, `npm run lint`, `npm run check` → PASS.
- [ ] **Step 5: Commit** `feat(kalkulator): aparat — podpowiedź „Podejdź bliżej” dla małego wzoru w kadrze`.

---

### Task 5: Pełna bramka, przegląd całości i wydanie

**Files:**
- Modify: `docs/superpowers/research/trudne-warunki-2026-12-01.md` (końcowa tabela przed/po na wszystkich 15 poziomach + `zeszyt-mateusza`)
- Modify: `docs/superpowers/archive/HANDOFF-nastepna-rozmowa.md`
- Modify: `version.js` (+1), pliki po `npm run sync-version`

- [ ] **Step 1:** Pełny pomiar `degrade-bench` (10 starych + 5 nowych poziomów, oba PDF-y, `WEAKCHECK=1`) + `zeszyt-mateusza`; potwierdzić wszystkie warunki z Global Constraints (69/69 clean, brak nowych cicho złych, czasy ≤ 60 ms). Uzupełnić raport.
- [ ] **Step 2:** Świeży przegląd całości zmian na mocnym modelu (`requesting-code-review`), poprawki jedną falą.
- [ ] **Step 3:** Podbicie `APP_VERSION` w `version.js` (+1), `npm run sync-version`, `npm run test:predeploy` (strażnicy, testy Node, e2e).
- [ ] **Step 4:** Aktualizacja `docs/superpowers/archive/HANDOFF-nastepna-rozmowa.md` (etap trudnych warunków zamknięty; następny krok: pomiar lekkich modeli HMER na `zeszyt-mateusza` i HME100K).
- [ ] **Step 5:** Commit `feat(kalkulator): skaner — trudne warunki (obrót, cienie, kratka/kropki, „Podejdź bliżej”) (v1.06.33)` i `git push origin HEAD:main`.
