// @ts-check
(function () {
    'use strict';
    // Słownik pojęć (spec 2026-12-05-przebudowa-krokow, część 6.5): jeden dla całej apki.
    // W tekście kroku `[[id|tekst]]` → pogrubione słowo; klik pokazuje przypomnienie `krótko`.
    // Kawałki między $…$ to LaTeX. Start: pojęcia z makiety 3, dalej dopisywane dział po dziale.

    /** @type {Record<string, {nazwa: string, krótko: string, przykład?: string}>} */
    const CONCEPTS = {
        granice: { nazwa: 'Granica ciągu', krótko: '$\\lim_{n\\to\\infty}$ czytamy: do czego zbliża się wyrażenie, gdy $n$ rośnie bez końca. Na przykład $\\frac{1}{n}\\to 0$.' },
        potegi: { nazwa: 'Potęgi', krótko: '$x^{a}$: podstawa na dole, wykładnik u góry. Potęgę potęgi mnożymy: $(x^{a})^{b}=x^{a\\cdot b}$.' },
        ulamki: { nazwa: 'Ułamki', krótko: '$1=\\frac{b}{b}$, więc $\\frac{a}{b}-1=\\frac{a-b}{b}$. Dzielenie przez ułamek to mnożenie przez odwrotność: $\\frac{2}{11}=\\frac{1}{11/2}$.' },
        e: { nazwa: 'Liczba e', krótko: '$e\\approx 2{,}718$ to stała jak $\\pi$. Wychodzi przy procencie składanym.' },
        ln: { nazwa: 'Logarytm naturalny', krótko: '$\\ln y$ to wykładnik, do którego trzeba podnieść $e$, żeby dostać $y$. Zamienia potęgę na iloczyn: $\\ln a^{b}=b\\ln a$.' },
        pochodne: { nazwa: 'Pochodne', krótko: '$(\\ln u)\'=\\frac{u\'}{u}$, a $\\left(\\frac{1}{x}\\right)\'=-\\frac{1}{x^{2}}$.' },
        pierwiastki: { nazwa: 'Pierwiastki', krótko: '$\\sqrt{a}$ to liczba, która podniesiona do kwadratu daje $a$. Pierwiastek to potęga: $\\sqrt{a}=a^{\\frac{1}{2}}$.' },
        nawiasy: { nazwa: 'Nawiasy', krótko: 'Liczbę przed nawiasem mnożymy przez każdy wyraz w środku: $2(x+3)=2x+6$. Minus przed nawiasem zmienia wszystkie znaki.' },
        'wzory-skrocone': { nazwa: 'Wzory skróconego mnożenia', krótko: '$(a+b)^{2}=a^{2}+2ab+b^{2}$ oraz $a^{2}-b^{2}=(a-b)(a+b)$.' },
        delta: { nazwa: 'Delta', krótko: 'Dla $ax^{2}+bx+c$ liczymy $\\Delta=b^{2}-4ac$. Gdy $\\Delta>0$, są dwa rozwiązania; gdy $\\Delta=0$, jedno; gdy $\\Delta<0$, żadnego.' },
    };

    const API = { CONCEPTS };
    const g = /** @type {any} */ (typeof window !== 'undefined' ? window : globalThis);
    g.MATM0_CONCEPTS = API;
    if (typeof module !== 'undefined' && module.exports) module.exports = API;
})();
