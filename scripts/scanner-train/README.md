# Douczanie Texo (etap B3c)

Próba 1 (2026-12-19) jest zamknięta: pismo lepsze, ale regres na cudzych zdjęciach i druku (diagnoza i liczby: `docs/superpowers/research/etap-b-pomiar-2026-12.md`, część 3). Reguły i warunki sukcesu próby 2, zapisane przed startem: część 5 tego samego pliku. Skrypty przygotowują próbę 2 (`data2`, `run2`; numer: `SCANNER_TRAIN_PROBA`), ok. 2,5 h w trybie łagodnym. Jedno polecenie robi wszystko; każde przerwanie jest bezpieczne.

```
scripts/scanner-train/start.sh pomiar [--gentle]   # ok. 30 s: czas całej próby z krótkiego pomiaru, nic nie zostaje na dysku
scripts/scanner-train/start.sh start  [--gentle]   # walidacja + budowa zbioru (wznawialna) + 1 epoka treningu
scripts/scanner-train/start.sh pauza               # albo Ctrl+C: kończy krok, zapisuje punkt kontrolny
scripts/scanner-train/start.sh start               # to samo polecenie wznawia
scripts/scanner-train/start.sh status
scripts/scanner-train/start.sh ocena               # po próbie: uśrednienie z bazą (udział z walidacji), 5 zbiorów i progi
```

Cała próba w tle, odłączona od terminala (Mac na ładowarce, z katalogu repo). Wypisuje PID; na końcu logu jest `EXIT 0` albo `EXIT <kod błędu>`:

```
python3 -c 'import os,subprocess as s; print(s.Popen(["bash","-c","caffeinate -i bash -c \"scripts/scanner-train/start.sh start --gentle && scripts/scanner-train/start.sh ocena\"; echo EXIT $?"], stdin=s.DEVNULL, stdout=open(os.path.expanduser("~/datasets/scanner-train/proba2.log"),"a"), stderr=s.STDOUT, start_new_session=True).pid)'
```

Pauza: `start.sh pauza` (ocena nie ma wtedy czego ocenić, więc log kończy się `EXIT 1`); to samo polecenie wznawia od punktu kontrolnego. W trakcie nie zmieniaj plików ani gałęzi w tym katalogu.

Wymaga venv poza repo `~/.venvs/texo-distill` (torch, transformers, safetensors, numpy, pillow, pyarrow), `~/datasets/latex-ocr` (`full_validation.parquet`, `human/train.parquet` z linxy/LaTeX_OCR) i paczek MathWriting w `~/datasets/mathwriting/packs`
(`scripts/scanner-dataset/mathwriting.py`), wag Texo w `~/datasets/texo`. Dane i punkty kontrolne: `~/datasets/scanner-train` (poza gitem).

## Co jest czym
- `kartka.py` — zdjęcie linijki na kartce z kresek: długopis (niebieski, czarny, granat, ołówek), kratka, papier, światło, cień, perspektywa, rozmycie, szum, JPEG; ok. 20% czystych „z tabletu”.
- `compose.py` — „szkolne linijki”: losowy wzór (liczby, też dziesiętne, jednostki, `%`, litery, `+ - · : × ÷`, `=`, nierówności, potęgi, indeksy, ułamek, pierwiastek, `sin/cos/ln/log`, `lim`; liczby 4–9 cyfr z seriami zer w `longnum()`, rzadsze układy czytane przez apkę, np. ∛, `log` z podstawą, `|x|`, silnia, w `rare()`) ułożony ze znaków MathWriting (`symbols`) albo, rzadko, ze znaków Mateusza ze strony 16.
- `druk.py` — te same linijki z czcionek (KaTeX z repo, na Macu STIX i Times) zamiast pisma.
- `build.py` — plan z ziarna i paczki po 500 obrazów po przejściu przez prawdziwy kod apki (`prep.mjs`: whiten, deskew, trim, toTensor). Miks: 40% MathWriting ręczne, 16% syntetyczne, 24% szkolne linijki (z tego 4% całości ze znakami Mateusza, maks. 5%), 12% druk z latex-ocr (im2latex, CC0), 8% druk szkolny. `symbol_gaps()` przerywa budowę, gdy symbolu szkolnego albo układu z listy `LAYOUT` (osobno pismo i druk) brakuje w etykietach; nowy układ w generatorze = nowy wiersz w `LAYOUT`; `--tylko-plan` pokazuje skład bez obrazów.
- `valid.py` — walidacja rozłączna z pięcioma zamrożonymi zbiorami i z treningiem: pismo (MathWriting valid), CROHME, druk, prawdziwe zdjęcia podręcznika. Dwie osobne kolumny, „zera” i „stopnie”, to % obrazów ze źle odczytaną długą liczbą albo stopniem pierwiastka (CER jednego zgubionego zera nie widzi). `train.py` liczy ją przed startem i co 500 kroków, z ostrzeżeniem o regresie.
- `blend.py` — uśrednianie wag bazy i modelu po douczaniu; udział wybiera walidacja (gorszy od bazy na „zera” lub „stopnie” odpada), zamrożone zbiory tylko do raportu. `diagnoza.py` — skąd wziął się przyrost błędów (zapis, rodzaj pomyłki, znaki spoza zbioru, długość).
- `block.mjs` — kontrola wycieku: wzór z arkusza-01, zgłoszeń, obce-01, obce-02, MathWriting-test-1000, LaTeX-OCR, `bench:scanner` i `bench:scanner-doc` odpada (po tokenach i po tłumaczu apki, więc inny zapis tej samej matematyki też), plus zakres apki, słownik Texo, duplikaty. `trainTokens` = cel treningu: to, co widać (`×` to `\times`, `÷` to `\div`), jeden zapis funkcji, relacji i klamer; miara CER nadal utożsamia × z ·.
- `texo.py` — Texo w PyTorch (wagi AGPL-3.0, sprawdzone odczytem: ta sama jakość co ONNX int8). `train.py` — trening, `evaluate.py` + `score-preds.mjs` — ocena, `sheet.py` — arkusz porównawczy.
- Testy: `test/scanner-train.js` (Node, `test_train.py` w Pythonie, pomijany bez venv). `SCANNER_TRAIN_FULL=1` dokłada krótki trening z przerwaniem i wznowieniem.

HME100K nigdy nie trafia do treningu (to `obce-01`, tylko pomiar).

`realism.py` — sprawdzian realizmu generatora: Texo bazowe czyta sztuczne i prawdziwe zdjęcia tą samą ścieżką, porównanie CER (ogółem, w koszykach długości, wg rodzaju wzoru) i statystyk obrazu po obróbce apki (jasność, kontrast, tusz, ostrość). Lekki (nice, jeden proces, ok. 3 min).
