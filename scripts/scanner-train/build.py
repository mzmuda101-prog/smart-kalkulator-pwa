"""B3c: budowa zbioru treningowego. Plan z ziarna (deterministyczny) -> paczki po SHARD obrazów 384x384 (po przejściu przez kod apki, prep.mjs).
Miks (MIX): pismo jak w próbie 1 (MathWriting ręczne : syntetyczne : szkolne linijki = 50 : 20 : 30, w tym <= 5% całości znaków Mateusza), pomniejszone o 20% druku:
latex-ocr full_validation (im2latex, CC0; bez zamrożonych 300 i bez walidacji) i szkolne linijki z czcionek (druk.py). Bez druku próba 1 zapomniała druk (CER 5 -> 13%).
Kontrolę wycieku robi block.mjs (etykiety i matematyka ze zbiorów pomiarowych i walidacji odpadają); symbol_gaps() przerywa budowę, gdy w etykietach brakuje
symbolu potrzebnego w szkole. Paczka = <out>/train-NNNNN.bin (zlib 384x384 jeden za drugim) + .json (id, etykieta, tokeny, źródło, parametry); zapis atomowy,
istniejące paczki są pomijane, więc przerwane budowanie wznawia się samo.
Użycie: python -I build.py --out DIR [--valid DIR-Z-valid.py] [--n 50000] [--seed 1] [--workers 4] [--shard 500] [--mateusz 0.04] [--tylko-plan]"""
import argparse
import collections
import json
import multiprocessing as mp
import os
import re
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
MIX = {"mw": 0.40, "syn": 0.16, "school": 0.24, "druk": 0.12, "druk-s": 0.08}
# Symbole szkolne, które baza czyta (odczyty w próbie 1 i słownik Texo), i najmniejszy udział próbek z danym symbolem. Próba 1: \\times i \\div 0 razy,
# % 0,2%, jednostki 0 -> model przestał je pisać. Sprawdza symbol_gaps().
CORE = [*"0123456789", "+", "-", "=", "(", ")", "x", "^", "_", "\\frac", "\\sqrt", "\\cdot", ":", "\\times", "\\div", "."]
SCHOOL = [",", "<", ">", "\\leq", "\\geq", "\\neq", "\\%", "\\sin", "\\cos", "\\tan", "\\ln", "\\log", "\\lim", "\\rarr", "\\infin", "\\pi", "|", "\\sum", "\\int", "\\alpha", "\\beta", "\\pm", "\\prime"]
MIN_CORE, MIN_SCHOOL, MIN_DECIMAL, MIN_UNIT = 0.02, 0.003, 0.06, 0.03
# Układy, które tłumacz apki czyta, a których w planie próby 2 było 0 albo śladowo (2026-12-20): (nazwa, wzorzec na tokenach, najmniejszy udział w piśmie i w druku).
# Osobno dla pisma i druku, bo próba 1 pokazała, że umiejętność nie przechodzi z jednego na drugie.
_N = r"(?<![\d.,] )(?<!\S)\d( \d){%s}(?! [\d.,])"
LAYOUT = [("liczby 4-6 cyfr", _N % "3,5", 0.02, 0.02), ("liczby 7-9 cyfr", _N % "6,8", 0.015, 0.015), ("4+ zera pod rząd", r"0 0 0 0(?! \d* ?[.,])", 0.015, 0.015),
          ("cyfra 3+ razy pod rząd", r"([1-9]) \1 \1(?!\S)", 0.01, 0.005), ("3+ cyfry po przecinku", r"\d [.,] \d \d \d", 0.01, 0.003),
          ("pierwiastek 3. stopnia", r"\\sqrt \[ 3 \]", 0.008, 0.006), ("pierwiastek 4. stopnia", r"\\sqrt \[ 4 \]", 0.005, 0.004), ("pierwiastek 5.-6. stopnia", r"\\sqrt \[ [56] \]", 0.005, 0.004),
          ("minus na początku", r"^-", 0.015, 0.01), ("minus po nawiasie", r"\( -", 0.01, 0.01), ("potęga ujemna", r"\^ \{ -", 0.015, 0.015), ("potęga wielocyfrowa", r"\^ \{ \d \d", 0.01, 0.003),
          ("potęga ułamkowa", r"\^ \{ \\frac", 0.005, 0.002), ("log z podstawą", r"\\log _", 0.005, 0.003), ("lim do -∞", r"\\rarr - \\infin", 0.001, 0.001), ("lim jednostronny", r"\\rarr \d \^", 0.001, 0.001),
          ("tg, ctg, arctg", r"operatorname \{ (a r c )?(c )?t g", 0.003, 0.003), ("sin² itp.", r"\\(sin|cos|tan) \^", 0.002, 0.002), ("funkcje arcus", r"\\arc", 0.001, 0.001), ("silnia", r"(?<!\S)!", 0.005, 0.003),
          ("wartość bezwzględna", r"(?<!\S)\|.*\|", 0.01, 0.01), ("nawias kwadratowy", r"(?<!sqrt )\[", 0.01, 0.01), ("liczba mieszana", r"\d \\frac", 0.005, 0.003), ("„=” na końcu", r"=$", 0.008, 0.008),
          ("dwa znaki „=”", r"= .* =", 0.01, 0.01), ("pochodna", r"\\prime", 0.005, 0.005), ("km/h", r"k m / h", 0.001, 0.001),
          ("ułamek w ułamku", r"\\frac \{ [^}]*\\frac", 0.01, 0.002), ("ułamek pod pierwiastkiem", r"\\sqrt \{ \\frac", 0.005, 0.002), ("pierwiastek w ułamku", r"\\frac \{ [^}]*\\sqrt", 0.005, 0.003),
          ("symbol Newtona", r"\\binom", 0.0005, 0.0005), ("znak ×", r"\\times", 0.02, 0.02), ("znak ÷", r"\\div", 0.015, 0.015), ("jednostki", r"\d (c m|m m|d m|k m|k g|m l|m i n|[mh])(?!\S)", 0.02, 0.02)]
