# Skaner: stuknij we wzór + powiększanie — plan wykonania

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Na stronie PDF i zdjęciu: stuknięcie we wzór ustawia ramkę i od razu czyta; dwa palce / kółko powiększają, jeden palec poza ramką przesuwa; ostry render z PDF-u; powrót na to samo miejsce; krótka podpowiedź, gdzie są wzory.

**Architecture:** Wykrywanie wzoru to czyste funkcje na pikselach w `js/formula-image.js` (testy w Node). Matematyka widoku i rozpoznawanie gestów — czyste funkcje w nowym `js/scanner-view.js` (testy w Node). `js/scanner.js` łączy to ze sceną, pdf.js i istniejącym `doRead`.

**Tech Stack:** czysty JS (bez budowania), Pointer Events, canvas, pdf.js (`vendor/pdfjs`), Playwright.

**Spec:** `docs/superpowers/specs/2026-11-30-skaner-stuknij-i-zoom-design.md`

## Global Constraints
- Bez nowych zależności; nowe pliki zaczynają się od `// @ts-check`; nowy skrypt wpięty w `index.html` przed `js/scanner.js` i w listę plików `sw.js` (wzór: jak `js/formula-image.js`).
- `touch-action: none` tylko na scenie skanera; globalnego `touchmove` nie ruszać.
- Zoom 1×–6×; stuknięcie = ruch < 8 px i czas < 350 ms; kółko ×1,15 na ząbek.
- Warstwa ostrości ≤ 4096 px bok; odczyt z PDF-u w skali min(6, 2000 / dłuższy bok ramki w punktach PDF).
- Teksty dokładnie: tytuł „Stuknij we wzór albo ustaw ramkę”; pusto: „Tu nie ma wzoru — stuknij w sam wzór”.
- Animacja ramki ~200 ms ease-out, podpowiedź wzorów widoczna ~1 s, gaśnie ~300 ms; `prefers-reduced-motion` = bez przejść.
- `:hover` tylko w `@media (hover: hover)`; bez emoji; cele ≥ 44 px.
- Wydanie: `APP_VERSION` +1 w `version.js`, `npm run sync-version`, `npm run test:predeploy` zielone; commit `feat(kalkulator): … (vX.YY.ZZ)` bez dopisków o AI.

## Review Focus
1. Stuknięcie w czasie trwającego odczytu: nowy odczyt zastępuje stary (żadne dwa wyniki do pola) — test w Task 4.
2. Gest dwoma palcami zaczęty na ramce: powiększa, nie przesuwa ramki ani nie czyta — test w Task 3.
3. Strona PDF obrócona / z CropBox: ramka i render 4–6× pokazują ten sam fragment — test w Task 5 (one-page.pdf + porównanie wycinków).
4. Stuknięcie w marginesie / między zadaniami: brak odczytu, tylko podpowiedź — test w Task 1 (`null`) i Task 4 (e2e).
5. Powrót po „Zmień plik”: stan wyczyszczony, nowy plik bez starego zoomu — test w Task 6.

---

### Task 1: Wykrywanie wzoru z obrazu

**Files:**
- Modify: `js/formula-image.js` (obok `lineCandidates`; eksport w `API`)
- Test: `test/formula-image.js` (dopisać sekcję)

**Interfaces:**
- Produces: `findFormulaAt(img: Img, x: number, y: number) -> {x,y,w,h}|null` (piksele obrazu); `findAllFormulas(img: Img) -> Array<{x,y,w,h}>` (od góry do dołu). Obie w `MATM0_FIMG`.

- [ ] **Step 1: Testy (najpierw czerwone).** Obraz testowy składany w teście: trzy wzory z `test/fixtures/formulas/{frac,sqrt-lim,power}.png` jeden pod drugim, przerwa 12 px, a po lewej każdego czarny prostokąt 10×10 jako „etykieta” 30 px od wzoru; wariant ciasny: przerwa 7 px między wzorami (~40 px wysokości; próg łączenia = max(4 px, 15% wyższego) = 6 px) — nadal 3 osobne wzory.
  - `findFormulaAt(środek drugiego wzoru)` → prostokąt zawiera cały drugi wzór, nie zawiera pikseli pierwszego i trzeciego, nie zawiera etykiety (przerwa 30 px > próg).
  - punkt w lewej części drugiego wzoru i w prawej → ten sam prostokąt (±2 px).
  - punkt w pustym marginesie (prawy brzeg, z dala od tuszu) → `null`.
  - punkt w przerwie między wzorami, bliżej drugiego → drugi wzór.
  - `findAllFormulas` → 3 prostokąty, posortowane po `y`.
