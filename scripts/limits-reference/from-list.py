"""Wzorzec granic z listy „id|lim …” (SymPy) → JSON jak test/limits-zestaw.json.

Użycie (z katalogu repo):
  scripts/steps-check/.venv/bin/python -I scripts/limits-reference/from-list.py \
      scripts/limits-reference/zestaw-listopad.txt test/limits-zestaw-listopad.json
"""
import json, re, sys
from sympy import Symbol, limit, log, root, sqrt, E, oo
from sympy.parsing.sympy_parser import parse_expr, standard_transformations, implicit_multiplication_application

HEAD = re.compile(r"^lim\s+([a-z])\s*→\s*(-?∞|-?\d+)\s+(.+)$")
TR = standard_transformations + (implicit_multiplication_application,)


def main(inp, out):
    rows = []
    for line in open(inp, encoding="utf-8"):
        if not line.strip():
            continue
        id_, src = line.rstrip("\n").split("|", 1)
        name, at, body = HEAD.match(src).groups()
        v = Symbol(name, positive=(name == "n"))
        s = re.sub(r"log_(\d+)\(", r"logb\1(", body.replace("^", "**")).replace("∛", "cbrt").replace("∜", "root4")
        loc = {name: v, "sqrt": sqrt, "cbrt": lambda u: root(u, 3), "root4": lambda u: root(u, 4), "e": E,
               "logb2": lambda u: log(u, 2), "logb3": lambda u: log(u, 3)}
        lim = limit(parse_expr(s, local_dict=loc, transformations=TR), v, oo if at == "∞" else -oo if at == "-∞" else int(at))
        val = "inf" if lim == oo else "-inf" if lim == -oo else float(lim)
        rows.append({"id": id_, "input": src, "sympy": str(lim), "value": val})
    json.dump(rows, open(out, "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    print(len(rows), "wzorów →", out)


if __name__ == "__main__":
    main(*sys.argv[1:3])
