# Aparat „łap sam” + odczyt ze słabszych zdjęć — plan wykonania

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Skaner sam łapie wzór pod krzyżykiem (karta „Wstaw / Jeszcze raz”, nic bez stuknięcia), a słabe obrazy czyta lepiej — każda obróbka tylko po zysku na pomiarze, 0 cicho złych na poziomie realistycznym.

**Architecture:** Czysta logika łapania (ruch, ostrość, hamulec ramki, zgodność odczytów, wybór klatki) w nowym module `js/scanner-auto.js` testowanym w Node; `js/scanner.js` tylko podpina ją do istniejącej pętli aparatu (500 ms) i UI. Warstwa 2 (słaby wycinek → drugi odczyt poprawionego obrazu, zgodność) w `js/formula-image.js` + `js/formula-ocr-worker.js`. Pomiar: nowe `degrade.py` + `degrade-bench.mjs` obok `tap-bench.mjs`, ocena istniejącym `score.js`.

**Tech Stack:** czysty JS (IIFE + `module.exports` jak `formula-image.js`, `// @ts-check`), onnxruntime-web w workerze, Playwright (fałszywa kamera `frac.y4m`), Python (PIL) w `~/.venvs/paddle-onnx` uruchamiany z `-I`.

**Spec:** `docs/superpowers/specs/2026-11-30-aparat-lap-sam-design.md`

## Global Constraints
- Nic nie trafia do pola bez stuknięcia „Wstaw” (decyzja Mateusza). Spust „Zrób” zostaje zawsze.
- Bramka „0 cicho złych”: twarda na poziomie realistycznym — σ ≤ 1,5, JPEG ≥ 30, pomniejszenie ≤ ⅓, „telefon w słabym świetle”; cięższe tylko raportowane. Czysty zestaw listopad zostaje 69/69.
- Obróbka / najlepsza klatka / uśrednianie wchodzą tylko przy zysku na pomiarze (inaczej odpadają, bez żalu).
- Ustawienie `STATE.settings.scannerAuto`, brak w zapisie = `true`, bez migracji; etykieta „Łap sam” w Ustawieniach → Skaner wzorów.
- Teksty podpowiedzi (po polsku, bez emoji): „Przytrzymaj nieruchomo”, „Nieostro — odsuń trochę telefon”, „Wzór wychodzi poza kadr”, istniejące „Za ciemno — włącz światło”.
- Progi łapania jako stałe na górze `js/scanner-auto.js` (strojone na iPhonie).
- Każde `:hover` w `@media (hover: hover)`; cele ≥ 44 px; `prefers-reduced-motion` = bez dociągania/błysku (ramka staje od razu).
- Nowe pliki od `// @ts-check`; commity `typ(kalkulator): … (vX.YY.ZZ)` po polsku, bez dopisków o AI.
- Wydanie: `APP_VERSION` +1 (obecnie `v1.06.29`), `npm run sync-version`, `npm run test:predeploy`; sprawdzić `git log -3` przed numerem. Wypychanie: `git push origin HEAD:main`.
- Skille przy zadaniach UI: `mobile-native` (aparat na iPhonie), `emil-design-eng` + `animate` (dociąganie, błysk, karta).

## Review Focus
1. Strumień kamery zatrzymany / karta przeglądarki ukryta w trakcie odczytu — pętla nie może wstawić karty po zamknięciu okna ani czytać w tle (sprawdzane: Task 4 test „Escape w trakcie łapania”).
2. Obrót telefonu (zmiana `videoWidth`) w trakcie łapania — zapamiętany prostokąt hamulca w starych współrzędnych; ma się wyzerować, nie złapać złego wzoru (Task 3: `syncVideo` zeruje stan łapacza, test jednostkowy `reset`).
3. Ręczne przeciągnięcie ramki / stuknięcie we wzór w trakcie łapania — ręka wygrywa: łapanie wstrzymane do ruchu obrazu (Task 4 test).
4. Pusta kartka / sam tekst pod krzyżykiem — `findFormulaAt` nic nie daje albo odczyt = błąd: bez karty, bez migania podpowiedzi, przerwa po 3 nieudanych (Task 2 test łapacza).
5. „Łap sam” wyłączone w trakcie otwartego aparatu — zmiana działa od następnego otwarcia; dzisiejsza ścieżka „Zrób” bez zmian (Task 3 test e2e z wyłączonym przełącznikiem).

