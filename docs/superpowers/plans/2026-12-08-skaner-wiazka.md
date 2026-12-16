# Skaner: rozcięty model i wiązka — plan wdrożenia (etap 1)

> **STATUS: CZĘŚCIOWO WDROŻONE — prototyp w Pythonie gotowy (Task 1–3); otwarte: integracja z workerem czeka na własny model z Etapu B (`docs/superpowers/research/wiazka-2026-12-08.md`).**

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Obecny PP-FormulaNet-S rozcięty na koder + krok dekodera, pętla i wiązka adaptacyjna w workerze, bez zmiany zwykłych odczytów.

**Architecture:** Skrypt Pythona wyjmuje ciało pętli `Loop` z modelu int8 jako graf kroku; najpierw prototyp wiązki w Pythonie
(tani pomiar „czy warto”), dopiero przy zysku przeniesienie do `js/formula-ocr-worker.js` z manifestem v2.

**Tech Stack:** Python 3.12 (`~/.venvs/paddle-onnx`: onnx, onnxruntime, tokenizers), Node (tłumacz `js/latex-to-expr.js`,
`scripts/formula-onnx/score.js`), onnxruntime-web WASM w workerze.

**Spec:** `docs/superpowers/specs/2026-12-08-skaner-wiazka-design.md`

## Global Constraints
- Zwykły (zachłanny) odczyt: tokeny co do jednego jak dziś; mediana czasu WASM ≤ 105 %.
- 0 nowych cicho złych na poziomach realistycznych `degrade-bench` (oba PDF-y); czysty listopad 69/69 z identycznym zapisem.
- Maska i wiązka tylko na ścieżce wiązki. Wynik uratowany wiązką → `uncertain: true, check: 'beam'`, alternatywy w `alts` (≤ 3).
- Wiązka: B = 3, top-k = 3 na pozycję, `chunk` = 3 tokeny na krok; trigger na ≤ 10 % odczytów czystego listopadu; ≤ 2 wiązki na odczyt.
- Próg wydania: +3 zadania zeszytu (dobrze lub „sprawdź” z dobrą wersją w `alts`) lub +5 exact HME100K, 0 cicho złych.
- Skrypty Pythona przez `python -I`; nowe pliki JS z `// @ts-check`; bez emoji; bez nowych zależności.
- Duże pliki modeli poza gitem (`~/.venvs/work/`, scratchpad); do repo tylko części `.gz` + manifest przy wydaniu.

## Review Focus
- Wycinek, na którym zachłanny dobija do limitu długości (brak EOS) — wiązka nie może wisieć; ten sam limit kroków.
- Wszystkie wersje wiązki odrzucone przez tłumacz — wynik = zachłanny z dotychczasowymi flagami (nie gorzej niż dziś).
- Stary manifest v1 w pamięci telefonu — `model-store` pobiera v2 raz, bez zawieszenia skanera.
- Pamięć iOS przy B = 3 (pamięci podręczne × 3) — odczyt nie może ubić workera.
- Wiązka zgodna z zachłannym — wynik identyczny jak dziś (bez nowego „sprawdź”).

---

### Task 1: Rozcięcie modelu + tożsamość w Pythonie (G1a)

**Files:**
- Create: `scripts/formula-onnx/split.py`, `scripts/formula-onnx/greedy.py`
- Modify: `scripts/formula-onnx/README.md` (sekcja „Rozcięcie i wiązka”)

**Interfaces:**
- Produces: `split.py <model.onnx> <out_dir>` → `out_dir/encoder.onnx`, `out_dir/step.onnx` (+ ewentualnie `step0.onnx`),
  `out_dir/split.json` (nazwy wejść/wyjść, które zmienne pętli są stanem, `chunk`, `maxSteps`).
- Produces: `greedy.py` z `load(out_dir)`, `encode(x) -> state0`, `step(state, tokens) -> (logits[B,chunk,V], state)`,
  `decode_greedy(x) -> list[int]` — używane przez Task 2–3.

- [ ] Odtworzyć model z `models/formulanet-s/*.gz` do scratchpada; `split.py` tnie go na koder i krok (wejścia kroku: numer kroku, bufor tokenów, pamięci, pamięć kodera; wyjście: logity przed `ArgMax` + nowe pamięci).
- [ ] `greedy.py ident <stary.onnx> <out_dir> <folder>…` — porównanie `decode_greedy` ze starym `fetch_name_0` na: `test/fixtures-local/wzory-przyciete`, `zeszyt-mateusza/crops`, 100 HME. Oczekiwane: 0 różnic.
- [ ] Commit (`split.py`, `greedy.py`, README).

