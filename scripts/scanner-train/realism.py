"""Sprawdzian realizmu generatora (B3c): sztuczne obrazy vs prawdziwe zdjęcia (arkusz-01-ramki, obce-01) na dwa sposoby.
1) Texo bazowe czyta te same obrazy tą samą ścieżką (kod apki + MPS); porównanie CER ogółem, w koszykach długości wzoru i z wagami długości zbioru prawdziwego.
2) Statystyki obrazów po obróbce apki (to, co widzi model) i surowych: jasność, kontrast, tusz, ostrość.
Lekko: nice 10, jeden proces. Użycie: python -I realism.py [--n 300] [--out plik.json]"""
import argparse
import json
import os
import sys
import tempfile
from pathlib import Path

import numpy as np
import torch

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import build  # noqa: E402
import compose  # noqa: E402
import evaluate as E  # noqa: E402
import kartka  # noqa: E402
import texo as T  # noqa: E402
from prepclient import Prep, unpack  # noqa: E402

BINS = [(0, 8), (9, 16), (17, 30), (31, 999)]


def synth(n, seed, clean_all=False):
    class A:
        pass
    A.n, A.valid, A.seed, A.mateusz = max(n * 2, 400), 0, seed, 0.04
    with tempfile.TemporaryDirectory() as d:
        train, _ = build.plan(A, Path(d))
    bank = compose.Bank()
    ims, labs, src = [], [], []
    for it in train:
        if len(ims) >= n:
            break
        if it["src"] in ("mw", "syn"):
            sp, sh, ix = it["id"].split(":")
            _m, st = build.load_mw(sp, int(sh))[int(ix)]
            strokes, masks = [s.astype(float) for s in st], []
        else:
            c = compose.compose(it["seed"], bank, mateusz=it["src"] == "school-m")
            if c is None:
                continue
            strokes, masks = c["strokes"], c["masks"]
        rr = np.random.default_rng(it["seed"] + 7)
        im, _ = kartka.render(strokes, it["seed"], clean=clean_all or bool(rr.random() < (0.2 if it["src"] != "syn" else 0.5)), masks=masks)
        ims.append(im)
        labs.append(it["norm"])
        src.append(it["src"])
    return ims, labs, src


def real(name):
    d = E.fixture_dir(name)
    man = json.loads((d / "manifest.json").read_text())
    from PIL import Image
    return [Image.open(d / m["file"]).convert("RGB") for m in man], [m["latex"] for m in man]


def raw_stats(im):
    g = np.asarray(im.convert("L"), np.float32)
    p2, p50, p95 = np.percentile(g, [2, 50, 95])
    return {"jasnosc_tla": float(p50), "kontrast_tusz_tlo": float(p50 - p2), "std": float(g.std())}  # tło = mediana, tusz = najciemniejsze 2% (nie zależy od udziału tuszu)


def prep_stats(u8):
    g = u8.astype(np.float32)
    ink = g < 128
    gx, gy = np.abs(np.diff(g, axis=1))[:-1], np.abs(np.diff(g, axis=0))[:, :-1]
    grad = np.hypot(gx, gy)
    edge = grad > 20
    return {"srednia": float(g.mean()), "tusz_udzial": float(ink.mean()), "tusz_ciemnosc": float(g[ink].mean()) if ink.any() else 255.0,
            "ostrosc_krawedzi": float(grad[edge].mean()) if edge.any() else 0.0, "laplace_var": float(np.var(g[1:-1, 1:-1] * 4 - g[:-2, 1:-1] - g[2:, 1:-1] - g[1:-1, :-2] - g[1:-1, 2:]))}


def summarize(stats):
    keys = stats[0].keys()
    return {k: {"mediana": float(np.median([s[k] for s in stats])), "p10": float(np.percentile([s[k] for s in stats], 10)), "p90": float(np.percentile([s[k] for s in stats], 90))} for k in keys}


def per_sample_cer(labels, reads):
    out = []
    for a, b in zip(labels, reads):
        s = E.score([a], [b])
        out.append((s["cer"] * s["tokens"], s["tokens"]))
    return out  # (błędy, tokeny) na próbkę


def binned(es, ntok):
    res = []
    for lo, hi in BINS:
        idx = [i for i, t in enumerate(ntok) if lo <= t <= hi]
        res.append({"n": len(idx), "err": sum(es[i][0] for i in idx), "tok": sum(es[i][1] for i in idx)})
    return res


def kind(tokens):
    t = set(tokens.split()) if isinstance(tokens, str) else set(tokens)
    return "ułamek" if "\\frac" in t else "pierwiastek" if "\\sqrt" in t else "potęga/indeks" if ("^" in t or "_" in t) else "proste"


