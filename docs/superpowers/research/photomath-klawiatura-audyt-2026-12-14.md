# Audyt klawiatury i edytora Photomath (v8.48.0) vs Smart Kalkulator

Data audytu: 2026-12-14
Źródła:
- Testy na żywo w emulatorze Androida (`photomath.avd`, Pixel 7, Android 15, Photomath `8.48.0`) — zweryfikowane jednocześnie przez `uiautomator dump` i zrzuty ekranu.
- Aktualny kod Smart Kalkulatora: `js/formula-keys.js`, `js/formula-model.js`, `js/formula-flow.js`, `js/expr-to-latex.js`, `app.js` oraz silnik (`js/smart-parser.js`, `js/numeric-eval.js`, `js/math-steps.js`, `js/math-calculus.js`, `js/math-limits.js`, `js/math-fns.js`).

> **Zasada hybrydowa ustalona z Mateuszem (2026-12-14):**
> 1. **Dla użytkownika końcowego** na klawiaturze umieszczamy wyłącznie funkcje, które nasz silnik realnie liczy — z polskimi oznaczeniami (`tg`, `ctg`) i przemyślanym podziałem sekcji oraz przytrzymań.
> 2. **W tle (sekcja 4 poniżej)** dokładnie spisujemy każdą funkcję obecną w Photomacie, której nasz silnik jeszcze nie obsługuje — wraz z tym, gdzie siedzi, jak wygląda, jaki ma modal/szablon i jak zachowuje się kursor.

---

## 1. Jak działa klawiatura Photomatha (zweryfikowane na żywo)

### 1.1. Pasek narzędzi nad zakładkami (`control_layout`, 6 równych pól)

| Przycisk | Kliknięcie (tap) | Przytrzymanie (hold) |
|---|---|---|
| `abc` (`HELPER_XYZ_SHEET`) | Otwiera wewnętrzną siatkę **4×8** liter `a–z` + `α β θ ρ Φ` (NIE wysuwa klawiatury systemowej). Po kliknięciu 1 litery **sam wraca** na zakładkę 1. | Brak wariantów (1-elementowy podgląd nad palcem). |
| Ikona zegara (`HELPER_RECENTLY_USED_SHEET`) | Otwiera siatkę **4×6 ostatnio używanych symboli/funkcji** (LRU — trafiają tam zmienne i szablony, bez cyfr i `+ − × ÷ =`). Po kliknięciu **sam wraca** na zakładkę 1. | Brak wariantów. |
| `←` (`CONTROL_MOVE_LEFT`) | Przesuwa kursor o 1 przystanek w lewo (wchodzi w sloty i poprzednie linie). | Ciągłe powtarzanie (autorepeat). |
| `→` (`CONTROL_MOVE_RIGHT`) | Przesuwa kursor o 1 przystanek w prawo. | Ciągłe powtarzanie (autorepeat). |
| `↵` (`CONTROL_NEW_LINE`) | Dodaje nowy wiersz pod spodem i obejmuje wiersze wysoką lewą klamrą `{` (układ równań). | Ciągłe powtarzanie (dodaje kolejne puste wiersze). |
| `⌫` (`CONTROL_DELETE`) | Usuwa znak / wchodzi w głąb szablonu / usuwa pusty szablon lub pusty wiersz. | Ciągłe powtarzanie (autorepeat). |

### 1.2. Złote zasady ergonomii zakładek Photomatha

