# Kroki E0 — fundament (model, pojęcia, adapter) Implementation Plan

> **STATUS: WDROŻONE (v1.07.70)**

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Model rozwiązania (dane), budowniczy, walidator, słownik pojęć, schemat nowych pól reguł i adapter starych kroków z bramką parytetu — bez zmian na ekranie.

**Architecture:** Trzy nowe moduły bez DOM (`js/solution-model.js`, `js/concepts.js`, `js/solution-legacy.js`) w stylu reszty `js/` (IIFE, `window.MATM0_*` + `module.exports`). Walidator dostaje słowniki jako parametry (reguły, pojęcia), więc nie ma twardych zależności. Adapter jest jedynym czytelnikiem starych pól (`sub`, `focus`, `variant`, `formula`, `horner`…). Apka ich jeszcze nie ładuje (E1).

**Tech Stack:** czysty JS, `// @ts-check`, testy Node (`assert`-owe, wzór `test/step-coverage.js`).

**Spec:** `docs/superpowers/specs/2026-12-05-przebudowa-krokow-design.md` (części 6.2–6.4, 6.8, 9).

## Global Constraints
- Bez budowania, bez frameworka, offline; moduły działają w Node i w przeglądarce; nowe pliki od `// @ts-check`.
- Bez emoji w kodzie i komentarzach. Komentarze po polsku, jak w repo (`// [EN]` niepotrzebne w nowych plikach).
- Nie zmieniać wyników kalkulatora ani renderera kroków (`app.js` bez zmian). `index.html`/`sw.js` bez zmian (pliki jeszcze nieładowane).
- `npm test`, `npm run check`, `npm run lint` zielone. Nowe testy wpięte w `scripts/run-tests.mjs` (lista, nie `&&`).
- Wydanie: `APP_VERSION` +1 (v1.07.70), `npm run sync-version`, commit `feat(kalkulator): … (v1.07.70)` po polsku, bez dopisków o AI.

## Decyzje E0 (doprecyzowanie spec)
1. **Krok z adaptera** ma `po: { zapis: math }` (cała linia ze znacznikami, jak dziś), `relacja: ':'` (linia zapisu, nie para przed/po). Para `przed`/`po` z `'='` tylko w sposobach natywnych i w E1 tam, gdzie da się ją pewnie wyłuskać (spec 9.1).
2. **Plan**: natywny sposób 2–4 etapy; adapter daje 1 etap `['Kroki']`. Walidator: 1–4.
3. **Stare dodatki** (`horner`, `trig`, `parabola`, `snake`, `dens`, `partsU`, `outer`, `rest`, `linkColor`, `formula.here`) → `Krok.dawne` (obiekt przejściowy, czyta go tylko E1-renderer, znika w E6). `formula.here` to czasem zdanie, nie wiązania, więc nie parsujemy go do `wiązania`.
4. **Podkroki**: kroki `sub` przed krokiem `focus` → `zmiana.jak` tego kroku (`zmiana.gdzie` puste — adapter nie zna ścieżek; `zmiana.cała` gdy `focus.whole`). `sub` bez `focus` za nimi → zwykłe kroki (jak dziś).
5. **Warianty**: metody z tym samym `label` = jeden Sposób; wspólny początek kroków (porównanie JSON kroków źródłowych) → elementy, dalej `Rozwidlenie` z wariantem na metodę (`nazwa = variant || label kroku rozejścia`). Spłaszczenie wariantu i = kroki metody i 1:1.
6. **Reguła**: `formula.id` → `reguła`; brak → `stwierdzenie: true` (bramka `step-coverage` już pilnuje, że to stwierdzenia).
7. **`dlaczego`**: z `step-why.js` `whyFor` gdy dostępne, inaczej `''` (pole obowiązkowe, może być puste w adapterze).
8. **Rodzaj/polecany** — tabela po `tytuł|nazwa` (spec 9.2), nieznany = `inne`, `extra` bez wpisu = `studia`:
   Granica: Dorabianie jedynki (studia, polecany), Najwyższa potęga (studia, polecany), Sprzężenie (studia, polecany), Rozkład na czynniki (szkoła, polecany), Różnica sześcianów / czwartych potęg (szkoła, polecany), Wzór skrócony, de l'Hospital, Dwie granice z e, Znana granica (studia). Równanie: Delta (szkoła, polecany), Suma i iloczyn, Rozkład na czynniki (szkoła). Układ równań: Podstawianie, Przeciwne współczynniki (szkoła), Wyznaczniki (studia). Rozkład na czynniki: wszystkie cztery (szkoła).
