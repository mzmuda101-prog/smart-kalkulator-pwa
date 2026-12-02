# Zacznij tutaj — przekazanie do nowej rozmowy (2026-12-02, v1.07.00)

Na start przywitaj się krótko, powiedz, co przeczytałeś, i zaproponuj następny krok (niżej). Kod zaczynaj po decyzji Mateusza.
Pracuj w głównym repozytorium `/Users/mateuszuser/Programistyka/smart-kalkulator-pwa` (gałąź `main`).

## Stan po v1.07.12 (2026-12-02) — START NOWEJ ROZMOWY TUTAJ
**ZACZNIJ OD TEGO:** v1.07.11 + v1.07.12 są ZACOMMITOWANE LOKALNIE, ale NIE WYPCHNIĘTE (commit „…(v1.07.12)”).
Pełne e2e leciały w chwili przekazania (wynik nieznany). Kroki:
1. `git status`, `git log --oneline -3`, `git fetch && git log -1 origin/main` (inna sesja wydaje często → rebase + podbij wersję).
2. Własny serwer (port 7920 bywa zajęty przez inną sesję!): `node scripts/dev-server.mjs 7941 &`, potem
   `npm test` i `CALC_URL=http://127.0.0.1:7941/ npx playwright test` (~9 min; wynik do pliku, czytać ogon).
3. Zielone → `git push origin main`. Czerwone → naprawić (przyczyna, nie łatka), test, dopiero wtedy push.
   Ostatnio niestabilny był test „pusty ułamek □/□” (desktop-low) — naprawiony (podpowiedź po narysowaniu), 10/10.
4. Potem „NASTĘPNY KROK” niżej (v1.07.13), plan → krótko do akceptacji Mateusza → kod.
Mateusz: krótko, po polsku, prosto; wydania (commit+push) bez pytania po zielonych testach; bez dopisków AI w commitach.

- v1.07.11 (w tym samym wydaniu): strzałki ← → w rysunku zawsze przesuwają kreskę w widocznie nowe miejsce (_calcDrawnStep);
  „lim n→∞” = jeden klocek (\htmlData{at=a-b,unit=1}): stuknięcie przed/za, strzałki przeskakują, ⌫ za nim kasuje samo lim.
- v1.07.12: ⌫ ostatniego znaku w nawiasie szablonu przywraca □ (także ⌫ klawiatury iPhone'a — beforeinput przejmuje,
  gdy smartBackspace ≠ zwykłe kasowanie); □/□ po ×, :, ÷, /, ^ wstawia ((□)/(□)) — osobny ułamek (wcześniej jedna kreska,
  przy : i / inna wartość); podpowiedź „Uzupełnij” liczona po narysowaniu (bez podpórek MathLive).

### NASTĘPNY KROK (uzgodniony z Mateuszem, jeszcze nie zrobiony) — v1.07.13
Stuknięcie w rysunek DOMYŚLNIE przełącza na tekst, z kursorem dokładnie w trafionym miejscu (pozycja z _calcPosFromPoint,
nie z ukrytego pola) → działa systemowe przytrzymanie/lupka iOS. Wyjście (kursor na końcu / blur) → znów rysunek.
Obecny „kursor w rysunku” (v1.07.10–12) zostaje jako opcja w ustawieniach. Technicznie: drawn-tap także przy trybie tekstowym
(pierwsze stuknięcie liczone z rysunku), potem pole widoczne i dostaje stuknięcia natywnie. Zmiana domyślnej =
jednorazowa migracja ze znacznikiem (test/settings-migration.js) — v1.07.10 zapisywało calcTextWhileEditing=false.
Uwaga: nazwa/opis ustawienia do odwrócenia sensu (domyślnie tekst przy poprawianiu).

### Etap potem — „jak w Photomath”
Własne przytrzymanie (~0,3 s) i przesuwanie kreski palcem po rysunku (mapowanie już jest), potem lupka nad palcem.
Wtedy domyślnie wraca kursor w rysunku, a „tekst przy poprawianiu” zostaje opcją.

### Odłożone drobiazgi (recenzja wydania 2)
2^10| bez nawiasów (kreska za całą potęgą), 1,50 rysowane jako 1,5, strzałki przez „od/do” w całce (całka/pochodna
bez klocka jak lim), „2□” jednym liściem, powtórne pomiary przy ruchu kursora, sqrt(x^2+1)/(2x) → „Nie dzielimy przez 0”
(stare). Decyzja Mateusza otwarta: przytrzymanie „Wklej” na rysunku wyłączone.

## Stan po v1.07.10 (2026-12-02) — ekranik, wydanie 2
- v1.07.03: rysunek nie skacze przy „)”, podpowiedź pod kratkami, stuknięcie we Wzorach nie wysuwa klawiatury systemowej.
- v1.07.04: ⌫ w pustym (□) za liczbą/literą kasuje tylko okienko (regex nazw funkcji z listy).
- v1.07.10: kursor w rysunku (nakładka .calc-caret z zakresów data-at), stuknięcie stawia kursor, ustawienie
  „Przy poprawianiu pokazuj zapis tekstowy” (calcTextWhileEditing). Plan: docs/superpowers/plans/2026-12-02-ekranik-wydanie-2-kursor.md.
- Decyzja do potwierdzenia przez Mateusza: przytrzymanie „Wklej” na rysunku wyłączone (pole przepuszcza stuknięcia).
- Odłożone drobiazgi: 2^10| bez nawiasów (kreska za całą potęgą), 1,50 rysowane jako 1,5 (kursor w liczbie lekko obok),
  strzałki przez „od/do” w całce, „2□” jednym liściem, powtórne pomiary przy ruchu kursora.
- Osobno do zbadania: sqrt(x^2+1)/(2x) → „Nie dzielimy przez 0” i brak rysunku (było przed zmianami).
- Nie sprawdzone na telefonie: stukanie w rysunek, kreska, brak dymka „Wklej” na iOS.

## Nowe (2026-12-02, v1.06.66 → v1.07.00): ekranik „Kartka” (A1) — wydanie 1
- v1.06.66: usunięta mniejsza wersja ekranika (ustawienie „Zawsze więcej miejsca na wzór”) — zostało tylko duże okienko.
- Projekt [specs/2026-12-02-ekranik-kartka-design.md](specs/2026-12-02-ekranik-kartka-design.md), plan [plans/2026-12-02-ekranik-kartka-wydanie-1.md](plans/2026-12-02-ekranik-kartka-wydanie-1.md).
- v1.07.00: jeden zapis od lewej (zwykła czcionka); przy wzorze rysunek w miejscu pola (`.calc-display.is-drawn`, pole przezroczyste, ale ma fokus);
  wynik duży po prawej; „Kroki ›/Rozpisz ›” szerokim paskiem (< 600 px); podpowiedź „Uzupełnij …” pod zapisem i znika pierwsza;
  ⌫ po kawałku (□ przed treścią kasuje samo □ — nagranie Mateusza z lim), jedna ścieżka ⌫ (klawisze + `beforeinput`).
- **Stan na koniec rozmowy (2026-12-02):** v1.07.00 wysłane (`main`, zielone: Node 46/46, e2e 729/729). Skill `~/.skills-archive/ui-patterns/number-flow-optimized` zsynchronizowany z poprawką kurtyny (will-change na `.nf-clip`/`.nf-num`, v1.06.66). Makiety A1 w `.superpowers/brainstorm/` (poza gitem).
- **Kolejka (w tej kolejności):**
  1. Mateusz testuje v1.07.00 na iPhonie i Androidzie: pisanie/⌫/wklejanie klawiaturą systemową przy wzorze, wygląd A1, czy zniknęły mikro-zacinki przy dopisywaniu cyfr (v1.06.66). Jego uwagi → poprawki przed wydaniem 2.
  2. Wydanie 2 ekranika (osobny plan przez writing-plans, spec ten sam): kursor w dowolnym miejscu rysunku, stuknięcie w rysunek stawia kursor tam, gdzie trafiono.
  3. Drobiazgi z recenzji (niżej) — przy okazji wydania 2.
  4. Do decyzji Mateusza: tablet, komputer i niski telefon (SE) nadal bez dopłaty miejsca (`_fxRoomMax` = 0).
  5. Dalsze pomysły z pamięci: „=” jak kalkulator, postacie alternatywne wyniku, etap animacji.
- **Następny krok — wydanie 2:** kursor w dowolnym miejscu rysunku + stuknięcie w rysunek stawia kursor (mapowanie tekst ↔ rysunek przez `\htmlData` w `exprToLatex`). Dziś kursor w środku wzoru pokazuje tekst.
- Odłożone drobiazgi z recenzji: ⌫ paska „Wzory” bez historii ⌘Z; 3 przeliczenia układu na klawisz (`_syncCalcDrawn` — złączyć w rAF); słabszy test „Uzupełnij”.
- Testy e2e: port 7920 bywa zajęty przez worktree innej sesji (reuseExistingServer podaje jej kod!) — uruchamiaj z `CALC_URL=http://127.0.0.1:<własny port>/` i własnym `node scripts/dev-server.mjs <port>`.

