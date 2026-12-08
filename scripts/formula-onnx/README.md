# PP-FormulaNet-S → ONNX dla przeglądarki (próba techniczna, 2026-11-21)

Wyniki i wnioski: `docs/superpowers/specs/2026-11-21-skaner-i-granice-design.md` §5.10.
Środowisko: `~/.venvs/paddle-onnx` (Python 3.12: paddlepaddle, paddle2onnx, onnx, onnxruntime,
pymupdf, tokenizers, opencv-contrib-python). Uruchamiać przez `python -I`.

Kolejność:
1. `paddle2onnx --model_dir ~/.paddlex/official_models/PP-FormulaNet-S --model_filename inference.json
   --params_filename inference.pdiparams --save_file fn.onnx --opset_version 17`
2. `shrink.py fn.onnx fns` — wpieka maskę osadzeń, stałe → inicjalizatory, int8 dekodera
   (`per_channel=True`).
3. `convq.py fns_int8.onnx fns_int8c.onnx` — wagi Conv jako int8 + DequantizeLinear (≈ 59 MB).
4. `fixshapes.py wej.onnx wyj.onnx` — poprawki kształtów wymagane przez onnxruntime-web.

Test na wydruku (pliki w `test/fixtures-local/`, poza gitem):
- `crop.py <pdf> <folder>` — każdy wzór (a), (b)… do PNG; `trim.py <z> <do>` — usuwa skrawki z brzegów.
- `run.py <onnx> <folder> <wynik.json> [paddle]` — odczyt (i porównanie z Paddle); zapisuje też `tokenizer.json`.
- **Stuknij we wzór:** `node tap-bench.mjs <pdf> <folder> <wynik.json>` (przy `npm run dev`) — strony 2x (`pages.py`), stuknięcie
  w środek / 25% / 75% każdego wzoru → `findFormulaAt` + `cutLabel` → odczyt apki; ocena `score.js` (2026-11-30: 69/69, 0 cicho złych).
- `node score.js <repo> <wynik.json> [<wzorzec.json>] [-v]` — trafienia względem `test/limits-zestaw.json` (domyślnie, 58 granic)
  albo `test/limits-zestaw-listopad.json` (PDF „zestaw listopad 2026”, 69; wzorzec z `scripts/limits-reference/from-list.py`);
  kategorie: dobrze / niepewne / błąd / cicho złe (`<repo>` jako ścieżka bezwzględna).
- **Pomiar kodem apki (zalecany):** `npm run dev`, potem `node app-read.mjs <folder> <wynik.json> [...]` — Chrome,
  `MATM0_OCR.read` (worker, białe tło, przycinanie, model z `models/`), wynik w formacie `run.py` dla `score.js`.
  `run.py` ma inne przygotowanie obrazu i daje gorsze wyniki niż apka.
- Udawane zdjęcia: `node prep.js <z> <do> persp,blur,shadow,screen,jpeg,loose,tight,dega,degb` (opis w pliku);
  luźna ramka na prawdziwej stronie: `crop.py <pdf> <folder> --pad=0.3`. Wyniki: spec §5.10b.
- Tłumacz LaTeX → zapis parsera: `js/latex-to-expr.js` (ten sam, którego używa apka; `score.js` go wczytuje).
- `web/` — pomiar w onnxruntime-web: `bench.mjs` (Node), `serve.mjs` + `index.html` (przeglądarka, COOP/COEP);
  `web/` potrzebuje obok `model.onnx`, `ort/` (pliki z `onnxruntime-web/dist`) i `x/*.bin` (tensory z `run.py`).
- **Telefon tylko przez HTTPS** (`serve-https.mjs`, port 8766; przez `http` Safari liczy ok. 14× wolniej).
  Certyfikat obok skryptu: `openssl req -x509 -newkey rsa:2048 -nodes -keyout key.pem -out cert.pem -days 7
  -subj "/CN=<IP Maca>" -addext "subjectAltName=IP:<IP Maca>"`. Model w kawałkach `.gz` w `www/parts/`.
- `wq.py` — wariant pod WebGPU (int8 + DequantizeLinear); niepotrzebny, WASM na iPhonie wystarcza.

## Pomiar zepsutych obrazów
`degrade.py <wycinki> <wyjście> <poziom>` psuje wycinki (poziomy: `clean blur08 blur15 blur25 jpeg60 jpeg30 jpeg15 down2 down3 down4 noise dark phone`),
`node degrade-bench.mjs <pdf> <folder> <wzorzec.json> [poziomy…]` (przy `npm run dev`) robi wycinki środkowe (tap-bench), psuje, czyta kodem apki
i wypisuje tabelę (`<folder>/summary.json`); kod 1, gdy są cicho złe na poziomie realistycznym. `score.js … --json <plik>` zapisuje liczniki;
`WEAKCHECK=1` trafia do `MATM0_OCR.read`. Wyniki: `docs/superpowers/research/pomiar-zepsute-2026-11-30.md`.

## Pewność znaków (2026-12-01, pomiar — nie wpięte do budowy)
- `addscores.py wej.onnx wyj.onnx` — dokłada w pętli `Loop` przy jedynym `ArgMax` gałąź `Softmax` → `TopK(2)` (wyjścia
  `scores` float32 `[tokeny, 2]` i `alt` int64 `[tokeny]`, 1:1 z `fetch_name_0`, tokeny startowe dostają `(1, 0)`).
- `conf-bench.py ident <stary.onnx> <nowy.onnx> <folder>…` — sprawdzenie tożsamości tokenów (Python ORT).
- `conf-bench.py gate <repo> <wzorzec.json> <res.json>…` — ocena jak `score.js` (`--cats`) i bramka dla progów 0.3…0.95.
- Wyniki i decyzja („nie idziemy”, zostaje model v1 i filtr z v1.06.32): `docs/superpowers/research/pewnosc-znakow-2026-12-01.md`.

## Rozcięcie i wiązka (2026-12-08, etap 1 — spec `docs/superpowers/specs/2026-12-08-skaner-wiazka-design.md`)
- `split.py <model.onnx> <out_dir>` — ciało pętli `Loop` jako `step.onnx` (1:1, wagi spoza ciała jako inicjalizatory),
  reszta jako `encoder.onnx` (14 MB + 45 MB z modelu int8 59 MB), opis stanu w `split.json`. Model z części:
  `for i in 0 1 2 3 4 5; do gunzip -c models/formulanet-s/model.onnx.part$i.gz; done > model.onnx`.
- `greedy.py ident <stary.onnx> <out_dir> <folder>…` — pętla w hoście = stary model co do tokenu (2026-12-08: 174/174 —
  zeszyt 16, wzory-przycięte 58, HME100K 100; czas CPU 105–111 %). `greedy.py read <out_dir> <png>` — pojedynczy odczyt.
- Pierwsze 100 HME100K do PNG: parquet z `~/.cache/huggingface/hub/datasets--VLM-Perception--HME100k-400` (pyarrow w venv).
- `beam.py <split_dir> <folder> <wynik.json> [--all] [--tau T] [--beam B]` — prototyp wiązki (maska + wybór tłumaczem apki
  przez `parse-batch.mjs`), wynik dla `score.js` (pole `onnx`) + `alts`/`finals`; `beam-report.py` — przegląd τ.
  Wyniki i decyzja: `docs/superpowers/research/wiazka-2026-12-08.md` (próg niespełniony, czeka na etap 2).
