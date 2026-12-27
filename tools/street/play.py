"""The play: everybody in the street, put on the set and given something to do for one 24-second round that ends where it began.
blender -b street.blend -P play.py -- [names]  ->  work/play.blend. Change a path, a time or a gesture here, then roll.py films it."""
import os, sys, math, time
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent))
import bpy
from mathutils import Quaternion
for o in [o for o in bpy.data.objects if o.type == 'LIGHT' or o.name == 'Cube']: bpy.data.objects.remove(o)
SET = set(bpy.context.scene.objects)
from things import *
from props import *
import person as P
from folk import dye, POSE, straight, still
A = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []; ONLY = A[0].split(',') if A and A[0] != '-' else None
FPS, N, C = 24, 576, 26   # frames a second, frames in the round, frames in one stride
S.render.fps = FPS; S.frame_start, S.frame_end = 0, N - 1
want = lambda n: (not ONLY or n in ONLY) and not (MORN and n in ('queue0', 'queue1', 'queue2', 'queue3', 'tea', 'player'))
def new(fn, bevel=.004):
    old = set(S.objects); fn(); flush(bevel); return [o for o in S.objects if o not in old]
BL = dict(dye=(14, 11, 10)); D_ = lambda *k: {q: (c, f) for q, c, f in k}
def empty(n, m=None):
    o = bpy.data.objects.new(n, None); S.collection.objects.link(o)
    if m is not None: o.matrix_world = m
    return o
def curves(o): return [c for l in o.animation_data.action.layers for s in l.strips for b in s.channelbags for c in b.fcurves]
def cyc(o, only='pose.bones'):
    for c in curves(o):
        if c.data_path.startswith(only): c.modifiers.new('CYCLES')
def lin(o):
    for c in curves(o): [setattr(k, 'interpolation', 'LINEAR') for k in c.keyframe_points]
def key_bones(rig, f, last):
    for pb in rig.pose.bones:
        q = pb.rotation_quaternion.copy()
        if pb.name in last and last[pb.name].dot(q) < 0: q.negate()
        pb.rotation_quaternion = q; last[pb.name] = q; pb.keyframe_insert('rotation_quaternion', frame=f)
def dress(name, look, dyes=None):
    b, rig, parts = P.human(name, **look)
    for key, (rgb, f) in (dyes or {}).items():
        for o in parts:
            if key in o.name: dye(o, rgb, f)
    for o in parts:
        if 'short0' in o.name: P.ruffle(o)
    return rig, parts
def show(objs, on):
    for o in objs: o.hide_viewport = not on
def path(pts, soft=.5):
    """A line through the points, its corners walked round; every 2 cm."""
    v = [Vector((*p, 0)) for p in pts]; d = []
    for a, b in zip(v, v[1:]): n = max(1, int((b - a).length / .02)); d += [a.lerp(b, i / n) for i in range(n)]
    d.append(v[-1]); w = int(soft / .02); o = [sum((d[min(max(i + k, 0), len(d) - 1)] for k in range(-w, w + 1, 4)), Vector()) / len(range(-w, w + 1, 4)) for i in range(len(d))]
    L = [0.]; [L.append(L[-1] + (b - a).length) for a, b in zip(o, o[1:])]; return o, L
def along(pl, s):
    import bisect
    o, L = pl; i = min(max(bisect.bisect(L, s) - 1, 0), len(o) - 2); j, h = max(0, i - 12), min(len(o) - 1, i + 12); d = o[h] - o[j]; return o[i].lerp(o[i + 1], min(1, max(0, (s - L[i]) / max(1e-6, L[i + 1] - L[i])))), math.atan2(d.y, d.x)
STEP = lambda z: .1 * min(1, max(0, (z - 12.44) / .1)) * (1 if z < 14 else 1) - .04 * min(1, max(0, (z - 14.0) / .2))   # the kerb, and the alley a little lower

