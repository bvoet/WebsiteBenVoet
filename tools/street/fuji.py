"""Mount Fuji from a long way off: a real cone (3.4 km of it above the 1000 m line, 32 degrees at the top, flattening
out), worn down by some hundred thousand drops of water, then snow, last light and haze. Writes art/fuji.png."""
import numpy as np, time
import OpenImageIO as oiio
def put(a, p): oiio.ImageBuf(np.ascontiguousarray((np.clip(a, 0, 1) * 255 + .5).astype(np.uint8))).write(p)
def gaussian_filter(a, s):
    k = np.arange(-int(3 * s + 1), int(3 * s + 1) + 1); g = np.exp(-k ** 2 / (2 * s * s)); g /= g.sum(); r = len(k) // 2
    for ax in (0, 1): p = np.pad(a, [(r, r) if i == ax else (0, 0) for i in (0, 1)], mode='edge'); a = sum(w * np.take(p, np.arange(i, i + a.shape[ax]), ax) for i, w in enumerate(g))
    return a
def zoom(q, f, order=3):  # cubic B-spline, so the noise has no facets
    n = round(q.shape[0] * f); m = q.shape[0]
    for ax in (0, 1):
        t = np.linspace(1, m - 2.001, n); i = t.astype(int); u = t - i; W = ((1 - u) ** 3 / 6, (3 * u ** 3 - 6 * u ** 2 + 4) / 6, (-3 * u ** 3 + 3 * u ** 2 + 3 * u + 1) / 6, u ** 3 / 6)
        q = sum(np.take(q, np.clip(i + d, 0, m - 1), ax) * (w[:, None] if ax == 0 else w[None]) for d, w in zip((-1, 0, 1, 2), W))
    return q
def map_coordinates(q, C, order=1):
    y, x = C; j = np.clip(y.astype(int), 0, q.shape[0] - 2); i = np.clip(x.astype(int), 0, q.shape[1] - 2); fy = y - j; fx = x - i
    return q[j, i] * (1 - fx) * (1 - fy) + q[j, i + 1] * fx * (1 - fy) + q[j + 1, i] * (1 - fx) * fy + q[j + 1, i + 1] * fx * fy
from pathlib import Path
D_ = Path(__file__).resolve().parent; rs = np.random.default_rng(3); N = 1400; L = 14.0; dx = L / N; ax = (np.arange(N) - N / 2) * dx; X, Y = np.meshgrid(ax, ax)   # km; Y < 0 is towards us
def fbm(n, base, oct_, g=.5):
    o = np.zeros((n, n)); a = 1.
    for k in range(oct_):
        c = min(n, base * 2 ** k); q = rs.standard_normal((c + 3, c + 3)); o += a * zoom(q, (n + 1) / (c + 3))[:n, :n] if c < n else a * q[:n, :n]; a *= g
    return o / o.std()
r = np.hypot(X, Y); th = np.arctan2(Y, X)
def prof(r):  # height over the 1000 m line in km: straight and steep above, ever gentler below
    q = np.maximum(r - .33, 0); return 2.76 * (.62 * np.exp(-q / 2.55) + .38 * np.exp(-q / 5.2))
h = prof(r + .05 * fbm(N, 5, 4)); rim = .33 + .04 * np.sin(2 * th + 1) + .03 * np.sin(5 * th)
h = np.where(r < rim, h - .22 * (1 - (r / rim) ** 2) ** .7, h); h += .02 * np.exp(-((r - rim) / .08) ** 2) * (.45 + .55 * np.sin(3 * th + .6) + .35 * np.sin(8 * th)); h += .012 * fbm(N, 24, 6, .55) * np.clip(r / 1.5, .3, 1)
# Hoei, the side crater, low on the right
hx, hy = 2.35, -1.5; d = np.hypot(X - hx, Y - hy); h += .13 * np.exp(-((d - .42) / .2) ** 2) - .2 * np.exp(-(d / .33) ** 2)
t = time.time(); H = h.copy(); C_ = D_ / 'fuji.npy'
if C_.exists(): H = np.load(C_)
for b in range(0 if C_.exists() else 24):
    n = 9000; a = rs.uniform(0, 2 * np.pi, n); q = rs.uniform(.3, 5.2, n) ** 1.; px = (q * np.cos(a) / dx + N / 2); py = (q * np.sin(a) / dx + N / 2); vx = np.zeros(n); vy = np.zeros(n); sed = np.zeros(n); w = np.ones(n); S = gaussian_filter(H, .7)
    for k in range(150):
        ix = np.clip(px.astype(int), 1, N - 3); iy = np.clip(py.astype(int), 1, N - 3); fx = px - ix; fy = py - iy
        a00, a10, a01, a11 = H[iy, ix], H[iy, ix + 1], H[iy + 1, ix], H[iy + 1, ix + 1]; gx = (a10 - a00) * (1 - fy) + (a11 - a01) * fy; gy = (a01 - a00) * (1 - fx) + (a11 - a10) * fx; h0 = a00 * (1 - fx) * (1 - fy) + a10 * fx * (1 - fy) + a01 * (1 - fx) * fy + a11 * fx * fy
        vx = vx * .35 - gx * .65; vy = vy * .35 - gy * .65; m = np.hypot(vx, vy) + 1e-9; ux, uy = vx / m, vy / m; px = np.clip(px + ux, 1, N - 3); py = np.clip(py + uy, 1, N - 3)
        jx = px.astype(int); jy = py.astype(int); gx2 = px - jx; gy2 = py - jy; h1 = H[jy, jx] * (1 - gx2) * (1 - gy2) + H[jy, jx + 1] * gx2 * (1 - gy2) + H[jy + 1, jx] * (1 - gx2) * gy2 + H[jy + 1, jx + 1] * gx2 * gy2
        dh = h0 - h1; cap = np.maximum(dh, 0) * w * 2.6; e = np.where(dh < 0, -np.minimum(sed, -dh), np.where(sed > cap, -(sed - cap) * .06, np.minimum((cap - sed) * .22, dh * .5))); sed += e; w *= .992
        for ox, oy, k_ in ((0, 0, (1 - fx) * (1 - fy)), (1, 0, fx * (1 - fy)), (0, 1, (1 - fx) * fy), (1, 1, fx * fy)): np.add.at(H, (iy + oy, ix + ox), -e * k_)
    H = H * .9 + gaussian_filter(H, .8) * .1
