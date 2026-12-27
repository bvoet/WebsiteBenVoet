# The Fretboard: Ben's Thinline on a bench right under the window, below the picture you come in on; the camera looks down at its neck. js/fretboard.js draws the strings over the neck and the notes on it.
# 'fretboard-v' (stage_fretboard-v.py) is the same bench from the side, for a phone: the nut at the top. K2 is where the camera goes while a scale plays: low over the neck, the strings running away from it.
K0 = (7, 9.35, 1.6, -90, .5); D = .9; H0 = 1.02; CY = 0.; NZ = 9.308   # the nut in the shop; the strings' plane is the stage's own
K1 = (7.46, 9.1, -90, -90); W, Y0, Y1 = .64, -.15, .11; MID = 0.; K2 = dict(x=7.46, z=NZ + .10, h=H0 + .14, yaw=-180., pitch=-32., lens=950 / 1600 * 36, shift=0.)
def around():
    cut('*', (6.86, 7.8, 7.7, 8.36, .2, 2.0)); cut('*', (6.86, 7.8, 10.05, 10.3, .2, .9)); cut('*', (6.95, 7.85, 7.8, 10.1, .5, 1.45)); cut('*', (7.08, 7.84, 8.3, 9.9, .12, 1.95), False)   # what stood where the bench goes
around()
def build():
    CUR['X'] = Matrix(((0, 1, 0, 7.46), (0, 0, -1, H0), (-1, 0, 0, 9.1), (0, 0, 0, 1)))   # the bench stays where it is, whichever way the camera looks: x along the neck to the bridge, y to the treble side
    top = wood('benchtop', (58, 34, 20), (112, 70, 40), (2.4, 240, 60), .5, .2, pores=.4); felt = plastic('runner', (22, 58, 52), .95, tex=.0006, worn=.5); lead = plastic('leather', (70, 34, 20), .6, tex=.0003); sheet = plastic('sheet', (240, 231, 208), .85, tex=.00008, worn=.12)
    plate(top, -760, -330, 760, 300, 64, 104); plate(paint('leg', (30, 24, 22), .5, 0, .2, streak=False), -740, -310, 740, 280, 104, 160)
    v, n = [], 60   # a felt runner under it, not quite flat
    for i in range(n + 1):
        for j in (0, 1, 2, 3): x = -600 + 1340 * i / n; y = (-150, -148, 150, 152)[j] + 2.2 * math.sin(i * .9 + j) + 1.5 * math.sin(i * .31); v.append((x * mm, y * mm, (64 if j in (0, 3) else 60.5 - .8 * math.sin(i * .6 + j)) * mm))
    put(felt, v, [(i * 4 + j, i * 4 + j + 1, i * 4 + j + 5, i * 4 + j + 4) for i in range(n) for j in range(3)])
    plate(lead, -190, -44, -132, 44, 34, 61)   # a rest under the neck
    if SHOP == 'fretboard':   # a sheet of paper with the scale's name, its left edge lifting a little. On the stage's plane: x -222..-38, y 44..101 (css/fretboard.css)
        k = (D + .06) / D; v = []; n = 24
        for i in range(n + 1):
            for y in (44, 101): x = -222 + 184 * i / n; v.append((x * k * mm, y * k * mm, (60 - 5 * max(0, 1 - i / 7) ** 2 - .3) * mm))
        put(sheet, v, [(i * 2, i * 2 + 1, i * 2 + 3, i * 2 + 2) for i in range(n)])
    cable = plastic('cable', (17, 16, 16), .42, .15, worn=.1); brass_ = metal('slide', (206, 160, 84), .16, scr=.8); jr = random.Random(9)
    P = []   # a lead, coiled the way you do after a gig, its plug beside it
    for i in range(301): t = i / 300 * math.tau * 5; q = 41 + 5 * math.sin(t * .37 + 1) + 2 * math.sin(t * 1.7); P.append(((-168 + q * math.cos(t) + 3 * math.sin(t * .21)) * mm, (-106 + q * .93 * math.sin(t)) * mm, (56 - 9 * (i / 300) - 2 * math.sin(t * 2.3)) * mm))
    e = P[-1]; P += [(e[0] + 34 * mm * u * u, e[1] + 40 * mm * (u - .25 * u * u), e[2] + 4 * mm * u) for u in (k / 12 for k in range(1, 13))]; tube(cable, P, 3.1 * mm, 12)
    e = Vector(P[-1]); d_ = (e - Vector(P[-3])).normalized(); q_ = lambda *l: [tuple(e + d_ * k * mm) for k in l]; tube(cable, q_(-2, -1, 0, 20, 21, 21.5), [2 * mm, 4 * mm, 5.2 * mm, 5.2 * mm, 4.6 * mm, 1 * mm], 24); tube(metal('plug', (206, 200, 190), .18), q_(21, 42, 42.5, 43, 47, 50, 51), [q * mm for q in (3.1, 3.1, 2.4, 3.1, 3.1, 1.6, .2)], 24)
    v, f, n = [], [], 64   # a brass slide
    with at(T(150 * mm, -92 * mm, 49 * mm) @ Rt('Z', -24)):
        for q in ((-30, 10.6), (-29.2, 11.4), (29.2, 11.4), (30, 10.6), (29.4, 9), (-29.4, 9)): v += [(q[0] * mm, q[1] * math.cos(i * math.tau / n) * mm, q[1] * math.sin(i * math.tau / n) * mm) for i in range(n)]
        put(brass_, v, [(a * n + i, a * n + (i + 1) % n, ((a + 1) % 6) * n + (i + 1) % n, ((a + 1) % 6) * n + i) for a in range(6) for i in range(n)])
    with bpy.data.libraries.load(str(W_ / 'axe-natural.blend')) as (a, b): b.collections = ['axe']
    q = b.collections[0]; S.collection.children.link(q)
    X = Matrix(((1, 0, 0, 7.46), (0, 0, 1, NZ - .648), (0, -1, 0, H0 - .012), (0, 0, 0, 1)))   # its x (treble) into the shop, its top up, its head to the near wall
    bpy.context.view_layer.update()
    for o in q.objects:
        if o.type == 'MESH' and o.name.startswith('string'):   # over the neck they're drawn by the page, so they can bend
            bm = bmesh.new(); bm.from_mesh(o.data); [bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], plane_co=(0, 0, z_), plane_no=(0, 0, 1)) for z_ in (.148, .6484)]; bmesh.ops.delete(bm, geom=[f_ for f_ in bm.faces if .148 < f_.calc_center_median().z < .6484], context='FACES'); bm.to_mesh(o.data); bm.free()
        OLD.add(o)
    for o in q.objects:
        if o.parent is None: o.matrix_world = X @ o.matrix_world
    k = bpy.data.lights.new('over', 'AREA'); k.energy = 6; k.color = (1, .86, .68); k.size = .25; o = bpy.data.objects.new('over', k); S.collection.objects.link(o); o.location = Vector((7.46 + .5, 9.1 + .55, H0 + .85)); o.rotation_euler = (Vector((7.46, 9.05, H0)) - o.location).to_track_quat('-Z', 'Y').to_euler()
