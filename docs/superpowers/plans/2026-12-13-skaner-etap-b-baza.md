# Etap B skanera: baza danych i pomiar — plan

> **STATUS: CZĘŚCIOWO WDROŻONE — B0, B1 i narzędzie B2 gotowe; otwarte: pomiar B2 na `arkusz-01`, B3 (dane do douczenia) oraz B4 (trening własnego modelu).**

> Dla agentów: wykonywać zadanie po zadaniu (superpowers:executing-plans), kroki jako `- [ ]`.

**Cel:** zbudować uczciwą miarę skanera na prawdziwym piśmie (Mateusz, kratka, aparat telefonu) i dane do douczenia,
które celują w błędy z tej miary. Trening (B4) dopiero po pierwszym pomiarze, osobna decyzja.

**Dlaczego:** zgłoszenia 2026-12-12 pokazały, że po naprawie kratki (v1.08.91) zostaje sam model: otwarta „4” → 9/i,
„2” → 9 („72” → „79”), „·” ginie, √49 → √43. Oba modele mylą się tak samo („79/(11−3)+9−3²”), więc głosowanie tego
nie łapie. Cel docelowy (AGENTS.md): jeden własny model, Texo ma zniknąć.

**Architektura:** trzy części, każda z własnym testem:
1. **Zbiór testowy** z arkusza (zamrożony, nigdy do treningu): zdjęcia stron → wzorzec położeń → pomiar kodem apki.
2. **Pomiar** na trzech poziomach (jak `bench:scanner-doc`): znajdź / stuknij / idealna ramka, plus znaki (CER, tabela pomyłek).
3. **Dane do douczenia**: MathWriting (kreski pisma, CC BY-NC-SA) + szkolne linijki składane z pojedynczych znaków
   (MathWriting + strona znaków Mateusza) → wspólny „aparat” rysujący kartkę w kratkę → obróbka workera apki.

**Narzędzia:** Node (Playwright, kod apki), Python `~/.venvs/paddle-onnx` (numpy, PIL, opencv, onnxruntime), dane w
`~/datasets/` (poza repo), zdjęcia i wyniki w `test/fixtures-local/` i `output/` (poza gitem).

## Zasady całego etapu
- Zbiór testowy jest zamrożony: żaden wzór z `scripts/scanner-dataset/arkusz-01.json`, z bench:scanner ani ze zgłoszeń
  nie trafia do treningu (budowa zbioru treningowego to sprawdza).
- Wzorzec przechodzi przez tłumacza apki (`latexToExpr`) — błąd w pomiarze to model albo ramka, nie tłumacz.
- Obraz treningowy = to, co widzi model w apce: ta sama obróbka (`js/formula-image.js`) co przy odczycie.
- Nowe pliki JS od `// @ts-check`; Python uruchamiany przez `python -I`; dane pobrane traktowane jako niezaufane.
- Licencje: MathWriting CC BY-NC-SA 4.0 (wolno, apka nigdy płatna — wagi douczone też NC-SA), Texo AGPL-3.0.
- Miejsce na dysku: wolne ~44 GB; budżet etapu ≤ 12 GB (MathWriting 3,1 GB spakowane, bez rozpakowania całości).

## Najbardziej prawdopodobne pułapki (Review Focus)
1. Zła kolejność albo brak zdjęcia (HEIC, brak EXIF, dwa zdjęcia tej samej strony) → wzorce przypisane do złych
   wzorów i zatruty test. Import odmawia, gdy liczba zdjęć ≠ strony × 3 albo linijek na zdjęciu ≠ 8, i zostawia nakładkę do sprawdzenia.
2. Linijki sklejone (ułamek pod wzorem) albo rozcięte (ułamek na pół) → zła liczba podpowiedzi → ręczny wzorzec „hN” z nakładki, nie zgadywanie.
3. Dane sztuczne „za czyste” → model uczy się sztuczności. Sprawdzian realizmu: obecny model ma na sztucznych podobny
   odsetek błędów co na prawdziwych zdjęciach (różnica ≤ 15 pp), plus arkusz porównawczy obok siebie.
4. Wyciek testu do treningu → zawyżone wyniki. Budowa zbioru odrzuca każdy LaTeX (po normalizacji) obecny w zbiorach testowych.
5. Niespójne etykiety (MathWriting `\times`/`\div`/`\frac` w różnych zapisach, nasze „:” i „{,}”) → model uczy się
   dwóch zapisów tego samego. Normalizacja do jednego słownika, test: każda etykieta tokenizuje się bez nieznanych tokenów.

---

