# Kroki z „Pokaż, jak”: każdy krok klikalny jak w Photomath — plan wdrożenia

> **STATUS: WDROŻONE (v1.06.48)**

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Sprawić, by każdy z 273 kroków z „Pokaż, jak” (w granicach) miał klikalne wyrażenie w kolorze zmiany (bez dubla z `⟪…⟫` na tym samym poziomie), zgodnie ze wzorcem Photomath.

**Architecture:** `js/step-focus.js` oznacza kroki `focus` bez kolorowego kawałka i bez `⟦…⟧` flagą `focus.whole = true` (czysta metadana, bez ruszania `math`), a dla 12 kroków `focus` z jednoczesnym `⟪…⟫`/`↳` przenosi linie `↳` do podkroku `sub` w „Pokaż, jak”. W `app.js` i `styles.css` kliknięcie dowolnego miejsca `.steps-ink` w kroku `.has-how` (poza `[data-formula]` i `[data-detail]`) otwiera/zwija „Pokaż, jak”, a kroki `has-how-whole` rysują wyrażenie po `\lim` na fioletowo (`--pair-a`) z czarnym `\lim`.

**Tech Stack:** Czysty JS (ES5 w `app.js`, `// @ts-check` w `js/step-focus.js`), CSS, testy Node (`test/step-focus.js`), SymPy (`npm run check:steps`), Playwright (`test/e2e/steps-drawing.spec.js`).

**Spec:** [2026-12-01-kroki-klikalne-calosc-design.md](../specs/2026-12-01-kroki-klikalne-calosc-design.md)

## Global Constraints
- Bez dotykania `main` i innych kopii roboczych — praca w `.worktrees/kroki-kontekst`.
- `head.focus.whole` to czysta metadana — nie zmieniać `head.math` (SymPy, LaTeX, czytniki bez zmian).
- Brak zakreślenia tłem na klikalnym wyrażeniu; `:hover` w `@media (hover: hover) and (pointer: fine)`; bez emoji.
- Podbicie `APP_VERSION` w `version.js` (+1 → `v1.06.48`) + `npm run sync-version`, pełna weryfikacja (`lint`, `npm test`, SymPy, Playwright) dopiero po wszystkich zmianach.

## Review Focus
- Kliknięcie niebieskiego wzoru `[data-formula]` w kroku z liczbą `e` (`Kolorowa potęga dąży do e`, który jest `.has-how`) otwiera dymek wzoru, a nie „Pokaż, jak”; kliknięcie poza `[data-formula]` otwiera „Pokaż, jak”.
- Kliknięcie podkroku `.steps-item.is-sub` (wewnątrz rozwiniętego „Pokaż, jak”) NIE zwija karty nadrzędnej `.has-how`.
- Przeniesienie linii `↳` z 12 kroków `Wyłączamy … przed nawias` zachowuje 100% pokrycia dymków (`test/step-coverage.js`), spójność `test/step-details.js`, pełne `why` (`test/step-why.js`) i 0 fałszywych równości w SymPy.
- Puste warstwy `.ML__vlist` z MathLive nie blokują kliknięcia w ułamek w krokach `has-how-whole` (zarówno licznik, jak i mianownik).
- W kroku `has-how-whole` samo `\lim_{...}` (`.ML__op-limits`) zostaje czarne, reszta wyrażenia ma fiolet `--pair-a` zgodny z przyciskiem „Pokaż, jak” i osią.

---

### Task 1: Metadana `focus.whole` i przeniesienie dubli `⟪…⟫` do podkroku

**Files:**
- Modify: `js/step-focus.js:9-150`
- Modify: `js/step-why.js:140-165`
- Test: `test/step-focus.js`

**Interfaces:**
- Produces: `Step.focus = { n: number, where?: string, whole?: boolean }`; każdy krok `focus` w granicach ma co najmniej jedno z: `[⦃⦅]` w `math`, `focus.whole === true`, albo `⟦` w `math`; żaden krok `focus` nie ma `⟪` w `math`.

- [ ] **Step 1: Dopisać testy bramkowe w `test/step-focus.js`**
  - W teście `zrzut`: asercja `L[10].focus && L[10].focus.whole === true` dla `Wyłączamy √n przed nawias`.
  - Nowa asercja bramkowa na wszystkich 172 granicach: `unmarkedFocus` (krok z `focus` bez `⦃`/`⦅`/`⟦` i bez `focus.whole`) === `[]`, oraz `focusWithDetail` (krok z `focus` zawierający `⟪`) === `[]`.
- [ ] **Step 2: Uruchomić `node test/step-focus.js` — potwierdzić FAIL**
  - Oczekiwane: FAIL (~225 w `unmarkedFocus`, 12 w `focusWithDetail`).
