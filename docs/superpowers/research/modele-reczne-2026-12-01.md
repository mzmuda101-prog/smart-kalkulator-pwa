# Lekkie modele pisma ręcznego (HMER offline) — pomiar (2026-12-01)

Cel: sprawdzić, czy istniejący lekki model ONNX (do uruchomienia w 100 % offline w przeglądarce na telefonie) daje realny skok jakości na piśmie ręcznym (szczególnie w zeszycie Mateusza) przy rozsądnej wadze (MB), czasie i czystej licencji — zanim zmienimy cokolwiek w kodzie aplikacji.

## 1. Przegląd kandydatów

Sprawdzone repozytoria na Hugging Face:
- **PP-FormulaNet-S** *(obecny model w apce, `models/formulanet-s/`)* — Apache-2.0, 56,2 MiB raw / **35,7 MiB `.gz`** (int8).
- **PP-FormulaNet_plus-S** (`PaddlePaddle/PP-FormulaNet_plus-S`) — Apache-2.0, 318 MB FP32 (eksport `paddle2onnx`), ta sama rodzina co obecny model.
- **Pix2Text MFR 1.5** (`breezedeus/pix2text-mfr-1.5`) — **MIT**, gotowy ONNX (DeiT + TrOCR): 114 MiB FP32 → **33,1 MiB raw / 25,2 MiB `.gz`** po `quantize_dynamic` int8.
- **Texo** (`alephpi/FormulaNet`) — **AGPL-3.0**, douczony `PP-FormulaNet-S` na `UniMER-Train` (tylko 2 warstwy dekodera z KV-cache): 76,4 MiB FP32 → **38,0 MiB raw / 31,7 MiB `.gz`** po int8 (sam enkoder spadł z 51,7 do 13,2 MiB; dekoder `merged` ma podgrafy `If`, stąd został przy 24,8 MiB).
- **Odrzucone jako za ciężkie na telefon offline:** `UniMERNet-tiny` (410 MB PyTorch), `PP-FormulaNet_plus-M` (588 MB), `fhswf/TrOCR_Math_handwritten` (2,3 GB), `Azu/trocr-handwritten-math` (235 MB, brak licencji i ONNX).

## 2. Zestawy pomiarowe
1. **HME100K (próbka 100 zdjęć)** — `VLM-Perception/HME100k-400` (pierwsze 100 realnych zdjęć pisma ręcznego z telefonów, kratka/linie, krótkie i średnie równania szkolne). Metryki: `exact` (identyczna sekwencja tokenów LaTeX po normalizacji spacji i aliasów `\rarr`/`\infin`/`\to`/`\left`/`\right`), `<=2 tok` (co najwyżej 2 różniące się tokeny), `token-sim` (średnie podobieństwo 1 − Levenshtein/max_len).
2. **Zeszyt Mateusza (`test/fixtures-local/zeszyt-mateusza/crops/`, 16 zadań)** — długie granice ze studiów (`1a..4f`, po 35–60 tokenów, kremowy papier w kropki, polskie pismo z przekreśloną `7` i otwartą `4`), oceniane prawdziwym `scripts/formula-onnx/score.js` oraz podobieństwem tokenów (`token-sim`). Zastosowano nasze czyszczenie tła i kropek z v1.06.33 (`whitenBackground` + `cleanPaper`).
3. **Czysty druk (`zestaw-listopad-2026.pdf`, 69 granic)** — wycinki z `crop.py` + `trim.py` (bez ponownego odczytu i poduszki workera, żeby porównać same modele 1:1; dla Pix2Text i Texo ujednolicono dialekt `\underset{…}{\operatorname*{lim}}` → `\lim_{…}`, `\cfrac` → `\frac`, `\rarr` → `\rightarrow`, `\infin` → `\infty`).

## 3. Wyniki

