"""B3c „aparat”: kreski (albo maska tuszu) -> zdjęcie linijki na kartce: kolor i grubość długopisu, kratka, papier, światło, cień,
perspektywa do ok. 30°, rozmycie, mała rozdzielczość, szum, JPEG. Tylko PIL + numpy. Wszystko z jednego `np.random.Generator`
(to samo ziarno = ten sam obraz), parametry zwracane razem z obrazem (do testów i podglądu).
Ten obraz idzie potem przez prep.mjs (kod apki), więc nie imituje etapu „wycinek -> tensor”, tylko to, co daje aparat."""
import io

import numpy as np
from PIL import Image, ImageChops, ImageDraw, ImageFilter

PENS = {  # nazwa: (kolor RGB, waga losowania, grubość względem wysokości znaku)
    "niebieski": ((28, 40, 130), 0.40, (0.055, 0.095)),
    "czarny": ((22, 22, 28), 0.30, (0.050, 0.085)),
    "granat": ((30, 30, 70), 0.18, (0.055, 0.095)),
    "olowek": ((75, 75, 82), 0.12, (0.080, 0.130)),
}
PAPERS = [(247, 247, 242), (250, 246, 232), (232, 232, 232), (238, 242, 250), (252, 252, 252), (205, 195, 178), (190, 186, 178)]  # dwa ostatnie: zdjęcia z zółtym światłem w pokoju
GRIDS = {"brak": (None, 0.25), "niebieska": ((105, 150, 215), 0.35), "szaro-fioletowa": ((150, 140, 178), 0.30), "zielonkawa": ((140, 175, 150), 0.10)}


def choose(rng, weighted):
    names = list(weighted)
    p = np.array([weighted[n] for n in names], float)
    return names[int(rng.choice(len(names), p=p / p.sum()))]


def stroke_ink(strokes, rng, target_w=None, masks=()):
    """Kreski (lista tablic [n,2]) -> (maska 'L' z tuszem 255, unit_px = typowa wysokość znaku w px, parametry).
    Rozmiar: szerokość wzoru ~ target_w (losowo 360–900 px), wysokość ograniczona do 190 px."""
    pts = [np.asarray(s, np.float64) for s in strokes]
    sh = float(rng.uniform(-0.25, 0.25))  # pochylenie pisma (kursywa)
    pts = [np.stack([p[:, 0] + sh * p[:, 1], p[:, 1]], 1) for p in pts]
    mc = [np.array([[m[0], m[1]], [m[2], m[3]]], np.float64) for m in masks]  # rastry (znaki Mateusza) liczą się do ramki, bez pochylenia
    allp = np.concatenate(pts + mc)
    lo, hi = allp.min(0), allp.max(0)
    w0, h0 = max(hi[0] - lo[0], 1.0), max(hi[1] - lo[1], 1.0)
    tw = target_w or float(rng.uniform(360, 900))
    k = min(tw / w0, 190.0 / h0)
    heights = np.array([(p[:, 1].max() - p[:, 1].min()) for p in pts] + [m[3] - m[1] for m in masks]) * k  # kreski i rastry
    unit = float(np.clip(np.median(heights), 18, 110))
    wave = float(rng.uniform(0, 0.06)) * unit
    phase, freq = float(rng.uniform(0, 6.28)), float(rng.uniform(0.5, 2.5)) * 6.28 / max(w0 * k, 1.0)
    ss = 2
    pad = int(0.6 * unit) + 6
    W, H = int(w0 * k) + 2 * pad, int(h0 * k + 2 * wave) + 2 * pad
    im = Image.new("L", (W * ss, H * ss), 0)
    d = ImageDraw.Draw(im)
    lo_pen, hi_pen = 0.05, 0.10
    width = float(np.clip(unit * rng.uniform(lo_pen, hi_pen), 1.6, 7.0)) * ss
    for p in pts:
        xy = (p - lo) * k
        xy[:, 1] += wave * np.sin(freq * xy[:, 0] + phase) + wave
        xy = (xy + pad) * ss
        if len(xy) == 1 or np.ptp(xy, axis=0).max() < 1.0:
            x, y = xy[0]
            r = width * 0.7
            d.ellipse([x - r, y - r, x + r, y + r], fill=255)
        else:
            d.line([tuple(q) for q in xy], fill=255, width=int(round(width)), joint="curve")
            for q in (xy[0], xy[-1]):  # okrągłe końce kresek
                r = width / 2
                d.ellipse([q[0] - r, q[1] - r, q[0] + r, q[1] + r], fill=255)
    for (x0, y0, x1, y1, m) in masks:
        sz = (max(2, int((x1 - x0) * k * ss)), max(2, int((y1 - y0) * k * ss)))
        pos = (int(((x0 - lo[0]) * k + pad) * ss), int(((y0 - lo[1]) * k + wave + pad) * ss))
        layer = Image.new("L", im.size, 0)
        layer.paste(m.resize(sz, Image.LANCZOS), pos)
        im = ImageChops.lighter(im, layer)
    return im.resize((W, H), Image.LANCZOS), unit


