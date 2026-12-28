"""Collection's own shelf in the shop: Ben's bay stands against the left wall just inside the door, out of the picture you come in on, and the camera turns to it.
blender -b walk.blend -P aisle.py -- film from:to:step [spp]   ->  out/aisle/f-<frame>.exr (1600x700; 0 is the page's own view, the last one the shelf)
blender -b walk.blend -P aisle.py -- plate|white|black [spp] [px per mm]   ->  out/aisle/<name>.exr, straight in front of it (needs work/bay.blend: shelf.py -- 64 2 bay)
wfilm from:to:step [spp]: from the shelf round to the wishlist's cabinet, across the aisle (w-<frame>.exr); wroom: from the page's own view to it (r-<frame>.exr, for the way out); wplate|wwhite|wblack: its stills (work/case.blend: shelf.py -- 64 2 case)"""
import bpy, bmesh, sys, math, time, json
from pathlib import Path
from mathutils import Matrix, Vector
W_ = Path(__file__).resolve().parent; sys.path.insert(0, str(W_)); import through; O = W_ / 'out/aisle'; O.mkdir(parents=True, exist_ok=True); S = bpy.context.scene; A = sys.argv[sys.argv.index('--') + 1:]
WHAT = A[0]; FILM = WHAT in ('film', 'wfilm', 'wroom'); SPP = int(A[2 if FILM else 1]) if len(A) > (2 if FILM else 1) else 48; N = through.NB   # it goes on from the walk, at its speed
AT = (-3.36, 14.692, 1.12); D = 2.; W, Y0, Y1, CY = 2.2, -.115, .765, .315   # where the spines' plane is (x, z, the lower board), and the stage of js/record-shelf.js
END = AT[1] + .640; WISH = (-1.27, 14.692, 1.12); WD = 1.95   # the same for the wishlist's cabinet: where the fronts of its sleeves are
# the rack that stands there now goes, as far as the bay reaches, and the one across from it, where the camera backs into: neither is in the picture you come in on
for o in S.objects:
    if o.type != 'MESH' or o.name.split('.')[0] not in ('ply', 'sleeves', 'spines', 'poster1', 'poster2', 'poster3', 'poster4', 'poster5', 'poster0'): continue
    m = o.matrix_world; inv = m.inverted(); bm = bmesh.new(); bm.from_mesh(o.data); bm.verts.ensure_lookup_table(); P = {v: m @ v.co for v in bm.verts}
    fs = [f for f in bm.faces if all((-3.705 < P[v].x < -3.19 or -1.56 < P[v].x < -1.1) and 14.05 < P[v].y < 18.6 and .09 < P[v].z < 2.6 for v in f.verts) and min(P[v].y for v in f.verts) < END]
    if fs:
        g = set(fs) | {e for f in fs for e in f.edges} | {v for f in fs for v in f.verts}
        bmesh.ops.bisect_plane(bm, geom=list(g), plane_co=inv @ Vector((0, END, 0)), plane_no=(inv.to_3x3() @ Vector((0, 1, 0))).normalized(), clear_inner=True); bm.to_mesh(o.data); print('LAP cut', o.name, len(fs))
    bm.free()
# a poster that hangs behind the camera you come in with: from the shelf you'd read its back
o = bpy.data.objects['poster4']; bm = bmesh.new(); bm.from_mesh(o.data); gone = [f for f in bm.faces if all((o.matrix_world @ v.co).y < 14.3 for v in f.verts)]; BACK = [o.matrix_world @ v.co for f in gone for v in f.verts]
bmesh.ops.delete(bm, geom=gone, context='FACES'); bm.to_mesh(o.data); bm.free(); print('LAP poster4', len(gone), 'faces gone')
if WHAT[0] == 'w' and WHAT != 'white':
    with bpy.data.libraries.load(str(W_ / 'case.blend')) as (a, b): b.collections = list(a.collections)
    X = Matrix.Translation((WISH[0], WISH[1], WISH[2])) @ Matrix.Rotation(-math.pi / 2, 4, 'Z')
    for q in b.collections:
        S.collection.children.link(q)
        for o in q.objects: o.matrix_world = X @ o.matrix_world
        q.hide_render = q.name != 'case' and q.name != WHAT
with bpy.data.libraries.load(str(W_ / 'bay.blend')) as (a, b): b.collections = list(a.collections)
X = Matrix.Translation((AT[0], AT[1], AT[2])) @ Matrix.Rotation(math.pi / 2, 4, 'Z')
for q in b.collections:
    S.collection.children.link(q)
    for o in q.objects: o.matrix_world = X @ o.matrix_world
    q.hide_render = q.name != 'bay' and q.name != WHAT
for o in S.objects:
    if o.get('who') or str(o.get('cl', '')).startswith('collection'): o.hide_render = True   # nobody in the way, and the open door neither