| Model | Licencja | Rozmiar raw / `.gz` | Mediana czasu (CPU) | HME100K (100): exact / ≤2 tok / sim | Zeszyt Mateusza (16, clean): ok / cicho złe / sim (≥80 %) | Druk listopad (69, trim): ok / cicho złe |
|---|---|---:|---:|---:|---:|---:|
| **PP-FormulaNet-S** (obecny, int8) | Apache-2.0 | 56,2 / **35,7 MiB** | 85–112 ms | 59 / 82 / 90,2 % | 0 / 2 / 54,3 % (1/16) | 56 / 0 *(w apce z retry: **69/69**)* |
| **PP-FormulaNet_plus-S** (FP32) | Apache-2.0 | 318 MB *(~60 int8)* | 84–152 ms | 53 / 82 / 89,6 % | 0 / 4 / 54,5 % (3/16) | 45 / 1 |
| **Pix2Text MFR 1.5** (FP32) | MIT | 114 / 105 MiB | 260–570 ms | 60 / 81 / 89,5 % | 1 / 3 / 66,5 % (4/16) | 36* / 2 *(przed trim)* |
| **Pix2Text MFR 1.5** (int8) | MIT | 33,1 / **25,2 MiB** | 100–271 ms | 59 / 79 / 89,2 % | 0 / 3 / 63,4 % (3/16) | 47 / 0 |
| **Texo / FormulaNet** (FP32) | **AGPL-3.0** | 76,4 / 70,9 MiB | **71–83 ms** | **68** / 86 / 93,4 % | **3** / 3 / **75,4 %** (**8/16**) | **64** / 1 |
| **Texo / FormulaNet** (int8) | **AGPL-3.0** | 38,0 / **31,7 MiB** | 78–105 ms | **67** / **87** / **93,9 %** | **3** / 6 / **75,4 %** (7/16) | 58 / 4 *(Conv `quantize_dynamic`)* |

Dodatkowe sprawdzenia:
- **Wpływ naszego filtra z v1.06.33 (`whitenBackground + cleanPaper`) na pismo ręczne:**
  - Zeszyt Mateusza (papier w kropki) + Texo FP32: **1/16 (8 cicho złych, sim 61,5 %) → 3/16 (3 cicho złe, sim 75,4 %)**. Wyraźny zysk.
  - HME100K (100 szumiących zdjęć z telefonów): Texo int8 **67/100 → 67/100** (bez straty), PP-FormulaNet-S `59 → 55/100` (drobny spadek na bardzo niskorozdzielczych JPEG-ach).
- **Preprocesing Pix2Text MFR 1.5:** rozciągnięcie 384×384 (domyślne dla TrOCR) daje lepszą strukturę na większości zadań niż kwadratowy padding (oba trafiły max 1/16: `1c`), ale przy 8:1 ściska poziomo długie granice.
- **Kwantyzacja int8 Texo:** `quantize_dynamic` na warstwach `Conv` nie psuje HME100K (`68 → 67/100`), ale na druku zwiększa cicho złe (`1 → 4`) — przy ewentualnym wdrożeniu trzeba użyć `convq.py` (per-channel DequantizeLinear) tak jak w `PP-FormulaNet-S`.

## 4. Dlaczego wszystkie lekkie modele trafiają tylko 0–3/16 w zeszycie Mateusza?
1. **Długość zadań:** zadania z zeszytu mają po 40–60 tokenów. Przy skuteczności 94 % na pojedynczy token prawdopodobieństwo bezbłędnego odczytu całego wzoru to $0{,}94^{50} \approx 4{,}5\%$ (dla krótkich 10-tokenowych równań z HME100K: $0{,}94^{10} \approx 54\%$, w praktyce 67–68 %).
2. **Polski/europejski styl pisma:** przekreślona `7` (systematycznie czytana jako `4` lub `t`), otwarta `4` (czytana jako `h`/`n`), `1` z daszkiem i odręczne `\lim_{n\to\infty}` prawie nie występują w azjatyckich i amerykańskich zbiorach HME100K / UniMER.

## 5. Wnioski i decyzja („nie dokładamy gotowego modelu teraz”)
- **Pix2Text MFR 1.5 (MIT):** **NIE** — na HME100K nie wyprzedza naszego obecnego `PP-FormulaNet-S` (59/100 vs 59/100), jest 2–3× wolniejszy, gorszy na druku (47/69) i w zeszycie Mateusza daje 0/16 po int8.
- **PP-FormulaNet_plus-S (Apache-2.0):** **NIE** — słabszy od obecnego `PP-FormulaNet-S` na każdym z trzech zbiorów (53/100 HME, 0/16 zeszyt, 45/69 druk).
- **Texo (`alephpi/FormulaNet`):** technicznie wyraźnie najlepszy lekki model (68/100 HME, 75,4 % sim i 3/16 w zeszycie, 64/69 druk, 81 ms), ale:
  1. ma licencję **AGPL-3.0** (silny copyleft — wymagałaby otwarcia kodu aplikacji na AGPL-3.0),
  2. i tak trafia w całości tylko 3/16 długich granic z polskiego zeszytu (często z 1–3 pomyłkami w cyfrach, czyli wymaga poprawiania w polu).