### Task 2: G0 — czy model idzie za wymuszonym tokenem

**Files:** Modify: `scripts/formula-onnx/greedy.py` (opcja `--force pos:token`)

- [ ] Na `zeszyt-mateusza/crops/2c.png` wymusić `\lim` na pierwszej pozycji tekstu; wypisać oba odczyty i oba tłumaczenia.
- [ ] Oczekiwane: dalsze tokeny inne niż w zachłannym i bliższe `zestaw.json`. Jeśli bez zmiany — STOP, raport do Mateusza.

### Task 3: Prototyp wiązki w Pythonie + pomiar zysku (G3)

**Files:**
- Create: `scripts/formula-onnx/beam.py`, `scripts/formula-onnx/parse-batch.mjs`, `scripts/formula-onnx/mask.py`
- Create: `docs/superpowers/research/wiazka-2026-12-08.md`

**Interfaces:**
- Consumes: `greedy.py` (Task 1).
- Produces: `beam.py <out_dir> <folder> <wynik.json> [--hme N]` → wynik w formacie `run.py` (dla `score.js`) + pola `beam`, `alts`.
- Produces: `mask.py` → `allowed_ids` (biała lista z `vocab`), `parse-batch.mjs` (stdin JSON lista LaTeX → `latexToExpr` dla każdej).

- [ ] `mask.py`: biała lista = tokeny, które `latexToExpr` przyjmuje w prostym kontekście (sprawdzane `parse-batch.mjs`) + struktura; klamry: brak `}` na głębokości 0, EOS tylko na 0.
- [ ] `beam.py`: wiązka B = 3 po krokach po 3 tokeny (top-3 na pozycję, 27 kombinacji, suma log-prob), trigger jak w specu, wybór pierwszej składnej wersji, „sprawdź” dla uratowanych.
- [ ] Pomiar: zeszyt 16 (`score.js … test/fixtures-local/zeszyt-mateusza/zestaw.json`), HME 100 (exact po normalizacji jak w researchu 12-01), wycinki czystego listopadu (trigger ≤ 10 %, 0 zmian wyniku). Zachłanny i wiązka w tym samym przygotowaniu obrazu.
- [ ] Raport `wiazka-2026-12-08.md` + decyzja wg progu wydania. Commit. **Punkt kontrolny: wynik do Mateusza.**

### Task 4 (tylko przy zysku — ODŁOŻONE 2026-12-08: próg niespełniony, wraca z etapem 2): pętla i wiązka w workerze

**Files:**
- Modify: `js/formula-ocr-worker.js` (`decodeGreedy`, `decodeBeam`, trigger, `alts`), `js/model-store.js` (manifest v2: dwie sesje),
  `scripts/formula-onnx/pack.py` (części dla `encoder`/`step`), `models/formulanet-s/` (nowe części + manifest v2)
- Test: `test/smoke-node.js` lub nowy `test/formula-beam.js` (maska, wybór wersji, przestawianie pamięci na sztucznych logitach)

- [ ] Test jednostkowy logiki wiązki na sztucznych logitach (wybór, maska klamr, EOS, limit kroków) — najpierw czerwony.
- [ ] `decodeGreedy` + `decodeBeam` w workerze; ścieżka zachłanna bez maski.
- [ ] G1 w WASM: `degrade-bench.mjs` na obu PDF-ach (13 poziomów) — tokeny zachłanne = stary model (porównanie z zapisanym `summary.json` sprzed zmiany), mediana ≤ 105 %.
- [ ] G2: czysty listopad 69/69, 0 cicho złych na poziomach realistycznych. G3 w apce: `app-read.mjs` na zeszycie.
- [ ] Commit.

### Task 5: Telefon i wydanie

- [ ] G4: `serve-https.mjs` — iPhone i Samsung M21 (Mateusz), mediana i najgorszy odczyt ≤ 2× dziś.
- [ ] `version.js` +1 do okrągłej, `npm run sync-version`, `npm test`, e2e skanera; commit `feat(kalkulator): … (vX.YY.Z0)`, push.
