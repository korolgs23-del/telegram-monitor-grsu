"""Optional MiniLM weights for recomputing semantic vectors."""
from pathlib import Path
import hashlib, urllib.request, shutil
target=Path(__file__).resolve().parent/'model/sentence.onnx'
url='https://huggingface.co/Xenova/paraphrase-multilingual-MiniLM-L12-v2/resolve/2c4055b12046f11709e9df2c122e59ffbdc2f900/onnx/model_quantized.onnx'
expected="66fc00f5f29afcaff34092e1bdd20008ca3918265a82fb9695a551e510cc4ebc"
if __name__=="__main__":
    tmp=target.with_suffix('.part')
    with urllib.request.urlopen(url,timeout=120) as response,tmp.open('wb') as f:
        shutil.copyfileobj(response,f)
    if hashlib.sha256(tmp.read_bytes()).hexdigest()!=expected:
        raise ValueError("MiniLM checksum mismatch")
    tmp.replace(target)
