// @ts-check
(function () {
    'use strict';
    // „Dlaczego” pod każdym krokiem (plan kroków, etap 3c). Jedno zdanie dla ucznia, który słabo zna matematykę:
    // nie CO robimy (to mówi etykieta), tylko PO CO. Teksty z raportów agentów (docs/superpowers/research).
    // Reguła: [wzorzec etykiety, zdanie | (krok, tytuł) => zdanie, tytuł zadania (opcjonalnie)].
    // Kawałki między $…$ to LaTeX (rysowane jak na kartce). Kroki-stwierdzenia (Wynik, Równanie…) — bez zdania.

    /** @typedef {{label: string, math: string, formula?: {id: string, here?: string, litery?: Record<string, string>}, snake?: any, horner?: any, parabola?: any, trig?: any, dens?: any, outer?: any, partsU?: any, rest?: boolean, akcja?: string, par?: Record<string, any>}} Step rest: 1^∞, jedynka wyciągnięta z ułamka */
    // [EN] sprzężenie = ten sam nawias z przeciwnym znakiem (raz suma, raz różnica); powód zależy od celu granicy
    // [EN] bez powtarzania wzoru — wzór jest w dymku pod kolorowym fragmentem (bez dubli)
    // [EN] przy kroku z dymkiem: zdanie mówi o tym zadaniu, dymek o regule (test/step-why.js pilnuje dubli)
    const SAME = 'Licznik i mianownik mnożymy przez to samo, więc wartość ułamka się nie zmienia.';
    const SPRZ_INF = 'Oba pierwiastki rosną bez końca, więc ta różnica to $\\infty-\\infty$. ' + SAME;
    const SPRZ_NUM = 'Ta różnica z pierwiastkiem daje zero po wstawieniu liczby. ' + SAME;
    /** czy rozwiązanie idzie sposobem „Wzór skrócony” (krok z wzorem e-skrocony) @param {Ctx} c */
    const isShortcut = (c) => c.steps.some(x => !!x.formula && x.formula.id === 'e-skrocony');
    /** @type {Record<string, string>} */
    const TAG = {
        '0/0': 'Po wstawieniu wychodzi $\\frac{0}{0}$. Tego nie da się policzyć od razu, więc najpierw przekształcamy wyrażenie.',
        '∞/∞': 'Licznik i mianownik uciekają do nieskończoności ($\\frac{\\infty}{\\infty}$). Nie wiadomo, kto wygra, więc przekształcamy.',
        '∞ − ∞': 'Oba składniki uciekają do nieskończoności ($\\infty-\\infty$). Wynik może być jakikolwiek, więc przekształcamy.',
        '1^∞': 'Podstawa dąży do 1, a wykładnik do nieskończoności ($1^{\\infty}$). Wynik nie musi być 1, liczymy ze wzoru na $e$.',
        '0 · ∞': 'Jedna część dąży do 0, druga rośnie bez końca ($0\\cdot\\infty$). Nie wiadomo, kto wygra, więc przekształcamy.',
    };

    // [EN] krótsze opisy symbolu, gdy krok ma dymek „Symbol nieoznaczony” (morał „więc przekształcamy” jest w dymku)
    /** @type {Record<string, string>} */
    const TAG_SHORT = {
        '0/0': 'Licznik i mianownik zbliżają się do 0 ($\\frac{0}{0}$).',
        '∞/∞': 'Licznik i mianownik uciekają do nieskończoności ($\\frac{\\infty}{\\infty}$).',
        '∞ − ∞': 'Oba składniki uciekają do nieskończoności ($\\infty-\\infty$).',
        '1^∞': 'Podstawa zbliża się do 1, a wykładnik rośnie bez końca ($1^{\\infty}$).',
        '0 · ∞': 'Jedna część zbliża się do 0, a druga rośnie bez końca ($0\\cdot\\infty$).',
    };
    const SUP = '⁰¹²³⁴⁵⁶⁷⁸⁹';
    /** wykładnik potęgi z kroku: (x³)′ → [3, 1], (x^(−1/2))′ → [−1, 2], (x)′ → [1, 1]; null, gdy nie widać @param {string} m @param {RegExp} re */
    function powerOf(m, re) {
        const hit = re.exec(m);
        if (!hit) return null;
        const e = hit[1] || '';
        if (!e) return [1, 1];
        if (e[0] !== '^') return [+[...e].map(ch => SUP.indexOf(ch)).join(''), 1];
        const f = /^\^\((−?)(\d+)(?:\/(\d+))?\)$/.exec(e);
        return f ? [(f[1] ? -1 : 1) * +f[2], f[3] ? +f[3] : 1] : null;
    }
    /** @param {number} p @param {number} q */
    const texRat = (p, q) => q === 1 ? String(p) : (p < 0 ? '-' : '') + '\\frac{' + Math.abs(p) + '}{' + q + '}';
    const POW = /⟦\([a-z](\^\([^)]*\)|[⁰¹²³⁴⁵⁶⁷⁸⁹]*)\)′⟧/, INT_POW = /⟦∫ [a-z](\^\([^)]*\)|[⁰¹²³⁴⁵⁶⁷⁸⁹]*) d[a-z]⟧/;

    /** @typedef {{atInf: boolean, prev: Step | null, next: Step | null, steps: Step[]}} Ctx kontekst: granica w ±∞? kroki obok */
    /** @type {[RegExp, string | ((s: Step, title: string, c: Ctx) => string | null)][]} */
    const RULES = [
        // ── stwierdzenia: bez zdania (ta sama lista co STATEMENTS[0] w js/step-formulas.js; test/step-coverage.js pilnuje zgodności) ──
        [/^(Wynik|Odpowiedź|Punkty|Liczba rzymska|Liczby|Liczba|Liczba w postaci a \+ bi|Macierz|Pochodna|Pierwsza pochodna|Druga pochodna|Trzecia pochodna|Pochodna rzędu \d+|Równanie|Równanie trygonometryczne|Układ równań|Nierówność|Funkcja(?:, po [a-z] \([^)]+\))?|Całka|Pole między wykresami|Pole pod wykresem|Działanie|Wyrażenie|Wynik w przybliżeniu|Wzór ogólny ciągu|Liczę kolejne wyrazy ciągu|Suma szeregu|Rozpisuję składniki sumy|Wyrazy ciągu|Sprawdzam różnice kolejnych wyrazów|Sprawdzam ilorazy kolejnych wyrazów|Sprawdzam drugie różnice|Sprawdzam zależność rekurencyjną|Wzór ogólny ciągu kwadratowego|Kolejny wyraz ciągu|Granica ciągu przy [a-z] → ∞|Niewiadoma jest jedna — rozwiązuję \S+ równanie|Układ nierówności|Układ równań i nierówności|Rozwiązuję (?:pierwszą|drugą|trzecią|czwartą|piątą|szóstą) nierówność|Najpierw rozwiązuję równanie)$/, ''],
        // ── C4d: równania różniczkowe (js/math-ode.js); przed ogólnymi „Wyznaczam …”, „Dzielę przez …” ──
        [/^Rozdzielam zmienne$/, 'Wszystko z $y$ przenoszę do $dy$ po lewej, a wszystko z $x$ do $dx$ po prawej.'],
        [/^Zapisuję y′ jako dy\/dx$/, 'Prawa strona zależy tylko od $x$, więc $y$ dostanę, całkując ją.'],
        [/^Całkuję obie strony$/, 'Po obu stronach stoją różniczki, więc całkuję każdą po jej zmiennej i dopisuję jedną stałą $C$.'],
        [/^Wyznaczam y$/, 'Odwracam funkcję stojącą przy $y$, żeby zostało samo $y$; stała po drodze zmienia postać, ale dalej jest dowolna.'],
        [/^Zostawiam rozwiązanie w postaci uwikłanej$/, 'Z tej równości $y$ nie da się prosto wyliczyć, więc zostaje związek między $y$ a $x$.'],
        [/^Zapisuję postać y′ \+ P\(x\)y = Q\(x\)$/, 'Równanie jest liniowe względem $y$ i $y′$, więc odczytuję $P(x)$ przy $y$ i prawą stronę $Q(x)$.'],
        [/^Liczę czynnik całkujący$/, 'Mnożnik $\\mu=e^{\\int P\\,dx}$ zamieni lewą stronę w pochodną iloczynu $\\mu y$.'],
        [/^Mnożę równanie przez μ$/, 'Po pomnożeniu lewa strona to pochodna iloczynu $\\mu\\cdot y$.'],
        [/^Dzielę przez μ$/, 'Dzielę przez czynnik całkujący, żeby zostało samo $y$.'],
        [/^Dzielę przez współczynnik przy y″$/, 'Przy $y″$ ma stać $1$, wtedy współczynniki przechodzą wprost do równania charakterystycznego.'],
        [/^Zapisuję równanie charakterystyczne$/, 'Wstawiam $y=e^{rx}$: każda pochodna dokłada czynnik $r$, a $e^{rx}$ się skraca.'],
        [/^Liczę pierwiastki równania charakterystycznego$/, 'To zwykłe równanie kwadratowe, więc liczę deltę i pierwiastki.'],
        [/^Zapisuję rozwiązanie równania jednorodnego$/, 'Każdy pierwiastek daje jedno rozwiązanie, a ich dowolna kombinacja ze stałymi $C_1$, $C_2$ też jest rozwiązaniem.'],
        [/^Przewiduję postać rozwiązania szczególnego$/, 'Szukam $y_s$ tej samej postaci co prawa strona, z nieznanymi współczynnikami.'],
        [/^Wyznaczam współczynniki$/, 'Wstawiam $y_s$ do równania i porównuję współczynniki przy tych samych funkcjach po obu stronach.'],
        [/^Składam rozwiązanie ogólne$/, 'Rozwiązanie ogólne to rozwiązanie jednorodnego plus jedno rozwiązanie szczególne.'],
        [/^Wyznaczam stałą z warunku początkowego$/, 'Wstawiam punkt z warunku do rozwiązania ogólnego i dobieram $C$.'],
        [/^Wyznaczam stałe z warunków początkowych$/, 'Każdy warunek daje jedno równanie na $C_1$ i $C_2$; rozwiązuję ten układ.'],
        [/^Sprawdzam, wstawiając do równania$/, 'Liczę pochodne rozwiązania i wstawiam je do równania: lewa strona musi wyjść równa prawej.'],
        // ── granice ──
        [/^Granica$/, (s, _t, c) => {
            const m = /\s\s\[⟦?([^\]⟧]+)⟧?\](?:\n.*)*$/.exec(s.math);
            if (m && TAG[m[1]]) return (s.formula ? TAG_SHORT : TAG)[m[1]];
            if (c.next && /^Zapisujemy podstawę jako 1 \+ 1\/aₙ/.test(c.next.label)) return TAG['1^∞']; // [EN] silnik nie zawsze nazywa 1^∞ (próg)
            // [EN] bez symbolu nie obiecujemy „nic nie przeszkadza” — silnik nie każdy kłopot nazywa (np. 0 · ∞)
            return 'Sprawdzamy, do czego zbliża się wyrażenie, gdy zmienna zbliża się do celu.';
        }],
        [/^Wyłączam liczbę spod pierwiastka$/, 'Wyrazy pod pierwiastkiem mają wspólną liczbę, więc zapisuję ją osobnym pierwiastkiem. Ta liczba nie musi być pełną potęgą: na końcu pierwiastki z liczb się połączą.'],
        // [EN] kolejność w mianowniku pod sprzężenie: (a − b)(a + b) = a² − b²
        [/^Wyłączam minus przed ułamek$/, (_s, _t, c) => c.next && /sprzężenie/.test(c.next.label)
            ? 'Odwracam kolejność w mianowniku, bo zaraz pomnożę przez sprzężenie: $(a-b)(a+b)=a^{2}-b^{2}$. Stąd minus z przodu.'
            : (() => { // [EN] S166: minus wyciągnięty z licznika albo z mianownika — zdanie zgodne z krokiem
                const m = /^(.*)\/(\(?[^/]*\)?[²³]?) = −(.*)\/(\(?[^/]*\)?[²³]?)$/.exec(_s.math);
                // [EN] U05 (uczeń 2026-11-29): sam zapis lim −(40n³ + 1)/(…) bez „=” — minus wyszedł z licznika
                const fromTop = !/ = /.test(_s.math) && /^−\(/.test(_s.math.replace(/^lim\([^)]*\) /, ''));
                if (fromTop) return 'W liczniku same minusy, więc wyciągam jeden minus przed cały ułamek. Mianownik zostaje bez zmian.';
                return m && m[2] === m[4] ? 'Wyłączam minus z licznika i stawiam go przed ułamkiem. Mianownik się nie zmienia.'
                    : 'Zmieniam znak na dole, żeby wyraz ze zmienną stał tam z plusem. Minus idzie na przód.';
            })()],
        [/^Wyłączam minus przed ułamek i skracam$/, 'Minus z mianownika idzie przed ułamek, a wspólny czynnik z góry i z dołu się skraca.'],
        [/^Wyłączam liczbę przed nawias$/, 'Wspólną liczbę wyłączam przed [[nawiasy|nawias]], żeby było widać, który czynnik da się potem skrócić.'],
        [/^Wyłączam liczbę ujemną przed nawias$/, 'Wyłączam liczbę z minusem, żeby w nawiasie pierwszy wyraz stał z plusem. Z takim nawiasem łatwiej liczyć dalej.'],
        [/^Wyłączam liczbę przed nawias i zmieniam znaki$/, 'Wyłączam liczbę i zmieniam znak na górze i na dole, żeby w obu miejscach $x$ stał na początku. Wtedy widać wspólny czynnik.'],
        [/^Zmieniam znak licznika i mianownika$/, (_s, _t, c) => c.next && /sprzężenie/.test(c.next.label)
            ? 'Zmieniam znak na górze i na dole, bo zaraz pomnożę przez sprzężenie: $(a-b)(a+b)=a^{2}-b^{2}$. Dwa minusy się znoszą.'
            : 'Zmieniam znak na górze i na dole. Dwa minusy się znoszą, więc ułamek ma tę samą wartość.'],
        [/^Przenoszę minus do (mianownika|licznika)$/, 'Minus sprzed ułamka chowam w jednej jego części, żeby dalej liczyć bez minusa z przodu.'],
        [/^Zapisuję potęgę przez e$/, 'Zmienna stoi i w podstawie, i w wykładniku. Po zapisie $u^{w}=e^{w\\ln u}$ zostaje $e$ do potęgi, a to liczymy jak funkcję złożoną.'],
        [/^Zapisuję to samo inaczej$/, 'Zapisuję ułamek w postaci, od której liczą kolejne kroki. Wartość się nie zmienia.'],
        [/^Każda potęga dąży do e$/, 'Każda potęga ma postać $\\left(1+\\frac{x}{n}\\right)^{n}$, a taka dąży do $e^{x}$ ([[e|liczba e]]). Liczymy więc licznik i mianownik osobno.'],
        [/^Dzielę potęgi o tej samej podstawie$/, 'Przy dzieleniu potęg o tej samej podstawie odejmujemy wykładniki: $\\frac{e^{a}}{e^{b}}=e^{a-b}$.'],
        [/^Podstawiamy [tm] = (?!√[a-z]$)/, 'Zmienna siedzi tylko w tym jednym kawałku, a on rośnie bez końca. Oznaczam go jedną literą, a granica nowej litery liczy się już zwykłymi sposobami.'],
        [/^Wyznaczam aₙ₊₁$/, 'Za każde n wstawiam n + 1. Tak dostaję wyraz następny po aₙ, który za chwilę porównam z aₙ.'],
        [/^Liczę różnicę aₙ₊₁ − aₙ$/, 'Odejmuję ułamki: sprowadzam do [[ulamki|wspólnego mianownika]] i rozpisuję iloczyny w liczniku, żeby zobaczyć, co zostaje.'],
        [/^Badam znak różnicy$/, 'Znak różnicy mówi wszystko: dodatnia znaczy, że następny wyraz jest większy, ujemna, że mniejszy. Musi to działać dla każdego n ≥ 1.'],
        [/^Wniosek o monotoniczności$/, 'Znak różnicy jest taki sam dla każdego n, więc każdy kolejny wyraz jest większy (albo mniejszy) od poprzedniego. Tak brzmi definicja ciągu rosnącego (malejącego).'],
        [/^Wniosek o zbieżności$/, 'Twierdzenie z wykładu: ciąg monotoniczny i ograniczony ma skończoną granicę. Tu oba warunki są spełnione.'],
        [/^Ograniczoność$/, 'Ciąg monotoniczny ma najmniejszy albo największy wyraz na początku, a z drugiej strony ogranicza go jego granica.'],
        [/^Ilorazy kolejnych wyrazów dążą do złotej liczby$/, 'Dzielę każdą liczbę Fibonacciego przez poprzednią. Wyniki są coraz bliżej złotej liczby φ.'],
        [/^Podstawiamy t = √/, 'Pod pierwiastkiem jest samo x, więc po zamianie √x na t zostaje zwykły ułamek, który umiemy rozłożyć.'],
        [/^Podstawiamy \w → /, (s) => /\/\(?−?∞\)?\] = 0$/.test(s.math)
            ? 'Licznik jest stały, a mianownik rośnie bez końca. Stała dzielona przez coraz większą liczbę zbliża się do 0, stąd $\\left[\\frac{c}{\\infty}\\right]=0$.'
            : 'Zostały same ułamki ze zmienną na dole, więc od razu wstawiamy 0 za każdy z nich.'],
        // [EN] S168: lim x = 1/3 to nie mianownik — patrzymy tylko przed pierwsze „=”
        [/^Podstawiamy /, (s) => /\//.test(s.math.replace(/^lim\([^)]*\)/, '').split(' = ')[0]) ? 'W mianowniku nie wychodzi zero, więc wystarczy wstawić liczbę.'
            : 'Pozostał zwykły rachunek: za zmienną idzie liczba z granicy.'],
        [/^Dzielę licznik i mianownik przez /, 'Dzielę przez najwyższą potęgę z całego ułamka. Ułamek ma tę samą wartość, a w każdym wyrazie zmienna trafia na dół.'],
        [/^Wyrazy z \w w mianowniku dążą do 0$/, s => /0⁺\]/.test(s.math)
            ? 'Mianownik dąży do 0, ale dla dużej zmiennej jest dodatni, stąd $0^{+}$. Dzielenie przez coraz mniejszą liczbę daje wynik rosnący bez końca.'
            : /0⁻\]/.test(s.math) ? 'Mianownik dąży do 0, ale dla dużej zmiennej jest ujemny, stąd $0^{-}$. Ten minus odwraca znak nieskończoności.'
            : /[+−]∞$/.test(s.math)
            ? 'Ułamki znikają, ale zostaje potęga zmiennej, która rośnie bez końca, więc wynik to nieskończoność.'
            : /1\/.*→ 0$/.test(s.math) ? 'Z całości zostaje jedynka dzielona przez zmienną, czyli coś bliskiego zeru.'
                : 'Każdy taki ułamek ma już granicę 0, więc zostają same liczby.'],
        [/^Wyłączamy najwyższe potęgi/, 'Góra i dół mają różne potęgi, więc każdą wyciągamy osobno.'],
        [/^Wyłączamy .* przed nawias$/, 'Dzięki temu w nawiasie zostają liczby i ułamki, w których zmienna stoi na dole.'],
        [/^Skracamy \(/, (_s, _t, c) => c.atInf ? 'Po skróceniu zostają same składniki, w których zmienna stoi na dole.'
            : 'Ten nawias zerował licznik i mianownik naraz, stąd bierze się symbol $\\frac{0}{0}$. Po skróceniu wystarczy wstawić liczbę.'],
        [/^Skracamy /, 'Po skróceniu zostają same składniki, w których zmienna stoi na dole.'],
        [/^Wyłączam minus przed nawias$/, 'Wyłączamy minus, żeby nawias wyglądał tak samo jak w drugiej części ułamka. Wtedy da się go skrócić, a minus zostaje przed całością.'],
        [/^Skracam ułamek$/, (s) => /\(\d+ · \d+\)\/\(\d+ · \d+\)/.test(s.math) ? 'Licznik i mianownik mają wspólny dzielnik, więc dzielę przez niego oba i ułamek ma tę samą wartość.'
            : /[a-z]/i.test(s.math) ? 'Licznik i mianownik dzielę przez wspólny czynnik, więc ułamek upraszcza się bez zmiany wartości.'
            : 'Licznik i mianownik dzielę przez tę samą liczbę, więc ułamek ma tę samą wartość.'],
        [/^Skracam /, (s, _t, c) => 'Ten sam ' + (/\(/.test(s.label) ? 'nawias' : 'czynnik') + ' jest na górze i na dole, więc zostaje z nich tylko jedynka.'
            + (c.steps.some(x => x.label === 'Wyznaczam dziedzinę') ? ' Wolno, bo dziedzina wyklucza zero w mianowniku.' : '')
            + (c.steps.some(x => x.label === 'Zastrzegam dziedzinę') ? ' Wynik dotyczy tylko x z zastrzeżenia.' : '')],
        [/^Mnożymy przez sprzężenie$/, (s, _t, c) => {
            const id = s.formula && s.formula.id;
            if (id === 'roznica-szescianow' || id === 'roznica-czwartych') return (id === 'roznica-szescianow' ? 'Tu stoją pierwiastki $\\sqrt[3]{\\ }$. ' : 'Tu stoją pierwiastki $\\sqrt[4]{\\ }$. ') + SAME;
            return c.atInf ? SPRZ_INF : SPRZ_NUM;
        }],
        [/^Wyciągamy \w spod pierwiastka$/, 'Pod [[pierwiastki|pierwiastkiem]] wyłączam najwyższą [[potegi|potęgę]] zmiennej, a jej pierwiastek wychodzi przed znak pierwiastka.'],
        [/^Wyłączamy potęgę \w z każdego nawiasu$/, 'Każdy nawias ma swoją najwyższą potęgę. Wyciągam ją z każdego osobno i dodaję wykładniki, żeby wiedzieć, co skrócić.'],
        [/^Dzielimy potęgi: odejmujemy wykładniki$/, 'Każdy wyraz dzielę przez najwyższą potęgę. Przy dzieleniu potęg tej samej liczby wykładniki się odejmuje, także ułamkowe.'],
        [/^Zapisujemy \w przez \(−\w\)$/, 'Dla ujemnej zmiennej wyłączamy dodatnie $-x$, więc każdy wyraz z nieparzystą potęgą zapisujemy przez $-x$ z minusem.'],
        [/^Zamieniam kolejność równań$/, (_s, _t, c) => { // [EN] pierwsze równanie bez pierwszej niewiadomej (y + z = 3) nie może jej usuwać
            const before = c.prev ? c.prev.math : '', first = (before.match(/[a-z]/g) || []).sort()[0];
            return first && !before.split(/\n|; /)[0].includes(first) ? 'W pierwszym równaniu nie ma tej niewiadomej, którą chcę usuwać, więc na górę daję równanie, w którym ona jest.'
                : 'Na górę daję równanie z najprostszą liczbą przy pierwszej niewiadomej, żeby odejmować bez ułamków.';
        }],
        [/^Usuwam [a-z][₀-₉]* z równań II i III(: wychodzi zdanie (fałszywe|prawdziwe))?$/, 'Do równania II i III dobieram taką wielokrotność pierwszego, żeby po odjęciu albo dodaniu stronami ta niewiadoma zniknęła.'],
        [/^Usuwam [a-z][₀-₉]* z równania (II|III)[′″]*(: wychodzi zdanie (fałszywe|prawdziwe))?$/, 'Łączę to równanie z drugim z nowych równań tak, żeby ta niewiadoma się skróciła. Zostaje jedna litera.'],
        [/^Zapisuję układ schodkowy$/, 'Przy każdej linii stoi nazwa równania. W ostatniej została jedna litera, więc zaczynam od niej.'],
        [/^Wyliczam [a-z][₀-₉]* z równania (II|III|I)[′″]*$/, 'W tym równaniu została jedna niewiadoma, więc dzielę przez liczbę, która przy niej stoi.'],
        [/^Liczę wyznacznik główny W$/, 'Biorę tylko liczby stojące przy niewiadomych. Gdy wynik nie jest zerem, wiem, że rozwiązanie jest jedno.'],
        [/^Liczę W[a-z][₀-₉]* i W[a-z][₀-₉]*$/, 'Liczę tak samo jak W, mnożąc po przekątnych. Liczby z prawej strony równań podpisałem jako c₁ i c₂.'],
        [/^Dzielę przez W$/, 'Każdą niewiadomą dostaję, dzieląc jej wyznacznik przez wyznacznik główny W.'],
        [/^Rysuję wężyk i odczytuję znaki$/, (s) => s.snake && s.snake.roots.some(r => r.n % 2 === 0)
            ? 'Nawias do kwadratu nigdy nie jest ujemny, więc przy podwójnym zerze znak całości zostaje, a przy pojedynczym się zmienia.'
            : 'Liczba przy najwyższej potędze daje znak dla dużych $x$. Każdy nawias z pojedynczym zerem odwraca znak całości.'],
        [/^Redukujemy wyrazy podobne$/, (s) => /[√∛∜]/.test(s.math.split(' = ').pop() || '') && /\)²/.test(s.math)
            ? 'Kwadrat sumy rozpisuję wzorem $(a+b)^{2}=a^{2}+2ab+b^{2}$. Kwadraty pierwiastków znikają, a iloczyn $2ab$ zostaje pod pierwiastkiem.'
            : / − \d*\(/.test(s.math) ? 'Opuszczam nawias po minusie, więc w środku zmieniają się znaki. Potem łączę wyrazy podobne.'
                : 'Pierwiastki ze sprzężenia już zniknęły, więc ' + (/mianowniku$/.test(s.label) ? 'w mianowniku' : 'w liczniku') + ' zostaje zwykłe odejmowanie.'],
        // [EN] krok główny nad zwiniętym rachunkiem (js/step-focus.js): co się zmienia, a co zostaje — kontekst całej granicy
        [/^W (liczniku|mianowniku|wykładniku): /, (s) => {
            const part = /^W (\S+):/.exec(s.label)[1], other = part === 'liczniku' ? 'Mianownik' : part === 'mianowniku' ? 'Licznik' : 'Reszta';
            const what = /różnicy pierwiastków/.test(s.label) ? 'różnicę pierwiastków zamieniamy na równy jej ułamek bez tej różnicy'
                : 'zmieniamy tylko ten kawałek, wartość zostaje ta sama';
            return 'W ' + part + ' ' + what + '. ' + other + ' zostaje bez zmian.';
        }],
        [/^Pozbywamy się różnicy pierwiastków$/, 'Różnicę pierwiastków zamieniamy na równy jej ułamek bez tej różnicy.'],
        [/^Łączymy ułamki w jeden$/, 'Ułamki zamieniamy na jeden ułamek o tej samej wartości.'],
        [/^Wyłączamy potęgę z każdego wyrazu$/, 'Każdy składnik rozpisujemy z tą samą potęgą, żeby potem wyciągnąć ją przed nawias.'],
        [/^Wstawiamy do granicy$/, 'Zamiast różnicy z pierwiastkami wpisuję ułamek z poprzedniego kroku. Wartość jest ta sama.'],
        [/^Dzielimy przez ułamek$/, 'Ułamek stoi w mianowniku, więc odwracam go i mnożę. Tak łatwiej zobaczyć, co się skraca.'],
        [/^Mnożymy ułamki$/, (_s, _t, c) => c.prev && /^W liczniku: /.test(c.prev.label) // [EN] po „W liczniku: …” to ułamek piętrowy, nie skracanie (słaby uczeń g108)
            ? 'W liczniku stoi ułamek, więc jego mianownik przechodzi na dół. Wszystko stoi pod jedną kreską ułamkową.'
            : 'Łączę dwa ułamki w jeden, a liczby od razu skracam.'],
        [/^Upraszczamy( licznik)?$/, (_s, _t, c) => c.prev && /sprzężenie/.test(c.prev.label)
            ? 'Wymnażamy: tam, gdzie była różnica z pierwiastkiem, pierwiastki się skasowały.'
            : 'Wymnażamy i zbieramy podobne wyrazy, żeby wyrażenie było krótsze.'],
        [/^Rozkładamy na czynniki$/, (_s, _t, c) => {
            const m = c.next && /^Skracamy \((.+)\)[⁰¹²³⁴⁵⁶⁷⁸⁹]*$/.exec(c.next.label);
            const br = m && '(' + m[1].replace(/ − /g, '-').replace(/ \+ /g, '+') + ')';
            return 'Wyszło $\\frac{0}{0}$, więc i licznik, i mianownik mają nawias $' + (br || '(x-a)') + '$. Wyciągamy go, żeby potem skrócić.';
        }],
        [/^Dzielimy schematem Hornera$/, (s) => {
            const r = s.horner && s.horner[0] && s.horner[0].r;
            if (r == null) return 'Dzielimy licznik i mianownik przez nawias, który się w nich powtarza.';
            const sgn = r.startsWith('−') ? '+' + r.slice(1) : '-' + r;
            return 'Liczba $' + r.replace('−', '-') + '$ zeruje licznik i mianownik, więc oba dzielą się przez $' + (r === '0' ? 'x' : '(x' + sgn + ')') + '$.';
        }],
        // [EN] Gemini 2026-12-05: uczeń gubi się na „skąd 3n” i „czemu odwrotność” — zdanie mówi oba mechanizmy
        [/^Zapisujemy podstawę jako 1 \+ 1\/aₙ$/, s => (s.rest
            ? 'Jedynkę wyciągam jak z $\\frac{7}{4}=1+\\frac{3}{4}$: od licznika odejmuję mianownik. Ułamek z resztą odwracam i mam $a_{n}$'
            : 'Ułamek przy jedynce zapisuję jako $\\frac{1}{a_{n}}$, czyli $a_{n}$ to ten ułamek odwrócony')
            + (/^r = /m.test(s.math) ? ', a $r$ to reszta wykładnika po podzieleniu przez $a_{n}$.' : '.')],
        [/^Kolorowa potęga dąży do e$/, (_s, _t, c) => {
            const to = (c && c.prev && /aₙ = [^\n]* → (−∞|±∞|∞)/.exec(c.prev.math) || [])[1] || '±∞';
            return 'W nawiasie jest $1+\\frac{1}{a_{n}}$, a nad nim to samo $a_{n}\\to ' + { '∞': '\\infty', '−∞': '-\\infty', '±∞': '\\pm\\infty' }[to]
                + '$, więc całość dąży do $e$. Resztę wykładnika liczymy osobno.';
        }],
        [/^Granica wykładnika$/, (_s, _t, c) => isShortcut(c)
            ? 'Wzór skrócony daje $e$ do potęgi $\\lim g\\cdot(f-1)$, więc liczymy właśnie tę granicę.'
            : 'Środek nawiasu daje $e$. Zostaje policzyć, do czego dąży potęga nad nawiasem.'],
        [/^Składamy wynik$/, (s, _t, c) => {
            // [EN] czynnik i wykładnik odczytane z samego kroku („5 · e^(−1) = 5/e”), żeby zdanie mówiło dokładnie to, co widać
            const m = /^(?:(.+?) · )?e(?:\^\((.+?)\)|([⁰¹²³⁴⁵⁶⁷⁸⁹]+))?(?: = |$)/.exec(s.math);
            const SUP = '⁰¹²³⁴⁵⁶⁷⁸⁹', raw = m ? (m[2] || (m[3] ? [...m[3]].map(d => SUP.indexOf(d)).join('') : '1')) : null;
            const x = raw && raw.replace(/−/g, '-').replace(/^(-?)(\d+)\/(\d+)$/, '$1\\frac{$2}{$3}'), k = m && m[1] && m[1].replace(/−/g, '-');
            const OLD = 'Znamy już granicę wykładnika, więc składam odpowiedź jako $e$ z tą liczbą w potędze.';
            if (!x) return OLD;
            const ep = x === '1' ? 'e' : 'e^{' + x + '}';
            if (isShortcut(c)) return 'Wykładnik dąży do $' + x + '$, więc granica potęgi to $' + ep + '$.';
            return k ? 'Stały czynnik $' + k + '$ zostaje przed granicą, a potęga daje $' + ep + '$, więc wynik to $' + k + '\\cdot ' + ep + '$.' : OLD;
        }],
        [/^Potęga e$/, 'Liczba $e$ do coraz większej potęgi rośnie bez końca, a do coraz bardziej ujemnej spada do 0.'],
        [/^Pilnujemy znaku dla \w → −∞$/, (s) => /√\(.²\)/.test(s.math) ? 'Tu zmienna jest ujemna, więc wyciągając ją spod pierwiastka, piszemy przed nim minus.'
            : 'To przygotowanie do następnego kroku: tam przed nawias trafi $\\sqrt{-x}$.'],
        [/^Korzystamy ze znanej granicy$/, (s) => /:  lim\([^)]*\) [^⟦]* = /.test(s.math)
            ? 'Chcę, żeby w kolorowym ułamku obok funkcji stało to samo wyrażenie co pod nią, więc mnożę i dzielę przez to wyrażenie. Wartość się nie zmienia.'
            : 'Dopasowujemy wyrażenie do kształtu ze wzoru, nie zmieniając jego wartości.'],
        [/^Kolorowy ułamek dąży do 1$/, 'Kolorowa część wyrażenia dąży do 1, więc w iloczynie zostaje sama reszta.'],
        [/^Liczę pochodne licznika i mianownika$/, (s) => / · \(.*\)′/.test(s.math) ? 'Każdą pochodną biorę z tablicy, a przy funkcji złożonej mnożę jeszcze przez pochodną środka.'
            : 'Liczę osobno pochodną licznika i pochodną mianownika, wzory biorę z tablicy pochodnych.'],
        [/^Reguła de l'Hospitala$/, (_s, _t, c) => {
            // [EN] S134: między regułą a następnym krokiem stoi teraz „Liczę pochodne…” — patrzę o krok dalej
            const skip = (x, d) => x && /^Liczę pochodne licznika/.test(x.label) ? c.steps[c.steps.indexOf(x) + d] : x;
            const prev = skip(c.prev, -1), next = skip(c.next, 1);
            if (prev && /^Reguła de l'Hospitala$/.test(prev.label)) return 'Po pierwszym razie znowu wychodzi symbol nieoznaczony, więc stosujemy regułę drugi raz.';
            if (next && /^(Wyłączamy|Wyciągamy|Pilnujemy znaku dla \w → )/.test(next.label)) return 'Po regule znowu wychodzi $\\frac{\\infty}{\\infty}$, więc dalej liczymy jak przy granicy w nieskończoności: wyłączamy najwyższą potęgę.';
            if (next && !/^(Podstawiamy|Wynik)/.test(next.label)) return 'Po pochodnych ułamek nadal daje symbol nieoznaczony, więc przekształcamy go dalej.';
            return 'Po pochodnych w punkcie nie wychodzi już symbol nieoznaczony, więc ułamek da się już policzyć.'; // [EN] „prostsze” było fałszem przy arcsin
        }],
        [/^Wymnażamy licznik$/, 'Każdy wyraz z pierwszego nawiasu mnożę przez każdy wyraz z drugiego. Ten sam kolor to ten sam fragment w kolejnych krokach.'],
        [/^Łączymy wyrazy podobne$/, (s) => / − ⦅?\(/.test(s.math) ? 'Minus przed nawiasem zmienia znak każdego wyrazu w środku. Potem łączę wyrazy z tą samą potęgą.' : 'Łączę wyrazy z tą samą potęgą.'],
        [/^Zapisujemy ułamek z policzonym licznikiem$/, 'Mianownik się nie zmienił, więc w granicy podmieniam tylko licznik.'],
        // [EN] S172: nowe kroki granic (v1.06.21) — dotąd bez „dlaczego”
        [/^Zapisujemy wszystkie wykładniki tak samo$/, 'Potęgi z tym samym wykładnikiem łączę pod jednym wykładnikiem: $a^{n}\\cdot b^{n}=(a\\cdot b)^{n}$. Gdy wykładnik jest o 1 większy albo mniejszy, jedną podstawę odkładam osobno.'],
        [/^Granica iloczynu to iloczyn granic$/, 'Liczę granicę każdego czynnika osobno. Wolno tak, gdy obie wyjdą skończone, co widać w kolejnych krokach.'],
        [/^Mnożymy granice$/, 'Obie granice wyszły skończone, więc granica całości to ich iloczyn.'],
        [/^Grupujemy w dwie różnice$/, 'Środkowy pierwiastek z dwójką rozbijam na dwa: $-2b=-b-b$. Powstają dwie różnice bardzo bliskich pierwiastków, a każdą usuwam sprzężeniem.'],
        [/^Sprowadzamy do wspólnego mianownika$/, '[[ulamki|Ułamki]] można dodać albo odjąć dopiero wtedy, gdy mają ten sam mianownik.'],
        [/^Zapisujemy oba wykładniki tak samo$/, 'Przerabiamy potęgi tak, żeby góra i dół ułamka miały nad sobą to samo.'],
        [/^Rozbijamy na dwie różnice$/, 'Dzielimy wyrażenie na dwie części, z których każda jest zwykłą różnicą pierwiastków.'],
        [/^Liczymy (pierwszą|drugą) różnicę$/, 'Tę różnicę liczymy osobno jak zwykłą różnicę pierwiastków; rachunek jest pod spodem.'],
        [/^Dodajemy granice$/, 'Obie granice już mamy, zostaje działanie na dwóch liczbach.'],
        [/^Łączymy logarytmy/, 'Zamiast dwóch logarytmów zostaje jeden, z ułamkiem w środku.'],
        [/^Każdy ułamek daje logarytm$/, 'Liczba nad nawiasem zostaje przed logarytmem, a w środku logarytmu stoi ten sam nawias co na dole.'],
        [/^Liczymy osobno granicę wyrażenia pod logarytmem$/, 'Na chwilę odkładamy logarytm. Wróci na końcu, gdy będzie wiadomo, do czego dąży wyrażenie w środku.'],
        [/^Logarytm jest ciągły$/, 'Ułamek pod logarytmem ma już granicę, więc liczymy samą wartość logarytmu.'],
        [/^Logarytm rośnie bez ograniczeń$/, 'To, co jest w logarytmie, rośnie bez końca, więc logarytm też rośnie bez końca.'],
        [/^Granica jednostronna/, (s) => 'Mianownik jest coraz bliżej 0, więc ułamek ma coraz większą wartość bezwzględną. ' + (/−∞$/.test(s.math)
            ? 'Licznik i mianownik mają różne znaki, stąd −∞.' : 'Licznik i mianownik mają ten sam znak, stąd +∞.')],
        [/^Granice jednostronne są równe$/, 'Z obu stron wychodzi to samo, więc to jest też zwykła granica.'],
        [/^Tuż z (lewej|prawej), np\. /, 'Wstawiamy liczbę bardzo blisko punktu, żeby zobaczyć znak mianownika: od niego zależy, czy wyjdzie +∞, czy −∞.'],
        [/^Granice jednostronne są różne$/, 'Z lewej strony wychodzi co innego niż z prawej, więc jednej granicy nie ma.'],
        // ── ciągłość w punkcie (D4a) ──
        [/^Warunek ciągłości w x = /, 'Zapisujemy, co trzeba sprawdzić: z lewej, z prawej i w samym punkcie musi wyjść to samo.'],
        [/^Liczę f\(.+\) ze wzoru dla /, 'Warunek tego wzoru obejmuje sam punkt, więc to on daje wartość funkcji w tym punkcie.'],
        [/^Liczę f\(/, 'Wstawiamy punkt do wzoru funkcji, żeby mieć wartość, z którą porównamy granice.'],
        [/^f\(.+\) nie istnieje$/, (s) => /mianowniku/.test(s.math) ? 'Po wstawieniu punktu w mianowniku wychodzi 0, a przez 0 dzielić nie wolno.' : 'Punkt nie należy do dziedziny żadnego wzoru, więc funkcja nie ma tu wartości.'],
        [/^Granica z (lewej|prawej)$/, (s) => 'Tuż ' + (/lewej/.test(s.label) ? 'na lewo' : 'na prawo') + ' od punktu działa ten wzór, więc granicę ' + (/lewej/.test(s.label) ? 'z lewej' : 'z prawej') + ' liczymy właśnie nim.'],
        [/^Granica w x = /, 'Po obu stronach punktu działa ten sam wzór, więc wystarczy jedna zwykła granica.'],
        [/^Granica (z lewej |z prawej )?wynosi /, 'Zapisujemy wynik granicy, żeby za chwilę porównać go z drugą stroną i z wartością.'],
        [/^Granica i wartość są równe$/, 'Wszystkie trzy liczby wyszły takie same, więc warunek jest spełniony.'],
        [/^Granica jest różna od f\(/, 'Granica jest, ale funkcja ma w punkcie inną wartość, więc wykres ma tu dziurę z kropką obok.'],
        [/^Granica istnieje, ale f\(/, 'Granica jest liczbą, ale w samym punkcie funkcji nie ma, więc wykres ma tu dziurę.'],
        [/^Granica nie jest liczbą$/, 'Funkcja ucieka do nieskończoności albo nie zbliża się do żadnej liczby, więc nie może być ciągła.'],
        [/^Przyrównuję granicę i wartość$/, 'Ciągłość wymaga tej samej liczby z obu stron i w punkcie, więc różne wyrażenia przyrównujemy.'],
        [/^Usuwamy niewymierność z mianownika$/, 'Wynik zapisujemy bez pierwiastka w mianowniku, tak jak w szkole.'],
        // ── równania ──
        [/^Przenoszę (\w[₀-₉ₙₖᵢⱼ]*|liczby|liczbę) /, 'Chcę mieć niewiadomą po jednej stronie, a liczby po drugiej. Przeniesiony wyraz zmienia znak.'],
        [/^Redukuję wyrazy podobne$/, 'Dodaję wyrazy tego samego rodzaju: niewiadome z niewiadomymi, liczby z liczbami.'],
        [/^Skracam ułamek$/, 'Licznik i mianownik dzielą się przez tę samą liczbę, więc ułamek zapisuję prościej.'],
        [/^Dzielę obie strony przez (\(.+\)|\d*)cos\(/, 'Dzielę przez cosinus, żeby zamiast dwóch funkcji została jedna: tangens.'],
        [/^Dzielę obie strony przez /, (_s, title) => title === 'Nierówność'
            ? 'Dzielę przez liczbę dodatnią, więc znak nierówności zostaje bez zmian.'
            : 'Przy niewiadomej stoi jeszcze liczba, a po tym kroku niewiadoma zostaje sama i widać wynik.'],
        [/^Sprawdzenie$/, (_s, title) => /Całka/.test(title)
            ? 'Różniczkuję wynik: jeśli wróci funkcja spod całki, to rachunek jest dobry.'
            : /Układ/.test(title) ? 'Wstawiam obie liczby do obu równań: każde musi wyjść prawdziwe.'
                : 'Wstawiam wynik do równania: lewa strona (L) i prawa (P) muszą dać to samo.'],
        [/^Odczytuję współczynniki$/, 'Wzory na deltę i rozwiązania potrzebują liczb $a$, $b$, $c$ z postaci $ax^{2}+bx+c=0$.'],
        [/^Liczę deltę$/, 'Wstawiam $a$, $b$, $c$ z tego równania do wzoru na [[delta|deltę]].'],
        [/^Liczę dwa rozwiązania$/, 'Wstawiam liczby: raz odejmuję $\\sqrt{\\Delta}$, raz dodaję, i tak dostaję $x_{1}$ oraz $x_{2}$.'],
        [/^Liczę jedno rozwiązanie$/, 'Tu $\\Delta=0$, więc zostaje tylko $-b$ podzielone przez $2a$.'],
        [/^Delta ujemna/, 'Delta jest ujemna, a pierwiastka z liczby ujemnej nie ma, więc równanie nie ma rozwiązań.'],
        [/^Szukam miejsc zerowych$/, (_s, title) => title === 'Nierówność' || title === 'Pole'
            ? 'Miejsca zerowe dzielą oś na części, w których wyrażenie nie zmienia znaku.'
            : 'Miejsca zerowe to liczby, dla których wyrażenie jest zerem. Z nich zbudujemy nawiasy.'],
        [/^Zapisuję postać iloczynową$/, 'Mam już rozwiązania z poprzedniego kroku, więc składam z nich wynik.'],
        [/^Rozkładam różnicę kwadratów$/, 'Oba wyrazy są kwadratami, więc od razu widać, co wstawić do wzoru.'],
        [/^Rozpisuję kwadrat (sumy|różnicy)$/, (s) => s.formula && s.formula.here ? 'Nawias do kwadratu pasuje do wzoru, a tu ' + s.formula.here.replace(/([a-z]) = ([^,]+)/g, '$$$1=$2$$') + '. Wstawiam je do wzoru.' : 'Po rozpisaniu nawiasu można zredukować wyrazy podobne.'],
        [/^Mnożę(, potęguję i redukuję wyrazy podobne| i potęguję)$/, 'Liczę iloczyn $2ab$ i kwadraty, a wyrazy z tą samą potęgą zbieram razem.'],
        [/^Δ < 0, więc dopełniam/, 'Delta jest ujemna, więc wyrażenia nie da się rozłożyć. Zapisujemy je jako kwadrat plus liczba.'],
        [/^Δ = /, (s) => s.formula ? 'Wstawiam $a$, $b$, $c$ do wzoru na deltę.' : 'Delta mówi, ile jest rozwiązań: dodatnia daje dwa, zero jedno, ujemna żadnego.'],
        [/^Nie ma wyrazu z /, 'Niewiadoma występuje tylko w kwadracie, więc zostawiamy ją samą po jednej stronie.'],
        [/^Odczytuję znak z paraboli$/, (s) => {
            const p = s.parabola;
            if (!p) return 'Znak trójmianu zależy od tego, czy ramiona paraboli idą w górę, czy w dół.';
            const arms = p.up ? 'Ramiona paraboli idą w górę' : 'Ramiona paraboli idą w dół';
            if (!p.roots) return arms + ', a parabola nie przecina osi, więc znak jest wszędzie ten sam.';
            if (p.roots === 1) return arms + ' i parabola tylko dotyka osi: poza tym punktem jest wszędzie ' + (p.up ? 'nad osią (dodatnia).' : 'pod osią (ujemna).');
            const sign = p.between === p.up ? 'ujemne' : 'dodatnie';
            return arms + ': wartości ' + sign + ' są ' + (p.between ? 'między miejscami zerowymi.' : 'na zewnątrz miejsc zerowych.');
        }],
        [/^Zapisuję ułamki przy niewiadomych jako liczby$/, 'Teraz od razu widać, jaka liczba stoi przy każdej niewiadomej.'],
        [/^Wstawiam \w = [^ ]+$/, 'Policzoną liczbę wstawiam do wyrażenia wyznaczonego na początku i dostaję drugą wartość.'],
        [/^Prawe strony nie/, 'Te same lewe strony nie mogą dać różnych wyników, więc żadna para liczb nie spełni obu równań.'],
        [/^Zamieniam na podwójną nierówność$/, 'Odległość od zera mniejsza niż liczba oznacza, że wnętrze leży między tą liczbą ze znakiem minus i plus.'],
        [/^Wartość bezwzględna nie jest ujemna$/, 'Odległość od zera nigdy nie jest ujemna, a to rozstrzyga zadanie bez liczenia.'],
        [/^Wartość bezwzględna jest zerem tylko dla zera$/, 'Odległość od zera wynosi zero tylko wtedy, gdy wnętrze jest zerem.'],
        [/^Wartość bezwzględna jest dodatnia poza zerem$/, 'Odległość od zera jest dodatnia wszędzie, poza punktem, w którym wnętrze jest zerem.'],
        [/^Pierwiastek nie jest ujemny$/, 'Pierwiastek kwadratowy nigdy nie daje liczby ujemnej, więc równanie nie ma rozwiązań.'],
        [/^(Sinus|Cosinus) przyjmuje wartości od −1 do 1$/, 'Ta liczba leży poza przedziałem od −1 do 1, więc żaden kąt jej nie daje.'],
        [/^Odczytuję kąt z tablicy$/, (s) => { // [EN] S152: kąt także w stopniach
            const m = /^⟦\w+\((−?)(\d*)π(?:\/(\d+))?\)⟧/.exec(s.math);
            const deg = m ? (m[1] ? -1 : 1) * 180 * Number(m[2] || 1) / Number(m[3] || 1) : null;
            const ang = m ? m[1].replace('−', '-') + (m[3] ? '\\frac{' + m[2] + '\\pi}{' + m[3] + '}' : m[2] + '\\pi') : '';
            const rule = /= −sin/.test(s.math) ? ' Korzystam z $\\sin(-\\alpha)=-\\sin\\alpha$.' : /= −tg/.test(s.math) ? ' Korzystam z $\\operatorname{tg}(-\\alpha)=-\\operatorname{tg}\\alpha$.'
                : /= −cos/.test(s.math) ? ' Korzystam z $\\cos(\\pi-\\alpha)=-\\cos\\alpha$.' : '';
            return 'Szukam kąta, dla którego funkcja daje tę wartość.' + (deg == null ? '' : ' Kąt $' + ang + '$ to ' + String(deg).replace('-', '−') + '°.') + rule;
        }],
        [/^Zapisuję wszystkie rozwiązania$/, (s, _t, c) => / lub /.test(s.math)
            ? (s.trig === 'sin' ? 'Sinus ma tę samą wartość dla kąta $\\alpha$ i $\\pi-\\alpha$, a potem powtarza się co $2\\pi$. Litera $k$ to dowolna liczba całkowita.'
                : s.trig === 'cos' ? 'Cosinus ma tę samą wartość dla kąta $\\alpha$ i $-\\alpha$, a potem powtarza się co $2\\pi$. Litera $k$ to dowolna liczba całkowita.'
                : 'Wykres powtarza się co $2\\pi$, a w każdym okresie ta wartość pojawia się dwa razy.')
            : /[+=] ⟦?kπ/.test(s.math) ? (c.prev && /^⟦cos/.test(c.prev.math) ? 'Cosinus jest zerem dla $\\frac{\\pi}{2}$, $-\\frac{\\pi}{2}$, $\\frac{3\\pi}{2}$ i tak dalej, czyli co $\\pi$.'
                : c.prev && /^⟦sin/.test(c.prev.math) ? 'Sinus jest zerem dla $-\\pi$, $0$, $\\pi$ i tak dalej, czyli co $\\pi$.'
                    : 'Tangens powtarza się co $\\pi$, więc do kąta dodaję dowolną wielokrotność $\\pi$.')
                : 'Największą i najmniejszą wartość funkcja przyjmuje tylko raz na okres $2\\pi$, więc seria jest jedna.'],
        [/^Łączę serie rozwiązań$/, 'Kilka serii razem daje równe odstępy, więc zapisuję je krócej jedną albo dwiema seriami o mniejszym okresie.'],
        [/^Przenoszę cosinus na prawo$/, 'Sinus zostaje po lewej, cosinus po prawej, żeby potem podzielić przez cosinus.'],
        [/^Zastrzegam cos\(.+\) ≠ 0$/, 'Za chwilę dzielę przez cosinus. Gdy cosinus jest zerem, sinus to 1 albo −1, więc równość nie zachodzi i nic nie ginie.'],
        [/^Mianownik nie może być zerem$/, 'Przez zero nie da się dzielić, więc liczby, które zerują dół ułamka, wyrzucam z dziedziny.'],
        [/^Pod pierwiastkiem liczba nieujemna$/, 'Pierwiastek kwadratowy z liczby ujemnej nie istnieje wśród liczb rzeczywistych, więc pod nim musi być zero albo więcej.'],
        [/^Liczba logarytmowana musi być dodatnia$/, 'Potęga dodatniej podstawy nigdy nie daje zera ani liczby ujemnej, więc pod logarytmem może stać tylko liczba dodatnia.'],
        [/^Nie ma ułamka, pierwiastka ani logarytmu$/, 'Nic tu nie ogranicza wstawianych liczb, więc wolno wstawić każdą.'],
        [/^Biorę część wspólną warunków$/, 'Liczba musi spełniać wszystkie warunki naraz, więc zostają tylko te, które przeszły każdy z nich.'],
        [/^Wstawiam −[a-z]$/, 'Zamiast $x$ wpisuję $-x$ i porządkuję. Potem porównam wynik z samą funkcją.'],
        [/^Porównuję f\(−[a-z]\) z f\([a-z]\)$/, 'Gdy wyszło to samo, wykres jest symetryczny względem osi pionowej. Gdy zmienił się znak całości, względem środka układu.'],
        [/^Sprawdzam na liczbach$/, 'Jedna para liczb, dla której nie ma ani równości, ani zmiany znaku, wystarczy, żeby odrzucić obie możliwości.'],
        [/^Wstawiam [fgh]\(x\) w miejsce x$/, 'Funkcja zewnętrzna dostaje na wejściu wynik wewnętrznej, więc każdy $x$ w jej wzorze zamieniam na cały ten wynik.'],
        [/^Zapisuję y = f\(x\)$/, 'Wynik funkcji nazywam $y$. Teraz będę szukać, z jakiego $x$ ten wynik powstał.'],
        [/^Przenoszę liczby na drugą stronę$/, 'Przy $x$ zostawiam tylko to, co z nim związane, a resztę przenoszę ze zmianą znaku.'],
        [/^Mnożę obie strony przez mianownik$/, 'Pozbywam się ułamka, żeby $x$ nie stał w mianowniku. Mianownik nie jest zerem, bo jest w dziedzinie.'],
        [/^Zbieram x po lewej stronie$/, 'Wyrazy z $x$ zbieram po jednej stronie i wyłączam $x$ przed nawias, żeby wystąpił tylko raz.'],
        [/^Wyznaczam x$/, 'Dzielę przez to, co stoi przy $x$, i zostaje sam $x$ wyrażony przez $y$.'],
        [/^Zamieniam x i y$/, 'Przy funkcji zmienną zwykle nazywamy $x$, więc zamieniam litery. Wzór działa tak samo.'],
        [/^Pod arcus (sinusem|cosinusem) liczba od −1 do 1$/, 'Sinus i cosinus przyjmują tylko wartości od $-1$ do $1$, więc funkcja odwrotna do nich przyjmuje tylko takie liczby.'],
        [/^(Cosinus|Sinus) w mianowniku \S+ nie może być zerem$/, 'Tangens i secans mają w mianowniku cosinus, a cotangens i cosecans sinus. Wyrzucam kąty, w których ten mianownik jest zerem.'],
        [/^Funkcje ze wzoru są określone dla każdej liczby$/, 'Sinus, cosinus, arcus tangens, arcus cotangens czy potęga liczby przyjmują każdą liczbę, więc nic nie trzeba wyrzucać.'],
        [/^Zawężam dziedzinę do przedziału, w którym funkcja jest monotoniczna$/, 'Na tym przedziale funkcja tylko rośnie albo tylko maleje, więc każdy wynik daje raz. Tak umawiamy się na wykładzie, żeby odwrotna istniała.'],
        [/^Stosuję sumę (arcsin i arccos|arctg i arcctg)$/, 'Te dwa kąty razem tworzą kąt prosty, więc ich suma nie zależy od liczby pod spodem.'],
        [/^Zakładam, że f\(x₁\) = f\(x₂\)$/, 'Biorę dwa argumenty, które dają ten sam wynik. Jeśli z tego wyjdzie, że są równe, każdy wynik pojawia się tylko raz.'],
        [/^Mnożę na krzyż przez oba mianowniki$/, 'Mianowniki nie są zerem, bo argumenty są z dziedziny, więc mogę pomnożyć obie strony przez oba naraz.'],
        [/^Przenoszę wszystko na jedną stronę$/, 'Z postaci „coś = 0” łatwo wyłączyć wspólny czynnik i odczytać, kiedy iloczyn jest zerem.'],
        [/^Wyłączam \(x₁ − x₂\) przed nawias$/, 'Gdy $x_{1}=x_{2}$, obie strony są równe, więc różnica $x_{1}-x_{2}$ zawsze dzieli się z tego wyrażenia.'],
        [/^Drugi czynnik nie jest zerem$/, 'Iloczyn jest zerem tylko wtedy, gdy któryś czynnik jest zerem. Drugi nie może, więc zerem jest $x_{1}-x_{2}$.'],
        [/^Drugi czynnik jest dodatni$/, 'Kwadraty nie są ujemne, więc ta suma jest zerem tylko wtedy, gdy oba kwadraty są zerami, a to daje $x_{1}=x_{2}$.'],
        [/^Drugi czynnik może być zerem przy x₁ ≠ x₂$/, 'Wystarczy jedna para różnych argumentów z tym samym wynikiem, żeby funkcja nie była różnowartościowa.'],
        [/^Funkcja .+ jest (rosnąca|malejąca)$/, 'Funkcja, która cały czas rośnie albo cały czas maleje, różnym argumentom daje różne wyniki, więc argumenty muszą być równe.'],
        [/^Odejmuję i dzielę obie strony przez to samo$/, 'Te same liczby po obu stronach się znoszą i zostają same funkcje od $x_{1}$ i $x_{2}$.'],
        [/^Badam monotoniczność$/, 'Mnożenie przez liczbę ujemną zamienia rosnącą na malejącą, a dodawanie liczby nic nie zmienia. Ściśle monotoniczna funkcja nie powtarza wyników.'],
        [/^Szukam dwóch różnych x z tym samym wynikiem$/, 'Ta funkcja się powtarza, więc wystarczy wskazać dwa różne argumenty z tym samym wynikiem.'],
        [/^Pochodna ma stały znak$/, 'Gdy pochodna nie zmienia znaku, funkcja przez całą dziedzinę idzie w jedną stronę i nie wraca do tych samych wartości.'],
        [/^Pochodna zmienia znak$/, 'Gdy funkcja najpierw rośnie, a potem maleje, wraca do wartości, które już przyjęła, więc wyniki się powtarzają.'],
        [/^Stosuję funkcję odwrotną do /, 'Z równości typu $2^{u}=y$ odczytuję samo $u=\\log_{2}y$. Tak samo $\\ln$ zdejmuje $e$, a $\\arcsin$ zdejmuje sinus.'],
        [/^Dziedzina f⁻¹ to zbiór wartości f$/, 'Odwrotna przyjmuje na wejściu wyniki funkcji $f$, więc jej dziedzina to dokładnie zbiór wartości $f$.'],
        [/^Sprawdzam, czy dziedzina jest symetryczna$/, 'Parzystość porównuje $f(x)$ z $f(-x)$. Gdy $-x$ wypada poza dziedzinę, nie ma czego porównać.'],
        [/^Funkcja jest stała$/, 'Wszystkie liczby dają ten sam wynik, więc z wyniku nie da się odczytać, od której liczby zaczęliśmy.'],
        [/^Funkcja nie jest różnowartościowa$/, 'Dwie różne liczby dają ten sam wynik, więc z wyniku nie wiadomo, do której wrócić.'],
        [/^Liczę wierzchołek paraboli$/, 'Najniższy albo najwyższy punkt paraboli leży w wierzchołku, więc jego druga współrzędna to granica zbioru wartości.'],
        [/^Odczytuję zbiór wartości z paraboli$/, 'Ramiona w górę: od wierzchołka wartości tylko rosną. Ramiona w dół: tylko maleją.'],
        [/^Funkcja liniowa przyjmuje każdą wartość$/, 'Wykres to ukośna prosta, która przechodzi przez każdą wysokość.'],
        [/^Funkcja stała$/, 'Dla każdej liczby wynik jest ten sam, więc zbiór wartości ma jeden element.'],
        [/^Zbiór wartości funkcji /, 'Najpierw zapisuję, jakie wyniki daje sama ta funkcja. Każde kolejne działanie ze wzoru wykonuję potem na całej nierówności.'],
        [/^Liczę amplitudę metodą kąta pomocniczego$/, 'Z współczynników przy sinusie i cosinusie liczę $R=\\sqrt{a^{2}+b^{2}}$, czyli największe wychylenie tej fali od zera.'],
        [/^Zapisuję sumę jako jeden sinus$/, 'Przesunięcie fazy nie zmienia zakresu wartości sinusa, więc wynik leży zawsze między $-R$ a $R$.'],
        [/^Mnożę przez −?[\d\/]+( i odwracam znaki nierówności)?$/, (s) => /odwracam/.test(s.label) ? 'Mnożenie przez liczbę ujemną zamienia największą wartość z najmniejszą, więc znaki nierówności się odwracają.' : 'Mnożenie przez liczbę dodatnią rozciąga przedział, a znaki nierówności zostają.'],
        [/^(Dodaję|Odejmuję) [\d\/]+$/, 'Dodanie liczby przesuwa wszystkie wartości o tyle samo, w górę albo w dół.'],
        [/^Szukam asymptot pionowych$/, 'Sprawdzam każde miejsce zerowe dołu ułamka i patrzę, co dzieje się tam z górą.'],
        [/^Szukam asymptoty poziomej$/, 'Dla bardzo dużych $x$ liczą się tylko najwyższe potęgi. Ich porównanie mówi, do czego zbliża się wykres.'],
        [/^Dzielę licznik przez mianownik$/, 'Licznik ma o jeden stopień więcej, więc po podzieleniu zostaje prosta i mała reszta.'],
        [/^Szukam asymptoty ukośnej$/, 'Ułamek z resztą maleje do zera, gdy $x$ rośnie, więc zostaje sama prosta z ilorazu.'],
        [/^Liczę pochodną$/, 'Pochodna mówi, czy wykres w danym miejscu idzie w górę, czy w dół.'],
        [/^Szukam miejsc zerowych pochodnej$/, 'Funkcja może zmienić kierunek tylko tam, gdzie pochodna jest zerem.'],
        [/^Badam znak pochodnej$/, 'W każdym kawałku między zerami biorę jedną liczbę i sprawdzam znak. W całym kawałku znak jest taki sam.'],
        [/^Odczytuję ekstrema$/, 'Gdy funkcja najpierw rośnie, a potem maleje, w tym miejscu jest szczyt, czyli maksimum. Odwrotnie jest dołek, czyli minimum.'],
        [/^Okres funkcji /, 'Liczba przy $x$ mówi, ile razy szybciej biegnie wykres, więc dzielę przez nią podstawowy okres tej funkcji.'],
        [/^Biorę najmniejszą wspólną wielokrotność okresów$/, 'Suma powtarza się dopiero wtedy, gdy powtórzą się wszystkie składniki naraz, czyli po najkrótszym wspólnym czasie.'],
        [/^Stosuję jedynkę trygonometryczną$/, 'Kwadraty sinusa i cosinusa tego samego kąta razem dają zawsze tyle samo, więc zamieniam je na liczbę.'],
        [/^Zamieniam (tangens|cotangens) na iloraz$/, 'Po zapisie przez sinus i cosinus widać, która funkcja stoi w liczniku i w mianowniku, więc da się skracać.'],
        [/^Skracam przez (sin|cos)\(/, 'Ta sama funkcja stoi w liczniku i w mianowniku, więc się skraca. Zakładam, że nie jest zerem.'],
        [/^Zapisuję iloraz jako (tangens|cotangens)$/, 'Iloraz sinusa przez cosinus tego samego kąta ma krótszą nazwę, więc zapisuję go jednym słowem.'],
        // ── D4b: suma sinusów (cosinusów) na iloczyn i kąt potrojony ──
        [/^Zamieniam (sumę|różnicę) (sinusów|cosinusów) na iloczyn$/, 'Dwie funkcje o różnych kątach łączę w jeden iloczyn. Kąty w iloczynie to połowa sumy i połowa różnicy kątów.'],
        [/^Liczę połowy kątów$/, 'W nawiasach są zwykłe wyrażenia z x, więc dodaję je, odejmuję i dzielę przez 2.'],
        [/^Pozbywam się minusa w kącie$/, 'Sinus kąta przeciwnego zmienia znak, a cosinus nie. Dzięki temu w kątach nie zostaje minus.'],
        [/^Rozpisuję (sinus|cosinus) potrojonego kąta$/, 'Jeden kąt to trzy razy drugi. Po rozpisaniu zostaje sam mniejszy kąt, więc wyrazy da się dodać.'],
        [/^Wyłączam −?\d*(sin|cos)\(.+\) przed nawias$/, 'Oba wyrazy zawierają tę samą funkcję i wspólną liczbę, więc wyciągam je przed nawias.'],
        [/^Zamieniam nawias jedynką trygonometryczną$/, 'Jedynka minus kwadrat jednej funkcji to kwadrat drugiej, bo razem dają 1.'],
        [/^Zwijam cosinus podwojonego kąta$/, 'Ten nawias pasuje do wzoru z kwadratem, więc zamiast niego piszę krótszy zapis.'],
        [/^Zwijam sinus podwojonego kąta$/, 'Iloczyn dwóch sinusów i cosinusów pojedynczego kąta to sinus podwojonego kąta, więc go zwijam.'],
        [/^Rozpisuję sinus podwojonego kąta$/, 'Kąt na górze jest podwojony względem kąta na dole. Po zamianie góra też zawiera funkcję z dołu, więc za chwilę ją skrócę.'],
        [/^Porównuję kąty$/, 'Te same funkcje po obu stronach dają równe wartości tylko dla kątów równych albo symetrycznych, z dokładnością do pełnego obrotu.'],
        [/^Wyliczam \w$/, 'Dzielę każdą serię przez liczbę przy niewiadomej; okres też się dzieli.'],
        [/^Rozkładam na czynniki pierwsze$/, 'Dzielę każdą liczbę przez najmniejsze liczby pierwsze, aż zostanie 1. Wtedy widać, z czego się składa.'],
        [/^Mnożę wspólne czynniki$/, 'Biorę czynniki, które są w każdej liczbie, tyle razy, ile występują najmniej. Ich iloczyn dzieli wszystkie liczby.'],
        [/^Mnożę czynniki w najwyższej potędze$/, 'Biorę każdy czynnik tyle razy, ile najwięcej występuje. Ten iloczyn dzieli się przez każdą z liczb.'],
        [/^Nie ma wspólnych czynników$/, 'Liczby nie mają wspólnego czynnika pierwszego, więc jedynym wspólnym dzielnikiem jest 1.'],
        [/^Liczę p$/, 'Wstawiam $a$ i $b$ z tej funkcji; $p$ to pierwsza współrzędna wierzchołka.'],
        // ── styczna i pochodna w punkcie (2026-12-07) ──
        [/^Liczę f\(/, 'Wstawiam punkt do funkcji. Tak dostaję wysokość, na której styczna dotyka wykresu.'],
        [/^Liczę f′\(/, 'Wstawiam punkt do pochodnej. Tak dostaję nachylenie stycznej w tym miejscu.'],
        [/^Liczę q$/,'Wstawiam $p$ za $x$ do wzoru i liczę drugą współrzędną wierzchołka.'],
        [/^Zapisuję postać kanoniczną$/, 'Postać $a(x-p)^{2}+q$ od razu pokazuje wierzchołek i to, czy parabola idzie w górę, czy w dół.'],
        [/^Zamieniam procent na ułamek$/, 'Liczę, ile to setnych: liczbę procentów dzielę przez 100.'],
        [/^Mnożę ułamek przez liczbę$/, 'Ułamek z poprzedniego kroku mówi, jaką część tej liczby bierzemy.'],
        [/^Liczę procent z liczby$/, 'Najpierw sprawdzam, ile to jest ten procent z liczby.'],
        [/^Dodaję procent do liczby$/, 'Do wyjściowej kwoty dokładam część policzoną przed chwilą.'],
        [/^Odejmuję procent od liczby$/, 'Od wyjściowej kwoty zabieram część policzoną przed chwilą.'],
        [/^Zapisuję część jako ułamek$/, 'Część dzielona przez całość mówi, jaki to kawałek całości.'],
        [/^Zamieniam ułamek na procent$/, 'Ułamek razy 100% daje procent: ile setnych części całości to jest.'],
        [/^Zamieniam strony$/, 'Równość działa w obie strony, a niewiadomą wygodniej mieć po lewej.'],
        [/^Upraszczam obie strony$/, 'Liczę to, co da się policzyć po obu stronach, żeby zostało krótkie równanie.'],
        [/^Mnożę obie strony przez /, (s) => s.dens ? (s.dens.length > 1 ? 'Mianowniki to ' + s.dens.join(', ').replace(/, (\d+)$/, ' i $1') + '. Mnożę przez ich najmniejszą wspólną wielokrotność, żeby zniknęły wszystkie ułamki.'
            : 'W mianowniku stoi ' + s.dens[0] + ', więc po pomnożeniu każdego wyrazu przez tę liczbę ułamki znikają.')
            : /przez .*[a-z(]/.test(s.label)
            ? 'Po pomnożeniu niewiadoma wychodzi z dołu ułamka, a liczby spoza dziedziny odrzucę na końcu.'
            : /przez \d+$/.test(s.label) ? 'Niewiadoma jest podzielona przez ' + /przez (\d+)$/.exec(s.label)[1] + ', więc mnożenie przez tę liczbę cofa dzielenie i niewiadoma zostaje sama.'
            : 'Przy niewiadomej stoi ułamek. Mnożę przez ten ułamek odwrócony, bo ich iloczyn to 1 i niewiadoma zostaje sama.'],
        [/^Wyznaczam dziedzinę$/, (s) => / ≥ 0/.test(s.math) ? ((s.math.match(/ ≥ 0/g) || []).length > 1 ? 'Pod pierwiastkiem i po drugiej stronie nie może być liczby ujemnej. Oba warunki muszą zachodzić naraz, więc biorę ich część wspólną.' : 'Pierwiastek kwadratowy liczymy tylko z liczb nieujemnych i sam nie jest ujemny.')
            : / > 0/.test(s.math) ? 'Logarytm istnieje tylko dla liczb dodatnich, więc argument musi być większy od zera.'
            : 'Przez zero dzielić nie wolno, więc wykluczam liczby, które zerują mianownik.'],
        [/^Zapisuję obie strony jako potęgi /, (s) => /= 1\//.test(s.math) ? 'Chcę tę samą podstawę po obu stronach. Ułamek z jedynką w liczniku to potęga z minusem: $\\frac{1}{a^{n}}=a^{-n}$.'
            : /^\d+ = \d+[¹²³⁴⁵⁶⁷⁸⁹]/.test(s.math) && /\)\^/.test(s.math) ? '$' + s.math.split('\n')[0].replace(/ /g, '').replace(/[⁰¹²³⁴⁵⁶⁷⁸⁹]+/, (u) => '^{' + [...u].map(ch => SUP.indexOf(ch)).join('') + '}') + '$, więc na dole z obu stron może stać ta sama liczba. Liczby na górze wtedy mnożę.'
            : /\)\^/.test(s.math) ? 'Jedna strona to potęga podniesiona do potęgi. Zamieniam ją na zwykłą potęgę, mnożąc oba wykładniki.'
            : 'Chcę tę samą podstawę po obu stronach, bo wtedy wystarczy porównać wykładniki.'],
        [/^Liczę wykładnik ze wzoru skróconego$/, 'Podstawa $f$ jest prawie jedynką, więc o wyniku decyduje $g$ razy $(f-1)$, a nie sam wykładnik.'],
        [/^Różniczkuję wynik$/, 'Liczę pochodną po kawałku: najpierw każdy składnik osobno, na końcu zbieram wszystko razem.'],
        [/^Dzielę schematem Hornera$/, (s, _t, c) => {
            const br = / w (liczniku|mianowniku)$/.test(s.label) && !(c.prev && /^Szukam pierwiastka/.test(c.prev.label)) && /: \(([^)]*)\)⟧/.exec(s.math);
            // [EN] w granicy pierwiastek znamy z 0/0 — bez szukania wśród dzielników
            return br ? 'Wstawienie dało $\\frac{0}{0}$, więc ten wielomian zeruje się w tym punkcie i dzieli się przez $(' + br[1].replace(/ − /g, '-').replace(/ \+ /g, '+') + ')$.'
                : 'Wiem już, że nawias z tym pierwiastkiem dzieli wielomian, więc liczę, co zostaje po podzieleniu.';
        }],
        [/^Zapisuję iloczyn$/, 'Wielomian to dzielnik razy wynik dzielenia, więc rozpisuję go na dwa nawiasy.'],
        [/^Szukam dwóch liczb o sumie/, 'Sprawdzam pary dzielników wyrazu wolnego, aż zgodzi się też suma.'],
        [/^Szukam pierwiastka/, (s) => /dzielniki/.test(s.math) ? 'Całkowity pierwiastek takiego wielomianu musi dzielić liczbę bez $x$, więc sprawdzam jej dzielniki, aż któryś da 0.' : 'Szukam liczby, dla której wielomian daje 0. Wtedy nawias z tą liczbą dzieli wielomian.'],
        [/^Nie ma pierwiastków wymiernych/, 'Żaden dzielnik wyrazu wolnego nie zeruje wielomianu, więc prościej go nie rozłożymy.'],
        [/^Wyłączam wspólny czynnik/, (s, _t, c) => s.formula ? (c.steps.indexOf(s) <= 1 ? 'Zaczynam od tego, bo po wyjęciu wspólnej części w nawiasie zostaje prostsze wyrażenie.'
            : 'Wszystkie wyrazy tego wielomianu mają wspólną część; po jej wyjęciu w nawiasie zostaje prostsze wyrażenie.')
            : 'Ten sam czynnik jest w każdym wyrazie, więc wyciągam go przed nawias.'],
        // ── rozkład jak w szkole ──
        [/^Zwijam kwadrat (sumy|różnicy)$/, 'Sprawdzam, czy pierwszy i ostatni wyraz to kwadraty i czy środkowy pasuje; jeśli tak, wystarczy jeden nawias.'],
        [/^Rozkładam (różnicę|sumę) sześcianów$/, 'Liczbę zapisuję jako trzecią potęgę, więc od razu widzę, co wstawić za $a$ i $b$.'],
        [/^Grupuję wyrazy w pary$/, 'Patrzę na pierwsze dwa i ostatnie dwa wyrazy osobno: po wyjęciu z nich czegoś zostaje ten sam nawias.'],
        [/^Wyłączam wspólny nawias$/, 'Oba składniki mają ten sam nawias, więc wyciągam go przed nawias jak zwykłą liczbę.'],
        [/^Podstawiam [tu] w miejsce /, (s) => /\^|sin|cos|tg/.test(s.label) ? 'Całe wyrażenie zastępuję jedną literą. Zostaje zwykłe równanie, a warunek mówi, jakie wartości ta litera może mieć.'
            : 'Tu największa potęga to podwojona środkowa, więc po zamianie zostaje trójmian, który już umiem rozłożyć.'],
        [/^(Sprawdzam warunek|Odrzucam [tu] spoza warunku) /, (s) => /> 0/.test(s.label) ? 'Potęga liczby dodatniej jest zawsze dodatnia, więc liczba ujemna albo zero odpada.'
            : 'Sinus i cosinus przyjmują wartości tylko od −1 do 1, więc liczba spoza tego przedziału odpada.'],
        [/^Wracam do [a-z]$/, (s) => /\^|sin|cos|tg/.test(s.math) ? 'Litera pomocnicza to nie wynik. Wpisuję z powrotem wyrażenie i rozwiązuję każde równanie osobno.'
            : 'Zamiast litery pomocniczej wpisuję z powrotem potęgę, bo wynik ma być zapisany przez wyjściową zmienną.'],
        [/^Wciągam liczbę do nawiasów$/, 'Dzielę liczbę sprzed iloczynu na dwa równe czynniki i każdy wymnażam przez swój nawias. Wychodzi ta sama postać co ze wzoru.'],
        [/^Wciągam liczbę do nawiasu$/, 'Zamiast ułamka w nawiasie wolę liczby całkowite, bo tak zapisuje się czynniki.'],
        [/^Porządkuję czynniki$/, (s) => {
            const [l, r] = s.math.split(' = '), lead = (/** @type {string} */ t) => (/^[^(a-z]*/.exec(t) || [''])[0];
            return r !== undefined && lead(l) !== lead(r) ? 'Liczby z nawiasów wyjmuję przed iloczyn i ustawiam nawiasy w stałej kolejności.'
                : 'To ten sam iloczyn, tylko nawiasy ustawiam w stałej kolejności, jak w wyniku.';
        }],
        [/^Odkładam minus$/, 'Liczby pierwsze są dodatnie, więc rozkładam liczbę bez minusa, a minus dopisuję przed wynik.'],
        [/^Dzielę przez kolejne liczby pierwsze$/, 'Dzielę przez najmniejszą liczbę pierwszą, przez którą się da, aż zostanie 1.'],
        [/^Zbieram czynniki pierwsze$/, 'Liczby, przez które dzieliłem, dają razem wyjściową liczbę; powtórzone zapisuję jako potęgę.'],
        [/^Nie ma wspólnego czynnika/, 'Żaden czynnik nie powtarza się we wszystkich wyrazach.'],
        [/^Brak rozwiązań$/, 'Żadna liczba nie spełnia równania.'],
        [/^Wyznaczam (?!A i B$)/, 'Chcę mieć tę niewiadomą samą po jednej stronie.'],
        [/^Mianownik jest kwadratem$/, 'Kwadrat nie jest ujemny, więc wystarczy sprawdzić, kiedy jest zerem.'],
        [/^Zmiana znaku$|^Zmieniam znak$/, 'Minus przed liczbą zmienia jej znak na przeciwny.'],
        // ── ułamki i kolejność działań ──
        [/^Sprowadzam do wspólnego mianownika/, (s) => s.dens
            ? '$' + s.dens[2] + '$ to najmniejsza liczba, którą dzielą $' + s.dens[0] + '$ i $' + s.dens[1] + '$, więc rozszerzam do niej oba ułamki.'
            : 'Dodawać i odejmować można tylko ułamki o tym samym mianowniku.'],
        [/^Mnożę ułamki$/, 'Licznik mnożę przez licznik, a mianownik przez mianownik.'],
        [/^Dzielę ułamki$/, 'Dzielenie przez ułamek to mnożenie przez jego odwrotność: licznik i mianownik zamieniają się miejscami.'],
        [/liczniki$/, 'Mianowniki są już równe, więc dodajemy albo odejmujemy tylko liczniki, a mianownik przepisujemy.'],
        // [EN] mnożenie i dzielenie obok siebie: od lewej do prawej (S49), np. 6 : 2 · 3 = 3 · 3
        [/^(Mnożę|Dzielę)$/, (_s, _t, c) => c.prev && /[:·]/.test(c.prev.math.replace(/^.*= /, '')) && /:/.test(c.prev.math) && /·/.test(c.prev.math)
            ? 'Mnożenie i dzielenie mają równą rangę, więc liczę od lewej do prawej.'
            : 'Z tego, co zostało w wyrażeniu, najpierw liczę to, co stoi wyżej w kolejności działań.'],
        [/^(Dodaję|Odejmuję|Mnożę|Dzielę|Potęguję)$|^Najpierw nawias/, (_s, _t, c) => c.prev && /^(Dodaję|Odejmuję|Mnożę|Dzielę|Potęguję)$|^Najpierw nawias/.test(c.prev.label)
            ? 'Dalej według kolejności działań.'
            : 'Z tego, co zostało w wyrażeniu, najpierw liczę to, co stoi wyżej w kolejności działań.'],
        [/^Dzielę licznik przez mianownik$/, 'Licznik ma za wysoką potęgę na rozkład. Dzielę go przez mianownik: zostaje całość i ułamek z niższym licznikiem.'],
        [/^Wyciągam kwadrat spod pierwiastka$/, 'Z pełnego kwadratu pierwiastek jest dokładny: $\\sqrt{4\\cdot 2}=\\sqrt{4}\\cdot\\sqrt{2}=2\\sqrt{2}$.'],
        [/^Liczę pierwiastek$/, 'Szukam liczby, która podniesiona do kwadratu da liczbę pod pierwiastkiem.'],
        [/^Dzielę każdy wyraz licznika przez /, 'W mianowniku jest jeden wyraz, więc dzielę przez niego każdy wyraz licznika osobno i skracam.'],
        [/^Wymnażam nawiasy$/, 'Mnożę każdy wyraz z jednego nawiasu przez każdy wyraz z drugiego.'],

        // ── pochodne ──
        [/^Rozpoznaję iloczyn$/, 'Nazywam obie części literami $u$ i $v$, żeby potem łatwo wstawić je do wzoru.'],
        [/^Rozpoznaję iloraz$/, 'Funkcja to ułamek: licznik nazywam $u$, mianownik $v$, żeby użyć wzoru na pochodną ilorazu.'],
        [/^Wstawiam do wzoru$/, 'Mam już $u$, $v$ i ich pochodne. Wstawiam je do wzoru w tej samej kolejności co we wzorze.'],
        [/^Liczę pochodną złożoną$/, (s) => s.outer ? 'Cały nawias zastępuję jedną literą $' + ((/^([a-z]) = /.exec(s.math) || [0, 'u'])[1]) + '$. Wtedy widać, jaki wzór z tablicy pasuje do części zewnętrznej.' : 'W środku nie stoi samo $x$, tylko dłuższe wyrażenie, więc sama tablica nie wystarczy.'],
        [/^Liczę pochodną każdego wyrazu$|^Rozbijam na sumę pochodnych$/, 'Pochodną sumy liczymy wyraz po wyrazie, a pochodna stałej to 0.'],
        [/^Stała zostaje przed pochodną$/, 'Czynnik bez zmiennej, po której liczę pochodną, odsuwam na bok. Inna litera też jest takim czynnikiem.'],
        [/^Mnożę przez pochodną środka$/, 'Kończę wzór na funkcję złożoną: wstawiam policzoną pochodną środka i mnożę.'],
        [/^Mnożę przez stałą$/, 'Na koniec dokładam odsunięty czynnik do gotowego wyniku.'],
        [/^Liczę pochodną potęgi$/, (s) => {
            const n = powerOf(s.math, POW);
            if (!n) return 'Wykładnik schodzi przed zmienną, a potęga maleje o 1.';
            if (n[0] === n[1]) return 'Tu $n=1$, bo $x=x^{1}$, a $x^{0}=1$.';
            return 'Tu $n=' + texRat(n[0], n[1]) + '$, a nowy wykładnik to $' + texRat(n[0] - n[1], n[1]) + '$.';
        }],
        [/^Korzystam z tablicy pochodnych$/, 'Pod funkcją stoi samo $x$, więc nic więcej nie trzeba liczyć.'],
        [/^Wstawiam policzoną całkę$/, 'Mała całka jest już policzona, więc wstawiam ją na jej miejsce we wzorze.'],
        [/^Całkuję każdą część$/, (s) => /cos\(2/.test(s.math) ? 'W $\\cos 2x$ jest w środku $2x$, więc całkując, dzielę jeszcze przez 2.' : 'Obie części są w tablicy całek, więc wyniki od razu przepisuję.'],
        [/^Składam całość$/, 'Zbieram nawiasy z poprzednich kroków w jeden iloczyn: to rozkład całego wyrażenia.'],
        [/^Składam wynik$/, 'Wstawiam policzone części do wzoru i zapisuję całość.'],
        // ── całki ──
        [/^Całka sumy/, 'Każdy wyraz osobno ma swój gotowy wzór, a razem nie. Rozdzielam więc wyrazy i liczę je po kolei.'],
        [/^Stałą wyłączam przed całkę$/, (s) => {
            const v = / d([a-z])(?= |$)/.exec(s.math); // [EN] po podstawieniu zmienną całkowania jest t, nie x
            return 'Czynnik liczbowy odsuwam na bok, a całkuję samo wyrażenie ' + (v ? 'z $' + v[1] + '$.' : 'pod całką.');
        }],
        [/^Mnożę przez wyłączoną stałą$/, 'Na końcu mnożę wynik przez liczbę, którą wcześniej wyłączyłem przed całkę.'],
        [/^Całkuję stałą$/, (s) => {
            const v = (/ d([a-z])(?= |$)/.exec(s.math) || ['', 'x'])[1];
            return 'Całka z liczby $k$ to $k\\cdot ' + v + '$, bo $(k\\cdot ' + v + ')^{\\prime}=k$.';
        }],
        [/^Całkuję przez części$/, (s, _t, c) => c.next && c.next.label === 'Całkuję przez części drugi raz'
            ? 'Pochodne $e^{ax}$ i sinusa nie upraszczają się, tylko krążą. Liczymy przez części dwa razy, aż wróci ta sama całka.'
            : /^(ln|log|arctg|arcsin)/.test(s.partsU || '')
            ? 'Za $u$ biorę logarytm albo funkcję odwrotną: jej całki nie znam, a pochodna jest prostym ułamkiem.'
            : 'Za $u$ biorę wielomian, bo po zróżniczkowaniu jego potęga maleje. Druga część łatwo się całkuje i nie robi się trudniejsza.'],
        // [EN] C2: całka cykliczna i pole
        [/^Całkuję przez części drugi raz$/, 'Za $u$ znów biorę funkcję trygonometryczną, a za $dv$ to samo $e^{ax}\\,dx$. Wtedy po prawej pojawia się wyjściowa całka.'],
        [/^Wstawiam i dostaję równanie z całką$/, 'Drugą całkę zastępuję tym, co właśnie wyszło. Po prawej stronie znów stoi wyjściowa całka, więc traktuję ją jak niewiadomą w równaniu.'],
        [/^Przenoszę całkę na lewą stronę$/, 'Obie kopie całki zbieram po lewej, tak jak niewiadomą w równaniu. Przeniesiony wyraz zmienia znak.'],
        [/^Dzielę przez /, 'Dzielę obie strony przez liczbę stojącą przy całce, żeby została sama całka.'],
        [/^Korzystam z gotowego wzoru$/, 'Wzór jest wynikiem tego samego rachunku co dwa razy przez części, tylko dla dowolnych $a$ i $b$. Wystarczy wstawić liczby.'],
        [/^Szukam punktów przecięcia$/, 'Pole ograniczają punkty, w których wykresy się spotykają. Przyrównuję funkcje do siebie i rozwiązuję równanie.'],
        [/^Sprawdzam, która funkcja jest wyżej/, 'Między dwoma punktami przecięcia wykresy się nie mijają, więc wystarczy jeden punkt, np. środek. Całkuję „wyższa minus niższa”, żeby pole wyszło dodatnie.'],
        [/^Wykres jest pod osią/, 'Pod osią całka z funkcji wychodzi ujemna, a pole jest zawsze dodatnie. Dlatego całkuję minus funkcję.'],
        [/^Liczę całkę/, 'Pole kawałka to całka oznaczona: funkcja pierwotna w górnej granicy minus w dolnej.'],
        [/^Dodaję pola kawałków$/, 'Całe pole to suma pól wszystkich kawałków, każdy policzony jako liczba dodatnia.'],
        [/^Podstawiam do wzoru$/, 'Wstawiamy $u$, $v$ i $du$ do wzoru na całkowanie przez części.'],
        [/^Podstawienie: /, 'Zastępujemy wnętrze jedną literą, żeby całka wyglądała jak wzór z tablicy.'],
        [/^Wracam do zmiennej /, 'Na końcu zamieniamy literę pomocniczą z powrotem na wyrażenie z początku.'],
        [/^Całkuję potęgę$/, (s) => {
            const n = powerOf(s.math, INT_POW);
            if (!n) return 'To odwrotność pochodnej potęgi.';
            const m = texRat(n[0] + n[1], n[1]);
            const x = (/⟦∫ ([a-z])/.exec(s.math) || ['', 'x'])[1];
            return 'Tu $n=' + texRat(n[0], n[1]) + '$, więc w wyniku jest $' + x + '^{' + m + '}$ i dzielenie przez $' + m + '$.';
        }],
        [/^Korzystam z tablicy całek$/, (s) => s.formula && s.formula.id === 'calka-arctg'
            ? 'To nie jest gotowy wynik do przepisania: odczytuję $' + ((s.formula.litery || {}).a || 'a') + '$ z mianownika i wstawiam je w dwa miejsca wzoru.'
            : 'Ta funkcja jest w tablicy całek, więc wynik od razu przepisuję.'],
        [/^Korzystam z tożsamości$/, (s) => s.formula && s.formula.id === 'tg-kwadrat'
            ? 'Po zamianie nie ma już kwadratu tangensa, a obie części umiemy scałkować.'
            : 'Po zamianie zostają dwie łatwe całki: ze stałej i z $\\cos 2x$.'],
        [/^Rozkładam mianownik$/, 'Najpierw rozkładam mianownik na nawiasy, bo od nich zależą ułamki, na które rozbijemy całą całkę.'],
        [/^Zapisuję ułamki proste$/, 'Szukam liczb $A$ i $B$. Mnożę obie strony przez mianownik, żeby pozbyć się ułamków.'],
        [/^Wyznaczam A i B$/, 'Biorę miejsca zerowe mianownika, bo przy nich w równaniu zostaje tylko jedna niewiadoma.'],
        [/^Wstawiam A i B$/, 'Z policzonymi A i B ułamek rozpada się na dwa proste, z których każdy umiem scałkować.'],
        [/^Rozkład na ułamki proste$/, 'Dzielimy ułamek na prostsze części, z których każdą umiemy scałkować.'],
        [/^Liczę F\(b\) − F\(a\)$/, 'Najpierw górna granica, potem dolna; kolejność jest ważna, bo odejmujemy.'],
        // ── ciągi i kombinatoryka ──
        [/^Kombinacje \(symbol Newtona\)$/, 'Wybieramy podzbiór bez patrzenia na kolejność, więc dzielimy jeszcze przez liczbę przestawień wybranych elementów.'],
        [/^Wariacje bez powtórzeń$/, 'Wybieramy kolejne miejsca bez powtarzania elementów, a kolejność ma tu znaczenie.'],
        [/^Permutacje$/, 'Ustawiamy wszystkie elementy w szeregu, więc na każde kolejne miejsce zostaje o jeden wybór mniej.'],
        [/^Stosuję wzory na sumy potęg$/, 'Zamiast sumować każdy wyraz z osobna, zastępujemy sumę potęg gotowym wzorem zależnym od górnej granicy.'],
        [/^Wzór ogólny ciągu arytmetycznego$/, 'Skoro różnica między sąsiednimi wyrazami jest stała, cały ciąg daje się zapisać jednym liniowym wzorem.'],
        [/^Wzór ogólny ciągu geometrycznego$/, 'Skoro iloraz kolejnych wyrazów jest stały, każdy wyraz powstaje z pierwszego przez kolejne mnożenia przez iloraz.'],
        [/^Wzór rekurencyjny ciągu$/, 'Każdy wyraz od trzeciego jest sumą dwóch poprzednich, więc reguła pozwala dopisać dowolną liczbę kolejnych wyrazów.'],
        // ── liczby zespolone (etap C4a) ──
        [/^Odczytuję część rzeczywistą$/, 'W zapisie $a+bi$ bierzemy składnik $a$, który stoi bez $i$.'],
        [/^Odczytuję część urojoną$/, 'W zapisie $a+bi$ bierzemy sam współczynnik $b$ stojący przy $i$.'],
        [/^Zmieniam znak części urojonej$/, 'Odwracamy znak tylko przy składniku z $i$, a początek zostaje bez zmian.'],
        [/^Liczę moduł liczby zespolonej$/, 'Liczymy odległość punktu od zera z twierdzenia Pitagorasa.'],
        [/^Wyznaczam argument główny$/, 'Dzielimy obie współrzędne przez moduł i odczytujemy kąt właściwej ćwiartki.'],
        [/^Zapisuję postać trygonometryczną$/, 'Wstawiamy policzony moduł i kąt do zapisu z cosinusem i sinusem.'],
        [/^Zapisuję postać wykładniczą$/, 'Wstawiamy policzony moduł i kąt do zapisu z $e^{i\\varphi}$.'],
        [/^Wyznaczam pierwiastki kwadratowe$/, 'Z układu dla $x^{2}$ i $y^{2}$ dostajemy obie przeciwne liczby dające kwadrat $z$.'],
        [/^Wyznaczam pierwiastki ze wzoru de Moivre’a$/, 'Wstawiamy kolejne $k$ i wyliczamy wartości cosinusa oraz sinusa dla każdego kąta.'],
        [/^Sprawdzam pierwiastki przez podniesienie do potęgi$/, 'Podniesienie wyznaczonego pierwiastka do potęgi musi oddać początkową liczbę.'],
        [/^Korzystam z cykliczności potęg i$/, 'Dzielimy wykładnik przez 4 i zostawiamy samą resztę.'],
        [/^Mnożę licznik i mianownik przez sprzężenie mianownika$/, 'Chcemy usunąć $i$ z dołu, mnożąc górę i dół przez ten sam czynnik.'],
        [/^Wymnażam licznik$/, 'Mnożymy każdy składnik przez każdy, a potem zamieniamy $i^{2}$ na $-1$.'],
        [/^Wymnażam mianownik$/, 'Iloczyn pary sprzężonej to różnica kwadratów, więc jednostka $i$ znika z dołu.'],
        [/^Dzielę obie części przez mianownik$/, 'Osobno dzielimy składnik bez $i$ i osobno ten, który stoi przy $i$.'],
        [/^Liczę potęgę modułu i nowy kąt$/, 'Odrzucamy pełne obroty o $2\\pi$, bo nie zmieniają cosinusa ani sinusa.'],
        [/^Wstawiam wartości cosinusa i sinusa$/, 'Odczytujemy obie wartości z tabeli i mnożymy je przez policzoną potęgę.'],
        [/^Liczę cosinus i sinus$/, 'Kąt jest w radianach; gdy nie ma go w tabeli, zaokrąglamy do czterech miejsc.'],
        [/^Liczę każdą część osobno$/, 'Każdą część sprowadzamy najpierw do zapisu $a+bi$, a dopiero potem składamy całość.'],
        [/^Najpierw upraszczam jedną część$/, 'Ta część nie jest jeszcze w zapisie $a+bi$, więc liczymy ją przed resztą.'],
        [/^Stosuję wzór de Moivre’a$/, 'Wstawiam wyznaczone $r$ oraz $\\varphi$, liczę cosinus z sinusem i przechodzę na zapis $a+bi$.'],
        [/^Wymnażam liczby zespolone$/, 'Mnożymy każdy składnik przez każdy i zamieniamy $i^{2}$ na $-1$.'],
        [/^Stosuję wzór Eulera$/, 'Zamieniamy wykładnik urojony na cosinus i sinus, a potem liczymy ich wartości.'],
        [/^Dodaję liczby zespolone$/, 'Łączymy osobno składniki bez $i$ i osobno składniki przy $i$.'],
        [/^Odejmuję liczby zespolone$/, 'Odejmujemy osobno składniki bez $i$ i osobno składniki przy $i$.'],
        [/^Upraszczam wyrażenie zespolone$/, 'Wykonujemy działania po kolei i zbieramy wyrazy podobne przy $i$.'],
        [/^Liczę pierwiastek z ujemnej delty w ℂ$/, 'Rozdzielam znak minus pod znakiem pierwiastka i wprowadzam jednostkę urojoną $i$.'],
        [/^Wyznaczam rozwiązania zespolone$/, 'Wstawiamy współczynniki i urojony pierwiastek z delty do wzoru na oba wyniki.'],
        // ── C4b: macierze i wyznaczniki ──
        [/^Dodaję odpowiadające elementy macierzy$/, 'Sumujemy pary liczb na identycznych pozycjach wiersz po wierszu.'],
        [/^Odejmuję odpowiadające elementy macierzy$/, 'Liczymy różnice na każdej pozycji z zachowaniem kolejności składników.'],
        [/^Mnożę każdy element macierzy przez liczbę$/, 'Skalujemy całą tabelę, mnożąc wszystkie pola po kolei przez ten sam czynnik.'],
        [/^Dzielę każdy element macierzy przez liczbę$/, 'Dzielenie przez liczbę wykonujemy niezależnie na każdej komórce tablicy.'],
        [/^Zmieniam znaki elementów macierzy$/, 'Minus przed tablicą odwraca znak w każdym polu.'],
        [/^Mnożę wiersze pierwszej macierzy przez kolumny drugiej$/, 'Dla każdego pola wyliczamy sumę iloczynów odpowiadających sobie par liczb.'],
        [/^Zapisuję wynik mnożenia macierzy$/, 'Wpisujemy wyznaczone wartości na właściwe współrzędne nowej tablicy.'],
        [/^Mnożę macierze$/, 'Składamy iloczyn wierszy lewego czynnika z kolumnami prawego czynnika.'],
        [/^Podnoszę macierz do potęgi zerowej$/, 'Zerowy wykładnik daje zawsze jedynki na przekątnej i zera poza nią.'],
        [/^Podnoszę macierz do potęgi pierwszej$/, 'Pierwsza potęga pozostawia tablicę bez żadnych modyfikacji.'],
        [/^Mnożę kolejną potęgę macierzy$/, 'Przemnażamy bieżący wynik przez tablicę bazową, podnosząc wykładnik o jeden.'],
        [/^Potęguję macierz$/, 'Wykonujemy kolejne mnożenia tablicy przez samą siebie.'],
        [/^Podnoszę macierz odwrotną do potęgi$/, 'Dla ujemnego wykładnika podnosimy wyznaczoną odwrotność do dodatniej potęgi.'],
        [/^Zamieniam wiersze na kolumny$/, 'Odbijamy tabelę względem przekątnej: numer wiersza staje się numerem kolumny.'],
        [/^Sumuję elementy z głównej przekątnej$/, 'Bierzemy wyłącznie pola o równych numerach wiersza i kolumny, potem je dodajemy.'],
        [/^Odczytuję jedyny element macierzy$/, 'Dla tablicy jednopolowej wartość wyznacznika pokrywa się z tą liczbą.'],
        [/^Mnożę na krzyż i odejmuję przekątne$/, 'Bierzemy iloczyn $a\\cdot d$ i odejmujemy od niego $b\\cdot c$.'],
        [/^Stosuję regułę Sarrusa$/, 'Rozpisujemy trzy pełne przekątne w dół z plusem i trzy w górę z minusem.'],
        [/^Sumuję iloczyny przekątnych$/, 'Osobno zbieramy część dodatnią oraz ujemną, po czym bierzemy ich różnicę.'],
        [/^Rozwijam wyznacznik względem /, 'Zera w wybranej linii od razu odpadają, więc zostają wyłącznie niezerowe podwyznaczniki.'],
        [/^Wstawiam podwyznaczniki i sumuję$/, 'Policzone wartości mnożymy przez wyrazy wybranej linii i dodajemy z właściwymi znakami.'],
        [/^Liczę dziewięć dopełnień algebraicznych$/, 'Dla każdego pola skreślamy jego wiersz i kolumnę, a znak zmienia się jak na szachownicy.'],
        [/^Dopełnienia z wiersza \d$/, 'Znaki idą naprzemiennie, jak pola szachownicy.'],
        [/^Działam na otrzymanych liczbach$/, 'Po policzeniu wyznacznika lub śladu zostaje zwykły rachunek.'],
        [/^Liczę wyznaczniki podmacierzy 2×2$/, 'Każdy mniejszy wyznacznik liczymy na krzyż, osobno dla każdego wyrazu linii.'],
        [/^Wykonuję operacje elementarne na wierszach$/, 'Zerujemy kolejne pozycje w kolumnie, przekształcając wiersze do prostszej postaci.'],
        [/^Mnożę elementy na głównej przekątnej$/, 'W tablicy trójkątnej wystarczy wymnożyć przekątną i uwzględnić parzystość zamian.'],
        [/^Sprawdzam wyznacznik macierzy$/, 'Zerowa wartość wyznacznika od razu rozstrzyga o braku odwrotności.'],
        [/^Sprawdzam warunek odwracalności$/, 'Skoro wyznacznik nie znika, możemy bezpiecznie wyznaczyć odwrotność.'],
        [/^Buduję macierz blokową \[A \| I\]$/, 'Stawiamy obok siebie $A$ i blok jednostkowy, by przekształcać oba naraz.'],
        [/^Liczę wyznacznik macierzy$/, 'Wyznaczamy dokładną wartość liczbową wyznacznika przed kolejnym etapem.'],
        [/^Transponuję macierz dopełnień$/, 'Odbijamy tablicę dopełnień po przekątnej.'],
        [/^Mnożę macierz dołączoną przez 1\/det\(A\)$/, 'Dzielimy każde pole macierzy dołączonej przez wyliczony wyznacznik.'],
        [/^Wyznaczam macierz odwrotną$/, 'Dobieramy tablicę spełniającą równość $A\\cdot A^{-1}=I$.'],
        [/^Zliczam niezerowe wiersze w postaci schodkowej$/, 'Wiersze złożone z samych zer odpadają, a pozostałe dają końcowy rząd.'],
        [/^Wyznaczam rząd macierzy$/, 'Sprawdzamy ile wierszy po schodkowaniu pozostaje niezerowych.'],
        [/^Porównuję rzędy macierzy A i \[A \| b\]$/, 'Zestawienie obu rzędów z liczbą niewiadomych wskazuje typ układu.'],
        [/^Odczytuję rozwiązanie z postaci zredukowanej$/, 'Po wyzerowaniu wszystkiego poza przekątną prawa kolumna daje wprost wartości niewiadomych.'],
        [/^Liczę wyznacznik główny macierzy współczynników$/, 'Bierzemy tablicę liczb przy niewiadomych — to nasz mianownik w dalszym dzieleniu.'],
        [/^Liczę wyznaczniki z kolumną wyrazów wolnych$/, 'Podstawiamy prawą stronę w kolejne kolumny tablicy współczynników.'],
        [/^Dzielę wyznaczniki przez W$/, 'Każdą niewiadomą dostajemy jako iloraz jej wyznacznika przez wyznacznik główny.'],
        [/^Oceniam układ dla W = 0$/, 'Przy zerowym wyznaczniku głównym rzędy rozstrzygają między sprzecznością a nieskończonością rozwiązań.'],
        // ── C4c: szeregi i wzór Taylora ──
        [/^Rozpoznaję szereg geometryczny$/, 'Dzielę dwa sąsiednie wyrazy i dostaję zawsze tę samą liczbę, więc to ciąg geometryczny.'],
        [/^Sprawdzam warunek konieczny$/, 'Najpierw patrzę, czy wyrazy w ogóle maleją do zera, bo inaczej dalsze liczenie nie ma sensu.'],
        [/^Liczę sumę szeregu geometrycznego$/, 'Iloraz ma moduł mniejszy od jedynki, więc wstawiam pierwszy wyraz i iloraz do gotowego wzoru.'],
        [/^Sprawdzam sumą częściową$/, 'Dodaję wprost pierwsze kilkadziesiąt wyrazów i patrzę, czy wynik zbliża się do policzonej sumy.'],
        [/^Liczę iloraz kolejnych wyrazów$/, 'Dzielę wyraz o numerze $n+1$ przez wyraz o numerze $n$ i skracam silnie oraz potęgi.'],
        [/^Liczę granicę ilorazu$/, 'Sprawdzam, do jakiej liczby zmierza iloraz, gdy numer wyrazu rośnie bez końca.'],
        [/^Porównuję granicę z 1$/, 'O zbieżności decyduje to, czy otrzymana granica leży poniżej jedynki, czy powyżej.'],
        [/^Kryterium (d’Alemberta|Cauchy’ego) nie rozstrzyga$/, 'Granica wyszła równa jeden, a wtedy to narzędzie milczy, więc nie wyciągam z niego wniosku.'],
        [/^Liczę pierwiastek n-tego stopnia z wyrazu$/, 'Wyraz to potęga o wykładniku $n$, więc pierwiastek tego stopnia od razu ją upraszcza.'],
        [/^Liczę granicę pierwiastka$/, 'Szukam granicy tego, co zostało po pierwiastkowaniu, przy coraz większym $n$.'],
        [/^Sprawdzam warunki Leibniza$/, 'Znaki wyrazów się zmieniają, więc sprawdzam dodatniość, malenie i granicę zero modułów.'],
        [/^Rozróżniam zbieżność warunkową$/, 'Szereg modułów był rozbieżny, więc sama zbieżność zależy tu od przeplatania znaków.'],
        [/^Rozpoznaję szereg harmoniczny rzędu p$/, 'Odczytuję wykładnik przy $n$ w mianowniku i porównuję go z jedynką.'],
        [/^Porównuję z (szeregiem 1\/n\^p|prostszym szeregiem|szeregiem zbieżnym|szeregiem harmonicznym)$/, 'Zestawiam wyrazy z wyrazami znanego szeregu i patrzę na granicę ich stosunku.'],
        [/^Stosuję kryterium całkowe$/, 'Wyraz jest wartością dodatniej, malejącej funkcji w punktach całkowitych, więc badam pole pod jej wykresem.'],
        [/^Liczę całkę niewłaściwą$/, 'Przesuwam górną granicę całkowania do nieskończoności i sprawdzam, czy wynik jest skończony.'],
        [/^Rozkładam wyraz na ułamki proste$/, 'Mianownik rozpada się na dwa nawiasy, więc piszę wyraz jako różnicę dwóch prostszych ułamków.'],
        [/^Skracam sumę częściową$/, 'Wypisuję kilka pierwszych i ostatnich składników: środkowe znoszą się parami.'],
        [/^Przechodzę do granicy N → ∞$/, 'Ułamki z $N$ w mianowniku znikają, gdy $N$ rośnie, więc zostają same liczby.'],
        [/^Liczę kolejne pochodne$/, 'Różniczkuję funkcję raz za razem, każdą następną pochodną licząc z poprzedniej.'],
        [/^Wstawiam x₀ do pochodnych$/, 'Każdą pochodną liczę w wybranym punkcie, bo właśnie te liczby budują współczynniki.'],
        [/^Dzielę przez silnie$/, 'Wartość $k$-tej pochodnej dzielę przez $k!$, aby dostać liczbę stojącą przy $k$-tej potędze.'],
        [/^Składam wielomian Taylora$/, 'Dopisuję kolejne potęgi z policzonymi współczynnikami, od wyrazu wolnego w górę.'],
        [/^Porównuję z funkcją blisko x₀$/, 'Liczę funkcję i wielomian w pobliskim punkcie: wyniki niemal się pokrywają, więc przybliżenie działa.'],
    ];

    // ── Rejestr opisów kroków algebry ──
    // Klucz „dział|akcja” (albo „*|akcja” dla każdego działu), a parametry w `par` kroku. Opis wybiera więc to, CO silnik zrobił i na jakich
    // liczbach, a nie brzmienie etykiety: zmiana nazwy kroku nie gubi już zdania. Brak wpisu → stare reguły po etykiecie (RULES).
    /** @param {any} q liczba wymierna @returns {string} */
    /** @typedef {string | ((p: any, s: any, c: Ctx) => string)} Opis */
    /** @type {Record<string, Opis>} */
    const OPISY = {
        '*|zadanie': '', '*|odpowiedź': '', '*|wynik': '', '*|przybliżenie': '', '*|wiersz-układu': '', '*|z-równania': '',
        // porządkowanie i przenoszenie
        '*|nawiasy': (_p, s) => /\)\(/.test(s.math) || /\)²/.test(s.math) ? 'Każdy wyraz jednego nawiasu mnożę przez każdy wyraz drugiego.' : 'Bez nawiasów widać, które wyrazy są podobne, i można je potem zebrać.',
        '*|porządkuję': 'Porządkuję wyrazy: te z niewiadomą razem, liczby razem.',
        '*|redukuję': 'Dodaję wyrazy tego samego rodzaju: niewiadome z niewiadomymi, liczby z liczbami.',
        'upraszczanie|redukuję': (_p, s) => /[a-z]/.test(s.math) ? 'Dodaję wyrazy tego samego rodzaju, a różnych, np. $x^{2}$ i $x$, nie łączę.'
            : /√/.test(s.math) ? 'Łączę tylko takie same pierwiastki, a zwykłe liczby dodaję osobno.' : 'Dodaję i odejmuję liczby, aż zostanie jedna.',
        '*|mnożę': 'Liczę to, co da się policzyć od razu, żeby przy niewiadomej i obok niej stały pojedyncze liczby.',
        '*|przenoszę': 'Chcę mieć niewiadomą po jednej stronie, a liczby po drugiej. Przeniesiony wyraz zmienia znak.',
        '*|wszystko-na-lewo': 'Po prawej zostaje 0, a z postaci „coś = 0” łatwo odczytać współczynniki.',
        'nierówność|wszystko-na-lewo': (_p, s) => {
            const r = /([<>≤≥]) 0$/.exec(s.math);
            return 'Po prawej zostaje 0, więc pytam już tylko o znak: gdzie lewa strona jest ' + { '<': 'ujemna', '≤': 'ujemna albo równa 0', '>': 'dodatnia', '≥': 'dodatnia albo równa 0' }[r ? r[1] : '<'] + '.';
        },
        '*|zamieniam-strony': 'Równość działa w obie strony, a niewiadomą wygodniej mieć po lewej.',
        '*|liczę-stronę': (_p, s) => /^Zapisuję/.test(s.label) ? 'Przy $x$ widać wtedy jedną liczbę, przez którą potem podzielę albo pomnożę obie strony.'
            : /lewą/.test(s.label) ? 'Prawa strona się nie zmienia, a lewą zapisuję krócej: to ta sama wartość.'
                : /obie/.test(s.label) ? 'Liczę to, co da się policzyć po obu stronach, żeby zostało krótkie równanie.' : 'Lewa strona się nie zmienia, więc liczę tylko prawą stronę.',
        '*|liczę-strony': 'Wstawiam wynik w miejsce niewiadomej i liczę po kolei, najpierw lewą, potem prawą.',
        '*|mianowniki': (_p, s) => s.dens.length > 1 ? 'Mianowniki to ' + s.dens.join(', ').replace(/, (\d+)$/, ' i $1') + '. Mnożę przez ich najmniejszą wspólną wielokrotność, żeby zniknęły wszystkie ułamki.'
            : 'W mianowniku stoi ' + s.dens[0] + ', więc po pomnożeniu każdego wyrazu przez tę liczbę ułamki znikają.',
        '*|odwrotność': (_p, s) => /przez \d+$/.test(s.label) ? 'Niewiadoma jest podzielona przez ' + s.label.replace(/^.* /, '') + ', więc mnożenie przez tę liczbę cofa dzielenie i niewiadoma zostaje sama.'
            : 'Przy niewiadomej stoi ułamek. Mnożę przez ten ułamek odwrócony, bo ich iloczyn to 1 i niewiadoma zostaje sama.',
        '*|dzielę': 'Przy niewiadomej stoi jeszcze liczba, a po tym kroku niewiadoma zostaje sama i widać wynik.',
        'nierówność|dzielę': 'Przy niewiadomej stoi liczba dodatnia, więc kierunek znaku się nie odwraca i niewiadoma zostaje sama.',
        '*|odwracam-znak': 'Przy niewiadomej stoi minus, więc razem z dzieleniem obracam też znak.',
        '*|zmieniam-znak': 'Po lewej jest niewiadoma z minusem, a szukam jej bez minusa.',
        '*|rozwiązuję': (_p, s) => /^Rozwiązuję/.test(s.label) ? 'Zostało proste równanie: niewiadome zbieram po lewej, a liczby po prawej.' : 'Została jedna niewiadoma, więc to zwykłe równanie liniowe.',
        '*|zdanie': (p) => p.odejmuję ? 'Ten sam wyraz stoi po lewej i po prawej, więc znika z obu naraz. ' + (p.zawsze ? 'Zostaje prawda, dlatego pasuje każda liczba.' : 'Zostaje nieprawda, dlatego nie pasuje żadna liczba.')
            : 'Po uproszczeniu zostało zdanie ' + (p.zawsze ? 'prawdziwe, więc każda liczba jest rozwiązaniem.' : 'fałszywe, więc żadna liczba nie jest rozwiązaniem.'),
        // równanie kwadratowe
        '*|współczynniki': 'Wzory na deltę i rozwiązania potrzebują liczb $a$, $b$, $c$ z postaci $ax^{2}+bx+c=0$.',
        '*|delta': 'Wstawiam $a$, $b$, $c$ z tego równania do wzoru na [[delta|deltę]].',
        '*|pierwiastek-delty': 'Pierwiastek z delty wchodzi do wzoru na rozwiązania.',
        '*|pierwiastek-delty-prościej': 'Wyciągamy spod pierwiastka pełny kwadrat, żeby wynik był prostszy.',
        '*|x0': 'Tu $\\Delta=0$, więc zostaje tylko $-b$ podzielone przez $2a$.',
        '*|x12': (p) => /^−/.test(p.b || '') ? 'Tu $b=' + tex(p.b) + '$, więc $-b=-(' + tex(p.b) + ')=' + tex(p.b.slice(1)) + '$. Raz odejmuję $\\sqrt{\\Delta}$, raz dodaję.'
            : 'Wstawiam liczby: raz odejmuję $\\sqrt{\\Delta}$, raz dodaję, i tak dostaję $x_{1}$ oraz $x_{2}$.',
        '*|delta-ujemna': 'Delta jest ujemna, a pierwiastka z liczby ujemnej nie ma, więc równanie nie ma rozwiązań rzeczywistych.',
        'równanie|delta-ujemna': (p) => 'Delta jest ujemna, a pierwiastka z liczby ujemnej nie ma, więc rozwiązań rzeczywistych brak.' + (p.wC ? ' Dopisz na końcu „w C”, a policzę rozwiązania zespolone.' : ''),
        '*|delta-ujemna-czynnik': 'Pierwiastka z liczby ujemnej nie ma, więc ten czynnik nigdy nie jest zerem. Rozwiązania z pozostałych czynników zostają.',
        '*|kwadrat-ujemny': (p) => 'Każda liczba podniesiona do kwadratu daje wynik dodatni albo zero.' + (p.wC ? ' Dopisz na końcu „w C”, a policzę rozwiązania zespolone.' : ''),
        '*|razy-minus-jeden': 'Przy najwyższej potędze stoi minus. Po zmianie wszystkich znaków łatwiej wstawiać liczby do wzorów.',
        '*|pierwiastkuję': 'Dwie liczby dają ten sam kwadrat: dodatnia i ujemna, np. $3^{2}=(-3)^{2}=9$.',
        '*|wyłączam-x': 'Nie ma wyrazu bez niewiadomej, więc każdy wyraz dzieli się przez nią.',
        '*|zero': 'Iloczyn jest zerem tylko wtedy, gdy któryś czynnik jest zerem.',
        '*|suma-iloczyn': 'Sprawdzam pary dzielników wyrazu wolnego, aż zgodzi się też suma.',
        '*|postać-iloczynowa': 'Mam już rozwiązania z poprzedniego kroku, więc składam z nich wynik.',
        '*|szukam-pary': (p) => 'Suma ma dać liczbę przy $x$, czyli ' + p.b + ', a iloczyn $a\\cdot c$, czyli ' + p.ac + '. Tymi liczbami zastąpię środkowy wyraz.',
        '*|rozbijam-środek': 'To nadal to samo równanie, bo te dwa wyrazy razem dają środkowy. Teraz są cztery wyrazy, czyli dwie pary.',
        '*|wyłączam-z-par': 'Z pierwszej pary i z drugiej pary wyjmuję tyle, żeby został identyczny nawias.',
        '*|wspólny-nawias': 'Oba składniki mają ten sam nawias, więc wyciągam go przed nawias jak zwykłą liczbę.',
        // dziedzina, równania wymierne, z pierwiastkiem, wykładnicze, logarytmiczne, z modułem
        '*|dziedzina': (_p, s) => / ≥ 0/.test(s.math) ? ((s.math.match(/ ≥ 0/g) || []).length > 1 ? 'Pod pierwiastkiem i po drugiej stronie nie może być liczby ujemnej. Oba warunki muszą zachodzić naraz, więc biorę ich część wspólną.' : 'Pierwiastek kwadratowy liczymy tylko z liczb nieujemnych i sam nie jest ujemny.')
            : / > 0/.test(s.math) ? 'Logarytm istnieje tylko dla liczb dodatnich, więc argument musi być większy od zera.' : 'Przez zero dzielić nie wolno, więc wykluczam liczby, które zerują mianownik.',
        '*|w-dziedzinie': 'Rozwiązanie musi należeć do dziedziny, inaczej wyjściowe równanie nie miałoby dla niego sensu.',
        '*|odrzucam': 'Ta liczba nie należy do dziedziny, więc wyjściowe równanie nie ma dla niej sensu.',
        '*|usuwam-mianownik': 'Po pomnożeniu niewiadoma wychodzi z dołu ułamka, a liczby spoza dziedziny odrzucę na końcu.',
        '*|na-krzyż': 'Dwa ułamki są równe, gdy licznik pierwszego razy mianownik drugiego daje to samo co na odwrót.',
        '*|do-kwadratu': 'Lewa i prawa część są równe, więc po podniesieniu do potęgi 2 nadal będą równe.',
        '*|odrzucam-fałszywe': 'Ta liczba spełnia równanie po podniesieniu do kwadratu, ale w oryginale pierwiastek równałby się liczbie ujemnej.',
        '*|sprawdzam-rozwiązania': 'Wstawiam każdą liczbę do równania z pierwiastkiem: lewa i prawa strona wychodzą równe.',
        '*|wykładniki': 'Na dole po obu stronach stoi teraz ta sama liczba, więc wystarczy przyrównać to, co na górze.',
        '*|wykładnik-logarytm': 'Prawej strony nie zamienię na potęgę z prostym wykładnikiem, więc wynik zostaje w postaci logarytmu.',
        '*|suma-logarytmów': 'Jeden logarytm zamiast dwóch pozwoli za chwilę skorzystać z definicji. Prawa strona się nie zmienia.',
        '*|definicja-logarytmu': 'Pozbywam się logarytmu: zostaje zwykłe równanie, które umiem rozwiązać.',
        '*|argumenty': 'Logarytmy o tej samej podstawie są równe tylko wtedy, gdy równe są liczby pod nimi.',
        '*|przez-jedną-potęgę': 'Każdą potęgę wyrażam przez tę jedną, bo wtedy po podstawieniu zostanie równanie z jedną literą.',
        '*|dwa-przypadki': (_p, s) => /[<>≤≥]/.test(s.math) ? 'Wartość bezwzględna jest duża, gdy liczba w środku jest daleko od zera: albo bardzo ujemna, albo bardzo dodatnia.'
            : 'Wartość bezwzględna to odległość od zera, więc w środku może stać liczba dodatnia albo ujemna.',
        'nierówność|oba-przypadki': 'Każdy warunek rozwiązuję jak zwykłą nierówność, aż po jednej stronie zostanie sama niewiadoma.',
        '*|podwójna-rozwiązuję': 'Te same działania wykonuję na wszystkich trzech częściach naraz.',
        'równanie|oba-przypadki': 'Każdy przypadek to zwykłe równanie liniowe; oba wyniki są rozwiązaniami.',
        // nierówności
        '*|szukam-zer': 'Miejsca zerowe dzielą oś na części, w których wyrażenie nie zmienia znaku.',
        '*|brak-zer': 'Wyrażenie nigdy nie jest zerem, więc wykres nie przecina osi.',
        '*|miejsca-zerowe': 'Każdy nawias jest zerem w jednym punkcie i tylko tam wielomian może zmienić znak.',
        '*|iloraz-iloczyn': 'Nie mnożę przez mianownik, bo jego znak zależy od $x$. Iloczyn ma ten sam znak co ułamek, a mianownik odpada z dziedziny.',
        '*|część-wspólna': (_p, s) => / = ∅$/.test(s.math) ? 'Te zbiory nigdzie na osi się nie nakładają, więc nie ma liczby pasującej do całego układu.'
            : 'Na osi szukam kawałka leżącego pod wszystkimi zbiorami; domknięty koniec zostaje, jeśli należy do każdego z nich.',
        // układy równań
        'układ|porządkuję-układ': 'Ustawiam wszystkie równania tak samo: niewiadome po lewej w tej samej kolejności, liczba po prawej.',
        'układ|wyznaczam': 'Chcę mieć tę niewiadomą samą po jednej stronie.',
        'układ|podstawiam': 'Zamiast tej litery wpisuję to, co wyszło w poprzednim kroku. Zostaje jedna niewiadoma.',
        'układ|wstawiam': (p, s) => p.doWzoru ? 'Policzoną liczbę wstawiam do wyrażenia wyznaczonego na początku i dostaję drugą wartość.'
            : p.liczba ? 'Znam już jedną niewiadomą, więc z dowolnego równania wyliczę drugą.'
                : s.formula && s.formula.id === 'gauss' ? 'Znane już liczby wpisuję w miejsce liter. Zostaje równanie z jedną niewiadomą.' : 'Zamiast litery wpisuję wyznaczone wyrażenie, więc w tym równaniu zostaje jedna niewiadoma.',
        'układ|mnożę-równania': 'Chcę, żeby przy jednej niewiadomej stały przeciwne liczby. Wtedy po dodaniu równań ta niewiadoma zniknie.',
        'układ|dodaję-równania': 'Lewą stronę dodaję do lewej, prawą do prawej. Przeciwne wyrazy się znoszą i zostaje jedna niewiadoma.',
        'układ|druga-niewiadoma': 'Każda znaleziona liczba daje własną parę, więc drugą niewiadomą liczę osobno dla każdej.',
        'układ|sprawdzenie': (_p, s) => s.math.split('\n').length > 2 ? 'Wstawiam znalezione liczby do każdego z równań: wszystkie muszą wyjść prawdziwe.' : 'Wstawiam obie liczby do obu równań: każde musi wyjść prawdziwe.',
        'układ|lewe-proporcjonalne': 'Drugie równanie po lewej to pierwsze pomnożone przez liczbę, więc oba opisują tę samą prostą albo proste równoległe.',
        'układ|prawe-strony': (p) => p.zawsze ? 'Oba równania mówią to samo, więc każda para liczb spełniająca jedno spełnia też drugie.' : 'Te same lewe strony nie mogą dać różnych wyników, więc żadna para liczb nie spełni obu równań.',
        'układ|ostatnie-równanie': (p) => p.zawsze ? 'To równanie nic nowego nie mówi, więc jedną niewiadomą można wybrać dowolnie.' : 'Zero nie równa się innej liczbie, więc żadna trójka liczb nie spełni wszystkich równań.',
        'układ|sprawdzam-wiersz': (p) => p.pasuje ? (p.nierówność ? 'Liczba z równania musi spełniać też nierówność, więc wstawiam ją i porównuję obie strony.' : 'Rozwiązanie układu musi spełniać wszystkie równania naraz, więc wstawiam je też do równania, którego jeszcze nie użyłem.')
            : p.nierówność ? 'Ta liczba spełnia równanie, ale nie tę nierówność, więc odpada: rozwiązanie układu musi pasować do wszystkiego naraz.'
                : 'Ten wynik nie pasuje do tego równania, więc odpada. Gdy nie pasuje żaden wynik, układ jest sprzeczny.',
        // upraszczanie
        '*|zastrzegam': (_p, s) => /sin|cos/.test(s.math) ? 'Tej funkcji nie może być na dole równej zeru. Skrócony zapis jest równy wyjściowemu tylko przy tym warunku.'
            : 'Przez zero nie wolno dzielić, więc pierwotny mianownik nie może być zerem. To zastrzeżenie zostaje także po skróceniu.',
        '*|potęga-dodatnia': 'Dodatnia liczba podniesiona do dowolnej potęgi nigdy nie daje zera ani liczby ujemnej, więc nie ma czego szukać.',
        '*|jedynka': 'Gdy od jedynki odejmę kwadrat jednej funkcji, zostaje kwadrat drugiej. Góra ma teraz to samo co dół, więc da się skracać.',
        '*|jedynka-reszta': 'Gdy od jedynki odejmę kwadrat jednej funkcji, zostaje kwadrat drugiej. Z dwóch wyrazów robi się jeden.',
        '*|skracam-funkcję': 'Ten sam czynnik stoi na górze i na dole, więc zostaje z nich jedynka. Wolno, bo z zastrzeżenia nie jest zerem.',
        '*|sprzężenie': (p) => p.dwa ? 'Mnożę górę i dół przez to samo, tylko ze zmienionym znakiem w środku. Na dole pierwiastki znikną, a wartość ułamka się nie zmieni.'
            : 'Mnożę górę i dół przez ten sam pierwiastek. Na dole zostanie zwykła liczba, a wartość ułamka się nie zmieni.',
        '*|mianownik-różnica': 'Nawiasy różnią się tylko znakiem, więc na dole zostają same kwadraty, a kwadrat pierwiastka to zwykła liczba.',
        '*|mianownik-kwadrat': 'Pierwiastek razy ten sam pierwiastek daje liczbę, która stała pod nim.',
        '*|wynik-dzielenia': 'Na dole stoi już zwykła liczba, więc zapisuję wynik w najprostszej postaci.',
        // ── pochodne (js/math-calculus.js); w całkach te same akcje ma sprawdzenie wyniku ──
        '*|d-funkcja': '', '*|d-rząd': '', '*|d-wynik': '',
        '*|d-wyrazy': (p) => 'Pochodną sumy liczę wyraz po wyrazie.' + (p.stała ? ' Liczba bez zmiennej się nie zmienia, więc jej pochodna to 0.' : ''),
        '*|d-suma': 'Pochodna sumy to suma pochodnych, więc każdy składnik mogę policzyć osobno.',
        '*|d-stała': (p) => p.litera ? 'Czynnik bez zmiennej $' + p.v + '$ odsuwam na bok. Inna litera też jest tu zwykłą stałą.' : 'Ta liczba niczego nie utrudnia, więc zapisuję ją z przodu i wracam do niej na końcu.',
        '*|d-razy-stała': 'Dokładam z powrotem czynnik, który wcześniej odsunąłem na bok.',
        '*|d-potęga': (p) => !p.n ? 'Wykładnik jest stały, więc schodzi przed zmienną, a potęga maleje o 1.'
            : p.n === '1' ? 'Tu $n=1$, bo $' + p.v + '=' + p.v + '^{1}$, a $' + p.v + '^{0}=1$.' : 'Tu $n=' + tex(p.n) + '$, a nowy wykładnik to $' + tex(p.m) + '$.',
        '*|d-tablica': (p) => 'W środku funkcji stoi samo $' + p.v + '$, więc wynik od razu przepisuję z tablicy.',
        '*|d-przez-e': (p) => '$' + p.v + '$ stoi i na dole, i w wykładniku. Po zapisaniu przez $e$ zostaje tylko w wykładniku, a taką pochodną umiem policzyć.',
        '*|d-złożona': (p) => p.u ? 'W środku stoi $' + wzór(p.środek) + '$, a nie samo $' + p.v + '$. Nazywam ten środek $' + p.u + '$ i widzę, jaki wzór z tablicy pasuje do części zewnętrznej.'
            : 'W środku stoi $' + wzór(p.środek) + '$, a nie samo $' + p.v + '$, więc sama tablica nie wystarczy.',
        '*|d-środek': (p) => 'Środek też się zmienia, dlatego mnożę jeszcze przez jego pochodną, czyli przez $' + wzór(p.d) + '$.',
        '*|d-iloczyn': (p) => 'Mnożą się dwie funkcje. Nazywam je $' + p.u + '$ i $' + p.v + '$, żeby łatwo wstawić je do wzoru.',
        '*|d-iloczyn-wzór': (p) => 'Raz zmienia się pierwsza funkcja, raz druga. Dlatego dodaję $' + p.u + "'" + p.v + '$ i $' + p.u + p.v + "'$.",
        '*|d-iloraz': (p) => 'Funkcja to ułamek: licznik nazywam $' + p.u + '$, a mianownik $' + p.v + '$, bo takich liter używa wzór na pochodną ilorazu.',
        '*|d-iloraz-wzór': (p) => 'Mam już $' + p.u + '$, $' + p.v + '$ i ich pochodne. Wstawiam je w tej samej kolejności co we wzorze, a mianownik podnoszę do kwadratu.',
        '*|d-licznik': (p) => p.przed ? 'Liczę oba iloczyny z licznika. Drugi odejmuję w całości, więc każdy jego wyraz dostaje przeciwny znak.' : 'Liczę oba iloczyny z licznika, żeby zobaczyć wyrazy podobne.',
        '*|d-redukuję': 'Dodaję wyrazy tego samego rodzaju. Mianownika nie wymnażam, bo w tej postaci jest prostszy.',
        '*|d-ułamek': 'Ta sama wartość, tylko zapisana krócej.',
        '*|d-punkt': (p) => 'Pochodna jest gotowa dla każdego $' + p.v + '$, więc teraz wystarczy wpisać $' + wzór(p.a) + '$ w jego miejsce.',
        '*|s-wartość': (p) => 'Styczna dotyka wykresu w tym punkcie, więc muszę wiedzieć, na jakiej wysokości leży on dla $' + p.v + '=' + wzór(p.a) + '$.',
        '*|s-nachylenie': 'Wstawiam punkt do pochodnej. Tak dostaję nachylenie stycznej w tym miejscu.',
        '*|s-wzór': 'Mam punkt i nachylenie, a to wystarczy, żeby zapisać równanie prostej.',
        // ── całki ──
        '*|c-zadanie': '', '*|c-wynik': '', '*|c-liczba': '', '*|p-zadanie': '',
        '*|c-stała-sama': (p) => 'Całka z liczby $k$ to $k\\cdot ' + p.v + '$, bo $(k\\cdot ' + p.v + ')^{\\prime}=k$.',
        '*|c-suma': 'Każdy wyraz osobno ma swój gotowy wzór, a razem nie. Rozdzielam więc wyrazy i liczę je po kolei.',
        '*|c-stała-przed': (p) => p.litera ? 'Czynnik bez zmiennej $' + p.v + '$ odsuwam na bok. Inna litera też jest tu zwykłą stałą.' : 'Czynnik liczbowy odsuwam na bok, a całkuję samo wyrażenie z $' + p.v + '$.',
        '*|c-razy-stała': (p) => p.litera ? 'Wracam do stałej odsuniętej na początku i mnożę przez nią wynik.' : 'Wracam do liczby odsuniętej na początku i mnożę przez nią wynik.',
        '*|c-potęga': (p) => 'Tu $n=' + tex(p.n) + '$, więc w wyniku jest $' + p.v + '^{' + tex(p.m) + '}$ i dzielenie przez $' + tex(p.m) + '$.',
        '*|c-tablica': (p) => p.ln ? 'To jedyna potęga, do której nie pasuje wzór na potęgę: trzeba by dzielić przez 0. Zamiast tego jest logarytm.' : 'Ta funkcja jest w tablicy całek, więc wynik od razu przepisuję.',
        '*|c-tożsamość': (p) => p.f === 'tan' ? 'Po zamianie nie ma już kwadratu tangensa, a obie części umiem scałkować.' : 'Po zamianie zostają dwie łatwe całki: ze stałej i z $\\cos 2' + p.v + '$.',
        '*|c-każda-część': (p) => p.kąt ? 'W $\\cos 2' + p.v + '$ w środku stoi $2' + p.v + '$, więc całkując, dzielę jeszcze przez 2.' : 'Obie części są w tablicy całek, więc wyniki od razu przepisuję.',
        '*|c-podstawienie': (p) => p.samo ? 'Zastępuję $' + wzór(p.g) + '$ literą $' + p.t + '$. Ma pochodną 1, więc $d' + p.t + '=d' + p.v + '$ i nic więcej się nie zmienia.'
            : p.stała ? 'Zastępuję $' + wzór(p.g) + '$ literą $' + p.t + '$. Pochodna tego wyrażenia to liczba, więc $d' + p.v + '$ różni się od $d' + p.t + '$ tylko stałą.'
                : 'Zastępuję $' + wzór(p.g) + '$ literą $' + p.t + '$, bo obok stoi już pochodna tego wyrażenia. Całka zależy teraz tylko od $' + p.t + '$.',
        '*|c-wracam': (p) => (p.cel ? 'Zadanie było o $' : 'Najpierw wracam do $') + p.v + '$, więc w miejsce $' + p.t + '$ wpisuję z powrotem $' + wzór(p.g) + '$.',
        '*|c-części': (p) => p.log ? 'Za $' + p.U + '$ biorę $' + wzór(p.u) + '$: tej całki nie znam, a pochodna jest prostym ułamkiem.'
            : 'Za $' + p.U + '$ biorę $' + wzór(p.u) + '$, bo po zróżniczkowaniu potęga maleje. Drugą część łatwo scałkować i nie robi się trudniejsza.',
        '*|c-części-wzór': (p) => 'Wstawiam $' + p.U + '$, $' + p.V + '$ i $d' + p.U + '$ do wzoru.' + (p.plus ? ' Minus ze wzoru i minus w środku całki dają razem plus.' : ' Zostaje jeszcze jedna całka, ale prostsza od początkowej.'),
        '*|c-części-koniec': (p) => 'Mała całka jest już policzona, więc wpisuję wynik na jej miejsce.' + (p.nawias ? ' Minus dotyczy całego nawiasu.' : ''),
        '*|c-cykl-1': (p) => 'Pochodne $e^{' + (p.v === 'a' ? 'k' : 'a') + p.v + '}$ i ' + p.f + ' nie upraszczają się, tylko krążą. Liczę przez części dwa razy, aż wróci ta sama całka.',
        '*|c-cykl-2': (p) => 'Za $' + p.U + '$ znów biorę funkcję trygonometryczną, a za $d' + p.V + '$ to samo $e^{' + (p.v === 'a' ? 'k' : 'a') + p.v + '}\\,d' + p.v + '$. Wtedy po prawej pojawia się wyjściowa całka.',
        '*|c-cykl-równanie': 'Drugą całkę zastępuję tym, co właśnie wyszło. Po prawej znów stoi wyjściowa całka, więc traktuję ją jak niewiadomą.',
        '*|c-cykl-lewo': 'Obie kopie całki zbieram po lewej, tak jak niewiadomą w równaniu. Przeniesiony wyraz zmienia znak.',
        '*|c-cykl-dzielę': 'Dzielę obie strony przez liczbę stojącą przy całce, żeby została sama całka.',
        '*|c-gotowy-wzór': 'Wzór jest wynikiem tego samego rachunku co dwa razy przez części, tylko dla dowolnych $a$ i $b$. Wystarczy wstawić liczby.',
        '*|c-dzielę': (p) => 'Po podzieleniu zostaje zwykły wielomian' + (p.reszta ? ' i mały ułamek, z którym łatwiej sobie poradzić.' : ', a taką całkę liczy się wyraz po wyrazie.'),
        '*|c-mianownik': 'Od nawiasów w mianowniku zależy, na jakie ułamki rozbiję całkę.',
        '*|c-ułamki': 'Szukam liczb $A$ i $B$. Mnożę obie strony przez mianownik, żeby pozbyć się ułamków.',
        '*|c-AB': (p) => 'Biorę miejsca zerowe mianownika, czyli $' + p.v + '=' + wzór(p.r1) + '$ i $' + p.v + '=' + wzór(p.r2) + '$, bo przy nich zostaje tylko jedna niewiadoma.',
        '*|c-wstawiam-AB': 'Z policzonymi $A$ i $B$ ułamek rozpada się na dwa proste, z których każdy umiem scałkować.',
        '*|c-logarytmy': 'Każdy z tych ułamków ma w mianowniku tylko jeden nawias, a całka z takiego ułamka to logarytm.',
        '*|c-kwadrat': 'Oba miejsca zerowe mianownika są takie same, dlatego wychodzi kwadrat jednego nawiasu.',
        '*|c-rozdzielam': (p) => p.pochodna ? 'Mianownik ma pochodną $' + wzór(p.pochodna) + '$. Wydzielam ją w liczniku, bo taki ułamek od razu daje logarytm.' : 'Dwa prostsze ułamki umiem scałkować, a jednego złożonego nie ma w tablicy.',
        '*|c-całkuję-kwadrat': (p) => p.ln && p.kwadrat ? 'Pierwszy ułamek daje logarytm, a drugi to potęga o wykładniku $-2$.' : p.kwadrat ? 'To potęga o wykładniku $-2$, więc nowy wykładnik to $-1$.' : 'Po skróceniu zostaje jeden nawias na dole, a to daje logarytm.',
        '*|c-dopełniam': 'Delta jest ujemna, więc mianownika nie da się rozłożyć. Zapisuję go jako kwadrat plus liczba, bo taki kształt ma wzór z tablicy.',
        '*|c-ln-mianownik': 'Licznik jest dokładnie pochodną mianownika, a taka całka to logarytm z mianownika.',
        '*|c-arctg': (p) => 'To nie jest gotowy wynik do przepisania: odczytuję $' + p.a + '$ z mianownika i wstawiam je w dwa miejsca wzoru.',
        '*|c-wymnażam': 'Mnożę każdy wyraz z jednego nawiasu przez każdy wyraz z drugiego.',
        '*|c-dzielę-wyrazy': 'W mianowniku jest jeden wyraz, więc dzielę przez niego każdy wyraz licznika osobno i skracam.',
        '*|c-sprawdzenie': 'Tak wyłapię pomyłkę w rachunku: po zróżniczkowaniu musi wyjść dokładnie to, co było w zadaniu.',
        '*|c-spr-wynik': 'Idę w drugą stronę: od tego, co wyszło, z powrotem do treści zadania.',
        '*|c-spr-suma': 'Wynik jest sumą, więc pochodną każdego składnika liczę osobno.',
        '*|c-spr-składnik': 'Używam zwykłych wzorów na pochodne, tylko dla tego jednego składnika.',
        '*|c-spr-razem': 'Łączę policzone pochodne. Po uproszczeniu zostaje dokładnie to, co stało pod całką.',
        '*|c-granice': (p) => 'Najpierw liczę dla $' + p.v + '=' + wzór(p.b) + '$, potem dla $' + p.v + '=' + wzór(p.a) + '$. Kolejność jest ważna, bo odejmuję.',
        // ── pole ──
        '*|p-przecięcia': 'Pole ograniczają punkty, w których wykresy się spotykają. Przyrównuję funkcje do siebie i rozwiązuję równanie.',
        '*|p-zera': 'W miejscu zerowym funkcja może zmienić znak, więc tam dzielę obszar na kawałki i każdy liczę osobno.',
        '*|p-wyżej': 'Między dwoma punktami przecięcia wykresy się nie mijają, więc wystarczy jeden punkt, np. środek. Całkuję „wyższa minus niższa”, żeby pole wyszło dodatnie.',
        '*|p-pod-osią': 'Pod osią całka z funkcji wychodzi ujemna, a pole jest zawsze dodatnie. Dlatego całkuję minus funkcję.',
        '*|p-całka': 'Pole kawałka to całka oznaczona: funkcja pierwotna w górnej granicy minus w dolnej.',
        '*|p-dodaję': 'Całe pole to suma pól wszystkich kawałków, każdy policzony jako liczba dodatnia.',
    };
    /** najczęstsze szkolne pomyłki, tylko tam, gdzie w tym zadaniu naprawdę można je zrobić @type {Record<string, Opis>} */
    const BŁĘDY = {
        '*|dziedzina': (_p, s) => / ≥ 0/.test(s.math) ? '' : / > 0/.test(s.math) ? 'Bez tego warunku można podać wynik, dla którego pod logarytmem stoi zero albo liczba ujemna.'
            : 'Pominięcie dziedziny. Liczba zerująca mianownik może wyjść z poprawnego rachunku, a i tak nie jest rozwiązaniem.',
        '*|odrzucam': 'Wpisanie tej liczby do odpowiedzi, bo „wyszła z rachunku”. Każdy wynik trzeba porównać z dziedziną.',
        '*|odrzucam-fałszywe': 'Podanie obu liczb bez sprawdzenia. Podnoszenie do kwadratu może dołożyć wynik, który nie pasuje do wyjściowego równania.',
        '*|odwracam-znak': (p) => 'Zostawienie starego znaku: $' + tex(p.źle) + '$. Dzielę przez liczbę ujemną, więc poprawnie jest $' + tex(p.dobrze) + '$.',
        '*|iloraz-iloczyn': 'Pomnożenie obu stron przez mianownik jak w równaniu. Gdy jest ujemny, znak nierówności trzeba odwrócić, a tu nie wiadomo, czy jest.',
        '*|x12': (p) => minusB(p.b), '*|x0': (p) => minusB(p.b),
        // pochodne i całki
        '*|d-środek': (p) => 'Zapomnienie o pochodnej środka. Samo $' + wzór(p.bez) + '$ to za mało: trzeba jeszcze pomnożyć przez $(' + wzór(p.środek) + ')^{\\prime}=' + wzór(p.d) + '$.',
        '*|d-iloczyn-wzór': (p) => 'Pomnożenie samych pochodnych. $' + p.u + "'\\cdot " + p.v + "'$ to nie jest pochodna iloczynu.",
        '*|d-iloraz-wzór': (p) => 'Plus zamiast minusa albo odwrotna kolejność. Pierwsze jest zawsze $' + p.u + "'" + p.v + '$, a od niego odejmuję $' + p.u + p.v + "'$.",
        '*|d-licznik': (p) => !p.przed ? '' : 'Zmiana znaku tylko w pierwszym wyrazie. Minus dotyczy całego nawiasu'
            + ((p.przed + p.po).length > 34 ? ', więc każdy wyraz w nim zmienia znak.' : ': $' + wzór(p.przed) + '=' + wzór(p.po) + '$.'), // długi wzór nie mieści się w karcie na telefonie
        '*|d-punkt': (p) => 'Wstawienie liczby przed liczeniem pochodnej. Wtedy zostaje stała, a jej pochodna to zawsze 0, więc $' + p.v + '=' + wzór(p.a) + '$ wpisuję dopiero na końcu.',
        '*|c-tablica': (p) => p.ln && p.goły ? 'Opuszczenie modułu. Pod logarytmem musi stać liczba dodatnia, a $' + p.v + '$ może być ujemne.' : '',
        '*|c-podstawienie': (p) => p.samo ? '' : 'Zamiana samego $' + wzór(p.g) + '$, a zostawienie $d' + p.v + '$. ' + (p.zamiana ? 'Tu $' + wzór(p.zamiana) + '$.' : 'Tu $d' + p.t + '=' + wzór(p.dt) + '$.'),
        '*|c-wracam': (p) => !p.granice || (p.granice.a === p.granice.ta && p.granice.b === p.granice.tb) ? ''
            : 'Wstawienie granic od razu do wyrażenia z $' + p.t + '$. Liczby $' + wzór(p.granice.a) + '$ i $' + wzór(p.granice.b) + '$ dotyczą $' + p.v + '$; dla $' + p.t + '$ granice byłyby inne: $'
                + wzór(p.granice.ta) + '$ i $' + wzór(p.granice.tb) + '$.',
        '*|c-części': (p) => 'Zamiana ról $' + p.U + '$ i $d' + p.V + '$. ' + (p.log ? 'Gdyby $d' + p.V + '$ zawierało $' + wzór(p.u) + '$, trzeba by od razu znać całkę, której szukam.' : 'Gdyby $d' + p.V + '$ zawierało $' + wzór(p.u) + '$, potęga by rosła i całka byłaby trudniejsza.'),
        '*|c-części-koniec': (p) => p.nawias ? 'Zgubienie nawiasu. Minus przed całką zmienia znak każdego wyrazu, nie tylko pierwszego.' : '',
        '*|c-wynik': 'Zapomnienie o $+C$. Pochodna każdej stałej to 0, więc funkcji pierwotnych jest nieskończenie wiele.',
        '*|c-granice': (p) => p.a === '0' && p.Fa !== '0' ? 'Pominięcie dolnej granicy, bo „z zera wychodzi zero”. Tu $F(0)' + (p.równe ? '=' : '\\approx ') + wzór(p.Fa) + '$, więc trzeba to odjąć.'
            : 'Odwrotna kolejność odejmowania. Od wartości w górnej granicy odejmuję wartość w dolnej, inaczej wynik ma zły znak.',
    };
    /** zapis kalkulatora (x², √x, 1/x) → LaTeX do zdania @param {string} t @returns {string} */
    const wzór = (t) => {
        if (/^≈/.test(t)) return '\\approx ' + wzór(t.replace(/^≈\s*/, ''));
        const X = /** @type {any} */ (typeof window !== 'undefined' ? window : globalThis).MATM0_TEX || (typeof require === 'function' && require('./expr-to-latex.js'));
        return X ? [].concat(X.stepToLatex(t, '')).join('') : tex(t);
    };
    /** zapis linii kroku → LaTeX do zdania (liczby, litery, ułamki a/b i znaki nierówności) @param {string} t */
    const tex = (t) => t.replace(/−/g, '-').replace(/(\d+)\/(\d+)/g, '\\frac{$1}{$2}').replace(/,/g, '{,}').replace(/≤/g, '\\le').replace(/≥/g, '\\ge').replace(/[₀-₉]+/g, (d) => '_{' + [...d].map((c) => '₀₁₂₃₄₅₆₇₈₉'.indexOf(c)).join('') + '}');
    /** @param {string} [b] współczynnik b jako tekst @returns {string} podwójny minus przy −b */
    const minusB = (b) => b && /^−/.test(b) ? 'Wpisanie samego $b$ zamiast $-b$. Tu $b=' + tex(b) + '$, więc minus i minus dają plus: $-b=' + tex(b.slice(1)) + '$.' : '';
    /** @param {string} title */
    const dział = (title) => /^Układ/.test(title) ? 'układ' : /^Nierówność/.test(title) ? 'nierówność' : /^Upraszczanie/.test(title) ? 'upraszczanie' : 'równanie';
    /** wpis rejestru dla kroku; undefined = brak @param {Record<string, Opis>} table @param {any} step @param {string} title @param {Ctx} ctx @returns {string | undefined} */
    function zRejestru(table, step, title, ctx) {
        const d = dział(title), wiersz = d === 'układ' ? (/[<>≤≥]/.test(step.math) ? 'nierówność' : 'równanie') : d; // [EN] w układzie mieszanym opis wybiera znak w tej linii
        const w = table[d + '|' + step.akcja] ?? table[wiersz + '|' + step.akcja] ?? table['*|' + step.akcja];
        return typeof w === 'function' ? w(step.par || {}, step, ctx) : w;
    }

    /**
     * @param {Step} step @param {string} [title] tytuł zadania (Granica, Pochodna, Całka…)
     * @param {{steps: Step[]}} [explain] całe rozwiązanie — kontekst (granica w ±∞, kroki obok) @param {number} [i] numer kroku
     * @returns {string} '' = bez zdania
     */
    function whyFor(step, title, explain, i) {
        const all = explain && explain.steps || [], k = i == null ? all.indexOf(step) : i;
        const head = /lim\(\w→([^)]*)\)/.exec(all[0] ? all[0].math : step.math);
        /** @type {Ctx} */
        const ctx = { atInf: !!head && /∞/.test(head[1]), prev: k > 0 ? all[k - 1] : null, next: k >= 0 && k + 1 < all.length ? all[k + 1] : null, steps: all };
        const own = step.akcja ? zRejestru(OPISY, step, title || '', ctx) : undefined;
        if (own !== undefined) return own;
        const label = step.label.replace(/ w (liczniku|mianowniku)$/, ''); // [EN] rozkład szkolny w granicy: ten sam krok, tylko podpisana strona ułamka
        for (const [re, why] of RULES) {
            if (!re.test(label)) continue;
            const out = typeof why === 'function' ? why(step, title || '', ctx) : why;
            return out || '';
        }
        return '';
    }
    /** zdanie „dlaczego” i karta częstego błędu do kroku rozwiązania natywnego @param {any} step @param {string} title @param {{steps: Step[]}} explain @param {number} i */
    function describe(step, title, explain, i) {
        const ctx = /** @type {Ctx} */ ({ atInf: false, prev: explain.steps[i - 1] || null, next: explain.steps[i + 1] || null, steps: explain.steps });
        return { dlaczego: whyFor(step, title, explain, i), błąd: (step.akcja && zRejestru(BŁĘDY, step, title, ctx)) || '' };
    }
    /** czy etykieta to krok-stwierdzenie (bez zdania „dlaczego”) @param {string} label */
    const isStatement = (label) => RULES[0][0].test(label);

    const API = { whyFor: whyFor, describe: describe, OPISY: OPISY, BŁĘDY: BŁĘDY, isStatement: isStatement, TAG: TAG };
    const g = /** @type {any} */ (typeof window !== 'undefined' ? window : globalThis);
    g.MATM0_WHY = API;
    if (typeof module !== 'undefined' && module.exports) module.exports = API;
})();
