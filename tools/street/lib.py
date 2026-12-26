"""The kit the street is built from: scanned and mixed materials, geometry collected per material, frontages, furniture.
x right, y up, z away, metres. CUR['g'] is the lamp group everything lit belongs to: 0 sky, 1-8 the shops, 9 the street."""
import bpy, math, random, sys, time
from contextlib import contextmanager
from pathlib import Path
from mathutils import Vector, Matrix, Euler, Quaternion
ROOT = Path(__file__).resolve().parents[1]
ART, PH, AC = ROOT / 'work/art', ROOT / 'dl/polyhaven', ROOT / 'dl/ambientcg'
R = random.Random(5); S = bpy.context.scene; T0 = time.time()
def lap(n): print('LAP', n, round(time.time() - T0, 1), flush=True)
CUR = dict(g=9, cl=0, X=Matrix.Identity(4)); FLAT = set(); BEV = {}; MEMO = {}
@contextmanager
def at(m):
    o = CUR['X']; CUR['X'] = o @ m
    try: yield
    finally: CUR['X'] = o
@contextmanager
def let(**k):
    o = {a: CUR[a] for a in k}; CUR.update(k)
    try: yield
    finally: CUR.update(o)
def Fr(o, a): return Matrix(((a[0], 0, -a[1], o[0]), (0, 1, 0, 0), (a[1], 0, a[0], o[1]), (0, 0, 0, 1)))  # along the front, up, into the building
def T(x=0, y=0, z=0): return Matrix.Translation((x, y, z))
def Rt(ax, deg): return Matrix.Rotation(math.radians(deg), 4, ax)
SW = Matrix(((1, 0, 0, 0), (0, 0, 1, 0), (0, 1, 0, 0), (0, 0, 0, 1)))
def memo(f):
    def g(*a, **k):
        q = (f.__name__, CUR['g'], a, tuple(sorted(k.items())))
        if q not in MEMO: MEMO[q] = f(*a, **k)
        return MEMO[q]
    return g

def srgb(r, g, b): return tuple((c / 255) ** 2.2 for c in (r, g, b)) + (1,)

class M:
    """A node material, a line at a time."""
    def __init__(s, name):
        s.m = bpy.data.materials.new(name); s.m.use_nodes = True; s.m.use_fake_user = True
        s.t = s.m.node_tree; s.b = s.t.nodes['Principled BSDF']; s.out = s.t.nodes['Material Output']
    def n(s, kind, **k):
        x = s.t.nodes.new('ShaderNode' + kind)
        for a, v in k.items():
            if a.startswith('i_'): x.inputs[a[2:].replace('_', ' ')].default_value = v
            else: setattr(x, a, v)
        return x
    def l(s, a, b): s.t.links.new(a, b)
    def img(s, path, data=False):
        i = bpy.data.images.load(str(path), check_existing=True)
        if data: i.colorspace_settings.name = 'Non-Color'
        return s.n('TexImage', image=i)
    def world(s, scale=1., rot=(0, 0, 0)):
        c = s.n('NewGeometry'); mp = s.n('Mapping'); sc = scale if isinstance(scale, tuple) else (scale,) * 3
        mp.inputs['Scale'].default_value = sc; mp.inputs['Rotation'].default_value = rot; s.l(c.outputs['Position'], mp.inputs['Vector']); return mp.outputs[0]
    def noise(s, scale, detail=6, rough=.6, stretch=(1, 1, 1)):
        x = s.n('TexNoise'); x.inputs['Scale'].default_value = scale; x.inputs['Detail'].default_value = detail; x.inputs['Roughness'].default_value = rough
        s.l(s.world(stretch), x.inputs['Vector']); return x.outputs[0]
    def ramp(s, v, lo, hi, a=0., b=1.):
        x = s.n('MapRange'); s.l(v, x.inputs[0]); x.inputs[1].default_value, x.inputs[2].default_value, x.inputs[3].default_value, x.inputs[4].default_value = lo, hi, a, b; return x.outputs[0]
    def math(s, op, a, b):
        x = s.n('Math', operation=op)
        for k, v in enumerate((a, b)):
            if isinstance(v, (int, float)): x.inputs[k].default_value = v
            else: s.l(v, x.inputs[k])
        return x.outputs[0]
    def mix(s, f, a, b, mode='MIX'):
        x = s.n('Mix', data_type='RGBA', blend_type=mode)
        for k, v in ((0, f), (6, a), (7, b)):
            if hasattr(v, 'links'): s.l(v, x.inputs[k])
            else: x.inputs[k].default_value = v
        return x.outputs[2]
    def dirt(s, col, k=.6, tint=(40, 33, 27), streak=True):
        """Dust in the corners, rain marks down the wall, patches: what keeps a surface from being one colour."""
        ao = s.n('AmbientOcclusion', samples=4); ao.inputs['Distance'].default_value = .22
        f = s.math('MULTIPLY', s.ramp(ao.outputs['AO'], .35, .95, 1, 0), s.ramp(s.noise(3.1), .3, .7, .4, 1))
        if streak: f = s.math('MAXIMUM', f, s.math('MULTIPLY', s.ramp(s.noise(1., 5, .65, (13, 13, .55)), .5, .72), .75))
        f = s.math('MAXIMUM', f, s.ramp(s.noise(.9, 8, .65), .52, .78, 0, .6))
        return s.mix(s.math('MULTIPLY', f, k), col, srgb(*tint))
    def bump(s, h, d=.004, prev=None):
        x = s.n('Bump'); x.inputs['Distance'].default_value = d; s.l(h, x.inputs['Height'])
        if prev: s.l(prev, x.inputs['Normal'])
        return x.outputs[0]
    def gain(s, v):
        """A dial on every lamp, so the shops can be lit one at a time."""
        x = s.n('Value'); x.name = 'GAIN'; x.outputs[0].default_value = 1; s.m['grp'] = CUR['g']; FLAT.add(s.m); return s.math('MULTIPLY', x.outputs[0], v)
    def set(s, **k):
        for a, v in k.items():
            i = s.b.inputs[a.replace('_', ' ')]
            if hasattr(v, 'links'): s.l(v, i)
            else: i.default_value = v
        return s.m

