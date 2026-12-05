# Przebudowa kroków: model rozwiązania i prezentacja (2026-12-05)

Stan: projekt do akceptacji Mateusza. Makiety: 1 https://claude.ai/artifact/RLPYtd788QyEAeCtfXF3pE,
2 https://claude.ai/artifact/6TndqgsrrawbHvaJ6pMDRJ, **3 (zatwierdzona) https://claude.ai/artifact/EUikxESqYzSMmzeedQ2MEz**.
Plik makiety 3 (wzorzec wyglądu i zachowania): `docs/superpowers/research/makieta-krokow-3.html`.

## 1. Po co
Kroki w apce są poprawne, ale bywają toporne do zrozumienia. Mateusz kończy wtedy na długich rozmowach z czatem AI. Cel: rozwiązanie
lepsze niż Photomath (który tłumaczy lepiej niż apka dziś) i niż czat AI. Ma działać dla czterech osób naraz, **bez ustawień poziomu**:
biegłej (czyta same kroki), zagubionej i słabej (klika „dlaczego”, „Pokaż, jak”, „Dopytaj”, pojęcia) oraz dobrej tylko w części działów
(rozwija tylko to, czego nie zna). Głębia jest „na kliknięcie”, nie „w ustawieniach”.

Wnioski z poszukiwań (źródła w rozmowie 2026-12-05): Photomath ma 3 poziomy (krok, szczegóły, podpowiedź) i animowane kroki;
studenci wolą ChatGPT za możliwość dopytania, a Photomathowi bardziej ufają co do wyniku; Khanmigo z pytaniami zamiast odpowiedzi
był porzucany (stąd brak zgadywania); Wolfram buduje kroki z reguł opisanych jako dane, nie ze śladu algorytmu.

## 2. Decyzje Mateusza (z ocen makiet)
- **Tak:** wynik jak w kalkulatorze i „Kroki ›” (kroki dopiero po stuknięciu), sprawdzenie liczbowe **na końcu** (tabela + wykres
  do dotykania), plan 3 etapów, sposoby jako karty, kolor zmiany + „Pokaż, jak”, karta reguły, „dlaczego” pod krokiem, pojęcia
  klikalne w tekście, „Dopytaj”, typowy błąd, odtwarzacz (obok listy), ściąga, zapis na kolokwium, model kroku.
- **Nie:** poziomy tłumaczenia, „Znam już”, zgadywanie następnego kroku.
- **Wygląd:** zaznaczenia lekkie (tło ok. 7% koloru), wszystko klikalne **pogrubione**. Rozwiązanie przewija się w dół jak w Photomath,
  a interakcje dzieją się **w miejscu** (rozwija się, zamienia przed → po, wyskakuje, przewija).
- **Sposoby:** baza ma być duża („prawie wszystkie dostępne”). Kolejność: **polecany studencki → najkrótszy → reszta**
  (zmienia wcześniejszą zasadę „najkrótszy pierwszy”). Sposób główny wybierany u góry, a w środku mogą być rozwidlenia (warianty).
- **Wynik z e, π:** przybliżenie (np. e⁴ ≈ 54,598) nie mieści się wszędzie obok. Pokazywać je na przytrzymanie / stuknięcie
  w wyrażenie z e, a stale tylko tam, gdzie jest miejsce (wyświetlacz kalkulatora, karta sprawdzenia).
- **Budowa: podejście B**, z myślą o C (silnik przepisań) w przyszłości (zob. 5).
- **Nie popsuć reszty kalkulatora** (liczenie, jednostki, pieniądze, daty, notatnik, skaner, wykresy).

## 3. Cele, poza zakresem, czego nie wolno
**Cele**
1. Jeden model rozwiązania (dane, bez znaczków w napisach), z którego powstaje wszystko: ekran, odtwarzacz, SymPy, dymki, „Dopytaj”.
2. Sposoby jako wtyczki, łatwe do dopisywania setkami; rozwidlenia w środku sposobu.
3. Nowy ekran kroków według makiety 3 dla **wszystkich** typów zadań (od pierwszego dnia przez adapter, zob. 6.4).
4. „Dopytaj” w trzech źródłach: liczone przez silnik, pisane raz na regułę, pisane raz na pojęcie.
5. Bramki w testach, które pilnują zasad automatycznie (każdy nowy krok, sposób i reguła).

