# Słaby uczeń: szczegóły zwinięte (v1.06.28), granice

Dane: kroki-uczen-szczegoly.json, 14 zadań z ⟪…⟫/↳n (g001-g004, g008, g016, g020-g022, g025-g027, g106, g107).

| id | dział | zadanie (q) | krok k | kategoria | ważność | cytat | czego brakuje | propozycja zapisu |
|---|---|---|---|---|---|---|---|---|
| g025, g107 (te same w g026) | granice | √n/(√(n²+7n√n+4)−√(n²+3n√n+1)) | k2 | nieczytelne (błąd zapisu w głównym toku) | poważna | `= lim(n→∞) (⦃√(n² + 7n√n + 4)⦄ + ⦅√(n² + 3n√n + 1)⦆)/(⟦n² + 7n√n + 4 − (n² + 3n√n + 1)⟧)` zaraz po `lim … ⟪√n(⦃a⦄ + ⦅b⦆)/(⦃a⦄² − ⦅b⦆²)⟫` | Druga linia gubi czynnik √n z licznika (w g026: czynnik (√(n+5)−√(n+3))); uczeń widzi "=" między wyrażeniami różnymi, a w k3 √n wraca. | `= lim(n→∞) √n(⦃√(…)⦄ + ⦅√(…)⦆)/(⟦n² + 7n√n + 4 − (n² + 3n√n + 1)⟧)` (g026: z czynnikiem `(√(n + 5) − √(n + 3))`) |
| g021, g022, g026, g027, g025, g106, g107 | granice | wszystkie ze sprzężeniem | k2 (g027: k3, k10; g026: k2, k4) | skok | drobna | `↳1 √(2n + 5) − √(2n + 1) = (√(2n + 5) − √(2n + 1))(√(2n + 5) + √(2n + 1))/(√(2n + 5) + √(2n + 1))`, a w głównym `= (⟦2n + 5 − (2n + 1)⟧)/(…)` | Po rozwinięciu brakuje ostatniego kroku: (a−b)(a+b) = a²−b² i (√X)² = X, czyli skąd w liczniku same wyrażenia pod pierwiastkami. Ramka ⟦⟧ daje wzór, ale podstawienia nie widać. | dopisać do ↳1: `= (√(2n+5))² − (√(2n+1))²)/(…) = (2n + 5 − (2n + 1))/(√(2n + 5) + √(2n + 1))` |
| g025, g107 | granice | √n/(√(n²+…)−√(n²+…)) | k5 | skok / schowane | powazna | `⟪n√n(√(1 + 7/√n + 4/n²) + …)/(n√n(4 + 3/(n√n)))⟫`; `↳1 √n(√(n² + 7n√n + 4) + …) = √n · n(…) = n√n(…)` | ↳1 tłumaczy tylko licznik. Mianownik `4n√n + 3 = n√n(4 + 3/(n√n))` (g107: `n√n − 3 = n√n(1 − 3/(n√n))`) nie ma żadnej linii: wyłączenie n√n z dwóch składników, w tym 3/(n√n), to rachunek w głowie. | `↳1 4n√n + 3 = n√n(4n√n/(n√n) + 3/(n√n)) = n√n(4 + 3/(n√n))` (g107: `n√n − 3 = n√n(n√n/(n√n) − 3/(n√n)) = n√n(1 − 3/(n√n))`) |
| g022 | granice | √(3n²+17n)−√(3n²+5n) | k8 | schowane | drobna | `→ 12/(√(3 + 0) + √(3 + 0)) = ⟪2√3⟫` + `↳1 … = 6/√3 = 6/√3 · √3/√3 = 6√3/(√3 · √3) = 6√3/3 = 2√3` | Usuwanie niewymierności (6/√3 → 2√3) siedzi całe pod wynikiem. W g021 k7 ten sam rachunek jest wypisany w głównym toku, więc zasada jest niespójna. Czytelne tylko, jeśli uczeń domyśli się, że ma stuknąć w wynik. | W głównym toku zostawić `= 12/(2√3) = 6/√3` i tylko rozwinięcie `· √3/√3` schować pod ⟪2√3⟫; albo ujednolicić z g021 |
| g021 | granice | √(2n+5)−√(2n+1) | k7 | nieczytelne | drobna | `→ 1/√n · 4/(√(2 + 0) + √(2 + 0)) = 1/√n · 4/(√2 + √2) = … = √2 · 1/√n → 0` | Jedna linia z ok. 9 znakami "=" i czynnikiem 1/√n, trudna do przeczytania; rachunek usuwania niewymierności niezwinięty, choć w g022 jest zwinięty. | Rozbić na 2-3 linie, a 4/(2√2) → 2√2 schować pod ⟪ ⟫ jak w g022 |
| g021 | granice | √(2n+5)−√(2n+1) | k6 | dlaczego-falszywe | drobna | `Góra i dół mają różne potęgi, więc każdą wyciągamy osobno.` | W tym zadaniu licznik to stała 4, więc "góra i dół" nie pasuje (zdanie z innego typu zadań). | `Z obu pierwiastków wyciągamy √n przed nawias, żeby zostały pierwiastki z liczb i ułamków.` (zob. k5: √n już jest wyciągnięte, więc to raczej łączenie √n przed nawias) |
| g027 | granice | √(n²+9n)−2√(n²+1)+√(n²+5n) | k17 | skok | drobna | `→ 9/2 + 5/2 = 7` | Dodanie dwóch ułamków o tym samym mianowniku w jednym kroku (to nie szczegół, ale na tym samym torze). | `= (9 + 5)/2 = 14/2 = 7` |

