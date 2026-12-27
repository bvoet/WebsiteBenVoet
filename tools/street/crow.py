"""A jungle crow, posed by numbers instead of drawn frame by frame. blender -b -P crow.py -- [spp] [names]
land 0-53 (30 a second, its feet touch at 27), off 0-17, fly 0-11 (one beat), look, down, back 0-4 (where its head goes), caw 0-11, turn 0-7. Each is three moments added up, as a shutter would.
The middle of every picture, .16 m below its centre, is where its feet are or will be: out/crow/<name>-<nn>.png"""
import sys, math, random
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent))
import bpy, numpy as np, OpenImageIO as oiio
for o in list(bpy.data.objects): bpy.data.objects.remove(o)
from things import *
A = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []; SPP = int(A[0]) if A else 40; ONLY = A[1].split(',') if len(A) > 1 else None
O = ROOT / 'work/out/crow'; O.mkdir(parents=True, exist_ok=True); SIZE, PX, FOOT = 1.4, 256, -.16
fe = M('feather'); fe.set(Base_Color=srgb(20, 20, 27), Roughness=.6, Specular_IOR_Level=.25, Sheen_Weight=.12); FLAT.add(fe.m); fe = fe.m
do = M('down'); do.set(Base_Color=srgb(17, 17, 22), Roughness=.5, Sheen_Weight=.4, Normal=do.bump(do.noise(1., 5, .7, (70, 240, 240)), .0014)); do = do.m
horn = paint('horn', (18, 17, 18), .3, 0, 0, streak=False); eye_ = paint('eye', (6, 5, 5), .04, 0, 0, streak=False)
mixv = lambda a, b, t: a + (b - a) * t
def ease(t): t = min(1, max(0, t)); return t * t * (3 - 2 * t)
def loft(m, q, n=18):   # (x, y, z, radius) run through by a smooth curve
    q = [q[0]] + list(q) + [q[-1]]; p, r = [], []
    for i in range(1, len(q) - 2):
        for k in range(5): t = k / 5; w = [.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3) for a, b, c, d in zip(q[i - 1], q[i], q[i + 1], q[i + 2])]; p.append(tuple(w[:3])); r.append(max(.0012, w[3]))
    p.append(q[-1][:3]); r.append(q[-1][3]); tube(m, p, r, n)
def feather(a, d, up, ln, wd, bend=.0):
    """One feather: a shaft from a along d, its vane rounded off, hanging back a little under the air."""
    side = d.cross(up).normalized(); v, f = [], []
    for i, (t, w) in enumerate(((0, .45), (.18, .85), (.42, 1.), (.68, .98), (.86, .8), (.95, .52), (1., .12))):
        c = a + d * ln * t + up * bend * ln * t * t; v += [tuple(c - side * wd * w * .42 - up * .0012), tuple(c + up * .0016), tuple(c + side * wd * w * .58 - up * .0012)]
    for i in range(6): f += [(i * 3 + j, i * 3 + j + 1, i * 3 + j + 4, i * 3 + j + 3) for j in (0, 1)]
    put(fe, v, f)
def wing(s, P):
    """s: which side. fold 0 (out) to 1 (away), up: how high the arm, hand: how high the hand, sweep: how far forward."""
    F = ease(P['fold']); e1 = mixv(P['up'], -1.02, F); e2 = mixv(P['hand'], -1.08, F); sw = P['sweep'] * (1 - F)
    def D(ang, e): return Vector((-math.sin(ang), math.cos(ang) * math.sin(e), s * math.cos(ang) * math.cos(e)))
    N = lambda e: Vector((0, math.cos(e), -s * math.sin(e))); em = (e1 + e2) / 2
    ah, au, am = mixv(.42 - sw, 1.36, F), mixv(-.3 - sw, -1.12, F), mixv(.12 - sw, 1.42, F)
    P0 = Vector((.055, .03, s * .034)); P1 = P0 + D(ah, e1) * .085; P2 = P1 + D(au, em) * mixv(.135, .115, F); P3 = P2 + D(am, e2) * .085; n1, n2, n3 = N(e1), N(em), N(e2)
    loft(do, [(*P0, .024), (*P1, .017), (*P2, .012), (*P3, .005)], 10)
    k = mixv(1, .97, F)
    for i in range(10):   # ten long ones on the hand, fanned out; the outer ones stand apart at their tips
        q = i / 9; ang = mixv(mixv(1.35, .08, q ** .85) - sw * .7, 1.5 + .035 * (1 - q), F); L_ = (.2 + .115 * math.sin(math.pi * min(1, .2 + q * .62))) * mixv(1, 1.02, F)
        feather(P2.lerp(P3, q * .95) + n3 * (.0016 * (9 - i)), D(ang, mixv(e2, e2, F)), n3, L_ * k, mixv(.05, .036, q), P['flex'] * (.3 + .7 * q))
    for i in range(11):   # the arm's
        q = i / 10; ang = mixv(1.62 - .3 * q, 1.52, F); feather(P1.lerp(P2, q) + n2 * (.0014 * (10 - i)), D(ang, em), n2, mixv(.165, .195, q), .052, P['flex'] * .3)
    for i in range(5): q = i / 4; feather(P0.lerp(P1, q) + n1 * .002 * (5 - i), D(mixv(1.6, 1.5, F), e1), n1, .15, .055, 0)
    for row, (ln, wd) in enumerate(((.098, .04), (.058, .034), (.034, .026))):   # coverts over their roots, three rows, both faces
        for i in range(17):
            q = i / 16; p, nn, e = (P0.lerp(P1, q * 4), n1, e1) if q < .25 else (P1.lerp(P2, (q - .25) / .45), n2, em) if q < .7 else (P2.lerp(P3, (q - .7) / .3), n3, e2); a_ = mixv(1.6 - .9 * max(0, q - .55) - sw * .4 * q, 1.5, F)
            for up_ in (1, -1): feather(p + nn * up_ * (.006 + .0035 * row), D(a_, e), nn * up_, ln, wd, -.05)