---

### Task 1: Pomiar zepsutych obrazów (warstwa 3)

**Files:**
- Create: `scripts/formula-onnx/degrade.py`, `scripts/formula-onnx/degrade-bench.mjs`
- Modify: `scripts/formula-onnx/score.js` (flaga `--json <plik>`), `scripts/formula-onnx/README.md` (sekcja „Pomiar zepsutych obrazów”)
- Create: `docs/superpowers/research/pomiar-zepsute-2026-11-30.md`

**Interfaces:**
- Produces: `python -I degrade.py <crops> <out> <level>` zapisuje `<out>/<id>.png`; poziomy (nazwy stałe, używane w raporcie i dalszych zadaniach): `clean`, `blur08`, `blur15`, `blur25`, `jpeg60`, `jpeg30`, `jpeg15`, `down2`, `down3`, `down4`, `noise`, `dark`, `phone` (blur 0,8 + szum σ=8 + JPEG 40). Realistyczne = `clean blur08 blur15 jpeg60 jpeg30 down2 down3 noise dark phone`.
- Produces: `node degrade-bench.mjs <pdf> <folder> <wzorzec.json> [poziomy…]` → tabela w stdout + `<folder>/summary.json` `{ [level]: { ok, niepewneDobre, niepewneZle, blad, cichoZle, n } }`; kod wyjścia 1, gdy `cichoZle > 0` na poziomie realistycznym.
- Produces: `score.js … --json <plik>` zapisuje te same liczniki co linia podsumowania.
- Env `ENHANCE=0|1` przekazywany do `app-read.mjs` → `MATM0_OCR.read(img, { enhance })` (od Task 6; wcześniej ignorowany).

- [ ] **Step 1:** `score.js`: przy `--json <plik>` zapis `{ ok, niepewneDobre, niepewneZle, blad, cichoZle, n, solved }`. Sprawdź: `node scripts/formula-onnx/score.js $PWD <stary-wynik.json> test/limits-zestaw-listopad.json --json /tmp/x.json` daje te same liczby co linia tekstu.
- [ ] **Step 2:** `degrade.py`: PIL — `GaussianBlur(σ)`, zapis JPEG z `quality`, `resize(1/k, BICUBIC)` i z powrotem, szum Gaussa ze stałym ziarnem (`random.seed(id)` — powtarzalnie), `dark` = jasność ×0,55 i kontrast ×0,6. Uruchamiany przez `~/.venvs/paddle-onnx/bin/python -I`.
- [ ] **Step 3:** `degrade-bench.mjs`: raz `tap-bench.mjs` (wycinki 2× jak apka, tylko środek — bez `@l/@r`), potem dla każdego poziomu `degrade.py` → `app-read.mjs` → `score.js --json`; tabela poziom × kategorie.
- [ ] **Step 4:** Uruchom (`npm run dev` w tle): `node scripts/formula-onnx/degrade-bench.mjs ../../test/fixtures-local/zestaw-listopad-2026.pdf $SCRATCH/deg test/limits-zestaw-listopad.json`. Oczekiwane: `clean` = 69 ok, 0 cicho złych (zgodnie z v1.06.26). Ten sam pomiar dla `granice-2026.pdf` z `test/limits-zestaw.json`.
- [ ] **Step 5:** Raport `research/pomiar-zepsute-2026-11-30.md`: tabela „przed” dla obu PDF-ów, lista cicho złych na poziomach realistycznych (id + odczyt). Jeśli są — zaznacz: warstwa 2 (Task 6) ma je zamienić w „niepewne” przez regułę zgodności.
- [ ] **Step 6: Commit** `chore(kalkulator): pomiar odczytu na zepsutych obrazach (degrade-bench)`.

