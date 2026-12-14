"""Russian morphology and dominant emotion of a 320-character fragment."""
import json
import re
from functools import lru_cache

import numpy as np
import onnxruntime as ort
import pymorphy3
from tokenizers import Tokenizer
from model import ROOT

LABELS = ["Нейтрально", "Радость", "Грусть", "Гнев", "Энтузиазм",
          "Удивление", "Отвращение", "Страх", "Вина", "Стыд"]


class Linguistics:
    def __init__(self):
        self.morph = pymorphy3.MorphAnalyzer()
        self.tokenizer = Tokenizer.from_file(str(ROOT / "model/emotion.json"))
        self.tokenizer.enable_truncation(max_length=512)
        self.tokenizer.enable_padding(pad_id=0, pad_token="[PAD]")
        opts = ort.SessionOptions()
        opts.intra_op_num_threads = 2
        self.model = ort.InferenceSession(str(ROOT / "model/emotion.onnx"), opts,
                                          providers=["CPUExecutionProvider"])

    @lru_cache(maxsize=60000)
    def lemma(self, word):
        return self.morph.parse(word)[0].normal_form

    def analyze(self, texts):
        results = []
        for start in range(0, len(texts), 16):
            parts = [text[:320].strip() for text in texts[start:start+16]]
            tokens = self.tokenizer.encode_batch(parts)
            fields = {"input_ids":"ids","attention_mask":"attention_mask","token_type_ids":"type_ids"}
            feeds = {node.name:np.array([getattr(t,fields[node.name]) for t in tokens], dtype=np.int64)
                     for node in self.model.get_inputs()}
            logits = self.model.run(None, feeds)[0]
            for part, scores in zip(parts, logits, strict=True):
                words = re.findall("[а-яё]+", part.lower())
                results.append({"lemmas":" ".join(self.lemma(word) for word in words),
                                "emotion":LABELS[int(scores.argmax())]})
        return results


if __name__ == "__main__":
    rows = json.loads((ROOT / "quarter-data.json").read_text("utf-8-sig"))
    analyzer = Linguistics()
    results = analyzer.analyze([row["lead"] for row in rows])
    features = {row["source"]:item for row,item in zip(rows,results,strict=True)}
    (ROOT / "src/quarter-features.json").write_text(json.dumps(features,ensure_ascii=False),"utf8")
    print(len(results),len(set(r["emotion"] for r in results)))
