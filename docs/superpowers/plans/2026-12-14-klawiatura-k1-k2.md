# Klawiatura matematyczna K1 + K2 Implementation Plan

> **STATUS: WDROŻONE (v1.09.40, poprawki v1.09.45)**

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Przebudować klawiaturę matematyczną „Wzory” w Smart Kalkulatorze na przejrzysty układ kolumnowy inspirowany Photomathem v8.48.0 (z polskimi oznaczeniami, auto-powrotem na zakładkę 1, graficznymi etykietami z kropkowanymi polami `□` i podręczną paletą `abc`), wsparty o szybkie uzupełnienie brakujących funkcji w silniku (`sign`, pełna macierz trygonometryczno-hiperboliczna, pochodna `n`-tego rzędu, dowolna podstawa `log_□` oraz wyrażenia z liczbami mieszanymi, `0.(3)` i `C(n;k)`).

**Architecture:** Najpierw zamykamy lekkie luki w silniku (Zadania 1–2), rozszerzając jedno źródło prawdy `js/math-fns.js` (automatycznie weryfikowane we wszystkich silnikach przez `test/math-fns.js`) oraz parsery `numeric-eval.js` / `math-steps.js` / `math-calculus.js`. Następnie (Zadanie 3) przebudowujemy czyste definicje klawiatury i reguły edytora w `js/formula-keys.js` (zero powtórek, 100% klawiszy działających w `test/formula-keys.js`). Na końcu (Zadania 4–6) wdrażamy warstwę DOM/CSS w `app.js` i `styles.css` (graficzne klawisze, poziome przewijanie karty `trig`, przytrzymanie `abc`, kontrast aktywnego pola), aktualizujemy ściągę i testy E2E.

**Tech Stack:** Czysty JavaScript (ES2020, `// @ts-check`), HTML5, CSS3, MathLive SSR (`convertLatexToMarkup`), testy Node (`scripts/run-tests.mjs`), Playwright E2E (`test/e2e/`), SymPy (`npm run check:steps`), Biome (`npm run lint`), TypeScript check (`npm run check`).

**Spec:** [docs/superpowers/research/photomath-klawiatura-audyt-2026-12-14.md](../research/photomath-klawiatura-audyt-2026-12-14.md)

## Global Constraints

- **Zero powtórek w klawiaturze (`test/formula-keys.js`):** każde wstawienie (`tpl`/`ins`/`act`/`smart`/`var`) na 4 zakładkach i we wszystkich `alts` występuje w dokładnie jednym miejscu (wyjątek: `act: '='` liczące). Brak par równoważnych (`e^(□)` vs `exp(□)`, `1/(□)` vs `^(-1)`, `abs(□)` vs `|□|`).
- **Tylko działające funkcje dla użytkownika końcowego:** każdy klawisz i każdy wariant w `PAGES` musi liczyć się w `api.evalCalcExpression` i mieć wpis w `SAMPLE` w `test/formula-keys.js`. Funkcje spoza K2 (macierze, wyznaczniki, liczby zespolone, ODE) zostają w backlogu specyfikacji.
- **Polskie oznaczenia szkolne:** `tg`, `ctg`, `tgh`, `ctgh`, `arctg`, `arcctg`, `cosec`, `arccosec`, `artgh`, `arctgh` na etykietach i w wynikach kroków (z obsługą aliasów angielskich `tan`, `cot`, `coth`, `csc`, `arccsc`, `atanh`, `acoth`, `asinh`, `acosh`, `asech`, `acsch`).
- **Etykieta potęgi i pierwiastka:** na zakładce 1 na wierzchu zostaje dowolna potęga oznaczona dwoma kropkowanymi kwadratami (`□^□`, NIE `□ⁿ`), a pierwiastek n-tego stopnia oznaczony `^□√□` (NIE `ⁿ√□`).
- **Auto-powrót na zakładkę 1:** po wstawieniu szablonu z kart 2–4 klawiatura wraca na `basic` (`+ − × ÷`), z wyjątkiem pojedynczych dopisków bez slotu `□` (`°`, `′`, `″`, `rad`, `dx`, `→`, `⇌`, `∞`, `−∞`) oraz `=`.
- **Zasady UI / mobile-native / emil-design-eng:** każde `:hover` wyłącznie w `@media (hover: hover) and (pointer: fine)`; na przyciskach `touch-action: manipulation` i `user-select: none` (w tym `-webkit-user-select: none; -webkit-touch-callout: none`); animacje UI `< 300 ms`, `ease-out`, tylko `transform`/`opacity`/`clip-path`, respektowanie `@media (prefers-reduced-motion: reduce)`; nie dotykać `maximum-scale` w viewport; zero emoji w UI, kodzie i commitach.
- **Jakość i wydanie:** `// @ts-check` na nowych plikach; po zmianach w krokach `npm run check:steps`; przed wydaniem `npm test`, `npm run check`, `npm run lint`, `npm run test:e2e`, podbicie `APP_VERSION` w `version.js` i `npm run sync-version`; commity bez dopisków o AI.

## Review Focus

1. **Auto-powrót vs dopiski i przytrzymanie `=`:** kliknięcie `sin` na `trig` lub `d/dx □` na `calc` wraca na `basic` z zaznaczonym `□`, ale kliknięcie `°`, `rad`, `dx`, `→` lub `∞` zostawia użytkownika na bieżącej karcie; przytrzymanie `=` na `fn`/`calc` nadal otwiera Kroki bez przeskakiwania karty. *(Weryfikowane w Zadaniu 3 i 4.)*
2. **Dziedziny i znak pochodnych nowych funkcji dla `x < 0` i punktów brzegowych:** `arcsec(-2)` i `arccsc(-2)` muszą używać `|x|` w pochodnej (zgoda z różnicą centralną w `test/math-fns.js`), `arcosh(2)`, `arcoth(2)`, `arsech(0.5)`, `artanh(0.5)`, `coth(0.5)`, `csch(0.5)` muszą przejść wszystkie silniki + `dziedzina` + `ZW` + `odwrotna` + `rysunek`, a `sign(-5)` / `sign(0)` / `sign(5)` nie rozbiją się na `s·i·g·n`. *(Weryfikowane w Zadaniu 1.)*
3. **Poziome przewijanie karty `trig` vs dotyk i brak poziomego overflow strony:** przewijanie 7-kolumnowej karty `trig` na telefonie `390 px` używa natywnego `overflow-x: auto; overscroll-behavior-x: contain; touch-action: pan-x`, nie wyzwala niechcianego wpisania klawisza przy przesuwaniu palcem (w `pointerup` po ruchu > 8 px anulujemy tap), a `document.documentElement.scrollWidth <= innerWidth` pozostaje `true`. *(Weryfikowane w Zadaniu 4 i 6.)*
4. **Podwójna rola przycisku `abc` na iOS Safari:** krótkie kliknięcie `abc` nadal wykonuje synchroniczne `calcExpr.focus()` w zdarzeniu `click` (wymóg iOS Safari do otwarcia klawiatury OS), natomiast przytrzymanie `abc` (≥ 360 ms) otwiera podręczną paletę zmiennych `a–z` i tłumi następujący `click`, żeby klawiatura OS nie zasłoniła palety. *(Weryfikowane w Zadaniu 5 i 6.)*
5. **Kasowanie `⌫` w `1/□` i nowych szablonach:** kursor za `(1)/(2)|` → `1× ⌫` wchodzi w mianownik, `2× ⌫` kasuje `2` → `(1)/(□)`, kolejne `⌫` na pustym mianowniku `(1)/(□)` cofa kursor na koniec licznika `(1|)/(□)` zamiast rozbijać ułamek (jak w Photomacie); wszystkie nowe szablony (`sign(□)`, `pochodna rzędu □ z □`, `□°□′`, `□°□′□″`, `arsinh(□)`…) znikają jednym `⌫`, gdy są puste. *(Weryfikowane w Zadaniu 3.)*

