# Kroki E2 — granice natywnie (sposoby-wtyczki) Implementation Plan

> **STATUS: WDROŻONE (v1.07.80–v1.08.35)**

> **For agentic workers:** REQUIRED SUB-SKILL: superpowers:executing-plans (zadania są ze sobą mocno związane — jeden wykonawca).

**Goal:** Pierwsze sposoby natywne: kroki granic budowane z drzew wyrażeń przez budowniczego, z rejestrem wtyczek, kolorami ze
ścieżek `zmiana.gdzie`, „Pokaż przejście” i „na liczbach” z prawdziwych par przed/po, Dopytaj z tekstów reguł i czerwonymi bramkami.

**Spec:** `docs/superpowers/specs/2026-12-05-przebudowa-krokow-design.md` (5, 6.1–6.5, 6.8, 7: E2, 9). Poprzednie: plany E0, E1.

## Podział (E2 jest za duże na jedną rozmowę)
- **E2a (v1.07.80):** infrastruktura sposobów natywnych + rodzina **1^∞** (5 sposobów) + teksty reguł 1^∞ do Dopytaj.
- **E2b (następna rozmowa):** 0/0, ∞/∞, ∞ − ∞, 0·∞ z katalogu (G1, G8, G9, G10 jako warianty) na tej samej infrastrukturze,
  teksty ich reguł, decyzja o silniku przepisań (C) — wstępna rekomendacja zapisana już w E2a (na końcu tego pliku).

## Global Constraints
- Wyniki kalkulatora bez zmian (`test/baseline.js`, `test/results-unchanged.js`); silniki liczące bez zmian.
- Sposób natywny zastępuje w widoku stary sposób **o tej samej nazwie**; stare sposoby bez odpowiednika zostają (adapter).
  Zadania, których wtyczka nie umie (pierwiastki, π, wynik nieskończony), idą dalej przez adapter — adapter kurczy się zasięgiem.
- Jeden renderer: widok rysuje `Wyr {drzewo}` tym samym torem co `{zapis}` (kawałki LaTeX → MathLive), kolory z tych samych klas.
- Nowe pliki od `// @ts-check`, IIFE + `window.MATM0_*` + `module.exports`, wpisane do `index.html` (przed `app.js`) i `sw.js`.
- Bez emoji; teksty po polsku, krótkie; `$…$` w tekstach reguł.

## Decyzje E2a (doprecyzowanie spec)
1. **Węzeł `lim`** tylko w modelu: `{k: 'lim', v, t: 'inf'|'-inf'|liczba, a}`. Rysuje go `treeToLatex`; `evalNum` go nie zna
   („na liczbach” zdejmuje wspólną głowę `lim` z przed i po).
2. **Kolory ze ścieżek:** `zmiana.gdzie` (ścieżki w `po`) → fiolet (`\htmlData{pair=a}`); nowe pole `regułaGdzie?: Ścieżka`
   (jedna ścieżka w `po`) → niebieski fragment reguły (`\htmlData{formula=id}`). Walidator sprawdza oba.
3. **Linia kroku natywnego** = sam `po` (cały bieżący stan, jak w Photomath); `relacja '→'` rysuje „→” przed wzorem.
   Ostatni krok „Wynik”: `przed` = zadanie, `po` = wynik, `stwierdzenie` (podsumowanie).
4. **Klasa zadań 1^∞ natywnie:** `lim v→±∞ f^g`, f = P/Q albo 1 ± a/R (wymierna, współczynniki wymierne), g wielomian,
   f → 1, g → ±∞, granica wykładnika L = lim g(f − 1) **skończona**. Poza klasą `pasuje` = false (adapter).
5. **Pięć sposobów** (rodzaj studia; polecany = Dorabianie jedynki; kolejność `orderSposoby`):
   Dorabianie jedynki, Wzór skrócony, Dwie granice z e (tylko f liniowa/liniowa, g = p·v), Logarytm i de l'Hospital,
   Logarytm i ln(1+t)/t. Logarytm zapisujemy jako $f^g = e^{g\ln f}$ (równość, którą sprawdza SymPy) zamiast $\ln y_n$.
