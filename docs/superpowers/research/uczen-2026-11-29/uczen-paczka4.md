# Słaby uczeń: paczka 4 (v1.06.01-02), 33 zadania

Wejście: `scripts/steps-check/kroki-uczen-paczka4.json`. Odtwarzałem każdy krok ołówkiem, tylko z tego, co widać w kroku, jego „dlaczego”, dymku i tabelki.

## Wynik główny: czy nowe wiersze są fałszywe lub mylące?

- Fałszywych wierszy matematycznych nie znalazłem. Każdy rachunek, który przeliczyłem (skracanie z rachunkiem, f − 1, podstawienia, usuwanie niewymierności, logarytmy, układy, sprawdzenia całek), wychodzi.
- Nie ma wiersza bez lewej strony, który zmieniałby sens. Wiersze „e^(−6) = 1/e⁶” (g040 k7, g041 k6) nie mają „lim … =”, ale „dlaczego” mówi, czego dotyczą (drobna).
- Wiersze z „→” na początku (k „Wyrazy … dążą do 0”) nie mają „lim” po „=”. Czyta się je dobrze, bo strzałka obejmuje całą linię; w g009 k3 końcówka „= 3125/144 · 1/n → 0” jest uczciwa.
- Nawiasy: nie znalazłem złego nawiasu. Są tylko miejsca, gdzie zapis bez nawiasu da się przeczytać inaczej (`ln|x − 1|/2`, `1/2 · 14/5`, `2^1,99`).
- Jedno zdanie „dlaczego” jest nieprawdziwe: g033 k4 (U05).
- Większość uwag to ukryte drobne rachunki (ułamki o różnych mianownikach, √8 = 2√2, pochodne podane bez rachunku).

## Tabela uwag

Kolumny z polecenia, z doklejonym numerem uwagi (U..) w kolumnie id.

