# Dekoder Texo na cechach NASZEGO kodera (PP-FormulaNet-S) — destylacja z Texo jako nauczyciela (cel: Texo bez własnego kodera,
# głosowanie dwóch modeli w czasie jednego). Pomiar 2026-12-14: koder Texo ≈ nasz (cos wag 0,996), ale cechy cos ~0,85 — sam
# dekoder Texo na naszych cechach daje lekką regresję głosowania, więc douczamy go: wejście = nasze cechy, cel = tokeny Texo
# z jego własnym koderem (bez etykiet ludzkich). Licencje: Texo AGPL-3.0, dane LaTeX_OCR / MathWriting NC — apka nigdy płatna.
#
# venv: ~/.venvs/texo-distill (torch, transformers, safetensors, onnx, onnxruntime, numpy, pillow, pyarrow)
# Pliki: ~/datasets/texo (config.json, model.safetensors z HF alephpi/FormulaNet), ~/datasets/latex-ocr (*.parquet),
#        ONNX: <work>/texo-enc.onnx, <work>/texo-dec.onnx (z models/texo-int8), <work>/ours-encoder.onnx (split.py naszego modelu).
# Użycie:
#   python -I texo-distill.py check <work> <katalog wycinków z items.json>        dekoder PyTorch = dekoder ONNX?
#   python -I texo-distill.py feats <work> <parquet | paczka MathWriting .npz> <wyjście.npz> [limit]   nasze cechy + tokeny nauczyciela
#   [TRAIN_PART=cross] [EPOCHS=6] [LR=1e-4] python -I texo-distill.py train <work> <wyjście.pt> <feats.npz>...   douczanie (MPS)
#   python -I texo-distill.py eval <work> <wagi.pt|texo> <katalog wycinków> <wyjście.json>
import io
import os
import json
import sys
import time
from pathlib import Path

import numpy as np
import onnxruntime as ort
import torch
from PIL import Image

TEXO = Path.home() / 'datasets/texo'
S, MEAN, STD, BOS, EOS, PAD, MAXT = 384, 0.7931, 0.1738, 0, 2, 1, 200
FEAT = 'p2o.pd_op.transpose.0.0'  # wyjście naszego kodera [1, 144, 2048] (scripts/formula-onnx/split.py)


def prep(img):
    """Jak Texo-web / nasz toTensor: szarość, obcięcie marginesu (<200), 384 z zachowaniem proporcji, tło 0."""
    im = img.convert('RGBA')
    bg = Image.new('RGBA', im.size, 'white')
    bg.alpha_composite(im)
    g = np.asarray(bg.convert('L'), dtype=np.float32)
    mx, mn = g.max(), g.min()
    if mx > mn:
        ys, xs = np.where((g - mn) / (mx - mn) * 255 < 200)
        if len(xs) and ys.max() > ys.min() and xs.max() > xs.min():
            g = g[ys.min():ys.max(), xs.min():xs.max()]
    h, w = g.shape
    sc = S / min(w, h)
    nw, nh = max(1, round(w * sc)), max(1, round(h * sc))
    if nw > S or nh > S:
        r = min(S / nw, S / nh)
        nw, nh = max(1, round(nw * r)), max(1, round(nh * r))
    small = np.asarray(Image.fromarray(g.astype(np.uint8)).resize((nw, nh), Image.BICUBIC), dtype=np.float32)
    x = np.full((S, S), (0 - MEAN) / STD, np.float32)
    pw, ph = (S - nw) // 2, (S - nh) // 2
    x[ph:ph + nh, pw:pw + nw] = (small / 255 - MEAN) / STD
    return x


