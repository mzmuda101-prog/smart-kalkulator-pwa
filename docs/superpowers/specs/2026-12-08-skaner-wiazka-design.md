# Skaner: wiązka na rozciętym modelu — projekt etapu 1 (2026-12-08)

Plan skanera zaakceptowany przez Mateusza 2026-12-08: **etap 1** (ten dokument) — rozcięcie obecnego modelu i wiązka;
**etap 2** — własny mały model w stylu Texo (słownik ~700 tokenów, douczenie, polskie 7/4/1); **etap 3** — „niepewny znak
do stuknięcia” z alternatywami z wiązki. Tło i pomiary: `docs/superpowers/research/modele-reczne-2026-12-01.md` (§6–7),
`docs/superpowers/research/pewnosc-znakow-2026-12-01.md`.

## Po co
- Pomiar 2026-12-04: w 7/16 zadań z zeszytu Mateusza model już na **pierwszym** tokenie wybiera `\sin` (0,28) zamiast
  `\lim` (0,15) i dalej zmyśla do końca. Podmiana znaku po fakcie tego nie cofa — trzeba trzymać kilka wersji naraz (wiązka)
  i wybrać tę, którą rozumie nasz parser.
- Otwarty warunek Mateusza „nigdy cicho zły” (pamięć `ocr-token-confidence-todo`): sama pewność znaku nie wystarczyła (model
  myli się pewnie). Wiązka daje drugi sygnał — rozbieżność wersji — i alternatywy do etapu 3 (przy `9n` drugą wersją jest
  brakująca `3`).
- Etap 2 i tak potrzebuje pętli dekodowania w JS (nowy model). Etap 1 ją buduje na obecnym modelu, więc nic się nie marnuje.

## Cele
1. Obecny `models/formulanet-s` rozcięty na **koder** (obraz → pamięć) i **krok dekodera** (tokeny + pamięć podręczna → logity),
   pętla dekodowania w workerze (JS).
2. Odczyt zachłanny w JS daje **te same tokeny co dziś, co do jednego** (bramka G1).
3. **Wiązka adaptacyjna**: uruchamiana tylko, gdy odczyt zachłanny jest wątpliwy; koder liczony raz, wiązka używa tej samej pamięci.
4. **Maska** w wiązce: tylko tokeny, które rozumie nasz tłumacz LaTeX, i domknięte klamry.
5. **Wybór parserem**: z wersji końcowych wygrywa najlepsza, którą `latex-to-expr` składa bez błędu.
6. Alternatywy zapisane w wyniku (`alts`) — pod etap 3, bez UI w tym etapie.

## Nie-cele
- UI niepewnego znaku, głosowanie klatek, nowy model, douczanie (etapy 2–3).
- Zmiana obróbki obrazu, ramki, ponownych prób z poduszką (zostają jak są).
- WebGPU.

## Anty-cele
- Choć jeden nowy cicho zły odczyt (bramka jak w poprzednich etapach).
- Wolniejszy zwykły odczyt czystego druku (dopuszczalne ≤ 105 % mediany w WASM).
- Wydanie, które zmusza telefony do ponownego pobrania modelu (~37 MB), a nie daje zysku (patrz „Wydanie”).
- Zmiana wyniku zachłannego (maska i wiązka działają tylko na ścieżce wiązki).

## Stan dziś (zbadane 2026-12-08)
- `models/formulanet-s/model.onnx` (59 MB raw, 37,4 MB gz w 6 częściach): wejście `x [N,1,384,384]`, wyjście `fetch_name_0`
  (numery tokenów). Główny graf 953 węzły + jedna pętla `Loop`.
- Ciało pętli: 1826 węzłów, **30 zmiennych przenoszonych** (bufor tokenów `full_with_tensor.2.0`, pamięci podręczne
  self-attention `concat.0–3`, cross-attention z `If.0/If.1` — liczone w 1. kroku), 4 węzły `If` (warunek stopu: `all` EOS,
  limit długości). Odniesienia z zewnątrz: wagi dekodera i **pamięć kodera `p2o.pd_op.transpose.0.0`** (+ wersja int8).
- Logity: `matmul.17` → `Slice [-3:]` po osi pozycji → jedno `ArgMax`. **Model zgaduje 3 tokeny na krok** (równoległe
  dekodowanie PP-FormulaNet). Brak wiązki, wyłącznie zachłanne.
- Worker (`js/formula-ocr-worker.js`): `readOne` = jedno `session.run`, potem `decodeTokens` + `latexToExpr`; ponowne próby
  z poduszką 0 / 0,15 / 0,3 na środkowej linii; flagi `uncertain` (`trUnsure`, `otherLine`, `rootLost`, `weakSuspect`).
