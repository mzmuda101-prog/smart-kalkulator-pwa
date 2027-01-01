/* ============================================================
   [EN] Live hint rules + known commands for Standard calculator (T4-17, T4-19).
   No DOM — safe for Node tests via window.MATM0_HINT.
   ============================================================ */
(function () {
    'use strict';

    function norm(s) { // [EN] lowercase + strip diacritics (incl. ł) for fuzzy & rule match
        return String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/ł/g, 'l');
    }

    function lastToken(raw) {
        var m = String(raw || '').trim().match(/([^\s]+)\s*$/);
        return m ? m[1] : '';
    }

    function chip(label, insert) { return { label: label, insert: insert }; }

    // Konwersja albo przedział jest już pełnym poleceniem. Doklejanie następnej
    // akcji („na lb”, „+ 10%”, „w Tokio”) daje zaskakujący, często bezsensowny ciąg.
    function hasCompleteTransform(n) {
        return /\b(?:na|to|in)\s+[^\s]+/.test(n)
            || /\bw\s+(?:(?:zl|pln|eur|usd|gbp|chf)\b|[$€£](?=\s|$))/.test(n)
            || /\bod\s+\d{1,2}:\d{2}\s+do\s+\d{1,2}:\d{2}/.test(n);
    }

    var QUOTE_QUERY_RE = /\b(?:akcj[aei]|gielda|notowania|stock|etf|btc|eth)\b|\$/;

    // Pogoda ma własne reguły odpalane PRZED hasCompleteTransform — dzięki temu
    // „pogoda na jutro” (mimo „na”) i „weather in Paris” (mimo „in”) dostają chipy.
    var WEATHER_DOMAIN_RE = /(?:^|\s)(?:pogoda|pogode|prognoza|prognoze|temperatura|temperature|odczuwaln[ae]|weather|forecast|feels\s+like)(?=$|\s|[?.!,])|^(?:(?:jaka(?:\s+(?:jest|bedzie))?|ile\s+wynosi|sprawdz|pokaz)\s+)?temp(?=$|\s|[?.!,])/;
    var WEATHER_HAS_UNIT_RE = /(?:^|\s)(?:(?:na|w|do|in|to)\s+°?(?:c|f|celsjus[a-z]*|fahrenheit[a-z]*)|°[cf])(?=$|\s|[?.!,])/;
    var WEATHER_HAS_MOD_RE = /(?:^|\s)(?:jutro|pojutrze|tomorrow|day\s+after\s+tomorrow|dzis|dzisiaj|today|teraz|now|odczuwaln[ae]|feels\s+like|(?:za|in)\s+\d{1,2}\s*(?:h|godz[a-z]*|hours?|dni|dzien|dnia|days?)|poniedzialek|wtorek|srode|sroda|czwartek|piatek|sobote|sobota|niedziele|niedziela|monday|tuesday|wednesday|thursday|friday|saturday|sunday)(?=$|\s|[?.!,])/;
    var WEATHER_CITY_STOP_RE = /^(?:na|za|w|we|in|do|od|dla|for|o|to|on|at|po|z|ze)$/;
    var WEATHER_PL_TIME_RE = '(?:(?:na\\s+)?(?:jutro|pojutrze|dzis|dzisiaj)|za\\s+\\d{1,2}\\s*(?:h|godz[a-z]*|dni|dzien|dnia)|(?:(?:w|we|na)\\s+)?(?:poniedzialek|wtorek|srode|sroda|czwartek|piatek|sobote|sobota|niedziele|niedziela)|odczuwaln[ae])';
    var WEATHER_EN_TIME_RE = '(?:tomorrow|day\\s+after\\s+tomorrow|today|in\\s+\\d{1,2}\\s*(?:h|hours?|days?)|(?:on\\s+)?(?:monday|tuesday|wednesday|thursday|friday|saturday|sunday)|feels\\s+like)';
    var WEATHER_PL_TIME_PREFIX_RE = new RegExp('^(?:(?:jaka(?:\\s+(?:jest|bedzie))?|sprawdz|pokaz)\\s+)?(?:pogoda|pogode|prognoza|prognoze)\\s+' + WEATHER_PL_TIME_RE + '(?:\\s+(?:w|we|dla))?$');
    var WEATHER_EN_TIME_PREFIX_RE = new RegExp("^(?:(?:what(?:'s|\\s+is)|whats)\\s+)?(?:weather|forecast)\\s+" + WEATHER_EN_TIME_RE + '(?:\\s+(?:in|for))?$');
    var INCOMPLETE_WEATHER_TIME_RE = new RegExp("^(?:(?:jaka(?:\\s+(?:jest|bedzie))?|sprawdz|pokaz|what(?:'s|\\s+is)|whats)\\s+)?(?:pogoda|pogode|prognoza|prognoze|temperatura|temperature|temp|weather|forecast)\\s+(?:" + WEATHER_PL_TIME_RE + '|' + WEATHER_EN_TIME_RE + ')(?:\\s+(?:w|we|in|dla|for))?$');

    var WEATHER_RULES = [
        {
            test: function (n) { return /^(?:(?:jaka(?:\s+(?:jest|bedzie))?|sprawdz|pokaz)\s+)?(?:pogoda|pogode|prognoza|prognoze)(?:\s+(?:w|we))?$/.test(n); },
            chips: function (n) {
                if (/\s(?:w|we)$/.test(n)) return [chip('Wrocław', ' Wrocław'), chip('Warszawa', ' Warszawa'), chip('Kraków', ' Kraków')];
                return [chip('Wrocław', ' Wrocław'), chip('Warszawa', ' Warszawa'), chip('jutro', ' jutro'), chip('za 4 h', ' za 4 h')];
            }
        },
        {
            test: function (n) { return /^(?:(?:jaka(?:\s+(?:jest|bedzie))?|sprawdz|pokaz)\s+)?(?:pogoda|pogode|prognoza|prognoze)\s+na$/.test(n); },
            chips: function () {
                return [chip('jutro', ' jutro'), chip('pojutrze', ' pojutrze')];
            }
        },
        {
            test: function (n) { return /^(?:(?:what(?:'s|\s+is)|whats)\s+)?(?:weather|forecast)(?:\s+in)?$/.test(n); },
            chips: function (n) {
                if (/\sin$/.test(n)) return [chip('Paris', ' Paris'), chip('London', ' London')];
                return [chip('Paris', ' Paris'), chip('London', ' London'), chip('tomorrow', ' tomorrow'), chip('in 4 h', ' in 4 h')];
            }
        },
        {
            test: function (n) {
                return WEATHER_PL_TIME_PREFIX_RE.test(n)
                    || /^(?:na\s+)?(?:jutro|pojutrze)\s+(?:pogoda|pogode|prognoza|prognoze)(?:\s+(?:w|we|dla))?$/.test(n);
            },
            chips: function () {
                return [chip('Wrocław', ' Wrocław'), chip('Warszawa', ' Warszawa'), chip('Kraków', ' Kraków')];
            }
        },
        {
            test: function (n) {
                return WEATHER_EN_TIME_PREFIX_RE.test(n)
                    || /^(?:tomorrow|day\s+after\s+tomorrow)\s+(?:weather|forecast)(?:\s+(?:in|for))?$/.test(n);
            },
            chips: function () {
                return [chip('Paris', ' Paris'), chip('London', ' London')];
            }
        },
        {
            test: function (n) { return /^(?:(?:jaka(?:\s+(?:jest|bedzie))?|ile\s+wynosi|sprawdz|pokaz)\s+)?(?:temperatura|temp|odczuwaln[ae])(?:\s+(?:w|we))?$/.test(n); },
            chips: function () {
                return [chip('Wrocław', ' Wrocław'), chip('Warszawa', ' Warszawa'), chip('Paryż', ' Paryż')];
            }
        },
        {
            test: function (n) { return /^(?:(?:what(?:'s|\s+is)|whats)\s+)?(?:temperature|feels\s+like)(?:\s+in)?$/.test(n); },
            chips: function () {
                return [chip('Paris', ' Paris'), chip('London', ' London')];
            }
        },
        {
            // PL: pogoda/temperatura + miasto (bez modyfikatora czasu, odczuwalnej ani jednostki)
            test: function (n) {
                if (WEATHER_HAS_UNIT_RE.test(n) || WEATHER_HAS_MOD_RE.test(n)) return false;
                var m = n.match(/^(?:(?:jaka(?:\s+(?:jest|bedzie))?|ile\s+wynosi|sprawdz|pokaz)\s+)?(?:pogoda|pogode|prognoza|prognoze|temperatura|temp)\s+(?:(?:w|we|dla)\s+)?(.+)$/);
                if (!m) return false;
                var city = m[1].replace(/[?.!,]+$/, '').trim();
                return city.length >= 2 && !/\d/.test(city) && !WEATHER_CITY_STOP_RE.test(city) && !/\s+(?:na|za|w|we|in|do|to)$/.test(city);
            },
            chips: function () {
                return [chip('jutro', ' jutro'), chip('pojutrze', ' pojutrze'), chip('za 4 h', ' za 4 h'), chip('odczuwalna', ' odczuwalna')];
            }
        },
        {
            // EN: weather/forecast/temperature + city (no modifier or target temp unit yet)
            test: function (n) {
                if (WEATHER_HAS_UNIT_RE.test(n) || WEATHER_HAS_MOD_RE.test(n)) return false;
                var m = n.match(/^(?:(?:what(?:'s|\s+is)|whats)\s+)?(?:weather|forecast|temperature)\s+(?:(?:in|for)\s+)?(.+)$/);
                if (!m) return false;
                var city = m[1].replace(/[?.!,]+$/, '').trim();
                return city.length >= 2 && !/\d/.test(city) && !WEATHER_CITY_STOP_RE.test(city) && !/\s+(?:in|to|for|on|at)$/.test(city);
            },
            chips: function () {
                return [chip('tomorrow', ' tomorrow'), chip('in 4 h', ' in 4 h'), chip('feels like', ' feels like')];
            }
        }
    ];

    function weatherLiveHints(n) {
        if (!WEATHER_DOMAIN_RE.test(n)) return null;
        if (WEATHER_HAS_UNIT_RE.test(n)) return [];
        for (var i = 0; i < WEATHER_RULES.length; i++) {
            if (WEATHER_RULES[i].test(n)) return WEATHER_RULES[i].chips(n) || [];
        }
        return [];
    }

    // Kontekstowe podpowiedzi (T4-17) — chipy doklejają fragment do bieżącego wyrażenia.
    var LIVE_RULES = [
        {
            test: function (n) { return /^(?:czas\s+dojazdu|dojazd|trasa|odleglosc|dystans)(?:\s+z)?$/.test(n); },
            chips: function (_raw, n) {
                if (/\sz$/.test(n)) return [chip('Gdańska do Krakowa', ' Gdańska do Krakowa'), chip('Warszawy do Berlina', ' Warszawy do Berlina')];
                return [chip('z Gdańska do Krakowa', ' z Gdańska do Krakowa'), chip('z Warszawy do Berlina', ' z Warszawy do Berlina')];
            }
        },
        {
            test: function (n) { return /^(?:travel\s+time|distance)(?:\s+from)?$/.test(n); },
            chips: function (_raw, n) {
                if (/\sfrom$/.test(n)) return [chip('Paris to Lyon', ' Paris to Lyon')];
                return [chip('from Paris to Lyon', ' from Paris to Lyon')];
            }
        },
        {
            test: function (n) { return /^(?:akcje|kurs\s+akcji|cena\s+akcji|gielda|notowania|stock|etf)$/.test(n); },
            chips: function () {
                return [chip('AAPL', ' AAPL'), chip('CDR.WA', ' CDR.WA'), chip('NVDA', ' NVDA')];
            }
        },
        {
            test: function (n) { return /^kurs$/.test(n); },
            chips: function () {
                return [chip('BTC', ' BTC'), chip('ETH', ' ETH'), chip('akcji AAPL', ' akcji AAPL')];
            }
        },
        {
            test: function (n) { return /^(?:czas|teraz|ktora\s+godzina|jaka\s+godzina)\s+(?:w|we)$/.test(n); },
            chips: function () {
                return [chip('Tokio', ' Tokio'), chip('Londyn', ' Londyn'), chip('Nowy Jork', ' Nowy Jork')];
            }
        },
        {
            test: function (n) { return /^(?:time|now)\s+in$/.test(n); },
            chips: function () {
                return [chip('Tokyo', ' Tokyo'), chip('London', ' London')];
            }
        },
        {
            test: function (n) { return /\bdzis\b$/.test(n) || n === 'today' || /\btoday$/.test(n); },
            chips: function () {
                return [chip('+ 90 dni', ' + 90 dni'), chip('- 2 dni', ' - 2 dni'), chip('+ 20h', ' + 20h'), chip('za 3 tygodnie', ' za 3 tygodnie')];
            }
        },
        {
            test: function (n) { return /^(?:teraz|czas|time)$/.test(n); },
            chips: function () {
                return [chip('- 2 dni', ' - 2 dni'), chip('+ 90 min', ' + 90 min'), chip('w Tokio', ' w Tokio'), chip('in Kyoto', ' in Kyoto')];
            }
        },
        {
            test: function (n) { return /^ile dni$/.test(n); },
            chips: function () {
                return [chip('do 1.09', ' do 1.09'), chip('od 1.01 do 1.02', ' od 1.01 do 1.02')];
            }
        },
        {
            test: function (n) { return /\b\d+\s*kg\b/.test(n) || /\bkg\b$/.test(n); },
            chips: function () {
                return [chip('+ 300 g', ' + 300 g'), chip('na lb', ' na lb'), chip('* 12', ' * 12')];
            }
        },
        {
            test: function (n) { return !QUOTE_QUERY_RE.test(n) && (/\b\d+\s*(zl|pln)\b/.test(n) || /\b(zl|pln)\b$/.test(n)); },
            chips: function () {
                return [chip('+ 20 eur', ' + 20 eur'), chip('na usd', ' na usd'), chip('+ 23% vat', ' + 23% vat')];
            }
        },
        {
            // PIT/pensja — po samym słowie podpowiedz warianty (kwota dopisywana przez usera)
            test: function (n) { return /^(pit|podatek)$/.test(n); },
            chips: function () {
                return [chip('liniowy', ' liniowy '), chip('wspólnie', ' wspólnie '), chip('od 90 000', ' od 90 000')];
            }
        },
        {
            test: function (n) { return /^(pensja|uop|wynagrodzenie)$/.test(n); },
            chips: function () {
                return [chip('7 000', ' 7 000'), chip('netto 5 000', ' netto 5 000'), chip('7 000 do 26', ' 7 000 do 26')];
            }
        },
        {
            test: function (n) { return /^\d{1,2}:\d{2}$/.test(n); },
            chips: function () {
                return [chip('+ 3h', ' + 3h'), chip('w Londynie na Tokio', ' w Londynie na Tokio')];
            }
        },
        {
            test: function (n) { return !QUOTE_QUERY_RE.test(n) && /\b\d+\s*(eur|usd|gbp)\b/.test(n); },
            chips: function () {
                return [chip('na zł', ' na zł'), chip('+ 10%', ' + 10%')];
            }
        },
        {
            test: function (n) { return /\b\d+\s*(km|m)\b/.test(n) && !/\bna\b/.test(n) && !/[*\/×÷^]/.test(n); },
            chips: function () {
                return [chip('+ 300 m', ' + 300 m'), chip('na ft', ' na ft')];
            }
        },
        {
            test: function (n) { return /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/.test(n); },
            chips: function () {
                return [chip('na rgb', ' na rgb'), chip('na oklch', ' na oklch'), chip('na hsl', ' na hsl')];
            }
        },
        {
            test: function (n) { return /\b\d+\s*kw\b/.test(n) && !/\bna\b/.test(n) && !/[*\/×÷^]/.test(n); },
            chips: function () {
                return [chip('* 3 h 30 min', ' * 3 h 30 min'), chip('na W', ' na W')];
            }
        },
        {
            test: function (n) { return /^(?:modul|argument|sprzezenie)$/.test(n); },
            chips: function () {
                return [chip('3+4i', ' 3+4i'), chip('1+i', ' 1+i')];
            }
        },
        {
            test: function (n) { return /^postac$/.test(n); },
            chips: function () {
                return [chip('trygonometryczna 1+i', ' trygonometryczna 1+i'), chip('wykładnicza 1+i', ' wykładnicza 1+i'), chip('kanoniczna x^2-4x+3', ' kanoniczna x^2-4x+3')];
            }
        },
        {
            test: function (n) { return /^pierwiastki$/.test(n); },
            chips: function () {
                return [chip('3 stopnia z -8', ' 3 stopnia z -8'), chip('kwadratowe z 3+4i', ' kwadratowe z 3+4i'), chip('4 stopnia z 16', ' 4 stopnia z 16')];
            }
        },
        {
            test: function (n) { return /^(?:det|wyznacznik|odwrotna|rzad|rank|transpozycja|slad)$/.test(n); },
            chips: function () {
                return [chip('2×2', ' [[1, 2], [3, 4]]'), chip('3×3', ' [[1, 2, 3], [0, 4, 5], [1, 0, 6]]')];
            }
        },
        {
            test: function (n) { return /^(?:gauss|cramer)$/.test(n); },
            chips: function () {
                return [chip('2×2 macierz', ' [[2, 1 | 5], [1, -1 | 1]]'), chip('równania', ' 2x + y = 5; x - y = 1')];
            }
        }
    ];

    // Znane komendy do autocomplete (T4-16) i fuzzy (T4-19).
    var KNOWN_COMMANDS = [
        'dziś + 90 dni', 'dziś - 2 dni', 'za 3 tygodnie', 'ile dni do 1.09',
        'od 9:30 do 17:15', '17:00 + 3h', '17:00 w Londynie na Tokio',
        'czas w Tokio', 'time in Tokyo', 'time in Kyoto', 'która godzina w Tokio',
        'teraz w Tokio', 'teraz NYC', 'now in London', 'teraz Kyoto',
        '2 kg + 300 g', '5 km + 300 m', '100 zł + 20 eur', '20 eur na zł',
        '100 usd', 'sqrt(144)', 'pierwiastek z 144', '2^10', '20% z 150',
        'brutto 1000', 'netto 1230', 'pit 90000', 'pit liniowy 90000', 'pit wspólnie 200000',
        'ryczałt 12% od 100000', 'pensja 7000', 'pensja netto 5000', 'sin(30 deg)', '2 in na px przy 96 ppi',
        '108m+900m', 'ans*2', '2+2', 'pi', 'e',
        // warianty obsłużone przez warstwę synonimów (js/synonyms.js) — autocomplete
        // i fuzzy mają je podpowiadać, skoro silnik już je liczy
        'ile godzin od 8:00 do 16:30', 'ile tygodni do 25.12', '20% z 5 km',
        'podziel 250 zł na 4', 'średnia 2 4 6', 'mediana 2 4 8', 'suma z 12 15 18',
        // rozwiązania krok po kroku (js/math-steps.js)
        'rozwiąż 2x + 3 = 7', 'rozwiąż x^2 - 5x + 6 = 0', 'uprość (x + 1)^2', 'rozłóż x^2 - 4', 'kroki 1/2 + 1/3',
        'pochodna x^3 * sin(x)', 'całka x * e^x', 'całka x^2 od 0 do 1',
        'pochodna druga x^4', 'pochodna x^3 w x=2', 'styczna x^2 w x=1', 'miejsca zerowe x^2 - 4', 'x^2 + 1 dla x=3',
        'delta x^2 - 4x + 3', 'postać kanoniczna x^2 - 4x + 3', 'dzielniki 36', 'czy 97 jest pierwsza',
        'odchylenie(2; 4; 4; 4; 5; 5; 7; 9)', 'wariancja(1; 2; 3)', 'arcctg(1)', 'sec(60)', 'sin(30°30′)',
        '0,(3) na ułamek', '2024 na rzymskie', 'XIV na arabskie', 'prosta przez (1;2) i (3;6)', 'odległość (1;2) i (4;6)', 'środek odcinka (1;2) i (3;4)', '√12 uprość',
        'rozwiąż e^x = 5', 'rozwiąż ln(x) = 2', 'rozwiąż log(x) + log(x-3) = 1', 'rozwiąż 2^x > 8', 'rozwiąż x^2 + y^2 = 25; x + y = 7', 'rozwiąż 2x + 1 > 3; x - 4 < 0', 'rozwiąż x^2 = 4; x > 0', 'suma 10 wyrazów a_n=2n+1', 'uprość 1/x + 1/(x+1)', 'schemat Bernoulliego n=5 k=2 p=1/2',
        'rozwiąż 2sin(x) - 1 = 0', 'rozwiąż sin(x) = cos(x)', 'rozwiąż sin(2x) = sin(x)',
        'zbiór wartości x^2-4x+3', 'zbiór wartości 3sin(2x)+1', 'asymptoty (x^2+1)/(x-1)', 'ekstrema x^3-3x', 'monotoniczność x^3-3x', 'rozwiąż sqrt(3)*sin(x) = cos(x)', 'dziedzina tg(x)', 'dziedzina arcsin(2x-1)',
        'dziedzina sqrt(x-2)', 'dziedzina 1/(x^2-4)', 'parzystość x^3-x', 'f(g(x)) f(x)=x^2, g(x)=2x-1', 'funkcja odwrotna 2x+3', 'funkcja odwrotna 2^x', 'odwrotna ln(x)', 'zbiór wartości arcsin(x)', 'zbiór wartości 2arctg(x)+1', 'różnowartościowość x/(x^2+1)', 'czy funkcja x^3 jest różnowartościowa', 'uprość arcsin(x)+arccos(x)',
        'okres sin(2x)', 'okres sin(2x)+cos(3x)', 'uprość sin(x)^2+cos(x)^2', 'uprość 1-cos(x)^2', 'uprość tg(x)*cos(x)', 'uprość sin(2x)/cos(x)', 'uprość sin(3x) - sin(x)', 'uprość sin(5x)+sin(x)',
        // parytet z Raycast 2.12 (v1.04.85)
        '15% napiwku od 80 zł', '23% vat w 123 zł', '25% rabatu od 60 zł na 3 osoby', '15% mniej od 813',
        'ile dni do końca miesiąca', 'ile godzin do końca dnia', 'dni od marca', 'tydzień 44 2026',
        'który tydzień', 'ile do 17:00', 'ile dni do piątku', 'czas w Tokio + 4', '16:00 CET na UTC',
        'round(23,456; 1)', 'max(3; 7; 2)', 'zaokrąglij 1234 do setek', '3,3 do najbliższej ćwiartki',
        '1,75 jako ułamek', '255 na hex', '255 na bin',
        '5:00 min/km na km/h', '12 km/h na tempo', '10 km w tempie 5:00', '1 TB przy 100 Mbps',
        'prędkość światła w km/s', 'a4 na hz', 'masa molowa H2O', 'zbilansuj C3H8 + O2 -> CO2 + H2O', 'stopnie utlenienia K2Cr2O7', 'KMnO4 + HCl -> KCl + MnCl2 + Cl2 + H2O', 'MnO4^- + Fe^2+ -> Mn^2+ + Fe^3+ w środowisku kwaśnym', 'Cl2 -> Cl^- + ClO3^- w środowisku zasadowym',
        // parytet z Raycast 2.13–2.15 (moc/energia, daty, kolory, online na żądanie)
        '2 kW * 3 h 30 min', '10 kWh na MJ', '1000 J / 2 s', '115 min po 11:00',
        '2026-12-25 - 2026-12-04', '1234 as % on 123 to 4 dp',
        'tomato as hex', '#12F999 na oklch', 'kontrast #fff #2563eb', 'mix 30% red blue',
        'przyciemnij #12F999 o 20%', 'pogoda w Paryżu', 'pogoda wrocław jutro', 'pogoda pojutrze w Krakowie',
        'czas dojazdu z Gdańska do Krakowa autem', 'odległość z Warszawy do Berlina',
        '$AAPL', 'akcje AAPL w zł', '1 BTC na PLN', 'przelicz 2 kg na lb',
        // granice krok po kroku (js/math-limits.js)
        'granica (x^2-6x+8)/(3x^2-10x-8) przy x → 4', 'lim n→∞ (n/(n+3))^(2n)', 'lim x→-∞ x/sqrt(3x^2+5)',
        'lim x→0+ 1/x', 'granica sin(3x)/x przy x → 0', 'uprość √8',
        'lim x→0+ x^x', 'lim x→0+ x*ln(x)', 'lim x→∞ x*e^(-x)', 'lim x→∞ x*sin(1/x)', 'lim n→∞ (1+x/n)^n', 'lim t→0 (sin(x+t)-sin(x))/t', "f(x)=√x, f'(4)", 'pochodna z definicji x^2', 'pochodna x^x', 'pochodna sinh(x)',
        'ciągłość (x^2-1)/(x-1) w punkcie 1', 'ciągłość f(x) = x^2 dla x<1; 2x-1 dla x≥1 w punkcie 1', 'dla jakiego a funkcja ax+1 dla x<1; x^2 dla x≥1 jest ciągła w punkcie 1',
        'całka e^x*sin(x)', 'pole między x^2 i x', 'pole pod x^2 od 0 do 1', 'całka cosh(x)',
        // liczby zespolone (js/math-complex.js)
        '(2+3i)*(4-5i)', '1/(1+i)', '(1+i)^6', 'i^2025', '|3+4i|',
        'sprzężenie 3+4i', 'moduł 3+4i', 'argument 1+i',
        'postać trygonometryczna 1+i', 'postać wykładnicza 1+i',
        'pierwiastki 3 stopnia z -8', 'pierwiastki kwadratowe z 3+4i',
        'x^2 + 2x + 5 = 0 w C',
        // macierze i wyznaczniki (js/math-matrix.js)
        'det([[1, 2], [3, 4]])', 'det([[1, 2, 3], [0, 4, 5], [1, 0, 6]])',
        'odwrotna [[1, 2], [3, 4]]', 'rząd [[1, 2, 3], [4, 5, 6], [7, 8, 9]]',
        '[[1, 2], [3, 4]] * [[5, 6], [7, 8]]', '[[1, 2, 3], [4, 5, 6]]^T',
        'tr([[1, 2], [3, 4]])', 'gauss [[2, 1 | 5], [1, -1 | 1]]',
        'cramer 2x + y = 5; x - y = 1',
        // szeregi i wzór Taylora (js/math-series.js)
        'zbieżność szeregu n!/n^n', 'zbieżność szeregu (-1)^n/n', 'zbieżność szeregu 1/(n ln n)',
        'sum(n=0..inf, (1/2)^n)', 'Σ(n=1..∞) 1/(n(n+1))', 'szereg Taylora sin(x) do rzędu 5',
        'szereg Taylora ln(x) w punkcie 1 do rzędu 4',
        // równania różniczkowe (js/math-ode.js)
        "y' = 2y", "y' + y = x, y(0) = 1", "y'' + 3y' + 2y = 0", "y'' - 3y' + 2y = e^x", "y'' + 2y' + 5y = 0"
    ];

    /* „Brutto/netto” znaczy co innego przy fakturze (VAT) i przy pensji (składki + PIT).
       Silnik bierze VAT, bo pensja ma własne słowa — tu jednym chipem przełączamy na drugie
       znaczenie z TĄ SAMĄ kwotą (chip podmienia całe wyrażenie, nie dokleja).
       Ze stawką („netto 100 8%”) albo słowem „vat” nie ma wątpliwości → bez chipa. */
    var _AMT = '(\\d[\\d\\s.,]*\\d|\\d)', _CUR = '(?:\\s*(?:zl|zł|pln))?';
    var _VAT_ASK = '(?:(?:a\\s+)?(?:to\\s+)?ile\\s+(?:to\\s+)?|na\\s+|w\\s+|to\\s+)';
    function _re(src) { return new RegExp('^' + src + '$'); }
    var MEANING_SWITCH = [
        // VAT „netto z kwoty brutto” ↔ pensja „na rękę z brutto”
        { re: [_re('netto\\s+' + _AMT + _CUR), _re(_AMT + _CUR + '\\s+netto'), _re(_AMT + _CUR + '\\s+brutto\\s+' + _VAT_ASK + 'netto')],
          short: 'To pensja?', label: function (a) { return 'Licz jako pensję: na rękę z ' + a + ' brutto'; }, to: function (a) { return 'pensja ' + a; } },
        // VAT „brutto z kwoty netto” ↔ pensja „brutto dla kwoty na rękę”
        { re: [_re('brutto\\s+' + _AMT + _CUR), _re(_AMT + _CUR + '\\s+brutto'), _re(_AMT + _CUR + '\\s+netto\\s+' + _VAT_ASK + 'brutto')],
          short: 'To pensja?', label: function (a) { return 'Licz jako pensję: brutto dla ' + a + ' na rękę'; }, to: function (a) { return 'pensja netto ' + a; } },
        // i z powrotem: pensja → VAT
        { re: [_re('(?:pensja|uop|wynagrodzenie)\\s+' + _AMT + _CUR)],
          toVat: true, short: 'To VAT?', label: function (a) { return 'Licz jako VAT: netto z ' + a + ' brutto'; }, to: function (a) { return 'netto ' + a; } },
        { re: [_re('(?:pensja|uop|wynagrodzenie)\\s+netto\\s+' + _AMT + _CUR)],
          toVat: true, short: 'To VAT?', label: function (a) { return 'Licz jako VAT: brutto z ' + a + ' netto'; }, to: function (a) { return 'brutto ' + a; } },
    ];
    function meaningSwitch(n) {
        for (var i = 0; i < MEANING_SWITCH.length; i++) {
            var rule = MEANING_SWITCH[i];
            for (var j = 0; j < rule.re.length; j++) {
                var m = n.match(rule.re[j]);
                if (m) { // waluta zostaje: „7 000 zł netto” → „pensja 7 000 zł”
                    var a = m[1].trim(), cur = /(?:^|[\s\d])(?:z[lł]|pln)(?=\s|$)/.test(n) ? ' zł' : '';
                    if (rule.toVat) cur = ' zł'; // pensja jest zawsze w złotych — VAT też liczymy w zł
                    // krótki podpis mieści się obok wyrażenia na telefonie; pełny opis → title/aria-label
                    return [{ label: rule.short, title: rule.label(a + cur), replace: rule.to(a) + cur }];
                }
            }
        }
        return null;
    }

    /* a/0 nie ma wyniku, ale przy granicy dąży do ±∞ — dwa chipy otwierają granice z obu stron (z krokami) */
    function divByZero(n) {
        var m = n.match(/^(−|-)?\s*(\d+(?:[.,]\d+)?)\s*[\/÷:]\s*0(?:[.,]0+)?$/);
        if (!m || /^0+(?:[.,]0+)?$/.test(m[2])) return null;
        var neg = !!m[1], a = (neg ? '-' : '') + m[2], txt = (neg ? '−' : '') + m[2];
        var right = neg ? '−∞' : '+∞', left = neg ? '+∞' : '−∞';
        return [
            { label: '0⁺: ' + right, title: 'Granica z prawej: lim x→0⁺ ' + txt + '/x = ' + right, replace: 'lim x→0+ ' + a + '/x' },
            { label: '0⁻: ' + left, title: 'Granica z lewej: lim x→0⁻ ' + txt + '/x = ' + left, replace: 'lim x→0- ' + a + '/x' },
        ];
    }

    /* [EN] v1.08.69: sam wzór funkcji zmiennej x (sin(x), x^2-1, log_3(x-1)) to nie błąd zapisu, tylko zadanie bez polecenia.
       Rozpoznaje go ten sam kompilator, który rysuje wykresy — jedno źródło prawdy o tym, co jest funkcją. */
    function isFunctionOfX(expr) {
        var raw = String(expr || '').trim();
        return !!functionDef(raw) || _compilesInX(raw);
    }
    function _compilesInX(raw) {
        var N = typeof window !== 'undefined' && window.MATM0_NUMERIC;
        if (!raw || !N || !/(?:^|[^a-z])x(?![a-z])/i.test(raw)) return false;
        try {
            var fn = N.compileGraphExpression(raw);
            if (typeof fn !== 'function') return false;
            // [EN] szybki sprawdzian składni (compileGraphExpression parsuje leniwie przy wywołaniu):
            //      odrzuca np. „f(x) = x + * 2” i „f(x) = sin(x +”, ale nie rzuca przy NaN/Infinity ani dziedzinie silni
            try { fn(1.37); } catch (ev) { return !!(ev && /Silnia/.test(ev.message)); }
            return true;
        } catch (_e) { return false; }
    }
    // [EN] „f(x) = …”, „h(t) = …”, „y = …” → { name, v, body, bodyX }; bodyX = wzór w zmiennej x, bo tylko taką znają wykres i Moje Stałe.
    //      name = '' dla „y = …”. Zapis, którego nie da się policzyć, albo druga zmienna („h(t) = t·x”) → null.
    function functionDef(expr) {
        var raw = String(expr || '').trim(), FNS = (typeof window !== 'undefined' && window.MATM0_FNS) || (typeof require === 'function' ? require('./math-fns.js') : null);
        var m = /^([a-z](?:_?\d+|[₀-₉]+)?)\s*\(\s*([a-z])\s*\)\s*=([^=<>≤≥≠]+)$/i.exec(raw) || /^()y(\s*)=([^=<>≤≥≠]+)$/i.exec(raw);
        if (!m || !FNS) return null;
        var v = m[1] ? m[2] : 'x', body = m[3].trim(), bodyX, fn = '(?:' + FNS.alt + '|sqrt|cbrt|abs)';
        if (!body || /^[ei]$/i.test(v) || (!m[1] && !/x/i.test(body))) return null;
        // [EN] druga zmienna („h(t) = t + X”, „h(t) = xsin(t)”) → to nie jest funkcja jednej zmiennej
        if (v.toLowerCase() !== 'x' && FNS.swapVar(body.toLowerCase(), 'x', '') !== body.toLowerCase()) return null;
        body = body.replace(/:/g, '/');
        bodyX = FNS.swapVar(body, v, 'x');
        // [EN] druga próba, jak czytają to kroki: „sin5xcos4x” = sin 5x · cos 4x, „πr^2” = π·r^2; „sin2(x)” zostaje nierozpoznane, bo jest niejednoznaczne
        if (!_compilesInX('f(x)=' + bodyX)) bodyX = bodyX.replace(new RegExp('x(?=' + fn + ')', 'g'), 'x*').replace(/π(?=[a-z(√])/gi, 'π*')
            .replace(new RegExp('(^|[^a-z])((?!log)(?:' + FNS.alt + '))(?=\\d[\\d.,]*(?![\\d.,(]))', 'gi'), '$1$2 ');
        return _compilesInX('f(x)=' + bodyX) ? /[A-Z]/.test(v) ? { name: m[1], v: 'x', body: bodyX, bodyX: bodyX } : { name: m[1], v: v, body: body, bodyX: bodyX } : null;
    }
    // [EN] x! nie ma wartości między liczbami naturalnymi, więc nie ma czego rysować
    function _graphable(bodyX) {
        try { window.MATM0_NUMERIC.compileGraphExpression('f(x)=' + bodyX)(1.37); return true; } catch (_e) { return false; }
    }
    // [EN] polecenia dla samej funkcji: stuknięcie podmienia zapis na „polecenie + wzór” (wykres otwiera Komendę).
    //      Najpierw to, co działa niemal zawsze; Dziedzinę i Miejsca zerowe ekranik chowa, gdy silnik ich nie policzy (app.js _workingChips)
    function functionChips(raw) {
        var trimmed = String(raw || '').trim(), d = functionDef(trimmed), clean = d ? d.body : trimmed;
        // [EN] kroki znają tylko nagłówki f, g, h (i „y =”), wykres tylko zmienną x — inny zapis („s(t) = …”) idzie jako f
        var known = /^(?:[fghFGH]\s*\(\s*[a-z]\s*\)|[yY])\s*=/.test(trimmed);
        /** @type {any[]} */ var chips = [
            // [EN] audyt #87: dla f(x)=… zachowaj f(x)=…, żeby rysunek pokazał f′(x)=… zamiast gołego (…)′
            { label: 'Pochodna', replace: 'pochodna ' + (!d || known ? trimmed : 'f(' + d.v + ')=' + clean) },
        ];
        if (_graphable(d ? d.bodyX : trimmed)) chips.push({ label: 'Wykres', graph: known && d && d.v === 'x' && trimmed.slice(-d.bodyX.length) === d.bodyX ? trimmed : 'f(x)=' + (d ? d.bodyX : trimmed) });
        if (d && d.name && /x/i.test(d.bodyX) && !/^[ceipvxy]$/i.test(d.name)) chips.push({ label: 'Zapisz ' + d.name + '(' + d.v + ')', save: { name: d.name, v: d.v, value: d.bodyX } }); // c(2), e(2), x(t) znaczą już co innego
        chips.push({ label: 'Dziedzina', replace: 'dziedzina ' + clean }, { label: 'Miejsca zerowe', replace: 'miejsca zerowe ' + clean });
        return chips;
    }

    function _adaptChipSpacing(chips, hasTrailSpace) {
        if (!hasTrailSpace || !chips || !chips.length) return chips;
        return chips.map(function (c) {
            if (!c || c.insert == null || !/^\s/.test(c.insert)) return c;
            var copy = { label: c.label, insert: c.insert.replace(/^\s+/, '') };
            if (c.title) copy.title = c.title;
            return copy;
        });
    }

    function getLiveHints(expr) {
        var orig = String(expr || '');
        var raw = orig.trim();
        if (!raw) return [];
        var hasTrailSpace = /\s$/.test(orig);
        var n = norm(raw).replace(/\s+/g, ' ');
        var sw = meaningSwitch(n) || divByZero(n);
        if (sw) return sw;
        var wh = weatherLiveHints(n);
        if (wh !== null) return _adaptChipSpacing(wh, hasTrailSpace);
        if (hasCompleteTransform(n)) return [];
        for (var i = 0; i < LIVE_RULES.length; i++) {
            if (LIVE_RULES[i].test(n)) return _adaptChipSpacing(LIVE_RULES[i].chips(raw, n) || [], hasTrailSpace);
        }
        return isFunctionOfX(raw) ? functionChips(raw) : [];
    }

    // Łagodna podpowiedź dla niedokończonych prefiksów NL (gdy żywe chipy są wyłączone
    // lub prefiks nie ma własnych chipów, np. „przelicz”/„zamień”). Null dla reszty.
    function getIncompleteNlHint(expr) {
        var raw = String(expr || '').trim();
        if (!raw) return null;
        var n = norm(raw).replace(/\s+/g, ' ');
        if (/^(?:(?:jaka(?:\s+(?:jest|bedzie))?|ile\s+wynosi|sprawdz|pokaz|what(?:'s|\s+is)|whats)\s+)?(?:pogoda|pogode|prognoza|prognoze|temperatura|temperature|temp|odczuwaln[ae]|weather|forecast|feels\s+like)(?:\s+(?:na|w|we|in|dla|for))?$/.test(n)
            || INCOMPLETE_WEATHER_TIME_RE.test(n)
            || /^(?:na\s+)?(?:jutro|pojutrze|tomorrow|day\s+after\s+tomorrow)\s+(?:pogoda|pogode|prognoza|prognoze|weather|forecast)(?:\s+(?:w|we|in|dla|for))?$/.test(n)) {
            return 'Wpisz miasto';
        }
        if (/^(?:(?:czas\s+(?:dojazdu|podrozy)|dojazd|trasa|odleglosc|dystans|travel\s+time|distance)(?:\s+(?:autem|samochodem|rowerem|na\s+rowerze|pieszo|piechota|by\s+car|driving|car|by\s+bike|cycling|bike|walking|on\s+foot))?(?:\s+(?:z|od|miedzy|pomiedzy|from|between))?|(?:autem|samochodem|rowerem|pieszo)\s+(?:czas\s+dojazdu|dojazd|trasa)(?:\s+z)?)$/.test(n)) {
            return 'Wpisz trasę: z A do B';
        }
        if (/^(?:akcje|akcja|kurs\s+akcji|cena\s+akcji|gielda|notowania|stock|etf|kurs)$/.test(n)) {
            return 'Wpisz spółkę lub ticker';
        }
        if (/^(?:(?:czas|teraz|ktora\s+godzina|jaka\s+godzina)\s+(?:w|we)|(?:time|now)\s+in)$/.test(n)) {
            return 'Wpisz miasto';
        }
        if (/^(?:przelicz|zamien|konwertuj|convert)$/.test(n)) {
            return 'Wpisz wartość i jednostkę, np. 2 kg na lb';
        }
        return null;
    }

    function levenshtein(a, b) {
        if (a === b) return 0;
        if (!a.length) return b.length;
        if (!b.length) return a.length;
        var row = [], i, j;
        for (j = 0; j <= b.length; j++) row[j] = j;
        for (i = 1; i <= a.length; i++) {
            var prev = i - 1; row[0] = i;
            for (j = 1; j <= b.length; j++) {
                var tmp = row[j];
                row[j] = a[i - 1] === b[j - 1] ? prev : 1 + Math.min(prev, row[j], row[j - 1]);
                prev = tmp;
            }
        }
        return row[b.length];
    }

    // [EN] Numeric literal = integer/decimal (comma or dot). Time "17:00" yields two
    // literals ("17","00") around the ':', which is exactly what we want for skeletons.
    var NUM_RE = /\d+(?:[.,]\d+)?/g;

    function extractNumbers(s) {
        var m = String(s == null ? '' : s).match(NUM_RE);
        return m ? m.slice() : [];
    }

    // [EN] Numeric-agnostic SHAPE of an expression: every number → '#'. This is the fix
    // for the "dumb" fuzzy: matching on raw characters made "100 + 23" (# + #) look close
    // to "17:00 + 3h" (#:# + #h). On skeletons those shapes are clearly different, so
    // only genuine near-misses (typos of a known command) survive.
    function skeleton(s) {
        return norm(s).replace(NUM_RE, '#').replace(/\s+/g, ' ').trim();
    }

    // [EN] Rebuild a template using the USER's typed numbers (in order), so a suggestion
    // never shows foreign operands. "2 kg + 300" against template "2 kg + 300 g" keeps the
    // user's 2 and 300 and only adds the useful " g".
    function fillNumbers(template, nums) {
        var i = 0;
        return template.replace(NUM_RE, function (orig) {
            return i < nums.length ? nums[i++] : orig;
        });
    }

    // [EN] SEED FOR "Warstwa B" (local intent layer). Today: skeleton match against
    // KNOWN_COMMANDS with number-preserving substitution + a confidence score. B extends
    // this by (a) growing KNOWN_COMMANDS into an intent table with synonyms/aliases and
    // flexible token order, (b) reordering via tokens, (c) mapping the matched intent onto
    // an existing parser command. Keep the { command, confidence, numbers, kind } shape.
    function matchIntent(expr) {
        var raw = String(expr == null ? '' : expr);
        var qSkel = skeleton(raw);
        var q = norm(raw).replace(/\s+/g, ' ').trim();
        if (q.length < 3 || !qSkel) return null;
        if (/[=<>≤≥≠]/.test(raw)) return null; // [EN] równanie/porównanie to celowy zapis, nie literówka komendy (było 56=56 → „56^56?”)
        var qNums = extractNumbers(raw);
        var best = null, bestD = Infinity, bestLimit = 0;
        KNOWN_COMMANDS.forEach(function (cmd) {
            var cSkel = skeleton(cmd);
            var d = levenshtein(qSkel, cSkel);
            // [EN] Tolerance scales with skeleton length (typo-level), capped so long
            // templates can't quietly over-match a short query.
            var limit = Math.min(4, Math.max(1, Math.floor(cSkel.length * 0.25)));
            if (d <= limit && d < bestD) { bestD = d; best = cmd; bestLimit = limit; }
        });
        if (!best) return null;
        var cNums = extractNumbers(best);
        var out;
        if (cNums.length === 0) {
            out = best; // pure typo/word correction, e.g. "czas w tokjo" → "czas w Tokio"
        } else if (cNums.length === qNums.length) {
            out = fillNumbers(best, qNums); // keep the user's numbers, never the template's
        } else {
            return null; // different count of numbers → would show foreign operands → refuse
        }
        // [EN] Never suggest the exact string the user already typed.
        if (norm(out).replace(/\s+/g, ' ').trim() === q) return null;
        var confidence = 1 - bestD / (bestLimit + 1);
        return { command: out, confidence: confidence, numbers: qNums, kind: cNums.length ? 'template' : 'typo' };
    }

    function fuzzySuggest(expr) {
        var m = matchIntent(expr);
        return m ? m.command : null;
    }

    // [EN] ── Warstwa B / przyrost B3: normalizacja swobodnego zdania → kandydat wyrażenia.
    // Filler-frazy, które OPAKOWUJĄ prawdziwe wyrażenie ("ile to 5 plus 5", "how much is 5+5").
    var LEAD_FILLER = /^[\s:,.]*(?:ile\s+to\s+jest|ile\s+to|ile\s+wynosi|ile\s+jest|ile\s+b[eę]dzie|ile\s+bedzie|oblicz|policz|wylicz|how\s+much\s+is|what(?:'?s|\s+is)|whats|calculate|compute)\b[\s:,.]*/i;
    var TAIL_FILLER = /[\s:,.]*(?:=|\?|r[oó]wna\s+si[eę]|rowna\s+sie)\s*$/i;

    // [EN] Operatory-słowa → symbole. Wielowyrazowe najpierw. Stosowane WYŁĄCZNIE do kandydata
    // fallbacku (nigdy do głównej ścieżki liczenia), a kandydat jest pokazywany jako PODGLĄD
    // przed użyciem — więc nawet agresywne mapowanie nie da cichej złej odpowiedzi.
    // [EN] Uwaga: JS `\b` jest ASCII-only → granica PO polskiej literze (np. „ć" w „dodać")
    // nie zadziała. Dlatego koniec słowa gwarantujemy lookaheadem obejmującym pl-litery
    // (bez lookbehind — starsze Safari na iPadzie go nie ma).
    var _END = '(?![a-z0-9ąćęłńóśźż])';
    var WORD_OPS = [
        { re: new RegExp('\\b(?:podzielone\\s+przez|podzieli[cć]\\s+przez|divided\\s+by)' + _END, 'gi'), op: ' / ' },
        { re: new RegExp('\\b(?:pomno[zż]y[cć]\\s+przez|pomno[zż]one\\s+przez|multiplied\\s+by)' + _END, 'gi'), op: ' * ' },
        { re: new RegExp('\\b(?:razy|times)' + _END, 'gi'), op: ' * ' },
        { re: new RegExp('\\bprzez' + _END, 'gi'), op: ' / ' },
        { re: new RegExp('\\b(?:plus|doda[cć])' + _END, 'gi'), op: ' + ' },
        { re: new RegExp('\\b(?:minus|odj[aą][cć])' + _END, 'gi'), op: ' - ' }
    ];

    function normalizeIntent(raw) {
        var s = String(raw == null ? '' : raw);
        var before = s.trim();
        s = s.replace(LEAD_FILLER, '').replace(TAIL_FILLER, '');
        for (var i = 0; i < WORD_OPS.length; i++) s = s.replace(WORD_OPS[i].re, WORD_OPS[i].op);
        // [EN] Uspójnij odstępy wokół operatorów, żeby żywy ewaluator dostał czyste wyrażenie.
        s = s.replace(/\s*([+\-*/])\s*/g, ' $1 ').replace(/\s+/g, ' ').trim();
        if (!s || s === before) return null; // nic nie zmieniliśmy → nie ma czego podpowiadać
        return s;
    }

    // Pusty ekran — przykłady pogrupowane tematycznie (pasek pod wyświetlaczem na telefonie,
    // panel „Spróbuj" na szerokim ekranie). Każdy MUSI się liczyć — pilnuje runCalcSmokeTests.
    var START_CATEGORIES = [
        { id: 'money', label: 'Pieniądze', icon: 'coins', examples: ['pensja 7 000', 'brutto 1 000', 'pit 90 000', '100 zł + 23% vat'] },
        { id: 'time', label: 'Czas i daty', icon: 'calendar', examples: ['ile dni do 25.12', 'od 8:00 do 16:30', 'czas w Tokio'] },
        { id: 'units', label: 'Jednostki', icon: 'ruler', examples: ['2 kg na lb', '5 km * 5 km', '90 min na h'] },
        { id: 'percent', label: 'Procenty i liczby', icon: 'percent', examples: ['20% z 150', 'ile % stanowi 25 z 200', 'mediana 12 4 18 8'] }
    ];

    var API = {
        START_CATEGORIES: START_CATEGORIES,
        getLiveHints: getLiveHints,
        getIncompleteNlHint: getIncompleteNlHint,
        isFunctionOfX: isFunctionOfX,
        functionDef: functionDef,
        fuzzySuggest: fuzzySuggest,
        matchIntent: matchIntent,
        normalizeIntent: normalizeIntent,
        skeleton: skeleton,
        extractNumbers: extractNumbers,
        KNOWN_COMMANDS: KNOWN_COMMANDS,
        norm: norm,
        lastToken: lastToken
    };

    if (typeof window !== 'undefined') window.MATM0_HINT = API;
    if (typeof module !== 'undefined' && module.exports) module.exports = API;
})();
