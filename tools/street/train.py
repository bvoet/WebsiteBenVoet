"""The train behind the roofs, in layers that slide past each other as it goes by. blender -b -P train.py -- [spp] [only]
Every carriage (cab, a, b) from the side and from 20 degrees below, as you see it from the street: out/tr/<car>-<layer>.exr
sky: its outside by the sky's light; lamp: the same by its own; near: who sits and stands by these windows; far: ceiling, straps and the other side; tail: the cab with its red lamps."""
import sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent))
import bpy
for o in list(bpy.data.objects): bpy.data.objects.remove(o)
from things import *
A = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []; SPP = int(A[0]) if A else 128; ONLY = A[1].split(',') if len(A) > 1 else None
O = ROOT / 'work/out/tr'; O.mkdir(parents=True, exist_ok=True); L = 19.2; TILT = math.radians(20); PPM = 88; WIN = (19.6, -.55, 5.2)
org = paint('org', (214, 78, 24), .3, 0, .75, coat=.5); grey = paint('grey', (142, 144, 140), .55, .1, .9); under = paint('under', (30, 27, 25), .8, 0, .9); rub = paint('rub', (14, 14, 15), .5, 0, .4); sash = paint('sash', (176, 178, 176), .3, .95, .4)
wallp = paint('cw', (204, 200, 176), .45, 0, .15, streak=False); ceil_ = paint('cc', (222, 220, 206), .5, 0, .12, streak=False); bench = cloth('bn', (46, 70, 110), .12); pole = paint('pole', (190, 190, 186), .2, 1, .1, streak=False)
coats = [cloth(f'ct{i}', q, .1) for i, q in enumerate(((26, 28, 38), (64, 56, 46), (30, 30, 32), (96, 92, 84), (70, 34, 36), (38, 52, 46), (150, 142, 124)))]; skin = paint('sk', (196, 146, 114), .5, 0, 0, streak=False); hairs = [paint(f'hr{i}', q, .45, 0, 0, streak=False) for i, q in enumerate(((13, 11, 11), (30, 22, 18), (96, 94, 92)))]
tubes = lamp('tb', (236, 244, 228), 15); white = lamp('wh', (255, 236, 196), 160); red_ = lamp('rd', (255, 26, 12), 60); dest = lamp('ds', (255, 246, 220), 3)
pane_ = glass('tp', .5); night = paint('nt', (5, 6, 10), .1, 0, 0, streak=False)
ads = [pic(p.stem, .04) for p in sorted(ART.glob('poster*.png'))[:10]] or [wallp]
def person(r, x, z, st, face):
    """Head, hair, shoulders; standing ones hold a strap. face: -1 looks out of this window, 1 away from it."""
    y = (2.52 if st else 2.13) + r.uniform(-.09, .06); k = r.uniform(.94, 1.05); c = r.choice(coats); h = r.choice(hairs[:2] * 3 + hairs[2:]); tw = r.uniform(-.7, .7); woman = r.random() < .4
    with at(T(x, y, z) @ Rt('Y', math.degrees(tw) + (180 if face > 0 else 0)) @ T(0, 0, 0)):
        def egg(m, c_, s, n=14):
            v, f = [], []
            for i in range(n + 1):
                a = math.pi * i / n
                for j in range(n * 2): b = math.pi * j / n; v.append((c_[0] + s[0] * math.sin(a) * math.cos(b), c_[1] + s[1] * math.cos(a), c_[2] + s[2] * math.sin(a) * math.sin(b)))
            f = [(i * 2 * n + j, i * 2 * n + (j + 1) % (2 * n), (i + 1) * 2 * n + (j + 1) % (2 * n), (i + 1) * 2 * n + j) for i in range(n) for j in range(2 * n)]; put(m, v, f)
        nod = r.choice((0, 0, 14, 26)) if not st else r.choice((0, 0, 10))
        with at(T(0, -.12, 0) @ Rt('X', nod) @ T(0, .12, 0)):
            egg(skin, (0, 0, -.004), (.074 * k, .112 * k, .092 * k)); egg(skin, (0, -.02, -.098), (.012, .02, .016)); [egg(skin, (s * .076, -.012, .004), (.012, .028, .018)) for s in (-1, 1)]
            egg(h, (0, .034, .022), (.084 * k, .098 * k, .095 * k)); egg(h, (0, .07, -.035), (.07, .05, .06))
            if woman: egg(h, (0, -.06, .045), (.09, .13, .062))
            tube(skin, [(0, -.07, .012), (0, -.17, .022)], [.05, .058], 14)
        egg(c, (0, -.33, .02), (.215 * k, .165, .125)); tube(c, [(0, -.3, .02), (0, -.6, .02), (0, -1.0, .02)], [.17, .185, .17], 18)
        for s in (-1, 1):
            if st and s == r.choice((-1, 1)): tube(c, [(s * .19, -.24, .02), (s * .25, -.05, -.06), (s * .2, .2, -.1)], [.06, .05, .042], 12); egg(skin, (s * .2, .245, -.1), (.035, .045, .035))
            else: tube(c, [(s * .19, -.24, .02), (s * .245, -.5, .0), (s * .19, -.7, -.12)], [.062, .055, .045], 12)
        if not st and r.random() < .35: box(cream, -.17, -.58, -.34, .17, -.34, -.33, (.35, 0, 0))   # a newspaper
