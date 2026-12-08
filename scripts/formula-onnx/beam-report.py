# Raport wiązki (beam.py --all) dla różnych τ: trigger i wynik wg score.js (granice/zeszyt) albo exact (HME100K).
# Użycie: python -I beam-report.py <wynik.json> <zestaw.json | hme:gt.json> <folder_tymczasowy>
import json, os, re, subprocess, sys
res_path, kind, S = sys.argv[1], sys.argv[2], sys.argv[3]   # kind: ścieżka zestawu .json albo „hme:<gt.json>”
res = json.load(open(res_path)); repo = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), "../.."))
os.chdir(repo + "/scripts/formula-onnx")
def norm(s):
    s = re.sub(r"\\(left|right|limits|displaystyle|mathrm|operatorname)(?![a-zA-Z])", "", s)
    s = s.replace("\\rightarrow", "\\to").replace("\\leq", "\\le").replace("\\geq", "\\ge")
    return re.sub(r"\s+", "", s)
def final(v, tau):
    doubt = (not v["greedy_ok"]) or v["margin"] < tau
    ok = v.get("ok") or []
    if doubt and ok and ok[0] != v["greedy"]: return ok[0], True, True
    if doubt and ok and ok[0] != v["greedy"]: return v["greedy"], True, doubt  # wiązka biegnie tylko przy wątpliwym
    return v["greedy"], False, doubt
def score(m, tag):
    p, c = f"{S}/t-{tag}.json", f"{S}/c-{tag}.json"; json.dump(m, open(p, "w"))
    out = subprocess.run(["node", "score.js", repo, p, kind, "--cats", c], capture_output=True, text=True).stdout.strip()
    return out.split(": ", 1)[1], json.load(open(c))
taus = [0.0, 0.05, 0.1, 0.2, 0.3, 0.5]
if kind.startswith("hme:"):
    gt = json.load(open(kind[4:]))
    ex = lambda k, s: norm(s) == norm(gt[k]["answer"])
    print("HME exact zachłanny:", sum(ex(k, v["greedy"]) for k, v in res.items()), "/", len(res),
          "| dobra wersja gdziekolwiek w wiązce:", sum(ex(k, v["greedy"]) or any(ex(k, f) for f in v.get("finals", [])) for k, v in res.items()),
          "| najlepsza wersja wiązki (bez parsera):", sum(bool(v.get("finals")) and ex(k, v["finals"][0]) for k, v in res.items()))
    for tau in taus:
        fin = {k: final(v, tau) for k, v in res.items()}
        print(f"τ={tau}: trigger {sum(f[2] for f in fin.values())}, exact {sum(ex(k, f[0]) for k, f in fin.items())}, sprawdź {sum(f[1] for f in fin.values())}")
else:
    g, cg = score({k: {"onnx": v["greedy"]} for k, v in res.items()}, "g")
    print("ZACHŁANNY:", g)
    for tau in taus:
        fin = {k: final(v, tau) for k, v in res.items()}
        o, _ = score({k: {"onnx": f[0], "uncertain": f[1]} for k, f in fin.items()}, "f")
        print(f"τ={tau}: trigger {sum(f[2] for f in fin.values())}/{len(res)} → {o}")
