"""Ben's Telecaster Thinline, close enough to hold. blender -b -P axe.py -- <finish> <what> spp height
what: turn:0:72:1 of 72 (every 5 degrees), or view names front,three,edge,back,close,head  ->  out/axe2/<finish>-<name>.png, transparent
x across (treble is +), y into the body from its top, z up the neck from the saddles; millimetres in here, metres in the scene."""
import bpy, bmesh, json, math, sys, time, random
from pathlib import Path
from mathutils import Vector, Matrix
import numpy as np
W_ = Path(__file__).resolve().parent; sys.path.insert(0, str(W_)); FIN, WHAT, SPP, HGT = (sys.argv[sys.argv.index('--') + 1:] + ['', '', '64', '1200'])[:4]; SPP, HGT = int(SPP), int(HGT)
bpy.ops.wm.read_factory_settings(use_empty=True)
from lib import M, srgb
S = bpy.context.scene; K = .001; D = json.loads((W_ / 'axe.json').read_text()); RIG = bpy.data.objects.new('axe', None); S.collection.objects.link(RIG); R = random.Random(3)

# ── shapes ──
def outline(p, k=10):
    """The same curve js/gear-art.js draws: smooth through the points, a corner where one ends in 1. (along, across) comes out as (x, z)."""
    n = len(p); at = lambda i: p[i % n]; ln = lambda a, b: math.hypot(b[0] - a[0], b[1] - a[1]) or 1; out = []
    def slope(i): a, b, c = at(i - 1), at(i), at(i + 1); u, v = ln(a, b), ln(b, c); return [((b[j] - a[j]) / u * v + (c[j] - b[j]) / v * u) / (u + v) for j in (0, 1)]
    for i in range(n):
        a, b = at(i), at(i + 1); ca, cb = len(a) > 2, len(b) > 2
        if ca and cb: out.append((a[1], a[0])); continue
        l = ln(a, b) / 3; ch = [(b[j] - a[j]) / 3 / l for j in (0, 1)]; s = ch if ca else slope(i); e = ch if cb else slope(i + 1); P = [a, [a[j] + s[j] * l for j in (0, 1)], [b[j] - e[j] * l for j in (0, 1)], b]
        for q in range(k): t = q / k; w = ((1 - t) ** 3, 3 * t * (1 - t) ** 2, 3 * t * t * (1 - t), t ** 3); out.append((sum(w[m] * P[m][1] for m in range(4)), sum(w[m] * P[m][0] for m in range(4))))
    return out
def rrect(cx, cz, w, h, r, n=6): return [(cx + sx * (w / 2 - r) + r * math.cos(a), cz + sz * (h / 2 - r) + r * math.sin(a)) for sx, sz, q in ((1, 1, 0), (-1, 1, 1), (-1, -1, 2), (1, -1, 3)) for a in ((q + i / n) * math.pi / 2 for i in range(n + 1))]
def add(name, bm, mat, bevel=0., seg=3, smooth=True, angle=40):
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces); me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free(); o = bpy.data.objects.new(name, me); S.collection.objects.link(o); o.parent = RIG
    if mat: me.materials.append(mat)
    for p in me.polygons: p.use_smooth = smooth
    if bevel: b = o.modifiers.new('b', 'BEVEL'); b.width = bevel * K; b.segments = seg; b.limit_method = 'ANGLE'; b.angle_limit = math.radians(angle); b.harden_normals = True
    elif smooth: me.set_sharp_from_angle(angle=math.radians(angle))
    return o
def prism(name, pts, y0, y1, mat, bevel=0., seg=3, rot=None):
    bm = bmesh.new(); f = (lambda p: Vector(p) * K) if rot is None else (lambda p: rot @ (Vector(p)) * K)
    a = [bm.verts.new(f((x, y0, z))) for x, z in pts]; b = [bm.verts.new(f((x, y1, z))) for x, z in pts]; n = len(pts)
    bm.faces.new(a); bm.faces.new(b[::-1])
    for i in range(n): bm.faces.new((a[i], b[i], b[(i + 1) % n], a[(i + 1) % n]))
    return add(name, bm, mat, bevel, seg)
def lathe(name, prof, o, ax, mat, n=40, knurl=0, bevel=0.):
    """Turned: (radius, height) pairs, standing at o along ax."""
    ax = Vector(ax).normalized(); u = ax.orthogonal().normalized(); v = ax.cross(u); o = Vector(o); bm = bmesh.new(); rs = []
    for r, h in prof:
        if r <= 0: rs.append([bm.verts.new((o + ax * h) * K)]); continue
        rs.append([bm.verts.new((o + ax * h + (u * math.cos(t) + v * math.sin(t)) * (r - (knurl if i % 2 and r > prof[0][0] - .2 else 0))) * K) for i, t in ((i, 2 * math.pi * i / n) for i in range(n))])
    for a, b in zip(rs, rs[1:]):
        for i in range(n):
            j = (i + 1) % n; q = [a[i % len(a)], a[j % len(a)], b[j % len(b)], b[i % len(b)]]; q = list(dict.fromkeys(q))
            if len(q) > 2: bm.faces.new(q)
    return add(name, bm, mat, bevel, 2, angle=32)
def wire(name, pts, r, mat, n=8, close=False):
    pts = [Vector(p) for p in pts]; bm = bmesh.new(); rs = []; prev = None
    for i, p in enumerate(pts):
        d = (pts[min(i + 1, len(pts) - 1)] - pts[max(i - 1, 0)]).normalized(); a = d.orthogonal().normalized() if prev is None else (prev - d * prev.dot(d)).normalized(); prev = a; b = d.cross(a); rr = r[i] if isinstance(r, list) else r
        rs.append([bm.verts.new((p + (a * math.cos(t) + b * math.sin(t)) * rr) * K) for t in (2 * math.pi * k / n for k in range(n))])
    for a, b in zip(rs, rs[1:]):
        for i in range(n): bm.faces.new((a[i], a[(i + 1) % n], b[(i + 1) % n], b[i]))
    bm.faces.new(rs[0][::-1]); bm.faces.new(rs[-1]); return add(name, bm, mat, angle=60)
