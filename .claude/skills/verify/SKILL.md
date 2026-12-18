---
name: verify
description: Jak naprawdę sprawdzić zmianę w Smart Kalkulatorze w działającej aplikacji. Użyj przed uznaniem zmiany za gotową (UI, wyniki, Notatnik, service worker) i gdy trzeba obsłużyć przeglądarkę sterownikiem scripts/tester/drive.mjs. Daje dowód w postaci zrzutów ekranu.
---

# Sprawdzenie zmiany w działającej aplikacji

Testy Node i `scripts/check.sh` pokazują, że logika się nie rozjechała. Nie pokazują, że ekran wygląda
dobrze i że przycisk reaguje. Tu sprawdzasz to oczami, na zmienionym miejscu, i zostawiasz dowód.

## 1. Start

- Serwer: `curl -s -o /dev/null -w "%{http_code}" http://127.0.0.1:7824/`. Gdy nie `200`, uruchom w tle
  `node scripts/dev-server.mjs 7824` (inny port: zmienna `APP_URL` dla sterownika).
- Zawsze patrz na kod z bieżącego worktree, nie na zainstalowaną apkę ani produkcję.
- Zmiana dotyka service workera, wersji lub cache? Użyj `offline <imię> on` i `reopen`, żeby sprawdzić tryb offline
  i to, że po podbiciu wersji pojawia się „Odśwież”.

## 2. Przejście przez zmienione miejsce

Najpierw ustal, które miejsce w UI zmiana dotyka, i wykonaj tam prawdziwą czynność użytkownika od początku do końca
(wpisz wyrażenie, otwórz kroki, dopisz linię w Notatniku), a nie tylko otwórz ekran. Powtórz na czterech konfiguracjach:

| konfiguracja | polecenie startu |
|---|---|
| telefon 390×844, WebKit (jak zainstalowana apka) | `drive.mjs start v1 --device=iphone --run=$R` |
| komputer 1440×900, Chromium | `drive.mjs start v2 --device=desktop --run=$R` |
| komputer w WebKit | `drive.mjs start v3 --device=desktop --engine=webkit --run=$R` |
| telefon w Chromium | `drive.mjs start v4 --device=iphone --engine=chromium --run=$R` |

`R=$(date +%Y-%m-%d-%H%M)`. Układ telefonu oceniaj tylko w 390×844; profil „iPhone 13” z Playwrighta ma 664 px wysokości i daje za mały ekran.
Przy zmianie wyglądu dołóż `--theme=dark`. Na koniec zawsze `errors` (musi być puste) i `stop <imię>`.

## 3. Jedna próba, która ma się nie udać

Wymyśl wejście, przy którym zmiana powinna odmówić albo zachować się ostrożnie, i sprawdź, że tak jest:
dzielenie przez zero, pusty wpis, bardzo długi tekst, niedomknięty nawias, jednostki z różnych wymiarów
(`5 m + 3 kg`). Apka ma nie wywalić błędu JS, nie zgubić danych i nie pokazać wyniku, którego nie da się obronić.
Wynik, który wygląda dobrze, ale jest zły, to najgorszy błąd tej aplikacji; porównaj liczbę z niezależnym źródłem
(Excel, SymPy, kalkulator w terminalu), a nie z samą apką.

## 4. Dowód

Zrzut z `look` leży w `output/testerzy/$R/<imię>/shot-NNN.png` (katalog jest poza gitem). Obejrzyj go narzędziem Read.
Nie opisuj ekranu z listy elementów. W opisie PR podaj, które zrzuty (konfiguracja, krok) pokazują zmianę,
i co zobaczyłeś na próbie z punktu 3. Sprawdź też pole `checks` z `look`: `overflowX`, `clipped`, `tinyTargets`.

## Sterownik `node scripts/tester/drive.mjs`

Każde wywołanie zwraca JSON. Każda sesja ma imię (ascii, unikalne w przebiegu).

```
start <imię> --device=iphone|iphone-landscape|ipad|desktop --run=<przebieg> [--theme=dark|light] [--engine=webkit|chromium]
look <imię>          # zrzut PNG + elements [{i, role, name, state, x, y, w, h}] + app (stan) + checks + downloads
tap <imię> --el=<i>  # albo --xy=x,y (piksele CSS jak na zrzucie) albo "tekst przycisku"
hold <imię> --el=<i> [--ms=600]   # przytrzymanie palcem: Kroki na =, menu formatów, dymki; heldShot = zrzut w trakcie
type <imię> "tekst"      clear <imię>      key <imię> Enter|Backspace|Escape|ArrowLeft|Control+z
drag <imię> x1,y1 x2,y2 [--finger --hold=500]   # myszą albo palcem (warianty klawiszy we Wzorach)
scroll <imię> 400 [--dx=300] [--xy=x,y]          paste <imię> --text="linia 1\nlinia 2"
select <imię> --el=<i> "<opcja>"                 rotate <imię>
offline <imię> on|off    reopen <imię>   # tryb samolotowy; zamknij kartę i otwórz apkę (sprawdza zapis w localStorage)
text <imię>   wait <imię> 1000   errors <imię>   feel <imię>   stop <imię>   stop-all
```

Pętla: `look`, obejrzyj zrzut, czynność, `look`. Co kilka czynności `errors`. `feel` (przed `stop`) podaje
`dead` (ekran bez widocznej zmiany), `reactMs` i `jumpPx` (skok treści > 80 px). Na koniec `stop <imię>`, a po przebiegu
wielu sesji `stop-all`. Nie zostawiaj działających przeglądarek.

## Czego to nie zastępuje

- `npm run test:e2e` (Playwright) to osobny, wolny zestaw; ma porażki niezwiązane ze zmianą, więc porównuj z wynikiem na czystym `main`, nie z zerem.
- Skaner z kamerą, prawdziwa klawiatura iOS i schowek systemowy nie działają w emulacji; zapisz je w PR jako „do sprawdzenia na iPhonie”.
- Zespół testerów z osobami: komenda `/testerzy`.
