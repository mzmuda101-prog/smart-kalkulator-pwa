# Ekranik „Kartka” — wydanie 1 (układ A1 + ⌫ po kawałku) Implementation Plan

> **STATUS: WDROŻONE (v1.07.00)**

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Jeden zapis od lewej (tekst albo rysunek wzoru w tym samym miejscu), wynik duży po prawej, szeroki pasek „Kroki/Rozpisz”, podpowiedź niepełnego zapisu pod zapisem (pierwsza znika), ⌫ kasujący po kawałku.

**Architecture:** `#calcExpr` zostaje źródłem prawdy. `#calcFormula` przenosimy z `.calc-result-row` do `.calc-expr-wrap` i kładziemy na polu; gdy jest rysunek i kursor stoi na końcu albo w `□`, pole jest przezroczyste (tekst i kursor), a rysunek widoczny. Stuknięcie przechodzi do pola (rysunek `pointer-events: none`) — kursor w środku wzoru pokazuje tekst (spec, decyzja 2). ⌫: nowe reguły w `formula-keys.smartBackspace`, jedna ścieżka dla klawiszy ekranowych i klawiatury systemowej (`beforeinput`).

**Tech Stack:** czysty JS (bez budowania), CSS, MathLive SSR (już jest), Node-testy w `test/`, Playwright w `test/e2e/`.

**Spec:** `docs/superpowers/specs/2026-12-02-ekranik-kartka-design.md`

## Global Constraints

- Bez budowania; nowe pliki `// @ts-check`; bez emoji; każde `:hover` w `@media (hover: hover)`.
- Wysokość ekranika i siatki klawiszy bez zmian względem v1.06.66 (stała, zależna tylko od rozmiaru ekranu; FX_ROOM 56/40/0).
- Tryb „Zdanie” (`body.calc-sentence`) bez zmian — nowe reguły CSS zawężone do `body:not(.calc-sentence)`.
- Wynik: do prawej, NumberFlow bez zmian; `≈` przy wyniku; „Kopiuj” bez zmian; `#calcExplain` bez zmian.
- Kolejność chowania przy braku miejsca: podpowiedź niepełnego zapisu → chipy (`calcLiveHint`) → skala rysunku do 0,5× → przewijanie rysunku w poziomie (kursor/koniec widoczny) → dopasowanie czcionki wyniku. Zapis, wynik, pasek nie znikają.
- Wydanie: `APP_VERSION` +1 (sprawdzić `git log -3` i `origin/main` — równolegle wydaje sesja skanera), `npm run sync-version`, `npm test` zielone, commit `feat(kalkulator): … (vX.YY.ZZ)`.

## Review Focus

1. Klawiatura systemowa na iPhonie przy wzorze (pole przezroczyste): pisanie, wklejanie, ⌫ i autouzupełnianie działają; klawiatura nie chowa się po stuknięciu w rysunek → test e2e „stuknięcie w rysunek zostawia fokus w polu” (Task 3).
2. Przełączanie tekst ↔ rysunek w trakcie pisania (`2+` → `sqrt(` → `sqrt(2)`): wysokość ekranika i pozycja wyniku stałe → test e2e geometrii (Task 3).
3. Bardzo szeroki wzór (długa całka / suma ułamków) na 393 px: nic nie wychodzi poza ekranik, koniec zapisu widoczny → test e2e `scrollWidth`/prawa krawędź (Task 3).
4. ⌫ z klawiatury systemowej na `□` (Android Gboard bez `keydown` 8) → `beforeinput deleteContentBackward` → test e2e z `page.keyboard.press('Backspace')` w polu (Task 2).
5. Pusty ekran i placeholder od lewej, przykłady nadal w dwóch rzędach bez ucinania → istniejący test „pusty ekran z miejscem na wzór” zostaje zielony (Task 3).

---

### Task 1: ⌫ po kawałku w `smartBackspace`

**Files:**
- Modify: `js/formula-keys.js:293-360` (`EMPTY_TPL_RES` użycie, `smartBackspace`)
- Test: `test/formula-keys.js` (sekcja „7. smartBackspace”, ~l. 194)

