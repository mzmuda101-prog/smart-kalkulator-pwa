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

T_VOC = json.loads((ROOT / "models/texo-int8/vocab.json").read_text())
bank = compose.Bank()
ok("znaki: cyfry, litery, operatory, \\ne, \\le dostępne", all(bank.has(t) for t in list("0123456789xyzabn+-=():") + ["\\cdot", "\\to", "\\infty", "\\leq", "\\neq"]))
made = [compose.compose(s, bank) for s in range(60)]
good = [m for m in made if m]
elig = [i for i in range(60) if compose.MIN_TOKENS <= len(compose.school_label(i).split()) <= compose.MAX_TOKENS]
ok("linijki: wzory krótsze niż 5 i dłuższe niż 40 tokenów odpadają, reszta prawie zawsze się układa", len(good) >= 0.93 * len(elig) and all(len(m["latex"].split()) >= 5 for m in good), (len(good), len(elig)))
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

# cel treningu = to, co widać: × i ÷ nie zamieniają się w · i :, jeden zapis funkcji, relacji i klamer (próba 1: \\times i \\div 0 razy w 49 560 etykietach)
with tempfile.TemporaryDirectory() as d:
    want = {"a": ("12\\times 0.7\\div 5:3\\cdot x", "1 2 \\times 0 . 7 \\div 5 : 3 \\cdot x"), "b": ("sinx+lnx\\ge 2\\ne 7", "\\sin x + \\ln x \\geq 2 \\neq 7"),
            "c": ("{ \\frac 1 7 } x ^ { { 8 } } + \\sqrt 3", "\\frac { 1 } { 7 } x ^ { 8 } + \\sqrt { 3 }"), "d": ("{a+b}^2-{x}", "{ a + b } ^ { 2 } - x")}
    f = Path(d) / "in.json"
    f.write_text(json.dumps([{"id": k, "label": v[0]} for k, v in want.items()]))
    subprocess.run(["node", str(HERE / "block.mjs"), "filter", str(f), str(Path(d) / "o.json"), "--noScope"], cwd=ROOT, check=True, capture_output=True)
    out = {o["id"]: o for o in json.loads((Path(d) / "o.json").read_text())}
    ok("cel treningu: ×, ÷, sin, ln, ≥, ≠ i klamry w jednym zapisie", {k: o["norm"] for k, o in out.items()} == {k: v[1] for k, v in want.items()}, {k: o["norm"] for k, o in out.items()})
    ok("numery tokenów: \\geq (tak pisze baza), nie \\ge", T_VOC[out["b"]["ids"][out["b"]["norm"].split().index("\\geq")]] == "\\geq")
    # te same wzory podane jako walidacja odpadają
    (Path(d) / "wal.json").write_text(json.dumps([want["a"][0], "\\sin x + \\ln x \\geq 2 \\neq 7"]))
    subprocess.run(["node", str(HERE / "block.mjs"), "filter", str(f), str(Path(d) / "o2.json"), "--noScope", "--block=" + d + "/wal.json"], cwd=ROOT, check=True, capture_output=True)
    ok("wzór z walidacji nie wchodzi do treningu, też w innym zapisie (sin, ≥)", [o["id"] for o in json.loads((Path(d) / "o2.json").read_text())] == ["c", "d"])

# plan: żaden wzór z planu nie jest na liście zabronionych, znaków Mateusza <= 5%
import build  # noqa: E402

with tempfile.TemporaryDirectory() as d:
    class A:
        n, valid, seed, mateusz = 4000, None, 3, 0.04
    train = build.plan(A, Path(d))
    Path(d, "rows.json").write_text(json.dumps([{"label": x["label"], "scope": x["src"] != "druk"} for x in train]))
    r = subprocess.run(["node", "-e", "import('./scripts/scanner-train/block.mjs').then(m=>{const b=m.buildBlock();const rows=JSON.parse(require('fs').readFileSync(process.argv[1],'utf8'));console.log(rows.filter(r=>!m.check(b,r.label,60,r.scope).ok).length)})", str(Path(d) / "rows.json")], cwd=ROOT, capture_output=True, text=True)
    ok("plan: ani jednego wzoru z listy zabronionych", r.stdout.strip() == "0", (r.stdout, r.stderr[-300:]))
    ok("plan: rozmiar i miks", len(train) >= 0.9 * A.n and sum(x["src"] == "school-m" for x in train) <= 0.05 * A.n, (len(train), {s: sum(x["src"] == s for x in train) for s in ("mw", "syn", "school", "school-m")}))
    tot = len(train)
    cnt = {k: sum(x["src"].replace("school-m", "school") == k for x in train) / tot for k in build.MIX}
    ok("plan: miks jak w MIX (±1 pp)", abs(sum(build.MIX.values()) - 1) < 1e-9 and all(abs(cnt[k] - v) < 0.01 for k, v in build.MIX.items()), cnt)
    frozen = {m["id"] for s in ("latexocr-druk", "latexocr-reczne") for r in {ROOT, Path(subprocess.run(["git", "rev-parse", "--git-common-dir"], cwd=ROOT, capture_output=True, text=True).stdout.strip()).resolve().parent}
              for f in [r / "test/fixtures-local" / s / "manifest.json"] if f.exists() for m in json.loads(f.read_text())}
    ok("plan: druk bez zamrożonych próbek (po id)", not frozen & {x["id"] for x in train if x["src"] == "druk"})
    # symbole potrzebne w szkole: pada, gdy któregoś brak (tak jak w próbie 1)
    ok("symbole szkolne: żadnych braków w planie", not build.symbol_gaps(train, T_VOC), build.symbol_gaps(train, T_VOC))
    dot, tim = T_VOC.index("\\cdot"), T_VOC.index("\\times")
    ones = [{**x, "ids": [T_VOC.index(c) for c in "12+x"]} for x in train]
    miss = {g[0] for g in build.symbol_gaps(ones, T_VOC)}
    ok("układy: bez długich liczb, stopni pierwiastka i potęg ujemnych w piśmie albo w druku budowa staje", all(f"{n} ({w})" in miss for n in ("liczby 7-9 cyfr", "4+ zera pod rząd", "pierwiastek 3. stopnia", "potęga ujemna") for w in ("pismo", "druk")), miss)
    old = [{**x, "ids": [dot if i == tim else i for i in x["ids"]]} for x in train]
    ok("symbole szkolne: etykiety ze sklejonym × (jak w próbie 1) są odrzucane", {g[0] for g in build.symbol_gaps(old, T_VOC)} == {"\\times", "znak × (pismo)", "znak × (druk)"}, build.symbol_gaps(old, T_VOC))
    got = {s: build.draw_item(next(x for x in train if x["src"] == s), build.banks(), build.lo_images(train)) for s in ("druk", "druk-s")}
    ok("druk: obrazy z latex-ocr i z czcionek mają ciemny tusz", all(g and np.asarray(g[0].convert("L")).min() < 120 for g in got.values()))
    ok("plan: znaki Mateusza najwyżej 4% (+1 próbka)", sum(x["src"] == "school-m" for x in train) <= 0.04 * tot + 1, tot)
    ok("plan: ręczne mw — ten sam wzór najwyżej 4 razy", max(__import__("collections").Counter(x["norm"] for x in train if x["src"] == "mw").values()) <= 4)
    ok("plan: ten sam plan przy ponownym wywołaniu", build.plan(A, Path(d))[:5] == train[:5])

