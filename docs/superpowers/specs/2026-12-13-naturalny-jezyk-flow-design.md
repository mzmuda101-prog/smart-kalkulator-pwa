# Naturalny język poleceń (naprzemienność), flow pisania i „Instrukcja” — projekt

Data: 2026-12-13 · Gałąź: `fix/naturalny-język-poleceń-w-kalkulaotrze-naprzemienność` · Wersja wyjściowa: v1.09.05

## Po co

Na nagraniu z telefonu (`ScreenRecording_12-13-2026 15-05-48_1.MP4`) wpisanie naturalnego polecenia po polsku (np. pogody na jutro) psuje się na 5 sposobów naraz:
1. **Sztywny szyk i obowiązkowe przyimki:** `pogoda wrocław` działa, ale `pogoda wrocław jutro`, `pogoda jutro wrocław` i `jutro pogoda wrocław` zawodzą — dwa pierwsze szukają miasta „wrocław jutro” / „jutro wrocław”, trzecie krzyczy „Nie rozumiem słowa «pogoda»”. Ten sam problem powtarza się szerzej w parserze (czas, daty, przeliczenia, finanse, matma słownie, kolory).
2. **Przedwczesny błąd podczas pisania:** samo `pogoda` (i inne znane prefiksy komend NL) po 450 ms pokazuje „Nie rozumiem słowa «pogoda»” zamiast podpowiedzi kontynuacji.
3. **Duch błędu nad stanem ładowania:** `updateCalcEmptySuggest` pomija `res.pendingOnline`, więc stary chip „Nie rozumiem…” zostaje w prawym górnym rogu pola (`.is-beside`), podczas gdy na dole widać `Pobieram: Pogoda…`.
4. **Nerwowa sieć i nakładanie tekstu:** 450 ms debounce bez `AbortController` strzela w geokoder w pół słowa (`wroc`), cache’uje zły strzał na 30 dni, a `liveEval` wraca z `pendingOnline` przed ustawieniem `_calcResultTargetDisplay`, przez co `fitCalcResultSize` / `TextFlow` nadpisują lub duchują `Pobieram: Pogoda…` nad nowym wynikiem.
5. **MathLive wciąga polskie zdania:** `cmdMixed` w `js/expr-to-latex.js` traktuje przyimki `na`/`do`/`od` jako słowa poleceń matematycznych — przez co `pogoda na jutro wroclaw`, `dojazd z gdanska do krakowa` czy `od 8:00 do 16:30` przełączają pole w rysunek wzoru (kursywa litera po literze, zjedzone zero w `8:00`).

Dodatkowo Mateusz poprosił o zamianę nazwy **„Ściąga” → „Instrukcja”** w całej aplikacji, z użyciem ikony **kółka z `i` (`#i-info`)** tam, gdzie pełne słowo nie mieści się wygodnie (oraz jako spójnej ikony informacji zamiast Unicode `ⓘ` i `#i-book`).

## Cele

1. **Naprzemienność szyku w komendach online** (`js/online-live.js`): dowolna kolejność słów dla pogody (w tym `dziś`, `jutro`, `pojutrze`, `za N h`, `za N dni`, dzień tygodnia, `odczuwalna`, `temperatura`, `na/w C/F`), tras/dojazdu/odległości (dowolna pozycja środka transportu), czasu w miejscowości i notowań akcji/krypto — bez mnożenia regexów.
2. **Naprzemienność i brakujące warianty w komendach offline** (`js/synonyms.js`, `js/data-tables.js`, `js/smart-parser.js`, `js/math-calculus.js`, `js/math-limits.js`, `js/math-steps.js`, `js/color-calc.js`) przy **zerowym dryfie** `baseline-snapshot.json`.
3. **Spokojny, responsywny flow pisania na telefonie i desktopie:**
   - zero fałszywego „Nie rozumiem” na znanych prefiksach NL (`pogoda`, `dojazd`, `akcje`, `pit`, `pensja`…) — zamiast błędu żywe chipy lub łagodna wskazówka;
   - żywe chipy modyfikatorów po wpisaniu miasta (`pogoda wrocław` → `jutro`, `pojutrze`, `za 4 h`, `odczuwalna`);
   - zero duchów błędu nad `Pobieram: …` i czyste przejście ładowania → wynik (bez nakładania tekstu i nadpisywania przez `fitCalcResultSize`);
   - debounce 650 ms + `AbortController` kasujący poprzednie zapytanie online w locie;
   - polskie zdania NL nigdy nie wchodzą w tryb rysunku MathLive (`js/expr-to-latex.js`).
4. **Spójna nazwa „Instrukcja” + ikona SVG `#i-info`** w całej aplikacji, bez ściskania przycisków paska na małym ekranie (320–430 px) i bez ucinania ikony informacji przez `text-overflow: ellipsis`.

## Nie-cele (poza zakresem)

- Przepisanie całego `smart-parser.js` na gramatykę NLP lub dodanie modelu ML/LLM.
- Nowe płatne API (np. loty na żywo z `TODO.md`) ani nowe funkcje finansowe (kredyt/lokata — osobny temat z `TODO.md`).
- Zmiana wewnętrznego klucza danych `sp.ściąga` w `js/solution-model.js` (zmieniamy wyłącznie etykietę widoczną dla użytkownika w `js/steps-view.js`).
- Naprawa istniejącego błędu TS w `js/latex-to-expr.js:21` (`require`) — poza zakresem tego zadania.

