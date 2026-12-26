"""A Tokyo side street at blue hour, after rain, around 1984. Metres; x right, y up, z away.
Two shops down each side, four facing you, a lantern alley between them. Writes scene.txt."""
import math
import random
import sys
from pathlib import Path

import figure as F
import textures as T

OUT = Path(sys.argv[1])
(OUT / 'tex').mkdir(parents=True, exist_ok=True)
lines, mats, texs = [], {}, {}
prims = []
CLUTTER = [0]  # above 0: left out of the close looks at each shop
R = random.Random(11)

W, H, FOC, HOR, EYE = 1600, 900, 988.0, .705, 2.1
FRONT, SIDE = 14.0, 6.6


def tex(im, key=None):
    k = len(texs)
    im = im.convert('RGBA')
    f = OUT / 'tex' / f'{k}.raw'
    f.write_bytes(im.tobytes())
    texs[k] = f'tex {im.width} {im.height} {f.as_posix()}'
    return k


def mat(col=(.5, .5, .5), type=0, rough=.3, emis=0, group=0, tex=-1, noise=0, ns=1):
    k = (type, *[round(c, 4) for c in col], rough, emis, group, tex, noise, ns)
    if k not in mats:
        mats[k] = len(mats)
    return mats[k]


def rgb(r, g, b):
    return tuple((c / 255) ** 2.2 for c in (r, g, b))


def quad(m, o, u, v):
    prims.append((CLUTTER[0], 'q %d ' % m + ' '.join('%.4f' % c for c in (*o, *u, *v))))


def cone(m, a, ra, b, rb):
    prims.append((CLUTTER[0], 'c %d ' % m + ' '.join('%.4f' % c for c in (*a, ra, *b, rb))))


def put(line):
    prims.append((CLUTTER[0], line))


def clutter(f):
    def g(*a, **k):
        CLUTTER[0] += 1
        try:
            return f(*a, **k)
        finally:
            CLUTTER[0] -= 1
    return g


class Fr:
    """A frontage: a runs left to right as you face it, d into the building, y up."""
    def __init__(s, o, a, d):
        s.o, s.a, s.d = o, a, d

    def p(s, a, y, d):
        return (s.o[0] + s.a[0] * a + s.d[0] * d, y, s.o[1] + s.a[1] * a + s.d[1] * d)

    def v(s, a, y, d):
        return (s.a[0] * a + s.d[0] * d, y, s.a[1] * a + s.d[1] * d)

    def face(s, m, a, y, d, w, h):  # facing the street
        quad(m, s.p(a, y, d), s.v(w, 0, 0), s.v(0, h, 0))

    def left(s, m, a, y, d0, d1, h):  # facing the frontage's left
        quad(m, s.p(a, y, d1), s.v(0, 0, d0 - d1), (0, h, 0))

    def right(s, m, a, y, d0, d1, h):
        quad(m, s.p(a, y, d0), s.v(0, 0, d1 - d0), (0, h, 0))

    def up(s, m, a, y, d, w, dd):
        quad(m, s.p(a, y, d), s.v(w, 0, 0), s.v(0, 0, dd))

    def down(s, m, a, y, d, w, dd):
        quad(m, s.p(a, y, d + dd), s.v(w, 0, 0), s.v(0, 0, -dd))

    def box(s, m, a0, y0, d0, a1, y1, d1, skip=''):
        if 'f' not in skip: s.face(m, a0, y0, d0, a1 - a0, y1 - y0)
        if 'b' not in skip: quad(m, s.p(a1, y0, d1), s.v(a0 - a1, 0, 0), (0, y1 - y0, 0))
        if 'l' not in skip: s.left(m, a0, y0, d0, d1, y1 - y0)
        if 'r' not in skip: s.right(m, a1, y0, d0, d1, y1 - y0)
        if 'u' not in skip: s.up(m, a0, y1, d0, a1 - a0, d1 - d0)
        if 'd' not in skip: s.down(m, a0, y0, d0, a1 - a0, d1 - d0)

    def c(s, m, a, ra, b, rb):
        cone(m, s.p(*a), ra, s.p(*b), rb)


STREET = Fr((0, 0), (1, 0), (0, 1))
steel = mat(rgb(120, 122, 126), 2, .35, noise=.25, ns=3)
alu = mat(rgb(196, 198, 200), 1, .28)
dark = mat(rgb(30, 28, 32), 2, .4)
black = mat(rgb(14, 13, 15), 0)
glass = mat((1, 1, 1), 3)
wood = mat(rgb(110, 66, 38), 2, .45, noise=.3, ns=5)
white = mat(rgb(226, 222, 210), 0, noise=.12, ns=2)
concrete = mat(rgb(128, 124, 120), 0, noise=.5, ns=1.1)
concrete2 = mat(rgb(92, 90, 92), 0, noise=.5, ns=1.3)
rust = mat(rgb(120, 78, 56), 0, noise=.6, ns=3)
rubber = mat(rgb(22, 21, 24), 0)
wire = mat(rgb(12, 12, 15), 0)
interior_floor = mat(rgb(150, 122, 92), 2, .3, noise=.2, ns=3)
cream = mat(rgb(222, 206, 176), 0, noise=.1, ns=2)


def lightbox(fr, im, a, y, d, w, h, depth, group, power, both=False, side=None):
    """A sign with tubes inside, facing the street."""
    fr.box(side or dark, a - .025, y - .025, d + .012, a + w + .025, y + h + .025, d + depth)
    fr.face(mat((1, 1, 1), emis=power, group=group, tex=tex(im)), a, y, d, w, h)


def blade(fr, im, a, y, out, w, h, group, power, thick=.16, toward=1):
    """A sign on brackets, square to the wall, so it reads from along the street.
    toward: 1 when the viewer stands on the frontage's left, -1 on its right."""
    m = mat((1, 1, 1), emis=power, group=group, tex=tex(im))
    d0, d1 = -out - w, -out
    fr.box(dark, a, y - .03, d0 - .03, a + thick, y + h + .03, d1 + .03)
    if toward > 0:  # seen from the left: the wall side of the sign is on the viewer's ...
        quad(m, fr.p(a - .004, y, d1), fr.v(0, 0, d0 - d1), (0, h, 0)) if False else fr.left(m, a - .006, y, d0, d1, h)
        fr.right(m, a + thick + .006, y, d0, d1, h)
    else:
        fr.right(m, a + thick + .006, y, d0, d1, h)
        fr.left(m, a - .006, y, d0, d1, h)
    for yy in (y + .2, y + h - .2):
        fr.c(steel, (a + thick / 2, yy, d1), .018, (a + thick / 2, yy, .05), .018)


def ac(fr, a, y):
    fr.box(mat(rgb(206, 202, 190), 2, .4, noise=.25, ns=4), a, y, -.36, a + .78, y + .56, -.04)
    fr.c(mat(rgb(58, 58, 60)), (a + .3, y + .28, -.33), .2, (a + .3, y + .28, -.3), .2)
    for k in range(5):
        fr.box(steel, a + .1, y + .12 + k * .08, -.375, a + .5, y + .13 + k * .08, -.365)
    fr.c(white, (a + .74, y + .1, -.1), .025, (a + .76, y - 1.3, -.06), .025)
    for q in (.1, .66):
        fr.box(steel, a + q, y - .06, -.38, a + q + .04, y, .0)


def window(fr, a, y, w, h, group=9, power=.8, lit=None, balcony=False):
    seed = R.randrange(9999)
    on = (R.random() < .55) if lit is None else lit
    fr.box(alu if R.random() < .5 else dark, a - .05, y - .05, -.05, a + w + .05, y + h + .05, .0, 'b')
    if on:
        im = T.curtain(w, h, R.choice(['warm', 'warm', 'warm', 'cool', 'green', 'pink']), seed)
        fr.face(mat((1, 1, 1), emis=power * R.uniform(.5, 1.1), group=group, tex=tex(im)), a, y, -.055, w, h)
    else:
        fr.face(mat(rgb(16, 20, 30), 2, .06), a, y, -.055, w, h)
    fr.box(alu, a + w / 2 - .02, y, -.075, a + w / 2 + .02, y + h, -.05)
    if balcony:
        for k in range(int((w + .3) / .1)):
            fr.c(steel, (a - .15 + k * .1, y - .1, -.4), .008, (a - .15 + k * .1, y + .38, -.4), .008)
        fr.c(steel, (a - .15, y + .38, -.4), .018, (a + w + .15, y + .38, -.4), .018)
        fr.box(concrete, a - .2, y - .16, -.45, a + w + .2, y - .1, 0)
        if R.random() < .6:
            for k in range(3):  # washing
                fr.box(mat(rgb(*R.choice([(230, 228, 220), (90, 130, 180), (200, 90, 80), (230, 200, 120)]))), a + k * w / 3 + .05, y + .5, -.42, a + k * w / 3 + w / 4, y + .5 + R.uniform(.35, .6), -.41)
            fr.c(alu, (a - .1, y + 1.05, -.415), .012, (a + w + .1, y + 1.05, -.415), .012)


def pipes(fr, a, y0, y1, n=2):
    for k in range(n):
        fr.c(R.choice([steel, rust, white]), (a + k * .1, y0, -.06), .032, (a + k * .1, y1, -.06), .032)
    fr.box(steel, a - .05, y0 + 1.2, -.18, a + .22, y0 + 1.6, -.02)


@clutter
def person(fr, a, d, y=0, coat=(40, 60, 110), legs=(34, 34, 42), hair=(18, 14, 14), turn=0, h=1.68, pose='hang', **look):
    """Somebody standing on a frontage, facing the street until turned."""
    s, c, q = h / 1.7, math.cos(turn), math.sin(turn)
    at_ = lambda x, z: (-x * q - z * c, -x * c + z * q)  # they look along -d

    def T(x, yy, z):
        u, v = at_(x, z)
        return fr.p(a + u * s, y + yy * s, d + v * s)

    def D(n):
        u, v = at_(n[0], n[2])
        return fr.v(u, n[1], v)
    F.body(put, lambda col, n: mat(rgb(*col), 0, noise=n, ns=14), T, D, dict(top=coat, legs=legs, hair=hair, **look), F.standing(pose, look.get('side', 1)), s)


