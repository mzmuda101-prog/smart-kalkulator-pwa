# Pomiar odczytu na zepsutych obrazach (2026-11-30)

Cel: sprawdzić, jak model czyta wzory ze słabszych zdjęć, zanim zdecydujemy, czy poprawianie obrazu (warstwa 3) pomaga.
Wycinki to tylko środki wzorów (bez @l/@r), wycięte jak w apce (strona 2x), potem psute przez `degrade.py` i czytane kodem apki
(`app-read.mjs`), oceniane `score.js`. Wersja kodu: gałąź poprawki-skoki-3, bez zmian w odczycie. Ziarno szumu stałe (pomiar powtarzalny).

Poziomy realistyczne: clean, blur08, blur15, jpeg60, jpeg30, down2, down3, noise, dark, phone. Poziomy blur25, jpeg15, down4 to granice (informacyjnie).

## Zestaw listopad 2026 (69)
| poziom | dobrze od razu | niepewne dobre | niepewne złe | błąd | cicho złe | n |
|---|---|---|---|---|---|---|
| clean | 69 | 0 | 0 | 0 | 0 | 69 |
| blur08 | 67 | 1 | 0 | 0 | 1 | 69 |
| blur15 | 33 | 0 | 2 | 7 | 27 | 69 |
| blur25 | 0 | 0 | 5 | 55 | 9 | 69 |
| jpeg60 | 65 | 1 | 0 | 1 | 2 | 69 |
| jpeg30 | 67 | 1 | 0 | 1 | 0 | 69 |
| jpeg15 | 63 | 0 | 1 | 4 | 1 | 69 |
| down2 | 61 | 1 | 2 | 1 | 4 | 69 |
| down3 | 19 | 1 | 2 | 9 | 38 | 69 |
| down4 | 0 | 0 | 6 | 29 | 34 | 69 |
| noise | 67 | 0 | 0 | 0 | 2 | 69 |
| dark | 68 | 1 | 0 | 0 | 0 | 69 |
| phone | 62 | 0 | 1 | 1 | 5 | 69 |

## Granice 2026 (58)
| poziom | dobrze od razu | niepewne dobre | niepewne złe | błąd | cicho złe | n |
|---|---|---|---|---|---|---|
| clean | 55 | 0 | 1 | 0 | 2 | 58 |
| blur08 | 52 | 0 | 2 | 1 | 3 | 58 |
| blur15 | 31 | 0 | 2 | 4 | 21 | 58 |
| blur25 | 0 | 0 | 5 | 51 | 2 | 58 |
| jpeg60 | 54 | 0 | 1 | 0 | 3 | 58 |
| jpeg30 | 54 | 0 | 0 | 2 | 2 | 58 |
| jpeg15 | 49 | 1 | 2 | 1 | 5 | 58 |
| down2 | 48 | 0 | 0 | 0 | 10 | 58 |
| down3 | 17 | 0 | 2 | 3 | 36 | 58 |
| down4 | 0 | 0 | 6 | 32 | 20 | 58 |
| noise | 53 | 0 | 1 | 1 | 3 | 58 |
| dark | 54 | 0 | 1 | 0 | 3 | 58 |
| phone | 50 | 0 | 1 | 2 | 5 | 58 |

## Co z tego wynika
Listopad (69):
- `clean`: 69 ok, 0 cicho złych, zgodnie z oczekiwaniem (v1.06.26).
- Mocne rozmycie (blur15) i zmniejszenie 3x (down3) rozwalają odczyt: 27 i 38 cicho złych. To główny cel poprawiania obrazu.
- JPEG 60/30, szum, ciemne zdjęcie i blur08 są prawie niegroźne (0-2); `phone` (blur + szum + JPEG 40) daje 5; down2 daje 4.
- Typowe cicho złe: pewny odczyt ∜/∛ jako zwykły sqrt i zgubiona cyfra (np. `∜(x+13)` jako `∜(x+1)`).
Granice (58), osobno:
- `clean`: 55 ok, 1 niepewne złe, 2 cicho złe (2f, 6h). 6h to znany błąd miarki (wykładnik n² przepełnia porównanie; apka liczy dobrze).
  2f: model gubi stopnie pierwiastków (∛, ∜ czytane jako sqrt) i czyta `6` jako `1sqrt(n)` — pewny, a inny wzór.
- Na poziomach realistycznych cicho złych jest więcej (blur15 21, down2 10, down3 36, phone 5).
Kod wyjścia `degrade-bench` jest 1 na obu zestawach (cicho złe na poziomach realistycznych).

Wniosek dla Task 6: warstwa 2 (reguła zgodności) ma zamienić te odczyty w „niepewne”. Część to pewne odczyty ∜/∛ jako sqrt i zgubione cyfry —
sama zgodność ich nie wykryje bez drugiego, niezależnego odczytu; poprawianie obrazu ma sens głównie przy blur15 i down3.

## Wyjaśnienie: granice clean, 2f cicho złe (notatka z v1.06.26 mówiła „55/58 + 2 niepewne, tylko 6h cicho zły”)
Sprawdzone 2026-11-30: kod z commitu v1.06.26 (aa8a77b, osobny checkout) przeczytał te same wycinki środkowe tak samo
(wszystkie 58 odczytów identyczne co do znaku) i dał ten sam wynik: 55 ok, 1 niepewne, 2 cicho złe (2f, 6h). Tłumacz z v1.06.26 też klasyfikuje 2f jako cicho zły.
Od v1.06.26 zmienił się tylko `js/latex-to-expr.js` (+15 linii: kontrola klamer i obcych znaków; tylko zaostrza), worker i model bez zmian.
Wniosek: to nie regresja po v1.06.26. Notatka w HANDOFF („2 niepewne”) była najpewniej zapisana z innego przebiegu/wycinków (np. przed zmianą
przycinania) i nie da się jej odtworzyć; 2f to stan wyjściowy modelu na tych wycinkach.

## Cicho złe na poziomach realistycznych (id, odczyt ← chcę)
### Zestaw listopad 2026 (69)

**clean** (0): brak

**blur08** (1):
- `5g`: `lim n→∞ (sqrt(16n^4+11n^3)-sqrt(16n^4+3n^3)) (ponowny odczyt 0.3)` ← chcę: lim n→∞ (∜(16n^4+11n^3)-∜(16n^4+3n^3))

