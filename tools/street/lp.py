"""Ben's black Les Paul with a Bigsby B7, on axe.py's bench: blender -b -P lp.py -- ebony <what> spp height. Same axes and millimetres; its own shapes come out of js/gear-art.js.
The top is carved, so y = 8 is the rim and the middle stands 12 mm up; the neck leans back 3 degrees, the head 14 more. LP moves it all up by 75 mm, to fit the same camera."""
import re, sys
from pathlib import Path
W0 = Path(__file__).resolve().parent; src = (W0 / 'axe.py').read_text(encoding='utf8'); PART = src.split('# ── the body: ash')[0]; REST = '# ── light: a shop window' + src.split('# ── light: a shop window')[1]
exec(compile(PART, 'axe.py', 'exec')); js = (W0 / '../../WebsiteBenVoet/js/gear-art.js').read_text(encoding='utf8'); shape = lambda n: json.loads(re.search(rf'const {n} = (\[\[.*?\]\]);', js)[1])
UP = 75; cream = plain('cream', (224, 202, 152), .32, .5); amber = plain('amber', (112, 60, 14), .2, 1.); gold = metal('goldk', (206, 150, 62), .24); alu = metal('castalu', (232, 232, 234), .24, .08); alu.node_tree.nodes['Principled BSDF'].inputs['Metallic'].default_value = .62; mah = plain('mah', (84, 40, 26), .5)
BODY = outline(shape('LP_BODY')[:-1] + [[228, 28], [244, 27.5, 1], [259, 27, 1]], 10)
# ── how far every spot is from the rim, once worked out and kept ──
N_ = 640; X0, X1, Z0, Z1 = -190, 190, -190, 275; cache = W0 / 'out/lp_edge.npy'; gx, gz = np.linspace(X0, X1, N_), np.linspace(Z0, Z1, N_)
if cache.exists(): DIST = np.load(cache)
else:
    g = np.stack(np.meshgrid(gx, gz), -1); p = np.array(BODY); best = np.full((N_, N_), 1e9); ins = np.zeros((N_, N_), bool)
    for a, b in zip(p, np.roll(p, -1, 0)):
        d = b - a
        if d @ d < 1e-9: continue
        t = np.clip(((g - a) @ d) / (d @ d), 0, 1); best = np.minimum(best, np.hypot(*np.moveaxis(g - a - t[..., None] * d, -1, 0))); c = (a[1] > g[..., 1]) != (b[1] > g[..., 1]); ins ^= c & (g[..., 0] < (b[0] - a[0]) * (g[..., 1] - a[1]) / (b[1] - a[1] + 1e-12) + a[0])
    DIST = np.where(ins, best, -best); np.save(cache, DIST)
def carve():
    t = np.clip((DIST - 2) / 74, 0, 1); h = 1 - (1 - t) ** 2.3; h = h * np.clip((DIST - 2) / 16, 0, 1) ** .55
    for _ in range(14):   # the ridges in the horn go
        for ax in (0, 1): h = (np.roll(h, 2, ax) + np.roll(h, -2, ax) + h * 2) / 4
    k = np.clip((DIST - 1.5) / 5, 0, 1); return 8 - 12.5 * h * k
