# Skaner: stuknij we wzór + powiększanie i przesuwanie (projekt, 2026-11-30)

Etap „skaner jak Photomath” (spec `2026-11-21-skaner-i-granice-design.md` §5.11c), punkt 2 z przekazania.
Decyzje Mateusza z rozmowy 2026-11-30: stuknięcie = ramka na wzorze **i od razu odczyt** (wariant A);
granica wzoru **z obrazu** (droga 1), nie ze struktury PDF.

## Po co
Mateusz czyta zadania z PDF-ów (np. „Matematyka Zadania zestaw listopad 2026”) na iPhonie, często w pośpiechu.
Dziś trzeba precyzyjnie ustawić ramkę uchwytami na całej, małej stronie; luźna ramka bywa źle czytana
(np. 4f: jeden długi √ nad całym mianownikiem). Cel: **jedno stuknięcie we wzór → wynik**, a do trudnych
miejsc — powiększenie strony palcami.

## Cele
1. **Stuknięcie we wzór** (pojedyncze krótkie stuknięcie poza ramką) na stronie PDF albo zdjęciu: apka znajduje
   prostokąt wzoru wokół palca, ustawia tam ramkę (z animacją przejścia ~200 ms) i od razu uruchamia odczyt
   (ta sama ścieżka co „Odczytaj”: niepewny = do potwierdzenia, błąd = komunikat, ramka zostaje do poprawki).
2. **Powiększanie i przesuwanie**: dwa palce = powiększenie wokół środka między palcami (1×–6×), jeden palec poza
   ramką = przesuwanie (gdy powiększone), kółko myszy / gest gładzika = powiększenie wokół kursora (komputer).
   Ramka trzyma się tego samego miejsca na stronie (współrzędne w ułamkach obrazu, jak dziś).
3. **Ostry obraz po powiększeniu (PDF)**: po zakończeniu gestu (~150 ms ciszy) widoczny fragment strony jest
   dorysowany przez pdf.js w rozdzielczości ekranu × powiększenie (warstwa nad canvasem, najwyżej 4096 px bok).
4. ~~**Ostry odczyt (PDF)**: render obszaru ramki 4–6×~~ — **odrzucone po pomiarze (2026-11-30)**: przy tych samych ramkach
   wycinek z obrazu 2× czyta się najlepiej (69/69), render 3× 67/69, 4–6× 66/69 (model jest dostrojony do takiej
   rozdzielczości; zmniejszanie dużego obrazu do 384 px zmienia krawędzie). Odczyt zostaje z obrazu strony 2×;
   ostry render służy tylko do oglądania po powiększeniu (cel 3). Narzędzie: `tap-bench.mjs` z `HIRES=1 ZMAX=…`.
5. **Powrót na to samo miejsce** (dodatek Mateusza): ponowne otwarcie skanera w tej samej sesji (bez przeładowania
   strony) wraca do ostatniego PDF-u/zdjęcia, strony, powiększenia i przesunięcia. Trzymamy `File` i stan widoku
   w pamięci modułu (nie w localStorage); dokument pdf.js po zamknięciu okna jest zwalniany jak dziś i ładowany
   ponownie z trzymanego pliku. „Zmień plik” czyści zapamiętany stan.
6. **Podpowiedź, gdzie są wzory** (dodatek Mateusza): po pokazaniu strony (i po powrocie) przez ok. 1 s widać
   delikatne obramowania wykrytych wzorów, potem gasną (~300 ms). Wzory wyznacza `findAllFormulas(img)` — te same
   reguły co stuknięcie, dla całej strony. Przy `prefers-reduced-motion` obramowania pojawiają się i znikają bez
   przejścia. Obramowania nie przechwytują dotyku. Stuknięcie w obszar podpowiedzi = ten sam prostokąt.

## Poza zakresem (non-goals)
- Kamera na żywo (podgląd wideo): bez stuknięcia i zoomu; po „Zrób” nieruchoma klatka działa jak zdjęcie.
- Ptaszki przy odczytanych wzorach (Mateusz: nie teraz). Podwójne stuknięcie, przyciski +/−, obrót strony, kilka stron naraz, zaznaczanie kilku wzorów.
- Wykrywanie ze struktury PDF (litery + kreski z pdf.js) — odrzucone (tylko PDF z tekstem, kruche).
- Aparat „Łap sam” i .docx — osobne etapy.

