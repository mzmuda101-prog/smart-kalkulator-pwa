# Chemia: reakcje, bilansowanie, redoks, obliczenia — projekt

Data: 2026-12-13. Zakres ustalony przez agenta na prośbę Mateusza („sam ustal zakres”). Do akceptacji.

## Po co
Mateusz: wpisać reakcję, dostać ją zbilansowaną i policzoną, z tłumaczeniem „co gdzie i dlaczego” przy każdym kroku.
Poziom: chemia ogólna i nieorganiczna na pierwszym roku studiów. Wzorzec jakości: kroki z dymkami jak przy granicach (łańcuch „to → to” jak na kartce).

## Cele / nie-cele / anty-cele
- **Cele:** poprawne współczynniki dla każdej reakcji, którą da się zbilansować; redoks metodą bilansu elektronowego
  i jonowo-elektronową (środowisko kwaśne i zasadowe); obliczenia z reakcji (gramy, mole, objętość gazu, odczynnik limitujący,
  wydajność); zdanie „dlaczego” przy każdym kroku-przekształceniu.
- **Nie-cele (na teraz):** przewidywanie produktów z samych substratów, chemia organiczna strukturalna (wzory szkieletowe),
  pH/równowagi, elektrochemia (E°, Nernst), termochemia — osobne etapy po K3, każdy z własnym planem.
- **Anty-cele:** apka „pewnie” podaje złe współczynniki (lepiej jasne „nie da się / to dwie reakcje”); dane bez źródła;
  kod skopiowany z cudzego projektu bez licencji; zwykłe równanie matematyczne (`a + b = c`) wzięte za reakcję.

## Stan dziś
- `masa molowa C6H12O6` — `js/smart-parser.js:1352`, tabela `_ATOMIC` (ok. 60 pierwiastków, bez ładunków, bez hydratów).
- Rysunek reakcji: MathLive 0.111.4 (`vendor/mathlive`) ma mhchem — `\ce{2H2 + O2 -> 2H2O}` i jony
  `\ce{MnO4^- + 8H+ + 5e- <=> Mn^2+ + 4H2O}` sprawdzone w Node, bez błędów. Nowa biblioteka niepotrzebna.
- Kroki: rejestr wtyczek `js/solve-methods.js` (`pasuje` → `rozwiąż(ctx, b)`), model `js/solution-model.js`
  (etapy, `dlaczego`, rozwidlenia), widok `js/steps-view.js`, zdania `js/step-why.js`.
- Pole kalkulatora: tekst `#calcExpr` + rysunek „Kartka” `#calcFormula`.

## Źródła danych i metod
- **Masy atomowe:** CIAAW, tabela skrócona do 5 cyfr („Atomic Weights 2021” + poprawki 2024 dla Gd, Lu, Zr) —
  https://ciaaw.org/abridged-atomic-weights.htm. Jedna tabela 118 pierwiastków zastępuje `_ATOMIC` (masa molowa korzysta z tej samej).
- **Elektroujemność (Pauling)** do stopni utlenienia: PubChem Periodic Table (dane rządu USA, domena publiczna) —
  https://pubchem.ncbi.nlm.nih.gov/rest/pug/periodictable/JSON. Pobrane raz skryptem, zapisane w repo z datą i źródłem.
- **Bilansowanie algebraiczne:** przestrzeń zerowa macierzy składu, dokładnie na ułamkach (BigInt).
  Thorne, Chem. Educator 15 (2010) 304–308, arXiv:1110.4321. Wymiar przestrzeni > 1 = kilka niezależnych reakcji:
  Dubeau (MATCH), arXiv:2410.06023 (baza Hilberta — dodatnie rozwiązania), https://scipython.com/chem/articles/balancing-a-chemical-reaction/.
- **Stopnie utlenienia:** IUPAC Gold Book „oxidation state” (O04365) — reguły + suma = ładunek; przy dwóch niewiadomych
  rozstrzyga elektroujemność.
