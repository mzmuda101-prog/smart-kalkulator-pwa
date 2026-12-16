# Klawiatura matematyczna (Etap 1) — plan wdrożenia

> **STATUS: WDROŻONE (v1.06.60)**

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Przeprojektować klawiaturę „Wzory” na spójną klawiaturę matematyczną inspirowaną Photomathem (stały pasek `abc / ← / → / AC / ⌫`, 4 zakładki-chipy, szablony z polami `□`, hybrydowy wskaźnik wariantów + poziomy dymek iOS, łagodna podpowiedź niepełnego zapisu) przy zachowaniu domyślnego prostego kalkulatora 4×5 bez skoku wysokości ekranu.

**Architecture:** Jeden czysty moduł logiki i definicji (`js/formula-keys.js`, `// @ts-check`, bez DOM) dostarcza 4 zakładki, reguły wskaźników w rogach oraz operacje na szablonach `□` (`insertTemplate`, `moveCursor`, `smartBackspace`, `incompleteHint`). `js/expr-to-latex.js` renderuje pola `□` jako puste ramki z wyróżnieniem aktywnego pola. `app.js` i `styles.css` zastępują dotychczasową 2-kartową klawiaturę jednym rendererem w `#calcGrid` (0 px skoku wysokości między `Liczby` a `Wzory`) i synchronizują kursor z `inputmode="none"` na czas pisania z padu.

**Tech Stack:** Vanilla JavaScript (ES6+, `// @ts-check`), HTML5, CSS3, MathLive SSR (`vendor/mathlive/mathlive-ssr.min.mjs`), testy Node (`test/`), Playwright (`test/e2e/`).

**Spec:** `docs/superpowers/specs/2026-12-02-klawiatura-matematyczna-design.md`

