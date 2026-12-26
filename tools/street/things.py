"""What fills the shops: guitars, amplifiers, synthesizers, clocks, machines, bicycles, windows, towers."""
from lib import *
def pic(n, e=0., t=0, **k): return picture(n, ART / f'{n}.png', e, tubes=t, **k)
def cyl(m, a, b, r, n=14): tube(m, [a, b], r, n)
def smooth(p, k=6):
    """A closed outline through these points."""
    n = len(p); out = []
    for i in range(n):
        a, b, c, d = (Vector(p[(i + j) % n]) for j in (-1, 0, 1, 2))
        for q in range(k): t = q / k; out.append(tuple(.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3)))
    return out
def slab(m, p, z0, z1, uv=.4):
    n = len(p); U = lambda q: (q[0] / uv + .5, q[1] / uv + .3); s = [U(q) for q in p]
    put(m, [(x, y, z0) for x, y in p] + [(x, y, z1) for x, y in p], [tuple(range(n)), tuple(range(2 * n - 1, n - 1, -1))] + [(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)], [s, s[::-1]] + [[s[i], s[(i + 1) % n], s[(i + 1) % n], s[i]] for i in range(n)])
def ring(m, x, y, z, r, t, n=32, ax='z'):
    P = lambda a: (x + r * math.cos(a), y + r * math.sin(a), z) if ax == 'z' else (x + r * math.cos(a), y, z + r * math.sin(a))
    tube(m, [P(2 * math.pi * i / n) for i in range(n + 1)], t, 8)

gold, chrome = paint('gold', (190, 146, 70), .25, 1., .15, streak=False), paint('chrome', (200, 202, 204), .12, 1., .1, streak=False)
ivory, blackg, rubber = paint('ivory', (226, 220, 200), .3, 0, .1, streak=False, coat=.4), paint('blackg', (10, 10, 11), .12, 0, .05, streak=False, coat=.6), paint('rubber', (16, 16, 17), .7, 0, .4)
rosew, maple, walnut = paint('rosew', (52, 32, 24), .5, 0, .1, streak=False), paint('maple', (206, 160, 100), .3, 0, .1, streak=False, coat=.4), paint('walnut', (84, 50, 30), .35, 0, .2, streak=False, coat=.3)
@memo
def lacquer(name, a, b=None):
    """Guitar finish: one colour under gloss, or a burst darkening to the edge over grain."""
    m = M(name); c = srgb(*a)
    if b:
        g = m.noise(1., 6, .7, (60, 60, 4)); c = m.mix(m.ramp(g, .3, .7, 0, .5), c, srgb(*(int(v * .6) for v in a))); u = m.n('TexCoord'); d = m.n('VectorMath', operation='DISTANCE'); m.l(u.outputs['UV'], d.inputs[0]); d.inputs[1].default_value = (.5, .28, 0); c = m.mix(m.ramp(d.outputs['Value'], .22, .43), c, srgb(*b))
    BEV[m.m] = .006; return m.set(Base_Color=c, Roughness=.25, Coat_Weight=1., Coat_Roughness=.04)
BODY = {'s': [(-30, 235), (-50, 236), (-66, 262), (-92, 300), (-120, 298), (-137, 258), (-132, 205), (-116, 160), (-113, 112), (-132, 50), (-158, -8), (-160, -56), (-128, -96), (-68, -113), (0, -114), (72, -110), (134, -84), (161, -34), (153, 26), (126, 78), (109, 124), (113, 172), (126, 214), (120, 252), (98, 262), (72, 240), (54, 214), (30, 206)],
        't': [(-28, 246), (-80, 252), (-124, 234), (-140, 192), (-127, 142), (-118, 110), (-135, 55), (-160, 0), (-162, -50), (-130, -95), (-60, -112), (0, -114), (60, -112), (130, -95), (162, -50), (160, 0), (135, 55), (118, 110), (122, 160), (132, 200), (119, 236), (98, 240), (72, 215), (53, 196), (30, 195)],
        'l': [(-28, 256), (-80, 262), (-124, 240), (-141, 194), (-126, 146), (-113, 112), (-128, 60), (-158, 6), (-168, -46), (-140, -96), (-74, -120), (0, -124), (74, -120), (140, -96), (168, -46), (158, 6), (128, 60), (113, 112), (122, 160), (138, 200), (124, 238), (98, 232), (70, 204), (48, 194), (30, 204)],
        'e': [(-28, 262), (-60, 266), (-96, 300), (-136, 282), (-150, 226), (-132, 170), (-122, 124), (-142, 64), (-186, 0), (-204, -60), (-176, -126), (-100, -160), (0, -166), (100, -160), (176, -126), (204, -60), (186, 0), (142, 64), (122, 124), (132, 170), (150, 226), (136, 282), (96, 300), (60, 266), (28, 262)],
        'a': [(-30, 292), (-90, 286), (-136, 250), (-146, 200), (-128, 150), (-120, 112), (-142, 60), (-186, 4), (-200, -60), (-180, -130), (-110, -182), (0, -192), (110, -182), (180, -130), (200, -60), (186, 4), (142, 60), (120, 112), (128, 150), (146, 200), (136, 250), (90, 286), (30, 292)]}
