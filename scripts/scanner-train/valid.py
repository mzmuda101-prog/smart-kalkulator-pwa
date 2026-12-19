"""Zbiory walidacyjne: widać na nich regres w trakcie treningu i na nich wybiera się udział przy uśrednianiu wag (blend.py). Rozłączne z pięcioma zamrożonymi
zbiorami (block.mjs: etykieta, ten sam wzór w innym zapisie, ta sama matematyka) i z treningiem (build.py omija te wzory). Nie ma tu HME100K ani arkusza-01.
  pismo        300 x MathWriting valid (inne osoby niż w treningu) przez „aparat” (kartka.py): nowa umiejętność
  crohme       do 300 x CROHME z linxy/LaTeX_OCR human_handwrite, czysty obraz jak w treningu bazy: cudze pismo, które baza już umie (zastępcze dla zdjęć HME100K;
               przez „aparat” baza ma na nim 31% CER, więc nie mierzyłoby starej umiejętności)
  druk         300 x latex-ocr full_validation (im2latex, CC0), czysty druk
  zdjecia      prawdziwe zdjęcia telefonem: wzory z podręcznika, ramki z przebiegu bench:scanner-doc (tylko tam, gdzie apka trafiła w ramkę i odczyt)
Wynik: <out>/<zbiór>.npz (obrazy 384x384 po kodzie apki) + <zbiór>.json (id, etykieta). Zdjęcia są opcjonalne (leżą tylko u Mateusza).
Użycie: python -I valid.py --out DIR [--zdjecia FOLDER_ZE_ZDJECIAMI --ramki ramki.json --odczyt wynik.json --wzorce podrecznik-zrodlo.tsv]"""
import argparse
import io
import json
import re
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageOps

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
sys.path.insert(0, str(HERE.parent / "scanner-dataset"))
import build as B  # noqa: E402
import kartka  # noqa: E402
import sets  # noqa: E402
from prepclient import Prep, unpack  # noqa: E402

CROHME = Path.home() / "datasets/latex-ocr/human/train.parquet"
SETS = ["pismo", "crohme", "druk", "zdjecia"]
SEED, N = 20261219, 300
# ramki, które mimo dobrego odczytu apki nie obejmują całego wzoru (albo obejmują obcy): obejrzane 2026-12-19
BAD_CROP = set("s3-26 s5-82 s9-186 s14-235 s15-241 s17-275 s21-305 s21-306 s21-309 s21-311 s21-327 s22-329 s22-330 s22-331 s22-350".split())


def trim(s):
    """Zdjęcia podręcznika: numer zadania („6.124.”, „(b)”) i kropka na końcu zdania nie należą do wzoru; znikają z etykiety i z odczytu."""
    s = re.sub(r"^\s*(\(\s*[a-z]\s*\)|\d\s*\.\s*\d(\s*\d)*\s*a?\s*[.:]?)\s*(?=[a-zA-Z])", "", s)
    return re.sub(r"\s*[.,;]\s*$", "", s)


def rgb(data):
    im = Image.open(io.BytesIO(data)).convert("RGBA")
    return Image.alpha_composite(Image.new("RGBA", im.size, "white"), im).convert("RGB")


def as_photo(im, seed, opts=None):
    """Czarny wzór na białym -> (zdjęcie kartki, parametry): powtórka druku w build.py."""
    ink = ImageOps.expand(ImageOps.invert(im.convert("L")), border=16, fill=0)
    if ink.height > 220:
        ink = ink.resize((max(1, int(ink.width * 220 / ink.height)), 220), Image.LANCZOS)
    return kartka.photo(ink, float(np.clip(ink.height * 0.4, 18, 110)), np.random.default_rng(seed), opts=opts)


def pick(rows, n, work, name, scope, max_dup=1):
    """Losowe n wzorów po filtrze wycieku i słownika."""
    order = np.random.default_rng(SEED).permutation(len(rows))
    return B.node_filter([rows[i] for i in order], work / f"valid-{name}.json", max_dup, scope)[:n]