**Poza zakresem (osobne etapy później)**: pytanie do AI własnymi słowami (online, na żądanie — pamięć „funkcje online później”),
„Sprawdź moje rozwiązanie”, „Daj podobny przykład”, pełny silnik przepisań (C), podręcznik w nowym modelu.

**Czego nie wolno (anty-cele)**
- Zmiana jakiegokolwiek wyniku kalkulatora poza widokiem kroków (bramki `test/baseline.js`, `test/results-unchanged.js`).
- Sposób dający inny wynik niż pozostałe; „=” w krokach, którego nie przepuści SymPy; krok-przekształcenie bez reguły (dymku).
- Tekst w „Dopytaj”, który nie pasuje do tego zadania (np. szablon z pustym miejscem) — lepiej brak pytania niż złe.
- Dwa renderery kroków naraz (zasada „jedna funkcja = jedno miejsce”): nowy zastępuje stary w całości, stary znika.
- Wolniejsze pisanie w kalkulatorze: wzbogacanie (Dopytaj, liczby, wykres) liczone dopiero po otwarciu kroków.

## 4. Ograniczenia
Czysty JS bez budowania i frameworka, offline, CSP bez `unsafe-eval`, moduły działają też w Node (`module.exports`), nowe pliki
z `// @ts-check`, `npm run check` i `npm run lint` zielone. Bez emoji. `:hover` w `@media (hover: hover)`. Cele dotyku ≥ 44 px
(łącza w kroku min. 36 px wysokości z polem wokół). `prefers-reduced-motion` wyłącza ruch. Zmiana domyślnego ustawienia =
migracja ze znacznikiem (`test/settings-migration.js`). Wydania według `AGENTS.md`.

## 5. Podejścia (wybór Mateusza: B)
| | Na czym polega | Za | Przeciw |
|---|---|---|---|
| A. Tłumacz | Silniki dalej dają napisy ze znacznikami ⟦⦃⟪↳, nowa warstwa je przerabia. | szybki efekt | kruchość zostaje; każdy nowy sposób dalej przez napisy |
| **B. Nowy model + sposoby-wtyczki (wybrane)** | Krok = dane z drzewami wyrażeń; sposób = wtyczka; przenosimy dział po dziale; nieprzeniesione działy wchodzą przez adapter. | duża baza sposobów, rozwidlenia, bramki z modelu; apka cały czas działa | dłuższy start |
| C. Wszystko od zera | Własny silnik przepisań (wzorzec → przekształcenie) dla wszystkich działów naraz. | najmocniejszy | miesiące bez działającej apki, ryzyko regresji |

**Droga do C w B:** reguły są danymi (słownik reguł z `id`), a krok wskazuje regułę i zmienione miejsce w drzewie. Dzięki temu
później część sposobów można zapisać jako ciąg reguł przepisujących drzewo (mały silnik przepisań wewnątrz B), bez zmiany modelu
ani ekranu. Decyzja o tym zapada po E2 (granice), gdy będzie widać, ile sposobów się powtarza.

## 6. Projekt

### 6.1 Warstwy
1. **Silniki liczące** (`math-steps.js`, `math-limits.js`, `math-calculus.js`, parser) — rachunki bez zmian; zmienia się tylko to,
   **co oddają** (model zamiast napisów), dział po dziale.
2. **Sposoby (wtyczki)** — rejestr `js/solve-methods.js` (nowy). Każdy sposób: `{ id, nazwa, opis, rodzaj: 'studia'|'szkoła'|'inne',
   polecany?: true, dział, pasuje(zadanie) → bool, rozwiąż(zadanie, b) }`, gdzie `b` to budowniczy kroków (6.3).
3. **Model rozwiązania** — `js/solution-model.js` (nowy): typy, budowniczy, walidator. Bez DOM.
4. **Wzbogacanie** — `js/solution-enrich.js` (nowy): dopina regułę (słownik), pojęcia, „Dopytaj” liczone (6.5), sprawdzenie (6.6).
   Wołane leniwie przy otwarciu kroków.
5. **Prezentacja** — `js/steps-view.js` (nowy, zastępuje `renderStepsView` i pomocników `_steps*` z `app.js`): lista, odtwarzacz,
   rozwidlenia, karty sposobów, sprawdzenie, ściąga, zapis. `app.js` zostawia tylko wejście (`openStepsView(solution)`).

