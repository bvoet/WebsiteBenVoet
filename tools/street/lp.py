"""Ben's black Les Paul with a Bigsby B7, on axe.py's bench: blender -b -P lp.py -- ebony <what> spp height. Same axes and millimetres; its own shapes come out of js/gear-art.js.
The top is carved, so y = 8 is the rim and the middle stands 12 mm up; the neck leans back 3 degrees, the head 14 more. LP moves it all up by 75 mm, to fit the same camera."""
import re, sys
from pathlib import Path
W0 = Path(__file__).resolve().parent; src = (W0 / 'axe.py').read_text(encoding='utf8'); PART = src.split('# ── the body: ash')[0]; REST = '# ── light: a shop window' + src.split('# ── light: a shop window')[1]
exec(compile(PART, 'axe.py', 'exec')); js = (W0 / '../../WebsiteBenVoet/js/gear-art.js').read_text(encoding='utf8'); shape = lambda n: json.loads(re.search(rf'const {n} = (\[\[.*?\]\]);', js)[1])
UP = 75; cream = plain('cream', (224, 202, 152), .32, .5); amber = plain('amber', (112, 60, 14), .2, 1.); gold = metal('goldk', (206, 150, 62), .24); alu = metal('castalu', (226, 227, 230), .17, .05); alu.node_tree.nodes['Principled BSDF'].inputs['Metallic'].default_value = .9; mah = plain('mah', (84, 40, 26), .5)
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
# ── the Bigsby B7: one heavy polished casting from the hinge up to the bar that carries the strings, two prongs beyond it with the bar that holds them down, and the arm on its spring over the right one ──
KY = -.115; fy = lambda z: -13.6 + KY * (z + 75)   # it leans down with the top towards the tail
def cast(name, pts, a, c, mat, bev=1.2, seg=5): return lean(prism(name, pts, a, c, mat, bev, seg), -13.6, KY, -75)
HZ, HY, HR = -44, -12.4, 4.3; MB = (-15.8, -77); MR = 5.6   # the bar in front, and the one behind
half_ = [[31, -70, 1], [44.5, -70, 1], [45, -80], [42, -91], [36, -108], [30.5, -128], [27, -146], [25, -166, 1]]; dee = [[-31, -70, 1], [-29, -82], [-23, -93], [-12, -100.5], [0, -102.5], [12, -100.5], [23, -93], [29, -82]]
flip = lambda P: [[z, x] + q for x, z, *q in P]   # outline() takes how far up first
cast('plate', outline(flip(half_ + [[-x, z] + q for x, z, *q in half_[::-1]] + dee[1:]), 8), -2.6, 4.6, alu, 2.2)
shield = [[-109, 0], [-109.4, 12], [-111, 18.6], [-116, 21.4], [-126, 19], [-138, 14.6], [-147, 9.4], [-151.5, 0]]; shield = [[x, z] for z, x in shield + [[a, -b] for a, b in shield[-2:0:-1]]]
cast('rim', outline(flip([[x * 1.09, -130 + (z + 130) * 1.06] for x, z in shield]), 8), -3.5, -1, alu, .8); cast('badge', outline(flip(shield), 8), -3.75, -1, plain('bdg', (9, 9, 10), .42, .3), .15, 2)
for t_, sz, z in (('PATENT', 6.2, -128.5), ('No.D-169,120', 4.1, -137)): wdt = {'PATENT': 24.6, 'No.D-169,120': 27}[t_]; lean(text(t_, sz, (-wdt / 2, -3.85, z), (1, 0, 0), (0, 0, 1), alu, .3), -13.6, KY, -75)
for s in (-1, 1):   # the edges stand up like ribs, from the bosses down to the hinge
    lean(loft('rib', [[(s * x + wd * math.cos(t), -2.4 - hh * max(0, math.sin(t)) + 1.5 * min(0, math.sin(t)), z) for t in (math.tau * k / 14 for k in range(14))] for x, z, wd, hh in ((38, -80, 6, 5.5), (36.6, -90, 5.2, 4), (32.6, -104, 4, 2.6), (28.6, -122, 3.2, 1.8), (25, -140, 2.8, 1.5), (22.6, -160, 2.6, 1.3))], alu, 60), -13.6, KY, -75)
    lathe('boss', [(0, 0), (7.6, 0), (9, .9), (9.4, 2.4), (9.4, 11.6), (8.6, 13.4), (7, 14), (0, 14)], (s * 31.6, *MB), (s, 0, 0), alu, 56)
    lathe('clip', [(5, 13.6), (5, 15.4), (4.2, 16.4), (0, 16.6)], (s * 31.6, *MB), (s, 0, 0), chrome, 36)
    # a prong: from the boss forward, thick, to a rounded lug round the front bar, with a foot on the top
    P_ = [(39, -15.4, -74, 6.6, 7.4), (40, -14.6, -66, 6., 6.6), (41, -13.4, -57, 5.4, 6), (41, -12.6, -49, 5.6, 6.6), (40.6, -12.4, -43, 5.9, 7), (40.4, -12, -38, 5., 5.8), (40.2, -11.6, -36, 3.2, 3.8)]
    loft('prong', [[(s * x + a * abs(math.cos(t)) ** .7 * (1 if math.cos(t) > 0 else -1), y + b * abs(math.sin(t)) ** .7 * (1 if math.sin(t) > 0 else -1), z) for t in (math.tau * k / 28 for k in range(28))] for x, y, z, a, b in P_], alu, 60)
    lathe('nub', [(3.1, 5.4), (3.1, 6.6), (2.2, 7.2), (0, 7.3)], (s * 40.6, HY, HZ), (s, 0, 0), chrome, 24); lathe('foot', [(4.4, 0), (4.4, 8), (0, 8)], (s * 40.6, -9.5, HZ), (0, 1, 0), alu, 28)
