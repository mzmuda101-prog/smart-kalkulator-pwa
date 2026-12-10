---
description: Zespół testerów AI Smart Kalkulatora — kilka osób naraz używa aplikacji do prawdziwych zadań, potem segregacja znalezisk
argument-hint: "[liczba=6] [obszar, np. notatnik | klawiatura | warsztat | telefon]"
---

Uruchom przebieg testerów AI dla Smart Kalkulatora. Argumenty: `$ARGUMENTS`. Pierwsza liczba
to liczba testerów (domyślnie 6), słowo to obszar (`--area`, np. notatnik, klawiatura, warsztat,
komenda, podrecznik, telefon; puste = przekrój całej apki).
Pracuj w `/Users/mateuszuser/Programistyka/smart-kalkulator-pwa`.

## 1. Przygotowanie

- Serwer aplikacji dla testerów (port `7824`): sprawdź `curl -s -o /dev/null -w "%{http_code}" http://127.0.0.1:7824/`;
  gdy nie `200`, uruchom w tle `node scripts/dev-server.mjs 7824`.
- Obciążenie pamięci: `memory_pressure | tail -1`. Przy wolnej pamięci < 25% zmniejsz liczbę testerów (min. 2) i powiedz o tym.
- Sprzątanie po poprzednim przebiegu: `node scripts/tester/drive.mjs stop-all`.
- Identyfikator przebiegu: `R=$(date +%Y-%m-%d-%H%M)`, katalog `output/testerzy/$R/`.

## 2. Skład

- `node scripts/tester/pick.mjs --n=<liczba> [--area=<obszar>]` zwraca JSON osób z `docs/testerzy/osoby.md`.
- Imię sesji testera: krótkie, ascii, unikalne w przebiegu (np. `t1-student`).

## 3. Testerzy (równolegle, w tle, na lżejszym modelu)

Dla każdej osoby uruchom osobnego agenta równolegle (w tle), na lżejszym modelu (`flash` w subagentach / `sonnet` w Claude Code — nie marnuj najmocniejszego modelu na klikanie).
Każdy tester dostaje polecenie:

```
Najpierw przeczytaj w całości `.claude/agents/tester-apki.md` oraz `docs/testerzy/swiadomie-inaczej.md`, i postępuj dokładnie według nich.

imię: <imię>
przebieg: <R>
urządzenie: <device>
osoba: <id> — <kto>
zadanie: <zadanie>
limit: 45 czynności
```

Po zakończeniu wszystkich testerów:
1. `node scripts/tester/drive.mjs stop-all`
2. `node scripts/tester/summary.mjs <R>` (agregacja pomiarów `feel` i ocen).

## 4. Segregacja (Ty — koordynator, NIE testerzy)

Przeczytaj wszystkie `output/testerzy/$R/*/raport.md` oraz wynik `summary.mjs`. Dla każdego znaleziska:
1. **Krytyczne i Ważne odtwórz osobiście** własną sesją sterownika (`spr-<n>`, to samo urządzenie i kroki), oglądając zrzut ekranu. Jeśli nie da się odtworzyć — oznacz jako „nieodtworzone” i nie wpisuj do tabeli.
2. **Odrzuć**:
   - pozycje z `docs/testerzy/swiadomie-inaczej.md`,
   - ograniczenia samej emulacji (prawdziwa klawiatura iOS, kamera skanera, systemowy schowek) — jeśli ciekawe, dopisz osobno jako „do sprawdzenia na prawdziwym iPhonie”,
   - subiektywny gust bez konkretnej przeszkody lub błędny odczyt testera.
3. **Połącz duble** (ten sam problem u kilku testerów = jedno znalezisko, wyżej w priorytecie).
4. **Sprawdź poprawność matematyczną** (np. szybkim testem w Node / silniku) dla każdego zgłoszonego „złego wyniku”.
5. Zatrzymaj sesje sprawdzające: `node scripts/tester/drive.mjs stop-all`.

Dopisz potwierdzone znaleziska do tabeli w `docs/AUDYT-TESTERZY.md` (kolejne numery, Źródło `testerzy <R>`, Stan `nowe`, ścieżka do zrzutu z `output/`). Pod tabelą dopisz linię podsumowania odczucia dla przebiegu `<R>`.

## 5. Raport dla Mateusza (po polsku, zwięźle)

- Ilu testerów, ile ukończyło zadanie, agregat odczuć (średnie 1–5 oraz pomiary `feel`).
- Liczby: zgłoszone → potwierdzone → odrzucone (krótko dlaczego).
- Potwierdzone znaleziska posortowane od najważniejszych (osobno: Bugi/Niedociągnięcia oraz pomysły QoL), z numerem z tabeli.
- Konkretna propozycja, co warto naprawić w pierwszej kolejności. **Nic nie naprawiaj bez decyzji Mateusza.**

## 6. Naprawa (po decyzji Mateusza)

Dla każdego zaakceptowanego znaleziska: `systematic-debugging` → najpierw padający test (Node lub Playwright) → poprawka → weryfikacja (`npm test`, Playwright, `npm run check`, `npm run lint`) → aktualizacja Stanu w `docs/AUDYT-TESTERZY.md` na `naprawione vX.YY.ZZ` → wydanie zgodnie z `AGENTS.md`.
