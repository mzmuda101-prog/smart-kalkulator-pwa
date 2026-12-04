# TODO / Do przemyślenia

## Długi wzór na rysunku jest za mały (Mateusz, 2026-11-23) — na później, najpierw plan

Problem: rysunek obok pola zmniejsza się, żeby się zmieścić; długa całka albo granica jest ledwo czytelna.
Pomysł Mateusza: schować zapis tekstowy i edytować wprost na rysunku. Możliwe drogi (od najmniejszej):
- [ ] A. Rysunek nie schodzi poniżej czytelnego rozmiaru: zamiast się zmniejszać, zajmuje cały wiersz albo przewija się w bok
      (z widocznym znakiem, że jest więcej). Mała zmiana, od razu pomaga.
- [ ] B. Stuknięcie w rysunek → powiększony podgląd na cały ekran (tylko do czytania).
- [ ] C. Edycja na rysunku (edytor 2D): `vendor/mathlive` umie nie tylko rysować, ale też edytować (mathfield). Tekst zostaje
      źródłem prawdy (rysunek → `latexToExpr` → tekst), więc parser, historia i notatnik się nie zmieniają. Do ustalenia:
      czy tekst chowamy całkiem, czy przełącznik „tekst / wzór”; klawiatura „Wzory” na telefonie; kursor i zaznaczanie.
Kolejność do decyzji: A teraz, C jako cel po klawiaturze „Wzory” i podręczniku.

## Granice — odłożone drobiazgi (etap 1, v1.04.87)

Żaden nie daje złego wyniku — najwyżej „Jeszcze tego nie rozwiążę” albo nieładny zapis kroku.

- [ ] Wygląd kroków: `√(4n²+2)` jako `√2√(2n²+1)`; `(h)(h + 4)/(h)`; `(x − 1)` powtórzone zamiast `(x − 1)²⁴`;
      mieszany zapis `∜(…)` i `(…)^(3/4)`; pierwsza linia po przekształceniu (`−(cos x − 1)/x²` zamiast `(1 − cos x)/x²`)
- [ ] Brak znacznika `[1^∞]` / `[∞ − ∞]`, gdy granice jednostronne są różne
- [ ] `ln(x) − ln(2x)` przy ∞ daje `ln(1/2)` zamiast `−ln 2`; `ln x − ln x²` przy ∞ → NOPE
- [ ] `lim x→−8 ∛x` → NOPE (cPow nie liczy pierwiastka nieparzystego z liczby ujemnej; to samo `∛(x³+x)/x` przy −∞)
- [ ] `√(x²)/x` przy ±∞ → NOPE (skutek poprawnej osłony |x|)
- [ ] `ln(x)/x^0.001` — sprawdzenie liczbowe nie odróżnia tak wolnych funkcji (próbki do 10¹⁸)
- [ ] Cele `π`, `1/2` w zapisie granicy — nierozpoznawane
- [ ] Wynik ±∞ trafia do `ans` jako Infinity (app.js, `STATE.calc.ans`)
- [ ] Bardzo złożone zadania (`tan(tan x) − sin(sin x)`) przekraczają budżet pracy → NOPE
- [ ] Sprawdzić szybkość na prawdziwym telefonie (pomiary tylko z Maca)

## Granice — luki silnika (z testów klawiatury „Wzory”, 2026-11-22)

- [ ] `lim n→∞ (2/n)^n` (= 0, podstawa → 0, wykładnik → ∞) — „Jeszcze tego nie rozwiążę”; reguła [0^∞] = 0

## Kroki rozwiązań — pomysły na później

- [ ] Wzory w krokach: wyróżnione miejsce użycia znanego wzoru (a² − b², wzór na e, tablica całek…),
      stuknięcie → dymek z wzorem, „po co tu” i poziomem szkoły (spec §5.12; po klawiaturze 5.9)

## Skaner — z pomiaru udawanych zdjęć (spec §5.10b, 2026-11-22)

- [x] **Dwa wzory w ramce**: zostaje wzór najbliżej środka (v1.04.94; ramka +30%: 18 → 37/58)
- [ ] Ramka +30% nadal 37/58: reszta to zgubione „lim” i skrawki etykiet — sprawdzić na zdjęciach z telefonu
- [ ] Ramka za ciasna (42/58): podpowiedź „ramka ucina wzór”, gdy tusz dotyka góry/dołu na dużej długości
- [ ] Potwierdzić na prawdziwych zdjęciach z telefonu (odbicia, zagięcia, pismo nie z PDF)

## Skaner — odłożone drobiazgi (etap 3, v1.04.91)