## Nowe (2026-12-02, v1.06.60–61): Etap 1 — klawiatura matematyczna (inspiracja Photomathem)
- Projekt [specs/2026-12-02-klawiatura-matematyczna-design.md](specs/2026-12-02-klawiatura-matematyczna-design.md), plan [plans/2026-12-02-klawiatura-matematyczna.md](plans/2026-12-02-klawiatura-matematyczna.md).
- Zostawiony domyślny prosty kalkulator 4×5 („Liczby”) dla codziennych rachunków; przycisk **Wzory** przełącza w pełną klawiaturę matematyczną bez skoku wysokości (`0 px`): stały pasek narzędzi (`abc`, `←`, `→`, `AC`, szeroki `⌫`), 4 zakładki-chipy (`+ − × ÷` 6×4, `f(x) log` 5×4, `sin cos` 5×4, `lim ∫` 5×4), hybrydowe wskaźniki w rogach (1–2 krótkie znaki vs czysta kropka akcentu), poziomy dymek wariantów z głównym znakiem na pierwszej pozycji (puszczenie bez wyboru od razu zamyka dymek, v1.06.61), szablony z polami `□` rysowane w `#calcFormula` (w tym `ⁿ√□` i `|□|`), łagodna podpowiedź przy niepełnym zapisie, `inputmode="none"` bez chowania dolnego paska na Androidzie.
- **v1.06.61 (po pierwszych testach na iPhonie Mateusza):**
  - Dymek wariantów znika natychmiast po puszczeniu palca bez wybrania opcji (zero zasłaniania klawiszy; dla `=` zostaje gest: przytrzymaj i puść = Kroki, przesuń na `=` = znak `=`).
  - Przycisk aparatu (skanera) przeniesiony z pola tekstowego `#calcExpr` do dolnego paska narzędzi `.calc-tools` (strefa kciuka w „Liczby”, „Wzory” i „Zdanie”) oraz do `.calc-workspace-bar` na szerokim ekranie ≥ 1024 px — koniec przypadkowych kliknięć przy edycji + +44 px szerokości dla pola wyrażenia.
  - Szerszy i wyraźniejszy przycisk kasowania `⌫` po prawej stronie górnego paska klawiatury matematycznej (1.55fr + tło i większa ikona).
- Testy: `test/formula-keys.js` (198/198, 100 % klawiszy liczy w silniku), `test/expr-to-latex.js` (262/262), `test/e2e/formula-keys.spec.js` (40/40), `test/e2e/scanner.spec.js` (ikona/fokus 4/4), `npm test` (46/46).
- **Na kolejny etap (pomysł Mateusza, 2026-12-02):**
  - **Interaktywny edytor wzorów 2D na górze ekranu** (jak na nagraniu `klawiatura photomatcha.MP4`): zamiast edytować liniowy tekst z osobnym podglądem obok wyniku, bezpośrednia edycja w piętrowym zapisie matematycznym (ułamki piętrowe, pierwiastki, wykładniki, granice z klikalnymi kwadracikami `□` i swobodnym klikaniem/przechodzeniem kursorem w dowolne miejsce wzoru). Wymaga osobnego przemyślenia budżetu miejsca na ekranie i pogodzenia z pisaniem zdań po polsku (`100 zł + 23% vat`).
  - **Postacie alternatywne wyniku** (Etap 1b: np. `π/2` → `90°`, `≈ 1,5708`; `0,5` ↔ `1/2`, notacja naukowa pod wynikiem).

## Nowe (2026-12-02, v1.06.51–58): własny compositor-only silnik NumberFlow (`js/nf-engine.js`), 2 linie, notacja naukowa i spłaszczone „Kroki ›”
- **Własny 100 % compositor-only GPU silnik `<number-flow>` (`js/nf-engine.js`, `// @ts-check`, v1.06.58):**
  - Drop-in zamiennik dla `js/vendor/number-flow.js` (to samo API `.data`, `closed` Shadow DOM, `::part(group)`, `linear(...)` sprężyna + fallback `cubic-bezier` pod Chrome < 113, `composite: 'accumulate'`, zdarzenia `animationsstart`/`animationsfinish`).
  - **Architektura bez lagów na słabszym CPU/GPU:** 1 węzeł tekstowy na cyfrę (5-kopiowy pionowy pasek `0..9` w trakcie toczenia, 1 znak w spoczynku — zamiast 10 elementów DOM), ZERO dziedziczonych `@property`, ZERO `CSS mod()`/`round()` (działa nawet na starszym niezaktualizowanym Androidzie < Chrome 125!), bezpośrednie WAAPI `translate3d` + `opacity` i `clip-path: inset(0 -100vw)` + 1 wspólna miękka maska pionowa.
  - **Benchmark A/B (17 kroków z 24-cyfrowymi liczbami, 4× CPU throttle):** `RecalcStyleDuration` **3 031 ms → 373 ms (−87,7 %, 8,1× szybciej)**, layouty **712 → 431 (−39,5 %)**, `ScriptDuration` **447 → 279 ms (−37,5 %)**, wizualnie 1:1 ze stykówką wzorcową i `0.00 px` skoku wysokości linii.
  - **Zapisane w skillu:** kompletny wzorzec i kod referencyjny (`references/nf-engine.js`, `references/nf-bridge.js`) przeniesiony i zapisany jako `~/.skills-archive/ui-patterns/number-flow-optimized/SKILL.md` (zaktualizowany `INDEX.md`).
- **Spójność całego toru NumberFlow (v1.06.57):**
  - `js/nf-bridge.js`: obsługa notacji naukowej (`≈ 5,013771 · 10²⁰⁹ → ≈ 4,846466 · 10²⁰⁸⁰` — mantysa toczy się bębnem, wykładnik płynnie się podmienia bez przepełnienia float) oraz wyników 2-liniowych (`2× <number-flow>` rozdzielone `\n`, z płynnymi przejściami `1 ↔ 2` linie i wiernym `textContent`).
  - `app.js`: uproszczenie wpisywania liczb (`6 → 65` idzie przez ten sam `<number-flow>` bez nachodzenia cyfr ze starego `_flowShiftFrom`, pierwsza cyfra z pustego/`0` dalej bez toczenia od zera); chowanie rysunku `.calc-formula` przy błędach (`Liczba za duża`, `Nie dzielimy przez 0`) i poniżej czytelnej skali `0.5`.
  - `styles.css`: przywrócona miękka maska `--number-flow-mask-height: 0.25em` dla 1-liniowego wyniku (wysokość nadal dokładnie `44 px` dzięki kompensacji `margin-block`, `0.14em` zachowane dla 2 linii).
- **Optymalizacja wydajności animacji bez utraty wyglądu (v1.06.56):**
  - `app.js`: usunięte zbędne powtórki reflow w `fitCalcDisplay` dla 1-liniowego wyniku (guardy przed nadpisywaniem tych samych custom properties na `.calc-display`, pominięcie 2. przebiegu `fitCalcExpr` i `_forceResultToFit` w trakcie aktywnej animacji 1-liniowej) → **−28 % layoutów** (`227 → 164`) i **−16 % czasu layoutu** w benchmarku 4× CPU throttle.
  - `js/vendor/number-flow.js`: 1-warstwowa pionowa maska `linear-gradient` zamiast 6-warstwowej maski z 4 `radial-gradient` i zdjęte `mix-blend-mode: plus-lighter` z symboli (lżejszy composite na słabszym GPU Androida).
  - `js/nf-bridge.js`: `nf.willChange = true` wyłącznie dla dwóch głównych liczników (`#calcResult`, `#npTotalVal`) oraz przekazanie już policzonego `dur` do `animateSiblings`.
- **Zero skoku wysokości linii między zwykłym tekstem a `<number-flow>` (v1.06.55):**
  - Kompensacja pionowego paddingu maski Shadow DOM (`2 * round(nearest, maskH/2, 1px)`) przez `@supports (line-height: round(nearest, 1px, 1px))` (plus fallback `padding-block: 0.05em` na starszych przeglądarkach bez `round()`): przejścia `500 → 500- → 498` w Kalkulatorze oraz chipy w Notatniku mają teraz dokładnie `0.00 px` skoku wysokości.
  - Wnioski z testów na dwóch Samsungach Galaxy M21 dopisane do `~/.skills-archive/ui-patterns/number-flow/SKILL.md` (wymaganie Chrome 125+ / Samsung Internet 27+ dla `CSS mod()/round()` oraz budżet GPU na starszych Androidach do zbadania przy przyszłym własnym silniku od zera).
