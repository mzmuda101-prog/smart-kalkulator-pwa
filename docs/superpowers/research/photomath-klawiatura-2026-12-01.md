# Nagranie klawiatury Photomatha (Mateusz, 2026-12-01) — inspiracje do klawiatury kalkulatora

Plik: `test/fixtures-local/nagrania/2026-12-01-12-52-photomath-klawiatura.mp4` (35 s, iPhone, poza gitem).
Podgląd klatek: `ffmpeg -i … -vf "fps=1,scale=260:-1,tile=10x5" -frames:v 1 out.png`.
Zasada (pamięć „physical-calculators-inspiration”): bierzemy pomysły, nie wygląd, nazwy ani układ 1:1.
Etap: klawiatura kalkulatora / „Wzory”, „naukowy/smart bez osobnego trybu”, interaktywność.

## Układ
- **Pasek nad klawiszami:** `abc` (litery), historia, kursor ←/→, nowa linia ↵, kasowanie ⌫.
- **Cztery zakładki-chipy** (aktywna czarna): `+ − × ÷` (podstawowa), `f(x) e log ln`, `sin cos tan cot`, `lim dx ∫ Σ ∞`.
- **Podstawowa (6×4):** `(□)` `>` 7 8 9 ÷ / `□/□` `√□` 4 5 6 × / `□²` `x` 1 2 3 − / `π` `%` 0 `,` `=` +.
  Cyfry na szarym tle, reszta na białym — cyfry odróżnione od działań kolorem tła, nie obrysem.
- **Czerwona kropka w rogu klawisza = ma warianty pod przytrzymaniem.** Widziane w nagraniu:
  ułamek → ułamek / liczba mieszana; π → π, π/2, π/3; √ → √, ∛, ⁿ√; x → x, y, z; nawias → |□| itd.
  Dymek z wariantami wyskakuje nad klawiszem (jak akcenty na klawiaturze iOS).
- **f(x):** |□|, f(x), log₁₀, ⁿ√□, i, ciąg ⎵,⎵ / indeks □₍□₎, □(□), log₂, wariacje □P□, z, ! / e, f(x,y), log□, □C□, z̄, macierz /
  exp, □(□,□), ln, dwumian, sign, macierz.
- **Trygonometria (przewijana w poziomie):** rad, sin, cos, tan, cot, sec… / stopnie □°, arcsin… / □°□′, sinh… / □°□′□″, arsinh…
- **Analiza:** lim □→□, d/dx, ∫□dx, dy/dx, aₙ / lim przy □⁺, d/d□, ∫□d□, dx, ciąg / lim □⁻, pochodna rzędu n, całka oznaczona, dy / ∞, Σ, y′.

## Zachowanie
- **Szablony z polami** (kropkowane kwadraty □): wstawienie `arccot` daje `arccot(□)`, ułamek daje dwa pola; kursor wchodzi w pierwsze pole,
  strzałki przechodzą między polami.
- **Wynik na żywo pod polem** w trakcie pisania: `645` → `= 6,45 × 10²`, `645464` → `= 6,45464 × 10⁵` (zapis naukowy) + przycisk „Pokaż rozwiązanie”.
- **Niepełny zapis:** zamiast wyniku czerwony trójkąt i „Prosimy wprowadzić problem matematyczny w całości…” (np. puste pole w ułamku).
- **Interpretacja wejścia:** samo `π/2` → „Miara kąta przyległego wynosi π/2” + postacie alternatywne `90°`, `≈ 1,5708`.

## Do czego się przyda (propozycje, do decyzji Mateusza na właściwym etapie)
- Kropka „ma warianty” + przytrzymanie → dymek z wariantami: mało miejsca, a dużo funkcji (mamy już przytrzymanie „=”).
- Zakładki-chipy zamiast osobnych trybów (łączy się z pomysłem „naukowy/smart bez osobnego trybu”).
- Szablony z polami i przechodzenie strzałkami (MathLive to umie — sprawdzić, ile mamy już w polu wzoru).
- Wynik na żywo + postacie alternatywne (0,5 / 2⁻¹ / 90° / ≈) — łączy się z notatką z nagrania skanera (postać alternatywna).
- Komunikat o niepełnym zapisie zamiast błędu — u nas: delikatna podpowiedź, które pole jest puste.
