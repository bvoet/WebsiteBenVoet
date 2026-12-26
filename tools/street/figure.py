"""People for the street: a skeleton in a pose, dressed. trace.cpp blends the round cones of a
group into one soft surface and wrinkles the cloth. Metres for somebody of 1.70 m; x is the way
they face, y up, z to their right."""
import math

SKIN = (222, 172, 140)
# Hip, knee and ankle through one stride, in degrees, every tenth of it from the heel's landing
# (the usual curves of a gait lab).
HIP = [30, 25, 15, 5, -5, -11, -5, 10, 25, 32]
KNEE = [4, 16, 17, 10, 6, 14, 38, 60, 50, 18]
FOOT = [0, -5, 2, 6, 10, 4, -17, -8, 0, 1]


def curve(c, u):
    """Round and round through ten points, smoothly."""
    u = u % 1 * 10
    i, f = int(u), u % 1
    a, b, d, e = (c[(i + k) % 10] for k in (-1, 0, 1, 2))
    return b + .5 * f * (d - a + f * (2 * a - 5 * b + 4 * d - e + f * (3 * (b - d) + e - a)))


def bend(origin, ang, length):
    return (origin[0] + length * math.sin(ang), origin[1] - length * math.cos(ang))


def ik(a, b, l1, l2, way):
    """Where the joint between two bones goes; way 1 puts it forward."""
    dx, dy = b[0] - a[0], b[1] - a[1]
    d = min(l1 + l2 - .002, math.hypot(dx, dy))
    t = (l1 * l1 - l2 * l2 + d * d) / (2 * d)
    h = math.sqrt(max(0, l1 * l1 - t * t)) * way
    n = math.hypot(dx, dy)
    return (a[0] + dx / n * t - dy / n * h, a[1] + dy / n * t + dx / n * h)


THIGH, SHIN = .41, .40


def walking(ph):
    legs = []
    for q in (0, .5):
        u = ph + q
        h, k, f = (math.radians(curve(c, u)) for c in (HIP, KNEE, FOOT))
        kn = bend((0, 0), h, THIGH)
        an = bend(kn, h - k, SHIN)
        legs.append([(0, 0), kn, an, h - k + f])
    low = min(min(a[1] + y * math.cos(p) + x * math.sin(p) for x, y in ((-.055, -.08), (.15, -.085))) for _, _, a, p in legs)
    y = .005 - low
    legs = [[(x, yy + y) for x, yy in l[:3]] + [l[3]] for l in legs]
    arms = []
    for q in (0, .5):  # against the leg on the same side
        s = math.radians(-.75 * curve(HIP, ph + q + .02) + 6)
        el = bend((0, 0), s, .28)
        arms.append(((0, 0), el, bend(el, s + math.radians(16) + .35 * max(0, s), .25)))
    return {'hip': y, 'legs': legs, 'arms': arms, 'lean': .025, 'twist': .03 * math.sin(2 * math.pi * ph + .4)}


def standing(kind='hang', side=1):
    """The weight on one leg, the other a little bent."""
    y = .885
    legs = []
    for q in (-1, 1):
        an = (-.01, .085) if q == side else (.09, .085)
        legs.append([(0, y), ik((0, y), an, THIGH, SHIN, 1), an, 0])
    hands = {'hang': ((.05, -.52), (.03, -.52)), 'browse': ((.34, -.3), (.36, -.34)), 'read': ((.27, -.17), (.27, -.17)),
             'pocket': ((.07, -.45), (.07, -.45)), 'drink': ((.05, -.52), (.24, -.1)), 'phone': ((.06, -.5), (.08, .13)), 'count': ((.3, -.3), (.3, -.3))}[kind]
    arms = [((0, 0), ik((0, 0), h, .28, .25, -1), h) for h in hands]
    return {'hip': y, 'legs': legs, 'arms': arms, 'lean': .06 if kind in ('browse', 'read') else 0, 'twist': 0, 'nod': .035 if kind in ('browse', 'read') else 0, 'sway': .022 * side}


def sitting(hands):
    legs = [[(0, .885), (.41, .93), (.48, .54), 0] for _ in (0, 1)]
    return {'hip': .885, 'legs': legs, 'arms': [((0, 0), ik((0, 0), h, .28, .25, -1), h) for h in hands], 'lean': -.03, 'twist': 0}


