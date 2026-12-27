# Concerts: the club's long wall, papered with other people's bills (Ben's hang over them: js/concerts.js), and P2: the boards of a low stage at its foot, where a night's setlist lies.
K0 = (2.95, 14.35, 1.6, 50, .5); D = 1.39; H0 = 0.; CY = 1.5; K1 = (2.45, 15.85, 90); W, Y0, Y1 = 2.2, .13, 2.45; MID = 1.969; LOOK = 48
P2 = dict(K=(2.36, 16.38, 90, -90), D=1.6, W=1.5, Y0=-1.3, Y1=1.24, CY=0., H0=.13, MID=.912)
cut('*', (1.02, 3.72, 15.28, 17.22, -2.25, .055))   # the stairs: a stage lies over them now
src = (W_ / 'onbench.py').read_text(encoding='utf8'); part = lambda a, b: a + src.split(a, 1)[1].split(b, 1)[0]
exec(part('def card(', "shot('bench-card'")); exec(part('def strip(', 'def gaffer('))
def build():
    m = M('stg'); w = m.noise(1., 5, .65, (5, 60, 90)); s = m.noise(7., 8, .72); g = m.noise(1., 5, .8, (40, 40, 700)); worn = m.math('MULTIPLY', m.ramp(s, .53, .7), m.ramp(g, .4, .62)); FLAT.add(m.m)
    m.set(Base_Color=m.mix(worn, m.mix(m.ramp(m.noise(20., 6), .3, .7), srgb(20, 19, 20), srgb(38, 35, 35)), srgb(112, 84, 60)), Roughness=m.ramp(m.noise(12., 6, .7), .3, .7, .34, .62), Normal=m.bump(m.math('ADD', w, m.math('MULTIPLY', worn, -1.5)), .0004))
    CUR['X'] = Matrix(((0, -1, 0, 2.36), (0, 0, -1, .13), (1, 0, 0, 16.38), (0, 0, 0, 1)))   # x along the wall, y towards it, z down, on the floor
    N = 21
    for i in range(N):
        y = -1310 + i * 122.
        with at(T(0, 0, rnd.uniform(0, .0005)) @ Rt('Z', rnd.uniform(-.04, .04))): plate(m.m, -1090, y + .5, 880, y + 121.5, 0, 14)
    plate(blk, -1090, -1310, 880, 1260, 13, 30)
    for i, (x, y, a, c_) in enumerate(((-560, 330, 12, (230, 196, 60)), (590, -420, -24, (222, 84, 120)), (-610, -760, 50, (230, 196, 60)))):   # where somebody has to stand
        t = card(f'spk{i}', c_, tuple(int(v * .8) for v in c_), .2, .0002)
        with at(T(x * mm, y * mm, -.0009) @ Rt('Z', a)): strip(t, 46, 9, 3 + i, 1.); strip(t, 9, 46, 5 + i, .5, .5)
    for n, e, p, to, sz in (('over', 26., (2.7, 15.6, 2.42), (1.06, 15.9, 1.35), .25), ('over2', 34., (2.3, 17.1, 2.42), (2.2, 16.3, .1), .3)):   # a lamp on the bills and one on the stage
        k = bpy.data.lights.new(n, 'SPOT'); k.energy = e; k.color = (1, .80, .62); k.shadow_soft_size = sz / 2; k.spot_size = math.radians(112); k.spot_blend = 1.; o = bpy.data.objects.new(n, k); S.collection.objects.link(o); o.location = p; o.rotation_euler = (Vector(to) - o.location).to_track_quat('-Z', 'Y').to_euler(); o.visible_camera = False
