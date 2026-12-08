# Rozcięcie PP-FormulaNet-S (ONNX z jedną pętlą `Loop`) na koder i krok dekodera — pętla dekodowania w hoście (wiązka).
# Użycie: python -I split.py <model.onnx> <out_dir>
#   out_dir/encoder.onnx — obraz → wartości startowe zmiennych pętli + pamięć kodera (wszystko, czego krok potrzebuje z zewnątrz)
#   out_dir/step.onnx    — ciało pętli jako graf: zmienne pętli + pamięć → zmienne po kroku (logity, tokeny, pamięci podręczne)
#   out_dir/split.json   — opis: które wejście kroku bierze które wyjście kroku (stan), nazwy tokenów/logitów/warunku
# Operacje i wagi bez zmian (ciało przeniesione 1:1), więc odczyt zachłanny w hoście = stary model co do tokenu (greedy.py ident).
import json, os, sys
import numpy as np
import onnx
from onnx import helper
import onnxruntime as ort

src, out_dir = sys.argv[1:3]
os.makedirs(out_dir, exist_ok=True)
m = onnx.load(src)
g = m.graph
loop = next(n for n in g.node if n.op_type == "Loop")
body = next(a.g for a in loop.attribute if a.name == "body")
assert loop.input[0] == "", "pętla z licznikiem — nieobsługiwane"


def defined(graph):
    """Nazwy tworzone w grafie (wejścia, inicjalizatory, wyjścia węzłów)."""
    s = {i.name for i in graph.input} | {t.name for t in graph.initializer}
    for n in graph.node:
        s |= set(n.output)
    return s


def free_refs(graph):
    """Nazwy, których graf (rekurencyjnie z podgrafami If) używa, a sam nie tworzy — odniesienia do zakresu zewnętrznego."""
    own = defined(graph)
    refs = set()
    for n in graph.node:
        refs |= {i for i in n.input if i}
        for a in n.attribute:
            if a.type == onnx.AttributeProto.GRAPH:
                refs |= free_refs(a.g)
            elif a.type == onnx.AttributeProto.GRAPHS:
                for sg in a.graphs:
                    refs |= free_refs(sg)
    return refs - own


outer = sorted(free_refs(body))
inits = {t.name: t for t in g.initializer}
outer_computed = [o for o in outer if o not in inits]  # liczone w głównym grafie (stałe po Constant/Identity albo pamięć kodera)
carried_in = list(loop.input[2:])  # wartości startowe zmiennych pętli (bez M i warunku)
body_in = [i.name for i in body.input]  # [iter, cond, c0..cN]
body_out = [o.name for o in body.output]  # [cond_out, c0'..cN']
n_c = len(carried_in)
assert len(body_in) == n_c + 2 and len(body_out) == n_c + 1

# --- koder: główny graf bez pętli; wyjścia = warunek startowy, zmienne pętli, odniesienia zewnętrzne ---
enc_outputs = [loop.input[1]] + carried_in + outer_computed
enc_outputs = list(dict.fromkeys(enc_outputs))


def pruned(names):
    """Główny graf bez pętli, przycięty do węzłów potrzebnych dla `names`."""
    prod = {o: n for n in g.node if n is not loop for o in n.output}
    need, keep, stack = set(), set(), list(names)
    while stack:
        t = stack.pop()
        if t in need:
            continue
        need.add(t)
        n = prod.get(t)
        if n is not None and id(n) not in keep:
            keep.add(id(n))
            stack.extend(i for i in n.input if i)
    nodes = [n for n in g.node if id(n) in keep]
    gr = helper.make_graph(nodes, "formulanet_encoder", list(g.input),
                           [helper.make_empty_tensor_value_info(n) for n in names],
                           initializer=[t for t in g.initializer if t.name in need])
    return helper.make_model(gr, opset_imports=m.opset_import, ir_version=m.ir_version)


onnx.save(pruned(enc_outputs), os.path.join(out_dir, "encoder.onnx"))

# które odniesienia zewnętrzne są stałe (nie zależą od obrazu): porównanie na dwóch różnych wejściach
sess = ort.InferenceSession(os.path.join(out_dir, "encoder.onnx"), providers=["CPUExecutionProvider"])
shape = [1] + [d.dim_value for d in g.input[0].type.tensor_type.shape.dim[1:]]
rng = np.random.default_rng(0)
o1 = dict(zip(enc_outputs, sess.run(enc_outputs, {g.input[0].name: rng.standard_normal(shape).astype(np.float32)})))
o2 = dict(zip(enc_outputs, sess.run(enc_outputs, {g.input[0].name: rng.standard_normal(shape).astype(np.float32)})))
const_outer = [o for o in outer_computed if o1[o].shape == o2[o].shape and np.array_equal(o1[o], o2[o])]
dyn_outer = [o for o in outer_computed if o not in const_outer]
print("odniesienia zewnętrzne:", len(outer), "inicjalizatory:", len(outer) - len(outer_computed),
      "stałe liczone:", len(const_outer), "zależne od obrazu:", dyn_outer)

# koder ostateczny: bez stałych (idą do kroku jako inicjalizatory)
enc_final = [loop.input[1]] + carried_in + dyn_outer
enc_final = list(dict.fromkeys(enc_final))
del sess
onnx.save(pruned(enc_final), os.path.join(out_dir, "encoder.onnx"))