## Anty-cele (porażka, nawet jeśli „działa”)

- Dryf jakiegokolwiek istniejącego wyniku (`test/baseline.js`, `test/synonyms.js` sekcja `UNCHANGED`, `test/readback.js`, `test/raycast-parity.js`).
- Ciche złe trafienia w sieć: gołe słowo bez komendy (np. `wrocław`, `jutro`, `apple`) NIE może wywołać żądania sieciowego.
- Skakanie wysokości ekranika, ucinanie przycisku Historii na 320 px SE albo chowanie się klawiatury systemowej podczas pisania zdań.
- Emoji w UI, kodzie lub commitach; `:hover` poza `@media (hover: hover)`; animacje ignorujące `prefers-reduced-motion`.

## Ograniczenia

- Czysty JS + HTML + CSS, bez frameworka i kroku budowania; nowe pliki z `// @ts-check`.
- Offline-first: zero zapytań online na starcie, cache w `localStorage`, jasny komunikat offline.
- Reguły w `js/synonyms.js` muszą pozostać zakotwiczone (`^…$`) i działać wyłącznie jako fallback (`test/synonyms.js`).
- Wszystkie przykłady w `command-definitions.js` i `index.html` (`.help-command[data-command]`) muszą dawać obiecany wynik (`test/help-examples.js`).
- Bramka wydania: `npm test`, `npm run lint`, wybrane testy Playwright E2E (w tym nowy test flow NL + `Instrukcja` na mobile 393×852 i 320×568), podbicie `APP_VERSION` + `npm run sync-version`.

## Podejścia (rozważone)

1. **Łatanie kolejnych regexów (odrzucone)** — dokładanie wariantów szyku w `online-live.js` i `smart-parser.js`. 4 sloty pogody dają 24 permutacje; każda nowa opcja mnoży gałęzie i kolizje.
2. **Jedna warstwa slotów (online) + rozszerzony fallback kanoniczny (offline) + poprawki flow UI (WYBRANE przez Mateusza)** — mały, deterministyczny ekstraktor slotów w `online-live.js` zamyka całą klasę błędów szyku jednym mechanizmem; offline korzysta z istniejącego, sprawdzonego kontraktu fallback (`synonyms.js`) + brakujących odmian w `data-tables.js` i punktowych poprawek w `math-*`/`color-calc.js`; UI dostaje chirurgiczne naprawy z nagrania + globalną zmianę na `Instrukcja` / `#i-info`.
3. **Pełny przepis `smart-parser.js` na parser gramatyczny (odrzucone)** — wysoki koszt i ryzyko regresji w 706 testach smoke i `baseline-snapshot.json`, wbrew `docs/ENGINE-STRATEGY.md`.

---

## Projekt (4 filary)

### Filar 1: Ekstraktor slotów w `js/online-live.js`

#### 1.1 Pogoda (`_parseWeatherSlots`)
Warunek wejścia (ochrona przed fałszywymi trafieniami): zapytanie musi zawierać jawne słowo-klucz pogody jako osobny wyraz: `pogoda`, `prognoza`, `weather`, `forecast`, `temperatura`, `temperature`, `temp`, `odczuwalna`, `feels like`.

Z kopii tekstu wyłuskujemy niezależnie od pozycji (przód, środek, koniec):
- **Intencja:** `odczuwalna` / `feels like` → flaga `feels: true` (niezależna od czasu — da się łączyć z `jutro`, `pojutrze`, `za N h`!); `pogoda`/`pogode`/`pogodę`/`prognoza`/`weather`/`forecast`/`temperatura`/`temperature`/`temp` → usuwane jako słowo-klucz domeny (plus opcjonalne wypełniacze na początku: `jaka`, `jaka jest`, `sprawdź`, `pokaż`, `ile wynosi`, `what is`, `whats`).
- **Jednostka docelowa:** `(?:na|w|do|in|to)\s+°?(c|f|celsjus\w*|fahrenheit\w*)` albo końcowe `°f`/`°c` → `unit = 'F' | 'C'` (domyślnie `'C'`). Można łączyć z `jutro`/`odczuwalna`/`za N h`!
- **Czas prognozy (jeden z poniższych, w dowolnym miejscu zdania):**
  - `(?:za|in)\s+(\d{1,2})\s*(?:h|godz[a-z]*|hours?)` (`1..48`) → `mode = 'hours', hours: N`
  - `(?:za|in)\s+(\d)\s*(?:dni|dzien|dnia|days?)` (`1..6`) → `mode = 'day', dayOffset: N` (`1` równoważne `jutro`)
  - `(?:na\s+)?(pojutrze|day\s+after\s+tomorrow)` → `mode = 'day', dayOffset: 2`
  - `(?:na\s+)?(jutro|tomorrow)` → `mode = 'tomorrow'` (zachowuje wsteczną zgodność struktury `mode: 'tomorrow'` / `dayOffset: 1`)
  - `(?:na\s+)?(dzis|dzisiaj|today|teraz|now)` → `mode = 'current'`
  - `(?:w|we|na|on)?\s*(poniedzialek|wtorek|srode|sroda|czwartek|piatek|sobote|sobota|niedziele|niedziela|monday|tuesday|wednesday|thursday|friday|saturday|sunday)` → `mode = 'day', dayOffset: 1..6` (najbliższy przyszły dzień tygodnia; jeśli dziś ten sam dzień → `dayOffset: 0` / `'current'`).