def dancing(ph, kind=0):
    """One bar of a disco step, knees giving on every beat."""
    a = 2 * math.pi * ph
    y = .875 - .05 * abs(math.sin(a))
    fwd = .05 * math.sin(a + kind)
    feet = [(-.08, .085 + .05 * max(0, math.sin(a))), (.1, .085 + .05 * max(0, -math.sin(a)))]
    legs = [[(0, y), ik((0, y), f, THIGH, SHIN, 1), f, 0] for f in feet]
    if kind:
        hands = [(.2 + .1 * math.sin(a), .3 + .1 * math.cos(a)), (.24 - .1 * math.sin(a), .24 - .12 * math.cos(a))]
    else:
        hands = [(.32 + .08 * math.sin(a), -.12 + .14 * math.sin(a)), (.32 - .08 * math.sin(a), -.12 - .14 * math.sin(a))]
    return {'hip': y, 'legs': legs, 'arms': [((0, 0), ik((0, 0), h, .28, .25, -1), h) for h in hands], 'lean': .03 + fwd, 'twist': .05 * math.sin(a), 'sway': .035 * math.sin(a), 'nod': .02 * math.sin(2 * a)}


def shadow(w, h, look, pose, turn=0, scale=100, x=.5, foot=0.):
    """Somebody's outline (white on black, twice too large is fine): the same body, flat.
    scale: pixels a metre; x: where they stand; foot: metres their feet are below the edge."""
    from PIL import Image, ImageChops, ImageDraw
    out, cur = Image.new('L', (w, h)), []
    c, s = math.cos(turn), math.sin(turn)
    lines = []
    body(lines.append, lambda *_: 0, lambda a, b, z: (a * c + z * s, b, z * c - a * s), lambda n: (n[0] * c + n[2] * s, n[1], n[2] * c - n[0] * s), look, pose)
    groups = []
    for l in lines:
        t = l.split()
        if t[0] == 'g':
            groups.append(([float(v) for v in t[7:]] if t[6] == '1' else None, []))
        elif t[0] == 'p':
            groups[-1][1].append([float(v) for v in t[1:]])
    X = lambda px, py: (x * w + px * scale, h - (py - foot) * scale)
    for cut, parts in groups:
        im = Image.new('L', (w, h))
        d = ImageDraw.Draw(im)
        for ax, ay, _, ra, bx, by, _, rb, nx, ny, _, f in parts:
            for i in range(17):
                t = i / 16
                r, px, py = ra + (rb - ra) * t, ax + (bx - ax) * t, ay + (by - ay) * t
                ring = []
                for q in range(20):
                    u, v = r * math.cos(q * math.pi / 10), r * math.sin(q * math.pi / 10)
                    k = (u * nx + v * ny) * (f - 1)
                    ring.append(X(px + u + k * nx, py + v + k * ny))
                d.polygon(ring, fill=255)
        if cut and cut[1] < -.9:  # a hem
            d.rectangle((0, min(h, X(0, -cut[3])[1]), w, h), fill=0)
        out = ImageChops.lighter(out, im)
    return out