def paint(name, rgb, rough=.45, metal=0., dirt=.6, bump=.0012, bs=40., streak=True, coat=0.):
    m = M(name); n = m.noise(bs, 4)
    c = m.mix(m.ramp(m.noise(6.), .3, .7, 0, .35), srgb(*rgb), srgb(*(int(c * .78) for c in rgb)))
    return m.set(Base_Color=m.dirt(c, dirt, streak=streak), Roughness=m.ramp(m.noise(9.), .3, .7, rough * .75, min(1, rough * 1.35)), Metallic=metal, Coat_Weight=coat, Normal=m.bump(n, bump))

def scan(name, diff, rough, disp, size, mul=(1, 1, 1), dirt=.5, depth=.006, sat=1., rr=(.4, .95)):
    """A scanned surface laid on from three sides, so many metres to a tile."""
    m = M(name); v = m.world(1 / size); out = []
    for p, data in ((diff, False), (rough, True), (disp, True)):
        t = m.img(p, data); t.projection = 'BOX'; t.projection_blend = .15; m.l(v, t.inputs[0]); out.append(t.outputs[0])
    h = m.n('HueSaturation'); h.inputs['Saturation'].default_value = sat; m.l(out[0], h.inputs['Color'])
    c = m.mix(1., h.outputs[0], (*mul, 1), 'MULTIPLY')
    return m.set(Base_Color=m.dirt(c, dirt), Roughness=m.ramp(out[1], 0, 1, *rr), Normal=m.bump(out[2], depth))

@memo
def picture(name, path, emis=0., rough=.5, tubes=0, w=1., coat=0., paper=False):
    """A picture on a quad (uv). emis: lit from behind, tubes: so many lamps standing or lying behind it."""
    m = M(name); t = m.img(path); t.interpolation = 'Cubic'
    FLAT.add(m.m)
    if not emis:
        return m.set(Base_Color=t.outputs[0], Roughness=rough, Coat_Weight=coat)
    uv = m.n('TexCoord'); sx = m.n('SeparateXYZ'); m.l(uv.outputs['UV'], sx.inputs[0])
    # a lamp every so often behind the sheet: brighter in front of it, falling off to the edges of the box
    wave = m.math('SINE', m.math('MULTIPLY', sx.outputs['Y' if tubes > 0 else 'X'], math.pi * abs(tubes)), 0) if tubes else None
    k = m.ramp(m.math('ABSOLUTE', wave, 0), 0, 1, .5, 1.18) if tubes else None
    for ax in ('X', 'Y'):
        e = m.math('MULTIPLY', m.math('SUBTRACT', 1, sx.outputs[ax]), sx.outputs[ax]); f = m.ramp(e, 0, .06, .5, 1); k = m.math('MULTIPLY', k, f) if k else f
    k = m.math('MULTIPLY', k, m.ramp(m.noise(2.2), .3, .7, .82, 1.1))
    return m.set(Base_Color=m.mix(.7, t.outputs[0], (0, 0, 0, 1)), Roughness=.25, Emission_Color=t.outputs[0], Emission_Strength=m.gain(m.math('MULTIPLY', k, emis)), Coat_Weight=.4)

@memo
def lamp(name, rgb, e):
    m = M(name); return m.set(Emission_Color=srgb(*rgb), Emission_Strength=m.gain(e), Base_Color=(0, 0, 0, 1))

@memo
def sheet(name, rgb, e, u, v, joints=0):
    """A lit paper or room seen flat on: a hot spot at (u, v), falling away to the edges, with the joints of the paper."""
    m = M(name); c = m.n('TexCoord'); d = m.n('VectorMath', operation='DISTANCE'); m.l(c.outputs['UV'], d.inputs[0]); d.inputs[1].default_value = (u, v, 0)
    k = m.math('MULTIPLY', m.ramp(d.outputs['Value'], 0, .75, 1.25, .3), m.ramp(m.noise(1.7), .3, .7, .8, 1.1))
    if joints:
        s = m.n('SeparateXYZ'); m.l(c.outputs['UV'], s.inputs[0])
        for ax, n in (('X', joints * 2), ('Y', joints)): f = m.math('FRACT', m.math('MULTIPLY', s.outputs[ax], n), 0); k = m.math('MULTIPLY', k, m.ramp(f, 0, .03, .55, 1))
        k = m.math('MULTIPLY', k, m.ramp(m.math('ABSOLUTE', m.math('SUBTRACT', s.outputs['X'], .83), 0), .05, .11, .62, 1))
    return m.set(Base_Color=(0, 0, 0, 1), Emission_Color=srgb(*rgb), Emission_Strength=m.gain(m.math('MULTIPLY', k, e)))

