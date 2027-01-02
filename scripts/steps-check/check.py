"""Bramka „każde = jest prawdą” (narzędzie deweloperskie, nie część apki), część 2 z 2.

Czyta steps.json z dump.js (kawałki LaTeX kroków, dokładnie to, co rysuje ekran) i sprawdza SymPy,
czy sąsiednie kawałki są sobie równe. Niezależnie od silnika apki: inny parser (LaTeX → SymPy), inna matematyka.

- „=”: tożsamość. W granicach — w punktach blisko celu (przy x → −∞ liczby ujemne), w pochodnych i całkach —
  w punktach próbnych; całka nieoznaczona — przez pochodną (stała C nie przeszkadza).
- W równaniach x jest niewiadomą, więc sprawdzamy tylko rachunki na samych liczbach (Δ = 25 − 24 = 1, sprawdzenie).
- „→”: granica liczona przez SymPy. „≈”: liczbowo, 4 cyfry.
- Kawałki z literami pomocniczymi (u, v, A, B, aₙ, F, Δ, x₁) to definicje — pomijamy je.

LaTeX czyta parse_latex(backend='lark'): gramatyka, bez wykonywania kodu (parse_expr nie jest używany).
Uruchom: npm run check:steps   (kod wyjścia 1 = jest fałszywa równość)
"""
import json
import re
import sys
import warnings
from pathlib import Path

from sympy import (Abs, Derivative, E, Expr, I, Integral, Limit, Matrix, S, Symbol, arg as sym_arg, conjugate, im as sym_im, re as sym_re, solveset, diff, limit, nsimplify, oo, pi, sympify, zoo, nan)
from sympy.parsing.latex import parse_latex
from sympy import Function, simplify, sign
from sympy.core.function import AppliedUndef
from sympy.solvers.ode import checkodesol
from sympy import Eq

warnings.filterwarnings("ignore")
HERE = Path(__file__).resolve().parent
REL = ("=", r"\approx ", r"\to ", "<", ">")
OK_SYMS = {"C"}
PARAM_A = [False]
COMPLEX_MODE = [False]
UNKNOWNS = [set()]  # niewiadome z odpowiedzi równania/układu (x, y) — mogą stać w krokach  # „a” jako parametr tylko w pochodnej a · t² (we wzorze ∫ 1/(x² + a²) to litera ze wzoru)
# znaczniki: lark czyta \alpha jako jeden symbol (zwykłe wieloliterowe nazwy czyta jako iloczyn liter)
MARKS = ["alpha", "beta", "gamma", "zeta", "eta", "theta", "kappa", "lambda", "mu", "nu", "xi", "rho", "sigma", "tau", "chi", "psi"]


class Skip(Exception):
    """kawałek, którego nie sprawdzamy (słowa, litery pomocnicze, nieznany zapis)"""


def strip_html_data(t: str) -> str:
    # \htmlData{formula=f}{X} → X (kolor wzoru)
    # \htmlData{pair=a}{X} → X bez klamer („A{}-B” to odejmowanie, nie grupa)
    while (i := t.find(r"\htmlData{")) >= 0:
        bare = t.startswith(r"\htmlData{pair", i)
        j = t.index("}", i) + 1
        depth, k = 0, j
        for k in range(j, len(t)):
            depth += t[k] == "{"
            depth -= t[k] == "}"
            if depth == 0:
                break
        t = t[:i] + ("" if bare else "{") + (t[j + 1:k].replace("{}", "", 1) if bare else t[j + 1:k]) + ("" if bare else "}") + t[k + 1:]
    return t


def group_before(t: str, end: int) -> int:
    """początek grupy kończącej się na t[end-1]: (…), {…} albo jeden znak"""
    close = t[end - 1]
    pair = {")": "(", "}": "{", "]": "["}.get(close)
    if not pair:
        return end - 1
    depth = 0
    for k in range(end - 1, -1, -1):
        depth += t[k] == close
        depth -= t[k] == pair
        if depth == 0:
            return k
    raise Skip("nawias")


def lim_head(t: str):
    """\\lim_{x\\to 0^{+}}reszta → (x, '0', '+', reszta); None, gdy to nie granica"""
    if not t.startswith(r"\lim_{"):
        return None
    depth = 0
    for k in range(len(r"\lim_"), len(t)):
        depth += t[k] == "{"
        depth -= t[k] == "}"
        if depth == 0:
            break
    m = re.fullmatch(r"([a-z])\\to (.*)", t[len(r"\lim_{"):k].strip())
    if not m:
        raise Skip("granica")
    to, side = m.group(2).strip(), "+-"
    if to.endswith("^{+}"):
        side, to = "+", to[:-4].strip()
    elif to.endswith("^{-}"):
        side, to = "-", to[:-4].strip()
    return Symbol(m.group(1)), to, side, t[k + 1:]


def times_after_group(t: str) -> str:
    """„}(” to iloczyn (√n(…), n^{3}(…), \\frac{a}{b}(…)), chyba że to indeks: log_{2}(…)"""
    out, k = t, 0
    while (i := out.find("}(", k)) >= 0:
        s = group_before(out, i + 1)
        k = i + 2
        if s > 0 and out[s - 1] == "_":
            continue
        out = out[:i + 1] + r"\cdot " + out[i + 1:]
    return out


def parse_pmatrix(body: str, var: Symbol) -> Matrix:
    rows = []
    for raw_row in body.split(r"\\"):
        raw_row = raw_row.strip()
        if not raw_row:
            continue
        cells = [to_expr(c.strip(), var, {}) for c in raw_row.split("&")]
        rows.append(cells)
    if not rows:
        raise Skip("pusta macierz")
    return Matrix(rows)


