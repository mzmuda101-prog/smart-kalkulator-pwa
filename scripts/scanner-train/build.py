"""B3c: budowa zbioru treningowego. Plan z ziarna (deterministyczny) -> paczki po SHARD obrazów 384x384 (po przejściu przez kod apki, prep.mjs).
Miks: 50% MathWriting train (ręczne kreski), 20% MathWriting synthetic, 30% „szkolne linijki” ze znaków (w tym <= 5% całości znaków Mateusza).
Kontrola wycieku robi block.mjs (etykiety i matematyka ze zbiorów pomiarowych odpadają). Paczka = <out>/train-NNNNN.bin (zlib 384x384 jeden za drugim)
+ .json (id, etykieta, tokeny, źródło, parametry); zapis atomowy, istniejące paczki są pomijane, więc przerwane budowanie wznawia się samo.
Użycie: python -I build.py --out DIR [--n 50000] [--valid 500] [--seed 1] [--workers 4] [--shard 500] [--mateusz 0.04]"""
import argparse
import json
import multiprocessing as mp
import os
import subprocess
import sys
import time
import zlib
from pathlib import Path

import numpy as np

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
sys.path.insert(0, str(HERE))
sys.path.insert(0, str(ROOT / "scripts/scanner-dataset"))
PACKS = Path.home() / "datasets/mathwriting/packs"
SHARD_MW = 10000


def node_filter(rows, tmp, max_dup=1):
    """[{id,label}] -> [{id,label,norm,ids}] po zakresie apki, słowniku, wycieku i duplikatach."""
    tmp = Path(tmp)
    tmp.parent.mkdir(parents=True, exist_ok=True)
    tmp.write_text(json.dumps(rows))
    out = tmp.with_suffix(".out.json")
    r = subprocess.run(["node", str(HERE / "block.mjs"), "filter", str(tmp), str(out), f"--maxDup={max_dup}"], cwd=ROOT, capture_output=True, text=True)
    if r.returncode:
        raise RuntimeError(r.stderr)
    print("  filtr:", r.stdout.strip(), flush=True)
    return json.loads(out.read_text())


def mw_labels(split, n_shards):
    out = []
    for s in range(n_shards):
        p = PACKS / f"{split}-{s:03d}.json"
        if p.exists():
            out += [{"id": f"{split}:{s}:{i}", "label": m["label"]} for i, m in enumerate(json.loads(p.read_text()))]
    return out


def school_labels(n, seed0):
    import compose
    rows = []
    for i in range(n):
        lab = compose.school_label(seed0 + i)
        if len(lab.split()) >= 5:  # jak w compose(): jednoznakowe „linijki” nie wchodzą
            rows.append({"id": f"school:{seed0 + i}", "label": lab})
    return rows


def plan(args, work):
    """Lista pozycji (kolejność wymieszana): {id, src, label, ids, seed}. Zapis w work/plan.json (ten sam plan przy tych samych argumentach)."""
    pf = work / "plan.json"
    key = {"n": args.n, "valid": args.valid, "seed": args.seed, "mateusz": args.mateusz}
    if pf.exists():
        d = json.loads(pf.read_text())
        if d["key"] == key:
            return d["train"], d["valid"]
    rng = np.random.default_rng(args.seed)
    n_h, n_s = int(args.n * 0.5), int(args.n * 0.2)
    n_sc = args.n - n_h - n_s
    items = []

    def take(rows, need, src, over, max_dup=1):
        """over=None: kandydaci z całego podziału (tasowani), potem tyle, ile potrzeba; max_dup: ile próbek tego samego wzoru (różne osoby)."""
        idx = rng.permutation(len(rows))
        if over:
            idx = idx[: int(need * over)]
        sub = node_filter([rows[i] for i in idx], work / f"cand-{src}.json", max_dup)
        if len(sub) < need:
            print(f"  UWAGA: {src}: tylko {len(sub)} z {need}", flush=True)
        return sub[:need]

    tr = take(mw_labels("train", 23), n_h, "mw", None if n_h >= 5000 else 8, max_dup=4)  # mały plan (testy): nie filtruj całego podziału
    sy = take(mw_labels("synthetic", 40), n_s, "syn", 3.2)
    sc = take(school_labels(int(n_sc * 3), 10_000_000 + args.seed * 1_000_000), n_sc, "school", 3.0)
    # gdy któreś źródło nie wystarcza, wszystkie maleją proporcjonalnie (miks 50/20/30 zostaje)
    k = min(1.0, len(tr) / n_h, len(sy) / n_s, len(sc) / n_sc)
    if k < 1.0:
        print(f"  UWAGA: zbiór zmniejszony do {k:.0%} planu, żeby zachować miks 50/20/30", flush=True)
        tr, sy, sc = tr[:int(n_h * k)], sy[:int(n_s * k)], sc[:int(n_sc * k)]
    # rozkład Mateusza: wybrane linijki szkolne z rastrami znaków (<= args.mateusz całości)
    n_m = int((len(tr) + len(sy) + len(sc)) * args.mateusz)
    for i, r in enumerate(tr):
        items.append({**r, "src": "mw", "seed": int(rng.integers(1 << 31))})
    for r in sy:
        items.append({**r, "src": "syn", "seed": int(rng.integers(1 << 31))})
    for i, r in enumerate(sc):
        items.append({**r, "src": "school-m" if i < n_m else "school", "seed": int(r["id"].split(":")[1])})
    order = rng.permutation(len(items))
    items = [items[i] for i in order]
    # monitorowanie: MathWriting valid (ręczne), te same filtry
    va = take(mw_labels("valid", 2), args.valid, "valid", 3.0)
    va = [{**r, "src": "mw", "seed": int(rng.integers(1 << 31))} for r in va]
    pf.write_text(json.dumps({"key": key, "train": items, "valid": va}))
    return items, va