### Task 2: Logika łapania — `js/scanner-auto.js`

**Files:**
- Create: `js/scanner-auto.js`, `test/scanner-auto.js`
- Modify: `scripts/run-tests.mjs` (dopisz `test/scanner-auto.js` obok `test/scanner-view.js`), `index.html` (skrypt przed `js/scanner.js`), `sw.js` (lista plików, jeśli wylicza `js/`)

**Interfaces:**
- Produces (`window.MATM0_SCAUTO` i `module.exports`):
  - stałe `STILL_DIFF = 6` (średnia |Δ jasności| miniatury 64×36), `MOVE_BIG = 25`, `STILL_TICKS = 2`, `MOVE_HINT_MS = 1500`, `FAIL_PAUSE = 3`, `PAUSE_MS = 3000`, `BRAKE_MARGIN = 0.1`, `EDGE_PX = 4`.
  - `lumaThumb(data: Uint8ClampedArray): Float32Array` — jasność miniatury RGBA.
  - `frameDiff(a: Float32Array, b: Float32Array): number` — średnia |a−b|.
  - `keepRect(old: Rect|null, cross: {x,y}, diff: number): boolean` — `true` = zostaw starą ramkę (krzyżyk w `old` powiększonym o `BRAKE_MARGIN` i `diff < MOVE_BIG`).
  - `touchesEdge(r: Rect, w: number, h: number): boolean` — prostokąt w odległości ≤ `EDGE_PX` od krawędzi klatki.
  - `sameRead(a: {expr?:string,error?:string}, b): boolean` — oba bez błędu i `expr` równe po usunięciu spacji.
  - `pickSharpest(imgs: Img[], score: (img)=>number): Img`; `averageImgs(imgs: Img[]): Img` (te same wymiary, średnia RGBA).
  - `createCatcher(now: () => number)` → obiekt ze stanem `'idle'|'reading'|'caught'|'paused'|'locked'` i metodami:
    `tick({ diff, sharp, dark }): { hint: ''|'move'|'blur'|'dark', read: boolean }` (read = obraz stoi ≥ `STILL_TICKS`, ostry, nie ciemny, stan `idle`, brak pauzy/blokady);
    `result(r): { caught: null|{ expr, uncertain, cut, otherLine, check } }` (pierwszy dobry → czeka na drugi; drugi zgodny → złapane; niezgodny → licznik; po `FAIL_PAUSE` niezgodnych par → złapane z lepszym odczytem i `uncertain: true`; błąd → licznik, po `FAIL_PAUSE` pauza `PAUSE_MS`);
    `retry()` → stan `locked` do pierwszego `tick` z `diff ≥ STILL_DIFF`; `reset()` (obrót, ręczna ramka).
  - Typ `Rect = {x,y,w,h}` w pikselach klatki.

- [ ] **Step 1: Testy (Node, styl `ok(name, cond, got)` jak `test/formula-image.js`):**
  - `frameDiff` identycznych = 0; przesunięta miniatura > `MOVE_BIG`.
  - `keepRect({x:100,y:100,w:200,h:50}, {x:205,y:125}, 3)` = true (w środku); `{x:400,y:125}` = false; w środku, ale `diff 40` = false; `old=null` = false.
  - `touchesEdge({x:2,y:50,w:100,h:20}, 640, 360)` = true; `{x:50,…}` = false.
  - `sameRead({expr:'lim n→∞ (2n+1)/(6n+5)'},{expr:'lim n→∞ (2n+1)/(6n +5)'})` = true; z `error` = false.
  - `pickSharpest` zwraca obraz o najwyższym wyniku; `averageImgs` z [0,255] = 127/128 na pikselu.
  - Łapacz (sztuczny zegar): dwa `tick({diff:1,sharp:true})` → drugi `read: true`; `result(A)` → `caught null`; `result(A')` zgodne → `caught.expr`; po `retry()` `tick({diff:1})` nie czyta, po `tick({diff:10})` i dwóch spokojnych czyta znowu; 3 niezgodne pary → `caught.uncertain === true`; 3 błędy → `tick` nie czyta przez `PAUSE_MS`, potem czyta; ruch przez < 1500 ms → `hint ''`, po ≥ 1500 ms → `'move'`; `reset()` czyści pierwszy odczyt.
