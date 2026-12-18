# Instrukcja dla recenzenta

Smart Kalkulator to PWA w czystym JavaScripcie (bez budowania). Gałąź `main` jest produkcją na Vercel:
scalony PR trafia do użytkowników od razu. Przeglądasz diff bez znajomości projektu, więc trzymaj się tego, co poniżej.

## Co jest poważnym błędem

Zgłaszaj tylko to, co możesz wskazać w kodzie. Każde twierdzenie o zachowaniu ma dowód w formie `plik:linia`
(a przy zmianie danych wejściowych: wejście i wynik, który wychodzi). Bez dowodu to hipoteza, napisz to wprost.

1. Utrata danych. Nadpisanie lub skasowanie notatek, stałych użytkownika i ustawień w `localStorage`;
   zmiana formatu zapisu bez migracji; zmiana domyślnego ustawienia bez jednorazowej migracji ze znacznikiem
   (wzór: `test/settings-migration.js`).
2. Zły wynik obliczeń. Pieniądze (zaokrąglenia, VAT, waluty), jednostki (przeliczenia, wymiary), daty
   (`31.01 + 1 miesiąc` ma dać ostatni dzień lutego, jak w Excelu), matematyka i kroki rozwiązań.
   Zły wynik, który wygląda wiarygodnie, jest gorszy niż błąd. Pytaj, czy jest test z niezależnym torem
   (math.js lub SymPy), a nie tylko z wartością wpisaną z aplikacji.
3. Zepsuty tryb offline albo „Odśwież” service workera. Zmiana plików aplikacji bez podbicia `APP_VERSION`
   w `version.js` i bez `npm run sync-version` (rozjazd `SW_FINGERPRINT` w `sw.js` i `?v=` w `index.html`),
   nowy plik niewpisany w cache `sw.js`, `importScripts` lub zasoby sieciowe, których offline nie ma.
4. Układ 390×844 (telefon, zainstalowana apka): ucięty lub zasłonięty element, poziomy scroll strony,
   cel dotykowy mniejszy niż wygodny pod kciuk, `:hover` poza `@media (hover: hover)`.
5. Zgodność z Excelem i Wordem tam, gdzie zmiana ją deklaruje lub dziedziczy: arytmetyka dat, zaokrąglanie,
   zachowanie edycji tekstu. Zachowanie programu sprawdza się na prawdziwym programie, nie z pamięci.
6. Wdrożenie. Zmiana `package.json`, `vercel.json` lub `.vercelignore`, która wycina plik potrzebny przy `npm install`
   na Vercelu (strażnik: `test/vercel-deploy.js`), albo dodaje sekret do repo.

## Co pomijać

- `package-lock.json`, katalogi `lib/` i `dist/`, `js/vendor/` (kopia z `node_modules` robiona przez `postinstall`).
- To, co sprawdza CI (job `check`: lint Biome, TypeScript dla plików z `// @ts-check`, testy Node). Nie powtarzaj błędu lintu ani typu.
- Zmiany tylko w zrzutach, `docs/`, `mockups/` i `output/`.

## Drobiazgi

Styl, nazwy, kolejność kodu i komentarze to drobiazgi. Daj najwyżej 5 takich uwag, na końcu, pod nagłówkiem „Drobiazgi”.
Bez emoji i bez pochwał.

## Format odpowiedzi

Najpierw poważne błędy, każdy w formie: `plik:linia`, co jest nie tak, wejście lub sytuacja, w której to widać,
skutek dla użytkownika. Jeśli nie znalazłeś poważnych błędów, napisz to jednym zdaniem i wymień, co sprawdziłeś.

## Bramka

- Usunięcie pliku ze `scripts/ci/` albo wyłączenie w nim testu osłabia bramkę: zgłoś to jako poważne, chyba że PR wprost mówi, że Mateusz się zgodził.
