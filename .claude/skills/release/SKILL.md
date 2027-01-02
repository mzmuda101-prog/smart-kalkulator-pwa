---
name: release
description: Procedura wydania Smart Kalkulatora (podbicie wersji, synchronizacja service workera, commit, PR). Użyj, gdy zmiana ma trafić do użytkowników, czyli prawie zawsze po zmianie kodu aplikacji.
---

# Wydanie

Gałąź `main` jest produkcją na Vercel: scalenie PR wdraża aplikację. Dlatego wydanie to PR z zielonym CI,
a scala go Szeregowy. Nie pushuj na `main` i nie scalaj sam.

## Kroki

1. Pracuj na osobnej gałęzi od aktualnego `origin/main` (`git fetch`, potem rebase, nie `reset`: reset
   na nowszy `main` już raz cofnął cudzą pracę). Przed pushem `git diff --stat origin/main` ma pokazywać tylko Twoje zmiany.
2. Wersja: w `version.js` podbij `APP_VERSION` o jeden (`v1.09.70` → `v1.09.71`; większy etap zaokrąglij do `…0` albo `…5`).
   Sprawdź `git log -3` i `git show origin/main:version.js`: jeśli ten numer już poszedł, weź następny.
3. Zawsze potem `npm run sync-version`. Przepisuje `SW_FINGERPRINT` w `sw.js` i parametry `?v=` w `index.html`.
   Bez tego service worker nie widzi nowej wersji i telefony nie dostają przycisku „Odśwież”.
   Test `test/version-compare.js` pilnuje zgodności, ale tylko jeśli go uruchomisz.
4. Sprawdzenie: `scripts/check.sh` musi przejść. Zmiana w kodzie widocznym dla użytkownika: dodatkowo skill `verify`
   (zrzuty 390×844 i desktop). Zmiana w krokach rozwiązań: `npm run check:steps`. Testy ekranowe:
   lokalnie tylko pliki, których dotyczy zmiana (`npx playwright test test/e2e/<plik>.spec.js`). Pełny zestaw (ok. 17 min na Macu)
   puszcza CI w 8 częściach i musi być zielony; nie powtarzaj go lokalnie ani nie porównuj z czystym `main`.
5. Nowa lub rozbudowana komenda: smoke-testy w runnerach w `app.js`, podpowiedzi, przykłady i ściąga w `index.html`
   (każdy przykład ze ściągi ma dawać obiecany wynik). Zmiana domyślnego ustawienia to jednorazowa migracja
   ze znacznikiem (wzór: `test/settings-migration.js`).
6. Commit: `typ(kalkulator): krótki tytuł po polsku (vX.YY.ZZ)`, potem punkty `- …`. Typ to `release` dla wydania z podbiciem
   wersji, a `feat`, `fix`, `test`, `chore` dla commitów pośrednich. Bez emoji i bez dopisków o AI.
7. `git push -u origin <gałąź>` i `gh pr create --base main`. W opisie: co się zmienia dla użytkownika, dowód z `verify`,
   wynik `scripts/check.sh`. Poczekaj, aż wszystkie wymagane joby będą zielone: `check`, `steps`, `e2e`, `webkit` (`gh pr checks --watch`).
   `webkit` bez ani jednego kroku i ze stanem „cancelled” to brak maszyny z macOS, a nie błąd: ponawia go `ponow-safari.yml`. Gdy padnie, napraw przyczynę na tej samej gałęzi.
8. Zgłoś PR jako gotowy do scalenia. Scalenie wdraża produkcję, więc robi je Szeregowy po przeglądzie.

## Wpis „Co nowego”

W repo nie ma pliku ani sekcji o takiej nazwie (stan na v1.09.70). Opis zmian dla człowieka idzie do commita i opisu PR.
Gdy taki wpis się pojawi, dopisz go w tym kroku i tutaj.
