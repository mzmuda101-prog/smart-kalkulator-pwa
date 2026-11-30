# Interaktywność kroków — plan wykonania

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Pomocnicze wyprowadzenia w krokach zwinięte pod klikalnym fragmentem wzoru (`⟪…⟫` + linie `↳n`), przełącznik „Wszystkie szczegóły” zapamiętany; pierwsze wzorce P1–P5.

**Architecture:** Znaczniki w tekście kroku (`math`). `js/expr-to-latex.js` zamienia `⟪…⟫` na `\htmlData{detail=n}`; widok kroków w `app.js` chowa linie `↳n`, a klik/klawisz je rozwija. Silnik (`js/math-limits.js`) dopisuje znaczniki we wzorcach P1–P5.

**Tech Stack:** czysty JS, MathLive, Playwright, SymPy (bramka kroków).

**Spec:** `docs/superpowers/specs/2026-11-30-interaktywnosc-krokow-design.md`

## Global Constraints
- Znacznik fragmentu `⟪…⟫`, linia szczegółów `↳n ` (n od 1, w obrębie kroku), zaraz po linii z n-tym `⟪`.
- `⟪⟫` może zawierać `⦃⦄ ⦅⦆`, nie może zawierać `⟦⟧`.
- `STATE.settings.stepDetails`: `'collapsed'` (domyślnie) | `'expanded'`; przełącznik tylko w widoku kroków.
- Animacja rozwinięcia ~200 ms ease-out, `prefers-reduced-motion` = bez; `:hover` w `@media (hover: hover)`; cel ≥ 44 px.
- Każdą zmianę kroków: `npm run check:steps` zielone, `node test/step-coverage.js` zielone.
- Wydanie: `APP_VERSION` +1, `npm run test:predeploy` zielone, commit `feat(kalkulator): … (vX.YY.ZZ)` bez dopisków o AI, push `HEAD:main`.

## Review Focus
1. Krok z `⟪⟫`, ale bez `↳` (albo odwrotnie): nic nie ginie — test bramki w Task 2.
2. `⟪⟫` zawierające parę kolorów: rysuje się z kolorem i podkreśleniem — test w Task 1 (expr-to-latex).
3. Kliknięcie w dymek `⟦⟧` obok fragmentu nie rozwija szczegółów i odwrotnie — e2e w Task 1.
4. „Wszystkie szczegóły” zapamiętane po przeładowaniu i ponownym otwarciu kroków — e2e w Task 1.
5. Długie linie szczegółów na 360 px nie wychodzą poza kartę — e2e w Task 3.

---

### Task 1: Rysowanie i obsługa szczegółów

**Files:** Modify `js/expr-to-latex.js` (`pieceTex`: `⟪` → `\htmlData{detail=n}`, numer z kolejności w kroku), `app.js` (widok kroków: linie `↳n` w kontenerze `.steps-details[data-detail=n]` zwiniętym; klik na `[data-detail]` / przycisk czytnika; przełącznik w nagłówku kroków; `STATE.settings.stepDetails` z zapisem), `styles.css`; Test: `test/expr-to-latex.js`, `test/e2e/steps-drawing.spec.js`.

**Interfaces:** Produces: `stepToLatex(math)` dla linii z `⟪…⟫` zwraca LaTeX z `\htmlData{detail=n}{…}`; linie `↳n …` → rysowane osobno (zwinięte). Testowy krok: hook `window.__matm0.renderStepsForTest(steps)` albo zadanie z Task 3.

- [ ] Testy (czerwone): expr-to-latex — `lim n→∞ ⟪(a + b)/(a² − b²)⟫` daje `\htmlData{detail=1}`; `⟪⦃a⦄ + ⦅b⦆⟫` ma oba `htmlData`. e2e — krok z fragmentem: linie `↳1` niewidoczne; klik fragmentu → widoczne, `aria-expanded=true`; ponowny klik → zwinięte; Enter na przycisku czytnika rozwija; przełącznik „Wszystkie szczegóły” rozwija wszystkie i po przeładowaniu stoi tak samo; klik dymku ⟦⟧ nie rozwija szczegółów.
- [ ] Implementacja → zielone; animacja klatka po klatce.
- [ ] Commit `feat(kalkulator): kroki — szczegóły po kliknięciu w część wzoru`.

### Task 2: Bramki

**Files:** Create `test/step-details.js` (wpięty w `scripts/run-tests.mjs`); Modify `scripts/steps-check/*.py` (zdejmowanie `↳n ` i `⟪⟫`), `docs/superpowers/agents/slaby-uczen.md` (akapit o `↳`).

- [ ] `test/step-details.js`: dla zapytań z `scripts/steps-check/queries.js` każdy krok: liczba `⟪` = zbiór numerów `↳n`, linie `↳n` po linii z n-tym `⟪`, brak `⟦` wewnątrz `⟪⟫`.
- [ ] SymPy: przedrostek zdjęty, linie sprawdzane; `npm run check:steps` zielone.
- [ ] Commit `test(kalkulator): bramka szczegółów kroków`.

### Task 3: Wzorce P1, P4, P5 (sprzężenie, wymnażanie, trzy pierwiastki)

**Files:** Modify `js/math-limits.js` (`conjugate` — obie drogi, licznik i mianownik; `shiftExponent` — wiersze wymnażania; `threeRoots`); testy w `test/math-limits.js`, e2e 360 px.

- [ ] Testy: 4f — główna linia bez `a = …` (nazwy i łańcuch w `↳1`), `⟪` przy wyniku; 4b (różnica w liczniku) analogicznie; 6g — `⟪15n² + 13n + 2⟫` z `↳` wymnażania; 5b — liczniki jako szczegóły.
- [ ] Implementacja; `check:steps`, `step-coverage`, `step-details` zielone.
- [ ] Commit `feat(kalkulator): kroki — szczegóły sprzężenia, wymnażania i trzech pierwiastków`.

### Task 4: Wzorce P2, P3 (wartości częściowe, wyłączanie potęgi)

**Files:** Modify `js/math-limits.js` (krok „Wyrazy z n w mianowniku dążą do 0”; „Wyłączamy … przed nawias” / wiersze dzielenia).

- [ ] Testy: 1a — `→ ⟪2/5⟫` z `↳` wartości częściowych; wyłączanie — `↳` z dzieleniem wyrazów.
- [ ] Implementacja; bramki zielone. Commit.

### Task 5: Słaby uczeń + wydanie
- [ ] Zrzut zmienionych zadań, agent „słaby uczeń” (lżejszy model) równolegle z pełnymi testami; poprawki.
- [ ] Przekazanie, wersja, `test:predeploy` z automatycznym wysłaniem po zielonym.
