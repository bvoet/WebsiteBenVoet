"""The things on the tool pages, straight from the front on a bench under one lamp: blender -b -P onbench.py -- [spp] [names]  ->  out/props/<name>.png
x right, y up, z away from you; millimetres (scaled down to metres when they're laid out). The lamp hangs at the top left, a cool window at the right."""
import sys, math, random
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent))
import bpy, bmesh, numpy as np, OpenImageIO as oiio
for o in list(bpy.data.objects): bpy.data.objects.remove(o)
from things import *
A = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []; SPP = int(A[0]) if A else 64; ONLY = A[1].split(',') if len(A) > 1 else None
O = ROOT / 'work/out/props'; O.mkdir(parents=True, exist_ok=True); mm = .001; rnd = random.Random(4)
w_ = bpy.data.worlds.new('w'); S.world = w_; w_.use_nodes = True; bg = w_.node_tree.nodes['Background']; bg.inputs[0].default_value = (.5, .55, .7, 1); bg.inputs[1].default_value = .22
r = S.render; r.engine = 'CYCLES'; p_ = bpy.context.preferences.addons['cycles'].preferences; p_.compute_device_type = 'OPTIX'; p_.refresh_devices()
for d in p_.devices: d.use = d.type == 'OPTIX'
c = S.cycles; c.device = 'GPU'; c.samples = SPP; c.use_denoising = True; c.denoiser = 'OPENIMAGEDENOISE'; c.denoising_use_gpu = True; c.max_bounces = 5; c.sample_clamp_indirect = 6
r.image_settings.media_type = 'IMAGE'; r.image_settings.file_format = 'PNG'; r.image_settings.color_depth = '8'; r.image_settings.color_mode = 'RGBA'; r.film_transparent = True
S.view_settings.view_transform = 'AgX'; S.view_settings.look = 'AgX - Medium High Contrast'
cd = bpy.data.cameras.new('c'); cam = bpy.data.objects.new('c', cd); S.collection.objects.link(cam); S.camera = cam; cd.type = 'ORTHO'; cd.sensor_fit = 'HORIZONTAL'; cam.rotation_euler = (math.pi / 2, 0, 0); cam.location = (0, -1, 0); cd.clip_end = 5; cd.clip_start = .01
LAMPS = []
def lamp(x, y, z, e, col, sx, sy):   # seen from what it lights: x right, y up, z towards you is minus
    q = bpy.data.lights.new('s', 'AREA'); q.energy = e; q.color = col; q.shape = 'RECTANGLE'; q.size, q.size_y = sx, sy; o = bpy.data.objects.new('s', q); S.collection.objects.link(o); o.location = (x, z, y); o.rotation_euler = (-o.location).to_track_quat('-Z', 'Y').to_euler(); o.visible_camera = False; LAMPS.append(o)
lamp(-.35, .75, -.75, 11, (1, .84, .62), .3, .3); lamp(.9, .25, -.6, 4, (.6, .74, 1), .5, .8)
sun_ = bpy.data.lights.new('sun', 'SUN'); sun_.energy = 2.2; sun_.angle = .25; sun_.color = (1, .88, .72); so = bpy.data.objects.new('sun', sun_); S.collection.objects.link(so); so.rotation_euler = Vector((.5, .55, -.62)).to_track_quat('-Z', 'Y').to_euler()
def shot(name, w, h, ppm, fn, catch=None, exp=0.):
    """fn builds it, w by h millimetres, ppm pixels to one. catch: its shadow comes along, on a plane so many mm behind"""
    if ONLY and name not in ONLY: return
    for o in list(S.objects):
        if o.type == 'MESH': bpy.data.objects.remove(o)
    even = name.startswith(('bench', 'panel')); so.hide_render = not even
    for q in LAMPS: q.hide_render = even   # a bench runs on: the same light everywhere
    CUR['X'] = Matrix.Identity(4); fn(); flush(.00012)
    for o in S.objects:
        if o.type == 'MESH':
            bm = bmesh.new(); bm.from_mesh(o.data); bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-7)
            if len(bm.faces) > 1: bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
            bm.to_mesh(o.data); bm.free(); o.data.polygons.foreach_set('use_smooth', [True] * len(o.data.polygons)); o.data.set_sharp_from_angle(angle=.7)
    if catch is not None:
        me = bpy.data.meshes.new('c'); q = .4; z = catch * mm; me.from_pydata([(-q, z, -q), (q, z, -q), (q, z, q), (-q, z, q)], [], [(0, 1, 2, 3)]); o = bpy.data.objects.new('c', me); S.collection.objects.link(o); o.is_shadow_catcher = True
    cd.ortho_scale = w * mm; r.resolution_x, r.resolution_y = round(w * ppm), round(h * ppm); r.resolution_percentage = 100; S.view_settings.exposure = exp; r.filepath = str(O / f'{name}.png'); bpy.ops.render.render(write_still=True); print('SHOT', name, r.resolution_x, r.resolution_y, flush=True)

# ── stuff ──
def wood(name, dark, light, grain=(3, 220, 60), rough=.42, coat=.0, pores=.6, bump=.00012, dirt=.35, along='x'):
    m = M(name); g = grain if along == 'x' else (grain[1], grain[0], grain[2]) if False else (grain[1], grain[2], grain[0]) if along == 'y' else grain
    g = (g[0], g[2], g[1])   # the scene's z is up
    a = m.noise(1., 7, .62, g); b = m.noise(1., 3, .5, tuple(q * .28 for q in g)); f = m.noise(1., 2, .5, tuple(q * 5 if q > 50 else q * 9 for q in g))
    col = m.mix(m.ramp(a, .32, .68), srgb(*dark), srgb(*light)); col = m.mix(m.math('MULTIPLY', m.ramp(b, .35, .7), .55), col, srgb(*(int(q * .55) for q in dark))); po = m.ramp(f, .58, .66); col = m.mix(m.math('MULTIPLY', po, pores), col, srgb(*(int(q * .35) for q in dark)))
    FLAT.add(m.m); return m.set(Base_Color=col, Roughness=m.ramp(m.math('ADD', m.math('MULTIPLY', a, .6), m.math('MULTIPLY', po, .3)), .2, .8, rough * .8, rough * 1.3), Coat_Weight=coat, Coat_Roughness=.12, Normal=m.bump(m.math('SUBTRACT', a, m.math('MULTIPLY', po, .8)), bump))
def metal(name, rgb, rough=.25, brush=None, scr=.5):
    m = M(name); ro = rough
    if brush: n = m.noise(1., 4, .7, brush); ro = m.ramp(n, .3, .7, rough * .7, rough * 1.5)
    s = m.noise(140., 5, .7); FLAT.add(m.m); k = dict(Normal=m.bump(n, .00002)) if brush else {}
    return m.set(Base_Color=m.mix(m.ramp(s, .45, .75, 0, scr * .5), srgb(*rgb), srgb(*(int(q * .6) for q in rgb))), Metallic=1., Roughness=ro, **k)