class Onnx:
    """Koder Texo + dekoder Texo (nauczyciel, int8 jak w apce) i nasz koder."""

    def __init__(self, work, threads=2):
        o = ort.SessionOptions()
        o.intra_op_num_threads = threads
        self.tenc = ort.InferenceSession(f'{work}/texo-enc.onnx', o)
        self.tdec = ort.InferenceSession(f'{work}/texo-dec.onnx', o)
        self.ours = ort.InferenceSession(f'{work}/ours-encoder.onnx', o)
        self.layers = sum(1 for i in self.tdec.get_inputs() if i.name.endswith('.decoder.key'))
        self.out_names = [x.name for x in self.tdec.get_outputs()]

    def texo_feats(self, x):
        return self.tenc.run(None, {'pixel_values': np.repeat(x[None, None], 3, 1)})[0]

    def our_feats(self, x):
        return self.ours.run([FEAT], {'x': x[None, None]})[0]

    def teacher(self, h):
        """Greedy dekodera ONNX Texo z pamięcią KV (jak readSecond w workerze). Zwraca (tokeny, czy był koniec)."""
        past = {}
        for l in range(self.layers):
            for w in ('decoder', 'encoder'):
                for kv in ('key', 'value'):
                    past[f'past_key_values.{l}.{w}.{kv}'] = np.zeros((1, 16, 0, 24), np.float32)
        tok, ids = BOS, []
        for step in range(MAXT):
            r = dict(zip(self.out_names, self.tdec.run(None, {'input_ids': np.array([[tok]], np.int64), 'encoder_hidden_states': h, **past,
                                                               'use_cache_branch': np.array([step > 0])})))
            best = int(r['logits'][0, -1].argmax())
            for l in range(self.layers):
                for kv in ('key', 'value'):
                    past[f'past_key_values.{l}.decoder.{kv}'] = r[f'present.{l}.decoder.{kv}']
                    if step == 0:
                        past[f'past_key_values.{l}.encoder.{kv}'] = r[f'present.{l}.encoder.{kv}']
            if best == EOS:
                return ids, True
            ids.append(best)
            tok = best
        return ids, False


class Student(torch.nn.Module):
    """Dekoder Texo (MBart, 2 warstwy) + rzut cech 2048 → 384, wagi startowe z model.safetensors."""

    def __init__(self):
        super().__init__()
        from safetensors.torch import load_file
        from transformers import MBartConfig, MBartForCausalLM
        cfg = json.load(open(TEXO / 'config.json'))['decoder']
        dcfg = MBartConfig(**cfg)
        dcfg.is_decoder, dcfg.add_cross_attention, dcfg.is_encoder_decoder = True, True, False
        self.dec = MBartForCausalLM(dcfg)
        self.proj = torch.nn.Linear(2048, 384)
        sd = load_file(str(TEXO / 'model.safetensors'))
        missing = self.dec.load_state_dict({k[len('decoder.'):]: v for k, v in sd.items() if k.startswith('decoder.')}, strict=False)
        assert not [k for k in missing.missing_keys if 'embed_positions' not in k], missing
        self.proj.load_state_dict({'weight': sd['enc_to_dec_proj.weight'], 'bias': sd['enc_to_dec_proj.bias']})

    def forward(self, feats, ids):
        return self.dec(input_ids=ids, encoder_hidden_states=self.proj(feats)).logits

    @torch.no_grad()
    def greedy(self, feats):
        """Paczka cech [B, 144, 2048] → listy tokenów (z pamięcią KV: bez niej MPS trzyma bufory każdej długości i brakuje pamięci)."""
        b = feats.shape[0]
        h = self.proj(feats)
        ids = torch.full((b, 1), BOS, dtype=torch.long, device=feats.device)
        done = torch.zeros(b, dtype=torch.bool, device=feats.device)
        past = None
        for _ in range(MAXT):
            out = self.dec(input_ids=ids[:, -1:], encoder_hidden_states=h, past_key_values=past, use_cache=True)
            past = out.past_key_values
            nxt = out.logits[:, -1].argmax(-1)
            nxt = torch.where(done, torch.full_like(nxt, PAD), nxt)
            ids = torch.cat([ids, nxt[:, None]], 1)
            done |= nxt == EOS
            if done.all():
                break
        del past
        if feats.device.type == 'mps':
            torch.mps.empty_cache()
        out = []
        for row in ids[:, 1:].tolist():
            ended = EOS in row
            out.append((row[:row.index(EOS)] if ended else row, ended))
        return out


def vocab():
    return json.load(open(Path(__file__).resolve().parents[2] / 'models/texo-int8/vocab.json'))


def latex(ids, voc):
    return ' '.join(voc[i] for i in ids if i >= 4)


def crops(d):
    items = json.load(open(f'{d}/items.json'))
    return [(it['id'], Image.open(f"{d}/{it['id']}.png")) for it in items]


def device():
    return 'mps' if torch.backends.mps.is_available() else 'cpu'