1. **Przytrzymania (czerwona kropka `#BF0C34`) są WYŁĄCZNIE na zakładce 1 — dokładnie na 7 klawiszach.** Zakładki 2, 3 i 4 mają **0** ukrytych wariantów: każda funkcja jest widoczna od razu w czytelnej kolumnie tematycznej.
2. **Automatyczny powrót na zakładkę 1:** kliknięcie dowolnego symbolu z zakładek 2, 3, 4 oraz z `abc` i `ostatnio używanych` **natychmiast przełącza z powrotem na zakładkę 1 (`+ − × ÷`)**, bo następnym ruchem palca jest niemal zawsze cyfra, `x` albo znak działania.
3. **Ścisły układ kolumnowy** (oko uczy się pionowych pasów):
   - **Zakładka 1 (`+ − × ÷`, 6×4 = 24, bez przewijania):** cyfry `0–9` na szarym tle `#F2F2F2`, operatory i funkcje na białym `#FFFFFF`.
   - **Zakładka 2 (`f(x) e log ln`, 6×4 = 24, bez przewijania):**
     - Kol. 1: `|□|`, `□_□`, `e`, `exp`
     - Kol. 2: `f(x)`, `□(□)`, `f(x,y)`, `□(□,□)`
     - Kol. 3: `log₁₀`, `log₂`, `log_□`, `ln`
     - Kol. 4: `□V□`, `□P□`, `□C□`, `(□ nad □)` (dwumian)
     - Kol. 5: `i`, `z`, `z̄`, `sign`
     - Kol. 6: `□,□,□` (modal `List` 2–4), `!`, `[2×2]` (modal `Matrices` 1×1–5×5), `|2×2|` (modal `Determinants` 1×1–5×5)
   - **Zakładka 3 (`sin cos tan cot`, 7×4 = 28, przewijana w poziomie!):**
     - Kol. 1 (kąty): `rad`, `□°`, `□°□′`, `□°□′□″`
     - Kol. 2–7 (`sin`, `cos`, `tan`, `cot`, `sec`, `csc` — kol. 6 częściowo widoczna, kol. 7 po przewinięciu):
       - Wiersz 1: `sin`, `cos`, `tan`, `cot`, `sec`, `csc`
       - Wiersz 2: `arcsin`, `arccos`, `arctan`, `arccot`, `arcsec`, `arccsc`
       - Wiersz 3: `sinh`, `cosh`, `tanh`, `coth`, `sech`, `csch`
       - Wiersz 4: `arsinh`, `arcosh`, `artanh`, `arcoth`, `arsech`, `arcsch`
   - **Zakładka 4 (`lim dx ∫ Σ ∞`, 5×4 = 20: 17 aktywnych + 3 puste, bez przewijania):**
     - Kol. 1 (granice + `∞`): `lim_{□→□}`, `lim_{□→□⁺}`, `lim_{□→□⁻}`, `∞`
     - Kol. 2 (pochodne): `d/dx □`, `d/d□ □`, `d/d□^□ □`, *(puste)*
     - Kol. 3 (całki + suma): `∫ □ dx`, `∫ □ d□`, `∫_□^□ □ d□`, `Σ_{□=□}^□ □`
     - Kol. 4 (różniczki + `y'`): `dy/dx`, `dx`, `dy`, `y'`
     - Kol. 5 (ciągi): `a_n`, `□,□,□...` (modal `Sequence` 4–6), *(puste)*, *(puste)*

### 1.3. Wszystkie 7 klawiszy z przytrzymaniem (tylko Zakładka 1)

| Pozycja | Klawisz główny | Warianty w dymku (od lewej) |
|---|---|---|
| W1, K1 | `(□)` | `(□)`, `(`, `)` |
| W1, K2 | `>` | `>`, `≥`, `<`, `≤` |
| W2, K1 | `□/□` | `□/□`, `□ □/□` |
| W2, K2 | `√□` | `√□`, `³√□`, `^□√□` |
| W3, K1 | `□²` | `□²`, `□³`, `□^□` |
| W3, K2 | `x` | `x`, `y`, `z` |
| W4, K1 | `π` | `π`, `π/2`, `π/3` |

### 1.4. Zachowanie edytora, kursora i kasowania w Photomacie

- **Smart-wrapping:**
  - `2` potem `□/□`: NIE wrzuca `2` do licznika — wstawia `2 · □/□` obok (z kursorem w liczniku).
  - `2` potem `□²` lub `□^□`: dokleja wykładnik bezpośrednio do `2`.
  - `x` potem `(□)`: dopisuje `(□)` za `x` (nie owija `x`).
- **Start kursora w szablonach:** `□/□` → licznik; `□ □/□` → całość; `^□√□` → stopień pierwiastka; `log_□(□)` → podstawa; `lim` → zmienna; `d/dx(□)` → wnętrze `(□)`; `d/d□^□(□)` → zmienna różniczkowania; `∫_□^□ □ d□` → dolna granica → górna → funkcja → zmienna po `d`; `Σ` → zmienna indeksu → start → górna → ciało; macierz → wierszami `(1,1) → (1,2) → (2,1) → (2,2)`.
- **Kontekstowa walidacja klawiatury:** w slocie zmiennej (`d/d□^n`) cyfry i operatory są wyszarzone (`#D5D5D5`) i zablokowane — aktywne są tylko `x` i `abc`.
- **Wizualne prowadzenie oka:** przy niedokończonych slotach `□` nieaktywna reszta wzoru jest przygaszona na szaro, a aktywny slot/token jest czarny z ciemnym kropkowanym podkreśleniem i karmazynowym kursorem (`#BF0C34`).
- **Kasowanie `⌫`:**
  - Za `1/2|`: `1× ⌫` wchodzi w mianownik i od razu kasuje `2` (`1/□`); `2× ⌫` cofa kursor na koniec licznika (`1|/□`, nie niszczy ułamka); `3× ⌫` kasuje `1` (`□/□`); `4× ⌫` usuwa cały pusty ułamek.
  - Za `sin(x)|`: `1× ⌫` wchodzi do `sin(x|)`, `2× ⌫` kasuje `x` (`sin(□)`), `3× ⌫` kasuje całe `sin(□)` atomowo.
  - Na początku pustego 2. wiersza pod klamrą `{`: `1× ⌫` usuwa pusty wiersz i zdejmuje klamrę `{`.

