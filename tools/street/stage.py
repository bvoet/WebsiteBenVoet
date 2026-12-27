"""The place in a shop where its tool is: the camera turns to it from the view you come in on (js/turn.js). One scene per shop, in work/stage_<shop>.py:
CUT (what goes: names, box), build() (what comes), K0 and K1 (the two ends), D, W, Y0, Y1, CY (how far off the stage's plane is, and the stage itself in metres, y from K1's own zero height AT[2]).
blender -b walk.blend -P stage.py -- <shop> film from:to:step [spp]   ->  out/stage/<shop>/f-<frame>.exr (1600x700)
... look from:to:step [spp]: from there on to a second place, K2, where it has one   ->  l-<frame>.exr
blender -b walk.blend -P stage.py -- <shop> plate|<other name> [spp] [px per mm]   ->  out/stage/<shop>/<name>.exr, straight in front of it"""
import bpy, bmesh, sys, math, time, random
from pathlib import Path
from mathutils import Matrix, Vector
W_ = Path(__file__).resolve().parent; sys.path.insert(0, str(W_)); A = sys.argv[sys.argv.index('--') + 1:]; SHOP, WHAT = A[:2]; F = WHAT in ('film', 'look')
O = W_ / 'out/stage' / SHOP; O.mkdir(parents=True, exist_ok=True); SPP = int(A[3 if F else 2]) if len(A) > (3 if F else 2) else 48; N = 48 if WHAT != 'look' else 36; OLD = set(bpy.context.scene.objects)
from things import *
_s = (W_ / 'onbench.py').read_text(encoding='utf8'); mm = .001; rnd = random.Random(4); exec(_s.split('# ── stuff ──')[1].split("blk = plastic('blk'")[0])
S = bpy.context.scene; blk = plastic('blk', (8, 8, 9), .5)
def cut(names, box_, whole=True):
    """faces of these objects (by the first part of their name) that lie in this box: x0, x1, z0, z1, h0, h1"""
    x0, x1, z0, z1, h0, h1 = box_; out = lambda p: x0 < p.x < x1 and z0 < p.y < z1 and h0 < p.z < h1; tot = 0
    for o in list(OLD):
        if o.type != 'MESH' or (names != '*' and o.name.split('.')[0].rstrip('0123456789') not in names): continue
        m = o.matrix_world; bm = bmesh.new(); bm.from_mesh(o.data); P = {v: out(m @ v.co) for v in bm.verts}
        if whole:   # everything that hangs together goes together
            seen = set(); fs = []
            for v in bm.verts:
                if v in seen: continue
                isl, st = [], [v]; seen.add(v)
                while st:
                    q = st.pop(); isl.append(q)
                    for e in q.link_edges:
                        w = e.other_vert(q)
                        if w not in seen: seen.add(w); st.append(w)
                if all(P[q] for q in isl): fs += isl
            if fs: bmesh.ops.delete(bm, geom=fs, context='VERTS'); bm.to_mesh(o.data); tot += len(fs)
        else:
            fs = [f for f in bm.faces if all(P[v] for v in f.verts)]
            if fs: bmesh.ops.delete(bm, geom=fs, context='FACES'); bm.to_mesh(o.data); tot += len(fs)
        bm.free()
    print('LAP cut', tot)
def frame(k, d):   # x right, y up, z away, as the camera at the end sees it; 0 is the middle of the stage's plane
    y = math.radians(k['yaw'])
    if k['pitch'] < -89: return Matrix(((math.cos(y), -math.sin(y), 0, k['x']), (0, 0, -1, H0), (math.sin(y), math.cos(y), 0, k['z']), (0, 0, 0, 1)))   # it looks straight down: y is what was ahead
    return Fr((k['x'] - math.sin(y) * d, k['z'] + math.cos(y) * d), (math.cos(y), math.sin(y)))
CY = W = Y0 = Y1 = D = 0.; H0 = 0.; HIDE = (); MID = K2 = None
exec(compile((W_ / f'stage_{SHOP}.py').read_text(encoding='utf8'), f'stage_{SHOP}.py', 'exec'))
K0 = dict(x=K0[0], z=K0[1], h=K0[2], yaw=float(K0[3]), pitch=0., lens=900 / 1600 * 36, shift=(700 * K0[4] - 448) / 1600)
DOWN = len(K1) > 3; K1 = dict(x=K1[0], z=K1[1], h=H0 + (D if DOWN else CY), yaw=float(K1[2]), pitch=float(K1[3]) if DOWN else 0., lens=36 * D / W, shift=(((Y0 + Y1) / 2 if MID is None or not F else MID) - CY) / W)
for o in OLD:
    if o.get('who') or str(o.get('cl', '')).startswith(SHOP.split('-')[0]) or o.name.split('.')[0] in HIDE: o.hide_render = True
