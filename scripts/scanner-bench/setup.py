#!/usr/bin/env python3
"""Buduje zamrożony zbiór benchmarkowy skanera w test/fixtures-local/scanner-bench/.

Cztery koszyki (każdy wzór ma plik PNG i oczekiwany zapis kalkulatora `expected`):
  - granice       : 58 drukowanych granic (wzory-przyciete + test/limits-zestaw.json)
  - listy-i-ekran : prawdziwe wycinki z klatek iPhone'a (klatki-2026-12-06b) + pułapki list/ułamków/czcionek
  - druk-ogolne   : ~60 prawdziwych drukowanych wzorów z HuggingFace (linxy/LaTeX_OCR human_handwrite_print/test)
  - reczne        : 16 wzorów z zeszytu Mateusza + ~60 ręcznych z HME100K (lokalny cache lub HF)

Użycie:
  ~/.venvs/paddle-onnx/bin/python -I scripts/scanner-bench/setup.py           (baza domyślna ~205 wzorów)
  ~/.venvs/paddle-onnx/bin/python -I scripts/scanner-bench/setup.py --full    (rozszerzona ~800–950 wzorów)
  ~/.venvs/paddle-onnx/bin/python -I scripts/scanner-bench/setup.py add-report <klatka.png> "<expected>" [id]
"""
import glob
import io
import json
import os
import re
import shutil
import subprocess
import sys
import urllib.request
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parents[2]
BENCH_DIR = ROOT / "test" / "fixtures-local" / "scanner-bench"
IMG_DIR = BENCH_DIR / "img"
PARQUET_DIR = BENCH_DIR / "parquet"
MANIFEST = BENCH_DIR / "manifest.json"
USER_AGENT = "matm0-scanner-bench"


def latex_to_expr_batch(latex_list):
    """Przepuszcza listę LaTeX-ów przez prawdziwy js/latex-to-expr.js i parser składni math-steps."""
    code = r"""
const fs = require('fs');
const { latexToExpr } = require('./js/latex-to-expr.js');
const S = require('./js/math-steps.js');
const items = JSON.parse(fs.readFileSync(0, 'utf8'));
function validSyntax(expr) {
  let body = String(expr || '').trim().replace(/\blim\s+[a-z]\s*→\s*-?(?:[\d.]+|∞)[+-]?\s+/g, '');
  const sm = /^Σ\(([a-z])=([^)]+)\.\.([^)]+)\)\s*(.*)$/.exec(body);
  if (sm) return validSyntax(sm[2]) && validSyntax(sm[3]) && (!sm[4].trim() || validSyntax(sm[4]));
  body = body.replace(/\bC\(([^;()]+);([^;()]+)\)/g, '(($1)+($2))').replace(/(\d+(?:[.,]\d+)?)%/g, '($1/100)');
  const parts = body.split(/<=|>=|[=<>≤≥]/);
  if (parts.length > 2) return false;
  for (const p of parts) {
    if (!p.trim()) return false;
    try { S._core.parse(p, { calculus: true }); } catch { return false; }
  }
  return true;
}
const out = items.map((l) => {
  const r = latexToExpr(l || '');
  if (r.error || r.uncertain || !r.expr) return null;
  if (!validSyntax(r.expr)) return null;
  return r.expr;
});
process.stdout.write(JSON.stringify(out));
"""
    p = subprocess.run(
        ["node", "-e", code],
        input=json.dumps(latex_list, ensure_ascii=False),
        text=True,
        capture_output=True,
        cwd=str(ROOT),
        check=True,
    )
    return json.loads(p.stdout)


def extract_png_matm0_meta(png_path):
    """Czyta blok tEXt 'matm0' z pliku PNG zapisanego przyciskiem Zgłoś."""
    buf = Path(png_path).read_bytes()
    p = 8
    while p < len(buf):
        ln = int.from_bytes(buf[p : p + 4], "big")
        typ = buf[p + 4 : p + 8]
        if typ == b"tEXt":
            body = buf[p + 8 : p + 8 + ln].decode("latin1")
            if body.startswith("matm0\0"):
                return json.loads(body[6:])
        p += 12 + ln
    return None