H = carve(); top = lambda x, z: float(H[int(round((z - Z0) / (Z1 - Z0) * (N_ - 1))), int(round((x - X0) / (X1 - X0) * (N_ - 1)))])
def lacquer():
    m = M('lacq'); im = bpy.data.images.new('edge', N_, N_, float_buffer=True); im.colorspace_settings.name = 'Non-Color'; px = np.ones((N_, N_, 4), np.float32); px[..., :3] = (np.clip(DIST, 0, 100) / 100)[..., None]; im.pixels.foreach_set(px.ravel()); im.pack()
    sp = m.n('SeparateXYZ'); m.l(obj(m), sp.inputs[0]); cb = m.n('CombineXYZ'); m.l(m.ramp(sp.outputs[0], X0 * K, X1 * K), cb.inputs[0]); m.l(m.ramp(sp.outputs[2], Z0 * K, Z1 * K), cb.inputs[1]); t = m.n('TexImage', image=im, extension='EXTEND', interpolation='Cubic'); m.l(cb.outputs[0], t.inputs[0])
    bind = m.math('MULTIPLY', m.ramp(t.outputs[0], .0205, .0175), m.ramp(sp.outputs[1], .0148, .0143)); hair = m.ramp(field(m, 900, (1, 1, .02), 3, .7), .62, .7, 0, .05)
    return m.set(Base_Color=m.mix(bind, srgb(7, 7, 8), srgb(222, 198, 146)), Roughness=m.math('ADD', m.ramp(field(m, 20, (1, 1, 1), 4), .3, .7, .22, .3), hair), Specular_IOR_Level=.15, Coat_Weight=1., Coat_Roughness=.085, Coat_IOR=1.5)
lac = lacquer(); body = prism('body', BODY, -20, 58, lac)
bm = bmesh.new(); st = 2; ix = range(0, N_, st); V_ = [[bm.verts.new((gx[i] * K, H[j, i] * K, gz[j] * K)) for i in ix] for j in ix]; T_ = [[bm.verts.new((gx[i] * K, -.05, gz[j] * K)) for i in ix] for j in ix]; n = len(V_)
for G_ in (V_, T_):
    for j in range(n - 1):
        for i in range(n - 1): bm.faces.new((G_[j][i], G_[j][i + 1], G_[j + 1][i + 1], G_[j + 1][i]))
for i in range(n - 1):
    for a, b, c_, d in ((V_[0][i], V_[0][i + 1], T_[0][i + 1], T_[0][i]), (V_[-1][i], V_[-1][i + 1], T_[-1][i + 1], T_[-1][i]), (V_[i][0], V_[i + 1][0], T_[i + 1][0], T_[i][0]), (V_[i][-1], V_[i + 1][-1], T_[i + 1][-1], T_[i][-1])): bm.faces.new((a, b, c_, d))
air = add('air', bm, None); air.hide_render = True
b = body.modifiers.new('c', 'BOOLEAN'); b.object = air; b.operation = 'DIFFERENCE'; b.solver = 'EXACT'
bpy.context.view_layer.update(); dg = bpy.context.evaluated_depsgraph_get(); me = bpy.data.meshes.new_from_object(body.evaluated_get(dg)); body.modifiers.clear(); body.data = me; bpy.data.objects.remove(air)
me.materials.clear(); me.materials.append(lac); me.polygons.foreach_set('material_index', [0] * len(me.polygons)); me.polygons.foreach_set('use_smooth', [True] * len(me.polygons)); me.set_sharp_from_angle(angle=math.radians(38)); bv = body.modifiers.new('b', 'BEVEL'); bv.width = .0016; bv.segments = 3; bv.limit_method = 'ANGLE'; bv.angle_limit = math.radians(50); wn = body.modifiers.new('w', 'WEIGHTED_NORMAL'); wn.keep_sharp = False; wn.weight = 60
def lean(o, y0, k, z0=0.):
    for v in o.data.vertices: v.co.y += (y0 + k * (v.co.z / K - z0)) * K
    return o
