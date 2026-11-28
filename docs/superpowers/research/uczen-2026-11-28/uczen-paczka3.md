# Raport: słaby uczeń, partia 3 (uczen3.json, 26 zadań)

Matematyki nie oceniałem (SymPy). Pominięte uwagi z uczen-noc.md, chyba że naprawa wyszła źle lub niepełnie.
Krytycznych: 0. Poważnych: 4. Drobnych: 16.

## Poważne

| id | dział | zadanie (q) | krok k | kategoria | ważność | cytat | czego brakuje | propozycja zapisu |
|---|---|---|---|---|---|---|---|---|
| a005, a006 | analiza | pochodna x²·sin(2x); e^(3x)/x | 4 / 3 "Liczę pochodną złożoną" | dlaczego-falszywe | powazna | why: "Cały nawias zastępuję jedną literą $u$. Wtedy widać, jaki wzór z tablicy pasuje do części zewnętrznej."; math: `t = 2x,  (sin(t))′ = cos(t)` | Po zmianie litery na t zdanie nadal mówi o u. W a006 jest to szczególnie mylące, bo u = e^(3x) to licznik z kroku 2. | why: "Cały nawias zastępuję jedną literą $t$. Wtedy widać, jaki wzór z tablicy pasuje do części zewnętrznej." |
| g113 | granice | lim x→−2/3 (3x+2)/(9x²−4), Horner | 4 "Skracamy (x + 2/3)" | skok | powazna | `lim(x→−2/3) 3(x + 2/3)/((x + 2/3)(9x − 6))` -> `lim(x→−2/3) 1/(3x − 2)` | Po skróceniu zostaje 3/(9x − 6). Przejście do 1/(3x − 2) wymaga 9x − 6 = 3(3x − 2) i skrócenia trójek, nic z tego nie widać. | `3/(9x − 6) = 3/(3(3x − 2)) = 1/(3x − 2)` pod krokiem |
| g112 | granice | lim x→−2/3 (3x+2)/(9x²−4), de l'Hospital | 4 "Podstawiamy x = −2/3" | skok | powazna | `3/(18 · (−2/3)) = −1/4` | Mnożenie 18·(−2/3) = −12 i dzielenie 3/(−12) = −1/4 zrobione razem, jako sam wynik. | `3/(18 · (−2/3)) = 3/(−12) = −1/4` |
| g117, g119, g123 (też g131) | granice | arcsin(2x)/x, arctg(3x)/x, ln(1+3x)/x, de l'Hospital | 2 i 3 | skok / dlaczego-falszywe (naprawa niepełna) | powazna | k3: `lim(x→0) (1/√(1 − (2x)²) · (2x)′)/(1)`, why: "Każdą pochodną biorę z tablicy…"; k2 why: "Pochodne licznika i mianownika są prostsze od nich samych…"; dymek tylko "Pochodna funkcji złożonej" z przykładem sin(x²) | Nowe wiersze środka są dobre, ale wzoru (arcsin u)′ = 1/√(1−u²), (arctg u)′ = 1/(u²+1), (ln u)′ = 1/u nie ma nigdzie na ekranie ("z tablicy" nic uczniowi nie daje). Zdanie "prostsze od nich samych" jest nieprawdziwe dla arcsin (wynik 2/√(1−4x²) jest bardziej złożony). | k3 pod pierwszym wierszem: `(arcsin u)′ = 1/√(1 − u²),  u = 2x`; k2 why: "Po pochodnych ułamek da się już policzyć, bo nie ma w nim 0/0." |

## Drobne (16)