**Realne kierunki na pismo ręczne (do wyboru przez Mateusza):**
1. **Zostać na razie przy obecnym `PP-FormulaNet-S` (Apache-2.0)** — bez dokładania 30 MB słabego lub licencyjnie problematycznego modelu — i przejść do następnych usprawnień skanera (najpierw dociągnięcie ramki po „Zrób”).
2. **Własne douczenie `PP-FormulaNet-S` (Apache-2.0)** na HME100K + MathWriting + polskich/europejskich próbkach pisma (dokładnie tak powstało Texo, tylko bez AGPL-3.0 i z polskimi `7`, `4`, `1` oraz `\lim`). Wymaga krótkiego treningu na GPU (np. Colab/RunPod).
3. **W przyszłości: opcjonalny tryb serwerowy (wyłącznie opt-in za wyraźną zgodą użytkownika)** dla trudnego pisma ręcznego (duży model VLM/HMER), przy zachowaniu 100 % offline jako domyślnego trybu aplikacji.

## 6. Pomysł Mateusza: dekodowanie z sensem matematycznym (triki kontekstowe przy odczycie)

Zamiast ślepo brać pojedynczy najbardziej prawdopodobny znak z modelu (greedy decoding), można na etapie dekodowania i wyboru kandydata wykorzystać fakt, że **czytamy matematykę, a nie dowolne zdania**:

1. **Wycinanie bezsensownych tokenów (maskowanie słownika i składni):**
   - Zablokowanie w dekoderze egzotycznych lub niematematycznych tokenów LaTeX-a, których w szkolnych i studenckich zadaniach po prostu nie ma (np. rzadkie fonty literackie, znaki nieliczone przez kalkulator).
   - Pilnowanie poprawnej składni LaTeX-a już w trakcie generowania: domykanie nawiasów i klamer, brak urwanych `\frac{a}` bez mianownika, brak nielogicznych złożeń operatorów (np. `+*`, `==`).
2. **Kilka najlepszych kandydatów (beam search, np. top 3–5) + ocena naszym parserem:**
   - Zamiast jednego ciągu model oddaje kilka najbardziej prawdopodobnych wersji odczytu (już wcześniejszy test pewności pokazał, że przy zjedzonej cyfrze w `9n` drugim kandydatem modelu była dokładnie brakująca cyfra).
   - Odrzucenie lub obniżenie oceny kandydatom, których nasz własny parser (`latex-to-expr` / `smart-parser`) w ogóle nie potrafi złożyć w sensowne wyrażenie matematyczne.
3. **Kontekst matematyczny dla mylonych par znaków:**
   - **Spójność zmiennej w wyrażeniu:** jeśli reszta wzoru to granica po `n` (`\lim_{n\to\infty}`) albo wielomian ze zmienną `x`, a w jednym miejscu model waha się blisko 50/50 między `n` a `h`/`\eta` (albo `x` a `×`/`\chi`), kontekst przechyla szalę na zmienną pasującą do reszty wzoru.
   - **Kontekst cyfra vs litera / funkcja:** w typowych parach mylonych w piśmie ręcznym (`l`/`1`, `O`/`0`, `S`/`5`, `z`/`2`, `t`/`+`, `x`/`×`) kontekst sąsiednich znaków mówi bardzo dużo (np. `sin(x)` zamiast `5in(x)` albo `s1n(x)`, `20` zamiast `2O`, wykładnik `n+1` zamiast `n t 1`).

**Bezpieczniki (żeby „triki” pomagały, a nie psuły odczytów):**
- **Interwencja wyłącznie przy wahaniu modelu** (mała różnica prawdopodobieństw między 1. a 2. kandydatem) — nigdy wbrew bardzo pewnej decyzji sieci, żeby nie „dopowiadać” zmyślonej matematyki.
- **Szacunek dla wzorów wielozmiennych i fizycznych** (`2x + 3y = 10`, `a^2 + b^2 = c^2`, `F = m \cdot a`) — spójność zmiennej to lekki bonus w ocenie kandydatów, nie twardy zakaz drugiej litery.
- **Twarda bramka pomiarowa:** każda reguła/maska musi realnie podnosić wynik na `zeszyt-mateusza` i `HME100K`, przy **0 regresjach** (i 0 nowych „cicho złych”) na druku `zestaw-listopad`.