**Interfaces:**
- Produces: `smartBackspace(value: string, selStart: number, selEnd: number) → { value, selStart, selEnd }` — ta sama sygnatura, nowe reguły:
  1. **□ z treścią zaraz za nim** (znak po `□` nie jest `)`, `;`, spacją ani końcem): usuń tylko `□`, kursor w jego miejscu.
  2. **Pusty szablon** (dopasowanie `EMPTY_TPL_RES` obejmujące □, a znak za dopasowaniem nie jest treścią — j.w.): usuń cały szablon (+ dotychczasowe `_needsRestoredSlot`).
  3. **□ w szablonie, którego inne pole jest niepuste**: nic nie kasuj; kursor przeskakuje w lewo — idąc od `□` w lewo pomija znaki szkieletu `( ) / ^ ; _` i spacje; trafi na `□` → zaznacz je; trafi na treść → kursor tuż za nią.
  4. Pozostałe przypadki — jak dziś.

- [ ] **Step 1: Dopisz testy (przed zmianą kodu)**

```js
const c1 = K.smartBackspace('lim n→∞ □(n+2)/(2n+1)', 8, 9);
ok('⌫ na □ przed treścią usuwa samo □ (nagranie IMG_1324)', c1.value === 'lim n→∞ (n+2)/(2n+1)' && c1.selStart === 8 && c1.selEnd === 8, c1);
const c2 = K.smartBackspace('(5n+7)/(□)', 8, 9);
ok('⌫ w pustym mianowniku przy pełnym liczniku: kursor za licznikiem, nic nie znika', c2.value === '(5n+7)/(□)' && c2.selStart === 5 && c2.selEnd === 5, c2);
const c3 = K.smartBackspace('(□)/(□)', 5, 6);
ok('⌫ w mianowniku przy pustym liczniku: zaznacza □ licznika', c3.value === '(□)/(□)' && c3.selStart === 1 && c3.selEnd === 2, c3);
const c4 = K.smartBackspace('lim n→∞ □', 8, 9);
ok('⌫ na całkiem pustym lim usuwa cały szablon', c4.value === '' && c4.selStart === 0, c4);
const c5 = K.smartBackspace('2+lim n→∞ □', 11, 11);
ok('⌫ za pustym lim (kursor po □) usuwa szablon, zostawia 2+', c5.value === '2+' && c5.selStart === 2, c5);
```
Istniejące b1–b4 zostają bez zmian.

- [ ] **Step 2:** `node test/formula-keys.js` → FAIL na c1, c2, c3 (c4, c5 mogą już przechodzić).
- [ ] **Step 3:** Zaimplementuj reguły 1–3 w `smartBackspace` (kolejność sprawdzania: 1, 2, 3, potem dotychczasowe „samotne □”).
- [ ] **Step 4:** `node test/formula-keys.js` → wszystkie PASS; `node test/smoke-node.js` → 0.
- [ ] **Step 5:** Commit `feat(kalkulator): ⌫ we wzorze kasuje po kawałku`.

---

### Task 2: Jedna ścieżka ⌫ (klawisze ekranowe + klawiatura systemowa)

**Files:**
- Modify: `app.js` — `handleCalcAction` gałąź `'⌫'` (~l. 4800, szukaj `if (action === '⌫')`); obsługa pola `#calcExpr` (dodać nasłuch `beforeinput`).
- Test: `test/e2e/formula-keys.spec.js`

**Interfaces:**
- Consumes: `window.MATM0_FKEYS.smartBackspace` (Task 1).
- Produces: zachowanie — każde ⌫ (klawisz „Liczby”, pasek „Wzory”, Backspace fizyczny, ⌫ klawiatury systemowej) idzie przez `smartBackspace`, gdy w pobliżu kursora jest `□`; inaczej natywnie/jak dziś.

- [ ] **Step 1: Test e2e**

```js
test('⌫ z klawiatury w polu na □ przed treścią usuwa samo □', async ({ page }) => {
  // otwórz, wpisz 'lim n→∞ □(n+2)', ustaw zaznaczenie na □ (8..9), focus pola
  await page.keyboard.press('Backspace');
  await expect(page.locator('#calcExpr')).toHaveValue('lim n→∞ (n+2)');
});
test('klawisz ⌫ „Liczby” w pustym mianowniku nie kasuje licznika', async ({ page }) => {
  // pole '(5n+7)/(□)', zaznaczenie 8..9, klik [data-action="⌫"]
  await expect(page.locator('#calcExpr')).toHaveValue('(5n+7)/(□)');
});
```
- [ ] **Step 2:** `npx playwright test test/e2e/formula-keys.spec.js` → nowe testy FAIL.
- [ ] **Step 3:** W gałęzi `'⌫'` użyj `FK.smartBackspace` (gdy `FK` jest), zachowując `_calcEditRange`-owe cofanie (undo) tam, gdzie dziś działa. Na `#calcExpr` dodaj `beforeinput`: przy `inputType === 'deleteContentBackward'` i `□` w zaznaczeniu lub tuż przed kursorem → `preventDefault()`, zastosuj `smartBackspace`, `liveEval()`.
- [ ] **Step 4:** testy z kroku 1 PASS + cały `formula-keys.spec.js` zielony.
- [ ] **Step 5:** Commit `feat(kalkulator): jedna ścieżka ⌫ dla klawiszy i klawiatury systemowej`.

