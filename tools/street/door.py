"""From one shop to the one next door: out through its door, past the front, in again. The doors of both slide.
blender -b walk.blend -P door.py -- a-b[,c-d]|- frames(from:to:step) [spp] [pct] [cpu]   ->  out/walk/<a>-<b>-<frame>.exr; the first and the last frame are the views those pages have.
(the rest is walk.py)
Walks into the shops: the camera goes from where you stand in the street to the spot each tool page shows, the doors slide open for it.
blender -b walk.blend -P walk.py -- shop|- frames(from:to:step) [spp] [pct] [cpu]   ->  out/walk/<shop>-<frame>.exr; the last frame is the page's own view."""
import bpy, sys, math, time, numpy as np
from pathlib import Path
from mathutils import Matrix
ROOT = Path(__file__).resolve().parents[1]; O = ROOT / 'work/out/walk'; O.mkdir(parents=True, exist_ok=True); S = bpy.context.scene
A = sys.argv[sys.argv.index('--') + 1:]; WHO = A[0]; SPP = int(A[2]) if len(A) > 2 else 40; PCT = int(A[3]) if len(A) > 3 else 100; CPU = 'cpu' in A
FPS, N = 30, 54
F0, F1, ST = (int(v) for v in A[1].split(':'))
# where you go: (when, x, z, height, yaw to the left). What opens: thing: (from, to) along its own front, from the street's picture. Who is in the way.
Q = {
 'tuner': ([(0, 0, 0, 2.1, 0), (.42, -1.7, 6.2, 1.85, 22), (.72, -4.9, 9.05, 1.66, 74), (1, -7., 9.35, 1.6, 90)], {'tuner2': (.65, -1.02), 'tuner1': (0, -.83)}, ['watchmaker'], .5),
 'lab': ([(0, 0, 0, 2.1, 0), (.42, -2.8, 7.4, 1.85, 24), (.7, -6.3, 11.7, 1.68, 34), (.86, -7.95, 13.55, 1.62, 8), (1, -8.25, 14.4, 1.6, 0)], {'lab2': (.6, 1.375), 'lab1': (0, -.775)}, ['engineer'], .47),
 'songbook': ([(0, 0, 0, 2.1, 0), (.45, -2.8, 7.8, 1.8, 20), (.78, -5.0, 13., 1.64, 5), (1, -5.175, 14.4, 1.6, 0)], {}, ['reader'], .5),
 'collection': ([(0, 0, 0, 2.1, 0), (.45, -1.4, 7.8, 1.8, 9), (.78, -2.36, 13., 1.64, 1), (1, -2.375, 14.4, 1.6, 0)], {'collection1': (.74, 0)}, ['customer'], .52),
 'concerts': ([(0, 0, 0, 2.1, 0), (.45, 1.1, 7.6, 1.8, -8), (.78, 2.3, 12.9, 1.64, 4), (1, 2.95, 14.35, 1.6, 50)], {}, ['queue0', 'queue1', 'queue2', 'queue3'], .5),
 'kana': ([(0, 0, 0, 2.1, 0), (.45, 3.3, 7.6, 1.8, -20), (.78, 5.62, 13., 1.6, -2), (1, 5.55, 14.5, 1.58, 4)], {'kana2': (0, .74), 'noren3': 'aside', 'noren2': 'aside'}, ['teacher'], .5),
 'tone': ([(0, 0, 0, 2.1, 0), (.42, 2.8, 7.4, 1.85, -24), (.7, 6.3, 11.7, 1.68, -34), (.86, 7.95, 13.55, 1.62, -8), (1, 8.25, 14.4, 1.6, 0)], {'tone1': (.6, -.175), 'tone2': (0, .775)}, ['seller'], .4),
 'fretboard': ([(0, 0, 0, 2.1, 0), (.42, 1.7, 6.2, 1.85, -22), (.72, 4.9, 9.05, 1.66, -74), (1, 7., 9.35, 1.6, -90)], {'fretboard0': (.65, 1.67 + .65), 'fretboard1': (0, .83)}, ['buyer'], .5),
}
SIDE = {'tuner': (0, 1), 'fretboard': (0, -1)}   # which way a front runs, x and z
def spline(t, y, x):   # a cubic through the points that starts and ends at rest
    n = len(t); h = np.diff(t); M = np.zeros((n, n)); d = np.zeros(n); M[0, 0] = M[-1, -1] = 1
    for i in range(1, n - 1): M[i, i - 1], M[i, i], M[i, i + 1] = 1 / h[i - 1], 2 / h[i - 1] + 2 / h[i], 1 / h[i]; d[i] = 3 * ((y[i] - y[i - 1]) / h[i - 1] ** 2 + (y[i + 1] - y[i]) / h[i] ** 2)
    m = np.linalg.solve(M, d); i = min(np.searchsorted(t, x, side='right') - 1, n - 2); i = max(i, 0); u = (x - t[i]) / h[i]
    return y[i] * (2 * u ** 3 - 3 * u ** 2 + 1) + m[i] * h[i] * (u ** 3 - 2 * u ** 2 + u) + y[i + 1] * (3 * u ** 2 - 2 * u ** 3) + m[i + 1] * h[i] * (u ** 3 - u ** 2)
ease = lambda x: (lambda u: u * u * (3 - 2 * u))(min(1, max(0, x)))
r = S.render; r.engine = 'CYCLES'; r.resolution_x, r.resolution_y, r.resolution_percentage = 1600, 900, PCT; c = S.cycles
if CPU: c.device = 'CPU'; r.threads_mode = 'FIXED'; r.threads = 8
else:
    p = bpy.context.preferences.addons['cycles'].preferences; p.compute_device_type = 'OPTIX'; p.refresh_devices(); c.device = 'GPU'
    for d in p.devices: d.use = d.type == 'OPTIX'