wire('hold', [(-37, HY, HZ), (37, HY, HZ)], HR, chrome, 40); wire('bar', [(-36, *MB), (36, *MB)], MR, chrome, 48)
for x in STR: lathe('pin', [(1.3, 4.6), (1.3, 7.4), (.9, 7.9), (0, 7.9)], (x, *MB), (0, -.35, -1), steel, 14)
# the hinge and the plate that folds over the edge, held by the strap button
hz = -170; hy = fy(-166) + 1.6
for a, b in ((-25, -13.4), (13.4, 25)): wire('hinge', [(a, hy, hz), (b, hy, hz)], 4.1, alu, 32)
wire('hinge', [(-13, hy, hz), (13, hy, hz)], 4.1, alu, 32); [lathe('pinend', [(2.4, 0), (2.2, .7), (0, 1)], (q * 25, hy, hz), (q, 0, 0), chrome, 24) for q in (-1, 1)]
tail_ = [[-22, -hy - 1, 1], [-23.4, -hy - 8], [-23.6, -26], [-20, -39], [-12, -47.6], [0, -50.4], [12, -47.6], [20, -39], [23.6, -26], [23.4, -hy - 8], [22, -hy - 1, 1]]; tr = Matrix.Rotation(math.pi / 2, 3, 'X'); prism('tail', outline(flip(tail_), 8), -177.8, -174.4, alu, 1.2, 4, tr)
prism('eye', rrect(0, -31, 11, 17, 5.4), -178.0, -177.6, black, 0, 3, tr); prism('eyerim', rrect(0, -31, 14, 20, 6.9), -178.0, -177.2, alu, .4, 3, tr)
lathe('strap', [(6.6, 0), (6.4, 1), (3.6, 3), (3.6, 7), (6.2, 9.4), (7, 11), (6.2, 12), (2.6, 12.2), (0, 11.6)], (0, 31, -177.6), (0, 0, -1), chrome, 36)
for x, y in ((-17, 20), (17, 20), (-11, 41), (11, 41)): screw(x, y, -177.8, 2.1, chrome, (0, 0, -1))
# the arm: its spring stands in a cup on the right prong, a cast hook from the back bar holds it down, and the flat steel arm turns on the bolt through all of it
AX, AZ = 41.5, -55; lathe('cup', [(0, 0), (11.4, 0), (11.4, 2.6), (10.4, 3.8), (8.8, 4), (8.6, 2.2), (0, 2.2)], (AX, -17.4, AZ), (0, -1, 0), alu, 56)
wire('spring', [(AX + 7.2 * math.cos(t), -20.4 - t / 6.283 * 3.35, AZ + 7.2 * math.sin(t)) for t in (k * math.pi / 14 for k in range(int(28 * 3.6)))], 1.45, chrome, 14); lathe('core', [(3.6, 0), (3.6, 18), (0, 18)], (AX, -18, AZ), (0, -1, 0), steel, 24)
loft('hook', [[(x + (a if abs(k) != 2 else a * .8), y + dy, z + dz) for k, a, dy, dz in ((0, -hw, -hh, 0), (1, 0, -hh * 1.12, 0), (2, hw, -hh * .8, 0), (3, hw * 1.08, 0, 0), (4, hw, hh * .8, 0), (5, 0, hh, 0), (6, -hw, hh * .8, 0), (7, -hw * 1.08, 0, 0))] for x, y, z, hw, hh in ((49, -16, -84, 5, 7), (50.6, -19, -79, 6, 7.4), (50.4, -24.6, -74, 7.4, 5.4), (47.6, -30.4, -68.6, 9.4, 3.2), (43.6, -33, -63, 10.6, 2.2), (41.6, -33.4, -56, 11.2, 2), (41.5, -33.4, -49.5, 9.4, 2), (41.5, -33.4, -44.6, 5, 1.9))], alu, 60)
lathe('washer', [(9.6, 0), (9.6, 1.2), (0, 1.2)], (AX, -35.4, AZ), (0, -1, 0), chrome, 48)
def spline(P, k=8):
    o = []
    for i in range(len(P) - 1):
        p = [P[max(0, i - 1)], P[i], P[i + 1], P[min(len(P) - 1, i + 2)]]
        for t in (j / k for j in range(k)): o.append(tuple(.5 * (2 * p[1][c] + (p[2][c] - p[0][c]) * t + (2 * p[0][c] - 5 * p[1][c] + 4 * p[2][c] - p[3][c]) * t * t + (3 * p[1][c] - p[0][c] - 3 * p[2][c] + p[3][c]) * t ** 3) for c in range(len(P[0]))))
    return o + [P[-1]]
