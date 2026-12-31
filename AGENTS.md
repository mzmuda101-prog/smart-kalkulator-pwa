# Smart Kalkulator — instrukcje dla agentów AI

PWA: kalkulator z językiem naturalnym (polski i angielski), jednostkami, pieniędzmi, datami i notatnikiem.
Czysty JavaScript, HTML i CSS, bez frameworka i bez budowania, więc to, co leży w repo, jest tym, co dostają użytkownicy.

## Praca i wydawanie
- Zmiany idą przez pull request, bo `main` jest produkcją na Vercel i każdy push od razu wdraża aplikację. Nie pushuj na `main`; scala Szeregowy, gdy CI jest zielone.
- Zmiana jest gotowa, gdy `scripts/check.sh` przechodzi (to samo robi CI w jobie `check`) i skill `verify` pokazuje dowód na zrzutach. Samo „testy przeszły” nie wystarcza przy zmianie, którą widać na ekranie.
- Nie osłabiaj sprawdzeń, żeby przejść: `scripts/check.sh`, `.claude/hooks/`, `.claude/settings.json` i `.github/workflows/` są zablokowane dla edycji przez agenta. Jeśli sprawdzenie jest błędne, opisz to w PR.
- Nowy test do bramki dodaje się jako plik w `scripts/ci/` (opis w `scripts/ci/README.md`); `scripts/check.sh` sam go uruchomi.
- Procedura wydania (wersja, `sync-version`, format commita, PR) jest w skillu `release`. Bez `npm run sync-version` po zmianie `APP_VERSION` telefony nie dostaną przycisku „Odśwież”.
- W tym katalogu może równolegle pracować inna sesja albo agent, więc zacznij od `git status` i `git log -3`.

## Środowisko
- `npm run dev` startuje serwer na porcie 3000. Testerzy AI używają portu 7824, a Playwright portu 7920; nie zajmuj ich czym innym.
- `npm test` uruchamia `scripts/run-tests.mjs`: strażnicy wydania lecą pierwsi, reszta równolegle (około 2 minuty). Nie zamieniaj tego na łańcuch `&&`, bo pierwsza porażka obcięłaby strażników wersji, które mają zadziałać zawsze.
- Długie testy puszczaj w tle i reaguj na pierwszą porażkę zamiast czekać do limitu. Playwright przy naprawianiu uruchamiaj z `-x` i tylko potrzebny plik.
- `npm run check:steps` sprawdza SymPy każde „=” w krokach rozwiązań; uruchom po zmianach w krokach (pierwsze użycie: `scripts/steps-check/README.md`), bo błąd matematyczny w kroku wygląda wiarygodnie i nikt go nie zauważy.
- Playwright ma na `main` porażki niezwiązane z Twoją zmianą, więc przed uznaniem porażki za swoją uruchom ten sam plik na czystym `main`.

## Poprawność wyników
- Wynik obliczenia sprawdzaj niezależnym torem, nie samą aplikacją: math.js (pieniądze, jednostki w testach `*-oracle.js`) albo SymPy (kroki). Zły wynik, który wygląda dobrze, jest tu najgorszym błędem.
- Zachowanie Excela i Worda (rozliczanie dat jak w Excelu, edycja jak w Wordzie) sprawdzaj na prawdziwym programie, na Macu przez AppleScript, a nie z pamięci, bo pamięć myli się w szczegółach (`docs/JAKOSC.md`, punkt 5).
- Nową lub rozbudowaną komendę zapisz w smoke-testach runnerów w `app.js` (`{expr, value/unit/tol}` z komentarzem), podepnij pod podpowiedzi i przykłady i zaktualizuj ściągę w `index.html`. Każdy przykład ze ściągi ma naprawdę dawać obiecany wynik, bo użytkownik skopiuje go jako pierwszy.
- Zmiana domyślnego ustawienia to jednorazowa migracja ze znacznikiem (wzór: `test/settings-migration.js`), bo inaczej nadpisze wybór istniejących użytkowników.

## Układ i UI
- Układ panelu na telefonie oceniaj w 390×844, jak w zainstalowanej apce. Profil Playwright „iPhone 13” ma 664 px wysokości (paski Safari) i pokazuje za mały ekran.
- `maximum-scale` w viewport jest celowe; nie zgłaszaj tego jako błędu dostępności.
- Każde `:hover` stoi w `@media (hover: hover)`, żeby dotyk nie zostawiał lepkich stanów. Podpowiedzi robisz przez `data-hint` (`js/cursor-hint.js`).
- Rysunek na canvasie ma być wierny sam w sobie, czyli prawdziwa symulacja, nie ozdobnik.
- Bez emoji w UI, kodzie i commitach; ikony są rysowane SVG.
- Jedna funkcja ma jedno miejsce w UI; powtórka wymaga dobrego powodu.

## Kierunek skanera (cel na 2026-12-12)
- Od v1.08.85 przy zdjęciach głosują dwa modele (nasz FormulaNet-S i Texo int8 w `models/texo-int8`): cicho złe odczyty spadły z 176 do 37, ale odczyt na telefonach trwa za długo. Cel: Texo ma zniknąć, a jeden własny model ma dawać tę samą pewność co głosowanie w czasie jednego modelu. Każda praca nad skanerem ma do tego przybliżać.
- Miary: `npm run bench:scanner -- --full` (cicho złe nie więcej niż 37 bez drugiego modelu) i `npm run bench:scanner-doc -- --name=wyklad`.

## Kod
- `npm run check` (TypeScript, `checkJs`) sprawdza cały kod aplikacji; zostajemy przy `.js`, a typy opisuje JSDoc, `globals.d.ts` i `js/smart-parser.d.ts`. Błędu nie wyciszaj przez `@ts-ignore`, `@ts-nocheck` ani `any`, tylko popraw kod albo opis. Pliki w `scripts/` i `test/` sprawdzane są tylko w edytorze i tylko z `// @ts-check`, więc zaczynaj od niego nowe.
- `scripts/ci/null-check.mjs` nie pozwala, żeby przybyło miejsc z niesprawdzonym `null`. `npm run lint` (Biome) łapie tylko reguły na prawdziwe błędy.