def _homography(src, dst):
    a = []
    for (x, y), (u, v) in zip(src, dst):
        a += [[x, y, 1, 0, 0, 0, -u * x, -u * y], [0, 0, 0, x, y, 1, -v * x, -v * y]]
    b = np.array(dst, float).reshape(-1)
    return np.linalg.solve(np.array(a, float), b)


def photo(ink, unit, rng, clean=False, opts=None):
    """Maska tuszu 'L' (255 = tusz) -> zdjęcie RGB linijki. Zwraca (obraz PIL, słownik parametrów)."""
    o = {"grid": 1, "tilt": 1, "blur": 1, "lowres": 1, "noise": 1, "jpeg": 1, "light": 1, **(opts or {})}  # mnożniki 0..1: do pomiaru, co psuje odczyt
    prm = {"clean": clean}
    W, H = ink.size
    if clean:  # wzór „z tabletu”: biały, ciemna kreska, prawie bez zakłóceń (to widzi MathWriting test)
        a = np.asarray(ink.filter(ImageFilter.GaussianBlur(float(rng.uniform(0, 0.5)))), np.float32)[..., None] / 255
        img = 255 * (1 - a * (1 - np.array([20, 20, 24], np.float32) / 255))
        return Image.fromarray(np.clip(img, 0, 255).astype(np.uint8)), prm
    P = int(0.5 * max(W, H))  # zapas strony wokół wycinka na perspektywę
    BW, BH = W + 2 * P, H + 2 * P
    paper = np.array(PAPERS[int(rng.integers(len(PAPERS)))], np.float32) + rng.normal(0, 2, 3).astype(np.float32)
    page = np.ones((BH, BW, 3), np.float32) * paper
    # kratka: krok 0,7–1,5 wysokości znaku, losowe przesunięcie; kreska 1–3 px, półprzezroczysta
    gname = choose(rng, {k: v[1] for k, v in GRIDS.items()})
    if not o["grid"]:
        gname = "brak"
    prm["grid"] = gname
    if GRIDS[gname][0] is not None:
        gc = np.array(GRIDS[gname][0], np.float32)
        step = float(unit * rng.uniform(0.8, 2.2))  # kratka 5 mm bywa większa od pisma, rzadko mniejsza
        lw = float(np.clip(unit * rng.uniform(0.012, 0.035), 0.8, 2.0))
        al = float(rng.uniform(0.12, 0.55))  # blada do wyraźnej; wcześniej 0,35-0,8 zalewało odczyt (CER 26% -> 93% na tych samych kreskach)
        ys, xs = np.mgrid[0:BH, 0:BW].astype(np.float32)
        ox, oy = rng.uniform(0, step, 2)
        dx = np.abs(((xs - ox + step / 2) % step) - step / 2)
        dy = np.abs(((ys - oy + step / 2) % step) - step / 2)
        g = np.clip(1.5 - np.minimum(dx, dy) / lw, 0, 1) * al * np.clip(rng.normal(1, 0.08, (BH, BW)), 0.6, 1.2).astype(np.float32)
        page = page * (1 - g[..., None]) + gc * g[..., None]
        prm["grid_step"] = round(step, 1)
    # tusz
    pen = o.get("pen") or choose(rng, {k: v[1] for k, v in PENS.items()})  # opts["pen"]: druk jest czarny
    pc = np.array(PENS[pen][0], np.float32)
    prm["pen"] = pen
    m = np.zeros((BH, BW), np.float32)
    m[P:P + H, P:P + W] = np.asarray(ink.filter(ImageFilter.GaussianBlur(float(rng.uniform(0.3, 0.8)))), np.float32) / 255
    tex = np.asarray(Image.fromarray(rng.normal(0, 1, (BH // 8 + 1, BW // 8 + 1)).astype(np.float32)).resize((BW, BH), Image.BICUBIC))
    depth = np.clip(float(rng.uniform(0.75, 1.0)) + 0.08 * tex, 0.55, 1.0)
    if pen == "olowek":
        depth = depth * np.clip(rng.normal(0.9, 0.12, (BH, BW)), 0.5, 1.0)
    m = m * depth
    page = page * (1 - m[..., None] * (1 - pc / 255)) 
    # światło: gradient, winieta, kolor, pasmo cienia
    ys, xs = np.mgrid[0:BH, 0:BW].astype(np.float32)
    th = float(rng.uniform(0, 6.28))
    light = 1 + float(rng.uniform(0, 0.30)) * (np.cos(th) * (xs / BW - 0.5) + np.sin(th) * (ys / BH - 0.5)) * 2
    light *= 1 - float(rng.uniform(0, 0.25)) * np.hypot(xs / BW - 0.5, ys / BH - 0.5) * 1.4
    if rng.random() < 0.35:  # cień telefonu/ręki z miękkim brzegiem
        a2 = float(rng.uniform(0, 6.28))
        t = (np.cos(a2) * (xs / BW - 0.5) + np.sin(a2) * (ys / BH - 0.5)) * 4 - float(rng.uniform(-1, 1))
        light *= 1 - float(rng.uniform(0.15, 0.5)) / (1 + np.exp(-t * float(rng.uniform(3, 12))))
        prm["cien"] = True
    light *= float(rng.uniform(0.62, 1.05))  # ekspozycja: prawdziwe zdjęcia z telefonu bywają ciemniejsze niż arkusz z tabletu
    light = 1 + (light - 1) * o["light"]
    page = page * light[..., None] * rng.uniform(0.9, 1.05, 3).astype(np.float32)
    page = 255 * np.power(np.clip(page / 255, 0, 1), float(rng.uniform(0.8, 1.3)))
    img = Image.fromarray(np.clip(page, 0, 255).astype(np.uint8))
    # perspektywa: pochylenie do ~30° (zwężenie jednej strony) i obrót ±4°
    tilt = (float(rng.uniform(0, 0.30)) if rng.random() < 0.7 else 0.0) * o["tilt"]
    ang = float(rng.uniform(-0.07, 0.07))
    ax = float(rng.uniform(0, 6.28))
    prm["tilt"] = round(tilt, 3)
    if tilt > 0.01 or abs(ang) > 0.005:
        cx, cy = BW / 2, BH / 2
        quad = []
        for (x, y) in [(0, 0), (BW, 0), (BW, BH), (0, BH)]:
            u, v = x - cx, y - cy
            s = 1 - tilt * (0.5 + 0.5 * (np.cos(ax) * u / cx + np.sin(ax) * v / cy)) * 0.5  # bliżej/dalej od aparatu
            ur, vr = (u * np.cos(ang) - v * np.sin(ang)) * s, (u * np.sin(ang) + v * np.cos(ang)) * s
            quad.append((cx + ur, cy + vr))
        c = _homography([(0, 0), (BW, 0), (BW, BH), (0, BH)], quad)
        # transform() chce współczynników odwzorowania wyjście -> wejście
        c = _homography(quad, [(0, 0), (BW, 0), (BW, BH), (0, BH)])
        img = img.transform((BW, BH), Image.PERSPECTIVE, tuple(c), Image.BICUBIC)
    img = img.crop((P, P, P + W, P + H))
    # rozmycie, niska rozdzielczość, szum, JPEG
    r = (float(rng.uniform(0, 2.2)) if rng.random() < 0.75 else 0.0) * o["blur"]  # zdjęcia z ręki bywają nieostre; rozrzut szerszy, nie jedna wartość
    if r > 0.1:
        img = img.filter(ImageFilter.GaussianBlur(r))
    prm["blur"] = round(r, 2)
    sc = 1 - (1 - (float(rng.uniform(0.45, 1.0)) if rng.random() < 0.6 else 1.0)) * o["lowres"]
    if sc < 0.98:
        img = img.resize((max(8, int(W * sc)), max(8, int(H * sc))), Image.BILINEAR).resize((W, H), Image.BILINEAR)
    arr = np.asarray(img, np.float32) + rng.normal(0, float(rng.uniform(0, 5)) * o["noise"], (H, W, 1)) + rng.normal(0, 1.2 * o["noise"], (H, W, 3))
    img = Image.fromarray(np.clip(arr, 0, 255).astype(np.uint8))
    q = int(rng.integers(50, 93)) if o["jpeg"] else 95
    buf = io.BytesIO()
    img.save(buf, "JPEG", quality=q)
    prm["jpeg"] = q
    return Image.open(io.BytesIO(buf.getvalue())).convert("RGB"), prm


def render(strokes, seed, clean=False, masks=(), opts=None):
    """Kreski (+ rastry znaków) -> (obraz RGB, parametry). Ziarno wyznacza wszystko."""
    rng = np.random.default_rng(seed)
    ink, unit = stroke_ink(strokes, rng, masks=masks)
    return photo(ink, unit, rng, clean=clean, opts=opts)
