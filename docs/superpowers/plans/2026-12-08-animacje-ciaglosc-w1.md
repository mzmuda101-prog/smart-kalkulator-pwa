# Animacje: ciągłość, wydanie 1 (ekran „Licz”) — plan

> **STATUS: WDROŻONE (v1.08.20; rozwinięte w v1.08.25–v1.09.55)**

> **For agentic workers:** REQUIRED SUB-SKILL: superpowers:executing-plans (Mateusz: „zaczynaj”, wykonanie w tej sesji). Kroki `- [ ]`.

**Goal:** ekran „Licz” bez teleportów: pole wzoru nie skacze tekst↔rysunek, wynik nie mruga „—”, napisy zmieniają się jak NumberFlow.
**Architecture:** wspólne mechanizmy: okienko-duch □ w rysunku, przygaszony wynik w `liveEval`, moduł `js/text-flow.js`
(zostające litery dojeżdżają FLIP-em, znikające gasną, nowe wchodzą), wejścia w CSS; bramka e2e z wykrywaczem teleportów.
**Tech Stack:** czysty JS (bez budowania), WAAPI, CSS `@starting-style`/animacje, Playwright.
**Spec:** `docs/superpowers/specs/2026-12-08-animacje-ciaglosc-design.md`

## Global Constraints
- Czas 150–250 ms; krzywe z repo: `--ease-out` = `cubic-bezier(0.23, 1, 0.32, 1)`, FLIP liter = `_NF_EASE` / `_nfMs(el)`.
- `prefers-reduced-motion: reduce`: bez przesunięć (FLIP, duchy, translate) — tylko przygaśnięcie.
- `calcResult.textContent` zawsze = dokładnie wyświetlany tekst (kopiowanie, fit) — duchy bez tekstu (`data-ghost` + `::before`).
- Nowe pliki z `// @ts-check`; nowy skrypt w `index.html` (defer, `?v=`) i w `sw.js`.
- Bez emoji, hover tylko w `@media (hover: hover)`.

## Review Focus
1. Szybkie pisanie (co 30–60 ms) — przerwane FLIP-y/duchy nie zostają w DOM ani nie przesuwają liter na stałe.
2. Przygaszony wynik a „=” / kopiowanie / stuknięcie „Kroki” — nie wolno użyć starego wyniku jako aktualnego.
3. Duch □ a kursor w rysunku (stuknięcie w rysunek, ⌫ za operatorem) — kursor nie ląduje za okienkiem.
4. Długi wynik tekstowy (> 60 znaków, 2 wiersze) — stara ścieżka bez zmian.
5. Tryb „Zdanie” (`body.calc-sentence`) i szeroki ekran ≥ 1024 — nic się nie psuje.

---

### Task 1: Bramka — test e2e ciągłości (najpierw czerwony)
**Files:** Create `test/e2e/anim-continuity.spec.js`, `test/e2e/teleport-detector.js`
- [ ] `teleport-detector.js`: `installDetector(page, hosts: string[])` → co klatkę dla każdego hosta: tekst, widoczność
  (`checkVisibility({opacityProperty:true})`), pozycja; zdarzenia `text` / `appear` / `jump` (> 3 px) tylko gdy w poddrzewie
  ani przodkach hosta nie ma biegnącej animacji (`document.getAnimations()`); `readEvents(page)`.
- [ ] Test „rysunek nie wraca do tekstu”: `x^2-5x+6=0` znak po znaku (80 ms) → po pierwszym `.calc-display.is-drawn` stan zostaje do końca.
- [ ] Test „bez mrugania —”: `100 zł + 23% vat` (90 ms) → `#calcResult` nigdy „—”; potem ` qq` → od razu `is-stale`, po 1000 ms „—”.
- [ ] Test wykrywacza: AC po wyniku, zdanie, równanie → wynik tekstowy, rotacja podpowiedzi → zero zdarzeń dla
  `#calcResult`, `.calc-start`, `#calcPh`, `#calcExplainTip`.
- [ ] Uruchom: `npx playwright test anim-continuity --project=mobile` → FAIL (stan dzisiejszy).

