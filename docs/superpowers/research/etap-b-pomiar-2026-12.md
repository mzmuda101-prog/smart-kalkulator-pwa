# Etap B skanera: wynik bazowy (2026-12-13)

Plan: `docs/superpowers/plans/2026-12-13-skaner-etap-b-baza.md`. Narzędzia: `bench:scanner-doc` ze zdjęciami jako stronami
(`# zdjecia:` we wzorcu, `--second` = głosowanie z Texo), `scripts/scanner-dataset/import.mjs` (zdjęcia → wzorzec),
`scripts/scanner-dataset/score.mjs` (znaki: CER, tabela pomyłek, podział na ujęcie i rodzaj wzoru).

## Zbiór `zgloszenia-01` (do czasu zdjęć arkusza)
5 klatek z „Zgłoś” 2026-12-12 (v1.08.75–v1.08.96), ta sama kartka na szaro-fioletowej kratce, 4 linijki = 20 odczytów.
Bez duplikatu (dwa zgłoszenia z tą samą klatką) i bez zbliżenia, na którym widać 1 linijkę. Wzorzec: 1 klatka
przypisana samo, 4 ręcznie (punkty stuknięcia sprawdzone na nakładce).

| v1.08.98 | ok | sprawdź-dobre | sprawdź-złe | błąd | cicho złe | bez błędu znaku | CER |
|---|---|---|---|---|---|---|---|
| sam FormulaNet-S | 0 | 1 | 13 | 0 | **6** | 1 | 23,4% |
| z głosowaniem Texo | 0 | 1 | 19 | 0 | **0** | 1 | 23,4% |

- Ramka nie jest winna ani razu (idealna ramka czyta tak samo źle) — winny jest model.
- Głosowanie zamienia cicho złe w „sprawdź”, ale nie poprawia odczytu (CER ten sam: liczony na odczycie naszego modelu).
- Pomyłki (sam model): `4→9` 8×, `6→5` 5×, `·→:` 4× („·” czytane jako ÷), `9→3` 4× (√49 → √43), `4→1` 3×, `·→−` 3×;
  zgubione: wykładnik `²` (`2` i `^` po 5×), `·` 4×. To są cele danych do douczenia (B3): otwarta 4, „·” między liczbami,
  małe wykładniki, 9 pod pierwiastkiem.

## Uwagi do narzędzi
- Podpowiedzi apki na całej stronie (zdjęcie kratki) znalazły 12/20 linijek: zdjęcie z daleka — 0, linijki pisane bez
  pustej linii — sklejone w jedną ramkę, biurko i krawędź zeszytu — śmieci przy brzegu. Dlatego wzorzec nie może pochodzić
  z samych podpowiedzi (test omijałby trudne zdjęcia): import przypisuje tylko przy zgodnej liczbie, resztę ręcznie.
  Wykrywanie wzorów na całej stronie zdjęcia to osobny temat (poza etapem B).
- Model zapisuje dzielenie jako „:div” bez ukośnika — miara znaków traktuje to jak „:” (tak jak tłumacz od v1.08.91).

## Zbiór `arkusz-01` (wynik bazowy v1.09.72, 2026-12-19)
120 wzorów × 3 ujęcia = 360 odczytów. Ujęcie k1 = z góry, k2 = pod kątem, k3 = słabe światło (cień; średnia jasność 120 wobec 140). Zbiór zamrożony:
nie idzie do treningu (zasada 4). Ramki ręczne (`reczne-ramki.json`) dopasowane do tuszu ze 45 zdjęć i obejrzane na nakładkach.
Dwa odstępstwa zostają: zdjęcie 26, wzór 1 — ramka zahacza o napis „STRONA”; zdjęcia 43–44, wzór 8 — ramka dotyka dopisku „pomyłka” (węższa ucinałaby wykładnik).
Pismo inne niż arkusz liczone względem tego, co Mateusz napisał: `s4w3` (−42 zamiast +42) i `s8w6` (nawiasy okrągłe zamiast |…|); pozostałe odstępstwa tylko w notatkach.
Przebiegi: `bench:scanner-doc -- --name=arkusz-01 --ideal-all [--second]`, miara `score.mjs --stage=tap|ideal`.

### Trzy poziomy
| poziom | bez głosowania | z głosowaniem (Texo) |
|---|---|---|
| 1. znajdź: podpowiedzi apki trafiają we wzór | 34/360 (9%) | 34/360 (9%) |
| 2. stuknij: apka sama wybiera ramkę i czyta — odczyt bez żadnego błędu znaku | 5/360 (1%), CER 791% | 5/360 (1%), CER 741% |
| 2. stuknij: odczyt w ogóle się nie udał (brak ramki albo błąd) | 238/360 (66%) | 202/360 (56%) |
| 3. idealna ramka: odczyt bez żadnego błędu znaku | **30/360 (8%)** | **31/360 (9%)** |
| 3. idealna ramka: CER | **32,2%** | **30,6%** |
| 3. idealna ramka: odczyt dokładnie zgodny z wzorem (kalkulator dostałby dobrą linię) | 36/360 (10%) | 37/360 (10%) |
| 3. idealna ramka: cicho złe (zły, a bez „sprawdź”) | 182/360 (51%) | 47/360 (13%) |

- „Kalkulator liczy” nie dotyczy (arkusz nie ma kolumny wyniku do policzenia).
- CER stuknięcia (700–800%) to nie błąd czytania: po stuknięciu na zdjęciu apka bierze ramkę obejmującą kilka linijek naraz i model „czyta” całą stronę
  (dopisane tokeny: `\\` 12 482×). Prawdziwą jakość czytania mierzy poziom 3.

### Czyja wina: ramka czy odczyt
- Stuknięcie jest gorsze od idealnej ramki w 285 z 360 odczytów (bez głosowania). Przy idealnej ramce 330 z 360 odczytów ma jeszcze jakiś błąd znaku.
- **Ramka:** na zdjęciu kartki stuknięcie prawie nigdy nie daje użytecznego odczytu: 5/360 bez błędu, w 238 przypadkach brak odczytu. Najgorzej k2 (pod kątem): 104/120 bez odczytu.
- **Odczyt:** nawet przy idealnej ramce tylko 8% linijek jest bez błędu znaku; CER 32%.
- Wniosek: dla zdjęć zeszytu są dwa osobne problemy i oba duże. Douczanie modelu (B3/B4) poprawia tylko drugi; pierwszy to wykrywanie linijki po stuknięciu (etap ramki, osobny temat).

### Idealna ramka: po ujęciu i rodzaju wzoru (CER, bez głosowania | z głosowaniem)
| grupa | CER solo | CER głos. | bez błędu (solo) |
|---|---|---|---|
| k1 z góry | 33,2% | 31,2% | 12/120 |
| k2 kąt | 32,0% | 30,6% | 8/120 |
| k3 słabe światło | 31,4% | 30,1% | 10/120 |
| A nawiasy, dzielenie `:` | 38,0% | 35,5% | 0/42 |
| B ułamki, potęgi | 21,6% | 21,2% | 3/42 |
| C pierwiastki | 30,8% | 31,0% | 9/42 |
| D liczby ujemne, ułamki dziesiętne | 38,5% | 38,5% | 3/42 |
| E równania | 18,7% | 18,7% | 4/45 |
| F nierówności | 22,0% | 20,8% | 10/45 |
| G logarytmy, wartość bezwzględna | 41,8% | 37,8% | 1/45 |
| H sumy, granice, funkcje | 40,3% | 36,7% | 0/45 |
| zgłoszenia (cudze linijki w zbiorze) | 29,9% | 29,9% | 0/12 |

- Kąt i słabe światło prawie nie zmieniają czytania przy idealnej ramce (różnica ≤ 2 pp): dla modelu liczy się pismo, nie warunki zdjęcia. Warunki psują ramkę (poziom 2).
- Najgorsze: logarytmy i wartość bezwzględna (G), sumy i granice (H), dzielenie `:` i nawiasy (A), liczby ujemne i dziesiętne (D).

### Najczęstsze pomyłki znaków (idealna ramka, bez głosowania)
`9→8` 111×, `4→9` 76×, `7→4` 58×, `1→x` 39×, `4→6` 32×, `9→3` 28×, `-→=` 25×, `-→+` 19×, `7→y` 16×, `\cdot→=` 15×, `\cdot→:` 13×.
Zgubione: `1` 33×, `}` 20×, `4` 17×, `{` 16×, `7` 12×, `\cdot` 11×, `^` 10×. Dopisane: `}` 121×, `{` 110×, `1` 54×, `\limits` 37×, `\frac` 25×.
Głosowanie nie zmienia tabeli (liczona na odczycie naszego modelu), zmienia tylko to, ile błędów jest oznaczonych „sprawdź”.
Zgadza się z `zgloszenia-01`: otwarta 4 (`4→9`), 9 i 7 w piśmie z pętlą/kreską (`9→8`, `7→4`), „·” między liczbami, nawiasy klamrowe i wykładniki.
Pismo Mateusza ma specyficzne znaki (9 z pętlą podobna do 8, 4 otwarta, 7 z kreską, 1 jak „λ”), więc część `9→8` i `1→x` to jego pismo, nie ogólny błąd.

### Znaki ze strony 16 (B3b, przygotowanie)
`scripts/scanner-dataset/glyphs.py` wycina znaki: 196 sztuk, wszystkie czytelne (0 — 10, 1–9, +, −, :, =, (, ), × po 11, √ — 10). Dwa bazgroły pominięte.
Przegląd: `test/fixtures-local/arkusz-01/znaki/wyciete/arkusz-przeglad.jpg` (poza gitem). Uwagi: część √ to sam haczyk bez dachu, jeden nawias „)” zamazany, w jednej „8” kropka z kartki. Nic nie zostało wygenerowane ani wytrenowane.

## Rekomendacja B3/B4 (do decyzji Mateusza)
Cel Mateusza: skaner lepszy w ogóle, także na cudzym piśmie — nie model, który dobrze czyta 15 stron jednej osoby.
1. **B3a (MathWriting) — tak.** Stan na dysku: `~/datasets/mathwriting/packs` — train 229 864, valid 15 674, test 7 644 (inni piszący), synthetic 396 014, symbols 6 423. Dane zapakowane.
2. **B3b/B3c — tylko z ograniczeniem.** Pismo Mateusza (strona 16) wolno dawać jako bank znaków do składania linijek, ale najwyżej ok. 5% przykładów treningowych
   i nigdy ze zdjęć arkusza-01. Reszta: MathWriting ludzkie + synthetic + linijki szkolne z innymi kratkami i długopisami. Inaczej model nauczy się jednego pisma.
