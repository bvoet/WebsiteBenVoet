# Kana: a low writing table you look straight down on, with felt, an inkstone and a brush (the sheets on it are the page's: css/kana.css), and the empty stretch of the side wall, where the chart hangs.
K0 = (5.55, 14.5, 1.58, 4, .5); D = .95; H0 = .62; CY = 0.; K1 = (5.2, 15.27, 0, -90); W, Y0, Y1 = .9, -.2, .19; MID = -.005; LOOK = 48
P2 = dict(K=(6.2, 15.2, 90), D=2.4, W=2.2, Y0=.02, Y1=2.12, CY=1.3, H0=.30, MID=1.64)
cut('*', (3.8, 6.4, 14.6, 15.95, .285, .8)); cut('*', (3.755, 3.86, 14.5, 16.18, .9, 2.3))   # the low desks by the door; the sheets on that wall you can't see when you come in
src = (W_ / 'onbench.py').read_text(encoding='utf8'); part = lambda a, b: a + src.split(a, 1)[1].split(b, 1)[0]
exec(part('def loop(', 'def face(')); exec(part('def cloth(', 'def planks('))
def build():   # x right, y ahead, z down, millimetres from the middle of the table top
    top = wood('ktop', (46, 24, 14), (104, 58, 32), (3, 160, 50), .34, .35, pores=.5); leg = wood('kleg', (38, 20, 12), (84, 46, 26), (3, 160, 50), .5)
    plate(top, -760, -330, 760, 330, 3, 40); [plate(leg, x - 26, y - 26, x + 26, y + 26, 40, 318) for x in (-700, 700) for y in (-280, 280)]; plate(leg, -700, -262, 700, -244, 40, 100)
    felt = cloth('felt', (20, 26, 48), (40, 50, 84), 900.); v, n = [], 70   # the mat under the paper, not quite flat
    for i in range(n + 1):
        for j in range(9):
            x = -372 + 744 * i / n; y = -186 + 366 * j / 8; e = max(0, abs(x) - 340) / 32; v.append((x * mm, (y + 1.4 * math.sin(i * .5 + j)) * mm, (.4 - .9 * math.sin(i * .31 + j * .8) * math.sin(i * .11) - 1.6 * e * e) * mm))
    put(felt, v, [(i * 9 + j, i * 9 + j + 1, i * 9 + j + 10, i * 9 + j + 9) for i in range(n) for j in range(8)]); plate(plastic('feltu', (16, 20, 36), .95), -371, -185, 371, 179, 1.6, 3)
    slate = plastic('slate', (40, 41, 46), .5, 0., .00012, .5); wet = plastic('inkw', (4, 4, 5), .05, 1., worn=0.); pot = plastic('porc', (226, 228, 226), .14, .8, worn=.1); red = plastic('paste', (186, 30, 22), .5, .2, .0004); bam = wood('bam', (150, 104, 54), (206, 160, 98), (2, 300, 90), .32, .3, pores=.25, along='y')
    with at(T(-312 * mm, 34 * mm, 0) @ Rt('Z', 3)):   # the inkstone: a slab with a slope down to a pool
        loft(slate, 72, 122, 9, [(0, 0), (0, 17, 2), (3, 18.5, 1), (7, 18.5, 1), (8.5, 15)], False); v = []; nx, ny = 24, 40
        for j in range(ny + 1):
            for i in range(nx + 1): a, b = i / nx * 2 - 1, j / ny; q = max(0, (b - .62) / .38); v.append(((a * 29) * mm, (-53 + 106 * b) * mm, -(15 - 9 * math.sin(min(1, q * 1.4) * math.pi / 2) + 1.5 * a ** 4) * mm))
        put(slate, v, [(j * (nx + 1) + i, j * (nx + 1) + i + 1, (j + 1) * (nx + 1) + i + 1, (j + 1) * (nx + 1) + i) for j in range(ny) for i in range(nx)]); k = 40
        put(wet, [(27 * math.copysign(abs(math.cos(t)) ** .6, math.cos(t)) * mm, (36 + 15.5 * math.copysign(abs(math.sin(t)) ** .7, math.sin(t))) * mm, -9.6 * mm) for t in (math.tau * i / k for i in range(k))], [tuple(range(k))])
    lathe(pot, round_([(21, 0), (23, 9, 3), (20, 13, 1.5), (18, 13, 1), (17, 9)]), -314, -82, 96); lathe(red, round_([(17.4, 9.4), (15, 10.4, 3), (6, 11, 3), (.01, 10.6)]), -314, -82, 64)
    lathe(pot, round_([(13, 0), (13, 5, 2), (9, 8.5, 2), (4, 6)]), 303, 66, 64)   # a rest, the brush lying in it
    with at(T(302 * mm, -20 * mm, -11 * mm) @ Rt('Z', -4)):
        P = lambda *l: [(0, y * mm, 0) for y, _ in l]; R = lambda *l: [q * mm for _, q in l]; h = ((-128, .4), (-127.6, 3.6), (-126, 4.3), (40, 4.6), (74, 5.2), (80, 5.6), (81, 5.2)); tube(bam, P(*h), R(*h), 24)
        t = ((80.5, 4.9), (88, 5.9), (98, 6.2), (110, 5.), (122, 2.7), (131, .9), (134, .1)); tube(plastic('hair', (24, 20, 19), .55, .1, .0004), P(*t), R(*t), 32); tube(plastic('cord', (150, 34, 26), .6), [(0, -127 * mm, 0), (2 * mm, -134 * mm, 2 * mm), (7 * mm, -140 * mm, 9 * mm), (3 * mm, -147 * mm, 10 * mm), (-2 * mm, -139 * mm, 9 * mm), (0, -128 * mm, 1 * mm)], .9 * mm, 10)
    k = bpy.data.lights.new('over', 'AREA'); k.energy = 4.5; k.color = (1, .88, .70); k.size = .3; o = bpy.data.objects.new('over', k); S.collection.objects.link(o); o.location = Vector((5.2 - .6, 15.27 + .45, H0 + .85)); o.rotation_euler = (Vector((5.2, 15.25, H0)) - o.location).to_track_quat('-Z', 'Y').to_euler(); o.visible_camera = False
