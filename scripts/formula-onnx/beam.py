# Prototyp wiązki na rozciętym modelu (etap 1, Task 3): odczyt zachłanny jak w apce, a przy wątpliwym — wiązka z maską
# i wyborem tłumaczem apki (parse-batch.mjs). Pomiar zysku przed przeniesieniem do workera.
# Użycie: python -I beam.py <split_dir> <folder> <wynik.json> [--tau 0.2] [--beam 3] [--all]
#   wynik.json: { id: { onnx: LaTeX, uncertain, beam, greedy, alts, margin } } — format dla score.js (pole `onnx`)
#   --all: wiązka na każdym wycinku (do pomiaru triggera), bez — tylko gdy zachłanny wątpliwy
import glob, json, math, os, re, subprocess, sys, time
import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import greedy as G  # noqa: E402

HERE = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.abspath(os.path.join(HERE, "../.."))
VOCAB = json.load(open(os.path.join(REPO, "models/formulanet-s/vocab.json")))
TEXT = [t.replace("Ġ", " ") for t in VOCAB]
EOS, FIRST = 2, 4
# znaki, z których może się składać wzór dla kalkulatora; reszta słownika (CJK, chemia, znaczniki) wycięta
CHARS = set("abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789 \\{}^_()[]+-*/=<>!,.|':;~")


def app_latex(ids):
    """= decodeTokens w js/formula-image.js (pomija id ≤ 3, kończy na EOS)."""
    out = []
    for i in ids:
        i = int(i)
        if i == EOS:
            break
        if i > 3:
            out.append(VOCAB[i])
    return "".join(out).replace("Ġ", " ")


def parse(latexes):
    """Tłumacz apki dla listy LaTeX (jedno uruchomienie Node)."""
    r = subprocess.run(["node", os.path.join(HERE, "parse-batch.mjs")], input=json.dumps(latexes), capture_output=True,
                       text=True, check=True)
    return json.loads(r.stdout)


CMDS = set(json.loads(subprocess.run(["node", os.path.join(HERE, "parse-batch.mjs"), "--cmds"], capture_output=True,
                                     text=True, check=True).stdout))
BASE_OK = np.array([i == EOS or (i >= FIRST and all(c in CHARS for c in TEXT[i]) and not re.fullmatch(r"\[.*\]|<.*>", TEXT[i]))
                    for i in range(len(TEXT))])
LEAD = [re.match(r"[A-Za-z]+", t) for t in TEXT]
# po „\\” litery tokenu = nazwa znanego polecenia albo jej początek (BPE tnie nazwy: „inf” + „ty”)
LEAD_OK = np.array([m is None or any(c.startswith(m.group(0)) for c in CMDS) for m in LEAD])
OPEN = np.array([t.count("{") - t.count("\\{") for t in TEXT])
CLOSE = np.array([t.count("}") - t.count("\\}") for t in TEXT])


def inner_cmds_ok(t):
    return all(n in CMDS for n in re.findall(r"\\([A-Za-z]+)", t))


INNER_OK = np.array([inner_cmds_ok(t) for t in TEXT])
ENDS_BS = np.array([bool(re.search(r"(?<!\\)\\$", t)) for t in TEXT])


class Ctx:
    """Stan maski: głębokość klamer, czy ostatni znak to „\\” (następny token = nazwa polecenia)."""
    __slots__ = ("depth", "bs")

    def __init__(self, depth=0, bs=False):
        self.depth, self.bs = depth, bs

    def allowed(self):
        ok = BASE_OK & INNER_OK & (self.depth + OPEN - CLOSE >= 0) & (CLOSE <= self.depth + OPEN)
        if self.bs:
            ok &= LEAD_OK
        ok[EOS] = self.depth == 0
        return ok

    def push(self, t):
        return Ctx(self.depth + int(OPEN[t]) - int(CLOSE[t]), bool(ENDS_BS[t]))


def log_softmax(z):
    z = z - z.max(-1, keepdims=True)
    return z - np.log(np.exp(z).sum(-1, keepdims=True))


def greedy_read(sp, x):
    """Zachłanny jak stary model + najmniejszy margines p1 − p2 po tokenach tekstu (do triggera)."""
    margins = []

    def choose(logits, k):
        lp = log_softmax(logits[0])
        p = np.exp(lp)
        top2 = np.sort(p, -1)[:, -2:]
        margins.extend((top2[:, 1] - top2[:, 0]).tolist())
        return logits.argmax(-1)

    ids = sp.decode(x, choose)[0]
    ids = list(ids)
    n = (ids.index(EOS) if EOS in ids else len(ids)) - 3  # pozycje tekstu (bufor zaczyna się od 3 zer)
    return ids, min(margins[:max(n, 1)]) if margins else 1.0