def eval_matrix_tokens(t: str, mats: dict, var: Symbol):
    """Prosty, bezpieczny parser wyrażeń macierzowych z tokenami __MAT0__, +, -, \\cdot, ^{T}, ^{n}."""
    s = t.replace(r"\left", "").replace(r"\right", "").strip()
    pos = [0]

    def skip_ws():
        while pos[0] < len(s) and s[pos[0]].isspace():
            pos[0] += 1

    def peek_str(lit: str) -> bool:
        skip_ws()
        return s.startswith(lit, pos[0])

    def parse_sum():
        left = parse_prod()
        while True:
            skip_ws()
            if pos[0] < len(s) and s[pos[0]] in "+-":
                op = s[pos[0]]
                pos[0] += 1
                right = parse_prod()
                if not (isinstance(left, Matrix) and isinstance(right, Matrix)):
                    raise Skip("macierz+skalar")
                left = left + right if op == "+" else left - right
            else:
                break
        return left

    def parse_prod():
        left = parse_unary()
        while True:
            skip_ws()
            if peek_str(r"\cdot"):
                pos[0] += len(r"\cdot")
                right = parse_unary()
                left = left * right
            else:
                break
        return left

    def parse_unary():
        skip_ws()
        if pos[0] < len(s) and s[pos[0]] == "-":
            pos[0] += 1
            return -parse_unary()
        if pos[0] < len(s) and s[pos[0]] == "+":
            pos[0] += 1
            return parse_unary()
        return parse_postfix()

    def parse_postfix():
        val = parse_atom()
        while True:
            skip_ws()
            if pos[0] < len(s) and s[pos[0]] == "^":
                pos[0] += 1
                skip_ws()
                if pos[0] < len(s) and s[pos[0]] == "{":
                    depth, k = 0, pos[0]
                    for k in range(pos[0], len(s)):
                        depth += s[k] == "{"
                        depth -= s[k] == "}"
                        if depth == 0:
                            break
                    exp_s = s[pos[0] + 1:k].strip()
                    pos[0] = k + 1
                else:
                    m_e = re.match(r"(-?\d+|T)", s[pos[0]:])
                    if not m_e:
                        raise Skip("wykładnik macierzy")
                    exp_s = m_e.group(1)
                    pos[0] += len(exp_s)
                if exp_s == "T":
                    if not isinstance(val, Matrix):
                        raise Skip("transpozycja skalara")
                    val = val.T
                else:
                    try:
                        n_exp = int(exp_s)
                    except ValueError as err:
                        raise Skip("wykładnik macierzy") from err
                    if isinstance(val, Matrix):
                        val = val.inv() if n_exp == -1 else (val.inv() ** (-n_exp) if n_exp < 0 else val ** n_exp)
                    else:
                        val = val ** n_exp
            else:
                break
        return val

    def parse_atom():
        skip_ws()
        m_mat = re.match(r"__MAT(\d+)__", s[pos[0]:])
        if m_mat:
            pos[0] += len(m_mat.group(0))
            return mats[int(m_mat.group(1))]
        if pos[0] < len(s) and s[pos[0]] == "(":
            depth, k = 0, pos[0]
            for k in range(pos[0], len(s)):
                depth += s[k] == "("
                depth -= s[k] == ")"
                if depth == 0:
                    break
            if depth != 0:
                raise Skip("nawias macierzy")
            inner = s[pos[0] + 1:k]
            pos[0] = k + 1
            if "__MAT" in inner:
                return eval_matrix_tokens(inner, mats, var)
            return to_expr(inner, var, {})
        # Skalar (liczba lub ułamek \frac{a}{b}) stojący przed \cdot __MAT...__
        m_frac = re.match(r"\\frac\{([^{}]+)\}\{([^{}]+)\}", s[pos[0]:])
        if m_frac:
            pos[0] += len(m_frac.group(0))
            return to_expr(m_frac.group(0), var, {})
        m_num = re.match(r"\d+(?:\.\d+)?", s[pos[0]:])
        if m_num:
            pos[0] += len(m_num.group(0))
            return to_expr(m_num.group(0), var, {})
        raise Skip("token macierzy")

    out = parse_sum()
    skip_ws()
    if pos[0] != len(s):
        raise Skip("ogon macierzy")
    return out


