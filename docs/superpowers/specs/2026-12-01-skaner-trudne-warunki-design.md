# Skaner w trudnych warunkach + baza pod zeszyt — projekt (2026-12-01)

Kolejny etap po zamknięciu pomiaru pewności znaków (`docs/superpowers/research/pewnosc-znakow-2026-12-01.md`, decyzja „nie idziemy”).
Cel: poprawić odczyt z trudniejszych zdjęć z telefonu (kąt, cień, słabe światło, za daleki kadr) oraz dołożyć czyszczenie tła zeszytu (kratka, papier w kropki) w czystym JS, 100 % offline — tak, żeby od razu pomagało przy druku i stanowiło gotowy fundament pod kolejny etap (pomiar lekkich modeli HMER do pisma ręcznego).

## Po co
- Prawdziwe zdjęcia aparatem są krzywe, nierówno oświetlone (cień ręki/telefonu) lub robione ze zbyt daleka.
- Notatki Mateusza (`test/fixtures-local/zeszyt-mateusza/`, 10 PDF-ów, 33 strony) są na kremowym papierze w kropki; szybki test pokazał, że samo usunięcie kropek tła zamienia bezużyteczne wyjście obecnego modelu w prawie poprawny odczyt.
- Cała obróbka działa w przeglądarce offline bez wymiany modelu (zero 53 MB do pobierania).

## Cele
1. **Pomiar „przed” i „po” dla trudnych warunków:** rozszerzyć `degrade.py` i `degrade-bench.mjs` o nowe poziomy: obrót (`rot6`), perspektywa+obrót (`persp`), mocny cień (`shadow`), niebieska kratka (`grid`), kremowe tło w kropki (`dots`) — plus lokalny zestaw wycinków z notatek Mateusza (`zeszyt-mateusza`, ~15–20 wzorów z referencyjnym JSON-em).
2. **Wyraźna poprawa na nowych poziomach** (każdy mechanizm mierzony osobno; do kodu apki wchodzi tylko to, co realnie podnosi trafienia i nie wprowadza regresji):
   - **Prostowanie obrotu (deskew)** wycinka w `js/formula-image.js`,
   - **Wzmocnione wyrównanie cieni i nierównego światła** (`whitenBackground`),
   - **Usuwanie kratki i kropek zeszytu** (niebieska/szara kratka i blade kropki tła — bez zjadania ciemnych kropek mnożenia, minusów i stopni `∛/∜`),
   - **Podpowiedź „Podejdź bliżej”** w aparacie („łap sam”), gdy wzór w ramce jest zbyt mały w pikselach.
3. **Bramka bez regresji (twarda):**
   - czysty listopad `clean`: **69/69** od razu dobrze, 0 cicho złych; czyste granice `clean`: **56/58**, 0 cicho złych;
   - dotychczasowe 10 poziomów realistycznych `degrade-bench`: **nie więcej** cicho złych niż v1.06.32 (listopad ≤ 2, granice 0) i bez pogorszenia `blur08 / down2 / phone`;
   - nowe poziomy realistyczne (`rot6`, `persp`, `shadow`, `grid`, `dots`): 0 nowych cicho złych (z filtrem `weakCheck`), wyraźnie więcej poprawnych odczytów niż dziś;
   - istniejące testy ciemnego motywu (`whitenBackground` na zrzutach ekranu) nadal zielone.
4. **Szybkość:** cały preprocessing jednego wycinka w workerze ≤ 60 ms na typowym kadrze (nie może dusić pętli „łap sam” na telefonie).

## Nie-cele
- Wymiana, kwantyzacja ani douczanie modelu ONNX (to osobny, kolejny etap: pomiar lekkich modeli HMER jak Pix2Text MFR 1.5 / Texo na notatkach Mateusza i HME100K).
- Tryb serwerowy / wysyłanie zdjęć do sieci (teraz 100 % offline; ewentualny tryb online tylko w dalekiej przyszłości i tylko za świadomą zgodą użytkownika).
- Automatyczne wykrywanie wieloliniowego układu całej strony z zeszytu (użytkownik nadal wskazuje wzór ramką lub stuknięciem).
- Zmiana progów filtra `weakCheck` z v1.06.32.

## Anty-cele
- Pogorszenie czystego druku (np. zjedzenie małej kropki mnożenia `·`, kropki dziesiętnej, cienkiej kreski ułamkowej albo stopni `∛/∜` przez usuwanie kropek/kratki).
- Zmiękczenie prostego obrazu przez niepotrzebny obrót (obrót dwuliniowy obniża `inkBlur`, więc prosty obraz musi pozostać nietknięty co do piksela).
- Ucinanie wykładników lub indeksów pod `lim` przy obracaniu wycinka.
- Blokowanie przycisku „Zrób” podpowiedzią „Podejdź bliżej” (użytkownik zawsze może świadomie kliknąć „Zrób”).