---

## 2. Porównanie 1:1 ze Smart Kalkulatorem

### 2.1. Przewagi, które zachowujemy u nas

1. **Smart-wrapping ułamka (`2` → `□/□`):** u nas `2` automatycznie wpada do licznika (`2/□`), znacznie szybciej niż w Photomacie.
2. **Kontekstowy klawisz zmiennej (`VARS`):** `x` automatycznie zmienia się na `n` (`lim n→∞`, `a_n=`) i `k` (`Σ(k=...)`), a pod przytrzymaniem daje 7 zmiennych (`x, n, y, z, t, k, a, b`).
3. **Nawigacja 2D `↑`/`↓` (przytrzymanie `←`/`→`) i lupka `1.45×`** na wzorze.
4. **Hybrydowy `cornerHint`:** dla 1–2 krótkich wariantów pokazujemy realne znaki w rogach, kropkę dopiero dla 3+ lub długich wariantów.
5. **Klawisz `=` z przytrzymaniem na Kroki** (na każdej karcie) + **polski język naturalny pod tap `abc`** (jednostki, waluty, daty, chemia).
6. **Polskie komendy szkolne** (`rozwiąż`, `uprość`, `rozłóż`, `układ`, `f(x)=0`, `Δ`/`wierzchołek`/`kanoniczna`, `styczna`, `pole między`, `NWD`/`NWW`, statystyka, `BIN`/`HEX`/`DEC`).

### 2.2. Ustalenia Mateusza do wdrożenia w Etapie K1 + K2 (2026-12-14)

- **Auto-powrót na zakładkę 1:** tak — po wstawieniu szablonu z kart 2–4 wracamy automatycznie na `+ − × ÷`, z wyjątkiem pojedynczych dopisków (`°`, `′`, `″`, `rad`, `dx`, `→`, `⇌`, `∞`, `−∞`).
- **Klawisz potęgi na zakładce 1:** zostaje dowolna potęga na wierzchu (pod przytrzymaniem `□²`, `□³`, `e^□`), ale **zamiast `□ⁿ` etykieta ma dwa kropkowane kwadraty `□^□`** (żeby nikt nie myślał, że klawisz wstawi literę `n`; analogicznie `^□√□` zamiast `ⁿ√□`).
- **Układ kolumnowy + etykiety matematyczne na kartach 2, 3, 4** (polskie `tg`/`ctg`, tylko działające funkcje).
- **Szybkie uzupełnienie silnika (K2) w jednym pakiecie z K1:** `sign(x)`, brakujące funkcje trygonometryczne/hiperboliczne (`coth`/`ctgh`, `sech`, `csch`, `arcsec`, `arccsc`, `arsinh..arcsch`), pochodna `n`-tego rzędu (`d^n/dx^n`), `log_□` z dowolną podstawą (ułamek/zmienna) oraz obsługa liczb mieszanych, `0.(3)` i `C(n;k)` w większych wyrażeniach.

---

## 3. Plan w tle (Backlog): funkcje Photomatha nieobsługiwane jeszcze przez silnik

Poniższe pozycje **nie trafiają jeszcze na klawiaturę użytkownika końcowego**, dopóki nie powstanie odpowiedni etap silnika.