- **Oczyszczenie nazwy miasta:** usuwamy luźne przyimki graniczne (`w`, `we`, `in`, `dla`, `for`, `na`, `o`) na początku/końcu reszty oraz znaki `? . ! ,`. Jeśli reszta ma `>= 2` znaki i nie zaczyna się od cyfry (ani nie zawiera samych cyfr/symboli) → `_normCity(rest)`.
- **Open-Meteo (`_fetchWeather`):** podbijamy `forecast_days=3` → `forecast_days=7` i dopisujemy `apparent_temperature` do `hourly` oraz `apparent_temperature_max,apparent_temperature_min` do `daily` (ten sam 1 request HTTP). Zapisujemy `data.daily` (tablica 7 dni `{ date, minC, maxC, feelsMinC, feelsMaxC, code }`) oraz `hourly[h].feelsC`, zachowując `data.tomorrow = daily[1]` (wsteczna zgodność ze starym cache i testem `test/color-online.js`; przy braku `feels*` w starym wpisie cache — fallback na `tempC`/`minC`/`maxC`).
- **Formatowanie `_formatQueryResult`:**
  - `mode === 'day'` (np. `pojutrze`, `za 3 dni`, `w piątek`): korzysta z `data.daily[dayOffset]` (fallback na `data.tomorrow` dla `dayOffset === 1`), respektuje `q.feels` i `q.unit === 'F'`, nagłówek w `Rozpisz`: np. `Pogoda pojutrze · Wrocław` / `Pogoda (piątek) · Wrocław`.
  - `mode === 'tomorrow'` i `mode === 'hours'` również respektują `q.feels` i `q.unit === 'F'`.
- **Rozszerzenie `PL_CITY_NOM`:** dopisujemy brakujące popularne polskie i zagraniczne odmiany w miejscowniku/dopełniaczu (m.in. `kielcach`, `olsztynie`, `opolu`, `zielonej gorze`, `czestochowie`, `kolobrzegu`, `gdyni`, `gliwicach`, `radomiu`, `sosnowcu`, `bielsku-bialej`, `tarnowie`, `kaliszu`, `koszalinie`, `legnicy`, `grudziadzu`, `slupsku`, `elblagu`, `plocku`, `walbrzychu`, `chorzowie`, `bytomiu`, `zabrzu`, `tychy`/`tychach`, `sztokholmie`, `helsinkach`, `oslo`, `atenach`, `brukseli`, `genewie`, `wenecji`, `florencji`, `neapolu`, `sewilli`, `walencji`, `maladze`, `porto`, `edynburgu`, `manchesterze`, `londynie`, `berlinie`, `hamburgu`, `frankfurcie`, `kolonii`, `dreznie`, `lipsku`, `budapeszcie`, `bratyslawie`, `wilnie`, `rydze`, `tallinnie`, `kijowie`, `lwowie`, `stambule`, `kairze`, `singapurze`, `seulu`, `sydney`, `toronto`, `chicago`, `miami`).

#### 1.2 Trasa / dojazd / odległość (`_parseRouteSlots`)
- Środek transportu (`autem`, `samochodem`, `by car`, `driving`, `car`, `rowerem`, `na rowerze`, `by bike`, `cycling`, `bike`, `pieszo`, `piechota`, `na piechote`, `walking`, `on foot`, `foot`) wyciągany z **dowolnego miejsca** zdania (np. `autem dojazd z Gdańska do Krakowa`, `rowerem z Warszawy do Łodzi`, `dojazd autem z Gdańska do Krakowa`, `dojazd z Gdańska do Krakowa autem`).
- Obsługa `ile km z A do B`, `odległość między A a B`, `dystans A - B`, `czas podróży z A do B`.
- Nadal wymaga rozdzielonych dwóch miejscowości (`>= 2` znaki, bez cyfr na początku) — zero kolizji z arytmetyką.