def crow(P):
    """pitch of the body, head (its own angle to the ground), look (it turns), caw, legs 0-1, reach (feet forward), crouch, tail (fan), pump (tail up or down), yaw"""
    p = math.radians(P['pitch']); hip = .098 - P['crouch']
    with at(T(0, FOOT, 0) @ Rt('Y', P['yaw']) @ T(P['fwd'] - .012, hip, 0)):
        with at(Rt('Z', P['pitch'])):
            loft(do, [(-.15, .0, 0, .014), (-.115, .0, 0, .036), (-.06, .002, 0, .061), (-.005, -.004, 0, .071), (.05, .0, 0, .069), (.092, .012, 0, .056), (.122, .026, 0, .043)], 22)
            fan = P['tail']
            for i in range(12): u = i / 11 * 2 - 1; d = Vector((-1, P['pump'] - .03 * abs(u), u * mixv(.055, .62, fan))).normalized(); feather(Vector((-.125, .004 - .003 * abs(u), u * .014)), d, Vector((0, 1, 0)), .19 - .018 * abs(u) ** 2, .036, -.04)
            for i in range(9): u = i / 8 * 2 - 1; feather(Vector((-.1, .024, u * .02)), Vector((-1, -.02, u * .2 * (1 + fan))).normalized(), Vector((0, 1, 0)), .09, .034, -.05)
            for s in (-1, 1): wing(s, P)
        nk = Matrix.Rotation(p, 3, 'Z') @ Vector((.118, .03, 0)); hd = nk + Matrix.Rotation(p * .35 + .35, 3, 'Z') @ Vector((mixv(.046, .05, 1), .012, 0)) * P['neck']
        loft(do, [(*(nk * .82), .047), (*nk, .044), (*nk.lerp(hd, .6), .04), (*hd, .037)], 18)
        with at(T(*hd) @ Rt('Y', P['look']) @ Rt('Z', P['head'])):
            loft(do, [(-.032, -.012, 0, .022), (-.014, .002, 0, .036), (.01, .012, 0, .0385), (.034, .013, 0, .033), (.054, .006, 0, .022), (.064, .002, 0, .015)], 20)
            loft(horn, [(.045, .008, 0, .0165), (.07, .01, 0, .0158), (.1, .005, 0, .0115), (.122, -.005, 0, .006), (.132, -.013, 0, .0016)], 14)
            with at(T(.048, -.004, 0) @ Rt('Z', -24 * P['caw'])): loft(horn, [(0, 0, 0, .0125), (.034, -.001, 0, .009), (.066, -.003, 0, .0045), (.074, -.003, 0, .0014)], 12)
            for s in (-1, 1): loft(eye_, [(.033, .017, s * .0275, .004), (.033, .017, s * .0315, .0038), (.033, .017, s * .0335, .0014)], 10)
        g = P['legs']
        for s in (-1, 1):   # thigh, shank, toes: out ahead to meet the wire, or tucked up under the tail
            foot = Vector((-.13, -.012, s * .018)).lerp(Vector((-P['fwd'] + .012 + P['reach'] * .055, -hip + P['reach'] * .02, s * .023)), g); h_ = Vector((-.012, -.035, s * .028)); kn = h_.lerp(foot, .42) + Vector((-.03 * g, .006, 0))
            loft(do, [(*h_, .03), (*h_.lerp(kn, .6), .019), (*kn, .008)], 12); tube(horn, [tuple(kn), tuple(foot + Vector((0, .01, 0)))], .0042, 8)
            for a_, l_ in ((-.35, .034), (0, .04), (.35, .034), (math.pi, .03)): d = Vector((math.cos(a_), 0, math.sin(a_))); grip = .02 * (1 - .4 * P['reach']); tube(horn, [tuple(foot + Vector((0, .01, 0))), tuple(foot + d * l_ * .55 + Vector((0, .008, 0))), tuple(foot + d * l_ * .95 + Vector((0, -grip * .55, 0))), tuple(foot + d * l_ + Vector((0, -grip, 0)))], [.0042, .004, .0034, .0012], 7)