def loft(name, secs, mat, angle=50):
    bm = bmesh.new(); rs = [[bm.verts.new(Vector(p) * K) for p in s] for s in secs]; n = len(secs[0])
    for a, b in zip(rs, rs[1:]):
        for i in range(n): bm.faces.new((a[i], a[(i + 1) % n], b[(i + 1) % n], b[i]))
    bm.faces.new(rs[0][::-1]); bm.faces.new(rs[-1]); return add(name, bm, mat, angle=angle)
def screw(x, y, z, r, mat, ax=(0, -1, 0), slot=True):
    lathe('screw', [(r, 0), (r, r * .25), (r * .8, r * .5), (r * .4, r * .62), (0, r * .66)], (x, y, z), ax, mat, 20)
    if slot:
        t = R.random() * 3.1; a = Vector(ax); u = a.orthogonal().normalized(); v = a.cross(u); q = Vector((x, y, z)) + a * r * .6
        for m in (0, 1): d = (u * math.cos(t + m * 1.571) + v * math.sin(t + m * 1.571)) * r * .55; wire('slot', [q - d, q + d], r * .13, black, 5)

# ── materials ──
PEG = {   # a tuner's button, flat: how far out along its shaft, how far across. The oval is Fender's, the kidney a Rotomatic's
 'oval': [[0, -2.7, 1], [1.4, -4], [4, -7.6], [8, -9], [11.8, -7.6], [13.6, -4], [13.9, 0], [13.6, 4], [11.8, 7.6], [8, 9], [4, 7.6], [1.4, 4], [0, 2.7, 1]],
 'kidney': [[0, -3, 1], [1.5, -4.2], [4.2, -8.4], [8.4, -10.4], [13, -9.4], [15.2, -5.4], [14.9, 0], [15.2, 5.4], [13, 9.4], [8.4, 10.4], [4.2, 8.4], [1.5, 4.2], [0, 3, 1]]}
def peg(kind, at, ax, ang, mat, thick=5., stem=(3.3, 2.6)):
    """The button at the end of a shaft: at, along ax, turned ang round it. A collar, a neck and a paddle with a soft rim."""
    ax = Vector(ax).normalized(); at = Vector(at); wd = Vector((0, 1, 0)).cross(ax).normalized(); wd = Matrix.Rotation(ang, 3, ax) @ wd; th = ax.cross(wd); rot = Matrix((ax, th, wd)).transposed()
    lathe('pegneck', [(stem[1], -4), (stem[0], -3.4), (stem[0], -2.2), (stem[1], -1.6), (stem[1], 1.6)], at, ax, mat, 28)
    h = thick / 2; pts = [(a, b) for b, a in outline(PEG[kind], 8)]; bm = bmesh.new(); rs = []   # rings from the middle of one side, over the rim, to the other: the faces are a little hollow
    cx = sum(q[0] for q in pts) / len(pts)
    for k, y in [(.0, -h * .8), (.45, -h * .84), (.72, -h * .97), (.86, -h), (.95, -h * .8), (.99, -h * .42), (1, 0), (.99, h * .42), (.95, h * .8), (.86, h), (.72, h * .97), (.45, h * .84), (0, h * .8)]:
        f = lambda x, z: (at + rot @ Vector((cx + (x - cx) * k, y, z * k))) * K
        rs.append([bm.verts.new(f(0, 0))] if k == 0 else [bm.verts.new(f(x, z)) for x, z in pts])
    for a, b in zip(rs, rs[1:]):
        n = max(len(a), len(b))
        for i in range(n): bm.faces.new([q for q in dict.fromkeys((a[i % len(a)], a[(i + 1) % len(a)], b[(i + 1) % len(b)], b[i % len(b)]))])
    return add('button', bm, mat, angle=70)
def text(s, size, at, along, up, mat, deep=.05, spacing=1.):
    """Letters lying on a face: at their left foot, along where they run, up where their heads are."""
    c = bpy.data.curves.new('t', 'FONT'); c.body = s; c.size = size; c.extrude = deep / 2; c.space_character = spacing; o = bpy.data.objects.new('t', c); S.collection.objects.link(o); bpy.context.view_layer.update(); me = bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get())); bpy.data.objects.remove(o)
    at, along, up = Vector(at), Vector(along).normalized(), Vector(up).normalized(); n = along.cross(up); bm = bmesh.new(); bm.from_mesh(me)
    for v in bm.verts: v.co = (at + along * v.co.x + up * v.co.y + n * v.co.z) * K
    return add('text', bm, mat)
def obj(m): return m.n('TexCoord').outputs['Object']
def field(m, scale, stretch, detail=5, rough=.6, dist=0.):
    mp = m.n('Mapping'); mp.inputs['Scale'].default_value = stretch; m.l(obj(m), mp.inputs[0]); x = m.n('TexNoise'); x.inputs['Scale'].default_value = scale; x.inputs['Detail'].default_value = detail; x.inputs['Roughness'].default_value = rough; x.inputs['Distortion'].default_value = dist; m.l(mp.outputs[0], x.inputs[0]); return x.outputs[0]
def metal(name, rgb, rough, scr=.06):
    m = M(name); m.set(Base_Color=srgb(*rgb), Metallic=1.); return m.set(Roughness=m.ramp(field(m, 180, (1, 1, 1), 4), .3, .7, rough, rough + scr))