- **Spłaszczone „Kroki ›” / „Rozpisz ›” pod wynikiem po prawej (v1.06.54):**
  - `#calcExplainTip` wyjęty z poziomej linii `.calc-result-row` bezpośrednio do `.calc-display` (prawy dolny róg pod wynikiem, identycznie na telefonie, tablecie i desktopie) — wzór i wynik odzyskały pełną szerokość bez spychania przycisku w lewo.
  - Smukła pigułka 20 px z subtelnym `›` w CSS `::before` (`textContent` zostaje `'Kroki'` / `'Rozpisz'`), powiększoną niewidoczną strefą dotyku `≥ 44 px` (`::after` przy `pointer: coarse`), sprzężeniem `:active` (`scale(0.96)`), hoverem tylko w `@media (hover: hover) and (pointer: fine)` i zerowym skokiem wysokości wyświetlacza/klawiatury (także na niskim iPhone SE 375×667 i desktopie dzięki `--number-flow-mask-height: 0.14em` i zrównoważeniu górnego/dolnego paddingu).
- **Uproszczenie `renderCalcResult` i obsługa `a√b` (v1.06.53):**
  - `js/nf-bridge.js` parsuje `a√b` (`2√2`, `2√22`, `2√222`) w oficjalnym `<number-flow>` i usunięto stary fallback `_renderFlow` z `renderCalcResult` (koniec kurczenia czcionki po kasowaniu `2√222 → 2√22` i płynne `2√2 ↔ √85`).
- **Oficjalny `number-flow@0.6.2` (MIT, 100 % offline, v1.06.51–52):**
  - `js/vendor/number-flow.js`: lokalna paczka oficjalnego `<number-flow>` (z zamkniętym Shadow DOM `mode: "closed"`, żeby `el.textContent` i testy Playwright widziały wyłącznie czysty wynik w nie-slotowanym light DOM, przy zachowaniu `::part(group)`).
  - `js/nf-bridge.js` (`// @ts-check`): jedno źródło prawdy parsujące polskie zapisy (`1 234,50 zł`, `− 7 000,00 zł`, `106 881,666667`, `√89`, `√898`, `√8985`, `2√222`) do formatu `Data` oficjalnego NumberFlow, skalujące czas z `--nf-base-ms` (`430 ms` w kalkulatorze, `520 ms` w Notatniku/„Łącznie” od v1.06.52) i globalnego `--nf-speed: 1`, oraz przesuwające sąsiada `≈` tą samą sprężyną `linear(...)`.
  - **Na później (Mateusz):** opcjonalny wybór tempa animacji w Ustawieniach z sensownymi progami (np. Spokojne / Normalne / Szybkie, bez pełnego dowolnego suwaka) podpięty pod jedno `--nf-speed`.
  - **Kalkulator, Notatnik i „Łącznie”:** chipy Notatnika aktualizowane w miejscu (bez niszczenia DOM przy każdym znaku), `#npTotalVal` bez `data-nf-w` / `flowWidth` (zero podwójnego toczenia i zero ucinania pierwszej cyfry przy `!`), zweryfikowane wizualnie klatka po klatce na mobilnym viewporcie.
- **Naprawa błędu matematycznego (`app.js` `_normalizeResultFlat`):** `uprość √8985` nie zjada już znaku `√` (wcześniej grupowanie tysięcy zdejmowało wszystko poza cyframi i robiło z `√8985` błędne `8 985`).
- **Skille i etap na przyszłość (decyzja Mateusza):**
  - W `~/.skills-archive/ui-patterns/number-flow/SKILL.md` zapisano pełny wzorzec offline `<number-flow>` oraz 6 zasad do późniejszego napisania **własnego, czystego silnika NumberFlow od zera** (gdy zechcemy dodać animacje wykraczające poza Vanilla `number-flow`, bez powtarzania pułapek ze starego posklejanego kodu).
  - W `~/.agents/skills/karpathy-guidelines/SKILL.md` dopisano **Two-Patch Stop Rule** (zatrzymaj się po 2 łatkach i sprawdź, czy nie uprościć / nie usunąć zbędnej warstwy).

## Nowe (2026-12-01, v1.06.39): poprawki NumberFlow po nagraniach iPhone 60 kl./s (Notatnik + Kalkulator)
- **`app.js` + `styles.css`:**
  - **`flowWidth` bez `.nf-w-in` i bez `direction: rtl`:** zamiast owijać/odwijać dzieci (co na Safari/iOS restartowało wszystkie animacje CSS po ~340 ms → podwójne toczenie w „Łącznie”) i zamiast `direction: rtl` (co przerzucało `!` z `.np-res-partial::before` na prawą stronę), `.nf-w` używa `display: inline-flex; justify-content: flex-end; align-items: baseline` bez ruszania węzłów dzieci.
  - **`npRenderTotalBar` + synchronizacja Notatnika:** `.np-res-partial` przełączane przed pomiarem nowej szerokości (koniec ucinania pierwszej cyfry `3` w `! 30 000,00 zł`), start „Łącznie” zsynchronizowany z pierwszą klatką kolumny chipów, brak zbędnych przebudów `npGutter` przy niezmienionych wysokościach/wynikach, `_npChipFlow` podpięty pod `_nfMs(npGutter)`.
  - **Wejścia, duchy i maska:** wejścia `.nf-enter` czysto pionowe w kierunku toczenia (zero nachodzenia na sąsiada), opóźnione wejście nowego ułamka `.nf-enter--delay` gdy część całkowita odjeżdża w lewo (`641 290 → 106 881,666667`), szybsze duchy `ease-out` (`0.42×` / `0.32×`) umieszczane zawsze PRZED znakiem `-` (koniec znikania minusa w `-26 000 → -6 000`), większy bufor maski toczenia (`0.14em`) i `line-height: 1.3` w `.np-total-val`.
  - **Kalkulator:** `overflow: visible; overflow-y: clip` na jedno-liniowym `.calc-result` (koniec niewidzialnej lewej ściany przy skracaniu `106 881,666667 → 9 866`), pierwsza cyfra z pustego ekranu bez toczenia od `0`, czyste wczytanie wpisu z Historii (`_skipNextFlow`) i brak toczenia między zwykłą liczbą a wynikiem z symbolem (`978 ↔ √3`).
- **Testy i skill:** rozszerzone `test/result-roll.js`, `test/e2e/number-roll.spec.js` oraz `~/.skills-archive/ui-patterns/number-flow/SKILL.md`.

## Nowe (2026-12-01, v1.06.37): NumberFlow — poziomy FLIP cyfr wyniku i proporcjonalna prędkość (`--nf-speed`)
- **`app.js` + `styles.css` + `js/scanner.js`:**
  - Rozszerzony `_flowOps`: rozbija pojedyncze liczby na role (`pre`, `sign`, cyfry całkowite `i0..iN` od prawej, `dec`, ułamkowe `f0..fN` od lewej, `suf`), więc płynnie działają też zmiany znaku (`5 ↔ -5`), pojawianie/znikanie ułamka (`520 ↔ 520,5`) i jednostki (`520 → 520,00 zł`).
  - Poziomy GPU WAAPI FLIP (`translate3d` + `composite: 'accumulate'`) na każdej cyfrze, spacji tysięcznej (`s3`, `s6`…), znaku, jednostce i sąsiednim znaczku `≈` (`#calcApprox`), z wyłączeniem poziomego wysuwu na wynikach 2-liniowych (`\n` / `.calc-result-wrap`).
  - Jedno proporcjonalne źródło czasu `--nf-base-ms: 340ms` i mnożnik `--nf-speed: 1` (CSS `calc(...)` + JS `_nfMs(el)` w `[80, 1200]` ms): zmiana prędkości (np. pod przyszły suwak lub wolniejszy notatnik vs szybszy kalkulator) skaluje równocześnie toczenie (`1.0×`), FLIP (`0.95×`), pigułki (`0.85×`), wejścia (`0.78×`) i duchy (`0.62×`) bez rozjazdu.
  - Ulepszony skill `~/.skills-archive/ui-patterns/number-flow/SKILL.md` o ten sam wzorzec (per-digit FLIP, rozbicie znaku/ułamka/jednostki, `--nf-base-ms`/`--nf-speed`, zasada dla wyników 2-liniowych).

## Nowe (2026-12-01, v1.06.35): animacje skanera + płynna szerokość pigułek
- **Animacje skanera (`js/scanner.js`, `styles.css`, `test/e2e/scanner-camera.spec.js`):**
  - Stan odczytu (`.scanner-frame.is-reading`): symetryczny przejazd cienkiej linii skanu wewnątrz `.scanner-scan` wyłącznie przez GPU `transform`/`opacity` podczas `autoRead` i `doRead` (przy `prefers-reduced-motion: reduce`: statyczna obwódka bez ruchu).
  - Naprawa błysku złapania (`.scanner-frame.is-caught::after`): błyska sama zielona krawędź bez mrugania ciemnego tła ekranu (`box-shadow: 100vmax`).
  - Krzyżyk (`.scanner-cross`): przygasa przy złapanej ramce (`.is-dim`) i znika przy otwartej karcie (`.is-gone`); miękkie wejście okna skanera, karty złapanego wzoru, stałych podświetleń wzorów i lupy; ujednolicona krzywa `cubic-bezier(0.23, 1, 0.32, 1)`.