def shopfront(fr, w, hh, depth, g, col, power, back, side_l=None, side_r=None, floor=None, stall=.0, door=None, panes=3, ceil=None):
    """The open box of a shop with light in it, behind glass."""
    floor = floor or interior_floor
    fr.up(floor, .1, .06, .02, w - .2, depth)
    fr.down(ceil or white, .1, hh, .02, w - .2, depth)
    fr.face(mat((1, 1, 1), tex=tex(back)), .1, .06, depth, w - .2, hh - .06)
    m = lambda im: mat((1, 1, 1), tex=tex(im)) if im is not None else cream
    fr.right(m(side_l), .1, .06, .02, depth, hh - .06)
    fr.left(m(side_r), w - .1, .06, .02, depth, hh - .06)
    n = max(2, round((w - .4) / .9))
    for k in range(n):  # tubes across the ceiling
        a = .2 + (w - .4) * (k + .5) / n
        for d in (depth * .25, depth * .68):
            fr.down(mat(col, emis=power * 1.9, group=g), a - .32, hh - .03, d, .64, .2)
    fr.box(dark, .1, hh + .02, -.01, w - .1, 2.8, .2)
    if stall:
        fr.box(wood, .12, 0, 0, w - .12, stall, .1)
    for k in range(panes + 1):
        a = .12 + (w - .24) * k / panes
        fr.box(alu, a - .022, stall, -.01, a + .022, hh, .05)
    fr.box(alu, .1, hh - .05, -.012, w - .1, hh + .02, .05)
    for k in range(panes):
        if k == door:
            continue
        a = .12 + (w - .24) * k / panes
        fr.face(glass, a + .02, stall + .02, .02, (w - .24) / panes - .04, hh - stall - .06)


def body(fr, w, y0, y1, d1, m, facade=None):
    """Walls round and above the shop."""
    if facade is not None:
        fr.face(mat((1, 1, 1), 2, .5, tex=tex(facade), noise=.35, ns=1.2), 0, y0, 0, w, y1 - y0)
    else:
        fr.face(m, 0, y0, 0, w, y1 - y0)
    fr.left(m, 0, 0, 0, d1, y1); fr.right(m, w, 0, 0, d1, y1)
    fr.up(m, 0, y1, 0, w, d1)
    fr.down(m, 0, y0, 0, w, .3)
    for a in (0, w - .12):
        fr.box(m, a, 0, -.01, a + .12, y0, .3)
    fr.box(concrete2, -.03, y1, -.06, w + .03, y1 + .16, .1)


def kawara(fr, a0, a1, y, out=.75, rise=.42, back=.2):
    """A glazed tile roof running down towards the street."""
    m, ms = mat(rgb(70, 78, 98), 2, .22, noise=.25, ns=4), mat(rgb(96, 104, 126), 2, .18)
    o = fr.p(a0, y, -out)
    quad(m, o, fr.v(a1 - a0, 0, 0), fr.v(0, rise, out + back))
    n = int((a1 - a0) / .2)
    for k in range(n + 1):
        a = a0 + (a1 - a0) * k / n
        fr.c(m, (a, y + .02, -out), .045, (a, y + rise + .02, back), .045)
        fr.c(ms, (a, y + .02, -out - .02), .055, (a, y + .02, -out + .01), .055)
    for r in range(1, 5):
        f = r / 5
        fr.c(m, (a0, y + rise * f + .012, -out + (out + back) * f), .014, (a1, y + rise * f + .012, -out + (out + back) * f), .014)
    fr.box(wood, a0 + .03, y - .1, -out + .06, a1 - .03, y - .02, .02)
    fr.c(m, (a0 - .04, y + rise + .06, back), .09, (a1 + .04, y + rise + .06, back), .09)


def awning(fr, a0, a1, y, c1, c2, out=.95, drop=.38, n=14):
    for k in range(n):
        a = a0 + (a1 - a0) * k / n
        w = (a1 - a0) / n
        m = mat(rgb(*(c1 if k % 2 else c2)), noise=.12, ns=3)
        quad(m, fr.p(a, y - drop, -out), fr.v(w, 0, 0), fr.v(0, drop, out))
        quad(m, fr.p(a + w, y - drop - .003, -out), fr.v(-w, 0, 0), fr.v(0, drop, out))
        fr.face(m, a, y - drop - .16, -out, w, .16)
        quad(m, fr.p(a + w, y - drop - .16, -out + .004), fr.v(-w, 0, 0), (0, .16, 0))


def lantern(fr, a, y, d, r=.16, h=.42, col=(255, 50, 26), g=9, power=2.0, text=None):
    m = mat(rgb(*col), emis=power, group=g)
    n = 6
    for k in range(n):
        f0, f1 = k / n, (k + 1) / n
        q = lambda f: r * (.62 + .38 * math.sin(math.pi * (.12 + .76 * f)))
        fr.c(m, (a, y + h * f0, d), q(f0) * .97, (a, y + h * f1, d), q(f1) * .97)
    for yy in (y - r * .5, y + h + r * .5):
        fr.c(black, (a, yy - .02, d), r * .55, (a, yy + .02, d), r * .55)
    # what lights its surroundings
    s = r * 1.15
    e = mat(rgb(*col), emis=power * 1.6, group=g)
    if text:
        im = T.Image.new('RGBA', (120, 220), (0, 0, 0, 0))
        T.fit_text(im, text, (14, 6, 106, 214), (20, 10, 10), vertical=True, heavy=7)
        fr.face(mat((1, 1, 1), tex=tex(im)), a - r * .7, y + .03, d - r * 1.06, r * 1.4, h - .06)


@clutter
def bike(fr, a, d, col, lean=.0, turn=0.0, spin=0.0):
    m, k = mat(rgb(*col), 2, .2), alu
    c, s = math.cos(turn), math.sin(turn)
    P = lambda x, y, z=0: (a + x * c - (z + y * lean) * s, y, d + x * s + (z + y * lean) * c)
    for wx in (0, 1.05):
        n = 36
        for i in range(n):
            t0, t1 = 2 * math.pi * i / n, 2 * math.pi * (i + 1) / n
            fr.c(rubber, P(wx + .32 * math.cos(t0), .34 + .32 * math.sin(t0)), .019, P(wx + .32 * math.cos(t1), .34 + .32 * math.sin(t1)), .019)
        for i in range(7):
            t = math.pi * i / 7 + spin
            fr.c(k, P(wx + .3 * math.cos(t), .34 + .3 * math.sin(t)), .0035, P(wx - .3 * math.cos(t), .34 - .3 * math.sin(t)), .0035)
    A, B, C, D, E = (0, .34), (.4, .3), (.28, .82), (.86, .86), (1.05, .34)
    for p, q in ((A, B), (A, C), (C, B), (C, D), (B, D), (D, E)):
        fr.c(m, P(*p), .017, P(*q), .017)
    fr.c(black, P(.2, .92), .05, P(.38, .93), .03)
    fr.c(k, P(.28, .82), .013, P(.27, .92), .013)
    for z in (-.25, .25):
        fr.c(k, P(.86, .86), .012, P(.84, 1.0, z * .6), .012); fr.c(black, P(.84, 1.0, z * .6), .018, P(.74, 1.0, z), .018)
    for i in range(6):  # the basket
        x = 1.0 + .3 * i / 5
        fr.c(k, P(x, .74, -.15), .006, P(x, .98, -.18), .006); fr.c(k, P(x, .74, .15), .006, P(x, .98, .18), .006)
        fr.c(k, P(1.3, .74, -.15 + .06 * i), .006, P(1.32, .98, -.18 + .072 * i), .006)
    for y in (.76, .86, .97):
        fr.c(k, P(1.0, y, -.17), .006, P(1.31, y, -.17), .006); fr.c(k, P(1.0, y, .17), .006, P(1.31, y, .17), .006); fr.c(k, P(1.31, y, -.17), .006, P(1.31, y, .17), .006)


def plant(fr, a, d, h=.6, y=0, pot=(150, 78, 52)):
    fr.c(mat(rgb(*pot), noise=.2, ns=6), (a, y + .09, d), .085, (a, y + .2, d), .12)
    g = [mat(rgb(*c)) for c in ((44, 86, 44), (70, 112, 52), (30, 64, 40))]
    for _ in range(46):
        t, r, yy = R.uniform(0, 6.28), R.uniform(.02, .19), R.uniform(.28, .3 + h)
        x, z = a + math.cos(t) * r, d + math.sin(t) * r
        fr.c(R.choice(g), (x, y + yy, z), .022, (x + math.cos(t) * .09, y + yy + R.uniform(-.04, .06), z + math.sin(t) * .09), .008)


# ── the ground ──
wet = mat(rgb(58, 58, 63), 2, .42, noise=.35, ns=9)
STREET.up(wet, -40, 0, -4, 80, 80)
kerb = mat(rgb(142, 138, 134), 2, .4, noise=.35, ns=3)
pv = T.pavers(6.6, 1.5)
pave = mat((1, 1, 1), 2, .4, tex=tex(pv), noise=.3, ns=4)
for x0, x1 in ((-6.6, -1.05), (1.05, 6.6)):
    STREET.box(kerb, x0, 0, FRONT - 1.5, x1, .1, FRONT - 1.35, 'b')
    STREET.up(pave, x0, .1, FRONT - 1.35, x1 - x0, 1.35)
for s in (-1, 1):
    fr = Fr((s * SIDE, 0 if s < 0 else 13.0), (0, 1 if s < 0 else -1), (s, 0))
    fr.box(kerb, 0, 0, -1.15, 13.0, .1, -1.0, 'b')
    fr.up(mat((1, 1, 1), 2, .4, tex=tex(T.pavers(13, 1)), noise=.3, ns=4), 0, .1, -1.0, 13.0, 1.0)
paint = lambda im: mat((1, 1, 1), 2, .4, tex=tex(im), noise=.3, ns=5)
STREET.up(paint(T.painted('止まれ', 3.4, 1.7)), -1.75, .004, 8.6, 3.5, 2.3)
STREET.up(paint(T.painted('■', 6, .5)), -1.9, .004, 11.3, 3.8, .3)
for s in (-1, 1):
    STREET.up(mat(rgb(196, 192, 182), 2, .4, noise=.5, ns=6), s * 4.95 - .06, .004, 0, .12, 12.2)
STREET.c(mat(rgb(80, 78, 82), 2, .3), (2.6, -.31, 9.4), .33, (2.6, -.318, 9.4), .33)

# ── left side: Tuner (near), Synth Lab (far) ──
L0 = 8.0
L = Fr((-SIDE, 0), (0, 1), (-1, 0))