- [ ] **Step 2:** `node test/formula-image.js` → FAIL (`findFormulaAt is not a function`).
- [ ] **Step 3: Implementacja** wg spec „Wykrywanie wzoru”: tusz `< 200` po `stretched`; bloki wierszy w oknie ±25% szerokości wokół x z regułą łączenia jak `lineCandidates`; najbliższy blok do 1 wysokości linii, dalej `null`; grupowanie kolumn z progiem 0,5 × wysokość najniższej linii w bloku; 2 przebiegi pion↔poziom; margines 4% wysokości (min. 3 px), przycięty do obrazu. `findAllFormulas`: bloki wierszy po całej szerokości, w każdym grupy kolumn, prostokąty po tych samych zasadach (bez etykiet).
- [ ] **Step 4:** `node test/formula-image.js` → PASS; `node test/smoke-node.js` → 0.
- [ ] **Step 5: Commit** `feat(kalkulator): skaner — wykrywanie wzoru wokół punktu`.

### Task 2: Pomiar „stuknięcie w środek” na PDF-ie Mateusza (narzędzie + pierwsze progi)

**Files:**
- Create: `scripts/formula-onnx/tap-bench.mjs`
- Modify: `scripts/formula-onnx/README.md` (jedna pozycja w liście narzędzi)

**Interfaces:**
- Consumes: `findFormulaAt` (Task 1), `MATM0_OCR.read` (jak `app-read.mjs`).
- Produces: `node scripts/formula-onnx/tap-bench.mjs <pdf> <wynik.json>` → JSON `{ "<id>": { onnx, retry?, otherLine?, rect } }` dla `score.js` (format jak `app-read.mjs`), id `1a`…`9n`; dla każdego wzoru 3 stuknięcia (środek, 25% i 75% szerokości) → klucze `<id>`, `<id>@l`, `<id>@r` (score.js czyta tylko `<id>`; wynik @l/@r porównywany osobnym podsumowaniem „ten sam prostokąt co środek”).
- [ ] **Step 1:** Skrypt: pozycje wzorów z PDF-u tak jak `crop.py` (etykiety `(a)` i nagłówki `N.`; wywołanie `crop.py` przez `~/.venvs/paddle-onnx/bin/python -I` z nowym przełącznikiem `--boxes <json>` zapisującym prostokąty zamiast PNG), render strony w 2× przez pdf.js w Chrome (ta sama ścieżka co apka: `page.render`, skala jak `PDF_SCALE`), stuknięcia → `findFormulaAt` → wycinek → `MATM0_OCR.read`.
- [ ] **Step 2:** Uruchom na `../../test/fixtures-local/zestaw-listopad-2026.pdf`, potem `node scripts/formula-onnx/score.js $PWD <wynik.json> test/limits-zestaw-listopad.json -v`. Zapisz wynik przed strojeniem w opisie commita.
- [ ] **Step 3:** Stroić progi Task 1 aż: ≥ 66/69 od razu dobrze, 0 cicho złych, prostokąt @l/@r = środek w ≥ 67/69. Każda zmiana progu z komentarzem w kodzie i zielonym `node test/formula-image.js`.
- [ ] **Step 4: Commit** `test(kalkulator): pomiar stuknięcia we wzór na zestawie (wynik X/69)`.

### Task 3: Widok: powiększanie i przesuwanie

**Files:**
- Create: `js/scanner-view.js`; Test: `test/scanner-view.js` (wpiąć w `scripts/run-tests.mjs` obok `test/formula-image.js`)
- Modify: `js/scanner.js` (`st.view`, `content()`, `layout()`, obsługa wskaźników na `u.stage`), `index.html`, `sw.js`, CSS skanera (`touch-action: none` na scenie)
- Test e2e: `test/e2e/scanner.spec.js` (nowy `describe('powiększanie')`)