---

## Mapa plików

- `js/math-fns.js` — dodanie 11 funkcji (`coth`, `sech`, `csch`, `asec`, `acsc`, `asinh`, `acosh`, `atanh`, `acoth`, `asech`, `acsch`) z dziedzinami, ZW, odwrotnymi i polskimi nazwami `show`.
- `js/math-steps.js` — obsługa nowych `dom` w `domainConds`/`solveDomain`; rational/expression base dla `log_(p/q)`; obsługa liczb mieszanych `a b/c` i okresowych `0.(3)` wewnątrz wyrażeń krok po kroku.
- `js/math-calculus.js` — atom `abs` (do pochodnych `asec`/`acsc`/`acsch`), pochodne 11 nowych funkcji w `fnOuter`, pochodna `n`-tego rzędu (`order: 1..6`, komendy `d^n/dx^n`, `pochodna rzędu n z ...`, `trzecia pochodna ...`).
- `js/math-limits.js` — dodanie `acot`, `sec`, `csc` oraz 11 nowych funkcji w `fnDec`.
- `js/numeric-eval.js` — funkcja `sign`/`sgn`, uogólnienie `log_(expr)(u)` (ułamek, zmienna), okresowe `0.(3)` i `C(n;k)`/`V(n;k)`/`P(n)` wewnątrz wyrażeń numerycznych.
- `js/smart-parser.js` — poprawka regexu liczb mieszanych o `−`, `÷`, `·` oraz obsługa `0.(3)` w wyrażeniach.
- `js/expr-to-latex.js` — rysowanie `sgn(x)` (`\operatorname{sgn}`), `d^n/dx^n` (`\frac{d^{n}}{dx^{n}}`) i `log_(p/q)` w MathLive.
- `js/formula-keys.js` — nowy kolumnowy układ zakładek `basic`/`fn`/`trig`/`calc`, `□^□` i `^□√□`, `ABC_VARS`, `shouldAutoReturn(key)`, `smartBackspace` dla `1/□` i nowych szablonów, `incompleteHint`.
- `app.js` — rozszerzenie `_fkSetLabel` o kropkowane sloty i etykiety piętrowe, obsługa poziomej karty `trig` (z ochroną gestu scroll vs tap), auto-powrót w `_fkDo`, paleta zmiennych pod przytrzymaniem `abc`, klasa `.has-empty-slot`, smoke-testy w `window.__matm0`.
- `styles.css` — style graficznych etykiet `.fk-slot`/`.fk-sup`/`.fk-frac`/`.fk-lim`/`.fk-op-stack`, `.calc-kb-page--scroll`, `.calc-abc-pop`, przygaszenie nieaktywnych części przy `.has-empty-slot`.
- `index.html` — zaktualizowane przykłady w ściądze dla nowych funkcji i klawiatury.
- `test/math-fns.js`, `test/math-calculus.js`, `test/math-steps.js`, `test/formula-keys.js`, `test/smoke-node.js`, `test/e2e/formula-keys.spec.js`, `test/e2e/audit-pack-3.spec.js`, `test/e2e/audit-pack-4-qol.spec.js`, `test/e2e/formula-drawing.spec.js` — testy jednostkowe i E2E.

---

### Task 1: Rejestr funkcji trygonometrycznych/hiperbolicznych (11 nowych funkcji) oraz `sign(x)`

**Files:**
- Modify: `js/math-fns.js:12-45`
- Modify: `js/math-steps.js:1075-1165`
- Modify: `js/math-calculus.js:250-275, 348-360, 560-582`
- Modify: `js/math-limits.js:65-88`
- Modify: `js/numeric-eval.js:105-196, 351-393`
- Modify: `js/expr-to-latex.js:14-25, 225-240, 465-470`
- Test: `test/math-fns.js`, `test/smoke-node.js`

**Interfaces:**
- Consumes: `MATM0_FNS.list`, `MATM0_FNS.byId`, `MATM0_FNS.alt`, `MATM0_NUMERIC.compileGraphExpression`, `MATM0_STEPS._core`
- Produces:
  - 11 nowych wpisów w `MATM0_FNS.list`: `coth` (`show: 'ctgh'`, names `['ctgh', 'coth']`, `kind: 'hyp'`, `dom: 'nz'`), `sech` (`show: 'sech'`, `kind: 'hyp'`, `dom: 'R'`), `csch` (`show: 'csch'`, `kind: 'hyp'`, `dom: 'nz'`), `asec` (`show: 'arcsec'`, names `['arcsec', 'asec']`, `kind: 'arc'`, `dom: 'abs-ge1'`), `acsc` (`show: 'arccosec'`, names `['arccosec', 'arccsc', 'acsc']`, `kind: 'arc'`, `dom: 'abs-ge1'`), `asinh` (`show: 'arsinh'`, names `['arsinh', 'asinh']`, `kind: 'hyp'`, `dom: 'R'`), `acosh` (`show: 'arcosh'`, names `['arcosh', 'acosh']`, `kind: 'hyp'`, `dom: 'ge1'`), `atanh` (`show: 'artgh'`, names `['artgh', 'artanh', 'atanh']`, `kind: 'hyp'`, `dom: 'open-unit'`), `acoth` (`show: 'arctgh'`, names `['arctgh', 'arcoth', 'acoth']`, `kind: 'hyp'`, `dom: 'abs-gt1'`), `asech` (`show: 'arsech'`, names `['arsech', 'asech']`, `kind: 'hyp'`, `dom: 'unit-pos'`), `acsch` (`show: 'arcsch'`, names `['arcsch', 'acsch']`, `kind: 'hyp'`, `dom: 'nz'`).
  - Nowe tagi dziedzin w `MathFn['dom']`: `'nz' | 'open-unit' | 'ge1' | 'abs-ge1' | 'abs-gt1' | 'unit-pos'`.
  - Funkcja `sign` / `sgn` w `MATM0_NUMERIC` (`Math.sign(arg)`) i rysunku `expr-to-latex.js` (`\operatorname{sgn}`).

- [ ] **Step 1: Rozszerz testy w `test/math-fns.js` (czerwona faza TDD)**