| id | krok | uwaga |
|---|---|---|
| g002, g003 | 3 | why "zostają same składniki, w których zmienna stoi na dole": 1, 8, 4 nie mają zmiennej. Lepiej: "zostają liczby i ułamki ze zmienną na dole". |
| g028 | 5 | sam wynik `−2(n⁴ − √(n⁸ − n⁶))`: brak `2√(n⁸ − n⁶) − 2n⁴ = −2(n⁴ − √(n⁸ − n⁶))` (zmiana znaków w nawiasie). Why teraz prawdziwy. |
| g028 | 2, 6 | why "Licznik i mianownik mnożymy przez to samo": na początku nie ma ułamka (dopiero po mnożeniu powstaje). |
| g028 | 9 | (powtórka, nie naprawione) why "a liczby od razu skracam": nic się nie skraca. |
| g030 | 3 | (powtórka) `ab = ∛4∛(16n⁶ + 2n⁵ − 5n⁴)` bez `(8n³ + 5n²)(2n³ − n²) = 16n⁶ − 8n⁵ + 10n⁵ − 5n⁴`; `a² = (…)^(2/3)` bez słowa, że (∛x)² = x^(2/3). Samo `8n³ − 4n² = 4(2n³ − n²)` w k2 wyszło dobrze. |
| g030 | 2 | why nie mówi po co: żeby w liczniku 8n³ + 5n² − 4(2n³ − n²) zredukowało się n³. Dymek nadal o √8 i √(4n²+2). |
| g030 | 9 | `4^(2/3) · 2^(2/3)` -> `8^(2/3)` (mnożenie potęg o tym samym wykładniku) bez słowa. |
| g076 | 2 | why "Po pochodnych ułamek nadal daje symbol nieoznaczony" stoi przy kroku, który jeszcze pochodnych nie liczy; prawdziwe dopiero po k3. |
| g076 | 3 | pochodne wielomianów wyraz po wyrazie (3x³ -> 9x², 12x²…) tylko jako wynik; dymek "Pochodna potęgi" nie mówi o liczbie przed x. Wiersz `8x³ + … = 2(4x³ + …)` i wiersze z podstawioną liczbą są dobre. |
| g076 | 14 | `1/2 · (−2)/(−3) = −1/(−3)`: 1/2 · (−2) = −1 w głowie. Dopisać `= (−1)/(−3)`. |
| g108, g110 | 5 | why "W mianowniku nie wychodzi zero" przy `lim x = 1/3`: mianownika już nie ma. |
| g110 | 4 | `3x(x − 1/3)/(3(x − 1/3))` -> `x`: skrócenie 3x/3 niewidoczne. |
| g109, g112, g131 i in. | 3 | zapis `(6x − 1)/(3)`, `(3)/(18x)`, `(…)/(1)`: zbędne nawiasy i "/(1)" robią szum. |
| g115 | 2-3 | brak próbki jak w g114 (`3 · 0,33 − 1 = −0,01 < 0`); znak 0⁻ / 0⁺ bez uzasadnienia. |
| g117 | 4 | `2/√(1 − 4 · 0²) = 2/√1`: 4·0², odejmowanie od 1 w głowie. Dopisać `= 2/√(1 − 0)`. |
| g131 | 4 | `3 · cos(0) = 3`: cos(0) = 1 niewidoczne. Dopisać `= 3 · 1 = 3`. |
| a005, a006 | 5 / 4 | why "Inna litera też jest takim czynnikiem" niejasne (jaka litera?); przy liczbie 2 i 3 niepotrzebne. |
| g116, g118, g122, g130 | 2 | (powtórka) `arcsin(2x)/(2x) · 2` bez `arcsin(2x)/x = arcsin(2x)/(2x) · 2` (dymek ma to tylko w g130). |

(Wiersze zbiorcze liczone raz; liczba drobnych to liczba wierszy: 16 po scaleniu.)

## Sprawdzone i bez uwag (nowe kroki wyszły dobrze)

- g076 k3 wiersz `8x³ + 12x² − 6x − 10 = 2(4x³ + 6x² − 3x − 5)` i wiersze z liczbą wstawioną (`9 · (−1)² + 16 · (−1) + 7 = 0`); k12 `… = lim (1/2)(9x + 7)(x + 1)/((x + 1)(…))` czytelne i zgodne z why.
- g077 k2: wiersze sprawdzenia przed drugim dzieleniem (`3 · (−1)² + 5 · (−1) + 2 = 0`, `2 · (−1)³ + … = 0`) oraz 4 tabelki Hornera zgodne z `here`.
- g003 k2 wiersze dzielenia wyraz po wyrazie (`8n⁵/n⁵ + 2n³/n⁵ + …`) poprawne.
- g117, g119, g123, g131 k3: wiersze środka (`(2x)′`, `(3x + 1)′`) czytelne, why "mnożę przez pochodną środka" prawdziwe.
- g108-g113 punkty-ułamki: wiersze `3 · (1/3)² − (1/3) = 1/3 − (1/3) = 0`, `9 · (−2/3)² − 4 = 4 − 4 = 0` poprawne i czytelne; tabelki Hornera z r = 1/3, −2/3 zgodne.
- g030 k2 `8n³ − 4n² = 4(2n³ − n²)`; g028 k3 `√a · √b = √(ab)` pod krokiem: dobrze.
- a005/a006 pochodna złożona z literą t: zapis `t = 2x,  (sin(t))′ = cos(t)` i dymek `here: t = 2x` spójne (błąd tylko w why, patrz wyżej).

