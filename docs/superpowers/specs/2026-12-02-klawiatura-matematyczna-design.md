# Klawiatura matematyczna (Etap 1 — inspiracja Photomathem, projekt, 2026-12-02)

## Po co (intencja i kontekst)
Smart Kalkulator służy dwóm grupom użytkowników:
1. **Codzienne liczenie** (zakupy, VAT, szybkie rachunki) — tu naszą przewagą nad Photomathem jest prosty, przestronny kalkulator **4×5** z dużymi klawiszami na ekranie startowym.
2. **Matematyka szkolna i techniczna** (ułamki, pierwiastki, potęgi, trygonometria, granice, pochodne, całki) — obecna klawiatura „Wzory” (5×6, dwie karty `wzory` / `funkcje`, mini-napisy w rogach, brak strzałek kursora i szablonów z polami) jest ciasna i wymaga szukania funkcji między kartami.

**Decyzja Mateusza (2026-12-02):**
- Zostawiamy prosty kalkulator **4×5** jako domyślny (z lekkim dopracowaniem wizualnym, żeby oba tryby tworzyły jedną spójną rodzinę).
- Przełącznik **Wzory / Liczby** (`.calc-keys-toggle`, zapamiętany w `STATE.settings.calcKeys`) otwiera przeprojektowaną **klawiaturę matematyczną** z naszym własnym wykończeniem (inspiracja nagraniem `klawiatura photomatcha.MP4`, bez kopiowania wyglądu ani nazw 1:1).
- Pozostałe 4 decyzje projektowe Mateusz przekazał do naszego rozstrzygnięcia i zaakceptował proponowany kierunek (jedno pole `#calcExpr` z polami `□`, kropka w rogu zamiast mini-napisów, Etap 1 = klawiatura + łagodna podpowiedź niepełnego zapisu; postacie alternatywne wyniku w kolejnej paczce).

## Cele (goals)
1. **Spójny duet klawiatur bez skoku układu (`0 px` przesunięcia ekranu wyniku):**
   - **Prosta (`calc`, domyślna):** klasyczny układ 4×5 jak dziś, z delikatnym ujednoliceniem kontrastu grup (cyfry vs działania) i subtelną kropką w rogu klawisza `=` (wskazującą gest przytrzymania).
   - **Matematyczna (`wzory`):** zajmuje dokładnie tę samą wysokość i pozycję co 4×5 (`#calcGrid`), bez skakania wyświetlacza przy przełączaniu między „Liczby” a „Wzory” ani między zakładkami.
2. **Stały pasek narzędzi u góry klawiatury matematycznej (widoczny na każdej z 4 zakładek):**
   - `abc` — fokusuje `#calcExpr` z `inputmode="text"`, żeby jednym stuknięciem wywołać klawiaturę systemu (do pisania po polsku, np. `100 zł + 23% vat`, lub rzadkich symboli).
   - `←` / `→` — przesuwa kursor w `#calcExpr`; jeśli w polu są pola szablonu `□`, skacze po polach `□` (a poza szablonem przesuwa o 1 znak).
   - `AC` — czyści pole (z istniejącym cofnięciem przez toast przy dłuższym wyrażeniu).
   - `⌫` — usuwa znak przed kursorem albo cały pusty szablon/otoczony pusty nawias (np. `sqrt(□)` → pusto), z powtarzaniem przy przytrzymaniu.