def glass(name='glass', smudge=.35):
    m = M(name); tr = m.n('BsdfTransparent'); gl = m.n('BsdfGlossy'); f = m.n('Fresnel'); f.inputs[0].default_value = 1.5
    tr.inputs[0].default_value = (.93, .96, .95, 1)
    t = m.img(AC / 'Fingerprints002_2K-JPG/Fingerprints002_2K-JPG_Opacity.jpg', True); t.projection = 'BOX'; m.l(m.world(1.1), t.inputs[0])
    m.l(m.ramp(t.outputs[0], 0, 1, .015, .3), gl.inputs['Roughness'])
    x = m.n('MixShader'); m.l(m.ramp(f.outputs[0], 0, 1, .03, 1.6), x.inputs[0]); m.l(tr.outputs[0], x.inputs[1]); m.l(gl.outputs[0], x.inputs[2])
    d = m.n('BsdfDiffuse'); d.inputs[0].default_value = (.6, .58, .52, 1); y = m.n('MixShader')
    m.l(m.math('MULTIPLY', m.math('MAXIMUM', m.ramp(t.outputs[0], .2, 1, 0, .1), m.ramp(m.noise(1., 5, .6, (8, 8, .6)), .55, .8, 0, .09)), smudge * 2), y.inputs[0]); m.l(x.outputs[0], y.inputs[1]); m.l(d.outputs[0], y.inputs[2])
    m.l(y.outputs[0], m.out.inputs[0]); FLAT.add(m.m); return m.m

# ── geometry: every material collects its own mesh ──
B = {}
def put(mat, verts, faces, uvs=None):
    v, f, u = B.setdefault((mat, CUR['cl']), ([], [], []))
    X = CUR['X']; k = len(v); q_ = [X @ Vector(p) for p in verts]; v += [(p.x, p.z, p.y) for p in q_]; f += [tuple(i + k for i in q) for q in faces]
    u += uvs or [[(0, 0), (1, 0), (1, 1), (0, 1), (0, 0), (0, 0)][:len(q)] if len(q) < 7 else [(0, 0)] * len(q) for q in faces]
