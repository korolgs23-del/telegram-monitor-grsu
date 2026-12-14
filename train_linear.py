"""Run with Python, scikit-learn and the train.csv documented in README."""
import csv
import json
import re
import sys
from collections import Counter
from pathlib import Path
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.linear_model import LogisticRegression

root = Path(__file__).resolve().parent
def normalize(text):
    return " ".join(re.findall("[а-я]{3,}", text[:320].lower().replace("ё", "е")))

seen = {normalize(p["lead"]) for p in json.loads((root / "sample.json").read_text("utf-8-sig"))}
counts = Counter()
texts, targets = [], []
csv.field_size_limit(10000000)
with open(sys.argv[1], encoding="utf-8-sig", newline="") as stream:
    for row in csv.DictReader(stream):
        target = {0:0, 1:1, 2:-1}[int(row["sentiment"])]
        if counts[target] >= 6000:
            continue
        text = normalize(row["text"])
        if not text or text in seen:
            continue
        seen.add(text)
        texts.append(text)
        targets.append(target)
        counts[target] += 1
        if len(texts) == 18000:
            break
if len(texts) != 18000:
    raise ValueError(counts)
vectorizer = TfidfVectorizer(max_features=12000, min_df=3)
features = vectorizer.fit_transform(texts)
model = LogisticRegression(C=3, max_iter=500, tol=1e-6).fit(features, targets)
terms = {word:[round(float(vectorizer.idf_[i]),7), *model.coef_[:,i].round(7).tolist()]
         for i,word in enumerate(vectorizer.get_feature_names_out())}
data = {"bias":model.intercept_.tolist(), "terms":terms}
page = root / "monitor.html"
if 'id="linearModel"' in page.read_text("utf8"):
    content = re.sub(r'(<script type="application/json" id="linearModel">).*?(</script>)',
                     lambda match: match[1]+json.dumps(data,ensure_ascii=False)+match[2],
                     page.read_text("utf8"),count=1,flags=re.S)
    page.write_text(content,"utf8")
else:
    Path("work/linear.json").write_text(json.dumps(data,ensure_ascii=False),"utf8")
print(counts, len(terms),model.n_iter_)