## 7. Pomiar 2026-12-04: OpenCV, Top-2 dekodowanie z sensem i MinerU (decyzja: nie łatać wokół obecnego modelu)

Sprawdzono na `PP-FormulaNet-S` (`model_scores.onnx` przez `addscores.py`) oraz na `MinerU` (skill `mineru` v3.3.1, Agent API):

1. **MinerU (chmurowy Agent API i lokalny open-source):**
   - Na pojedynczym wycinku odręcznym (`zeszyt-mateusza/crops/1a.png`): wynik **pusty (0 B)** — MinerU szuka układu całej strony dokumentu.
   - Na pełnej stronie PDF z zeszytu (`00_C_w_03.11.26..pdf`, `--ocr` także z `--lang latin`): nieczytelna sieczka — model strojony pod drukowane artykuły/PDF-y, nie polskie pismo odręczne.
   - Lokalny tryb offline open-source MinerU (VLM `MinerU2.5-Pro` 1,2B, licencja oparta na Apache-2.0) wymaga Pythona / GPU / `llama.cpp` (~1–2,5 GB wag) — za ciężki dla przeglądarkowej PWA; `--engine local` w samym skillu to tylko `pymupdf4llm` dla PDF-ów z warstwą tekstową (bez OCR). Przydatny wyłącznie jako lokalne narzędzie pomocnicze do wyciągania wzorów z **drukowanych PDF-ów**.

2. **OpenCV preprocessing (15 wariantów na `zeszyt-mateusza`, 16 zadań):**
   - Biały margines (`pad_white > 0`) mocno psuje wynik (`expr_sim 19,8% → 4,5%`), bo `PP-FormulaNet-S` uczony był na ciasnym przycięciu z czarnym dopełnieniem do 384×384.
   - Z `pad=0` najlepszy filtr: `erode_light` (35 % erozji 2×2 lekko pogrubiającej cienki długopis) podniósł `parse_ok 5/16 → 6/16` (`expr_sim 19,8%`, **`exact 0/16`**), ale na bramce druku `zestaw-listopad` (69 zadań, 1 odczyt) dał `56/69` od razu + 1 niepewny dobry (0 cicho złych) wobec `57/69` dla `raw`. Zysk za mały na zmianę produkcyjnego pipeline'u.

3. **Top-2 wahania (`scores`/`alt`) + ocena parserem `latex-to-expr`:**
   - Na `zeszyt-mateusza`: `parse_ok 6/16 → 7/16`, `expr_sim 19,8% → 26,3%` (odzyskało `n^4` w `1b`, naprawiło `n→00 → n→∞` w `1c`, usunęło błąd nawiasów w `4a`), **ale `exact` dalej `0/16`**.
   - Na druku `zestaw-listopad`: `57/69` bez zmian (**0 regresji, 0 cicho złych, +0 nowych trafień**).

4. **Przyczyna sufitu i decyzja strategiczna (do pamiętania w kolejnych sesjach):**
   - W 7/16 zadaniach z zeszytu `PP-FormulaNet-S` myli pierwszy token `@4` (`\sin` zamiast `\lim`, np. `2c`: `'sin'(0.28)` vs `'lim'(0.15)`), po czym autoregresyjny dekoder halucynuje `\sin \cos \alpha \pi` do końca wzoru. Podmiana po fakcie nie cofa wykolejenia, a prawdziwy beam search wymagałby rozbicia wewnętrznej pętli ONNX `Loop` (31 wejść, 29 wyjść, 1826 węzłów) i dalej nie nauczyłby modelu polskich `7`, `4`, `1` ani odręcznego `lim`.
   - **Nie wdrażać** łatek OpenCV/Top-2 do produkcyjnej aplikacji.
   - **Realna ścieżka na pismo ręczne (zapisana na później):**
     - **Opcja A (docelowa offline):** własne douczenie `PP-FormulaNet-S` (Apache-2.0) na GPU na HME100K + MathWriting + polskich próbkach pisma.
     - **Opcja B (szybsza / przejściowa):** opcjonalny tryb chmurowy **wyłącznie opt-in** (za wyraźną zgodą użytkownika) dla trudnego pisma ręcznego — możliwa kolejność: najpierw wdrożyć Opcję B, a gdy Opcja A osiągnie wysoką jakość offline, wycofać lub zostawić B jako zapas.
