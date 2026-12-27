"""Up to the roofs: the camera climbs from the street past the signs, and stays there looking at the mountain.
blender -b street.blend -P roof.py -- up|stay from:to:step spp pct [cpu] [save]   ->  out/roof/up-<f>.exr (84 frames, 30 a second), stay-<f>.exr (192, 24 a second, ends where it began)"""
import os, sys, time, math
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent)); W_ = Path(__file__).resolve().parent
AA = sys.argv[sys.argv.index('--') + 1:]; sys.argv = ['x', '--', '-']; WHAT = AA[0]; F = [int(v) for v in AA[1].split(':')]; SPP, PCT = int(AA[2]), int(AA[3]); CPU = 'cpu' in AA; UP, STAY = 84, 192
src = (W_ / 'play.py').read_text(encoding='utf8').split('# ── passing ──')[0].replace('FPS, N, C = 24, 576, 26', f'FPS, N, C = 24, {STAY}, 26'); exec(compile(src, 'play.py', 'exec'))
if WHAT == 'up': N = STAY
FT = Fr((-6.6, 14), (1, 0)); CO, CL = FT @ T(2.85), FT @ T(7.6); R1, R2 = 7.4, 7.7   # the record shop's roof and the club's

# ── what stands on the roofs ──
def things_up():
    tar = paint('tar', (74, 72, 70), .85, 0, .8); wood = timber('deck', (128, 98, 66), .12, False); tank = paint('tank', (150, 158, 160), .5, .1, .8); pot = paint('pot', (150, 78, 48), .8, 0, .5)
    for fr, y in ((CO, R1), (CL, R2)):
        with at(fr): box(tar, .02, y, .3, 2.73, y + .02, 9); [box(concrete, *q) for q in ((0, y, .3, .14, y + .42, 9), (2.61, y, .3, 2.75, y + .42, 9), (0, y, 8.86, 2.75, y + .42, 9))]
    with at(CO @ T(0, R1, 0)):
        for x, z in ((.45, 6.4), (1.25, 6.4), (.45, 7.2), (1.25, 7.2)): cyl(steel, (x, 0, z), (x, 1.1, z), .03, 8)
        box(steel, .4, 1.08, 6.35, 1.3, 1.13, 7.25); cyl(tank, (.85, 1.13, 6.8), (.85, 2.25, 6.8), .46, 40); cyl(tank, (.85, 2.25, 6.8), (.85, 2.36, 6.8), .3, 32); [ring(steel, .85, y, 6.8, .465, .012, 40, 'y') for y in (1.35, 1.7, 2.05)]; tube(steel, [(1.32, 1.3, 6.8), (1.4, 1.3, 6.8), (1.4, .05, 6.8)], .025, 8)
        box(wood, .3, .1, 1.6, 2.45, .16, 5.2); [box(beam, .3, .02, 1.7 + k * .8, 2.45, .1, 1.78 + k * .8) for k in range(5)]
        for k, (x, z) in enumerate(((.3, 4.6), (.62, 4.75), (.32, 4.95), (2.3, 5.0))): cyl(pot, (x, .16, z), (x, .36, z), .1 + .02 * (k % 2), 16)
        cyl(red, (2.05, .16, 2.2), (2.05, .6, 2.2), .16, 20); box(books, 1.92, .6, 2.1, 2.16, .63, 2.28)   # a crate to sit on, a songbook on it
    with at(CL @ T(0, R2, 0)):
        prop('exterior_aircon_unit', 'exterior_aircon_unit', (.6, .1, 2.2)); prop('exterior_aircon_unit', 'exterior_aircon_unit_rusted', (.6, .1, 3.1)); cyl(steel, (1.9, 0, 6.8), (1.9, .9, 6.8), .14, 16); cyl(steel, (1.9, .9, 6.8), (1.9, 1.0, 6.8), .22, 16)
        for x in (.35, 2.45):
            for z in (3.6, 6.0): cyl(alu, (x, 0, z), (x, 1.9, z), .018, 8); tube(alu, [(x - .12, 1.98, z), (x, 1.88, z), (x + .12, 1.98, z)], .01, 6)
        for z in (3.6, 6.0): cyl(ply, (.1, 1.93, z), (2.7, 1.93, z), .016, 10)
    # bulbs on a flex, from the tank to the club's poles
    fl = lamp('flexbulb', (255, 190, 112), 120.); p, q = Vector((-3.2, 9.6, 19.4)), Vector((3.5, 9.75, 18.6))
    P_ = [p.lerp(q, i / 40) - Vector((0, .75 * 4 * (i / 40) * (1 - i / 40), 0)) for i in range(41)]; tube(blackm, [tuple(v) for v in P_], .008, 6)
    for i in range(3, 40, 4): v = P_[i]; cyl(blackm, (v.x, v.y - .05, v.z), (v.x, v.y, v.z), .014, 8); tube(fl, [(v.x, v.y - .05 - k * .012, v.z) for k in range(8)], [.034 * math.sin(math.pi * (k + 1) / 9) for k in range(8)], 12)
    b = lamp('roofbulb', (255, 184, 104), 420.)
    with at(CO @ T(0, R1, 0)): cyl(steel, (2.5, .1, 1.7), (2.5, 2.75, 1.7), .02, 8); tube(steel, [(2.5, 2.75, 1.7), (2.3, 2.82, 1.9), (2.1, 2.72, 2.1)], .012, 8); cyl(paint('shade', (60, 92, 78), .4, .3, .3), (2.1, 2.62, 2.1), (2.1, 2.72, 2.1), .15, 24); tube(b, [(2.1, 2.6 - k * .012, 2.1) for k in range(8)], [.045 * math.sin(math.pi * (k + 1) / 9) for k in range(8)], 14)