6. **Granica wykładnika** (wymierna w ∞) liczona wspólnym pomocnikiem: „Dzielimy licznik i mianownik przez $n^k$” → wynik
   (każdy krok to „=”, więc SymPy sprawdza całość).
7. **Nowa reguła** `potega-przez-e` ($a^b = e^{b\ln a}$) w `step-formulas.js` (z pełnym wpisem jak inne).
8. **Teksty reguł do Dopytaj** (`prościej`, `kiedyWolno`, `skąd`, `pytania` z wiązaniami) dla reguł używanych przez 1^∞:
   e, e-skrocony, nieoznaczone, granica-najwyzsza-potega, granica-ilorazu, ln1u, lhospital, dzielenie-sumy, potega-przez-e.
9. **SymPy:** `dump.js` dla sposobów natywnych wypisuje parę `przed = po` każdego kroku „=” (także podkroków i wariantów)
   z `treeToLatex`; stare sposoby dalej jak dotąd.

## Pliki
- Create `js/solve-tree.js` — konstruktory drzew, `treeText`, wielomiany/wymierne (`polyOf`, `ratOf`, `polyTree`), `treeEq`.
- Create `js/solve-methods.js` — rejestr `register`, `solveNative(task)`, `mergeNative(sol, task)` (podmiana po nazwie).
- Create `js/methods-limits.js` — wtyczki 1^∞ i pomocnik granicy wymiernej.
- Modify `js/expr-to-latex.js` — `treeToLatex(tree, {gdzie, regułaGdzie, fid})`, węzeł `lim`.
- Modify `js/solution-model.js` — `regułaGdzie` w walidatorze.
- Modify `js/solution-enrich.js` — `numbersFor`/`texOf` dla drzew.
- Modify `js/steps-view.js` — rysowanie `Wyr {drzewo}`.
- Modify `app.js` (`openStepsView`: `mergeNative`), `index.html`, `sw.js`, `js/step-formulas.js`, `scripts/steps-check/dump.js`.
- Create `test/solve-methods.js` (bramki czerwone), wpiąć w `scripts/run-tests.mjs`; e2e: krok natywny w `test/e2e/steps-view.spec.js`.

## Bramki (czerwone dla sposobów natywnych)
- walidator z regułami i pojęciami = `[]`; każdy krok-przekształcenie ma regułę; każdy „=” ma `przed`;
- wyniki wszystkich sposobów równe sobie i wartości `S.run` (liczbowo);
- „na liczbach” zgodne w każdym kroku „=”, w którym obie strony się liczą (i co najmniej jeden taki krok na sposób);
- szablony Dopytaj reguł natywnych wypełniają się bez `{…}`; każda reguła natywna ma `prościej`;
- zasięg: liczba zadań 1^∞ z `queries.js` rozwiązanych natywnie ≥ zapisany próg (może tylko rosnąć).

## Tasks
- [x] 1. `solve-tree.js` + testy jednostkowe (wielomiany, wymierne, tekst, równość).
- [x] 2. `treeToLatex` + `lim` + walidator `regułaGdzie`.
- [x] 3. `solve-methods.js` + `methods-limits.js` (5 sposobów) + `test/solve-methods.js` (bramki) → zielone.
- [x] 4. Widok, wzbogacanie, `app.js`, `index.html`, `sw.js`; e2e kroku natywnego.
- [x] 4b. Zgłoszenie Mateusza (zrzut 2026-12-05, `((n²+5n+1)/(n²+2n+1))^(4n−3)`): niebieski fragment reguły rozpada się
      na dwa kawałki (podstawa z tłem w złym miejscu + osobno klikalny wykładnik). Przyczyna, nie łatka: MathLive rozdaje
      `data-formula` kilku elementom — jeden fragment reguły ma być jedną całością (wspólne tło po obrysie wszystkich części,
      jeden cel kliknięcia, wspólne podświetlenie). Dotyczy starych i natywnych kroków; test e2e na tym zadaniu.