# ── a shower: the same round, but it rains from its first second to frame 480 (RAIN=1). It starts and ends as the dry one, so the page can go from one to the other there ──
MORN = bool(os.environ.get('MORN'))   # seven o'clock: nobody queues, two shopkeepers sweep their pavement
RAIN = bool(os.environ.get('RAIN')); UMB = dict(out=('Right', (150, 60, 34)), late=('Left', (196, 176, 90)), him=('Left', (24, 28, 44)), her=('Right', (96, 120, 84))); OPEN = dict(out=(34, 492), late=(22, 500), him=(40, 486), her=(40, 505), case=(20, 470), queue0=(26, 494), queue2=(38, 508))
smooth_ = lambda x: (lambda q: q * q * (3 - 2 * q))(min(1, max(0, x)))
def wet(name, f): a, b = OPEN[name]; f = f % N; return smooth_((f - a) / 20) * smooth_((b - f) / 20)
def fold(objs, frames, name):
    '''up comes the arm, then the umbrella opens'''
    for o in objs:
        old = None
        for f in frames:
            w = wet(name, f); q = .1 + .9 * smooth_((w - .45) / .5); o.scale = (q, q, 1); o.keyframe_insert('scale', frame=f); h = w < .03
            if h != old: o['shut'] = 1; old = h
def drop(o, names):
    for l in o.animation_data.action.layers:
        for st in l.strips:
            for b in st.channelbags:
                for c in [c for c in b.fcurves if any(n in c.data_path for n in names)]: b.fcurves.remove(c)
def walker(name, clip, pts, start, look, hand=None, umb=None, dyes=None, pace=1., soft=.5):
    """pts in metres (x, z). start: the frame at which they set out; out of sight they are not there."""
    if not want(name): return
    rig, parts = dress(name, look, dyes); k = P.Walk(clip, 24); cu = P.curl(rig, 55); shoes = [o for o in parts if any(q in o.name for q in ('shoes', 'boots', 'flats'))]
    if hand: P.calm(k, hand[0], .6)
    if umb: P.calm(k, 'Right', .9)
    leg = rig.data.bones['LeftUpLeg'].length + rig.data.bones['LeftLeg'].length; stride = k.stride * leg * pace; v = stride / C
    items = new(hand[1], .008) if hand else []; um = new(lambda: brolly(umb)) if umb else []
    for it in items + um: it.parent = rig; it.rotation_mode = 'XYZ'
    side = (UMB[name][0] if name in UMB else 'Right') if RAIN and (name in UMB or name == 'case') else None; um2 = new(lambda: brolly(UMB[name][1])) if side and name in UMB else []; dry, up = [], []
    for it in um2: it.parent = rig; it.rotation_mode = 'XYZ'
    show([o for o in parts if o not in shoes], False); off, z, last = [], [], {}
    for i in range(25):
        k.onto(rig, i % 24, cu)
        if um: P.bend(rig, 'RightArm', -16); P.bend(rig, 'RightForeArm', -104)
        off.append(rig.location.copy()); rig.location = (0, 0, 0); bpy.context.view_layer.update(); z.append(-P.ground(shoes)); f = i * C / 24; key_bones(rig, f, last)
        for s_, it in ((hand[0] if hand else 'Left', items), ('Right', um)):
            h = rig.pose.bones[s_ + 'FingerBase'].tail
            for o in it: o.location = (h.x, h.y, h.z + (.045 if it is items else 0)); o.rotation_euler = (0, .12 * math.sin(2 * math.pi * i / 24), 0) if it is items else (math.radians(3), math.radians(-11 + 1.5 * math.sin(4 * math.pi * i / 24)), 0); o.keyframe_insert('location', frame=f); o.keyframe_insert('rotation_euler', frame=f)
        if side:   # the arm as it swings, and as it holds something up
            AR = [side + 'Arm', side + 'ForeArm']; take = lambda: ([rig.pose.bones[b].rotation_quaternion.copy() for b in AR], rig.pose.bones[side + 'FingerBase'].tail.copy()); dry.append(take())
            if um2: P.bend(rig, side + 'Arm', -16); P.bend(rig, side + 'ForeArm', -104)
            else: P.bend(rig, side + 'Arm', -128); P.bend(rig, side + 'ForeArm', -62)
            up.append(take())
    cyc(rig); [(cyc(o, ''), lin(o)) for o in items + um]; show(parts, True)
    zs = [sum(z[(i + d) % 24] * w for d, w in ((-1, .25), (0, .5), (1, .25))) for i in range(24)]; at_ = lambda a, u: a[int(u) % 24] * (1 - u % 1) + a[(int(u) + 1) % 24] * (u % 1)
    pl = path(pts, soft); T_ = pl[1][-1] / v; rig.rotation_mode = 'XYZ'; every = [*parts, *items, *um]; prev = None; assert T_ < N - 2, (name, 'too long', T_)
    for f in range(-1, N + 1):
        t = (f - start) % N; on = t < T_; g = min(t, T_) * v; p, a = along(pl, g); u = (f / C * 24) % 24; o = Matrix.Rotation(a, 3, 'Z') @ at_(off[:24], u)
        if prev is not None: a = prev + (a - prev + math.pi) % (2 * math.pi) - math.pi
        prev = a if on else None; rig.location = (p.x + o.x, p.y + o.y, at_(zs, u) + STEP(p.y)); rig.rotation_euler = (0, 0, a); rig.keyframe_insert('location', frame=f); rig.keyframe_insert('rotation_euler', frame=f)
    if side:
        drop(rig, [f'"{b}"' for b in AR]); prevq = {}; its = um2 or items
        if not um2: [drop(o, ('location', 'rotation_euler')) for o in its]
        for f in range(-1, N + 1):
            if (f - start) % N >= T_ + 2 and (f + 1 - start) % N >= 2: continue
            u = (f / C * 24) % 24; i, j, x = int(u) % 24, (int(u) + 1) % 24, u % 1; w = wet(name, f)
            for n_, b in enumerate(AR):
                a, e = (src[i][0][n_].slerp(src[j][0][n_] if src[i][0][n_].dot(src[j][0][n_]) > 0 else -src[j][0][n_], x) for src in (dry, up)); e = e if a.dot(e) > 0 else -e; q = a.slerp(e, w)
                if b in prevq and prevq[b].dot(q) < 0: q.negate()
                prevq[b] = q; pb = rig.pose.bones[b]; pb.rotation_quaternion = q; pb.keyframe_insert('rotation_quaternion', frame=f)
            # the hand goes round the elbow, not straight up: a little outwards halfway
            h0, h1 = (src[i][1].lerp(src[j][1], x) for src in (dry, up)); h = h0.lerp(h1, w); h.x += .16 * math.sin(math.pi * w)
            for o in its:
                if um2: o.location = h; o.rotation_euler = (math.radians(3), math.radians(-11 + 60 * (1 - w)), 0)
                else: o.location = (h.x, h.y - .06 * w, h.z + .045 + .05 * w); o.rotation_euler = (math.radians(97) * w, .12 * math.sin(2 * math.pi * u / 24) * (1 - w), 0)   # flat over his head
                o.keyframe_insert('location', frame=f); o.keyframe_insert('rotation_euler', frame=f)
        if um2: fold(um2, range(-1, N + 1), name)
        every += um2
    for o in every:
        w = [(f, not ((f - start) % N < T_) or bool(o.get('shut')) and wet(name, f) < .03) for f in range(-1, N + 1)]; old = None
        for f, h in w:
            if h != old: o.hide_render = h; o.keyframe_insert('hide_render', frame=f); old = h
    lin(rig); print('SOMEONE', name, 'walks', round(pl[1][-1], 1), 'm at', round(v * FPS, 2), 'm/s for', round(T_ / FPS, 1), 's', flush=True)