def cmd_check(work, d):
    m, st, voc = Onnx(work), Student().eval(), vocab()
    same = n = 0
    for k, (iid, img) in enumerate(crops(d)[:40]):
        h = m.texo_feats(prep(img))
        a, _ = m.teacher(h)
        b, _ = st.greedy(torch.from_numpy(h))[0]
        n += 1
        same += a == b
        if a != b and k < 40:
            print('RÓŻNE', iid, '\n  onnx :', latex(a, voc), '\n  torch:', latex(b, voc))
    print('zgodne', same, '/', n)


def mathwriting_images(npz, limit):
    """Paczka MathWriting (część treningowa; test jest w bench:scanner) → obrazy kresek jak `mathwriting.py show`,
    grubość linii losowa 2–4. Bez macierzy i bardzo długich wzorów (zakres apki)."""
    import importlib.util
    from PIL import ImageDraw
    spec = importlib.util.spec_from_file_location('mw', Path(__file__).resolve().parents[1] / 'scanner-dataset/mathwriting.py')
    mw = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mw)
    rng = np.random.default_rng(1)
    out = []
    for meta, strokes in mw.read_shard(npz):
        if '\\begin' in meta['label'] or len(meta['label']) > 80 or not strokes:
            continue
        allp = np.concatenate(strokes)
        k = 200.0 / max(1, allp[:, 1].max())
        im = Image.new('L', (max(int(allp[:, 0].max() * k) + 20, 40), 220), 255)
        d = ImageDraw.Draw(im)
        wdt = int(rng.integers(2, 5))
        for s in strokes:
            d.line([(float(x) * k + 10, float(y) * k + 10) for x, y in s], fill=0, width=wdt)
        out.append(im)
        if len(out) >= limit:
            break
    return out


def cmd_feats(work, src, out, limit=None):
    """Nasze cechy (int8 z rzędową skalą) + tokeny nauczyciela (Texo ze swoim koderem): parquet (LaTeX_OCR) albo paczka MathWriting."""
    if src.endswith('.npz'):
        imgs = mathwriting_images(src, int(limit or 10000))
        get = lambda i: imgs[i]  # noqa: E731
        n = len(imgs)
    else:
        import pyarrow.parquet as pq
        t = pq.read_table(src)
        n = min(t.num_rows, int(limit)) if limit else t.num_rows
        get = lambda i: Image.open(io.BytesIO(t['image'][i].as_py()['bytes']))  # noqa: E731
    m = Onnx(work, threads=3)
    q = np.zeros((n, 144, 2048), np.int8)
    sc = np.zeros((n, 144), np.float32)
    toks, keep = [], np.zeros(n, bool)
    t0 = time.time()
    for i in range(n):
        try:
            x = prep(get(i))
        except Exception:
            toks.append([])
            continue
        ids, ended = m.teacher(m.texo_feats(x))
        f = m.our_feats(x)[0]
        s = np.abs(f).max(1) / 127 + 1e-12
        q[i] = np.clip(np.round(f / s[:, None]), -127, 127).astype(np.int8)
        sc[i] = s
        toks.append(ids)
        keep[i] = ended and len(ids) <= MAXT - 2  # zapętlony nauczyciel = zły cel
        if (i + 1) % 200 == 0:
            print(i + 1, '/', n, round(time.time() - t0), 's', flush=True)
    lens = np.array([len(x) for x in toks])
    flat = np.array([t for x in toks for t in x], np.int16)
    np.savez(out, q=q, scale=sc, keep=keep, lens=lens, flat=flat)
    print('zapisano', out, 'użyteczne', int(keep.sum()), '/', n)


def load_feats(paths):
    """Każdy plik czytany raz (z['q'] w pętli czytałoby całe 2,5 GB za każdym razem), wynik w jednej tablicy."""
    total = sum(int(np.load(p)['keep'].sum()) for p in paths)
    q = np.empty((total, 144, 2048), np.int8)
    sc = np.empty((total, 144), np.float32)
    seqs, k = [], 0
    for p in paths:
        z = np.load(p)
        keep, lens, flat = z['keep'], z['lens'], z['flat']
        off = np.concatenate([[0], np.cumsum(lens)])
        idx = np.where(keep)[0]
        q[k:k + len(idx)] = z['q'][idx]
        sc[k:k + len(idx)] = z['scale'][idx]
        seqs += [flat[off[i]:off[i + 1]].astype(np.int64) for i in idx]
        k += len(idx)
    return q, sc, seqs


