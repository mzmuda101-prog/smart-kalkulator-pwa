# Pomiar pewności znaków modelu wzorów (2026-12-01)

Decyzja: **NIE IDZIEMY** (próg pewności znaków nie spełnia bramki; zostaje filtr z v1.06.32, bez zmian w `models/formulanet-s/`).

## Cel i bramka
Spec: `docs/superpowers/specs/2026-12-01-pewnosc-znakow-design.md`, plan: `docs/superpowers/plans/2026-12-01-pewnosc-znakow.md`.
Warunek przejścia („idziemy”):
1. Numery tokenów z nowego modelu równe co do jednego ze starym (Python ORT i onnxruntime-web), czas ≤ 105 %.
2. Istnieje próg pewności, który daje **0 cicho złych** na 10 poziomach realistycznych (listopad i granice) **i** **69/69** na czystym listopadzie **i** wyraźnie więcej „od razu dobrze” niż v1.06.32 na `blur08 / down2 / phone` (dziś listopad 41 / 36 / 37) oraz na klatkach iPhone'a.

## 1. Model z wyjściami pewności (`addscores.py`) — wynik techniczny
Do gotowego modelu po `fixshapes.py` dopięto w ciele pętli `Loop` przy jedynym `ArgMax` gałąź `Softmax` → `TopK(2)` (wyjścia skanowane `scores` float32 `[tokeny, 2]` i `alt` int64 `[tokeny]`; `fetch_name_0` bez zmian jako pierwsze wyjście).

