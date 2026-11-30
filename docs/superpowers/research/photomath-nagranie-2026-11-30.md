# Nagranie Photomatha na zadaniu 4f (Mateusz, 2026-11-30) — inspiracje

Plik: `test/fixtures-local/nagrania/2026-11-30-19-34.mp4` (47 s, poza gitem; kopia z Downloads). Zadanie z PDF-u
„zestaw listopad 2026”, 4f: lim 1/(√(4n + 5√n) − √(4n − 3√n)) = 1/2. Podgląd klatek:
`ffmpeg -i … -vf "fps=1,scale=360:-1,tile=8x6" -frames:v 1 out.png`.

Zasada (pamięć „physical-calculators-inspiration”): bierzemy pomysły, nie kopiujemy wyglądu, nazw ani układu.

## Co widać
1. **Aparat na żywo** (etap „łap sam”): ramka z rogami na podglądzie, napis „Zrób zdjęcie działania”, duży okrągły
   spust; po złapaniu **podpowiedzi na obrazie**: „Ustaw ostrość, dopasowując rogi”, „Upewnij się, że widać cały problem!”,
   przyciski „Anuluj / Rozwiąż”. Ramka zmienia rozmiar sama do wzoru (rogi „dociągają”).
2. **Pierwszy odczyt błędny**: przy kadrze, w którym wzór był ucięty, wyszło **2** (zły wynik, pewny!); po poprawie kadru
   — 1/2. Dla nas: potwierdza zasadę „wolniej i pewnie” (pamięć scanner-center-first) — u nas taki odczyt ma iść do
   potwierdzenia, nie jako pewny.
3. **Karta wyniku** od dołu: zadanie (wzór), strzałka „Oblicz”, wynik; **postać alternatywna** (0,5; 2⁻¹);
   przycisk do kroków. Edycja wzoru ołówkiem przy wzorze.
4. **Kroki**: lista zwiniętych etapów („Przekształć wyrażenie”, „Granica stałej jest równa tej stałej”), stuknięcie
   rozwija etap w kartę z **odtwarzaczem**: kropki postępu, strzałki ←/→, **„Dalej”** na dole, zmiana podświetlona kolorem.
5. **„Szczegółowe kroki”**: długa lista mikro-kroków (np. „Oblicz granicę każdego wyrazu oddzielnie”, „+∞ − ∞ …
   spróbuj przekształcić”, „Rozszerz wyrażenie przez …”, „Opuść nawias”, „Uprość iloczyn”) — każdy z krótkim podpisem
   pod wzorem; rozwijany w kartę z wyjaśnieniem.
6. Na końcu ankieta „czy wyjaśnienie pomocne”.

## Do czego się przyda
- Etap **aparat „łap sam” + słabsze zdjęcia**: podpowiedzi na obrazie (ostrość, cały wzór), ramka dociągana do wzoru
  (mamy `findFormulaAt`), przyciski po złapaniu.
- Etap **interaktywność, kolejne partie**: odtwarzacz kroków („Dalej”, podświetlona zmiana — był już pomysł Mateusza
  z 2026-11-27), postać alternatywna wyniku (0,5 obok 1/2).
- Porównanie jakości kroków dla 4f: nasz tok (sprzężenie z a, b, szczegóły ⟪⟫) vs ich mikro-kroki.
