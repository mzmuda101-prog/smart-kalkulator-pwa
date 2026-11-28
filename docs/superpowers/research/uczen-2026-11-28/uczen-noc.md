# Raport: słaby uczeń, partia 2 (uczen2.json, 42 zadania)

Matematyki nie oceniałem (SymPy). Uwagi z uczen-wieczor.md pominięte, chyba że naprawa wyszła źle (oznaczone "naprawa niepełna").
Krytycznych: 0. Poważnych: 17. Drobnych: 22.

## Tabela uwag (poważne)

| id | dział | zadanie (q) | krok k | kategoria | ważność | cytat | czego brakuje | propozycja zapisu |
|---|---|---|---|---|---|---|---|---|
| g028 | granice | √(n⁴+n³)+√(n⁴−n³)−2n² | 5 "Wyłączam liczbę ujemną przed nawias" | dlaczego-falszywe | powazna | why: "Wyłączam liczbę z minusem, żeby w nawiasie $x$ stał na początku, tak jak na dole. Wtedy ten nawias da się skrócić." | Zmienna to n, nie x. "Tak jak na dole" nieprawda (na dole nie ma takiego nawiasu). Nawias NIE jest skracany, zaraz jest mnożony przez sprzężenie. | "Wyłączam −2, żeby w nawiasie został n⁴ − √(n⁸ − n⁶) z plusem przy n⁴. Dla takiej różnicy pierwiastka z liczbą umiem użyć sprzężenia." |
| g028 | granice | j.w. | 3 "Redukujemy wyrazy podobne w liczniku" | skok | powazna | `(√(n⁴ + n³) + √(n⁴ − n³))² − 4n⁴ = (n⁴ + n³) + 2√(n⁸ − n⁶) + (n⁴ − n³) − 4n⁴ = 2√(n⁸ − n⁶) − 2n⁴` | Nie widać (n⁴+n³)(n⁴−n³) = n⁸ − n⁶ pod pierwiastkiem ani n³ − n³ = 0 i n⁴ + n⁴ − 4n⁴ = −2n⁴. Etykieta "Redukujemy" opisuje też rozwijanie kwadratu. | Dopisać: `2√((n⁴ + n³)(n⁴ − n³)) = 2√(n⁸ − n⁶)`, potem `(n⁴ + n³) + (n⁴ − n³) − 4n⁴ = 2n⁴ − 4n⁴ = −2n⁴`. Etykieta: "Rozwijam kwadrat sumy i redukuję". |
| g029, g030 | granice | ∛(n³+8n²)−∛(n³+2n²); ∛(8n³+5n²)−∛(8n³−4n²) | 2 (a² = …^(2/3)) oraz 5/6 "Wyciągamy n spod pierwiastka" | skok / zargon | powazna | k2: `a² = (n³ + 8n²)^(2/3)`; k5: `(n³ + 8n²)^(2/3) = (n³(1 + 8/n))^(2/3) = n²(1 + 8/n)^(2/3)`; why: "…jej pierwiastek wychodzi przed znak pierwiastka."; dymek: "√8 = 2√2 … √(4n²+2)" | Zapis a² = (…)^(2/3) pojawia się bez wyjaśnienia (a to ∛, a² to kwadrat pierwiastka sześciennego). Nie widać (n³)^(2/3) = n². Why i dymek mówią o pierwiastku kwadratowym, a tu jest potęga 2/3. | k2: `a² = (∛(n³ + 8n²))² = (n³ + 8n²)^(2/3)`. k5: `(n³(1 + 8/n))^(2/3) = (n³)^(2/3) · (1 + 8/n)^(2/3) = n² · (1 + 8/n)^(2/3)`, dopisek `(n³)^(2/3) = (∛(n³))² = n²`. Why: "Potęga iloczynu to iloczyn potęg; z n³ zostaje n²." |
| g030 | granice | ∛(8n³+5n²)−∛(8n³−4n²) | 2 "Wyłączam liczbę spod pierwiastka" | dlaczego-falszywe / skok | powazna | `∛(8n³ − 4n²) = ∛4∛(2n³ − n²)`; why: "…rozbijam pierwiastek na dwa, nawet gdy ten dzielnik nie jest kwadratem." | Dla ∛ liczy się sześcian, nie kwadrat. Nie widać 8n³ − 4n² = 4(2n³ − n²). Nie wiadomo, po co to robić (pierwszy pierwiastek zostaje bez zmian). | `8n³ − 4n² = 4(2n³ − n²)`, więc `∛(8n³ − 4n²) = ∛4 · ∛(2n³ − n²)`. Why: "Z pierwiastka sześciennego wyjdzie liczba, jeśli pod nim stoi sześcian; 4 nim nie jest, więc zostaje jako ∛4." (i uzasadnić cel albo usunąć krok) |
| g030 | granice | j.w. | 3 "Mnożymy przez sprzężenie" | skok | powazna | `ab = ∛4∛(16n⁶ + 2n⁵ − 5n⁴)` | W g029 iloczyn jest rozpisany, tu nie: (8n³+5n²)(2n³−n²) = 16n⁶ − 8n⁵ + 10n⁵ − 5n⁴ w głowie. | `(8n³ + 5n²)(2n³ − n²) = 16n⁶ − 8n⁵ + 10n⁵ − 5n⁴ = 16n⁶ + 2n⁵ − 5n⁴` |
| g076 | granice | de l'Hospital, wielomiany | 2 oraz 11 | skok | powazna | k2: `= lim(x→−1) (9x² + 16x + 7)/(2(4x³ + 6x² − 3x − 5))`; k11: `lim(x→−1) (1/2)(9x + 7)(x + 1)/((x + 1)(4x² + 2x − 5))` | 8x³+12x²−6x−10 = 2(4x³+6x²−3x−5) bez słowa, a w k11 nagle czynnik 1/2 (skąd?). Why k11 o nim nie wspomina. Pochodne wielomianów (3x³ → 9x²) też bez śladu. | k2: `8x³ + 12x² − 6x − 10 = 2(4x³ + 6x² − 3x − 5)`; k11 why: "Dwójka z mianownika zostaje jako 1/2 przed ułamkiem." |
| g077 | granice | Schemat Hornera | 2 | skok | powazna | `⟦(3x² + 5x + 2) : (x + 1)⟧ = 3x + 2` i `⟦(2x³ + 2x² − 5x − 5) : (x + 1)⟧ = 2x² − 5`; why: "Liczba −1 zeruje licznik i mianownik, więc oba dzielą się przez (x+1)." | Why tłumaczy tylko pierwsze dzielenie. Dlaczego dzielimy wynik jeszcze raz (czy −1 zeruje 3x²+5x+2 i 2x³+2x²−5x−5), nie jest pokazane. | Przed drugą tabelką: `3 · (−1)² + 5 · (−1) + 2 = 3 − 5 + 2 = 0`, `2 · (−1)³ + 2 · (−1)² − 5 · (−1) − 5 = −2 + 2 + 5 − 5 = 0`; why: "Sprawdzam, czy −1 zeruje też wynik. Zeruje, więc dzielę drugi raz." |
| e016 | równania | 4^x − 3·2^x + 2 = 0 | 2 | skok (naprawa niepełna) | powazna | `4^x = (2²)^x = ⟦(2^x)²⟧` | Przejście (2²)^x → (2^x)² wymaga reguły (a^m)^n = a^(mn) = (a^n)^m, nigdzie niepokazanej (dymek mówi o podstawieniu t). | `4^x = (2²)^x = 2^(2x) = (2^x)²` |
| e048 | równania | x/2+y/3=2, x−y=1 (przeciwne wsp.) | 7 "Opuszczam nawiasy" | dlaczego-falszywe / skok | powazna | `7/5 + (1/3)y = 2`; why: "Bez nawiasów widać, które wyrazy są podobne…"; dymek: "Czynnik sprzed nawiasu trafia do każdego wyrazu w środku." | Nie ma żadnego nawiasu. Naprawdę liczone jest 1/2 · 14/5 = 7/5. Etykieta, why i dymek opisują inną operację. | Etykieta: "Mnożę 1/2 przez 14/5". Zapis: `(1/2) · (14/5) = 14/10 = 7/5`. |
| e026, e027, e050, e051, e052, e055, e056 | równania | równania trygonometryczne | "Odczytuję kąt z tablicy" | dlaczego-falszywe / skok | powazna | e026 k9: `sin(−π/6) = −sin(π/6) = −1/2`; e051: `cos(2π/3) = −cos(π/3) = −1/2`; e027 k9 i e055: `cos(π) = −cos(0) = −1`; e052: `tg(−π/3) = −tg(π/3)`; dymek: "Dla kątów π/6, π/4 i π/3 wartości … są dokładne" | Dymek mówi, że w tablicy są tylko π/6, π/4, π/3, a krok pokazuje −π/6, 2π/3, π. Reguły sin(−α) = −sin α, cos(π−α) = −cos α nigdzie nie podano; 2π/3 = π − π/3 niewidoczne. cos(π) = −cos(0) to dziwny zapis (uczeń zna cos π = −1 wprost). | e051: `2π/3 = π − π/3,  cos(π − α) = −cos α,  więc cos(2π/3) = −cos(π/3) = −1/2`. e026: `sin(−α) = −sin α,  więc sin(−π/6) = −sin(π/6) = −1/2`. e055/e027: `cos(π) = −1` (z tablicy, bez −cos 0). Etykieta: "Dobieram kąt" zamiast "z tablicy". |
| z010, z012, z014, z038 | rozkład | x²−0,25; x²−1/4; 4x²−0,25; (x²−0,25)/(x−0,5) | 2 "Wyłączam wspólny czynnik przed nawias" | skok / dlaczego-falszywe | powazna | `x² − 0,25 = ⟦0,25(4x² − 1)⟧`; why: "…po wyjęciu wspólnej części w nawiasie zostaje prostsze wyrażenie."; dymek: "Jeśli każdy składnik sumy ma ten sam czynnik…" | x² nie ma widocznego czynnika 0,25: potrzeba x² = 0,25 · 4x² i 0,25 = 0,25 · 1. Dymek jest tu nieprawdziwy ("każdy składnik ma ten sam czynnik"), a "prostsze" jest wątpliwe (kolejny krok i tak liczy z kwadratami). Brak powodu, po co (zaraz wracamy do (x−0,5)(x+0,5)). | `0,25 · 4x² = x²,  0,25 · 1 = 0,25,  więc x² − 0,25 = 0,25(4x² − 1)`; why: "Chcę mieć w nawiasie 4x² − 1, bo to różnica kwadratów (2x)² − 1²." |
| z010, z012, z014, z038 | rozkład | j.w. | 4 "Składam całość" | dlaczego-falszywe | powazna | `x² − 0,25 = 0,25(2x − 1)(2x + 1)`; dymek "Postać iloczynowa": "Każde miejsce zerowe x₁, x₂ daje nawias (x − x₁). Przed nawiasami stoi liczba a przy x²." | Wzór z dymku to a(x − x₁)(x − x₂), a tu nawiasy (2x−1)(2x+1) i liczba 0,25, nie 1 (współczynnik przy x²). Dymek nie pasuje do kroku (ten sam błąd co z023 z wieczoru, dymek w z029 już poprawiony, tu nie). | Użyć dymka "Rozkład wielomianu na czynniki" (jak w z029 k5) albo dymek: "Zbieram wyniki: liczba z pierwszego kroku razy nawiasy z drugiego." |
| z010, z012, z014 | rozkład | j.w. | 5 "Wciągam liczbę do nawiasów" | skok | powazna | `0,25(2x − 1)(2x + 1) = 0,5(2x − 1) · 0,5(2x + 1) = (x − 0,5)(x + 0,5)`; why: "Dzielę liczbę sprzed iloczynu na dwa równe czynniki…" | Skąd 0,25 = 0,5 · 0,5 (pierwiastek!) nie jest pokazane; uczeń sam nie znajdzie takiego rozbicia dla 0,36 lub 1/9. 0,5(2x−1) = x − 0,5 w głowie. | `0,25 = 0,5 · 0,5`, potem `0,5(2x − 1) = 0,5 · 2x − 0,5 · 1 = x − 0,5`, `0,5(2x + 1) = x + 0,5`. Why: "Rozbijam 0,25 na 0,5 · 0,5 (bo 0,5² = 0,25) i wymnażam przez każdy nawias." |
| z038 | rozkład/uproszczenie | (x²−0,25)/(x−0,5) | 5 "Wyłączam wspólny czynnik przed nawias w mianowniku" | dlaczego-falszywe | powazna | `x − 0,5 = ⟦0,5(2x − 1)⟧`; why: "Wszystkie wyrazy tego wielomianu mają wspólną część; po jej wyjęciu w nawiasie zostaje prostsze wyrażenie." | Prawdziwy powód to dopasowanie nawiasu do (2x − 1) z licznika; "wspólna część" jest nieprawdziwa (x i 0,5 jej nie mają). x/0,5 = 2x w głowie. | Why: "Chcę w mianowniku ten sam nawias (2x − 1) co w liczniku, żeby go skrócić." Zapis: `0,5 · 2x = x,  0,5 · 1 = 0,5,  więc x − 0,5 = 0,5(2x − 1)`. |
| g114 | granice | arcsin(2x)/x, de l'Hospital | 2 | skok | powazna | `= lim(x→0) (2/√(1 − 4x²))/(1)` | Pochodna arcsin(2x) = 2/√(1−(2x)²) nie jest uzasadniona (brak wzoru (arcsin u)′ = u′/√(1−u²), brak (2x)² = 4x²). Why: "Pochodne … są prostsze od nich samych" jest wątpliwe (pochodna arcsin jest bardziej złożona). | `(arcsin u)′ = u′/√(1 − u²),  u = 2x,  u′ = 2,  (2x)² = 4x²`, więc `(arcsin(2x))′ = 2/√(1 − 4x²)`. Why: "Pochodna z licznika nie ma już symbolu 0/0, więc da się policzyć granicę." |
| g121 | granice | (x−sin x)/x³ | 2 i 3 | skok / nieczytelne | powazna | k2: `= lim(x→0) −(cos(x) − 1)/(3x²)`; k3: `⟦(−(cos(x) − 1)/3)′/(x²)′⟧` | Przepisanie (1 − cos x) na −(cos x − 1) bez powodu i bez słowa, potem 3 z mianownika przeniesione do licznika (−(cos x −1)/3 nad x²) bez wyjaśnienia. Why mówi tylko o symbolu 0/0. Uczeń nie wie, po co ten minus i skąd /3 w liczniku. | Usunąć krok z minusem (pochodna (1 − cos x)′ = sin x wprost) albo uzasadnić. k3: `(1 − cos x)/(3x²) = (1/3) · (1 − cos x)/x²`, potem `((1 − cos x)′)/((x²)′) = sin x/(2x)`. |
| a018 | analiza | pochodna x²·sin(2x) | 4 i 8 | nieczytelne | powazna | k2: `u = x²,  v = sin(2x)`; k4: `u = 2x,  (sin(u))′ = cos(u)`; k8: `u′ = 2x,  v′ = 2 · cos(2x)` | Litera u oznacza najpierw x², potem 2x; a w k8 "u′ = 2x" (to pochodna x², ale 2x jest też "u" z k4). Uczeń zgubi się, które u. | W k4 użyć innej litery: `w = 2x,  (sin w)′ = cos w`. |