Zaktualizuj `test/math-fns.js`:
1. Zamień stałe `X0 = 0.3` na funkcję `x0For(F)` zwracającą `2` dla `dom` w `['ge1', 'abs-ge1', 'abs-gt1']` oraz `0.3` dla pozostałych (także w teście rysunku `exprToLatex`/`latexToExpr`).
2. Rozszerz `inDom(x)` w linii 46 o nowe `dom`: `'nz'` (`Math.abs(x) > 1e-3`), `'open-unit'` (`Math.abs(x) < 1 - 1e-3`), `'ge1'` (`x >= 1`), `'abs-ge1'` (`Math.abs(x) >= 1`), `'abs-gt1'` (`Math.abs(x) > 1 + 1e-3`), `'unit-pos'` (`x > 1e-3 && x <= 1`).
3. Dopisz testy jawne:
   - Obecność wszystkich 11 nowych ID w `FNS.byId`.
   - `arcsec(2) = 60°` (`π/3 rad`), `arccosec(2) = 30°` (`π/6 rad`), `arsinh(0) = 0`, `arcosh(1) = 0`, `artgh(0) = 0`, `ctgh(1)` blisko `1/Math.tanh(1)`, `sech(0) = 1`, `csch(1)` blisko `1/Math.sinh(1)`.
   - Znak pochodnej w ujemnym punkcie `x = -2` dla `arcsec(x)`, `arccosec(x)` i `arcsch(x)` zgodny z różnicą centralną (pilnuje `|x|` w mianowniku).
   - `sign(-5) === -1`, `sign(0) === 0`, `sign(5) === 1`, `sgn(-0.2) === -1` oraz `exprToLatex('sign(x)')` zawiera `\\operatorname{sgn}`.

- [ ] **Step 2: Uruchom `node test/math-fns.js` i potwierdź porażkę**

Run: `node test/math-fns.js`
Expected: FAIL na brakujących ID w `FNS.byId` oraz `Nieznana nazwa: sign`.

- [ ] **Step 3: Dodaj 11 funkcji do `js/math-fns.js` i uzupełnij `math-steps.js`, `math-calculus.js`, `math-limits.js`**

1. W `js/math-fns.js`: dopisz 11 wpisów do `LIST` z dokładnymi funkcjami JS (`acoth(x) = 0.5 * Math.log((x + 1) / (x - 1))`, `asech(x) = Math.acosh(1 / x)`, `acsch(x) = Math.asinh(1 / x)`, `asec(x) = Math.acos(1 / x)`, `acsc(x) = Math.asin(1 / x)`), poprawnymi `ran`, `mono`, `inv`, `invOn`, `same` oraz zaktualizuj `SPACED_RE` o `sec|cosec|csc`. Zwróć uwagę na `show` w `test/math-fns.js:40`: w regexie zabronionych nazw angielskich w wynikach pochodnych dopisz `coth|asec|acsc|asinh|acosh|atanh|acoth|asech|acsch`.
2. W `js/math-steps.js` (`domainConds` i `solveDomain`, linie 1075–1165): obsłuż 6 nowych `F.dom` generując właściwe punkty krytyczne `zerosOf` (`0` dla `'nz'`, `±1` dla `'open-unit'`/`'abs-ge1'`/`'abs-gt1'`, `1` dla `'ge1'`, `0` i `1` dla `'unit-pos'`) oraz czytelne polskie etykiety kroków dziedziny.
3. W `js/math-calculus.js`:
   - Obsłuż atom `cFn('abs', u)` w `showAtom` (`'|' + showInner(a.a) + '|'`) i `evalAtom` (`Math.abs(u)`).
   - W `fnOuter` (linie 560–581) dodaj pochodne wszystkich 11 nowych funkcji:
     - `coth`: `-csch²(u)` → `cNeg(cPow(cFn('sinh', u), R(-2)))`
     - `sech`: `-sinh(u) / cosh²(u)` → `cNeg(cMul(cFn('sinh', u), cPow(cFn('cosh', u), R(-2))))`
     - `csch`: `-cosh(u) / sinh²(u)` → `cNeg(cMul(cFn('cosh', u), cPow(cFn('sinh', u), R(-2))))`
     - `asec`: `1 / (|u|√(u² − 1))`
     - `acsc`: `-1 / (|u|√(u² − 1))`
     - `asinh`: `1 / √(u² + 1)`
     - `acosh`: `1 / √(u² − 1)`
     - `atanh` oraz `acoth`: `1 / (1 − u²)`
     - `asech`: `-1 / (u√(1 − u²))`
     - `acsch`: `-1 / (|u|√(u² + 1))`
4. W `js/math-limits.js` (`fnDec`, linie 65–88): dodaj `acot`, `sec`, `csc`, `abs` oraz wszystkie 11 nowych funkcji w 80-cyfrowej precyzji `Decimal` (z ochroną `u.abs().gt(1e4)` dla hiperbolicznych jak w `sinh`/`cosh`/`tanh`).

- [ ] **Step 4: Dodaj `sign` / `sgn` w `js/numeric-eval.js`, `js/expr-to-latex.js`, `js/latex-to-expr.js`**

1. W `js/numeric-eval.js`: dodaj `'sign'`, `'sgn'` do `_FN_NAMES` i `allowedNames`; w `evaluateFunction` obsłuż `case 'sign': case 'sgn': return Math.sign(arg);` (dla `NaN` zwraca `NaN`).
2. W `js/expr-to-latex.js`: obsłuż `sign`/`sgn` tak, aby `sign(x)` / `sgn(x)` rysowało się czysto jako `\operatorname{sgn}\left(x\right)` (a nie rozbijało na `s·i·g·n` w `math-steps` tokenizerze; dodaj `sign|sgn` do `FN_ALT` lub rozpoznanie w `math-steps.js` jako funkcję numeryczną bez pochodnej) oraz dopisz powrotne mapowanie `\operatorname{sgn}` w `js/latex-to-expr.js`.

- [ ] **Step 5: Uruchom testy i sprawdź TypeScript/lint**

Run: `node test/math-fns.js && node test/math-calculus.js && node test/math-limits.js && node test/expr-to-latex.js && npm run check`
Expected: wszystkie zestawy PASS (0 błędów).

- [ ] **Step 6: Commit**

```bash
git add js/math-fns.js js/math-steps.js js/math-calculus.js js/math-limits.js js/numeric-eval.js js/expr-to-latex.js js/latex-to-expr.js test/math-fns.js
git commit -m "feat(silnik): pełna trygonometria i hiperboliczne oraz funkcja sign"
```

---

### Task 2: Pochodna `n`-tego rzędu (`d^n/dx^n`), dowolna podstawa `log_□(□)` oraz mieszane / `0.(3)` / `C(n;k)` w wyrażeniach

**Files:**
- Modify: `js/math-calculus.js:946-980, 1015-1035`
- Modify: `js/numeric-eval.js:154-196, 351-376`
- Modify: `js/math-steps.js:130-150, 345-360, 575-590, 4345-4395`
- Modify: `js/smart-parser.js:2535-2548`
- Modify: `js/expr-to-latex.js:220-240, 525-545, 780-830`
- Test: `test/math-calculus.js`, `test/math-steps.js`, `test/smoke-node.js`

