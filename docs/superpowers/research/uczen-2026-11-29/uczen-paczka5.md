# Słaby uczeń: paczka 5 (v1.06.05, wiersz S170), 16 zadań

Wejście: `scripts/steps-check/kroki-uczen-paczka5.json`. Każdy krok odtwarzałem ołówkiem tylko z jego `math`, `why`, dymka i tabelki.

## Wynik główny: czy nowe wiersze są fałszywe lub mylące?

- Fałszywych wierszy nie znalazłem. Nowe rachunki (n∛n = n^(4/3), 4/3 − 1/4 = 13/12, (4n + 5)², 2⁻³ = 4^(−3/2), √8 = 2√2, (n + 3 − 3)/(n + 3), n²·n = n³, wyznaczniki z c₁ i c₂, A · (−1)) są prawdziwe i czytelne.
- Wiersza bez lewej strony, który zmienia sens, nie ma. Zostaje drobny `e^(−6) = 1/e⁶` (g040 k8).
- Zły nawias: jeden mylący zapis, który był już w paczce 4 i nie został ruszony: `ln|x − 1|/2` (a031 k6-k8) da się przeczytać jako `ln(|x − 1|/2)`. Przy tym odczycie wynik końcowy byłby inny (N01, poważna).
- Zbyt gęsto: g015 k3 (17 linii bez podziału na licznik i mianownik) i długa linia k4.

## Stan uwag U01-U10 z paczki 4

| uwaga | stan | dowód |
|---|---|---|
| U01 g015 n∛n = n^(4/3) | NAPRAWIONA | k3: `n∛n = n · n^(1/3) = n^(4/3)`, `∜n = n^(1/4)`, `n∜n = n · n^(1/4) = n^(5/4)`, `√n = n^(1/2)`. Zostaje drobiazg: k2 używa `n^(5/4)` zanim k3 to wyjaśni, i brak `n⁴ = n³ · n` (N03) |
| U02 g015 odejmowanie wykładników | NAPRAWIONA | `4/3 − 1/4 = 16/12 − 3/12 = 13/12`, `4/3 − 5/4 = 16/12 − 15/12 = 1/12` i pozostałe |
| U03 g020 (4n + 5)² | NAPRAWIONA | k4: `(4n + 5)² = (n(4n/n + 5/n))² = n²(4 + 5/n)²` |
| U04 g020 skąd −3/2 | NAPRAWIONA | k7: `1/8 = 2^(−3)`, `4^x = (2²)^x = 2^(2x), 2x = −3, x = −3/2`. Zostaje kolejność (wynik stoi przed wyprowadzeniem) i brak `log₄(4^x) = x` (N07) |
| U05 g033 fałszywe „dlaczego” | NAPRAWIONA | k5 (dawniej k4): „W liczniku same minusy, więc wyciągam jeden minus przed cały ułamek. Mianownik zostaje bez zmian.” Prawdziwe i pasuje do kroku |
| U06 g058 √8 = 2√2 | NAPRAWIONA W CZĘŚCI | k10 dopisuje `√8 = √(4 · 2) = 2√2` i `2√2 · √2 = 2 · 2 = 4`. Nadal niewymienione: skrócenie przez 2 i mnożenie przez √2/√2 (N08, drobna) |
| U07 g040 dorabianie jedynki | NAPRAWIONA | k2: `n/(n + 3) = (n + 3 − 3)/(n + 3) = 1 + (−3)/(n + 3) = 1 + 1/(−(n + 3)/3)` oraz sprawdzenie `2n = (−(n + 3)/3) · (−6n/(n + 3))` |
| U08 g032/g033 n²·n = n³ | NAPRAWIONA | g032 k6: `n²√(…) · n∜(…) = n³ …`; g033 k7: `4n²∜ = 4 · n² · n∜ = 4n³∜`, `2n√ = 2 · n · n²√ = 2n³√` |
| U09 e046/e049 wyznaczniki | NAPRAWIONA W CZĘŚCI | jest `c₁ = 2, c₂ = 1` i „podpisałem jako c₁ i c₂”. Nadal nie napisano, że dla Wx wymieniam kolumnę przy x, a dla Wy kolumnę przy y (N10) |
| U10 a033 `A(−1 − 0)` | NAPRAWIONA | k4: `1 = A · (−1) + B(−1 + 1) = −A`, `1 = A · 0 + B(0 + 1) = B` |

