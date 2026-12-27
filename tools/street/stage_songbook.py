# Songbook: a case on the side wall, books face out, a lamp under every board (so every row is lit alike: css/songbook.css repeats plate-row under it), and P2: the table, an album open on it.
K0 = (-5.175, 14.4, 1.6, 0, .5); D = 1.35; H0 = 0.; CY = 1.6; K1 = (-5.63, 14.695, -90); W, Y1 = 1.4, 2.24; Y0 = Y1 - 1.28; MID = Y1 - .30625; LOOK = 48; PITCH = .25
P2 = dict(K=(-5.2, 15.25, 0, -90), D=1.15, W=1.3, Y0=-.58, Y1=.62, CY=0., H0=.80, MID=.335)
if WHAT == 'plate-row': Y1 = Y0; Y0 = Y1 - PITCH
if WHAT == 'plate-wood-2': P2.update(Y1=-.58, Y0=-1.18)
cut('*', (-4.30, -3.72, 14.10, 15.60, .12, 2.46), False); cut('*', (-5.95, -4.75, 14.95, 15.60, .11, 1.05))   # that stretch of shelf, and the little table
if not F: cut('*', (-6.4, -4.05, 14.03, 16.2, -3., .9))
src = (W_ / 'onbench.py').read_text(encoding='utf8'); part = lambda a, b: a + src.split(a, 1)[1].split(b, 1)[0]
exec(part('def loop(', 'def face('))
def build():   # x along the wall, y up from the shop's floor, z into the wall; the case's front at z 0
    pine = wood('case', (58, 30, 15), (126, 74, 38), (150, 3, 60), .4, .35, pores=.6); board = wood('caseb', (98, 54, 26), (176, 110, 58), (3, 150, 60), .62, .25, pores=.6); back = wood('caseg', (58, 32, 17), (104, 62, 34), (150, 3, 60), .6)
    face = wood('casef', (52, 27, 14), (104, 60, 31), (3, 150, 60), .66, .15, pores=.6)
    low = -4.6 if not F else .12; h = lambda v: v * 1000
    def slab(m, x0, y0, x1, y1, z0, z1, bev=1.2): plate(m, x0, y0, x1, y1, z0, z1)
    with at(T(0, 0, 0)):
        plate(back, -735, h(low), 735, 2240, 150, 160); [plate(pine, a, h(low), a + 26, 2240, -4, 158) for a in (-735, 709)]
        plate(face, -735, 1972, 735, 2240, 0, 24); plate(board, -735, 2216, 735, 2242, -14, 150); plate(board, -735, 1958, 735, 1976, -8, 150)   # the fascia the title is on
        glow = bpy.data.materials.new('strip'); glow.use_nodes = True; k = 0
        while 1.958 - PITCH * (k + 1) > low:
            y = 1958 - 250 * (k + 1); plate(board, -709, y, 709, y + 18, -2, 150); plate(board, -709, y, 709, y + 36, -14, -2)   # a board, with a lip that keeps the books on it
            k += 1
        for j in range(k + 1):   # a lamp behind the front edge of the board over every row
            y = 1.958 - PITCH * j; l = bpy.data.lights.new(f'over{j}', 'AREA'); l.shape = 'RECTANGLE'; l.size = 1.36; l.size_y = .02; l.energy = 9.; l.color = (1, .80, .56); o = bpy.data.objects.new(f'over{j}', l); S.collection.objects.link(o)
            p = CUR['X'] @ Vector((0, y - .012, -.03)); q = CUR['X'] @ Vector((0, y - .25, .12)); o.location = p; o.rotation_euler = (q - p).to_track_quat('-Z', 'X').to_euler(); o.visible_camera = False
            o.rotation_euler = Matrix((tuple((CUR['X'].to_3x3() @ Vector((1, 0, 0))).normalized()), tuple(((q - p).normalized()).cross((CUR['X'].to_3x3() @ Vector((1, 0, 0))).normalized()) * -1), tuple(-(q - p).normalized()))).transposed().to_euler()
    CUR['X'] = Matrix(((1, 0, 0, -5.2), (0, 0, -1, .80), (0, 1, 0, 15.25), (0, 0, 0, 1)))   # the table: x right, y away, z down
    oak = wood('tab', (64, 34, 18), (132, 80, 44), (3, 120, 50), .36, .35, pores=.7); leg = wood('tleg', (40, 22, 12), (84, 48, 26), (3, 150, 50), .5); lo = -580 if F else -2380; n = round((620 - lo) / 150)
    for i in range(n):
        with at(T(0, 0, rnd.uniform(0, .0003))): plate(oak, -745, lo + i * 150 + .25, 745, lo + i * 150 + 149.75, 0, 26)
    if F: [plate(leg, x - 28, y - 28, x + 28, y + 28, 26, 698) for x in (-690, 690) for y in (-520, 560)]; plate(leg, -690, -540, 690, -520, 26, 110); plate(leg, -690, 560, 690, 580, 26, 110)
    yel = plastic('pcl', (214, 150, 34), .35, .4); tip = wood('ptip', (150, 104, 60), (206, 160, 108), (3, 90, 50), .6); lead = plastic('lead', (30, 30, 32), .4)
    with at(T(-.548, .40, -.0042) @ Rt('Z', 9)):   # a pencil, for what the book has wrong
        tube(yel, [(0, -.088, 0), (0, .06, 0)], [.0036, .0036], 6); tube(tip, [(0, .06, 0), (0, .078, 0)], [.0036, .0012], 16); tube(lead, [(0, .0775, 0), (0, .083, 0)], [.0013, .0003], 12); tube(metal('fer', (200, 170, 90), .3), [(0, -.099, 0), (0, -.087, 0)], [.0038, .0038], 24); tube(plastic('rub', (206, 104, 96), .8), [(0, -.109, 0), (0, -.098, 0)], [.0035, .0036], 24)
    l = bpy.data.lights.new('over_t', 'AREA'); l.shape = 'RECTANGLE'; l.size = .7; l.size_y = 3.4; l.energy = 24.; l.color = (1, .84, .64); o = bpy.data.objects.new('over_t', l); S.collection.objects.link(o); o.location = (-5.2, 14.75, 2.30); o.visible_camera = False