**Interfaces:**
- Consumes: `MATM0_CALC._core`, `MATM0_STEPS._core`, `MATM0_NUMERIC.compileGraphExpression`
- Produces:
  - `MATM0_CALC.detect(raw)` obsługuje: `d^3/dx^3 x^4`, `d^3/dt^3 t^4`, `pochodna rzędu 3 z x^4`, `trzecia pochodna x^4`, `czwarta pochodna x^5` (`order: 1..6`, wyższe zwracają `null` / `NotSupported`).
  - `MATM0_CALC` formatuje wynik jako `f′`, `f″`, `f‴`, `f⁽⁴⁾`, `f⁽⁵⁾`, `f⁽⁶⁾` i przechodzi `npm run check:steps` (SymPy).
  - `compileGraphExpression` i `smart-parser` obsługują `log_(1/2)(8) = -3`, `log_(0.5)(4) = -2`, `log_x(9)` (na wykresie), `1 2/3 − 1/3 = 4/3`, `0.(3) + 1/3 = 2/3`, `C(5;2) + C(5;3) = 20`.
  - `math-steps.js` obsługuje wymierną podstawę `log_(1/2)(x)` (przechowywaną jako dokładny ułamek `R(p, q)` > 0, ≠ 1) w równaniach i krokach oraz rozwija liczby mieszane i ułamki okresowe wewnątrz wyrażeń arytmetycznych.

- [ ] **Step 1: Dopisz failing testy do `test/math-calculus.js`, `test/math-steps.js` i `test/smoke-node.js`**

Asercje:
- `pochodna rzędu 3 z x^4` → `f‴(x) = 24x`; `d^3/dx^3 x^4` → `f‴(x) = 24x`; `d^4/dx^4 sin(x)` → `f⁽⁴⁾(x) = sin(x)`; `pochodna rzędu 3 z x^4 w x=2` → `48`; `d^7/dx^7 x^8` → nie liczy (limit bezpieczeństwa 6).
- `log_(1/2)(8)` → `-3`; `log_(0,5)(4)` → `-2`; `compileGraphExpression('log_x(9)')(3)` → `2`; `pochodna log_(1/2)(x)` zgadza się liczbowo z `1 / (x * ln(0.5))`.
- `1 2/3 + 1/3` → `2`; `1 2/3 − 1/3` → `4/3` (lub `1.3333333333...`); `0.(3) + 1/3` → `2/3`; `0,1(6) + 5/6` → `1`; `C(5;2) + C(5;3)` → `20`; `2 * C(5;2)` → `20`.

- [ ] **Step 2: Uruchom testy i potwierdź porażkę**

Run: `node test/math-calculus.js && node test/math-steps.js && node test/smoke-node.js`
Expected: FAIL na nowych przypadkach.

- [ ] **Step 3: Zaimplementuj pochodną `n`-tego rzędu w `js/math-calculus.js` i rysunek w `js/expr-to-latex.js`**

1. W `detectRaw` (`js/math-calculus.js:946-979`):
   - Rozpoznaj `^d\^(\d+)\/d([a-z])\^\1\s+(.+)$` (oraz wariant z nawiasem `d^3/dx^3 (x^4)`), zwracając `{ kind: 'd', src, v, order }` dla `1 <= order <= 6`.
   - Rozpoznaj `trzecia|czwarta|piata|szosta` oraz `pochodna rzedu (\d+) (?:z )?...` (także z `po t` i `w x=a`).
2. W `derivative(e, v, d)` (`js/math-calculus.js:1015-1034`):
   - Zastąp `if (d.order === 2)` pętlą `for (var k = 2; k <= order; k++)` z helperem `derivMark(k)` (`['', '′', '″', '‴', '⁽⁴⁾', '⁽⁵⁾', '⁽⁶⁾'][k]`) i czytelnymi etykietami kroków („Pierwsza pochodna”, „Druga pochodna”, „Trzecia pochodna”, „Pochodna rzędu k”).
3. W `js/expr-to-latex.js`: dodaj rysowanie `d^n/dx^n ...` i `pochodna rzędu n z ...` jako `\frac{d^{n}}{dx^{n}}\left(...\right)` (obsługując również `□` z `slotTokens`).

- [ ] **Step 4: Zaimplementuj `log_□(□)` z dowolną podstawą oraz mieszane, `0.(3)` i `C(n;k)` w wyrażeniach**

1. W `js/numeric-eval.js`:
   - Zastąp prosty regex `log_?(\d+(?:\.\d+)?)\(` (linia 165) małym parserem zbalansowanym `rewriteLogBase(expr)`: obsługuje `log_2(...)`, `log_0.5(...)`, `log_(1/2)(...)`, `log_x(...)` → `logb(<base>; <arg>)` (z warunkiem `base > 0 && base !== 1` w `evaluateFunction`).
   - Rozszerz `compileGraphExpression` o rozwijanie okresowych `0.(3)` / `0.1(6)` (funkcja `expandPeriodicDecimals`) oraz kombinatoryki `C(n;k)`, `V(n;k)`, `P(n)` jako funkcji numerycznych (z dokładnym obliczaniem dla liczb całkowitych `0 <= k <= n <= 170`).
2. W `js/smart-parser.js:2540`: rozszerz regex liczb mieszanych o `−`, `÷`, `·` (`(^|[\s(+\-−*×·÷])(\d+) (\d+)\/(\d+)(?![\d.,\/])`) i dodaj pre-normalizację okresowych `0.(3)` w wyrażeniach (zachowując osobną ścieżkę dla samego „zamień `0.(3)` na ułamek”, żeby kroki zamiany dalej działały bez zmian!).
3. W `js/math-steps.js`: w `tokenize` (linia 138) rozszerz `log_` o ułamki i dziesiętne `log_\((\d+)\/(\d+)\)` oraz `log_(\d+[.,]\d+)` (zapisując `base` jako dokładny ułamek `R(p, q)` zamiast samego stringa całkowitego; zaktualizuj `show`, `evalNum`, `math-calculus.js` `logb` i `math-limits.js` `logb`, aby przyjmowały zarówno string całkowity jak i `R(p, q)`). Dodaj helper rozwijający liczby mieszane i ułamki okresowe w wyrażeniach arytmetycznych przed tokenizacją (tylko poza komendą „zamień na ułamek”).

- [ ] **Step 5: Uruchom testy i SymPy check kroków**

Run: `node test/math-calculus.js && node test/math-steps.js && node test/smoke-node.js && node test/expr-to-latex.js && npm run check:steps`
Expected: wszystkie zestawy PASS i SymPy potwierdza każde `=` w nowych krokach pochodnych wyższych rzędów i logarytmów.

- [ ] **Step 6: Commit**

```bash
git add js/math-calculus.js js/numeric-eval.js js/math-steps.js js/smart-parser.js js/expr-to-latex.js test/math-calculus.js test/math-steps.js test/smoke-node.js
git commit -m "feat(silnik): pochodna n-tego rzędu, dowolna podstawa log i wyrażenia złożone"
```

---

### Task 3: Nowy układ 4 zakładek w `js/formula-keys.js`, `□^□`, `shouldAutoReturn` i kasowanie `1/□`

**Files:**
- Modify: `js/formula-keys.js:15-330, 665-935`
- Test: `test/formula-keys.js`