## Drobne (22; bez pełnych cytatów)

| id | krok | uwaga |
|---|---|---|
| g009 | 4 | 5⁵ = 3125 niewidoczne (dopisek `2² · 5⁵ = 4 · 3125 = 12500` bierze 3125 jako znane); k3 przestawia czynniki bez słowa. Reszta dopisków (12500/576 = (4 · 3125)/(4 · 144) = 3125/144) czysta i zgodna. |
| g027 | 7 | `9n − 1 = n(9 − 1/n)` i `√ + √` jako `n(√ + √)` w głowie. |
| g027, g028 | 6/10 | dymek "Liczba spod pierwiastka przed pierwiastek" przykłady √8, √(4n²+2) nie pasują do wyłączania n² spod pierwiastka (tu n² jest kwadratem, wychodzi n). |
| g028 | 9 | why "a liczby od razu skracam": żadne liczby się tu nie skracają (−2 · n⁶ zostaje). |
| g028 | 11 | podstawienie wyników k10 do nawiasów w głowie, podwójny nawias `((√ + √) + 2)`. |
| g030 | 9 | `∛64 = 4` bez słowa (8^(2/3) = 4 ma dopisek, ∛64 nie). |
| g075, g076 | 10 / 8 | `3(x + 2/3) = 3x + 2` i `9(x + 7/9) = 9x + 7` bez mnożenia 3 · 2/3; why "bo tak zapisuje się czynniki" nic nie tłumaczy. |
| g075, g077 | 9, 15 / 3 | `(x + 1)(x + 1)` scalane w `(x + 1)²` bez słowa. |
| g113 | 2 | czynnik ·2 pojawia się bez zapisu `arcsin(2x)/x = arcsin(2x)/(2x) · 2`; dymek tego nie mówi. |
| g114 | 2 | why "pochodne … prostsze": wątpliwe (patrz poważne), w tabeli zgłoszone razem. |
| g121 | 4 | `sin(x)/(6x) = sin(x)/x · 1/6` i dziwny zapis `u = x → 0`. |
| e015 | 3 | why "Łączę to równanie z drugim z nowych równań…": "to równanie" bez wskazania (III′), "ta niewiadoma" bez wskazania (y). Lepiej: "Mnożę III′ przez 3 i dodaję do II′, żeby y się skróciło." |
| e015 | 2, 7 | wynik `−3y − z = −9` jako sam wynik (bez (2x − y + z) − (2x + 2y + 2z)); `y = −4 + 6` bez `y − 6 = −4`. |
| e026, e027, e030 | 2 | nazwa dymka "Podstawienie t w równaniu trygonometrycznym" i opis "gdy jest tylko sin x i jego kwadrat" użyty dla cos x. |
| e045, e046 | 4 | `4/1,75 = 4 : (7/4)` i `−1,5/(−1,75) = (3/2) : (7/4)`: konwersja 1,75 = 7/4 i skrócenie minusów bez słowa (w e044 jest, tu nie); dzielenie przez ułamek = mnożenie przez odwrotność nie padło. |
| e048, e049 | 5 | `(7/3) : (5/6) = 7/3 · 6/5` i `(−7/3) : (−5/6)`: why ogólne ("niewiadoma zostaje sama"), nie mówi o odwróceniu ułamka; minusy znikają bez słowa. |
| e047 | 10 | `y = (14/5) − 1 = 9/5` bez 14/5 − 5/5. |
| e120 | 4 | `x = π/12 + kπ lub x = 5π/12 + kπ`: dzielenie przez 2 (5π/6 : 2) tylko jako wynik. |
| z009 | 2 | `0,25 = 0,5²` pokazane od tyłu, skąd 0,5 (√0,25) nie wynika. |
| z038 | 6 | dymek "Dziedzina równania" (… rozwiązanie spoza niej odrzucamy) dla wyrażenia, nie równania. |
| z038 | 7 | `0,25/0,5 = 0,5` w głowie: `0,25(2x − 1)(2x + 1)/(0,5(2x − 1)) = (2x + 1)/2`. |
| g029, g030 | 8/9 | tylko k2 wspomina "pierwiastki ∛"; k8 g029 `1^(2/3) = (∛1)² = 1` dobre, ale pierwszy zapis (…)^(2/3) bez objaśnienia (patrz poważne). |