def guitar(kind, a, b=None, neck=None, guard=None):
    """Front to the viewer (-z), the bridge at the origin, the nut 648 mm above it. Everything where a player expects it."""
    mm = .001; sc = .648 if kind != 'l' else .628; body = lacquer(f'lq{a}{b}', a, b); neck = neck or (maple if kind in 'st' else rosew); th = {'s': 45, 't': 45, 'l': 52, 'e': 44, 'a': 104}[kind]
    slab(body, [(x * mm, y * mm) for x, y in smooth(BODY[kind])], 0, th * mm); f0 = -.011 if kind != 'l' else -.016
    if kind == 'a':  # spruce top, sound hole, rosette, bound edge
        top = lacquer('spruce', (214, 160, 92)); slab(top, [(x * .985 * mm, y * .985 * mm) for x, y in smooth(BODY[kind])], -.002, 0)
        slab(blackm, [(math.cos(t) * .05, .148 + math.sin(t) * .05) for t in (i * math.pi / 16 for i in range(32))], -.0025, -.002); ring(rosew, 0, .148, -.002, .056, .0022); ring(ivory, 0, .148, -.002, .061, .001)
        slab(blackg, [(.036, .185), (.07, .19), (.09, .13), (.084, .07), (.05, .06), (.03, .098)], -.0035, -.002); box(rosew, -.075, -.015, -.011, .075, .014, -.002); box(ivory, -.037, -.001, -.014, .037, .002, -.011)
        for i in range(6): cyl(ivory, (-.028 + i * .0112, -.009, -.014), (-.028 + i * .0112, -.009, -.01), .0025, 8)
    else:
        if kind == 's':
            g = guard or ivory; slab(g, [(x * mm, y * mm) for x, y in smooth([(-30, 232), (-58, 226), (-74, 176), (-76, 110), (-60, 62), (-44, 20), (30, 6), (70, -40), (104, -72), (118, -46), (96, 20), (84, 80), (76, 140), (66, 196), (46, 212), (30, 204)], 4)], -.0025, 0)
            for y, tilt in ((.163, 0), (.108, 0), (.047, -8)):
                with at(T(0, y, -.004) @ Rt('Z', tilt)):
                    slab(blackm if g is ivory and guard else ivory, [(-.041, 0), (-.036, .009), (.036, .009), (.041, 0), (.036, -.009), (-.036, -.009)], -.006, 0)
                    for i in range(6): cyl(chrome, (-.026 + i * .0104, 0, -.0068), (-.026 + i * .0104, 0, -.005), .0025, 8)
            for x, y in ((.062, .02), (.082, -.02), (.1, -.052)): cyl(ivory, (x, y, -.018), (x, y, -.002), .012, 18)
            box(chrome, -.04, -.012, -.006, .04, .008, 0); tube(chrome, [(.05, 0, -.01), (.09, .03, -.045), (.1, .1, -.05), (.1, .17, -.05)], .003, 8); cyl(ivory, (.1, .16, -.05), (.1, .19, -.05), .0055, 10)
        if kind == 't':
            slab(guard or blackm, [(x * mm, y * mm) for x, y in smooth([(-30, 236), (-70, 226), (-90, 176), (-88, 112), (-46, 86), (10, 84), (46, 92), (70, 120), (62, 170), (44, 188), (28, 192)], 4)], -.0025, 0)
            box(chrome, -.043, -.03, -.004, .043, .066, 0); box(chrome, .056, -.07, -.003, .088, .088, 0); box(chrome, -.034, .148, -.007, .034, .168, 0)
            for y in (.055, -.005): cyl(chrome, (.072, y - .02, -.02), (.072, y - .02, -.003), .0095, 18)
            cyl(blackm, (.072, .066, -.018), (.076, .07, -.003), .004, 8); box(blackm, -.03, .034, -.008, .03, .052, -.003)
        if kind in 'le':
            for y in (.03, .148):
                box(chrome if kind == 'l' else gold, -.036, y, -.013, .036, y + .038, 0)
                for i in range(6): cyl(gold, (-.026 + i * .0104, y + .009, -.0145), (-.026 + i * .0104, y + .009, -.012), .0024, 8)
            box(chrome, -.042, -.005, -.017, .042, .006, 0); box(chrome, -.045, -.052, -.015, .045, -.038, 0); slab(guard or ivory, [(.034, .19), (.07, .18), (.092, .1), (.07, .024), (.05, .03), (.04, .1)], -.012, -.009)
            for x, y in ((.104, .012), (.134, -.03), (.084, -.05), (.114, -.084)): cyl(gold, (x, y, -.016), (x, y, 0), .0125, 18)
            if kind == 'e':
                for s in (-1, 1): slab(blackm, [(s * (.098 + dx), y) for dx, y in ((.0, .1), (.008, .094), (.007, .02), (.012, -.05), (.004, -.056), (.0, .02))], -.0008, .0002)
    # neck, fingerboard, frets, dots
    n = 21; end = sc * 2 ** (-n / 12) - .012; w = lambda y: .0215 + (.028 - .0215) * (sc - y) / (sc - .16)
    slab(maple if neck is maple else walnut, [(-w(end), end), (w(end), end), (w(sc), sc), (-w(sc), sc)], f0 + .005, .012); slab(neck, [(-w(end), end), (w(end), end), (w(sc), sc), (-w(sc), sc)], f0, f0 + .006)
    for k in range(1, n + 1): y = sc * 2 ** (-k / 12); cyl(chrome, (-w(y), y, f0 - .0004), (w(y), y, f0 - .0004), .0012, 6)
    for k in (3, 5, 7, 9, 12, 15, 17, 19):
        y = sc * (2 ** (-k / 12) + 2 ** (-(k - 1) / 12)) / 2
        for x in ((-.012, .012) if k == 12 else (0,)):
            if kind == 'l': box(ivory, -.013, y - .006, f0 - .0006, .013, y + .006, f0 + .001)
            else: cyl(blackm if neck is maple else ivory, (x, y, f0 - .0006), (x, y, f0 + .001), .0032, 12)
    box(ivory, -.0215, sc, f0 - .002, .0215, sc + .004, f0 + .005); hd = maple if neck is maple and kind in 'st' else blackg
    P = [(-21, 4), (-28, 24), (-27, 60), (-24, 170), (-8, 192), (20, 190), (40, 176), (38, 156), (28, 140), (34, 60), (30, 26), (21, 4)] if kind in 'st' else [(-21, 4), (-36, 40), (-40, 160), (-22, 176), (0, 168), (22, 176), (40, 160), (36, 40), (21, 4)]
    with at(T(0, sc, .002) @ Rt('X', 0 if kind in 'st' else 13)):
        slab(hd, [(x * mm, y * mm) for x, y in smooth(P, 4)], 0, .014)
        pegs = [(-.018 + i * .0052 * .4, .03 + i * .026, -1) for i in range(6)] if kind in 'st' else [(s * .022, .05 + i * .038, s) for s in (-1, 1) for i in range(3)]
        for x, y, s in pegs: cyl(chrome, (x, y, -.012), (x, y, .002), .0034, 10); cyl(chrome, (x, y, .008), (x + s * .03, y, .008), .002, 6); slab(chrome, [(x + s * .026 + a, y + b) for a, b in ((-.006, -.008), (.006, -.008), (.008, 0), (.006, .008), (-.006, .008))], .004, .011)
    for i in range(6):
        x0, x1 = -.026 + i * .0104, -.0175 + i * .007; px, py, _ = pegs[i] if kind in 'st' else (pegs[2 - i] if i < 3 else pegs[i])
        tube(chrome, [(x0, 0, f0 - .0055), (x1, sc + .002, f0 - .0025), (px, sc + py, -.005)], .00055 - i * .00005, 5)

