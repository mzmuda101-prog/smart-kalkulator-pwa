# Toczenie liczb — Notatnik i rozpisanie (2026-11-29)

Zaakceptowane przez Mateusza 2026-11-29 („Tak, akceptuję, rób”).

## Po co
Toczenie cyfr (`numberFlow`, wzór ze skilla number-flow) działa dziś przy głównym wyniku, liczniku
historii i „Łącznie” w Notatniku. Wyniki przy liniach Notatnika i kwoty w rozpisaniu (Netto/VAT/Brutto,
pensja, PIT) przeskakują, bo są budowane od nowa. Cel: ta sama, spójna animacja wszędzie, gdzie liczba
zmienia się w miejscu.

## Zakres
1. **Notatnik** — chipy wyników przy liniach i sumy sekcji: przed przebudową kolumny zapamiętujemy tekst
   chipa per numer linii; nowy chip toczy się od starego tylko gdy liczba linii się nie zmieniła
   (dopisanie/usunięcie linii = bez animacji, żeby nie toczyć cudzej liczby). Kolumna układa się 2–3 razy
   pod rząd — toczenie nie może zostać ucięte przez kolejne ułożenie.
2. **Rozpisanie pod wynikiem** — gdy etykiety wierszy są te same co poprzednio, kwoty (`dd`) toczą się
   w miejscu zamiast przebudowy listy; inne etykiety = przebudowa bez animacji.
3. Testy: `test/result-roll.js` + test Playwright Notatnika.

## Nie robimy
- Kierunek toczenia (odliczanie, 59 → 00) — brak takiego licznika w aplikacji.
- Grupowe FLIP sąsiadów — kwoty stoją w osobnych komórkach, ruszają jednocześnie same z siebie.

## Ograniczenia
- `textContent` chipa = dokładnie wynik (dymki, kopiowanie, testy) — gwarantuje `numberFlow`.
- „Ogranicz ruch” — obsłużone w CSS `.calc-roll` (bez zmian).

## Podejścia
- Wybrane: stara treść per numer linii + `numberFlow` na nowym chipie (najmniej kodu, mechanizm już jest).
- Odrzucone: trwały klucz linii (id w tekście notatki) — dużo pracy, zysk tylko przy wstawianiu linii.
- Odrzucone: biblioteka `number-flow` (Shadow DOM psuje `textContent`, wymaga pobrania).
