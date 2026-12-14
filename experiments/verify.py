from pathlib import Path
import json,csv,math
from collections import Counter
import numpy as np
root=Path(__file__).resolve().parent
load=lambda f:json.loads(f.read_text('utf8'))
d=load(root/'results.json')
answers=load(root.parent/'labels-100.json')['labels']
with (root.parent/'predictions-100.csv').open(encoding='utf-8-sig') as f:
 rows=list(csv.reader(f,delimiter=';'))[1:]
 vals=['Негатив','Нейтрально','Позитив']
 previous={r[0].removeprefix('https://t.me/'):[vals.index(z)-1 for z in r[1:]] for r in rows}
assert len(d['cases'])==len(previous)==len(answers)==100
assert {r[0]:r[1] for r in d['cases']}==answers
assert all(previous[r[0]][0]==r[1] and previous[r[0]][-1]==r[2] for r in d['cases'])
assert len(set(s[0] for s in d['settings']))==5
assert sum(s[1] for s in d['settings'])==100
for i,(name,acc,f,w,l,p) in enumerate(d['results']):
 m=Counter((r[1],r[2+i]) for r in d['cases'])
 assert sum(m[c,c] for c in (-1,0,1))==acc
 fm=sum(2*m[c,c]/sum(m[a,c]+m[c,a] for a in (-1,0,1)) for c in (-1,0,1))/3
 assert round(fm,4)==f
 assert sum(r[2]!=r[1] and r[2+i]==r[1] for r in d['cases'])==w
 assert sum(r[2]==r[1] and r[2+i]!=r[1] for r in d['cases'])==l
 assert round(min(1,2*sum(math.comb(w+l,k) for k in range(min(w,l)+1))/2**(w+l)),5)==p
 assert sum(r[i+1] for r in d['perChannel'])==acc
print('All metrics and baseline verified')
