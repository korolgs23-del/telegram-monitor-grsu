"""One fixed protocol. Held-out channel never participates in choosing its own settings."""
import csv, json, re, hashlib, sys
from pathlib import Path
import numpy as np
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import f1_score
from scipy.special import softmax
from scipy.stats import binomtest

HERE=Path(__file__).resolve().parent
ROOT=HERE.parent
sys.path.insert(0,str(ROOT))
load=lambda file:json.loads(file.read_text('utf-8-sig'))
data=load(ROOT/'sample.json')
answers=load(ROOT/'labels-100.json')['labels']
indices=[i for i,p in enumerate(data) if p['holdout']]
items=[data[i] for i in indices]
assert len(items)==100 and set(answers)=={p['source'] for p in items}
ids=[p['source'] for p in items]
texts=[p['lead'] for p in items]
y=np.array([answers[key]+1 for key in ids])
groups=np.array([key.split('/')[0] for key in ids])
channels=sorted(set(groups))
assert len(channels)==5
def clean(s):
    original=s
    s=re.sub(r'https?://\S+|(?:www\.|t\.me/)\S+|@[a-zA-Z0-9_]+',' ',s)
    s=re.sub(r'(?im)^\s*(?:[🔔👇📲👉➡✅ ]*)?(?:подписывайтесь|подписаться|подпишись|прислать новость|читать далее|подробности по ссылке)\b[^\n]*',' ',s)
    s=re.sub('[\u200b\u200e\u2060\ufeff⠀]',' ',s)
    s=re.sub(r'([!?])\1+',r'\1',s)
    return ' '.join(s.split()) or original
def base_scores(texts):
    from model import Sentiment
    m=Sentiment()
    # Reconstruct the frozen historical experiment only.
    m.tokenizer.enable_padding(pad_id=0,pad_token="[PAD]")
    out=[]
    for j in range(0,len(texts),16):
        batch=m.tokenizer.encode_batch([s[:320].strip() for s in texts[j:j+16]])
        attr={'input_ids':'ids','attention_mask':'attention_mask','token_type_ids':'type_ids'}
        logits=m.session.run(None,{i.name:np.array([getattr(t,attr[i.name]) for t in batch],dtype=np.int64) for i in m.session.get_inputs()})[0]
        out.extend(softmax(logits[:,np.argsort(m.labels)],axis=1))
    return np.array(out)[indices]
def tokens(text):
    return re.findall('[а-яa-z]+',text.lower().replace("ё","е"))
linear_model=json.loads(re.search('id="linearModel">(.*?)</script>',(ROOT/'monitor.html').read_text('utf8'),re.S)[1])
def linear(s):
    from collections import Counter
    entries=[(n,linear_model['terms'][w]) for w,n in Counter(tokens(s)).items() if w in linear_model['terms']]
    logits=np.array(linear_model['bias'])
    if entries:
        x=np.array([n*row[0] for n,row in entries])
        logits+=x@np.array([row[1:] for _,row in entries])/np.linalg.norm(x)
    return softmax(logits)
def dictionary(s):
    t=tokens(s)
    def stems(words):return {w[:5] for w in words.split()}
    pos=stems('отлично удобно радует прекрасно понравилось благодарность улучшение успешно довольны')
    neg=stems('плохо жалоба задержка отменили недовольны ужасный проблема возмущение сбой авария')
    return int(np.sign(sum(((w[:5] in pos)-(w[:5] in neg))*(-1 if i and t[i-1]=='не' else 1) for i,w in enumerate(t))))+1

# Fixed before running the comparisons. Single polarity only, with local negation.
NEG='дтп погиб смерт убит убийств пожар травм пострада столкновен аварий ограб преступ мошеннич задержан разруш ранен взрыв штраф арест краж пропал подорож'
POS='побед наград открыти спасли спасен благоустрой улучшен поздрав поздравл чемпион скидк распродаж выигр бесплатн восстанов отремонт успех призер достижен благодар'
def event(s,positive=POS):
    t=tokens(s)
    value=0
    for i,w in enumerate(t):
        if i and t[i-1] in ('не','без','нет'):continue
        value+=int(w.startswith(tuple(positive.split())))-int(w.startswith(tuple(NEG.split())))
    return int(np.sign(value))
def metrics(y,p):
    return [float((y==p).mean()),float(f1_score(y,p,labels=[0,1,2],average='macro',zero_division=0))]