3. **Sprawdzenie uogólnienia (trzy niezależne testy, żaden nie widzi treningu):**
   - a) MathWriting `test` (7 644 próbek innych osób, nie trenowane) — CER przed i po; ma nie rosnąć;
   - b) `latex-ocr/synthetic_handwrite_validation` i `full_validation` (druk i pismo syntetyczne, ~/datasets/latex-ocr) — druk bez regresji;
   - c) `bench:scanner --full` — cicho złe nie więcej niż 37 bez drugiego modelu, oraz `bench:scanner-doc --name=wyklad`.
   - Wskazane (potrzebna decyzja Mateusza): 1–2 strony z pismem innej osoby jako zbiór „obce-01”, tak jak arkusz-01, nie do treningu. To jedyny test na realnych zdjęciach cudzego pisma.
4. **Co liczy się jako realna poprawa (propozycja progów):**
   - arkusz-01 idealna ramka, bez głosowania: CER z 32,2% do ≤ 20% oraz cicho złe z 182 do ≤ 60 z 360 (poziom dzisiejszego głosowania: 47);
   - wyniki a)–c) nie gorsze niż przed douczaniem (CER a: +1 pp tolerancji), a na „obce-01” poprawa choć o połowę zysku z arkusza-01. Zysk tylko na arkuszu-01 nie liczy się jako sukces.
   - jeden model zamiast dwóch: czas odczytu ≈ jeden model.
5. **B4 — dopiero po B3a i teście a)–c) na wersji startowej.** Najpierw zmierzyć wynik wag Texo douczonych wyłącznie na MathWriting (bez pisma Mateusza); jeśli to już zbija CER na arkuszu-01,
   pismo Mateusza dodajemy tylko jako mały dodatek.
6. **Osobno od modelu: ramka po stuknięciu.** Na zdjęciach zeszytu apka czyta pustkę lub kilka linijek naraz w 66% odczytów (56% z głosowaniem); samo lepsze czytanie tego nie naprawi.

## Ramka po stuknięciu na zdjęciu zeszytu (v1.09.73, 2026-12-19)
Przyczyna wyniku z poziomu 2: w masce tuszu potoku stuknięcia zostawała szara kratka (po wybieleniu ciemniejsza niż próg;
test okresowości kratki zawodzi pod kątem i w cieniu), cień drugiej strony, brzegi kartki i biurka. Linijki łączyły się w jeden
blok, okno rosło do całej strony. Zmiany (tylko na kratce: okresowość albo cienkie blade piony; zdjęcie książki, ekranu
i wycinek przycięty do wzoru zostają jak na main): kontrast lokalny z progiem z danych zdjęcia (połowa 95. centyla tuszu),
rozmiary od grubości kreski, usuwanie długich krawędzi i okruchów; podpowiedzi dzielone do linijki. Pomiar samych ramek: `bench:scanner-doc -- --name=arkusz-01 --frames` (trafienie = ramka obejmuje rdzeń
ręcznej ramki ≥ 95%, IoU ≥ 0,5, żadna inna ręczna ramka nie jest objęta w ≥ 30%).

| arkusz-01, 360 | v1.09.72 | v1.09.73 |
|---|---|---|
| stuknięcie trafia | 115 (32%) | 309 (86%) |
| k1 / k2 / k3 | 72 / 13 / 30 | 111 / 101 / 97 |
| kilka linijek | 239 | 47 |
| podpowiedź trafia | 23 | 190 |
| te same zdjęcia w połowie rozdzielczości | 159 (44%) | 259 (72%) |

Zostaje: linijki lekko pochylone bez pustego wiersza między nimi (część z 47), stuknięcie w pustą kratkę bywa ramką na cień
albo brzeg kartki zamiast „brak wzoru”. Wyprostowanie pochylenia (+3 pp) wycofane: psuło klatkę 47 (zdjęcie ekranu).

Pełny odczyt po stuknięciu (`bench:scanner-doc -- --name=arkusz-01`, `score.mjs --stage=tap`, bez głosowania):

| arkusz-01, 360 | v1.09.72 | v1.09.73 |
|---|---|---|
| odczyt się nie udał (brak ramki albo błąd) | 238 (66%) | 50 (14%) |
| – w tym przy ramce na jeden wzór (błąd modelu) | — | 20 |
| odczyt bez błędu znaku | 5 | 31 |
| CER stuknięcia | 791% | 79% |
| cicho złe | — | 155 |

Inne zbiory: wykład (PDF) 96/140 dobrych i cicho złe 1, przed i po; podręcznik (zdjęcia druku) 129/350 dobrych przed i po,
cicho złe 28 → 29: jeden wzór (s4-60), ramka bez numeru zadania „6.128,” (lepsza), model źle grupuje wykładnik i już nie mówi „sprawdź”.


---

# Etap B, część 2: pomiar na trzech zbiorach i oba modele osobno (2026-12-19)

Poprawka miary (`score.mjs`): `\vert`, `\lvert`, `\rvert` = `|`, `\limits` i `\nolimits` pomijane (to styl zapisu, tłumacz apki ich nie używa). Po niej liczby arkusza-01 z części 1
(idealna ramka, `bench:scanner-doc`): bez głosowania **35/360** bez błędu znaku, CER **31,2%**; z głosowaniem **36/360**, CER **29,7%** (było 30 i 32,2%; 31 i 30,6%).
Wszystkie poniższe liczby liczone już po poprawce.

## Zbiory kontrolne (nigdy do treningu)
| zbiór | skąd | ile | obraz |
|---|---|---|---|
| `arkusz-01-ramki` | 45 zdjęć arkusza Mateusza, idealne ramki ręczne | 360 wycinków (120 wzorów × 3 ujęcia) | zdjęcie kartki, wycinek ramki |
| `obce-01` | **HME100K**, podział test (cudze pismo, zdjęcia z telefonu) | 400 z 18 292 w zakresie apki (z 24 607) | zdjęcie wzoru, jak w apce |
| `mathwriting-test-1000` | MathWriting `test` (inne osoby, tablet) | 1000 z 4 125 w zakresie apki (z 7 644) | kreski wyrenderowane: czarna kreska 3 px, wysokość ~160 px, białe tło — to **nie jest zdjęcie kartki** |
| `latexocr-reczne` | latex-ocr `synthetic_handwrite_validation` (pismo syntetyczne) | 300 z 659 (z 9 565) | obraz z bazy |
| `latexocr-druk` | latex-ocr `full_validation` (druk) | 300 z 605 (z 8 475) | obraz z bazy |
Zakres apki = tłumacz apki rozumie wzór, do 60 tokenów (40 dla HME100K i latex-ocr); w latex-ocr większość to wzory fizyczne z literami greckimi i całkami, więc w zakresie zostaje ok. 7%.
Wybór próbki deterministyczny (`labels.mjs filter --seed`), obrazy i etykiety poza gitem (`test/fixtures-local/`), w gicie tylko lista `obce-01.json` z sumami kontrolnymi (test pilnuje, że zdjęcia się nie zmieniły).
Narzędzia: `sets.py` (przygotowanie), `read-set.mjs --both` (odczyt kodem apki, oba modele na każdym obrazie), `compare-models.mjs` (tabele). Odczyt całego obrazu = idealna ramka.

### obce-01: źródło i licencja
- HME100K (TAL Education / Yuan i in., CVPR 2022): 99 109 zdjęć ręcznie pisanych wzorów (74 502 trening, 24 607 test) z aplikacji szkolnej, **dziesiątki tysięcy piszących** wg opisu autorów (numeru piszącego w danych nie ma). Użyty tylko podział test.
- Licencja: **niejasna**. Strona ai.100tal.com/dataset nie podaje licencji; pobranie oficjalne wymaga formularza (imię, telefon, uczelnia/instytut, cel); regulamin platformy (dataset-privacy) mówi o danych osobowych, nie o prawach do danych. Kopia na Hugging Face (ConstantHao/HME100K, 545 MB test) nie ma licencji w metadanych.
  Pobrałem **tylko podział test (545 MB)** ze względu na brak jasnych warunków; trzymam lokalnie, poza gitem, bez udostępniania. Jeśli Mateusz uzna to za zbyt ryzykowne: `rm -rf ~/datasets/hme100k test/fixtures-local/obce-01` i wtedy zbiór kontrolny cudzego pisma trzeba zebrać inaczej (nie znalazłem bazy zdjęć pisma ręcznego z etykietami LaTeX na jasnej, otwartej licencji; HumynLabs/English-Handwritten-Math-Notes-Dataset ma CC BY 4.0, ale to strony notatek bez etykiet).
- Uwaga: model mógł widzieć HME100K w treningu (nie wiem, czego użyto do FormulaNet-S i Texo), więc wynik na obce-01 może być zawyżony. Zbiór mierzy „cudze pismo”, nie „nigdy niewidziane pismo”.

## Wynik: oba modele osobno i głosowanie (idealna ramka)
FormulaNet-S i Texo czytają każdy obraz niezależnie (w benchu podmienia się worker, apka bez zmian). CER = błędy znaków na liczbę znaków wzoru; „bez błędu” = liczba wzorów odczytanych bez pomyłki znaku.

| zbiór | n | FormulaNet-S: CER, bez błędu | Texo: CER, bez błędu | głosowanie (jak w apce): CER, bez błędu |
|---|---|---|---|---|
| arkusz-01-ramki (pismo Mateusza, zdjęcia) | 360 | 33,8%, 38 | **25,0%**, 41 | 29,4%, 40 |
| obce-01 (HME100K, cudze pismo, zdjęcia) | 400 | 12,0%, 211 | **7,7%**, 224 | 9,7%, 214 |
| mathwriting-test-1000 (cudze, kreski) | 1000 | 44,6%, 82 | **24,2%**, 114 | 37,9%, 88 |
| latexocr-reczne (pismo syntetyczne) | 300 | 35,4%, 18 | **24,7%**, 23 | 28,8%, 21 |
| latexocr-druk | 300 | 9,0%, 169 | **6,5%**, 170 | 8,2%, 171 |

Zapętlony odczyt (model nie skończył; apka go odrzuca) liczony jak pusty. Głosowanie zostawia odczyt FormulaNet i tylko dodaje „sprawdź” — dlatego jego CER jest bliski FormulaNet, a nie lepszy od Texo.

### Cicho złe (zły odczyt bez „sprawdź”)
| zbiór | FormulaNet sam | z głosowaniem |
|---|---|---|
| arkusz-01-ramki | 151/360 | 30/360 |
| obce-01 | 110/400 | 37/400 |
| mathwriting-test-1000 | 299/1000 | 49/1000 |
| latexocr-reczne | 59/300 | 15/300 |
| latexocr-druk | 23/300 | 22/300 |
Texo sam nie ma sygnału „niepewne”: każdy jego błędny odczyt jest cicho zły (arkusz 287, obce-01 160, MathWriting 759, latexocr-reczne 195, druk 118). Jeden model po douczeniu musi mieć własną ocenę pewności, inaczej utracimy to, co dziś daje głosowanie.

