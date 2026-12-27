# Synth Lab: the synth you play stands to the left of where you come in, under the edge of that picture; the camera swings over to it and looks down. SHOP is lab-<id>: six bodies, one shape (css/synthlab.css has the same measures: everything in the page's px, .7 mm each, from the stage's top left).
Q = .7; TOP = 14.95; LX = -9.345; VAR = SHOP.split('-')[1]
K0 = (-8.25, 14.4, 1.6, 0, .47); K1 = (LX, TOP, 0, -90); D, W, CY, H0 = 1.2, 1560 * Q / 1000, 0., .84; Y1 = .30; Y0 = Y1 - 1540 * Q / 1000; MID = Y1 - .21875 * W
#        panel           head            line             cheeks (dark, light) or None for painted
BODY = dict(sl1=((30, 31, 33), (18, 18, 20), (226, 112, 40), ((52, 25, 13), (112, 60, 30))), fm2=((52, 38, 30), (26, 19, 16), (64, 170, 160), None),
            ad3=((58, 66, 72), (26, 30, 34), (222, 190, 90), ((22, 18, 16), (52, 42, 36))), wt4=((25, 42, 70), (13, 19, 32), (214, 214, 206), ((120, 84, 50), (184, 140, 92))),
            dr5=((74, 72, 66), (30, 30, 29), (214, 60, 40), None), vc6=((66, 24, 24), (28, 13, 13), (226, 190, 130), ((44, 22, 12), (92, 50, 26))))[VAR]
if WHAT == 'plate-metal': W, Y0, Y1 = 400 * Q / 1000, Y1 - 640 * Q / 1000, Y1 - 440 * Q / 1000   # a stretch of the panel alone: it's repeated where the window is narrow
cut('*', (-9.89, -8.79, 14.16, 15.30, .12, 1.2), False)
cut(('tilew',), (-10., -9.2, 13.9, 14.5, -.1, 2.9))   # the pillar by the door, behind you when you come in: it stood in front of the sequencer
if not F: cut('*', (-10.6, -7.2, 14.0, 15.60, -1., 2.0), False); HIDE = ('lab0', 'lab1', 'lab2')
def build():
    pan, head, line, cheek = BODY; X_ = lambda p: (p - 780) * Q; Y_ = lambda p: 300 - p * Q
    def slab(m, a, b, c_, d, z0, z1): plate(m, X_(a), Y_(d), X_(c_), Y_(b), z0, z1)
    paint = plastic('spanel', pan, .72, 0., .000012, .07); hd = plastic('shead', head, .66, 0., .00001, .07); st = plastic('sline', line, .4, .2, 0, .2); dark = plastic('sdark', (12, 12, 13), .6); felt = plastic('sfelt', (110, 18, 20), .95); silver = metal('sscrew', (176, 174, 168), .28)
    ck = wood('scheek', *cheek, (90, 3, 60), .34, .3, pores=.6, along='y') if cheek else plastic('scheek', tuple(int(v * .6) for v in pan), .4, .1)
    if WHAT == 'plate-metal': slab(paint, 0, 20, 1560, 912, 0, 4); return
    for a in (54, 1478): slab(ck, a, 14, a + 28, 918, -14, 92)
    slab(hd, 82, 20, 1478, 180, 0, 90); slab(st, 82, 180, 1478, 184, .3, 60); slab(paint, 82, 184, 1478, 664, 0, 90)
    slab(dark, 82, 664, 1478, 892, 26, 90); slab(felt, 200, 666, 1462, 671, 6, 26); slab(paint, 82, 668, 196, 890, 0, 26); slab(paint, 1464, 668, 1478, 890, 0, 26); slab(paint, 82, 890, 1478, 914, -2, 92)   # the keys' bed, the block the wheels are in, the lip
    for a in (98, 1462):
        for b in (34, 166, 198, 650): screw(X_(a), Y_(b), silver, 3.)
    for i in range(15): slab(dark, 640 + i * 20, 24, 652 + i * 20, 28, -.15, .3)   # it breathes at the back
    low = 1490 if VAR == 'dr5' else 1306   # the sequencer has a box of its own
    slab(paint, 82, 950, 1478, low, 2, 50); slab(hd, 82, 950, 1478, 953, 1.6, 50); slab(hd, 82, low - 3, 1478, low, 1.6, 50)
    for a in (92, 1468):
        for b in (962, low - 12): screw(X_(a), Y_(b), silver, 2.4)
    top = plastic('stop', (24, 23, 23), .55, 0., .00002, .5); n = 1600; slab(top, -40, 6, n, 1650, 52, 74)   # what it all stands on
    tube_ = metal('stube', (40, 40, 42), .35)
    with at(T(0, 0, 0)):
        for x in (-470, 470): plate(tube_, x - 16, -700, x + 16, 260, 74, 104)
        for x in (-470, 470):
            for y in (-660, 220): plate(tube_, x - 16, y - 16, x + 16, y + 16, 104, 730)
    wire = plastic('swire', (14, 14, 15), .5); a, b = X_(1300) * mm, Y_(950) * mm   # from the one to the other
    tube(wire, [(a, b - .002, .03), (a + .004, b + .012, .036), (a + .012, b + .022, .040), (a + .02, b + .030, .044)], [.003] * 4, 16)
    l = bpy.data.lights.new('over_s', 'AREA'); l.shape = 'RECTANGLE'; l.size = 1.5; l.size_y = .25; l.energy = 9.; l.color = (1, .95, .87); o = bpy.data.objects.new('over_s', l); S.collection.objects.link(o); o.location = (LX, 15.42, 2.35); o.rotation_euler = (math.radians(-30), 0, 0); o.visible_camera = False
