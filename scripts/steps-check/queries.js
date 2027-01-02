// @ts-check
// Lista zadań, które mają kroki: zestaw granic, ściągi, EXTRA i „Spróbuj” z podręcznika.
// Wspólna dla dump.js (bramka SymPy) i steps-dump-student.js (przegląd „słabego ucznia”).
'use strict';
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..', '..');
const { FORMULAS } = require(path.join(root, 'js', 'step-formulas.js'));

const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const defs = fs.readFileSync(path.join(root, 'command-definitions.js'), 'utf8');
const decode = (/** @type {string} */ t) => t.replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
// przykłady z testów kroków (dopisuj tu nowe zadania, które mają kroki)
const EXTRA = [// [EN] paczka B: wężyk
    // [EN] v1.10.06: √ z ułamka w nawiasie, zmienna przed wzorem, litery dymku zajęte przez zadanie
    'całka 1/(3x^2+5)', 'całka 1/(2x^2+3)', 'całka 1/(5x^2+2)', 'całka 1/(4x^2+5)', 'całka 1/(x^2+x+1)', 'całka (x+1)/(2x^2+3)',
    'pochodna po t z t^2*sin(t)', 'druga pochodna po t z t^2*sin(t)', 'pochodna po u z u*sin(3u)', 'całka po t z t^2*sin(t)', 'całka u*e^u du', 'całka v*sin(v) dv', 'całka 1/(a^2-1) da', 'pochodna sin(u*x) po x', 'rozłóż b^2-9', 'rozwiąż (t-1)(t-2)^2(t+3)>0', 'lim u→0 sin(3u)/u',
    'całka od 0 do 1 po t z t^2', 'całka od 0 do 1 po t z t*e^(t^2)', 'całka 1/(a^2+3) da', 'całka 1/(3a^2+5) da', 'całka 1/(p^2-1) dp', 'całka 1/(t^2+3t+2) dt', 'całka f*e^(f^2) df', 'okres sin(2a)', 'lim c→2 (c^2-4)/(c-2)', 'pochodna g*h*k*sin(2f) po f',
    // [EN] v1.10.05: rachunek na natywnym modelu — licznik liniowy przy Δ<0 i Δ=0, stała przed ilorazem, granice po podstawieniu
    'całka (3x+5)/(x^2+2x+5)', 'całka (2x+3)/(x^2+2x+1)', 'całka x*e^(x^2) od 1 do 2', 'pochodna ln(x)/x^2', 'pochodna 3x/(x+1)', 'pochodna 5*x*sin(x)', 'pochodna (x^2+1)/(x-1)', 'pochodna ((x^2+1)^2)^3',
    // [EN] po recenzji PR 57: kwadrat mianownika w nawiasie, dzielenie bez reszty, suma w środku wyniku, ułamki proste przy a ≠ 1, stała przed ujemną pochodną
    'pochodna (x+1)/(x*sin(x))', 'pochodna x/e^(2x)', 'pochodna sin(x)/e^x', 'pochodna x/2^x', 'pochodna (x^2+1)/e^(x^2)', 'pochodna x/sin(x)^2', 'pochodna sin(x)/√x', 'pochodna x/√(x+1)', 'pochodna 3*(x+1)/(x-1)', 'pochodna 3*(1/x)*cos(x)', 'pochodna 3x/(x^2+1)',
    'całka (x^3+2x^2+x)/(x^2+2x+1)', 'całka (x^3-x)/(x^2-1)', 'całka (x^3+x)/(x^2+1)', 'całka e^x/(e^x+1)', 'całka cos(x)/(sin(x)+2)', 'całka 1/sqrt(x^2+1)', 'całka 1/sqrt(x^2-1)', 'całka 1/(e^x+1)', 'całka x/(1+e^(x^2))', 'całka cos(x)*e^(sin(x)+1)', 'całka e^x/(e^x+1)^2',
    'całka 1/(2x^2-3x+1)', 'całka (x+4)/(3x^2+x-2)', 'całka arctg(2x)', 'całka e^t*cos(t) dt', 'całka a*x^2', 'całka od 0 do 1 z x^2*e^(x^3)', 'całka x*e^(x^2+1) od 0 do 1', 'całka sin(3x+1) od 0 do pi/3', 'całka (x*e^(x^2) + sin(2x)) od 1 do 2', 'pole pod x^2 od -1 do 1',
    // [EN] v1.09.98: kroki jak u korepetytora — NWW mianowników, skracanie z dziedziną, · (−1), sprawdzenia logarytmów i potęg
    'rozwiąż (2x-3)/4 + 5 = (x+7)/2', 'rozwiąż (2x-3)/4 + 5 = (x+7)/3', 'rozwiąż x/2+x/3=5', 'rozwiąż x-(x-3)/4=6', 'rozwiąż (x+1)/3=(x+2)/5', 'rozwiąż (1/2)*(x-1)=x/3', 'rozwiąż 5=x/2+1', 'rozwiąż -(x+1)/2+x/3=1', 'rozwiąż 2(x/3+1)=5', 'rozwiąż 2x+1=2x+1', 'rozwiąż 5-3x=1-3x', 'rozwiąż 2x^2 - 7x + 3 = 0', 'rozwiąż 3x - 2y = 12; x + 4y = -10', 'rozwiąż (x^2-9)/(x-3)=2x-1', 'rozwiąż (x^2-9)/(x-3)=2x', 'rozwiąż 2x-1=(x^2-9)/(x-3)', 'rozwiąż (x^2-9)/(3-x)=2x', 'rozwiąż (x^2-1)/(2x-2)=3', 'rozwiąż (x^2-4)/(x^2-5x+6)=2', 'rozwiąż (x^2-4)/(x-2)=(x^2-9)/(x-3)', 'rozwiąż (x^3-x)/(x-1)=6', 'rozwiąż (x^2-4)/(x-2)=4', 'rozwiąż -x^2+7x-12=0', 'rozwiąż -x^2+5x=0', 'rozwiąż -2x^2+3x+1=0', 'rozwiąż 3^(2x-1)=27^(x-2)', 'rozwiąż 0.5^(x+1)=8^x', 'rozwiąż 4^x=8', 'rozwiąż 2^(x+5)=4^(x-1)', 'rozwiąż log_2(2x-1)=log_2(x+3)', 'rozwiąż log_2(x)=3', 'rozwiąż log_2(x+1)=-2', 'rozwiąż log(5-x)+log(x+2)=1', 'rozwiąż x^2 > 5x - 6', 'całka x*e^(x^2)', 'całka x*ln(x)', 'całka x*ln(x) od 1 do 2',
    // [EN] po recenzji PR 48
    'rozwiąż (x^2-9)/(-x^2+5x-6) = 2', 'rozwiąż (x^2-x-6)/(-x^2+4x-3) = -3', 'rozwiąż (x^2-4)/(6-x-x^2) = 2', 'rozwiąż (9-x^2)/(x^2-4x+3)=2', 'rozwiąż x^2-4x+3 = (x^2-x-6)/(-x^2-3x-2)',
    'rozwiąż x_1/2 + x_1/3 = 5', 'rozwiąż (2x_1 - 3)/4 + 5 = (x_1 + 7)/3', 'rozwiąż x_n/2+1=3', 'rozwiąż 2(x_1/3+1)=5', 'rozwiąż (x^2 + 3x)/x = 5', 'rozwiąż (x^2-x)/(2x)=3', 'rozwiąż (x^3-3x^2+3x-1)/(x-1)^2=4',
    'rozwiąż (x^2-1)/(2x-2)=1/x', 'rozwiąż (x^2-4)/(2x-4)=(x+3)/(x-2)', 'rozwiąż x^2/2+x/2=2', 'rozwiąż 2(x)+1=1', 'rozwiąż 2(x)/3+x/2=7', 'rozwiąż 4x/12=2(x)/8', 'rozwiąż 3^x=(3*3)^4', 'rozwiąż 4^x=1024',
    'rozwiąż x/2+1 > x/2', 'rozwiąż x/2+1 < x/2', 'całka 5 dt',
    // [EN] etap C2: całki cykliczne, hiperboliczne, pole między krzywymi i pod wykresem, zaległe granice z C1
    'całka e^x*sin(x)', 'całka e^x*cos(x)', 'całka e^(2x)*sin(3x)', 'całka 3e^(-x)*cos(2x)', 'całka sinh(x)', 'całka cosh(3x)', 'całka tgh(x)', 'całka x*cosh(x)',
    'pole między x^2 i x', 'pole między y=x^2 a y=x', 'pole między x^3 i x', 'pole między x^2 i 2x+3', 'pole pod x^2 od 0 do 1', 'pole pod x^2-1 od 0 do 2', 'pole pod sin(x) od 0 do pi',
    'lim n→∞ (n^3/(n+1) - n^2/2)', 'lim x→0 sinh(x)/x', 'lim x→0 (cosh(x)-1)/x^2',
    // [EN] etap C1: 0 · ∞, potęga przez e, de l'Hospital z funkcjami, znane granice natywnie, biegun, ∞ − ∞ wielomianu, hiperboliczne
    'lim x→∞ x*e^(-x)', 'lim x→0+ x*ln(x)', 'lim x→0+ x^x', 'lim x→∞ x^(1/x)', 'lim x→0 (1+x)^(1/x)', 'lim x→0 (1+sin(x))^(1/x)', 'lim x→0 cos(x)^(1/x^2)',
    'lim x→∞ x^2/e^x', 'lim x→∞ ln(x)/x', 'lim n→∞ n^2/e^n', 'lim x→0 (x-sin(x))/x^3', 'lim x→0 (1-cos(x))/x^2', 'lim x→0 sin(x)/x', 'lim x→0 sin(5x)/sin(2x)',
    'lim x→2 1/(x-2)', 'lim x→2+ 1/(x-2)', 'lim x→2- 1/(x-2)', 'lim x→1 1/(x-1)^2', 'lim x→∞ (x^2 - x)', 'lim x→∞ (x^3+1)/(x-2)',
    'pochodna sinh(x)', 'pochodna cosh(3x)', 'pochodna tgh(2x)', 'pochodna x*sinh(x)', 'pochodna x^x', 'pochodna x^sin(x)',
    // [EN] etap B v1.08.30: zbiór wartości, asymptoty, monotoniczność i ekstrema, √3 sin = cos, dopiski dziedziny/parzystości/odwrotnej
    'zbiór wartości x^2-4x+3', 'zbiór wartości -2x^2+4x', 'zbiór wartości sin(x)+2', 'zbiór wartości 3sin(2x)+1', 'zbiór wartości -2cos(x)+1', 'zbiór wartości sqrt(x-1)+2', 'zbiór wartości e^x-3', 'zbiór wartości |x|-4', 'zbiór wartości 2x+1',
    'asymptoty (x^2+1)/(x-1)', 'asymptoty 1/x', 'asymptoty (2x+1)/(x-3)', 'asymptoty (x^2-1)/(x-1)', 'asymptoty x/(x^2-4)', 'asymptoty 1/(x^2+1)',
    'monotoniczność x^3-3x', 'ekstrema x^3-3x', 'ekstrema x^2-4x+3', 'ekstrema x^3', 'ekstrema x^4-2x^2', 'monotoniczność 2x+1',
    'rozwiąż sqrt(3)*sin(x)=cos(x)', 'rozwiąż sin(x)=√3cos(x)', 'rozwiąż sin(2x)+√3cos(2x)=0',
    'dziedzina tg(x)', 'dziedzina tg(2x)', 'dziedzina ctg(x/2)+1', 'dziedzina arcsin(2x-1)', 'dziedzina arccos(x^2)', 'dziedzina arcsin(x)+sqrt(x)',
    'parzystość ln(x)', 'parzystość ln(x^2)', 'odwrotna x^2', 'odwrotna x^2-4x+1', 'odwrotna 5', 'odwrotna (2x+4)/(x+2)',
    // [EN] etap B v1.08.29: dziedzina, parzystość, złożenie, funkcja odwrotna
    'dziedzina sqrt(x-2)', 'dziedzina 1/(x^2-4)', 'dziedzina log(x+3)', 'dziedzina sqrt(4-x^2)/(x-1)', 'dziedzina x^2+1', 'dziedzina 1/(x^2+1)', 'dziedzina ln(x)+sqrt(5-x)', 'dziedzina log(x^2-4x)',
    'parzystość x^3-x', 'parzystość x^2+cos(x)', 'parzystość x^2+x', 'parzystość x/(x^2+1)', 'parzystość |x|+1', 'czy funkcja x^4-2x^2 jest parzysta',
    'f(g(x)) f(x)=x^2, g(x)=2x-1', 'g(f(x)) f(x)=x^2, g(x)=2x-1', 'f(f(x)) f(x)=x^2', 'złożenie f(x)=sqrt(x), g(x)=x^2+1',
    // [EN] etap D2 v1.08.68: odwrotna przez warstwy z rejestru, ZW arcusów z π
    'funkcja odwrotna 2^x', 'odwrotna e^x', 'odwrotna x^3', 'odwrotna ln(x)', 'odwrotna 2^(x-1)+3', 'odwrotna ln(2x+1)-1', 'odwrotna 3-2e^x', 'odwrotna (x+1)^3-2',
    'odwrotna sqrt(x-2)+1', 'odwrotna arcsin(x)', 'odwrotna arctg(2x)', 'odwrotna sin(x)', 'odwrotna 2sin(x)+1', 'odwrotna x^4',
    'zbiór wartości arcsin(x)', 'zbiór wartości 2arctg(x)+1', 'zbiór wartości -arcctg(x)', 'zbiór wartości 2^x', 'zbiór wartości x^3', 'dziedzina arcctg(x)', 'dziedzina sec(x)',
    // [EN] audyt #68 v1.08.77: granice funkcji wykładniczej i z wartością bezwzględną
    'lim x→∞ e^(-x)', 'lim x→-∞ e^x', 'lim x→∞ 2^x', 'lim x→∞ (1/2)^x', 'lim x→0+ e^(1/x)', 'lim x→0- e^(1/x)', 'lim x→0 e^(1/x)', 'lim n→∞ 3^n/2^n',
    'lim x→0 |x|/x', 'lim x→0+ |x|/x', 'lim x→3 |x-3|/(x-3)', 'lim x→-∞ |x|/x', 'lim x→1 |x^2-1|/(x-1)', 'lim x→2- |x-2|/(x^2-4)',
    // [EN] v1.08.91: układ z mniejszą liczbą niewiadomych niż równań (zrzut 2026-12-12 21:14)
    'rozwiąż 5−x=4; 5+x=6', 'rozwiąż 5-x=5; 5+x=5', 'rozwiąż 5−x=4; 5+x=7', 'rozwiąż 2x-3=5; 3x+1=13; x=4', 'rozwiąż x+y=3; x-y=1; 2x+y=5', 'rozwiąż x+y=3; x-y=1; 2x+y=6',
    'rozwiąż x^2+2=6; x+2=0', 'rozwiąż x^2=4; x^3=8', 'rozwiąż x^2=4; x^3=1', 'rozwiąż x^2+y^2=25; x+y=7; x-y=1',
    'rozwiąż x>1; x<3', 'rozwiąż 2x+1>3; x-4<0', 'rozwiąż x>3; x<1', 'rozwiąż x^2<4; x>0', 'rozwiąż x^2=4; x>0', 'rozwiąż x^2-5x+6=0; x>2', 'rozwiąż x≤2; x≥0',
    'rozwiąż x>0; x<5; 2x>4', 'rozwiąż x≤2; x≥0; x≠1', 'rozwiąż x^2=4; x≠2', 'rozwiąż x+y=3; x-y=1; 2x+y=5; x+2y=4',
    // [EN] etap D2b v1.08.70: różnowartościowość, suma arcusów, pochodna potęgi
    'różnowartościowość x/(x^2+1)', 'czy funkcja x^3 jest różnowartościowa', 'różnowartościowość x^3+x', 'różnowartościowość x^2', 'różnowartościowość 1/x', 'różnowartościowość (2x+1)/(x-3)',
    'różnowartościowość 2^x', 'różnowartościowość 3-2e^x', 'różnowartościowość x^3-3x', 'odwrotna x/(x^2+1)', 'uprość arcsin(x)+arccos(x)', 'uprość 3-arctg(x)-arcctg(x)',
    'pochodna x^a', 'pochodna (2x+1)^a', 'pochodna ∛x', 'pochodna x^(5/3)',
    'funkcja odwrotna 2x+3', 'odwrotna (x-1)/(x+2)', 'odwrotna x/2-1', 'odwrotna 1/x', 'odwrotna 2/(x-3)', 'odwrotna x+5',
    // [EN] etap B v1.08.28: okres funkcji i tożsamości trygonometryczne
    'okres sin(2x)', 'okres tg(3x)', 'okres cos(x/2)', 'okres 3sin(2x+1)-4', 'okres sin(2x)+cos(3x)', 'okres ctg(x/3)', 'okres cos(-2x)',
    'uprość sin(x)^2+cos(x)^2', 'uprość sin(x)^2+cos(x)^2+3', 'uprość 1-cos(x)^2', 'uprość x+1-sin(x)^2', 'uprość tg(x)*cos(x)', 'uprość ctg(x)*sin(x)', 'uprość sin(x)/cos(x)', 'uprość sin(2x)/cos(x)', 'uprość sin(4x)/sin(2x)',
    // [EN] etap B v1.08.16: równania trygonometryczne liniowe, sin = cos, równe sinusy/cosinusy, łączenie serii
    'rozwiąż 2sin(x)-1=0', 'rozwiąż 2sin(x)=1', 'rozwiąż sin(x)+1=0', 'rozwiąż 2cos(x)+√3=0', 'rozwiąż 1=2cos(2x)', 'rozwiąż -2sin(x)=√2', 'rozwiąż 3tg(x)-3=0', 'rozwiąż sin(x)/2=1/4',
    'rozwiąż sin(x)=cos(x)', 'rozwiąż sin(x)+cos(x)=0', 'rozwiąż sin(2x)=sin(x)', 'rozwiąż cos(3x)=cos(x)', 'rozwiąż sin(3x)=sin(x)', 'rozwiąż sin(x)^2=1/4', 'rozwiąż cos(x)^2=1',
    // [EN] klawiatura v1.08.05 i etap A (2026-12-07)
    'styczna x^2 w x=1', 'styczna 1/x w x=-1', 'pochodna druga x^3', 'pochodna x^3 w x=2', 'delta x^2-4x+3', 'postać kanoniczna x^2-4x+3', 'x^2+1 dla x=3',
    'dzielniki 36', 'czy 91 jest pierwsza', 'czy 97 jest pierwsza', '0,1(6) na ułamek', '0,(27)', '-0,(6)', '2024 na rzymskie', 'MCMXCIV na arabskie',
    'rozwiąż e^x=1', 'rozwiąż e^x=5', 'rozwiąż e^(2x-4)=1', 'rozwiąż e^x=-1', 'rozwiąż ln(x)=2', 'rozwiąż ln(2x-1)=0', 'rozwiąż log(x)+log(x-3)=1', 'rozwiąż log_2(x)+log_2(x+2)=3',
    'rozwiąż x+y+z=6; x-y=0; 2x+z=5', 'rozwiąż x+y+z=6; x-y=0; 2x+z=6', 'rozwiąż x+y+z=6; x-y=0; x+z=4',
    'rozwiąż x^2+y^2=25; x+y=7', 'rozwiąż y=x^2; y=2x+3', 'rozwiąż xy=6; x+y=5', 'rozwiąż x^2+y^2=1; x+y=5',
    'uprość 1/x+1/(x+1)', 'uprość x/(x^2-1)+1/(x+1)', 'uprość 1/(x-1)-1/(x+1)', 'uprość 2/x-3/x^2', 'uprość x+1/x', 'uprość 1/(2x)+1/(3x)',
    'suma 10 wyrazów a_n=2n+1', 'S_5 dla a_n=2^n', 'schemat Bernoulliego n=5 k=2 p=1/2', 'bernoulli n=4 k=1 p=0,2',
    'rozwiąż 2^x>8', 'rozwiąż (1/2)^x>4', 'rozwiąż 3^(x+1)≤27', 'rozwiąż 2^x<-1', 'rozwiąż 2x≥3',
    'prosta przez (1;2) i (3;6)', 'prosta przez (0;1) i (2;0)', 'odległość (1;2) i (4;6)', 'odległość (0;0) i (2;2)', 'środek odcinka (1;2) i (4;-3)', '√12 uprość',
    // [EN] wykład AIE (Matematyka, granice ciągów i funkcji) — każdy przykład z wykładu, który apka rozwiązuje
    'lim n→∞ 1/(n^2+7)', 'lim n→∞ -2/(n+sqrt(n+1))', 'lim n→∞ sqrt(3)/(n^3+n^5)', 'lim n→∞ (n+5)/(2n+3)', 'lim n→∞ (sqrt(n+7)-sqrt(n+1))',
    'lim n→∞ (sqrt(n^2+9n)-sqrt(n^2+n))', 'lim n→∞ (1+1/n)^(n+1)', 'lim n→∞ (1+1/n^2)^(n^2)', 'lim n→∞ (1+5/n)^n', 'lim n→∞ (1-π/n)^n',
    'lim n→∞ (1-2/sqrt(3n^2+5))^(sqrt(3n^2+5))', 'lim n→∞ 1000000(1+0.06/n)^n', 'lim n→∞ ((2n+3)/(2n+11))^n', 'lim n→∞ ((n^2+3n+2)/(n^2+n+1))^(n+3)',
    'lim x→∞ (2x^2+x+3)/(x^2+3x+5)', 'lim x→∞ (1+1/x)^(2x)', 'lim x→∞ sqrt(x^2+1)/x', 'lim x→-∞ sqrt(x^2+1)/x', 'lim x→-∞ (sqrt(x^2+4x)+x)',
    'lim x→2 (x^2-4)/(x^2-5x+6)', 'lim x→9 (sqrt(x-5)-2)/(x-9)', 'lim x→-∞ 5/x',
    'monotoniczność (2n+5)/(3n+1)', 'monotoniczność n/(2n+1)', 'monotoniczność n^2-5n', 'monotoniczność (n^2+1)/n', 'ciąg 3/2; 4/3; 5/4; 6/5', 'ciąg 2; 3; 5; 7; 11',
    // [EN] etap C0: granice liczone tylko przez nowy silnik (G13, a + b przy ∛) i wynik nieskończony
    'lim x→-∞ (∛(x^3+2x^2)-x)', 'lim n→∞ (∛(n^3+2n^2)+∛(1-n^3))', 'lim n→∞ (n^2+1)/(n+1)', 'lim x→-∞ (x^3-2x)/(x^2+5)', 'lim n→∞ (2n^3-n)/(5-n^2)',
    'lim n→∞ 5/(3+n!)', 'lim n→∞ (1+e/n!)^(n!)', 'lim n→∞ (1+1/∛(n+1))^(∛(n+1))', 'lim n→∞ (1+2/∛n)^(∛n)', 'lim n→∞ ((n+1)/(n-2))^(3n)',
    // [EN] paczka B: Gauss i podstawienie t
    'rozwiąż x + y + z = 6, x - y + z = 2, x + y - z = 0', 'rozwiąż 2x + y - z = 8, -3x - y + 2z = -11, -2x + y + 2z = -3', 'rozwiąż y+z=3, x+z=2, x+y=1',
    'rozwiąż 4^x - 3*2^x + 2 = 0', 'rozwiąż 4^x + 2^x - 6 = 0', 'rozwiąż 2^(x+1) + 2^x = 12', 'rozwiąż 9^x - 4*3^x + 3 = 0',
    'rozwiąż 2sin(x)^2 - sin(x) - 1 = 0', 'rozwiąż 2cos(x)^2 + cos(x) = 1', 'rozwiąż tg(x)^2 = 3', 'rozwiąż sin(x)^2 = 4', 'rozwiąż cos(x)^2 - cos(x) = 0',
    'rozwiąż (x-1)/(x+2) > 0', 'rozwiąż 1/x < 2', 'rozwiąż (x+3)/(x-1) ≤ 1', 'rozwiąż (x^2-4)/(x-3) ≥ 0',
    'rozwiąż (x-1)(x-2)(x+3) > 0', 'rozwiąż x^3-6x^2+11x-6 > 0', 'rozwiąż (x-1)^2(x+2) ≥ 0', 'rozwiąż x^3 - x < 0', 'rozwiąż (x^2+4)(x-1) ≤ 0', 'rozwiąż -2(x-1)(x+3)(x-5) ≥ 0',
    // [EN] przegląd końcowy dymków: etykiety, których nie było w zadaniach
    'lim x→1 1/(x^2-3x+2)', 'lim x→-2 1/(x^2+2x)', 'lim x→4 1/(sqrt(x)-2)', 'lim x→2 1/((x+1)x-6)', 'lim x→0 1/(1-cos(x))', 'lim x→2 1/(2^x-4)', // [EN] S143: liczba próbna w mianowniku
    'rozwiąż x + y + z = 6, x - y + z = 2, 2x + y - z = 1', 'rozwiąż x + y + z = 6, 2x + y - z = 1, x - y + z = 2', 'rozwiąż x^2 + 2x + 4 = 0', 'lim n→∞ (log_2(n+1)-log_2(n+6))', 'lim n→∞ (log(100n+1)-log(n+6))', 'lim n→∞ (ln(2n+1)-ln(2n+6))', 'rozwiąż 0.5x + y = 2, x - 1.5y = 1', 'rozwiąż x/2 + y/3 = 2, x - y = 1', 'rozłóż x^2-0.25', 'rozłóż x^2-1/4', 'rozłóż 4x^2-0.25', 'rozwiąż sin(x) = -1/2', 'rozwiąż cos(x) = -1/2', 'rozwiąż tg(x) = -sqrt(3)', 'rozwiąż cos(x) = 0', 'rozwiąż sin(x) = 0', 'rozwiąż cos(x) = -1', 'rozwiąż sin(2x) = -1', 'lim n→∞ ((6n^2+1)/(3n+2)-(4n^2+3)/(2n+1))', 'lim x→1 (1/(x-1)-2/(x^2-1))', 'lim n→∞ (n - n^2/(n+1))', 'lim n→∞ ((n-1)/(n+2)-(2n-3)/(n-4))', 'lim x→0 (1/x - 1/(x^2+x))', 'lim x→1/3 (3x^2-x)/(3x-1)', 'lim x→-2/3 (3x+2)/(9x^2-4)', 'lim x→1/2 1/(2x-1)', 'lim x→1/3 1/(3x-1)', 'lim x→0 arcsin(2x)/x', 'lim x→0 arctg(3x)/x', 'lim x→0 sin(5x)/sin(2x)', 'lim x→0 ln(1+3x)/x', 'pochodna x^2*sin(2x)', 'pochodna e^(3x)/x', 'rozwiąż x + 2y = 5, 3x - y = 1', // [EN] S167, S164, S130, S152, S153
    'lim x→0 1/x', 'lim x→3 x/(x-3)', 'rozłóż 6x+3', 'rozwiąż x^3=8', 'rozwiąż 2x+1=2x+3', 'rozwiąż 2x+1=2x+1', 'rozwiąż |x|=-1',
    'rozwiąż 2x+4y=6, x+2y=3', 'całka (x^2+1)/x', 'rozwiąż sqrt(x)=3', 'rozwiąż x+0=4', 'rozwiąż x^2+1>0', 'rozwiąż -x^2+2x-5<0', 'rozwiąż x^2-4x+4>0',
    'lim x→-∞ sqrt(1-x)/sqrt(4-x)', 'lim x→-∞ sqrt(2-7x)/sqrt(8-15x)',
    'lim x→0 sin(3x)/x', 'lim x→0 tan(2x)/x', 'lim x→0 arcsin(2x)/x', 'lim x→0 arctg(3x)/x', 'lim x→0 ln(1+2x)/x',
    'lim x→0 (e^x-1)/x', 'lim x→0 (x - sin(x))/x^3', 'lim n→∞ (1-1/n)^2', 'lim n→∞ 5(1+1/n)^n', 'lim x→0+ 1/x', 'lim x→2 (3x-6)/(x^2-4)', 'lim x→3 (2x-6)/(x^2-9)', 'lim x→3 (x^2-9)/(2x-6)', 'lim x→0.5 (2x^2+x-1)/(4x^2-1)', 'lim x→1 (x^5-1)/(x-1)', 'lim x→1 (3x^2-3)/(2x-2)',
    'rozwiąż x^2 - 4x + 4 = 0', 'rozłóż x^2 - 9', 'rozwiąż x^2 - 2x - 1 = 0', 'rozwiąż x^2 = 9', 'rozwiąż 2x + 3 = 11',
    'rozwiąż 5 = 2x - 7', 'rozwiąż x/2 + 1 = 3', 'rozwiąż x^2 - 3x = 0', 'rozwiąż x^2 + 1 = 0', 'rozłóż x^3 - x', 'rozłóż x^2 - 6x + 9', 'rozłóż 4x^2 - 9', 'rozłóż x^3 - 8', 'rozłóż x^3 + 8', 'rozłóż 2x^2 - 3x + 1', 'rozłóż x^3 - 2x^2 + x - 2', 'rozłóż x^4 - 13x^2 + 36', 'rozłóż x^3 - 6x^2 + 11x - 6', 'rozłóż x^4 + 5x^2 + 4', 'rozłóż 84', 'rozłóż -84', 'rozłóż x^3 - 3x^2 - x + 3', 'rozłóż 2x^3 + x^2 + 2x + 1', 'rozłóż x^3 + x^2 - x - 1', 'rozłóż x^3 - 3x + 2', 'rozłóż 0.5x^2 - 2', 'rozłóż x^6 - 64', 'lim x→0.5 (4x^2-4x+1)/(2x^2-x)', 'lim x→-0.5 (2x^2+x)/(6x+3)', 'lim x→-0.5 (6x+3)/(4x^2-1)', 'uprość (4x^2-1)/(2x-1)', 'uprość (2x^2-x-1)/(x-1)', 'uprość (x-1)/(2x^2-x-1)', 'uprość (x^2-0.25)/(x-0.5)', 'rozwiąż x^3 - x = 0', 'rozwiąż x^4 + x^2 - 6 = 0', 'rozwiąż x^4 - 5x^2 + 4 = 0', 'rozwiąż x^3 - 6x^2 + 11x - 6 = 0', 'rozwiąż 2x^3 - 3x^2 - 2x + 3 = 0', 'rozwiąż x=52+65', 'rozwiąż 2x/3 = 4', 'rozwiąż 7 = 3 - x', 'rozwiąż 2x^2 - 6x = 0', 'rozwiąż 5 - 2x ≥ 11', 'rozwiąż x^2 + 2 > 2x', 'rozwiąż x^2 - 4 < 0', 'rozwiąż x^2 - 2x - 1 < 0', 'rozwiąż 2x + 3y = 12; 3x - 2y = 5', 'rozwiąż x = 2y, x + y = 9', 'rozwiąż 2x + y = 1, x - y = 1', 'rozwiąż 3x - y = 1, -x + 2y = 3', 'rozwiąż 1/x = 2', 'rozwiąż (x+1)/(x-2) = 3', 'rozwiąż (x+3)/(x-1) = (x-1)/(x+1)', 'rozwiąż x^2/(x-1) = 1/(x-1)', 'rozwiąż 2^x = 8', 'rozwiąż 3^(x+1) = 27', 'rozwiąż 4^x = 2^(x+3)', 'rozwiąż 2^x = 1/8', 'rozwiąż 9^x = 27', 'rozwiąż log_2(x) = 3', 'rozwiąż log(x) = 2', 'rozwiąż log_2(x+3) = log_2(2x)', 'rozwiąż |x-2| = 3', 'rozwiąż |2x+1| = 0', 'rozwiąż |x-2| < 3', 'rozwiąż √(x+3) = x - 3', 'rozwiąż sqrt(2x-1) = 3', 'rozwiąż sin(x) = 1/2', 'rozwiąż cos(x) = sqrt(2)/2', 'rozwiąż tg(x) = 1', 'rozwiąż sin(2x) = 1/2', 'nwd(12, 18)', 'nww(4, 6)', 'nwd(12, 18, 30)', 'wierzchołek x^2 - 4x + 3', 'wierzchołek 2x^2 + 3x - 2', 'kroki 20% z 150', 'kroki 150 + 20%', 'kroki ile procent 30 z 120',
    'kroki 3/4 - 1/6', 'kroki 5/6 + 1/4', 'kroki 3/5 : 9/10', 'kroki 2/3 * 9/4', 'kroki 2/3 + 5/6', 'kroki 6 : 2 * 3', 'pochodna x/(x+1)', 'pochodna sin(x^2)', 'pochodna (3x+1)^5', 'pochodna √x',
    'pochodna 1/x', 'pochodna 3/x^2', 'pochodna 5x^3', 'pochodna x^2*e^x', 'pochodna (x^2+1)/(x-1)', 'pochodna ln(x^2+1)',
    'pochodna √(x^2+1)', 'pochodna e^(2x)', 'pochodna x^2*sin(2x)', 'pochodna sin(x)^2', 'pochodna x^(2/3)',
    'całka 1/(x^2+4)', 'całka 1/(x^2+3)', 'całka sin(x)^2', 'całka cos(x)^2', 'całka tan(x)^2', 'całka x^2 od 0 do 1',
    'całka sin(x) od 0 do π', 'całka 1/x od 1 do e', 'całka t^2 dt od -1 do 2', 'całka 2x+1 od 1 do 3', 'całka 1/(x^2-1)',
    'całka (x+3)/(x^2-3x+2)', 'całka 1/(x^2+x)', 'całka x^3/(x^2-1)', 'całka x*ln(x)', 'całka x*sin(x)', 'całka x^2*e^x',
    'całka (2x+1)^3', 'całka x*e^(x^2)', 'całka √x', 'całka 1/x^2', 'całka 3/x^3', 'całka 2x*cos(x^2)',
    // [EN] zestaw listopad 2026: 5b, 6g, 6h, 6k
    'lim n→∞ (sqrt(4n^4+5n^3)-2sqrt(4n^4+3n^3)+sqrt(4n^4+n^3))', 'lim n→∞ ((3n+2)^n(5n+1)^n)/((5n+6)^n(3n+8)^n)',
    'lim n→∞ (((8n+7)/(2n-3))^(n+1)((2n+5)/(8n-1))^n)', 'lim n→∞ ((n+3)^(n+1)(n+4)^(n-1))/((n^2-3n+8)^n)',
    // [EN] D3a: podstawienie t = 1/x (potem znana granica / de l'Hospital), znana granica z u = c·tᵏ
    'lim x→∞ x*sin(1/x)', 'lim x→-∞ x*sin(1/x)', 'lim x→∞ x^2*(1-cos(1/x))', 'lim x→∞ x*(e^(1/x)-1)', 'lim x→∞ x*arctg(2/x)',
    'lim x→∞ x^2*sin(1/x^2)', 'lim x→∞ (1+sin(1/x))^x', 'lim x→0 sin(x^2)/x^2', 'lim x→0 sin(3x^2)/x^2',
    // [EN] D3b: granice z parametrem, suma na iloczyn, znana granica z czynnikiem ciągłym i kilkoma czynnikami
    'lim n→∞ (1+x/n)^n', 'lim n→∞ (1-a/n)^(2n)', 'lim t→0 (sin(x+t)-sin(x))/t', 'lim h→0 (cos(x+h)-cos(x))/h',
    'lim x→0 (sin(3x)-sin(x))/x', 'lim x→0 (cos(3x)-cos(x))/x^2', 'lim x→0 sin(x)*sin(2x)/x^2', 'lim x→0 cos(x)*sin(2x)/x',
    // [EN] D3c: pochodna z definicji (zapis f′(a) z wykładu), wymnażanie z parametrem
    "f(x)=√x, f'(4)", "f'(4) dla f(x)=√x", 'pochodna z definicji x^2', 'pochodna z definicji sin(x)', 'pochodna x^3 w punkcie 2', 'lim h→0 ((x+h)^3-x^3)/h',
    // [EN] D4a: ciągłość w punkcie — jeden wzór, funkcja z kilku wzorów, parametr
    'ciągłość (x^2-1)/(x-1) w punkcie 1', 'ciągłość f(x) = x^2 dla x<1; 2x-1 dla x≥1 w punkcie 1', 'czy funkcja x^2 dla x<1, 3x dla x>=1 jest ciągła w x=1',
    'ciągłość (x^2-1)/(x-1) dla x≠1; 2 dla x=1 w punkcie 1', 'zbadaj ciągłość sin(x)/x dla x≠0; 1 dla x=0 w punkcie 0', 'ciągłość 1/x w 0',
    'dla jakiego a funkcja ax+1 dla x<1; x^2 dla x≥1 jest ciągła w punkcie 1', 'ciągłość a^2*x dla x<1; 4 dla x>=1 w 1',
    // [EN] D4b: suma sinusów (cosinusów) na iloczyn, drugi sposób przez kąt potrojony
    'uprość sin(3x) - sin(x)', 'uprość sin(3x)+sin(x)', 'uprość cos(3x)-cos(x)', 'uprość cos(x)+cos(3x)', 'uprość sin(x)-sin(3x)', 'uprość cos(x)-cos(3x)',
    'uprość sin(5x)+sin(x)', 'uprość cos(x)-cos(2x)', 'uprość sin(6x)-sin(2x)', 'uprość sin(x+1)+sin(x-1)',
    // [EN] K1+K2 silnik (Task 2): pochodne wyższych rzędów, log o podstawie wymiernej, ułamki mieszane/okresowe w krokach
    'pochodna rzędu 3 z x^4', 'd^3/dx^3 x^4', 'd^4/dx^4 sin(x)', 'pochodna rzędu 3 z x^4 w x=2',
    'pochodna log_(1/2)(x)', 'rozwiąż log_(1/2)(x) = 3', 'rozwiąż log_(0,5)(x) = -2', 'kroki 0.(3) + 1/3', 'kroki 1 2/3 − 1/3',
    // [EN] Ćwiczenia nr 6 + uogólnienia pochodnych (pierwiastki n-tego stopnia, log_b, złożenia, przesunięte dziedziny)
    'pochodna ⁵√x', 'pochodna 1/⁵√x', 'pochodna x^2√(x∛x)', 'pochodna √x/∛x', 'pochodna log₂ x', 'pochodna log_(1/2)(x)',
    'pochodna log_2^3(x)', 'pochodna 7cos x + 2arcsin x', 'pochodna 2^x(x^2 + x + 1)',
    'pochodna (sin x + arctan x)(e^x + cos x)', 'pochodna 3^x √x sin x',
    'pochodna x^2 / cos x', 'pochodna ln x / (x^3 + sin x)', 'pochodna (5x^2 - 3x + 7) / (x + arcsin x)',
    'pochodna (√x ln x) / (e^x + arctan x)', 'pochodna cos(√x)', 'pochodna √(cos x)', 'pochodna sin(x^5)',
    'pochodna sin^5 x', 'pochodna arctan(x^3)', 'pochodna sin(x^2 arctan x)', 'pochodna e^(x^2 cos 2x)',
    'pochodna √(x + sin x ln x)', 'pochodna sin 3x cos 7x', 'pochodna sin((3x+5)/(2x+3))',
    'pochodna √(cos(2^x))', 'pochodna arctan(√(ln x))', 'pochodna x√(5^x + cos 2x)',
    'pochodna arcsin(3x)', 'pochodna ln(x - 10)', 'pochodna arctan(sqrt(ln(x - 5)))',
    'pochodna sqrt(cos(10^x))', 'pochodna sqrt(-x)', 'pochodna x^2*√(x*⁵√x)', 'pochodna √(x^2)',
    // [EN] etap C3 + zaległości C1: bieguny 0/0→c/0, ∞−∞, hiperboliczne, dziedzina tg/ctg łączona, ZW a·sin+b·cos, ekstrema niewymierne i wymierne
    'lim x→1 (1/(x-1)-1/(x^2-1))', 'lim x→1 (1/(x-1)^2-1/(x-1))', 'lim x→0+ (1/x-1/(x^2))',
    'lim x→1 (x^2-1)/(x-1)^2', 'lim x→1+ (x^2-1)/(x-1)^2', 'lim x→1 (x-1)/(x-1)^3', 'lim x→2 (x^2-4)/(x-2)^2',
    'lim x→0 tanh(x)/x', 'lim x→0 tgh(3x)/x', 'lim x→∞ tanh(x)', 'lim x→-∞ tanh(x)',
    'lim x→∞ sinh(x)/e^x', 'lim x→∞ cosh(x)/e^x', 'lim x→-∞ sinh(x)/e^(-x)',
    'dziedzina tg(x-pi/4)', 'dziedzina tg(x)/x', 'dziedzina 1/tg(x)', 'dziedzina 1/ctg(x)',
    'dziedzina 1/(tg(x)-1)', 'dziedzina sqrt(x)+tg(x)', 'dziedzina sqrt(4-x^2)+tg(x)',
    'zbiór wartości sin(x)+cos(x)', 'zbiór wartości 3sin(x)-4cos(x)+1', 'zbiór wartości 2sin(x)+4cos(x)', 'zbiór wartości sqrt(3)*sin(x)+cos(x)',
    'ekstrema x^3-6x', 'ekstrema x^4-4x^2', 'ekstrema x^3-3x^2-3x+1', 'monotoniczność x^3-6x',
    'monotoniczność (x^2+1)/x', 'ekstrema (x^2+1)/x', 'monotoniczność x/(x^2+1)', 'ekstrema x/(x^2+1)',
    'monotoniczność (x^2-1)/(x-2)', 'ekstrema (x^2-1)/(x-2)', 'monotoniczność (x^2-4)/(x-1)', 'ekstrema (x^2-4)/(x-1)',
    'monotoniczność 1/x', 'ekstrema 1/x^2',
    // [EN] etap C4a: liczby zespolone
    '(2+3i)+(4-5i)', '(2+3i)-(4-5i)', '(2+3i)*(4-5i)', '1/(1+i)', '(3+2i)/(1-i)', '(1+i)/(1-i)',
    'i^2', 'i^3', 'i^4', 'i^2025', 'i^(-5)', '(1+i)^2', '(1+i)^4', '(1+i)^6', '(1-i)^(-3)', '(√3+i)^3',
    'e^(i*pi)', 'e^(i*pi/2)', '2*e^(i*pi/3)',
    'Re(2+3i)', 'Im(2-3i)', 'sprzężenie 3+4i', 'conj(-1-i)', '|3+4i|', '|1+i|', 'moduł 2+2i',
    'arg(1+i)', 'arg(-1+i)', 'arg(-1-i)', 'arg(1-i)', 'arg(-5)', 'arg(2i)', 'arg(-3i)', 'arg(√3+i)', 'arg(3+4i)',
    'postać trygonometryczna 1+i', 'postać trygonometryczna -1+√3*i', 'postać wykładnicza 1+i', 'postać wykładnicza 1-i',
    'pierwiastki 3 stopnia z -8', 'pierwiastki kwadratowe z 3+4i', 'pierwiastki 4 stopnia z 16', 'sqrt(-9)', 'sqrt(i)',
    'x^2 + 1 = 0 w C', 'x^2 + 2x + 5 = 0 w C', 'x^2 - 4x + 13 = 0 w C', 'x^2 + x + 1 = 0 w C',
    // [EN] etap C4b: macierze i wyznaczniki
    '[[1, 2], [3, 4]] + [[5, 6], [7, 8]]', '[[5, 6], [7, 8]] - [[1, 2], [3, 4]]', '3 * [[1, -2], [0, 4]]',
    '[[1, 2], [3, 4]] * [[5, 6], [7, 8]]', '[[1, 2, 3], [4, 5, 6]] * [[7, 8], [9, 10], [11, 12]]',
    '[[1, 2], [3, 4]]^0', '[[1, 2], [3, 4]]^2', '[[1, 2], [3, 4]]^(-2)', '[[1, 2, 3], [4, 5, 6]]^T', 'tr([[1, 2], [3, 4]])',
    'det([[7]])', 'det([[1, 2], [3, 4]])', 'det([[1/2, 1/3], [1/4, 1/5]])',
    'det([[1, 2, 3], [0, 4, 5], [1, 0, 6]])', 'det([[2, 0, 0], [3, 5, 0], [1, 4, -2]])',
    'det([[1, 0, 2, -1], [3, 0, 0, 5], [2, 1, 4, -3], [1, 0, 5, 0]])',
    'det([[0, 1, 2, 3], [1, 2, 3, 4], [2, 1, 0, 1], [3, 0, 1, 2]])',
    'odwrotna [[1, 2], [3, 4]]', 'odwrotna [[4, 7], [2, 6]]', 'odwrotna [[1, 2, 3], [0, 1, 4], [5, 6, 0]]',
    'odwrotna [[1, 2], [2, 4]]', '[[1, 1/2], [1/2, 1/3]]^(-1)',
    'rząd [[1, 2], [3, 4]]', 'rząd [[1, 2, 3], [4, 5, 6], [7, 8, 9]]', 'rank([[1, 2, 1, 0], [2, 4, 2, 1], [3, 6, 3, 2]])',
    'gauss [[2, 1 | 5], [1, -1 | 1]]', 'gauss 2x + y = 5; x - y = 1', 'gauss x + y + z = 6; x - y + z = 2; x + y - z = 0',
    'gauss [[1, 2 | 3], [2, 4 | 7]]', 'gauss [[1, 2 | 3], [2, 4 | 6]]',
    'cramer 2x + y = 5; x - y = 1', 'cramer x + y + z = 6; 2x - y + z = 3; x + 2y - z = 2',
    'cramer x + y = 2; 2x + 2y = 5', 'cramer x + y + z = 1; x + y + z = 2; x + y + z = 3',
    // [EN] etap C4c: szeregi liczbowe (zbieżność, sumy) i wzór Taylora
    'zbieżność szeregu n!/n^n', 'zbieżność szeregu 2^n/n!', 'zbieżność szeregu n^2/2^n', 'zbieżność szeregu 3^n/(n*2^n)', 'zbieżność szeregu (-2)^n/n!',
    'zbieżność szeregu (n/(2n+1))^n', 'zbieżność szeregu ((2n+1)/(n+3))^n', 'zbieżność szeregu (1+1/n)^n', 'zbieżność szeregu 1/n^2', 'zbieżność szeregu 1/sqrt(n)',
    'zbieżność szeregu 1/n', 'zbieżność szeregu n/(n+1)', 'zbieżność szeregu (n+1)/(n^3+2)', 'zbieżność szeregu 1/(2n+1)', 'zbieżność szeregu sqrt(n)/(n^2+1)',
    'zbieżność szeregu (-1)^n/n', 'zbieżność szeregu (-1)^n/n^2', 'zbieżność szeregu (-1)^(n+1)/sqrt(n)', 'zbieżność szeregu (-1)^n*n/(n+1)', 'zbieżność szeregu 1/(n ln n)',
    'zbieżność szeregu 1/(n ln(n)^2)', 'zbieżność szeregu ln(n)/n', 'zbieżność szeregu ln(n)/n^2', 'zbieżność szeregu 1/ln(n)', 'czy szereg 1/n^3 jest zbieżny',
    'sum(n=0..inf, (1/2)^n)', 'Σ(n=1..∞) 1/(n(n+1))', 'Σ(n=1..∞) 1/(n(n+2))', 'suma szeregu 1/(4n^2-1)', 'Σ(n=1..∞) 3/4^n',
    'Σ(n=0..∞) (-1/3)^n', 'Σ(n=1..∞) 2^n', 'Σ(n=1..∞) 1/n^2', 'sum(n=1..10, n^2)', 'szereg Taylora sin(x) do rzędu 5',
    'szereg Maclaurina e^x do rzędu 4', 'szereg Maclaurina cos(x) do rzędu 6', 'szereg Taylora ln(x) w punkcie 1 do rzędu 4', 'szereg Maclaurina ln(1+x) do rzędu 4', 'szereg Maclaurina 1/(1-x) do rzędu 4',
    'szereg Maclaurina sqrt(1+x) do rzędu 3', 'szereg Taylora e^x w 1 rzędu 3', 'szereg Taylora sin(x) w punkcie 1 do rzędu 3', 'szereg Taylora sqrt(x) w 4 do rzędu 2', 'szereg Taylora cos(x) w punkcie pi do rzędu 4',
    // [EN] etap C4d: równania różniczkowe zwyczajne
    "y' = 2y", "y' = x*y", "y' = y^2", "y' = 1 + y^2", "y' = x/y", "y' = 2x", "y' = -3y, y(0) = 2", "y' = x*y, y(0) = 1",
    "y' + y = x", "y' + y = x, y(0) = 1", "y' + y/x = x^2", "y' - 2y = e^x", "y' + 2y = 4", "y' + 2x*y = x", "y' = y/x", "y' = y/x, y(-1) = 2", "y'' + 100y = 0", "y'' - 100y = 0, y(0) = 1, y'(0) = -10",
    "y'' + 3y' + 2y = 0", "y'' - 4y' + 4y = 0", "y'' + 2y' + 5y = 0", "y'' + 4y = 0", "y'' - 2y = 0", "2y'' + y' - y = 0", "y'' + 2y' + 3y = 0",
    "y'' - 3y' + 2y = e^x", "y'' + y = sin(x)", "y'' + y = x^2", "y'' + 3y' + 2y = 0, y(0) = 1, y'(0) = 0", "y'' - y = x*e^x",
    "y'' + 4y = cos(2x)", "y'' - 2y' + y = e^x", "y'' + y' = x", "y'' + 4y = 8, y(0) = 0, y'(0) = 2", "y'' + 2y' + 2y = e^(-x)*sin(x)",
    // [EN] audyt 2027-01 (v1.10.01): liczby zespolone — rozpisane mnożenia, kąty przez arctg, zaokrąglenia
    '(1+2i)/(3-i)', '1/(2i)', '(1+i)^10', '(1+2i)^3', '(2+i)^5', 'Re(1/(1+i))', 'Im((2+i)^2)', '1/i + i^3', 'e^i', 'e^(1+i)', '2*(cos(pi/3)+i*sin(pi/3))',
    'postać trygonometryczna 3+4i', 'postać trygonometryczna -3-4i', 'arg(-3+4i)', 'pierwiastki 4 stopnia z 1+i', '(1+i)^2*(1-i)/(2+i)', '((1+i)/(1-i))^10', 'rozwiąż w C: z^2 + 2z + 5 = 0',
    // macierze: podwyznaczniki, sumy Sarrusa, dopełnienia, mnożenia w potędze, liczby po wyznaczniku
    'det([[2,1,3],[1,1,4],[3,2,6]])', 'det([[-1,2,-3],[4,-5,6],[7,8,-9]])', 'det([[1,2],[3,4]])+5', '2*det([[1,2],[3,4]])-tr([[1,2],[3,4]])', '[[1,2],[3,4]]^3', '[[1,2],[3,4]]^(-2)', '[[1,1],[0,1]]^6',
    'odwrotna [[2,1,1],[1,3,2],[1,0,0]]',
    'dy/dx = 2xy', 'dy/dx + y = sin(x)', "y'' = x", "y'' = sin(x), y(0) = 1, y'(0) = 2", "y'' + 4y = sin(2x)", "y' = cos(x)", 'd^2y/dx^2 - y = e^x',
    'suma szeregu 1/n^2', 'suma szeregu (-1)^n/n', 'zbieżność szeregu (-1)^n*n/(n^2+1)', 'zbieżność szeregu (n/(n+1))^(n^2)', 'zbieżność szeregu (1-1/n)^(n^2)',
    'zbieżność szeregu sin(1/n)', 'suma szeregu sin(1/n^2)', 'szereg Taylora 1/(1+x^2)', 'szereg Maclaurina arctan(x)', 'szereg Taylora sin(x^2)', 'rozwiń sin(x) w szereg Taylora',
    'zbieżność szeregu arctg(3/(n^2+1))',
    // algebra na natywnym modelu (v1.10.03): zadania ze zdjęcia, grupowanie przy a ≠ 1, potęgi o różnych podstawach, skracanie funkcji
    'rozwiąż 3x - 2y = 12; x + 4y = -10', 'rozwiąż 3x + 2y = 7; 5x - 3y = 1', 'rozwiąż 2x^2 - 7x + 3 = 0', 'rozwiąż 6x^2 + x - 2 = 0', 'rozwiąż 3x^2 + 10x + 3 = 0', 'rozwiąż 4x^2 - 4x - 3 = 0', 'rozwiąż 6x^2 - 13x + 6 = 0', 'rozwiąż x^2 - x/2 - 3 = 0',
    'rozwiąż 3^(2x-1) = 27^(x-2)', 'rozwiąż 4^(x+1) = 8^(x-1)', 'rozwiąż 9^x = 1/27', 'uprość 1/(√3 - 1)', 'uprość 2/(√5 + √2)', 'uprość 3/√6', 'uprość sin(2x)/cos(x)', 'uprość sin(2x)/sin(x)', 'uprość (1 - cos(x)^2)/sin(x)', 'uprość (1 - sin(x)^2)/cos(x)',
    'rozwiąż z^2 + 2z + 5 = 0', 'rozwiąż -2x + 3 > 7', 'rozwiąż -x/2 + 1 <= 4', 'rozwiąż 5x - 7 = 2x + 8',
    // recenzja PR #55
    'uprość 3/(-2√5)', 'uprość 1/(-2√5)', 'uprość 1/(-√3)', 'uprość 2/(3-√5)', 'uprość √2/(-√5)', 'uprość (1+√2)/(-3√7)', 'uprość 1/(√2-1)+1/(√2+1)', 'uprość √12+√27', 'rozwiąż 2^(2x) - 5*2^x + 4 = 0', 'rozwiąż (x-1)(x^2+1)=0',
    'rozwiąż x^3+x=0', 'rozwiąż x^4+x^2-6=0', 'rozwiąż (x^2+1)(x^2-4)=0', 'rozwiąż x^4-5x^2+4=0', 'rozwiąż |x-2|>3; x>0', 'rozwiąż |2x+1|>=3; x>0', 'rozwiąż |x-2|=3; x>0', 'rozwiąż x^2-5x<-6; x>0', 'rozwiąż (x-1)/(x+2)>1; x<5', 'rozwiąż 2x>6; x<10',
    'rozwiąż |x-2|<3', 'rozwiąż |2x+1|<=5', 'rozwiąż x+y+z=1; x+y+z=2; x-y=0', 'rozwiąż x+y+z=6; x-y+z=2; 2x+y-z=1', 'rozwiąż x_1 + x_2 = 5; x_1 - x_2 = 1', 'rozwiąż x + x_1 = 5; x - x_1 = 1', 'rozwiąż 2x^2-5x+1=0', 'rozwiąż x^2-3x+1=0', 'rozwiąż x^2/2-3x/2+1=0', 'rozwiąż x^2/2-3x+1=0',
    'rozwiąż x^2/2-3x/2-1/8=0', 'rozwiąż x+y=3; x-y=1; 2x+y=9', 'rozwiąż x_1^2+1=0', 'rozwiąż i^2+1=0', 'rozwiąż -2x_1+3>7', 'rozwiąż 2^x=7', 'rozwiąż e^x=-2', 'rozwiąż |x|=0', 'rozwiąż |x|<-1', 'rozwiąż √x=-1',
    'rozwiąż 2x+2y=10; 3x-5y=2', 'rozwiąż x/2+y=3; x-2y=1', 'rozwiąż x^2+y=5; x+y=3', 'rozwiąż √(x+3)=x-3', 'rozwiąż √(2x+1)=3', 'rozwiąż (x+1)/(x-2)>=0', 'rozwiąż x+1=x+1', 'rozwiąż x+3=5', 'rozwiąż 2x=6; x=3', 'rozwiąż x+y=2; 2x+2y=4',
    'rozwiąż x_1+2=5', 'rozwiąż 2x_1^2-7x_1+3=0', 'rozwiąż x_1^2-5x_1+6=0', 'rozwiąż 2^(x+1)=8', 'rozwiąż log_2(x+1)=3', 'rozwiąż log_3(x)=log_3(2x-5)', 'rozwiąż x^4-13x^2+36=0', 'rozwiąż x^4-7x^2+10=0', 'rozwiąż x^4+5x^2+6=0', 'rozwiąż 2sin(x)^2-sin(x)-1=0',
    'rozwiąż x_1+x_2+x_3=6; x_1-x_2=0; 2x_1+x_3=5', 'rozwiąż 3x=6; 2y=8', 'rozwiąż x=2; x+y=5',
    // recenzja PR #53
    'ln(-1)+i', '(-1)^i', '-z^2 + 2z - 5 = 0 w C', 'x^2/4+1=0 w C', 'arg(2+2i)', 'arg(3-3i)', 'arg(1+i/2)', 'conj(e^i)', '|1+e^i|', '(1+i)/(cos(pi/5)+i*sin(pi/5))', '(e^i)^2', 'e^i * e^(i*pi/3)', '(1+i)^8', 'suma szeregu (1-n)/(n^3+1)', 'suma szeregu (-1-1)/n^2', 'suma szeregu (1-2/n)^(n^2)', 'suma szeregu (-1)^n*(1-2/n)/n^2', 'suma szeregu (n-7)^2/n^4', 'suma szeregu Σ(n=600..∞) 1/n^5', 'szereg Taylora x^3 w 100', 'szereg Taylora 1000000*x^2+x', 'szereg Taylora e^(20x) do rzędu 1', 'szereg Taylora sin(x^2) do rzędu 1', 'szereg Taylora e^(x^6)', 'szereg Taylora sqrt(x^4)', 'szereg Taylora sin(u^2)', "y'' + y = e^x + e^(2x) + e^(3x) + e^(4x) + e^(5x) + e^(6x) + sin(x)", '[[1,2],[3,4]]^3', '2dy/dx = x', '(dy/dx) = 2x'];
const queries = [...new Set(require(path.join(root, 'test', 'limits-zestaw.json')).concat(require(path.join(root, 'test', 'limits-zestaw-listopad.json'))).map((/** @type {{input: string}} */ z) => z.input)
    .concat([...html.matchAll(/data-command="([^"]*)"/g)].map(m => decode(m[1])))
    .concat([...defs.matchAll(/command: '((?:[^'\\]|\\.)*)'/g)].map(m => m[1].replace(/\\'/g, "'")))
    .concat(EXTRA)
    .concat(Object.values(FORMULAS).map(f => f.try).filter(Boolean)))]; // przykłady „Spróbuj” z podręcznika

module.exports = queries;