def to_expr(tex: str, var: Symbol, extra: dict) -> Expr:
    t = strip_html_data(tex).strip()
    t = re.sub(r"\\checkmark|\\ \\checkmark", "", t).rstrip(",").strip()
    if t.endswith("{:}"):
        t = t[:-3]
    if r"\begin{array}" in t:
        raise Skip("macierz rozszerzona")
    if r"\begin{pmatrix}" in t:
        mats = {}
        idx = [0]
        def repl_mat(m):
            k = idx[0]
            idx[0] += 1
            mats[k] = parse_pmatrix(m.group(1), var)
            return f"__MAT{k}__"
        t_mat = re.sub(r"\\begin\{pmatrix\}([\s\S]*?)\\end\{pmatrix\}", repl_mat, t)
        # Skalarne operatory na macierzach: \det, \operatorname{tr}, \operatorname{rząd}
        for pat, fn in (
            (r"\\det\s*(?:\\left\()?\s*__MAT(\d+)__\s*(?:\\right\))?", lambda M: M.det()),
            (r"\\operatorname\{tr\}\s*(?:\\left\()?\s*__MAT(\d+)__\s*(?:\\right\))?", lambda M: M.trace()),
            (r"\\operatorname\{rząd\}\s*(?:\\left\()?\s*__MAT(\d+)__\s*(?:\\right\))?", lambda M: S(M.rank())),
        ):
            while m_op := re.search(pat, t_mat):
                key = MARKS[len(extra)]
                extra[key] = fn(mats[int(m_op.group(1))])
                t_mat = t_mat[:m_op.start()] + " \\" + key + " " + t_mat[m_op.end():]
        if "__MAT" in t_mat:
            return eval_matrix_tokens(t_mat, mats, var)
        t = t_mat
    t = re.sub(r"\\begin\{vmatrix\}(.+?)&(.+?)\\\\(.+?)&(.+?)\\end\{vmatrix\}", r"((\1)\\cdot (\4)-(\3)\\cdot (\2))", t)  # wyznacznik 2×2
    t = t.replace("{:}", r"\div ")  # „:” w środku to dzielenie (3/5 : 9/10)
    if not t or r"\text" in t:
        raise Skip("słowa")
    if re.search(r"(?<![a-zA-Z\\])f\s*(?:\^\{[^}]*\})?\s*(?:\\left)?\(", t) and str(var) != "f":
        raise Skip("f(a)")  # wartość funkcji (też f′(a), f⁽⁴⁾(a)) w punkcie, nie iloczyn f·(…): f(0) czytane jako f·0 = 0 dawało fałsz
    if re.search(r"(?<![a-zA-Z\\])g\s*(?:\^\{[^}]*\})?\s*\\left\((?:0|u)\\right\)", t):
        raise Skip("f(a)")  # g(0), g′(0), g(u): funkcja pomocnicza w Taylorze (podstawienie u = x²)
    def periodic(m):  # 0{,}1(6) → (16 − 1)/90: ułamek okresowy (okres w nawiasie to nie mnożenie)
        i, a, p = m.group(1), m.group(2), m.group(3)
        return "(%d/%d)" % (int(i + a + p) - int(i + a), 10 ** (len(a) + len(p)) - 10 ** len(a))
    t = re.sub(r"(\d+)\{,\}(\d*)\((\d+)\)", periodic, t)
    t = (t.replace(r"\left", "").replace(r"\right", "").replace("{,}", ".").replace(r"\,", " ").replace(r"\:", " ")
         .replace(r"\operatorname{tg}", r"\tan").replace(r"\operatorname{ctg}", r"\cot")
         .replace(r"\operatorname{arctg}", r"\arctan").replace(r"\operatorname{tgh}", r"\tanh").replace(r"\tg", r"\tan").replace(r"\ctg", r"\cot").replace(r"\arctg", r"\arctan"))
    t = re.sub(r"\\pi(?![a-z])", r" \\omega ", t)
    # Funkcje zespolone: \operatorname{Re}(...), \operatorname{Im}(...), \operatorname{arg}(...), \overline{...}
    if COMPLEX_MODE[0]:
        for cmd, fn in ((r"\operatorname{Re}(", sym_re), (r"\operatorname{Im}(", sym_im), (r"\operatorname{arg}(", sym_arg)):
            while (ci := t.find(cmd)) >= 0:
                depth, ck = 0, ci + len(cmd) - 1
                for ck in range(ci + len(cmd) - 1, len(t)):
                    depth += t[ck] == "("
                    depth -= t[ck] == ")"
                    if depth == 0:
                        break
                if depth != 0:
                    raise Skip("nawias")
                inner = t[ci + len(cmd):ck]
                key = MARKS[len(extra)]
                extra[key] = fn(to_expr(inner, var, extra))
                t = t[:ci] + " \\" + key + " " + t[ck + 1:]
        while (ci := t.find(r"\overline{")) >= 0:
            depth, ck = 0, ci + len(r"\overline")
            for ck in range(ci + len(r"\overline"), len(t)):
                depth += t[ck] == "{"
                depth -= t[ck] == "}"
                if depth == 0:
                    break
            if depth != 0:
                raise Skip("nawias")
            inner = t[ci + len(r"\overline{"):ck]
            key = MARKS[len(extra)]
            extra[key] = conjugate(to_expr(inner, var, extra))
            t = t[:ci] + " \\" + key + " " + t[ck + 1:]
    # \sin x = sinus jednej litery (tak rysuje ekran): (\sin x)-(\cos x), bo lark czyta \sin(x)-\cos(x) dwojako
    t = re.sub(r"\\(sinh|cosh|tanh|sin|cos|tan|cot|arctan|ln)\s*([a-zA-Z])(?![a-zA-Z{(^_])", r"(\\\1 \2)", t)
    # \cos^{3} x = (cos x)³ — bez nawiasu lark brał resztę („x-3\cos x”) za argument
    t = re.sub(r"\\(sinh|cosh|tanh|sin|cos|tan|cot|arctan|ln)\^\{(\d+)\}\s*([a-zA-Z])(?![a-zA-Z{(^_])", r"((\\\1 \3)^{\2})", t)
    t = re.sub(r"\\log(?!_)", r"\\log_{10}", t)  # w polskiej szkole „log” bez podstawy to log₁₀ (SymPy: ln)
    if t.startswith("[") and t.endswith("]"):
        raise Skip("symbol [ ]")  # [0/0], [∞/∞]: znacznik, nie wartość
    # nawias kwadratowy jak okrągły; iloczyn nawiasów jawnie (lark nie czyta „)(”, „}(”)
    t = re.sub(r"\\sqrt\[(\d)\]", r"\\sqrt§\1¤", t)  # stopień pierwiastka zostaje w [ ]
    t = t.replace("[", "(").replace("]", ")").replace("§", "[").replace("¤", "]")
    t = re.sub(r"\)\s*\(", r")\\cdot (", t)
    t = times_after_group(t)
    t = re.sub(r"(\\sqrt\{[^{}]*\})(?=[a-zA-Z])", r"\1\\cdot ", t)  # √2x z ekranu = √2·x (lark nie czyta \sqrt{2}x)
    # x(…) to iloczyn zmiennej i nawiasu (kroki: „wyłączamy x przed nawias”), nie funkcja x — lark czytał to jako x(…)
    t = re.sub(r"(?<![a-zA-Z\\])" + re.escape(str(var)) + r"\s*(?=\\left\(|\()", str(var) + r"\\cdot ", t)
    # pochodne z primem: (G)′ → znacznik, G liczone osobno
    while (i := t.find(r"^{\prime}")) >= 0:
        s = group_before(t, i)
        base = t[s:i]
        if re.fullmatch(r"[a-zA-Z]", base) and base != str(var):
            raise Skip("u′, f′")
        inner = base[1:-1] if base[0] in "({" else base
        g = to_expr(inner, var, extra)
        key = MARKS[len(extra)]
        extra[key] = diff(g, var)
        t = t[:s] + " \\" + key + " " + t[i + len(r"^{\prime}"):]
    # granica: reszta kawałka to jej treść
    head = lim_head(t)
    if head:
        v, to, side, rest = head
        at = oo if to == r"\infty" else -oo if to == r"-\infty" else to_expr(to, var, extra)
        return Limit(to_expr(rest, v, extra), v, at, dir=side)
    try:
        e = parse_latex(t, backend="lark")
    except Exception as err:  # noqa: BLE001 — nieznany zapis = pomijamy, liczymy w raporcie
        raise Skip("parser: " + type(err).__name__) from err
    if not isinstance(e, Expr) and hasattr(e, "children"):  # Tree('_ambig'): kilka odczytów — muszą być tym samym
        opts = [c for c in e.children if isinstance(c, Expr)]
        # ekran rysuje: x(x − 3) = iloczyn (nie funkcja x), \\sin x = sin tylko jednego znaku (dłuższy argument ma nawias)
        def score(o):
            undef = sum(1 for f in o.atoms(Function) if isinstance(f, AppliedUndef))
            return 1000 * undef + sum(len(str(f.args)) for f in o.atoms(Function))
        if opts:  # odczyt, który gubi litery (np. „0”), odpada
            most = max(sum(o.count(x) for x in o.free_symbols) for o in opts)
            opts = [o for o in opts if sum(o.count(x) for x in o.free_symbols) == most]
            best = min(score(o) for o in opts)
            top = [o for o in opts if score(o) == best]
            try:
                if all(o == top[0] or (o - top[0]).expand() == 0 for o in top[1:]):
                    e = top[0]
            except (TypeError, ValueError):
                pass
    if not isinstance(e, Expr):
        raise Skip("niejednoznaczne")
    if not COMPLEX_MODE[0]:
        e = real_odd_roots(e)
    subs_map = {Symbol("e"): E, Symbol("omega"): pi}
    if COMPLEX_MODE[0]:
        subs_map[Symbol("i")] = I
    e = e.subs(subs_map)
    e = e.subs({Symbol(k): v for k, v in extra.items()})
    e = nsimplify(e, rational=True) if any(f.is_Float for f in e.atoms()) else e  # 2.5 → 5/2 (na wyrażeniu, nie na tekście)
    foreign = {s.name for s in e.free_symbols} - {str(var)} - OK_SYMS - ({"a"} if PARAM_A[0] else set()) - UNKNOWNS[0]
    if foreign:
        raise Skip("litery: " + ",".join(sorted(foreign)))
    return e


