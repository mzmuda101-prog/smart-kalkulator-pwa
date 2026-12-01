# Kroki z kontekstem — „Pokaż, jak” (2026-12-01)

## Problem (zrzut Mateusza)
`lim n→∞ (√(3n+7) − √(3n−2))/(√(n+4) − √(n+1))`: krok 1 pokazuje całą granicę, krok 2 już tylko licznik
(`√(3n+7) − √(3n−2) = …`). Mianownik „znika” i wraca dwa kroki dalej w dziwnej postaci `1/(…) · 9/(…)`.
Do tego krok 1 mówi „0/0”, a krok 2 „tu wychodzi ∞ − ∞” bez słowa, że chodzi o sam licznik.
Skala: 232 z 291 zadań z granicami miało takie kroki-fragmenty.
Przy okazji znalazł się błąd: przy różnicy w mianowniku „Wstawiamy do granicy” zapisywało `9/(S₁) · 3/(S₂)`
zamiast `9/(S₁ · 3/(S₂))`. Wynik był dobry, ale ten krok nie miał „=”, więc SymPy go nie sprawdzał.

## Decyzje Mateusza
- Układ A, jak Photomath: krok główny pokazuje całe wyrażenie przed = po, rachunek na kawałku jest zwinięty pod „Pokaż, jak (n kroki)”.
- Jeden kolor na kawałek: licznik `⦃…⦄`, mianownik `⦅…⦆`.
- Najpierw granice + mechanizm + bramka; równania i analiza w drugiej partii tą samą metodą.

## Mechanizm (`js/step-focus.js`, wołany w `withRules` w `math-steps.js`)
- Krok „cały” = zaczyna się od `lim`/`→`, to `Wynik`, albo jego lewa strona to całe bieżące wyrażenie.
- Ciąg kroków nie-całych po kroku całym zostaje schowany (`sub: true`) pod najbliższym dalszym krokiem całym (`focus: { n }`).
  Wyjątek: rachunek tuż przed `Wynik` zostaje na wierzchu.
- Gdy krok główny to „Wstawiamy do granicy”, staje się „W liczniku/mianowniku: <cel>” z zapisem
  `całość przed = całość po`, a zmieniony nawias jest w kolorze. Dzięki „=” SymPy sprawdza teraz także to przejście.
- Lista kroków zostaje płaska (dymki, „dlaczego”, SymPy i uczeń widzą wszystko). Kroki wspólne kilku sposobów są kopiowane przed oznaczeniem.

## UI (`app.js`, `styles.css`)
- Kroki `sub` rysowane w zagnieżdżonej liście `ol.steps-sublist` w karcie kroku głównego, numery „2.1”, „2.2”.
- Przycisk „Pokaż, jak (n kroki)” / „Zwiń” (44 px, `aria-expanded`), rozwijanie `grid-template-rows`, bez ruchu przy `prefers-reduced-motion`.
- „Wszystkie szczegóły” rozwija też „Pokaż, jak”.

## Bramki
- `test/step-focus.js`: żaden krok-fragment granicy nie stoi na wierzchu; każda grupa ma krok główny z właściwym `n`; przykład ze zrzutu.
- Agent „słaby uczeń”: reguła 3 „Gdzie jestem” i kategoria `kontekst`; zrzut ma pola `sub`/`focus`.

## Później
- Równania, pochodne i całki tym samym mechanizmem (zdjąć filtr `/^Granica/` i dopisać przypadki).
- Domyślny „najkrótszy sposób” liczy wszystkie kroki, także schowane (bez zmiany zachowania). Do rozważenia: liczyć tylko widoczne.
