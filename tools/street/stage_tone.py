# Tone Match: a combo on its cabinet with a pedal board against it, on the floor below the picture you come in on; the camera goes down to it. Blank panel, tape, paper and board: css/tone.css puts the knobs, the words and the pedals there.
# 'tone-v' (stage_tone-v.py) is a narrow one, for a phone. Everything in millimetres from the floor and the middle.
V = SHOP.endswith('-v'); K0 = (8.25, 14.4, 1.6, 0, .4); D = 1.25; H0 = .10; CY = .34 if V else .30; K1 = (8.75, 14.25, 0); W = 1.62 if V else 1.5; Y0, Y1 = (-.11, .60) if V else (-.09, .56)
cut('*', (8.0, 9.75, 14.3, 16.05, .105, 1.02)); cut('*', (8.3, 9.83, 14.3, 15.6, .105, 1.2))   # and the amp the camera would go through
src = (W_ / 'onbench.py').read_text(encoding='utf8'); part = lambda a, b: a + src.split(a, 1)[1].split(b, 1)[0]
exec(part('def loop(', 'def face(')); exec(part('def cloth(', 'def planks(')); exec(part('def card(', "shot('bench-card'")); exec(part('def screw(', "blk = plastic"))
def near(q): k = (D - q) / D; return T(0, CY, 0) @ Matrix.Diagonal((k, k, 1, 1)) @ T(0, -CY, 0) @ T(0, 0, -q)   # so much nearer the camera, and still in the same place on the stage
def build():
    w = 170 if V else 430; B, TO, PY, CLO = (16, 570, 384, 146) if V else (23, 520, 397, 239); BO = 130 if V else 216; P1 = TO - B
    m = M('tolv'); v = m.n('TexVoronoi'); v.inputs['Scale'].default_value = 620.; m.l(m.world((1, 1, .8)), v.inputs['Vector']); FLAT.add(m.m); d = m.noise(9., 6, .7); tol = m.set(Base_Color=m.mix(m.ramp(d, .4, .75, 0, .7), srgb(204, 188, 152), srgb(150, 126, 88)), Roughness=.52, Normal=m.bump(m.math('ADD', v.outputs[0], m.math('MULTIPLY', m.noise(300., 4), .7)), .0007))
    clo = cloth('oxb', (44, 13, 11), (112, 38, 28), 560.); gold_ = metal('pipe_', (206, 160, 84), .24, scr=.8); pan = metal('pan', (52, 44, 38), .36, (6, 6, 1400), .7); cor = plastic('crn', (19, 17, 16), .3, .3); brass = metal('brs', (196, 150, 78), .24, scr=1.); nick = metal('nck', (205, 200, 190), .16); rub = plastic('rub', (18, 18, 19), .7)
    def case(y0, y1, deep):
        h = y1 - y0; cy = (y0 + y1) / 2; loft(tol, 2 * w, h, 11, [(0, -deep), (0, 12, 6), (5, 14, 3), (B - 4, 14, 3), (B, 10), (B, -8)], False, 0, cy); plate(blk, -w + 8, y0 + 8, w - 8, y1 - 8, 12, deep)
        for x in (-1, 1):
            for y in (y0, y1):
                s = 1 if y == y0 else -1; loft(cor, 34, 34, 9, [(0, -28), (0, 14, 5), (6, 17.4, 3), (10, 17.6)], True, x * (w - 14), y + s * 14)
                with at(T(0, 0, -.0176)): screw(x * (w - 15), y + s * 15, brass, 3)
    def front(y0, y1): loft(clo, 2 * (w - B), y1 - y0, 1, [(0, -8), (.5, -6)], True, 0, (y0 + y1) / 2); loft(gold_, 2 * (w - B), y1 - y0, 1, [(0, -8), (0, 0, 1.6), (4, 0, 1.6), (4.6, -6)], False, 0, (y0 + y1) / 2)
    case(BO, TO, 250); front(CLO, PY - 1); loft(pan, 2 * (w - B), P1 - PY, 2, [(0, -5), (0, -.4, .3), (.8, 0)], True, 0, (P1 + PY) / 2)
    case(14, BO - 6, 270); front(14 + B, BO - 6 - B)
    for x in (-w + 60, w - 60): plate(rub, x - 14, BO - 6, x + 14, BO, 10, 40); plate(rub, x - 14, 0, x + 14, 14, 10, 40)
    for y in (PY + 7, P1 - 7):
        for x in (-w + B + 7, w - B - 7): screw(x, y, brass, 2.4)
    if not V:   # the lamp and the way in, at the end of the panel
        lathe(nick, round_([(9, 0), (9, 3, 1), (6.6, 4.4, .4), (6.4, 2)]), 390, 462, 48); lathe(lamp('jewel', (255, 50, 26), 9), round_([(6.4, 2), (5.6, 5.5, 2), (.01, 7.5)]), 390, 462, 48)
        lathe(nick, round_([(10, 0), (10, 2.4, .6), (6.4, 3, .4), (5, 2)]), 390, 426, 6); lathe(blk, [(5, 2), (.01, 2)], 390, 426, 40)
    n = 40; q = plastic('hndl', (30, 24, 20), .42, 0., .00006); v = []; k = 14; L = 60 if V else 96   # the handle on top
    for i in range(n + 1):
        u = 2 * i / n - 1; y = TO + 20 * (1 - abs(u) ** 3.4)
        for j in range(k): a = math.tau * j / k; v.append((L * u * mm, (y + 5 * math.sin(a)) * mm, (110 + 13 * math.cos(a)) * mm))
    put(q, v, [(i * k + j, i * k + (j + 1) % k, (i + 1) * k + (j + 1) % k, (i + 1) * k + j) for i in range(n) for j in range(k)])
    # what you write on: painter's tape, torn off, and a sheet of paper
    m = M('ptape'); FLAT.add(m.m); cr = m.noise(1., 5, .7, (900, 900, 60)); tape = m.set(Base_Color=m.mix(m.ramp(m.noise(26., 5), .3, .75), srgb(242, 228, 186), srgb(222, 202, 150)), Roughness=.62, Normal=m.bump(cr, .00022))
    def strip(x0, y0, x1, y1, tilt=0., z=-4.6):
        r_ = random.Random(x0 * 7 + y0); n = 26; L, R = [], []
        for i in range(n + 1): y = y0 + (y1 - y0) * i / n; L.append((x0 + r_.uniform(-1.6, 1.6), y)); R.append((x1 + r_.uniform(-1.6, 1.6), y))
        c_ = ((x0 + x1) / 2, (y0 + y1) / 2); f = 60; v = []
        with near(0) if 0 else at(T(c_[0] * mm, c_[1] * mm, 0) @ Rt('Z', tilt) @ T(-c_[0] * mm, -c_[1] * mm, 0)):
            for i in range(n + 1):
                for j in range(f + 1): t = j / f; v.append(((L[i][0] + (R[i][0] - L[i][0]) * t) * mm, L[i][1] * mm, (-z - .5 - .35 * math.sin(t * 31 + i * .2) * math.sin(t * 7)) * mm))
            put(tape, v, [(i * (f + 1) + j, i * (f + 1) + j + 1, (i + 1) * (f + 1) + j + 1, (i + 1) * (f + 1) + j) for i in range(n) for j in range(f)])
    if V: strip(-148, 326, 148, 366, .25); strip(-148, 154, 148, 190, -.3); px0, px1, py0, py1 = -140, 140, 200, 288
    else: strip(-390, 345, 70, 383, .2); strip(-390, 254, 30, 288, -.25); px0, px1, py0, py1 = 130, 395, 247, 382
    pw, ph = px1 - px0, py1 - py0; v = []; nx, ny = 40, 24
    for j in range(ny + 1):
        for i in range(nx + 1): x, y = i / nx, j / ny; lift = 13 * max(0, 1 - ((1 - x) * 3.2 + y * 2.6)) ** 2 + 5 * max(0, 1 - (x * 4 + y * 4)) ** 2 + .8 * math.sin(x * 5 + y * 3) + .8; v.append(((px0 + x * pw) * mm, (py0 + y * ph) * mm, (5 - lift) * mm))
    put(card('note', (248, 243, 230), (238, 230, 210), .2, .00012), v, [(j * (nx + 1) + i, j * (nx + 1) + i + 1, (j + 1) * (nx + 1) + i + 1, (j + 1) * (nx + 1) + i) for j in range(ny) for i in range(nx)])
    a, b = px0 + pw * .5 - 26, py1 - 6; strip(a, b, a + 52, b + 15, 2., -2.6)
    # the board: painted ply with hook-and-loop on it, stood up against the cabinet
    h = 114 if V else 190; bw = 340 if V else 800
    with at(near(.044)):
        loft(paint('brd', (22, 21, 22), .45, 0, .3, streak=False), bw, h, 7, [(0, -26), (0, 0, 2.5), (9, 0, 1), (10, -2)], False, 0, 6 + h / 2)
        m = M('loop'); FLAT.add(m.m); n1 = m.noise(1500., 4, .8); n2 = m.noise(40., 5); loft(m.set(Base_Color=m.mix(m.ramp(n1, .3, .7), srgb(20, 20, 22), srgb(58, 57, 60)), Roughness=.95, Sheen_Weight=.5, Normal=m.bump(m.math('ADD', n1, m.math('MULTIPLY', n2, .3)), .0009)), bw - 18, h - 18, 2, [(0, -3), (.5, -2)], True, 0, 6 + h / 2)
    k = bpy.data.lights.new('over', 'AREA'); k.energy = 9; k.color = (1, .86, .68); k.size = .35; o = bpy.data.objects.new('over', k); S.collection.objects.link(o); o.location = Vector((8.75 - .55, 14.65, H0 + 1.15)); o.rotation_euler = (Vector((8.75, 15.5, H0 + .3)) - o.location).to_track_quat('-Z', 'Y').to_euler(); o.visible_camera = False; o.visible_glossy = False   # or the shop's chrome mirrors it
