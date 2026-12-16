# Kroki E1 — nowy ekran kroków (makieta 3 przez adapter) Implementation Plan

> **STATUS: WDROŻONE (v1.07.75)**

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Kroki wszystkich zadań pokazywane nowym widokiem według makiety 3 (karty sposobów, lista/odtwarzacz, „Pokaż, jak”, karta reguły, pojęcia, Dopytaj z „na liczbach”, sprawdzenie, przybliżenie e/π), stary renderer usunięty.

**Architecture:** `app.js` zamienia `explain` na Rozwiązanie (`legacyToSolution`), odrzuca sposoby z błędem walidatora i woła `MATM0_STEPS_VIEW`. Dane liczone leniwie przy otwarciu (`js/solution-enrich.js`, bez DOM, testowane w Node). Widok `js/steps-view.js` przejmuje cały kod `_steps*` z `app.js` (rysowanie, szczegóły ⟪⟫, „Pokaż, jak”, dymek reguły, Horner, dopasowanie szerokości) i dokłada elementy makiety 3. Klasy CSS starego widoku zostają tam, gdzie znaczą to samo (`steps-item`, `steps-ink`, `steps-chunk`, `steps-pop*`, `steps-how`, `steps-details*`, `steps-horner*`, `steps-why`, `steps-fork`), żeby e2e zmieniały się tylko tam, gdzie zmienia się zachowanie.

**Tech Stack:** czysty JS (IIFE, `// @ts-check`), MathLive przez istniejące `_loadFormulaLib`, Playwright.

**Spec:** `docs/superpowers/specs/2026-12-05-przebudowa-krokow-design.md` (6.1, 6.5–6.8, 7 E1, 9); wygląd: `docs/superpowers/research/makieta-krokow-3.html`; E0: `docs/superpowers/plans/2026-12-05-kroki-e0-fundament.md`.

## Global Constraints
- Wyniki kalkulatora bez zmian (`test/baseline.js`, `test/results-unchanged.js`); silniki liczące bez zmian poza eksportem `evalNum` w `_core`.
- Jeden renderer kroków (stary znika w tym samym wydaniu). Bez emoji. `:hover` tylko w `@media (hover: hover)`. Cele dotyku ≥ 44 px, łącza w kroku min. 36 px wysokości. `prefers-reduced-motion` wyłącza ruch. Ruch tylko `opacity`/`transform`, ease-out `cubic-bezier(0.23, 1, 0.32, 1)`, ≤ 300 ms (przejście ~350 ms z makiety). Klawiatura nie odpala animacji.
- Zaznaczenia lekkie (tło ~7%), wszystko klikalne pogrubione. Kolor nigdy jedyną informacją.
- Wzbogacanie (na liczbach, sprawdzenie) liczone dopiero przy otwarciu kroków — pisanie w kalkulatorze bez zmian prędkości.
- Nowe ustawienie `stepsMode: 'list' | 'player'` (domyślnie `list`, nowe pole — bez migracji). `stepDetails` i „Wszystkie szczegóły” zostają.
- Nowe pliki w `index.html` (przed `app.js`) i w liście cache `sw.js`. Wydanie v1.07.75 (większy etap → …5).