def plastic(name, rgb, rough=.35, coat=0., tex=0., worn=.25):
    m = M(name); n = m.noise(2600., 3); s = m.noise(60., 5, .65); FLAT.add(m.m); k = dict(Normal=m.bump(n, tex)) if tex else {}
    return m.set(Base_Color=m.mix(m.ramp(s, .4, .75, 0, worn), srgb(*rgb), srgb(*(int(q * .72) for q in rgb))), Roughness=m.ramp(m.noise(35., 5), .3, .7, rough * .75, rough * 1.3), Coat_Weight=coat, Coat_Roughness=.08, **k)
def plate(m, x0, y0, x1, y1, z0, z1): box(m, x0 * mm, y0 * mm, z0 * mm, x1 * mm, y1 * mm, z1 * mm)
def lathe(m, prof, x=0, y=0, n=96, wob=None):
    """turned about an axis towards you: prof is (radius, how far out)"""
    v, f = [], []
    for i in range(n):
        a = 2 * math.pi * i / n
        for j, (ra, out) in enumerate(prof): q = ra * (wob(a, j) if wob else 1); v.append(((x + q * math.cos(a)) * mm, (y + q * math.sin(a)) * mm, -out * mm))
    k = len(prof)
    for i in range(n):
        for j in range(k - 1): b = (i + 1) % n; f.append((i * k + j, b * k + j, b * k + j + 1, i * k + j + 1))
    put(m, v, f)
def round_(p, k=8):   # a profile with its corners taken off
    out = [p[0][:2]]
    for a, b, c_ in zip(p, p[1:], p[2:]):
        t = b[2] if len(b) > 2 else 0
        if not t: out.append(b[:2]); continue
        u = lambda q: (lambda l: ((q[0] - b[0]) / l, (q[1] - b[1]) / l))(math.hypot(q[0] - b[0], q[1] - b[1]) or 1); d, e = u(a), u(c_); s0, s1 = (b[0] + d[0] * t, b[1] + d[1] * t), (b[0] + e[0] * t, b[1] + e[1] * t)
        for i in range(k + 1): q = i / k; out.append(tuple((1 - q) ** 2 * s0[w] + 2 * q * (1 - q) * b[w] + q * q * s1[w] for w in (0, 1)))
    return out + [p[-1][:2]]
def screw(x, y, m, ra=2.6, slot=None): lathe(m, round_([(ra, 0), (ra, 1.1, .6), (ra * .5, 1.5, .5), (0.01, 1.55)]), x, y, 32); a = rnd.random() * 3; [box(blk, 0, 0, 0, 0, 0, 0) for _ in ()]; put(blk, [tuple(Vector((x + q * math.cos(a) * ra * .85 - w * math.sin(a) * .32, y + q * math.sin(a) * ra * .85 + w * math.cos(a) * .32, -1.62)) * mm) for q, w in ((-1, -1), (1, -1), (1, 1), (-1, 1))], [(0, 1, 2, 3)])
blk = plastic('blk', (8, 8, 9), .5); nickel, brass, steel_ = metal('nickel', (205, 200, 190), .16), metal('brass', (196, 150, 78), .24, scr=1.), metal('steel_', (150, 150, 152), .3)
rose, roseV = wood('rose', (36, 19, 12), (74, 40, 25), (8, 760, 160), .4, pores=.7, bump=.00005), wood('roseV', (36, 19, 12), (74, 40, 25), (8, 760, 160), .4, pores=.7, bump=.00005, along='y')
bone, pearl = plastic('bone', (232, 222, 196), .3, worn=.35), None
def mother():
    m = M('pearl'); n = m.noise(260., 4, .6, (1, 1, .35)); FLAT.add(m.m); c1 = m.mix(m.ramp(n, .35, .65), srgb(214, 214, 206), srgb(150, 172, 176)); return m.set(Base_Color=m.mix(m.ramp(m.noise(420., 3), .45, .7), c1, srgb(232, 206, 200)), Roughness=.18, Metallic=.35, Coat_Weight=.6)
pearl = mother()

# ── the neck ──
def board(L, W, m, up=False):
    n = 24; pr = [((i / n - .5) * W, 1.6 * (2 * i / n - 1) ** 2) for i in range(n + 1)]   # it is round across, by a radius of some 24 cm
    v = [((q if up else e) * mm, (e if up else q) * mm, z * mm) for e in (-L / 2 - 20, L / 2 + 20) for q, z in pr]; k = n + 1; put(m, v, [(i, i + 1, k + i + 1, k + i) for i in range(n)])
def fretwire(W, up=False):
    n = 40
    for j in range(1): pr = [(1.25 * math.cos(math.pi * i / 10), 1.15 * math.sin(math.pi * i / 10) ** .8) for i in range(11)]; v = []
    for i in range(n + 1): q = (i / n - .5) * W * 1.05; z = 0; v += [((q if up else a) * mm, (-a if up else q) * mm, (z - b) * mm) for a, b in pr]
    k = 11; put(nickel, v, [(i * k + j, i * k + j + 1, (i + 1) * k + j + 1, (i + 1) * k + j) for i in range(n) for j in range(k - 1)])
shot('neck', 480, 62, 5.2, lambda: board(480, 62, rose), exp=.7)
shot('neck-v', 62, 300, 12, lambda: board(300, 62, roseV, True), exp=.7)
shot('fret', 9, 62, 10, lambda: fretwire(62), 0, exp=.5); shot('fret-v', 62, 9, 12, lambda: fretwire(62, True), 0, exp=.5)
shot('nut', 9, 62, 10, lambda: [plate(bone, -2.3, -31, 2.3, 31, -2.6, 1)] + [plate(blk, -2.4, (i - 2.5) * 62 / 6 - .5, 2.4, (i - 2.5) * 62 / 6 + .5, -2.65, -2) for i in range(6)], 0, exp=.4)
shot('nut-v', 62, 9, 12, lambda: [plate(bone, -31, -2.3, 31, 2.3, -2.6, 1)] + [plate(blk, (i - 2.5) * 62 / 6 - .5, -2.4, (i - 2.5) * 62 / 6 + .5, 2.4, -2.65, -2) for i in range(6)], 0, exp=.4)
shot('dot', 8, 8, 16, lambda: lathe(pearl, [(3.2, 0), (3.2, .1), (0.01, .12)]), exp=.3)

# ── knobs, faders, keys ──
bake = plastic('bake', (17, 16, 16), .32, .3); alu = metal('alu', (176, 176, 178), .22, (900, 900, 900)); oran = metal('oran', (226, 92, 26), .3); cream = plastic('cream', (226, 210, 172), .36, .2)
def spun(name, rgb, rough=.3):   # turned on a lathe: the light lies in two fans
    m = M(name); t = m.n('Tangent', direction_type='RADIAL', axis='Y'); FLAT.add(m.m); return m.set(Base_Color=srgb(*rgb), Metallic=1., Roughness=rough, Anisotropic=.85, Tangent=t.outputs[0])
