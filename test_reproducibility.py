"""Regression test for order, request size, saved scores and historical controls."""
import json, random
from model import ROOT, Sentiment

def read(path):
    return json.loads((ROOT/path).read_text('utf8'))

def main():
    model=Sentiment()
    rows=read('quarter-data.json')
    assert len(rows)==len(set(r['source'] for r in rows))==13757
    control=[r for r in read('sample.json') if r['holdout']]
    assert len(control)==100
    assert model.predict([r['lead'] for r in control])==[r['bert'] for r in control]
    assert model.predict([])==[]
    for name in ['labels-100.json','labels-pass2.json']:
        labels=read(name)['labels']
        print(name,sum(r['bert']==labels[r['source']] for r in control),flush=True)
    for shuffle in [False,True]:
        if shuffle:
            random.Random(42).shuffle(rows)
        i=0
        sizes=[1,3,7,16,31,64,100] if shuffle else [512]
        k=0
        while i<len(rows):
            part=rows[i:i+sizes[k%len(sizes)]]
            pred=model.predict([r['lead'] for r in part],detailed=True)
            for x,r in zip(pred,part,strict=True):
                assert x=={'bert':r['bert'],'confidence':r['confidence']},r['source']
            i+=len(part)
            k+=1
        print('shuffled' if shuffle else 'ordered',i,'labels and scores OK',flush=True)

if __name__=='__main__':
    main()