| id | dział | zadanie (q) | krok k | kategoria | ważność | cytat | czego brakuje | propozycja zapisu |
|---|---|---|---|---|---|---|---|---|
| U01 g015 | granice | lim n→∞ (5n+∛(n⁴+1)+…)/(3√(2n²+7)+…) | 2, 4 | skok | powazna | k1: `∛(n⁴(1 + 1/n⁴)) = n∛n · ∛(1 + 1/n⁴)`; k2: `5n/n^(4/3)`; k4: `n∛n/n^(5/4) · … = n^(1/12) · …` | Nigdzie nie stoi `n∛n = n^(4/3)`; wykładnik 4/3 pojawia się w k2 znikąd. Nie widać też `∛(n⁴) = n∛n` (n⁴ = n³·n) ani `∜n = n^(1/4)`, `√n = n^(1/2)`. Ten sam brak: k1 używa zapisu `n∛n`, a obok `n^(5/4)∜(…)` | w k1 dopisać `n∛n = n · n^(1/3) = n^(4/3)` i `∜(n⁵) = n∜n = n^(5/4)`; w k2 dopisać `∜n = n^(1/4)`, `√n = n^(1/2)` |
| U02 g015 | granice | to samo | 2 | skok | powazna | `3n^(1/4)/n^(4/3) = 3/n^(4/3 − 1/4) = 3/n^(13/12)`; `n^(4/3)/n^(5/4) = n^(4/3 − 5/4) = n^(1/12)` | Odejmowanie ułamków o różnych mianownikach (4/3 − 1/4, 4/3 − 5/4) zrobione w głowie | `4/3 − 1/4 = 16/12 − 3/12 = 13/12`;  `4/3 − 5/4 = 16/12 − 15/12 = 1/12` |
| U03 g020 | granice | lim (log₄(2n²+3) − 2log₄(4n+5)) | 3 | skok | powazna | `lim(n→∞) n²(2 + 3/n²)/(n²(4 + 5/n)²)`; rachunek dopisany tylko dla `2n² + 3` | Mianownik `(4n + 5)² = n²(4 + 5/n)²` pojawia się bez rachunku (wyłączenie n z nawiasu i podniesienie do kwadratu) | `(4n + 5)² = (n(4 + 5/n))² = n²(4 + 5/n)²` |
| U04 g020 | granice | to samo | 6 | skok | powazna | `log₄(1/8) = log₄(4^(−3/2)) = −3/2`; `1/8 = 2⁻³ = (2²)^(−3/2) = 4^(−3/2)` | Skąd wykładnik −3/2: trzeba wiedzieć, że 4 = 2², więc 2⁻³ = 4^x przy x = −3/2. Nie ma też `log₄(4^x) = x` | `1/8 = 2⁻³`;  `4 = 2², więc 2⁻³ = (2²)^x = 2^(2x), 2x = −3, x = −3/2`;  `log₄(4^(−3/2)) = −3/2` |
| U05 g033 | granice | lim (2n − ∜(16n⁴+40n³+1)) | 4 | dlaczego-falszywe | powazna | `Zmieniam znak na dole, żeby wyraz ze zmienną stał tam z plusem. Minus idzie na przód.` | W tym kroku mianownik się nie zmienia (jest `8n³ + …` z plusem); zmienia się licznik `−40n³ − 1 → −(40n³ + 1)`. Zdanie pasuje do g098 k1, nie tutaj. Dymek `a/b = −a/(−b) …` też nie pokazuje wyłączenia minusa z licznika | why: `Licznik ma same minusy: −40n³ − 1 = −(40n³ + 1). Minus wyciągam przed ułamek.` |
| U06 g058 | granice | lim x→−∞ (√(8x²+x) − √(8x²−5x)) | 9 | skok | powazna | `−6/(√8 + √8) = −6/(2√8) = −6/(4√2) = −3/(2√2) = −3√2/(2√2 · √2) = −3√2/4` | `2√8 = 4√2` to dwa ukryte działania (√8 = 2√2, potem 2·2√2); `−6/(4√2) = −3/(2√2)` skrócenie przez 2; mnożenie przez √2/√2 nie jest nazwane; `2√2·√2 = 4` w głowie | `√8 = √(4·2) = 2√2`, więc `2√8 = 4√2`;  `−6/(4√2) = −3/(2√2)`;  `−3/(2√2) · √2/√2 = −3√2/(2 · 2) = −3√2/4` |
| U07 g040 | granice | lim (n/(n+3))^(2n), dorabianie jedynki | 1 | skok | powazna | `n − (n + 3) = −3`  oraz  `n/(n + 3) = 1 + (−3/(n + 3)) = 1 + 1/(−(n + 3)/3)` | Pierwsza linia wisi bez związku, a druga podaje gotowy rozkład. Nie widać, że `n/(n+3) = (n + 3 − 3)/(n + 3) = 1 − 3/(n + 3)`. Dzielenie przez ułamek w `r = 2n/(−(n+3)/3)` też bez rachunku | `n/(n + 3) = (n + 3 − 3)/(n + 3) = 1 + (−3)/(n + 3) = 1 + 1/(−(n + 3)/3)`;  `r = 2n · (−3/(n + 3)) = −6n/(n + 3)` |
| U08 g032, g033 | granice | lim (∜(n⁴+7n³) − ∜(n⁴−n³)), lim (2n − ∜(…)) | g032 k5, g033 k6 | skok | powazna | g032 k4: osobno `√(n⁴ + 7n³) = n²√(1 + 7/n)` i `∜(n⁴ − n³) = n∜(1 − 1/n)`; k5: od razu `n³(… + √(1 + 7/n) · ∜(1 − 1/n) + …)`; g033 k6: `n³(4∜(…) + 2√(…) + …)` | Iloczyny `n² · n = n³`, `4n² · n = 4n³`, `2n · n² = 2n³` nie są pokazane; trzeba je zebrać samemu z k4/k5 | dopisać: `√(n⁴+7n³)·∜(n⁴−n³) = n²√(…) · n∜(…) = n³ · √(…)∜(…)`;  `4n² · n∜(…) = 4n³∜(…)`;  `2n · n²√(…) = 2n³√(…)` |
| U09 e046, e049 | układ równań | Wyznaczniki | e046 k1-2, e049 k2-3 | skok | powazna | `Wx = |2 1; 1 −1,5| = …`, `Wy = |0,5 2; 1 1| = …`; why: `jedną kolumnę wymieniam na wyrazy wolne` | Nie wiadomo, którą kolumnę dla Wx, którą dla Wy, i skąd te liczby 2 i 1 (wyrazy wolne nie są podpisane). Dymek podaje tylko W i x = Wx/W, nie Wx, Wy. Zapis macierzy w jednej linii `|1/2 1/3; 1 −1|` jest ciasny, bo ułamki oddzielone spacją | podpisać: `c₁ = 2, c₂ = 1`;  `Wx: kolumna przy x → (c₁; c₂):  |2 1; 1 −1,5|`;  `Wy: kolumna przy y → (c₁; c₂):  |0,5 2; 1 1|`; wzór `Wx = c₁b₂ − c₂b₁, Wy = a₁c₂ − a₂c₁` w dymku |
| U10 a033 | całka | ∫ 1/(x²+x) | 3 | nieczytelne | powazna | k2: `1 = Ax + B(x + 1)`;  k3: `x = −1:  1 = A(−1 − 0) + B(−1 + 1) = −A`;  `x = 0:  1 = A(0 − 0) + B(0 + 1) = B` | W k2 stoi `Ax`, a w k3 `A(−1 − 0)` i `A(0 − 0)`: skąd „− 0”? Wiersz nie pasuje do równania z poprzedniego kroku, trzeba się domyślić, że `x = x − 0` | `x = −1:  1 = A·(−1) + B·(−1 + 1) = −A,  A = −1`;  `x = 0:  1 = A·0 + B·(0 + 1) = B,  B = 1` |
| U11 g009 | granice | lim (2n²+3)²(5n+2)⁵(n+6)/((4n³+5)³(3n+7)²) | 2, 3 | nieczytelne | drobna | k2: `n¹⁰(1 + 6/n) · (2 + 3/n²)² · (5 + 2/n)⁵/(n¹¹(3 + 7/n)² · (4 + 5/n³)³)`; k3: `n¹⁰/n¹¹ = 1/n · …` | `n¹⁰` stoi przy samym `(1 + 6/n)` i wygląda, jakby dotyczył tylko jego (a dotyczy całego iloczynu); `n¹⁰/n¹¹ = 1/n` bez słowa; mianownik zmienił kolejność czynników bez uwagi | k2: `n¹⁰ · (1 + 6/n)(2 + 3/n²)²(5 + 2/n)⁵ / (n¹¹ · (3 + 7/n)²(4 + 5/n³)³)`; k3: `n¹⁰/n¹¹ = n^(10 − 11) = 1/n` |
| U12 g013 | granice | lim (n+√n+3)/(√(4n²+3)+3n+2√n+4) | 2 | skok | drobna | `n^(1/2)/n = 1/n^(1 − 1/2) = 1/n^(1/2) = 1/√n` | Nigdzie `√n = n^(1/2)`. Zapis `1/n^(1 − 1/2)` to odwrócona postać wzoru z dymka (`n^p/n^q = n^(p − q)`), więc trzeba samemu odwrócić | `√n = n^(1/2)`;  `n^(1/2)/n¹ = n^(1/2 − 1) = n^(−1/2) = 1/n^(1/2) = 1/√n` |
| U13 g015 | granice | lim (5n+∛(n⁴+1)+…) | 2 | nieczytelne | drobna | w jednym kroku wymieszane wiersze licznika (`5n/n^(4/3)`), mianownika (`2n/n^(5/4)`), i `n^(4/3)/n^(5/4) = n^(1/12)` | Nie napisane, który wiersz dzieli się przez który czynnik (licznik przez `n^(4/3)`, mianownik przez `n^(5/4)`). Brak wierszy `2/n^(4/3)` i `6/n^(5/4)`, które w k3 pojawiają się z niczego. Wiersz `n^(1/12)` należy do k4, nie do „dzielę każdy wyraz” | podpisy `licznik : n^(4/3)` i `mianownik : n^(5/4)`; dopisać `2/n^(4/3)` i `6/n^(5/4)` |
| U14 g015 | granice | to samo | 4 | nieczytelne | drobna | `n∛n/n^(5/4) · (∛(1 + 0) + 0 + 0 + 0)/(6∜(1 + 0) + 0 + 0 + 0 + 0)` | Zapis „a/b · c/d” w jednej linii bez nawiasu wokół pierwszego ułamka da się przeczytać jako `(n∛n/n^(5/4) · c)/d` | `(n∛n/n^(5/4)) · ((∛(1 + 0) + 0 + 0 + 0)/(6∜(1 + 0) + 0 + 0 + 0 + 0))` |
| U15 g029, g030 | granice | lim (∛(n³+8n²) − ∛(n³+2n²)), lim (∛(8n³+5n²) − ∛(8n³−4n²)) | g029 k4, 7; g030 k8 | skok | drobna | g029 k4: `(n³)^(2/3) · (1 + 8/n)^(2/3) = n²(1 + 8/n)^(2/3)`; g030 k8: `4^(2/3) · 2^(2/3)`, `∛4∛16`, `∛64 + 8^(2/3)`, `= 9/(4 + 4 + 4)` | `(n³)^(2/3) = n²`, `4^(2/3)·2^(2/3) = 8^(2/3)` (potęga iloczynu), `∛64 = 4` bez sprawdzenia 4³ = 64 | `(n³)^(2/3) = n^(3·2/3) = n²`;  `4^(2/3) · 2^(2/3) = (4 · 2)^(2/3) = 8^(2/3)`;  `∛64 = 4, bo 4³ = 64` |
| U16 g033 | granice | lim (2n − ∜(16n⁴+40n³+1)) | 1, 8 | skok | drobna | k1: `⟦16n⁴ − (16n⁴ + 40n³ + 1)⟧`; k8: `4∜16 + 2√16 + 16^(3/4) + 8 = 8 + 8 + 8 + 8`, `−40/32 = −5/4` | `(2n)⁴ = 16n⁴` bez rachunku; `∜16 = 2`, `4·2`, `2·4` w głowie; skrócenie 40/32 | k1: `a⁴ = (2n)⁴ = 16n⁴`;  k8: `∜16 = 2 (2⁴ = 16), √16 = 4:  4·2 + 2·4 + 8 + 8 = 32`;  `−40/32 = −5/4` |
| U17 g040, g041 | granice | lim (n/(n+3))^(2n) | g040 k7, g041 k6 | nieczytelne | drobna | `e^(−6) = 1/e⁶` | Wiersz bez lewej strony; „dlaczego” wyjaśnia, ale na ekranie widać gołą równość | `lim = e^(−6) = 1/e⁶` |
| U18 g098 | granice | lim x→0 1/(1−cos(x)) | 1, 2, 4 | nieczytelne | drobna | `1/(1 − cos(x)) = −1/(cos(x) − 1)`; `cos(−0,01) − 1 ≈ −0,00005 < 0` | Przepisanie na `−1/(cos x − 1)` komplikuje, a wystarczyło `1 − cos x ≥ 0`. Wartość `cos(−0,01)` nie jest pokazana, więc `−0,00005` bierze się z kalkulatora | `cos(−0,01) ≈ 0,99995;  0,99995 − 1 = −0,00005 < 0`; ewentualnie k1 pominąć i napisać `1 − cos(0,01) ≈ 0,00005 > 0` |
| U19 g099 | granice | lim x→2 1/(2^x − 4) | 1, 3 | nieczytelne | drobna | `2^1,99 − 4 ≈ −0,02763 < 0`; `2^2,01 − 4 ≈ 0,02782 > 0` | Zapis `2^1,99` z przecinkiem można przeczytać jako `2^1` i `,99`; wartość potęgi nie jest pokazana | `2^(1,99) ≈ 3,9724;  3,9724 − 4 = −0,0276 < 0` |
| U20 g102 | granice | lim (ln(2n+1) − ln(2n+6)) | 1, 3 | skok | drobna | k1: `ln((2n + 1)/(2n + 6)) = ln((2n + 1)/(2(n + 3)))`; k3: `n(2 + 1/n)/(2n(1 + 3/n))` | Zamiana `2n + 6 = 2(n + 3)` w kroku o łączeniu logarytmów, bez słowa po co; w k3 brak linii `2n + 1 = n(2 + 1/n)` i `2(n + 3) = 2n(1 + 3/n)`, które w g020/g040 są | k3 dopisać: `2n + 1 = n(2n/n + 1/n) = n(2 + 1/n)`;  `2(n + 3) = 2n(1 + 3/n)` |
| U21 e045 | układ równań | 0,5x + y = 2, x − 1,5y = 1 (przeciwne) | 3, 5, 7, 8 | skok | drobna | `4 : 1,75 = 4 : (7/4)`; `0,5 · 16/7 = 8/7`; `y = 2 − 8/7`, `y = 6/7`; `16/7 − 1,5 · 6/7 = 16/7 − 9/7` | `1,75 = 7/4` w głowie (100 · 1,75 = 175, skrócenie), `0,5 = 1/2`, `2 − 8/7 = 14/7 − 8/7`, `1,5 · 6/7 = 9/7` | `1,75 = 175/100 = 7/4`;  `0,5 · 16/7 = (1/2) · 16/7 = 8/7`;  `2 − 8/7 = 14/7 − 8/7 = 6/7`;  `1,5 · 6/7 = (3/2) · 6/7 = 9/7` |
| U22 e047 | układ równań | x/2 + y/3 = 2, x − y = 1 (podstawianie) | 2, 5, 7, 8, 10 | skok | drobna | k2: `−y = 1 − x`, `y = (1 − x)/(−1) = x − 1`; k5: `(5/6)x − 1/3 = 2`; k7: `(5/6)x = 7/3`; k8: `x = 7/3 · 6/5 = 14/5`; k10: `(14/5)/2 + (9/5)/3 = 7/5 + 3/5` | k2: why mówi o jednej rzeczy, a są dwie (przeniesienie x i dzielenie przez −1), wynik `x − 1` bez rachunku; `1/2 + 1/3 = 5/6`, `2 + 1/3 = 7/3`, `42/15 = 14/5` (w e048 k4 pokazane, tu nie), dzielenie ułamków w sprawdzeniu | k2: `y = −(1 − x) = −1 + x = x − 1`;  k5: `1/2 + 1/3 = 3/6 + 2/6 = 5/6`;  k7: `2 + 1/3 = 6/3 + 1/3 = 7/3`;  k8: `7/3 · 6/5 = 42/15 = 14/5` |
| U23 e047 | układ równań | to samo | 2, 3 | zargon | drobna | `y = (1 − x)/(−1) = ⦃x − 1⦄`, `⟦(1/2)x + (1/3)⦃(x − 1)⦄⟧ = 2` | Obok ramki `⟦ ⟧` jest drugi znacznik `⦃ ⦄`. Jeśli ekran pokazuje go dosłownie, uczeń nie wie, co oznacza | upewnić się, że `⦃ ⦄` jest tylko drugim kolorem, nie widocznym nawiasem |
| U24 e048, e049 | układ równań | x/2 + y/3 = 2, x − y = 1 | e048 k3, 6, 8; e049 k2, 3 | skok | drobna | `⟦(5/6)x⟧ = ⟦7/3⟧`; `7/5 + (1/3)y = 2`; `(1/3)y = 3/5`; `−1/2 − 1/3 = −5/6`; `−2 − 1/3 = −7/3` | Dodawanie ułamków o różnych mianownikach i `14/10 = 7/5` ukryte | `1/2 + 1/3 = 3/6 + 2/6 = 5/6`;  `2 + 1/3 = 7/3`;  `1/2 · 14/5 = 14/10 = 7/5`;  `2 − 7/5 = 10/5 − 7/5 = 3/5` |
| U25 g109, g112, g117, g131, g138 | granice | de l'Hospital (kilka zadań) | g109 k2-3, g112 k2-3, g117 k2, g138 k2/k4 | skok | drobna | g109: `(3x² − x)′/(3x − 1)′ → (6x − 1)/3`; g112: `(9x² − 4)′ → 3/(18x)`, `3/(18 · (−2/3)) = 3/(−12) = −1/4`; g117: `lim 1/√(1 − (2x)²) · (2x)′ … 2/√(1 − 4x²)`; g138: `(x³)′ → 3x²`, `(1 − cos x)′ → sin x` | Same pochodne bez rachunku (`(3x²)′ = 3·2x`, `(x)′ = 1` pominięte w g117, `(−cos x)′ = sin x` ze znakiem), `18 · (−2/3) = −12`, `(2x)² = 4x²` | `(3x² − x)′ = 3·2x − 1 = 6x − 1, (3x − 1)′ = 3`;  `18 · (−2/3) = −36/3 = −12`;  `3/(−12) = −1/4`;  `(1 − cos x)′ = 0 − (−sin x) = sin x`;  g117 dopisać `(x)′ = 1` |
| U26 g127 | granice | lim x→−∞ √(1−x)/√(4−x), de l'Hospital | 1, 2 | nieczytelne | drobna | `lim … = lim(x→−∞) √(4 − x)/√(1 − x)` | Po pochodnych wyszedł ułamek odwrotny do wyjściowego (de l'Hospital niczego nie uprościł, tylko odwrócił); uczeń nie widzi, że to pętla i że wynik uratowało dopiero wyłączenie √(−x). Przejście `(−1/(2√(1−x)))/(−1/(2√(4−x)))` na odwrócony ułamek bez rachunku | dopisać `= (−1/(2√(1−x))) · (−2√(4−x)) = √(4−x)/√(1−x)` i zdanie „to jest odwrotność wyjściowego ułamka, więc liczymy go sposobem z nieskończonością” |
| U27 a031 | całka | ∫ 1/(x²−1) | 5, 6, 7 | nieczytelne | drobna | `ln|x − 1|/2 − ln|x + 1|/2 + C`; `4(x + 1) · (x − 1)) = 4x² − 4` | `ln|x − 1|/2` da się przeczytać jako `ln(|x − 1|/2)`. W k6 `(x + 1)(x − 1)` zamienione na `x² − 1` bez słowa | `(1/2)·ln|x − 1| − (1/2)·ln|x + 1| + C`;  `4(x + 1)(x − 1) = 4(x² − 1) = 4x² − 4` |
| U28 g110 | granice | lim x→1/3 (3x²−x)/(3x−1), Horner | 1 | interaktywnosc | drobna | `⟦(3x² − x) : (x − 1/3)⟧ = 3x`; tabelka dolny wiersz `3 0 0` | Odczyt ilorazu z dolnego wiersza (`3x + 0`) nie jest napisany | `dolny wiersz 3, 0 → iloraz 3x + 0 = 3x, reszta 0` (patrz uwagi o interaktywności) |