ROOFS = set(new(things_up))

for (x, y, z), e, r_ in (((2.1, 2.45, 2.1), 75, .06), ((1.0, 2.2, 5.6), 28, .1)):
    li = bpy.data.lights.new('deck', 'POINT'); li.energy = e; li.color = (1, .66, .34); li.shadow_soft_size = r_; lo = bpy.data.objects.new('deck', li); S.collection.objects.link(lo); lo.matrix_world = Matrix.Identity(4); q = CO @ T(x, R1 + y, z) @ Vector((0, 0, 0)); lo.location = (q.x, q.z, q.y); lo.visible_camera = False
li = bpy.data.lights.new('wash', 'POINT'); li.energy = 45; li.color = (1, .66, .34); li.shadow_soft_size = .1; lo = bpy.data.objects.new('wash', li); S.collection.objects.link(lo); lo.location = (2.2, 16.6, R2 + 2.3); lo.visible_camera = False

def city():
    """Town to the horizon: low houses and blocks, a window lit here and there, thinner in the haze."""
    m = M('town'); g = m.n('NewGeometry'); s_ = m.n('SeparateXYZ'); m.l(g.outputs['Position'], s_.inputs[0]); nr = m.n('SeparateXYZ'); m.l(g.outputs['True Normal'], nr.inputs[0])
    u = m.math('ADD', s_.outputs[0], s_.outputs[1]); fx = m.math('FRACT', m.math('DIVIDE', u, 1.9), 0); fy = m.math('FRACT', m.math('DIVIDE', s_.outputs[2], 2.9), 0); cell = m.n('CombineXYZ'); m.l(m.math('FLOOR', m.math('DIVIDE', u, 1.9), 0), cell.inputs[0]); m.l(m.math('FLOOR', m.math('DIVIDE', s_.outputs[2], 2.9), 0), cell.inputs[1]); m.l(m.math('FLOOR', m.math('DIVIDE', s_.outputs[1], 7.), 0), cell.inputs[2])
    wn = m.n('TexWhiteNoise', noise_dimensions='3D'); m.l(cell.outputs[0], wn.inputs[0]); ins = m.math('MULTIPLY', m.math('MULTIPLY', m.math('GREATER_THAN', fx, .3), m.math('LESS_THAN', fx, .85)), m.math('MULTIPLY', m.math('GREATER_THAN', fy, .3), m.math('LESS_THAN', fy, .78)))
    lit = m.math('MULTIPLY', m.math('MULTIPLY', ins, m.math('GREATER_THAN', wn.outputs[0], .72)), m.math('LESS_THAN', m.math('ABSOLUTE', nr.outputs[2], 0), .5)); cr = m.n('ValToRGB'); m.l(m.math('FRACT', m.math('MULTIPLY', wn.outputs[0], 37.), 0), cr.inputs[0]); e = cr.color_ramp.elements; e[0].color = srgb(255, 190, 110); e[1].color = srgb(214, 236, 235); e[0].position = .55; e[1].position = .9
    m.set(Base_Color=srgb(64, 66, 78), Roughness=.9, Emission_Color=cr.outputs[0], Emission_Strength=m.gain(m.math('MULTIPLY', lit, 1.5))); FLAT.add(m.m)
    r_ = random.Random(9); z = 58.
    while z < 520:
        w_ = 26 + z * 1.05; x = -w_
        while x < w_:
            a = r_.uniform(5, 11) * (1 + z / 260); h = r_.choice((5.5, 6, 6.5, 7, 8, 9, 11, 14)) * r_.uniform(.8, 1.15)
            if r_.random() < .04: h = r_.uniform(16, 24)
            if abs(x + a / 2) < 16 and h > 9: h = 8.
            box(m.m, x, 0, z, x + a * .88, h, z + 7 + z * .02)
            if h > 13 and r_.random() < .5: nl = shine(f'mast{r_.randrange(2)}', (255, 40, 30), 26.); box(nl, x + a * .4, h + 1.2, z, x + a * .4 + .16 + z * .0012, h + 1.36 + z * .0012, z + .2)
            x += a
        z += 9 + z * .05