Z recenzji zadań; żaden nie psuje odczytu w zwykłym użyciu.

- [ ] Cała apka offline dopiero po 2. wizycie online: SWR w `sw.js` bez `ignoreSearch`, a strona prosi `?v=`
      (przy tej poprawce wrócić `?v` do skryptów skanera albo precache z `cache: 'reload'`)
- [ ] Pamięć: szczyt w workerze = 2× model (części + złożony bufor); `readParts` trzyma 6×10 MB naraz;
      `stretched()`/`trimEdgeBlobs` duże bufory przy ogromnej plamie; brak limitu dla wycinka 1×3000
- [ ] Silnik ORT w cache bez wersji — zmiana modelu/ORT = podbić `MODELS_CACHE` (komentarz jest)
- [ ] QuotaExceeded na iOS jako ogólny błąd; `remove()` nieatomowe; wyścig `status()` przy szybkim otwieraniu ustawień
- [ ] Dostępność okien: fokus po ukryciu przycisku/po błędzie, `aria-describedby`, uchwyty ramki jako button bez Enter/Space
- [ ] Twarde kolory: przyciemnienie `rgba(15,23,42,…)`, `::backdrop`, tło wideo `#000`
- [ ] Kamera: błąd latarki bez informacji; podgląd bez `requestVideoFrameCallback` (rysuje 60 Hz); podwójne stuknięcie
      podczas leniwego ładowania → `open()` 2×
- [ ] PDF 100+ stron: przewinięte miniatury zostają w pamięci (~13 MB/100 stron)
- [ ] Negatyw ciemnego motywu: wycinek > 50% tuszu odwracany; ciemny ekran z < 1% jasnych kresek nieodwracany
- [ ] Testy: COEP przez `requestfailed`, brak testu bez `navigator.mediaDevices`, położenie wycinka (nie tylko proporcje),
      skrypt `npm run serve` nadal na `python http.server` (bez COOP/COEP)
- [ ] CSP strony: sprawdzić, czy `'wasm-unsafe-eval'` i `worker-src blob:` są potrzebne na stronie (ORT działa w workerze)

## Funkcje online na żądanie (zrobione z wyjątkiem lotów)

- [x] **Pogoda** (`pogoda w Paryżu`, `pogoda jutro`, `odczuwalna w …`, `temperatura w … na F` — Open-Meteo, cache 30 min)
- [x] **Dojazd i odległość** (`czas dojazdu z A do B autem/rowerem/pieszo`, `odległość z A do B` — Open-Meteo + OSRM, cache 7 dni)
- [x] **Dowolne miejscowości** (`czas w Chamonix` — geokoder Open-Meteo, cache 30 dni; znane miasta zostają offline)
- [x] **Akcje / ETF / krypto** (`$AAPL`, `25 * $AAPL w PLN`, `akcje CDR.WA`, `1 BTC na PLN` — `/api/quote` + Coinbase, cache 15 min)
- [x] **Bezpieczeństwo offline-first:** zero zapytań bez komendy, debounce 450 ms, komunikat offline bez sieci, przełącznik w Ustawieniach
- [ ] **Loty na żywo** (`lot BA117`): wymaga płatnego klucza API (AeroDataBox / AviationStack) — do dodania dopiero po podpięciu klucza w zmiennych środowiskowych Vercela.

## AI — wąska, bezpieczna integracja (pomysł na przyszłość)

**Status:** do przemyślenia, NIE priorytet. Rdzeń liczenia zostaje deterministyczny (parser regułowy + testy baseline).

Zakres — tylko jako *fallback*, gdy parser nic nie rozpozna:

- Malutki model intent-classification (np. Hugging Face `transformers.js` pipeline) tłumaczący
  swobodne zdanie użytkownika na ISTNIEJĄCĄ komendę parsera — z podglądem przed wykonaniem.
- Zasady bezpieczeństwa: opt-in w ustawieniach, lazy-load wag (nie blokuje startu PWA),
  działanie w Web Workerze, model nigdy nie liczy sam — tylko mapuje na komendę.
- Alternatywa bez transformers: Web Speech API do dyktowania wyrażeń.

Powody ostrożności: PWA offline-first, start < 1 s, deterministyczne wyniki — duże wagi
(30–300 MB) i niedeterminizm LLM są sprzeczne z główną wartością aplikacji.

## Parser — luki względem Raycast (tryb Standard)

### Naprawione (v0.99.28)

- [x] `sin(30 deg)` — liczy w stopniach (resolveTrigDegrees przed jednostkami)
- [x] `2,5k zł` — expandNumericShorthands przed resolveCalcCurrency
- [x] `19m + 47%` — wynik w jednostce roboczej (pierwsza wpisana), nie w bazie mm