**Interfaces:**
- Consumes: funkcje silnika z Zadań 1–2 (`sign`, 11 funkcji tryg./hiperb., `pochodna rzędu □ z □`, `log_□(□)` z ułamkiem).
- Produces (eksportowane w `window.MATM0_FKEYS` / `module.exports`):
  - `TABS`: `[{ id: 'basic', label: '+ − × ÷', cols: 6 }, { id: 'fn', label: 'f(x) log', cols: 5 }, { id: 'trig', label: 'sin cos', cols: 7, scroll: true }, { id: 'calc', label: 'lim ∫', cols: 5 }]`.
  - `PAGES.basic` (24 klawisze, 6×4): `POW` ma `label: '□^□'` (nie `□ⁿ`), `ROOT` ma alt `label: '^□√□'` (nie `ⁿ√□`), `INEQ` (`>`) ma alts `<, ≤, ≥, ≠`, `PI` ma alts `π/2, π/3, π/4, π/6` (`e` przeniesione na `fn` K1 W3 bez powtórek!).
  - `PAGES.fn` (20 klawiszy, 5×4 — układ kolumnowy, wiersz po wierszu):
    - W1: `|□|`, `log₁₀`, `rozwiąż` (`uprość`, `rozłóż`), `C(n;k)` (`V(n;k)`, `P(n)`), `min` (`max`, `suma`)
    - W2: `□_□` (`a₁`), `log₂`, `układ` (`;`), `NWD` (`NWW`), `średnia` (`mediana`, `odchylenie`/`σ`, `wariancja`/`σ²`)
    - W3: `e`, `log_□`, `f(x)=0` (`f(a)`), `dzielniki` (`pierwsza`), `zaokr.` (`floor`, `ceil`)
    - W4: `sgn` (`sign(□)`), `ln`, `Δ` (`wierzchołek`, `kanoniczna`), `BIN` (`HEX`, `DEC`), `=` (`EQ_PLAIN`)
  - `PAGES.trig` (28 klawiszy, 7×4 — macierz przewijana poziomo z polskimi nazwami, wiersz po wierszu):
    - W1: `rad` (`° → rad`, `rad → °`), `sin` (alt `sin²`, hint `²`), `cos` (alt `cos²`, hint `²`), `tg` (alt `tg²`, hint `²`), `ctg`, `sec`, `cosec`
    - W2: `°`, `arcsin`, `arccos`, `arctg`, `arcctg`, `arcsec`, `arccosec`
    - W3: `□°□′` (alt `′`), `sinh`, `cosh`, `tgh`, `ctgh`, `sech`, `csch`
    - W4: `□°□′□″` (alt `″`), `arsinh`, `arcosh`, `artgh`, `arctgh`, `arsech`, `arcsch`
  - `PAGES.calc` (20 klawiszy, 5×4 — układ kolumnowy, wiersz po wierszu):
    - W1: `lim_{□→□}` (`lim x→□ □`, alts: `lim n→∞`, `lim x→0`, `lim x→∞`, `lim x→−∞`), `d/dx □` (`pochodna □`, alts: `d/d□ □`, `(□)′`), `∫ □ dx` (`całka □`), `styczna`, `aₙ=` (alt `aₙ`)
    - W2: `lim_{□→□⁺}` (`lim x→□+ □`, alt `lim x→0⁺` hint `0⁺`), `d²/dx² □` (`pochodna druga □`), `∫_□^□` (`całka □ od □ do □`), `pole pod`, `ciąg`
    - W3: `lim_{□→□⁻}` (`lim x→□- □`, alt `lim x→0⁻` hint `0⁻`), `d^□/dx^□ □` (`pochodna rzędu □ z □`), `Σ` (alt `Σ 1..n` hint `1…n`), `pole między`, `GAP`
    - W4: `∞` (alt `−∞`), `f′(a)`, `dx`, `→` (alt `⇌`), `=` (`EQ_PLAIN`)
  - `ABC_VARS`: `['a','b','c','d','e','f','g','h','i','j','k','l','m','n','o','p','q','r','s','t','u','v','w','x','y','z','φ','θ']` (28 przycisków do podręcznej palety pod przytrzymaniem `abc`).
  - `shouldAutoReturn(tabId, key): boolean` — zwraca `true`, gdy `tabId !== 'basic'`, `!key.act`, `!key.util`, `!key.steps` oraz `key.tpl != null || key.smart != null` (czyli wszystkie szablony z `□` wracają na `basic`, a pojedyncze dopiski `°`, `′`, `″`, `rad`, `dx`, `→`, `⇌`, `∞`, `−∞`, `e`, `a₁`, `aₙ`, `;` zostają na karcie, żeby dało się je swobodnie łączyć; wyjątek: `e` jako samodzielna stała z `fn` może wracać `autoReturn: true`, dopiski `stay: true`).
  - `smartBackspace('(1)/(□)', 5, 6)` (kursor na zaznaczonym lub za pustym `□` w mianowniku, gdy licznik jest niepusty): cofa kursor na koniec licznika `(1|)/(□)` (`selStart: 2, selEnd: 2`) zamiast kasować `/(□)` i rozbijać ułamek. Dopiero pusty licznik `(□)/(□)` znika atomowo jednym `⌫`.

- [ ] **Step 1: Zaktualizuj i dopisz failing testy w `test/formula-keys.js`**

1. Zaktualizuj oczekiwane rozmiary zakładek (`EXPECTED_COUNTS`: `{ basic: 24, fn: 20, trig: 28, calc: 20 }`, `TABS` cols `[6, 5, 7, 5]`, `trig` bez `=` bo ma `scroll: true` i wszystkie funkcje auto-wracają na `basic`).
2. Zamień referencje `'□ⁿ'` → `'□^□'` i dopisz wszystkie nowe wpisy do `SAMPLE` (`≠`, `sign(□)`, `□°□′`, `□°□′□″`, `ctgh(□)`, `sech(□)`, `csch(□)`, `arcsec(□)`, `arccosec(□)`, `arsinh(□)`, `arcosh(□)`, `artgh(□)`, `arctgh(□)`, `arsech(□)`, `arcsch(□)`, `pochodna rzędu □ z □`).
3. Dopisz testy dla `K.shouldAutoReturn(tabId, key)`:
   - `trig/sin`, `fn/log_□`, `calc/d/dx □`, `trig/□°□′` → `true`
   - `trig/°`, `trig/rad`, `calc/dx`, `calc/→`, `calc/∞`, `fn/=` → `false`
   - `basic/√□` → `false` (już na `basic`)
4. Dopisz testy dla `K.smartBackspace`:
   - `smartBackspace('(1)/(□)', 5, 6)` → `{ value: '(1)/(□)', selStart: 2, selEnd: 2 }` (cofa do licznika, nie rozbija ułamka!)
   - `smartBackspace('(□)/(□)', 1, 2)` → `{ value: '', selStart: 0, selEnd: 0 }`
   - `smartBackspace('pochodna rzędu □ z □', 15, 16)` → `{ value: '', selStart: 0, selEnd: 0 }`
   - `smartBackspace('sign(□)', 5, 6)` → `{ value: '', selStart: 0, selEnd: 0 }`
   - `smartBackspace('□°□′', 0, 1)` → `{ value: '', selStart: 0, selEnd: 0 }`
   - `smartBackspace('arsinh(□)', 7, 8)` → `{ value: '', selStart: 0, selEnd: 0 }`