new(city, 0)
for o in S.objects:   # the mountain lies lower the higher you are: as if you had climbed a real hill
    if o.type == 'MESH' and o.data.materials and o.data.materials[0].name.startswith('fuji'): FJ = o
hz = M('hazeband'); g_ = hz.n('NewGeometry'); s_ = hz.n('SeparateXYZ'); hz.l(g_.outputs['Position'], s_.inputs[0]); FLAT.add(hz.m)
al = hz.math('MULTIPLY', hz.ramp(s_.outputs[2], 4., 34.), hz.ramp(s_.outputs[2], 118., 46.)); tr = hz.n('BsdfTransparent'); em = hz.n('Emission'); em.inputs[0].default_value = (.115, .1, .2, 1); hz.l(hz.gain(.62), em.inputs[1]); mx = hz.n('MixShader'); hz.l(hz.math('MULTIPLY', al, .9), mx.inputs[0]); hz.l(tr.outputs[0], mx.inputs[1]); hz.l(em.outputs[0], mx.inputs[2]); hz.l(mx.outputs[0], hz.out.inputs[0])
new(lambda: quad(hz.m, (-900, 0, 590.), (1800, 0, 0), (0, 130, 0)), 0)

# ── the wash, stirring ──
def wash(x0, w, h, z, y, col, ph, kind='sheet'):
    m = cloth(f'wash{col}', col, .4); nx, ny = 14, 14; V, FS, D = [], [], []
    for j in range(ny + 1):
        for i in range(nx + 1):
            t, s = j / ny, i / nx; a = (s - .5) * w
            if kind == 'shirt': a = (s - .5) * w * (1.55 if .12 < t < .34 else 1. if t >= .34 else .5 + 4 * t)
            V.append(Vector((x0 + a, z + .012 * math.sin(s * 9 + ph * 7), y - t * h))); D.append((t, s))
    FS = [(j * (nx + 1) + i, j * (nx + 1) + i + 1, (j + 1) * (nx + 1) + i + 1, (j + 1) * (nx + 1) + i) for j in range(ny) for i in range(nx)]
    me = bpy.data.meshes.new('wash'); me.from_pydata(V, [], FS); me.materials.append(m); [setattr(p, 'use_smooth', True) for p in me.polygons]; o = bpy.data.objects.new('wash', me); S.collection.objects.link(o); o.shape_key_add(name='b')
    for nm, fn in (('o', None), ('s', math.sin), ('c', math.cos)):
        k = o.shape_key_add(name=nm); k.slider_min = -1
        for i, (t, s) in enumerate(D): q = .2 * t ** 1.4 * (fn(2 * math.pi * (ph + t * .3 + s * .35)) * .5 if fn else 1); k.data[i].co = V[i] + Vector((q * .3, q, q * q * .4))
    for f in range(0, STAY + 1, 3):
        u = 2 * math.pi * f / STAY; g = .45 + .55 * (.5 - .5 * math.cos(u + ph * 3)); kb = o.data.shape_keys.key_blocks
        for nm, v in (('o', .8 * g), ('s', math.sin(4 * u) * g), ('c', math.cos(4 * u) * g)): kb[nm].value = v; kb[nm].keyframe_insert('value', frame=f)