# what somebody does while standing: turns of a bone, in degrees, as a function of the time 0..1 in the round
osc = lambda b, d, n, ph=0., ax=(0, 1, 0): lambda u: (b, d * math.sin(2 * math.pi * (n * u + ph)), ax)
def bump(u, a, b, r=.018):
    s = lambda x: (lambda q: q * q * (3 - 2 * q))(min(1, max(0, x))); return s((u - a) / r) * s((b - u) / r)
ev = lambda b, d, when, ax=(0, 1, 0), r=.018: lambda u: (b, d * sum(bump(u, p, q, r) for p, q in when), ax)
busy = lambda b, d, n, when, ax=(0, 1, 0), ph=0.: lambda u: (b, d * math.sin(2 * math.pi * (n * u + ph)) * sum(bump(u, p, q, .01) for p, q in when), ax)
YAW, ROLL = (0, 0, 1), (1, 0, 0)
def idler(name, frame, x, y, z, turn, pose, moves, look, dyes=None, loose='Right', sway=(1.1, 3, 0.), prop_=None, step=3):
    """turn 0 looks away into the building, 180 out at the street. sway: degrees, times a round, phase."""
    if not want(name): return
    hold = {'queue0': ('Right', (30, 34, 52)), 'queue2': ('Left', (120, 34, 40))}.get(name) if RAIN else None
    if hold: a_, b_ = (OPEN[name][i] / N for i in (0, 1)); q_ = lambda u: wet(name, u * N); moves = [m for m in moves if not m(.4)[0].startswith(hold[0])] + [lambda u: (hold[0] + 'Arm', -14 * q_(u), (0, 1, 0)), lambda u: (hold[0] + 'ForeArm', -98 * q_(u), (0, 1, 0))]
    rig, parts = dress(name, look, dyes); k = still('16_33'); cu = P.curl(rig, 34); base = POSE[pose] if isinstance(pose, str) else pose
    k.onto(rig, 0, cu); [P.bend(rig, b, d, *a) for b, d, *a in base]; straight(rig, loose); PB = rig.pose.bones; rest = {b.name: b.rotation_quaternion.copy() for b in PB}
    loc_ = {b.name: ((b.parent.bone.matrix_local.to_quaternion().inverted() if b.parent else Quaternion()) @ b.bone.matrix_local.to_quaternion()) for b in PB}
    def turned(b): q = loc_[b.name] @ b.rotation_quaternion; return turned(b.parent) @ q if b.parent else q   # which way a bone points now, worked out here: asking Blender means refreshing the whole street
    def strike(u):
        for b in PB: b.rotation_quaternion = rest[b.name]
        for b, d, ax in [('Spine1', .7 * math.sin(2 * math.pi * 7 * u), (0, 1, 0)), *(m(u) for m in moves)]:
            if abs(d) > .02: w = turned(PB[b]); PB[b].rotation_quaternion = PB[b].rotation_quaternion @ (w.inverted() @ Quaternion(ax, math.radians(d)) @ w)
    bpy.context.view_layer.update(); g = P.ground(parts); loc = rig.location.copy(); e = empty('at-' + name, SW @ frame @ SW @ Matrix.Translation((x, z, y - g)) @ Matrix.Rotation(math.radians(90 + turn), 4, 'Z')); show(parts, False); last = {}
    hu = new(lambda: brolly(hold[1])) if hold else []; br = new(broom) if name.startswith('sweeper') else []
    for o in hu + br: o.parent = rig; o.rotation_mode = 'QUATERNION' if br else 'XYZ'
    for f in range(0, N + 1, step):
        strike((f % N) / N); key_bones(rig, f, last)
        if br:   # it goes through both hands, down to the ground
            bpy.context.view_layer.update(); p, q = (rig.pose.bones[k_ + 'FingerBase'].tail.copy() for k_ in ('Left', 'Right')); a_ = 2 * math.pi * ((11 if name[-1] == '0' else 13) * f / N); lo_ = Vector((p.x + .3 + .05 * math.cos(a_), (p.y + q.y) / 2 + .3 * math.sin(a_), g - rig.location.z)); d = ((p + q) / 2 - lo_).normalized(); t_ = 0
            for o in br: o.location = lo_ - d * t_; o.rotation_quaternion = d.to_track_quat('Z', 'Y'); o.keyframe_insert('location', frame=f); o.keyframe_insert('rotation_quaternion', frame=f)
        if hu:
            bpy.context.view_layer.update(); h = rig.pose.bones[hold[0] + 'FingerBase'].tail; w = wet(name, f)
            for o in hu: o.location = h; o.rotation_euler = (math.radians(4), math.radians(-6 + 50 * (1 - w)), 0); o.keyframe_insert('location', frame=f); o.keyframe_insert('rotation_euler', frame=f); o.hide_render = w < .03; o.keyframe_insert('hide_render', frame=f)
    if hu: fold(hu, range(0, N + 1), name)
    show(parts, True); rig.location = loc; rig.parent = e; rig.rotation_mode = 'XYZ'; its = new(prop_) if prop_ else []
    for o in its: o.parent = e; o.matrix_parent_inverse = e.matrix_world.inverted()
    for f in range(0, N + 1, 12): u = f / N; q = 2 * math.pi * (sway[1] * u + sway[2]); rig.rotation_euler = tuple(math.radians(sway[0] * w) for w in (math.sin(q), .5 * math.sin(q * 2 + 1), 0)); rig.keyframe_insert('rotation_euler', frame=f)
    print('SOMEONE', name, 'stands', flush=True)