def slab(name, mat, vs, faces, uv=None):
    me = bpy.data.meshes.new(name); me.from_pydata(vs, [], faces); me.materials.append(mat); S.collection.objects.link(bpy.data.objects.new(name, me))
    if uv: l = me.uv_layers.new(); [setattr(l.data[i], 'uv', q) for i, q in enumerate(uv)]
# the end of the wall, between the shelf and the street, with a poster on it
x0, x1, z0, z1 = -3.7, -3.375, 13.2, 14.05
slab('end', bpy.data.objects['cream'].data.materials[0], [(x, z, y) for x in (x0, x1) for z in (z0, z1) for y in (.1, 2.62)], [(4, 6, 7, 5), (2, 3, 7, 6), (0, 4, 5, 1), (0, 1, 3, 2)])
P0 = bpy.data.objects['poster3'].data; u_ = [d.uv[:] for d in P0.uv_layers[0].data]; a0, b0, a1, b1 = min(q[0] for q in u_), min(q[1] for q in u_), max(q[0] for q in u_), max(q[1] for q in u_); print('LAP poster', a0, b0, a1, b1)
slab('bill', P0.materials[0], [(x1 + .002, z, y) for z, y in ((13.64, 1.33), (13.98, 1.33), (13.98, 1.81), (13.64, 1.81))], [(0, 1, 2, 3)], [(a0, b0), (a1, b0), (a1, b1), (a0, b1)])
r = S.render; r.engine = 'CYCLES'; c = S.cycles; p = bpy.context.preferences.addons['cycles'].preferences; p.compute_device_type = 'OPTIX'; p.refresh_devices(); c.device = 'GPU'
for d in p.devices: d.use = d.type == 'OPTIX'
c.samples = SPP; c.use_adaptive_sampling = True; c.adaptive_threshold = .03 if FILM else .01; c.use_denoising = True; c.denoiser = 'OPENIMAGEDENOISE'; c.denoising_use_gpu = True; c.max_bounces = 6; c.transparent_max_bounces = 20; c.sample_clamp_indirect = 8; c.blur_glossy = .8; c.caustics_reflective = False
r.use_persistent_data = True; r.use_simplify = True; c.texture_limit_render = '2048'; r.image_settings.media_type = 'IMAGE'; r.image_settings.file_format = 'OPEN_EXR'; r.image_settings.color_depth = '16'; r.use_border = False; r.resolution_percentage = 100; r.film_transparent = False
cam = S.camera; cam.animation_data_clear(); cam.data.animation_data_clear(); cd = cam.data; cd.clip_start = .02
K0 = dict(x=-2.375, z=14.4, h=1.6, yaw=0., lens=900 / 1600 * 36, shift=(700 * .52 - 98 - 350) / 1600)
K1 = dict(x=AT[0] + D, z=AT[1], h=AT[2] + CY, yaw=90., lens=36 * D / W, shift=((Y0 + Y1) / 2 - CY) / W)
K2 = dict(x=WISH[0] - WD, z=WISH[1], h=WISH[2] + CY, yaw=-90., lens=36 * WD / W, shift=K1['shift'])
def between(u): s = through.pace(min(1, max(0, u))); return {n: K1[n] + (K2[n] - K1[n]) * s for n in K1}
def pose(u): return between(u) if WHAT == 'wfilm' else through.turn(K0, K2 if WHAT == 'wroom' else K1, u, 'collection')   # js/turn.js has the same
def aim(k): cam.location = (k['x'], k['z'], k['h']); cam.rotation_euler = (math.pi / 2, 0, math.radians(k['yaw'])); cd.lens = k['lens']; cd.shift_y = k['shift']
if WHAT == 'wfilm': N = 46
if FILM:
    r.resolution_x, r.resolution_y = 1600, 700; r.use_motion_blur = True; r.motion_blur_shutter = .45; r.motion_blur_position = 'CENTER'
    for f in range(-1, N + 1):
        aim(pose(min(1, f / (N - 1))))
        for q, n in ((cam, 'location'), (cam, 'rotation_euler'), (cd, 'lens'), (cd, 'shift_y')): q.keyframe_insert(n, frame=f)
    a, b_, st = (int(v) for v in A[1].split(':'))
    for f in range(a, b_, st):
        q = O / f"{dict(film='f2', wfilm='w', wroom='r')[WHAT]}-{f:02}.exr"
        if q.exists() and 'new' not in A: continue
        s = time.time(); S.frame_set(f); r.filepath = str(q); bpy.ops.render.render(write_still=True); print('SHOT', q.name, round(time.time() - s, 1), flush=True)
else:
    PPM = float(A[2]) if len(A) > 2 else 2.2; r.use_motion_blur = False; aim(K2 if WHAT in ('wplate', 'wwhite', 'wblack') else K1); r.resolution_x, r.resolution_y = round(W * 1000 * PPM), round((Y1 - Y0) * 1000 * PPM); s = time.time(); r.filepath = str(O / f'{WHAT}.exr'); bpy.ops.render.render(write_still=True); print('SHOT', WHAT, r.resolution_x, r.resolution_y, round(time.time() - s, 1), flush=True)