- To samo rozcięcie (koder / przygotowanie / krok z 3 tokenami i pamięcią podręczną) zrobił już ktoś dla TensorRT
  (`huggingface.co/logxdx/hyperparse-models`, Apache-2.0) — dowód, że podział jest wykonalny.

## Podejścia
| | Co | Plus | Minus | Decyzja |
|---|---|---|---|---|
| A | Skrypt wyjmuje ciało pętli z gotowego ONNX jako osobny graf kroku; reszta grafu = koder | te same operacje i wagi → tokeny 1:1 z konstrukcji; bez nowych zależności; ten sam rozmiar | chirurgia na grafie z 30 zmiennymi i `If` | **wybrane** (decyzja Claude) |
| B | Wagi Paddle → PyTorch i czysty eksport (jak Texo) | czysty graf z pamięcią podręczną | dużo pracy, ryzyko różnic w tokenach | do etapu 2 (własny model i tak będzie eksportowany z PyTorch) |
| C | „Wiązka” z wielu odczytów obecnego modelu (zaburzenia obrazu) | bez zmiany modelu | to nie wiązka; ponowne próby już są i nie ratują pierwszego tokenu | odrzucone |

## Projekt

### 1. Rozcięcie (`scripts/formula-onnx/split.py`, Python w `~/.venvs/paddle-onnx`, `python -I`)
- **`encoder.onnx`**: główny graf bez `Loop`; wyjścia = pamięć kodera (+ jej wersja int8, jeśli krok jej używa) i początkowe
  wartości zmiennych pętli, których JS nie umie sam zbudować.
- **`step.onnx`**: ciało pętli jako graf. Wejścia: numer kroku (dla `If` z 1. kroku), bufor tokenów, pamięci podręczne,
  pamięć kodera. Wyjścia: **logity `[B, 3, V]`** (przed `ArgMax`) i nowe pamięci. `ArgMax`, dopisanie tokenów do bufora i
  warunek stopu przechodzą do JS. Wagi spoza ciała (`create_parameter_*`, `layer_norm_6x`, `linear_*`) stają się
  inicjalizatorami kroku (zwinięte stałe).
- Sprawdzenie w Pythonie (ORT): pętla zachłanna na `encoder+step` = `fetch_name_0` starego modelu na wszystkich wycinkach
  (`conf-bench.py ident`-owo), potem `fixshapes.py` pod onnxruntime-web, `pack.py` → części `.gz` + manifest.

### 2. Pętla w workerze
- `manifest.json` w wersji 2: `encoder`/`step` (części, sha256), `chunk: 3` (tokeny na krok — etap 2 może mieć 1),
  `maxSteps`, `eosId`, `firstTextId`. `js/model-store.js` pobiera nową wersję raz (jak przy zmianie modelu wcześniej).
- `decodeGreedy(memory)` — dokładnie logika starej pętli (3 tokeny na krok, stop na EOS w buforze / limicie).
- `decodeBeam(memory, B = 3)` — na każdy krok: log-softmax 3 pozycji, top-k = 3 na pozycję, kombinacje (27 na wiązkę) z sumą
  log-prawdopodobieństw, maska, zostaje B najlepszych; pamięci podręczne przestawiane wg rodzica (gather po osi wiązki).
  Jeśli graf kroku nie przyjmuje B > 1 (stałe `Reshape` z 1), wariant awaryjny: B osobnych wywołań z B = 1 — budowniczy
  wybiera pomiarem.
- Co jest dokładnie, a co przybliżone: **między krokami** wiązka jest prawdziwa — każda zachowana wersja (np. z `\lim`
  zamiast `\sin` na 1. pozycji) wraca do modelu i następny krok liczy się już od niej. **W obrębie kroku** 3 pozycje są
  zgadywane z tego samego kontekstu, więc ocena 27 kombinacji to przybliżenie (tak samo działa dziś odczyt zachłanny).
- **G0 (pierwsza rzecz po rozcięciu, przed resztą):** na zadaniu `2c` z zeszytu wymusić `\lim` jako 1. token i sprawdzić,
  że dalsze tokeny się zmieniają (model „idzie za” wybraną wersją). Jeśli nie — wiązka nie ma szans na zeszycie; stop i
  wniosek do Mateusza.
- Jeśli ciała pętli nie da się czysto oddzielić od logiki 1. kroku (`If.0/If.1` liczą cross-attention w kroku 0), dozwolone
  są **dwa grafy kroku** (pierwszy / kolejne). Rozcinamy **model int8**, który dziś jest w apce (po `convq.py`); bez fp32.

### 3. Kiedy wiązka (adaptacyjnie)
Po `readOne` zachłannym wiązka rusza, gdy: błąd tłumacza / zapętlenie, `trUnsure`, `rootLost`, albo najmniejszy margines
`p1 − p2` po tokenach < τ (τ z pomiaru). Najwyżej jedna wiązka na wycinek i najwyżej 2 na cały odczyt (limit czasu).
Cel dla τ (decyzja Claude): wiązka rusza na **≤ 10 %** odczytów czystego listopadu; na zeszycie może na większości — budżet
czasu pilnuje G4.

