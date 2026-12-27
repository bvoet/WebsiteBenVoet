"""Train, its glow and the crow for the page. blender -b -P trainpack.py -- train|crow|glow, then python pack2.py <repo>
Light is kept as the cube root of itself over 16, like the light images; alpha apart."""
import sys, numpy as np, OpenImageIO as oiio
from pathlib import Path
O = Path(__file__).resolve().parent / 'out'; P = O / 'png'; W = sys.argv[sys.argv.index('--') + 1:]
enc = lambda c: (np.clip(c, 0, 16) / 16) ** (1 / 3)
rd = lambda f: oiio.ImageBuf(str(f)).get_pixels(oiio.FLOAT)
def save(a, n): b = oiio.ImageBuf(np.ascontiguousarray((a.clip(0, 1) * 255 + .5).astype(np.uint8))); b.specmod().attribute('oiio:UnassociatedAlpha', 1); b.write(str(P / n))   # or it divides by the alpha itself
def half(a): h, w = a.shape[0] // 2 * 2, a.shape[1] // 2 * 2; a = a[:h, :w]; return (a[::2, ::2] + a[1::2, ::2] + a[::2, 1::2] + a[1::2, 1::2]) / 4
def up(a, h, w): return a[np.minimum(np.arange(h) // 2, a.shape[0] - 1)][:, np.minimum(np.arange(w) // 2, a.shape[1] - 1)]
def fill(p):   # a colour for every pixel that has little of its own, from what stands next to it
    al = p[..., 3:4]; k = np.clip((al - .35) / .3, 0, 1); q = np.concatenate([p[..., :3] * k, al * k], -1)
    def go(q): h, w = q.shape[:2]; return q if min(h, w) < 4 else (lambda b: q + b * np.clip(1 - q[..., 3:4], 0, 1))(up(go(half(q)), h, w))
    r = go(q); return r[..., :3] / np.maximum(r[..., 3:4], 1e-6)
def straight(a):
    al = a[..., 3:4].clip(0, 1); a = np.concatenate([np.clip(a[..., :3], 0, al * 16), al], -1); return np.concatenate([enc(fill(a)), np.where(al < .015, 0, al)], -1)
if 'train' in W:   # two columns: cab, a, b, each sky lamp near far; the cab's tail last. Row 0 right after left
    N = [f'{k}-{l}' for k in ('cab', 'a', 'b') for l in ('sky', 'lamp', 'near', 'far')] + ['cab-tail']; T = [rd(O / 'tr' / f'{n}.exr') for n in N]; h, w = T[0].shape[:2]; S = np.zeros((h * 7, w * 2, 4), np.float32)
    for i, t in enumerate(T): S[i // 2 * h:i // 2 * h + h, i % 2 * w:i % 2 * w + w] = straight(t)
    save(S, 'train2.png'); print('SHOT', S.shape)
if 'crow' in W:
    N = [f'{k}-{i:02}' for k, n in (('land', 54), ('off', 18), ('fly', 12), ('look', 5), ('down', 5), ('back', 5), ('caw', 12), ('turn', 8)) for i in range(n)]; S = np.zeros((2048, 4096, 4), np.float32)
    for i, n in enumerate(N): S[i // 16 * 256:i // 16 * 256 + 256, i % 16 * 256:i % 16 * 256 + 256] = straight(np.load(O / 'crow' / f'{n}.npy').astype(np.float32))
    save(S, 'crow2.png'); print('SHOT', len(N))
if 'glow' in W: save(enc(np.maximum(rd(O / 'trainglow.exr')[..., :3], 0)), 'glow.png'); print('SHOT glow')