# x, height, z, half its width: a flat bar with a round eye, an easy bend, and an end that is rounded and bent down a little
ARM = [(AX, -38.2, AZ - 10.6, 1.4), (AX, -38.2, AZ - 9.4, 5.6), (AX, -38.2, AZ - 6, 9), (AX, -38.2, AZ, 10.6), (AX + .4, -38.2, AZ + 6, 9.2), (AX + 1.8, -38.3, AZ + 12, 7), (AX + 6, -38.8, AZ + 24, 6.1), (AX + 11.4, -40, AZ + 42, 5.7), (AX + 13.6, -41.6, AZ + 62, 5.4), (AX + 11.4, -43, AZ + 82, 5.2), (AX + 5.6, -44.2, AZ + 102, 5.2), (AX - 1, -44.4, AZ + 117, 5.4), (AX - 3.4, -43.6, AZ + 121.6, 4.6), (AX - 4.6, -42.8, AZ + 124, 2.8), (AX - 5, -42.3, AZ + 124.9, .8)]
A_ = spline(ARM); secs = []
for i, p in enumerate(A_):
    a, b = Vector(A_[max(0, i - 1)][:3]), Vector(A_[min(len(A_) - 1, i + 1)][:3]); d = (b - a).normalized(); d = Vector((0, 0, 1)) if i < 34 else d; s = Vector((d.z, 0, -d.x)).normalized(); u = d.cross(s).normalized(); w = max(.5, p[3])
    secs.append([tuple(Vector(p[:3]) + s * w * abs(math.cos(t)) ** .5 * (1 if math.cos(t) > 0 else -1) + u * 1.55 * abs(math.sin(t)) ** .6 * (1 if math.sin(t) > 0 else -1)) for t in (math.tau * k / 24 for k in range(24))])