def tell(fn):   # whose things these are, so walk.py can clear the way
    def go(name, *a, **k):
        old = set(S.objects); fn(name, *a, **k)
        for o in S.objects:
            if o not in old: o['who'] = name
    return go
idler = tell(idler)

FT = Fr((-6.6, 14), (1, 0)); LT = Fr((-6.6, 7.6), (0, 1)); LL = Fr((-9.9, 14), (1, 0)); RT = Fr((6.6, 14), (1, 0)); RF = Fr((6.6, 10.3), (0, -1))
asian = dict(skin='young_asian_male', **BL); she = dict(gender=0., skin='young_asian_female', **BL); SKIRT = ('toigo_long_full_skirt', 'toigo_fisherman_sweater', 'toigo_flats')

# ── passing ──
E_ = 9.3   # past the corners, out of sight from anywhere the camera leans
walker('case', '07_01', [(-E_, 11.8), (E_, 11.75)], 0, dict(height=.6, weight=.42, skin='middleage_asian_male', hair='short02', dye=(12, 10, 10), clothes=('toigo_male_suit_3', 'shoes04')), hand=('Right', case))
walker('red', '08_01', [(E_, 12.2), (-E_, 12.2)], 66, dict(she, height=.5, weight=.42, hair='bob01', clothes=('toigo_long_full_skirt', 'toigo_fisherman_sweater', 'culturalibre_heroine_boots_1')), hand=('Left', bag), umb=(120, 30, 40))
walker('out', '35_01', [(-3., 25.25), (.1, 25.25), (.38, 23.), (.4, 14.), (1.2, 11.9), (E_, 11.85)], 330, dict(asian, height=.55, weight=.45, hair='short04', clothes=('toigo_wool_pants', 'toigo_fisherman_sweater', 'shoes04')), dyes=D_(('sweater', (196, 186, 160), 7.)), soft=.7)
walker('black', '16_15', [(E_, 11.35), (-E_, 11.3)], 250, dict(height=.55, weight=.55, age=.7, skin='middleage_asian_male', hair='short04', dye=(26, 23, 22), clothes=('male_elegantsuit01', 'shoes04')), umb=(20, 21, 26))
walker('late', '07_12', [(-E_, 12.2), (-1.4, 12.2), (-.4, 14.2), (-.36, 23.), (-.5, 25.2), (-3., 25.2)], 390, dict(she, height=.48, weight=.4, hair='long01', clothes=('toigo_female_suit', 'toigo_flats')), hand=('Right', bag), soft=.7)
walker('blue', '08_04', [(-E_, 11.3), (E_, 11.3)], 470, dict(gender=0., height=.42, weight=.5, age=.75, skin='middleage_asian_female', hair='ponytail01', dye=(30, 26, 24), clothes=('toigo_wool_pants', 'toigo_fisherman_sweater', 'culturalibre_heroine_boots_1')), dyes=D_(('sweater', (178, 120, 62), 7.)), hand=('Left', carrier), umb=(40, 74, 110))
walker('him', '07_01', [(E_, 11.8), (1.6, 11.8), (.42, 13.9), (.32, 23.), (-.3, 25.35), (-3., 25.4)], 100, dict(height=.6, skin='middleage_asian_male', hair='short01', dye=(12, 10, 10), clothes=('toigo_male_suit_3', 'shoes04')), soft=.7)
walker('her', '07_12', [(E_ + .1, 12.25), (1.3, 12.25), (-.2, 14.2), (-.26, 23.), (-.8, 25.), (-3., 25.)], 103, dict(she, height=.45, hair='bob01', clothes=('toigo_female_suit', 'toigo_flats')), soft=.7)

