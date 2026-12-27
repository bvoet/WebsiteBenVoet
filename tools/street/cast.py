"""Everybody who passes by, lit by the street they pass through and cut out. blender -b street.blend -P cast.py -- what index [frames] [spp]
what: walk 0-5 | bike 0 | crow 0 | train 0. Writes out/<what><i>-<f>.exr and out/<what><i>.json"""
import sys, json
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent))
import bpy
for o in [o for o in bpy.data.objects if o.type == 'LIGHT' or o.name == 'Cube']: bpy.data.objects.remove(o)  # Blender's own start-up lamp
SCENE = list(bpy.context.scene.objects)
from things import *
A = sys.argv[sys.argv.index('--') + 1:]; WHAT, IDX = A[0], int(A[1]); SPP = int(A[3]) if len(A) > 3 else 96; O = ROOT / 'work/out'
r = S.render; r.engine = 'CYCLES'; p_ = bpy.context.preferences.addons['cycles'].preferences; p_.compute_device_type = 'OPTIX'; p_.refresh_devices()
for d in p_.devices: d.use = d.type == 'OPTIX'
c = S.cycles; c.device = 'GPU'; c.samples = SPP; c.use_adaptive_sampling = True; c.adaptive_threshold = .02; c.use_denoising = True; c.denoiser = 'OPENIMAGEDENOISE'; c.denoising_use_gpu = True; c.max_bounces = 6; c.transparent_max_bounces = 16; c.sample_clamp_indirect = 6; c.caustics_reflective = False
r.use_persistent_data = True; r.use_simplify = True; c.texture_limit_render = '1024'; r.image_settings.media_type = 'IMAGE'; r.image_settings.file_format = 'OPEN_EXR'; r.image_settings.color_depth = '16'; r.image_settings.color_mode = 'RGBA'; r.film_transparent = True
if __import__('os').environ.get('CPU'): c.device = 'CPU'; c.denoising_use_gpu = False; r.threads_mode = 'FIXED'; r.threads = 5
def window(x, z, w, y0, y1, ppm, cx=None):
    """The camera of the street, moved sideways to be opposite x; the picture is w by y0..y1 metres at depth z."""
    cam = S.camera; cx = x if cx is None else cx; cam.location = (cx, 0, 2.1); cam.data.type = 'PERSP'; W_, H_ = round(w * ppm), round((y1 - y0) * ppm); r.resolution_x, r.resolution_y, r.resolution_percentage = W_, H_, 100; r.use_border = False
    big = max(W_, H_); cam.data.sensor_fit = 'AUTO'; cam.data.sensor_width = 36; cam.data.lens = 36 * z / (big / ppm); cam.data.shift_x = (x - cx) * ppm / big; cam.data.shift_y = ((y0 + y1) / 2 - 2.1) * ppm / big; return W_, H_
def hide():
    for o in SCENE:
        if o.type == 'MESH': o.visible_camera = False
def dim(k=.16, sky=.55):
    for m in bpy.data.materials:
        if m.name.startswith('near') or m.name.startswith('lampc2'):
            for n in m.node_tree.nodes:
                if n.name.startswith('GAIN'): n.outputs[0].default_value = k
    S.world.node_tree.nodes['Background'].inputs[1].default_value *= sky
def rim(x, y, z, to, e=130, col=(1, .8, .56), size=(2.2, .3)):
    li = bpy.data.lights.new('rim', 'AREA'); li.energy = e; li.color = col; li.shape = 'RECTANGLE'; li.size, li.size_y = size; lo = bpy.data.objects.new('rim', li); S.collection.objects.link(lo); lo.location = (x, z, y); lo.rotation_euler = (Vector((to[0], to[2], to[1])) - lo.location).to_track_quat('-Z', 'Y').to_euler(); lo.visible_camera = False
def new(fn, bevel=.004):
    old = set(S.objects); fn(); flush(bevel); return [o for o in S.objects if o not in old]
from props import *

if WHAT == 'walk':
    import person as P
    from folk import dye
    CAST = [
        dict(clip='07_01', look=dict(height=.6, weight=.42, skin='middleage_asian_male', hair='short02', dye=(12, 10, 10), clothes=('toigo_male_suit_3', 'shoes04')), hand=('Right', case)),
        dict(clip='08_01', look=dict(gender=0., height=.5, weight=.42, skin='young_asian_female', hair='bob01', dye=(15, 11, 10), clothes=('toigo_long_full_skirt', 'toigo_fisherman_sweater', 'culturalibre_heroine_boots_1')), umb=(120, 30, 40), hand=('Left', bag)),
        dict(clip='35_01', look=dict(height=.55, weight=.45, skin='young_asian_male', hair='short04', dye=(14, 11, 10), clothes=('toigo_wool_pants', 'toigo_fisherman_sweater', 'shoes04')), knit=(196, 186, 160)),
        dict(clip='16_15', look=dict(height=.55, weight=.55, age=.7, skin='middleage_asian_male', hair='short04', dye=(26, 23, 22), clothes=('male_elegantsuit01', 'shoes04')), umb=(20, 21, 26)),
        dict(clip='07_12', look=dict(gender=0., height=.48, weight=.4, skin='young_asian_female', hair='long01', dye=(16, 12, 11), clothes=('toigo_female_suit', 'toigo_flats')), hand=('Right', bag)),
        dict(clip='08_04', look=dict(gender=0., height=.42, weight=.5, age=.75, skin='middleage_asian_female', hair='ponytail01', dye=(30, 26, 24), clothes=('toigo_wool_pants', 'toigo_fisherman_sweater', 'culturalibre_heroine_boots_1')), knit=(178, 120, 62), umb=(40, 74, 110), hand=('Left', carrier))]
    q = CAST[IDX]; b, rig, parts = P.human(f'w{IDX}', **q['look']); k = P.Walk(q['clip'], 24); cu = P.curl(rig, 55); hold = q.get('hand')
    if hold: P.calm(k, hold[0], .6)
    if q.get('umb'): P.calm(k, 'Right', .9)
    leg = rig.data.bones['LeftUpLeg'].length + rig.data.bones['LeftLeg'].length; stride = k.stride * leg
    for o in parts:
        if 'sweater' in o.name and q.get('knit'): dye(o, q['knit'], 7.)
    for o in parts:
        if 'short0' in o.name: P.ruffle(o)
    X, Zw = -2.35, 11.75; items = new(hold[1], .008) if hold else []; um = new(lambda: brolly(q['umb'])) if q.get('umb') else []
    coat = None
    if q.get('coat'): coat = P.Coat(rig, next(o for o in parts if 'suit' in o.name))
    def pose(f):
        k.onto(rig, f % 24, cu)
        if um: P.bend(rig, 'RightArm', -16); P.bend(rig, 'RightForeArm', -104)
    z = []; off = []; shapes = []
    for f in range(24): pose(f); off.append(rig.location.copy()); rig.location = (0, 0, 0); bpy.context.view_layer.update(); z.append(-P.ground([o for o in parts if 'shoes' in o.name or 'boots' in o.name or 'flats' in o.name]))
    zs = [sum(z[(f + d) % 24] * w for d, w in ((-1, .25), (0, .5), (1, .25))) for f in range(24)]; pace = stride / 24; feet = []
    for f in range(-1, 25):
        pose(f); base = Vector((X + off[f % 24].x, Zw + off[f % 24].y, zs[f % 24])); rig.location = base; bpy.context.view_layer.update()
        for pb in rig.pose.bones: pb.keyframe_insert('rotation_quaternion', frame=f)
        rig.keyframe_insert('location', frame=f)
        for s_, it in ((hold[0] if hold else 'Left', items), ('Right', um)):
            if not it: continue
            h = rig.matrix_world @ rig.pose.bones[s_ + 'FingerBase'].tail
            for o in it: o.rotation_mode = 'XYZ'; o.location = (h.x, h.y, h.z + (.045 if it is items else 0)); o.rotation_euler = ((0, .12 * math.sin(2 * math.pi * f / 24), 0) if it is items else (math.radians(3), math.radians(-11 + 1.5 * math.sin(4 * math.pi * f / 24)), 0)); o.keyframe_insert('location', frame=f); o.keyframe_insert('rotation_euler', frame=f)
        if 0 <= f < 24: feet.append([round((rig.matrix_world @ rig.pose.bones[n].head).x - X, 3) for n in ('LeftToeBase', 'RightToeBase')])
    co = None
    if coat:
        for f in range(24): S.frame_set(f); shapes.append(coat.shape())
        coat.loop(shapes); wool = paint('wool', q['coat'], .9, 0, .15, .0006, 300., False); wool.node_tree.nodes['Principled BSDF'].inputs['Sheen Weight'].default_value = .25; me = bpy.data.meshes.new('coat'); coat.mesh(0, me); me.materials.append(wool); co = bpy.data.objects.new('coat', me); S.collection.objects.link(co); so = co.modifiers.new('s', 'SOLIDIFY'); so.thickness = .005; co.modifiers.new('u', 'SUBSURF').render_levels = 1
    hide(); dim(); rim(X - .3, 2.95, Zw + 1.5, (X, 1.45, Zw)); r.use_motion_blur = True; r.motion_blur_shutter = .42
    ppm = 170; w_, y0, y1 = 1.24, -.08, 2.36; dx = .1 if um else .04; size = window(X + dx, Zw, w_, y0, y1, ppm)
    (O / f'walk{IDX}.json').write_text(json.dumps(dict(stride=round(stride, 4), w=w_, y0=y0, y1=y1, dx=dx, size=size, feet=feet)))
    movers = [rig, *items, *um]; base = {}
    for f in range(-1, 25): S.frame_set(f); base[f] = [(o, o.location.copy()) for o in movers]
    fr = [int(v) for v in A[2].split(',')] if len(A) > 2 and A[2] != '-' else range(24)
    for f in fr:
        for d in (-1, 0, 1):
            for o, l in base[f + d]: o.location = l + Vector((pace * d, 0, 0)); o.keyframe_insert('location', frame=f + d)
            if co: co.location = base[f + d][0][1] + Vector((pace * d, 0, -base[f + d][0][1].z)); co.keyframe_insert('location', frame=f + d)
        if co: coat.mesh(f, me)
        S.frame_set(f); t = time.time(); r.filepath = str(O / f'walk{IDX}-{f:02}.exr'); bpy.ops.render.render(write_still=True); print('SHOT', f, round(time.time() - t, 1), flush=True)
        for d in (-1, 0, 1):
            for o, l in base[f + d]: o.location = l; o.keyframe_insert('location', frame=f + d)

