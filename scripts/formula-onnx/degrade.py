# Psuje wycinki wzorów jak słabe zdjęcie (pomiar warstwy 3, spec 2026-11-30-aparat-lap-sam).
# Użycie: ~/.venvs/paddle-onnx/bin/python -I degrade.py <wycinki> <wyjście> <poziom>
import io, random, sys
from pathlib import Path
import numpy as np
from PIL import Image, ImageEnhance, ImageFilter

def jpeg(im, q):
    b = io.BytesIO(); im.save(b, 'JPEG', quality=q); b.seek(0); return Image.open(b).convert('RGB')

def down(im, k):
    w, h = im.size
    return im.resize((max(1, w // k), max(1, h // k)), Image.BICUBIC).resize((w, h), Image.BICUBIC)

def noise(im, sigma, seed):
    rng = np.random.default_rng(seed)
    a = np.asarray(im, dtype=np.float32) + rng.normal(0, sigma, (im.size[1], im.size[0], 1))
    return Image.fromarray(np.clip(a, 0, 255).astype(np.uint8))

def dark(im):
    return ImageEnhance.Contrast(ImageEnhance.Brightness(im).enhance(0.55)).enhance(0.6)

def noise4avg(im, sigma, seed):  # 4 niezależne klatki z szumem, uśrednione (jak 4 nieruchome klatki aparatu)
    a = sum(np.asarray(noise(im, sigma, seed + i), dtype=np.float32) for i in range(4)) / 4
    return Image.fromarray(np.round(a).astype(np.uint8))

def rot(im, deg, seed):
    ang = deg if (seed & 1) == 0 else -deg
    return im.rotate(ang, resample=Image.Resampling.BICUBIC, expand=True, fillcolor=(255, 255, 255))

def persp(im, narrow, deg, seed):
    # zwężenie górnej krawędzi o `narrow` bezpośrednio na wycinku (trapez) + obrót ±deg
    w, h = im.size
    pad = max(6, int(0.08 * max(w, h)))
    canvas = Image.new('RGB', (w + 2 * pad, h + 2 * pad), (255, 255, 255))
    canvas.paste(im, (pad, pad))
    W, H = canvas.size
    dx = narrow * W / 2
    # mapowanie docelowy → źródłowy: dla (0,0)->(-dx,0), (W,0)->(W+dx,0), (W,H)->(W,H), (0,H)->(0,H)
    src = [(-dx, 0), (W + dx, 0), (W, H), (0, H)]
    dst = [(0, 0), (W, 0), (W, H), (0, H)]
    M = []
    for (x, y), (u, v) in zip(dst, src):
        M.append([x, y, 1, 0, 0, 0, -u * x, -u * y])
        M.append([0, 0, 0, x, y, 1, -v * x, -v * y])
    B = [c for p in src for c in p]
    coeffs = np.linalg.solve(np.asarray(M, dtype=np.float64), np.asarray(B, dtype=np.float64))
    warped = canvas.transform((W, H), Image.Transform.PERSPECTIVE, coeffs.tolist(), resample=Image.Resampling.BICUBIC, fillcolor=(255, 255, 255))
    return rot(warped, deg, seed)

def shadow(im, seed):
    # mocny ukośny cień ręki/telefonu (spadek do ~0,42 po jednej stronie) + ciepłe światło lampy + lekki szum
    a = np.asarray(im, dtype=np.float32)
    h, w, _ = a.shape
    yy, xx = np.mgrid[0:h, 0:w]
    flip = -1.0 if (seed & 1) else 1.0
    t = flip * ((xx / max(1, w) - 0.5) * 0.9 + (yy / max(1, h) - 0.5) * 0.5)
    sh = 1.0 - 0.58 / (1.0 + np.exp(-t * 14.0))
    warm = np.array([1.0, 0.91, 0.76], dtype=np.float32)
    rng = np.random.default_rng(seed)
    n = rng.normal(0, 3.0, (h, w, 1))
    out = np.clip(a * sh[:, :, None] * warm[None, None, :] + n, 0, 255).astype(np.uint8)
    return Image.fromarray(out)

def grid(im, seed):
    # niebieska kratka zeszytowa (co 20 px, RGB (170, 200, 235)); tusz leży na kratce (minimum)
    a = np.asarray(im, dtype=np.uint8).copy()
    h, w, _ = a.shape
    step = 20
    ox, oy = (seed % step), ((seed // 7) % step)
    bg = np.full_like(a, 255)
    col = np.array([170, 200, 235], dtype=np.uint8)
    bg[oy::step, :] = col
    bg[:, ox::step] = col
    return Image.fromarray(np.minimum(a, bg))

def dots(im, seed):
    # kremowy papier (248, 246, 238) + regularne jasnoszare kropki ~195 co 18 px (jak zeszyt-mateusza)
    a = np.asarray(im, dtype=np.float32)
    h, w, _ = a.shape
    paper = np.array([248 / 255, 246 / 255, 238 / 255], dtype=np.float32)
    a = np.clip(a * paper[None, None, :], 0, 255).astype(np.uint8)
    step = 18
    ox, oy = (seed % step), ((seed // 11) % step)
    yy, xx = np.mgrid[0:h, 0:w]
    dy = np.minimum((yy - oy) % step, step - ((yy - oy) % step))
    dx = np.minimum((xx - ox) % step, step - ((xx - ox) % step))
    mask = (dx * dx + dy * dy) <= 2.25  # promień 1,5 px
    bg = np.full_like(a, 255)
    bg[mask] = np.array([195, 193, 186], dtype=np.uint8)
    return Image.fromarray(np.minimum(a, bg))

LEVELS = {
    'clean': lambda im, s: im,
    'blur08': lambda im, s: im.filter(ImageFilter.GaussianBlur(0.8)),
    'blur15': lambda im, s: im.filter(ImageFilter.GaussianBlur(1.5)),
    'blur25': lambda im, s: im.filter(ImageFilter.GaussianBlur(2.5)),
    'jpeg60': lambda im, s: jpeg(im, 60), 'jpeg30': lambda im, s: jpeg(im, 30), 'jpeg15': lambda im, s: jpeg(im, 15),
    'down2': lambda im, s: down(im, 2), 'down3': lambda im, s: down(im, 3), 'down4': lambda im, s: down(im, 4),
    'noise': lambda im, s: noise(im, 12, s),
    'noise4avg': lambda im, s: noise4avg(im, 12, s),
    'dark': lambda im, s: dark(im),
    'phone': lambda im, s: jpeg(noise(im.filter(ImageFilter.GaussianBlur(0.8)), 8, s), 40),
    'rot6': lambda im, s: rot(im, 6.0, s),
    'persp': lambda im, s: persp(im, 0.06, 3.0, s),
    'shadow': lambda im, s: shadow(im, s),
    'grid': lambda im, s: grid(im, s),
    'dots': lambda im, s: dots(im, s),
}

src, dst, level = Path(sys.argv[1]), Path(sys.argv[2]), sys.argv[3]
dst.mkdir(parents=True, exist_ok=True)
for f in sorted(src.glob('*.png')):
    random.seed(f.stem)  # powtarzalnie: to samo ziarno dla tego samego wzoru
    LEVELS[level](Image.open(f).convert('RGB'), random.randrange(2**32)).save(dst / f.name)