np.save(C_, H); print('eroded', round(time.time() - t, 1), float(np.abs(H - h).max()))
# seen from the south, level, from so far that nothing gets smaller: for every point of the picture, the first ground in the way
WP, HP = 1900, 470; K = 13.4 / WP * 1.   # km per pixel
wx = (np.arange(WP) - WP / 2) * K; top = H.max() + .06; wz = top - np.arange(HP) * K / 1.12   # stood up a little: the eye does that too
front = H[: N // 2 + 120]; cols = np.clip(wx / dx + N / 2, 0, N - 1.001); c0 = cols.astype(int); cf = cols - c0; F = front[:, c0] * (1 - cf) + front[:, c0 + 1] * cf   # y by px
M = np.maximum.accumulate(F, 0); hit = np.zeros((HP, WP), np.float32); ok = np.zeros((HP, WP), bool)
for i in range(WP): j = np.searchsorted(M[:, i], wz); ok[:, i] = j < len(M); j = np.clip(j, 1, len(M) - 1); a, b = M[j - 1, i], M[j, i]; hit[:, i] = j - 1 + np.clip((wz - a) / np.maximum(b - a, 1e-6), 0, 1)
Hs = gaussian_filter(H, .6); gy, gx = np.gradient(Hs, dx); big = gaussian_filter(H, 7.); hol = (Hs - big); C = [hit, np.broadcast_to(cols, hit.shape)]; s = lambda q: map_coordinates(q, C, order=1)
nx, ny = -s(gx), -s(gy); nz = 1 / np.sqrt(1 + nx ** 2 + ny ** 2); nx *= nz; ny *= nz; ho = np.clip(s(hol), -.03, .03); rd = np.hypot((cols - N / 2)[None] * dx, (hit - N / 2) * dx); ho = ho * np.clip((rd - .42) / .3, 0, 1); no = s(fbm(N, 60, 5, .6)); no2 = s(fbm(N, 9, 4)); z = np.broadcast_to(wz[:, None], hit.shape)
TH = np.arctan2((hit - N / 2) * dx, (cols - N / 2)[None] * dx) + .03 * no2; Q1 = fbm(700, 6, 7, .62); Q2 = fbm(700, 60, 5, .7)
rib = map_coordinates(Q1, [np.clip(rd * 40 + 5, 0, 690), (np.abs(TH) * 215) % 690]) * .6 + map_coordinates(Q2, [np.clip(rd * 22 + 5, 0, 690), (np.abs(TH) * 215) % 690]) * .6   # ribs of lava running down, thin across and long down
line = 1.35 + .2 * no2; snow = 1 / (1 + np.exp(-((z - line) * 5. - ho * 60 - rib * 1.5 + no * .9)))   # winter: white to a third of the way down, in tongues along the gullies
snow *= 1 - .55 / (1 + np.exp(-(rib * 1.6 + ho * 120 + no * 1.2 - 2.6)))
l = np.array([-.8, .1, .5]); l /= np.linalg.norm(l); key = np.clip(nx * l[0] + ny * l[1] + nz * l[2], 0, 1); occ = np.clip(1 + ho * 14, .6, 1.2)   # the sun is down behind it: skylight, a shade more from the left where the west still glows
c = lambda *q: np.array(q)[None, None]
S_ = lambda q: q[..., None]
snowc = c(.20, .235, .42) * S_(occ ** 1.5 * (.55 + .45 * nz)) + c(.44, .30, .33) * S_(key); rock = c(.035, .045, .10) * S_(occ) + c(.02, .02, .035) * S_(key)
col = snowc * S_(snow) + rock * S_(1 - snow); u = np.clip((z - .35) / (top - .35), 0, 1); hz = .92 - .74 * u ** .62; col = col * S_(1 - hz) + c(.115, .125, .30) * S_(hz); col = col * S_(1 + 1.1 * snow * np.clip(u * 1.6, 0, 1))   # sixty miles of air
al = gaussian_filter(ok.astype(np.float32), .8) * np.clip((z - .42) / .75, 0, 1) ** .8; out = np.concatenate([np.clip(col, 0, 1) ** (1 / 2.2), al[..., None]], -1); put(out, str(D_ / 'art/fuji.png')); bg = c(.13, .15, .42) ** (1 / 2.2); put(out[..., :3] * out[..., 3:] + bg * (1 - out[..., 3:]), str(D_ / 'out/fuji.png'))