loft('arm', secs, chrome, 26); lathe('bolt', [(6.9, 0), (6.9, 1), (6.2, 2), (4.4, 2.9), (2, 3.3), (0, 3.4)], (AX, -39.7, AZ), (0, -1, 0), chrome, 48); prism('slot', rrect(AX, AZ, 9.4, 1.5, .5), -43.2, -42.2, black)
# ── controls ──
for z, x in ((-28, 121), (-55, 76), (-85, 118), (-111, 75)):
    y = top(x, z); lathe('skirt', [(12.6, 0), (12.6, 1.4), (12, 2.2), (12, 3)], (x, y + .4, z), (0, -1, 0), gold, 64); lathe('speed', [(12.2, 2.2), (11.6, 11.6), (11, 12.6), (10, 13), (0, 13.1)], (x, y + .4, z), (0, -1, 0), amber, 90, .22); lathe('dial', [(8.6, 13.05), (8.6, 13.25), (0, 13.3)], (x, y + .4, z), (0, -1, 0), gold, 48)
    t = R.random() * 2 + .6; wire('ptr', [(x + 8.8 * math.cos(t), y - 12.9, z + 8.8 * math.sin(t)), (x + 11 * math.cos(t), y - 12.8, z + 11 * math.sin(t))], .45, cream, 6)
ys = top(-78, 196); nx, nz = (top(-78 + 12, 196) - top(-78 - 12, 196)) / 24, (top(-78, 196 + 12) - top(-78, 196 - 12)) / 24; up_ = Vector((nx, -1, nz)).normalized(); at_ = Vector((-78, ys, 196)); e1 = Vector((1, 0, 0)); e1 = (e1 - up_ * e1.dot(up_)).normalized(); e2 = e1.cross(up_) * -1; e2 = e2 if e2.z > 0 else -e2
# a thin ring that lies on the curve of the top, its two words round the edge, the nut and the lever
lathe('chip', [(8.2, -1), (8.2, 1.1), (8.8, 1.35), (17, 1.35), (17.7, .9), (17.7, -1.2)], at_, up_, cream, 90); gild = plain('gild', (150, 112, 50), .4)
for w_, a0 in (('RHYTHM', 90), ('TREBLE', -90)):
    for i, ch in enumerate(w_):
        a = math.radians(a0 + (-1 if a0 > 0 else 1) * (i - (len(w_) - 1) / 2) * 15.5); rad = e1 * math.cos(a) + e2 * math.sin(a); tan = (e2 * -math.cos(a) + e1 * math.sin(a)) * (1 if a0 > 0 else -1); hd_ = rad if a0 > 0 else -rad
        text(ch, 3.5, at_ + up_ * 1.4 + rad * (11.7 if a0 > 0 else 14.3) - tan * 1.15, tan, hd_, gild, .06)
lathe('knurl', [(6.3, -1), (6.3, 3.6), (5.6, 4.3), (3.6, 4.3), (3.4, 2.6), (0, 2.6)], at_, up_, chrome, 72, .3); lev = (up_ + e2 * .32 - e1 * .1).normalized(); lathe('lever', [(1.5, 1), (1.6, 12)], at_, lev, chrome, 20); lathe('tip', [(0, 8.6), (2.5, 8.6), (3.2, 10), (4.1, 15), (4.2, 18), (3.6, 20.6), (2.2, 22), (0, 22.4)], at_, lev, cream, 36)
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
PX = 20.5; TUN = [(s * x, z) for s in (-1, 1) for x, z in ((23.5, 53), (22, 93), (21, 133))]
for x, z in TUN:
    s = 1 if x > 0 else -1
    for o in (lathe('bush', [(6.4, 0), (6.4, 1.2), (5, 2), (3.6, 2)], (x, -.3, z), (0, -1, 0), chrome, 6), lathe('wash', [(7.4, 0), (7.4, .5), (0, .5)], (x, -.3, z), (0, -1, 0), chrome, 40), lathe('post', [(3.05, 0), (3.05, 7), (2.4, 8.4), (2.4, 11), (3, 12.4), (3, 14.6), (2.4, 15.2), (0, 15.2)], (x, 0, z), (0, -1, 0), chrome, 28), prism('case', rrect(x + s * 1.5, z, 17, 19, 7), 14.6, 25, chrome, 3., 5), lathe('stem', [(2.6, 0), (2.6, 7), (2., 8), (2., 12)], (x + s * 8, 19.5, z), (s, 0, 0), chrome, 20)): hd(o)
    hd(peg_ := peg('kidney', (x + s * PX, 19.5, z), (s, 0, 0), {-1: (.3, -.55, .15), 1: (-.2, .6, -.4)}[s][[53, 93, 133].index(z)], chrome, 6.2, (3.6, 2.9))); hd(bpy.data.objects[[o.name for o in S.objects if o.name.startswith('pegneck')][-1]])