B0 = R2 + 1.92; X0 = -6.6 + 7.6
for k, (x, w, h, z, c_, kd) in enumerate(((.75, .8, 1.25, 3.6, (214, 210, 200), 'sheet'), (1.62, .5, .72, 3.6, (74, 104, 150), 'shirt'), (2.3, .5, .72, 3.6, (206, 200, 186), 'shirt'), (.62, .45, .7, 6., (150, 48, 44), 'shirt'), (1.25, .4, .6, 6., (222, 214, 190), 'sheet'), (1.75, .4, .6, 6., (90, 120, 110), 'sheet'), (2.3, .5, .72, 6., (52, 54, 70), 'shirt'))): wash(X0 + x, w, h, 14 + z, B0, c_, k * .37, kd)

# ── somebody plays up here: both hands are put on the guitar itself, picking over the sound hole, a chord on the neck ──
at_ = CO @ T(0, R1 + .16, 0); GA, GZ, TN = .8, 3.3, 163   # half turned to you, clear of the aerial
def player():
    rig, parts = dress('player', dict(skin='young_asian_male', height=.55, hair='short02', clothes=('male_casualsuit05', 'shoes01'), **BL)); k = still('16_33'); k.onto(rig, 0, P.curl(rig, 40)); [P.bend(rig, *q) for q in (('Neck1', 9), ('Head', 15), ('Head', 17, YAW))]; straight(rig, 'Right')
    g = P.ground(parts); loc = rig.location.copy(); B, PB = rig.data.bones, rig.pose.bones; show(parts, False); last = {}
    TILT = math.radians(24); up = Vector((0, math.cos(TILT), math.sin(TILT))); ch = PB['Spine1'].head if 'Spine1' in PB else PB['Spine'].head
    GM = Matrix.Translation(ch + Vector((.225, -.13, -.1))) @ Matrix(((0, -1, 0, 0), (math.sin(TILT), 0, up.y, 0), (-math.cos(TILT), 0, up.z, 0), (0, 0, 0, 1))); on = lambda x, y, d: GM @ Vector((x, -d, y))   # across the strings, along them from the bridge, off the top
    rot = lambda m: m.to_quaternion(); rel = lambda b: b.parent.matrix_local.inverted() @ b.matrix_local
    def limb(side, wrist, pole, hand, thumb):
        """The arm to a wrist at that spot, the elbow towards the pole, the hand along `hand` with its thumb on the side of `thumb`."""
        A_, F_, H_ = (PB[side + n] for n in ('Arm', 'ForeArm', 'Hand')); s0 = A_.parent.matrix @ rel(A_.bone); s = s0.translation; a_, b_ = A_.bone.length, F_.bone.length; v = wrist - s; d = min(v.length, a_ + b_ - .004); v.normalize(); c_ = (a_ * a_ + d * d - b_ * b_) / (2 * a_ * d); p = (pole - s); p = (p - v * p.dot(v)).normalized(); e = s + v * (a_ * c_) + p * (a_ * math.sqrt(max(0, 1 - c_ * c_))); w = s + v * d
        up_ = lambda q, d_: (q @ Vector((0, 1, 0))).rotation_difference(d_.normalized()) @ q
        q0 = rot(s0); q1 = up_(q0, e - s); A_.rotation_quaternion = q0.inverted() @ q1
        r1 = rot(rel(F_.bone)); q2 = up_(q1 @ r1, w - e); rh = rot(rel(H_.bone)); q3 = up_(q2 @ rh, hand); T_ = B[side[0] + 'Thumb']; th = rot(B[side + 'Hand'].matrix_local).inverted() @ (T_.tail_local - B[side + 'Hand'].head_local); h = hand.normalized(); t0 = q3 @ th; t0 -= h * t0.dot(h); t1 = thumb - h * thumb.dot(h); ang = t0.angle(t1) * (1 if t0.cross(t1).dot(h) > 0 else -1)
        q2 = Quaternion((w - e).normalized(), ang * .6) @ q2; F_.rotation_quaternion = (q1 @ r1).inverted() @ q2; q3 = Quaternion(h, ang) @ q3; H_.rotation_quaternion = (q2 @ rh).inverted() @ q3
    x_, n_ = GM.to_3x3() @ Vector((1, 0, 0)), GM.to_3x3() @ Vector((0, -1, 0))   # towards the thin strings (down), off the top
    rest = {b.name: b.rotation_quaternion.copy() for b in PB}
    for f in range(0, N + 1):
        u = ((f - (UP if WHAT == 'up' else 0)) % STAY) / STAY; b = 2 * math.pi * 12 * u; s = math.sin(b); grip = bump(u, .24, .5, .02) + bump(u, .74, .98, .02)   # twelve strokes a round, two chords
        limb('Right', on(-.075 + .02 * s, .20, .05), on(-.5, -.3, -.25), (x_ * .75 - up * .62 - n_ * .16), up)   # the forearm lies over the edge, only the wrist picks
        PB['RightHand'].rotation_quaternion = PB['RightHand'].rotation_quaternion @ Quaternion((0, 0, 1), math.radians(5) * s)
        y = .60 - .075 * grip; limb('Left', on(.052, y, -.055), on(.5, .5, -.3), (-x_ * .8 + n_ * .55), -n_ * .3 + up)
        PB['Head'].rotation_quaternion = rest['Head'] @ Quaternion((1, 0, 0), math.radians(1.6) * math.sin(2 * math.pi * 6 * u)); key_bones(rig, f, last)
    e = empty('at-player', SW @ at_ @ SW @ Matrix.Translation((GA, GZ, -g)) @ Matrix.Rotation(math.radians(90 + TN), 4, 'Z')); show(parts, True); rig.location = loc; rig.parent = e
    o0 = CUR['X']; CUR['X'] = Matrix.Identity(4); its = new(lambda: guitar('a', (150, 84, 40), None, None)); CUR['X'] = o0
    for o in its: o.parent = rig; o.matrix_parent_inverse = Matrix.Identity(4); o.matrix_basis = GM
    print('SOMEONE player plays', flush=True)