# ── standing, each with something to do ──
flip = ((.02, .2), (.27, .41), (.55, .78), (.86, .97))
idler('customer', FT @ T(2.85), 1.02, .1, .55, -20, 'browse', [busy('RightForeArm', 13, 26, flip), busy('RightHand', 9, 26, flip, ph=.2), ev('LowerBack', -9, ((.42, .53),)), ev('Head', 9, ((.43, .52),)), ev('RightForeArm', -38, ((.42, .53),)), ev('Head', 16, ((.12, .2), (.62, .72)), YAW), osc('Neck1', 3, 5)], dict(asian, height=.55, hair='short02', clothes=('male_casualsuit05', 'shoes04')), D_(('suit', (92, 98, 84), 1.)))
idler('reader', FT, 2.2, .1, .8, 150, 'read', [osc('Head', 5, 6, .1, YAW), ev('RightForeArm', 24, ((.2, .235), (.52, .555), (.8, .835)), r=.012), ev('RightArm', 9, ((.2, .235), (.52, .555), (.8, .835)), (0, 0, 1), r=.012), ev('Head', -20, ((.6, .72),)), ev('Neck1', 24, ((.61, .71),), YAW)], dict(skin='old_asian_male', hair='short04', dye=(90, 88, 84), age=.85, clothes=('male_casualsuit03', 'shoes02')))
Q = FT @ T(7.6)
idler('queue0', Q, 2.22, .1, -.3, 62, 'pocket', [ev('Head', 34, ((.1, .24), (.5, .58)), YAW), ev('LeftForeArm', -62, ((.7, .8),)), ev('LeftArm', -22, ((.7, .8),)), ev('Head', 14, ((.71, .79),))], dict(asian, height=.6, hair='short03', clothes=('toigo_male_suit_3', 'shoes01')), D_(('suit', (54, 60, 78), 1.)), loose='Left', sway=(1.6, 2, .3))
idler('queue1', Q, 1.72, .1, -.42, 28, 'stand', [busy('RightForeArm', 16, 17, ((.08, .3), (.6, .74))), ev('RightForeArm', -66, ((.07, .31), (.59, .75))), ev('RightArm', -14, ((.07, .31), (.59, .75))), ev('Head', -30, ((.05, .33), (.57, .77)), YAW), busy('Head', 5, 14, ((.33, .57),))], dict(she, hair='long01', clothes=SKIRT), D_(('sweater', (98, 36, 42), 1.), ('skirt', (44, 42, 46), 1.)), sway=(1.4, 3, .1))
idler('queue2', Q, 1.22, .1, -.2, -24, 'pocket', [busy('Head', 6, 15, ((.1, .3), (.6, .74))), ev('Head', -26, ((.06, .32), (.58, .76)), YAW), ev('RightForeArm', -55, ((.38, .52),)), busy('RightForeArm', 13, 16, ((.38, .52),)), ev('Spine1', -5, ((.31, .35), (.76, .8)), r=.01)], dict(asian, height=.5, hair='short01', clothes=('male_casualsuit05', 'shoes02')), D_(('suit', (70, 58, 46), 1.)), sway=(1.8, 2, .6))
idler('queue3', Q, .78, .1, .12, 40, 'look', [ev('Head', 38, ((.3, .42), (.84, .92)), YAW), ev('Spine1', 12, ((.3, .42), (.84, .92)), YAW), ev('LeftForeArm', -70, ((.5, .64),)), ev('Head', 12, ((.51, .63),)), osc('Head', 4, 4)], dict(she, height=.45, hair='bob01', clothes=('toigo_fisherman_sweater', 'toigo_wool_pants', 'shoes01')), D_(('sweater', (52, 58, 70), 1.), ('pants', (40, 38, 38), 1.)), loose='Left', sway=(1.7, 3, .8))
idler('teacher', FT @ T(10.35), 1.15, .3, 1.0, 62, 'desk', [busy('RightForeArm', 9, 21, ((.02, .38), (.5, .9))), busy('RightArm', 6, 13, ((.02, .38), (.5, .9)), YAW), ev('LowerBack', -13, ((.39, .49), (.91, .99))), ev('Head', 20, ((.4, .48),), YAW)], dict(gender=0., age=.7, skin='middleage_asian_female', hair='ponytail01', dye=(20, 15, 13), clothes=SKIRT), D_(('sweater', (74, 80, 92), 1.), ('skirt', (48, 46, 52), 1.)))
idler('watchmaker', LT, 2.12, .1, .85, 62, 'work', [busy('RightForeArm', 7, 31, ((.0, .44), (.58, 1.))), ev('LowerBack', -12, ((.45, .57),)), ev('Head', -24, ((.46, .56),)), ev('Head', 26, ((.47, .55),), YAW)], dict(age=.8, skin='old_asian_male', hair='short04', dye=(80, 78, 74), clothes=('male_elegantsuit01', 'shoes04')))
idler('engineer', LL, 1.9, .1, 1.95, 15, 'work', [busy('RightForeArm', 12, 19, ((.05, .3), (.7, .95))), busy('LeftForeArm', 10, 23, ((.3, .7),), ph=.3), ev('RightArm', -34, ((.42, .6),)), osc('Head', 7, 12), osc('Spine1', 3, 12, .1)], dict(asian, hair='short03', clothes=('male_casualsuit04', 'shoes01')))
idler('seller', RT, 1.6, .1, 1.2, 60, 'work', [ev('Head', 30, ((.2, .4), (.7, .85)), YAW), busy('RightForeArm', 11, 14, ((.0, .2), (.42, .68))), ev('LowerBack', -11, ((.2, .4), (.7, .85)))], dict(skin='middleage_asian_male', hair='short02', dye=(14, 11, 10), clothes=('male_casualsuit01', 'shoes02')))
idler('buyer', RF, .42, .1, .85, 24, 'reach', [busy('RightForeArm', 14, 9, ((.05, .4), (.6, .9))), ev('RightArm', 46, ((.42, .58),)), ev('Head', 24, ((.1, .3), (.62, .8)), YAW), osc('Head', 4, 5)], dict(asian, hair='short03', clothes=('male_casualsuit05', 'shoes01')), D_(('suit', (84, 80, 74), 1.)))