- **Płynna szerokość pigułek (`js/scanner.js`, `app.js`, `styles.css`, `test/e2e/qol-theme-undo.spec.js`):**
  - Wyśrodkowana, przerywalna płynna zmiana szerokości dla `.scanner-hint` (zmiany komunikatów aparatu) oraz już widocznego `.toast` w `showToast`, ze sprzątaniem inline `style.width` po zakończeniu i pełnym poszanowaniem `prefers-reduced-motion: reduce`.
- **Następne etapy (kolejność potwierdzona przez Mateusza):**
  1. **Klawiatura z nagrania Photomatha** — najpierw przeczytać `docs/superpowers/research/photomath-klawiatura-2026-12-01.md` (4 zakładki-chipy, czerwona kropka = warianty pod przytrzymaniem, szablony z polami, wynik na żywo, łagodny komunikat przy niepełnym zapisie).
  2. **Pismo ręczne** — wybór drogi po raporcie `research/modele-reczne-2026-12-01.md` (własne douczenie `PP-FormulaNet-S` Apache-2.0 vs Texo vs bezpieczna dla prywatności hybryda opt-in) + **dekodowanie z sensem matematycznym** (§6 raportu: maskowanie bezsensownych tokenów/składni, beam search top 3–5 + ocena parserem, kontekst zmiennych i mylonych par tylko przy wahaniu modelu, z bramką 0 regresji na druku).

## Nowe (2026-12-01, v1.06.34): skaner — dociąganie ramki po „Zrób” i pomiar modeli pisma ręcznego
- **Dociąganie ramki po „Zrób” (`js/scanner.js`, `styles.css`, `test/e2e/scanner-camera.spec.js`):**
  - Gdy użytkownik naciśnie „Zrób” zanim „Łap sam” złapie wzór i bez ręcznego ruszania ramki (`!st.snapRect && !st.manualFrame`), skaner po zatrzymaniu kamery sam szuka wzoru pod środkiem kadru (`detectFormulaAt`), dociąga ramkę i od razu go czyta.
  - Gdy pod środkiem zdjęcia nie ma wzoru, NIE uruchamia ślepego odczytu dużej ramki — zostawia zdjęcie ze **stałymi podświetleniami wykrytych wzorów** (`.scanner-formula-hint.is-persistent`) i podpowiedzią „Stuknij we wzór albo ustaw ramkę” (albo „Nie widzę wzoru — ustaw ramkę ręcznie”, jeśli kartka pusta). Stuknięcie we wzór, ruszenie ramki lub „Odczytaj” czyści podpowiedzi.
  - Ręcznie ustawiona ramka (`manualFrame`) albo już złapana (`snapRect`) jest szanowana bez zmian.
- **Pomiar lekkich modeli pisma ręcznego (HMER offline):** raport `docs/superpowers/research/modele-reczne-2026-12-01.md`.
  - Zmierzone na HME100K (100), zeszycie Mateusza (16, po czyszczeniu z v1.06.33) i druku *listopad* (69, `trim.py`): obecny `PP-FormulaNet-S` 59/100 HME, 0/16 zeszyt; `PP-FormulaNet_plus-S` słabszy (53/100); `Pix2Text MFR 1.5` int8 (MIT, 25,2 MiB `.gz`) nie bije obecnego (59/100, 0/16, 2–3× wolniejszy); `Texo` (AGPL-3.0, 31,7 MiB `.gz`, 71–83 ms) najlepszy (68/100 HME, 3/16 i 75,4 % sim w zeszycie, 64/69 druk), ale blokuje licencja AGPL-3.0 i polski styl pisma (`7`, `4`, `1`, `lim`).
  - **Na niedaleką przyszłość (Mateusz):** wrócić do pisma ręcznego i wybrać kierunek — własne douczenie `PP-FormulaNet-S` (Apache-2.0) pod polskie pismo vs Texo vs bezpieczna dla prywatności hybryda (np. wyłącznie opt-in za wyraźną zgodą, wysyłanie co najwyżej czystych wycinków wzorów bez reszty zdjęcia).

## Nowe (2026-12-01, v1.06.33): skaner w trudnych warunkach + baza pod zeszyt (100 % offline)
- Projekt `specs/2026-12-01-skaner-trudne-warunki-design.md`, plan `plans/2026-12-01-skaner-trudne-warunki.md`, pomiar `research/trudne-warunki-2026-12-01.md`.
- `js/formula-image.js`: mocniejsze wyrównanie cieni (`whitenBackground`: brak fałszywego negatywu przy cieniu i sąsiad liczony po jasności kafelka); `cleanPaper` usuwa niebieską kratkę i blade kropki tła bez halo na cieniu i bez ruszania ciemnej kropki mnożenia ani niebieskiego długopisu (w workerze + przy wykrywaniu w `js/scanner.js`); `deskew` prostuje wyraźne przechyły (≥ 4°).
- `js/scanner-auto.js` + `js/scanner.js`: podpowiedź „Podejdź bliżej” (`SMALL_H = 28`, bez migania w pauzie) oraz naprawa zamrożonej ramki z nagrania iPhone'a (`2026-12-01-15-03-iphone-skaner.mp4`: `keepRect` z pokryciem IoU ≥ 0,85 i sprawdzaniem wystawania poza ramkę).
- Pomiar: kratka `1 → 68/69` (0 cicho złych) i `2 → 55/58` (0 cicho złych); kropki `13 → 66/69` i `18 → 57/58` (0 cicho złych); cień granice `54 → 57/58` (0 cicho złych); `lis-noise` `68 (1 cicho zły) → 69/69 (0 cicho złych)`; czysty listopad `69/69`.
- **Następny etap skanera (ustalone z Mateuszem):** pomiar lekkich modeli pisma ręcznego ONNX do przeglądarki offline (**Pix2Text MFR 1.5** int8, **Texo**, ew. **UniMERNet-tiny**) na notatkach Mateusza (`test/fixtures-local/zeszyt-mateusza/`, 10 PDF-ów, 16 wyciętych zadań w `crops/`) i otwartym zbiorze **HME100K** / **UniMER-Test HWE**. Tryb serwerowy tylko ewentualnie w przyszłości i wyłącznie za świadomą zgodą użytkownika.

## Nowe (2026-12-01): pomiar pewności znaków — decyzja „nie idziemy”
- Sprawdzono podejście A (`scripts/formula-onnx/addscores.py` + `conf-bench.py`, raport `docs/superpowers/research/pewnosc-znakow-2026-12-01.md`).
- Technicznie czyste (130/130 Python ORT, 1699/1699 WASM identyczne tokeny, czas +1,8 %), ale próg pewności **nie spełnia bramki**:
  model myli się pewnie na rozmyciu (0,70–0,996), a na czystym PDF-ie daje 0,45 na cyfrze `4` (`5g`) — mniej niż na błędnym `9n` (0,50–0,52).
- Zostaje model v1 i filtr z v1.06.32; bez zmian w `models/formulanet-s/`. Ciekawostka na przyszłość: przy zjedzonej cyfrze `9n` drugim
  kandydatem modelu była dokładnie brakująca cyfra `3`.

## Nowe (2026-12-01, v1.06.32): filtr podejrzanych odczytów (Task 6) — etap „łap sam” zamknięty
- Filtr słabego obrazu w workerze (`inkBlur`, `weakSuspect`, `rootLost`, reguły „nietypowy zapis” → `check: 'suspect'`),
  opcja `weakCheck` (env `WEAKCHECK`); komunikat „Obraz słaby — sprawdź odczyt:”. Drugi odczyt zmierzony — bez zysku, nie wszedł.
  Pomiar (jedna miara przed/po): cicho złe na realistycznych listopad 79 → 2, granice 80 → 0; czysty listopad 69/69 bez zmian.
- **Decyzja Mateusza: filtr surowy** — na iPhonie wzory z pierwiastkiem często pokażą „sprawdź” (próg zależny od skali,
  `shortcut:` w `js/formula-image.js`). **NASTĘPNY ETAP SKANERA (warunek Mateusza, nie zapomnieć):** eksport modelu z
  prawdopodobieństwami tokenów → próg pewności zamiast/obok progu ostrości; zdejmie nadmiar „sprawdź” i 2 ostatnie cicho złe
  (listopad 9n: ∜(x+13) czytane jako ∜(x+1) na jpeg60/noise). Pamięć: `ocr-token-confidence-todo`.
- Ramka skanera cieńsza (1,5 px, kropki 12 px, krzyżyk 1,5 px), pole chwytu bez zmian 44 px.
- Etap klawiatury / „naukowy bez trybu”: najpierw przeczytać `research/photomath-klawiatura-2026-12-01.md` (nagranie klawiatury
  Photomatha: zakładki-chipy, kropka = warianty pod przytrzymaniem, szablony z polami, wynik na żywo, komunikat o niepełnym zapisie).
