"""Sentence-BERT: masked mean pooling of multilingual MiniLM token states."""
import json
from time import perf_counter
import numpy as np
import onnxruntime as ort
from tokenizers import Tokenizer
from model import ROOT

class Encoder:
    def __init__(self):
        if not (ROOT / "model/sentence.onnx").exists():
            raise FileNotFoundError("Run python download_encoder.py first")
        self.tokenizer = Tokenizer.from_file(str(ROOT / "model/sentence.json"))
        self.tokenizer.enable_truncation(max_length=128)
        self.tokenizer.enable_padding(pad_id=1, pad_token="<pad>")
        options = ort.SessionOptions()
        options.intra_op_num_threads = 3
        self.model = ort.InferenceSession(str(ROOT / "model/sentence.onnx"), options,
                                          providers=["CPUExecutionProvider"])

    def encode(self, texts):
        start = perf_counter()
        vectors = []
        for offset in range(0, len(texts), 16):
            tokens = self.tokenizer.encode_batch(texts[offset:offset+16])
            fields = {"input_ids":"ids","attention_mask":"attention_mask","token_type_ids":"type_ids"}
            feeds = {node.name: np.array([getattr(t,fields[node.name]) for t in tokens], dtype=np.int64)
                     for node in self.model.get_inputs()}
            states = self.model.run(None, feeds)[0]
            mask = feeds["attention_mask"][:, :, None].astype(np.float32)
            pooled = (states * mask).sum(axis=1) / mask.sum(axis=1)
            pooled /= np.maximum(np.linalg.norm(pooled, axis=1, keepdims=True), 1e-12)
            vectors.extend(pooled.astype(float).round(7).tolist())
        return {"vectors":vectors, "ms":(perf_counter()-start)*1000}

if __name__ == "__main__":
    rows = json.loads((ROOT / "quarter-data.json").read_text("utf-8-sig"))
    encoder = Encoder()
    data = encoder.encode([p["lead"] for p in rows])
    print(len(data["vectors"]),len(data["vectors"][0]),data["ms"])
    lookup = {p["source"]:v for p,v in zip(rows,data["vectors"],strict=True)}
    (ROOT / "src/quarter-embeddings.json").write_text(json.dumps(lookup,separators=(",",":")),"utf8")