def real_odd_roots(e: Expr) -> Expr:
    """pierwiastek nieparzystego stopnia jak w apce i na kartce: ∛(−8) = −2 (SymPy bierze zespolony pierwiastek główny,
    wtedy ∛(P²) ≠ (∛P)² dla P < 0 i x → −∞ wychodzi fałszywie)"""
    return e.replace(lambda x: x.is_Pow and x.exp.is_Rational and not x.exp.is_Integer and x.exp.q % 2 == 1,
                     lambda x: sign(x.base) ** x.exp.p * Abs(x.base) ** x.exp)


def value(e: Expr, var: Symbol) -> Expr:
    """granice i całki oznaczone policzone; całka nieoznaczona → pochodna porównywana osobno"""
    if e.has(Limit):
        e = e.replace(lambda x: isinstance(x, Limit), lambda x: x.doit())
    return e


def samples(ctx):
    at = ctx.get("at")
    if at == "oo":
        return [7.3, 11.9, 23.1, 41.7, 97.3]
    if at == "-oo":
        return [-7.3, -11.9, -23.1, -41.7, -97.3]
    if at is not None:
        a, side = at
        d = [0.0013, 0.0031, 0.0071, 0.017]
        return [a + x for x in d] + ([] if side == "+" else [a - x for x in d])
    return [0.37, 0.73, 1.31, 1.93, 2.41, 3.7, -0.61, -1.27]


def num(e: Expr, var: Symbol, x: float):
    v = complex(e.subs({var: x, Symbol("a"): 1.37}).evalf(30))
    return v


def same(a: Expr, b: Expr, var: Symbol, ctx) -> bool | None:
    """True/False; None = nie da się sprawdzić (za mało punktów)"""
    if isinstance(a, Matrix) or isinstance(b, Matrix):
        if not (isinstance(a, Matrix) and isinstance(b, Matrix)) or a.shape != b.shape:
            return False
        return all(simplify(a[i, j] - b[i, j]) == 0 for i in range(a.rows) for j in range(a.cols))
    if a.has(Integral) and not all(i.limits and len(i.limits[0]) == 3 for i in a.atoms(Integral)) or \
       b.has(Integral) and not all(i.limits and len(i.limits[0]) == 3 for i in b.atoms(Integral)):
        a, b = diff(a.doit(), var), diff(b.doit(), var)  # ∫ … dx = F: pochodne muszą się zgadzać
    if not ctx.get("complex"):  # x rzeczywiste: |eˣ| SymPy zapisuje jako e^re(x), a pochodna re(x) wpada w nieskończoną rekurencję
        a, b = (e.subs({sym_re(var): var, sym_im(var): 0}) if e.has(sym_re, sym_im) else e for e in (a, b))
    a, b = value(a.doit(), var), value(b.doit(), var)
    if a.has(oo, -oo, zoo) or b.has(oo, -oo, zoo):
        return a == b
    good = 0
    for x in samples(ctx) if (a.free_symbols | b.free_symbols) else [0.0]:
        try:
            p, q = num(a, var, x), num(b, var, x)
        except (TypeError, ValueError, ZeroDivisionError):
            continue
        if any(z != z or abs(z) > 1e12 for z in (p, q)):
            continue
        if not ctx.get("complex") and (abs(p.imag) > 1e-9 or abs(q.imag) > 1e-9):
            continue
        good += 1
        if abs(p - q) > 1e-7 * (1 + abs(p)):
            return False
    return True if good >= (1 if not (a.free_symbols | b.free_symbols) else 3) else None


