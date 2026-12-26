"""EXR to the pictures the page adds up, as PNG in out/png. blender -b -P pack1.py -- lights|depth|people|bike|crow|train|rooms|check"""
import sys, json, numpy as np, OpenImageIO as oiio
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent))
from develop import develop, save, load
O = Path(__file__).resolve().parent / 'out'; P = O / 'png'; P.mkdir(exist_ok=True); A = sys.argv[sys.argv.index('--') + 1:]
def put(a, p): oiio.ImageBuf(np.ascontiguousarray((a.clip(0, 1) * 255 + .5).astype(np.uint8))).write(str(P / p))
def around(v, k=2):  # the sum over a (2k+1) square
    for ax in (0, 1): v = sum(np.roll(v, d, ax) for d in range(-k, k + 1))
    return v
def cut(p):
    """Straight colour, sRGB-ish. The denoiser smooths the colour and not the transparency, so glass is noisy and an edge
    is brighter than it is solid: glass is evened out, and an edge takes the colour of what is solid beside it."""
    a = load(str(p)); al = a[..., 3:4].copy(); c = np.maximum(a[..., :3], 0); m = ((al > .1) & (al < .85)).astype(np.float32); n = around(m); big = (m > 0) & (n >= 15)
    al = np.where(big, around(al * m) / np.maximum(n, 1), al); c = np.where(big, around(c * m) / np.maximum(n, 1), c)
    c = np.where(al > .004, c / np.maximum(al, .004), 0).clip(0, 1); w = (al > .85).astype(np.float32); q = c * w; keep = c
    for _ in range(4):
        s = around(q, 1); n = around(w, 1); f = (w == 0) & (n > 0) & ~big; q = np.where(f, s / np.maximum(n, 1), q); w = np.maximum(w, f)
    v = ((w > 0) | (al > .02)).astype(np.float32); q = np.where(w > 0, q, keep) * v  # thin things and glass keep their own
    for _ in range(3):
        s = around(q, 1); n = around(v, 1); f = (v == 0) & (n > 0); q = np.where(f, s / np.maximum(n, 1), q); v = np.maximum(v, f)
    return np.concatenate([q.clip(0, 1) ** (1 / 2.2), al], -1)
def bare(a):  # the taxi without its aerial, a pale stick once it is blurred: nothing above the bonnet narrower than 11 pixels
    m = a[..., 3] > .02; e = np.all([np.roll(m, d, 1) for d in range(-5, 6)], 0); o = np.any([np.roll(e, d, 1) for d in range(-5, 6)], 0); h = int(len(a) * .42); a[:h, :, 3] *= o[:h]; return a
import os
for what in A:
    if what == 'lights':
        for g in range(10): a = load(str(O / f'g{g}.exr'))[..., :3]; put((np.maximum(a, 0) / (1.6 if g == 0 else 16)) ** (1 / 3), f'light-{g}.png'); print('LUM', g, a.mean(), a.max())
    if what == 'check':
        s = sum(np.maximum(load(str(O / f'g{g}.exr'))[..., :3], 0) for g in range(10)); save(develop(s, 1.2, s.shape[0]), str(O / 'sum.png')); save(develop(s, 1.2, s.shape[0]), str(P / 'street.png'))
    if what == 'depth':
        i = oiio.ImageInput.open(str(O / 'depth.exr')); sp = i.spec(); 
        k = 0
        while True:
            sp = i.spec(k); ch = [n for n in range(sp.nchannels) if sp.channelnames[n].endswith('Depth.Z') or sp.channelnames[n].endswith('Depth.V')]
            if ch: z = i.read_image(k, 0, ch[0], ch[0] + 1, oiio.FLOAT).reshape(sp.height, sp.width); break
            k += 1
        w = load(str(O / 'wet.exr'))[..., 0]; put(np.stack([4 / np.maximum(z, 4), np.zeros_like(z), w], -1), 'depth.png'); print('LUM', z.min(), np.median(z), w.max())
    if what in ('walk', 'bike', 'crow', 'train', 'taxi'):
        F = sorted(O.glob(f'{what}[0-9]-*.exr')); I = [cut(p) for p in F]; I = [bare(a) for a in I] if what == 'taxi' else I; h, w = I[0].shape[:2]; cols = dict(walk=max(1, 4096 // w), bike=6, crow=12, train=1, taxi=4)[what]; rows = -(-len(I) // cols); s = np.zeros((h * rows, w * cols, 4), np.float32)
        for n, a in enumerate(I): s[n // cols * h:n // cols * h + h, n % cols * w:n % cols * w + w] = a
        put(s, f'{what}.png'); print('LUM', what, len(I), cols, rows, w, h)
    if what == 'rooms':
        for p in O.glob('in-*.exr'): save(develop(load(str(p)), .62, 900), str(P / (p.stem + '.png')))
