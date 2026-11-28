# Raport: słaby uczeń (35 zadań, całka a031 pominięta)

Wejście: uczen.json (36 zadań, bez a031). Matematyki nie oceniałem; rachunki podane w krokach sprawdziłem tylko pobieżnie i nie znalazłem błędu liczbowego. Krytycznych: 0.

## Tabela uwag

| id | dział | zadanie (q) | krok k | kategoria | ważność | cytat | czego brakuje | propozycja zapisu |
|---|---|---|---|---|---|---|---|---|
| g094, g096, g099, g103, g104 | granice | 1/(x²−3x+2), 1/(√x−2), 1/(2^x−4), 1/x, x/(x−3) | "Granica jednostronna 1⁻" itd. (k=3 i 5) | dlaczego-falszywe | powazna | why: "Dzielimy przez coraz mniejszą liczbę, więc wynik rośnie bez końca; znak zależy od strony." przy wyniku −∞ | Dla −∞ zdanie jest nieprawdziwe (wynik maleje bez końca). "Coraz mniejsza liczba" przy ujemnym mianowniku myli (−0,001 jest większe niż −0,01). Nie widać też, skąd znak wyniku. | why zależne od znaku: "Mianownik jest ujemny i coraz bliższy 0, np. 1/(−0,01) = −100, 1/(−0,0001) = −10000. Wartości coraz większe co do wielkości, ze znakiem minus: −∞." Dla +∞ analogicznie z dodatnim. |
| g098 | granice | 1/(1−cos x) | 2 "Wyłączam minus przed ułamek" | dlaczego-falszywe | powazna | why: "Zmieniam znak na dole, żeby pierwszy wyraz stał tam z plusem. Minus idzie na przód."; dymek: "…w kolejności, której potrzebuje następny krok, np. mnożenie przez sprzężenie" | Przed zmianą pierwszy wyraz mianownika (1 w 1−cos x) JUŻ jest z plusem, więc powód jest nieprawdziwy. Następny krok to znak mianownika przy 0, nie sprzężenie. Przekształcenie wygląda na zbędne (1 − cos x > 0 wprost). | Usunąć krok albo uzasadnić prawdziwie: "Chcę mieć w mianowniku cos(x) − 1, bo znak tej różnicy sprawdzam liczbą próbną" i usunąć zdanie o sprzężeniu z dymka. |
| g098 | granice | 1/(1−cos x) | 7 "Wynik" | skok | powazna | k=4: "= +∞", k=6: "= +∞", k=7: "lim(x→0) 1/(1 − cos(x)) = +∞" | W g094/g103 jest krok "Granice jednostronne są różne"; tu brak kroku "są równe, więc granica jest": uczeń nie wie, dlaczego z dwóch jednostronnych robi się jedna. Brak też działania −1/0⁻ = +∞. | Dodać krok "Granice jednostronne są równe": `lim(x→0⁻) = +∞,  lim(x→0⁺) = +∞  ⇒  lim(x→0) = +∞`; why: "Z obu stron to samo, więc granica istnieje." W kroku 4/6: `−1/0⁻ = −1/(−0,00005) = +20000`. |
| e041, e042 (e015 tak samo nazwane) | równania | układy 3×3 | 3 "Zapisuję układ schodkowy", 4 "Wyliczam y z równania II′" | dlaczego-falszywe | powazna | `x + y + z = 6 / −y − 3z = −11 / −2y = −4`; dymek: "Taki układ schodkowy rozwiązujemy od dołu: najpierw z, potem y, na końcu x." | To nie jest schodek z na dole: trzecie równanie ma tylko y, więc rozwiązujemy najpierw y, potem z. Dymek jest tu nieprawdziwy. Kolejność linii w układzie jest zmieniona bez słowa (II′ i III′ zamienione miejscami), więc "równanie II′" w kroku 4 to LINIA TRZECIA, a "III′" w kroku 5 to linia druga. Linie w układzie nie mają nazw. | W kroku układu podpisać linie: `I: x + y + z = 6`, `III′: −y − 3z = −11`, `II′: −2y = −4`; why: "Trzecie równanie ma tylko y, więc zaczynam od y." Albo ustawić linie tak, by ostatnia miała jedną niewiadomą w kolejności z, y (zamienić nazwy). Dymek: "od dołu, od równania z jedną niewiadomą". |
| e015 | równania | x+y+z=6, 2x−y+z=3, x+2y−z=2 | 4/5 "Zapisuję układ schodkowy", "Wyliczam z z równania II″" | dlaczego-falszywe | powazna | `x + y + z = 6 / y − 2z = −4 / −7z = −21`, "z z równania II″" | Równanie −7z = −21 stoi jako trzecie, a nazywa się II″; w e021/e022 analogiczne trzecie to III″. Nazwa niespójna z położeniem i z dymkiem (c₃″). | Po kroku 3 przenazwać: `III″: −7z = −21` i w kroku 5 pisać "z równania III″"; lub podpisać linie układu. |
| e015, e041, e042 | równania | układy 3×3 | 2 "Usuwam x z równań II i III" | skok | powazna | `−2 · I:  −2x − 2y − 2z = −12` potem `II − 2 · I:  −3y − z = −9` | Pokazana linia to (−2)·I, a operacja nazywa się "II − 2·I" (odejmowanie). Uczeń widzi dwa różne znaki i nie wie, czy dodać, czy odjąć. W e041 pomocnicza linia stoi po wierszu, którego nie dotyczy (II − I), a dotyczy trzeciego. | `2 · I:  2x + 2y + 2z = 12`, potem `II − 2 · I:  (2x − y + z) − (2x + 2y + 2z) = −3y − z,  3 − 12 = −9`. W e041 linię "2·I" wstawić tuż przed "III − 2·I". |
| e015, e021, e022 | równania | układy 3×3 | "Usuwam y z równania III′" (e015 k=3, e021 k=3, e022 k=4) | dlaczego-falszywe | powazna | why: "Tak samo jednym z dwóch nowych równań usuwam następną niewiadomą z tego drugiego z nich. Zostaje w nim jedna litera." | Zdanie jest poplątane (kto kogo usuwa) i nie wskazuje, którego równania użyto i do czego. W e022 tego kroku w ogóle nie dotyczy mnożenie. | "Używam równania III′, żeby zlikwidować y w II′: dodaję je do II′ tak, aby y się skróciło. Zostaje tylko z." |
| e015, e020, e022, e041, e042 | równania | układy 3×3 | 2/3 (krok z odejmowaniem) | dlaczego-falszywe | drobna | why: "Mnożę równania przez takie liczby… i dodaję je stronami." przy `II − I:  −2y = −4` (bez mnożenia, odejmowanie) | Why opisuje inną operację niż pokazana (e020, e022 w ogóle bez mnożenia). | "Odejmuję równanie I od II i III, żeby x się skróciło." |
| e022 | równania | y+z=3, x+z=2, x+y=1 | 2 "Zamieniam kolejność równań" | dlaczego-falszywe | powazna | why: "Na górę daję równanie z najprostszą liczbą przy pierwszej niewiadomej, żeby odejmować bez ułamków." | Prawdziwy powód: pierwsze równanie (y+z=3) nie ma x, więc nie można nim usunąć x. "Najprostsza liczba" nic nie wyjaśnia (w obu równaniach przy x stoi 1). | "Na górze musi stać równanie, w którym jest x. Równanie y + z = 3 nie ma x, więc przesuwam je niżej." |
| g020 | granice | log₄(2n²+3) − 2log₄(4n+5) | 7 "Logarytm jest ciągły" | skok | powazna | `→ log₄(1/8) = log₄(4^(−3/2)) = −3/2` | Skąd 1/8 = 4^(−3/2): wymaga 8 = 2³, 4 = 2², więc 4^(3/2) = 8. Nie widać. | `1/8 = 2^(−3),  4 = 2²,  więc 1/8 = (2²)^(−3/2) = 4^(−3/2)`, albo `log₄(1/8) = −log₄(8),  4^(3/2) = (√4)³ = 8`. |
| g020 | granice | j.w. | 2 "Łączymy logarytmy w jeden" | skok | drobna | `⟦log₄((2n² + 3)/(4n + 5)²)⟧`, why bez słowa o kwadracie | Przejście 2·log₄ f → log₄ f² jest tylko w dymku (bez liczb, here puste); why mówi tylko o ułamku. | why dopisać zapis: `2log₄(4n+5) = log₄((4n+5)²)`. |
| g102 | granice | ln(2n+1) − ln(2n+6) | 2 i 4 | skok / nieczytelne | powazna | k=2: `⟦ln((2n + 1)/(2(n + 3)))⟧`; k=4: `n(2 + 1/n)/(2n((1 + 3/n)))` | 2n+6 → 2(n+3) zrobione w głowie przy "Łączymy". W k=4/5/6 podwójny nawias `((1 + 3/n))` (zepsuty zapis), 2(n+3) = 2n(1+3/n) niewidoczne. | k=2: `2n + 6 = 2(n + 3)`; k=4: `2n + 6 = 2n(1 + 3/n)`, zapis `(2n + 1)/(2n(1 + 3/n)) = n(2 + 1/n)/(2n(1 + 3/n))` (pojedynczy nawias). |
| g101 | granice | log(100n+1) − log(n+6) | 7 | zargon | drobna | `log(100) = log(10²) = 2` | "log" bez podstawy (10) niewyjaśnione w tym zadaniu (wyjaśnione tylko w e104). | `log(100) = log₁₀(100) = log₁₀(10²) = 2`. |
| e016 | równania | 4^x − 3·2^x + 2 = 0 | 2 "Zapisuję potęgi przez 2^x" | skok | powazna | `4^x = ⟦(2^x)²⟧` | Brakuje 4 = 2² i (2²)^x = (2^x)². | `4^x = (2²)^x = 2^(2x) = (2^x)²`. |
| e016 | równania | j.w. | 7 "Liczę dwa rozwiązania" | dlaczego-falszywe | drobna | why: "…i tak dostaję x₁ oraz x₂." przy `t₁ = …`, `t₂ = …` | Nazwy: w kroku są t₁, t₂, w why x₁, x₂ (to samo w dymku "wzory na rozwiązania"). | "…i tak dostaję t₁ oraz t₂." |
| e016 | równania | j.w. | 12 | skok | drobna | `2^x = 2¹` | Przy 1 = 2⁰ jest osobna linia, przy 2 = 2¹ nie ma. | `2 = 2¹` / `2^x = 2¹`. |
| e044 | równania | 0,5x+y=2, x−1,5y=1 (podstawianie) | 8 "Mnożę obie strony przez 4/7" | skok / dlaczego-falszywe | powazna | `1,75x = 4` → `x = 4 · 4/7 = 16/7`; why: "Przy niewiadomej stoi ułamek." | Stoi 1,75, nie ułamek; skąd 4/7 (1,75 = 7/4) nie widać. | `1,75 = 7/4,  więc mnożę przez 4/7:  x = 4 · 4/7 = 16/7`. |
| e044 | równania | j.w. | 9 "Wstawiam x = 16/7" | skok | drobna | `y = 2 − 0,5 · (16/7) = 6/7` | Brak 0,5·16/7 = 8/7 i 2 − 8/7. | `= 2 − 8/7 = 14/7 − 8/7 = 6/7`. |
| e045 | równania | j.w. (przeciwne wsp.) | 4 "Dzielę obie strony przez 1,75" | skok | powazna | `x = 4/1,75 = 16/7` | Dzielenie przez dziesiętne 1,75 do 16/7 w głowie. | `4/1,75 = 4/(7/4) = 4 · 4/7 = 16/7`. |
| e045 | równania | j.w. | 6, 7 | skok | drobna | `y = 2 − 8/7`, `y = 6/7`; k=5: `0,5 · 16/7` | 0,5·16/7 = 8/7 i 2 − 8/7 pominięte. | k=5: `0,5 · 16/7 = 8/7`; k=7: `y = 14/7 − 8/7 = 6/7`. |
| e046 | równania | j.w. (wyznaczniki) | 4 "Dzielę przez W" | skok | powazna | `x = −4/(−1,75) = 16/7`, `y = −1,5/(−1,75) = 6/7` | Dwa dzielenia przez −1,75 jako sam wynik (drugie: 1,5/1,75 = 6/7). | `−4/(−1,75) = 4/1,75 = 4 · 4/7 = 16/7`; `−1,5/(−1,75) = 1,5/1,75 = 3/2 · 4/7 = 12/14 = 6/7`. |
| e047 | równania | x/2+y/3=2, x−y=1 (podstawianie) | 4 "Podstawiam do pierwszego równania" | nieczytelne | powazna | `⟦1/2x + 1/3(x − 1)⟧ = 2` | Zapis "1/2x" czyta się jako 1/(2x); w k=2 było poprawne `(1/2)x`. | `(1/2)x + (1/3)(x − 1) = 2` |
| e047, e048, e049 | równania | x/2+y/3=2, x−y=1 | 2 "Porządkuję równania" | dlaczego-falszywe | powazna | dymek "Przenoszenie wyrazu na drugą stronę"; why: "niewiadome po lewej w tej samej kolejności, liczba po prawej." przy `x/2 + y/3 = 2` → `(1/2)x + (1/3)y = 2` | Żaden wyraz nie jest przenoszony; zmienia się tylko zapis x/2 na (1/2)x. Dymek i why nie pasują. | why: "Zapisuję x/2 jako (1/2)x i y/3 jako (1/3)y: to to samo, a współczynniki widać od razu." Dymek usunąć albo zamienić na "ułamek jako współczynnik". |
| e047 | równania | j.w. | 6, 8, 9, 11 | skok | drobna | `(5/6)x − 1/3 = 2`; `7/3`; `x = 7/3 · 6/5 = 14/5`; `(14/5)/2 + (9/5)/3 = 7/5 + 3/5` | 1/2+1/3 = 5/6, 2+1/3 = 7/3, 42/15 = 14/5 jako sam wynik. | `1/2 + 1/3 = 3/6 + 2/6 = 5/6`; `2 + 1/3 = 6/3 + 1/3 = 7/3`; `7/3 · 6/5 = 42/15 = 14/5`. |
| e048 | równania | j.w. (przeciwne wsp.) | 5 "Dzielę obie strony przez 5/6" | nieczytelne / skok | powazna | `x = 7/3/(5/6) = 14/5` | Podwójna kreska ułamkowa `7/3/(5/6)` niejednoznaczna; dzielenie ułamków zrobione w głowie. | `x = (7/3) : (5/6) = 7/3 · 6/5 = 42/15 = 14/5`. |
| e048 | równania | j.w. | 6, 7 | nieczytelne / skok | drobna | `1/2 · 14/5 + 1/3y = 2`, `(1/3)y = 2 − 7/5` | "1/3y" dwuznaczne; 1/2·14/5 = 7/5 pominięte. | `(1/2) · (14/5) + (1/3)y = 2`, `(1/2)·(14/5) = 7/5`. |
| e049 | równania | j.w. (wyznaczniki) | 5 "Dzielę przez W" | nieczytelne / skok | powazna | `x = −7/3/(−5/6) = 14/5`, `y = −3/2/(−5/6) = 9/5` | Ta sama podwójna kreska; dwa dzielenia ułamków jako sam wynik. | `x = (−7/3) : (−5/6) = 7/3 · 6/5 = 14/5`; `y = (−3/2) : (−5/6) = 3/2 · 6/5 = 18/10 = 9/5`. |
| e049 | równania | j.w. | 3, 4 | skok | drobna | `−1/2 − 1/3 = −5/6`, `−2 − 1/3 = −7/3`, `1/2 − 2 = −3/2` | Wspólny mianownik w głowie. | `−1/2 − 1/3 = −3/6 − 2/6 = −5/6` itd. |
| e050, e051 | równania | x³ = 8 | 7 (e050), 9 (e051) "Delta ujemna: ten czynnik nie daje rozwiązań" | zargon | drobna | `brak rozwiązań rzeczywistych` | "Rzeczywistych" niewyjaśnione; why mówi "Pierwiastka z liczby ujemnej nie ma" (OK w tym kontekście), dymek mówi tylko "żadnego". | `Δ = −12 < 0, √Δ nie istnieje, więc ten czynnik nigdy nie jest 0` (słowo "rzeczywistych" pominąć lub wyjaśnić). Tekst why i dymek zgodne z krokiem. |
| e050 | równania | x³ = 8 | 3 "Rozkładam różnicę sześcianów" | skok | drobna | `x³ − 2³ = ⟦(x − 2)(x² + 2x + 4)⟧` | Podstawienie do (a−b)(a²+ab+b²) niewidoczne; dymek ma a = x, b = 2 w here, więc OK, ale pośredni zapis pomógłby. | `(x − 2)(x² + x·2 + 2²) = (x − 2)(x² + 2x + 4)`. |
| z023 | rozkład | x³−3x²−x+3 | 5 "Składam całość" | dlaczego-falszywe | powazna | dymek "Postać iloczynowa": "Każde miejsce zerowe x₁, x₂ daje nawias (x − x₁). Przed nawiasami stoi liczba a przy x²." | Dymek dotyczy trójmianu kwadratowego (x₁, x₂, a przy x²); tu wielomian 3. stopnia, trzy nawiasy, współczynnik 1 przy x³. | Dymek: "Każdy czynnik (x − r) pochodzi z miejsca zerowego r. Tu miejsca zerowe to 1, −1, 3, a współczynnik przy x³ to 1." |
| e105 | równania | log₂(x+3) = log₂(2x) | 4 "Przenoszę x na lewo, liczby na prawo" | dlaczego-falszywe | drobna | `x − 2x = −3` | Etykieta mówi "x na lewo", a naprawdę przenosi się 2x z prawej na lewo i 3 z lewej na prawą, dwa przeniesienia naraz. | Etykieta "Przenoszę 2x na lewo, a 3 na prawo"; zapis `x + 3 = 2x  →  x − 2x = −3`. |
| e105 | równania | j.w. | 2 "Wyznaczam dziedzinę" | skok | drobna | `x > −3 / x > 0 / D = (0, +∞)` | Przecięcie warunków x > −3 i x > 0 w głowie. | `D = (−3, +∞) ∩ (0, +∞) = (0, +∞)`. |
| e015, e041, e042, e083, e044 | równania | różne | kroki wstawiania | skok | drobna | e015 k=7 `y = −4 + 6` po `y − 2 · 3 = −4`; e083 k=2 `y = (12 − 2x)/3 = 4 − (2/3)x`; e083 k=5 `(13/3)x`; e083 k=9 `y = 4 − (2/3) · 3 = 2`; e015 k=2 pomocnicze | Pominięte pośrednie: 2·3 = 6, 12/3 = 4, 3 + 4/3 = 13/3, (2/3)·3 = 2. | e015 k=6: `y − 6 = −4`; e083 k=2: `y = 12/3 − (2/3)x = 4 − (2/3)x`; k=5: `3 + 4/3 = 9/3 + 4/3 = 13/3`; k=9: `(2/3) · 3 = 2`. |
| g094 | granice | 1/(x²−3x+2) | 2 i 4 | skok | drobna | `0,99² − 3 · 0,99 + 2 = 0,0101 > 0`, `1,01² − 3 · 1,01 + 2 = −0,0099 < 0` | Trzy działania w jednym kroku bez wartości częściowych. | `0,9801 − 2,97 + 2 = 0,0101 > 0`; `1,0201 − 3,03 + 2 = −0,0099 < 0`. |
| g094, g096, g098, g099, g103, g104 | granice | j.w. | "Granica jednostronna …" | zargon | drobna | `mianownik → 0⁺`, `licznik → 1` | Zapis 0⁺ / 0⁻ jako wartości mianownika: dymek tłumaczy ⁺/⁻ tylko przy x→a, nie przy mianowniku. Brak reguły znaku ułamka (liczba / mała dodatnia = duża dodatnia). | W dymku: "0⁺ = liczby dodatnie bardzo bliskie 0, 0⁻ = ujemne bardzo bliskie 0." |
| g019, g020, g100, g101, g102 | granice | log w granicy | 1 "Granica" | skok | drobna | `[⟦∞ − ∞⟧]`, why: "Oba składniki uciekają do nieskończoności" | Dlaczego log(8n+1) → ∞ nie jest pokazane (jednokrokowe, ale uczeń może nie wiedzieć). | why dopisać: "log(8n+1) rośnie bez końca, gdy n rośnie." |
| g019, g020, g100, g101, g102 | granice | log w granicy | 7 "Logarytm jest ciągły" | zargon | drobna | label: "Logarytm jest ciągły"; dymek: "Logarytm jest funkcją bez skoków, o ile argument jest dodatni." | "Ciągły" nieobjaśnione poza dymkiem; strzałka `→` na początku `math` nieobjaśniona. Samo zdanie w dymku zgodne z krokiem. | why: "Wartość w granicy to log z wartości w granicy: lim log f = log(lim f), bo log nie robi skoków." |
| e083 | równania | 2x+3y=12; 3x−2y=5 | 3 | nieczytelne | drobna | why: "Zamiast tej litery wpisuję to, co wyszło w poprzednim kroku." (też e044, e047) | "Tej litery" nie wskazuje: którą literę (y). | "Zamiast y wpisuję wyrażenie z poprzedniego kroku." |
| e016 | równania | 4^x−3·2^x+2=0 | 3 | zargon | drobna | `t = 2^x,  t > 0` | Dlaczego t > 0 uczeń dowie się dopiero w kroku 8. | why: "t = 2^x jest zawsze dodatnie, więc szukam tylko t > 0." |

