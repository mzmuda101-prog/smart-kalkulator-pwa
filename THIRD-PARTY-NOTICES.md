# Cudze części w Smart Kalkulatorze

Smart Kalkulator: Copyright (c) 2026 mzmuda101-prog, licencja GNU AGPL w wersji 3 (`AGPL-3.0-only`, plik [LICENSE](LICENSE)).
Kod źródłowy: <https://github.com/mzmuda101-prog/smart-kalkulator-pwa>

Rzeczy wymienione niżej mają swoich autorów i zostają na swoich licencjach. Każdą licencję sprawdzono 2026-12-21 w źródle
(plik LICENSE projektu, karta modelu albo dane w samym pliku). Według [listy licencji FSF](https://www.gnu.org/licenses/license-list.en.html)
MIT (Expat), ISC i Apache-2.0 są zgodne z GPLv3, a więc i z AGPLv3 (par. 13); fonty na OFL można rozprowadzać razem z programem.

## 1. W aplikacji (trafia na telefon użytkownika)

| Co | Gdzie | Licencja | Tekst licencji | Zmiany |
|---|---|---|---|---|
| [Texo / FormulaNet](https://github.com/alephpi/Texo), wagi modelu, (C) 2025-present Sicheng Mao | `models/texo-int8/` | AGPL-3.0 | [LICENSE](LICENSE), [opis](models/texo-int8/LICENSE.txt) | tak: int8, podział na kawałki (`scripts/formula-onnx/pack-texo.py`) |
| [PP-FormulaNet-S](https://huggingface.co/PaddlePaddle/PP-FormulaNet-S), wagi i słownik, (c) 2016 PaddlePaddle Authors | `models/formulanet-s/` | Apache-2.0 | [plik](models/formulanet-s/LICENSE.txt) | tak: ONNX, int8, podział na kawałki (`scripts/formula-onnx/`) |
| [ONNX Runtime Web](https://github.com/microsoft/onnxruntime) 1.31.1, (c) Microsoft | `vendor/onnxruntime-web/` | MIT | [plik](vendor/onnxruntime-web/LICENSE), [jego własne części](vendor/onnxruntime-web/ThirdPartyNotices.txt) | nie |
| [pdf.js](https://github.com/mozilla/pdf.js) 6.3.289, (c) Mozilla Foundation | `vendor/pdfjs/` | Apache-2.0 | [plik](vendor/pdfjs/LICENSE) | nie |
| [MathLive](https://github.com/arnog/mathlive) 0.111.4, (c) Arno Gourdol | `vendor/mathlive/` | MIT | [plik](vendor/mathlive/LICENSE.txt) | nie |
| [Fonty KaTeX](https://github.com/KaTeX/katex-fonts), (c) Design Science, Khan Academy | `vendor/mathlive/fonts/` | OFL 1.1 (zapis w samych fontach), repozytorium MIT | [plik](vendor/mathlive/fonts/LICENSE.txt) | nie |
| [decimal.js](https://github.com/MikeMcl/decimal.js) 10.6.0, (c) Michael Mclaughlin | `js/vendor/decimal.js` | MIT | [plik](js/vendor/decimal.LICENSE.txt) | nie |
| Biblioteka standardowa [Rusta](https://github.com/rust-lang/rust), dlmalloc, hashbrown | w środku `js/wasm/formula-image.wasm` | MIT albo Apache-2.0 | [plik](js/wasm/LICENSE.txt) | nie |
| Ikony [Lucide](https://github.com/lucide-icons/lucide), część z [Feather](https://github.com/feathericons/feather) | `index.html` (symbole SVG `i-…`) | ISC, Feather: MIT | [niżej](#lucide-i-feather) | tak: kształty wg Lucide, ścieżki uproszczone |
| [number-flow](https://github.com/barvian/number-flow) 0.6.2, (c) Maxwell Barvian | wzór dla `js/nf-engine.js` (ten sam interfejs, krzywa ruchu i nazwy stylów) | MIT | [niżej](#number-flow) | tak: silnik napisany od nowa |

`js/wasm/formula-image.wasm` powstaje z kodu w `rust/formula-image/`, który nie używa żadnych zewnętrznych pakietów.
Oryginalne wagi Texo (przed kwantyzacją) są pod adresem <https://huggingface.co/alephpi/FormulaNet>.
Wagi w `models/texo-int8/` zostają na AGPL-3.0. Osobno, 2026-12-22, Sicheng Mao zgodził się na udostępnienie w tej aplikacji douczonych wag Texo
na CC BY-NC-SA 4.0 (z autorstwem Sichenga Mao i Texo); takiego modelu aplikacja dziś nie zawiera. Szczegóły: [notatka](docs/superpowers/research/licencje-modelu-2026-12.md).
Biblioteki w `vendor/` i `js/vendor/` porównano sumą SHA-256 z paczkami npm: są identyczne.

## 2. Dane w aplikacji i z sieci

| Co | Skąd | Warunki |
|---|---|---|
| Masy atomowe (`js/chem-elements.js`) | [CIAAW](https://ciaaw.org/abridged-atomic-weights.htm), [PubChem](https://pubchem.ncbi.nlm.nih.gov/) | same liczby (fakty), podajemy źródło |
| Pogoda, wyszukiwanie miejsc | [Open-Meteo](https://open-meteo.com/en/licence) | CC BY 4.0, darmowe API tylko do użytku niekomercyjnego |
| Trasy | serwer pokazowy [OSRM](https://github.com/Project-OSRM/osrm-backend/wiki/Demo-server) (FOSSGIS), dane (c) [OpenStreetMap contributors](https://www.openstreetmap.org/copyright) | ODbL, tylko użytek niekomercyjny, do 1 zapytania na sekundę |
| Kursy walut, krypto, akcje | NBP, Frankfurter (EBC), Coinbase, Yahoo Finance | warunków tych serwisów nie sprawdzono, patrz punkt 4 |

## 3. Tylko w repozytorium (nie trafia do aplikacji)

| Co | Gdzie | Stan |
|---|---|---|
| Wydruki wzorów z matplotlib: fonty DejaVu i Computer Modern osadzone w PDF | `test/fixtures/formulas/*.pdf` | osadzone fragmenty fontów, pliki zrobione przez `scripts/formula-onnx/render-fixtures.py` |
| Lista zdjęć kontrolnych HME100K | `scripts/scanner-dataset/obce-01.json` | tylko numery i sumy kontrolne; zdjęć ani wzorów z tej bazy w repozytorium nie ma |
| Stopnie utlenienia do testów | `test/fixtures/chem-ox-states.json` | krótkie fakty z OpenStax Chemistry 2e; książka jest dziś na CC BY-NC-SA 4.0, tekstu z niej nie kopiujemy |
| Narzędzia npm (Biome, TypeScript, Playwright, math.js, fast-check) | `package.json` | pobierane przez npm, nie są w repozytorium |

Logo (`assets/img/logo-*.png`, chmury i litera „M”) oraz lista zadań na zdjęciach `test/fixtures/formulas/klatka*.png`
(przykłady z niej są też w `scripts/limits-reference/zestaw-listopad.txt`) są w całości autora aplikacji.

Zdjęcia pisma w `docs/` i zrzuty ekranu w `docs/images/` pochodzą z tej aplikacji i od jej autora.

## 4. Czego nie udało się potwierdzić

- `assets/svg/rotation-unlock-svgrepo-com.svg`: ikona z SVG Repo. Strona nie podała licencji przy sprawdzaniu. Aplikacja jej nie używa.
- Warunki korzystania z danych Yahoo Finance, Coinbase, NBP i Frankfurtera.
- Pełny skład pliku `ort-wasm-simd-threaded.wasm`. Podajemy oficjalne zestawienie Microsoftu dla tej wersji.

## Teksty licencji

### Lucide i Feather

```text
ISC License

Copyright (c) 2026 Lucide Icons and Contributors

Permission to use, copy, modify, and/or distribute this software for any
purpose with or without fee is hereby granted, provided that the above
copyright notice and this permission notice appear in all copies.

THE SOFTWARE IS PROVIDED "AS IS" AND THE AUTHOR DISCLAIMS ALL WARRANTIES
WITH REGARD TO THIS SOFTWARE INCLUDING ALL IMPLIED WARRANTIES OF
MERCHANTABILITY AND FITNESS. IN NO EVENT SHALL THE AUTHOR BE LIABLE FOR
ANY SPECIAL, DIRECT, INDIRECT, OR CONSEQUENTIAL DAMAGES OR ANY DAMAGES
WHATSOEVER RESULTING FROM LOSS OF USE, DATA OR PROFITS, WHETHER IN AN
ACTION OF CONTRACT, NEGLIGENCE OR OTHER TORTIOUS ACTION, ARISING OUT OF
OR IN CONNECTION WITH THE USE OR PERFORMANCE OF THIS SOFTWARE.

---

The following Lucide icons are derived from the Feather project:

airplay, alert-circle, alert-octagon, alert-triangle, aperture, arrow-down-circle, arrow-down-left, arrow-down-right, arrow-down, arrow-left-circle, arrow-left, arrow-right-circle, arrow-right, arrow-up-circle, arrow-up-left, arrow-up-right, arrow-up, at-sign, calendar, cast, check, chevron-down, chevron-left, chevron-right, chevron-up, chevrons-down, chevrons-left, chevrons-right, chevrons-up, circle, clipboard, clock, code, columns, command, compass, corner-down-left, corner-down-right, corner-left-down, corner-left-up, corner-right-down, corner-right-up, corner-up-left, corner-up-right, crosshair, database, divide-circle, divide-square, dollar-sign, download, external-link, feather, frown, hash, headphones, help-circle, info, italic, key, layout, life-buoy, link-2, link, loader, lock, log-in, log-out, maximize, meh, minimize, minimize-2, minus-circle, minus-square, minus, monitor, moon, more-horizontal, more-vertical, move, music, navigation-2, navigation, octagon, pause-circle, percent, plus-circle, plus-square, plus, power, radio, rss, search, server, share, shopping-bag, sidebar, smartphone, smile, square, table-2, tablet, target, terminal, trash-2, trash, triangle, tv, type, upload, x-circle, x-octagon, x-square, x, zoom-in, zoom-out

The MIT License (MIT) (for the icons listed above)

Copyright (c) 2013-present Cole Bemis

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

### number-flow

```text
MIT License

Copyright (c) 2024 Maxwell Barvian

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```
