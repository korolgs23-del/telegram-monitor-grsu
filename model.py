import json
from pathlib import Path
import numpy as np
import onnxruntime as ort
from tokenizers import Tokenizer

ROOT = Path(__file__).resolve().parent
LIMIT = 320

class Sentiment:
    def __init__(self):
        cfg = json.loads((ROOT / "model/config.json").read_text())
        self.labels = [{"negative": -1, "neutral": 0, "positive": 1}[cfg["id2label"][str(i)]] for i in range(3)]
        self.tokenizer = Tokenizer.from_file(str(ROOT / "model/tokenizer.json"))
        self.tokenizer.enable_truncation(max_length=512)
        self.tokenizer.no_padding()
        opts = ort.SessionOptions()
        opts.intra_op_num_threads = 2
        self.session = ort.InferenceSession(str(ROOT / "model/model.onnx"), opts, providers=["CPUExecutionProvider"])

    def predict(self, texts, detailed=False):
        labels = []
        # Dynamic ONNX quantization shares activation scales across a batch.
        # Isolate each document so unrelated texts cannot change its scores.
        features = {"input_ids": "ids", "attention_mask": "attention_mask", "token_type_ids": "type_ids"}
        inputs = [(i.name, features[i.name]) for i in self.session.get_inputs()]
        for text in texts:
            token = self.tokenizer.encode(text[:LIMIT].strip())
            feeds = {name: np.asarray([getattr(token, field)], dtype=np.int64)
                     for name, field in inputs}
            logits = self.session.run(None, feeds)[0][0]
            weights = np.exp(logits - logits.max())
            scores = weights / weights.sum()
            index = int(scores.argmax())
            label = self.labels[index]
            labels.append({"bert": label, "confidence": float(scores[index])} if detailed else label)
        return labels