def plain(name, rgb, rough=.4, coat=0.): m = M(name); return m.set(Base_Color=srgb(*rgb), Roughness=rough, Coat_Weight=coat, Coat_Roughness=.05)
chrome, steel, nickel = metal('chrome', (222, 224, 226), .05), metal('steel', (188, 188, 186), .2), metal('wound', (170, 164, 150), .32)
fretm = metal('fret', (205, 203, 196), .13); black = plain('black', (9, 9, 10), .35); bone = plain('bone', (226, 218, 196), .35, .3); ink = plain('ink', (14, 12, 11), .25, 1.); whitep, blackp = plain('plyw', (216, 212, 200), .4), plain('plyb', (16, 16, 17), .4)
def pearl():
    m = M('pearl'); warp = m.n('Mapping'); w = m.n('TexNoise'); w.inputs['Scale'].default_value = 60; m.l(obj(m), w.inputs[0]); v = m.n('VectorMath', operation='SCALE'); m.l(w.outputs[1], v.inputs[0]); v.inputs['Scale'].default_value = .011; a = m.n('VectorMath', operation='ADD'); m.l(obj(m), a.inputs[0]); m.l(v.outputs[0], a.inputs[1])
    c = []
    for s, st in ((95, (1, .2, 1.5)), (150, (1.6, .2, .8))):
        mp = m.n('Mapping'); mp.inputs['Scale'].default_value = st; m.l(a.outputs[0], mp.inputs[0]); x = m.n('TexVoronoi'); x.inputs['Scale'].default_value = s; m.l(mp.outputs[0], x.inputs[0]); b = m.n('SeparateColor'); m.l(x.outputs['Color'], b.inputs[0]); c.append(b)
    t = m.math('MULTIPLY', m.math('ADD', c[0].outputs[0], c[1].outputs[1]), .5); lw = m.n('LayerWeight'); lw.inputs[0].default_value = .35
    sh = m.math('ADD', t, m.math('MULTIPLY', lw.outputs[1], .35)); col = m.mix(m.ramp(sh, .15, .95), srgb(176, 174, 168), srgb(246, 243, 234))
    return m.set(Base_Color=col, Metallic=m.ramp(t, .5, .9, 0, .45), Roughness=m.ramp(t, .1, .9, .42, .2), Coat_Weight=1., Coat_Roughness=.04)
def edge_map(pts, n=360):
    """How far inside the outline every spot of the body is, as a picture: the sunburst follows it."""
    g = np.stack(np.meshgrid(np.linspace(-180, 180, n), np.linspace(-150, 290, n)), -1); p = np.array(pts); q = np.roll(p, -1, 0); best = np.full((n, n), 1e9); ins = np.zeros((n, n), bool)
    for a, b in zip(p, q):
        d = b - a; t = np.clip(((g - a) @ d) / (d @ d + 1e-9), 0, 1); best = np.minimum(best, np.hypot(*np.moveaxis(g - a - t[..., None] * d, -1, 0))); c = (a[1] > g[..., 1]) != (b[1] > g[..., 1]); ins ^= c & (g[..., 0] < (b[0] - a[0]) * (g[..., 1] - a[1]) / (b[1] - a[1] + 1e-12) + a[0])
    v = np.where(ins, best, 0) / 100; im = bpy.data.images.new('edge', n, n, float_buffer=True); im.colorspace_settings.name = 'Non-Color'; px = np.ones((n, n, 4), np.float32); px[..., :3] = v[..., None]; im.pixels.foreach_set(px.ravel()); im.pack(); return im
def ash(m, light, dark):
    """Flat-sawn ash: growth rings cut lengthwise, pores drawn out along the grain."""
    sp = m.n('SeparateXYZ'); m.l(obj(m), sp.inputs[0]); x, y, z = sp.outputs; lo = field(m, 7, (1, 1, .22), 3, .5); lo2 = field(m, 26, (1, 1, .12), 3, .5)
    r = m.math('SQRT', m.math('ADD', m.math('POWER', m.math('ADD', x, .022), 2), m.math('POWER', m.math('SUBTRACT', y, .16), 2)), 0); r = m.math('ADD', r, m.math('MULTIPLY', m.math('POWER', m.math('SUBTRACT', z, .03), 2), .22))
    r = m.math('ADD', r, m.math('ADD', m.math('MULTIPLY', lo, .05), m.math('MULTIPLY', lo2, .006))); fr = m.math('FRACT', m.math('MULTIPLY', r, 430), 0)
    band = m.math('MULTIPLY', m.math('POWER', fr, 3.), m.ramp(field(m, 40, (1, 1, .1), 3), .3, .7, .45, 1)); pore = m.math('MULTIPLY', m.ramp(field(m, 1300, (1, 1, .03), 3, .6), .52, .62), m.ramp(band, 0, .5, .25, 1))
    return m.mix(m.math('MAXIMUM', m.math('MULTIPLY', band, .5), m.math('MULTIPLY', pore, .8)), m.mix(m.ramp(lo2, .35, .65), light, tuple(c * .88 for c in light[:3]) + (1,)), dark), band
def body_mat(pts):
    m = M('body'); C = dict(Coat_Weight=1., Coat_Roughness=.025, Coat_IOR=1.55)
    if FIN == 'natural': c, b = ash(m, srgb(222, 160, 88), srgb(158, 92, 40)); return m.set(Base_Color=c, Roughness=.38, **C)
    if FIN == 'sunburst':
        c, b = ash(m, srgb(236, 164, 66), srgb(176, 98, 34)); sp = m.n('SeparateXYZ'); m.l(obj(m), sp.inputs[0]); cb = m.n('CombineXYZ'); m.l(m.ramp(sp.outputs[0], -.18, .18), cb.inputs[0]); m.l(m.ramp(sp.outputs[2], -.15, .29), cb.inputs[1])
        t = m.n('TexImage', image=edge_map(pts), extension='EXTEND'); m.l(cb.outputs[0], t.inputs[0]); e = m.math('ADD', t.outputs[0], m.ramp(field(m, 14, (1, 1, 1), 2), .3, .7, -.03, .03))
        c = m.mix(m.ramp(e, .62, .36), c, m.mix(1., c, srgb(214, 72, 34), 'MULTIPLY')); c = m.mix(m.ramp(e, .40, .16), c, srgb(20, 9, 7)); return m.set(Base_Color=c, Roughness=.35, **C)
    if FIN == 'white': return m.set(Base_Color=srgb(236, 230, 210), Roughness=.35, **C)
    a = {'blue': (34, 92, 150), 'red': (158, 14, 24)}[FIN]; f = m.n('TexVoronoi'); f.inputs['Scale'].default_value = 2600; m.l(obj(m), f.inputs[0]); s = m.n('SeparateColor'); m.l(f.outputs['Color'], s.inputs[0])
    return m.set(Base_Color=m.mix(m.ramp(s.outputs[0], 0, 1), srgb(*(v * .82 for v in a)), srgb(*(min(255, v * 1.2) for v in a))), Metallic=.8, Roughness=m.ramp(s.outputs[1], 0, 1, .26, .42), **C)