### Task 2: Okienko-duch □ — rysunek nie wraca do tekstu
**Files:** Modify `app.js` (`updateCalcFormula`), `styles.css` (`.calc-slot--ghost`), Test `test/expr-to-latex.js`
- [ ] Gdy `exprToLatex(raw)` = null, poprzedni zapis był rysunkiem (`_fxLatex`) i `raw` kończy się `[+\-−*×·/÷:^=<>≤≥]` →
  rysuj `raw + '□'`, ostatnie `\htmlClass{calc-slot}{\square}` → `calc-slot calc-slot--ghost`. Bez poprzedniego rysunku — jak dziś.
- [ ] Test w `test/expr-to-latex.js`: `x^2-□`, `x^2-5x+6=□`, `x^2/□` dają LaTeX z `\square` (pilnuje, że parser przyjmuje ducha).
- [ ] CSS: duch przygaszony (`opacity: .35`), bez tła aktywnego okienka.

### Task 3: Przygaszony wynik zamiast „—”
**Files:** Modify `app.js` (`liveEval`), `styles.css`
- [ ] Stan: `_staleText` (ostatni prawdziwy wynik), `_staleField`, `_staleTimer`, `_staleExpired`. Niepusty wpis bez wyniku:
  pokaż `_staleText`, `.calc-display.is-stale`; zmiana pola = nowe 700 ms; po 700 ms bez zmiany → „—” aż do następnego wyniku.
- [ ] Przy `is-stale` nie odświeżaj `≈` ani „Rozpisz/Kroki” (zostają, przygaszone, `pointer-events: none`); kopiowanie niedostępne.
- [ ] CSS: `.is-stale` → wiersz wyniku i pigułka `opacity: .38`, przejście 180 ms `--ease-out`.

### Task 4: TextFlow — napisy jak NumberFlow
**Files:** Create `js/text-flow.js`; Modify `app.js` (`_appendAnimatedDigits`, `renderCalcResult`, `_setPlaceholderText`), `styles.css`, `index.html`, `sw.js`; Test `test/text-flow.js` (+ `scripts/run-tests.mjs`)
- **Produces:** `MATM0_TEXTFLOW.match(prev, next) → {pre, suf}`; `MATM0_TEXTFLOW.swap(el, next, {build?, ms?, ease?, beforeMutate?})`.
- [ ] Test node `match`: wspólny początek/koniec, bez nakładania (`aa`→`aaa`), puste.
- [ ] `swap`: prostokąty starych liter (Range), budowa (domyślnie span na znak; `build(parent, text, keep)` dla wyniku),
  w mikrozadaniu FLIP zostających (`data-tf-i`), jeden duch dla wyciętego środka (albo całego starego tekstu, gdy liter
  nie da się zmierzyć — `<number-flow>`), nowe litery z animacją wejścia. Reduced motion → zwykła podmiana.
- [ ] `_appendAnimatedDigits(parent, text, keep?)`: zostające bez `calc-result-new`, wszystkie z `data-tf-i`.
- [ ] `renderCalcResult` (gałąź „Uproszczenie”, 1 wiersz, ≤ 60 znaków) → `swap`; `_setPlaceholderText` → `swap`.

### Task 5: Wejścia pustego ekranu
**Files:** Modify `styles.css`
- [ ] `.calc-start` i `.calc-ph.is-visible` przy pojawieniu: przygaśnięcie + 4 px w górę, 200 ms `--ease-out`
  (animacja przy zmianie `display`), chipy z małym opóźnieniem 30 ms dla pierwszych 4.
- [ ] Wyjście pigułki „Rozpisz/Kroki”: `opacity` + `display … allow-discrete` 140 ms.

### Task 6: Wydanie
- [ ] Wykrywacz w scratchpadzie jeszcze raz (porównanie z run1/run2), `node test/smoke-node.js`, `npm run check`, `npm run lint`.
- [ ] `APP_VERSION` +1 → `npm run test:predeploy`, `npm run check:steps` (pełne testy raz).
- [ ] Commit `feat(kalkulator): …(vX)`, push.