## Interaktywność

- g002, g003: stuknięcie `[∞/∞]` -> tabelka n = 10, 100, 1000; stuknięcie `3/n` -> n = 1000 daje 0,003.
- g028: stuknięcie `(a+b)²` -> podstawienie a = √(n⁴+n³), b = √(n⁴−n³); stuknięcie `n²√(1 + 1/n)` -> √(n⁴) = n² dla n > 0.
- g030: stuknięcie `(…)^(2/3)` -> `(∛x)² = x^(2/3)`; stuknięcie `ab` -> mnożenie wyraz po wyrazie.
- g075-g077: stuknięcie `(x + 1)` -> tabelka Hornera; stuknięcie `3(x + 2/3)` -> `3x + 3 · 2/3`; stuknięcie `1/2` w g076 -> skąd (wyłączona 2).
- g108-g113: stuknięcie punktu `1/3` -> podstawienie do licznika i mianownika; stuknięcie `3x − 1` -> `3(x − 1/3)`.
- g114, g115: stuknięcie `0⁻` / `0⁺` -> tabelka x = 0,49 / 0,51 i znak mianownika.
- g116-g123, g130, g131: stuknięcie kolorowego `arcsin(2x)/(2x)` -> wykres/tabelka wartości dla x = 0,1; 0,01; stuknięcie `(2x)′` -> `2 · (x)′ = 2`; stuknięcie `1/√(1 − u²)` -> wzór z tablicy.
- a005, a006: stuknięcie `t` -> `t = 2x`, podświetlenie, gdzie t wchodzi do wzoru; stuknięcie `cos(2x) · 2` -> pochodna środka.
- g138: stuknięcie `[0/0]` (drugi raz) -> podstawienie 1 − cos 0 i 3 · 0²; stuknięcie `sin(x)/x` -> granica znana, 1/6 skąd.

## Pytanie obowiązkowe (czy umiałbym sam, tylko z tych kroków?)

- g002: tak, każdy krok rozpisany, schemat powtarzalny.
- g003: tak, wiersze dzielenia wyraz po wyrazie wystarczą.
- g028: tak z trudem, wiele długich zapisów, ale kroki prawdziwe i rozpisane.
- g030: nie w pełni, iloczyn ab i zapis (…)^(2/3) są bez rachunku.
- g075: tak.
- g076: tak, ale pochodne wielomianów musiałbym policzyć sam (znam z liceum).
- g077: tak.
- g108: tak.
- g109: tak.
- g110: tak.
- g111: tak.
- g112: tak, poza jednym skokiem w k4.
- g113: nie bez domysłu, skrócenie 3/(9x − 6) niewidoczne.
- g114: tak.
- g115: tak, ale znaków 0⁻/0⁺ musiałbym domyślić się sam.
- g116: tak z domysłem (skąd ·2).
- g117: nie, nie znam pochodnej arcsin (brak wzoru na ekranie).
- g118: tak z domysłem (skąd ·3).
- g119: nie, nie znam pochodnej arctg.
- g122: tak z domysłem.
- g123: tak, (ln u)′ = u′/u znam.
- a005: tak, litera t jasna; why k4 myli.
- a006: tak, why k3 myli.
- g130: tak (dymek ma przykład z ·3).
- g131: tak.
- g138: tak.

Zadania bez żadnej uwagi (poza interaktywnością): g075, g077, g111, g114 (4).