- Mateusz potwierdził na iPhonie: „łap sam” działa (v1.06.31). Później: animacje skanera inspirowane Photomathem (pamięć).

## Nowe (2026-12-01, v1.06.31): „łap sam” na iPhonie
- Runda 1 na iPhonie (nagranie 2026-11-30 23:22): nic się nie łapało, ciągle „Przytrzymaj nieruchomo”. Przyczyna: WebKit zmniejsza
  canvas bez uśredniania, gdy `imageSmoothingQuality` ≠ 'high' → miniatura ruchu 64×36 pełna szumu aparatu. Poprawka: `thumbCtx`
  w `js/scanner-auto.js`, 'high' przy wczytaniu zdjęcia; test w WebKit `test/e2e/webkit-downscale.spec.js` (bez poprawki szum 17,3).
  Odtwarzanie nagrania jako fałszywej kamery: skrypt w scratchpadzie (`replay.mjs`) — warto przenieść do `scripts/` przy okazji.

## Stan (2026-11-30 noc, v1.06.30) — etap „aparat łap sam”, wydanie 1 zrobione
- Projekt `specs/2026-11-30-aparat-lap-sam-design.md`, plan `plans/2026-11-30-aparat-lap-sam.md` (Task 1–5 zrobione, **Task 6 zostało**).
- v1.06.30: „Łap sam” (Ustawienia → Skaner wzorów, domyślnie wł.): krzyżyk, ramka dociągana do wzoru z hamulcem,
  podpowiedzi, dwa zgodne odczyty RÓŻNYCH klatek → karta „Wstaw / Jeszcze raz” (nic bez stuknięcia), najostrzejsza klatka,
  w słabym świetle średnia 4 klatek z bezpiecznikiem ostrości; działa tylko przy pobranym modelu (inaczej „Zrób” jak dawniej).
  Logika: `js/scanner-auto.js` (testy `test/scanner-auto.js`), podpięcie w `js/scanner.js` (autoTick/autoRead/bestCrop/showCaught).
  Przy okazji: szuflady nie zjeżdżają puste przy szybkim machnięciu (`_drawerParkWhenClosed`).
- **Pomiar zepsutych obrazów** (`scripts/formula-onnx/degrade-bench.mjs`, raport `research/pomiar-zepsute-2026-11-30.md`):
  czysty listopad 69/69, ale cicho złe na poziomach realistycznych (blur15 27, down3 38, phone 5); granice 2f cicho złe już na
  czystym (∛/∜ czytane jako √, stan od v1.06.26). **Task 6 = drugi odczyt słabego wycinka + filtr podejrzanych** (warunek ze speca
  zadziałał), mocny model; bramka: 0 cicho złych na realistycznych.
- **Do sprawdzenia na iPhonie (runda 1):** łapanie, hamulec ramki przy drżącej ręce, podpowiedzi, „Jeszcze raz”, karta,
  bateria i ciepło po 3 min (porównać z dawnym aparatem; pusta kartka = pętla wykrywania co ~3 s), szuflady po szybkim machnięciu.
  Testy e2e łapania biegną tylko na szerokim ekranie (fałszywa kamera 640×360) — telefon pokaże resztę.
- Prośba do Mateusza: 2–3 filmy aparatem (dobre światło, słabe, drżąca ręka) na zestaw listopad → strojenie progów.
- Etap animacji (pamięć): płynna szerokość jak number-flow tam, gdzie tekst zmienia długość.

## Stan (2026-11-30 wieczór)
- **v1.06.21–29 na main.** Zrobione dziś: silnik rozwiązuje cały PDF „zestaw listopad 2026” (69) + zad. 8–9 z granic;
  skaner: ponowny odczyt, środkowa linia do skutku, stuknij we wzór, powiększanie/przesuwanie, powrót do PDF-u,
  podpowiedź wzorów (wyłączana), brak śmieci LaTeX-a w polu (lista dozwolonych znaków); **interaktywność kroków**
  (szczegóły ⟪…⟫ / `↳n`, „Wszystkie szczegóły”), SymPy sprawdza też linie z a, b, c i cały zestaw listopad.
- **Następny etap (ustalony z Mateuszem): aparat „łap sam” + słabsze/rozpikselowane zdjęcia.** Najpierw brainstorming
  (skill), projekt do akceptacji. Inspiracja: nagranie Photomatha `test/fixtures-local/nagrania/2026-11-30-19-34.mp4`
  i notatka `docs/superpowers/research/photomath-nagranie-2026-11-30.md` (podpowiedzi na obrazie, ramka dociągana do wzoru,
  pewny zły wynik „2” przy uciętym kadrze — u nas taki odczyt ma iść do potwierdzenia). Na iPhonie potrzebne 1–2 rundy testów.
- Potem (kolejność Mateusza): .docx z równaniami (odłożone — zapytać o przykładowy plik), dalsze partie interaktywności
  (I4–I14 z `research/skoki-tabela.md`, odtwarzacz kroków „Dalej”), S173/S174 z tabeli skoków.
- **Do sprawdzenia na iPhonie Mateusza:** gesty skanera, ostra warstwa PDF, powrót, podpowiedź wzorów, szczegóły kroków.

## Narzędzia i dane testowe (poza gitem: `test/fixtures-local/` w głównym folderze repo)
- PDF-y: `zestaw-listopad-2026.pdf` (+ `-odpowiedzi.pdf`), `granice-2026.pdf`; nagrania: `nagrania/`.
- Pomiar odczytu: `npm run dev`, potem `node scripts/formula-onnx/tap-bench.mjs <pdf> <folder> <wynik.json>` i
  `node scripts/formula-onnx/score.js $PWD <wynik.json> test/limits-zestaw-listopad.json -v` (dziś: 69/69, 0 cicho złych;
  granice 55/58 + 2 niepewne; „cicho zły” 6h to błąd miarki).
- Wydanie bez czekania na Mateusza: `test:predeploy` w tle z `if … then git commit && git push`, powiadomienie po końcu
  (Mateusz nie chce pilnować testów za mnie). Drobne uwagi zbierać do jednej paczki.
- Zasady z pamięci: usuwać przyczynę całej klasy błędu (nie łatać przypadku), skaner „wolniej i pewnie”, inspiracje bez kopiowania.



## Historia (starsze wpisy)

## Nowe (2026-11-30, v1.06.21–22)
- v1.06.21: silnik rozwiązuje cały PDF „zestaw listopad 2026” (69) + zad. 8, 9 z granic (12): nowe reguły `shiftExponent`
  (A^(n+1)·B^n/C^n, hasło „granica-iloczynu”) i `threeRoots` (√a − 2√b + √c) w `js/math-limits.js`.
- v1.06.22: skaner — **punkt 1 etapu „skaner jak Photomath” zrobiony**: ponowny odczyt pomniejszonego wycinka przy błędzie/niepewnym
  (`formula-ocr-worker.js`, `toTensor` opcja `pad`). Zestaw: 61 → 68/69 + 1 niepewny dobry, 0 cicho złych; granice 55/58.
  Dublowane znaki to model (pełny fp32 też dubluje), nie `decodeTokens` — punkt 2 przekazania zamknięty.
  Dalej: PDF „stuknij we wzór”, .docx, „łap sam”. Pomiar: crop.py → app-read.mjs → ocena jak score.js (wzorzec 69 wzorów był w scratchpadzie;
  przy następnym etapie warto dodać `test/zestaw-listopad.json`).

- v1.06.23–24: ramka na kilku wzorach — środkowa linia do skutku, sąsiednia tylko „do sprawdzenia”; etykieta „(f)” w ramce
  i „- -” naprawiane. **Następny etap (ustalone 2026-11-30): PDF — powiększanie/przesuwanie strony (pinch, pan) + „stuknij we wzór”**
  (oba na ostrzejszym renderze). Znany błąd modelu do sprawdzenia tam: luźna ramka na 4f czyta jeden długi √ nad całym mianownikiem.
  **Na później (Mateusz):** odczyt z gorszych, lekko rozpikselowanych zdjęć (np. powiększenie/wyostrzenie przed modelem, pomiar na
  `prep.js` z jpeg/blur). Pomiar: PDF-y w `test/fixtures-local/` (zestaw-listopad-2026.pdf + odpowiedzi), `score.js … test/limits-zestaw-listopad.json`.
  S172 (słaby uczeń na nowych krokach granic) — do zrobienia.

- v1.06.25+: sprzężenie w mianowniku po szkolnemu (a, b nazwane i w kolorach par). **Na etap „interaktywność” (Mateusz, zrzut 2026-11-30):**
  pośrednie wyprowadzenie (1/(a − b) · (a + b)/(a + b) = … = (a + b)/(a² − b²)) pokazywać po kliknięciu w odpowiednią część wzoru, nie zawsze rozwinięte.