def tends(a: Expr, b: Expr, var: Symbol, ctx) -> bool | None:
    at = ctx.get("at")
    if at is None:
        return None
    target = oo if at == "oo" else -oo if at == "-oo" else at[0]
    side = "+-" if at in ("oo", "-oo") else (at[1] or "+-")
    if side == "+-" and at not in ("oo", "-oo"):
        side = "+"  # granica obustronna = prawostronna, gdy istnieje (krok sprawdza dalszą część)
    try:
        got = limit(value(a, var), var, target, dir=side if at not in ("oo", "-oo") else "-" if at == "oo" else "+")
    except Exception:  # noqa: BLE001
        return None
    b = value(b, var)
    if got in (oo, -oo) or b in (oo, -oo):
        return got == b
    try:
        return abs(complex((got - b).evalf())) < 1e-9
    except TypeError:
        return None


def context(prob) -> tuple[Symbol, dict]:
    first = prob["steps"][0]["lines"][0][0] if prob["steps"][0]["lines"][0] else ""
    ctx = {"title": prob["title"], "complex": prob["title"] in ("Liczby zespolone", "Równanie w ℂ")}
    head = lim_head(strip_html_data(first).replace(r"\left", "").replace(r"\right", ""))
    if head:
        v, to, side, _ = head
        ctx["at"] = "oo" if to == r"\infty" else "-oo" if to == r"-\infty" else (float(to_expr(to, v, {}).evalf()), side.strip("+-") and side if side != "+-" else "")
        return v, ctx
    if prob["title"] in ("Zbieżność szeregu", "Suma szeregu"):  # szeregi: wyraz aₙ ze zmienną n, „→” to n → ∞
        ctx["at"] = "oo"
        return Symbol("n"), ctx
    m = re.search(r"d([a-z])\b", first) or re.match(r"^f\\left\(([a-z])\\right\)", first)
    return Symbol(m.group(1) if m else "x"), ctx