(Wiersze zbiorcze są liczone raz, mimo że dotyczą kilku zadań.)

## Sprawdzone i bez uwag (nowe kroki, które wyszły dobrze)

- g075/g076 linie z liczbą wstawioną do pochodnych na końcu kroku (`9 · (−1)² + 16 · (−1) + 7 = 9 − 16 + 7 = 0`, `8 · (−1)³ + … = 0`) oraz g121 (`1 − cos(0) = 1 − 1 = 0`, `sin(0)/3 = 0/3 = 0`): rachunki poprawne i zgodne z why.
- g027 k4 "Redukujemy wyrazy podobne w liczniku" i k3 "Mnożymy przez sprzężenie" z ab = ∛…: pełne rozpisanie (g029 `ab = ∛(n⁶ + 2n⁵ + 8n⁵ + 16n⁴)`).
- Dopisek `8^(2/3) = (∛8)² = 2² = 4` i `1^(2/3) = (∛1)² = 1`: dobre.
- e044 k8 `1,75 = 7/4, więc mnożę przez 4/7`: naprawa wyszła dobrze, why zgodny.
- e047/e048/e049 "Zapisuję ułamki przy niewiadomych jako liczby": etykieta i why zgodne z krokiem (naprawa dymka wyszła dobrze).
- e015 k4 "Zapisuję układ schodkowy" z nazwami I, III′, II″: nazwy zgodne z położeniem, why prawdziwy ("W ostatniej została jedna litera"), dymek już nie przeczy. e015 "2 · I" ze znakiem plus: zgodne z "II − 2 · I".
- e050/e011/e026 "Zapisuję wszystkie rozwiązania": `π − (−π/6) = 7π/6` i why zgodne; e053/e054 "co π" prawdziwe.
- z029 k5 "Składam całość" i dymek "Rozkład wielomianu na czynniki": naprawa wyszła dobrze.
- g075 k9/k15 "Składam całość w liczniku/mianowniku" z dymkiem "Rozkład wielomianu na czynniki": zgodne.
- Tabelki Hornera (g075, g076, g077): wszystkie liczby zgodne z `here` i tekstem.

