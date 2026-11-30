# Strony PDF-u do pomiaru stuknięcia (tap-bench.mjs): render 2x (jak apka: PDF_SCALE) do surowego RGBA
# i prostokąty wzorów (a), (b)… tą samą metodą co crop.py — oraz wycinanie PNG z prostokątów.
# Użycie: pages.py render <pdf> <folder>   → <folder>/p<N>.rgba, <folder>/pages.json
#         pages.py crop <folder> <rects.json> <out> [<pdf>]   → <out>/<klucz>.png (z <pdf>: render 4–6× jak apka)
import json, re, sys, pymupdf
SCALE = 2.0


def render(pdf, out):
    cy = lambda r: (r.y0 + r.y1) / 2
    meta = []
    for pno, page in enumerate(pymupdf.open(pdf)):
        pix = page.get_pixmap(matrix=pymupdf.Matrix(SCALE, SCALE), alpha=True)
        open(f"{out}/p{pno}.rgba", "wb").write(pix.samples)
        words = [(pymupdf.Rect(w[:4]), w[4]) for w in page.get_text("words")]
        heads = [(r, t[:-1]) for r, t in words if re.fullmatch(r"\d+\.", t) and r.x0 < 70]
        head_y = [cy(h) for h, _ in heads]
        labels = [(r, t[1]) for r, t in words if re.fullmatch(r"\([a-z]\)", t) and r.x0 < 100]
        footer = page.rect.y1 - 25
        is_head = lambda r: any(abs(cy(r) - y) < 5 for y in head_y)
        items = [r for r, t in words if not is_head(r) and r.y1 < footer and r.x0 > 95]
        items += [p["rect"] for p in page.get_drawings() if p["rect"].x0 > 95 and p["rect"].y1 < footer]
        boxes = {}
        for lr, letter in labels:
            sec = max((t for h, t in heads if h.y0 < lr.y0), key=int, default="?")
            box = None
            for r in items:
                near = min(labels, key=lambda o: abs(cy(r) - cy(o[0])))[0]
                if near is lr and not any(min(cy(r), cy(lr)) < y < max(cy(r), cy(lr)) for y in head_y):
                    box = r if box is None else box | r
            if box is not None:
                boxes[sec + letter] = [v * SCALE for v in (box.x0, box.y0, box.x1, box.y1)]
        # etykiety i słowa (do odcięcia etykiety jak w skanerze): [x0, y0, x1, y1, tekst] w px
        meta.append({"page": pno, "w": pix.width, "h": pix.height, "boxes": boxes,
                     "words": [[r.x0 * SCALE, r.y0 * SCALE, r.x1 * SCALE, r.y1 * SCALE, t] for r, t in words]})
    json.dump(meta, open(f"{out}/pages.json", "w"), ensure_ascii=False)


def crop(folder, rects, out, pdf=None):
    """pdf podany: obszar renderowany z PDF-u jak w apce (pdfCrop: skala min(6, 2000 / dłuższy bok w pt))."""
    from PIL import Image
    meta = json.load(open(f"{folder}/pages.json"))
    doc = pymupdf.open(pdf) if pdf else None
    for key, r in json.load(open(rects)).items():
        if doc:
            clip = pymupdf.Rect(r["x"], r["y"], r["x"] + r["w"], r["y"] + r["h"]) / SCALE
            z = min(float(__import__("os").environ.get("ZMAX", 6)), 2000 / max(clip.width, clip.height))
            doc[r["page"]].get_pixmap(matrix=pymupdf.Matrix(z, z), clip=clip, alpha=False).save(f"{out}/{key}.png")
            continue
        pg = meta[r["page"]]
        im = Image.frombytes("RGBA", (pg["w"], pg["h"]), open(f"{folder}/p{r['page']}.rgba", "rb").read())
        bg = Image.new("RGBA", im.size, "white"); bg.alpha_composite(im)
        bg.convert("RGB").crop((r["x"], r["y"], r["x"] + r["w"], r["y"] + r["h"])).save(f"{out}/{key}.png")


if __name__ == "__main__":
    {"render": lambda: render(*sys.argv[2:4]), "crop": lambda: crop(*sys.argv[2:6])}[sys.argv[1]]()
