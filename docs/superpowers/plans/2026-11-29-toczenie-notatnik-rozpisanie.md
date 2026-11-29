# Toczenie liczb — Notatnik i rozpisanie — plan

> Wykonanie: natywnie (Mateusz: „rób”), przegląd całości na końcu.

**Cel:** chipy wyników Notatnika i kwoty rozpisania toczą się jak główny wynik.
**Architektura:** istniejący `numberFlow(el, next, markup)` (`app.js` ~854); pamięć poprzednich tekstów
po stronie wywołującego. **Spec:** `docs/superpowers/specs/2026-11-29-toczenie-notatnik-rozpisanie-design.md`.

## Ograniczenia
- `textContent` = dokładnie wynik; bez nowych zależności; bez emoji; ruch ≤ 300 ms (`_ROLL_MS`).

## Na co patrzeć w przeglądzie
- Kolejne ułożenie kolumny w ciągu 300 ms nie ucina toczenia (toczy od tej samej starej liczby).
- Przełączenie notatki o tej samej liczbie linii — bez toczenia.
- Dopisanie / usunięcie linii — bez toczenia.
- Rozpisanie z innymi etykietami (pensja → VAT) — przebudowa, bez toczenia.
- Wynik „?” / „…” (ostrzeżenie) — nigdy nie toczy.

### Zadanie 1: chipy Notatnika
- `app.js`: `var _npChipMemo = { note, count, map }` + `function _npChipFlow(chip, key, shown)` obok
  `_npMakeResChip`; reset pamięci na początku `_npLayoutLineChrome`, gdy zmieni się `_npCurrentId` lub liczba linii;
  wywołanie dla chipów calc/total/subtotal (klucz `i`) i sekcji (klucz `'s' + i`).
- Test e2e `test/e2e/notepad-roll.spec.js`: zmiana `a: 12` → `a: 19` daje `.calc-roll-col` w chipie,
  `textContent` chipa = `19`; dopisanie nowej linii nie daje `.calc-roll-col`.

### Zadanie 2: rozpisanie
- `renderCalcExplain`: gdy istniejące `dt` mają te same etykiety co `explain.rows` — tytuł podmieniony,
  każde `dd` przez `numberFlow`; inaczej przebudowa (też przez `numberFlow`, żeby ustawić `data-nf`).
- Test e2e w tym samym pliku: `pensja 7000` → `pensja 7500` daje `.calc-roll-col` w `.calc-explain-rows dd`.

### Zadanie 3: wydanie
- `version.js` +1, `npm run sync-version`, `npm run test:predeploy`, commit `feat(kalkulator): … (vX)`, push.
