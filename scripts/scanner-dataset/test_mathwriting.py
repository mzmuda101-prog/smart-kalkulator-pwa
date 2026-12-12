#!/usr/bin/env python3
"""Sprawdzian mathwriting.py na wycinku MathWriting (1,6 MB, po 100 wzorów w podziale).

Użycie: ~/.venvs/paddle-onnx/bin/python -I scripts/scanner-dataset/test_mathwriting.py [~/datasets/mathwriting/mathwriting-2024-excerpt.tgz]
"""
import sys
import tarfile
import tempfile
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent))
import mathwriting as mw  # noqa: E402

tgz = Path(sys.argv[1] if len(sys.argv) > 1 else Path.home() / "datasets/mathwriting/mathwriting-2024-excerpt.tgz")

# wzorzec z archiwum: liczba plików na podział + pierwszy plik każdego podziału w oryginale
want, first = {}, {}
with tarfile.open(tgz, "r|gz") as tar:
    for m in tar:
        p = m.name.split("/")
        if m.isfile() and p[-1].endswith(".inkml") and p[-2] in mw.SPLITS:
            want[p[-2]] = want.get(p[-2], 0) + 1
            if p[-2] not in first:
                first[p[-2]] = mw.parse_inkml(tar.extractfile(m).read().decode("utf-8"))

with tempfile.TemporaryDirectory() as out:
    got = mw.pack(tgz, out)
    assert got == want, (got, want)
    for split, (ann, strokes) in first.items():
        meta, back = mw.read_shard(Path(out) / f"{split}-000.npz")[0]
        assert meta["id"] == ann["sampleId"], (split, meta, ann.get("sampleId"))
        assert meta["label"] == (ann.get("normalizedLabel") or ann["label"]), (split, meta["label"])
        q, _ = mw.quantize(strokes)
        assert len(back) == len(q) and all(np.array_equal(a, b) for a, b in zip(back, q)), split
    assert (Path(out) / "symbols.jsonl").stat().st_size > 0 and (Path(out) / "synthetic-bboxes.jsonl").stat().st_size > 0
    # etykieta z „&lt;” wraca jako „<” (html.unescape), a duży wzór mieści się w int16
    ann, strokes = mw.parse_inkml('<annotation type="normalizedLabel">a&lt;b</annotation><trace>0 0 0, 70000 5 1</trace>')
    q, k = mw.quantize(strokes)
    assert ann["normalizedLabel"] == "a<b" and q[0].max() <= 32000 and k < 1
    print(f"OK: {got}")
