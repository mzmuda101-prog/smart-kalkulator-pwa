"""B3c „szkolne linijki”: losowy wzór (gramatyka szkolna) -> LaTeX + kreski ułożone z pojedynczych znaków MathWriting (symbols)
albo, rzadko, ze znaków wyciętych ze strony 16 Mateusza (rastry). Układ: wiersz z linią bazową, indeksy górne/dolne, ułamek z kreską,
pierwiastek z kreską nad treścią, „lim” z granicą pod spodem. Ten sam układ z czcionek zamiast pisma: druk.py. Każdy znak ma losowe przesunięcie, skalę i pochylenie, jak ręka.
Wzór z tokenem bez znaku w zbiorze jest pomijany i liczony (`Bank.missing`)."""
import json
from pathlib import Path

import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parents[2]
PACKS = Path.home() / "datasets/mathwriting/packs"
MATEUSZ = ROOT / "test/fixtures-local/arkusz-01/znaki/wyciete"
MFILES = {"+": "plus", "-": "minus", ":": "dwukropek", "=": "rowna", "(": "nawias-l", ")": "nawias-p", "x": "x", "\\sqrt": "pierwiastek",
          **{str(d): str(d) for d in range(10)}}
# etykieta znaku w tokenach apki -> etykieta w symbols MathWriting
SYM = {"\\cdot": "\\cdot", ":": ":", "\\to": "\\rightarrow", "\\infty": "\\infty", "\\leq": "\\le", "\\geq": "\\ge", "\\neq": "\\ne", "%": "\\%", "\\pi": "\\pi"}
H = 100.0  # wysokość wersalika/cyfry w jednostkach układu
XH = 0.62  # wysokość małej litery bez ogonków (część H)
SMALL = set("acemnorsuvwxz")
DESC = set("gjpqy")


class Box:
    """Kawałek wzoru: elementy rysunku (kreski float [n,2] albo raster) w układzie z bazą w y=0 (w górę ujemne), szerokość w, góra i dół."""
    __slots__ = ("items", "w", "top", "bot")

    def __init__(self, items, w, top, bot):
        self.items, self.w, self.top, self.bot = items, w, top, bot

    def moved(self, dx, dy, s=1.0):
        out = []
        for kind, v in self.items:
            if kind == "s":
                out.append(("s", v * s + np.array([dx, dy])))
            else:
                x0, y0, x1, y1, m = v
                out.append(("m", (x0 * s + dx, y0 * s + dy, x1 * s + dx, y1 * s + dy, m)))
        return Box(out, self.w * s, self.top * s + dy, self.bot * s + dy)


def hcat(boxes, gaps):
    items, x, top, bot = [], 0.0, 0.0, 0.0
    for b, g in zip(boxes, gaps):
        x += g
        m = b.moved(x, 0)
        items += m.items
        top, bot = min(top, m.top), max(bot, m.bot)
        x += b.w
    return Box(items, x, top, bot)