| Funkcja / Klawisz w Photomacie | Miejsce w Photomacie | Jak wygląda i działa w Photomacie | Obecny stan u nas i co trzeba dorobić | Skala |
|---|---|---|---|---|
| **Liczby zespolone (`i`, `z`, `z̄`)** | Zakładka 2, kol. 5 (W1–W3) | `i` (jednostka urojona), `z` (zmienna), `z̄` (sprzężenie zespolone). | Brak typu zespolonego (`i` = zmienna, `Δ < 0` → „Brak rozwiązań”). Nowy typ `Complex`, arytmetyka, `|z|`, sprzężenie, opcjonalny tryb zespolony. | Duży |
| **Macierze (`MATRIX`)** | Zakładka 2, W3 K6 (`[2×2]`) | Modal „Matrices”: dwa spinnery `1..5` + klikalna siatka `5×5` w `[ ]` (domyślnie `3×3`). Stały rozmiar po wstawieniu, kursor idzie wierszami (`row-major`). | Brak typu macierzowego. Reprezentacja w `formula-model.js` + `expr-to-latex.js` (`\begin{bmatrix}`) i operacje (`+`, `-`, `×`, transpozycja, odwrotna, rząd, Gauss). | Duży |
| **Wyznaczniki (`DETERMINANT`)** | Zakładka 2, W4 K6 (`|2×2|`) | Modal „Determinants”: 1 spinner kwadratowy `1×1..5×5` + klikalna siatka w `| |`. Nawigacja kursora wierszami. | Tylko wyjście rysunkowe dla Cramera 2×2. Zrobić razem z Macierzami (Sarrus, Laplace / Gauss). | Duży |
| **Równania różniczkowe i różniczki (`dy/dx`, `dy`, `y′`)** | Zakładka 4, kol. 4 (W1, W3, W4) | Symbole do równań różniczkowych (`y' + 2y = 0`) i różniczkowania funkcji uwikłanych (`F(x,y)=0`). | Brak solvera ODE i pochodnych funkcji uwikłanych/cząstkowych `∂`. | Duży |
| **Definiowanie funkcji w locie (`f(x)`, `□(□)`, `f(x,y)`, `□(□,□)`)** | Zakładka 2, kol. 2 (W1–W4) | Szablony funkcji 1 i 2 zmiennych, kursor w nazwie lub argumencie. | U nas tylko `□ dla x=□`, złożenie `f(g(x))` i „Moje Stałe”. Brak `f(x) = x^2; f(3)` i funkcji 2 zmiennych `f(x,y)`. | Średni |
| **Funkcje kawałkami (poza ciągłością)** | Wiersze po `↵` z klamrą `{` | Zapis wielowierszowy w klamrze `{`. | U nas działa wyłącznie `ciągłość ... w punkcie a`. Brak wartości `f(a)`, wykresu, pochodnej i granic funkcji kawałkami. | Średni |
| **Układy nierówności 2 zmiennych i układy 4×4+** | Wiersze po `↵` z klamrą `{` | Dowolna liczba wierszy z `<, >, ≤, ≥, =`. | `solveMixed` wymaga 1 zmiennej; `solveSystemAny` rozwiązuje liniowe do 3×3 (bez pivot=0) i 2×2 z 1 liniowym. | Średni |
| **Szeregi nieskończone (`Σ_{n=1}^∞`), całki niewłaściwe (`∞`), iloczyn `Π`** | Zakładka 4 (`Σ`, `∫_□^□`, `∞`) | Pozwala wpisać `∞` jako granicę całki lub sumy. | `Σ` do `hi-lo <= 100` lub wielomiany `1..n` st. ≤ 3; całki z `∞` rzucają `NotSupported`; brak `Π`. | Średni |
| **Modale `LIST` (2–4) i `SEQUENCE_LIST` (4–6)** | Zakładka 2 (W1 K6) i Zakładka 4 (W2 K5) | Wybierak liczby elementów (kafelki z akcentem) → wstawia `□, □, …` albo `□, □, □, □, …`. | U nas `ciąg □; □; □; □` i `avg(□; □)` mają sztywną liczbę slotów. Wybierak bardzo ułatwi statystykę, `NWD` i ciągi. | Mały / Średni |
| **Litery greckie jako pełne zmienne (`α, β, θ, ρ, Φ`)** | Panel `abc`, wiersz 4 | Pełnoprawne zmienne w równaniach i analizie. | Dziś `φ` i `θ` tylko w `numeric-eval.js`, tokenizer `math-steps.js` dopuszcza tylko `[a-z]`. | Mały / Średni |
| **Kontekstowa walidacja klawiatury w slotach** | Edytor (np. slot zmiennej w `d/d□^n`) | W slocie zmiennej cyfry i operatory są wyszarzone (`#D5D5D5`) i nieklikane. | Wymaga przypisania typu slotu (`var`, `num`, `expr`) w `formula-model.js`. | Średni |