if WHAT == 'bike':
    import person as P
    b, rig, parts = P.human('rider', gender=0., height=.5, weight=.45, skin='young_asian_female', hair='ponytail01', dye=(15, 11, 10), clothes=('toigo_wool_pants', 'toigo_fisherman_sweater', 'culturalibre_heroine_boots_1')); from folk import dye; [dye(o, (70, 96, 150), 7.) for o in parts if 'sweater' in o.name]; k = P.Walk('16_33', 24, still=True); k.onto(rig, 0, P.curl(rig, 70)); X, Zw = -2.35, 9.4
    def em(n): o = bpy.data.objects.new(n, None); S.collection.objects.link(o); return o
    E_ = {n: em(n) for n in ('fl', 'fr', 'hl', 'hr', 'kl', 'kr', 'el', 'er')}; B_ = rig.data.bones
    for s, n in (('Left', 'l'), ('Right', 'r')):
        for bone, t, pole in ((s + 'Leg', 'f' + n, 'k' + n), (s + 'ForeArm', 'h' + n, 'e' + n)):
            i = rig.pose.bones[bone].constraints.new('IK'); i.target = E_[t]; i.chain_count = 2
    # sitting: the hips over the saddle, leaning a little into the bars
    P.bend(rig, 'LowerBack', 10); P.bend(rig, 'Spine1', 6); P.bend(rig, 'Neck1', -8)
    for s in ('Left', 'Right'): P.bend(rig, s + 'UpLeg', -62); P.bend(rig, s + 'Leg', 70); P.bend(rig, s + 'Arm', -48); P.bend(rig, s + 'ForeArm', -22)
    hip = (rig.matrix_world @ rig.pose.bones['Hips'].head); rig.location += Vector((X + .24, Zw, 1.03)) - hip; hide(); dim(.3, .7); rim(X - .5, 3., Zw + 1.6, (X, 1.3, Zw), 170)
    size = window(X + .5, Zw, 2.12, -.02, 2.0, 200); (O / 'bike0.json').write_text(json.dumps(dict(w=2.12, y0=-.02, y1=2., size=size))); prev_ = []
    r.use_motion_blur = False
    for f in ([int(v) for v in A[2].split(',')] if len(A) > 2 and A[2] != '-' else range(12)):
        for o in prev_: bpy.data.objects.remove(o)
        ph = f / 12 * 2 * math.pi
        def make():
            with at(T(X, 0, Zw)): bike((30, 74, 62), True, -ph, False)
            for q in (0, 1): t = -ph + q * math.pi; x, y, s = X + .44 + .165 * math.cos(t), .3 + .165 * math.sin(t), .09 if q else -.09; cyl(chrome, (X + .44, .3, Zw + s * .8), (x, y, Zw + s * .8), .009); box(rubber, x - .045, y - .012, Zw + s - .04, x + .045, y + .012, Zw + s + .04)
            with at(T(X, 0, Zw)):
                for i in range(5): tube(paint('leek', (190, 206, 150), .5, 0, .1), [(1.03 + i * .03, .76, -.04 + i * .02), (1.12 + i * .02, 1.05, -.06 + i * .03)], .013, 8); tube(paint('leekg', (60, 112, 50), .5, 0, .1), [(1.12 + i * .02, 1.05, -.06 + i * .03), (1.17 + i * .03, 1.24, -.07 + i * .035)], [.013, .02], 8)
                box(ply, .95, .75, -.12, 1.16, .92, .1)
        prev_ = new(make)
        for q, n in ((1, 'l'), (0, 'r')): t = -ph + q * math.pi; E_['f' + n].location = (X + .44 + .165 * math.cos(t) - .1, Zw + (.09 if q else -.09), .3 + .165 * math.sin(t) + .1); E_['h' + n].location = (X + .66, Zw + (.25 if q else -.25), 1.06)
        bpy.context.view_layer.update(); r.filepath = str(O / f'bike0-{f:02}.exr'); t = time.time(); bpy.ops.render.render(write_still=True); print('SHOT', f, round(time.time() - t, 1), flush=True)