5. Dopisz testy `ABC_VARS` (28 elementów, same pojedyncze znaki).

- [ ] **Step 2: Uruchom `node test/formula-keys.js` i potwierdź porażkę**

Run: `node test/formula-keys.js`
Expected: FAIL na zmienionych rozmiarach, brakującym `shouldAutoReturn`, etykiecie `□^□` i zachowaniu `1/□`.

- [ ] **Step 3: Zaimplementuj nowy układ, `shouldAutoReturn`, `ABC_VARS` i `smartBackspace` w `js/formula-keys.js`**

1. Zaktualizuj `TABS`, `POW` (`label: '□^□'`), `ROOT` (alt `^□√□`), `INEQ` (`≠`), `PI` (bez `e`), oraz `PAGES.fn`, `PAGES.trig`, `PAGES.calc` dokładnie wg tabeli w sekcji Interfaces (z zachowaniem `cornerHint`: na `sin`/`cos`/`tg` `hint: '²'`).
2. Dodaj `ABC_VARS` oraz `shouldAutoReturn(tabId, key)` i wyeksportuj je w API modułu.
3. Zaktualizuj `EMPTY_TPL_RES` (dodaj `/pochodna rzędu □ z □/g`, `/□°□′□″/g`, `/□°□′/g` oraz nowe nazwy funkcji `sign|sgn|ctgh|sech|csch|arcsec|arccosec|arsinh|arcosh|artgh|arctgh|arsech|arcsch`), `_isInvisibleClose` (te same nazwy funkcji), `incompleteHint` (podpowiedź „Wpisz rząd pochodnej” dla `pochodna rzędu □`).
4. W `smartBackspace` (przed pętlą `EMPTY_TPL_RES`): wykryj przypadek pustego mianownika `(X)/(□)` gdzie `X` nie jest samym `□` i `slotIdx` stoi na `□` mianownika → zwróć `{ value: v, selStart: numCloseIdx, selEnd: numCloseIdx }` (kursor na końcu licznika przed `)`), zamiast usuwać `/(□)`. Zachowaj obsługę `(□)/(2)` (usunięcie licznika albo cofnięcie — sprawdź istniejące testy w `test/formula-keys.js`, żeby nie zepsuć żadnej zamierzonej asercji!).

- [ ] **Step 4: Uruchom testy klawiatury i modelu**

Run: `node test/formula-keys.js && node test/formula-model.js && npm run check`
Expected: PASS (0 błędów, zero duplikatów, 100% klawiszy policzonych przez silnik).

- [ ] **Step 5: Commit**

```bash
git add js/formula-keys.js test/formula-keys.js
git commit -m "feat(klawiatura): układ kolumnowy Photomath, etykieta □^□, auto-powrót i ⌫ w 1/□"
```

---

### Task 4: Graficzne etykiety klawiszy (kropkowane `□`, piętrowe symbole), poziome przewijanie `trig` i auto-powrót w `app.js` / `styles.css`

**Files:**
- Modify: `app.js:1605-1635, 2180-2225, 2420-2505`
- Modify: `styles.css:6400-6538`

**Interfaces:**
- Consumes: `MATM0_FKEYS.TABS` (`scroll: true`, `cols: 7`), `MATM0_FKEYS.shouldAutoReturn(tabId, key)`
- Produces:
  - `_fkSetLabel(el, text)` renderuje spójne graficzne klawisze z kropkowanym slotem `.fk-slot` (zachowującym tekst `□` w niewidocznym `<span class="fk-slot-ch">□</span>` dla czytników ekranu i testów!), piętrowe ułamki/pochodne `.fk-frac` (`□/□`, `d/dx □`, `d²/dx² □`, `d^□/dx^□ □`), indeksy górne `.fk-sup` (`□^□`, `□²`, `□³`, `e^□`, `sin²`, `cos²`, `tg²`), pierwiastki `.fk-root` (`√□`, `∛□`, `∜□`, `^□√□`), granice piętrowe `.fk-lim` (`lim_{□→□}`, `lim_{□→□⁺}`, `lim_{□→□⁻}`), całkę oznaczoną `.fk-int` (`∫_□^□`).
  - `.calc-kb-page--scroll` (karta `trig`): poziome przewijanie na wąskich ekranach (`grid-template-columns: repeat(7, minmax(64px, 1fr))`, `overflow-x: auto`, `overscroll-behavior-x: contain`, `touch-action: pan-x`, ukryty pasek przewijania + subtelny fade na prawej krawędzi z `js/scroll-fade.js` lub CSS maską).
  - Ochrona gestu przewijania w `app.js`: w `_fkPointerDown` na karcie `.calc-kb-page--scroll` zapisujemy `startX`/`startY`, a dla przycisków bez opóźnienia przytrzymania realizujemy akcję w `pointerup` jeśli `Math.abs(dx) < 8 && Math.abs(dy) < 8` (żeby przewijanie `trig` palcem w bok NIGDY nie wpisywało przypadkowego `cos`/`tg`!).
  - Auto-powrót w `_fkDo`: jeśli `_fkPage === 'wzory'` i `FK.shouldAutoReturn(_fkTab, k)` jest `true`, po wstawieniu wywołuje `_renderFkTabKeys('basic')` (z istniejącą płynną animacją pigułki `clip-path`).

- [ ] **Step 1: Rozbuduj `_fkSetLabel(el, text)` w `app.js:2180-2205` i dodaj style klawiszy w `styles.css`**

1. W `_fkSetLabel`: napisz mały helper `_fkSlotNode()` tworzący `<span class="fk-slot"><span class="fk-slot-ch">□</span></span>` oraz `_fkInline(str)` zamieniający każdy znak `□` w tekście na `_fkSlotNode()`.
2. Obsłuż wzorce etykiet w kolejności od najbardziej złożonych:
   - `lim_{...}` → piętrowy `.fk-lim` (`lim` nad dolnym wierszem z `□→□` / `□→□⁺` / `□→□⁻`)
   - `d/dx □`, `d²/dx² □`, `d^□/dx^□ □` → `.fk-frac` (licznik `d` / `d²` / `d^□`, kreska, mianownik `dx` / `dx²` / `dx^□`) + obok kropkowany slot `□`
   - `∫_□^□` → `.fk-op-stack` (całka `∫` z dolnym i górnym kropkowanym slotem `□`)
   - `□/□`, `□ □/□`, `1/□` → `.fk-frac` (z kropkowanymi slotami; przy `□ □/□` całość obok ułamka)
   - `^□√□` i `[√∛∜]...` → `.fk-root` z `.fk-root-idx` (dla `^□√□` w środku `.fk-slot`!)
   - `X^Y` (`□^□`, `e^□`, `□²`, `□³`) → baza + `<span class="fk-sup">...</span>`
   - `X_Y` (`□_□`, `log_□`, `a_n`) → baza + `<span class="fk-sub">...</span>`
   - pozostałe etykiety z `□` (`(□)`, `|□|`, `□°□′`, `□°□′□″`, `∫ □ dx`) → `_fkInline(text)`.