def maple(face=False):
    m = M('maple' + str(face)); g = field(m, 420, (1, 1, .03), 4, .6); lo = field(m, 30, (1, 1, .25), 3); fig = field(m, 70, (.5, .5, 1), 3, .5, .6)
    c = m.mix(m.ramp(g, .35, .7), srgb(230, 172, 84), srgb(208, 144, 60)); c = m.mix(m.ramp(lo, .3, .7, 0, .35), c, srgb(236, 180, 82)); c = m.mix(m.ramp(fig, .45, .7, 0, .18), c, srgb(188, 122, 50))
    if not face:   # the walnut strip up the back that covers the truss rod
        sp = m.n('SeparateXYZ'); m.l(obj(m), sp.inputs[0]); x, y, z = sp.outputs; over = m.math('MAXIMUM', m.math('SUBTRACT', .312, z), m.math('SUBTRACT', z, .628)); d = m.math('SQRT', m.math('ADD', m.math('POWER', x, 2), m.math('POWER', m.math('MAXIMUM', over, 0), 2)), 0)
        c = m.mix(m.math('MULTIPLY', m.ramp(d, .0031, .0029), m.math('GREATER_THAN', y, .004)), c, m.mix(m.ramp(g, .35, .7), srgb(92, 52, 28), srgb(62, 34, 20)))
    return m.set(Base_Color=c, Roughness=.32, Coat_Weight=1., Coat_Roughness=.035)

# ── the body: ash, rounded over, hollow behind the f-hole ──
# the wood under the neck's heel runs on beside it
tb = D['TELE_BODY'][:-1] + [[208, 29], [215, 27.5, 1], [258, 27, 1]]; BODY = outline(tb, 14); bm_ = body_mat(BODY); inside = plain('inside', (112, 74, 40), .8)
body = prism('body', BODY, 0, 44.5, bm_)
def cut(o, k):
    k.hide_render = True; b = o.modifiers.new('c', 'BOOLEAN'); b.object = k; b.operation = 'DIFFERENCE'; b.solver = 'EXACT'
def fhole():
    c = [(54, 13.5, 3.7), (58, 14.2, 3.5), (64, 11.5, 2.7), (68, 6, 2.8), (67.5, 0, 3.6), (62, -4, 4.1), (50, -5, 4.4), (34, -3.6, 5.4), (17, -1.6, 7.4), (4, -.3, 10.2), (0, 0, 11.4)]; c += [(-u, -v, w) for u, v, w in c[-2::-1]]; q = []
    for i in range(len(c) - 1):   # finer
        p = [c[max(0, i - 1)], c[i], c[i + 1], c[min(len(c) - 1, i + 2)]]
        for t in (j / 6 for j in range(6)): q.append(tuple(.5 * (2 * p[1][k] + (p[2][k] - p[0][k]) * t + (2 * p[0][k] - 5 * p[1][k] + 4 * p[2][k] - p[3][k]) * t * t + (3 * p[1][k] - p[0][k] - 3 * p[2][k] + p[3][k]) * t ** 3) for k in range(3)))
    q.append(c[-1]); L, R_ = [], []
    for i, (u, v, w) in enumerate(q): a, b = q[max(0, i - 1)], q[min(len(q) - 1, i + 1)]; t = math.atan2(b[1] - a[1], b[0] - a[0]); L.append((u - math.sin(t) * w, v + math.cos(t) * w)); R_.append((u + math.sin(t) * w, v - math.cos(t) * w))
    def cap(i, j, s): u, v, w = q[i]; a = math.atan2(q[i][1] - q[j][1], q[i][0] - q[j][0]); return [(u + w * math.cos(a + s * t), v + w * math.sin(a + s * t)) for t in (math.pi / 2 - math.pi * k / 8 for k in range(1, 8))]
    pts = L + cap(-1, -2, 1) + R_[::-1] + cap(0, 1, 1); th = math.radians(25); return [(-93 + u * math.sin(th) + v * math.cos(th), 50 + u * math.cos(th) - v * math.sin(th)) for u, v in pts]
FH = fhole(); room = prism('room', [(-30, 175), (-60, 150), (-88, 128), (-112, 100), (-122, 60), (-140, 20), (-146, -30), (-132, -80), (-90, -112), (-40, -112), (-34, -40), (-32, 60)], 5, 38, inside); cut(body, room); cut(body, prism('fh', FH, -10, 20, inside))
b = body.modifiers.new('b', 'BEVEL'); b.width = .0052; b.segments = 5; b.limit_method = 'WEIGHT'
at_ = body.data.attributes.new('bevel_weight_edge', 'FLOAT', 'EDGE')
for i, e in enumerate(body.data.edges):
    v0, v1 = (body.data.vertices[v].co for v in e.vertices)
    if abs(v0.y - v1.y) < 1e-6: at_.data[i].value = 1.
body.modifiers.move(2, 0); wn = body.modifiers.new('w', 'WEIGHTED_NORMAL'); wn.keep_sharp = False; wn.weight = 100; body.data.set_sharp_from_angle(angle=math.radians(50))
# ── the guard: pearl over black over white ──
g = [list(p) for p in D['THINLINE_GUARD']]
for p in g:
    if p[1] > 66 and p[0] < 70: k = min(1, (70 - p[0]) / 100); p[0] -= 11 * k; p[1] += 4 * k