## Anti-goals (porażka, nawet gdy „działa”)
- Cicho zły wzór po stuknięciu (zasada skanera: wolniej i pewnie > szybko i zgadnięte; pamięć: scanner-center-first).
- Gest, który przypadkiem przesuwa/zmienia ramkę albo czyta, gdy użytkownik chciał tylko przesunąć stronę.
- Zacięcia przy przesuwaniu na iPhonie (ruch musi iść 1:1 za palcem, bez czekania na render).
- Pogorszenie dzisiejszej ścieżki „ramka + Odczytaj” (uchwyty, lupa, klawiatura).

## Ograniczenia
- Czysty JS, bez budowania i nowych zależności; pdf.js już jest (`vendor/pdfjs`), ładowany przy pierwszym PDF-ie.
- `touch-action: none` tylko na scenie skanera; globalnego `touchmove` nie ruszać (AGENTS/handoff).
- Pamięć iPhone'a: jeden duży canvas strony (jak dziś ≤ 3000 px) + jedna warstwa ostrości ≤ 4096 px; stare
  zadania renderu anulowane przy nowym geście.
- Hover tylko w `@media (hover: hover)`, cele dotykowe ≥ 44 px, `prefers-reduced-motion` = bez animacji ramki.

## Podejścia (rozważone)
1. **Granica z obrazu (wybrane).** Profil tuszu wokół palca, bloki oddzielone pustym pasem — jak `lineCandidates`
   w `js/formula-image.js`. Działa na PDF-ie i zdjęciach, jeden kod. Minus: na bardzo ciasnej stronie granica może
   wyjść o kawałek za szeroka — łagodzi to istniejące „środek do skutku” w workerze.
2. Struktura PDF (litery + narysowane kreski z pdf.js): dokładne, ale tylko PDF z tekstem, dużo kodu, kruche. Odrzucone.
3. Zoom przeglądarki: wyłączony celowo (`maximum-scale`), rozjeżdża uchwyty. Odrzucone.

## Jak (ustalone)
### Wykrywanie wzoru (`findFormulaAt(img, x, y)` w `js/formula-image.js`, testowalne w Node)
Wejście: obraz źródła (piksele canvasu strony/zdjęcia) i punkt stuknięcia w jego pikselach. Wyjście: prostokąt
albo `null` (stuknięcie w puste miejsce → nic się nie dzieje, ewentualnie krótka podpowiedź).
1. Tusz = jasność < 200 po tym samym rozciągnięciu kontrastu co dziś (`stretched`).
2. Pas wierszy: w oknie poziomym wokół punktu (±25% szerokości) bloki wierszy z tuszem łączone, gdy przerwa
   < max(4 px, 15% wyższego sąsiada) — ta sama reguła co `lineCandidates`. Wybór: blok zawierający punkt, a gdy
   punkt jest w przerwie — najbliższy (do ~1 wysokości linii; dalej = `null`).
3. Zakres poziomy w obrębie bloku: kolumny z tuszem grupowane, przerwa ≥ 0,5 × wysokość najniższej linii
   tekstu w bloku (nie całego wzoru) rozdziela grupy; bierzemy grupę z punktem i dołączamy sąsiednie, dopóki
   przerwa jest mniejsza od progu. Dwa przebiegi (pion ↔ poziom), żeby blok dopasował się do nowej szerokości.
4. Etykieta podpunktu: dla PDF — słowa z warstwy tekstu (`page.getTextContent()`) pasujące do `^\(?[a-z]\)$`,
   `^\d+\.$` przy lewej krawędzi bloku są odcinane z prostokąta; dla zdjęć zostaje usuwanie w `latex-to-expr.js`.
5. Margines 4% wysokości (min. 3 px) dookoła, przycięty do obrazu.

### Gesty (`js/scanner.js`, scena)
- Pointer Events na scenie; ramka i uchwyty jak dziś (ich `pointerdown` nie dochodzi do sceny).
- 1 palec poza ramką: ruch < 8 px i czas < 350 ms = **stuknięcie**; inaczej **przesuwanie** (tylko gdy zoom > 1).
- 2 palce: powiększenie wokół środka, z jednoczesnym przesuwaniem; przejście 1→2 palce przerywa stuknięcie.
- Kółko myszy: powiększenie ×1,15 na „ząbek” wokół kursora. Granice 1×–6×; przy 1× strona wycentrowana jak dziś.
- Widok = `content()` rozszerzone o zoom i przesunięcie; `layout()` bez zmian w logice ramki. Zakres ramki przy
  zoomie = widoczna część obrazu (jak dziś dla kamery `cover`), żeby uchwyt nie uciekł poza ekran.