### 6.2 Model (dane)
```
Rozwiązanie { zadanie: Wyr, wynik: Wyr, przybliżenie?: number, tytuł,
              sposoby: Sposób[], sprawdzenie?: Sprawdzenie }
Sposób      { id, nazwa, opis, rodzaj, polecany?, plan: string[] (2–4 etapy),
              elementy: (Krok | Rozwidlenie)[], ściąga: string[], zapis: Wyr[] }
Rozwidlenie { pytanie, warianty: [{ nazwa, elementy: (Krok|Rozwidlenie)[] }] }   // domyślnie wariant 0
Krok        { etap: number, co: string,                    // „co robimy”, z $…$ i [[pojęcie|tekst]]
              przed?: Wyr, po: Wyr, relacja: '='|'→'|'⇔'|':',   // przed/po = całe bieżące wyrażenie
              zmiana?: { gdzie: Ścieżka[], jak?: Krok[] },  // fiolet + „Pokaż, jak”; podkroki to też Kroki
              reguła?: string,                             // id w słowniku reguł; niebieski fragment = zmiana.gdzie
              wiązania?: Record<string, Wyr>,              // f, g, a_n… do kart reguł i szablonów Dopytaj
              dlaczego: string, błąd?: string,
              dopytaj?: { pytanie, odp }[],                // tylko specyficzne dla kroku; reszta przychodzi z reguły
              stwierdzenie?: true }                        // krok bez przekształcenia (np. „typ 1^∞”), zwolniony z reguły
Wyr         = { drzewo } z `_core.parse` (sposoby natywne) albo { zapis } — stary napis ze znacznikami (tylko adapter, 6.4);
              oba rysowane przez expr-to-latex
Ścieżka     = lista indeksów dzieci od korzenia `po` (np. [1,0])
```
Zasady: każdy krok z `relacja '='` ma `przed` i `po`; kolor i kliknięcie wynikają z `zmiana.gdzie`, nie ze znaczków; numeracja,
etapy w odtwarzaczu i „najkrótszy” liczone z modelu (widoczne kroki wybranego wariantu).

### 6.3 Budowniczy i walidator
`b.krok({...})`, `b.rozwidlenie(pytanie, [nazwa, fn(b)]...)`, `b.wynik(wyr)`. Walidator (w testach i w trybie deweloperskim) sprawdza:
pola obowiązkowe, `przed`/`po` przy „=”, istnienie `reguła` w słowniku albo `stwierdzenie`, ścieżki `gdzie` wskazujące węzły,
etapy w zakresie planu, rozwidlenie z ≥ 2 wariantami. Błąd walidatora = test czerwony, a w apce sposób zostaje pominięty
(nie wywraca widoku).

### 6.4 Adapter starych silników (przejściowy)
`legacyToSolution(explain)` w `js/solution-legacy.js`: **jedyne** miejsce, które czyta stare znaczniki (⟦⟧ reguła, ⦃⦄⦅⦆ zmiana,
⟪⟫ + `↳n` podkroki, `sub/focus` grupy, `variant` → rozwidlenie). Dzięki temu nowy ekran obsługuje wszystkie typy zadań od E1,
a stary renderer znika od razu. Adapter kurczy się z każdym przeniesionym działem i znika w E6 razem ze znacznikami.
Bramka parytetu: dla wszystkich przykładów z `scripts/steps-check/queries.js` adapter daje tyle samo kroków, te same wyniki
i te same reguły co stary widok.

### 6.5 „Dopytaj”
Kolejność pytań w kroku: najpierw z kroku, potem z reguły, potem automatyczne.
- **Z reguły (pisane raz):** słownik `step-formulas.js` rozszerzony o `prościej`, `kiedyWolno`, `skąd` (jest `more`), `pytania: [[p, o]]`.
  Szablony z wiązaniami kroku (`Tu {f} = …`). Szablon z brakującym wiązaniem → pytanie pominięte (anty-cel).
- **Z pojęcia:** słownik pojęć `js/concepts.js` (nowy, jeden dla całej apki: ułamki, potęgi, granica, e, ln, pochodne…). W tekście
  `[[id|tekst]]` → pogrubione słowo z przypomnieniem.