def car(kind):
    r = random.Random(dict(cab=3, a=8, b=21)[kind]); D = [2.35 + i * 4.83 for i in range(4)]; x0 = .1; x1 = L - .1; bays = []; x = 1.75 if kind == 'cab' else .42
    for a in D: bays.append((x, a - .14)); x = a + 1.44
    bays.append((x, x1 - .32)); bays = [(a, b) for a, b in bays if b - a > .4]
    holes = [(a + s, 1.78, .5, .98) for a in D for s in (.1, .7)]; units = []
    for a, b in bays:
        n = max(1, round((b - a) / 1.42)); units += [(a + (b - a) * i / n + .06, 1.74, (b - a) / n - .12, 1.0) for i in range(n)]
    cabw = [(.42, 1.86, .5, .78), (1.12, 1.86, .42, .84)] if kind == 'cab' else []
    with let(cl=1):   # the outside
        wall(org, x0, x1, .92, 3.12, holes + units + cabw, .07)
        for y, d in ((1.62, .012), (3.08, .03), (.95, .015)): box(org if y != 3.08 else grey, x0, y, -d, x1, y + .035, 0)
        for i in range(8):   # the roof curves away
            a0, a1 = i / 8 * 1.35, (i + 1) / 8 * 1.35; f = lambda a: (3.12 + .5 * math.sin(a), .62 * (1 - math.cos(a))); (ya, za), (yb, zb) = f(a0), f(a1); put(grey, [(x0, ya, za), (x1, ya, za), (x1, yb, zb), (x0, yb, zb)], [(0, 1, 2, 3)])
        box(grey, x0, 3.58, .5, x1, 3.64, 2.3)
        for a in D:   # doors: a step back, a seam, rubber, a rail to run in
            for q in (.0, .65, 1.3): box(rub, a + q - .012, .98, -.004, a + q + .012, 3.0, .03)
            box(sash, a - .06, .93, -.03, a + 1.36, .965, .05); box(grey, a - .08, 3.0, -.03, a + 1.38, 3.04, 0); box(sash, a + .55, 1.45, -.012, a + .6, 1.6, 0); box(sash, a + .7, 1.45, -.012, a + .75, 1.6, 0)
        for q in holes: [box(rub, *b) for b in ((q[0] - .02, q[1] - .02, -.004, q[0] + q[2] + .02, q[1] + .005, .03), (q[0] - .02, q[1] + q[3] - .005, -.004, q[0] + q[2] + .02, q[1] + q[3] + .02, .03), (q[0] - .02, q[1], -.004, q[0] + .005, q[1] + q[3], .03), (q[0] + q[2] - .005, q[1], -.004, q[0] + q[2] + .02, q[1] + q[3], .03))]
        for q in units + cabw:   # two sashes, the lower one in front, some let down a hand's breadth
            X0, Y0, X1, Y1 = q[0], q[1], q[0] + q[2], q[1] + q[3]; o_ = r.choice((0, 0, 0, .12)) if q in units else 0
            for b in ((X0, Y0, X1, Y0 + .04), (X0, Y1 - .035, X1, Y1), (X0, Y0, X0 + .035, Y1), (X1 - .035, Y0, X1, Y1)): box(sash, b[0], b[1], -.012, b[2], b[3], .045)
            if q in units: box(sash, X0, Y0 + .5 - o_, .0, X1, Y0 + .54 - o_, .04)
        for q in (7.3, 11.9): box(sash, q, 1.2, -.006, q + .52, 1.3, 0)    # its number
        box(under, x0 + .2, .5, .25, x1 - .2, .93, 2.5); box(under, x0 + .02, .72, .03, x1 - .02, .93, 2.6)
        for a in (2.0, L - 4.4):   # bogies: frame, springs, axle boxes, wheels
            box(under, a, .33, .28, a + 2.5, .52, .42); [tube(under, [(a + s, .3, .34), (a + s, .62, .34)], .09, 10) for s in (.9, 1.6)]
            for w in (.3, 2.2): cyl(steel, (a + w, .02, .5), (a + w, .02, .62), .43, 36); cyl(under, (a + w, .02, .26), (a + w, .02, .5), .13, 18); box(under, a + w - .17, -.12, .24, a + w + .17, .2, .4)
        for a, w, h in ((5.2, 1.5, .55), (7.0, .8, .42), (8.1, 1.9, .6), (10.4, 1.1, .5), (11.9, 1.6, .55)): box(under, a, .93 - h, .22, a + w, .9, .9); [box(steel, a + .1 + i * w / 4, .93 - h + .06, .212, a + .12 + i * w / 4, .84, .22) for i in range(4)]
        tube(under, [(4.6, .42, .24), (9., .36, .24), (14.4, .42, .24)], .025, 8)
        for i in range(6): a = 1.6 + i * 3.1; box(grey, a, 3.64, .85, a + 1.15, 3.86, 1.9); [box(under, a + .06 + j * .16, 3.68, .845, a + .14 + j * .16, 3.82, .85) for j in range(7)]
        for a in (x0 - .1, x1): box(rub, a - .06, 1.0, .75, a + .16, 3.1, 2.05)   # the bellows between the carriages
        if kind == 'a':   # the pantograph: a diamond up against the wire
            a = 14.6; box(grey, a, 3.86, .8, a + 2.2, 3.94, 2.0); [cyl(cream, (a + s, 3.86, 1.), (a + s, 4.02, 1.), .06, 12) for s in (.1, 2.1)]
            for z in (.95, 1.85): tube(steel, [(a + .15, 4.02, z), (a + 1.75, 4.5, z), (a + 1.1, 4.98, z)], .022, 8); tube(steel, [(a + 2.05, 4.02, z), (a + .45, 4.5, z), (a + 1.1, 4.98, z)], .022, 8)
            [tube(rub, [(a + q, 4.86, .5), (a + q, 4.98, .72), (a + q, 5., 1.4), (a + q, 4.98, 2.08), (a + q, 4.86, 2.3)], .02, 8) for q in (.92, 1.28)]
        if kind == 'cab':
            box(org, .02, .92, 0, .12, 3.12, 2.8); box(rub, .0, 1.8, .15, .03, 2.8, 2.65); box(under, -.02, .3, .3, .3, .92, 2.5); [box(sash, 1.02 + q, 1.05, -.05, 1.06 + q, 1.8, -.02) for q in (-.1, .6)]
            for q in (1.02, 1.66): box(rub, q - .01, .98, -.004, q + .01, 3., .03)
    if kind == 'cab':
      with let(cl=5): cyl(white, (-.06, 1.45, .35), (.0, 1.45, .35), .1, 18); cyl(white, (-.06, 1.45, 2.4), (.0, 1.45, 2.4), .1, 18)
      with let(cl=6): cyl(red_, (-.05, 1.3, .3), (.0, 1.3, .3), .06, 18); cyl(red_, (-.05, 1.3, 2.4), (.0, 1.3, 2.4), .06, 18)
    s0 = 1.8 if kind == 'cab' else x0
    with let(cl=3):   # by these windows: backs of the seats, who sits there, who stands at the doors
        for a, b in bays: box(bench, a, 1.36, .1, b, 1.82, .22); box(pole, a, 2.86, .1, b, 2.88, .42); [tube(pole, [(q, 1.36, .5), (q, 2.95, .5)], .016, 8) for q in (a - .02, b + .02)]
        for a, b in bays:
            n = int((b - a) / .5)
            for i in range(n):
                if r.random() < dict(cab=.62, a=.72, b=.5)[kind]: person(r, a + (i + .5) * (b - a) / n + r.uniform(-.05, .05), .42, False, 1)
        for i in range(dict(cab=5, a=9, b=5)[kind]): person(r, r.uniform(s0 + .5, x1 - .6), r.uniform(.85, 1.15), True, r.choice((-1, -1, 1)))
        for i in range(int((x1 - s0) / .34)): q = s0 + .3 + i * .34; tube(cream, [(q, 2.98, .8), (q + r.uniform(-.015, .015), 2.72, .8)], .009, 6); ring(cream, q, 2.665, .8, .05, .009, 16)
        tube(pole, [(s0, 2.98, .8), (x1, 2.98, .8)], .014, 8)
    with let(cl=4):   # the rest of it
        box(wallp, s0, .95, 2.72, x1, 1.72, 2.8); box(wallp, s0, 2.74, 2.72, x1, 3.12, 2.8); q0 = s0
        for a, b in bays + [(x1, x1)]: box(wallp, q0, 1.72, 2.72, a, 2.74, 2.8) if a > q0 else None; box(night, a, 1.72, 2.76, b, 2.74, 2.8) if b > a else None; q0 = b
        for q in units: box(sash, q[0] - .07, 1.72, 2.7, q[0] - .03, 2.74, 2.76); box(sash, q[0] - .07, 2.22, 2.7, q[0] + q[2] + .07, 2.25, 2.76)
        box(ceil_, s0, 3.1, .05, x1, 3.16, 2.75); box(lino, s0, .95, .05, x1, 1., 2.75)
        for z in (.75, 2.05): box(ceil_, s0 + .2, 3.05, z - .14, x1 - .2, 3.1, z + .14); [tube(tubes, [(q, 3.02, z), (q + 1.12, 3.02, z)], .019, 10) for q in [s0 + .35 + i * 1.26 for i in range(int((x1 - s0 - .6) / 1.26))]]
        for i in range(5): q = s0 + 1.7 + i * 3.6; cyl(grey, (q, 3.1, 1.4), (q, 3.02, 1.4), .22, 28)    # fans
        for i in range(int((x1 - s0) / .56)): a = s0 + .15 + i * .56; quad(r.choice(ads), (a, 2.79, 2.71), (.5, 0, 0), (0, .27, -.03))
        for i in range(int((x1 - s0) / 1.3)): a = s0 + .7 + i * 1.3; m_ = r.choice(ads); quad(m_, (a, 2.72, 1.15), (0, 0, .52), (0, .36, 0)); quad(m_, (a + .01, 2.72, 1.67), (0, 0, -.52), (0, .36, 0))
        for i in range(dict(cab=4, a=7, b=4)[kind]): person(r, r.uniform(s0 + .5, x1 - .6), r.uniform(1.7, 2.1), True, r.choice((-1, 1, 1)))
        for a, b in bays: tube(pole, [(a, 2.62, 2.35), (b, 2.62, 2.35)], .014, 8); tube(pole, [(a, 2.98, 2.0), (b, 2.98, 2.0)], .014, 8)
        if kind == 'cab': box(wallp, s0 - .1, .95, .05, s0, 3.1, 2.75); box(under, .2, .95, 2.7, 1.7, 3.1, 2.8); person(r, .95, 1.2, False, -1)
