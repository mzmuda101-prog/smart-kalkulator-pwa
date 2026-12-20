"""Szkolne linijki DRUKIEM: ta sama gramatyka i układ co compose.py, ale znaki z czcionek (KaTeX z repo = wygląd LaTeX-a, na Macu też STIX i Times).
Po co: powtórka druku z latex-ocr to fizyka z arXiv, prawie bez ×, ÷, jednostek i liczb dziesiętnych, a druk w szkole właśnie je ma.
Użycie: ink(box) -> maska tuszu 'L' dla kartka.photo()."""
from pathlib import Path

import numpy as np
from PIL import Image, ImageChops, ImageDraw, ImageFont

import compose as C

KATEX = C.ROOT / "vendor/mathlive/fonts"
MAC = Path("/System/Library/Fonts/Supplemental")
STIX = MAC / "STIXTwoMath.otf"
FONTS = [p for p in ([KATEX / "KaTeX_Main-Regular.woff2", KATEX / "KaTeX_Math-Italic.woff2", KATEX / "KaTeX_Size1-Regular.woff2"], [MAC / "STIXTwoText.ttf", MAC / "STIXTwoText-Italic.ttf", STIX],
                     [MAC / "Times New Roman.ttf", MAC / "Times New Roman Italic.ttf", STIX]) if all(f.exists() for f in p)]  # prosta, kursywa, zapas na symbole
CHARS = {"\\cdot": "⋅", "\\times": "×", "\\div": "÷", "-": "−", "\\leq": "≤", "\\geq": "≥", "\\neq": "≠", "\\to": "→", "\\infty": "∞", "\\pi": "π", "\\sum": "∑", "\\prime": "′"}
PX = 2.0  # pikseli rastra na jednostkę układu (H = 100 to wysokość cyfry)


class PrintBank(C.Bank):
    GAP, OPGAP, JIT, DEG = (0.03, 0.06), (0.22, 0.32), 0.0, 0.45

    def __init__(self, font=0):  # bez wczytywania pisma z klasy bazowej
        self.missing, self.up, self.cache = {}, False, {}
        files = [str(f) for f in FONTS[font % len(FONTS)]]
        px = int(1000 * C.H * PX / -ImageFont.truetype(files[0], 1000).getbbox("1", anchor="ls")[1])  # cyfra ma wysokość H
        self.fonts = [ImageFont.truetype(f, px) for f in files]

    @staticmethod
    def drawn(f, ch):
        """Czy czcionka ma ten znak (brakujący rysuje się jak U+FFFF)."""
        return len(ch) == 1 and bytes(f.getmask(ch)) not in (b"", bytes(f.getmask("\uffff")))

    def glyph(self, tok, rng, mateusz=False):
        if tok == "\\sqrt":
            return C.Box([("s", np.array([[0, -45.0], [12, -52], [32, 0], [60, -100]]))], 60, -100, 0)
        key = (tok, self.up)
        if key not in self.cache:
            ch, italic = CHARS.get(tok, tok), len(tok) == 1 and tok.isalpha() and not self.up
            f = next((g for g in ([self.fonts[1], self.fonts[0]] if italic else self.fonts) if self.drawn(g, ch)), None)
            if f is None:
                self.cache[key] = None
            else:
                x0, y0, x1, y1 = f.getbbox(ch, anchor="ls")
                im = Image.new("L", (x1 - x0, y1 - y0), 0)
                ImageDraw.Draw(im).text((-x0, -y0), ch, fill=255, font=f, anchor="ls")
                self.cache[key] = (im, (x1 - x0) / PX, y0 / PX, y1 / PX)
        g = self.cache[key]
        if g is None:
            self.missing[tok] = self.missing.get(tok, 0) + 1
            return None
        im, w, top, bot = g
        return C.Box([("m", (0.0, top, w, bot, im))], w, top, bot)

    def lay(self, node, rng, size=1.0, mateusz=False):
        if node[0] in ("word", "unit"):  # sin, cm: pismo proste
            self.up = True
            try:
                return super().lay(node, rng, size, mateusz)
            finally:
                self.up = False
        return super().lay(node, rng, size, mateusz)


def ink(strokes, masks, rng):
    """Kreski i rastry układu -> (maska 'L', typowa wysokość znaku w px). Kreska ułamka i daszek pierwiastka są równe, bez drżenia ręki."""
    pts = [np.stack([s[:, 0], np.full(len(s), s[:, 1].mean())], 1) if len(s) == 8 else s for s in strokes]
    allp = np.concatenate(pts + [np.array([[m[0], m[1]], [m[2], m[3]]], float) for m in masks])
    lo, hi = allp.min(0), allp.max(0)
    k = min(float(rng.uniform(360, 1100)) / max(hi[0] - lo[0], 1), float(rng.uniform(60, 190)) / max(hi[1] - lo[1], 1), 1.2)
    ss, pad = 2, int(0.25 * C.H * k) + 4
    im = Image.new("L", (int((hi[0] - lo[0]) * k * ss) + 2 * pad * ss, int((hi[1] - lo[1]) * k * ss) + 2 * pad * ss), 0)
    d = ImageDraw.Draw(im)
    for p in pts:
        d.line([tuple(q) for q in ((p - lo) * k + pad) * ss], fill=255, width=max(2, int(round(5 * k * ss))), joint="curve")
    for x0, y0, x1, y1, m in masks:
        layer = Image.new("L", im.size, 0)
        layer.paste(m.resize((max(1, int((x1 - x0) * k * ss)), max(1, int((y1 - y0) * k * ss))), Image.LANCZOS), (int(((x0 - lo[0]) * k + pad) * ss), int(((y0 - lo[1]) * k + pad) * ss)))
        im = ImageChops.lighter(im, layer)
    return im.resize((im.width // ss, im.height // ss), Image.LANCZOS), float(np.clip(C.H * k, 18, 110))