# --- krok: ciało pętli jako graf ---
def all_refs(graph):
    """Wszystkie nazwy czytane przez węzły grafu, także w podgrafach If (one widzą wejścia ciała pętli)."""
    r = set()
    for n in graph.node:
        r |= {i for i in n.input if i}
        for a in n.attribute:
            if a.type == onnx.AttributeProto.GRAPH:
                r |= all_refs(a.g)
            elif a.type == onnx.AttributeProto.GRAPHS:
                for sg2 in a.graphs:
                    r |= all_refs(sg2)
    return r


used = all_refs(body)
step_inputs = []
state = []  # (wejście kroku, wyjście kroku, wyjście kodera dające wartość startową)
for k in range(n_c):
    bi, bo = body_in[k + 2], body_out[k + 1]
    if bi in used:
        step_inputs.append(bi)
    state.append({"in": bi, "out": bo, "init": carried_in[k], "used": bi in used})
body_vi = {i.name: i for i in body.input}


def typed(name):
    """Wejście kroku z typem (ORT nie tworzy wejścia bez typu, gdy czytają je tylko podgrafy If): z ciała pętli albo z
    wartości kodera (pamięć), wymiary dynamiczne."""
    if name in body_vi and body_vi[name].type.tensor_type.elem_type:
        return body_vi[name]
    a = o1[name]
    return helper.make_tensor_value_info(name, helper.np_dtype_to_tensor_dtype(a.dtype), [f"{name}_d{i}" for i in range(a.ndim)])


sg = helper.make_graph(
    list(body.node), "formulanet_step",
    [typed(n) for n in step_inputs + dyn_outer],
    [next(o for o in body.output if o.name == n) for n in dict.fromkeys(body_out)],
    initializer=[inits[o] for o in outer if o in inits] + [onnx.numpy_helper.from_array(o1[o], o) for o in const_outer],
    value_info=list(body.value_info),
)
smod = helper.make_model(sg, opset_imports=m.opset_import, ir_version=m.ir_version)
onnx.save(smod, os.path.join(out_dir, "step.onnx"))

# tokeny po ArgMax: Mul(argmax, unfin) → Add → (Identity) → wyjście ciała; unfin = drugie wejście tego Mul
bprod = {o: n for n in body.node for o in n.output}
bcons = {}
for n in body.node:
    for i in n.input:
        bcons.setdefault(i, []).append(n)
amax = next(n for n in body.node if n.op_type == "ArgMax").output[0]
t, mul = amax, None
while t not in body_out:
    n = next(c for c in bcons[t] if c.op_type in ("Identity", "Mul", "Add"))
    if n.op_type == "Mul" and mul is None:
        mul = n
    t = n.output[0]
tok_out = t


def src_input(name):
    """Przejście w górę przez Identity/Cast do wejścia ciała."""
    while name not in body_in:
        name = bprod[name].input[0]
    return name


unfin_in = src_input(next(i for i in mul.input if bprod.get(i) is None or bprod[i].op_type != "ArgMax" and "argmax" not in i))

# warunek pętli: And(Less(licznik, MAX), Not(wszystko skończone)) — licznik to zmienna pętli, MAX stała
less = next(n for n in body.node if n.op_type == "Less")


def const_of(name):
    while bprod[name].op_type != "Constant":
        name = bprod[name].input[0]
    return int(onnx.numpy_helper.to_array(bprod[name].attribute[0].t))


def src_output(name):
    """W górę przez Identity/Cast do wyjścia ciała (zmienna pętli po kroku)."""
    while name not in body_out:
        name = bprod[name].input[0]
    return name


max_len = const_of(less.input[1])
counter_out = src_output(less.input[0])

# nazwy kluczowe (zbadane 2026-12-08 na models/formulanet-s v1): logity [B, 3, V] przed ArgMax, tokeny kroku, bufor wyniku
loop_out_names = list(loop.output)
buf_idx = loop_out_names.index(g.output[0].name)  # zmienna pętli, która jest wyjściem modelu (bufor tokenów)
desc = {
    "source": os.path.basename(src),
    "image_input": g.input[0].name,
    "cond_init": loop.input[1], "cond_out": body_out[0],
    "state": state,
    "memory": dyn_outer,
    "step_inputs": step_inputs + dyn_outer,
    "buffer": state[buf_idx],
    # tokeny kroku: next = argmax·unfin + (1 − unfin)·1, unfin' = unfin ∧ (next ≠ EOS) — per pozycja w kroku (3);
    # host liczy to sam (wymuszenie/wiązka), greedy.py ident sprawdza zgodność z grafem
    "tokens": next(st for st in state if st["out"] == tok_out),
    "unfinished": next(st for st in state if st["in"] == unfin_in),
    "counter": next(st for st in state if st["out"] == counter_out), "max_len": max_len,
    # logity [B, 3, V] po `Slice [-3:]`, tuż przed jedynym ArgMax ciała (zbadane 2026-12-08)
    "logits": next(n.input[0] for n in body.node if n.op_type == "ArgMax"),
}
json.dump(desc, open(os.path.join(out_dir, "split.json"), "w"), indent=1, ensure_ascii=False)
print("zmienne pętli:", n_c, "używane przez krok:", sum(s["used"] for s in state), "bufor:", state[buf_idx])
