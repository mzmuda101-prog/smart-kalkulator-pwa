# Skaner w trudnych warunkach + baza pod zeszyt — pomiar (2026-12-01)

Spec: `docs/superpowers/specs/2026-12-01-skaner-trudne-warunki-design.md`
Plan: `docs/superpowers/plans/2026-12-01-skaner-trudne-warunki.md`

Nowe deterministyczne poziomy w `scripts/formula-onnx/degrade.py`:
- `rot6`: obrót ±6° na białym rozszerzonym płótnie,
- `persp`: zwężenie góry o 6 % bezpośrednio na wycinku + obrót ±3°,
- `shadow`: mocny ukośny cień (spadek do ~0,42 po jednej stronie) + ciepłe światło lampy + szum σ = 3,
- `grid`: niebieska kratka zeszytowa RGB `(170, 200, 235)` co 20 px,
- `dots`: kremowe tło `(248, 246, 238)` + jasnoszare kropki `(195, 193, 186)` co 18 px, promień 1,5 px.

Lokalny zestaw odręczny (poza gitem): `test/fixtures-local/zeszyt-mateusza/crops/` — 16 zadań (`1a..4f`) z `05_Przygotowanie_do_kolokwium_1.pdf` (kremowy papier w kropki, czarne pismo ręczne Mateusza), wzorzec `test/fixtures-local/zeszyt-mateusza/zestaw.json`.

## 1. Diagnoza nagrania iPhone'a (`2026-12-01-15-03-iphone-skaner.mp4`)
- Na klatkach 06–17 s ramka ma **co do piksela identyczne współrzędne** (`x=360..794, y=1376..1467`, `434×91` na 1290×2796) mimo powolnego przesuwania telefonu między wzorami `3(c)` → `4(a)` → `3(d)` → `3(b)`.
- Przyczyna (bug w `keepRect` w `js/scanner-auto.js`): `cross` to zawsze środek sceny, a przy powolnym ruchu po białej stronie `diff < MOVE_BIG` (25), więc `keepRect(st.snapRect, cross, diff)` zwracało zawsze `true` i zamrażało rozmiar pierwszego wzoru (`3(c)`), ucinając prawy brzeg szerszego `4(a)` oraz górę i dół wyższego `3(b)`.
- Naprawa: `keepRect` w Task 4 dostaje także nowo wykryty prostokąt `next` i trzyma starą ramkę tylko, gdy pokrycie IoU ≥ 0,70 (ten sam wzór, drobne drgnięcie).
- Wysokości czystych wycinków PDF 2×: min 40 px (listopad), min 41 px (granice), nagrania iPhone'a 23:22: 54–105 px → próg `SMALL_H = 28` px bezpiecznie odrzuca za daleki kadr bez blokowania normalnych zdjęć.

## 2. Baseline — stan wyjściowy (v1.06.32, `WEAKCHECK=1`, kod apki)

### Zestaw listopad 2026 (69)
| poziom | dobrze od razu | niepewne dobre | niepewne złe | błąd | cicho złe | n |
|---|---:|---:|---:|---:|---:|---:|
| rot6 | 64 | 2 | 0 | 1 | 2 | 69 |
| persp | 68 | 0 | 0 | 0 | 1 | 69 |
| shadow | 66 | 1 | 1 | 1 | 0 | 69 |
| grid | 1 | 4 | 23 | 33 | 8 | 69 |
| dots | 13 | 0 | 8 | 27 | 21 | 69 |

### Granice 2026 (58)
| poziom | dobrze od razu | niepewne dobre | niepewne złe | błąd | cicho złe | n |
|---|---:|---:|---:|---:|---:|---:|
| rot6 | 52 | 2 | 3 | 1 | 0 | 58 |
| persp | 54 | 0 | 3 | 0 | 1 | 58 |
| shadow | 54 | 1 | 1 | 0 | 2 | 58 |
| grid | 2 | 4 | 15 | 29 | 8 | 58 |
| dots | 18 | 0 | 8 | 24 | 8 | 58 |

### Notatki odręczne Mateusza (`zeszyt-mateusza`, 16 zadań na papierze w kropki)
- v1.06.32: **0/16** od razu dobrze, 0 niepewnych dobrych, 8 niepewnych złych, 6 błędów, **2 cicho złe** (`1c`, `3d`).

## 3. Po Task 2: wzmocnione `whitenBackground` + `cleanPaper` (`WEAKCHECK=1`)
Zmiany:
- `whitenBackground`: negatyw ciemnego motywu tylko gdy `q(0.75) < 130` (połowa kartki w cieniu nie odpala już negatywu); kafelek tła bierze własny 90. centyl (sąsiada tylko przy zalaniu czarnym tuszem `< 40`), więc cień wyrównuje się do bieli bez rozjaśniania przez sąsiednie światło.
- `cleanPaper`: usuwa niebieską kratkę (`B - R >= 22 && R >= 140 && G >= 165 && B >= 190`) i blade izolowane kropki tła (`175 <= luma < 240`, brak tuszu `< 175` w promieniu `R = 2`, co najmniej 3 z 4 punktów w odległości `D = 4` są tłem `>= max(240, luma + 16)` — zero halo na cieniu, zachowane ciemne kropki mnożenia i ciemnoniebieski długopis). Wpięte w workerze i przed wykrywaniem w `js/scanner.js`.