#### 1.3 Giełda / krypto (`_parseQuoteSlots`)
- Na wejściu `parseOnlineQuery` zdejmujemy opcjonalny wypełniacz zdania (`ile kosztuje`, `ile kosztują`, `przelicz`, `zamień`, `konwertuj`, `convert`, `sprawdź`, `pokaż`, `ile to`, `what is`, `how much is`), dzięki czemu `przelicz 1 BTC na PLN`, `ile kosztuje $AAPL`, `ile kosztuje bitcoin`, `sprawdź pogodę we Wrocławiu` trafiają od razu do slot-parsera online.
- Akceptacja waluty docelowej z polskimi znakami i symbolami (`zł`, `pln`, `$`, `€`, `£`) w **każdym** wariancie (naprawa `online-live.js:326` gdzie było tylko `[a-z]+`, więc `akcje AAPL w zł` nie działało!).
- **Granica bezpieczeństwa przed fałszywym trafieniem w sieć (decyzja po przeglądzie):**
  - Dowolny ticker (`_resolveTicker`) przyjmujemy tylko po jawnym `$TICKER` lub prefiksie giełdowym (`akcje`, `akcja`, `kurs akcji`, `cena akcji`, `giełda`, `notowania`, `stock`, `etf`, `N akcji X`).
  - Gołe `cena <X>` / `kurs <X>` (bez `akcji` ani `$`) obsługuje **wyłącznie znane krypto (`CRYPTO_NAMES`) i znane spółki z `COMPANY_TICKERS`** (`bitcoin`, `ethereum`, `apple`, `tesla`, `orlen`, `cd projekt`…) — nigdy przypadkowych słów typu `cena paliwa` ani `kurs euro`.

#### 1.4 Czas w dowolnej miejscowości (`placeTime`)
- **Ochrona przed kolizją z `czas dojazdu` / `czas podróży` (decyzja po przeglądzie):**
  - W wariancie prefiksowym (`czas`/`która godzina`/`jaka godzina`/`teraz`/`time`/`now`) dla nieznanych miast online wymagamy przyimka `w|we|in` (`czas w Chamonix`, `jaka godzina w Chamonix`) — dzięki temu pisanie `czas dojazdu` znak po znaku (`czas doj…`) nigdy nie strzela w geokoder!
  - Odwrócony szyk bez przyimka działa bezpiecznie jako sufiks (`Chamonix czas`, `Chamonix teraz`) z wykluczeniem cyfr, operatorów i listy słów domenowych (`dojazd`, `dojazdu`, `podrozy`, `przejazdu`, `pracy`, `roboczy`, `robocze`, `trasy`, `za`, `temu`, `od`, `do`, `dni`, `godzin`, `minut`, `tygodni`, `lat`, `dzis`, `jutro`, `pojutrze`, `wczoraj`).
  - Znane miasta z `TZ_CITY` obsługują oba szyki bez przyimka (`czas Tokio`, `Tokio czas`) w 100% offline.

#### 1.5 Anulowanie w locie i higiena cache (`AbortController`)
- `online-live.js` utrzymuje mapę aktywnych `AbortController`ów (`_controllers[key]` oraz `_activeKey` / metodę `abortPending(keepKey)`).
- Gdy użytkownik wpisuje dalsze znaki i `liveEval` dostaje nowy `onlineQuery.key` (albo wpis przestaje być zapytaniem online), `MATM0_ONLINE.abortPending(newKey)` natychmiast anuluje poprzedni nieaktualny fetch.
- Anulowane (`AbortError`) żądanie **nie** zapisuje wpisu w `_errors` (zero fałszywego cooldownu 10 s!) ani nie wywołuje `onDone()` (zero mrugnięć starego wyniku).
- Zwykły błąd geokodowania dla literówki (np. `wrocl·law`) ma krótszy cooldown (`3000 ms` dla błędu `Nie znaleziono` zamiast `10000 ms`, przy zachowaniu `10000 ms` dla błędów sieci/HTTP).

---

### Filar 2: Naprzemienność i odmiany offline (zero dryfu baseline)