## Hasła, które sprawdziłem i nie wnoszą uwag

- Granice: "Tuż z lewej/prawej", "Granice jednostronne są różne" w g094, g096, g099, g103, g104 są zgodne z krokami (znaki mianownika zgodne z liczbami próbnymi, ≈ użyte tam, gdzie liczby przybliżone: g096, g098, g099; "=" tam, gdzie dokładne: g094, g104). Jedyny problem to why o "rośnie bez końca" (wyżej).
- "Liczymy osobno granicę wyrażenia pod logarytmem" i dymek "Granica logarytmu": zgodne z krokiem (g019, g020, g100, g101, g102).
- Wyznaczniki |a b; c d|: W, Wx, Wy w e046, e049, e085 dają zgodne z dymkiem a₁b₂ − a₂b₁ wartości (kolumna wymieniona poprawnie); problem tylko przy dzieleniu (wyżej). e085 bez uwag.
- Gauss: e021 (z kombinacją 2·II + 3·I i "III″"), e020 pod względem nazw poprawne.
- "Grupuję wyrazy w pary" z linią `−x + 3 = −(x − 3)` (z023): zgodne i czytelne, znak poprawny. Dymek "Różnica sześcianów" (e050, z014): prawdziwy, here a = x, b = 2 pasuje. "Podstawiam t" (e016): zgodne z krokiem.
- Tabelka Hornera (e051): zgodna z tekstem dymka (`r = 2`, 1 0 0 −8 / 2 4 8 / 1 2 4 0).
- Zadania bez uwag poza interaktywnością: e008, e103, e104, e084, e085, z014 (6 zadań).

