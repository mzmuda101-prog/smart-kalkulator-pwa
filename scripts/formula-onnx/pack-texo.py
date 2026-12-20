# Drugi model do głosowania: Texo (alephpi/FormulaNet, AGPL-3.0) w int8 → models/texo-int8/.
# Koder i dekoder idą jednym strumieniem kawałków .gz; worker dzieli je po manifest.encoderBytes.
# Użycie (Python z onnxruntime i onnx): python -I pack-texo.py <katalog onnx z HF alephpi/FormulaNet> <katalog_wyjścia> [--wariant=int8|kanaly|wagi]
#   int8   (domyślnie, to co w apce) sploty i mnożenia liczone w int8, jedna skala na całą wagę
#   kanaly jak int8, ale osobna skala na kanał
#   wagi   koder: sploty liczone w fp32, w int8 tylko zapis wag (convq.py); dekoder jak `kanaly`
# Pomiar B0 (2026-12-12): int8 = jakość fp32, 20 MB zamiast 80 MB, ~2× szybciej.
import sys, os, gzip, json, hashlib, subprocess, tempfile
from onnxruntime.quantization import quantize_dynamic, QuantType
src, out = sys.argv[1:3]
WAR = next((a.split('=')[1] for a in sys.argv[3:] if a.startswith('--wariant=')), 'int8')
assert WAR in ('int8', 'kanaly', 'wagi'), WAR
PART = 10_000_000
os.makedirs(out, exist_ok=True)
for f in os.listdir(out):
    if f.startswith("model.onnx.part"): os.remove(os.path.join(out, f))
blobs = []
with tempfile.TemporaryDirectory() as tmp:
    for name in ("encoder_model", "decoder_model_merged"):
        dst = os.path.join(tmp, name + ".onnx")
        # EnableSubgraph: wagi dekodera siedzą w gałęziach If (z pamięcią KV i bez)
        if WAR == "wagi" and name == "encoder_model":
            subprocess.run([sys.executable, "-I", os.path.join(os.path.dirname(os.path.abspath(__file__)), "convq.py"), os.path.join(src, name + ".onnx"), dst], check=True)
        else:
            quantize_dynamic(os.path.join(src, name + ".onnx"), dst, weight_type=QuantType.QInt8, per_channel=WAR != "int8", extra_options={"EnableSubgraph": True})
        blobs.append(open(dst, "rb").read())
data = blobs[0] + blobs[1]
parts = []
for i in range(0, len(data), PART):
    chunk = data[i:i + PART]
    name = f"model.onnx.part{i // PART}.gz"
    gz = gzip.compress(chunk, 6, mtime=0)
    open(os.path.join(out, name), "wb").write(gz)
    parts.append({"file": name, "gzBytes": len(gz), "bytes": len(chunk), "sha256": hashlib.sha256(chunk).hexdigest()})
tok = json.load(open(os.path.join(src, "tokenizer.json")))["model"]["vocab"]
vocab = [None] * len(tok)
for t, i in tok.items(): vocab[i] = t
assert None not in vocab and vocab[0] == "<s>" and vocab[2] == "</s>"
json.dump(vocab, open(os.path.join(out, "vocab.json"), "w"), ensure_ascii=False, separators=(",", ":"))
site = os.path.abspath(os.path.join(out, "..", ".."))
# silnik onnxruntime-web pobiera już pierwszy model (Texo działa tylko po nim), więc tu sam vocab
extras = [{"url": u, "bytes": os.path.getsize(os.path.join(site, u))} for u in ["models/texo-int8/vocab.json"]]
gz_total = sum(p["gzBytes"] for p in parts)
json.dump({"name": "texo-int8", "version": 1, "bytes": len(data), "gzBytes": gz_total, "encoderBytes": len(blobs[0]),
           "extras": extras, "downloadBytes": gz_total + sum(e["bytes"] for e in extras), "parts": parts,
           "inputShape": [1, 3, 384, 384], "mean": 0.7931, "std": 0.1738, "bosId": 0, "eosId": 2, "firstTextId": 4, "maxTokens": 512},
          open(os.path.join(out, "manifest.json"), "w"), indent=2)
print(len(parts), "kawałków", len(data), "B")
