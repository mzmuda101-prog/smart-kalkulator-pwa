# Czy wolno wydać w aplikacji model z próby 2 (stan na 2026-12-21)

**To nie jest porada prawna.** To zestawienie tekstów licencji i oficjalnych stanowisk, zrobione bez prawnika.

## Aktualizacja 2026-12-22: zgoda autora Texo
Sicheng Mao, autor Texo, odpowiedział na prośbę Mateusza: „I'm OK with that”. To zmienia drogę 1 z tabeli niżej z pytania w otrzymaną zgodę.

- **Czego dotyczy:** udostępnienia w Smart Kalkulatorze douczonych wag Texo na licencji CC BY-NC-SA 4.0, także uśrednionych z oryginalnymi oraz skwantyzowanych lub przekonwertowanych do ONNX, uczonych z użyciem Google MathWriting (CC BY-NC-SA 4.0).
- **Warunki:** autorstwo Sichenga Mao i Texo jest podane, a własny kod aplikacji zostaje na AGPL-3.0.
- **Oryginalne wagi Texo, które są dziś w aplikacji, zostają na AGPL-3.0.**
- **Model z próby 2 nie jest jeszcze dołączany.** Gdy kiedyś wejdzie, będzie tylko do użytku niekomercyjnego (CC BY-NC-SA 4.0), na podstawie tej zgody.

Reszta dokumentu to analiza z 2026-12-21, sprzed tej zgody: „lepiej nie wydawać” i rekomendacja opisują tamten stan.

## Krótka odpowiedź
- **Dziś lepiej nie wydawać** ani próby 2, ani mieszanki 0,15 (zawiera wagi próby 1, też uczonej na MathWriting).
- Powód: przy ostrożnym czytaniu model musiałby być naraz na dwóch licencjach, których nie da się pogodzić: AGPL-3.0 (z wag Texo) i CC BY-NC-SA 4.0 (z danych MathWriting).
- **To, że aplikacja jest darmowa, tego nie rozwiązuje.** AGPL każe dać odbiorcom prawo także do użytku zarobkowego, a NC go zabrania.
- Najtańsza droga do zgody na wydanie: zapytać autora Texo. Najpewniejsza na dłużej: uczyć bez danych NC.
- Trenowanie i mierzenie u siebie nie jest problemem. Problemem jest dopiero udostępnienie wag, w aplikacji albo w publicznym repozytorium.

## Z czego powstała próba 2
Skład według `scripts/scanner-train/README.md`:

