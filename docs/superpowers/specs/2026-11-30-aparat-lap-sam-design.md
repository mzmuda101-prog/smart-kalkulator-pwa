# Aparat „łap sam” + odczyt ze słabszych zdjęć — projekt (2026-11-30)

Rozwija spec skanera `2026-11-21-skaner-i-granice-design.md` §5.11 i §5.11c. Inspiracja: nagranie Photomatha
(`research/photomath-nagranie-2026-11-30.md`) — bierzemy pomysły, nie wygląd ani napisy.

## Po co
Mateusz chce skaner „jak Photomath”: celujesz telefonem i wzór łapie się sam, a odczyt jest dobry także
z gorszych zdjęć (lekko nieostre, rozpikselowane, słabe światło). Ma dać **najlepszy efekt dla użytkownika końcowego**.
Dziś: trzeba nacisnąć „Zrób”; zdjęcie robione w złej chwili (drgnięcie, cień) daje słaby odczyt; model jest dobry
na czystym obrazie (zestaw listopad 69/69), ale na zepsutym obrazie nikt go nie mierzył.

## Cele
1. **Łap sam** (aparat na żywo): apka sama czeka na dobrą chwilę i łapie wzór pod krzyżykiem na środku.
2. **Nic nie wpada do pola bez stuknięcia** (decyzja Mateusza: „na pewno nie A”) — po złapaniu karta z odczytem
   i przyciskami **„Wstaw”** / **„Jeszcze raz”**.
3. **Lepszy odczyt ze słabego obrazu** — hybryda trzech warstw (niżej), każda weszła tylko jeśli pomiar pokaże zysk.
4. **0 cicho złych** na pomiarze (także na zepsutych obrazach): lepiej „sprawdź” niż pewny zły wynik
   (Photomath przy uciętym kadrze dał pewne „2” zamiast 1/2).

## Nie-cele
- Inny / dotrenowany model (koszt duży, na czystym obrazie 69/69).
- Obróbka każdego zdjęcia „na zapas” (pomiar v1.06.26: zbyt duże powiększenie szkodzi).
- Kilka wzorów naraz, podpunkty a), b) (§5.11a — osobny etap).
- Zmiana wyglądu kroków / karty wyniku poza kartą „złapane”.

## Anty-cele (porażka, nawet jeśli „działa”)
- Ramka skacze między sąsiednimi wzorami, gdy ręka drży.
- Pewny zły odczyt (bez ostrzeżenia).
- Telefon grzeje się / bateria leci przy 2–3 min podglądu.
- Apka łapie w kółko ten sam wzór po „Jeszcze raz”, zanim użytkownik ruszy telefon.

## Ustalenia z Mateuszem
- Po złapaniu: wariant B (karta, stuknięcie „Wstaw”). Nigdy automatyczne wstawienie.
- Ramka: **dociągana do wzoru, który przecina środek ekranu (krzyżyk), z hamulcem** — trzyma się złapanego wzoru,
  dopóki obraz wyraźnie nie przesunie się na inny.
- Sposób na słabe zdjęcia: hybryda (warstwy 1–3), kolejność: pomiar → łap sam z najlepszą klatką → podwójny odczyt.

## Podejścia (rozważone)
| | Co | Plus | Minus | Decyzja |
|---|---|---|---|---|
| 1 | Obróbka obrazu przed modelem (powiększenie, wyostrzenie) | działa też dla galerii | potrafi szkodzić | tylko tam, gdzie pomiar pokaże zysk, jako **drugi odczyt**, nie zamiast pierwszego |
| 2 | Najlepsza klatka z aparatu (najostrzejsza z kilku stojących, uśrednianie w słabym świetle) | prawie za darmo, poprawia źródło | tylko aparat | **tak**, razem z „łap sam” |
| 3 | Inny / dotrenowany model | — | duży koszt | **nie** |
Mateusz poprosił o to, co da najlepszy efekt — wybrana hybryda 1+2 z pomiarem jako bramką.

## Projekt

### Warstwa 3 (najpierw): pomiar zepsutych obrazów
- Nowy skrypt obok `tap-bench.mjs` (np. `scripts/formula-onnx/degrade-bench.mjs`): te same wycinki co tap-bench
  (zestaw listopad, 69 wzorów; potem granice), każdy psuty w kilku stopniach:
  rozmycie Gaussa (σ ≈ 0,8 / 1,5 / 2,5), JPEG (jakość 60 / 30 / 15), pomniejszenie i z powrotem (½, ⅓, ¼),
  szum, ciemniej + niższy kontrast, połączenie „telefon w słabym świetle” (lekkie rozmycie + szum + JPEG).
