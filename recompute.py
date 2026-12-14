import json
import re
from model import ROOT, Sentiment

def main():
    rows = json.loads((ROOT / "quarter-data.json").read_text(encoding="utf-8-sig"))
    model = Sentiment()
    labels = model.predict([row["lead"] for row in rows], detailed=True)
    for row, label in zip(rows, labels, strict=True):
        row.update(label)
    (ROOT / "quarter-data.json").write_text(json.dumps(rows,ensure_ascii=False),encoding="utf8")
    path = ROOT / "monitor.html"
    html = path.read_text(encoding="utf-8")
    payload = json.dumps(rows, ensure_ascii=False).replace("<", r"\u003c")
    html, count = re.subn(r'(<script type="application/json" id="dataset">).*?(</script>)',
                          lambda m: m[1]+payload+m[2], html, count=1, flags=re.S)
    if count != 1:
        raise ValueError("Missing dataset element")
    path.write_text(html, encoding="utf-8")

if __name__ == "__main__":
    main()