## Ustalenia z Mateuszem
- Kolejność (wybrane Podejście A): najpierw trudne warunki i usuwanie kratki/kropek w JS w apce, zaraz potem osobny etap pomiaru lekkich modeli HMER na notatkach Mateusza i otwartych zbiorach (HME100K / UniMER-Test HWE).
- Teraz 100 % offline w telefonie (zdjęcia nie opuszczają urządzenia).
- Dostępne dane Mateusza: 10 PDF-ów z notatkami odręcznymi rozpakowane lokalnie do `test/fixtures-local/zeszyt-mateusza/` (poza gitem).

## Podejścia
| | Co | Plus | Minus | Decyzja |
|---|---|---|---|---|
| A | Najpierw czyszczenie obrazu (obrót, cienie, kratka/kropki, „Podejdź bliżej”) w czystym JS w apce, każdy klocek mierzony na druku i próbce zeszytu; potem osobny etap pomiaru modeli HMER | szybki realny zysk w apce bez pobierania 53 MB; gotowy fundament pod pismo ręczne; zero wyrzuconej pracy | na trudnych bazgrołach obecny model ma swój sufit (pełne pismo ręczne dopiero w następnym etapie) | **wybrane** |
| B | Najpierw eksperyment w Pythonie z nowymi modelami HMER (Pix2Text MFR 1.5, Texo, UniMERNet-tiny) na notatkach i HME100K, dopiero potem zmiany w apce | od razu wiadomo, jaki docelowy model i czego potrzebuje na wejściu | opóźnia poprawę trudnych zdjęć druku w samej apce | **kolejny etap po A** |
| C | Architektura serwerowa z `ARCHITECTURE_OCR.md` (OpenCV + DocLayout-YOLO + UniMERNet 773 MB + Qwen2.5-VL-3B) | najwyższa jakość na bazgrołach | wymaga serwera GPU, traci offline i prywatność zdjęć na telefonie | odrzucone na ten etap |

## Projekt

### 1. Zestaw pomiarowy (`scripts/formula-onnx/`)
- Rozszerzyć `degrade.py` o deterministyczne (stałe ziarno jak dotychczas) poziomy:
  - `rot6`: obrót ±6° (naprzemiennie +6°/-6° wg ziarna, białe rozszerzone płótno — bez ucinania),
  - `persp`: realistyczne zdjęcie wzoru z bliska pod kątem — bezpośrednio na wycinku zwężenie górnej krawędzi o **6 %** (trapez) + obrót **3°**, białe rozszerzone płótno,
  - `shadow`: mocny ukośny cień ręki/telefonu (spadek jasności do ~0,42 po jednej stronie z miękkim przejściem) + ciepłe światło lampy,
  - `grid`: nałożona niebieska kratka zeszytowa (co ~18–22 px, cienkie jasnoniebieskie linie RGB ok. `(170, 200, 235)` przez cały wycinek),
  - `dots`: kremowe tło `(248, 246, 238)` z regularną siatką jasnoszarych kropek co ~16–20 px (promień ~1,5 px, jasność ~190–205, jak w `zeszyt-mateusza`).
- Zestaw lokalny z notatek Mateusza (`test/fixtures-local/zeszyt-mateusza/`): wyciąć ~15–20 pojedynczych zadań (bez rozwiązań z prawej strony) i zapisać lokalny wzorzec (poza gitem, w `test/fixtures-local/`), żeby mierzyć postęp na prawdziwym papierze w kropki.
- **Krok 0 (baseline):** zmierzyć obecny kod (`v1.06.32`) na nowych poziomach (oba PDF-y) i na próbce z `zeszyt-mateusza` przed napisaniem pierwszej linii zmian w `js/formula-image.js`.

### 2. Czyszczenie obrazu w `js/formula-image.js` (kolejność i zasady)
Wszystkie kroki działają na `{ data: Uint8ClampedArray, width, height }` bez DOM/canvasa (działają w Node i w Workerze):

1. **Negatyw ciemnego motywu** (jak dziś na początku `whitenBackground`): zostaje na samym początku, żeby zrzuty ekranu z ciemnego motywu miały dalej czarny tusz na jasnym tle zanim ruszy reszta obróbki.
2. **Wyrównanie cieni i tła (`whitenBackground`):**
   - Dziś kafelki są duże (`min(w, h) / 3`) i bierzemy maksimum z 3×3 sąsiadów, co przenosi jasność z oświetlonej części na cień i zostawia szary pas w cieniu.
   - Zmiana do zmierzenia: gęstsza siatka kafelków w poziomie (bo wzory są szerokie i cień idzie w poprzek wzoru!) oraz ostrożniejsze branie sąsiada — zastępujemy kafelek sąsiadem tylko wtedy, gdy kafelek jest wyraźnie gęsty od tuszu (a nie dlatego, że leży w cieniu). Kontrast na końcu dalej miękki, bez binarnego progowania.