# ── strings ──
POST = [(-23.5, 53), (-22, 93), (-21, 133), (21, 133), (22, 93), (23.5, 53)]; NX = [-17.4 + 6.96 * i for i in range(6)]
for i, x in enumerate(STR):
    r = GA[i]; m = nickel if i < 3 else steel; ny = crown(NX[i], ly(SC) - 1.9) + .1 - r * .3; px, pz = POST[i]; P = lambda a, b, c_: (HM @ (Vector((a, b, c_)) * K)) / K; s = -1 if px < 0 else 1; sd = -s; t0 = 0 if sd > 0 else math.pi; dirn = 1 if sd > 0 else -1
    bar = [Vector((x, MB[0] + 4.9 * math.sin(t), MB[1] + 4.9 * math.cos(t))) for t in (math.radians(a) for a in range(-150, 91, 20))][::1]
    a = [Vector((x, MB[0] - (MR + r) * math.sin(t), MB[1] + (MR + r) * math.cos(t))) for t in (math.radians(q) for q in range(200, 60, -20))] + [Vector((x, HY + HR + r, HZ - 3)), Vector((x, HY + HR + r, HZ + 2)), Vector((x, FOOT + 1.4, -3.2)), Vector((x, FOOT, 0)), Vector((x, FOOT - .05, 3)), Vector((NX[i], ny, SC + .4)), Vector((NX[i], ny + .5, SC + 5))]
    a += [P(px + sd * 2.6, -9.6, pz - 1.5)] + [P(px + 2.65 * math.cos(t0 + dirn * t), -9.6 + .9 * r * 2 * t / 6.283, pz + 2.65 * math.sin(t0 + dirn * t)) for t in (k * math.pi / 8 for k in range(16 * 3))]; wire('string', a, r, m, 8)
# ── the back: two plates ──
back = plain('bplate', (12, 12, 13), .5); prism('ctl', outline([[-20, 62], [-14, 100], [-24, 132], [-60, 140], [-104, 122], [-122, 92], [-118, 62], [-90, 52], [-50, 50]], 8), 57.6, 59.4, back, .4, 2); lathe('swp', [(27, 0), (27, 1.5), (26.4, 1.8), (0, 1.8)], (-78, 57.8, 196), (0, 1, 0), back, 64)
for x, z in ((64, -22), (100, -18), (134, -62), (112, -106), (62, -114)): screw(x, 59.3, z, 2, chrome, (0, 1, 0))
for a in (30, 150, 270): screw(-78 + 23 * math.cos(math.radians(a)), 59.5, 196 + 23 * math.sin(math.radians(a)), 1.8, chrome, (0, 1, 0))
RIG.location.z = UP * K
CUT = '# ── pictures ──'; a_, b_ = REST.split(CUT); exec(compile(a_, 'axe.py', 'exec'))
strip((-.12, -3.2, -.3), (0, 0, .1), .42, 1.5, .62, (.92, .94, 1)); bg.inputs[1].default_value = .27   # a wide soft light behind the camera: the flat back has something to show
exec(compile(b_, 'axe.py', 'exec'))