if MORN:
    sweep = lambda n, ph: [osc('LowerBack', 15, n, ph, YAW), osc('RightArm', 9, n, ph + .05, ROLL), osc('LeftArm', 9, n, ph + .05, ROLL), osc('Spine1', 5, n, ph, YAW), ev('LowerBack', -13, ((.44, .54),), r=.02), ev('Head', -16, ((.45, .53),)), ev('Head', 26, ((.46, .52),), YAW)]
    SW_ = [('LowerBack', 15), ('Spine1', 6), ('Head', 12), ('RightArm', -30), ('RightForeArm', -62), ('RightForeArm', 24, YAW), ('LeftArm', -34), ('LeftForeArm', -14), ('LeftForeArm', -16, YAW)]
    idler('sweeper0', FT @ T(2.85), 1.36, .1, -.95, 150, SW_, sweep(11, 0.), dict(skin='old_asian_male', hair='short04', dye=(90, 88, 84), age=.85, clothes=('male_casualsuit03', 'shoes02')))
    idler('sweeper1', FT @ T(10.35), 1.2, .1, -.85, 200, SW_, sweep(13, .3), dict(gender=0., age=.7, skin='middleage_asian_female', hair='ponytail01', dye=(20, 15, 13), clothes=('toigo_female_suit', 'toigo_flats')))