alu, oran, amptop = spun('alu', (214, 212, 208)), spun('oran', (255, 112, 36), .34), spun('amptop', (232, 198, 120))
knurl = lambda n, d: (lambda a, j: 1 - d * max(0, math.cos(a * n)) ** 6)
def knob(cap, body=None, big=1.):
    b = body or bake; lathe(b, round_([(10.2, 0), (10.2, 1.6, .7), (8.2, 2.6, .5), (7.7, 10.5, .9), (6.6, 11.2, .2), (6.5, 10.9)]), n=288, wob=lambda a, j: 1 - .045 * max(0, math.cos(a * 24)) ** 4 if 12 < j < 30 else 1)
    lathe(cap, round_([(6.55, 10.6), (6.55, 11.3, .25), (5.6, 11.1, .3), (0.01, 10.95)]), n=128)
shot('knob', 32, 32, 12, lambda: knob(alu), 0, exp=.6); shot('knob-hot', 32, 32, 14, lambda: knob(oran), 0, exp=.6); shot('knob-amp', 32, 32, 12, lambda: knob(amptop), 0, exp=.6)
def cap_():
    m = plastic('capp', (30, 31, 33), .42, .15); v = []; pr = [(-10, 0), (-9.4, 6), (-6, 7.2), (-3, 5.4), (0, 5), (3, 5.4), (6, 7.2), (9.4, 6), (10, 0)]
    pr = round_([(*q, .5) for q in pr]); k = len(pr); v = [(x * mm, y * mm, -z * mm) for x in (-6, 6) for y, z in pr]; put(m, v, [(i, i + 1, k + i + 1, k + i) for i in range(k - 1)] + [tuple(range(k)), tuple(range(2 * k - 1, k - 1, -1))]); plate(plastic('wl', (238, 236, 228), .4), -6.05, -.6, 6.05, .6, -5.25, -4.6)
shot('fader', 20, 28, 12, cap_, 0, exp=.6)
ivo = plastic('ivo', (236, 231, 217), .22, .5, worn=.2); ebo = plastic('ebo', (14, 14, 15), .3, .25)
def wkey(): BEV_ = 0; plate(ivo, -11.2, -72, 11.2, 74, -2, 18)
shot('key-w', 23, 146, 7, wkey, exp=.35)
def bkey():
    pr = [(74, 9.5), (-40, 9.5), (-46.5, 8.4), (-49.5, 0)]; pr = round_([(*q, 1.6) for q in pr]); k = len(pr); v = [((x * (1. if z < 5 else .82)) * mm, y * mm, -z * mm) for x in (-5.4, 5.4) for y, z in pr]; put(ebo, v, [(i, i + 1, k + i + 1, k + i) for i in range(k - 1)]); 
    lo = [(x * mm, y * mm, 0.) for x in (-5.4, 5.4) for y, z in pr]; put(ebo, v[:k] + lo[:k], [(i, i + 1, k + i + 1, k + i) for i in range(k - 1)]); put(ebo, v[k:] + lo[k:], [(i, i + 1, k + i + 1, k + i) for i in range(k - 1)])
shot('key-b', 15, 100, 9, lambda: [CUR.update(X=T(0, -.0, 0)), bkey()], 0, exp=.6)
shot('screw', 8, 8, 16, lambda: screw(0, 0, nickel), 0, exp=.4)
# ── sheets to lay under things ──
def sheet(m, w, h): put(m, [(-w * mm, -h * mm, 0), (w * mm, -h * mm, 0), (w * mm, h * mm, 0), (-w * mm, h * mm, 0)], [(0, 1, 2, 3)])
def tolex():
    m = M('tolex'); v = m.n('TexVoronoi'); v.inputs['Scale'].default_value = 900.; m.l(m.world((1, 1, .8)), v.inputs['Vector']); FLAT.add(m.m); return m.set(Base_Color=srgb(24, 20, 17), Roughness=.5, Normal=m.bump(m.math('ADD', v.outputs[0], m.math('MULTIPLY', m.noise(300., 4), .7)), .0006))
def cloth(name, a, b, s=700.):
    m = M(name); w1 = m.n('TexWave', wave_type='BANDS', bands_direction='X'); w1.inputs['Scale'].default_value = s / 6.28; w2 = m.n('TexWave', wave_type='BANDS', bands_direction='Z'); w2.inputs['Scale'].default_value = s / 6.28; W = m.world(1.)
    for q in (w1, w2): q.inputs['Distortion'].default_value = .6; m.l(W, q.inputs['Vector'])
    h = m.math('MAXIMUM', w1.outputs[1], w2.outputs[1]); FLAT.add(m.m); return m.set(Base_Color=m.mix(m.ramp(h, .3, 1), srgb(*a), srgb(*b)), Roughness=.85, Sheen_Weight=.4, Normal=m.bump(m.math('ADD', h, m.math('MULTIPLY', m.noise(1500.), .5)), .0004))
def planks(m, w, h, n, gap=.6):
    for i in range(n):
        y = -h / 2 + i * h / n
        with at(T(0, 0, rnd.uniform(0, .0004)) @ Rt('Z', rnd.uniform(-.05, .05))): plate(m, -w, y + gap / 2, w, y + h / n - gap / 2, 0, 12)
    with at(T(0, 0, .003)): sheet(blk, w, h)
shot('bench-tuner', 640, 640, 4, lambda: planks(wood('b1', (50, 31, 18), (112, 74, 42), (4, 120, 60), .5, pores=.7), 640, 640, 5), exp=.1)
shot('bench-songbook', 640, 640, 4, lambda: planks(wood('b2', (44, 24, 14), (104, 60, 34), (3, 90, 50), .32, .3), 640, 640, 4), exp=.1)
shot('bench-fretboard', 640, 640, 4, lambda: sheet(cloth('b3', (64, 14, 12), (112, 30, 24)), 640, 640), exp=.1)
shot('bench-tone', 640, 640, 4, lambda: sheet(tolex(), 640, 640), exp=.4)
shot('bench-kana', 640, 640, 4, lambda: sheet(cloth('b4', (22, 26, 58), (44, 52, 98), 520.), 640, 640), exp=.2)
shot('bench-collection', 640, 640, 4, lambda: planks(wood('b5', (20, 26, 42), (46, 58, 88), (3, 110, 50), .45), 640, 640, 5), exp=.2)
shot('bench-concerts', 640, 640, 4, lambda: planks(paint('b6', (40, 20, 40), .5, 0, .7, .0006, 90.), 640, 640, 2, 1.2), exp=.3)
shot('panel-lab', 320, 320, 6, lambda: sheet(metal('ano', (40, 74, 86), .42, (6, 6, 1400), .7), 320, 320), exp=.2)

# ── second round: the dial, plates with their screws, paper and card ──
def loop(w, h, ra, d, z, cx=0, cy=0, n=10):
    w, h, ra = w / 2 - d, h / 2 - d, max(.01, ra - d); return [((cx + sx * (w - ra) + ra * math.cos(a)) * mm, (cy + sy * (h - ra) + ra * math.sin(a)) * mm, -z * mm) for sx, sy, q in ((1, 1, 0), (-1, 1, 1), (-1, -1, 2), (1, -1, 3)) for a in ((q + i / n) * math.pi / 2 for i in range(n + 1))]
