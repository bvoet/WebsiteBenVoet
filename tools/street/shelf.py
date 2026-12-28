"""Collection's own shelf, straight from the front: blender -b -P shelf.py -- [spp] [px per mm] [passes]  ->  out/shelf/<pass>.png and shelf.json
plate: the bay with nothing in it, the shop's other records on either side. white: the same bay full of blank white sleeves (their light, to multiply a colour with).
black: the same in black gloss (what shines and what is worn, to add). front: one blank sleeve held in front of it. Millimetres, y up from the lower board, z away from you, 0 where the spines are."""
import sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent))
A = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []; SPP = int(A[0]) if A else 64; PPM = float(A[1]) if len(A) > 1 else 2.; WANT = A[2].split(',') if len(A) > 2 else ['plate', 'white', 'black', 'front']
sys.argv = ['x', '--', str(SPP), 'none']
from onbench import *
import json
OUT = ROOT / 'work/out/shelf'; OUT.mkdir(parents=True, exist_ok=True)
for q in LAMPS + [so]: bpy.data.objects.remove(q)
bg.inputs[0].default_value = (1, .93, .82, 1); bg.inputs[1].default_value = .1
def tube_(x, y, z, sx, sy, e, col, to=(0, 300, 0)):
    q = bpy.data.lights.new('t', 'AREA'); q.energy = e; q.color = col; q.shape = 'RECTANGLE'; q.size, q.size_y = sx * mm, sy * mm; o = bpy.data.objects.new('t', q); S.collection.objects.link(o); o.location = (x * mm, z * mm, y * mm); o.rotation_euler = (Vector((to[0] * mm, to[2] * mm, to[1] * mm)) - o.location).to_track_quat('-Z', 'Y').to_euler(); o.visible_camera = False
tube_(-250, 1750, -900, 1500, 70, 38, (1, .95, .82)); tube_(500, 1200, -2600, 900, 900, 8, (1, .9, .74)); tube_(-1500, 500, -1500, 500, 900, 4, (.72, .84, 1))   # the tube over the aisle, the shop behind you, the street
D, CY = 5000, 315; W, Y0, Y1 = 2200, -115, 765; INX = 614; R0, R1, DIV = 0, 372, 266; H = 315
cd.type = 'PERSP'; cam.location = (0, -D * mm, CY * mm); cd.sensor_width = 36; cd.lens = 36 * D / W; cd.shift_y = ((Y0 + Y1) / 2 - CY) / W; cd.clip_end = 20
rnd = random.Random(1984)
def row(x, n):
    out = []
    for _ in range(n): t = rnd.choice((11.6, 12.4, 12.8, 13.2, 13.2, 14)) if rnd.random() > .1 else rnd.uniform(18, 21); out.append((round(x, 2), round(t, 2))); x += t + .5
    return out
ROWS = [row(-INX + 5, 63), row(-INX + 5, 63)]
while any(r[-1][0] + r[-1][1] > DIV - 3 for r in ROWS): [r.pop() for r in ROWS if r[-1][0] + r[-1][1] > DIV - 3]
def sleeve(m, x0, t, y0, z=0., h=H, w=H):
    """spine to you, its long edges rounded, standing a hair crooked"""
    ra = min(3.2, t * .27); pr = round_([(w, x0), (0, x0, ra), (0, x0 + t, ra), (w, x0 + t)], 5); k = len(pr); a = rnd.gauss(0, .0011); n = 14; v = []
    dent = [rnd.gauss(0, .16) for _ in range(n + 1)]
    for i in range(n + 1): y = h * i / n; v += [((q + a * y) * mm, (z + p + (dent[i] if p < 1 else 0)) * mm, (y0 + y) * mm) for p, q in pr]
    f = [(i * k + j, i * k + j + 1, (i + 1) * k + j + 1, (i + 1) * k + j) for i in range(n) for j in range(k - 1)] + [tuple(range(k)), tuple(range(n * k, n * k + k))]
    me = bpy.data.meshes.new('s'); me.from_pydata(v, [], f); me.materials.append(m); me.polygons.foreach_set('use_smooth', [True] * len(f)); me.set_sharp_from_angle(angle=.9); o = bpy.data.objects.new('s', me); S.collection.objects.link(o); return o