**blur15** (27):
- `2b`: `lim n→∞ (3n+2sqrt(n)+1)/sqrt(16n^2+n+1+2n+3sqrt(n)+4)` ← chcę: lim n→∞ (3n+2sqrt(n)+1)/(sqrt(16n^2+n+1)+2n+3sqrt(n)+4)
- `4f`: `lim n→∞ 1/sqrt(4n+5sqrt(n)-sqrt(4n-3sqrt(n))) (ponowny odczyt 0.3)` ← chcę: lim n→∞ 1/(sqrt(4n+5sqrt(n))-sqrt(4n-3sqrt(n)))
- `4g`: `lim n→∞ sqrt(n)/sqrt(3n^2+5n sqrt(n)+2-sqrt(3n^2+4n sqrt(n)+5))` ← chcę: lim n→∞ sqrt(n)/(sqrt(3n^2+5n sqrt(n)+2)-sqrt(3n^2+4n sqrt(n)+5))
- `5c`: `lim n→∞ (sqrt(n^3+7n^2)-sqrt(n^3-8n^2))` ← chcę: lim n→∞ (∛(n^3+7n^2)-∛(n^3-8n^2))
- `5d`: `lim n→∞ (n-sqrt(n^3+6n^2+1))` ← chcę: lim n→∞ (n-∛(n^3+6n^2+1))
- `5f`: `lim n→∞ (sqrt(n^4+12n^3+5)-n)` ← chcę: lim n→∞ (∜(n^4+12n^3+5)-n)
- `5g`: `lim n→∞ (sqrt(16n^4+11n^3)-sqrt(16n^4+3n^3))` ← chcę: lim n→∞ (∜(16n^4+11n^3)-∜(16n^4+3n^3))
- `6a`: `lim n→∞ (1-1/(3n))` ← chcę: lim n→∞ (1-1/(3n))^n
- `6b`: `lim n→∞ ((n+7)/n)^(2n)` ← chcę: lim n→∞ ((n+7)/n)^(3n)
- `6c`: `lim n→∞ (n/(n+3))^(2n+3)` ← chcę: lim n→∞ (n/(n+5))^(2n+3)
- `6d`: `lim n→∞ ((2n)/(2n-3))^(4n-3)` ← chcę: lim n→∞ ((2n)/(2n-3))^(4n-5)
- `6j`: `lim n→∞ ((2n^2+7n+3)/(2n^2-5n+4))^(1-3n)` ← chcę: lim n→∞ ((2n^2+7n+3)/(2n^2-5n+4))^(1-5n)
- `7a`: `lim z→-∞ z/sqrt(9z^2-5)` ← chcę: lim x→-∞ x/sqrt(9x^2-5)
- `8f`: `lim r→∞ (r^3-9r^2+20r)/(r^2-16) (ponowny odczyt 0.3)` ← chcę: lim x→4 (x^3-9x^2+20x)/(x^2-16)
- `8g`: `lim r→-1 (r^3+1)/(r^4-1)` ← chcę: lim x→-1 (x^3+1)/(x^4-1)
- `8l`: `lim r→1 (r^3-4r^2+4r-1)/(r^3-2r^2+2r-1)` ← chcę: lim x→1 (x^3-4x^2+4x-1)/(x^3-2x^2+2x-1)
- `8m`: `lim x→2 (x^3-32)/(x^3+x^2+x-14)` ← chcę: lim x→2 (x^5-32)/(x^3+x^2+x-14)
- `9a`: `lim r→3 (sqrt(r+6)-3)/(r-3) (ponowny odczyt 0.15)` ← chcę: lim x→3 (sqrt(x+6)-3)/(x-3)
- `9b`: `lim r→-2 (sqrt(2r+5)-1)/(r+2) (ponowny odczyt 0.15)` ← chcę: lim x→-2 (sqrt(2x+5)-1)/(x+2)
- `9c`: `lim r→2 (sqrt(r^2+3r+6)-4)/(r^2-6r+8) (ponowny odczyt 0.3)` ← chcę: lim x→2 (sqrt(x^2+3x+6)-4)/(x^2-6x+8)
- `9d`: `lim r→1 (sqrt(r+3)-3)/sqrt(r-3-1) (ponowny odczyt 0.15)` ← chcę: lim x→4 (sqrt(x+5)-3)/(sqrt(x-3)-1)
- `9e`: `lim x→2 (sqrt(x+14)-x^2)/sqrt(2x+5-3)` ← chcę: lim x→2 (sqrt(x+14)-x^2)/(sqrt(2x+5)-3)
- `9g`: `lim s→1 (s-1)/sqrt(s^2+7-2)` ← chcę: lim x→1 (x-1)/(∛(x^2+7)-2)
- `9h`: `lim x→2 (sqrt(x+25)-3)/(x^2-4)` ← chcę: lim x→2 (∛(x+25)-3)/(x^2-4)
- `9l`: `lim r→0 (-2r^3+3r^2)/sqrt(r^2+216-6)` ← chcę: lim x→0 (-2x^3+3x^2)/(∛(x^2+216)-6)
- `9m`: `lim x→2 (sqrt(2x-3)-1)/sqrt(x+2-2)` ← chcę: lim x→2 (∛(2x-3)-1)/(sqrt(x+2)-2)
- `9n`: `lim x→3 (x-3)/sqrt(x+13-2)` ← chcę: lim x→3 (x-3)/(∜(x+13)-2)

**jpeg60** (2):
- `4a`: `|lim n→∞ (sqrt(3n+11)-sqrt(3n+2))| (ponowny odczyt 0.15)` ← chcę: lim n→∞ (sqrt(3n+11)-sqrt(3n+2))
- `9n`: `lim x→3 (x-3)/(∜(x+1)-2)` ← chcę: lim x→3 (x-3)/(∜(x+13)-2)

**jpeg30** (0): brak

**down2** (4):
- `5d`: `|lim n→∞ .n-sqrt(n^3+6n^2+1)..| (ponowny odczyt 0.3)` ← chcę: lim n→∞ (n-∛(n^3+6n^2+1))
- `5f`: `|lim n→∞ (sqrt(n^4+12n^3+5)-n)| (ponowny odczyt 0.3)` ← chcę: lim n→∞ (∜(n^4+12n^3+5)-n)
- `5g`: `lim n→∞ (sqrt(16n^4+11n^3)-sqrt(16n^4+3n^3)) (ponowny odczyt 0.3)` ← chcę: lim n→∞ (∜(16n^4+11n^3)-∜(16n^4+3n^3))
- `9n`: `lim x→3 (x-3)/(sqrt(x+13)-2)` ← chcę: lim x→3 (x-3)/(∜(x+13)-2)