PISMO = ("mw", "syn", "school", "school-m")


def node_filter(rows, tmp, max_dup=1, scope=True, block=None):
    """[{id,label}] -> [{id,label,norm,ids}] po zakresie apki (scope), słowniku, wycieku i duplikatach."""
    tmp = Path(tmp)
    tmp.parent.mkdir(parents=True, exist_ok=True)
    tmp.write_text(json.dumps(rows))
    out = tmp.with_suffix(".out.json")
    r = subprocess.run(["node", str(HERE / "block.mjs"), "filter", str(tmp), str(out), f"--maxDup={max_dup}", *([] if scope else ["--noScope"]), *([f"--block={block}"] if block else [])], cwd=ROOT, capture_output=True, text=True)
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
        if compose.MIN_TOKENS <= len(lab.split()) <= compose.MAX_TOKENS:  # jak w compose(), inaczej wzór byłby w planie, a obrazu by nie było
            rows.append({"id": f"school:{seed0 + i}", "label": lab})
    return rows


def symbol_gaps(items, voc, verbose=False):
    """Etykiety zbioru (po tokenach, czyli tym, czego uczy się model) -> lista braków [(symbol albo układ, udział, minimum)]; pusta = dobrze."""
    n = len(items)
    has = collections.Counter(t for x in items for t in {voc[i] for i in x["ids"]})
    txt = [" ".join(voc[i] for i in x["ids"]) for x in items]
    need = [(t, has[t] / n, MIN_CORE) for t in CORE] + [(t, has[t] / n, MIN_SCHOOL) for t in SCHOOL]
    need.append(("liczby dziesiętne", sum(bool(re.search(r"\d [.,] \d", t)) for t in txt) / n, MIN_DECIMAL))
    need.append(("jednostki po liczbie", sum(bool(re.search(r"\d (c m|m m|d m|k m|k g|m l|m i n|[mgsh])( |$)", t)) for t in txt) / n, MIN_UNIT))
    for where, k in (("pismo", 2), ("druk", 3)):
        part = [t for t, x in zip(txt, items) if (x["src"] in PISMO) == (where == "pismo")]
        need += [(f"{row[0]} ({where})", sum(bool(re.search(row[1], t)) for t in part) / max(len(part), 1), row[k]) for row in LAYOUT]
    if verbose:
        print("skład: " + ", ".join(f"{t} {100 * s:.1f}%" for t, s, _ in need), flush=True)
    return [(t, round(s, 4), m) for t, s, m in need if s < m]