3. **Cztery zakładki-chipy (jedna linia pod paskiem narzędzi):**
   - **`+ − × ÷`** (Podstawowa, 6×4): po lewej 2 kolumny najczęstszych wzorów `(□)`, `□ⁿ`, `□/□`, `√□`, `□²`, `x`, `π`, `%`, po prawej klasyczny blok 4×4 (`7–9 ÷`, `4–6 ×`, `1–3 −`, `0 , = +`).
   - **`f(x) log`** (Funkcje, 5×4): `|□|`, `log₁₀`, `log₂`, `log_□`, `ln`, `e`, `e^□`, `□ⁿ`, `ⁿ√□`, `n!`, `∛□`, `∜□`, `□³`, `□⁻¹`, `mod`, `rozwiąż`, `a=b`, `min`, `zaokr.`, `=`.
   - **`sin cos`** (Trygonometria, 5×4): `sin`, `cos`, `tg`, `ctg`, `°`, `arcsin`, `arccos`, `arctg`, `sin²`, `cos²`, `sinh`, `cosh`, `tanh`, `π`, `e`, `x`, `(□)`, `□/□`, `√□`, `=`.
   - **`lim ∫`** (Analiza, 5×4): `lim n→∞`, `lim x→0`, `lim x→∞`, `lim x→□`, `→`, `f′`, `∫`, `∫ₐᵇ`, `dx`, `∞`, `x`, `e^□`, `ln`, `□/□`, `√□`, `(□)`, `□²`, `□ⁿ`, `π`, `=`.
   - Każdy klawisz i każdy jego wariant musi wstawiać zapis, który nasz silnik naprawdę liczy (bramka `test/formula-keys.js`, 100 % pokrycia).
4. **Wskaźnik wariantów w rogu (hybryda: znak dla 1–2 krótkich, kropka dla większej liczby) + poziomy dymek w stylu akcentów iOS:**
   - **1 krótki wariant** (≤ 3 znaki, np. `|x|` na `(□)`, `n!` na `×`, `mod` na `÷`, `−∞` na `∞`, `=` na `=`) → subtelny mini-napis w prawym górnym rogu klawisza (od razu widać skrót bez zgadywania).
   - **2 bardzo krótkie warianty** (≤ 2 znaki każdy, np. `0⁺` i `0⁻` na `lim x→0`) → mini-napisy w lewym i prawym górnym rogu (na 6-kolumnowej karcie przy wąskim ekranie ≤ 340 px zwężane, żeby nie kolidowały z etykietą).
   - **Więcej niż 2 warianty lub dłuższe etykiety** (np. `π`, `x`, `√□`, `□ⁿ`, `□/□`, `min`, `zaokr.`) → zamiast dawnego `⋯` jedna czysta **kropka** (4–5 px, kolor akcentu z kontrastem w obu motywach) w prawym górnym rogu. Nigdy nie łączymy kropki z napisem na tym samym klawiszu.
   - Przytrzymanie (~340–380 ms) otwiera poziomy dymek `.calc-alt-pop` zakotwiczony nad klawiszem (`transform-origin` od strony klawisza, wejście `140 ms` `cubic-bezier(0.23, 1, 0.32, 1)` z `scale(0.95) opacity: 0`, przy `prefers-reduced-motion: reduce` samo przenikanie).
   - **Główny znak + warianty w jednym rzędzie** (np. `π | π/2 | π/3 | π/4 | e`, `x | n | y | z | t | k | a | b`, `√□ | ∛□ | ∜□ | ⁿ√□`) — przesunięcie palca podświetla opcję z lekką haptyką i puszczenie ją wstawia; puszczenie na samym klawiszu zostawia dymek otwarty do stuknięcia; wyjazd poza dymek i klawisz zamyka bez wstawiania.
   - **Wyjątek dla `=` (zachowany z v1.06.08–09):** krótkie stuknięcie = policz; przytrzymanie i puszczenie na klawiszu `=` = otwórz **Kroki** od razu; przytrzymanie i przesunięcie na wariant `=` w dymku = wstaw znak `=`.