## Interaktywność (wszystkie zadania)

- g009: stuknięcie `n¹⁰/n¹¹` pokazałoby 1/n, stuknięcie `12500/576` rozpisanie dopisku; stuknięcie `[∞/∞]` tabelkę n = 10, 100, 1000.
- g027, g028: stuknięcie `n² + 9n − (n² + 1)` pokazałoby (a−b)(a+b) = a² − b² z podstawionymi a, b; stuknięcie `n√(1 + 9/n)` pokazałoby √(n²) = n dla n > 0.
- g029, g030: stuknięcie `(…)^(2/3)` pokazałoby `(∛x)² = x^(2/3)`; stuknięcie `4^(2/3)` pokazałoby `(∛4)²`; stuknięcie `a² + ab + b²` pokazałoby wartości a, b.
- g075, g076, g077: stuknięcie `(x + 1)` w Hornerze pokazałoby tabelkę; stuknięcie `3(x + 2/3)` pokazałoby 3x + 3 · 2/3; stuknięcie "1/2" w g076 pokazałoby skąd (wyłączona 2).
- e011, e026, e027, e030, e050–e056, e118–e120: stuknięcie kąta pokazałoby okrąg jednostkowy z oboma rozwiązaniami (π−α, −α); stuknięcie `π/6` pokazałoby 30°; stuknięcie `2kπ` pokazałoby kilka k (k = −1, 0, 1).
- e015: stuknięcie `II′`, `III′`, `II″` podświetliłoby linię; stuknięcie `II − 2 · I` rozpisałoby odejmowanie kolumna po kolumnie.
- e016: stuknięcie `(2^x)²` pokazałoby `2^(2x) = (2^x)²`.
- e044–e049: stuknięcie `1,75` pokazałoby 7/4; stuknięcie `W`, `Wx`, `Wy` macierz z przekątnymi; stuknięcie `4 : (7/4)` odwrócenie ułamka.
- z009–z014, z029, z038: stuknięcie `0,25(2x − 1)(2x + 1)` pokazałoby mnożenie z powrotem do x² − 0,25; stuknięcie `x = 0,5` pokazałoby zastrzeżenie (mianownik 0).
- g113, g114, g121: stuknięcie liczby wstawionej (`2 · 0`, `0³`) pokazałoby 0/0 w pochodnych; stuknięcie `2/√(1 − 4x²)` pokazałoby wzór na pochodną arcsin.
- a018: stuknięcie `u′ · v + u · v′` pokazałoby kolorowane u, v, u′, v′.