SIT = dict(pitch=46, head=2, look=0, caw=0, legs=1, reach=0, crouch=0, tail=0, pump=-.02, yaw=0, fold=1, up=.2, hand=.1, sweep=0, flex=0, fwd=0, neck=1.)
def beat(a, amp=1.): return dict(up=.12 + .82 * amp * math.cos(a), hand=.05 + .95 * amp * math.cos(a - .85), sweep=.12 - .22 * math.sin(a), flex=.16 * math.sin(a - .3), fold=.2 * max(0, -math.sin(a)) * amp)
FLY = dict(SIT, pitch=7, head=-3, legs=0, tail=.18, pump=.02, neck=.9, fold=0)
def fly(t): return dict(FLY, **beat(2 * math.pi * t / 12))
def key(ks, t):   # numbers between keys, eased
    for (a, A_), (b, B_) in zip(ks, ks[1:]):
        if t <= b: u = ease((t - a) / (b - a)); return {k: mixv(A_[k], B_[k], u) for k in A_}
    return dict(ks[-1][1])
def land(f):
    t = (f - 27) / 30   # seconds since its feet touched
    glide = dict(FLY, up=.2, hand=.16, sweep=.02, flex=.06, pitch=4)
    if t < 0:
        P = key([(-.9, dict(FLY, **beat(-.6, .7))), (-.72, glide), (-.46, dict(glide, pitch=10, legs=.25, up=.28)), (-.2, dict(glide, pitch=50, legs=1, reach=1, tail=.9, pump=-.12, up=.62, hand=.5, sweep=.45, flex=.14, neck=1.)), (0, dict(glide, pitch=58, legs=1, reach=.35, tail=1, pump=-.2, up=.75, hand=.85, sweep=.5, neck=1.))], t)
        k = ease((t + .5) / .16) * (1 - .35 * ease((t + .1) / .1)); a = 2 * math.pi * (t + .47) / .235; P['up'] += k * .52 * math.cos(a); P['hand'] += k * .62 * math.cos(a - .8); P['flex'] += k * .14 * math.sin(a); P['sweep'] += k * .16 * math.sin(a); P['head'] = -4 - 6 * k; return P
    sway = math.exp(-t * 3.4) * math.cos(2 * math.pi * t / .5)   # it tips forward, and back, and the tail answers
    P = dict(SIT, pitch=46 + (-20 * math.exp(-t * 3.4) * math.sin(2 * math.pi * t / .5 + .25) + 12 * math.exp(-t * 14)), crouch=.036 * math.exp(-t * 7) * math.sin(min(math.pi, t * 26)) + .01 * math.exp(-t * 3) * abs(sway), reach=.35 * math.exp(-t * 18), tail=math.exp(-t * 5.5), pump=-.02 - .2 * math.exp(-t * 4) * math.cos(2 * math.pi * t / .5), fwd=.012 * math.exp(-t * 4) * math.sin(2 * math.pi * t / .5), head=-3 * sway)
    o = 1 - ease((t - .04) / .4); re = .13 * math.sin(math.pi * min(1, max(0, (t - .52) / .22)))   # the wings: half shut, shut, and once more to get them right
    P.update(fold=min(1, max(0, 1 - o - re)), up=.75 + .35 * math.sin(min(math.pi, t * 9)) * o, hand=.95 - .3 * t, sweep=.4 * o, flex=.05 * o); return P
def off(f):
    t = f / 30; a = 2 * math.pi * (t - .2) / .3
    P = key([(0, SIT), (.13, dict(SIT, pitch=26, crouch=.045, fold=.72, up=.5, hand=.3, head=6, neck=1.04)), (.21, dict(FLY, pitch=44, legs=1, reach=-.5, fold=0, up=1.15, hand=1.2, tail=.5, head=4)), (.4, dict(FLY, pitch=26, legs=.5, reach=-1.5, up=0, hand=0, tail=.5)), (.6, dict(FLY, up=.12, hand=.05))], t)
    if t > .21: k = ease((t - .21) / .05); P.update(up=mixv(1.15, .1 + 1.02 * math.cos(a), k), hand=mixv(1.2, .05 + 1.1 * math.cos(a - .75), k), flex=.2 * math.sin(a - .3), sweep=.2 - .25 * math.sin(a), fold=.22 * max(0, -math.sin(a)))
    return P
