# Roadmapa — Smart Kalkulator PWA

> **Źródło prawdy „co jest do roboty”** (stan na `v1.09.60`, `origin/main` `7b7268c`).  
> Szczegóły bugów UI: [`docs/AUDYT-TESTERZY.md`](AUDYT-TESTERZY.md) · Drobiazgi i pomysły: [`TODO.md`](../TODO.md).

---

## P0 — Audyt testerów (`docs/AUDYT-TESTERZY.md`, #77–#93)

Zweryfikowane i domknięte (Etap 2B):
- **Naprawione między `v1.09.43` a `v1.09.60`:** #77–#80, #82–#83 (`v1.09.45`), #84 rysowanie wyniku wzorem, przewijanie w bok i animacja wyniku (`v1.09.50` / `v1.09.55`), większość #81 i #86 (`v1.09.45`).
- **Naprawione w Etapie 2B:** #81 (resztka `sin(30° rad)` i złożone kąty w stopniach bez `°` w wyniku), #85 (układ 2-kolumnowy dla telefonu w poziomie `844×390`, klawisze ≥ 44 px), #86 (notka o stałych przy `d/dt (t²·x)`), #87 (chipy bez ucięcia, `Pochodna` zachowuje `f′(x)=…`, `Wykres` od razu pokazuje płótno), #88 (`↵` układ równań, `²`/`³` bez podstawy, przeskakiwanie nad `=`, dynamiczne pola `mediana`/`NWD`), #89 (spójne `⌫` za pustym `√□`/ułamkiem/`abs`, paleta `abc` pod paskiem), #90 (`Σ k=1..10 k²` bez nawiasu, `ArrowLeft` w `lim` na zmienną zamiast przed `lim`), #91 (równe rozmiary `arctg`/`artgh`, `√□` bez ucięcia), #92 (`ctg²`, wyraźny akcentowy wskaźnik wariantów, wskazówka o przesunięciu) oraz bonus `Enter`/`=` na błędzie (`1/0`, `10^100000`, `sqrt(-1)`).
- **Otwarte — do decyzji CEO:**
  - **#93 (QoL, do decyzji):** auto-powrót na `+ − × ÷` po wstawieniu funkcji przeszkadza przy kilku funkcjach z rzędu (`tg(45°)+ctg(45°)`); po `°` kursor zostaje w nawiasie.

---

## P1 — Główne otwarte etapy

### 1. Skaner — Etap B (jeden własny model bez Texo)
- **Plan:** [`docs/superpowers/plans/2026-12-13-skaner-etap-b-baza.md`](superpowers/plans/2026-12-13-skaner-etap-b-baza.md) · **Pomiar bazowy:** [`docs/superpowers/research/etap-b-pomiar-2026-12.md`](superpowers/research/etap-b-pomiar-2026-12.md)
- **Gotowe:** B0 (`arkusz-01`), B1 (`bench:scanner-doc` na zdjęciach + `import.mjs`), narzędzie B2 (`score.mjs`) oraz pomiar bazowy na zgłoszeniach (`zgloszenia-01`).
- **Otwarte:**
  - **B2:** pomiar bazowy na zdjęciach `arkusz-01` (liczba do pobicia przed treningiem) + weryfikacja podejrzenia przy „klatce podglądu” z `v1.08.96`.
  - **B3:** dane do douczenia (`mathwriting.py`, normalizacja etykiet `labels.py`, bank znaków i składanie linijek `glyphs.py`/`compose.py`, symulator kartki `kartka.py`, zbiór treningowy `build.py`).
  - **B4:** trening / douczenie własnego modelu (decyzja po B2) i wycofanie głosowania z Texo (`models/texo-int8`), a potem ewentualne wznowienie wiązki ([`2026-12-08-skaner-wiazka.md`](superpowers/plans/2026-12-08-skaner-wiazka.md)).

### 2. Chemia — Etap K2b i K2c (redoks)
- **Plan:** [`docs/superpowers/plans/2026-12-13-chemia-k2.md`](superpowers/plans/2026-12-13-chemia-k2.md)
- **Gotowe:** K1 parser i bilansowanie (`v1.09.10`), K2a stopnie utlenienia i rozpoznanie redoksu (`v1.09.15`).
- **Otwarte:**
  - **K2b:** moduł `js/chem-redox.js`, sposób „Bilans elektronowy” w `chem-steps.js`, makieta kroków do akceptacji przed kodem UI.
  - **K2c:** metoda „Jonowo-elektronowo” (połówki w środowisku kwaśnym, zasadowym i obojętnym), dopisywanie brakujących H₂O/H⁺/OH⁻, obsługa półreakcji jako wpisu.

---

## P2 — Dług architektoniczny i odchudzenie `app.js`

`app.js` ma obecnie ~22,4 tys. linii i skupia logikę UI, kontroler pola oraz część testów smoke.
- **Wydzielenie testów smoke z `app.js`:** przeniesienie `runParserSmokeTests`, `runProjectionSmokeTests` i `runCalcSmokeTests` (`app.js` ~20591–22403) do osobnego modułu testowego/diagnostycznego.
- **Kontroler `#calcExpr` i rozbicie monolitu:** wydzielenie logiki pola wyrażenia z `app.js` oraz dalsza ekstrakcja logiki eval do `js/smart-parser.js` i nowych modułów z `// @ts-check` ([`ENGINE-EXTRACTION-PLAN.md`](ENGINE-EXTRACTION-PLAN.md), [`ENGINE-STRATEGY.md`](ENGINE-STRATEGY.md)).
- **Zamknięcie migracji kroków (`js/solution-legacy.js`):** przeniesienie pozostałych silników do nowego modelu kroków (`E3` równania, `E4` pochodne i całki, `E5` reszta, `E6` usunięcie `js/solution-legacy.js` — opisane w [`2026-12-09-etap-c.md`](superpowers/plans/2026-12-09-etap-c.md)).

---

## P3 — Matematyka Etap C3/C4 i drobiazgi z `TODO.md`

- **Etap C3 (skróty z B):** `tg` z innymi warunkami dziedziny, zbiór wartości `sin x + cos x`, ekstrema w punktach niewymiernych, monotoniczność i ekstrema funkcji wymiernych ([`2026-12-09-etap-c.md`](superpowers/plans/2026-12-09-etap-c.md)).
- **Etap C4 (duże działy, każdy osobnym etapem):** liczby zespolone → macierze → szeregi → równania różniczkowe.
- **Notatnik i ściąga:**
  - Faza B formatowania notatnika — wyrównanie w menu zaznaczenia ([`NOTEPAD-FORMAT-PLAN.md`](NOTEPAD-FORMAT-PLAN.md)).
  - Migracja ściągi notatnika do `command-definitions.js` ([`COMMAND-HELP-NOTEPAD-PLAN.md`](COMMAND-HELP-NOTEPAD-PLAN.md)).
- **Drobiazgi z [`TODO.md`](../TODO.md):** odłożone przypadki granic (np. `lim n→∞ (2/n)^n`, cele `π`/`1/2`, `∛` z ujemnej w jednym z wariantów), odłożone drobiazgi skanera z `v1.04.91` oraz flaky `test/e2e/notepad-caret.spec.js`.
