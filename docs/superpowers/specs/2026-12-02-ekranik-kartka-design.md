# Ekranik „Kartka” (A1) — projekt

Data: 2026-12-02 · Wersja wyjściowa: v1.06.66 · Makieta zaakceptowana: `.superpowers/brainstorm/…/ekranik-a1-v2.html`

## Po co

Mateusz chce jednego, dobrze wykorzystanego ekranika wyniku w sekcji „Licz” (mniejszą wersję usunięto w v1.06.66).
Dziś przy wzorach ten sam zapis widać dwa razy (tekst u góry + rysunek obok wyniku); rysunek ściska się z wynikiem,
na Androidzie wychodzi za krawędź, a dymek „Uzupełnij granicę” zasłania „lim”. Poprawienie jednej rzeczy we wzorze
jest trudne: ⌫ przy pustym okienku usuwa cały szablon (np. całe `lim n→∞ (…)`) — nagranie Mateusza IMG_1324.
Inspiracja: Photomath (jeden zapis, który się edytuje) — bierzemy pomysł, nie wygląd.

## Cele

1. **Jeden zapis** na górze ekranika, od lewej. Bez dubla tekst + rysunek.
   - Zwykłe działania i zdania (`125 × 8 + 40`, `100 zł + 23% vat`, `5 km na mile`) — tekst, czcionką zwykłą
     (proporcjonalną, nie maszynową), z natywnym kursorem.
   - Wzory (to, co dziś `exprToLatex` rysuje: granice, ułamki piętrowe, pierwiastki, potęgi, całki…) — rysunek
     z kursorem i okienkami `□`; rysunek zastępuje tekst w tym samym miejscu.
2. **Wynik duży, wyrównany do prawej**, na dole ekranika — jak dziś, z animacją cyfr NumberFlow (decyzja Mateusza:
   tylko zapis od lewej, wynik zostaje po prawej).
3. **„Kroki ›” / „Rozpisz ›” jako szeroki pasek** na dole ekranika (zamiast małej pigułki). Wyszarzony, gdy wyniku brak.
4. **Edycja wzoru jak na kartce:** stuknięcie w rysunek ustawia kursor w tym miejscu; ⌫ kasuje po kawałku:
   w pustym okienku najpierw cofa kursor do poprzedniego pola/znaku, a cały szablon znika dopiero, gdy wszystkie
   jego okienka są puste i kursor stoi tuż za nim.
5. **Kolejność ważności przy braku miejsca** (reguła Mateusza): elementy pomocnicze znikają pierwsze.
   Od najmniej ważnego:
   1. podpowiedź niepełnego zapisu („Uzupełnij mianownik”),
   2. chipy podpowiedzi pod polem (`calcLiveHint`),
   3. zmniejszanie rysunku wzoru (do progu czytelności 0,5×; dalej przewijanie zapisu w poziomie),
   4. zmniejszanie czcionki wyniku (istniejące dopasowanie).
   Nigdy nie znikają: zapis, wynik, pasek Kroki/Rozpisz (gdy jest wynik z krokami/rozpisaniem).
6. Dymek/podpowiedź nigdy nie zasłania zapisu (naprawa błędu z nagrania).

## Poza zakresem (non-goals)

- Tryb „Zdanie” (`calc-layout-toggle`, taśma `calc-tape`) — zostaje jak jest; nowy ekranik dotyczy trybu z klawiszami.
- Notatnik, Narzędzia, skaner — bez zmian (skaner dalej używa `matm0FormulaMarkup`).
- Taśma z poprzednim obliczeniem w ekraniku (była w A2 — Mateusz wybrał A1 bez niej).
- Nowe klawisze, nowa klawiatura — bez zmian (v1.06.60 zostaje).
- Tablet/komputer: ten sam układ elementów, ale bez osobnego przeprojektowania ich proporcji w tym etapie.

## Anty-cele (porażka, nawet jeśli „działa”)

- Pisanie zwykłych rachunków i zdań staje się wolniejsze lub dziwniejsze niż dziś (np. kursor skacze, autouzupełnianie
  lub wklejanie przestaje działać, klawiatura systemowa się chowa).