**down3** (38):
- `2a`: `lim n→∞ sqrt(4n+7)/(sqrt(n+1)+sqrt(n+3)+sqrt(n+3))` ← chcę: lim n→∞ sqrt(4n+7)/(sqrt(n+1)+sqrt(n+3)+sqrt(n+5))
- `2b`: `lim n→∞ (3n+2sqrt(n)+1)/sqrt(16n^2+n+1+2n+3sqrt(n)+4)` ← chcę: lim n→∞ (3n+2sqrt(n)+1)/(sqrt(16n^2+n+1)+2n+3sqrt(n)+4)
- `2c`: `lim n→∞ (2n sqrt(n)+3n+5)/sqrt(4n^3+5+3n sqrt(n)+n+7)` ← chcę: lim n→∞ (2n sqrt(n)+3n+5)/(sqrt(4n^3+5)+3n sqrt(n)+n+7)
- `3b`: `lim n→∞ ((n+2)/(2sqrt(n+1))-(2n+5)/(4sqrt(n+3)))` ← chcę: lim n→∞ ((n+2)/(2sqrt(n)+1)-(2n+5)/(4sqrt(n)+3))
- `4e`: `lim n→∞ n,*(sqrt(9n^2+4)-sqrt(9n^2-8)) (ponowny odczyt 0.15)` ← chcę: lim n→∞ n(sqrt(9n^2+4)-sqrt(9n^2-8))
- `4f`: `lim n→∞ 1/sqrt(4n+5sqrt(n)-sqrt(4n-3sqrt(n))) (ponowny odczyt 0.3)` ← chcę: lim n→∞ 1/(sqrt(4n+5sqrt(n))-sqrt(4n-3sqrt(n)))
- `4g`: `lim n→∞ sqrt(n)/sqrt(3n^2+5n sqrt(n)+2-sqrt(3n^2+4n sqrt(n)+5)) (ponowny odczyt 0.15)` ← chcę: lim n→∞ sqrt(n)/(sqrt(3n^2+5n sqrt(n)+2)-sqrt(3n^2+4n sqrt(n)+5))
- `4h`: `lim n→∞ (sqrt(3n+7)-sqrt(3n-2))/sqrt(n+4-sqrt(n+1))` ← chcę: lim n→∞ (sqrt(3n+7)-sqrt(3n-2))/(sqrt(n+4)-sqrt(n+1))
- `5c`: `lim n→∞ (sqrt(n^3+7n^2)-sqrt(n^3-8n^2))` ← chcę: lim n→∞ (∛(n^3+7n^2)-∛(n^3-8n^2))
- `5d`: `lim n→∞ (n-sqrt(n^3+6n^2+1))` ← chcę: lim n→∞ (n-∛(n^3+6n^2+1))
- `5e`: `lim n→∞ (sqrt(27n^3+7n^2)-sqrt(27n^3+4n^2))` ← chcę: lim n→∞ (∛(27n^3+7n^2)-∛(27n^3+4n^2))
- `5f`: `lim n→∞ (sqrt(n^4+12n^3+5)-n)` ← chcę: lim n→∞ (∜(n^4+12n^3+5)-n)
- `5g`: `lim n→∞ (sqrt(16n^4+11n^3)-sqrt(16n^4+3n^3))` ← chcę: lim n→∞ (∜(16n^4+11n^3)-∜(16n^4+3n^3))
- `6b`: `lim n→∞ ((n+7)/n)^(2n)` ← chcę: lim n→∞ ((n+7)/n)^(3n)
- `6d`: `lim n→∞ ((2n)/(2n-3))^(4n-3)` ← chcę: lim n→∞ ((2n)/(2n-3))^(4n-5)
- `6f`: `lim n→∞ ((3n+2sqrt(n))/(3n-4sqrt(n)))^(3*2sqrt(n))` ← chcę: lim n→∞ ((3n+2sqrt(n))/(3n-4sqrt(n)))^(5+2sqrt(n))
- `6i`: `lim n→∞ ((n^2+3n+1)/(n^2+2n+1))^(4n-1)` ← chcę: lim n→∞ ((n^2+5n+1)/(n^2+2n+1))^(4n-3)
- `6j`: `lim n→∞ ((2n^2+7n+3)/(2n^2-5n+4))^(1-2n)` ← chcę: lim n→∞ ((2n^2+7n+3)/(2n^2-5n+4))^(1-5n)
- `7a`: `lim z→∞ z/sqrt(9z^2-3)` ← chcę: lim x→-∞ x/sqrt(9x^2-5)
- `7c`: `lim r→-∞ (sqrt(2r^2+r)-sqrt(2r^2+7r)) (ponowny odczyt 0.15)` ← chcę: lim x→-∞ (sqrt(2x^2+x)-sqrt(2x^2+7x))
- `8a`: `lim r→0 (r^2-6r+9)/(r^2-9) (ponowny odczyt 0.15)` ← chcę: lim x→3 (x^2-6x+9)/(x^2-9)
- `8c`: `lim r→1 (4r^2+3r-7)/(5r^2-4r-1)` ← chcę: lim x→1 (4x^2+3x-7)/(5x^2-4x-1)
- `8d`: `lim z→0 (-z^2+5z-6)/(z^2-6z+8) (ponowny odczyt 0.3)` ← chcę: lim x→2 (-x^2+5x-6)/(x^2-6x+8)
- `8f`: `lim r→1 (r^3-9r^2+20r)/(r^2-16)` ← chcę: lim x→4 (x^3-9x^2+20x)/(x^2-16)
- `8g`: `lim z→-1 (z^3+1)/(z^3-1) (ponowny odczyt 0.3)` ← chcę: lim x→-1 (x^3+1)/(x^4-1)
- `8h`: `lim r→-3 (r^4-13r^2+36)/(r^2+5r+6) (ponowny odczyt 0.15)` ← chcę: lim x→-3 (x^4-13x^2+36)/(x^2+5x+6)
- `8i`: `lim x→0 (x^3-27)/(x^3+x^2-35)` ← chcę: lim x→3 (x^3-27)/(x^3+x^2-36)
- `8m`: `lim x→2 (x^3-32)/(x^3+x^2+x-14)` ← chcę: lim x→2 (x^5-32)/(x^3+x^2+x-14)
- `9a`: `lim r→3 (sqrt(r+6)-3)/(r-3) (ponowny odczyt 0.15)` ← chcę: lim x→3 (sqrt(x+6)-3)/(x-3)
- `9c`: `lim r→2 (sqrt(r^2+3r+6)-4)/(r^2-6r+8) (ponowny odczyt 0.3)` ← chcę: lim x→2 (sqrt(x^2+3x+6)-4)/(x^2-6x+8)
- `9d`: `lim r→1 (sqrt(r+3)-3)/(sqrt(r-3)-1)` ← chcę: lim x→4 (sqrt(x+5)-3)/(sqrt(x-3)-1)
- `9f`: `lim x→-1 (sqrt(x+12)+x)/(x^2+x-6)` ← chcę: lim x→-3 (sqrt(x+12)+x)/(x^2+x-6)
- `9g`: `lim r→1 (r-1)/sqrt(r^2+r2) (ponowny odczyt 0.15)` ← chcę: lim x→1 (x-1)/(∛(x^2+7)-2)
- `9h`: `lim r→2 sqrt(r+23-3)/(r^2-4) (ponowny odczyt 0.15)` ← chcę: lim x→2 (∛(x+25)-3)/(x^2-4)
- `9j`: `lim r→1 (sqrt(r+7)-sqrt(3r+5))/(r-1) (ponowny odczyt 0.3)` ← chcę: lim x→1 (∛(x+7)-∛(3x+5))/(x-1)
- `9l`: `lim r→0 (-2r^3+3r^2)/(sqrt(r^2+216)6-6)` ← chcę: lim x→0 (-2x^3+3x^2)/(∛(x^2+216)-6)
- `9m`: `lim r→2 (sqrt(2r-3)-1)/sqrt(2r+2-2) (ponowny odczyt 0.15)` ← chcę: lim x→2 (∛(2x-3)-1)/(sqrt(x+2)-2)
- `9n`: `lim r→∞ ,(r-3)/sqrt(r3+13-2)` ← chcę: lim x→3 (x-3)/(∜(x+13)-2)

**noise** (2):
- `9e`: `lim x→2 ,(sqrt(x+14)-x^2)/(sqrt(2x+5)-3)` ← chcę: lim x→2 (sqrt(x+14)-x^2)/(sqrt(2x+5)-3)
- `9n`: `lim x→3 (x-3)/(∜(x+1)-2)` ← chcę: lim x→3 (x-3)/(∜(x+13)-2)