**Interfaces:**
- Produces (`MATM0_SCANVIEW`): `zoomAt(view:{z,px,py}, factor:number, cx:number, cy:number, base:{w,h,sw,sh}) -> view` (punkt pod (cx,cy) zostaje w miejscu; z w [1,6]; przy z=1 px=py=0); `clampView(view, base) -> view` (obraz nie odjeżdża poza scenę); `classify(down:{x,y,t}, up:{x,y,t}) -> 'tap'|'drag'` (8 px, 350 ms).
- `content(u)` zwraca to co dziś, ale z `w,h` × `z` i `x,y` przesuniętymi o `px,py`; przy zoomie zakres ramki `x0..y1` = widoczna część (jak dla `cover`).
- [ ] **Step 1: Testy Node** dla `zoomAt` (punkt stały, granice 1 i 6), `clampView`, `classify` (7 px/300 ms = tap, 9 px = drag, 400 ms = drag).
- [ ] **Step 2:** FAIL → implementacja → PASS.
- [ ] **Step 3: e2e (czerwone, potem zielone):** zdjęcie `frac.png`; dwa palce (CDP `Input.dispatchTouchEvent`) rozsuwane od środka → ramka (getBoundingClientRect) rośnie ~proporcjonalnie, a `_frame()` w ułamkach obrazu bez zmian; jeden palec poza ramką po zoomie → obraz i ramka przesuwają się razem; dwa palce zaczęte na ramce → ułamki ramki bez zmian i brak odczytu; kółko myszy → zoom wokół kursora. Dodać do `MATM0_SCANNER` testowy `_frame()` zwracający `st.f` i `_view()` zwracający `st.view`.
- [ ] **Step 4:** Wszystkie dotychczasowe `test/e2e/scanner*.spec.js` zielone (uchwyty, lupa, klawiatura bez zmian).
- [ ] **Step 5: Commit** `feat(kalkulator): skaner — powiększanie i przesuwanie strony`.

### Task 4: Stuknięcie = ramka + odczyt

**Files:**
- Modify: `js/scanner.js` (stuknięcie na scenie i w ramce, animacja ramki, tytuł, podpowiedź); CSS skanera (przejście ramki, `prefers-reduced-motion`)
- Test e2e: `test/e2e/scanner.spec.js`

**Interfaces:**
- Consumes: `findFormulaAt` (Task 1), `classify`, widok (Task 3), `doRead(u)`.
- Produces: `tapAt(u, clientX, clientY)` w `scanner.js`: przelicza punkt przez `content()` na piksele `st.source.snapshot()`, `findFormulaAt`, `null` → `setHint(u, 'Tu nie ma wzoru — stuknij w sam wzór', 'tap')`; inaczej `st.f` = prostokąt w ułamkach, animacja, `doRead(u)`.
- [ ] **Step 1: e2e czerwone:** obraz z 3 wzorami (jak Task 1, składany w `page.evaluate`) → stuknięcie w środkowy → `_frame()` obejmuje środkowy (porównanie z oczekiwanym prostokątem ±3%) i pojawia się `aria-busy` na „Odczytaj”; stuknięcie w margines → podpowiedź z dokładnym tekstem, brak odczytu; drugie stuknięcie w trakcie odczytu → do pola trafia tylko wynik drugiego (mock `MATM0_OCR.read` z opóźnieniem, wzór jak istniejące testy z mockiem); tytuł = „Stuknij we wzór albo ustaw ramkę”; stuknięcie w środek ramki bez ruchu = wykrycie + odczyt, przeciągnięcie ramki o ≥ 8 px = tylko przesunięcie.
- [ ] **Step 2:** implementacja → zielone; animacja ramki sprawdzona klatka po klatce (≥ 20 kl./s, nagranie Playwright `recordVideo` albo pętla zrzutów) — bez skoku na początku i końcu.
- [ ] **Step 3: Commit** `feat(kalkulator): skaner — stuknij we wzór i od razu czytaj`.

### Task 5: PDF ostry: render przy odczycie i po powiększeniu

**Files:**
- Modify: `js/scanner.js` (`pickPage` zapamiętuje `st.page` i bazowy `st.vp`; źródło PDF dostaje `crop(rect)`; warstwa ostrości)
- Test e2e: `test/e2e/scanner.spec.js` (sekcja PDF, `pickPdf`)