Wynik: 8 w pełni naprawionych (U01-U05, U07, U08, U10), 2 naprawione w części (U06, U09), 0 niezmienionych.

## Tabela uwag

| id | dział | zadanie (q) | krok k | kategoria | ważność | cytat | czego brakuje | propozycja zapisu |
|---|---|---|---|---|---|---|---|---|
| N01 a031 | analiza | całka 1/(x²−1) | 6, 7, 8 | nieczytelne | powazna | k6: `∫ (1/2)/(x − 1) dx = ln|x − 1|/2`; k8: `ln|x − 1|/2 − ln|x + 1|/2 + C`; k7: `(ln|x − 1|/2)′ = 1/2 · (ln|x − 1|)′` | Bez nawiasu można odczytać `ln(|x − 1|/2)`, i wtedy pochodna to 1/(x − 1), a nie 1/(2(x − 1)). Wynik końcowy też mylący (to samo z a031 U27 z paczki 4) | `(1/2)·ln|x − 1| − (1/2)·ln|x + 1| + C` w k6, k7, k8 |
| N02 g008, g009, g014, g015 | granice | lim n→∞ ułamki z nawiasami | k2 | skok | drobna | g008: `(3n + 1)² … = (n(3 + 1/n))² · n(4 + 5/n)` | W g020 jest `2n² + 3 = n²(2n²/n² + 3/n²)`, a tu `3n + 1 = n(3 + 1/n)` stoi bez rachunku (niespójnie) | `3n + 1 = n(3n/n + 1/n) = n(3 + 1/n)` |
| N03 g015 | granice | lim (5n+∛(n⁴+1)+…)/(…) | 2 | skok | drobna | `∛(n⁴(1 + 1/n⁴)) = n∛n · ∛(…)`; `n^(5/4)∜(1 + 3/n⁵)` | `n⁴ = n³ · n` niewidoczne; `n^(5/4)` użyte w k2, a wyjaśnione w k3 | `∛(n⁴) = ∛(n³ · n) = n∛n`; `∜(n⁵) = ∜(n⁴ · n) = n∜n` |
| N04 g015 | granice | to samo | 3, 4 | nieczytelne | drobna | k3 ma 17 linii, k4: `lim(n→∞) n∛n(∛(1 + 1/n⁴) + 5/∛n + 3/n^(13/12) + 2/n^(4/3))/(n^(5/4)(6∜(1 + 3/n⁵) + …))` | Brak podpisów „licznik : n^(4/3)”, „mianownik : n^(5/4)”; k4 w jednej długiej linii | podział k3 na „licznik” i „mianownik”; k4 w trzech liniach (licznik, mianownik, ułamek) |
| N05 g033 | granice | lim (2n − ∜(16n⁴+40n³+1)) | 5, 7 | skok | drobna | k5: `−(40n³ + 1)/(…)`; k7: `−n³(40 + 1/n³)/(…)` | `−40n³ − 1 = −(40n³ + 1)` i `40n³ + 1 = n³(40 + 1/n³)` bez rachunku | `−40n³ − 1 = −(40n³ + 1)`; `40n³ + 1 = n³(40n³/n³ + 1/n³) = n³(40 + 1/n³)` |
| N06 g033, g029 | granice | granice z pierwiastkami | g033 k9, g029 k5 | skok | drobna | g033: `4∜16 + 2√16 + 16^(3/4) + 8) = −(40 + 0)/(8 + 8 + 8 + 8)`; g029: `(n³)^(2/3) = n²` | `∜16 = 2`, `√16 = 4`, `4·2`, `2·4` w głowie; `(n³)^(2/3) = n^(3 · 2/3)` | `∜16 = 2, √16 = 4: 4 · 2 + 2 · 4 + 8 + 8 = 32`; `(n³)^(2/3) = n^(3 · 2/3) = n²` |
| N07 g020 | granice | lim (log₄(2n²+3) − 2log₄(4n+5)) | 7 | nieczytelne | drobna | `log₄(1/8) = log₄(4^(−3/2)) = −3/2` stoi przed `1/8 = 2^(−3)` | Wynik podany przed wyprowadzeniem; brak `log₄(4^x) = x` | kolejność: `1/8 = 2^(−3) = 4^(−3/2)`, potem `log₄(4^(−3/2)) = −3/2` (bo `log₄(4^x) = x`) |
| N08 g058 | granice | lim x→−∞ (√(8x²+x) − √(8x²−5x)) | 10 | skok | drobna | `−6/(2√8) = −6/(4√2) = −3/(2√2) = −3√2/(2√2 · √2)` | `2√8 = 4√2` (2 · 2√2), skrócenie przez 2 i mnożenie przez √2/√2 niewymienione | `2√8 = 2 · 2√2 = 4√2`; `−3/(2√2) · √2/√2 = −3√2/(2√2 · √2)` |
| N09 g040 | granice | lim (n/(n+3))^(2n) | k2, k8 | skok | drobna | k2: `r = 2n/(−(n + 3)/3) = 2n · (−3/(n + 3))`; k8: `e^(−6) = 1/e⁶` | Dzielenie przez ułamek bez słowa; wiersz bez lewej strony (powtarza się w g041 k7) | `2n : (−(n + 3)/3) = 2n · (−3/(n + 3))`; `lim = e^(−6) = 1/e⁶` |
| N10 e046, e049 | układ równań | wyznaczniki | e046 k3, e049 k4 | skok | drobna | `Wx = |2 1; 1 −1,5|`, `Wy = |0,5 2; 1 1|`; why: „Liczę tak samo jak W” | Nie napisano, którą kolumnę wymieniam; dymek bez `here`; macierz `|1/2 1/3; 1 −1|` ciasna | `Wx: kolumna przy x → (c₁; c₂)`, `Wy: kolumna przy y → (c₁; c₂)` |
| N11 e044, e046, e049 | układ równań | układy z ułamkami | e044 k4, k10; e046 k4; e049 k3, k4, k5 | skok | drobna | `x − 3 + 0,75x`; `4 : 1,75 = 4 : (7/4)` (e046); `−1/2 − 1/3 = −5/6`; `−2 − 1/3 = −7/3`; `42/15 = 14/5`; `18/10 = 9/5` | Mnożenie `1,5 · 0,5 = 0,75`; `1,75 = 7/4` tylko w e044; dodawanie ułamków o różnych mianownikach; skracanie | `1,5 · 0,5 = 0,75`; `1,75 = 175/100 = 7/4`; `−1/2 − 1/3 = −3/6 − 2/6 = −5/6`; `42/15 = (3 · 14)/(3 · 5) = 14/5` |
| N12 g009 | granice | lim (2n²+3)²(5n+2)⁵(n+6)/(…) | 3, 4 | nieczytelne | drobna | k3: `n¹⁰(1 + 6/n) · (2 + 3/n²)² · …/(n¹¹(3 + 7/n)² · …)`; k4: `n¹⁰/n¹¹ · … = 1/n · …` | `n¹⁰` wygląda na dotyczące tylko `(1 + 6/n)`; `n¹⁰/n¹¹ = 1/n` bez rachunku; wykładniki w k2 sumowane bez zapisu (4 + 5 + 1, 2 + 9) | `n¹⁰ · (1 + 6/n)(2 + 3/n²)²(5 + 2/n)⁵ / (n¹¹ · …)`; `n¹⁰/n¹¹ = n^(10 − 11) = 1/n` |
| N13 a031 | analiza | całka 1/(x²−1) | 7 | skok | drobna | `(2x + 2 − (2x − 2))/(4x² − 4)`, wcześniej `4(x + 1) · (x − 1)` | `(x + 1)(x − 1) = x² − 1` w głowie; wspólny mianownik nienazwany | `4(x + 1)(x − 1) = 4(x² − 1) = 4x² − 4` |
| N14 g014 | granice | lim (√(9n³+7)+2n+…)/(n√n+5n+…) | 2 | skok | drobna | `√(n³(9 + 7/n³)) = n√n · √(9 + 7/n³)` | `√(n³) = √(n² · n) = n√n` niewidoczne | `√(n³) = √(n² · n) = n√n` |