- Ekranik zmienia wysokość albo klawisze skaczą w trakcie pisania.
- Przejście tekst ↔ rysunek miga lub przesuwa wynik.
- Animacje cyfr wyniku tracą płynność z v1.06.63–66.

## Ograniczenia

- Czysty JS/HTML/CSS bez budowania; nowe pliki z `// @ts-check`; bez emoji; `:hover` w `@media (hover: hover)`.
- Offline-first; rysunek dalej przez `vendor/mathlive/mathlive-ssr.min.mjs` (sam renderer, leniwie).
- Źródłem prawdy zostaje tekst w `#calcExpr` (parser `smart-parser.js`, historia, wklejanie, Ans, skaner).
- Każdy przykład ze ściągi dalej daje obiecany wynik; testy `npm test` + e2e zielone.
- Telefon jest priorytetem (iPhone 393×852, Android); działa też iPhone SE (bez dopłaty miejsca).

## Podejścia (rozważone)

1. **Własny edytor nad tekstem — WYBRANE** (wybór Claude'a; Mateusz zostawił technikę Claude'owi).
   `#calcExpr` zostaje prawdziwym polem (fokus, klawiatura systemowa, IME, wklejanie, cofanie). Przy zwykłym tekście
   widać samo pole (inna czcionka/wyrównanie). Przy wzorze pole staje się niewidoczne (nie `display:none` — dalej ma
   fokus i zaznaczenie), a w jego miejscu rysunek z kursorem. Kursor i stuknięcia mapowane między pozycją w tekście
   a elementami rysunku.
   + parser i wszystkie ścieżki tekstowe bez zmian, brak nowych bibliotek, reuse `exprToLatex` / `formula-keys`.
   − trzeba zbudować i przetestować mapowanie tekst ↔ rysunek.
2. **MathLive mathfield (gotowy edytor 2D)** — odrzucone: ~+250 KB gzip, własny model (konwersja tekst ↔ LaTeX przy
   każdym klawiszu), zdania po polsku i jednostki niewygodne, znane problemy z klawiaturą iOS.
3. **Rysunek tylko do oglądania, edycja w tekście po stuknięciu** — odrzucone: nie rozwiązuje problemu z nagrania
   (nie da się poprawić jednej rzeczy we wzorze na rysunku).

## Projekt

### Układ ekranika (telefon)
```
┌───────────────────────────────┐
│ zapis (tekst albo rysunek) │   │  ← od lewej, kursor
│ [podpowiedź — pierwsza znika] │
│                        WYNIK  │  ← duży, do prawej, NumberFlow
│ [        Kroki ›            ] │  ← pasek, tylko gdy są kroki/rozpisanie
└───────────────────────────────┘
```
Pusty ekran: placeholder od lewej + przykłady (dwa rzędy) — jak dziś, ale od lewej.
Wysokość ekranika — bez zmian względem v1.06.66 (stała, zależna tylko od rozmiaru ekranu).

### Kiedy tekst, kiedy rysunek
- Decyduje istniejąca reguła: `exprToLatex(raw)` zwraca LaTeX → rysunek; `null` → tekst. (Dziś proste działania
  i pieniądze nie są rysowane — to zostaje.)
- Przejście tekst ↔ rysunek: krótkie przenikanie (opacity), bez zmiany wysokości; wynik się nie rusza.
- Brak biblioteki (offline bez cache) → zostaje tekst (jak dziś).

### Kursor w rysunku
- `exprToLatex` dostaje pozycję kursora (jak dziś `activeSlotIdx`) i wstawia w tym miejscu znacznik
  (`\htmlData{caret=1}{}` lub równoważny), rysowany w CSS jako migająca kreska (bez migania przy `prefers-reduced-motion`).
- Gdy kursor stoi w okienku `□`, okienko jest podświetlone (istniejące zachowanie) zamiast kreski.

### Stuknięcie w rysunek
- `exprToLatex` oznacza fragmenty zapisu ich zakresem w tekście (`\htmlData{at=start-end}{…}`), co najmniej na
  poziomie: liczba/zmienna/znak, okienko `□`, licznik, mianownik, wykładnik, wnętrze pierwiastka, dolna granica.
- Stuknięcie → najbliższy oznaczony element → kursor w tekście na lewą lub prawą krawędź zakresu (zależnie od
  połowy elementu, w którą trafiono). Okienko `□` → zaznaczenie tego okienka.

