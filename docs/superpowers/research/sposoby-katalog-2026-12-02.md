# Katalog brakujących sposobów i wariantów (2026-12-02, v1.06.70)

Uzupełnia stary katalog `sposoby-katalog.md` z 2026-11-24 (tamten zostaje). Stan apki sprawdzony prawdziwym silnikiem (`S.run`, ~120 zapytań).
Słowniczek: **Sposób** = nowy pomysł (osobny przełącznik na górze). **Wariant** = ten sam pomysł, inne wykonanie (podpunkt rodzica).
Poziom: SZ = szkoła, ST = studia. Częstość: często / czasem / rzadko. Nakład: S małe, M średnie, L duże.
Uwaga: „BRAK” = apka dziś w ogóle nie daje kroków (to dziura, nie tylko brak drugiego sposobu); część „BRAK” mogła wyjść z mojej pisowni zapytania, ale przy tych z tabel sprawdziłem warianty zapisu.


**Sprawdzone 2026-12-02 (v1.07.02):** wszystkie „BRAK” z tabel potwierdzone silnikiem (G2–G6, R3–R5, R8–R10, U2, P1,
C1–C3, C5, C8, X2, X3). Nieaktualne: R2 (`x⁴−5x²+4` już idzie przez t = x², Horner to wariant), G9 (`(x⁴−1)/(x²−1)`
już przez różnicę kwadratów, 5 widocznych kroków). Zrobione w v1.07.01–02: G1, G10, √x w granicach (sprzężenie +
wariant t = √x), X1 (`rozłóż`: suma i iloczyn / delta przy a = 1).
## Co apka ma dziś (skrót)
- Granice: najwyższa potęga (+ „Dzielenie przez najwyższą potęgę”), wspólny mianownik, sprzężenie (jeden wariant, zagnieżdżone), dorabianie jedynki / wzór skrócony (1^∞), znana granica, rozkład na czynniki, de l'Hospital, granice jednostronne.
- 0/0 przy x→a dostaje 3 sposoby: „Rozkład na czynniki” (tu jest już wyłączanie, wzory, grupowanie, Viète), de l'Hospital, „Schemat Hornera”.
- Równania: kwadratowe (Delta + Suma i iloczyn tylko gdy pierwiastki ładne), wielomiany (Rozkład / Horner), wymierne, z pierwiastkiem, moduł, wykładnicze, log, trygonometria podstawowa, podstawienie t.
- Układy 2x2: podstawianie, przeciwne współczynniki, wyznaczniki. Układ 3x3: jeden sposób (Gauss).
- Pochodne: jeden sposób na zadanie (reguły). Całki: jeden sposób na zadanie (przez części, podstawienie, ułamki proste).

## Uwaga porządkowa: „Schemat Hornera” to wariant
Dziś to osobny przełącznik obok „Rozkład na czynniki” (x→a granice 0/0 oraz `rozwiąż x^3-6x^2+11x-6=0`, `x^4-5x^2+4=0`).
Idea jest ta sama (znajdź pierwiastek, wyciągnij czynnik, skróć/rozwiąż), tylko dzielenie robione tabelką.
Propozycja: „Rozkład na czynniki” = sposób, w nim warianty: „wyłączanie / wzory / grupowanie”, „Horner”, „dzielenie pisemne”.
Dla `x^4-5x^2+4=0` szkolny wariant to podstawienie t=x^2 (dziś Horner daje 13 kroków; „Rozkład” 11, bez t).

---

## 1. Granice

