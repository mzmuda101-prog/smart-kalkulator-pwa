// @ts-check
/* =============================================================================
   WARSTWA SYNONIMÓW — js/synonyms.js  (window.MATM0_SYN)
   -----------------------------------------------------------------------------
   PO CO TO JEST

   Audyt z 2026-09-20 postawił diagnozę: silnik rozumie JEDNO sformułowanie,
   a bliski wariant o tym samym znaczeniu już nie.

       działa                      nie działa (to samo znaczenie)
       ─────────────────────────   ──────────────────────────────────
       od 8:00 do 16:30            ile godzin od 8:00 do 16:30
       średnia z 2 4 6             średnia 2 4 6
       ile dni do 25.12            ile tygodni do 25.12
       19m + 47%                   20% z 5 km
       250 zł / 4                  podziel 250 zł na 4

   Dla użytkownika to nie wygląda jak brak funkcji, tylko jak losowa awaria —
   raz policzyło, raz nie. Wniosek audytu: „największa dźwignia jakościowa to
   warstwa synonimów, nie kolejne regexy".

   -----------------------------------------------------------------------------
   ZASADA NADRZĘDNA — TYLKO FALLBACK

   Ta warstwa NIE dokłada się do pipeline'u. Odpala się WYŁĄCZNIE wtedy, gdy
   normalny pipeline zwrócił pustkę. Sprawdzone na żywym silniku: wszystkie luki
   z audytu dają dziś ∅, a nie zły wynik — więc przepisanie nie ma jak zmienić
   żadnego istniejącego wyniku. Dryf baseline jest strukturalnie niemożliwy.

   To ten sam kontrakt, co przy algebrze wymiarowej (patrz
   docs/ENGINE-PREPROCESS-RULES.md): „wchodzi tylko tam, gdzie stara ścieżka
   milczała albo się myliła".

   -----------------------------------------------------------------------------
   DWA RODZAJE REGUŁ

   1. PRZEPISANIE — sformułowanie → forma kanoniczna, którą silnik już zna.
        „podziel 250 zł na 4"  →  „250 zł / 4"

   2. PRZEPISANIE + KONWERSJA — kiedy pytanie prosi o inną jednostkę niż ta,
      w której forma kanoniczna odpowiada. Liczymy formę kanoniczną, a potem
      jej WYNIK przepuszczamy przez konwersję, której silnik też już uczy:
        „ile tygodni do 25.12"  →  „ile dni do 25.12" (= 87 dni)
                                →  „87 dni w tygodniach" (= 12,43)
      Dzięki temu nie dublujemy logiki dat ani zegara — składamy dwie
      przetestowane zdolności zamiast pisać trzecią.

   -----------------------------------------------------------------------------
   DOPISYWANIE REGUŁ

   Dopisz wpis do RULES i przypadek do test/synonyms.js. Reguła MUSI:
     • mieć zakotwiczony wzorzec (^…$) — inaczej złapie fragment czegoś innego,
     • produkować formę, którą silnik naprawdę zna (test to zweryfikuje),
     • nie zgadywać: jak nie pasuje, ma milczeć i oddać sterowanie dalej.
   ============================================================================= */