def cmd_train(work, out, *paths, epochs=6, lr=1e-4, bs=32, val=400):
    dev = device()
    q, sc, seqs = load_feats(paths)
    n = len(seqs)
    rng = np.random.default_rng(0)
    order = rng.permutation(n)
    vi, ti = order[:val], order[val:]
    st = Student().to(dev)
    # TRAIN_PART=cross: uczymy tylko wejście cech (rzut + uwaga na obraz), reszta dekodera jak w Texo — mniej odpływu od nauczyciela
    if os.environ.get('TRAIN_PART') == 'cross':
        for name, p in st.named_parameters():
            p.requires_grad = name.startswith('proj.') or '.encoder_attn' in name
    epochs, lr = int(os.environ.get('EPOCHS', epochs)), float(os.environ.get('LR', lr))
    opt = torch.optim.AdamW([p for p in st.parameters() if p.requires_grad], lr=lr, weight_decay=0.01)
    steps = epochs * (len(ti) // bs)
    sched = torch.optim.lr_scheduler.OneCycleLR(opt, max_lr=lr, total_steps=steps, pct_start=0.1)

    def batch(idx):
        f = torch.from_numpy(q[idx].astype(np.float32) * sc[idx][:, :, None]).to(dev)
        L = max(len(seqs[i]) for i in idx) + 2
        inp = torch.full((len(idx), L - 1), PAD, dtype=torch.long)
        tgt = torch.full((len(idx), L - 1), -100, dtype=torch.long)
        for r, i in enumerate(idx):
            s = [BOS] + seqs[i].tolist() + [EOS]
            inp[r, :len(s) - 1] = torch.tensor(s[:-1])
            tgt[r, :len(s) - 1] = torch.tensor(s[1:])
        return f, inp.to(dev), tgt.to(dev)

    def val_exact():
        st.eval()
        ok = 0
        for k in range(0, len(vi), 64):
            idx = vi[k:k + 64]
            f = torch.from_numpy(q[idx].astype(np.float32) * sc[idx][:, :, None]).to(dev)
            for (ids, ended), i in zip(st.greedy(f), idx):
                ok += ended and ids == seqs[i].tolist()
        st.train()
        return ok / len(vi)

    print('obrazów', n, 'nauka', len(ti), 'kontrola', len(vi), 'urządzenie', dev, flush=True)
    print('start: zgodność z nauczycielem (całe sekwencje)', round(val_exact(), 4), flush=True)
    t0 = time.time()
    for ep in range(epochs):
        rng.shuffle(ti)
        tot = 0.0
        for k in range(0, len(ti) - bs + 1, bs):
            f, inp, tgt = batch(ti[k:k + bs])
            loss = torch.nn.functional.cross_entropy(st(f, inp).reshape(-1, 687), tgt.reshape(-1), ignore_index=-100)
            opt.zero_grad()
            loss.backward()
            torch.nn.utils.clip_grad_norm_(st.parameters(), 1.0)
            opt.step()
            sched.step()
            tot += loss.item()
            if dev == 'mps' and (k // bs) % 50 == 0:
                torch.mps.empty_cache()  # paczki mają różne długości: bez tego bufory się mnożą
        print(f'epoka {ep + 1}: strata {tot / (len(ti) // bs):.4f}, zgodność {val_exact():.4f}, {round(time.time() - t0)} s', flush=True)
        torch.save(st.state_dict(), out)


def cmd_eval(work, weights, d, out):
    """Wycinki pomiaru: nasz koder → dekoder (douczony albo oryginał: weights='texo') → LaTeX, format jak shared-bench.json."""
    m, voc, dev = Onnx(work), vocab(), device()
    st = Student()
    if weights != 'texo':
        st.load_state_dict(torch.load(weights, map_location='cpu'))
    st = st.to(dev).eval()
    res, buf = [], []

    def flush():
        f = torch.from_numpy(np.concatenate([b[1] for b in buf])).to(dev)
        for (iid, _), (ids, ended) in zip(buf, st.greedy(f)):
            res.append({'id': iid, 'student': latex(ids, voc), 'studentEnded': ended})
        buf.clear()

    for iid, img in crops(d):
        buf.append((iid, m.our_feats(prep(img))))
        if len(buf) == 32:
            flush()
    if buf:
        flush()
    json.dump(res, open(out, 'w'), ensure_ascii=False, indent=0)
    print('zapisano', out, len(res))


if __name__ == '__main__':
    cmd, *a = sys.argv[1:]
    {'check': cmd_check, 'feats': cmd_feats, 'train': cmd_train, 'eval': cmd_eval}[cmd](*a)