- Ocena jak `score.js`: dobre / niepewne-dobre / niepewne-złe / błąd / **cicho złe**, osobno dla każdego stopnia.
- Wynik tabelką w `docs/superpowers/research/` (przed i po każdej zmianie). Każda obróbka z warstwy 2 wchodzi
  tylko, gdy podnosi „dobre” i nie dodaje cicho złych; czysty zestaw zostaje 69/69.

### Warstwa 1: łap sam (aparat)
**Przełącznik:** Ustawienia → Skaner wzorów → „Łap sam”, domyślnie **włączony** (`STATE.settings.scannerAuto`,
wzór: `scannerHints`; nowe ustawienie — bez migracji). Wyłączony = dzisiejszy aparat. **Spust „Zrób” zostaje zawsze.**

**Pętla (istniejący `setInterval` 500 ms w `startCamera`, miniatura 64×36):**
1. Jasność (już jest: „Za ciemno — włącz światło”).
2. **Ruch:** różnica miniatur między próbami; obraz „stoi”, gdy różnica < próg przez ≥ 2 próby (ok. 1 s).
   Rusza się → podpowiedź „Przytrzymaj nieruchomo” (dopiero po ok. 1,5 s ruchu, żeby nie migała przy celowaniu).
3. Stoi → wycinek wokół krzyżyka z pełnej klatki, `blurScore`. Nieostro → „Nieostro — odsuń trochę telefon”.
4. Ostro → `findFormulaAt` w punkcie krzyżyka → **ramka dociąga się** do wzoru (animacja ok. 200 ms).
   Wzór dotyka krawędzi kadru → „Wzór wychodzi poza kadr” i bez odczytu (obrona przed uciętym kadrem).
5. Odczyt w workerze (ten sam co „Zrób”). Na następnej stojącej, ostrej klatce **drugi odczyt**; złapanie, gdy oba
   dają **ten sam poprawny zapis** (`latexToExpr` bez błędu, porównanie znormalizowanego `expr`). Jeśli oba są
   „niepewne”, ale zgodne — złapanie z kartą „sprawdź” (jak dziś).
6. Tylko jeden odczyt naraz; w trakcie odczytu pętla czeka.

**Hamulec ramki:** po dociągnięciu zapamiętujemy prostokąt wzoru; nowy wzór przejmuje ramkę dopiero, gdy krzyżyk
wyjdzie poza stary prostokąt (z marginesem ok. 10 % jego wymiaru) albo obraz przesunie się o więcej niż ok. ⅓ szerokości ramki.

**Najlepsza klatka:** gdy obraz stoi, trzymamy ostatnie 3–4 klatki (pełna rozdzielczość tylko wycinka wokół krzyżyka,
nie całej klatki — pamięć iPhone'a) i do odczytu idzie **najostrzejsza** (`blurScore`). W słabym świetle (jasność blisko
`DARK_MEAN`) zamiast tego **średnia** z 3–4 stojących klatek (mniej szumu). Oba warianty sprawdzone pomiarem warstwy 3
na nagranych klatkach (jeśli brak danych — na symulacji szumu), wchodzą tylko przy zysku.

**Złapane — karta (wariant B):**
```
┌─────────────────────────────┐
│  [zatrzymana klatka]        │
│     ┌──────────────┐        │
│     │  wzór        │ ← ramka na złapanym wzorze, krótki błysk
│     └──────────────┘        │
├─────────────────────────────┤
│  wzór narysowany (MathLive) │ ← + ostrzeżenie, gdy niepewny (dzisiejsze teksty)
│  [Jeszcze raz]    [Wstaw]   │
└─────────────────────────────┘
```
- Podgląd stoi (jak po „Zrób”), krótki błysk ramki; wibracja `navigator.vibrate` jeśli jest (iOS PWA zwykle nie ma).
- „Wstaw” = to samo, co dziś po udanym odczycie „Zrób”. „Jeszcze raz” = podgląd na żywo, ale **ten sam wzór
  nie łapie się ponownie**, dopóki obraz się nie ruszy (blokada do pierwszego „rusza się”).
- Stuknięcie w ramkę / przeciągnięcie uchwytów działa jak dziś (ręczna poprawa ramki → nowy odczyt).

**Bateria:** po 3 kolejnych złapaniach, które się nie zgodziły / błędach — przerwa ok. 3 s; odczyty tylko gdy obraz stoi
i jest ostry; pętla stoi, gdy karta jest otwarta albo karta przeglądarki ukryta (`visibilitychange`).
Pomiar na iPhonie: 3 min podglądu, % baterii i odczucie ciepła, porównanie z dzisiejszym aparatem.

