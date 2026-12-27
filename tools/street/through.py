"""One movement from the street to the tool: how fast the camera goes where the walk (walk.py) hands over to the turn (stage.py, aisle.py), just inside the door.
Both films stop at nothing there: metres and degrees a second for x, z, height, yaw to the left. js/through.js has the same."""
import numpy as np
FPS = 30; TA, TB = 1.5, 1.2; NA, NB = 46, 37   # the walk and the turn: seconds, frames
V = {'tuner': (-2.6, .24, -.3, 98), 'lab': (-1.6, 1.6, .45, -9), 'songbook': (-.4, 2., .14, -50), 'collection': (1., 1.7, -.2, 90),
     'concerts': (.1, 3.2, 0., 87), 'kana': (.1, 2.25, 0., 47), 'tone': (.9, .8, -1.4, 9), 'fretboard': (2.35, .1, .24, 27)}
of = lambda shop: V[shop.split('-')[0]]
OUT = 1.3   # the way out is played that much faster
def spline(t, y, x, end=0., start=0.):   # a cubic through the points; how fast it goes at both ends, per unit of x
    n = len(t); h = np.diff(t); M = np.zeros((n, n)); d = np.zeros(n); M[0, 0] = M[-1, -1] = 1; d[0], d[-1] = start, end
    for i in range(1, n - 1): M[i, i - 1], M[i, i], M[i, i + 1] = 1 / h[i - 1], 2 / h[i - 1] + 2 / h[i], 1 / h[i]; d[i] = 3 * ((y[i] - y[i - 1]) / h[i - 1] ** 2 + (y[i + 1] - y[i]) / h[i] ** 2)
    m = np.linalg.solve(M, d); i = min(np.searchsorted(t, x, side='right') - 1, n - 2); i = max(i, 0); u = (x - t[i]) / h[i]
    if x < t[0]: return y[0] + start * (x - t[0])
    if x > t[-1]: return y[-1] + end * (x - t[-1])
    return y[i] * (2 * u ** 3 - 3 * u ** 2 + 1) + m[i] * h[i] * (u ** 3 - 2 * u ** 2 + u) + y[i + 1] * (3 * u ** 2 - 2 * u ** 3) + m[i + 1] * h[i] * (u ** 3 - u ** 2)
pace = lambda u: u * u * u * (u * (6 * u - 15) + 10)
glide = lambda u: u if u < 0 else u - 6 * u ** 3 + 8 * u ** 4 - 3 * u ** 5   # what is left of the speed it came in with
def turn(a, b, u, shop):   # the turn's camera: two dicts with x, z, h, yaw and more, u from 0 to 1
    s = pace(max(0, u)); q = {n: a[n] + (b[n] - a[n]) * s for n in a}
    for n, v in zip(('x', 'z', 'h', 'yaw'), of(shop)): q[n] += v * TB * glide(u)
    return q
