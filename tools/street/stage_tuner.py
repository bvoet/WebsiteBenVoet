# The Tuner: the wall on the left, out of the picture you come in on. One big clock with nothing on its face (js/tuner.js draws the scale, the needle and the note on it) and six strings' worth of sound box on a bench under it.
K0 = (-7, 9.35, 1.6, 90, .5); D = 1.6; K1 = (-7.72, 9.31, 180); H0 = .87; CY = .45; W, Y0, Y1 = 2.2, -.08, .8
ped = paint('pedestal', (52, 38, 30), .4, 0, .3, streak=False, coat=.2); P = .06   # the plane: how far off the wall the faces and the box's front are
cut(('gold', 'blackg', 'walnut', 'chrome', 'redrim', 'face', 'card', 'blackm'), (-8.95, -6.6, 7.6, 7.85, .9, 2.42))   # the clocks that hung there
cut(('ped', 'pedestal', 'ply', 'red', 'walnut', 'chrome', 'gold', 'face', 'blackg', 'redrim', 'card'), (-7.47, -6.75, 7.65, 9.62, .09, 1.1))   # the case in the window: you'd look over it
# x, y (from the bench), radius, face, rim: js/clock-wall.js has the same list
CLOCKS = [(-322, 648, 92, 3, 0), (322, 610, 98, 0, 1), (-300, 432, 74, 2, 3), (330, 414, 66, 4, 4), (-520, 552, 104, 1, 2), (540, 682, 80, 5, 3), (556, 478, 96, 7, 0), (-505, 748, 66, 6, 4), (-720, 664, 88, 0, 1), (-700, 446, 82, 5, 0), (756, 590, 92, 2, 4), (740, 760, 58, 1, 2), (936, 668, 84, 3, 1), (930, 456, 72, 6, 3)]
RIM = lambda k: (gold, blackg, walnut, chrome, paint('redrim', (150, 30, 28), .25, 0, .1, coat=.5))[k]
def build():
    enamel = plastic('enamel', (246, 238, 214), .3, .35, worn=.1); top = wood('sounding', (150, 92, 44), (176, 114, 58), (2.2, 520, 90), .34, .35, pores=.18); rose = wood('rosebox', (40, 20, 12), (84, 44, 26), (8, 420, 100), .35, .3, pores=.6)
    bone = plastic('bone', (232, 222, 196), .3, worn=.35); nick = metal('nick', (214, 208, 196), .18); brass = metal('brass', (196, 150, 78), .24, scr=1.); felt = plastic('felt', (24, 70, 48), .9, tex=.0004)
    w = P * 1000   # the wall is that far behind the plane
    plate(ply, -1090, -42, 760, 0, -560, w); plate(ped, -1050, -770, 760, -42, -500, w)   # the bench, on from the one along the back
    # the big clock
    lathe(walnut, round_([(196, -w), (196, -6, 5), (191, 7, 5), (180, 5, 3), (174, 0, 1), (174, -3)]), 0, 562, 160); lathe(brass, round_([(174.5, -4), (174.5, 1.5, 1), (171, 1.5, 1), (170.5, -3)]), 0, 562, 160); lathe(enamel, [(172, -2.6), (60, -.6), (.01, 0)], 0, 562, 120)
    for x, y, q, f, k in CLOCKS:
        lathe(RIM(k), round_([(q, -w), (q, 4, 4), (q * .97, 9, 4), (q * .91, 5, 2), (q * .9, -1)]), x, y, 96); m = picture(f'blank{f}', ROOT / f'work/art/blank/face{f}.png', 0., rough=.45, coat=.8); n = 48
        put(m, [((x + math.cos(t) * q * .915) * mm, (y + math.sin(t) * q * .915) * mm, 0) for t in (i * math.tau / n for i in range(n))], [tuple(range(n))], [[(.5 + math.cos(i * math.tau / n) * .49, .5 + math.sin(i * math.tau / n) * .49) for i in range(n)]])
    # the box: a spruce front let into rosewood, a bone bridge at both ends, pins on the left and pegs on the right
    x0, x1, y0, y1 = -830, 830, 6, 326
    for q in ((x0, y0, x1, y0 + 17), (x0, y1 - 17, x1, y1), (x0, y0 + 17, x0 + 60, y1 - 17), (x1 - 60, y0 + 17, x1, y1 - 17)): plate(rose, *q, -5, w - 4)
    plate(top, x0 + 60, y0 + 17, x1 - 60, y1 - 17, 0, 8); [plate(felt, x - 22, 0, x + 22, y0, -4, w - 6) for x in (-740, 740)]
    for s in (-1, 1): plate(bone, s * 742 - 3, y0 + 21, s * 742 + 3, y1 - 21, -9, 1); plate(rose, s * 742 - 9, y0 + 20, s * 742 + 9, y1 - 20, -4, 1)
    for i in range(6):
        y = 286 - i * 48; lathe(nick, round_([(4.5, 0), (4.5, 9, 2), (3, 11, 1), (.01, 11.2)]), x0 + 26, y, 32)
        lathe(nick, round_([(7, 0), (7, 3, 1), (4, 4), (4, 15, 1), (.01, 15.2)]), x1 - 30, y, 40); plate(nick, x1 - 41, y - 3, x1 - 19, y + 3, -17, -10)
    # a shaded lamp over the bench, out of the picture
    q = bpy.data.lights.new('over', 'SPOT'); q.energy = 46; q.color = (1, .83, .6); q.spot_size = math.radians(88); q.spot_blend = .9; q.shadow_soft_size = .07; o = bpy.data.objects.new('over', q); S.collection.objects.link(o)
    a, b = CUR['X'] @ Vector((-.5, 1.16, -.95)), CUR['X'] @ Vector((.02, .36, 0)); a, b = Vector((a[0], a[2], a[1])), Vector((b[0], b[2], b[1])); o.location = a; o.rotation_euler = (b - a).to_track_quat('-Z', 'Y').to_euler()