## Decyzje E1 (doprecyzowanie spec)
1. **Kolejność sposobów** `orderSposoby(sposoby)` w `solution-model.js`: polecany → najkrótszy (najmniej kroków na liście przy wariancie 0; spośród nie-`dodatkowy`) → reszta w kolejności silnika. Pierwszy = domyślny. Adapter przenosi stare `extra` jako `dodatkowy: true` (zachowuje zasadę „wyznaczniki nigdy domyślne”).
2. **„Pokaż przejście” w adapterze:** `przed` dopina wzbogacanie tylko tam, gdzie para przed/po przeszła „na liczbach” (te same liczby w dwóch punktach): pierwszy kawałek linii albo stan po poprzednim kroku. Przejście: przed → cała linia. Warianty rozwidlenia od najkrótszego (jak dotąd).
3. **„Pokaż na liczbach”** tylko w zadaniach z tytułem `Granica` i `Rozkład na czynniki` (linie to tożsamości; w równaniach strony nie są równe). Kawałki pierwszej linii (bez znaczników, bez `lim(…)`, bez dopisku `[…]` na końcu), pierwszy i ostatni kawałek ze zmienną; zgodność w dwóch punktach (n = 10 i 7; x: a + 0,5 i a + 1,3 dla x → a, 10 i 7 dla x → ±∞, 1,7 i 2,6 gdy brak granicy). Pokazujemy pierwszy punkt. Niezgodne/nieliczalne → brak pytania.
4. **Dopytaj** w kolejności: `krok.dopytaj` → reguła `prościej` („Powiedz prościej”) → reguła `pytania` (szablon `{x}` z `wiązania`; brak wiązania → pytanie pominięte) → „Pokaż na liczbach”.
5. **Sprawdzenie:** granica ciągu (n → ∞): tabela n = 10, 100, 1000, 10 000 + wykres n = 1…60 z linią wyniku (dotyk = wartość); granica funkcji: tabela x po obu stronach (a ± 0,1 / 0,01 / 0,001) albo x = 10…10 000 (−… dla −∞). Karta tylko, gdy wynik skończony i ostatnia wartość bliżej wyniku niż pierwsza (albo przy ±∞ moduł rośnie z dobrym znakiem). Równania: silnik ma już krok „Sprawdzenie” — bez karty (bez dubla).
6. **Przybliżenie e/π:** `Rozwiązanie.przybliżenie = res.value`; gdy skończone, a wynik zawiera e lub π i ostatnia linia nie ma „≈”: stuknięcie/przytrzymanie wzoru ostatniego kroku pokazuje „≈ 148,413” pod wzorem.
7. **Pojęcia:** `[[id|tekst]]` w `co`/`dlaczego`/`błąd` → pogrubiony przycisk, klik rozwija przypomnienie pod akapitem. Kilka zdań w `js/step-why.js` dostaje `[[…]]` (granica, ułamki, potęgi, liczba e, pierwiastki, delta), żeby pojęcia działały od E1.
8. **Karta reguły** = dotychczasowy dymek (nazwa, wzór, „W tym zadaniu”, opis, poziom, „W podręczniku”) + opcjonalne „Kiedy wolno” i „Skąd się bierze”, gdy reguła ma te pola. Krok z regułą bez niebieskiego fragmentu: pogrubione łącze „Reguła” w rzędzie łączy (zastępuje przycisk z książką).
9. **Rozwidlenie:** rządek „Dalej można na dwa sposoby” jak w makiecie (warianty z liczbą kroków), wybór podmienia kroki poniżej, rządek zostaje pod palcem.
10. **Plan i etap:** karta planu i nazwa etapu w kroku tylko przy planie ≥ 2 etapy (adapter ma 1 → ukryte). Ściąga i zapis — karty tylko, gdy niepuste.
11. **Sposób z błędem walidatora** pominięty; gdy żaden — komunikat „Nie udało się pokazać kroków.” zamiast listy.

## Review Focus
1. Wąski ekran 360 px: karty sposobów, długie wzory, tabela sprawdzenia, wykres — nic nie wychodzi poza szufladę.
2. „W podręczniku” → „Wróć do kroków”: wraca ten sam sposób, wariant, rozwinięcia i odtwarzacz (węzły przenoszone, zdarzenia delegowane na `#stepsView`).
3. Esc: najpierw zamyka kartę reguły/pojęcie, dopiero potem szufladę.
4. Zadanie bez sposobów (`explain` bez `methods`) i z jednym krokiem — bez kart sposobów, bez odtwarzacza z jedną kropką psującą układ.
5. Offline bez MathLive: kroki zostają tekstem, Dopytaj i sprawdzenie działają (tekst).

---

### Task 1: Dane — kolejność, adapter, wzbogacanie (Node)

**Files:** Modify `js/solution-model.js`, `js/solution-legacy.js`, `js/math-steps.js` (tylko `_core.evalNum`); Create `js/solution-enrich.js`, `test/solution-enrich.js`; Modify `test/solution-model.js`, `test/solution-legacy.js`, `scripts/run-tests.mjs`.

**Interfaces — Produces:**
- `orderSposoby(sposoby) → Sposob[]` (nowa tablica), `visibleCount(sposob) → number`.
- `legacyToSolution(explain, { zadanie, wynik?, przybliżenie? })` — dodatkowo `dodatkowy`, `przed` (decyzja 2), `przybliżenie`.
- `MATM0_ENRICH` / `module.exports`: `numbersFor(krok, ctx) → { v, at, przed: string, po: string, a: number, b: number } | null`, `contextOf(solution) → { v, at: number[], tytuł } `, `checkFor(solution) → { kind: 'seq'|'fn', rows: {x: string, y: number}[][] /* kolumny */, wynik: number, wykres?: {n: number, y: number}[] } | null`, `fillTemplate(t, wiązania) → string|null`, `askFor(krok, rule, ctx) → {pytanie: string, odp: string | {liczby}}[]`.

