# Smart Kalkulator

**Kalkulator, który rozumie zdania i rozwiązuje zadania krok po kroku. Offline, po polsku.**

`100 zł + 23% vat` · `ile dni do 25.12` · `czas w Tokio` · `2 kg na lb` · `rozwiąż x^2 - 5x + 6 = 0` · `całka x * e^x`

PWA bez frameworka i bez etapu budowania: czysty JavaScript, HTML i CSS. To, co leży w repo,
dostają użytkownicy. Wersja: **v1.09.74**. Demo: <https://kalkulator-by-matm0.vercel.app>

<p align="center">
  <img src="docs/images/screenshot-desktop.png" alt="Całka przez części rozpisana krok po kroku" width="820">
</p>
<p align="center">
  <img src="docs/images/screenshot-graph.png" alt="Trzy wykresy naraz: funkcja, parabola i okrąg" width="820">
</p>
<p align="center">
  <img src="docs/images/screenshot-mobile.png" alt="Widok mobilny z wynikiem równania kwadratowego" width="260">
</p>

## Co potrafi

- **Parser zdań (PL/EN)**: jednostki i algebra wymiarowa (`5 km * 5 km` → km²), pieniądze
  (VAT, brutto/netto, procenty, napiwki), daty i strefy czasowe, czas roboczy, duże liczby
  całkowite na `BigInt`.
- **Własny silnik CAS krok po kroku** (deterministyczny, bez AI): równania, nierówności i układy,
  granice, pochodne, całki, liczby zespolone, macierze na dokładnych ułamkach (`BigInt ℚ`),
  szeregi i Taylor, równania różniczkowe. Wyniki są sprawdzane podstawieniem lub numerycznie.
- **Chemia**: bilansowanie równań, stopnie utlenienia, redoks (bilans elektronowy i jonowo-elektronowy).
  Stechiometria z reakcji jest dopiero w planach.
- **Edytor wzorów 2D** na drzewie slotów (`js/formula-tree.js`), klawiatura wzorów i MathLive
  offline. Własne animacje na GPU (`<number-flow>` i `FormulaFlow`).
- **Skaner wzorów** ze zdjęcia, aparatu lub PDF: lokalnie, w Web Workerze (Rust/WASM
  `formula-image.wasm` + modele ONNX). Dziś o wyniku głosują dwa modele (FormulaNet-S i Texo
  int8, około 49 MB), co poprawia pewność, ale wydłuża odczyt na telefonach. Trwają prace nad
  jednym, szybszym modelem.
- **Wykresy 2D**: jawne, uwikłane, parametryczne i biegunowe, kilka serii naraz.
- **Notatnik obliczeniowy** w Web Workerze (zmienne, etykiety, szablony, eksport),
  **Warsztat** (przeliczniki do remontu, ogrodu, domu) i podręcznik wzorów (209 wzorów w 15 działach).
- **PWA**: instalacja na ekranie głównym, cache offline.

## Prywatność i sieć

Aplikacja jest **offline-first** i **nie ma telemetrii**: w tle nic nie jest wysyłane.
Zapytania sieciowe idą tylko na jawne żądanie użytkownika, z cache (TTL) i powrotem do trybu offline:

- waluty: NBP i Frankfurter,
- pogoda: Open-Meteo,
- trasy: OSRM,
- krypto: Coinbase,
- akcje i ETF: własny endpoint `/api/quote` (Yahoo Finance).

## Przykłady

```text
15% napiwku od 80 zł        tydzień 44 2026           16:00 CET na UTC
5:00 min/km na km/h         1 TB przy 100 Mbps        masa molowa C6H12O6
rozwiąż x^2 - 5x + 6 = 0    pochodna x^3 * sin(x)     całka x^2 od 0 do 1
f(x)=sin(x) ;; x^2+y^2=25   (zakładka Wykresy i komendy: dwa wykresy naraz)
```

Pole wyrażenia rotuje przykładami tego, co silnik potrafi. Każdy z nich pilnuje
`test/placeholder-examples.js`, więc podpowiedź nie obiecuje funkcji, której nie ma.
Pełna lista komend jest w aplikacji w oknie **Instrukcja**.

## Uruchomienie

```bash
npm install
npm run dev        # http://127.0.0.1:3000
```

Nie ma kroku budowania. Serwer deweloperski ustawia nagłówki COOP/COEP, których wymaga
wielowątkowy WASM skanera.

## Jakość

Zła odpowiedź, która wygląda dobrze, jest tu najgorszym błędem, dlatego wyniki sprawdza się
niezależnym torem, a nie samą aplikacją.

- `scripts/check.sh`: Biome (lint), TypeScript (`// @ts-check`) i 74 zestawy testów Node.
  To ta sama bramka, którą uruchamia CI.
- Około 486 testów E2E Playwright (Chromium i WebKit na różnych rozmiarach ekranu), a zachowanie
  Safari dodatkowo na macOS.
- Niezależna weryfikacja matematyki: math.js (pieniądze, jednostki) i SymPy (każde „=” w krokach
  rozwiązań, `npm run check:steps`).
- `main` to produkcja na Vercel, więc zmiany idą przez gałąź i pull request.

Znane ograniczenie: część testów E2E ma porażki niezwiązane ze zmianami, więc nie wchodzą do bramki.
Szczegóły są w `docs/JAKOSC.md`.

## Wersjonowanie

Jedno źródło prawdy: `version.js` → `APP_VERSION` (np. `v1.09.74`), czyli cache service workera i
napis w ustawieniach. Modele skanera mają osobny `MODELS_CACHE` (`matm0-models-v1`), bumpowany
przy zmianie modelu.

Po zmianie wersji uruchom **`npm run sync-version`**. Wpisuje `SW_FINGERPRINT` do `sw.js`,
bo przeglądarka instaluje nowy service worker tylko wtedy, gdy plik `sw.js` się zmieni.

## Licencja

Smart Kalkulator jest wolnym oprogramowaniem na licencji **GNU AGPL w wersji 3** (`AGPL-3.0-only`, pełny tekst: [`LICENSE`](LICENSE)).

Copyright (c) 2026 mzmuda101-prog

- Wolno używać aplikacji, kopiować ją, zmieniać i rozdawać, także zarobkowo.
- Kto rozdaje swoją wersję albo wystawia ją w internecie, musi pokazać jej kod źródłowy na tej samej licencji i zostawić
  informacje o autorach.
- Aplikacja działa bez żadnej gwarancji.
- Prawa autorskie do własnego kodu zostają przy autorze, więc może go w przyszłości wydać też na innej licencji.
  To, co już wyszło na AGPL, zostaje na AGPL.

Skąd AGPL: aplikacja zawiera wagi modelu Texo, które są na tej licencji. Biblioteki, fonty, ikony i modele innych autorów
mają własne licencje; ich spis i teksty są w [`THIRD-PARTY-NOTICES.md`](THIRD-PARTY-NOTICES.md).
Aplikacja jest darmowa. To streszczenie nie zastępuje tekstu licencji.

## Dokumentacja wewnętrzna

- [`docs/ENGINE-STRATEGY.md`](docs/ENGINE-STRATEGY.md): strategia silnika
- [`docs/ROADMAP.md`](docs/ROADMAP.md): roadmapa
- [`docs/JAKOSC.md`](docs/JAKOSC.md): jak sprawdzamy poprawność
- [`docs/SCANNER-PLAN.md`](docs/SCANNER-PLAN.md): plan skanera
- [`docs/AUDYT-TESTERZY.md`](docs/AUDYT-TESTERZY.md): audyt testerów AI i otwarte znaleziska