5. **Szablony z polami `□` w jednym polu `#calcExpr` + podgląd w `#calcFormula`:**
   - Klawisze strukturalne wstawiają szablon z symbolem `□` (`\u25A1`): np. `sqrt(□)`, `(□)/(□)`, `^(□)`, `sin(□)`, `log_□(□)`, `lim x→□ □`, `całka □ od □ do □`.
   - Jeśli użytkownik już wpisał wyrażenie przed kursorem (np. `2n+1` lub `(2n+1`) i stuknie `□/□`, wstawia się `/(□)` lub `)/(□)` i kursor od razu zaznacza mianownik `□`. Na pustym polu lub po operatorze `□/□` wstawia `(□)/(□)` i zaznacza licznik `□`.
   - Jeśli zaznaczony jest znak `□` (albo kursor stoi tuż przy nim), wpisanie cyfry/zmiennej/szablonu zastępuje to `□` (a nie dokleja się obok niego).
   - Podgląd wzoru (`js/expr-to-latex.js` → `#calcFormula`) rysuje każde `□` jako czytelne puste pole (aktywne pole `□` wyróżnione obrysem w kolorze akcentu, pozostałe delikatną przerywaną ramką).
   - **W trakcie pisania na klawiaturze matematycznej nie wyskakuje klawiatura systemowa telefonu:** na czas edycji z padu ustawiamy na `#calcExpr` atrybut `inputmode="none"` i utrzymujemy natywny fokus (dzięki czemu widać prawdziwy migający kursor i zaznaczenie pola `□` także przy zwykłej arytmetyce bez podglądu `#calcFormula`, a klawiatura OS nie otwiera się na iOS/Androidzie). Stuknięcie `abc` albo bezpośrednio w pole `#calcExpr` przełącza `inputmode="text"` i od razu otwiera klawiaturę systemową.
6. **Łagodna podpowiedź przy niepełnym zapisie:**
   - Gdy wyrażenie zawiera niewypełnione `□` albo ewidentnie urwany zapis (np. niedomknięte `sqrt(`, `lim x→`), w `#calcResult` zostaje delikatnie przygaszone `—` (bez fałszywego zera i bez przestarzałego wyniku z poprzedniego kroku), tłumimy komunikat „Nie rozumiem tego zapisu” (`#calcEmptySuggest`), a w `#calcLiveHint` pokazujemy spokojną podpowiedź dopasowaną do brakującego miejsca (np. „Uzupełnij puste pole □” / „Uzupełnij mianownik” / „Wpisz punkt granicy”) — niezależnie od ustawienia podpowiedzi `standardLiveHint`, z awaryjnym ułożeniem w linii wyniku, gdyby brakowało pionowej szczeliny.
7. **Jakość mobilna i dostępność:**
   - Cele dotykowe ≥ 44 px na szerokościach od 320 px (6 kolumn na 375 px = ~54 px szerokości; na 320 px = ~46 px).
   - Wizualne rozróżnienie cyfr (`0–9`, `,`) i operatorów/funkcji subtelnym tonem tła z tokenów motywu (jasny i ciemny) — bez ciężkich ramek.
   - Każde `:hover` wyłącznie w `@media (hover: hover) and (pointer: fine)`; natychmiastowa reakcja na dotyk (`:active` `scale(0.96)`, `100–140 ms ease-out`); `touch-action: manipulation`, `user-select: none`, `-webkit-touch-callout: none`.
   - Pełna obsługa klawiatury fizycznej (`Enter`/`Spacja` na klawiszach, `Escape` zamyka dymek, `role="tablist"` / `role="tab"` / `aria-selected` na chipach, czytelne `aria-label` z listą wariantów).

## Poza zakresem (non-goals)
- **Postacie alternatywne wyniku** (np. `π/2` → `90°`, `≈ 1,5708`; `0,5` ↔ `1/2`, notacja naukowa pod wynikiem) — zaplanowane jako osobna paczka (Etap 1b) po przetestowaniu klawiatury na iPhonie.
- **Pełny edytor WYSIWYG `<math-field>`** — nie dokładamy ciężkiej biblioteki edytora; pole `#calcExpr` musi dalej bezbłędnie obsługiwać polski język naturalny (`100 zł + 23% vat`, daty, waluty, jednostki).
- **Tryb „Zdanie” (`body.calc-sentence`)** — zachowuje swój obecny pasek `#calcKeyBar` i ukrywa przełącznik klawiatury bez zmian.
- **Macierze, układy równań jako osobny widget, statystyka zaawansowana** — dodamy dopiero, gdy silnik będzie miał dla nich pełną obsługę.
- **Zmiany w Notatniku, Warsztacie, Komendzie i Skanerze.**