player()

# ── from the street you see none of it (js/street.js puts the street's own picture there): it waits under the roofs' edge, and the lamps go on as you climb ──
if WHAT == 'up':
    sm = lambda x: (lambda q: q * q * (3 - 2 * q))(min(1, max(0, x)))
    for o in [o for o in S.objects if o in ROOFS or o.name.startswith('wash') and o.type == 'MESH' or o.name == 'at-player']:
        for f in range(0, 33, 2): o.delta_location.z = -2.3 * (1 - sm((f - 4) / 26)); o.keyframe_insert('delta_location', frame=f)
    on_ = [(li, 'energy', li.energy) for li in bpy.data.lights if li.name.startswith(('deck', 'wash'))] + [(m.node_tree.nodes['GAIN'].outputs[0], 'default_value', 1.) for m in bpy.data.materials if m.name.startswith(('roofbulb', 'flexbulb')) and m.node_tree and 'GAIN' in m.node_tree.nodes]; print('LAP lamps', len(on_))
    for d, n, e in on_:
        for f in range(0, 39, 2): setattr(d, n, e * sm((f - 14) / 20)); d.keyframe_insert(n, frame=f)

# ── the train goes by while you climb ──
if WHAT == 'up':
    t_ = (W_ / 'cast.py').read_text(encoding='utf8'); t_ = t_[t_.index("if WHAT == 'train':"):]; ls = t_.split('\n'); body = [ls[1].strip().replace('hide(); ', '', 1)]; k = 2
    while ls[k].startswith('    def car') or ls[k].startswith('        '): body.append(ls[k][4:]); k += 1
    exec('\n'.join(body)); en = empty('train')
    for i in range(3):
        for o in new(car): o.parent = en; o.location.x += (i - 1) * 19.3
    for f, x in ((0, -48), (UP, 46)): en.location = (x, 0, 0); en.keyframe_insert('location', frame=f)
    lin(en)