# ── guard, pickups in their rings ──
G = outline(shape('LP_GUARD'), 12); lean(prism('guard', G, 0, 2.2, cream, .5, 2), -12.6, .014); lathe('gs', [(2.7, 0), (2.7, .7), (1.4, 1.5), (0, 1.6)], (84, -11.4, 70), (0, -1, 0), chrome, 20); lathe('gs', [(2.7, 0), (2.7, .7), (1.4, 1.5), (0, 1.6)], (30, -10.4, 166), (0, -1, 0), chrome, 20)
for z, hh in ((150, 0), (44, 2.5)):
    y = -4.4; ro = rrect(0, z, 90, 46, 4); ring = prism('ring', ro, y - 5.6 - hh, y + 6, cream, 1.1, 3); hole = prism('hole', rrect(0, z, 71.5, 39.6, 3.6), -40, 20, cream); hole.hide_render = True; c = ring.modifiers.new('c', 'BOOLEAN'); c.object = hole; c.operation = 'DIFFERENCE'; c.solver = 'EXACT'; ring.modifiers.move(1, 0)
    prism('pu', rrect(0, z, 70, 38.4, 3.4), y - 10.5 - hh * 1.3, y + 4, chrome, 1.3, 4)
    for i in range(6): xx = (i - 2.5) * 10; zz = z + (9.6 if z > 100 else -9.6); lathe('pole', [(2.5, 0), (2.5, .5), (2.2, .75), (0, .75)], (xx, y - 10.4 - hh * 1.3, zz), (0, -1, 0), steel, 24); t = R.random() * 3; wire('slot', [(xx + s * 2 * math.cos(t), y - 11.2 - hh * 1.3, zz + s * 2 * math.sin(t)) for s in (-1, 1)], .32, black, 5)
    for x in (-41.5, 41.5):
        for q in (-19.5, 19.5): screw(x, y - 5.6 - hh, z + q, 1.5, chrome)
    for x in (-39.6, 39.6): screw(x, y - 5.6 - hh, z, 1.9, chrome)
# ── the bridge: a bar on two posts with six saddles ──
FOOT = -23.6; STR = [(i - 2.5) * 10.4 for i in range(6)]; GA = [.58, .46, .33, .216, .165, .127]
for x in (-37, 37): lathe('post', [(2.9, 0), (2.9, 8)], (x, -4, 0), (0, -1, 0), chrome, 24); lathe('wheel', [(6.4, 0), (6.4, 1.8), (5.9, 2.1), (0, 2.1)], (x, -12.6, 0), (0, -1, 0), chrome, 60, .25); lathe('cap', [(3., 0), (3., .6), (2.4, 1.1), (0, 1.1)], (x, -22, 0), (0, -1, 0), chrome, 24)
prism('tom', rrect(0, 0, 84, 11.5, 5.7), -22.2, -14.6, chrome, .9, 3); prism('slot', rrect(0, 0, 63, 6.6, .8), -22.35, -20, black)
for i, x in enumerate(STR): dz = [-1.6, -.6, .8, -1.2, .2, 1.6][i]; yy = FOOT + GA[i]; loft('sad', [[(x - 4.2, -19, dz + a), (x - 4.2, yy + abs(a) * 1.05, dz + a), (x + 4.2, yy + abs(a) * 1.05, dz + a), (x + 4.2, -19, dz + a)] for a in (-2.6, -1.2, 0, 1.2, 2.6)], chrome, 50); screw(x, -18.6, 5.8, 1.8, chrome, (0, 0, 1)); wire('ret', [(x - 5, -22.5, 2.4), (x + 5, -22.5, 2.4)], .28, steel, 6)
# ── the Bigsby B7: a cast frame from the bridge to the tail, a bar that holds the strings down, one that carries them, the arm ──
KY = -.128; fy = lambda z: -13.2 + KY * (z + 72)   # it leans down with the top towards the tail
def cast(name, pts, a, c, mat, bev=1.2): return lean(prism(name, pts, a, c, mat, bev, 4), -13.2, KY, -72)
arch = [(28 * math.cos(t), -98 + 24 * math.sin(t)) for t in (math.pi * k / 16 for k in range(17))]
cast('plate', [(43, -72), (42, -84), (22.5, -163), (-22.5, -163), (-42, -84), (-43, -72), (-36, -72)] + [(x, z) for x, z in arch[::-1]] + [(36, -72)], -1.5, 2.2, alu, 1.)
def badge():
    c = outline([[-101, 0], [-102, 14], [-105, 24], [-112, 26.5], [-124, 23], [-140, 17], [-150, 9], [-153, 0], [-150, -9], [-140, -17], [-124, -23], [-112, -26.5], [-105, -24], [-102, -14]], 8); return c