(Wiersz U28 to jedyna uwaga w g110; matematyka tabelki jest dobra, patrz „co jest dobre”.)

## Liczba uwag według ważności

- krytyczna: 0
- powazna: 10 (U01-U10)
- drobna: 18 (U11-U28)
- Zadania bez żadnych uwag poza interaktywnością: g108, g113, g116, g130, g141 (5 zadań). g110 ma jedną drobną uwagę (U28).

## Co jest dobre (nowe wiersze z paczki 4, które działają)

- g108, g110, g113: podstawienie `3 · (1/3)² − (1/3) = 3 · 1/9 − (1/3) = 1/3 − (1/3) = 0` i `9 · (−2/3)² − 4 = 9 · 4/9 − 4 = 4 − 4 = 0` jest w pełni rozpisane. Tabelki Hornera dla r = 1/3 i r = −2/3 są poprawne i widoczne (`here` opisuje każde mnożenie), a rozkład `3x(x − 1/3)/(3(x − 1/3))` i `3(x + 2/3)/((x + 2/3)(9x − 6))` ma podstawę w tabelce.
- g113 k3: `3/(9x − 6) = 3/(3(3x − 2)) = 1/(3x − 2)` pokazuje wyłączenie 3; k4: `1/(3 · (−2/3) − 2) = 1/(−2 − 2) = 1/(−4) = −1/4` jest rozpisane po kroku.
- g041 k1: `n/(n + 3) − 1 = n/(n + 3) − (n + 3)/(n + 3) = (n − (n + 3))/(n + 3) = (n − n − 3)/(n + 3) = −3/(n + 3)` to wzorowy rachunek f − 1; `2n · (−3/(n + 3)) = −6n/(n + 3)` również.
- g117 k3 i g131 k3: `2/√(1 − 4 · 0²) = 2/√(1 − 0) = 2/√1 = 2` i `3 · cos(3 · 0) = 3 · cos(0) = 3 · 1 = 3` rozpisane po kroku.
- g029/g030/g032/g033: pola `a², ab, b²` (i `a³, a²b, ab², b³`) wypisane osobno, z rozpisanym mnożeniem pod pierwiastkiem (`n⁶ + 2n⁵ + 8n⁵ + 16n⁴ = n⁶ + 10n⁵ + 16n⁴`); licznik `8n³ + 5n² − 4(2n³ − n²) = 8n³ + 5n² − (8n³ − 4n²) = … = 9n²` jest pełny.
- g058: znaki dla x → −∞ (`√(x²) = |x| = −x`, `6x = −6(−x)`) są pokazane w osobnych krokach; k9 kończy się rationalizacją z widocznym mnożeniem przez √2 (poza uwagą U06).
- e045/e046/e049: sprawdzenie wstawieniem obu równań, z rozpisanym `16/7 − 9/7 = 1`.
- e046 k3: dzielenie `4 : (7/4) = 4 · 4/7 = 16/7` i `(3/2) : (7/4) = 3/2 · 4/7 = 12/14 = 6/7` jest pokazane z odwróceniem ułamka.
- e047 k9: `y = (14/5) − 1 = 14/5 − 5/5 = 9/5` (jedynka zamieniona na piątki) bardzo czytelne.
- a031/a033 k6: sprawdzenie całki pochodną jest rozpisane do końca, z `u = x + 1, (ln|u|)′ = 1/u` i wspólnym mianownikiem.
- g020 k5: `(2 + 0)/(4 + 0)² = 2/4² = 2/16 = 1/8` rozpisane po kroku.
- g102 k5-6 i g013 k5: podstawienia `0` rozpisane (`√(4 + 0) → √4 → 2`), wynik 1/5 policzony.
- g009 k3: pod krokiem rozpisane `2² · 5⁵ = 4 · 3125 = 12500`, `3² · 4³ = 9 · 64 = 576`, `12500/576 = (4 · 3125)/(4 · 144)`.