def choose(candidates,train):
    def rank(i):
        p=candidates[i][1]
        scores=[metrics(y[train & (groups==c)],p[train & (groups==c)]) for c in channels if (train & (groups==c)).any()]
        return tuple(np.mean(scores,axis=0))
    return candidates[max(range(len(candidates)),key=rank)]

def run(cache):
    raw=cache['raw']
    clean_p=cache['clean']
    assert np.array_equal(raw.argmax(1)-1,[p['bert'] for p in items])
    assert np.array_equal(cache['ids'],ids)
    lin=np.array([linear(t) for t in texts])
    lex=np.eye(3)[[dictionary(t) for t in texts]]
    events=np.array([event(t) for t in texts])
    boosted=raw.copy()
    boosted[np.arange(len(y)),events+1]+=0.55*(events!=0)
    # Sensitivity analysis: discount vocabulary overlaps a previously discussed example.
    conservative=raw.copy()
    signals=np.array([event(t,POS.replace("скидк распродаж ","")) for t in texts])
    conservative[np.arange(len(y)),signals+1]+=0.55*(signals!=0)
    thresholds=[(a,(raw*[1,a,1]).argmax(1)) for a in [1,.85,.7,.55,.4,.25,.1]]
    weights=[(.6,.25,.15)]+[(i/10,j/10,(10-i-j)/10) for i in range(1,10) for j in range(1,10-i)]
    blends=[(w,(raw*w[0]+lin*w[1]+lex*w[2]).argmax(1)) for w in weights]
    results={'RuBERT · исходный':raw.argmax(1),'Очистка текста':clean_p.argmax(1),
        'RuBERT tiny2 · seara':cache['seara'].argmax(1),'RuBERT base · blanchefort':cache['blanchefort'].argmax(1)}
    trained,threshold,ensemble=[np.full(len(y),-1) for _ in range(3)]
    settings=[]
    for c in channels:
        test=groups==c
        train=~test
        a,pp=choose(thresholds,train)
        w,pw=choose(blends,train)
        threshold[test]=pp[test];ensemble[test]=pw[test]
        clf=LogisticRegression(alpha=.1,max_iter=1500,class_weight='balanced')
        clf.fit(cache['cointegrated'][train],y[train])
        trained[test]=clf.predict(cache['cointegrated'][test])
        settings.append([c,int(test.sum()),a,*w])
    results.update({'Tiny2 + регрессия':trained,'Порог нейтральности':threshold,
       'Событийный словарь + RuBERT':boosted.argmax(1),'Ансамбль 60/25/15':blends[0][1],'Ансамбль с подбором':ensemble,'Гибрид без скидок и распродаж':conservative.argmax(1)})
    baseline=results['RuBERT · исходный']
    assert np.isfinite(cache['cointegrated']).all()
    for probs in (lin,raw,clean_p,cache['seara'],cache['blanchefort']):
        assert probs.shape==(100,3) and np.isfinite(probs).all() and np.allclose(probs.sum(1),1)
    table=[]
    for name,p in results.items():
        assert set(p)<={0,1,2}
        acc,f1=metrics(y,p)
        wins=int(((p==y)&(baseline!=y)).sum())
        losses=int(((p!=y)&(baseline==y)).sum())
        pv=binomtest(wins,wins+losses).pvalue if wins+losses else 1.
        table.append([name,round(100*acc),round(f1,4),wins,losses,round(pv,5)])
    stats={'results':table,'cases':[[key,int(y[i])-1,*[int(p[i])-1 for p in results.values()]] for i,key in enumerate(ids)],'settings':settings,'changed':sum(clean(s)!=s for s in texts),
        'events':int((events!=0).sum()),'digest':hashlib.sha256((ROOT/'labels-100.json').read_bytes()).hexdigest(),
        'perChannel':[[c,*[int((p[groups==c]==y[groups==c]).sum()) for p in results.values()]] for c in channels]}
    (HERE/'results.json').write_text(json.dumps(stats,ensure_ascii=False,indent=2),'utf8')
    with (HERE/'predictions.csv').open('w',encoding='utf-8-sig',newline='') as f:
        writer=csv.writer(f,delimiter=';')
        writer.writerow(['Пост','Человек',*results])
        for i,k in enumerate(ids):writer.writerow(['https://t.me/'+k,int(y[i])-1,*[int(p[i])-1 for p in results.values()]])
    for row in table:print(row)
    print(settings,stats['changed'],stats['events'])
if __name__=='__main__':
    run(np.load(HERE/'scores.npz',allow_pickle=False))