# ── upstairs, between the bulb and the curtain ──
sip = ((.06, .15), (.3, .4), (.58, .66), (.84, .93))
idler('tea', FT @ T(2.85), 1.04, 3.84, .5, 90, [('LeftArm', -10), ('LeftForeArm', -38), ('RightArm', -20), ('RightForeArm', -62), ('Head', 2)], [ev('RightArm', -26, sip, r=.02), ev('RightForeArm', -48, sip, r=.02), ev('Head', -10, ((.09, .15), (.33, .4), (.61, .66), (.87, .93))), ev('Head', 38, ((.17, .27), (.7, .8)), YAW), osc('Spine1', 3, 4), osc('Neck1', 4, 3, .2)], dict(she, height=.5, weight=.42, hair='ponytail01', clothes=('toigo_wool_pants', 'toigo_fisherman_sweater', 'toigo_flats')), sway=(2.6, 3, .2))
def held():
    with at(FT @ T(7.6) @ T(1.93, 3.84 + 1.04, .52 - .16) @ Rt('Z', -68) @ T(0, -.32, 0)): guitar('a', (150, 84, 40), None, None)
idler('player', FT @ T(7.6), 1.9, 3.84, .52, 180, [('RightArm', -16), ('RightForeArm', -76), ('RightForeArm', 42, YAW), ('LeftArm', -26), ('LeftArm', -30, ROLL), ('LeftForeArm', -96), ('Neck1', 10), ('Head', 12), ('Head', 16, YAW)], [busy('RightForeArm', 15, 44, ((.0, .46), (.54, 1.))), busy('LeftForeArm', 6, 11, ((.0, .46), (.54, 1.))), osc('Head', 6, 22), osc('Spine1', 2.5, 11, .2), ev('Head', -24, ((.46, .54),)), osc('LowerBack', 3, 11, .2, ROLL)], dict(asian, height=.55, hair='short04', clothes=('male_casualsuit05', 'shoes01')), sway=(2.2, 6, 0), prop_=held)