def loft(m, q, n=20):  # (x, y, z, radius) run through by a smooth curve
    q = [q[0], *q, q[-1]]; p, r = [], []
    for i in range(1, len(q) - 2):
        for k in range(5): t = k / 5; w = [.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3) for a, b, c, d in zip(q[i - 1], q[i], q[i + 1], q[i + 2])]; p.append(tuple(w[:3])); r.append(max(.0015, w[3]))
    p.append(q[-1][:3]); r.append(q[-1][3]); tube(m, p, r, n)
if WHAT == 'crow':  # jungle crow: 55 cm, heavy bill, steep forehead. Four ways of sitting (side on, head turned, calling, facing you), eight beats of the wing
    hide(); dim(.5, 1.2); fe = M('feather'); fe.set(Base_Color=srgb(17, 17, 23), Roughness=.38, Normal=fe.bump(fe.noise(1., 5, .7, (90, 260, 260)), .0012)); FLAT.add(fe.m); fe = fe.m; X, Y, Zw = 0., 6., 11.6
    def head(caw=0):  # from the neck, at the origin, looking along x
        loft(fe, [(-.03, -.045, 0, .05), (-.008, -.012, 0, .044), (.012, .02, 0, .0405), (.034, .031, 0, .037), (.056, .029, 0, .03), (.07, .022, 0, .02)]); loft(blackg, [(.05, .026, 0, .0165), (.08, .026, 0, .0145), (.112, .019, 0, .01), (.135, .006, 0, .003)], 12)
        with at(T(.055, .016, 0) @ Rt('Z', -22 * caw)): loft(blackg, [(0, 0, 0, .011), (.035, .001, 0, .008), (.068, .0, 0, .002)], 10)
        for s in (-1, 1): cyl(chrome, (.05, .034, s * .027), (.05, .034, s * .0285), .0035, 8)
    def bird(f):
        if f < 4:
            with at(T(X, Y - .055, Zw) @ Rt('Y', (0, 0, 0, 78)[f]) @ T(0, .055, 0) @ Rt('Z', (0, 4, -24, 0)[f])):
                loft(fe, [(-.115, -.06, 0, .014), (-.085, -.034, 0, .036), (-.045, .0, 0, .056), (-.008, .04, 0, .0655), (.022, .082, 0, .0635), (.043, .12, 0, .054), (.056, .152, 0, .045)])
                with at(T(.066, .176, 0) @ Rt('Z', (-3, -6, 34, -4)[f]) @ Rt('Y', (0, 58, 0, -30)[f])): head(f == 2)
                for s in (-1, 1): loft(fe, [(.046, .118, s * .034, .014), (.022, .088, s * .046, .033), (-.02, .04, s * .045, .035), (-.068, -.018, s * .034, .026), (-.115, -.075, s * .02, .014), (-.158, -.124, s * .008, .003)], 12)
                for i in range(5): u = i / 4 - .5; put(fe, [(-.09, -.035, u * .03 - .012), (-.09, -.035, u * .03 + .012), (-.2, -.15 - .003 * i, u * .044 + .014), (-.212, -.163, u * .044), (-.2, -.15 - .003 * i, u * .044 - .014)], [(0, 1, 2, 3, 4)])
                for s in (-.021, .021): loft(fe, [(-.004, -.004, s, .022), (-.002, -.028, s, .012), (0, -.036, s, .005)], 8); tube(blackg, [(0, -.034, s), (.004, -.056, s), (.02, -.058, s), (.026, -.066, s)], .0042, 6)
            return
        b_ = (f - 4) / 8 * 2 * math.pi; up, hand = .16 + .74 * math.cos(b_), .1 + .8 * math.cos(b_ - .95); reach = .86 + .14 * math.sin(b_)   # the hand follows the arm; on the way up the wing is drawn in
        with at(T(X, Y - .02 * math.cos(b_), Zw) @ Rt('Y', -24) @ Rt('Z', 5)):
            loft(fe, [(-.155, .0, 0, .014), (-.12, -.002, 0, .034), (-.06, -.008, 0, .054), (.0, -.008, 0, .06), (.055, .002, 0, .053), (.1, .018, 0, .044)])
            with at(T(.115, .02, 0) @ Rt('Z', -8)): head()
            for i in range(7): u = i / 6 - .5; d = Vector((-1, -.02, u * .5)).normalized(); w_ = Vector((0, 0, .015)); a = Vector((-.13, 0, u * .03)); e = a + d * (.17 - .05 * abs(u)); put(fe, [tuple(a - w_ * .7), tuple(a + w_ * .7), tuple(e - d * .02 + w_), tuple(e), tuple(e - d * .02 - w_)], [(0, 1, 2, 3, 4)])
            for s in (-1, 1):
                A_ = lambda t: Vector((0, math.sin(t), s * math.cos(t))); P0 = Vector((.05, .022, s * .035)); P1 = P0 + A_(up) * .135 * reach + Vector((.03, 0, 0)); P2 = P1 + A_((up + hand) / 2) * .14 * reach + Vector((.02, 0, 0))
                loft(fe, [(*P0, .02), (*P1, .015), (*P2, .009)], 8); n = 12; v = []   # the arm: one unbroken surface, its back edge scalloped by the feather tips
                for i in range(n + 1): u = i / n; a = P0.lerp(P1, u * 2) if u < .5 else P1.lerp(P2, u * 2 - 1); v += [tuple(a), tuple(a + Vector((-.095, -.004, 0))), tuple(a + Vector((-.205 - .007 * (i % 2) + .012 * u, -.018, 0)))]
                put(fe, v, [(3 * i + j, 3 * i + j + 1, 3 * i + j + 4, 3 * i + j + 3) for i in range(n) for j in range(2)])
                out = A_(hand)
                for i in range(9):   # the hand: nine long feathers, spread like fingers
                    q = i / 8; ang = 1.42 * (1 - q) ** 1.1 - .1; d = (out * math.cos(ang) + Vector((-1, 0, 0)) * math.sin(ang)).normalized(); d = (d + Vector((0, .1 * q * -math.sin(b_), 0))).normalized(); L_ = (.205 + .145 * math.sin(math.pi * min(1, q * .72 + .14))) * (.92 + .08 * reach); c_ = d.cross(Vector((0, 1, 0)).cross(d)).normalized(); w_ = c_.cross(d).normalized() * .03; a = P2 + Vector((-.012 * (1 - q), 0, 0)); put(fe, [tuple(a - w_ * .7), tuple(a + d * L_ * .55 - w_ * 1.15), tuple(a + d * L_ * .92 - w_ * .55), tuple(a + d * L_), tuple(a + d * L_ * .92 + w_ * .55), tuple(a + d * L_ * .55 + w_ * 1.15), tuple(a + w_ * .7)], [(0, 1, 2, 3, 4, 5, 6)])
    size = window(X, Zw, 1.28, Y - .64, Y + .64, 200); (O / 'crow0.json').write_text(json.dumps(dict(w=1.28, size=size))); prev_ = []
    for f in range(12):
        for o in prev_: bpy.data.objects.remove(o)
        prev_ = new(lambda: bird(f), .0006); r.filepath = str(O / f'crow0-{f:02}.exr'); bpy.ops.render.render(write_still=True); print('SHOT', f, flush=True)