cast('badge', badge(), -1.75, 0, plain('bdg', (12, 12, 13), .45), .15)
for s in (-1, 1):
    lean(prism('rail', rrect(s * 38.4, -47, 8.6, 60, 4), -3.4, 3.4, alu, 2., 5), -14.2, -.03, -72)
    lathe('cheek', [(0, 0), (6.4, 0), (7.4, .8), (7.4, 9.4), (6.6, 10.2), (0, 10.2)], (s * 33.4, -15.6, -76), (s, 0, 0), alu, 48); lathe('cheek', [(0, 0), (4.6, 0), (5.2, .6), (5.2, 9), (4.6, 9.6), (0, 9.6)], (s * 33.6, -13.6, -27), (s, 0, 0), alu, 40)
    prism('foot', rrect(s * 38.4, -22, 8, 7, 3), -12, -1.5, alu, .8, 3); screw(s * 38.4, -15.6, -51, 2.2, chrome)
wire('hold', [(-38, -13.6, -27), (38, -13.6, -27)], 3.4, chrome, 32); MB = (-15.6, -76); wire('bar', [(-38, MB[0], MB[1]), (38, MB[0], MB[1])], 4.7, chrome, 40)
for x in STR: lathe('pin', [(1.1, 3.8), (1.1, 6.6), (.7, 7), (0, 7)], (x, *MB), (0, -.25, -1), steel, 14)
# the hinge and the plate that folds over the edge, held by the strap button
hz = -167; hy = fy(-163) + 1.4
for a, b in ((-20, -7.2), (-6.8, 6.8), (7.2, 20)): wire('hinge', [(a, hy, hz), (b, hy, hz)], 3.1, chrome, 28)
tail_ = [(-20, -hy - 1), (-20, -hy - 9), (-15, -46), (-10, -52), (10, -52), (15, -46), (20, -hy - 9), (20, -hy - 1)]; tr = Matrix.Rotation(math.pi / 2, 3, 'X'); prism('tail', tail_, -177.4, -174.6, chrome, .8, 3, tr); lathe('eye', [(9, 0), (9, .15), (0, .16)], (0, 36, -177.4), (0, 0, -1), black, 40)
lathe('strap', [(6.6, 0), (6.4, 1), (3.6, 3), (3.6, 7), (6.2, 9.4), (7, 11), (6.2, 12), (2.6, 12.2), (0, 11.6)], (0, 36, -177), (0, 0, -1), chrome, 36)
for x in (-12, 12): screw(x, 20, -177.4, 2.1, chrome, (0, 0, -1))
# spring cup, spring and the arm
AX = 52; lathe('cup', [(0, 0), (9.6, 0), (9.6, 3), (8.4, 4), (0, 4)], (AX, -5.5, -66), (0, -1, 0), alu, 48); wire('spring', [(AX + 6.6 * math.cos(t), -9.6 - t / 6.283 * 3.1, -66 + 6.6 * math.sin(t)) for t in (k * math.pi / 14 for k in range(28 * 5))], 1.15, steel, 10); lathe('ptip', [(0, 0), (8, 0), (8, 1.4), (0, 1.6)], (AX, -25, -66), (0, -1, 0), black, 40)
loft('brack', [[(x, y0 + dy, z0 + dz) for dy, dz in ((-3, -7), (-3, 7), (2, 8), (2, -8))] for x, y0, z0 in ((40, -20, -74), (46, -26, -71), (62, -28.5, -66))], alu, 30); lathe('boss', [(10.5, 0), (10.5, 3), (9.6, 4.2), (0, 4.4)], (AX, -29.5, -66), (0, -1, 0), chrome, 56); lathe('nutc', [(5.6, 0), (5.6, 3), (4.4, 5), (0, 5.6)], (AX, -33.6, -66), (0, -1, 0), chrome, 6)
ARM = [(52, -33, -66), (60, -33.4, -46), (68, -35, -24), (72, -37, 2), (71, -39, 30), (66, -41, 58), (59, -42, 84), (52, -42.5, 106)]
def spline(P, k=8):
    o = []
    for i in range(len(P) - 1):
        p = [P[max(0, i - 1)], P[i], P[i + 1], P[min(len(P) - 1, i + 2)]]
        for t in (j / k for j in range(k)): o.append(tuple(.5 * (2 * p[1][c] + (p[2][c] - p[0][c]) * t + (2 * p[0][c] - 5 * p[1][c] + 4 * p[2][c] - p[3][c]) * t * t + (3 * p[1][c] - p[0][c] - 3 * p[2][c] + p[3][c]) * t ** 3) for c in range(3)))
    return o + [P[-1]]