### Warstwa 2: podwójny odczyt słabego obrazu (aparat, galeria, PDF)
- W workerze, w istniejącej pętli ponownych prób (`pad` 0 / 0,15 / 0,3): gdy wycinek jest **słaby** (mało pikseli
  na wysokość wzoru, niski `blurScore`, ślady JPEG — progi z pomiaru), dodatkowy odczyt wersji poprawionej
  (powiększenie / wyostrzenie — która, rozstrzyga pomiar).
- **Zgodność:** dwa różne wejścia dają ten sam `expr` → pewny. Różne → wynik lepszy wg dzisiejszych reguł
  (bez błędu > niepewny), ale z flagą `uncertain` i tekstem „sprawdź”. Nigdy nie podnosi niepewnego do pewnego bez zgodności.
- Limit czasu: najwyżej +2 odczyty ponad dzisiejsze (ok. +1 s na iPhonie) i tylko dla słabych wycinków;
  czysty obraz idzie dzisiejszą drogą bez zmian.

## Testy
- Node: `degrade-bench` (warstwa 3) + `score.js`; bramka „0 cicho złych” na wszystkich stopniach, czysty zestaw 69/69.
- Jednostkowe (Node, `formula-image.js`): różnica miniatur (ruch), wybór najostrzejszej klatki, hamulec ramki
  (krzyżyk w starym prostokącie → bez zmiany), porównanie zgodności dwóch odczytów.
- E2E (`test/e2e/scanner.spec.js`, sztuczny strumień aparatu z obrazu wzoru): złapanie bez „Zrób”, karta z „Wstaw”,
  „Jeszcze raz” nie łapie tego samego bez ruchu, przełącznik wyłączony = brak łapania, ucięty wzór → podpowiedź, bez złapania.
- iPhone Mateusza: 1–2 rundy (łapanie, hamulec ramki, podpowiedzi, bateria 3 min).

## Ustalenia po przeglądzie
- **Bramka „0 cicho złych” (Mateusz, wariant b):** twarda do poziomu realistycznego (telefon w słabym świetle, lekko
  nieostre, zrzut ekranu: σ ≤ 1,5, JPEG ≥ 30, pomniejszenie ≤ ⅓ i „telefon w słabym świetle”); najcięższe stopnie
  tylko raportowane. Gdy cicho złe wyjdą na poziomie realistycznym — dochodzi filtr podejrzanych odczytów.
- **Klatki do strojenia:** start z symulacji; jeśli Mateusz nagra 2–3 filmy aparatem (dobre światło, słabe, drżąca
  ręka) na zestaw listopad — progi strojone na nich (`test/fixtures-local/nagrania/`).

Decyzje Claude (Mateusz: „robimy, tak jak proponujesz”):
- **Brak zgody dwóch odczytów:** po 3 parach bez zgody — karta z lepszym odczytem jako „niepewny, sprawdź”
  (dalej nic bez stuknięcia), zamiast wiecznej pętli; po „Jeszcze raz” licznik od zera.
- **Wydanie etapami:** pomiar → łap sam → podwójny odczyt; każda warstwa wydawana osobno. Warstwa 2 i „najlepsza /
  uśredniona klatka” odpadają bez żalu, jeśli pomiar nie pokaże zysku; „łap sam” wychodzi niezależnie od nich.
- **Hamulec bez liczenia przesunięcia:** ramka zmienia wzór, gdy krzyżyk wyjdzie poza stary prostokąt (z marginesem)
  albo różnica miniatur przekroczy wysoki próg (duży ruch) — bez dopasowywania bloków.
- **„Wstaw” przy niepewnym odczycie:** jak dziś — wstawia po stuknięciu, ostrzeżenie widoczne na karcie.
- **Brak `scannerAuto` w zapisanych ustawieniach = włączone** (nowe ustawienie, bez migracji).
- **Progi łapania** łatwe do zmiany (stałe na górze `js/scanner.js`), strojone głównie na iPhonie.

## Zostawione budowniczemu
- Dokładne progi (ruch, ostrość, „słaby wycinek”, margines hamulca) — z pomiaru i e2e.
- Która obróbka w warstwie 2 (powiększenie, wyostrzenie, odszumienie) — z pomiaru.
- Teksty podpowiedzi — krótkie, po polsku, bez emoji; dopuszczalna drobna zmiana słów.
- Animacja dociągania i błysku — wg skilli `emil-design-eng` / `animate` (krótko, `prefers-reduced-motion` = bez ruchu).