### 4. Maska (tylko w wiązce)
- Biała lista tokenów z `vocab.json`: te, które `js/latex-to-expr.js` obsługuje, plus znaki struktury (`{ } ^ _ ( ) [ ]`, cyfry,
  litery). Lista generowana skryptem i pilnowana testem (każdy token z listy przechodzi przez tłumacz w prostym kontekście).
- Składnia: brak `}` przy głębokości 0, EOS tylko przy głębokości 0.

### 5. Wybór i bezpieczeństwo (decyzja Claude, do potwierdzenia pomiarem)
- Wersje końcowe wg wyniku; wygrywa pierwsza, którą tłumacz składa bez `error` i bez `trUnsure`.
- **Wynik uratowany wiązką zawsze dostaje „sprawdź”** (`uncertain: true, check: 'beam'`) — w tym etapie. Zachłanny i wiązka
  zgodne → bez zmian. Zachłanny poprawny składniowo, a wiązka woli inną wersję → „sprawdź” z alternatywą.
- `alts`: do 3 innych składnych wersji (LaTeX + wynik) w wyniku workera.
- Złagodzenie („od razu dobrze” dla wiązki) dopiero po pomiarze z 0 cicho złych — osobna decyzja Mateusza.

## Bramki i pomiar
- **G1 tożsamość**: zachłanny JS = stary model na wszystkich zbiorach `degrade-bench` (oba PDF-y, 13 poziomów) + klatki iPhone'a
  (wcześniej 1699 odczytów) — 0 różnic; mediana czasu WASM ≤ 105 %.
- **G2 bez regresji**: czysty listopad 69/69 z identycznym zapisem; 0 cicho złych na poziomach realistycznych (oba PDF-y).
- **G3 zysk** (punkt odniesienia z 2026-12-04, obecny model): zeszyt Mateusza 16 (`parse_ok` 6/16, `expr_sim` 19,8 %, exact 0),
  HME100K-400 pierwsze 100 (exact 59). Liczymy „dobrze”, „sprawdź z dobrą wersją w `alts`”, „cicho złe”.
- **G4 czas na telefonie** (HTTPS, `serve-https.mjs`): iPhone + Samsung M21 — mediana i najgorszy odczyt z wiązką ≤ 2× dzisiejszego.
- Zbiory (lokalnie, poza gitem): PDF-y `test/fixtures-local/zestaw-listopad-2026.pdf` i `granice-2026.pdf` (narzędzia
  `degrade-bench.mjs`, `score.js`, `app-read.mjs` w `scripts/formula-onnx/`), zeszyt `test/fixtures-local/zeszyt-mateusza/crops/`,
  klatki iPhone'a `test/fixtures-local/nagrania/` i `klatki-2026-12-06*`, HME100K w `~/.cache/huggingface/hub/datasets--VLM-Perception--HME100k-400`.
- **Próg „wydajemy”** (decyzja Claude, Mateusz może zmienić): G1 + G2 spełnione i zysk na piśmie ręcznym co najmniej
  **+3 zadania zeszytu** (dobrze albo „sprawdź” z dobrą wersją w `alts`) **lub +5 exact na HME100K**, przy 0 cicho złych.

## Wydanie
- G1 i G2 to warunek konieczny. Jeśli G3 nie daje wyraźnego zysku, **nie wydajemy** (rozcięcie czeka na model z etapu 2,
  żeby telefony pobierały model raz, nie dwa razy). Wynik pomiaru → `docs/superpowers/research/`.
- Wydanie: podbicie wersji (większy etap → okrągła), `npm run sync-version`, smoke-testy workera (`node test/smoke-node.js`,
  `npm test`, e2e skanera).

## Licencje
Bez nowych zależności i danych: obecne wagi PP-FormulaNet-S (Apache-2.0), onnxruntime-web (MIT). Nic NC ani AGPL.

## Ryzyka
- Ciało pętli może zakładać B = 1 (stałe kształty) — wtedy wariant z B wywołaniami (wolniej).
- Narzut wywołania `session.run` na krok w WASM (~20 kroków po 3 tokeny) — G1 to zmierzy.
- Pamięć iOS: dwie sesje + pamięci podręczne × B (limit `capSharedWasmMemory` 384–512 MB).
- Kombinacje po 3 tokeny: pozycje w kroku są zgadywane niezależnie, więc wynik kombinacji to przybliżenie.

## Zostaje budowniczemu
Nazwy wyjść, dokładny podział stałych między koder i krok, τ (z pomiaru), B (3 domyślnie) i k, układ testów, sposób
przestawiania pamięci podręcznych, szczegóły formatu `manifest` v2.