#### 2.1 `js/synonyms.js` (kontrakt: wyłącznie fallback, każda reguła `^…$`)
Rozszerzamy `RULES` o najczęściej łamane warianty szyku i naturalne sformułowania:
1. `question-filler`: dodać `przelicz`, `zamie[nń]`, `konwertuj`, `convert`, `ile\s+kosztuje` (np. `przelicz 2 kg na lb`, `zamień 100 eur na pln`!).
2. `clock-range-between`: `ile <unit|czasu> między/pomiędzy A a B` → `pomiędzy A a B` (+ opcjonalna konwersja jednostki jak w `clock-range-ask`).
3. `date-range-between`: `ile dni/tygodni/godzin między/pomiędzy A a B` → `ile dni od A do B` (+ opcjonalna konwersja jednostki).
4. `date-countdown-reversed`: `(?:do|until|till)\s+<data>\s+ile\s+(?:dni|<unit>)` → `ile <unit> do <data>`.
5. `date-weekday-reversed`: `<data>\s+(?:jaki|kt[oó]ry)(?:\s+to)?\s+dzie[nń](?:\s+tygodnia)?` oraz `w\s+jaki\s+dzie[nń](?:\s+tygodnia)?\s+(?:wypada|jest|b[eę]dzie)\s+<data>` → `jaki dzień tygodnia <data>`.
6. `tz-reversed`: `<miasto>\s+(?:czas|teraz|godzina|kt[oó]ra\s+godzina|time|now)` i `(?:w|we|in)\s+<miasto>\s+(?:kt[oó]ra(?:\s+jest)?\s+godzina|jaka(?:\s+jest)?\s+godzina|czas|what(?:'s|\s+is)?\s+(?:the\s+)?time)` oraz `jaka(?:\s+jest)?\s+godzina\s+(?:w|we|in)\s+<miasto>` → `czas w <miasto>` (dla `TZ_CITY`; online `placeTime` łapie resztę).
7. `payroll-short-net`: `^NUM [CUR] na rękę$` → `pensja netto NUM` (skrót dla „5000 na rękę” — oblicza brutto; istniejące `5000 brutto na rękę` idzie najpierw przez rdzeń i nie zostaje ukradzione!).
8. `payroll-net-reversed`: `^NUM [CUR] (?:netto|na rękę) (?:pensja|uop|wynagrodzenie)$` → `pensja netto NUM`.
9. `pit-modifier-tail`: `^(?:pit|podatek)(?:\s+(?:od|z))?\s+NUM [CUR]\s+(liniowy|wsp[oó]lnie|wsp[oó]lny)$` → `pit <mod> NUM` oraz `^NUM [CUR]\s+(?:pit|podatek)\s+(liniowy|wsp[oó]lnie)$`.
10. `vat-brutto-of`: `^(?:brutto|gross)\s+(?:z|ze|od|of)\s+NUM(?:\s*CUR)?(?:\s+P%)?$` → `brutto NUM [P%]`.
11. `discount-infix`: `^B\s*-\s*P%\s*(?:rabatu|rabat|zni[zż]ki|zni[zż]ka|off)$` oraz `^B\s+(?:z\s+rabatem|po\s+rabacie|ze\s+zni[zż]k[aą])\s+P%$` → `P% rabatu na B`.
12. `fraction-of-pl`: `^(?:po[lł]owa|p[oó][lł])\s+(?:z|ze)\s+NUM$` → `połowa NUM`; `^(?:jedna\s+)?(trzecia|czwarta)\s+(?:cz[eę][sś][cć]\s+)?(?:z|ze)\s+NUM$` → `<trzecia|czwarta> NUM`.
13. `root-no-z`: `^pierwiastek(?:\s+kwadratowy)?\s+NUM$` → `pierwiastek z NUM`; `^pierwiastek\s+sze[sś]cienny\s+NUM$` → `pierwiastek sześcienny z NUM`.
14. `power-words`: `^A\s+do\s+kwadratu$` → `A^2`; `^A\s+do\s+sze[sś]cianu$` → `A^3`.
15. `base-prefix`: `^(?:binarnie|bin)\s+N$` → `N na bin`; `^(?:szesnastkowo|hex)\s+N$` → `N na hex`; `^(?:[oó]semkowo|oct)\s+N$` → `N na oct`.
16. `unit-prefix-reversed`: `^(?:na|w)\s+(UNIT)\s+(.+)$`? **Świadomie NIE** (ryzyko fałszywego przejęcia zdań typu `w 5 minut`); zostawiamy `przelicz/zamień X na Y`, co naturalnie pokrywa 99% przypadków.

#### 2.2 `js/data-tables.js` i `js/smart-parser.js`
- W `PL_UNIT_GRAMMAR[k].parse` dopisujemy brakujące polskie miejscowniki jednostek odmienianych gramatycznie (`litrach`, `galonach`, `szklankach`, `łyżkach`/`lyzkach`, `łyżeczkach`/`lyzeczkach`, `funtach`, `uncjach`, `calach`, `stopach`, `jardach`, `milach`, `stopniach`, `radianach`, `węzłach`/`wezlach`) — dzięki `_mergeUnitParseAliases` wynik dalej odmienia się poprawnie (`litry`, `funty`, nigdy `litrach`).
- Dla jednostek spoza `PL_UNIT_GRAMMAR` (`mililitrach`, `miligramach`, `dekagramach`, `paskalach`, `barach`, `kaloriach`, `kilokaloriach`, `dżulach`/`dzulach`, `pikselach`, `niutonach`, `woltach`, `amperach`, `omach`) dopisujemy miejscownik do `UNIT_CATEGORIES` oraz mapowanie symbolu w `UNIT_DISPLAY_ALIAS` (identycznie jak istniejące `metrach: 'm'`, `gramach: 'g'`, `watach: 'W'`).
- W `smart-parser.js` (`_tzLookup`): użycie `_plFold` (np. `czas w Wrocławiu` / `czas we wroclawiu` / `czas w Łodzi` / `czas w Lodzi` bez duplikowania kluczy) + dodanie brakujących miejscowników dla głównych miast w `TZ_CITY` (`wroclawiu`, `lodzi`, `gdansku`, `poznaniu`, `krakowie`, `sztokholmie`, `helsinkach`, `pradze`, `wiedniu`).

#### 2.3 Punktowe poprawki szyku w `math-calculus.js`, `math-limits.js`, `math-steps.js`, `color-calc.js`
- `js/math-calculus.js:957-987`:
  - `druga pochodna x^4` / `drugiego rzędu pochodna x^4` / `second derivative x^4` (modyfikator przed LUB po `pochodna`).
  - `pochodna x^3 w x=2 po x` (kolejność `w punkcie` i `po v` naprzemienna — wyciągamy oba w pętli/niezależnie od kolejności na końcu).
  - `całka od 0 do 1 z x^2` (opcjonalne `z`/`of` także PO `od a do b`).
- `js/math-limits.js:212`:
  - `granica przy x→0 sin(x)/x` (opcjonalne `przy|dla|gdy|as|when|for` także w `HEAD_RE`).