# ── the girl on the bicycle: the wheels and pedals in sixteen drawings, shown in turn ──
if want('bike'):
    M_ = 16; V = math.pi * .66 / M_; START = 215; ride = empty('ride')
    rig, parts = dress('rider', dict(she, height=.5, weight=.45, hair='ponytail01', clothes=('toigo_wool_pants', 'toigo_fisherman_sweater', 'culturalibre_heroine_boots_1')), D_(('sweater', (70, 96, 150), 7.))); k = still('16_33'); k.onto(rig, 0, P.curl(rig, 70)); G_ = {n: empty(n) for n in ('fl', 'fr', 'hl', 'hr')}
    for s, n in (('Left', 'l'), ('Right', 'r')):
        for bone, t in ((s + 'Leg', 'f' + n), (s + 'ForeArm', 'h' + n)): i = rig.pose.bones[bone].constraints.new('IK'); i.target = G_[t]; i.chain_count = 2
    P.bend(rig, 'LowerBack', 10); P.bend(rig, 'Spine1', 6); P.bend(rig, 'Neck1', -8)
    for s in ('Left', 'Right'): P.bend(rig, s + 'UpLeg', -62); P.bend(rig, s + 'Leg', 70); P.bend(rig, s + 'Arm', -48); P.bend(rig, s + 'ForeArm', -22)
    hip = rig.matrix_world @ rig.pose.bones['Hips'].head; rig.location += Vector((.24, 0, 1.03)) - hip; rig.parent = ride; bikes = []
    leek, leekg = paint('leek', (190, 206, 150), .5, 0, .1), paint('leekg', (60, 112, 50), .5, 0, .1)
    for f in range(M_):
        ph = f / M_ * 2 * math.pi
        def make():
            bike((30, 74, 62), True, -ph, False)
            for q in (0, 1): t = -ph + q * math.pi; x, y, s = .44 + .165 * math.cos(t), .3 + .165 * math.sin(t), .09 if q else -.09; cyl(chrome, (.44, .3, s * .8), (x, y, s * .8), .009); box(rubber, x - .045, y - .012, s - .04, x + .045, y + .012, s + .04)
            for i in range(5): tube(leek, [(1.03 + i * .03, .76, -.04 + i * .02), (1.12 + i * .02, 1.05, -.06 + i * .03)], .013, 8); tube(leekg, [(1.12 + i * .02, 1.05, -.06 + i * .03), (1.17 + i * .03, 1.24, -.07 + i * .035)], [.013, .02], 8)
            box(ply, .95, .75, -.12, 1.16, .92, .1)
        g = new(make); bikes.append(g); [setattr(o, 'parent', ride) for o in g]
        for q, n in ((1, 'l'), (0, 'r')):
            t = -ph + q * math.pi; G_['f' + n].parent = G_['h' + n].parent = ride; G_['f' + n].location = (.44 + .165 * math.cos(t) - .1, .09 if q else -.09, .3 + .165 * math.sin(t) + .1); G_['h' + n].location = (.66, .25 if q else -.25, 1.06); G_['f' + n].keyframe_insert('location', frame=f)
            if f == 0: G_['f' + n].keyframe_insert('location', frame=M_)
    for n in ('fl', 'fr'): lin(G_[n]); cyc(G_[n], '')
    lx = bpy.data.lights.new('lamp', 'SPOT'); lx.energy = 60; lx.color = (1, .82, .55); lx.spot_size = 1.; lx.shadow_soft_size = .03; lo = bpy.data.objects.new('lamp', lx); S.collection.objects.link(lo); lo.parent = ride; lo.location = (1.2, 0, .72); lo.rotation_euler = (math.radians(68), 0, math.radians(-90))
    T_ = 2 * E_ / V; ride.rotation_euler = (0, 0, math.pi); w = lambda f: (f - START) % N < T_; print('SOMEONE bike', round(V * FPS, 2), 'm/s for', round(T_ / FPS, 1))
    for f in range(-1, N + 1): ride.location = (E_ - min((f - START) % N, T_) * V, 10.85, 0); ride.keyframe_insert('location', frame=f)
    lin(ride)
    for f in range(-1, N + 1):
        for i, g in enumerate([*bikes, [*parts, lo]]):
            h = not (w(f) and (i == M_ or f % M_ == i)); hp = not (w(f - 1) and (i == M_ or (f - 1) % M_ == i))
            if f == -1 or h != hp:
                for o in g: o.hide_render = h; o.keyframe_insert('hide_render', frame=f)

for o in S.objects:
    if o not in SET and o.type == 'MESH': o.pass_index = 1; o['play'] = 1
S.frame_set(0); bpy.ops.wm.save_as_mainfile(filepath=str(ROOT / 'work' / os.environ.get('OUT', 'play_test.blend' if ONLY else 'play.blend')), compress=False); lap('saved')