G = outline(g, 12); prism('g1', G, -.9, 0, whitep); prism('g2', G, -1.4, -.9, blackp); prism('g3', G, -2.5, -1.4, pearl(), .35, 2)
sc_ = [(-43, 212), (-63, 177), (-45, 110), (-54, 50), (49, 27), (82, -41), (120, -82), (139, -35), (126, 25), (97, 112), (113, 180), (84, 186)]
for x, z in sc_: screw(x, -2.5, z, 2.7, chrome)
# ── two wide-range humbuckers under chrome covers ──
for z in (150, 51):
    prism('pu', rrect(0, z, 74, 41, 4), -8.6, 0, chrome, 1.5, 4)
    for i in range(6): lathe('pole', [(2.6, 0), (2.6, .5), (2.3, .75), (0, .75)], ((i - 2.5) * 10.3, -8.5, z + (10.5 if i < 3 else -10.5)), (0, -1, 0), steel, 24); t = R.random() * 3; wire('slot', [((i - 2.5) * 10.3 + s * 2.1 * math.cos(t), -9.25, z + (10.5 if i < 3 else -10.5) + s * 2.1 * math.sin(t)) for s in (-1, 1)], .33, black, 5)
    for x in (-42, 42): screw(x, -2.5, z, 2.1, chrome)
# ── bridge: a bent plate, six bent steel saddles ──
prism('plate', rrect(0, -10, 73, 44, 2), -2, 0, chrome, .5, 2); prism('lip', [(-36.5, -32), (36.5, -32), (36.5, -29.8), (-36.5, -29.8)], -9.5, -1, chrome, .5, 2)
for x in (-32, 0, 32): screw(x, -2, 8, 2.6, chrome)
STR = [(i - 2.5) * 10.8 for i in range(6)]; GA = [.58, .46, .34, .215, .165, .127]; SY = [-13.2 - .5 * (1 - abs(i - 2.5) / 2.5) for i in range(6)]
for i, x in enumerate(STR):
    z0 = [-2.5, -1, 0, -3, -1.6, 0][i]; y = SY[i] + GA[i]; bm = bmesh.new(); pr = [(z0 + 2.6, -2.6), (z0 + 2.2, y + 2.2), (z0 + 1, y + .5), (z0 - 1, y), (z0 - 4, y + .4), (z0 - 8, y + 2.4), (z0 - 17, y + 3.1), (z0 - 17.2, -4)]; th = 1.
    loft('saddle', [[(x + a, p[1], p[0]) for a, p in ((-5.1, p), (5.1, p))] + [(x + 5.1, p[1] + th, p[0] - .5), (x - 5.1, p[1] + th, p[0] - .5)] for p in pr], chrome, 60)
    for a in (-3.4, 3.4): lathe('grub', [(1.25, 0), (1.25, 8.5), (.7, 8.8), (0, 8.8)], (x + a, -2, z0 - 6), (0, -1, 0), steel, 14)
    lathe('inton', [(1.3, 0), (1.3, 15)], (x, -6.2, -30), (0, 0, 1), steel, 14); screw(x, -6.2, -32, 2.5, chrome, (0, 0, -1)); wire('spring', [(x + 2.1 * math.cos(t), -6.2 + 2.1 * math.sin(t), -29.5 + t / (2 * math.pi) * 1.45) for t in (k * math.pi / 6 for k in range(12 * (6 + int(z0 + 4))))], .3, steel, 6)
# ── knobs, switch, jack, strap buttons ──
for x, z in ((103, -6), (118, -55)): lathe('knob', [(9.4, 0), (9.4, 13.5), (9., 14.6), (8.2, 15), (0, 15.2)], (x, -3.4, z), (0, -1, 0), chrome, 120, .28); lathe('skirt', [(6, 0), (6, 1)], (x, -2.5, z), (0, -1, 0), black)
wire('slit', [(86, -2.62, 60), (92, -2.62, 38)], .9, black, 8); lathe('lever', [(1.7, 0), (1.7, 9)], (88, -2.5, 53), (0, -1, .12), chrome, 12); lathe('tip', [(3.6, 7), (6.1, 7.6), (6.1, 10), (3.9, 11), (3.7, 17), (3.2, 18.2), (0, 18.6)], (88, -2.5, 53), (0, -1, .12), black, 28); [screw(x, -2.5, z, 1.8, chrome) for x, z in ((83, 70), (94, 30))]
def side(z):
    c = [(a, b) for a, b in zip(BODY, BODY[1:] + BODY[:1]) if a[0] > 60 and min(a[1], b[1]) <= z <= max(a[1], b[1]) and a != b]; a, b = c[0]; d = Vector((b[0] - a[0], 0, b[1] - a[1])).normalized(); n = Vector((d.z, 0, -d.x)); n = n if n.x > 0 else -n; return Vector((a[0], 22, z)), n
o_, n_ = side(-78); lathe('jack', [(12.4, -.6), (12.4, .8), (11.4, 1.6), (9.4, 1.5), (7.6, -5), (4.6, -6), (4.4, -4.4), (3.3, -4.4), (3.2, -10), (0, -10)], o_, n_, chrome, 48)
for p, a in (((0, 22, -129), (0, 0, -1)), ((-80, 22, 265.4), (-.15, 0, 1))): lathe('strap', [(6.6, 0), (6.4, 1), (3.6, 3), (3.6, 7), (6.2, 9.4), (7, 11), (6.2, 12), (2.6, 12.2), (0, 11.6)], p, a, chrome, 36)
# ── the neck: one piece of maple ──
SC, END, NT = 648, 186, 42; half = lambda z: (NT + (56 - NT) * (SC - z) / (SC - END)) / 2; FY = -9.6; RAD = 184.
s01 = lambda t: (lambda q: q * q * (3 - 2 * q))(min(1, max(0, t)))
def crown(x, y): return y + x * x / (2 * RAD)
def sec(z, w, yf, yb, sq, flat=0., mid=0.):
    """Front: the board's radius. Back: from a C to a square heel (sq)."""
    n = 18; e = 2.15 + 7 * sq; f = [(w * (2 * i / 10 - 1), 0) for i in range(11)]; out = [(x, yf + (x * x / (2 * RAD)) * (1 - flat), z) for x, _ in f]; ye = yf + w * w / (2 * RAD) * (1 - flat) + 5.2 * (1 - .35 * sq)
    out += [((1 if math.cos(t) >= 0 else -1) * w * abs(math.cos(t)) ** (2 / e), ye + (yb - ye) * abs(math.sin(t)) ** (2 / e), z) for t in (math.pi * i / n for i in range(n + 1))]
    return [(x + mid, y, z_) for x, y, z_ in out]
