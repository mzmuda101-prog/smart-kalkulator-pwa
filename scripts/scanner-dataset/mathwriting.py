#!/usr/bin/env python3
"""MathWriting (Google, CC BY-NC-SA 4.0) -> paczki kresek do generatora danych (etap B skanera, B3a).

Archiwum .tgz czytane strumieniem: bez rozpakowania na dysk i bez ścieżek z archiwum (dane pobrane = niezaufane; InkML
parsowany wyrażeniami regularnymi, nie parserem XML). Każdy podział (train, valid, test, synthetic, symbols) -> paczki po
SHARD wzorów w <out>/<podział>-NNN.npz (same liczby, bez pickle) + <podział>-NNN.json (identyfikatory, etykiety, sposób powstania).
Kreski: punkty (x, y) int16 przesunięte do (0, 0) wzoru; stroke_ends = koniec każdej kreski w points, sample_ends = koniec
każdego wzoru w liście kresek. Czas (T) pomijamy: do rysowania niepotrzebny. Pliki symbols.jsonl i synthetic-bboxes.jsonl
(ramki znaków do składania linijek) kopiowane obok.

Użycie (venv ~/.venvs/paddle-onnx):
  python -I scripts/scanner-dataset/mathwriting.py pack <archiwum.tgz> <out> [--splits train,valid] [--limit N]
  python -I scripts/scanner-dataset/mathwriting.py show <out> <podział> <nr> <plik.png>
"""
import html
import json
import re
import sys
import tarfile
from pathlib import Path

import numpy as np

SHARD = 10000
SPLITS = ("train", "valid", "test", "synthetic", "symbols")
ANN = re.compile(r'<annotation type="(\w+)">(.*?)</annotation>', re.S)
TRACE = re.compile(r"<trace\b[^>]*>(.*?)</trace>", re.S)


def parse_inkml(text):
    """InkML -> (adnotacje: dict, kreski: lista tablic float (n, 2))."""
    ann = {k: html.unescape(v) for k, v in ANN.findall(text)}
    strokes = []
    for body in TRACE.findall(text):
        pts = [p.split() for p in body.strip().split(",") if p.strip()]
        arr = np.array([[float(q[0]), float(q[1])] for q in pts], dtype=np.float64)
        if len(arr):
            strokes.append(arr)
    return ann, strokes


def quantize(strokes):
    """Kreski -> int16 od (0, 0); zbyt duże wzory zmniejszone proporcjonalnie (rysowanie i tak skaluje). Zwraca (kreski, skala)."""
    allp = np.concatenate(strokes)
    lo = allp.min(axis=0)
    span = float((allp - lo).max()) or 1.0
    k = min(1.0, 32000.0 / span)
    return [np.rint((s - lo) * k).astype(np.int16) for s in strokes], k


class ShardWriter:
    def __init__(self, out, split):
        self.out, self.split, self.n_shard, self.total = Path(out), split, 0, 0
        self._reset()

    def _reset(self):
        self.points, self.stroke_ends, self.sample_ends, self.meta = [], [], [], []
        self.n_points = self.n_strokes = 0

    def add(self, ann, strokes):
        q, k = quantize(strokes)
        for s in q:
            self.points.append(s)
            self.n_points += len(s)
            self.stroke_ends.append(self.n_points)
        self.n_strokes += len(q)
        self.sample_ends.append(self.n_strokes)
        # symbols/ nie mają normalizedLabel — wtedy label (tak mówi readme)
        self.meta.append({"id": ann.get("sampleId", ""), "label": ann.get("normalizedLabel") or ann.get("label", ""),
                          "how": ann.get("inkCreationMethod", ""), "scale": round(k, 6)})
        if len(self.meta) >= SHARD:
            self.flush()

    def flush(self):
        if not self.meta:
            return
        base = self.out / f"{self.split}-{self.n_shard:03d}"
        np.savez_compressed(f"{base}.npz", points=np.concatenate(self.points),
                            stroke_ends=np.array(self.stroke_ends, dtype=np.int64),
                            sample_ends=np.array(self.sample_ends, dtype=np.int64))
        Path(f"{base}.json").write_text(json.dumps(self.meta, ensure_ascii=False))
        self.total += len(self.meta)
        self.n_shard += 1
        self._reset()


def pack(tgz, out, splits=SPLITS, limit=0):
    out = Path(out)
    out.mkdir(parents=True, exist_ok=True)
    writers = {s: ShardWriter(out, s) for s in splits}
    seen = {s: 0 for s in splits}
    with tarfile.open(tgz, "r|gz") as tar:
        for m in tar:
            if not m.isfile():
                continue
            parts = m.name.split("/")
            name = parts[-1]
            if name in ("symbols.jsonl", "synthetic-bboxes.jsonl"):
                (out / name).write_bytes(tar.extractfile(m).read())
                continue
            if len(parts) < 2 or parts[-2] not in writers or not name.endswith(".inkml"):
                continue
            split = parts[-2]
            if limit and seen[split] >= limit:
                continue
            ann, strokes = parse_inkml(tar.extractfile(m).read().decode("utf-8"))
            if not strokes:
                continue
            writers[split].add(ann, strokes)
            seen[split] += 1
            if sum(seen.values()) % 20000 == 0:
                print("  " + ", ".join(f"{s} {n}" for s, n in seen.items()), flush=True)
    for w in writers.values():
        w.flush()
    counts = {s: w.total for s, w in writers.items()}
    (out / "counts.json").write_text(json.dumps(counts))
    return counts


def read_shard(npz):
    """Paczka -> lista (meta, kreski int16). Bez pickle: etykiety w .json obok."""
    npz = Path(npz)
    meta = json.loads(npz.with_suffix(".json").read_text())
    with np.load(npz, allow_pickle=False) as z:
        pts, se, sa = z["points"], z["stroke_ends"], z["sample_ends"]
    strokes = np.split(pts, se[:-1])
    samples = np.split(np.arange(len(se)), sa[:-1])
    return [(m, [strokes[i] for i in idx]) for m, idx in zip(meta, samples)]


def show(out, split, nr, png):
    """Jeden wzór jako obraz (podgląd do sprawdzenia oka)."""
    from PIL import Image, ImageDraw
    nr = int(nr)
    meta, strokes = read_shard(Path(out) / f"{split}-{nr // SHARD:03d}.npz")[nr % SHARD]
    allp = np.concatenate(strokes)
    k = 400.0 / max(1, allp[:, 1].max())
    w = int(allp[:, 0].max() * k) + 20
    im = Image.new("L", (max(w, 40), 420), 255)
    d = ImageDraw.Draw(im)
    for s in strokes:
        d.line([(float(x) * k + 10, float(y) * k + 10) for x, y in s], fill=0, width=3)
    im.save(png)
    print(meta["label"])


if __name__ == "__main__":
    a = sys.argv[1:]
    opt = {x.split("=")[0]: x.split("=", 1)[1] for x in a if x.startswith("--")}
    pos = [x for x in a if not x.startswith("--")]
    if pos[:1] == ["pack"] and len(pos) == 3:
        c = pack(pos[1], pos[2], tuple(opt.get("--splits", ",".join(SPLITS)).split(",")), int(opt.get("--limit", "0")))
        print("gotowe:", c)
    elif pos[:1] == ["show"] and len(pos) == 5:
        show(*pos[1:])
    else:
        print(__doc__)
        sys.exit(2)