def at(fr, a):
    return Fr((fr.o[0] + fr.a[0] * a, fr.o[1] + fr.a[1] * a), fr.a, fr.d)


def group_wall(fr, w, y1, rows, m, facade, y0=2.75, wn=2, balcony=.4):
    body(fr, w, y0, y1, 6, m, facade)
    for r in range(rows):
        y = y0 + .95 + r * 2.75
        if y + 1.4 > y1:
            break
        for k in range(wn):
            a = w * (k + .5) / wn - .62
            window(fr, a, y, 1.24, 1.3, balcony=R.random() < balcony)
        if R.random() < .85 and r:
            ac(fr, w * R.choice([.42, .02]) + .05, y - .62)
    pipes(fr, w - .2, 2.6, y1)


shut = mat((1, 1, 1), 2, .4, tex=tex(T.corrugated(7, 2.75, (136, 140, 138))), noise=.3, ns=2)
# nearer block, mostly out of frame, closes the street behind you
group_wall(at(L, -6), 13.7, 14, 4, concrete2, None, wn=6)
at(L, -6).face(shut, 7, 0, .1, 7, 2.75)
t = at(L, L0)
# Tuner: a clock and instrument repair shop
tw = 2.7
group_wall(t, tw, 12.4, 3, concrete, T.tiles(tw, 9.65, (156, 128, 104), (70, 60, 54), .1, .06), wn=1, balcony=.2)
shopfront(t, tw, 2.5, 2.6, 1, rgb(255, 214, 150), 9, T.clocks(2.5, 2.44), T.clocks(2.6, 2.44, 5), T.clocks(2.6, 2.44, 9), stall=.42, door=2, panes=3)
t.box(wood, .3, .06, .55, 1.6, .95, 1.0); t.box(glass, .3, .95, .55, 1.6, 1.2, 1.0, 'd')
for k in range(9):  # watches, and tuning forks standing up
    a = .4 + k * .13
    t.c(mat(rgb(220, 180, 90), 1, .2), (a, .98, .7), .028, (a, 1.0, .7), .028)
    if k % 2: t.c(alu, (a, .97, .85), .008, (a, 1.06, .85), .008); t.c(alu, (a - .018, 1.06, .85), .007, (a - .018, 1.18, .85), .007); t.c(alu, (a + .018, 1.06, .85), .007, (a + .018, 1.18, .85), .007)
person(t, 1.1, 1.45, .06, (226, 222, 214), (60, 56, 60), (150, 146, 144), turn=2.6, pose='browse', glasses=True, hem=.62)
lightbox(t, T.sign(tw - .1, .62, (24, 96, 60), (250, 244, 224), '調律と時計', 'TUNER', border=(250, 244, 224)), .05, 2.62, -.2, tw - .1, .62, .2, 1, 1.5)
# its dial, out over the street where you can read it (the page draws the needle)
dg = tex(T.dial())
DIAL = (-SIDE + .98, 4.35, L0 + .55, .62)
STREET.face(mat((1, 1, 1), emis=1.5, group=1, tex=dg), DIAL[0] - .62, DIAL[1] - .62, DIAL[2], 1.24, 1.24)
for i in range(28):
    a0, a1 = 2 * math.pi * i / 28, 2 * math.pi * (i + 1) / 28
    STREET.c(mat(rgb(170, 130, 70), 1, .3), (DIAL[0] + .63 * math.cos(a0), DIAL[1] + .63 * math.sin(a0), DIAL[2] + .02), .035, (DIAL[0] + .63 * math.cos(a1), DIAL[1] + .63 * math.sin(a1), DIAL[2] + .02), .035)
for y in (3.95, 4.75):
    t.c(steel, (.6, y, -.5), .025, (.6, y, .05), .025)