---

### Task 3: Układ A1 — zapis od lewej, rysunek w miejscu pola

**Files:**
- Modify: `index.html:180-196` (przenieść `#calcFormula` do `.calc-expr-wrap`, za `textarea`)
- Modify: `app.js` — `_applyFormulaRoom` (bez `row.style.minHeight` na wierszu wyniku), `_fitCalcFormula` (szerokość = pełna szerokość `.calc-expr-wrap`; skala min 0,5; poniżej → przewijanie w poziomie do kursora/końca), `updateCalcFormula` (klasa trybu na `.calc-display`), nasłuch `selectionchange`/`input` pola → przełączanie trybu.
- Modify: `styles.css` — `.calc-expression` (do lewej, `font-family: var(--font)`), `.calc-ph`/`.calc-start` do lewej, `.calc-formula*` (nowe położenie), `.calc-display.is-drawn` (pole przezroczyste).
- Test: `test/e2e/formula-drawing.spec.js`

**Interfaces:**
- Produces:
  - klasa `.calc-display.is-drawn` — rysunek widoczny, pole `color: transparent; caret-color: transparent` (fokus i zaznaczenie zostają, `pointer-events` pola bez zmian, rysunek `pointer-events: none`).
  - `function _calcDrawnMode(): boolean` w `app.js` — `true` gdy `#calcFormula` ma rysunek i (`selectionStart === value.length` albo zaznaczenie/kursor przy `□` wg `FK.activeSlotIndex`) albo pole nie ma fokusu.
  - kursor na końcu rysunku: klasa `.calc-formula.has-caret-end` → kreska CSS za `.calc-formula-ink` (miganie wyłączone przy `prefers-reduced-motion`).

- [ ] **Step 1: Testy e2e (zastąp test „płaski wzór” i „wysoki wzór” wersją A1)**

```js
test('A1: przy wzorze widać jeden zapis (pole przezroczyste, rysunek w jego miejscu)', async ({ page }) => {
  // wpisz 'lim n→∞ ((5n+7)/(5n-8))^n'
  // expect: .calc-display ma klasę is-drawn; getComputedStyle(#calcExpr).color ma alfa 0;
  // #calcFormula leży w .calc-expr-wrap; box rysunku zaczyna się ≤ 2 px od lewej krawędzi pola;
  // #calcResult ma tekst 'e³', prawa krawędź wyniku ≈ prawa krawędź wiersza (≤ 4 px).
});
test('A1: przełączanie tekst ↔ rysunek nie zmienia wysokości ekranika ani klawiszy', async ({ page }) => {
  // geoOf po '2+2', po 'sqrt(2)', po '2+2' → disp i grid identyczne.
});
test('A1: zwykły tekst od lewej, czcionką proporcjonalną', async ({ page }) => {
  // '125*8+40': textAlign pola 'left'/'start', fontFamily nie zawiera 'mono'; wynik '1 040' po prawej.
});
test('A1: kursor w środku wzoru → tekst, na końcu → rysunek', async ({ page }) => {
  // wpisz wzór, setSelectionRange(3,3) → brak is-drawn; setSelectionRange(len,len) → is-drawn.
});
test('A1: stuknięcie w rysunek zostawia fokus w polu', async ({ page }) => {
  // tap w środek #calcFormula → document.activeElement.id === 'calcExpr'
});
test('A1: szeroki wzór nie wychodzi poza ekranik', async ({ page }) => {
  // '(1/2+1/3+1/4+1/5+1/6+1/7)/(1/8+1/9)' na 393×852: scrollWidth dokumentu ≤ innerWidth;
  // prawa krawędź końca rysunku widoczna w .calc-expr-wrap (przewinięte do końca).
});
```
Zachowaj „wzór rysowany, proste działanie i pieniądze bez rysunku” oraz „pusty ekran z miejscem na wzór”. Uruchamiaj też w widoku 414×852 (jak w v1.06.66: tymczasowa kopia z `viewport`) — projekt `mobile` ma 664 px wysokości i nie dostaje FX_ROOM.