def turn(f): t = f / 7; h = math.sin(math.pi * t); return dict(SIT, yaw=180 * ease(t), crouch=-.012 * h, fold=1 - .22 * h, up=.5, hand=.4, pitch=46 - 8 * h, tail=.25 * h, look=-20 * math.sin(2 * math.pi * t))
def cawing(f): u = f / 12; k = math.sin(math.pi * min(1, max(0, u))) ** .6 if 0 < u < 1 else 0; o = max(0, math.sin(math.pi * u)) ** 2; return dict(SIT, caw=o, pitch=46 - 24 * k, head=2 + 4 * k, neck=1 + .28 * k, tail=.3 * k, pump=-.02 - .15 * k, crouch=.008 * k)
JOBS = [(f'land-{i:02}', land, i, 1.) for i in range(54)] + [(f'off-{i:02}', off, i, 1.) for i in range(18)] + [(f'fly-{i:02}', fly, i, 1.) for i in range(12)] + [(f'{k}-{i:02}', lambda f, P=P: {q: mixv(SIT[q], P.get(q, SIT[q]), ease((f + 1) / 5)) for q in SIT}, i, .6) for k, P in (('look', dict(look=-42, head=4, pitch=44)), ('down', dict(look=30, head=-26, pitch=34, neck=1.12, pump=.05)), ('back', dict(look=74, head=3, pitch=49))) for i in range(5)] + [(f'caw-{i:02}', cawing, i, .6) for i in range(12)] + [(f'turn-{i:02}', turn, i, 1.) for i in range(8)]
if __name__ == '__main__':
    w_ = bpy.data.worlds.new('w'); S.world = w_; w_.use_nodes = True; bg = w_.node_tree.nodes['Background']; bg.inputs[0].default_value = (.26, .36, .7, 1); bg.inputs[1].default_value = .9
    def area(loc, e, col, sx, sy): q = bpy.data.lights.new('s', 'AREA'); q.energy = e; q.color = col; q.shape = 'RECTANGLE'; q.size, q.size_y = sx, sy; o = bpy.data.objects.new('s', q); S.collection.objects.link(o); o.location = loc; o.visible_camera = False; o.rotation_euler = (-o.location).to_track_quat('-Z', 'Y').to_euler()
    area((.6, 2.2, 2.6), 20, (.62, .74, 1), 3, 1.2); area((-2.4, -1.4, -1.2), 26, (1, .46, .3), 1.5, 1.5)   # the evening sky behind it, the signs below
    r = S.render; r.engine = 'CYCLES'; p_ = bpy.context.preferences.addons['cycles'].preferences; p_.compute_device_type = 'OPTIX'; p_.refresh_devices()
    for d in p_.devices: d.use = d.type == 'OPTIX'
    c = S.cycles; c.device = 'GPU'; c.samples = SPP; c.use_denoising = True; c.denoiser = 'OPENIMAGEDENOISE'; c.denoising_use_gpu = True; c.max_bounces = 3; r.use_persistent_data = False
    r.image_settings.media_type = 'IMAGE'; r.image_settings.file_format = 'OPEN_EXR'; r.image_settings.color_depth = '16'; r.image_settings.color_mode = 'RGBA'; r.film_transparent = True
    cd = bpy.data.cameras.new('c'); cam = bpy.data.objects.new('c', cd); S.collection.objects.link(cam); S.camera = cam; cd.type = 'ORTHO'; cd.ortho_scale = SIZE; tilt = math.radians(18); cam.rotation_euler = (math.pi / 2 + tilt, 0, 0); cam.location = (0, -6 * math.cos(tilt), -6 * math.sin(tilt)); r.resolution_x = r.resolution_y = PX; r.resolution_percentage = 100
    for n, fn, f, blur in JOBS:
        if ONLY and n not in ONLY and n.split('-')[0] not in ONLY: continue
        acc = 0; ds = (-.24, -.12, 0, .12, .24) if blur else (0,)
        for d in ds:
            had = set(S.objects); crow(fn(f + d)); flush(.0004); mine = [o for o in S.objects if o not in had]
            r.filepath = str(O / 'tmp.exr'); bpy.ops.render.render(write_still=True); acc = acc + oiio.ImageBuf(str(O / 'tmp.exr')).get_pixels(oiio.FLOAT)
            for o in mine: m_ = o.data; bpy.data.objects.remove(o); bpy.data.meshes.remove(m_)
        a = acc / len(ds); np.save(O / f'{n}.npy', a.astype(np.float16)); print('SHOT', n, flush=True)