def rows_of(name, work):
    """-> [(id, etykieta, obraz PIL)]"""
    import pyarrow.parquet as pq
    if name == "pismo":
        out = []
        for i, r in enumerate(pick(B.mw_labels("valid", 2), N, work, name, True)):
            sp, shard, idx = r["id"].split(":")
            st = [s.astype(float) for s in B.load_mw(sp, int(shard))[int(idx)][1]]
            out.append((r["id"], r["norm"], kartka.render(st, SEED + i)[0]))
        return out
    if name == "crohme":
        t = pq.read_table(CROHME).to_pylist()
        sel = pick([{"id": str(i), "label": x["text"]} for i, x in enumerate(t)], N, work, name, False, max_dup=4)  # ten sam wzór od różnych osób
        return [(f"crohme:{r['id']}", r["norm"], rgb(t[int(r["id"])]["image"]["bytes"])) for r in sel]
    data = {rid: (lab, d) for rid, lab, d in sets.parquet_rows("lo-print")}
    sel = pick([{"id": k, "label": v[0]} for k, v in data.items()], N, work, name, False)
    return [(r["id"], r["norm"], rgb(data[r["id"]][1])) for r in sel]


def photos(a):
    """Wycinki ze zdjęć podręcznika: ramka z apki, ale tylko tam, gdzie apka przeczytała ten wzór dobrze (czyli ramka obejmuje właśnie jego)."""
    ok = {r["id"] for r in json.loads(Path(a.odczyt).read_text())["rows"] if r.get("stage") == "ok"}
    tap = {r["id"]: r for r in json.loads(Path(a.ramki).read_text())["rows"]}
    lines = [x.split("\t") for x in Path(a.wzorce).read_text().splitlines() if x and not x.startswith("#")]
    pics = sorted(p for p in Path(a.zdjecia).iterdir() if p.suffix.lower() in (".jpg", ".jpeg", ".png"))
    out = []
    for n, c in enumerate(lines):  # numeracja jak w doc.mjs: s<strona>-<kolejny wzór w pliku>
        i = f"s{c[0]}-{n + 1}"
        if i in ok - BAD_CROP and tap[i].get("tap"):
            im, b = ImageOps.exif_transpose(Image.open(pics[int(c[0]) - 1])).convert("RGB"), tap[i]["tap"]
            out.append((i, c[3], im.crop((int(b["x"] * im.width), int(b["y"] * im.height), int((b["x"] + b["w"]) * im.width), int((b["y"] + b["h"]) * im.height)))))
    return out


def load(d):
    """Katalog -> {zbiór: (etykiety, obrazy u8)} dla zbiorów, które są na dysku."""
    d = Path(d)
    return {s: ([r["label"] for r in json.loads((d / f"{s}.json").read_text())], np.load(d / f"{s}.npz")["u8"]) for s in SETS if (d / f"{s}.npz").exists()}


def cer(model, data, dev):
    """{zbiór: CER w %} na zbiorach z load(); ta sama miara co ocena na zbiorach zamrożonych."""
    import evaluate as E
    out = {}
    for s, (labels, u8) in data.items():
        reads = E.read_all(model, u8, dev)
        f = trim if s == "zdjecia" else str
        out[s] = round(100 * E.score([f(x) for x in labels], [f(x) for x in reads])["cer"], 2)
    return out


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", required=True)
    for k in ("zdjecia", "ramki", "odczyt", "wzorce"):
        ap.add_argument("--" + k)
    a = ap.parse_args()
    out = Path(a.out)
    (out / "work").mkdir(parents=True, exist_ok=True)
    for s in SETS:
        if (out / f"{s}.npz").exists():
            continue
        if s == "zdjecia" and not a.zdjecia:
            print("zdjecia: pominięte (brak --zdjecia)")
            continue
        rows = photos(a) if s == "zdjecia" else rows_of(s, out / "work")
        with Prep() as p:
            u8 = np.stack([unpack(b) for b in p.blobs([r[2] for r in rows])])
        (out / f"{s}.json").write_text(json.dumps([{"id": r[0], "label": r[1]} for r in rows], ensure_ascii=False))
        np.savez_compressed(out / f"{s}.npz", u8=u8)
        print(f"{s}: {len(rows)} obrazów", flush=True)


if __name__ == "__main__":
    main()