lab = at(L, L0 + tw)
lw = 3.3
group_wall(lab, lw, 9.4, 2, white, T.tiles(lw, 6.65, (196, 194, 186), (110, 108, 106), .095, .045, 9, stagger=True), wn=2)
shopfront(lab, lw, 2.5, 2.8, 2, rgb(180, 236, 255), 9, T.shelves(3.1, 2.44, 'gear', 5, 21), None, None, stall=.0, door=1, panes=3)
kinds = ['sine', 'saw', 'square', 'tri', 'fm']
SCREENS = []
for k in range(5):
    a, y = .35 + (k % 3) * .62 + (k // 3) * .3, .75 + (k // 3) * .52
    lab.box(dark, a, y, .5, a + .56, y + .46, 1.0)
    lab.face(mat((1, 1, 1), emis=2.4, group=2, tex=tex(T.screen(kinds[k]))), a + .04, y + .05, .494, .48, .36)
lab.box(steel, .3, .06, .5, 2.3, .74, 1.0)
for k, y in enumerate((.7, 1.02, 1.34)):  # a rack of keyboards leaning back
    kb = mat((1, 1, 1), 2, .3, tex=tex(T.keyboard(1.0, .34, k)))
    quad(kb, lab.p(2.05, y, .5 + k * .1), lab.v(1.05, 0, 0), lab.v(0, .2, .28))
person(lab, 1.7, 1.7, .06, (210, 90, 50), (40, 44, 70), turn=2.4, pose='browse', style='fringe')
lightbox(lab, T.neon(lw - .1, .66, 'シンセ研究所', (90, 255, 220), 'SYNTH LAB', (255, 120, 60)), .05, 2.62, -.18, lw - .1, .66, .18, 2, 2.4)


def stack(fr, a, y, out, w, signs, toward, thick=.17, gap=.05):
    """Tenants' signs up the corner of a building."""
    for im, h, g, p in signs:
        blade(fr, im, a, y, out, w, h, g, p, thick, toward)
        y += h + gap


S = T.sign
# the shops' own signs and the tenants above them, square to the walls so they face you
stack(lab, .12, 3.5, .46, .98, [
    (S(.98, 1.7, (246, 206, 40), (22, 18, 20), '電子楽器', None, True), 1.7, 2, 1.35),
    (S(.98, .62, (250, 246, 236), (206, 30, 34), '麻雀', '3F', False), .62, 9, 1.1),
    (S(.98, .62, (30, 80, 170), (250, 250, 244), '英会話', '4F', False), .62, 9, 1.2),
    (S(.98, 1.5, (250, 246, 236), (20, 110, 70), '歯科', None, True), 1.5, 9, 1.0)], 1)
stack(t, 1.9, 3.4, .1, .8, [
    (S(.8, .56, (196, 30, 36), (252, 240, 220), '焼鳥', None), .56, 9, 1.2),
    (S(.8, 1.9, (248, 244, 232), (28, 60, 140), 'ビリヤード', None, True), 1.9, 9, 1.0),
    (S(.8, .6, (240, 120, 30), (255, 250, 236), '質', None), .6, 9, 1.1),
    (S(.8, 1.5, (120, 30, 80), (255, 226, 236), 'スナック', None, True), 1.5, 9, 1.2)], 1)

# ── right side: Tone Match (far), Fretboard (near) ──
RR = Fr((SIDE, 14.0), (0, -1), (1, 0))
tone, nw = at(RR, 0), 3.3
group_wall(tone, nw, 10.6, 2, concrete, T.tiles(nw, 7.85, (92, 116, 108), (40, 48, 46), .1, .1, 10), wn=2)
shopfront(tone, nw, 2.5, 2.8, 7, rgb(255, 188, 108), 9, T.planks(3.1, 2.44, (120, 74, 44)), None, None, door=1, panes=3)
for a, y, w, h, cab, sd in ((.3, .06, .95, .85, True, 1), (.3, .91, .95, .5, False, 2), (.42, 1.41, .7, .52, False, 3), (2.1, .06, .85, 1.2, True, 4), (2.15, 1.26, .75, .5, False, 5), (1.4, .06, .55, .5, False, 6)):
    dd = .5 if a < 1 or a > 2 else .9
    tone.box(black, a, y, dd, a + w, y + h, dd + .4)
    tone.face(mat((1, 1, 1), 2, .6, tex=tex(T.amp(w, h, cab, sd))), a, y, dd - .004, w, h)
person(tone, 1.62, 1.75, .06, (60, 90, 70), (30, 30, 36), turn=-2.5, pose='browse')
lightbox(tone, S(nw - .1, .66, (18, 15, 16), (250, 204, 70), 'アンプ商会', 'TONE MATCH', border=(250, 204, 70), tubes=False), .05, 2.62, -.18, nw - .1, .66, .18, 7, 3.0)
fret, fw = at(RR, nw), 2.7
group_wall(fret, fw, 13, 3, concrete2, T.tiles(fw, 10.25, (120, 52, 44), (52, 34, 32), .2, .06, 16, stagger=True), wn=1, balcony=.3)
shopfront(fret, fw, 2.5, 2.5, 8, rgb(255, 224, 178), 9, T.planks(2.5, 2.44, (168, 112, 66)), T.planks(2.5, 2.44, (168, 112, 66), seed=4), T.planks(2.5, 2.44, (168, 112, 66), seed=6), door=1, panes=3)
gs = [((200, 40, 36), 's'), ((226, 172, 70), 't'), ((30, 90, 120), 's'), ((238, 232, 214), 's'), ((28, 26, 30), 't'), ((150, 70, 30), 's'), ((90, 170, 150), 't')]
for k, (c, kd) in enumerate(gs):
    im = tex(T.guitar(c, kd))
    if k < 4:
        fret.face(mat((1, 1, 1), 2, .15, tex=im), .22 + k * .6, 1.05 + (k % 2) * .1, .45 + (k % 2) * .5, .44, 1.22)
    else:
        fret.face(mat((1, 1, 1), 2, .15, tex=im), .4 + (k - 4) * .7, .12, 1.6, .42, 1.16)
person(fret, 1.75, 1.2, .06, (44, 60, 120), (70, 60, 60), turn=-2.4, pose='pocket', style='fringe')
lightbox(fret, S(fw - .1, .62, (250, 244, 230), (196, 34, 38), 'ギター', 'FRETBOARD', sub_col=(30, 28, 32)), .05, 2.62, -.2, fw - .1, .62, .2, 8, 1.3)
stack(tone, nw - .3, 3.5, .46, .98, [
    (S(.98, 1.7, (206, 34, 38), (255, 246, 226), 'アンプ', None, True), 1.7, 7, 1.4),
    (S(.98, .62, (250, 246, 236), (30, 70, 150), '写真', '2F', False), .62, 9, 1.0),
    (S(.98, .62, (24, 120, 84), (250, 250, 240), '薬', None, False), .62, 9, 1.2),
    (S(.98, 1.9, (246, 206, 40), (170, 24, 30), 'カラオケ', None, True), 1.9, 9, 1.2)], -1)
stack(fret, .55, 3.4, .1, .8, [
    (S(.8, 1.9, (28, 26, 30), (255, 160, 190), 'ギター', None, True), 1.9, 8, 2.2),
    (S(.8, .6, (250, 246, 236), (20, 20, 24), '寿司', None), .6, 9, 1.0),
    (S(.8, .6, (30, 90, 190), (255, 255, 250), 'サウナ', None), .6, 9, 1.2),
    (S(.8, 1.6, (250, 240, 214), (190, 30, 36), '居酒屋', None, True), 1.6, 9, 1.0)], -1)
group_wall(at(RR, nw + fw), 14, 14, 4, concrete2, None, wn=6)

at(RR, nw + fw).face(shut, 0, 0, .1, 7, 2.75)

# ── the row that faces you ──
A = Fr((-6.6, FRONT), (1, 0), (0, 1))
# Songbook: timber, two floors, a tiled roof
sb, sw = at(A, 0), 2.85
body(sb, sw, 2.75, 5.5, 6, wood, T.planks(sw, 2.75, (86, 52, 34), .12))
shopfront(sb, sw, 2.4, 2.6, 3, rgb(255, 200, 128), 9, T.shelves(2.65, 2.34, 'books', 7, 3), T.shelves(2.6, 2.34, 'books', 7, 4), T.shelves(2.6, 2.34, 'books', 7, 5), stall=.0, door=1, panes=3)
for k in (0, 1):  # two low tables of song books by the door
    a = .22 + k * 1.75
    sb.box(wood, a, .1, -.62, a + .7, .62, -.1)
    im = T.sleeves(4, 31 + k)
    quad(mat((1, 1, 1), 2, .5, tex=tex(im)), sb.p(a + .02, .63, -.62), sb.v(.66, 0, 0), sb.v(0, .14, .46))
kawara(sb, -.05, sw + .02, 2.5, .8, .36, .02)
lightbox(sb, S(1.75, .5, (74, 42, 26), (250, 238, 208), '歌本堂', 'SONGBOOK', tubes=False, sub_col=(246, 212, 12)), .55, 2.98, -.14, 1.75, .5, .12, 3, 2.0, side=wood)
window(sb, .35, 3.75, 2.1, 1.05, 3, 1.1, True)
for k in range(12):
    sb.box(wood, .3 + k * .2, 3.7, -.12, .33 + k * .2, 4.85, -.09)
kawara(sb, -.1, sw + .1, 5.35, .7, .7, 1.0)
person(sb, 1.5, 1.5, .06, (120, 40, 40), (50, 46, 44), (176, 170, 164), turn=1.7, pose='read', hold='book', glasses=True)

# Collection: the record shop, bins out on the pavement
co, cw = at(A, 2.85), 2.75
body(co, cw, 2.75, 7.4, 6, concrete, T.tiles(cw, 4.65, (178, 160, 134), (92, 82, 72), .1, .05, 12))
shopfront(co, cw, 2.5, 2.8, 4, rgb(255, 224, 170), 10, T.shelves(2.55, 2.44, 'records', 5, 7), T.shelves(2.8, 2.44, 'records', 5, 8), T.shelves(2.8, 2.44, 'records', 5, 9), door=1, panes=3)
for k, a in enumerate((.12, 1.78)):
    co.box(wood, a, .1, -.72, a + .82, .72, -.12)
    for j in range(5):
        quad(mat((1, 1, 1), 2, .4, tex=tex(T.sleeves(2, 50 + k * 9 + j))), co.p(a + .06, .6, -.68 + j * .11), co.v(.7, 0, 0), co.v(0, .33, .06))
awning(co, .02, cw - .02, 2.78, (206, 40, 40), (240, 234, 220))
lightbox(co, S(cw - .12, .66, (22, 66, 150), (255, 252, 244), 'レコード', 'COLLECTION', border=(255, 252, 244), sub_col=(255, 214, 80)), .06, 2.95, -.2, cw - .12, .66, .2, 4, 1.7)
for r in range(1):
    window(co, .3, 4.45, 1.0, 1.25, lit=True); window(co, 1.5, 4.45, 1.0, 1.25, lit=False); ac(co, 1.9, 5.95)
person(co, .95, -1.0, .1, (190, 150, 60), (52, 64, 104), turn=math.pi + .35, pose='pocket', style='fringe', shoes=(226, 222, 212))
person(co, 1.35, 1.2, .06, (84, 92, 116), (110, 86, 62), turn=-1.5, pose='read', hold='record', fem=True, style='bob', h=1.6)
lightbox(co, S(1.9, .55, (250, 246, 236), (200, 30, 40), '中古盤', '2F', tubes=True), .12, 6.3, -.1, 1.6, .55, .1, 9, .9)

# the alley: lanterns, little bars, light at the end
al0, al1, AL = -1.0, 1.0, 12.0
Z = FRONT
for s in (-1, 1):
    fr = Fr((s * 1.0, Z), (0, 1), (-1, 0)) if s < 0 else Fr((s * 1.0, Z + AL), (0, -1), (1, 0))
    fr.face(mat(rgb(120, 92, 70), noise=.5, ns=1.5), 0, 0, 0, AL, 4.2)
    fr.up(concrete2, 0, 4.2, 0, AL, 4)
    names = ['酒', '焼鳥', '小料理', '寿司', 'おでん', 'バー', '一杯']
    for k in range(6):
        a = .7 + k * 1.95 if s < 0 else AL - 2.0 - k * 1.95
        fr.box(wood, a - .06, 0, -.05, a + 1.16, 2.1, .0)
        fr.face(mat((1, 1, 1), emis=1.1, group=9, tex=tex(T.curtain(1.1, 1.0, 'warm', 70 + k + s))), a, .95, -.055, 1.1, 1.0)
        fr.down(mat(rgb(255, 170, 90), emis=6, group=9), a, 2.2, -.4, 1.1, .3)
        nor = mat(rgb(*R.choice([(24, 44, 96), (140, 26, 30), (230, 224, 206), (40, 40, 44)])))
        for j in range(4):
            fr.box(nor, a + j * .275, 1.45, -.32, a + j * .275 + .26, 2.0, -.31)
        n = names[(k + (3 if s > 0 else 0)) % 7]
        c = R.choice([((250, 244, 230), (190, 28, 34)), ((200, 32, 36), (255, 244, 226)), ((246, 200, 40), (24, 20, 24)), ((24, 60, 130), (255, 250, 240))])
        blade(fr, S(.46, 1.05, c[0], c[1], n, None, True), a + (.0 if s < 0 else 1.0), 2.35 + (k % 2) * .5, .06, .46, 1.05, 9, 1.4, .1, 1 if s < 0 else -1)
    for k in range(9):
        z = Z + .4 + k * 1.25
        STREET.c(black, (s * .55, 2.42, z), .006, (s * .55, 2.75, z), .006)
        lantern(STREET, s * .55, 2.0, z, .13, .34, power=2.6, text='酒' if k == 0 else None)
STREET.box(concrete2, -1.4, 4.0, Z - .02, 1.4, 4.62, Z + .3, 'd')
lightbox(STREET, S(1.86, .6, (176, 24, 32), (255, 240, 210), 'ゆうやけ横丁', None, border=(255, 214, 90)), -.93, 3.2, Z - .1, 1.86, .6, .12, 9, 1.5)
for k in range(10):
    STREET.box(mat(rgb(*R.choice([(236, 120, 160), (240, 190, 60), (90, 170, 110)]))), -.95 + k * .2, 3.86, Z - .12, -.85 + k * .2, 3.96, Z - .06)
person(STREET, -.27, Z + 3.2, 0, (52, 56, 74), (44, 46, 58), turn=math.pi - .25, hem=.8, shirt=(230, 228, 222))
person(STREET, .28, Z + 3.35, 0, (170, 62, 56), (52, 46, 58), turn=math.pi + .45, h=1.58, fem=True, style='long', skirt=.5, hem=.7, heels=True, side=-1)
STREET.face(mat(rgb(255, 176, 110), emis=.5, group=9), -1.0, 0, Z + AL, 2, 3.4)

# Concerts: the live house, stairs down to the room
cc, kw = at(A, 7.6), 2.75
body(cc, kw, 2.75, 7.7, 6, black, T.tiles(kw, 4.95, (48, 44, 54), (20, 18, 24), .2, .1, 7))
shopfront(cc, kw, 2.45, 2.6, 5, rgb(255, 70, 110), 4.5, T.posters(2.55, 2.4, 4), T.posters(2.6, 2.4, 5), T.posters(2.6, 2.4, 6), floor=dark, door=1, panes=3, ceil=black)
cc.box(black, 0.98, .07, .7, 1.95, .09, 2.5)
cc.down(mat(rgb(255, 120, 60), emis=9, group=5), 1.0, 2.3, 1.6, .9, .4)
lightbox(cc, T.neon(kw - .12, .86, 'ライブハウス', (255, 86, 150), 'CONCERTS', (110, 240, 255)), .06, 2.68, -.22, kw - .12, .86, .2, 5, 3.4)
NEON = (at(A, 7.6).o[0] + .06, 2.68, FRONT - .22, kw - .12, .86)
window(cc, .25, 4.5, 1.0, 1.2, lit=False); window(cc, 1.5, 4.5, 1.0, 1.2, lit=True); ac(cc, .3, 6.2)
lightbox(cc, S(.42, 1.1, (26, 22, 30), (255, 220, 90), '本日満員', None, True, tubes=False), .1, .35, -.75, .42, 1.1, .12, 5, 2.2)
for a_, d_, h_, tn, who in (  # waiting for the doors, in two pairs
        (2.62, -.42, 1.72, 1.15, dict(coat=(44, 44, 52), legs=(64, 74, 108), pose='pocket', style='fringe', shoes=(226, 222, 212))),
        (2.02, -.5, 1.6, -1.35, dict(coat=(178, 52, 58), legs=(40, 40, 50), pose='drink', hold='glass', fem=True, style='bob', skirt=.6, hose=(40, 36, 44), heels=True, side=-1)),
        (1.5, -.42, 1.7, 1.3, dict(coat=(92, 108, 84), legs=(58, 54, 56), pose='hang', hair=(62, 38, 24), scarf=(210, 190, 150))),
        (1.0, -.56, 1.63, -1.0, dict(coat=(112, 100, 148), legs=(70, 82, 116), pose='pocket', fem=True, style='long', side=-1))):
    person(cc, a_, d_, .1, turn=tn, h=h_, **who)

# Kana: the calligraphy school, plaster, timber, tiles
kn, qw = at(A, 10.35), 2.85
body(kn, qw, 2.75, 5.3, 6, white, None)
for a in (0, .95, 1.9, qw - .1):
    kn.box(wood, a, 2.7, -.03, a + .1, 5.3, .0)
kn.box(wood, 0, 3.55, -.03, qw, 3.65, 0)
shopfront(kn, qw, 2.4, 2.6, 6, rgb(255, 206, 140), 8, T.calligraphy(2.65, 2.34, 1), T.calligraphy(2.6, 2.34, 2), T.calligraphy(2.6, 2.34, 3), door=1, panes=3)
for k in range(4):  # the noren
    im = T.new(.5, .72, (28, 44, 104))
    T.fit_text(im, 'かなの塾'[k], (8, 12, im.width - 8, im.height - 14), (240, 236, 222), heavy=3)
    quad(mat((1, 1, 1), tex=tex(im)), kn.p(.42 + k * .51, 1.66, -.1 - .015 * (k % 2)), kn.v(.49, 0, .01), (0, .72, 0))
kn.c(wood, (.3, 2.39, -.1), .02, (2.55, 2.39, -.1), .02)
kawara(kn, -.02, qw + .05, 2.5, .85, .36, .02)
lightbox(kn, S(1.6, .5, (246, 240, 224), (24, 20, 22), '書道教室', 'KANA', sub_col=(200, 34, 38)), .62, 2.98, -.14, 1.6, .5, .12, 6, 1.2, side=wood)
for k in (0, 1):  # paper windows upstairs
    a = .2 + k * 1.3
    kn.face(mat(rgb(255, 214, 150), emis=1.0, group=6), a, 3.8, -.012, 1.15, 1.0)
    for j in range(5): kn.box(wood, a + j * .2875 - .012, 3.8, -.03, a + j * .2875 + .012, 4.8, -.012)
    for j in range(5): kn.box(wood, a, 3.8 + j * .25 - .01, -.03, a + 1.15, 3.8 + j * .25 + .01, -.012)
kawara(kn, -.1, qw + .1, 5.15, .7, .7, 1.0)
lantern(kn, .22, 1.62, -.5, .19, .5, (255, 60, 30), 6, 2.2, '習字')
kn.box(wood, .9, .06, 1.2, 2.2, .42, 1.8)
person(kn, 1.5, 2.0, -.35, (92, 60, 96), (40, 36, 44), turn=.3, h=1.5, pose='count', fem=True, style='bun')
for k in range(4):
    plant(kn, 2.0 + k * .24, -.35 - .1 * (k % 2), .35 + .25 * (k % 3), .1, R.choice([(150, 78, 52), (60, 90, 140), (200, 196, 186)]))

# ── behind the row: more city ──
def tower(x, z, w, h, seed, power=.55):
    fr = Fr((x, z), (1, 0), (0, 1))
    m = mat((1, 1, 1), emis=power, group=9, tex=tex(T.tower(w, h, seed)))
    fr.box(concrete2, 0, 0, .01, w, h, 9)
    fr.face(m, 0, 0, 0, w, h)
    return fr


a = tower(-12.6, 24, 6.2, 15.5, 1); b = tower(-6.9, 27, 4.4, 12.2, 2); c = tower(-2.6, 40, 5.0, 14.2, 3)
d = tower(3.1, 30, 4.6, 11.6, 4); e = tower(7.0, 25, 6.4, 16.5, 5); f = tower(12.4, 36, 8, 26, 6); g = tower(-22, 40, 9, 28, 7); g2 = tower(1.2, 52, 5, 16.5, 9); g3 = tower(-10, 50, 6, 22, 10); g4 = tower(8.5, 55, 7, 25, 12)


def roof_sign(fr, x, y, w, h, im, p, neonish=False):
    for k in range(int(w / .8) + 1):
        fr.c(steel, (x + k * .8, y - 1.0, .5), .05, (x + k * .8, y + h, .5), .05)
    lightbox(fr, im, x, y, .2, w, h, .2, 9, p)


roof_sign(b, .2, 13.0, 3.9, 1.7, T.neon(3.9, 1.7, 'カメラ', (255, 70, 60), px=60), 3.0)
roof_sign(d, .3, 12.4, 3.9, 1.5, T.neon(3.9, 1.5, 'ホテル', (120, 230, 255), px=60), 2.6)
lightbox(a, S(1.3, 6.4, (190, 28, 40), (255, 244, 226), 'パチンコ', None, True, px=60), 4.6, 8.0, -.3, 1.3, 6.4, .3, 9, 1.4)
lightbox(e, S(1.3, 6.2, (250, 246, 236), (24, 60, 150), '時計店', None, True, px=60), .5, 8.6, -.3, 1.3, 6.2, .3, 9, 1.1)
lightbox(e, S(2.4, 1.3, (20, 120, 84), (255, 250, 236), '銀行', None, px=60), 2.6, 14.2, -.3, 2.4, 1.3, .3, 9, 1.0)
red = mat((1, .05, .03), emis=9, group=9)
for fr, x, y in ((f, 1, 26.3), (g, 7, 28.3), (g4, 2, 25.3), (g3, 3, 22.3)):
    fr.c(red, (x, y, 0), .13, (x, y + .02, 0), .13)

# rooftops of the front row: tanks, aerials, rails
@clutter
def aerial(x, z, y, h):
    STREET.c(steel, (x, y, z), .02, (x, y + h, z), .02)
    for q, L_ in ((h, 1.1), (h - .4, .8)):
        STREET.c(steel, (x - L_ / 2, y + q, z), .012, (x + L_ / 2, y + q, z), .012)
        for k in range(7):
            xx = x - L_ / 2 + L_ * k / 6
            STREET.c(steel, (xx, y + q - .16, z + .02), .007, (xx, y + q + .16, z + .02), .007)


aerial(-2.2, 15.5, 7.5, 1.8); aerial(2.0, 16, 7.8, 1.6); aerial(-5.4, 16.5, 6.1, 1.7); aerial(5.2, 16.5, 6.0, 1.9)
STREET.c(mat(rgb(170, 176, 180), 2, .3, noise=.3, ns=2), (-3.2, 8.25, 16.4), .42, (-3.2, 8.6, 16.4), .42)
STREET.box(steel, -3.7, 7.4, 16.0, -2.7, 7.8, 16.8)

# ── the railway behind (the page runs the train along it) ──
VY = 8.3
STREET.box(concrete2, -40, VY - .9, 20.5, 40, VY, 23.5)
STREET.box(steel, -40, VY, 20.45, 40, VY + .5, 20.5)
for x in range(-36, 40, 6):
    STREET.c(steel, (x + .5, VY, 23.2), .06, (x + .5, VY + 3.6, 23.2), .06)
    STREET.c(steel, (x + .5, VY + 3.3, 23.2), .04, (x + .5, VY + 3.3, 20.9), .04)
STREET.c(wire, (-40, VY + 2.9, 22), .012, (40, VY + 2.9, 22), .012)

CLUTTER[0] = 1
# ── poles and the tangle of wires (the six you can play are drawn by the page) ──
pole = mat(rgb(122, 116, 110), 0, noise=.35, ns=2)
POLES = [(-5.35, 11.6), (5.35, 11.6)]
for px, pz in POLES:
    STREET.c(pole, (px, 0, pz), .15, (px, 9.6, pz), .11)
    for y, l in ((7.0, 1.1), (7.6, 1.3), (8.6, 1.0)):
        STREET.box(steel, px - l / 2, y, pz - .05, px + l / 2, y + .08, pz + .05)
        for k in (-1, 0, 1):
            STREET.c(white, (px + k * l * .42, y + .1, pz), .035, (px + k * l * .42, y + .2, pz), .028)
    STREET.c(mat(rgb(150, 150, 150), 2, .4, noise=.3, ns=3), (px + (.36 if px < 0 else -.36), 5.95, pz), .17, (px + (.36 if px < 0 else -.36), 6.4, pz), .17)
    STREET.box(steel, px - .3, 6.0, pz - .04, px + .3, 6.06, pz + .04)
    for y in range(3, 14):
        STREET.c(steel, (px - .22, 1.6 + y * .4, pz), .012, (px + .22, 1.6 + y * .4, pz), .012) if y % 2 else None


@clutter
def cat(p, q, sag, r=.011, n=16, m=None):
    prev = None
    for k in range(n + 1):
        t = k / n
        c = tuple(p[i] + (q[i] - p[i]) * t - (sag * 4 * t * (1 - t) if i == 1 else 0) for i in range(3))
        if prev:
            cone(m or wire, prev, r, c, r)
        prev = c


for px, pz in POLES:
    s = -1 if px < 0 else 1
    for k in range(7):
        cat((px, R.uniform(6.6, 8.7), pz), (s * R.uniform(2.0, 6.5), R.uniform(5.2, 7.2), FRONT + .1), R.uniform(.1, .6), R.choice([.009, .012, .02]))
    for k in range(6):
        cat((px, R.uniform(6.6, 9.2), pz), (s * 6.55, R.uniform(4.8, 9), R.uniform(2, 13)), R.uniform(.1, .5), .011)
    for k in range(5):
        cat((px + R.uniform(-.4, .4), 6.9 + k * .42, pz), (px + R.uniform(-.4, .4), 6.9 + k * .42, -6), .5, .012)
cat((-5.35, 5.4, 11.6), (5.35, 5.55, 11.6), .35, .022, 30)

# ── what stands on the pavement ──
@clutter
def vend(fr, a, d, seed, col):
    fr.box(mat(rgb(*col), 2, .3), a, .1, d, a + .96, 1.93, d + .7)
    fr.face(mat((1, 1, 1), emis=1.9, group=9, tex=tex(T.vending(seed, col))), a, .1, d - .005, .96, 1.83)


pl = Fr((-6.52, 13.12), (1, 0), (0, 1))
vm = Fr((-6.55, 12.95), (1, 0), (0, 1))
vend(at(RR, 2.82), 0, -.8, 6, (238, 238, 232))
vend(at(L, L0 + tw - .5), 0, -.8, 2, (214, 36, 40))
bike(STREET, -4.6, 12.75, (40, 110, 90), .06)
bike(STREET, 4.35, 12.9, (170, 50, 40), .05)
bike(Fr((-5.75, 9.6), (0, 1), (-1, 0)), 0, 0, (60, 70, 90), .1)
for k in range(3):
    c_ = mat(rgb(*((232, 176, 40), (232, 176, 40), (190, 40, 40))[k]), 2, .5)
    STREET.box(c_, 1.12, .1 + k * .3, 13.3, 1.55, .38 + k * .3, 13.7)
# the pink phone on its stand, by the alley
STREET.box(steel, -1.5, .1, 13.35, -1.15, 1.0, 13.7)
STREET.box(mat(rgb(240, 110, 150), 2, .25), -1.48, 1.0, 13.38, -1.17, 1.3, 13.66)
STREET.c(mat(rgb(240, 110, 150), 2, .2), (-1.46, 1.36, 13.48), .035, (-1.19, 1.36, 13.48), .035)
for x, z in ((-6.2, 9.1), (-6.25, 9.45), (6.25, 10.9), (6.2, 11.2), (6.28, 8.9)):
    plant(STREET, x, z, R.uniform(.3, .7), .1, R.choice([(150, 78, 52), (60, 90, 140), (200, 196, 186)]))
# street lamps with lily globes over the kerb
for x in (-3.95, 3.3):
    STREET.c(mat(rgb(50, 66, 60), 2, .3), (x, 0, 12.35), .05, (x, 3.9, 12.35), .035)
    for q in (-1, 1):
        STREET.c(mat(rgb(50, 66, 60), 2, .3), (x, 3.75, 12.35), .02, (x + q * .3, 4.0, 12.35), .016)
        STREET.c(mat(rgb(255, 214, 150), emis=5, group=9), (x + q * .3, 3.82, 12.35), .09, (x + q * .3, 3.88, 12.35), .075)
        STREET.down(mat(rgb(255, 206, 140), emis=22, group=9), x + q * .3 - .08, 3.7, 12.27, .16, .16)
    im = S(.42, 1.05, (196, 32, 40), (255, 240, 214), '夕焼町', None, True, tubes=False)
    STREET.box(mat((1, 1, 1), tex=tex(im)), x + .06, 2.45, 12.34, x + .48, 3.5, 12.35)


def carriage():
    """A commuter carriage of our own: cream over vermilion, 19 m, lit inside."""
    f = Fr((-9.5, 0), (1, 0), (0, 1))
    red, cr, roof = mat(rgb(196, 72, 34), 2, .25), mat(rgb(226, 210, 176), 2, .25), mat(rgb(120, 124, 128), 2, .5)
    lit = mat(rgb(255, 232, 186), emis=1.25, group=9)
    f.box(dark, .1, .55, .15, 18.9, .95, 2.6)
    f.box(red, 0, .95, 0, 19, 1.62, 2.8); f.box(cr, 0, 2.62, 0, 19, 3.2, 2.8)
    for k in range(9):  # a rounded roof
        t = math.pi * k / 16
        f.box(roof, .05, 3.2, 1.4 - 1.4 * math.cos(t), 18.95, 3.2 + .38 * math.sin(t) + .02, 1.6)
    for a in (3.2, 9.0, 14.6):
        f.box(steel, a, 3.5, .5, a + 1.7, 3.86, 2.2)
    f.face(lit, 0, 1.62, 1.3, 19, 1.0)
    doors = [1.6, 6.15, 10.7, 15.25]
    f.box(cr, 0, 1.62, 0, .5, 2.62, .1); f.box(cr, 18.5, 1.62, 0, 19, 2.62, .1)
    x = .5
    while x < 18.5:
        f.box(cr, x, 1.62, 0, x + .1, 2.62, .1); x += 1.0
    for a in doors:
        f.box(steel, a, .98, -.02, a + 1.4, 1.75, .05); f.box(steel, a, 2.55, -.02, a + 1.4, 2.7, .05)
        for q in (0, .66, 1.32):
            f.box(steel, a + q, 1.7, -.02, a + q + .08, 2.6, .05)
        f.box(black, a + .7, 1.0, -.03, a + .715, 2.65, -.02)
    for w in (1.7, 3.6, 14.4, 16.3):  # wheels
        n = 1.0
        cone(dark, f.p(w, .48, .3), .43, f.p(w, .48, .5), .43)
    f.box(dark, 6, .3, .2, 13, .9, 1.5)
    for k in range(23):  # people going home
        a, up, fem = .7 + k * .79 + R.uniform(-.2, .2), R.random() < .4, R.random() < .45
        c = R.choice([(72, 74, 100), (140, 72, 66), (92, 104, 82), (166, 154, 130), (54, 56, 70)])
        look = dict(fem=fem, top=c, legs=(44, 44, 54), hair=R.choice([(24, 18, 18), (40, 26, 20), (120, 116, 112)]), style=R.choice(['bob', 'long', 'bun']) if fem else R.choice(['short', 'fringe', 'short', 'cap']), cap=(70, 66, 60))
        if not fem and R.random() < .5:
            look.update(shirt=(232, 230, 224), tie=(130, 40, 44), glasses=True)
        t = R.uniform(-.7, .7) + (math.pi if up and R.random() < .5 else 0)
        # sitting along the far side, or on their feet with a hand up to a strap
        pose = F.standing(R.choice(['read', 'phone', 'hang'])) if up else F.sitting(((.24, -.36), (.27, -.34)))
        y0, z0 = (.98, .75) if up else (.62, .85)
        co_, si_ = math.cos(t), math.sin(t)
        F.body(put, cloth, lambda x, y, z: f.p(a + (x * si_ + z * co_) * .95, y0 + y * .95, z0 - (x * co_ - z * si_) * .95 * (1 if up else .3)), lambda n: f.v(n[0] * si_ + n[2] * co_, n[1], -(n[0] * co_ - n[2] * si_)), look, pose, .95)


def cloth(c, noise):
    return mat(rgb(*c), 0, noise=noise, ns=14)


NAVY, SAND, CHAR = (44, 52, 82), (206, 180, 138), (62, 62, 70)
PEOPLE = [
    dict(top=(58, 64, 88), legs=(52, 57, 78), hem=.8, shirt=(236, 236, 232), cuff=(236, 236, 232), tie=(150, 34, 40), glasses=True, h=1.72, bag='case'),
    dict(fem=True, top=SAND, legs=(120, 62, 58), skirt=.5, hem=.56, belt=(172, 146, 106), style='long', hair=(34, 22, 20), shoes=(90, 48, 36), heels=True, h=1.6, bag='umbrella', um=(222, 230, 234)),
    dict(top=(150, 48, 46), legs=(70, 84, 120), hem=.86, style='fringe', hair=(26, 18, 18), shoes=(222, 218, 208), scarf=(222, 206, 170), h=1.7, bag=None),
    dict(top=(78, 80, 74), legs=(66, 60, 58), hem=.62, shirt=(220, 214, 200), tie=(70, 90, 70), style='cap', cap=(96, 84, 70), hair=(120, 116, 112), h=1.68, bag='umbrella', um=(168, 40, 46)),
    dict(fem=True, top=(196, 84, 60), legs=(66, 70, 96), skirt=.62, hem=.86, hose=(40, 38, 46), style='bob', hair=(22, 16, 18), shoes=(40, 28, 28), strap=(120, 76, 48), h=1.62, bag=None),
    dict(fem=True, top=(74, 104, 112), legs=(54, 50, 60), hem=.7, style='bun', hair=(30, 22, 20), shoes=(60, 40, 34), scarf=(214, 170, 80), h=1.63, bag='umbrella', um=(226, 176, 64)),
]


def umbrella(top, col, r=.47, tilt=.03):
    """Eight panels on their ribs."""
    m, rib = mat(rgb(*col), 0, noise=.05, ns=8), mat(rgb(*(int(c * .72) for c in col)))
    drop = .3
    y = lambda f: top[1] - drop * f ** 1.9
    pt = lambda t, f, k=1: (top[0] + math.cos(t) * r * f * k - tilt * f, y(f), top[2] + math.sin(t) * r * f * k)
    for i in range(8):
        t0, t1 = i * math.pi / 4, (i + 1) * math.pi / 4
        for j in range(6):
            f0, f1 = j / 6, (j + 1) / 6
            cone(rib, pt(t0, f0), .0045, pt(t0, f1), .0045)
            for q in range(18):  # the cloth hangs in a little between two ribs
                t = t0 + (t1 - t0) * (q + .5) / 18
                sag = lambda f: 1 - .085 * f * math.sin(math.pi * (q + .5) / 18)
                w0, w1 = .012 + .012 * f0, .012 + .012 * f1
                cone(m, pt(t, f0, sag(f0)), w0, pt(t, f1, sag(f1)), w1)
    cone(rib, top, .008, (top[0], top[1] + .06, top[2]), .005)


def walker(look, ph):
    """One frame of somebody walking to the right."""
    s = look['h'] / 1.7
    T, D = lambda x, y, z: (x * s, y * s + .02, -z * s), lambda n: (n[0], n[1], -n[2])
    pose = F.walking(ph)
    bag = look['bag']
    if bag == 'umbrella':  # the far hand holds it up
        pose['arms'][0] = ((0, 0), F.ik((0, 0), (.2, -.17), .28, .25, -1), (.2, -.17))
    hands = F.body(put, cloth, T, D, look, pose, s)
    if bag == 'umbrella':
        (hx, hy, _), z = hands[0]
        a, b = T(hx + .015, hy - .1, z), T(hx - .01, hy + .74, z)
        cone(mat(rgb(40, 36, 38)), a, .008, b, .006)
        umbrella(b, look['um'])
    if bag == 'case':
        (hx, hy, _), z = hands[1]
        f = Fr((0, 0), (1, 0), (0, 1))
        x, y, zz = T(hx, hy, z)
        leather, brass = mat(rgb(116, 68, 42), 2, .35, noise=.2, ns=8), mat(rgb(220, 180, 90), 1, .25)
        f.box(leather, x - .2, y - .33, zz - .045, x + .2, y - .05, zz + .045)
        f.box(mat(rgb(84, 48, 30), 2, .35), x - .202, y - .14, zz - .048, x + .202, y - .125, zz + .048)
        cone(leather, (x - .05, y - .05, zz), .009, (x - .045, y - .012, zz), .009); cone(leather, (x + .05, y - .05, zz), .009, (x + .045, y - .012, zz), .009); cone(leather, (x - .045, y - .012, zz), .009, (x + .045, y - .012, zz), .009)
        for q in (-.12, .12):
            f.box(brass, x + q - .012, y - .15, zz - .052, x + q + .012, y - .115, zz + .052)


def cyclist(ph):
    """One frame of somebody riding to the right on a shopping bike, umbrella up."""
    f = Fr((0, 0), (1, 0), (0, 1))
    bike(f, 0, 0, (190, 60, 50), spin=-ph * math.pi / 7 * 5)
    blk = mat(rgb(20, 18, 20))
    hip, legs = .98, []
    for q, z in ((.5, .1), (0, -.1)):
        t = -2 * math.pi * (ph + q)
        ft = (.4 + .16 * math.cos(t), .3 + .16 * math.sin(t))
        cone(alu, (.4, .3, z * .5), .014, (*ft, z * .5), .014)
        cone(blk, (ft[0] - .04, ft[1], z), .013, (ft[0] + .05, ft[1], z), .013)
        an = (ft[0] - .05 - .27, ft[1] + .095)
        legs.append([(0, hip), F.ik((0, hip), an, F.THIGH, F.SHIN, 1), an, -.12 + .2 * math.sin(t)])
    arms = [((0, 0), F.ik((0, 0), h, .28, .25, -1), h) for h in ((.24, -.14), (.3, -.41))]
    look = dict(fem=True, top=(92, 146, 184), legs=(58, 56, 80), hem=.95, style='bob', hair=(24, 17, 17), shoes=(214, 208, 196), scarf=(196, 66, 58))
    T, D = lambda x, y, z: (x + .27, y, -z), lambda n: (n[0], n[1], -n[2])
    hands = F.body(put, cloth, T, D, look, dict(hip=hip, legs=legs, arms=arms, lean=.15, twist=0, nod=.01))
    (hx, hy, _), z = hands[0]
    a, b = T(hx + .015, hy - .1, z), T(hx - .02, hy + .72, z)
    cone(blk, a, .008, b, .006)
    umbrella(b, (226, 232, 236), .5)
    cone(mat(rgb(236, 232, 214)), (1.12, .8, 0), .035, (1.2, 1.12, .03), .03)  # leeks in the basket
    for k in range(5):
        cone(mat(rgb(70, 130, 60)), (1.2, 1.1, .03), .016, (1.2 + .05 * k, 1.34 - .02 * k, .03 * (k - 2)), .012)
    cone(mat(rgb(255, 240, 200), emis=6, group=9), (1.12, .7, 0), .035, (1.14, .7, 0), .035)


# The taxi, driving to the left. The page builds it live out of flat sides, so its nose and its
# tail turn past you; here those sides get their light. Its outline, front to back:
CAR = [(-2.32, .5), (-2.32, .9), (-1.0, 1.0), (-.42, 1.42), (.95, 1.42), (1.58, 1.02), (2.3, .98), (2.32, .5)]


def taxi():
    from PIL import ImageDraw
    k, x0, y0 = 300, -2.4, .25
    im = T.Image.new('RGBA', (int(4.8 * k), int(1.4 * k)), (0, 0, 0, 0))
    g = ImageDraw.Draw(im)
    P = lambda *ps: [((x - x0) * k, im.height - (y - y0) * k) for x, y in ps]
    yel, red = (244, 178, 24), (188, 30, 34)
    g.polygon(P((-2.32, .25), *CAR, (2.32, .25)), fill=yel)
    g.polygon(P((-2.32, .62), (2.32, .62), (2.32, .76), (-2.32, .76)), fill=red)
    for y in (.6, .775):
        g.line(P((-2.32, y), (2.32, y)), fill=(232, 230, 224), width=5)
    g.line(P((-2.3, .9), (-1.0, .965), (1.6, .965), (2.3, .94)), fill=(150, 100, 14), width=3)
    for w in ([(-.86, 1.02), (-.36, 1.375), (.22, 1.375), (.22, 1.02)], [(.32, 1.02), (.32, 1.375), (.88, 1.375), (1.08, 1.25), (1.08, 1.02)], [(1.14, 1.02), (1.14, 1.21), (1.42, 1.04), (1.42, 1.02)]):
        q = P(*w)
        g.polygon(q, fill=(0, 0, 0, 0)); g.line(q + q[:2], fill=(226, 226, 222), width=7, joint='curve')
    for x in (-.93, .27, 1.13):
        g.line(P((x, .3), (x, 1.0)), fill=(120, 76, 12), width=3)
    for x in (.0, .92):
        g.rounded_rectangle([*P((x, .9))[0], *P((x + .16, .865))[0]], 4, fill=(236, 236, 232))
    for x in (-1.45, 1.4):
        cx, cy = P((x, .32))[0]
        g.ellipse([cx - .39 * k, cy - .39 * k, cx + .39 * k, cy + .39 * k], fill=(0, 0, 0, 0))
    g.rectangle([*P((-2.32, .52))[0], *P((-1.9, .38))[0]], fill=(214, 214, 210)); g.rectangle([*P((1.92, .52))[0], *P((2.32, .38))[0]], fill=(214, 214, 210))
    g.rectangle([*P((-2.3, .72))[0], *P((-2.2, .62))[0]], fill=(255, 150, 40))
    T.fit_text(im, '夕焼交通', (P((-.72, 0))[0][0], P((0, .97))[0][1] + 14, P((.12, 0))[0][0], P((0, .79))[0][1]), (150, 26, 30), heavy=2)
    side = mat((1, 1, 1), 2, .16, tex=tex(im))
    body_, blk, chrome = mat(rgb(*yel), 2, .14), mat(rgb(20, 20, 24)), mat(rgb(220, 222, 226), 1, .12)
    for z in (0, 1.7):
        quad(side, (x0, y0, z), (4.8, 0, 0), (0, 1.4, 0))
    for i, ((ax, ay), (bx, by)) in enumerate(zip(CAR, CAR[1:])):
        quad(glass if i in (2, 4) else body_, (ax, ay, 0), (bx - ax, by - ay, 0), (0, 0, 1.7))
    for i in (2, 4):  # pillars and the frame round the windscreens
        (ax, ay), (bx, by) = CAR[i], CAR[i + 1]
        for z in (.03, 1.67):
            cone(body_, (ax, ay, z), .035, (bx, by, z), .035)
        for x, y in (CAR[i], CAR[i + 1]):
            cone(chrome, (x, y, .05), .016, (x, y, 1.65), .016)
    f = Fr((0, 0), (1, 0), (0, 1))
    f.box(blk, -2.2, .3, .1, 2.2, .84, 1.6); f.box(blk, -.95, .8, .1, 1.55, .97, 1.6)
    for x in (-1.45, 1.4):
        for z in (.12, 1.4):
            cone(mat(rgb(16, 16, 18)), (x, .32, z), .3, (x, .32, z + .15), .3); cone(chrome, (x, .32, z - .06), .13, (x, .32, z - .02), .13)
    lace = mat(rgb(236, 236, 230))  # white covers on the seats, a driver in a cap, somebody in the back
    for x, zs, half in ((.27, (.45, 1.25), .14), (1.27, (.85,), .52)):  # backs, leaning a little, and headrests in front
        for z in zs:
            put('b')
            put(f'g {lace} .05 .004 9 9 0')
            put('p ' + ' '.join('%.4f' % v for v in (x - .04, .78, z - half, .13, x - .04, .78, z + half, .13, 1, 0, 0, .5)))
            put('p ' + ' '.join('%.4f' % v for v in (x, .99, z - half, .12, x, .99, z + half, .12, 1, 0, 0, .45)))
            if x < 1:
                put('p ' + ' '.join('%.4f' % v for v in (x + .03, 1.17, z - .07, .06, x + .03, 1.17, z + .07, .06, 1, 0, 0, .6)))
    def rider(x, y, z, look, hands):
        k_ = .86
        F.body(put, cloth, lambda a, b, c: (x - a * k_, y + (b - .885) * k_, z + c * k_), lambda n: (-n[0], n[1], n[2]), look, F.sitting(hands), k_)
    rider(.0, .66, 1.25, dict(top=(54, 60, 92), legs=(40, 42, 54), shirt=(236, 236, 232), tie=(30, 34, 60), style='cap', cap=(40, 44, 66), hair=(60, 56, 54), cuff=(240, 240, 236)), ((.44, -.12), (.44, -.12)))
    rider(.98, .64, .55, dict(fem=True, top=(150, 74, 70), legs=(60, 50, 60), style='bob', scarf=(220, 204, 170)), ((.22, -.42), (.26, -.4)))
    for a in range(12):
        t0, t1 = a * math.pi / 6, (a + 1) * math.pi / 6
        cone(blk, (-.45, 1.0 + .17 * math.sin(t0), 1.25 + .17 * math.cos(t0)), .014, (-.45, 1.0 + .17 * math.sin(t1), 1.25 + .17 * math.cos(t1)), .014)
    quad(mat(rgb(255, 224, 170), emis=1.6, group=9), (-.1, 1.4, .5), (0, 0, .7), (.7, 0, 0))
    # nose and tail
    nose, tail = Fr((-2.33, 1.7), (0, -1), (1, 0)), Fr((2.33, 0), (0, 1), (-1, 0))
    nose.box(blk, .05, .58, -.01, 1.65, .82, .02)
    for i in range(7):
        nose.box(chrome, .52, .6 + i * .031, -.03, 1.18, .612 + i * .031, 0)
    hot, amber, stop_ = mat(rgb(255, 244, 214), emis=9, group=9), mat(rgb(255, 150, 40), emis=1.2, group=9), mat(rgb(255, 24, 20), emis=2.6, group=9)
    for a in (.1, .31, 1.2, 1.41):
        nose.box(chrome, a - .012, .6, -.03, a + .192, .8, 0); nose.face(hot, a + .01, .625, -.035, .16, .15)
    for a in (.12, 1.34):
        nose.face(amber, a, .5, -.05, .24, .055)
        tail.face(stop_, a - .02, .64, -.03, .28, .15); tail.face(amber, a - .02 if a > 1 else a + .16, .64, -.034, .1, .15)
    for e in (nose, tail):
        e.box(chrome, .02, .36, -.06, 1.68, .48, 0)
        plate = T.new(.36, .17, (240, 240, 232)); T.fit_text(plate, '55-84', (8, 6, plate.width - 8, plate.height - 6), (30, 90, 60), heavy=2)
        e.face(mat((1, 1, 1), tex=tex(plate)), .67, .4, -.07, .36, .17)
    lamp = T.new(.62, .17, (255, 236, 190)); T.fit_text(lamp, '夕焼', (20, 4, lamp.width - 20, lamp.height - 4), (180, 28, 34), heavy=5)
    lm = mat((1, 1, 1), emis=2.4, group=9, tex=tex(lamp))
    nose.face(lm, .54, 1.45, 2.3, .62, .17); tail.face(lm, .54, 1.45, 2.1, .62, .17)
    f.box(mat(rgb(255, 236, 190), emis=1.8, group=9), -.02, 1.45, .55, .22, 1.62, 1.15, 'lr')


if __name__ == '__main__':
    import json
    q = lambda x, y, z: (round(W / 2 + x / z * FOC, 1), round(HOR * H - (y - EYE) / z * FOC, 1))
    def poly(fr, w, y1, out=0):
        ps = [fr.p(0, 0, 0), fr.p(0, y1, 0), fr.p(w, y1, 0), fr.p(w, 0, 0)]
        return [q(*p) for p in ps]
    # nearer than the frame's edge, a wall is cut where the picture ends
    tt = Fr((-SIDE, 8.25), (0, 1), (-1, 0)); ff = Fr((SIDE, 8.0 + 0), (0, 1), (1, 0))
    info = {'w': W, 'h': H, 'foc': FOC, 'hor': HOR * H, 'eye': EYE, 'shops': {
        'tuner': poly(tt, 2.45, 3.3), 'lab': poly(lab, lw, 3.35), 'songbook': poly(sb, sw, 3.6), 'collection': poly(co, cw, 3.7),
        'concerts': poly(cc, kw, 3.65), 'kana': poly(kn, qw, 3.6), 'tone': poly(tone, nw, 3.35), 'fretboard': poly(fret, fw, 3.3)},
        'dial': [*q(DIAL[0], DIAL[1], DIAL[2]), round(.62 / DIAL[2] * FOC, 1)],
        'neon': [*q(NEON[0], NEON[1] + NEON[4], NEON[2]), *q(NEON[0] + NEON[3], NEON[1], NEON[2])],
        'move': {
            'tuner': None, 'lab': [*q(-SIDE - .5, 1.7, L0 + tw + .4), *q(-SIDE - .5, .75, L0 + tw + 2.2)],
            'songbook': [*q(-6.2, .9, 13.4), *q(-3.9, .1, 13.4)], 'collection': [*q(-3.75, 2.45, 13.05), *q(-1.0, 2.2, 13.05)],
            'concerts': [*q(NEON[0], 3.5, NEON[2]), *q(NEON[0] + NEON[3], 2.7, NEON[2])], 'kana': [*q(4.1, 2.42, 13.9), *q(6.3, 1.62, 13.9)],
            'tone': [*q(SIDE + .5, 2.0, 13.7), *q(SIDE + .5, .1, 10.9)], 'fretboard': [*q(SIDE + .6, 2.4, 10.4), *q(SIDE + .6, .3, 8.2)]},
        'poles': [[*q(px, y, pz)] for px, pz in POLES for y in (7.2, 7.8, 8.8)], 'rail': [VY, 22.0]}
    (OUT / 'street.json').write_text(json.dumps(info, indent=1))
    ms = sorted(mats.items(), key=lambda kv: kv[1])
    cams = {'street': (W, H, 64, 0, EYE, 0, FOC, HOR, 0, 0, 1.35)}
    # one close look at each shop, for the top of its own page
    for n, fr, w in (('tuner', t, tw), ('lab', lab, lw), ('songbook', sb, sw), ('collection', co, cw), ('concerts', cc, kw), ('kana', kn, qw), ('tone', tone, nw), ('fretboard', fret, fw)):
        side = fr.d[0]
        x, _, z = fr.p(w / 2, 0, -3.2)
        cams['in-' + n] = (1600, 700, 64, x, 1.7, z, 1180, .66, side * math.pi / 2, 0, 1.35)
    head = [texs[k] for k in sorted(texs)] + ['mat ' + ' '.join(str(c) for c in k) for k, _ in ms]
    for n, cam in cams.items():
        (OUT / f'{n}.txt').write_text('\n'.join(['cam ' + ' '.join(map(str, cam))] + head + [p for c, p in prims if n == 'street' or not c]))
    # shadows behind the curtains upstairs: two dancing, one walking up and down with a phone
    sheet = T.Image.new('L', (128 * 16, 192 * 3))
    A, B = dict(top=0, legs=0, style='short'), dict(top=0, legs=0, fem=True, style='long')
    for f in range(16):
        ph = f / 16
        talk = F.walking(ph)
        talk['arms'][1] = ((0, 0), F.ik((0, 0), (.08, .13), .28, .25, -1), (.08, .13))
        for row, (look, pose, turn) in enumerate(((A, F.dancing(ph), 1.05), (B, F.dancing(ph + .12, 1), math.pi - 1.1), (dict(A, hem=.84), talk, .45))):
            sheet.paste(F.shadow(256, 384, look, pose, turn, 256, .5, .5).filter(T.ImageFilter.MaxFilter(13)).filter(T.ImageFilter.MinFilter(11)).filter(T.ImageFilter.GaussianBlur(5)).resize((128, 192)), (f * 128, row * 192))
    sheet.save(OUT / 'windows.png')
    # people for the pavement: two steps in 24 frames, seen from the side
    n0 = len(prims)
    for who, look in enumerate(PEOPLE):
        for f in range(24):
            del prims[n0:]
            walker(look, f / 24)
            for q in ('1.1 -.2 2.6  0 0 -2  0 3 0', '3 0 -.5  0 0 -2  0 3 0'):
                prims.append((0, 'q %d ' % mat(rgb(255, 178, 104), emis=3.2, group=9) + q))
            for q in ('-1.1 -.2 .6  0 0 2  0 3 0', '-3 0 -2.5  0 0 2  0 3 0'):
                prims.append((0, 'q %d ' % mat(rgb(255, 120, 120), emis=1.6, group=9) + q))
            prims.append((0, 'q %d -2 3.2 -3  4 0 0  0 0 4' % mat(rgb(130, 170, 255), emis=1.2, group=9)))
            ms = sorted(mats.items(), key=lambda kv: kv[1])
            (OUT / f'walk-{who}-{f}.txt').write_text('\n'.join([f'cam 192 308 160 .07 1.02 -12 1680 .5 0 0 -1.35'] + [texs[k] for k in sorted(texs)][:1] + ['mat ' + ' '.join(str(c) if k_ != 7 else '-1' for k_, c in enumerate(k)) for k, _ in ms] + [p for _, p in prims[n0:]]))
    # one carriage, seen square on from far away
    del prims[n0:]
    carriage()
    prims.append((0, 'q %d -30 9 -30  60 0 0  0 -4 -16' % mat(rgb(120, 160, 255), emis=1.6, group=9)))
    prims.append((0, 'q %d -30 -6 -20  60 0 0  0 0 -14' % mat(rgb(255, 180, 120), emis=1.1, group=9)))
    ms = sorted(mats.items(), key=lambda kv: kv[1])
    (OUT / 'train.txt').write_text('\n'.join(['cam 1536 300 200 0 1.8 -60 4800 .5 0 0 -1.35'] + [texs[k] for k in sorted(texs)][:1] + ['mat ' + ' '.join(str(c) if k_ != 7 else '-1' for k_, c in enumerate(k)) for k, _ in ms] + [p for _, p in prims[n0:]]))
    # somebody on a bike: one turn of the pedals
    glow = lambda: [prims.append((0, 'q %d ' % m + ' '.join(map(str, q)))) for m, q in (
        (mat(rgb(255, 178, 104), emis=3.0, group=9), (3.6, -.2, 3, 0, 0, -3, 0, 4, 0)), (mat(rgb(255, 120, 120), emis=1.8, group=9), (-3, -.2, .5, 0, 0, 3, 0, 4, 0)),
        (mat(rgb(255, 200, 150), emis=.9, group=9), (-3, 3.4, -4.5, 6, 0, 0, 0, 2.5, -1)), (mat(rgb(130, 170, 255), emis=1.3, group=9), (-3, 3.6, -3, 6, 0, 0, 0, 0, 5)))]
    def shot(name, cam):
        ms = sorted(mats.items(), key=lambda kv: kv[1])
        (OUT / f'{name}.txt').write_text('\n'.join([cam] + [texs[k] for k in sorted(texs)] + ['mat ' + ' '.join(str(c) for c in k) for k, _ in ms] + [p for _, p in prims[n0:]]))
    for f in range(12):
        del prims[n0:]
        cyclist(f / 12); glow()
        shot(f'bike-{f}', 'cam 360 392 160 .52 1.15 -12 2040 .5 0 0 -1.35')
    # the taxi: its side, its nose, its tail
    del prims[n0:]
    taxi()
    for m, q in ((mat(rgb(255, 190, 120), emis=6.5, group=9), (-6, 2.2, -7, 5, 0, 0, 0, 3, 0)), (mat(rgb(255, 110, 120), emis=4.5, group=9), (1, 2.2, -7, 4, 0, 0, 0, 3, 0)),
                 (mat(rgb(130, 170, 255), emis=1.5, group=9), (-5, 6, -3, 10, 0, 0, 0, 0, 8)), (mat(rgb(255, 170, 100), emis=6, group=9), (-7, 2.2, 5, 0, 0, -7, 0, 3, 0)), (mat(rgb(255, 170, 100), emis=6, group=9), (7, 2.2, -2, 0, 0, 7, 0, 3, 0))):
        prims.append((0, 'q %d ' % m + ' '.join(map(str, q))))
    shot('taxi-side', 'cam 1392 406 200 0 .95 -60 17400 .5 0 0 -1.35')
    shot('taxi-nose', f'cam 522 406 200 -60 .95 .85 17400 .5 {math.pi / 2} 0 -1.35')
    shot('taxi-tail', f'cam 522 406 200 60 .95 .85 17400 .5 {-math.pi / 2} 0 -1.35')
    print(len(prims), 'prims', len(mats), 'mats', len(texs), 'textures')
