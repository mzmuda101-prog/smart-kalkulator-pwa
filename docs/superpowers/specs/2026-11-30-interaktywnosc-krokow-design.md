# Interaktywność kroków: szczegóły po kliknięciu w część wzoru (projekt, 2026-11-30)

Decyzje Mateusza (rozmowa 2026-11-30, zrzut kroku sprzężenia z a, b): pomocnicze wyprowadzenia mają się pokazywać
**po kliknięciu w tę część wzoru, której dotyczą**; domyślnie **zwinięte**, miejsce do kliknięcia zawsze widoczne
(przerywane podkreślenie); jest „rozwiń wszystko” i zapamiętane „zawsze rozwinięte” (wariant A). Budowa: **znaczniki
w tekście kroku** (sposób 1). Kolory par (a fioletowe, b zielone) zostają i są mile widziane.

## Po co
Kroki urosły od pomocniczych rachunków (sprzężenie z a i b, wymnażanie nawiasów, wartości częściowe), więc główny tok
ginie. Mateusz chce czytać krótki tok, a w miejscu, którego nie rozumie, kliknąć i zobaczyć skąd to się wzięło.
Wcześniejsza zasada „stuknięcie nie może być jedynym miejscem, gdzie rachunek jest widoczny” zostaje spełniona tak:
szczegóły są w kroku zawsze dostępne jednym kliknięciem, widać, gdzie kliknąć, a przełącznik rozwija wszystko naraz.

## Cele
1. Znacznik fragmentu w tekście kroku: `⟪…⟫` w linii głównej = fragment z ukrytymi szczegółami (n-ty znacznik w kroku
   = szczegóły nr n). Linie szczegółów w tym samym `math`, z przedrostkiem `↳n ` (n = 1, 2, …), zaraz po linii
   z fragmentem. Bez znaczników krok wygląda jak dziś.
2. Wygląd: fragment z przerywanym podkreśleniem (1 px, kolor akcentu) i kursorem/podświetleniem przy dotyku.
   Kliknięcie rozwija szczegóły pod linią z fragmentem (wysokość ~200 ms ease-out), fragment dostaje delikatne tło,
   ponowne kliknięcie zwija. Kilka fragmentów w kroku działa niezależnie. `prefers-reduced-motion` = bez animacji.
3. Jeden przełącznik na górze widoku kroków: „Wszystkie szczegóły” (rozwija/zwija wszystkie w tym rozwiązaniu),
   **zapamiętany** w ustawieniach aplikacji (`STATE.settings.stepDetails: 'collapsed' | 'expanded'`, domyślnie
   `collapsed`) — to jedno miejsce tej funkcji (zasada „bez dubli”; w ekranie ustawień jej nie powtarzamy).
4. Dostępność: fragment jest przyciskiem dla czytnika (wzór jak istniejące `.steps-formula-sr`: `aria-expanded`,
   Enter/Spacja), szczegóły czytane po rozwinięciu; Tab przechodzi po fragmentach. Cel dotyku ≥ 44 px (pole wokół
   fragmentu, nie sam tekst).
5. **Pierwsza partia wzorców** (z tabeli skoków, sekcja „Lekka interaktywność”, oraz zrzutu Mateusza):
   - **P1 sprzężenie** (I3, zrzut): główny tok „lim 1/(a − b) = lim ⟪(a + b)/(a² − b²)⟫ = lim …(wynik z pierwiastkami)…”,
     w szczegółach nazwy a, b i łańcuch `1/(a − b) · (a + b)/(a + b) = (a + b)/((a − b)(a + b))`; to samo dla
     różnicy w liczniku; odejmowanie licznika/mianownika (`a² − b² = (…) − (…) = …`) jako szczegóły ⟪wyniku⟫.
   - **P2 wartości częściowe** (I1): krok „Wyrazy z n w mianowniku dążą do 0”: główna linia `→ ⟪1/2⟫`
     (albo podstawienie z zerami i wynik), w szczegółach √4 = 2, skracanie, potęgi.
   - **P3 wyłączanie potęgi** (I2): `n(2 + 7/n)` — szczegóły: dzielenie każdego wyrazu przez nᵏ i √(n²·…) = n√….
   - **P4 wymnażanie nawiasów** (z S172): `⟪15n² + 13n + 2⟫` — szczegóły `(3n + 2)(5n + 1) = 15n² + 3n + 10n + 2 = …`.
   - **P5 trzy pierwiastki** (5b): liczniki `2n³`, `−4n³` i wspólny mianownik jako szczegóły swoich fragmentów.
   Pozostałe wzorce (I4–I14) — kolejne partie po tym etapie.

## Poza zakresem (non-goals)
- Wzorce I4–I14 (poza tym, co niosą P1–P5); odtwarzacz kroków „Dalej”; animowane podstawianie; rysunki (parabola, okrąg).
- Zmiana dymków reguł (⟦…⟧ + książka) — działają jak dziś, obok szczegółów.
- Szczegóły w historii, notatniku i podręczniku (tylko widok kroków).