(N14 dopisana przy okazji g014, nie była w wejściu zmienionym w paczce 5 w głównej części.)

## Liczba uwag według ważności

- krytyczna: 0
- powazna: 1 (N01)
- drobna: 13 (N02-N14)
- Zadania bez uwag: g041, a033 (2 zadania). Reszta ma tylko drobne.

## Interaktywność (lekkie stuknięcie), według zadań

- g008, g009: stuknięcie `n³` / `n¹⁰` pokazuje dodawanie wykładników (1 + 2, 4 + 5 + 1); stuknięcie `3n + 1` pokazuje `n(3 + 1/n)`.
- g014, g015: stuknięcie `n∛n` pokazuje `n^(4/3)`; stuknięcie `n^(1/12)` pokazuje `16/12 − 15/12`; stuknięcie `√n` pokazuje `n^(1/2)`.
- g020: stuknięcie `(4n + 5)²` pokazuje `n²(4 + 5/n)²`; stuknięcie `−3/2` pokazuje `4^(−3/2) = 2^(−3) = 1/8`.
- g029, g032, g033: stuknięcie `a³, a²b, ab², b³` pokazuje rozpisany iloczyn; stuknięcie `n³` przed nawiasem pokazuje `n² · n`; stuknięcie `16^(3/4)` pokazuje `(∜16)³ = 8`.
- g040, g041: stuknięcie `aₙ` pokazuje `n/(n + 3) = 1 − 3/(n + 3)`; stuknięcie `e^(−6)` pokazuje `e^(lim g·(f − 1))`.
- g058: stuknięcie `−3√2/4` pokazuje `√8 = 2√2` i mnożenie przez `√2/√2`; stuknięcie `|x| = −x` pokazuje przykład x = −3.
- e044, e046, e049: stuknięcie `1,75` pokazuje `7/4`; stuknięcie `Wx`, `Wy` pokazuje, którą kolumnę wymieniono; stuknięcie `5/6` pokazuje `3/6 + 2/6`; stuknięcie `✓` pokazuje wspólny mianownik.
- a031, a033: stuknięcie `A`, `B` pokazuje pełne podstawienie x = −1, 0, 1; stuknięcie `ln|x − 1|/2` pokazuje `(1/2) · ln|x − 1|`.