9. Kolejność sposobów w adapterze = kolejność silnika (nowa kolejność to E1).

## Review Focus
1. Zadanie z kilkoma sposobami, z których dwa mają `polecany` → walidator czerwony (najwyżej jeden polecany na rozwiązanie).
2. Wariant, który jest początkiem innego (pusty ogon po rozejściu) → walidator czerwony, adapter nie może go wyprodukować.
3. `[[id|tekst]]` z nieznanym pojęciem w `co`/`dlaczego` → walidator czerwony.
4. Ścieżka `gdzie` w drzewie wskazująca poza węzły (np. `[5]`) → czerwony; w `{zapis}` ścieżek nie wolno.
5. Szablon pytania reguły z niedomkniętym `{` → walidator reguł czerwony.

---

### Task 1: Model, budowniczy, walidator

**Files:** Create `js/solution-model.js`; Test `test/solution-model.js` (część 1: syntetyczne).

**Interfaces — Produces** (`module.exports` i `window.MATM0_SOLUTION`):
- `createBuilder() → B`: `B.krok(k: Krok) → B`, `B.rozwidlenie(pytanie: string, ...warianty: [nazwa: string, fn: (b: B) => void][]) → B`, `B.wynik(w: Wyr) → B`, `B.gotowe() → { elementy: (Krok|Rozwidlenie)[], wynik?: Wyr }`.
- `isFork(e) → boolean` (element to Rozwidlenie).
- `validateSolution(sol, { rules?: Record<string, unknown>, concepts?: Record<string, unknown> }) → string[]` (lista błędów; `[]` = OK). Sprawdza: `zadanie`, `wynik` to Wyr; `sposoby` ≥ 1, unikalne `id`, `rodzaj ∈ {studia, szkoła, inne}`, najwyżej jeden `polecany`; `plan` 1–4 napisy; `elementy` niepuste; Krok: `co` napis niepusty, `dlaczego` napis, `po` Wyr, `relacja ∈ {'=', '→', '⇔', ':'}`, `'='` ⇒ `przed`; `reguła` istnieje w `rules` albo `stwierdzenie === true`; `etap` całkowity w `[0, plan.length)`; `zmiana.gdzie` — ścieżki tylko przy `po.drzewo` i wskazują węzły; `zmiana.jak` walidowane rekurencyjnie (te same zasady, etap rodzica); `[[id|…]]`/`[[id]]` w `co`, `dlaczego`, `błąd` istnieją w `concepts` (gdy podano); Rozwidlenie: `pytanie`, ≥ 2 warianty z `nazwa` i niepustymi `elementy`.
- `validateRuleExtras(id: string, entry) → string[]`: opcjonalne `prościej`/`kiedyWolno`/`skąd` napisy niepuste; `pytania` tablica par `[napis, napis]`; w każdym napisie `{` domknięte i nazwa `{[A-Za-z_][\w]*}`.
- `childrenOf(node) → node[]` (dzieci drzewa `_core.parse`: wartości-węzły i tablice węzłów, w kolejności pól), `nodeAt(tree, path) → node|null`.
- `flattenVariant(elementy, wybór: number[] = []) → Krok[]` — kroki widoczne przy wyborze wariantów (domyślnie 0 w każdym rozwidleniu, kolejne indeksy dla kolejnych rozwidleń).
- Wyr = `{ drzewo: object } | { zapis: string }` (dokładnie jedno).