Z = [END, 240, 258, 264, 270, 277, 285, 295, 310] + list(range(330, 640, 20)) + [640, SC]; secs = []
for z in Z: q = 1 - s01((z - 262) / 30); secs.append(sec(z, half(z), FY, (14.2 - 2.6 * (z - 300) / 340) * (1 - q) + 16 * q, q))
OUT_ = [(x, z + SC) for x, z in outline(D['TELE_HEAD'], 12)]
def reach(z): q = [a[0] + (b[0] - a[0]) * (z - a[1]) / (b[1] - a[1]) for a, b in zip(OUT_, OUT_[1:]) if min(a[1], b[1]) <= z < max(a[1], b[1])]; return min(q), max(q)
for z in [SC + 3.6] + [SC + d for d in range(5, 38, 2)]: k = s01((z - 651) / 24); a, b = reach(z); u = .03 * s01((z - SC - 26) / 3); secs.append(sec(z, (b - a) / 2 - u, FY + 1.6 + (5.7 + u) * s01((z - 652) / 17), 11.6 - u, k * 1.6, k, (a + b) / 2))
loft('neck', secs, maple(), 40)
HEAD = [p for p in OUT_ if p[1] > SC + 29]; prism('head', HEAD, -2.3, 11.6, maple(True), .9, 3)
fr = lambda n: SC * 2 ** (-n / 12)
for n in range(1, 22):
    z = fr(n); w = half(z) - .25; bm = bmesh.new(); prof = [(-1.15, .15), (-1.0, -.45), (-.6, -.9), (0, -1.1), (.6, -.9), (1.0, -.45), (1.15, .15)]
    loft('fret', [[(x, crown(x, FY) + dy * (.55 if abs(x) > w - .1 else 1), z + dz * (.7 if abs(x) > w - .1 else 1)) for dz, dy in prof] for x in [-w, -w + .6] + [w * k / 6 for k in range(-5, 6)] + [w - .6, w]], fretm, 50)
for n in (3, 5, 7, 9, 12, 15, 17, 19, 21):
    z = (fr(n) + fr(n - 1)) / 2
    for x in ((-half(z) * .5, half(z) * .5) if n == 12 else (0,)): lathe('dot', [(3.1, 0), (3.1, .06), (0, .07)], (x, crown(x, FY), z), (0, -1, 0), ink, 32)
loft('nut', [[(x, crown(x, FY - 1.9), SC + .2), (x, crown(x, FY - 1.6), SC + 3.4), (x, FY + 4, SC + 3.4), (x, FY + 4, SC + .2)] for x in [20.9 * k / 8 for k in range(-8, 9)]], bone, 40)
lathe('bullet', [(4.4, 0), (4.4, 8), (4.1, 11.5), (3.2, 14.4), (1.6, 16.3), (0, 16.8)], (0, -3., SC + 5), (0, .16, 1), chrome, 32)
# ── tuners: posts, bushings, the F housings behind, a button out to the bass side ──
POST = [(-15 + 6.1 * i, SC + 38 + 25.4 * i) for i in range(6)]; tilt = math.atan2(6.1, 25.4); ta = Vector((-math.cos(tilt), 0, math.sin(tilt)))
for x, z in POST:
    lathe('bush', [(5.4, 0), (5.4, .7), (4.6, 1.5), (3.4, 1.5)], (x, -2.3, z), (0, -1, 0), chrome, 32); lathe('post', [(3.05, 0), (3.05, 6), (2.5, 7.2), (2.5, 9.5), (3.0, 10.8), (3., 13.2), (2.4, 13.7), (1.2, 13.7), (1.1, 12), (0, 12)], (x, -1.6, z), (0, -1, 0), chrome, 28)
    rt = Matrix.Rotation(-tilt, 3, 'Y'); c = Vector((x, 0, z)); mv = Matrix.Translation(c * K)
    h = prism('case', rrect(-1.5, 0, 17, 21.5, 2), 11.6, 20.4, chrome, 1.7, 4, rt); h.data.transform(mv); q = c + ta * 7 + Vector((0, 16, 0)); L = 25 - 0; wire('shaft', [q, q + ta * 10], 1.9, chrome, 14); lathe('collar', [(3.4, 0), (3.4, 1.4), (2.2, 2)], q + ta * 2.6, ta, chrome, 20)
    peg('oval', q + ta * 11.5, ta, [.35, -.5, .2, .75, -.25, .5][POST.index((x, z))], chrome, 4.6)
# ── the maker's name on the head: silver with a black edge, and the model along the side (Ben asked for it) ──
LOGO = [[(3.4, .2), (1.2, .6), (2.2, 4), (5.4, 11), (8.4, 17)], [(1.6, 12.6), (3.4, 16.4), (8, 17.8), (15, 17.4), (21.4, 18.6)], [(2.4, 8.2), (7, 9), (12.6, 8.8), (14.4, 9.8)],
 [(17.6, 7.8), (16.2, 9.2), (13.9, 8.2), (14.2, 6.2), (16, 5.4), (13, 4.6), (12.2, 2.2), (14, .5), (17, 1.6), (19, 4)], [(19, 4), (21.2, 9.2), (20.4, 4.4), (19.6, .6)], [(20.4, 3.6), (22.6, 8), (24.8, 9), (25.2, 6.4), (24.2, 2), (25.6, .5), (28, 3)],
 [(33.4, 7.4), (31.4, 9), (29, 6.4), (28, 2.4), (29.6, .5), (32.2, 3)], [(37.6, 17.6), (35, 10.6), (32.6, 3.2), (33.6, .5), (36.2, 2.4)],
 [(41, 7.8), (39.6, 9.2), (37.3, 8.2), (37.6, 6.2), (39.4, 5.4), (36.4, 4.6), (35.8, 2.2), (37.6, .5), (40.4, 1.6), (42.4, 4)], [(42.4, 4), (44.2, 9.4), (43.4, 5), (42.4, .4)], [(43.8, 6), (45.6, 8.8), (47.8, 9), (48.4, 7.4)]]