def box(mat, x0, y0, z0, x1, y1, z1, rot=None, uv=None):
    x0, x1 = sorted((x0, x1)); y0, y1 = sorted((y0, y1)); z0, z1 = sorted((z0, z1))
    v = [(x, y, z) for z in (z0, z1) for y in (y0, y1) for x in (x0, x1)]
    if rot:
        c = Vector(((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2)); m = Euler(rot).to_matrix(); v = [tuple(m @ (Vector(p) - c) + c) for p in v]
    f = [(0, 1, 3, 2), (5, 4, 6, 7), (4, 0, 2, 6), (1, 5, 7, 3), (2, 3, 7, 6), (4, 5, 1, 0)]
    put(mat, v, f, [uv] * 6 if uv else None)
def quad(mat, o, u, v, uv=None):
    o, u, v = Vector(o), Vector(u), Vector(v); put(mat, [tuple(o), tuple(o + u), tuple(o + u + v), tuple(o + v)], [(0, 1, 2, 3)], [uv] if uv else None)
def tube(mat, pts, r, n=10):
    pts = [Vector(p) for p in pts]; ring = []
    for i, p in enumerate(pts):
        d = (pts[min(i + 1, len(pts) - 1)] - pts[max(i - 1, 0)]).normalized(); a = d.orthogonal().normalized(); b = d.cross(a)
        rr = r[i] if isinstance(r, (list, tuple)) else r
        ring.append([tuple(p + (a * math.cos(t) + b * math.sin(t)) * rr) for t in (2 * math.pi * k / n for k in range(n))])
    # turned rings can twist against each other: line each one up with the last
    for i in range(1, len(ring)):
        j = min(range(n), key=lambda j: (Vector(ring[i][j]) - pts[i] - Vector(ring[i - 1][0]) + pts[i - 1]).length); ring[i] = ring[i][j:] + ring[i][:j]
    v = [q for g in ring for q in g]
    put(mat, v, [(i * n + k, i * n + (k + 1) % n, (i + 1) * n + (k + 1) % n, (i + 1) * n + k) for i in range(len(pts) - 1) for k in range(n)] + [tuple(range(n)), tuple((len(pts) - 1) * n + k for k in range(n))][:2], [[(0, 0)] * 4] * ((len(pts) - 1) * n) + [[(0, 0)] * n] * 2)
def cell(i, n=10): x, y = i % n, i // n; e = .004; return [(x / n + e, 1 - (y + 1) / n + e), ((x + 1) / n - e, 1 - (y + 1) / n + e), ((x + 1) / n - e, 1 - y / n - e), (x / n + e, 1 - y / n - e)]
def spine(i, m=160): return [(i / m + .001, .02), ((i + 1) / m - .001, .02), ((i + 1) / m - .001, .98), (i / m + .001, .98)]
def flush(bevel=.004):
    for (mat, cl), (v, f, u) in B.items():
        me = bpy.data.meshes.new(mat.name); me.from_pydata(v, [], f); uv = me.uv_layers.new()
        flat = [c for q in u for p in q for c in p]
        uv.data.foreach_set('uv', flat); me.materials.append(mat)
        o = bpy.data.objects.new(mat.name, me); S.collection.objects.link(o); o['cl'] = cl
        bpy.context.view_layer.objects.active = o; o.select_set(True); bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT')
        if mat not in FLAT: bpy.ops.mesh.normals_make_consistent(inside=False)
        bpy.ops.object.mode_set(mode='OBJECT'); o.select_set(False)
        if mat not in FLAT:
            b = o.modifiers.new('b', 'BEVEL'); b.width = BEV.get(mat, bevel); b.segments = 2; b.limit_method = 'ANGLE'
            for p in me.polygons: p.use_smooth = True
            w = o.modifiers.new('w', 'WEIGHTED_NORMAL'); w.keep_sharp = True
    B.clear()
CACHE = {}
def prop(name, obj, loc, rz=0., s=1., off=(0, 0, 0), rx=0.):
    """A scanned thing, its front to the street."""
    names = tuple(obj) if isinstance(obj, (list, tuple)) else (obj,)
    if (name, names) not in CACHE:
        with bpy.data.libraries.load(str(PH / name / f'{name}.blend')) as (a, b): b.objects = [n for n in names if n in a.objects]
        for o in b.objects: S.collection.objects.link(o)
        bpy.context.view_layer.update(); W = [(o, o.matrix_world.copy()) for o in b.objects]
        for o, w in W:
            if len(names) == 1: w.translation = (0, 0, 0)
            o.parent = None; S.collection.objects.unlink(o)
        CACHE[name, names] = W
    M_ = SW @ CUR['X'] @ SW @ Matrix.Translation((loc[0], loc[2], loc[1])) @ Matrix.Rotation(rz, 4, 'Z') @ Matrix.Rotation(rx, 4, 'X') @ Matrix.Scale(s, 4) @ Matrix.Translation(-Vector(off)); out = []
    for o, w in CACHE[name, names]:
        q = o.copy(); q['cl'] = CUR['cl']; S.collection.objects.link(q); q.matrix_world = M_ @ w; out.append(q)
    return out


ph = lambda n, k, e='jpg': PH / n / f'textures/{n}_{k}_2k.{e}'
concrete = scan('concrete', ph('concrete_wall_008', 'diff'), ph('concrete_wall_008', 'rough', 'exr'), ph('concrete_wall_008', 'disp', 'png'), 2.7, (.62, .6, .56))
dirtyc = scan('dirtyc', ph('dirty_concrete', 'diff'), ph('dirty_concrete', 'rough'), ph('dirty_concrete', 'disp', 'png'), 3., (.62, .6, .57), rr=(.18, .6))
plaster = scan('plaster', ph('plastered_wall_04', 'diff'), ph('plastered_wall_04', 'rough', 'exr'), ph('plastered_wall_04', 'disp', 'png'), 2.4, (.62, .5, .38), dirt=.8)
iron = scan('iron', ph('worn_corrugated_iron', 'diff'), ph('worn_corrugated_iron', 'rough', 'exr'), ph('worn_corrugated_iron', 'disp', 'png'), 1.8, (.5, .5, .52), depth=.02)
alu = paint('alu', (150, 150, 148), .32, .9, .45)
steel = paint('steel', (112, 112, 108), .5, .2, .8)
putty = paint('putty', (168, 160, 140), .5, 0, .85)
blackm = paint('blackm', (22, 21, 22), .45, 0, .3)
dark = paint('dark', (40, 32, 28), .6, 0, .5)
ply = paint('ply', (150, 108, 66), .5, 0, .3, streak=False)
cream = paint('cream', (206, 200, 184), .8, 0, .12, streak=False)
lino = paint('lino', (120, 104, 84), .3, 0, .5, streak=False, coat=.3)

def timber(name, rgb, w=.14, up=True):
    m = M(name); along = lambda ax: m.math('ADD', ax.outputs['X'], ax.outputs['Y']) if up else ax.outputs['Z']; g = m.noise(1., 8, .7, (30, 30, 1.2) if up else (1.2, 30, 30)); ax = m.n('SeparateXYZ'); geo = m.n('NewGeometry'); m.l(geo.outputs['Position'], ax.inputs[0])
    idx = m.math('FLOOR', m.math('DIVIDE', along(ax), w), 0); wn = m.n('TexWhiteNoise', noise_dimensions='1D'); m.l(idx, wn.inputs['W'])
    fr = m.math('FRACT', m.math('DIVIDE', along(ax), w), 0); gap = m.math('MULTIPLY', m.ramp(fr, 0, .05), m.ramp(fr, .95, 1, 1, 0))
    c = m.mix(m.ramp(g, .3, .7), srgb(*rgb), srgb(*(int(c * .5) for c in rgb))); c = m.mix(m.ramp(wn.outputs[0], 0, 1, 0, .5), c, srgb(*(int(c * .6) for c in rgb))); c = m.mix(gap, (0.004, .003, .002, 1), c)
    return m.set(Base_Color=m.dirt(c, .5), Roughness=m.ramp(g, .3, .7, .45, .8), Normal=m.bump(gap, .008, m.bump(g, .0015)))
boards = timber('boards', (84, 54, 36)); beam = timber('beam', (70, 44, 30), 9.)

def mosaic(name='mosaic', c1=(158, 134, 104), c2=(122, 98, 74), old=(94, 78, 62), grout=(74, 66, 58), bw=.1, bh=.05, off=0., gloss=.16):
    """Glazed 45 x 95 mm tile, as on half the buildings of the seventies: each its own shade, some patched, grout below the face."""
    m = M(name); geo = m.n('NewGeometry'); s = m.n('SeparateXYZ'); m.l(geo.outputs['Position'], s.inputs[0]); c = m.n('CombineXYZ'); m.l(m.math('ADD', s.outputs['X'], s.outputs['Y']), c.inputs[0]); m.l(s.outputs['Z'], c.inputs[1])
    b = m.n('TexBrick'); m.l(c.outputs[0], b.inputs['Vector']); b.offset = off; b.squash = 1.
    for k, v in dict(Scale=1., Mortar_Size=.0035, Mortar_Smooth=.25, Bias=0., Brick_Width=bw, Row_Height=bh).items(): b.inputs[k.replace('_', ' ')].default_value = v
    b.inputs['Color1'].default_value = srgb(*c1); b.inputs['Color2'].default_value = srgb(*c2); b.inputs['Mortar'].default_value = srgb(*grout)
    v = m.n('TexVoronoi', feature='F1'); v.inputs['Scale'].default_value = .7; m.l(m.world(1.), v.inputs['Vector'])
    col = m.mix(m.ramp(m.noise(1.3), .45, .65, 0, .35), b.outputs['Color'], srgb(*old))
    inv = m.math('SUBTRACT', 1, b.outputs['Fac'])
    return m.set(Base_Color=m.dirt(col, .85, (34, 29, 25)), Roughness=m.mix(b.outputs['Fac'], m.mix(m.ramp(m.noise(5.), .35, .7), (gloss,) * 3 + (1,), (min(.8, gloss + .26),) * 3 + (1,)), (.9,) * 3 + (1,)), Normal=m.bump(inv, .003, m.bump(m.noise(14., 2), .0015)))
tile = mosaic()

def road():
    m = M('road'); v = m.world(1 / 2.2)
    d = m.img(ph('asphalt_02', 'diff')); d.projection = 'BOX'; m.l(v, d.inputs[0]); r = m.img(ph('asphalt_02', 'rough'), True); r.projection = 'BOX'; m.l(v, r.inputs[0]); h = m.img(ph('asphalt_02', 'disp', 'png'), True); h.projection = 'BOX'; m.l(v, h.inputs[0])
    geo = m.n('NewGeometry'); s = m.n('SeparateXYZ'); m.l(geo.outputs['Position'], s.inputs[0])
    z = s.outputs['Y']; low = m.noise(.55, 5, .55); fine = m.noise(5.5, 5, .6)
    # where water stands: along the kerb, in two ruts across the way the cars go, and wherever the road has sunk
    gut = m.ramp(z, 11.95, 12.45, 0, .22); rut = m.math('MULTIPLY', m.ramp(m.math('ABSOLUTE', m.math('SUBTRACT', z, 8.7), 0), 0, 1.3, 1, 0), .125)
    lvl = m.math('ADD', m.math('ADD', low, m.math('MULTIPLY', fine, .12)), m.math('ADD', gut, rut))
    pud = m.ramp(lvl, .55, .63); film = m.ramp(lvl, .3, .55)
    col = m.mix(1., d.outputs[0], (.125, .125, .135, 1), 'MULTIPLY'); col = m.mix(pud, col, (.006, .006, .007, 1))
    rough = m.mix(film, (.6,) * 3 + (1,), (.3,) * 3 + (1,)); rough = m.mix(pud, rough, (.03,) * 3 + (1,))
    flat = m.math('MULTIPLY', h.outputs[0], m.math('SUBTRACT', 1, pud)); grit = m.math('MULTIPLY', m.noise(190., 3), m.math('SUBTRACT', 1, pud))
    done = m.set(Base_Color=col, Roughness=rough, Normal=m.bump(flat, .007, m.bump(grit, .0028, m.bump(m.noise(1.6, 2), .0018))), IOR=1.4)
    em = m.n('Emission'); em.name = 'WETMASK'; m.l(m.math('ADD', pud, m.math('MULTIPLY', film, .22)), em.inputs[1]); FLAT.add(done)  # where water stands, for the page to mirror the walkers in
    return done
wet = road()

def paver():
    m = M('paver'); geo = m.n('NewGeometry'); mp = m.world(1.)
    b = m.n('TexBrick'); m.l(mp, b.inputs['Vector']); b.offset = 0.
    for k, v in dict(Scale=1., Mortar_Size=.004, Mortar_Smooth=.2, Brick_Width=.3, Row_Height=.3).items(): b.inputs[k.replace('_', ' ')].default_value = v
    b.inputs['Color1'].default_value = srgb(112, 104, 96); b.inputs['Color2'].default_value = srgb(86, 80, 76); b.inputs['Mortar'].default_value = srgb(30, 27, 25)
    w = m.ramp(m.noise(.9), .42, .62)
    return m.set(Base_Color=m.dirt(m.mix(w, b.outputs[0], m.mix(.45, b.outputs[0], (0, 0, 0, 1))), .5, streak=False), Roughness=m.mix(w, (.55,) * 3 + (1,), (.16,) * 3 + (1,)), Normal=m.bump(m.math('SUBTRACT', 1, b.outputs['Fac']), .004, m.bump(m.noise(120., 3), .0015)))
pave = paver()

def cloth(name, rgb, trans=.35):
    m = M(name); c = m.dirt(m.mix(m.ramp(m.noise(4.), .3, .7, 0, .5), srgb(*rgb), srgb(*(int(c * .72) for c in rgb))), .75, (52, 44, 38))
    p = m.set(Base_Color=c, Roughness=.8, Normal=m.bump(m.noise(7., 3), .006)); t = m.n('BsdfTranslucent'); m.l(c, t.inputs[0]); x = m.n('MixShader'); x.inputs[0].default_value = trans
    m.l(m.b.outputs[0], x.inputs[1]); m.l(t.outputs[0], x.inputs[2]); m.l(x.outputs[0], m.out.inputs[0]); FLAT.add(p); return p
red, white = cloth('red', (150, 30, 28)), cloth('white', (206, 196, 176))
curtain = cloth('curtain', (168, 60, 44), .5); curtain2 = cloth('curtain2', (190, 176, 150), .5)
pane = glass(); paneup = glass('paneup', .12)
sleeves, spines, books = picture('sleeves', ART / 'sleeves.png', rough=.35, coat=.25), picture('spines', ART / 'spines.png', rough=.5), picture('books', ART / 'books.png', rough=.7)
cards = [picture(f'card{i}', ART / f'card{i}.png', rough=.8) for i in range(5)]; posters = [picture(f'poster{i}', ART / f'poster{i}.png', rough=.5) for i in range(6)]
TW = lambda: lamp('tubew', (236, 252, 216), 104.); TWW = lambda: lamp('tubeww', (255, 190, 112), 30.); BULB = lambda: lamp('bulb', (255, 176, 90), 60.)
Z = 0.

def lp_row(x0, x1, y, z, lean=-.2, step=.0062, n=30, front=True, vary=.02):
    """Records standing one behind another, the first towards the street."""
    w = .315
    k = int((x1 - x0) / (w + .012))
    for c in range(k):
        cx = x0 + (x1 - x0) * (c + .5) / k; zz = z; tilt = lean
        for i in range(n):
            tilt = lean + R.uniform(-.05, .05); dy = R.uniform(-vary, vary) * .5; xx = cx + R.uniform(-.004, .004)
            box(sleeves, xx - w / 2, y + dy, zz, xx + w / 2, y + dy + w, zz + .0035, (tilt, 0, R.uniform(-.008, .008)), cell(R.randrange(100)))
            zz += step * R.uniform(.7, 1.6)
def spine_run(x0, x1, y, z, side=None, h=.315, thick=1., vary=.012):
    """Records on a shelf seen from the back of their sleeves. side: along z against a wall at x0 instead."""
    a = x0 if side is None else z; end = x1
    while a < end:
        t = R.uniform(.0032, .0085) * thick; hh = h - R.uniform(0, vary); u = spine(R.randrange(160)); d = R.uniform(0, .012 * thick); mt = books if thick > 1 else spines
        if thick > 1 and side is None and R.random() < .04 and a + .24 < end:  # a pile lying down, or one turned face out
            if R.random() < .5:
                yy = y
                for _ in range(R.randint(3, 6)): q = R.uniform(.015, .035); box(books, a, yy, z + d, a + .2 + R.uniform(0, .03), yy + q, z + .2, None, spine(R.randrange(160))); yy += q
            else: box(sleeves, a, y, z, a + .16, y + .22, z + .02, (-.08, 0, 0), cell(R.randrange(100)))
            a += .25; continue
        if side is None: box(mt, a, y, z + d, a + t, y + hh, z + .3, (0, 0, R.uniform(-.01, .01)), u)
        else: box(mt, x0 + side * d, y, a, x0 + side * .3, y + hh, a + t, None, u)
        a += t + (.0004 if R.random() < (.995 if thick > 1 else .97) else R.uniform(.02, .09))
def fixture(x, z, y=2.56, l=1.2, e=None):
    e = e or TW()
    box(putty, x - l / 2, y, z - .06, x + l / 2, y + .05, z + .06)
    for s in (-1, 1): tube(e, [(x - l / 2 + .03, y - .02, z + s * .03), (x + l / 2 - .03, y - .02, z + s * .03)], .013, 8)

def record_shop(x, w):
    """The room behind the glass."""
    d1 = 5.2; H = 2.62; x1 = x + w
    box(lino, x, .06, Z + .02, x1, .1, Z + d1); box(cream, x, H, Z, x1, H + .06, Z + d1); box(cream, x, .1, Z + d1, x1, H, Z + d1 + .1)
    box(cream, x, .1, Z + .1, x + .05, H, Z + d1); box(cream, x1 - .05, .1, Z + .1, x1, H, Z + d1)
    for zz in (.7, 2.1, 3.6):
        fixture(x + w * .3, Z + zz); fixture(x + w * .75, Z + zz)
    for sx, wall in ((1, x + .05), (-1, x1 - .05)):  # racks down both walls: bins below, three shelves above
        o = wall
        box(ply, o, .1, Z + .35, o + sx * .4, .62, Z + 4.4); box(ply, o + sx * .38, .62, Z + .35, o + sx * .4, .86, Z + 4.4)
        zz = Z + .4
        while zz < Z + 4.3:
            if R.random() < .06: zz += .03; continue
            c = R.randrange(100); box(sleeves, o + sx * .03, .63, zz, o + sx * .345, .63 + .315 + R.uniform(-.01, .01), zz + .0035, (0, sx * .03, 0), cell(c)); zz += R.uniform(.0045, .011)
        for k in range(3):
            y = 1.12 + k * .46; box(ply, o, y - .02, Z + .35, o + sx * .33, y, Z + 4.4)
            spine_run(o + sx * .32, Z + 4.35, y, Z + .4, -sx)
        for zz in (.35, 1.35, 2.35, 3.35, 4.4): box(ply, o, .1, Z + zz - .012, o + sx * .33, 2.46, Z + zz + .012)
    for i, (a, y) in enumerate(((x + .07, 1.72), (x + .07, 1.2), (x + .07, .72), (x1 - .4, 1.72), (x1 - .4, 1.22), (x1 - .4, .74))): quad(posters[(i * 2 + 1) % 6], (a, y, Z + .325), (.32, 0, 0), (0, .45, 0))
    # the island in the middle, two rows deep, on steel legs
    ix0, ix1 = x + .78, x1 - .72
    for zz in (.95, 1.75, 2.55):
        box(ply, ix0, .56, Z + zz, ix1, .6, Z + zz + .62); box(ply, ix0, .6, Z + zz, ix1, .74, Z + zz + .02); box(ply, ix0 - .02, .6, Z + zz, ix0, .86, Z + zz + .62); box(ply, ix1, .6, Z + zz, ix1 + .02, .86, Z + zz + .62)
        lp_row(ix0 + .01, ix1 - .01, .61, Z + zz + .05, n=52)
        for a in (ix0, ix1): tube(alu, [(a, .1, Z + zz + .05), (a, .56, Z + zz + .05)], .015, 8)
        box(ply, ix0, .1, Z + zz + .06, ix1, .5, Z + zz + .5)
    # counter, till and the wall behind it with the dear ones face out
    box(ply, x + .45, .1, Z + 3.75, x1 - .6, 1.0, Z + 4.2); box(dark, x + .4, 1.0, Z + 3.7, x1 - .55, 1.04, Z + 4.25)
    box(putty, x + .8, 1.04, Z + 3.8, x + 1.15, 1.2, Z + 4.15); box(dark, x + .82, 1.2, Z + 3.95, x + 1.13, 1.4, Z + 4.1); box(blackm, x + 1.4, 1.04, Z + 3.85, x + 1.84, 1.17, Z + 4.2)
    for r in range(4):
        y = 1.22 + r * .345; box(ply, x + .42, y - .015, Z + d1 - .06, x1 - .42, y, Z + d1)
        for c in range(6):
            a = x + .46 + c * .325; box(sleeves, a, y, Z + d1 - .04, a + .312, y + .312, Z + d1 - .035, (-.06, 0, 0), cell(R.randrange(100)))
    for i, (a, zz) in enumerate(((.62, 1.0), (1.35, 1.7), (2.0, 1.1), (.9, 2.6), (1.8, 2.7))):  # cards on threads
        quad(cards[i], (x + a, 2.02, Z + zz), (.36, R.uniform(-.01, .01), 0), (0, .25, 0)); tube(blackm, [(x + a + .18, 2.27, Z + zz), (x + a + .18, 2.6, Z + zz)], .0015, 4)
    box(blackm, x + .1, 2.2, Z + 3.0, x + .38, 2.58, Z + 3.25); box(blackm, x1 - .38, 2.2, Z + 3.0, x1 - .1, 2.58, Z + 3.25)

def sash(x, y, w, h, lit, cur):
    """An aluminium window set back in the wall, its sill, and a curtain behind."""
    box(alu, x - .03, y - .05, Z - .05, x + w + .03, y, Z + .1); box(concrete, x - .06, y - .1, Z - .07, x + w + .06, y - .05, Z + .05)
    for a, b, c, d in ((x, y, x + .045, y + h), (x + w - .045, y, x + w, y + h), (x, y + h - .045, x + w, y + h), (x, y, x + w, y + .05)): box(alu, a, b, Z + .06, c, d, Z + .13)
    box(alu, x + w / 2 - .03, y, Z + .075, x + w / 2 + .03, y + h, Z + .115)
    quad(paneup, (x + .04, y + .04, Z + .09), (w / 2 - .04, 0, 0), (0, h - .08, 0)); quad(paneup, (x + w / 2, y + .04, Z + .105), (w / 2 - .04, 0, 0), (0, h - .08, 0))
    n = 90; v = []; f = []  # the curtain, a gathered sheet with a gap to one side
    for i in range(n + 1):
        t = i / n; xx = x + .03 + (w * (.94 if not lit else .8)) * t; zz = Z + .24 + .028 * math.sin(t * w * 62 + math.sin(t * 9) * 1.4); v += [(xx, y, zz), (xx, y + h, zz + .004)]
    f = [(2 * i, 2 * i + 2, 2 * i + 3, 2 * i + 1) for i in range(n)]; put(cur, v, f)
    room = sheet('lampw', (255, 190, 120), 2.2, .7, .9) if lit else blackm
    quad(room, (x - .3, y - .4, Z + 1.6), (w + .6, 0, 0), (0, h + .9, 0))

def awning(x0, x1, y, out=.95, drop=.36, n=13):
    """Canvas on arms: it hangs a little between them, and its edge is cut in scallops."""
    arms = 3; seg = 14; w = (x1 - x0) / n
    def P(a, t):
        s = (a - x0) / (x1 - x0) * arms; sag = -.035 * math.sin(math.pi * (s % 1)) * t - .03 * math.sin(math.pi * t)
        return (a, y - drop * t + sag + .006 * math.sin(a * 31 + t * 5), Z - .06 - (out - .06) * t)
    for k in range(n):
        m = red if k % 2 == 0 else white; q = 6
        for i in range(q):
            a, b = x0 + w * (k + i / q), x0 + w * (k + (i + 1) / q)
            for j in range(seg): put(m, [P(a, j / seg), P(b, j / seg), P(b, (j + 1) / seg), P(a, (j + 1) / seg)], [(0, 1, 2, 3)])
            pa, pb = P(a, 1), P(b, 1); L = lambda u: .12 + .045 * math.sin(math.pi * u)
            sw = lambda c, u: .012 * math.sin(c * 17) + .008
            put(m, [pa, pb, (pb[0], pb[1] - L((i + 1) / q), pb[2] - sw(b, 1)), (pa[0], pa[1] - L(i / q), pa[2] - sw(a, 0))], [(0, 1, 2, 3)])
    tube(alu, [(x0, y - drop - .02, Z - out + .015), (x1, y - drop - .02, Z - out + .015)], .014, 8)
    for a in (x0 + .06, x1 - .06): tube(steel, [(a, y - .6, Z - .03), (a, y - drop - .03, Z - out + .03)], .012, 8); tube(steel, [(a, y - .02, Z - .03), (a, y - .62, Z - .03)], .012, 8)

def signbox(mat, x, y, w, h, z0, z1, body, rim=.035):
    box(body, x, y, z0 + .012, x + w, y + h, z1)
    quad(mat, (x + rim, y + rim, z0 - .004), (w - rim * 2, 0, 0), (0, h - rim * 2, 0))
    for a, b, c, d in ((x, y, x + w, y + rim), (x, y + h - rim, x + w, y + h), (x, y + rim, x + rim, y + h - rim), (x + w - rim, y + rim, x + w, y + h - rim)): box(alu, a, b, z0 - .02, c, d, z0 + .03)
def kawara(x0, x1, y0, y1, out0, out1):
    """Grey roof tiles: rolls down the slope, each course lapping the one below."""
    t = M('kawara'); m = MEMO.get('kawara') or t.set(Base_Color=t.dirt(t.mix(t.ramp(t.noise(5.), .3, .7), srgb(70, 72, 76), srgb(44, 45, 50)), .5), Roughness=t.ramp(t.noise(7.), .3, .7, .22, .5), Normal=t.bump(t.noise(60.), .001))
    MEMO['kawara'] = m; rows = max(3, round((out1 - out0) / .2)); pitch = .24
    for r in range(rows):
        ta, tb = r / rows, (r + 1) / rows; n = int((x1 - x0) / pitch * 10); v = []
        for i in range(n + 1):
            a = x0 + (x1 - x0) * i / n; u = (a - x0) / pitch % 1; h = .045 * max(0, math.cos((u - .22) * 2 * math.pi * 1.15)) if u < .45 else -.018 * math.sin((u - .45) / .55 * math.pi)
            w = .004 * math.sin(a * 9 + r * 2)
            for tt, lift in ((ta, 0), (tb + .03 / rows, .022)): v.append((a, y1 + (y0 - y1) * tt + h + lift + w, Z - out0 - (out1 - out0) * tt))
            v.append((a, y1 + (y0 - y1) * (tb + .03 / rows) + h * .8 - .004 + w, Z - out0 - (out1 - out0) * tb))
        put(m, v, [q for i in range(n) for q in ((3 * i, 3 * i + 3, 3 * i + 4, 3 * i + 1), (3 * i + 1, 3 * i + 4, 3 * i + 5, 3 * i + 2))])
    box(beam, x0, y0 - .1, Z - out1 + .03, x1, y0 - .015, Z - out1 + .07)
    for k in range(int((x1 - x0) / .45)): box(beam, x0 + .1 + k * .45, y0 - .06, Z - out1 + .06, x0 + .15 + k * .45, y0 - .01, Z)