def card(name, rgb, gloss=0.):
    m = M(name); n = m.noise(26., 6, .62, (1, 1, .3)); f = m.noise(420., 4, .6); s = m.noise(110., 6, .72, (1, 1, .12)); FLAT.add(m.m); c0 = srgb(*rgb)
    if gloss: return m.set(Base_Color=m.mix(m.ramp(s, .6, .74, 0, .55), c0, srgb(120, 114, 104)), Roughness=m.ramp(n, .3, .7, .24, .46), Coat_Weight=.35, Coat_Roughness=.2, Normal=m.bump(n, .0006))
    return m.set(Base_Color=m.mix(m.ramp(n, .35, .75, 0, .4), c0, srgb(*(int(q * .8) for q in rgb))), Roughness=.6, Normal=m.bump(m.math('ADD', n, m.math('MULTIPLY', f, .12)), .0008))
WHITE, BLACK = card('wh', (238, 238, 238)), card('bl', (5, 5, 5), 1.)
shelfw = wood('shelfw', (150, 104, 60), (206, 156, 100), (3, 110, 46), .46, pores=.45); shelfv = wood('shelfv', (150, 104, 60), (206, 156, 100), (46, 110, 3), .46, pores=.45, along='y'); back = wood('backw', (104, 70, 42), (146, 102, 62), (3, 70, 40), .6, pores=.15)
def pl(m, x0, y0, z0, x1, y1, z1): BEV[m if not hasattr(m, 'm') else m.m] = .0012; box(m, x0 * mm, y0 * mm, z0 * mm, x1 * mm, y1 * mm, z1 * mm)
def bay(alone=False):   # alone: nothing of it past its own uprights
    E_ = INX + 24 if alone else 2400
    pl(back, -E_, -400, 335, E_, 1300, 345)
    for y in (-22, 350, 722): pl(shelfw, -E_, y, -14, E_, y + 22, 334)
    pl(shelfw, -E_, -400, 0, E_, -22, 20)
    for x in (-INX - 24, INX): pl(shelfv, x, -400, -17, x + 24, 1300, 334)
    for y in (R0, R1): pl(shelfv, DIV, y, 2, DIV + 14, y + 350, 334)
COL = [(226, 220, 204), (34, 33, 36), (150, 36, 30), (30, 58, 104), (206, 156, 46), (52, 88, 64), (196, 92, 40), (96, 44, 70), (120, 112, 100), (236, 232, 224), (24, 24, 26), (70, 110, 130)]
WHO, WHAT = ('THE HARBOUR QUARTET', 'Midnight Trio', 'SOUTH COAST', 'Rain Hotel', 'Winter South', 'THE SLOW TRAINS', 'Blue Lanterns', 'EVENING FERRY', 'Paper Moon Band', 'Station Seven'), ('Sessions', 'LIVE', 'Songs for the last bus', 'Second Winter', 'HARBOUR LIGHTS', 'Night Drive', 'At the Pier', 'Vol. 2', 'Letters Home', 'STEREO')   # nobody's
FONTS = [bpy.data.fonts.load(f'C:/Windows/Fonts/{f}') for f in ('arialbd.ttf', 'arialn.ttf' if Path('C:/Windows/Fonts/arialn.ttf').exists() else 'arial.ttf', 'georgiab.ttf', 'framd.ttf')]
def word(m, text, x, y, z, size, room):
    c = bpy.data.curves.new('w', 'FONT'); c.body = text; c.font = rnd.choice(FONTS); c.size = size * 1.35 * mm; c.align_y = 'CENTER'; c.materials.append(m if not hasattr(m, 'm') else m.m); o = bpy.data.objects.new('w', c); S.collection.objects.link(o); bpy.context.view_layer.update()
    o.scale.x = min(1, room * mm / max(1e-6, o.dimensions.x)); o.location = (x * mm, z * mm, y * mm); o.rotation_euler = (math.pi / 2, math.pi / 2, 0)
