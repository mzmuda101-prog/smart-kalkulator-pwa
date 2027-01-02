// @ts-check
(function () {
    'use strict';
    // Słownik wzorów użytych w krokach (spec 5.12). Krok wskazuje wzór polem `formula: { id }`,
    // a fragment, w którym wzór działa, jest w jego tekście w ⟦…⟧ (wyróżniony kolorem, do stuknięcia).
    // tex — rysunek wzoru; why — „po co tu”; level — skąd jest; more — dłuższe wyjaśnienie.
    // W why/more kawałki między $…$ to LaTeX (rysowany jak na kartce, bez zapisu z klawiatury).
    /** @type {Record<string, {name: string, tex: string, why: string, level: string, more: string[], dzial?: string, poziom?: 'lp'|'lr'|'st', keywords?: string[], try?: string, expect?: string, related?: string[]}>} */
    const FORMULAS = {
        e: {
            name: 'Wzór na liczbę e',
            tex: '\\left(1+\\frac{1}{a_{n}}\\right)^{a_{n}}\\to e\\quad\\text{gdy } a_{n}\\to\\pm\\infty',
            why: 'Podstawa dąży do 1, a wykładnik do nieskończoności (symbol $1^{\\infty}$). Zapisujemy podstawę jako '
                + '$1+\\frac{1}{a_{n}}$, a kolorową potęgę zastępujemy przez $e$.',
            level: 'Studia: analiza matematyczna, granice ciągów',
            more: [
                'Skąd ta liczba: z procentu składanego. Wkładamy 1 zł na 100% rocznie. Gdy odsetki dopisuje się raz na rok, po roku jest 2 zł. Gdy dwa razy, po pół roku dochodzi połowa, potem połowa od większej kwoty: $\\left(1+\\frac{1}{2}\\right)^{2}=2{,}25$. Przy $n$ dopisaniach mamy $\\left(1+\\frac{1}{n}\\right)^{n}$, a im częściej, tym bliżej jest liczba $e$, której ta kwota nigdy nie przekroczy.',
                'Skąd wiadomo, że ta granica w ogóle istnieje: ciąg $a_{n}=\\left(1+\\frac{1}{n}\\right)^{n}$ rośnie, a ciąg $b_{n}=\\left(1+\\frac{1}{n}\\right)^{n+1}$ maleje (oba fakty wynikają z nierówności między średnią geometryczną a arytmetyczną). '
                    + 'Do tego $a_{n}<b_{n}$, więc $2=a_{1}<a_{2}<\\ldots<a_{n}<b_{n}<\\ldots<b_{1}=4$. Ciąg rosnący i ograniczony ma skończoną granicę (twierdzenie o ciągu monotonicznym i ograniczonym). Tę granicę nazywamy $e$, a $b_{n}=a_{n}\\left(1+\\frac{1}{n}\\right)$ dąży do $e\\cdot 1=e$.',
                'Lokata z wykładu: 1 000 000 zł na 6% rocznie. Kapitalizacja raz w roku daje 1 060 000 zł, co pół roku 1 060 900 zł, co miesiąc około 1 061 677,81 zł, codziennie około 1 061 831,31 zł. '
                    + 'Przy kapitalizacji ciągłej $\\lim_{n\\to\\infty}K\\left(1+\\frac{p}{n}\\right)^{n}=Ke^{p}$, czyli $1\\,000\\,000\\cdot e^{0{,}06}\\approx 1\\,061\\,836{,}55$ zł. Więcej się nie da, choćby odsetki dopisywano co sekundę.',
                'Liczba $e\\approx 2{,}71828$ to granica $\\left(1+\\frac{1}{n}\\right)^{n}$ przy $n\\to\\infty$. Tak się ją często definiuje.',
                'Dla $n=10$ wychodzi około 2,594, dla $n=100$ około 2,705, a dla $n=1000$ około 2,717. Wartości rosną i zbliżają się do $e$.',
                'Dlaczego nie 1? Podstawa jest tylko trochę większa (albo mniejsza) od 1, ale podnosimy ją do coraz większej potęgi. '
                    + 'Te dwa efekty się równoważą, dlatego $1^{\\infty}$ to symbol nieoznaczony: wynik zależy od tego, jak szybko każda część dąży do swojej granicy.',
                'Wzór działa dla każdego ciągu $a_{n}$, który dąży do $+\\infty$ albo do $-\\infty$, nie tylko dla $n$. Na przykład '
                    + '$\\left(1-\\frac{1}{n}\\right)^{n}=\\left[\\left(1+\\frac{1}{-n}\\right)^{-n}\\right]^{-1}$, czyli $a_{n}=-n$, '
                    + 'więc granica to $e^{-1}=\\frac{1}{e}$.',
                'Jak dojść do tej postaci (dopisanie jedynki). Krok 1: jedynkę wyciągamy z ułamka jak w $\\frac{7}{4}=\\frac{4+3}{4}=1+\\frac{3}{4}$, czyli od licznika odejmujemy mianownik: '
                    + '$\\frac{L}{M}=1+\\frac{L-M}{M}$. Krok 2: resztę $\\frac{X}{Y}$ piszemy jako $\\frac{1}{Y/X}$, więc $a_{n}=\\frac{Y}{X}$ to ułamek odwrócony do góry nogami. '
                    + 'Krok 3: wykładnik $W$ mnożymy przez $1=\\frac{Y}{X}\\cdot\\frac{X}{Y}$, więc niczego nie zmieniamy: '
                    + '$\\left(1+\\frac{X}{Y}\\right)^{W}=\\left[\\left(1+\\frac{X}{Y}\\right)^{\\frac{Y}{X}}\\right]^{\\frac{X}{Y}\\cdot W}\\to e^{\\lim\\frac{X}{Y}\\cdot W}$.',
                'Najczęstszy błąd: w potędze samo $Y$ zamiast $\\frac{Y}{X}$. Ułamek w nawiasie razy wykładnik nad nim musi dać 1, inaczej to nie jest wzór na $e$. '
                    + 'Z minusem jest tak samo: przy $1-\\frac{3n}{n^{2}+1}$ bierzemy $X=-3n$, a $a_{n}=\\frac{n^{2}+1}{-3n}$. '
                    + 'Na kolokwium dopisz, że $a_{n}\\to\\infty$ (albo $-\\infty$): to założenie wzoru i bez niego można stracić punkt.',
                'Skąd nazwa: Jakob Bernoulli w 1683 roku, licząc właśnie procent składany, zauważył, że kwota rośnie do jakiejś granicy między 2 a 3. Oznaczenie $e$ wprowadził Leonhard Euler w pierwszej połowie XVIII wieku. To, że litera pochodzi od jego nazwiska, jest raczej legendą, bo sam tego nigdzie nie tłumaczył.',
            ],
        },
        sprzezenie: {
            name: 'Sprzężenie: wzór na różnicę kwadratów',
            tex: '(a-b)(a+b)=a^{2}-b^{2}',
            why: 'Mnożymy różnicę z pierwiastkiem przez ten sam nawias z przeciwnym znakiem. Podniesione do kwadratu pierwiastki znikają, '
                + 'a w kolorowym miejscu zostaje zwykłe wyrażenie bez pierwiastka.',
            level: 'Liceum: wzory skróconego mnożenia; w granicach: studia',
            more: [
                'Przykład: $\\left(\\sqrt{x+4}-3\\right)\\left(\\sqrt{x+4}+3\\right)=(x+4)-9=x-5$. Pierwiastka już nie ma.',
                'Żeby nie zmienić wartości, mnożymy i licznik, i mianownik przez ten sam nawias. To tak, jakbyśmy mnożyli przez 1.',
                'Przy $n\\to\\infty$ różnica pierwiastków daje $\\infty-\\infty$, a po sprzężeniu w mianowniku stoi suma, która już nie sprawia kłopotu.',
                'Skąd wzór: mnożymy każdy wyraz przez każdy: $(a-b)(a+b)=a\\cdot a+a\\cdot b-b\\cdot a-b\\cdot b$. Środkowe wyrazy się znoszą i zostaje $a^{2}-b^{2}$. Gdy $a$ albo $b$ jest pierwiastkiem, każdy nawias go zawiera, a iloczyn już nie, bo pierwiastek trafia do kwadratu.',
                'Skąd nazwa: łacińskie „coniugare” (od „con” i „iugum”, czyli wspólne jarzmo) znaczy „sprzęgać, łączyć w parę”. Wyrażenia $a-b$ i $a+b$ tworzą właśnie taką parę.',
            ],
        },
        'roznica-szescianow': {
            name: 'Różnica sześcianów',
            tex: 'a^{3}-b^{3}=(a-b)\\left(a^{2}+ab+b^{2}\\right)',
            why: 'Różnica dwóch sześcianów to nawias $a-b$ razy nawias $a^{2}+ab+b^{2}$, w którym wszystkie znaki są plusami.',
            level: 'Liceum (rozszerzenie); w granicach: studia',
            more: [
                'Skąd wzór: wymnażamy prawą stronę, każdy wyraz przez każdy. Wychodzi $a^{3}+a^{2}b+ab^{2}-a^{2}b-ab^{2}-b^{3}$. Wyrazy $a^{2}b$ i $ab^{2}$ się znoszą i zostaje $a^{3}-b^{3}$.',
                'W granicach czytamy wzór od prawej: $a-b$ to różnica pierwiastków sześciennych, np. $a=\\sqrt[3]{n^{3}+8n^{2}}$. Mnożymy ją przez $a^{2}+ab+b^{2}$, a sześcian usuwa pierwiastek.',
                'W takiej granicy w mianowniku zostaje suma $a^{2}+ab+b^{2}$, która rośnie i nie daje już $\\infty-\\infty$.',
            ],
        },
        'suma-szescianow': {
            name: 'Suma sześcianów',
            tex: 'a^{3}+b^{3}=(a+b)\\left(a^{2}-ab+b^{2}\\right)',
            why: 'Sumę dwóch sześcianów zapisujemy jako nawias z sumą razy nawias, w którym środkowy wyraz ma minus.',
            level: 'Liceum, zakres rozszerzony: wzory skróconego mnożenia',
            more: [
                'Skąd wzór: wymnażamy prawą stronę, każdy wyraz pierwszego nawiasu przez każdy wyraz drugiego. Wychodzi $a^{3}-a^{2}b+ab^{2}+a^{2}b-ab^{2}+b^{3}$. Wyrazy $-a^{2}b$ i $+a^{2}b$ się znoszą, tak samo $+ab^{2}$ i $-ab^{2}$. Zostaje $a^{3}+b^{3}$, czyli lewa strona.',
                'Przykład: $x^{3}+8=x^{3}+2^{3}=(x+2)(x^{2}-2x+4)$. Tu $a=x$, a $b=2$, bo $2^{3}=8$.',
                'Znaki: w pierwszym nawiasie stoi ten sam znak co między sześcianami, a w drugim środkowy wyraz ma znak przeciwny. Drugi nawias nie ma miejsc zerowych (jego delta jest ujemna), więc dalej się nie rozkłada.',
                'Skąd nazwa: sześcian liczby to jej trzecia potęga, bo tyle wynosi objętość sześcianu o krawędzi $a$: $a\\cdot a\\cdot a=a^{3}$.',
            ],
        },
        'roznica-czwartych': {
            name: 'Różnica czwartych potęg',
            tex: 'a^{4}-b^{4}=(a-b)\\left(a^{3}+a^{2}b+ab^{2}+b^{3}\\right)',
            why: 'Przy pierwiastkach czwartego stopnia mnożymy przez długi nawias, żeby powstało $a^{4}-b^{4}$. Czwarta potęga usuwa $\\sqrt[4]{\\ }$.',
            level: 'Studia: analiza matematyczna',
            more: ['To ten sam pomysł co przy różnicy kwadratów i sześcianów: dobieramy mnożnik tak, żeby pierwiastek zniknął.'],
        },
        'pierwiastek-z-kwadratu': {
            name: 'Pierwiastek z kwadratu',
            tex: '\\sqrt{x^{2}}=\\left|x\\right|',
            why: 'Pierwiastek nigdy nie daje liczby ujemnej, więc z kwadratu wychodzi wartość bezwzględna. Gdy $x\\to-\\infty$, $x$ jest ujemne i $\\left|x\\right|=-x$.',
            level: 'Liceum',
            more: [
                'Przykład: $x=-5$. Wtedy $\\sqrt{(-5)^{2}}=\\sqrt{25}=5$, czyli $-x$, a nie $x$.',
                'Bez tego wynik granicy przy $x\\to-\\infty$ miałby zły znak.',
            ],
        },
        'log-iloraz': {
            name: 'Różnica logarytmów',
            tex: '\\log_{a}f-\\log_{a}g=\\log_{a}\\frac{f}{g},\\quad k\\log_{a}f=\\log_{a}f^{k}',
            why: 'Różnica logarytmów o tej samej podstawie to logarytm ilorazu. Granicę ułamka już umiemy policzyć.',
            level: 'Liceum: logarytmy',
            more: ['Liczba przed logarytmem wchodzi do środka jako potęga: $2\\log_{4}(4n+5)=\\log_{4}(4n+5)^{2}$.'],
        },
        'potega-ilorazu': {
            name: 'Potęga ilorazu',
            tex: '\\frac{a^{g}}{b^{g}}=\\left(\\frac{a}{b}\\right)^{g}',
            why: 'Gdy licznik i mianownik mają ten sam wykładnik, ułamek potęg to potęga ułamka. Wtedy widać postać $1^{\\infty}$ i wzór na $e$.',
            level: 'Szkoła podstawowa i liceum: potęgi',
            more: ['Czasem trzeba najpierw zapisać wykładnik inaczej, np. $(n+3)^{2g}=\\left((n+3)^{2}\\right)^{g}$.'],
        },
        'potega-iloczynu': {
            name: 'Potęga iloczynu, mnożenie i dzielenie potęg',
            tex: '(ab)^{k}=a^{k}b^{k},\\qquad n^{p}\\cdot n^{q}=n^{p+q},\\qquad \\frac{n^{p}}{n^{q}}=n^{p-q}',
            why: 'Iloczyn podnosimy do potęgi, podnosząc każdy czynnik osobno. Potęgi tej samej liczby mnożymy, dodając wykładniki.',
            level: 'Szkoła podstawowa i liceum: potęgi',
            more: [
                'Przykład: $(2n^{2}+3)^{2}=\\left(n^{2}\\left(2+\\frac{3}{n^{2}}\\right)\\right)^{2}=n^{4}\\left(2+\\frac{3}{n^{2}}\\right)^{2}$, bo $(n^{2})^{2}=n^{4}$.',
                'Przykład: $n^{4}\\cdot n^{5}\\cdot n=n^{4+5+1}=n^{10}$.',
                'Dzielenie: $\\frac{3n^{1/4}}{n^{4/3}}=\\frac{3}{n^{4/3-1/4}}=\\frac{3}{n^{13/12}}$, bo $\\frac{4}{3}-\\frac{1}{4}=\\frac{16-3}{12}$.',
                'Skąd wzór: $(ab)^{2}=ab\\cdot ab=a\\cdot a\\cdot b\\cdot b=a^{2}b^{2}$; kolejność mnożenia nie ma znaczenia.',
            ],
        },
        sinu: {
            name: 'Granica sin u przez u',
            tex: '\\frac{\\sin u}{u}\\to 1\\quad\\text{gdy } u\\to 0',
            why: 'Pod sinusem i w mianowniku musi stać to samo $u$, które dąży do 0. Dlatego czasem mnożymy i dzielimy przez liczbę, '
                + 'np. $\\frac{\\sin 3x}{x}=\\frac{\\sin 3x}{3x}\\cdot 3$. Kolorowy ułamek zastępujemy jedynką.',
            level: 'Studia: analiza matematyczna, granice funkcji',
            more: [
                'Dla małych kątów sinus jest prawie równy samemu kątowi: $\\sin 0{,}1\\approx 0{,}09983$, więc $\\frac{\\sin 0{,}1}{0{,}1}\\approx 0{,}998$.',
                'Wzór działa tylko dla kąta w radianach. W stopniach granica wynosiłaby $\\frac{\\pi}{180}$.',
                'Tak samo działają $\\frac{\\operatorname{tg} u}{u}\\to 1$, $\\frac{\\arcsin u}{u}\\to 1$ i $\\frac{\\operatorname{arctg} u}{u}\\to 1$.',
            ],
        },
        ln1u: {
            name: 'Granica ln(1 + u) przez u',
            tex: '\\frac{\\ln(1+u)}{u}\\to 1\\quad\\text{gdy } u\\to 0',
            why: 'W logarytmie musi stać $1+u$, a w mianowniku to samo $u$, które dąży do 0. Kolorowy ułamek zastępujemy jedynką.',
            level: 'Studia: analiza matematyczna, granice funkcji',
            more: [
                'Przykład: $\\frac{\\ln 1{,}01}{0{,}01}\\approx 0{,}995$. Im mniejsze $u$, tym bliżej 1.',
                'Skąd to? $\\frac{\\ln(1+u)}{u}=\\ln\\left(1+u\\right)^{\\frac{1}{u}}$, a $\\left(1+u\\right)^{\\frac{1}{u}}\\to e$. Zostaje $\\ln e=1$.',
                'Często trzeba najpierw zobaczyć $u$: w $\\ln x$ przy $x\\to 1$ mamy $u=x-1$.',
            ],
        },
        eu: {
            name: 'Granica (eᵘ − 1) przez u',
            tex: '\\frac{e^{u}-1}{u}\\to 1\\quad\\text{gdy } u\\to 0',
            why: 'W wykładniku i w mianowniku musi stać to samo $u$, które dąży do 0. Kolorowy ułamek zastępujemy jedynką.',
            level: 'Studia: analiza matematyczna, granice funkcji',
            more: [
                'Przykład: $\\frac{e^{0{,}01}-1}{0{,}01}\\approx 1{,}005$.',
                'To nachylenie wykresu $y=e^{x}$ w punkcie $x=0$. Wzór $(e^{x})^{\\prime}=e^{x}$ wynika właśnie z tej granicy.',
                'Ogólniej $\\frac{a^{u}-1}{u}\\to\\ln a$; dla $a=e$ wychodzi $\\ln e=1$.',
            ],
        },
        lhospital: {
            name: "Reguła de l'Hospitala",
            tex: '\\lim\\frac{f}{g}=\\lim\\frac{f^{\\prime}}{g^{\\prime}}\\quad\\text{gdy wychodzi }\\left[\\frac{0}{0}\\right]\\text{ albo }\\left[\\frac{\\infty}{\\infty}\\right]',
            why: 'Wstawienie dało $\\left[\\frac{0}{0}\\right]$ albo $\\left[\\frac{\\infty}{\\infty}\\right]$. Wtedy liczymy osobno pochodną licznika i osobno pochodną mianownika.',
            level: 'Studia: analiza matematyczna, pochodne',
            more: [
                'To nie jest pochodna ilorazu! Liczymy $f^{\\prime}$ i $g^{\\prime}$ osobno, bez wzoru na $\\left(\\frac{f}{g}\\right)^{\\prime}$.',
                'Działa tylko dla $\\left[\\frac{0}{0}\\right]$ i $\\left[\\frac{\\infty}{\\infty}\\right]$. Dla $\\frac{1}{0}$ albo $\\frac{2}{3}$ dałaby zły wynik.',
                'Jeśli granica $\\frac{f^{\\prime}}{g^{\\prime}}$ nie istnieje, reguła nic nie mówi: $\\frac{x+\\sin x}{x}\\to 1$ przy $x\\to\\infty$, a $\\frac{1+\\cos x}{1}$ granicy nie ma.',
            ],
        },
        nieoznaczone: {
            name: 'Symbol nieoznaczony',
            tex: '\\left[\\frac{0}{0}\\right],\\ \\left[\\frac{\\infty}{\\infty}\\right],\\ \\left[\\infty-\\infty\\right],\\ \\left[0\\cdot\\infty\\right],\\ \\left[1^{\\infty}\\right],\\ \\left[\\infty^{0}\\right],\\ \\left[0^{0}\\right]',
            why: 'Nawias kwadratowy pokazuje, co wychodzi po wstawieniu. To nie jest liczba: wynik może być dowolny, więc najpierw przekształcamy wyrażenie.',
            level: 'Liceum (rozszerzenie) i studia: granice',
            more: [
                'Wszystkie trzy dają $\\left[\\frac{0}{0}\\right]$ przy $x\\to 0^{+}$, a wyniki są różne: $\\frac{x}{x}\\to 1$, $\\frac{x^{2}}{x}\\to 0$, $\\frac{x}{x^{2}}\\to+\\infty$.',
                'Nieoznaczone nie są np. $\\left[\\frac{1}{0^{+}}\\right]=+\\infty$ i $\\left[\\frac{5}{\\infty}\\right]=0$: tu wynik od razu wiadomo.',
                '$\\left[1^{\\infty}\\right]$ też jest nieoznaczony: podstawa bliska 1, ale wykładnik ogromny. Pomaga wzór na $e$.',
                'Razem jest ich siedem. Trzy potęgowe, $\\left[1^{\\infty}\\right]$, $\\left[\\infty^{0}\\right]$ i $\\left[0^{0}\\right]$, sprowadzamy do pozostałych przez $f^{g}=e^{g\\ln f}$: wykładnik $g\\ln f$ daje wtedy $\\left[\\infty\\cdot 0\\right]$. Na przykład $\\left(x^{x}\\right)$ przy $x\\to 0^{+}$ to $\\left[0^{0}\\right]$, a granica wynosi 1.',
            ],
        },
        delta: {
            name: 'Delta (wyróżnik)',
            tex: '\\Delta=b^{2}-4ac',
            why: 'Równanie ma postać $ax^{2}+bx+c=0$. Liczba $\\Delta$ mówi, ile ma rozwiązań: $\\Delta>0$ dwa, $\\Delta=0$ jedno, $\\Delta<0$ żadnego.',
            level: 'Liceum, zakres podstawowy: funkcja kwadratowa',
            more: [
                'Skąd wzór: dopełniamy do kwadratu. Na przykładzie $x^{2}+6x+5=0$: ponieważ $x^{2}+6x=(x+3)^{2}-9$, równanie to $(x+3)^{2}=4$. W ogólnym równaniu dzielimy przez $a$: $x^{2}+\\frac{b}{a}x+\\frac{c}{a}=0$, i tak samo dopełniamy: $x^{2}+\\frac{b}{a}x=\\left(x+\\frac{b}{2a}\\right)^{2}-\\frac{b^{2}}{4a^{2}}$. Po przeniesieniu wychodzi $\\left(x+\\frac{b}{2a}\\right)^{2}=\\frac{b^{2}-4ac}{4a^{2}}$. Lewa strona to kwadrat, więc nie bywa ujemna, a mianownik $4a^{2}$ jest dodatni. O wszystkim decyduje licznik $b^{2}-4ac$, i to właśnie jest $\\Delta$.',
                'Co z tego wynika: gdy $\\Delta<0$, kwadrat musiałby być ujemny, więc rozwiązań nie ma. Gdy $\\Delta=0$, kwadrat jest zerem i rozwiązanie jest jedno. Gdy $\\Delta>0$, kwadrat ma dwa pierwiastki, dodatni i ujemny. W przykładzie $\\Delta=36-20=16$, więc $x+3=2$ albo $x+3=-2$, czyli $x=-1$ albo $x=-5$.',
                'Delta to część wzoru na rozwiązania, która stoi pod pierwiastkiem. Dlatego jej znak decyduje o wszystkim: z liczby ujemnej pierwiastka nie policzymy.',
                'Na wykresie: $\\Delta>0$ znaczy, że parabola przecina oś $x$ w dwóch miejscach, $\\Delta=0$ że dotyka jej w jednym, $\\Delta<0$ że nie dotyka wcale.',
                'Uwaga na nawias: przy $b=-5$ liczymy $(-5)^{2}=25$, a nie $-5^{2}=-25$.',
                'Skąd nazwa: angielskie słowo „discriminant” (po polsku wyróżnik) wprowadził w 1851 roku James Joseph Sylvester. Łacińskie „discriminare” znaczy „rozróżniać”, a ta liczba rozróżnia przypadki: dwa, jedno albo zero rozwiązań.',
            ],
        },
        'wzory-x12': {
            name: 'Wzory na rozwiązania równania kwadratowego',
            tex: 'x_{1}=\\frac{-b-\\sqrt{\\Delta}}{2a},\\quad x_{2}=\\frac{-b+\\sqrt{\\Delta}}{2a}',
            why: 'Delta jest dodatnia, więc wstawiamy $-b$, $\\sqrt{\\Delta}$ i $2a$ do wzorów. Raz z minusem, raz z plusem przed pierwiastkiem.',
            level: 'Liceum, zakres podstawowy: funkcja kwadratowa',
            more: [
                'Skąd wzór: z dopełnienia do kwadratu (zobacz hasło o delcie) mamy $\\left(x+\\frac{b}{2a}\\right)^{2}=\\frac{\\Delta}{4a^{2}}$. Pierwiastkujemy obie strony, pamiętając o dwóch znakach: $x+\\frac{b}{2a}=\\pm\\frac{\\sqrt{\\Delta}}{2a}$. Przenosimy $\\frac{b}{2a}$ na prawo i dostajemy oba wzory naraz. Gdy $a<0$, pierwiastek z $4a^{2}$ to $-2a$, a nie $2a$, ale znak $\\pm$ i tak obejmuje oba przypadki, więc wzór się nie zmienia. Pierwiastkować wolno tylko przy $\\Delta\\ge 0$.',
                'Zapis $-b$ znaczy „liczba przeciwna do $b$”. Gdy $b=-5$, to $-b=5$.',
                'Mianownik to $2a$, czyli dwa razy liczba przy $x^{2}$, a nie samo 2.',
                'Wzory biorą się z dopełnienia do kwadratu: $ax^{2}+bx+c=0$ przekształca się do $\\left(x+\\frac{b}{2a}\\right)^{2}=\\frac{\\Delta}{4a^{2}}$, a potem pierwiastkujemy obie strony.',
            ],
        },
        'wzor-x0': {
            name: 'Jedno rozwiązanie, gdy delta jest zerem',
            tex: 'x_{0}=\\frac{-b}{2a}',
            why: 'Przy $\\Delta=0$ pierwiastek z delty to 0, więc oba wzory dają tę samą liczbę.',
            level: 'Liceum, zakres podstawowy: funkcja kwadratowa',
            more: ['Na wykresie to wierzchołek paraboli, który leży dokładnie na osi $x$.'],
        },
        bezout: {
            name: 'Pierwiastek wielomianu daje nawias',
            tex: 'W(r)=0\\ \\Rightarrow\\ W(x)=(x-r)\\cdot Q(x)',
            why: 'Jeśli liczba $r$ zeruje wielomian, to wielomian dzieli się przez $(x-r)$ bez reszty. Zostaje wielomian o stopień niższy.',
            level: 'Liceum, zakres rozszerzony: wielomiany (twierdzenie Bézouta)',
            more: [
                'Pierwiastka całkowitego szukamy wśród dzielników wyrazu wolnego: dla $x^{3}-6x^{2}+11x-6$ to $\\pm 1$, $\\pm 2$, $\\pm 3$, $\\pm 6$.',
                'Dzielenie robimy schematem Hornera albo zwykłym dzieleniem pisemnym wielomianów.',
            ],
        },
        'roznica-kwadratow': {
            name: 'Różnica kwadratów',
            tex: 'a^{2}-b^{2}=(a-b)(a+b)',
            why: 'Różnicę dwóch kwadratów od razu zapisujemy jako iloczyn dwóch nawiasów.',
            level: 'Liceum: wzory skróconego mnożenia',
            more: ['Przykład: $x^{2}-9=x^{2}-3^{2}=(x-3)(x+3)$.'],
        },
        'wylaczanie-przed-nawias': {
            name: 'Wyłączanie wspólnego czynnika przed nawias',
            tex: 'ab+ac=a(b+c)',
            why: 'Jeśli każdy składnik sumy ma ten sam czynnik, wypisujemy go raz przed nawiasem, a w nawiasie zostawiamy resztę.',
            level: 'Liceum: rozkład wielomianów na czynniki',
            more: [
                'Skąd wzór: znasz mnożenie nawiasu przez liczbę, np. $a(b+c)=ab+ac$ (każdy składnik w nawiasie mnożymy przez $a$). Tutaj czytamy ten sam zapis od prawej do lewej: skoro $ab$ i $ac$ mają wspólne $a$, to $ab+ac=a(b+c)$. Sprawdzasz, mnożąc z powrotem.',
                'Przykład: $x^{3}-x=x\\cdot x^{2}-x\\cdot 1=x(x^{2}-1)$. W nawiasie stoi różnica kwadratów, więc rozkładamy dalej: $x(x^{2}-1)=x(x-1)(x+1)$.',
                'Co wyłączać: największą wspólną liczbę i najniższą potęgę $x$, która występuje w każdym składniku. Zacznij od tego kroku, bo zostaje prostszy nawias.',
                'Skąd nazwa: czynnik „wyłączamy” ze składników sumy i stawiamy przed nawiasem.',
            ],
        },
        'grupowanie-wyrazow': {
            name: 'Grupowanie wyrazów',
            tex: 'ax+ay+bx+by=(a+b)(x+y)',
            why: 'Gdy wspólnego czynnika nie mają wszystkie wyrazy, łączymy je w pary. Z każdej pary wyłączamy czynnik tak, żeby w nawiasach zostało to samo.',
            level: 'Liceum: rozkład wielomianów na czynniki',
            more: [
                'Skąd wzór: z pierwszej pary wyłączamy $a$, z drugiej $b$: $ax+ay+bx+by=a(x+y)+b(x+y)$. Teraz oba składniki mają wspólny czynnik $(x+y)$, więc wyłączamy go przed nawias (tak samo jak przy wspólnej liczbie) i dostajemy $(a+b)(x+y)$.',
                'Przykład: $x^{3}-2x^{2}+x-2=x^{2}(x-2)+1\\cdot(x-2)=(x-2)(x^{2}+1)$. Parę $x^{3}-2x^{2}$ i parę $x-2$ dobieramy tak, żeby po wyłączeniu w obu nawiasach stało $(x-2)$.',
                'Jeśli nawiasy wychodzą różne, spróbuj innego podziału na pary albo innego znaku wyłączanego czynnika (np. $-1$ zamiast $1$).',
                'Skąd nazwa: wyrazy grupujemy, czyli łączymy w pary, a dopiero potem wyłączamy.',
            ],
        },
        'podstawienie-t': {
            name: 'Podstawienie t = x² (równanie dwukwadratowe)',
            tex: 'ax^{4}+bx^{2}+c=0,\\quad t=x^{2}\\ \\Rightarrow\\ at^{2}+bt+c=0',
            why: 'Gdy w równaniu są tylko $x^{4}$, $x^{2}$ i liczba, podstawiamy $t=x^{2}$. Wychodzi zwykłe równanie kwadratowe względem $t$.',
            level: 'Liceum, zakres rozszerzony: równania wielomianowe',
            more: [
                'Skąd wzór: $x^{4}=(x^{2})^{2}$, czyli $x^{4}=t^{2}$, gdy $t=x^{2}$. Wtedy $x^{4}-5x^{2}+4$ zapisujemy jako $t^{2}-5t+4$. To równanie kwadratowe $t^{2}-5t+4=0$, które rozwiązujesz deltą albo sumą i iloczynem.',
                'Przykład: $x^{4}-5x^{2}+4=0$. Podstawiamy $t=x^{2}$ i mamy $t^{2}-5t+4=0$, stąd $t=1$ albo $t=4$. Wracamy do $x$: $x^{2}=1$ daje $x=-1$ lub $x=1$, a $x^{2}=4$ daje $x=-2$ lub $x=2$.',
                'Uwaga: $t=x^{2}$ nie może być ujemne. Jeśli któreś $t$ wyjdzie ujemne, z niego nie ma rozwiązań rzeczywistych. Pamiętaj o powrocie do $x$: rozwiązania $t$ to jeszcze nie rozwiązania równania.',
                'Skąd nazwa: takie równanie nazywa się dwukwadratowe, bo $x^{4}$ to kwadrat kwadratu, $(x^{2})^{2}$, więc jest to równanie kwadratowe dwa razy. Litera $t$ to tylko oznaczenie, może być dowolna.',
            ],
        },
        'podstawienie-t-wykladnicze': {
            name: 'Podstawienie t w równaniu wykładniczym',
            tex: '4^{x}=(2^{x})^{2},\\quad t=2^{x}>0\\ \\Rightarrow\\ t^{2}-3t+2=0',
            why: 'Gdy wszystkie potęgi da się zapisać przez jedną, np. $2^{x}$, podstawiamy $t=2^{x}$. Wychodzi zwykłe równanie kwadratowe albo liniowe względem $t$.',
            level: 'Liceum, zakres rozszerzony: równania wykładnicze',
            more: [
                'Skąd zapis: $4^{x}=(2^{2})^{x}=(2^{x})^{2}$, a $2^{x+1}=2\\cdot 2^{x}$. Tak każdą potęgę wyrażamy przez $t$.',
                'Przykład: $4^{x}-3\\cdot 2^{x}+2=0$. Podstawiamy $t=2^{x}$ i mamy $t^{2}-3t+2=0$, stąd $t=1$ albo $t=2$. Wracamy do $x$: $2^{x}=1$ daje $x=0$, a $2^{x}=2$ daje $x=1$.',
                'Uwaga: potęga liczby dodatniej jest zawsze dodatnia, więc $t>0$. Ujemne $t$ odrzucamy, bo $2^{x}$ nigdy nie jest ujemne.',
            ],
        },
        'podstawienie-t-trygonometryczne': {
            name: 'Podstawienie t w równaniu trygonometrycznym',
            tex: 't=\\sin x,\\ -1\\le t\\le 1\\ \\Rightarrow\\ 2t^{2}-t-1=0',
            why: 'Gdy w równaniu jest tylko $\\sin x$ i jego kwadrat, podstawiamy $t=\\sin x$. Wychodzi równanie kwadratowe względem $t$.',
            level: 'Liceum, zakres rozszerzony: równania trygonometryczne',
            more: [
                'Przykład: $2\\sin^{2}x-\\sin x-1=0$. Z $t=\\sin x$ mamy $2t^{2}-t-1=0$, stąd $t=-\\frac{1}{2}$ albo $t=1$. Potem rozwiązujemy $\\sin x=-\\frac{1}{2}$ i $\\sin x=1$.',
                'Uwaga: sinus i cosinus przyjmują wartości od $-1$ do $1$, więc $t$ spoza tego przedziału odrzucamy. Tangens może być dowolną liczbą.',
                'Tak samo z $\\cos x$ i $\\operatorname{tg} x$: litera $t$ zastępuje całą funkcję, a na końcu wracamy do $x$.',
            ],
        },
        'postac-iloczynowa': {
            name: 'Postać iloczynowa',
            tex: 'ax^{2}+bx+c=a(x-x_{1})(x-x_{2})',
            why: 'Każde miejsce zerowe $x_{1}$, $x_{2}$ daje nawias $(x-x_{1})$. Przed nawiasami stoi liczba $a$ przy $x^{2}$.',
            level: 'Liceum, zakres podstawowy: funkcja kwadratowa',
            more: ['Sprawdzenie: po wymnożeniu nawiasów wraca wyrażenie z początku, np. $(x-2)(x-3)=x^{2}-5x+6$.'],
        },
        'kwadrat-sumy': {
            name: 'Kwadrat sumy',
            tex: '(a+b)^{2}=a^{2}+2ab+b^{2}',
            why: 'Kwadrat nawiasu to nawias razy nawias: każdy wyraz pierwszego mnożymy przez każdy wyraz drugiego.',
            level: 'Szkoła podstawowa i liceum: wzory skróconego mnożenia',
            more: ['Najczęstszy błąd: $(x+1)^{2}$ to nie $x^{2}+1$. Brakuje środka $2\\cdot x\\cdot 1=2x$.'],
        },
        'kwadrat-roznicy': {
            name: 'Kwadrat różnicy',
            tex: '(a-b)^{2}=a^{2}-2ab+b^{2}',
            why: 'Kwadrat nawiasu z minusem: oba kwadraty są z plusem, a minus dostaje tylko środkowy, podwojony iloczyn.',
            level: 'Szkoła podstawowa i liceum: wzory skróconego mnożenia',
            more: [
                'Skąd wzór: kwadrat to nawias razy nawias, $(a-b)^{2}=(a-b)(a-b)$. Mnożymy każdy wyraz przez każdy: $a\\cdot a-a\\cdot b-b\\cdot a+b\\cdot b$. Środkowe $-a\\cdot b$ i $-b\\cdot a$ to ten sam wyraz $-ab$, bo kolejność mnożenia nie ma znaczenia. Razem dają $-2ab$, więc wychodzi $a^{2}-2ab+b^{2}$.',
                'Przykład: $x^{2}-6x+9=x^{2}-2\\cdot x\\cdot 3+3^{2}=(x-3)^{2}$. Tu $a=x$, a $b=3$.',
                'Najczęstszy błąd: $(x-3)^{2}$ to nie $x^{2}-9$. Brakuje środka $-2\\cdot x\\cdot 3=-6x$, a $3^{2}$ dodajemy, nie odejmujemy.',
                'Przy rozkładzie: gdy pierwszy i ostatni wyraz trójmianu są kwadratami, sprawdź środek. Jeśli to minus ich podwojony iloczyn, trójmian jest kwadratem różnicy i ma jedno miejsce zerowe.',
                'Skąd nazwa: to kwadrat, czyli druga potęga, różnicy dwóch wyrażeń $a-b$.',
            ],
        },
        'pochodna-potegi': {
            name: 'Pochodna potęgi',
            tex: '\\left(x^{n}\\right)^{\\prime}=n\\cdot x^{n-1}',
            why: 'Wykładnik schodzi przed $x$, a nowy wykładnik jest o 1 mniejszy, np. $\\left(x^{3}\\right)^{\\prime}=3x^{2}$.',
            level: 'Liceum, zakres rozszerzony: rachunek różniczkowy',
            more: [
                'Szczególne przypadki: $(x)^{\\prime}=1$, bo $x=x^{1}$ i $1\\cdot x^{0}=1$; pochodna stałej to $0$.',
                'Wzór działa też dla wykładników ujemnych i ułamkowych, np. $\\left(\\frac{1}{x}\\right)^{\\prime}=\\left(x^{-1}\\right)^{\\prime}=-x^{-2}$.',
                'Stała przy potędze zostaje: $\\left(5x^{2}\\right)^{\\prime}=5\\cdot 2x=10x$.',
            ],
        },
        styczna: {
            name: 'Styczna do wykresu',
            tex: 'y=f^{\\prime}(a)\\,(x-a)+f(a)',
            why: 'Styczna przechodzi przez punkt $(a,\\,f(a))$ i ma nachylenie równe pochodnej w tym punkcie, czyli $f^{\\prime}(a)$.',
            level: 'Liceum, zakres rozszerzony: rachunek różniczkowy',
            more: [
                'Pochodna w punkcie to współczynnik kierunkowy stycznej: mówi, jak stromo wykres idzie w górę lub w dół właśnie tam.',
                'To zwykła prosta $y=m(x-a)+b$ przez punkt $(a,b)$, gdzie $m=f^{\\prime}(a)$ i $b=f(a)$. Po wymnożeniu dostajemy postać $y=mx+c$.',
                'Gdy $f^{\\prime}(a)=0$, styczna jest pozioma, np. w wierzchołku paraboli.',
            ],
        },
        'pochodna-z-definicji': {
            name: 'Pochodna z definicji',
            tex: 'f^{\\prime}(a)=\\lim_{h\\to 0}\\frac{f(a+h)-f(a)}{h}',
            why: 'Pochodna to granica ilorazu różnicowego: nachylenie siecznej przez punkty $a$ i $a+h$, gdy $h$ maleje do 0. Liczymy ją jak zwykłą granicę, bez tablicy pochodnych.',
            level: 'Studia: analiza matematyczna, pochodne',
            more: [
                'Przykład z wykładu: $f(x)=\\sqrt{x}$, $f^{\\prime}(4)=\\lim_{h\\to 0}\\frac{\\sqrt{4+h}-2}{h}=\\frac{1}{4}$ (sprzężenie).',
                'Dla dowolnego $x$: $\\frac{(x+h)^{2}-x^{2}}{h}=\\frac{2xh+h^{2}}{h}=2x+h\\to 2x$, więc $(x^{2})^{\\prime}=2x$.',
                'Wpisz „f(x)=√x, f\'(4)”, „f\'(4) dla f(x)=√x” albo „pochodna z definicji x^2”.',
                'Uwaga: tej granicy nie liczymy regułą de l\'Hospitala — ona sama korzysta z pochodnej, więc to byłoby błędne koło.',
            ],
        },
        'pochodna-iloczynu': {
            name: 'Pochodna iloczynu',
            tex: '(u\\cdot v)^{\\prime}=u^{\\prime}\\cdot v+u\\cdot v^{\\prime}',
            why: 'Funkcja to iloczyn dwóch czynników zależnych od $x$. Pochodna to: pochodna pierwszego razy drugi plus pierwszy razy pochodna drugiego.',
            level: 'Liceum, zakres rozszerzony: rachunek różniczkowy',
            more: [
                'Skąd wzór: z pola prostokąta o bokach $u$ i $v$. Gdy boki urosną o małe kawałki $\\Delta u$ i $\\Delta v$, pole urośnie o dwa paski i mały róg: $(u+\\Delta u)(v+\\Delta v)-uv=v\\,\\Delta u+u\\,\\Delta v+\\Delta u\\,\\Delta v$. Dzielimy przez przyrost $\\Delta x$: dostajemy $v\\frac{\\Delta u}{\\Delta x}+u\\frac{\\Delta v}{\\Delta x}+\\frac{\\Delta u}{\\Delta x}\\Delta v$. Pierwsze dwa ułamki dążą do $u^{\\prime}$ i $v^{\\prime}$. W rogu $\\frac{\\Delta u}{\\Delta x}$ dąży do $u^{\\prime}$, a $\\Delta v$ do zera, więc cały róg znika. Zostają dwa paski, czyli $u^{\\prime}v+uv^{\\prime}$.',
                'To nie jest $u^{\\prime}\\cdot v^{\\prime}$. Na przykład $(x\\cdot x)^{\\prime}=\\left(x^{2}\\right)^{\\prime}=2x$, a $1\\cdot 1=1$.',
                'Kolejność składników nie zmienia wyniku, ale łatwiej sprawdzać, gdy trzymamy się wzoru.',
            ],
        },
        'pochodna-ilorazu': {
            name: 'Pochodna ilorazu',
            tex: '\\left(\\frac{u}{v}\\right)^{\\prime}=\\frac{u^{\\prime}\\cdot v-u\\cdot v^{\\prime}}{v^{2}}',
            why: 'Licznik $u$ i mianownik $v$ zależą od $x$. Wstawiamy $u$, $v$, $u^{\\prime}$ i $v^{\\prime}$ do wzoru.',
            level: 'Liceum, zakres rozszerzony: pochodne funkcji wymiernych',
            more: [
                'W liczniku jest minus, więc kolejność ma znaczenie: najpierw $u^{\\prime}\\cdot v$, potem odejmujemy $u\\cdot v^{\\prime}$.',
                'Mianownik to $v$ do kwadratu. Zwykle zostawiamy go w nawiasie, np. $(x+1)^{2}$, bez wymnażania.',
            ],
        },
        'pochodna-zlozona': {
            name: 'Pochodna funkcji złożonej',
            tex: '\\left(f(t)\\right)^{\\prime}=f^{\\prime}(t)\\cdot t^{\\prime}',
            why: 'W środku funkcji $f$ siedzi inne wyrażenie, np. $\\sin\\left(x^{2}\\right)$. Nazywamy je $t$. Liczymy pochodną zewnętrznej, czyli $f^{\\prime}(t)$ (środek bez zmian), i mnożymy przez pochodną środka $t^{\\prime}$.',
            level: 'Studia: analiza matematyczna (w liceum zwykle poza programem)',
            more: [
                'Najczęstszy błąd: zapomnieć o pochodnej środka. $\\left(\\sin\\left(x^{2}\\right)\\right)^{\\prime}=\\cos\\left(x^{2}\\right)\\cdot 2x$, a nie samo $\\cos\\left(x^{2}\\right)$.',
                'Tak samo z potęgą nawiasu: $\\left((3x+1)^{5}\\right)^{\\prime}=5(3x+1)^{4}\\cdot 3$.',
                'W podręcznikach środek bywa zapisany jako $g(x)$ zamiast $t$: $\\left(f(g(x))\\right)^{\\prime}=f^{\\prime}(g(x))\\cdot g^{\\prime}(x)$. To ten sam wzór.',
            ],
        },
        'tablica-pochodnych': {
            name: 'Tablica pochodnych',
            tex: '(\\sin x)^{\\prime}=\\cos x,\\ (\\cos x)^{\\prime}=-\\sin x,\\ \\left(e^{x}\\right)^{\\prime}=e^{x},\\ (\\ln x)^{\\prime}=\\frac{1}{x}',
            why: 'Pochodne podstawowych funkcji (sinus, cosinus, $e^{x}$, logarytm) bierzemy z tablicy. Warto je pamiętać.',
            level: 'Potęgi: liceum rozszerzenie. Funkcje trygonometryczne, eˣ, ln x: studia',
            more: [
                'Dalsze: $(\\operatorname{tg}x)^{\\prime}=\\frac{1}{\\cos^{2}x}$, $\\left(a^{x}\\right)^{\\prime}=a^{x}\\ln a$, $(\\operatorname{arctg}x)^{\\prime}=\\frac{1}{1+x^{2}}$.',
                'Funkcje hiperboliczne: $(\\sinh x)^{\\prime}=\\cosh x$, $(\\cosh x)^{\\prime}=\\sinh x$ (bez minusa!), $(\\operatorname{tgh}x)^{\\prime}=\\frac{1}{\\cosh^{2}x}$. Tu $\\sinh x=\\frac{e^{x}-e^{-x}}{2}$, $\\cosh x=\\frac{e^{x}+e^{-x}}{2}$.',
                'Uwaga na znak przy cosinusie: pochodna cosinusa jest ujemna.',
            ],
        },
        'calka-potegi': {
            name: 'Całka potęgi',
            tex: '\\int x^{n}\\,dx=\\frac{x^{n+1}}{n+1}\\quad (n\\ne -1)',
            why: 'Podnosimy wykładnik o 1 i dzielimy przez nowy wykładnik, np. $\\int x^{2}\\,dx=\\frac{x^{3}}{3}$.',
            level: 'Studia: analiza matematyczna',
            more: [
                'To działanie odwrotne do pochodnej potęgi: $\\left(\\frac{x^{3}}{3}\\right)^{\\prime}=x^{2}$.',
                'Całka z samej liczby to wzór dla $n=0$: $\\int 5\\,dx=5x$, bo $5=5\\cdot x^{0}$ i $(5x)^{\\prime}=5$.',
                'Dla $n=-1$ wzór dzieliłby przez zero, dlatego $\\int\\frac{1}{x}\\,dx=\\ln|x|$ jest osobnym wzorem.',
            ],
        },
        'tablica-calek': {
            name: 'Tablica całek',
            tex: '\\int e^{x}dx=e^{x},\\ \\int\\frac{1}{x}dx=\\ln|x|,\\ \\int\\sin x\\,dx=-\\cos x,\\ \\int\\cos x\\,dx=\\sin x',
            why: 'Tę całkę znamy na pamięć. To pochodne z tablicy czytane od tyłu: szukamy funkcji, której pochodna daje to, co pod całką.',
            level: 'Studia: analiza matematyczna',
            more: [
                'Każdy wynik można sprawdzić, licząc pochodną, np. $(-\\cos x)^{\\prime}=\\sin x$.',
                'Przy $\\frac{1}{x}$ jest wartość bezwzględna, bo logarytm jest określony tylko dla liczb dodatnich.',
                'Do wyniku całki nieoznaczonej dopisujemy $+C$.',
            ],
        },
        'calka-arctg': {
            name: 'Całka z arcus tangensem',
            tex: '\\int\\frac{1}{x^{2}+a^{2}}\\,dx=\\frac{1}{a}\\operatorname{arctg}\\frac{x}{a}',
            why: 'Pod całką jest jedynka przez $x^{2}$ plus liczba. Zapisujemy tę liczbę jako $a^{2}$ i wstawiamy $a$ do wzoru.',
            level: 'Studia: analiza matematyczna',
            more: ['Przykład: $4=2^{2}$, więc $\\int\\frac{1}{x^{2}+4}\\,dx=\\frac{1}{2}\\operatorname{arctg}\\frac{x}{2}$.',
                'Co to jest arctg: $\\operatorname{arctg}y$ to kąt (w radianach), którego tangens wynosi $y$, np. $\\operatorname{arctg}1=\\frac{\\pi}{4}$, bo $\\operatorname{tg}\\frac{\\pi}{4}=1$.'],
        },
        'przez-czesci': {
            name: 'Całkowanie przez części',
            tex: '\\int u\\,dv=u\\cdot v-\\int v\\,du',
            why: 'Pod całką jest iloczyn. Jedną część ($u$) różniczkujemy, drugą ($dv$) całkujemy, tak żeby nowa całka $\\int v\\,du$ była prostsza.',
            level: 'Studia: analiza matematyczna',
            more: [
                'Skąd wzór: z pochodnej iloczynu. Całka z pochodnej daje z powrotem samą funkcję (stałą $C$ dopisujemy na końcu). Z $(uv)^{\\prime}=u^{\\prime}v+uv^{\\prime}$ po scałkowaniu obu stron wychodzi $uv=\\int u^{\\prime}v\\,dx+\\int uv^{\\prime}\\,dx$. Przenosimy jedną całkę na drugą stronę: $\\int uv^{\\prime}\\,dx=uv-\\int u^{\\prime}v\\,dx$. To ten sam wzór co wyżej, bo $dv$ to krótszy zapis $v^{\\prime}\\,dx$, a $du$ to $u^{\\prime}\\,dx$.',
                'Za $u$ wybieramy to, co po zróżniczkowaniu się upraszcza: logarytm, potem potęgę $x$. Za $dv$ to, co łatwo scałkować: $e^{x}$, $\\sin x$, $\\cos x$.',
                '$du$ to pochodna $u$ razy $dx$, a $v$ to całka z $dv$ (bez $+C$).',
                'Wzór wynika z pochodnej iloczynu: $(uv)^{\\prime}=u^{\\prime}v+uv^{\\prime}$, po scałkowaniu obu stron.',
            ],
        },
        'calka-cykliczna': {
            name: 'Całka, która wraca (cykliczna)',
            tex: 'I=\\int e^{ax}\\sin bx\\,dx=\\frac{e^{ax}\\left(a\\sin bx-b\\cos bx\\right)}{a^{2}+b^{2}}+C,\\quad I=\\int e^{ax}\\cos bx\\,dx=\\frac{e^{ax}\\left(a\\cos bx+b\\sin bx\\right)}{a^{2}+b^{2}}+C',
            why: 'Po dwóch całkowaniach przez części wraca ta sama całka $I$. Zamiast liczyć dalej, traktujemy $I$ jak niewiadomą w równaniu i ją wyliczamy.',
            level: 'Studia: analiza matematyczna',
            more: [
                'Pochodne $e^{ax}$, $\\sin bx$ i $\\cos bx$ nie znikają, tylko krążą: sinus przechodzi w cosinus, cosinus w minus sinus. Dlatego po dwóch krokach widać znowu $\\int e^{ax}\\sin bx\\,dx$.',
                'Przykład: dla $a=b=1$ wychodzi $\\int e^{x}\\sin x\\,dx=\\frac{e^{x}\\left(\\sin x-\\cos x\\right)}{2}+C$.',
                'W obu całkowaniach przez części za $dv$ bierzemy to samo, np. $e^{ax}\\,dx$. Zmiana wyboru w drugim kroku cofa pierwszy i wychodzi $I=I$.',
            ],
        },
        'pole-miedzy-krzywymi': {
            name: 'Pole między krzywymi',
            tex: 'P=\\int_{a}^{b}\\left(f(x)-g(x)\\right)dx\\quad\\text{gdy } f(x)\\geq g(x)\\text{ na } [a,\\,b]',
            why: 'Pole to całka z różnicy „górna funkcja minus dolna”. Granice $a$ i $b$ to punkty przecięcia wykresów, a gdy wykresy zamieniają się miejscami, liczymy każdy kawałek osobno.',
            level: 'Liceum rozszerzone (pole pod wykresem) i studia: całka oznaczona',
            more: [
                'Która funkcja jest wyżej, sprawdzamy w dowolnym punkcie między dwoma punktami przecięcia, np. w środku. Między przecięciami wykresy się nie mijają, więc jeden punkt wystarczy.',
                'Pole pod wykresem to szczególny przypadek: dolna funkcja to $g(x)=0$ (oś $x$). Tam, gdzie wykres jest pod osią, całka wychodzi ujemna, więc bierzemy minus funkcję.',
                'Przykład: wykresy $y=x^{2}$ i $y=x$ przecinają się w $x=0$ i $x=1$. Pomiędzy nimi wyżej jest $y=x$, więc $P=\\int_{0}^{1}\\left(x-x^{2}\\right)dx=\\frac{1}{6}$.',
            ],
        },
        'newton-leibniz': {
            name: 'Wzór Newtona-Leibniza',
            tex: '\\int_{a}^{b}f(x)\\,dx=F(b)-F(a)',
            why: '$F$ to wynik całki bez granic. Wstawiamy górną granicę $b$, potem dolną $a$ i odejmujemy.',
            level: 'Studia: analiza matematyczna',
            more: [
                'Wynik to liczba, nie funkcja, więc $+C$ nie dopisujemy: i tak by się odjęło.',
                'Gdy $f\\ge 0$, wynik to pole pod wykresem $f$ między $x=a$ a $x=b$.',
                'Kolejność ma znaczenie: zawsze górna minus dolna.',
            ],
        },
        'sin-kwadrat': {
            name: 'Sinus do kwadratu',
            tex: '\\sin^{2}x=\\frac{1-\\cos 2x}{2}',
            why: 'Kwadratu sinusa nie umiemy scałkować wprost. Zamieniamy go na wyrażenie bez kwadratu, które jest w tablicy.',
            level: 'Liceum rozszerzenie: trygonometria; całka: studia',
            more: ['Wzór wynika z $\\cos 2x=1-2\\sin^{2}x$. Całka z $\\cos 2x$ to $\\frac{\\sin 2x}{2}$, stąd w wyniku $\\frac{\\sin 2x}{4}$.'],
        },
        'cos-kwadrat': {
            name: 'Cosinus do kwadratu',
            tex: '\\cos^{2}x=\\frac{1+\\cos 2x}{2}',
            why: 'Kwadratu cosinusa nie umiemy scałkować wprost. Zamieniamy go na wyrażenie bez kwadratu, które jest w tablicy.',
            level: 'Liceum rozszerzenie: trygonometria; całka: studia',
            more: ['Wzór wynika z $\\cos 2x=2\\cos^{2}x-1$.'],
        },
        'suma-na-iloczyn': {
            name: 'Suma i różnica sinusów i cosinusów na iloczyn',
            tex: '\\sin\\alpha-\\sin\\beta=2\\cos\\frac{\\alpha+\\beta}{2}\\sin\\frac{\\alpha-\\beta}{2}',
            why: 'Różnicę dwóch sinusów zamieniamy na iloczyn. W iloczynie widać połowę różnicy kątów, a ona często jest tym małym $u$ ze znanej granicy.',
            level: 'Liceum rozszerzenie: trygonometria; granice: studia',
            more: [
                'Komplet wzorów: $\\sin\\alpha+\\sin\\beta=2\\sin\\frac{\\alpha+\\beta}{2}\\cos\\frac{\\alpha-\\beta}{2}$, $\\cos\\alpha+\\cos\\beta=2\\cos\\frac{\\alpha+\\beta}{2}\\cos\\frac{\\alpha-\\beta}{2}$, $\\cos\\alpha-\\cos\\beta=-2\\sin\\frac{\\alpha+\\beta}{2}\\sin\\frac{\\alpha-\\beta}{2}$.',
                'Przykład z wykładu: $\\sin(x+t)-\\sin x=2\\cos\\left(x+\\frac{t}{2}\\right)\\sin\\frac{t}{2}$. Dzięki temu $\\frac{\\sin(x+t)-\\sin x}{t}\\to\\cos x$, czyli $(\\sin x)^{\\prime}=\\cos x$.',
                'Skąd wzór: dodajemy wzory $\\sin(a+b)=\\sin a\\cos b+\\cos a\\sin b$ i $\\sin(a-b)=\\sin a\\cos b-\\cos a\\sin b$ (albo je odejmujemy) i podstawiamy $a=\\frac{\\alpha+\\beta}{2}$, $b=\\frac{\\alpha-\\beta}{2}$.',
            ],
        },
        'podstawienie-odwrotnosc': {
            name: 'Podstawienie t = 1/x w granicy',
            tex: '\\lim_{x\\to\\infty}F(x)=\\lim_{t\\to 0^{+}}F\\left(\\tfrac{1}{t}\\right)',
            why: 'Gdy $x$ ucieka do nieskończoności, jego odwrotność $t=\\frac{1}{x}$ dąży do 0. Granica przy $t\\to 0$ często ma znaną postać, np. $\\frac{\\sin t}{t}$.',
            level: 'Studia: analiza matematyczna, granice funkcji',
            more: [
                'Przykład z wykładu: $\\lim_{x\\to\\infty}x\\sin\\frac{1}{x}=\\lim_{t\\to 0^{+}}\\frac{\\sin t}{t}=1$.',
                'Przy $x\\to-\\infty$ odwrotność jest ujemna, więc $t\\to 0^{-}$.',
                'Skąd wzór: duże $x$ to małe dodatnie $t=\\frac{1}{x}$ i odwrotnie, więc oba zapisy przechodzą przez te same wartości $F$.',
            ],
        },
        wierzcholek: {
            name: 'Wierzchołek paraboli',
            tex: 'p=\\frac{-b}{2a},\\quad q=f(p)',
            why: 'Parabola jest symetryczna, a oś symetrii przechodzi przez $x=\\frac{-b}{2a}$. Tam leży wierzchołek; jego wysokość to wartość funkcji w tym punkcie.',
            level: 'Liceum: funkcja kwadratowa',
            more: [
                'Postać kanoniczna $f(x)=a(x-p)^{2}+q$ od razu pokazuje wierzchołek $W=(p,q)$.',
                'Gdy $a>0$, wierzchołek to najniższy punkt paraboli (minimum), a gdy $a<0$ — najwyższy (maksimum).',
                'Drugą współrzędną można też policzyć wzorem $q=\\frac{-\\Delta}{4a}$.',
            ],
        },
        'definicja-logarytmu': {
            name: 'Definicja logarytmu',
            tex: '\\log_{a} b=c\\iff a^{c}=b',
            why: 'Logarytm odpowiada na pytanie: do jakiej potęgi trzeba podnieść podstawę $a$, żeby dostać $b$.',
            level: 'Liceum: logarytmy',
            more: [
                'Na przykład $\\log_{2} 8=3$, bo $2^{3}=8$, a $\\log_{10} 100=2$, bo $10^{2}=100$.',
                'Podstawa $a$ jest dodatnia i różna od 1, a liczba $b$ pod logarytmem musi być dodatnia. Dlatego w równaniach z logarytmem zaczynamy od dziedziny.',
                'Zapis $\\log b$ bez podstawy to logarytm dziesiętny, czyli $a=10$.',
                'Skąd nazwa: słowo „logarytm” ułożył John Napier, który w 1614 roku opublikował pierwsze tablice logarytmów. Złożył je z greckich słów „logos” (tu: stosunek) i „arithmos” (liczba).',
            ],
        },
        'tg-kwadrat': {
            name: 'Tangens do kwadratu',
            tex: '\\operatorname{tg}^{2}x=\\frac{1}{\\cos^{2}x}-1',
            why: 'Zamieniamy $\\operatorname{tg}^{2}x$ na dwie całki z tablicy: $\\frac{1}{\\cos^{2}x}$ daje $\\operatorname{tg}x$, a $1$ daje $x$.',
            level: 'Liceum rozszerzenie: trygonometria; całka: studia',
            more: ['Wzór wynika z $\\sin^{2}x+\\cos^{2}x=1$, po podzieleniu przez $\\cos^{2}x$.'],
        },
        'nierownosc-kwadratowa': {
            name: 'Nierówność kwadratowa: znak z paraboli',
            tex: 'ax^{2}+bx+c<0\\iff x_{1}<x<x_{2}\\quad(a>0)',
            why: 'Najpierw szukamy miejsc zerowych, bo tylko w nich trójmian może zmienić znak. Potem z kształtu paraboli odczytujemy, gdzie leży pod osią, a gdzie nad nią.',
            level: 'Liceum, zakres podstawowy: funkcja kwadratowa',
            more: [
                'Przykład: $x^{2}-4<0$. Miejsca zerowe to $-2$ i $2$. Współczynnik przy $x^{2}$ jest dodatni, więc ramiona paraboli idą w górę i pod osią leży tylko kawałek między miejscami zerowymi: $x\\in(-2,2)$.',
                'Sprawdzenie jedną liczbą ze środka: $0^{2}-4=-4$, a to mniej od zera, więc ten kawałek naprawdę spełnia nierówność.',
                'Gdy przy $x^{2}$ stoi liczba ujemna, parabola jest odwrócona i znaki się zamieniają: pod osią leżą oba boki, a nie środek.',
                'Przy znaku $\\le$ albo $\\ge$ miejsca zerowe też należą do rozwiązania, więc przedział jest domknięty, np. $\\langle -2,2\\rangle$.',
                'Gdy $\\Delta<0$, parabola nie przecina osi. Przy dodatnim współczynniku przy $x^{2}$ leży cała nad osią, więc nierówność „mniejsze od zera” nie ma wtedy rozwiązań.',
            ],
        },
        'znak-trojmianu': {
            name: 'Znak trójmianu bez dwóch miejsc zerowych',
            tex: '\\Delta<0:\\ ax^{2}+bx+c\\ \\text{ma znak } a,\\quad \\Delta=0:\\ ax^{2}+bx+c=a(x-x_{0})^{2}',
            why: 'Trójmian może zmienić znak tylko tam, gdzie jest zerem. Przy $\\Delta<0$ takiego miejsca brak, więc wszędzie ma znak liczby $a$. Przy $\\Delta=0$ jest zerem tylko w $x_{0}$, a poza nim ma znak $a$.',
            level: 'Liceum, zakres podstawowy: funkcja kwadratowa',
            more: [
                'Przykład: $x^{2}+1>0$. Równanie $x^{2}+1=0$ nie ma rozwiązań, a $a=1>0$, więc parabola leży cała nad osią: $x\\in\\mathbb{R}$.',
                'Przykład: $x^{2}-4x+4>0$. Tu $\\Delta=0$ i $x^{2}-4x+4=(x-2)^{2}$, a kwadrat jest dodatni wszędzie poza $x=2$: $x\\in\\mathbb{R}\\setminus\\{2\\}$.',
                'Przy $a<0$ jest odwrotnie: parabola leży pod osią, np. $-x^{2}+2x-5<0$ dla każdego $x$.',
            ],
        },
        'liczba-przeciwna': {
            name: 'Liczba przeciwna do ujemnej',
            tex: 'x<0\\implies -x>0',
            why: 'Minus przed liczbą ujemną daje liczbę dodatnią. Dlatego przy $x\\to-\\infty$ pod pierwiastek wstawiamy $-x$, a nie $x$: pierwiastek z liczby ujemnej nie istnieje.',
            level: 'Szkoła podstawowa: liczby ujemne; liceum: granice',
            more: [
                'Przykład: $x=-9$, wtedy $-x=9>0$ i $\\sqrt{-x}=3$.',
                'Przy granicy $x\\to-\\infty$: $1-x=(-x)\\left(1-\\frac{1}{x}\\right)$, a oba czynniki są dodatnie, więc pierwiastek z $1-x$ to iloczyn pierwiastków z $-x$ i z $1-\\frac{1}{x}$.',
            ],
        },
        'wezyk': {
            name: 'Nierówność wielomianowa: wężyk',
            tex: 'W(x)=a(x-x_{1})^{k_{1}}(x-x_{2})^{k_{2}}\\cdots',
            why: 'Wielomian zmienia znak tylko w miejscach zerowych. Wężyk rysujemy od prawej: nad osią, gdy $a>0$, pod osią, gdy $a<0$. W miejscu zerowym przechodzi na drugą stronę osi, a przy krotności parzystej tylko się odbija.',
            level: 'Liceum, zakres podstawowy i rozszerzony: wielomiany',
            more: [
                'Przykład: $(x-1)(x-2)(x+3)>0$. Miejsca zerowe $-3$, $1$, $2$, a $a=1>0$. Od prawej: $(2,+\\infty)$ nad osią, $(1,2)$ pod, $(-3,1)$ nad, $(-\\infty,-3)$ pod. Odpowiedź: $x\\in(-3,1)\\cup(2,+\\infty)$.',
                'Krotność parzysta: w $(x-1)^{2}(x+2)$ nawias $(x-1)^{2}$ nigdy nie jest ujemny, więc przy $x=1$ znak się nie zmienia i wężyk tylko dotyka osi.',
                'Nawias bez miejsc zerowych, np. $x^{2}+4$, jest zawsze dodatni i nie zmienia wężyka.',
                'Przy znaku $\\le$ albo $\\ge$ miejsca zerowe też należą do odpowiedzi, więc końce przedziałów są domknięte.',
                'Skąd ta metoda: iloczyn jest dodatni, gdy ujemnych czynników jest parzyście wiele. Przechodząc przez miejsce zerowe w prawo, jeden nawias zmienia znak, więc zmienia się znak całości.',
            ],
        },
        cramer: {
            name: 'Układ równań: wyznaczniki (wzory Cramera)',
            tex: 'W=\\begin{vmatrix}a_{1}&b_{1}\\\\a_{2}&b_{2}\\end{vmatrix}=a_{1}b_{2}-a_{2}b_{1},\\quad x=\\frac{W_{x}}{W},\\quad y=\\frac{W_{y}}{W}',
            why: 'Wyznacznik to liczba z czterech współczynników: iloczyn po przekątnej minus iloczyn po drugiej przekątnej. W $W_{x}$ kolumnę przy $x$ zastępujemy prawymi stronami, w $W_{y}$ kolumnę przy $y$. Gdy $W\\ne 0$, układ ma jedno rozwiązanie.',
            level: 'Liceum, zakres rozszerzony, i studia: układy równań',
            more: [
                'Przykład: $2x+3y=7$, $x-y=1$. $W=2\\cdot(-1)-1\\cdot 3=-5$, $W_{x}=7\\cdot(-1)-1\\cdot 3=-10$, $W_{y}=2\\cdot 1-1\\cdot 7=-5$, więc $x=2$, $y=1$.',
                'Gdy $W=0$, lewe strony są proporcjonalne: układ jest sprzeczny albo ma nieskończenie wiele rozwiązań.',
            ],
        },
        gauss: {
            name: 'Układ trzech równań: metoda Gaussa',
            tex: '\\begin{cases}a_{1}x+b_{1}y+c_{1}z=d_{1}\\\\ \\quad\\ \\ b_{2}^{\\prime}y+c_{2}^{\\prime}z=d_{2}^{\\prime}\\\\ \\qquad\\quad\\ \\ c_{3}^{\\prime\\prime}z=d_{3}^{\\prime\\prime}\\end{cases}',
            why: 'Odejmujemy od równań wielokrotność pierwszego, aż w drugim nie ma $x$, a w trzecim ani $x$, ani $y$. Taki układ schodkowy rozwiązujemy od dołu, od równania z jedną niewiadomą: zwykle najpierw $z$, potem $y$, na końcu $x$.',
            level: 'Liceum, zakres rozszerzony, i studia: układy równań',
            more: [
                'Przykład: $x+y+z=6$, $x-y+z=2$, $x+y-z=0$. II − I daje $-2y=-4$, III − I daje $-2z=-6$. Stąd $z=3$, $y=2$, a z pierwszego $x=1$.',
                'Zapis „II − 2 · I” znaczy: od drugiego równania odejmuję pierwsze pomnożone przez 2, lewą stronę od lewej, prawą od prawej. Rozwiązania się nie zmieniają.',
                'Skąd nazwa: metodę opisał Carl Friedrich Gauss, choć chińscy matematycy znali ją prawie 2000 lat wcześniej.',
            ],
        },
        'iloraz-iloczyn': {
            name: 'Iloraz a iloczyn: ten sam znak',
            tex: '\\frac{f(x)}{g(x)}>0\\iff f(x)\\cdot g(x)>0\\quad(g(x)\\ne 0)',
            why: 'Iloraz i iloczyn tych samych dwóch liczb mają ten sam znak, bo przy dzieleniu i mnożeniu znaki łączą się tak samo. Zamiana na iloczyn pozwala użyć wężyka, a mianownik i tak wykluczamy z dziedziny.',
            level: 'Liceum, zakres rozszerzony: nierówności wymierne',
            more: [
                'Przykład: $\\frac{x-1}{x+2}>0$ ma te same rozwiązania co $(x-1)(x+2)>0$, poza $x=-2$, którego nie ma w dziedzinie.',
                'Przy $\\le$ i $\\ge$ miejsca zerowe licznika należą do odpowiedzi, a miejsca zerowe mianownika nigdy.',
                'Nie mnożymy obu stron przez mianownik: jego znak zależy od $x$, więc nie wiadomo, czy odwracać znak nierówności.',
            ],
        },
        'jaki-procent': {
            name: 'Jakim procentem liczby B jest liczba A',
            tex: '\\frac{A}{B}\\cdot 100\\%',
            why: 'Najpierw zapisuję część jako ułamek całości, potem mnożę ten ułamek przez 100%, bo 100% to cała liczba.',
            level: 'Szkoła podstawowa: procenty',
            more: ['Przykład: 30 z 120 to $\\frac{30}{120}=\\frac{1}{4}$, a $\\frac{1}{4}\\cdot 100\\%=25\\%$.'],
        },
        'uklad-podstawianie': {
            name: 'Układ równań: metoda podstawiania',
            tex: '2x+y=7\\;\\Rightarrow\\;y=7-2x',
            why: 'Z jednego równania wyznaczamy jedną niewiadomą i wstawiamy ją do drugiego. Zostaje zwykłe równanie z jedną niewiadomą, które już umiemy rozwiązać.',
            level: 'Liceum, zakres podstawowy: układy równań liniowych',
            more: [
                'Przykład: $2x+y=7$ i $x-y=2$. Z pierwszego równania $y=7-2x$. Wstawiamy do drugiego: $x-(7-2x)=2$, czyli $3x-7=2$, więc $x=3$, a potem $y=7-2\\cdot 3=1$.',
                'Najwygodniej wyznaczać tę niewiadomą, przy której stoi jedynka, bo wtedy nie pojawiają się ułamki.',
                'Sprawdzamy w obu równaniach: $2\\cdot 3+1=7$ i $3-1=2$. Sprawdzenie w jednym równaniu nie wystarczy, bo para liczb musi spełniać oba naraz.',
            ],
        },
        'uklad-przeciwne': {
            name: 'Układ równań: metoda przeciwnych współczynników',
            tex: '(2x+y)+(x-y)=7+2\\;\\Rightarrow\\;3x=9',
            why: 'Dodajemy równania stronami tak, żeby jedna niewiadoma się skróciła. Działa od razu, gdy przy tej niewiadomej stoją liczby przeciwne, np. $1$ przy $y$ w jednym równaniu i $-1$ przy $-y$ w drugim.',
            level: 'Liceum, zakres podstawowy: układy równań liniowych',
            more: [
                'Przykład: $2x+y=7$ i $x-y=2$. Po dodaniu stronami $y$ i $-y$ się skracają: $3x=9$, więc $x=3$. Potem z $x-y=2$ dostajemy $y=1$.',
                'Gdy współczynniki nie są przeciwne, najpierw mnożymy jedno równanie przez liczbę. Przy $x+2y=5$ i $3x+y=5$ mnożymy pierwsze przez $-3$ i dostajemy $-3x-6y=-15$, które z drugim skraca $x$.',
                'Mnożenie obu stron równania przez tę samą liczbę różną od zera nie zmienia jego rozwiązań, dlatego wolno tak robić.',
            ],
        },
        'wartosc-bezwzgledna': {
            name: 'Wartość bezwzględna',
            tex: '\\left|x-a\\right|=r\\iff x-a=r\\ \\text{lub}\\ x-a=-r,\\qquad \\left|x-a\\right|<r\\iff a-r<x<a+r',
            why: '$\\left|x-a\\right|$ to odległość liczby $x$ od liczby $a$ na osi. Nierówność $\\left|x-a\\right|<r$ (dla dodatniego $r$) mówi więc, że $x$ leży bliżej niż $r$ od punktu $a$. Równanie $\\left|x-a\\right|=r$ daje dwa punkty, $a-r$ i $a+r$, a $\\left|x-a\\right|>r$ to dwa kawałki osi: dalej niż $r$ w lewo albo w prawo.',
            level: 'Liceum, zakres podstawowy: liczby rzeczywiste',
            more: [
                'Przykład: $\\left|x-2\\right|<3$. Liczby odległe od 2 o mniej niż 3 leżą między $2-3=-1$ a $2+3=5$, czyli $x\\in(-1,5)$.',
                'Równanie $\\left|x-2\\right|=3$ ma dwa rozwiązania, bo odległość 3 od punktu 2 mają dwie liczby: $-1$ i $5$.',
                'Dla liczby nieujemnej wartość bezwzględna to ta sama liczba, a dla ujemnej liczba przeciwna, np. $\\left|-7\\right|=7$ i $\\left|7\\right|=7$. Dlatego nigdy nie jest ujemna.',
                'Uwaga: $\\left|x-2\\right|>3$ to liczby dalej niż 3 od punktu 2, czyli dwa kawałki: $x<-1$ albo $x>5$.',
            ],
        },
        'wartosci-trygonometryczne': {
            name: 'Wartości funkcji trygonometrycznych z tablicy',
            tex: '\\sin\\frac{\\pi}{6}=\\frac{1}{2},\\quad\\sin\\frac{\\pi}{4}=\\cos\\frac{\\pi}{4}=\\frac{\\sqrt{2}}{2},\\quad\\cos\\frac{\\pi}{3}=\\frac{1}{2},\\quad\\operatorname{tg}\\frac{\\pi}{4}=1',
            why: 'Dla kątów $\\frac{\\pi}{6}$, $\\frac{\\pi}{4}$ i $\\frac{\\pi}{3}$ wartości sinusa, cosinusa i tangensa są dokładne i warto je znać. Równanie takie jak $\\sin x=\\frac{1}{2}$ zaczynamy od znalezienia takiego kąta.',
            level: 'Liceum, zakres podstawowy: trygonometria',
            more: [
                'W stopniach $\\frac{\\pi}{6}$ to 30°, $\\frac{\\pi}{4}$ to 45°, a $\\frac{\\pi}{3}$ to 60°. Sinusy tych kątów to $\\frac{1}{2}$, $\\frac{\\sqrt{2}}{2}$ i $\\frac{\\sqrt{3}}{2}$, a cosinusy to te same liczby w odwrotnej kolejności.',
                'Skąd $\\sin\\frac{\\pi}{6}=\\frac{1}{2}$? Trójkąt równoboczny o boku 2 dzielimy wysokością na pół. Wysokość dzieli kąt 60° na dwa kąty po 30° i podstawę na dwa odcinki po 1. Sinus to przyprostokątna naprzeciw kąta podzielona przez przeciwprostokątną, więc sinus 30° to 1 przez 2.',
                'Tangens to iloraz sinusa przez cosinus, więc $\\operatorname{tg}\\frac{\\pi}{4}=\\frac{\\sin\\frac{\\pi}{4}}{\\cos\\frac{\\pi}{4}}=1$, bo sinus i cosinus kąta 45° są równe.',
                'Przycisk „Spróbuj” pokaże wszystkie rozwiązania, także $\\frac{5\\pi}{6}$ i serie z $k$. Skąd się biorą, wyjaśnia hasło o okresowości.',
            ],
        },
        'tg-iloraz': {
            name: 'Tangens jako iloraz sinusa przez cosinus',
            tex: '\\operatorname{tg}x=\\frac{\\sin x}{\\cos x},\\quad \\cos x\\neq 0',
            why: 'Równanie $\\sin x=\\cos x$ ma dwie różne funkcje. Po podzieleniu obu stron przez $\\cos x$ zostaje jedna: $\\operatorname{tg}x=1$, a to już odczytujemy z tablicy.',
            level: 'Liceum, zakres podstawowy: trygonometria; równania: rozszerzenie',
            more: [
                'Dzielić wolno tylko przez liczbę różną od zera, więc najpierw sprawdzamy, czy $\\cos x=0$ nie daje rozwiązania. Gdy $\\cos x=0$, to $\\sin x=1$ albo $\\sin x=-1$, więc lewa strona nie jest zerem i równość nie zachodzi. Przy dzieleniu nic nie gubimy.',
                'Przykład: $\\sin x+\\cos x=0$. Przenosimy cosinus: $\\sin x=-\\cos x$, dzielimy: $\\operatorname{tg}x=-1$, więc $x=-\\frac{\\pi}{4}+k\\pi$.',
            ],
        },
        'rownosc-sinusow': {
            name: 'Kiedy dwa sinusy są równe',
            tex: '\\sin\\alpha=\\sin\\beta \\iff \\alpha=\\beta+2k\\pi \\ \\lor\\ \\alpha=\\pi-\\beta+2k\\pi',
            why: 'Sinus to wysokość punktu na okręgu jednostkowym. Tę samą wysokość mają tylko dwa kąty w jednym okresie: $\\beta$ i $\\pi-\\beta$. Reszta to te same kąty przesunięte o pełne obroty $2k\\pi$.',
            level: 'Liceum, zakres rozszerzony: równania trygonometryczne',
            more: [
                'Przykład: $\\sin 2x=\\sin x$. Pierwsza możliwość: $2x=x+2k\\pi$, czyli $x=2k\\pi$. Druga: $2x=\\pi-x+2k\\pi$, czyli $3x=\\pi+2k\\pi$ i $x=\\frac{\\pi}{3}+\\frac{2k\\pi}{3}$.',
                'Nie wolno skreślić sinusa po obu stronach i napisać $2x=x$: zgubilibyśmy prawie wszystkie rozwiązania.',
            ],
        },
        'rownosc-cosinusow': {
            name: 'Kiedy dwa cosinusy są równe',
            tex: '\\cos\\alpha=\\cos\\beta \\iff \\alpha=\\beta+2k\\pi \\ \\lor\\ \\alpha=-\\beta+2k\\pi',
            why: 'Cosinus to odległość punktu na okręgu jednostkowym w poziomie. Ten sam cosinus mają kąty $\\beta$ i $-\\beta$, symetryczne względem osi poziomej, oraz te same kąty przesunięte o pełne obroty $2k\\pi$.',
            level: 'Liceum, zakres rozszerzony: równania trygonometryczne',
            more: [
                'Przykład: $\\cos 3x=\\cos x$. Pierwsza możliwość: $3x=x+2k\\pi$, czyli $x=k\\pi$. Druga: $3x=-x+2k\\pi$, czyli $x=\\frac{k\\pi}{2}$. Pierwsza seria mieści się w drugiej, więc odpowiedź to $x=\\frac{k\\pi}{2}$.',
            ],
        },
        'zbior-wartosci': {
            name: 'Zbiór wartości funkcji',
            tex: '-1\\le\\sin x\\le 1,\\qquad \\sqrt{x}\\ge 0,\\qquad e^{x}>0',
            why: 'Zbiór wartości to wszystkie wyniki, jakie funkcja może dać. Zaczynamy od znanego zbioru funkcji podstawowej, a mnożenie i dodawanie liczb go rozciąga i przesuwa.',
            level: 'Liceum: własności funkcji',
            more: [
                'Przykład: $3\\sin 2x+1$. Z $-1\\le\\sin 2x\\le 1$ po pomnożeniu przez 3 mamy $-3\\le 3\\sin 2x\\le 3$, a po dodaniu 1: $-2\\le f(x)\\le 4$. Zbiór wartości to $\\langle -2, 4\\rangle$.',
                'Mnożenie przez liczbę ujemną odwraca nierówności: z $-1\\le\\cos x\\le 1$ dostajemy $2\\ge -2\\cos x\\ge -2$.',
                'Parabola $ax^{2}+bx+c$: wartości zaczynają się albo kończą w $q$, drugiej współrzędnej wierzchołka. Dla $a>0$ to $\\langle q, +\\infty)$, dla $a<0$ to $(-\\infty, q\\rangle$.',
            ],
        },
        'kat-pomocniczy': {
            name: 'Metoda kąta pomocniczego',
            tex: 'a\\sin u+b\\cos u=\\sqrt{a^{2}+b^{2}}\\,\\sin(u+\\varphi)',
            why: 'Sumę $a\\sin u+b\\cos u$ tego samego kąta zwijamy do jednego sinusa o amplitudzie $R=\\sqrt{a^{2}+b^{2}}$. Dzięki temu od razu widać największą i najmniejszą wartość.',
            level: 'Liceum, zakres rozszerzony: trygonometria i zbiór wartości',
            more: [
                'Przykład: $\\sin x+\\cos x$ ma $a=1$, $b=1$, więc $R=\\sqrt{1^{2}+1^{2}}=\\sqrt{2}$. Zbiór wartości to $\\langle -\\sqrt{2}, \\sqrt{2}\\rangle$.',
                'Przykład: $3\\sin x-4\\cos x+1$ ma $R=\\sqrt{3^{2}+(-4)^{2}}=5$, więc $-5\\le 3\\sin x-4\\cos x\\le 5$, a po dodaniu 1 wychodzi $\\langle -4, 6\\rangle$.',
                'Skąd wzór: dzielimy i mnożymy przez $R$; liczby $\\frac{a}{R}$ i $\\frac{b}{R}$ mają sumę kwadratów 1, więc są cosinusem i sinusem pewnego kąta $\\varphi$.',
            ],
        },
        asymptoty: {
            name: 'Asymptoty funkcji wymiernej',
            tex: 'x=a:\\ Q(a)=0,\\ P(a)\\neq 0,\\qquad y=\\lim_{x\\to\\infty}f(x)',
            why: 'Asymptota to prosta, do której wykres przylega coraz bliżej. Pionowa stoi tam, gdzie mianownik się zeruje, a pozioma albo ukośna opisuje wykres dla bardzo dużych $x$.',
            level: 'Liceum rozszerzenie i studia: badanie funkcji',
            more: [
                'Pozioma: gdy stopień licznika jest mniejszy, $y=0$. Gdy stopnie są równe, $y$ to iloraz liczb przy najwyższych potęgach, np. $\\frac{2x+1}{x-3}$ daje $y=2$.',
                'Ukośna: gdy licznik ma stopień o jeden większy, dzielimy wielomiany. Dla $\\frac{x^{2}+1}{x-1}$ wychodzi $x+1$ i reszta 2, więc asymptota to $y=x+1$.',
                'Gdy licznik też jest zerem w tym samym miejscu, czynnik się skraca i zostaje dziura w wykresie, a nie asymptota, np. $\\frac{x^{2}-1}{x-1}$ w $x=1$.',
            ],
        },
        'monotonicznosc-pochodna': {
            name: 'Monotoniczność i ekstrema z pochodnej',
            tex: "f'(x)>0\\Rightarrow f\\ \\text{rośnie},\\qquad f'(x)<0\\Rightarrow f\\ \\text{maleje}",
            why: 'Pochodna to nachylenie wykresu. Gdzie jest dodatnia, wykres idzie w górę, a gdzie ujemna, w dół. Ekstremum jest tam, gdzie pochodna zmienia znak.',
            level: 'Liceum, zakres rozszerzony: pochodna',
            more: [
                "Przykład: $f(x)=x^{3}-3x$, $f'(x)=3x^{2}-3$, zera $-1$ i $1$. Pochodna jest dodatnia poza $\\langle -1, 1\\rangle$, więc tam $f$ rośnie, a w środku maleje.",
                "Zero pochodnej to nie zawsze ekstremum. Dla $x^{3}$ mamy $f'(0)=0$, ale pochodna z obu stron jest dodatnia i funkcja cały czas rośnie.",
                'Z plusa na minus to maksimum (szczyt), z minusa na plus to minimum (dołek).',
            ],
        },
        'parzystosc-funkcji': {
            name: 'Funkcja parzysta i nieparzysta',
            tex: 'f(-x)=f(x)\\ \\text{parzysta},\\qquad f(-x)=-f(x)\\ \\text{nieparzysta}',
            why: 'Wstawiamy $-x$ zamiast $x$ i porównujemy z wzorem funkcji. Wykres funkcji parzystej jest symetryczny względem osi $y$, a nieparzystej względem początku układu.',
            level: 'Liceum, zakres rozszerzony: własności funkcji',
            more: [
                'Parzyste potęgi gubią minus: $(-x)^{2}=x^{2}$, a nieparzyste go zostawiają: $(-x)^{3}=-x^{3}$. Dlatego $x^{4}-2x^{2}$ jest parzysta, a $x^{3}-x$ nieparzysta.',
                'Cosinus jest parzysty: $\\cos(-x)=\\cos x$. Sinus i tangens są nieparzyste: $\\sin(-x)=-\\sin x$.',
                'Żeby pokazać, że funkcja nie jest ani taka, ani taka, wystarczy jedna liczba. Dla $x^{2}+x$: $f(1)=2$, $f(-1)=0$, a $0$ to ani $2$, ani $-2$.',
            ],
        },
        'zlozenie-funkcji': {
            name: 'Złożenie funkcji',
            tex: '(f\\circ g)(x)=f\\left(g(x)\\right)',
            why: 'Najpierw liczymy $g(x)$, a wynik wstawiamy do $f$. We wzorze $f$ każdy $x$ zastępujemy całym wyrażeniem $g(x)$ w nawiasie.',
            level: 'Liceum, zakres rozszerzony: funkcje',
            more: [
                'Przykład: $f(x)=x^{2}$, $g(x)=2x-1$. Wtedy $f(g(x))=(2x-1)^{2}=4x^{2}-4x+1$.',
                'Kolejność ma znaczenie: $g(f(x))=2x^{2}-1$, a to inna funkcja niż $f(g(x))$.',
            ],
        },
        'funkcja-odwrotna': {
            name: 'Funkcja odwrotna',
            tex: 'y=f(x)\\ \\Rightarrow\\ x=f^{-1}(y)',
            why: 'Funkcja odwrotna cofa działanie $f$: z wyniku odzyskuje liczbę, od której zaczęliśmy. Zapisujemy $y=f(x)$, wyznaczamy $x$ i na końcu zamieniamy nazwy liter.',
            level: 'Liceum, zakres rozszerzony: funkcje',
            more: [
                'Przykład: $f(x)=2x+3$. Z $y=2x+3$ mamy $x=\\frac{y-3}{2}$, więc $f^{-1}(x)=\\frac{x-3}{2}$. Sprawdzenie: $f\\left(f^{-1}(5)\\right)=f(1)=5$.',
                'Odwrotną ma tylko funkcja różnowartościowa, czyli taka, która każdy wynik daje raz. Funkcja $x^{2}$ daje $4$ dla $2$ i dla $-2$, więc na całej osi odwrotnej nie ma.',
                'Wykres funkcji odwrotnej to wykres $f$ odbity względem prostej $y=x$.',
            ],
        },
        'suma-arcusow': {
            name: 'Suma arcusów',
            tex: '\\arcsin x+\\arccos x=\\frac{\\pi}{2},\\qquad \\operatorname{arctg} x+\\operatorname{arcctg} x=\\frac{\\pi}{2}',
            why: 'Kąt, którego sinus to $x$, i kąt, którego cosinus to $x$, razem dają kąt prosty, bo $\\sin\\alpha=\\cos\\left(\\frac{\\pi}{2}-\\alpha\\right)$.',
            level: 'Studia, analiza: funkcje cyklometryczne (wykład)',
            more: [
                'Przykład: $\\arcsin\\frac{1}{2}=\\frac{\\pi}{6}$ i $\\arccos\\frac{1}{2}=\\frac{\\pi}{3}$, a $\\frac{\\pi}{6}+\\frac{\\pi}{3}=\\frac{\\pi}{2}$.',
                'Pierwsza równość działa dla $x$ od $-1$ do $1$, bo tylko tam istnieją $\\arcsin$ i $\\arccos$. Druga dla każdej liczby.',
            ],
        },
        roznowartosciowosc: {
            name: 'Funkcja różnowartościowa',
            tex: 'f(x_{1})=f(x_{2})\\ \\Rightarrow\\ x_{1}=x_{2}',
            why: 'Funkcja jest różnowartościowa, gdy każdy wynik daje tylko raz. Zakładam, że dwa argumenty dają ten sam wynik, i sprawdzam, czy muszą być równe.',
            level: 'Studia, analiza: funkcje (wykład)',
            more: [
                'Przykład: $f(x)=\\frac{x}{x^{2}+1}$. Z $f(x_{1})=f(x_{2})$ wychodzi $(x_{1}-x_{2})(1-x_{1}x_{2})=0$. Drugi czynnik jest zerem np. dla $x_{1}=\\frac{1}{2}$, $x_{2}=2$, i rzeczywiście $f(\\tfrac{1}{2})=f(2)=\\frac{2}{5}$.',
                'Funkcja ściśle rosnąca albo ściśle malejąca jest zawsze różnowartościowa, np. $2^{x}$, $\\ln x$, $x^{3}$.',
                'Tylko funkcja różnowartościowa ma funkcję odwrotną.',
            ],
        },
        'okres-funkcji': {
            name: 'Okres funkcji trygonometrycznej',
            tex: 'f(x)=\\sin(ax+b)\\;\\Rightarrow\\;T=\\frac{2\\pi}{|a|},\\qquad f(x)=\\operatorname{tg}(ax+b)\\;\\Rightarrow\\;T=\\frac{\\pi}{|a|}',
            why: 'Sinus i cosinus powtarzają się co $2\\pi$, tangens i cotangens co $\\pi$. Liczba przy $x$ przyspiesza albo spowalnia wykres, więc okres dzielimy przez nią.',
            level: 'Liceum, zakres rozszerzony: funkcje trygonometryczne',
            more: [
                'Przykład: $\\sin 2x$. Gdy $x$ rośnie o $\\pi$, kąt $2x$ rośnie o $2\\pi$, czyli o pełny okres sinusa. Dlatego $T=\\frac{2\\pi}{2}=\\pi$.',
                'Liczba dodana w nawiasie i liczba przed funkcją nie zmieniają okresu: $3\\sin(2x+1)-4$ też ma $T=\\pi$. Przesuwają i rozciągają wykres, ale nie zmieniają, co ile się powtarza.',
                'Suma funkcji o różnych okresach powtarza się dopiero wtedy, gdy powtórzą się wszystkie składniki naraz. Dlatego bierzemy najmniejszą wspólną wielokrotność okresów, np. dla $\\sin 2x+\\cos 3x$ okresy to $\\pi$ i $\\frac{2\\pi}{3}$, a najmniejsza liczba, która jest wielokrotnością obu, to $2\\pi=2\\cdot\\pi=3\\cdot\\frac{2\\pi}{3}$.',
            ],
        },
        'jedynka-trygonometryczna': {
            name: 'Jedynka trygonometryczna',
            tex: '\\sin^{2}x+\\cos^{2}x=1',
            why: 'Punkt na okręgu o promieniu 1 ma współrzędne $(\\cos x,\\;\\sin x)$. Z twierdzenia Pitagorasa suma kwadratów współrzędnych to kwadrat promienia, czyli 1.',
            level: 'Liceum, zakres podstawowy: trygonometria',
            more: [
                'Działa dla każdego kąta, ale tylko dla tego samego kąta w obu wyrazach: $\\sin^{2}2x+\\cos^{2}2x=1$, a $\\sin^{2}x+\\cos^{2}2x$ już nie.',
                'Po przeniesieniu wyrazu na drugą stronę: $1-\\cos^{2}x=\\sin^{2}x$ oraz $1-\\sin^{2}x=\\cos^{2}x$.',
            ],
        },
        'kat-potrojony': {
            name: 'Sinus i cosinus potrojonego kąta',
            tex: '\\sin 3x=3\\sin x-4\\sin^{3}x,\\qquad\\cos 3x=4\\cos^{3}x-3\\cos x',
            why: 'Funkcję kąta trzy razy większego zapisujemy przez tę samą funkcję kąta pojedynczego. Wtedy w wyrażeniu zostaje jedna funkcja jednego kąta.',
            level: 'Liceum, zakres rozszerzony: trygonometria',
            more: [
                'Przykład: $\\sin 3x-\\sin x=2\\sin x-4\\sin^{3}x=2\\sin x\\,(1-2\\sin^{2}x)=2\\cos 2x\\sin x$.',
                'Skąd wzór: $\\sin 3x=\\sin(2x+x)=\\sin 2x\\cos x+\\cos 2x\\sin x$, potem wzory na kąt podwojony i jedynka trygonometryczna.',
            ],
        },
        'cos-podwojony': {
            name: 'Cosinus podwojonego kąta',
            tex: '\\cos 2x=1-2\\sin^{2}x=2\\cos^{2}x-1',
            why: 'Cosinus kąta dwa razy większego zapisujemy przez kwadrat sinusa albo cosinusa kąta pojedynczego. W drugą stronę wzór zwija taki nawias w jedną funkcję.',
            level: 'Liceum, zakres rozszerzony: trygonometria',
            more: [
                'Trzecia postać: $\\cos 2x=\\cos^{2}x-\\sin^{2}x$.',
                'Skąd wzór: $\\cos(x+x)=\\cos^{2}x-\\sin^{2}x$, a z jedynki trygonometrycznej $\\cos^{2}x=1-\\sin^{2}x$.',
            ],
        },
        'sin-podwojony': {
            name: 'Sinus podwojonego kąta',
            tex: '\\sin 2x=2\\sin x\\cos x',
            why: 'Sinus kąta dwa razy większego zapisujemy przez sinus i cosinus kąta pojedynczego. Wtedy w liczniku i mianowniku stoją te same funkcje i można skracać.',
            level: 'Liceum, zakres rozszerzony: trygonometria',
            more: [
                'Wzór wynika ze wzoru na sinus sumy: $\\sin(x+x)=\\sin x\\cos x+\\cos x\\sin x=2\\sin x\\cos x$.',
                'Uwaga: $\\sin 2x$ to nie $2\\sin x$. Dla $x=\\frac{\\pi}{2}$ jest $\\sin\\pi=0$, a $2\\sin\\frac{\\pi}{2}=2$.',
            ],
        },
        okresowosc: {
            name: 'Okresowość: wszystkie rozwiązania równania trygonometrycznego',
            tex: '\\sin(x+2\\pi)=\\sin x,\\quad\\operatorname{tg}(x+\\pi)=\\operatorname{tg}x',
            why: 'Sinus i cosinus powtarzają wartości co $2\\pi$, a tangens co $\\pi$. Dlatego równanie trygonometryczne ma nieskończenie wiele rozwiązań i zapisujemy je z $k\\in\\mathbb{Z}$.',
            level: 'Liceum, zakres podstawowy: trygonometria; równania: rozszerzenie',
            more: [
                'Przykład: $\\operatorname{tg}x=1$. Jeden kąt znamy z tablicy: $\\frac{\\pi}{4}$. Tangens powtarza się co $\\pi$, więc wszystkie rozwiązania to $x=\\frac{\\pi}{4}+k\\pi$, gdzie $k$ to dowolna liczba całkowita.',
                'Sprawdzenie dla $k=1$: $\\frac{\\pi}{4}+\\pi=\\frac{5\\pi}{4}$, a $\\operatorname{tg}\\frac{5\\pi}{4}=1$.',
                'Przy sinusie są zwykle dwie serie, bo każdą wartość między $-1$ a $1$ (bez nich) sinus przyjmuje w jednym okresie dwa razy. Dla $\\sin x=\\frac{1}{2}$ to $x=\\frac{\\pi}{6}+2k\\pi$ albo $x=\\frac{5\\pi}{6}+2k\\pi$, bo $\\sin\\frac{5\\pi}{6}=\\sin\\left(\\pi-\\frac{\\pi}{6}\\right)=\\frac{1}{2}$. Na okręgu jednostkowym kąty $x$ i $\\pi-x$ leżą symetrycznie względem osi pionowej, więc mają tę samą wysokość, czyli ten sam sinus.',
            ],
        },
        'procent-z-liczby': {
            name: 'Procent z liczby',
            tex: 'p\\%\\text{ z }B=\\frac{p}{100}\\cdot B',
            why: 'Procent to setna część, więc $p$ procent to $\\frac{p}{100}$. Żeby policzyć procent z liczby, mnożymy ją przez ten ułamek.',
            level: 'Szkoła podstawowa i liceum: procenty',
            more: [
                'Przykład: 20% ze 150 to $\\frac{20}{100}\\cdot 150=30$.',
                'Odwrotne pytanie, ile procent stanowi 30 ze 120: dzielimy część przez całość i mnożymy przez 100, czyli $\\frac{30}{120}\\cdot 100=25$, więc 25%.',
                'Uwaga na słowo „z”: 20% ze 150 i 150% z 20 dają tę samą liczbę 30, bo mnożenie jest przemienne, ale opisują różne sytuacje.',
            ],
        },
        'zmiana-o-procent': {
            name: 'Zmiana o procent: podwyżka i obniżka',
            tex: 'B\\cdot\\left(1+\\frac{p}{100}\\right)\\quad\\text{i}\\quad B\\cdot\\left(1-\\frac{p}{100}\\right)',
            why: 'Podwyżka o $p$ procent to cała kwota plus $p$ procent z niej, więc mnożymy przez $1+\\frac{p}{100}$. Obniżka to mnożenie przez $1-\\frac{p}{100}$.',
            level: 'Szkoła podstawowa i liceum: procenty',
            more: [
                'Przykład: 150 zł podrożało o 20%. Mnożymy przez $1+\\frac{20}{100}=1{,}2$: $150\\cdot 1{,}2=180$, czyli 180 zł.',
                'Obniżka o 20% to mnożenie przez $0{,}8$: $150\\cdot 0{,}8=120$, czyli 120 zł.',
                'Podwyżka o 20%, a potem obniżka o 20% nie wraca do ceny wyjściowej: $150\\cdot 1{,}2\\cdot 0{,}8=144$, bo obniżka liczy się już od wyższej ceny.',
            ],
        },
        'e-skrocony': {
            name: 'Wzór skrócony dla symbolu 1^∞',
            tex: '\\lim f^{g}=e^{\\lim g\\cdot(f-1)}\\quad\\text{gdy } f\\to 1,\\ g\\to\\pm\\infty',
            why: 'Zamiast dorabiać jedynkę, od razu liczymy granicę wykładnika $g\\cdot(f-1)$. Wynik to $e$ podniesione do tej granicy.',
            level: 'Studia: analiza matematyczna, granice ciągów i funkcji',
            more: [
                'Skąd wzór: zapisujemy podstawę jako $f=1+(f-1)$ i, gdy $f\\ne 1$, oznaczamy $a=\\frac{1}{f-1}$, czyli $f=1+\\frac{1}{a}$. Wtedy $f^{g}=\\left[\\left(1+\\frac{1}{a}\\right)^{a}\\right]^{\\frac{g}{a}}$. Nawias kwadratowy dąży do $e$ (wzór na liczbę e), a wykładnik $\\frac{g}{a}$ to właśnie $g\\cdot(f-1)$.',
                'Przykład: $\\left(1+\\frac{2}{n}\\right)^{n}$. Tu $f-1=\\frac{2}{n}$, więc $g\\cdot(f-1)=n\\cdot\\frac{2}{n}=2$ i granica to $e^{2}$.',
                'To ten sam wynik co przy dorabianiu jedynki, tylko bez szukania $a_{n}$. Wzór przydaje się właśnie przy symbolu $1^{\\infty}$: podstawa dąży do 1, a wykładnik do nieskończoności. Przy innych granicach zwykle wystarczy podstawić liczby.',
            ],
        },
        'potega-przez-e': {
            name: 'Potęga zapisana przez e i logarytm',
            tex: 'a^{b}=e^{b\\ln a}\\quad(a>0)',
            why: 'Liczba $e$ podniesiona do $\\ln a$ daje $a$. Wykładnik $b$ schodzi przed logarytm jako mnożnik, więc potęgę ze zmiennym wykładnikiem zamieniamy na iloczyn w wykładniku $e$.',
            level: 'Studia: analiza matematyczna, granice i pochodne',
            more: [
                'Przykład: $2^{3}=e^{3\\ln 2}$, bo $e^{\\ln 2}=2$, a potęga potęgi mnoży wykładniki.',
                'Przy granicy $1^{\\infty}$ zamiast potęgi $f^{g}$ liczymy granicę iloczynu $g\\ln f$. Ten iloczyn jest typu $\\infty\\cdot 0$, więc da się go zamienić na ułamek $\\left[\\frac{0}{0}\\right]$.',
            ],
        },
        'iloraz-poteg': {
            name: 'Dzielenie potęg o tej samej podstawie',
            tex: '\\frac{a^{m}}{a^{k}}=a^{m-k}',
            why: 'Przy dzieleniu potęg o tej samej podstawie wykładniki odejmujemy.',
            level: 'Szkoła podstawowa i liceum: potęgi',
            more: ['Przykład: $\\frac{2^{5}}{2^{3}}=2^{2}=4$.'],
        },
        'wzory-viete': {
            name: 'Wzory Viète\'a: suma i iloczyn rozwiązań',
            tex: 'x_{1}+x_{2}=-\\frac{b}{a},\\quad x_{1}\\cdot x_{2}=\\frac{c}{a}',
            why: 'Gdy rozwiązania są całkowite, można je odgadnąć bez delty: to dwie liczby o znanej sumie i znanym iloczynie.',
            level: 'Liceum, zakres rozszerzony: funkcja kwadratowa',
            more: [
                'Skąd wzór: z postaci iloczynowej. Dla $a=1$ mamy $(x-x_{1})(x-x_{2})=x^{2}-(x_{1}+x_{2})x+x_{1}x_{2}$. Porównujemy z $x^{2}+bx+c$: przy $x$ stoi $-(x_{1}+x_{2})$, czyli $b=-(x_{1}+x_{2})$, a po zmianie znaku $x_{1}+x_{2}=-b$. Wyraz wolny $x_{1}x_{2}$ to $c$. Gdy $a\\ne 1$, dzielimy całe równanie przez $a$ i dostajemy $x^{2}+\\frac{b}{a}x+\\frac{c}{a}=0$, stąd we wzorze dzielenie przez $a$.',
                'Przykład: $x^{2}-5x+6=0$. Szukamy liczb o sumie 5 i iloczynie 6. To 2 i 3, bo $2+3=5$ i $2\\cdot 3=6$, więc rozwiązania to $x=2$ i $x=3$.',
                'Jak szukać: zaczynamy od iloczynu, bo par dzielników jest mało. Przy iloczynie ujemnym liczby mają różne znaki, przy dodatnim ten sam znak co suma.',
                'Gdy liczb nie da się łatwo odgadnąć (np. rozwiązania są niewymierne), wracamy do delty, która działa zawsze.',
                'Skąd nazwa: od François Viète\'a, francuskiego matematyka z XVI wieku, który jako jeden z pierwszych zapisywał równania literami zamiast słowami.',
            ],
        },
        'schemat-hornera': {
            name: 'Schemat Hornera',
            tex: 'W(x)=(x-r)\\cdot Q(x)+W(r)',
            why: 'To dzielenie wielomianu przez $(x-r)$ samymi mnożeniami i dodawaniami. Ostatnia liczba to reszta, a pozostałe to współczynniki wyniku.',
            level: 'Liceum, zakres rozszerzony: wielomiany',
            more: [
                'Jak liczyć: w górnym wierszu piszemy współczynniki wielomianu, a po lewej $r$. Pierwszy współczynnik spisujemy w dół. Potem w kółko: liczbę z dołu mnożymy przez $r$, wynik wpisujemy po skosie pod następny współczynnik i dodajemy w pionie.',
                'Przykład: $x^{3}-6x^{2}+11x-6$ przez $(x-1)$. Spisujemy 1. Dalej $1\\cdot 1=1$ i $-6+1=-5$, potem $-5\\cdot 1=-5$ i $11+(-5)=6$, na końcu $6\\cdot 1=6$ i $-6+6=0$. Wynik ma stopień o jeden niższy, więc dolne liczby bez ostatniej (1, −5, 6) to współczynniki przy $x^{2}$, $x$ i wyraz wolny, czyli $x^{2}-5x+6$. Ostatnia liczba, 0, to reszta.',
                'Skąd to działa: to zwykłe dzielenie pisemne wielomianów, w którym zostawiamy same współczynniki i nie przepisujemy liter. Dlaczego reszta to $W(r)$: wstawiamy $x=r$ do $W(x)=(x-r)\\cdot Q(x)+R$. Nawias $(r-r)$ daje 0, więc zostaje $W(r)=R$. Dlatego zero na końcu potwierdza, że $r$ jest pierwiastkiem.',
                'Skąd nazwa: od Williama George\'a Hornera, angielskiego matematyka, który opisał ten sposób w 1819 roku. Wcześniej, w 1804 roku, opisał go Paolo Ruffini, a w Chinach znał go już w XIII wieku Qin Jiushao.',
            ],
        },
        'odwracanie-znaku': {
            name: 'Dzielenie nierówności przez liczbę ujemną',
            tex: '-2x\\ge 6\\;\\Rightarrow\\;x\\le\\frac{6}{-2}',
            why: 'Mnożenie albo dzielenie obu stron nierówności przez liczbę ujemną odwraca jej znak. Przy liczbie dodatniej znak zostaje.',
            level: 'Liceum, zakres podstawowy: nierówności liniowe',
            more: [
                'Dlaczego: $2<3$ jest prawdą, ale po pomnożeniu obu stron przez $-1$ wychodzi $-2$ i $-3$, a $-2$ jest większe od $-3$. Kolejność na osi się odwraca, więc i znak musi się odwrócić.',
                'Przykład: $5-2x\\ge 11$. Odejmujemy 5 od obu stron: $-2x\\ge 6$. Dzielimy przez $-2$ i odwracamy znak: $x\\le -3$.',
                'Sprawdzenie dwiema liczbami: $x=-4$ daje $5-2\\cdot(-4)=13$, a $13\\ge 11$ (pasuje), za to $x=0$ daje $5\\ge 11$ (nie pasuje). Zgadza się to z $x\\le -3$.',
                'Typowy błąd: dzielimy przez $-2$ i zostawiamy $\\ge$. Wtedy wychodzi $x\\ge -3$, czyli prawie same złe liczby, np. $x=0$, dla którego nierówność jest fałszywa.',
            ],
        },
        'czesc-wspolna': {
            name: 'Układ nierówności: część wspólna zbiorów',
            tex: 'A\\cap B=\\{x:\\ x\\in A\\ \\text{i}\\ x\\in B\\}',
            why: 'Liczba rozwiązuje układ tylko wtedy, gdy spełnia wszystkie nierówności naraz. Rozwiązuję każdą osobno, a odpowiedzią jest to, co leży we wszystkich zbiorach jednocześnie.',
            level: 'Liceum, zakres podstawowy: nierówności liniowe i kwadratowe',
            more: [
                'Przykład: $2x+1>3$ daje $x>1$, a $x-4<0$ daje $x<4$. Na osi zaznaczamy oba zbiory: $(1,+\\infty)$ i $(-\\infty,4)$. Wspólny kawałek to $(1,4)$.',
                'Końce przedziałów: część wspólna ma koniec domknięty tylko wtedy, gdy ten punkt należy do obu zbiorów, np. $\\langle 0,2\\rangle\\cap(0,5)=(0,2\\rangle$.',
                'Gdy zbiory się nie spotykają, np. $x>3$ i $x<1$, część wspólna jest pusta: $\\varnothing$, czyli układ nie ma rozwiązań.',
            ],
        },
        'rownanie-wymierne': {
            name: 'Równanie wymierne: mnożenie przez mianownik',
            tex: '\\frac{W(x)}{Q(x)}=c\\;\\Rightarrow\\;W(x)=c\\cdot Q(x),\\quad Q(x)\\ne 0',
            why: 'Mnożymy obie strony przez mianownik, żeby pozbyć się ułamka. Wolno to zrobić tylko tam, gdzie mianownik nie jest zerem, dlatego najpierw wyznaczamy dziedzinę.',
            level: 'Liceum, zakres rozszerzony: wyrażenia wymierne',
            more: [
                'Przykład: $\\frac{x+1}{x-2}=3$. Dziedzina: $x\\ne 2$. Mnożymy przez $x-2$: $x+1=3(x-2)$, czyli $x+1=3x-6$. Przenosimy: $7=2x$, więc $x=\\frac{7}{2}$.',
                'Na końcu sprawdzamy, czy wynik należy do dziedziny. Tu $\\frac{7}{2}\\ne 2$, więc wynik zostaje. Gdyby wyszło $x=2$, trzeba by go odrzucić, bo przez zero się nie dzieli.',
                'Sprawdzenie: $\\frac{\\frac{7}{2}+1}{\\frac{7}{2}-2}=\\frac{\\frac{9}{2}}{\\frac{3}{2}}=3$.',
            ],
        },
        'rownosc-poteg': {
            name: 'Równość potęg o tej samej podstawie',
            tex: 'a^{m}=a^{n}\\;\\Rightarrow\\;m=n\\quad(a>0,\\ a\\ne 1)',
            why: 'Gdy obie strony są potęgami tej samej podstawy, równe są też wykładniki. Dlatego najpierw zapisujemy obie strony przy wspólnej podstawie.',
            level: 'Liceum, zakres podstawowy: potęgi; równania wykładnicze: rozszerzenie',
            more: [
                'Przykład: $4^{x}=2^{x+3}$. Ponieważ $4=2^{2}$, lewa strona to $2^{2x}$. Mamy $2^{2x}=2^{x+3}$, więc $2x=x+3$ i $x=3$.',
                'Sprawdzenie: $4^{3}=64$ i $2^{3+3}=64$.',
                'Warunek $a\\ne 1$ jest ważny: $1^{2}=1^{5}$, a wykładniki są różne. Dla $a=1$ każda potęga daje 1, więc porównywanie wykładników nic nie mówi.',
            ],
        },
        'rownanie-z-pierwiastkiem': {
            name: 'Równanie z pierwiastkiem: podnoszenie do kwadratu',
            tex: '\\sqrt{A}=B\\;\\Rightarrow\\;A=B^{2},\\quad B\\ge 0',
            why: 'Podnosimy obie strony do kwadratu, żeby pozbyć się pierwiastka. Kwadrat może jednak dodać fałszywe rozwiązania, więc każde trzeba na końcu sprawdzić.',
            level: 'Liceum, zakres rozszerzony: równania',
            more: [
                'Skąd fałszywe rozwiązania: $2\\ne -2$, ale po podniesieniu do kwadratu obie strony dają 4. Kwadrat „zapomina” znak, więc z równania $A=B^{2}$ wychodzą też liczby, dla których $B$ jest ujemne.',
                'Przykład: $\\sqrt{x+3}=x-3$. Po podniesieniu do kwadratu $x+3=(x-3)^{2}$. Wymnażamy: $x+3=x^{2}-6x+9$, czyli $x^{2}-7x+6=0$, a stąd $(x-1)(x-6)=0$, więc $x=1$ albo $x=6$.',
                'Sprawdzenie: dla $x=6$ jest $\\sqrt{9}=3$ i $6-3=3$, zgadza się. Dla $x=1$ prawa strona to $1-3=-2$, a pierwiastek nie bywa ujemny, więc $x=1$ odrzucamy. To samo mówi warunek z wzoru: prawa strona $x-3$ musi być nieujemna, czyli $x\\ge 3$.',
            ],
        },
        'wspolny-mianownik': {
            name: 'Wspólny mianownik',
            tex: '\\frac{a}{b}\\pm\\frac{c}{d}=\\frac{a\\cdot k\\pm c\\cdot l}{m},\\quad m=b\\cdot k=d\\cdot l',
            why: 'Dodawać i odejmować można tylko ułamki o tym samym mianowniku. Bierzemy wspólny mianownik $m$, najlepiej NWW mianowników, i rozszerzamy oba ułamki: pierwszy przez $k$, drugi przez $l$.',
            level: 'Szkoła podstawowa: ułamki zwykłe',
            more: [
                'Przykład: $\\frac{3}{4}-\\frac{1}{6}$. Najmniejszy wspólny mianownik to 12, czyli NWW liczb 4 i 6. Rozszerzamy: $\\frac{3}{4}=\\frac{9}{12}$ i $\\frac{1}{6}=\\frac{2}{12}$.',
                'Prosty wzór z góry daje mianownik $4\\cdot 6=24$: $\\frac{18-4}{24}=\\frac{14}{24}=\\frac{7}{12}$. NWW daje ten sam wynik na mniejszych liczbach. Teraz z dwunastymi: odejmujemy same liczniki: $\\frac{9}{12}-\\frac{2}{12}=\\frac{7}{12}$. Mianownik zostaje, bo to wciąż te same dwunaste części.',
                'Typowy błąd: odejmowanie licznika od licznika i mianownika od mianownika. Wyszłoby $\\frac{3-1}{4-6}=-1$, a od $\\frac{3}{4}$ odejmujemy mniej niż $\\frac{3}{4}$, więc wynik nie może być ujemny.',
            ],
        },
        'mnozenie-ulamkow': {
            name: 'Mnożenie ułamków',
            tex: '\\frac{a}{b}\\cdot\\frac{c}{d}=\\frac{a\\cdot c}{b\\cdot d}',
            why: 'Ułamki mnożymy „licznik razy licznik, mianownik razy mianownik”. Wspólny mianownik nie jest tu potrzebny.',
            level: 'Szkoła podstawowa: ułamki zwykłe',
            more: [
                'Przykład: $\\frac{2}{3}\\cdot\\frac{9}{4}=\\frac{2\\cdot 9}{3\\cdot 4}=\\frac{18}{12}=\\frac{3}{2}$ (na końcu licznik i mianownik dzielimy przez 6).',
                'Dlaczego tak: $\\frac{2}{3}$ z $\\frac{9}{4}$ to dwie trzecie tej liczby. Dzielimy ją na 3 części (mianownik rośnie 3 razy) i bierzemy 2 takie części (licznik rośnie 2 razy).',
                'Można skracać przed mnożeniem: 9 i 3 dzielą się przez 3, a 2 i 4 przez 2. Zostaje $\\frac{1\\cdot 3}{1\\cdot 2}=\\frac{3}{2}$, ten sam wynik na mniejszych liczbach.',
            ],
        },
        'dzielenie-ulamkow': {
            name: 'Dzielenie ułamków',
            tex: '\\frac{a}{b}:\\frac{c}{d}=\\frac{a}{b}\\cdot\\frac{d}{c}',
            why: 'Dzielenie przez ułamek zamieniamy na mnożenie przez jego odwrotność, czyli ułamek z zamienionym licznikiem i mianownikiem.',
            level: 'Szkoła podstawowa: ułamki zwykłe',
            more: [
                'Przykład: $\\frac{3}{5}:\\frac{9}{10}=\\frac{3}{5}\\cdot\\frac{10}{9}=\\frac{30}{45}=\\frac{2}{3}$.',
                'Dlaczego odwrotność: podzielić $\\frac{3}{5}$ przez $\\frac{9}{10}$ to znaleźć liczbę, która razy $\\frac{9}{10}$ daje $\\frac{3}{5}$. Mnożenie przez $\\frac{10}{9}$ znosi mnożenie przez $\\frac{9}{10}$, bo $\\frac{9}{10}\\cdot\\frac{10}{9}=1$.',
                'Sprawdzenie: $\\frac{2}{3}\\cdot\\frac{9}{10}=\\frac{18}{30}=\\frac{3}{5}$, czyli wynik razy dzielnik daje dzielną.',
            ],
        },
        'nwd-nww': {
            name: 'NWD i NWW',
            tex: '\\operatorname{NWD}=\\text{iloczyn wspólnych czynników},\\quad\\operatorname{NWW}=\\text{iloczyn czynników w najwyższych potęgach}',
            why: 'NWD to największa liczba, która dzieli obie liczby, a NWW to najmniejsza liczba, którą obie dzielą. Obie odczytujemy z rozkładu na czynniki pierwsze.',
            level: 'Szkoła podstawowa i liceum: podzielność',
            more: [
                'Przykład: $12=2\\cdot 2\\cdot 3$ i $18=2\\cdot 3\\cdot 3$. Wspólne czynniki to 2 i 3, więc NWD to $2\\cdot 3=6$. Czynnik, który się powtarza, NWD bierze tyle razy, ile jest go w liczbie, gdzie występuje rzadziej.',
                'NWW bierze każdy czynnik tyle razy, ile razy występuje tam, gdzie jest go najwięcej: $2\\cdot 2\\cdot 3\\cdot 3=36$.',
                'Sprawdzenie wzorem z góry: $6\\cdot 36=216$ i $12\\cdot 18=216$.',
                'Do czego się przydają: NWD skraca ułamki: licznik i mianownik dzielimy przez 6, więc $\\frac{12}{18}=\\frac{2}{3}$, a NWW to najmniejszy wspólny mianownik przy dodawaniu ułamków.',
            ],
        },
        // ── podstawy równań (spec 2026-11-24-dymki-podstawy): hasła dla kroków z tabeli STEP_RULES ──
        'wyrazy-podobne': {
            name: 'Redukcja wyrazów podobnych',
            tex: 'ax+bx=(a+b)x',
            why: 'Wyrazy podobne mają tę samą część z literą, np. $3x$ i $-x$, albo są samymi liczbami. Zostawiamy literę, a liczby stojące przed nią sumujemy.',
            level: 'Szkoła podstawowa i liceum: wyrażenia algebraiczne',
            more: [
                'Przykład: $3x-x+4+6=2x+10$. Iksy dają $3x-x=2x$, a liczby $4+6=10$.',
                'Skąd wzór: $3x$ to $x+x+x$, a $2x$ to $x+x$. Razem jest pięć iksów, czyli $3x+2x=5x$. W ogólnym zapisie to $ax+bx=(a+b)x$: wyłączamy $x$ przed nawias.',
                'Uwaga: $x$ i $x^{2}$ nie są podobne. W $x^{2}+3x$ nic nie zredukujemy, bo to różne potęgi.',
                'Skąd nazwa: wyrazy są „podobne”, bo różnią się tylko liczbą z przodu. „Redukować” znaczy tu zmniejszać: z kilku wyrazów zostaje jeden.',
            ],
        },
        'opuszczanie-nawiasow': {
            name: 'Opuszczanie nawiasów',
            tex: 'a(b+c)=ab+ac,\\qquad -(b-c)=-b+c',
            why: 'Czynnik sprzed nawiasu trafia do każdego wyrazu w środku. Sam minus przed nawiasem działa jak $-1$: odwraca znak każdego wyrazu.',
            level: 'Szkoła podstawowa i liceum: wyrażenia algebraiczne',
            more: [
                'Przykład: $3(x-2)=3x-6$, bo $3\\cdot x=3x$ i $3\\cdot(-2)=-6$.',
                'Minus przed nawiasem: $2x+2-(x-3)=2x+2-x+3$. Liczba $-3$ w nawiasie zmieniła się na $+3$. Skąd to: minus to mnożenie przez $-1$, więc $-(b-c)=-1\\cdot b+(-1)\\cdot(-c)=-b+c$.',
                'Nawias razy nawias: każdy wyraz pierwszego mnożymy przez każdy wyraz drugiego, np. $(x+1)(x+3)=x^{2}+3x+x+3$.',
                'Kwadrat nawiasu to nawias razy ten sam nawias: $(a-b)^{2}=(a-b)(a-b)$, np. $(x-3)^{2}=x^{2}-3x-3x+9$.',
                'Skąd wzór: $3(x-2)$ to trzy razy ten sam nawias, czyli $(x-2)+(x-2)+(x-2)$. Zbieramy trzy iksy i trzy razy $-2$: wychodzi $3x-6$. Tak samo $a(b+c)$ to $a$ razy cała suma, więc każdy składnik bierzemy $a$ razy.',
                'Skąd nazwa: nawias „opuszczamy”, czyli przestajemy go pisać, bo po wymnożeniu nie jest już potrzebny.',
            ],
        },
        przenoszenie: {
            name: 'Przenoszenie wyrazu na drugą stronę',
            tex: 'a+b=c\\iff a=c-b',
            why: 'Wyraz, który przechodzi na drugą stronę równania albo nierówności, zmienia znak: plus na minus, minus na plus.',
            level: 'Szkoła podstawowa i liceum: równania liniowe',
            more: [
                'Przykład: w $4x+1=x+7$ przenosimy $x$ na lewo, a $1$ na prawo: $4x-x=7-1$, czyli $3x=6$.',
                'Skąd wzór: równanie jest jak waga w równowadze. Gdy od obu stron odejmiemy to samo, równowaga zostaje. Z $a+b=c$ po odjęciu $b$ od obu stron mamy $a+b-b=c-b$, czyli $a=c-b$. Wyraz $b$ zniknął z lewej i pojawił się po prawej z minusem. Przenoszenie to skrót tego odejmowania (albo dodawania).',
                'W nierówności działa to tak samo, a znak nierówności się nie zmienia, np. $5-2x\\ge 11$ daje $-2x\\ge 11-5$.',
                'Przenieść wszystko na lewą stronę to przenieść każdy wyraz z prawej. Po prawej zostaje $0$.',
                'Skąd nazwa: wyraz „przenosimy” z jednej strony znaku równości na drugą. Naprawdę dodajemy albo odejmujemy go po obu stronach.',
            ],
        },
        'obie-strony': {
            name: 'To samo działanie po obu stronach',
            tex: 'a=b\\iff a\\cdot c=b\\cdot c\\iff\\frac{a}{c}=\\frac{b}{c}\\quad(c\\neq 0)',
            why: 'Mnożenie albo dzielenie obu stron przez tę samą liczbę różną od zera, zmiana znaku obu stron i zamiana stron nie zmieniają rozwiązań równania. W nierówności liczba ujemna odwraca znak nierówności.',
            level: 'Szkoła podstawowa i liceum: równania liniowe',
            more: [
                'Przykład: z $3x=6$ po podzieleniu obu stron przez 3 mamy $x=2$. Przy $\\frac{2}{3}x=4$ mnożymy obie strony przez odwrotność, czyli $\\frac{3}{2}$, i mamy $x=6$.',
                'Zmiana znaku obu stron to mnożenie przez $-1$: z $-x=4$ dostajemy $x=-4$.',
                'Zamiana stron: $a=b$ znaczy to samo co $b=a$, więc $5=2x-7$ to to samo równanie co $2x-7=5$.',
                'W nierówności dzielenie przez liczbę dodatnią zostawia znak nierówności, a przez ujemną go odwraca (hasło o dzieleniu nierówności przez liczbę ujemną).',
                'Skąd wzór: znów waga w równowadze. Gdy obie szalki podwoimy albo zmniejszymy o połowę, dalej się równoważą. Zera nie wolno użyć: przez zero się nie dzieli, a po mnożeniu przez zero mamy $0=0$ dla każdej liczby i tracimy całe równanie.',
                'Skąd nazwa: działanie wykonujemy na „obu stronach” znaku równości, lewej i prawej.',
            ],
        },
        'pierwiastkowanie-obu-stron': {
            name: 'Pierwiastkowanie obu stron równania',
            tex: 'x^{2}=a\\iff x=\\sqrt{a}\\ \\text{lub}\\ x=-\\sqrt{a}\\quad(a\\ge 0)',
            why: 'Z $x^{2}=a$ wynika $x=\\sqrt{a}$ albo $x=-\\sqrt{a}$. Zapis $\\pm$ łączy oba rozwiązania w jeden.',
            level: 'Liceum: równania kwadratowe',
            more: [
                'Przykład: z $x^{2}=9$ mamy $x=3$ albo $x=-3$, bo $3^{2}=9$ i $(-3)^{2}=9$.',
                'Gdy $a<0$, rozwiązań nie ma, bo kwadrat nie bywa ujemny. Gdy $a=0$, jest jedno: $x=0$.',
                'Skąd wzór: $x^{2}=9$ to $x^{2}-9=0$, czyli $(x-3)(x+3)=0$ z różnicy kwadratów. Iloczyn jest zerem, gdy któryś nawias jest zerem, więc $x=3$ albo $x=-3$. Sam pierwiastek $\\sqrt{9}=3$ daje tylko liczbę dodatnią, dlatego ujemną trzeba dopisać.',
                'Skąd nazwa: z obu stron bierzemy pierwiastek kwadratowy. Łacińska nazwa pierwiastka, radix, znaczy „korzeń”.',
            ],
        },
        'iloczyn-rowny-zero': {
            name: 'Iloczyn równy zero',
            tex: 'a\\cdot b=0\\iff a=0\\ \\text{lub}\\ b=0',
            why: 'Gdy po lewej stoją pomnożone czynniki, a po prawej zero, każdy czynnik przyrównujemy do zera osobno. Z jednego trudnego równania robi się kilka prostych.',
            level: 'Liceum: równania kwadratowe i wielomianowe',
            more: [
                'Przykład: $x(x-3)=0$. Albo $x=0$, albo $x-3=0$, czyli $x=3$.',
                'Skąd wzór: jeśli $a$ nie jest zerem, dzielimy obie strony $a\\cdot b=0$ przez $a$ i zostaje $b=0$. Czyli gdy pierwszy czynnik nie jest zerem, zerem musi być drugi. Dwie liczby różne od zera zawsze dają iloczyn różny od zera.',
                'Uwaga: działa tylko dla zera. Z $(x-1)(x-2)=6$ nie wynika, że któryś nawias to 6, bo 6 można dostać z wielu iloczynów.',
                'Skąd nazwa: „przyrównać do zera” to napisać, że wyrażenie równa się zero.',
            ],
        },
        sprawdzenie: {
            name: 'Sprawdzenie rozwiązania',
            tex: 'L(x_{0})=P(x_{0})',
            why: 'Rachunek mógł mieć pomyłkę. Wynik podstawiamy do wyjściowego zapisu i porównujemy lewą stronę z prawą; mają wyjść równe.',
            level: 'Szkoła podstawowa i liceum: równania',
            more: [
                'Przykład: $5=2x-7$ daje $x=6$. Lewa strona to $5$, a prawa $2\\cdot 6-7=5$. Wyszło to samo, więc $x=6$ jest dobre.',
                'W układzie równań wstawiamy obie liczby do każdego równania, np. $x=3$ i $y=2$ do $x+y=5$: $3+2=5$.',
                'Sprawdzenie wyłapuje fałszywe rozwiązania, które pojawiają się po podnoszeniu do kwadratu albo po mnożeniu przez wyrażenie z $x$.',
                'Skąd wzór: rozwiązanie równania to z definicji liczba, dla której obie strony są równe. Sprawdzenie robi dokładnie to, co mówi definicja.',
                'Skąd nazwa: L i P to skróty od „lewa strona” i „prawa strona”.',
            ],
        },
        'wspolczynniki-trojmianu': {
            name: 'Współczynniki trójmianu kwadratowego',
            tex: 'ax^{2}+bx+c,\\quad a\\neq 0',
            why: '$a$ to liczba przy $x^{2}$, $b$ przy $x$, a $c$ to wyraz wolny, czyli sama liczba. Każdą bierzemy razem z jej znakiem.',
            level: 'Liceum: funkcja kwadratowa',
            more: [
                'Przykład: w $x^{2}-5x+6$ jest $a=1$, $b=-5$ i $c=6$. Przy $x^{2}$ nie widać liczby, bo $1\\cdot x^{2}$ piszemy krótko jako $x^{2}$.',
                'Gdy wyrazu brak, jego współczynnik to 0: w $x^{2}-9$ jest $b=0$.',
                'Najpierw porządkujemy: wszystko na jedną stronę, od najwyższej potęgi. W $-x^{2}+7x-6=0$ jest $a=-1$, $b=7$ i $c=-6$.',
                'Skąd wzór: każdy trójmian kwadratowy składa się z $x^{2}$, z $x$ i z liczby, a przy każdym stoi jakaś liczba. Litery $a$, $b$, $c$ to tylko nazwy tych liczb, dzięki którym wzory na deltę i rozwiązania działają dla każdego równania.',
                'Skąd nazwa: „trójmian”, bo składa się z trzech jednomianów, a „wyraz wolny”, bo stoi bez $x$. „Współczynnik” to liczba stojąca przy potędze $x$: współtworzy z nią wyraz, bo jest z nią pomnożona, np. w $-5x$ współczynnik to $-5$.',
            ],
        },
        dziedzina: {
            name: 'Dziedzina równania',
            tex: '\\frac{1}{w}:\\ w\\neq 0,\\qquad\\sqrt{w}:\\ w\\ge 0,\\qquad\\log_{a}w:\\ w>0',
            why: 'Dziedzina to liczby, które w ogóle można wstawić do zadania. Wyznaczamy ją na początku, a rozwiązanie spoza niej na końcu odrzucamy.',
            level: 'Liceum: równania wymierne, z pierwiastkiem i logarytmiczne',
            more: [
                'Ułamek: mianownik nie może być zerem. W $\\frac{1}{x}=2$ wykluczamy $x=0$, więc $D=\\mathbb{R}\\setminus\\{0\\}$.',
                'Pierwiastek kwadratowy: liczba pod nim nie może być ujemna. W $\\sqrt{x+3}$ żądamy $x+3\\ge 0$, czyli $x\\ge -3$. Gdy pierwiastek równa się wyrażeniu z $x$, jak w $\\sqrt{x+3}=x-3$, to prawa strona też nie może być ujemna: $x-3\\ge 0$, bo pierwiastek kwadratowy nigdy nie jest ujemny.',
                'Logarytm: liczba pod nim musi być dodatnia. W $\\log_{3}(2x-1)$ żądamy $2x-1>0$, czyli $x>\\frac{1}{2}$.',
                'Na końcu sprawdzamy, czy rozwiązanie należy do dziedziny. Liczbę spoza niej odrzucamy, nawet jeśli wyszła z rachunku. Przy skracaniu ułamka zastrzeżenie zostaje: $\\frac{x^{2}-1}{x-1}$ to $x+1$ tylko dla $x\\neq 1$.',
                'Skąd wzór: każdy warunek bierze się z definicji. Dzielenie przez zero nie ma wyniku, bo żadna liczba razy 0 nie daje na przykład 2. Pierwiastek kwadratowy z $w$ to liczba nieujemna, której kwadrat daje $w$, a kwadrat nie bywa ujemny. Logarytm $\\log_{3}w$ to wykładnik, do którego podnosimy 3, żeby dostać $w$, a potęga liczby 3 jest zawsze dodatnia.',
                'Skąd nazwa: „dziedzina” to obszar, w którym coś obowiązuje. Tu to zbiór liczb, dla których zadanie ma sens. Oznaczamy ją literą $D$.',
            ],
        },
        'rownosc-logarytmow': {
            name: 'Równość logarytmów o tej samej podstawie',
            tex: '\\log_{a}u=\\log_{a}w\\iff u=w\\quad(u>0,\\ w>0)',
            why: 'Gdy po obu stronach stoi logarytm o jednej podstawie, przyrównujemy to, co jest pod logarytmami, i zostaje zwykłe równanie.',
            level: 'Liceum: logarytmy',
            more: [
                'Przykład: $\\log_{2}(x+3)=\\log_{2}(2x)$, więc $x+3=2x$, czyli $x=3$. Dziedzina: $x+3>0$ i $2x>0$, więc $x=3$ pasuje.',
                'Skąd wzór: z definicji logarytmu $a^{\\log_{a}u}=u$. Jeśli $\\log_{a}u$ i $\\log_{a}w$ to ta sama liczba, to podnosząc $a$ do tej liczby, dostajemy z jednej strony $u$, a z drugiej $w$. Czyli $u=w$.',
                'Dlatego najpierw dziedzina: pod logarytmem mogą stać tylko liczby dodatnie, a po przyrównaniu argumentów ten warunek znika z zapisu.',
                'Skąd nazwa: liczbę pod logarytmem nazywamy jego argumentem, stąd „porównuję argumenty logarytmów”.',
            ],
        },
        'ulamek-okresowy': {
            name: 'Ułamek okresowy na zwykły',
            tex: '0{,}(3)=\\frac{3}{9}=\\frac{1}{3}',
            why: 'Mnożymy liczbę przez 10, 100, … tak, żeby dwie liczby miały po przecinku ten sam okres. Po odjęciu okres znika i zostaje zwykłe równanie z $x$.',
            level: 'Szkoła podstawowa: ułamki',
            more: [
                'Przykład: $x=0{,}1(6)$. Wtedy $10x=1{,}(6)$ i $100x=16{,}(6)$. Odejmujemy: $90x=15$, więc $x=\\frac{15}{90}=\\frac{1}{6}$.',
                'Skrót: sam okres zaraz po przecinku daje ułamek z dziewiątkami, np. $0{,}(27)=\\frac{27}{99}=\\frac{3}{11}$.',
                'Każdy ułamek okresowy to liczba wymierna, czyli da się go zapisać jako ułamek zwykły.',
            ],
        },
        'liczby-rzymskie': {
            name: 'Liczby rzymskie',
            tex: 'I=1,\\ V=5,\\ X=10,\\ L=50,\\ C=100,\\ D=500,\\ M=1000',
            why: 'Wartości znaków dodajemy od lewej. Gdy mniejszy znak stoi przed większym, odejmujemy go: $IV=4$, $IX=9$, $XL=40$, $XC=90$, $CD=400$, $CM=900$.',
            level: 'Szkoła podstawowa: system rzymski',
            more: [
                'Ten sam znak piszemy najwyżej trzy razy z rzędu: $4$ to $IV$, a nie $IIII$.',
                'Przykład: $2024=1000+1000+10+10+4$, czyli $MMXXIV$.',
                'Zapisem rzymskim da się podać liczby od 1 do 3999.',
            ],
        },
        'prosta-dwa-punkty': {
            name: 'Prosta przez dwa punkty',
            tex: 'a=\\frac{y_{2}-y_{1}}{x_{2}-x_{1}},\\qquad b=y_{1}-a\\,x_{1}',
            why: 'Prosta $y=ax+b$ rośnie o $a$ na każdą jednostkę w prawo, więc $a$ to przyrost $y$ podzielony przez przyrost $x$. Potem $b$ odczytujemy, wstawiając jeden z punktów.',
            level: 'Liceum, zakres podstawowy: funkcja liniowa',
            more: [
                'Gdy oba punkty mają ten sam $x$, prosta jest pionowa: $x=x_{1}$. Nie jest wtedy wykresem funkcji.',
                'Sprawdzenie: drugi punkt też musi spełniać równanie prostej.',
            ],
        },
        'odleglosc-punktow': {
            name: 'Długość odcinka',
            tex: '|AB|=\\sqrt{(x_{2}-x_{1})^{2}+(y_{2}-y_{1})^{2}}',
            why: 'Różnice współrzędnych to przyprostokątne trójkąta prostokątnego, a odcinek $AB$ to jego przeciwprostokątna. Liczymy ją z twierdzenia Pitagorasa.',
            level: 'Liceum, zakres podstawowy: geometria analityczna',
            more: [
                'Znak różnicy nie ma znaczenia, bo i tak podnosimy ją do kwadratu.',
                'Przykład: dla $A=(1,2)$ i $B=(4,6)$ mamy $\\sqrt{3^{2}+4^{2}}=\\sqrt{25}=5$.',
            ],
        },
        'srodek-odcinka': {
            name: 'Środek odcinka',
            tex: 'S=\\left(\\frac{x_{1}+x_{2}}{2},\\ \\frac{y_{1}+y_{2}}{2}\\right)',
            why: 'Środek leży w połowie drogi, więc każda jego współrzędna to średnia współrzędnych końców.',
            level: 'Liceum, zakres podstawowy: geometria analityczna',
            more: ['Przykład: dla $A=(1,2)$ i $B=(3,4)$ środek to $S=(2,3)$.'],
        },
        'dzielniki-liczby': {
            name: 'Dzielniki liczby',
            tex: '36=1\\cdot 36=2\\cdot 18=3\\cdot 12=4\\cdot 9=6\\cdot 6',
            why: 'Dzielniki chodzą parami: gdy $d$ dzieli $n$, to $\\frac{n}{d}$ też. Wystarczy sprawdzać liczby do $\\sqrt{n}$, a drugą liczbę z pary dostajemy z dzielenia.',
            level: 'Szkoła podstawowa: podzielność',
            more: ['Gdy $n$ jest kwadratem, środkowa para ma dwa razy tę samą liczbę ($6\\cdot 6=36$) i liczymy ją raz.'],
        },
        'liczba-pierwsza': {
            name: 'Liczba pierwsza',
            tex: 'p>1\\ \\text{ma tylko dzielniki}\\ 1\\ \\text{i}\\ p',
            why: 'Jeśli $n$ ma dzielnik większy od $\\sqrt{n}$, to ma też drugi, mniejszy od $\\sqrt{n}$. Dlatego sprawdzamy dzielenie tylko do $\\sqrt{n}$.',
            level: 'Szkoła podstawowa: podzielność',
            more: ['Liczba 1 nie jest pierwsza, bo ma tylko jeden dzielnik.', 'Przykład: $91=7\\cdot 13$, więc 91 nie jest pierwsza, choć na pierwszy rzut oka tak wygląda.'],
        },
        'log-iloczynu': {
            name: 'Logarytm iloczynu',
            tex: '\\log_{a}x+\\log_{a}y=\\log_{a}(x\\cdot y)',
            why: 'Logarytm mówi, do jakiej potęgi podnieść podstawę. Przy mnożeniu potęg wykładniki się dodają, więc suma logarytmów to logarytm iloczynu.',
            level: 'Liceum, zakres podstawowy: logarytmy',
            more: [
                'Działa tylko przy tej samej podstawie i dodatnich liczbach pod logarytmami. Dlatego dziedzinę wyznaczamy na początku, a wyniki sprawdzamy na końcu.',
                'Przykład: $\\log x+\\log(x-3)=\\log\\big(x(x-3)\\big)$.',
            ],
        },
        'potega-dodatnia': {
            name: 'Potęga liczby dodatniej',
            tex: 'a^{x}>0\\quad\\text{dla}\\ a>0',
            why: 'Liczba dodatnia podniesiona do dowolnej potęgi, także ujemnej czy ułamkowej, zostaje dodatnia. Dlatego $a^{x}$ nigdy nie jest równe zeru ani liczbie ujemnej.',
            level: 'Liceum, zakres podstawowy: funkcja wykładnicza',
            more: ['Wykres $y=a^{x}$ leży cały nad osią $x$.'],
        },
        bernoulli: {
            name: 'Schemat Bernoulliego',
            tex: 'P(k)=\\binom{n}{k}\\,p^{k}\\,q^{\\,n-k},\\qquad q=1-p',
            why: 'Powtarzamy to samo doświadczenie $n$ razy, a sukces za każdym razem ma szansę $p$. Każdy układ $k$ sukcesów ma prawdopodobieństwo $p^{k}q^{n-k}$, a takich układów jest $\\binom{n}{k}$.',
            level: 'Liceum, zakres rozszerzony: prawdopodobieństwo',
            more: [
                'Przykład: 5 rzutów monetą i dokładnie 2 orły: $\\binom{5}{2}\\cdot\\left(\\frac{1}{2}\\right)^{2}\\cdot\\left(\\frac{1}{2}\\right)^{3}=\\frac{10}{32}=\\frac{5}{16}$.',
                'Próby muszą być niezależne, a szansa sukcesu taka sama w każdej.',
            ],
        },
        'czynniki-pierwsze': {
            name: 'Rozkład liczby na czynniki pierwsze',
            tex: '84=2^{2}\\cdot 3\\cdot 7',
            why: 'Liczba pierwsza jest większa od 1 i bez reszty da się ją podzielić tylko przez 1 i przez nią samą. Każdą liczbę naturalną większą od 1 zapisujemy jako iloczyn takich liczb na jeden sposób (nie licząc kolejności).',
            level: 'Szkoła podstawowa: podzielność',
            more: [
                'Przykład: 84 dzielimy przez 2 i mamy 42, potem 42 przez 2 i mamy 21, 21 przez 3 i mamy 7, a 7 przez 7 i mamy 1. Dzielniki to 2, 2, 3 i 7, więc $84=2\\cdot 2\\cdot 3\\cdot 7=2^{2}\\cdot 3\\cdot 7$.',
                'Liczbę ujemną rozkładamy bez minusa, a minus dopisujemy na początku: $-84=-2^{2}\\cdot 3\\cdot 7$.',
                'Skąd wzór: dzielimy przez najmniejszą liczbę pierwszą, która dzieli to, co zostało, aż dojdziemy do 1. Każdy iloraz jest mniejszy od poprzedniego, więc rachunek się kończy, a wszystkie dzielniki pomnożone razem dają z powrotem wyjściową liczbę.',
                'Do czego się przydaje: z rozkładu odczytujemy NWD i NWW, a ułamki skraca się łatwiej.',
                'Skąd nazwa: „czynnik” to liczba, którą mnożymy w iloczynie. „Liczba pierwsza” to tłumaczenie łacińskiego numerus primus.',
            ],
        },
        'skladanie-rozkladu': {
            name: 'Rozkład wielomianu na czynniki',
            tex: 'x^{4}-1=(x-1)(x+1)(x^{2}+1)',
            why: 'Każdy rozłożony nawias zastępujemy jego rozkładem. Czynnik kwadratowy zostaje w całości, gdy nie ma miejsc zerowych ($\\Delta<0$) albo ma tylko niewymierne i dalszy rozkład nie jest w zadaniu potrzebny.',
            level: 'Liceum, zakres rozszerzony: wielomiany',
            more: [
                'Przykład: $x^{6}-64=(x^{3}-8)(x^{3}+8)$. Potem $x^{3}-8=(x-2)(x^{2}+2x+4)$ i $x^{3}+8=(x+2)(x^{2}-2x+4)$. Składamy: $x^{6}-64=(x-2)(x+2)(x^{2}-2x+4)(x^{2}+2x+4)$.',
                'Nawias $x^{2}+2x+4$ ma deltę $4-16=-12$, czyli ujemną, więc nie ma miejsc zerowych i zostaje w iloczynie.',
                'Przykład z granicy: $2x^{4}+4x^{3}-3x^{2}-10x-5=(x+1)^{2}(2x^{2}-5)$. Nawias $2x^{2}-5$ ma deltę $0+40=40$, więc miejsca zerowe ma, ale niewymierne ($\\pm\\sqrt{2{,}5}$). Po skróceniu $(x+1)^{2}$ nie jest już potrzebny, więc zostaje w całości.',
                'Skąd wzór: każdy krok rozkładu zamienia jeden nawias na iloczyn, który jest mu równy. Wstawienie równego w miejsce równego nie zmienia wartości, więc na końcu cały iloczyn równa się wyjściowemu wielomianowi. Sprawdzamy, wymnażając.',
                'Skąd nazwa: „czynniki” to wyrażenia, które mnożymy, a „rozkład na czynniki” to zapis wielomianu jako iloczynu.',
            ],
        },
        // ── podstawy granic (spec 2026-11-24-dymki-podstawy, zadanie 4) ──
        'granica-najwyzsza-potega': {
            name: 'Wyłączenie najwyższej potęgi w granicy',
            tex: '\\frac{a\\,n^{k}+\\ldots}{b\\,n^{k}+\\ldots}=\\frac{n^{k}\\left(a+\\ldots\\right)}{n^{k}\\left(b+\\ldots\\right)}=\\frac{a+\\ldots}{b+\\ldots}',
            why: 'Przy zmiennej rosnącej bez końca o wyniku decyduje wyraz, który rośnie najszybciej. Wyciągamy go przed nawias z góry i z dołu ułamka, skracamy, a reszta ma postać $\\frac{c}{n}$ i dąży do 0.',
            level: 'Liceum (rozszerzenie) i studia: granice ciągów i funkcji',
            more: [
                'Przykład: $\\frac{2n+1}{6n+5}=\\frac{n\\left(2+\\frac{1}{n}\\right)}{n\\left(6+\\frac{5}{n}\\right)}=\\frac{2+\\frac{1}{n}}{6+\\frac{5}{n}}\\to\\frac{2}{6}=\\frac{1}{3}$.',
                'Przy pierwiastkach „najwyższa” znaczy „rosnąca najszybciej”. W $\\sqrt{n}+7$ wygrywa $\\sqrt{n}$: wyłączamy go i zostaje $1+\\frac{7}{\\sqrt{n}}$.',
                'Przy $x\\to-\\infty$ często wyłączamy $-x$ zamiast $x$, bo $-x$ jest dodatnie, a dla ujemnego $x$ pierwiastek kwadratowy z $x^{2}$ to właśnie $-x$.',
                'Co wychodzi na końcu: gdy wyższa potęga stoi w mianowniku, granica to 0. Gdy potęgi są równe, granica to iloraz współczynników, jak w przykładzie. Gdy wyższa stoi w liczniku, po skróceniu zostaje potęga zmiennej i granica to $+\\infty$ albo $-\\infty$: przy $n\\to\\infty$ znak daje iloraz współczynników przy najwyższych potęgach, dodatni daje $+\\infty$, ujemny $-\\infty$ (hasło o granicach podstawowych).',
                'Skąd wzór: ten sam czynnik w liczniku i mianowniku można skrócić, bo nie jest zerem. Wyłączenie potęgi to dzielenie każdego wyrazu przez nią: z $2n+1$ robi się $n\\left(2+\\frac{1}{n}\\right)$, bo $n\\cdot 2=2n$ i $n\\cdot\\frac{1}{n}=1$. Wartość się nie zmienia, zmienia się zapis, w którym widać, co dąży do 0.',
                'Skąd nazwa: „wyłączamy przed nawias” to wyciągnięcie wspólnego czynnika przed nawias. „Najwyższa potęga” to ta z największym wykładnikiem.',
            ],
        },
        'granice-podstawowe': {
            name: 'Granice podstawowe w nieskończoności',
            tex: '\\lim_{n\\to\\infty}\\frac{c}{n^{k}}=0,\\qquad\\lim_{n\\to\\infty}n^{k}=+\\infty\\quad(k>0)',
            why: 'Dzielenie stałej przez coraz większą wartość daje wyniki bliskie 0. Potęga zmiennej z dodatnim wykładnikiem nie ma górnej granicy.',
            level: 'Liceum (rozszerzenie) i studia: granice ciągów i funkcji',
            more: [
                'Przykład: $\\frac{5}{n}$, $\\frac{3}{n^{2}}$ i $\\frac{1}{\\sqrt{n}}$ dążą do 0. Dla $n=1000$ mamy $\\frac{5}{n}=0{,}005$, a dla $n=1000000$ już $0{,}000005$.',
                'To samo przy $x\\to\\infty$ i $x\\to-\\infty$: $\\frac{c}{x^{k}}$ zbliża się do 0, a przy $x\\to-\\infty$ wartości mogą być ujemne.',
                'Potęga z dodatnim wykładnikiem rośnie bez końca, np. $n^{2}\\to+\\infty$ i $\\sqrt{n}\\to+\\infty$. Gdy po skróceniu w liczniku zostaje potęga zmiennej, wynik granicy to $+\\infty$.',
                'Uwaga: wzór dotyczy ułamka, w którym licznik jest stałą. Ułamek $\\frac{n}{n}$ nie dąży do 0, bo licznik też rośnie, dlatego najpierw wyłączamy potęgę i skracamy.',
                'Skąd wzór: chcemy, żeby $\\frac{c}{n}$ było mniejsze od $\\frac{1}{1000}$. Dla $c=5$ wystarczy $n>5000$, bo wtedy $\\frac{5}{n}<\\frac{1}{1000}$. Tak samo da się zejść poniżej każdej, nawet bardzo małej liczby, a właśnie to znaczy „granica 0”. Dla $\\frac{1}{\\sqrt{n}}$ rozumowanie jest takie samo: jest mniejsze od $\\frac{1}{1000}$, gdy $n>1000000$.',
                'Skąd nazwa: „dąży do” znaczy „zbliża się coraz bardziej”. „Granica” to liczba, do której wyrazy się zbliżają.',
            ],
        },
        'granica-ciaglosc': {
            name: 'Granica funkcji ciągłej: wstawiamy liczbę',
            tex: '\\lim_{x\\to a}f(x)=f(a)',
            why: 'Gdy wyrażenie ma w punkcie $a$ wartość i w jego pobliżu nie robi skoków, granica to właśnie ta wartość. Wystarczy wstawić $a$ za $x$.',
            level: 'Liceum (rozszerzenie) i studia: granice funkcji',
            more: [
                'Przykład: $\\lim_{x\\to 4}\\frac{x-2}{3x+2}=\\frac{4-2}{3\\cdot 4+2}=\\frac{2}{14}=\\frac{1}{7}$. Mianownik dla $x=4$ to 14, nie 0, więc wstawianie jest bezpieczne.',
                'Kiedy to działa: wielomiany, ułamki z mianownikiem różnym od 0 w tym punkcie, pierwiastki z liczb dodatnich, $\\sin x$ i $\\cos x$.',
                'Gdy wstawienie daje $\\frac{0}{0}$ (hasło o symbolu nieoznaczonym), najpierw przekształcamy i skracamy, a dopiero potem wstawiamy.',
                'Skąd wzór: funkcja jest ciągła w punkcie $a$, gdy jej wykres nie ma tam skoku ani dziury. Wtedy $x$ zbliżające się do $a$ daje wartości $f(x)$ zbliżające się do $f(a)$, a to jest dokładnie zapis $\\lim_{x\\to a}f(x)=f(a)$.',
                'Skąd nazwa: „ciągła” to taka, której wykres w tym miejscu da się narysować jednym pociągnięciem, bez odrywania ołówka.',
            ],
        },
        'skracanie-czynnika-w-granicy': {
            name: 'Skracanie czynnika w granicy',
            tex: '\\lim_{x\\to a}\\frac{c(x)\\,g(x)}{c(x)\\,h(x)}=\\lim_{x\\to a}\\frac{g(x)}{h(x)}',
            why: 'Wspólny czynnik $c(x)$ w liczniku i mianowniku, np. nawias $x-a$, skracamy. W granicy wolno, bo $x$ tylko zbliża się do $a$ i go nie osiąga, więc $c(x)$ nie jest zerem.',
            level: 'Liceum (rozszerzenie) i studia: granice funkcji',
            more: [
                'Przykład: przy $x\\to 4$ mamy $\\frac{x^{2}-6x+8}{3x^{2}-10x-8}=\\frac{(x-4)(x-2)}{(x-4)(3x+2)}=\\frac{x-2}{3x+2}\\to\\frac{2}{14}=\\frac{1}{7}$.',
                'Obie funkcje, przed skróceniem i po, mają te same wartości wszędzie oprócz $x=4$, gdzie pierwsza nie istnieje. Granica pyta tylko o to, co dzieje się blisko 4, a nie w samym 4, dlatego granice są takie same.',
                'Skracamy czynnik (całość pomnożoną przez resztę), a nie składnik sumy: z $\\frac{x+3}{x}$ nic nie skrócimy.',
                'Skąd wzór: $\\frac{A\\cdot g}{A\\cdot h}=\\frac{A}{A}\\cdot\\frac{g}{h}$, a $\\frac{A}{A}=1$, gdy $A\\neq 0$. Dla $x\\neq a$ nawias $x-a$ nie jest zerem, więc skracanie jest dozwolone dla wszystkich $x$ blisko $a$.',
                'Skąd nazwa: „skracać” to dzielić licznik i mianownik przez to samo. Zapis robi się krótszy, a wartość zostaje ta sama.',
            ],
        },
        'granica-jednostronna': {
            name: 'Granica jednostronna',
            tex: '\\lim_{x\\to a^{+}}f(x)\\ \\ (x>a),\\qquad\\lim_{x\\to a^{-}}f(x)\\ \\ (x<a)',
            why: 'Do $a$ można dojść z dwóch stron. Plus przy $a$ znaczy „z prawej”: $x$ jest trochę większe od $a$. Minus znaczy „z lewej”: $x$ jest trochę mniejsze.',
            level: 'Liceum (rozszerzenie) i studia: granice funkcji',
            more: [
                'Przykład: $\\lim_{x\\to 0^{+}}\\frac{1}{x}=+\\infty$. Dla $x=0{,}1$ wychodzi 10, dla $x=0{,}001$ wychodzi 1000, a dla $x>0$ wynik jest zawsze dodatni.',
                'Z lewej strony, dla $x=-0{,}001$, wychodzi $-1000$, więc $\\lim_{x\\to 0^{-}}\\frac{1}{x}=-\\infty$. Obie granice jednostronne są różne, więc zwykła granica $\\lim_{x\\to 0}\\frac{1}{x}$ nie istnieje.',
                'Zwykła granica istnieje wtedy, gdy obie jednostronne istnieją i są równe.',
                'Skąd wzór: na osi liczbowej do $a$ można dojść od dołu albo od góry. Znak przy $a$ to tylko etykieta mówiąca, którą drogę wybraliśmy. To nie jest liczba $a+1$ ani $a-1$.',
                'Skąd nazwa: granica „jednostronna”, bo $x$ zbliża się do $a$ tylko z jednej strony.',
            ],
        },
        'ciaglosc-w-punkcie': {
            name: 'Ciągłość funkcji w punkcie',
            tex: '\\lim_{x\\to a^{-}}f(x)=\\lim_{x\\to a^{+}}f(x)=f(a)',
            why: 'Funkcja jest ciągła w punkcie $a$, gdy jej wykres przechodzi przez ten punkt bez przerwy. Obie granice jednostronne muszą istnieć, być równe i równać się wartości $f(a)$.',
            level: 'Liceum (rozszerzenie) i studia: granice i ciągłość funkcji',
            more: [
                'Przykład: $f(x)=\\frac{x^{2}-1}{x-1}$ w $x=1$. Granica wynosi 2, ale $f(1)$ nie istnieje (w mianowniku 0), więc funkcja nie jest ciągła. To nieciągłość usuwalna: wystarczy dopisać $f(1)=2$.',
                'Funkcja z kilku wzorów: granicę z lewej liczymy wzorem dla $x<a$, granicę z prawej wzorem dla $x>a$, a $f(a)$ wzorem, którego warunek obejmuje $a$.',
                'Rodzaje nieciągłości: usuwalna (granica jest, ale różna od $f(a)$ albo $f(a)$ nie ma), pierwszego rodzaju, czyli skok (granice jednostronne są liczbami, ale różnymi), drugiego rodzaju (któraś granica jednostronna jest nieskończona albo nie istnieje).',
                'Z parametrem: przyrównujemy granice i $f(a)$, a z równania wyliczamy parametr.',
                'Skąd nazwa: „ciągła”, bo wykres w tym punkcie da się narysować jednym ciągiem, bez odrywania ołówka.',
            ],
        },
        'granica-wykladnicza': {
            name: 'Granica funkcji wykładniczej',
            tex: '\\lim_{x\\to+\\infty}a^{x}=\\begin{cases}+\\infty & a>1\\\\0 & 0<a<1\\end{cases},\\qquad\\lim a^{g(x)}=a^{\\lim g(x)}',
            why: 'Potęga o stałej podstawie zależy tylko od tego, dokąd dąży wykładnik. Dla podstawy większej od 1 duży wykładnik daje ogromną liczbę, a bardzo ujemny daje liczbę bliską 0. Dla podstawy między 0 a 1 jest odwrotnie.',
            level: 'Liceum (rozszerzenie) i studia: granice funkcji, funkcja wykładnicza',
            more: [
                'Przykład: $2^{10}=1024$, $2^{20}$ to już ponad milion, więc $\\lim_{x\\to\\infty}2^{x}=+\\infty$. Z kolei $2^{-10}=\\frac{1}{1024}$, więc $\\lim_{x\\to-\\infty}2^{x}=0$.',
                'Podstawa między 0 a 1 działa na odwrót: $\\left(\\frac{1}{2}\\right)^{10}=\\frac{1}{1024}$, więc $\\left(\\frac{1}{2}\\right)^{x}\\to 0$ przy $x\\to+\\infty$.',
                'Gdy wykładnik dąży do liczby $L$, wstawiamy ją, bo funkcja wykładnicza jest ciągła: $\\lim_{x\\to\\infty}e^{\\frac{1}{x}}=e^{0}=1$.',
                'Ułamek potęg o tym samym wykładniku zamieniamy na jedną potęgę: $\\frac{3^{n}}{2^{n}}=\\left(\\frac{3}{2}\\right)^{n}\\to+\\infty$, bo $\\frac{3}{2}>1$.',
                'Wynik nigdy nie jest ujemny: $a^{x}>0$ dla każdego $x$, dlatego granica „w dół” to 0, a nie $-\\infty$.',
            ],
        },
        'granica-sumy': {
            name: 'Granica sumy i różnicy',
            tex: '\\lim\\left(f\\pm g\\right)=\\lim f\\pm\\lim g',
            why: 'Gdy każdy składnik ma skończoną granicę, granica sumy to suma granic, a różnicy to różnica granic. Wolno więc liczyć składniki oddzielnie.',
            level: 'Liceum (rozszerzenie) i studia: granice ciągów i funkcji',
            more: [
                'Przykład: $\\sqrt{n^{2}+9n}-2\\sqrt{n^{2}+1}+\\sqrt{n^{2}+5n}$ to $\\left(\\sqrt{n^{2}+9n}-\\sqrt{n^{2}+1}\\right)+\\left(\\sqrt{n^{2}+5n}-\\sqrt{n^{2}+1}\\right)$. Granice tych dwóch różnic to $\\frac{9}{2}$ i $\\frac{5}{2}$, więc całość dąży do $\\frac{9}{2}+\\frac{5}{2}=7$.',
                'Uwaga: wolno tylko wtedy, gdy każda część ma skończoną granicę. W $n-n$ obie części rosną bez końca i wzór nic nie mówi, to symbol $\\left[\\infty-\\infty\\right]$.',
                'Skąd wzór: gdy $f$ jest bardzo blisko $A$, a $g$ bardzo blisko $B$, to $f+g$ jest bardzo blisko $A+B$. Na przykład $f=4{,}99$ (blisko 5) i $g=2{,}51$ (blisko 2,5) dają $7{,}5$, czyli blisko $5+2{,}5$.',
                'Skąd nazwa: to granica policzona z sumy (albo z różnicy), z podziałem na granice składników.',
            ],
        },
        'granica-iloczynu': {
            name: 'Granica iloczynu',
            tex: '\\lim\\left(f\\cdot g\\right)=\\lim f\\cdot\\lim g',
            why: 'Gdy obie części mają skończone granice, granica iloczynu to iloczyn granic. Wolno więc liczyć każdy czynnik oddzielnie i na końcu pomnożyć wyniki.',
            level: 'Liceum (rozszerzenie) i studia: granice ciągów i funkcji',
            more: [
                'Przykład: $\\left(\\frac{8n+7}{2n-3}\\right)^{n+1}\\left(\\frac{2n+5}{8n-1}\\right)^{n}=\\frac{8n+7}{2n-3}\\cdot\\left(\\frac{16n^{2}+54n+35}{16n^{2}-26n+3}\\right)^{n}$. Pierwszy czynnik dąży do $4$, drugi do $e^{5}$, więc całość do $4e^{5}$.',
                'Uwaga: wolno tylko wtedy, gdy obie granice są skończone (albo jedna nieskończona, a druga różna od zera). Gdy jedna część dąży do 0, a druga do nieskończoności, to symbol $\\left[0\\cdot\\infty\\right]$ i wzór nic nie mówi.',
                'Skąd wzór: gdy $f$ jest bardzo blisko $A$, a $g$ bardzo blisko $B$, to $f\\cdot g$ jest bardzo blisko $A\\cdot B$. Na przykład $3{,}99\\cdot 2{,}01\\approx 8{,}02$, czyli blisko $4\\cdot 2$.',
            ],
        },
        'ulamek-dziesietny': {
            name: 'Ułamek dziesiętny jako zwykły',
            tex: '0{,}06=\\frac{6}{100}=\\frac{3}{50}',
            why: 'Ułamek dziesiętny zapisujemy jako ułamek zwykły o mianowniku 10, 100, 1000… i skracamy. Wartość się nie zmienia, a dalej łatwiej liczyć dokładnie.',
            level: 'Szkoła podstawowa i liceum: ułamki',
            more: [
                'Przykład: $0{,}25=\\frac{25}{100}=\\frac{1}{4}$, bo licznik i mianownik dzielimy przez 25.',
                'Skąd wzór: cyfry po przecinku to setne, tysięczne… Dwie cyfry po przecinku oznaczają setne części, więc $0{,}06$ to sześć setnych, czyli $\\frac{6}{100}$.',
            ],
        },
        'podstawienie-w-granicy': {
            name: 'Podstawienie w granicy: t = aₙ',
            tex: '\\lim_{n\\to\\infty}F(a_{n})=\\lim_{t\\to\\infty}F(t)\\quad\\text{gdy}\\ a_{n}\\to\\infty',
            why: 'Powtarzający się kawałek oznaczamy jedną literą $t$. Sprawdzamy, do czego dąży $t$, i liczymy prostszą granicę. Najczęściej kawałek rośnie bez końca i wtedy $t\\to\\infty$.',
            level: 'Studia: analiza matematyczna, granice ciągów i funkcji',
            more: [
                'Przykład z wykładu: $\\left(1+\\frac{e}{n!}\\right)^{n!}$. Podstawiamy $t=n!$, a $n!\\to\\infty$, więc liczymy $\\left(1+\\frac{e}{t}\\right)^{t}\\to e^{e}$.',
                'Tak działa twierdzenie z wykładu: $\\left(1+\\frac{1}{a_{n}}\\right)^{a_{n}}\\to e$ dla dowolnego ciągu $a_{n}\\to\\pm\\infty$, np. $a_{n}=n^{2}$ albo $a_{n}=\\sqrt[3]{n+1}$.',
                'Skąd wzór: gdy $n$ rośnie, $t=a_{n}$ też rośnie bez końca, więc wartości $F(a_{n})$ są wartościami $F(t)$ dla coraz większych $t$. Jeśli $F(t)$ zbliża się do liczby $L$, to $F(a_{n})$ też.',
                'Uwaga: podstawiamy cały kawałek naraz. Po podstawieniu w wyrażeniu nie może zostać żadne $n$.',
            ],
        },
        'ciag-jako-funkcja': {
            name: 'Granica ciągu przez granicę funkcji',
            tex: '\\lim_{x\\to\\infty}f(x)=L\\ \\Rightarrow\\ \\lim_{n\\to\\infty}f(n)=L',
            why: 'Ciąg $a_{n}=f(n)$ to wartości funkcji $f$ w liczbach naturalnych. Jeśli cała funkcja zbliża się do $L$, to te wartości też.',
            level: 'Studia: analiza matematyczna, granice ciągów i funkcji',
            more: [
                'Przykład: $\\lim_{x\\to\\infty}\\frac{2x+3}{x+1}=2$, więc także $\\lim_{n\\to\\infty}\\frac{2n+3}{n+1}=2$.',
                'Uwaga: w drugą stronę to nie działa. Ciąg $\\sin(\\pi n)$ to same zera, a funkcja $\\sin(\\pi x)$ nie ma granicy w nieskończoności.',
                'Po co: pochodną i regułę de l\'Hospitala mamy dla funkcji, a nie dla ciągów.',
            ],
        },
        'monotonicznosc-ciagu': {
            name: 'Monotoniczność ciągu',
            tex: 'a_{n+1}-a_{n}>0\\ \\Rightarrow\\ \\text{rosnący},\\qquad a_{n+1}-a_{n}<0\\ \\Rightarrow\\ \\text{malejący}',
            why: 'Porównujemy dwa kolejne wyrazy: liczymy różnicę $a_{n+1}-a_{n}$ i badamy jej znak dla każdego $n\\in\\mathbb{N}$.',
            level: 'Liceum i studia: ciągi liczbowe',
            more: [
                'Przykład z wykładu: $a_{n}=\\frac{2n+5}{3n+1}$. Wtedy $a_{n+1}=\\frac{2n+7}{3n+4}$ i $a_{n+1}-a_{n}=\\frac{-13}{(3n+4)(3n+1)}<0$, więc ciąg jest malejący.',
                'Definicje: rosnący, gdy $a_{n}<a_{n+1}$ dla każdego $n$; słabo rosnący (niemalejący), gdy $a_{n}\\le a_{n+1}$; malejący, gdy $a_{n}>a_{n+1}$; słabo malejący (nierosnący), gdy $a_{n}\\ge a_{n+1}$. Ciąg słabo rosnący albo słabo malejący nazywamy monotonicznym.',
                'Uwaga: znak trzeba sprawdzić dla każdego $n\\ge 1$, a nie tylko dla kilku pierwszych. Ciąg może zacząć rosnąć dopiero od któregoś wyrazu, wtedy mówimy, że jest rosnący od $n_{0}$.',
                'Gdy wyrazy są dodatnie, można też porównać iloraz $\\frac{a_{n+1}}{a_{n}}$ z jedynką. To wygodne przy potęgach i silniach.',
                'Skąd nazwa: „monotoniczny” od greckiego „monotonos”, czyli jednostajny, na jedną nutę. Ciąg idzie cały czas w jedną stronę.',
            ],
        },
        'ograniczonosc-ciagu': {
            name: 'Ciąg ograniczony',
            tex: 'p\\le a_{n}\\le q\\ \\text{dla każdego}\\ n\\in\\mathbb{N}',
            why: 'Ciąg jest ograniczony, gdy wszystkie jego wyrazy mieszczą się między dwiema stałymi liczbami $p$ i $q$.',
            level: 'Liceum i studia: ciągi liczbowe',
            more: [
                'Przykład z wykładu: $\\frac{n}{2n+1}$ spełnia $0\\le\\frac{n}{2n+1}\\le 1$, więc jest ograniczony.',
                'Twierdzenie z wykładu: ciąg monotoniczny i ograniczony jest zbieżny, czyli ma skończoną granicę. Tak wykazuje się, że $\\left(1+\\frac{1}{n}\\right)^{n}$ ma granicę $e$.',
                'Ciąg malejący ma największy wyraz $a_{1}$, a z dołu ogranicza go jego granica. Ciąg rosnący odwrotnie: najmniejszy jest $a_{1}$, a z góry ogranicza go granica.',
                'Każdy ciąg zbieżny jest ograniczony. Odwrotnie nie: $(-1)^{n}$ jest ograniczony, ale nie ma granicy.',
            ],
        },
        'zlota-liczba': {
            name: 'Złota liczba i wzór Bineta',
            tex: '\\varphi=\\frac{1+\\sqrt{5}}{2}\\approx 1{,}618,\\qquad a_{n}=\\frac{1}{\\sqrt{5}}\\left(\\varphi^{n}-\\left(\\frac{1-\\sqrt{5}}{2}\\right)^{n}\\right)',
            why: 'Ilorazy kolejnych liczb Fibonacciego zbliżają się do złotej liczby $\\varphi$, a wzór Bineta podaje $n$-ty wyraz bez liczenia poprzednich.',
            level: 'Studia: ciągi (wykład z matematyki)',
            more: [
                'Złoty podział: odcinek dzielimy na części $a>b$ tak, że $\\frac{a+b}{a}=\\frac{a}{b}=\\varphi$. Z równania $\\varphi^{2}=\\varphi+1$ wychodzi $\\varphi=\\frac{1+\\sqrt{5}}{2}$.',
                'Ciekawa zależność z wykładu: $\\frac{1}{\\varphi}=\\varphi-1=\\frac{\\sqrt{5}-1}{2}\\approx 0{,}618$.',
                'Ilorazy z wykładu: $\\frac{8}{5}=1{,}6$, $\\frac{13}{8}=1{,}625$, $\\frac{21}{13}\\approx 1{,}615$, $\\frac{610}{377}\\approx 1{,}61803$. Wartości skaczą raz powyżej, raz poniżej $\\varphi$ i są coraz bliżej.',
                'Prostokąt o bokach w stosunku $\\varphi$ ma tę własność, że po odcięciu największego kwadratu zostaje prostokąt podobny do wyjściowego.',
            ],
        },
        'granica-ilorazu': {
            name: 'Granica ilorazu',
            tex: '\\lim\\frac{f}{g}=\\frac{\\lim f}{\\lim g}\\quad\\text{gdy}\\ \\lim g\\neq 0',
            why: 'Gdy licznik i mianownik mają skończone granice, a granica mianownika nie jest zerem, granica ułamka to iloraz granic. Dlatego po skróceniu najwyższej potęgi wolno wstawić 0 za każde $\\frac{c}{n}$ i podzielić.',
            level: 'Liceum (rozszerzenie) i studia: granice ciągów i funkcji (twierdzenie o arytmetyce granic)',
            more: [
                'Przykład z wykładu: $\\frac{n+5}{2n+3}=\\frac{1+\\frac{5}{n}}{2+\\frac{3}{n}}$. Licznik dąży do $1$, mianownik do $2\\neq 0$, więc granica to $\\frac{1}{2}$.',
                'Uwaga: bez skrócenia nie wolno. W $\\frac{n+5}{2n+3}$ licznik i mianownik dążą do $\\infty$, a $\\frac{\\infty}{\\infty}$ to symbol nieoznaczony, nie liczba. Tak samo gdy granica mianownika to 0: wtedy patrzymy na znak, np. $\\left[\\frac{1}{0^{+}}\\right]=+\\infty$.',
                'Twierdzenie o arytmetyce granic ma cztery części: granica sumy, różnicy, iloczynu i ilorazu. Wszystkie wymagają, żeby ciągi były zbieżne, czyli miały skończone granice, a iloraz dodatkowo, żeby granica mianownika nie była zerem.',
                'Skąd wzór: gdy $f$ jest bardzo blisko $A$, a $g$ bardzo blisko $B\\neq 0$, to $\\frac{f}{g}$ jest bardzo blisko $\\frac{A}{B}$. Na przykład $\\frac{0{,}99}{2{,}01}\\approx 0{,}49$, czyli blisko $\\frac{1}{2}$. Przy $B=0$ dzielenie przez liczby bliskie zera może dać cokolwiek, dlatego ten przypadek jest wyłączony.',
            ],
        },
        'ciaglosc-logarytmu': {
            name: 'Granica logarytmu',
            tex: '\\lim\\log_{a}f(x)=\\log_{a}\\left(\\lim f(x)\\right)\\quad\\text{gdy}\\ \\lim f(x)>0',
            why: 'Logarytm jest funkcją bez skoków, o ile argument jest dodatni. Dlatego szukamy, do czego dąży argument, i dopiero ten wynik logarytmujemy.',
            level: 'Liceum (rozszerzenie) i studia: granice',
            more: [
                'Przykład: $\\log_{2}(8n+1)-\\log_{2}(n+6)=\\log_{2}\\frac{8n+1}{n+6}$. Ułamek dąży do 8, więc granica to $\\log_{2}8=3$, bo $2^{3}=8$.',
                'Uwaga: wzór wymaga granicy dodatniej i skończonej. Gdy w środku jest coraz bliżej 0 (z dodatnich wartości), logarytm dąży do $-\\infty$, a gdy rośnie bez końca, do $+\\infty$.',
                'Skąd wzór: wykres $y=\\log_{a}x$ dla $x>0$ to gładka krzywa bez dziur i skoków. Gdy $f(x)$ zbliża się do liczby $L>0$, punkt wykresu zbliża się do punktu $(L,\\log_{a}L)$, więc wartość logarytmu zbliża się do $\\log_{a}L$.',
                'Skąd nazwa: to szczególny przypadek ciągłości (hasło o granicy funkcji ciągłej): funkcję nazywamy ciągłą, gdy jej wykres da się narysować bez odrywania ołówka.',
            ],
        },
        'sprawdzenie-calki': {
            name: 'Sprawdzenie całki pochodną',
            tex: '\\left(F(x)\\right)^{\\prime}=f(x)',
            why: 'Całka to działanie odwrotne do pochodnej. Dlatego wynik całkowania można sprawdzić: liczymy jego pochodną i patrzymy, czy wraca funkcja spod całki.',
            level: 'Liceum (rozszerzenie) i studia: całki',
            more: [
                'Przykład: $\\int x^{2}\\,dx=\\frac{x^{3}}{3}$. Pochodna wyniku to $\\left(\\frac{x^{3}}{3}\\right)^{\\prime}=\\frac{3x^{2}}{3}=x^{2}$, czyli dokładnie to, co było pod całką. Gdy wychodzi to samo, wynik jest dobry.',
                'Stałą $C$ pomijamy, bo pochodna liczby to $0$ i $C$ po zróżniczkowaniu znika.',
                'Skąd wzór: całka nieoznaczona z $f$ to z definicji funkcja $F$, której pochodna równa się $f$. Sprawdzenie robi dokładnie to, co mówi definicja.',
                'Skąd nazwa: $F$ nazywamy funkcją pierwotną, bo od niej „zaczynamy”: jej pochodna daje $f$.',
            ],
        },
        'liniowosc-pochodnej': {
            name: 'Liczba przy pochodnej',
            tex: '\\left(c\\cdot f(x)\\right)^{\\prime}=c\\cdot f^{\\prime}(x)',
            why: 'Liczba, która mnoży funkcję, nie bierze udziału w różniczkowaniu. Zostaje przed pochodną, a pochodną liczymy tylko z samej funkcji. Na końcu mnożymy.',
            level: 'Liceum (rozszerzenie) i studia: pochodne',
            more: [
                'Przykład: $\\left(5x^{3}\\right)^{\\prime}=5\\cdot\\left(x^{3}\\right)^{\\prime}=5\\cdot 3x^{2}=15x^{2}$.',
                'Skąd wzór: wykres $5f$ to wykres $f$ rozciągnięty 5 razy w pionie. Rozciągnięcie w pionie zwiększa nachylenie wykresu w każdym punkcie tyle samo razy, a pochodna to właśnie nachylenie. Dlatego pochodna też jest 5 razy większa.',
                'Podobnie dla sumy: $(f+g)^{\\prime}=f^{\\prime}+g^{\\prime}$, czyli różniczkujemy każdy składnik osobno.',
                'Stałą jest też każda litera inna niż zmienna, po której liczymy pochodną: po $t$ mamy $\\left(a t^{2}\\right)^{\\prime}=a\\cdot\\left(t^{2}\\right)^{\\prime}=2at$.',
                'Skąd nazwa: liczbę $c$ w takim miejscu nazywa się stałą, bo przy różniczkowaniu po $x$ się nie zmienia. Wzór mówi, że stała „zostaje przed pochodną”.',
            ],
        },
        'liniowosc-calki': {
            name: 'Liczba przed całką i całka sumy',
            tex: '\\int c\\,f(x)\\,dx=c\\int f(x)\\,dx,\\qquad\\int\\left(f+g\\right)dx=\\int f\\,dx+\\int g\\,dx',
            why: 'Liczbę mnożącą funkcję wyłączamy przed całkę, a całkę z sumy liczymy jako sumę całek z każdego składnika. Dzięki temu trudną całkę dzielimy na proste, znane z tablicy.',
            level: 'Liceum (rozszerzenie) i studia: całki',
            more: [
                'Przykład: $\\int(2x+1)\\,dx=\\int 2x\\,dx+\\int 1\\,dx=2\\int x\\,dx+x=x^{2}+x$.',
                'Po policzeniu mnożymy wynik z powrotem przez wyłączoną liczbę: $2\\cdot\\frac{x^{2}}{2}=x^{2}$.',
                'Uwaga: tak wolno tylko z liczbą. Funkcji z $x$ przed całkę wyłączyć nie można, np. $\\int x\\cdot e^{x}\\,dx$ nie jest równe $x\\int e^{x}\\,dx$.',
                'Skąd wzór: całkowanie jest odwrotne do różniczkowania, a tam obowiązują takie same zasady: $(c\\,f)^{\\prime}=c\\,f^{\\prime}$ i $(f+g)^{\\prime}=f^{\\prime}+g^{\\prime}$. Czytane od tyłu dają dokładnie powyższy wzór.',
                'Skąd nazwa: własność „rozdzielności” względem sumy i stałej matematycy nazywają liniowością. W krokach mówimy po prostu: wyłączamy stałą, całka sumy to suma całek.',
            ],
        },
        'ulamki-proste': {
            name: 'Rozkład na ułamki proste',
            tex: '\\frac{px+q}{(x-a)(x-b)}=\\frac{A}{x-a}+\\frac{B}{x-b},\\qquad \\int\\frac{A}{x-a}\\,dx=A\\ln|x-a|',
            why: 'Ułamek z rozłożonym mianownikiem zapisujemy jako sumę prostych ułamków. Każdy prosty ułamek całkujemy osobno i daje logarytm. Liczby $A$ i $B$ wyznaczamy, wstawiając miejsca zerowe mianownika.',
            level: 'Liceum (rozszerzenie) i studia: całki',
            more: [
                'Przykład: $\\frac{1}{x^{2}-1}=\\frac{1}{(x+1)(x-1)}=\\frac{A}{x+1}+\\frac{B}{x-1}$. Mnożymy przez mianownik: $1=A(x-1)+B(x+1)$.',
                'Wyznaczamy $A$ i $B$: dla $x=1$ znika pierwszy składnik i zostaje $1=2B$, czyli $B=\\frac{1}{2}$. Dla $x=-1$ znika drugi i $1=-2A$, czyli $A=-\\frac{1}{2}$.',
                'Każdy ułamek $\\frac{A}{x-a}$ całkujemy jak $\\frac{1}{x}$: wychodzi $A\\cdot\\ln|x-a|$.',
                'Skąd wzór: to odwrócone dodawanie ułamków. Dodając $\\frac{A}{x+1}+\\frac{B}{x-1}$ sprowadzamy do wspólnego mianownika $(x+1)(x-1)$, więc licznik to $A(x-1)+B(x+1)$. Szukamy takich $A$ i $B$, żeby licznik wyszedł taki, jak w zadaniu.',
                'Skąd nazwa: „proste” ułamki mają w mianowniku tylko jeden nawias z $x$, więc umiemy je całkować.',
            ],
        },
        'podstawienie-w-calce': {
            name: 'Całka przez podstawienie',
            tex: '\\int f\\left(g(x)\\right)g^{\\prime}(x)\\,dx=\\int f(t)\\,dt,\\quad t=g(x)',
            why: 'Gdy pod całką jest wyrażenie złożone, oznaczamy je nową literą $t$. Całka robi się prostsza. Po policzeniu wracamy do $x$, podstawiając za $t$ to, co oznaczaliśmy.',
            level: 'Liceum (rozszerzenie) i studia: całki',
            more: [
                'Przykład: $\\int(2x+1)^{3}\\,dx$. Podstawiamy $t=2x+1$. Wtedy $dt=2\\,dx$, czyli $dx=\\frac{dt}{2}$, i mamy $\\int\\frac{t^{3}}{2}\\,dt=\\frac{t^{4}}{8}$.',
                'Wracamy do zmiennej: za $t$ wstawiamy $2x+1$ i wychodzi $\\frac{(2x+1)^{4}}{8}+C$. Bez powrotu odpowiedź byłaby w złej literze.',
                'Skąd wzór: to pochodna funkcji złożonej czytana od tyłu. $\\left(F(g(x))\\right)^{\\prime}=F^{\\prime}(g(x))\\,g^{\\prime}(x)$, więc funkcja pod całką z dodatkowym $g^{\\prime}(x)$ ma całkę $F(g(x))$. Zapis $dt=g^{\\prime}(x)\\,dx$ pilnuje tego dodatkowego czynnika.',
                'Skąd nazwa: w całce „podstawiamy” nową zmienną w miejsce wyrażenia.',
            ],
        },
        'kolejnosc-dzialan': {
            name: 'Kolejność działań',
            tex: '(\\ )\\ \\to\\ a^{n}\\ \\to\\ \\cdot,\\ :\\ \\to\\ +,\\ -',
            why: 'Najpierw liczymy w nawiasach, potem potęgi, potem mnożenie i dzielenie, a na końcu dodawanie i odejmowanie. Każdy krok wykonuje jedno działanie z początku tej listy.',
            level: 'Szkoła podstawowa: działania',
            more: [
                'Przykład: $2\\cdot(3+4)^{2}$. Najpierw nawias: $3+4=7$. Potem potęga: $7^{2}=49$. Na końcu mnożenie: $2\\cdot 49=98$.',
                'Typowy błąd: $2+3\\cdot 4$ to $14$, a nie $20$, bo mnożenie wykonujemy przed dodawaniem.',
                'Działania tego samego rzędu, np. mnożenie i dzielenie, liczymy od lewej do prawej: $6:2\\cdot 3=3\\cdot 3=9$.',
                'Skąd wzór: mnożenie to skrócony zapis dodawania, np. $4\\cdot 3=4+4+4$. Skoro mnożenie jest „skrótem” dodawań, to w wyrażeniu $2+4\\cdot 3$ całe $4\\cdot 3$ jest jedną liczbą i trzeba je wyliczyć jako pierwsze. Potęga to z kolei skrót mnożenia, więc jest przed nim.',
                'Skąd nazwa: to umowa, którą wszyscy stosują, żeby ten sam zapis dawał każdemu ten sam wynik.',
            ],
        },
        'dzielenie-sumy': {
            name: 'Dzielenie sumy przez liczbę lub wyraz',
            tex: '\\frac{a+b}{c}=\\frac{a}{c}+\\frac{b}{c}\\quad(c\\neq 0)',
            why: 'Gdy w liczniku jest suma, a w mianowniku jeden wyraz, każdy wyraz licznika dzielimy osobno. Potem każdy ułamek skracamy.',
            level: 'Szkoła podstawowa i liceum: ułamki i wyrażenia',
            more: [
                'Przykład: $\\frac{x^{2}+1}{x}=\\frac{x^{2}}{x}+\\frac{1}{x}=x+\\frac{1}{x}$.',
                'Odwrotnie to nie działa: $\\frac{c}{a+b}$ nie jest równe $\\frac{c}{a}+\\frac{c}{b}$. Rozbijać można tylko licznik.',
            ],
        },
        'skracanie-ulamka': {
            name: 'Skracanie ułamka',
            tex: '\\frac{a\\cdot k}{b\\cdot k}=\\frac{a}{b}\\quad(k\\neq 0)',
            why: 'Gdy licznik i mianownik mają ten sam czynnik, dzielimy przez niego oba. Ułamek ma wtedy tę samą wartość, a zapis jest krótszy. W wyrażeniu z $x$ trzeba pilnować, żeby skracany nawias nie był zerem.',
            level: 'Szkoła podstawowa i liceum: ułamki',
            more: [
                'Przykład z liczbami: $\\frac{9}{6}=\\frac{3\\cdot 3}{2\\cdot 3}=\\frac{3}{2}$.',
                'Przykład z $x$: $\\frac{(2x-1)(2x+1)}{2x-1}=2x+1$, ale tylko dla $x\\neq\\frac{1}{2}$, bo wtedy $2x-1=0$ i przez zero dzielić nie wolno. Dlatego krok dopisuje „dla $x\\neq\\ldots$”.',
                'Skracać można tylko czynniki, czyli to, co jest pomnożone. W $\\frac{x+2}{2}$ nie wolno „skrócić” dwójek, bo $x+2$ to suma.',
                'Skąd wzór: $\\frac{a\\cdot k}{b\\cdot k}=\\frac{a}{b}\\cdot\\frac{k}{k}=\\frac{a}{b}\\cdot 1$. Ułamek $\\frac{k}{k}$ to jedynka, a mnożenie przez jeden niczego nie zmienia.',
                'Skąd nazwa: ułamek „skracamy”, bo licznik i mianownik stają się mniejsze, krótsze w zapisie.',
            ],
        },
        'usuwanie-niewymiernosci': {
            name: 'Usuwanie niewymierności z mianownika',
            tex: '\\frac{a}{\\sqrt{b}}=\\frac{a\\sqrt{b}}{b}',
            why: 'Mnożymy licznik i mianownik przez pierwiastek z mianownika. Wartość się nie zmienia, bo to mnożenie przez 1, a w mianowniku zostaje zwykła liczba: $\\sqrt{b}\\cdot\\sqrt{b}=b$.',
            level: 'Liceum: pierwiastki',
            more: [
                'Przykład: $\\frac{12}{2\\sqrt{3}}=\\frac{12\\sqrt{3}}{2\\cdot 3}=\\frac{12\\sqrt{3}}{6}=2\\sqrt{3}$.',
                'Wynik bez pierwiastka w mianowniku łatwiej porównać i oszacować: $2\\sqrt{3}\\approx 2\\cdot 1{,}73=3{,}46$.',
                'Skąd wzór: $\\frac{a}{\\sqrt{b}}=\\frac{a}{\\sqrt{b}}\\cdot\\frac{\\sqrt{b}}{\\sqrt{b}}$, a $\\frac{\\sqrt{b}}{\\sqrt{b}}=1$.',
                'Skąd nazwa: liczba niewymierna (tu pierwiastek) „znika” z mianownika.',
            ],
        },
        'dzielenie-z-reszta': {
            name: 'Dzielenie licznika przez mianownik',
            tex: '\\frac{P(x)}{Q(x)}=W(x)+\\frac{R(x)}{Q(x)}',
            why: 'Gdy stopień licznika nie jest mniejszy od stopnia mianownika, najpierw dzielimy wielomiany. Wychodzi część całkowita i reszta, a reszta ma już niższy stopień, więc da się ją rozłożyć na ułamki proste.',
            level: 'Liceum (rozszerzenie) i studia: całki',
            more: [
                'Przykład: $\\frac{x^{3}}{x^{2}-1}$. Dzielimy: $x^{3}=x\\cdot(x^{2}-1)+x$, więc $\\frac{x^{3}}{x^{2}-1}=x+\\frac{x}{x^{2}-1}$. Całość to $x$, a reszta to $x$.',
                'Całość całkujemy od razu ($\\int x\\,dx=\\frac{x^{2}}{2}$), a ułamek z resztą rozkładamy dalej na ułamki proste.',
                'Skąd wzór: tak samo jak przy liczbach. $7:2$ to $3$ i reszta $1$, czyli $\\frac{7}{2}=3+\\frac{1}{2}$. Wielomiany dzielimy tak samo, zapisując $P=W\\cdot Q+R$ i dzieląc obie strony przez $Q$.',
                'Skąd nazwa: „całość” to część całkowita ułamka, tak jak w $3\\frac{1}{2}$, a „reszta” to to, co zostaje po dzieleniu.',
            ],
        },
        'pierwiastek-iloczynu': {
            name: 'Liczba spod pierwiastka przed pierwiastek',
            tex: '\\sqrt{a\\cdot b}=\\sqrt{a}\\cdot\\sqrt{b}\\quad(a,b\\ge 0)',
            why: 'Pierwiastek z iloczynu to iloczyn pierwiastków, więc każdy czynnik można wyciągnąć osobno. Gdy czynnik jest kwadratem liczby, wychodzi jako liczba, np. $\\sqrt{8}=2\\sqrt{2}$. Gdy nie jest, zostaje osobnym pierwiastkiem, np. $\\sqrt{4n^{2}+2}=\\sqrt{2}\\cdot\\sqrt{2n^{2}+1}$.',
            level: 'Szkoła podstawowa i liceum: pierwiastki',
            more: [
                'Przykład: $\\sqrt{8}=\\sqrt{4\\cdot 2}=\\sqrt{4}\\cdot\\sqrt{2}=2\\sqrt{2}$. Szukamy największego kwadratu, który dzieli liczbę pod pierwiastkiem.',
                'Pierwiastek z delty upraszczamy tak samo: $\\sqrt{8}=2\\sqrt{2}$, więc rozwiązania mają prostszy zapis.',
                'Dla pierwiastka trzeciego stopnia działa to samo: $\\sqrt[3]{54}=\\sqrt[3]{27\\cdot 2}=3\\sqrt[3]{2}$.',
                'Czynnik nie musi być kwadratem: $4n^{2}+2=2(2n^{2}+1)$, więc $\\sqrt{4n^{2}+2}=\\sqrt{2}\\cdot\\sqrt{2n^{2}+1}$. Pod pierwiastkiem zostają mniejsze liczby, a wartość się nie zmienia.',
                'Uwaga: tak wolno tylko z iloczynem. $\\sqrt{a+b}$ nie jest równe $\\sqrt{a}+\\sqrt{b}$.',
                'Skąd wzór: sprawdzamy, podnosząc do kwadratu. $\\left(\\sqrt{a}\\cdot\\sqrt{b}\\right)^{2}=\\left(\\sqrt{a}\\right)^{2}\\cdot\\left(\\sqrt{b}\\right)^{2}=a\\cdot b$, więc $\\sqrt{a}\\cdot\\sqrt{b}$ to nieujemna liczba, której kwadrat to $ab$, czyli właśnie $\\sqrt{ab}$.',
                'Skąd nazwa: liczbę „wyłączamy” albo „wyciągamy” spod znaku pierwiastka na zewnątrz.',
            ],
        },
        'wciaganie-do-nawiasu': {
            name: 'Wciąganie liczby do nawiasu',
            tex: 'k\\left(x+\\frac{p}{k}\\right)=kx+p',
            why: 'Gdy w nawiasie stoi ułamek, liczbę sprzed nawiasu mnożymy przez ułamek i nawias robi się bez ułamków. Wartość całego wyrażenia się nie zmienia.',
            level: 'Liceum: wyrażenia algebraiczne',
            more: [
                'Przykład: $2\\left(x-\\frac{1}{2}\\right)=(2x-1)$, bo $2\\cdot x=2x$, a $2\\cdot\\frac{1}{2}=1$.',
                'Przy mianowniku $3\\left(x+\\frac{2}{3}\\right)=(3x+2)$. Trójka „wchodzi” do nawiasu i skraca się z mianownikiem.',
                'Skąd wzór: to opuszczanie nawiasów od końca. $k\\left(x+\\frac{p}{k}\\right)=k\\cdot x+k\\cdot\\frac{p}{k}=kx+p$.',
                'Skąd nazwa: liczbę, która stała przed nawiasem, „wciągamy” do środka.',
            ],
        },
        'znak-ulamka': {
            name: 'Znak minus w ułamku',
            tex: '\\frac{a}{b}=-\\frac{a}{-b}=\\frac{-a}{-b}=-\\frac{-a}{b}',
            why: 'Zmiana znaku licznika i mianownika naraz nie zmienia wartości ułamka, a zmiana znaku tylko jednego z nich daje minus przed ułamkiem. Dzięki temu w mianowniku stawiamy wyrazy w kolejności, której potrzebuje następny krok, np. mnożenie przez sprzężenie: $(a-b)(a+b)=a^{2}-b^{2}$.',
            level: 'Liceum: ułamki i granice',
            more: [
                'Przykład: $\\frac{3}{-2}=-\\frac{3}{2}$ oraz $\\frac{-3}{-2}=\\frac{3}{2}$.',
                'Przykład z granicy: $\\frac{x-5}{3-\\sqrt{x+4}}=-\\frac{x-5}{\\sqrt{x+4}-3}$. W mianowniku zamieniliśmy kolejność na $\\sqrt{x+4}-3$, a minus wylądował przed ułamkiem.',
                'Skąd wzór: zmiana znaku wszystkich wyrazów to mnożenie przez $-1$. Ułamek $\\frac{-1}{-1}$ to jedynka, więc mnożenie licznika i mianownika przez $-1$ niczego nie zmienia: $\\frac{a}{b}=\\frac{a\\cdot(-1)}{b\\cdot(-1)}=\\frac{-a}{-b}$.',
                'Skąd nazwa: to po prostu przepisanie minusa w inne miejsce ułamka.',
            ],
        },
        'liczba-przy-x': {
            name: 'Ułamek przy niewiadomej',
            tex: '\\frac{ax}{b}=\\frac{a}{b}\\cdot x',
            why: 'Ułamek, w którym licznik ma $x$, można zapisać jako liczbę razy $x$. Liczba przy $x$ to współczynnik, który potem dzielimy lub mnożymy po obu stronach.',
            level: 'Szkoła podstawowa i liceum: równania liniowe',
            more: [
                'Przykład: $\\frac{2x}{3}=4$ to to samo co $\\frac{2}{3}x=4$. Współczynnik przy $x$ to $\\frac{2}{3}$.',
                'Dalej mnożymy obie strony przez odwrotność współczynnika, czyli $\\frac{3}{2}$, i dostajemy $x=6$.',
                'Skąd wzór: $\\frac{2x}{3}$ to dwa iksy podzielone na trzy części, czyli $2\\cdot x:3=\\frac{2}{3}\\cdot x$. Kolejność mnożenia nie ma znaczenia.',
                'Skąd nazwa: liczbę stojącą przy niewiadomej nazywamy współczynnikiem.',
            ],
        },
        'symbol-newtona': {
            name: 'Symbol Newtona (kombinacje)',
            tex: '\\binom{n}{k}=\\frac{n!}{k!(n-k)!}',
            why: 'Liczy, na ile sposobów można wybrać $k$ elementów spośród $n$, gdy kolejność wyboru nie ma znaczenia.',
            level: 'Liceum, zakres rozszerzony: kombinatoryka',
            more: [
                'Przykład: z 5 osób wybieramy 2 do pary. Kolejność nie gra roli (Ania i Jan to ta sama para co Jan i Ania), więc mamy $\\binom{5}{2}=\\frac{5!}{2!\\cdot 3!}=\\frac{5\\cdot 4}{2\\cdot 1}=10$ par.',
                'Skąd wzór: gdyby kolejność była ważna, pierwszym wyborem byłoby $n$ możliwości, drugim $n-1$, itd., czyli $\\frac{n!}{(n-k)!}$. Każdą tę samą grupę $k$ elementów policzyliśmy jednak $k!$ razy (tyle jest jej ustawień), więc dzielimy przez $k!$.',
                'Skąd nazwa: liczby $\\binom{n}{k}$ pojawiają się jako współczynniki w dwumianie Newtona $(a+b)^{n}$ i tworzą trójkąt Pascala. Czytamy je „$n$ po $k$”.',
            ],
        },
        wariacje: {
            name: 'Wariacje bez powtórzeń',
            tex: 'V_{n}^{k}=\\frac{n!}{(n-k)!}=n\\cdot(n-1)\\cdot\\ldots\\cdot(n-k+1)',
            why: 'Liczy, na ile sposobów można ustawić w kolejności $k$ różnych elementów wybranych z $n$ dostępnych.',
            level: 'Liceum: kombinatoryka',
            more: [
                'Przykład: na podium (1. i 2. miejsce) spośród 5 biegaczy można stanąć na $V_{5}^{2}=5\\cdot 4=20$ sposobów — kolejność ma znaczenie.',
                'Skąd wzór: na pierwsze miejsce mamy $n$ kandydatów, na drugie już $n-1$, a na $k$-te zostaje $n-k+1$. To dokładnie skrócone $\\frac{n!}{(n-k)!}$.',
                'Skąd nazwa: łacińskie „variatio” oznacza odmianę lub zmianę układu — tu liczymy wszystkie odmienne uporządkowane wybory.',
            ],
        },
        permutacje: {
            name: 'Permutacje',
            tex: 'P_{n}=n!=1\\cdot 2\\cdot\\ldots\\cdot n',
            why: 'Liczy wszystkie możliwe kolejności ustawienia $n$ różnych elementów (każdy element występuje raz).',
            level: 'Liceum: kombinatoryka',
            more: [
                'Przykład: 5 książek na półce można ułożyć na $5!=5\\cdot 4\\cdot 3\\cdot 2\\cdot 1=120$ sposobów. Przyjmujemy też $0!=1$.',
                'Skąd wzór: pierwsze miejsce obsadzamy na $n$ sposobów, drugie na $n-1$, trzecie na $n-2$, aż ostatni element ma już tylko 1 miejsce. Mnożymy te wybory i dostajemy $n!$.',
                'Skąd nazwa: łacińskie „permutatio” znaczy przestawienie — permutacja to właśnie jedno przestawienie kolejności całego zbioru.',
            ],
        },
        'suma-poteg': {
            name: 'Suma kolejnych liczb i potęg',
            tex: '\\sum_{k=1}^{n} k=\\frac{n(n+1)}{2},\\quad \\sum_{k=1}^{n} k^{2}=\\frac{n(n+1)(2n+1)}{6}',
            why: 'Zamiast dodawać setki składników po kolei, zapisujemy sumę jednym wzorem zależnym tylko od górnej granicy $n$.',
            level: 'Liceum i studia: ciągi i szeregi',
            more: [
                'Przykład: suma liczb od 1 do 100 to $\\frac{100\\cdot 101}{2}=5050$. Dla trzecich potęg działa $\\sum_{k=1}^{n} k^{3}=\\left(\\frac{n(n+1)}{2}\\right)^{2}$.',
                'Skąd wzór: przy sumie $1+2+\\ldots+n$ łączymy wyrazy w pary z obu końców: $(1+n)+(2+(n-1))+\\ldots$. Każda para daje $n+1$, a par jest $\\frac{n}{2}$, stąd $\\frac{n(n+1)}{2}$.',
                'Skąd nazwa: znak $\\Sigma$ to wielka grecka litera sigma, pierwsza litera słowa „suma”. Wprowadził go Leonhard Euler w 1755 roku.',
            ],
        },
        'ciag-arytmetyczny': {
            name: 'Ciąg arytmetyczny',
            tex: 'a_{n}=a_{1}+(n-1)r,\\quad r=a_{n+1}-a_{n}',
            why: 'Każdy kolejny wyraz powstaje przez dodanie tej samej liczby $r$ (różnicy ciągu), więc $n$-ty wyraz można policzyć od razu z pierwszego.',
            level: 'Liceum: ciągi liczbowe',
            more: [
                'Przykład: w ciągu $2, 5, 8, 11$ różnica wynosi $r=3$. Dlatego $a_{n}=2+(n-1)\\cdot 3=3n-1$, a piąty wyraz to $11+3=14$.',
                'Skąd wzór: żeby przejść z $a_{1}$ do $a_{n}$, robimy dokładnie $n-1$ kroków w przód, za każdym razem dodając $r$. Stąd $a_{1}+(n-1)r$.',
                'Skąd nazwa: każdy wyraz (poza skrajnymi) jest średnią arytmetyczną swoich dwóch sąsiadów: $a_{n}=\\frac{a_{n-1}+a_{n+1}}{2}$.',
            ],
        },
        'ciag-geometryczny': {
            name: 'Ciąg geometryczny',
            tex: 'a_{n}=a_{1}\\cdot q^{n-1},\\quad q=\\frac{a_{n+1}}{a_{n}}',
            why: 'Każdy kolejny wyraz powstaje przez pomnożenie poprzedniego przez tę samą liczbę $q$ (iloraz ciągu).',
            level: 'Liceum: ciągi liczbowe',
            more: [
                'Przykład: w ciągu $3, 6, 12, 24$ iloraz to $q=2$, więc $a_{n}=3\\cdot 2^{n-1}$, a kolejny wyraz wynosi $24\\cdot 2=48$.',
                'Skąd wzór: od $a_{1}$ do $a_{n}$ mnożymy przez $q$ dokładnie $n-1$ razy, co daje potęgę $q^{n-1}$.',
                'Skąd nazwa: w ciągu o wyrazach dodatnich każdy wyraz środkowy jest średnią geometryczną sąsiadów: $a_{n}=\\sqrt{a_{n-1}\\cdot a_{n+1}}$.',
            ],
        },
        'ciag-fibonacciego': {
            name: 'Ciąg rekurencyjny (Fibonacciego)',
            tex: 'a_{n}=a_{n-1}+a_{n-2}',
            why: 'Kolejny wyraz nie jest podany wprost od $n$, tylko powstaje jako suma dwóch bezpośrednio poprzednich wyrazów.',
            level: 'Liceum: ciągi rekurencyjne',
            more: [
                'Przykład: dla $1, 1, 2, 3, 5$ mamy $1+1=2$, $1+2=3$, $2+3=5$, więc następny wyraz to $3+5=8$.',
                'Skąd wzór: taka definicja nazywa się rekurencyjną — żeby policzyć wyraz, sięgasz krok lub dwa wstecz. Dla Fibonacciego istnieje też wzór jawny Bineta ze złotą liczbą $\\frac{1+\\sqrt{5}}{2}$.',
                'Skąd nazwa: włoski matematyk Leonardo z Pizy, zwany Fibonaccim, opisał ten ciąg w 1202 roku w księdze „Liber Abaci” na przykładzie rozmnażania się królików.',
            ],
        },
    };
    // tg, arcsin, arctg, sinh, tgh: ten sam pomysł co sin u/u, inny wzór w dymku
    for (const [id, fn, name] of [['tgu', '\\operatorname{tg}', 'tg'], ['arcsinu', '\\arcsin', 'arcsin'], ['arctgu', '\\operatorname{arctg}', 'arctg'], ['sinhu', '\\sinh', 'sinh'], ['tghu', '\\operatorname{tgh}', 'tgh']]) {
        FORMULAS[id] = Object.assign({}, FORMULAS.sinu, {
            name: 'Granica ' + name + ' u przez u',
            tex: '\\frac{' + fn + ' u}{u}\\to 1\\quad\\text{gdy } u\\to 0',
            why: 'Pod funkcją i w mianowniku musi stać to samo $u$, które dąży do 0. Kolorowy ułamek zastępujemy jedynką.',
        });
    }
    FORMULAS['definicja-hiperbolicznych'] = {
        name: 'Definicja funkcji hiperbolicznych',
        tex: '\\sinh u=\\frac{e^{u}-e^{-u}}{2},\\quad\\cosh u=\\frac{e^{u}+e^{-u}}{2},\\quad\\operatorname{tgh} u=\\frac{e^{u}-e^{-u}}{e^{u}+e^{-u}}',
        why: 'Funkcje hiperboliczne są zbudowane ze zwykłej funkcji wykładniczej $e^{u}$. Po zamianie widać, która potęga rośnie, a która dąży do 0.',
        level: 'Studia: analiza matematyczna, funkcje hiperboliczne',
        more: [
            'Dla dużego $u>0$ potęga $e^{-u}$ znika do zera, więc $\\sinh u\\approx\\frac{e^{u}}{2}$, $\\cosh u\\approx\\frac{e^{u}}{2}$ i $\\operatorname{tgh} u\\to 1$.',
            'Dla $u\\to-\\infty$ znika $e^{u}$, więc $\\operatorname{tgh} u\\to -1$.',
            'Stąd biorą się tożsamości analogiczne do trygonometrii, np. $\\cosh^{2}u-\\sinh^{2}u=1$.',
        ],
    };

    // Chemia (etap K1, spec 2026-12-13-chemia-reakcje): bilansowanie reakcji, kroki z js/chem-steps.js. Wzory reakcji przez mhchem ($\\ce{…}$).
    Object.assign(FORMULAS, {
        'chem-bilans': {
            name: 'Prawo zachowania masy: bilans atomów',
            tex: 'N_{\\text{lewa}}(\\mathrm{X})=N_{\\text{prawa}}(\\mathrm{X})',
            why: 'W reakcji atomy nie znikają i nie powstają, tylko łączą się inaczej. Dlatego kolorowy współczynnik dobieramy tak, '
                + 'żeby atomów pierwiastka $\\mathrm{X}$ było tyle samo po obu stronach strzałki ($N$ to ich liczba).',
            level: 'Szkoła podstawowa: równania reakcji; studia: stechiometria',
            more: [
                'Zmieniać wolno tylko współczynniki, nigdy indeksy we wzorach: z $\\ce{H2O}$ nie zrobimy $\\ce{H2O2}$, bo to inna substancja (woda utleniona).',
                'Współczynnik mnoży całą cząsteczkę: $\\ce{3H2O}$ to trzy cząsteczki wody, czyli 6 atomów H i 3 atomy O.',
                'Kolejność: najpierw wzór z największą liczbą atomów (przed nim 1), potem metale, niemetale, wodór, a tlen na końcu, bo zwykle jest w wielu wzorach naraz.',
                'W reakcjach z jonami bilansujemy też ładunek: suma ładunków po lewej musi być równa sumie po prawej. Elektron $\\ce{e-}$ ma ładunek $-1$.',
                'Skąd wzór: Antoine Lavoisier w XVIII wieku ważył substancje przed reakcją i po niej w zamkniętych naczyniach i zauważył, że masa się nie zmienia. '
                    + 'Każdy atom ma swoją masę, więc skoro masa się zgadza, to i atomów każdego pierwiastka jest tyle samo.',
            ],
        },
        'chem-calosc': {
            name: 'Mnożenie całej reakcji przez liczbę',
            tex: 'a\\mathrm{A}+b\\mathrm{B}\\to c\\mathrm{C}\\ \\Rightarrow\\ ka\\mathrm{A}+kb\\mathrm{B}\\to kc\\mathrm{C}',
            why: 'Gdy wszystkie współczynniki pomnożymy przez tę samą liczbę, każdy pierwiastek dalej się zgadza. Robimy to, żeby pozbyć się ułamków: części cząsteczki nie ma.',
            level: 'Szkoła podstawowa: równania reakcji',
            more: [
                'Przykład: $\\ce{C2H6 + 7/2 O2 -> 2CO2 + 3H2O}$ mnożymy przez 2 i mamy $\\ce{2C2H6 + 7O2 -> 4CO2 + 6H2O}$.',
                'Mnożymy przez najmniejszą wspólną wielokrotność mianowników, więc wychodzą najmniejsze możliwe liczby całkowite.',
            ],
        },
        'chem-uklad': {
            name: 'Bilansowanie układem równań',
            tex: '\\sum_{\\text{lewa}}k_{i}\\,n_{i}(\\mathrm{X})=\\sum_{\\text{prawa}}k_{j}\\,n_{j}(\\mathrm{X})',
            why: 'Każdy pierwiastek $\\mathrm{X}$ daje jedno równanie: współczynnik $k$ razy liczba atomów $n$ w cząsteczce, zsumowane po lewej, równa się temu samemu po prawej. Rozwiązanie układu to współczynniki reakcji.',
            level: 'Studia: chemia ogólna, stechiometria',
            more: [
                'Niewiadomych jest o jedną za dużo: całą reakcję można pomnożyć przez dowolną liczbę, więc jedną literę ustalamy sami (zwykle 1).',
                'Ta metoda działa zawsze, także gdy „po kolei” się zacina, na przykład w trudniejszych reakcjach redoks.',
                'Gdy układ ma więcej niż jedno niezależne rozwiązanie, wpisane substancje opisują naraz dwie albo więcej reakcji i same współczynniki ich nie rozstrzygną.',
                'Skąd wzór: to prawo zachowania masy zapisane dla każdego pierwiastka osobno. W języku algebry liniowej szukamy wektora w jądrze macierzy składu.',
            ],
        },
        // K2a (plan 2026-12-13-chemia-k2): stopnie utlenienia (js/chem-ox.js) i rozpoznanie redoksu
        'chem-stopnie': {
            name: 'Stopień utlenienia: suma równa ładunkowi',
            tex: '\\sum_{i}n_{i}\\,s_{i}=q',
            why: 'Stopień utlenienia $s$ to ładunek, jaki miałby atom, gdyby wszystkie jego wiązania były jonowe. Suma po wszystkich atomach '
                + '($n$ to liczba atomów danego pierwiastka) równa się ładunkowi drobiny $q$: 0 dla cząsteczki, ładunkowi dla jonu.',
            level: 'Liceum: reakcje utleniania i redukcji; studia: chemia ogólna',
            more: [
                'Kolejność reguł: pierwiastek w stanie wolnym 0; jon jednoatomowy ma stopień równy ładunkowi; fluor −I; litowce +I, berylowce +II, glin +III; '
                    + 'wodór +I (w wodorkach metali −I); tlen −II (nadtlenki −I, ponadtlenki −1/2, z fluorem dodatni); ostatni pierwiastek z sumy.',
                'Gdy nieznanych jest kilka, najbardziej elektroujemny (skala Paulinga) dostaje swój typowy ujemny stopień. Jeśli wtedy inny pierwiastek wyszedłby '
                    + 'na stopień, którego nie przyjmuje, bierzemy następny: w pirycie $\\mathrm{FeS_{2}}$ siarka ma −I, a żelazo +II.',
                'Jony wieloatomowe liczymy osobno: w $\\mathrm{NH_{4}NO_{3}}$ azot ma −III w jonie amonowym i +V w jonie azotanowym(V).',
                'Ułamek to średni stopień: w $\\mathrm{Fe_{3}O_{4}}$ żelazo ma średnio +8/3, bo są tam naraz atomy Fe(II) i Fe(III).',
                'Zapis jak w polskich podręcznikach: cyfry rzymskie nad symbolem, np. $\\overset{\\mathrm{VII}}{\\mathrm{Mn}}$ w $\\mathrm{KMnO_{4}}$.',
                'Skąd wzór: atomy w cząsteczce dzielą się elektronami, ale ich liczba się nie zmienia. Gdy każdą parę elektronów wiązania oddamy umownie '
                    + 'bardziej elektroujemnemu atomowi, ładunki atomów zsumują się do ładunku całej drobiny.',
            ],
        },
        'chem-redoks': {
            name: 'Utlenianie i redukcja',
            tex: '\\text{utlenianie: }s\\uparrow,\\quad\\text{redukcja: }s\\downarrow',
            why: 'Gdy stopień utlenienia pierwiastka $s$ rośnie, atom oddaje elektrony: to utlenianie. Gdy maleje, atom przyjmuje elektrony: to redukcja. '
                + 'Oba procesy idą zawsze razem, bo elektrony nie znikają, tylko przechodzą z atomu na atom.',
            level: 'Liceum: reakcje utleniania i redukcji; studia: chemia ogólna',
            more: [
                'Utleniacz to substancja z pierwiastkiem, który się redukuje: zabiera elektrony. Reduktor to substancja z pierwiastkiem, który się utlenia: oddaje elektrony.',
                'O ile zmienia się stopień, tyle elektronów oddaje albo przyjmuje jeden atom: z $\\overset{\\mathrm{VII}}{\\mathrm{Mn}}$ do $\\overset{\\mathrm{II}}{\\mathrm{Mn}}$ to 5 elektronów.',
                'Dysproporcjonowanie: ten sam pierwiastek z jednej substancji częściowo się utlenia, a częściowo redukuje (chlor w zasadzie). '
                    + 'Synproporcjonowanie: ten sam pierwiastek z dwóch różnych stopni przechodzi na jeden wspólny (jodki i jodany dają jod).',
                'Skąd nazwa: „utlenianie” oznaczało kiedyś łączenie z tlenem, a „redukcja” (łac. reducere, sprowadzać z powrotem) odzyskiwanie metalu z rudy. '
                    + 'Później oba słowa objęły każdą wymianę elektronów.',
            ],
        },
        // K2b i K2c (plan 2026-12-13-chemia-k2): bilans elektronowy, NWW elektronów i połówki jonowo-elektronowe
        'chem-elektrony': {
            name: 'Bilans elektronów w reakcji redoks',
            tex: 'n_{\\text{oddane}}(\\mathrm{e}^{-})=n_{\\text{przyjęte}}(\\mathrm{e}^{-})',
            why: 'W reakcji redoks elektrony nie giną ani nie powstają znikąd. Liczba elektronów oddanych w utlenianiu musi równać się liczbie elektronów przyjętych w redukcji.',
            level: 'Liceum: reakcje utleniania i redukcji; studia: chemia ogólna',
            more: [
                'Dla każdej połówki liczymy zmianę stopnia utlenienia razy liczba atomów w jednej jednostce wzoru: w $\\ce{Cr2O7^{2-}}$ dwa atomy chromu schodzą z +VI na +III, więc jedna jednostka przyjmuje $2\\cdot 3=6\\,\\mathrm{e}^{-}$.',
                'Gdy w jednej substancji utleniają się dwa pierwiastki naraz (jak żelazo i siarka w pirycie $\\ce{FeS2}$), sumujemy elektrony oddane przez wszystkie atomy w tej cząsteczce.',
                'Współczynniki ustalone z bilansu elektronów wpisujemy do reakcji, a pozostałe substancje (np. kwasy lub wodę, których część atomów nie zmienia stopnia) domykamy zwykłym bilansem atomów.',
                'Skąd wzór: ładunek elektryczny jest zachowany — każdy elektron opuszczający atom reduktora musi zostać przyjęty przez atom utleniacza.',
            ],
        },
        'chem-nww': {
            name: 'Wspólna liczba elektronów (NWW)',
            tex: 'm_{1}\\cdot e_{1}=m_{2}\\cdot e_{2}=\\operatorname{NWW}(e_{1},\\,e_{2})',
            why: 'Mnożymy obie połówki przez najmniejsze liczby $m_{1}$ i $m_{2}$ tak, żeby liczba oddanych elektronów była równa liczbie przyjętych — czyli równa ich najmniejszej wspólnej wielokrotności.',
            level: 'Liceum: reakcje utleniania i redukcji; studia: chemia ogólna',
            more: [
                'Przykład: mangan przyjmuje $5\\,\\mathrm{e}^{-}$, a chlor oddaje $2\\,\\mathrm{e}^{-}$ na cząsteczkę $\\ce{Cl2}$. $\\operatorname{NWW}(5,\\,2)=10$, więc redukcję mnożymy przez $2$, a utlenianie przez $5$.',
                'Skąd NWW: chodzi o najmniejsze możliwe współczynniki całkowite; dzielenie przez wspólny dzielnik daje najprostsze równanie reakcji.',
            ],
        },
        'chem-polowka': {
            name: 'Półreakcja jonowo-elektronowa i środowisko',
            tex: '\\mathrm{O}\\to\\ce{H2O},\\quad \\mathrm{H}\\to\\ce{H+},\\quad q\\to\\ce{e-}',
            why: 'Każdą połówkę uzgadniamy po kolei: najpierw pierwiastek główny, potem tlen wodą ($\\ce{H2O}$), wodór jonami $\\ce{H+}$, a ładunek elektronami $\\ce{e-}$. W środowisku zasadowym jony $\\ce{H+}$ zobojętniamy jonami $\\ce{OH-}$.',
            level: 'Liceum (rozszerzenie) i studia: chemia ogólna',
            more: [
                'W środowisku kwaśnym wolno dopisywać $\\ce{H+}$ i $\\ce{H2O}$. Na przykład $\\ce{MnO4^- + 8H+ + 5e- -> Mn^2+ + 4H2O}$.',
                'W środowisku zasadowym po uzgodnieniu jak w kwaśnym dodajemy po obu stronach tyle jonów $\\ce{OH-}$, ile było $\\ce{H+}$. Para $\\ce{H+ + OH-}$ daje $\\ce{H2O}$, a nadmiar wody po obu stronach skracamy.',
                'W środowisku obojętnym po lewej stronie wolno dopisać tylko wodę ($\\ce{H2O}$), a po prawej powstają jony $\\ce{H+}$ albo $\\ce{OH-}$ zależnie od reakcji.',
                'Po pomnożeniu połówek przez mnożniki z NWW dodajemy je stronami: elektrony znoszą się całkowicie, a powtarzające się $\\ce{H2O}$, $\\ce{H+}$ lub $\\ce{OH-}$ skracamy.',
            ],
        },
        // Etap C4a: liczby zespolone (js/math-complex.js)
        'zesp-jednostka': {
            name: 'Jednostka urojona i potęgi i',
            tex: 'i^{2}=-1,\\quad i^{4k+r}=i^{r}',
            why: 'Definicja $i^{2}=-1$ sprawia, że kolejne potęgi $i$ krążą w cyklu długości 4: $1, i, -1, -i$. Reszta z dzielenia wykładnika przez 4 od razu daje wynik.',
            level: 'Studia: algebra liniowa, liczby zespolone',
            more: [
                'Kolejne potęgi: $i^{0}=1$, $i^{1}=i$, $i^{2}=-1$, $i^{3}=i^{2}\\cdot i=-i$, $i^{4}=(i^{2})^{2}=1$. Potem cykl zaczyna się od nowa.',
                'Skąd wzór: dla wykładnika $n=4k+r$ mamy $i^{n}=(i^{4})^{k}\\cdot i^{r}=1^{k}\\cdot i^{r}=i^{r}$. Działa to także dla ujemnych wykładników.',
                'Skąd nazwa: symbol $i$ od łacińskiego słowa imaginarius (urojony) wprowadził Leonhard Euler w 1777 roku.',
            ],
        },
        'zesp-dzialania': {
            name: 'Działania algebraiczne na liczbach zespolonych',
            tex: '(a+bi)\\pm(c+di)=(a\\pm c)+(b\\pm d)i,\\quad (a+bi)(c+di)=(ac-bd)+(ad+bc)i',
            why: 'Liczby zespolone dodajemy i odejmujemy po współrzędnych, a mnożymy jak zwykłe dwumiany, zamieniając na końcu $i^{2}$ na $-1$.',
            level: 'Studia: algebra liniowa, liczby zespolone',
            more: [
                'W postaci $z=a+bi$ liczbę $a=\\operatorname{Re}(z)$ nazywamy częścią rzeczywistą, a liczbę rzeczywistą $b=\\operatorname{Im}(z)$ częścią urojoną (bez litery $i$).',
                'Przykład: $(2+3i)(4-5i)=8-10i+12i-15i^{2}=8+2i+15=23+2i$.',
                'Skąd wzór: wymnażamy każdy składnik przez każdy i korzystamy z $i^{2}=-1$, więc $bi\\cdot di=bd\\cdot i^{2}=-bd$ trafia do części rzeczywistej.',
            ],
        },
        'zesp-sprzezenie': {
            name: 'Sprzężenie liczby zespolonej',
            tex: '\\overline{a+bi}=a-bi,\\quad z\\cdot\\overline{z}=a^{2}+b^{2}',
            why: 'Sprzężenie zmienia znak przy części urojonej. Iloczyn liczby zespolonej i jej sprzężenia jest zawsze liczbą rzeczywistą nieujemną równą $a^{2}+b^{2}$.',
            level: 'Studia: algebra liniowa, liczby zespolone',
            more: [
                'Geometrycznie sprzężenie to odbicie punktu $(a,b)$ względem osi rzeczywistej.',
                'Skąd wzór: $(a+bi)(a-bi)=a^{2}-(bi)^{2}=a^{2}-b^{2}i^{2}=a^{2}+b^{2}$.',
                'Skąd nazwa: łacińskie coniugare znaczy łączyć w parę; liczba i jej sprzężenie tworzą symetryczną parę względem osi rzeczywistej.',
            ],
        },
        'zesp-dzielenie': {
            name: 'Dzielenie liczb zespolonych',
            tex: '\\frac{a+bi}{c+di}=\\frac{(a+bi)(c-di)}{c^{2}+d^{2}}',
            why: 'Rozszerzamy ułamek przez sprzężenie mianownika $c-di$. Dzięki temu mianownik staje się liczbą rzeczywistą $c^{2}+d^{2}$ bez jednostki urojonej.',
            level: 'Studia: algebra liniowa, liczby zespolone',
            more: [
                'To dokładnie ten sam pomysł co usuwanie niewymierności z mianownika, tylko zamiast $a^{2}-b^{2}$ dostajemy $c^{2}+d^{2}$, bo $-(di)^{2}=+d^{2}$.',
                'Po wymnożeniu licznika dzielimy osobno część rzeczywistą i osobno część urojoną przez $c^{2}+d^{2}$.',
            ],
        },
        'zesp-modul': {
            name: 'Moduł liczby zespolonej',
            tex: '\\left|a+bi\\right|=\\sqrt{a^{2}+b^{2}}',
            why: 'Moduł to długość odcinka łączącego punkt $(a,b)$ na płaszczyźnie zespolonej z początkiem układu $(0,0)$. Jest zawsze liczbą rzeczywistą nieujemną.',
            level: 'Studia: algebra liniowa, liczby zespolone',
            more: [
                'Zauważ, że pod pierwiastkiem stoi suma kwadratów liczb rzeczywistych $a$ i $b$ — bez $i$. Dla $3+4i$ mamy $\\sqrt{3^{2}+4^{2}}=\\sqrt{25}=5$.',
                'Skąd wzór: z twierdzenia Pitagorasa dla trójkąta o przyprostokątnych $|a|$ i $|b|$.',
                'Skąd nazwa: łacińskie modulus znaczy miara albo długość.',
            ],
        },
        'zesp-argument': {
            name: 'Argument główny liczby zespolonej',
            tex: '\\cos\\varphi=\\frac{a}{\\left|z\\right|},\\quad \\sin\\varphi=\\frac{b}{\\left|z\\right|},\\quad \\varphi\\in(-\\pi,\\pi]',
            why: 'Argument główny to kąt skierowany od dodatniej półosi rzeczywistej do wektora $(a,b)$. Znak $a$ i $b$ wskazuje ćwiartkę i ustala kąt jednoznacznie.',
            level: 'Studia: algebra liniowa, liczby zespolone',
            more: [
                'Sam tangens $\\frac{b}{a}$ nie wystarcza, bo dla $1+i$ i $-1-i$ daje tę samą wartość $1$, choć to przeciwne ćwiartki ($\\frac{\\pi}{4}$ i $-\\frac{3\\pi}{4}$).',
                'Dla $z=0$ argument nie jest określony, bo wektor zerowy nie ma kierunku.',
            ],
        },
        'zesp-trygonometryczna': {
            name: 'Postać trygonometryczna i wykładnicza',
            tex: 'z=r(\\cos\\varphi+i\\sin\\varphi)=re^{i\\varphi}',
            why: 'Każdą niezerową liczbę zespoloną można opisać jej modułem $r=|z|$ i kątem $\\varphi=\\operatorname{arg}(z)$. Wzór Eulera łączy postać trygonometryczną z wykładniczą.',
            level: 'Studia: algebra liniowa, liczby zespolone',
            more: [
                'Skąd wzór: ze związków $a=r\\cos\\varphi$ oraz $b=r\\sin\\varphi$ od razu wynika $a+bi=r(\\cos\\varphi+i\\sin\\varphi)$.',
                'Wzór Eulera $e^{i\\varphi}=\\cos\\varphi+i\\sin\\varphi$ zamienia mnożenie i potęgowanie liczb zespolonych w proste dodawanie i mnożenie wykładników.',
                'Dla $\\varphi=\\pi$ daje słynną tożsamość Eulera: $e^{i\\pi}=-1$.',
            ],
        },
        'zesp-de-moivre': {
            name: 'Wzór de Moivre’a (potęgowanie)',
            tex: '\\left(r(\\cos\\varphi+i\\sin\\varphi)\\right)^{n}=r^{n}(\\cos(n\\varphi)+i\\sin(n\\varphi))',
            why: 'Podnosząc liczbę zespoloną do całkowitej potęgi $n$, podnosimy jej moduł do potęgi $n$, a argument mnożymy przez $n$. Unikamy wielokrotnego mnożenia nawiasów.',
            level: 'Studia: algebra liniowa, liczby zespolone',
            more: [
                'Skąd wzór: w postaci wykładniczej $(re^{i\\varphi})^{n}=r^{n}e^{in\\varphi}$, co po powrocie do cosinusa i sinusa daje dokładnie wzór de Moivre’a.',
                'Wzór działa dla każdego całkowitego $n$, w tym ujemnego.',
                'Skąd nazwa: od francuskiego matematyka Abrahama de Moivre’a (XVIII wiek).',
            ],
        },
        'zesp-pierwiastki': {
            name: 'Pierwiastki n-tego stopnia liczby zespolonej',
            tex: 'w_{k}=\\sqrt[n]{r}\\left(\\cos\\frac{\\varphi+2k\\pi}{n}+i\\sin\\frac{\\varphi+2k\\pi}{n}\\right),\\quad k=0,\\ldots,n-1',
            why: 'Każda niezerowa liczba zespolona ma dokładnie $n$ pierwiastków $n$-tego stopnia. Wszystkie leżą równomiernie na okręgu o promieniu $\\sqrt[n]{r}$ co kąt $\\frac{2\\pi}{n}$.',
            level: 'Studia: algebra liniowa, liczby zespolone',
            more: [
                'Skąd wzór: z warunku $w^{n}=z$ moduł spełnia $\\rho^{n}=r$, więc $\\rho=\\sqrt[n]{r}$, a kąt $n\\alpha=\\varphi+2k\\pi$, stąd $\\alpha_{k}=\\frac{\\varphi+2k\\pi}{n}$.',
                'Dla $n=2$ i wymiernego modułu $r$ pierwiastki $x+yi$ można też wyznaczyć algebraicznie z $x^{2}=\\frac{r+a}{2}$ i $y^{2}=\\frac{r-a}{2}$.',
                'Sprawdzenie: każdy otrzymany pierwiastek podniesiony do potęgi $n$ musi oddać dokładnie $z$.',
            ],
        },
        'zesp-kwadratowe': {
            name: 'Równanie kwadratowe w zbiorze ℂ (Δ < 0)',
            tex: '\\Delta<0\\ \\Rightarrow\\ \\sqrt{\\Delta}=i\\sqrt{-\\Delta},\\quad x_{1,2}=\\frac{-b\\pm i\\sqrt{-\\Delta}}{2a}',
            why: 'W zbiorze liczb zespolonych ujemna delta nie kończy zadania: pierwiastek z $\\Delta<0$ zapisujemy jako $i\\sqrt{-\\Delta}$ i dostajemy parę pierwiastków sprzężonych.',
            level: 'Studia: algebra liniowa, liczby zespolone',
            more: [
                'Skąd wzór: skoro $\\Delta<0$, to $-\\Delta>0$, więc $\\Delta=(-1)(-\\Delta)=i^{2}(-\\Delta)$ i pierwiastki z delty to $\\pm i\\sqrt{-\\Delta}$.',
                'Dla równania o współczynnikach rzeczywistych i $\\Delta<0$ rozwiązania są zawsze liczbami sprzężonymi: $x_{2}=\\overline{x_{1}}$.',
            ],
        },
        // Etap C4b: macierze i wyznaczniki (js/math-matrix.js)
        'macierz-dodawanie': {
            name: 'Dodawanie i odejmowanie macierzy',
            tex: '(A\\pm B)_{ij}=a_{ij}\\pm b_{ij}',
            why: 'Dodawać i odejmować można wyłącznie macierze o identycznych wymiarach. Wynik powstaje z łączenia elementów stojących w tych samych polach.',
            level: 'Studia: algebra liniowa, macierze',
            more: [
                'Przykład: w pierwszym wierszu i pierwszej kolumnie dodajemy $a_{11}+b_{11}$, a pozostałe pola liczymy identycznie.',
                'Gdy macierze mają inne wymiary, np. $2\\times 2$ i $2\\times 3$, suma ani różnica nie istnieje.',
            ],
        },
        'macierz-skalar': {
            name: 'Mnożenie macierzy przez liczbę',
            tex: '(k\\cdot A)_{ij}=k\\cdot a_{ij}',
            why: 'Pomnożenie macierzy przez liczbę (skalar) oznacza pomnożenie każdego jej elementu z osobna przez tę liczbę.',
            level: 'Studia: algebra liniowa, macierze',
            more: [
                'Wymiary macierzy nie zmieniają się po mnożeniu przez skalar.',
                'Dzielenie macierzy przez liczbę $k\\neq 0$ to mnożenie każdego elementu przez ułamek $\\frac{1}{k}$.',
            ],
        },
        'macierz-mnozenie': {
            name: 'Mnożenie macierzy',
            tex: '(A\\cdot B)_{ij}=\\sum_{k=1}^{p}a_{ik}\\cdot b_{kj}',
            why: 'Element na pozycji $(i,j)$ to suma iloczynów wyrazów z $i$-tego wiersza pierwszej macierzy i $j$-tej kolumny drugiej.',
            level: 'Studia: algebra liniowa, macierze',
            more: [
                'Warunek istnienia iloczynu: liczba kolumn pierwszej macierzy musi być równa liczbie wierszy drugiej ($m\\times p$ razy $p\\times n$ daje $m\\times n$).',
                'Mnożenie macierzy nie jest przemienne — w ogólności $A\\cdot B\\neq B\\cdot A$.',
            ],
        },
        'macierz-potega': {
            name: 'Potęgowanie macierzy kwadratowej',
            tex: 'A^{0}=I,\\qquad A^{n}=\\underbrace{A\\cdot A\\cdots A}_{n}',
            why: 'Potęga dodatnia to wielokrotne mnożenie macierzy przez samą siebie, potęga zerowa daje macierz jednostkową, a ujemna korzysta z macierzy odwrotnej.',
            level: 'Studia: algebra liniowa, macierze',
            more: [
                'Potęgować można wyłącznie macierze kwadratowe $n\\times n$.',
                'Dla ujemnego wykładnika $A^{-k}=(A^{-1})^{k}$, o ile macierz jest odwracalna ($\\det A\\neq 0$).',
            ],
        },
        'macierz-transpozycja': {
            name: 'Transpozycja macierzy',
            tex: '(A^{T})_{ij}=a_{ji}',
            why: 'Transpozycja zamienia wiersze z kolumnami: pierwszy wiersz staje się pierwszą kolumną, drugi drugą i tak dalej.',
            level: 'Studia: algebra liniowa, macierze',
            more: [
                'Macierz o wymiarach $m\\times n$ po transpozycji ma wymiary $n\\times m$.',
                'Dwukrotna transpozycja wraca do macierzy wyjściowej: $(A^{T})^{T}=A$.',
            ],
        },
        'macierz-slad': {
            name: 'Ślad macierzy',
            tex: '\\operatorname{tr}(A)=a_{11}+a_{22}+\\ldots+a_{nn}',
            why: 'Ślad macierzy kwadratowej to suma wszystkich liczb leżących na jej głównej przekątnej od lewego górnego do prawego dolnego rogu.',
            level: 'Studia: algebra liniowa, macierze',
            more: [
                'Ślad jest liniowy: $\\operatorname{tr}(A+B)=\\operatorname{tr}(A)+\\operatorname{tr}(B)$ oraz $\\operatorname{tr}(A^{T})=\\operatorname{tr}(A)$.',
                'Wartości spoza głównej przekątnej nie wpływają na ślad.',
            ],
        },
        'macierz-wyznacznik-2x2': {
            name: 'Wyznacznik macierzy 2×2',
            tex: '\\det\\begin{pmatrix}a&b\\\\c&d\\end{pmatrix}=a\\cdot d-b\\cdot c',
            why: 'Wyznacznik kwadratu $2\\times 2$ obliczamy na krzyż: mnożymy wyrazy głównej przekątnej i odejmujemy iloczyn drugiej przekątnej.',
            level: 'Liceum rozszerzenie i studia: macierze i wyznaczniki',
            more: [
                'Przykład: dla $\\begin{pmatrix}1&2\\\\3&4\\end{pmatrix}$ mamy $1\\cdot 4-2\\cdot 3=4-6=-2$.',
                'Gdy wyznacznik jest równy zero, wiersze są proporcjonalne i macierz nie ma odwrotnej.',
            ],
        },
        'macierz-sarrus': {
            name: 'Reguła Sarrusa (wyznacznik 3×3)',
            tex: '\\det A=a_{11}a_{22}a_{33}+a_{12}a_{23}a_{31}+a_{13}a_{21}a_{32}-a_{13}a_{22}a_{31}-a_{11}a_{23}a_{32}-a_{12}a_{21}a_{33}',
            why: 'Dla macierzy $3\\times 3$ sumujemy trzy iloczyny wzdłuż przekątnych w dół i odejmujemy trzy iloczyny wzdłuż przekątnych w górę.',
            level: 'Studia: algebra liniowa, wyznaczniki',
            more: [
                'Reguła Sarrusa działa WYŁĄCZNIE dla wymiaru $3\\times 3$ — dla $4\\times 4$ daje błędny wynik.',
                'Gdy wiersz albo kolumna ma dużo zer, szybsze bywa rozwinięcie Laplace’a.',
            ],
        },
        'macierz-laplace': {
            name: 'Rozwinięcie Laplace’a',
            tex: '\\det A=\\sum_{j=1}^{n}(-1)^{i+j}\\,a_{ij}\\,\\det M_{ij}',
            why: 'Duży wyznacznik sprowadzamy do sumy mniejszych wyznaczników po wybraniu wiersza albo kolumny z największą liczbą zer.',
            level: 'Studia: algebra liniowa, wyznaczniki',
            more: [
                'Znak $(-1)^{i+j}$ tworzy szachownicę plusów i minusów zaczynającą się od plusa w lewym górnym rogu.',
                'Im więcej zer w wybranej linii, tym mniej podmacierzy trzeba policzyć.',
            ],
        },
        'macierz-operacje-wierszowe': {
            name: 'Operacje elementarne na wierszach',
            tex: 'W_{i}\\leftarrow W_{i}+k\\cdot W_{j},\\qquad W_{i}\\leftrightarrow W_{j}',
            why: 'Dodawanie wielokrotności jednego wiersza do drugiego upraszcza macierz do postaci schodkowej lub jednostkowej bez utraty rozwiązań.',
            level: 'Studia: algebra liniowa, eliminacja Gaussa',
            more: [
                'Dodanie $k\\cdot W_{j}$ do $W_{i}$ nie zmienia wyznacznika ani rzędu macierzy.',
                'Zamiana dwóch wierszy miejscami zmienia znak wyznacznika na przeciwny.',
            ],
        },
        'macierz-odwrotna': {
            name: 'Macierz odwrotna',
            tex: 'A\\cdot A^{-1}=A^{-1}\\cdot A=I\\quad(\\det A\\neq 0)',
            why: 'Macierz odwrotna cofa mnożenie przez $A$: ich iloczyn z obu stron daje macierz jednostkową $I$. Istnieje tylko dla macierzy nieosobliwych.',
            level: 'Studia: algebra liniowa, macierze',
            more: [
                'W metodzie Gaussa-Jordana dopisujemy blok $[A\\mid I]$ i przekształcamy lewą stronę do $I$ — po prawej pojawia się $A^{-1}$.',
                'Dla $2\\times 2$: $\\begin{pmatrix}a&b\\\\c&d\\end{pmatrix}^{-1}=\\frac{1}{ad-bc}\\begin{pmatrix}d&-b\\\\-c&a\\end{pmatrix}$.',
            ],
        },
        'macierz-rzad': {
            name: 'Rząd macierzy i twierdzenie Kroneckera-Capellego',
            tex: '\\operatorname{rz}(A)=\\text{liczba niezerowych wierszy schodkowej}',
            why: 'Rząd mówi, ile wierszy jest liniowo niezależnych. W układzie równań porównanie rzędów $A$ i $[A\\mid b]$ rozstrzyga, czy układ jest oznaczony, nieoznaczony czy sprzeczny.',
            level: 'Studia: algebra liniowa, układy równań',
            more: [
                'Gdy $\\operatorname{rz}(A)<\\operatorname{rz}(A\\mid b)$, układ jest sprzeczny (brak rozwiązań).',
                'Gdy $\\operatorname{rz}(A)=\\operatorname{rz}(A\\mid b)=n$, istnieje jedno rozwiązanie; gdy wynik jest mniejszy niż $n$, układ jest nieoznaczony.',
            ],
        },
        // Etap C4c: szeregi liczbowe i wzór Taylora (js/math-series.js)
        'szereg-warunek-konieczny': {
            name: 'Warunek konieczny zbieżności szeregu',
            tex: '\\sum a_{n}\\ \\text{zbieżny}\\ \\Rightarrow\\ \\lim_{n\\to\\infty}a_{n}=0',
            why: 'Jeśli wyrazy nie dążą do zera, szereg na pewno jest rozbieżny. Odwrotnie to nie działa: wyrazy $\\frac{1}{n}$ dążą do zera, a szereg harmoniczny jest rozbieżny.',
            level: 'Studia: analiza, szeregi liczbowe',
            more: [
                'Przykład: $\\sum\\frac{n}{n+1}$ jest rozbieżny, bo $\\frac{n}{n+1}\\to 1\\neq 0$.',
                'Ten warunek sprawdzamy zawsze najpierw, bo bywa najszybszą odpowiedzią.',
            ],
        },
        'szereg-geometryczny': {
            name: 'Szereg geometryczny',
            tex: '\\sum_{n=0}^{\\infty}a\\,q^{n}=\\frac{a}{1-q}\\quad\\text{dla}\\ |q|<1',
            why: 'Każdy wyraz powstaje z poprzedniego przez mnożenie przez iloraz $q$. Dla $|q|<1$ szereg jest zbieżny i ma sumę $\\frac{a}{1-q}$, gdzie $a$ to pierwszy wyraz; dla $|q|\\ge 1$ jest rozbieżny.',
            level: 'Liceum rozszerzenie i studia: szeregi',
            more: [
                'Skąd wzór: suma częściowa to $S_{N}=a\\frac{1-q^{N}}{1-q}$, a przy $|q|<1$ potęga $q^{N}$ dąży do zera.',
                'Gdy suma zaczyna się od $n=1$, pierwszym wyrazem jest $a\\,q$, a nie $a$.',
            ],
        },
        'szereg-p': {
            name: 'Szereg harmoniczny rzędu p',
            tex: '\\sum_{n=1}^{\\infty}\\frac{1}{n^{p}}\\ \\text{jest zbieżny}\\iff p>1',
            why: 'To wzorcowy szereg do porównań. Dla $p=1$ to szereg harmoniczny, który jest rozbieżny, choć jego wyrazy dążą do zera.',
            level: 'Studia: analiza, szeregi liczbowe',
            more: [
                'Przykłady: $\\sum\\frac{1}{n^{2}}$ jest zbieżny, a $\\sum\\frac{1}{\\sqrt{n}}$ jest rozbieżny, bo $p=\\frac{1}{2}\\le 1$.',
                'Uzasadnienie daje kryterium całkowe: całka $\\int_{1}^{\\infty}x^{-p}\\,dx$ jest skończona dokładnie dla $p>1$.',
            ],
        },
        'szereg-teleskopowy': {
            name: 'Szereg teleskopowy',
            tex: '\\sum_{n=1}^{\\infty}\\left(u_{n}-u_{n+1}\\right)=u_{1}-\\lim_{n\\to\\infty}u_{n}',
            why: 'Gdy wyraz jest różnicą dwóch kolejnych wartości tego samego ciągu, w sumie częściowej środkowe składniki się znoszą i zostają tylko brzegi.',
            level: 'Studia: analiza, szeregi liczbowe',
            more: [
                'Przykład: $\\frac{1}{n(n+1)}=\\frac{1}{n}-\\frac{1}{n+1}$, więc suma od $n=1$ wynosi $1$.',
                'Rozkład na różnicę dają ułamki proste, gdy mianownik jest iloczynem dwóch czynników liniowych.',
            ],
        },
        'kryterium-dalemberta': {
            name: 'Kryterium d’Alemberta',
            tex: 'g=\\lim_{n\\to\\infty}\\left|\\frac{a_{n+1}}{a_{n}}\\right|:\\quad g<1\\Rightarrow\\text{zbieżny},\\quad g>1\\Rightarrow\\text{rozbieżny}',
            why: 'Porównuje szereg z geometrycznym: gdy kolejne wyrazy maleją co najmniej w stałym stosunku mniejszym od $1$, szereg jest zbieżny. Najlepiej działa przy silniach i potęgach z $n$ w wykładniku.',
            level: 'Studia: analiza, szeregi liczbowe',
            more: [
                'Gdy $g=1$, kryterium nic nie mówi: tak jest i dla $\\sum\\frac{1}{n}$ (rozbieżny), i dla $\\sum\\frac{1}{n^{2}}$ (zbieżny).',
                'Przy $g<1$ z wartościami bezwzględnymi szereg jest zbieżny bezwzględnie.',
            ],
        },
        'kryterium-cauchyego': {
            name: 'Kryterium Cauchy’ego (pierwiastkowe)',
            tex: 'g=\\lim_{n\\to\\infty}\\sqrt[n]{|a_{n}|}:\\quad g<1\\Rightarrow\\text{zbieżny},\\quad g>1\\Rightarrow\\text{rozbieżny}',
            why: 'Pierwiastek stopnia $n$ znosi potęgę o wykładniku $n$, dlatego to kryterium pasuje do wyrazów postaci $\\left(\\ldots\\right)^{n}$.',
            level: 'Studia: analiza, szeregi liczbowe',
            more: [
                'Gdy $g=1$, kryterium nie rozstrzyga i trzeba sięgnąć po inne narzędzie, np. warunek konieczny.',
                'Przykład: $\\sum\\left(\\frac{n}{2n+1}\\right)^{n}$ ma $g=\\frac{1}{2}$, więc jest zbieżny.',
            ],
        },
        'kryterium-porownawcze': {
            name: 'Kryterium porównawcze i ilorazowe',
            tex: '\\lim_{n\\to\\infty}\\frac{a_{n}}{b_{n}}=c,\\ 0<c<\\infty\\ \\Rightarrow\\ \\sum a_{n}\\ \\text{i}\\ \\sum b_{n}\\ \\text{zachowują się tak samo}',
            why: 'Szereg o dodatnich wyrazach porównujemy ze znanym szeregiem, najczęściej $\\sum\\frac{1}{n^{p}}$. Gdy iloraz wyrazów dąży do liczby dodatniej, oba są zbieżne albo oba rozbieżne.',
            level: 'Studia: analiza, szeregi liczbowe',
            more: [
                'Wersja z nierównością: jeśli $0\\le a_{n}\\le b_{n}$ i $\\sum b_{n}$ jest zbieżny, to $\\sum a_{n}$ też jest zbieżny.',
                'Granica $0$ przy zbieżnym $\\sum b_{n}$ też daje zbieżność, a granica $\\infty$ przy rozbieżnym $\\sum b_{n}$ daje rozbieżność.',
            ],
        },
        'kryterium-calkowe': {
            name: 'Kryterium całkowe',
            tex: '\\sum_{n=k}^{\\infty}f(n)\\ \\text{zbieżny}\\iff\\int_{k}^{\\infty}f(x)\\,dx<\\infty',
            why: 'Gdy $f$ jest dodatnia i malejąca, suma wyrazów i pole pod wykresem różnią się o skończoną wielkość, więc oba są skończone albo oba nieskończone.',
            level: 'Studia: analiza, szeregi liczbowe',
            more: [
                'Przykład: $\\int_{2}^{t}\\frac{dx}{x\\ln x}=\\ln(\\ln t)-\\ln(\\ln 2)$ rośnie bez ograniczenia, więc $\\sum\\frac{1}{n\\ln n}$ jest rozbieżny.',
                'To samo kryterium uzasadnia regułę dla $\\sum\\frac{1}{n^{p}}$.',
            ],
        },
        'kryterium-leibniza': {
            name: 'Kryterium Leibniza',
            tex: 'b_{n}>0,\\ b_{n}\\searrow 0\\ \\Rightarrow\\ \\sum(-1)^{n}b_{n}\\ \\text{zbieżny}',
            why: 'W szeregu naprzemiennym kolejne sumy częściowe skaczą raz w górę, raz w dół coraz mniejszymi krokami, więc dążą do granicy.',
            level: 'Studia: analiza, szeregi liczbowe',
            more: [
                'Zbieżność bezwzględna: zbieżny jest szereg z $|a_{n}|$. Warunkowa: sam szereg jest zbieżny, a szereg z $|a_{n}|$ nie.',
                'Przykład: $\\sum\\frac{(-1)^{n}}{n}$ jest zbieżny warunkowo, a $\\sum\\frac{(-1)^{n}}{n^{2}}$ bezwzględnie.',
            ],
        },
        'szereg-taylora': {
            name: 'Wzór Taylora',
            tex: 'f(x)\\approx\\sum_{k=0}^{n}\\frac{f^{(k)}(x_{0})}{k!}(x-x_{0})^{k}',
            why: 'Wielomian Taylora ma w punkcie $x_{0}$ te same wartości pochodnych co funkcja, aż do rzędu $n$, więc blisko $x_{0}$ dobrze ją przybliża. Dla $x_{0}=0$ to wzór Maclaurina.',
            level: 'Studia: analiza, rachunek różniczkowy',
            more: [
                'Przykład: $\\sin x\\approx x-\\frac{x^{3}}{6}+\\frac{x^{5}}{120}$ blisko zera.',
                'Skąd wzór: dzielenie przez $k!$ sprawia, że $k$-ta pochodna składnika $(x-x_{0})^{k}$ w punkcie $x_{0}$ wynosi dokładnie $f^{(k)}(x_{0})$.',
            ],
        },
        'reszta-taylora': {
            name: 'Reszta we wzorze Taylora',
            tex: 'R_{n}(x)=\\frac{f^{(n+1)}(c)}{(n+1)!}(x-x_{0})^{n+1}',
            why: 'Błąd przybliżenia wielomianem Taylora rzędu $n$ jest proporcjonalny do $(x-x_{0})^{n+1}$, więc blisko punktu $x_{0}$ jest bardzo mały.',
            level: 'Studia: analiza, rachunek różniczkowy',
            more: [
                'Liczba $c$ leży gdzieś między $x_{0}$ a $x$ (reszta w postaci Lagrange’a).',
                'Dwa razy bliżej punktu $x_{0}$ błąd spada mniej więcej $2^{n+1}$ razy.',
            ],
        },
        // Etap C4d: równania różniczkowe zwyczajne (js/math-ode.js)
        'rr-rozdzielone': {
            name: 'Równanie o rozdzielonych zmiennych',
            tex: 'y^{\\prime}=f(x)\\,g(y)\\ \\Rightarrow\\ \\int\\frac{dy}{g(y)}=\\int f(x)\\,dx+C',
            why: 'Gdy prawa strona to iloczyn części z samym $x$ i części z samym $y$, przenoszę $y$ do $dy$, a $x$ do $dx$ i całkuję obie strony osobno.',
            level: 'Studia: równania różniczkowe',
            more: [
                'Przykład: $y^{\\prime}=2y$ daje $\\frac{dy}{y}=2\\,dx$, więc $\\ln|y|=2x+C$ i $y=Ce^{2x}$.',
                'Dzielenie przez $g(y)$ gubi rozwiązania z $g(y)=0$; przy $y^{\\prime}=2y$ to $y=0$, które i tak daje stała $C=0$.',
            ],
        },
        'rr-liniowe-1': {
            name: 'Równanie liniowe pierwszego rzędu',
            tex: 'y^{\\prime}+P(x)\\,y=Q(x)',
            why: 'Równanie jest liniowe, gdy $y$ i $y^{\\prime}$ występują tylko w pierwszej potędze i nie są mnożone przez siebie. Rozwiązuje się je czynnikiem całkującym.',
            level: 'Studia: równania różniczkowe',
            more: [
                'Przykład: $y^{\\prime}+y=x$ ma $P(x)=1$ i $Q(x)=x$.',
                'Gdy przy $y^{\\prime}$ stoi liczba albo funkcja, najpierw dzielę przez nią całe równanie.',
            ],
        },
        'rr-czynnik-calkujacy': {
            name: 'Czynnik całkujący',
            tex: '\\mu=e^{\\int P(x)\\,dx},\\qquad (\\mu y)^{\\prime}=\\mu\\,Q(x)',
            why: 'Po pomnożeniu przez $\\mu$ lewa strona $\\mu y^{\\prime}+\\mu P y$ jest dokładnie pochodną iloczynu $\\mu y$, bo $\\mu^{\\prime}=\\mu P$. Wystarczy scałkować i podzielić przez $\\mu$.',
            level: 'Studia: równania różniczkowe',
            more: [
                'Przykład: przy $P(x)=1$ jest $\\mu=e^{x}$, a przy $P(x)=\\frac{1}{x}$ wychodzi $\\mu=x$.',
                'Stałą całkowania w $\\int P\\,dx$ można pominąć: każdy jej wybór daje to samo rozwiązanie.',
            ],
        },
        'rr-charakterystyczne': {
            name: 'Równanie charakterystyczne',
            tex: 'y^{\\prime\\prime}+a\\,y^{\\prime}+b\\,y=0\\ \\Rightarrow\\ r^{2}+a\\,r+b=0',
            why: 'Po wstawieniu $y=e^{rx}$ każda pochodna dokłada czynnik $r$, a $e^{rx}$ się skraca. Dwa różne pierwiastki rzeczywiste dają $y=C_{1}e^{r_{1}x}+C_{2}e^{r_{2}x}$.',
            level: 'Studia: równania różniczkowe',
            more: [
                'Przykład: $y^{\\prime\\prime}+3y^{\\prime}+2y=0$ ma $r^{2}+3r+2=0$, czyli $r_{1}=-2$, $r_{2}=-1$.',
                'Działa tylko przy stałych współczynnikach $a$, $b$.',
            ],
        },
        'rr-pierwiastek-podwojny': {
            name: 'Pierwiastek podwójny równania charakterystycznego',
            tex: '\\Delta=0:\\quad y=\\left(C_{1}+C_{2}x\\right)e^{r_{0}x}',
            why: 'Jeden pierwiastek daje tylko jedno rozwiązanie $e^{r_{0}x}$. Drugie, niezależne, to $xe^{r_{0}x}$.',
            level: 'Studia: równania różniczkowe',
            more: [
                'Przykład: $y^{\\prime\\prime}-4y^{\\prime}+4y=0$ ma $r_{0}=2$, więc $y=(C_{1}+C_{2}x)e^{2x}$.',
            ],
        },
        'rr-pierwiastki-zespolone': {
            name: 'Zespolone pierwiastki równania charakterystycznego',
            tex: 'r=\\alpha\\pm\\beta i:\\quad y=e^{\\alpha x}\\left(C_{1}\\cos\\beta x+C_{2}\\sin\\beta x\\right)',
            why: 'Przy ujemnej delcie pierwiastki są sprzężone. Wzór Eulera zamienia parę $e^{(\\alpha\\pm\\beta i)x}$ na dwie funkcje rzeczywiste: z cosinusem i z sinusem.',
            level: 'Studia: równania różniczkowe',
            more: [
                'Przykład: $y^{\\prime\\prime}+2y^{\\prime}+5y=0$ ma $r=-1\\pm 2i$, więc $y=e^{-x}(C_{1}\\cos 2x+C_{2}\\sin 2x)$.',
            ],
        },
        'rr-przewidywanie': {
            name: 'Metoda przewidywań (współczynników nieoznaczonych)',
            tex: 'y=y_{o}+y_{s}',
            why: 'Rozwiązanie szczególne $y_{s}$ przewiduję w tej samej postaci co prawa strona (wielomian, $e^{\\alpha x}$, sinus i cosinus) z nieznanymi współczynnikami. Gdy $\\alpha+\\beta i$ jest pierwiastkiem równania charakterystycznego, mnożę przewidywanie przez $x$ (rezonans).',
            level: 'Studia: równania różniczkowe',
            more: [
                'Przykład: przy prawej stronie $x$ przewiduję $y_{s}=Ax+B$, przy $e^{x}$ i pierwiastku $r=1$ już $y_{s}=Axe^{x}$.',
                'Przy sinusie albo cosinusie zawsze biorę oba: $A\\cos\\beta x+B\\sin\\beta x$.',
            ],
        },
        'rr-warunki-poczatkowe': {
            name: 'Warunki początkowe (zagadnienie Cauchy’ego)',
            tex: 'y(x_{0})=y_{0},\\quad y^{\\prime}(x_{0})=y_{1}',
            why: 'Rozwiązanie ogólne ma tyle stałych, ile wynosi rząd równania. Każdy warunek daje jedno równanie na stałe, więc razem wyznaczają jedno rozwiązanie szczególne.',
            level: 'Studia: równania różniczkowe',
            more: [
                'Przykład: $y=x-1+Ce^{-x}$ i $y(0)=1$ dają $C-1=1$, czyli $C=2$.',
            ],
        },
        'rr-sprawdzenie': {
            name: 'Sprawdzenie rozwiązania równania różniczkowego',
            tex: 'y\\ \\to\\ y^{\\prime},\\ y^{\\prime\\prime}\\ \\to\\ \\text{lewa strona}=\\text{prawa strona}',
            why: 'Liczę pochodne znalezionej funkcji i wstawiam je do równania. Gdy obie strony są równe dla każdego $x$, rozwiązanie jest dobre.',
            level: 'Studia: równania różniczkowe',
            more: [
                'Przykład: $y=Ce^{2x}$ ma $y^{\\prime}=2Ce^{2x}=2y$, więc spełnia $y^{\\prime}=2y$.',
            ],
        },
    });

    // Podręcznik (spec 2026-11-23-podrecznik-design.md): działy w kolejności jak w szkole.
    const DZIALY = [
        { id: 'liczby', name: 'Liczby i procenty' },
        { id: 'wyrazenia', name: 'Wyrażenia algebraiczne' },
        { id: 'rownania', name: 'Równania i nierówności' },
        { id: 'funkcje', name: 'Funkcje' },
        { id: 'potegi-log', name: 'Potęgi i logarytmy' },
        { id: 'trygonometria', name: 'Trygonometria' },
        { id: 'ciagi-kombinatoryka', name: 'Ciągi i kombinatoryka' },
        { id: 'granice', name: 'Granice' },
        { id: 'pochodne', name: 'Pochodne' },
        { id: 'calki', name: 'Całki' },
        { id: 'zespolone', name: 'Liczby zespolone' },
        { id: 'macierze', name: 'Macierze i wyznaczniki' },
        { id: 'szeregi', name: 'Szeregi i wzór Taylora' },
        { id: 'rozniczkowe', name: 'Równania różniczkowe' },
        { id: 'chemia', name: 'Chemia' },
    ];
    // id: [dział, poziom (najniższy, na którym uczeń poznaje wzór), słowa do wyszukiwarki, „Spróbuj”, obiecany wynik, powiązane]
    /** @type {Record<string, [string, 'lp'|'lr'|'st', string[], string, string, string[]]>} */
    const HANDBOOK = {
        'chem-bilans': ['chemia', 'lp', ['bilansowanie', 'reakcja', 'współczynniki', 'prawo zachowania masy', 'równanie reakcji'], 'C3H8 + O2 -> CO2 + H2O', 'C₃H₈ + 5O₂ → 3CO₂ + 4H₂O', ['chem-calosc', 'chem-uklad']],
        'chem-calosc': ['chemia', 'lp', ['ułamek we współczynniku', 'mnożenie reakcji', 'bilansowanie'], 'C2H6 + O2 -> CO2 + H2O', '2C₂H₆ + 7O₂ → 4CO₂ + 6H₂O', ['chem-bilans']],
        'chem-uklad': ['chemia', 'st', ['metoda algebraiczna', 'układ równań', 'bilansowanie', 'redoks'], 'KMnO4 + HCl -> KCl + MnCl2 + Cl2 + H2O', '2KMnO₄ + 16HCl → 2KCl + 2MnCl₂ + 5Cl₂ + 8H₂O', ['chem-bilans', 'chem-calosc']],
        'chem-stopnie': ['chemia', 'lr', ['stopień utlenienia', 'stopnie utlenienia', 'elektroujemność', 'nadtlenek', 'redoks'], 'stopnie utlenienia K2Cr2O7', 'K +I, Cr +VI, O −II', ['chem-redoks', 'chem-bilans', 'chem-elektrony']],
        'chem-redoks': ['chemia', 'lr', ['redoks', 'utlenianie', 'redukcja', 'utleniacz', 'reduktor', 'dysproporcjonowanie'], 'stopnie utlenienia Cu + HNO3 -> Cu(NO3)2 + NO + H2O', 'Cu: 0 → +II (utlenianie), N: +V → +II (redukcja)', ['chem-stopnie', 'chem-elektrony', 'chem-uklad']],
        'chem-elektrony': ['chemia', 'lr', ['bilans elektronowy', 'elektrony', 'redoks', 'utlenianie', 'redukcja'], 'KMnO4 + HCl -> KCl + MnCl2 + Cl2 + H2O', '2KMnO₄ + 16HCl → 2KCl + 2MnCl₂ + 5Cl₂ + 8H₂O', ['chem-nww', 'chem-redoks', 'chem-stopnie']],
        'chem-nww': ['chemia', 'lr', ['NWW', 'mnożniki', 'bilans elektronowy', 'wspólna wielokrotność', 'redoks'], 'Cu + HNO3 -> Cu(NO3)2 + NO + H2O', '3Cu + 8HNO₃ → 3Cu(NO₃)₂ + 2NO + 4H₂O', ['chem-elektrony', 'chem-polowka', 'chem-bilans']],
        'chem-polowka': ['chemia', 'st', ['jonowo-elektronowo', 'półreakcja', 'środowisko kwaśne', 'środowisko zasadowe', 'środowisko obojętne', 'redoks'], 'MnO4^- + Fe^2+ + H^+ -> Mn^2+ + Fe^3+ + H2O', 'MnO₄⁻ + 5Fe²⁺ + 8H⁺ → Mn²⁺ + 5Fe³⁺ + 4H₂O', ['chem-elektrony', 'chem-nww', 'chem-bilans']],
        'zesp-jednostka': ['zespolone', 'st', ['jednostka urojona', 'potęgi i', 'i kwadrat', 'liczby zespolone'], 'i^2025', 'i', ['zesp-dzialania', 'zesp-de-moivre']],
        'zesp-dzialania': ['zespolone', 'st', ['liczby zespolone', 'mnożenie zespolonych', 'dodawanie zespolonych', 'Re', 'Im', 'część rzeczywista', 'część urojona'], '(2+3i)*(4-5i)', '23 + 2i', ['zesp-jednostka', 'zesp-dzielenie', 'zesp-sprzezenie']],
        'zesp-sprzezenie': ['zespolone', 'st', ['sprzężenie', 'liczba sprzężona', 'conj', 'zespolone'], 'sprzężenie 3+4i', '3 − 4i', ['zesp-dzielenie', 'zesp-modul']],
        'zesp-dzielenie': ['zespolone', 'st', ['dzielenie liczb zespolonych', 'iloraz zespolonych', 'sprzężenie mianownika'], '1/(1+i)', '1/2 − 1/2 · i', ['zesp-sprzezenie', 'zesp-dzialania']],
        'zesp-modul': ['zespolone', 'st', ['moduł', 'moduł liczby zespolonej', 'wartość bezwzględna zespolonej', '|z|'], '|3+4i|', '5', ['zesp-argument', 'zesp-trygonometryczna']],
        'zesp-argument': ['zespolone', 'st', ['argument', 'argument główny', 'arg', 'kąt liczby zespolonej'], 'argument 1+i', 'π/4 (45°)', ['zesp-modul', 'zesp-trygonometryczna']],
        'zesp-trygonometryczna': ['zespolone', 'st', ['postać trygonometryczna', 'postać wykładnicza', 'wzór Eulera', 'zespolone'], 'postać trygonometryczna 1+i', '√2 · (cos(π/4) + i · sin(π/4))', ['zesp-modul', 'zesp-argument', 'zesp-de-moivre']],
        'zesp-de-moivre': ['zespolone', 'st', ['de Moivre', 'wzór de Moivre\'a', 'potęga liczby zespolonej', 'zespolone'], '(1+i)^6', '−8i', ['zesp-trygonometryczna', 'zesp-pierwiastki']],
        'zesp-pierwiastki': ['zespolone', 'st', ['pierwiastki zespolone', 'pierwiastki n-tego stopnia', 'de Moivre', 'pierwiastek z liczby ujemnej'], 'pierwiastki 3 stopnia z -8', 'w₀ = 1 + √3 · i, w₁ = −2, w₂ = 1 − √3 · i', ['zesp-de-moivre', 'zesp-trygonometryczna']],
        'zesp-kwadratowe': ['zespolone', 'st', ['równanie kwadratowe w C', 'ujemna delta', 'pierwiastki zespolone równania', 'zespolone'], 'x^2 + 2x + 5 = 0 w C', 'x₁ = −1 − 2i, x₂ = −1 + 2i', ['delta', 'zesp-jednostka', 'zesp-sprzezenie']],
        'macierz-dodawanie': ['macierze', 'st', ['macierze', 'dodawanie macierzy', 'odejmowanie macierzy', 'algebra liniowa'], '[[1, 2], [3, 4]] + [[5, 6], [7, 8]]', '[[6, 8], [10, 12]]', ['macierz-skalar', 'macierz-mnozenie']],
        'macierz-skalar': ['macierze', 'st', ['mnożenie przez skalar', 'mnożenie macierzy przez liczbę', 'macierze'], '3 * [[1, -2], [0, 4]]', '[[3, −6], [0, 12]]', ['macierz-dodawanie', 'macierz-mnozenie']],
        'macierz-mnozenie': ['macierze', 'st', ['mnożenie macierzy', 'iloczyn macierzy', 'wiersz razy kolumna', 'macierze'], '[[1, 2], [3, 4]] * [[5, 6], [7, 8]]', '[[19, 22], [43, 50]]', ['macierz-dodawanie', 'macierz-potega', 'macierz-odwrotna']],
        'macierz-potega': ['macierze', 'st', ['potęga macierzy', 'potęgowanie macierzy', 'macierz do kwadratu'], '[[1, 2], [3, 4]]^2', '[[7, 10], [15, 22]]', ['macierz-mnozenie', 'macierz-odwrotna']],
        'macierz-transpozycja': ['macierze', 'st', ['transpozycja', 'macierz transponowana', 'A^T', 'macierze'], '[[1, 2, 3], [4, 5, 6]]^T', '[[1, 4], [2, 5], [3, 6]]', ['macierz-slad', 'macierz-odwrotna']],
        'macierz-slad': ['macierze', 'st', ['ślad', 'ślad macierzy', 'trace', 'tr', 'główna przekątna'], 'tr([[1, 2], [3, 4]])', '5', ['macierz-transpozycja', 'macierz-wyznacznik-2x2']],
        'macierz-wyznacznik-2x2': ['macierze', 'lr', ['wyznacznik', 'det', 'wyznacznik 2x2', 'macierze'], 'det([[1, 2], [3, 4]])', '−2', ['macierz-sarrus', 'macierz-odwrotna', 'cramer']],
        'macierz-sarrus': ['macierze', 'st', ['reguła Sarrusa', 'Sarrus', 'wyznacznik 3x3', 'det'], 'det([[1, 2, 3], [0, 4, 5], [1, 0, 6]])', '22', ['macierz-wyznacznik-2x2', 'macierz-laplace']],
        'macierz-laplace': ['macierze', 'st', ['rozwinięcie Laplace\'a', 'Laplace', 'minor', 'dopełnienie algebraiczne', 'wyznacznik'], 'det([[2, 0, 0], [3, 5, 0], [1, 4, -2]])', '−20', ['macierz-sarrus', 'macierz-wyznacznik-2x2', 'macierz-operacje-wierszowe']],
        'macierz-operacje-wierszowe': ['macierze', 'st', ['eliminacja Gaussa', 'Gauss', 'operacje elementarne', 'postać schodkowa', 'macierz rozszerzona'], 'gauss [[2, 1 | 5], [1, -1 | 1]]', 'x₁ = 2, x₂ = 1', ['macierz-rzad', 'macierz-odwrotna', 'cramer']],
        'macierz-odwrotna': ['macierze', 'st', ['macierz odwrotna', 'odwrotna', 'Gauss-Jordan', 'macierz osobliwa', 'A^-1'], 'odwrotna [[1, 2], [3, 4]]', '[[−2, 1], [3/2, −1/2]]', ['macierz-wyznacznik-2x2', 'macierz-operacje-wierszowe', 'macierz-mnozenie']],
        'macierz-rzad': ['macierze', 'st', ['rząd macierzy', 'rank', 'Kronecker-Capelli', 'postać schodkowa', 'układ sprzeczny', 'układ nieoznaczony'], 'rząd [[1, 2, 3], [4, 5, 6], [7, 8, 9]]', '2', ['macierz-operacje-wierszowe', 'cramer']],
        'szereg-warunek-konieczny': ['szeregi', 'st', ['warunek konieczny', 'szereg rozbieżny', 'wyrazy nie dążą do zera', 'szeregi'], 'zbieżność szeregu n/(n+1)', 'rozbieżny', ['szereg-p', 'szereg-geometryczny']],
        'szereg-geometryczny': ['szeregi', 'lr', ['szereg geometryczny', 'suma szeregu geometrycznego', 'iloraz q', 'szeregi'], 'sum(n=0..inf, (1/2)^n)', '2', ['szereg-warunek-konieczny', 'kryterium-dalemberta']],
        'szereg-p': ['szeregi', 'st', ['szereg harmoniczny', 'szereg Dirichleta', 'p-szereg', '1/n^p', 'szeregi'], 'zbieżność szeregu 1/n^2', 'zbieżny', ['kryterium-porownawcze', 'kryterium-calkowe']],
        'szereg-teleskopowy': ['szeregi', 'st', ['szereg teleskopowy', 'suma szeregu', 'ułamki proste', 'szeregi'], 'Σ(n=1..∞) 1/(n(n+1))', '1', ['szereg-geometryczny', 'ulamki-proste']],
        'kryterium-dalemberta': ['szeregi', 'st', ['kryterium d\'Alemberta', 'd\'Alembert', 'kryterium ilorazowe', 'silnia', 'zbieżność szeregu'], 'zbieżność szeregu n!/n^n', 'zbieżny', ['kryterium-cauchyego', 'szereg-geometryczny']],
        'kryterium-cauchyego': ['szeregi', 'st', ['kryterium Cauchy\'ego', 'kryterium pierwiastkowe', 'zbieżność szeregu'], 'zbieżność szeregu (n/(2n+1))^n', 'zbieżny', ['kryterium-dalemberta', 'szereg-warunek-konieczny']],
        'kryterium-porownawcze': ['szeregi', 'st', ['kryterium porównawcze', 'kryterium ilorazowe', 'porównanie szeregów', 'zbieżność szeregu'], 'zbieżność szeregu (n+1)/(n^3+2)', 'zbieżny', ['szereg-p', 'kryterium-calkowe']],
        'kryterium-calkowe': ['szeregi', 'st', ['kryterium całkowe', 'całka niewłaściwa', '1/(n ln n)', 'zbieżność szeregu'], 'zbieżność szeregu 1/(n ln n)', 'rozbieżny', ['szereg-p', 'kryterium-porownawcze']],
        'kryterium-leibniza': ['szeregi', 'st', ['kryterium Leibniza', 'szereg naprzemienny', 'zbieżność warunkowa', 'zbieżność bezwzględna'], 'zbieżność szeregu (-1)^n/n', 'zbieżny warunkowo', ['szereg-p', 'kryterium-dalemberta']],
        'szereg-taylora': ['szeregi', 'st', ['szereg Taylora', 'wzór Taylora', 'szereg Maclaurina', 'wielomian Taylora', 'rozwinięcie'], 'szereg Taylora sin(x) do rzędu 5', 'x − x^3/6 + x^5/120', ['reszta-taylora', 'pochodna-potegi']],
        'reszta-taylora': ['szeregi', 'st', ['reszta Lagrange\'a', 'błąd przybliżenia', 'reszta Taylora'], 'szereg Maclaurina e^x do rzędu 4', '1 + x + x^2/2 + x^3/6 + x^4/24', ['szereg-taylora']],
        'rr-rozdzielone': ['rozniczkowe', 'st', ['równanie różniczkowe', 'rozdzielone zmienne', 'rozdzielenie zmiennych', 'y\'', 'ODE'], "y' = 2y", 'y = C · e^(2x)', ['rr-sprawdzenie', 'rr-liniowe-1', 'tablica-calek']],
        'rr-liniowe-1': ['rozniczkowe', 'st', ['równanie liniowe pierwszego rzędu', 'równanie różniczkowe liniowe', 'P(x)', 'Q(x)'], "y' + y = x", 'y = x + C · e^(−x) − 1', ['rr-czynnik-calkujacy', 'rr-rozdzielone']],
        'rr-czynnik-calkujacy': ['rozniczkowe', 'st', ['czynnik całkujący', 'mnożnik', 'równanie liniowe', 'równanie różniczkowe'], "y' + y = x, y(0) = 1", 'y = x + 2 · e^(−x) − 1', ['rr-liniowe-1', 'rr-warunki-poczatkowe', 'pochodna-iloczynu']],
        'rr-charakterystyczne': ['rozniczkowe', 'st', ['równanie charakterystyczne', 'równanie drugiego rzędu', 'stałe współczynniki', 'y\'\''], "y'' + 3y' + 2y = 0", 'y = C₁ · e^(−2x) + C₂ · e^(−x)', ['rr-pierwiastek-podwojny', 'rr-pierwiastki-zespolone', 'delta']],
        'rr-pierwiastek-podwojny': ['rozniczkowe', 'st', ['pierwiastek podwójny', 'delta równa zero', 'równanie charakterystyczne'], "y'' - 4y' + 4y = 0", 'y = e^(2x) · (C₁ + C₂x)', ['rr-charakterystyczne', 'wzor-x0']],
        'rr-pierwiastki-zespolone': ['rozniczkowe', 'st', ['pierwiastki zespolone', 'ujemna delta', 'drgania', 'równanie charakterystyczne'], "y'' + 2y' + 5y = 0", 'y = e^(−x) · (C₁ · cos(2x) + C₂ · sin(2x))', ['rr-charakterystyczne', 'zesp-kwadratowe']],
        'rr-przewidywanie': ['rozniczkowe', 'st', ['metoda przewidywań', 'współczynniki nieoznaczone', 'rozwiązanie szczególne', 'równanie niejednorodne', 'rezonans'], "y'' - 3y' + 2y = e^x", 'y = C₁ · e^x + C₂ · e^(2x) − x · e^x', ['rr-charakterystyczne', 'rr-warunki-poczatkowe']],
        'rr-warunki-poczatkowe': ['rozniczkowe', 'st', ['warunki początkowe', 'zagadnienie Cauchy\'ego', 'rozwiązanie szczególne', 'stałe C'], "y'' + 3y' + 2y = 0, y(0) = 1, y'(0) = 0", 'y = 2 · e^(−x) − e^(−2x)', ['rr-charakterystyczne', 'rr-czynnik-calkujacy']],
        'rr-sprawdzenie': ['rozniczkowe', 'st', ['sprawdzenie rozwiązania', 'podstawienie do równania', 'równanie różniczkowe'], "y' = 2y", 'y = C · e^(2x)', ['rr-rozdzielone', 'rr-charakterystyczne']],
        e: ['granice', 'st', ['liczba e', 'jeden do nieskończoności', 'granica ciągu'], 'lim n→∞ (1-1/n)^n', '1/e', ['nieoznaczone', 'ln1u', 'potega-ilorazu', 'e-skrocony']],
        sprzezenie: ['granice', 'lp', ['sprzężenie', 'mnożenie przez sprzężenie', 'nieskończoność minus nieskończoność', 'pierwiastki'], 'lim n→∞ (sqrt(2n+5)-sqrt(2n+1))', '0', ['roznica-kwadratow', 'roznica-szescianow', 'nieoznaczone']],
        'roznica-szescianow': ['wyrazenia', 'lr', ['sześciany', 'pierwiastek trzeciego stopnia', 'wzory skróconego mnożenia'], 'lim n→∞ (∛(n^3+8n^2)-∛(n^3+2n^2))', '2', ['sprzezenie', 'roznica-czwartych', 'suma-szescianow']],
        'suma-szescianow': ['wyrazenia', 'lr', ['suma sześcianów', 'sześciany', 'wzory skróconego mnożenia', 'rozkład na czynniki'], 'rozłóż x^3 + 8', '(x + 2)(x² − 2x + 4)', ['roznica-szescianow', 'wylaczanie-przed-nawias', 'delta']],
        'roznica-czwartych': ['wyrazenia', 'st', ['czwarte potęgi', 'pierwiastek czwartego stopnia'], 'lim n→∞ (∜(n^4+7n^3)-∜(n^4-n^3))', '2', ['roznica-szescianow', 'sprzezenie']],
        'pierwiastek-z-kwadratu': ['wyrazenia', 'lp', ['wartość bezwzględna', 'moduł', 'pierwiastek z kwadratu'], 'lim x→-∞ x/sqrt(3x^2+5)', '−√3/3', ['sprzezenie', 'wartosc-bezwzgledna']],
        'log-iloraz': ['potegi-log', 'lp', ['logarytm ilorazu', 'różnica logarytmów', 'log'], 'lim n→∞ (log_2(8n+1)-log_2(n+6))', '3', ['definicja-logarytmu']],
        'potega-iloczynu': ['potegi-log', 'lp', ['potęga iloczynu', 'mnożenie potęg', 'dodawanie wykładników', 'nawias do potęgi'], 'lim n→∞ ((3n+1)^2(4n+5))/((2n+3)^2(3n+4))', '3', ['potega-ilorazu', 'granica-najwyzsza-potega']],
        'potega-ilorazu': ['potegi-log', 'lp', ['potęga ilorazu', 'potęga ułamka', 'działania na potęgach'], 'lim n→∞ (n+3)^(2n^2+12n)/(n^2+6n)^(n^2+6n)', 'e⁹', ['e']],
        sinu: ['granice', 'st', ['sinus', 'granica specjalna', 'sin x przez x'], 'lim x→0 sin(3x)/x', '3', ['tgu', 'arcsinu', 'arctgu', 'lhospital']],
        ln1u: ['granice', 'st', ['logarytm naturalny', 'granica specjalna', 'ln'], 'lim x→0 ln(1+2x)/x', '2', ['eu', 'e']],
        eu: ['granice', 'st', ['funkcja wykładnicza', 'granica specjalna', 'e do x'], 'lim x→0 (e^x-1)/x', '1', ['ln1u', 'e']],
        lhospital: ['granice', 'st', ['de l\'Hospital', 'reguła de l\'Hospitala', 'zero przez zero', 'pochodne'], 'lim x→0 sin(3x)/x', '3', ['nieoznaczone', 'sinu', 'tablica-pochodnych']],
        nieoznaczone: ['granice', 'st', ['symbol nieoznaczony', 'zero przez zero', 'nieskończoność przez nieskończoność'], 'lim x→0 sin(3x)/x', '3', ['lhospital', 'e', 'sprzezenie']],
        delta: ['rownania', 'lp', ['delta', 'wyróżnik', 'równanie kwadratowe', 'trójmian'], 'rozwiąż x^2 - 5x + 6 = 0', 'x₁ = 2, x₂ = 3', ['wzory-x12', 'wzor-x0', 'postac-iloczynowa', 'nierownosc-kwadratowa', 'wzory-viete']],
        'wzory-x12': ['rownania', 'lp', ['pierwiastki trójmianu', 'miejsca zerowe', 'równanie kwadratowe', 'x1 x2'], 'rozwiąż x^2 - 2x - 1 = 0', 'x₁ = 1 − √2, x₂ = 1 + √2', ['delta', 'wzor-x0', 'postac-iloczynowa']],
        'wzor-x0': ['rownania', 'lp', ['pierwiastek podwójny', 'delta równa zero', 'jedno rozwiązanie'], 'rozwiąż x^2 - 4x + 4 = 0', 'x = 2', ['delta', 'wzory-x12', 'kwadrat-sumy']],
        bezout: ['rownania', 'lr', ['twierdzenie Bezouta', 'wielomian', 'pierwiastek wielomianu', 'dzielniki wyrazu wolnego'], 'rozwiąż x^3-6x^2+11x-6=0', 'x₁ = 1, x₂ = 2, x₃ = 3', ['postac-iloczynowa', 'delta', 'schemat-hornera']],
        'roznica-kwadratow': ['wyrazenia', 'lp', ['różnica kwadratów', 'wzory skróconego mnożenia', 'rozkład na czynniki'], 'rozłóż x^2 - 9', '(x − 3)(x + 3)', ['kwadrat-sumy', 'sprzezenie', 'postac-iloczynowa']],
        'wylaczanie-przed-nawias': ['wyrazenia', 'lp', ['wyłączanie przed nawias', 'wspólny czynnik', 'rozkład na czynniki'], 'rozłóż x^3-x', 'x(x − 1)(x + 1)', ['grupowanie-wyrazow', 'roznica-kwadratow', 'postac-iloczynowa']],
        'grupowanie-wyrazow': ['wyrazenia', 'lp', ['grupowanie wyrazów', 'grupowanie', 'rozkład na czynniki', 'wielomian czterowyrazowy'], 'rozłóż x^3-2x^2+x-2', '(x − 2)(x² + 1)', ['wylaczanie-przed-nawias', 'roznica-kwadratow', 'bezout']],
        'podstawienie-t-wykladnicze': ['potegi-log', 'lr', ['podstawienie t', 'równanie wykładnicze', 'zamiana zmiennej', 'wspólna podstawa'], 'rozwiąż 4^x - 3*2^x + 2 = 0', 'x₁ = 0, x₂ = 1', ['podstawienie-t', 'rownosc-poteg', 'delta']],
        'podstawienie-t-trygonometryczne': ['trygonometria', 'lr', ['podstawienie t', 'równanie trygonometryczne', 'sinus w kwadracie', 'zamiana zmiennej'], 'rozwiąż 2sin(x)^2 - sin(x) - 1 = 0', 'x = −π/6 + 2kπ lub x = 7π/6 + 2kπ lub x = π/2 + 2kπ, k ∈ ℤ', ['podstawienie-t', 'wartosci-trygonometryczne', 'okresowosc']],
        'podstawienie-t': ['rownania', 'lr', ['podstawienie t', 'równanie dwukwadratowe', 'x do czwartej', 'zamiana zmiennej'], 'rozwiąż x^4-5x^2+4=0', 'x₁ = −2, x₂ = −1, x₃ = 1, x₄ = 2', ['delta', 'wzory-viete', 'postac-iloczynowa']],
        'postac-iloczynowa': ['funkcje', 'lp', ['postać iloczynowa', 'rozkład trójmianu', 'funkcja kwadratowa', 'miejsca zerowe'], 'rozłóż x^2 - 5x + 6', '(x − 2)(x − 3)', ['delta', 'wzory-x12', 'wierzcholek']],
        'kwadrat-sumy': ['wyrazenia', 'lp', ['kwadrat sumy', 'wzory skróconego mnożenia', 'nawias do kwadratu'], 'kroki (x+3)^2', 'x² + 6x + 9', ['roznica-kwadratow', 'wzor-x0', 'kwadrat-roznicy']],
        'kwadrat-roznicy': ['wyrazenia', 'lp', ['kwadrat różnicy', 'wzory skróconego mnożenia', 'nawias do kwadratu', 'rozkład na czynniki'], 'rozłóż x^2 - 6x + 9', '(x − 3)²', ['kwadrat-sumy', 'roznica-kwadratow', 'wzor-x0']],
        styczna: ['pochodne', 'lr', ['styczna', 'równanie stycznej', 'pochodna w punkcie', 'nachylenie'], 'styczna x^2 w x=1', 'y = 2x − 1', ['pochodna-potegi', 'tablica-pochodnych']],
        'pochodna-potegi': ['pochodne', 'lr', ['pochodna potęgi', 'pochodna x do n', 'różniczkowanie'], 'pochodna 5x^3', 'f′(x) = 15x²', ['tablica-pochodnych', 'pochodna-iloczynu', 'calka-potegi']],
        'pochodna-z-definicji': ['pochodne', 'st', ['definicja pochodnej', 'iloraz różnicowy', 'z definicji', 'pochodna w punkcie', 'f\'(a)'], 'pochodna z definicji x^2', 'f′(x) = 2x', ['pochodna-potegi', 'sprzezenie', 'suma-na-iloczyn']],
        'pochodna-iloczynu': ['pochodne', 'lr', ['pochodna iloczynu', 'iloczyn funkcji', 'różniczkowanie'], 'pochodna x^2*e^x', 'f′(x) = 2x · e^x + x² · e^x', ['pochodna-ilorazu', 'pochodna-potegi', 'przez-czesci']],
        'pochodna-ilorazu': ['pochodne', 'lr', ['pochodna ilorazu', 'pochodna ułamka', 'różniczkowanie'], 'pochodna x/(x+1)', 'f′(x) = 1/(x + 1)²', ['pochodna-iloczynu', 'pochodna-potegi']],
        'pochodna-zlozona': ['pochodne', 'st', ['pochodna funkcji złożonej', 'pochodna wewnętrzna', 'reguła łańcuchowa'], 'pochodna sin(x^2)', 'f′(x) = 2x · cos(x²)', ['tablica-pochodnych', 'pochodna-iloczynu']],
        'tablica-pochodnych': ['pochodne', 'lr', ['tablica pochodnych', 'pochodne funkcji elementarnych', 'sin', 'cos', 'ln', 'e do x'], 'pochodna ln(x^2+1)', 'f′(x) = 2x/(x² + 1)', ['pochodna-potegi', 'pochodna-zlozona', 'tablica-calek']],
        'calka-potegi': ['calki', 'st', ['całka potęgi', 'całka x do n', 'funkcja pierwotna'], 'całka x^2 od 0 do 1', '1/3', ['tablica-calek', 'pochodna-potegi', 'newton-leibniz']],
        'tablica-calek': ['calki', 'st', ['tablica całek', 'całki elementarne', 'funkcja pierwotna'], 'całka sin(x) od 0 do π', '2', ['calka-potegi', 'tablica-pochodnych', 'przez-czesci']],
        'calka-arctg': ['calki', 'st', ['arcus tangens', 'arctg', 'całka wymierna'], 'całka 1/(x^2+4)', 'arctg(x/2)/2 + C', ['tablica-calek']],
        'calka-cykliczna': ['calki', 'st', ['całka cykliczna', 'e do x razy sinus', 'dwa razy przez części', 'całka wraca'], 'całka e^x*sin(x)', 'e^x · sin(x)/2 − e^x · cos(x)/2 + C', ['przez-czesci', 'tablica-calek']],
        'pole-miedzy-krzywymi': ['calki', 'lr', ['pole między krzywymi', 'pole pod wykresem', 'pole obszaru', 'punkty przecięcia', 'całka oznaczona'], 'pole między x^2 i x', '1/6', ['newton-leibniz', 'calka-potegi']],
        'przez-czesci': ['calki', 'st', ['całkowanie przez części', 'całka iloczynu'], 'całka x*sin(x)', 'sin(x) − x · cos(x) + C', ['pochodna-iloczynu', 'tablica-calek']],
        'newton-leibniz': ['calki', 'st', ['całka oznaczona', 'Newton-Leibniz', 'pole pod wykresem', 'granice całkowania'], 'całka 1/x od 1 do e', '1', ['calka-potegi', 'tablica-calek']],
        'sin-kwadrat': ['trygonometria', 'lr', ['sinus do kwadratu', 'cosinus podwojonego kąta', 'tożsamości trygonometryczne'], 'całka sin(x)^2', 'x/2 − sin(2x)/4 + C', ['cos-kwadrat', 'tg-kwadrat']],
        'cos-kwadrat': ['trygonometria', 'lr', ['cosinus do kwadratu', 'cosinus podwojonego kąta', 'tożsamości trygonometryczne'], 'całka cos(x)^2', 'x/2 + sin(2x)/4 + C', ['sin-kwadrat', 'tg-kwadrat']],
        wierzcholek: ['funkcje', 'lp', ['wierzchołek paraboli', 'postać kanoniczna', 'funkcja kwadratowa', 'p q'], 'wierzchołek x^2 - 4x + 3', 'W = (2, −1)', ['postac-iloczynowa', 'delta', 'nierownosc-kwadratowa']],
        'definicja-logarytmu': ['potegi-log', 'lp', ['logarytm', 'definicja logarytmu', 'log', 'podstawa logarytmu'], 'rozwiąż log(x) = 2', 'x = 100', ['log-iloraz']],
        'tg-kwadrat': ['trygonometria', 'lr', ['tangens do kwadratu', 'jedynka trygonometryczna', 'tożsamości trygonometryczne'], 'całka tan(x)^2', 'tg(x) − x + C', ['sin-kwadrat', 'cos-kwadrat']],
        tgu: ['granice', 'st', ['tangens', 'granica specjalna', 'tg x przez x'], 'lim x→0 tan(2x)/x', '2', ['sinu', 'arctgu']],
        arcsinu: ['granice', 'st', ['arcus sinus', 'granica specjalna', 'arcsin'], 'lim x→0 arcsin(2x)/x', '2', ['sinu', 'arctgu']],
        arctgu: ['granice', 'st', ['arcus tangens', 'granica specjalna', 'arctg'], 'lim x→0 arctg(3x)/x', '3', ['tgu', 'arcsinu', 'calka-arctg']],
        sinhu: ['granice', 'st', ['sinus hiperboliczny', 'granica specjalna', 'sinh x przez x'], 'lim x→0 sinh(x)/x', '1', ['sinu', 'tghu', 'definicja-hiperbolicznych']],
        tghu: ['granice', 'st', ['tangens hiperboliczny', 'granica specjalna', 'tgh x przez x', 'tanh x przez x'], 'lim x→0 tgh(x)/x', '1', ['tgu', 'sinhu', 'definicja-hiperbolicznych']],
        'definicja-hiperbolicznych': ['granice', 'st', ['funkcje hiperboliczne', 'sinh', 'cosh', 'tgh', 'tanh', 'definicja wykładnicza'], 'lim x→∞ tanh(x)', '1', ['sinhu', 'tghu', 'granica-wykladnicza']],
        'liczba-przeciwna': ['granice', 'lr', ['liczba przeciwna', 'minus x', 'x do minus nieskończoności', 'pierwiastek z −x'], 'lim x→-∞ sqrt(1-x)/sqrt(4-x)', '1', ['pierwiastek-z-kwadratu', 'granica-najwyzsza-potega', 'pierwiastek-iloczynu']],
        'znak-trojmianu': ['rownania', 'lp', ['delta ujemna', 'brak miejsc zerowych', 'znak trójmianu', 'parabola nad osią'], 'rozwiąż x^2 + 1 > 0', 'x ∈ ℝ', ['nierownosc-kwadratowa', 'delta', 'wzor-x0']],
        'nierownosc-kwadratowa': ['rownania', 'lp', ['nierówność kwadratowa', 'parabola', 'znak trójmianu', 'przedział'], 'rozwiąż x^2 - 4 < 0', 'x ∈ (−2, 2)', ['delta', 'wzory-x12', 'wierzcholek', 'odwracanie-znaku']],
        'uklad-podstawianie': ['rownania', 'lp', ['układ równań', 'metoda podstawiania', 'dwie niewiadome'], 'rozwiąż 2x + y = 7, x - y = 2', 'x = 3, y = 1', ['uklad-przeciwne']],
        'uklad-przeciwne': ['rownania', 'lp', ['układ równań', 'przeciwne współczynniki', 'metoda dodawania', 'dodawanie stronami'], 'rozwiąż 2x + y = 7, x - y = 2', 'x = 3, y = 1', ['uklad-podstawianie']],
        'wartosc-bezwzgledna': ['rownania', 'lp', ['wartość bezwzględna', 'moduł', 'odległość na osi'], 'rozwiąż |x-2| < 3', 'x ∈ (−1, 5)', ['pierwiastek-z-kwadratu', 'nierownosc-kwadratowa']],
        'wartosci-trygonometryczne': ['trygonometria', 'lp', ['sinus', 'cosinus', 'tangens', 'wartości z tablicy', 'kąty 30 45 60'], 'rozwiąż sin(x) = 1/2', 'x = π/6 + 2kπ lub x = 5π/6 + 2kπ, k ∈ ℤ', ['okresowosc', 'sin-kwadrat']],
        'tg-iloraz': ['trygonometria', 'lp', ['tangens', 'sinus przez cosinus', 'sin x = cos x', 'dzielenie przez cosinus'], 'rozwiąż sin(x) = cos(x)', 'x = π/4 + kπ, k ∈ ℤ', ['wartosci-trygonometryczne', 'okresowosc']],
        'rownosc-sinusow': ['trygonometria', 'lr', ['równe sinusy', 'sin a = sin b', 'porównanie kątów', 'równanie trygonometryczne'], 'rozwiąż sin(2x) = sin(x)', 'x = 2kπ lub x = π/3 + 2kπ/3, k ∈ ℤ', ['rownosc-cosinusow', 'okresowosc']],
        'rownosc-cosinusow': ['trygonometria', 'lr', ['równe cosinusy', 'cos a = cos b', 'porównanie kątów', 'równanie trygonometryczne'], 'rozwiąż cos(3x) = cos(x)', 'x = kπ/2, k ∈ ℤ', ['rownosc-sinusow', 'okresowosc']],
        'zbior-wartosci': ['funkcje', 'lp', ['zbiór wartości', 'przeciwdziedzina', 'ZW', 'najmniejsza wartość', 'największa wartość'], 'zbiór wartości 3sin(2x)+1', 'ZW = ⟨−2, 4⟩', ['wierzcholek', 'dziedzina', 'kat-pomocniczy']],
        'kat-pomocniczy': ['trygonometria', 'lr', ['kąt pomocniczy', 'a sin x + b cos x', 'sin x + cos x', 'amplituda', 'zbiór wartości'], 'zbiór wartości sin(x)+cos(x)', 'ZW = ⟨−√2, √2⟩', ['zbior-wartosci', 'jedynka-trygonometryczna']],
        asymptoty: ['funkcje', 'lr', ['asymptota', 'asymptota pionowa', 'asymptota pozioma', 'asymptota ukośna', 'funkcja wymierna'], 'asymptoty (x^2+1)/(x-1)', 'pionowa x = 1; ukośna y = x + 1', ['dziedzina', 'dzielenie-z-reszta']],
        'monotonicznosc-pochodna': ['funkcje', 'lr', ['monotoniczność', 'ekstrema', 'maksimum', 'minimum', 'funkcja rosnąca', 'funkcja malejąca'], 'ekstrema x^3-3x', 'maksimum f(−1) = 2; minimum f(1) = −2', ['pochodna-potegi', 'zbior-wartosci']],
        'parzystosc-funkcji': ['funkcje', 'lr', ['parzystość', 'funkcja parzysta', 'funkcja nieparzysta', 'f(−x)', 'symetria wykresu'], 'parzystość x^3-x', 'Funkcja nieparzysta', ['zlozenie-funkcji', 'dziedzina']],
        'zlozenie-funkcji': ['funkcje', 'lr', ['złożenie funkcji', 'f(g(x))', 'funkcja złożona', 'wstawianie funkcji'], 'f(g(x)) f(x)=x^2, g(x)=2x-1', 'f(g(x)) = 4x² − 4x + 1', ['funkcja-odwrotna', 'parzystosc-funkcji']],
        'suma-arcusow': ['trygonometria', 'lr', ['arcsin + arccos', 'arctg + arcctg', 'suma arcusów', 'funkcje cyklometryczne', 'π/2'], 'uprość arcsin(x)+arccos(x)', 'π/2', ['jedynka-trygonometryczna', 'funkcja-odwrotna']],
        roznowartosciowosc: ['funkcje', 'lr', ['różnowartościowość', 'funkcja różnowartościowa', 'f(x₁) = f(x₂)', 'injekcja', 'kontrprzykład'], 'różnowartościowość x/(x^2+1)', 'Funkcja nie jest różnowartościowa', ['funkcja-odwrotna', 'monotonicznosc-pochodna']],
        'funkcja-odwrotna': ['funkcje', 'lr', ['funkcja odwrotna', 'f⁻¹', 'odwracanie funkcji', 'wyznacz x'], 'funkcja odwrotna 2x+3', 'f⁻¹(x) = (x − 3)/2', ['zlozenie-funkcji', 'obie-strony']],
        'okres-funkcji': ['trygonometria', 'lr', ['okres', 'okres podstawowy', 'okres funkcji', 'NWW okresów', 'okres sumy'], 'okres sin(2x)+cos(3x)', 'T = 2π', ['okresowosc', 'wartosci-trygonometryczne']],
        'jedynka-trygonometryczna': ['trygonometria', 'lp', ['jedynka trygonometryczna', 'sin² + cos²', 'tożsamość', 'upraszczanie'], 'uprość 1-cos(x)^2', 'sin(x)²', ['tg-iloraz', 'sin-podwojony']],
        'kat-potrojony': ['trygonometria', 'lr', ['sinus potrojonego kąta', 'sin 3x', 'cos 3x', 'kąt potrojony'], 'uprość sin(3x) - sin(x)', '2cos(2x) · sin(x)', ['suma-na-iloczyn', 'cos-podwojony', 'sin-podwojony']],
        'cos-podwojony': ['trygonometria', 'lr', ['cosinus podwojonego kąta', 'cos 2x', '1 − 2sin²x', '2cos²x − 1'], 'uprość sin(3x) - sin(x)', '2cos(2x) · sin(x)', ['sin-podwojony', 'kat-potrojony', 'jedynka-trygonometryczna']],
        'sin-podwojony': ['trygonometria', 'lr', ['sinus podwojonego kąta', 'sin 2x', 'wzór na sin 2x', 'tożsamość'], 'uprość sin(2x)/cos(x)', '2sin(x)', ['jedynka-trygonometryczna', 'sin-kwadrat']],
        okresowosc: ['trygonometria', 'lp', ['okres', 'okresowość', 'k całkowite', 'seria rozwiązań', 'równanie trygonometryczne'], 'rozwiąż tg(x) = 1', 'x = π/4 + kπ, k ∈ ℤ', ['wartosci-trygonometryczne']],
        'wezyk': ['rownania', 'lr', ['wężyk', 'siatka znaków', 'nierówność wielomianowa', 'krotność'], 'rozwiąż (x-1)(x-2)(x+3) > 0', 'x ∈ (−3, 1) ∪ (2, +∞)', ['nierownosc-kwadratowa', 'schemat-hornera', 'postac-iloczynowa']],
        gauss: ['rownania', 'lr', ['metoda Gaussa', 'układ trzech równań', 'układ schodkowy', 'eliminacja'], 'rozwiąż x + y + z = 6, x - y + z = 2, x + y - z = 0', 'x = 1, y = 2, z = 3', ['uklad-przeciwne', 'cramer']],
        cramer: ['rownania', 'lr', ['wyznaczniki', 'wzory Cramera', 'układ równań', 'wyznacznik główny'], 'rozwiąż 2x + 3y = 7, x - y = 1', 'x = 2, y = 1', ['uklad-podstawianie', 'uklad-przeciwne']],
        'iloraz-iloczyn': ['rownania', 'lr', ['nierówność wymierna', 'iloraz na iloczyn', 'ułamek nierówność', 'mianownik'], 'rozwiąż (x-1)/(x+2) > 0', 'x ∈ (−∞, −2) ∪ (1, +∞)', ['wezyk', 'dziedzina', 'wspolny-mianownik']],
        'jaki-procent': ['liczby', 'lp', ['ile procent', 'jakim procentem', 'część całości', 'ułamek na procent'], 'kroki ile procent 30 z 120', '25%', ['procent-z-liczby']],
        'procent-z-liczby': ['liczby', 'lp', ['procent', 'procent z liczby', 'część całości'], 'kroki 20% z 150', '30', ['zmiana-o-procent']],
        'zmiana-o-procent': ['liczby', 'lp', ['podwyżka', 'obniżka', 'zmiana o procent', 'rabat', 'VAT'], 'kroki 150 + 20%', '180', ['procent-z-liczby']],
        'e-skrocony': ['granice', 'st', ['wzór skrócony', 'jeden do nieskończoności', 'liczba e', 'granica potęgi'], 'lim n→∞ (1+2/n)^n', 'e²', ['e', 'nieoznaczone']],
        'wzory-viete': ['rownania', 'lr', ['wzory Viète\'a', 'Viete', 'suma i iloczyn', 'odgadywanie rozwiązań'], 'rozwiąż x^2 - 5x + 6 = 0', 'x₁ = 2, x₂ = 3', ['delta', 'postac-iloczynowa']],
        'schemat-hornera': ['rownania', 'lr', ['schemat Hornera', 'dzielenie wielomianu', 'wielomian', 'reszta z dzielenia'], 'rozwiąż x^3-6x^2+11x-6=0', 'x₁ = 1, x₂ = 2, x₃ = 3', ['bezout', 'postac-iloczynowa']],
        'odwracanie-znaku': ['rownania', 'lp', ['odwracanie znaku', 'nierówność liniowa', 'dzielenie przez liczbę ujemną', 'znak nierówności'], 'rozwiąż 5 - 2x ≥ 11', 'x ∈ (−∞, −3⟩', ['nierownosc-kwadratowa']],
        'czesc-wspolna': ['rownania', 'lp', ['układ nierówności', 'część wspólna', 'iloczyn zbiorów', 'przedziały'], 'rozwiąż 2x + 1 > 3; x - 4 < 0', 'x ∈ (1, 4)', ['odwracanie-znaku', 'nierownosc-kwadratowa']],
        'rownanie-wymierne': ['rownania', 'lr', ['równanie wymierne', 'mianownik', 'dziedzina', 'ułamek z x'], 'rozwiąż (x+1)/(x-2) = 3', 'x = 7/2', ['wspolny-mianownik', 'rownanie-z-pierwiastkiem']],
        'rownosc-poteg': ['potegi-log', 'lp', ['równanie wykładnicze', 'wspólna podstawa', 'porównanie wykładników', 'potęgi'], 'rozwiąż 4^x = 2^(x+3)', 'x = 3', ['definicja-logarytmu', 'potega-ilorazu']],
        'rownanie-z-pierwiastkiem': ['rownania', 'lr', ['równanie z pierwiastkiem', 'równanie niewymierne', 'podnoszenie do kwadratu', 'fałszywe rozwiązanie'], 'rozwiąż √(x+3) = x - 3', 'x = 6', ['pierwiastek-z-kwadratu', 'delta']],
        'wspolny-mianownik': ['liczby', 'lp', ['wspólny mianownik', 'dodawanie ułamków', 'odejmowanie ułamków', 'rozszerzanie ułamka'], 'kroki 3/4 - 1/6', '7/12', ['mnozenie-ulamkow', 'dzielenie-ulamkow', 'nwd-nww']],
        'mnozenie-ulamkow': ['liczby', 'lp', ['mnożenie ułamków', 'ułamki zwykłe', 'skracanie'], 'kroki 2/3 * 9/4', '3/2', ['dzielenie-ulamkow', 'wspolny-mianownik']],
        'dzielenie-ulamkow': ['liczby', 'lp', ['dzielenie ułamków', 'odwrotność', 'ułamki zwykłe'], 'kroki 3/5 : 9/10', '2/3', ['mnozenie-ulamkow', 'wspolny-mianownik']],
        'nwd-nww': ['liczby', 'lp', ['NWD', 'NWW', 'największy wspólny dzielnik', 'najmniejsza wspólna wielokrotność', 'czynniki pierwsze'], 'nwd(12, 18)', '6', ['wspolny-mianownik', 'czynniki-pierwsze']],
        'wyrazy-podobne': ['wyrazenia', 'lp', ['wyrazy podobne', 'redukcja', 'upraszczanie', 'porządkowanie'], 'kroki 2(x+3) - (x-1)', 'x + 7', ['opuszczanie-nawiasow', 'przenoszenie']],
        'opuszczanie-nawiasow': ['wyrazenia', 'lp', ['opuszczanie nawiasów', 'mnożenie nawiasu', 'minus przed nawiasem', 'wymnażanie'], 'rozwiąż 2(x+1) - (x-3) = 8', 'x = 3', ['wyrazy-podobne', 'wylaczanie-przed-nawias', 'kwadrat-sumy']],
        przenoszenie: ['rownania', 'lp', ['przenoszenie', 'druga strona', 'zmiana znaku', 'równanie liniowe'], 'rozwiąż 4x + 1 = x + 7', 'x = 2', ['obie-strony', 'wyrazy-podobne']],
        'obie-strony': ['rownania', 'lp', ['obie strony', 'dzielenie obu stron', 'mnożenie obu stron', 'zamiana stron', 'równanie liniowe'], 'rozwiąż 7 = 3 - x', 'x = −4', ['przenoszenie', 'odwracanie-znaku', 'pierwiastkowanie-obu-stron']],
        'pierwiastkowanie-obu-stron': ['rownania', 'lp', ['pierwiastkowanie', 'plus minus', 'x kwadrat równa się', 'dwa rozwiązania'], 'rozwiąż x^2 = 9', 'x₁ = −3, x₂ = 3', ['iloczyn-rowny-zero', 'roznica-kwadratow', 'obie-strony']],
        'iloczyn-rowny-zero': ['rownania', 'lp', ['iloczyn równy zero', 'przyrównanie do zera', 'czynniki', 'postać iloczynowa'], 'rozwiąż x^2 - 3x = 0', 'x₁ = 0, x₂ = 3', ['wylaczanie-przed-nawias', 'postac-iloczynowa', 'skladanie-rozkladu']],
        sprawdzenie: ['rownania', 'lp', ['sprawdzenie', 'lewa i prawa strona', 'L P', 'fałszywe rozwiązanie'], 'rozwiąż 5 = 2x - 7', 'x = 6', ['dziedzina', 'rownanie-z-pierwiastkiem']],
        'wspolczynniki-trojmianu': ['funkcje', 'lp', ['współczynniki', 'trójmian kwadratowy', 'a b c', 'wyraz wolny'], 'rozwiąż x^2 - 2x - 1 = 0', 'x₁ = 1 − √2, x₂ = 1 + √2', ['delta', 'wzory-x12', 'wierzcholek']],
        dziedzina: ['rownania', 'lp', ['dziedzina', 'mianownik różny od zera', 'założenia', 'zastrzeżenie'], 'rozwiąż 1/x = 2', 'x = 1/2', ['rownanie-wymierne', 'rownosc-logarytmow', 'rownanie-z-pierwiastkiem', 'sprawdzenie']],
        'rownosc-logarytmow': ['potegi-log', 'lp', ['równanie logarytmiczne', 'równość logarytmów', 'argument logarytmu', 'ta sama podstawa'], 'rozwiąż log_2(x+3) = log_2(2x)', 'x = 3', ['definicja-logarytmu', 'rownosc-poteg', 'dziedzina']],
        'ulamek-okresowy': ['liczby', 'lp', ['ułamek okresowy', 'okres', 'zamiana na ułamek zwykły'], '0,1(6) na ułamek', '1/6', ['skracanie-ulamka']],
        'liczby-rzymskie': ['liczby', 'lp', ['liczby rzymskie', 'system rzymski', 'cyfry rzymskie'], '2024 na rzymskie', 'MMXXIV', []],
        'prosta-dwa-punkty': ['funkcje', 'lp', ['prosta przez dwa punkty', 'równanie prostej', 'współczynnik kierunkowy', 'funkcja liniowa'], 'prosta przez (1;2) i (3;6)', 'y = 2x', ['odleglosc-punktow', 'srodek-odcinka']],
        'odleglosc-punktow': ['funkcje', 'lp', ['długość odcinka', 'odległość punktów', 'geometria analityczna', 'Pitagoras'], 'odległość (1;2) i (4;6)', '5', ['srodek-odcinka', 'prosta-dwa-punkty', 'pierwiastek-iloczynu']],
        'srodek-odcinka': ['funkcje', 'lp', ['środek odcinka', 'średnia współrzędnych', 'geometria analityczna'], 'środek odcinka (1;2) i (3;4)', 'S = (2, 3)', ['odleglosc-punktow', 'prosta-dwa-punkty']],
        'dzielniki-liczby': ['liczby', 'lp', ['dzielniki', 'podzielność', 'pary dzielników'], 'dzielniki 36', '1, 2, 3, 4, 6, 9, 12, 18, 36', ['liczba-pierwsza', 'czynniki-pierwsze', 'nwd-nww']],
        'liczba-pierwsza': ['liczby', 'lp', ['liczba pierwsza', 'liczba złożona', 'podzielność'], 'czy 91 jest pierwsza', '91 nie jest liczbą pierwszą, bo 91 = 7 · 13', ['dzielniki-liczby', 'czynniki-pierwsze']],
        'log-iloczynu': ['potegi-log', 'lp', ['logarytm iloczynu', 'suma logarytmów', 'równanie logarytmiczne'], 'rozwiąż log(x)+log(x-3)=1', 'x = 5', ['definicja-logarytmu', 'log-iloraz', 'dziedzina']],
        'potega-dodatnia': ['potegi-log', 'lp', ['funkcja wykładnicza', 'potęga dodatnia', 'brak rozwiązań'], 'rozwiąż 2^x<-1', 'Brak rozwiązań', ['rownosc-poteg', 'log-iloczynu']],
        bernoulli: ['ciagi-kombinatoryka', 'lr', ['schemat Bernoulliego', 'prawdopodobieństwo', 'rozkład dwumianowy', 'k sukcesów'], 'schemat Bernoulliego n=5 k=2 p=1/2', 'P = 5/16 ≈ 0,3125', ['symbol-newtona']],
        'czynniki-pierwsze': ['liczby', 'lp', ['czynniki pierwsze', 'liczby pierwsze', 'rozkład liczby', 'dzielniki'], 'rozłóż 84', '2² · 3 · 7', ['nwd-nww']],
        'skladanie-rozkladu': ['wyrazenia', 'lr', ['rozkład wielomianu', 'czynniki', 'wielomian', 'postać iloczynowa'], 'rozłóż x^6 - 64', '(x − 2)(x + 2)(x² − 2x + 4)(x² + 2x + 4)', ['postac-iloczynowa', 'roznica-kwadratow', 'suma-szescianow', 'roznica-szescianow']],
        'granica-najwyzsza-potega': ['granice', 'lr', ['granica w nieskończoności', 'najwyższa potęga', 'wyłączanie najwyższej potęgi', 'iloraz wielomianów', 'skracanie n'], 'lim n→∞ (2n+1)/(6n+5)', '1/3', ['granice-podstawowe', 'wylaczanie-przed-nawias', 'nieoznaczone']],
        'granice-podstawowe': ['granice', 'lr', ['granice podstawowe', 'jeden przez n', 'dąży do zera', 'liczba przez nieskończoność', 'potęga rośnie bez końca'], 'lim n→∞ (n^2+3n+4)/(2n^2+5n+1)', '1/2', ['granica-najwyzsza-potega', 'nieoznaczone']],
        'granica-ciaglosc': ['granice', 'lr', ['podstawianie liczby', 'granica funkcji ciągłej', 'wstawiamy liczbę', 'granica w punkcie', 'ciągłość'], 'lim x→2 (x^2+1)/(x+1)', '5/3', ['nieoznaczone', 'skracanie-czynnika-w-granicy', 'ciaglosc-logarytmu']],
        'skracanie-czynnika-w-granicy': ['granice', 'lr', ['skracanie w granicy', 'zero przez zero', 'wspólny czynnik', 'x różne od a'], 'lim x→4 (x^2-6x+8)/(3x^2-10x-8)', '1/7', ['nieoznaczone', 'granica-ciaglosc', 'skladanie-rozkladu', 'wylaczanie-przed-nawias']],
        'granica-jednostronna': ['granice', 'lr', ['granica jednostronna', 'z prawej', 'z lewej', 'zero plus', 'jeden przez zero'], 'lim x→0+ 1/x', '+∞', ['nieoznaczone', 'granice-podstawowe']],
        'ciaglosc-w-punkcie': ['granice', 'lr', ['ciągłość', 'funkcja ciągła', 'nieciągłość', 'funkcja z kilku wzorów', 'klamra', 'parametr'], 'ciągłość f(x) = x^2 dla x<1; 2x-1 dla x≥1 w punkcie 1', 'Funkcja jest ciągła w x = 1', ['granica-jednostronna', 'granica-ciaglosc', 'skracanie-czynnika-w-granicy']],
        'granica-wykladnicza': ['granice', 'lr', ['funkcja wykładnicza', 'e do x', 'potęga w nieskończoności', '2 do n', 'e do minus x'], 'lim x→∞ e^(-x)', '0', ['granice-podstawowe', 'granica-ciaglosc', 'potega-ilorazu']],
        'granica-sumy': ['granice', 'lr', ['granica sumy', 'granica różnicy', 'suma granic', 'rozbijanie na części'], 'lim n→∞ (sqrt(n^2+9n)-2sqrt(n^2+1)+sqrt(n^2+5n))', '7', ['sprzezenie', 'nieoznaczone', 'granice-podstawowe']],
        'granica-iloczynu': ['granice', 'lr', ['granica iloczynu', 'iloczyn granic', 'mnożenie granic'], 'lim n→∞ (((8n+7)/(2n-3))^(n+1)((2n+5)/(8n-1))^n)', '4e⁵', ['granica-sumy', 'granica-ilorazu', 'e', 'granice-podstawowe']],
        'ulamek-dziesietny': ['wyrazenia', 'lp', ['ułamek dziesiętny', 'zamiana na ułamek zwykły', 'procent na ułamek'], 'lim n→∞ 1000000(1+0.06/n)^n', '1000000e^(3/50)', ['skracanie-ulamka', 'e']],
        'suma-na-iloczyn': ['trygonometria', 'lr', ['różnica sinusów', 'suma sinusów', 'suma cosinusów', 'na iloczyn', 'sin a − sin b'], 'lim t→0 (sin(x+t)-sin(x))/t', 'cos(x)', ['sinu', 'podstawienie-odwrotnosc']],
        'podstawienie-odwrotnosc': ['granice', 'st', ['podstawienie t = 1/x', 'jeden przez x', 'x sin 1/x', 'odwrotność'], 'lim x→∞ x*sin(1/x)', '1', ['sinu', 'podstawienie-w-granicy', 'lhospital']],
        'podstawienie-w-granicy': ['granice', 'st', ['podstawienie w granicy', 'silnia w granicy', 'dowolny ciąg do nieskończoności', 'zamiana zmiennej'], 'lim n→∞ 5/(3+n!)', '0', ['e', 'granice-podstawowe', 'podstawienie-t']],
        'ciag-jako-funkcja': ['granice', 'st', ['granica ciągu', 'ciąg a funkcja', 'zamiana n na x', 'de l\'Hospital dla ciągu'], 'lim n→∞ n^2/e^n', '0', ['lhospital', 'podstawienie-w-granicy', 'granice-podstawowe']],
        'monotonicznosc-ciagu': ['ciagi-kombinatoryka', 'lp', ['monotoniczność', 'ciąg rosnący', 'ciąg malejący', 'różnica kolejnych wyrazów', 'niemalejący', 'nierosnący'], 'monotoniczność (2n+5)/(3n+1)', 'ciąg malejący, ograniczony', ['ograniczonosc-ciagu', 'ciag-arytmetyczny', 'wspolny-mianownik']],
        'ograniczonosc-ciagu': ['ciagi-kombinatoryka', 'st', ['ciąg ograniczony', 'ograniczoność', 'monotoniczny i ograniczony', 'zbieżny'], 'ograniczoność n/(2n+1)', 'ciąg rosnący, ograniczony', ['monotonicznosc-ciagu', 'granice-podstawowe', 'e']],
        'potega-przez-e': ['granice', 'st', ['potęga przez e', 'logarytmowanie', 'e do ln', 'jeden do nieskończoności'], 'lim n→∞ (1+2/n)^n', 'e²', ['e-skrocony', 'lhospital', 'ln1u']],
        'iloraz-poteg': ['liczby', 'lp', ['dzielenie potęg', 'iloraz potęg', 'odejmowanie wykładników'], 'lim n→∞ ((n+3)/(n+1))^(2n)', 'e⁴', ['e', 'potega-ilorazu']],
        'zlota-liczba': ['ciagi-kombinatoryka', 'st', ['złota liczba', 'złoty podział', 'fi', 'wzór Bineta', 'Fibonacci'], 'ciąg 1; 1; 2; 3; 5; 8', 'aₙ = a_(n − 1) + a_(n − 2), kolejny: 13', ['ciag-fibonacciego']],
        'granica-ilorazu': ['granice', 'lr', ['granica ilorazu', 'iloraz granic', 'dzielenie granic', 'arytmetyka granic', 'twierdzenie o arytmetyce granic'], 'lim n→∞ (n+5)/(2n+3)', '1/2', ['granica-sumy', 'granica-iloczynu', 'granica-najwyzsza-potega']],
        'ciaglosc-logarytmu': ['granice', 'lr', ['granica logarytmu', 'logarytm jest ciągły', 'logarytm z granicy'], 'lim n→∞ (log_2(8n+1)-log_2(n+6))', '3', ['granica-ciaglosc', 'definicja-logarytmu', 'granice-podstawowe']],
        'sprawdzenie-calki': ['calki', 'st', ['sprawdzenie całki', 'pochodna wyniku', 'funkcja pierwotna'], 'całka x^2', 'x³/3 + C', ['calka-potegi', 'pochodna-potegi', 'sprawdzenie']],
        'liniowosc-pochodnej': ['pochodne', 'lr', ['stała przed pochodną', 'pochodna sumy', 'liczba przy funkcji', 'różniczkowanie'], 'pochodna 5x^3', 'f′(x) = 15x²', ['pochodna-potegi', 'tablica-pochodnych', 'liniowosc-calki']],
        'liniowosc-calki': ['calki', 'st', ['stała przed całką', 'całka sumy', 'liniowość całki', 'rozbijanie całki'], 'całka 2x+1 od 1 do 3', '10', ['calka-potegi', 'tablica-calek', 'liniowosc-pochodnej']],
        'ulamki-proste': ['calki', 'st', ['ułamki proste', 'całka wymierna', 'rozkład ułamka', 'A i B'], 'całka 1/(x^2-1)', '(1/2)ln|x − 1| − (1/2)ln|x + 1| + C', ['tablica-calek', 'dzielenie-z-reszta', 'skladanie-rozkladu']],
        'podstawienie-w-calce': ['calki', 'st', ['podstawienie', 'całka przez podstawienie', 'nowa zmienna', 'wracam do x'], 'całka (2x+1)^3', '(2x + 1)⁴/8 + C', ['pochodna-zlozona', 'liniowosc-calki', 'tablica-calek']],
        'kolejnosc-dzialan': ['liczby', 'lp', ['kolejność działań', 'nawias najpierw', 'potęga przed mnożeniem', 'mnożenie przed dodawaniem'], 'kroki 2 * (3 + 4)^2', '98', ['wspolny-mianownik', 'mnozenie-ulamkow']],
        'dzielenie-sumy': ['wyrazenia', 'lp', ['dzielenie sumy', 'rozbijanie ułamka', 'każdy wyraz licznika', 'licznik przez mianownik'], 'całka (x^2+1)/x', 'x²/2 + ln|x| + C', ['skracanie-ulamka', 'liniowosc-calki']],
        'usuwanie-niewymiernosci': ['wyrazenia', 'lp', ['usuwanie niewymierności', 'niewymierność z mianownika', 'pierwiastek w mianowniku', 'wymiernianie'], 'lim n→∞ (sqrt(3n^2+17n)-sqrt(3n^2+5n))', '2√3', ['pierwiastek-iloczynu', 'sprzezenie', 'skracanie-ulamka']],
        'skracanie-ulamka': ['wyrazenia', 'lp', ['skracanie ułamka', 'skracanie wyrażenia', 'wspólny czynnik', 'dla x różnego od'], 'uprość (4x^2-1)/(2x-1)', '2x + 1 (dla x ≠ 1/2)', ['nwd-nww', 'roznica-kwadratow', 'skracanie-czynnika-w-granicy']],
        'dzielenie-z-reszta': ['calki', 'st', ['dzielenie wielomianów', 'całość i reszta', 'całka wymierna', 'stopień licznika'], 'całka x^3/(x^2-1)', 'x²/2 + (1/2)ln|x − 1| + (1/2)ln|x + 1| + C', ['ulamki-proste', 'schemat-hornera']],
        'pierwiastek-iloczynu': ['wyrazenia', 'lp', ['pierwiastek z iloczynu', 'wyłączanie spod pierwiastka', 'upraszczanie pierwiastka', 'pierwiastek z delty'], 'uprość √8', '2√2', ['delta', 'sprzezenie', 'pierwiastek-z-kwadratu']],
        'wciaganie-do-nawiasu': ['wyrazenia', 'lp', ['wciąganie liczby do nawiasu', 'ułamek w nawiasie', 'postać iloczynowa'], 'rozłóż 2x^2 - 3x + 1', '(2x − 1)(x − 1)', ['opuszczanie-nawiasow', 'postac-iloczynowa']],
        'znak-ulamka': ['wyrazenia', 'lp', ['minus w ułamku', 'zmiana znaku ułamka', 'minus przed ułamek', 'licznik i mianownik'], 'lim x→5 (x-5)/(3-sqrt(x+4))', '−6', ['skracanie-ulamka', 'sprzezenie', 'obie-strony']],
        'liczba-przy-x': ['rownania', 'lp', ['współczynnik przy x', 'ułamek przy x', 'równanie z ułamkiem'], 'rozwiąż 2x/3 = 4', 'x = 6', ['obie-strony', 'przenoszenie', 'wyrazy-podobne']],
        'symbol-newtona': ['ciagi-kombinatoryka', 'lr', ['symbol Newtona', 'kombinacje', 'n po k', 'dwumian', 'binom', 'silnia'], 'C(5; 2)', '10', ['wariacje', 'permutacje']],
        wariacje: ['ciagi-kombinatoryka', 'lp', ['wariacje', 'wariacje bez powtórzeń', 'kolejność ważna', 'kombinatoryka'], 'V(5; 2)', '20', ['permutacje', 'symbol-newtona']],
        permutacje: ['ciagi-kombinatoryka', 'lp', ['permutacje', 'silnia', 'ustawienia', 'kolejność', 'kombinatoryka'], 'P(5)', '120', ['wariacje', 'symbol-newtona']],
        'suma-poteg': ['ciagi-kombinatoryka', 'lr', ['suma sigma', 'szereg', 'suma kolejnych liczb', 'suma kwadratów', 'Gauss'], 'Σ(k=1..n) k', 'n(n + 1)/2', ['ciag-arytmetyczny', 'granice-podstawowe']],
        'ciag-arytmetyczny': ['ciagi-kombinatoryka', 'lp', ['ciąg arytmetyczny', 'różnica ciągu', 'wzór ogólny ciągu', 'kolejny wyraz'], 'ciąg 2; 5; 8; 11', 'aₙ = 3n − 1, kolejny: 14', ['ciag-geometryczny', 'suma-poteg']],
        'ciag-geometryczny': ['ciagi-kombinatoryka', 'lp', ['ciąg geometryczny', 'iloraz ciągu', 'wzór ogólny ciągu', 'potęga'], 'ciąg 3; 6; 12; 24', 'aₙ = 3 · 2^(n − 1), kolejny: 48', ['ciag-arytmetyczny', 'potega-iloczynu']],
        'ciag-fibonacciego': ['ciagi-kombinatoryka', 'lp', ['ciąg Fibonacciego', 'rekurencja', 'ciąg rekurencyjny', 'suma dwóch poprzednich'], 'ciąg 1; 1; 2; 3; 5', 'aₙ = a_(n − 1) + a_(n − 2), kolejny: 8', ['ciag-arytmetyczny', 'ciag-geometryczny']],
    };
    // „Dopytaj” (spec 2026-12-05-przebudowa-krokow, 6.5): pisane raz na regułę. «a», «f», «g», «u» = wiązania kroku;
    // pytanie z wiązaniem, którego krok nie ma, jest pomijane (lepiej brak pytania niż zły tekst). Trzeci element pytania
    // (opcjonalny) = napisy, z których jeden musi stać w kroku — pytanie o jeden przypadek reguły (1^∞, nie 0/0 ani ∞ − ∞).
    /** @type {Record<string, {prościej?: string, kiedyWolno?: string, skąd?: string, pytania?: ([string, string] | [string, string, string[]])[]}>} */
    const ASK = {
        nieoznaczone: {
            prościej: 'Po wstawieniu wychodzi coś, co nie jest liczbą, np. $1^{\\infty}$ albo $\\frac{0}{0}$. To znak, że trzeba najpierw przekształcić wyrażenie, a dopiero potem liczyć.',
            kiedyWolno: 'Symbol to tylko diagnoza, nie wynik. Nie wolno z niego nic odczytywać, np. $1^{\\infty}$ to nie zawsze 1.',
            pytania: [['Czemu 1^∞ to nie po prostu 1?', 'Podstawa jest tylko blisko 1, a nie równa 1, a wykładnik rośnie. Np. $\\left(1+\\frac{1}{n}\\right)^{n}$ dąży do $e\\approx 2{,}718$, a $\\left(1+\\frac{1}{n^{2}}\\right)^{n}$ dąży do 1. Wynik zależy od tego, co szybciej działa.', ['1^{\\infty}', '1^∞']]],
        },
        e: {
            prościej: 'Gdy podstawa to $1+\\frac{1}{\\text{coś dużego}}$, a wykładnik to dokładnie to samo coś, całość dąży do liczby $e\\approx 2{,}718$.',
            kiedyWolno: 'Tylko gdy w mianowniku ułamka i w wykładniku stoi to samo wyrażenie, a ono dąży do $\\infty$ albo $-\\infty$.',
            skąd: 'Z procentu składanego: $\\left(1+\\frac{1}{n}\\right)^{n}$ to kwota po roku, gdy odsetki dopisuje się $n$ razy. Im częściej, tym bliżej $e$.',
            pytania: [
                ['Co tu jest aₙ?', 'Tutaj $a_n$ to «a». Właśnie to wyrażenie ma stać w mianowniku pod jedynką i w wykładniku.'],
                ['Po co mnożyć wykładnik przez 1?', 'Wzór na $e$ działa tylko, gdy wykładnik to dokładnie $a_n$. Mnożymy przez $a_n\\cdot\\frac{1}{a_n}=1$, więc wartość się nie zmienia, a w środku pojawia się potrzebna postać.'],
            ],
        },
        'e-skrocony': {
            prościej: 'Zamiast przerabiać podstawę, od razu liczymy jedną granicę: wykładnik razy (podstawa minus 1). Wynik to $e$ do tej granicy.',
            kiedyWolno: 'Tylko przy symbolu $1^{\\infty}$: podstawa dąży do 1, a wykładnik do $\\pm\\infty$.',
            pytania: [['Co tu jest f, a co g?', 'Podstawa $f$ to «f», a wykładnik $g$ to «g». Liczymy granicę $g\\cdot(f-1)$.']],
        },
        'potega-przez-e': {
            prościej: 'Każdą potęgę $a^{b}$ można zapisać jako $e^{b\\ln a}$. Wtedy zmienny wykładnik staje się zwykłym mnożnikiem.',
            kiedyWolno: 'Gdy podstawa jest dodatnia (logarytm istnieje). Przy granicy $1^{\\infty}$ podstawa jest blisko 1, więc dodatnia.',
            skąd: 'Z definicji logarytmu naturalnego: $e^{\\ln a}=a$. Podnosimy obie strony do potęgi $b$ i korzystamy z potęgi potęgi.',
            pytania: [['Po co zamieniać na e?', 'Granicę potęgi ze zmiennym wykładnikiem trudno liczyć wprost. Po zamianie liczymy granicę zwykłego iloczynu w wykładniku, a na końcu podnosimy $e$ do wyniku.']],
        },
        'iloraz-poteg': {
            prościej: 'Dzielimy potęgi o tej samej podstawie, więc odejmujemy wykładniki.',
            kiedyWolno: 'Tylko gdy podstawy są takie same.',
        },
        'granica-najwyzsza-potega': {
            prościej: 'Dzielimy górę i dół ułamka przez największą potęgę zmiennej. Wszystko, co ma zmienną na dole, i tak zniknie, więc zostają same liczby.',
            kiedyWolno: 'Gdy zmienna dąży do $\\infty$ albo $-\\infty$. Dzielimy licznik i mianownik przez to samo, więc wartość ułamka się nie zmienia.',
            pytania: [['Czemu akurat przez najwyższą potęgę?', 'Bo wtedy w mianowniku zostaje liczba różna od zera, a wszystkie pozostałe wyrazy mają zmienną na dole ułamka i dążą do 0.']],
        },
        'granica-ilorazu': {
            prościej: 'Gdy licznik i mianownik dążą do zwykłych liczb, a mianownik nie do zera, granica ułamka to po prostu ułamek tych liczb.',
            kiedyWolno: 'Granica mianownika musi być różna od 0.',
            pytania: [['Czemu c/n dąży do 0?', 'Stała dzielona przez coraz większą liczbę daje coraz mniejszy wynik: $\\frac{5}{1000}=0{,}005$, a $\\frac{5}{1000000}=0{,}000005$.']],
        },
        ln1u: {
            prościej: 'Dla bardzo małego $t$ logarytm $\\ln(1+t)$ jest prawie równy samemu $t$, więc ich iloraz dąży do 1.',
            kiedyWolno: 'Gdy to, co stoi przy jedynce, dąży do 0.',
            skąd: 'Z ciągłości logarytmu i wzoru na $e$: $\\frac{\\ln(1+t)}{t}=\\ln(1+t)^{\\frac{1}{t}}$, a $(1+t)^{\\frac{1}{t}}\\to e$, więc całość dąży do $\\ln e=1$.',
            pytania: [['Co tu jest t?', 'Tutaj $t$ to «u». Dąży do 0, więc wolno użyć tej granicy.']],
        },
        sinu: {
            prościej: 'Dla bardzo małego kąta (w radianach) sinus jest prawie równy samemu kątowi, więc ich iloraz dąży do 1.',
            kiedyWolno: 'Gdy pod sinusem i w mianowniku stoi to samo $u$, a ono dąży do 0.',
            pytania: [['Co tu jest u?', 'Tutaj $u$ to «u». Dąży do 0, więc wolno użyć tej granicy.']],
        },
        tgu: {
            prościej: 'Dla bardzo małego kąta tangens jest prawie równy samemu kątowi, więc ich iloraz dąży do 1.',
            kiedyWolno: 'Gdy pod tangensem i w mianowniku stoi to samo $u$, a ono dąży do 0.',
            pytania: [['Co tu jest u?', 'Tutaj $u$ to «u». Dąży do 0, więc wolno użyć tej granicy.']],
        },
        arcsinu: {
            prościej: 'Dla bardzo małego $u$ arcus sinus jest prawie równy samemu $u$, więc ich iloraz dąży do 1.',
            kiedyWolno: 'Gdy pod arcus sinusem i w mianowniku stoi to samo $u$, a ono dąży do 0.',
            pytania: [['Co tu jest u?', 'Tutaj $u$ to «u». Dąży do 0, więc wolno użyć tej granicy.']],
        },
        arctgu: {
            prościej: 'Dla bardzo małego $u$ arcus tangens jest prawie równy samemu $u$, więc ich iloraz dąży do 1.',
            kiedyWolno: 'Gdy pod arcus tangensem i w mianowniku stoi to samo $u$, a ono dąży do 0.',
            pytania: [['Co tu jest u?', 'Tutaj $u$ to «u». Dąży do 0, więc wolno użyć tej granicy.']],
        },
        sinhu: {
            prościej: 'Dla bardzo małego $u$ sinus hiperboliczny jest prawie równy samemu $u$, więc ich iloraz dąży do 1.',
            kiedyWolno: 'Gdy pod $\\sinh$ i w mianowniku stoi to samo $u$, a ono dąży do 0.',
            pytania: [['Co tu jest u?', 'Tutaj $u$ to «u». Dąży do 0, więc wolno użyć tej granicy.']],
        },
        tghu: {
            prościej: 'Dla bardzo małego $u$ tangens hiperboliczny jest prawie równy samemu $u$, więc ich iloraz dąży do 1.',
            kiedyWolno: 'Gdy pod $\\operatorname{tgh}$ i w mianowniku stoi to samo $u$, a ono dąży do 0.',
            pytania: [['Co tu jest u?', 'Tutaj $u$ to «u». Dąży do 0, więc wolno użyć tej granicy.']],
        },
        'definicja-hiperbolicznych': {
            prościej: 'Zamieniamy funkcje hiperboliczne na wyrażenia z $e^{u}$ i $e^{-u}$. Wtedy od razu widać, co ucieka do nieskończoności, a co znika do zera.',
            kiedyWolno: 'Zawsze: to definicja $\\sinh$, $\\cosh$ i $\\operatorname{tgh}$, prawdziwa dla każdego $u$.',
            pytania: [['Dlaczego zamieniamy na potęgi e?', 'Dla $e^{u}$ znamy granice przy $\\pm\\infty$: gdy wykładnik rośnie bez końca, $e^{-u}\\to 0$. Po podzieleniu przez dominującą potęgę zostają same liczby.']],
        },
        eu: {
            prościej: 'Dla bardzo małego $u$ potęga $e^{u}$ jest prawie równa $1+u$, więc $e^{u}-1$ to prawie $u$, a iloraz dąży do 1.',
            kiedyWolno: 'Gdy w wykładniku i w mianowniku stoi to samo $u$, a ono dąży do 0.',
            pytania: [['Co tu jest u?', 'Tutaj $u$ to «u». Dąży do 0, więc wolno użyć tej granicy.']],
        },
        'ciaglosc-w-punkcie': {
            prościej: 'Sprawdzamy trzy liczby: do czego zbliża się funkcja z lewej, do czego z prawej i ile wynosi w samym punkcie. Gdy wszystkie trzy są równe, wykres nie ma w tym miejscu dziury ani skoku.',
            kiedyWolno: 'Zawsze: to definicja ciągłości w punkcie. Wystarczy, że jedna z trzech liczb nie istnieje albo jest inna, i funkcja nie jest ciągła.',
            pytania: [['Czemu liczymy granice z dwóch stron?', 'Gdy funkcja ma różne wzory po obu stronach punktu, z lewej działa jeden wzór, a z prawej drugi. Każda strona może zmierzać do czegoś innego.']],
        },
        'potega-ilorazu': {
            prościej: 'Gdy na górze i na dole jest ten sam wykładnik, można go wyciągnąć za nawias: dzielimy same podstawy, a wynik podnosimy do tej potęgi.',
            kiedyWolno: 'Gdy licznik i mianownik mają dokładnie ten sam wykładnik.',
        },
        'wartosc-bezwzgledna': {
            prościej: 'Moduł zostawia liczbę dodatnią bez zmian, a ujemnej zmienia znak. Wystarczy więc wiedzieć, jaki znak ma to, co stoi w środku.',
            kiedyWolno: 'Gdy znamy znak wyrażenia pod modułem, np. tuż przy punkcie z jednej strony albo dla bardzo dużych $x$.',
        },
        'granica-wykladnicza': {
            prościej: 'Liczymy, dokąd dąży wykładnik. Podstawa większa od 1: wykładnik do $+\\infty$ daje $+\\infty$, do $-\\infty$ daje 0. Podstawa między 0 a 1 — odwrotnie.',
            kiedyWolno: 'Gdy podstawa jest stałą liczbą dodatnią różną od 1. Zmienna podstawa (np. $x^{x}$) wymaga zapisu przez $e$.',
            pytania: [['Czemu wychodzi 0, a nie −∞?', 'Potęga o dodatniej podstawie jest zawsze dodatnia. Przy bardzo ujemnym wykładniku to odwrotność ogromnej liczby, czyli liczba bliska 0, ale wciąż większa od 0.']],
        },
        'granica-jednostronna': {
            prościej: 'Patrzymy osobno na liczby trochę mniejsze i trochę większe od punktu. Gdy mianownik jest bliski 0, jego znak decyduje, czy ułamek ucieka do $+\\infty$, czy do $-\\infty$.',
            kiedyWolno: 'Granica istnieje tylko wtedy, gdy granica lewostronna i prawostronna są równe.',
            pytania: [['Czemu z dwóch stron wychodzi co innego?', 'Mianownik zmienia znak w tym punkcie: z jednej strony jest małą liczbą ujemną, z drugiej małą dodatnią. Dzielenie przez nie daje ogromne liczby o przeciwnych znakach.']],
        },
        'pole-miedzy-krzywymi': {
            prościej: 'Pole to całka z różnicy „wyższa funkcja minus niższa”, liczona od jednego punktu przecięcia do następnego.',
            kiedyWolno: 'Na przedziale, na którym jedna funkcja cały czas jest nad drugą. Gdy się zamieniają, dzielimy na kawałki.',
            pytania: [['Czemu sprawdzamy tylko jeden punkt?', 'Między dwoma kolejnymi punktami przecięcia wykresy się nie spotykają, więc ta sama funkcja jest wyżej w całym kawałku.']],
        },
        'calka-cykliczna': {
            prościej: 'Liczymy dwa razy przez części i wraca ta sama całka. Wtedy mamy równanie, w którym niewiadomą jest ta całka.',
            kiedyWolno: 'Gdy pod całką jest $e^{ax}$ razy $\\sin bx$ albo $\\cos bx$ (albo inne funkcje, których pochodne krążą).',
            pytania: [['Czemu wolno przenieść I na drugą stronę?', 'Bo $I$ to konkretna funkcja (z dokładnością do stałej), więc z równaniem robimy to samo co z każdym innym: odejmujemy i dzielimy obie strony.']],
        },
        lhospital: {
            prościej: 'Gdy ułamek daje $\\frac{0}{0}$ albo $\\frac{\\infty}{\\infty}$, wolno osobno policzyć pochodną licznika i pochodną mianownika. Nowy ułamek ma tę samą granicę.',
            kiedyWolno: 'Tylko przy $\\left[\\frac{0}{0}\\right]$ albo $\\left[\\frac{\\infty}{\\infty}\\right]$ i dla funkcji (ciąg zamieniamy na funkcję zmiennej $x$). To nie jest pochodna ilorazu: licznik i mianownik liczymy osobno.',
            skąd: 'Blisko punktu, w którym licznik i mianownik są zerami, obie funkcje są prawie liniowe. Ich iloraz to wtedy prawie iloraz nachyleń, czyli pochodnych.',
            pytania: [['Co tu jest licznikiem i mianownikiem?', 'Licznik $f$ to «f», a mianownik $g$ to «g». Liczymy osobno $f\'$ i $g\'$.']],
        },
        'dzielenie-sumy': {
            prościej: 'Sumę na górze ułamka można rozdzielić na osobne ułamki z tym samym mianownikiem.',
            kiedyWolno: 'Zawsze, gdy mianownik jest różny od 0. Rozbijać wolno tylko sumę w liczniku, nie w mianowniku.',
        },
        'dzielenie-ulamkow': {
            prościej: 'Dzielenie przez ułamek to mnożenie przez ułamek odwrócony do góry nogami.',
            kiedyWolno: 'Gdy ułamek, przez który dzielimy, nie jest zerem.',
        },
        'mnozenie-ulamkow': {
            prościej: 'Mnożymy licznik przez licznik i mianownik przez mianownik. Liczba bez kreski to ułamek z jedynką na dole.',
            kiedyWolno: 'Zawsze. Potem warto skrócić, co się da.',
        },
        'wspolny-mianownik': {
            prościej: 'Żeby dodać albo odjąć ułamki, oba muszą mieć ten sam dół. Jedynkę zapisujemy jako mianownik przez mianownik.',
            kiedyWolno: 'Zawsze. Uważaj na minus przed ułamkiem: zmienia znaki całego licznika.',
        },
        // E2b: granice wymierne
        'granica-ciaglosc': {
            prościej: 'Gdy w punkcie nic się nie psuje (mianownik nie jest zerem), granica to po prostu wartość: wstawiamy liczbę za $x$.',
            kiedyWolno: 'Gdy wyrażenie ma w tym punkcie zwykłą wartość: mianownik różny od 0, pod pierwiastkiem liczba dodatnia.',
            pytania: [['Czemu wcześniej nie można było wstawić?', 'Bo wcześniej wychodziło $\\frac{0}{0}$, a to nie jest liczba. Dopiero po przekształceniu mianownik w tym punkcie przestaje być zerem.']],
        },
        'skracanie-czynnika-w-granicy': {
            prościej: 'Ten sam nawias stoi na górze i na dole, więc go skracamy. W granicy wolno, bo $x$ tylko zbliża się do punktu i nawias nie jest zerem.',
            kiedyWolno: 'Gdy nawias jest czynnikiem całego licznika i całego mianownika, a nie tylko jednego ze składników sumy.',
            pytania: [['Przecież x − a to 0, a przez 0 nie wolno dzielić?', 'W samym punkcie tak, ale granica pyta o $x$ blisko punktu, a nie równe mu. Tam nawias jest małą liczbą różną od zera, więc skracanie jest w porządku.']],
        },
        'skladanie-rozkladu': {
            prościej: 'Zapisujemy licznik i mianownik jako iloczyny. Wtedy widać, który nawias się powtarza i co da się skrócić.',
            kiedyWolno: 'Zawsze: to ten sam wielomian zapisany inaczej. Sprawdzisz to, wymnażając nawiasy z powrotem.',
        },
        'schemat-hornera': {
            prościej: 'Jeśli wielomian daje 0 dla liczby $a$, to dzieli się przez $(x-a)$ bez reszty. Po podzieleniu zapisujemy go jako $(x-a)$ razy wynik dzielenia.',
            kiedyWolno: 'Bez reszty tylko wtedy, gdy wstawienie $a$ daje 0. Inaczej zostaje reszta równa tej wartości.',
            pytania: [['Skąd wiadomo, że dzieli się bez reszty?', 'Reszta z dzielenia przez $(x-a)$ to wartość wielomianu w punkcie $a$. Tu ta wartość to 0, więc reszty nie ma.']],
        },
        'wylaczanie-przed-nawias': {
            prościej: 'To, co jest w każdym wyrazie, wypisujemy raz przed nawiasem. W nawiasie zostaje to, co wychodzi z dzielenia każdego wyrazu.',
            kiedyWolno: 'Zawsze. W granicy wyłączamy najwyższą potęgę, choć nie każdy wyraz ją ma: wtedy w nawiasie pojawiają się ułamki, np. $\\frac{3}{n}$.',
            pytania: [['Skąd ułamki w nawiasie?', 'Każdy wyraz dzielimy przez to, co wyłączamy. Wyraz z niższą potęgą po podzieleniu ma zmienną na dole, np. $\\frac{3n}{n^{2}}=\\frac{3}{n}$.']],
        },
        'potega-iloczynu': {
            prościej: 'Iloczyn w potędze to potęga każdego czynnika osobno. Potęgi tej samej litery mnożymy, dodając wykładniki.',
            kiedyWolno: 'Zawsze przy iloczynie. Przy sumie nie: $(a+b)^{2}$ to nie $a^{2}+b^{2}$.',
        },
        'opuszczanie-nawiasow': {
            prościej: 'Każdy wyraz z jednego nawiasu mnożymy przez każdy z drugiego, a potem dodajemy wyrazy z tą samą potęgą.',
            kiedyWolno: 'Zawsze. Minus przed nawiasem zmienia znak każdego wyrazu w środku.',
        },
        // E2c: rozkład na czynniki
        'roznica-kwadratow': {
            prościej: 'Gdy odejmujemy dwa kwadraty, rozkładamy na dwa nawiasy: jeden z minusem, drugi z plusem.',
            kiedyWolno: 'Tylko przy minusie między kwadratami. Suma kwadratów $a^{2}+b^{2}$ się tak nie rozkłada.',
            pytania: [['Skąd wiadomo, co jest a, a co b?', 'Szukamy, z czego kwadratem jest każdy wyraz: np. $x^{2}$ to kwadrat $x$, a $9$ to kwadrat $3$.']],
        },
        'roznica-szescianow': {
            prościej: 'Różnica sześcianów to nawias z minusem razy „dłuższy” nawias z plusami.',
            kiedyWolno: 'Gdy oba wyrazy są sześcianami, np. $x^{3}$ i $8=2^{3}$.',
            pytania: [['Po co ten długi nawias w granicy?', 'Różnica pierwiastków trzeciego stopnia razy $a^{2}+ab+b^{2}$ daje $a^{3}-b^{3}$, a sześcian usuwa pierwiastek. W mianowniku zostaje suma, która już nie daje $\\infty-\\infty$.']],
        },
        'roznica-czwartych': {
            prościej: 'Mnożymy przez dobrany nawias, żeby pierwiastek czwartego stopnia trafił do czwartej potęgi i zniknął.',
            kiedyWolno: 'Zawsze: mnożymy i dzielimy przez ten sam nawias, więc to mnożenie przez 1. Nawias ma same plusy, więc przy dodatnich wyrazach nie jest zerem.',
            pytania: [['Czy to nie to samo co dwa sprzężenia?', 'Tak: $(a+b)\\left(a^{2}+b^{2}\\right)=a^{3}+a^{2}b+ab^{2}+b^{3}$. Dwa sprzężenia robią to w dwóch krótszych krokach, a ten wzór w jednym.']],
        },
        'suma-szescianow': {
            prościej: 'Suma sześcianów to nawias z plusem razy „dłuższy” nawias, w którym środkowy wyraz ma minus.',
            kiedyWolno: 'Gdy oba wyrazy są sześcianami, np. $x^{3}$ i $27=3^{3}$.',
        },
        'kwadrat-sumy': {
            prościej: 'Trzy wyrazy, z których dwa skrajne to kwadraty, a środkowy to podwojony iloczyn, zwijamy do jednego nawiasu do kwadratu.',
            kiedyWolno: 'Tylko gdy środkowy wyraz to dokładnie $2ab$.',
        },
        'kwadrat-roznicy': {
            prościej: 'Trzy wyrazy, z których dwa skrajne to kwadraty, a środkowy to minus podwojony iloczyn, zwijamy do jednego nawiasu do kwadratu.',
            kiedyWolno: 'Tylko gdy środkowy wyraz to dokładnie $-2ab$.',
        },
        'wzory-viete': {
            prościej: 'Gdy przy $x^{2}$ stoi 1, szukamy dwóch liczb, które dodane dają przeciwność liczby przy $x$, a pomnożone dają wyraz wolny. To są pierwiastki.',
            kiedyWolno: 'Najwygodniej przy całkowitych pierwiastkach. Gdy nic nie pasuje, liczymy deltę.',
            pytania: [['Skąd wiadomo, jakie liczby sprawdzać?', 'Iloczyn musi dać wyraz wolny, więc sprawdzamy jego dzielniki parami i patrzymy, która para ma dobrą sumę.']],
        },
        'tg-iloraz': {
            prościej: 'Dzielę obie strony przez cosinus, żeby została jedna funkcja: tangens.',
            kiedyWolno: 'Gdy cosinus nie jest zerem. W $\\sin x=\\cos x$ zero cosinusa i tak nie daje rozwiązania, więc nic nie ginie.',
        },
        'rownosc-sinusow': {
            prościej: 'Dwa kąty mają ten sam sinus, gdy są równe albo dopełniają się do $\\pi$, z dokładnością do pełnych obrotów.',
            kiedyWolno: 'Zawsze, gdy po obu stronach stoi sinus. Nie wolno po prostu skreślić sinusów.',
        },
        'rownosc-cosinusow': {
            prościej: 'Dwa kąty mają ten sam cosinus, gdy są równe albo przeciwne, z dokładnością do pełnych obrotów.',
            kiedyWolno: 'Zawsze, gdy po obu stronach stoi cosinus.',
        },
        'zbior-wartosci': {
            prościej: 'Biorę przedział wartości funkcji podstawowej i robię z nim to samo, co wzór: mnożę i dodaję.',
            kiedyWolno: 'Gdy x występuje w jednym miejscu, np. $3\\sin 2x+1$. Przy paraboli liczę wierzchołek.',
        },
        'kat-pomocniczy': {
            prościej: 'Gdy dodajemy sinus i cosinus tego samego kąta, łączymy je w jeden sinus pomnożony przez $\\sqrt{a^{2}+b^{2}}$.',
            kiedyWolno: 'Tylko wtedy, gdy pod sinusem i pod cosinusem stoi dokładnie ten sam argument.',
            pytania: [['Dlaczego nie dodajemy samych zakresów?', 'Sinus i cosinus tego samego kąta nie osiągają jedynki naraz, bo $\\sin^{2}u+\\cos^{2}u=1$. Maksimum to $\\sqrt{a^{2}+b^{2}}$, a nie $|a|+|b|$.']],
        },
        asymptoty: {
            prościej: 'Pionowe tam, gdzie mianownik jest zerem, a licznik nie. Poziomą albo ukośną odczytuję z najwyższych potęg.',
            kiedyWolno: 'Dla funkcji wymiernej, czyli ułamka dwóch wielomianów.',
        },
        'monotonicznosc-pochodna': {
            prościej: 'Liczę pochodną, jej zera dzielą oś na kawałki, a znak pochodnej w każdym kawałku mówi, czy funkcja rośnie.',
            kiedyWolno: 'Gdy funkcja ma pochodną w całej dziedzinie, np. dla wielomianu.',
        },
        'parzystosc-funkcji': {
            prościej: 'Wstawiam minus x. Jeśli wychodzi to samo, funkcja jest parzysta. Jeśli wszystko zmienia znak, nieparzysta.',
            kiedyWolno: 'Gdy dziedzina jest symetryczna względem zera, np. cała oś albo ℝ bez 0.',
        },
        'zlozenie-funkcji': {
            prościej: 'W miejsce każdego x we wzorze pierwszej funkcji wpisuję całą drugą funkcję w nawiasie.',
            kiedyWolno: 'Zawsze, gdy wynik drugiej funkcji należy do dziedziny pierwszej.',
        },
        'funkcja-odwrotna': {
            prościej: 'Zapisuję y równa się wzór, wyliczam z tego x, a potem zamieniam literki x i y.',
            kiedyWolno: 'Gdy funkcja każdy wynik daje tylko raz, np. funkcja liniowa z a różnym od zera.',
        },
        'suma-arcusow': {
            prościej: 'Arcus sinus i arcus cosinus tej samej liczby zawsze dają razem kąt prosty, tak samo arcus tangens i arcus cotangens.',
            kiedyWolno: 'arcsin i arccos dla liczb od −1 do 1, arctg i arcctg dla każdej liczby.',
        },
        roznowartosciowosc: {
            prościej: 'Biorę dwa argumenty z tym samym wynikiem i sprawdzam, czy muszą być równe. Jeśli nie muszą, podaję dwa różne z tym samym wynikiem.',
            kiedyWolno: 'Dla każdej funkcji; najłatwiej dla wielomianów i ułamków wielomianów.',
        },
        'okres-funkcji': {
            prościej: 'Sinus powtarza się co $2\\pi$. Gdy przy $x$ stoi 2, wykres biegnie dwa razy szybciej, więc powtarza się co $\\pi$.',
            kiedyWolno: 'Gdy w nawiasie stoi $ax+b$. Przy sumie bierzemy NWW okresów składników.',
        },
        'jedynka-trygonometryczna': {
            prościej: 'Kwadrat sinusa plus kwadrat cosinusa tego samego kąta to zawsze 1.',
            kiedyWolno: 'Tylko gdy oba wyrazy mają ten sam kąt i ten sam znak.',
        },
        'kat-potrojony': {
            prościej: 'Funkcję kąta 3x rozpisujemy tak, żeby został tylko kąt x. Wtedy wyrazy da się dodać jak zwykłe wyrazy podobne.',
            kiedyWolno: 'Zawsze: to tożsamość, prawdziwa dla każdego kąta.',
        },
        'cos-podwojony': {
            prościej: 'Nawias „1 minus dwa sinusy do kwadratu” to po prostu cosinus kąta dwa razy większego.',
            kiedyWolno: 'Zawsze: to tożsamość, prawdziwa dla każdego kąta.',
        },
        'sin-podwojony': {
            prościej: 'Sinus kąta dwa razy większego to dwa razy sinus razy cosinus kąta pojedynczego.',
            kiedyWolno: 'Zawsze. Najbardziej się opłaca, gdy w mianowniku stoi sinus albo cosinus połowy kąta.',
        },
        'ulamek-okresowy': {
            prościej: 'Przesuwamy przecinek tak, żeby dwie liczby miały ten sam ogon po przecinku. Po odjęciu ogon znika.',
            kiedyWolno: 'Zawsze, gdy rozwinięcie jest okresowe, czyli od pewnego miejsca powtarza się ta sama grupa cyfr.',
        },
        'liczby-rzymskie': {
            prościej: 'Dodajemy wartości znaków. Mniejszy znak przed większym odejmujemy, jak w IV = 5 − 1.',
            kiedyWolno: 'Dla liczb od 1 do 3999.',
        },
        'prosta-dwa-punkty': {
            prościej: 'Najpierw liczymy, o ile rośnie $y$ na jeden krok w prawo. To jest $a$. Potem wstawiamy punkt i dostajemy $b$.',
            kiedyWolno: 'Gdy punkty mają różne $x$. Przy tym samym $x$ prosta jest pionowa.',
        },
        'odleglosc-punktow': {
            prościej: 'Rysujemy trójkąt prostokątny z bokami równymi różnicom współrzędnych. Odcinek to jego najdłuższy bok, więc liczymy go z Pitagorasa.',
            kiedyWolno: 'Zawsze, w układzie współrzędnych z tą samą jednostką na obu osiach.',
        },
        'srodek-odcinka': {
            prościej: 'Każda współrzędna środka to średnia z tych samych współrzędnych końców.',
            kiedyWolno: 'Zawsze.',
        },
        'dzielniki-liczby': {
            prościej: 'Dzielimy po kolei przez 1, 2, 3… aż do pierwiastka. Każde dzielenie bez reszty daje od razu dwa dzielniki.',
            kiedyWolno: 'Dla liczb naturalnych.',
        },
        'liczba-pierwsza': {
            prościej: 'Sprawdzamy dzielenie przez liczby do pierwiastka. Jeśli żadna nie dzieli bez reszty, liczba jest pierwsza.',
            kiedyWolno: 'Dla liczb naturalnych większych od 1.',
        },
        'log-iloczynu': {
            prościej: 'Dwa logarytmy z tą samą podstawą dodane do siebie składamy w jeden logarytm z iloczynu.',
            kiedyWolno: 'Gdy podstawy są równe, a liczby pod logarytmami dodatnie.',
        },
        'potega-dodatnia': {
            prościej: 'Potęga liczby dodatniej zawsze wychodzi dodatnia, więc nie może się równać liczbie ujemnej ani zeru.',
            kiedyWolno: 'Gdy podstawa jest dodatnia.',
        },
        bernoulli: {
            prościej: 'Liczymy, na ile sposobów można wybrać próby z sukcesem, i mnożymy przez szansę jednego takiego układu.',
            kiedyWolno: 'Gdy próby są niezależne i w każdej szansa sukcesu jest taka sama.',
        },
        styczna: {
            prościej: 'Liczymy wysokość wykresu w punkcie, $f(a)$, i jego nachylenie, $f^{\\prime}(a)$. Prosta przez ten punkt z tym nachyleniem to styczna.',
            kiedyWolno: 'Gdy funkcja ma pochodną w punkcie $a$. W ostrym zgięciu, jak $|x|$ w zerze, stycznej nie ma.',
        },
        delta: {
            prościej: 'Z delty liczymy pierwiastki trójmianu, a z pierwiastków jego postać iloczynową.',
            kiedyWolno: 'Zawsze dla trójmianu kwadratowego. Rozkład na nawiasy z liczbami wymiernymi wychodzi, gdy delta jest kwadratem liczby.',
        },
        'grupowanie-wyrazow': {
            prościej: 'Łączymy wyrazy w pary tak, żeby po wyłączeniu z każdej pary został ten sam nawias. Potem ten nawias wyłączamy przed całość.',
            kiedyWolno: 'Gdy obie pary dają ten sam nawias. Jeśli nie, próbujemy innego podziału albo innej metody.',
        },
        'podstawienie-t': {
            prościej: 'Gdy są tylko potęgi $x^{4}$, $x^{2}$ i liczba, piszemy $t$ zamiast $x^{2}$. Wychodzi zwykły trójmian, który umiemy rozłożyć.',
            kiedyWolno: 'Gdy jeden wykładnik jest dokładnie dwa razy większy od drugiego, a trzeci wyraz to liczba.',
        },
        'wciaganie-do-nawiasu': {
            prościej: 'Liczbę sprzed nawiasu mnożymy przez każdy wyraz w środku. Wartość się nie zmienia, a znikają ułamki.',
            kiedyWolno: 'Zawsze, gdy mnożymy cały nawias.',
        },
        'wyrazy-podobne': {
            prościej: 'Wyrazy z tą samą literą w tej samej potędze to wyrazy podobne. Dodajemy same liczby przed nimi, np. $6n^{2}-8n^{2}=-2n^{2}$.',
            kiedyWolno: 'Tylko przy tej samej potędze: $n^{2}$ i $n$ to różne wyrazy i zostają osobno.',
        },
        'skracanie-ulamka': {
            prościej: 'Ten sam czynnik na górze i na dole ułamka skracamy. Wartość się nie zmienia, zapis robi się krótszy.',
            kiedyWolno: 'Gdy skracany czynnik nie jest zerem i mnoży cały licznik i cały mianownik.',
        },
        'pochodna-z-definicji': {
            prościej: 'Pochodna mówi, jak szybko rośnie funkcja. Bierzemy dwa bliskie punkty, liczymy nachylenie między nimi i patrzymy, do czego dąży, gdy punkty się zlewają.',
            kiedyWolno: 'Zawsze, gdy ta granica istnieje — wtedy funkcja ma pochodną w tym punkcie.',
            pytania: [['Czemu nie de l\'Hospital?', 'Reguła de l\'Hospitala sama korzysta z pochodnej. Licząc nią pochodną z definicji, zakładalibyśmy to, co chcemy policzyć.']],
        },
        'suma-na-iloczyn': {
            prościej: 'Różnicę (albo sumę) dwóch sinusów zapisujemy jako iloczyn. W iloczynie łatwiej zobaczyć, co dąży do 0.',
            kiedyWolno: 'Zawsze: to tożsamość, prawdziwa dla wszystkich kątów $\\alpha$ i $\\beta$.',
            pytania: [['Skąd połowy kątów?', 'Wzór powstaje z $\\sin(a\\pm b)$ dla $a=\\frac{\\alpha+\\beta}{2}$ i $b=\\frac{\\alpha-\\beta}{2}$. Wtedy $a+b=\\alpha$ i $a-b=\\beta$.']],
        },
        'podstawienie-odwrotnosc': {
            prościej: 'Zamiast patrzeć na ogromne $x$, patrzymy na jego odwrotność, która jest malutka. Wtedy widać znaną granicę przy zerze.',
            kiedyWolno: 'Gdy $x\\to\\pm\\infty$: wtedy $t=\\frac{1}{x}\\to 0$ z jednej strony i każde $x$ zastępujemy przez $\\frac{1}{t}$.',
            pytania: [['Dlaczego 0 z plusem?', 'Dla dużych dodatnich $x$ odwrotność $\\frac{1}{x}$ jest mała i dodatnia, więc zbliża się do 0 od prawej strony.']],
        },
        'podstawienie-w-granicy': {
            prościej: 'Kawałek, który przeszkadza, zastępujemy jedną literą $t$. Zapis robi się krótszy, a granica wychodzi ta sama.',
            kiedyWolno: 'Gdy po podstawieniu nie zostaje stara zmienna i wiemy, do czego dąży $t$.',
            pytania: [['Skąd wiadomo, do czego dąży t?', 'Wstawiamy cel starej zmiennej do wzoru na $t$. Na przykład dla $t=\\sqrt{x-5}$ i $x\\to 9$ mamy $t\\to\\sqrt{4}=2$.']],
        },
        'ciag-jako-funkcja': {
            prościej: 'Zamiast ciągu liczymy granicę funkcji o tym samym wzorze. Gdy funkcja ma granicę, ciąg dąży do tego samego.',
            kiedyWolno: 'Gdy granica funkcji przy $x\\to\\infty$ istnieje. Ciąg to ta sama funkcja oglądana tylko w liczbach naturalnych.',
            pytania: [['Po co zamieniać n na x?', 'Pochodne liczy się dla funkcji zmiennej rzeczywistej, a ciąg ma tylko wartości w punktach $1, 2, 3$ i tak dalej. Funkcja o tym samym wzorze łączy te punkty.']],
        },
        'granice-podstawowe': {
            prościej: 'Liczba podzielona przez coś, co rośnie bez końca, jest coraz bliżej zera.',
            kiedyWolno: 'Gdy licznik zostaje stały (albo ograniczony), a mianownik rośnie bez końca.',
        },
        sprzezenie: {
            prościej: 'Różnicę z pierwiastkiem mnożymy przez tę samą sumę (i dzielimy przez nią). Ze wzoru $(a-b)(a+b)=a^{2}-b^{2}$ pierwiastki podnoszą się do kwadratu i znikają.',
            kiedyWolno: 'Zawsze, gdy sprzężenie nie jest zerem: mnożymy licznik i mianownik przez to samo, czyli przez 1. W granicy sprawdzamy, że sprzężenie nie dąży do 0.',
            pytania: [
                ['Co to jest sprzężenie?', 'To samo wyrażenie ze zmienionym znakiem w środku: dla $a-b$ sprzężenie to $a+b$, a dla $a+b$ to $a-b$.'],
                ['Po co to robić?', 'Różnica dwóch dużych pierwiastków to symbol $\\infty-\\infty$. Po sprzężeniu w liczniku nie ma już pierwiastków, a w mianowniku jest suma, która niczego nie znosi.'],
            ],
        },
        'pierwiastek-z-kwadratu': {
            prościej: 'Pierwiastek z kwadratu to liczba bez minusa: $\\sqrt{x^{2}}=|x|$. Dla ujemnego $x$ to $-x$.',
            kiedyWolno: 'Zawsze. Przy $x\\to-\\infty$ trzeba pamiętać, że $x$ jest ujemne, więc $|x|=-x$.',
            pytania: [['Czemu nie po prostu x?', 'Bo pierwiastek nie daje liczby ujemnej. Dla $x=-3$ mamy $\\sqrt{(-3)^{2}}=\\sqrt{9}=3$, czyli $-x$, a nie $x$.']],
        },
        'pierwiastek-iloczynu': {
            prościej: 'Pierwiastek z iloczynu to iloczyn pierwiastków, więc czynnik, który jest kwadratem, wychodzi przed pierwiastek.',
            kiedyWolno: 'Gdy oba czynniki są nieujemne. Uwaga: z sumy tak nie wolno, $\\sqrt{a+b}\\neq\\sqrt{a}+\\sqrt{b}$.',
            pytania: [['Czemu najpierw wyłączamy pod pierwiastkiem?', 'Bo wyciągać wolno tylko czynnik iloczynu. Najpierw zamieniamy sumę pod pierwiastkiem na iloczyn, potem kwadrat wychodzi na zewnątrz.']],
        },
        'usuwanie-niewymiernosci': {
            prościej: 'Mnożymy licznik i mianownik przez pierwiastek z dołu. Na dole zostaje zwykła liczba, bo $\\sqrt{b}\\cdot\\sqrt{b}=b$.',
            kiedyWolno: 'Zawsze: mnożymy przez $\\frac{\\sqrt{b}}{\\sqrt{b}}=1$, więc wartość się nie zmienia.',
            pytania: [['Czy wynik z pierwiastkiem na dole byłby zły?', 'Nie, to ta sama liczba. Tak tylko przyjęło się zapisywać wynik, bo łatwiej go porównać.']],
        },
        'granica-sumy': {
            prościej: 'Gdy każdy składnik ma skończoną granicę, granica sumy to suma tych granic.',
            kiedyWolno: 'Tylko gdy granice składników istnieją i są skończone. Przy $\\infty-\\infty$ tak rozbić nie wolno, dlatego najpierw dobieramy składniki w pary.',
            pytania: [['Czemu rozbijamy na pary?', 'Pojedynczy pierwiastek rośnie bez końca, ale para pierwiastków rosnących tak samo szybko ma skończoną granicę. Dopiero takie pary wolno dodać.']],
        },
        'chem-bilans': {
            prościej: 'Ile atomów danego pierwiastka jest po lewej, tyle musi być po prawej. Zmieniamy tylko liczby przed wzorami.',
            kiedyWolno: 'Zawsze. Tak samo bilansujemy ładunek, gdy w reakcji są jony albo elektrony.',
        },
        'chem-calosc': {
            prościej: 'Pomnożenie wszystkich liczb przed wzorami przez to samo niczego nie psuje, a usuwa ułamki.',
            kiedyWolno: 'Zawsze, gdy mnożymy wszystkie współczynniki naraz, po obu stronach strzałki.',
        },
        'chem-stopnie': {
            prościej: 'Każdy atom dostaje umowny ładunek. Część znamy z reguł (fluor −I, tlen −II, wodór +I), a ostatni liczymy tak, żeby suma dała ładunek całości.',
            kiedyWolno: 'Zawsze. Czasem ze wzoru wychodzi tylko średni stopień, gdy ten sam pierwiastek siedzi w cząsteczce w różnych miejscach.',
        },
        'chem-redoks': {
            prościej: 'Stopień rośnie: atom oddał elektrony (utlenianie). Maleje: przyjął elektrony (redukcja).',
            kiedyWolno: 'Zawsze, gdy stopnie po obu stronach liczymy tymi samymi regułami.',
        },
        'chem-elektrony': {
            prościej: 'Liczymy, ile elektronów oddaje reduktor i ile przyjmuje utleniacz — te liczby muszą się zrównać.',
            kiedyWolno: 'W każdej reakcji redoks, gdy znamy stopnie utlenienia wszystkich pierwiastków.',
        },
        'chem-nww': {
            prościej: 'Mnożymy utlenianie i redukcję przez najmniejsze liczby tak, żeby obie połówki wymieniały tyle samo elektronów.',
            kiedyWolno: 'Zawsze w bilansie elektronowym i jonowo-elektronowym, gdy oddane i przyjęte elektrony są różne.',
        },
        'chem-polowka': {
            prościej: 'Dzielimy reakcję na utlenianie i redukcję; w każdej osobno tlen uzupełniamy wodą, wodór jonami H⁺ (w zasadzie zobojętniamy OH⁻), a ładunek elektronami.',
            kiedyWolno: 'W reakcjach jonowych w roztworze wodnym (środowisko kwaśne, zasadowe albo obojętne).',
        },
        'chem-uklad': {
            prościej: 'Liczby przed wzorami to litery, a każdy pierwiastek daje równanie „tyle samo atomów po obu stronach”.',
            kiedyWolno: 'Zawsze. Gdy układ ma wiele niezależnych rozwiązań, reakcja nie jest jednoznaczna i trzeba wiedzieć więcej o chemii tej przemiany.',
        },
        'kolejnosc-dzialan': {
            prościej: 'Najpierw nawiasy i pierwiastki, potem potęgi, potem mnożenie i dzielenie, na końcu dodawanie i odejmowanie.',
            kiedyWolno: 'Zawsze. Po wstawieniu liczby liczymy wyrażenie zwykłą kolejnością działań.',
        },
        'zesp-jednostka': {
            prościej: 'Potęgi $i$ powtarzają się co 4 ($1, i, -1, -i$), więc wystarczy reszta wykładnika z dzielenia przez 4.',
            kiedyWolno: 'Dla każdego całkowitego wykładnika (także ujemnego i zera).',
        },
        'zesp-dzialania': {
            prościej: 'Dodajemy osobno części bez $i$ i z $i$, a przy mnożeniu wymnażamy nawiasy i wstawiamy $i^{2}=-1$.',
            kiedyWolno: 'Dla dowolnych liczb zespolonych zapisanych w postaci $a+bi$.',
        },
        'zesp-sprzezenie': {
            prościej: 'Zmieniamy znak tylko przy $i$; część rzeczywista zostaje taka sama.',
            kiedyWolno: 'Dla każdej liczby zespolonej.',
        },
        'zesp-dzielenie': {
            prościej: 'Mnożymy górę i dół ułamka przez mianownik ze zmienionym znakiem przy $i$, żeby $i$ zniknęło z dołu.',
            kiedyWolno: 'Gdy mianownik jest różny od zera.',
        },
        'zesp-modul': {
            prościej: 'Podnosimy $a$ i $b$ do kwadratu, dodajemy i wyciągamy pierwiastek — jak przeciwprostokątną z Pitagorasa.',
            kiedyWolno: 'Dla każdej liczby zespolonej $a+bi$ (bez $i$ pod pierwiastkiem).',
        },
        'zesp-argument': {
            prościej: 'Sprawdzamy ćwiartkę punktu $(a,b)$ oraz wartości $\\cos\\varphi=\\frac{a}{r}$ i $\\sin\\varphi=\\frac{b}{r}$.',
            kiedyWolno: 'Dla każdej niezerowej liczby zespolonej ($z\\ne 0$).',
        },
        'zesp-trygonometryczna': {
            prościej: 'Wystarczy znać długość $r$ i kąt $\\varphi$, a potem wstawić je do $r(\\cos\\varphi+i\\sin\\varphi)$ albo $re^{i\\varphi}$.',
            kiedyWolno: 'Dla każdej niezerowej liczby zespolonej ($z\\ne 0$).',
        },
        'zesp-de-moivre': {
            prościej: 'Zamiast mnożyć nawias wiele razy, podnosimy moduł $r$ do potęgi $n$, a kąt $\\varphi$ mnożymy przez $n$.',
            kiedyWolno: 'Dla każdej niezerowej liczby zespolonej i całkowitego wykładnika $n$.',
        },
        'zesp-pierwiastki': {
            prościej: 'Wyciągamy pierwiastek z modułu, dzielimy kąt przez $n$ i obracamy się co $\\frac{2\\pi}{n}$, aż dostaniemy $n$ liczb.',
            kiedyWolno: 'Dla każdej niezerowej liczby zespolonej i naturalnego stopnia $n\\ge 2$.',
        },
        'zesp-kwadratowe': {
            prościej: 'Gdy delta wyjdzie ujemna, piszemy $i\\sqrt{-\\Delta}$ zamiast $\\sqrt{\\Delta}$ i dalej liczymy ze zwykłych wzorów na $x_{1}, x_{2}$.',
            kiedyWolno: 'W zbiorze liczb zespolonych $\\mathbb{C}$ (w zbiorze rzeczywistym $\\mathbb{R}$ przy $\\Delta<0$ brak rozwiązań).',
        },
        'macierz-dodawanie': {
            prościej: 'Łączymy ze sobą liczby leżące w tym samym wierszu i tej samej kolumnie obu macierzy.',
            kiedyWolno: 'Tylko wtedy, gdy obie macierze mają dokładnie takie same wymiary.',
        },
        'macierz-skalar': {
            prościej: 'Każdą liczbę w macierzy mnożymy osobno przez stojącą przed nią liczbę.',
            kiedyWolno: 'Dla dowolnej macierzy i dowolnej liczby rzeczywistej.',
        },
        'macierz-mnozenie': {
            prościej: 'Bierzemy wiersz z pierwszej macierzy i kolumnę z drugiej, mnożymy pary po kolei i dodajemy.',
            kiedyWolno: 'Gdy pierwsza macierz ma tyle kolumn, ile druga ma wierszy.',
        },
        'macierz-potega': {
            prościej: 'Mnożymy macierz przez samą siebie $n$ razy; potęga zerowa to macierz jednostkowa, a ujemna odwraca macierz.',
            kiedyWolno: 'Tylko dla macierzy kwadratowych (dla potęg ujemnych potrzebny jest też $\\det A\\neq 0$).',
        },
        'macierz-transpozycja': {
            prościej: 'Wiersze zapisujemy pionowo jako kolumny (odbicie macierzy względem głównej przekątnej).',
            kiedyWolno: 'Dla dowolnej macierzy o jakichkolwiek wymiarach.',
        },
        'macierz-slad': {
            prościej: 'Dodajemy liczby idące po przekątnej od lewego górnego do prawego dolnego rogu.',
            kiedyWolno: 'Tylko dla macierzy kwadratowych.',
        },
        'macierz-wyznacznik-2x2': {
            prościej: 'Mnożymy pierwszą przekątną i odejmujemy iloczyn drugiej: $a\\cdot d-b\\cdot c$.',
            kiedyWolno: 'Dla każdej macierzy kwadratowej $2\\times 2$.',
        },
        'macierz-sarrus': {
            prościej: 'Dodajemy trzy ukośne iloczyny w dół i odejmujemy trzy w górę.',
            kiedyWolno: 'Wyłącznie dla macierzy kwadratowych rozmiaru $3\\times 3$.',
        },
        'macierz-laplace': {
            prościej: 'Wybieramy wiersz albo kolumnę z największą liczbą zer i rozbijamy wyznacznik na mniejsze kawałki ze znakami jak na szachownicy.',
            kiedyWolno: 'Dla każdej macierzy kwadratowej dowolnego rozmiaru.',
        },
        'macierz-operacje-wierszowe': {
            prościej: 'Dodajemy do wiersza wielokrotność innego wiersza, żeby wyzerować wybrane kolumny i uprościć macierz.',
            kiedyWolno: 'W każdym kroku eliminacji Gaussa, Gaussa-Jordana, wyznaczania rzędu i wyznacznika.',
        },
        'macierz-odwrotna': {
            prościej: 'Szukamy macierzy $A^{-1}$, która po pomnożeniu przez $A$ daje macierz jednostkową z jedynkami na przekątnej.',
            kiedyWolno: 'Tylko dla macierzy kwadratowych z niezerowym wyznacznikiem ($\\det A\\neq 0$).',
        },
        'macierz-rzad': {
            prościej: 'Sprowadzamy macierz do schodków i liczymy wiersze, które nie składają się z samych zer.',
            kiedyWolno: 'Dla dowolnej macierzy (nie musi być kwadratowa).',
        },
    };
    for (const [id, extra] of Object.entries(ASK)) if (FORMULAS[id]) Object.assign(FORMULAS[id], extra);
    for (const [id, [dzial, poziom, keywords, tryExpr, expect, related]] of Object.entries(HANDBOOK)) {
        if (FORMULAS[id]) Object.assign(FORMULAS[id], { dzial: dzial, poziom: poziom, keywords: keywords, try: tryExpr, expect: expect, related: related });
    }

    /** krok jest w granicy przy zmiennej dążącej do ±∞
     * @param {Step} step */
    function atInf(step) { return /→\s*[−-]?∞/.test(step.math); }

    /** prawa strona ostatniego „=” to iloczyn samych czynników liniowych: liczba, x, (x − 2), (x + 1)²
     * @param {Step} step */
    function allLinear(step) {
        const rhs = step.math.split(' = ').pop() || '';
        const groups = rhs.match(/\([^()]*\)/g) || [];
        if (/[³⁴⁵⁶⁷⁸⁹]/.test(step.math.split(' = ')[0])) return false; // [EN] S162: hasło mówi o trójmianie (x₁, x₂, a przy x²)
        if (groups.some(g => /^\(−?[\d(]/.test(g))) return false; // [EN] S165: (2x − 1) to nie (x − x₁)
        return groups.every(g => !/[²³⁴⁵⁶⁷⁸⁹^]/.test(g)) && /^[−-]?[\d,]*x?$/.test(rhs.replace(/\([^()]*\)[²³⁴⁵⁶⁷⁸⁹]*/g, '').trim());
    }

    // Reguły kroków jako dane (spec 2026-11-24-dymki-podstawy): etykieta kroku → hasło słownika.
    // Krok, który sam ustawił `formula` (z kolorem ⟦…⟧ w miejscu użycia), ma pierwszeństwo przed tabelą.
    // Hasło musi być prawdziwe dla każdej etykiety, którą łapie wzorzec. `here` (opcjonalne) = funkcja od kroku,
    // `when` (opcjonalne) = warunek na krok, gdy sama etykieta nie wystarcza. Dymek z tabeli dostaje `fromRule: true`.
    /** @typedef {{label: string, math: string, formula?: {id: string, here?: string, fromRule?: boolean, litery?: Record<string, string>}}} Step */
    /** @type {Array<{re: RegExp, id: string, here?: (step: Step) => string, when?: (step: Step) => boolean}>} */
    const STEP_RULES = [
        { re: /^Liczę pierwiastek z delty$/, id: 'delta' },
        { re: /^Składam całość( w (liczniku|mianowniku))?$/, id: 'postac-iloczynowa', when: allLinear }, // [EN] z czynnikiem kwadratowym (x² + 1) hasło by kłamało
        { re: /^Składam całość( w (liczniku|mianowniku))?$/, id: 'skladanie-rozkladu' }, // [EN] reszta: czynnik kwadratowy zostaje
        { re: /^Wyłączam [a-z][₀-₉ₙₖᵢⱼ]* przed nawias$/, id: 'wylaczanie-przed-nawias' },
        { re: /^Zapisuję część jako ułamek$/, id: 'jaki-procent' },
        { re: /^(Mnożę ułamek przez liczbę|Liczę procent z liczby)$/, id: 'procent-z-liczby' },
        { re: /^(Najpierw nawias: )?(dodaję|odejmuję|Dodaję|Odejmuję) liczniki$/, id: 'wspolny-mianownik' },
        { re: /^Sprowadzamy do wspólnego mianownika$/, id: 'wspolny-mianownik' },
        { re: /^Rozkładam na czynniki pierwsze$/, id: 'nwd-nww' }, // [EN] tylko w NWD/NWW (rozkład liczby ma inne etykiety)
        { re: /^(Liczę q|Zapisuję postać kanoniczną)$/, id: 'wierzcholek' },
        { re: /^Rozpoznaję iloczyn$/, id: 'pochodna-iloczynu' },
        { re: /^Rozpoznaję iloraz$/, id: 'pochodna-ilorazu' },
        { re: /^Mnożę przez pochodną środka$/, id: 'pochodna-zlozona' },
        { re: /^(Całkuję przez części|Wstawiam policzoną całkę)$/, id: 'przez-czesci' },
        { re: /^Zapisujemy podstawę jako 1 \+ 1\/aₙ$/, id: 'e' },
        { re: /^Zapisuję obie strony jako potęgi /, id: 'rownosc-poteg' },
        { re: /^(Odrzucam fałszywe rozwiązanie|Sprawdzam rozwiązania)$/, id: 'rownanie-z-pierwiastkiem' }, // [EN] tylko po podniesieniu do kwadratu
        { re: /^Wartość bezwzględna jest zerem tylko dla zera$/, id: 'wartosc-bezwzgledna' },
        // układ: sposób „Podstawianie” wstawia bez „do …”, sposób „Przeciwne współczynniki” — „do pierwszego/drugiego równania”
        { re: /^(Wyznaczam [a-z][₀-₉]* z (pierwszego|drugiego) równania|Wstawiam [a-z][₀-₉]* = \S+)$/, id: 'uklad-podstawianie' },
        { re: /^(Mnożę (pierwsze|drugie) przez .+|Wstawiam [a-z][₀-₉]* = \S+ do (pierwszego|drugiego) równania)$/, id: 'uklad-przeciwne' },
        // podstawy równań (zadanie 3)
        { re: /^(Redukuję|Porządkuję i redukuję) wyrazy podobne$/, id: 'wyrazy-podobne' },
        { re: /^Opuszczam nawiasy$/, id: 'opuszczanie-nawiasow' },
        { re: /^Przenoszę ([a-z][₀-₉ₙₖᵢⱼ]* na lewo(, liczby na prawo)?|liczby na prawo|liczbę na prawo|wszystko na lewą stronę)$/, id: 'przenoszenie' },
        // [EN] tylko przez liczbę: mnożenie przez wyrażenie z x ma własne hasło (rownanie-wymierne) od silnika
        { re: /^(Odejmuję|Dodaję) .+ (od|do) obu stron: zostało zdanie (fałszywe|prawdziwe)$|^Rozwiązuję równanie liniowe$/, id: 'obie-strony' },
        { re: /^Liczę obie strony$/, id: 'kolejnosc-dzialan' },
        { re: /^Różniczkuję wynik$/, id: 'sprawdzenie-calki' },
        { re: /^(Dzielę|Mnożę) obie strony przez [−-]?\d[\d,/]*$/, id: 'obie-strony', here: s => 'c = ' + s.label.replace(/^.* przez /, '') },
        { re: /^(Zmieniam znak obu stron|Zamieniam strony)$/, id: 'obie-strony' },
        { re: /^Pierwiastkuję obie strony/, id: 'pierwiastkowanie-obu-stron' },
        { re: /^Przyrównuję każdy czynnik do zera$/, id: 'iloczyn-rowny-zero' },
        // [EN] sprawdzenie całki to pochodna wyniku (znak ′), nie wstawianie liczby
        { re: /^Sprawdzenie$/, id: 'sprawdzenie', when: s => !/′/.test(s.math) },
        { re: /^Odczytuję współczynniki( w (liczniku|mianowniku))?$/, id: 'wspolczynniki-trojmianu' },
        { re: /^(Wyznaczam|Sprawdzam|Zastrzegam) dziedzinę$|^Odrzucam rozwiązanie spoza dziedziny$/, id: 'dziedzina' },
        { re: /^Rozwiązuję oba przypadki$/, id: 'wartosc-bezwzgledna' }, // [EN] tylko po „Rozbijam na dwa przypadki” przy |…|
        { re: /^Porównuję argumenty logarytmów$/, id: 'rownosc-logarytmow' },
        { re: /^(Odkładam minus|Dzielę przez kolejne liczby pierwsze|Zbieram czynniki pierwsze)$/, id: 'czynniki-pierwsze' },
        // podstawy granic (zadanie 4). „Podstawiamy n → ∞” i „Wyrazy z n …” to jedno hasło (granice-podstawowe): oba kroki robią to samo,
        // wstawiają granice c/nᵏ → 0 i nᵏ → +∞; „Podstawiamy x = a” to inny fakt (ciągłość), więc osobne hasło.
        { re: /^(Wyłączamy .+ przed nawias|Skracamy .+)$/, id: 'granica-najwyzsza-potega', when: atInf }, // [EN] w ±∞; „Skracamy (x − a)” z punktu niżej
        { re: /^Wyłączamy potęgę z każdego wyrazu$/, id: 'granica-najwyzsza-potega' }, // [EN] podkrok przeniesiony z ↳ w js/step-focus.js
        { re: /^Skracamy \(.+\)[²³⁴⁵⁶⁷⁸⁹]?$/, id: 'skracanie-czynnika-w-granicy', when: s => !atInf(s), here: s => 'c(' + (/lim\(([a-z])→/.exec(s.math) || ['', 'x'])[1] + ') = ' + s.label.replace(/^Skracamy /, '').replace(/^\((.*)\)$|^\(([a-z])\)/, '$1$2') },
        { re: /^Zamieniam ułamek dziesiętny na zwykły$/, id: 'ulamek-dziesietny' },
        { re: /^(Wyznaczam aₙ₊₁|Badam znak różnicy|Wniosek o monotoniczności)$/, id: 'monotonicznosc-ciagu' },
        { re: /^Liczę różnicę aₙ₊₁ − aₙ$/, id: 'wspolny-mianownik' },
        { re: /^(Ograniczoność|Wniosek o zbieżności)$/, id: 'ograniczonosc-ciagu' },
        { re: /^(Ilorazy kolejnych wyrazów dążą do złotej liczby|Wzór jawny \(Bineta\))$/, id: 'zlota-liczba' },
        { re: /^Sprawdzam liczniki i mianowniki$/, id: 'ciag-arytmetyczny' },
        { re: /^Sprawdzam, czy to kolejne liczby pierwsze$/, id: 'czynniki-pierwsze' },
        { re: /^Podstawiamy [tm] = (?!√[a-z]$)/, id: 'podstawienie-w-granicy' },
        { re: /^(Wyrazy z [a-z] w mianowniku dążą do 0|Podstawiamy [a-z] → −?∞)$/, id: 'granice-podstawowe' },
        { re: /^Podstawiamy t = √[a-z]$/, id: 'podstawienie-t' }, // [EN] granica z √x: zamiana zmiennej (wariant rozkładu)
        { re: /^Podstawiamy [a-z] = /, id: 'granica-ciaglosc', when: s => /^lim\(/.test(s.math), here: s => 'a = ' + s.label.replace(/^Podstawiamy [a-z] = /, '') },
        { re: /^Granica jednostronna .+[⁺⁻]$/, id: 'granica-jednostronna' },
        { re: /^(Rozbijamy na dwie różnice|Liczymy (pierwszą|drugą) różnicę|Dodajemy granice)$/, id: 'granica-sumy' },
        { re: /^(Granica iloczynu to iloczyn granic|Mnożymy granice)$/, id: 'granica-iloczynu' },
        { re: /^Grupujemy w dwie różnice$/, id: 'sprzezenie' },
        { re: /^Logarytm jest ciągły$/, id: 'ciaglosc-logarytmu' },
        // analiza i reszta (zadanie 5)
        { re: /^Liczę pierwiastek z delty (w liczniku|w mianowniku)$/, id: 'delta' },
        { re: /^(Upraszczam pierwiastek z delty|Wyciągam kwadrat spod pierwiastka|Wyłączam liczbę spod pierwiastka)$/, id: 'pierwiastek-iloczynu' },
        { re: /^Wciągam liczbę do nawiasu( w (liczniku|mianowniku))?$/, id: 'wciaganie-do-nawiasu' },
        { re: /^Wciągam liczbę do nawiasów$/, id: 'opuszczanie-nawiasow' },
        { re: /^(Wyłączam liczbę przed nawias( i zmieniam znaki)?|Wyłączam liczbę ujemną przed nawias)$/, id: 'wylaczanie-przed-nawias' },
        { re: /^(Wyłączam minus przed ułamek( i skracam)?|Zmieniam znak licznika i mianownika|Przenoszę minus do (mianownika|licznika))$/, id: 'znak-ulamka' },
        { re: /^Rozkładamy na czynniki$/, id: 'skladanie-rozkladu' },
        { re: /^Rozkładam mianownik$/, id: 'skladanie-rozkladu' },
        { re: /^Szukam pierwiastka wśród dzielników( w (liczniku|mianowniku))?$/, id: 'bezout' },
        { re: /^Pilnujemy znaku dla [a-z] → −∞$/, id: 'pierwiastek-z-kwadratu', when: s => /√\(.²\)/.test(s.math) },
        { re: /^Pilnujemy znaku dla [a-z] → −∞$/, id: 'liczba-przeciwna', when: s => /< 0, więc −. > 0/.test(s.math) },
        { re: /^(Stała zostaje przed pochodną|Mnożę przez stałą|Rozbijam na sumę pochodnych)$/, id: 'liniowosc-pochodnej' },
        { re: /^(Stałą wyłączam przed całkę|Mnożę przez wyłączoną stałą|Całka sumy to suma całek|Całkuję każdą część)$/, id: 'liniowosc-calki' },
        { re: /^Całkuję stałą$/, id: 'calka-potegi' },
        { re: /^(Zapisuję ułamki proste|Wyznaczam A i B|Wstawiam A i B|Rozkład na ułamki proste|Każdy ułamek daje logarytm)$/, id: 'ulamki-proste' },
        { re: /^Dzielę licznik przez mianownik$/, id: 'dzielenie-z-reszta' },
        // [EN] tylko całki: te etykiety wypisuje wyłącznie js/math-calculus.js
        { re: /^(Podstawienie: [a-z] = .+|Wracam do zmiennej [a-z])$/, id: 'podstawienie-w-calce' },
        { re: /^Sprawdzenie$/, id: 'sprawdzenie-calki', when: s => /′/.test(s.math) },
        { re: /^(Najpierw nawias: (dodaję|odejmuję|mnożę|dzielę|potęguję)|Dodaję|Odejmuję|Mnożę|Dzielę|Potęguję|Liczę prawą stronę|Upraszczam lewą stronę|Upraszczam obie strony)$/, id: 'kolejnosc-dzialan' },
        { re: /^Skracam (ułamek|\(.+\)[⁰¹²³⁴⁵⁶⁷⁸⁹]*|[a-z][₀-₉ₙₖᵢⱼ]*[⁰¹²³⁴⁵⁶⁷⁸⁹]*)$/, id: 'skracanie-ulamka' },
        // [EN] „Szukam miejsc zerowych” i „Odczytuję znak z paraboli” dostają hasło od silnika (zależy od liczby miejsc zerowych)
        { re: /^Brak miejsc zerowych$/, id: 'znak-trojmianu' },
        { re: /^Granice jednostronne są (różne|równe)$/, id: 'granica-jednostronna' },
        { re: /^Tuż z (lewej|prawej), np\. [a-z] = /, id: 'granica-jednostronna' },
        { re: /^Wyłączam wspólny czynnik przed nawias$/, id: 'wylaczanie-przed-nawias' },
        { re: /^Delta ujemna: (brak rozwiązań|ten czynnik nie daje rozwiązań)$/, id: 'delta' },
        { re: /^Liczymy osobno granicę wyrażenia pod logarytmem$/, id: 'ciaglosc-logarytmu' },
        { re: /^Zmienna się skróciła, a zostało zdanie (fałszywe|prawdziwe)$/, id: 'wyrazy-podobne' },
        { re: /^Wartość bezwzględna nie jest ujemna$/, id: 'wartosc-bezwzgledna' },
        { re: /^Pierwiastek nie jest ujemny$/, id: 'rownanie-z-pierwiastkiem' },
        // [EN] układ zależny: jedno równanie to drugie pomnożone przez liczbę
        { re: /^(Lewe strony są proporcjonalne|Prawe strony też — to jedno równanie)$/, id: 'obie-strony' },
        { re: /^(Wymnażam nawiasy|Wymnażamy licznik)$/, id: 'opuszczanie-nawiasow' },
        { re: /^Łączymy wyrazy podobne w liczniku$/, id: 'wyrazy-podobne' },
        { re: /^Zapisujemy ułamek z policzonym licznikiem$/, id: 'wspolny-mianownik' },
        { re: /^Wyznaczam miejsca zerowe$/, id: 'iloczyn-rowny-zero' },
        { re: /^(Liczę W[a-z][₀-₉]* i W[a-z][₀-₉]*|Dzielę przez W)$/, id: 'cramer' },
        { re: /^Mnożę(, potęguję i redukuję wyrazy podobne| i potęguję)$/, id: 'kolejnosc-dzialan' },
        { re: /^Redukujemy wyrazy podobne w (liczniku|mianowniku)$/, id: 'wyrazy-podobne' },
        { re: /^Mnożymy ułamki$/, id: 'mnozenie-ulamkow' },
        { re: /^Rozwiązuję podwójną nierówność$/, id: 'wartosc-bezwzgledna' },
        { re: /^Kwadrat nie może być ujemny$/, id: 'pierwiastkowanie-obu-stron' },
        { re: /^Porządkuję równania$/, id: 'przenoszenie' },
        { re: /^Wyliczam [a-z]$/, id: 'okresowosc' },
        { re: /^Łączę serie rozwiązań$/, id: 'okresowosc' },
        { re: /^Skracam przez (sin|cos)\(/, id: 'skracanie-ulamka' },
        { re: /^Przenoszę cosinus na prawo$/, id: 'przenoszenie' },
        { re: /^Zastrzegam cos\(.+\) ≠ 0$/, id: 'tg-iloraz' },
        { re: /^Zapisuję ułamek przy x jako liczbę razy x$/, id: 'liczba-przy-x' },
        { re: /^Kombinacje \(symbol Newtona\)$/, id: 'symbol-newtona' },
        { re: /^Wariacje bez powtórzeń$/, id: 'wariacje' },
        { re: /^Permutacje$/, id: 'permutacje' },
        { re: /^Stosuję wzory na sumy potęg$/, id: 'suma-poteg' },
        { re: /^Wzór ogólny ciągu arytmetycznego$/, id: 'ciag-arytmetyczny' },
        { re: /^Wzór ogólny ciągu geometrycznego$/, id: 'ciag-geometryczny' },
        { re: /^Wzór rekurencyjny ciągu$/, id: 'ciag-fibonacciego' },
    ];
    // Kroki-stwierdzenia: bez dymku z założenia (spec, cel 2). Lista ma być krótka; każde dopisanie z uzasadnieniem.
    // „Granica” bez symbolu nieoznaczonego: krok z symbolem ma już formula „nieoznaczone” od silnika.
    // Pierwsza pozycja = stwierdzenia bez zdania „dlaczego” w js/step-why.js (zgodność pilnuje test/step-coverage.js).
    /** @type {RegExp[]} */
    const STATEMENTS = [
        /^(Wynik|Odpowiedź|Punkty|Liczba rzymska|Pochodna|Pierwsza pochodna|Druga pochodna|Trzecia pochodna|Pochodna rzędu \d+|Równanie|Równanie trygonometryczne|Wyrażenie|Funkcja(?:, po [a-z] \([^)]+\))?|Całka|Pole między wykresami|Pole pod wykresem|Układ równań|Nierówność|Działanie|Liczba|Liczba w postaci a \+ bi|Liczby|Macierz|Wynik w przybliżeniu|Wzór ogólny ciągu|Liczę kolejne wyrazy ciągu|Suma szeregu|Rozpisuję składniki sumy|Wyrazy ciągu|Sprawdzam różnice kolejnych wyrazów|Sprawdzam ilorazy kolejnych wyrazów|Sprawdzam drugie różnice|Sprawdzam zależność rekurencyjną|Wzór ogólny ciągu kwadratowego|Kolejny wyraz ciągu|Granica ciągu przy [a-z] → ∞|Niewiadoma jest jedna — rozwiązuję \S+ równanie|Układ nierówności|Układ równań i nierówności|Rozwiązuję (?:pierwszą|drugą|trzecią|czwartą|piątą|szóstą) nierówność|Najpierw rozwiązuję równanie)$/,
        /^Granica(?:\s+ciągu\b.*)?$/,
    ];
    /** ustawia `step.formula = { id }` z tabeli, gdy krok go nie ma i nie jest stwierdzeniem; mutuje i zwraca krok
     * @param {Step} step */
    function attachRule(step) {
        if (!step || step.formula || STATEMENTS.some(re => re.test(step.label))) return step;
        const rule = STEP_RULES.find(r => r.re.test(step.label) && (!r.when || r.when(step)));
        if (!rule) return step;
        step.formula = { id: rule.id, fromRule: true };
        if (rule.here) step.formula.here = rule.here(step);
        return step;
    }

    // ── jedne litery we wzorze dymku i w „W tym zadaniu:” ──
    // Wzór ogólny ma stałe litery (u, v, t, x…), a krok bierze inne, gdy te są już zajęte (pochodna po u: f i g). Dymek rysuje
    // wzór literami kroku: `formula.litery` = { litera wzoru: litera z kroku }. Pilnuje tego test/formula-popups.js.
    /** litery z LaTeX-u jako osobne trafienia; polecenia (\\sin), treść \\text{…} i d z „dx” bez zmian @param {string} tex @param {(l: string) => string} fn */
    const mapLetters = (tex, fn) => tex.replace(/\\(?:text|operatorname|mathrm|mathbf|begin|end)\{[^}]*\}|\\[a-zA-Z]+|[a-zA-Z]/g, (m, at) => m.length > 1 || (m === 'd' && /[a-zA-Z]/.test(tex[at + 1] || '')) ? m : fn(m));
    /** @param {string} tex @returns {Set<string>} */
    function texLetters(tex) { /** @type {Set<string>} */ const out = new Set(); mapLetters(tex, (l) => { out.add(l); return l; }); return out; }
    /** wpis słownika z literami z kroku (wzór i kawałki $…$ w opisach) @param {any} f @param {Record<string, string>} [litery] */
    function inLetters(f, litery) {
        if (!f || !litery) return f;
        const swap = (/** @type {string} */ t) => mapLetters(t, (l) => litery[l] || l), prose = (/** @type {string} */ t) => t.replace(/\$([^$]+)\$/g, (_m, t2) => '$' + swap(t2) + '$');
        const out = Object.assign({}, f, { tex: swap(f.tex) });
        ['why', 'kiedyWolno', 'skąd'].forEach((k) => { if (f[k]) out[k] = prose(f[k]); });
        return out;
    }
    /** „W tym zadaniu:” w kawałkach do narysowania: wiersze, a w nich pary { słowo, zapis }; słowo („licznik:”, „reszta”) to zwykły tekst
     * @param {string} here @returns {{słowo: string, zapis: string}[][]} */
    function herePairs(here) {
        return here.split('\n').map((row) => row.split(', ').map((pair) => {
            const m = /^([a-ząćęłńóśźż]{3,}:?) (.+)$/.exec(pair);
            return m ? { słowo: m[1], zapis: m[2] } : { słowo: '', zapis: pair };
        }));
    }
    const COLORS = /[⟦⟧⦃⦄⦅⦆⦇⦈⟪⟫]/g;
    /** litery zapisu kroku: pojedyncze, bez nazw funkcji, słów, e oraz spójnika „i”; d z „dx” się nie liczy @param {string} t @returns {string[]} */
    const plainLetters = (t) => (t.replace(COLORS, '').replace(/\bd([a-z])\b/g, '$1').match(/(?<![\p{L}])[a-zA-Z](?![\p{L}])/gu) || []).filter((l) => l !== 'e' && l !== 'i');
    /** nazwa definiowana w parze „a = 1”, „dv = …”, „f(t) = …”, „x₁ = …” → jej litera; '' = to nie definicja @param {string} zapis */
    const defined = (zapis) => (/^d?([a-zA-ZΔ])(?:[₀-₉ₙₖ]+|\([^()]*\))? = /.exec(zapis.replace(COLORS, '')) || ['', ''])[1];
    // reguły z jedną zmienną x: krok bez „W tym zadaniu” też ma dymek w zmiennej zadania (∫ … dt), jak pozostałe kroki tej reguły
    const X_RULES = ['ulamki-proste', 'wartosc-bezwzgledna', 'calka-arctg', 'calka-cykliczna', 'okres-funkcji', 'calka-potegi', 'tablica-calek', 'pochodna-potegi', 'tablica-pochodnych', 'postac-iloczynowa'];
    /** dwie role nie mogą dostać jednej litery: gdy x → f, a we wzorze stoi już f (f(x) = …), tamto f dostaje wolną literę
     * @param {any} f @param {Record<string, string>} litery @param {string[]} busy litery zajęte przez krok @returns {Record<string, string>} */
    function distinct(f, litery, busy) {
        const out = Object.assign({}, litery), used = texLetters([f.tex].concat(['why', 'kiedyWolno', 'skąd'].flatMap((k) => (f[k] || '').match(/\$[^$]+\$/g) || [])).join(' '));
        Object.entries(litery).forEach(([k, l]) => {
            if (k === l || !used.has(l) || (out[l] || l) !== l) return;
            const pool = /[fgh]/.test(l) ? ['f', 'g', 'h', 'k', 'F', 'G', 'H'] : ['m', 'n', 'p', 'q', 'k', 's', 'w', 'r', 'z', 'M', 'N'];
            out[l] = pool.find((n) => !used.has(n) && !busy.includes(n) && !Object.values(out).includes(n)) || l;
        });
        return out;
    }
    /**
     * dobiera litery dymku do kroku: x wzoru → zmienna zadania (lim t→2), a litera wzoru, która jest już w zadaniu („a = b, b = 3”), dostaje nową nazwę
     * @param {Step} step
     */
    function fitLetters(step) {
        const fm = step && step.formula, f = fm && FORMULAS[fm.id];
        if (!f) return step;
        const busy = plainLetters(step.math + ' ' + (fm.here || ''));
        if (fm.litery) { fm.litery = distinct(f, fm.litery, busy); return step; } // litery podane przez silnik
        if (!fm.here) { // „(sin(u))′ = cos(u),  u = 3x” w de l'Hospitalu: środek nazywa się u, więc we wzorze też
            const m = fm.id === 'pochodna-zlozona' ? /\)′ = .*?,  ([a-z]) = /.exec(step.math) : null;
            if (m) fm.litery = { t: m[1] };
            const own = [...new Set(busy.filter((l) => /[a-z]/.test(l)))], v = own.length === 1 && own[0] !== 'x' && X_RULES.includes(fm.id) ? own[0] : '';
            // całka po a, niewiadoma a, b albo c: w tych dwóch regułach litery są już współczynnikami w krokach obok
            if (v && !(/^(postac-iloczynowa|calka-cykliczna)$/.test(fm.id) && /[abc]/.test(v))) fm.litery = distinct(f, { x: v }, busy);
            return step;
        }
        const used = texLetters(f.tex), pairs = herePairs(fm.here).flat().map((p) => p.zapis), names = pairs.map(defined);
        const right = plainLetters(pairs.map((p) => p.split(' = ').slice(1).join(' ')).join(' ')), lim = /lim\(([a-z])→/.exec(step.math);
        /** @type {Record<string, string>} */ let out = {};
        const all = plainLetters(step.math).concat(right, names.filter(Boolean)), own = [...new Set(all.filter((l) => !used.has(l) && /[a-z]/.test(l)))];
        if (used.has('x') && !all.includes('x')) { const v = lim ? lim[1] : own.length === 1 ? own[0] : ''; if (v) out = distinct(f, { x: v }, all); }
        names.forEach((n) => {
            if (!n || !used.has(n) || out[n] || !(right.includes(n) || (lim && lim[1] === n))) return;
            out[n] = ['m', 'n', 'p', 'q', 'k', 's', 'w'].find((l) => !used.has(l) && !all.includes(l) && !Object.values(out).includes(l)) || n;
        });
        if (!Object.keys(out).length) return step;
        fm.litery = out;
        fm.here = fm.here.replace(/(^|\n|, )([⟦⦃⦅⦇]?)([a-zA-Z])(?=(?:[₀-₉ₙₖ]+|\([^()]*\))? = )/g, (_m, sep, c, l) => sep + c + (out[l] || l));
        return step;
    }

    /** litery dymków w całym sposobie: krok bez „W tym zadaniu” bierze nazwy z kroku tej samej reguły, który je podaje @param {Step[]} steps */
    function fitSteps(steps) {
        steps.forEach(fitLetters);
        steps.forEach(({ formula: f }) => {
            if (!f || f.here || !f.litery || !f.litery.x) return;
            const x = f.litery.x, named = steps.find(({ formula: o }) => !!o && o.id === f.id && !!o.here && !!o.litery && o.litery.x === x);
            if (named && named.formula) f.litery = named.formula.litery;
        });
    }

    const API = { FORMULAS: FORMULAS, DZIALY: DZIALY, STEP_RULES: STEP_RULES, STATEMENTS: STATEMENTS, attachRule: attachRule, fitSteps: fitSteps, inLetters: inLetters, texLetters: texLetters, herePairs: herePairs, defined: defined };
    const g = /** @type {any} */ (typeof window !== 'undefined' ? window : globalThis);
    g.MATM0_FORMULAS = API;
    if (typeof module !== 'undefined' && module.exports) module.exports = API;
})();