c.samples = SPP; c.use_adaptive_sampling = True; c.adaptive_threshold = .03; c.use_denoising = True; c.denoiser = 'OPENIMAGEDENOISE'; c.denoising_use_gpu = not CPU; c.max_bounces = 6; c.transparent_max_bounces = 20; c.sample_clamp_indirect = 8; c.blur_glossy = .8; c.caustics_reflective = False
r.use_persistent_data = True; r.use_simplify = True; c.texture_limit_render = '2048' if not CPU else '512'; r.image_settings.media_type = 'IMAGE'; r.image_settings.file_format = 'OPEN_EXR'; r.image_settings.color_depth = '16'
r.use_border = False; r.use_motion_blur = not CPU; r.motion_blur_shutter = .45; r.motion_blur_position = 'CENTER'; r.fps = FPS
cam = S.camera; cam.animation_data_clear(); cam.data.animation_data_clear()

ROW = ['tuner', 'lab', 'songbook', 'collection', 'concerts', 'kana', 'tone', 'fretboard']
VIA = {   # between the two rooms: (when, x, z, height, yaw to the left)
 'tuner-lab': [(.3, -5.0, 9.4, 1.66, 78), (.56, -5.2, 11.3, 1.66, 34), (.8, -7.5, 12.7, 1.64, 6)],
 'lab-songbook': [(.24, -8.1, 12.8, 1.64, -4), (.5, -6.7, 11.9, 1.66, -8), (.76, -5.25, 12.75, 1.64, 0)],
 'songbook-collection': [(.24, -5.05, 12.75, 1.64, -2), (.5, -3.7, 11.9, 1.66, -6), (.76, -2.4, 12.75, 1.64, 0)],
 'collection-concerts': [(.22, -2.3, 12.75, 1.64, -2), (.5, .3, 11.7, 1.66, -8), (.76, 2.3, 12.8, 1.64, 4)],
 'concerts-kana': [(.24, 2.35, 12.8, 1.64, 6), (.5, 3.9, 11.9, 1.66, -8), (.76, 5.6, 12.85, 1.62, -2)],
 'kana-tone': [(.24, 5.6, 12.8, 1.62, 2), (.5, 6.7, 11.9, 1.66, 8), (.76, 8.1, 12.8, 1.64, 4)],
 'tone-fretboard': [(.2, 7.5, 12.7, 1.64, -6), (.44, 5.2, 11.3, 1.66, -34), (.7, 5.0, 9.4, 1.66, -78)],
}
for w in (VIA if WHO == '-' else WHO.split(',')):
    a_, b_ = w.split('-'); ka, kb = Q[a_][0][-1], Q[b_][0][-1]; ha, hb = Q[a_][3], Q[b_][3]; keys = [(0, *ka[1:]), *VIA[w], (1, *kb[1:])]; t = [k[0] for k in keys]; keep = []
    cam.animation_data_clear(); cam.data.animation_data_clear()
    for f in range(-1, N + 1):
        u = min(1, max(0, f / (N - 1))); x, z, h, yaw = (spline(t, [k[i] for k in keys], u) for i in (1, 2, 3, 4)); q = ease(u); hor = ha + (hb - ha) * q
        cam.location = (x, z, h); cam.rotation_euler = (math.pi / 2, 0, math.radians(yaw)); cam.data.lens = 900 / 1600 * 36; cam.data.shift_y = (700 * hor - 98 - 450) / 1600
        cam.keyframe_insert('location', frame=f); cam.keyframe_insert('rotation_euler', frame=f); cam.data.keyframe_insert('shift_y', frame=f)
    for o in S.objects:
        for s_, side in ((a_, 0), (b_, 1)):
            k = Q[s_][1].get(str(o.get('cl', ''))); dx, dz = SIDE.get(s_, (1, 0))
            if not k: continue
            keep.append((o, o.matrix_world.copy())); o.animation_data_clear()
            for f in range(0, N + 1, 2):
                v = ease((f / (N - 1) - .2) / .34) if side else 1.
                if k == 'aside':
                    a = 1.25 * (ease((f / (N - 1) - .56) / .26) if side else 1 - ease((f / (N - 1) - .3) / .3)); y0 = 2.38; z0 = 13.88; o.matrix_world = Matrix.Translation((0, z0, y0)) @ Matrix.Rotation(a, 4, 'X') @ Matrix.Translation((0, -z0, -y0)); o.keyframe_insert('rotation_euler', frame=f)
                else: s = k[0] + (k[1] - k[0]) * v; o.location = (dx * s, dz * s, 0)
                o.keyframe_insert('location', frame=f)
        if o.get('who') and (o['who'] in Q[a_][2] + Q[b_][2] or o['who'] in ('case', 'red', 'out', 'black', 'late', 'blue', 'him', 'her', 'bike')): o.hide_render = True; keep.append((o, None))
    for f in range(F0, F1, ST):
        q = O / f'{w}-{f:02}.exr'
        if q.exists() and not CPU: continue
        if CPU: q = O / f't-{w}-{f:02}.exr'
        S.frame_set(f); c.samples = SPP if 0 < f < N - 1 else SPP * 3; s = time.time(); r.filepath = str(q); bpy.ops.render.render(write_still=True); print('SHOT', q.name, round(time.time() - s, 1), flush=True)
    for o, m in keep:
        if m is None: o.hide_render = False
        else: o.animation_data_clear(); o.matrix_world = m