## B0. Arkusz testowy — ZROBIONE (2026-12-13)
- `scripts/scanner-dataset/arkusz.mjs` → `arkusz-01.json` (120 wzorów: 15 stron × 8, strona 1 = 4 linijki ze zgłoszeń,
  potem po jednym z 8 rodzajów: kolejność z „:”/„·”, ułamek, potęgi/pierwiastki, przecinek/minus/procent, równanie,
  nierówność, |x|/log/funkcja, granica/Σ), PDF w `output/scanner-dataset/`. Częściej cyfry 4, 7, 1, 9, 2.
- Strona 16 (dodatkowa): każdy znak 10× — materiał do składania linijek w piśmie Mateusza (B3b).
- Przy okazji: tłumacz czyta „…=” na końcu jako „policz” (było „śmieci przy znaku relacji”); z niewiadomą — „sprawdź”.
- **Mateusz:** przepisuje 15 stron (+ stronę znaków), po 3 zdjęcia na stronę, wysyła.

## B1. Zdjęcia jako strony — ZROBIONE na zgłoszeniach (2026-12-13; podpowiedzi zawodzą → import przypisuje tylko przy zgodnej liczbie, reszta ręcznie) w `bench:scanner-doc` + import ze wzorcem

**Pliki:** zmiana `scripts/scanner-bench/doc.mjs`; nowy `scripts/scanner-dataset/import.mjs`.

- [x] `doc.mjs`: wzorzec może zamiast `# pdf:` mieć `# zdjecia: <folder>` — strona N = N-te zdjęcie (sortowane po nazwie),
  ładowane do skanera tym samym `input[type=file]` co w `report-read.mjs --tap`; reszta (podpowiedzi, stuknięcie, idealna ramka,
  `--overlay`, `--dump`, `--save/--compare`) bez zmian.
- [x] `import.mjs <folder> --name=arkusz-01`: HEIC → JPG (`sips`), kolejność po nazwie (IMG_xxxx rośnie z każdym zdjęciem), grupy po 3 → strona arkusza,
  dłuższy bok 1920 px (jak klatka apki), zapis `test/fixtures-local/arkusz-01/sNN-kK.jpg`; potem podpowiedzi apki na każdym zdjęciu,
  sortowanie po y, przypisanie 1:1 do 8 wzorów strony → `test/fixtures-local/scanner-doc/arkusz-01.tsv` (format doc.mjs:
  środek wzoru, ramka, expr). Gdy liczba się nie zgadza: wiersze z „?” + nakładka `pNN.jpg` do ręcznego „hN”.
- [x] Test na tym, co już jest: 8 klatek ze zgłoszeń (`test/fixtures-local/zgloszenia/2026-12-12/kratka-*.png`, każda z tymi samymi 4 linijkami)
  jako „zdjęcia” jednej strony z 4 wzorami → TSV bez „?”, a odczyt stuknięcia = odczyt z telefonu w zgłoszeniu (ta sama klatka).
- [ ] Podejrzenie do sprawdzenia przy tym teście: zgłoszenie v1.08.96 ze źródłem „klatka podglądu” ma ramkę odczytu pod wzorem
  (na pustej kratce), choć odczyt jest z ułamka — zapisana klatka ≠ czytana albo przesunięte współrzędne. Przy „najostrzejszej
  klatce z bufora” ramka się zgadza. Jeśli to błąd „Zgłoś”, naprawić przed użyciem zgłoszeń jako danych.

## B2. Miara: znaki, pomyłki, wynik bazowy — narzędzie ZROBIONE, wynik na zgłoszeniach w `docs/superpowers/research/etap-b-pomiar-2026-12.md`

**Pliki:** nowy `scripts/scanner-dataset/score.mjs`, test `test/scanner-dataset-score.js` (wpięty w `npm test`).

- [x] `score.mjs <wynik doc.mjs .json>`: obok kategorii doc.mjs (ok / sprawdź-dobre / sprawdź-złe / błąd / cicho złe, wina ramki
  czy odczytu) liczy na tokenach LaTeX-u (po tej samej normalizacji co etykiety): CER, % wzorów bez błędu znaku, tabela pomyłek
  znak → znak (np. `4→9: 7×`), wynik osobno na rodzaj wzoru i na rodzaj zdjęcia (z góry / kąt / cień).
- [x] Test: `tokenEdits('\\frac{72}{8}', '\\frac{79}{8}')` = 1 zamiana `2→9`; puste i identyczne = 0; tabela pomyłek z 3 par ma dokładne liczby.
- [ ] Wynik bazowy v1.08.98 (z głosowaniem i bez, `--second`) na zgłoszeniach teraz, na arkusz-01 po zdjęciach →
  `docs/superpowers/research/etap-b-pomiar-2026-12.md`. To jest liczba, którą B4 ma pobić.