@memo
def weave(name, a, b):
    m = M(name); u = m.n('TexCoord'); w = m.n('TexWave', wave_type='BANDS', bands_direction='DIAGONAL'); w.inputs['Scale'].default_value = 60; m.l(m.world(1.), w.inputs['Vector']); c = m.mix(m.ramp(w.outputs[0], .3, .7), srgb(*a), srgb(*b)); return m.set(Base_Color=m.mix(m.ramp(m.noise(4.), .35, .7, 0, .4), c, srgb(*(int(v * .6) for v in a))), Roughness=.9)
@memo
def tolex(name, c):
    m = M(name); v = m.n('TexVoronoi'); v.inputs['Scale'].default_value = 420; m.l(m.world(1.), v.inputs['Vector']); BEV[m.m] = .008; return m.set(Base_Color=m.dirt(srgb(*c), .35, streak=False), Roughness=.55, Normal=m.bump(v.outputs[0], .0012))
def amp(x, y, z, w, h, d=.27, kind=0, panel=True, cab=None):
    """A valve amplifier or a cabinet: covered in vinyl, corners, piping, cloth, a row of knobs, a jewel lamp."""
    c, (g1, g2) = [((20, 20, 21), ((92, 90, 86), (58, 56, 54))), ((196, 180, 146), ((110, 58, 40), (70, 34, 26))), ((112, 84, 52), ((150, 122, 78), (96, 74, 44))), ((60, 24, 26), ((180, 164, 124), (120, 104, 76)))][kind]; t = tolex(f'tolex{kind}', c); g = weave(f'weave{kind}', g1, g2); e = .022
    with at(T(x, y, z)):
        for q in ((0, 0, 0, w, e, d), (0, h - e, 0, w, h, d), (0, e, 0, e, h - e, d), (w - e, e, 0, w, h - e, d), (e, e, .05, w - e, h - e, d)): box(t, *q)
        top = h - e - (.075 if panel else 0); box(g, e, e, .018, w - e, top, .05); rim = gold if kind != 1 else ivory
        for p, q in (((e, e), (w - e, e)), ((w - e, e), (w - e, top)), ((w - e, top), (e, top)), ((e, top), (e, e))): cyl(rim, (*p, .016), (*q, .016), .003, 6)
        if panel:
            box((chrome, blackm, gold, blackm)[kind], e, top + .004, .012, w - e, h - e, .04); n = int((w - .2) / .055)
            for k in range(n):
                a = e + .07 + k * .055; cyl((blackm, ivory, blackm, ivory)[kind], (a, top + .036, -.008), (a, top + .036, .012), .012, 16); cyl(ivory, (a, top + .036, -.0085), (a + .004, top + .045, -.0085), .0012, 5)
            a = w - e - .035; cyl(lamp('jewel', (255, 50, 26), 14), (a, top + .036, -.004), (a, top + .036, .012), .007, 12); cyl(chrome, (e + .025, top + .036, .004), (e + .025, top + .036, .014), .008, 12)
        tube(blackm, [(w * .36, h, d * .45), (w * .38, h + .022, d * .45), (w * .62, h + .022, d * .45), (w * .64, h, d * .45)], .009, 8)
        for a in (0, w):
            for b in (0, h): box(chrome, a - .004 if a == 0 else a - .035, b - .004 if b == 0 else b - .035, -.004, a + .035 if a == 0 else a + .004, b + .035 if b == 0 else b + .004, .03)
        for a in (.05, w - .05): cyl(rubber, (a, -.014, .05), (a, 0, .05), .016, 10)

