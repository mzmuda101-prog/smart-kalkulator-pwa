# Pewność znaków modelu (spec 2026-12-01-pewnosc-znakow). Dwa tryby:
#   ident <stary.onnx> <nowy.onnx> <folder>…  — Python ORT, przygotowanie jak run.py: numery tokenów stary == nowy
#       (co do jednego), kroki scores/alt 1:1 z tokenami, p1 = token wybrany; kod 1 przy różnicy.
#   gate <repo> <wzorzec.json> <res.json>…    — odczyty kodem apki z pewnością (app-read.mjs z workerem, który oddaje
#       conf/confs), ocena jak score.js (kategoria per wzór: node score.js --cats) i bramka dla progów 0.3…0.95.
# Użycie: ~/.venvs/paddle-onnx/bin/python -I conf-bench.py ident|gate …
import glob, json, os, subprocess, sys, tempfile
import numpy as np

def ident(old, new, folders):
    import onnxruntime as ort
    from PIL import Image, ImageOps
    src = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "run.py"), encoding="utf-8").read()
    ns = {"np": np, "Image": Image, "ImageOps": ImageOps}
    exec(src[src.index("def preprocess"):src.index("def decode")], ns)  # preprocess() z run.py bez kodu startowego
    so = ort.SessionOptions(); so.log_severity_level = 3
    a = ort.InferenceSession(old, so, providers=["CPUExecutionProvider"])
    b = ort.InferenceSession(new, so, providers=["CPUExecutionProvider"])
    n = bad = 0
    for f in sorted(p for d in folders for p in glob.glob(os.path.join(d, "*.png"))):
        x = ns["preprocess"](f)
        t0 = a.run(None, {"x": x})[0][0]
        t1, sc, alt = b.run(None, {"x": x})
        t1 = t1[0]; n += 1
        ok = np.array_equal(t0, t1) and len(sc) == len(t1) == len(alt) and sc.shape[1] == 2
        live = ~((sc[:, 0] == 1) & (sc[:, 1] == 0) & (alt == 0))  # wiersze tokenów startowych
        ok = ok and bool(np.all(sc[:, 0] >= sc[:, 1])) and bool(np.all(alt[live] != t1[live]))
        if not ok: bad += 1; print("RÓŻNICA", f, len(t0), len(t1), sc.shape, alt.shape)
    print(f"tokeny identyczne: {n - bad}/{n}")
    return 1 if bad else 0

THR = [0.3, 0.4, 0.5, 0.6, 0.7, 0.75, 0.8, 0.85, 0.9, 0.95]

def gate(repo, ref, files):
    score = os.path.join(repo, "scripts/formula-onnx/score.js")
    rows = {}
    for f in files:
        res = json.load(open(f))
        with tempfile.NamedTemporaryFile(suffix=".json") as t:
            subprocess.run(["node", score, repo, os.path.abspath(f), os.path.abspath(ref), "--cats", t.name], check=True, stdout=subprocess.DEVNULL)
            cats = json.load(open(t.name))  # id → {same, error, trUnsure}
        rows[f] = (res, cats)
    out = {}
    for f, (res, cats) in rows.items():
        good = [r.get("conf", 1) for k, r in res.items() if k in cats and cats[k]["same"] and not cats[k]["error"]]
        badc = [r.get("conf", 1) for k, r in res.items() if k in cats and not cats[k]["same"] and not cats[k]["error"]]
        lv = {"minDobre": round(min(good), 4) if good else None, "maxZle": round(max(badc), 4) if badc else None,
              "zleConf": sorted(round(c, 4) for c in badc), "progi": {}}
        for T in THR:
            for rules in ("conf", "conf+root+suspect", "conf+weak+root+suspect"):
                c = {"ok": 0, "niepewneDobre": 0, "niepewneZle": 0, "blad": 0, "cichoZle": 0, "cichoZleIds": []}
                for k, m in cats.items():
                    if k not in res: continue  # wycinki z nagrania: tylko kilka linii zestawu
                    r = res[k]
                    if m["error"]: c["blad"] += 1; continue
                    # zawsze: niepewny z tłumacza (bez reguły „suspect”) i sąsiednia linia; reszta wg zestawu reguł
                    uns = m["trUnsure"] or bool(r.get("otherLine")) or r.get("conf", 1) < T
                    if "root" in rules: uns = uns or (r.get("check") == "root" and m.get("trCheck") != "root")  # rootLost z workera
                    if "suspect" in rules: uns = uns or m.get("trCheck") == "suspect"
                    if "weak" in rules: uns = uns or bool(r.get("weak"))
                    key = ("niepewneDobre" if m["same"] else "niepewneZle") if uns else ("ok" if m["same"] else "cichoZle")
                    c[key] += 1
                    if key == "cichoZle": c["cichoZleIds"].append(k)
                lv["progi"][f"{T}|{rules}"] = c
        out[f] = lv
    json.dump(out, sys.stdout, ensure_ascii=False, indent=1)
    return 0

if __name__ == "__main__":
    mode, *rest = sys.argv[1:]
    sys.exit(ident(rest[0], rest[1], rest[2:]) if mode == "ident" else gate(rest[0], rest[1], rest[2:]))
