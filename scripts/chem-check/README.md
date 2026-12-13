# Kontrola zestawu reakcji chemicznych (SymPy)

`test/fixtures/chem-reactions.json` to niezależny zestaw reakcji: wpis i oczekiwane współczynniki albo rodzaj błędu.
`check.py` ma WŁASNY parser wzorów (bez JS z repo), buduje macierz składu (pierwiastki + wiersz ładunku) i bierze `nullspace` z SymPy.
Sprawdza najmniejsze dodatnie współczynniki całkowite albo błąd `none` / `many` (z `dim`) / `side`.
Uruchom środowiskiem bramki kroków (`scripts/steps-check/README.md`, pierwsze uruchomienie):
`scripts/steps-check/.venv/bin/python scripts/chem-check/check.py` — kod 0 = wszystko zgodne.
Przy rozjeździe poprawiamy zestaw, nigdy wynik SymPy. Apkę z zestawem porównuje `test/chem.js`.