| zestaw | poziom | przed (ok / bł / cichoZłe) | po Task 2 (ok / bł / cichoZłe) |
|---|---|---:|---:|
| listopad (69) | clean | 69 / 0 / 0 | **69** / 0 / 0 |
| listopad (69) | shadow | 66 / 1 / 0 | **67** / 0 / 1 (`9n`) |
| listopad (69) | grid | 1 / 33 / 8 | **68** (+1 niepD) / 0 / **0** |
| listopad (69) | dots | 13 / 27 / 21 | **66** / 0 / **3** |
| granice (58) | clean | 56 / 0 / 0 | **56** / 0 / 0 |
| granice (58) | shadow | 54 / 0 / 2 | **57** / 0 / **0** |
| granice (58) | grid | 2 / 29 / 8 | **55** / 0 / **0** |
| granice (58) | dots | 18 / 24 / 8 | **57** / 1 / **0** |

Notatki odręczne (`zeszyt-mateusza`, 16): 0/16 dokładnych (ten sam sufit `PP-FormulaNet-S` na piśmie ręcznym — potrzebny model HMER w kolejnym etapie), ale zniknęły śmieci z kropek (`sin`, `c d o t s`) i wyraźnie poprawiła się struktura odczytów wielomianów (`1a`, `1c`).

## 4. Po Task 3: prostowanie kąta (`deskew`)
- Pomiar przy progu `1,5°`: na `rot6` (±6°) wyraźny zysk (listopad `64 → 65 ok + 2 niepD`, błędy `1 → 0`, cicho złe `2 → 0`; granice błędy `1 → 0`, dobrze `54 → 55`), ale na `persp` (±3°) interpolacja dwuliniowa lekko zmiękczyła 1-px kreski (listopad `68 → 64`, cicho złe `1 → 2`).
- Wniosek i zmiana: próg włączenia `deskew` podniesiony z `1,5°` do **`4°`** (model sam dobrze czyta 2–3°, prostujemy wyraźne przechyły ≥ 4°). Dodatkowy shear niepotrzebny (na `persp` bez obrotu mamy `68/69` i `54/58`).
- Czasy całego preprocessingu (`whitenBackground` + `cleanPaper` + `trimEdgeBlobs` + `lineCandidates` + `deskew`) w Node:
  - `lis-rot6`: mediana **2,1 ms**, p90 **5,0 ms**, max **21,8 ms** (budżet ≤ 60 ms),
  - `lis-grid` / `shadow` / `dots`: mediana **0,9–1,1 ms**, max **3,9 ms**.

## 5. Końcowa bramka regresji (wszystkie 10 dotychczasowych + 5 nowych poziomów, `WEAKCHECK=1`)

### Zestaw listopad 2026 (69): v1.06.32 → v1.06.33
| poziom | v1.06.32 (ok / bł / cichoZłe) | v1.06.33 (ok / niepD / bł / cichoZłe) | uwaga |
|---|---:|---:|---|
| clean | 69 / 0 / 0 | **69** / 0 / 0 / **0** | bez zmian |
| blur08 | 41 / 0 / 0 | **41** / 27 / 0 / **0** | bez zmian |
| blur15 | 0 / 7 / 0 (33 dobrze) | **0** / 36 / 3 / **0** | +3 dobrze (33 → 36), błędy 7 → 3 |
| jpeg60 | 65 / 1 / 1 | **66** / 1 / 1 / **1** | +1 ok |
| jpeg30 | 67 / 1 / 0 | **67** / 0 / 1 / **0** | bez zmian |
| down2 | 36 / 1 / 0 | **35** / 25 / 2 / **0** | 0 cicho złych |
| down3 | 0 / 9 / 0 | **0** / 19 / 12 / **0** | 0 cicho złych |
| noise | 68 / 0 / **1** | **69** / 0 / 0 / **0** | cicho złe `9n` zniknęło (1 → 0) |
| dark | 68 / 0 / 0 | **68** / 1 / 0 / **0** | bez zmian |
| phone | 37 / 1 / 0 | **35** / 25 / 2 / **0** | 0 cicho złych |
| **rot6 (nowy)** | 64 / 1 / 2 | **65** / 2 / 0 / **0** | błędy 1 → 0, cicho złe 2 → 0 |
| **persp (nowy)** | 68 / 0 / 1 | **68** / 0 / 0 / **1** | próg deskew 4° (bez zmiękczania 3°) |
| **shadow (nowy)** | 66 / 1 / 0 | **67** / 0 / 0 / **1** (`9n`) | błędy 1 → 0 |
| **grid (nowy)** | 1 / 33 / 8 | **68** / 1 / 0 / **0** | 1 → 69 dobrze, 0 cicho złych |
| **dots (nowy)** | 13 / 27 / 21 | **66** / 0 / 0 / **3** | 13 → 66 dobrze, cicho złe 21 → 3 |

Suma cicho złych na 10 dotychczasowych poziomach realistycznych listopad: **2 → 1** (poprawa na `noise`).

### Granice 2026 (58): v1.06.32 → v1.06.33 (kluczowe i nowe poziomy)
| poziom | v1.06.32 (ok / bł / cichoZłe) | v1.06.33 (ok / niepD / bł / cichoZłe) |
|---|---:|---:|
| clean | 56 / 0 / 0 | **56** / 0 / 0 / **0** |
| blur08 | 30 / 1 / 0 | **30** / 23 / 1 / **0** |
| down2 | 28 / 0 / 0 | **28** / 21 / 0 / **0** |
| phone | 29 / 2 / 0 | **29** / 24 / 1 / **0** |
| **rot6 (nowy)** | 52 / 1 / 0 | **52** / 3 / 0 / **1** |
| **persp (nowy)** | 54 / 0 / 1 | **54** / 0 / 0 / **1** |
| **shadow (nowy)** | 54 / 0 / 2 | **57** / 0 / 0 / **0** |
| **grid (nowy)** | 2 / 29 / 8 | **55** / 0 / 0 / **0** |
| **dots (nowy)** | 18 / 24 / 8 | **57** / 0 / 1 / **0** |