3. W `styles.css` (w okolicy linii 6494–6515): dodaj style `.fk-slot`, `.fk-slot-ch`, `.fk-sup`, `.fk-frac`, `.fk-frac-bar`, `.fk-lim`, `.fk-op-stack` — lekkie, czytelne na jasnym i ciemnym motywie (`currentColor` + `opacity` bez twardych kolorów hex), bez zwiększania wysokości przycisku.

- [ ] **Step 2: Dodaj poziome przewijanie karty `trig` i ochronę scroll-vs-tap**

1. W `_buildWzoryKeys` (`app.js:2425-2450`): gdy `t.scroll` jest `true`, nadaj stronie klasę `calc-kb-page--scroll` i `calc-kb-page--cols-7` (wewnętrzny wrapper grid `repeat(7, minmax(64px, 1fr))` dla 4 wierszy, żeby w 390 px było widać ~5,5 kolumny dokładnie jak w Photomacie, a na iPadzie/desktopie ≥ 520 px wszystkie 7 kolumn mieściło się równo bez przewijania).
2. W `styles.css`: skonfiguruj `.calc-kb-page--scroll` (`overflow-x: auto; overflow-y: hidden; overscroll-behavior-x: contain; touch-action: pan-x; scrollbar-width: none;`) oraz subtelny prawy wskaźnik przycięcia, gdy jest treść do przewinięcia (istniejący `MATM0_SCROLL_FADE` lub `mask-image`).
3. W `app.js` (`_fkPointerDown` / `_fkPointerMove` / `_fkPointerUp`): gdy kliknięty klawisz leży wewnątrz `.calc-kb-page--scroll`, nie uruchamiaj `_fkDo(k)` w `pointerdown` — odrocz do `pointerup` i sprawdź, czy przesunięcie `|dx| < 8 && |dy| < 8` (oraz jeśli otworzył się dymek wariantów dla `sin`/`cos`/`tg`, obsłuż normalnie przesunięcie po dymku). Na pozostałych (nieprzewijanych) kartach zachowaj natychmiastowy `pointerdown` dla zerowego opóźnienia!

- [ ] **Step 3: Podepnij auto-powrót na zakładkę 1 w `_fkDo`**

W `app.js:2455-2502` (`_fkDo`): zapamiętaj `var fromTab = _fkTab;` na początku funkcji; na końcu (po `liveEval()`), jeśli `_fkPage === 'wzory' && fromTab !== 'basic' && FK.shouldAutoReturn(fromTab, k)`, wywołaj `_renderFkTabKeys('basic')`. Upewnij się, że przy wyborze wariantu z dymku (np. `sin²` pod `sin` lub `lim n→∞` pod `lim_{□→□}`) również działa `FK.shouldAutoReturn(fromTab, choice)`.

- [ ] **Step 4: Zaktualizuj smoke-testy w `app.js` (`window.__matm0.runCalcSmokeTests`) i uruchom testy Node**

Dopisz smoke-testy dla `sign(-3)`, `ctgh(1)`, `arsinh(0)`, `d^3/dx^3 x^4`, `log_(1/2)(8)` w `app.js`.
Run: `npm test && npm run check && npm run lint`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add app.js styles.css
git commit -m "feat(klawiatura): graficzne klawisze z kropkowanym □, przewijana karta trig i auto-powrót"
```

---

### Task 5: Przytrzymanie `abc` → podręczna paleta zmiennych `a–z` + kontrast aktywnego pola przy pustych `□`

**Files:**
- Modify: `app.js:1595-1625, 2056-2085, 2560-2615, 6250-6280`
- Modify: `styles.css:6538-6595`

**Interfaces:**
- Consumes: `MATM0_FKEYS.ABC_VARS`
- Produces:
  - Przytrzymanie `abc` (`FK_HOLD_MS = 360 ms`) otwiera pływającą paletę `.calc-abc-pop` (siatka 7×4 = 28 przycisków `a–z`, `φ`, `θ`, min. target dotykowy `40×40 px`, animacja origin-aware `scale(0.95) -> 1`, `140 ms`, `ease-out`). Stuknięcie litery wstawia ją przez `_fkDo({ label: ch, ins: ch, fresh: true })`, zamyka paletę i wraca na zakładkę 1.
  - Krótkie stuknięcie `abc` (< 360 ms) zachowuje dotychczasową ścieżkę synchronicznego `click` → `_fkFocusText({ force: true })` (pełna zgodność z iOS Safari); po otwarciu `.calc-abc-pop` ustawiana jest jednorazowa flaga `_fkAbcSuppressClick = true`, która blokuje pojedynczy `click` po puszczeniu palca.
  - Na `#calcFormula` ustawiana jest klasa `.has-empty-slot`, gdy w polu znajduje się co najmniej jeden znak `□` — delikatnie przygasza nieaktywne znaki (`opacity: 0.58`), podczas gdy `.is-active-scope` i `.calc-slot--active` mają pełną nieprzezroczystość (`opacity: 1`), na wzór prowadzenia oka w Photomacie.

- [ ] **Step 1: Dodaj obsługę przytrzymania `abc` i palety `.calc-abc-pop` w `app.js`**

1. W `_buildWzoryKeys` (`app.js:2379-2398`): przycisk `abc` dostaje subtelną kropkę `.has-alt-dot` oraz rozszerzone `aria-label`: `'Klawiatura tekstowa (pisz po polsku); przytrzymaj: szybka paleta liter a–z'`.
2. W `_fkUtilDown` (`app.js:2056-2070`): dla `id === 'abc'` uruchom timer `FK_HOLD_MS` (`_fkAbcTimer`). Jeśli przed upływem `360 ms` przyjdzie `pointerup` / `click`: anuluj timer i pozwól normalnie na synchroniczne `_fkFocusText({ force: true })` w `click` (iOS Safari!). Jeśli timer odpali (użytkownik przytrzymał `abc`): ustaw `_fkAbcSuppressClick = true`, cofnij `inputmode` na `'none'`, wywołaj `hapticTap(10)` i otwórz `_fkOpenAbcSheet(utilBtn)`.
3. W `_fkOpenAbcSheet(anchorBtn)`: utwórz `.calc-abc-pop` na `document.body` (`role="dialog"`, `aria-label="Paleta zmiennych a–z"`), wypozycjonowaną nad paskiem narzędzi (`--pop-origin` od przycisku `abc`), ze słuchaczami `click` na literach (wstawienie + zamknięcie + powrót na `basic`), kliknięciem poza paletą oraz `Escape` (wspólne z `_fkClosePop()`).

- [ ] **Step 2: Dodaj kontrast aktywnego pola przy pustych `□` w `app.js` i `styles.css`**

1. W `app.js` (w miejscu wywołania `_calcMarkScope` / `updateCalcFormula` około linii 6258): przełączaj `calcFormula.classList.toggle('has-empty-slot', raw.indexOf('\u25A1') >= 0)`.
2. W `styles.css`: dodaj reguły `.calc-abc-pop` (responsywna siatka `repeat(7, minmax(0, 1fr))`, min. wysokość przycisku `42 px`, `@media (hover: hover) and (pointer: fine)` na `:hover`, `prefers-reduced-motion`) oraz delikatne przygaszenie `.calc-formula.has-empty-slot` przy zachowaniu pełnego kontrastu `.is-active-scope`, `.calc-slot--active` i karetki kursora.

