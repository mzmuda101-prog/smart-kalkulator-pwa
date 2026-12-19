"""Arkusz porównawczy: 20 obrazów syntetycznych (lewa połowa) i 20 prawdziwych (prawa: 10 z arkusza-01, 10 z obce-01) obok siebie, do oceny okiem,
czy generator jest podobny do prawdziwych zdjęć. Zdjęcia z arkusza nie idą do gita: zapisz wynik poza repo.
Użycie: python -I sheet.py <plik.png> [--seed 1]"""
import json
import sys
import tempfile
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import build  # noqa: E402
import compose  # noqa: E402
import evaluate  # noqa: E402
import kartka  # noqa: E402

TILE = (300, 96)


def fit(im, label):
    im = im.convert("RGB")
    s = min(TILE[0] / im.width, TILE[1] / im.height)
    im = im.resize((max(1, int(im.width * s)), max(1, int(im.height * s))), Image.LANCZOS)
    t = Image.new("RGB", TILE, (255, 255, 255))
    t.paste(im, ((TILE[0] - im.width) // 2, (TILE[1] - im.height) // 2))
    ImageDraw.Draw(t).text((3, 2), label, fill=(200, 0, 0))
    return t


def main():
    out = sys.argv[1]
    seed = int(sys.argv[sys.argv.index("--seed") + 1]) if "--seed" in sys.argv else 1

    class A:
        n, valid, seed, mateusz = 400, 0, 0, 0.04
    A.seed = seed
    with tempfile.TemporaryDirectory() as d:
        train, _ = build.plan(A, Path(d))
    bank = compose.Bank()
    quota = {"mw": 8, "syn": 4, "school": 6, "school-m": 2}
    syn = []
    for it in train:
        if quota[it["src"]] <= 0:
            continue
        if it["src"] in ("mw", "syn"):
            split, shard, idx = it["id"].split(":")
            _m, st = build.load_mw(split, int(shard))[int(idx)]
            strokes, masks = [s.astype(float) for s in st], []
        else:
            c = compose.compose(it["seed"], bank, mateusz=it["src"] == "school-m")
            if c is None:
                continue
            strokes, masks = c["strokes"], c["masks"]
        rr = np.random.default_rng(it["seed"] + 7)
        im, _ = kartka.render(strokes, it["seed"], clean=bool(rr.random() < (0.2 if it["src"] != "syn" else 0.5)), masks=masks)
        syn.append(fit(im, it["src"]))
        quota[it["src"]] -= 1
    real = []
    for name, k in (("arkusz-01-ramki", 10), ("obce-01", 10)):
        d = evaluate.fixture_dir(name)
        man = json.loads((d / "manifest.json").read_text())
        for m in man[:: max(1, len(man) // k)][:k]:
            real.append(fit(Image.open(d / m["file"]), name))
    cols = 2
    rows = 10
    sheet = Image.new("RGB", (TILE[0] * cols * 2 + 12, TILE[1] * rows), (120, 120, 120))
    for i, t in enumerate(syn[:20]):
        sheet.paste(t, ((i % cols) * TILE[0], (i // cols) * TILE[1]))
    for i, t in enumerate(real[:20]):
        sheet.paste(t, (TILE[0] * cols + 12 + (i % cols) * TILE[0], (i // cols) * TILE[1]))
    sheet.save(out)
    print(f"{len(syn)} syntetycznych (lewo) + {len(real)} prawdziwych (prawo) -> {out}")


if __name__ == "__main__":
    main()
