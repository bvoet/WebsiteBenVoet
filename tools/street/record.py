"""Somebody behind the counter of the record shop puts your record on. blender -b walk.blend -P record.py -- from:to:step spp pct [cpu]  ->  out/record/<frame>.exr and corners.json
130 frames at 24 a second; the last 43 (one turn at 33 a minute) go round. The sleeve against the till is white paper: the page lays the cover over it (corners.json, in shares of the picture)."""
import os, sys, time, math, json
from pathlib import Path
W_ = Path(__file__).resolve().parent; sys.path.insert(0, str(W_)); AA = sys.argv[sys.argv.index('--') + 1:]; sys.argv = ['x', '--', '-']
exec(compile((W_ / 'play.py').read_text(encoding='utf8').split('# ── passing ──')[0].replace('FPS, N, C = 24, 576, 26', 'FPS, N, C = 24, 130, 26'), 'play.py', 'exec'))
F = [int(v) for v in AA[0].split(':')]; SPP, PCT = int(AA[1]), int(AA[2]); CPU = 'cpu' in AA; O = W_ / 'out/record'; O.mkdir(parents=True, exist_ok=True)
for o in list(S.objects):
    if o.get('who') or o.get('play'): o.hide_render = True
SH = Fr((-6.6, 14), (1, 0)) @ T(2.85); TURN = 43
def pt(a, y, z): v = SH @ Vector((a, y, z)); return Vector((v.x, v.z, v.y))
s01 = lambda x: (lambda q: q * q * (3 - 2 * q))(min(1, max(0, x)))
CX, CZ, PY = 1.56, 4.03, 1.212   # the spindle, and the top of the mat
# ── the player: walnut plinth over the old one, platter, arm ──
def plinth():
    with at(SH):
        box(walnut, 1.36, 1.04, 3.82, 1.88, 1.175, 4.235); box(alu, 1.372, 1.175, 3.832, 1.868, 1.181, 4.223)
        for k in range(3): cyl(chrome, (1.80, 1.181, 3.86 + k * .035), (1.80, 1.186, 3.86 + k * .035), .011, 20)
        cyl(chrome, (1.80, 1.181, 4.16), (1.80, 1.215, 4.16), .026, 32); cyl(blackm, (1.80, 1.215, 4.16), (1.80, 1.228, 4.16), .016, 24)
def platter():
    cyl(chrome, (0, -.03, 0), (0, -.006, 0), .157, 96); cyl(rubber, (0, -.006, 0), (0, 0, 0), .15, 96); cyl(chrome, (0, 0, 0), (0, .009, 0), .0036, 16)
    for i in range(60): a = i * math.pi / 30; box(dark, .1572 * math.cos(a) - .002, -.022, .1572 * math.sin(a) - .002, .1572 * math.cos(a) + .002, -.016, .1572 * math.sin(a) + .002)
def disc():
    cyl(vinyl, (0, 0, 0), (0, .0018, 0), .1505, 128)
    for r_ in (.066, .083, .104, .121, .139): ring_(r_)
    cyl(label, (0, .0018, 0), (0, .0022, 0), .05, 64); box(ivory, -.03, .0022, .012, .03, .0024, .016); box(ivory, -.02, .0022, .022, .02, .0024, .025); box(ivory, -.034, .0022, -.02, .034, .0024, -.017)
def ring_(r_): tube(blackm, [(r_ * math.cos(a), .0018, r_ * math.sin(a)) for a in (i * math.pi / 48 for i in range(97))], .0004, 6)
def arm():   # from the pivot along -z, a slight S, the head at the end
    tube(chrome, [(0, .012, .055), (0, .012, 0), (0, .012, -.07), (-.012, .012, -.13), (-.006, .012, -.19), (.0, .010, -.212)], .0036, 12); cyl(blackm, (0, .012, .03), (0, .012, .062), .0135, 24); box(blackm, -.009, .002, -.242, .009, .013, -.208); tube(chrome, [(.009, .01, -.23), (.022, .014, -.236)], .0014, 8)