**dark** (0): brak

**phone** (5):
- `5c`: `lim n→∞ (sqrt(n^3+7n^2)-∛(n^3-8n^2))` ← chcę: lim n→∞ (∛(n^3+7n^2)-∛(n^3-8n^2))
- `5e`: `lim n→∞ (sqrt(27n^3+7n^2)-sqrt(27n^3+4n^2)) (ponowny odczyt 0.3)` ← chcę: lim n→∞ (∛(27n^3+7n^2)-∛(27n^3+4n^2))
- `5f`: `lim n→∞ (sqrt(n^4+12n^3+5)-n) (ponowny odczyt 0.3)` ← chcę: lim n→∞ (∜(n^4+12n^3+5)-n)
- `9j`: `lim x→1 (sqrt(x+7)-sqrt(3x+5))/(x-1)` ← chcę: lim x→1 (∛(x+7)-∛(3x+5))/(x-1)
- `9n`: `lim x→3 (x-3)/(sqrt(x+13)-2)` ← chcę: lim x→3 (x-3)/(∜(x+13)-2)

### Granice 2026 (58)

**clean** (2):
- `2f`: `lim n→∞ (5n+sqrt(n^4+1)+3sqrt(n)+2)/(3sqrt(2n^2+7)+2n+6sqrt(n^5+3)+3sqrt(n)+1sqrt(n)) (ponowny odczyt 0.3)` ← chcę: lim n→∞ (5n+∛(n^4+1)+3∜(n)+2)/(3sqrt(2n^2+7)+2n+6∜(n^5+3)+3sqrt(n)+6)
- `6h`: `lim n→∞ ((n+3)^(2n^2+12n))/((n^2+6n)^(n^2+6n))` ← chcę: lim n→∞ (n+3)^(2n^2+12n)/(n^2+6n)^(n^2+6n)

**blur08** (3):
- `2f`: `lim n→∞ (5n+sqrt(n^4+1)+3sqrt(n)+2)/(3sqrt(2n^2+7)+2n+6sqrt(n^5+3)+3sqrt(n)+1sqrt(n)) (ponowny odczyt 0.3)` ← chcę: lim n→∞ (5n+∛(n^4+1)+3∜(n)+2)/(3sqrt(2n^2+7)+2n+6∜(n^5+3)+3sqrt(n)+6)
- `6h`: `lim n→∞ ((n+3)^(2n^2+12n))/((n^2+6n)^(n^2+6n))` ← chcę: lim n→∞ (n+3)^(2n^2+12n)/(n^2+6n)^(n^2+6n)
- `9e`: `lim x→1 (sqrt(x+15)-2)/(x^2-5x+4) (ponowny odczyt 0.3)` ← chcę: lim x→1 (∜(x+15)-2)/(x^2-5x+4)

**blur15** (21):
- `1c`: `lim n→∞ (8n^3+2n^3+n^2+3)/(4n^3+3n^4+7n+5)` ← chcę: lim n→∞ (8n^5+2n^3+n^2+3)/(4n^5+3n^4+7n+5)
- `1e`: `lim n→∞ (n^3+3n^4+5n^2+4)/(n^3+2n^2+3n+1)` ← chcę: lim n→∞ (n^5+3n^4+5n^2+4)/(n^3+2n^2+3n+1)
- `2c`: `lim n→∞ (4n+1)/(3n+sqrt(4n^2+3+5))` ← chcę: lim n→∞ (4n+1)/(3n+sqrt(4n^2+3)+5)
- `2d`: `lim n→∞ (n+sqrt(n)+3)/(sqrt(4n^2+3+3n+2sqrt(n))+4)` ← chcę: lim n→∞ (n+sqrt(n)+3)/(sqrt(4n^2+3)+3n+2sqrt(n)+4)
- `2f`: `lim n→∞ (5n+sqrt(n^4+1)+3sqrt(n)+2)/(3sqrt(2n^2+7)+2n+6sqrt(n^5+3)+3sqrt(n)+6)` ← chcę: lim n→∞ (5n+∛(n^4+1)+3∜(n)+2)/(3sqrt(2n^2+7)+2n+6∜(n^5+3)+3sqrt(n)+6)
- `4d`: `lim n→∞ ,1/sqrt(n+sqrt(n)-sqrt(n-1))` ← chcę: lim n→∞ 1/(sqrt(n+sqrt(n))-sqrt(n-1))
- `4e`: `lim n→∞ sqrt(n)/sqrt(n^2+7n sqrt(n)+4-sqrt(n^2+3n sqrt(n)+1))` ← chcę: lim n→∞ sqrt(n)/(sqrt(n^2+7n sqrt(n)+4)-sqrt(n^2+3n sqrt(n)+1))
- `5a`: `lim n→∞ (sqrt(n^3+8n^2)-sqrt(n^3+2n^2))` ← chcę: lim n→∞ (∛(n^3+8n^2)-∛(n^3+2n^2))
- `5b`: `lim n→∞ (sqrt(8n^3+5n^2)-sqrt(8n^3-4n^2))` ← chcę: lim n→∞ (∛(8n^3+5n^2)-∛(8n^3-4n^2))
- `5c`: `lim n→∞ (sqrt(27n^3+15n^2)-3n)` ← chcę: lim n→∞ (∛(27n^3+15n^2)-3n)
- `5d`: `lim n→∞ (sqrt(n^4+7n^3)-sqrt(n^4-n^3))` ← chcę: lim n→∞ (∜(n^4+7n^3)-∜(n^4-n^3))
- `5e`: `lim n→∞ (2n-sqrt(16n^4+40n^3+1))` ← chcę: lim n→∞ (2n-∜(16n^4+40n^3+1))
- `6c`: `lim n→∞ ((n+4)/n)^(n+3)` ← chcę: lim n→∞ ((n+4)/n)^(n+5)
- `7c`: `lim r→-∞ (sqrt(4r^2-3r)+2r) (ponowny odczyt 0.3)` ← chcę: lim x→-∞ (sqrt(4x^2-3x)+2x)
- `8a`: `lim x→∞ (x^2-6x+8)/(3x^2-10x-8)` ← chcę: lim x→4 (x^2-6x+8)/(3x^2-10x-8)
- `9a`: `lim x→∞ (x-5)/(3-sqrt(x+4))` ← chcę: lim x→5 (x-5)/(3-sqrt(x+4))
- `9b`: `lim x→3 (x^2-5x+6)/sqrt(x+6-x)` ← chcę: lim x→3 (x^2-5x+6)/(sqrt(x+6)-x)
- `9c`: `lim x→-2 (x^3-x+6)/sqrt(x^4-12+2)` ← chcę: lim x→-2 (x^3-x+6)/(sqrt(x^4-12)+x)
- `9d`: `lim x→1 (2-sqrt(x+2))/sqrt(x+7-x-1)` ← chcę: lim x→2 (2-sqrt(x+2))/(sqrt(x+7)-x-1)
- `9e`: `lim x→1 (sqrt(x+15)-2)/(x^2-5x+4)` ← chcę: lim x→1 (∜(x+15)-2)/(x^2-5x+4)
- `9f`: `lim r→3 (r^2-8r+15)/sqrt(3r-1-2) (ponowny odczyt 0.15)` ← chcę: lim x→3 (x^2-8x+15)/(∛(3x-1)-2)