def plan(args, work):
    """Lista pozycji (kolejność wymieszana): {id, src, label, norm, ids, seed}. Zapis w work/plan.json (ten sam plan przy tych samych argumentach)."""
    pf = work / "plan.json"
    key = {"n": args.n, "seed": args.seed, "mateusz": args.mateusz, "mix": MIX}
    if pf.exists():
        d = json.loads(pf.read_text())
        if d["key"] == key:
            return d["train"]
    rng = np.random.default_rng(args.seed)
    block = None
    if args.valid:  # walidacja rozłączna z treningiem
        block = work / "walidacja-etykiety.json"
        block.write_text(json.dumps([r["label"] for f in sorted(Path(args.valid).glob("*.json")) for r in json.loads(f.read_text())]))

    def take(rows, src, over, max_dup=1, scope=True):
        """over=None: kandydaci z całego podziału (tasowani), potem tyle, ile potrzeba; max_dup: ile próbek tego samego wzoru (różne osoby)."""
        need = int(args.n * MIX[src])
        idx = rng.permutation(len(rows))
        if over:
            idx = idx[: int(need * over)]
        sub = node_filter([rows[i] for i in idx], work / f"cand-{src}.json", max_dup, scope, block)
        if src == "druk":  # wzorów jest mniej niż potrzeba: ten sam raz czysty, raz jako zdjęcie
            sub = [{**r, "clean": c} for c in (True, False) for r in sub]
        if len(sub) < need:
            print(f"  UWAGA: {src}: tylko {len(sub)} z {need}", flush=True)
        return sub[:need]

    import sets
    school, seed0 = {k: int(args.n * MIX[k] * 3) for k in ("school", "druk-s")}, 10_000_000 + args.seed * 1_000_000
    got = {"mw": take(mw_labels("train", 23), "mw", None if args.n * MIX["mw"] >= 5000 else 8, max_dup=4),  # mały plan (testy): nie filtruj całego podziału
           "syn": take(mw_labels("synthetic", 40), "syn", 3.2),
           "school": take(school_labels(school["school"], seed0), "school", None),
           "druk": take([{"id": r[0], "label": r[1]} for r in sets.parquet_rows("lo-print")], "druk", None, scope=False),
           "druk-s": take(school_labels(school["druk-s"], seed0 + school["school"]), "druk-s", None)}
    # gdy któreś źródło nie wystarcza, wszystkie maleją proporcjonalnie (miks zostaje)
    k = min(1.0, *(len(v) / int(args.n * MIX[s]) for s, v in got.items()))
    if k < 1.0:
        print(f"  UWAGA: zbiór zmniejszony do {k:.0%} planu, żeby zachować miks", flush=True)
        got = {s: v[:int(args.n * MIX[s] * k)] for s, v in got.items()}
    n_m = int(sum(map(len, got.values())) * args.mateusz)  # linijki szkolne z rastrami znaków Mateusza
    items = [{**r, "src": "school-m" if s == "school" and i < n_m else s, "seed": int(r["id"].split(":")[1]) if r["id"].startswith("school:") else int(rng.integers(1 << 31))}
             for s, v in got.items() for i, r in enumerate(v)]
    items = [items[i] for i in rng.permutation(len(items))]
    pf.write_text(json.dumps({"key": key, "train": items}))
    return items


def load_mw(split, shard, cache={}):
    k = (split, shard)
    if k not in cache:
        cache.clear()
        import mathwriting as mw
        cache[k] = mw.read_shard(PACKS / f"{split}-{shard:03d}.npz")
    return cache[k]


def banks():
    """Znaki do składania linijek: pismo (MathWriting, Mateusz) i czcionki druku."""
    import compose
    import druk
    return compose.Bank(), [druk.PrintBank(i) for i in range(len(druk.FONTS))]