### Kto wygrywa (liczba wzorów, na których model ma mniej błędów znaków)
| zbiór | wygrywa FormulaNet-S | wygrywa Texo | remis |
|---|---|---|---|
| arkusz-01-ramki | 93 | 151 | 116 |
| obce-01 | 52 | 92 | 256 |
| mathwriting-test-1000 | 186 | 563 | 251 |
| latexocr-reczne | 88 | 139 | 73 |
| latexocr-druk | 23 | 26 | 251 |

Texo wygrywa ogółem na wszystkich pięciu zbiorach; na druku prawie remis. FormulaNet nie wygrywa nigdzie ogółem, ale na pojedynczych rodzajach arkusza (niżej) bywa lepszy lub równy.

#### arkusz-01-ramki: według rodzaju wzoru (A nawiasy i dzielenie `:`, B ułamki i potęgi, C pierwiastki, D liczby ujemne i dziesiętne, E równania, F nierówności, G logarytmy i wartość bezwzględna, H sumy, granice, funkcje)
| grupa | n | FormulaNet CER | Texo CER | głosowanie CER | bez błędu F / T / gł. | wygrywa FormulaNet | wygrywa Texo | remis |
|---|---|---|---|---|---|---|---|---|
| rodzaj A | 42 | 33.7% | 23.5% | 31.0% | 0 / 2 / 0 | 5 | 25 | 12 |
| rodzaj B | 42 | 28.4% | 24.2% | 21.8% | 8 / 4 / 8 | 19 | 14 | 9 |
| rodzaj C | 42 | 30.1% | 26.2% | 28.5% | 10 / 7 / 10 | 13 | 14 | 15 |
| rodzaj D | 42 | 36.5% | 37.6% | 35.9% | 1 / 1 / 1 | 15 | 16 | 11 |
| rodzaj E | 45 | 18.5% | 22.3% | 18.5% | 4 / 6 / 4 | 12 | 10 | 23 |
| rodzaj F | 45 | 21.8% | 23.1% | 19.9% | 8 / 13 / 9 | 11 | 11 | 23 |
| rodzaj G | 45 | 44.2% | 30.2% | 35.9% | 0 / 2 / 0 | 9 | 23 | 13 |
| rodzaj H | 45 | 45.7% | 19.4% | 37.6% | 7 / 6 / 8 | 7 | 29 | 9 |
| rodzaj zgłoszenie | 12 | 36.0% | 23.1% | 29.9% | 0 / 0 / 0 | 2 | 9 | 1 |

#### arkusz-01-ramki: według ujęcia (k1 z góry, k2 pod kątem, k3 słabe światło)
| grupa | n | FormulaNet CER | Texo CER | głosowanie CER | bez błędu F / T / gł. | wygrywa FormulaNet | wygrywa Texo | remis |
|---|---|---|---|---|---|---|---|---|
| ujęcie k1 | 120 | 36.7% | 24.4% | 31.1% | 13 / 14 / 13 | 26 | 56 | 38 |
| ujęcie k2 | 120 | 32.5% | 27.3% | 29.5% | 12 / 13 / 13 | 35 | 54 | 31 |
| ujęcie k3 | 120 | 32.2% | 23.3% | 27.7% | 13 / 14 / 14 | 32 | 41 | 47 |

#### arkusz-01-ramki: według długości wzoru (tokeny)
| grupa | n | FormulaNet CER | Texo CER | głosowanie CER | bez błędu F / T / gł. | wygrywa FormulaNet | wygrywa Texo | remis |
|---|---|---|---|---|---|---|---|---|
| 1: do 12 | 153 | 31.3% | 30.8% | 29.0% | 18 / 22 / 19 | 44 | 48 | 61 |
| 2: 13–25 | 201 | 35.3% | 23.2% | 29.8% | 20 / 19 / 21 | 49 | 97 | 55 |
| 3: ponad 25 | 6 | 25.3% | 10.9% | 25.3% | 0 / 0 / 0 | 0 | 6 | 0 |

#### obce-01: według długości wzoru (tokeny)
| grupa | n | FormulaNet CER | Texo CER | głosowanie CER | bez błędu F / T / gł. | wygrywa FormulaNet | wygrywa Texo | remis |
|---|---|---|---|---|---|---|---|---|
| 1: do 12 | 126 | 6.0% | 5.1% | 5.0% | 92 / 91 / 93 | 12 | 14 | 100 |
| 2: 13–25 | 197 | 12.2% | 9.4% | 11.4% | 95 / 103 / 95 | 31 | 49 | 117 |
| 3: ponad 25 | 77 | 14.8% | 6.5% | 9.5% | 24 / 30 / 26 | 9 | 29 | 39 |

#### mathwriting-test-1000: według długości wzoru (tokeny)
| grupa | n | FormulaNet CER | Texo CER | głosowanie CER | bez błędu F / T / gł. | wygrywa FormulaNet | wygrywa Texo | remis |
|---|---|---|---|---|---|---|---|---|
| 1: do 12 | 330 | 59.2% | 33.0% | 54.6% | 32 / 42 / 35 | 69 | 168 | 93 |
| 2: 13–25 | 552 | 43.9% | 23.6% | 36.8% | 37 / 54 / 40 | 95 | 329 | 128 |
| 3: ponad 25 | 118 | 34.1% | 18.6% | 26.7% | 13 / 18 / 13 | 22 | 66 | 30 |

#### latexocr-reczne: według długości wzoru (tokeny)
| grupa | n | FormulaNet CER | Texo CER | głosowanie CER | bez błędu F / T / gł. | wygrywa FormulaNet | wygrywa Texo | remis |
|---|---|---|---|---|---|---|---|---|
| 1: do 12 | 15 | 32.2% | 35.6% | 32.2% | 4 / 3 / 4 | 4 | 6 | 5 |
| 2: 13–25 | 100 | 32.8% | 27.5% | 27.4% | 6 / 8 / 6 | 28 | 42 | 30 |
| 3: ponad 25 | 185 | 36.3% | 23.6% | 29.1% | 8 / 12 / 11 | 56 | 91 | 38 |

## Wnioski z liczb
- **Cudze pismo na zdjęciach (obce-01) jest dużo łatwiejsze niż pismo Mateusza na jego arkuszu**: Texo 7,7% CER i 56% wzorów bez błędu, FormulaNet 12,0% i 53%; na arkuszu-01 25,0% i 11%. Przyczyna to nie „gorsze pismo”, tylko trudniejsze wzory (logarytmy, sumy, granice, wartość bezwzględna, ułamki dziesiętne z ujemnymi) i specyficzne znaki Mateusza (9 z pętlą, 1 jak „λ”, otwarta 4, 7 z kreską). HME100K to krótkie wzory szkolne z zadań (możliwe, że modele je widziały).
- **Texo jest lepszym czytelnikiem** od FormulaNet-S na wszystkich pięciu zbiorach (CER mniejszy o 2,5–20 pkt, najwięcej na MathWriting i arkuszu). FormulaNet bywa równy lub minimalnie lepszy tylko na ułamkach i potęgach (B), równaniach i nierównościach (E, F) arkusza. Różnica największa: sumy, granice, funkcje (H: 19% vs 46%), logarytmy (G: 30% vs 44%), nawiasy i dzielenie (A: 24% vs 34%).
- **FormulaNet daje „sprawdź”, Texo nie.** Głosowanie nie poprawia czytania (CER bliski FormulaNet), tylko zamienia cicho złe na „sprawdź”: z 151 do 30 (arkusz), z 110 do 37 (obce-01), z 299 do 49 (MathWriting). Jeden model po douczeniu musi tę ocenę pewności dostać (prawdopodobieństwa tokenów, odrzucanie odczytów, patrz „Pewność znaków modelu — DO ZROBIENIA”).
- **MathWriting (kreski) wypada gorzej niż zdjęcia HME100K** dla obu modeli (CER 24–45% vs 8–12%): to pismo z tabletu, często bardzo niechlujne, z dużymi i małymi literami (najczęstsza pomyłka FormulaNet: wielka ↔ mała litera); wzór wyrenderowany przez nas nie jest zdjęciem. Służy do wykrycia regresji, nie do pochwalenia się wynikiem.
- **Druk** mało różni oba modele (6,5% vs 9,0%); żaden zbiór nie wskazuje problemu z drukiem.

## Rekomendacja B4 (aktualizacja)
**Jeden model: Texo douczany**, FormulaNet-S tylko jako rywal w krótkim pojedynku. Uzasadnienie liczbami: Texo lepszy na 5/5 zbiorów, 20 mln parametrów (int8 ok. 32 MiB, FormulaNet-S int8 ok. 36 MiB po kompresji), dekoder o słowniku 687 tokenów (FormulaNet: 50 000), natywny PyTorch (`FormulaNet` w HF `transformers`-owym kształcie, wagi `model.safetensors` w `~/datasets/texo`), więc douczanie na MPS (GPU Maca) bez przeróbek.
Wady Texo: licencja wag AGPL-3.0 (apka nigdy płatna, więc dopuszczalne; pilnować, gdy powstanie płatna), brak oceny pewności, w słowniku brak `\Rightarrow`, `\vert`, `\ldots`, `\emptyset` (lista luk w `labels.mjs vocabGaps`). `\to` i `\infty` są, pod nazwami `\rarr` i `\infin` (worker apki zamienia je z powrotem); wcześniejsze zdanie, że ich brakuje, było błędem.

### Jak douczać każdą drogę (uczciwie)
| | Texo | FormulaNet-S |
|---|---|---|
| format wag | PyTorch/safetensors, gotowa klasa | Paddle; do GPU Maca trzeba przenieść wagi do PyTorch (architektura PP-FormulaNet-S jest w klasie `FormulaNet`, z której powstał Texo; przeniesienie = skrypt mapujący nazwy wag + test zgodności wyjść ONNX, ok. 1–2 dni pracy) |
| lokalnie (M1 Pro) | tak, MPS | Paddle liczy tylko na CPU Maca (praktycznie nie do trenowania); po przeniesieniu do PyTorch tak, ale dekoder z 50 000 tokenów jest 2–3× wolniejszy i cięższy |
| koszt próby 50 tys. obrazów × 1 epoka | ok. 1–2 h (szacunek, **nie zmierzone**) | ok. 3–5 h po przeniesieniu (szacunek, nie zmierzone) |
| pełny trening (ok. 150 tys. obrazów × 3 epoki) | 6–15 h lokalnie albo 1–3 h na GPU w chmurze (ok. 2–6 USD) | 15–40 h lokalnie albo 3–8 h w chmurze (ok. 5–20 USD) |
| licencja wag | AGPL-3.0 | Apache-2.0 |
Pojedynek uczciwy: ten sam zestaw danych, ta sama próba 50 tys. × 1 epoka, potem miara na arkusz-01 i obce-01, wybieramy lepszy. Mój typ: Texo wygra, bo startuje z 25% CER wobec 34%, a różnica 9 pkt rzadko znika po douczeniu; FormulaNet warto sprawdzić w chmurze tylko, gdy Texo po próbie nie pokona progów niżej.

