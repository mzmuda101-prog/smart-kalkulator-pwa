# Pętla dekodowania w hoście na rozciętym modelu (split.py): koder raz, potem krok po kroku jak ONNX `Loop`.
# Użycie:
#   python -I greedy.py ident <stary.onnx> <split_dir> <folder>…   — tokeny pętli w hoście = stary model? (bramka G1a)
#   python -I greedy.py read <split_dir> <obraz.png> [--force POZ:TOKEN]  — odczyt; --force wymusza token na pozycji tekstu
# Przygotowanie obrazu = run.py (PaddleX); apka ma własne (formula-image), więc porównujemy tylko w obrębie tego samego.
import glob, json, os, sys, time
import numpy as np
import onnxruntime as ort
import yaml
from PIL import Image, ImageOps
from tokenizers import Tokenizer

MODEL_DIR = os.path.expanduser("~/.paddlex/official_models/PP-FormulaNet-S")
EOS = 2


def preprocess(path, size=384):
    """= run.py (UniMERNetImgDecode + UniMERNetTestTransform + UniMERNetImageFormat)."""
    img = Image.open(path).convert("RGB")
    g = np.array(img.convert("L")).astype(np.float64)
    lo, hi = g.min(), g.max()
    if hi > lo:
        ys, xs = np.nonzero((g - lo) / (hi - lo) * 255 < 200)
        img = img.crop((xs.min(), ys.min(), xs.max() + 1, ys.max() + 1))
    w, h = img.size
    nw, nh = (size, int(size * h / w)) if w <= h else (int(size * w / h), size)
    img = img.resize((nw, nh), resample=Image.BILINEAR)
    img.thumbnail((size, size))
    dw, dh = size - img.width, size - img.height
    img = ImageOps.expand(img, (dw // 2, dh // 2, dw - dw // 2, dh - dh // 2))
    a = (np.array(img).astype(np.float32) / 255.0 - 0.7931) / 0.1738
    gray = a[..., 0] * 0.114 + a[..., 1] * 0.587 + a[..., 2] * 0.299
    return gray[None, None].astype(np.float32)


_tok = None


def tokenizer():
    global _tok
    if _tok is None:
        cfg = yaml.safe_load(open(f"{MODEL_DIR}/inference.yml"))
        _tok = Tokenizer.from_str(json.dumps(cfg["PostProcess"]["character_dict"]["fast_tokenizer_file"]))
    return _tok


def to_latex(ids):
    ids = [int(i) for i in ids]
    if EOS in ids:
        ids = ids[: ids.index(EOS) + 1]
    return tokenizer().decode(ids, skip_special_tokens=True).replace("Ġ", " ").strip()


class Split:
    def __init__(self, split_dir):
        self.d = json.load(open(os.path.join(split_dir, "split.json")))
        so = ort.SessionOptions()
        so.log_severity_level = 3
        self.enc = ort.InferenceSession(os.path.join(split_dir, "encoder.onnx"), so, providers=["CPUExecutionProvider"])
        self.step = ort.InferenceSession(os.path.join(split_dir, "step.onnx"), so, providers=["CPUExecutionProvider"])
        self.enc_out = [o.name for o in self.enc.get_outputs()]
        self.step_out = [o.name for o in self.step.get_outputs()]
        self.used = [s for s in self.d["state"] if s["used"]]
        self.buf = self.d["buffer"]
        # tylko potrzebne wyjścia (stan + warunek + logity ostatnich pozycji) — reszta ciała to kopie z Paddle `while`
        self.need = list(dict.fromkeys([s["out"] for s in self.used] + [self.d["cond_out"], self.d["logits"]]))

    def encode(self, x):
        """Obraz → (stan startowy zmiennych pętli, pamięć kodera, warunek startowy)."""
        e = dict(zip(self.enc_out, self.enc.run(None, {self.d["image_input"]: x})))
        state = {s["in"]: e[s["init"]] for s in self.used}
        mem = {k: e[k] for k in self.d["memory"]}
        return state, mem, bool(np.all(e[self.d["cond_init"]]))

    def run_step(self, state, mem):
        """Jeden krok = jedno wykonanie ciała pętli. Zwraca wszystkie wyjścia ciała po nazwie."""
        return dict(zip(self.need, self.step.run(self.need, {**state, **mem})))

    def next_state(self, out):
        return {s["in"]: out[s["out"]] for s in self.used}

    def decode_greedy(self, x, max_steps=400):
        state, mem, cond = self.encode(x)
        buf = state[self.buf["in"]]
        for _ in range(max_steps):
            if not cond:
                break
            out = self.run_step(state, mem)
            cond = bool(np.all(out[self.d["cond_out"]]))
            state = self.next_state(out)
            buf = out[self.buf["out"]]
        return buf


def ident(old, split_dir, folders):
    so = ort.SessionOptions()
    so.log_severity_level = 3
    ref = ort.InferenceSession(old, so, providers=["CPUExecutionProvider"])
    sp = Split(split_dir)
    files = sorted(f for d in folders for f in glob.glob(os.path.join(d, "*.png")))
    diff, t_old, t_new = [], 0.0, 0.0
    for f in files:
        x = preprocess(f)
        t = time.perf_counter(); a = ref.run(None, {ref.get_inputs()[0].name: x})[0]; t_old += time.perf_counter() - t
        t = time.perf_counter(); b = sp.decode_greedy(x); t_new += time.perf_counter() - t
        if a.shape != b.shape or not np.array_equal(a, b):
            diff.append(f)
            print("RÓŻNICA", f, a.shape, b.shape, to_latex(a[0]), "|", to_latex(b[0]))
    print(f"wycinki: {len(files)}, różnice: {len(diff)}, czas stary {t_old:.1f} s, nowy {t_new:.1f} s ({100 * t_new / max(t_old, 1e-9):.0f} %)")
    return 1 if diff else 0


if __name__ == "__main__":
    cmd = sys.argv[1]
    if cmd == "ident":
        sys.exit(ident(sys.argv[2], sys.argv[3], sys.argv[4:]))
    elif cmd == "read":
        sp = Split(sys.argv[2])
        print(to_latex(sp.decode_greedy(preprocess(sys.argv[3]))[0]))
