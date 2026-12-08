# Animacje: ciągłość zamiast teleportów — projekt (2026-12-08)

## Po co
Mateusz (nagranie NumberFlow, 2026-12-07): jakość ruchu jak w NumberFlow — nie szybkość, tylko ciągłość.
Bębny cyfr już są; brakuje dosuwania i przejść między stanami/napisami. Dziś wiele rzeczy „teleportuje się”
albo wskakuje w jednej klatce. Ma być ładnie dla oka i dalej praktycznie (krótko, bez czekania na animację).

## Znalezione (wykrywacz klatka po klatce, iPhone 13, ekran „Licz”)
1. Pole wzoru: niedokończony zapis (`x^2-`, `x^2-5x+6=`) wraca z rysunku do surowego tekstu przy każdym znaku.
2. Wynik: niedokończony wpis daje „—” w tej samej klatce (`100 → — → 100,00 zł → — → 123,00 zł`);
   bęben rusza od zera, a ta sama kwota po „—” wraca jako spany zamiast `<number-flow>` (inne odstępy).
3. Wynik tekstowy (`x₁ = 2, x₂ = 3`, daty) — czysta podmiana w jednej klatce.
4. AC / wyczyszczenie: wynik, przykłady (`.calc-start`) i podpowiedź pola znikają/wskakują w jednej klatce.
5. Pasek „Rozpisz/Kroki” wskakuje, wynik podskakuje ~10 px.
(Wydanie 2: klawiatura Liczby↔Wzory i karty, Notatnik „?”/wyniki/„Łącznie”, toast.)

## Cele / nie-cele
- Cel: rzecz, która trwa między stanami, nie znika — dojeżdża; nowa wchodzi, stara wychodzi; sąsiedzi się dosuwają.
- Cel: bramka w testach, żeby nowe miejsca nie wracały do teleportów.
- Nie-cel: dłuższe animacje, ozdobniki, ruch przy każdym klawiszu ponad to, co już jest.
- Anty-cel: wynik, który „udaje” policzony (przygaszenie musi być wyraźne), blokowanie dotyku animacją,
  podwójne obrazy (przenikanie tekstu i rysunku — ustalone wcześniej: jeden zapis naraz).

## Podejścia
- A. Łatać każde miejsce osobno — szybkie, niespójne, wraca. Odrzucone.
- **B. Wspólne mechanizmy + bramka — wybrane przez Mateusza** („najsensowniej i przyszłościowo”).
- C. View Transitions API — rwie się przy pisaniu co ~100 ms, blokuje dotyk, brak w starszym Safari. Odrzucone.

## Decyzje Mateusza
- Niedokończony wpis: zostaje ostatni wynik **przygaszony**; „—” dopiero po ~0,7 s bez pisania.
- Najpierw wydanie 1 (ekran „Licz”: punkty 1–5 + mechanizmy + bramka), potem wydanie 2.

## Projekt (B)
1. **Jeden zapis naraz (pole):** zapis kończący się operatorem / `=` / `^` rysujemy z przygaszonym okienkiem □
   na końcu (`x² − □`) zamiast wracać do tekstu. Niedomknięty nawias zostaje jak był (świadoma decyzja w kodzie).
   Prawdziwe przejście tekst → rysunek (pierwszy ułamek/potęga) zostaje natychmiastowe (ustalone wcześniej).
2. **Przygaszony wynik:** brak wyniku przy niepustym polu → ostatni prawdziwy wynik zostaje w `<number-flow>`
   z klasą `is-stale` (przygaszenie przejściem CSS); po 700 ms bez zmiany pola → „—”. Gdy wynik wraca,
   bęben toczy się od tej samej wartości (100 → 100,00 zł: „100” stoi, „,00 zł” wjeżdża).
3. **TextFlow:** wynik tekstowy zmienia się jak NumberFlow dla liter — wspólny początek/koniec zostaje
   i dojeżdża (FLIP), znikające gasną, nowe wchodzą. Ten sam pomocnik dla napisów przycisków (wyd. 2).
4. **Wejście/wyjście w CSS** (`@starting-style` + `transition-behavior: allow-discrete` na `[hidden]`):
   przygaśnięcie + 4 px, ~180 ms, `--ease-out`. Starsze przeglądarki: bez animacji (jak dziś).
5. **Pasek „Rozpisz/Kroki”** wchodzi i wychodzi przez wspólny mechanizm, wynik dojeżdża (bez skoku).
6. **Bramka:** test e2e z wykrywaczem teleportów (scenariusze pisania, AC, równanie) — zero skoków/wskoczeń
   bez animacji w obserwowanych elementach ekranu „Licz”.

Tempo: 150–250 ms, istniejące `--ease-out` / `--nf-*`. `prefers-reduced-motion`: samo przygaśnięcie, bez przesunięć.

## Zostawione wykonawcy
Dokładne miejsca w `app.js`, progi wykrywacza, które elementy objąć bramką (bez `sr-only`, MathLive w środku rysunku).