### Dane i uogólnienie
- Dane: 139 100 ludzkich wzorów MathWriting w zakresie apki (z 229 864) + 194 618 syntetycznych (z 396 014) już spakowanych (B3a gotowe) + linijki składane ze znaków (B3b) w „aparacie” (B3c) + druk. Plan miksu: 50% MathWriting ludzkie, 20% synthetic, 30% szkolne linijki; start: 150 tys. obrazów.
- **Nie do treningu nigdy:** arkusz-01 (wszystkie 15 stron), obce-01, 1000 z MathWriting `test`, latex-ocr validation. `labels.mjs` i lista `obce-01.json` pozwalają zbudować zakaz wycieku (test w `test/scanner-dataset.js`).
- Pismo Mateusza (strona 16, 196 znaków) tylko jako bank znaków do składania linijek, najwyżej ok. 5% przykładów treningowych.
- Cudze pismo na zdjęciach: HME100K `train` (74 502) byłby najlepszym uzupełnieniem treningu, ale **licencja niejasna** — nie pobierałem; wymaga decyzji Mateusza (tym bardziej, że `test` zostaje jako zbiór kontrolny).

### Co uznamy za sukces (jeden model, bez pogorszenia)
| miara | dziś (najlepszy z modeli / głosowanie) | próg sukcesu |
|---|---|---|
| arkusz-01-ramki CER, jeden model | Texo 25,0% / głosowanie 29,4% | ≤ 18% |
| arkusz-01-ramki cicho złe, jeden model | głosowanie 30/360 | ≤ 30/360 (z własną oceną pewności) |
| obce-01 CER | Texo 7,7% / głosowanie 9,7% | ≤ 7,7% (nie gorzej), najlepiej ≤ 6% |
| mathwriting-test-1000 CER | Texo 24,2% | ≤ 24,2% + 1 pkt |
| latexocr-druk CER | Texo 6,5% | ≤ 7,0% (druk bez regresji) |
| `bench:scanner --full` cicho złe, bez drugiego modelu | 37 | ≤ 37 |
| czas odczytu na zwykłym telefonie | dwa modele (głosowanie) za wolno | jeden model ≈ 1 s |
| rozmiar pobrania | Texo int8 ok. 32 MiB | do ok. 100 MB (miękko) |
Sukces = arkusz-01 i obce-01 poprawione jednocześnie; poprawa tylko na arkuszu nie liczy się.

### Gotowe modele i nauczyciele (ocena krótka)
- **UniMERNet** (opendatalab, Apache-2.0): tiny 441 MB, small 773 MB, base 1,3 GB (fp32 `.pth`); ma pismo ręczne (6 332 próbki testowe HWE). Po int8 tiny to ok. 110 MB, ale to model z dekoderem mBART — w przeglądarce na telefonie to sekundy na wzór i pamięć, której iOS nie da, więc **nie do apki**. Jako nauczyciel: Texo już jest destylatem UniMER (nasze wagi uczone na UniMER-1M), więc powtórka daje mało; **sensowne tylko jako jednorazowy sprawdzian „sufitu”**: puścić UniMERNet-base na obce-01 i arkusz-01-ramki (kilka godzin na CPU/MPS, bez treningu) i zobaczyć, ile jest do wygrania; jeśli sufit to np. 15% CER na arkuszu wobec 25% Texo, destylacja z soft-etykiet na naszych obrazach ma sens, jeśli 22% — nie. Nie zmierzone.
- **Inne gotowe HMER** (CoMER, SAN, TAMER na HME100K; wagi trzeba sprawdzić licencyjnie): małe (kilka mln parametrów), ale uczone na słownikach ~245 symboli chińskich zadań szkolnych i wprost na HME100K (niejasna licencja); wcześniejszy pomiar 2026-12-01 pokazał, że PP-FormulaNet_plus-S, Pix2Text MFR 1.5 (MIT, 25 MiB int8) i Texo nie biją się o więcej niż kilka punktów na HME100K — **nic gotowego nie bije Texo wystarczająco, by opłacało się wymieniać**.
- **HME100K do treningu**: duży zysk spodziewany na cudzym piśmie ze zdjęć (to dokładnie nasza domena), ale licencja niejasna; decyzja Mateusza.

## Czego nie sprawdziłem
- czasu odczytu na telefonie (liczby czasu to desktop, kilka s/obraz na obciążonym Macu);
- czasu treningu (szacunki wyżej bez próby);
- czy FormulaNet-S da się przenieść do PyTorch bez strat (zgodność wyjść);
- UniMERNet jako sufit i nauczyciel;
- wpływu renderu MathWriting (grubość kreski, skala) na wynik; sprawdzony tylko wizualnie na kilku próbkach;
- czy HME100K wchodził do treningu modeli bazowych.


---

# Etap B, część 3: diagnoza regresu po próbie 1 i plan próby 2 (2026-12-19)

Próba 1 (49 560 obrazów, 1 epoka, lr 1e-4): arkusz-01 21,5 → 8,4, MathWriting 22,1 → 10,4, pismo syntetyczne 21,8 → 14,4, ale obce-01 6,6 → **22,8** i druk 5,1 → **12,7** (CER w %).

## Przyczyny (na tych samych obrazach, `diagnoza.py`)
| przyczyna | obce-01 (+1183 błędy) | latexocr-druk (+652) |
|---|---|---|
| sam zapis (ta sama matematyka: `s i n` zamiast `\sin`, czcionki, klamry) | 4% | 5% |
| ogólne zapominanie: psuje się tak samo także wzór bez żadnego brakującego znaku | 77% | 93% |
| dodatkowo przy wzorach z ×/÷, jednostkami, liczbami dziesiętnymi (luka w danych) | 19% | 2% |

- Po pominięciu samego zapisu zostaje 96% (obce-01) i 95% (druk) przyrostu: to prawdziwe złe odczyty. Na druku błędy rosną wtedy z 1,3% do 8,8%.
- Udział „ogólnego zapominania” to tempo psucia na wzorach bez brakujących znaków (286 z 400; 18,9% wobec 7,0%) odniesione do całego zbioru; reszta to nadwyżka na wzorach z luką.
- **Test rozdzielający treść od obrazu:** 277 wzorów z obce-01 ułożonych ze znaków MathWriting nowy model czyta z CER 4,4% (baza 27,5%), a ich prawdziwe zdjęcia z 18,6% (baza 6,8%). Nie zapomniał wzorów, tylko pisma i zdjęć, jakich nie było w zbiorze.
- Druku w zbiorze próby 1 nie było wcale.

| rodzaj pomyłki, udział w przyroście | obce-01 | druk |
|---|---|---|
| układ (klamry, `^ _`, ułamek, pierwiastek) | 24% | 16% |
| litera lub symbol → inny znak | 20% | 49% |
| cyfra → inny znak | 16% | 8% |
| dopisany / zgubiony znak | 13% / 8% | 6% / 4% |
| znak mnożenia i dzielenia | 6% | 1% |
| jednostki i tekst | 4% | 1% |
| kropka i przecinek | 3% | 5% |
| wielkość litery | 2% | 3% |
| sam zapis | 4% | 5% |

Długość nie jest przyczyną: na obce-01 przyrost jest podobny od 9 tokenów w górę (ok. 15 pp), większy na najkrótszych (32 wzory); „uciekające” odczyty to 4% przyrostu.

### Gdzie ginęły × i ÷ i inne błędy etykiet
- `score.mjs` (`SAME`: `\times` → `\cdot`, `\div` → `:`) jest słuszne w mierze, ale `labels.mjs normalizeLabel` → `block.mjs` robiły z tego też **cel treningu**. 521 obrazów z × i 10 z ÷ uczyło więc czytać × jako `\cdot`, a ÷ jako `:`.
- `compose.py` losował tylko `+ - · :`, więc szkolne linijki nie miały × ani ÷; jednostek nie miały wcale, liczby dziesiętne w ok. 4%.
- Numer tokenu `\geq`/`\leq` trafiał na `\ge`/`\le`, a MathWriting pisze `s i n` i `\ne`: model przeuczał się na drugi zapis tego samego.

### Czego dane nie potwierdziły
- „Skok straty w krokach 100–200 to za duże lr”: nie. Te same paczki na nieuczonej bazie są trudniejsze o tyle samo.
- lr 1e-4 było za duże o tyle, że wagi z połowy drogi są lepsze niż końcowe nawet na arkuszu-01 (6,4 wobec 8,4). Osobnego wpływu lr i składu zbioru bez treningu nie da się rozdzielić.

