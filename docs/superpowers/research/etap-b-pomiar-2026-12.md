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

## Do uzupełnienia
- arkusz-01 (120 wzorów × 3 ujęcia) po zdjęciach Mateusza: ten sam przebieg, `--save=v1.08.98` i `--second`.
