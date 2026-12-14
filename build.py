"""РЎР±РѕСЂРєР° Р°РІС‚РѕРЅРѕРјРЅРѕРіРѕ HTML РёР· РёСЃС…РѕРґРЅРёРєРѕРІ, СЃ СЃРѕС…СЂР°РЅРµРЅРёРµРј РІРµСЃРѕРІ Рё РїСЂРѕРіРЅРѕР·РѕРІ."""
import re, json
from pathlib import Path

root = Path(__file__).resolve().parent
src = root / "src"
page = root / "monitor.html"
previous = page.read_text("utf8")
template = (src / "layout.html").read_text("utf8")
data=json.loads((root/"sample.json").read_text("utf8"))
labels=json.loads((root/"labels-100.json").read_text("utf8"))
assert all(row.get("bert") in (-1,0,1) for row in data), "Run recompute.py first"
assert len(labels["labels"])==100 and {p["source"] for p in data if p["holdout"]}==set(labels["labels"]), "Control sample mismatch"
def payload(value):
    return json.dumps(value,ensure_ascii=False).replace("<",chr(92)+"u003c")
quarter=json.loads((root/"quarter-data.json").read_text("utf8"))
assert len({r["source"] for r in quarter})==len(quarter) and all(r["bert"] in [-1,0,1] and r["lead"] for r in quarter)
control=[r for r in data if r["holdout"]]
template=template.replace("<!-- dataset -->",'<script type="application/json" id="frozenControl">'+payload(control)+'</script>'+'<script type="application/json" id="dataset">'+payload(quarter)+'</script><script type="application/json" id="manual100">'+payload(labels)+'</script>')
experiments=json.loads((root/"experiments/results.json").read_text("utf8"))
assert len(experiments["cases"])==100 and {r[0]:r[1] for r in experiments["cases"]}==labels["labels"]
template=template.replace('<!-- linearModel -->','<script type="application/json" id="experimentData">'+payload(experiments)+'</script><!-- linearModel -->')
for name in ("linearModel",):
    tag = re.search(fr'<script type="application/json" id="{name}">.*?</script>', previous, re.S)
    if not tag:
        raise ValueError(name)
    template = template.replace("<!-- "+name+" -->", tag[0])
second=json.loads((root/"labels-pass2.json").read_text("utf8"))
assert second["finished"] and second["setId"]==labels["setId"] and second["labels"].keys()==labels["labels"].keys()
assert all(type(x)==int and x in (-1,0,1) for x in second["labels"].values())
template=template.replace("<!-- comparison -->",'<script type="application/json" id="manualSecond">'+payload(second)+'</script>')
modules = ["details", "feedback", "analysis", "language", "clustering", "trends", "archive", "charts", "benchmark", "experiment", "export", "insights", "dashboard", "statistics", "passes", "annotation", "navigation", "polish", "controls", "figures", "variants"]
scripts = [(src / (name+".js")).read_text("utf8") for name in modules]
html = template.replace("/* chart-library */", (src/"chart.umd.js").read_text("utf8"))
html = html.replace("/* application */", "\n".join(scripts))
html = html.replace("/* excel-library */", (src/"excel.min.js").read_text("utf8"))
html = html.replace("/* embeddings */", (src/"quarter-embeddings.json").read_text("utf8"))
html = html.replace("/* feature-data */", (src/"quarter-features.json").read_text("utf8"))
html = html.replace("/* local-fonts */", (src/"fonts.css").read_text("utf8"))
html = html.replace("</style>", (src/"glass.css").read_text("utf-8-sig")+"\n</style>", 1)
temporary = page.with_suffix(".tmp")
temporary.write_bytes(html.encode("utf8"))
temporary.replace(page)

