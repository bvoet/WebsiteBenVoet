"""Do two frames show the same people? blender -b -P seam.py -- a.exr b.exr"""
import sys, numpy as np, OpenImageIO as oiio
A = sys.argv[sys.argv.index('--') + 1:]
def L(p): b = oiio.ImageBuf(p); return b.get_pixels(oiio.FLOAT)[..., :3]
def bl(a, s=17):
    k = oiio.ImageBufAlgo.make_kernel('gaussian', s, s); return oiio.ImageBufAlgo.convolve(oiio.ImageBuf(np.ascontiguousarray(a)), k).get_pixels(oiio.FLOAT)
a, b = (bl(np.minimum(L(p), 4)) for p in A[:2]); d = np.abs(a - b).max(-1) / (.03 + a.max(-1)); y, x = np.unravel_index(d.argmax(), d.shape)
print('SHOT seam', a.shape, 'max', d.max().round(3), 'at', x, y, 'p99.9', np.percentile(d, 99.9).round(3), 'over .15:', int((d > .15).sum()))
