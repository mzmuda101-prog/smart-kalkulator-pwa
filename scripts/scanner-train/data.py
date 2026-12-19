"""Czytnik paczek z build.py: <dir>/<prefix>-NNNNN.bin + .json. get(i) -> (obraz uint8 [384,384], tokeny, meta)."""
import json
import zlib
from pathlib import Path

import numpy as np


class Shards:
    def __init__(self, d, prefix="train"):
        self.d = Path(d)
        self.items = []  # (plik .bin, wpis)
        for j in sorted(self.d.glob(f"{prefix}-*.json")):
            self.items += [(j.with_suffix(".bin"), m) for m in json.loads(j.read_text())]

    def __len__(self):
        return len(self.items)

    def get(self, i):
        f, m = self.items[i]
        with open(f, "rb") as fh:
            fh.seek(m["off"])
            blob = fh.read(m["len"])
        return np.frombuffer(zlib.decompress(blob), np.uint8).reshape(384, 384), m["ids"], m


def batch(ds, idx):
    """Indeksy -> (u8 [B,384,384], dane dekodera, etykiety) jako tablice numpy; PAD=1 w danych, -100 w etykietach."""
    imgs, seqs = [], []
    for i in idx:
        u, ids, _ = ds.get(int(i))
        imgs.append(u)
        seqs.append(ids)
    L = max(len(s) for s in seqs) + 1
    dec = np.full((len(seqs), L), 1, np.int64)
    lab = np.full((len(seqs), L), -100, np.int64)
    for k, s in enumerate(seqs):
        dec[k, : len(s) + 1] = [0] + s  # BOS + tokeny
        lab[k, : len(s) + 1] = s + [2]  # tokeny + EOS
    return np.stack(imgs), dec, lab
