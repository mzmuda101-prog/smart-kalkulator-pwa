"""Testy B3c: generator zdjęć, składanie linijek, kontrola wycieku, plan zbioru. Uruchamia je test/scanner-train.js (pomija, gdy brak venv albo danych).
SCANNER_TRAIN_FULL=1 dodaje krótki trening z przerwaniem i wznowieniem (kilkanaście kroków, kilkanaście sekund obciążenia)."""
import json
import os
import subprocess
import sys
import tempfile
from pathlib import Path

import numpy as np

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
sys.path.insert(0, str(HERE))
import compose  # noqa: E402
import kartka  # noqa: E402

fails = 0


def ok(name, cond, info=""):
    global fails
    if not cond:
        fails += 1
        print(f"  x {name} -> {info}")


def strokes(seed):
    r = np.random.default_rng(seed)
    t = np.linspace(0, 1, 30)
    return [np.stack([t * 200 + r.normal(0, 2, 30), 40 * np.sin(6 * t) + 50], 1), np.stack([np.full(10, 80.0), np.linspace(0, 100, 10)], 1)]


# generator: to samo ziarno = ten sam obraz, inne ziarno = inny
a, pa = kartka.render(strokes(1), 5)
b, _ = kartka.render(strokes(1), 5)
c, _ = kartka.render(strokes(1), 6)
ok("generator: to samo ziarno daje ten sam obraz", a.tobytes() == b.tobytes())
ok("generator: inne ziarno daje inny obraz", a.tobytes() != c.tobytes())
ok("generator: obraz RGB w rozsądnym rozmiarze", a.mode == "RGB" and 40 < a.width < 1500 and 20 < a.height < 700, a.size)
cl, pc = kartka.render(strokes(1), 5, clean=True)
ok("czysty obraz jest jasny z ciemną kreską", np.asarray(cl).mean() > 200 and np.asarray(cl).min() < 80 and pc["clean"])
dark = [np.asarray(kartka.render(strokes(1), s)[0]).min() for s in range(10)]
ok("na zdjęciu kreska zawsze widoczna (nie zlewa się z papierem)", max(dark) < 140, dark)

bank = compose.Bank()
ok("znaki: cyfry, litery, operatory, \\ne, \\le dostępne", all(bank.has(t) for t in list("0123456789xyzabn+-=():") + ["\\cdot", "\\to", "\\infty", "\\leq", "\\neq"]))
made = [compose.compose(s, bank) for s in range(60)]
good = [m for m in made if m]
elig = [i for i in range(60) if len(compose.school_label(i).split()) >= 5]
ok("linijki: wzory krótsze niż 5 tokenów odpadają, reszta prawie zawsze się układa", len(good) >= 0.93 * len(elig) and all(len(m["latex"].split()) >= 5 for m in good), (len(good), len(elig)))
ok("linijki: etykieta z pełnego układu = etykieta z samego losowania (ten sam wzór)", all(m["latex"] == compose.school_label(s) for s, m in enumerate(made) if m))
ok("linijki: deterministyczne", compose.compose(3, bank)["latex"] == compose.compose(3, bank)["latex"] and all(np.array_equal(x, y) for x, y in zip(compose.compose(3, bank)["strokes"], compose.compose(3, bank)["strokes"])))
fr = next(m for m in good if "\\frac" in m["latex"])
ok("ułamek ma kreskę ułamkową (kreska pozioma szersza niż wysoka)", any(np.ptp(s[:, 0]) > 4 * max(np.ptp(s[:, 1]), 1) for s in fr["strokes"]))
mz = compose.compose(7, bank, mateusz=True)
ok("znaki Mateusza dają rastry (gdy są na dysku)", not bank.m or (mz is not None and (mz["masks"] or not any(t in mz["latex"] for t in "0123456789+-=():x"))), mz and mz["latex"])

# kontrola wycieku: wzór z arkusza, ten sam w innym zapisie i swobodny
with tempfile.TemporaryDirectory() as d:
    rows = [{"id": "ark", "label": "36:(4+2)\\cdot 3-5^{2}+14"}, {"id": "ark2", "label": "36 \\div ( 4 + 2 ) \\times 3 - 5 ^ 2 + 14"},
            {"id": "ok", "label": "7+81:9\\cdot 2"}, {"id": "dup", "label": "7 + 81 : 9 \\cdot 2"}]
    f = Path(d) / "in.json"
    f.write_text(json.dumps(rows))
    subprocess.run(["node", str(HERE / "block.mjs"), "filter", str(f), str(Path(d) / "out.json")], cwd=ROOT, check=True, capture_output=True)
    out = json.loads((Path(d) / "out.json").read_text())
    ok("wyciek: wzór z arkusza i jego inny zapis odpadają, nowy zostaje raz", [o["id"] for o in out] == ["ok"], out)
    ok("tokeny dla nowego wzoru są w słowniku", out and all(0 <= i < 687 for i in out[0]["ids"]))