def crop_report_png(png_path, out_path):
    """Wycina obszar ramki (box) ze zgłoszenia PNG; bez metadanych kopiuje cały obraz."""
    meta = extract_png_matm0_meta(png_path)
    im = Image.open(png_path).convert("RGB")
    if meta and meta.get("box") and meta.get("canvas"):
        cw, ch = meta["canvas"]["w"], meta["canvas"]["h"]
        b = meta["box"]
        x0 = max(0, int(round(b["x"] * cw)))
        y0 = max(0, int(round(b["y"] * ch)))
        x1 = min(cw, int(round((b["x"] + b["w"]) * cw)))
        y1 = min(ch, int(round((b["y"] + b["h"]) * ch)))
        if x1 > x0 + 8 and y1 > y0 + 8:
            im = im.crop((x0, y0, x1, y1))
    im.save(out_path)


def add_report_cli(png_path, expected, item_id=None):
    if not MANIFEST.exists():
        print("Najpierw uruchom setup.py bez argumentów, aby zbudować bazę.")
        sys.exit(2)
    items = json.loads(MANIFEST.read_text("utf8"))
    if not item_id:
        base = re.sub(r"[^a-zA-Z0-9_-]+", "_", Path(png_path).stem)
        item_id = f"rep_{base}"
    rel = f"img/listy_{item_id}.png"
    crop_report_png(png_path, BENCH_DIR / rel)
    items = [x for x in items if x["id"] != item_id]
    items.append({"id": item_id, "bucket": "listy-i-ekran", "file": rel, "expected": expected, "quick": True, "tier": "default", "custom": True})
    MANIFEST.write_text(json.dumps(items, ensure_ascii=False, indent=1), "utf8")
    print(f"Dodano zgłoszenie {item_id} → {rel} (expected: {expected})")


def render_synth(text, out_path, dark=False):
    font_paths = [
        "/System/Library/Fonts/Supplemental/Times New Roman.ttf",
        "/System/Library/Fonts/Supplemental/Georgia.ttf",
        "/System/Library/Fonts/Helvetica.ttc",
    ]
    fp = next((p for p in font_paths if os.path.exists(p)), None)
    font = ImageFont.truetype(fp, 48) if fp else ImageFont.load_default()
    im = Image.new("RGB", (820, 110), (28, 30, 34) if dark else (255, 255, 255))
    d = ImageDraw.Draw(im)
    d.text((28, 28), text, fill=(235, 235, 235) if dark else (15, 15, 15), font=font)
    # przytnij do treści z białym/ciemnym marginesem 18 px
    bg = (28, 30, 34) if dark else (255, 255, 255)
    px = im.load()
    xs, ys = [], []
    for y in range(im.height):
        for x in range(im.width):
            if abs(px[x, y][0] - bg[0]) > 15:
                xs.append(x)
                ys.append(y)
    if xs:
        x0, x1 = max(0, min(xs) - 18), min(im.width, max(xs) + 19)
        y0, y1 = max(0, min(ys) - 18), min(im.height, max(ys) + 19)
        im = im.crop((x0, y0, x1, y1))
    im.save(out_path)


def load_hf_parquet(dataset, config, split):
    """Pobiera i keszuje pojedynczy plik Parquet z HuggingFace (1 żądanie HTTP, zero limitów 429)."""
    import pyarrow.parquet as pq
    PARQUET_DIR.mkdir(parents=True, exist_ok=True)
    slug = re.sub(r"[^a-zA-Z0-9_-]+", "_", f"{dataset}_{config}_{split}")
    dst = PARQUET_DIR / f"{slug}.parquet"
    if not dst.exists():
        url = f"https://huggingface.co/api/datasets/{dataset}/parquet/{config}/{split}/0.parquet"
        req = urllib.request.Request(url, headers={"User-Agent": USER_AGENT})
        tmp = dst.with_suffix(".tmp")
        with urllib.request.urlopen(req, timeout=60) as r, open(tmp, "wb") as f:
            shutil.copyfileobj(r, f)
        tmp.replace(dst)
    return pq.read_table(dst)