# auto-test: bramka musi złapać fałsz i przepuścić prawdę (python check.py --self-test)
SELF_TEST = [
    {"q": "dobre ODE", "title": "Równanie różniczkowe", "steps": [{"label": "Równanie", "math": "", "lines": [[]]}], "ode": {"v": "x", "order": 1, "eq": ["\\left(p\\right)", "=2y"], "lhs": "y", "rhs": "C\\cdot e^{2x}", "conds": []}},
    {"q": "ZŁE ODE", "title": "Równanie różniczkowe", "steps": [{"label": "Równanie", "math": "", "lines": [[]]}], "ode": {"v": "x", "order": 1, "eq": ["\\left(p\\right)", "=2y"], "lhs": "y", "rhs": "C\\cdot e^{x}", "conds": []}},
    {"q": "dobre", "title": "Pochodna", "steps": [{"label": "Funkcja", "math": "", "lines": [["f\\left(x\\right)", "=x^{3}"]]},
        {"label": "a", "math": "(x³)′ = 3x²", "lines": [["\\left(x^{3}\\right)^{\\prime}", "=3x^{2}"]]}]},
    {"q": "granica", "title": "Granica", "steps": [{"label": "b", "math": "lim sin x/x = 1",
        "lines": [["\\lim_{x\\to 0}\\frac{\\sin x}{x}", "=1"]]}]},
    {"q": "ZŁE pochodna", "title": "Pochodna", "steps": [{"label": "Funkcja", "math": "", "lines": [["f\\left(x\\right)", "=x^{3}"]]},
        {"label": "c", "math": "(x³)′ = 3x³", "lines": [["\\left(x^{3}\\right)^{\\prime}", "=3x^{3}"]]}]},
    {"q": "ZŁE granica", "title": "Granica", "steps": [{"label": "d", "math": "lim sin x/x = 2",
        "lines": [["\\lim_{x\\to 0}\\frac{\\sin x}{x}", "=2"]]}]},
    {"q": "ZŁE równanie", "title": "Równanie", "steps": [{"label": "e", "math": "Δ = 25 − 24 = 2",
        "lines": [["\\Delta", "=25-24", "=2"]]}]},
    {"q": "ZŁY krok układu", "title": "Układ równań", "steps": [{"label": "f", "math": "23 + 3y = 12", "lines": [["23+3y", "=12"]]},
        {"label": "g", "math": "x + y = 5", "lines": [["x+y", "=5"]]},
        {"label": "Odpowiedź", "math": "x = 3\ny = 2", "lines": [["x", "=3"], ["y", "=2"]]}]},
    {"q": "dobre lub z gałęzią bez pierwiastków", "title": "Równanie", "steps": [
        {"label": "Przyrównuję każdy czynnik do zera", "math": "x² − 2 = 0 lub x² + 3 = 0", "lines": [["x^{2}-2", "=0", "\\quad\\text{lub}\\quad x^{2}+3", "=0"]]},
        {"label": "Przenoszę liczbę na prawo", "math": "x² = −3", "lines": [["x^{2}", "=-3"]]},
        {"label": "Kwadrat nie może być ujemny", "math": "brak rozwiązań rzeczywistych", "lines": [["\\text{brak rozwiązań rzeczywistych}"]]},
        {"label": "Odpowiedź", "math": "x = 2", "lines": [["x_{1}", "=-\\sqrt{2}"], ["x_{2}", "=\\sqrt{2}"]]}]},
    {"q": "ZŁE równanie z lub: druga gałąź ma pierwiastki", "title": "Równanie", "steps": [
        {"label": "Przyrównuję każdy czynnik do zera", "math": "x − 1 = 0 lub x² − 5 = 0", "lines": [["x-1", "=0", "\\quad\\text{lub}\\quad x^{2}-5", "=0"]]},
        {"label": "Odpowiedź", "math": "x = 1", "lines": [["x", "=1"]]}]},
    {"q": "ZŁE równanie obok kroku brak rozwiązań", "title": "Równanie", "steps": [
        {"label": "Przenoszę", "math": "x + 1 = x + 2", "lines": [["x+1", "=x+2"]]},
        {"label": "Kwadrat nie może być ujemny", "math": "brak rozwiązań rzeczywistych", "lines": [["\\text{brak rozwiązań rzeczywistych}"]]},
        {"label": "Odpowiedź", "math": "x = 1", "lines": [["x", "=1"]]}]},
    {"q": "ZŁE równanie bez „brak rozwiązań”", "title": "Równanie", "steps": [
        {"label": "Przenoszę liczbę na prawo", "math": "x² = −3", "lines": [["x^{2}", "=-3"]]},
        {"label": "Odpowiedź", "math": "x = 2", "lines": [["x", "=2"]]}]},
    {"q": "ZŁA kontynuacja", "title": "Granica", "steps": [{"label": "h", "math": "lim sin x/x\n= 2",
        "lines": [["\\lim_{x\\to 0}\\frac{\\sin x}{x}"], ["=2"]]}]},
    {"q": "dobre zespolone", "title": "Liczby zespolone", "steps": [{"label": "z", "math": "(1 + i)² = 2i",
        "lines": [["\\left(1+i\\right)^{2}", "=2i"]]}]},
    {"q": "ZŁE zespolone", "title": "Liczby zespolone", "steps": [{"label": "z", "math": "(1 + i)² = 2",
        "lines": [["\\left(1+i\\right)^{2}", "=2"]]}]},
    {"q": "dobre macierze", "title": "Macierze", "steps": [{"label": "m", "math": "det([[1,2],[3,4]]) = -2",
        "lines": [["\\det\\begin{pmatrix}1&2\\\\3&4\\end{pmatrix}", "=-2"], ["\\begin{pmatrix}1&2\\\\3&4\\end{pmatrix}\\cdot \\begin{pmatrix}-2&1\\\\\\frac{3}{2}&-\\frac{1}{2}\\end{pmatrix}", "=\\begin{pmatrix}1&0\\\\0&1\\end{pmatrix}"]]}]},
    {"q": "ZŁE macierze", "title": "Macierze", "steps": [{"label": "m", "math": "det([[1,2],[3,4]]) = 2",
        "lines": [["\\det\\begin{pmatrix}1&2\\\\3&4\\end{pmatrix}", "=2"]]}]},
]


def main() -> int:
    if "--self-test" in sys.argv:
        global_bad = run(SELF_TEST)
        want = sorted(["ZŁA kontynuacja", "ZŁE pochodna", "ZŁE granica", "ZŁE równanie", "ZŁE równanie bez „brak rozwiązań”", "ZŁE równanie obok kroku brak rozwiązań", "ZŁE równanie z lub: druga gałąź ma pierwiastki", "ZŁY krok układu", "ZŁE zespolone", "ZŁE macierze", "ZŁE ODE"])
        got = sorted({b.split(" | ")[0] for b in global_bad})
        print("auto-test:", "✅ łapie fałsz, przepuszcza prawdę" if got == want else f"❌ {got}")
        return 0 if got == want else 1
    data = json.loads((HERE / "steps.json").read_text())
    bad = run_all(data)
    if bad:
        print(f"\n❌ {len(bad)} kroków z fałszywą równością:")
        for b in dict.fromkeys(bad):
            print("  ✗", b)
        return 1
    print("✅ każde sprawdzone = jest prawdą")
    return 0


def answers(prob, var):
    """rozwiązania z kroku „Odpowiedź”: x = 3 / y = 2 → [{x: 3, y: 2}]; x₁ = 2 / x₂ = 3 → [{x: 2}, {x: 3}]; None, gdy to nie liczby"""
    last = prob["steps"][-1]
    if last["label"] != "Odpowiedź":
        return None
    pairs = []
    for line in last["lines"]:
        if len(line) != 2 or not line[1].startswith("="):
            return None
        name = re.sub(r"_\{\d\}$", "", strip_html_data(line[0]).strip())
        if not re.fullmatch(r"[a-z]", name):
            return None
        try:
            pairs.append((name, to_expr(line[1][1:], var, {})))
        except Skip:
            return None
        if pairs[-1][1].free_symbols:
            return None
    names = [n for n, _ in pairs]
    if len(set(names)) == len(names):
        return [{Symbol(n): v for n, v in pairs}]
    return [{Symbol(n): v} for n, v in pairs]  # kilka pierwiastków jednej niewiadomej


def satisfied(a: Expr, b: Expr, sols) -> bool:
    """równanie z krokiem jest spełnione przez któreś rozwiązanie (x − 3 = 0 dotyczy tylko x = 3)"""
    for sol in sols:
        try:
            if abs(complex((a - b).subs(sol).evalf())) < 1e-9:
                return True
        except TypeError:
            continue
    return False