def neighbours():
    ms = [card(f'n{i}', q) for i, q in enumerate(COL)]; ink = [card('i0', (20, 20, 22)), card('i1', (232, 226, 210))]
    for s in (-1, 1):
        for y in (R0, R1):
            x = INX + 27
            while x < 1290:
                t = rnd.uniform(11, 15); i = rnd.randrange(len(COL)); x0 = x if s > 0 else -x - t; z = rnd.uniform(0, 6); sleeve(ms[i], x0, t, y, z, H - rnd.uniform(0, 2)); q = ink[sum(COL[i]) < 330]; h = 292.
                word(q, f'{rnd.choice(WHO)}   {rnd.choice(WHAT)}', x0 + t / 2, y + 296, z - .7, min(t * .52, 7.5), 235)
                x += t + .5
def clear():
    for o in list(S.objects):
        if o.type in ('MESH', 'FONT'): bpy.data.objects.remove(o)
def shoot(name, view, exp=0.):
    flush(.0012); S.view_settings.view_transform = view; S.view_settings.look = 'AgX - Medium High Contrast' if view == 'AgX' else 'None'; S.view_settings.exposure = exp; r.film_transparent = name == 'front'
    r.resolution_x, r.resolution_y, r.resolution_percentage = round(W * PPM), round((Y1 - Y0) * PPM), 100; r.filepath = str(OUT / f'{name}.png'); bpy.ops.render.render(write_still=True); print('SHOT', name, r.resolution_x, r.resolution_y, flush=True)
st = rnd.getstate()
FACE = (DIV + 14 + INX) / 2 - H / 2   # the sleeve that stands with its front to you, beside the row
json.dump(dict(w=W, y0=Y0, y1=Y1, d=D, cy=CY, h=H, rows=[dict(y=y, slots=q) for y, q in zip((R1, R0), ROWS)], face=round(FACE, 2), inx=INX, div=DIV, ppm=PPM), open(OUT / 'shelf.json', 'w'))
if WANT == ['bay']:   # -> work/bay.blend: the bay, a rack beside it and the blank sleeves, for aisle.py to stand in the shop
    sets = {}
    for name in ('bay', 'white', 'black'):
        rnd.setstate(st); CUR['X'] = Matrix.Identity(4); had = set(S.objects)
        if name == 'bay': bay(True)
        else:
            m = WHITE if name == 'white' else BLACK
            for y, q in zip((R1, R0), ROWS):
                for x, t in q: sleeve(m, x, t, y, abs(rnd.gauss(0, 1.6)), H - rnd.uniform(0, 1.6))
                box(m, FACE * mm, y * mm, 40 * mm, (FACE + H) * mm, (y + H) * mm, 44 * mm)
        flush(.0012); q = bpy.data.collections.new(name); [q.objects.link(o) for o in S.objects if o not in had]; q.use_fake_user = True; sets[name] = q
    for m in bpy.data.materials:   # it is turned to face the aisle: the grain with it
        for n in (m.node_tree.nodes if m.node_tree else []):
            if n.type == 'MAPPING': a = n.inputs['Scale'].default_value; a[0], a[1] = a[1], a[0]
    bpy.data.libraries.write(str(ROOT / 'work/bay.blend'), set(sets.values()), fake_user=True); print('SHOT bay', [len(q.objects) for q in sets.values()]); sys.exit(0)