**jpeg60** (3):
- `5b`: `lim n→∞ (∛(8n^3+5n^2)-∛(8^83-4n^2))` ← chcę: lim n→∞ (∛(8n^3+5n^2)-∛(8n^3-4n^2))
- `5d`: `lim n→∞ (∛(n^4+7n^3)-∛(n^4-n^3)) (ponowny odczyt 0.15)` ← chcę: lim n→∞ (∜(n^4+7n^3)-∜(n^4-n^3))
- `6h`: `lim n→∞ ((n+3)^(2n^2+12n))/((n^2+6n)^(n^2+6n))` ← chcę: lim n→∞ (n+3)^(2n^2+12n)/(n^2+6n)^(n^2+6n)

**jpeg30** (2):
- `6h`: `lim n→∞ ((n+3)^(2n^2+12n))/((n^2+6n)^(n^2+6n))` ← chcę: lim n→∞ (n+3)^(2n^2+12n)/(n^2+6n)^(n^2+6n)
- `9e`: `lim x→1` ← chcę: lim x→1 (∜(x+15)-2)/(x^2-5x+4)

**down2** (10):
- `2a`: `lim n→∞ (sqrt(n+3)5+5)/(sqrt(4n+1)+3sqrt(n)+7)` ← chcę: lim n→∞ (sqrt(n+3)+5)/(sqrt(4n+1)+3sqrt(n)+7)
- `2f`: `lim n→∞ (5n+sqrt(n^4+1)+3sqrt(n)+2)/(3sqrt(2n^2+7)+2n+6sqrt(n^5+3)+3sqrt(n)+6) (ponowny odczyt 0.15)` ← chcę: lim n→∞ (5n+∛(n^4+1)+3∜(n)+2)/(3sqrt(2n^2+7)+2n+6∜(n^5+3)+3sqrt(n)+6)
- `5a`: `lim n→∞ (sqrt(n^3+8n^2)-sqrt(n^3+2n^2)) (ponowny odczyt 0.15)` ← chcę: lim n→∞ (∛(n^3+8n^2)-∛(n^3+2n^2))
- `5b`: `lim n→∞ (sqrt(8n^3+5n^2)-sqrt(8n^3-4n^2)) (ponowny odczyt 0.3)` ← chcę: lim n→∞ (∛(8n^3+5n^2)-∛(8n^3-4n^2))
- `5d`: `lim n→∞ (sqrt(n^4+7n^3)-sqrt(n^4-n^3))| (ponowny odczyt 0.3)` ← chcę: lim n→∞ (∜(n^4+7n^3)-∜(n^4-n^3))
- `5e`: `lim n→∞ (2n-sqrt(16n^4+40n^3+1)) (ponowny odczyt 0.3)` ← chcę: lim n→∞ (2n-∜(16n^4+40n^3+1))
- `6h`: `lim n→∞ ((n+3)^(2n^2+12n))/((n^2+6n)^(n^2+6n))` ← chcę: lim n→∞ (n+3)^(2n^2+12n)/(n^2+6n)^(n^2+6n)
- `9b`: `lim x→3 (x^2-5x+6)/sqrt(x+6-x) (ponowny odczyt 0.3)` ← chcę: lim x→3 (x^2-5x+6)/(sqrt(x+6)-x)
- `9d`: `lim x→2 (2-sqrt(x+2))/sqrt(x+7-x-1)` ← chcę: lim x→2 (2-sqrt(x+2))/(sqrt(x+7)-x-1)
- `9e`: `lim x→1 (sqrt(x+15)-2)/(x^2-5x+4)` ← chcę: lim x→1 (∜(x+15)-2)/(x^2-5x+4)

