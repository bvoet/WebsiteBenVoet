"""What people carry."""
from things import *
hidem = paint('hide', (46, 30, 22), .42, 0, .3, streak=False, bs=60.); red2 = paint('red2', (110, 26, 30), .35, 0, .2, streak=False)
def brolly(col, rad=.5):
    """An umbrella, its hand at the origin, the shaft going up: eight ribs, the cloth drawn tight between them."""
    m = cloth(f'brolly{col}', col, .4); n, k = 8, 12; H_ = .82; v = []; f = []
    for j in range(k + 1):
        t = j / k
        for i in range(n * 6):
            a = 2 * math.pi * i / (n * 6); u = abs((i % 6) / 6 - .5) * 2; rr = rad * math.sin(t * 1.25) / math.sin(1.25) * (1 - .06 * (1 - u * u) * t); y = H_ - .25 * (1 - math.cos(t * 1.25)) / (1 - math.cos(1.25)) + .03 * (1 - u * u) * t; v.append((rr * math.cos(a), y, rr * math.sin(a)))
    N_ = n * 6; f = [(j * N_ + i, j * N_ + (i + 1) % N_, (j + 1) * N_ + (i + 1) % N_, (j + 1) * N_ + i) for j in range(k) for i in range(N_)]; put(m, v, f)
    cyl(chrome, (0, -.05, 0), (0, H_ + .05, 0), .005, 8); tube(blackm, [(0, .06, 0), (0, -.1, 0), (.015, -.13, 0), (.04, -.13, 0), (.055, -.1, 0)], .011, 8)
    for i in range(n): a = 2 * math.pi * i / n; tube(chrome, [(rad * math.sin(t * 1.25) / math.sin(1.25) * math.cos(a), H_ - .004 - .25 * (1 - math.cos(t * 1.25)) / (1 - math.cos(1.25)), rad * math.sin(t * 1.25) / math.sin(1.25) * math.sin(a)) for t in (0, .25, .5, .75, 1)], .0025, 5); cyl(chrome, (0, .42, 0), (rad * .5 * math.cos(a), H_ - .065, rad * .5 * math.sin(a)), .002, 5)
def case(): box(hidem, -.2, -.41, -.04, .2, -.12, .04); tube(hidem, [(-.06, -.12, 0), (-.055, -.06, 0), (.055, -.06, 0), (.06, -.12, 0)], .009, 8); [box(alu, a - .015, -.17, -.046, a + .015, -.145, -.03) for a in (-.11, .11)]
def bag(): box(red2, -.14, -.52, -.05, .14, -.28, .05); tube(red2, [(-.08, -.28, 0), (-.05, -.03, 0), (.05, -.03, 0), (.08, -.28, 0)], .007, 8)
def carrier(): box(white, -.16, -.5, -.06, .16, -.14, .06); tube(white, [(-.06, -.14, 0), (-.03, -.02, 0), (.03, -.02, 0), (.06, -.14, 0)], .004, 6)

def broom():
    """A bamboo broom: the handle up from the origin, the twigs tied on below it."""
    r_ = random.Random(3); tw = paint('twigs', (120, 92, 54), .9, 0, .4, streak=False); cyl(ply, (0, .3, 0), (0, 1.55, 0), .013, 10)
    for i in range(90): a, q = r_.uniform(0, 2 * math.pi), r_.random() ** .5; tube(tw, [(math.cos(a) * .018 * q, .42, math.sin(a) * .018 * q), (math.cos(a) * .05 * q, .2, math.sin(a) * .035 * q), (math.cos(a) * .15 * q, r_.uniform(0, .03), math.sin(a) * .07 * q)], .0028, 4)
    for y in (.33, .38): ring(blackm, 0, y, 0, .024, .004, 16, 'y')
