"""Wagi z PyTorch (scanner-train: model-final.pt, model-mix.pt) -> ONNX Texo przez podmianę wag w oryginalnym eksporcie z HF (alephpi/FormulaNet, katalog onnx/).
Graf zostaje ten sam co w apce, więc worker i pack-texo.py działają bez zmian. Koder w ONNX ma BatchNorm wtopiony w sploty: liczymy to samo dla bazy, dopasowujemy
po WARTOŚCIACH do ONNX i w to miejsce wstawiamy nowe wagi. Waga ONNX bez dokładnie jednego źródła = błąd, nigdy cicho stara waga.
Użycie: ~/.venvs/texo-distill/bin/python -I swap-texo.py <katalog onnx z HF> <wagi.pt> <katalog wyjścia>   (potem pack-texo.py <wyjście> <paczka int8>)"""
import shutil
import sys
from pathlib import Path

import numpy as np
import onnx
import torch
from onnx import numpy_helper as nh

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scanner-train"))
import texo as T  # noqa: E402


def flat(model):
    """Wagi modelu tak, jak stoją w ONNX: {nazwa: tablica}; splot + BatchNorm = jeden splot z przesunięciem."""
    out, mods = {}, dict(model.named_modules())
    for n, m in mods.items():
        if isinstance(m, torch.nn.Conv2d):
            bn = mods.get(n.rsplit(".", 1)[0] + ".normalization")
            assert isinstance(bn, torch.nn.BatchNorm2d) and m.bias is None, n
            k = bn.weight / torch.sqrt(bn.running_var + bn.eps)
            out[n + ".weight"] = m.weight * k[:, None, None, None]
            out[n + ".bias"] = bn.bias - bn.running_mean * k
        elif not isinstance(m, torch.nn.BatchNorm2d):
            for k, p in m.named_parameters(recurse=False):
                out[f"{n}.{k}"] = p
    return {k: v.detach().double().numpy() for k, v in out.items()}


def graphs(g):
    yield g
    for n in g.node:
        for a in n.attribute:
            if a.type == onnx.AttributeProto.GRAPH:
                yield from graphs(a.g)


def main():
    src, ckpt, dst = (Path(x) for x in sys.argv[1:4])
    base = T.Texo.pretrained()
    new = T.Texo()
    sd = torch.load(ckpt, map_location="cpu")
    new.load_state_dict(sd.get("model", sd))
    b, w = flat(base), flat(new)
    dst.mkdir(parents=True, exist_ok=True)
    used, changed = set(), 0
    for f in ("encoder_model.onnx", "decoder_model_merged.onnx"):
        m = onnx.load(str(src / f))
        for g in graphs(m.graph):
            for t in g.initializer:
                a = nh.to_array(t)
                if a.dtype != np.float32 or a.size < 2:
                    continue
                hit = [(k, tr) for k, v in b.items() for tr in ((False, True) if v.ndim == 2 else (False,))
                       if (v.T if tr else v).shape == a.shape and np.allclose(v.T if tr else v, a, rtol=1e-4, atol=1e-5)]
                src_w = {k for k, _ in hit}
                if len(hit) != 1 and not (hit and all(np.array_equal(b[k], b[hit[0][0]]) and np.array_equal(w[k], w[hit[0][0]]) for k in src_w)):
                    raise SystemExit(f"{f}: waga {t.name} {a.shape} ma {len(hit)} dopasowań ({hit[:3]})")
                used |= src_w
                v = w[hit[0][0]]
                v = (v.T if hit[0][1] else v).astype(np.float32)
                changed += int(not np.array_equal(v, a))
                t.CopyFrom(nh.from_array(v, t.name))
        onnx.save(m, str(dst / f))
    left = set(b) - used
    if left:
        raise SystemExit(f"wagi PyTorch bez miejsca w ONNX: {sorted(left)[:8]}")
    shutil.copy(src / "tokenizer.json", dst / "tokenizer.json")
    print(f"podmienione {len(used)} wag ({changed} tablic innych niż w bazie) -> {dst}")


if __name__ == "__main__":
    main()