A_ = spline(ARM); secs = []
for i, p in enumerate(A_):
    a, b = Vector(A_[max(0, i - 1)]), Vector(A_[min(len(A_) - 1, i + 1)]); d = (b - a).normalized(); s = Vector((d.z, 0, -d.x)).normalized(); w = 6.2 - 2.4 * i / len(A_); u = d.cross(s).normalized(); secs.append([tuple(Vector(p) + s * w * math.cos(t) * (1 if abs(math.cos(t)) < .9 else 1) + u * 1.5 * (1 if math.sin(t) > 0 else -1) * abs(math.sin(t)) ** .5) for t in (2 * math.pi * k / 20 for k in range(20))])
loft('arm', secs, chrome, 40); e = Vector(A_[-1]); d = (e - Vector(A_[-4])).normalized(); lathe('grip', [(0, -9), (4.6, -9), (5.6, -7), (5.4, 18), (4.6, 24), (2.6, 26.4), (0, 27)], e, d, black, 36)
# ── controls ──
for z, x in ((-28, 121), (-55, 76), (-85, 118), (-111, 75)):
    y = top(x, z); lathe('skirt', [(12.6, 0), (12.6, 1.4), (12, 2.2), (12, 3)], (x, y + .4, z), (0, -1, 0), gold, 64); lathe('speed', [(12.2, 2.2), (11.6, 11.6), (11, 12.6), (10, 13), (0, 13.1)], (x, y + .4, z), (0, -1, 0), amber, 90, .22); lathe('dial', [(8.6, 13.05), (8.6, 13.25), (0, 13.3)], (x, y + .4, z), (0, -1, 0), gold, 48)
    t = R.random() * 2 + .6; wire('ptr', [(x + 8.8 * math.cos(t), y - 12.9, z + 8.8 * math.sin(t)), (x + 11 * math.cos(t), y - 12.8, z + 11 * math.sin(t))], .45, cream, 6)
ys = top(-78, 196); lathe('chip', [(17.5, 0), (17.5, 1.2), (17, 1.6), (7, 1.7)], (-78, ys + .3, 196), (0, -1, 0), cream, 64); lathe('knurl', [(6.6, 1), (6.6, 3.4), (5.8, 4), (3.4, 4)], (-78, ys, 196), (0, -1, 0), chrome, 48, .3); lathe('lever', [(1.5, 3), (1.6, 12)], (-78, ys, 196), (.12, -1, .3), chrome, 16); lathe('tip', [(0, 9), (3, 9), (3.8, 12), (4.2, 17), (3.8, 20), (2.4, 21.6), (0, 22)], (-78, ys, 196), (.12, -1, .3), amber, 28)
def side(z):
    c = [(a, b) for a, b in zip(BODY, BODY[1:] + BODY[:1]) if a[0] > 60 and min(a[1], b[1]) <= z <= max(a[1], b[1]) and a != b]; a, b = c[0]; d = Vector((b[0] - a[0], 0, b[1] - a[1])).normalized(); n = Vector((d.z, 0, -d.x)); n = n if n.x > 0 else -n; return Vector((a[0] + (b[0] - a[0]) * (z - a[1]) / (b[1] - a[1]), 34, z)), n