if os.environ.get("SCANNER_TRAIN_FULL"):
    py = sys.executable
    with tempfile.TemporaryDirectory() as d:
        subprocess.run([py, "-I", str(HERE / "build.py"), "--out", d + "/data", "--n", "100", "--bez-kontroli", "--shard", "32", "--workers", "2"], cwd=ROOT, check=True, capture_output=True)
        tr = [py, "-I", str(HERE / "train.py"), "--data", d + "/data", "--run", d + "/run", "--bs", "4", "--ckpt-every", "3", "--val-every", "100"]
        subprocess.run(tr + ["--max-steps", "5"], cwd=ROOT, check=True, capture_output=True)
        st1 = json.loads((Path(d) / "run/status.json").read_text())
        subprocess.run(tr, cwd=ROOT, check=True, capture_output=True)
        st2 = json.loads((Path(d) / "run/status.json").read_text())
        ok("trening: zatrzymany na 5 krokach, wznowiony do końca", st1["step"] == 5 and st2["state"] == "gotowe" and st2["step"] == st2["total"] > 5 and (Path(d) / "run/model-final.pt").exists(), (st1, st2))

import blend  # noqa: E402
import valid  # noqa: E402

t = {0.0: {"pismo": 36.0, "druk": 2.0}, 0.15: {"pismo": 25.0, "druk": 1.0}, 0.2: {"pismo": 24.0, "druk": 1.0}, 1.0: {"pismo": 12.0, "druk": 14.0}}
ok("uśrednianie: przy remisie (5%) wygrywa udział bliższy bazie, a nie najlepszy na samym piśmie", blend.choose(t) == 0.15, blend.choose(t))
t = {0.0: {"pismo": 36.0, "druk": 2.0, "zera": 20.0}, 0.2: {"pismo": 24.0, "druk": 1.0, "zera": 15.0}, 1.0: {"pismo": 2.0, "druk": 1.0, "zera": 25.0}}
ok("uśrednianie: udział gubiący zera częściej niż baza odpada, choć ma najlepszy CER", blend.choose(t) == 0.2, blend.choose(t))
ok("sprawdzian zer: zgubione zero i zły stopień pierwiastka to błąd, reszta wzoru nie",
   valid.missed("zera", ["1 0 0 0 0 0 0 + x", "5 0 0 0 = y", "1 2 3 4"], ["1 0 0 0 0 0 + x", "5 \\, 0 0 0 - z", "1 2 3 4"]) == 33.33
   and valid.missed("stopnie", ["\\sqrt [ 3 ] { 8 }", "\\sqrt [ 4 ] { x }"], ["\\sqrt[3] { 9 }", "\\sqrt { x }"]) == 50)
big = [compose.tex(compose.longnum(np.random.default_rng(i))).split() for i in range(300)]
ok("długie liczby: 4-9 cyfr, nie zaczynają się od zera (poza 0,...), bywają serie 4+ zer i powtórzenia",
   all(4 <= sum(c.isdigit() for c in b) <= 9 and (b[0] != "0" or b[1] in ",.") for b in big) and sum("0000" in "".join(b) for b in big) > 60 and {sum(c.isdigit() for c in b) for b in big} == set(range(4, 10)))
own = [{a.tobytes() for c in "0123456789" for st in g[c] for a in st if len(a) > 3} for g in (bank.g, compose.Bank(False, valid=True).g)]
ok("cyfry walidacji i treningu to inne próbki pisma", own[0] and own[1] and not own[0] & own[1])
ok("zdjęcia podręcznika: numer zadania i kropka na końcu nie liczą się, liczby dziesiętne zostają",
   [valid.trim(x) for x in ("6 . 1 2 4 . x = 2 .", "( b ) f ( x ) = 1", "3.5 + x", "y=0,5 ,")] == ["x = 2", "f ( x ) = 1", "3.5 + x", "y=0,5"])

print("test_train: " + ("BŁĘDY %d" % fails if fails else "ok"))
sys.exit(1 if fails else 0)