def curve(P, k=8):
    o = []
    for i in range(len(P) - 1):
        p = [P[max(0, i - 1)], P[i], P[i + 1], P[min(len(P) - 1, i + 2)]]
        for t in (j / k for j in range(k)): o.append(tuple(.5 * (2 * p[1][c] + (p[2][c] - p[0][c]) * t + (2 * p[0][c] - 5 * p[1][c] + 4 * p[2][c] - p[3][c]) * t * t + (3 * p[1][c] - p[0][c] - 3 * p[2][c] + p[3][c]) * t ** 3) for c in range(len(P[0]))))
    return o + [P[-1]]
la = math.radians(6); lu, lv, l0 = Vector((math.sin(la), 0, math.cos(la))), Vector((-math.cos(la), 0, math.sin(la))), Vector((20.5, -2.3, SC + 31)); ink = plain('ink', (10, 9, 9), .35, .6); foil = metal('foil', (206, 206, 200), .3)
for stroke in LOGO:
    c_ = curve(stroke); n = len(c_)
    for wd, y, m in ((1.55, -.05, ink), (.95, -.09, foil)):
        o = wire('logo', [l0 + lu * u * .92 + lv * v * .92 for u, v in c_], [wd * (.62 + .38 * min(1, 4 * i / n, 4 * (n - 1 - i) / n)) for i in range(n)], m, 12)
        for v in o.data.vertices: v.co.y = (-2.3 + y + (v.co.y / K + 2.3) * .02) * K
lb = math.radians(15); text('TELECASTER', 4.1, (36.4, -2.34, SC + 62), (math.sin(lb), 0, math.cos(lb)), (-math.cos(lb), 0, math.sin(lb)), ink, .04, 1.1)
# ── string tree, strings ──
TX = 13; prism('tree', rrect(TX, SC + 84, 13, 4.4, 2), -9.4, -8.3, chrome, .4, 2); lathe('stem', [(1.8, 0), (1.8, 6.4)], (TX, -2.3, SC + 84), (0, -1, 0), chrome, 16); screw(TX, -9.4, SC + 84, 1.9, chrome)
for i, x in enumerate(STR):
    x1 = -17.4 + i * 6.96; px, pz = POST[i]; y1 = crown(x1, FY - 1.9) + .1 - GA[i] * .3; m = nickel if i < 3 else steel; r = GA[i]; py = -8.6; side_ = Vector((px + 2.7, py, pz)); a = [Vector((x, -1.4, -14.5)), Vector((x, SY[i] + 2.6, -8)), Vector((x, SY[i] + .2, -3.5)), Vector((x, SY[i], -.5)), Vector((x, SY[i], 1.2)), Vector((x1, y1, SC + .6)), Vector((x1 + (side_.x - x1) * .02, y1 + .2, SC + 3.2))]
    if i > 3: a.append(Vector((TX + (-3.2 if i == 4 else 3.2), -8.1, SC + 84)))
    a += [side_ - Vector((0, 0, 1.5))] + [Vector((px + 2.75 * math.cos(t), py + .9 * r * 2 * t / 6.283, pz + 2.75 * math.sin(t))) for t in (k * math.pi / 8 for k in range(16 * (3 if i < 3 else 5)))]; wire('string', a, r, m, 8)
    lathe('ferr', [(4.6, 0), (4.6, .5), (4., .9), (2.3, .9), (2., -3), (0, -3)], (x, 44.5, -14.5), (0, 1, 0), chrome, 32); lathe('ball', [(1.9, 0), (1.7, .3), (0, .3)], (x, 43, -14.5), (0, 1, 0), nickel, 20)
# ── the back: three bolts ──
NP = [(-21, 257), (-25, 253), (-25, 243), (-19, 222), (-11, 206), (-5, 201), (5, 201), (11, 206), (19, 222), (25, 243), (25, 253), (21, 257)]; NP = outline([[z, x] for x, z in NP], 6); prism('gasket', [(x * 1.035, 229 + (z - 229) * 1.035) for x, z in NP], 44.5, 45.3, black, .3, 2); prism('nplate', NP, 45.3, 47.1, chrome, .6, 3)
for x, z in ((-16.5, 248), (16.5, 248), (0, 210)): screw(x, 47.1, z, 4.3, chrome, (0, 1, 0))
lathe('tilt', [(3.2, 0), (3.2, .1), (2.4, .1), (2.4, -.2), (0, -.2)], (0, 47.05, 232), (0, 1, 0), black, 24)

# ── light: a shop window to the left, a warm lamp to the right, a long strip that slides over the lacquer ──
def area(at, to, sx, sy, e, col): l = bpy.data.lights.new('l', 'AREA'); l.shape = 'RECTANGLE'; l.size, l.size_y, l.energy, l.color = sx, sy, e, col; o = bpy.data.objects.new('l', l); S.collection.objects.link(o); o.location = at; o.rotation_euler = (Vector(to) - o.location).to_track_quat('-Z', 'Y').to_euler(); return o
mid = (0, 0, .25)
area((-1.5, -1.3, .8), mid, .5, 1.7, 7, (.86, .92, 1)); area((1.6, -.7, .7), mid, .2, 1.9, 8, (1, .78, .52)); area((-.9, 1.4, .9), mid, .3, 1.6, 8, (1, .8, .58))
for o in S.objects:
    if o.type == 'LIGHT': o.visible_glossy = False   # they light it, but the lacquer would show their hard edges