- `js/math-steps.js:4337, 4386`:
  - `rozłóż na czynniki x^2-4` (opcjonalne `na czynniki` po `rozłóż`).
  - `wyznacz prostą przez (1;2) i (3;6)` (opcjonalne `wyznacz` przed `prosta`/`równanie prostej`).
- `js/color-calc.js:684-693`:
  - `przyciemnij o 20% #12F999` / `lighten by 10% #12F999` (procent `o|by P%` może stać przed LUB po kolorze).

---

### Filar 3: Flow pisania, ładowania i ochrona zdań NL

#### 3.1 Zero fałszywego „Nie rozumiem” na znanych prefiksach NL (`app.js`, `js/hint-rules.js`, `js/formula-keys.js`)
1. `_CALC_KEYWORDS` w `app.js`: dopisać pełny słownik komend online i NL (`pogoda`, `prognoza`, `weather`, `forecast`, `temperatura`, `temperature`, `temp`, `odczuwalna`, `feels`, `like`, `dojazd`, `dojazdu`, `podrozy`, `travel`, `odleglosc`, `dystans`, `distance`, `autem`, `samochodem`, `rowerem`, `pieszo`, `piechota`, `driving`, `cycling`, `walking`, `akcje`, `akcji`, `gielda`, `notowania`, `stock`, `etf`, `kurs`, `czas`, `przelicz`, `zamien`, `konwertuj`, `convert`, `rachunek`, `rozdziel`, `celsjusza`, `fahrenheita`, `czynniki`, `kwadratu`, `szescianu`, `miedzy`, `pomiedzy`, `between`).
2. `js/hint-rules.js` (`LIVE_RULES`, `getIncompleteNlHint`, `KNOWN_COMMANDS`):
   - **Obejście `hasCompleteTransform` dla reguł pogody (decyzja po przeglądzie):** reguły pogody w `getLiveHints` odpalają się PRZED `hasCompleteTransform` (blokuje je dopiero jawna jednostka docelowa `na|w|in|to °?(c|f|celsjus|fahrenheit)`), dzięki czemu `pogoda na jutro` i `weather in Paris` dostają swoje chipy.
   - **Prefiksy komend online (bez wyniku):**
     - `^(?:pogoda|prognoza)(?:\s+(?:w|we))?$` → chipy PL: `Wrocław`, `Warszawa`, `jutro`, `za 4 h`.
     - `^(?:weather|forecast)(?:\s+in)?$` → chipy EN: `Paris`, `London`, `tomorrow`, `in 4 h`.
     - `^(?:pogoda|prognoza)\s+(?:na\s+)?(?:jutro|pojutrze)(?:\s+(?:w|we))?$` → `Wrocław`, `Warszawa`, `Kraków`; EN `^(?:weather|forecast)\s+tomorrow(?:\s+in)?$` → `Paris`, `London`.
     - `^(?:temperatura|temp|odczuwalna)(?:\s+(?:w|we))?$` → `Wrocław`, `Warszawa`, `Paryż`; EN `^(?:temperature|feels like)(?:\s+in)?$` → `Paris`, `London`.
     - `^(?:czas\s+dojazdu|dojazd|trasa|odleglosc|dystans)(?:\s+z)?$` → `z Gdańska do Krakowa`, `z Warszawy do Berlina`; EN `^(?:travel time|distance)(?:\s+from)?$` → `from Paris to Lyon`.
     - `^(?:akcje|kurs\s+akcji|cena\s+akcji|gielda|stock|etf)$` → `AAPL`, `CDR.WA`, `NVDA`.
     - `^kurs$` → `BTC`, `ETH`, `akcji AAPL`.
     - `^(?:czas|teraz|ktora godzina|jaka godzina)\s+(?:w|we)$` → `Tokio`, `Londyn`, `Nowy Jork`; EN `^(?:time|now)\s+in$` → `Tokyo`, `London`.
   - **Modyfikatory po wpisaniu miasta (gdy wynik pogody już jest lub się pobiera, i nie ma jeszcze modyfikatora czasu/odczuwalnej/jednostki):**
     - PL (`pogoda <miasto>`): chipy `jutro`, `pojutrze`, `za 4 h`, `odczuwalna` (1 tap dokleja modyfikator bez ruszania miasta!).
     - EN (`weather <city>` / `weather in <city>`): chipy `tomorrow`, `in 4 h`, `feels like`.
   - **`MATM0_HINT.getIncompleteNlHint(expr)` (jedno źródło prawdy zamiast konfliktu z `formula-keys.incompleteHint`, decyzja po przeglądzie):**
     - Zwraca łagodną wskazówkę dla niedokończonych prefiksów NL (`pogoda`/`pogoda w`/`pogoda jutro` → `Wpisz miasto`, `dojazd`/`dojazd z`/`odległość` → `Wpisz trasę: z A do B`, `akcje`/`kurs akcji` → `Wpisz spółkę lub ticker`, `czas w` → `Wpisz miasto`, `przelicz`/`zamień` → `Wpisz wartość i jednostkę, np. 2 kg na lb`).
     - Priorytet w `app.js` (bez kolizji z `LIVE_RULES`!):
       1. Najpierw matematyczne `FK.incompleteHint(expr)` (puste `□`, urwany szablon `lim`/`pochodna`…).
       2. Jeśli brak wyniku i `standardLiveHint` ON i `HINT.getLiveHints(expr).length > 0` → pokazujemy klikalne chipy `LIVE_RULES` (i tłumimy `'unknown'` w `updateCalcEmptySuggest`!).
       3. W przeciwnym razie (gdy `standardLiveHint` OFF albo brak chipów, jak dla `przelicz`/`zamień`) → `HINT.getIncompleteNlHint(expr)` jako `_calcIncompleteHint` (tłumi `'unknown'` i daje spokojną wskazówkę).
   - Dopisać warianty z naprzemiennością do `KNOWN_COMMANDS` (dla autocomplete/fuzzy).