def no_real_solution(expr: Expr, var) -> bool:
    """równanie expr = 0 nie ma pierwiastków rzeczywistych"""
    try:
        return solveset(expr, var, S.Reals) == S.EmptySet
    except Exception:
        return False


def run(data, report=True):
    """report=False: (bad, checked, skipped, reasons) bez wypisywania — jedno zadanie w procesie pomocniczym"""
    checked = skipped = 0
    bad, reasons = [], {}
    for pi_, prob in enumerate(data):
        if "--trace" in sys.argv:
            print(f"[{pi_}] {prob['q'][:60]}", flush=True)
        var, ctx = context(prob)
        if prob.get("ode"):
            checked += 1
            why = ode_check(prob)
            if why:
                bad.append(why)
        PARAM_A[0] = prob["title"] == "Pochodna"
        COMPLEX_MODE[0] = bool(ctx.get("complex"))
        numbers_only = prob["title"] in ("Równanie", "Równanie w ℂ", "Równanie trygonometryczne", "Nierówność", "Układ równań", "Układ nierówności", "Układ równań i nierówności", "Ułamek okresowy", "Asymptoty", "Pole")  # asymptoty, pole: „x − 1 = 0”, „x² = x” to warunki, nie tożsamości
        UNKNOWNS[0] = set()
        sols = answers(prob, var) if prob["title"] in ("Równanie", "Równanie w ℂ", "Układ równań", "Ułamek okresowy") else None
        if sols:
            UNKNOWNS[0] = {str(k) for sol in sols for k in sol}
        # gałąź bez rozwiązań rzeczywistych wolno pominąć tylko w zadaniu, które samo mówi „brak rozwiązań”
        dead_ok = any("brak rozwiązań" in st["label"] + st["math"] for st in prob["steps"])
        dead = set()  # wielomiany gałęzi „lub” bez pierwiastków rzeczywistych (ich późniejsze rozwiązywanie też pomijamy)
        for si, st in enumerate(prob["steps"]):
            prev = None
            if "zdanie fałszywe" in st["label"]:
                continue  # krok z założenia pokazuje fałsz (2x + 1 = 2x + 3 → −2 = 0), stąd „brak rozwiązań”
            for line in st["lines"]:
                if not (line and line[0].startswith("=")):
                    prev = None  # linia zaczynająca się od „=” ciągnie łańcuch z poprzedniej (de l'Hospital: postać pod postacią)
                if any(p.startswith(r"\notin") for p in line) or (st["label"].startswith("Odrzucam") and any(p.startswith("<") for p in line)):
                    continue  # odrzucone rozwiązanie (∉ D albo „… < 0”) z definicji nie spełnia odpowiedzi
                for piece in line:
                    rel = next((r for r in REL if piece.startswith(r)), None)
                    body = piece[len(rel):] if rel else re.sub(r"^(\\quad |,\\ |:\\quad |\\quad\\text\{lub\}\\quad )", "", piece)
                    try:
                        cur = to_expr(body, var, {})
                        if numbers_only and not isinstance(cur, Matrix) and cur.free_symbols and not sols:
                            raise Skip("niewiadoma w równaniu")
                    except (AttributeError, TypeError) as err:  # SymPy wywraca się na zapisie typu „III − I:  …” — pomijam kawałek, nie całą bramkę
                        why = "sympy: " + type(err).__name__
                        reasons[why] = reasons.get(why, 0) + 1
                        if "-v" in sys.argv:
                            print("   !", prob["q"][:50], "|", body[:90])
                        prev = None
                        skipped += 1
                        continue
                    except Skip as why:
                        reasons[str(why)] = reasons.get(str(why), 0) + 1
                        if "-v" in sys.argv and str(why).startswith(("parser", "niejedno")):
                            print("   ?", str(why)[:20], body[:90])
                        prev = None
                        skipped += 1
                        continue
                    if rel == "=" and prev is not None and sols and not isinstance(prev, Matrix) and not isinstance(cur, Matrix) and (prev.free_symbols or cur.free_symbols):
                        checked += 1  # równanie w krokach: odpowiedź musi je spełniać (przekształcenia równoważne)
                        diff_ = prev - cur
                        if satisfied(prev, cur, sols) or simplify(diff_) == 0:
                            pass  # tożsamość (np. dzielenie Hornera) jest prawdziwa nawet tam, gdzie odpowiedź zeruje mianownik
                        elif dead_ok and (diff_.expand() in dead or (-diff_).expand() in dead):
                            skipped += 1
                        elif dead_ok and any("lub" in q for q in line) and no_real_solution(diff_, var):
                            dead.add(diff_.expand())
                            skipped += 1
                        else:
                            bad.append(f'{prob["q"]} | krok {si + 1} „{st["label"]}” | {st["math"]}  (odpowiedź nie spełnia)')
                        prev = None if body.rstrip().endswith((",", "{:}")) else cur
                        continue
                    if rel == "=" and prev == var and not ctx.get("at"):
                        prev = None  # „x = −1:” to wstawienie liczby, nie tożsamość
                    at = ctx.get("at")
                    if rel == "=" and prev == var and isinstance(at, tuple) and not isinstance(cur, Matrix) and not cur.free_symbols and abs(float(cur.evalf()) - at[0]) < 1e-12:
                        prev = None  # „x = 0” przy x → 0: mianownik po wstawieniu punktu, nie tożsamość
                    if rel and prev is not None and rel in ("=", r"\approx ", r"\to "):
                        if rel == r"\to ":
                            ok = tends(prev, cur, var, ctx)
                        elif rel == "=":
                            ok = same(prev, cur, var, ctx)
                        else:
                            try:
                                ok = abs(complex(value(prev, var).evalf()) - complex(value(cur, var).evalf())) < 1e-4 * (1 + abs(complex(cur.evalf())))
                            except TypeError:
                                ok = None
                        if ok is None:
                            reasons["nie do sprawdzenia"] = reasons.get("nie do sprawdzenia", 0) + 1
                        else:
                            checked += 1
                            if not ok:
                                bad.append(f'{prob["q"]} | krok {si + 1} „{st["label"]}” | {st["math"]}')
                    if body.rstrip().endswith((",", "{:}")):
                        cur = None  # przecinek kończy łańcuch: dalej nowa równość
                    prev = cur
    if not report:
        return bad, checked, skipped, reasons
    summary(checked, skipped, reasons)
    return bad