# --maxDup: do N próbek tego samego wzoru (różne osoby), reszta to duplikat
with tempfile.TemporaryDirectory() as d:
    rows = [{"id": str(i), "label": "7+81:9\\cdot 2"} for i in range(5)] + [{"id": "z", "label": "3+4"}]
    f = Path(d) / "in.json"
    f.write_text(json.dumps(rows))
    for md, want in ((1, 2), (3, 4)):
        subprocess.run(["node", str(HERE / "block.mjs"), "filter", str(f), str(Path(d) / "o.json"), f"--maxDup={md}"], cwd=ROOT, check=True, capture_output=True)
        ok(f"--maxDup={md}: tyle próbek tego samego wzoru", len(json.loads((Path(d) / "o.json").read_text())) == want)

# plan: żaden wzór z planu nie jest na liście zabronionych, znaków Mateusza <= 5%
import build  # noqa: E402

with tempfile.TemporaryDirectory() as d:
    class A:
        n, valid, seed, mateusz = 400, 20, 3, 0.04
    train, valid = build.plan(A, Path(d))
    block = subprocess.run(["node", "-e", "import('./scripts/scanner-train/block.mjs').then(m=>{const b=m.buildBlock();const rows=JSON.parse(require('fs').readFileSync(process.argv[1],'utf8'));console.log(JSON.stringify(rows.filter(r=>!m.check(b,r.label).ok).length))})", str(Path(d) / "plan.json")],
                           cwd=ROOT, capture_output=True, text=True)
    plan = json.loads((Path(d) / "plan.json").read_text())
    Path(d, "rows.json").write_text(json.dumps([{"label": x["label"]} for x in train + valid]))
    r = subprocess.run(["node", "-e", "import('./scripts/scanner-train/block.mjs').then(m=>{const b=m.buildBlock();const rows=JSON.parse(require('fs').readFileSync(process.argv[1],'utf8'));console.log(rows.filter(r=>!m.check(b,r.label).ok).length)})", str(Path(d) / "rows.json")], cwd=ROOT, capture_output=True, text=True)
    ok("plan: ani jednego wzoru z listy zabronionych", r.stdout.strip() == "0", (r.stdout, r.stderr[-300:]))
    ok("plan: rozmiar i miks", len(train) >= 0.9 * A.n and sum(x["src"] == "school-m" for x in train) <= 0.05 * A.n, (len(train), {s: sum(x["src"] == s for x in train) for s in ("mw", "syn", "school", "school-m")}))
    cnt = {k: sum(x["src"].startswith(k) for x in train) for k in ("mw", "syn", "school")}
    tot = sum(cnt.values())
    ok("plan: miks 50/20/30 (±3 pp)", abs(cnt["mw"] / tot - 0.5) < 0.03 and abs(cnt["syn"] / tot - 0.2) < 0.03 and abs(cnt["school"] / tot - 0.3) < 0.03, cnt)
    ok("plan: znaki Mateusza najwyżej 4% (+1 próbka)", sum(x["src"] == "school-m" for x in train) <= 0.04 * tot + 1, tot)
    ok("plan: ręczne mw — ten sam wzór najwyżej 4 razy", max(__import__("collections").Counter(x["norm"] for x in train if x["src"] == "mw").values()) <= 4)
    ok("plan: ten sam plan przy ponownym wywołaniu", build.plan(A, Path(d))[0][:5] == train[:5])

if os.environ.get("SCANNER_TRAIN_FULL"):
    py = sys.executable
    with tempfile.TemporaryDirectory() as d:
        subprocess.run([py, "-I", str(HERE / "build.py"), "--out", d + "/data", "--n", "64", "--valid", "16", "--shard", "32", "--workers", "2"], cwd=ROOT, check=True, capture_output=True)
        tr = [py, "-I", str(HERE / "train.py"), "--data", d + "/data", "--run", d + "/run", "--bs", "4", "--ckpt-every", "3", "--val-every", "100"]
        subprocess.run(tr + ["--max-steps", "5"], cwd=ROOT, check=True, capture_output=True)
        st1 = json.loads((Path(d) / "run/status.json").read_text())
        subprocess.run(tr, cwd=ROOT, check=True, capture_output=True)
        st2 = json.loads((Path(d) / "run/status.json").read_text())
        ok("trening: zatrzymany na 5 krokach, wznowiony do końca", st1["step"] == 5 and st2["state"] == "gotowe" and st2["step"] == st2["total"] > 5 and (Path(d) / "run/model-final.pt").exists(), (st1, st2))

print("test_train: " + ("BŁĘDY %d" % fails if fails else "ok"))
sys.exit(1 if fails else 0)