class Bank:
    GAP, OPGAP, JIT = (0.10, 0.16), (0.20, 0.35), 0.02  # odstęp między znakami, przy operatorze, drżenie w pionie (części H)

    def __init__(self, with_mateusz=True):
        import sys
        sys.path.insert(0, str(ROOT / "scripts/scanner-dataset"))
        import mathwriting as mw
        self.g = {}
        for meta, st in mw.read_shard(PACKS / "symbols-000.npz"):
            self.g.setdefault(meta["label"], []).append([s.astype(np.float64) for s in st])
        self.m = {}
        if with_mateusz and MATEUSZ.exists():
            for tok, d in MFILES.items():
                for f in sorted((MATEUSZ / d).glob("*.png")) if (MATEUSZ / d).exists() else []:
                    a = np.asarray(Image.open(f).convert("L"), np.float32)
                    bg = np.percentile(a, 80)
                    mask = np.clip((bg - a) / max(bg - 50.0, 1.0), 0, 1)
                    ys, xs = np.nonzero(mask > 0.25)
                    if len(xs) < 20:
                        continue
                    mask = mask[ys.min():ys.max() + 1, xs.min():xs.max() + 1]
                    self.m.setdefault(tok, []).append(Image.fromarray((mask * 255).astype(np.uint8)))
        self.missing = {}

    def has(self, tok):
        return SYM.get(tok, tok) in self.g

    def glyph(self, tok, rng, mateusz=False):
        """Token -> Box (baza w y=0, lewy brzeg w x=0). None, gdy nie mamy znaku."""
        if mateusz and tok in self.m and tok != "\\sqrt":
            img = self.m[tok][int(rng.integers(len(self.m[tok])))]
            w0, h0 = img.size
            if tok in "-=":
                ww = 0.5 * H
                hh, cy = ww * h0 / w0, -0.3 * H
            elif tok in "+:":
                hh, cy = (0.5 if tok == "+" else 0.45) * H, -0.3 * H
                ww = hh * w0 / h0
            else:
                hh, cy = (XH if tok == "x" else 1.15 if tok in "()" else 1.0) * H, None
                ww = hh * w0 / h0
            y1 = cy + hh / 2 if cy is not None else 0.0
            return Box([("m", (0.0, y1 - hh, ww, y1, img))], ww, y1 - hh, y1)
        lab = SYM.get(tok, tok)
        if lab not in self.g:
            self.missing[tok] = self.missing.get(tok, 0) + 1
            return None
        st = self.g[lab][int(rng.integers(len(self.g[lab])))]
        allp = np.concatenate(st)
        lo, hi = allp.min(0), allp.max(0)
        gw, gh = max(hi[0] - lo[0], 1e-6), max(hi[1] - lo[1], 1e-6)
        c = tok
        asc_up = c.isalpha() and c.islower() and c not in SMALL and c not in DESC  # b d f h k l t i j
        if c.isdigit() or (c.isalpha() and c.isupper()) or c in "()[]|{}/%" or asc_up or c in ("\\sqrt",):
            th, mid = H, None
            if c in "()":
                th = H * 1.15
        elif c in SMALL or c == "\\pi":
            th, mid = XH * H, None
        elif c in DESC:
            th, mid = XH * H * 1.5, None
        else:  # operatory i znaki pomocnicze
            th = {"+": 0.5, "-": 0.5, "=": 0.5, "\\cdot": 0.14, ":": 0.45, "\\times": 0.42, "\\div": 0.5, "<": 0.5, ">": 0.5, "\\leq": 0.6, "\\geq": 0.6,
                  "\\neq": 0.6, "\\to": 0.5, "\\infty": 0.4, ".": 0.1, ",": 0.2}.get(c, 0.5) * H
            mid = {".": 0.0, ",": 0.05}.get(c, -0.3) * H
        sc = th / gh
        if c in ("-", "\\to"):
            sc = {"-": 0.5, "\\to": 1.0}[c] * H / gw
        sc *= float(rng.uniform(0.94, 1.06))
        w = gw * sc
        h = gh * sc
        if mid is None:
            y_bot = (h - XH * H) if c in DESC else 0.0  # opadające znaki sięgają pod linię bazową
        else:
            y_bot = mid + h / 2 if c not in (".", ",") else (0.0 if c == "." else 0.08 * H)
        pts = [((s - lo) * sc) + np.array([0.0, y_bot - h]) for s in st]
        return Box([("s", p) for p in pts], w, y_bot - h, y_bot)

    # ------------------------------------------------------------------ układ
    def lay(self, node, rng, size=1.0, mateusz=False):
        """Węzeł drzewa -> Box albo None (brak znaku). size: skala (indeksy 0,65)."""
        k = node[0]
        if k == "t":
            g = self.glyph(node[1], rng, mateusz)
            if g is None:
                return None
            return g.moved(0, float(rng.normal(0, self.JIT * H)) * size, size)
        if k in ("word", "unit"):  # sin, log, lim, cm: litery z odstępem
            return self._row([("t", ch) for ch in node[1]], rng, size, mateusz)
        if k == "c":
            return self._row(node[1], rng, size, mateusz)
        if k in ("sup", "sub"):
            b = self.lay(node[1], rng, size, mateusz)
            e = self.lay(node[2], rng, size * 0.62, mateusz)
            if b is None or e is None:
                return None
            if k == "sup":  # podstawa baza wykładnika w górnej części podstawy
                dy = min(0.6 * b.top, -0.45 * H * size) + float(rng.uniform(-0.05, 0.05)) * H * size
            else:
                dy = 0.28 * H * size + float(rng.uniform(-0.04, 0.06)) * H * size
            return hcat([b, e.moved(0, dy)], [0.0, 0.04 * H * size])
        if k == "frac":
            n = self.lay(node[1], rng, size * 0.8, mateusz)
            d = self.lay(node[2], rng, size * 0.8, mateusz)
            if n is None or d is None:
                return None
            w = max(n.w, d.w) + 0.3 * H * size
            bar = -0.3 * H * size
            gap = 0.1 * H * size
            nn = n.moved((w - n.w) / 2, bar - gap - n.bot)
            dd = d.moved((w - d.w) / 2, bar + gap - d.top)
            xs = np.linspace(0.02 * w, 0.98 * w, 8)
            ys = bar + rng.normal(0, 0.012 * H * size, 8) + np.linspace(0, float(rng.normal(0, 0.03 * H * size)), 8)
            return Box(nn.items + dd.items + [("s", np.stack([xs, ys], 1))], w, nn.top, dd.bot)
        if k == "sqrt":
            b = self.lay(node[1], rng, size, mateusz)
            hook = self.glyph("\\sqrt", rng, False)
            if b is None or hook is None:
                return None
            hgt = (b.bot - b.top) + 0.2 * H * size
            hw = max(0.45 * hgt * 0.5, 0.35 * H * size)
            hk = hook.moved(0, 0)  # glifek rozciągnięty do wysokości treści
            gx = hook.w if hook.w else 1.0
            gy = max(hook.bot - hook.top, 1e-6)
            sx, sy = hw / gx, hgt / gy
            items = []
            for kind, v in hook.items:
                if kind == "s":
                    items.append(("s", np.stack([v[:, 0] * sx, (v[:, 1] - hook.top) * sy + (b.top - 0.15 * H * size)], 1)))
            body = b.moved(hw + 0.08 * H * size, 0)
            top_y = b.top - 0.15 * H * size
            xs = np.linspace(hw * 0.92, hw + 0.08 * H * size + b.w + 0.08 * H * size, 8)
            ys = top_y + rng.normal(0, 0.01 * H * size, 8)
            return Box(items + body.items + [("s", np.stack([xs, ys], 1))], xs[-1], top_y, max(b.bot, top_y + hgt))
        if k == "under":  # lim z granicą pod spodem
            b = self.lay(node[1], rng, size, mateusz)
            u = self.lay(node[2], rng, size * 0.6, mateusz)
            if b is None or u is None:
                return None
            w = max(b.w, u.w)
            bb = b.moved((w - b.w) / 2, 0)
            uu = u.moved((w - u.w) / 2, b.bot + 0.12 * H * size - u.top)
            return Box(bb.items + uu.items, w, bb.top, uu.bot)
        raise ValueError(k)

    def _row(self, nodes, rng, size, mateusz):
        boxes, gaps = [], []
        for n in nodes:
            b = self.lay(n, rng, size, mateusz)
            if b is None:
                return None
            op = n[0] == "t" and n[1] in "+-=:<>" or (n[0] == "t" and n[1] in ("\\cdot", "\\times", "\\div", "\\leq", "\\geq", "\\neq", "\\to"))
            boxes.append(b)
            gaps.append(float(rng.uniform(*(self.OPGAP if op else self.GAP))) * H * size)
        return hcat(boxes, gaps)