if WHAT == 'cat':  # a calico on top of the record shop's sign. 0-11 walks, 12-15 sits down, 16-21 sits and its tail swings, 22-24 turns to you, 25 blinks, 26-31 washes, 32-39 runs, 40 startled
    hide(); dim(.5, 1.2); K = 1.28; X, Y, Zw = -2.4, 3.655, 13.84
    def fur(n, rgb): m = M(n); m.set(Base_Color=srgb(*rgb), Roughness=.85, Sheen_Weight=.5); return m.m
    W0, G0, B0, PK = fur('furw', (226, 218, 204)), fur('furg', (196, 110, 46)), fur('furb', (26, 23, 24)), fur('furp', (196, 128, 120)); eye = M('cateye'); eye.set(Base_Color=srgb(190, 170, 60), Roughness=.08, Emission_Color=srgb(200, 190, 80), Emission_Strength=.5); eye = eye.m
    loft_ = loft
    def loft(m, q, n=20, fat=1.): loft_(m, [(a, b, z_, r_ * fat) for a, b, z_, r_ in q], n)
    mix = lambda a, b, t: tuple(p + (q - p) * t for p, q in zip(a, b)); wave = lambda t: math.sin(2 * math.pi * t)
    def knee(a, b, l1, l2, way):   # two bones between a and b, the joint to one side
        dx, dy = b[0] - a[0], b[1] - a[1]; d = min(math.hypot(dx, dy), (l1 + l2) * .999) or 1e-4; u = (l1 * l1 - l2 * l2 + d * d) / (2 * d); h = math.sqrt(max(0, l1 * l1 - u * u)) * way; e = math.hypot(dx, dy) or 1e-4; return (a[0] + dx / e * u - dy / e * h, a[1] + dy / e * u + dx / e * h)
    def cat(p):
        P_, C_ = p['hip'], p['chest']; mid = mix(P_, C_, .5); arch = p.get('arch', 0)
        loft(W0, [(P_[0] - .045, P_[1] + .0, 0, .03), (P_[0] - .01, P_[1], 0, .058), (mid[0], mid[1] - .006 + arch, 0, .062), (C_[0], C_[1] - .004, 0, .06), (C_[0] + .045, C_[1] + .012, 0, .048)], 24, 1.2)
        loft(G0, [(P_[0] - .04, P_[1] + .012, -.004, .028), (P_[0] - .005, P_[1] + .013, -.006, .05), (mid[0] - .03, mid[1] + .012 + arch, -.006, .05), (mid[0] - .0, mid[1] + .022 + arch, -.004, .036)], 24, 1.2); loft(B0, [(mid[0] + .02, mid[1] + .026 + arch, -.003, .032), (C_[0] - .02, C_[1] + .015, -.007, .048), (C_[0] + .025, C_[1] + .022, -.004, .034)], 24, 1.2)
        for i, s in enumerate((-1, 1)):
            f = p['front'][i]; a = (C_[0] + .012, C_[1] - .02); fy = f[1] + .012; e = knee(a, (f[0] - .008, fy + .02), .095, .1, -1 if f[0] > a[0] - .2 else 1); loft(W0, [(a[0], a[1] + .01, s * .03, .034), (*e, s * .036, .0185), (f[0] - .008, fy + .02, s * .034, .0135), (f[0] + .016, fy, s * .034, .0145), (f[0] + .028, fy - .001, s * .034, .009)], 14, 1.22)
            f = p['back'][i]; a = (P_[0] + .0, P_[1] - .005); fl = p.get('flat', 0); ho = (f[0] - .045 - .02 * fl, f[1] + .07 * (1 - fl) + .016); k = knee(a, ho, .1, .1, 1); m = G0 if s < 0 else W0
            loft(m, [(a[0] - .005, a[1] + .01, s * .024, .045), (mix(a, k, .55)[0], mix(a, k, .55)[1], s * .042, .042 + .012 * fl), (*k, s * .044, .026 + .01 * fl), (*ho, s * .038, .0135)], 16, 1.2); loft(W0, [(*ho, s * .038, .0135), (f[0] - .004, f[1] + .013, s * .038, .0135), (f[0] + .026, f[1] + .011, s * .038, .01)], 14, 1.2)
        loft(B0, [(*q, r_) for q, r_ in zip(p['tail'], (.02, .02, .021, .021, .019, .006))], 16, 1.15)
        h = p['head']; nb = (C_[0] + .02, C_[1] + .02); loft(W0, [(C_[0] - .035, C_[1] - .05, 0, .02), (C_[0] - .012, C_[1] - .012, 0, .044), (*mix(nb, h, .25), 0, .046), (*mix(nb, h, .62), 0, .04), (h[0] - .008, h[1] - .006, 0, .036)], 18, 1.32)
        with at(T(h[0], h[1], 0) @ Rt('Y', p.get('yaw', 0)) @ Rt('Z', p.get('pitch', 0)) @ Matrix.Scale(1.22, 4)):
            loft(W0, [(-.036, .004, 0, .022), (-.018, .008, 0, .04), (.006, .006, 0, .043), (.026, .0, 0, .034), (.042, -.009, 0, .0205), (.052, -.012, 0, .009)]); loft(G0, [(-.03, .014, -.014, .02), (-.01, .02, -.017, .029), (.014, .017, -.017, .022)], 14); loft(B0, [(-.03, .014, .014, .02), (-.01, .02, .017, .029), (.012, .018, .017, .02)], 14); cyl(PK, (.056, -.007, -.004), (.056, -.007, .004), .0045, 8)
            for s in (-1, 1):
                m = G0 if s < 0 else B0; b0 = Vector((-.006, .032, s * .024)); tip = Vector((-.004 + p.get('ear', 0) * -.02, .077 - abs(p.get('ear', 0)) * .02, s * .034)); put(m, [tuple(b0 + Vector(q)) for q in ((.018, -.002, -s * .019), (.006, -.012, s * .021), (-.02, -.002, 0))] + [tuple(tip)], [(0, 1, 3), (1, 2, 3), (2, 0, 3), (0, 2, 1)]); put(PK, [tuple(b0 + Vector(q)) for q in ((.0125, .003, -s * .009), (.007, .0, s * .012))] + [tuple(tip * .8 + b0 * .2 + Vector((.004, 0, 0)))], [(0, 1, 2)])
                e = Vector((.0415, .0125, s * .0185))
                if p.get('shut'): tube(B0, [tuple(e + Vector((.004, 0, -.007))), tuple(e + Vector((.006, -.002, 0))), tuple(e + Vector((.004, 0, .007)))], .0014, 6)
                else: cyl(eye, tuple(e - Vector((.014, 0, 0))), tuple(e + Vector((.0035, 0, s * .001))), .0085, 16); box(blackg, e.x + .003, e.y - .006, e.z - .0016, e.x + .0042, e.y + .006, e.z + .0016)
    up_ = lambda sw=0.: [(-.185, .21, 0), (-.225, .235, 0), (-.262, .27, .006), (-.285, .315, .012 + sw * .5), (-.292, .36, .012 + sw), (-.275, .395, .01 + sw)]
    hang = lambda a: [(-.125, .045, -.02), (-.165, .022, -.05), (-.178, -.02, -.078), (-.178 + .02 * a, -.075, -.082), (-.178 + .055 * a, -.125, -.082), (-.17 + .1 * a, -.165, -.082)]
    def step_(t, st, duty, lift): t %= 1; return ((.5 - t / duty) * st, 0) if t < duty else ((-.5 + (t - duty) / (1 - duty)) * st, lift * math.sin(math.pi * (t - duty) / (1 - duty)))
    def walk(t):
        q = lambda x, ph, l: (lambda s: (x + s[0], s[1]))(step_(t + ph, .2, .64, l)); return dict(hip=(-.13, .213 + .004 * wave(2 * t)), chest=(.11, .215 + .004 * wave(2 * t + .3)), head=(.205, .272 + .005 * wave(2 * t + .1)), pitch=-6, front=[q(.115, .25, .035), q(.115, .75, .035)], back=[q(-.12, 0, .028), q(-.12, .5, .028)], tail=up_(.025 * wave(t)))
    SIT = dict(hip=(-.085, .07), chest=(.032, .19), head=(.062, .292), pitch=-4, front=[(.075, 0), (.065, 0)], back=[(.03, 0), (.025, 0)], tail=hang(0), flat=1.)
    def sit(a=0., **k): return dict(SIT, tail=hang(a), **k)
    def run(t):
        q = lambda x, ph: (lambda s: (x + s[0], s[1]))(step_(t + ph, .34, .4, .075)); g = wave(t + .1); return dict(hip=(-.13 + .035 * g, .195 + .018 * wave(t + .2)), chest=(.115 - .03 * g, .2 - .02 * wave(t + .2)), arch=.022 * max(0, g), head=(.22 - .03 * g, .24 - .015 * wave(t + .2)), pitch=-2, ear=.6, front=[q(.13, .5), q(.13, .62)], back=[q(-.13, 0), q(-.13, .1)], tail=[(-.18 + .035 * g, .205, 0), (-.23, .215 + .01 * g, 0), (-.28, .225, 0), (-.33, .23 - .015 * g, 0), (-.375, .235 - .02 * g, 0), (-.415, .245 - .02 * g, 0)])
    def between(a, b, t):
        o = {}
        for k in set(a) | set(b):
            u, v = a.get(k, 0), b.get(k, 0); o[k] = [mix(i, j, t) for i, j in zip(u, v)] if isinstance(u or v, list) else mix(u, v, t) if isinstance(u or v, tuple) else u + (v - u) * t
        return o
    STAND = dict(walk(.12), front=[(.12, 0), (.1, 0)], back=[(-.12, 0), (-.135, 0)]); L_ = [walk(i / 12) for i in range(12)] + [between(STAND, SIT, t) for t in (.15, .42, .7, .92)] + [sit(wave(i / 6)) for i in range(6)] + [sit(0, yaw=26), sit(0, yaw=58), sit(0, yaw=82), sit(0, yaw=82, shut=1)]
    L_ += [sit(.1, yaw=38, **{}) | dict(pitch=-30 - 9 * wave(i / 6), head=(.075, .278 - .006 * wave(i / 6)), front=[(.112 + .006 * wave(i / 6), .222 + .02 * wave(i / 6)), (.065, 0)], shut=1) for i in range(6)] + [run(i / 8) for i in range(8)] + [dict(STAND, hip=(-.12, .19), chest=(.1, .175), arch=.03, head=(.185, .215), yaw=60, ear=.8, tail=up_(0))]
    size = window(X, Zw, 1.1, Y - .34, Y + .76, 240); prev_ = []; pick = [int(v) for v in A[4].split(',')] if len(A) > 4 else range(len(L_))
    rim(X + .4, Y + 1.3, Zw + .5, (X, Y + .2, Zw), 26, (.62, .72, 1), (.8, .8)); rim(X - .2, Y - .3, Zw - 1.1, (X, Y + .2, Zw), 9, (1, .78, .56), (1.4, .3))
    def there(i):
        with at(T(X, Y, Zw) @ Matrix.Scale(K, 4)): cat(L_[i])
    import bmesh, numpy as np
    from mathutils.kdtree import KDTree
    from mathutils import noise
    COL = {'furw': (226, 216, 200), 'furg': (178, 92, 36), 'furb': (24, 21, 22)}; coat = M('coat'); vc = coat.n('Attribute', attribute_name='col'); coat.set(Base_Color=vc.outputs[0], Roughness=.7, Sheen_Weight=.25, Specular_IOR_Level=.25); coat = coat.m
    def pelt(objs, f):
        """The parts melted into one body, its patches running into each other, and hairs all over it that lie backwards."""
        bm = bmesh.new(); kc = []; keep = []
        for o in objs:
            nm = o.data.materials[0].name if o.data.materials else ''; c = next((v for k, v in COL.items() if nm.startswith(k)), None)
            if not c: keep.append(o); continue
            o.modifiers.clear(); q = [o.matrix_world @ v.co for v in o.data.vertices]; kc += [(v, c) for v in q]; t = o.data.copy(); t.transform(o.matrix_world); bm.from_mesh(t); bpy.data.objects.remove(o)
        me = bpy.data.meshes.new('cat'); bm.to_mesh(me); bm.free(); o = bpy.data.objects.new('cat', me); S.collection.objects.link(o); m1 = o.modifiers.new('r', 'REMESH'); m1.mode = 'VOXEL'; m1.voxel_size = .0055; m2 = o.modifiers.new('s', 'SMOOTH'); m2.factor = .5; m2.iterations = 14
        bpy.context.view_layer.update(); me2 = bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get())); o.modifiers.clear(); o.data = me2; me2.materials.clear(); me2.materials.append(coat); me2.polygons.foreach_set('use_smooth', [True] * len(me2.polygons))
        kd = KDTree(len(kc)); [kd.insert(v, i) for i, (v, c) in enumerate(kc)]; kd.balance(); lin = lambda c: np.array([(v / 255) ** 2.2 for v in c]); n = len(me2.vertices); C = np.zeros((n, 3)); co = np.zeros(n * 3); me2.vertices.foreach_get('co', co); co = co.reshape(-1, 3)
        for i, v in enumerate(co):
            j = noise.noise_vector(Vector((v[0] - X, v[1], v[2])) * 45) * .012; near = kd.find_n(Vector(v) + j, 6); w = [1 / (d + .004) ** 5 for _, _, d in near]; C[i] = sum(lin(kc[k][1]) * q for (_, k, _), q in zip(near, w)) / sum(w)
        E_ = np.zeros(len(me2.edges) * 2, int); me2.edges.foreach_get('vertices', E_); E_ = E_.reshape(-1, 2); dg_ = np.bincount(E_.ravel(), minlength=n)[:, None]
        for _ in range(7): T0 = np.zeros((n, 3)); np.add.at(T0, E_[:, 0], C[E_[:, 1]]); np.add.at(T0, E_[:, 1], C[E_[:, 0]]); C = C * .3 + T0 / np.maximum(dg_, 1) * .7   # where two coats touch they fight over every hair
        a = me2.attributes.new('col', 'FLOAT_COLOR', 'POINT'); a.data.foreach_set('color', np.concatenate([C, np.ones((n, 1))], 1).astype(np.float32).ravel())
        me2.calc_loop_triangles(); T_ = np.zeros(len(me2.loop_triangles) * 3, int); me2.loop_triangles.foreach_get('vertices', T_); T_ = T_.reshape(-1, 3); g = np.random.default_rng(7); A0, B1, C1 = co[T_[:, 0]], co[T_[:, 1]], co[T_[:, 2]]; N = np.cross(B1 - A0, C1 - A0); ar = np.linalg.norm(N, axis=1); m = 60000; pk = g.choice(len(T_), m, p=ar / ar.sum()); u, v = g.random(m), g.random(m); fl = u + v > 1; u[fl], v[fl] = 1 - u[fl], 1 - v[fl]
        P0 = A0[pk] + (B1 - A0)[pk] * u[:, None] + (C1 - A0)[pk] * v[:, None]; Nn = N[pk] / np.maximum(ar[pk], 1e-12)[:, None]; back = np.array([-1., 0, -.35]) + g.normal(0, .28, (m, 3)); back -= Nn * (back * Nn).sum(1)[:, None]; back /= np.maximum(np.linalg.norm(back, axis=1), 1e-6)[:, None]; ln = (.0175 * g.uniform(.5, 1.3, m) * np.where(P0[:, 2] - Zw < .09 * K, .45, 1))[:, None] * K; side_ = np.cross(Nn, back) * .0006
        V = np.stack([P0 - side_, P0 + side_, P0 + back * ln + Nn * ln * .42], 1).reshape(-1, 3); cc = C[T_[pk, 0]] * g.uniform(.5, 1.2, m)[:, None]; tab = np.sin((P0[:, 0] - X) * 190 + np.sin(P0[:, 2] * 60) * 1.6) > .25; red = cc[:, 0] > cc[:, 2] * 3.2; cc[tab & red] *= .55; cc = np.repeat(cc, 3, 0); h = bpy.data.meshes.new('hair'); h.from_pydata(V.tolist(), [], np.arange(m * 3).reshape(-1, 3).tolist()); h.materials.append(coat); a = h.attributes.new('col', 'FLOAT_COLOR', 'POINT'); a.data.foreach_set('color', np.concatenate([cc, np.ones((m * 3, 1))], 1).astype(np.float32).ravel()); ho = bpy.data.objects.new('hair', h); S.collection.objects.link(ho)
        return keep + [o, ho]
    for f in pick:
        for o in prev_: bpy.data.objects.remove(o)
        c.use_denoising = False; prev_ = pelt(new(lambda: there(f), .0004), f); r.filepath = str(O / f'cat0-{f:02}.exr'); bpy.ops.render.render(write_still=True); print('SHOT', f, flush=True)