def beam_read(sp, x, B=3, K=3, alpha=1.0, max_steps=120):
    """Wiązka po krokach po 3 tokeny: top-K na pozycję z maską zależną od kontekstu, 27 kombinacji na wiązkę,
    zostaje B najlepszych (suma log-prob); skończone (EOS) oceniane średnią na token. Zwraca listę (wynik, ids)."""
    state0, mem, cond = sp.encode(x)
    T, U, Bf = sp.d["tokens"], sp.d["unfinished"], sp.d["buffer"]
    live = [(0.0, state0, Ctx())]
    done = []
    for k in range(max_steps):
        if not live:
            break
        cand = []
        for score, state, ctx in live:
            out = sp.run_step(state, mem)
            lp = log_softmax(out[sp.d["logits"]][0])  # [3, V]
            # kombinacje pozycja po pozycji (maska zależy od poprzedniego tokenu w kroku)
            partial = [(score, [], ctx, False)]
            for p in range(lp.shape[0]):
                nxt = []
                for s, toks, c, ended in partial:
                    if ended:
                        nxt.append((s, toks + [1], c, True))  # po EOS pozycja bez znaczenia (graf: padding)
                        continue
                    row = np.where(c.allowed(), lp[p], -np.inf)
                    for t in np.argpartition(-row, K)[:K]:
                        if np.isfinite(row[t]):
                            nxt.append((s + float(row[t]), toks + [int(t)], c.push(int(t)), int(t) == EOS))
                partial = nxt
            for s, toks, c, ended in partial:
                cand.append((s, state, out, toks, c, ended))
        cand.sort(key=lambda z: -z[0])
        live, seen = [], set()
        for s, state, out, toks, c, ended in cand:
            buf = np.concatenate([state[Bf["in"]], np.array([toks], dtype=state[Bf["in"]].dtype)], axis=1)
            key = tuple(buf[0].tolist()[: (buf[0].tolist().index(EOS) + 1) if EOS in buf[0].tolist() else None])
            if key in seen:
                continue
            seen.add(key)
            if ended:
                n = len(key) - 3
                done.append((s / max(n, 1) ** alpha, list(key)))
                continue
            if len(live) < B:
                st = sp.next_state(out)
                tk = np.array([toks], dtype=state[T["in"]].dtype)
                st[T["in"]], st[U["in"]], st[Bf["in"]] = tk, np.ones_like(state[U["in"]]), buf
                if not np.all(out[sp.d["counter"]["out"]] < sp.d["max_len"]):
                    done.append((s / max(buf.shape[1] - 3, 1) ** alpha, buf[0].tolist()))
                    continue
                live.append((s, st, c))
        if len(done) >= B and live and max(z[0] for z in done) > live[0][0] / max(3 * (k + 1), 1) ** alpha:
            break
    done.sort(key=lambda z: -z[0])
    return done


def main():
    split_dir, folder, out_json = sys.argv[1:4]
    tau = float(sys.argv[sys.argv.index("--tau") + 1]) if "--tau" in sys.argv else 0.2
    B = int(sys.argv[sys.argv.index("--beam") + 1]) if "--beam" in sys.argv else 3
    always = "--all" in sys.argv
    sp = G.Split(split_dir)
    files = sorted(glob.glob(os.path.join(folder, "*.png")))
    res, t_g, t_b, n_b = {}, 0.0, 0.0, 0
    for f in files:
        x = G.preprocess(f)
        t = time.perf_counter()
        ids, margin = greedy_read(sp, x)
        t_g += time.perf_counter() - t
        lat = app_latex(ids)
        tr = parse([lat])[0]
        r = {"onnx": lat, "uncertain": False, "greedy": lat, "margin": round(margin, 3),
             "greedy_ok": "error" not in tr and not tr.get("uncertain")}
        doubt = "error" in tr or tr.get("uncertain") or margin < tau
        if always or doubt:
            n_b += 1
            t = time.perf_counter()
            finals = beam_read(sp, x, B=B)
            t_b += time.perf_counter() - t
            lats = list(dict.fromkeys(app_latex(ids2) for _, ids2 in finals))[:2 * B]
            trs = parse(lats) if lats else []
            ok = [l for l, q in zip(lats, trs) if "error" not in q and not q.get("uncertain")]
            r["beam"] = True
            r["alts"] = [l for l in ok if l != lat][:3]
            r["finals"], r["ok"] = lats, ok  # do pomiaru (inne τ, „dobra wersja gdziekolwiek w wiązce”)
            if ok and ok[0] != lat and doubt:
                r["onnx"], r["uncertain"], r["check"] = ok[0], True, "beam"
            elif ok and ok[0] != lat:
                r["uncertain"], r["check"] = True, "beam"  # zachłanny „pewny”, a wiązka woli inną wersję
        res[os.path.splitext(os.path.basename(f))[0]] = r
    json.dump(res, open(out_json, "w"), ensure_ascii=False, indent=1)
    print(f"wycinki: {len(files)}, wiązka: {n_b} ({100 * n_b / max(len(files), 1):.0f} %), czas zachłanny {t_g:.1f} s, wiązka {t_b:.1f} s")


if __name__ == "__main__":
    main()
