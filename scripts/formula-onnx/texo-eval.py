"""Zgodność eksportu Texo: CER tych samych wag w PyTorch, ONNX fp32 i int8 na pięciu zamrożonych zbiorach (ten sam tensor wejściowy, kod apki: prep.mjs).
--valid KATALOG: zamiast zamrożonych zbiory walidacji (valid.py); na nich wybiera się wariant kwantyzacji. --paczka można podać kilka razy.
Użycie: ~/.venvs/texo-distill/bin/python -I texo-eval.py --ckpt WAGI.pt|baza --paczka KATALOG_MODELS/texo-int8 [--paczka ...] [--onnx KATALOG_FP32] [--valid KATALOG] [--out plik.json]"""
import argparse
import gzip
import json
import os
import sys
from pathlib import Path

import numpy as np
import onnxruntime as ort
import torch

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scanner-train"))
import evaluate as E  # noqa: E402
import texo as T  # noqa: E402
import valid as V  # noqa: E402


class Onnx:
    """Greedy z pamięcią KV, jak readSecond() w js/formula-ocr-worker.js, tylko paczkami (gotowe wiersze dostają PAD)."""

    def __init__(self, enc, dec):
        self.enc, self.dec = (ort.InferenceSession(x, providers=["CPUExecutionProvider"]) for x in (enc, dec))
        self.past = [i.name for i in self.dec.get_inputs() if i.name.startswith("past_key_values")]

    def greedy(self, u8):
        x = ((u8.astype(np.float32) / 255 - T.MEAN) / T.STD)[:, None].repeat(3, 1)
        h = self.enc.run(None, {self.enc.get_inputs()[0].name: x})[0]
        n = len(u8)
        past = {k: np.zeros((n, 16, 0, 24), np.float32) for k in self.past}
        names = [o.name for o in self.dec.get_outputs()]
        tok, done, ids = np.zeros(n, np.int64), np.zeros(n, bool), []
        for step in range(T.MAXT):
            o = dict(zip(names, self.dec.run(None, {"input_ids": tok[:, None], "encoder_hidden_states": h, **past, "use_cache_branch": np.array([step > 0])})))
            tok = np.where(done, T.PAD, o["logits"][:, -1].argmax(-1)).astype(np.int64)
            ids.append(tok)
            done |= tok == T.EOS
            for k in self.past:
                if ".decoder." in k or step == 0:  # pamięć kodera liczona raz
                    past[k] = o[k.replace("past_key_values", "present")]
            if done.all():
                break
        rows = np.stack(ids, 1).tolist()
        return [r[:r.index(T.EOS)] if T.EOS in r else r for r in rows]


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--ckpt", required=True)
    ap.add_argument("--onnx")
    ap.add_argument("--paczka", action="append", required=True)
    ap.add_argument("--valid")
    ap.add_argument("--out")
    a = ap.parse_args()
    os.nice(10)
    dev, voc = T.device(), T.vocab()
    m = T.Texo.pretrained()
    if a.ckpt != "baza":
        sd = torch.load(a.ckpt, map_location="cpu")
        m.load_state_dict(sd.get("model", sd))
    m = m.to(dev).eval()
    runs = {"ONNX fp32": Onnx(f"{a.onnx}/encoder_model.onnx", f"{a.onnx}/decoder_model_merged.onnx")} if a.onnx else {}
    for p in map(Path, a.paczka):
        man = json.loads((p / "manifest.json").read_text())
        blob = b"".join(gzip.decompress((p / x["file"]).read_bytes()) for x in man["parts"])
        runs[f"{p.parents[1].name} ({man['downloadBytes'] / 1e6:.1f} MB)"] = Onnx(blob[:man["encoderBytes"]], blob[man["encoderBytes"]:])
    data = V.load(a.valid) if a.valid else {s: E.prepped(s, 0) for s in E.SETS}
    print("CER %, w nawiasie: ile odczytów innych niż PyTorch\n| zbiór | PyTorch | " + " | ".join(runs) + " |\n|" + "---|" * (len(runs) + 2), flush=True)
    res = {}
    for s, (labels, u8) in data.items():
        r = {"PyTorch": E.read_all(m, u8, dev)}
        for k, o in runs.items():
            r[k] = [T.to_latex(i, voc) for j in range(0, len(u8), 16) for i in o.greedy(u8[j:j + 16])]
        res[s] = {"labels": labels, **r}
        cer = [f"{100 * E.score(labels, v)['cer']:.1f}" + (f" ({sum(x != y for x, y in zip(r['PyTorch'], v))}/{len(labels)})" if k != "PyTorch" else "") for k, v in r.items()]
        print(f"| {s} | {' | '.join(cer)} |", flush=True)
    if a.out:
        Path(a.out).write_text(json.dumps(res, ensure_ascii=False))


if __name__ == "__main__":
    main()