o_, n_ = side(-92); lathe('jp', [(15, -.6), (15, 1.4), (14.4, 1.9), (6, 1.9)], o_, n_, chrome, 48); lathe('jack', [(6, 1.8), (6, 4.6), (5.2, 5.2), (3.3, 5.2), (3.2, -10), (0, -10)], o_, n_, chrome, 6)
lathe('strap', [(6.6, 0), (6.4, 1), (3.6, 3), (3.6, 7), (6.2, 9.4), (7, 11), (6.2, 12), (2.6, 12.2), (0, 11.6)], (-124 * .7, 30, 235), (-.35, 0, 1), chrome, 36)
# ── the neck, straight first, then leant back ──
SC, END, NT = 628, 176, 43; half = lambda z: (NT + (57 - NT) * (SC - z) / (SC - END)) / 2; RAD = 305.; TILT = .0524; s01 = lambda t: (lambda q: q * q * (3 - 2 * q))(min(1, max(0, t))); crown = lambda x, y: y + x * x / (2 * RAD); Y0 = -11.; ly = lambda z: Y0 + TILT * (z - END); NECK = []
def neck(o): NECK.append(o); return o
def rosewood():
    m = M('rosew'); g = field(m, 520, (1, 1, .035), 4, .65); lo = field(m, 60, (1, 1, .1), 3); p = field(m, 1500, (1, 1, .03), 2, .6); c = m.mix(m.ramp(g, .3, .7), srgb(38, 21, 14), srgb(78, 44, 28)); c = m.mix(m.ramp(lo, .4, .7, 0, .5), c, srgb(28, 15, 11)); return m.set(Base_Color=m.mix(m.ramp(p, .58, .66, 0, .8), c, srgb(14, 8, 6)), Roughness=m.ramp(p, .5, .7, .42, .62))
rose = rosewood(); blackn = plain('neckb', (7, 7, 8), .28, 1.)
bw = lambda z: half(z); Zb = [END, END + 1] + list(range(200, 620, 30)) + [SC]
neck(loft('bind', [[(bw(z) * q, crown(bw(z) * q, .12), z) for q in [k / 10 for k in range(-10, 11)]] + [(bw(z), 6.4, z), (-bw(z), 6.4, z)] for z in Zb], cream, 40)); neck(loft('board', [[((bw(z) - 1.9) * q, crown((bw(z) - 1.9) * q, 0), z) for q in [k / 10 for k in range(-10, 11)]] + [(bw(z) - 1.9, 6.3, z), (-bw(z) + 1.9, 6.3, z)] for z in [END + 1.9] + Zb[2:]], rose, 40))
def sec(z, w, y0, dep, sq=0.): e = 2.2 + 5 * sq; return [(w * (1 - 2 * i / 8), y0, z) for i in range(8)] + [(-w * (1 if math.cos(t) >= 0 else -1) * abs(math.cos(t)) ** (2 / e), y0 + dep * abs(math.sin(t)) ** (2 / e), z) for t in (math.pi * i / 22 for i in range(23))]
ZZ = [235, 250, 262, 272, 284, 298, 315] + list(range(340, 610, 30)) + [606, 616]; neck(loft('back', [sec(z, half(z), 6.2, (17.4 - 3.2 * (z - 315) / 300) * s01((z - 238) / 60) + 38 * (1 - s01((z - 238) / 60)), 1 - s01((z - 240) / 60)) for z in ZZ] + [sec(z, half(SC) + g, 6.2, 14.4 + b, 0) for z, g, b in ((624, .1, .8), (630, .6, 3), (637, 2., 4.5))], blackn, 45))
fr = lambda n: SC * 2 ** (-n / 12)
for n in range(1, 23):
    z = fr(n); w = half(z) - .3; prof = [(-1.2, .15), (-1., -.5), (-.55, -.95), (0, -1.12), (.55, -.95), (1., -.5), (1.2, .15)]; neck(loft('fret', [[(x, crown(x, 0) + dy * (.55 if abs(x) > w - .1 else 1), z + dz) for dz, dy in prof] for x in [-w, -w + .6] + [w * k / 6 for k in range(-5, 6)] + [w - .6, w]], fretm, 50))