- **Tożsamość Python ORT** (`conf-bench.py ident`, fixtures + `lis-clean` + `gr-clean`): **130/130 identyczne tokeny** (0 różnic).
- **Tożsamość onnxruntime-web (WASM)** (wszystkie 34 zbiory: 13 poziomów × 2 PDF-y + 8 klatek iPhone'a): **1699/1699 identyczne tokeny** (0 różnic).
- **Czas odczytu w WASM** (n = 1699): stary mediana 325 ms (suma 1053,2 s), nowy mediana 331 ms (suma 1072,1 s) → **101,8 %** (poniżej limitu 105 %).

Technicznie podejście A działa czysto i bez straty szybkości.

## 2. Rozkład pewności: dobre vs złe (`raw min(p1)` po tokenach > 3 do EOS)
`n_zle*` / `maxZle*` = złe odczyty nie złapane przez tłumacz (`trUnsure`), sąsiednią linię (`otherLine`), `suspect` ani `rootLost`.

### Zestaw listopad 2026 (69)
| poziom | n_ok | minDobre | p10Dobre | n_zle | minZle | maxZle | n_zle* | maxZle* |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| clean | 69 | 0.352 | 0.465 | 0 | - | - | 0 | - |
| blur08 | 68 | 0.311 | 0.502 | 1 | 0.327 | 0.327 | 0 | - |
| blur15 | 33 | 0.360 | 0.417 | 29 | 0.228 | 0.690 | 27 | 0.690 |
| jpeg60 | 67 | 0.154 | 0.384 | 1 | 0.516 | 0.516 | 1 | 0.516 |
| jpeg30 | 68 | 0.088 | 0.337 | 0 | - | - | 0 | - |
| down2 | 62 | 0.234 | 0.373 | 6 | 0.295 | 0.691 | 1 | 0.641 |
| down3 | 20 | 0.311 | 0.354 | 40 | 0.215 | 0.698 | 37 | 0.698 |
| noise | 68 | 0.256 | 0.421 | 1 | 0.500 | 0.500 | 1 | 0.500 |
| dark | 69 | 0.304 | 0.448 | 0 | - | - | 0 | - |
| phone | 62 | 0.132 | 0.375 | 6 | 0.241 | 0.588 | 3 | 0.588 |
| blur25 (ciężki) | 0 | - | - | 14 | 0.085 | 0.528 | 8 | 0.528 |
| jpeg15 (ciężki) | 64 | 0.131 | 0.364 | 1 | 0.181 | 0.181 | 0 | - |
| down4 (ciężki) | 0 | - | - | 40 | 0.127 | 0.488 | 28 | 0.488 |

### Granice 2026 (58)
| poziom | n_ok | minDobre | p10Dobre | n_zle | minZle | maxZle | n_zle* | maxZle* |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| clean | 56 | 0.200 | 0.475 | 2 | 0.305 | 0.531 | 0 | - |
| blur08 | 53 | 0.278 | 0.399 | 4 | 0.353 | 0.684 | 0 | - |
| blur15 | 31 | 0.325 | 0.387 | 23 | 0.271 | 0.705 | 21 | 0.705 |
| jpeg60 | 55 | 0.203 | 0.415 | 3 | 0.324 | 0.516 | 0 | - |
| jpeg30 | 56 | 0.186 | 0.360 | 0 | - | - | 0 | - |
| down2 | 49 | 0.360 | 0.439 | 9 | 0.135 | 0.612 | 4 | 0.612 |
| down3 | 18 | 0.189 | 0.410 | 37 | 0.278 | 0.692 | 34 | 0.692 |
| noise | 55 | 0.203 | 0.390 | 2 | 0.177 | 0.363 | 0 | - |
| dark | 55 | 0.202 | 0.482 | 3 | 0.142 | 0.571 | 0 | - |
| phone | 51 | 0.286 | 0.438 | 5 | 0.133 | 0.467 | 3 | 0.467 |
| blur25 (ciężki) | 0 | - | - | 6 | 0.196 | 0.659 | 2 | 0.226 |
| jpeg15 (ciężki) | 52 | 0.164 | 0.340 | 5 | 0.304 | 0.586 | 2 | 0.586 |
| down4 (ciężki) | 0 | - | - | 26 | 0.063 | 0.478 | 17 | 0.473 |

## 3. Wynik bramki dla progów i zestawów reguł
Punkt odniesienia — **v1.06.32** (`weakCheck` + `rootLost` + `suspect`):
- listopad: cicho złe **2** (`jpeg60 9n`, `noise 9n`), `clean` **69/69**, `blur08` **41**, `down2` **36**, `phone` **37**;
- granice: cicho złe **0**, `clean` **56/58**, `blur08` **30**, `down2` **28**, `phone` **29**;
- klatki iPhone'a (`2026-11-30-23-22-iphone-lap-sam.mp4`):
  - 3 ostre klatki jak w Task 6 (9,5 / 10,0 / 10,5 s, n = 18: 12 dobrych, 3 złe, 3 błędy): **4/12** od razu dobrze, 8 niepewnych dobrych, **0** cicho złych;
  - wszystkie 8 klatek (8,0–11,5 s, n = 48: 19 dobrych, 20 złych, 9 błędów): **7/19** od razu dobrze, 12 niepewnych dobrych, **1** cicho zły (`11.0 3c`, `log_3`/`log_2` zamiast `log_3`/`log_3`, bez `sqrt`, `inkBlur = 1668`, `minConf = 0.385`).

### A) `raw min(p1)` + `rootLost` + `suspect` (bez `weakCheck`)
| próg | lis cz | lis clean | lis b08/d2/ph | gr cz | gr clean | vid8 ok/cz |
|---|---:|---:|---|---:|---:|---|
| 0.40 | 50 | 68/69 | 65 / 54 / 53 | 47 | 54 | 12/19, cz 2 |
| 0.50 | 24 | 55/69 | 63 / 42 / 36 | 26 | 44 | 6/19, cz 0 |
| 0.60 | 8 | 39/69 | 45 / 20 / 23 | 8 | 31 | 1/19, cz 0 |
| 0.65 | 3 | 38/69 | 41 / 16 / 16 | 5 | 26 | 0/19, cz 0 |
| 0.70 | **0** | **29/69** | 28 / 12 / 10 | 1 | 22 | 0/19, cz 0 |
| 0.75 | **0** | **26/69** | 24 / 8 / 9 | **0** | 15 | 0/19, cz 0 |

### B) `raw min(p1)` + `WEAK_HARD` (`inkBlur < 1000`, bez reguły `sqrt < 5500`) + `rootLost` + `suspect`
| próg | lis cz | lis clean | lis b08/d2/ph | gr cz | gr clean | vid8 ok/cz |
|---|---:|---:|---|---:|---:|---|
| 0.40 | 6 | 68/69 | 65 / 54 / 53 | 6 | 54 | 12/19, cz 2 |
| 0.50 | 4 | 55/69 | 63 / 42 / 36 | 3 | 44 | 6/19, cz 0 |
| 0.60 | 1 | 39/69 | 45 / 20 / 23 | 1 | 31 | 1/19, cz 0 |
| 0.65 | **0** | **38/69** | 41 / 16 / 16 | **0** | 26 | 0/19, cz 0 |

### C) Pominięcie par typograficznych (`nocosm`: spacje, `\left`/`\Big`, `\to`/`\rightarrow`, itp.) + `WEAK_HARD` + `rootLost` + `suspect`
| próg | lis cz | lis clean | lis b08/d2/ph | gr cz | gr clean | vid8 ok/cz |
|---|---:|---:|---|---:|---:|---|
| 0.45 | 5 | 68/69 | 66 / 58 / 57 | 5 | 54 | 14/19, cz 2 |
| 0.50 | 4 | 66/69 | 65 / 56 / 55 | 4 | 50 | 12/19, cz 0 |
| 0.60 | 1 | 57/69 | 60 / 46 / 49 | 2 | 46 | 8/19, cz 0 |
| 0.65 | **0** | **56/69** | 60 / 39 / 45 | 1 | 45 | 8/19, cz 0 |
| 0.75 | **0** | **47/69** | 52 / 32 / 42 | **0** | 39 | 5/19, cz 0 |

### D) Tylko tokeny treściowe (cyfry, litery, operatory, `[ ]`, `sqrt`, `EOS`) + `WEAK_HARD` + `rootLost` + `suspect`
| próg | lis cz | lis clean | lis b08/d2/ph | gr cz | gr clean | vid8 ok/cz |
|---|---:|---:|---|---:|---:|---|
| 0.50 | 5 | 68/69 | 66 / 59 / 59 | 4 | 52 | 13/19, cz 4 |
| 0.60 | 2 | 61/69 | 64 / 53 / 57 | 2 | 49 | 12/19, cz 2 |
| 0.70 | 1 | 59/69 | 61 / 48 / 55 | **0** | 47 | 11/19, cz 2 |
| 0.85 | **0** | **55/69** | 55 / 36 / 51 | **0** | 43 | 9/19, cz 1 |

### E) Pełny `weakCheck` (v1.06.32) + `raw min(p1)` (próba złapania tylko 2 ostatnich cicho złych)
Aby złapać `lis jpeg60 9n` (`0.516`) i `lis noise 9n` (`0.500`), potrzeba progu `T = 0.55`, przy którym `lis-clean` spada z **69/69** do **45/69** (dla `content` / `nocosm` do **62–64/69**, bo `lis-clean 5g` ma pewność **0.447** na cyfrze `4`).

### F) Inne miary ogólne (bez `weakCheck`, przy progu zachowującym 69/69 na `lis-clean`)
- `raw min(p1)`: `clean_min = 0.3522` → ucieka 113/132 złych (12 z `blur >= 1000`).
- `min(p1 - p2)`: `clean_min = 0.0081` → ucieka 127/132 złych (13 z `blur >= 1000`).
- średnia geometryczna `gmean(p1)`: `clean_min = 0.9460`, `bad_max = 0.9874` → ucieka 84/132 złych (12 z `blur >= 1000`).
- suma niepewności `sum(1 - p1)`: `clean_max = 3.3035`, `bad_min = 0.9263` → ucieka 81/132 złych (12 z `blur >= 1000`).

## 4. Dlaczego pewność znaków nie działa jako bramka
1. **Model myli się pewnie:** na rozmytym albo pomniejszonym obrazie znika mały stopień pierwiastka (`∛`/`∜`) albo cyfra i model czyta zwykły `sqrt` z pewnością **0.70–0.996** na każdym znaku treściowym (np. `lis blur15 5d` 0.956, `gr phone 5d` 0.929, `lis phone 9n` 0.837).
2. **Model waha się na dobrych czystych wzorach:**
   - często między równoważnymi zapisami LaTeXa (`\to` vs `\rightarrow`, `\left` vs `\Big`, spacje) z pewnością 0.35–0.55;
   - także na prawdziwej cyfrze: na czystym `lis-clean 5g` (`∜`) cyfra `'4'` ma pewność **0.447** (alt `']'` 0.325) — **mniej** niż na błędnym `lis-noise 9n` (`∜(x+1)` zamiast `∜(x+13)`: najniższy token `'}'` 0.500, alt `'3'` 0.443) i `lis-jpeg60 9n` (najniższy `'-'` 0.516; `'}'` vs `'3'` 0.703).
3. **Co daje się zauważyć na przyszłość:** w obu przypadkach zjedzonej cyfry (`9n` na `jpeg60` i `noise`) drugą propozycją modelu w miejscu błędu była dokładnie zgubiona cyfra `'3'` (p2 = 0.27 i 0.44). Dane `scores`/`alt` mogą więc kiedyś pomóc w podpowiedziach poprawy na karcie „sprawdź”, ale **nie** potrafią same odróżnić dobrego odczytu od złego.

## 5. Wniosek
- **Decyzja: nie idziemy** z nowym modelem ani progiem `CONF_MIN`. Zostaje obecny filtr z v1.06.32 (0 zmian w `models/formulanet-s/`, bez zmuszania użytkowników do ponownego pobierania 53 MB).
- Co dalej (do decyzji Mateusza):
  1. Zostać przy v1.06.32 i przejść do następnego etapu (**poprawa obrazu w trudnych warunkach** — prostowanie, światło, ostrość; albo inny z kolejki: animacje skanera, klawiatura).
  2. Jeśli zmniejszenie liczby „sprawdź” na iPhonie jest priorytetem mimo tego wyniku: opcja B ze speca (rozbicie modelu + wyszukiwanie wiązką — wolniejsze na telefonie i większa praca, bez gwarancji) albo łagodniejszy próg w obecnym filtrze (świadomy kompromis: mniej „sprawdź” kosztem kilku cicho złych `∛/∜ → sqrt`).