vinyl = M('vinylr'); w = vinyl.n('TexCoord'); vinyl.set(Base_Color=(.006, .006, .007, 1), Roughness=.24, Coat_Weight=.6, Coat_Roughness=.12); vinyl = vinyl.m if not isinstance(vinyl, str) and False else vinyl.set(Base_Color=(.006, .006, .007, 1), Roughness=.24)
label = paint('labelr', (196, 44, 34), .55, 0, .05, streak=False); white_ = paint('sleevew', (236, 234, 228), .6, 0, 0, streak=False)
new(plinth, .003)
def held(fn, name, bevel=.0004):
    e = empty(name); its = new(fn, bevel)
    for o in its: o.parent = e
    return e
RB = Matrix.Identity(4); base = lambda a, y, z: SW @ SH @ T(a, y, z) @ SW   # a thing's own frame in Blender's axes
pl, dk, ar = held(platter, 'platter'), held(disc, 'disc'), held(arm, 'arm')
for o in pl.children_recursive + dk.children_recursive + ar.children_recursive: pass
fr = lambda a, y, z, spin=0., tip=0., yaw=0.: SW @ SH @ T(a, y, z) @ Rt('Y', yaw) @ Rt('X', tip) @ Rt('Y', spin)
# parts were built in street axes and written in Blender's; bring the frame along
SWi = SW.inverted()
def put_(e, m, f): e.rotation_mode = 'QUATERNION'; q = (m @ SWi); e.location = q.to_translation(); e.rotation_quaternion = q.to_quaternion(); e.keyframe_insert('location', frame=f); e.keyframe_insert('rotation_quaternion', frame=f)
DOWN, LET, LAND, PLAY = 40, 47, 78, 87   # the record touches the mat; the hands let go; the arm is over the edge; the needle is in the groove
def disc_at(f):
    k = s01(f / DOWN); y = PY + .27 * (1 - k) ** 1.0; z = CZ + .13 * (1 - k); return fr(CX, y, z, 0, 34 * (1 - s01(f / (DOWN * .8))), 0), y, z
spin = lambda f: 360 / TURN * (max(0, f - LET - 14) if f > LET + 14 else 0) if f > LET + 26 else 360 / TURN * max(0, f - LET - 2) ** 2 / 48 if f > LET + 2 else 0
sp0 = [0.]
for f in range(1, N + 1): sp0.append(sp0[-1] + 360 / TURN * s01((f - LET - 2) / 22))
for f in range(0, N + 1):
    put_(pl, fr(CX, PY, CZ, -sp0[f]), f); m, _, _ = disc_at(f); put_(dk, m if f <= DOWN else fr(CX, PY, CZ, -sp0[f]), f)
    a = 2 + 28.5 * s01((f - 56) / (LAND - 56)) + 1.2 * max(0, (min(f, N - TURN) - PLAY)) / 40; lift = 5. * (1 - s01((f - LAND) / (PLAY - LAND))) if f > 50 else 0 if f < 48 else 5. * s01((f - 48) / 4); put_(ar, SW @ SH @ T(1.80, 1.228 - .012, 4.16) @ Rt('Y', a) @ Rt('X', lift if f >= 48 else 0), f)
for e in (pl, dk, ar): lin(e)
# ── the sleeve, against the till ──
CS = [(.80, 1.043, 3.735), (1.115, 1.043, 3.735), (1.115, 1.351, 3.795), (.80, 1.351, 3.795)]
def sleeve_():
    with at(SH): v = [Vector(c) for c in CS]; n = Vector((0, .19, -.98)) * -.004; put(white_, [tuple(c) for c in v] + [tuple(c + n) for c in v], [(0, 1, 2, 3), (7, 6, 5, 4), (0, 4, 5, 1), (1, 5, 6, 2), (2, 6, 7, 3), (3, 7, 4, 0)])