- [ ] **Step 2:** `node test/scanner-auto.js` — FAIL (brak modułu).
- [ ] **Step 3:** Moduł wg interfejsów; wzór pakowania IIFE + `module.exports` jak `js/formula-image.js`.
- [ ] **Step 4:** `node test/scanner-auto.js` → 0 błędów; `npm run check` i `npm run lint` czyste.
- [ ] **Step 5: Commit** `feat(kalkulator): logika „łap sam” — ruch, hamulec ramki, zgodność odczytów`.

### Task 3: Przełącznik i pętla w aparacie (podpowiedzi + dociąganie ramki)

**Files:**
- Modify: `app.js` (domyślne `scannerAuto: true` obok `scannerHints:64`, wczytanie obok `:350`, `window.matm0ScannerAuto` obok `:14006`, checkbox obok `:14007`), `index.html` (checkbox `#settingScannerAuto` „Łap sam” pod `#settingScannerHints:1428`, opis: „Aparat sam łapie wzór pod krzyżykiem; wstawiasz go stuknięciem.”), `js/scanner.js` (pętla `setInterval` w `startCamera` ok. `:239`, `syncVideo:316`, krzyżyk na scenie), `style.css`/plik stylów skanera (krzyżyk, animacja ramki).
- Test: `test/e2e/scanner-camera.spec.js`

**Interfaces:**
- Consumes: Task 2 (`MATM0_SCAUTO.*`), istniejące `findFormulaAt(img, px, py)`, `blurScore`, `BLUR_MIN`, `setHint(u, text, kind)`, `cropToImage`.
- Produces: w `st` pola `catcher`, `snapRect: Rect|null`; funkcja `autoTick(u)` wołana z pętli 500 ms; zdarzenie `read` łapacza woła `autoRead(u)` (Task 4).

- [ ] **Step 1: Testy e2e** (fałszywa kamera `frac.y4m`, klatka stoi):
  - „łap sam: krzyżyk widoczny, ramka dociąga się do wzoru” — po ≤ 3 s ramka ≈ `FRAME_ON_FORMULA` (tolerancja 0,05 ułamka).
  - „łap sam wyłączone: brak krzyżyka, ramka domyślna, „Zrób” działa jak dziś” (ustawienie przez `localStorage` przed `goto`).
  - „reduced motion: ramka staje bez przejścia” (`page.emulateMedia({ reducedMotion: 'reduce' })`, brak `transition` na ramce).
- [ ] **Step 2:** Uruchom — FAIL.
- [ ] **Step 3:** Ustawienie w `app.js`/`index.html` wg wzoru `scannerHints`.
- [ ] **Step 4:** `autoTick(u)`: miniatura → `lumaThumb`/`frameDiff` z poprzednią; `catcher.tick` → `setHint` (teksty z Global Constraints; pusty kind czyści tylko własne podpowiedzi). Przy `read` i ostrym wycinku wokół krzyżyka: `findFormulaAt` w punkcie krzyżyka na wycinku ok. 60 % klatki; `keepRect` decyduje, czy zmienić `snapRect`; `touchesEdge` → podpowiedź „Wzór wychodzi poza kadr” i bez odczytu; inaczej ramka = `snapRect` (przejście 200 ms `cubic-bezier(0.2, 0, 0, 1)` na `transform`, bez przy reduced motion) i `autoRead(u)` (w tym zadaniu zaślepka). Pętla nic nie robi, gdy `document.hidden`, gdy otwarta karta, gdy palec trzyma ramkę/uchwyt.
- [ ] **Step 5:** `syncVideo` (obrót) i ręczne przesunięcie ramki / `tapAt` → `catcher.reset()`, `snapRect = null`.
- [ ] **Step 6:** Testy e2e z Step 1 i cały `test/e2e/scanner-camera.spec.js` → PASS; `npm run check`, `npm run lint`.
- [ ] **Step 7: Commit** `feat(kalkulator): łap sam — krzyżyk, podpowiedzi i ramka dociągana do wzoru`.