prl = pearl()
for n in (3, 5, 7, 9, 12, 15, 17, 19, 21):
    a, b = fr(n) + 3.4, fr(n - 1) - 3.4; w0, w1 = half(a) * .74, half(b) * .56   # the wide side faces the bridge
    q = [(x, z) for x, z in ((-w0, a), (w0, a), (w1, b), (-w1, b))]; bm = bmesh.new(); vs = [[bm.verts.new((x * K, crown(x, -.05) * K, z * K)) for x in np.linspace(-w, w, 13)] for w, z in ((w0, a), ((w0 + w1) / 2, (a + b) / 2), (w1, b))]
    for u, v in zip(vs, vs[1:]):
        for i in range(12): bm.faces.new((u[i], u[i + 1], v[i + 1], v[i]))
    neck(add('inlay', bm, prl))
neck(loft('nut', [[(x, crown(x, -1.9), SC + .2), (x, crown(x, -1.4), SC + 5), (x, 6, SC + 5), (x, 6, SC + .2)] for x in [21.4 * k / 8 for k in range(-8, 9)]], bone, 40))
for o in NECK: lean(o, Y0, TILT, END)
# ── the head: 14 degrees back ──
q_ = [[0, -21.5], [13, -22.5], [27, -27], [37, -34], [44, -40, 1], [80, -35], [120, -33.5], [154, -37, 1], [162, -23], [168, -11]]; HEAD = outline([[0, -21.5, 1]] + q_[1:] + [[166, 0]] + [[p[0], -p[1]] + p[2:] for p in q_[:0:-1]] + [[0, 21.5, 1]], 10); HA = math.radians(14) ; hr = Matrix.Rotation(HA, 4, 'X').inverted(); hy0 = ly(SC) + 3.4; HM = Matrix.Translation(Vector((0, hy0, SC + 4)) * K) @ hr
def hd(o): o.data.transform(HM); return o
hd(prism('head', HEAD, 0, 14.6, blackn, .9, 3)); face_ = plain('hface', (6, 6, 7), .16, 1.); hd(prism('face', [(x * .985, 2 + (z - 2) * .99) for x, z in HEAD], -.35, .2, face_, .15, 2))
rod = outline([[8, -10, 1], [20, -10.5], [31, -7.5], [39, -3], [43, 0], [39, 3], [31, 7.5], [20, 10.5], [8, 10, 1]], 8); hd(prism('rod', [(x * 1.12, 25 + (z - 25) * 1.07) for x, z in rod], -1.3, -.3, whitep, .2, 2)); hd(prism('rod', rod, -2.1, -1.2, blackp, .3, 2)); [hd_ for hd_ in ()]
TUN = [(s * x, z) for s in (-1, 1) for x, z in ((23.5, 53), (22, 93), (21, 133))]
for x, z in TUN:
    s = 1 if x > 0 else -1
    for o in (lathe('bush', [(6.4, 0), (6.4, 1.2), (5, 2), (3.6, 2)], (x, -.3, z), (0, -1, 0), chrome, 6), lathe('wash', [(7.4, 0), (7.4, .5), (0, .5)], (x, -.3, z), (0, -1, 0), chrome, 40), lathe('post', [(3.05, 0), (3.05, 7), (2.4, 8.4), (2.4, 11), (3, 12.4), (3, 14.6), (2.4, 15.2), (0, 15.2)], (x, 0, z), (0, -1, 0), chrome, 28), prism('case', rrect(x + s * 1.5, z, 17, 19, 7), 14.6, 25, chrome, 3., 5), lathe('stem', [(2.6, 0), (2.6, 9), (2., 10), (2., 20)], (x + s * 8, 19.5, z), (s, 0, 0), chrome, 20)): hd(o)
    bm = bmesh.new(); bmesh.ops.create_uvsphere(bm, u_segments=36, v_segments=18, radius=1)
    for v in bm.verts: p = v.co.copy(); v.co = Vector((x + s * (32.5 + p.x * 7.6), 19.5 + p.z * 3.4, z + p.y * 9.4 * (1 + .22 * p.x * s) - (1.2 if abs(p.y) < .3 and p.x * s > .6 else 0))) * K
    hd(add('button', bm, chrome))