- Ruch rysowany przez `transform` (GPU), bez renderu w trakcie gestu.

### Odczyt
- `doRead` bez zmian dla zdjęć. Dla PDF: `cropFromPdf(page, rect)` renderuje obszar ramki w skali
  min(6, 2000 / dłuższy bok w punktach), białe tło, i podaje ten obraz do `MATM0_OCR.read` (worker jak dziś).
- Stuknięcie: `findFormulaAt` → animacja ramki → `doRead`. Gdy trwa odczyt, kolejne stuknięcie anuluje poprzedni
  (istniejące `readId`).

### Teksty
- Tytuł: „Stuknij we wzór albo ustaw ramkę” (zamiast „Ustaw ramkę na jednym wzorze”).
- Stuknięcie w puste miejsce: podpowiedź „Tu nie ma wzoru — stuknij w sam wzór”.

## Pomiar i testy
- **Pomiar przed/po** (narzędzie w `scripts/formula-onnx/`): każda z 69 stron-wzorów zestawu listopad
  (`test/fixtures-local/zestaw-listopad-2026.pdf`, pozycje z `crop.py`) — stuknięcie w środek wzoru oraz w 2 punkty
  przesunięte (lewa część, prawa część), wykrycie → odczyt kodem apki → `score.js` ze wzorcem
  `test/limits-zestaw-listopad.json`. Cel: ≥ 66/69 od razu dobrze przy stuknięciu w środek, **0 cicho złych**;
  wykryty prostokąt nie obejmuje sąsiedniego wzoru w ≥ 67/69.
- Node: `findFormulaAt` na złożonych obrazach (3 wzory z `test/fixtures/formulas` jeden pod drugim, z etykietami,
  ciasno i luźno) — prostokąt = środkowy wzór; stuknięcie w puste = `null`.
- e2e (Playwright, telefon i komputer): stuknięcie → ramka na wzorze → odczyt (model jak w istniejących testach
  skanera); dwa palce powiększają, ramka zostaje na tym samym fragmencie; przesuwanie nie czyta; kółko myszy.
- Animacje sprawdzane klatka po klatce (≥ 20 kl./s), zgodnie z lekcją z v1.06.19.

## Decyzje po przeglądzie (moje, do sprawdzenia przez Mateusza)
1. **Stuknięcie w środek istniejącej ramki** działa jak stuknięcie gdziekolwiek: wykrycie wzoru w tym punkcie
   i odczyt. Przeciągnięcie ramki (ruch ≥ 8 px) dalej ją przesuwa — jak dziś.
2. **Przesuwanie strony jednym palcem tylko poza ramką**; w ramce palec przesuwa ramkę. Dwa palce
   (gdziekolwiek, także na ramce) = powiększanie z przesuwaniem.
3. **Bez osobnej „bramki wiarygodności” prostokąta**: odczyt zawsze rusza; ochronę dają istniejące mechanizmy
   workera (linie od środka, sąsiednia linia = „do sprawdzenia”, niepewne = do potwierdzenia).
4. **Wykrywanie zawsze na bazowym canvasie strony** (2×), bez czekania na warstwę ostrości; współrzędne
   stuknięcia przeliczane przez widok (zoom, przesunięcie) na piksele bazowego obrazu.
5. **Ułamki ramki = ułamki viewportu pdf.js** (ten sam `page.getViewport`, który rysuje stronę, więc obrót
   i CropBox są uwzględnione); `cropFromPdf` używa tego samego viewportu w większej skali z przesunięciem.
6. **PDF bez warstwy tekstu (skan)**: etykiety zostają dla `latex-to-expr.js`, jak przy zdjęciach.
7. **Pomiar jest częścią etapu** (kryterium odbioru); PDF jest lokalnie w `test/fixtures-local/`, a progi
   stroimy na nim przed wydaniem.

## Zostawione budowniczemu
- Dokładne progi (8 px / 350 ms, 0,5 × wysokość linii) — dostroić na pomiarze, zapisać w komentarzu.
- Krzywa animacji ramki (ease-out), wygląd podpowiedzi (istniejący `setHint`).
- Czy warstwa ostrości to drugi canvas czy podmiana pierwszego — byle bez skoku obrazu.