### Task 4: Złapane — podwójny odczyt i karta „Wstaw / Jeszcze raz”

**Files:**
- Modify: `js/scanner.js` (`autoRead`, karta; reużyć `showUnsure:694` dla niepewnych i `insertExpr:687` + `closeDlg:719` dla „Wstaw”), style karty.
- Test: `test/e2e/scanner-camera.spec.js`

**Interfaces:**
- Consumes: Task 2 `catcher.result/retry`, Task 3 `snapRect`, `MATM0_OCR.read(img, opts)`.
- Produces: karta `.scanner-caught` z wzorem narysowanym (jak podgląd przy wyniku) i przyciskami „Jeszcze raz” / „Wstaw”; przy niepewnym — dzisiejsze teksty ostrzeżeń w tej samej karcie.

- [ ] **Step 1: Testy e2e:**
  - „łap sam: bez „Zrób” pojawia się karta z wzorem, pole bez zmian; „Wstaw” wstawia `FRAC_EXPR` i zamyka okno”.
  - „„Jeszcze raz”: podgląd wraca, ta sama nieruchoma klatka nie łapie się ponownie przez 4 s”.
  - „Escape w trakcie łapania: okno zamknięte, żadnej karty, ścieżki zatrzymane, pole bez zmian” (Review Focus 1).
  - „ręczne przeciągnięcie ramki w trakcie: łapanie wstrzymane, „Zrób” czyta ręczną ramkę” (Review Focus 3).
  - „łap sam przy wyłączonym: po 4 s brak karty”.
- [ ] **Step 2:** FAIL.
- [ ] **Step 3:** `autoRead(u)`: zatrzymana klatka wycinka `snapRect` → `MATM0_OCR.read` → `catcher.result`; jeden odczyt naraz; po złapaniu: podgląd stoi (jak `shoot`), ramka błyska raz (opacity 1→0,4→1, 240 ms; bez przy reduced motion), `navigator.vibrate?.(15)`, karta. „Jeszcze raz” → `catcher.retry()`, podgląd na żywo. Wynik odrzucany, gdy okno zamknięte / `camId` się zmienił (ten sam strażnik co `done()` w odczycie „Zrób”).
- [ ] **Step 4:** PASS + cały plik kamery; `npm run check`, `npm run lint`.
- [ ] **Step 5: Commit** `feat(kalkulator): łap sam — karta złapanego wzoru, dwa zgodne odczyty`.

### Task 5: Najlepsza klatka i uśrednianie w słabym świetle

**Files:**
- Modify: `js/scanner.js` (bufor ostatnich 4 wycinków `snapRect` z czasu, gdy obraz stoi), `scripts/formula-onnx/degrade.py` (poziom `noise4avg`: 4 niezależne ziarna szumu `noise`, uśrednione), `docs/superpowers/research/pomiar-zepsute-2026-11-30.md`
- Test: `test/scanner-auto.js` (już ma `pickSharpest`/`averageImgs`), e2e bez zmian

**Interfaces:**
- Consumes: Task 2 `pickSharpest`, `averageImgs`; Task 1 `degrade-bench`.

