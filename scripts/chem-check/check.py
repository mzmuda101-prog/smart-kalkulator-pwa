#!/usr/bin/env python3
"""Niezalezna kontrola korpusu reakcji (test/fixtures/chem-reactions.json) przez SymPy."""
import json, re, sys, os
from math import gcd
from functools import reduce
from collections import Counter
from sympy import Matrix, ilcm

def parse_group(s, i=0, close=None):
    """Zwraca (Counter, nowy_indeks); wlasny parser nawiasow ( ) i [ ]."""
    cnt = Counter()
    last = None
    while i < len(s):
        c = s[i]
        if c in ')]':
            if close is None:
                raise ValueError('nawias ' + s)
            return cnt, i + 1
        if c in '([':
            sub, i = parse_group(s, i + 1, ')' if c == '(' else ']')
            m = re.match(r'\d+', s[i:])
            k = int(m.group()) if m else 1
            i += len(m.group()) if m else 0
            for e, n in sub.items():
                cnt[e] += n * k
        elif c.isupper():
            m = re.match(r'[A-Z][a-z]?', s[i:])
            e = m.group()
            i += len(e)
            m = re.match(r'\d+', s[i:])
            k = int(m.group()) if m else 1
            i += len(m.group()) if m else 0
            cnt[e] += k
        else:
            raise ValueError('znak %r w %r' % (c, s))
    if close:
        raise ValueError('niezamkniety nawias ' + s)
    return cnt, i

def parse_species(sp):
    if sp == 'e-':
        return Counter(), -1
    sp = re.sub(r'\((s|l|g|aq)\)$', '', sp)
    charge = 0
    if '^' in sp:
        sp, ch = sp.split('^')
        m = re.fullmatch(r'(\d*)([+-])', ch)
        assert m, ch
        charge = (int(m.group(1)) if m.group(1) else 1) * (1 if m.group(2) == '+' else -1)
    total = Counter()
    for part in re.split(r'[*·]', sp):
        m = re.match(r'\d+', part)
        k = int(m.group()) if m else 1
        cnt, _ = parse_group(part[len(m.group()) if m else 0:])
        for e, n in cnt.items():
            total[e] += n * k
    return total, charge

def solve(expr):
    left, right = expr.split('->')
    sides = [[x.strip() for x in left.split(' + ')], [x.strip() for x in right.split(' + ')]]
    cols = [(parse_species(s), 1) for s in sides[0]] + [(parse_species(s), -1) for s in sides[1]]
    elems = sorted({e for (c, _), _ in cols for e in c})
    rows = [[sg * c[e] for (c, _), sg in cols] for e in elems]
    rows.append([sg * q for (_, q), sg in cols])
    ns = Matrix(rows).nullspace()
    if not ns:
        return 'none', None, 0
    if len(ns) > 1:
        return 'many', None, len(ns)
    v = ns[0]
    d = ilcm(*[x.q for x in v])
    iv = [int(x * d) for x in v]
    g = reduce(gcd, [abs(x) for x in iv])
    iv = [x // g for x in iv]
    if all(x < 0 for x in iv):
        iv = [-x for x in iv]
    if any(x <= 0 for x in iv):
        return 'side', iv, 1
    return 'ok', iv, 1

def main():
    path = os.path.join(os.path.dirname(__file__), '..', '..', 'test', 'fixtures', 'chem-reactions.json')
    data = json.load(open(path, encoding='utf-8'))
    bad, cats = 0, {}
    for e in data:
        kind, iv, dim = solve(e['in'])
        want = e.get('error', 'ok')
        ok = kind == want and (want != 'ok' or iv == e['out']) and (want != 'many' or dim == e.get('dim'))
        c = cats.setdefault(e['cat'], [0, 0])
        c[0 if ok else 1] += 1
        if not ok:
            bad += 1
            print('BLAD: %s | oczekiwano %s %s | SymPy %s %s dim=%s' % (e['in'], want, e.get('out', ''), kind, iv, dim))
    for k, (p, f) in cats.items():
        print('%-16s ok=%d zle=%d' % (k, p, f))
    print('RAZEM %d wpisow, %d bledow' % (len(data), bad))
    sys.exit(1 if bad else 0)

main()