if WHAT == 'train':  # a commuter car in orange, windows lit, straps and heads behind the glass
    hide(); X, Y, Zw = 0., 8.3, 22.; org = paint('orange', (206, 84, 28), .32, 0, .35, coat=.4); ro = paint('roof', (120, 122, 122), .6, 0, .6); r_ = random.Random(4); bench = cloth('bench', (120, 36, 44), .1); wallp = paint('carwall', (206, 200, 180), .5, 0, .1, streak=False); folk_ = [paint(f'fk{i}', q, .8, 0, 0, streak=False) for i, q in enumerate(((34, 36, 48), (70, 60, 52), (52, 36, 40), (92, 90, 86)))]; skin = paint('fks', (190, 140, 108), .6, 0, 0, streak=False); hair_ = paint('fkh', (16, 14, 14), .6, 0, 0, streak=False)
    def car():
        with at(T(X - 9.55, Y, Zw)):
            L_ = 19.1; D_ = [2.0 + i * 4.75 for i in range(4)]; W_ = []; x = .3
            for a in D_: W_ += [(x, a - .12)]; x = a + 1.42
            W_ += [(x, L_ - .3)]; holes = [(a + .12, 1.75, .48, .95) for a in D_] + [(a + .74, 1.75, .48, .95) for a in D_]
            for a, e in W_: n = max(1, round((e - a) / 1.5)); holes += [(a + (e - a) * i / n + .05, 1.72, (e - a) / n - .1, .98) for i in range(n)]
            wall(org, 0, L_, .95, 3.1, holes, .06); box(chrome, 0, 1.6, -.012, L_, 1.625, 0); box(ro, 0, 3.1, .0, L_, 3.25, 2.8); box(ro, .1, 3.25, .25, L_ - .1, 3.42, 2.55); box(blackm, 0, .55, .3, L_, .95, 2.5)
            for a in D_:
                for q in (0, .66, 1.32): box(blackm, a + q - .01, 1.0, -.006, a + q + .01, 2.95, .02)
            for h in holes: quad(pane, (h[0], h[1], .03), (h[2], 0, 0), (0, h[3], 0)); [box(alu, *q) for q in ((h[0], h[1], -.01, h[0] + h[2], h[1] + .025, .03), (h[0], h[1] + h[3] - .025, -.01, h[0] + h[2], h[1] + h[3], .03), (h[0], h[1], -.01, h[0] + .025, h[1] + h[3], .03), (h[0] + h[2] - .025, h[1], -.01, h[0] + h[2], h[1] + h[3], .03))]
            box(wallp, 0, .95, 2.74, L_, 3.1, 2.8); box(wallp, 0, 3.04, .06, L_, 3.1, 2.74); box(lino, 0, .95, .06, L_, 1.0, 2.74)
            for z in (.9, 1.9): tube(lamp('tubet', (240, 246, 226), 26), [(.3, 2.99, z), (L_ - .3, 2.99, z)], .02, 8)
            for a, e in W_: box(bench, a, 1.35, .1, e, 1.85, .2); box(bench, a, 1.35, 2.5, e, 1.9, 2.72)
            for i in range(60): cyl(ivory, (.5 + i * .31, 2.55, .75), (.5 + i * .31, 2.86, .75), .006, 5); ring(ivory, .5 + i * .31, 2.5, .75, .045, .006, 14)
            for i in range(15):
                a = r_.uniform(.6, L_ - .6); st = r_.random() < .55; y = 2.42 if st else 2.02; z = r_.uniform(.6, 1.9) if st else .32; m = r_.choice(folk_); tube(m, [(a, y - .85, z), (a, y - .4, z), (a, y - .18, z), (a, y - .13, z)], [.17, .21, .19, .07], 16); tube(skin, [(a, y - .14, z), (a, y + .02, z), (a, y + .1, z)], [.05, .085, .06], 14); tube(hair_, [(a, y - .03, z + .03), (a, y + .06, z + .02), (a, y + .125, z + .02)], [.09, .1, .05], 14)
            for a in (2.4, 4.6, L_ - 4.6, L_ - 2.4): ring(steel, a, .45, .42, .4, .05, 28); cyl(dark, (a, .45, .4), (a, .45, .5), .38, 28)
            for a in (1.6, L_ - 5.4): box(dark, a, .3, .5, a + 3.8, .75, .8)
            for a in (6.5, 8.6, 10.7): box(dark, a, .35, .35, a + 1.6, .9, .9)
            for a in (1.5, 6.4, 11.3, 16.2): box(ro, a, 3.42, .7, a + 1.5, 3.62, 2.1)
    new(car, .01); size = window(0, 22, 19.2, Y - .02, Y + 3.7, 88); (O / 'train0.json').write_text(json.dumps(dict(w=19.2, y0=-.02, y1=3.7, size=size))); r.filepath = str(O / 'train0-00.exr'); bpy.ops.render.render(write_still=True); print('SHOT train', flush=True)