def lo_images(items):
    """Obrazy latex-ocr potrzebne w tej porcji: {id: bajty PNG}."""
    import sets
    want = {it["id"] for it in items if it["src"] == "druk"}
    return {rid: data for rid, _, data in sets.parquet_rows("lo-print") if rid in want} if want else {}


def draw_item(it, bank, lo, clean=None):
    """Pozycja planu -> (obraz PIL, parametry) albo None (linijka się nie ułożyła). clean=None: losowo jak w zbiorze."""
    import compose
    import druk
    import kartka
    import valid
    src, rr = it["src"], np.random.default_rng(it["seed"] + 7)
    if clean is None:
        clean = it.get("clean", bool(rr.random() < (0.2 if src in ("mw", "school", "school-m") else 0.5)))
    paper = {"grid": 0, "pen": "czarny"}  # druk nie leży na kratce i jest czarny
    if src == "druk":
        im = valid.rgb(lo[it["id"]])
        return (im, {"clean": True}) if clean else valid.as_photo(im, it["seed"], paper)
    if src == "druk-s":
        c = compose.compose(it["seed"], bank[1][int(rr.integers(len(bank[1])))])
        return c and kartka.photo(*druk.ink(c["strokes"], c["masks"], rr), rr, clean=clean, opts=paper)
    if src in ("mw", "syn"):
        split, shard, idx = it["id"].split(":")
        _m, st = load_mw(split, int(shard))[int(idx)]
        return kartka.render([s.astype(float) for s in st], it["seed"], clean=clean)
    c = compose.compose(it["seed"], bank[0], mateusz=(src == "school-m"))
    return c and kartka.render(c["strokes"], it["seed"], clean=clean, masks=c["masks"])


def worker(job):
    """Jedna paczka: render + prep + zapis. job = (path_base, items)"""
    base, items = job
    from prepclient import Prep
    global _BANKS
    try:
        _BANKS
    except NameError:
        _BANKS = banks()
    lo, imgs, keep = lo_images(items), [], []
    for it in items:
        got = draw_item(it, _BANKS, lo)
        if got:
            imgs.append(got[0])
            keep.append((it, got[1]))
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
    ap.add_argument("--valid", help="katalog z valid.py: te wzory nie wejdą do treningu")
    ap.add_argument("--seed", type=int, default=1)
    ap.add_argument("--workers", type=int, default=4)
    ap.add_argument("--shard", type=int, default=500)
    ap.add_argument("--mateusz", type=float, default=0.04)
    ap.add_argument("--tylko-plan", action="store_true", help="etykiety, skład i sprawdzenie braków, bez obrazów")
    ap.add_argument("--bez-kontroli", action="store_true", help="mały zbiór do testu: nie przerywaj przy brakach symboli")
    ap.add_argument("--project", type=int, default=0, help="wypisz, ile potrwa budowa tylu obrazów przy zmierzonej szybkości")
    a = ap.parse_args()
    out = Path(a.out)
    (out / "work").mkdir(parents=True, exist_ok=True)
    t0 = time.time()
    train = plan(a, out / "work")
    src = collections.Counter(x["src"] for x in train)
    print(f"plan: {len(train)}; źródła: {dict(src)}; {time.time() - t0:.0f}s", flush=True)
    gaps = symbol_gaps(train, json.loads((ROOT / "models/texo-int8/vocab.json").read_text()), verbose=True)
    if gaps and not a.bez_kontroli:
        raise SystemExit(f"BRAKI w etykietach (symbol, udział, minimum): {gaps}")
    if a.tylko_plan:
        return
    jobs = [(str(out / f"train-{k // a.shard:05d}"), train[k:k + a.shard]) for k in range(0, len(train), a.shard) if not (out / f"train-{k // a.shard:05d}.json").exists()]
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
    (out / "DONE").write_text(json.dumps({"n": len(train), "args": vars(a)}))
    print(f"gotowe w {(time.time() - t0) / 60:.1f} min", flush=True)


if __name__ == "__main__":
    main()