## Nowe (2026-11-30, v1.06.26): skaner — stuknij we wzór, powiększanie, powrót, podpowiedź
- Projekt `specs/2026-11-30-skaner-stuknij-i-zoom-design.md`, plan `plans/2026-11-30-skaner-stuknij-i-zoom.md` (Task 1–8 zrobione).
- Stuknięcie we wzór (PDF i zdjęcie) = ramka na wzorze + od razu odczyt (`findFormulaAt`, `cutLabel` w `js/formula-image.js`,
  `tapAt` w `js/scanner.js`); dwa palce / kółko = zoom 1–6×, jeden palec poza ramką = przesuwanie (`js/scanner-view.js`);
  ostra warstwa PDF po powiększeniu; powrót do tej samej strony PDF, zoomu i ramki; przycisk „Aparat” w trybie pliku;
  podpowiedź, gdzie są wzory (~1 s, cienka przerywana, wyłączana w Ustawieniach → Skaner wzorów).
- **Odczyt NIE z renderu 4–6×**: pomiar pokazał, że model czyta najlepiej wycinek z obrazu 2× (69/69; 3× 67, 4–6× 66).
- Pomiar: `scripts/formula-onnx/tap-bench.mjs` (+ `pages.py`): zestaw listopad 69/69, 0 cicho złych; granice 55/58 + 2 niepewne,
  jedyny „cicho zły” 6h to błąd miarki (wykładnik n² przepełnia porównanie; apka liczy e⁹ dobrze).
- **Do sprawdzenia na iPhonie:** gesty (pinch, przesuwanie, stuknięcie vs przeciąganie ramki), ostra warstwa, powrót, podpowiedź.
- Dalej z etapu „skaner jak Photomath”: .docx z równaniami, „Łap sam” (aparat), odczyt z gorszych/rozpikselowanych zdjęć.

- **.docx z równaniami odłożone (Mateusz 2026-11-30).** Kolejność: etap „interaktywność kroków”, potem aparat „łap sam” + słabsze zdjęcia.

## Nowe (2026-11-30, v1.06.28): interaktywność kroków — szczegóły po kliknięciu w część wzoru
- Projekt `specs/2026-11-30-interaktywnosc-krokow-design.md`, plan `plans/2026-11-30-interaktywnosc-krokow.md`.
- Format: `⟪…⟫` w linii głównej + linie `↳n …` (zwinięte); rysownik `stepToLatex` (`\htmlData{detail=n}`), widok kroków
  w `app.js` (`_toggleStepDetail`, przełącznik „Wszystkie szczegóły” = `STATE.settings.stepDetails`), bramka `test/step-details.js`,
  SymPy sprawdza też linie `↳` (`scripts/steps-check/dump.js` `linesOf`).
- Wzorce: P1 sprzężenie (3 odmiany), P2 wartości częściowe, P3 wyłączanie potęgi, P4 wymnażanie nawiasów, P5 trzy pierwiastki.
  Dalej: I4–I14 z tabeli skoków (sekcja „Lekka interaktywność”).
- Zestaw listopad dołączony do zapytań SymPy (`queries.js`) — wyłapał i naprawiono 9f, 9k, 9l (∛ gubione w zapisie), 5a.
- Następny etap: aparat „łap sam” + słabsze zdjęcia.

## Stan na start (2026-11-29, v1.06.00 na origin/main)
- Kopia robocza tej pracy: `.worktrees/dymki-podstawy` (gałąź `poprawki-skoki-3`, wypychana `git push origin HEAD:main`).
  Główny folder `smart-kalkulator-pwa` ma stary lokalny `main` — przed pracą tam: `git pull`.
- Ostatnie wydania: v1.05.90–v1.06.00 (2026-11-28/29), opis niżej w „W TOKU”.
- Do zrobienia w tabeli skoków (łączyć małe wiersze w jedną paczkę): **S168** (uwagi ucznia z paczki 3: skracanie
  3/(9x − 6), 3/(18 · (−2/3)), drobne), resztki **S166** (ab z ∛4, ułamki w układach e045-e049, trójka z mianownika
  przy x − tg x), części **S135, S137, S139** (potęgi ułamkowe, iloczyny), **S142** (−6/(2√8), 7/√7), **S159**
  (1/8 = 4^(−3/2), 2n + 6 = 2(n + 3)), **S123** resztki. Status każdego wiersza w ostatniej kolumnie `skoki-tabela.md`.
- **Następny krok (ustalone z Mateuszem): większe etapy w NOWEJ rozmowie.** Propozycja: najpierw przebudowa ściągi.
- v1.06.11: lupa przy ramce skanera (spec skanera §5.11b) — do sprawdzenia na iPhonie; dopracowanie później.
- v1.06.12: ściąga z działami (chipy, karty Start) i nowym szukaniem — `specs/2026-11-29-sciaga-dzialy-i-szukanie-design.md`;
  test `test/help-examples.js` liczy każdy przykład. Do sprawdzenia na telefonie; później ew. wariant B (ściąga + podręcznik razem).
  Znane drobne: w zakładce Komenda pierwsza z dwóch „Legend symboli” bez dopisku (druga ma „· wykresy”).
- v1.06.18: skaner na PDF-ie Mateusza („Matematyka Zadania zestaw listopad 2026.pdf”, iCloud → Dokumenty szkoła, 4 strony, 71 wzorów):
  przed: ok. 20/71; po: 55 od razu poprawnych, 8 „niepewnych” (do sprawdzenia, 6 dobrych), 8 błędów, 0 cicho złych.
  Poprawki w `js/latex-to-expr.js`: litera pod „lim” (\imath, \iota, z, k, 1…) brana z ciała wzoru, gdy ma jedną zmienną;
  etykieta „(\mathsf{a})”; gołe „sqrt n 1” = błąd (wcześniej cicho sqrt(n)1); dublowane „((” i \fracfrac → odczyt niepewny.
  **Podejrzenie na etap „skaner jak Photomath”:** dublowane tokeny (`\left((`, `\fracfrac`, `{{`, `x x`) wyglądają na problem
  dekodowania (`decodeTokens` w `js/formula-image.js`) albo modelu — sprawdzić najpierw, może dać dużo.
- v1.06.19: Notatnik — chip toczył się od nowa przy każdym ułożeniu kolumny (50/150/300 ms), stara liczba wracała
  (nagranie Mateusza: miganie 120 000 ↔ 10 000). Teraz kontynuacja przez ujemne `animation-delay` (`--nf-delay`).
  Lekcja: animacje sprawdzać klatka po klatce (≥ 20 kl./s; przy 4 kl./s usterki nie było widać).
- v1.06.20: animacje odrobinę wolniej (Mateusz: „bliżej tego, co było”, ale nie tak wolno jak przed audytem): cyfry 170 ms,
  zakładki 220 ms, toczenie 340 ms (`_ROLL_MS` = CSS `.calc-roll-col`), znikające cyfry 200 ms; szuflady bez zmian.
- Pomysł Mateusza na później: narzędzie do oglądania animacji „jak człowiek” (film z klatkami, porównanie przed/po,
  zwolnione tempo) — żeby każda animacja była sprawdzana tak samo; do przemyślenia w etapie „interaktywność/animacje”.
- **Następny etap (ustalone z Mateuszem 2026-11-30): „skaner jak Photomath”**, kolejność wg zysku:
  1. PDF: „stuknij we wzór” — położenie linii z warstwy tekstu pdf.js (`page.getTextContent()`, PDF z LaTeX-a ma pozycje znaków),
     ten jeden wzór renderowany ponownie w 4–6× (ostry indeks pod „lim”), ręczne uchwyty jako zapas;
  2. sprawdzić dekodowanie (dublowane tokeny `((`, `fracfrac`, `x x`) w `decodeTokens`;
  3. .docx z równaniami Worda (OMML = struktura) → zapis kalkulatora bez modelu (Google Docs eksportuje .docx);
  4. aparat „Łap sam” (§5.11), potem podpunkty a), b) (§5.11a). Test: PDF Mateusza — 71 wzorów, porównanie jak w v1.06.18.
- v1.06.17: skaner — kilka linii w ramce (nagłówek „4. Obliczyć…”, wzór, skrawek): worker czyta linie od środka, aż któraś da wzór
  (`lineCandidates` w `js/formula-image.js`, najwyżej 3 odczyty). Otwarte: Mateusz nie widzi podglądu wzoru (rysunek obok wyniku)
  po odczycie na iPhonie — w Chromium i WebKit działa, czekam na odpowiedź (wersja, czy podgląd jest przy wpisywaniu).