## Pytanie obowiązkowe: "Czy umiałbym rozwiązać podobne zadanie sam?"

- g009: tak, schemat wyłączania n i dopisków jest kompletny.
- g027: tak, dwa razy ten sam schemat ze sprzężeniem.
- g028: nie do końca: iloczyn pod pierwiastkiem i fałszywe why przy wyłączaniu −2.
- g029: nie do końca: zapis (…)^(2/3) i (n³)^(2/3) = n² niewyjaśnione.
- g030: nie: krok z ∛4 niejasny, iloczyn ab niepokazany.
- g075: tak, po poprawieniu why przy "Wciągam".
- g076: nie do końca: skąd 1/2 i dlaczego pochodne tak wyglądają.
- g077: nie do końca: nie wiem, kiedy dzielić drugi raz.
- e011: tak.
- e015: tak, układ schodkowy jest już czytelny.
- e016: nie do końca: (2²)^x = (2^x)².
- e026: nie do końca: sin(−π/6) = −sin(π/6) bez reguły.
- e027: nie do końca: cos(π) = −cos(0).
- e030: tak.
- e044: tak.
- e045: tak, ale 1,75 = 7/4 trzeba wiedzieć.
- e046: tak, j.w.
- e047: tak.
- e048: nie do końca: krok "Opuszczam nawiasy" bez nawiasów.
- e049: tak.
- z009: tak.
- z010: nie: skąd 0,25 i jak rozbić 0,25 na 0,5 · 0,5.
- z011: tak.
- z012: nie: j.w.
- z013: tak.
- z014: nie: j.w.
- e050: nie do końca: reguła sin(−α).
- e051: nie: cos(2π/3) = −cos(π/3) bez reguły.
- e052: nie do końca: tg(−α).
- e053: tak.
- e054: tak.
- e055: nie do końca: dziwny zapis cos(π) = −cos(0).
- e056: nie do końca: j.w. dla sin(−π/2).
- g113: tak, po dopisaniu czynnika 2.
- g114: nie: pochodna arcsin(2x) bez wzoru.
- g121: nie: minus i /3 w liczniku.
- z029: tak.
- z038: nie: dlaczego wyciągam 0,5 w mianowniku.
- e118: tak.
- e119: tak.
- e120: tak, dzielenie przez 2 trzeba odgadnąć.
- a018: nie do końca: dwa razy litera u.

## Licznik

Wiersze poważne: 17 (zbiorcze liczone raz), drobne: 22, krytyczne: 0. Zadania bez uwag poza interaktywnością: g009 (tylko drobne), e011, e030, e053, e054, e118, e119, z011, z013, z029 (bez uwag: 8, licząc te bez żadnego wpisu).
