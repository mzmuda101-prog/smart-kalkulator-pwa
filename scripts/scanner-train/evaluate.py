"""B3c: ocena po próbie. Te same obrazy (przez kod apki, prep.mjs) i ten sam odczyt dla Texo bazowego i dla punktu kontrolnego, na pięciu zbiorach
pomiarowych, z porównaniem do progów sukcesu. Miara: CER na tokenach LaTeX (jak scripts/scanner-dataset/score.mjs).
Użycie: python -I evaluate.py --ckpt RUN/model-final.pt [--limit N] [--out RUN/ocena.md]   (bez --ckpt: tylko baza)
Nie liczy `npm run bench:scanner --full` (cicho złe): to wymaga eksportu do ONNX i przebiegu w przeglądarce, osobny krok po próbie."""
import argparse
import json
import subprocess
import sys
import time
from pathlib import Path

import numpy as np
import torch
from PIL import Image

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
sys.path.insert(0, str(HERE))
import texo as T  # noqa: E402
from prepclient import Prep, unpack  # noqa: E402

SETS = ["arkusz-01-ramki", "obce-01", "mathwriting-test-1000", "latexocr-reczne", "latexocr-druk"]
# progi sukcesu (raport z PR #15) i pomiar Texo w apce (idealna ramka) do porównania
THRESH = {"arkusz-01-ramki": 18.0, "obce-01": 7.7, "mathwriting-test-1000": 25.2, "latexocr-druk": 7.0}
APP_TEXO = {"arkusz-01-ramki": 25.0, "obce-01": 7.7, "mathwriting-test-1000": 24.2, "latexocr-reczne": 24.7, "latexocr-druk": 6.5}


def fixture_dir(name):
    for r in (ROOT, Path(subprocess.run(["git", "rev-parse", "--git-common-dir"], cwd=ROOT, capture_output=True, text=True).stdout.strip()).resolve().parent):
        d = r / "test/fixtures-local" / name
        if (d / "manifest.json").exists():
            return d
    raise SystemExit(f"brak zbioru {name} w test/fixtures-local (ani w głównym repo)")


def prepped(name, limit):
    d = fixture_dir(name)
    man = json.loads((d / "manifest.json").read_text())[:limit or None]
    ims = [Image.open(d / m["file"]).convert("RGB") for m in man]
    with Prep() as p:
        blobs = p.blobs(ims)
    return [m["latex"] for m in man], np.stack([unpack(b) for b in blobs])


def read_all(model, u8, dev, bs=32):
    out = []
    voc = T.vocab()
    for i in range(0, len(u8), bs):
        for ids, _ in model.greedy(torch.from_numpy(u8[i:i + bs]).to(dev)):
            out.append(T.to_latex(ids, voc))
    return out


def score(labels, reads):
    r = subprocess.run(["node", str(HERE / "score-preds.mjs")], input=json.dumps([{"label": a, "read": b} for a, b in zip(labels, reads)]), capture_output=True, text=True, check=True)
    return json.loads(r.stdout)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--ckpt", help="model-final.pt albo ckpt.pt")
    ap.add_argument("--limit", type=int, default=0)
    ap.add_argument("--out")
    ap.add_argument("--base-cache", help="plik JSON z odczytami bazy (oszczędza czas przy kolejnych ocenach)")
    a = ap.parse_args()
    dev = T.device()
    base = T.Texo.pretrained().to(dev).eval()
    new = None
    if a.ckpt:
        sd = torch.load(a.ckpt, map_location="cpu")
        new = T.Texo().to(dev).eval()
        new.load_state_dict(sd["model"] if "model" in sd else sd)
    cache = json.loads(Path(a.base_cache).read_text()) if a.base_cache and Path(a.base_cache).exists() else {}
    res = {}
    for name in SETS:
        t = time.time()
        labels, u8 = prepped(name, a.limit)
        if name not in cache or len(cache[name]) != len(labels):
            cache[name] = read_all(base, u8, dev)
        res[name] = {"n": len(labels), "baza": score(labels, cache[name])}
        if new:
            reads = read_all(new, u8, dev)
            res[name]["nowy"] = score(labels, reads)
            res[name]["przyklady"] = [{"label": l, "baza": b, "nowy": n} for l, b, n in list(zip(labels, cache[name], reads))[:8]]
        print(f"{name}: {len(labels)} obrazów, {time.time() - t:.0f}s", flush=True)
    if a.base_cache:
        Path(a.base_cache).write_text(json.dumps(cache))
    rows = ["| zbiór | n | Texo w apce | baza (ta sama ścieżka) | po douczaniu | próg | werdykt |", "|---|---|---|---|---|---|---|"]
    ok = {}
    for name in SETS:
        r = res[name]
        b = 100 * r["baza"]["cer"]
        n = 100 * r["nowy"]["cer"] if "nowy" in r else None
        th = THRESH.get(name)
        v = "-" if n is None or th is None else ("OK" if n <= th else "za mało")
        ok[name] = v == "OK"
        rows.append(f"| {name} | {r['n']} | {APP_TEXO[name]:.1f}% | {b:.1f}% | {'-' if n is None else f'{n:.1f}%'} | {'-' if th is None else f'≤ {th}%'} | {v} |")
    gen = ok.get("arkusz-01-ramki") and ok.get("obce-01")
    txt = "\n".join(rows) + f"\n\nWarunek główny (arkusz-01 ORAZ obce-01 razem poniżej progu): {'SPEŁNIONY' if gen else 'NIE spełniony'}." \
        + "\nNie ocenione tu: cicho złe z `bench:scanner --full` (≤ 37 bez drugiego modelu), czas odczytu ~1 s na telefonie i rozmiar po eksporcie (cel ~100 MB)."
    print("\n" + txt)
    if a.out:
        Path(a.out).write_text(txt + "\n")
        Path(a.out).with_suffix(".json").write_text(json.dumps(res, ensure_ascii=False, indent=1))


if __name__ == "__main__":
    main()