- **Metoda jonowo-elektronowa:** OpenStax Chemistry 2e, rozdz. 17.1 (CC BY 4.0) — połówki, O przez H2O, H przez H⁺, ładunek
  przez e⁻; zasadowe = najpierw jak kwaśne, potem OH⁻ po obu stronach.
- **Nie używamy kodu** Nayuki „Chemical equation balancer” — licencja „All rights reserved”. Algorytm piszemy sami (to zwykła algebra liniowa).

## Podejścia (rozważone)
1. **Własny silnik w JS na istniejącym rejestrze kroków (wybrane).** Parser wzorów → macierz → dokładne współczynniki;
   kroki generowane ze znanego wyniku, więc nigdy nie przeczą odpowiedzi. Offline, bez budowania, pasuje do apki.
2. Gotowa biblioteka JS do bilansowania — odpada: znalezione są małe, bez kroków, z niejasną licencją albo zamknięte.
3. SymPy/Pyodide w przeglądarce — odpada: ciężkie (MB), wolne na telefonie; SymPy zostaje tylko w testach jako niezależny sędzia.

## Etapy
### K1 — zapis i bilansowanie (fundament)
- **Wpis:** `C3H8 + O2 -> CO2 + H2O`, tylko strzałki `->`, `→`, `<=>`, `⇌`, `⇄` (decyzja Mateusza 2026-12-13: `=` zostaje dla matematyki; `→`/`⇌` pod jednym klawiszem „→” na Wzorach); jony `Fe^3+`, `MnO4^-`, `SO4^2-`, `e-`;
  hydraty `CuSO4*5H2O` / `CuSO4·5H2O`; stany `(s) (l) (g) (aq)`; nawiasy `Ca(OH)2`, `[Fe(CN)6]^4-`;
  podane współczynniki = sprawdzenie, czy reakcja jest zbilansowana.
- **Rozpoznanie reakcji:** tylko ze strzałką, i choć jeden wzór ma indeks, nawias, ładunek, stan albo dwuliterowy symbol. Zwykłe `x + y = 2` zostaje matematyką — test na to.
- **Bilansowanie:** macierz składu (+ wiersz ładunku), przestrzeń zerowa na ułamkach, najmniejsze dodatnie liczby całkowite.
  Przypadki: brak rozwiązania → „nie da się zbilansować” + który pierwiastek się nie zgadza; ujemny współczynnik →
  „ta substancja powinna stać po drugiej stronie”; kilka niezależnych reakcji → mówimy to wprost i pokazujemy je osobno, nie zgadujemy.
- **Sposoby (kolejność: najkrótszy, szkolny, studencki):**
  1. „Po kolei” (metoda kolejnych pierwiastków, dawniej „na oko”): najpierw najbardziej złożony związek, potem metale,
     niemetale, H, na końcu O; ułamek → mnożymy całość. Każdy krok z dymkiem „dlaczego ten pierwiastek teraz”.
  2. „Algebraicznie”: niewiadome a, b, c…, równanie dla każdego pierwiastka (i ładunku), układ równań — rozwiązanie
     przez istniejący rozdzielnik układów (v1.08.94), a = 1 albo najmniejszy mianownik.
  - Ostatni krok zawsze: tabelka „pierwiastek | lewa | prawa” (i ładunek) — sprawdzenie, nie ozdobnik.
- **Rysunek:** reakcja w „Kartce” i w krokach przez `\ce{…}` (MathLive). Wynik w polu wyniku = zbilansowana reakcja.
- **Masa molowa:** ta sama tabela i ten sam parser (hydraty, jony) — dziś osobny `_molarMass`, po K1 jeden.
- **Ściąga:** sekcja „Chemia” — każdy przykład naprawdę daje obiecany wynik (test).

### K2 — redoks na poziomie studiów
- Stopnie utlenienia każdego pierwiastka w każdym wzorze (reguły IUPAC; nadtlenki, wodorki metali, OF2; przy dwóch
  niewiadomych — elektroujemność; węgiel w związkach organicznych — średni stopień, także ułamkowy, nazwany wprost).