CUR['X'] = frame(K1, D) if DOWN else frame(K1, D) @ T(0, H0, 0); build(); flush(.0006); print('LAP K1', K1)
for o in S.objects:
    if o in OLD or o.type != 'MESH' or o.library: continue
    bm = bmesh.new(); bm.from_mesh(o.data); bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-6)
    if len(bm.faces) > 1: bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(o.data); bm.free(); o.data.polygons.foreach_set('use_smooth', [True] * len(o.data.polygons)); o.data.set_sharp_from_angle(angle=.7)
r = S.render; r.engine = 'CYCLES'; c = S.cycles; p = bpy.context.preferences.addons['cycles'].preferences; p.compute_device_type = 'OPTIX'; p.refresh_devices(); c.device = 'GPU'
for d in p.devices: d.use = d.type == 'OPTIX'
c.samples = SPP; c.use_adaptive_sampling = True; c.adaptive_threshold = .03 if F else .01; c.use_denoising = True; c.denoiser = 'OPENIMAGEDENOISE'; c.denoising_use_gpu = True; c.max_bounces = 6; c.transparent_max_bounces = 20; c.sample_clamp_indirect = 8; c.blur_glossy = .8; c.caustics_reflective = False
r.use_persistent_data = True; r.use_simplify = True; c.texture_limit_render = '2048'; r.image_settings.media_type = 'IMAGE'; r.image_settings.file_format = 'OPEN_EXR'; r.image_settings.color_depth = '16'; r.use_border = False; r.resolution_percentage = 100; r.film_transparent = False
cam = S.camera; cam.animation_data_clear(); cam.data.animation_data_clear(); cd = cam.data; cd.clip_start = .02
KA, KB = (K1, K2) if WHAT == 'look' else (K0, K1)
def pose(u): t = u * u * u * (u * (6 * u - 15) + 10); return {n: KA[n] + (KB[n] - KA[n]) * t for n in KA}   # js/turn.js has the same
def aim(k): cam.location = (k['x'], k['z'], k['h']); cam.rotation_euler = (math.pi / 2 + math.radians(k['pitch']), 0, math.radians(k['yaw'])); cd.lens = k['lens']; cd.shift_y = k['shift']
LIT = [(q.data, q.data.energy) for q in S.objects if q.type == 'LIGHT' and q.name.startswith('over')]
if F:
    r.resolution_x, r.resolution_y = 1600, 700; r.use_motion_blur = True; r.motion_blur_shutter = .3; r.motion_blur_position = 'CENTER'
    for f in range(-1, N + 1):
        aim(pose(min(1, max(0, f / (N - 1)))))
        for q, e in LIT: q.energy = e * (1 if WHAT == 'look' else min(1, max(0, f / (N - 1) * 1.6 - .1))); q.keyframe_insert('energy', frame=f)   # what lights only the stage comes up on the way: the room you come in on stays as it is
        for q, n in ((cam, 'location'), (cam, 'rotation_euler'), (cd, 'lens'), (cd, 'shift_y')): q.keyframe_insert(n, frame=f)
    a, b_, st = (int(v) for v in A[2].split(':'))
    for f in range(a, b_, st):
        q = O / f"{'l' if WHAT == 'look' else 'f'}-{f:02}.exr"
        if q.exists() and 'new' not in A: continue
        s = time.time(); S.frame_set(f); r.filepath = str(q); bpy.ops.render.render(write_still=True); print('SHOT', q.name, round(time.time() - s, 1), flush=True)
else:
    PPM = float(A[3]) if len(A) > 3 else 2.2; r.use_motion_blur = False; aim(K1 if WHAT != 'far' else K2); r.resolution_x, r.resolution_y = round(W * 1000 * PPM), round((Y1 - Y0) * 1000 * PPM); s = time.time(); r.filepath = str(O / f'{WHAT}.exr'); bpy.ops.render.render(write_still=True); print('SHOT', WHAT, r.resolution_x, r.resolution_y, round(time.time() - s, 1), flush=True)