3. **Usuwanie kratki i kropek zeszytu (`cleanPaper` — przed `trimEdgeBlobs` i `lineCandidates`, żeby kratka nie sklejała linii ani nie psuła `inkBox`!):**
   - **Niebieska / kolorowa kratka:** wykrywana tylko wtedy, gdy obraz jest kolorowy i ma regularne/rozsiane piksele wyraźnie bardziej niebieskie niż szare (`B - R > próg`, jasne względem lokalnego tła) — wtedy podnosimy je do bieli. Ciemny tusz (czarny lub ciemnoniebieski długopis) ma niskie R, G, B i zostaje nienaruszony.
   - **Blade kropki tła (papier w kropki):** po wyrównaniu tła szukamy małych, izolowanych, **bladych** plamek (jasność pośrednia między tłem a ciemnym tuszem, np. 140–230, rozmiar komponentu ≤ ok. 4×4 px, brak kontaktu z ciemnym tuszem) i wybielamy je. Ciemna kropka mnożenia `·` lub kropka dziesiętna ma jasność tuszu (≪ 140), więc nigdy nie znika.
   - **Ochrona przed nadgorliwością:** jeśli na wycinku nie ma charakterystycznego tła (czysty biały PDF), `cleanPaper` ma być szybkim no-opem (0 zmienionych pikseli na czystym druku!).
   - **Szara kratka ciągła:** jeśli pomiar pokaże potrzebę (na `grid` w odcieniach szarości), sprawdzimy osobno wyciszanie bladych linii biegnących przez ≥ 70 % szerokości/wysokości; inaczej zostaje tylko kolorowa kratka + kropki.
4. **Prostowanie obrotu (`deskew` — po `lineCandidates`, na pojedynczej linii wzoru!):**
   - Najpierw szukamy kąta na zmniejszonej masce tuszu w zakresie `[-12°, +12°]` (zgrubnie co 1°, potem co 0,25° wokół maksimum): maksymalizujemy wariancję rzutowania poziomego wierszy tuszu (pozioma linia wzoru i kreska ułamkowa dają najostrzejszy pik).
   - **Warunek ostrożności:** obracamy obraz (dwuliniowo z białym tłem i z poszerzonym płótnem, żeby nie uciąć wykładników/indeksów) **tylko wtedy**, gdy:
     - wycinek jest wystarczająco szeroki (`inkBox.w >= 2 * inkBox.h` — pojedynczy kwadratowy symbol nie ma pewnej linii bazowej),
     - wykryty kąt ma `|kąt| >= 1,5°`,
     - poprawa ostrości rzutowania (wariancji) względem 0° przekracza próg z pomiaru (wyraźny pik, nie szum).
   - Dzięki temu **prosty druk (0°) nie jest w ogóle obracany** (0 straty ostrości `inkBlur` i identyczne bajty na `clean`).
   - Perspektywa: najpierw sprawdzamy na `persp`, ile daje sam `deskew` (na niskim pasku pojedynczego wzoru trapez daje niewielki błąd). Jeśli pomiar pokaże istotny zysk, dokładamy prostą korekcję pochylenia (shear); inaczej nie komplikujemy.

### 3. Podpowiedź „Podejdź bliżej” w aparacie (`js/scanner-auto.js`, `js/scanner.js`)
- Działa dokładnie według wzorca `touchesEdge` (bez mieszania z `cat.tick` przed wykryciem ramki i bez zapisywania za małej ramki do `st.snapRect`, żeby `keepRect` nie blokował przybliżenia telefonu):
  - W `js/scanner-auto.js`: stała `SMALL_H` (wysokość wykrytego wzoru w pikselach klatki wideo, wartość z pomiaru — wstępnie 28 px) oraz czysta funkcja `tooSmall(rectPx) -> boolean` (`rectPx.h < SMALL_H`).
  - W `js/scanner.js` (`autoTick`, tuż za sprawdzeniem `touchesEdge(px, W, H)`):
    - jeśli `A.tooSmall(px)`: `setHint(u, 'Podejdź bliżej', 'small')`, `cat.result({ error: 'za daleko' })`, `return` (nie zapisuje `st.snapRect`, nie ustawia `st.detected`, nie wysyła odczytu).
    - `'small'` trafia do zestawu własnych podpowiedzi (`OWN_HINT`), więc znika automatycznie przy ruchu lub udanym wykryciu.
  - Przycisk „Zrób” pozostaje aktywny (nie jest blokowany przez `tooSmall`).