**down3** (36):
- `1b`: `lim n→∞ (n^2+3n+1)/(2n^2+5n+1)` ← chcę: lim n→∞ (n^2+3n+4)/(2n^2+5n+1)
- `1e`: `lim n→∞ (n^3+3n^4+5n^2+4)/(n^3+2n^2+3n+1)` ← chcę: lim n→∞ (n^5+3n^4+5n^2+4)/(n^3+2n^2+3n+1)
- `1f`: `lim n→∞ ((3n+1)^2(4n+5))/((2n+3)^2(3n+1))` ← chcę: lim n→∞ ((3n+1)^2(4n+5))/((2n+3)^2(3n+4))
- `2b`: `lim n→∞ (sqrt(n)+7)/(sqrt(3n+2)+sqrt(n+8)+4)` ← chcę: lim n→∞ (sqrt(n)+7)/(sqrt(9n+2)+sqrt(n+8)+4)
- `2c`: `lim n→∞ (4n+1)/(3n+sqrt(4n^2+3+5))` ← chcę: lim n→∞ (4n+1)/(3n+sqrt(4n^2+3)+5)
- `2d`: `lim n→∞ (n+sqrt(n)+3)/sqrt(4n^2+3+3n+2sqrt(n)+4)` ← chcę: lim n→∞ (n+sqrt(n)+3)/(sqrt(4n^2+3)+3n+2sqrt(n)+4)
- `2e`: `lim n→∞ (sqrt(9n^3+7)+2n+3sqrt(n)+1)/(n sqrt(n+5n)+6sqrt(n+3))` ← chcę: lim n→∞ (sqrt(9n^3+7)+2n+3sqrt(n)+1)/(n sqrt(n)+5n+6sqrt(n)+3)
- `2f`: `lim n→∞ (5n+sqrt(n^4+1)+3sqrt(n)+2)/(3sqrt(2n^2+7)+2n+6sqrt(n^5+3)+3sqrt(n)+6)` ← chcę: lim n→∞ (5n+∛(n^4+1)+3∜(n)+2)/(3sqrt(2n^2+7)+2n+6∜(n^5+3)+3sqrt(n)+6)
- `4c`: `lim n→∞ n,*(sqrt(4n^2+7)-sqrt(4n^2+2)) (ponowny odczyt 0.15)` ← chcę: lim n→∞ n(sqrt(4n^2+7)-sqrt(4n^2+2))
- `4d`: `lim n→∞ 1/sqrt(n+sqrt(n)-sqrt(n-1))` ← chcę: lim n→∞ 1/(sqrt(n+sqrt(n))-sqrt(n-1))
- `4e`: `lim n→∞ sqrt(n)/sqrt(n^2+7n sqrt(n)+4-sqrt(n^2+3n sqrt(n)+1))` ← chcę: lim n→∞ sqrt(n)/(sqrt(n^2+7n sqrt(n)+4)-sqrt(n^2+3n sqrt(n)+1))
- `4f`: `lim n→∞ (sqrt(n+5)-sqrt(n+3))/(sqrt(4+7)-sqrt(4n-7))` ← chcę: lim n→∞ (sqrt(n+5)-sqrt(n+3))/(sqrt(4n+9)-sqrt(4n-7))
- `5a`: `lim n→∞ (sqrt(n^3+8n^2)-sqrt(n^3+2n^2))` ← chcę: lim n→∞ (∛(n^3+8n^2)-∛(n^3+2n^2))
- `5b`: `lim n→∞ (sqrt(8n^3+5n^2)-sqrt(8n^3-4n^2))` ← chcę: lim n→∞ (∛(8n^3+5n^2)-∛(8n^3-4n^2))
- `5c`: `lim n→∞ (sqrt(27n^3+15n^2)-3n)` ← chcę: lim n→∞ (∛(27n^3+15n^2)-3n)
- `5d`: `lim n→∞ (sqrt(n^4+7n^3)-sqrt(n^4-n^3))` ← chcę: lim n→∞ (∜(n^4+7n^3)-∜(n^4-n^3))
- `5e`: `lim n→∞ (2n-sqrt(16n^4+40n^3+1))` ← chcę: lim n→∞ (2n-∜(16n^4+40n^3+1))
- `6a`: `lim n→∞ (1-1/n)` ← chcę: lim n→∞ (1-1/n)^n
- `6c`: `lim n→∞ ((n+4)/n)^(n+3)` ← chcę: lim n→∞ ((n+4)/n)^(n+5)
- `6d`: `lim n→∞ (n/(n+3))^2` ← chcę: lim n→∞ (n/(n+3))^(2n)
- `6h`: `lim n→∞ ((n+3)^(2n^2+12n))/((n^2+6n)^(n^2+1n))` ← chcę: lim n→∞ (n+3)^(2n^2+12n)/(n^2+6n)^(n^2+6n)
- `6j`: `lim n→∞ ((3n^2+4n+1)/(3n^2-2n+3))^(4n+3)` ← chcę: lim n→∞ ((3n^2+4n+1)/(3n^2-2n+5))^(4n+3)
- `7a`: `lim z→∞ z/sqrt(3z^2+3)` ← chcę: lim x→∞ x/sqrt(3x^2+5)
- `7b`: `lim z→∞ z/sqrt(3z^2+3)` ← chcę: lim x→-∞ x/sqrt(3x^2+5)
- `7c`: `lim r→-∞ (sqrt(4r^2-3r)+2r)` ← chcę: lim x→-∞ (sqrt(4x^2-3x)+2x)
- `7d`: `lim r→-∞ (sqrt(8r^2+r)-sqrt(8r^2-5r)) (ponowny odczyt 0.15)` ← chcę: lim x→-∞ (sqrt(8x^2+x)-sqrt(8x^2-5x))
- `8a`: `lim r→4 (r^2-6r+8)/(3r^2-10r-8) (ponowny odczyt 0.3)` ← chcę: lim x→4 (x^2-6x+8)/(3x^2-10x-8)
- `8c`: `lim r→2 (r^4-13r^2+36)/(r^3-2r^2+r-2)` ← chcę: lim x→2 (x^4-13x^2+36)/(x^3-2x^2+x-2)
- `8e`: `lim r→1 (r^4-3r^2+4r-2)/(3r^5+4r^3+r^2-8)` ← chcę: lim x→1 (x^4-3x^2+4x-2)/(3x^5+4x^3+x^2-8)
- `8f`: `lim r→-1 (3r^3+8r^2+7r+2)/(2r^4+4r^3-3r^2-10r-5)` ← chcę: lim x→-1 (3x^3+8x^2+7x+2)/(2x^4+4x^3-3x^2-10x-5)
- `9a`: `lim z→∞ (z-5)/(3-sqrt(z+1))` ← chcę: lim x→5 (x-5)/(3-sqrt(x+4))
- `9b`: `lim x→∞ (x^2-5x+6)/sqrt(x+6-x)` ← chcę: lim x→3 (x^2-5x+6)/(sqrt(x+6)-x)
- `9c`: `lim r→-2 (r^3-r+6)/sqrt(r^4-12+2)` ← chcę: lim x→-2 (x^3-x+6)/(sqrt(x^4-12)+x)
- `9d`: `lim n→2 (2-sqrt(n+2))/(sqrt(n+2)-n-1) (ponowny odczyt 0.15)` ← chcę: lim x→2 (2-sqrt(x+2))/(sqrt(x+7)-x-1)
- `9e`: `lim r→1 sqrt(r+15-2)/(r^2-5r+4)` ← chcę: lim x→1 (∜(x+15)-2)/(x^2-5x+4)
- `9f`: `lim r→∞ (r^2-8r+15)/sqrt(3r-1-2)` ← chcę: lim x→3 (x^2-8x+15)/(∛(3x-1)-2)

**noise** (3):
- `5d`: `lim n→∞ (∛(n^4+7n^3)-∛(n^4-n^3)) (ponowny odczyt 0.15)` ← chcę: lim n→∞ (∜(n^4+7n^3)-∜(n^4-n^3))
- `6b`: `lim n→∞ (+1/(2n))^n` ← chcę: lim n→∞ (1+1/(2n))^n
- `6h`: `lim n→∞ ((n+3)^(2n^2+12n))/((n^2+6n)^(n^2+6n))` ← chcę: lim n→∞ (n+3)^(2n^2+12n)/(n^2+6n)^(n^2+6n)

**dark** (3):
- `2f`: `lim n→∞ (5n+sqrt(n^4+1)+3sqrt(n)+2)/(3sqrt(2n^2+7)+2n+6sqrt(n^5+3)+3sqrt(n)+1sqrt(n)) (ponowny odczyt 0.3)` ← chcę: lim n→∞ (5n+∛(n^4+1)+3∜(n)+2)/(3sqrt(2n^2+7)+2n+6∜(n^5+3)+3sqrt(n)+6)
- `5d`: `lim n→∞ (∜(n^4+7n^3)-sqrt(n^4-n^3)) (ponowny odczyt 0.3)` ← chcę: lim n→∞ (∜(n^4+7n^3)-∜(n^4-n^3))
- `6h`: `lim n→∞ ((n+3)^(2n^2+12n))/((n^2+6n)^(n^2+6n))` ← chcę: lim n→∞ (n+3)^(2n^2+12n)/(n^2+6n)^(n^2+6n)

**phone** (5):
- `2f`: `lim n→∞ (5n+sqrt(n^4+1)+3sqrt(n)+2)/(3sqrt(2n^2+7)+2n+6sqrt(n^5+3)+3sqrt(n)+3) (ponowny odczyt 0.3)` ← chcę: lim n→∞ (5n+∛(n^4+1)+3∜(n)+2)/(3sqrt(2n^2+7)+2n+6∜(n^5+3)+3sqrt(n)+6)
- `5b`: `lim n→∞ (sqrt(8n^3+5n^2)-sqrt(8n^3-4n^2)) (ponowny odczyt 0.3)` ← chcę: lim n→∞ (∛(8n^3+5n^2)-∛(8n^3-4n^2))
- `5d`: `lim n→∞ (sqrt(n^4+7n^3)-sqrt(n^4-n^3))` ← chcę: lim n→∞ (∜(n^4+7n^3)-∜(n^4-n^3))
- `6h`: `lim n→∞ ((n+3)^(2n^2+12n))/((n^2+6n)^(n^2+6n))` ← chcę: lim n→∞ (n+3)^(2n^2+12n)/(n^2+6n)^(n^2+6n)
- `9e`: `lim x→1 (sqrt(x+15)-2)/(x^2-5x+4)` ← chcę: lim x→1 (∜(x+15)-2)/(x^2-5x+4)