- v1.06.14: skaner (zgłoszenie Mateusza, PDF): model gubi „)” po `\right` — `\right.` naprawiane, urwane `\right` = odczyt
  niepewny („koniec mógł się uciąć”, po stuknięciu); etykieta „(a)”/„b)” przed wzorem pomijana (`js/latex-to-expr.js`).
  Partia 3 tabeli skoków zaczęta: S29, S118 (v1.06.14), S31 (v1.06.15) zrobione, S39 częściowo (v1.06.16); S38, S43, S52-S54 były już naprawione. Dalej: reszta S39 (Wstawiam do wzoru), S60-S117.
- v1.06.13: **płynna szerokość jak w number-flow** — pigułka (chipy Notatnika, „Łącznie”, licznik historii) dochodzi
  od starej szerokości, treść przyczepiona do prawej (`flowWidth` w app.js, atrybut `data-nf-w`). Główny wynik bez zmian
  (wyrównany do prawej, bez tła — nic nie skacze). Do sprawdzenia na telefonie.
- Etapy na później (każdy: brainstorming → projekt → akceptacja Mateusza): przebudowa ściągi, skaner jak Photomath (§5.11c),
  podsposoby, układ przy powiększonym okienku, naukowy/smart bez osobnego trybu, rozumienie zdań, interaktywność.

## Nowe (2026-11-29/30, v1.06.10–19)
- Toczenie cyfr także w chipach Notatnika (linie, sumy sekcji) i w rozpisaniu (pensja, VAT) — spec
  `specs/2026-11-29-toczenie-notatnik-rozpisanie-design.md`, test `test/e2e/number-roll.spec.js`.

## Nowe (2026-11-29, v1.06.01–v1.06.04)
- v1.06.01–02: tabela skoków — S123, S135, S137, S139, S142, S159, S166, S168, S169 zamknięte; słaby uczeń na paczce 4
  (`uczen-2026-11-29/uczen-paczka4.md`) → **S170 do zrobienia** (10 poważnych skoków). Okienko wzoru bez bujania (nagranie Mateusza).
- v1.06.03–04: etap „dopracowanie całej aplikacji” (projekt `specs/2026-11-29-dopracowanie-design.md`, audyt
  `research/audyt-2026-11-29/`): silnia dokładna (BigInt), wielkie liczby jako ≈ m · 10ᵏ, :hover tylko przy myszy,
  cele ≥ 44 px (pointer: coarse), ruch krótszy i spójny, dostępność (kontrast, fokus, szuflady jako okna, wynik czytany raz),
  ikony SVG zamiast emoji, szuflady zamykane przeciągnięciem.
- **Do sprawdzenia na iPhonie Mateusza:** przeciąganie szuflad, siła wciśnięcia klawiszy (0,95), szybsze cyfry przy pisaniu.
- v1.06.05–07: uchwyt szuflady łatwy do chwycenia, S170, S171 zamknięte; Historia: długie wpisy w dwóch wierszach (S03);
  arkusz Narzędzia z ruchem (R10); drobne z audytu (D13, S11, S12, S15, W16, W23).
- v1.06.08–09: etap „=” jak w kalkulatorze zrobiony, plus przytrzymane „=” puszczone na klawiszu = kroki (`specs/2026-11-29-rowna-sie-jak-kalkulator-design.md`). Do sprawdzenia na telefonie.
- Zostało z audytu (osobne decyzje): układ długich linii w Notatniku (S04, uwaga na mechanizm kursora), systemowy rozmiar tekstu (S09),
  układ poziomy (D10), porządek tokenów `:root` (dwie warstwy, W17). Globalnego `touchmove` nie ruszać.

## Jak pracujemy (ustalone 2026-11-28)
- Pełne testy (`npm run check:steps` + `npm run test:predeploy`, ~10 min) raz na wydanie; małe wiersze tabeli łączyć
  w jedną paczkę (na wyczucie). W trakcie: szybkie testy Node dotkniętych modułów. Gdy testy lecą — nie zmieniać plików.
- Słaby uczeń (agent na lżejszym modelu, `docs/superpowers/agents/slaby-uczen.md`) po większej paczce, równolegle
  z pełnymi testami; fałszywe rzeczy poprawić przed wydaniem, skoki do tabeli.
- Kolory par ⦃…⦄ ⦅…⦆ tylko tam, gdzie fragment przechodzi do następnego kroku; znak działania przed kolorem.
- Pułapka: w Pythonie dopisującym kod `// komentarz` w środku wiersza połyka resztę wiersza — komentarz osobno.
- SymPy łapie prawdziwe błędy w nowych wierszach (np. zgubione `lim` po „=”, liczba przed nawiasem) — nie omijać.

## Przeczytaj po kolei
1. `AGENTS.md` i `../ZASADY-AGENTOW.md` (prosto, po polsku, git tłumaczyć, bez dopisków o AI w commitach).
2. **`docs/superpowers/research/skoki-tabela.md`** — jedyna lista dalszej pracy nad krokami (skoki, fałszywe „dlaczego”, żargon, pomysły na interaktywność, propozycja partii). Naprawa wiersza = zmiana stanu w tym samym commicie, z testem.
3. `docs/superpowers/agents/slaby-uczen.md` — stałe polecenie agenta „słaby uczeń”; zrzut: `node scripts/steps-dump-student.js <granice|rownania|analiza|reszta|all> <plik.json>`.
4. `docs/superpowers/HANDOFF-kroki.md` — tabela wydań kroków, mapa kodu, pułapki.

## Co zrobiono (v1.05.50, main)
- Mateusz (zrzut granicy `lim x→2 (x⁴−13x²+36)/(x³−2x²+x−2)`): rozkład bez rachunku i „Podstawiamy x = 2” od razu z wynikiem. Okazało się, że raport D zgłosił to dzień wcześniej i nikt nie naprawił — stąd tabela uwag ze stanem.
- Granice: podstawienie pokazuje rachunek poziomami (bramka w testach: każde „Podstawiamy” z rachunkiem, bez gołych liczb ujemnych); krok „Dzielimy schematem Hornera” z tabelkami przed rozkładem (bramka: każdy rozkład ma Hornera).
- Przegląd całego silnika: 224 zadania, 4 działy + stare raporty C, D, E → 91 uwag (10 krytycznych), 14 wzorców lekkiej interaktywności.

## W TOKU (2026-11-28): poprawki z tabeli skoków — zostało S122, S134, S135-S137 (części), S139, S142 (część), S159 (część), S166 (resztki)
- v1.05.94: S135 (część), S142 (część), S152.
- v1.05.95: S164 (zrzut Mateusza: wymnażanie nawiasów, pary w dwóch kolorach ⦃…⦄ ⦅…⦆ — tokeny --pair-a/--pair-b), S165;
  S166 = reszta uwag ucznia z nocy. Kolory par (decyzja Mateusza: „tam, gdzie pasuje”):
  v1.05.96 dodane w ułamkach, grupowaniu i podstawianiu w układzie (S167). Zasada: tylko gdy fragment przechodzi
  do następnego kroku; znak działania zawsze przed kolorem (w środku grupy MathLive gubi odstępy).
