# Pewność znaków modelu wzorów → mądrzejsze „sprawdź” — projekt (2026-12-01)

Warunek Mateusza z etapu „łap sam” (pamięć `ocr-token-confidence-todo`): pewne złe odczyty mają zniknąć, a filtr słabego
obrazu z v1.06.32 jest celowo surowy (na klatkach z iPhone'a ok. 10 z 15 dobrych odczytów z pierwiastkiem dostaje „sprawdź”).

## Po co
- Model mówi, na ile jest pewny każdego znaku → „sprawdź” tylko tam, gdzie naprawdę nie jest pewny.
- Mniej zbędnych ostrzeżeń na iPhonie, a jednocześnie zero pewnych złych (w tym 2 znane: listopad 9n na jpeg60/noise,
  ∜(x+13) czytane jako ∜(x+1)).

## Cele
1. Model oddaje, obok numerów znaków, dla każdego kroku: pewność wybranego znaku oraz drugi najlepszy znak i jego pewność.
2. Worker liczy z tego decyzję „pewny / sprawdź” (próg z pomiaru) i oddaje pewności dalej (dla przyszłego wskazania znaku).
3. Bramka (bez zmian): 0 cicho złych na poziomach realistycznych `degrade-bench` (oba PDF-y: clean blur08 blur15 jpeg60
   jpeg30 down2 down3 noise dark phone), czysty listopad 69/69 z identycznym zapisem.
4. Mniej zbędnego „sprawdź”: na klatkach z nagrania iPhone'a (23:22) i na poziomach blur08 / down2 / phone wyraźnie więcej
   „od razu dobrze” niż w v1.06.32 (dziś listopad blur08 41, down2 36, phone 37 z 69).

## Nie-cele
- Wskazanie niepewnego znaku na karcie i druga propozycja do stuknięcia (następny krok — dane już będą w modelu).
- Wyszukiwanie wiązką, rozbicie modelu na części, inny model, douczanie.
- Zmiana wyglądu kart / tekstów poza ewentualnym nowym powodem „sprawdź”.

## Anty-cele
- Odczyty modelu po zmianie różne od dzisiejszych (zmiana ma dokładać wyjścia, nie zmieniać wyniku).
- Wolniejszy odczyt na iPhonie (dopuszczalne ≤ 5 % czasu).
- Pobranie modelu, które się psuje, wymusza ponowne pobranie przy każdym wydaniu albo blokuje skaner do czasu pobrania.

## Ustalenia z Mateuszem
- Ten etap: samo mądrzejsze „sprawdź”, pomiar; wskazanie znaku później.
- Podejście A (wybrane): dopięcie wyjść w istniejącej pętli dekodowania modelu ONNX. Drugi najlepszy znak brany od razu,
  żeby następny krok nie wymagał drugiego pobrania 53 MB.

## Podejścia
| | Co | Plus | Minus | Decyzja |
|---|---|---|---|---|
| A | Skrypt w budowie modelu dokłada w pętli `Loop` (jedno `ArgMax` po logitach): softmax → max (pewność), TopK 2 (drugi znak) jako zbierane wyjścia pętli i wyjścia grafu | mała zmiana, ta sama szybkość, reszta modelu nietknięta | operacja na gotowym grafie — trzeba dowieść, że odczyty są identyczne | **wybrane** |
| B | Rozbicie na koder + krok dekodera, pętla w JS (wiązka) | pełna kontrola, wiązka | dużo pracy, odczyt wolniejszy (wywołanie na znak) | na później, gdyby A nie wystarczyło |
| C | Bez zmiany modelu | brak pobrania | nie ma sygnału (Task 6: graf oddaje tylko numery) | odrzucone |

## Projekt
### Model (scripts/formula-onnx/)
- Stan dziś: `paddle2onnx` → `shrink.py` → `convq.py` → `fixshapes.py` → `pack.py` (`build-model.sh`). Graf: wejście `x`,
  wyjście `fetch_name_0` (numery tokenów) z węzła `Loop.0`; w ciele pętli jedno `ArgMax` po logitach (i 4 `Softmax`
  w uwadze — nie mylić).
- Nowy krok (np. `addscores.py`, w `build-model.sh` przed `pack.py` albo w miejscu, gdzie graf jest jeszcze czytelny —
  wybór budowniczego, z uzasadnieniem): w ciele pętli z tensora wejściowego `ArgMax` policzyć `Softmax` (oś słownika),
  `TopK k=2` → wartości [p1, p2] i indeksy [t1, t2]; dołożyć jako wyjścia skanowane pętli (`scan outputs`, zbierane per krok)
  albo przenoszone przez `Concat` tak jak numery tokenów; wyprowadzić jako nowe wyjścia grafu (np. `scores` [kroki × 2]
  float, `alt` [kroki] int — nazwy do ustalenia przez budowniczego, zapisane w `manifest.json`).
- Pewność liczona na logitach w float32 (po dekwantyzacji — model int8 ma wagi int8, logity i tak są float).
- Dowód tożsamości: `run.py`/odczyt apki na obu PDF-ach (wycinki tap-bench) i na fixture'ach testów — numery tokenów
  bajt w bajt jak w modelu sprzed zmiany. Pomiar czasu odczytu (Node `web/bench.mjs` albo apka) przed/po.
- Pobranie: nowe części modelu → nowe sumy w `manifest.json` (+ pole `version`, np. 2). **Dziś `model-store.js` nie
  aktualizuje modelu** (manifest z cache na zawsze, `ensure` pobiera tylko przy niepełnym cache; jedyna dźwignia to
  `MODELS_CACHE` w `version.js`, która czyści też silnik). Patrz „Aktualizacja modelu” niżej.

### Aktualizacja modelu (decyzja: propozycja w tle, która nie znika — Mateusz: „żeby człowiek mógł później przejść”)
- `model-store.js` porównuje wersję z manifestu w sieci (gdy online, bez blokowania) z wersją w cache.
- Nowsza dostępna → przy otwarciu skanera dyskretna propozycja: „Jest nowsza wersja modelu (ok. 53 MB): mniej zbędnych
  „sprawdź”. Pobrać?” [Pobierz] [Nie teraz]. „Nie teraz” chowa propozycję w skanerze dla tej wersji (nie męczy co otwarcie),
  ale **na stałe** zostaje wpis w Ustawieniach → Skaner wzorów: „Model wzorów: dostępna nowsza wersja (53 MB) [Pobierz]”.
- Do czasu pobrania działa stary model (bez wyjść pewności) z dzisiejszym filtrem słabego obrazu (`weakCheck`) — filtr
  zostaje w kodzie jako zapas dla starego modelu, nawet jeśli dla nowego nie jest potrzebny.
- Pobranie nowej wersji: części do osobnego miejsca w cache, przełączenie dopiero po komplecie i sprawdzeniu sum, potem
  usunięcie starych części; przerwane pobranie nie psuje starego modelu. Silnik (onnxruntime-web) bez ponownego pobrania.
- Nowy użytkownik (brak modelu) dostaje od razu nową wersję zwykłym oknem zgody.

### Apka (js/formula-ocr-worker.js, js/formula-image.js, js/latex-to-expr.js)
- Worker czyta nowe wyjścia; `decodeTokens` (albo obok) zwraca też pewności znaków aż do EOS.
- Decyzja: najniższa pewność znaku (z pominięciem tokenów technicznych — budowniczy ustala zestaw) poniżej progu
  `CONF_MIN` → `uncertain: true, check: 'conf'`; tekst w `unsureText` (`js/scanner.js`): propozycja
  „Nie jestem pewien jednego znaku — sprawdź:”; wynik dalej przez ten sam kontrakt (`uncertain`, `check`), więc karta
  „łap sam” i „Zrób” działają bez zmian.
- Wynik odczytu niesie też `conf` (min) i listę pewności (do diagnostyki `?debug=1` i następnego kroku).
- Filtr słabego obrazu (`weakCheck`, `inkBlur`, `weakSuspect`) i reguły `suspect`/`rootLost`: każda zostaje tylko, jeśli
  pomiar pokaże, że łapie coś, czego próg pewności nie łapie; inaczej usunąć (mniej zbędnego „sprawdź”).
- Próg `CONF_MIN` z pomiaru (`degrade-bench` oba PDF-y + klatki iPhone'a): najniższy próg, przy którym bramka 0 cicho
  złych trzyma, przy maksimum „od razu dobrze”.

### Pomiar
- `score.js` / `degrade-bench` raportują też rozkład pewności (najniższa pewność dobrych vs złych odczytów), żeby było
  widać margines progu. Wynik w nowej sekcji `docs/superpowers/research/pomiar-zepsute-2026-11-30.md` albo nowym pliku.
- Klatki z nagrania iPhone'a: `ScreenRecording_11-30-2026 23-22-12_1.MP4` (kopia do `test/fixtures-local/nagrania/`),
  wycinki pojedynczych linii jak w Task 6.

## Testy
- Node: dekodowanie pewności (sztuczne wyjścia modelu), decyzja progu, kontrakt wyniku.
- Test tożsamości odczytów (skrypt, uruchamiany przy budowie modelu): numery tokenów nowe == stare na zestawie wycinków.
- e2e: istniejące testy skanera z prawdziwym modelem (frac.png, łap sam z prawdziwym modelem) + przypadek niskiej pewności
  (np. podstawiony wynik z niską pewnością → karta „sprawdź”).
- Pobranie nowej wersji modelu: test e2e w stylu istniejących `model-store` (stara wersja w cache → nowa pobrana, stara usunięta).

## Decyzje Claude po przeglądzie
- Najpierw krótki pomiar „czy pewność działa” (model z nowymi wyjściami + pomiar progu), dopiero potem apka. Jeśli żaden
  próg nie daje 0 cicho złych przy wyraźnie mniej „sprawdź” — zostaje filtr z v1.06.32, wracamy do Mateusza z liczbami
  (B = wiązka tylko po jego decyzji).
- Próg ustalany na zestawie listopad, sprawdzany na granicach i klatkach iPhone'a (klatki = cel, nie twarda bramka).
- Tożsamość odczytów sprawdzana także w onnxruntime-web (`web/bench.mjs` / apka), nie tylko w Pythonie.
- Do gita tylko ostateczny model; budowa w `~/.venvs/paddle-onnx` ze źródła `~/.paddlex/official_models/PP-FormulaNet-S`.

## Zostawione budowniczemu
- Dokładne miejsce i technika operacji na grafie (scan output vs Concat), nazwy wyjść.
- Zestaw tokenów pomijanych przy minimum, wartość `CONF_MIN`, co zostaje z filtra słabego obrazu — z pomiaru.
- Dokładne słowa nowego powodu „sprawdź” (krótko, po polsku, bez emoji).