## Uśrednianie 4 klatek w słabym świetle (Task 5, `noise4avg`)

`noise4avg` = 4 niezależne ziarna szumu `noise` (sigma 12), uśrednione na piksel (symulacja 4 nieruchomych klatek aparatu).

| zestaw | poziom | ok | niepewneDobre | niepewneZle | błąd | cichoZle | n |
|---|---|---|---|---|---|---|---|
| listopad | noise | 67 | 0 | 0 | 0 | 2 | 69 |
| listopad | noise4avg | 67 | 0 | 1 | 0 | 1 | 69 |
| listopad | dark | 68 | 1 | 0 | 0 | 0 | 69 |
| granice | noise | 53 | 0 | 1 | 1 | 3 | 58 |
| granice | noise4avg | 55 | 0 | 0 | 0 | 3 | 58 |
| granice | dark | 54 | 0 | 1 | 0 | 3 | 58 |

Cicho złe: listopad `noise` 9e, 9n; `noise4avg` 9n. Granice `noise` 5d, 6b, 6h; `noise4avg` 2f, 5d, 6h (2f/5d/6h są cicho złe też na `dark`, to znane trudne wzory).
Razem: ok 120 -> 122 z 127, błędy 1 -> 0. Prawdziwy zysk tylko na granicach (ok 53 -> 55); na listopadzie cicho złe plus niepewne złe wychodzi 2 -> 2 (cicho złe 2 -> 1, ale niepewne złe 0 -> 1). Same cicho złe 5 -> 4 to zbyt optymistyczny nagłówek: jeden cichy błąd stał się niepewnym. Zysk mały, bez nowych cichych błędów -> uśrednianie włączone tylko przy słabym świetle (średnia < DARK_MEAN + 30), w pozostałych przypadkach najostrzejsza klatka.

## Filtr podejrzanych (Task 6, 2026-12-01)

Cel (Mateusz): 0 cicho złych na poziomach realistycznych obu PDF-ów, czysty listopad 69/69 ok. Cicho zły zamieniony w „niepewny”
(„sprawdź”, nic nie idzie do pola bez stuknięcia) liczy się jako sukces.

### Pewność z modelu (prawdopodobieństwa tokenów)
Niedostępna bez przebudowy modelu. Graf ONNX ma jedno wyjście (`fetch_name_0`, id tokenów); dekodowanie zachłanne siedzi w pętli
`Loop` (Softmax/ArgMax w środku), a jedyny niesiony tensor logitów to ostatni krok (EOS). Wyjęcie wyników per token wymaga zmiany
grafu (wyjście skanowane pętli) = nowy model do pobrania. W tym zadaniu nie ruszany.

### Mechanizmy (każdy osobno; symulacja na zapisanych odczytach wszystkich wariantów, tłumacz i reguły z repo)
Suma cicho złych na 10 poziomach realistycznych obu PDF-ów; „ok clean” = listopad + granice (69 + 58, 6h liczony już poprawnie).

| mechanizm | cicho złe (realistyczne) | ok clean | dodatkowe odczyty |
|---|---|---|---|
| dziś (bez zmian) | 159 | 125 | 0 |
| reguły zapisu + stopień pierwiastka | 131 | 125 | 0 |
| sam filtr słabego obrazu (ostrość + sqrt) | 12 | 125 | 0 |
| drugi odczyt `sharp` (unsharp σ1, 0,6), zgodność, słabe < 5500 | 63 | 125 | +1 na słabym |
| drugi odczyt `up` (2x cubic) | 67 | 125 | +1 |
| drugi odczyt `both` | 59 | 125 | +1 |
| drugi odczyt pad 0,15 | 45 | 125 | +1 |
| dwa odczyty `sharp` + `up` | 43 | 125 | +2 |
| reguły + bardzo rozmyte zawsze „sprawdź” + zgodność `both` | 6 | 125 | +1 |
| reguły + filtr słabego obrazu (wybrane) | 2 | 125 | 0 |
| to samo + zgodność `both` | 2 | 125 (mniej ok na słabych) | +1 |
| zgodność dla każdego ∛/∜ także na czystych | 4–5 | 118–124 | +1 |

Wnioski: na rozmytych/pomniejszonych wycinkach model myli się **tak samo** na każdym wariancie obrazu (∜ → sqrt, zgubiona cyfra
w wykładniku), więc zgodność dwóch odczytów ich nie łapie. Drugi odczyt nie daje zysku ponad regułę → nie wchodzi (brief, krok 3).
Zgodność na czystych wycinkach kosztuje ok na clean (np. `both` zgadza się tylko 65/69 na czystym listopadzie) — odpada.

