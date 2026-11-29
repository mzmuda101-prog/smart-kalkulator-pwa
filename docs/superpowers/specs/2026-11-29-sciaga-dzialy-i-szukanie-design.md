# Ściąga — działy i lepsze szukanie (2026-11-29)

Status: projekt do akceptacji Mateusza. Wariant A wybrany przez Mateusza 2026-11-29.

## Po co
Mateusz: „ściąga wydaje się bardzo ciężka do korzystania, bo nie jest pogrupowane nic, żeby coś znaleźć”;
szukanie „czasami działa, czasami nie tak, jak chciałem”. Dziś ściąga kalkulatora to jedna lista
21 działów / 224 wierszy; szukanie (`app.js` ~6797) szuka całej frazy dosłownie, wymaga polskich znaków,
nie patrzy na nazwy działów, nie zna innych słów na to samo i zostawia puste nagłówki.

**Sukces:** w 2–3 stuknięciach albo jednym wpisanym słowie (z błędem w ogonkach, w dowolnej kolejności)
widać właściwy przykład; wynik szukania jest czysty (tylko pasujące działy).

## Cele
1. Ściąga kalkulatora podzielona na ok. 7 dużych działów, wybieranych chipami u góry.
2. Ekran startowy: karty działów, na każdej 2–3 najczęstsze przykłady + „Wszystkie (N) ›”.
3. Szukanie: słowa osobno (wszystkie muszą pasować, dowolna kolejność), bez ogonków, liczy się nazwa
   działu i słowa kluczowe wiersza, puste działy schowane, „Nic nie ma — spróbuj: …” gdy pusto.
4. Ten sam mechanizm (chipy + szukanie) w ściądze notatnika, inżynierii i wykresów.
5. Test, który liczy każdy przykład ze ściągi kalkulatora.

## Nie-cele
- Łączenie ze ściągą Podręcznika (wariant B) — osobno, później, jeśli dublowanie będzie przeszkadzać.
- Zmiana treści przykładów poza tym, co wyjdzie z testu (przykład, który nie daje obiecanego wyniku,
  poprawiamy albo usuwamy).
- Zmiana szuflady (otwieranie, przeciąganie, widok kroków `#stepsView` w tej samej szufladzie).

## Anty-cele (porażka, nawet jeśli działa)
- Ściąga cięższa w obsłudze niż dziś: więcej stuknięć do znanego przykładu, chipy, których nie widać na telefonie.
- Szukanie, które pokazuje dużo śmieci (każde słowo osobno, ale „lub” zamiast „i”).
- Przykład w ściądze, który nie daje obiecanego wyniku.

## Ograniczenia
- Czysty JS, bez budowania i bibliotek; treść w `command-definitions.js` (dane), rysowanie w `app.js`.
- Klik w przykład wstawia go jak dziś (logika „Click To Apply” bez zmian).
- Pasek chipów przewijany w bok: dopisać do `test/e2e/touch-hscroll.spec.js` (globalna blokada touchmove).
- Cele dotykowe ≥ 44 px (pointer: coarse), `:hover` tylko w `@media (hover: hover)`, bez emoji.
- Podświetlenie trafień bez `innerHTML.replace` regexem (dziś potrafi trafić w znaczniki) — po węzłach tekstu.
- Zmiana działu: krótkie przejście (≤ 150 ms, opacity), bez ruchu przy „ogranicz ruch”.

## Podejścia (z rozmowy)
- **A (wybrane):** działy jako chipy + karty startowe + nowe szukanie, w obecnej szufladzie.
- B: ściąga + podręcznik w jednym „Pomoc” z jednym szukaniem — dwa razy większe, przebudowa podręcznika.
- C: samo szukanie — najtaniej, długa lista zostaje.

## Ustalone
### Działy kalkulatora (przypisanie obecnych sekcji)
| Dział (chip) | Obecne sekcje |
|---|---|
| Podstawy | Podstawy, Wygodne pisanie, Poprzedni wynik, Klawiatura i edycja, Zdjęcie wzoru |
| Procenty i pieniądze | Procenty, Finanse — VAT, Podatki — PIT i pensja, Waluty, Koszt trasy / paliwo |
| Równania | Równania i algebra |
| Jednostki | Jednostki — konwersja, — przykłady, — mnożenie i dzielenie, Nauka i sport |
| Daty i czas | Daty i czas, Czas roboczy |
| Liczby | Skróty liczbowe i ułamki, Duże liczby całkowite |
| Moje stałe | Moje Stałe |

„Legenda symboli” i notka językowa: zwinięte „Jak czytać ściągę” nad chipami (nie dział).
Kolejność chipów jak w tabeli; pierwszy chip „Start” (karty). Nazwy działów — propozycja, Mateusz może zmienić.

### Dane
- Grupa sekcji w `command-definitions.js`: pole `group` (nazwa działu) przy każdej sekcji.
- Wiersz: opcjonalne `keywords: []` (inne słowa na to samo, np. pensja → wynagrodzenie, na rękę) i
  `featured: true` (trafia na kartę startową; 2–3 na dział).
- Ściąga notatnika przenosi się z `index.html` do `command-definitions.js` (`notepad`), żeby jeden kod
  rysował wszystkie cztery. Tekst bez zmian.

### Szukanie
- Normalizacja: małe litery, bez ogonków (ł → l osobno, bo NFD go nie rozkłada), zwinięte spacje.
- Zapytanie → słowa; wiersz pasuje, gdy **każde** słowo jest w: składni, komendzie, wyniku, opisie,
  słowach kluczowych albo nazwie sekcji / działu (początek słowa wystarczy: „proc” → „procent”).
- Wyniki pogrupowane po działach, tylko działy z trafieniem; chipy w trakcie szukania pokazują liczby trafień.
- Brak trafień: „Nic nie ma — spróbuj: …” z 3 przykładowymi słowami (np. nazwy działów).
- Szukanie obejmuje całą otwartą ściągę (wszystkie działy), nie tylko wybrany chip.

### Inne ściągi
- Notatnik, inżynieria, wykresy: każda ich sekcja = chip (mają ≤ 10 sekcji), bez kart startowych
  (start = pierwsza sekcja). Zakładka „komenda” (inżynieria + wykresy razem) — chipy obu po kolei.

### Test przykładów
- Node: każdy wiersz z `command` w `calculator` liczy się przez prawdziwy silnik bez błędu; gdy `yields`
  to konkretna wartość (zaczyna się od cyfry, „−” albo „−∞/∞”), wynik się z nią zgadza. Wyjątki zależne od
  stanu (stała użytkownika, `ans`, kursy walut) — jawna lista z powodem.
- Notatnik: każdy przykład daje wynik (nie „?”). Inżynieria / wykresy: parser przyjmuje komendę bez błędu.

## Dla budującego (jego decyzja)
- Wygląd kart i chipów w stylu aplikacji (tokeny `:root`, jasny i ciemny).
- Gdzie dokładnie słowa kluczowe — dopisać tam, gdzie Mateusz albo test pokaże luki; na start oczywiste
  (pensja/wynagrodzenie/na rękę, vat/podatek, lokata/procent składany, waluta/kurs, data/dzień/termin).
- Zapamiętanie ostatniego chipa między otwarciami (localStorage, try/catch) — mile widziane, nie wymagane.
- Mechanizm luk („Parser umie więcej”) zostaje, jako ostatni chip w inżynierii/wykresach.
