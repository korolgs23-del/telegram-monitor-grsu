"""Recompute the cached features locally. Weights are loaded as data, never as pickles."""
import sys
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parent))
from compare import HERE, ROOT, ids, texts, data, clean, base_scores, load, run
import numpy as np
import onnxruntime as ort
from tokenizers import Tokenizer
from scipy.special import erf, softmax
from threadpoolctl import threadpool_limits
import hashlib,json,sys
from pathlib import Path
from urllib.request import urlopen

models={
 'seara':('seara/rubert-tiny2-russian-sentiment','ad9be38671d4444945734cce7cdaadacc5002cc4','model.safetensors','989424a83d6816d853571fd48926906f723c28d65b962d31ceca6029781c737e'),
 'cointegrated':('cointegrated/rubert-tiny2','e8ed3b0c8bbf4fb6984c3de043bf7d2f4e5969ae','model.safetensors','26ebb6db2a68593c54c74902d7a74f332da66297693f965cc9f1b0af4abf3894'),
 'Artemeey2':('Artemeey2/rubert-base-cased-sentiment-onnx','008f0624070bf8446764634fbc2333c7777d82d5','onnx/model_quantized.onnx','55ad3f0cbe9a4e1cdfc156103f8e72a7a1ff657fad75b3750563317157ce936e')}
def assets(parent,key):
    repo,revision,filename,sha=models[key]
    folder=parent/key
    folder.mkdir(parents=True,exist_ok=True)
    for name in ['config.json','tokenizer.json',filename]:
        out=folder/Path(name).name
        if not out.exists():
            with urlopen(f'https://huggingface.co/{repo}/resolve/{revision}/{name}',timeout=180) as src:
                tmp=out.with_suffix('.partial')
                tmp.write_bytes(src.read())
                tmp.replace(out)
    if hashlib.sha256(out.read_bytes()).hexdigest()!=sha:raise ValueError('Weight checksum failed: '+key)
    return folder
def order(cfg):
    names=[cfg['id2label'][str(i)].lower() for i in range(3)]
    return [names.index(x) for x in ('negative','neutral','positive')]
def tiny(folder,encoder):
    # Standard BERT inference in FP32, one sequence at a time (no padding).
    buf=(folder/'model.safetensors').read_bytes()
    h=int.from_bytes(buf[:8],'little')
    header=json.loads(buf[8:8+h])
    w={}
    for name,spec in header.items():
        if name=='__metadata__' or name.endswith('position_ids') or name.startswith('cls.'): continue
        assert spec['dtype']=='F32'
        l,r=spec['data_offsets']
        w[name]=np.frombuffer(buf,np.float32,count=(r-l)//4,offset=h+8+l).reshape(spec['shape'])
    cfg=load(folder/'config.json')
    heads=cfg['num_attention_heads']
    size=cfg['hidden_size']//heads
    assert cfg['hidden_act']=='gelu' and cfg['hidden_size']==size*heads
    tok=Tokenizer.from_file(str(folder/'tokenizer.json'))
    tok.no_padding();tok.enable_truncation(max_length=512)
    def norm(x,k):
        z=x-x.mean(-1,keepdims=True)
        return z/np.sqrt((z*z).mean(-1,keepdims=True)+cfg['layer_norm_eps'])*w[k+'.weight']+w[k+'.bias']
    def fc(x,k):return x@w[k+'.weight'].T+w[k+'.bias']
    out=[]
    for enc in tok.encode_batch(texts):
        n=len(enc.ids)
        prefix='bert.embeddings.'
        x=norm(w[prefix+'word_embeddings.weight'][enc.ids]+w[prefix+'token_type_embeddings.weight'][enc.type_ids]+w[prefix+'position_embeddings.weight'][:n],prefix+'LayerNorm')
        for j in range(cfg['num_hidden_layers']):
            k='bert.encoder.layer.'+str(j)+'.'
            q,key,v=[fc(x,k+'attention.self.'+part).reshape(n,heads,size).transpose(1,0,2) for part in ('query','key','value')]
            scores=softmax((q@key.transpose(0,2,1))/np.float32(size**.5),axis=-1)
            ctx=(scores@v).transpose(1,0,2).reshape(n,-1)
            x=norm(x+fc(ctx,k+'attention.output.dense'),k+'attention.output.LayerNorm')
            z=fc(x,k+'intermediate.dense')
            z=.5*z*(1+erf(z/np.float32(2**.5)))
            x=norm(x+fc(z,k+'output.dense'),k+'output.LayerNorm')
        if encoder:out.append(x[0]/np.linalg.norm(x[0]))
        else:
            logits=fc(np.tanh(fc(x[0],'bert.pooler.dense')),'classifier')
            out.append(softmax(logits[order(cfg)]))
    return np.array(out)
def blanchefort(folder):
    tok=Tokenizer.from_file(str(folder/'tokenizer.json'))
    tok.enable_padding(pad_id=0,pad_token='[PAD]');tok.enable_truncation(max_length=512)
    opts=ort.SessionOptions();opts.intra_op_num_threads=3
    sess=ort.InferenceSession(str(folder/'model_quantized.onnx'),opts,providers=['CPUExecutionProvider'])
    attr={'input_ids':'ids','attention_mask':'attention_mask','token_type_ids':'type_ids'}
    out=[]
    for i in range(0,len(texts),8):
        batch=tok.encode_batch(texts[i:i+8])
        inputs={t.name:np.array([getattr(e,attr[t.name]) for e in batch],dtype=np.int64) for t in sess.get_inputs()}
        out.extend(sess.run(None,inputs)[0])
    return softmax(np.array(out)[:,order(load(folder/'config.json'))],axis=1)
def compute(parent):
    scores={'ids':np.array(ids)}
    leads=[p['lead'] for p in data]
    scores['raw']=base_scores(leads)
    scores['clean']=base_scores([clean(s) for s in leads])
    with threadpool_limits(1):
        for key in models:
            folder=assets(parent,key)
            print('Reading',key,flush=True)
            if key=='Artemeey2':scores['blanchefort']=blanchefort(folder)
            else:scores[key]=tiny(folder,key=='cointegrated')
    np.savez_compressed(HERE/'scores.npz',**scores)
    run(scores)
if __name__=='__main__':compute(Path(sys.argv[1]) if len(sys.argv)>1 else HERE/'weights')