### Wybrane (bez dodatkowych odczytów, czas bez zmian)
1. **Reguły zapisu** (`latex-to-expr.js`, `check: 'suspect'`): `|lim …|` (4a), samotna „1” przed literą/pierwiastkiem (2f `1sqrt(n)`),
   „(+” (6b), przecinek poza liczbą (9e `,(sqrt`), liczba do potęgi liczby (5b `8^83`); żaden wzór ze wzorców tego nie ma.
   Sama „lim x→1” bez wyrażenia = błąd (9e jpeg30).
2. **Stopień pierwiastka zgubiony przy ponownym odczycie** (`rootLost`, worker, `check: 'root'`): wcześniejszy odczyt tego wycinka
   miał `\sqrt[4]` / nawias stopnia, a wynik ponownej próby już nie (granice 2f clean, 5d, listopad 5g down2, 9e blur08).
3. **Słaby obraz** (`inkBlur` = wariancja laplasjanu prostokąta tuszu, `check: 'weak'`, tekst „Obraz słaby — sprawdź odczyt:”):
   < 1000 (blur15, down3: czyste ≥ 7341) — każdy pewny odczyt do sprawdzenia; < 5500 (blur08, down2, phone ≤ 4867) — pewny odczyt
   z `sqrt` do sprawdzenia (model gubi mały stopień ∛/∜). Wysokość wzoru nie rozdziela poziomów (czyste od 33 px) — nie używana.

### Pomiar kodem apki (`degrade-bench`, WEAKCHECK=1 = z filtrem słabego obrazu; WEAKCHECK=0 = tylko 1 i 2)
Zestaw listopad 2026 (69), WEAKCHECK=1:
| poziom | dobrze od razu | niepewne dobre | niepewne złe | błąd | cicho złe | n |
|---|---|---|---|---|---|---|
| clean | 69 | 0 | 0 | 0 | 0 | 69 |
| blur08 | 41 | 27 | 1 | 0 | 0 | 69 |
| blur15 | 0 | 33 | 29 | 7 | 0 | 69 |
| blur25 | 0 | 0 | 14 | 55 | 0 | 69 |
| jpeg60 | 65 | 2 | 0 | 1 | 1 | 69 |
| jpeg30 | 67 | 1 | 0 | 1 | 0 | 69 |
| jpeg15 | 64 | 0 | 1 | 4 | 0 | 69 |
| down2 | 36 | 26 | 6 | 1 | 0 | 69 |
| down3 | 0 | 20 | 40 | 9 | 0 | 69 |
| down4 | 0 | 0 | 40 | 29 | 0 | 69 |
| noise | 68 | 0 | 0 | 0 | 1 | 69 |
| dark | 68 | 1 | 0 | 0 | 0 | 69 |
| phone | 37 | 25 | 6 | 1 | 0 | 69 |

Granice 2026 (58), WEAKCHECK=1:
| poziom | dobrze od razu | niepewne dobre | niepewne złe | błąd | cicho złe | n |
|---|---|---|---|---|---|---|
| clean | 56 | 0 | 2 | 0 | 0 | 58 |
| blur08 | 30 | 23 | 4 | 1 | 0 | 58 |
| blur15 | 0 | 31 | 23 | 4 | 0 | 58 |
| blur25 | 0 | 0 | 7 | 51 | 0 | 58 |
| jpeg60 | 55 | 0 | 3 | 0 | 0 | 58 |
| jpeg30 | 56 | 0 | 0 | 2 | 0 | 58 |
| jpeg15 | 51 | 1 | 3 | 1 | 2 | 58 |
| down2 | 28 | 21 | 9 | 0 | 0 | 58 |
| down3 | 0 | 18 | 37 | 3 | 0 | 58 |
| down4 | 0 | 0 | 26 | 32 | 0 | 58 |
| noise | 55 | 0 | 2 | 1 | 0 | 58 |
| dark | 55 | 0 | 3 | 0 | 0 | 58 |
| phone | 29 | 22 | 5 | 2 | 0 | 58 |

WEAKCHECK=0 (tylko reguły 1–2), cicho złe na realistycznych: listopad blur15 27, jpeg60 1, down2 1, down3 37, noise 1, phone 3;
granice blur15 21, down2 4, down3 34, phone 3; clean listopad 69 ok, granice 56 ok + 0 cicho złych.

Miarka (`score.js`): przy ±∞ drugi zestaw punktów bliżej zera — granice 6h (wykładnik n²) przepełniał liczby i był liczony jako
cicho zły, choć odczyt jest dobry (teraz ok, 56/58 na clean). Liczy też `uncertain` z workera (wcześniej tylko z tłumacza).

### Wynik bramki (przed i po tą samą miarką)
„Przed” = kod sprzed filtra (ef1ddb9, osobna kopia) przeczytany na nowo tymi samymi wycinkami i oceniony nową miarką (`score.js` z tego
zadania, tłumacz z ef1ddb9). Cicho złe na poziomach realistycznych, przed → po (WEAKCHECK=1):

| poziom | listopad | granice |
|---|---|---|
| clean | 0 → 0 | 1 → 0 (2f) |
| blur08 | 1 → 0 | 2 → 0 |
| blur15 | 27 → 0 | 21 → 0 |
| jpeg60 | 2 → **1** | 2 → 0 |
| jpeg30 | 0 → 0 | 1 → 0 |
| down2 | 4 → 0 | 9 → 0 |
| down3 | 38 → 0 | 36 → 0 |
| noise | 2 → **1** | 2 → 0 |
| dark | 0 → 0 | 2 → 0 |
| phone | 5 → 0 | 4 → 0 |
| razem | 79 → 2 | 80 → 0 |

Ok na clean: listopad 69 → 69 (te same `expr`), granice 56 → 56. Ciężkie (tylko raport): listopad blur25 9 → 0, jpeg15 1 → 0,
down4 34 → 0; granice blur25 2 → 0, jpeg15 4 → 2, down4 20 → 0.
**Zostają 2:** listopad 9n na jpeg60 i noise — `∜(x+1)` zamiast `∜(x+13)`: obraz ostry (inkBlur ok. 14 000), wszystkie warianty obrazu
czytają tak samo, zapis wygląda normalnie. Do złapania tylko pewnością modelu (prawdopodobieństwa tokenów = nowy eksport modelu)
albo zgodnością dla każdego ∛/∜, która na czystych kosztuje 1–7 dobrych odczytów. Koszt filtra: na blur08/down2/phone część dobrych
odczytów przechodzi w „sprawdź” (np. listopad blur08 67 → 41 ok + 27 niepewnych dobrych).

### Skala obrazu a próg ostrości (przegląd, runda 1)
`inkBlur` (wariancja laplasjanu) zależy od skali: ten sam ostry wzór powiększony dwuliniowo wychodzi „miękki”.
- Fixtures (inkBlur 1x / 1,5x / 2x / 3x; rozmyty sigma=1,5 po 2x): frac 7761 / 1186 / 771 / 901; 186. power 5394 / 1637 / 1471 / 1600; 425.
  sqrt-lim 7415 / 1801 / 1427 / 1735; 358.
- Wycinki z pomiaru (oba PDF-y, 127): czyste 1x min 7341, 1,5x 1023–4918, 2x 580–4758, 3x 414–4144 — powiększone wszystkie < WEAK_BLUR.
- Próby normalizacji skali (przed liczeniem ostrości): do wysokości wzoru (24/32/40/96 px), do grubości kreski, do skali modelu (z i bez
  powiększania), do szerokości wzoru (160–320 px), do wysokości linii (gęste wiersze), do wysokości znaków (plamy tuszu). Każda albo
  psuła rozdzielenie na pomiarze (czyste vs blur08/down2/phone nakładają się), albo nie dawała niezależności od powiększenia.
  Powód: wycinki PDF 2x mają kreskę 1 px, a powiększenie dwuliniowe 1 px kreski ma ten sam profil co rozmycie; różni je tylko
  wielkość znaków, a jej ocena sama rośnie z rozmyciem.
- **Prawdziwy aparat** (nagranie ekranu iPhone'a, podgląd aparatu na ekran laptopa z PDF-em listopad, klatki 9,5 / 10,0 / 10,5 s,
  6 linii: 1c, 3b, 3c, 3d, 4g, 4h): wysokość wzoru 54–105 px (jak w pomiarze 33–93), inkBlur 1224–2770 — wszystkie „słabe”
  (poziom down2/blur08), żadna „bardzo słaba”. Odczyt modelem (kod sprzed filtra): 14/18 dobrze, 3 błędy (nie do pola), 1 pewny zły (`3n./sqrt(n)`, 1c 10,5 s).
  Z filtrem do „sprawdź” idą pewne odczyty z sqrt: 11 z 15 pewnych (w tym ten zły; 10 dobrych pyta niepotrzebnie). To nie skutek skali (ta sama wysokość co w pomiarze): obraz
  z aparatu przez ekran jest naprawdę tak miękki jak down2/blur08, a na tym poziomie pomiar pokazuje cicho złe ∛/∜ → sqrt.
- Wniosek: progi zostają (bramka na pomiarze), ale na aparacie filtr pyta o każdy wzór z pierwiastkiem. Do decyzji Mateusza: czy
  „sprawdź” przy każdym pierwiastku z aparatu jest do przyjęcia, czy łagodniejszy próg (więcej cicho złych ∛/∜ na down2/blur08/phone).