3. `app.js` (`updateCalcEmptySuggest` / `_buildEmptySuggest`):
   - Jeśli `res.pendingOnline` → natychmiast `_hideEmptySuggest()` i `return` (naprawia ducha błędu w prawym górnym rogu z 00:01 nagrania!).
   - Jeśli `standardLiveHint` jest włączone i `MATM0_HINT.getLiveHints(exprSnap).length > 0` → nie pokazujemy komunikatu `'unknown'` („Nie rozumiem…”), żeby nie nadpisywał żywych chipów dla `pogoda`, `pit`, `pensja`, `ile dni`! (Akcje klikalne `'intent'` / `'fuzzy'` nadal mogą się pokazać, jeśli pasują.)

#### 3.2 Stan ładowania `Pobieram: …` bez nadpisywania i bez duchów (`app.js`, `styles.css`)
- W `liveEval` dla `res.pendingOnline` (oraz analogicznie `res.pendingFx`):
  - Kasujemy timer `_staleTimer` i resetujemy `_staleField`/`_staleExpired`, zdejmujemy `.is-stale`, `.is-noparse`, `.is-blank`.
  - Ustawiamy `_calcResultTargetDisplay = loadingMsg` (np. `'Pobieram: Pogoda…'`) **PRZED** `fitCalcDisplay()`, dodajemy klasę `.is-loading` na `calcResult` (`color: var(--text-muted);` + delikatne wejście `opacity` ≤ 180 ms w `var(--ease-out)`, bez przesuwania i bez pulsowania w `prefers-reduced-motion`).
  - Debounce przed `MATM0_ONLINE.fetchQuery`: **650 ms** (zamiast 450 ms) + `MATM0_ONLINE.abortPending(qPending.key)` przed zaplanowaniem nowego timera (i przy zejściu z `pendingOnline` w linii 5443).
  - W `renderCalcResult`: gdy `prev` pochodziło ze stanu ładowania (`calcResult.classList.contains('is-loading')`), zdejmujemy `.is-loading` i **nie** tworzymy ducha `TextFlow.leave` ze starego napisu `Pobieram: Pogoda…`, żeby napis ładowania nigdy nie nakładał się na wynik (00:02 nagrania); nowy wynik wchodzi czysto przez standardowe `calcFadeIn` / `NumberFlow`.

#### 3.3 Ochrona zdań NL przed MathLive (`js/expr-to-latex.js`)
- W `cmdMixed` (`js/expr-to-latex.js:483-504`):
  - Rozdzielamy zbiór `CMD_WORDS` na:
    - **słowa-wyzwalacze matematyczne** (jednoznaczne komendy matematyczne z klawiatury `Wzory`, np. `rozwiąż`, `uprość`, `rozłóż`, `rozwiń`, `pochodna`, `druga`, `całka`, `granica`, `wierzchołek`, `delta`, `miejsca`, `zerowe`, `dziedzina`, `asymptoty`, `ekstrema`, `monotoniczność`, `parzystość`, `różnowartościowość`, `okres`, `odwrotna`, `złożenie`, `styczna`, `ciąg`, `ciągłość`, `dzielniki`, `pierwsza`, `rzymskie`, `arabskie`, `bin`, `hex`, `oct`, `dec`, `kanoniczna`, `prosta`, `odległość` — uwaga: `odległość` z nawiasami `(x;y)`, nie `odległość z A do B`! — `środek`, `schemat`, `bernoulliego`, `ułamek`, `krok`, `kroki`, `pole`, `pod`, `między` tylko z funkcją) oraz
    - **spójniki/przyimki pomocnicze** (`na`, `do`, `od`, `po`, `dla`, `w`, `i`, `czy`, `jest`, `z`, `funkcji`, `punkcie`, `przez`, `przy`, `gdy`, `wykresu`).
  - `cmdMixed` uruchamia się **tylko wtedy**, gdy:
    1. istnieje co najmniej jedno słowo-wyzwalacz matematyczne (ALBO jawny zapis matematyczny `x=...` / operator / `□` obok spójnika `dla`/`w`), oraz
    2. zapis NIE zawiera wzorca zegara (`\d{1,2}:\d{2}`) ani słowa-klucza NL spoza matmy (`pogoda`, `dojazd`, `trasa`, `jutro`, `pojutrze`, `czas`, `akcje`, `kurs`, `temperatura`, `odczuwalna`, `dni`, `godzin`, `minut`, `tygodni`, `miesięcy`, `lat`, `brutto`, `netto`, `vat`, `pit`, `pensja`, `rabat`, `napiwek`), oraz
    3. żaden nie-słowny segment `mathTex(...)` nie jest gołym słowem z ≥ 3 liter spoza nazw funkcji (w tym z polskimi znakami), np. `wroclaw`, `gdanska`, `krakowa`, `jutro`, `pogoda`.
  - Efekt: `pogoda na jutro wroclaw`, `dojazd z gdanska do krakowa`, `od 8:00 do 16:30`, `ile dni do 25.12` zwracają `null` i zostają czystym polem tekstowym; wszystkie wzory z klawiatury `Wzory` i `test/expr-to-latex.js` rysują się bez zmian.