## Pozostałe sprawdzone szczegóły (bez uwag)
- Wyłączanie n^k przed nawias (g001-g004, g016, g020 k4): ↳ pokazują pełny rachunek `2n + 1 = n(2n/n + 1/n) = n(2 + 1/n)`, bez skoków. Mianownik i licznik oba mają linię ↳.
- Wartości końcowe `⟪1/3⟫`, `⟪2⟫`, `⟪3⟫`, `⟪1/8⟫`, `⟪1/2⟫`, `⟪1/4⟫`, `⟪9/2⟫`, `⟪5/2⟫`, `⟪2√3⟫`: ↳ wypisują podstawienie i redukcję liczb (np. `3² · 4/(2² · 3) = 36/12 = 3`), bez skoków. W głównym toku widać `→ (…+0)/(…+0) = ⟪wynik⟫`, więc uczeń wie, gdzie stuknąć. Dla prostych przypadków (g001: 2/6=1/3, g003: 8/4=2) schowanie jest zbędne, ale nieszkodliwe.
- g008 k2 i g020 k7 mają długie linie (nieczytelne, drobna), ale nie dotyczą szczegółów.

## Interaktywność (stuknięcie)
- ⟪wynik granicy⟫ pod k "Wyrazy z n … dążą do 0": już odsłania podstawienie (działa).
- ⟪sprzężenie⟫: dobrze byłoby odsłonić też (√X)² = X (patrz uwaga o skoku).
- Dla k5 w g025/g107: stuknięcie mianownika powinno pokazać wyłączenie n√n z `4n√n + 3`.

## Zadania bez uwag
g001, g002, g003, g004, g008, g016, g020 (7 z 14).

## Czy umiałbym rozwiązać podobne zadanie sam, tylko z tych kroków?
- g001: tak, wyłączanie n i granice 1/n pokazane.
- g002: tak.
- g003: tak.
- g004: tak.
- g008: tak, potęgi nawiasów wyłączone w głównym toku.
- g016: tak.
- g020: tak, logarytm i podstawienie widoczne.
- g021: tak, ale po rozwinięciu a²−b² trzeba domyślić się (√X)²=X.
- g022: tak, po rozwinięciu wyniku widać usuwanie niewymierności.
- g025: nie do końca, brak √n w drugiej linii k2 i brak wyłączenia n√n z mianownika w k5.
- g026: tak z trudem, ta sama usterka w k2 (zgubiony czynnik).
- g027: tak.
- g106: tak (tylko skok a²−b² jak wyżej).
- g107: nie do końca, jak g025.

## Główny tok bez rozwijania
Główny tok jest w zasadzie czytelny (wiadomo, gdzie stuknąć), z wyjątkiem g025/g026/g107 k2, gdzie sam zapis w głównym toku gubi czynnik z licznika.
