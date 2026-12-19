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
blok, okno rosło do całej strony. Zmiany: kontrast lokalny i okruchy tylko na kratce (okresowość albo cienkie blade piony;
zdjęcie książki i ekranu bez cięcia), usuwanie długich krawędzi, podpowiedzi dzielone do linijki. Pomiar samych ramek: `bench:scanner-doc -- --name=arkusz-01 --frames` (trafienie = ramka obejmuje rdzeń
ręcznej ramki ≥ 95%, IoU ≥ 0,5, żadna inna ręczna ramka nie jest objęta w ≥ 30%).

| arkusz-01, 360 | v1.09.72 | v1.09.73 |
|---|---|---|
| stuknięcie trafia | 115 (32%) | 308 (86%) |
| k1 / k2 / k3 | 72 / 13 / 30 | 111 / 99 / 98 |
| kilka linijek | 239 | 48 |
| podpowiedź trafia | 23 | 192 |

Zostaje: linijki lekko pochylone bez pustego wiersza między nimi (część z 48), stuknięcie w pustą kratkę bywa ramką na cień
albo brzeg kartki zamiast „brak wzoru”. Wyprostowanie pochylenia (+3 pp) wycofane: psuło klatkę 47 (zdjęcie ekranu).

Pełny odczyt po stuknięciu (`bench:scanner-doc -- --name=arkusz-01`, `score.mjs --stage=tap`, bez głosowania):

| arkusz-01, 360 | v1.09.72 | v1.09.73 |
|---|---|---|
| odczyt się nie udał (brak ramki albo błąd) | 238 (66%) | 50 (14%) |
| – w tym przy ramce na jeden wzór (błąd modelu) | — | 21 |
| odczyt bez błędu znaku | 5 | 26 |
| CER stuknięcia | 791% | 83% |
| cicho złe | — | 154 |

Inne zbiory bez zmian: wykład (PDF) 96/140 dobrych i cicho złe 1, przed i po; podręcznik (zdjęcia druku) 129/350 i 28, przed i po.