## Czy baza widziała HME100K
**Tak, część treningową.** Texo jest uczone na UniMER-1M ([raport Texo](https://arxiv.org/abs/2602.17189)), w którym jest 74 502 zdjęć HME100K train ([karta zbioru](https://huggingface.co/datasets/wanderkid/UniMER_Dataset));
autor pisze, że HME100K dołączył ([notatki](https://github.com/alephpi/Texo/blob/main/TechnoSelection/notes.md)), a liczba próbek zgadza się co do sztuki (986 122 + 74 502 = 1 060 624).
obce-01 pochodzi z części testowej, więc to nie te same zdjęcia, ale ta sama domena: 6,6% to poprzeczka „u siebie”, zawyżona jako miara ogólnego czytania cudzego pisma. Jako miara „nie zapomnij” jest uczciwa.
To samo dotyczy druku: UniMER-1M ma 158 303 wzorów Pix2tex. Ile z nich pokrywa się z `latexocr-druk`, nie sprawdziłem.

## Uśrednienie wag bazy i próby 1, bez treningu (`blend.py`)
Walidacja (rozłączna z zamrożonymi; pismo = MathWriting valid, zdjecia = prawdziwe zdjęcia podręcznika) i zamrożone zbiory, CER w %:

| udział próby 1 | pismo | crohme | druk | zdjecia | | arkusz-01 | obce-01 | MathWriting | pismo synt. | druk |
|---|---|---|---|---|---|---|---|---|---|---|
| 0 (baza) | 36,1 | 14,6 | 2,3 | 13,4 | | 21,5 | 6,6 | 22,1 | 21,8 | 5,1 |
| 0,10 | 28,5 | 12,2 | 1,0 | 7,3 | | 14,3 | 6,5 | 18,3 | 15,5 | 3,7 |
| **0,15** | 24,6 | 12,1 | 0,9 | 5,0 | | **11,3** | **6,8** | **16,5** | **12,8** | **3,6** |
| 0,20 | 23,5 | 12,4 | 1,0 | 4,4 | | 10,3 | 7,8 | 15,3 | 11,9 | 4,0 |
| 0,25 | 26,1 | 13,0 | 1,3 | 4,1 | | 9,0 | 8,6 | 14,4 | 11,2 | 4,3 |
| 0,30 | 24,1 | 12,8 | 1,6 | 5,3 | | 8,2 | 9,1 | 13,9 | 11,5 | 4,5 |
| 0,40 | 20,6 | 13,4 | 2,3 | 5,3 | | 7,3 | 11,4 | 12,9 | 11,3 | 5,5 |
| 0,50 | 18,9 | 10,5 | 3,4 | 7,1 | | 6,4 | 13,3 | 12,0 | 12,1 | 6,4 |
| 0,75 | 13,2 | 16,7 | 7,8 | 11,6 | | 7,9 | 17,8 | 10,8 | 12,9 | 8,7 |
| 1 (próba 1) | 11,9 | 19,2 | 13,6 | 15,9 | | 8,4 | 22,8 | 10,4 | 14,4 | 12,7 |

- **Udział 0,15 spełnia wszystkie progi CER** (arkusz ≤ 18, obce ≤ 7,7, MathWriting ≤ 25,2, druk ≤ 7,0) bez dodatkowego treningu. Wagi: `~/datasets/scanner-train/mix1/model-mix.pt`.
- **Zastrzeżenie o wyborze.** Pierwsza reguła („żaden stary zbiór walidacji nie gorszy niż u bazy”) wskazała 0,4, a tam obce-01 ma 11,4. Zmieniłem ją na średnią geometryczną z czterech zbiorów i, przy remisie do 5%, udział bliższy bazie, już po obejrzeniu tabeli zamrożonych. Dlatego sprawdziłem wynik raz na **1000 nowych zdjęć** HME100K test (spoza obce-01, tylko pomiar):
  baza 8,2%, udział 0,15 **7,4%** (różnica od −3,1 do +0,6 pp), 0,20 8,3%, próba 1 25,0%. Wzorów bez błędu: 572, 551, 529, 219.
- Przedział 95% różnicy do bazy na obce-01: 0,15 od −0,7 do +0,9 pp (bez zmian), 0,20 od +0,3 do +2,1 (gorzej).
- Walidacja nie ma zdjęć cudzego pisma (HME100K nie wolno, innych nie mamy). Brakuje 1–2 stron pisma innej osoby tylko do walidacji.

## Próba 2: co się zmienia i dlaczego
| ustawienie | próba 1 | próba 2 | powód |
|---|---|---|---|
| druk | 0% | 20% (12% latex-ocr, 8% szkolny z czcionek) | druku nie było, a regres na nim to prawdziwe złe odczyty; latex-ocr prawie nie ma × ÷ i jednostek, stąd druk szkolny |
| pismo: MathWriting / synt. / szkolne | 50 / 20 / 30 | 40 / 16 / 24 | te same proporcje, pomniejszone o druk |
| etykiety | × → `\cdot`, `s i n`, `\ge` | to, co widać, zapisem bazy | błąd etykiet opisany wyżej |
| próbki z `\times` / `\div` | 0 / 0 | 8,8% / 5,6% | luka w znakach |
| liczby dziesiętne / jednostki | 5,6% / ok. 2% (przypadkowe litery) | 9,3% / ok. 7% | luka w znakach; bez l, s, g, bo po cyfrze wyglądają jak 1, 5, 9 |
| lr | 1e-4 | 5e-5 | połowa drogi była lepsza także na piśmie Mateusza |
| po treningu | surowe wagi | uśrednienie z bazą, udział z walidacji | jedyne zmierzone lekarstwo na zapominanie zdjęć HME100K, których nie wolno dać do treningu |
| walidacja | 96 wzorów MathWriting | 4 zbiory, przed startem i co 500 kroków | na wagach próby 1 sama zgłasza regres druku |
Bez zmian: 50 000 obrazów, 1 epoka, paczka 16, rozgrzewka 100 kroków, zamrożony BatchNorm, znaki Mateusza 4%. Udział 20% druku to wybór, nie wynik pomiaru.

Źródło druku: `latex-ocr full_validation` (linxy/LaTeX_OCR, Apache-2.0; wzory z im2latex-100k, CC0). 3838 wzorów po odrzuceniu zamrożonych po id, po etykiecie i po zapisie bez klamer oraz walidacji; część wchodzi drugi raz jako zdjęcie.

**Start:** `scripts/scanner-train/start.sh start --gentle`, potem `scripts/scanner-train/start.sh ocena`. Czas: budowa ok. 80 min (zmierzone 10,6 obrazu/s na 600 obrazach), trening ok. 70 min (0,77 kroku/s z próby 1), walidacja w trakcie ok. 4 min, ocena kilka minut; razem ok. 2,5–3 h.

## Czego nie sprawdziłem (część 3)
- próby 2 ani samego `train.py` po zmianach (trening tylko na decyzję Mateusza); sprawdzona jest funkcja walidacji, budowa 600 obrazów i plan 50 000;
- cicho złych w `bench:scanner --full`, czasu i rozmiaru po eksporcie do ONNX dla wag uśrednionych: to warunek przed użyciem w apce;
- czy zapominanie siedzi w koderze, czy w dekoderze: po zamianie połówek modeli oba warianty się rozsypują, więc test nic nie mówi;
- arkusz-01 to 120 wzorów po 3 zdjęcia, więc jego niepewność jest większa niż sugeruje 360 odczytów.

---

# Etap B, część 4: czy mieszanka 0,15 nadaje się do apki (2026-12-20)

Pomiar w przeglądarce (Chromium, kod apki v1.09.73), bez treningu i bez zmian w produkcji. Mieszanka = wagi Texo uśrednione z próbą 1 (udział 0,15, część 3).

## Wynik w skrócie
| wariant | rekomendacja | dlaczego |
|---|---|---|
| (a) jeden model: mieszanka z progiem | **jeszcze nie** | cztery razy szybszy i na większości zbiorów nie gorszy od apki, ale na druku po cichu gubi zero (1000000 → 100000), a próg tego nie łapie |
| (b) dwa modele, mieszanka zamiast dzisiejszego Texo | **tak, po próbie na iPhonie** | ta sama jakość co dziś, typowy odczyt prawie o połowę krótszy (średnio o jedną trzecią) |
| (c) zostaje jak dziś | **tylko do czasu (b)** | na żadnym zbiorze ze zdjęciami nie jest wyraźnie lepszy od (b), a jest wolniejszy |

**Próba 2 douczania: tak, ale dopiero po dodaniu długich liczb do zbioru.** Bez tego najpewniej nie usunie błędu, który blokuje wariant (a).

## Jak mierzyłem
- Wszystkie tabele niżej używają jednej miary: „dobry” = ta sama matematyka po tłumaczu apki. „Cicho zły” = zły wynik bez „sprawdź”. Porównanie: `node scripts/scanner-bench/pewnosc.mjs --porownaj=A.json,B.json@0.9732`. Część 2 liczyła zgodność znaków, więc jej liczb nie wolno zestawiać z tymi.
- p to test znaków na tych samych wzorach wobec dzisiejszej apki (poniżej 0,05 = różnica raczej prawdziwa). Testów jest dużo, więc pojedyncze p bliskie 0,05 nic nie rozstrzyga.
- **Próg 0,9732** (średnia geometryczna pewności znaków) wybrała walidacja przy celu „cicho złe najwyżej 2%”. Sam cel 2% wybrałem jednak **po obejrzeniu** `--full`, arkusza-01 i podręcznika: cel ustalony z góry (5%) dał próg 0,9354 i 82 cicho złe na `--full`, czyli za dużo. Wyniki z progiem na tych trzech zbiorach są więc zawyżone. Uczciwym sprawdzianem są obce-01, obce-02 i wykład, na które próg trafił już zamrożony.

## Który zapis wag
CER w %; „wagi” = sploty w pełnej precyzji, reszta wag zapisana w 8 bitach:

| zbiór | mieszanka: oryginał | int8 (13,9 MB) | wagi (17,5 MB) | | dzisiejsze Texo: oryginał | int8 (w apce) | wagi |
|---|---|---|---|---|---|---|---|
| arkusz-01 | 11,3 | 11,7 | 11,6 | | 21,5 | 25,4 | 21,8 |
| obce-01 | 6,8 | **12,8** | 7,0 | | 6,6 | **10,4** | 6,5 |
| MathWriting | 16,5 | 19,1 | 16,8 | | 22,1 | 26,9 | 21,9 |
| latexocr-ręczne | 12,8 | 15,5 | 12,8 | | 21,8 | 29,4 | 23,3 |
| latexocr-druk | 3,6 | 3,9 | 3,6 | | 5,1 | 5,9 | 5,5 |

Zapis int8, którego apka używa dziś, psuje oba modele i jest do tego **wolniejszy**. Wariant wybrany na walidacji: `wagi`.

## Dwa modele z mieszanką i jeden model z progiem
Dobre pewne / cicho złe:

| zbiór | n | apka dziś | (b) dwa modele z mieszanką | (a) mieszanka z progiem | mieszanka bez progu |
|---|---|---|---|---|---|
| `bench:scanner --full` | 756 | 400 / 28 | 403 / 28 | 427 / 36 * | 512 / 135 |
| arkusz-01, stuknięcie | 360 | 9 / 37 | 17 / 29 | 43 / 28 * | 73 / 173 |
| podręcznik (zdjęcia) | 350 | 78 / 3 | 82 / 3 | 109 / 8 * | 167 / 29 |
| obce-01 | 400 | 166 / 25 | 173 / 25 | 164 / 27 | 214 / 103 |
| obce-02 | 1000 | 425 / 87 | 420 / 84 | 402 / 78 | 513 / 258 |
| wykład (PDF) | 140 | 87 / 1 (bez Texo) | 79 / 1 | 81 / **8** | 94 / 12 |

\* próg wybrany po obejrzeniu tego zbioru.

- **(b) wobec apki:** żadna różnica w cicho złych nie wychodzi poza przypadek (p od 0,18 do 1,0). Więcej dobrych tylko na arkuszu (8 do 0, p = 0,008).
- **Sam lepszy zapis wag nie wystarczy.** Dzisiejsze Texo w zapisie `wagi` (zmierzone tylko na `--full`) daje 405 / 39: 13 nowych cicho złych wobec 2 usuniętych (p = 0,007). Z mieszanką tego nie widać (10 nowych, 10 usuniętych).
- **(a) wobec apki na zbiorach z progiem zamrożonym:** obce-01 bez różnicy (dobre p = 0,89, cicho złe p = 0,85); obce-02 podobnie (dobre p = 0,065 na niekorzyść, cicho złe p = 0,39); wykład gorzej (8 nowych cicho złych, 1 usunięty, p = 0,04).
- Wykład z PDF apka czyta dziś samym FormulaNet, bez głosowania. Kolumna (b) pokazuje, co by było po włączeniu głosowania: 8 dobrych więcej trafia do „sprawdź”, zysku nie ma. Wariant (b) ma więc zostawić PDF bez zmian.

## Gubione zero: co blokuje wariant (a)
- Wszystkie 8 cicho złych na wykładzie po progu to ta sama pomyłka: `1000000` odczytane jako `100000`, z pewnością 0,975–0,999. Bez progu jest ich 8 z 12. Dzisiejsze Texo i FormulaNet tego na wykładzie nie robią.
- To nie tylko ten dokument. W obce-02 jest 11 wzorów z czterema lub więcej zerami pod rząd: mieszanka zgubiła zera w 8 (6 razy pewnie, przed progiem), apka w 4 (2 razy pewnie).
- **Prawdopodobna przyczyna w danych:** szkolny generator (`compose.py`, `num`) robi liczby o najwyżej trzech cyfrach, a cztery zera pod rząd miało 368 z 49 560 etykiet próby 1 (0,7%). Przyczyny nie potwierdziłem treningiem.
- Na podręczniku 8 cicho złych po progu to głównie stopień pierwiastka (∜ i ⁵√ czytane jako √ lub ∛).

## Czas odczytu
MacBook Pro M1 Pro, zasilanie z sieci, bez ograniczania procesora, obciążenie przed startem 2,6. Zbiór `--quick` (53 wzory), trzy rundy na przemian; podana mediana z czasu obu modeli. **Telefonu nie mieliśmy, więc to nie są czasy z telefonu.** „Jeden wątek” to ustawienie, w którym apka działa na iPhonie, ale na procesorze Maca.

| wariant | 4 wątki: mediana / średnia / 90% wzorów poniżej | jeden wątek: mediana / średnia / 90% wzorów poniżej | rozmiar Texo |
|---|---|---|---|
| apka dziś | 613 / 721 / 733 ms | 1926 / 2273 / 2294 ms | 13,9 MB |
| (b) dwa modele z mieszanką | 316 / 466 / 561 ms | 1046 / 1528 / 1890 ms | 17,5 MB |
| (a) sama mieszanka | 141 / 172 / 259 ms | 452 / 555 / 871 ms | 17,5 MB, bez FormulaNet |

- Mediany trzech rund różnią się najwyżej o 3%.
- Skrót bierze się najpewniej z zapisu wag, nie z uczenia: dzisiejsze Texo w zapisie `wagi` też było na `--full` szybsze (482 wobec 711 ms średnio, ale te przebiegi nie szły na przemian).
- Najtrudniejsze wzory zyskują najmniej, bo tam czas zjadają ponowne próby FormulaNet.
- Kolumna `śr.ms` w `bench:scanner` **nie zawiera** czasu Texo przy głosowaniu (leży osobno w `second.ms`), więc nie nadaje się do porównania wariantów.

## Rekomendacje
1. **(b) Wymienić Texo na mieszankę w zapisie `wagi`**, osobnym PR-em, tylko dla zdjęć. Warunek: próba na prawdziwym iPhonie (czas, pamięć, czy strona się nie przeładowuje), bo paczka jest o 3,6 MB większa. To najtańszy krok skracający odczyt, ale nie cel: Texo nadal zostaje.
2. **(a) Nie wydawać teraz.** Wrócić, gdy liczby z zerami są czytane poprawnie, a próg jest wybrany regułą ustaloną z góry. To jedyny z trzech wariantów, który prowadzi do celu „jeden model”, i jest blisko: na cudzym piśmie już dorównuje głosowaniu.
3. **(c) Zostaje tylko do czasu (b)**, albo na stałe, jeśli (b) nie zadziała na telefonie.

### Czy puścić próbę 2 douczania
**Tak, po jednej poprawce zbioru.** Przemawia za nią to, że ma dokładnie to, czego brakowało próbie 1 (druk, poprawne × i ÷, niższe lr, uśrednianie na końcu), a obecna mieszanka bez progu ma o 112 dobrych więcej niż apka na `--full`, więc jest co odzyskać. Przed startem:
- dodać do generatora długie liczby (4–9 cyfr, w tym serie zer), w piśmie i w druku; dziś plan próby 2 ma szkolne liczby najwyżej trzycyfrowe;
- dodać do walidacji osobny sprawdzian serii zer i stopnia pierwiastka, na wzorach spoza wykładu i podręcznika;
- z góry zapisać regułę progu i cel, zanim ktoś obejrzy zbiory zamrożone.

Warunek sukcesu: jeden model z progiem ma na `--full` najwyżej 37 cicho złych, na wykładzie najwyżej 1–2, a na obce-01 i obce-02 nie więcej niż apka.

## Czego nie sprawdziłem (część 4)
- czasu i pamięci na telefonie (iPhone, Android, stary iPad);
- dzisiejszego Texo w zapisie `wagi` poza `--full`, i z progiem zamiast głosowania;
- apki na MathWriting i latexocr tą samą miarą (mieszanka z progiem: 101 / 52, ręczne 26 / 15, druk 51 / 6, bez punktu odniesienia);
- progu wybranego regułą z góry, która by wystarczyła; potrzebny do tego nowy, nieoglądany zbiór;
- czy długie liczby w zbiorze naprawdę naprawią gubione zero;
- wariantu mieszanego: mieszanka z progiem do zdjęć, FormulaNet do PDF.

Dane poza gitem: `~/datasets/scanner-train/mix1/` (wagi, logi, `b3.sh`, `czas.sh`, `porownanie-dwa-modele.md`, `czas-wynik.txt`), wyniki w `output/`.

---

# Etap B, część 5: próba 2, reguły zapisane przed startem (2026-12-20)

Ten rozdział powstał **przed** treningiem i przed obejrzeniem jakiegokolwiek wyniku próby 2. Po obejrzeniu zbiorów zamrożonych reguł nie zmieniamy; jeśli coś nie przejdzie, wynik brzmi „nie przeszło”.

## Cel
Jeden model, który czyta pismo ręczne ogólnie (nie tylko Mateusza), bez pogorszenia druku i cudzego pisma.

## Reguły wyboru
1. **Udział mieszanki** wybiera `blend.py` wyłącznie na walidacji, z siatki 0; 0,1; 0,15; 0,2; 0,25; 0,3; 0,4; 0,5; 0,75; 1.
   - Odpada udział, który na „zera” albo „stopnie” myli się częściej niż baza (w = 0).
   - Z pozostałych liczy się średnia geometryczna CER z czterech zbiorów (pismo, crohme, druk, zdjecia). Wśród udziałów w granicach 5% najlepszego wygrywa najbliższy bazie.
   - Jeśli wyjdzie 0, próba jest nieudana.
2. **Zapis wag** do przeglądarki: wariant `wagi` (część 4), bez ponownego wybierania.
3. **Próg pewności.** Statystyka: średnia geometryczna pewności znaków („średnia znaków”), także bez ponownego wybierania. Próg to większy z dwóch (`pewnosc.mjs --cel=2`):
   - najniższy, przy którym średnia po czterech zbiorach walidacji cicho złych to najwyżej **2%** odczytów dających wynik;
   - najniższy, przy którym to samo zachodzi średnio na „zera” i „stopnie”. Te dwa liczą się osobno, żeby łatwy druk z generatora nie obniżył progu dla pisma.
4. Zbiory zamrożone oglądamy **raz**, z gotowym udziałem i progiem. Liczba 2% pochodzi z próby 1, gdzie wybrałem ją po obejrzeniu `--full`; dla próby 2 jest ustalona z góry.

## Warunki sukcesu (wszystkie naraz)
| zbiór | miara | warunek |
|---|---|---|
| `bench:scanner --full` | cicho złe, jeden model z progiem | ≤ 37 |
| wykład | cicho złe, jeden model z progiem | ≤ 2 |
| obce-01 | cicho złe, jeden model z progiem | ≤ 25 (dzisiejsza apka) |
| obce-02 | cicho złe, jeden model z progiem | ≤ 87 (dzisiejsza apka) |
| arkusz-01 | CER | ≤ 18% |
| obce-01 | CER | ≤ 7,7% |
| MathWriting | CER | ≤ 25,2% |
| latexocr-druk | CER | ≤ 7,0% |

Obok cicho złych zawsze podajemy też „dobre pewne”: próg, który wszystko oznacza „sprawdź”, spełniłby warunki na cicho złe i byłby bezużyteczny.

## Co zmieniło się w zbiorze
Plan 50 000 wzorów, ten sam miks źródeł co w części 3. Udział wzorów z danym układem w %, osobno w piśmie (40 000) i w druku (10 000):

| układ | pismo: było → jest | druk: było → jest |
|---|---|---|
| liczby 4-6 cyfr | 0,5 → 3,4 | 0,1 → 4,2 |
| liczby 7-9 cyfr | 0,3 → 3,1 | 0,0 → 3,8 |
| 4+ zera pod rząd | 0,7 → 2,8 | <0,1 → 3,0 |
| cyfra 3+ razy pod rząd | 1,9 → 2,7 | 0,1 → 1,4 |
| 3+ cyfry po przecinku | 1,4 → 2,0 | 0,2 → 1,1 |
| pierwiastek 3. stopnia | 0,1 → 1,6 | 0,0 → 1,9 |
| pierwiastek 4. stopnia | 0,1 → 1,2 | 0,0 → 1,5 |
| pierwiastek 5.-6. stopnia | <0,1 → 1,0 | 0,0 → 1,5 |
| minus na początku | 0,8 → 3,3 | 0,6 → 4,0 |
| minus po nawiasie | 0,5 → 2,3 | 1,8 → 4,3 |
| potęga ujemna | 2,1 → 3,4 | 7,1 → 8,8 |
| potęga wielocyfrowa | 2,4 → 3,1 | 0,4 → 1,4 |
| potęga ułamkowa | 1,1 → 1,5 | 0,5 → 0,9 |
| log z podstawą | 0,2 → 1,5 | 0,0 → 1,7 |
| lim do -∞ | 0,0 → 0,3 | <0,1 → 0,3 |
| lim jednostronny | <0,1 → 0,4 | <0,1 → 0,4 |
| tg, ctg, arctg | 0,0 → 1,0 | 0,0 → 1,1 |
| sin² itp. | <0,1 → 0,7 | 0,4 → 1,0 |
| funkcje arcus | 0,0 → 0,4 | 0,1 → 0,6 |
| silnia | 0,5 → 1,5 | 0,5 → 1,7 |
| wartość bezwzględna | 2,1 → 3,2 | 3,2 → 4,9 |
| nawias kwadratowy | 1,8 → 2,5 | 6,9 → 7,5 |
| liczba mieszana | 0,2 → 1,5 | 0,3 → 1,9 |
| „=” na końcu | 0,1 → 1,5 | 0,1 → 1,9 |
| dwa znaki „=” | 2,6 → 3,9 | 13,1 → 14,9 |
| pochodna | 2,2 → 3,0 | 5,0 → 6,0 |
| km/h | 0,0 → 0,5 | 0,0 → 0,6 |
| ułamek w ułamku | 2,6 → 2,7 | 0,2 → 0,4 |
| ułamek pod pierwiastkiem | 1,5 → 1,6 | 0,4 → 0,6 |
| pierwiastek w ułamku | 1,5 → 1,7 | 0,5 → 0,9 |
| symbol Newtona | 0,0 → 0,3 | <0,1 → 0,5 |
| znak × | 8,4 → 7,5 | 10,5 → 9,0 |
| znak ÷ | 5,2 → 4,4 | 7,1 → 5,7 |
| jednostki | 6,3 → 5,5 | 8,5 → 7,1 |

- **Liczby 4–9 cyfr:** serie zer (`3000`, `1250000`), zera w środku (`100005`), powtórzone cyfry (`4777712`), długie ułamki dziesiętne; część z odstępami co trzy cyfry (`1 000 000`), bo tak pisze polska szkoła. W poprzednim planie linijki szkolne nie miały żadnej.
- **Luki znalezione przy przeglądzie** (tłumacz apki to czyta, a linijki szkolne nie miały wcale): stopnie pierwiastka, minus na początku i po nawiasie, potęgi ujemne, ułamkowe, wielocyfrowe i typu `x^{n+1}`, `log` z podstawą, `tg`/`ctg`/`arctg` i `arcsin`, `sin²`, `lim` do −∞ i jednostronny, silnia, wartość bezwzględna, nawias kwadratowy, liczba mieszana, suma z granicami, symbol Newtona, „=” na końcu, dwa znaki „=”, pochodna, km/h, ułamki piętrowe w druku.
- **Nawias rośnie z ułamkiem**; wcześniej był zawsze niski. Za szerokie „0” z MathWriting (co trzecie było szersze niż wysokie) są ściśnięte do zwykłych proporcji.
- **`tg` i `ctg`** mają w etykiecie zapis bazy (`\operatorname { c t g }`), bo z samych liter tłumacz apki nie składa funkcji `ctg3x` ani `arctg x`.
- **Linijki dłuższe niż 40 znaków** odpadają już w planie. Wcześniej wchodziły do planu, a obrazu potem nie było, więc szkolnych wychodziło mniej, niż pokazywał plan.
- **Obce-02 jest teraz na liście kontroli wycieku.** Wcześniej go tam nie było.
- **Zepsute znaki wyłapane na obejrzanych próbkach:** kropka mnożenia narysowana jak kreseczka rozciągała się na cały obraz (wzór był wtedy samą kreską), a 10 wycinków pisma Mateusza miało resztki kratki albo „(” w folderze „=”. Oba błędy były już w próbie 1.
- `symbol_gaps()` ma osobne minimum dla każdego z tych układów w piśmie i w druku; gdy któregoś brakuje, budowa staje.

## Nowe kolumny walidacji
- **zera:** 120 linijek z długą liczbą (pół pismo, pół druk); % obrazów, w których długa liczba jest odczytana źle.
- **stopnie:** 168 wzorów, w tym 48 prawdziwych z MathWriting valid; % obrazów ze złym stopniem pierwiastka.
- Próbki znaków pisma i ziarna są odłożone tylko dla walidacji, a wzory rozłączne z treningiem, zbiorami zamrożonymi, wykładem i podręcznikiem.
- Punkt odniesienia: baza 57,5 / 49,4, mieszanka z próby 1 47,5 / 39,3 (zera / stopnie, % złych).
- Baza gubi zero nawet w czystym druku (`1000000` → `100000`), więc ta wada nie powstała dopiero w próbie 1.

## Próba techniczna i czas
Próba 2 **nie została jeszcze uruchomiona** (decyzja Mateusza: następny dzień). Polecenie startu: `scripts/scanner-train/README.md`.

Na 2000 obrazów w osobnym katalogu przeszły: walidacja, budowa, 125 kroków treningu, pauza w kroku 41, wznowienie, zapis i ocena z uśrednianiem. Czas całej próby przeliczony z tego pomiaru (tryb łagodny, Mac na ładowarce):

| etap | pomiar | 50 000 obrazów |
|---|---|---|
| nowe zbiory walidacji i plan | ok. 1 min | ok. 1 min |
| budowa | 11,6 obrazu/s | ok. 72 min |
| trening, 3125 kroków | 0,78 kroku/s | ok. 67 min |
| walidacja w trakcie, 8 razy | ok. 24 s | ok. 3 min |
| ocena | ok. 5,5 min | ok. 5,5 min |
| **razem** | | **ok. 2,5 h** |

Miejsce na dysku: ok. 1,2 GB na zbiór i 0,4 GB na przebieg. `start.sh ocena` przeszła też raz przez pięć zbiorów zamrożonych, ale na modelu do wyrzucenia; niczego na tej podstawie nie zmieniałem.

## Czego zbiór nadal nie ma
- **Litr, sekunda i gram po liczbie:** `l`, `s`, `g` wyglądają w piśmie jak 1, 5, 9; pominięte celowo.
- **Układy równań z klamrą i macierze:** w etykietach 0; tłumacz skanera i tak je odrzuca.
- **Stopnie kątowe (°) i ±** są tylko z MathWriting i latex-ocr (poniżej 1% w piśmie); tłumacz oznacza je jako niepewne.
- **Prawdziwe pismo innych osób na zdjęciach:** nadal brak także w walidacji.

## Zastrzeżenie o podręczniku
107 ze 114 wzorów walidacji „zdjecia” to wzory, na których mierzy też `bench:scanner-doc` (podręcznik). Wynik próby 2 na podręczniku nie będzie więc niezależnym sprawdzianem; dlatego nie ma go w warunkach sukcesu.

---

# Etap B, część 6: gotowe modele, uśrednianie i kilka modeli obok siebie (2026-12-21)

**Pytanie:** czy jest gotowy model albo mieszanka lepsza od dzisiejszej apki na piśmie Mateusza, bez straty na cudzych zdjęciach i druku?

**Odpowiedź:** gotowego modelu ani mieszanki wag, która to spełnia, nie znalazłem. Najbliżej jest układ **próba 2 czyta pierwsza, a FormulaNet tylko wtedy, gdy próba 2 jest niepewna**. Na piśmie Mateusza daje 84 dobre pewne odczyty zamiast 21 (na 360). Na cudzych zdjęciach i druku nie wykazałem straty, ale na obce-02 wynik jest na granicy (403 zamiast 425, p = 0,059). To kandydat do pomiaru w aplikacji, nie do wydania.

Kod aplikacji bez zmian, bez treningu. Pierwotny pomiar próby 2 w aplikacji został przerwany w trakcie decyzją koordynatora, więc jej warunki z części 5 są sprawdzone tylko częściowo (niżej).

## Jak mierzyłem
- Sam odczyt modelu na idealnej ramce, ta sama miara co ocena próby 2: CER i wzory bez błędu znaku. Przedziały 95% z losowania całych wzorów, bo na arkuszu każdy wzór ma trzy zdjęcia.
- Obraz przygotowany jak w aplikacji (wybielenie tła); osobno sprawdziłem przygotowanie bez wybielania.
- Udział wag, progi i skład układów wybrałem tylko na walidacji, z regułą zapisaną wcześniej. Zbiory zamrożone policzyłem dopiero potem.

## Gotowe modele
CER w % / wzory bez błędu w %:

| zbiór (liczba) | baza Texo | mieszanka 0,15 | próba 2 (0,5) | TeXlet int8 | handwriter v5 |
|---|---|---|---|---|---|
| arkusz-01-ramki (360) | 21,5 / 12 | 11,3 / 31 | 6,7 / 51 | 26,6 / 9 | 58,7 / 8 |
| obce-01 (400) | 6,6 / 59 | 6,8 / 58 | 9,6 / 50 | 6,9 / 59 | 30,3 / 26 |
| obce-02 (1000) | 8,2 / 57 | 7,4 / 55 | 12,3 / 48 | 8,5 / 56 | 34,7 / 24 |
| MathWriting-test (1000) | 22,1 / 15 | 16,5 / 25 | 12,9 / 34 | 18,9 / 21 | 6,7 / 62 |
| latexocr-ręczne (300) | 21,8 / 9 | 12,8 / 16 | 12,0 / 19 | 18,1 / 9 | 10,6 / 24 |
| latexocr-druk (300) | 5,1 / 60 | 3,6 / 66 | 3,7 / 67 | 6,0 / 59 | 25,5 / 6 |
| zera (120): CER; zła długa liczba | 48,8; 58 | 28,9; 48 | 15,8; 39 | 48,0; 57 | 31,1; 46 |
| stopnie (168): CER; zły stopień | 25,5; 49 | 16,0; 39 | 9,1; 19 | 44,9; 56 | 29,6; 38 |

- **TeXlet:** na piśmie Mateusza gorszy od bazy (CER +5,1 pp [+3,0; +7,3]), na cudzych zdjęciach bez wykazanej różnicy.
- **handwriter:** najlepszy na MathWriting, czyli na danych, na których się uczył. Na zdjęciach i druku dużo gorszy od bazy (arkusz +37,2 pp [+30,2; +45,1]).
- **Próba 2:** duży zysk na piśmie Mateusza (−14,8 pp [−17,3; −12,4]), ale strata na cudzych zdjęciach potwierdza się na drugim zbiorze: obce-01 +2,9 [+1,9; +4,1], obce-02 +4,1 [+0,9; +7,8].
- **Mieszanka 0,15:** zysk na arkuszu (−10,2 [−12,3; −8,1]), a CER na cudzych zdjęciach bez wykazanej różnicy. Na obce-02 ma jednak o ok. 2 pp mniej wzorów bez błędu po zrównaniu zapisu [−4,1; −0,1].
- **Bez wybielania tła** baza czyta cudze zdjęcia lepiej (obce-01 6,6 → 5,6, obce-02 8,2 → 6,0), a arkusz gorzej (21,5 → 24,9). To trop do osobnego sprawdzenia, nie gotowa poprawka.

### Warunki próby 2 z części 5
| warunek | wynik |
|---|---|
| arkusz-01, CER ≤ 18% | 6,7: spełniony |
| obce-01, CER ≤ 7,7% | 9,6: **niespełniony** |
| MathWriting, CER ≤ 25,2% | 12,9: spełniony |
| latexocr-druk, CER ≤ 7,0% | 3,7: spełniony |
| cicho złe na obce-01 ≤ 25 i obce-02 ≤ 87, jeden model z progiem | 12 i 48, ale liczone poza aplikacją |
| cicho złe w `--full` ≤ 37 i na wykładzie ≤ 2 | niezmierzone |

Warunki miały być spełnione wszystkie naraz, więc **próba 2 jako jedyny model nie przeszła**.

## TexTeller 3 jako sufit
298 mln parametrów, plik 1,19 GB; po zapisie int8 ok. 300 MB (szacunek z liczby parametrów, nie eksportowałem). Na procesorze Maca ok. 1,6 s na wzór wobec 0,14 s dla Texo. Nie nadaje się na telefon. Zmierzony na 100 losowych zdjęciach z każdego zbioru:

| zbiór (100) | baza | 0,15 | próba 2 | TexTeller 3 |
|---|---|---|---|---|
| arkusz-01-ramki | 22,0 / 12 | 10,2 / 25 | 6,7 / 47 | 4,4 / 55 |
| obce-01 | 6,2 / 57 | 6,9 / 58 | 9,3 / 49 | 1,9 / 89 (bez wybielania 0,1 / 99) |

- **Arkusz:** model kilkanaście razy większy od naszego nie jest tu wyraźnie lepszy od próby 2 (CER −2,4 pp [−5,2; +0,1]). Próba 2 uczyła się jednak na znakach pisma Mateusza, a TexTeller nie.
- **Obce-01 nie jest uczciwym sufitem.** 99% i wierne powtórzenie pomyłek z etykiet, np. `m²+1=2m=1`, wskazuje, że TexTeller prawdopodobnie widział te zdjęcia w treningu. Dowodu z opisu danych nie mam.

## Uśrednianie wag z handwriterem
Handwriter ma tę samą budowę i słownik co Texo. TeXlet ma inny słownik, więc go nie uśredniałem.
- **Baza + handwriter:** walidacja wybrała 0,15. Wobec bazy arkusz zyskuje 2,7 pp [−4,7; −0,8], ale obce-02 traci 2,5 pp [+0,2; +5,8]. Od naszej mieszanki 0,15 jest gorsza na arkuszu (+7,5 [+5,6; +9,5]), obce-02 (+3,3 [+0,3; +7,1]) i druku (+0,8 [+0,4; +1,3]).
- **Próba 2 + handwriter:** walidacja wybrała udział 0, czyli handwriter nic nie wnosi.

## Kilka modeli obok siebie
Policzone z gotowych odczytów. Warunek na walidacji: cicho złe najwyżej 2% osobno na czterech zbiorach i osobno na „zera” + „stopnie”; spośród spełniających wygrywa najwięcej dobrych pewnych. Dobre pewne / cicho złe:

| zbiór | apka dziś | próba 2 z progiem | próba 2, FormulaNet gdy niepewna | próba 2 + 0,15 zgodne, z progiem | 0,15 z progiem |
|---|---|---|---|---|---|
| arkusz-01-ramki (360) | 21 / 28 | 91 / 17 | **84 / 18** | 79 / 11 | 35 / 15 |
| obce-01 (400) | 166 / 25 | 131 / 12 | **164 / 23** | 130 / 8 | 150 / 13 |
| obce-02 (1000) | 425 / 87 | 312 / 48 | **403 / 69** | 301 / 32 | 355 / 31 |
| MathWriting (1000) | 45 / 44 | 138 / 35 | **130 / 32** | 121 / 22 | 77 / 16 |
| latexocr-ręczne (300) | 8 / 12 | 22 / 8 | **19 / 9** | 21 / 7 | 14 / 4 |
| latexocr-druk (300) | 52 / 5 | 53 / 1 | **53 / 1** | 53 / 0 | 48 / 0 |
| pobranie modeli, MB | 70 | 18 | 70 | 35 | 18 |
| próg | – | 0,9782 | 0,9860 | 0,9782 | 0,9866 |

- **Próba 2 + FormulaNet przy niepewności.** FormulaNet rusza przy 34% wzorów walidacji, 49–58% zdjęć i pisma z arkusza, obce i MathWriting, 36% latexocr-ręcznych i 4% druku.
  - Arkusz: 63 dobre pewne przybyły, 0 ubyło (p = 2·10⁻¹⁹).
  - obce-01: 20 przybyło, 22 ubyły (p = 0,88). obce-02: 51 przybyło, 73 ubyły (p = 0,059). Brak wykazanej straty nie dowodzi, że jej nie ma.
  - Cicho złych jest mniej na każdym zbiorze, ale na żadnym osobno nie jest to pewne statystycznie.
- **Próba 2 sama z progiem** wygrała na walidacji i jest najmniejsza, ale na cudzych zdjęciach traci dużo dobrych pewnych (obce-02: 312 zamiast 425, p = 3·10⁻¹⁴). Walidacja tej straty nie pokazała, bo ma za mało cudzych zdjęć.
- **Handwriter i TeXlet w składzie:** najlepszy skład z nimi (0,15, a handwriter gdy niepewna) dał na walidacji 14,5% dobrych pewnych. Próba 2 z FormulaNet dała 17,7%, a sama próba 2 18,3%.
- **Pokazanie dwóch odczytów do wyboru:** próba 2 i FormulaNet nie zgadzają się na arkuszu w 87% wzorów i wtedy w 50% dobry jest jeden z dwóch. Na obce-01 to 46% i 41%, na obce-02 48% i 48%.
- **Czas na Macu** (4 wątki / 1 wątek, szacunek z czasów pojedynczych modeli): apka dziś 613 / 1926 ms. Próba 2 z FormulaNet przy niepewności 203 / 662 ms, gdy drugi rusza w 34% wzorów, i ok. 240 ms (4 wątki) przy 55%. Czasu na telefonie nie mierzyłem.

### Dokładna reguła: próba 2, a FormulaNet gdy niepewna (próg 0,9860)
**Pewność** to średnia geometryczna prawdopodobieństw kolejnych znaków odczytu próby 2, razem ze znakiem końca (ta sama „średnia znaków” co w `pewnosc.mjs`). „Tłumacz” to `latexToExpr` z aplikacji, a „zgodne” znaczy, że `sameRead` uznaje oba wyrażenia za ten sam odczyt.

Najpierw zawsze czyta próba 2:

| odczyt próby 2 | FormulaNet | co widzi użytkownik |
|---|---|---|
| tłumacz daje wyrażenie bez zastrzeżeń, pewność ≥ 0,9860 | nie rusza | odczyt próby 2, pewny |
| tłumacz daje wyrażenie bez zastrzeżeń, pewność < 0,9860 | rusza | odczyt próby 2; pewny tylko wtedy, gdy FormulaNet jest zgodny i sam nie jest niepewny, inaczej „sprawdź” |
| tłumacz daje wyrażenie, ale oznacza je jako niepewne | nie rusza | odczyt próby 2, „sprawdź” |
| tłumacz nie daje wyrażenia | rusza | odczyt FormulaNet, zawsze „sprawdź”; gdy i on nic nie da, brak wyniku |

Przy niezgodzie pokazujemy więc odczyt próby 2, nie FormulaNet.

**Próg 0,9860 jest tymczasowy.** Wybrałem go na walidacji, na obrazach z dzisiejszym usuwaniem kratki. Po poprawie kratki zmienią się obrazy, odczyty i pewności, więc próg trzeba **wybrać od nowa na walidacji** (najniższy, przy którym cicho złych jest najwyżej 2% średnio na pismo, crohme, druk i zdjecia oraz osobno średnio na „zera” i „stopnie”), a dopiero potem mierzyć zbiory zamrożone. Tej samej poprawki wymaga kolumna „apka dziś”.

## WindyVerse: cudze pismo do walidacji
Obejrzałem 20 losowych stron (478 wycinków, 465 różnych wzorów).
- To prawdziwe pismo wielu uczniów, ale **skany formularza, nie zdjęcia z telefonu**. Kto pisał, nie podano.
- Etykietę trzeba brać z kodu QR na stronie, nie z nazwy pliku. Wycinanie i dopasowanie zadziałało na 20 z 20 stron.
- Treść: ułamki 78%, pierwiastki 42%. Znaków mnożenia i dzielenia, sin, log i lim nie ma. Piszący mylą się w ok. 2% wzorów (oszacowane okiem).
- CER: baza 8,3; 0,15 7,5; próba 2 8,9; TeXlet 8,8; handwriter 8,9. Dla mieszanki 0,15 i próby 2 różnica do bazy jest w granicach błędu.
- Wniosek: może uzupełnić walidację o cudze pismo z ułamkami i pierwiastkami. Nie zastąpi cudzych **zdjęć**, a właśnie na nich próba 2 traci.

## Licencje
- **TeXlet:** AGPL-3.0. Repozytorium kodu na GitHubie zwraca 404, więc kodu nie przejrzałem; wczytałem tylko wagi ONNX własnym kodem.
- **handwriter:** AGPL-3.0 i CC BY-NC-SA 4.0, tylko użytek niekomercyjny.
- **TexTeller:** Apache-2.0.

## Rekomendacja
1. Nie wdrażać ani nie uśredniać TeXletu i handwritera.
2. **Kolejność (decyzja Mateusza, 2026-12-21):** najpierw poprawa usuwania kratki, w osobnym zadaniu. Dopiero po niej nowy próg z walidacji i pomiar w aplikacji jednego układu: próba 2, a FormulaNet gdy niepewna. Przed wydaniem potrzebne: `--full`, wykład, podręcznik i czas na iPhonie.
3. Ten układ nie spełnia celu „jeden model”, ale Texo w dzisiejszej postaci z niego znika, a drugi model przestaje ruszać za każdym razem.
4. Przed kolejnym douczaniem dodać do walidacji więcej cudzych zdjęć.

## Czego nie sprawdziłem (część 6)
- **Prawdziwego toru aplikacji** dla próby 2, TeXletu i handwritera: przeglądarki, ponowień odczytu i odcinania etykiet zadań. Liczby FormulaNet i kolumna „apka dziś” pochodzą z pełnego toru aplikacji, a pozostałe modele czytały raz w PyTorch. Układy mogą więc wypaść w aplikacji inaczej.
- `--full`, wykładu (gubione zera), podręcznika, ramki po stuknięciu i telefonu.
- Czy TexTeller widział zdjęcia, z których są obce-01 i obce-02 (HME100K, część testowa). Autor TeXletu podaje, że uczył go na części treningowej HME100K, a o testowej nie pisze; tego też nie sprawdziłem niezależnie.