w_ = bpy.data.worlds.new('w'); S.world = w_; w_.use_nodes = True; bg = w_.node_tree.nodes['Background']
r = S.render; r.engine = 'CYCLES'; p_ = bpy.context.preferences.addons['cycles'].preferences; p_.compute_device_type = 'OPTIX'; p_.refresh_devices()
for d in p_.devices: d.use = d.type == 'OPTIX'
c = S.cycles; c.device = 'GPU'; c.samples = SPP; c.use_adaptive_sampling = True; c.adaptive_threshold = .02; c.use_denoising = True; c.denoiser = 'OPENIMAGEDENOISE'; c.denoising_use_gpu = True; c.max_bounces = 8; c.sample_clamp_indirect = 6; c.caustics_reflective = False
r.use_persistent_data = True; r.image_settings.media_type = 'IMAGE'; r.image_settings.file_format = 'OPEN_EXR'; r.image_settings.color_depth = '16'; r.image_settings.color_mode = 'RGBA'; r.film_transparent = True
cd = bpy.data.cameras.new('c'); cam = bpy.data.objects.new('c', cd); S.collection.objects.link(cam); S.camera = cam; cd.type = 'ORTHO'; w, y0, y1 = WIN; h = (y1 - y0) * math.cos(TILT); cd.sensor_fit = 'HORIZONTAL'; cd.ortho_scale = w; cam.rotation_euler = (math.pi / 2 + TILT, 0, 0); r.resolution_x, r.resolution_y = round(w * PPM), round(h * PPM); r.resolution_percentage = 100
def aim(z):   # level with the plane z: what stands there comes out at its own height
    m = Vector((L / 2, z, (y0 + y1) / 2)); cam.location = m - Vector((0, math.cos(TILT), math.sin(TILT))) * 30; cd.clip_end = 100