def kind_raw(label):
    return "ułamek" if "\\frac" in label else "pierwiastek" if "\\sqrt" in label else "potęga/indeks" if ("^" in label or "_" in label) else "proste"


def cer(b):
    return b["err"] / b["tok"] if b["tok"] else float("nan")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--n", type=int, default=300)
    ap.add_argument("--seed", type=int, default=11)
    ap.add_argument("--out")
    a = ap.parse_args()
    os.nice(10)
    dev = T.device()
    model = T.Texo.pretrained().to(dev).eval()
    sets = {}
    ims, labs, src = synth(a.n, a.seed)
    sets["sztuczne"] = (ims, labs)
    for nm in ("arkusz-01-ramki", "obce-01"):
        sets[nm] = real(nm)
    res = {}
    for nm, (ims, labs) in sets.items():
        raw = [raw_stats(i) for i in ims]
        with Prep() as p:
            blobs = p.blobs(ims)
        u8 = np.stack([unpack(b) for b in blobs])
        reads = E.read_all(model, u8, dev)
        es = per_sample_cer(labs, reads)
        ntok = [len(l.split()) if nm == "sztuczne" else E.score([l], [l])["tokens"] for l in labs]
        r = {"n": len(labs), "cer": sum(e[0] for e in es) / sum(e[1] for e in es), "bins": binned(es, ntok), "surowe": summarize(raw), "po_obrobce": summarize([prep_stats(u) for u in u8]),
             "exact": float(np.mean([e[0] == 0 for e in es]))}
        if nm == "sztuczne":
            r["per_src"] = {s: {"n": sum(x == s for x in src), "cer": sum(e[0] for e, x in zip(es, src) if x == s) / max(sum(e[1] for e, x in zip(es, src) if x == s), 1)} for s in set(src)}
        kk = {}
        for l, e in zip(labs, es):
            x = kk.setdefault(kind_raw(l), [0, 0, 0]); x[0] += e[0]; x[1] += e[1]; x[2] += 1
        r["rodzaje"] = {k: {"n": v[2], "cer": v[0] / max(v[1], 1)} for k, v in kk.items()}
        if nm == "sztuczne":  # te same kreski, tablet (czysty obraz): ile dokłada sam aparat
            ci, cl, _ = synth(a.n, a.seed, clean_all=True)
            with Prep() as p:
                cu = np.stack([unpack(x) for x in p.blobs(ci)])
            ce = per_sample_cer(cl, E.read_all(model, cu, dev))
            r["cer_ten_sam_zestaw_czysty"] = sum(e[0] for e in ce) / sum(e[1] for e in ce)
            print(f"  te same kreski w czystym obrazie: CER {100 * r['cer_ten_sam_zestaw_czysty']:.1f}%", flush=True)
        res[nm] = r
        print(f"{nm}: n={r['n']} CER={100 * r['cer']:.1f}%  bez błędu {100 * r['exact']:.0f}%", flush=True)
    syn = res["sztuczne"]
    for nm in ("arkusz-01-ramki", "obce-01"):
        rb = res[nm]["bins"]
        w = sum(b["n"] for b in rb)
        # sztuczne z wagami koszyków długości zbioru prawdziwego
        num = den = 0.0
        for sb, b in zip(syn["bins"], rb):
            if sb["tok"]:
                num += (b["n"] / w) * cer(sb)
                den += b["n"] / w
        res[nm]["cer_sztucznych_z_wagami_dlugosci"] = num / den if den else None
        print(f"{nm}: CER {100 * res[nm]['cer']:.1f}% vs sztuczne z wagami długości {100 * num / den:.1f}%  (różnica {100 * (num / den - res[nm]['cer']):+.1f} pp)", flush=True)
        print("   koszyki (długość tokenów): " + "; ".join(f"{lo}-{hi}: {100 * cer(b):.0f}% (n={b['n']}) vs sztuczne {100 * cer(s):.0f}% (n={s['n']})" for (lo, hi), b, s in zip(BINS, rb, syn["bins"])))
    for nm in sets:
        print("rodzaje", nm.ljust(16), "; ".join(f"{k}: {100 * v['cer']:.0f}% (n={v['n']})" for k, v in sorted(res[nm]["rodzaje"].items())))
    print("sztuczne wg źródła:", {k: f"{100 * v['cer']:.0f}% (n={v['n']})" for k, v in syn["per_src"].items()})
    for k in ("surowe", "po_obrobce"):
        print(k)
        for nm in sets:
            print("  ", nm.ljust(16), " ".join(f"{m}={v['mediana']:.1f}[{v['p10']:.0f}-{v['p90']:.0f}]" for m, v in res[nm][k].items()))
    if a.out:
        Path(a.out).write_text(json.dumps(res, indent=1))


if __name__ == "__main__":
    main()
