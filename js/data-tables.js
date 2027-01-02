// @ts-check
/* ============================================================
   [EN] Matm0 Calc — czyste tablice danych (no-DOM, no-logic).
   Wydzielone z app.js dla porządku ("clean look"). Ładowane PRZED app.js;
   app.js czyta je przez window.MATM0_DATA (wzorzec jak MATM0_COMMAND_DEFINITIONS).
   Brak zależności od reszty aplikacji — bezpieczne do testów w izolacji.
   ============================================================ */
(function () {
    'use strict';

    // Jednostki konwersji: kategoria → { base, units: { nazwa → współczynnik do base } }.
    var UNIT_CATEGORIES = {
        length: { base: 'mm', units: {
            mm: 1, cm: 10, dm: 100, m: 1000, km: 1000000,
            metr: 1000, metry: 1000, metrach: 1000, metrow: 1000,
            kilometr: 1000000, kilometry: 1000000, kilometrach: 1000000,
            centymetr: 10, centymetry: 10, centymetrach: 10,
            milimetr: 1, milimetry: 1, milimetrach: 1,
            'in': 25.4, inch: 25.4, inches: 25.4, cal: 25.4, cale: 25.4, cali: 25.4,
            ft: 304.8, feet: 304.8, foot: 304.8, stopa: 304.8, stopy: 304.8,
            yd: 914.4, yard: 914.4, yards: 914.4, jard: 914.4, jardy: 914.4,
            mila: 1609344, mile: 1609344, mil: 1609344,
        } },
        mass: { base: 'g', units: {
            mg: 0.001, miligramach: 0.001, g: 1, dag: 10, dkg: 10, deko: 10, dekagramach: 10, kg: 1000,
            gram: 1, gramy: 1, gramach: 1, kilogram: 1000, kilogramy: 1000, kilogramach: 1000,
            tonach: 1000000,
            t: 1000000, tona: 1000000, tony: 1000000, ton: 1000000,
            lb: 453.59237, lbs: 453.59237, funt: 453.59237, funty: 453.59237, funtow: 453.59237,
            oz: 28.349523, uncja: 28.349523, uncje: 28.349523,
        } },
        time: { base: 's', units: {
            ms: 0.001, s: 1, sek: 1, sekunda: 1, sekundy: 1,
            min: 60, minuta: 60, minuty: 60,
            h: 3600, godz: 3600, godzina: 3600, godziny: 3600,
            doba: 86400, dzien: 86400, dni: 86400,
            tydzien: 604800, tyg: 604800, week: 604800,
            rok: 31557600, lata: 31557600, lat: 31557600, year: 31557600,
            // Angielskie nazwy czasu — parser reklamuje się jako dwujęzyczny, a „2 hours
            // in minutes" nie działało. Trzymamy je TU, a nie w EN_UNIT_GRAMMAR, żeby
            // odmieniacz nie brał polskiego „min" za angielskie „minutes".
            sec: 1, secs: 1, second: 1, seconds: 1,
            mins: 60, minute: 60, minutes: 60,
            hr: 3600, hrs: 3600, hour: 3600, hours: 3600,
            day: 86400, days: 86400,
            weeks: 604800, years: 31557600,
            // Miejscownik PL — „2 godziny w minutach". Też tutaj, a nie w gramatyce,
            // z tego samego powodu co wyżej (odmieniacz nie może ich brać za etykiety).
            sekundach: 1, minutach: 60, godzinach: 3600,
            dniach: 86400, dobach: 86400, tygodniach: 604800, latach: 31557600,
        } },
        volume: { base: 'ml', units: {
            ml: 1, mililitrach: 1, cl: 10, dl: 100, l: 1000, litr: 1000, litry: 1000, litrow: 1000,
            hl: 100000, m3: 1000000, cm3: 1, 'cm³': 1, dm3: 1000, 'dm³': 1000,
            gal: 3785.411784, galon: 3785.411784, gallon: 3785.411784,
            // Audyt #55: kuchnia EN (US) i PL (metryczna: szklanka 250 ml, łyżka 15 ml, łyżeczka 5 ml)
            cup: 236.5882365, cups: 236.5882365,
            tbsp: 14.78676478125, tablespoon: 14.78676478125, tablespoons: 14.78676478125,
            tsp: 4.92892159375, teaspoon: 4.92892159375, teaspoons: 4.92892159375,
            'fl oz': 29.5735295625, floz: 29.5735295625, 'fl. oz': 29.5735295625,
            pint: 473.176473, pints: 473.176473,
            szklanka: 250, szklanki: 250, szklanek: 250, szkl: 250,
            'łyżka': 15, 'łyżki': 15, 'łyżek': 15, lyzka: 15, lyzki: 15, lyzek: 15,
            'łyżeczka': 5, 'łyżeczki': 5, 'łyżeczek': 5, lyzeczka: 5, lyzeczki: 5, lyzeczek: 5,
        } },
        data: { base: 'B', units: {
            // KB/MB/… = SI (1000), KiB/MiB/… = IEC (1024). Wcześniej KB znaczyło 1024,
            // przez co „1 TB w GB" dawało 1024 — niezgodnie z tym, co pokazuje macOS/iOS,
            // producenci dysków i Raycast. Kto chce potęg dwójki, pisze GiB/TiB.
            // Bity pominięte celowo — flaga „i" w regexie nie odróżnia b od B.
            B: 1, KB: 1e3, MB: 1e6, GB: 1e9, TB: 1e12, PB: 1e15,
            KiB: 1024, MiB: 1048576, GiB: 1073741824, TiB: 1099511627776, PiB: 1125899906842624,
        } },
        area: { base: 'm2', units: {
            mm2: 0.000001, cm2: 0.0001, dm2: 0.01, m2: 1, ar: 100, ha: 10000, km2: 1000000,
        } },
        // Piksele: wlasna os, NIE dlugosc - px zalezy od PPI, wiec nie wolno go
        // przeliczac na cm. Potrzebne, by wynik '2 in na px przy 96 ppi' = '192 px'
        // dal sie odczytac z powrotem (po = i z historii).
        pixel: { base: 'px', units: {
            px: 1, piksel: 1, piksele: 1, pikseli: 1, pikselach: 1,
        } },
        angle: { base: 'deg', units: {
            deg: 1, '°': 1, stopnie: 1, stopni: 1,
            rad: 180 / Math.PI, radian: 180 / Math.PI, radiany: 180 / Math.PI,
            grad: 0.9, gon: 0.9,
        } },
        // Prędkość = długość ÷ czas → jednostka „złożona". Skala liniowa (bez offsetu),
        // więc mieści się w modelu współczynników. Oś bazowa: m/s. Nazwy ze slashem
        // (km/h, m/s…) parser łapie jako JEDEN token dzięki sortowaniu „najdłuższe najpierw”.
        speed: { base: 'm/s', units: {
            'm/s': 1, mps: 1,
            'km/h': 1000 / 3600, 'km/godz': 1000 / 3600, kph: 1000 / 3600, kmh: 1000 / 3600,
            'km/s': 1000,
            'm/h': 1 / 3600, 'm/godz': 1 / 3600,
            'cm/s': 0.01, 'mm/s': 0.001,
            mph: 0.44704, 'mil/h': 0.44704,                       // mila/h
            'ft/s': 0.3048, 'stopa/s': 0.3048,                    // stopa/s
            kn: 1852 / 3600, kt: 1852 / 3600, kts: 1852 / 3600,   // węzeł = mila morska/h
            knot: 1852 / 3600, knots: 1852 / 3600,
            'węzeł': 1852 / 3600, 'węzły': 1852 / 3600, 'węzłów': 1852 / 3600,
            wezel: 1852 / 3600, wezly: 1852 / 3600, wezlow: 1852 / 3600,
        } },
        // Moc (W = J/s) i energia (J = kg·m²/s²). mW/mWh/mJ… różnią się od MW/MWh/MJ tylko wielkością litery → SI_CASE niżej.
        // Pomijamy KM (kolizja z km) i cal (kolizja z cal = inch w length).
        power: { base: 'W', units: {
            W: 1, kW: 1000, MW: 1e6, GW: 1e9,
            wat: 1, waty: 1, watow: 1, 'watów': 1, watach: 1, watt: 1, watts: 1,
            kilowat: 1000, kilowaty: 1000, kilowatow: 1000, 'kilowatów': 1000, kilowatach: 1000,
            megawat: 1e6, megawaty: 1e6, megawatow: 1e6,
            miliwat: 0.001, miliwaty: 0.001, miliwatow: 0.001, 'miliwatów': 0.001, miliwatach: 0.001,
            hp: 745.6998715822702,
        } },
        energy: { base: 'J', units: {
            J: 1, kJ: 1000, MJ: 1e6, GJ: 1e9,
            dzul: 1, dzule: 1, dzuli: 1, dzulach: 1, 'dżul': 1, 'dżule': 1, 'dżuli': 1, 'dżulach': 1, joule: 1, joules: 1,
            kilodzul: 1000, megadzul: 1e6, milidzul: 0.001,
            Wh: 3600, kWh: 3600000, MWh: 3600000000, Ws: 1, miliwatogodzina: 3.6,
            kcal: 4184, kilokaloria: 4184, kilokalorie: 4184, kilokalorii: 4184, kilokaloriach: 4184,
            kaloria: 4.184, kalorie: 4.184, kalorii: 4.184, kaloriach: 4.184,
        } },
        // Audyt #56: ciśnienie, siła oraz wielkości elektryczne (N/m² = Pa, V·A = W, V/A = Ω)
        pressure: { base: 'Pa', units: {
            Pa: 1, hPa: 100, kPa: 1000, MPa: 1e6,
            bar: 100000, bary: 100000, barow: 100000, 'barów': 100000, barach: 100000,
            mbar: 100, milibar: 100, milibary: 100, milibarow: 100,
            psi: 6894.757293168, atm: 101325,
            paskal: 1, paskale: 1, paskali: 1, paskalach: 1, pascal: 1, pascals: 1,
            hektopaskal: 100, hektopaskale: 100, hektopaskali: 100,
            kilopaskal: 1000, kilopaskale: 1000, kilopaskali: 1000,
            megapaskal: 1e6, megapaskale: 1e6, megapaskali: 1e6, milipaskal: 0.001,
        } },
        force: { base: 'N', units: {
            mN: 0.001, N: 1, kN: 1000,
            niuton: 1, niutony: 1, niutonow: 1, 'niutonów': 1, niutonach: 1, newton: 1, newtons: 1,
            kiloniuton: 1000, kiloniutony: 1000, kiloniutonow: 1000, 'kiloniutonów': 1000, meganiuton: 1e6,
        } },
        voltage: { base: 'V', units: {
            mV: 0.001, V: 1, kV: 1000,
            wolt: 1, wolty: 1, woltow: 1, 'woltów': 1, woltach: 1, volt: 1, volts: 1,
            miliwolt: 0.001, miliwolty: 0.001, miliwoltow: 0.001,
            kilowolt: 1000, kilowolty: 1000, kilowoltow: 1000, megawolt: 1e6,
        } },
        current: { base: 'A', units: {
            mA: 0.001, A: 1, kA: 1000,
            amper: 1, ampery: 1, amperow: 1, 'amperów': 1, amperach: 1, amp: 1, amps: 1, ampere: 1, amperes: 1,
            miliamper: 0.001, miliampery: 0.001, miliamperow: 0.001, 'miliamperów': 0.001,
            kiloamper: 1000, kiloampery: 1000, kiloamperow: 1000, megaamper: 1e6,
        } },
        resistance: { base: 'Ω', units: {
            'Ω': 1, 'kΩ': 1000, 'MΩ': 1e6,
            ohm: 1, ohms: 1, om: 1, omy: 1, omow: 1, 'omów': 1, omach: 1,
            kohm: 1000, kiloom: 1000, mohm: 1e6, megaom: 1e6, miliom: 0.001,
        } },
    };

    /* Przedrostki, w których o wartości decyduje wielkość litery (5 mW to nie 5 MW). Silnik dopasowuje jednostki
       małymi literami, więc DOKŁADNIE tak zapisany symbol zamienia najpierw na słowo. Zapis potoczny („5 mw”, „5 mohm”)
       zostaje przy częstszej jednostce z tabeli. Bez Mm i Ms: to prawie zawsze literówka w mm i ms. */
    var SI_CASE = {
        mW: 'miliwat', mWh: 'miliwatogodzina', mJ: 'milidzul', mPa: 'milipaskal', kN: 'kiloniuton',
        mOhm: 'miliom', 'm\u03A9': 'miliom', 'm\u2126': 'miliom', MN: 'meganiuton', MV: 'megawolt', MA: 'megaamper', Mg: 't',
    };

    /* Rozwlekłe aliasy wejściowe (odmiana PL, nazwy EN) → symbol pokazywany w wyniku.
       Bez tego „2 godziny w minutach" kończyło się etykietą „120 minutach”, a
       „2 hours in minutes” — „120 minutes”. Wejście może być dowolnie odmienione,
       wyjście ma być zawsze krótkie i jednakowe. */
    var UNIT_DISPLAY_ALIAS = {
        sekundach: 's', sec: 's', secs: 's', second: 's', seconds: 's',
        minutach: 'min', mins: 'min', minute: 'min', minutes: 'min',
        godzinach: 'h', hr: 'h', hrs: 'h', hour: 'h', hours: 'h',
        dniach: 'dni', dobach: 'doba', day: 'dni', days: 'dni',
        tygodniach: 'tyg', weeks: 'tyg', latach: 'lat', years: 'lat',
        metr: 'm', metry: 'm', metrach: 'm', metrow: 'm',
        kilometr: 'km', kilometry: 'km', kilometrach: 'km',
        centymetr: 'cm', centymetry: 'cm', centymetrach: 'cm',
        milimetr: 'mm', milimetry: 'mm', milimetrach: 'mm',
        gram: 'g', gramy: 'g', gramach: 'g', miligramach: 'mg', dekagramach: 'dag',
        kilogram: 'kg', kilogramy: 'kg', kilogramach: 'kg', tonach: 't',
        mililitrach: 'ml', pikselach: 'px',
        // Indeks górny także na starej ścieżce — żeby „5 km2" i „5 km * 5 km"
        // pokazywały tę samą jednostkę (wcześniej: „km2" kontra „km²").
        mm2: 'mm\u00b2', cm2: 'cm\u00b2', dm2: 'dm\u00b2', m2: 'm\u00b2', km2: 'km\u00b2', m3: 'm\u00b3', cm3: 'cm\u00b3', dm3: 'dm\u00b3',
        // Kuchnia PL-EN (#55)
        floz: 'fl oz', 'fl. oz': 'fl oz', szkl: 'szklanka',
        // Moc i energia — wielkość liter symboli SI (buildUnitRegistry trzyma klucze lowercase).
        w: 'W', kw: 'kW', mw: 'MW', gw: 'GW',
        wat: 'W', waty: 'W', watow: 'W', 'watów': 'W', watach: 'W', watt: 'W', watts: 'W',
        kilowat: 'kW', kilowaty: 'kW', kilowatow: 'kW', 'kilowatów': 'kW', kilowatach: 'kW',
        megawat: 'MW', megawaty: 'MW', megawatow: 'MW',
        miliwat: 'mW', miliwaty: 'mW', miliwatow: 'mW', 'miliwatów': 'mW', miliwatach: 'mW',
        miliwatogodzina: 'mWh', milidzul: 'mJ', milipaskal: 'mPa', meganiuton: 'MN', megawolt: 'MV', megaamper: 'MA', miliom: 'mΩ',
        j: 'J', kj: 'kJ', mj: 'MJ', gj: 'GJ',
        dzul: 'J', dzule: 'J', dzuli: 'J', dzulach: 'J', 'dżul': 'J', 'dżule': 'J', 'dżuli': 'J', 'dżulach': 'J', joule: 'J', joules: 'J',
        kilodzul: 'kJ', megadzul: 'MJ',
        wh: 'Wh', kwh: 'kWh', mwh: 'MWh', ws: 'Ws',
        kilokaloria: 'kcal', kilokalorie: 'kcal', kilokalorii: 'kcal', kilokaloriach: 'kcal',
        kaloriach: 'kalorii',
        // Ciśnienie, siła, elektryka (#56) — właściwa wielkość liter symboli SI
        pa: 'Pa', hpa: 'hPa', kpa: 'kPa', mpa: 'MPa', mbar: 'mbar',
        paskal: 'Pa', paskale: 'Pa', paskali: 'Pa', paskalach: 'Pa', pascal: 'Pa', pascals: 'Pa',
        hektopaskal: 'hPa', hektopaskale: 'hPa', hektopaskali: 'hPa',
        kilopaskal: 'kPa', kilopaskale: 'kPa', kilopaskali: 'kPa',
        megapaskal: 'MPa', megapaskale: 'MPa', megapaskali: 'MPa',
        bary: 'bar', barow: 'bar', 'barów': 'bar', barach: 'bar', milibar: 'mbar', milibary: 'mbar', milibarow: 'mbar',
        mn: 'mN', n: 'N', kn: 'kN',
        niuton: 'N', niutony: 'N', niutonow: 'N', 'niutonów': 'N', niutonach: 'N', newton: 'N', newtons: 'N',
        kiloniuton: 'kN', kiloniutony: 'kN', kiloniutonow: 'kN', 'kiloniutonów': 'kN',
        mv: 'mV', v: 'V', kv: 'kV',
        wolt: 'V', wolty: 'V', woltow: 'V', 'woltów': 'V', woltach: 'V', volt: 'V', volts: 'V',
        miliwolt: 'mV', miliwolty: 'mV', miliwoltow: 'mV', kilowolt: 'kV', kilowolty: 'kV', kilowoltow: 'kV',
        ma: 'mA', a: 'A', ka: 'kA',
        amper: 'A', ampery: 'A', amperow: 'A', 'amperów': 'A', amperach: 'A', amp: 'A', amps: 'A', ampere: 'A', amperes: 'A',
        miliamper: 'mA', miliampery: 'mA', miliamperow: 'mA', 'miliamperów': 'mA',
        kiloamper: 'kA', kiloampery: 'kA', kiloamperow: 'kA',
        'ω': 'Ω', 'kω': 'kΩ', 'mω': 'MΩ',
        ohm: 'Ω', ohms: 'Ω', om: 'Ω', omy: 'Ω', omow: 'Ω', 'omów': 'Ω', omach: 'Ω',
        kohm: 'kΩ', kiloom: 'kΩ', mohm: 'MΩ', megaom: 'MΩ',
    };

    // Polskie nazwy miesięcy (mianownik + dopełniacz, z/bez diakrytyków) → numer.
    var PL_MONTHS = {
        stycznia:1, styczen:1, 'styczeń':1, lutego:2, luty:2, marca:3, marzec:3,
        kwietnia:4, kwiecien:4, 'kwiecień':4, maja:5, maj:5, czerwca:6, czerwiec:6,
        lipca:7, lipiec:7, sierpnia:8, sierpien:8, 'sierpień':8,
        wrzesnia:9, 'września':9, wrzesien:9, 'wrzesień':9,
        pazdziernika:10, 'października':10, pazdziernik:10, 'październik':10,
        listopada:11, listopad:11, grudnia:12, grudzien:12, 'grudzień':12,
    };

    // Angielskie nazwy miesięcy (pełne + skróty) → numer. Parser jest dwujęzyczny,
    // ale dotąd rozumiał tylko polskie miesiące — „days until 25 Dec" nie działało.
    var EN_MONTHS = {
        january:1, jan:1, february:2, feb:2, march:3, mar:3, april:4, apr:4,
        may:5, june:6, jun:6, july:7, jul:7, august:8, aug:8,
        september:9, sep:9, sept:9, october:10, oct:10, november:11, nov:11,
        december:12, dec:12,
    };

    // Dni tygodnia wg Date.getDay() (0 = niedziela).
    var PL_WEEKDAYS = ['niedziela','poniedziałek','wtorek','środa','czwartek','piątek','sobota'];

    // Aliasy walut (token wpisany przez usera → kod ISO).
    var CUR_ALIAS = {
        'zł': 'PLN', 'zl': 'PLN', 'pln': 'PLN', 'złoty': 'PLN', 'złotych': 'PLN', 'zloty': 'PLN', 'zlotych': 'PLN',
        '€': 'EUR', 'euro': 'EUR', 'eur': 'EUR',
        '$': 'USD', 'usd': 'USD', 'dolar': 'USD', 'dolary': 'USD', 'dolarow': 'USD', 'dolarów': 'USD',
        '£': 'GBP', 'gbp': 'GBP',
        'chf': 'CHF', 'frank': 'CHF', 'franki': 'CHF',
    };

    // T4-20 — zwięzłe symbole walut w wyniku (kalkulator + notatnik).
    var CUR_DISPLAY_SYM = {
        PLN: 'zł', USD: '$', EUR: '€', GBP: '£', CHF: 'CHF', JPY: '¥', CNY: '¥',
        CAD: 'CA$', AUD: 'A$', NZD: 'NZ$', SEK: 'kr', NOK: 'kr', DKK: 'kr', CZK: 'Kč',
        HUF: 'Ft', RON: 'lei', TRY: '₺', INR: '₹', RUB: '₽', UAH: '₴', BRL: 'R$',
    };

    // Aliasy miast / lotnisk → strefa IANA (podsilnik TZ w smart-parser.js).
    var TZ_CITY = {
        'warszawa': 'Europe/Warsaw', 'warszawie': 'Europe/Warsaw', 'warszawę': 'Europe/Warsaw',
        'warsaw': 'Europe/Warsaw', 'polska': 'Europe/Warsaw', 'polsce': 'Europe/Warsaw', 'pl': 'Europe/Warsaw',
        'kraków': 'Europe/Warsaw', 'krakow': 'Europe/Warsaw', 'krakowie': 'Europe/Warsaw',
        'gdańsk': 'Europe/Warsaw', 'gdansk': 'Europe/Warsaw', 'gdańsku': 'Europe/Warsaw', 'gdansku': 'Europe/Warsaw', 'gdn': 'Europe/Warsaw',
        'wrocław': 'Europe/Warsaw', 'wroclaw': 'Europe/Warsaw', 'wrocławiu': 'Europe/Warsaw', 'wroclawiu': 'Europe/Warsaw', 'wro': 'Europe/Warsaw',
        'poznań': 'Europe/Warsaw', 'poznan': 'Europe/Warsaw', 'poznaniu': 'Europe/Warsaw', 'poz': 'Europe/Warsaw',
        'łódź': 'Europe/Warsaw', 'lodz': 'Europe/Warsaw', 'łodzi': 'Europe/Warsaw', 'lodzi': 'Europe/Warsaw',
        'katowice': 'Europe/Warsaw', 'katowicach': 'Europe/Warsaw', 'ktw': 'Europe/Warsaw',
        'szczecin': 'Europe/Warsaw', 'szczecinie': 'Europe/Warsaw', 'szz': 'Europe/Warsaw',
        'lublin': 'Europe/Warsaw', 'lublinie': 'Europe/Warsaw', 'luq': 'Europe/Warsaw',
        'londyn': 'Europe/London', 'londynie': 'Europe/London', 'london': 'Europe/London', 'ldn': 'Europe/London',
        'heathrow': 'Europe/London', 'lhr': 'Europe/London', 'lgw': 'Europe/London', 'stansted': 'Europe/London', 'stn': 'Europe/London',
        'paryż': 'Europe/Paris', 'paryz': 'Europe/Paris', 'paryżu': 'Europe/Paris', 'paryzu': 'Europe/Paris', 'paris': 'Europe/Paris',
        'cdg': 'Europe/Paris', 'ory': 'Europe/Paris',
        'berlin': 'Europe/Berlin', 'berlinie': 'Europe/Berlin', 'txl': 'Europe/Berlin', 'ber': 'Europe/Berlin',
        'frankfurt': 'Europe/Berlin', 'frankfurcie': 'Europe/Berlin', 'fra': 'Europe/Berlin',
        'monachium': 'Europe/Berlin', 'monachiumie': 'Europe/Berlin', 'münchen': 'Europe/Berlin', 'munich': 'Europe/Berlin', 'muc': 'Europe/Berlin',
        'hamburg': 'Europe/Berlin', 'hamburgu': 'Europe/Berlin', 'ham': 'Europe/Berlin',
        'amsterdam': 'Europe/Amsterdam', 'amsterdamie': 'Europe/Amsterdam', 'ams': 'Europe/Amsterdam',
        'madryt': 'Europe/Madrid', 'madrycie': 'Europe/Madrid', 'madrid': 'Europe/Madrid', 'mad': 'Europe/Madrid',
        'barcelona': 'Europe/Madrid', 'barcelonie': 'Europe/Madrid', 'bcn': 'Europe/Madrid',
        'rzym': 'Europe/Rome', 'rzymie': 'Europe/Rome', 'rome': 'Europe/Rome', 'fco': 'Europe/Rome',
        'mediolan': 'Europe/Rome', 'mediolanie': 'Europe/Rome', 'milan': 'Europe/Rome', 'mxp': 'Europe/Rome',
        'wiedeń': 'Europe/Vienna', 'wiedniu': 'Europe/Vienna', 'wien': 'Europe/Vienna', 'vienna': 'Europe/Vienna', 'vie': 'Europe/Vienna',
        'praga': 'Europe/Prague', 'pradze': 'Europe/Prague', 'prague': 'Europe/Prague', 'prg': 'Europe/Prague',
        'bruksela': 'Europe/Brussels', 'brukseli': 'Europe/Brussels', 'brussels': 'Europe/Brussels', 'bru': 'Europe/Brussels',
        'zurych': 'Europe/Zurich', 'zurychu': 'Europe/Zurich', 'zurich': 'Europe/Zurich', 'zrh': 'Europe/Zurich',
        'kopenhaga': 'Europe/Copenhagen', 'kopenhadze': 'Europe/Copenhagen', 'copenhagen': 'Europe/Copenhagen', 'cph': 'Europe/Copenhagen',
        'sztokholm': 'Europe/Stockholm', 'sztokholmie': 'Europe/Stockholm', 'stockholm': 'Europe/Stockholm', 'arn': 'Europe/Stockholm',
        'oslo': 'Europe/Oslo', 'osl': 'Europe/Oslo',
        'helsinki': 'Europe/Helsinki', 'helsinku': 'Europe/Helsinki', 'helsinkach': 'Europe/Helsinki', 'hel': 'Europe/Helsinki',
        'ateny': 'Europe/Athens', 'atenach': 'Europe/Athens', 'athens': 'Europe/Athens', 'ath': 'Europe/Athens',
        'moskwa': 'Europe/Moscow', 'moskwie': 'Europe/Moscow', 'moskwę': 'Europe/Moscow', 'moscow': 'Europe/Moscow', 'svo': 'Europe/Moscow',
        'kijów': 'Europe/Kiev', 'kijow': 'Europe/Kiev', 'kijowie': 'Europe/Kiev', 'kyiv': 'Europe/Kiev', 'iev': 'Europe/Kiev',
        'stambuł': 'Europe/Istanbul', 'stambule': 'Europe/Istanbul', 'istanbul': 'Europe/Istanbul', 'ist': 'Europe/Istanbul',
        'nowy jork': 'America/New_York', 'nowym jorku': 'America/New_York', 'new york': 'America/New_York',
        'nyc': 'America/New_York', 'jfk': 'America/New_York', 'ewr': 'America/New_York', 'lga': 'America/New_York',
        'miami': 'America/New_York', 'mia': 'America/New_York', 'boston': 'America/New_York', 'bos': 'America/New_York',
        'los angeles': 'America/Los_Angeles', 'la': 'America/Los_Angeles', 'lax': 'America/Los_Angeles',
        'san francisco': 'America/Los_Angeles', 'sf': 'America/Los_Angeles', 'sfo': 'America/Los_Angeles',
        'seattle': 'America/Los_Angeles', 'sea': 'America/Los_Angeles',
        'chicago': 'America/Chicago', 'ord': 'America/Chicago',
        'denver': 'America/Denver', 'den': 'America/Denver',
        'toronto': 'America/Toronto', 'yyz': 'America/Toronto',
        'vancouver': 'America/Vancouver', 'yvr': 'America/Vancouver',
        'mexico city': 'America/Mexico_City', 'mex': 'America/Mexico_City',
        'são paulo': 'America/Sao_Paulo', 'sao paulo': 'America/Sao_Paulo', 'gru': 'America/Sao_Paulo',
        'buenos aires': 'America/Argentina/Buenos_Aires', 'eze': 'America/Argentina/Buenos_Aires',
        'tokio': 'Asia/Tokyo', 'tokyo': 'Asia/Tokyo', 'kioto': 'Asia/Tokyo', 'kyoto': 'Asia/Tokyo', 'nrt': 'Asia/Tokyo', 'hnd': 'Asia/Tokyo',
        'pekin': 'Asia/Shanghai', 'pekinie': 'Asia/Shanghai', 'beijing': 'Asia/Shanghai', 'pek': 'Asia/Shanghai',
        'szanghaj': 'Asia/Shanghai', 'szanghaju': 'Asia/Shanghai', 'shanghai': 'Asia/Shanghai', 'pvg': 'Asia/Shanghai',
        'hong kong': 'Asia/Hong_Kong', 'hkg': 'Asia/Hong_Kong',
        'singapur': 'Asia/Singapore', 'singapore': 'Asia/Singapore', 'sin': 'Asia/Singapore',
        'seul': 'Asia/Seoul', 'seoul': 'Asia/Seoul', 'icn': 'Asia/Seoul',
        'bangkok': 'Asia/Bangkok', 'bkk': 'Asia/Bangkok',
        'mumbai': 'Asia/Kolkata', 'bom': 'Asia/Kolkata',
        'delhi': 'Asia/Kolkata', 'indie': 'Asia/Kolkata', 'indiach': 'Asia/Kolkata', 'del': 'Asia/Kolkata',
        'sydney': 'Australia/Sydney', 'syd': 'Australia/Sydney',
        'melbourne': 'Australia/Melbourne', 'mel': 'Australia/Melbourne',
        'dubaj': 'Asia/Dubai', 'dubaju': 'Asia/Dubai', 'dubai': 'Asia/Dubai', 'dxb': 'Asia/Dubai',
        'doha': 'Asia/Qatar', 'doh': 'Asia/Qatar',
        'brisbane': 'Australia/Brisbane', 'bne': 'Australia/Brisbane', 'perth': 'Australia/Perth', 'per': 'Australia/Perth',
        'auckland': 'Pacific/Auckland', 'akl': 'Pacific/Auckland', 'honolulu': 'Pacific/Honolulu', 'hnl': 'Pacific/Honolulu',
        'lizbona': 'Europe/Lisbon', 'lizbonie': 'Europe/Lisbon', 'lisbon': 'Europe/Lisbon', 'lis': 'Europe/Lisbon',
        'dublin': 'Europe/Dublin', 'dublinie': 'Europe/Dublin', 'dub': 'Europe/Dublin',
        'reykjavik': 'Atlantic/Reykjavik', 'kef': 'Atlantic/Reykjavik',
        'kair': 'Africa/Cairo', 'kairze': 'Africa/Cairo', 'cairo': 'Africa/Cairo', 'cai': 'Africa/Cairo',
        'johannesburg': 'Africa/Johannesburg', 'jnb': 'Africa/Johannesburg', 'kapsztad': 'Africa/Johannesburg', 'cape town': 'Africa/Johannesburg',
        'tel awiw': 'Asia/Jerusalem', 'tel aviv': 'Asia/Jerusalem', 'tlv': 'Asia/Jerusalem',
        'dżakarta': 'Asia/Jakarta', 'dzakarta': 'Asia/Jakarta', 'jakarta': 'Asia/Jakarta', 'bali': 'Asia/Makassar',
        'manila': 'Asia/Manila', 'mnl': 'Asia/Manila', 'tajpej': 'Asia/Taipei', 'taipei': 'Asia/Taipei', 'tpe': 'Asia/Taipei',
        'osaka': 'Asia/Tokyo', 'kix': 'Asia/Tokyo', 'anchorage': 'America/Anchorage', 'anc': 'America/Anchorage',
        'phoenix': 'America/Phoenix', 'phx': 'America/Phoenix', 'montreal': 'America/Toronto', 'yul': 'America/Toronto',
        'lima': 'America/Lima', 'bogota': 'America/Bogota', 'santiago': 'America/Santiago',
        'rio': 'America/Sao_Paulo', 'rio de janeiro': 'America/Sao_Paulo',
        'utc': 'UTC', 'gmt': 'UTC', 'zulu': 'UTC',
        // [EN] skróty stref: ogólne (PT/ET/CT/MT) idą za czasem letnim, konkretne (PST, CEST…) są stałe
        'pt': 'America/Los_Angeles', 'pst': 'Etc/GMT+8', 'pdt': 'Etc/GMT+7',
        'mt': 'America/Denver', 'mst': 'Etc/GMT+7', 'mdt': 'Etc/GMT+6',
        'ct': 'America/Chicago', 'cst': 'Etc/GMT+6', 'cdt': 'Etc/GMT+5',
        'et': 'America/New_York', 'est': 'Etc/GMT+5', 'edt': 'Etc/GMT+4',
        'cet': 'Etc/GMT-1', 'cest': 'Etc/GMT-2', 'wet': 'Etc/GMT', 'west': 'Etc/GMT-1',
        'eet': 'Etc/GMT-2', 'eest': 'Etc/GMT-3', 'bst': 'Etc/GMT-1', 'msk': 'Europe/Moscow',
        'jst': 'Asia/Tokyo', 'kst': 'Asia/Seoul', 'hkt': 'Asia/Hong_Kong', 'sgt': 'Asia/Singapore',
        'aest': 'Etc/GMT-10', 'aedt': 'Etc/GMT-11', 'nzst': 'Etc/GMT-12', 'nzdt': 'Etc/GMT-13'
    };

    /* ── PL_UNIT_GRAMMAR — odmiana jednostek słownych (polski) ─────────────────
       Wpis:
         forms: [1, 2–4, 5+] — trzy formy wg standardowej reguły PL
                  (1 stopa · 2 stopy · 5 stóp · 11 stóp · 22 stopy)
         parse: dodatkowe aliasy WEJŚCIA (dopełniacz itd.) — mergowane do UNIT_CATEGORIES
         frac:  forma przy ułamku (dopełniacz lp.: 1,5 godziny · 4,41 funta · 2,5 roku);
                (też alias wejścia — wynik po „=” jest czytany ponownie)
         short: symbol w trybie „Skróty” (⚙️ Jednostki w wyniku); brak = słowo zostaje
                (mila: „mi” to też polskie słowo, więc parser go nie zna)
       Symbole (kg, km, mm, h…) NIE są tu — zostają bez odmiany.
       Współczynniki konwersji zostają w UNIT_CATEGORIES; tutaj TYLKO język. */
    var PL_UNIT_GRAMMAR = {
        stopa:   { forms: ['stopa', 'stopy', 'stóp'], frac: 'stopy', short: 'ft',   parse: ['stóp', 'stop', 'stope', 'stopę', 'stopach'] },
        cal:     { forms: ['cal', 'cale', 'cali'], frac: 'cala', short: 'in',       parse: ['cala', 'calu', 'calach'] },
        mila:    { forms: ['mila', 'mile', 'mil'], frac: 'mili',       parse: ['mili', 'milach'] },
        jard:    { forms: ['jard', 'jardy', 'jardów'], frac: 'jarda', short: 'yd',  parse: ['jardow', 'jardach'] },
        funt:    { forms: ['funt', 'funty', 'funtów'], frac: 'funta', short: 'lb',   parse: ['funtow', 'funtach'] },
        uncja:   { forms: ['uncja', 'uncje', 'uncji'], frac: 'uncji', short: 'oz',  parse: ['uncjach'] },
        tona:    { forms: ['tona', 'tony', 'ton'], frac: 'tony', short: 't',       parse: ['tonę'] },
        sekunda: { forms: ['sekunda', 'sekundy', 'sekund'], frac: 'sekundy', short: 's' },
        minuta:  { forms: ['minuta', 'minuty', 'minut'], frac: 'minuty', short: 'min' },
        godzina: { forms: ['godzina', 'godziny', 'godzin'], frac: 'godziny', short: 'h' },
        doba:    { forms: ['doba', 'doby', 'dób'], frac: 'doby',       parse: ['dzień', 'dzien'] },
        tydzien: { forms: ['tydzień', 'tygodnie', 'tygodni'], frac: 'tygodnia', parse: ['tygodnie', 'tygodni'] },
        rok:     { forms: ['rok', 'lata', 'lat'], frac: 'roku' },
        litr:     { forms: ['litr', 'litry', 'litrów'], frac: 'litra', short: 'l',   parse: ['litrow', 'litrach'] },
        galon:    { forms: ['galon', 'galony', 'galonów'], frac: 'galonu', short: 'gal', parse: ['galonach'] },
        szklanka: { forms: ['szklanka', 'szklanki', 'szklanek'], frac: 'szklanki',   parse: ['szklankę', 'szklanke', 'szklankach'] },
        lyzka:    { forms: ['łyżka', 'łyżki', 'łyżek'], frac: 'łyżki',               parse: ['łyżkę', 'lyzke', 'lyzka', 'lyzki', 'lyzek', 'łyżkach', 'lyzkach'] },
        lyzeczka: { forms: ['łyżeczka', 'łyżeczki', 'łyżeczek'], frac: 'łyżeczki',   parse: ['łyżeczkę', 'lyzeczke', 'lyzeczka', 'lyzeczki', 'lyzeczek', 'łyżeczkach', 'lyzeczkach'] },
        stopien: { forms: ['stopień', 'stopnie', 'stopni'], frac: 'stopnia', short: '°', parse: ['stopnia', 'stopniach'] },
        radian:  { forms: ['radian', 'radiany', 'radianów'], frac: 'radiana', short: 'rad', parse: ['radianach'] },
        wezel:   { forms: ['węzeł', 'węzły', 'węzłów'], frac: 'węzła', short: 'kn', parse: ['węzłach', 'wezlach'] },
    };

    /* ── EN_UNIT_GRAMMAR — odmiana jednostek słownych (angielski) ──────────────
       Na razie mało wpisów (głównie nieregularne lm.). Struktura jak PL:
         forms: [1, 2+] — liczba pojedyncza / mnoga (1 foot · 5 feet)
         parse: dodatkowe aliasy WEJŚCIA — mergowane do UNIT_CATEGORIES
         pl:    klucz polskiego odpowiednika w PL_UNIT_GRAMMAR (tryby „Skróty” / „Pełne nazwy”)
       Nie dodawaj tu symboli (ft, lb…) bez forms — chyba że parse ma je mapować na słowo.
       Unikaj kolizji z PL (np. „mile" jest formą PL „mila" — zostaje tylko w PL). */
    var EN_UNIT_GRAMMAR = {
        foot:   { forms: ['foot', 'feet'],     parse: ['ft'], pl: 'stopa' },
        inch:   { forms: ['inch', 'inches'],    parse: ['in'], pl: 'cal' },
        yard:   { forms: ['yard', 'yards'], pl: 'jard' },
        pound:  { forms: ['pound', 'pounds'],  parse: ['lb', 'lbs'], pl: 'funt' },
        ounce:  { forms: ['ounce', 'ounces'],  parse: ['oz'], pl: 'uncja' },
        gallon:     { forms: ['gallon', 'gallons'], parse: ['gal'], pl: 'galon' },
        cup:        { forms: ['cup', 'cups'] },
        tablespoon: { forms: ['tablespoon', 'tablespoons'], parse: ['tbsp'] },
        teaspoon:   { forms: ['teaspoon', 'teaspoons'], parse: ['tsp'] },
        pint:       { forms: ['pint', 'pints'] },
        ton:        { forms: ['ton', 'tons'], pl: 'tona' },
        // przyszłość: stone, fluid ounce, … — ten sam wzorzec
        // UWAGA: jednostki CZASU po angielsku są w UNIT_CATEGORIES.time, NIE tutaj.
        // Wpis gramatyczny z parse:['min'] sprawiał, że odmieniacz brał „min" za
        // angielskie „minute" i „145 min" wyświetlało się jako „145 minutes".
    };

    // [EN] PL cardinal rule: 1 / 2–4 (bez 12–14) / reszta.
    function plPickUnitForm(value, forms, fracForm) {
        if (!forms || !forms.length) return '';
        if (forms.length === 1) return forms[0];
        var abs = Math.abs(Number(value));
        if (!isFinite(abs)) return forms[forms.length - 1];
        // Do precyzji wyświetlania (6 miejsc) — 2,0000000001 pokazane jako „2” to nie ułamek.
        abs = Math.round(abs * 1e6) / 1e6;
        var i = Math.floor(abs), frac = abs - i;
        if (frac !== 0 && fracForm) return fracForm;
        var mod10 = i % 10, mod100 = i % 100;
        if (i === 1 && frac === 0) return forms[0];
        if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return forms[1];
        return forms[forms.length - 1];
    }

    // [EN] EN rule: 1 → singular, else plural (foot/feet, inch/inches).
    function enPickUnitForm(value, forms) {
        if (!forms || !forms.length) return '';
        var abs = Math.abs(Number(value));
        if (!isFinite(abs)) return forms[forms.length - 1];
        var i = Math.floor(abs), frac = abs - i;
        if (i === 1 && frac === 0) return forms[0];
        return forms.length > 1 ? forms[1] : forms[0];
    }

    // Zwraca klucz wpisu (np. 'funt') albo null. via: 'key' | 'form' | 'parse' — czym trafiono.
    function _grammarMatch(label, table) {
        if (label == null || label === '' || !table) return null;
        var low = String(label).toLowerCase();
        var key, g, i, f, p;
        for (key in table) {
            g = table[key];
            if (low === key) return { key: key, via: 'key' };
            if (g.forms) {
                for (i = 0; i < g.forms.length; i++) {
                    f = g.forms[i];
                    if (f && f.toLowerCase() === low) return { key: key, via: 'form' };
                }
            }
            if (g.parse) {
                for (i = 0; i < g.parse.length; i++) {
                    p = g.parse[i];
                    if (p && p.toLowerCase() === low) return { key: key, via: 'parse' };
                }
            }
        }
        return null;
    }
    function _grammarLookup(label, table) {
        var m = _grammarMatch(label, table);
        return m ? table[m.key] : null;
    }

    // Imperialne symbole bez wpisu w EN.parse — w trybie „Pełne nazwy” też dostają słowo.
    // Metryczne (t, l, h, min…) zostają symbolami w każdym trybie, poza „Skróty” dla słów.
    var LONG_FROM_SYMBOL = { yd: 'jard' };

    /* Tryb nazw jednostek w wyniku (⚙️ „Jednostki w wyniku”):
         'typed' — jak wpisano: symbol zostaje symbolem (lb → lb), słowo jest odmieniane
                   w swoim języku (funt → funtów, foot → feet). Domyślny.
         'short' — zawsze symbol, gdy jednostka go ma (funtów → lb, godzin → h).
         'long'  — zawsze polskie słowo dla jednostek odmienianych (lb → funtów, feet → stóp).
       Ustawiane przez app.js i worker notatnika; trzeci argument inflectUnit wygrywa. */
    var _unitNameMode = 'typed';
    function setUnitNameMode(mode) {
        _unitNameMode = mode === 'short' || mode === 'long' ? mode : 'typed';
    }
    function getUnitNameMode() { return _unitNameMode; }

    // Etykieta jednostki → forma do wyświetlenia po liczbie, wg trybu nazw.
    function inflectUnit(value, unitLabel, mode) {
        mode = mode || _unitNameMode;
        var mEn = _grammarMatch(unitLabel, EN_UNIT_GRAMMAR);
        var mPl = _grammarMatch(unitLabel, PL_UNIT_GRAMMAR);
        var low = unitLabel == null ? '' : String(unitLabel).toLowerCase();
        if (mode !== 'typed') {
            var plKey = mPl ? mPl.key
                : (mEn && EN_UNIT_GRAMMAR[mEn.key].pl) || LONG_FROM_SYMBOL[low] || null;
            var gPlMode = plKey && PL_UNIT_GRAMMAR[plKey];
            if (gPlMode) {
                if (mode === 'short' && gPlMode.short) return gPlMode.short;
                if (mode === 'long') return plPickUnitForm(value, gPlMode.forms, gPlMode.frac);
            }
        }
        if (mEn) {
            if (mEn.via === 'parse') return unitLabel; // symbol (lb, ft…) zostaje, jak wpisano
            return enPickUnitForm(value, EN_UNIT_GRAMMAR[mEn.key].forms);
        }
        if (mPl) return plPickUnitForm(value, PL_UNIT_GRAMMAR[mPl.key].forms, PL_UNIT_GRAMMAR[mPl.key].frac);
        return unitLabel;
    }
    function plInflectUnit(value, unitLabel) { return inflectUnit(value, unitLabel); } // [EN] backward compat

    // Aliasów parse dopisujemy do UNIT_CATEGORIES (ten sam współczynnik co kotwica).
    function _mergeUnitParseAliases(categories, grammar) {
        Object.keys(grammar).forEach(function (gkey) {
            var g = grammar[gkey];
            var names = [gkey].concat(g.forms || [], g.parse || [], g.frac ? [g.frac] : []); // frac: „4,41 funta” po „=” wraca do pola
            var hit = null, anchor = null, cat, units, n, i;
            for (cat in categories) {
                units = categories[cat].units;
                for (i = 0; i < names.length; i++) {
                    n = names[i];
                    if (n && units[n] != null) { hit = units[n]; anchor = n; break; }
                }
                if (hit != null) break;
            }
            if (hit == null) return;
            for (cat in categories) {
                units = categories[cat].units;
                if (units[anchor] == null) continue;
                names.forEach(function (alias) {
                    if (alias && units[alias] == null) units[alias] = hit;
                });
                break;
            }
        });
    }
    _mergeUnitParseAliases(UNIT_CATEGORIES, PL_UNIT_GRAMMAR);
    _mergeUnitParseAliases(UNIT_CATEGORIES, EN_UNIT_GRAMMAR);

    var DATA = {
        UNIT_CATEGORIES: UNIT_CATEGORIES,
        PL_MONTHS: PL_MONTHS,
        EN_MONTHS: EN_MONTHS,
        UNIT_DISPLAY_ALIAS: UNIT_DISPLAY_ALIAS,
        SI_CASE: SI_CASE,
        PL_WEEKDAYS: PL_WEEKDAYS,
        CUR_ALIAS: CUR_ALIAS,
        CUR_DISPLAY_SYM: CUR_DISPLAY_SYM,
        TZ_CITY: TZ_CITY,
        PL_UNIT_GRAMMAR: PL_UNIT_GRAMMAR,
        EN_UNIT_GRAMMAR: EN_UNIT_GRAMMAR,
        plPickUnitForm: plPickUnitForm,
        enPickUnitForm: enPickUnitForm,
        inflectUnit: inflectUnit,
        setUnitNameMode: setUnitNameMode,
        getUnitNameMode: getUnitNameMode,
        plInflectUnit: plInflectUnit,
    };

    if (typeof window !== 'undefined') window.MATM0_DATA = DATA;
    if (typeof self !== 'undefined') self.MATM0_DATA = DATA;
    if (typeof module !== 'undefined' && module.exports) module.exports = DATA; // testy w Node
})();