### Naprawione (v0.99.29)

- [x] Trygonometria odwrotna/hiperboliczna: `asin`, `acos`, `atan`, `sinh`, `cosh`, `tanh`, `cot`, `csc`
      (+ warianty stopniowe `sind`, `cosd`, `tand`, `asind`…).
- [x] Shorthand walutowy: `1k usd`, `usd 1k` (+ `2,5k zł` z v0.99.28).
- [x] Dzień tygodnia + offset: `poniedziałek za 3 tygodnie` (`monday in 3 weeks`).
- [x] Procent upływu okresu: `ile % dnia`, `ile % roku minęło` (`day percentage`, `year %`).
- [x] Różnica procentowa między wartościami: `różnica % między 30 a 90`.
- [x] ISO 8601 Zulu: `2026-03-15T14:30:00Z`.
- [x] Czytelny timespan: `145 min` → „2 h 25 min" (tekst w polu wyniku).

### Naprawione (v1.03)

Poprawność (to, czego silnik NIE liczył albo liczył źle):

- [x] Algebra wymiarowa: `5 km * 5 km` → km² (było „25 km"), `10 m / 2 s` → m/s (było ∅),
      `60 km/h * 2 h` → km (było ∅), `6 kg / 2 m^3` → kg/m³. Moduł `js/quantity-algebra.js`.
- [x] Skracanie jednostek: `10 km / 2 km` = 5, nie „5 km". Też dla walut, również
      krzyżowo: `100 usd / 20 eur` = 4,59 (było „18,14 zł").
- [x] BigInt dla potęg: `2^64` = 18 446 744 073 709 551 616 (było …600000, a `2^64 + 1`
      dawało ten sam wynik co `2^64`).
- [x] `(-8)^(1/3)` i `0/0` → „nieokreślone" (było „∞").
- [x] `2 h * 3` = 6 h (czytelny czas liczył się z sumy literałów wejścia, nie z wyniku).
- [x] Sąsiadujące wielkości (`3 h 20 min`) sklejały się jako cyfry (3 + 0,333 → 30,333).
- [x] Wynik zegarowy bez spacji był grupowany jak liczba: `17:00 + 3h` → „2 000".
- [x] Dane: KB/MB/GB/TB = SI (1000), nowe KiB/MiB/GiB/TiB = IEC (1024).

Parytet z Raycastem:

- [x] Zegar 12 h: `5pm`, `3:45pm`, `12am`; `3:45pm + 5` = +5 godzin.
- [x] Strefy miasto→miasto: `5pm ldn in sf`.
- [x] Czas względny: `za 4 godziny`, `time in 4 hours`, `4 hours ago` (+ dopisek „(jutro)").
- [x] Czas roboczy: `55h in workdays`, `workdays/workhours in 2026` (pn–pt × 8 h, bez świąt).
- [x] Angielskie miesiące i kolejność „miesiąc dzień": `25 Dec`, `August 5`, `days until 25 Dec`.
- [x] `August 5 + 5` = +5 dni (goła liczba przy jednoznacznej dacie).
- [x] Angielskie jednostki czasu (`2 hours in minutes`) i polski miejscownik (`w minutach`).
- [x] `145 mins to timespan` / `145 min czytelnie`.
- [x] PPI po angielsku: `2 inches in px at 72 ppi`.

Wygoda pisania:

- [x] Tolerancja wejścia: końcowe `=`, urwany operator, niedomknięty nawias.
- [x] Brak wyniku pokazuje `—` zamiast mylącego `0` + podpowiedź „Nie rozumiem słowa «…»".

### Naprawione (v1.03.5–v1.03.8) — round-trip wyniku

Silnik nie umiał odczytać tego, co sam wypisał, więc po `=` i po kliknięciu w historię
w polu lądował martwy tekst. Zepsute było 6 z 15 rodzajów wyniku:

- [x] `30.1` → `30.1.2026 (piątek)` → ∅ (opisowy nawias z dniem tygodnia)
- [x] `jutro`, `teraz` (data z godziną nie była obsługiwana jako wejście)
- [x] `17:00 + 3h` → `20:00` → ∅ (gołe HH:MM nie liczyło się wcale)
- [x] `czas w Tokio` → `07:05 (Tokio)` → ∅
- [x] `5 km * 5 km` → `25 km²` → ∅ (indeks górny nie jest nazwą jednostki)
- [x] `6 kg / 2 m^3` → `3 kg/m³` → ∅ (jednostka ze slashem spoza tabeli + wąska spacja U+202F)
- [x] `2 in na px przy 96 ppi` → `192 px` → ∅ (px dostał własną oś, NIE długość)
- [x] Historia: klik wstawiał wynik nawet wtedy, gdy się nie da — teraz lewa połowa
      wiersza wraca do DZIAŁANIA, prawa wstawia WYNIK.
- [x] `test/units-oracle.js` sięgał po nieistniejące `MATM0_DATA.CALC_UNIT_DISPLAY`,
      więc mapowanie etykiety na jednostkę cicho nie działało.

Bramka: `test/readback.js` (53 przypadki) + testy e2e historii i podpowiedzi.

### Naprawione (v1.04.85) — parytet z Raycast 2.12

Błąd poprawności: konwersja „X na jednostkę” brała sumę samych liczb z jednostkami
zamiast policzonego wyrażenia (`-2 h na min` → 120, `2 h * 3 na min` → 120,
`10 km - 15 km na m` → 25000). Teraz liczy całe wyrażenie, ze znakiem.

- [x] Pieniądze: `15% napiwku od 80`, `23% vat w 123`, `25% off 60 split 3`,
      `15% mniej od 813` (mniej/decrease zawsze odejmuje, więcej/increase dodaje)
- [x] Daty: `ile dni do końca miesiąca`, `ile godzin do końca dnia`, `dni od marca`,
      `tydzień 44 2026`, `który tydzień`, `ile do 17:00`, `ile dni do piątku`
- [x] Funkcje wieloargumentowe: `round(x; n)`, `sum`/`suma`, `min`, `max`, `avg`/`średnia`
      (średnik albo przecinek ze spacją); naprawione `exp(` i `max(` łamane przez mnożenie domyślne
- [x] `3,3 do najbliższej ćwiartki`, `zaokrąglij 1234 do setek`, `1,75 jako ułamek` / `liczba mieszana`
- [x] Systemy liczbowe: `255 na hex/bin/oct`, `w systemie 2–36`, wejście `0xff`, `0b1010`, `0o17`
- [x] Strefy: skróty (UTC, CET, CEST, PT, ET, PST, JST…), `czas w Tokio + 4`, więcej miast,
      dopisek `(Tokio, jutro)`, gdy tam jest inny dzień
- [x] Nauka: tempo biegu ↔ km/h, czas biegu, czas transferu (B vs b), stałe fizyczne,
      nuty ↔ Hz, masa molowa

Bramka: `test/raycast-parity.js` (114 przypadków) + 8 nowych przypadków UI w `test/e2e/smoke-cases.data.js`.
Poza zakresem (decyzja): tekst (`first 10 characters of …`), loty na żywo (wymagają płatnego klucza API).

### Naprawione (Raycast 2.13–2.15)

- [x] Moc i energia (`W`, `kW`, `MW`, `GW`, `hp`, `J`, `kJ`, `MJ`, `Wh`, `kWh`, `MWh`, `kcal`) + algebra wymiarowa (`2 kW * 3 h 30 min` → `7 kWh`, `1000 J / 2 s` → `500 W`)
- [x] Czas złożony w mnożeniu/dzieleniu (`2 h 30 min * 2` → `5 h`, `100 km / 2 h 30 min` → `40 km/h`)
- [x] Skracanie nieznanych jednostek w ułamkach/stawkach (`(2 s / 1 frame) * (50 frame / 1 s)` → `100`)
- [x] Czas „po / przed godziną” (`115 min po 11:00` → `12:55`, `30 min przed 17:00` → `16:30`)
- [x] Odejmowanie dat (`2026-12-25 - 2026-12-04` → `21 dni`, `today - 11/04/26`) i daty `DD/MM/RRRR` (`01/12/2025`)
- [x] `X as % of/on Y` oraz ogólny sufiks zaokrąglania `do N miejsc` / `to N dp` (`1234 as % on 123 to 4 dp`)
- [x] Kolory i kontrast WCAG 2.1 (`js/color-calc.js`): HEX/RGB/HSL/HSV/HWB/OKLCH/OKLab/Lab/LCH/CMYK, `mix`, `lighten`/`darken`/`saturate`/`desaturate`/`invert`/`complementary`, `at 50%`, składowe (`hue`, `luminance`), próbka koloru i podgląd kontrastu pod wynikiem
- [x] Online na żądanie (`js/online-live.js` + `api/quote.js`): pogoda, dojazd/odległość, dowolne miejscowości, akcje/ETF/krypto z cache i komunikatem offline.

Bramka: `test/raycast-parity.js` + `test/color-online.js` + `test/help-examples.js`.

### Znane flaky (NIE od zmian silnika)

- [ ] `test/e2e/notepad-caret.spec.js` pada przy PEŁNYM przebiegu e2e — za każdym razem
      inny test i inne urządzenie, z timeoutem 1,5–3 min. W izolacji 18/18 w 33 s.
      Te czasy mogą znaczyć realne zawieszenie pod obciążeniem, nie tylko kapryśny test.

### Audyt luk (2026-09-20, v1.03.3) — sprawdzone na żywym silniku

**Wzorzec systemowy:** silnik rozumie JEDNO sformułowanie, bliski wariant już nie.
Największa dźwignia jakościowa to warstwa synonimów, nie kolejne regexy.

> **ZROBIONE 2026-09-29 (v1.04)** — `js/synonyms.js` + `test/synonyms.js`.
> Warstwa jest czystym FALLBACKIEM (odpala się tylko gdy rdzeń zwrócił pustkę), więc
> baseline nie dryfuje: 86/86 bez zmian, korpus 79 wyrażeń identyczny co do bajtu poza
> dwoma zależnymi od zegara. Szczegóły: `docs/ENGINE-PREPROCESS-RULES.md` → „Warstwa synonimów".
> Tabela niżej — stan PO zmianie.

| wariant | stan |
|---|---|
| `ile godzin od 8:00 do 16:30` (też `minut`, `czasu`, ang. `how many hours from…`) | ✅ 8,5 |
| `średnia 2 4 6`, `avg of 2 4 6` | ✅ 4 |
| `ile tygodni do 25.12`, `ile godzin do 25.12` | ✅ 12,43 / 2088 |
| `20% z 5 km`, `60% z 2 godzin` | ✅ 1 km / 1 h 12 min (jednostka przeżywa) |
| `podziel 250 zł na 4`, `250 zł na 4 osoby`, `250 zł podzielić na 4`, `split 250 by 4` | ✅ 62,50 zł |
| `ile miesięcy do 25.12` | ⛔ świadomie milczy — miesiąc nie jest przeliczalną jednostką czasu, a odpowiedź „87 dni" dotyczyłaby innego pytania |

**Braki zapisu liczb:** `1e3`, `0x1f`, `0b1010`, `5!`, `sqrt` jako znak, `5^2` jako indeks górny, wartość bezwzględna, `1.000,5`.

**Braki agregacji** (`evalAverage` to gotowy szkielet): suma, min, max, mediana, odchylenie.
**Uwaga:** to NOWE funkcje, nie synonimy — warstwa synonimów świadomie ich nie obejmuje.

**Braki dat:** wiek (`ile mam lat ur. 15.03.1990`), `ostatni dzień miesiąca`, kwartał, tydzień roku, `pierwszy poniedziałek marca`.

**Braki finansowe** (Soulver to ma, my mamy już VAT): rata kredytu, procent składany, brutto→netto UoP, odsetki za okres.

**Braki życiowe:** ~~dzielenie rachunku na osoby~~ (✅ v1.04, warstwa synonimów; napiwek osobno: `10% napiwek na 150`), miary kuchenne (łyżka/szklanka → ml), geometria z tekstu (`pole koła r=5`, `pole 3m x 4m`), materiał na powierzchnię.

### Do rozważenia później

- [x] Piksele przy ppi: `2 in na px przy 96 ppi` (T2-7 · 2026-07-07).
- [x] Krypto (BTC/ETH) — wdrożone przez Coinbase w `js/online-live.js` (na żądanie, z cache i trybem offline).
- [ ] Jednostka × TA SAMA jednostka daje bzdurę z etykietą: `5 zł * 2 zł`, `2 h * 3 h`, `8h * 22 dni`.
      Algebra wymiarowa celowo ich NIE przejmuje (s²/zł² byłyby gorsze). Do decyzji:
      pokazywać pusty wynik + „nie rozumiem”, czy zostawić jak jest.
- [ ] Algebra wymiarowa jest wyłączona w notatniku (tryb „pierwsza jednostka wygrywa").
- [ ] Czas roboczy nie zna świąt — założenie jest dopisane do wyniku, ale kalendarz PL by się przydał.
- [ ] Brak: `1e3`, `0x1f`, `5!`, `1.000,5` (kropka jako separator tysięcy).

Przewagi nad Raycast (utrzymać): BigInt na dużych liczbach całkowitych, VAT/brutto/netto,
koszt trasy/paliwa, dwujęzyczny PL/EN parser, notatnik Soulver-like, stałe-funkcje, offline.
