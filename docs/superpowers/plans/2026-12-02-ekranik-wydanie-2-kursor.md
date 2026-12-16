# Ekranik — wydanie 2: kursor w rysunku + przełącznik „tekst przy poprawianiu”

> **STATUS: WDROŻONE (v1.07.10)**

> **For agentic workers:** REQUIRED SUB-SKILL: superpowers:executing-plans. Steps use `- [ ]`.

**Goal:** kursor widoczny w dowolnym miejscu rysunku, stuknięcie w rysunek stawia kursor w tym miejscu; dotychczasowe
przełączanie na tekst zostaje jako opcja w ustawieniach.

**Architecture:** liście drzewa parsera (liczba, litera, stała, □) dostają zakres w tekście pola; `exprToLatex`
(na żądanie) owija je w `\htmlData{at=s-e}{…}`, MathLive przenosi to do `data-at`. Kursor = cienka kreska
nakładana absolutnie na podstawie prostokątów `[data-at]` (bez ponownego rysowania przy ruchu kursora).
Stuknięcie → najbliższy `[data-at]` → `setSelectionRange`. Gdy mapowania brak (nieznany kształt zapisu) → zachowanie
jak dziś (tekst przy kursorze w środku).

**Tech Stack:** czysty JS, MathLive SSR (`vendor/mathlive`), Playwright, testy Node.

**Spec:** `docs/superpowers/specs/2026-12-02-ekranik-kartka-design.md` — sekcje „Kursor w rysunku”,
„Stuknięcie w rysunek”, etap 3. Zmiana względem specu (decyzja Claude'a): kursor rysowany nakładką z prostokątów
`[data-at]`, nie znacznikiem w LaTeX — ruch kursora nie przerysowuje wzoru (płynność na iPhonie).

## Global Constraints
- Ustawienie `calcTextWhileEditing` (domyślnie `false`); etykieta „Przy poprawianiu pokazuj zapis tekstowy”,
  opis: „Stuknięcie w środek wzoru zamienia rysunek na tekst (jak w v1.07). Wyłączone: kursor stoi w rysunku.”
  Miejsce: ustawienia kalkulatora, pod „„=” od razu otwiera kroki”. Nowe ustawienie → bez migracji.
- Pozycje tylko na żądanie: `exprToLatex(raw, slotIdx)` bez trzeciego argumentu zwraca dokładnie to co dziś
  (test/expr-to-latex.js bez zmian).
- `prefers-reduced-motion` → kreska bez migania. Bez emoji. `:hover` tylko w `@media (hover: hover)`.
- Klawiatura: stuknięcie w rysunek nie zmienia `inputmode` (Wzory → nasza klawiatura, v1.07.03).

## Review Focus
1. Zapis z granicą/całką/pochodną (`lim n→∞ …`, `∫ …`): zakresy liczone od właściwego miejsca tekstu.
2. Kursor w środku wielocyfrowej liczby (`54|6`): kreska między cyframi, nie na krawędzi.
3. Kursor przy □ — podświetlone okienko, bez kreski (jak dziś).
4. Niedomknięty nawias (`(2+3`): rysunek z dopiskiem `)` — zakresy nadal poprawne.
5. Zaznaczenie kilku znaków (⌘A) → tryb tekstu, nic się nie psuje.

---

### Task 1: zakresy w parserze i `exprToLatex(raw, slotIdx, { at: true })`
**Files:** `js/math-steps.js` (tokenize: `opts.pos` → token `p:[s,e]`; atom: num/var/const dostają `at`;
`_core.parsePos(src)`), `js/expr-to-latex.js`, `test/expr-to-latex.js`.
- [ ] Test (Node): `exprToLatex('(546)/(6452)', -1, {at:true})` zawiera `\htmlData{at=1-4}{546}` i `\htmlData{at=7-11}{6452}`;
  `'lim n→∞ (2n+1)/(6n+5)'` → zakres `2` wskazuje na znak `2` w surowym tekście (`raw.slice(s,e) === '2'`) dla każdego liścia;
  `'(□)/(□)'` → zakresy `1-2` i `5-6` (□ przeliczony z tokenu zastępczego); `'(2+3'` → zakresy jak w surowym tekście;
  bez `{at:true}` wynik identyczny jak dziś (wszystkie dotychczasowe PAIRS).
- [ ] Uruchom → FAIL. Zaimplementuj: `render(s, base)` z przesunięciem; ciało granicy/pochodnej/całki: `base = src.indexOf(body)`
  gdy jednoznaczne, inaczej bez zakresów; przeliczenie przesunięć po podstawieniu □; regexy `/^\d/`, `/[a-zA-Z]$/`
  w `mul` liczone na tekście bez owijek.
- [ ] `node test/expr-to-latex.js` → PASS; commit.

### Task 2: kursor w rysunku (nakładka) + tryb rysunku przy kursorze w środku
**Files:** `app.js` (`updateCalcFormula`, `_calcDrawnMode`, `_syncCalcDrawn`, nowa `_placeCalcCaret()`), `styles.css`,
`test/e2e/formula-drawing.spec.js`.
- [ ] Testy e2e: kursor na 3 w `lim n→∞ (2n+1)/(6n+5)` → `is-drawn` i widoczna `.calc-caret` przy lewej krawędzi
  `[data-at]` liścia zaczynającego się w 3; `54|6` w `(546)/(7)` → kreska między lewą a prawą krawędzią `546`;
  kursor w □ → brak `.calc-caret`, jest `.calc-slot--active`; ustawienie `calcTextWhileEditing=true` → kursor w środku = tekst
  (stary test „kursor w środku → tekst” przechodzi z tym ustawieniem).
- [ ] FAIL → implementacja: `exprToLatex(…, {at:true})`; `_calcDrawnMode` = rysunek, gdy w rysunku są `[data-at]` i
  ustawienie wyłączone (zaznaczenie wielu znaków → tekst); `_placeCalcCaret` liczy x z prostokąta liścia (w środku liczby:
  proporcjonalnie do cyfry), wysokość = wysokość liścia; uwzględnia przewijanie `#calcFormula`.
- [ ] PASS; commit.

### Task 3: stuknięcie w rysunek stawia kursor
**Files:** `app.js` (handler kliknięcia `.calc-expr-wrap`), `styles.css` (`.is-drawn .calc-expression { pointer-events: none }`
gdy kursor-w-rysunku), test e2e.
- [ ] Test: klik w prawą połowę `6452` → `selectionStart === 11`; w lewą połowę `546` → `1`; klik w □ → zaznaczone to □;
  `inputmode` bez zmian; fokus w polu.
- [ ] FAIL → implementacja: najbliższy `[data-at]` po odległości od punktu; lewa/prawa połowa; w liczbie — najbliższa granica cyfr.
- [ ] PASS; commit.

### Task 4: ustawienie + wydanie
**Files:** `index.html`, `app.js` (domyślne, wczytanie, zapis), test e2e ustawienia, `version.js` → v1.07.10, `npm run sync-version`.
- [ ] Test: przełącznik widoczny w ustawieniach, zapamiętany po odświeżeniu, zmienia zachowanie od razu.
- [ ] `npm test` + e2e (`CALC_URL` na własnym porcie) → zielone; recenzja całości (Opus); commit + push; HANDOFF.