- [x] 5. Reguła `potega-przez-e` i teksty Dopytaj (pkt 8); `dump.js` czyta model.
- [ ] 6. Pełne testy (`npm run test:predeploy`, `npm run check:steps`, `npm run check`, `npm run lint`), v1.07.80, commit, push, HANDOFF E2b.

## Zrobione poza planem (E2a, uwagi Mateusza w trakcie)
- Kolor reguły pod potęgą: przyczyna w `expr-to-latex` (litera zastępcza gubiła nawias → `A^B^C`, wykładnik poza kolorem)
  i w CSS (tło na elemencie MathLive krojonym na części). Teraz nawias wraca, a tło to jedna warstwa `.steps-hl` z obrysu
  wszystkich części (`markBoxes`), trafiana też geometrycznie. Czarna reszta wzoru nie ma ukrytej akcji „Pokaż, jak”.
- Szablony Dopytaj: wiązanie to `«f»` (klamry `{…}` należą do LaTeX-a); pytanie = napis na przycisku, bez `$…$`.
- Mgła przy przewijaniu w bok wszędzie: `js/scroll-fade.js`.

## Decyzja o silniku przepisań (C) — rekomendacja po E2a
**Nie budować teraz ogólnego silnika przepisań (wzorzec → przekształcenie).** Zamiast tego rozwijać w B bibliotekę
małych kroków-cegiełek na drzewach (każda: reguła + przekształcenie + ścieżka `gdzie`), tak jak w `methods-limits.js`:
`typeStep`, `logStep`, `finish` (granica wymierna w ∞), `frac`/`onePlus`.

Dlaczego: pięć sposobów 1^∞ powtarza się w cegiełkach (ta sama granica wykładnika w 4 z 5, ten sam logarytm w 2 z 5),
a nie we wzorcach do dopasowania. Prawdziwa praca to rachunek na wielomianach (jak w CAS), którego silnik przepisań
by nie zastąpił. Model (drzewa, ścieżki, reguły jako dane) jest już gotowy pod C, więc decyzję nic nie blokuje.

Kiedy wrócić do C: gdy ta sama cegiełka zacznie być potrzebna w ≥ 3 działach (np. „dzielimy przez najwyższą potęgę”
w granicach, całkach wymiernych i asymptotach) albo gdy w E3 (równania) kroki okażą się głównie przepisywaniem
obu stron według wzorców (przenoszenie, dzielenie stronami). Ostateczna decyzja po E2b i pierwszych sposobach E3.

---

# E2b — granice wymierne natywnie (plan, 2026-12-06)

