# Dokłada pewność znaków do gotowego modelu (po fixshapes.py): w ciele pętli Loop z logitów jedynego ArgMax
# Softmax (oś słownika) → TopK(2); wartości i indeksy jako wyjścia skanowane pętli (zbierane per krok), potem
# wyjścia grafu: scores float32 [kroki, 2] = (p1 wybranego, p2 drugiego), alt int64 [kroki] = numer drugiego tokenu.
# Pętla daje 3 tokeny na krok (ArgMax po [1, 3, słownik]); tokeny startowe fetch_name_0 (dziś 3 × 0, spoza pętli)
# dostają (1, 0) i alt 0, żeby wiersze szły 1:1 z tokenami. Po EOS w tym samym kroku bywają tokeny-śmieci (jak w fetch_name_0).
# fetch_name_0 zostaje pierwszym wyjściem i bez zmian (dokładamy tylko gałąź obok ArgMax).
# Użycie: python -I addscores.py <wej.onnx> <wyj.onnx>
import sys, numpy as np, onnx
from onnx import helper, numpy_helper, TensorProto

src, dst = sys.argv[1:3]
m = onnx.load(src)
g = m.graph
loop = next(n for n in g.node if n.op_type == "Loop")
body = next(a.g for a in loop.attribute if a.name == "body")
am = [n for n in body.node if n.op_type == "ArgMax"]
assert len(am) == 1, "oczekiwane jedno ArgMax w pętli"
logits = am[0].input[0]
assert "fetch_name_0" in loop.output and g.output[0].name == "fetch_name_0"

body.node.extend([
    helper.make_node("Softmax", [logits], ["cs_prob"], axis=-1, name="cs_softmax"),
    helper.make_node("Constant", [], ["cs_k"], value=numpy_helper.from_array(np.array([2], np.int64)), name="cs_k"),
    helper.make_node("TopK", ["cs_prob", "cs_k"], ["cs_top", "cs_idx"], axis=-1, largest=1, sorted=1, name="cs_topk"),
])
# wyjścia skanowane idą po wszystkich przenoszonych (kolejność wyjść Loop = przenoszone, potem skanowane)
body.output.extend([helper.make_tensor_value_info("cs_top", TensorProto.FLOAT, None),
                    helper.make_tensor_value_info("cs_idx", TensorProto.INT64, None)])
loop.output.extend(["cs_top_steps", "cs_idx_steps"])  # [kroki, 1, 2]

c = lambda name, arr: numpy_helper.from_array(np.array(arr), name)
g.initializer.extend([c("cs_shape2", np.array([-1, 2], np.int64)), c("cs_first_p", np.array([[1, 0]], np.float32)),
                      c("cs_first_i", np.array([[0, 0]], np.int64)), c("cs_i0", np.array([0], np.int64)),
                      c("cs_i1", np.array([1], np.int64)), c("cs_i2c", np.array([2], np.int64)),
                      c("cs_minus1", np.array([-1], np.int64))])
g.node.extend([
    helper.make_node("Reshape", ["cs_top_steps", "cs_shape2"], ["cs_p"]),
    helper.make_node("Reshape", ["cs_idx_steps", "cs_shape2"], ["cs_i"]),
    # ile tokenów startowych przed pętlą (dziś 3 × 0): długość fetch_name_0 − liczba kroków z pętli
    helper.make_node("Shape", ["fetch_name_0"], ["cs_ts"]),
    helper.make_node("Gather", ["cs_ts", "cs_i1"], ["cs_tn"], axis=0),
    helper.make_node("Shape", ["cs_p"], ["cs_ps"]),
    helper.make_node("Gather", ["cs_ps", "cs_i0"], ["cs_pn"], axis=0),
    helper.make_node("Sub", ["cs_tn", "cs_pn"], ["cs_n0"]),
    helper.make_node("Concat", ["cs_n0", "cs_i2c"], ["cs_s0"], axis=0),
    helper.make_node("Expand", ["cs_first_p", "cs_s0"], ["cs_fp"]),
    helper.make_node("Expand", ["cs_first_i", "cs_s0"], ["cs_fi"]),
    helper.make_node("Concat", ["cs_fp", "cs_p"], ["scores"], axis=0),
    helper.make_node("Concat", ["cs_fi", "cs_i"], ["cs_ia"], axis=0),
    helper.make_node("Slice", ["cs_ia", "cs_i1", "cs_i2c", "cs_i1"], ["cs_i2"]),
    helper.make_node("Reshape", ["cs_i2", "cs_minus1"], ["alt"]),
])
g.output.extend([helper.make_tensor_value_info("scores", TensorProto.FLOAT, [None, 2]),
                 helper.make_tensor_value_info("alt", TensorProto.INT64, [None])])
onnx.checker.check_model(m)
onnx.save(m, dst)
print("ok: wyjścia", [o.name for o in g.output])