| Składnik | Udział | Licencja | Źródło |
|---|---|---|---|
| Wagi startowe Texo (alephpi/FormulaNet) | start | AGPL-3.0 | [README i LICENSE](https://github.com/alephpi/Texo), [karta modelu](https://huggingface.co/alephpi/FormulaNet) |
| MathWriting, pismo ludzkie | 40% | CC BY-NC-SA 4.0 | [README Google](https://github.com/google-research/google-research/tree/master/mathwriting) |
| MathWriting, syntetyczne | 16% | CC BY-NC-SA 4.0 | jw. |
| Szkolne linijki ze znaków MathWriting i, rzadko, Mateusza | 24% | w większości CC BY-NC-SA 4.0 | jw.; pismo Mateusza jest jego |
| Druk z LaTeX_OCR (wzory im2latex) | 12% | Apache-2.0; im2latex: CC0 | [LaTeX_OCR](https://huggingface.co/datasets/linxy/LaTeX_OCR), [im2latex](https://huggingface.co/datasets/yuntian-deng/im2latex-100k) |
| Druk szkolny rysowany z fontów | 8% | własne | `scripts/scanner-train/druk.py` |

Od MathWriting zależy więc do 80% zbioru.

## Fakty z tekstów licencji
1. **AGPL-3.0, par. 5c:** zmieniona wersja w całości musi być na tej licencji. **Par. 10:** nie wolno dokładać ograniczeń. **Par. 12:** jeśli nie da się spełnić naraz AGPL i innych zobowiązań, nie wolno rozprowadzać wcale. ([tekst](https://www.gnu.org/licenses/agpl-3.0.html))
2. **CC BY-NC-SA 4.0, par. 3(b):** utwór zależny trzeba udostępnić na tej samej licencji CC, nowszej albo uznanej za zgodną. **Par. 2(a)(1):** tylko do celów niekomercyjnych. ([tekst](https://creativecommons.org/licenses/by-nc-sa/4.0/legalcode.en))
3. **Creative Commons nie uznało żadnej licencji spoza CC za zgodną z BY-NC-SA 4.0.** Zgodność z GPLv3 dotyczy tylko BY-SA. ([lista](https://creativecommons.org/compatible-licenses/))
4. **FSF** uważa licencje CC z NC za niewolne. ([lista](https://www.gnu.org/licenses/license-list.en.html#CC-BY-NC))
5. **CC BY-NC-SA działa tylko tam, gdzie prawo autorskie wymaga zgody** (par. 2(a)(2)). Jeśli działa wyjątek ustawowy, warunki licencji nie obowiązują.
6. **Polska, art. 26³ prawa autorskiego:** wolno zwielokrotniać rozpowszechnione utwory w celu eksploracji tekstów i danych, chyba że uprawniony zastrzegł inaczej; w internecie zastrzeżenie musi być w formacie do odczytu maszynowego. Przepis mówi o zwielokrotnianiu, nie o udostępnianiu modelu. ([tekst jednolity](https://eli.gov.pl/api/acts/DU/2025/24/text/U/D20250024Lj.pdf))

## Spory, których nikt jeszcze nie rozstrzygnął
**Czy wagi są utworem zależnym od danych?**
- *Creative Commons* (maj 2025): w wielu sytuacjach licencji danych nie trzeba stosować i często model nie jest utworem zależnym. Kto chce być ostrożny, powinien jednak udostępnić model na tej samej licencji CC i tylko niekomercyjnie. Samo CC nazywa to podejście nadmiarowym. ([wytyczne](https://creativecommons.org/using-cc-licensed-works-for-ai-training-2/), [PDF](https://creativecommons.org/wp-content/uploads/2025/05/Using-CC-licensed-Works-for-AI-Training.pdf))
- *Sąd w Monachium*, GEMA przeciwko OpenAI, 11.11.2025 (pierwsza instancja): zapamiętany w wagach tekst to zwielokrotnienie, a wyjątek dla eksploracji danych go nie obejmuje. ([omówienie](https://cms.law/en/deu/legal-updates/gema-vs.-openai-munich-regional-court-i-issues-landmark-copyright-decision))
- *Sąd w Londynie*, Getty przeciwko Stability AI, 4.11.2025: wagi nie są kopią zdjęć, na których uczono model; dopuszczono apelację. ([omówienie](https://cms.law/en/gbr/publication/artificial-intelligence-and-copyright-case-tracker/united-kingdom-getty-images-us-inc-ors-v-stability-ai-ltd2))
- Nasz wniosek (nie fakt): mały model czytający wzory raczej nie odtwarza cudzego pisma, więc ryzyko jest mniejsze niż przy modelu piszącym teksty. Nie zmierzono tego.

**Czy wagi w ogóle chroni prawo autorskie, a więc czy AGPL na nich działa?** FSF pisze, że wagi nie muszą być tłumaczeniem czegoś napisanego przez człowieka, a dane nie są ich „kodem źródłowym” w zwykłym sensie; pracuje nad kryteriami wolnych modeli. ([FSF, 22.10.2024](https://www.fsf.org/news/fsf-is-working-on-freedom-in-machine-learning-applications)) Skoro autor Texo wydał wagi na AGPL, uczciwie i bezpiecznie jest ją respektować.

**Czy samo oznaczenie „NC” jest zastrzeżeniem z art. 26³?** Nie znalazłem rozstrzygnięcia.

**Texo ma podobny kłopot u źródła.** Uczono je na UniMER-1M, w którym są CROHME ([CC BY-NC-SA 3.0](https://zenodo.org/records/8428035)) i HME100K (bez jasnej licencji; autorzy UniMER każą pobierać je osobno [ze względu na prawa autorskie](https://huggingface.co/datasets/wanderkid/UniMER_Dataset)). Autor Texo mimo to wydał wagi na AGPL. Obecny model w aplikacji opiera się na jego licencji; tego ryzyka nie da się u nas usunąć inaczej niż przez rezygnację z Texo.

## Drogi wyjścia

| Droga | Co daje | Koszt | Ryzyko |
|---|---|---|---|
| **0. Nie wydawać próby 2**, zostaje obecny układ | brak nowego problemu | 0 zł, żadnej pracy; dalej wolny odczyt dwoma modelami | tylko to, co dziś |
| **1. Zgoda autora Texo** na wydanie wag z próby 2 na CC BY-NC-SA 4.0 | znika konflikt licencji: model jest NC, kod aplikacji zostaje na AGPL | jeden e-mail, 0 zł; odpowiedź niepewna | aplikacja nie byłaby w całości wolnym oprogramowaniem, a model nie mógłby służyć zarobkowo. Autor dał już raz wyjątek (LGPL-2.1 dla jednej aplikacji, sekcja „Authorization” w README) |
| **2. Zgoda Google** na wydanie wag uczonych na MathWriting na AGPL | cały projekt zostaje na AGPL | jeden e-mail, 0 zł; duża firma może nie odpisać | małe, jeśli zgoda będzie na piśmie |
| **3. Start z Texo, ale bez danych NC** | czysty AGPL, bez pytania kogokolwiek | trzeba zastąpić do 80% zbioru: pismo Mateusza i osób, które się na to zgodzą, plus otwarte zbiory znaków; samo douczanie to ok. 2,5 h na Macu | mniej różnorodnego pisma, więc jakość może spaść; niezmierzone |
| **4. Start z PP-FormulaNet-S (Apache-2.0), dane jak dziś** | znika AGPL; model można wydać na CC BY-NC-SA | przeniesienie wag z Paddle do PyTorch i sprawdzenie zgodności, potem dłuższe douczanie (wcześniejszy szacunek: 2–3× wolniejszy i cięższy dekoder) | model startuje gorszy (CER 34% wobec 25% na arkuszu Mateusza) i zostaje NC. Karta modelu nie podaje, na czym go uczono |
| **5. PP-FormulaNet-S i dane bez NC** | pełna swoboda, także przy ewentualnej płatnej aplikacji | koszty drogi 3 i 4 razem | największa niepewność jakości |
| **6. Wydać mimo wszystko**, uznając, że wagi nie są utworem zależnym | próba 2 od razu | 0 zł | opiera się na nierozstrzygniętym sporze i pomija wyraźną wolę Google |

Kandydaci na otwarte znaki do drogi 3: [HASYv2](https://zenodo.org/records/259444) i [Detexify](https://github.com/kirel/detexify-data), oba na ODbL. To pojedyncze symbole, nie całe wzory. ODbL też ma warunek „na tych samych zasadach” dla baz danych, więc przed użyciem trzeba go osobno sprawdzić. HME100K i CROHME odpadają: pierwszy nie ma jasnej licencji, drugi jest NC.

## Rekomendacja
1. **Teraz droga 0:** nie wydawać próby 2 ani mieszanki 0,15. Pliki zostają na dysku Mateusza do pomiarów.
2. **Równolegle droga 1:** zapytać autora Texo. Kosztuje jeden e-mail i jest szansa, bo już raz się zgodził. Wysyła Mateusz; nikt się jeszcze z nikim nie kontaktował.
3. **Następne douczanie projektować drogą 3:** prosić znajomych o kartki pisma z pisemną zgodą. Takie dane przydadzą się przy każdym modelu.
4. **Droga 5 tylko wtedy, gdy powstanie płatna aplikacja.**

W planie `docs/superpowers/plans/2026-12-13-skaner-etap-b-baza.md` jest zdanie, że MathWriting „wolno, apka nigdy płatna”. Dotyczy ono treningu. Do wydania modelu startującego z Texo nie wystarcza.

## Czego nie sprawdziłem
- Orzeczeń polskich sądów o wagach modeli i stanu apelacji w obu sprawach zagranicznych; wyroki znam z omówień, nie z pełnych tekstów.
- Prawa autorskiego w USA i innych krajach, gdzie aplikacja też jest dostępna.
- Czy próba 2 potrafi odtworzyć fragmenty danych.
