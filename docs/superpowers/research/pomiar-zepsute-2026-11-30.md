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
- listopad `clean`: 69 ok, 0 cicho złych, zgodnie z oczekiwaniem (v1.06.26).
- granice `clean`: 55 ok, 1 niepewne, **2 cicho złe** już na czystym obrazie (2f, 6h) — to stan wyjściowy, nie wpływ psucia.
- Mocne rozmycie (blur15), zmniejszenie 3x i więcej (down3, down4) rozwala odczyt: 27 i 38 cicho złych na listopadzie. To główny cel poprawiania obrazu.
- JPEG 60/30, szum, ciemne zdjęcie i blur08 są prawie niegroźne (0-2 cicho złe na listopadzie); `phone` (blur + szum + JPEG 40) daje 5.
- Kod wyjścia `degrade-bench` jest 1 na obu zestawach (są cicho złe na poziomach realistycznych).

## Cicho złe na poziomach realistycznych (listopad, bez blur15/down2/down3 — tam jest ich dużo, pełna lista w `summary`/logu)
Typowy wzorzec: pierwiastek wyższego stopnia (∜, ∛) czytany jako zwykły pierwiastek, albo zgubiony skrót w liczbie.

| poziom | id | odczyt | chcę |
|---|---|---|---|
| blur08 | 5g | sqrt(16n^4+11n^3)-sqrt(16n^4+3n^3) | ∜ zamiast sqrt |
| jpeg60 | 4a | |lim ...| (modul wokół granicy) | lim bez modułu |
| jpeg60 | 9n | ∜(x+1) | ∜(x+13) (zgubione 3) |
| noise | 9e | przecinek przed ułamkiem | brak przecinka |
| noise | 9n | ∜(x+1) | ∜(x+13) |
| phone | 5c | sqrt(n^3+7n^2) | ∛ zamiast sqrt |
| phone | 5e | sqrt(27n^3...) | ∛ zamiast sqrt |
| phone | 5f | sqrt(n^4+12n^3+5) | ∜ zamiast sqrt |
| phone | 9j | sqrt(x+7)-sqrt(3x+5) | ∛ zamiast sqrt |
| phone | 9n | sqrt(x+13) | ∜ zamiast sqrt |

Poziomy jpeg30, dark: 0 cicho złych na listopadzie. Granice (blur08, clean): 2f i 6h od zawsze; 9e (blur08) to ∜ czytany jako sqrt.

Wniosek dla Task 6: warstwa 2 (reguła zgodności) ma zamienić te odczyty w „niepewne”. Większość to pewne odczyty ∜/∛ jako sqrt
oraz zgubione cyfry — sama zgodność nie wykryje ich bez drugiego, niezależnego odczytu; poprawianie obrazu ma sens głównie przy blur15 i down3.