# ---------------------------------------------------------------------- gramatyka
def tex(n):
    k = n[0]
    if k == "t":
        return n[1]
    if k == "word":
        return "\\" + n[1]
    if k == "unit":
        return " ".join(n[1])  # baza pisze jednostki literami: 6 0 c m
    if k == "c":
        return " ".join(tex(x) for x in n[1])
    if k == "sup":
        return f"{tex(n[1])} ^ {{ {tex(n[2])} }}"
    if k == "sub":
        return f"{tex(n[1])} _ {{ {tex(n[2])} }}"
    if k == "frac":
        return f"\\frac {{ {tex(n[1])} }} {{ {tex(n[2])} }}"
    if k == "sqrt":
        return f"\\sqrt {{ {tex(n[1])} }}"
    if k == "under":
        return f"{tex(n[1])} _ {{ {tex(n[2])} }}"
    raise ValueError(k)


def _pick(r, items, w=None):
    p = None if w is None else np.array(w, float) / sum(w)
    return items[int(r.choice(len(items), p=p))]


def num(r, maxd=3):
    d = int(_pick(r, [1, 2, 3], [5, 3, 1.5])) if maxd >= 3 else 1
    ds = [str(int(r.integers(1, 10)))] + [str(int(r.integers(0, 10))) for _ in range(d - 1)]
    if r.random() < 0.25 and d >= 2:  # dziesiętne: próba 1 miała je w 4% linijek i myliła kropkę z „·”
        if r.random() < 0.4:
            ds[0] = "0"
            ds.insert(1, _pick(r, [",", "."]))
        else:
            ds.insert(int(r.integers(1, d)), _pick(r, [",", "."]))
    return ("c", [("t", c) for c in ds])


