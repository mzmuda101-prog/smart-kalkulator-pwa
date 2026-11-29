# Dopracowanie całej aplikacji (2026-11-29) — projekt

Zatwierdzone przez Mateusza 2026-11-29 („tak jak sugerujesz”). Źródło: audyt czterech recenzentów
(`docs/superpowers/research/audyt-2026-11-29/`: ruch, wyglad, dotyk, skrajne-i-dostepnosc), uwagi scalone i sprawdzone w kodzie.

## Po co
Aplikacja ma działać i czuć się jak natywna na iPhonie (PWA), bez błędnych wyników, bez „lepkich” stanów po stuknięciu,
z ruchem, który pomaga, a nie przeszkadza przy szybkim liczeniu.

## Cele / nie-cele / anty-cele
- Cele: poprawne wyniki przy dużych liczbach, cele dotykowe ≥ 44 px na ekranach dotykowych, ruch krótki i spójny,
  szanowanie „ogranicz ruch”, dostępność AA (kontrast, fokus, czytnik), szuflady zamykane przeciągnięciem, ikony SVG zamiast emoji.
- Nie-cele: nowy wygląd całej aplikacji, zmiana układu klawiatury, układ poziomy, systemowy rozmiar tekstu,
  nowy układ historii i notatnika (osobne etapy).
- Anty-cele: żadnych zmian, które spowalniają pisanie na klawiaturze kalkulatora; nie ruszamy globalnego `touchmove`
  (celowa blokada odbicia ekranu); bez zmiany `maximum-scale`.

## Partie (kolejność zatwierdzona)
- **A. Błędy wyników i pomiarów:** silnia dokładna (BigInt) albo z „≈”; wynik ucięty bez sygnału (2^200);
  pomiar układu w trakcie animacji (wejście na „Liczy”, animacja wysokości okienka) — ten sam typ błędu co bujanie okienka.
- **B. iPhone:** `:hover` tylko w `@media (hover: hover)`; `@media (pointer: coarse)` z celami ≥ 44 px;
  pola wyszukiwania ≥ 16 px; przyciski historii bez stałego przyciemnienia.
- **C. Ruch:** zakładki ~150 ms bez przestrzelenia; wciśnięcie klawisza `scale(0.96)` bez `filter`; bez animacji cyfr
  wyniku przy każdym znaku; `transition: all` → konkretne właściwości; wyjście szybsze niż wejście; `prefers-reduced-motion` wszędzie.
- **D. Dostępność:** kontrast „=” i „Odśwież” w ciemnym motywie; widoczny fokus pól; szuflady jako okna
  (`role="dialog"`, fokus w środku, tło `inert`); wynik czytany raz (`aria-atomic`, bez czytania przy każdym znaku).
- **E (wybrane):** zamykanie szuflad przeciągnięciem w dół (1:1 z palcem, rzut, przerywalne); emoji w UI → ikony ze sprite'a SVG.

## Sposoby (rozważone)
1. **Partiami po obszarach, testy i wydanie po każdej partii** — wybrane: mniejsze ryzyko, łatwo sprawdzić na telefonie.
2. Wszystko naraz jednym wydaniem — odrzucone: trudno znaleźć, która zmiana coś zepsuła.
3. Najpierw design system (tokeny, warstwy `:root`) — odrzucone na teraz: duża przebudowa bez widocznego zysku; tokeny porządkujemy tylko tam, gdzie i tak zmieniamy.

## Decyzje wykonawcy (do sprawdzenia przez Mateusza)
- Silnia: dokładna jako liczba całkowita, gdy wejście to całkowita ≤ 1000 (jak potęgi); powyżej — notacja naukowa z „≈”.
- Wartości ruchu: zakładki 150 ms `cubic-bezier(0.23, 1, 0.32, 1)`, przesunięcie 6 px; wciśnięcie 100 ms; wyjście szuflad 200 ms.
- Ikony: tylko z istniejącego sprite'a (`#i-…`), brakujące dorysowane w tym samym stylu (obrys 2 px).