def ode_check(prob) -> str | None:
    """równanie różniczkowe: rozwiązanie spełnia równanie (checkodesol), ma tyle niezależnych stałych, ile wynosi rząd
    (wrońskian ≠ 0), a przy warunkach początkowych — zero stałych i warunki spełnione. None = dobrze, inaczej opis błędu"""
    o = prob["ode"]
    x = Symbol(o["v"])
    UNKNOWNS[0] = {"y", "p", "q", "C", "C_{1}", "C_{2}", "C_1", "C_2"}
    try:
        lhs = to_expr(o["eq"][0], x, {})
        rhs = to_expr(o["eq"][1][1:], x, {})
        sol_l = to_expr(o["lhs"], x, {})
        sol_r = to_expr(o["rhs"], x, {})
        conds = [(c["k"], to_expr(c["at"], x, {}), to_expr(c["val"], x, {})) for c in o["conds"]]
    except Skip as why:
        return f'{prob["q"]} | ODE: zapis nie do przeczytania ({why})'
    finally:
        UNKNOWNS[0] = set()
    Y = Function("y")(x)
    eq_ = (lhs - rhs).subs({Symbol("q"): Y.diff(x, 2), Symbol("p"): Y.diff(x)}).subs(Symbol("y"), Y)
    sol = Eq(sol_l.subs(Symbol("y"), Y), sol_r)
    ok, rest = checkodesol(eq_, sol)
    if not ok:
        return f'{prob["q"]} | ODE: rozwiązanie nie spełnia równania (reszta {rest})'
    consts = sorted((s_ for s_ in (sol_l.free_symbols | sol_r.free_symbols) if s_.name.startswith("C")), key=lambda s_: s_.name)
    if conds:
        if consts or sol_l != Symbol("y"):
            return f'{prob["q"]} | ODE: przy warunkach zostały stałe {consts}'
        for k, at, val in conds:
            got = (sol_r.diff(x, k) if k else sol_r).subs(x, at)
            if simplify(got - val) != 0:
                return f'{prob["q"]} | ODE: warunek y{"′" * k}({at}) = {val} niespełniony ({got})'
        return None
    if len(consts) != o["order"]:
        return f'{prob["q"]} | ODE: {len(consts)} stałych przy rzędzie {o["order"]}'
    if sol_l == Symbol("y") and o["order"] == 2:
        f1, f2 = sol_r.diff(consts[0]), sol_r.diff(consts[1])
        if simplify(f1 * f2.diff(x) - f1.diff(x) * f2) == 0:
            return f'{prob["q"]} | ODE: funkcje przy C₁ i C₂ są zależne (wrońskian 0)'
    elif simplify((sol_r - sol_l).diff(consts[0])) == 0:
        return f'{prob["q"]} | ODE: stała nic nie zmienia'
    return None


def summary(checked, skipped, reasons):
    print(f"sprawdzone równości: {checked}, pominięte kawałki: {skipped}")
    for k, v in sorted(reasons.items(), key=lambda x: -x[1])[:12]:
        print(f"   pominięte: {v:4d} × {k}")


def check_one(prob):
    return run([prob], report=False)


def run_all(data) -> list:
    """jak run(data), ale zadania równolegle na wszystkich rdzeniach (są niezależne: run ustawia stan od nowa dla
    każdego zadania) i z pamięcią wyników: zadanie o tej samej treści przy tym samym check.py i tych samych wersjach
    SymPy/Pythona dałoby ten sam wynik, więc nie liczymy go drugi raz. --no-cache liczy wszystko od nowa."""
    import hashlib
    import os
    from multiprocessing import Pool
    import lark
    import mpmath
    import sympy
    salt = (Path(__file__).read_text() + sys.version + sympy.__version__ + mpmath.__version__ + lark.__version__).encode()
    keys = [hashlib.sha256(salt + json.dumps(p, sort_keys=True, ensure_ascii=False).encode()).hexdigest() for p in data]
    cache_file = HERE / ".cache.json"
    fresh = {"--no-cache", "-v", "--trace"} & set(sys.argv)  # -v/--trace wypisują w trakcie liczenia: liczymy wszystko
    cache = {} if fresh or not cache_file.exists() else json.loads(cache_file.read_text())
    todo = [i for i, k in enumerate(keys) if k not in cache]
    print(f"zadań: {len(data)}, z pamięci: {len(data) - len(todo)}, do policzenia: {len(todo)}", flush=True)
    if todo:
        with Pool(max(1, min((os.cpu_count() or 1) - 2, len(todo)))) as pool:  # 2 rdzenie wolne: laptop nie zamula przy pełnym przebiegu
            for i, res in zip(todo, pool.imap(check_one, [data[i] for i in todo])):
                cache[keys[i]] = res
    bad, checked, skipped, reasons = [], 0, 0, {}
    for k in keys:
        b, c, s, r = cache[k]
        bad += b
        checked += c
        skipped += s
        for why, n in r.items():
            reasons[why] = reasons.get(why, 0) + n
    cache_file.write_text(json.dumps({k: cache[k] for k in keys}, ensure_ascii=False))  # tylko bieżące zadania: plik nie puchnie
    summary(checked, skipped, reasons)
    return bad


if __name__ == "__main__":
    sys.exit(main())