def var(r):
    return ("t", _pick(r, list("xxxxyyzabcnkmt") + list("ABCEF"), [1] * 14 + [0.25] * 5))


UNITS = ["cm", "mm", "dm", "m", "km", "kg", "ml", "h", "min"]  # bez l, s, g: po cyfrze wyglądają jak 1, 5, 9 i uczyłyby pomyłek


def atom(r, d):
    t = _pick(r, ["num", "var", "coef", "par", "pow", "frac", "sqrt", "func", "sub", "qty", "pct"], [30, 22, 14, 9, 14, 6, 6, 4, 3, 4, 2] if d > 0 else [40, 30, 15, 0, 15, 0, 0, 0, 0, 4, 2])
    if t == "num":
        return num(r)
    if t == "var":
        return var(r)
    if t == "coef":
        return ("c", [num(r, 1), var(r)])
    if t == "pct":
        return ("c", [num(r), ("t", "%")])
    if t == "qty":  # wielkość z jednostką: 2,5 cm^{2}
        u = ("unit", _pick(r, UNITS))
        return ("c", [num(r), ("sup", u, ("t", _pick(r, ["2", "3"]))) if u[1][-1] == "m" and r.random() < 0.3 else u])
    if t == "par":
        return ("c", [("t", "("), expr(r, d - 1), ("t", ")")])
    if t == "pow":
        b = _pick(r, ["num", "var", "par"], [4, 5, 1])
        base = num(r, 1) if b == "num" else var(r) if b == "var" else ("c", [("t", "("), expr(r, d - 1 if d else 0), ("t", ")")])
        return ("sup", base, num(r, 1) if r.random() < 0.8 else var(r))
    if t == "frac":
        return ("frac", expr(r, d - 1), expr(r, d - 1))
    if t == "sqrt":
        return ("sqrt", expr(r, d - 1) if r.random() < 0.5 else num(r))
    if t == "func":
        f = _pick(r, ["sin", "cos", "ln", "log", "tan"])
        return ("c", [("word", f), atom(r, 0)])
    return ("sub", var(r), _pick(r, [("t", "n"), ("t", "i"), ("t", "k"), num(r, 1)]))


def expr(r, d=1):
    n = int(_pick(r, [1, 2, 3, 4], [4, 5, 3, 1]))
    out = [atom(r, d)]
    for _ in range(n - 1):
        out.append(("t", _pick(r, ["+", "-", "\\cdot", ":", "\\times", "\\div"], [8, 8, 3, 2, 3, 2])))
        out.append(atom(r, d))
    return ("c", out)


def line(r):
    form = _pick(r, ["e", "eq", "xeq", "ineq", "lim", "fx", "app"], [24, 26, 12, 10, 6, 6, 6])
    if form == "e":
        return expr(r, 2)
    if form == "eq":
        return ("c", [expr(r, 1), ("t", "="), expr(r, 1)])
    if form == "xeq":
        return ("c", [var(r), ("t", "="), expr(r, 1)])
    if form == "ineq":
        return ("c", [expr(r, 1), ("t", _pick(r, ["<", ">", "\\leq", "\\geq", "\\neq"])), expr(r, 1)])
    if form == "lim":
        v = var(r)
        lim = ("under", ("word", "lim"), ("c", [v, ("t", "\\to"), _pick(r, [num(r, 1), ("t", "\\infty")], [1, 1])]))
        return ("c", [lim, expr(r, 1)])
    if form == "fx":
        return ("c", [("t", "f"), ("t", "("), var(r), ("t", ")"), ("t", "="), expr(r, 1)])
    return ("c", [expr(r, 1), ("t", "="), num(r)])


def compose(seed, bank, mateusz=False, max_tokens=40, min_tokens=5):
    """Ziarno -> {'latex', 'items' (kreski), 'masks'} albo None (brak znaku / za długi). Deterministyczne."""
    r = np.random.default_rng(seed)
    tree = line(r)
    t = tex(tree)
    if not min_tokens <= len(t.split()) <= max_tokens:  # jeden znak ("y") nie jest linijką z zeszytu, a model go nie odczyta
        return None
    box = bank.lay(tree, r, 1.0, mateusz)
    if box is None:
        return None
    return {"latex": t, "strokes": [v for k, v in box.items if k == "s"], "masks": [v for k, v in box.items if k == "m"]}


def school_label(seed):
    """Sama etykieta linijki o danym ziarnie (bez układu): to samo drzewo co w compose(), tanio do wyboru z puli."""
    return tex(line(np.random.default_rng(seed)))
