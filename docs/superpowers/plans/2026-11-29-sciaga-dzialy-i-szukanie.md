# Ściąga — działy i szukanie — plan

> Wykonanie: natywnie (Mateusz: „go dalej”), przegląd całości na końcu.

**Cel:** chipy działów + karty startowe + nowe szukanie w szufladzie ściągi; test przykładów.
**Architektura:** mechanizm działa na DOM (`.help-section > section` z `h4`), więc obsługuje i ściągi
z danych (`command-definitions.js`), i ściągę notatnika z `index.html` bez przenoszenia tekstu
(odstępstwo od specu: mniejsza zmiana, ten sam efekt — „jeden kod dla czterech”).
**Spec:** `docs/superpowers/specs/2026-11-29-sciaga-dzialy-i-szukanie-design.md`.

## Ograniczenia
- Bez bibliotek; klik w przykład jak dziś (przez delegację, bo karty startowe to kopie wierszy).
- Chipy ≥ 44 px przy pointer: coarse; pasek chipów w `touch-hscroll.spec.js`.

## Na co patrzeć w przeglądzie
- Zakładka „komenda” (inżynieria + wykresy): jeden pasek chipów, dwie „Legendy symboli” rozróżnione.
- Zamknięcie szuflady czyści szukanie i wraca do „Start”.
- Widok kroków (`#stepsView`) w tej samej szufladzie — chipy i szukanie schowane.
- Podświetlenie trafień nie psuje HTML wiersza (`<code>`, `<kbd>`).
- „ł” bez ogonka: „zl” → „zł”.

### Zadanie 1: dane
- `command-definitions.js`: `group` przy sekcjach kalkulatora (tabela ze specu), `legend: true` przy
  „Legenda symboli”, `featured: true` przy 2–3 wierszach na dział, `keywords` przy oczywistych wierszach.
- Test Node `test/help-examples.js`: każdy `command` kalkulatora liczy się; `yields` będące wartością = wynik;
  wyjątki (DESKA, ans, 3× waluty) z powodem.

### Zadanie 2: widok
- `app.js` `renderCommandHelpDefinitions`: `data-group` na `section`, legenda do `<details class="help-legend">`,
  karty `.help-start` (kalkulator). Pasek `.help-chips` pod `.help-search`, budowany w `openCommandHelp`
  z widocznych sekcji. `_helpView` = 'start' | klucz działu. Delegacja kliknięć `.help-command`.

### Zadanie 3: szukanie
- `helpFoldText(s)` (małe, bez ogonków, ł→l) i `helpQueryMatch(hay, tokens)` (każde słowo od początku
  wyrazu). `applyHelpFilter()` — wiersze, sekcje, chipy z liczbami, „Nic nie ma — spróbuj: …”,
  podświetlenie po węzłach tekstu. Testy Node dla obu funkcji (eksport w `__matm0`).
- e2e `test/e2e/help-sections.spec.js`: chipy, karta „Wszystkie”, szukanie „netto vat”, „zl”, pusto.

### Zadanie 4: wydanie
- wersja +1, sync, predeploy, commit, push.
