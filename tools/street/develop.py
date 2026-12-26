"""From light to picture: lens bloom and halation in linear light, a film shoulder, grain. blender -b -P develop.py -- in.exr out.png expo [walker.exr x...]"""
import sys, numpy as np, OpenImageIO as oiio
A = sys.argv[sys.argv.index('--') + 1:]
def load(p):
    b = oiio.ImageBuf(p); a = b.get_pixels(oiio.FLOAT); return a
def blur(a, s):
    b = oiio.ImageBuf(np.ascontiguousarray(a.astype(np.float32))); k = oiio.ImageBufAlgo.make_kernel('gaussian', max(1, s * 3) // 1 * 2 + 1, 1)
    k1 = oiio.ImageBufAlgo.make_kernel('gaussian', s * 3, 1.); k2 = oiio.ImageBufAlgo.make_kernel('gaussian', 1., s * 3)
    return oiio.ImageBufAlgo.convolve(oiio.ImageBufAlgo.convolve(b, k1), k2).get_pixels(oiio.FLOAT).reshape(a.shape)
def tone(x):  # Hable-like shoulder: white only around 14, a little lift in the black
    x = .2 * (np.maximum(x, 0) / .2) ** 1.2 + .0008; a, b, c, d, e, f = .22, .30, .10, .20, .01, .30
    h = lambda v: (v * (a * v + c * b) + d * e) / (v * (a * v + b) + d * f) - e / f
    return h(x * 2.2) / h(12 * 2.2 / 2)
def develop(c, expo, H):
    c = np.maximum(c[..., :3], 0) * expo
    c = np.minimum(c, 60)
    b = sum(w * blur(c, max(1.5, H * r)) for r, w in ((.0025, .5), (.008, .25), (.025, .15), (.08, .1)))
    c = c * .93 + b * .07
    hal = blur(np.maximum(c - 2.2, 0), H * .005); c = c + hal * np.array([1, .35, .12]) * .045
    l = tone(c); rng = np.random.default_rng(1)
    s = np.where(l <= .0031308, l * 12.92, 1.055 * np.maximum(l, 1e-6) ** (1 / 2.4) - .055)
    g = blur(rng.normal(0, 1, s.shape), 1.1); g /= g.std(); s = s + g * .011 * (1 - np.abs(s * 2 - .8) * .5).clip(.3, 1)
    return s.clip(0, 1)
def save(s, p):
    b = oiio.ImageBuf((s * 255 + .5).astype(np.uint8)); b.write(p)
WET = None
def over(c, w, x, y, s, lift=0):
    """The walker laid on the plate the way the page does it: his mirror image in the road, broken up, and a shadow at his feet."""
    h, W = w.shape[:2]; foot = int(h * (813 - 640) / 190)
    rgb, a = w[..., :3], w[..., 3:4]
    m = np.zeros((h, W, 4), np.float32); n = min(foot, h - 1); m[:n] = w[foot - n:foot][::-1]
    rng = np.random.default_rng(3); X = np.arange(W)
    j = blur(rng.normal(0, 1, (h, 1, 3)).astype(np.float32), 1.5)[:, 0, 0]; j = j / j.std()
    sharp = blur(m, .5 * s); m = np.stack([np.roll(row, int(round(d * s * (.3 + 1.6 * i / h))), axis=0) for i, (row, d) in enumerate(zip(m, j))]); m = blur(m, 1.6 * s)
    fall = np.exp(-np.arange(h) / (h * .55))[:, None, None] * .3
    if WET is not None:  # standing water mirrors him whole, wet asphalt only as a smear
        q = np.zeros((h, W, 1), np.float32); g = WET[y + foot:y + foot + h, x:x + W]; q[:g.shape[0], :, 0] = np.clip((g - .35) / .5, 0, 1)
        m = sharp * q * .92 + m * fall * (1 - q); fall = np.ones_like(fall)
    y0 = y + foot; H, Q = c.shape[:2]
    e = min(H - y0, h); c[y0:y0 + e, x:x + W] = c[y0:y0 + e, x:x + W] * (1 - m[:e, :, 3:4] * fall[:e]) + m[:e, :, :3] * fall[:e] * .8
    yy, xx = np.mgrid[0:h, 0:W]; row = a[foot - int(9 * s):foot + int(3 * s), :, 0].max(0); sh = np.zeros((h, W, 3), np.float32); sh[foot - int(2 * s):foot + int(2 * s)] = row[None, :, None]
    sh = blur(sh, 3. * s) * 1.5; ys = y; c[ys:ys + h, x:x + W] *= 1 - np.clip(sh[:H - ys], 0, 1) * .62
    c[y:y + h, x:x + W] = c[y:y + h, x:x + W] * (1 - a) + rgb
    return c
if __name__ == '__main__':
    a = load(A[0])[..., :3].copy(); s = a.shape[0] / 670
    import os
    q = A[0].replace('plate', 'wet')
    if os.path.exists(q) and q != A[0]: WET = load(q)[..., 0]
    for k, q in enumerate(A[3:]):
        n, x = q.split('@'); over(a, load(n), int((float(x) - 400) * s), int((640 - 230) * s), s)
    H = a.shape[0] * 900 / 670
    save(develop(a, float(A[2]), H), A[1]); print('LUM', a[..., :3].mean(), np.percentile(a[..., :3], [5, 50, 95, 99]))