def load_mw(split, shard, cache={}):
    k = (split, shard)
    if k not in cache:
        cache.clear()
        import mathwriting as mw
        cache[k] = mw.read_shard(PACKS / f"{split}-{shard:03d}.npz")
    return cache[k]


def worker(job):
    """Jedna paczka: render + prep + zapis. job = (path_base, items)"""
    base, items = job
    import compose
    import kartka
    from prepclient import Prep
    global _BANK
    try:
        _BANK
    except NameError:
        _BANK = compose.Bank()
    meta, blobs, imgs, keep = [], [], [], []
    for it in items:
        src = it["src"]
        if src in ("mw", "syn"):
            split, shard, idx = it["id"].split(":")
            _m, st = load_mw("train" if split == "train" else split, int(shard), )[int(idx)]
            strokes, masks = [s.astype(float) for s in st], []
        else:
            c = compose.compose(it["seed"], _BANK, mateusz=(src == "school-m"))
            if c is None:
                continue
            strokes, masks = c["strokes"], c["masks"]
        rr = np.random.default_rng(it["seed"] + 7)
        im, prm = kartka.render(strokes, it["seed"], clean=bool(rr.random() < (0.2 if src != "syn" else 0.5)), masks=masks)
        imgs.append(im)
        keep.append((it, prm))
    if not imgs:
        return 0
    with Prep() as prep:
        blobs = prep.blobs(imgs)
    off, pos = [], 0
    for b in blobs:
        off.append(pos)
        pos += len(b)
    tmpb, tmpj = Path(str(base) + ".bin.tmp"), Path(str(base) + ".json.tmp")
    tmpb.write_bytes(b"".join(blobs))
    tmpj.write_text(json.dumps([{"id": it["id"], "src": it["src"], "label": it["norm"], "ids": it["ids"], "off": o, "len": len(b), "prm": prm}
                                for (it, prm), o, b in zip(keep, off, blobs)]))
    os.replace(tmpb, str(base) + ".bin")
    os.replace(tmpj, str(base) + ".json")  # .json ostatni: jego obecność = paczka kompletna
    return len(imgs)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", required=True)
    ap.add_argument("--n", type=int, default=50000)
    ap.add_argument("--valid", type=int, default=500)
    ap.add_argument("--seed", type=int, default=1)
    ap.add_argument("--workers", type=int, default=4)
    ap.add_argument("--shard", type=int, default=500)
    ap.add_argument("--mateusz", type=float, default=0.04)
    ap.add_argument("--project", type=int, default=0, help="wypisz, ile potrwa budowa tylu obrazów przy zmierzonej szybkości")
    a = ap.parse_args()
    out = Path(a.out)
    (out / "work").mkdir(parents=True, exist_ok=True)
    t0 = time.time()
    train, valid = plan(a, out / "work")
    print(f"plan: {len(train)} train + {len(valid)} valid; źródła: {dict((s, sum(1 for x in train if x['src'] == s)) for s in ('mw', 'syn', 'school', 'school-m'))}; {time.time() - t0:.0f}s", flush=True)
    jobs = []
    for name, items in (("valid", valid), ("train", train)):
        for k in range(0, len(items), a.shard):
            base = out / f"{name}-{k // a.shard:05d}"
            if not Path(str(base) + ".json").exists():
                jobs.append((str(base), items[k:k + a.shard]))
    print(f"paczek do zrobienia: {len(jobs)} (po {a.shard})", flush=True)
    done, t1 = 0, time.time()
    with mp.get_context("spawn").Pool(a.workers) as pool:
        for n in pool.imap_unordered(worker, jobs):
            done += n
            el = time.time() - t1
            print(f"  zrobione {done} obrazów, {done / max(el, 1e-9):.1f}/s, koniec za ok. {(sum(len(j[1]) for j in jobs) - done) / max(done / el, 1e-9) / 60:.0f} min", flush=True)
    if a.project and done:
        rate = done / (time.time() - t1)
        print(f"BUDOWA: {rate:.1f} obr/s ({a.workers} procesy) -> {a.project} obrazów = {a.project / rate / 60:.0f} min", flush=True)
    (out / "DONE").write_text(json.dumps({"n": len(train), "valid": len(valid), "args": vars(a)}))
    print(f"gotowe w {(time.time() - t0) / 60:.1f} min", flush=True)


if __name__ == "__main__":
    main()
