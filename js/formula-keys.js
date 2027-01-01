// @ts-check
(function () {
    'use strict';
    // Klawiatura matematyczna „Wzory” (spec 2026-12-02-klawiatura-matematyczna-design.md):
    // 4 zakładki-chipy, stały pasek narzędzi (abc, ←, →, AC, ⌫), hybrydowy cornerHint
    // (1–2 krótkie znaki w rogach, 3+ lub długie → kropka) oraz podpowiedzi/fallback poza drzewem.
    // Edycję Wzorów prowadzi dziś MATM0_FTREE (js/formula-tree.js); insertTemplate, smartBackspace,
    // moveCursor i newRow służą wyłącznie jako fallback poza drzewem (chemia, tryb tekstowy/NL,
    // niedomknięte nawiasy) oraz skróty klawiatury fizycznej (physicalBeforeInput).
    // Bez DOM — rysuje i obsługuje app.js, testuje test/formula-keys.js.

    const SLOT = '\u25A1'; // □

    /** @typedef {{ label: string, ins?: string, tpl?: string, act?: string, smart?: string, util?: string, fresh?: boolean,
     *   cls?: string, aria?: string, var?: boolean, gap?: boolean, hint?: string, focus?: boolean, steps?: boolean, stay?: boolean,
     *   alts?: Array<{ label: string, ins?: string, tpl?: string, act?: string, smart?: string, util?: string, fresh?: boolean, focus?: boolean, aria?: string, hint?: string, cls?: string, stay?: boolean, icon?: string }> }} Key */

    /** @typedef {{ id: 'basic'|'fn'|'trig'|'calc', label: string, aria: string, cols: 6|5|7, scroll?: boolean }} TabDef */
    /** @typedef {{ id: 'abc'|'left'|'right'|'row'|'ac'|'bksp', label: string, icon?: string, util?: string, aria: string, alts?: Key['alts'] }} UtilKey */

    /** @type {TabDef[]} */
    const TABS = [
        { id: 'basic', label: '+ − × ÷', aria: 'Podstawowa', cols: 6 },
        { id: 'fn', label: 'f(x) log', aria: 'Funkcje i logarytmy', cols: 5 },
        { id: 'trig', label: 'sin cos', aria: 'Trygonometria', cols: 7, scroll: true },
        { id: 'calc', label: 'lim ∫', aria: 'Analiza: granice, pochodne, całki', cols: 5 },
    ];

    /** @type {UtilKey[]} */
    const UTILITY_KEYS = [
        { id: 'abc', label: 'abc', aria: 'Klawiatura tekstowa (pisz po polsku)' },
        { id: 'left', label: '←', icon: 'i-arrow-left', util: 'left', aria: 'Kursor w lewo lub poprzednie pole; przytrzymaj: piętro niżej', alts: [{ label: '↓', icon: 'i-arrow-down', util: 'down', aria: 'Kursor piętro niżej (mianownik, indeks, wiersz)' }] },
        { id: 'right', label: '→', icon: 'i-arrow-right', util: 'right', aria: 'Kursor w prawo lub następne pole; przytrzymaj: piętro wyżej', alts: [{ label: '↑', icon: 'i-arrow-up', util: 'up', aria: 'Kursor piętro wyżej (licznik, potęga, wiersz)' }] },
        { id: 'row', label: '↵', icon: 'i-enter', aria: 'Nowy wiersz: układ równań albo funkcja z kilku wzorów' },
        { id: 'ac', label: 'AC', aria: 'Wyczyść wszystko' },
        { id: 'bksp', label: '⌫', icon: 'i-delete', aria: 'Usuń znak lub puste pole' },
    ];

    const D = (/** @type {string} */ d) => ({ label: d, act: d, cls: 'number' });
    /** @param {string} l @param {string} aria @param {Key['alts']} [alts] @returns {Key} */
    const OP = (l, aria, alts) => ({ label: l, act: l, cls: 'operator', aria: aria, alts: alts });

    // „=” liczy; przytrzymanie i puszczenie na klawiszu = Kroki (steps); przesunięcie na „=” = wstaw znak =
    /** @type {Key} */
    const EQ = { label: '=', act: '=', cls: 'equals', steps: true, aria: 'wynik; przytrzymaj i puść: kroki', alts: [{ label: 'x=', ins: '=', aria: 'wstaw znak =', cls: 'eq' }] };
    // Audyt #26: stały przycisk „=” w prawym dolnym rogu na pozostałych 3 zakładkach (bez wariantu ins:=, który zostaje raz na basic).
    // Gest Kroki to część „=”, nie powtórka wstawienia — działa na każdej karcie (audyt #63).
    /** @type {Key} */
    const EQ_PLAIN = { label: '=', act: '=', cls: 'equals', steps: true, aria: 'wynik; przytrzymaj i puść: kroki' };

    // Wspólne klawisze strukturalne (używane na kilku zakładkach)
    const VARS = ['x', 'n', 'y', 'z', 't', 'k', 'a', 'b'];
    const ABC_VARS = [
        'a', 'b', 'c', 'd', 'e', 'f', 'g',
        'h', 'i', 'j', 'k', 'l', 'm', 'n',
        'o', 'p', 'q', 'r', 's', 't', 'u',
        'v', 'w', 'x', 'y', 'z', 'φ', 'θ',
    ];
    /** @type {Key} */
    const VAR = { label: 'x', var: true, fresh: true, cls: 'fn', aria: 'zmienna' };
    /** puste pole siatki (jak w Photomacie): miejsce na kolejne polecenia, bez powtórek z innych kart
     * @type {Key} */
    const GAP = { label: '', gap: true };
    /** @type {Key} */
    const PAREN = {
        label: '(□)', tpl: '(□)', fresh: true, cls: 'fn', aria: 'nawiasy z polem',
        alts: [
            { label: '()', smart: 'paren', fresh: true, aria: 'inteligentny nawias (otwórz lub zamknij)' },
            { label: '(□)′', hint: '′', tpl: '(□)′', fresh: true, aria: 'pochodna zapisana kreską: (x²)′' }, // [EN] przeniesione spod d/dx (Mateusz 2026-12-15)
        ],
    };
    /** @type {Key} */
    const POW = {
        label: '□^□', smart: 'pow', cls: 'fn', aria: 'potęga',
        alts: [
            { label: '□²', smart: 'pow2', aria: 'do kwadratu' },
            { label: '□³', smart: 'pow3', aria: 'do sześcianu' },
            { label: 'e^□', tpl: 'e^(□)', fresh: true, aria: 'e do potęgi' },
        ],
    };
    /** @type {Key} */
    const INEQ = {
        label: '>', ins: '>', cls: 'fn', aria: 'większe niż',
        alts: [
            { label: '<', ins: '<', aria: 'mniejsze niż' },
            { label: '≤', ins: '≤', aria: 'mniejsze lub równe' },
            { label: '≥', ins: '≥', aria: 'większe lub równe' },
            { label: '≠', ins: '≠', aria: 'różne od' },
        ],
    };
    /** @type {Key} */
    const FRAC = {
        label: '□/□', smart: 'frac', cls: 'fn', aria: 'ułamek',
        alts: [
            { label: '□ □/□', tpl: '□ □/□', fresh: true, aria: 'liczba mieszana' },
            { label: '1/□', tpl: '1/(□)', fresh: true, aria: 'odwrotność 1 przez' },
        ],
    };
    /** @type {Key} */
    const ROOT = {
        label: '√□', tpl: 'sqrt(□)', fresh: true, cls: 'fn', aria: 'pierwiastek kwadratowy',
        alts: [
            { label: '∛□', tpl: '∛(□)', fresh: true, aria: 'pierwiastek trzeciego stopnia' },
            { label: '∜□', tpl: '∜(□)', fresh: true, aria: 'pierwiastek czwartego stopnia' },
            { label: '^□√□', tpl: '(□)^(1/(□))', fresh: true, aria: 'pierwiastek n-tego stopnia' },
        ],
    };
    /** @type {Key} */
    const PI = {
        label: 'π', ins: 'π', fresh: true, cls: 'fn', aria: 'liczba pi',
        alts: [
            // [EN] etykiety rysowane piętrowo jak klawisz □/□ (fracM w app.js przyjmuje π w liczniku)
            { label: 'π/2', ins: 'π/2', fresh: true, aria: 'pi przez 2' },
            { label: 'π/3', ins: 'π/3', fresh: true, aria: 'pi przez 3' },
            { label: 'π/4', ins: 'π/4', fresh: true, aria: 'pi przez 4' },
            { label: 'π/6', ins: 'π/6', fresh: true, aria: 'pi przez 6' },
        ],
    };

    /** @type {Record<'basic'|'fn'|'trig'|'calc', Key[]>} */
    const PAGES = {
        // 6 kolumn × 4 rzędy (24 klawisze): po lewej 2 kolumny wzorów, po prawej klasyczne 4×4
        basic: [
            PAREN, INEQ, D('7'), D('8'), D('9'), OP('÷', 'dzielenie', [{ label: 'mod', ins: ' mod ', aria: 'reszta z dzielenia' }]),
            FRAC, ROOT, D('4'), D('5'), D('6'), OP('×', 'mnożenie', [{ label: 'n!', ins: '!', aria: 'silnia' }]),
            POW, VAR, D('1'), D('2'), D('3'), OP('−', 'minus'),
            PI, { label: '%', act: '%', cls: 'fn', aria: 'procent' }, D('0'), { label: ',', act: '.', cls: 'number', aria: 'przecinek dziesiętny' }, EQ, OP('+', 'plus'),
        ],
        // 5 kolumn × 4 rzędy (20 klawiszy) — układ kolumnowy (K1):
        // K1: |□|, □_□, e, sgn | K2: log₁₀, log₂, log_□, ln | K3: rozwiąż, układ, f(x)=0, Δ | K4: C(n;k), NWD, dzielniki, BIN | K5: min, średnia, zaokr., =
        fn: [
            { label: '|□|', tpl: 'abs(□)', fresh: true, cls: 'fn', aria: 'wartość bezwzględna' },
            { label: 'log₁₀', tpl: 'log(□)', fresh: true, cls: 'word', aria: 'logarytm dziesiętny' },
            {
                label: 'rozwiąż', tpl: 'rozwiąż □', fresh: true, cls: 'word', aria: 'rozwiąż równanie',
                alts: [
                    { label: 'uprość', tpl: 'uprość □', fresh: true, aria: 'uprość wyrażenie' },
                    { label: 'rozłóż', tpl: 'rozłóż □', fresh: true, aria: 'rozłóż na czynniki' },
                ],
            },
            {
                label: 'C(n;k)', tpl: 'C(□; □)', fresh: true, cls: 'word', aria: 'symbol Newtona (kombinacje)',
                alts: [
                    { label: 'V(n;k)', tpl: 'V(□; □)', fresh: true, aria: 'wariacje bez powtórzeń' },
                    { label: 'P(n)', tpl: 'P(□)', fresh: true, aria: 'permutacje' },
                ],
            },
            {
                label: 'min', tpl: 'min(□; □)', fresh: true, cls: 'word', aria: 'minimum',
                alts: [
                    { label: 'max', tpl: 'max(□; □)', fresh: true, aria: 'maksimum' },
                    { label: 'suma', tpl: 'suma(□; □)', fresh: true, aria: 'suma' },
                ],
            },

            {
                label: '□_□', smart: 'sub', fresh: true, cls: 'fn', aria: 'indeks dolny',
                alts: [{ label: 'a_1', ins: 'a_1', fresh: true, stay: true, aria: 'pierwszy wyraz ciągu a 1' }], // [EN] indeks rysunkiem jak □_□, nie znakiem ₁
            },
            { label: 'log₂', tpl: 'log_2(□)', fresh: true, cls: 'word', aria: 'logarytm o podstawie 2' },
            {
                label: 'układ', tpl: '□=□; □=□', fresh: true, cls: 'word', aria: 'układ dwóch równań',
                alts: [{ label: ';', ins: '; ', stay: true, aria: 'średnik (kolejne równanie układu)' }],
            },
            {
                label: 'NWD', tpl: 'nwd(□; □)', fresh: true, cls: 'word', aria: 'największy wspólny dzielnik',
                alts: [{ label: 'NWW', tpl: 'nww(□; □)', fresh: true, aria: 'najmniejsza wspólna wielokrotność' }],
            },
            {
                label: 'średnia', tpl: 'avg(□; □)', fresh: true, cls: 'word', aria: 'średnia arytmetyczna',
                alts: [
                    { label: 'mediana', tpl: 'mediana(□; □; □)', fresh: true, aria: 'mediana' },
                    { label: 'odchylenie', hint: 'σ', tpl: 'odchylenie(□; □; □)', fresh: true, aria: 'odchylenie standardowe' },
                    { label: 'wariancja', hint: 'σ²', tpl: 'wariancja(□; □; □)', fresh: true, aria: 'wariancja' },
                ],
            },

            {
                label: 'e', ins: 'e', fresh: true, cls: 'fn', aria: 'liczba e',
                alts: [{ label: 'i', ins: 'i', fresh: true, cls: 'fn', aria: 'jednostka urojona i' }],
            },
            { label: 'log_□', tpl: 'log_□(□)', fresh: true, cls: 'word', aria: 'logarytm o własnej podstawie' },
            {
                label: 'f(x)=0', tpl: 'miejsca zerowe □', fresh: true, cls: 'word', aria: 'miejsca zerowe funkcji',
                alts: [{ label: 'f(a)', tpl: '□ dla x=□', fresh: true, aria: 'wartość wyrażenia dla podanego x' }],
            },
            {
                label: 'dzielniki', tpl: 'dzielniki □', fresh: true, cls: 'word', aria: 'dzielniki liczby',
                alts: [{ label: 'pierwsza', tpl: 'czy □ jest pierwsza', fresh: true, aria: 'czy liczba jest pierwsza' }],
            },
            {
                label: 'zaokr.', tpl: 'round(□)', fresh: true, cls: 'word', aria: 'zaokrąglij',
                alts: [
                    { label: '⌊□⌋', tpl: 'floor(□)', fresh: true, aria: 'podłoga (zaokrąglij w dół)' }, // [EN] znak zamiast angielskiego słowa
                    { label: '⌈□⌉', tpl: 'ceil(□)', fresh: true, aria: 'sufit (zaokrąglij w górę)' },
                ],
            },

            { label: 'sgn', tpl: 'sign(□)', fresh: true, cls: 'word', aria: 'znak liczby (signum)' },
            { label: 'ln', tpl: 'ln(□)', fresh: true, cls: 'word', aria: 'logarytm naturalny' },
            {
                label: 'Δ', tpl: 'delta □', fresh: true, cls: 'fn', aria: 'delta trójmianu kwadratowego',
                alts: [
                    { label: 'wierzchołek', tpl: 'wierzchołek □', fresh: true, aria: 'wierzchołek paraboli' },
                    { label: 'kanoniczna', tpl: 'postać kanoniczna □', fresh: true, aria: 'postać kanoniczna funkcji kwadratowej' },
                ],
            },
            {
                label: 'BIN', tpl: '□ na bin', fresh: true, cls: 'word', aria: 'zamień na system dwójkowy',
                alts: [
                    { label: 'HEX', tpl: '□ na hex', fresh: true, aria: 'zamień na system szesnastkowy' },
                    { label: 'DEC', tpl: '□ na dec', fresh: true, aria: 'zamień na system dziesiętny' },
                ],
            },
            EQ_PLAIN,
        ],
        // 7 kolumn × 4 rzędy (28 pól, przewijana poziomo) — polskie oznaczenia; bez auto-powrotu na basic (audyt #93)
        trig: [
            {
                label: 'rad', ins: ' rad', stay: true, cls: 'word', aria: 'kąt w radianach',
                alts: [
                    { label: '° → rad', tpl: '□° na rad', fresh: true, aria: 'zamień stopnie na radiany' },
                    { label: 'rad → °', tpl: '□ rad na °', fresh: true, aria: 'zamień radiany na stopnie' },
                ],
            },
            {
                label: 'sin', tpl: 'sin(□)', fresh: true, cls: 'word', aria: 'sinus',
                alts: [{ label: 'sin²', hint: '²', tpl: 'sin^2(□)', fresh: true, aria: 'sinus kwadrat' }],
            },
            {
                label: 'cos', tpl: 'cos(□)', fresh: true, cls: 'word', aria: 'cosinus',
                alts: [{ label: 'cos²', hint: '²', tpl: 'cos^2(□)', fresh: true, aria: 'cosinus kwadrat' }],
            },
            {
                label: 'tg', tpl: 'tg(□)', fresh: true, cls: 'word', aria: 'tangens',
                alts: [{ label: 'tg²', hint: '²', tpl: 'tg^2(□)', fresh: true, aria: 'tangens kwadrat' }],
            },
            {
                label: 'ctg', tpl: 'ctg(□)', fresh: true, cls: 'word', aria: 'cotangens',
                alts: [{ label: 'ctg²', hint: '²', tpl: 'ctg^2(□)', fresh: true, aria: 'cotangens kwadrat' }],
            },
            { label: 'sec', tpl: 'sec(□)', fresh: true, cls: 'word', aria: 'secans' },
            { label: 'cosec', tpl: 'cosec(□)', fresh: true, cls: 'word', aria: 'cosecans' },

            { label: '°', ins: '°', stay: true, cls: 'fn', aria: 'stopnie kątowe' },
            { label: 'arcsin', tpl: 'arcsin(□)', fresh: true, cls: 'word', aria: 'arcus sinus' },
            { label: 'arccos', tpl: 'arccos(□)', fresh: true, cls: 'word', aria: 'arcus cosinus' },
            { label: 'arctg', tpl: 'arctg(□)', fresh: true, cls: 'word', aria: 'arcus tangens' },
            { label: 'arcctg', tpl: 'arcctg(□)', fresh: true, cls: 'word', aria: 'arcus cotangens' },
            { label: 'arcsec', tpl: 'arcsec(□)', fresh: true, cls: 'word', aria: 'arcus secans' },
            { label: 'arccosec', tpl: 'arccosec(□)', fresh: true, cls: 'word', aria: 'arcus cosecans' },

            {
                label: '□°□′', tpl: '□°□′', fresh: true, cls: 'fn', aria: 'stopnie i minuty kątowe (30°30′)',
                alts: [{ label: '′', ins: '′', stay: true, aria: 'minuty kątowe (30°30′)' }],
            },
            { label: 'sinh', tpl: 'sinh(□)', fresh: true, cls: 'word', aria: 'sinus hiperboliczny' },
            { label: 'cosh', tpl: 'cosh(□)', fresh: true, cls: 'word', aria: 'cosinus hiperboliczny' },
            { label: 'tgh', tpl: 'tgh(□)', fresh: true, cls: 'word', aria: 'tangens hiperboliczny' },
            { label: 'ctgh', tpl: 'ctgh(□)', fresh: true, cls: 'word', aria: 'cotangens hiperboliczny' },
            { label: 'sech', tpl: 'sech(□)', fresh: true, cls: 'word', aria: 'secans hiperboliczny' },
            { label: 'csch', tpl: 'csch(□)', fresh: true, cls: 'word', aria: 'cosecans hiperboliczny' },

            {
                label: '□°□′□″', tpl: '□°□′□″', fresh: true, cls: 'fn', aria: 'stopnie, minuty i sekundy kątowe',
                alts: [{ label: '″', ins: '″', stay: true, aria: 'sekundy kątowe' }],
            },
            { label: 'arsinh', tpl: 'arsinh(□)', fresh: true, cls: 'word', aria: 'area sinus hiperboliczny' },
            { label: 'arcosh', tpl: 'arcosh(□)', fresh: true, cls: 'word', aria: 'area cosinus hiperboliczny' },
            { label: 'artgh', tpl: 'artgh(□)', fresh: true, cls: 'word', aria: 'area tangens hiperboliczny' },
            { label: 'arctgh', tpl: 'arctgh(□)', fresh: true, cls: 'word', aria: 'area cotangens hiperboliczny' },
            { label: 'arsech', tpl: 'arsech(□)', fresh: true, cls: 'word', aria: 'area secans hiperboliczny' },
            { label: 'arcsch', tpl: 'arcsch(□)', fresh: true, cls: 'word', aria: 'area cosecans hiperboliczny' },
        ],
        // 5 kolumn × 4 rzędy (20 pól) — układ kolumnowy (K1):
        // K1: granice + ∞ | K2: pochodne | K3: całki + Σ + dx | K4: styczna, pola, → | K5: ciągi, =
        calc: [
            {
                label: 'lim_{x→□}', tpl: 'lim x→□ □', fresh: true, cls: 'word', aria: 'granica przy x dążącym do punktu',
                alts: [
                    // [EN] etykiety piętrowe jak klawisz główny (lim nad x→…); □→□: zmienna też jako okienko (jak w Photomacie)
                    { label: 'lim_{n→∞}', tpl: 'lim n→∞ □', fresh: true, aria: 'granica przy n dążącym do nieskończoności' },
                    { label: 'lim_{x→0}', tpl: 'lim x→0 □', fresh: true, aria: 'granica przy x dążącym do zera' },
                    { label: 'lim_{x→∞}', tpl: 'lim x→∞ □', fresh: true, aria: 'granica przy x dążącym do nieskończoności' },
                    { label: 'lim_{x→−∞}', tpl: 'lim x→-∞ □', fresh: true, aria: 'granica przy x dążącym do minus nieskończoności' },
                    { label: 'lim_{□→□}', tpl: 'lim □→□ □', fresh: true, aria: 'granica z własną zmienną i punktem' },
                ],
            },
            {
                // [EN] klawisz wstawia to, co pokazuje: d/dx □ rysuje się jako d/dx (nie kreską); kreska (□)′ jest pod nawiasem (□)
                label: 'd/dx □', tpl: 'd/dx □', fresh: true, cls: 'fn', aria: 'pochodna',
                alts: [
                    { label: 'd/d□ □', tpl: 'd/d□ □', fresh: true, aria: 'pochodna po wskazanej zmiennej' },
                ],
            },
            { label: '∫ □ dx', tpl: 'całka □', fresh: true, cls: 'fn', aria: 'całka nieoznaczona' },
            { label: 'styczna', tpl: 'styczna □ w x=□', fresh: true, cls: 'word', aria: 'równanie stycznej do wykresu w punkcie' },
            {
                label: 'a_n=', tpl: 'a_n=□', fresh: true, cls: 'fn', aria: 'wzór ogólny ciągu',
                alts: [{ label: 'a_n', ins: 'a_n', fresh: true, stay: true, aria: 'wyraz ciągu a n' }],
            },

            {
                label: 'lim_{x→□⁺}', tpl: 'lim x→□+ □', fresh: true, cls: 'word', aria: 'granica prawostronna w punkcie',
                alts: [{ label: 'lim_{x→0⁺}', hint: '0⁺', tpl: 'lim x→0+ □', fresh: true, aria: 'granica prawostronna w zerze' }],
            },
            { label: 'd²/dx² □', tpl: 'd^2/dx^2 □', fresh: true, cls: 'fn', aria: 'druga pochodna' },
            { label: '∫_□^□', tpl: 'całka □ od □ do □', fresh: true, cls: 'fn', aria: 'całka oznaczona od a do b' },
            { label: 'pole pod', tpl: 'pole pod □ od □ do □', fresh: true, cls: 'word', aria: 'pole pod wykresem od a do b' },
            { label: 'ciąg', tpl: 'ciąg □; □; □; □', fresh: true, cls: 'word', aria: 'rozpoznaj ciąg z podanych wyrazów' },

            {
                label: 'lim_{x→□⁻}', tpl: 'lim x→□- □', fresh: true, cls: 'word', aria: 'granica lewostronna w punkcie',
                alts: [{ label: 'lim_{x→0⁻}', hint: '0⁻', tpl: 'lim x→0- □', fresh: true, aria: 'granica lewostronna w zerze' }],
            },
            { label: 'd^□/dx^□ □', tpl: 'pochodna rzędu □ z □', fresh: true, cls: 'fn', aria: 'pochodna n-tego rzędu' },
            {
                // [EN] Σ z granicami rysunkiem jak ∫_□^□ — klawisz pokazuje to, co wstawia (k=□ na dole, □ na górze)
                label: 'Σ_k=□^□', tpl: 'Σ(k=□..□) □', fresh: true, cls: 'fn', aria: 'suma sigma od k równe a do b',
                alts: [{ label: 'Σ_k=1^n', hint: '1…n', tpl: 'Σ(k=1..n) □', fresh: true, aria: 'suma symboliczna od 1 do n' }],
            },
            { label: 'pole między', tpl: 'pole między □ i □', fresh: true, cls: 'word', aria: 'pole między wykresami dwóch funkcji' },
            {
                label: '[2×2]', tpl: '[[□, □], [□, □]]', fresh: true, cls: 'fn', aria: 'macierz 2 na 2',
                alts: [
                    { label: '[3×3]', hint: '3×3', tpl: '[[□, □, □], [□, □, □], [□, □, □]]', fresh: true, aria: 'macierz 3 na 3' },
                    { label: 'det', hint: 'det', tpl: 'det([[□, □], [□, □]])', fresh: true, aria: 'wyznacznik macierzy 2 na 2' },
                    { label: 'A⁻¹', hint: 'A⁻¹', tpl: 'odwrotna [[□, □], [□, □]]', fresh: true, aria: 'macierz odwrotna 2 na 2' },
                ],
            },

            {
                label: '∞', ins: '∞', stay: true, cls: 'fn', aria: 'nieskończoność',
                alts: [{ label: '−∞', ins: '-∞', stay: true, aria: 'minus nieskończoność' }],
            },
            { label: 'f′(a)', tpl: 'pochodna □ w x=□', fresh: true, cls: 'fn', aria: 'pochodna w punkcie' },
            { label: 'dx', ins: ' dx', stay: true, cls: 'word', aria: 'd x na końcu całki' },
            // jedna strzałka dla granic i reakcji; przytrzymanie: strzałka równowagi reakcji odwracalnej (chemia K1)
            {
                label: '→', ins: '→', stay: true, cls: 'fn', aria: 'strzałka: granica albo reakcja',
                alts: [{ label: '⇌', ins: '⇌', stay: true, aria: 'strzałka równowagi (reakcja odwracalna)' }],
            },
            EQ_PLAIN,
        ],
    };

    /** Czy po kliknięciu klawisza z kart fn/calc klawiatura powinna automatycznie wrócić na zakładkę 1 („+ − × ÷”).
     * Karta trygonometrii („trig”) zostaje aktywna po wstawieniu funkcji (audyt #93).
     * @param {string} tabId @param {Key | NonNullable<Key['alts']>[number] | null | undefined} key @returns {boolean} */
    function shouldAutoReturn(tabId, key) {
        if (tabId === 'basic' || tabId === 'trig' || !key || key.act || key.util || /** @type {Key} */ (key).steps || key.stay || /** @type {Key} */ (key).gap) return false;
        return true;
    }

    /** Litera klawisza zmiennej: z ostatniej wpisanej granicy („lim n→”, „przy t → 0”) lub ciągu („a_n=”), inaczej x.
     * @param {string} text @returns {string} */
    function varFor(text) {
        const s = String(text || '');
        const m = s.match(/(?:lim|przy|dla|gdy)\s*\{?\s*([a-z])\s*(?:→|->|do\s)/g);
        const last = m && /([a-z])\s*(?:→|->|do\s)$/.exec(m[m.length - 1].replace(/^(?:lim|przy|dla|gdy)\s*\{?\s*/, ''));
        if (last) return last[1];
        const sig = /(?:Σ|σ|sigma)(?:\s*\(|\s+)\s*([a-z])\s*=/i.exec(s);
        if (sig) return sig[1];
        const seq = /^\s*[a-z]_([a-z])\s*=/.exec(s);
        return seq ? seq[1] : 'x';
    }

    /** Klawisz z danymi zależnymi od pola (klawisz zmiennej); inne bez zmian.
     * @param {Key} key @param {string} text @returns {Key} */
    function view(key, text) {
        if (!key || !key.var) return key;
        const v = varFor(text);
        return {
            label: v, ins: v, fresh: true, cls: key.cls, aria: 'zmienna ' + v,
            alts: VARS.filter((x) => x !== v).map((x) => ({ label: x, ins: x, fresh: true })),
        };
    }

    /** Hybrydowy wskaźnik w rogu: 1 krótki (≤ 3 znaki) → prawy róg; 2 krótkie (≤ 3 znaki każdy i łącznie ≤ 5) → lewy i prawy;
     *  3+ lub dłuższe → czysta kropka akcentu ({ dot: true }). Nigdy nie łączy kropki z napisem.
     * @param {Key | null | undefined} key @returns {{ tl?: string, tr?: string, dot?: boolean }} */
    function cornerHint(key) {
        const a = (key && key.alts) || [];
        if (!a.length) return {};
        const h = (/** @type {NonNullable<Key['alts']>[number]} */ x) => (x.hint != null ? x.hint : x.label);
        if (a.length === 1 && h(a[0]).length <= 3) return { tr: h(a[0]) };
        if (a.length === 2 && a.every((x) => h(x).length <= 3) && h(a[0]).length + h(a[1]).length <= 5) {
            return { tl: h(a[0]), tr: h(a[1]) };
        }
        return { dot: true };
    }

    /** Ile „(” przed kursorem nie ma pary ani przed, ani za kursorem: w „sqrt(12|)” nawias już domyka „)” za kursorem.
     * @param {string} before @param {string} after @returns {number} */
    function unclosed(before, after) {
        let free = 0, nest = 0;
        for (const ch of after) { if (ch === '(') nest++; else if (ch === ')') { if (nest) nest--; else free++; } }
        return (before.match(/\(/g) || []).length - (before.match(/\)/g) || []).length - free;
    }

    /** Zwraca indeks ostatniego niedomkniętego „(” w before (uwzględniając domknięcia w after), albo -1.
     * @param {string} before @param {string} after @returns {number} */
    function _lastUnclosedOpen(before, after) {
        let free = 0, nest = 0;
        for (const ch of after) { if (ch === '(') nest++; else if (ch === ')') { if (nest) nest--; else free++; } }
        let skip = free, depth = 0;
        for (let i = before.length - 1; i >= 0; i--) {
            const ch = before.charAt(i);
            if (ch === ')') depth++;
            else if (ch === '(') {
                if (depth > 0) depth--;
                else if (skip > 0) skip--;
                else return i;
            }
        }
        return -1;
    }

    /** Wspólne listy nazw funkcji (jedno źródło dla FN_BEFORE_OPEN_RE, EMPTY_TPL_RES, _isInvisibleClose, incompleteHint). */
    const TRIG_LOG_FN_ALT = 'arccosec|arccsc|arcsec|arcsin|arccos|arcctg|arctgh|arcoth|arctg|arctan|arsinh|arcosh|artgh|artanh|arsech|arcsch|sinh|cosh|tanh|tgh|ctgh|coth|sech|csch|cosec|csc|sin|cos|ctg|cot|tg|tan|sec|sign|sgn|ln|log(?:_(?:\\d+|□))?';
    const EXTRA_FN_ALT = 'sqrt|cbrt|abs|round|floor|ceil|min|max|avg|suma|sum|mediana|odchylenie|wariancja|nwd|nww|det|tr|rank|inv';
    const ALL_FN_ALT = TRIG_LOG_FN_ALT + '|' + EXTRA_FN_ALT;
    /** Nazwa funkcji/pierwiastka stojąca tuż przed „(” — klawisz □/□ nie zamyka jej nawiasu. */
    const FN_BEFORE_OPEN_RE = new RegExp('(?:(?:^|[^a-zA-Z])(?:' + ALL_FN_ALT + ')(?:\\^2)?|[√∛∜])\\s*$', 'i');

    /** Szuka początku ogona potęgowego w before (np. „2^(3)”, „(8)^(1/(3))”, „2^2”, „2²”), żeby ponowne □ⁿ owinęło go w nawias: (2^(3))^(□).
     * @param {string} b @returns {number} -1 gdy before nie kończy się potęgą */
    function _trailingPowerStart(b) {
        const len = b.length;
        if (!len) return -1;
        let baseEnd = -1;
        if (/[²³]$/.test(b)) {
            baseEnd = len - 1;
        } else {
            let expStart = -1;
            if (b.charAt(len - 1) === ')') {
                const open = _matchingOpen(b, len - 1);
                if (open > 0 && b.charAt(open - 1) === '^') expStart = open - 1;
            } else {
                const m = /\^(?:\d+|[a-zA-Z]|π)$/.exec(b);
                if (m) expStart = m.index;
            }
            if (expStart <= 0) return -1;
            baseEnd = expStart;
        }
        if (baseEnd <= 0) return -1;
        if (b.charAt(baseEnd - 1) === ')') {
            const open = _matchingOpen(b, baseEnd - 1);
            if (open < 0) return -1;
            // [EN] Funkcja/pierwiastek przed „(” (sin(x)^2, sqrt(x)^2, log_2(x)^2, ∛(x)^2): obejmij całą nazwę funkcji
            const fnM = FN_BEFORE_OPEN_RE.exec(b.slice(0, open));
            if (fnM) return open - fnM[0].length + (/^[^a-zA-Z√∛∜]/.test(fnM[0]) ? 1 : 0);
            return open;
        }
        const mBase = /(?:\d+(?:[.,]\d+)?|[a-zA-Z]|π|e)$/.exec(b.slice(0, baseEnd));
        return mBase ? mBase.index : -1;
    }

    /** Szuka domykającego „)” pasującego do „(” na openIdx; -1 gdy bez pary.
     * @param {string} v @param {number} openIdx @returns {number} */
    function _matchingClose(v, openIdx) {
        let depth = 0;
        for (let i = openIdx; i < v.length; i++) {
            const ch = v.charAt(i);
            if (ch === '(') depth++;
            else if (ch === ')') {
                depth--;
                if (depth === 0) return i;
            }
        }
        return -1;
    }

    /** Jeśli s zaczyna się gołym ułamkiem szablonowym „(A)/(B)”, zwraca indeks tuż za nim; inaczej -1.
     * @param {string} s @returns {number} */
    function _leadingBareFracEnd(s) {
        if (!s || s.charAt(0) !== '(') return -1;
        const mid = _matchingClose(s, 0);
        if (mid < 0 || s.charAt(mid + 1) !== '/' || s.charAt(mid + 2) !== '(') return -1;
        const end = _matchingClose(s, mid + 2);
        return end >= 0 ? end + 1 : -1;
    }

    /** Jeśli s zaczyna się osłoniętym ułamkiem „((A)/(B))” bez potęgi/silni/pochodnej na końcu, zwraca indeks tuż za nim; inaczej -1.
     * @param {string} s @returns {number} */
    function _leadingWrappedFracEnd(s) {
        if (!s || s.charAt(0) !== '(') return -1;
        const end = _matchingClose(s, 0);
        if (end < 0) return -1;
        if (!_isWrappedFrac(s.slice(1, end))) return -1;
        if (/^\s*[\^²³!′]/.test(s.slice(end + 1))) return -1;
        return end + 1;
    }

    /** Jeśli b kończy się gołym ułamkiem szablonowym „(A)/(B)” (albo „1/(B)”), zwraca indeks jego początku; inaczej -1.
     * @param {string} b @returns {number} */
    function _trailingBareFracStart(b) {
        const len = b.length;
        if (len < 5 || b.charAt(len - 1) !== ')') return -1;
        const denOpen = _matchingOpen(b, len - 1);
        if (denOpen < 2 || b.charAt(denOpen - 1) !== '/') return -1;
        if (b.charAt(denOpen - 2) === ')') {
            const numOpen = _matchingOpen(b, denOpen - 2);
            return numOpen >= 0 ? numOpen : -1;
        }
        const mNum = /(?:^|[^a-zA-Z0-9_.)])(\d+(?:[.,]\d+)?|[a-zA-Z]|π)$/.exec(b.slice(0, denOpen - 1));
        return mNum ? (denOpen - 1 - mNum[1].length) : -1;
    }

    /** Jeśli przed kursorem nic już nie wymaga osłony ułamka „((A)/(B))” za kursorem, zdejmuje zewnętrzny nawias.
     * @param {string} before @param {string} after @returns {string} */
    function _unwrapAfterIfSafe(before, after) {
        const wEnd = _leadingWrappedFracEnd(after);
        if (wEnd < 0) return after;
        if (!before || /(?:^|[+−\-=<>≤≥≠;(])\s*$/.test(before)) {
            return after.slice(1, wEnd - 1) + after.slice(wEnd);
        }
        return after;
    }

    /** Tekst kończy się atomem (liczba, zmienna, „)”, domknięty „|”…): szablon może wziąć go jako pierwsze pole. */
    const ATOM_END = /[0-9a-zA-Z)\]π!°∞²³]$/;
    /** @param {string} b @returns {boolean} */
    function _endsWithAtom(b) {
        if (ATOM_END.test(b)) return true;
        if (b.endsWith('|')) {
            const bars = (b.match(/\|/g) || []).length;
            return bars >= 2 && bars % 2 === 0;
        }
        return false;
    }
    /** Szablony zaczynające się od wieloliterowej nazwy/funkcji (nie pojedyncza zmienna x, n, e). */
    const WORD_OR_FN_TPL = /^(?:[a-zA-ZąćęłńóśźżĄĆĘŁŃÓŚŹŻ]{2,}|[a-zA-Z][_(^]|d\/d)/; // [EN] d/dx □ to też polecenie
    /** Polecenia słowne (rozdzielane spacją także po cyfrze/nawiasie). */
    const CMD_START_RE = /^(?:(?:lim|pochodna|całka|rozwiąż|uprość|rozłóż|miejsca|delta|wierzchołek|postać|dzielniki|czy|styczna|pole|ciąg|odwrotna|wyznacznik|transpozycja|rząd|ślad|gauss|cramer)\b|d\/d|d\^\d+\/d)/i; // [EN] d/dx, d^2/dx^2 też jako polecenie

    /** Wylicza surowy tekst do wstawienia (z ewentualnymi □).
     * @param {Key | NonNullable<Key['alts']>[number]} key @param {string} before @param {string} [after] tekst za kursorem
     * @returns {string} */
    function insertText(key, before, after = '') {
        const smart = /** @type {Key} */ (key).smart;
        const b = String(before || '');
        const hasAtom = _endsWithAtom(b);
        if (smart === 'frac') {
            // [EN] po ×, :, /, ^ ułamek w nawiasie — inaczej parser czyta A×(□)/(□) jako (A×□)/□ (jedna kreska; przy : i / inna wartość)
            if (!hasAtom && /[*×·:÷/^]\s*$/.test(b)) return '((' + SLOT + ')/(' + SLOT + '))';
            if (!hasAtom) return '(' + SLOT + ')/(' + SLOT + ')';
            const openIdx = _lastUnclosedOpen(b, after);
            if (openIdx >= 0 && !FN_BEFORE_OPEN_RE.test(b.slice(0, openIdx))) return ')/(' + SLOT + ')';
            return '/(' + SLOT + ')';
        }
        if (smart === 'paren') {
            const prev = b.slice(-1);
            // [EN] Ta sama zasada co „()” w standardowej klawiaturze 4×5: domknij po liczbie/zmiennej/„)”/„°”, inaczej otwórz „(”
            return unclosed(b, after) > 0 && /[\d.)a-zA-Zπ∞!²³°]/.test(prev) ? ')' : '(';
        }
        if (smart === 'pow') {
            return hasAtom ? '^(' + SLOT + ')' : SLOT + '^(' + SLOT + ')';
        }
        // [EN] audyt #88: □² / □³ bez podstawy (puste pole, operator, pusty wykładnik) wstawiają □^2 / □^3 zamiast gołego ^2
        if (smart === 'pow2' || smart === 'pow3') {
            const exp = smart === 'pow2' ? '^2' : '^3';
            return hasAtom ? exp : SLOT + exp;
        }
        if (smart === 'sub') {
            if (/[a-zA-Z]$/.test(b)) return '_' + SLOT;
            return hasAtom ? ' ' + SLOT + '_' + SLOT : SLOT + '_' + SLOT;
        }
        const t = key.tpl || key.ins || '';
        // [EN] szablon od □ („□° na rad”, „□ na bin”) po liczbie bierze ją jako pierwsze pole — jak potęga □ⁿ (audyt #69)
        if (hasAtom && t.charAt(0) === SLOT) return t.slice(1);
        // [EN] nie sklejaj zmiennej z nazwą funkcji („2n” + √□ → „2n sqrt(□)”, nie „2nsqrt(□)” — błąd jednostki „nsqrt”, pochodna/całka xsin)
        if (WORD_OR_FN_TPL.test(t) && (/[a-zA-Z]$/.test(b) || (hasAtom && CMD_START_RE.test(t)))) return ' ' + t;
        // [EN] odwrotność 1/(□) po atomie lub operatorze mnożenia/dzielenia dostaje osłonę (1/(□)), inaczej 2×1/(□) = (2·1)/□
        if (t === '1/(' + SLOT + ')') {
            if (hasAtom) return '×(1/(' + SLOT + '))';
            if (/[*×·:÷/^]\s*$/.test(b)) return '(1/(' + SLOT + '))';
        }
        // [EN] inne szablony zaczynające się od cyfry po atomie nie mogą skleić „2n1…” ani „51…”
        if (key.tpl && /^\d/.test(t) && hasAtom) return '×' + t;
        return t;
    }

    /** Wstawia szablon lub tekst w miejscu kursora/zaznaczenia, podmieniając aktywne □ i ustawiając zaznaczenie na pierwszym nowym □.
     *  Pilnuje granic ułamków i potęg: nie pozwala, żeby wpis przed „(A)/(B)” wpadł do licznika, a potęga/silnia za „(A)/(B)” wpadła do mianownika.
     * @param {string} value @param {number} selStart @param {number} selEnd @param {Key | NonNullable<Key['alts']>[number]} key
     * @returns {{ value: string, selStart: number, selEnd: number }} */
    const AUTO_EXIT_OPS = new Set(['+', '-', '−', '=', '<', '>', '≤', '≥', '≠', '*', '×', '·', '÷']);

    /** Znajduje pasujący „(” dla „)” na indeksie closeIdx. @param {string} v @param {number} closeIdx */
    function _matchingOpen(v, closeIdx) {
        let d = 0;
        for (let i = closeIdx; i >= 0; i--) {
            if (v[i] === ')') d++;
            else if (v[i] === '(') { if (--d === 0) return i; }
        }
        return -1;
    }

    /** Gdy kursor stoi przed „=” (np. w szablonie układu „7|=□; □=□”), „=” przechodzi za znak i zaznacza prawe □ zamiast dublować „==” (audyt #88).
     * @param {string} v @param {number} s @param {string} ch */
    function _tryOvertypeEq(v, s, ch) {
        if (ch !== '=' || v.charAt(s) !== '=' || (s > 0 && v.charAt(s - 1) === '=')) return null;
        const nextPos = s + 1;
        if (v.charAt(nextPos) === SLOT) return { value: v, selStart: nextPos, selEnd: nextPos + 1 };
        return { value: v, selStart: nextPos, selEnd: nextPos };
    }

    /** Gdy kursor stoi przed „)” a wszystkie „(” są już domknięte, „)” przechodzi za nawias zamiast dublować.
     * @param {string} v @param {number} s @param {string} ch */
    function _tryOvertypeParen(v, s, ch) {
        if (ch !== ')' || v.charAt(s) !== ')') return null;
        let bal = 0;
        for (let i = 0; i < v.length; i++) {
            if (v[i] === '(') bal++;
            else if (v[i] === ')') bal--;
        }
        return bal <= 0 ? { value: v, selStart: s + 1, selEnd: s + 1 } : null;
    }

    /** Czysto liczbowa potęga/indeks ^(2|) lub _(1|) wychodzi przed dopisaniem operatora/relacji.
     * @param {string} v @param {number} s @param {string} ch */
    function _shouldAutoExitSupSub(v, s, ch) {
        return AUTO_EXIT_OPS.has(ch) && _atNumericSupSubEnd(v, s);
    }

    /** Kursor na końcu czysto liczbowej potęgi/indeksu ^(2|) lub _(1|) (bez log_).
     * @param {string} v @param {number} s */
    function _atNumericSupSubEnd(v, s) {
        if (v.charAt(s) !== ')') return false;
        const open = _matchingOpen(v, s);
        if (open < 1) return false;
        const pre = v.charAt(open - 1);
        if (pre !== '^' && (pre !== '_' || /log_$/i.test(v.slice(0, open)))) return false;
        const inner = v.slice(open + 1, s);
        return /^[−-]?\d+(?:[.,]\d+)?$/.test(inner);
    }

    /** Pole wykładnika, mianownika lub indeksu: jego „(” dokłada samo ^ / _, człowiek go nie pisał.
     * @param {string} v @param {number} open */
    function _isFieldOpen(v, open) {
        const p = v.charAt(open - 1);
        return open > 0 && (p === '^' || p === '/' || p === '_');
    }

    /** Najbliższy „)” domykający grupę, w której stoi kursor (−1 = poza nawiasami).
     * @param {string} v @param {number} s */
    function _enclosingClose(v, s) {
        let d = 0;
        for (let i = s; i < v.length; i++) {
            if (v[i] === '(') d++;
            else if (v[i] === ')') { if (d === 0) return i; d--; }
        }
        return -1;
    }

    /** Fizyczne „)” zamyka nawias otwarty przez człowieka: przechodzi przez pola ^ / _, w których stoi kursor. Zostaje tuż za
     *  nim, bo 2/(2+3)^2 to 2/((2+3)^2); pole kończy dopiero następny znak (fieldEnds). null = zwykłe zachowanie.
     * @param {string} v @param {number} s */
    function _physicalCloseParen(v, s) {
        let pos = s, crossed = false;
        for (;;) {
            const c = _enclosingClose(v, pos);
            if (c < 0) return null;
            const open = _matchingOpen(v, c);
            if (_isFieldOpen(v, open) && !/log_$/i.test(v.slice(0, open))) { pos = c + 1; crossed = true; continue; } // [EN] log_( pisze człowiek
            return crossed ? c + 1 : null;
        }
    }

    /** Zapis naukowy jak w silniku: 2e-3, 1,6E5. SCI_OPEN_RE: w trakcie pisania (2e|), więc „−” należy jeszcze do liczby. */
    const SCI_RE = /(^|[^\w.,])\d+(?:[.,]\d+)?e[+−-]?\d+(?![\w.,])/gi;
    const SCI_OPEN_RE = /(?:^|[^\w.,])\d+(?:[.,]\d+)?e$/i;
    /** Iloraz gotowych wartości: liczby i „#”, z potęgą, silnią i %. (?![\d.,]) — jedna liczba pasuje w jeden sposób, więc długa nie zawiesza pola. */
    const FINISHED_RE = (() => {
        const value = '(?:(?:\\d+(?:[.,]\\d*)?|[.,]\\d+)(?![\\d.,])|#)';
        const product = '[−-]?(?:' + value + '(?:[!%°²³]|\\^[−-]?' + value + ')*)+';
        return new RegExp('^' + product + '(?:/' + product + ')*$');
    })();

    /** Działanie bez gołej zmiennej, które pisząc liniowo uważa się za skończone: 2, −3, 2e-3, 2^(3), 3!, sqrt(4), (1)/(3), (x+1)^(2).
     *  Nawias człowieka zamyka też zmienną, sama zmienna (x, 2x, sin(x)) albo działanie w polu (2+3) — nie.
     * @param {string} text */
    function _isFinishedOperand(text) {
        // [EN] # = gotowa wartość, ? = zmienna poza nawiasem człowieka
        let s = text.replace(SCI_RE, '$1#').replace(/[a-ząćęłńóśźż]+/gi, (w) => (/^(?:pi|inf|e)$/i.test(w) ? '#' : w)).replace(/[π∞]/g, '#'), prev = '';
        /** @param {string} t */
        const sign = (t) => (/[a-ząćęłńóśźż?]/i.test(t) ? '?' : '#');
        while (s !== prev) { // [EN] od najgłębszego nawiasu; najpierw wszystkie potęgi i podstawy, żeby sin^(2)(30) i log_(1/(2))(8) były funkcją
            prev = s;
            s = s.replace(/([\^_/])\(([^()]*)\)/g, (_m, op, inner) => op + sign(inner));
            if (s !== prev) continue;
            s = s.replace(/(?:\b[CVP]|(?:[a-zA-Z]{3,}|ln|tg|tr|[√∛∜])(?:_(?:\d+|#))?(?:\^(?:\d+|#))?)\(([^()]*)\)/g, (_m, inner) => sign(inner))
                .replace(/\(([^()]*)\)(\/?)/g, (_m, inner, slash) => (slash ? sign(inner) : '#') + slash);
        }
        return FINISHED_RE.test(s);
    }

    /** Czy znak ch wpisany z klawiatury na końcu pola wychodzi z niego (jedna reguła dla tekstu i drzewa MATM0_FTREE).
     *  Działanie kończy pole z gotową liczbą albo nawiasem człowieka: 3/(4|)+2/5 → 3/4 + 2/5, a symbol zostaje: x^(n|)+1 → x^(n+1).
     *  Spacja, relacja i „;” kończą każde niepuste pole, bo w ułamku ani w potędze nie mają sensu (2^(x|)=8).
     *  Klawisze na ekranie zostają przy okienkach (□/□ + „+” pisze w mianowniku) — tam człowiek widzi, gdzie pisze.
     * @param {'exp'|'den'|'sub'} kind @param {string} text treść pola @param {string} ch
     * @param {boolean} [midEdit] człowiek wrócił kursorem do pola, za którym coś już stoi: (1)/(2|)+5 — działanie dopisuje się w polu */
    function fieldEnds(kind, text, ch, midEdit) {
        const t = text.trim();
        if (!t || t.indexOf(SLOT) >= 0 || /[+\-−×·*÷:/^(=<>≤≥≠,;]$/.test(t)) return false;
        if (/^[\s=<>≤≥≠;]$/.test(ch)) return true;
        if (/^[+\-−*×·÷:/]$/.test(ch)) return !midEdit && !(/[+\-−]/.test(ch) && SCI_OPEN_RE.test(t)) && _isFinishedOperand(t);
        if (ch === '(' && kind !== 'den' && /^[−-]?\d+(?:[.,]\d+)?$/.test(t)) return true;
        return kind === 'exp' && /^[(\da-ząćęłńóśźżπ]$/i.test(ch) && t.charAt(0) === '(' && _matchingClose(t, 0) === t.length - 1; // [EN] e^(2)x
    }

    /** Miejsce za ostatnim polem, które znak ch kończy (= s, gdy nie ma czego opuścić).
     * @param {string} v @param {number} s @param {string} ch @param {boolean} [moved] kursor przyszedł tu strzałką albo stuknięciem, nie pisaniem */
    function _physicalFieldExit(v, s, ch, moved) {
        let to = s;
        while (v.charAt(to) === ')') {
            const open = _matchingOpen(v, to);
            if (!_isFieldOpen(v, open) || (ch !== ' ' && /log_$/i.test(v.slice(0, open)))) break;
            const p = v.charAt(open - 1), hasNext = /^\s*[^\s);]/.test(v.slice(to + 1));
            if (!fieldEnds(p === '^' ? 'exp' : p === '/' ? 'den' : 'sub', v.slice(open + 1, to), ch, moved && hasNext)) break;
            to++;
            if (p === '/' && v.charAt(to) === ')') { // osłona ułamka po „:” — 6 : ((3)/(4|)) kończy się razem z mianownikiem
                const wrap = _matchingOpen(v, to);
                if (_isColonShield(v, wrap, to)) to++;
            }
        }
        return to;
    }

    /** Nawias open…close to osłona ułamka za „:” — 6 : ((3)/(4)). @param {string} v @param {number} open @param {number} close */
    function _isColonShield(v, open, close) {
        return open > 0 && /:\s*[−-]?\s*$/.test(v.slice(0, open)) && _isWrappedFrac(v.slice(open + 1, close).trimEnd());
    }

    /** Czy w bieżącym składniku sumy jest jednostka: „2000 W ”, „60 km / 1 ” — tam spacje rozstrzygają o kolejności działań.
     *  Sklejona litera (2x, 3a) to zmienna, chyba że to jednostka m, s, h, g, l, t; funkcja (2 sin(x)) też nie jest jednostką.
     * @param {string} before */
    function _unitInTerm(before) {
        let d = 0, i = before.length - 1;
        for (; i >= 0; i--) {
            const c = before.charAt(i);
            if (c === ')') d++;
            else if (c === '(' && --d < 0) break;
            else if (!d && /[+\-−=<>≤≥≠;]/.test(c)) break;
        }
        return /[\d)²³]\s*(?:[°€£$Ωω\u2126%]|(?!pi\b)[a-zA-ZÀ-ſ]{2,}(?![a-zA-ZÀ-ſ(_]|\^\([^()]*\)\()|[A-Z](?![a-zA-ZÀ-ſ])|[mshglt](?![a-zA-ZÀ-ſ]))|[\d)²³]\s+[a-wł](?![a-zA-ZÀ-ſ])/.test(before.slice(i + 1));
    }

    /** „3 / 2 ^ 2”: potęga należy do ostatniej liczby, więc wraca do pola, z którego wyszła spacja: 3/(2) → 3/(2^(□)), 2^(3) → 2^(3^(□)).
     * @param {string} b tekst do kursora, bez spacji na końcu @param {string} after
     * @returns {{ value: string, selStart: number, selEnd: number } | null} */
    function _powerInsideField(b, after) {
        let at = b.length, open = -1;
        while (b.charAt(at - 1) === ')') {
            const o = _matchingOpen(b, at - 1);
            if (o < 1 || !/[/^]/.test(b.charAt(o - 1))) break;
            open = o;
            at--;
        }
        if (open < 0) return null;
        let text = b;
        const inner = b.slice(open + 1, at);
        let d = 0, op = false;
        for (let i = 0; i < inner.length; i++) {
            const c = inner.charAt(i);
            if (c === '(') d++; else if (c === ')') d--;
            else if (!d && i && /[+\-−*×·÷:/]/.test(c)) op = true;
        }
        if (op) { text = b.slice(0, open) + '((' + inner + ')' + b.slice(at); at += 2; } // wklejone 3/(2+1) ^ 2 = 3/((2+1)^2)
        return insertTemplate(text + after, at, at, { label: '□^□', smart: 'pow' });
    }

    /** Ułamek za „:” dostaje osłonę jak z drzewa wzorów: 6 : 3 + „/” → 6 : ((3)/(□)), inaczej rysunek i wynik znaczą co innego. Godzina 14:30 zostaje.
     * @param {string} v @param {number} s @param {number} e
     * @returns {{ value: string, selStart: number, selEnd: number } | null} */
    function _fracAfterColon(v, s, e) {
        const b = v.slice(0, s);
        if (/(?:^|[^\d.,/)*×·÷:^])(?:[01]?\d|2[0-4]):[0-5]\d$/.test(b) || /[=;]/.test(b)) return null;
        let d = 0, i = b.length - 1;
        for (; i >= 0; i--) {
            const c = b.charAt(i);
            if (c === ')') d++;
            else if (c === '(') { if (--d < 0) return null; }
            else if (!d && c === ':') break;
        }
        if (i < 0) return null;
        const lead = /^\s*[−-]?\s*/.exec(b.slice(i + 1)), from = i + 1 + (lead ? lead[0].length : 0), num = b.slice(from);
        if (!num || num.indexOf(SLOT) >= 0 || /[\s+\-−*×·÷]/.test(num.replace(/\([^()]*(?:\([^()]*\)[^()]*)*\)/g, '')) || !_endsWithAtom(num)) return null;
        const full = num.charAt(0) === '(' && _matchingClose(num, 0) === num.length - 1;
        const head = b.slice(0, from) + '(' + (full ? num : '(' + num + ')') + '/(';
        return { value: head + SLOT + '))' + v.slice(e), selStart: head.length, selEnd: head.length + 1 };
    }

    function insertTemplate(value, selStart, selEnd, key) {
        if (key && !key.smart && key.tpl == null && typeof key.ins === 'string' && key.ins.length === 1) {
            const v0 = String(value || '');
            const s0 = Math.max(0, Math.min(selStart, v0.length));
            const e0 = Math.max(s0, Math.min(selEnd, v0.length));
            if (s0 === e0) {
                const over = _tryOvertypeParen(v0, s0, key.ins) || _tryOvertypeEq(v0, s0, key.ins);
                if (over) return over;
                if (_shouldAutoExitSupSub(v0, s0, key.ins)) { selStart = s0 + 1; selEnd = s0 + 1; }
            }
        }
        const v = String(value || '');
        let start = Math.max(0, Math.min(selStart, v.length));
        let end = Math.max(start, Math.min(selEnd, v.length));
        if (start === end) {
            if (v.charAt(start) === SLOT) end = start + 1;
            else if (start > 0 && v.charAt(start - 1) === SLOT) start = start - 1;
        }
        let before = v.slice(0, start);
        let after = v.slice(end);
        const smart = /** @type {Key} */ (key).smart;
        const isPowKey = smart === 'pow' || smart === 'pow2' || smart === 'pow3' || key.ins === '^2' || key.ins === '^3';
        const isFactKey = key.ins === '!';
        // [EN] Potęga na potędze (2^(3) + □ⁿ → (2^(3))^(□), sin(x)^2 + □ⁿ → (sin(x)^2)^(□)): nawias jest jednoznaczny
        let wrappedBefore = false;
        if (smart === 'pow') {
            const pStart = _trailingPowerStart(before);
            if (pStart >= 0) {
                before = before.slice(0, pStart) + '(' + before.slice(pStart) + ')';
                start = before.length;
                wrappedBefore = true;
            }
        }
        // [EN] Potęga lub silnia zaraz za gołym ułamkiem „(A)/(B)|” obejmuje cały ułamek „((A)/(B))^…” zamiast wpadać do mianownika
        if (!wrappedBefore && (isPowKey || isFactKey)) {
            const fStart = _trailingBareFracStart(before);
            if (fStart >= 0) {
                before = before.slice(0, fStart) + '(' + before.slice(fStart) + ')';
                start = before.length;
            }
        }
        let ins = insertText(key, before, after);
        // [EN] Polecenie przedrostkowe kończące się „ □” (lim n→∞ □, całka □, pochodna □, Σ(…) □, rozwiąż □) przed gotowym wyrażeniem
        //      obejmuje to wyrażenie bez dokładania pustego □ do licznika (nagranie Mateusza 2026-12-13)
        if (key.tpl && ins.endsWith(' ' + SLOT) && /(?:^|;)\s*$/.test(before) && /^\s*[0-9a-zA-ZąćęłńóśźżĄĆĘŁŃÓŚŹŻ(√∛∜|π∞−-]/.test(after)) {
            ins = ins.slice(0, -1);
            after = after.replace(/^\s+/, '');
        }
        // [EN] Cyfra wpisana bezpośrednio za domkniętym klockiem „)” ((1)/(2)| + 6, sqrt(4)| + 6, x^(2)| + 6):
        //      wstawia „×”, żeby rysunek i parser nie traciły składni „)6”
        if (!key.tpl && !smart && /^[0-9]$/.test(ins) && before.endsWith(')')) {
            ins = '×' + ins;
        }
        // [EN] Granica przed ułamkiem „|(A)/(B)”: czynnik/operator mnożenia/dzielenia osłania ułamek jako „((A)/(B))”,
        //      żeby wpis nie został wciągnięty do licznika; operator dodawania/relacji zdejmuje wcześniejszą osłonę.
        const leadBare = _leadingBareFracEnd(after);
        if (leadBare > 0) {
            const safeBeforeFrac = !ins || ins === '(' || ins === ')' || ins === SLOT ||
                /^[+−\-=<>≤≥≠;,\s]+$/.test(ins) ||
                (/\s$/.test(ins) && (CMD_START_RE.test(ins.trim()) || /^Σ\(/.test(ins.trim())));
            if (!safeBeforeFrac) {
                after = '(' + after.slice(0, leadBare) + ')' + after.slice(leadBare);
            }
        } else {
            const leadWrap = _leadingWrappedFracEnd(after);
            if (leadWrap > 0 && /^[+−\-=<>≤≥≠;]\s*$/.test(ins)) {
                after = after.slice(1, leadWrap - 1) + after.slice(leadWrap);
            }
        }
        const next = before + ins + after;
        const slotIdx = ins.indexOf(SLOT);
        if (slotIdx >= 0) {
            return { value: next, selStart: start + slotIdx, selEnd: start + slotIdx + 1 };
        }
        const pos = start + ins.length;
        return { value: next, selStart: pos, selEnd: pos };
    }

    /** Przesuwa kursor w lewo/prawo: jeśli w danym kierunku jest pole □ — skacze na nie i je zaznacza; inaczej krok o 1 znak.
     * @param {string} value @param {number} selStart @param {number} selEnd @param {-1 | 1} dir
     * @returns {{ selStart: number, selEnd: number }} */
    function moveCursor(value, selStart, selEnd, dir) {
        const v = String(value || '');
        const start = Math.max(0, Math.min(selStart, v.length));
        const end = Math.max(start, Math.min(selEnd, v.length));
        /** @type {number[]} */
        const slots = [];
        for (let i = 0; i < v.length; i++) if (v.charAt(i) === SLOT) slots.push(i);
        if (slots.length) {
            if (dir > 0) {
                for (let i = 0; i < slots.length; i++) {
                    if (slots[i] >= end) return { selStart: slots[i], selEnd: slots[i] + 1 };
                }
            } else {
                for (let i = slots.length - 1; i >= 0; i--) {
                    if (slots[i] < start) return { selStart: slots[i], selEnd: slots[i] + 1 };
                }
            }
        }
        if (start !== end) {
            const edge = dir < 0 ? start : end;
            return { selStart: edge, selEnd: edge };
        }
        // [EN] granica wierszy klamry „; ” to jeden krok: ← z początku wiersza = koniec wiersza wyżej (jak Photomath)
        const sep = dir < 0 ? /;\s*$/.exec(v.slice(0, start)) : /^\s*;\s*/.exec(v.slice(start));
        if (sep && _topSemi(v, dir < 0 ? sep.index : start + sep[0].indexOf(';'))) return dir < 0 ? { selStart: sep.index, selEnd: sep.index } : { selStart: start + sep[0].length, selEnd: start + sep[0].length };
        const pos = Math.max(0, Math.min(v.length, start + dir));
        return { selStart: pos, selEnd: pos };
    }
    /** „;” na poziomie 0 nawiasów = granica wierszy klamry (C(5;2) i |2 3; 1 −1| to nie wiersze) @param {string} v @param {number} i */
    function _topSemi(v, i) {
        let d = 0, bars = 0;
        for (let k = 0; k < i; k++) { const c = v[k]; if ('([{'.includes(c)) d++; else if (')]}'.includes(c)) d--; else if (c === '|') bars++; }
        return v[i] === ';' && !d && bars % 2 === 0;
    }

    // Wzorce pustych szablonów do czystego usuwania jednym ⌫ w trybie fallback (kolejność: dłuższe/złożone najpierw)
    const EMPTY_TPL_RES = [
        /całka □ od □ do □/g,
        /pole pod □ od □ do □/g,
        /pole między □ i □/g,
        /pochodna rzędu □ z □/g,
        /d(?:\^2)?\/d(?:[a-z]|□)(?:\^2)? □/g,
        /ciąg □; □; □; □/g,
        /Σ\([a-z]=(?:□\.\.□|1\.\.n)\) □/g,
        /lim (?:[a-z]|□)→(?:□[+-]?|0[+-]?|-?∞) □/g,
        /□=□; □=□/g,
        /a_n=□/g,
        /[CV]\(□; □\)/g,
        /P\(□\)/g,
        /\(□\)\^\(1\/\([^)]+\)\)/g,
        /□\^\(□\)/g,
        /□\^[23]/g,
        /\(\(□\)\/\(□\)\)/g,
        /\(1\/\(□\)\)/g,
        /\(□\)\/\(□\)/g,
        /□ □\/□/g,
        /log_□\(□\)/g,
        /log_□(?=\()/g,
        /□_□/g,
        /_□/g,
        /(?:pochodna|styczna) □ w x=□/g,
        /□ dla x=□/g,
        /czy □ jest pierwsza/g,
        /□°□′(?:□″)?/g,
        /□(?:° na rad| rad na °| na (?:bin|hex|dec))/g,
        /(?:postać kanoniczna|miejsca zerowe|pochodna|całka|rozwiąż|uprość|rozłóż|wierzchołek|delta|dzielniki) □/g,
        /e\^\(□\)/g,
        /1\/\(□\)/g,
        /\(□\)\//g,
        /\/\(□\)/g,
        /\^\(□\)/g,
        // [EN] tylko prawdziwe nazwy funkcji z klawiszy — „458(□)”, „2n(□)” to mnożenie, nie funkcja (nagranie 2026-12-02)
        new RegExp('(?:(?:' + ALL_FN_ALT + ')(?:\\^2)?|[√∛∜])\\(□(?:; □)*\\)', 'g'),
        /\(□\)/g,
    ];

    // Treść zaraz za □ (cyfra, litera, nawias otwierający, funkcja) — nie separator, nie koniec.
    const CONTENT_AFTER_RE = /^[0-9a-zA-ZąćęłńóśźżĄĆĘŁŃÓŚŹŻπ∞(√∛∜|.,]/;

    /** Sprawdza, czy usunięcie wewnętrznego szablonu zostawiło pustą wnękę innego szablonu, gdzie trzeba przywrócić □.
     * @param {string} before @param {string} after @returns {boolean} */
    function _needsRestoredSlot(before, after) {
        if (before.endsWith('(') && (after.startsWith(')') || after.startsWith('; '))) return true;
        if (before.endsWith('; ') && (after.startsWith(')') || after.startsWith('; '))) return true;
        if (before.endsWith('log_') && after.startsWith('(')) return true;
        if (before.endsWith('_') && !after.startsWith('(')) return true;
        if (/(?:lim\s+(?:[a-z]|□)\s*→\S*|d\/d(?:[a-z]|□)|d\^\d\/d[a-z]\^\d|pochodna\s+rzędu(?:\s+\S+\s+z)?|pochodna|całka|rozwiąż|uprość|rozłóż|wierzchołek|delta|dzielniki|styczna|kanoniczna|zerowe|\bczy|\bod|\bdo|\bmiędzy|\bi)\s+$/i.test(before)) return true;
        if (/\.\.[^)]+\)\s+$/.test(before)) return true; // Σ(k=1..n) |
        if (/[a-z]=\s*$/i.test(before) && after.startsWith('..')) return true; // Σ(k=|..5)
        if (/\.\.$/.test(before) && after.startsWith(')')) return true; // Σ(k=1..|)
        if (/(?:\bx=|[a-z]_[a-z0-9]+=)$/i.test(before)) return true;
        if (/[=<>≤≥≠]\s*$/.test(before) && !after.trim()) return true;
        if (!before.trim() && /^\s+(?:na\s+(?:bin|hex|dec)|dla\s+x=)/i.test(after)) return true;
        if (/\d\s+$/.test(before) && after.startsWith('/')) return true;
        return false;
    }

    /** Czy wnętrze ma postać „(…)/(…)” albo „1/(…)” (zewnętrzny nawias ułamka po ×/:/÷/^).
     * @param {string} s @returns {boolean} */
    function _isWrappedFrac(s) {
        if (!s.endsWith(')')) return false;
        if (s.startsWith('1/(')) return _matchingOpen(s, s.length - 1) === 2;
        if (!s.startsWith('(')) return false;
        const mid = _matchingClose(s, 0);
        if (mid < 0 || s.charAt(mid + 1) !== '/' || s.charAt(mid + 2) !== '(') return false;
        return _matchingOpen(s, s.length - 1) === mid + 2;
    }

    const SIMPLE_FN_CLOSE_RE = new RegExp('(?:^|[^a-zA-Z])(?:' + TRIG_LOG_FN_ALT + '|exp)(?:\\^2)?\\s*$', 'i');

    /** Czy „)” na closeIdx jest niewidocznym domknięciem szablonu (√, ułamek, potęga, |…|, indeks, funkcja z prostym argumentem),
     *  a nie zwykłym widocznym nawiasem (65·6) — wtedy ⌫ wchodzi do środka zamiast psuć ukrytą składnię.
     * @param {string} v @param {number} closeIdx @returns {boolean} */
    function _isInvisibleClose(v, closeIdx) {
        const openIdx = _matchingOpen(v, closeIdx);
        if (openIdx < 0) return false;
        const before = v.slice(0, openIdx);
        const inside = v.slice(openIdx + 1, closeIdx);
        const after = v.slice(closeIdx + 1);
        if (/(?:\/|\^|_)\s*$/.test(before)) return true; // mianownik /(…), potęga ^(…), indeks _(…)
        if (/^\s*\//.test(after)) return true; // licznik (…)/
        if (/[*×·:÷/^]\s*$/.test(before) && _isWrappedFrac(inside)) return true; // osłona ((…)/(…)) po operatorze
        if (/(?:(?:^|[^a-zA-Z])(?:sqrt|cbrt|abs)|[√∛∜])\s*$/i.test(before)) return true; // pierwiastek, wartość bezwzględna
        if (/(?:^|[^a-zA-Z])(?:[CV]\s*$)/.test(before) && inside.indexOf(';') >= 0) return true; // C(n; k), V(n; k) rysowane bez nawiasów
        if (/(?:^|[^a-zA-Z])P\s*$/.test(before) && inside.trim()) return true; // P(n) rysowane jako P_n
        if (SIMPLE_FN_CLOSE_RE.test(before) && /^(?:\d+(?:[.,]\d*)?|[a-zA-Z]|π|∞|e)$/.test(inside.trim())) return true; // sin(x) → rysowane jako sin x bez nawiasów
        return false;
    }

    /** Najbliższy otwierający „(” otaczający pozycję pos (−1 = na poziomie głównym).
     * @param {string} v @param {number} pos */
    function _enclosingOpen(v, pos) {
        let d = 0;
        for (let i = pos - 1; i >= 0; i--) {
            if (v[i] === ')') d++;
            else if (v[i] === '(') { if (d === 0) return i; d--; }
        }
        return -1;
    }

    /** Nazwa funkcji z listą argumentów oddzielanych średnikiem (mediana, NWD, avg…). */
    const LIST_FN_OPEN_RE = /(?:^|[^a-zA-ZąćęłńóśźżĄĆĘŁŃÓŚŹŻ])(?:avg|mediana|median|odchylenie|wariancja|min|max|sum|suma|nwd|nww|gcd|lcm)\s*$/i;

    /** Inteligentne kasowanie ⌫: na pustym szablonie usuwa cały szablon (a wewnątrz zewnętrznego szablonu przywraca □);
     *  dla zwykłego zaznaczenia lub tekstu działa jak normalne Backspace.
     * @param {string} value @param {number} selStart @param {number} selEnd
     * @returns {{ value: string, selStart: number, selEnd: number }} */
    function smartBackspace(value, selStart, selEnd) {
        const v = String(value || '');
        const start = Math.max(0, Math.min(selStart, v.length));
        const end = Math.max(start, Math.min(selEnd, v.length));

        const selectedSlot = end === start + 1 && v.charAt(start) === SLOT;
        const prevSlot = start === end && start > 0 && v.charAt(start - 1) === SLOT;
        // [EN] kursor PRZED □ pustego wiersza (rysunek stawia go tam po ←) też kasuje ten wiersz — nagranie 2026-12-12 19:09: wiersz zostawał
        const rowSlot = start === end && v.charAt(start) === SLOT && /(?:^|;)\s*$/.test(v.slice(0, start)) && /^\s*(?:;|$)/.test(v.slice(start + 1));
        if (selectedSlot || prevSlot || rowSlot) {
            const slotIdx = selectedSlot || rowSlot ? start : start - 1;
            // [EN] pusty wiersz klamry (□ sam między „;”) znika razem ze swoim „;” — jeden wiersz = bez klamry
            const rowL = /;\s*$/.exec(v.slice(0, slotIdx)), rowR = /^\s*;\s*/.exec(v.slice(slotIdx + 1));
            if (rowL && /^\s*(?:;|$)/.test(v.slice(slotIdx + 1))) return { value: v.slice(0, rowL.index) + v.slice(slotIdx + 1).replace(/^\s+/, ''), selStart: rowL.index, selEnd: rowL.index };
            if (rowR && !v.slice(0, slotIdx).trim()) return { value: v.slice(slotIdx + 1 + rowR[0].length), selStart: 0, selEnd: 0 };
            // [EN] Pusty mianownik (X)/(□) przy niepustym liczniku: ⌫ cofa kursor na koniec licznika (X|)/(□),
            //      zamiast rozbijać ułamek (jak w Photomacie); dopiero (□)/(□) znika atomowo w EMPTY_TPL_RES.
            if (slotIdx >= 4 && v.slice(slotIdx - 3, slotIdx) === ')/(' && v.charAt(slotIdx + 1) === ')') {
                const numCloseIdx = slotIdx - 3;
                const numOpenIdx = _matchingOpen(v, numCloseIdx);
                if (numOpenIdx >= 0) {
                    const beforeNum = v.slice(0, numOpenIdx);
                    const isNonNumerParen = FN_BEFORE_OPEN_RE.test(beforeNum) ||
                        /(?:\/|\^|_)\s*$/.test(beforeNum) ||
                        /(?:^|[^a-zA-Z])[CVP]\s*$/.test(beforeNum);
                    if (!isNonNumerParen) {
                        const numInner = v.slice(numOpenIdx + 1, numCloseIdx).trim();
                        if (numInner && numInner !== SLOT) {
                            return { value: v, selStart: numCloseIdx, selEnd: numCloseIdx };
                        }
                    }
                }
            }
            // [EN] audyt #88: pusty ogon „; □” w funkcji z listą (mediana(2; 8; [□]), nwd(12; [□])), gdy są już wpisane argumenty,
            //      znika razem ze średnikiem zamiast zostawiać wiszące „mediana(2; 8; )”
            const listSemi = /;\s*$/.exec(v.slice(0, slotIdx));
            if (listSemi && /^\s*(?:;|\))/.test(v.slice(slotIdx + 1))) {
                const listOpen = _enclosingOpen(v, slotIdx);
                if (listOpen >= 0 && LIST_FN_OPEN_RE.test(v.slice(0, listOpen))) {
                    const listClose = _matchingClose(v, listOpen);
                    const listInner = listClose > listOpen ? v.slice(listOpen + 1, listClose) : v.slice(listOpen + 1);
                    const hasFilled = listInner.split(';').some((p) => { const t = p.trim(); return t && t !== SLOT; });
                    if (hasFilled) {
                        return { value: v.slice(0, listSemi.index) + v.slice(slotIdx + 1).replace(/^\s+/, ''), selStart: listSemi.index, selEnd: listSemi.index };
                    }
                }
            }
            for (let r = 0; r < EMPTY_TPL_RES.length; r++) {
                const re = EMPTY_TPL_RES[r];
                re.lastIndex = 0;
                let m;
                while ((m = re.exec(v)) !== null) {
                    const mStart = m.index, mEnd = m.index + m[0].length;
                    if (slotIdx >= mStart && slotIdx < mEnd) {
                        const before = v.slice(0, mStart);
                        const after = v.slice(mEnd);
                        // [EN] szablon kończący się □, za którym stoi treść (lim n→∞ □(n+2)…), nie jest pusty —
                        //      treść jest jego wnętrzem; kasujemy samo □ (nagranie IMG_1324: znikało całe lim)
                        if (m[0].charAt(m[0].length - 1) === SLOT && CONTENT_AFTER_RE.test(after) && m[0] !== 'log_' + SLOT) continue;
                        if (_needsRestoredSlot(before, after)) {
                            const restored = before + SLOT + after;
                            return { value: restored, selStart: mStart, selEnd: mStart + 1 };
                        }
                        // [EN] Osłona ułamka po operatorze (2*((□)/(2)) albo 2*((1)/(□))): po skasowaniu połówki zdejmij pustą zewnętrzną osłonę ((X)) → (X)
                        if (/[*×·:÷/^]\s*\($/.test(before) && /^\([^()]+\)\)/.test(after)) {
                            const nextVal = before.slice(0, -1) + after.slice(0, after.indexOf(')') + 1) + after.slice(after.indexOf(')') + 2);
                            return { value: nextVal, selStart: mStart - 1, selEnd: mStart - 1 };
                        }
                        if (/[*×·:÷/^]\s*\(\([^()]+\)$/.test(before) && after.startsWith(')')) {
                            const openOuter = before.lastIndexOf('((');
                            const nextVal = before.slice(0, openOuter) + before.slice(openOuter + 1) + after.slice(1);
                            return { value: nextVal, selStart: mStart - 1, selEnd: mStart - 1 };
                        }
                        return { value: before + _unwrapAfterIfSafe(before, after), selStart: mStart, selEnd: mStart };
                    }
                }
            }
            // Samotne □ bez otoczki — usuń samo □
            const bSolo = v.slice(0, slotIdx), aSolo = v.slice(slotIdx + 1);
            return { value: bSolo + _unwrapAfterIfSafe(bSolo, aSolo), selStart: slotIdx, selEnd: slotIdx };
        }

        if (end > start) {
            const bSel = v.slice(0, start), aSel = v.slice(end);
            return { value: bSel + _unwrapAfterIfSafe(bSel, aSel), selStart: start, selEnd: start };
        }
        if (start === 0) return { value: v, selStart: 0, selEnd: 0 };
        // [EN] ⌫ z początku niepustego wiersza nie skleja wierszy (Photomath) — kursor idzie na koniec wiersza wyżej
        //      Pusty wiersz (treść skasowana znak po znaku, bez □) znika jak pusty □ — inaczej zostawał „; ” i ⌫ się zacinał
        const rowStart = /;\s*$/.exec(v.slice(0, start));
        if (rowStart && _topSemi(v, rowStart.index)) {
            if (/^\s*(?:;|$)/.test(v.slice(start))) return { value: v.slice(0, rowStart.index) + v.slice(start).replace(/^\s+/, ''), selStart: rowStart.index, selEnd: rowStart.index };
            return { value: v, selStart: rowStart.index, selEnd: rowStart.index };
        }
        // [EN] ⌫ za niewidocznym „)” szablonu (√, ułamek, potęga, |…|) wchodzi do środka zamiast psuć składnię;
        //      ale jeśli kończący się tu szablon jest PUSTY (sqrt(□)|, (□)/(□)|, abs(□)|), pierwsze ⌫ kasuje go od razu (audyt #89).
        if (v.charAt(start - 1) === ')' && _isInvisibleClose(v, start - 1)) {
            const openIdx = _matchingOpen(v, start - 1);
            if (openIdx >= 0 && v.slice(openIdx + 1, start - 1).trim() === SLOT) {
                const slotIn = openIdx + 1 + v.slice(openIdx + 1, start - 1).indexOf(SLOT);
                return smartBackspace(v, slotIn, slotIn + 1);
            }
            return { value: v, selStart: start - 1, selEnd: start - 1 };
        }
        // [EN] skasowany ostatni znak w nawiasie szablonu (/(i) → /()) albo po „; ” w C(5; 2) → C(5; □) — wraca okienko □, zaznaczone
        if (v.charAt(start) === ')' && v.charAt(start - 1) !== '(' &&
            (v.charAt(start - 2) === '(' || (start >= 3 && v.slice(start - 3, start - 1) === '; '))) {
            return { value: v.slice(0, start - 1) + SLOT + v.slice(start), selStart: start - 1, selEnd: start };
        }
        const bOne = v.slice(0, start - 1), aOne = v.slice(start);
        // [EN] ostatni znak wykładnika / indeksu / pierwiastka bez nawiasu (2^3|, log_2|, √9| z klawiatury fizycznej) — wraca zaznaczone □
        //      jak w szablonie z klawiszy; „2^” liczyło się jako 2 i wynik skakał 9 → 2 → 17 (2026-12-16)
        if (/[\^_√]$/.test(bOne) && /^(?:$|[\s+\-−*×·:÷/=<>≤≥≠;,()\]|])/.test(aOne)) {
            return { value: bOne + SLOT + aOne, selStart: start - 1, selEnd: start };
        }
        return { value: bOne + _unwrapAfterIfSafe(bOne, aOne), selStart: start - 1, selEnd: start - 1 };
    }

    /** ↵ (etap klamry): nowy wiersz „; □” za wierszem z kursorem, kursor w nowym wierszu. Pierwszy ↵ robi z pola 2 wiersze —
     *  rysunek stawia przy nich klamrę { (expr-to-latex splitRows): układ równań i funkcja z kilku wzorów mają jeden zapis.
     * @param {string} value @param {number} selStart @param {number} selEnd @returns {{ value: string, selStart: number, selEnd: number }} */
    function newRow(value, selStart, selEnd) {
        const v = String(value || ''), from = Math.max(selStart, selEnd);
        if (!v.trim()) return { value: SLOT + '; ' + SLOT, selStart: 0, selEnd: 1 }; // puste pole: dwa puste wiersze, kursor w pierwszym
        // [EN] audyt #88: wewnątrz funkcji z listą liczb (mediana, NWD, avg…) ↵ dokłada kolejne pole „; □” w nawiasie zamiast łamać na układ
        const listOpen = _enclosingOpen(v, from);
        if (listOpen >= 0 && LIST_FN_OPEN_RE.test(v.slice(0, listOpen))) {
            let depth = 0, argEnd = v.length;
            for (let i = from; i < v.length; i++) {
                const c = v[i];
                if (c === '(') depth++;
                else if (c === ')') { if (depth === 0) { argEnd = i; break; } depth--; }
                else if (c === ';' && depth === 0) { argEnd = i; break; }
            }
            const headL = v.slice(0, argEnd).replace(/\s+$/, '');
            return { value: headL + '; ' + SLOT + v.slice(argEnd), selStart: headL.length + 2, selEnd: headL.length + 3 };
        }
        let d = 0, bars = 0, end = v.length;
        for (let i = 0; i < v.length; i++) { // koniec wiersza z kursorem = następny „;” poza nawiasem (C(5;2) to nie wiersz)
            const c = v[i];
            if ('([{'.includes(c)) d++;
            else if (')]}'.includes(c)) d--;
            else if (c === '|') bars++;
            else if (c === ';' && !d && bars % 2 === 0 && i >= from) { end = i; break; }
        }
        // [EN] funkcja z kilku wzorów z poleceniem: nowy wiersz przed „w punkcie a”, nie za nim (ten sam ogon czyta rysunek)
        const tail = end === v.length && / (?:dla|gdy) /.test(v) ? /\s+w(?:\s+punkcie)?\s+(?:x\s*=\s*)?-?[\d.,/]+\s*\??\s*$/.exec(v) : null;
        if (tail && tail.index >= from) end = tail.index;
        const head = v.slice(0, end).replace(/\s+$/, '');
        return { value: head + '; ' + SLOT + v.slice(end), selStart: head.length + 2, selEnd: head.length + 3 };
    }

    const INCOMPLETE_FN_OPEN_RE = new RegExp('(?:' + ALL_FN_ALT + '|∛|∜)\\(\\s*$', 'i');

    /** Łagodna podpowiedź przy niepełnym zapisie (puste □ albo ewidentnie urwany szablon). Null gdy zapis jest kompletny.
     * @param {string} value @returns {string | null} */
    function incompleteHint(value) {
        const s = String(value || '').trim();
        if (!s) return null;
        if (s.indexOf(SLOT) >= 0) {
            if (s.indexOf('[[') >= 0) return 'Wpisz elementy macierzy';
            if (/lim\s+[a-z]\s*→\s*□/.test(s)) return 'Wpisz punkt granicy';
            if (/lim\s+[a-z]\s*→\S*\s+□/.test(s)) return 'Uzupełnij granicę';
            if (/\(\s*□\s*\)\s*\/\s*\(/.test(s)) return 'Uzupełnij licznik';
            if (/\/\(\s*□\s*\)/.test(s)) return 'Uzupełnij mianownik';
            if (/□\^\(\s*□\s*\)|□\^[23]/.test(s)) return 'Wpisz podstawę';
            if (/\^\(\s*□\s*\)/.test(s)) return 'Wpisz wykładnik';
            if (/(?:sqrt|∛|∜)\(\s*□\s*\)/.test(s) || /\^\(1\/\(\s*□\s*\)\)/.test(s)) return 'Uzupełnij pierwiastek';
            if (/log_□/.test(s)) return 'Wpisz podstawę';
            if (/a_n\s*=\s*□/.test(s)) return 'Wpisz wzór ciągu';
            if (/_□/.test(s)) return 'Wpisz indeks dolny';
            if (/□_/.test(s)) return 'Wpisz literę przed indeksem';
            if (/całka\s+□/.test(s)) return 'Uzupełnij całkę';
            if (/całka\b.*(?:od\s+□|do\s+□)/.test(s)) return 'Wpisz granice';
            if (/(?:\bw|\bdla) x=□\s*$/.test(s) && s.indexOf('□') === s.length - 1) return 'Wpisz punkt x';
            if (/pochodna\s+rzędu\s+□|^\s*d\^□\/d/.test(s)) return 'Wpisz rząd pochodnej';
            if (/pochodna\b.*\bpo\s+□/.test(s) || /^\s*d\/d□/.test(s)) return 'Wpisz zmienną różniczkowania';
            if (/^\s*lim\s+□/.test(s)) return 'Wpisz zmienną granicy';
            if (/pochodna\s+(?:□|druga\s+□|rzędu\s+\S+\s+z\s+□)/.test(s) || /^\s*d(?:\^2)?\/d[a-z](?:\^2)?\s+□/.test(s)) return 'Uzupełnij pochodną';
            if (/^ciąg(?![a-ząćęłńóśźż])/i.test(s)) // [EN] „ciągłość” to nie ciąg (\b w JS nie zna ł)
                return 'Wpisz kolejne wyrazy ciągu';
            if (/(?:Σ|sigma)(?:\s*\(|\s+[a-z]\s*=)/i.test(s)) return 'Uzupełnij granice lub wyrażenie sumy';
            if (/^[CVP]\(/i.test(s)) return 'Wpisz parametry kombinatoryki';
            // [EN] funkcje z listą liczb mają średniki jak układ — wcześniej łapała je reguła układu (audyt #66)
            if (/\b(?:avg|mediana|odchylenie|wariancja|min|max|sum|nwd|nww)\(/i.test(s)) return 'Wpisz liczby w okienka □';
            // [EN] audyt #88: ↵ na pustym polu („□; □”) od razu mówi, że to układ równań
            if (/^□(?:\s*;\s*□)+$/.test(s)) return 'Układ równań — wpisz równania w wiersze';
            if (/(?:^|;)\s*□\s*(?:;|$)/.test(s)) return 'Dokończ pusty wiersz albo skasuj go ⌫';
            if (/□=□;\s*□=□/.test(s) || (/=/.test(s) && /;\s*[^;]*□/.test(s))) return 'Uzupełnij układ równań';
            return 'Uzupełnij pole □';
        }
        if (/(?:^|\s)lim\s+[a-z]\s*→\S*\s*$/.test(s)) return 'Wpisz wyrażenie pod granicą';
        if (/(?:\/|\^)\(\s*$/.test(s)) return 'Dokończ wyrażenie w nawiasie';
        if (INCOMPLETE_FN_OPEN_RE.test(s)) {
            return 'Uzupełnij argument w nawiasie';
        }
        if (/^(?:pochodna|całka|rozwiąż|uprość|rozłóż|wierzchołek|delta|dzielniki|styczna)$/.test(s)) return 'Dokończ wyrażenie';
        // [EN] wiersze klamry bez □: pusty albo urwany wiersz (25−x=; · 25−x=5;) — rysunek ma ducha, podpowiedź mówi, co dalej
        const rows = []; let from = 0;
        for (let i = 0; i < s.length; i++) if (s[i] === ';' && _topSemi(s, i)) { rows.push(s.slice(from, i)); from = i + 1; }
        if (rows.length) {
            rows.push(s.slice(from));
            if (rows.some((r) => !r.trim())) return 'Dokończ pusty wiersz albo skasuj go ⌫';
            if (rows.some((r) => /[+\-−*×·/÷^=<>≤≥≠(]\s*$/.test(r))) return 'Dokończ wiersz';
        }
        return null;
    }

    /** Indeks 0-based aktywnego pola □ pod kursorem/zaznaczeniem, albo -1 gdy kursor nie stoi na □.
     * @param {string} value @param {number} selStart @param {number} selEnd @returns {number} */
    function activeSlotIndex(value, selStart, selEnd) {
        const v = String(value || '');
        const start = Math.max(0, Math.min(selStart, v.length));
        const end = Math.max(start, Math.min(selEnd, v.length));
        let target = -1;
        if (end === start + 1 && v.charAt(start) === SLOT) target = start;
        else if (start === end && v.charAt(start) === SLOT) target = start;
        else if (start === end && start > 0 && v.charAt(start - 1) === SLOT) target = start - 1;
        if (target < 0) return -1;
        let idx = 0;
        for (let i = 0; i < target; i++) if (v.charAt(i) === SLOT) idx++;
        return idx;
    }

    /** Następny (+1, Tab) lub poprzedni (-1, Shift+Tab) slot □ bez pułapki fokusu na końcach.
     * @param {string} value @param {number} selStart @param {number} selEnd @param {-1 | 1} dir
     * @returns {{ selStart: number, selEnd: number } | null} */
    function nextSlot(value, selStart, selEnd, dir) {
        const v = String(value || '');
        const s = Math.max(0, Math.min(selStart, v.length));
        const e = Math.max(s, Math.min(selEnd, v.length));
        const onSlot = s !== e && e === s + 1 && v.charAt(s) === SLOT;
        if (dir >= 0) {
            const from = onSlot ? e : (v.charAt(s) === SLOT ? s : e);
            const idx = v.indexOf(SLOT, from);
            return idx >= 0 ? { selStart: idx, selEnd: idx + 1 } : null;
        }
        const limit = onSlot ? s - 1 : s - 1;
        if (limit < 0) return null;
        const idx = v.lastIndexOf(SLOT, limit);
        return idx >= 0 ? { selStart: idx, selEnd: idx + 1 } : null;
    }

    const INLINE_EQ_MAP = { '<': '≤', '>': '≥', '!': '≠' };

    /** Skróty klawiatury fizycznej (/ ^ _ ( | oraz <= >= != ->) z ochroną jednostek, chemii i zwykłego tekstu.
     * @param {string} value @param {number} selStart @param {number} selEnd @param {string} data
     * @param {{ isSentence?: boolean, isChem?: boolean, isChemPrefix?: boolean, moved?: boolean }} [opts]
     * @returns {{ value: string, selStart: number, selEnd: number } | null} */
    function physicalBeforeInput(value, selStart, selEnd, data, opts) {
        const v = String(value || '');
        const s = Math.max(0, Math.min(selStart, v.length));
        const e = Math.max(s, Math.min(selEnd, v.length));
        const ch = String(data || '');
        const o = opts || {};
        if (ch.length !== 1 || o.isSentence) return null;

        if (s === e) {
            if (ch === '=' && s > 0 && INLINE_EQ_MAP[v.charAt(s - 1)]) {
                const op = INLINE_EQ_MAP[v.charAt(s - 1)], left = v.slice(0, s - 1) + v.slice(s);
                const at = _physicalFieldExit(left, s - 1, op); // [EN] 2^x!=8: „!” nie było silnią, relacja staje za polem
                return { value: left.slice(0, at) + op + left.slice(at), selStart: at + 1, selEnd: at + 1 };
            }
            const overEq = _tryOvertypeEq(v, s, ch);
            if (overEq) return overEq;
            if (ch === '>' && s > 0 && v.charAt(s - 1) === '-' && !o.isChemPrefix) {
                return { value: v.slice(0, s - 1) + '→' + v.slice(e), selStart: s, selEnd: s };
            }
            // [EN] Pisanie liniowe (audyt #77): „)” zamyka nawias człowieka, spacja kończy pole, „(” i „/” za liczbowym
            //      wykładnikiem zaczynają się poza nim — inaczej (1+1/2)^2 = 1,25 i 2^10 mod 7 = 8 bez ostrzeżenia
            const onSlot = v.charAt(s) === SLOT || (s > 0 && v.charAt(s - 1) === SLOT);
            if (ch === ')' && !onSlot) {
                const to = _physicalCloseParen(v, s);
                if (to != null) return { value: v, selStart: to, selEnd: to };
            }
            // [EN] „6 : 3 / 2 ” — spacja stoi jeszcze w osłonie ułamka: potęga wraca do mianownika, każdy inny znak wychodzi za osłonę.
            //      Za osłoną stoi kursor po nawiasie człowieka: 6:(3/2) ^ 2 podnosi cały ułamek.
            const lead = v.slice(0, s).trimEnd();
            if (lead.length < s && lead.endsWith(')') && v.charAt(s) === ')' && _isColonShield(v, _matchingOpen(v, s), s)) {
                if (ch === ' ') return { value: v, selStart: s, selEnd: s };
                if (ch === '^') return _powerInsideField(lead, v.slice(s));
                const out = lead + ') ', rest = v.slice(s + 1), at = out.length;
                return physicalBeforeInput(out + rest, at, at, ch, o) || { value: out + ch + rest, selStart: at + 1, selEnd: at + 1 };
            }
            let to = _physicalFieldExit(v, s, ch, o.moved);
            if (to > s) {
                if (ch === ' ' && _isColonShield(v, _matchingOpen(v, to - 1), to - 1)) to--;
                if (ch === ' ') return { value: v.slice(0, to) + ' ' + v.slice(to), selStart: to + 1, selEnd: to + 1 };
                if (ch === '/') { const colon = _fracAfterColon(v, to, to); if (colon) return colon; }
                return insertTemplate(v, to, to, ch === '(' ? { label: '(□)', tpl: '(□)' }
                    : ch === '/' ? { label: '□/□', smart: 'frac' } // [EN] 1/2/3 = (1/2)/3, x^2/2 = (x²)/2 — kreska ułamkowa za polem, nie w nim
                    : { label: ch, ins: ch });
            }
            if (ch === '|' && v.charAt(s) === ')') {
                const open = _matchingOpen(v, s);
                if (open >= 3 && v.slice(open - 3, open) === 'abs' && (open === 3 || !/[a-zA-Z]/.test(v.charAt(open - 4)))) {
                    const inner = v.slice(open + 1, s);
                    if (inner.indexOf(SLOT) < 0 && !/[+\-−×·*/^(=<>≤≥≠]\s*$/.test(inner)) {
                        return { value: v, selStart: s + 1, selEnd: s + 1 };
                    }
                }
            }
        }

        const before = v.slice(0, s);
        // [EN] „1 / 2” ze spacjami: działanie należy do liczby sprzed spacji, inaczej obok niej stawał pusty ułamek „1 (2)/(□)”.
        //      Przy jednostce („2000 W / 230 V”) i w celu granicy zostaje zwykły znak: spacje rozstrzygają tam o kolejności działań.
        if ((ch === '/' || ch === '^') && s === e && /\S\s+$/.test(before) && !/[+\-−*×·÷:/^(=<>≤≥≠,;]\s+$/.test(before)) {
            if (_unitInTerm(before) || /(?:->|→)\s*\S+\s+$/.test(before)) return null;
            const at = before.trimEnd().length;
            if (ch === '/') { // [EN] „(60 / 2 h) * 3 km”: w nawiasie człowieka spacje zostają, bo odróżniają stawkę od ułamka „(1/2 h)”
                const c = _enclosingClose(v, s), o = c < 0 ? -1 : _matchingOpen(v, c);
                if (o >= 0 && !_isFieldOpen(v, o) && !/[a-zA-Z√∛∜]$/.test(v.slice(0, o))) return null;
            }
            if (ch === '^') {
                const inside = _powerInsideField(v.slice(0, at), v.slice(s));
                if (inside) return inside;
            }
            return physicalBeforeInput(v.slice(0, at) + v.slice(s), at, at, ch, o);
        }
        if (ch === ' ' && /[/^]\(?$/.test(before) && v.charAt(s) === SLOT) return { value: v, selStart: s, selEnd: e };
        if (ch === '/') {
            if (/\d\s*[a-zA-ZÀ-ſΩω]+\s+\/\s*\d[\d.,]*$/.test(before)) return null; // „60 km / 1/2 h”: dalszy ciąg zwykłego zapisu
            // [EN] liczba mieszana „2 3/4” zostaje zwykłym ukośnikiem, jak z klawisza □ □/□ (pole „2 3/(4)” parser odrzuca)
            if (/(?:^|[^\d.,\s])\s*\d+\s+\d+$/.test(before) ||
                /(?:^|[\s(;])d(?:\^\(?\d+\)?)?$/.test(before) || // [EN] Leibniz d/dx, d^2/dx^2 jak z klawisza (było d/(dx) → „Nie rozumiem”)
                /\d\s+[a-zA-ZąćęłńóśźżĄĆĘŁŃÓŚŹŻ]{1,6}$/.test(before) || /[Ωω\u2126]$/.test(before) ||
                /(?:^|[^a-zA-ZąćęłńóśźżĄĆĘŁŃÓŚŹŻ])(?!pi$|inf$)[a-zA-ZąćęłńóśźżĄĆĘŁŃÓŚŹŻ]{2,}$/i.test(before)) {
                return null;
            }
            return _fracAfterColon(v, s, e) || insertTemplate(v, s, e, { label: '□/□', smart: 'frac' });
        }
        if (ch === '^') {
            if (o.isChem || /(?:->|→|⇌)/.test(v)) return null;
            // [EN] Leibniz d^2/dx^2 — ten sam tekst co klawisz d²/dx² (pole d^(2) psuło „/” i rozpoznanie pochodnej)
            if (/(?:^|[\s(;])d$/.test(before) || /(?:^|[\s(;])d\^\d+\/d[a-z]$/.test(before)) return null;
            if (/\d[\d.,]*\s*[a-zA-ZąćęłńóśźżĄĆĘŁŃÓŚŹŻ]+\s*\/\s*[a-zA-Z]{1,4}$/.test(before)) return null;
            if (/(?:^|\s)(?:[A-Z][a-z]?\d+|[A-Z][a-z]+)$/.test(before)) return null;
            return insertTemplate(v, s, e, { label: '□^□', smart: 'pow' });
        }
        if (ch === '_') return insertTemplate(v, s, e, { label: '□_□', smart: 'sub' });
        if (ch === '(' && (s === e || (e === s + 1 && v.charAt(s) === SLOT))) {
            return insertTemplate(v, s, e, { label: '(□)', tpl: '(□)' });
        }
        if (ch === '|') {
            if ((v.split('|').length - 1) % 2 === 1) return null;
            return insertTemplate(v, s, e, { label: '|□|', tpl: 'abs(□)' });
        }
        return null;
    }

    const API = {
        SLOT: SLOT,
        TABS: TABS,
        UTILITY_KEYS: UTILITY_KEYS,
        PAGES: PAGES,
        ABC_VARS: ABC_VARS,
        EQ: EQ,
        shouldAutoReturn: shouldAutoReturn,
        cornerHint: cornerHint,
        insertText: insertText,
        insertTemplate: insertTemplate,
        moveCursor: moveCursor,
        smartBackspace: smartBackspace,
        newRow: newRow,
        nextSlot: nextSlot,
        physicalBeforeInput: physicalBeforeInput,
        fieldEnds: fieldEnds,
        incompleteHint: incompleteHint,
        activeSlotIndex: activeSlotIndex,
        view: view,
        varFor: varFor,
    };
    /** @type {any} */ (typeof window !== 'undefined' ? window : globalThis).MATM0_FKEYS = API;
    if (typeof module !== 'undefined' && module.exports) module.exports = API;
})();