def loft(m, w, h, ra, prof, cap=True, cx=0, cy=0):   # a rounded plate: (how far in, how far out), from the outside to the middle
    L = [loop(w, h, ra, d, z, cx, cy) for d, z in round_(prof)]; k = len(L[0]); v = [p for l in L for p in l]
    put(m, v, [(i * k + j, i * k + (j + 1) % k, (i + 1) * k + (j + 1) % k, (i + 1) * k + j) for i in range(len(L) - 1) for j in range(k)] + ([tuple(range((len(L) - 1) * k, len(L) * k))] if cap else []))
def face():
    m = M('face'); FLAT.add(m.m); n = m.noise(30., 5); return m.set(Base_Color=m.mix(m.ramp(n, .35, .7), srgb(243, 233, 204), srgb(228, 212, 172)), Roughness=.6, Normal=m.bump(m.noise(900., 3), .00004))
def vu():
    loft(plastic('vub', (20, 18, 17), .3, .35), 344, 204, 14, [(0, 0), (0, 13, 3), (4, 15, 1.5), (11, 15, 2), (14, 4, .8), (14.5, 0)], cap=False); loft(brass, 318, 178, 5, [(0, 1), (0, 5.4, .5), (1.6, 5.4, .5), (1.6, 0)], cap=False); sheet(face(), 160, 90)
    for x in (-163.5, 163.5):
        with at(T(0, 0, -.0148)): [screw(x, y, brass, 3) for y in (-93.5, 93.5)]
    for x in (-95, 0, 95):   # the little bulbs behind the rim
        q = bpy.data.lights.new('bulb', 'AREA'); q.energy = .11; q.color = (1, .72, .4); q.size = .06; o = bpy.data.objects.new('bulb', q); S.collection.objects.link(o); o.location = (x * mm, -.012, .083); o.rotation_euler = Vector((0, .35, -1)).to_track_quat('-Z', 'Y').to_euler(); o.visible_camera = False; TEMP.append(o)
TEMP = []
shot('vu', 370, 230, 4.4, vu, 0, exp=.35)
for o in TEMP: bpy.data.objects.remove(o)
def vglass():
    n = 40; m = M('vg'); FLAT.add(m.m); m.set(Base_Color=(0, 0, 0, 1), Roughness=.09, Specular_IOR_Level=.7); W, H = 316, 176; v = [((i / n - .5) * W * mm, (j / n - .5) * H * mm, (-9 + 9 * ((2 * i / n - 1) ** 2 * .8 + (2 * j / n - 1) ** 2)) * mm) for j in range(n + 1) for i in range(n + 1)]; k = n + 1; put(m.m, v, [(j * k + i, j * k + i + 1, (j + 1) * k + i + 1, (j + 1) * k + i) for j in range(n) for i in range(n)])
shot('vu-glass', 316, 176, 4, vglass, exp=1.5)
shot('hub', 40, 40, 12, lambda: lathe(plastic('hubb', (22, 20, 19), .3, .4), round_([(15, 0), (15, 5, 1.5), (11, 7, 1), (4, 7.2, .4), (3.6, 6.4), (.01, 6.4)]), n=96), 0, exp=.5)
def peg():
    m = plastic('ivp', (228, 212, 176), .25, .5); v = []; n = 120; R = []
    for d, z in round_([(0, 0), (0, 9, 4), (7, 12, 4), (20, 12.5)]):
        for i in range(n):
            a = 2 * math.pi * i / n; q = abs(math.cos(a)); ra = 26 + 36 * q ** 1.6; ra -= d * ra / 45; v.append((ra * math.cos(a) * mm, ra * math.sin(a) * .98 * mm, -z * mm))
    k = len(v) // n; put(m, v, [(j * n + i, j * n + (i + 1) % n, (j + 1) * n + (i + 1) % n, (j + 1) * n + i) for j in range(k - 1) for i in range(n)] + [tuple(range((k - 1) * n, k * n))])
    with at(T(0, 0, -.0122)): lathe(nickel, round_([(13, 0), (13, 3.5, 1.5), (8, 5, 1), (.01, 5.2)]), n=96); plate(blk, -9, -1.3, 9, 1.3, -5.4, -5)
shot('peg', 144, 80, 7, peg, 0, exp=.5)
def pick():   # a plectrum to write a chord on: rounded shoulders, a blunt point, a bevel all round
    m = plastic('cell', (238, 222, 186), .28, .5, worn=.18); n = 120; L = []
    def ring(d, z):
        out = []
        for i in range(n):
            t = math.tau * i / n + math.pi / 2; k = (1 + .13 * math.cos(3 * (t + math.pi / 2)) + .012 * math.cos(6 * (t + math.pi / 2))); out.append(((14.6 * k - d) * math.cos(t) * mm, ((14.6 * k - d) * math.sin(t) * 1.04 + 1.) * mm, -z * mm))
        return out
    L = [ring(d, z) for d, z in ((0, 0), (0, .5), (.5, .85), (1.3, 1.0))]; v = [p for l in L for p in l]
    put(m, v, [(i * n + j, i * n + (j + 1) % n, (i + 1) * n + (j + 1) % n, (i + 1) * n + j) for i in range(3) for j in range(n)] + [tuple(range(3 * n, 4 * n))])
shot('pick', 40, 40, 10, pick, 0, exp=1.35)
def plated(m, sc, edge=1.):
    loft(m, 120, 120, 2.2, [(0, 0), (0, 2.2, .5), (edge, 2.6, .3), (3, 2.6)])
    with at(T(0, 0, -.0026)):
        for x in (-55.4, 55.4):
            for y in (-55.4, 55.4): lathe(blk, [(2.5, .03), (.01, .03)], x, y, 32); screw(x, y, sc, 2.05)
shot('plate-lab', 128, 128, 10, lambda: plated(metal('ano2', (58, 80, 86), .4, (6, 6, 1400), .7), nickel), 0, exp=.5)
shot('plate-amp', 128, 128, 10, lambda: plated(metal('ano3', (58, 50, 42), .36, (6, 6, 1400), .7), brass), 0, exp=.5)
def pedal(rgb):
    m = M('ped%d' % rgb[0]); FLAT.add(m.m); v = m.n('TexVoronoi'); v.inputs['Scale'].default_value = 700.; m.l(m.world(1.), v.inputs['Vector']); m.set(Base_Color=srgb(*rgb), Metallic=.55, Roughness=.34, Coat_Weight=.4, Normal=m.bump(v.outputs[0], .00016)); loft(m.m, 116, 116, 5, [(0, 0), (.6, 8, 2.5), (5, 9.4, 2), (14, 9.5)])