- [ ] **Step 3: Uruchom testy i sprawdź lint/check**

Run: `npm test && npm run check && npm run lint`
Expected: PASS.

- [ ] **Step 4: Commit**

```bash
git add app.js styles.css
git commit -m "feat(klawiatura): paleta liter pod przytrzymaniem abc i kontrast aktywnego pola □"
```

---

### Task 6: Ściąga (`index.html`), testy E2E Playwright i pełna weryfikacja wydania

**Files:**
- Modify: `index.html` (sekcja ściągi kalkulatora — przykłady `p.help-command[data-command]` dla nowych funkcji z K2)
- Modify: `test/e2e/formula-keys.spec.js`
- Modify: `test/e2e/audit-pack-3.spec.js:61-75`
- Modify: `test/e2e/audit-pack-4-qol.spec.js:24-43`
- Modify: `test/e2e/formula-drawing.spec.js:1170-1185`
- Modify (przy wydaniu, po potwierdzeniu): `version.js`, `sw.js` (przez `npm run sync-version`)

**Interfaces:**
- Consumes: całość wdrożona w Zadaniach 1–5.
- Produces: pełne pokrycie E2E (w tym wszystkie 5 punktów z `Review Focus`) i zielony pełny zestaw testów `npm test`, `npm run check`, `npm run lint`, `npm run check:steps`, `npm run test:e2e`.

- [ ] **Step 1: Zaktualizuj ściągę w `index.html` i zweryfikuj `test/help-examples.js`**

Dodaj konkretne przykłady `p.help-command[data-command]` w odpowiednich grupach ściągi kalkulatora: `sign(-7)`, `arsinh(0)`, `pochodna rzędu 3 z x^4`, `log_(1/2)(8)` — każdy z prawdziwym wynikiem.
Run: `node test/help-examples.js`
Expected: PASS.

- [ ] **Step 2: Zaktualizuj istniejące testy E2E i dopisz nowe testy dla K1 + K2**

1. Zaktualizuj etykietę `□ⁿ` → `□^□` w `test/e2e/audit-pack-3.spec.js:65`, `test/e2e/formula-drawing.spec.js:1177` oraz `test/e2e/formula-keys.spec.js:109`.
2. W `test/e2e/audit-pack-4-qol.spec.js:24-42`: zweryfikuj stałe `=` na `basic`, `fn`, `calc` oraz na `trig` sprawdź, że wybór funkcji (`sin`) automatycznie wraca na `basic` z widocznym `=`.
3. W `test/e2e/formula-keys.spec.js` dopisz testy E2E pokrywające `Review Focus`:
   - Auto-powrót na `basic` po kliknięciu `sin` (z `trig`), `log_□` (z `fn`), `d/dx □` (z `calc`); brak auto-powrotu po `°`, `rad`, `dx`, `∞`.
   - Poziome przewijanie karty `trig` na viewport `390×844` odsłania kolumny `sec` i `cosec` (oraz `arsinh..arcsch`), a `document.documentElement.scrollWidth <= innerWidth` pozostaje `true`; przeciągnięcie poziome na `trig` nie wpisuje przypadkowego klawisza.
   - Przytrzymanie `abc` otwiera paletę `.calc-abc-pop`, kliknięcie `m` wstawia `m` i zamyka paletę; krótkie kliknięcie `abc` nadal ustawia `inputmode="text"` i fokusuje `#calcExpr`.
   - Kasowanie `⌫` na `(1)/(□)` cofa kursor do licznika `(1|)/(□)` bez rozbijania ułamka.
   - Wpisanie z klawiatury `sgn(-5)` → `−1` oraz `d^3/dx^3 x^4` → `f‴(x) = 24x`.

- [ ] **Step 3: Uruchom pełny zestaw weryfikacji**

Run:
```bash
npm test
npm run check
npm run lint
npm run check:steps
npm run test:e2e
```
Expected: 100% PASS we wszystkich 5 komendach (zero regresji).

- [ ] **Step 4: Commit**

```bash
git add index.html test/e2e/formula-keys.spec.js test/e2e/audit-pack-3.spec.js test/e2e/audit-pack-4-qol.spec.js test/e2e/formula-drawing.spec.js
git commit -m "test(klawiatura): ściąga i testy E2E dla układu K1 + K2"
```

- [ ] **Step 5: Podbicie wersji przy wydaniu (dopiero po sprawdzeniu `git log -3`)**

Sprawdź `git log -3`, podbij `APP_VERSION` w `version.js` (większy etap → okrągła końcówka `…0` lub `…5`), uruchom `npm run test:predeploy` (`sync-version` + pełne testy) i zatwierdź commit wydaniowy.

---

## Self-Review (checklist)

1. **Pokrycie specyfikacji:**
   - Auto-powrót na zakładkę 1 z wyjątkami (`°`, `′`, `″`, `rad`, `dx`, `→`, `⇌`, `∞`, `−∞`) → Zadanie 3 + 4.
   - Klawisz `□^□` zamiast `□ⁿ` i `^□√□` zamiast `ⁿ√□` → Zadanie 3 + 4.
   - Układ kolumnowy kart 2, 3, 4 + etykiety matematyczne z kropkowanymi polami `□` + polskie `tg`/`ctg`/`ctgh`/`cosec` → Zadanie 3 + 4.
   - Poziome przewijanie 7×4 karty `trig` jak w Photomacie → Zadanie 3 + 4.
   - Przytrzymanie `abc` → paleta zmiennych `a–z` (tap bez zmian dla języka naturalnego po polsku) → Zadanie 3 + 5.
   - Kasowanie `⌫` w `1/□` cofające do licznika + kontrast aktywnego pola przy pustych `□` → Zadanie 3 + 5.
   - Szybkie braki silnika (K2): `sign`, 11 funkcji tryg./hiperb., pochodna `n`-tego rzędu, dowolna podstawa `log_□`, liczby mieszane / `0.(3)` / `C(n;k)` w wyrażeniach → Zadanie 1 + 2.
   - Funkcje spoza K2 (macierze, wyznaczniki, zespolone, ODE, `f(x,y)`) zostają wyłącznie w backlogu specyfikacji i nie trafiają na klawiaturę → zachowane.
2. **Spójność nazw i typów:** `shouldAutoReturn(tabId, key)`, `ABC_VARS`, `□^□`, `^□√□`, `calc-kb-page--scroll`, `calc-abc-pop`, `has-empty-slot` są spójne między Zadaniami 3, 4, 5 i 6.
3. **Review Focus:** każdy z 5 scenariuszy ryzyka ma konkretny test przypięty do swojego zadania.
4. **Drobna uwaga do potwierdzenia przy przeglądzie planu:** na przewijanej karcie `trig` (7×4 = 28 funkcji) nie ma przycisku `=`, bo każde stuknięcie funkcji trygonometrycznej od razu wraca na `basic` (gdzie `=` jest pod kciukiem) — jeśli wolisz mimo wszystko widzieć `=` też na `trig`, możemy go przypiąć lub zmieścić kosztem jednego z wariantów.