(function () {
    'use strict';

    // Liczby: „2", „2,5", „2.5", „-3". Bez wykładników — te i tak idą starą ścieżką.
    var NUM = '-?\\d+(?:[.,]\\d+)?';
    var POS_NUM = '\\d+(?:[.,]\\d+)?';
    var PL_CUR = '(?:\\s*(?:z[lł]|pln))?';
    var AMT = POS_NUM + '(?:\\s*(?:z[lł]|pln|eur|usd|gbp|chf|€|\\$|£))?';
    var BASE_ARG = '(?:-?\\d+|0x[0-9a-f]+|0b[01]+|0o[0-7]+)';

    /* Jednostki czasu, o które można zapytać „ile X…". Wartość = nazwa, którą
       rozumie konwerter silnika („87 dni w tygodniach"). */
    var TIME_UNIT_ASK = {
        'sekund': 'sekundach', 'sekundy': 'sekundach', 'sekundę': 'sekundach', 'sekunde': 'sekundach', 's': 'sekundach',
        'seconds': 'sekundach', 'second': 'sekundach',
        'minut': 'minutach', 'minuty': 'minutach', 'minutę': 'minutach', 'min': 'minutach',
        'minutes': 'minutach', 'minute': 'minutach',
        'godzin': 'godzinach', 'godziny': 'godzinach', 'godzinę': 'godzinach', 'godzine': 'godzinach', 'h': 'godzinach',
        'hours': 'godzinach', 'hour': 'godzinach',
        'dni': 'dniach', 'dzień': 'dniach', 'dzien': 'dniach', 'days': 'dniach', 'day': 'dniach',
        'tygodni': 'tygodniach', 'tygodnie': 'tygodniach', 'tydzień': 'tygodniach', 'tydzien': 'tygodniach',
        'weeks': 'tygodniach', 'week': 'tygodniach',
        'miesięcy': 'miesiącach', 'miesiecy': 'miesiącach', 'miesiące': 'miesiącach', 'miesiace': 'miesiącach',
        'miesiąc': 'miesiącach', 'miesiac': 'miesiącach',
        'months': 'miesiącach', 'month': 'miesiącach',
        'lat': 'latach', 'lata': 'latach', 'rok': 'latach', 'roku': 'latach',
        'years': 'latach', 'year': 'latach'
    };
    var TIME_UNIT_RE = Object.keys(TIME_UNIT_ASK)
        .sort(function (a, b) { return b.length - a.length; }) // dłuższe najpierw
        .join('|');

    function askedUnit(word) {
        return TIME_UNIT_ASK[String(word || '').toLowerCase()] || null;
    }

    var RULES = [
        /* ── 1. Zakres zegarowy z pytajnikiem ──────────────────────────────────
           „ile godzin od 8:00 do 16:30", „how many hours from 8:00 to 16:30".
           Forma kanoniczna „od X do Y" zwraca wartość w MINUTACH (kind duration),
           więc przy pytaniu o inną jednostkę konwertujemy z „min". */
        {
            id: 'clock-range-ask',
            re: new RegExp(
                '^(?:ile|how\\s+many|how\\s+much)\\s+(' + TIME_UNIT_RE + '|czasu|to|long)\\s+' +
                '(?:jest\\s+|minęło\\s+|upłynęło\\s+)?' +
                '((?:od|from)\\s+.+?\\s+(?:do|to)\\s+.+)$', 'i'
            ),
            build: function (m) {
                var unit = askedUnit(m[1]);
                return {
                    expr: m[2],
                    // „ile czasu / ile to / how long" — bez konwersji, czytelny zapis
                    convertTo: unit,
                    fromUnit: 'min',
                };
            },
        },

        /* ── 2. Odliczanie do daty w innej jednostce ───────────────────────────
           „ile tygodni do 25.12" → „ile dni do 25.12" (87) → „87 dni w tygodniach".
           „ile dni…" zostawiamy nietknięte — to już działa i nie ma po co wchodzić. */
        {
            id: 'date-countdown-unit',
            re: new RegExp(
                '^(?:ile|how\\s+many)\\s+(' + TIME_UNIT_RE + ')\\s+' +
                '((?:do|od|to|from|until|till)\\s+.+)$', 'i'
            ),
            build: function (m) {
                var unit = askedUnit(m[1]);
                if (!unit || unit === 'dniach') return null; // „ile dni do…" — stara ścieżka
                return { expr: 'ile dni ' + m[2], convertTo: unit, fromUnit: 'dni' };
            },
        },

        /* ── 3. Procent Z WIELKOŚCI (nie z gołej liczby) ───────────────────────
           „20% z 5 km" → „5 km * 20%"  (mnożenie zachowuje jednostkę: 1 km).
           Gołe „20% z 5" ma własny router (evalPercentQuery) i tu nie dochodzi,
           bo pipeline zwraca wtedy wynik, a nie pustkę. */
        {
            id: 'percent-of-quantity',
            re: new RegExp('^(' + NUM + ')\\s*%\\s+(?:z|ze|of|from)\\s+(.+)$', 'i'),
            build: function (m) { return { expr: m[2] + ' * ' + m[1] + '%' }; },
        },

        /* ── 4. Dzielenie opisowe ──────────────────────────────────────────────
           „podziel 250 zł na 4", „250 zł na 4 osoby", „250 zł podzielić na 4",
           „split 250 by 4". Rzecz z życia: rachunek na kilka osób. */
        {
            id: 'divide-verbose-prefix',
            re: new RegExp('^(?:podziel|rozdziel|split|divide)\\s+(.+?)\\s+(?:na|by|between|among)\\s+(' + NUM + ')(?:\\s+(?:osoby|osób|os\\.|person|people|części))?$', 'i'),
            build: function (m) { return { expr: m[1] + ' / ' + m[2] }; },
        },
        {
            id: 'divide-verbose-infix',
            re: new RegExp('^(.+?)\\s+(?:podzielić|podzielone|podziel|dzielone)?\\s*(?:na|by)\\s+(' + NUM + ')\\s*(?:osoby|osób|os\\.|person|people|części|równe\\s+części)$', 'i'),
            build: function (m) { return { expr: m[1] + ' / ' + m[2] }; },
        },
        {
            id: 'divide-bill',
            re: new RegExp('^(?:rachunek|bill|kwota)\\s+(.+?)\\s+(?:na|by)\\s+(' + NUM + ')(?:\\s+(?:osoby|osób|os\\.|person|people))?$', 'i'),
            build: function (m) { return { expr: m[1] + ' / ' + m[2] }; },
        },

        {
            // Z czasownikiem, bez rzeczownika: „250 zł podzielić na 4".
            // Czasownik jest tu WYMAGANY — bez niego „250 zł na 4" byłoby zgadywaniem,
            // bo „na" to w tej apce także przyimek konwersji („2 kg na lb").
            id: 'divide-verbose-infix-verb',
            re: new RegExp('^(.+?)\\s+(?:podzieli\u0107|podzielone|podziel|dzielone|dziel)\\s+(?:na|by|przez)\\s+(' + NUM + ')$', 'i'),
            build: function (m) { return { expr: m[1] + ' / ' + m[2] }; },
        },

        /* ── 5. Agregacja bez „z" ──────────────────────────────────────────────
           „średnia 2 4 6" → „średnia z 2 4 6". Sam przyimek gubił całą komendę.
           Agregacje działają też bez przyimka. Reguły są fallbackiem, więc nie
           przechwytują wyrażeń, które rozumie już rdzeń. */
        {
            id: 'average-no-preposition',
            re: /^(?:średnia|srednia|average|avg|mean)\s+(?!(?:z|ze|of|from)\s)(.+)$/i,
            build: function (m) { return { expr: 'średnia z ' + m[1] }; },
        },
        {
            id: 'average-alias',
            re: /^(?:avg|mean)\s+(?:of|z|ze)\s+(.+)$/i,
            build: function (m) { return { expr: 'średnia z ' + m[1] }; },
        },
        {
            id: 'aggregate-no-preposition',
            re: /^(suma|sum|min(?:imum)?|max(?:imum)?|maksimum|mediana|median)\s+(?!(?:z|of)\s)(.+)$/i,
            build: function (m) { return { expr: m[1] + ' z ' + m[2] }; },
        },

        /* ── 6. Pytanie wokół działania ───────────────────────────────────────
           „ile to 15% z 200", „ile jest 2+2?", „oblicz 3*4", „what is 5 km in m".
           Sam wypełniacz zdania gubił całą komendę, choć „Czy chodziło o…”
           rozumiał ją bez kłopotu. Gołe „ile …” zostaje dla reguł 1–2 (ile godzin…). */
        {
            id: 'question-filler',
            re: /^(?:ile\s+(?:to|jest|wynosi|będzie|bedzie|kosztuje|kosztują|kosztuja)|oblicz|policz|wylicz|przelicz|zamie[nń]|konwertuj|convert|what\s+is|what's|whats|calculate|compute)\s+(.+?)\s*[?=]?$/i,
            build: function (m) { return { expr: m[1] }; },
        },

        /* ── 7. Zakres zegarowy i datowy z „między/pomiędzy A a B" ──────────
           „ile godzin między 8:00 a 16:30" → „między 8:00 a 16:30" → w godzinach.
           „ile dni między 1.01 a 11.01" → „ile dni od 1.01 do 11.01". */
        {
            id: 'clock-range-between',
            re: new RegExp(
                '^(?:ile|how\\s+many|how\\s+much)\\s+(' + TIME_UNIT_RE + '|czasu|to|long)\\s+' +
                '(?:jest\\s+|min[eę][lł]o\\s+|up[lł]yn[eę][lł]o\\s+)?' +
                '((?:pomi[eę]dzy|mi[eę]dzy|between)\\s+.+?\\s+(?:a|and)\\s+.+?)\\s*\\??$', 'i'
            ),
            build: function (m) {
                var unit = askedUnit(m[1]);
                return {
                    expr: m[2],
                    convertTo: unit,
                    fromUnit: 'min',
                };
            },
        },
        {
            id: 'date-range-between',
            re: new RegExp(
                '^(?:ile|how\\s+many)\\s+(' + TIME_UNIT_RE + ')\\s+' +
                '(?:jest\\s+|min[eę][lł]o\\s+|up[lł]yn[eę][lł]o\\s+)?' +
                '(?:pomi[eę]dzy|mi[eę]dzy|between)\\s+(.+?)\\s+(?:a|and)\\s+(.+?)\\s*\\??$', 'i'
            ),
            build: function (m) {
                var unit = askedUnit(m[1]);
                if (!unit) return null;
                return {
                    expr: 'ile dni od ' + m[2] + ' do ' + m[3],
                    convertTo: unit === 'dniach' ? null : unit,
                    fromUnit: 'dni',
                };
            },
        },

        /* ── 8. Odliczanie do daty w odwróconym szyku ─────────────────────────
           „do 25.12 ile dni", „do 25.12 ile tygodni". */
        {
            id: 'date-countdown-reversed',
            re: new RegExp(
                '^(?:do|until|till)\\s+(.+?)\\s+(?:ile|how\\s+many)\\s+' +
                '(?:(?:zosta[lł]o|pozosta[lł]o|zostaje|jeszcze)\\s+)?(' + TIME_UNIT_RE + ')' +
                '(?:\\s+(?:zosta[lł]o|pozosta[lł]o|zostaje|jeszcze|left|remaining))?\\s*\\??$', 'i'
            ),
            build: function (m) {
                var unit = askedUnit(m[2]);
                if (!unit) return null;
                if (unit === 'dniach') return { expr: 'ile dni do ' + m[1] };
                if (unit === 'godzinach' || unit === 'minutach' || unit === 'sekundach') {
                    return { expr: 'ile ' + m[2] + ' do ' + m[1] };
                }
                return { expr: 'ile dni do ' + m[1], convertTo: unit, fromUnit: 'dni' };
            },
        },

        /* ── 9. Dzień tygodnia w odwróconym szyku / z przyimkiem „w" ─────────
           „25.12.2026 jaki dzień tygodnia", „w jaki dzień tygodnia wypada 25.12.2026". */
        {
            id: 'date-weekday-reversed',
            re: /^(.+?)\s+(?:to\s+)?(?:jaki|kt[oó]ry)(?:\s+to)?\s+dzie[nń](?:\s+tygodnia)?\s*\??$/i,
            build: function (m) { return { expr: 'jaki dzień tygodnia ' + m[1] }; },
        },
        {
            id: 'date-weekday-prep',
            re: /^w\s+(?:jaki|kt[oó]ry)\s+dzie[nń](?:\s+tygodnia)?\s+(?:wypada|jest|b[eę]dzie)\s+(.+?)\s*\??$/i,
            build: function (m) { return { expr: 'jaki dzień tygodnia ' + m[1] }; },
        },

        /* ── 10. Strefy czasowe offline w odwróconym szyku / „jaka godzina" ──
           „Tokio czas", „w Tokio która godzina", „jaka godzina w Tokio" → „czas w Tokio".
           Dla miast spoza TZ_CITY rdzeń zwraca pustkę, więc sterowanie przejmuje online. */
        {
            id: 'tz-reversed',
            re: /^(?:(?:w|we|in)\s+)?(.+?)\s+(?:kt[oó]ra(?:\s+jest)?\s+godzina|jaka(?:\s+jest)?\s+godzina|what(?:'s|\s+is)?\s+(?:the\s+)?time|czas|teraz|godzina|time|now)\s*\??$/i,
            build: function (m) { return { expr: 'czas w ' + m[1] }; },
        },
        {
            id: 'tz-jaka-godzina',
            re: /^(?:jaka|kt[oó]ra)(?:\s+jest)?\s+godzina\s+(?:w|we|in)\s+(.+?)\s*\??$/i,
            build: function (m) { return { expr: 'czas w ' + m[1] }; },
        },

        /* ── 11. Pensja i PIT w naturalnych wariantach szyku ──────────────────
           „5000 na rękę" → „pensja netto 5000" („5000 brutto na rękę" idzie przez rdzeń).
           „7000 netto pensja", „pit od 90000 wspólnie", „90000 pit liniowy". */
        {
            id: 'payroll-short-net',
            re: new RegExp('^(' + POS_NUM + ')' + PL_CUR + '\\s+na\\s+r[eę]k[eę]$', 'i'),
            build: function (m) { return { expr: 'pensja netto ' + m[1] }; },
        },
        {
            id: 'payroll-net-reversed',
            re: new RegExp('^(' + POS_NUM + ')' + PL_CUR + '\\s+(?:netto|na\\s+r[eę]k[eę])\\s+(?:pensja|pensji|uop|umowa\\s+o\\s+prac[eę]|wynagrodzenie|wyp[lł]ata|salary)$', 'i'),
            build: function (m) { return { expr: 'pensja netto ' + m[1] }; },
        },
        {
            id: 'pit-modifier-tail',
            re: new RegExp('^(?:pit|podatek)(?:\\s+(?:od|z))?\\s+(' + POS_NUM + ')' + PL_CUR + '\\s+(liniowy|wsp[oó]lnie|wsp[oó]lny)$', 'i'),
            build: function (m) { return { expr: 'pit ' + m[2] + ' ' + m[1] }; },
        },
        {
            id: 'pit-amount-first',
            re: new RegExp('^(' + POS_NUM + ')' + PL_CUR + '\\s+(?:pit|podatek)\\s+(liniowy|wsp[oó]lnie|wsp[oó]lny)$', 'i'),
            build: function (m) { return { expr: 'pit ' + m[2] + ' ' + m[1] }; },
        },

        /* ── 12. VAT brutto z przyimkiem i rabaty w szyku środkowym ───────────
           „brutto z 1000" → „brutto 1000"; „150 - 20% rabatu" / „150 z rabatem 20%". */
        {
            id: 'vat-brutto-of',
            re: new RegExp('^(?:brutto|gross)\\s+(?:z|ze|od|of)\\s+(' + AMT + ')(?:\\s+(?:przy\\s+|vat\\s+)?(' + POS_NUM + ')\\s*%)?$', 'i'),
            build: function (m) { return { expr: 'brutto ' + m[1] + (m[2] ? ' ' + m[2] + '%' : '') }; },
        },
        {
            id: 'discount-infix',
            re: new RegExp('^(' + AMT + ')\\s*[−-]\\s*(' + POS_NUM + ')\\s*%\\s*(?:rabatu|rabat|zni[zż]ki|zni[zż]ka|zni[zż]k[eę]|off)$', 'i'),
            build: function (m) { return { expr: m[2] + '% rabatu na ' + m[1] }; },
        },
        {
            id: 'discount-with',
            re: new RegExp('^(' + AMT + ')\\s+(?:z\\s+rabatem|po\\s+rabacie|ze\\s+zni[zż]k[aą]|po\\s+zni[zż]ce)\\s+(' + POS_NUM + ')\\s*%$', 'i'),
            build: function (m) { return { expr: m[2] + '% rabatu na ' + m[1] }; },
        },

        /* ── 13. Ułamki słowne z „z/ze", pierwiastki bez „z", potęgi słowne ──
           „połowa z 300", „pierwiastek 144", „3 do kwadratu", „2 do sześcianu". */
        {
            id: 'fraction-half-pl',
            re: new RegExp('^(?:po[lł]owa|p[oó][lł])\\s+(?:z|ze)\\s+(' + AMT + ')$', 'i'),
            build: function (m) { return { expr: 'połowa ' + m[1] }; },
        },
        {
            id: 'fraction-part-pl',
            re: new RegExp('^(?:jedna\\s+)?(trzecia|czwarta)\\s+(?:cz[eę][sś][cć]\\s+)?(?:z|ze)\\s+(' + AMT + ')$', 'i'),
            build: function (m) { return { expr: m[1].toLowerCase() + ' ' + m[2] }; },
        },
        {
            id: 'root-square-no-z',
            re: new RegExp('^pierwiastek(?:\\s+kwadratowy)?\\s+(' + POS_NUM + ')$', 'i'),
            build: function (m) { return { expr: 'pierwiastek z ' + m[1] }; },
        },
        {
            id: 'root-cube-no-z',
            re: new RegExp('^pierwiastek\\s+sze[sś]cienny\\s+(' + POS_NUM + ')$', 'i'),
            build: function (m) { return { expr: 'pierwiastek sześcienny z ' + m[1] }; },
        },
        {
            id: 'power-square-words',
            re: new RegExp('^(' + NUM + '|\\([^()]+\\))\\s+do\\s+kwadratu$', 'i'),
            build: function (m) {
                var base = /^-/.test(m[1]) ? '(' + m[1] + ')' : m[1];
                return { expr: base + '^2' };
            },
        },
        {
            id: 'power-cube-words',
            re: new RegExp('^(' + NUM + '|\\([^()]+\\))\\s+do\\s+sze[sś]cianu$', 'i'),
            build: function (m) {
                var base = /^-/.test(m[1]) ? '(' + m[1] + ')' : m[1];
                return { expr: base + '^3' };
            },
        },

        /* ── 14. Systemy liczbowe w szyku prefiksowym ─────────────────────────
           „binarnie 255" → „255 na bin", „hex 255" → „255 na hex", „ósemkowo 64". */
        {
            id: 'base-prefix',
            re: new RegExp('^(binarnie|bin|szesnastkowo|hex|[oó]semkowo|oct)\\s+(' + BASE_ARG + ')$', 'i'),
            build: function (m) {
                var k = m[1].toLowerCase();
                var target = (k === 'bin' || k === 'binarnie') ? 'bin'
                    : (k === 'hex' || k === 'szesnastkowo') ? 'hex' : 'oct';
                return { expr: m[2] + ' na ' + target };
            },
        },
    ];

    /* Dopasowanie → lista kandydatów do policzenia (w kolejności reguł).
       Zwraca [] gdy nic nie pasuje — wołający idzie wtedy swoją drogą. */
    function candidates(raw) {
        var s = String(raw == null ? '' : raw).trim();
        var out = [];
        if (!s) return out;
        for (var i = 0; i < RULES.length; i++) {
            var rule = RULES[i];
            var m = s.match(rule.re);
            if (!m) continue;
            var built = null;
            try { built = rule.build(m); } catch (e) { built = null; }
            if (!built || !built.expr) continue;
            var expr = String(built.expr).trim();
            if (!expr || expr.toLowerCase() === s.toLowerCase()) continue; // bez pętli
            out.push({
                id: rule.id,
                expr: expr,
                convertTo: built.convertTo || null,
                fromUnit: built.fromUnit || null,
            });
        }
        return out;
    }

    var API = { RULES: RULES, candidates: candidates, TIME_UNIT_ASK: TIME_UNIT_ASK };
    if (typeof window !== 'undefined') window.MATM0_SYN = API;
    if (typeof self !== 'undefined') self.MATM0_SYN = API;
})();
