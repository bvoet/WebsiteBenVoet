"""EXR -> developed PNGs side by side. blender -b -P look.py -- out.png expo a.exr b.exr ..."""
import sys; sys.argv=[*sys.argv]; from pathlib import Path; sys.path.insert(0,str(Path(__file__).resolve().parent))
import numpy as np, OpenImageIO as oiio
A=sys.argv[sys.argv.index('--')+1:]; src=open(Path(__file__).resolve().parent/'develop.py',encoding='utf8').read().split('def over')[0].replace("A = sys.argv","A_ = sys.argv"); exec(src)
def rgb(p):
    b=oiio.ImageInput.open(p); sp=b.spec(); n=list(sp.channelnames); a=np.array(b.read_image('float')).reshape(sp.height,sp.width,-1)
    k=[next(i for i,c in enumerate(n) if c in (f'ViewLayer.Combined.{q}',f'Combined.{q}',q)) for q in 'RGB']; return a[...,k]
if __name__=='__main__': save(np.concatenate([develop(rgb(p),float(A[1]),900) for p in A[2:]],0),A[0])