## Co jest dobre (nowe wiersze z paczki 5)

- g015 k3: wszystkie odejmowania wykładników z wspólnym mianownikiem (`16/12 − 3/12`) rozpisane.
- g020 k4 i k7: `(4n + 5)²` i `log₄(1/8)` z pełnym wyprowadzeniem wykładnika.
- g033 k5 „dlaczego” prawdziwe; k7 iloczyny `n² · n = n³` rozpisane.
- g040 k2: dorabianie jedynki od `(n + 3 − 3)/(n + 3)` oraz sprawdzenie `2n = aₙ · r`.
- a033 k4: `A · (−1)` i `A · 0` zamiast „− 0”, wiersze zgodne z `1 = Ax + B(x + 1)`.

## Czy umiałbym rozwiązać podobne zadanie sam, tylko z tych kroków?

- g008: tak, ale `3n + 1 = n(3 + 1/n)` biorę na wiarę (N02).
- g009: tak, ale `n¹⁰/n¹¹ = 1/n` i sumowanie wykładników robię sam (N12).
- g014: tak, wykładniki ułamkowe rozpisane (N14 drobiazg).
- g015: tak, teraz widzę n^(4/3) i różnice wykładników; zapis jest gęsty (N03, N04).
- g020: tak, (4n + 5)² i −3/2 są wyprowadzone.
- g029: tak, sprzężenie i `(n³)^(2/3)` ze znajomością wzoru (N06).
- g032: tak, iloczyny n³ widoczne.
- g033: tak, zdanie przy k5 prawdziwe; `∜16 = 2` z pamięci (N05, N06).
- g040: tak, dorabianie jedynki jest rozpisane.
- g041: tak, wzór skrócony wzorowo.
- g058: tak, ale skrócenie przez 2 i √2/√2 zgaduję (N08).
- e044: tak, `1,75 = 7/4` pokazane.
- e046: tak, ale nie wiem z kroku, którą kolumnę wymieniać (N10).
- e049: tak, jak e046, ułamki dodaję w głowie (N10, N11).
- a031: tak, ale `ln|x − 1|/2` mogę przeczytać źle (N01).
- a033: tak, podstawienia czytelne.