## Global Constraints
- Czysty JS + HTML + CSS, bez frameworków i budowania; edytowane/nowe pliki JS mają `// @ts-check` na górze.
- Zero emoji w UI, kodzie i commitach (ikony wyłącznie ze sprite'a SVG w `index.html`).
- Każde `:hover` wyłącznie w `@media (hover: hover) and (pointer: fine)`; animacje wyłącznie `transform` / `opacity` z pełnym `prefers-reduced-motion: reduce`.
- Cele dotykowe ≥ 44 px od szerokości 320 px; zero poziomego scrolla na `320px`, `375px`, `768px`, `1280px`.
- Zero skoku wysokości `#calcGrid` (`0 px`) przy przełączaniu `Liczby ↔ Wzory` oraz między 4 zakładkami-chipami.
- Domyślny kalkulator 4×5 (`STATE.settings.calcKeys === 'calc'`) zostaje bez zmiany zachowania dla codziennych użytkowników; tryb „Zdanie” (`body.calc-sentence`) dalej chowa przełącznik `.calc-keys-toggle`.
- Każdy klawisz i każdy jego wariant musi po wypełnieniu `□` dawać poprawny wynik w `api.evalCalcExpression` (`test/formula-keys.js` = 100 %).

## Review Focus
1. **Zaznaczone `□` + wpis z klawiatury fizycznej lub systemowej:** użytkownik klika `□/□`, potem wpisuje z klawiatury `5` — wpis musi podmienić zaznaczone `□` (dać `(5)/(□)`), a nie dokleić się obok jako `(5□)/(□)`. Test w Task 1 (`insertTemplate`) i Task 5 (E2E).
2. **Zagnieżdżone szablony `□` i kasowanie `⌫`:** wstawienie `√□` w liczniku `(□)/(□)` daje `(sqrt(□))/(□)`, a jedno `⌫` na pustym `sqrt(□)` usuwa cały pusty szablon (zostawia `(□)/(□)`), nie zostawiając osieroconego `sqrt(`. Test w Task 1 i Task 5.
3. **Kursor `←`/`→` na zwykłym tekście bez `□` oraz przy mieszaniu z `□`:** w `12 + 34` strzałka `←` cofa kursor o 1 znak, w `(2n+1)/(□)` strzałka `→` przeskakuje prosto na `□` i je zaznacza. Test w Task 1 i Task 5.
4. **Niepełny zapis vs „Nie rozumiem tego zapisu” i ustawienie `standardLiveHint: false`:** dla `(2)/(□)` nigdy nie może wyskoczyć „Nie rozumiem tego zapisu” ani wynik `0`; zawsze widać spokojną podpowiedź (np. „Uzupełnij mianownik”) i przygaszone `—`, nawet gdy użytkownik wyłączył podpowiedzi zdań. Test w Task 1 i Task 5.
5. **Klawisz `=` w obu trybach (`Liczby` 4×5 i wszystkie 4 zakładki `Wzory`):** krótkie kliknięcie liczy, przytrzymanie i puszczenie na `=` otwiera Kroki, przytrzymanie i przesunięcie na wariant `=` wstawia znak `=`. Test w Task 5.

---

### Task 1: Model 4 zakładek, hybrydowy `cornerHint` i logika szablonów `□` (`js/formula-keys.js`)

**Files:**
- Modify: `js/formula-keys.js`
- Test: `test/formula-keys.js`

**Interfaces:**
- Produces (`window.MATM0_FKEYS` / `module.exports`):
  - `SLOT`: `'\u25A1'` (`'□'`)
  - `TABS`: `Array<{ id: 'basic'|'fn'|'trig'|'calc', label: string, aria: string, cols: 6|5 }>`
  - `UTILITY_KEYS`: `Array<{ id: 'abc'|'left'|'right'|'ac'|'bksp', label: string, icon?: string, aria: string }>`
  - `PAGES`: `Record<'basic'|'fn'|'trig'|'calc', Key[]>` (`basic`: 24 klawisze 6×4; `fn`/`trig`/`calc`: po 20 klawiszy 5×4)
  - `EQ`: `Key` (wspólny klawisz `=` z gestem Kroki / wstaw `=`)
  - `varFor(text: string): string`
  - `view(key: Key, text: string): Key`
  - `cornerHint(key: Key): { tl?: string, tr?: string, dot?: boolean }`
  - `insertTemplate(value: string, selStart: number, selEnd: number, key: Key | AltKey): { value: string, selStart: number, selEnd: number }`
  - `moveCursor(value: string, selStart: number, selEnd: number, dir: -1 | 1): { selStart: number, selEnd: number }`
  - `smartBackspace(value: string, selStart: number, selEnd: number): { value: string, selStart: number, selEnd: number }`
  - `incompleteHint(value: string): string | null`
  - `activeSlotIndex(value: string, selStart: number, selEnd: number): number` (indeks 0-based aktywnego `□` lub `-1`)
  - `insertText(key, before)` (zachowane jako cienki alias dla kompatybilności wywołań w testach)

- [ ] **Step 1: Rozbuduj `test/formula-keys.js` o testy nowego kontraktu (czerwony start)**

Dopisz asercje dla:
1. `K.TABS` ma 4 zakładki (`basic`, `fn`, `trig`, `calc`); `PAGES.basic.length === 24`, pozostałe po `20`.
2. Każdy klawisz i każdy jego `alt` na wszystkich 4 zakładkach po wstawieniu przez `insertTemplate` i podstawieniu próbnych wartości za `□` daje dokładny wynik w `api.evalCalcExpression`.
3. Hybrydowy `cornerHint(key)`:
   - 1 krótki wariant (`<= 3` znaki, np. `(□)` → `|x|`, `×` → `n!`, `÷` → `mod`, `∞` → `−∞`, `=` → `=`) → `{ tr: '...' }` bez `dot`.
   - 2 bardzo krótkie warianty (`<= 2` znaki każdy, np. `lim x→0` z `0⁺`/`0⁻`) → `{ tl: '0⁺', tr: '0⁻' }` bez `dot`.
   - 3+ warianty lub dłuższe (np. `π`, `x`, `√□`, `□ⁿ`, `□/□`, `min`, `zaokr.`) → `{ dot: true }` bez `tl`/`tr`.
   - Klawisz bez wariantów (`7`, `□²`) → `{}`.
4. `insertTemplate`:
   - `□/□` na pustym polu → `(□)/(□)` z zaznaczeniem pierwszego `□` (`[1, 2]`).
   - `□/□` po `5` → `5/(□)` z zaznaczeniem `□`; po `(2n+1` → `(2n+1)/(□)` z zaznaczeniem `□`.
   - Wpisanie cyfry `7` gdy zaznaczone jest `□` w `(□)/(□)` daje `(7)/(□)` z kursorem po `7`.
   - Zagnieżdżenie `√□` w zaznaczonym liczniku `(□)/(□)` daje `(sqrt(□))/(□)` z zaznaczeniem wewnętrznego `□`.
   - `□/□` wariant `1/□` daje `1/(□)` z zaznaczeniem `□`; wariant `:` daje ` : `.
5. `moveCursor`:
   - W `(2n+1)/(□)` z kursorem na końcu `2n+1`, `dir = +1` zaznacza `□`; `dir = -1` z `□` wraca przed `)/(□)` lub na poprzednie `□`.
   - W `12 + 34` (brak `□`), `dir = -1` / `+1` przesuwa o 1 znak i zatrzymuje się na `0` / `length`.
6. `smartBackspace`:
   - Na `(sqrt(□))/(□)` z zaznaczonym wewnętrznym `□` usuwa pusty szablon `sqrt(□)` i przywraca `□` w liczniku (`(□)/(□)` z zaznaczonym `□`).
   - Na `sqrt(□)` jako całym polu usuwa cały szablon do `""`.
   - Na `123` z kursorem na końcu usuwa `3` → `12`.
7. `incompleteHint`:
   - `(2)/(□)` → zawiera `"mianownik"`.
   - `2^(□)` → zawiera `"wykładnik"`.
   - `lim x→□ □` → zawiera `"granic"`.
   - `sqrt(□)` → zwraca niepustą podpowiedź (np. `"Uzupełnij pierwiastek"` lub `"Uzupełnij puste pole"`).
   - `sqrt(` (urwane bez `□`) → niepusta podpowiedź.
   - `(2n+1)/(6n+5)` → `null`.

- [ ] **Step 2: Uruchom `node test/formula-keys.js` i potwierdź porażkę**

Run: `node test/formula-keys.js`
Expected: FAIL (brak `TABS`, `insertTemplate`, `moveCursor`, `smartBackspace`, `incompleteHint`).

- [ ] **Step 3: Zaimplementuj pełny `js/formula-keys.js` (`// @ts-check`)**

Zaimplementuj wszystkie eksportowane tablice i czyste funkcje zgodnie ze specyfikacją:
- 4 zakładki:
  - `basic` (6×4, 24): `(□)` *(alt `|□|`)*, `□ⁿ` *(alts `□³`, `□⁻¹`, `e^□`)*, `7`, `8`, `9`, `÷` *(alt `mod`)*; `□/□` *(alts `1/□`, `:`)*, `√□` *(alts `∛□`, `∜□`, `ⁿ√□`)*, `4`, `5`, `6`, `×` *(alt `n!`)*; `□²`, `x` *(dynamiczny `var`, alts `n,y,z,t,k,a,b`)*, `1`, `2`, `3`, `−`; `π` *(alts `π/2,π/3,π/4,π/6,e`)*, `%`, `0`, `,` *(act `.`)*, `=`, `+`.
  - `fn` (5×4, 20): `|□|`, `log₁₀`, `log₂`, `log_□`, `ln`, `e`, `e^□`, `□ⁿ`, `ⁿ√□`, `n!`, `∛□`, `∜□`, `□³`, `□⁻¹`, `mod`, `rozwiąż`, `a=b`, `min` *(alts `max`, `średnia`, `suma`)*, `zaokr.` *(alts `floor`, `ceil`)*, `=`.
  - `trig` (5×4, 20): `sin`, `cos`, `tg`, `ctg`, `°`, `arcsin`, `arccos`, `arctg`, `sin²`, `cos²`, `sinh`, `cosh`, `tanh`, `π` *(alts)*, `e`, `x` *(dynamiczny)*, `(□)` *(alt `|□|`)*, `□/□` *(alts)*, `√□` *(alts)*, `=`.
  - `calc` (5×4, 20): `lim n→∞`, `lim x→0` *(alts `0⁺`, `0⁻`)*, `lim x→∞` *(alt `−∞`)*, `lim x→□`, `→`, `f′`, `∫`, `∫ₐᵇ`, `dx`, `∞` *(alt `−∞`)*, `x` *(dynamiczny)*, `e^□`, `ln`, `□/□` *(alts)*, `√□` *(alts)*, `(□)` *(alt `|□|`)*, `□²`, `□ⁿ` *(alts)*, `π` *(alts)*, `=`.
- `cornerHint(key)`: zwraca `{ tr }` dla 1 krótkiego wariantu (`<= 3` znaki; w `alts` opcjonalne pole `hint` nadpisuje krótką etykietę w rogu, np. `|x|`, `0⁺`, `0⁻`, `−∞`), `{ tl, tr }` dla 2 wariantów `<= 2` znaki każdy, `{ dot: true }` dla pozostałych niepustych `alts`.
- `insertTemplate`, `moveCursor`, `smartBackspace`, `incompleteHint`, `activeSlotIndex` — proste, deterministyczne funkcje bez efektów ubocznych.

- [ ] **Step 4: Uruchom `node test/formula-keys.js` i `npm run check`**

Run: `node test/formula-keys.js && npm run check`
Expected: `✅ formula-keys: ... ok` oraz `tsc` 0 błędów.

---

### Task 2: Podgląd wzorów z polami `□` i `ⁿ√□` w `js/expr-to-latex.js`

**Files:**
- Modify: `js/expr-to-latex.js`
- Test: `test/expr-to-latex.js` (lub dopisanie testów do istniejącego pliku testowego `expr-to-latex`)

**Interfaces:**
- Consumes: `MATM0_FKEYS.SLOT` (`'□'`)
- Produces: `exprToLatex(raw: string, activeSlotIdx?: number): string | null` (wstecznie kompatybilne — pominięcie `activeSlotIdx` daje brak aktywnego wyróżnienia).

- [ ] **Step 1: Sprawdź istniejące testy `expr-to-latex` i dopisz testy dla `□` oraz `(□)^(1/(□))`**

Sprawdź, który plik w `test/` testuje `exprToLatex` (`grep -l exprToLatex test/*.js`), i dopisz testy:
- `exprToLatex('(□)/(□)', 0)` zawiera `\frac{` oraz `\htmlClass{calc-slot calc-slot--active}{\square}` dla licznika i `\htmlClass{calc-slot}{\square}` dla mianownika.
- `exprToLatex('(□)/(□)', 1)` wyróżnia mianownik.
- `exprToLatex('(x)/(∛(□))', 0)` zawiera `\sqrt[3]` i aktywny `\square`.
- `exprToLatex('(8)^(1/(3))')` oraz `exprToLatex('(□)^(1/(□))', 0)` rysują `\sqrt[...]{...}`.
- `exprToLatex('lim x→□ (□)/(□)', 0)` nie rzuca wyjątku i zawiera `\lim_` oraz 3 pola `\square`.
- `exprToLatex('sqrt(□)', 0)` i niedomknięte `exprToLatex('sqrt(')` nie rzucają błędu.

- [ ] **Step 2: Uruchom testy `expr-to-latex` i potwierdź porażkę nowych asercji**

Run: `node test/<plik-expr-to-latex>.js`
Expected: FAIL na nowych przypadkach z `□`.

- [ ] **Step 3: Zaimplementuj obsługę `□` i `\sqrt[n]{a}` w `js/expr-to-latex.js`**

- Przed parsowaniem zamień kolejne `□` na bezpieczne krótkie tokeny zmiennych niewystępujące w normalnym zapisie (albo obsłuż w osobnym lekkim pre/post-przebiegu: np. `qslot0` → po `node()` zamień na `\htmlClass{calc-slot...}{\square}`, przy czym dla `lim x→□ ...` i `całka □ od □ do □` obsłuż też cel granicy i granice całkowania!).
- W `case 'pow':` rozszerz warunek pierwiastka o `e.k === 'div' && e.a.k === 'num' && e.a.v.n === 1n && e.a.v.d === 1n` → `\\sqrt[' + node(e.b) + ']{' + node(n.a) + '}'` (gdy `e.b` to liczba, zmienna lub slot).
- Jeśli wejście ma niedomknięte `(` (bez `□`), spróbuj w kopii domknąć brakujące `)` na potrzeby samego podglądu.

- [ ] **Step 4: Uruchom testy `expr-to-latex` i `npm run check`**

Run: `node test/<plik-expr-to-latex>.js && npm run check`
Expected: PASS, 0 regresji na istniejących wzorach.

---

### Task 3: Nowy UI klawiatury matematycznej, kursor `inputmode="none"`, dymek wariantów i podpowiedź niepełnego zapisu (`index.html`, `app.js`)

**Files:**
- Modify: `index.html` (dodanie 3 lekkich ikon SVG Lucide: `#i-arrow-left`, `#i-arrow-right`, `#i-delete` w sprite'cie `<defs>`)
- Modify: `app.js` (sekcja klawiatury `~1475–1654`, edycja kursora `~2620–2655`, `liveEval` / `updateCalcLiveHint` / `updateCalcEmptySuggest` `~2398–2605` i `~4102–4170`, `updateCalcFormula` `~4245`)

**Interfaces:**
- Consumes: pełne API `window.MATM0_FKEYS` z Task 1 oraz `window.MATM0_TEX.exprToLatex(raw, activeSlotIdx)` z Task 2.
- Produces:
  - DOM wewnątrz `#calcGrid.calc-grid--wzory`:
    - `.calc-kb-util` (pasek: `[data-kb-util="abc|left|right|ac|bksp"]`)
    - `.calc-kb-tabs[role="tablist"]` (4 przyciski `.calc-kb-tab[role="tab"][data-kb-tab="basic|fn|trig|calc"]`)
    - `.calc-kb-keys.calc-kb-keys--cols-6` / `--cols-5` (4 rzędy klawiszy `.calc-btn[data-fk]`, z `.has-alt-dot` lub `.calc-btn-alt`)
  - Dymek `.calc-alt-pop` z głównym znakiem na pierwszej pozycji (`data-alt="primary"` lub `0` + warianty) poza `=` (gdzie przytrzymanie i puszczenie = Kroki, przesunięcie na `=` = znak `=`), z ustawionym `--pop-origin`.
  - Atrybut `inputmode="none"` na `#calcExpr` podczas klikania klawiszy matematycznych/strzałek, przywracany na `"text"` po kliknięciu `abc`, bezpośrednim `pointerdown` na `#calcExpr` lub przełączeniu na `Liczby`.

- [ ] **Step 1: Dodaj ikony `#i-arrow-left`, `#i-arrow-right`, `#i-delete` do sprite'a SVG w `index.html`**

Użyj czystych ścieżek Lucide (`viewBox="0 0 24 24"`, styl kreski identyczny z resztą ikon w `index.html:44-95`).

- [ ] **Step 2: Przebuduj renderer klawiatury i obsługę zdarzeń w `app.js`**

- Zastąp stary dwustronny renderer (`wzory`/`funkcje`) jednym czystym rendererem 4-zakładkowym (`_fkTab = 'basic' | 'fn' | 'trig' | 'calc'`):
  - W trybie prostym (`calc`): `#calcGrid` odtwarza płaski statyczny HTML 4×5 (`_calcGridHtml`) i przywraca `calcExpr.setAttribute('inputmode', 'text')`.
  - W trybie matematycznym (`wzory`): `#calcGrid.calc-grid--wzory` renderuje `.calc-kb-util`, `.calc-kb-tabs` i `.calc-kb-keys` — wszystko wewnątrz `#calcGrid`, więc zewnętrzna wysokość i położenie `#calcGrid` pozostają identyczne co do piksela.
  - Przełączanie zakładki podmienia tylko `.calc-kb-keys` i `aria-selected` na chipach (bez mrugania paska narzędzi ani przeliczania wysokości okna).
- Obsługa paska narzędzi:
  - `abc`: ustawia `calcExpr.setAttribute('inputmode', 'text')` i wywołuje `calcExpr.focus()`.
  - `←` / `→`: ustawia `inputmode="none"`, fokusuje `calcExpr`, wywołuje `FK.moveCursor(...)`, ustawia `setSelectionRange`, odświeża podgląd aktywnego `□` (`updateCalcFormula`).
  - `AC`: wywołuje `handleCalcAction('AC')`.
  - `⌫`: wywołuje `FK.smartBackspace(...)` z zachowaniem cofania oraz powtarzaniem przy przytrzymaniu (po 420 ms co 65 ms, czyszczonym na `pointerup`/`pointercancel`).
- Obsługa klawiszy i szablonów `□`:
  - Wstawianie cyfr/działań/szablonów w trybie `wzory` idzie przez `FK.insertTemplate(...)` (utrzymując `inputmode="none"`, aktualizując `selectionStart`/`selectionEnd` i wywołując `liveEval()`).
  - Gdy użytkownik wpisze znak z klawiatury fizycznej/systemowej przy zaznaczonym `□`, natywne zastąpienie zaznaczenia już zastąpi `□`; dodatkowo jeśli kursor stoi tuż przed lub tuż za `□` bez zaznaczenia, obsłuż czyste zastąpienie przy kliknięciu klawisza z padu.
  - Na `calcExpr` `pointerdown`: przywróć `inputmode="text"`, żeby stuknięcie w pole zawsze otwierało klawiaturę systemu.
- Dymek wariantów `.calc-alt-pop`:
  - Dla zwykłych klawiszy z wariantami pierwsza opcja w dymku to **główny znak** (wstępnie podświetlony `.is-hot` jak na iOS, dopóki palec nie przesunie się na sąsiedni wariant), a po prawej warianty. Przesunięcie i puszczenie wstawia podświetlony wariant; puszczenie w miejscu na klawiszu zostawia dymek otwarty do stuknięcia; wyjazd poza dymek i klawisz zamyka bez wstawienia.
  - Dla `=`: zachowujemy dotychczasowy specjalny gest (przytrzymanie i puszczenie na `=` = Kroki; przesunięcie na `=` w dymku = wstaw znak `=`).
  - Dynamiczne `--pop-origin` (nad klawiszem: `50% 100%`, pod klawiszem: `50% 0%`) + dodanie klasy `.is-open` w `requestAnimationFrame` pod płynne wejście.
- Niepełny zapis i aktywny slot `□`:
  - W `liveEval()` sprawdź `var incHint = window.MATM0_FKEYS ? window.MATM0_FKEYS.incompleteHint(calcExpr.value) : null;`.
  - Przekaż `activeSlotIndex(calcExpr.value, start, end)` do `updateCalcFormula(...)` (odświeżaj także na `selectionchange` / `keyup` / `click` w `#calcExpr` i po `←`/`→`).
  - Gdy `incHint` nie jest `null`: pokaż spokojny chip `.calc-incomplete-hint` w `#calcLiveHint` (niezależnie od `STATE.settings.standardLiveHint`), pomiń `updateCalcEmptySuggest` (żeby nie wyskoczyło „Nie rozumiem tego zapisu”), a `#calcResult` zostaje przygaszonym `'—'` (`.is-noparse`).
- Zmienna dynamiczna `_fkRefreshVar()` odświeża klawisz zmiennej na aktywnej karcie po każdej zmianie pola.

- [ ] **Step 3: Uruchom szybki test Node `node test/smoke-node.js` i `npm run check`**

Run: `node test/smoke-node.js && node test/formula-keys.js && npm run check`
Expected: PASS, 0 błędów typów/składni.

---

### Task 4: Style CSS, hierarchia tonów, kropka wariantów, cele ≥ 44 px i animacje (`styles.css`)

**Files:**
- Modify: `styles.css` (sekcja klawiatury „Wzory” `~5425–5476` oraz animacje `~6300`)

**Interfaces:**
- Consumes: klasy DOM z Task 3 (`.calc-grid--wzory`, `.calc-kb-util`, `.calc-kb-util-btn`, `.calc-kb-tabs`, `.calc-kb-tab`, `.calc-kb-keys`, `.calc-kb-keys--cols-6`, `.calc-kb-keys--cols-5`, `.has-alt-dot`, `.calc-alt-pop`, `.calc-slot`, `.calc-slot--active`, `.calc-incomplete-hint`).

- [ ] **Step 1: Zaprojektuj i wdróż style nowej klawiatury w `styles.css`**

- `#panel-calculator .calc-grid.calc-grid--wzory` (także pod `body.calc-split-active`): `display: flex; flex-direction: column; gap: 6px;` — zajmuje dokładnie tę samą wysokość co siatka 4×5 bez `aspect-ratio` wymuszającego rozciąganie.
- `.calc-kb-util`: 5 równych lub wyważonych przycisków (`abc`, `←`, `→`, `AC`, `⌫`), wysokość ~36–38 px z niewidoczną strefą dotyku `::after` dającą ≥ 44 px przy `pointer: coarse`, `:active` `scale(0.96)`.
- `.calc-kb-tabs`: 4 chipy w jednym rzędzie (`grid-template-columns: repeat(4, minmax(0, 1fr))` lub `flex` z równym podziałem), `min-height: 34px` (+ strefa dotyku ≥ 44 px przy `pointer: coarse`), aktywny chip w kolorze akcentu (`var(--primary)` + `var(--text-on-accent)`).
- `.calc-kb-keys`: `flex: 1 1 auto; min-height: 0; display: grid; grid-template-rows: repeat(4, minmax(0, 1fr)); gap: 5px;`, warianty `--cols-6` (`repeat(6, minmax(0, 1fr))`) i `--cols-5` (`repeat(5, minmax(0, 1fr))`). Na `<= 340px`: `gap: 4px` (klawisz ≥ 46 px).
- Hierarchia wizualna (jasny i ciemny motyw, wyłącznie tokeny CSS): cyfry `.calc-btn--number` lekko odróżnione tonem tła od `.calc-btn--fn` / `.calc-btn--operator` (zarówno w prostej 4×5 jak i w `Wzory`, żeby oba tryby były spójną rodziną).
- Hybrydowy wskaźnik w rogu:
  - `.calc-btn.has-alt-dot::after`: dyskretna kropka `4.5px × 4.5px`, `border-radius: 50%`, `inset-block-start: 6px; inset-inline-end: 6px;`, kolor akcentu (`var(--primary)` / na klawiszu `=` półprzezroczysta biel `currentColor`), `pointer-events: none`.
  - `.calc-btn-alt--tr` / `--tl`: dyskretny mini-napis `font-size: .52em; opacity: .55` (na `<= 360px` dla 6 kolumn `font-size: .46em`).
- `.calc-alt-pop`: origin-aware wejście (`transform-origin: var(--pop-origin, 50% 100%)`, `opacity: 0; transform: scale(0.95)` → `.is-open` `opacity: 1; transform: scale(1)`, `transition: transform 140ms cubic-bezier(0.23, 1, 0.32, 1), opacity 140ms cubic-bezier(0.23, 1, 0.32, 1)`), główna opcja delikatnie wyróżniona gdy nie wybrano innej; `prefers-reduced-motion: reduce` wyłącza `transform` i zostawia szybkie przenikanie.
- `.calc-slot` i `.calc-slot--active` w `#calcFormula`: delikatna przerywana ramka dla pustego pola, pełny obrys w kolorze `var(--primary)` z lekkim tłem `var(--primary-light)` dla aktywnego pola.
- `.calc-incomplete-hint`: spokojna pigułka informacyjna w `#calcLiveHint` (stonowany kolor bez krzykliwej czerwieni).
- Wszystkie `:hover` wyłącznie w `@media (hover: hover) and (pointer: fine)`; na klawiszach `touch-action: manipulation; user-select: none; -webkit-user-select: none; -webkit-touch-callout: none;`.

- [ ] **Step 2: Sprawdź lint i zbuduj szybki podgląd / sprawdź poprawność CSS**

Run: `npm run lint`
Expected: 0 błędów Biome.

---

### Task 5: Testy E2E Playwright, pełna weryfikacja i wydanie (`test/e2e/formula-keys.spec.js`, `version.js`)

**Files:**
- Modify: `test/e2e/formula-keys.spec.js`
- Modify: `version.js` (+ `npm run sync-version`)

- [ ] **Step 1: Rozbuduj `test/e2e/formula-keys.spec.js`**

Pokryj wszystkie scenariusze odbioru:
1. Przełącznik `Liczby ↔ Wzory` i przełączanie wszystkich 4 zakładek-chipów utrzymuje dokładnie tę samą wysokość `#calcGrid` (`0 px` skoku), wybór trybu przeżywa `reload`, a tryb „Zdanie” chowa przełącznik.
2. Wzór z szablonami `□` i strzałkami `←`/`→`:
   - `lim n→∞` + `□/□` + `2n+1` + `→` + `6n+5` → `(2n+1)/(6n+5)` → wynik `1/3`.
   - Zagnieżdżony szablon: `□/□` → `√□` → `16` → `→` → `2` → `(sqrt(16))/(2)` → wynik `2`, a `⌫` na pustym `√□` czyści cały pusty szablon.
   - Zastępowanie zaznaczonego `□` wpisem z klawiatury fizycznej (`page.keyboard.type('9')`).
3. Hybrydowe wskaźniki w rogach i poziomy dymek wariantów:
   - `(□)` pokazuje mini-napis `|x|`, `×` pokazuje `n!`, `÷` pokazuje `mod`; `π`, `x`, `√□`, `□ⁿ`, `□/□` mają `.has-alt-dot` (bez `⋯`).
   - Przytrzymanie `√□` otwiera dymek z głównym `√□` i wariantami `∛□`, `∜□`, `ⁿ√□`; przesunięcie na `∛□` wstawia `∛(□)`; puszczenie na klawiszu zostawia dymek otwarty; wyjazd poza zamyka bez wstawienia.
   - `=` w obu trybach (`Liczby` i `Wzory`): kliknięcie liczy, przytrzymanie i puszczenie otwiera Kroki, przesunięcie na `=` wstawia znak `=`.
4. `abc` vs klawisze matematyczne:
   - Kliknięcie klawisza matematycznego lub `←`/`→` ustawia `inputmode="none"` (kursor działa, klawiatura OS nie wyskakuje).
   - Kliknięcie `abc` przełącza `inputmode="text"` i fokusuje `#calcExpr`.
5. Łagodna podpowiedź niepełnego zapisu:
   - Po wstawieniu `□/□` w `#calcResult` widać `—`, w `#calcLiveHint` pojawia się łagodna podpowiedź (także gdy `standardLiveHint === false`), nie pokazuje się „Nie rozumiem tego zapisu”; po uzupełnieniu licznika i mianownika podpowiedź znika i pojawia się wynik.
6. Responsywność i dostępność:
   - Viewporty `320×568`, `375×667` (iPhone SE), `768×1024`, `1280×800`: zero poziomego scrolla (`scrollWidth <= innerWidth`), każdy widoczny klawisz w `.calc-kb-keys` ma szerokość i wysokość ≥ 44 px (na `375px` i wyżej; na `320px` szerokość ≥ 44 px).
   - `prefers-reduced-motion: reduce` oraz obsługa klawiatury fizycznej (`Tab` / `Enter` na chipach i klawiszach, `Escape` zamyka dymek).

- [ ] **Step 2: Uruchom testy E2E i wszystkie testy projektu**

Run: `npx playwright test test/e2e/formula-keys.spec.js`
Expected: wszystkie testy PASS (Chromium + WebKit, jeśli w konfiguracji).

- [ ] **Step 3: Podbij `APP_VERSION` (`v1.06.59` lub okrągła `v1.06.60` dla dużego etapu), zsynchronizuj i puść bramki wydania**

Run: `npm run sync-version && npm run check && npm run lint && npm run test:predeploy`
Expected: wszystkie testy i strażnicy wydania PASS (0 błędów).

- [ ] **Step 4: Commit (bez dopisków o AI, wg konwencji `feat(kalkulator): ... (v1.06.60)`)**

---

## Self-Review (sprawdzenie zgodności ze specyfikacją)
- **Pokrycie specyfikacji:** wszystkie 7 celów ze specyfikacji (duet 4×5 + Wzory 0 px skoku, pasek `abc/←/→/AC/⌫`, 4 chipy z 24/20 klawiszami, hybryda mini-znak + kropka i poziomy dymek z głównym znakiem, szablony `□` + podgląd w `#calcFormula` + `inputmode="none"`, łagodna podpowiedź niepełnego zapisu, a11y + mobile ≥ 44 px) mają swoje zadania i testy.
- **Spójność interfejsów:** nazwy funkcji w Task 1 (`SLOT`, `TABS`, `PAGES`, `UTILITY_KEYS`, `EQ`, `cornerHint`, `insertTemplate`, `moveCursor`, `smartBackspace`, `incompleteHint`, `activeSlotIndex`) są dokładnie tymi, których używają Task 2, Task 3 i Task 5.
- **Review Focus:** każdy z 5 przypadków brzegowych ma jawny test przypisany do Task 1 i/lub Task 5.