**Podział po przeglądzie zadań z `queries.js`** (całe „E2b” z HANDOFF-u to ~120 zadań w czterech rodzinach — za dużo na
jedną rozmowę przy naszej jakości):
- **E2b (v1.07.81):** granice **funkcji wymiernych** (wielomiany i ich ilorazy, iloczyny nawiasów, sumy ułamków):
  ∞/∞ w ±∞, 0/0 w punkcie (tylko de l'Hospital), ∞ − ∞ ułamków (w ±∞ i w punkcie). Wynik skończony; reszta → adapter.
- **E2c (następna rozmowa):** (1) cegiełka **rozkładu szkolnego na drzewach** (port `schoolFactor`: wspólny czynnik, wzory,
  Viète/delta, grupowanie, t = x², Horner) → natywny „Rozkład na czynniki” 0/0 z wariantami „Zwykły rozkład” / „Schemat
  Hornera” (G9, G10); ta sama cegiełka posłuży E3 (równania) i E5 (rozłóż). (2) **sprzężenie** z pierwiastkami: ∞ − ∞, 0·∞,
  0/0 (G1, G8) — wymaga węzła pierwiastka w rachunku dokładnym. 0·∞ wymierne nie występuje w zadaniach — idzie z (2).

## Decyzje E2b
1. **Klasa:** `lim v→cel f`, f wymierna w v (`ratOf`), cel ±∞ albo liczba wymierna (bez granic jednostronnych). Rodzaj z
   korzenia drzewa: iloraz → ∞/∞ (w ±∞) albo 0/0 (w punkcie); suma/różnica → ∞ − ∞ (co najmniej dwa składniki z
   nieskończonością przeciwnych znaków albo bieguny w punkcie). Wynik musi być skończony.
2. **Sposoby:**
   - **Najwyższa potęga** (polecany dla ∞/∞): rozwidlenie „Wyłączamy przed nawias” / „Dzielimy przez najwyższą potęgę”
     (gdy strony są zwykłymi wielomianami); iloczyny nawiasów — tylko wyłączanie z każdego nawiasu (potęga iloczynu).
   - **de l'Hospital** (∞/∞ do stopnia 3 i 0/0): reguła powtarzana, póki symbol zostaje; ciąg → funkcja zmiennej x osobnym
     krokiem „=”. Kroki zmieniają granicę, nie wyrażenie, więc w 0/0 i przy x nie ma „na liczbach” — wtyczka ma pole
     `bezLiczb` z powodem, bramka je czyta (inne wtyczki dalej muszą mieć ≥ 1 krok z liczbami).
   - **Wspólny mianownik** (polecany dla ∞ − ∞): ułamki do wspólnego mianownika (podkroki: rozszerzanie, wymnożenie), potem
     w ±∞ dzielenie przez najwyższą potęgę, w punkcie wyłączenie $(x-a)$ (podkrok: dzielenie przez $(x-a)$, reszta 0),
     skracanie i podstawienie.
3. **Podmiana:** natywny zastępuje stary o tej samej nazwie; nowe pole wtyczki `zastępuje: ['Granica']` usuwa ogólny
   stary sposób „Granica” (ten sam pomysł pod starą nazwą), żeby nie było dubli.
4. **Cegiełki wspólne z 1^∞:** `finish` przechodzi na wspólny `divideByTop` (dzielenie przez $n^k$ + „wyrazy dążą do 0”),
   używany też przez Najwyższą potęgę i Wspólny mianownik. Węzeł `lim` dostaje cel-liczbę (`t` wymierne, `src` jak wpisano).
5. **Dopytaj:** teksty (`prościej`, `kiedyWolno`, `pytania`) dla nowych reguł: granica-ciaglosc, skracanie-czynnika-w-granicy,
   wylaczanie-przed-nawias, potega-iloczynu, granice-podstawowe, schemat-hornera, skladanie-rozkladu, podstawienie-w-granicy,
   opuszczanie-nawiasow.

## Tasks E2b
- [x] 1. Węzeł `lim` z celem-liczbą (`solve-tree`, `expr-to-latex`), `zastępuje` w `mergeNative`, `bezLiczb` w bramce.
- [x] 2. Cegiełki: `divideByTop`, `pullOut` (wyłączanie z nawiasów), `combine` (wspólny mianownik), `cancelAt` (x − a).
- [x] 3. Wtyczki: Najwyższa potęga, de l'Hospital, Wspólny mianownik; bramki zielone, `MIN_NATYWNE` w górę.
- [x] 4. Teksty Dopytaj nowych reguł; `MAX_BEZ_LICZB` w dół do faktycznej liczby.
- [x] 5. Pełne testy, v1.07.81, commit, push, HANDOFF E2c.

## Zrobione poza planem (E2b)
- Kilka miejsc zmiany w jednym kroku: na zmianę fiolet i drugi kolor (`pair=a`/`pair=b` w `treeToLatex`), jak dawne ⦃⦄ ⦅⦆.
- „Wspólny mianownik” w trzech podkrokach jak na kartce: rozszerzamy → wymnażamy nawiasy (dwa kolory) → redukujemy (reguła
  wyrazy-podobne). Rozkład na czynniki w punkcie: podkrok „Dzielimy przez $(x-a)$” tylko, gdy coś się zmienia.
- Widok: „przed” w podkroku dopasowywany do szerokości po rozwinięciu „Pokaż, jak” (wystawał przy „Pokaż przejście”),
  rozmiar pisma zaokrąglany w dół (toFixed zaokrąglał w górę i wzór wystawał o 1 px).
- Zasięg: 73 zadania natywnie (było 24); braki „na liczbach” w granicach 597 (było 701).

## Decyzja o silniku przepisań (C) — OSTATECZNA (po E2b, 2026-12-06)
**Nie budujemy ogólnego silnika przepisań.** E2b potwierdziło rekomendację: trzy nowe sposoby zbudowały się z cegiełek
na wielomianach (`divideByTop` wspólne dla 1^∞, ∞/∞ i ∞ − ∞; `pullSide`, `pMult`/`pDivLin`, `fracT`), a nie z dopasowywania
wzorców. Każda cegiełka = reguła + przekształcenie + ścieżki `gdzie`; rachunek dokładny robi `solve-tree.js` (jak w CAS).
Następny krok w tę stronę: w E2c port rozkładu szkolnego (`schoolFactor`) na drzewa jako cegiełka wspólna dla granic 0/0,
równań (E3) i „rozłóż” (E5). Wracamy do C tylko, gdy w E3 kroki okażą się głównie przepisywaniem obu stron według wzorców
i cegiełki zaczną się mnożyć w kopie — wtedy najpierw mały rejestr przepisań stron równania, nie ogólny silnik.

---

# E2c — rozkład szkolny na drzewach + „Rozkład na czynniki” 0/0 natywnie (2026-12-06, v1.07.84)

**Podział:** E2c = rozkład (cegiełka + sposób 0/0, G9, G10). Sprzężenie z pierwiastkami (∞ − ∞, 0·∞, 0/0; G1, G8, G13)
przechodzi do **E2d** — wymaga pierwiastka w rachunku dokładnym na drzewach.

## Decyzje E2c
1. **Cegiełka `js/solve-factor.js`** (`factorSide`, `hornerSide`, `facTree`): próby rozkładu bierze z istniejącego
   `_core.sfStage` (wspólny czynnik, wzory, Viète/delta, grupowanie, t = x², Horner) — bez kopiowania logiki — i każdą
   zamienia na krok „kawałek = jego rozkład” na drzewach; przy kilku próbach „Składamy całość”, przy ułamkach w nawiasie
   „Wciągamy liczbę do nawiasu”. Liniowy z liczbą (2x − 6) rozkładamy tylko na górze. Posłuży też E3 (równania), E5 (rozłóż).
2. **Sposób „Rozkład na czynniki”** (szkoła, polecany) dla 0/0 w punkcie: rozkład licznika i mianownika (podkroki, dwa
   kolory), skracanie nawiasu z pierwiastkiem a, podstawienie. Rozwidlenie „Zwykły rozkład” / „Schemat Hornera” tylko,
   gdy dają różny zapis (jak dotąd). Gdy licznik i mianownik nie mają tego samego nawiasu — wtyczka rzuca, zostaje adapter.
3. **Tabelka Hornera w kroku natywnym:** pole kroku `horner: [{name?, r, top, mid, bot}]` (ten sam kształt co dawne),
   widok czyta `k.horner` przed `dawne.horner`.
4. Teksty Dopytaj dla 10 reguł rozkładu (różnica kwadratów/sześcianów, suma sześcianów, kwadrat sumy/różnicy, Viète,
   delta, grupowanie, podstawienie t, wciąganie do nawiasu). `MAX_BEZ_LICZB` 597 → 420.

## Tasks E2c
- [x] 1. `sfStage` w `_core`, `js/solve-factor.js` (+ index.html, sw.js).
- [x] 2. Wtyczka `n-rozklad` z `cancelPlan`/`factorSteps`; tabelka Hornera w widoku.
- [x] 3. Teksty Dopytaj; e2e „0/0 — rozkład albo de l'Hospital” na nowe nazwy podkroków.
- [x] 4. Pełne testy, v1.07.84, commit, push, HANDOFF E2d.

---

# E2d — sprzężenie z pierwiastkami kwadratowymi natywnie (2026-12-06, v1.07.86)

**Podział po przeglądzie `queries.js`** (~80 granic z pierwiastkami): E2d = **pierwiastki kwadratowe ze sprzężeniem**
(~30 zadań). Do **E2e** przechodzą: ∛/∜ (G13, wzór $a^3-b^3$ z podpowiedzią mianownika), ∞/∞ z pierwiastkami (najwyższa
potęga), pierwiastki zagnieżdżone ($\sqrt{n+\sqrt n}$), ilorazy różnic pierwiastków, $\frac{1}{\sqrt{P}-\sqrt{Q}}$, mnożnik
z pierwiastkiem ($\sqrt{7-2x}(\dots)$), wynik nieskończony.

## Decyzje E2d
1. **Liczby z pierwiastkiem dokładnie:** w `solve-tree.js` rachunek $q\sqrt r$ (r bez kwadratów): `surdOf`, `surdEval`
   (drzewo liczbowe → wartość albo null), `surdTree`. Wynik bierzemy z drzewa ostatniego kroku, nie z przewidywania.
   `treeText` zna `sqrt` i `abs`.
2. **∞ − ∞ w ±∞** (sposób „Sprzężenie”, szkoła, polecany, `zastępuje: ['Granica']`): para $A\pm B$ (A, B to $c\sqrt{P}$
   albo wielomian), opcjonalny mnożnik-wielomian ($n(\sqrt{\dots}-\sqrt{\dots})$, 0·∞). Kroki: mnożymy przez sprzężenie →
   wzór $a^2-b^2$ → pierwiastki znikają (podkroki) → wyłączamy $v^{2k}$ spod pierwiastków (podkroki) → [$x\to-\infty$:
   $|x|=-x$] → wyłączamy $v^k$ przed nawias → skracamy → wyrazy z $v$ na dole dążą do 0 → liczymy (usuwanie niewymierności).
   Stały licznik nad rosnącym mianownikiem → od razu 0.
3. **$x\to-\infty$ przez wartość bezwzględną** (jak w szkole): $\sqrt{x^2(\dots)}=|x|\sqrt{\dots}$ to tożsamość (sprawdza się
   na liczbach i w SymPy), a $|x|=-x$ to osobny krok pod granicą. Odrzucone: podstawienie $x=-t$ (litera t poza SymPy).
4. **G1 (pary):** trzy i więcej składników, jeden z mnożnikiem m (np. $-2n$, $-2\sqrt{n^2+1}$), m pozostałych z przeciwnym
   znakiem → rozbijamy na m par, granica sumy = suma granic (gdy każda para ma granicę skończoną; inaczej adapter),
   każda para liczona w „Pokaż, jak”. Sprzężenia całości przy trzech składnikach nie robimy (było 15 kroków).
5. **0/0 w punkcie:** licznik i/lub mianownik to $c\sqrt{P}\pm$ wielomian (jeden pierwiastek na stronę), druga strona
   wielomian albo też taki dwumian (podwójne sprzężenie). Kroki: mnożymy przez sprzężenie (jedno albo oba) → wzór
   $a^2-b^2$ → pierwiastki znikają → wyłączamy $(x-a)$ (wspólny `splitLin` z „Wspólnego mianownika”) → skracamy →
   wstawiamy $x=a$ → liczymy.
6. **Nowa reguła** `usuwanie-niewymiernosci`; teksty Dopytaj dla `sprzezenie`, `pierwiastek-z-kwadratu`,
   `pierwiastek-iloczynu`, `granica-sumy`, `usuwanie-niewymiernosci`.

## Tasks E2d
- [x] 1. `solve-tree`: `sqrt`/`abs` w `treeText`, konstruktory, rachunek $q\sqrt r$ + testy jednostkowe.
- [x] 2. Wtyczka „Sprzężenie” ∞ − ∞ (para, mnożnik, ±∞) i G1 (pary).
- [x] 3. 0/0 w punkcie (jedno i podwójne sprzężenie); `splitLin` wspólny.
- [x] 4. Reguła i teksty Dopytaj; bramki (`MIN_NATYWNE` w górę, `MAX_BEZ_LICZB` w dół).
- [x] 5. Pełne testy, v1.07.86, commit, push, HANDOFF E2e.

## Zrobione poza planem (E2d)
- G1 z wielomianem ($\sqrt{n^2+7n}+\sqrt{n^2+3n}-2n$) zostaje adapterowi: stary sposób ma tam wariant „Sprzężenie całości”
  (podwójne sprzężenie), którego natywnie jeszcze nie ma — do E2e. Pary z pierwiastkiem ($-2\sqrt{n^2+1}$) są natywne.
- Wariant G8 (podstawienie $t=\sqrt{x+c}$) nie zrobiony — do E2e.
- SymPy (`check.py`): $x(\dots)$ to iloczyn zmiennej i nawiasu, a nie funkcja $x$ (lark czytał to jako funkcję).
- Zasięg: 100 zadań natywnie (było 73); braki „na liczbach” w granicach 354 (było 420).

---

# E2e — ∞/∞ z pierwiastkami natywnie (2026-12-06, v1.07.89)

**Podział:** E2e = „Najwyższa potęga” dla ilorazów z pierwiastkami (~14 zadań). Do **E2f**: ∛/∜ (G13, $a^3-b^3$, ∞ − ∞ i
0/0), zagnieżdżone $\sqrt{n+\sqrt n}$, ilorazy różnic pierwiastków, $\frac{1}{\sqrt P-\sqrt Q}$, „Sprzężenie całości”
(G1 z wielomianem), wariant G8 $t=\sqrt{x+c}$, stała przez ∞ ($\frac{-2}{n+\sqrt{n+1}}$ — brak kroku „na liczbach”).

## Decyzje E2e
1. **Klasa:** iloraz sum, składnik to $c\cdot v^k\cdot\sqrt[r]{P}$ ($r=2,3,4$; pierwiastek opcjonalny, P wielomian).
   Rząd składnika $k+\frac{\deg P}{r}$; dzielimy przez najwyższy rząd mianownika $K$ (całkowity albo połówkowy: $n$,
   $\sqrt n$, $n\sqrt n$). Licznik nie może rosnąć szybciej (wynik ∞ → adapter). W $x\to-\infty$ tylko $K$ całkowite.
2. **Kroki:** symbol $\frac{\infty}{\infty}$ → „Dzielimy licznik i mianownik przez $v^K$” (podkroki: każdy pierwiastek
   podzielony, $\frac{\sqrt{P}}{\sqrt{n}}=\sqrt{\frac{P}{n}}$; przy $-\infty$: $\sqrt{P}=|x|\sqrt{\dots}$) → wyrazy z $v$ na
   dole dążą do 0 → liczymy (wspólne `simplifySteps`). Sposób „Najwyższa potęga” (ta sama nazwa co dla wymiernych).

## Tasks E2e
- [x] 1. Wtyczka `n-najwyzsza-potega-pierw` („Najwyższa potęga”, `zastępuje: ['Granica']`): `rterm`, `powQ`, `rootT`,
      `rootVal`, `analyzeRootRat`, `rootRatSteps`; jednomian pod pierwiastkiem upraszczany od razu ($\frac{6\sqrt n}{n\sqrt n}=\frac6n$).
- [x] 2. `simplifySteps`: licznik też liczony; $\frac{1}{2+3}=\frac15$ to krok „Liczymy”, nie „Skracamy”.
- [x] 3. Bramki: `MIN_NATYWNE` 100 → 113, `MAX_BEZ_LICZB` 354 → 328. Pełne testy, v1.07.90, commit, push, HANDOFF E2f.

---

# E2f — ∛ i ∜ natywnie (2026-12-07, v1.08.00)

## Decyzje E2f (Mateusz, 2026-12-07)
1. ∞ − ∞ i 0/0 z ∛/∜ w jednym wydaniu (20 zadań).
2. Zapis jak w podręczniku: $\sqrt[3]{(n^3+8n^2)^2}$, iloczyn środkowy $\sqrt[3]{(\dots)(\dots)}$ — bez potęg ułamkowych.
3. ∜: domyślnie dwa sprzężenia po kolei ((a + b), potem (√P + √Q)); drugi sposób „Wzór a⁴ − b⁴” (a³ + a²b + ab² + b³).

## Zrobione
- [x] Wtyczki `n-sprzezenie-34` („Sprzężenie”) i `n-wzor-czwartych` w `js/methods-limits.js` (część „E2f”): jeden silnik
      rund (`roundsSteps`) dla ∞ − ∞ i 0/0, także zadanie mieszane ∛ / √. Składnik aⁱbʲ (`monoOf`) z ∜(P²) → √P.
- [x] `evalNum`: ∛ z liczby ujemnej daje liczbę rzeczywistą (wcześniej NaN).
- [x] Dopytaj: `roznica-czwartych`, pytanie o granice w `roznica-szescianow`.
- [x] Bramki: `MIN_NATYWNE` 113 → 133, `MAX_BEZ_LICZB` 328 → 304. Klawisze pierwiastków spójne (jedno √ + stopień).

Zostaje (E2g): G13 przy −∞, a + b przy ∛, zagnieżdżone √(n+√n), ilorazy różnic pierwiastków, 1/(√P − √Q),
mnożnik √(7−2x)(…), „Sprzężenie całości”, G8 t = √(x+c), stała przez ∞, ∞/∞ z ∛ dającym +∞, 1^∞ z pierwiastkami.

---

# E2g — reszta granic z pierwiastkami (2026-12-08, v1.08.35)

## Zrobione (część „E2g” w `js/methods-limits.js`)
- [x] `n-stala-przez-nieskonczonosc` („Liczba przez nieskończoność”): stała przez sumę, która ucieka do ±∞ (`growSign`).
- [x] `n-sprzezenie-calosci` („Sprzężenie całości”): $\sqrt A+\sqrt C-T$ ($T$ wielomian albo $k\sqrt B$), gdy pary osobno
      uciekają do ∞ albo $T$ to wielomian: $(\sqrt A+\sqrt C)^2-T^2=2(\sqrt{AC}-M)$, drugie sprzężenie, dzielenie czynnik po czynniku (`pair34Inf`).
- [x] `n-sprzezenie-iloraz` + `n-najwyzsza-potega-minus`: iloczyny i ilorazy z różnicą pierwiastków w ±∞ — rachunek w $w$
      ($v=w^2$ przy $+\infty$, więc $\sqrt n$, $n\sqrt n$ to potęgi $w$; $v=-w^2$ przy $-\infty$, dzielimy przez $\sqrt{-x}$).
      Zagnieżdżone $\sqrt{n+\sqrt n}$, $\frac1{\sqrt P-\sqrt Q}$, ilorazy różnic, mnożnik $\sqrt{7-2x}(\dots)$, $\frac{\sqrt{1-x}}{\sqrt{4-x}}$.
- [x] 1^∞ z pierwiastkami i „Wspólny mianownik” z $\sqrt n$: pierwiastek $U$ (albo $\sqrt n$, wtedy $n=u^2$) → litera $u$,
      liczą zwykłe sposoby E2a/E2b, każdy krok wraca do zapisu z $n$ (`atomOf`, `deatom`). Bez de l'Hospitala (pochodne po $u$).
- [x] G8 `n-podstawienie-pierw` („Podstawienie”, studia): 0/0 z jednym $\sqrt{ax+b}$ → $t$, dalej „Rozkład na czynniki” w $t$.
- [x] Silnik ∛ (E2f): $x\to-\infty$ (G13) i $a+b$ ze wzorem $a^3+b^3$ — gotowe, ale niewidoczne: stary kalkulator tych
      granic nie liczy, a bezpiecznik `mergeNative` wymaga jego wartości. Test `solve-methods`: przy $-\infty$ punkt $x=-10$.
- [x] Bramki: `MIN_NATYWNE` 133 → 157, `MAX_BEZ_LICZB` 304 → 241.

Zostaje: ∞/∞ z ∛ dającym $+\infty$ i każdy wynik nieskończony (bezpiecznik i testy przyjmują tylko skończony — osobny etap
razem z wymiernymi o wyższym stopniu licznika); `5/(3+n!)` (drzewo nie zna silni); G13/$a+b$ czekają na kalkulator.