### 4. Wpięcie w worker (`js/formula-ocr-worker.js`) i wykrywanie (`js/scanner.js`)
- **Worker:** `whitenBackground` → `cleanPaper` → `trimEdgeBlobs` → `lineCandidates` → (na wybranym kandydacie) `deskew`.
- **Wykrywanie wzoru na wątku głównym (`js/scanner.js`):** `cleanPaper` musi być uruchamiane także przed `findFormulaAt` / `findAllFormulas` — w `autoTick` zawsze (po `whitenBackground`), a w `tapAt` i `showHints` dla zdjęć oraz PDF-ów bez warstwy tekstu (np. skany i notatki z iPada w kropki). Bez tego kratka i kropki potrafią skleić całą stronę w jeden blok i popsuć stukanie oraz `touchesEdge`. Z tego powodu `cleanPaper` musi działać w czasie liniowym O(N) bez ciężkich struktur (budżet ≤ 20 ms na oknie wykrywania).
- `inkBlur` liczony po `cleanPaper` (żeby kropki/kratka nie zawyżały sztucznie ostrości!) i przed albo po `deskew` — do sprawdzenia pomiarem, czy dla obróconych zdjęć `inkBlur` po obrocie nie uruchamia fałszywie `weakCheck` (albo czy słusznie uruchamia przy dużym rozmyciu).
- W trybie `?debug=1` zwracany obraz `img` to końcowy oczyszczony i wyprostowany obraz, który widzi model — łatwo go obejrzeć oczami przy diagnozie.

## Testy
- **Node (`test/formula-image.js`, `test/scanner-auto.js`):**
  - `cleanPaper`: nie zmienia czystego czarno-białego wzoru, usuwa syntetyczną niebieską kratkę i blade kropki tła, **zachowuje** ciemną kropkę mnożenia i ciemny tusz, nie psuje ciemnego motywu; `findFormulaAt` / `findAllFormulas` na wycinku z kratką/kropkami po `cleanPaper` poprawnie wyodrębniają wzór (nie sklejają strony).
  - `whitenBackground`: mocny cień po jednej stronie daje równe jasne tło po obu stronach bez straty tuszu.
  - `deskew`: prostuje wycinek obrócony o +6° / −6° (kąt z dokładnością ≤ 1°), NIE obraca prostego wycinka (0°) ani wąskiego kwadratowego wzoru, nie ucina tuszu przy rogach.
  - `tooSmall`: `rect.h < SMALL_H` → `true`, `>= SMALL_H` → `false`.
- **Pomiar (bramka):** `degrade-bench` na obu PDF-ach (10 starych + 5 nowych poziomów) oraz raport na próbce `zeszyt-mateusza` zapisany w `docs/superpowers/research/trudne-warunki-2026-12-01.md`.
- **e2e:** istniejące `scanner.spec.js` i `scanner-camera.spec.js` + przypadek „Podejdź bliżej” w `scanner-camera.spec.js` (mały wzór w fałszywej kamerze pokazuje „Podejdź bliżej”, nie wywołuje odczytu i pozwala przybliżyć bez blokady `keepRect`, a „Zrób” nadal działa).

## Decyzje podjęte po przeglądzie projektu
1. **„Podejdź bliżej” po wykryciu ramki (jak `touchesEdge`):** nie mieszamy `small` do `cat.tick` przed wykryciem i nie zapisujemy małej ramki do `st.snapRect`, więc przybliżenie telefonu działa płynnie.
2. **`cleanPaper` także przy wykrywaniu wzoru w `scanner.js`:** dla kamery, zdjęć i PDF-ów bez tekstu (jak Twoje notatki z iPada), żeby kratka i kropki nie sklejały strony przy stuknięciu.
3. **Poziom `persp` w `degrade.py`:** 6 % zwężenia góry bezpośrednio na wycinku + obrót 3° (realne zdjęcie z bliska pod kątem, nie 0,4 % jak w starym `prep.js`).

## Zostawione budowniczemu
- Dokładne progi liczbowe (`cleanPaper`, kafelki `whitenBackground`, próg wariancji w `deskew`, `SMALL_H`) — dobrane z pomiaru, zapisane w raporcie.
- Czy przy `persp` sam obrót wystarcza, czy potrzebny jest dodatkowy shear (decyzja po pomiarze).
- Dokładny dobór ~15–20 wycinków z `test/fixtures-local/zeszyt-mateusza/` do lokalnego zestawu pomiarowego.
- Ewentualna szara kratka ciągła — tylko jeśli pomiar na niebieskiej kratce i kropkach pokaże, że warto ją dorzucić w tym samym budżecie czasu.