## Interaktywność (wszystkie zadania)

- g019, g020, g100, g101, g102: stuknięcie wyniku ułamka pod logarytmem pokazałoby, że log(8n+1) → ∞ (∞−∞); stuknięcie `1/n → 0` pokazałoby tabelkę n = 10, 100, 1000; stuknięcie `log₄(1/8)` pokazałoby 4^(−3/2) = 1/8 (g020); stuknięcie `2n(1+3/n)` pokazałoby rozpisanie 2n+6 (g102); stuknięcie `log` pokazałoby "podstawa 10" (g101).
- e008, e103, e104, e105: stuknięcie `D` pokazałoby oś liczbową z dziedziną; stuknięcie `2³` / `10²` / `3²` pokazałoby, że log_a(b) = c ⇔ a^c = b na liczbach tego zadania; e105: stuknięcie `x = 3 ∈ D` pokazałoby podstawienie 3 do obu logarytmów.
- e015, e020, e021, e022, e041, e042: stuknięcie nazwy `II′`, `III″` podświetlałoby odpowiednią linię układu; stuknięcie linii "II − 2 · I" rozpisałoby dodawanie współczynników kolumna po kolumnie.
- e016: stuknięcie `t² − 3t + 2` pokazałoby, że to 4^x − 3·2^x + 2 po podstawieniu; stuknięcie `2^x = 1` pokazałoby wykres/tabelkę, że 2^x nigdy nie jest ≤ 0.
- g094, g096, g098, g099, g103, g104: stuknięcie liczby próbnej (0,99 / 1,01 / −0,01) pokazałoby dodatkowe punkty 0,999 i 0,9999 z wartością ułamka; stuknięcie `0⁻` / `0⁺` pokazałoby objaśnienie znaku ułamka.
- e044–e049, e083–e085: stuknięcie `1,75` pokazałoby 1,75 = 7/4; stuknięcie `W`, `Wx`, `Wy` pokazałoby podstawioną macierz z kolorowaniem przekątnych; stuknięcie `16/7` pokazałoby sprawdzenie; stuknięcie `7/3 · 6/5` pokazałoby skracanie krzyżowe.
- e050, e051, z014: stuknięcie `(x − 2)(x² + 2x + 4)` pokazałoby mnożenie z powrotem do x³ − 8; stuknięcie `Δ = −12` pokazałoby parabolę x²+2x+4 nad osią (brak miejsc zerowych); e051: stuknięcie tabelki Hornera pokazałoby, skąd każda liczba.
- z023: stuknięcie `x²(x − 3) − 1 · (x − 3)` pokazałoby rozpisanie wyłączania; stuknięcie `(x − 1)(x + 1)(x − 3)` pokazałoby miejsca zerowe 1, −1, 3 na osi.