## Anti-goals
- Rachunek, którego nie da się zobaczyć (szczegóły niedostępne, schowane bez wskazówki) — każdy `↳` musi mieć swój ⟪⟫.
- Fałszywe „=” w schowanych liniach (SymPy sprawdza je tak samo jak widoczne).
- Skaczący układ: rozwinięcie przesuwa tylko to, co niżej w tym kroku i kolejne kroki — bez skoku przewijania.
- Klikanie, które wygląda jak przypadek (fragment bez kursora/tła/aria) albo kłóci się z dymkiem ⟦⟧.

## Ograniczenia
- Czysty JS, rysowanie jak dziś: `js/expr-to-latex.js` (`stepToLatex`, znaczniki → `\htmlData{…}`), MathLive w `app.js`.
- ⟪⟫ nie zagnieżdża się z ⟦⟧ ani z parami kolorów w tym samym fragmencie (budowniczy pilnuje w silniku; rysownik
  przy zagnieżdżeniu rysuje fragment bez szczegółów zamiast się wywrócić).
- Bramki: `npm run check:steps` (SymPy) czyta linie `↳n` jak zwykłe (przedrostek zdejmowany); `test/step-coverage.js`
  (dymki 100%) bez zmian znaczenia; zrzut „słabego ucznia” zawiera szczegóły z informacją, że są zwinięte.
- Animacje sprawdzane klatka po klatce (≥ 20 kl./s); `:hover` tylko w `@media (hover: hover)`.

## Podejścia (rozważone)
1. **Znaczniki w tekście kroku (wybrane)** — jeden format danych, SymPy i uczeń widzą całość, każdy wzorzec = zmiana
   w silniku.
2. Osobne pole `details` w kroku — czystsze dane, ale przeróbka SymPy, zrzutów, bramek i testów bez widocznej korzyści.
3. Automatyczne zwijanie linii 2+ kroku — bez pracy w silniku, ale bez kliknięcia w konkretną część wzoru. Odpada.

## Pomiar / odbiór
- 5 wzorców P1–P5 działa na zadaniach z zestawu listopad (np. 4f, 9a, 4b, 5b, 6g, 8a) i w zestawie granic.
- SymPy: każde „=” prawdziwe (także w `↳`). Bramka dymków 100%.
- „Słaby uczeń” na zmienionych krokach: główny tok czytelny bez rozwijania, a po rozwinięciu brak skoków.
- e2e: kliknięcie rozwija/zwija, klawiatura, „Wszystkie szczegóły” zapamiętane po przeładowaniu, reduced motion,
  nic nie wychodzi poza kartę na 360 px.

## Decyzje po przeglądzie (moje; Mateusz zaakceptował projekt z góry)
1. `math` kroku to linie rozdzielone `\n` (jak dziś). Linia szczegółów to osobna linia zaczynająca się od `↳n `
   (n od 1), może ich być kilka; stoją zaraz po linii z fragmentem `⟪…⟫` nr n.
2. Numeracja w obrębie kroku, po kolei w tekście: n-ty `⟪` w kroku ↔ linie `↳n`. Pilnuje tego **test bramki**
   (`test/step-details.js`, na korpusie kroków jak `step-coverage`): każdy `↳n` ma swój `⟪⟫` i odwrotnie, `⟪⟫` nie
   zawiera `⟦⟧`. Rysownik przy błędzie rysuje fragment bez szczegółów i pokazuje linie (nic nie ginie).
3. `⟪⟫` może zawierać pary kolorów `⦃⦄ ⦅⦆` i stać obok nich; nie może zawierać `⟦⟧` (dymek reguły ma własne kliknięcie).
4. SymPy sprawdza każdą linię `↳` jako osobny łańcuch „=” (przedrostek zdejmowany). Linie z literami a, b (nazwy)
   są pomijane jak dziś („litery: a”) — liczbowe rachunki (np. `a² − b² = (…) − (…) = 2n³`) są sprawdzane.
5. „Wszystkie szczegóły” ustawia stan wszystkich fragmentów; potem kliknięcie zmienia pojedynczy fragment (do
   ponownego otwarcia kroków). Przełącznik widoczny tylko, gdy rozwiązanie ma choć jeden `⟪⟫`.
6. `stepDetails` to nowy klucz z domyślnym `collapsed` — bez migracji (to nie zmiana dotychczasowej wartości).
7. Dostępność: jak istniejące dymki (`.steps-formula-sr`) — przycisk dla czytnika poza MathLive, z `aria-expanded`
   i opisem „szczegóły: <tekst fragmentu>”; fragment w MathLive dostaje `data-detail=n` do kliknięcia myszą/palcem.
8. Zrzut „słabego ucznia” (`scripts/steps-dump-student.js`) zostawia linie `↳n`; polecenie ucznia dostaje akapit:
   linie `↳` są zwinięte pod fragmentem `⟪⟫` — oceniaj, czy główny tok jest czytelny bez nich i czy po rozwinięciu
   nie ma skoków.
9. Mapowanie P1–P5 na funkcje silnika ustala budowniczy (conjugate, plugInfinity/„Wyrazy z n…”, pullExpr/dominantPower,
   shiftExponent, threeRoots w `js/math-limits.js`).