- [ ] **Step 1:** Pomiar: `degrade-bench … noise noise4avg dark` — czy średnia z 4 klatek podnosi „ok” względem `noise` i nie dodaje cicho złych. Wynik do raportu.
- [ ] **Step 2:** Jeśli zysk: w `autoRead` przy średniej jasności < `DARK_MEAN + 30` → `averageImgs` z bufora (wymiary równe; inaczej najostrzejszy), w pozostałych → `pickSharpest(bufor, blurScore)`. Jeśli brak zysku z uśredniania — tylko `pickSharpest`; decyzja wpisana do raportu.
- [ ] **Step 3:** `node test/scanner-auto.js`, `test/e2e/scanner-camera.spec.js` PASS.
- [ ] **Step 4: Wydanie 1 („łap sam”)** — `version.js` +1 (sprawdź `git log -3`), `npm run sync-version`, `npm run test:predeploy` w tle (w trakcie nie zmieniać plików), commit `feat(kalkulator): aparat „łap sam” — złapanie bez „Zrób”, karta „Wstaw” (vX.YY.ZZ)`, `git push origin HEAD:main`. W przekazaniu lista do iPhone'a: łapanie, hamulec ramki przy drżącej ręce, podpowiedzi, „Jeszcze raz”, bateria i ciepło po 3 min (porównanie z dzisiejszym aparatem).

### Task 6: Warstwa 2 — drugi odczyt słabego wycinka i zgodność

**Files:**
- Modify: `js/formula-image.js` (`isWeak`, `enhance`, eksport w `API`), `js/formula-ocr-worker.js` (pętla prób ok. `:47-57`), `js/formula-ocr.js` (`read(img, { debug, enhance })`, domyślnie `enhance: true`), `scripts/formula-onnx/app-read.mjs` (env `ENHANCE`)
- Test: `test/formula-image.js`, raport pomiaru

**Interfaces:**
- Produces: `isWeak(img: Img): boolean` — wzór (po `lineCandidates`) niższy niż `WEAK_H` px albo `blurScore < WEAK_BLUR`; progi z pomiaru (start: `WEAK_H = 40`, `WEAK_BLUR = 300`). `enhance(img: Img): Img` — wariant wybrany pomiarem spośród: powiększenie 2× (Lanczos/`cubic` z `resample`), unsharp mask (σ 1, siła 0,6), oba.
- W workerze: gdy `m.enhance !== false` i `isWeak(cands[0])` — dodatkowy odczyt `enhance(cands[0])` (pad 0). Zgodny `expr` z najlepszym dotychczasowym → wynik bez `uncertain` (jeśli ten nie był niepewny z innych powodów); różny → lepszy wg dzisiejszych reguł, **zawsze** `uncertain: true`, `check: 'enhance'`. Najwyżej +2 odczyty; czysty wycinek (`!isWeak`) — droga bez zmian.

- [ ] **Step 1: Testy (Node):** `isWeak` = false dla `frac.png` z fixtures, true po rozmyciu σ=2 (jest już pomocnik rozmycia w teście `blurScore`) i po pomniejszeniu do 30 px wysokości; `enhance` zwraca obraz większy (2×) albo tych samych wymiarów, wartości w 0..255.
- [ ] **Step 2:** FAIL → implementacja → PASS.
- [ ] **Step 3:** Pomiar: `ENHANCE=0` i `ENHANCE=1` dla wszystkich poziomów i obu PDF-ów, każdy wariant `enhance` osobno. Wybierz wariant z największym „ok + niepewneDobre” przy 0 cicho złych na realistycznych i bez straty na `clean`. Brak zysku → warstwa 2 nie wchodzi (zostaw tylko regułę zgodności, jeśli Task 1 znalazł cicho złe na realistycznych; inaczej wycofaj zmiany i zapisz w raporcie).
- [ ] **Step 4:** Komunikat „sprawdź” dla `check: 'enhance'` w `showUnsure` — „Obraz słaby — sprawdź odczyt:”; e2e `scanner.spec.js` (niepewny) i `scanner-camera.spec.js` PASS; `degrade-bench` kod wyjścia 0.
- [ ] **Step 5: Wydanie 2** jak w Task 5 Step 4, commit `feat(kalkulator): skaner — drugi odczyt słabego zdjęcia, zgodność zamiast zgadywania (vX.YY.ZZ)`; raport „po” w `research/`; przekazanie (`HANDOFF-nastepna-rozmowa.md`) uzupełnione.