## Pytanie obowiązkowe: "Czy umiałbym rozwiązać podobne zadanie sam, tylko z tych kroków?"

- g019: tak, schemat jest powtarzalny; brakuje tylko wzoru logarytmu wartości (log₂8 = 3 pokazane).
- g020: nie do końca, log₄(1/8) = −3/2 jest skokiem.
- e008: tak.
- e015: tak, ale z trudem z powodu nazw II″/III′ i dziwnego zdania "Tak samo jednym z dwóch…".
- e016: tak, poza 4^x = (2^x)².
- e020: tak.
- e021: tak.
- e022: nie do końca: nie wiem, po co zamieniono równania.
- g094: tak, po poprawieniu why o −∞.
- g096: tak.
- g098: nie do końca: krok "Wyłączam minus" jest niezrozumiały i brak sklejenia stron.
- g099: tak.
- e041: nie do końca: kolejność linii i dymek "najpierw z" przeczą rachunkowi.
- e042: nie do końca, z tego samego powodu.
- g100: tak.
- g101: tak (po dopowiedzeniu podstawy log).
- g102: nie do końca: 2n+6 → 2(n+3) i podwójny nawias.
- e044: nie: 4/7 z 1,75 niewidoczne.
- e045: nie do końca: 4/1,75 = 16/7.
- e046: nie do końca: dzielenie przez −1,75.
- e047: tak, ale zapis 1/2x trzeba odgadnąć.
- e048: nie do końca: dzielenie ułamków przez ułamek i zapis 7/3/(5/6).
- e049: nie do końca: j.w.
- g103: tak.
- g104: tak.
- e050: tak.
- e051: tak.
- z014: tak.
- z023: tak, to najlepszy zapis z całej partii; dymek postaci iloczynowej do poprawy.
- e083: tak.
- e084: tak.
- e085: tak.
- e103: tak.
- e104: tak.
- e105: tak.
- a031: pominięte (całka).

## Licznik

Wiersze w tabeli: 40 (wiersze zbiorcze liczone raz, choć dotyczą wielu zadań): 0 krytycznych, 19 poważnych, 21 drobnych. Zadania bez żadnych uwag poza interaktywnością: e008, e084, e085, e103, e104, z014 (6).
