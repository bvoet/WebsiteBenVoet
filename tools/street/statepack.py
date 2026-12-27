"""The street's other states for the page. blender -b -P statepack.py -- [-t]   out/state-<snow|shut|morning>.exr -> out/png/{lying,shut,dawn}.png (2560x1440)
lying: how many times brighter it gets under snow, per colour, as (log2 + 2) / 7. shut, dawn: light as the cube root of itself over 16."""
import sys, numpy as np, OpenImageIO as oiio
from pathlib import Path
O = Path(__file__).resolve().parent / 'out'; T = '-t' if '-t' in sys.argv else ''
def load(p):
    b = oiio.ImageBuf(str(p)); b = oiio.ImageBufAlgo.resize(b, roi=oiio.ROI(0, 2560, 0, 1440, 0, 1, 0, 3)) if b.spec().width != 2560 else b
    return np.maximum(b.get_pixels(oiio.FLOAT)[..., :3], 0)
def save(a, n): oiio.ImageBuf(np.ascontiguousarray((np.clip(a, 0, 1) * 255 + .5).astype(np.uint8))).write(str(O / f'png/{n}.png')); print('SHOT', n, flush=True)
def blur(a, s):
    k = np.exp(-np.arange(-int(3 * s), int(3 * s) + 1) ** 2 / (2 * s * s)).astype(np.float32); k /= k.sum(); r = len(k) // 2
    for ax in (0, 1): p = np.pad(a, [(r, r) if i == ax else (0, 0) for i in range(3)], mode='edge'); a = sum(w * np.take(p, np.arange(i, i + a.shape[ax]), ax) for i, w in enumerate(k))
    return a
for w, n in (('snow', 'lying'), ('shut', 'shut'), ('morning', 'dawn')):
    p = O / f'state-{w}{T}.exr'
    if not p.exists(): continue
    a = load(p)
    if n == 'lying':
        base = sum(load(O / f'g{g}.exr') for g in range(10)); q = np.log2((blur(a, .8) + 2e-3) / (blur(base, .8) + 2e-3)); q[np.abs(q) < .06] = 0; print('LUM ratio', *np.percentile(q, (1, 50, 99, 99.9)).round(2)); save((q + 2) / 7, n)
    else: save((np.clip(a, 0, 16) / 16) ** (1 / 3), n)