---

### Filar 4: Zmiana „Ściąga” → „Instrukcja” + ikona SVG `#i-info`

1. **Sprite SVG (`index.html:43-101`):** dodajemy `<symbol id="i-info" viewBox="0 0 24 24"><circle cx="12" cy="12" r="10"/><path d="M12 16v-4M12 8h.01"/></symbol>`.
2. **Przyciski i etykiety (`index.html`, `app.js`, `js/steps-view.js`, `styles.css`):**
   - `#calcHelpOpen` (pasek `.calc-tools`): ikona `#i-info` + `<span class="calc-help-label">Instrukcja</span>`, `aria-label="Instrukcja komend kalkulatora"`, `data-hint="Instrukcja"`. W CSS dla wąskiego ekranu (`@media (max-width: 479px)` — telefon 320–430 px): `.calc-help-btn .calc-help-label { display: none; }` i kwadratowy cel dotykowy min `44×44 px` (z zachowaniem `:active { transform: scale(0.97); }`). Na szerszym ekranie (`>= 480 px` do `1023 px`) widać `#i-info` + `Instrukcja`.
   - `#calcHelpOpenWide`: `Otwórz pełną instrukcję`.
   - `#graphCommandHelpOpen`: `#i-info` + `Instrukcja`.
   - `#npHelpOpen`: `#i-info` + `Instrukcja` (zastępuje Unicode `ⓘ Ściąga`), `aria-label="Instrukcja notatnika"`.
   - `#npExportBtn` / `#npExportMenu`: `Instrukcja notatnika` / `Więcej: widok, przykład, instrukcja, eksport`.
   - `#commandHelpTitle`, `_HELP_DRAWER_TITLES`, `#commandHelpClose`, `#helpChips`, `.help-legend > summary`, komunikaty ładowania, tooltip notatnika (`app.js:15418`), tag źródła autocomplete (`app.js:17579`), etykieta w `js/steps-view.js:277`: wszystkie `Ściąga` / `ściągę` / `ściągi` → `Instrukcja` / `instrukcję` / `instrukcji`.
   - **Podpowiedź „Nie rozumiem…” (`app.js:3419-3435, 3520-3551`, `styles.css`):**
     - Tekst: `Nie rozumiem słowa „X”. Zobacz instrukcję` / `Nie rozumiem jednostki „X”. Zobacz instrukcję` / `Nie rozumiem tego zapisu. Zobacz instrukcję` (bez Unicode `ⓘ` w stringu).
     - Renderowanie DOM w `_renderEmptySuggest`: dla `kind === 'unknown'` tworzymy `<span class="calc-suggest-text">` (tekst z `text-overflow: ellipsis` na mobile) + `<svg class="ui-icon calc-info-icon" aria-hidden="true"><use href="#i-info"/></svg>` z `flex-shrink: 0` na końcu przycisku — ikona `(i)` jest zawsze ostra i nieucinana.
   - **Nietknięte celowo:** `js/methods-limits.js:2304` (czasownik „ściąga”), wewnętrzny klucz schematu `sp.ściąga` w `js/solution-model.js` / `js/solve-methods.js` / `js/solution-legacy.js`.

---

## Zostawione budowniczemu

- Dokładne nazwy pomocników wewnętrznych w `js/online-live.js` i kolejność reguł w `js/synonyms.js` (byle przeszły wszystkie testy z `scripts/run-tests.mjs`, w tym `test/baseline.js` i `test/synonyms.js`).
- Szczegóły stylów `.is-loading`, `.calc-info-icon` i breakpointu `.calc-help-label` (zgodnie z tokenami kolorów i regułami `AGENTS.md`).
- Zakres nowych testów jednostkowych (`test/color-online.js`, `test/synonyms.js`, `test/hint-rules.js`, `test/expr-to-latex.js`, `test/formula-keys.js`, `test/pl-unit-grammar.js`, `test/math-calculus.js`, `test/math-limits.js`, `test/math-steps.js`, `runCalcSmokeTests` w `app.js`) i testu E2E Playwright (scenariusz z nagrania: `pogoda` → chipy bez „Nie rozumiem” → `pogoda wrocław jutro` / `jutro pogoda wrocław` / `pogoda jutro wrocław` z mockiem Open-Meteo → brak ducha błędu nad `Pobieram:` → `Instrukcja` i cel dotykowy `#calcHelpOpen` na 320 px i 393 px).