def save_parquet_img(img_obj, dst):
    if dst.exists():
        return
    raw_bytes = img_obj["bytes"] if isinstance(img_obj, dict) else img_obj
    Image.open(io.BytesIO(raw_bytes)).convert("RGB").save(dst)


def main():
    if len(sys.argv) >= 4 and sys.argv[1] == "add-report":
        add_report_cli(sys.argv[2], sys.argv[3], sys.argv[4] if len(sys.argv) > 4 else None)
        return
    full_mode = "--full" in sys.argv[1:]

    IMG_DIR.mkdir(parents=True, exist_ok=True)
    # zachowaj ręcznie dodane zgłoszenia (add-report: custom / rep_* / listy_*) przy odświeżaniu bazy
    kept_reports = []
    if MANIFEST.exists():
        kept_reports = [
            x for x in json.loads(MANIFEST.read_text("utf8"))
            if x.get("custom") or x["id"].startswith("rep_") or x.get("file", "").startswith("img/listy_")
        ]
        for x in kept_reports:
            x.setdefault("tier", "default")
            x["custom"] = True

    items = []

    # ── 1. Koszyk: granice (58 drukowanych granic z PDF-u zestawu) ──
    zestaw = json.loads((ROOT / "test" / "limits-zestaw.json").read_text("utf8"))
    src_lim = ROOT / "test" / "fixtures-local" / "wzory-przyciete"
    if src_lim.exists():
        for idx, z in enumerate(zestaw):
            p = src_lim / f"{z['id']}.png"
            if not p.exists():
                continue
            rel = f"img/lim_{z['id']}.png"
            shutil.copy2(p, BENCH_DIR / rel)
            items.append({"id": f"lim_{z['id']}", "bucket": "granice", "file": rel, "expected": z["input"], "quick": idx % 5 == 0, "tier": "default"})
        print(f"granice: {sum(1 for x in items if x['bucket']=='granice')}")

    # ── 2. Koszyk: listy-i-ekran (prawdziwe klatki iPhone'a + pułapki list/ułamków/ciemnego motywu) ──
    klatki_dir = ROOT / "test" / "fixtures-local" / "klatki-2026-12-06b"
    if klatki_dir.exists():
        # klatki z poprawnym wzorem ze zgłoszeń Mateusza (bez 39/47/52 które miały ucięte/błędne box)
        for num in [40, 41, 42, 43, 44, 45, 46, 48, 49, 50, 51]:
            p = klatki_dir / f"{num}.png"
            if not p.exists():
                continue
            meta = extract_png_matm0_meta(p)
            exp = meta and meta.get("read", {}).get("expr")
            if not exp:
                continue
            rel = f"img/shot_{num}.png"
            crop_report_png(p, BENCH_DIR / rel)
            items.append({"id": f"shot_{num}", "bucket": "listy-i-ekran", "file": rel, "expected": exp, "quick": num in (41, 42, 43, 45, 49), "tier": "default"})

    synth_cases = [
        ("list_1dot", "1. 3x − 7 = 14", "3x-7=14", False, True),
        ("list_2dot", "2. 5(x + 2) = 2x + 25", "5(x+2)=2x+25", False, True),
        ("list_4dot_dark", "4. x² − 5x + 6 = 0", "x^2-5x+6=0", True, True),
        ("list_5dot", "5. 2x² − 8 = 0", "2x^2-8=0", False, True),
        ("list_5dot_dark", "5. 2x² − 8 = 0", "2x^2-8=0", True, False),
        ("list_10dot", "10. x² − 9 = 0", "x^2-9=0", False, False),
        ("list_paren1", "(1) x² − 5x + 6 = 0", "x^2-5x+6=0", False, True),
        ("list_kparen", "k) 2x + 3 = 7", "2x+3=7", False, False),
        ("dec_2_5", "2.5x + 3 = 8", "2.5x+3=8", False, True),
        ("dec_4_2", "4.2(x + 1) = 8.4", "4.2(x+1)=8.4", False, True),
        ("dec_0_5", "0.5x² − 1.5x + 1 = 0", "0.5x^2-1.5x+1=0", False, True),
        ("dec_comma", "2,5x + 3 = 8", "2,5x+3=8", False, False),
        ("dec_dark", "3.5x − 7 = 0", "3.5x-7=0", True, False),
    ]
    for cid, txt, exp, dark, q in synth_cases:
        rel = f"img/{cid}.png"
        render_synth(txt, BENCH_DIR / rel, dark=dark)
        items.append({"id": cid, "bucket": "listy-i-ekran", "file": rel, "expected": exp, "quick": q, "tier": "default"})
    items.extend(kept_reports)
    print(f"listy-i-ekran: {sum(1 for x in items if x['bucket']=='listy-i-ekran')}")

    # ── 3. Koszyk: druk-ogolne (prawdziwe drukowane wzory z linxy/LaTeX_OCR, pliki Parquet) ──
    try:
        tbl = load_hf_parquet("linxy/LaTeX_OCR", "human_handwrite_print", "test")
        texts, imgs = tbl["text"].to_pylist(), tbl["image"].to_pylist()
        exprs = latex_to_expr_batch(texts)
        kept = 0
        for idx, (exp, img_obj) in enumerate(zip(exprs, imgs)):
            if not exp or kept >= 60:
                continue
            if len(exp) < 4 or not re.search(r"[+\-*/^=()√∛∜]|lim|log|sin|cos|tan", exp):
                continue
            rel = f"img/print_{idx:03d}.png"
            save_parquet_img(img_obj, BENCH_DIR / rel)
            items.append({"id": f"print_{idx:03d}", "bucket": "druk-ogolne", "file": rel, "expected": exp, "quick": kept % 5 == 0, "tier": "default"})
            kept += 1

        if full_mode:
            seen_exp = {x["expected"].replace(" ", "") for x in items}
            for cfg, sp, pfx, cap in [
                ("human_handwrite_print", "train", "print_tr", 250),
                ("full", "test", "print_fu", 160),
            ]:
                t2 = load_hf_parquet("linxy/LaTeX_OCR", cfg, sp)
                # dla dużego splitu full/test wystarczy przeskanować pierwsze 6000 wierszy
                if t2.num_rows > 6000:
                    t2 = t2.slice(0, 6000)
                ex2 = latex_to_expr_batch(t2["text"].to_pylist())
                im2 = t2["image"].to_pylist()
                added = 0
                for idx, (exp, img_obj) in enumerate(zip(ex2, im2)):
                    if not exp or added >= cap:
                        continue
                    norm = exp.replace(" ", "")
                    if norm in seen_exp or len(exp) < 4 or not re.search(r"[+\-*/^=()√∛∜]|lim|log|sin|cos|tan", exp):
                        continue
                    seen_exp.add(norm)
                    rel = f"img/{pfx}_{idx:04d}.png"
                    save_parquet_img(img_obj, BENCH_DIR / rel)
                    items.append({"id": f"{pfx}_{idx:04d}", "bucket": "druk-ogolne", "file": rel, "expected": exp, "quick": False, "tier": "full"})
                    added += 1
        print(f"druk-ogolne (HF LaTeX_OCR): {sum(1 for x in items if x['bucket']=='druk-ogolne')}")
    except Exception as e:
        print(f"UWAGA: pominięto druk-ogolne z HF ({e})")

    # ── 4. Koszyk: reczne (zeszyt Mateusza + lokalny cache HME100k-400 + w --full MathWriting & human_handwrite) ──
    z_json = ROOT / "test" / "fixtures-local" / "zeszyt-mateusza" / "zestaw.json"
    z_crops = ROOT / "test" / "fixtures-local" / "zeszyt-mateusza" / "crops"
    if z_json.exists() and z_crops.exists():
        for idx, z in enumerate(json.loads(z_json.read_text("utf8"))):
            p = z_crops / f"{z['id']}.png"
            if not p.exists():
                continue
            rel = f"img/zeszyt_{z['id']}.png"
            shutil.copy2(p, BENCH_DIR / rel)
            items.append({"id": f"zeszyt_{z['id']}", "bucket": "reczne", "file": rel, "expected": z["input"], "quick": idx % 4 == 0, "tier": "default"})

    parquets = glob.glob(os.path.expanduser("~/.cache/huggingface/hub/datasets--VLM-Perception--HME100k-400/snapshots/*/**/*.parquet"), recursive=True)
    if parquets:
        import pyarrow.parquet as pq
        tbl = pq.read_table(parquets[0])
        answers = tbl["answer"].to_pylist()
        images = tbl["image"].to_pylist()
        exprs = latex_to_expr_batch(answers)
        kept = 0
        limit = 400 if full_mode else 60
        for idx, (exp, img_obj) in enumerate(zip(exprs, images)):
            if not exp or kept >= limit:
                continue
            if len(exp) < 4 or not re.search(r"[+\-*/^=()√∛∜=]", exp):
                continue
            rel = f"img/hme_{idx:03d}.png"
            save_parquet_img(img_obj, BENCH_DIR / rel)
            is_def = kept < 60
            items.append({"id": f"hme_{idx:03d}", "bucket": "reczne", "file": rel, "expected": exp, "quick": is_def and kept % 6 == 0, "tier": "default" if is_def else "full"})
            kept += 1

    if full_mode:
        seen_rec = {x["expected"].replace(" ", "") for x in items if x["bucket"] == "reczne"}
        for ds, cfg, sp, col, pfx, cap in [
            ("deepcopy/MathWriting-human", "default", "test", "latex", "mw", 220),
            ("linxy/LaTeX_OCR", "human_handwrite", "train", "text", "hw", 120),
        ]:
            try:
                t2 = load_hf_parquet(ds, cfg, sp)
                if t2.num_rows > 2000:
                    t2 = t2.slice(0, 2000)
                ex2 = latex_to_expr_batch(t2[col].to_pylist())
                im2 = t2["image"].to_pylist()
                added = 0
                for idx, (exp, img_obj) in enumerate(zip(ex2, im2)):
                    if not exp or added >= cap:
                        continue
                    norm = exp.replace(" ", "")
                    if norm in seen_rec or len(exp) < 4 or not re.search(r"[+\-*/^=()√∛∜=]", exp):
                        continue
                    seen_rec.add(norm)
                    rel = f"img/{pfx}_{idx:04d}.png"
                    save_parquet_img(img_obj, BENCH_DIR / rel)
                    items.append({"id": f"{pfx}_{idx:04d}", "bucket": "reczne", "file": rel, "expected": exp, "quick": False, "tier": "full"})
                    added += 1
            except Exception as e:
                print(f"UWAGA: pominięto {ds} z HF ({e})")

    print(f"reczne: {sum(1 for x in items if x['bucket']=='reczne')}")

    MANIFEST.write_text(json.dumps(items, ensure_ascii=False, indent=1), "utf8")
    q_cnt = sum(1 for x in items if x.get("quick"))
    d_cnt = sum(1 for x in items if x.get("tier") != "full")
    print(f"\nGotowe: {len(items)} wzorów w {MANIFEST} (--quick: {q_cnt}, domyślny: {d_cnt}, --full: {len(items)})")


if __name__ == "__main__":
    main()