shot('pedal', 136, 136, 9, lambda: pedal((104, 84, 58)), 0, exp=.5); shot('pedal-on', 136, 136, 9, lambda: pedal((236, 188, 88)), 0, exp=.5)
def stomp():   # a big box for your foot, blank and light grey: the page gives it its paint (multiply) and its name
    m = M('stm'); FLAT.add(m.m); v = m.n('TexVoronoi'); v.inputs['Scale'].default_value = 520.; m.l(m.world(1.), v.inputs['Vector']); m.set(Base_Color=srgb(216, 214, 208), Metallic=.12, Roughness=.32, Coat_Weight=.5, Normal=m.bump(v.outputs[0], .00012))
    for x in (-1, 1): plate(plastic('jkb', (24, 24, 25), .4), x * 58 - 5, -6, x * 58 + 5, 6, -20, 0); lathe(nickel, round_([(5, 0), (5, 3, 1), (.01, 3)]), x * 60, 0, 40)
    loft(m.m, 112, 84, 7, [(0, 0), (0, 26, 1), (1.5, 33, 3), (5, 35, 1.5), (12, 35)])
    with at(T(0, 0, -.035)):
        for x in (-51, 51): [screw(x, y, nickel, 2.2) for y in (-37, 37)]
        lathe(nickel, round_([(10.5, 0), (10.5, 1.6, .5), (8, 2, .3)]), 36, -20, 6); lathe(nickel, round_([(7.4, 1), (7.4, 9, 1), (6.4, 12.5, 2.4), (.01, 13.4)]), 36, -20, 96)
        lathe(nickel, round_([(4.4, 0), (4.4, 1.6, .6), (3, 1.8)]), 36, 22, 48); lathe(plastic('lens', (96, 14, 12), .12, .8), round_([(3, 1), (2.6, 3, 1), (.01, 3.6)]), 36, 22, 48)
shot('stomp', 136, 104, 8, stomp, 0, exp=.5)
def sleeve():
    m = M('slv'); FLAT.add(m.m); W = m.world(1.); d = m.n('VectorMath', operation='LENGTH'); m.l(W, d.inputs[0]); s = m.n('SeparateXYZ'); m.l(W, s.inputs[0]); r_ = d.outputs['Value']; nz = m.noise(40., 6, .7); fine = m.noise(300., 4, .6)
    ring_ = m.math('MULTIPLY', m.ramp(m.math('ABSOLUTE', m.math('SUBTRACT', r_, .143), 0), .0, .0035, 1, 0), m.ramp(m.noise(9., 4), .42, .62)); ex = m.math('MAXIMUM', m.math('ABSOLUTE', s.outputs['X'], 0), m.math('ABSOLUTE', s.outputs['Z'], 0)); wear = m.math('MULTIPLY', m.ramp(m.math('ADD', ex, m.math('MULTIPLY', nz, .008)), .1508, .1535), m.ramp(fine, .35, .6))
    t = m.math('ADD', m.math('MULTIPLY', ring_, m.math('MULTIPLY', m.ramp(fine, .4, .65), .3)), m.math('MULTIPLY', wear, .75)); FLAT.add(m.m)
    m.set(Base_Color=m.mix(t, srgb(120, 120, 120), srgb(232, 228, 218)), Roughness=m.ramp(m.noise(7., 6, .7), .3, .7, .22, .42), Coat_Weight=.15, Normal=m.bump(m.math('ADD', m.math('MULTIPLY', m.ramp(r_, .139, .147, 1, 0), 1.), m.math('MULTIPLY', m.noise(5., 3), 1.6)), .0009)); sheet(m.m, 150, 150)
shot('sleeve', 300, 300, 2.7, sleeve, exp=.4)
def card(name, a, b, fib, bump):
    m = M(name); FLAT.add(m.m); n = m.noise(60., 5, .7); v = m.noise(1., 3, .6, (700, 700, 90)); v2 = m.noise(1., 3, .6, (90, 700, 700)); f = m.math('MAXIMUM', m.ramp(v, .62, .72), m.ramp(v2, .62, .72)); c1 = m.mix(m.ramp(n, .3, .7), srgb(*a), srgb(*b)); return m.set(Base_Color=m.mix(m.math('MULTIPLY', f, fib), c1, srgb(*(int(q * .72) for q in b))), Roughness=.75, Normal=m.bump(m.math('ADD', m.math('MULTIPLY', m.noise(12., 4), 3.), m.math('ADD', n, m.math('MULTIPLY', f, .4))), bump))
shot('bench-card', 300, 300, 4, lambda: sheet(card('stock', (246, 244, 238), (232, 228, 218), .25, .00022), 300, 300), exp=.9)
shot('bench-washi', 300, 300, 4, lambda: sheet(card('washi', (246, 240, 224), (234, 224, 200), .7, .0005), 300, 300), exp=.9)
def ledge(): loft(wood('ldg', (70, 40, 22), (142, 90, 50), (4, 90, 60), .38, .25), 520, 16, 3, [(0, 0), (0, 12, 2.5), (4, 13)])
shot('ledge', 480, 26, 5, ledge, 0, exp=.6)
def vinyl():   # the grooves throw the lamps back in fans; the last ones before the label are far apart
    m = M('vin'); t = m.n('Tangent', direction_type='RADIAL', axis='Y'); FLAT.add(m.m); d = m.n('VectorMath', operation='LENGTH'); m.l(m.world(1.), d.inputs[0]); w = m.noise(1., 2); g = m.n('TexNoise', noise_dimensions='1D'); g.inputs['Scale'].default_value = 900.; m.l(d.outputs['Value'], g.inputs['W'])
    m.set(Base_Color=srgb(9, 9, 10), Metallic=.35, Specular_IOR_Level=.7, Roughness=m.ramp(g.outputs[0], .3, .7, .2, .36), Anisotropic=.9, Tangent=t.outputs[0])
    lathe(m.m, round_([(150, 0), (150, 1.6, .7), (146, 1.4), (144, .9), (62, .9), (60, .5), (52, .5), (50.5, 1.3), (3.7, 1.3), (3.6, 0)]), n=256)
def label():
    m = M('lab'); FLAT.add(m.m); d = m.n('VectorMath', operation='LENGTH'); m.l(m.world(1.), d.inputs[0]); r_ = d.outputs['Value']; s = m.n('SeparateXYZ'); m.l(m.world(1.), s.inputs[0]); z = s.outputs['Z']; ban = m.math('MULTIPLY', m.ramp(z, .017, .0172), m.ramp(z, .024, .0242, 1, 0)); ring_ = m.ramp(m.math('ABSOLUTE', m.math('SUBTRACT', r_, .045), 0), .0006, .0008, 1, 0)
    m.set(Base_Color=m.mix(m.math('MAXIMUM', ban, ring_), m.mix(m.ramp(m.noise(90., 5, .7), .3, .7), srgb(196, 40, 30), srgb(216, 58, 44)), srgb(240, 226, 196)), Roughness=.55, Normal=m.bump(m.noise(700., 3), .00004)); lathe(m.m, [(50, 1.4), (3.7, 1.4)], n=128)
