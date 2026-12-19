"""B3b: wycina pojedyncze znaki ze strony znaków (wiersz = znak) do test/fixtures-local/arkusz-01/znaki/wyciete/.
Uruchom: ~/.venvs/paddle-onnx/bin/python -I scripts/scanner-dataset/glyphs.py [zdjęcie] [folder-wyjścia]
Bazgroły (lewy górny róg, prawy margines) i napis „STRONA 16” są pomijane. Dane zdjęć nie idą do gita."""
import sys, os, json
import cv2, numpy as np

LABELS = list("0123456789") + ["+", "-", ":", "=", "(", ")", "x", "sqrt"]
NAMES = {"+": "plus", "-": "minus", ":": "dwukropek", "=": "rowna", "(": "nawias-l", ")": "nawias-p", "x": "x", "sqrt": "pierwiastek"}

def cut(src):
    img = cv2.imread(src)
    g = cv2.cvtColor(img, cv2.COLOR_BGR2GRAY)
    ink = ((cv2.GaussianBlur(g, (0, 0), 25).astype(int) - g) > 70).astype(np.uint8) * 255
    ink = cv2.morphologyEx(ink, cv2.MORPH_OPEN, np.ones((2, 2), np.uint8))
    H, W = g.shape
    # scalenie części jednego znaku (dwie kreski „=”, kropki „:”, kreski √)
    blob = cv2.dilate(ink, cv2.getStructuringElement(cv2.MORPH_RECT, (31, 55)))
    n, lab, st, cen = cv2.connectedComponentsWithStats(blob)
    comps = []
    for i in range(1, n):
        x, y, w, h, a = st[i]
        cx = x + w / 2
        if y < 1000 or (cx < 330 and y < 1060) or cx < 60 or cx > 1930:  # tytuł, bazgroły, brzeg kartki, prawy margines
            continue
        if (ink[lab == i] > 0).sum() < 120:
            continue
        comps.append((x + w / 2, y + h / 2, i))
    comps.sort()
    # wiersze to proste skośne linie: y lewej i prawej krawędzi z pierwszej i ostatniej kolumny, między nimi interpolacja
    L = sorted([c for c in comps if c[0] < 225], key=lambda c: c[1])
    R = sorted([c for c in comps if c[0] > 1640], key=lambda c: c[1])
    R = [c for c in R if not any(o[0] > c[0] and abs(o[1] - c[1]) < 120 for o in R)]  # w wierszu z dwoma kandydatami bierzemy skrajny
    assert len(L) == 18 and len(R) == 18, (len(L), len(R))
    lines = [((l[0], l[1]), (r[0], r[1])) for l, r in zip(L, R)]
    def ly(k, x):
        (x0, y0), (x1, y1) = lines[k]; return y0 + (y1 - y0) * (x - x0) / (x1 - x0)
    tracks = [[] for _ in range(18)]
    for c in comps:
        tracks[min(range(18), key=lambda k: abs(ly(k, c[0]) - c[1]))].append(c)
    out = []
    for k, tr in enumerate(tracks):
        for c in sorted(tr):
            i = c[2]
            ys, xs = np.where(lab == i)
            x0, x1, y0, y1 = xs.min(), xs.max(), ys.min(), ys.max()
            m = 12
            x0, y0, x1, y1 = max(0, x0 - m), max(0, y0 - m), min(W, x1 + m), min(H, y1 + m)
            # tylko tusz tego znaku (reszta komórki wybielona), na białym tle
            mask = cv2.dilate(((lab[y0:y1, x0:x1] == i) & (ink[y0:y1, x0:x1] > 0)).astype(np.uint8), np.ones((5, 5), np.uint8))
            crop = np.where(mask[..., None] > 0, img[y0:y1, x0:x1], 255).astype(np.uint8)
            out.append((LABELS[k], crop))
    return out, [len(t) for t in tracks]

if __name__ == "__main__":
    base = os.path.join(os.path.dirname(__file__), "../../test/fixtures-local/arkusz-01/znaki")
    src = sys.argv[1] if len(sys.argv) > 1 else os.path.join(base, "znaki-IMG_1621.jpg")
    dst = sys.argv[2] if len(sys.argv) > 2 else os.path.join(base, "wyciete")
    out, counts = cut(src)
    count = {}
    for lab, crop in out:
        d = os.path.join(dst, NAMES.get(lab, lab)); os.makedirs(d, exist_ok=True)
        count[lab] = count.get(lab, 0) + 1
        cv2.imwrite(os.path.join(d, f"{count[lab]:02d}.png"), crop)
    # arkusz do przeglądu: wiersz = znak, komórki 90x90 na białym
    S = 90; sheet = np.full((len(LABELS) * S, 12 * S, 3), 255, np.uint8)
    seen = {}
    for lab, crop in out:
        r = LABELS.index(lab); c = seen.get(lab, 0); seen[lab] = c + 1
        h, w = crop.shape[:2]; f = (S - 8) / max(h, w)
        t = cv2.resize(crop, (max(1, int(w * f)), max(1, int(h * f))), interpolation=cv2.INTER_AREA)
        y, x = r * S + (S - t.shape[0]) // 2, c * S + (S - t.shape[1]) // 2
        sheet[y:y + t.shape[0], x:x + t.shape[1]] = t
    for r in range(len(LABELS)): cv2.line(sheet, (0, r * S), (12 * S, r * S), (200, 200, 200), 1)
    cv2.imwrite(os.path.join(dst, "arkusz-przeglad.jpg"), sheet)
    print(json.dumps(count, ensure_ascii=False), "razem", len(out))