if WANT == ['case']:   # -> work/case.blend: the wishlist's own cabinet, shallow, for sleeves with their front to you; its light, and the blank sleeves. The sleeves' fronts are at z 0
    walnut = wood('walnut', (58, 34, 22), (104, 64, 40), (3, 110, 46), .34, pores=.35); walnutv = wood('walnutv', (58, 34, 22), (104, 64, 40), (46, 110, 3), .34, pores=.35, along='y')
    felt = M('felt'); FLAT.add(felt.m); q_ = felt.noise(900., 3, .7); felt = felt.set(Base_Color=felt.mix(felt.ramp(q_, .3, .8, 0, .5), srgb(28, 66, 52), srgb(16, 42, 34)), Roughness=.95, Sheen_Weight=.4, Normal=felt.bump(q_, .0007))
    brass = M('brass'); FLAT.add(brass.m); brass = brass.set(Base_Color=srgb(186, 142, 74), Metallic=1., Roughness=.28)
    tube = M('casetube'); FLAT.add(tube.m); tube = tube.set(Base_Color=srgb(255, 236, 200), Emission_Color=(1, .8, .52, 1), Emission_Strength=55.)
    sets = {}; E_ = INX + 24
    for name in ('case', 'wwhite', 'wblack'):
        rnd.setstate(st); CUR['X'] = Matrix.Identity(4); had = set(S.objects)
        if name == 'case':
            pl(felt, -E_, -1000, 106, E_, 1250, 112)
            for y in (-22, 350, 722): pl(walnut, -INX, y, -44, INX, y + 22, 106)
            for y in (0, 372): pl(brass, -INX, y, -3, INX, y + 5, -1.5)   # the rail they stand behind
            for y in (350, 722): pl(walnut, -INX, y - 13, -44, INX, y, -36); pl(tube, -INX + 30, y - 9, -31, INX - 30, y - 2, -24)   # a strip of light behind the edge of the board
            for x in (-INX - 24, INX): pl(walnutv, x, -1000, -47, x + 24, 1250, 106)
            pl(walnut, -INX, 1226, -47, INX, 1250, 106); pl(walnut, -INX, -1000, -34, INX, -900, 106)
            for a, b_, z in ((-INX, 8, -30), (-8, INX, -18)): pl(walnut, a, -900, z, b_, -24, z + 10)   # two doors that slide, a brass cup in each
            for x in (-60, 60): pl(brass, x - 9, -330, -33 if x < 0 else -21, x + 9, -210, -29 if x < 0 else -17)
        else:
            m = WHITE if name == 'wwhite' else BLACK
            for y in (R1, R0): box(m, -INX * mm, y * mm, 0, INX * mm, (y + H) * mm, 4 * mm)
        flush(.0012); q = bpy.data.collections.new(name); [q.objects.link(o) for o in S.objects if o not in had]; q.use_fake_user = True; sets[name] = q
    for m in bpy.data.materials:
        for n in (m.node_tree.nodes if m.node_tree else []):
            if n.type == 'MAPPING': a = n.inputs['Scale'].default_value; a[0], a[1] = a[1], a[0]
    bpy.data.libraries.write(str(ROOT / 'work/case.blend'), set(sets.values()), fake_user=True); print('SHOT case', [len(q.objects) for q in sets.values()]); sys.exit(0)
for name in WANT:
    clear(); rnd.setstate(st); CUR['X'] = Matrix.Identity(4)
    if name == 'front':   # held up where it is looked at
        sleeve_ = sleeve(WHITE, -H / 2, 0, 0); bpy.data.objects.remove(sleeve_); n = 40
        v = [((-H / 2 + H * i / n) * mm, (-1500 + 1.6 * math.sin(i / n * math.pi) * math.sin(j / n * 2.6)) * mm, (R0 + 200 + H * j / n) * mm) for j in range(n + 1) for i in range(n + 1)]
        me = bpy.data.meshes.new('f'); me.from_pydata(v, [], [(j * (n + 1) + i, j * (n + 1) + i + 1, (j + 1) * (n + 1) + i + 1, (j + 1) * (n + 1) + i) for j in range(n) for i in range(n)]); me.materials.append(WHITE); me.polygons.foreach_set('use_smooth', [True] * n * n); S.collection.objects.link(bpy.data.objects.new('f', me)); shoot(name, 'Standard', .45); continue
    bay(); neighbours()
    if name != 'plate':
        m = WHITE if name == 'white' else BLACK
        for y, q in zip((R1, R0), ROWS):
            for x, t in q: sleeve(m, x, t, y, abs(rnd.gauss(0, 1.6)), H - rnd.uniform(0, 1.6))
            box(m, FACE * mm, y * mm, 40 * mm, (FACE + H) * mm, (y + H) * mm, 44 * mm)
    shoot(name, 'AgX' if name == 'plate' else 'Standard', .55 if name == 'plate' else -.22 if name == 'white' else 0)
print('SHOT slots', [len(q) for q in ROWS])