suns = []
def sun(rx, ry, e, col): q = bpy.data.lights.new('s', 'AREA'); q.energy = e; q.color = col; q.shape = 'RECTANGLE'; q.size, q.size_y = 22, 5; o = bpy.data.objects.new('s', q); S.collection.objects.link(o); o.location = (L / 2, rx, ry); o.rotation_euler = (Vector((L / 2, 0, 2)) - o.location).to_track_quat('-Z', 'Y').to_euler(); o.visible_camera = False; suns.append(o)
sun(-9, 13, 900, (.55, .68, 1)); sun(-7, -3, 90, (1, .5, .3))   # the sky over the street, and a little of the signs from below
for kind in ('cab', 'a', 'b'):
    old = set(S.objects); car(kind); flush(.004); mine = [o for o in S.objects if o not in old]; cl = lambda o: o['cl']
    gains = [n for m in bpy.data.materials if m.node_tree for n in m.node_tree.nodes if n.name.startswith('GAIN')]
    def shot(n, see, lamps, sky, z, hide=()):
        if ONLY and f'{kind}-{n}' not in ONLY: return
        for g in gains: g.outputs[0].default_value = lamps
        bg.inputs[1].default_value = .35 * sky; bg.inputs[0].default_value = (.3, .42, .8, 1)
        for o in suns: o.hide_render = not sky
        for o in mine: o.visible_camera = cl(o) in see; o.hide_render = cl(o) in hide
        aim(z); r.filepath = str(O / f'{kind}-{n}.exr'); t = time.time(); bpy.ops.render.render(write_still=True); print('SHOT', kind, n, round(time.time() - t, 1), flush=True)
    shot('sky', (1,), 0, 1, 0, (5, 6)); shot('lamp', (1, 5), 1, 0, 0, (6,)); shot('near', (3,), 1, 0, .6, (5, 6)); shot('far', (4,), 1, 0, 2.4, (5, 6))
    if kind == 'cab': shot('tail', (1, 6), 1, 0, 0, (5,))
    for o in mine: bpy.data.objects.remove(o)
