"""Uśrednianie wag bazy i modelu po douczaniu: (1-w)*baza + w*nowy, bez żadnego treningu. Udział wybiera WALIDACJA (valid.py), zamrożone zbiory są tylko do raportu.
Reguła: odpadają udziały, które na „zera” albo „stopnie” mylą się częściej niż baza (w = 0); z pozostałych najmniejsza średnia geometryczna CER
z czterech zbiorów walidacji (każdy waży tyle samo, bez względu na skalę); z udziałów w granicach 5% najlepszego wygrywa najbliższy bazie, bo zdjęć cudzego pisma (domena obce-01) walidacja nie obejmuje. Pierwsza reguła („żaden stary zbiór nie gorszy niż u bazy”) okazała się za luźna:
CER bazy podbijają pojedyncze zapętlone odczyty, więc przepuszczała w = 0,4 mimo wyraźnego regresu (opis: docs/superpowers/research/etap-b-pomiar-2026-12.md).
Użycie: python -I blend.py --ckpt RUN/model-final.pt --valid DIR [--w 0,0.1,...,1] [--out RUN/model-mix.pt] [--raport]   (--raport: też pięć zamrożonych zbiorów)
        --reads PLIK-  zapisuje odczyty zamrożonych zbiorów do PLIK-<w>.json (wejście dla diagnoza.py)"""
import argparse
import json
import math
import os
import sys
from pathlib import Path

import torch

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import evaluate as E  # noqa: E402
import texo as T  # noqa: E402
import valid as V  # noqa: E402


def mix(base, new, w):
    return {k: (1 - w) * v + w * new[k] if v.is_floating_point() else v for k, v in base.items()}


def choose(table):
    """{w: {zbiór: CER}} -> udział według reguły z nagłówka."""
    cers = {w: [c for s, c in r.items() if s not in V.RUNS] for w, r in table.items() if all(r[s] <= table[0.0][s] for s in V.RUNS if s in r)}
    gm = {w: math.exp(sum(math.log(max(c, 0.1)) for c in cs) / len(cs)) for w, cs in cers.items()}
    return min(w for w, g in gm.items() if g <= 1.05 * min(gm.values()))


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--ckpt", required=True)
    ap.add_argument("--valid", required=True)
    ap.add_argument("--w", default="0,0.1,0.15,0.2,0.25,0.3,0.4,0.5,0.75,1")
    ap.add_argument("--out")
    ap.add_argument("--raport", action="store_true")
    ap.add_argument("--reads")
    a = ap.parse_args()
    os.nice(10)
    dev = T.device()
    base = T.Texo.pretrained().state_dict()
    new = torch.load(a.ckpt, map_location="cpu")
    new = new.get("model", new)
    m = T.Texo().to(dev).eval()
    data = V.load(a.valid)
    ws = sorted({0.0} | {float(x) for x in a.w.split(",")})
    table = {}
    print("| udział nowego | " + " | ".join(data) + " |\n|" + "---|" * (len(data) + 1), flush=True)
    for w in ws:
        m.load_state_dict(mix(base, new, w))
        table[w] = V.cer(m, data, dev)
        print(f"| {w:g} | " + " | ".join(f"{v:.1f}" for v in table[w].values()) + " |", flush=True)
    best = choose(table)
    print(f"\nwybrany na walidacji: w = {best:g}", flush=True)
    if a.out:
        torch.save(mix(base, new, best), a.out)
    if a.raport or a.reads:
        frozen = {s: E.prepped(s, 0) for s in E.SETS}
        print("\n| udział nowego | " + " | ".join(frozen) + " |\n|" + "---|" * (len(frozen) + 1), flush=True)
        for w in ws:
            m.load_state_dict(mix(base, new, w))
            reads = {s: E.read_all(m, u8, dev) for s, (_, u8) in frozen.items()}
            print(f"| {w:g}{' (wybrany)' if w == best else ''} | " + " | ".join(f"{100 * E.score(frozen[s][0], r)['cer']:.1f}" for s, r in reads.items()) + " |", flush=True)
            if a.reads:
                Path(f"{a.reads}{w:g}.json").write_text(json.dumps({s: {"labels": frozen[s][0], "reads": r} for s, r in reads.items()}, ensure_ascii=False))


if __name__ == "__main__":
    main()