## B3. Dane do douczenia

**Pliki:** `scripts/scanner-dataset/mathwriting.py`, `glyphs.py`, `compose.py`, `kartka.py`, `build.py`; testy `test_*.py` obok (pytest w venv).

- [ ] **B3a MathWriting → paczki kresek** (`mathwriting.py pack`): czyta `.tgz` strumieniem (bez rozpakowania 3,1 GB), każdy InkML →
  kreski int16 + `normalizedLabel`, paczki `.npz` po 10k w `~/datasets/mathwriting/packs/{train,valid,test,synthetic,symbols}`.
  Test na wycinku (`mathwriting-2024-excerpt.tgz`): liczby próbek na podział = liczba plików w archiwum, kreski po odtworzeniu = oryginał.
- [ ] **Normalizacja etykiet** (`labels.py`): jeden zapis dla `\times`/`\cdot`, `\div`/`:`, spacje, `{,}`; słownik tokenów modelu;
  odrzucenie wzorów spoza zakresu apki (np. macierze). Test: 100% etykiet wycinka tokenizuje się bez nieznanych tokenów;
  dla etykiet w zakresie apki `latexToExpr` nie daje błędu.
- [ ] **B3b znaki i składanie** (`glyphs.py`, `compose.py`): bank znaków = `symbols.jsonl` MathWriting + strona znaków Mateusza
  (kratka: wiersz = znak, składowe spójne grupowane po komórce); składanie linijek z szablonów `arkusz.mjs` (inne ziarno, tysiące wzorów)
  według ramek znaków z rysunku LaTeX-u (MathLive w Chromium daje prostokąt każdego znaku) — tak powstał „synthetic” MathWriting,
  tylko tu z naszymi „:”, „·”, przecinkiem i polską 4/1/7. Test: złożona linijka ma tyle znaków co etykieta, kolejność x rośnie.
- [ ] **B3c „aparat”** (`kartka.py`): kreski → zdjęcie kartki: kolor i grubość długopisu (niebieski, czarny, ołówek), kratka
  (niebieska, szaro-fioletowa, brak; krok 4,5–5,5 mm, przesunięcie, lekki skos), margines, gradient światła, cień telefonu,
  perspektywa do 30°, rozmycie, szum, JPEG; potem obróbka apki w Node (`formula-image.js`: wycinek linijki + worker) → obraz modelu.
  Sprawdzian realizmu: 300 sztucznych przez `bench:scanner` (koszyk tymczasowy) vs arkusz-01 — różnica odsetka błędów ≤ 15 pp;
  arkusz porównawczy 20 + 20 obrazów obok siebie.
- [ ] **Zbiór treningowy** (`build.py`): miks (np. 50% MathWriting ludzkie, 20% MathWriting synthetic, 30% szkolne linijki),
  podział train/valid, odrzucenie wycieku (zasada 4), manifest `obraz → tokeny`. Test: zero wspólnych etykiet z testami.

## B4. Douczanie — szkic, decyzja po B2
- **Stan 2026-12-19:** próba 1 zrobiona (regres na cudzych zdjęciach i druku); uśrednienie jej wag z bazą (udział 0,15) spełnia progi CER bez treningu; próba 2 przygotowana, start decyduje Mateusz. Szczegóły: `docs/superpowers/research/etap-b-pomiar-2026-12.md`, część 3.
- Kandydat: architektura Texo (PyTorch, ~20M parametrów, słownik ~700 tokenów, start z wag Texo) na GPU M1 Pro (MPS);
  PP-FormulaNet-S (Paddle) odpada lokalnie — Paddle nie liczy na GPU Maca.
- Próba: 50k obrazów, 1 epoka → czas na epokę → decyzja: dalej lokalnie czy GPU w chmurze.
- Eksport: ONNX koder + krok (pętla w hoście z etapu 1), int8; jeden model zamiast dwóch.
- Bramka wydania: arkusz-01 wyraźnie lepiej niż wynik bazowy, `bench:scanner --full` cicho złe ≤ 37 bez głosowania,
  druk bez regresji, czas ≈ jeden model. Potem przegląd filtrów tłumacza (np. „liczba do potęgi” zawsze „sprawdź”).

## Kolejność i kto co robi
1. Mateusz: arkusz-01 (15 stron + znaki) i zdjęcia. Równolegle Claude: B1 i B2 na zgłoszeniach, B3a.
2. Po zdjęciach: import, wynik bazowy (B2), B3b ze stroną znaków, B3c ze sprawdzianem realizmu.
3. Raport liczb → decyzja Mateusza o B4.