- [ ] Step 1: testy syntetyczne w `test/solution-model.js`: poprawne rozwiązanie z budowniczego (2 sposoby, rozwidlenie, podkrok, krok z drzewem i `gdzie: [[0]]`) → `[]`; każdy punkt Review Focus 1–4 daje błąd; `'='` bez `przed` → błąd; nieznana reguła bez `stwierdzenie` → błąd; `etap: 3` przy planie 2 → błąd; Wyr z oboma polami → błąd; `flattenVariant` zwraca kroki wariantu 1 po wyborze `[1]`.
- [ ] Step 2: `node test/solution-model.js` → FAIL (brak modułu).
- [ ] Step 3: implementacja w `js/solution-model.js`.
- [ ] Step 4: `node test/solution-model.js` → PASS.

### Task 2: Słownik pojęć + schemat pól reguł

**Files:** Create `js/concepts.js`; Modify `test/solution-model.js` (część 2).

**Interfaces — Produces:** `CONCEPTS: Record<id, { nazwa: string, krótko: string, przykład?: string }>` (`window.MATM0_CONCEPTS`, `module.exports = { CONCEPTS }`). Startowe id z makiety 3: `ulamki`, `potegi`, `granice`, `e`, `ln`, `pochodne`; dopisać `pierwiastki`, `nawiasy`, `wzory-skrocone`, `delta`. Teksty po polsku, krótkie (1–2 zdania), `$…$` dozwolone; bez emoji.

- [ ] Step 1: testy: każde pojęcie ma niepuste `nazwa` i `krótko`; id pasuje do `/^[a-z][a-z0-9-]*$/`; `validateRuleExtras` przechodzi dla każdego wpisu `FORMULAS` z `js/step-formulas.js`; wpis z `pytania: [['Tu {f}?', 'odp']]` OK, z `'Tu {f'` → błąd (Review Focus 5), z `prościej: ''` → błąd.
- [ ] Step 2: FAIL → Step 3: `js/concepts.js` → Step 4: PASS.

### Task 3: Adapter + bramka parytetu

**Files:** Create `js/solution-legacy.js`; Create `test/solution-legacy.js`; Modify `scripts/run-tests.mjs` (dopisać `test/solution-model.js`, `test/solution-legacy.js` po `test/step-coverage.js`); Modify `tsconfig`/`biome` tylko jeśli nowe pliki nie są objęte globami.

**Interfaces — Consumes:** Task 1 (`validateSolution`, `flattenVariant`), Task 2 (`CONCEPTS`). **Produces:** `legacyToSolution(explain, { zadanie: string, wynik?: string }) → Rozwiązanie` (`window.MATM0_LEGACY`, `module.exports = { legacyToSolution, METHOD_KINDS }`). `wynik` domyślnie `zapis` ostatniego kroku. Decyzje 1–9 wyżej.

- [ ] Step 1: `test/solution-legacy.js`: dla każdego `q` z `scripts/steps-check/queries.js` z `S.run(q).explain.steps`:
  - `validateSolution(sol, { rules: FORMULAS, concepts: CONCEPTS })` → `[]`;
  - **parytet**: dla każdej starej metody (albo `explain` bez metod) istnieje sposób i wybór wariantu, którego spłaszczenie (kroki + ich `zmiana.jak` w kolejności starej listy: podkroki przed krokiem) ma tę samą liczbę kroków, te same `zapis` w kolejności i te same reguły (`reguła` ↔ `formula.id`) co stara metoda; liczba sposobów = liczba różnych `label`; ostatni `zapis` = ostatni `math`;
  - tabela: `lim n→∞ (1-1/n)^n` → sposób „Dorabianie jedynki” ma `rodzaj: 'studia', polecany: true`, „de l'Hospital”/„Wzór skrócony” bez `polecany`; nieznana nazwa → `inne`.
- [ ] Step 2: FAIL → Step 3: `js/solution-legacy.js` → Step 4: PASS.
- [ ] Step 5: wpiąć w `scripts/run-tests.mjs`.

### Task 4: Weryfikacja i wydanie

- [ ] `npm run check`, `npm run lint`, `npm test` — zielone (pełne testy raz, na końcu).
- [ ] `version.js` → `v1.07.70`, `npm run sync-version`; `git log -3` (czy numer wolny).
- [ ] Commit `feat(kalkulator): fundament nowych kroków — model rozwiązania, pojęcia, adapter (v1.07.70)` + punkty; push.