- [ ] **Step 2:** `npx playwright test test/e2e/formula-drawing.spec.js` → nowe FAIL.
- [ ] **Step 3:** HTML + CSS + JS wg Interfaces. Wysokość obszaru zapisu = obecna przestrzeń nad wierszem wyniku (FX_ROOM idzie teraz do obszaru zapisu, nie do wiersza wyniku). Przejście tekst ↔ rysunek: `opacity` 120 ms, bez zmiany układu.
- [ ] **Step 4:** cały `formula-drawing.spec.js`, `result-fit.spec.js`, `layout-guard.spec.js`, `number-roll.spec.js`, `calc-ui.spec.js` zielone (także 414×852).
- [ ] **Step 5:** Zrzuty 393×852 dla 10 przypadków z rozpoznania (pusty, proste, długie, pieniądze, jednostki, granica, ułamek, pensja, równanie, data) — obejrzeć, porównać z makietą `ekranik-a1-v2.html`.
- [ ] **Step 6:** Commit `feat(kalkulator): ekranik A1 — jeden zapis od lewej`.

---

### Task 4: Pasek „Kroki/Rozpisz” i podpowiedź pod zapisem

**Files:**
- Modify: `styles.css:905-980` (`.calc-explain-tip` na < 600 px: pasek `left/right: 10px`, `bottom: 8px`, `height: 28px`, `border-radius: 9px`, `font-size: 0.875rem`), `--calc-tip-pad-bottom` dopasowany tak, by wysokość ekranika się nie zmieniła.
- Modify: `app.js` — `_placeInlineHint` (~l. 2596): podpowiedź `incomplete` zawsze pod zapisem, od lewej, nigdy nad nim; brak miejsca → `is-noroom` (ukryta) jako pierwsza.
- Test: `test/e2e/formula-drawing.spec.js`, `test/e2e/equals-like-calc.spec.js` (jeśli sprawdza pigułkę)

**Interfaces:**
- Consumes: `.calc-display.is-drawn` (Task 3).

- [ ] **Step 1: Testy e2e**

```js
test('pasek Kroki: pełna szerokość ekranika na telefonie, w środku ekranika', async ({ page }) => {
  // 'lim n→∞ ((5n+7)/(5n-8))^n' → #calcExplainTip: width ≥ disp.width − 24; bottom ≤ disp.bottom; nie nachodzi na #calcResult.
});
test('podpowiedź „Uzupełnij” nie zasłania zapisu', async ({ page }) => {
  // pole 'lim n→∞ □(n+2)/(2n+1)' → .calc-incomplete-hint (jeśli widoczna) ma top ≥ dół rysunku/pola; brak przecięcia boxów.
});
test('brak miejsca: podpowiedź znika pierwsza, zapis i wynik zostają', async ({ page }) => {
  // widok 375×667 (SE), wysoki wzór z □ → podpowiedź hidden/is-noroom; #calcFormula lub pole widoczne; #calcResult widoczny.
});
```
- [ ] **Step 2:** testy FAIL.
- [ ] **Step 3:** CSS paska + zmiana `_placeInlineHint`.
- [ ] **Step 4:** testy PASS + `equals-like-calc.spec.js`, `steps-drawing.spec.js`, `calc-ui.spec.js` zielone.
- [ ] **Step 5:** Commit `feat(kalkulator): szeroki pasek Kroki i podpowiedź pod zapisem`.

---

### Task 5: Wydanie

- [ ] **Step 1:** `git fetch && git log -3 origin/main` → wybierz wolny numer, podbij `version.js`, `npm run sync-version`.
- [ ] **Step 2:** `npm test` → `WSZYSTKIE ZESTAWY: … PASS`; `npx playwright test` dla plików z Task 2–4 + `help-sections.spec.js`.
- [ ] **Step 3:** Zaktualizuj `docs/superpowers/archive/HANDOFF-nastepna-rozmowa.md` (wydanie 1 gotowe; wydanie 2 = kursor w dowolnym miejscu rysunku + stuknięcia, osobny plan).
- [ ] **Step 4:** Commit (squash zadań nie jest wymagany) z tytułem `feat(kalkulator): ekranik Kartka — jeden zapis i ⌫ po kawałku (vX.YY.ZZ)` + punkty; `git push`.