## Anti-goals (czego unikamy)
- Doklejania trzeciej równoległej warstwy klawiatury obok starej — zastępujemy starą implementację `wzory`/`funkcje` jednym czystym mechanizmem w `js/formula-keys.js` + `app.js`.
- Martwych klawiszy (każdy klawisz na każdej zakładce musi realnie liczyć w naszym silniku).
- Wyskakiwania klawiatury systemowej telefonu przy klikaniu klawiszy matematycznych lub strzałek `←`/`→`.
- Skakania wysokości wyświetlacza przy przełączaniu `Liczby ↔ Wzory` lub między 4 zakładkami-chipami.
- Emoji w UI, kodzie i commitach (ikony wyłącznie z naszego sprite'a SVG w `index.html`).

## Szkic układu (klawiatura matematyczna)

```text
┌────────────────────────────────────────────────────────┐
│ [ abc ]        [  ←  ]  [  →  ]     [ AC ]   [  ⌫  ]  │  ← stały pasek (~36 px)
├────────────────────────────────────────────────────────┤
│ [+ − × ÷]   [ f(x) log ]   [ sin cos ]   [ lim ∫ ]    │  ← 4 chipy (~34 px)
├───────┬───────┬───────┬───────┬───────┬────────────────┤
│ (□) · │  □ⁿ · │   7   │   8   │   9   │       ÷ ·      │
├───────┼───────┼───────┼───────┼───────┼────────────────┤
│ □/□ · │  √□ · │   4   │   5   │   6   │       × ·      │
├───────┼───────┼───────┼───────┼───────┼────────────────┤
│  □²   │   x · │   1   │   2   │   3   │       −        │
├───────┼───────┼───────┼───────┼───────┼────────────────┤
│  π  · │   %   │   0   │   ,   │   = · │       +        │
└───────┴───────┴───────┴───────┴───────┴────────────────┘
  · = subtelna kropka w prawym górnym rogu (warianty pod przytrzymaniem)
  Cyfry (0–9, ,) = odróżnione tonem tła; działania i funkcje = tło bazowe; = = akcent
```

(W trybie prostym „Liczby” bez zmian: znany, przestronny układ **4×5** z dużymi klawiszami.)

## Podejścia (rozważone)

1. **Jedna ujednolicona klawiatura z przełącznikiem `Liczby (4×5) ↔ Wzory (pasek + 4 chipy + 4 rzędy)` i szablonami `□` w `#calcExpr` (wybrane)**
   - *Zalety:* zachowuje prostotę domyślnego kalkulatora dla codziennych użytkowników (kluczowa przewaga nad Photomathem); zero ciężkich zależności; język naturalny po polsku działa w tym samym polu; stała wysokość obu klawiatur (0 px skoku); rozbudowuje i porządkuje istniejący `js/formula-keys.js` zamiast tworzyć równoległy system.
   - *Koszt:* trzeba starannie napisać obsługę kursora/`□` bez wyskakiwania klawiatury OS i renderowanie pustych pól `□` w `js/expr-to-latex.js`.
2. **Zastąpienie prostego kalkulatora 4×5 gęstą siatką 6×4 dla wszystkich**
   - *Odrzucone:* pogarsza wygodę dla użytkowników liczących proste rachunki; wprost odrzucone przez Mateusza.
3. **Osadzenie pełnego edytora MathLive `<math-field>` jako osobnego pola wejścia**
   - *Odrzucone:* dwa osobne pola wejścia psują przechodzenie między polskim tekstem (`100 zł + 23% vat`) a wzorami, zwiększa rozmiar paczki PWA offline i komplikuje historię/autouzupełnianie/skaner.

## Szczegóły techniczne i decyzje architektoniczne (moje rozstrzygnięcia)

1. **Dane klawiatury (`js/formula-keys.js`, `// @ts-check`):**
   - Jedno źródło prawdy bez DOM: `TABS` (`basic`, `fn`, `trig`, `calc` — kolejność, etykiety, `cols: 6 | 5`), `PAGES` (tablice 24 lub 20 klawiszy), `UTILITY_KEYS` (`abc`, `left`, `right`, `AC`, `⌫`), `EQ`, oraz czyste funkcje logiki szablonów:
     - `insertTemplate(value, selStart, selEnd, key)` → `{ value, selStart, selEnd }` — obsługuje zamianę zaznaczonego `□`, inteligentny ułamek (`□/□` na pustym vs po wyrażeniu), zagnieżdżanie szablonów (np. wstawienie `√□` wewnątrz licznika `□` w `(□)/(□)` daje `(sqrt(□))/(□)` i zaznacza nowe `□`).
     - `moveCursor(value, selStart, selEnd, dir)` → `{ selStart, selEnd }` — skok do następnego/poprzedniego `□`, a jeśli brak `□` w danym kierunku (lub w całym wyrażeniu), krok o 1 znak (z omijaniem krawędzi zaznaczenia naturalnie jak w edytorze).
     - `smartBackspace(value, selStart, selEnd)` → `{ value, selStart, selEnd }` — jeśli zaznaczony fragment: usuwa go; jeśli kursor stoi w środku pustego szablonu `fn(□)` / `(□)/(□)` lub tuż po `□`: usuwa pusty szablon lub przywraca `□` bez zostawiania śmieci; dla zwykłego tekstu usuwa 1 znak przed kursorem.
     - `incompleteHint(value)` → `string | null` — zwraca łagodną, konkretną polską podpowiedź, gdy w polu są puste `□` lub urwany koniec (np. „Uzupełnij mianownik”, „Uzupełnij wykładnik”, „Wpisz punkt granicy”, „Uzupełnij puste pole”).
   - Aktywna zakładka w trybie `wzory` pamiętana w sesji (domyślnie `basic`, wraca na `basic` po przeładowaniu lub zapamiętana w `STATE.settings.calcKeysTab` — decyzja: zapamiętać w pamięci sesji, start zawsze od `basic`, żeby nie gubić cyfr po powrocie).
2. **Obsługa kursora bez wyskakiwania klawiatury telefonu (`app.js`):**
   - Klawiatura utrzymuje pozycję zaznaczenia (`_kbSel`) zsynchronizowaną z `calcExpr.selectionStart / selectionEnd` przy każdym `input`, `click`, `keyup`, `select`.
   - Gdy użytkownik naciska klawisze padu matematycznego (lub `←`/`→`), na `#calcExpr` ustawiane jest `inputmode="none"` (zapobiega wyskakiwaniu klawiatury systemowej na iOS/Androidzie, a jednocześnie pozwala pokazać natywny migający kursor i zaznaczenie `□` bez kruchej nakładki).
   - Przycisk `abc` oraz bezpośrednie stuknięcie w pole `#calcExpr` przełączają `inputmode="text"` i wywołują `calcExpr.focus()` — otwiera się klawiatura systemowa telefonu (do zdań po polsku). Po powrocie do trybu prostego `Liczby` lub opuszczeniu pola `inputmode` wraca na `"text"`.
   - Gdy w polu są `□` i użytkownik zaczyna pisać z klawiatury fizycznej lub systemowej, listener `beforeinput` / `input` podmienia zaznaczone `□`, tak samo jak klawiatura ekranowa.
3. **Mapowanie na istniejącą składnię silnika (bez rozbudowy parserów w tym etapie):**
   - Każdy klawisz mapuje się wprost na składnię, którą nasz silnik już dziś liczy (`test/formula-keys.js` = 100 %):
     - `□/□`: inteligentny ułamek `(□)/(□)` / `/(□)` / `)/(□)`; warianty pod przytrzymaniem: `1/□` (`1/(□)`) oraz `:` (` : ` — szkolne dzielenie ułamków, np. `3/5 : 9/10`).
     - `ⁿ√□`: wstawia `(□)^(1/(□))` (liczy się numerycznie; w `js/expr-to-latex.js` drobny 2-linijkowy warunek rysuje to jako `\sqrt[□]{□}`).
     - `log_□`: wstawia `log_□(□)` (podstawa liczbowa, np. `log_3(9)`).
     - `zaokr.`: wstawia `round(□)` (warianty: `floor(□)`, `ceil(□)`); `min`: `min(□; □)` (warianty: `max(□; □)`, `avg(□; □)`, `sum(□; □)`).
     - `∫ₐᵇ`: wstawia `całka □ od □ do □` (bez `dx`, zgodnie z obecnym `math-calculus.js`), natomiast `dx` służy do całki nieoznaczonej (`całka 2x dx`).
     - Zrezygnowaliśmy z `csc` na karcie Trygonometria (niespójna obsługa stopni w `smart-parser.js`) — wszystkie klawisze na karcie `sin cos` działają spójnie.
4. **Podgląd wzoru z pustymi polami `□` (`js/expr-to-latex.js`):**
   - Przed parsowaniem `exprToLatex(raw, activeSlotIdx)` zamienia kolejne wystąpienia `□` na bezpieczne identyfikatory pomocnicze (np. `qslot0`, `qslot1`… albo dedykowany token), parsuje normalnie przez drzewo `S._core.parse` / `L.detect` / `D.detect`, a w wyjściowym LaTeX-u zamienia je na `\htmlClass{calc-slot calc-slot--active}{\square}` (dla aktywnego pola pod kursorem) i `\htmlClass{calc-slot}{\square}` (dla pozostałych).
   - Dzięki temu zagnieżdżone ułamki, pierwiastki i granice z pustymi polami (np. `(x)/(∛(□))`, `lim x→□ (□)/(□)`) rysują się pięknie i prawdziwie w czasie rzeczywistym, bez osobnego parsera!
   - Jeśli wyrażenie ma także niedomknięty nawias podczas pisania (np. `sqrt(`), podgląd bezpiecznie domyka w kopii albo wraca do zwykłego tekstu bez rzucania błędu.
5. **Dymek wariantów (`.calc-alt-pop`) i przełączanie zakładek:**
   - Warianty w dymku zawierają na pierwszej pozycji **główny klawisz** (oznaczony lekko inaczej lub domyślnie podświetlony na starcie), a obok jego warianty — z wyjątkiem `=`, gdzie głównym gestem przytrzymania i puszczenia na miejscu są **Kroki**, więc w dymku zostaje sam wariant `=` (i ewentualnie etykieta podpowiedzi).
   - Klawisz z 3+ lub dłuższymi wariantami dostaje klasę `.has-alt-dot` (rysuje czystą kropkę przez `::after` w prawym górnym rogu, bez zbędnych elementów DOM); klawisz z 1–2 krótkimi wariantami pokazuje dyskretne mini-napisy `.calc-btn-alt--tr` / `--tl` (z `cornerHint(key)` zwracającym `{ tl?, tr?, dot?: boolean }`).
   - Otwarcie dymka: ustawiane dynamicznie `--pop-origin` (np. `50% 100%` gdy nad klawiszem, `50% 0%` gdy pod) + przejście wyłącznie na `transform` i `opacity` (`140 ms cubic-bezier(0.23, 1, 0.32, 1)`).
   - Przełączanie zakładek: natychmiastowa podmiana zawartości siatki bez ciężkiej animacji układu (wg `emil-design-eng`: częsta akcja klawiaturowa ma reagować błyskawicznie), subtelny `scale(0.97)` na `:active` chipa.
6. **Kompatybilność z obecnym układem (`app.js`, `styles.css`, `index.html`):**
   - Kontener `#calcGrid` dostaje klasę `.calc-grid--wzory` tylko w trybie matematycznym; wewnątrz w trybie `wzory` układ to flex-column (pasek narzędzi + pasek 4 chipów + wewnętrzna siatka `.calc-kb-keys` o `flex: 1; grid-template-rows: repeat(4, minmax(0, 1fr))`), dzięki czemu zewnętrzny `#calcGrid` ma **co do piksela tę samą wysokość** co w trybie prostym 4×5 (`fitCalcLayout` działa bez łatek!).
   - W trybie prostym (`calc`) `#calcGrid` zostaje płaską siatką 4×5 jak w statycznym HTML (pierwszy paint natychmiastowy, zero regresji startu).
   - Zostawiamy istniejące klasy `.calc-keys-toggle` (przełącznik `Wzory` / `Liczby` w `.calc-tools` i `.calc-workspace-bar`), bez duplikowania funkcji w Ustawieniach.

## Co zostaje po stronie wykonawcy (builder)
- Dokładne rozmiary fontów i paddingów na breakpointach (`320 px`, `375 px`, `390 px`, `768 px`, `1024 px+`) pod warunkiem zachowania celów dotykowych ≥ 44 px i braku poziomego przewijania.
- Dobór dokładnych ikon SVG ze sprite'a w `index.html` (albo dodanie brakujących prostych ścieżek Lucide dla `←`, `→`, `⌫` jeśli potrzebne).
- Obsługa powtarzania `⌫` przy przytrzymaniu (np. po 420 ms co 65 ms) oraz skrótu `Escape` / kliknięcia poza dymkiem.
- Dobór dokładnych komunikatów dla `incompleteHint` w typowych przypadkach (`□/□`, `√□`, `□ⁿ`, `lim x→□`, `całka … od □ do □`, `log_□(□)`).

## Kryteria odbioru i weryfikacja
- **Testy jednostkowe Node (`test/formula-keys.js`):**
  - Każdy klawisz i każdy wariant na wszystkich 4 zakładkach (`basic`, `fn`, `trig`, `calc`) po uzupełnieniu pól `□` daje poprawny wynik w prawdziwym `api.evalCalcExpression`.
  - Testy logiki szablonów: wstawianie `□/□` na pustym i po wyrażeniu, zagnieżdżanie (`√□` w liczniku), skoki `←`/`→` między `□`, zastępowanie `□` wpisem, `smartBackspace`, `incompleteHint`.
  - Test `exprToLatex` z `□` (rysuje `\square` i klasę aktywnego pola dla ułamka, pierwiastka, potęgi, granicy, całki).
- **Testy E2E Playwright (`test/e2e/formula-keys.spec.js`):**
  - Przełącznik `Liczby ↔ Wzory` zachowuje dokładnie tę samą wysokość `#calcGrid` (także przy zmianie zakładek) i przeżywa odświeżenie strony.
  - Wpisanie złożonego wzoru samymi klawiszami z użyciem szablonów `□` i strzałek `←`/`→` (np. `lim n→∞ (2n+1)/(6n+5)` → `1/3`, ułamek z pierwiastkiem `√(16)/2` → `2`).
  - Przytrzymanie klawisza z kropką: przesunięcie w bok wybiera wariant, puszczenie na klawiszu zostawia dymek, wyjazd poza zamyka; `=` zachowuje oba gesty (Kroki i wstawienie `=`).
  - Przycisk `abc` przełącza `inputmode="text"` i fokusuje `#calcExpr`, natomiast klawisze matematyczne i strzałki utrzymują `inputmode="none"` (widoczny kursor bez otwierania klawiatury OS).
  - Łagodna podpowiedź przy niepełnym zapisie z `□`, znikająca natychmiast po uzupełnieniu pola.
  - Responsywność bez poziomego scrolla na `320 px`, `375 px` (iPhone SE), `768 px`, `1280 px`, oraz obsługa `prefers-reduced-motion: reduce` i klawiatury fizycznej.
- **Test na prawdziwym telefonie (Mateusz, iPhone):**
  - Płynność gestu przytrzymania i przesunięcia w dymku, brak wyskakiwania klawiatury iOS przy stukaniu klawiszy i strzałek, wygoda 6 kolumn na podstawowej karcie, czytelność kropek w trybie jasnym i ciemnym.
- **Pełne bramki przed wydaniem:** `npm run check`, `npm run lint`, `npm run test:predeploy` (`version.js` + `sync-version`).