def body(emit, mat, T, D, look, pose, s=1.0):
    """emit(line) takes the scene's lines, mat(colour, noise) makes cloth, T and D put a point and a
    direction in the world."""
    fem = look.get('fem', False)
    hy = pose['hip']
    lean, tw, sway = pose['lean'], pose['twist'], pose.get('sway', 0)
    cx = lean
    nod = pose.get('nod', 0)
    hx = cx + .025 + nod
    up = hy - .885
    Y = lambda y: y + up

    def group(m, parts, k=.03, amp=0, fx=16, fy=6, cut=None):
        c = '0'
        if cut:
            (px, py, pz), n = cut
            w, p = D(n), T(px, py, pz)
            c = '1 %.4f %.4f %.4f %.5f' % (*w, sum(a * b for a, b in zip(w, p)))
        emit(f'g {m} {k * s:.4f} {amp * s:.5f} {fx / s:.2f} {fy / s:.2f} {c}')
        for q in parts:
            a, ra, b, rb = q[:4]
            n, f = q[4:] if len(q) > 4 else ((1, 0, 0), 1)
            emit('p ' + ' '.join('%.4f' % v for v in (*T(*a), ra * s, *T(*b), rb * s, *D(n), f)))

    X, UP, Z = (1, 0, 0), (0, 1, 0), (0, 0, 1)
    top, legs_, hair = mat(look['top'], .16), mat(look['legs'], .14), mat(look.get('hair', (20, 15, 15)), .2)
    skin, shoe = mat(look.get('skin', SKIN), .05), mat(look.get('shoes', (24, 20, 20)), 0)
    sh_z, hip_z = (.148, .082) if fem else (.172, .088)
    emit('b')

    # ── legs ──
    thick = .92 if fem else 1
    skirt = look.get('skirt')
    lp, sp = [], []
    for q, (h, k, a, p) in zip((-1, 1), pose['legs']):
        z = q * hip_z + sway
        za = q * hip_z * .8 + sway * .3
        zk = (z + za) / 2
        if skirt:
            lp += [((*h, z), .07, (*k, zk), .048), ((*k, zk), .047, (k[0] * .45 + a[0] * .55 - .012, k[1] * .55 + a[1] * .45, za), .046), ((k[0] * .45 + a[0] * .55 - .012, k[1] * .55 + a[1] * .45, za), .046, (*a, za), .03)]
        else:
            u = (a[0] - k[0], a[1] - k[1])
            u = (u[0] / SHIN, u[1] / SHIN)
            end = (a[0] + u[0] * .03, a[1] + u[1] * .03, za)
            group(legs_, [((0, hy + .03, -.05 + sway), .105, (0, hy + .03, .05 + sway), .105, X, .88), ((*h, z), .094 * thick, (*k, zk), .063 * thick), ((*k, zk), .063 * thick, (a[0] + u[0] * .06, a[1] + u[1] * .06, za), .051)], .035, .012, 15, 6, (end, (u[0], u[1], 0)))
        c, si = math.cos(p), math.sin(p)
        F = lambda x, y, dz=0: (a[0] + x * c - y * si, a[1] + x * si + y * c, za + dz)
        toe = min(0, -p) * .5
        sp.append([(F(-.042, -.05), .034, F(.06, -.052), .034), (F(.06, -.05), .036, F(.15, -.06 + max(0, toe)), .026), (F(-.02, 0), .036, F(-.02, -.045), .036), (F(0, -.01), .036, F(.08, -.045), .03)])
        if look.get('heels'):
            sp[-1].append((F(-.05, -.05), .016, F(-.055, -.078), .011))
    if skirt:
        group(mat(look.get('hose', (190, 142, 116)), .03), lp, .035)
    for q in sp:
        group(shoe, q, .02)
    if skirt:
        kz = [(p[0], p[1]) for _, p, *_ in pose['legs']]
        r = .78 if look.get('hem', .84) < .8 else 1  # under a coat
        parts = [((0, hy + .06, -.04 + sway), .105 * r, (0, hy + .06, .04 + sway), .105 * r, X, .9)]
        for q, (kx, ky) in zip((-1, 1), kz):
            parts.append(((0, hy, q * .06 + sway), .11 * r, (kx * .8, ky - .02, q * .07), .125 * r))
        group(legs_, parts, .13, .012, 22, 1.5, ((0, skirt, 0), (0, -1, 0)))

    # ── what they wear on top ──
    hem = look.get('hem', .84)
    coat = hem < .8
    S = lambda q: (cx + q * tw, Y(1.375), q * sh_z + sway * .4)
    w = .93 if fem else 1
    parts = [((cx + tw * -.7, Y(1.355), -sh_z * .78 + sway * .4), .062, (cx + tw * .7, Y(1.355), sh_z * .78 + sway * .4), .062),
             ((cx + .008, Y(1.26), -.062 * w + sway * .5), .124 * w, (cx + .008, Y(1.26), .062 * w + sway * .5), .124 * w, X, .84),
             ((cx * .6, Y(1.08), -.045 * w + sway * .8), .112 * w, (cx * .6, Y(1.08), .045 * w + sway * .8), .112 * w, X, .86),
             ((0, hy + .03, -.05 + sway), .122, (0, hy + .03, .05 + sway), .122, X, .9),
             ((cx - .01, Y(1.38), sway * .4), .066, (cx - .004, Y(1.44), sway * .4), .056)]
    if fem:
        parts.append(((cx + .06, Y(1.25), -.05), .062, (cx + .06, Y(1.25), .05), .062))
    for q, (h, k, *_) in zip((-1, 1), pose['legs']):
        e = min(.5 if hem > .8 else 9, (h[1] - hem) / max(.05, h[1] - k[1]))
        f = lambda t: (h[0] + (k[0] - h[0]) * t * .85, h[1] + (k[1] - h[1]) * t, q * (.055 + .015 * t) + sway * (1 - t))
        parts.append((f(0), .118, f(max(.15, e + .12)), .128 if coat else .114))
    group(top, parts, .085 if coat else .06, .015, 11, 7, ((0, hem, 0), (0, -1, 0)))
    if look.get('belt'):
        group(mat(look['belt'], .1), [((cx * .6, Y(1.045), -.045), .117, (cx * .6, Y(1.045), .045), .117, X, .87)], .01, 0, 1, 1, ((0, Y(1.02), 0), (0, -1, 0)))

    # ── arms and hands ──
    hold = look.get('hold')
    cuff = mat(look['cuff'], 0) if look.get('cuff') else None
    hands = []
    for q, (_, e, h) in zip((-1, 1), pose['arms']):
        o = S(q)
        el, ha = (o[0] + e[0], o[1] + e[1]), (o[0] + h[0], o[1] + h[1])
        inward = .1 if h[1] > -.42 else .012
        ze, zh = o[2] + q * .04, o[2] + q * (.045 - inward)
        a, b, c = (o[0], o[1] - .02, o[2]), (*el, ze), (*ha, zh)
        L = math.dist(b, c)
        u = tuple((c[i] - b[i]) / L for i in range(3))
        at = lambda t, dy=0, dz=0: (c[0] + u[0] * t, c[1] + u[1] * t + dy, c[2] + u[2] * t + dz)
        group(top, [(a, .061 * w, b, .05 * w), (b, .05 * w, at(-.012), .038)], .03, .012, 15, 10)
        if cuff:
            group(cuff, [(at(-.02), .034, at(.008), .034)], .01)
        curl = (.018, -.012) if h[1] > -.42 else (.02, -.008)
        group(skin, [(at(0), .024, at(.055), .031, Z, .6), (at(.055), .028, (at(.105)[0] + curl[0], at(.105)[1] + curl[1], at(.105)[2]), .017, Z, .75), (at(.02), .014, (at(.07)[0] + .026, at(.07)[1], at(.07)[2] - q * .01), .011)], .018)
        hands.append((at(.08), zh))

    # ── the head ──
    H = lambda x, y, z=0: (hx + x, Y(y) - nod * .35, z + sway * .3)
    j = .9 if fem else 1
    group(skin, [((cx - .006, Y(1.385), sway * .4), .053 * j, H(-.016, 1.53), .05 * j),
                 (H(-.022, 1.612, -.006), .083, H(.012, 1.618, .006), .08),
                 (H(.034, 1.585), .06, H(.047, 1.535), .044, Z, .95),
                 (H(-.004, 1.55, -.032), .038, H(.056, 1.51, -.008), .024 * j), (H(-.004, 1.55, .032), .038, H(.056, 1.51, .008), .024 * j),
                 (H(.066, 1.606, -.026), .02, H(.066, 1.606, .026), .02),
                 (H(.084, 1.588), .009, H(.103, 1.559), .0125), (H(.092, 1.556, -.009), .008, H(.092, 1.556, .009), .008)], .026)
    for q in (-1, 1):
        group(skin, [(H(-.008, 1.594, q * .079), .017, H(-.012, 1.566, q * .075), .011, Z, .5)], .01)
        group(mat((28, 20, 20), 0), [(H(.0815, 1.589, q * .024), .0062, H(.075, 1.588, q * .04), .0052, UP, .75)], .004)
        group(hair, [(H(.0855, 1.609, q * .018), .0048, H(.074, 1.611, q * .047), .0036)], .004)
    group(mat((176, 84, 80) if fem else (190, 124, 104), 0), [(H(.0905, 1.532, -.014), .0062, H(.0905, 1.532, .014), .0062, UP, .8)], .004)

    style = look.get('style', 'short')
    if style != 'bald':
        fringe = 1.632 if style in ('bob', 'long', 'fringe') else 1.652
        n = (.79, -.613, 0)
        group(hair, [(H(-.03, 1.622), .094, H(.016, 1.634), .0875), (H(-.052, 1.575, -.03), .05, H(-.052, 1.575, .03), .05), (H(-.02, 1.66, -.03), .06, H(.02, 1.665, .02), .055)], .03, .007, 55, 16, (H(.082, fringe), n))
        if style == 'bob' or style == 'long':
            low = 1.475 if style == 'bob' else 1.3
            group(hair, [(H(-.052, 1.6), .078, H(-.062, low + .03), .062, X, .85)] + [(H(-.022, 1.615, q * .058), .04, H(-.022 if style == 'bob' else -.04, low + .02, q * .068), .032) for q in (-1, 1)], .05, .007, 60, 5)
        if style == 'bun':
            group(hair, [(H(-.105, 1.665), .042, H(-.11, 1.665), .042)], .02, .005, 60, 20)
    if style == 'cap':
        c = mat(look['cap'], .1)
        group(c, [(H(-.026, 1.665, 0), .1, H(.01, 1.665, 0), .1, UP, .72)], .02, .003, 14, 14, (H(0, 1.655), (0, -1, 0)))
        group(c, [(H(.07, 1.657, -.02), .05, H(.075, 1.657, .02), .05, UP, .22)], .02)

    # ── collar, shirt and tie; glasses ──
    if look.get('shirt'):
        group(mat(look['shirt'], .04), [((cx + .075, Y(1.4), sway * .4), .034, (cx + .1, Y(1.24), sway * .5), .012, X, .8), ((cx - .004, Y(1.415), sway * .4), .06, (cx + .004, Y(1.44), sway * .4), .057)], .02)
        if look.get('tie'):
            group(mat(look['tie'], 0), [((cx + .1, Y(1.405), sway * .4), .012, (cx + .112, Y(1.25), sway * .5), .014, X, .5)], .01)
    if look.get('scarf'):
        group(mat(look['scarf'], .2), [((cx - .01, Y(1.41), -.025), .072, (cx + .015, Y(1.42), .025), .07, UP, .62), ((cx + .085, Y(1.4), .03), .034, (cx + .125, Y(1.2), .04), .036, X, .6)], .03, .009, 20, 20)
    if look.get('glasses'):
        g = mat((26, 22, 22), 0)
        for q in (-1, 1):
            pts = [H(.096 - .006 * abs(math.cos(t)), 1.588 + .018 * math.sin(t), q * .031 + .021 * math.cos(t)) for t in [i * math.pi / 5 for i in range(10)]]
            group(g, [(pts[i], .0026, pts[(i + 1) % 10], .0026) for i in range(10)] + [(H(.088, 1.594, q * .053), .0026, H(-.01, 1.6, q * .08), .0026)], .002)
    if hold == 'book':
        group(mat(look.get('book', (186, 60, 50)), .05), [((hands[0][0][0] + .05, hands[0][0][1] + .05, -.05), .06, (hands[0][0][0] + .05, hands[0][0][1] + .05, .05), .06, (.7, .7, 0), .18)], .01)
    if hold == 'record':
        group(mat(look.get('book', (240, 200, 90)), .05), [((hands[0][0][0] + .1, hands[0][0][1] + .12, -.06), .11, (hands[0][0][0] + .1, hands[0][0][1] + .12, .06), .11, (.93, .36, 0), .06)], .01)
    if hold == 'glass':
        group(mat((226, 170, 70), 0), [((hands[1][0][0] + .03, hands[1][0][1] - .03, hands[1][1]), .03, (hands[1][0][0] + .03, hands[1][0][1] + .06, hands[1][1]), .033)], .01)
    if look.get('strap'):
        c = mat(look['strap'], .1)
        group(c, [((-.03, Y(.93), .2), .085, (.03, Y(.93), .2), .085, Z, .42)], .02, .003)
        group(c, [((cx * .5 + .0, Y(1.0), .2), .009, (cx, Y(1.425), .115), .009), ((cx, Y(1.425), .115), .009, (cx - .06, Y(1.38), .1), .009)], .01)
    return hands