# ── strings ──
POST = [(-23.5, 53), (-22, 93), (-21, 133), (21, 133), (22, 93), (23.5, 53)]; NX = [-17.4 + 6.96 * i for i in range(6)]
for i, x in enumerate(STR):
    r = GA[i]; m = nickel if i < 3 else steel; ny = crown(NX[i], ly(SC) - 1.9) + .1 - r * .3; px, pz = POST[i]; P = lambda a, b, c_: (HM @ (Vector((a, b, c_)) * K)) / K; s = -1 if px < 0 else 1; sd = -s; t0 = 0 if sd > 0 else math.pi; dirn = 1 if sd > 0 else -1
    bar = [Vector((x, MB[0] + 4.9 * math.sin(t), MB[1] + 4.9 * math.cos(t))) for t in (math.radians(a) for a in range(-150, 91, 20))][::1]
    a = [Vector((x, MB[0] - 4.9 * math.sin(t), MB[1] + 4.9 * math.cos(t))) for t in (math.radians(q) for q in range(200, 40, -20))] + [Vector((x, -13.6 + 3.6 + r, -30)), Vector((x, -13.6 + 3.6 + r, -26)), Vector((x, FOOT + 1.4, -3.2)), Vector((x, FOOT, 0)), Vector((x, FOOT - .05, 3)), Vector((NX[i], ny, SC + .4)), Vector((NX[i], ny + .5, SC + 5))]
    a += [P(px + sd * 2.6, -9.6, pz - 1.5)] + [P(px + 2.65 * math.cos(t0 + dirn * t), -9.6 + .9 * r * 2 * t / 6.283, pz + 2.65 * math.sin(t0 + dirn * t)) for t in (k * math.pi / 8 for k in range(16 * 3))]; wire('string', a, r, m, 8)
# ── the back: two plates ──
back = plain('bplate', (12, 12, 13), .5); prism('ctl', outline([[-20, 62], [-14, 100], [-24, 132], [-60, 140], [-104, 122], [-122, 92], [-118, 62], [-90, 52], [-50, 50]], 8), 57.6, 59.4, back, .4, 2); lathe('swp', [(27, 0), (27, 1.5), (26.4, 1.8), (0, 1.8)], (-78, 57.8, 196), (0, 1, 0), back, 64)
for x, z in ((64, -22), (100, -18), (134, -62), (112, -106), (62, -114)): screw(x, 59.3, z, 2, chrome, (0, 1, 0))
for a in (30, 150, 270): screw(-78 + 23 * math.cos(math.radians(a)), 59.5, 196 + 23 * math.sin(math.radians(a)), 1.8, chrome, (0, 1, 0))
RIG.location.z = UP * K
CUT = '# ── pictures ──'; a_, b_ = REST.split(CUT); exec(compile(a_, 'axe.py', 'exec'))
strip((-.12, -3.2, -.3), (0, 0, .1), .42, 1.5, .62, (.92, .94, 1)); bg.inputs[1].default_value = .27   # a wide soft light behind the camera: the flat back has something to show
exec(compile(b_, 'axe.py', 'exec'))