- [ ] Testy: `orderSposoby` (polecany pierwszy; bez polecanego najkrótszy; `dodatkowy` nie najkrótszy; remis → kolejność silnika); adapter: `lim n→∞ (1-1/n)^n` → pierwszy po `orderSposoby` = „Dorabianie jedynki”; `rozwiąż x + y = 5, x - y = 1` → pierwszy nie „Wyznaczniki”; `przed` tylko gdy parsuje; `numbersFor`: krok „Skracamy” w `lim x→2 (x^2-4)/(x^2-5x+6)` daje liczby równe, krok równania `2x = 7 − 3` → null; `checkFor('lim n→∞ (1+5/n)^n')` → kind seq, 4 wiersze, wykres 60 punktów, wynik ≈ 148,41; `checkFor` dla `rozwiąż …` → null; `fillTemplate('Tu {f}', {f: {zapis: 'n'}})` → `'Tu $n$'`… bez wiązania → null. Raport braków „na liczbach” w krokach granic z progiem `MAX_BEZ_LICZB` (może tylko maleć).
- [ ] FAIL → implementacja → PASS; wpiąć `test/solution-enrich.js` do runnera.

### Task 2: Widok `js/steps-view.js` + wpięcie w `app.js`

**Files:** Create `js/steps-view.js`; Modify `app.js` (usunąć `renderStepsView`, `_stepsFork`, `_stepsKeepAnchor`, `_stepsVisible/_stepsLonger/_stepsShortest`, `_stepsHorner`, `_closeStepsPop`, `_stepsPopEscape`, `_stepsHere`, `_openStepsPop`, klik `stepsView`, `_toggleStepDetail`, `_fitStepChunks`, `_setStepsHow`, `_toggleStepsHow`, `_stepDetailsAll`, `_syncWideFade/_bindWideFade`; `_stepsRich` deleguje do widoku), `index.html`, `sw.js`, `js/step-why.js` (pojęcia).

**Interfaces — Consumes:** Task 1, `MATM0_TEX.stepToLatex`, `MATM0_FORMULAS`, `MATM0_CONCEPTS`. **Produces:** `MATM0_STEPS_VIEW.create(root, hooks) → { show(solution), escape() → boolean }`; `hooks = { loadMath(): Promise<ml|null>, formulas(): object, onHandbook(id), settings(): object, save(): void, scroller(): Element|null }`. `MATM0_STEPS_VIEW.rich(el, ml, text, concepts?)`.
`app.js`: `openStepsView(explain)` → `legacyToSolution(explain, explain.__task)`, filtr walidatora, `view.show(sol)`, `_showStepsDrawer`. `explain.__task = { zadanie, wynik, przybliżenie }` dopinane tam, gdzie powstaje `res` (podgląd na żywo i „=”).

- [ ] Struktura DOM (klasy): `.steps-ways` (karty `.steps-way[aria-pressed]` z `b` nazwa, `i` tag · n kroków), `.steps-card` (opis, „Sposób k z N”, przełącznik `.steps-mode` Lista/Odtwarzacz), `.steps-plan`, `ol.steps-list > li.steps-item` (`.steps-head` numer + etap, `h3.steps-co`, `.steps-math` z `.steps-anim` gdy `przed`, `.steps-links` z `button.steps-link` „Pokaż przejście” / `.steps-how` „Pokaż, jak (n)” / „Reguła”, `.steps-subbox`, `p.steps-why` z `button.steps-cpt`, `.steps-mist`, `.steps-ask` z `button.steps-q` i `.steps-thread`), `li.steps-fork`, `.steps-player` (`.steps-dots`, `.steps-pnav`), `.steps-check` (tabela, `.steps-fig`), `.steps-recipe`.
- [ ] CSS w `styles.css`: nowe klasy według makiety 3 na tokenach apki (`--primary`, `--pair-a` jako fiolet zmiany, `--surface`, `--border`); usunięte reguły klas, które znikają (`.steps-methods`, `.steps-rule-btn`, `.steps-label`, `.steps-fork-seg`…).
- [ ] `npm run check`, `npm run lint`, `node test/smoke-node.js`.

### Task 3: e2e i wydanie

**Files:** Modify `test/e2e/steps-drawing.spec.js`, `test/e2e/handbook.spec.js`, `test/e2e/handbook-webkit.spec.js` (selektory zmienionych klas); Create `test/e2e/steps-view.spec.js` (ścieżka makiety 3: „=” → „Kroki” → karta sposobu → rozwidlenie → przejście → „Pokaż, jak” → karta reguły → pojęcie → Dopytaj „Pokaż na liczbach” → odtwarzacz (Dalej, strzałki) → sprawdzenie (tabela, dotyk wykresu) → Esc kolejno); 360 px bez poziomego przewijania.

- [ ] `npm run test:e2e` zielone (kroki, podręcznik, skaner, klawiatura wzorów, „=”).
- [ ] `npm test`, `npm run check`, `npm run lint`, `npm run check:steps` (bez zmian kroków — kontrolnie).
- [ ] `version.js` → `v1.07.75`, `npm run sync-version`, commit `feat(kalkulator): nowy ekran kroków — sposoby, odtwarzacz, Dopytaj, sprawdzenie (v1.07.75)`, push.
