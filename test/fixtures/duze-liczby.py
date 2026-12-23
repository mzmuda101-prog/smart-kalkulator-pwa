#!/usr/bin/env python3
"""Niezależne liczenie do test/e2e/duze-liczby*.spec.js (Fraction = dokładnie, Decimal 80 cyfr = pierwiastki i potęgi ułamkowe).
Uruchom: python3 test/fixtures/duze-liczby.py  → zapisuje duze-liczby.json. Aplikacja nie bierze w tym udziału."""
import json, math, os, sys
from decimal import Decimal, getcontext
from fractions import Fraction as F

getcontext().prec = 80
sys.set_int_max_str_digits(0)
D = Decimal
P19 = "8765432109876543211"
CASES = [  # zapis w polu, wartość, dalszy ciąg z klawiszy
    ("250!", F(math.factorial(250)), "÷2"), ("170!", F(math.factorial(170)), "×3"), ("200!", F(math.factorial(200)), "+1"),
    ("2^1000", F(2**1000), "÷2"), ("2+2^1000", F(2 + 2**1000), "×3"), ("10^250", F(10**250), "÷7"), ("7^300", F(7**300), "−1"),
    ("-2^1000", F(-2**1000), "+5"), ("9^8192", F(9**8192), "÷2"), ("2^100", F(2**100), "÷2"), ("30!", F(math.factorial(30)), "×3"),
    ("*".join([P19] * 11), F(int(P19)**11), "÷2"),
    ("123456789012345678", F(123456789012345678), "÷2"), ("123456789012345678*1,5", F(123456789012345678) * F(3, 2), "+1"),
    ("0,5+123456789012345678", F(123456789012345678) + F(1, 2), "×2"), ("123456789012345679/2", F(123456789012345679, 2), "×2"),
    ("123456789*987654321+0,5", F(123456789 * 987654321) + F(1, 2), "÷2"), ("2^60+0,5", F(2**60) + F(1, 2), "−1"),
    ("1234567890123,456789+1", F(1234567890124456789, 10**6), "+1"), ("10^20/3", F(10**20, 3), "×3"),
    ("123456789012345678+10%", F(123456789012345678) * F(11, 10), "÷2"), ("10^20+1-10^20", F(1), "+1"),
    ("sqrt(2)+123456789012345678", D(2).sqrt() + D(123456789012345678), "÷2"), ("sqrt(2)*10^22", D(2).sqrt() * D(10)**22, "×3"),
    ("2^1000,5", D(2)**1000 * D(2).sqrt(), "÷2"), ("sqrt(2)*10^10", D(2).sqrt() * D(10)**10, None),
    ("12+30", F(42), "÷5"), ("0,1+0,2", F(3, 10), "×3"), ("10/4", F(5, 2), "+1"), ("(120+80)*15%", F(30), "÷2"),
    ("7*8-3", F(53), "×2"), ("1500000/8", F(187500), "+1"), ("99999999*99999999", F(99999999**2), "−1"),
]

def dec(x):
    """20 cyfr znaczących w zapisie naukowym + dokładna wartość do 6 miejsc po przecinku i czy to już wszystko"""
    f = F(x)
    q = round(abs(f) * 10**6 + 0)  # Fraction.round: do parzystej — remis poza zakresem przypadków
    s = str(q).rjust(7, "0")
    txt = ("-" if f < 0 else "") + s[:-6] + ("," + s[-6:].rstrip("0") if s[-6:].strip("0") else "")
    return {"dec6": txt, "exact": isinstance(x, F) and abs(f) * 10**6 == q}

def nxt(x, op):
    a, n = op[0], int(op[1:])
    n = n if isinstance(x, D) else F(n)
    return x + n if a == "+" else x - n if a == "−" else x * n if a == "×" else x / n

out = [{"expr": e, "want": dec(v), "op": op, "next": dec(nxt(v, op)) if op else None} for e, v, op in CASES]
with open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "duze-liczby.json"), "w") as fh:
    json.dump(out, fh, ensure_ascii=False, indent=0)
print(len(out), "przypadków")
