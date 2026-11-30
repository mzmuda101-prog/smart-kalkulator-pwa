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
}

src, dst, level = Path(sys.argv[1]), Path(sys.argv[2]), sys.argv[3]
dst.mkdir(parents=True, exist_ok=True)
for f in sorted(src.glob('*.png')):
    random.seed(f.stem)  # powtarzalnie: to samo ziarno dla tego samego wzoru
    LEVELS[level](Image.open(f).convert('RGB'), random.randrange(2**32)).save(dst / f.name)