def synth(w=.98, d=.3, seed=0, led=None):
    """A keyboard on its stand: keys you could count, panel with knobs, sliders and a lamp or two."""
    r = random.Random(seed); b = (blackm, putty, steel, dark)[seed % 4]; box(b, 0, 0, 0, w, .075, d); box(b, .02, .075, .16, w - .02, .11, d - .01); kx = .1; n = int((w - kx - .03) / .0236)
    if seed % 2 == 0: [box(walnut, a, -.005, -.005, a + .022, .118, d + .003) for a in (-.022, w)]
    for k in range(n): box(ivory, kx + k * .0236, .07, .008, kx + (k + .95) * .0236, .092, .155)
    for k in range(n - 1):
        if k % 7 in (0, 1, 3, 4, 5): box(blackg, kx + (k + .7) * .0236, .09, .062, kx + (k + 1.28) * .0236, .104, .155)
    for q in (.03, .06): cyl(rubber, (q, .085, .07), (q + .018, .085, .07), .025, 14)
    for row in range(2):
        for k in range(int((w - .1) / .045)):
            a = .06 + k * .045
            if r.random() < .2: continue
            if (k // 5 + row) % 3 == 1: box(blackm, a - .003, .11, .185 + row * .05, a + .003, .1105, .225 + row * .05); box(r.choice([ivory, lamp('sl', (255, 90, 40), 1.2)]), a - .006, .11, .19 + row * .05 + r.random() * .025, a + .006, .122, .198 + row * .05 + r.random() * .025)
            else: cyl(r.choice([blackm, blackm, putty]), (a, .11, .2 + row * .052), (a, .127, .2 + row * .052), .0095, 12)
    quad(lamp('led' + str(seed % 2), ((255, 40, 24), (60, 255, 190))[seed % 2], 3.), (w * .62, .1125, .19), (.13, 0, 0), (0, .0008, .03))
def modular(x, y, z, w, h, seed=3):
    """A wall of modules and the cables between them."""
    r = random.Random(seed); n = int(w / .13); rows = int(h / .3); jacks = []; box(walnut, x - .03, y - .03, z, x + n * .13 + .03, y + rows * .3 + .03, z + .16)
    for q in range(rows):
        for k in range(n):
            a, b = x + k * .13, y + q * .3; box(r.choice([alu, blackm, blackm, putty]), a + .002, b + .003, z - .012, a + .128, b + .297, z)
            for i in range(3):
                for j in range(5):
                    u, v = a + .025 + i * .04, b + .04 + j * .054; t = r.random()
                    if j < 2: cyl(blackm, (u, v, z - .015), (u, v, z - .012), .007, 8); jacks.append((u, v))
                    elif t < .6: cyl(r.choice([blackm, ivory, blackm]), (u, v, z - .03), (u, v, z - .012), .0115, 12)
                    elif t < .75: cyl(lamp('mled' + str(i), ((255, 40, 20), (255, 190, 40), (70, 255, 120))[i], 9), (u, v, z - .017), (u, v, z - .012), .004, 8)
    cols = [paint(f'cab{i}', c, .5, 0, 0, streak=False) for i, c in enumerate(((180, 30, 26), (220, 170, 30), (30, 90, 170), (20, 20, 20), (40, 130, 70)))]
    for _ in range(26):
        p, q = r.choice(jacks), r.choice(jacks); s = .05 + .35 * r.random() * abs(p[0] - q[0]) + .04; tube(r.choice(cols), [(p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t - 4 * s * t * (1 - t), z - .03 - .09 * math.sin(math.pi * t)) for t in (i / 14 for i in range(15))], .0035, 6)
def scope(x, y, z, kind, w=.42):
    box(putty, x, y, z, x + w, y + w * .82, z + .36); box(blackm, x + .02, y + .03, z - .012, x + w * .78, y + w * .78, z); quad(pic(f'scope-{kind}', 3.2, rough=.1), (x + .035, y + .045, z - .014), (w * .78 - .05, 0, 0), (0, w * .78 - .06, 0))
    for k in range(4): cyl(blackm, (x + w * .89, y + .06 + k * .07, z - .02), (x + w * .89, y + .06 + k * .07, z), .013, 14)

def clock(x, y, z, r, i=0, kind=0):
    """A wall clock; its face to the viewer."""
    f = pic(f'face{i % 8}', rough=.6, coat=.8); rim = (gold, blackg, walnut, chrome, paint('redrim', (150, 30, 28), .25, 0, .1, coat=.5))[kind % 5]
    disc = lambda q, zz: put(f, [(x + math.cos(t) * q, y + math.sin(t) * q, zz) for t in (k * math.pi / 20 for k in range(40))], [tuple(range(40))], [[(.5 + math.cos(k * math.pi / 20) * .49, .5 + math.sin(k * math.pi / 20) * .49) for k in range(40)]])
    if kind < 5: cyl(rim, (x, y, z - .035), (x, y, z), r * 1.02, 40); disc(r * .92, z - .0365); ring(rim, x, y, z - .036, r * .97, r * .07)
    else:  # an old one, with a pendulum behind glass
        box(walnut, x - r * 1.1, y - r * 2.7, z - .11, x + r * 1.1, y + r * 1.15, z); slab(walnut, [(x - r * 1.25, y + r * 1.1), (x + r * 1.25, y + r * 1.1), (x + r * .5, y + r * 1.6), (x, y + r * 1.75), (x - r * .5, y + r * 1.6)], z - .12, z); disc(r * .86, z - .114); ring(gold, x, y, z - .114, r * .88, .007)
        box(blackm, x - r * .7, y - r * 2.45, z - .114, x + r * .7, y - r * 1.15, z - .11); cyl(gold, (x + .012, y - r * 1.1, z - .118), (x - .01, y - r * 2., z - .118), .003, 6); cyl(gold, (x - .01, y - r * 2.05, z - .124), (x - .01, y - r * 2.05, z - .116), r * .24, 20)

def vend(i):
    """A drinks machine: painted steel, a lit window full of cans, a coin slot, the flap."""
    c = paint(f'vend{i}', ((172, 22, 26), (214, 212, 200))[i], .3, 0, .5, coat=.5); BEV[c] = .018; w, H = .98, 1.84
    for q in ((0, .02, .03, w, .72, .7), (0, 1.58, .03, w, H, .7), (0, .72, .03, .05, 1.58, .7), (w - .05, .72, .03, w, 1.58, .7), (.05, .72, .2, w - .05, 1.58, .7)): box(c, *q)
    box(blackm, .03, 0, .08, w - .03, .02, .66); quad(pic(f'vend{i}', 2.1, 3), (.06, .74, .17), (w - .12, 0, 0), (0, .82, 0)); quad(glass('vg', .5), (.05, .72, .045), (w - .1, 0, 0), (0, .86, 0)); quad(pic(f'vtop{i}', 1.6, 1), (.08, 1.63, .026), (w - .16, 0, 0), (0, .15, 0))
    box(blackm, .1, .16, .024, .62, .36, .03); box(steel, .1, .2, .018, .62, .355, .024); box(alu, .7, .3, .022, .9, .66, .03); box(blackm, .74, .56, .018, .78, .62, .022); cyl(chrome, (.85, .6, .012), (.85, .6, .022), .014, 14); box(blackm, .74, .34, .018, .87, .42, .022)
    quad(lamp('vl', (255, 60, 30), 4), (.8, .51, .0215), (.05, 0, 0), (0, .02, 0))
    for k in range(9): box(blackm, w - .001, 1.2 + k * .03, .2, w + .002, 1.212 + k * .03, .55); box(blackm, -.002, 1.2 + k * .03, .2, .001, 1.212 + k * .03, .55)

def bike(col, basket=True, spin=0., legs=True):
    """A shopping bicycle, standing, its front to +x, wheels on y=0."""
    c = paint(f'bk{col}', col, .3, 0, .45, coat=.5); r = .325
    for wx in (0, 1.06):
        ring(rubber, wx, .345, 0, r, .018, 48); ring(chrome, wx, .345, 0, r - .022, .008, 48); cyl(chrome, (wx, .345, -.045), (wx, .345, .045), .017, 12)
        for k in range(18): t = k * math.pi * 2 / 18 + spin; s = .02 * (-1) ** k; cyl(chrome, (wx + .015 * math.cos(t + .8), .345 + .015 * math.sin(t + .8), s), (wx + (r - .02) * math.cos(t), .345 + (r - .02) * math.sin(t), 0), .0011, 4)
        a0, a1 = (20, 200) if wx == 0 else (30, 165); tube(chrome, [(wx + (r + .035) * math.cos(math.radians(a)), .345 + (r + .035) * math.sin(math.radians(a)), 0) for a in range(a0, a1, 9)], .02, 6)
    P = dict(bb=(.44, .3), st=(.31, .78), hd=(.86, .84), hb=(.89, .7), rw=(0, .345), fw=(1.06, .345))
    tube(c, [(*P['hb'], 0), (.72, .52, 0), (.55, .37, 0), (*P['bb'], 0)], .02); tube(c, [(*P['hd'], 0), (.7, .64, 0), (.52, .5, 0), (.4, .47, 0)], .016); cyl(c, (*P['bb'], 0), (*P['st'], 0), .017); cyl(c, (*P['hb'], 0), (.852, .88, 0), .021)
    for s in (-.05, .05): cyl(c, (*P['bb'], s * .7), (*P['rw'], s), .009); cyl(c, (*P['st'], s * .3), (*P['rw'], s), .008); tube(c, [(.895, .69, s), (.96, .5, s), (1.06, .345, s)], .01)
    cyl(chrome, (*P['st'], 0), (.285, .88, 0), .012); slab(blackm, [(x + .27, y) for x, y in ((-.13, .9), (-.12, .945), (.02, .95), (.14, .935), (.15, .915), (.02, .905))], -.065, .065)
    tube(chrome, [(.855, .88, 0), (.845, 1.02, 0)], .012); tube(chrome, [(.66, 1.0, -.27), (.76, 1.03, -.25), (.86, 1.04, -.1), (.86, 1.04, .1), (.76, 1.03, .25), (.66, 1.0, .27)], .011)
    for s in (-1, 1): cyl(rubber, (.65, .998, s * .272), (.75, 1.028, s * .253), .016)
    ring(chrome, .44, .3, .06, .088, .005); box(c, .03, .385, .04, .46, .4, .075); box(c, .03, .3, .055, .46, .39, .062); cyl(lamp('hl', (255, 236, 196), 2.), (1.0, .7, 0), (1.03, .7, 0), .034, 16); cyl(chrome, (.94, .71, 0), (1.0, .7, 0), .036, 16)
    if legs:
        for q in (0, 1): t = .6 + q * math.pi + spin; x, y, s = .44 + .165 * math.cos(t), .3 + .165 * math.sin(t), .09 if q else -.09; cyl(chrome, (.44, .3, s * .8), (x, y, s * .8), .009); box(rubber, x - .045, y - .012, s - .04, x + .045, y + .012, s + .04)
        for a in (-.1, .1): tube(chrome, [(0, .345, a * .6), (.03, .02, a), (-.02, .008, a * 1.2)], .008)
    for x in (-.28, -.14, 0, .12): cyl(chrome, (x, .73, -.06), (x, .73, .06), .005, 6)
    for s in (-.06, .06): tube(chrome, [(.27, .74, s), (-.3, .73, s)], .006, 6); cyl(chrome, (-.2, .73, s), (0, .345, s), .005, 6)
    if basket:
        w = lambda y: (.0, .02 + .05 * (y - .74) / .24)[1]
        for y in (.74, .8, .86, .92, .98):
            e = w(y); q = [(.93 - e * .3, y, -.13 - e), (1.22 + e, y, -.13 - e), (1.22 + e, y, .13 + e), (.93 - e * .3, y, .13 + e), (.93 - e * .3, y, -.13 - e)]; tube(chrome, q, .0035 if y < .97 else .006, 6)
        for k in range(9): x = .93 + k * .036; [cyl(chrome, (x, .74, s * .15), (x + (k - 1) * .005, .98, s * .195), .0022, 5) for s in (-1, 1)]; z = -.14 + k * .035; cyl(chrome, (1.235, .74, z), (1.285, .98, z * 1.35), .0022, 5); cyl(chrome, (.93, .74, z), (1.235, .74, z), .0022, 5)

def wall(m, x0, x1, y0, y1, holes=(), th=.35):
    """A wall with openings (x, y, w, h)."""
    ys = sorted({y0, y1, *(min(max(v, y0), y1) for h in holes for v in (h[1], h[1] + h[3]))})
    for a, b in zip(ys, ys[1:]):
        c = x0
        for h in sorted(h for h in holes if h[1] < (a + b) / 2 < h[1] + h[3]):
            if h[0] > c: box(m, c, a, 0, h[0], b, th)
            c = h[0] + h[2]
        if c < x1: box(m, c, a, 0, x1, b, th)
glowc = {k: cloth('glow' + k, c, .75) for k, c in dict(pink=(236, 140, 150), warm=(236, 200, 150), green=(150, 196, 160)).items()}
@memo
def shine(name, rgb, e): return lamp(name, rgb, e)
def win(x, y, w, h, kind='dark', col='warm', frame=None):
    """A sliding window in an opening: its frame, sill and glass, and whatever is behind."""
    f = frame or alu; box(f, x - .03, y - .05, -.05, x + w + .03, y, .1); box(concrete, x - .06, y - .1, -.07, x + w + .06, y - .05, .05)
    for a, b, c, d in ((x, y, x + .045, y + h), (x + w - .045, y, x + w, y + h), (x, y + h - .045, x + w, y + h), (x, y, x + w, y + .05)): box(f, a, b, .06, c, d, .13)
    box(f, x + w / 2 - .03, y, .075, x + w / 2 + .03, y + h, .115)
    for a, z in ((x + .04, .09), (x + w / 2, .105)): quad(paneup, (a, y + .04, z), (w / 2 - .04, 0, 0), (0, h - .08, 0))
    def gather(m, a, b, z=.24):
        n = max(12, int((b - a) * 80)); v = []
        for i in range(n + 1): t = i / n; zz = z + .026 * math.sin(t * (b - a) * 62 + math.sin(t * 9 + x) * 1.4); v += [(a + (b - a) * t, y, zz), (a + (b - a) * t, y + h, zz + .004)]
        put(m, v, [(2 * i, 2 * i + 2, 2 * i + 3, 2 * i + 1) for i in range(n)])
    if kind == 'glow': gather(glowc[col], x + .03, x + w - .03); quad(shine('gl' + col, {'pink': (255, 170, 150), 'warm': (255, 206, 150), 'green': (190, 255, 200)}[col], 3.4), (x - .1, y - .1, .75), (w + .2, 0, 0), (0, h + .2, 0))
    elif kind == 'show':   # a thin curtain and one bare bulb far behind it: whoever stands between them is drawn on the cloth (play.py)
        gather(glowc[col], x + .03, x + w - .03); C_ = {'pink': (255, 150, 120), 'warm': (255, 196, 130)}[col]; box(cream, x - .9, y - 1.05, .3, x + w + .9, y - 1., 3.4)
        for dy, dz in ((0, 0),): [cyl(shine('bulb' + col, C_, 900.), (x + w * .5, y + h * .62, 3.0), (x + w * .5, y + h * .62 + .13, 3.0), .06, 14)]
        quad(shine('gl2' + col, C_, .55), (x - .5, y - .6, 3.3), (w + 1., 0, 0), (0, h + 1., 0))
    elif kind == 'curtain': gather({'warm': curtain2, 'pink': curtain, 'green': glowc['green']}[col], x + .03, x + w * .8); quad(sheet('lampw', (255, 190, 120), 2.4, .7, .9), (x - .3, y - .4, 1.6), (w + .6, 0, 0), (0, h + .9, 0))
    elif kind == 'blind':
        for k in range(int(h / .035)): box(cream, x + .05, y + .03 + k * .035, .2, x + w - .05, y + .034 + k * .035, .224, (.7, 0, 0))
        quad(sheet('lampc', (226, 240, 220), 2.6, .5, .9), (x - .3, y - .4, 1.2), (w + .6, 0, 0), (0, h + .9, 0))
    else: gather(curtain2, x + .03, x + w * .34); gather(curtain2, x + w * .72, x + w - .03); quad(blackm, (x - .3, y - .4, 1.6), (w + .6, 0, 0), (0, h + .9, 0))
def balcony(x, y, w, seed=0):
    r = random.Random(seed); box(dirtyc, x - .15, y - .24, -.62, x + w + .15, y - .14, 0); n = int((w + .3) / .1)
    for k in range(n + 1): box(steel, x - .15 + k * .1, y - .14, -.6, x - .138 + k * .1, y + .72, -.585)
    for yy in (y - .1, y + .72): box(steel, x - .16, yy, -.61, x + w + .16, yy + .03, -.575)
    tube(alu, [(x - .2, y + 1.3, -.4), (x + w + .2, y + 1.3, -.4)], .014, 8); cols = [cloth(f'wash{i}', c, .4) for i, c in enumerate(((220, 216, 204), (96, 126, 160), (206, 190, 150), (160, 60, 54)))]
    a = x - .05
    while a < x + w - .2:
        ww, hh = r.uniform(.22, .5), r.uniform(.4, .8); m = r.choice(cols); q = 14; v = []
        for i in range(q + 1):
            for j in range(7): v.append((a + ww * i / q, y + 1.29 - hh * j / 6, -.4 + .03 * math.sin(i * 1.1 + a * 9) * j / 6))
        put(m, v, [(i * 7 + j, i * 7 + j + 1, i * 7 + j + 8, i * 7 + j + 7) for i in range(q) for j in range(6)]); a += ww + r.uniform(.03, .1)
def ac(x, y): prop('exterior_aircon_unit', 'exterior_aircon_unit', (x, y + .02, -.24)); [box(steel, x + a - .02, y - .32, -.45, x + a + .02, y - .28, 0) for a in (-.28, .28)]; tube(putty, [(x + .36, y - .1, -.1), (x + .42, y - .3, -.05), (x + .42, y - 2.4, -.04)], .024, 8)

def front(w, H, n, door=None, stall=0., m=None, y=.1, mid=None, x=.1, tag=None):
    """The glass front of a shop: posts, rails, panes; the door's pane pushed open. With a tag every pane is a thing of its own (cl: tag and number), so walk.py can slide it."""
    m = m or alu; pw = (w - 2 * x) / n; box(m, x, H - .06, .02, w - x, H, .14); box(m, x, y, .02, w - x, y + .015, .14)
    if stall: box(tile if m is alu else beam, x, y, 0, w - x, y + stall, .12)
    for k in range(n):
        a = x + k * pw; z = .05 if k % 2 else .095
        if k == door: a -= pw * .78; z = .05 if (k - 1) % 2 == 0 else .095
        b = y + stall
        with let(cl=f'{tag}{k}' if tag else CUR['cl']):
            for p, q, r_, t in ((a, b, a + .045, H - .05), (a + pw - .045, b, a + pw, H - .05), (a, b, a + pw, b + (.12 if not stall else .05)), (a, H - .11, a + pw, H - .05)): box(m, p, q, z, r_, t, z + .033)
            if mid: box(m, a, mid, z, a + pw, mid + .035, z + .033)
            quad(pane, (a + .04, b + .05, z + .016), (pw - .08, 0, 0), (0, H - b - .15, 0))
def room(w, d, H, floor, wl, back=None, ceil=None):
    box(floor, .05, .06, .02, w - .05, .1, d); box(ceil or cream, 0, H, .02, w, H + .06, d); box(back or wl, 0, .1, d, w, H, d + .1); box(wl, 0, .1, .02, .05, H, d); box(wl, w - .05, .1, .02, w, H, d)
def bracket(x, y, z, w): [box(steel, x + a, y, z, x + a + .03, y + .05, z + .3) for a in (.12, w - .15)]
def office(x, z, w, h, seed, fl=3.1, cols=5, m=None, lit=.45, back=6., big=False):
    """A block further off: real openings, glass, rooms with their lights on, some gone home."""
    r = random.Random(seed); m = m or concrete; ww = w / cols
    with at(Fr((x, z), (1, 0))):
        holes = [(k * ww + ww * (.1 if big else .2), 1. + q * fl, ww * (.8 if big else .6), 1.5) for q in range(int((h - 1) / fl)) for k in range(cols)]
        wall(m, 0, w, 0, h, holes, .3); box(m, 0, 0, .3, .02, h, back); box(m, w - .02, 0, .3, w, h, back); box(m, 0, h, 0, w, h + .06, back); box(m, -.02, h, -.05, w + .02, h + .5, .15)
        fl_ = None
        for i, (a, b, c, d) in enumerate(holes):
            if b + d < 5: continue
            for q in range(3): box(alu, a + c * q / 2 - .025, b, .12, a + c * q / 2 + .025, b + d, .17)
            box(alu, a, b, .12, a + c, b + .05, .17); box(alu, a, b + d - .05, .12, a + c, b + d, .17); box(m, a - .05, b - .1, -.06, a + c + .05, b, .1)
            if i % cols == 0: fl_ = r.random() < lit * 1.4
            if fl_ and r.random() < .72: quad(pic(f'room{r.randrange(6)}', r.uniform(.5, 1.3)), (a - .05, b - .05, .5), (c + .1, 0, 0), (0, d + .1, 0))
            else: quad(blackg, (a, b, .2), (c, 0, 0), (0, d, 0))
            if r.random() < .16: box(putty, a + .1, b - .75, -.4, a + .85, b - .2, -.05)
