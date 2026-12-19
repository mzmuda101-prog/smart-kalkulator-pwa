# Douczanie Texo (etap B3c)

Przygotowane do próby 1–2 h na Macu. Jedno polecenie robi wszystko; każde przerwanie jest bezpieczne.

```
scripts/scanner-train/start.sh pomiar [--gentle]   # ok. 30 s: czas całej próby z krótkiego pomiaru, nic nie zostaje na dysku
scripts/scanner-train/start.sh start  [--gentle]   # budowa zbioru (wznawialna) + 1 epoka treningu
scripts/scanner-train/start.sh pauza               # albo Ctrl+C: kończy krok, zapisuje punkt kontrolny
scripts/scanner-train/start.sh start               # to samo polecenie wznawia
scripts/scanner-train/start.sh status
scripts/scanner-train/start.sh ocena               # po próbie: 5 zbiorów, baza vs po douczaniu vs progi
```

Wymaga venv poza repo `~/.venvs/texo-distill` (torch, transformers, safetensors, numpy, pillow) i paczek MathWriting w `~/datasets/mathwriting/packs`
(`scripts/scanner-dataset/mathwriting.py`), wag Texo w `~/datasets/texo`. Dane i punkty kontrolne: `~/datasets/scanner-train` (poza gitem).

## Co jest czym
- `kartka.py` — zdjęcie linijki na kartce z kresek: długopis (niebieski, czarny, granat, ołówek), kratka, papier, światło, cień, perspektywa, rozmycie, szum, JPEG; ok. 20% czystych „z tabletu”.
- `compose.py` — „szkolne linijki”: losowy wzór (liczby, litery, `+ - · :`, `=`, nierówności, potęgi, indeksy, ułamek, pierwiastek, `sin/cos/ln/log`, `lim`) ułożony ze znaków MathWriting (`symbols`) albo, rzadko, ze znaków Mateusza ze strony 16.
- `build.py` — plan z ziarna i paczki po 500 obrazów po przejściu przez prawdziwy kod apki (`prep.mjs`: whiten, deskew, trim, toTensor). Miks: 50% MathWriting ręczne, 20% syntetyczne, 30% szkolne linijki (z tego 4% całości ze znakami Mateusza, maks. 5%).
- `block.mjs` — kontrola wycieku: wzór z arkusza-01, zgłoszeń, obce-01, MathWriting-test-1000, LaTeX-OCR, `bench:scanner` i `bench:scanner-doc` odpada (po tokenach i po tłumaczu apki, więc inny zapis tej samej matematyki też), plus zakres apki, słownik Texo, duplikaty.
- `texo.py` — Texo w PyTorch (wagi AGPL-3.0, sprawdzone odczytem: ta sama jakość co ONNX int8). `train.py` — trening, `evaluate.py` + `score-preds.mjs` — ocena, `sheet.py` — arkusz porównawczy.
- Testy: `test/scanner-train.js` (Node, `test_train.py` w Pythonie, pomijany bez venv). `SCANNER_TRAIN_FULL=1` dokłada krótki trening z przerwaniem i wznowieniem.

HME100K nigdy nie trafia do treningu (to `obce-01`, tylko pomiar).

`realism.py` — sprawdzian realizmu generatora: Texo bazowe czyta sztuczne i prawdziwe zdjęcia tą samą ścieżką, porównanie CER (ogółem, w koszykach długości, wg rodzaju wzoru) i statystyk obrazu po obróbce apki (jasność, kontrast, tusz, ostrość). Lekki (nice, jeden proces, ok. 3 min).