new(sleeve_, .0008)
# ── whoever puts it on, both hands on the rim ──
old = set(S.objects); idler('keeper', SH, CX, .1, 4.66, 180, [('LowerBack', 6), ('Spine1', 4), ('Head', 16)], [osc('Spine1', .8, 1)], dict(BL, skin='young_asian_male', height=.5, hair='short02', clothes=('male_casualsuit01', 'shoes02')), sway=(.5, 1, 0.), step=6); rig = next(o for o in S.objects if o not in old and o.type == 'ARMATURE')
print('SHOT bones', [b.name for b in rig.pose.bones if 'Right' in b.name or b.name.startswith('R')])
for side, sg in (('Right', -1), ('Left', 1)):   # facing you, their right hand is on your left
    e, p, look_ = empty('hand' + side), empty('elbow' + side), empty('point' + side)
    p.location = pt(CX + sg * .62, .95, 4.75)
    for f in range(0, N + 1):
        _, y, z = disc_at(min(f, DOWN)); g = s01((f - LET) / 26); up = .10 * math.sin(math.pi * min(1, max(0, (f - LET) / 26)))
        a = CX + sg * (.208 + .04 * s01((f - DOWN) / 7) + .10 * g); y_ = y + .018 - .46 * g + up; z_ = z + .035 + .5 * g
        e.location = pt(a, y_, z_); look_.location = pt(a - sg * .055, y_ - .035, z_ - .16); e.keyframe_insert('location', frame=f); look_.keyframe_insert('location', frame=f)
    lin(e); lin(look_); PB = rig.pose.bones
    k = PB[side + 'ForeArm'].constraints.new('IK'); k.target = e; k.pole_target = None; k.chain_count = 2
    d = PB[side + 'Hand'].constraints.new('DAMPED_TRACK'); d.target = look_; d.track_axis = 'TRACK_Y'
def lamp_(at_, power, col, size, to):
    l = bpy.data.lights.new('l', 'AREA'); l.energy = power; l.color = col; l.size = size; o = bpy.data.objects.new('l', l); S.collection.objects.link(o); o.location = pt(*at_); o.rotation_euler = (pt(*to) - o.location).to_track_quat('-Z', 'Y').to_euler()
lamp_((.7, 2.1, 3.5), 9, (1, .8, .56), .35, (1.5, 1.2, 4.05))
# ── the picture ──
cam = S.camera; cam.animation_data_clear(); cam.data.animation_data_clear(); cam.data.shift_x = cam.data.shift_y = 0; cam.data.lens = 26
for f in range(0, N - TURN + 1): k = s01(f / (N - TURN)); cam.location = pt(1.24 + .06 * k, 1.60 - .03 * k, 3.0 + .07 * k); cam.rotation_euler = (pt(1.345, 1.11, 4.05) - cam.location).to_track_quat('-Z', 'Y').to_euler(); cam.keyframe_insert('location', frame=f); cam.keyframe_insert('rotation_euler', frame=f)
r = S.render; r.engine = 'CYCLES'; r.resolution_x, r.resolution_y, r.resolution_percentage = 1600, 900, PCT; r.use_border = False; c = S.cycles; cam.data.dof.use_dof = True; cam.data.dof.focus_distance = 1.08; cam.data.dof.aperture_fstop = 5.6
from bpy_extras.object_utils import world_to_camera_view as see
if not CPU:
    q = {}
    for f in range(N): S.frame_set(f); q[f] = [[round(v, 5) for v in (lambda p: (p.x, 1 - p.y))(see(S, cam, pt(*c_)))] for c_ in CS]
    (O / 'corners.json').write_text(json.dumps([q[f] for f in range(N)]))
if CPU: c.device = 'CPU'; r.threads_mode = 'FIXED'; r.threads = 5
else:
    p = bpy.context.preferences.addons['cycles'].preferences; p.compute_device_type = 'OPTIX'; p.refresh_devices(); c.device = 'GPU'
    for d in p.devices: d.use = d.type == 'OPTIX'
c.samples = SPP; c.use_adaptive_sampling = True; c.adaptive_threshold = .02; c.use_denoising = True; c.denoiser = 'OPENIMAGEDENOISE'; c.denoising_use_gpu = not CPU; c.max_bounces = 6; c.transparent_max_bounces = 12; c.sample_clamp_indirect = 8; c.caustics_reflective = False
r.use_persistent_data = True; r.use_simplify = True; c.texture_limit_render = '4096' if not CPU else '1024'; r.image_settings.media_type = 'IMAGE'; r.image_settings.file_format = 'OPEN_EXR'; r.image_settings.color_depth = '16'; r.use_motion_blur = not CPU; r.motion_blur_shutter = .5; r.fps = 24
for f in range(*F):
    q = O / f'{"t-" if CPU else ""}{f:03}.exr'
    if q.exists() and not CPU: continue
    S.frame_set(f); s = time.time(); r.filepath = str(q); bpy.ops.render.render(write_still=True); print('SHOT', q.name, round(time.time() - s, 1), flush=True)