# ── the camera ──
cam = S.camera; ease = lambda x: (lambda u: u * u * (3 - 2 * u))(min(1, max(0, x)))
K = [(0, 0, 0, 2.1, 0), (.45, 0, 1.6, 6.6, 0), (.78, .1, 4.6, 11.4, 0), (1, .3, 6.2, 12.4, 0)]
sys.path.insert(0, str(W_)); from through import spline; ease = lambda x: (lambda u: u * u * (3 - 2 * u))(min(1, max(0, x))); import numpy as np
fy = FJ.location.z
for f in range(-1, UP + 1):
    u = min(1, max(0, f / (UP - 1))); x, z, y = (spline([k[0] for k in K], [k[i] for k in K], u) for i in (1, 2, 3)); q = ease(u); g = 0 if WHAT == 'stay' else f
    if WHAT == 'stay' and f != UP - 1: continue
    cam.location = (x, z, y); cam.rotation_euler = (math.pi / 2, 0, 0); cam.data.lens = (988 + (930 - 988) * q) / 1600 * 36; cam.data.shift_y = (634.5 + (395 - 634.5) * q - 450) / 1600; FJ.location.z = fy - 128 * q
    if WHAT == 'up': cam.keyframe_insert('location', frame=f); cam.data.keyframe_insert('lens', frame=f); cam.data.keyframe_insert('shift_y', frame=f); FJ.keyframe_insert('location', frame=f)
r = S.render; r.engine = 'CYCLES'; r.resolution_x, r.resolution_y, r.resolution_percentage = 1600, 900, PCT; c = S.cycles
if CPU: c.device = 'CPU'; r.threads_mode = 'FIXED'; r.threads = 8
else:
    p = bpy.context.preferences.addons['cycles'].preferences; p.compute_device_type = 'OPTIX'; p.refresh_devices(); c.device = 'GPU'
    for d in p.devices: d.use = d.type == 'OPTIX'
if 'close' in AA:   # him alone, to look at
    e_ = bpy.data.objects['at-player'].matrix_world.translation; cam.animation_data_clear(); cam.data.animation_data_clear(); cam.data.shift_y = 0; cam.location = (e_.x + .9, e_.y - 3.4, e_.z + 1.7); cam.rotation_euler = (Vector((e_.x + .05, e_.y, e_.z + 1.0)) - cam.location).to_track_quat('-Z', 'Y').to_euler(); cam.data.lens = 60; r.resolution_x, r.resolution_y = 700, 900; li = bpy.data.lights.new('see', 'AREA'); li.energy = 60; li.size = 2; lo = bpy.data.objects.new('see', li); S.collection.objects.link(lo); lo.location = cam.location + Vector((1, 0, 1)); lo.rotation_euler = cam.rotation_euler
c.samples = SPP; c.use_adaptive_sampling = True; c.adaptive_threshold = .03; c.use_denoising = True; c.denoiser = 'OPENIMAGEDENOISE'; c.denoising_use_gpu = not CPU; c.max_bounces = 6; c.transparent_max_bounces = 20; c.sample_clamp_indirect = 8; c.blur_glossy = .8; c.caustics_reflective = False
r.use_persistent_data = True; r.use_simplify = True; c.texture_limit_render = '2048' if not CPU else '512'; r.image_settings.media_type = 'IMAGE'; r.image_settings.file_format = 'OPEN_EXR'; r.image_settings.color_depth = '16'; r.use_motion_blur = WHAT == 'up' and not CPU; r.motion_blur_shutter = .45; r.fps = 30 if WHAT == 'up' else 24
O = W_ / 'out/roof2'; O.mkdir(parents=True, exist_ok=True); print('SHOT built')
for f in range(*F):
    q = O / f'{"t-" if CPU else "c-" if "close" in AA else ""}{WHAT}-{f:03}.exr'
    if q.exists() and not CPU and 'close' not in AA: continue
    S.frame_set(f); s = time.time(); r.filepath = str(q); bpy.ops.render.render(write_still=True); print('SHOT', q.name, round(time.time() - s, 1), flush=True)
