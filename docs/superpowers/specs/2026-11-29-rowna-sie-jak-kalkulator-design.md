# „=” jak w kalkulatorze (2026-11-29) — krótki projekt

Pomysł Mateusza z 2026-11-28; zatwierdzone 2026-11-29 (odpowiedzi na dwa pytania, reszta „jak ci się wydaje”).

## Po co
Kroki zasłaniały zwykłe liczenie: „=” przy granicy otwierało szufladę, a wynik nie nadawał się do dalszych działań.

## Jak działa
- Zadanie z krokami (granica, równanie, pochodna, całka…) i „=”:
  - wynik liczbowy → do pola trafia **postać dokładna** (`1/e⁶`), gdy silnik czyta ją z powrotem jako tę samą liczbę; inaczej liczba dziesiętna. Liczymy dalej jak w kalkulatorze.
  - wynik, który nie jest jedną liczbą (równanie `x = 2, y = 1`, pochodna, ∞) → **tylko zapis do historii**, zadanie zostaje w polu, szuflada zamknięta.
  - w obu przypadkach wynik idzie do historii i `ans` jak dotąd.
- „Kroki” przy wyniku otwierają rozwiązanie — także po „=”, gdy w polu stoi już sam wynik (dopóki pole się nie zmieni).
- Ustawienia → „„=” od razu otwiera kroki” (domyślnie wyłączone) przywraca dawne zachowanie. Przytrzymanie „=” (pomysł Mateusza, v1.06.09): puszczone na klawiszu → kroki od razu (po „=” — kroki policzonego zadania); przesunięte w górę na znak „=” → wstawia „=” jak dotąd; bez kroków (2+2) → zwykłe „=”.

## Sposoby (rozważone)
1. Wynik do pola + „Kroki” pod przyciskiem + przełącznik — wybrane (prośba Mateusza, spójne z kalkulatorem).
2. Przytrzymanie „=” jako „kroki” — najpierw odrzucone (przytrzymanie wstawiało znak „=”); Mateusz zaproponował podział: puszczone na klawiszu = kroki, przesunięte w górę = znak „=”. Wdrożone w v1.06.09.
3. Liczba dziesiętna zawsze — odrzucone przez Mateusza: gubi postać dokładną.

## Testy
`test/e2e/equals-like-calc.spec.js` (granica, równanie, ustawienie).