## Interaktywność (lekkie stuknięcie), według zadań

- g009: stuknięcie `n¹⁰` i `n¹¹` pokazuje dodawanie wykładników (4 + 5 + 1, 2 + 9); stuknięcie `12500/576` pokazuje skracanie przez 4.
- g013: stuknięcie `1/√n` pokazuje `n^(1/2 − 1) = n^(−1/2)`; stuknięcie `√(4 + 0) = 2`.
- g015: stuknięcie `n∛n` pokazuje `n^(4/3)`; stuknięcie `n^(1/12)` pokazuje `16/12 − 15/12`; stuknięcie `13/12` pokazuje wspólny mianownik.
- g020: stuknięcie `(4n + 5)²` pokazuje `n²(4 + 5/n)²`; stuknięcie `−3/2` pokazuje `4^(−3/2) = 2^(−3) = 1/8`.
- g029, g030, g032, g033: stuknięcie `a², ab, b²` (lub `a³ …`) pokazuje rozpisany iloczyn; stuknięcie `n²`, `n³` przed nawiasem pokazuje `(n³)^(2/3)`; stuknięcie `∛64` pokazuje `4³ = 64`; stuknięcie `4∜16 + 2√16 + …` pokazuje `4·2 + 2·4 + 8 + 8`.
- g040, g041: stuknięcie `aₙ` pokazuje `n/(n+3) = 1 − 3/(n+3)`; stuknięcie `r` pokazuje `2n : aₙ`; stuknięcie `e^(−6)` pokazuje `lim = e^(lim g·(f − 1))`.
- g058: stuknięcie `−3√2/4` pokazuje `√8 = 2√2` i mnożenie przez `√2/√2`; stuknięcie `|x| = −x` pokazuje przykład x = −3.
- g098, g099: stuknięcie przybliżenia (`≈ −0,00005`, `≈ −0,02763`) pokazuje wartość `cos(0,01)` i `2^1,99`; stuknięcie `0⁻` pokazuje wykres znaku mianownika.
- g102: stuknięcie `ln(…)` pokazuje `ln a − ln b = ln(a/b)`; stuknięcie `2/2 = 1` pokazuje wyłączenie n.
- e045-e049: stuknięcie `1,75` pokazuje `7/4`; stuknięcie `5/6` pokazuje `3/6 + 2/6`; stuknięcie `W`, `Wx`, `Wy` pokazuje, która kolumna została wymieniona; stuknięcie `✓` pokazuje podstawienie do równania.
- g108, g109, g112: stuknięcie wartości podstawienia (`= 1/3`, `−1/4`) pokazuje cały rachunek `18 · (−2/3) = −12`; stuknięcie `(3x² − x)′` pokazuje `3·2x − 1`.
- g110, g113: stuknięcie nawiasu `(x − 1/3)` lub `(x + 2/3)` pokazuje tabelkę Hornera i `(x − r) · Q = W` (sprawdzenie mnożeniem).
- g116, g117, g130, g131, g138: stuknięcie `⟦arcsin(2x)/(2x)⟧` pokazuje trik „× 2/2”; stuknięcie `(sin(3x))′` pokazuje pochodną funkcji złożonej `cos(3x) · 3`; stuknięcie `1/6` pokazuje `1/6 · sin x/x`.
- g127: stuknięcie `√(4 − x)/√(1 − x)` pokazuje, że to odwrotność wyjściowego ułamka; stuknięcie `√(−x)` pokazuje `(−x)(1 − 4/x) = 4 − x`.
- g141: stuknięcie `3(x − 2)` pokazuje `3x − 6 = 3(x − 2)`; stuknięcie `(x − 2)(x + 2)` pokazuje mnożenie z powrotem.
- a031, a033: stuknięcie `A`, `B` pokazuje pełne podstawienie x = −1 / x = 1 do `1 = A(x − 1) + B(x + 1)`; stuknięcie `✓` pokazuje wspólny mianownik w sprawdzeniu.