- Sposób „Bilans elektronowy”: co się utlenia, co redukuje, ile e⁻, NWW, przeniesienie do równania, reszta „po kolei”.
- Sposób „Jonowo-elektronowo” (połówki): środowisko z wpisu (`H+`/`OH-`) albo słowami („w środowisku kwaśnym/zasadowym”,
  „acidic/basic”); użytkownik może pominąć H2O, H⁺, OH⁻ — apka je dopisze i powie dlaczego.
- Dysproporcjonowanie i synproporcjonowanie (`Cl2 + OH- -> Cl- + ClO3- + H2O`).
- Reakcja z kilkoma niezależnymi rozwiązaniami (np. KMnO4 + H2O2): jasny komunikat, bez zgadywania.

### K3 — obliczenia z reakcji
- Po zbilansowaniu: tabelka substancji pod reakcją — stuknij substancję, wpisz ilość (g, mg, kg, mol, mmol, dm³ gazu,
  roztwór: stężenie × objętość), reszta liczy się z proporcji molowych. Dwie podane ilości → odczynnik limitujący i nadmiar.
  Opcje: wydajność %, czystość %.
- Wpis tekstem: `C3H8 + O2 -> CO2 + H2O; 10 g C3H8; ile g CO2` (+ wersja angielska).
- Kroki: masa → mole (masa molowa z rozbiciem), proporcja ze współczynników, mole → szukana wielkość; dymki.
- Gazy: warunki normalne 0 °C i 1013,25 hPa → 22,41 dm³/mol (konwencja polskich uczelni), nazwane w kroku;
  inne warunki — pV = nRT z istniejącymi jednostkami.

### Później (każde osobno, po K3)
Klawisz/karta „Chemia” na klawiaturze (strzałki, ładunki, stany — UI ze skillami Emila); pH i równowagi (Ka, Kb, Ksp —
dane do sprawdzenia licencyjnie); elektrochemia (E°, Nernst); termochemia (prawo Hessa, ΔHf° — NIST SRD ma ograniczenia
licencji, szukać danych CODATA); przewidywanie produktów; reakcje w Notatniku; skaner reakcji pisanych ręcznie
(z zadań, które Mateusz doda).

## Sprawdzanie (bramki)
- **Strażnik reakcji (zamiast SymPy):** każdy krok typu reakcja ma zgadzać się w atomach i ładunku — test pilnuje wszystkich
  kroków chemicznych, tak jak bramka dymków pilnuje dymków. `npm run check:steps` pomija kroki chemiczne.
- **Zbiór reakcji (~80):** proste, spalanie, hydraty, kompleksy, redoks kwaśne/zasadowe, dysproporcjonowanie,
  „nie da się”, „dwie reakcje”, pułapki `a + b = c`. Odpowiedzi z OpenStax (CC BY) i klasycznych zadań; niezależnie
  sprawdzone skryptem SymPy (`nullspace`) — zgodność 100%.
- Smoke-testy w `app.js` (`{expr, value}`), test parsera w `test/`, e2e: wpis reakcji → rysunek + wynik + kroki.

## Decyzje agenta (do sprawdzenia przez Mateusza)
- Kolejność K1 → K2 → K3; każdy etap = osobne wydanie(a).
- 22,41 dm³/mol jako warunki normalne.
- Klawiatura chemiczna po K1 (na start wystarczy zwykła klawiatura telefonu: `->`, `^2+`).
- Średni stopień utlenienia węgla w organice zamiast strukturalnego (brak wzorów strukturalnych na wejściu).

## Dla wykonawcy
Nazwy plików i podział modułów (`js/chem-*.js` z `// @ts-check`), forma `Wyr` dla kroków chemicznych (np. `{ce: string}`),
dokładny wygląd tabelki K3 — do ustalenia w planie (writing-plans), z makietą do akceptacji przed kodem UI.