- **Liczone („Pokaż na liczbach”):** dla kroku z `przed`/`po` i jedną zmienną silnik wstawia wartość próbną (np. n = 10; x z dziedziny)
  przez `numeric-eval.js` do zmienionego fragmentu przed i po. Pokazuje obie liczby i „wychodzi to samo”. Gdy liczby się nie
  zgadzają albo wyrażenie nie liczy się numerycznie — pytania nie ma (i to jest błąd do bramki testowej).
- Pytanie do AI własnymi słowami: poza zakresem (online, później).

### 6.6 Sprawdzenie (na końcu)
Dostawca na typ zadania: granica ciągu — tabela n = 10, 100, 1000, 10 000 i wykres 1…60 z linią wyniku (dotyk pokazuje wartość);
granica funkcji — wartości przy x → a z obu stron; równanie — podstawienie rozwiązań (silnik już to robi); całka — pochodna wyniku.
Brak dostawcy → brak karty (nie zmyślamy).

### 6.7 Prezentacja (według makiety 3)
- Wyświetlacz kalkulatora bez zmian zachowania „=” (spec 2026-11-29); „Kroki ›” otwiera tę samą szufladę co dziś.
- Góra szuflady: tytuł, karty sposobów w poziomym przewijaniu (nazwa, rodzaj, liczba kroków), kolejność: polecany → najkrótszy → reszta;
  pod spodem opis sposobu, przełącznik Lista / Odtwarzacz, plan (klik przewija do etapu).
- Krok: numer i etap, „co”, wzór (`po`), łącza pogrubione: „Pokaż przejście” (przed → po w miejscu, ~350 ms, ruch tylko
  opacity/transform), „Pokaż, jak (n)”; fiolet = zmiana (klik = „Pokaż, jak”), niebieski = reguła (klik = karta wyskakująca pod wzorem);
  „dlaczego” z pojęciami; żółty „częsty błąd”; „Dopytaj” jako rządek pytań, odpowiedź dopisywana jak wiadomość.
- Rozwidlenie: rządek „X policzysz na dwa sposoby” z wariantami; wybór podmienia kroki poniżej, rządek zostaje pod palcem
  (zgodnie z ustaleniem z v1.07.01–02).
- Koniec: Wynik → Sprawdzenie → Ściąga → Zapis na kolokwium.
- Odtwarzacz: kropki, ‹ ›, „Dalej (k z n)”, przeciąganie palcem, strzałki klawiatury; przy wejściu na krok gra „przejście”.
- Przybliżenie wyrażeń z e/π: przytrzymanie lub stuknięcie wzoru wyniku pokazuje dymek „≈ 54,598”.
- Dostępność: łącza i fragmenty to przyciski z `aria-expanded`; wzór ma wersję tekstową dla czytnika; fokus wraca na miejsce po
  zamknięciu karty; kolor nigdy nie jest jedyną informacją (pogrubienie + łącze).
- Zapamiętane: ostatni widok (lista/odtwarzacz) w nowym ustawieniu (domyślnie lista; nowe pole, więc bez migracji); „Wszystkie szczegóły” zostaje jako jedno miejsce rozwijania wszystkiego.

### 6.8 Bramki (testy)
- `test/solution-model.js`: walidator na wszystkich przykładach; każdy krok-przekształcenie ma regułę (zastępuje `step-coverage`).
- Wyniki sposobów równe sobie i liczeniu numerycznemu; kolejność sposobów według zasady.
- SymPy (`npm run check:steps`) czyta model (drzewa → LaTeX), bez wyrażeń regularnych na znacznikach; sprawdza też podkroki
  i warianty rozwidleń.
- „Dopytaj”: każda reguła ma `prościej`; „na liczbach” zgodne dla każdego kroku z „=”; żaden szablon nie zostawia `{…}`.
- Parytet adaptera (6.4) do czasu jego usunięcia.
- e2e (Playwright): ścieżka z makiety 3 — „=”, „Kroki ›”, karta sposobu, rozwidlenie, przejście, „Pokaż, jak”, karta reguły,
  pojęcie, Dopytaj, odtwarzacz, sprawdzenie; plus istniejące e2e kroków przepisane na nowy widok.
- **Ochrona reszty:** `test/baseline.js`, `test/results-unchanged.js`, `test/smoke-node.js` i całe `npm test` bez zmian oczekiwań;
  zmiany w `app.js` ograniczone do wycięcia starego renderera i wpięcia `openStepsView(solution)`.

