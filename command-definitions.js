// @ts-check
(function() {
    'use strict';

    /*
       This file documents commands for the help drawer only.
       The parser in app.js stays authoritative: it still accepts many more aliases
       than are listed here (np. widok=/fov= dla kamery, kolo= dla okręgu, kątXY=,
       hfov=, wys=, tilt= …). Ściąga celowo pokazuje JEDNĄ kanoniczną nazwę po polsku
       i jedną po angielsku na każdy koncept — reszta synonimów działa, ale nie zaśmieca
       ściągi. Keep this file human-editable.

       WZORZEC (jak w zaawansowanych kalkulatorach — HP 48G, TI-Nspire):
       - syntax = zapis symboliczny (x=L/N, punkt=x;y) — to widzi user
       - command = szablon z {PLACEHOLDER} — po kliknięciu wstawiane są HELP_DEFAULTS
       - yields = co kalkulator policzy (wzór lub typ wyniku) — wyświetlane jako → …
       - sekcja „Przykłady" na końcu = jedyne miejsce z konkretnymi liczbami
    */

    var RESERVED = { PIPE: 1, SERIES: 1, MODE: 1 };

    window.HELP_DEFAULTS = {
        /* engineering */
        L: 120, Ly: 200, N: 4, Ny: 5,
        S: 20, S1: 20, S2: 30,
        A0: 0, Af: 120,
        A: 10, B: 20,
        O: 50, P: 8, D: 30, T: 'otwory',
        L2: 120, N2: 6,
        /* graph — współrzędne i wymiary */
        Xp: 150, Yp: 200, Xc: 10, Yc: 8, Xd: '-1,5', Yd: 10,
        W: 400, H: 300, R: 100,
        Ns: 6, dx: 100, dy: 100,
        Ox: 50, Oy: 50,
        K: 110, V: 55, Zr: 15, Hz: 4,
        Az: 135, Kd: 90, Tlt: 30,
        F: 50, Mw: 36, Mh: 24,
        D1: 5, D2: 10, D3: 15,
        a: 3, b: 4,
        /* notatnik — przykłady klikalne */
        stawka: 50, nocleg: 3, cena: 180,
        paliwo: '5,60', km: 100, mnoznik: 2.5,
        /* kalkulator Standard */
        Ca: 5, Cb: 3, Cc: 2, pow: 10, sqrtN: 144, deg: 30,
        pct: 20, base: 150, pctAdd: 10, addBase: 150, pctOf: 6,
        pctOff: 20, offBase: 150, pctMarkup: 15, markupBase: 200,
        pctTip: 15, tipBase: 42,
        partA: 25, partB: 200, diffA: 30, diffB: 90,
        fracPct: '8,5', partVal: 20, targetPct: 100, halfPct: 50,
        partCur: 80, net: 1000, gross: 1230, vatCustom: 8, grossRm: 1560,
        income: 90000, jointIncome: 200000, revenue: 100000, ryczRate: 12, salary: 7000, salaryNet: 5000,
        lenVal: 120, lenUnit: 'cm', mixA: 5, mixB: 200,
        kgA: 2, gB: 300, timeMin: 90, tempC: 20,
        distKm: 300, fuel: 7, fuelPrice: '6,50',
        plnAmt: 12, eurAmt: 20, usdAmt: 50,
        offsetDays: 2, offsetWeeks: 3, offsetHours: 20, offsetDur: 3,
        qtyK: 10, multK: 4.5,
    };

    window.fillHelpDefaults = function(s) {
        if (!s || s.indexOf('{') === -1) return s;
        return s.replace(/\{([A-Za-z0-9_]+)\}/g, function(_, key) {
            if (RESERVED[key]) return '{' + key + '}';
            var val = window.HELP_DEFAULTS[key];
            return val !== undefined ? String(val) : '{' + key + '}';
        });
    };

    window.MATM0_COMMAND_DEFINITIONS = {
        calculator: [
            {
                langNote: 'Każda komenda: <strong>PL</strong> · <strong>EN</strong>. <code>→</code> pokazuje, <strong>co kalkulator policzy</strong> (wzór lub typ wyniku). Klik wstawia wersję PL.',
            },
            {
                title: 'Legenda symboli', legend: true,
                items: [
                    { syntax: 'a, b, c — operandy', description: 'dowolne liczby w działaniu.' },
                    { syntax: 'P — procent (%)', description: 'wartość procentowa (np. 20% z bazy B).' },
                    { syntax: 'B — baza', description: 'kwota lub wielkość, od której liczysz procent.' },
                    { syntax: 'n — wykładnik', description: 'potęga: a^n.' },
                    { syntax: 'N — pod pierwiastkiem', description: 'sqrt(N), pierwiastek z N.' },
                ],
            },
            {
                title: 'Podstawy', group: 'Podstawy', keywords: 'działania, potęga, pierwiastek, sinus, trygonometria, logarytm, silnia, modulo',
                items: [
                    { syntax: '(a+b)*c', featured: true, command: '({Ca}+{Cb})*{Cc}', yields: '(a+b)×c', description: 'nawiasy, kolejność działań' },
                    { syntax: 'a^n', command: '2^{pow}', yields: 'aⁿ', description: 'potęgowanie' },
                    { syntax: 'a do potęgi n', syntaxAlt: 'a to the power n', command: '2 do potegi {pow}', yields: 'aⁿ', description: 'potęga słownie' },
                    { syntax: 'sqrt(N)', command: 'sqrt({sqrtN})', yields: '√N', description: 'pierwiastek kwadratowy' },
                    { syntax: 'pierwiastek z N', syntaxAlt: 'square root of N', featured: true, command: 'pierwiastek z {sqrtN}', yields: '√N', description: 'pierwiastek słownie' },
                    { syntax: 'sin(P)', syntaxAlt: ['cos(60)', 'tg(45)'], featured: true, command: 'sin({deg})', yields: 'sin(P°)', description: 'trygonometria — domyślnie w stopniach' },
                    { syntax: 'sin(pi/4)', syntaxAlt: 'sin(1 rad)', command: 'sin(pi/4)', yields: 'sin(kąt w rad)', description: 'radiany: z π albo z dopiskiem rad' },
                    { syntax: 'sin(P deg)', syntaxAlt: 'sin(P°)', command: 'sin({deg} deg)', yields: 'sin(P°)', description: 'kąt w stopniach w nawiasie' },
                    { syntax: 'sind(P)', syntaxAlt: ['cosd(60)'], command: 'sind({deg})', yields: 'sin(P°)', description: 'warianty stopniowe (tand, asind…)' },
                    { syntax: 'asin(x)', syntaxAlt: ['acos(0)', 'atan(1)'], command: 'asin(0.5)', yields: 'kąt w stopniach', description: 'odwrotna trygonometria (wynik w °)' },
                    { syntax: 'tg(x)', syntaxAlt: ['ctg(x)', 'arctg(1)', 'arcsin(1)'], command: 'tg(pi/4)', yields: '1', description: 'polskie nazwy: tg, ctg, arcsin, arccos, arctg' },
                    { syntax: 'sin²(x)', syntaxAlt: 'sin^2(x)', command: 'sin^2(pi/2)+cos^2(pi/2)', yields: '1', description: 'potęga funkcji' },
                    { syntax: '|x|', syntaxAlt: 'abs(x)', command: '|2-5|*2', yields: '6', description: 'wartość bezwzględna' },
                    { syntax: 'n!', command: '3!+1', yields: '7', description: 'silnia liczby naturalnej' },
                    { syntax: 'log_2(x)', syntaxAlt: 'log_3(81)', command: 'log_2(8)', yields: '3', description: 'logarytm o podstawie' },
                    { syntax: 'a mod b', command: '-7 mod 3', yields: '2', description: 'reszta z dzielenia — zawsze ≥ 0' },
                    { syntax: 'sinh(1)', syntaxAlt: ['cosh(0)', 'tanh(1)', 'cot(45)', 'csc(90)'], command: 'sinh(1)', yields: 'funkcja hiperboliczna / cot / csc', description: 'rozszerzona trygonometria' },
                ],
            },
            {
                title: 'Wygodne pisanie', group: 'Podstawy',
                items: [
                    { prose: 'Kalkulator wybacza zapis „jak na kartce”: końcowe <code>=</code>, urwany operator w trakcie pisania i niedomknięty nawias.' },
                    { syntax: 'a + b =', command: '2 + 2 =', yields: 'wynik (końcowe = jest pomijane)', description: 'jak na kartce' },
                    { syntax: '((a+b', command: '((2+3', yields: 'wynik (nawiasy domykają się same)', description: 'niedomknięty nawias' },
                    { prose: 'Gdy wyrażenia nie da się policzyć, w polu wyniku jest <code>—</code> (nie <code>0</code>), a pod spodem podpowiedź, <strong>czego</strong> kalkulator nie zrozumiał.' },
                ],
            },
            {
                title: 'Procenty', group: 'Procenty i pieniądze', keywords: 'procent, rabat, zniżka, promocja, marża, odsetki, napiwek',
                intro: 'Cztery kierunki: <strong>% z kwoty</strong> (<code>P% z B</code>), <strong>% z %</strong> (<code>P% z Q%</code>), <strong>jaki % to A z B</strong> (<code>ile % stanowi…</code>), <strong>znasz ułamek → szukasz reszty</strong> (<code>P% to A, ile 100%</code>). Szukaj linii <code>→</code> — tam widać typ wyniku.',
                items: [
                    { syntax: 'P% z B', syntaxAlt: 'P% of B', featured: true, command: '{pct}% z {base}', yields: 'P% × B', description: 'też słowo: procent' },
                    { syntax: 'P% od B', command: '12% od 90000', yields: 'P% × B', description: 'to samo co „z” — np. podatek, odsetki od kwoty' },
                    { syntax: 'P% z B jednostka', syntaxAlt: 'P% of B unit', command: '20% z 5 km', yields: 'P% × B (z jednostką)', description: 'procent z wielkości — jednostka zostaje w wyniku' },
                    { syntax: 'P% z Q%', syntaxAlt: 'P% of Q%', command: '{pct}% z {pctOf}%', yields: 'P% × Q% ÷ 100', description: 'procent z procenta (składany %)' },
                    { syntax: 'B + P%', command: '{addBase} + {pctAdd}%', yields: 'B + (P% × B)', description: 'dolicza procent do bazy' },
                    { syntax: 'a*b + P%', command: '3*160 + 12%', yields: 'wynik działania + (P% × wynik)', description: 'procent od całego wyrażenia' },
                    { syntax: 'P% rabatu na B', syntaxAlt: 'P% off B', command: '{pctOff}% rabatu na {offBase}', yields: 'B − (P% × B)', description: 'cena po rabacie' },
                    { syntax: 'P% narzutu na B', syntaxAlt: 'P% markup on B', command: '{pctMarkup}% narzutu na {markupBase}', yields: 'B + (P% × B)', description: 'cena po narzucie' },
                    { syntax: 'dodaj P% do B', syntaxAlt: 'add P% to B', command: 'dodaj {pctMarkup}% do {markupBase}', yields: 'B + (P% × B)', description: 'to samo, słownie' },
                    { syntax: 'P% napiwek na B', syntaxAlt: 'P% tip on B', command: '{pctTip}% napiwek na {tipBase}', yields: 'B + (P% × B)', description: 'rachunek z napiwkiem' },
                    { syntax: 'P% rabatu od B na N', syntaxAlt: 'P% off B split N', command: '25% off 60 split 3', yields: '(B − P% × B) ÷ N', description: 'rabat i podział rachunku naraz' },
                    { syntax: 'P% mniej od B', syntaxAlt: 'P% decrease from B', command: '15% mniej od 813', yields: 'B − (P% × B)', description: 'zawsze odejmuje; „więcej” zawsze dodaje' },
                    { syntax: 'ile % stanowi A z B', syntaxAlt: 'what percent is A of B', command: 'ile % stanowi {partA} z {partB}', yields: 'A ÷ B × 100%', description: 'jaki procent A stanowi z B' },
                    { syntax: 'A z B to ile %', syntaxAlt: 'A of B is what percent', command: '{partA} z {partB} to ile %', yields: 'A ÷ B × 100%', description: 'to samo, inna kolejność słów' },
                    { syntax: 'A z B ile to %', syntaxAlt: 'A of B is what percent', command: '5,99 z 9,99 ile to procent', yields: 'A ÷ B × 100%', description: 'alias: „ile to procent" zamiast „ile procent"' },
                    { syntax: 'różnica % między A a B', syntaxAlt: 'percent difference between A and B', command: 'różnica % między {diffA} a {diffB}', yields: '|B−A| ÷ min(A,B) × 100%', description: 'wzrost lub spadek w %' },
                    { syntax: 'z A na B to ile %', syntaxAlt: 'from A to B is what percent', command: 'z 8 na 5 to ile %', yields: '(B−A) ÷ A × 100%', description: 'zmiana względem punktu startowego' },
                    { syntax: 'ile % dnia', syntaxAlt: 'day percentage', command: 'ile % dnia', yields: '% doby, która już minęła', description: 'zależy od aktualnej godziny' },
                    { syntax: 'ile % roku minęło', syntaxAlt: 'year percentage', command: 'ile % roku minęło', yields: '% roku kalendarzowego do teraz', description: 'od 1 stycznia' },
                    { prose: '<strong>Znasz tylko ułamek</strong> (np. P% = A) — szukasz <em>całości</em> albo <em>innego procentu</em> tej samej bazy:' },
                    { syntax: 'P%=A', syntaxAlt: 'P%=A', command: '{fracPct}%={partVal}', yields: '100% = A ÷ P × 100', description: 'skrót; bez celu = całość (100%)' },
                    { syntax: 'A to P%', syntaxAlt: 'A is P%', command: '{partVal}pln to {fracPct}%', yields: '100% = A ÷ P × 100', description: 'A jest P% czegoś — liczy całość' },
                    { syntax: 'P% to A, ile 100%', syntaxAlt: 'A is P% of what', command: '{fracPct}% to {partVal}, ile 100%', yields: '100% = A ÷ P × 100', description: 'to samo, słownie (PL)' },
                    { syntax: 'A to P% z czego', syntaxAlt: 'A is P% of what', command: '{partVal} to {fracPct}% z czego', yields: '100% = A ÷ P × 100', description: 'odwrotna kolejność słów (PL)' },
                    { syntax: 'P% to A, ile T%', syntaxAlt: 'what is T% if P% is A', command: '{fracPct}% to {partVal}, ile {halfPct}%', yields: 'T% = A ÷ P × T', description: 'dowolny cel procentowy (np. połowa)' },
                    { syntax: 'P%=A;T%', syntaxAlt: 'P%=A;T%', command: '{fracPct}%={partVal};{halfPct}%', yields: 'T% = A ÷ P × T', description: 'skrót z celem po średniku' },
                    { syntax: 'P% to A waluta', syntaxAlt: 'A currency is P% of what', command: '{fracPct}% to {partCur}pln', yields: '100% w walucie = A ÷ P × 100', description: 'z zaokrągleniem do 2 miejsc' },
                ],
            },
            {
                title: 'Finanse — VAT (domyślnie 23%, własna stawka z % na końcu)', group: 'Procenty i pieniądze', keywords: 'podatek, faktura, cena',
                items: [
                    { syntax: 'brutto B', syntaxAlt: 'gross B', featured: true, command: 'brutto {net}', yields: 'B × 1,23 (netto → brutto)', description: 'B = kwota netto; chip „To pensja?” liczy jako wypłatę' },
                    { syntax: 'netto B', syntaxAlt: 'net B', command: 'netto {gross}', yields: 'B ÷ 1,23 (brutto → netto)', description: 'B = kwota brutto; chip „To pensja?” liczy na rękę' },
                    { syntax: 'brutto B P%', syntaxAlt: 'gross B P%', command: 'brutto {net} {vatCustom}%', yields: 'B × (1 + P/100)', description: 'własna stawka VAT' },
                    { syntax: 'netto B P%', syntaxAlt: 'net B P%', command: 'netto {gross} {vatCustom}%', yields: 'B ÷ (1 + P/100)', description: 'brutto → netto przy stawce P' },
                    { syntax: 'B - vat', syntaxAlt: 'B - tax', command: '{grossRm} - vat', yields: 'B ÷ 1,23', description: 'usuń VAT 23% z brutta' },
                    { syntax: 'B + vat', syntaxAlt: 'B + tax', command: '{net} + vat', yields: 'B × 1,23', description: 'dodaj VAT 23% do netta' },
                    { syntax: 'B - vat P%', syntaxAlt: 'B - tax P%', command: '{grossRm} - vat {vatCustom}%', yields: 'B ÷ (1 + P/100)', description: 'usuń VAT o stawce P' },
                    { syntax: 'vat od B', syntaxAlt: 'tax on B', command: 'vat od {net}', yields: 'B × 0,23 (sama kwota VAT)', description: 'tylko podatek, nie brutto' },
                    { syntax: 'vat P% od B', syntaxAlt: 'tax P% on B', command: 'vat {vatCustom}% od {net}', yields: 'B × P/100', description: 'kwota VAT przy stawce P' },
                    { syntax: 'P% vat w B', syntaxAlt: 'P% vat in B', command: '23% vat w 123', yields: 'B − B ÷ (1 + P/100)', description: 'ile VAT siedzi w kwocie brutto' },
                    { prose: '<strong>Kolejność stawki dowolna:</strong> <code>B + vat P%</code> i <code>B + P% vat</code> liczą to samo (tak samo z <code>−</code> i z <code>tax</code>).' },
                    { prose: '„minus VAT" to <strong>÷1,23</strong> (nie −23%) — bo VAT liczy się od netta. Samo słowo <code>vat</code> (bez <code>+</code>/<code>−</code> albo „od") nic nie policzy.' },
                ],
            },
            {
                title: 'Podatki — PIT i pensja (parametry 2026)', group: 'Procenty i pieniądze', keywords: 'wynagrodzenie, na rękę, wypłata, płaca, podatek dochodowy, zus',
                intro: 'Szybki szacunek, nie zastępuje deklaracji. Kwoty zaokrąglane do pełnych złotych jak w Ordynacji podatkowej (składki ZUS — do grosza). Pełne rozliczenie krok po kroku: szablon <strong>PIT</strong> w notatniku.',
                items: [
                    { syntax: 'pit D', command: 'pit {income}', yields: '12% × D − 3 600 (do 120 000), nadwyżka 32%', description: 'D = roczny DOCHÓD (przychód − koszty − ZUS); też: podatek od D, pit skala D' },
                    { syntax: 'pit wspólnie D', command: 'pit wspólnie {jointIncome}', yields: '2 × podatek(D ÷ 2)', description: 'z małżonkiem — D = suma dochodów obojga' },
                    { syntax: 'pit liniowy D', command: 'pit liniowy {income}', yields: '19% × D', description: 'podatek liniowy (bez kwoty wolnej)' },
                    { syntax: 'ryczałt P% od B', command: 'ryczałt {ryczRate}% od {revenue}', yields: 'P% × B', description: 'B = PRZYCHÓD; stawka zależy od branży (2–17%)' },
                    { syntax: 'podatek P% od B', command: 'podatek 19% od {revenue}', yields: 'P% × B', description: 'dowolna stawka' },
                    { syntax: 'pensja B', featured: true, command: 'pensja {salary}', yields: 'netto „na rękę” z brutto (miesięcznie)', description: 'umowa o pracę; też: uop B, B brutto na rękę' },
                    { syntax: 'pensja netto N', command: 'pensja netto {salaryNet}', yields: 'ile brutto daje N na rękę', description: 'też: ile brutto dla N na rękę' },
                    { syntax: 'pensja B do 26', command: 'pensja {salary} do 26', yields: 'netto bez zaliczki PIT', description: 'ulga dla młodych (limit 85 528 zł rocznie)' },
                    { prose: '<strong>Pensja zakłada standard:</strong> ZUS pracownika 13,71%, zdrowotna 9%, koszty 250 zł, złożony PIT-2 (−300 zł/mies.), pierwszy próg, bez PPK. Inaczej liczą: koszty 300 zł (dojazd), PPK, przekroczenie 120 000 zł w roku.' },
                ],
            },
            {
                title: 'Moje Stałe — własne nazwy (zakładka Moje Stałe)', group: 'Moje stałe', keywords: 'zmienna, własna wartość',
                items: [
                    { prose: 'Definiujesz w <strong>Moje Stałe</strong>, potem używasz nazwą wprost w działaniu (działają polskie znaki, np. <code>kwartał</code>).' },
                    { syntax: 'k × NAZWA', featured: true, command: '10 * DESKA', yields: 'k × wartość_stałej', description: 'podstawia zapisaną wartość (liczbę, % lub wyrażenie)' },
                    { prose: '<strong>Z jednostką:</strong> <code>cena</code> = <code>4,80 zł</code> → <code>cena * 12</code> = 57,6 zł (jednostka zostaje); <code>dł</code> = <code>120 cm</code> → <code>dł na m</code> = 1,2 m.' },
                    { prose: '<strong>Własna jednostka:</strong> dodaj samą <code>j.m.</code> bez wartości (np. <code>os.</code>) — potem jedzie z liczbą i sumuje się z samą sobą: <code>3 os. + 2 os.</code> = 5 os.' },
                    { prose: '<strong>Bezwymiarowa vs wymiarowa</strong> (checkbox przy dodawaniu): bezwymiarowa nie kłóci się z walutą — wygrywa „realna" jednostka: <code>3 os. × 180 zł</code> = 540 zł. Wymiarowa blokuje mieszanie (jak <code>kg</code> + <code>zł</code>).' },
                    { prose: '<strong>Operacja</strong> — wartość zaczyna się od operatora (<code>× ÷ * / + ^</code>): <code>marża</code> = <code>×5+2</code> → <code>100 marża</code> = 502.' },
                    { prose: '<strong>Funkcja</strong> — gdy wartość stałej zawiera <code>x</code>, stała staje się wzorem. <code>stała(k)</code> w nawiasach (najpewniejsze); <code>stała k</code> lub <code>k stała</code> krótko. Operand z obu stron (<code>5 stała 3</code>) celowo nie liczy — użyj nawiasów.' },
                ],
            },
            {
                title: 'Równania i algebra — krok po kroku', group: 'Równania', keywords: 'matematyka, niewiadoma, funkcja, pochodna, całka, granica, nierówność, układ, szkoła, ciąg, sigma, kombinatoryka, newton, permutacje, wariacje, indeks, abs',
                items: [
                    { prose: 'Wynik ma przycisk <code>Kroki</code>, który otwiera całe rozwiązanie; <code>=</code> wstawia wynik do pola, żeby liczyć dalej; przytrzymane i puszczone <code>=</code> od razu otwiera kroki (w Ustawieniach można to ustawić na stałe). Liczy dokładnie, na ułamkach.' },
                    { syntax: 'rozwiąż równanie', syntaxAlt: 'solve equation', command: 'rozwiąż 3(x - 2) = x + 4', yields: 'x = 5', description: 'liniowe; samo równanie też działa' },
                    { syntax: 'rozwiąż kwadratowe', syntaxAlt: 'solve quadratic', featured: true, command: 'rozwiąż x^2 - 5x + 6 = 0', yields: 'x₁ = 2, x₂ = 3', description: 'przez wyróżnik Δ' },
                    { syntax: 'rozwiąż wielomian', command: 'rozwiąż x^3 - 6x^2 + 11x - 6 = 0', yields: 'x₁ = 1, x₂ = 2, x₃ = 3', description: 'gdy ma pierwiastek wymierny' },
                    { syntax: 'rozwiąż równanie wymierne', syntaxAlt: 'solve rational equation', command: 'rozwiąż (x + 1)/(x - 2) = 3', yields: 'x = 7/2', description: 'dziedzina, mnożenie przez mianownik, odrzucanie' },
                    { syntax: 'rozwiąż wykładnicze', syntaxAlt: 'solve exponential', command: 'rozwiąż 4^x = 2^(x+3)', yields: 'x = 3', description: 'wspólna podstawa albo logarytm' },
                    { syntax: 'rozwiąż logarytmiczne', syntaxAlt: 'solve logarithmic', command: 'rozwiąż log_3(2x-1) = 2', yields: 'x = 5', description: 'dziedzina i definicja logarytmu' },
                    { syntax: 'rozwiąż z wartością bezwzględną', syntaxAlt: 'solve absolute value', command: 'rozwiąż |x - 2| < 3', yields: 'x ∈ (−1, 5)', description: 'równania i nierówności z |…| lub abs(…)' },
                    { syntax: 'rozwiąż z pierwiastkiem', syntaxAlt: 'solve radical', command: 'rozwiąż √(x + 3) = x - 3', yields: 'x = 6', description: 'kwadrat obu stron i odrzucenie fałszywych rozwiązań' },
                    { syntax: 'rozwiąż trygonometryczne', syntaxAlt: 'solve trigonometric', command: 'rozwiąż sin(x) = 1/2', yields: 'x = π/6 + 2kπ lub x = 5π/6 + 2kπ, k ∈ ℤ', description: 'sin, cos, tg z wartością z tablicy; też sin(2x)' },
                    { syntax: 'trygonometryczne z liczbą obok', syntaxAlt: 'linear trigonometric', command: 'rozwiąż 2sin(x) - 1 = 0', yields: 'x = π/6 + 2kπ lub x = 5π/6 + 2kπ, k ∈ ℤ', description: 'liczby na prawo, dzielenie, potem kąt z tablicy' },
                    { syntax: 'sin x = cos x', syntaxAlt: 'sin x = cos x', command: 'rozwiąż sin(x) = cos(x)', yields: 'x = π/4 + kπ, k ∈ ℤ', description: 'dzielenie przez cos x i tangens' },
                    { syntax: 'okres funkcji', syntaxAlt: 'period', command: 'okres sin(2x)+cos(3x)', yields: 'T = 2π', description: 'okres sin, cos, tg, ctg z ax + b; suma: NWW okresów' },
                    { syntax: 'uprość tożsamość trygonometryczną', syntaxAlt: 'simplify trig identity', command: 'uprość sin(2x)/cos(x)', yields: '2sin(x)', description: 'jedynka trygonometryczna, tg = sin/cos, sin 2x = 2 sin x cos x' },
                    { syntax: 'równe sinusy (cosinusy)', syntaxAlt: 'sin a = sin b', command: 'rozwiąż sin(2x) = sin(x)', yields: 'x = 2kπ lub x = π/3 + 2kπ/3, k ∈ ℤ', description: 'kąty równe albo dopełniające się do π; też cos(3x) = cos(x)' },
                    { syntax: 'kroki procent', syntaxAlt: 'percent steps', command: 'kroki 20% z 150', yields: '30', description: 'też kroki 150 + 20%, kroki ile procent 30 z 120' },
                    { syntax: 'nwd(a, b)', syntaxAlt: 'gcd(a, b)', command: 'nwd(12, 18)', yields: '6', description: 'przez rozkład na czynniki pierwsze; też nww(4, 6) = 12' },
                    { syntax: 'wierzchołek paraboli', syntaxAlt: 'vertex', command: 'wierzchołek x^2 - 4x + 3', yields: 'W = (2, −1)', description: 'p, q i postać kanoniczna' },
                    { syntax: 'rozwiąż układ równań', syntaxAlt: 'solve system', command: 'rozwiąż x + y = 5, x - y = 1', yields: 'x = 3, y = 2', description: 'sposoby: podstawianie, przeciwne współczynniki, wyznaczniki; równania rozdziela przecinek ze spacją albo średnik' },
                    { syntax: 'układ trzech równań', syntaxAlt: 'solve 3×3 system', command: 'rozwiąż x + y + z = 6, 2x - y + z = 3, x + 2y - z = 2', yields: 'x = 1, y = 2, z = 3', description: 'metoda Gaussa: eliminacja zmiennych krok po kroku' },
                    { syntax: 'rozwiąż przez podstawienie t', syntaxAlt: 'substitution t', command: 'rozwiąż 4^x - 3*2^x + 2 = 0', yields: 'x₁ = 0, x₂ = 1', description: 't = 2ˣ (też t = sin x) — kwadratowe w t, potem powrót do x' },
                    { syntax: 'rozwiąż nierówność', syntaxAlt: 'solve inequality', command: 'rozwiąż x^2 - 5x + 6 >= 0', yields: 'x ∈ (−∞, 2⟩ ∪ ⟨3, +∞)', description: 'liniowe i kwadratowe; znaki < > <= >=' },
                    { syntax: 'rozwiąż nierówność wielomianową', syntaxAlt: 'solve polynomial inequality', command: 'rozwiąż (x - 1)(x - 2)(x + 3) > 0', yields: 'x ∈ (−3, 1) ∪ (2, +∞)', description: 'stopień 3 i wyżej: rozkład, miejsca zerowe i wężyk' },
                    { syntax: 'rozwiąż nierówność wymierną', syntaxAlt: 'solve rational inequality', command: 'rozwiąż (x - 1)/(x + 2) > 0', yields: 'x ∈ (−∞, −2) ∪ (1, +∞)', description: 'dziedzina, iloraz na iloczyn i wężyk' },
                    { syntax: 'uprość wyrażenie', syntaxAlt: ['rozwiń', 'simplify', 'expand'], command: 'uprość (x + 1)^2 + 2x', yields: 'x² + 4x + 1', description: 'nawiasy i wyrazy podobne' },
                    { syntax: 'rozłóż wyrażenie', syntaxAlt: 'factor', command: 'rozłóż x^2 - 5x + 6', yields: '(x − 2)(x − 3)', description: 'rozkład na czynniki' },
                    { syntax: 'kroki działanie', syntaxAlt: 'steps', command: 'kroki 1/2 + 1/3', yields: '5/6', description: 'kolejność działań i ułamki' },
                    { syntax: 'działanie krok po kroku', syntaxAlt: 'step by step', command: '2 * (3 + 4)^2 krok po kroku', yields: '98', description: 'to samo z dopiskiem na końcu' },
                    { syntax: 'pochodna funkcji', syntaxAlt: ['derivative of', 'd/dx'], featured: true, command: 'pochodna x^3 * sin(x)', yields: 'f′(x)', description: 'iloczyn, iloraz, funkcja złożona' },
                    { syntax: 'pochodna funkcji po t', command: 'pochodna a * t^2 po t', yields: 'f′(t) = 2at', description: 'inne litery to stałe' },
                    { syntax: 'całka funkcji', syntaxAlt: ['całka z …', 'integral of'], command: 'całka x * e^x', yields: 'x · e^x − e^x + C', description: 'podstawienie, przez części, ułamki proste' },
                    { syntax: 'całka funkcji od a do b', syntaxAlt: 'integral … from a to b', command: 'całka x^2 od 0 do 1', yields: '1/3', description: 'całka oznaczona' },
                    { syntax: 'granica … przy x → a', syntaxAlt: ['lim x→a …', 'limit … as x->a'], featured: true, command: 'granica (x^2-6x+8)/(3x^2-10x-8) przy x → 4', yields: '1/7', description: 'rozkład na czynniki, sprzężenie, de l\'Hospital' },
                    { syntax: 'granica ciągu', syntaxAlt: ['lim n→∞ …', 'n→inf'], command: 'lim n→∞ (n/(n+3))^(2n)', yields: '1/e⁶', description: 'najwyższa potęga, liczba e, [1^∞]' },
                    { syntax: 'wyrazy ciągu a_n = …', syntaxAlt: ['a_n = 2n + 1', 'sequence terms'], command: 'a_n = 2n + 1', yields: 'a₁ = 3, a₂ = 5, a₃ = 7, a₄ = 9, a₅ = 11', description: 'pierwsze 5 wyrazów i granica; też równania z a_1, x_1' },
                    { syntax: 'złota liczba φ', syntaxAlt: 'phi', command: 'φ^2 - φ', yields: '1', description: 'φ = (1 + √5)/2 ≈ 1,618; też phi, 2φ, φ²' },
                    { syntax: 'rozpoznaj ciąg z wyrazów', syntaxAlt: ['ciąg 2; 5; 8; 11', 'sequence 2, 5, 8, 11'], command: 'ciąg 2; 5; 8; 11', yields: 'aₙ = 3n − 1, kolejny: 14', description: 'arytmetyczny, geometryczny, kwadratowy, Fibonacciego (z φ), ułamki i liczby pierwsze' },
                    { syntax: 'monotoniczność ciągu', syntaxAlt: ['ograniczoność …', 'czy ciąg rośnie …'], command: 'monotoniczność (2n+5)/(3n+1)', yields: 'ciąg malejący, ograniczony', description: 'znak aₙ₊₁ − aₙ dla każdego n, granica i ograniczenia' },
                    { syntax: 'suma sigma Σ(k=a..b) …', syntaxAlt: ['sigma(k=1..5) k^2', 'Σ(k=1..n) k'], command: 'Σ(k=1..5) k^2', yields: '55', description: 'sumy skończone i wzory symbolowe dla k, k², k³' },
                    { syntax: 'kombinatoryka C(n; k)', syntaxAlt: ['5 po 2', 'binom(5; 2)', 'V(5; 2)', 'P(5)'], command: 'C(5; 2)', yields: '10', description: 'symbol Newtona, wariacje V(n; k) i permutacje P(n)' },
                    { syntax: 'granica w −∞', syntaxAlt: 'lim x→-∞ …', command: 'lim x→-∞ x/sqrt(3x^2+5)', yields: '−√3/3', description: '√(x²) = |x| = −x' },
                    { syntax: 'granica jednostronna', syntaxAlt: ['x→0+', 'x do 0 z lewej'], command: 'lim x→0+ 1/x', yields: '+∞', description: 'bez znaku: „granica nie istnieje”, gdy strony różne' },
                    { syntax: 'uprość pierwiastek', syntaxAlt: ['∛ ∜', 'cbrt(…)'], command: 'uprość √8', yields: '2√2', description: 'też 1/(√3 − 1) → (√3 + 1)/2' },
                ],
            },
            {
                title: 'Jednostki — konwersja', group: 'Jednostki', keywords: 'przelicz, zamień, konwersja, metry, cale',
                items: [
                    { prose: 'Konwersja: <code>na</code> / <code>do</code> / <code>in</code> / <code>to</code> — np. <code>a jedn. na jedn.</code>' },
                    { syntax: 'L jedn. na jedn.', syntaxAlt: 'L unit to unit', command: '{lenVal}{lenUnit} na mm', yields: 'L w docelowej jednostce', description: 'np. cm → mm' },
                    { syntax: 'a jedn. + b jedn.', command: '{mixA}m + {mixB}cm', yields: 'suma w jednostce roboczej', description: 'pierwsza wpisana jednostka wygrywa' },
                    { syntax: 'a ft + b in na cm', syntaxAlt: 'a ft + b in to cm', command: '10ft + 6in na cm', yields: 'suma w cm', description: 'stopy + cale → centymetry' },
                    { prose: 'Nazwa jednostki w wyniku: domyślnie <strong>jak wpisano</strong> (<code>2 kg na lb</code> → lb, <code>na funty</code> → funta). W Ustawieniach → <strong>Nazwy jednostek w wyniku</strong>: zawsze skróty (lb, ft, h) albo pełne polskie nazwy (funtów, stóp).' },
                ],
            },
            {
                title: 'Jednostki — przykłady', group: 'Jednostki',
                items: [
                    { syntax: 'L in na px przy PPI', syntaxAlt: 'L cal na px @ DPI', command: '2 in na px przy 96 ppi', yields: 'L × PPI pikseli', description: 'ekran lub druk' },
                    { syntax: 'a kg + b g', command: '{kgA} kg + {gB} g', yields: 'suma w kg (lub pierwszej jedn.)', description: 'mieszanie mas' },
                    { syntax: 'L stóp na m', syntaxAlt: '1 stopa', command: '5 stóp na m', yields: 'L w metrach + odmiana PL', description: 'symbole kg/km bez odmiany' },
                    { syntax: 'L m + P%', command: '19m + 47%', yields: 'L + (P% × L) w m', description: 'procent od bazy w tej samej jednostce' },
                    { syntax: 'T min na h', syntaxAlt: 'T min to h', command: '{timeMin} min na h', yields: 'T w godzinach (ułamek)', description: 'jawna konwersja' },
                    { syntax: 'T min', command: '145 min', yields: 'format czytelny (np. 2 h 25 min)', description: 'auto-dobór jednostek czasu' },
                    { syntax: 'T h', syntaxAlt: 'T godz', command: '1000h', yields: 'format czytelny (np. 5 tyg 6 dni 16 h)', description: 'auto-dobór dni + godzin' },
                    { syntax: 'T min na s', syntaxAlt: 'T min to s', command: '800min na s', yields: 'T × 60 sekund', description: 'surowa konwersja, nie format czytelny' },
                    { syntax: 'a h + b min', featured: true, command: '2 h + 30 min', yields: 'suma w formacie czytelnym', description: 'np. 2 h 30 min' },
                    { syntax: 'T C na F', syntaxAlt: 'T C to F', featured: true, command: '{tempC} C na F', yields: 'T°F = T°C × 9/5 + 32', description: 'temperatura' },
                    { syntax: 'a GB na MB', syntaxAlt: 'a GB to MB', command: '2 GB na MB', yields: 'a × 1000 MB', description: 'dane w SI (jak macOS/dyski)' },
                    { syntax: 'a GiB na MiB', syntaxAlt: 'a GiB to MiB', command: '1 GiB na MiB', yields: 'a × 1024 MiB', description: 'potęgi dwójki (IEC) — gdy chcesz 1024' },
                    { syntax: 'V km/h na m/s', syntaxAlt: 'V km/h to m/s', featured: true, command: '100 km/h na m/s', yields: 'V ÷ 3,6 m/s', description: 'prędkość' },
                ],
            },
            {
                title: 'Jednostki — mnożenie i dzielenie (wymiar wyniku)', group: 'Jednostki',
                items: [
                    { prose: 'Przy <code>×</code> i <code>÷</code> jednostka wyniku <strong>wynika z działania</strong>, a nie z pierwszej wpisanej: metr razy metr to metr kwadratowy, a metr na sekundę to prędkość.' },
                    { syntax: 'a m × b m', syntaxAlt: 'a m * b m', command: '5 km * 5 km', yields: 'a × b w jednostce kwadratowej', description: 'powierzchnia — wynik w km²' },
                    { syntax: 'L m ÷ T s', syntaxAlt: 'L m / T s', command: '10 m / 2 s', yields: 'L ÷ T jako prędkość', description: 'wynik w m/s' },
                    { syntax: 'V km/h × T h', command: '60 km/h * 2 h', yields: 'V × T jako droga', description: 'wynik w km' },
                    { syntax: 'D km ÷ T h', command: '100 km / 2 h', yields: 'D ÷ T jako prędkość', description: 'wynik w km/h' },
                    { syntax: 'm ÷ m', command: '10 km / 2 km', yields: 'goła liczba (jednostki się skracają)', description: 'iloraz tej samej jednostki nie ma jednostki' },
                    { syntax: 'zł ÷ zł', command: '100 zł / 20 zł', yields: 'goła liczba — ile razy więcej', description: 'działa też między walutami' },
                    { syntax: 'a kg ÷ b m^3', command: '6 kg / 2 m^3', yields: 'gęstość', description: 'wynik w kg/m³' },
                    { syntax: 'P kW × T h M min', command: '2 kW * 3 h 30 min', yields: 'zużycie energii (kWh / Wh)', description: 'moc × czas; też W, MW, hp, J, kJ, MJ, kcal' },
                    { syntax: 'E J ÷ T s', command: '1000 J / 2 s', yields: 'moc (W / kW)', description: 'też: 10 kWh na MJ, 7 kWh / 2 kW' },
                    { syntax: 'stawka × stawka', command: '(2 s / 1 frame) * (50 frame / 1 s)', yields: 'skracanie jednostek w ułamkach', description: 'działa też dla własnych nazw (frame, szt)' },
                    { syntax: 'wynik na jedn.', command: '10 m / 2 s na km/h', yields: 'wynik złożony w wybranej jednostce', description: 'konwersja po działaniu' },
                ],
            },
            {
                title: 'Czas roboczy', group: 'Daty i czas', keywords: 'praca, etat, urlop, święta',
                items: [
                    { prose: 'Model: tydzień <strong>pn–pt</strong>, dzień roboczy <strong>8 h</strong>, <strong>bez świąt</strong> — założenie jest dopisane do wyniku.' },
                    { syntax: 'T h w dniach roboczych', syntaxAlt: 'T h in workdays', command: '55h w dniach roboczych', yields: 'T ÷ 8 dni roboczych', description: 'ile dni pracy zajmie' },
                    { syntax: 'N dni robocze w godzinach', syntaxAlt: 'N workdays in hours', command: '3 dni robocze w godzinach', yields: 'N × 8 h', description: 'w drugą stronę' },
                    { syntax: 'dni robocze w RRRR', syntaxAlt: 'workdays in YYYY', command: 'dni robocze w 2026', yields: 'liczba dni pn–pt w roku', description: 'bez świąt' },
                    { syntax: 'godziny robocze w RRRR', syntaxAlt: 'workhours in YYYY', command: 'godziny robocze w 2026', yields: 'dni robocze × 8 h', description: 'bez świąt' },
                ],
            },
            {
                title: 'Skróty liczbowe i ułamki', group: 'Liczby', keywords: 'tysiąc, milion, ułamek, średnia, suma, zaokrąglij, podział',
                items: [
                    { syntax: 'aK', syntaxAlt: 'ak', command: '{qtyK}K * {multK}', yields: 'a × 1000 × mnożnik', description: 'K = tysiąc' },
                    { syntax: 'a tys', syntaxAlt: 'a k', command: '2.5 tys * 12', yields: 'a × 1000 × mnożnik', description: 'tysiące słownie' },
                    { syntax: 'a k waluta', syntaxAlt: ['1k usd', 'usd 1k'], featured: true, command: '2,5k zł', yields: 'a × 1000 w walucie', description: 'k + waluta, oba kierunki' },
                    { syntax: 'a mln', syntaxAlt: 'a million', command: '1.5 mln / 12', yields: 'a × 1 000 000 ÷ dzielnik', description: 'miliony' },
                    { syntax: 'połowa B', syntaxAlt: 'half of B', command: 'połowa 300', yields: 'B ÷ 2', description: 'połowa bazy' },
                    { syntax: 'trzecia B', syntaxAlt: 'a third of B', command: 'trzecia 120', yields: 'B ÷ 3', description: 'jedna trzecia' },
                    { syntax: 'podziel A na N', syntaxAlt: 'split A by N', featured: true, command: 'podziel 250 zł na 4', yields: 'A ÷ N', description: 'też: „250 zł na 4 osoby”' },
                    { syntax: 'proporcja a do b', syntaxAlt: 'ratio of a to b', command: 'proporcja 3 do 5', yields: 'a ÷ b', description: 'stosunek a:b' },
                    { syntax: 'średnia z a b c', syntaxAlt: 'average of a b c', featured: true, command: 'średnia z 10 15 20 35 40', yields: '(a+b+c+…) ÷ n', description: 'średnia arytmetyczna listy liczb („z” opcjonalne)' },
                    { syntax: 'suma z a b c', syntaxAlt: 'sum of a b c', command: 'suma z 10 15 20', yields: 'a+b+c+…', description: 'suma listy liczb („z” opcjonalne)' },
                    { syntax: 'min / max z a b c', syntaxAlt: 'min / max of a b c', command: 'max z 10 15 20', yields: 'najmniejsza / największa wartość', description: 'skrajna wartość z listy liczb' },
                    { syntax: 'mediana z a b c', syntaxAlt: 'median of a b c', command: 'mediana z 10 15 20 35', yields: 'środkowa wartość po sortowaniu', description: 'dla parzystej listy — średnia dwóch środkowych' },
                    { syntax: 'max(a; b; c)', syntaxAlt: ['sum(a, b, c)', 'min', 'średnia'], command: 'max(2 h 30 min; 200 min)', yields: 'funkcja na liście, też z jednostkami', description: 'argumenty: średnik albo przecinek ze spacją' },
                    { syntax: 'round(a; n)', syntaxAlt: 'round(a, n)', command: 'round(23,456; 1)', yields: 'a zaokrąglone do n miejsc', description: 'bez n — do całości' },
                    { syntax: 'zaokrąglij a do setek', syntaxAlt: 'round a to hundreds', command: 'zaokrąglij 1234 do setek', yields: 'najbliższa wielokrotność kroku', description: 'też: do 2 miejsc, do dziesiątek, 1/3 do 2 miejsc' },
                    { syntax: 'a jako % z b do N miejsc', syntaxAlt: 'a as % on b to N dp', command: '1234 as % on 123 to 4 dp', yields: 'procent zaokrąglony do N miejsc', description: 'sufiks „do N miejsc” / „to N dp” działa na dowolnym wyniku' },
                    { syntax: 'a do najbliższej ćwiartki', syntaxAlt: 'a to nearest quarter', command: '3,3 do najbliższej ćwiartki', yields: 'a zaokrąglone do kroku', description: 'też: połówki, 5, 0,1' },
                    { syntax: 'a jako ułamek', syntaxAlt: 'a as improper', command: '1,75 jako ułamek', yields: 'ułamek zwykły (7/4)', description: '„jako liczba mieszana” → 1 3/4' },
                    { syntax: 'a na hex', syntaxAlt: ['a to binary', 'a in base 36'], command: '255 na hex', yields: 'zapis w innym systemie', description: 'hex, bin, oct, system 2–36; wejście 0xff, 0b1010' },
                ],
            },
            {
                title: 'Kolory i kontrast WCAG', group: 'Kolory', keywords: 'kolor, hex, rgb, hsl, oklch, cmyk, kontrast, wcag, mix, paleta',
                items: [
                    { prose: 'Konwersje (HEX, RGB, HSL, HSV, HWB, OKLCH, OKLab, Lab, LCH, CMYK), mieszanie, rozjaśnianie i sprawdzanie <strong>kontrastu WCAG 2.1</strong> z podglądem próbki pod wynikiem. W 100% offline.' },
                    { syntax: 'kolor na format', syntaxAlt: ['tomato as hex', '#12F999 as oklch'], featured: true, command: 'tomato as hex', yields: 'przeliczony kolor + paleta formatów', description: '148 nazw CSS, polskie kolory, #HEX, rgb(), hsl(), oklch()' },
                    { syntax: '#HEX na oklch', syntaxAlt: '#HEX na hsl / cmyk / rgb', featured: true, command: '#12F999 na oklch', yields: 'zapis w wybranej przestrzeni barw', description: 'też: rgb(18 249 153) → #12F999' },
                    { syntax: 'kontrast A B', syntaxAlt: 'contrast #fff on #12F999', featured: true, command: 'kontrast #fff #2563eb', yields: 'współczynnik kontrastu i poziom WCAG', description: 'AAA ≥ 7:1 · AA ≥ 4,5:1 · AA duży ≥ 3:1' },
                    { syntax: 'mix P% A B', syntaxAlt: 'zmieszaj A i B', command: 'mix 30% red blue', yields: 'mieszanka dwóch kolorów', description: 'bez procentu miesza 50/50' },
                    { syntax: 'przyciemnij / rozjaśnij kolor o P%', syntaxAlt: 'lighten / darken color by P%', command: 'przyciemnij #12F999 o 20%', yields: 'skorygowany kolor (domyślnie o 10%)', description: 'też: nasyć/odsyć, odwróć, dopełniający, tomato at 50%' },
                    { syntax: 'barwa / luminancja koloru', syntaxAlt: ['hue of #12F999', 'luminance of #fff'], command: 'hue of #12F999', yields: 'liczba składowej koloru', description: 'też: saturation, lightness, red, green, blue, alpha' },
                ],
            },
            {
                title: 'Duże liczby całkowite', group: 'Liczby', keywords: 'precyzja',
                items: [
                    { prose: 'Dodawanie, odejmowanie i mnożenie liczb całkowitych liczy się <strong>dokładnie</strong>, bez zaokrąglania — nawet bardzo długie.' },
                    { syntax: '99999999999999999 + 1', command: '99999999999999999+1', yields: 'dokładna suma (bez zaokrągleń)', description: 'precyzja całkowita' },
                    { syntax: '123456789012345678 × 1000', command: '123456789012345678*1000', yields: 'dokładny iloczyn', description: 'precyzja całkowita' },
                    { syntax: 'a^n', command: '2^64', yields: 'dokładna potęga (bez zaokrągleń)', description: '2^64 = 18 446 744 073 709 551 616' },
                ],
            },
            {
                title: 'Poprzedni wynik', group: 'Podstawy',
                items: [
                    { prose: 'Po <code>=</code> wynik wraca do pola — licz dalej.' },
                    { syntax: 'ans * k', syntaxAlt: 'wynik * k', command: 'ans * 2', yields: 'ostatni_wynik × k', description: 'ans = poprzedni wynik z pola' },
                ],
            },
            {
                title: 'Daty i czas', group: 'Daty i czas', keywords: 'kalendarz, dzień, termin, godzina, strefa, zegar',
                items: [
                    { syntax: 'teraz', syntaxAlt: ['now', 'czas', 'time'], command: 'teraz', yields: 'data + godzina + dzień tygodnia', description: 'bieżący moment' },
                    { syntax: 'dziś', syntaxAlt: 'today', command: 'dziś', yields: 'dzisiejsza data', description: 'kotwica od północy' },
                    { syntax: 'dziś + T h', syntaxAlt: 'today + T h', command: 'dziś + {offsetHours}h', yields: 'data po przesunięciu (pokazuje dzień)', description: 'liczy od bieżącej godziny' },
                    { syntax: 'teraz - N dni', syntaxAlt: 'now - N days', command: 'teraz - {offsetDays} dni', yields: 'moment ± offset', description: 'też: h, godz, min' },
                    { syntax: 'za N tygodni', syntaxAlt: 'in N weeks', command: 'za {offsetWeeks} tygodnie', yields: 'data za N tygodni od dziś', description: 'przyszłość względna' },
                    { syntax: 'N dni temu', syntaxAlt: 'N days ago', command: '{offsetDays} dni temu', yields: 'data sprzed N dni', description: 'przeszłość względna' },
                    { syntax: 'ile dni do data', syntaxAlt: 'how many days until date', featured: true, command: 'ile dni do 1.09', yields: 'liczba dni do podanej daty', description: 'odliczanie' },
                    { syntax: 'dziś + N dni', syntaxAlt: 'today + N days', featured: true, command: 'dziś + 90 dni', yields: 'data za N dni', description: 'przesunięcie daty' },
                    { syntax: 'ile dni od … do …', syntaxAlt: 'how many days from … to …', command: 'ile dni od 1.01.2026 do 1.02.2026', yields: 'różnica w dniach kalendarzowych', description: 'między dwiema datami' },
                    { syntax: 'data − data', syntaxAlt: 'today - 11/04/26', command: '2026-12-25 - 2026-12-04', yields: 'różnica w dniach (też DD/MM/RRRR)', description: 'działa z ISO, DD.MM.RRRR, DD/MM/RRRR i dziś' },
                    { syntax: 'GG:MM + T h', command: '17:00 + {offsetDur}h', yields: 'godzina po dodaniu czasu', description: 'zegar + trwanie' },
                    { syntax: 'T min po / przed GG:MM', syntaxAlt: '115 minutes after 11:00', command: '115 min po 11:00', yields: 'godzina po / przed wskazaną', description: 'też: 30 min przed 17:00' },
                    { syntax: 'od GG:MM do GG:MM', syntaxAlt: 'from HH:MM to HH:MM', featured: true, command: 'od 9:30 do 17:15', yields: 'czas trwania / różnica', description: 'między godzinami' },
                    { syntax: 'ile godzin od GG:MM do GG:MM', syntaxAlt: 'how many hours from HH:MM to HH:MM', command: 'ile godzin od 8:00 do 16:30', yields: 'czas trwania w podanej jednostce', description: 'też: minut, sekund' },
                    { syntax: 'ile tygodni do data', syntaxAlt: 'how many weeks until date', command: 'ile tygodni do 25.12', yields: 'odliczanie w podanej jednostce', description: 'też: godzin, lat' },
                    { syntax: 'ile dni do końca miesiąca', syntaxAlt: 'days left in this month', command: 'ile dni do końca miesiąca', yields: 'pozostałe dni (bez dzisiejszego)', description: 'też: tygodnia, roku; godzin do końca dnia' },
                    { syntax: 'dni od miesiąca', syntaxAlt: 'days since march', command: 'dni od marca', yields: 'dni od 1. dnia miesiąca / daty', description: 'też: dni od 1.3' },
                    { syntax: 'ile do GG:MM', syntaxAlt: 'until 3pm', command: 'ile do 17:00', yields: 'ile czasu zostało do godziny', description: 'po północy liczy do jutra' },
                    { syntax: 'ile dni do dnia tygodnia', syntaxAlt: 'days until friday', command: 'ile dni do piątku', yields: 'dni do najbliższego takiego dnia', description: 'też: do niedzieli' },
                    { syntax: 'tydzień N RRRR', syntaxAlt: 'week 44 2026', command: 'tydzień 44 2026', yields: 'zakres pn–nd tygodnia ISO', description: '„który tydzień” → numer bieżącego' },
                    { syntax: 'najbliższy dzień', syntaxAlt: 'next weekday', command: 'najbliższy poniedziałek', yields: 'data najbliższego dnia tygodnia', description: 'np. poniedziałek' },
                    { syntax: 'dzień za N tygodni', syntaxAlt: 'weekday in N weeks', command: 'poniedziałek za {offsetWeeks} tygodnie', yields: 'data: dzień + offset', description: 'dzień tygodnia w przyszłości' },
                    { syntax: 'ISO 8601', command: '2026-03-15T14:30:00Z', yields: 'data lokalna z UTC', description: 'format ISO' },
                    { syntax: 'który dzień tygodnia data', syntaxAlt: 'what day is date', command: 'który dzień tygodnia 25.12.2026', yields: 'nazwa dnia tygodnia', description: 'dla podanej daty' },
                    { syntax: 'czas w MIEŚCIE', syntaxAlt: ['time in CITY', 'teraz NYC', 'teraz w Tokio'], command: 'time in Kyoto', yields: 'aktualna godzina w strefie miasta', description: 'Raycast-style' },
                    { syntax: 'GG:MM w A na B', syntaxAlt: 'HH:MM in A to B', command: '17:00 w Londynie na Tokio', yields: 'ta sama chwila w innej strefie', description: 'konwersja stref czasowych' },
                    { syntax: 'która godzina w MIEŚCIE', syntaxAlt: 'what time in CITY', command: 'która godzina w Tokio', yields: 'aktualna godzina w strefie miasta', description: 'synonim czas w… / time in…' },
                    { syntax: 'czas w MIEŚCIE + N', syntaxAlt: 'time in CITY + N', command: 'czas w Tokio + 4', yields: 'godzina tam za N godzin', description: 'dopisuje (jutro), gdy tam już inny dzień' },
                    { syntax: 'GG:MM STREFA na STREFA', syntaxAlt: '4:00 PT in UTC', command: '16:00 CET na UTC', yields: 'ta sama chwila w innej strefie', description: 'skróty: UTC, CET, CEST, PT, ET, JST…' },
                    { syntax: 'Gpm', syntaxAlt: ['5pm', '3:45pm', '12am'], command: '5pm', yields: 'ta sama godzina w zapisie 24 h', description: 'zegar 12-godzinny' },
                    { syntax: 'Gpm + N', syntaxAlt: 'HH:MM + N', command: '3:45pm + 5', yields: 'godzina + N GODZIN', description: 'goła liczba przy godzinie = godziny' },
                    { syntax: 'Gpm A w B', syntaxAlt: '5pm ldn in sf', command: '5pm ldn in sf', yields: 'ta chwila w drugim mieście', description: 'działa też ze skrótami lotnisk' },
                    { syntax: 'za N godzin', syntaxAlt: ['time in N hours', 'in N hours'], command: 'za 4 godziny', yields: 'godzina za N godzin od teraz', description: 'dopisuje (jutro) po północy' },
                    { syntax: 'N godzin temu', syntaxAlt: 'N hours ago', command: '3 godziny temu', yields: 'godzina sprzed N godzin', description: 'wstecz od teraz' },
                    { syntax: 'data + N', syntaxAlt: 'August 5 + 5', command: 'August 5 + 5', yields: 'data + N DNI', description: 'goła liczba przy dacie = dni' },
                    { syntax: 'miesiąc po angielsku', syntaxAlt: ['25 Dec', 'days until 25 Dec'], command: 'days until 25 Dec', yields: 'data / odliczanie', description: 'nazwy miesięcy PL i EN' },
                    { syntax: 'T min czytelnie', syntaxAlt: 'T mins to timespan', command: '145 mins to timespan', yields: 'czas w formacie czytelnym', description: 'np. 2 h 25 min' },
                    { prose: 'Tokeny względne: <code>jutro</code>/<code>tomorrow</code>, <code>wczoraj</code>/<code>yesterday</code>' },
                ],
            },
            {
                title: 'Nauka i sport', group: 'Jednostki', keywords: 'bieg, tempo, fizyka, chemia, stałe fizyczne',
                items: [
                    { syntax: 'M:SS min/km na km/h', syntaxAlt: '5:00 min/km in km/h', command: '5:00 min/km na km/h', yields: 'tempo biegu → prędkość', description: 'w drugą stronę: 12 km/h na tempo' },
                    { syntax: 'D km w tempie M:SS', syntaxAlt: '10 km at 5:00', command: '10 km w tempie 5:00', yields: 'czas biegu', description: 'też mile: 3 mi at 8:00' },
                    { syntax: 'R przy prędkości', syntaxAlt: 'transfer 1 TB at 100 Mbps', command: '1 TB przy 100 Mbps', yields: 'czas pobierania / wysyłania', description: 'B = bajty, b = bity (MB/s ≠ Mbps)' },
                    { syntax: 'stała fizyczna', syntaxAlt: 'speed of light in km/s', command: 'prędkość światła w km/s', yields: 'stała, też z konwersją jednostki', description: 'dźwięk, Avogadro, Planck, Boltzmann…' },
                    { syntax: 'nuta na hz', syntaxAlt: 'c4 to hz', command: 'a4 na hz', yields: 'częstotliwość dźwięku (A4 = 440 Hz)', description: 'w drugą stronę: 440 hz na nutę' },
                    { syntax: 'masa molowa WZÓR', syntaxAlt: 'molar mass of C6H12O6', command: 'masa molowa C6H12O6', yields: 'g/mol', description: 'wielkie litery jak we wzorze, nawiasy: Ca(OH)2' },
                ],
            },
            {
                title: 'Koszt trasy / paliwo', group: 'Procenty i pieniądze', keywords: 'benzyna, spalanie, samochód, auto, podróż',
                items: [
                    { prose: 'Potrzebne trzy liczby: <strong>dystans (km)</strong>, <strong>spalanie (l/100)</strong>, <strong>cena (zł/l)</strong> — kolejność i słowa dowolne.' },
                    { syntax: 'koszt trasy D km S l/100km C zł/l', command: 'koszt trasy {distKm} km {fuel} l/100km {fuelPrice} zł/l', yields: 'D × S/100 × C zł', description: 'koszt paliwa na trasie' },
                    { syntax: 'paliwo na D km przy S l/100 i C zł/l', syntaxAlt: 'fuel for D km at S l/100 and C zł/l', command: 'paliwo na 420 km przy 6 l/100 i 6,29 zł/l', yields: 'D × S/100 × C zł', description: 'to samo — słowa PL/EN opcjonalne' },
                ],
            },
            {
                title: 'Waluty (NBP + Frankfurter)', group: 'Procenty i pieniądze', keywords: 'kurs, euro, dolar, wymiana, pieniądze',
                items: [
                    { prose: 'Wymaga internetu przy pierwszym użyciu; potem offline z cache. Walutę możesz też podać w <strong>bazie procentowej</strong> (<code>P% to A zł</code>).' },
                    { syntax: 'a zł + b eur', command: '{plnAmt} zł + {eurAmt} eur', yields: 'suma w walucie domyślnej kalkulatora', description: 'przelicza eur → zł' },
                    { syntax: 'b eur na zł', syntaxAlt: 'b eur to PLN', command: '{eurAmt} eur na zł', yields: 'b × kurs eur→zł', description: 'konwersja waluty' },
                    { syntax: 'b usd na eur', syntaxAlt: 'b usd to eur', command: '{usdAmt} usd na eur', yields: 'b × kurs usd→eur', description: 'między walutami' },
                ],
            },
            {
                title: 'Online na żądanie (pogoda, dojazd, akcje/krypto)', group: 'Online', keywords: 'pogoda, weather, dojazd, trasa, odległość, akcje, giełda, etf, krypto, btc, stock, online',
                items: [
                    { prose: 'Wysyła zapytanie dopiero po wpisaniu komendy i zapisuje wynik w pamięci podręcznej. Bez sieci pokazuje komunikat offline, a reszta kalkulatora działa normalnie. Można wyłączyć w Ustawieniach.' },
                    { syntax: 'pogoda w MIEŚCIE', syntaxAlt: ['weather in Paris', 'pogoda jutro w Gdańsku'], featured: true, command: 'pogoda w Paryżu', yields: 'temperatura i warunki (Open-Meteo)', description: 'też: odczuwalna w …, pogoda za 4 h w …, temperatura w … na F' },
                    { syntax: 'czas dojazdu z A do B autem', syntaxAlt: ['odległość z A do B', 'time from A to B by car'], featured: true, command: 'czas dojazdu z Gdańska do Krakowa autem', yields: 'czas i dystans drogowy (OSRM)', description: 'tryby: autem, rowerem, pieszo; też dowolne miasteczka: czas w Chamonix' },
                    { syntax: '$TICKER / akcje SPÓŁKA', syntaxAlt: ['stock apple', '25 * $AAPL w PLN'], featured: true, command: '$AAPL', yields: 'bieżący kurs akcji / ETF (Yahoo Finance)', description: 'też GPW (akcje CDR.WA) i mnożenie/przeliczanie na PLN' },
                    { syntax: 'N BTC na PLN', syntaxAlt: ['kurs ETH', '0.5 ETH na USD'], command: '1 BTC na PLN', yields: 'kurs kryptowaluty (Coinbase)', description: 'BTC, ETH, SOL, ADA, XRP, DOGE, LTC, BNB…' },
                ],
            },
            {
                title: 'Klawiatura i edycja', group: 'Podstawy', keywords: 'wzory, klawiatura, lupka, kursor, szablony, skróty',
                items: [
                    { prose: 'Przełącznik <strong>Wzory / Liczby</strong> otwiera klawiaturę matematyczną z 4 zakładkami (<code>+ − × ÷</code>, <code>f(x) log</code>, <code>sin cos</code>, <code>lim ∫</code>). Przytrzymanie klawisza z kropką lub mini-znakiem w rogu otwiera warianty; strzałki <code>←</code> / <code>→</code> skaczą między pustymi polami <code>□</code>, a <code>abc</code> włącza zwykłą klawiaturę do pisania po polsku.' },
                    { prose: '<strong>Edycja wprost na rysunku wzoru:</strong> stuknięcie ustawia kursor w tym miejscu; przytrzymanie i przesunięcie palca otwiera <strong>lupkę</strong>. Z potęgi, ułamka, pierwiastka i indeksu dolnego wychodzisz strzałką <code>→</code> albo przesunięciem palca w prawo.' },
                    { prose: '<kbd>Enter</kbd> — oblicz · <kbd>Shift</kbd>+<kbd>Enter</kbd> — nowa linia w polu · <kbd>⌘/Ctrl</kbd>+<kbd>Enter</kbd> — kopiuj wynik.' },
                    { prose: '<kbd>↑</kbd> / <kbd>↓</kbd> w polu — poprzednie / następne działanie z historii (↓ za najnowszym wraca do tego, co było wpisane).' },
                    { prose: '<kbd>Esc</kbd> — wyczyść pole; <kbd>⌘/Ctrl</kbd>+<kbd>Z</kbd> przywraca tekst. <strong>AC</strong> na padzie przy dłuższym działaniu pokazuje w dymku <strong>Cofnij</strong>.' },
                ],
            },
            {
                title: 'Zdjęcie wzoru', group: 'Podstawy', keywords: 'skaner, aparat, pdf, zdjęcie, ocr',
                items: [
                    { prose: 'Kalkulator odczyta wzór z wydruku, zdjęcia lub PDF-a (granice, równania, nierówności, indeksy dolne <code>a_n</code>, dwumian Newtona, sumy <code>Σ</code>) i wstawi go jako działanie.' },
                    { prose: '1. Stuknij przycisk aparatu w pasku narzędzi. 2. Zrób zdjęcie albo wybierz obraz / plik PDF. 3. Stuknij w konkretny wzór albo dopasuj ramkę i kliknij <strong>Odczytaj</strong>. 4. Odczytane działanie trafia do pola: sprawdź je i licz.' },
                    { prose: 'Model pobiera się raz (52,9 MB, za zgodą). Zdjęcia nie opuszczają telefonu.' },
                ],
            },
        ],
        engineering: [
            {
                title: 'Legenda symboli',
                intro: '<code>→</code> przy komendzie = co zobaczysz po uruchomieniu (punkty na osi, wymiary, serie).',
                items: [
                    { syntax: 'L — długość pola', description: 'np. belka, oś, zakres do podziału.' },
                    { syntax: 'N — liczba punktów', description: 'ile punktów (otworów, słupów, podziałów).' },
                    { syntax: 'S — odstęp (co=)', description: 'stały krok między punktami; parser sam liczy N.' },
                    { syntax: 'A / B — marginesy', description: 'A = od początku, B = od końca pola.' },
                    { syntax: 'Z — origin (początek osi)', description: 'przesunięcie punktu zerowego. (EN: offset)' },
                    { syntax: 'D — przesunięcie serii', description: 'odsuwa całą serię na drugiej osi (x=D lub y=D).' },
                    { syntax: 'P — promień punktu', description: 'rozmiar kółka rysowanego na wykresie (r=P).' },
                    { syntax: 'T — opis serii', description: 'podpis na legendzie (opis=T, EN: label=T).' },
                ],
            },
            {
                title: 'Jak budować komendy — separatory',
                items: [
                    { syntax: ',, (lub |)', description: 'łączy parametry w jednej serii: długość ,, tryb ,, opcja.' },
                    { syntax: ';;', command: 'x={L}/{N} {SERIES} x={L2}/{N2} {PIPE} y={D}', yields: 'dwie serie punktów, różne kolory', description: 'rozdziela serie — każda rysowana osobno.' },
                ],
            },
            {
                title: 'Podstawowa składnia',
                items: [
                    { syntax: 'x=L/N', command: 'x={L}/{N}', yields: 'N punktów na osi X co L/N', description: 'L = długość pola, N = liczba punktów.' },
                    { syntax: 'y=L/N', command: 'y={Ly}/{Ny}', yields: 'N punktów na osi Y co L/N', description: 'L = długość, N = liczba punktów (pionowo).' },
                    { syntax: 'L/N', command: '{L}/{N}', yields: 'N punktów (skrót osi X)', description: 'skrót bez nazwy osi — zakłada oś X.' },
                    { syntax: 'x=L {PIPE} co=S', command: 'x={L} {PIPE} co={S}', yields: 'punkty co odstęp S na dł. L', description: 'S = stały odstęp; parser sam liczy N. (EN: step=S)' },
                    { syntax: 'x=L {PIPE} co=S1;S2', command: 'x={L} {PIPE} co={S1};{S2}', yields: 'punkty co S1, S2, S1, S2…', description: 'naprzemienne odstępy; cykl się powtarza.' },
                    { syntax: 'od A do B co S', command: 'od {A0} do {Af} co {S}', yields: 'punkty od A do B co S', description: 'naturalny zapis: A = start, B = koniec, S = odstęp.' },
                ],
            },
            {
                title: 'Tryby rozmieszczenia (@)',
                items: [
                    { syntax: '{MODE}between', command: 'x={L}/{N} {PIPE} {MODE}between', yields: 'N punktów równo wewnątrz pola', description: 'nie dotykają krańców (domyślny).' },
                    { syntax: '{MODE}edges', command: 'x={L}/{N} {PIPE} {MODE}edges', yields: 'pierwszy i ostatni punkt na krańcach', description: 'krawędzie pola.' },
                    { syntax: '{MODE}centered', command: 'x={L}/{N} {PIPE} {MODE}centered', yields: 'seria wyśrodkowana względem 0', description: 'cała oś przesunięta symetrycznie.' },
                ],
            },
            {
                title: 'Marginesy i przesunięcie osi',
                items: [
                    { syntax: 'm=A/B', command: 'x={L}/{N} {PIPE} m={A}/{B}', yields: 'punkty w polu skróconym o A i B', description: 'A = od początku, B = od końca.' },
                    { syntax: '<-A  ,,  ->B', command: 'x={L}/{N} {PIPE} <-{A} {PIPE} ->{B}', yields: 'to samo co m=A/B', description: 'strzałkowy zapis marginesów.' },
                    { syntax: 'ms=A  ,,  me=B', command: 'x={L}/{N} {PIPE} ms={A} {PIPE} me={B}', yields: 'margines jednostronny (start i/lub koniec)', description: 'ms = od początku, me = od końca.' },
                    { syntax: 'origin=Z', command: 'x={L}/{N} {PIPE} origin={O}', yields: 'oś z zerem w punkcie Z', description: 'przydatne gdy mierzysz od środka. (EN: offset=Z)' },
                ],
            },
            {
                title: 'Parametry punktów i wyniku',
                items: [
                    { syntax: 'r=P', command: 'x={L}/{N} {PIPE} r={P}', yields: 'punkty jako kółka promienia P', description: 'rozmiar znacznika na wykresie.' },
                    { syntax: 'u=mm / u=cm / u=m', command: 'x={L}/{N} {PIPE} u=mm', yields: 'współrzędne i odstępy w mm/cm/m', description: 'jednostka w wynikach i na osi.' },
                    { syntax: 'opis=T', command: 'x={L}/{N} {PIPE} opis={T}', yields: 'seria z podpisem T na legendzie', description: 'EN: label=T' },
                    { syntax: 'x=D / y=D', command: 'y={Ly}/{Ny} {PIPE} x={D}', yields: 'seria Y przesunięta na pozycji X=D', description: 'odsunięcie całej serii na drugiej osi.' },
                ],
            },
            {
                title: 'Przykłady (konkretne liczby)',
                items: [
                    { syntax: 'x=L/N {PIPE} m=A/A {PIPE} @edges {PIPE} u=mm', command: 'x=120/4 {PIPE} m=10/10 {PIPE} {MODE}edges {PIPE} u=mm', yields: '4 pkt na krańcach, margines 10, wynik w mm', description: 'L=120, N=4, A=10.' },
                    { syntax: 'x=L/N {SERIES} x=L/N {PIPE} y=D', command: 'x=120/4 {SERIES} x=120/6 {PIPE} y=30', yields: 'dwie serie punktów na jednym rysunku', description: 'różne kolory, niezależne osie.' },
                ],
            },
        ],
        graph: [
            {
                title: 'Legenda symboli',
                intro: '<code>→</code> przy komendzie = co narysuje / policzy parser (figura, wykres, wymiary, kamera).',
                items: [
                    { syntax: 'x;y — współrzędne', description: 'pozioma x, pionowa y; rozdziel średnikiem (;). Przecinek = ułamek dziesiętny (10,5 = 10.5).' },
                    { syntax: 'W × H — wymiary', description: 'szerokość W, wysokość H (prostokąt, siatka, matryca).' },
                    { syntax: 'R — promień', description: 'okrąg, wielokąt foremny (wielokat=N;R).' },
                    { syntax: 'N — liczba boków', description: 'wielokąt foremny (np. N=6 → sześciokąt).' },
                    { syntax: 'K — kąt poziomy (°)', description: 'pole widzenia w poziomie (kąt=K lub kąt=K;V).' },
                    { syntax: 'V — kąt pionowy (°)', description: 'pole widzenia w pionie — skrót w kąt=K;V lub osobno kątZ=V.' },
                    { syntax: 'Z — zasięg', description: 'maksymalna odległość widzenia / stożka.' },
                    { syntax: 'H — wysokość montażu (z)', description: 'kamera nad ziemią; włącza rzut keystone na ziemię.' },
                ],
            },
            {
                title: 'Jak budować komendy — separatory',
                items: [
                    { syntax: 'Zapis w podpowiedziach: [ ] = opcjonalne, | = albo', description: 'W ściądze i w live-podpowiedzi nad polem: kwadratowe nawiasy [ ] oznaczają część OPCJONALNĄ (możesz pominąć), a kreska | oznacza ALBO (jedna z opcji). Np. azymut=A[;V] → V możesz dodać lub nie; cel=x;y | azymut=A → użyj celu ALBO azymutu.' },
                    { syntax: '; (średnik)', command: 'punkt={Xp},{Yp};{Yc}', yields: 'wartość ze składowymi x;y;z', description: 'rozdziela składowe: x;y;z. Przecinek = ułamek (10,5 = 10.5).' },
                    { syntax: ',, (lub |)', description: 'łączy parametry jednej figury/komendy: komenda ,, opcja ,, opcja.' },
                    { syntax: ';;', command: 'f(x)=sin(x) {SERIES} f(x)=cos(x)', yields: 'kilka wykresów/figur, różne kolory', description: 'rysuje wiele serii jednocześnie.' },
                    { syntax: '/ (w wielokącie)', command: 'wielokat=0;0/{W};0/{W};{H}', yields: 'wielokąt z listy wierzchołków', description: 'rozdziela kolejne wierzchołki (każdy jako x;y).' },
                ],
            },
            {
                title: 'Funkcje matematyczne',
                items: [
                    { syntax: 'f(x)=wyrażenie', command: 'f(x)=x^2', yields: 'wykres funkcji y=f(x)', description: 'rysuje wykres zmiennej x. ^ = potęgowanie (x^3 = x³).' },
                    { syntax: 'sin cos tan sqrt abs log ln exp', command: 'f(x)=sqrt(abs(x))', yields: 'wykres z tryg./log./exp', description: 'sin/cos/tan w radianach, sqrt, abs, log, ln, exp(x).' },
                    { syntax: 'asin acos atan sinh cosh tanh cot csc', command: 'f(x)=asin(x)', yields: 'wykres z odwrotną tryg./hiperbol.', description: 'asin/acos/atan, sinh/cosh/tanh, cot/csc.' },
                    { syntax: 'floor ceil round', command: 'f(x)=floor(x)', yields: 'wykres z zaokrągleniem w dół/górę', description: 'floor = w dół, ceil = w górę, round = do najbliższej całości.' },
                ],
            },
            {
                title: 'Stałe matematyczne',
                items: [
                    { syntax: 'pi / π', command: 'f(x)=sin(pi*x)', yields: 'wykres z π w wyrażeniu', description: 'pi ≈ 3.14159 (stosunek obwodu do średnicy).' },
                    { syntax: 'e', command: 'f(x)=e^x', yields: 'wykres wykładniczy eˣ', description: 'e ≈ 2.71828 (podstawa ln).' },
                ],
            },
            {
                title: 'Geometria 2D — co oznacza każdy symbol',
                items: [
                    { syntax: 'punkt=x;y', command: 'punkt={Xp};{Yp} {PIPE} opis=A {PIPE} r={P}', yields: 'punkt w (x;y) + opcjonalny opis', description: 'x = pozioma, y = pionowa (rozdziel ;).' },
                    { syntax: 'rect=WxH / prostokat=WxH', command: 'prostokat={W}x{H}', yields: 'prostokąt W×H + wymiary', description: 'lewy dolny róg w 0;0.' },
                    { syntax: 'okrąg=R / circle=R', command: 'okrąg={R}', yields: 'okrąg promienia R', description: 'środek w (0;0), osie zrównane → koło okrągłe.' },
                    { syntax: 'wielokat=N;R / poly=N;R', command: 'wielokat={Ns};{R}', yields: 'wielokąt foremny N boków', description: 'N = liczba boków, R = promień okręgu opisanego.' },
                    { syntax: 'wielokat=x;y/x;y/x;y', command: 'wielokat=0;0/{W};0/{W};{H}', yields: 'wielokąt + boki, obwód, pole, kąty', description: 'nieforemny — lista wierzchołków rozdzielona /.' },
                    { syntax: 'siatka=WxH {PIPE} co=dx x dy', command: 'siatka={W}x{H} {PIPE} co={dx}x{dy}', yields: 'siatka punktów co dx×dy', description: 'pole W×H, dx = odstęp poziomy, dy = pionowy.' },
                    { syntax: 'ox=A {PIPE} oy=B', command: 'rect={W}x{H} {PIPE} ox={Ox} {PIPE} oy={Oy}', yields: 'figura przesunięta o (ox, oy)', description: 'ox = poziomo, oy = pionowo od 0;0.' },
                ],
            },
            {
                title: 'Trójkąty (Pitagoras, kąty)',
                items: [
                    { syntax: 'trojkat=x;y/x;y/x;y', command: 'trojkat=0;0/{b};0/0;{a}', yields: 'trójkąt + boki, kąty, pole, obwód', description: '3 wierzchołki; wykrywa prostokątny.' },
                    { syntax: 'pitagoras=a;b', command: 'pitagoras={a};{b}', yields: 'c=√(a²+b²) + trójkąt prostokątny', description: 'a; b = przyprostokątne.' },
                ],
            },
            {
                title: 'Pole widzenia 2D (kamera / czujnik / reflektor)',
                items: [
                    { syntax: 'kamera=x;y {PIPE} kąt=K {PIPE} zasięg=Z', command: 'kamera={Xp};{Yp} {PIPE} kąt={K} {PIPE} zasięg={Zr}', yields: 'stożek widzenia 2D + zasięg Z', description: 'x;y = montaż, K = kąt poziomy (°), Z = zasięg.' },
                    { syntax: 'kamera=x;y;H;K;Z (skrót)', command: 'kamera=0;0;{Hz};{Kd};{Zr} {PIPE} cel={Xc};{Yc}', yields: 'stożek + opcjonalny cel', description: 'SKRÓT pozycyjny: montaż, H, K, Z w jednym ciągu. Jawne kąt=/zasięg= nadpisują.' },
                    { syntax: 'kąt=K  (lub kąt=K;V)', command: 'kamera=0;0;{Hz} {PIPE} kąt={K};{V} {PIPE} zasięg={Zr} {PIPE} cel={Xd};{Yd}', yields: 'stożek z FOV poziomym K i pionowym V', description: 'V (po ;) = kąt pionowy — skrót zamiast kątZ=.' },
                    { syntax: 'cel=x;y  (lub cel=x;y;H)', command: 'kamera={Xp};{Yp} {PIPE} kąt={K} {PIPE} zasięg={Zr} {PIPE} cel={Xc};{Yc}', yields: 'stożek wycelowany w punkt + znacznik celu', description: 'kierunek bez liczenia stopni. Trzecia liczba = wysokość celu (H).' },
                    { syntax: 'azymut=A  (lub azymut=A;V)', command: 'kamera=0;0;{Hz} {PIPE} kąt={Kd};{V} {PIPE} azymut={Az};-30 {PIPE} zasięg={Zr}', yields: 'stożek wg kompasu (0°=płn.) + V pionowo', description: '90°=prawo, zgodnie z zegarem. V: + w górę, − w dół.' },
                    { syntax: 'kierunek=A  (lub kierunek=A;V)', command: 'kamera=0;0;{Hz} {PIPE} kąt={Kd};{V} {PIPE} kierunek={Kd};-30 {PIPE} zasięg={Zr}', yields: 'stożek wg osi matematycznej (0°=+X)', description: 'rośnie przeciwnie do zegara. V: + w górę, − w dół.' },
                    { syntax: 'krawędźL=x;y  /  krawędźP=x;y  (= edgeL / edgeR)', command: 'kamera={Xp};{Yp} {PIPE} kąt={Kd} {PIPE} krawędźP={Xc};0', yields: 'stożek z brzegiem L/P na punkcie', description: 'parser sam ustawia oś i zasięg. Alias: edgeL / edgeR.' },
                    { syntax: 'krawędźL/P z wysokością → wyliczony cel=', command: 'kamera=0;0;6 {PIPE} kąt=70;45 {PIPE} krawędźL=8;7', yields: 'cel osi wyliczony z geometrii 3D', description: 'z H i FOV pionowym punkt = bliski narożnik pokrycia na ziemi.' },
                    { syntax: 'ogniskowa=F  {PIPE} matryca=W[;H]', command: 'kamera=0;0;{Hz} {PIPE} ogniskowa={F} {PIPE} matryca={Mw};{Mh} {PIPE} zasięg={Zr} {PIPE} cel=20;0', yields: 'FOV z ogniskowej F + matrycy mm', description: 'FOV=2·atan(wymiar/(2F)). Bez matryca= → 36×24 mm. kąt= ma pierwszeństwo.' },
                    { syntax: 'na=D  (lub na=D1;D2;D3)', command: 'kamera={Xp};{Yp} {PIPE} kąt={K} {PIPE} zasięg={Zr} {PIPE} na={D1};{D2};{D3}', yields: 'linie szerokości pola na odległości D', description: 'po ; wiele odległości = kilka stref naraz.' },
                ],
            },
            {
                title: 'Kamera na wysokości — oś Z (rzut na ziemię)',
                items: [
                    { syntax: 'z=H  (lub kamera=x;y;H)', command: 'kamera=0;0;{Hz} {PIPE} kąt={K};{V} {PIPE} zasięg={Zr} {PIPE} cel={Xd};{Yd}', yields: 'rzut keystone kamery na ziemię', description: 'H = wysokość montażu; martwa strefa + daleki brzeg łukiem przy zasięgu.' },
                    { syntax: 'kątZ=V  (kąt pionowy)', command: 'kamera=0;0;{Hz} {PIPE} kąt={K} {PIPE} kątZ={V} {PIPE} cel={Xd};{Yd} {PIPE} zasięg={Zr}', yields: 'pokrycie na ziemi z FOV pionowym V', description: 'bez V nie ma martwej strefy. Skrót: kąt=K;V.' },
                    { syntax: 'pochył=P  (tilt)', command: 'kamera=0;0;{Hz} {PIPE} kąt={Kd};40 {PIPE} pochył={Tlt} {PIPE} zasięg=25', yields: 'nachylenie osi P° + martwa strefa', description: '0=poziomo, 90=w dół. Z z= i cel= parser może policzyć sam.' },
                ],
            },
            {
                title: 'Przykłady (konkretne liczby)',
                items: [
                    { syntax: 'trojkat=0;0/4;0/0;3', command: 'trojkat=0;0/4;0/0;3', yields: 'trójkąt 3-4-5 (kąt prosty przy A)', description: 'klasyczny pitagoras.' },
                    { syntax: 'wielokat=0;0/120;0/120;80/40;120', command: 'wielokat=0;0/120;0/120;80/40;120 {PIPE} opis=działka', yields: 'czworokąt + boki, pole, kąty', description: 'nieforemny działka.' },
                    { syntax: 'okrąg=R {SERIES} wielokat=N;R', command: 'okrąg=100 {SERIES} wielokat=6;100', yields: 'okrąg + wpisany sześciokąt', description: 'R=100, N=6.' },
                    { syntax: 'kamera=x;y {PIPE} kąt=K {PIPE} zasięg=Z {PIPE} cel=x;y', command: 'kamera=0;0 {PIPE} kąt=110 {PIPE} zasięg=15 {PIPE} cel=12;4 {SERIES} kamera=20;0 {PIPE} kąt=90 {PIPE} zasięg=12 {PIPE} cel=12;4', yields: 'dwie kamery → ten sam cel, pokrycie', description: 'widać martwe pola i nakładanie.' },
                    { syntax: 'kamera=x;y;H {PIPE} kąt=K;V {PIPE} zasięg=Z {PIPE} cel=x;y', command: 'kamera=0;0;4 {PIPE} kąt=105;55 {PIPE} zasięg=30 {PIPE} cel=-1,5;10', yields: 'kamera na H m + rzut na ziemię', description: 'przecinek = ułamek dziesiętny.' },
                    { syntax: 'kamera=x;y {PIPE} kąt=K {PIPE} krawędźP=x;y', command: 'kamera=0;0 {PIPE} kąt=80 {PIPE} krawędźP=12;3', yields: 'prawy brzeg pola w (12;3)', description: 'parser sam ustawia oś i zasięg.' },
                ],
            },
            {
                title: 'Moje Stałe w komendach',
                items: [
                    { syntax: 'nazwa_stałej', command: 'belka', yields: 'pełna komenda z rozwiniętej stałej', description: 'Nazwa z Moje Stałe → podstawia fragment komendy. Np. belka = x=L/N ,, @edges.' },
                    { syntax: 'f(x)=nazwa_wzoru', command: 'f(x)=wzor', yields: 'wykres wzoru ze stałej', description: 'Stała-funkcja (np. wzor=50-(20x+5)) → rysuje wzór; w kalkulatorze wzor(3) liczy liczbę.' },
                ],
            },
        ],
    };
})();