## Czy umiałbym rozwiązać podobne zadanie sam, tylko z tych kroków?

- g009: tak, wiem, że wyłączam n z każdego nawiasu i porównuję wykładniki (10 kontra 11).
- g013: tak, ale z drobnym potknięciem przy `n^(1/2)/n`; schemat „dziel przez n” widać dobrze.
- g015: nie do końca, bo nie widzę, skąd `n^(4/3)` z `n∛n` i jak odjąć `4/3 − 1/4` (U01, U02).
- g020: nie do końca, bo `(4n+5)² = n²(4 + 5/n)²` i wykładnik −3/2 trzeba zgadnąć (U03, U04).
- g029: tak, sprzężenie dla ∛ jest rozpisane do końca.
- g030: tak, wyłączenie 4 spod pierwiastka i sprzężenie widać; końcowe `∛4∛16 = ∛64` wymaga zaufania (U15).
- g032: tak, ale w k5 sam zbieram `n²·n = n³` (U08).
- g033: nie do końca, bo zdanie przy k4 jest nieprawdziwe i `n²·n` w k6 trzeba zrobić samemu (U05, U08).
- g040: nie do końca, bo „dorabianie jedynki” (`n/(n+3) = 1 − 3/(n+3)`) nie jest rozpisane (U07).
- g041: tak, wzór skrócony z f − 1 jest rozpisany wzorowo.
- g058: tak, znaki dla −∞ są w osobnych krokach; końcówkę `√8 = 2√2` muszę znać (U06).
- g098: tak, wystarczą znaki mianownika, choć `−1/(cos x − 1)` jest okrężne (U18).
- g099: tak, ale wartości `2^1,99` biorę z kalkulatora (U19).
- g102: tak, schemat jest taki sam jak w g020; brakuje tylko linii wyłączenia n (U20).
- e045: tak, poza `1,75 = 7/4` (U21).
- e046: nie do końca, bo nie widzę, którą kolumnę wymieniać dla Wx i Wy (U09).
- e047: tak, podstawianie jest jasne; ułamki dodaję w głowie (U22).
- e048: tak, mnożenie przez 1/3 i dodawanie stronami jest widoczne.
- e049: nie do końca, jak e046 (U09).
- g108: tak, wyłączenie x, skrócenie i podstawienie są pełne.
- g109: tak, pochodne wymagają znajomości `(3x²)′ = 6x` (U25).
- g110: tak, tabelka Hornera daje iloraz (U28 to drobiazg).
- g112: tak, poza `18 · (−2/3) = −12` (U25).
- g113: tak, tabelki i skrócenie są kompletne.
- g116: tak, trik ×2/2 i znana granica są wyraźne.
- g117: tak, pochodna funkcji złożonej rozpisana; mianownik `(x)′ = 1` domyślny (U25).
- g127: nie do końca, bo de l'Hospital daje odwrócony ułamek i nie rozumiem, po co ta pętla (U26).
- g130: tak, ten sam trik co w g116.
- g131: tak, pochodna z funkcją wewnętrzną jest rozpisana.
- g138: tak, dwa razy de l'Hospital, potem znana granica; pochodne biorę z tablicy.
- g141: tak, rozkład na czynniki i skrócenie są pełne.
- a031: tak, ułamki proste z podstawianiem miejsc zerowych i sprawdzenie są kompletne (zapis `ln|x − 1|/2`, U27).
- a033: tak, ale podstawienie `A(−1 − 0)` jest mylące (U10).