## 7. Etapy
- **E0 Fundament:** model, budowniczy, walidator, słownik pojęć, adapter + parytet. Bez zmian na ekranie.
- **E1 Nowy ekran** dla wszystkich zadań przez adapter (makieta 3 w apce), nowa kolejność sposobów (to zmiana kodu, nie ustawienia — bez migracji),
  „na liczbach” liczone, sprawdzenie dla granic ciągów i równań, odtwarzacz, przybliżenie e/π na przytrzymanie. Stary renderer usunięty.
- **E2 Granice natywnie:** wtyczki sposobów (1^∞: dorabianie jedynki, dwie granice z e, wzór skrócony, logarytm + de l'Hospital,
  logarytm + ln(1+t)/t; 0/0, ∞/∞, ∞ − ∞, 0·∞ z katalogu `sposoby-katalog-2026-12-02.md`), teksty reguł do Dopytaj. Decyzja o C.
- **E3 Równania i nierówności**, **E4 Pochodne i całki**, **E5 Reszta** (upraszczanie, rozkład, ułamki, układy).
- **E6 Sprzątanie:** usunięcie adaptera i znaczników ⟦⦃⟪↳, `step-focus.js`, dawnych bramek na napisach.
Każdy etap = osobny plan, testy, wydanie.

## 8. Zostawione budującemu
Dokładne nazwy plików i funkcji (poza zasadą jednego miejsca), wewnętrzny kształt budowniczego, wybór wartości próbnych dla
„na liczbach” poza n = 10, szczegóły animacji w granicach z makiety 3, kolejność przenoszenia typów zadań wewnątrz etapu,
podział `app.js` przy wycinaniu renderera.

## 9. Ustalenia po recenzji budującego (moje decyzje, do sprawdzenia przez Mateusza)
1. **Adapter a drzewa:** stare kroki nie są parsowane do drzew. Adapter daje `Wyr { zapis }` i przenosi znaczniki na wspólne
   klasy wyglądu (fiolet, niebieski, „Pokaż, jak”, rozwidlenia) — wygląda i klika się jak w makiecie 3. Ścieżki `gdzie`,
   „Pokaż przejście” i „na liczbach” mają tylko kroki, gdzie da się to zrobić pewnie (natywne; w adapterze tylko gdy `przed` i `po`
   parsują się bez błędu). Kroku się nie wyrzuca: gorzej z łączem niż bez kroku.
2. **Rodzaj i „polecany” dla starych sposobów:** mała tabela w adapterze po nazwie sposobu; nieznany = `inne`. Propozycja
   polecanych: 1^∞ — dorabianie jedynki; 0/0 — rozkład / sprzężenie; ∞/∞ — wyłączenie najwyższej potęgi; ∞ − ∞ — sprzężenie;
   równanie kwadratowe — delta. De l'Hospital i wzór skrócony: `studia`, ale nie polecane (wymagają dodatkowego twierdzenia).
3. **Bramki w E1:** „Dopytaj”, „na liczbach” i reguły dla kroków z adaptera — raport (ostrzeżenie z liczbą braków), czerwone tylko dla
   sposobów natywnych. Liczba braków w raporcie może tylko maleć (zapisany próg).
4. **Stare testy:** testy silników (napisy, `step-why`, `step-details`, `step-coverage`) zostają zielone przez E1, bo silniki się nie
   zmieniają; znikają razem z danym napisem w E2–E6. Testy e2e kroków przepisane na nowy widok w tym samym wydaniu co E1.
5. **SymPy:** `dump.js` czyta model i zamienia każdy `Wyr` (drzewo albo zapis) na LaTeX w Node; `check.py` bez zmian interfejsu
   (linie LaTeX). Sprawdzane są wszystkie sposoby i wszystkie warianty rozwidleń.
6. **Parytet adaptera:** dla każdego sposobu i każdego wariantu: ta sama liczba kroków, wynik i reguły co stary widok.
7. **Słownik reguł:** w E0 tylko schemat nowych pól (`prościej`, `kiedyWolno`, `skąd`, `pytania`, wszystkie opcjonalne) i walidator;
   teksty dopisywane dział po dziale od E2 (granice najpierw).