| # | Brak | Typ (rodzic) | Poz. | Częstość | Nakład | Przykład |
|---|---|---|---|---|---|---|
| G1 | Rozbicie `−2n` na `−n−n` i sprzężenie w każdej parze (dziś: sprzężenie całości, 15 kroków, zagnieżdżone, ~7 kroków po zmianie) | Wariant (Sprzężenie) | SZ/ST | często | M | `lim n→∞ (sqrt(n^2+7n)+sqrt(n^2+3n)-2n)` = 5 |
| G2 | Ciągi z `aⁿ`: 3ⁿ−2ⁿ, 2ⁿ+3ⁿ, nⁿ... (dziś BRAK) — wyłączenie najsilniejszej potęgi `aⁿ` | Sposób (Najwyższa potęga) | SZ | często | M | `lim n→∞ (3^n-2^n)` = ∞; `(3^n+2^n)/(3^n-2^n)` |
| G3 | Twierdzenie o trzech ciągach / o ciągu ograniczonym razy zbieżny do 0 (dziś BRAK) | Sposób | SZ/ST | często | M | `lim n→∞ sin(n)/n` = 0; `(2^n+3^n)^(1/n)` = 3 |
| G4 | `x·sin(1/x)`, `x·ln x`, `x^2/eˣ`, `n/2ⁿ` (dziś BRAK) — „silniejsze rośnie szybciej” / zamiana na ułamek + de l'Hospital | Sposób | ST | często | M | `lim x→0+ x*ln(x)` = 0; `lim x→∞ x^2/e^x` = 0 |
| G5 | Silnia i d'Alembert: `2ⁿ/n!`, `n!/nⁿ` (dziś BRAK) — kryterium ilorazu a(n+1)/a(n) | Sposób | ST | czasem | M | `lim n→∞ 2^n/n!` = 0 |
| G6 | `ⁿ√n`, `ⁿ√a`, `ⁿ√(aⁿ+bⁿ)` (dziś BRAK) — oszacowanie z dwóch stron + trzy ciągi | Wariant (twierdzenie o trzech ciągach) | SZ/ST | czasem | S po G3 | `lim n→∞ n^(1/n)` = 1 |
| G7 | Rozwinięcie Taylora / asymptotyka (dziś x−sin x /x³ to 3× de l'Hospital) | Sposób | ST | czasem | M | `lim x→0 (x-sin(x))/x^3` = 1/6 (zamiast 8 kroków: sin x ≈ x − x³/6) |
| G8 | Pierwiastki x→a (0/0): oprócz sprzężenia także podstawienie `t=√x` | Wariant (Sprzężenie) | SZ | czasem | S | `lim x→4 (sqrt(x)-2)/(x-4)` = 1/4 |
| G9 | 0/0 x→a: wzory skróconego mnożenia jako osobny, krótki wariant `xⁿ−aⁿ` (dziś 9 kroków z rozkładem po drodze) | Wariant (Rozkład) | SZ | często | S | `lim x→1 (x^4-1)/(x^2-1)` |
| G10 | „Schemat Hornera” → wariant „Rozkładu na czynniki” (por. wyżej) | Wariant (Rozkład) | SZ | często | S (przepięcie) | `lim x→2 (x^3-2x^2+x-2)/(x-2)` |
| G11 | Granica z definicji / ε–N | Sposób | ST | rzadko | L | `lim n→∞ 1/n` |
| G12 | Suma `1+2+…+n`, `1/2+1/4+…` (wzór na sumę) — dziś nieobsługiwane | Wariant (Najwyższa potęga) | SZ | czasem | M | `lim n→∞ (1+2+3+...+n)/n^2` = 1/2 |
| G13 | Cbrt: `∛(n³+1)−n` ma 9 kroków, brak wariantu „wzór a³−b³” z podpowiedzią co do mianownika | Wariant (Sprzężenie) | SZ | czasem | S | `lim n→∞ (cbrt(n^3+1)-n)` = 0 |

## 2. Równania i nierówności

| # | Brak | Typ (rodzic) | Poz. | Częstość | Nakład | Przykład |
|---|---|---|---|---|---|---|
| R1 | Kwadratowe: dla `2x²−3x+1=0` jest tylko delta. Brak: postać iloczynowa (grupowanie), Viète dla a≠1, postać kanoniczna (dopełnienie do kwadratu) | Sposób (Delta) | SZ | często | S–M | `rozwiąż 2x^2-3x+1=0` |
| R2 | `x⁴−5x²+4=0`: szkolne podstawienie `t=x²` zamiast Hornera (są 2 sposoby, oba przez dzielenie) | Wariant (Rozkład / podstawienie) | SZ | często | S (jest silnik t dla wykładniczych) | `rozwiąż x^4-5x^2+4=0` |
| R3 | Nierówności wykładnicze i logarytmiczne (dziś BRAK) | Sposób | SZ | często | M | `rozwiąż 2^x>8`; `log_2(x)>3` |
| R4 | Nierówność z pierwiastkiem (dziś BRAK) — rozbicie na przypadki lub podniesienie do kwadratu z założeniami | Sposób | SZ | często | M | `rozwiąż sqrt(x+1)>x-1` |
| R5 | Moduł: równanie z kilkoma modułami (dziś BRAK) — przedziały zerowania | Sposób | SZ | często | M | `rozwiąż |x-1|+|x+2|=5` |
| R6 | Moduł prosty: oprócz „dwa przypadki” także interpretacja geometryczna (odległość na osi) | Wariant (Moduł) | SZ | często | S | `rozwiąż |x-2|<3` |
| R7 | Nierówność kwadratowa: wykres paraboli vs. delta + znak (jest tylko jedno) | Wariant | SZ | czasem | S | `rozwiąż x^2-4x+3<0` |
| R8 | Trygonometria: równania z `sin2x`, `sin x + cos x`, jedynką trygonometryczną (dziś BRAK) | Sposób | SZ (R) | czasem | M–L | `rozwiąż sin(2x)=cos(x)`; `sin(x)+cos(x)=1` |
| R9 | Równanie z dwoma pierwiastkami (izolacja + kwadrat 2×) (dziś BRAK) | Sposób | SZ (R) | czasem | M | `rozwiąż sqrt(x+1)+sqrt(x-2)=3` |
| R10 | Logarytmy: suma logów w jednym równaniu (dziś BRAK) | Sposób | SZ | czasem | S | `rozwiąż log(x)+log(x-3)=1` |
| R11 | Wielomiany 3+ stopnia z parametrem lub bez pierwiastka wymiernego (Cardano / numerycznie) | Sposób | ST | rzadko | L | `rozwiąż x^3+x+1=0` |
| R12 | Równania z parametrem / wzory literowe (`ax+b=0`, `v=s/t` względem t) | Sposób | SZ | czasem | M | `rozwiąż ax+b=0` |
| R13 | Nierówności wymierne: dziś 1 sposób (znaki); brak „mnożenie przez kwadrat mianownika” | Wariant | SZ | czasem | S | `rozwiąż (x-1)/(x+2)>0` |
| R14 | Numerycznie / graficznie (Newton, przecięcie wykresów) | Sposób | ST | rzadko | M | `rozwiąż e^x=x+2` |

## 3. Układy równań

| # | Brak | Typ (rodzic) | Poz. | Częstość | Nakład | Przykład |
|---|---|---|---|---|---|---|
| U1 | Układ 3×3: jest tylko Gauss; brak wyznaczników (Cramer) i podstawiania | Sposób | SZ/ST | często | M | `rozwiąż x+y+z=6, x-y+z=2, x+y-z=0` |
| U2 | Układ nieliniowy: prosta + okrąg/parabola (dziś BRAK) — podstawienie → kwadratowe | Sposób | SZ | często | M | `rozwiąż x^2+y^2=25, x+y=7` |
| U3 | Graficznie (dwie proste, punkt przecięcia) jako interpretacja | Wariant | SZ | czasem | S | `rozwiąż 2x+y=1, x-y=1` |
| U4 | Metoda macierzy odwrotnej / eliminacja Gaussa-Jordana 2×2 | Sposób | ST | czasem | M | `rozwiąż 2x+3y=12, 3x-2y=5` |
| U5 | Układy sprzeczne / nieoznaczone: jedno zdanie, brak wyjaśnienia (prosta równoległa / ta sama) | Wariant | SZ | czasem | S | `rozwiąż x+y=2, 2x+2y=4` |
| U6 | Układ z parametrem (ile rozwiązań zależnie od m) | Sposób | SZ (R) | czasem | M | `rozwiąż x+my=1, mx+y=m` |

## 4. Pochodne

| # | Brak | Typ (rodzic) | Poz. | Częstość | Nakład | Przykład |
|---|---|---|---|---|---|---|
| P1 | Pochodna `xˣ`, `f(x)^g(x)` — pochodna logarytmiczna (dziś BRAK) | Sposób | ST | często | M | `pochodna x^x` |
| P2 | Iloraz: dziś tylko wzór na iloraz. Wariant: przepisanie na iloczyn `f·g⁻¹` | Wariant | SZ/ST | czasem | S | `pochodna (x^2+1)/(x-1)` |
| P3 | Pochodna z definicji (granica ilorazu różnicowego) | Sposób | ST | często | M | `pochodna x^2 z definicji` |
| P4 | Pochodna w punkcie, styczna, kąt nachylenia | Sposób | SZ (R) | często | S (nakładka) | `styczna x^2 w 1` |
| P5 | Badanie funkcji: ekstrema, monotoniczność, wypukłość (dziś BRAK komend) | Sposób | SZ (R)/ST | często | M | `ekstremum x^3-3x` |
| P6 | Pochodna funkcji uwikłanej, parametrycznej | Sposób | ST | czasem | M | `pochodna x^2+y^2=1` |
| P7 | Pochodna `|x|`, funkcji kawałkami | Sposób | ST | rzadko | M | `pochodna |x|` |
| P8 | Uproszczenie wyniku po pochodnej (np. wspólny mianownik) jako wariant | Wariant | SZ | czasem | S | `pochodna x/(x+1)` |

## 5. Całki

| # | Brak | Typ (rodzic) | Poz. | Częstość | Nakład | Przykład |
|---|---|---|---|---|---|---|
| C1 | `sin³x`, `sin⁴x`, `cos³x`, `sin2x·cosx` (dziś BRAK) — podstawienie t=cos x / wzory na kąt podwojony / iloczyn na sumę | Sposób | SZ (R)/ST | często | M | `całka sin(x)^3`; `całka sin(2x)*cos(x)` |
| C2 | `eˣ·sin x` (dwa razy przez części, „kółko”) (dziś BRAK) | Wariant (Przez części) | ST | często | M | `całka e^x*sin(x)` |
| C3 | Ułamki proste: `1/(x(x+1)²)` (powtórzony pierwiastek) (dziś BRAK) | Wariant (Ułamki proste) | ST | często | M | `całka 1/(x*(x+1)^2)` |
| C4 | `1/(x²+1)²`, `1/sin x`, `1/(1+cos x)` — podstawienie trygonometryczne / uniwersalne `t=tg(x/2)` | Sposób | ST | czasem | M–L | `całka 1/(x^2+1)^2` |
| C5 | Podstawienie przy `x√(x+1)` (t=√(x+1)) — dziś BRAK | Wariant (Podstawienie) | SZ (R)/ST | często | S | `całka x*sqrt(x+1)` |
| C6 | `ln²x`, `xⁿ·ln x` — przez części 2×; `x³ln x` jest, `ln²x` nie | Wariant (Przez części) | ST | czasem | S | `całka (ln(x))^2` |
| C7 | Całki oznaczone: `|x|`, funkcje kawałkami, symetria (nieparzysta na [−a,a]) | Sposób | ST | czasem | M | `całka |x| od -1 do 2` |
| C8 | Całki niewłaściwe (do ∞, do osobliwości) (dziś BRAK) | Sposób | ST | czasem | M | `całka 1/x^2 od 1 do ∞` |
| C9 | Pole figury / objętość bryły obrotowej — nakładka na całkę oznaczoną | Sposób | SZ (R)/ST | czasem | M | `pole pod wykresem x^2 od 0 do 1` |
| C10 | Całka z `1/(x²+bx+c)`: dopełnienie do kwadratu jest; brak wariantu „przez ułamki proste” gdy Δ>0 (1/(x²−4x+3) — czy jest, ładnie?) | Wariant | SZ (R) | czasem | S | `całka 1/(x^2-4x+3)` |
| C11 | Pojedyncza całka ma dziś 1 sposób; często 2 różne są naturalne: `x·eˣ` (części), `x(x²+1)^5` (podstawienie vs. rozwinięcie) | Wariant | ST | czasem | M | `całka x*(x^2+1)^5` |

## 6. Reszta

| # | Brak | Typ (rodzic) | Poz. | Częstość | Nakład | Przykład |
|---|---|---|---|---|---|---|
| X1 | `rozłóż`: jest jeden sposób na zadanie; brak pokazania np. delta vs. Viète dla trójmianu | Wariant (Rozkład) | SZ | często | S | `rozłóż x^2-5x+6` |
| X2 | Liczby mieszane `1 1/2 + 2 1/3` (dziś BRAK), ułamki: wspólny mianownik vs. najmniejszy wspólny | Wariant | SZ | często | S | `kroki 1 1/2 + 2 1/3` |
| X3 | Dziedzina funkcji (`dziedzina sqrt(x-1)`, `ln(x-1)`) — BRAK komendy | Sposób | SZ | często | M | `dziedzina ln(x-1)` |
| X4 | Zbieżność szeregów: kryteria (d'Alemberta, porównawcze, całkowe) i szereg geometryczny | Sposób | ST | często | L | `szereg 1/n^2` |
| X5 | Wyznacznik / macierz odwrotna / mnożenie macierzy: kroki | Sposób | ST | często | M | `wyznacznik [[1,2],[3,4]]` |
| X6 | Wartość największa/najmniejsza na przedziale | Sposób | SZ (R) | często | M | `wartość największa x^2 na [0,2]` |
| X7 | Procenty: kilka dróg (proporcja vs. mnożnik) | Wariant | SZ | czasem | S | `kroki 25% z 80` |
| X8 | `uprość`: rozbicie na wzory skróconego mnożenia vs. rozwinięcie (jest 3 kroki) | Wariant | SZ | czasem | S | `uprość (x+1)^2-(x-1)^2` |
| X9 | Pierwiastki wielomianu / twierdzenie o wymiernych pierwiastkach (lista kandydatów) jako osobna komenda | Wariant (Rozkład) | SZ (R) | czasem | S | `pierwiastki wielomianu x^3-1` |
| X10 | Przekształcanie wzorów (fizyka), logarytm z kroków (`log_2(8)`) | Sposób | SZ | czasem | S | `logarytm log_2(8)` |

---

## Top 10 rekomendacji (wartość / koszt)
1. **G1** wariant „−2n = −n−n, sprzężenie w parach” — krótsze kroki dla często pojawiającego się typu (znany przykład).
2. **G10 + porządek** „Schemat Hornera” przenieść jako wariant „Rozkładu na czynniki” (także w równaniach).
3. **G2** ciągi z `aⁿ` (3ⁿ−2ⁿ itd.) — dziś zero wyniku, a typowe w liceum/I roku.
4. **R2** `x⁴−5x²+4=0` przez podstawienie `t=x²` (silnik t już istnieje przy wykładniczych).
5. **R3 + R4 + R5** brakujące nierówności i moduły: wykładnicze/log, pierwiastek, wiele modułów — duże pokrycie matury.
6. **U1 + U2** układ 3×3 dodatkowe sposoby (Cramer) i układ prosta+okrąg.
7. **C1 + C2 + C3** całki: `sin³x`, `eˣ sin x`, `1/(x(x+1)²)` — typowe, dziś BRAK.
8. **P1** pochodna logarytmiczna (`xˣ`) i **P3** z definicji.
9. **G3 + G4** twierdzenie o trzech ciągach i „silniejsze rośnie szybciej” (x·ln x, x²/eˣ) — zamykają dużą dziurę granic.
10. **R1** kwadratowe: Viète dla a≠1, postać iloczynowa i kanoniczna jako drugi sposób do delty.