def strip(at, to, sx, sy, e, col):
    """What the lacquer sees instead: a tall light that fades out to every side."""
    me = bpy.data.meshes.new('strip'); me.from_pydata([(-sx, -sy, 0), (sx, -sy, 0), (sx, sy, 0), (-sx, sy, 0)], [], [(0, 1, 2, 3)]); o = bpy.data.objects.new('strip', me); S.collection.objects.link(o); o.location = at; o.rotation_euler = (Vector(to) - o.location).to_track_quat('-Z', 'Y').to_euler()
    m = bpy.data.materials.new('strip'); m.use_nodes = True; t = m.node_tree; t.nodes.clear(); N = t.nodes.new; L = t.links.new; tc = N('ShaderNodeTexCoord'); mp = N('ShaderNodeMapping'); mp.inputs['Scale'].default_value = (1 / sx, 1 / sy, 1); ln = N('ShaderNodeVectorMath'); ln.operation = 'LENGTH'; rg = N('ShaderNodeMapRange'); rg.interpolation_type = 'SMOOTHERSTEP'; rg.inputs[1].default_value = 0; rg.inputs[2].default_value = 1; rg.inputs[3].default_value = 1; rg.inputs[4].default_value = 0
    em = N('ShaderNodeEmission'); em.inputs[0].default_value = (*col, 1); em.inputs[1].default_value = e; tr = N('ShaderNodeBsdfTransparent'); mx = N('ShaderNodeMixShader'); ou = N('ShaderNodeOutputMaterial')
    L(tc.outputs['Object'], mp.inputs[0]); L(mp.outputs[0], ln.inputs[0]); L(ln.outputs['Value'], rg.inputs[0]); L(rg.outputs[0], mx.inputs[0]); L(tr.outputs[0], mx.inputs[1]); L(em.outputs[0], mx.inputs[2]); L(mx.outputs[0], ou.inputs[0]); me.materials.append(m)
    o.visible_camera = o.visible_diffuse = o.visible_shadow = o.visible_transmission = False
strip((-1.5, -1.3, .6), mid, .32, 1.5, 1.5, (.86, .92, 1)); strip((1.6, -.7, .6), mid, .2, 1.4, 1.9, (1, .8, .56)); strip((-.9, 1.4, .7), mid, .28, 1.4, 1.4, (1, .82, .6))
w = bpy.data.worlds.new('w'); S.world = w; w.use_nodes = True; nt = w.node_tree; tc = nt.nodes.new('ShaderNodeTexCoord'); mp = nt.nodes.new('ShaderNodeMapping'); mp.inputs['Rotation'].default_value = (0, 0, math.radians(200)); en = nt.nodes.new('ShaderNodeTexEnvironment'); en.image = bpy.data.images.load(str(W_ / 'out/pano.exr'))   # the record shop itself (pano.py)
nt.links.new(tc.outputs['Generated'], mp.inputs[0]); nt.links.new(mp.outputs[0], en.inputs[0]); tn = nt.nodes.new('ShaderNodeMix'); tn.data_type = 'RGBA'; tn.blend_type = 'MULTIPLY'; tn.inputs[0].default_value = 1; tn.inputs[7].default_value = (1, .93, .98, 1); nt.links.new(en.outputs[0], tn.inputs[6]); bg = nt.nodes['Background']; nt.links.new(tn.outputs[2], bg.inputs[0]); bg.inputs[1].default_value = .42
# ── pictures ──
cam = bpy.data.objects.new('c', bpy.data.cameras.new('c')); S.collection.objects.link(cam); S.camera = cam; cam.data.sensor_fit = 'VERTICAL'; cam.data.sensor_height = 24
def look(pos, to, lens): cam.location = pos; cam.data.lens = lens; cam.rotation_euler = (Vector(to) - Vector(pos)).to_track_quat('-Z', 'Y').to_euler()
r = S.render; r.engine = 'CYCLES'; r.film_transparent = True; r.image_settings.media_type = 'IMAGE'; r.image_settings.file_format = 'PNG'; r.image_settings.color_mode = 'RGBA'; S.view_settings.view_transform = 'AgX'; S.view_settings.look = 'AgX - Medium High Contrast'; S.view_settings.exposure = .8
c = S.cycles; p = bpy.context.preferences.addons['cycles'].preferences; p.compute_device_type = 'OPTIX'; p.refresh_devices(); c.device = 'GPU'
for d in p.devices: d.use = d.type == 'OPTIX'
c.samples = SPP; c.use_adaptive_sampling = True; c.adaptive_threshold = .015; c.use_denoising = True; c.denoiser = 'OPENIMAGEDENOISE'; c.denoising_use_gpu = True; c.max_bounces = 8; c.sample_clamp_indirect = 6; r.use_persistent_data = True
O = W_ / 'out/axe2'; O.mkdir(parents=True, exist_ok=True); print('LAP built', len(S.objects), flush=True)
FULL = ((0, -3.6, .42), (0, 0, .358), 78); VIEW = dict(front=(0, FULL, .42), three=(38, FULL, .42), edge=(90, FULL, .42), back=(180, FULL, .42), backq=(215, FULL, .42), close=(24, ((.02, -.75, .16), (.03, 0, .05), 62), 1.3), body=(0, ((0, -1.6, .1), (0, 0, .07), 80), 1.), head=(20, ((-.05, -.8, .78), (-.01, 0, .73), 70), 1.))
VIEW['fh'] = (0, ((-.1, -.6, .05), (-.1, 0, .05), 75), 1.); STEP = float(__import__('os').environ.get('STEP', 5))
ANG = __import__('os').environ.get('ANG')
jobs = [(f't{n}', float(n), FULL, .42) for n in ANG.split(',')] if ANG else [(f'{int(n):03}', int(n) * STEP, FULL, .42) for n in range(*map(int, WHAT.split(':')[1:]))] if WHAT.startswith('turn') else [(n,) + VIEW[n] for n in WHAT.split(',')]
for n, a, v, asp in jobs:
    r.resolution_y = HGT; r.resolution_x = int(HGT * asp / 2) * 2; look(*v); RIG.rotation_euler.z = math.radians(-a); s = time.time(); r.filepath = str(O / f'{FIN}-{n}.png'); bpy.ops.render.render(write_still=True); print('SHOT', n, round(time.time() - s, 1), flush=True)