- [ ] **Step 3: Rozszerzyć `groupSteps(L)` w `js/step-focus.js` i dopisać `why` w `js/step-why.js`**
  - W `js/step-focus.js`:
    - Zaktualizować JSDoc `Step`: `focus?: {n: number, where?: string, whole?: boolean}`.
    - Jeśli `head.math` zawiera `⟪` oraz linie `^↳\d+ `: rozdzielić `head.math` na główną część (bez `⟪`/`⟫`) i linie `↳` (po zdjęciu prefiksu `^↳\d+ `), wstawić przed `head` podkrok `{ label: 'Wyłączamy potęgę z każdego wyrazu', math: detailLines.join('\n'), sub: true, formula: head.formula }` (uwzględniając przesunięcie indeksu `j++`), zwiększyć `head.focus.n++`.
    - Jeśli `!/[⦃⦅⟦]/.test(head.math)`: ustawić `head.focus.whole = true`.
  - W `js/step-why.js`: dodać regułę dla `/^Wyłączamy potęgę z każdego wyrazu$/` → `'Każdy składnik rozpisujemy z tą samą potęgą, żeby potem wyciągnąć ją przed nawias.'`.
- [ ] **Step 4: Uruchomić szybkie testy bramek Node**
  - `node test/step-focus.js && node test/step-details.js && node test/step-coverage.js && node test/step-why.js`
  - Oczekiwane: wszystkie PASS (0 błędów, pokrycie dymków 100%).

---

### Task 2: Klik „na czuja” i styl `has-how-whole` w UI + testy e2e

**Files:**
- Modify: `app.js:6661-6675`, `app.js:6784-6810`
- Modify: `styles.css:6240-6285`
- Test: `test/e2e/steps-drawing.spec.js`

**Interfaces:**
- Consumes: `step.focus.whole` z Task 1.
- Produces: klasa `has-how-whole` i `data-how-pair="a"` na `<li class="steps-item">`; delegacja kliknięcia z `.steps-item.has-how > .steps-math .steps-ink` na `_toggleStepsHow(li)`.

- [ ] **Step 1: Zaktualizować renderowanie i klik w `app.js`**
  - W `renderStepsView` przy `step.focus && pendingSubs.length`:
    - `var pairKind = String(step.math).indexOf('⦅') >= 0 ? 'b' : (String(step.math).indexOf('⦃') >= 0 || step.focus.whole) ? 'a' : '';`
    - `if (step.focus.whole) li.classList.add('has-how-whole');`
  - W nasłuchu kliknięcia `stepsView`:
    - Zamiast wyłącznie `[data-pair]`, po sprawdzeniu `[data-detail]` i `[data-formula]` (ważne: `[data-formula]` PRZED ogólnym kliknięciem w `.steps-ink`, żeby w kroku z `e` niebieski wzór dalej otwierał dymek!), sprawdzić `var howInk = t.closest('.steps-item.has-how > .steps-math .steps-ink'); if (howInk) { _toggleStepsHow(howInk.closest('.steps-item')); return; }`.
- [ ] **Step 2: Zaktualizować style w `styles.css`**
  - `.steps-item.has-how > .steps-math .steps-ink` dostaje `cursor: pointer; touch-action: manipulation; -webkit-tap-highlight-color: transparent;` (i przy `:active` delikatne `opacity: 0.7` na `.steps-item.has-how-whole > .steps-math .steps-ink`, a w `@media (hover: hover) and (pointer: fine)` `:hover` `opacity: 0.82`).
  - `.steps-item.has-how-whole > .steps-math .steps-ink { color: var(--how-color); }` oraz `.steps-item.has-how-whole > .steps-math .steps-ink .ML__op-limits { color: var(--text); }` (czarne `\lim`).
- [ ] **Step 3: Dopisać testy e2e w `test/e2e/steps-drawing.spec.js`**
  - W teście `Pokaż, jak`: kliknięcie bezpośrednio w wyrażenie `Wyłączamy √n przed nawias` otwiera i zwija „Pokaż, jak”, kolor wyrażenia === kolor przycisku „Pokaż, jak”, a `.ML__op-limits` (`lim`) jest inne (czarne); kliknięcie w podkrok `.is-sub` nie zwija rodzica.
  - W teście `lim n→∞ (1 − 1/n)^n`: kliknięcie w niebieski `[data-formula="e"]` nadal otwiera dymek, a kliknięcie poza nim w tym samym kroku `Kolorowa potęga dąży do e` rozwija „Pokaż, jak”.
- [ ] **Step 4: Wizualne sprawdzenie na zrzucie 390×844 + test e2e desktop**
  - Zrzut kroku `Wyłączamy √n przed nawias` (zwinięty i rozwinięty) i ręczna ocena obrazu.
  - `npx playwright test test/e2e/steps-drawing.spec.js --project=desktop` → 14/14 PASS.

---

### Task 3: Wersja `v1.06.48`, pełna weryfikacja (Node, SymPy, Playwright) i commit

**Files:**
- Modify: `version.js`, `sw.js`, `index.html` (via `npm run sync-version`)

- [ ] **Step 1: Podbicie `APP_VERSION` do `v1.06.48` i `npm run sync-version`**
- [ ] **Step 2: Pełna weryfikacja sekwencyjnie (bez dotykania plików w trakcie)**
  - `npm run lint && npm test && npm run check:steps && npx playwright test test/e2e/steps-drawing.spec.js`
  - Oczekiwane: `lint` 0 błędów, `npm test` 46/46 PASS, SymPy 0 fałszywych równości, Playwright `steps-drawing.spec.js` 56/56 PASS.
- [ ] **Step 3: Commit na gałęzi `kroki-kontekst`** (z podaniem hasha, gotowe do wypchnięcia po decyzji Mateusza).
