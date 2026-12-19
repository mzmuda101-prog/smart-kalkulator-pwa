#!/usr/bin/env python3
"""Zbiory kontrolne skanera spoza arkusza (etap B): lista etykiet do wyboru próbki i zapis obrazów z manifestem.

  dump <źródło> <etykiety.json>                  -> [{id, label}] dla całego źródła (wybór w zakresie apki: node labels.mjs filter)
  render <źródło> <wybrane.json> <folder>        -> <folder>/<id>.png|jpg + manifest.json [{id, file, latex, sha256}]
  arkusz <folder>                                -> wycinki idealnych ramek arkusz-01 (ze wzorca scanner-doc/arkusz-01.tsv) jako zbiór do read-set.mjs
                                                    (etykiety z arkusz-01.json + nadpisania pisma z scanner-doc/arkusz-01.latex.json)
Źródła: mw-test (MathWriting test, kreski -> obraz), hme-test (HME100K test, zdjęcia), lo-print (latex-ocr full_validation, druk),
lo-hand (latex-ocr synthetic_handwrite_validation). Dane tylko do czytania z ~/datasets; wynik poza gitem (test/fixtures-local).
Użycie: ~/.venvs/paddle-onnx/bin/python -I scripts/scanner-dataset/sets.py ...
"""
import hashlib
import io
import json
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw

sys.path.insert(0, str(Path(__file__).resolve().parent))
import mathwriting as mw  # noqa: E402

DS = Path.home() / "datasets"
PARQ = {"hme-test": DS / "hme100k/test.parquet", "lo-print": DS / "latex-ocr/full_validation.parquet",
        "lo-hand": DS / "latex-ocr/synthetic_handwrite_validation.parquet"}


def parquet_rows(src):
    import pyarrow.parquet as pq
    t = pq.read_table(PARQ[src])
    for i, x in enumerate(t.to_pylist()):
        label = x["text"] if "text" in x else x["label"]
        rid = Path(x["image_path"].replace("\\", "/")).stem if x.get("image_path") else f"{src}-{i:05d}"
        yield rid, label, x["image"]["bytes"]


def mw_rows():
    for shard in sorted((DS / "mathwriting/packs").glob("test-*.npz")):
        for i, (meta, strokes) in enumerate(mw.read_shard(shard)):
            yield f"mw-{shard.stem[-3:]}-{i:05d}", meta["label"], strokes


def draw(strokes, h=160, width=3, pad=24, ss=3):
    """Kreski -> czarny tusz na białym, wysokość ~h px (jak wycinek linijki), wygładzone nadpróbkowaniem."""
    allp = np.concatenate(strokes).astype(np.float64)
    lo, span = allp.min(axis=0), (allp.max(axis=0) - allp.min(axis=0))
    k = min(h / max(span[1], 1.0), 1800 / max(span[0], 1.0))
    W, H = int(span[0] * k) + 2 * pad, int(span[1] * k) + 2 * pad
    im = Image.new("L", (W * ss, H * ss), 255)
    d = ImageDraw.Draw(im)
    for s in strokes:
        pts = [((float(x) - lo[0]) * k + pad) * ss for x in s[:, 0]], [((float(y) - lo[1]) * k + pad) * ss for y in s[:, 1]]
        xy = list(zip(*pts))
        if len(xy) == 1:
            xy = xy * 2
        d.line(xy, fill=0, width=width * ss, joint="curve")
    return im.resize((W, H), Image.LANCZOS)


def arkusz(out):
    root = Path(__file__).resolve().parents[2]
    tsv = (root / "test/fixtures-local/scanner-doc/arkusz-01.tsv").read_text(encoding="utf8").split("\n")
    photos = sorted(p for p in (root / "test/fixtures-local/arkusz-01/zdjecia").iterdir() if p.suffix.lower() in (".jpg", ".jpeg", ".png"))
    lat = {i["id"]: i["latex"] for i in json.loads((root / "scripts/scanner-dataset/arkusz-01.json").read_text())["items"]}
    lat.update(json.loads((root / "test/fixtures-local/scanner-doc/arkusz-01.latex.json").read_text()))
    out = Path(out); out.mkdir(parents=True, exist_ok=True)
    man, cache = [], {}
    for l in tsv:
        c = l.split("\t")
        if l.startswith("#") or len(c) < 8 or not c[3] or c[3].startswith("h"):
            continue
        n = int(c[0]); wid, take = c[7].split(" ")[:2]
        if n not in cache:
            cache[n] = Image.open(photos[n - 1]).convert("RGB")
        im = cache[n]; x, y, w, h = (float(v) for v in c[3].split(","))
        crop = im.crop((int(x * im.width), int(y * im.height), int((x + w) * im.width), int((y + h) * im.height)))
        rid = f"{wid}-{take}"
        buf = io.BytesIO(); crop.save(buf, "PNG"); data = buf.getvalue()
        (out / f"{rid}.png").write_bytes(data)
        man.append({"id": rid, "file": f"{rid}.png", "latex": lat[wid], "sha256": hashlib.sha256(data).hexdigest()})
    (out / "manifest.json").write_text(json.dumps(man, ensure_ascii=False, indent=0))
    print(f"arkusz-01: {len(man)} wycinków -> {out}")


def main(a):
    if len(a) == 2 and a[0] == "arkusz":
        return arkusz(a[1])
    if len(a) == 3 and a[0] == "dump":
        src, out = a[1], a[2]
        rows = [{"id": r[0], "label": r[1]} for r in (mw_rows() if src == "mw-test" else parquet_rows(src))]
        Path(out).write_text(json.dumps(rows, ensure_ascii=False))
        print(f"{src}: {len(rows)} etykiet -> {out}")
    elif len(a) == 4 and a[0] == "render":
        src, sel, out = a[1], {r["id"]: r["label"] for r in json.loads(Path(a[2]).read_text())}, Path(a[3])
        out.mkdir(parents=True, exist_ok=True)
        man = []
        for rid, label, data in (mw_rows() if src == "mw-test" else parquet_rows(src)):
            if rid not in sel:
                continue
            if src == "mw-test":
                buf = io.BytesIO(); draw(data).save(buf, "PNG"); data, ext = buf.getvalue(), "png"
            else:
                ext = "jpg" if data[:2] == b"\xff\xd8" else "png"
            (out / f"{rid}.{ext}").write_bytes(data)
            man.append({"id": rid, "file": f"{rid}.{ext}", "latex": label, "sha256": hashlib.sha256(data).hexdigest()})
        (out / "manifest.json").write_text(json.dumps(man, ensure_ascii=False, indent=0))
        print(f"{src}: {len(man)} obrazów -> {out}")
    else:
        print(__doc__); sys.exit(2)


if __name__ == "__main__":
    main(sys.argv[1:])
