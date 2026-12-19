"""Skąd wziął się przyrost błędów: porównuje odczyty dwóch modeli na tych samych obrazach (pliki z blend.py --reads).
1) ile błędów zostaje po zrównaniu samego zapisu (kanon: sin = s i n, czcionki, zbędne klamry, \\dag = \\dagger...), 2) rodzaj każdej pomyłki,
3) przyrost wg tego, co jest we wzorze (znaki, których nie było w zbiorze treningowym, kontra wzory bez nich), 4) wg długości i ucieczek odczytu.
Użycie: python -I diagnoza.py etykiety+odczyty-bazy.json odczyty-nowego.json [zbiór...]   (pliki: {zbiór: {"labels": [...], "reads": [...]}})"""
import collections
import json
import subprocess
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
FUNCS = ["arcsin", "arccos", "arctan", "sinh", "cosh", "tanh", "coth", "sin", "cos", "tan", "cot", "log", "exp", "lim", "max", "min", "ln"]
FONTS = {"\\mathrm", "\\text", "\\rm", "\\bf", "\\cal", "\\it", "\\sf", "\\tt", "\\mathbf", "\\mathcal", "\\mathbb", "\\mathfrak", "\\mathsf", "\\mathit", "\\mathscr", "\\boldmath", "\\boldsymbol",
         "\\pmb", "\\scriptsize", "\\textstyle", "\\scriptstyle", "\\nonumber", "\\operatorname", "\\operatorname*", "\\textrm", "\\hbox", "\\mbox", "\\biggl", "\\biggr", "\\Bigl", "\\Bigr", "\\bigl", "\\bigr"}
ALIAS = {"\\mid": "|", "\\ast": "*", "*": "\\cdot", "\\widehat": "\\hat", "\\widetilde": "\\tilde", "\\bar": "\\overline", "\\dagger": "\\dag", "\\ne": "\\neq", "\\dots": "\\cdots", "\\ldots": "\\cdots",
         "\\rightarrow": "\\to", "\\rarr": "\\to", "\\infin": "\\infty", "\\lbrack": "[", "\\rbrack": "]", "\\parallel": "\\|", "\\geqslant": "\\geq", "\\leqslant": "\\leq"}
ONE = {"\\sqrt", "\\hat", "\\tilde", "\\overline", "\\underline", "\\vec", "\\dot", "\\ddot", "^", "_"}
UNITS = {"cm", "mm", "dm", "km", "kg", "mg", "ml", "min", "kw"}


def tokenize(strs):
    """Ta sama tokenizacja co miara CER (score.mjs)."""
    r = subprocess.run(["node", str(HERE / "tok.mjs")], input=json.dumps(strs), capture_output=True, text=True, check=True)
    return json.loads(r.stdout)


def canon(t):
    """Tokeny -> jeden zapis tej samej matematyki."""
    t = [ALIAS.get(x, x) for x in t if x not in FONTS]
    t = [ALIAS.get(x, x) for x in t]
    out, i = [], 0
    while i < len(t):
        f = next((f for f in FUNCS if t[i:i + len(f)] == list(f)), None)
        out.append("\\" + f if f else t[i])
        i += len(f) if f else 1
    # klamry, które nic nie grupują dla wykładnika, indeksu, ułamka ani pierwiastka, znikają
    keep, stack, args = [True] * len(out), [], {}  # args: po tylu kolejnych grupach klamra jest argumentem
    need = 0
    for i, x in enumerate(out):
        if x == "{":
            stack.append((i, need > 0, max(need - 1, 0)))
            need = 0
        elif x == "}":
            if not stack:
                continue
            j, used, rest = stack.pop()
            if not used and not (i - j > 2 and out[i + 1:i + 2] in (["^"], ["_"])):  # {a+b}^{2}: klamra niesie znaczenie
                keep[i] = keep[j] = False
            need = rest
        else:
            need = 2 if x == "\\frac" else 1 if x in ONE else 0
    return [x for x, k in zip(out, keep) if k]


def align(a, b):
    n, m = len(a), len(b)
    d = [[i + j if not i or not j else 0 for j in range(m + 1)] for i in range(n + 1)]
    for i in range(1, n + 1):
        for j in range(1, m + 1):
            d[i][j] = min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] != b[j - 1]))
    out, i, j = [], n, m
    while i or j:
        if i and j and d[i][j] == d[i - 1][j - 1] + (a[i - 1] != b[j - 1]):
            if a[i - 1] != b[j - 1]:
                out.append((i - 1, a[i - 1], b[j - 1]))
            i, j = i - 1, j - 1
        elif i and d[i][j] == d[i - 1][j] + 1:
            out.append((i - 1, a[i - 1], None))
            i -= 1
        else:
            out.append((i, None, b[j - 1]))
            j -= 1
    return out


def units(t):
    """Pozycje jednostek i słów: cm, kg... po liczbie, m/g/s/h/t/l po liczbie na końcu albo przed = ) / ^{2,3}, ciągi >= 3 liter."""
    s, i = set(), 0
    while i < len(t):
        j = i
        while j < len(t) and len(t[j]) == 1 and t[j].isalpha():
            j += 1
        w = "".join(t[i:j])
        after_num = i > 0 and (t[i - 1].isdigit() or t[i - 1] == "(")
        tail = j >= len(t) or t[j] in ("=", ")", "/", ".", ",") or (t[j] == "^" and t[j + 2:j + 3] in (["2"], ["3"]))
        if w and (w.lower() in UNITS or len(w) >= 3 or (after_num and tail and w in ("m", "g", "s", "h", "l", "t", "L"))):
            s |= set(range(i, j))
        i = max(j, i + 1)
    return s