- v1.06.00: S134 (pochodne w de l'Hospitalu osobnym krokiem z dymkiem), S139 (dzielenie wyraz po wyrazie).
- v1.05.99: S163 (punkt granicy jako ułamek), S166 (dwójka w mianowniku przed (1/2), drugie dzielenie Hornerem z W(a) = 0).
- v1.05.98: S122, S166 (łańcuch funkcji, minus z licznika, √a · √b).
- v1.05.97: S166 częściowo (de l'Hospital, wyłączanie spod ∛, potęgi 2/3); reszta S166 opisana w tabeli.
- v1.05.93: S130 (decyzja Mateusza), S137 (część), S138, S158, S160-S162. Słaby uczeń: puścić po następnej partii.
- v1.05.92: słaby uczeń na krokach z v1.05.90-92 (S154-S162, raport `uczen-2026-11-28/uczen-wieczor.md`); S128, S143, S149, S153 zamknięte; S130, S142, S152 częściowo.
- v1.05.90: S143 (znak mianownika liczbą tuż obok punktu), Gauss — nazwy równań po zamianie (II″), ściąga: układ 3×3,
  wyznaczniki, podstawienie t (ściąga kalkulatora: 184 ze 189 przykładów policzone i porównane z obietnicą; 5 zależy od
  stanu — stała użytkownika, ans, kursy walut; notatnik, inżynieria i wykres NIE sprawdzone).
- v1.05.91: naprawa v1.05.90 — liczba próbna wstawiana w drzewie (było 30,99 zamiast 3 · 0,99), „≈” przy zaokrągleniu,
  „dlaczego” w Gaussie. Brak: `lim x→1/2 …` (punkt jako ułamek) nie jest czytane.
- v1.05.85 paczka B (Gauss 3×3, podstawienie t), v1.05.86 słaby uczeń na granicach i równaniach (S132-S152,
  raporty w `docs/superpowers/research/uczen-2026-11-28/`), v1.05.87-89 poprawki: S120, S121, S124-S133, S136 (część),
  S140, S141, S144-S148, S150, S151 (część). Status każdego wiersza w ostatniej kolumnie `skoki-tabela.md`.
- Zostało: S122 (litery u, v), S123 resztki, S134 (dymki pochodnych w de l'Hospitalu — może w etapie interaktywność),
  S135, S137-S139, S142, S143, S149 (tabelka wyznaczników), S152 (tablica trygonometryczna, stopnie), resztki S128, S130, S150, S151.
- Uwaga: test czasu „zestaw < 300 ms” bywa czerwony przy obciążonym komputerze (2f ok. 290 ms także przed zmianami).
- Następny etap (pomysł Mateusza 2026-11-28): „=” domyślnie jak w kalkulatorze (wynik do dalszych działań),
  kroki dopiero po kliknięciu; przełącznik w ustawieniach. Najpierw brainstorming i projekt do akceptacji.
- Etap na później (pomysł Mateusza 2026-11-28): **podsposoby** — wewnątrz jednego sposobu różne drogi tego samego
  kroku lub zapisu (np. x² − 0,25: wzór od razu albo najpierw liczba przed nawias; ułamki albo dziesiętne). Do przemyślenia:
  jak to pokazać, żeby przełącznik się nie rozrósł (drugi poziom? „inaczej” przy kroku?). Pierwszy przykład: v1.05.93.
- Etap na później (pomysł Mateusza 2026-11-28): **przebudowa ściągi** — przemyśleć od nowa układ, podział na działy
  i wyszukiwanie (dziś długa lista z `command-definitions.js` + notatnik w `index.html`); przy okazji test, który liczy
  każdy przykład ze ściągi (`yields` = wynik). Najpierw brainstorming i projekt do akceptacji.
- Etap na później (pomysł Mateusza 2026-11-28): **układ przy powiększonym okienku** („Zawsze więcej miejsca na wzór”).
  Przemyśleć od nowa, jak wykorzystać dodatkowe miejsce: co jest najbardziej potrzebne przy zwykłym liczeniu, przy
  wzorach (ułamki, granice), przy krokach, przy jednostkach/pieniądzach — np. poprzedni wynik, wyrażenie nad wynikiem,
  podgląd kroku, chipy. Pytanie do decyzji: układ stały przy włączonym ustawieniu czy zmieniany zależnie od tego, co liczymy.
  Pomniejszone okienko zostaje, jak jest (dobrze wykorzystane), chyba że wyjdą przy okazji ulepszenia.
  Najpierw analiza (skille `emil-design-eng`, `mobile-native`, przy potrzebie `skill-finder`), potem projekt do akceptacji.
- Skaner (plan, spec `2026-11-21-skaner-i-granice-design.md`): 5.11 „Łap sam” z przełącznikiem, 5.11a podpunkty a), b).

## Zrobione (2026-11-27, v1.05.80): partia 2c (równania i reszta)
- 12 wierszy (S2, S19, S33, S35, S41, S42, S48–S51, S56, S57), plan: `docs/superpowers/plans/2026-11-27-partia-2c.md`.
- Rachunek na ułamkach poziomami (wierzchołek, sprawdzenia), dziedzina do końca, potęgi i log₁₀ jawnie, drugi kąt sinusa,
  pary w „sumie i iloczynie”, kwadrat sumy ze wzoru z a i b w dymku, przeniesienie na lewą ze zmianą znaków.
- Nowe hasło jaki-procent. Partia 2 (2a-1, 2a-2, 2b, 2c) zamknięta.

## Zrobione (2026-11-27, v1.05.76–77): wnioski ze zrzutów Mateusza
- 1/0: „Nie dzielimy przez 0” + chipy 0⁺: +∞ / 0⁻: −∞ (granice z krokami); 0/0 zostaje „nieokreślone”.
- Granice ∞/∞: nowy sposób „Dzielenie przez najwyższą potęgę” (szkolny, z zeszytu: [1/0⁺] = +∞) jako dodatkowa opcja,
  krok 1 pokazuje granice licznika i mianownika, ostatni krok ma n⁴/n³ = n.
- Na później (etap „interaktywność”): odtwarzacz kroków jak w innej aplikacji (jeden krok naraz, „Dalej”, zmiana
  podświetlona względem poprzedniego kroku). Do decyzji: znak dzielenia w ładnym zapisie (pole „1÷0”, zapis „1:0”).

## Zrobione (2026-11-27, v1.05.75): partia 2b (pochodne i całki)
- 12 wierszy (S4, S5, S17, S30, S34, S36, S37, S40, S45, S46, S47, S55), plan: `docs/superpowers/plans/2026-11-27-partia-2b.md`.
- Reguła łańcuchowa z nazwanym u, wykładniki ułamkowe policzone, sprawdzenie całki z rachunkiem pochodnej,
  ułamki proste z A i B wstawionymi, przez części z du, v i v · du, sin²/cos² i arctg bez skrótów.
- Naprawione przy okazji: pochodna iloczynu ze stałą miała fałszywą równość; rdzeń wypisywał (√3)² jako √3
  (pochodna arctg(x/√3) pokazywała x²/√3); bramka SymPy czyta \sin x jako sinus jednej litery.

## Zrobione (2026-11-27, v1.05.70): partia 2a-2 (granice algebraiczne)
- 15 wierszy tabeli skoków (S3, S6–S10, S12–S15, S23, S24, S27, S28, S32), plan: `docs/superpowers/plans/2026-11-27-partia-2a-2.md`.
- Sprzężenie krok po kroku (linia środkowa, licznik osobno, dzielenie przez ułamek, skracanie), wartości częściowe
  na końcu (√4 = 2, 4/16, usuwanie niewymierności), wyciąganie spod pierwiastka, wspólny mianownik z wymnożeniem,
  potęgi z każdego nawiasu, wykładniki ułamkowe, x → −∞ ze znakiem. Nowe hasło potega-iloczynu.
- S9: rozbicie na dwie różnice odrzucone (części osobno → ±∞), zostaje sprzężenie z nazwanym −2.
- Nie zrobione: przegląd „słabego ucznia” na nowych krokach (warto przy następnej partii granic).

## Zrobione (2026-11-27, v1.05.65): etap „dymki przy podstawach”
- Tabela reguł `STEP_RULES` + bramka `test/step-coverage.js` (100% kroków, także zadania rzucające wyjątek
  i migawka `test/fixtures/step-rules-labels.json` — szeroki wzorzec, który złapie nową etykietę, widać w teście;
  odświeżenie: `UPDATE=1 node test/step-coverage.js`), przycisk z książką, nowe hasła (m.in. znak-trojmianu, liczba-przeciwna).
- Tura poprawek po przeglądzie: prawdziwe nazwy kroków (liczone, nie zgadywane), uwagi słabego ucznia o skokach
  w `skoki-tabela.md` (S118, S119 i uzupełnione S5, S17, S43, S47).
- Pomysł Mateusza na później (2026-11-27): „naukowy/smart” bez osobnego trybu: przełącznik albo rozpoznawanie
  poleceń wpisanych na klawiaturze kalkulatora (albo jedno i drugie). Najpierw przeanalizować najlepsze kalkulatory
  naukowe (funkcje, zapis i format wyników), potem projekt (brainstorming) i decyzja Mateusza.
- Pomysł Mateusza na później: „rozumienie zdań” (np. `100m w 5 min to ile km/h`; silnik liczy `100 m / 5 min to km/h`) — osobny etap, uzgodnić z sesją od parsera.

## Następny krok (do decyzji Mateusza)
- Zrobione: partia 2a-1 (v1.05.55), paczka A sposobów (v1.05.60), partia 2a-2 (v1.05.70), partia 2b (v1.05.75).
- Partia 2 zamknięta (v1.05.80). Do wyboru: **paczka B sposobów** z `docs/superpowers/research/sposoby-katalog.md`
  (nierówności „wężykiem”, Cramer/Gauss, podstawienie t) albo **partia 3** (pozostałe poważne i drobne z tabeli skoków).
  Warto też puścić „słabego ucznia” na kroki zmienione w partiach 2a-2, 2b, 2c. Potem etap „interaktywność”.
- Zasady: domyślnie najkrótszy sposób, w przełączniku drugi szkolny (pamięć: methods-order).

## Jak pracowaliśmy (sprawdziło się)
- brainstorming → krótki projekt w `docs/superpowers/specs/` → akceptacja → plan w `docs/superpowers/plans/` → wykonanie po kolei agentami z recenzentem po każdym zadaniu (kopia robocza `.worktrees/<nazwa>`, symlinki `node_modules` i `scripts/steps-check/.venv`), na końcu przegląd całości mocnym modelem.
- Po zmianach kroków: `npm run check:steps` (SymPy) i agent „słaby uczeń” na zmienionych zadaniach.
- Wydanie: `APP_VERSION` w `version.js`, `npm run sync-version`, `npm run test:predeploy` (~6 min), commit, push na main (Mateusz pozwolił po zielonych testach).