shot('record', 302, 302, 1.7, vinyl, exp=.8); shot('record-label', 102, 102, 2, label, exp=.4)
# ── his amp and his multi-effects, as js/gear-art.js draws them (600 by 400), for the gear list ──
P_ = lambda x, y: (x - 300, 200 - y)
def slab(m, x, y, w, h, ra, prof, cap=True): cx, cy = P_(x + w / 2, y + h / 2); loft(m, w, h, ra, prof, cap, cx, cy)
def glow(name, rgb, e): m = M(name); FLAT.add(m.m); return m.set(Base_Color=srgb(*(q // 4 for q in rgb)), Emission_Color=srgb(*rgb), Emission_Strength=e, Roughness=.15)
def diamond():
    m = M('vxc'); FLAT.add(m.m); s = m.n('SeparateXYZ'); m.l(m.world(1.), s.inputs[0]); X, Z = m.math('DIVIDE', s.outputs['X'], .026), m.math('DIVIDE', s.outputs['Z'], .038)
    def ln(op, w, off): q = m.math('FRACT', m.math('ADD', m.math(op, X, Z), 40 + off), 0); return m.ramp(m.math('ABSOLUTE', m.math('SUBTRACT', q, .5), 0), w * .5, w, 1, 0)
    pale = m.math('MAXIMUM', ln('ADD', .05, 0.), ln('SUBTRACT', .05, 0.)); red = m.math('MAXIMUM', ln('ADD', .03, .09), ln('SUBTRACT', .03, .09)); w1 = m.n('TexWave', wave_type='BANDS', bands_direction='X'); w2 = m.n('TexWave', wave_type='BANDS', bands_direction='Z')
    for w in (w1, w2): w.inputs['Scale'].default_value = 210.; w.inputs['Distortion'].default_value = .5; m.l(m.world(1.), w.inputs['Vector'])
    wv = m.math('MULTIPLY', w1.outputs[1], w2.outputs[1]); c = m.mix(m.ramp(wv, .1, .8), srgb(24, 13, 9), srgb(74, 42, 28)); c = m.mix(m.math('MULTIPLY', red, .7), c, srgb(52, 92, 84)); c = m.mix(m.math('MULTIPLY', pale, .9), c, srgb(206, 188, 148))
    return m.set(Base_Color=c, Roughness=.8, Sheen_Weight=.3, Normal=m.bump(m.math('ADD', wv, m.math('MULTIPLY', pale, .7)), .0006))
def amp():
    tl = tolex(); gold = metal('vgold', (214, 168, 84), .22); rub = plastic('foot', (16, 16, 17), .6); cream = plastic('pipe', (226, 214, 186), .4)
    for x in (132, 434): slab(rub, x, 384, 34, 14, 3, [(0, 0), (0, 30, 2), (3, 31)])
    slab(tl, 92, 34, 416, 355, 11, [(0, 0), (0, 66, 6), (9, 70, 3), (19, 70, 3), (21.5, 66)], cap=False); slab(cream, 112.5, 54.5, 375, 314, 3, [(0, 60), (0, 68.5, 1.4), (3, 68.5, 1.4), (3.4, 60)], cap=False)
    slab(tl, 114, 56, 372, 70, 1, [(0, 50), (0, 63, 1), (2, 63.5)]); slab(diamond(), 114, 132, 372, 236, 1, [(0, 40), (.5, 55)]); slab(gold, 114, 126, 372, 9, 1.2, [(0, 50), (0, 65.5, 1.8), (3, 66.4)])
    for x, y in ((92, 34), (508, 34), (92, 389), (508, 389)):
        sx, sy = (1 if x < 300 else -1), (1 if y < 200 else -1); cx, cy = P_(x + sx * 13, y + sy * 13); q = plastic('crn', (17, 16, 16), .3, .3); loft(q, 31, 31, 10, [(0, 0), (0, 68, 7), (8, 72.4, 4), (12, 72.6)], True, cx, cy); screw(*P_(x + sx * 15, y + sy * 15), nickel, 2.4) if False else None
        with at(T(0, 0, -.0726)): screw(*P_(x + sx * 14, y + sy * 14), nickel, 2.6)
    n = 40; m = plastic('hndl', (20, 18, 17), .42, 0., .00006); v = []; k = 14
    for i in range(n + 1):
        u = 2 * i / n - 1; x = 74 * u; y = P_(0, 34)[1] + 27 * (1 - abs(u) ** 3.2) - 2
        for j in range(k): a = 2 * math.pi * j / k; v.append((x * mm, (y + 5.6 * math.sin(a)) * mm, (-34 + 11 * math.cos(a)) * mm))
    put(m, v, [(i * k + j, i * k + (j + 1) % k, (i + 1) * k + (j + 1) % k, (i + 1) * k + j) for i in range(n) for j in range(k)])
    for x in (219, 357): slab(nickel, x, 26, 24, 11, 2.5, [(0, 20), (0, 47, 2), (3, 48)])
def fx():
    body_ = plastic('fxb', (66, 66, 72), .36, .25, .00005); gl = plastic('fxg', (9, 9, 10), .16, .6); kn = plastic('fxk', (24, 24, 26), .38, .2); redk = plastic('fxr', (150, 22, 34), .35, .3); rub = plastic('fxt', (20, 20, 21), .7, 0., .0001); wh = glow('fxw', (232, 232, 236), .5)
    for x in (92, 262, 290, 312, 344, 376, 408, 440, 500, 530): slab(nickel, x, 13, 15, 14, 2, [(0, 4), (0, 26, 2), (3, 27)])
    slab(body_, 10, 22, 580, 364, 9, [(0, 0), (0, 40, 4), (5, 45, 2), (9, 45.4)]); slab(gl, 30, 46, 402, 160, 9, [(0, 45), (0, 46.6, .8), (2, 46.8)])
    for a, b in ((20, 32), (580, 32), (20, 376), (580, 376), (456, 32), (456, 376)):
        with at(T(0, 0, -.0452)): screw(*P_(a, b), blk, 3)
    def tile(x, y, w, h, rgb, e=1.1): slab(glow('t%d%d%d' % rgb, rgb, e), x, y, w, h, 2, [(0, 46.8), (0, 47.05)])
    slab(glow('scr', (11, 24, 38), .8), 47, 60, 160, 90, 4, [(0, 46.7), (0, 46.95)]); tile(53, 66, 148, 8, (31, 62, 90)); tile(53, 79, 148, 25, (90, 169, 230))
    with at(T(0, 0, -.0002)): tile(60, 86, 40, 11, (11, 22, 34)); tile(108, 86, 84, 11, (11, 22, 34))
    for i, q in enumerate(((255, 69, 58), (255, 69, 58), (255, 214, 10), (10, 132, 255))): tile(53 + i * 37.5, 109, 35, 9, q)
    for i, q in enumerate(((64, 200, 224), (47, 59, 70), (47, 59, 70), (47, 59, 70))): tile(53 + i * 37.5, 121, 35, 9, q)
    for i in range(3): tile(53 + i * 50, 134, 48, 11, (31, 62, 90))
    def kb(x, y, ra, cap=None):
        X, Y = P_(x, y); lathe(kn, round_([(ra, 46), (ra, 47.5, .5), (ra * .86, 48.5, .4), (ra * .8, 62, 1.6), (0.01, 62.4)]), X, Y, 96, lambda a, j: 1 - .035 * max(0, math.cos(a * 20)) ** 4)
        if cap: lathe(cap, round_([(ra * .7, 62), (ra * .7, 63, .4), (.01, 63.2)]), X, Y, 64)
        a = rnd.uniform(-1.2, 1.2)
        with at(T(X * mm, Y * mm, -(.0632 if cap else .0624)) @ Rt('Z', a)): plate(wh, -.7, ra * .25, .7, ra * .72, -.25, .1)
    for x in (66, 127, 188): kb(x, 179, 14)
    kb(246, 118, 19, redk); kb(400, 118, 19, redk)
    for y in (100, 137):
        for x in (289, 324, 359): kb(x, y, 11)
    for x in (284, 311, 338, 365): lathe(kn, round_([(4.8, 46), (4.8, 49.5, .8), (.01, 49.8)]), *P_(x, 72), 40)
    for i in range(10): slab(plastic('fxs', (150, 150, 156), .4), 225 + i * 19.6, 172, 13, 9, 2, [(0, 46), (0, 50, .8), (2, 50.3)])
    def foot(x, y, rgb):
        X, Y = P_(x, y); lathe(kn, round_([(24, 45), (24, 48, 1), (21, 48.4)]), X, Y, 96); lathe(glow('r%d%d%d' % rgb, rgb, .9), round_([(22, 48), (22, 49.4, .6), (18.4, 49.4, .6), (18.4, 48)]), X, Y, 96); lathe(nickel, [(17, 47), (17, 51), (14.7, 52.5)], X, Y, 6); lathe(nickel, round_([(12, 50), (12, 60, 1), (11, 66, 3.4), (.01, 67.6)]), X, Y, 80)
    for i, q in enumerate(((255, 69, 58), (255, 69, 58), (255, 214, 10), (10, 132, 255))): foot(62 + i * 112, 256, q); foot(62 + i * 112, 344, (64, 200, 224))
    slab(gl, 500, 44, 72, 19, 4, [(0, 45), (0, 46.6, .6), (2, 46.8)]); [slab(glow('led', (48, 209, 88), 2.), 508 + i * 15, 50, 10, 7, 1.5, [(0, 46.8), (0, 47.2)]) for i in range(4)]
    slab(body_, 470, 84, 118, 300, 9, [(0, 45), (0, 62, 5), (5, 66, 2), (8, 66)]); slab(rub, 477, 92, 104, 284, 6, [(0, 65), (0, 68, 1.2), (3, 68.4)]); cx = P_(529, 0)[0]
    for i in range(11):
        y = P_(0, 106 + i * 24)[1]
        for s in (-1, 1):
            with at(T((cx + s * 24) * mm, y * mm, -.0683) @ Rt('Z', s * .62)): loft(rub, 52, 8, 2, [(0, 0), (.6, 3, 1), (2.4, 3.3)])
LAMPS[0].data.energy = 30; LAMPS[0].location = (-.7, -1.1, 1.); LAMPS[0].rotation_euler = (-LAMPS[0].location).to_track_quat('-Z', 'Y').to_euler(); LAMPS[1].data.energy = 9
shot('gear-vox', 600, 400, 2.4, amp, exp=.55); shot('gear-gp200', 600, 400, 2.4, fx, exp=.45)
# ── Concerts: bills on a wall, a setlist on a stage floor. Blank: the page prints on them (css/concerts.css) ──
def leaf(m, w, h, fn, step=2.):
    """A sheet of paper that has been through something: fn(x, y) says how far it stands off, in mm, for arrays."""
    nx, ny = int(w / step) + 1, int(h / step) + 1; X, Y = np.meshgrid(np.linspace(-w / 2, w / 2, nx), np.linspace(-h / 2, h / 2, ny)); Z = np.maximum(fn(X, Y), .2) + .6
    v = np.stack([X * mm, Y * mm, -Z * mm], -1).reshape(-1, 3).tolist(); put(m, v, [(j * nx + i, j * nx + i + 1, (j + 1) * nx + i + 1, (j + 1) * nx + i) for j in range(ny - 1) for i in range(nx - 1)])
def creases(q, X, Y, w, h, n, amp, long=.35):   # short kinks, each a soft little ridge
    Z = np.zeros_like(X)
    for _ in range(n):
        x, y, a, l, s = q.uniform(-w / 2, w / 2), q.uniform(-h / 2, h / 2), q.uniform(0, math.pi), q.uniform(.08, long) * w, q.uniform(3, 9); u = (X - x) * math.cos(a) + (Y - y) * math.sin(a); d = -(X - x) * math.sin(a) + (Y - y) * math.cos(a) + .0009 * u * u * q.uniform(-1, 1)
        Z += q.uniform(-.3, 1) * amp * np.exp(-np.abs(d) / s) * np.exp(-(u / l) ** 2 * 2)
    return Z
def corner(X, Y, w, h, sx, sy, far, up): d = np.clip(1 - ((w / 2 - sx * X) + (h / 2 - sy * Y)) / far, 0, 1); return up * d ** 2
def fold(d, k, s=5.): return k * np.exp(-np.abs(d) / s)
BW, BH = 420, 594
def bill(kind):
    q = np.random.RandomState({'a': 3, 'b': 8, 'c': 21}[kind]); W, H = BW, BH
    def f(X, Y):
        Z = 1.6 + 1.4 * np.sin(X / 95 + q.uniform(0, 6)) * np.cos(Y / 130 + q.uniform(0, 6))
        if kind == 'a':   # it came folded in four, twice
            for d, k in ((X, 2.6), (Y, -2.2), (Y - H / 4, 2.), (Y + H / 4, 1.8)): Z += fold(d, k)
            Z += 2.2 * np.abs(np.sin(math.pi * Y / (H / 4) / 2)) + creases(q, X, Y, W, H, 14, 1.2) + corner(X, Y, W, H, 1, -1, 150, 26) + corner(X, Y, W, H, -1, -1, 80, 8)
        if kind == 'b':   # it came rolled up, and remembers
            Z += 30 * np.clip((-Y / H - .22) / .28, 0, 1) ** 2.2 * (1 + .25 * X / W) + 2.2 * np.sin(Y / 42) * np.exp(-((Y + 60) / 190) ** 2) + creases(q, X, Y, W, H, 12, 1.4)
        if kind == 'c':   # pasted wet: bubbles and long wrinkles
            for _ in range(16): x, a, s, l, y = q.uniform(-W / 2, W / 2), q.uniform(-.35, .35), q.uniform(2.5, 6), q.uniform(60, 200), q.uniform(-H / 2, H / 2); d = X - x - (Y - y) * math.tan(a) - 6 * np.sin(Y / 50 + x); Z += q.uniform(1., 2.8) * np.exp(-(d / s) ** 2) * np.exp(-((Y - y) / l) ** 2)
            Z += creases(q, X, Y, W, H, 18, 1.1) + corner(X, Y, W, H, -1, -1, 120, 20)
        return Z
    leaf(card('stock' + kind, (250, 246, 236), (240, 232, 214), .22, .0001), W, H, f)
def gig_light(on):   # the lamp over the stairs, and the red one round the corner
    LAMPS[0].data.energy = 34 if on else 11; LAMPS[0].location = (-.55, -.62, 1.15) if on else (-.35, -.75, .75); LAMPS[0].data.color = (1, .85, .66) if on else (1, .84, .62); LAMPS[1].data.energy = 15 if on else 4; LAMPS[1].location = (.95, -.4, -.35) if on else (.9, -.6, .25); LAMPS[1].data.color = (1, .30, .26) if on else (.6, .74, 1)
    for o in LAMPS: o.rotation_euler = (-o.location).to_track_quat('-Z', 'Y').to_euler()
gig_light(True)
for k in 'abc': shot('bill-' + k, BW + 80, BH + 80, 2.1, lambda: bill(k), 0, exp=.45)
def setlist():
    q = np.random.RandomState(5); W, H = 300, 424
    leaf(card('copy', (250, 249, 245), (240, 238, 230), .1, .00005), W, H, lambda X, Y: 1.2 + fold(Y, 2.4, 4) + fold(X + 4, -1.6, 4) + creases(q, X, Y, W, H, 26, 1.5) + corner(X, Y, W, H, 1, 1, 70, 5) + corner(X, Y, W, H, -1, -1, 90, 9), 1.5)
shot('setlist', 340, 464, 3, setlist, 0, exp=.5)
def strip(m, w, h, seed, fray, thick=.25):
    """A piece torn off a roll: the ends ragged, not quite flat."""
    q = random.Random(seed); n = 40; ends = [[(s * (w / 2 + q.uniform(-fray, fray)), h * (i / n - .5)) for i in range(n + 1)] for s in (-1, 1)]; k = 24; v = []
    for i in range(n + 1):
        a, b = ends[0][i], ends[1][i]
        for j in range(k + 1): t = j / k; x = a[0] + (b[0] - a[0]) * t; v.append((x * mm, a[1] * mm, -(thick + .15 + .5 * max(0, math.sin(x / 7 + seed)) ** 3 + .12 * math.sin(a[1] / 5 + x / 20)) * mm))
    put(m, v, [(i * (k + 1) + j, i * (k + 1) + j + 1, (i + 1) * (k + 1) + j + 1, (i + 1) * (k + 1) + j) for i in range(n) for j in range(k)])
def gaffer():
    m = M('gaf'); a = m.n('TexWave', wave_type='BANDS', bands_direction='X'); b = m.n('TexWave', wave_type='BANDS', bands_direction='Z')
    for w in (a, b): w.inputs['Scale'].default_value = 190.; w.inputs['Distortion'].default_value = .4; m.l(m.world(1.), w.inputs['Vector'])
    FLAT.add(m.m); return m.set(Base_Color=m.mix(m.ramp(m.noise(90., 5), .35, .75), srgb(26, 25, 25), srgb(58, 55, 52)), Roughness=.46, Normal=m.bump(m.math('ADD', m.math('MAXIMUM', a.outputs[1], b.outputs[1]), m.math('MULTIPLY', m.noise(30., 4), 3.)), .00022))
def masking():
    m = M('msk'); c_ = m.noise(1., 3, .6, (420, 60, 40)); FLAT.add(m.m); return m.set(Base_Color=m.mix(m.ramp(m.noise(70., 5), .3, .7), srgb(222, 198, 146), srgb(200, 172, 116)), Roughness=.6, Normal=m.bump(c_, .0004))
for i in (1, 2): shot(f'gaffer-{i}', 132, 66, 5, lambda: strip(gaffer(), 104, 48, i * 7, 2.6), 0, exp=.9)
for i in (1, 2): shot(f'tape-{i}', 100, 44, 5, lambda: strip(masking(), 82, 24, i * 5, 1.4, .15), 0, exp=.6)
gig_light(False)
def oldwall():
    """The boards the bills hang on: what was there before left its staples and its corners."""
    q = random.Random(12); w = wood('gw', (34, 14, 14), (74, 30, 26), (150, 3, 60), .5, .1, pores=.8, bump=.0005, dirt=.5); N = 16
    for i in range(N):
        x = -800 + i * 100
        with at(T(0, 0, q.uniform(0, .002)) @ T((x + 50) * mm) @ Rt('Y', q.uniform(-.5, .5)) @ T(-(x + 50) * mm)): plate(w, x + .9, -900, x + 99.1, 900, 0, 14)
    with at(T(0, 0, .006)): sheet(blk, 900, 900)
    rust = metal('rust', (150, 112, 84), .45); scr = [card('scr0', (206, 190, 158), (180, 160, 124), .3, .0003), card('scr1', (150, 44, 34), (120, 32, 28), .3, .0003), card('scr2', (60, 62, 80), (44, 46, 62), .3, .0003)]
    for _ in range(90):
        x, y = q.uniform(-780, 780), q.uniform(-780, 780)
        with at(T(x * mm, y * mm, -.0012) @ Rt('Z', q.uniform(-40, 40))): plate(rust, -5.5, -.45, 5.5, .45, -.8, .2)
    for i in range(11):   # a torn-off corner under its staple
        x, y, s = q.uniform(-740, 740), q.uniform(-740, 740), q.uniform(26, 84); n = 9; w_ = (q.uniform(.6, 1.5), q.uniform(.6, 1.5)); p = [(0, 0)] + [(s * (1 - t) * (1 + q.uniform(-.2, .2)) * w_[0], s * t * (1 + q.uniform(-.2, .2)) * w_[1]) for t in (j / n for j in range(n + 1))]
        with at(T(x * mm, y * mm, -.0022) @ Rt('Z', q.choice((0, 90, 180, 270)) + q.uniform(-9, 9))):
            put(q.choice(scr), [(a * mm, b * mm, -.0003 - .000012 * (a + b)) for j, (a, b) in enumerate(p)], [(0, j, j + 1) for j in range(1, len(p) - 1)]); plate(rust, 2, 5, 11, 5.9, -1.4, 0)
shot('bench-wall', 1600, 1600, 1.2, oldwall, exp=.35)
def stagefloor():
    m = M('stg'); w = m.noise(1., 5, .65, (5, 60, 90)); s = m.noise(7., 8, .72); g = m.noise(1., 5, .8, (40, 40, 700)); worn = m.math('MULTIPLY', m.ramp(s, .53, .7), m.ramp(g, .4, .62)); FLAT.add(m.m)
    m.set(Base_Color=m.mix(worn, m.mix(m.ramp(m.noise(20., 6), .3, .7), srgb(20, 19, 20), srgb(38, 35, 35)), srgb(112, 84, 60)), Roughness=m.ramp(m.noise(12., 6, .7), .3, .7, .34, .62), Normal=m.bump(m.math('ADD', w, m.math('MULTIPLY', worn, -1.5)), .0004)); planks(m.m, 640, 640, 5, .9)
    for i, (x, y, a, c_) in enumerate(((-250, 190, 12, (230, 196, 60)), (210, -230, -24, (222, 84, 120)))):   # where somebody has to stand
        t = card(f'spk{i}', c_, tuple(int(v * .8) for v in c_), .2, .0002)
        with at(T(x * mm, y * mm, -.0009) @ Rt('Z', a)): strip(t, 46, 9, 3 + i, 1.); strip(t, 9, 46, 5 + i, .5, .5)
shot('bench-stage', 640, 640, 3, stagefloor, exp=.75)