**Interfaces:**
- Produces: źródło PDF w `useSource` ma dodatkowo `crop: (r:{x,y,w,h} w ułamkach) => Promise<Img>` — render `page.render` z `viewport = page.getViewport({ scale: s })` i `transform` przesuwającym obszar do (0,0), białe tło; `doRead` używa `st.source.crop` gdy jest, inaczej `cropToImage` jak dziś.
- Warstwa ostrości: osobny canvas nad stroną, render widocznego fragmentu po 150 ms ciszy gestu; poprzedni render anulowany (`task.cancel()`); znika przy z = 1 i przy zmianie strony.
- [ ] **Step 1: e2e czerwone:** `one-page.pdf` → ramka na wzorze → przechwycony obraz wysłany do `MATM0_OCR.read` (mock) ma dłuższy bok > 2,5 × wycinka z canvasu 2× tego samego obszaru i ten sam środek treści (porównanie bbox tuszu w ułamkach ±2%); po zoomie 3× pojawia się warstwa ostrości o szerokości ≈ szerokość sceny × dpr; przy z=1 warstwy nie ma.
- [ ] **Step 2:** implementacja → zielone; pamięć: `canvas.width = canvas.height = 0` przy zwalnianiu warstw (jak `pickPage`).
- [ ] **Step 3:** ponownie Task 2 `tap-bench` → zapisz wynik po (oczekiwane ≥ wynik z Task 2; 4f w luźnej ramce dobrze).
- [ ] **Step 4: Commit** `feat(kalkulator): skaner — ostry odczyt i ostry obraz z PDF-u`.

### Task 6: Powrót na to samo miejsce

**Files:**
- Modify: `js/scanner.js` (`open`, `resetUi`, `loadFile`, `pickPage`, `closeDlg`)
- Test e2e: `test/e2e/scanner.spec.js`

**Interfaces:**
- Produces: `st.last = { file: File, page: number|null, view: {z,px,py}, f: {x,y,w,h} } | null` w pamięci modułu. Zamknięcie okna zapisuje; `open` z `st.last` → `loadFile(file)` i po wyrenderowaniu strony przywraca `page`, `view`, `f` (bez listy miniatur). „Zmień plik” / wybór nowego pliku → `st.last = null` przed wczytaniem.
- [ ] **Step 1: e2e czerwone:** PDF 2 strony → strona 2 → zoom → zamknij → otwórz → od razu strona 2, ten sam `_view()` i `_frame()`; „Zmień plik” → nowy plik ma `_view().z === 1`; przeładowanie strony = brak powrotu (zwykły start).
- [ ] **Step 2:** implementacja → zielone. **Commit** `feat(kalkulator): skaner — powrót do tej samej strony i powiększenia`.

### Task 7: Podpowiedź, gdzie są wzory

**Files:**
- Modify: `js/scanner.js` (po `useSource` i po powrocie), CSS skanera (`.scanner-hints`, `pointer-events: none`)
- Test e2e: `test/e2e/scanner.spec.js`

**Interfaces:**
- Consumes: `findAllFormulas` (Task 1), `content()` (Task 3).
- [ ] **Step 1: e2e czerwone:** obraz z 3 wzorami → po pokazaniu 3 elementy `.scanner-hint` w miejscach wzorów (±3%), po 1,6 s brak widocznych; stuknięcie przez podpowiedź działa (Task 4); `prefers-reduced-motion: reduce` → bez `transition` (computed style).
- [ ] **Step 2:** implementacja (wyliczenie w `requestIdleCallback`/`setTimeout(0)`, żeby nie blokować pierwszej klatki; obramowania podążają za zoomem, póki widoczne) → zielone; sprawdzenie klatka po klatce (≥ 20 kl./s).
- [ ] **Step 3: Commit** `feat(kalkulator): skaner — krótka podpowiedź, gdzie są wzory`.

### Task 8: Wydanie

- [ ] `tap-bench` końcowy: ≥ 66/69, 0 cicho złych (wynik do commita); `score.js` na 58 granicach bez pogorszenia (≥ 56/58).
- [ ] Przekazanie (`docs/superpowers/archive/HANDOFF-nastepna-rozmowa.md`): co zrobione, wynik pomiaru, co sprawdzić na iPhonie (gesty, ostrość, powrót, podpowiedź).
- [ ] `version.js` +1, `npm run sync-version`, `npm run test:predeploy` zielone (czekać na wynik w tle z powiadomieniem), commit `feat(kalkulator): skaner — stuknij we wzór, powiększanie, ostry PDF (vX.YY.ZZ)`, push `git push origin HEAD:main`.
