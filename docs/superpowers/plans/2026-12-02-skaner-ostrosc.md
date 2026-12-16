# Skaner: ostrość na słabszych aparatach — plan wdrożenia

> **STATUS: WDROŻONE (v1.06.64–v1.06.69)**

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** lepszy odczyt rozmytych/małych wycinków wszędzie, a na Androidzie prawdziwe zdjęcie z autofokusem i prośba o ostrzenie.

**Architecture:** obróbka obrazu w `js/formula-image.js` (wywoływana w workerze), sprawdzana `degrade-bench`; sprzęt w `js/scanner.js`
za sprawdzeniem `getCapabilities()` / `ImageCapture`, bez zmian zachowania na telefonach bez tych funkcji.

**Tech Stack:** czysty JS, ONNX PP-FormulaNet-S w workerze, getUserMedia / ImageCapture, Playwright (atrapa ścieżki wideo).

**Spec:** `docs/superpowers/specs/2026-12-02-skaner-ostrosc-design.md`

## Global Constraints
- Zero nowych „cicho złych” na poziomach realistycznych `degrade-bench`; `clean` nie gorszy niż 56 ok (baza deg-v3).
- Telefony bez `takePhoto`/`focusMode` działają jak dziś (sprawdzamy możliwości, nie zakładamy).
- Bez nowych zależności, bez budowania; nowe pliki z `// @ts-check`; bez emoji.
- Wydanie: `APP_VERSION` +1 i `npm run sync-version`, commit `typ(kalkulator): … (vX.YY.ZZ)`; przed wydaniem `git fetch` i sprawdzenie numeru na origin/main.

## Review Focus
- `takePhoto` odrzuca (zajęta kamera, brak uprawnień, stary Chrome) → „Zrób” bierze klatkę z podglądu, bez komunikatu błędu.
- `takePhoto` zwraca zdjęcie w innej orientacji/proporcjach niż podgląd → krzyżyk nadal trafia w ten sam wzór (przeliczenie środka po proporcjach).
- `applyConstraints` z `focusMode` rzuca albo nic nie robi → brak pętli ponowień (najwyżej raz na serię rozmycia), podgląd nie zamiera.
- Wyostrzanie na czystym wycinku → brak zmian (próg na `inkBlur`).
- Zamknięcie skanera w trakcie `takePhoto` → wynik ignorowany (sprawdzenie `st.camId`).

---

### Task 1: Wyostrzanie/powiększanie słabych wycinków (pomiar)

**Files:** Modify `js/formula-image.js` (`toTensor` opcja `sharpen`), `js/formula-ocr-worker.js` (użycie dla słabych wycinków); Test `test/formula-image.js`.

**Interfaces:** Produces `toTensor(img, { …, sharpen?: number })` — unsharp mask na szarości po przeskalowaniu; 0/brak = dziś.

- [ ] Baza: `degrade-bench` (clean blur08 blur15 blur25 down2 down3 phone) — wyniki deg-v3 jako odniesienie.
- [ ] Spike wariantów: (a) wyostrzanie zawsze dla `inkBlur < WEAK_BLUR`, (b) tylko jako dodatkowa próba po błędzie/niepewności.
- [ ] Przyjąć wariant tylko gdy ok/niepewneDobre rosną na blur/down/phone i `clean` bez zmian, zero nowych cicho złych; inaczej porzucić i zapisać wynik w specu.
- [ ] Test jednostkowy: `sharpen: 0` daje tensor identyczny jak dziś; `sharpen > 0` zwiększa kontrast krawędzi (wariancja laplasjanu tensora rośnie).
- [ ] Commit z tabelą przed/po w opisie.

### Task 2: Diagnostyka możliwości aparatu w `?debug=1`

**Files:** Modify `js/scanner.js` (po starcie kamery, gdy `DEBUG`); Test `test/e2e/` (atrapa `getCapabilities`).

- [ ] Gdy `DEBUG`: w panelu debug linia „Aparat: focusMode=…, pointsOfInterest=tak/nie, focusDistance=min–max, zoom=…, WxH, takePhoto=tak/nie”.
- [ ] e2e: z atrapą ścieżki zwracającą `{ focusMode: ['continuous','single-shot'] }` panel pokazuje `focusMode=continuous,single-shot`; bez `?debug=1` panelu brak.
- [ ] Commit.

### Task 3: „Zrób” przez `ImageCapture.takePhoto` (Android)

**Files:** Modify `js/scanner.js` (`shoot`); Test e2e z atrapą `ImageCapture`.

- [ ] Gdy `window.ImageCapture` i ścieżka żywa: `takePhoto()` → `createImageBitmap` → ten sam canvas i ten sam środek (krzyżyk przeliczony proporcjonalnie); limit czasu 2.5 s; błąd/limit → dzisiejsza klatka z wideo.
- [ ] Wynik po zamknięciu skanera lub zmianie `st.camId` — ignorowany.
- [ ] e2e: atrapa `takePhoto` odrzuca → odczyt działa jak dziś; atrapa zwraca obraz 2× większy → wycinek z tego obrazu.
- [ ] Commit.

### Task 4: Ponowne ostrzenie przy długim rozmyciu (Android)

**Files:** Modify `js/scanner.js` (`autoTick`, ścieżka rozmycia).

- [ ] Gdy rozmycie pod krzyżykiem trwa ≥ 1.5 s i `caps.focusMode` zawiera `single-shot` lub `continuous`: `applyConstraints({ advanced: [{ focusMode: 'single-shot'|'continuous', pointsOfInterest: [{x:0.5,y:0.5}] }] })` (pointsOfInterest tylko gdy w caps); najwyżej raz na 3 s; błędy połykane.
- [ ] e2e: atrapa liczy wywołania `applyConstraints` — przy rozmyciu wywołana, bez `focusMode` w caps nie.
- [ ] Commit, potem wydanie (wersja, sync, `npm test`, e2e skanera).