if WHAT == 'taxi':  # a saloon of about 1982, driving left; twenty true views of it along its way past the camera
    hide(); dim(.45, 1.); Zc = 7.2; HW = .845
    bodyc = paint('taxiy', (226, 158, 22), .22, 0, .18, .0002, 40., False, 1.); stripe = paint('taxir', (150, 24, 26), .25, 0, .15, .0002, 40., False, 1.); inside = paint('taxiin', (58, 54, 50), .8, 0, .1, streak=False); tyre = paint('tyre', (17, 17, 18), .75, 0, .5); seatw = paint('seatw', (206, 202, 192), .8, 0, .1, streak=False); uni = paint('uni', (30, 34, 48), .8, 0, 0, streak=False); skin = paint('tskin', (190, 140, 108), .6, 0, 0, streak=False); hr = paint('thair', (16, 14, 14), .6, 0, 0, streak=False)
    def curve(p, x):  # through points, smoothly
        for (a, u), (b, v) in zip(p, p[1:]):
            if x <= b: t = (x - a) / (b - a); t = t * t * (3 - 2 * t); return u + (v - u) * t
        return p[-1][1]
    belt = lambda x: curve([(-2.3, .77), (-2.16, .84), (-1., .95), (1.5, .97), (2.2, .945), (2.3, .9)], x); half = lambda x: curve([(-2.3, .77), (-2.1, .815), (-1.2, HW), (1.3, HW), (2.15, .81), (2.3, .775)], x); low = lambda x: curve([(-2.3, .36), (-2., .25), (2., .25), (2.3, .38)], x)
    def section(x):
        b, h, l = belt(x), half(x), low(x); side = [(l, .9), (l + .05, .965), (l + (b - l) * .42, .995), (l + (b - l) * .56, 1.), (l + (b - l) * .62, .985), (l + (b - l) * .9, .955), (b - .012, .925), (b, .88), (b + .012, .6), (b + .016, .2)]
        r = [(y, h * k) for y, k in side]; return [(x, y, -z) for y, z in r] + [(x, y, z) for y, z in reversed(r)]
    def body():
        xs = [-2.33, -2.3, -2.26, -2.16, -2.02, -1.8, -1.5, -1.25, -1., -.7, -.3, 0, .4, .8, 1.2, 1.5, 1.8, 2.02, 2.18, 2.27, 2.3, 2.33]; v = []; n = 20
        for x in xs: s = section(max(-2.3, min(2.3, x))); k = .985 if abs(x) > 2.31 else 1; v += [(x, .6 + (p[1] - .6) * (k if k == 1 else .93), p[2] * k) for p in s]
        f = [(i * n + j, i * n + j + 1, (i + 1) * n + j + 1, (i + 1) * n + j) for i in range(len(xs) - 1) for j in range(n - 1)] + [(i * n + n - 1, i * n, (i + 1) * n, (i + 1) * n + n - 1) for i in range(len(xs) - 1)]
        for e, d in ((0, 1), ((len(xs) - 1) * n, -1)): f += [tuple((e + j, e + j + 1, e + n - 2 - j, e + n - 1 - j)[::d]) for j in range(n // 2 - 1)]
        put(bodyc, v, f)
    WX = (-1.42, 1.28); parts = new(body, .0); shell = parts[0]
    for md in list(shell.modifiers): shell.modifiers.remove(md)
    for p in shell.data.polygons: p.use_smooth = True
    sb = shell.modifiers.new('s', 'SUBSURF'); sb.levels = sb.render_levels = 2; cut_ = []
    for x in WX:
        for s in (-1, 1):
            o = new(lambda: cyl(dark, (x, .31, s * .55), (x, .31, s * 1.0), .365, 40), 0)[0]; o.hide_render = o.hide_viewport = True; b_ = shell.modifiers.new('b', 'BOOLEAN'); b_.object = o; b_.operation = 'DIFFERENCE'; b_.solver = 'EXACT'; cut_.append(o)
    Y0, Y1 = .955, 1.395; bot = lambda s: [(-1.0, Y0, s * .765), (1.5, Y0 + .01, s * .75)]; top = lambda s: [(-.36, Y1, s * .60), (1.03, Y1, s * .59)]
    def cabin():
        gl = glass('carglass', .1); B0, B1 = bot(-1), bot(1); T0, T1 = top(-1), top(1)
        put(gl, [B0[0], B0[1], T0[1], T0[0]], [(0, 1, 2, 3)]); put(gl, [B1[0], B1[1], T1[1], T1[0]], [(0, 1, 2, 3)]); put(gl, [B0[0], B1[0], T1[0], T0[0]], [(0, 1, 2, 3)]); put(gl, [B0[1], B1[1], T1[1], T0[1]], [(0, 1, 2, 3)])
        for s in (-1, 1):
            b, t = bot(s), top(s); L_ = lambda p, q, u: tuple(p[i] + (q[i] - p[i]) * u for i in range(3))
            tube(bodyc, [b[0], t[0]], .024, 10); tube(bodyc, [b[1], t[1]], .05, 10); tube(bodyc, [(b[0][0], Y0, s * .765), (b[1][0], Y0 + .01, s * .752)], .02, 8); tube(chrome, [(b[0][0], Y0 + .022, s * .774), (b[1][0], Y0 + .03, s * .76)], .006, 6); tube(chrome, [(t[0][0], Y1 - .012, s * .612), (t[1][0], Y1 - .012, s * .602)], .007, 6)
            for u, r in ((.47, .032), (.93, .03)): tube(bodyc if r > .031 else blackm, [L_(b[0], b[1], u), L_(t[0], t[1], u * .98)], r, 8)
            for u in (.44, .50): tube(blackm, [L_(b[0], b[1], u), L_(t[0], t[1], u)], .008, 6)
        n = 14; v = []  # the roof, a little crowned
        for i in range(n + 1):
            for j in range(n + 1): u, w = i / n, j / n; x = -.4 + 1.47 * u; z = (-1 + 2 * w) * (.62 - .012 * u); v.append((x, Y1 - .008 + .055 * (1 - (2 * u - 1) ** 4) * (1 - (2 * w - 1) ** 4) ** .7, z))
        put(bodyc, v, [(i * (n + 1) + j, i * (n + 1) + j + 1, (i + 1) * (n + 1) + j + 1, (i + 1) * (n + 1) + j) for i in range(n) for j in range(n)])
        box(inside, -1.05, .5, -.7, 1.45, .56, .7); box(inside, -.95, .8, -.7, -.62, .965, .7)
        for x, z in ((-.02, -.36), (-.02, .36)): box(seatw, x, .56, z - .25, x + .5, .74, z + .25); box(seatw, x + .42, .7, z - .25, x + .56, 1.17, z + .25); box(seatw, x + .45, 1.19, z - .13, x + .53, 1.33, z + .13)
        box(seatw, .85, .56, -.66, 1.3, .76, .66); box(seatw, 1.2, .74, -.66, 1.36, 1.2, .66)
        def rider(x, z, m, cap): tube(m, [(x + .16, .72, z), (x + .14, .95, z), (x + .12, 1.06, z), (x + .1, 1.1, z)], [.17, .2, .17, .07], 18); tube(skin, [(x + .09, 1.08, z), (x + .06, 1.17, z), (x + .055, 1.25, z), (x + .06, 1.3, z)], [.05, .078, .08, .05], 16); tube(hr if not cap else uni, [(x + .1, 1.17, z), (x + .085, 1.26, z), (x + .07, 1.325, z)], [.075, .092, .07], 16); [tube(m, [(x + .12, 1.02, z + s * .19), (x - .02, .86, z + s * .25), (x - .26, .93, z + s * .15)], [.055, .05, .035], 10) for s in (-1, 1)]
        rider(.08, .36, uni, True); cyl(blackm, (-.24, .93, .36), (-.2, .95, .36), .012); ring(blackm, 0, 0, 0, .001, .001, 4)
        with at(T(-.2, .95, .36) @ Rt('Z', 25) @ Rt('Y', 90)): ring(blackm, 0, 0, 0, .19, .013, 32)
        with at(T(.92, 0, 0)): rider(.0, -.34, paint('pass', (64, 52, 46), .8, 0, 0, streak=False), False)
        box(sheet('taxilamp', (255, 224, 170), 2.4, .5, .5), .2, 1.47, -.3, .3, 1.6, .3); quad(pic('taxi', 2.2), (.196, 1.462, .31), (0, 0, -.62), (0, .16, 0)); box(alu, .18, 1.44, -.32, .34, 1.465, .32); quad(pic('taxi', 2.2), (.12, 1.47, -.302), (.36, 0, 0), (0, .12, 0)); box(putty, .12, 1.465, -.3, .48, 1.6, .3)
        quad(lamp('kusha', (255, 40, 30), 7.), (-.78, 1.02, -.2), (0, 0, .2), (.04, .05, 0))
    parts += new(cabin, .006)
    def trim():
        hd = lamp('headl', (255, 238, 200), 38.); tl = lamp('taill', (255, 22, 16), 7.); ind = paint('ind', (200, 90, 16), .2, 0, 0, streak=False, coat=1.)
        for s in (-1, 1):
            q = lambda x, k=1.: s * (half(x) * k + .004)
            for y, r, m in ((.52, .011, blackm), (.535, .004, chrome)): tube(m, [(x, y, q(x, 1.0)) for x in (-1.0, -.7, -.3, 0, .4, .84)], r, 6)
            put(stripe, [(x, low(x) + (belt(x) - low(x)) * k, s * (half(x) * w + .0035)) for x in (-2., -1.6, -1.2, -.8, -.3, .2, .7, 1.2, 1.6, 2.05) for k, w in ((.68, .982), (.86, .962))], [(i * 2, i * 2 + 1, i * 2 + 3, i * 2 + 2) for i in range(9)])
            for x, y1 in ((-1.0, .93), (.18, .94), (.86, .55)): tube(blackm, [(x, .3, q(x, .972)), (x, .45, q(x, .992)), (x, .62, q(x, .999)), (x, min(y1, .8), q(x, .97)), *([(x, y1, q(x, .935))] if y1 > .8 else [])], .0035, 5)
            tube(blackm, [(-1., .3, q(-1., .972)), (.84, .3, q(.8, .972))], .0035, 5)
            for x in (.02, 1.08): box(chrome, x, .81, q(x, .955) - .012, x + .13, .835, q(x, .955) + .012)
            tube(chrome, [(-1.35, .93, s * .7), (-1.36, 1.0, s * .73)], .009, 6); box(blackm, -1.4, .99, s * .74 - .07, -1.32, 1.08, s * .74 + .07); quad(chrome, (-1.318, .995, s * .74 - .065), (0, 0, .13), (0, .08, 0))
            quad(pic('firm'), (-.72, .6, -half(-.5) - .006) if s < 0 else (-.22, .6, half(-.5) + .006), (.5 if s < 0 else -.5, 0, 0), (0, .12, 0))
            for k in (0, 1): box(chrome, -2.355, .575, s * (.42 + k * .19) - .092, -2.3, .725, s * (.42 + k * .19) + .092); box(hd, -2.362, .585, s * (.42 + k * .19) - .08, -2.35, .715, s * (.42 + k * .19) + .08)
            box(ind, -2.36, .58, s * .745 - .03, -2.2, .72, s * .745 + .03); box(tl, 2.3, .62, s * .58 - .17, 2.345, .78, s * .58 + .17); box(ind, 2.3, .62, s * .355 - .045, 2.343, .78, s * .355 + .045)
        for k in range(9): box(chrome, -2.35, .585 + k * .016, -.31, -2.335, .592 + k * .016, .31)
        box(blackm, -2.34, .57, -.32, -2.325, .73, .32)
        for x, d in ((-2.42, 1), (2.3, -1)): tube(chrome, [(x + d * .02 + (.32 if d > 0 else -.2), .47, -.835), (x + .06, .47, -.79), (x + .05, .47, 0), (x + .06, .47, .79), (x + d * .02 + (.32 if d > 0 else -.2), .47, .835)], .055, 12); box(blackm, x + .02 if d > 0 else x + .08, .445, -.76, x + .03 if d > 0 else x + .115, .485, .76)
        quad(pic('plate', .25), (-2.44, .36, .165), (0, 0, -.33), (0, .165, 0)); quad(pic('plate', .5), (2.43, .55, -.165), (0, 0, .33), (0, .165, 0)); [tube(blackm, [(-1.02 + .0, .975, z), (-.72, 1.15, z + .28)], .008, 5) for z in (-.5, .1)]; box(inside, -2.1, .28, -.6, 2.1, .4, .6)
        cyl(steel, (2.1, .27, -.5), (2.4, .27, -.5), .025, 10); tube(chrome, [(-1.05, .97, -.6), (-1.02, 1.75, -.58)], .004, 5)
    parts += new(trim, .008); wheels = []
    def wheel():
        n = 48; tube(tyre, [(0, 0, -.09), (0, 0, -.082), (0, 0, -.05), (0, 0, .05), (0, 0, .082), (0, 0, .09)], [.215, .29, .315, .315, .29, .215], n); 
        for s in (-1, 1): tube(alu, [(0, 0, s * .078), (0, 0, s * .092), (0, 0, s * .094)], [.21, .2, .185], n); tube(chrome, [(0, 0, s * .07), (0, 0, s * .1), (0, 0, s * .108)], [.12, .1, .03], 32); [cyl(blackm, (.15 * math.cos(k * math.pi / 4), .15 * math.sin(k * math.pi / 4), s * .09), (.15 * math.cos(k * math.pi / 4), .15 * math.sin(k * math.pi / 4), s * .0955), .017, 10) for k in range(8)]
    root = bpy.data.objects.new('taxi', None); S.collection.objects.link(root)
    for o in [*parts, *cut_]: o.parent = root
    for x in WX:
        for z in (-.70, .70):
            hub = bpy.data.objects.new('hub', None); S.collection.objects.link(hub); hub.parent = root; hub.location = (x, z, .315); wheels.append(hub)
            for o in new(wheel, .002): o.parent = hub
    ppm = 155; w_ = 6.6; pos = [7.6 - .8 * k for k in range(20)]; N0 = Zc - .85; r.use_motion_blur = True; r.motion_blur_shutter = 1.
    for f in ([int(v) for v in A[2].split(',')] if len(A) > 2 and A[2] != '-' else range(20)):
        for d in (-1, 1):
            root.location = (pos[f] - d * .025, Zc, 0); root.keyframe_insert('location', frame=100 + d)
            for h in wheels: h.rotation_euler = (0, d * .025 / .315 * -1, 0); h.keyframe_insert('rotation_euler', frame=100 + d)
        S.frame_set(100); size = window(pos[f] * .93, N0, w_, -.12, 1.8, ppm, 0); r.filepath = str(O / f'taxi0-{f:02}.exr'); t = time.time(); bpy.ops.render.render(write_still=True); print('SHOT', f, round(time.time() - t, 1), flush=True)
    (O / 'taxi0.json').write_text(json.dumps(dict(w=w_, y0=-.12, y1=1.8, z=round(N0, 3), x0=pos[0], step=.8, n=20, k=.93, size=size)))