def kind(e, u):
    i, r, h = e
    p = {r, h} - {None}
    if r is not None and i in u:
        return "jednostki i tekst"
    if p & {".", ","}:
        return "kropka/przecinek"
    if p & {"\\cdot", ":"}:
        return "znak mnożenia/dzielenia"
    if r and h and r.lower() == h.lower():
        return "wielkość litery"
    if r and h and r.isdigit():
        return "cyfra -> inny znak"
    if p <= {"{", "}", "^", "_", "\\frac", "\\sqrt", "\\overline", "\\hat", "\\tilde"}:
        return "układ (klamry, ^ _, ułamek, pierwiastek)"
    if r and h:
        return "litera/symbol -> inny znak"
    return "zgubiony znak" if r else "dopisany znak"


def feats(label, t):
    """Czy we wzorze są rzeczy, których zbiór próby 1 nie miał (× ÷ 0 razy, jednostki/tekst ok. 0) albo miał mało (dziesiętne)."""
    f = []
    if "\\times" in label or "\\div" in label or "×" in label or "÷" in label:
        f.append("x/÷")
    if units(t) or "\\mathrm" in label or "\\text" in label:
        f.append("jednostki/tekst")
    if any(t[i] in ".," and t[i - 1].isdigit() and t[i + 1].isdigit() for i in range(1, len(t) - 1)):
        f.append("dziesiętne")
    if any(x in t for x in ("\\sin", "\\cos", "\\tan", "\\ln", "\\log", "\\exp", "\\lim")):
        f.append("funkcje")
    return f or ["żadne z nich"]


def main():
    base, new = (json.loads(Path(p).read_text()) for p in sys.argv[1:3])
    for name in sys.argv[3:] or base:
        lab = base[name]["labels"]
        raw = [tokenize(x) for x in (lab, base[name]["reads"], new[name]["reads"])]
        L, B, N = ([canon(t) for t in x] for x in raw)
        n0 = sum(map(len, raw[0]))
        eb0, en0 = (sum(len(align(l, x)) for l, x in zip(raw[0], r)) for r in raw[1:])
        n1 = sum(map(len, L))
        AB, AN = ([align(l, x) for l, x in zip(L, r)] for r in (B, N))
        eb, en = sum(map(len, AB)), sum(map(len, AN))
        g0, g1 = en0 - eb0, en - eb
        print(f"\n## {name}\nmiara: baza {eb0} błędów ({100 * eb0 / n0:.1f}%) -> nowy {en0} ({100 * en0 / n0:.1f}%), przyrost {g0}")
        print(f"po zrównaniu zapisu: baza {eb} ({100 * eb / n1:.1f}%) -> nowy {en} ({100 * en / n1:.1f}%), przyrost {g1} = {100 * g1 / g0:.0f}% przyrostu; sam zapis: {100 * (g0 - g1) / g0:.0f}%")
        cb, cn = collections.Counter(), collections.Counter()
        for l, b, n in zip(L, AB, AN):
            u = units(l)
            cb.update(kind(e, u) for e in b)
            cn.update(kind(e, u) for e in n)
        print("| rodzaj pomyłki | baza | nowy | przyrost | udział w przyroście |\n|---|---|---|---|---|")
        print(f"| sam zapis (ta sama matematyka) | {eb0 - eb} | {en0 - en} | {g0 - g1:+d} | {100 * (g0 - g1) / g0:.0f}% |")
        for k in sorted(cn | cb, key=lambda k: cb[k] - cn[k]):
            print(f"| {k} | {cb[k]} | {cn[k]} | {cn[k] - cb[k]:+d} | {100 * (cn[k] - cb[k]) / g0:.0f}% |")
        print("\n| wzory, w których jest | ile | baza CER | nowy CER | udział w przyroście |\n|---|---|---|---|---|")
        F = [feats(x, t) for x, t in zip(lab, L)]
        for k in ["x/÷", "jednostki/tekst", "dziesiętne", "funkcje", "żadne z nich"]:
            ix = [i for i, f in enumerate(F) if k in f]
            t = sum(len(L[i]) for i in ix)
            if t:
                b, n = sum(len(AB[i]) for i in ix), sum(len(AN[i]) for i in ix)
                print(f"| {k} | {len(ix)} | {100 * b / t:.1f}% | {100 * n / t:.1f}% | {100 * (n - b) / g1:.0f}% |")
        print("\n| długość etykiety (tokeny) | ile | baza CER | nowy CER | udział w przyroście |\n|---|---|---|---|---|")
        for lo, hi in ((1, 8), (9, 16), (17, 25), (26, 999)):
            ix = [i for i, l in enumerate(L) if lo <= len(l) <= hi]
            t = sum(len(L[i]) for i in ix)
            if t:
                b, n = sum(len(AB[i]) for i in ix), sum(len(AN[i]) for i in ix)
                print(f"| {lo}-{hi} | {len(ix)} | {100 * b / t:.1f}% | {100 * n / t:.1f}% | {100 * (n - b) / g1:.0f}% |")
        run = [i for i in range(len(L)) if len(N[i]) > 1.5 * len(L[i]) + 3]
        print(f"ucieczki (odczyt > 1,5x etykiety): nowy {len(run)}, {100 * sum(len(AN[i]) - len(AB[i]) for i in run) / g1:.0f}% przyrostu; "
              f"wzory bez żadnego błędu: baza {sum(not a for a in AB)}, nowy {sum(not a for a in AN)} z {len(L)}; błąd u nowego, a bez błędu u bazy: {sum(bool(n) and not b for b, n in zip(AB, AN))}")


if __name__ == "__main__":
    assert canon("{ \\frac { 1 } { { 2 } } } s i n x".split()) == "\\frac { 1 } { 2 } \\sin x".split()
    assert canon("x ^ { 2 } { \\bf H }".split()) == "x ^ { 2 } H".split()
    main()
