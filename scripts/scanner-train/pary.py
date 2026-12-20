"""Dwa modele na tych samych obrazach, wzór po wzorze: ile wzorów nowy naprawił, ile zepsuł i czym (McNemar, dokładny dwustronny), i skąd wtedy różnica CER.
Trzy miary „dobrze”: bez błędu znaku (jak w raportach), po zrównaniu zapisu (diagnoza.canon), ta sama matematyka po tłumaczu apki.
Użycie: python -I pary.py odczyty.json [nazwa]   (plik: {"labels": [...], "baza": [...], "mix": [...]})"""
import collections
import json
import math
import subprocess
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import diagnoza as G  # noqa: E402


def mcnemar(a, b):
    n, k = a + b, min(a, b)
    return min(1.0, 2 * sum(math.comb(n, i) for i in range(k + 1)) / 2 ** n) if n else 1.0


def same_math(pairs):
    r = subprocess.run(["node", str(G.HERE / "tok.mjs"), "--matma"], input=json.dumps(pairs), capture_output=True, text=True, check=True)
    return json.loads(r.stdout)


def compare(d, name):
    L, B, M = (G.tokenize(d[k]) for k in ("labels", "baza", "mix"))
    eb, em = ([len(G.align(l, x)) for l, x in zip(L, r)] for r in (B, M))
    CL, CB, CM = ([G.canon(t) for t in x] for x in (L, B, M))
    n, tok = len(L), sum(map(len, L))
    mb, mm = (same_math(list(zip(d["labels"], d[k]))) for k in ("baza", "mix"))
    good = {"bez błędu znaku": ([not e for e in eb], [not e for e in em]), "po zrównaniu zapisu": ([a == b for a, b in zip(CL, CB)], [a == b for a, b in zip(CL, CM)]),
            "ta sama matematyka": ([bool(x) for x in mb], [bool(x) for x in mm])}
    print(f"\n## {name} ({n} wzorów)\n| miara | baza dobrze | mieszanka dobrze | naprawione | zepsute | p |\n|---|---|---|---|---|---|")
    for k, (b, m) in good.items():
        fix, brk = sum(y and not x for x, y in zip(b, m)), sum(x and not y for x, y in zip(b, m))
        print(f"| {k} | {sum(b)} | {sum(m)} | {fix} | {brk} | {mcnemar(fix, brk):.2f} |")
    grp = {"baza bez błędu": [i for i in range(n) if not eb[i]], "baza 1-2 błędy": [i for i in range(n) if 1 <= eb[i] <= 2], "baza 3-10 błędów": [i for i in range(n) if 3 <= eb[i] <= 10], "baza > 10 błędów": [i for i in range(n) if eb[i] > 10]}
    print("\n| wzory | ile | błędy znaków baza | mieszanka | zmiana CER całości (pp) |\n|---|---|---|---|---|")
    for k, ix in grp.items():
        b, m = sum(eb[i] for i in ix), sum(em[i] for i in ix)
        print(f"| {k} | {len(ix)} | {b} | {m} | {100 * (m - b) / tok:+.2f} |")
    b, m = good["po zrównaniu zapisu"]
    for title, ix, X in (("zepsute", [i for i in range(n) if b[i] and not m[i]], CM), ("naprawione", [i for i in range(n) if m[i] and not b[i]], CB)):
        c, pairs = collections.Counter(), collections.Counter()
        for i in ix:
            e = G.align(CL[i], X[i])
            u = G.units(CL[i])
            c.update({G.kind(x, u) for x in e})
            pairs.update(f"{x[1]}→{x[2]}" for x in e)
        one = sum(len(G.align(CL[i], X[i])) == 1 for i in ix)
        print(f"\n{title} po zrównaniu zapisu ({len(ix)}; jeden znak różnicy: {one}), rodzaje (wzorów): {', '.join(f'{k} {v}' for k, v in c.most_common())}\n  pomyłki: {', '.join(f'{k} {v}×' for k, v in pairs.most_common(14))}")
        for i in ix[:6]:
            print("   ", " ".join(CL[i]), " => ", " ".join(X[i]))


if __name__ == "__main__":
    compare(json.loads(Path(sys.argv[1]).read_text()), sys.argv[2] if len(sys.argv) > 2 else Path(sys.argv[1]).stem)