### ⌫ po kawałku (`formula-keys.smartBackspace`)
- Kursor tuż za pustym okienkiem / w pustym okienku, a szablon ma jeszcze jakieś niepuste pole → kursor przeskakuje
  do poprzedniego pola (nic nie jest kasowane).
- Wszystkie pola szablonu puste → kasowanie całego szablonu (jak dziś).
- Zaznaczony zwykły znak → kasowanie znaku (jak dziś).
- Dotyczy klawisza ⌫ na klawiaturze „Liczby”, „Wzory” i klawisza Backspace z klawiatury systemowej/fizycznej
  (jedna ścieżka).

### Priorytety miejsca
- Jedna funkcja dopasowania (rozszerzenie dzisiejszego `_fitCalcFormula` / `fitCalcDisplay`) liczy, czy zapis +
  podpowiedź + wynik + pasek mieszczą się w stałej wysokości, i chowa/zmniejsza elementy w kolejności z Celu 5.
- Za szeroki rysunek po zejściu do 0,5× → przewijanie zapisu w poziomie tak, by kursor był widoczny.

### Etapy wydań (proponowane)
1. **Układ A1** (zapis od lewej, zwykła czcionka, wynik po prawej, pasek Kroki/Rozpisz, rysunek zamiast tekstu
   przy wzorach — na razie kursor tylko na końcu/w aktywnym okienku, priorytety miejsca, naprawa dymka).
2. **⌫ po kawałku** (niezależne, małe; może wejść razem z 1).
3. **Kursor w dowolnym miejscu rysunku + stuknięcia** (mapowanie tekst ↔ rysunek).

## Decyzje doprecyzowane po przeglądzie (decyzje Claude'a — do sprawdzenia przez Mateusza)
1. **Długi tekst:** pole tekstowe może zawinąć się do 2 linii (jak dziś), wysokość ekranika się nie zmienia; dłuższy
   tekst przewija się w polu. Przewijanie w poziomie dotyczy tylko rysunku.
2. **Etap 1 bez mapowania:** rysunek jest pokazywany, gdy kursor stoi na końcu zapisu albo w okienku `□`; gdy kursor
   jest w środku wzoru (strzałki, stuknięcie w tekst), na ten czas widać tekst. Etap 3 usuwa to ograniczenie.
3. **Kto łapie dotyk:** przy wzorze rysunek leży na wierzchu i przyjmuje stuknięcia; w obsłudze stuknięcia
   synchronicznie `calcExpr.focus()` + `setSelectionRange` (iOS: klawiatura systemowa nie może się chować). Pole
   pod spodem jest przezroczyste i bez `pointer-events`, ale ma fokus i zaznaczenie.
4. **Rysunek na całą szerokość:** `#calcFormula` wychodzi z wiersza wyniku do górnej linii zapisu (w miejsce pola);
   próg 0,5× liczony od pełnej szerokości ekranika. Wiersz wyniku ma już tylko wynik (+ `≈`).
5. **Wysokość:** pasek Kroki/Rozpisz zajmuje miejsce dzisiejszej pigułki „Kroki ›” pod wynikiem — w ramach obecnej
   wysokości (FX_ROOM 56/40/0 bez zmian). Na niskim telefonie (SE) obowiązuje ta sama kolejność ważności.
6. **Pozostałe elementy:** `≈` (szczegóły) zostaje przy wyniku; „Kopiuj” bez zmian; pasek zastępuje tylko przycisk
   `#calcExplainTip`; rozpisanie (`#calcExplain`) i jego zachowanie bez zmian.

## Zostawione budowniczemu
- Dokładne odstępy, wielkości czcionek, wygląd paska (zgodnie z makietą i istniejącymi tokenami kolorów).
- Sposób oznaczania zakresów w `exprToLatex` i wybór elementu przy stuknięciu.
- Testy: smoke dla `smartBackspace` (nowe przypadki), `test/expr-to-latex.js` (znacznik kursora/zakresy),
  e2e: brak dubla, wysokość stała przy przełączaniu tekst ↔ rysunek, stuknięcie ustawia kursor, priorytety miejsca
  (podpowiedź znika pierwsza), przykłady ze ściągi.
