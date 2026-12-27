"""Films the play. blender -b play.blend -P roll.py -- set|film|night from to [spp] [pct] [step]
set: the empty street through the same lens (out/v0.exr). film: every frame of the round, one file each (out/roll/f-0000.exr), those that are there already skipped.
Only the band the people are in: x 0-1600, y BAND of the 900 of the picture."""
import bpy, sys, time, math, os
from pathlib import Path
ROOT = Path(__file__).resolve().parents[1]; O = ROOT / 'work/out'; R = O / 'roll'; R.mkdir(parents=True, exist_ok=True); S = bpy.context.scene
A = sys.argv[sys.argv.index('--') + 1:]; MODE = A[0]; F0, F1 = (int(A[1]), int(A[2])) if len(A) > 2 else (0, 1); SPP = int(A[3]) if len(A) > 3 else 64; PCT = int(A[4]) if len(A) > 4 else 100; STEP = int(A[5]) if len(A) > 5 else 1; TAG = A[6] if len(A) > 6 else 'f'
BAND = (370, 900)
r = S.render; r.engine = 'CYCLES'; r.resolution_x, r.resolution_y, r.resolution_percentage = 1600, 900, PCT
p = bpy.context.preferences.addons['cycles'].preferences; p.compute_device_type = 'OPTIX'; p.refresh_devices()
for d in p.devices: d.use = d.type == 'OPTIX'
c = S.cycles; c.device = 'GPU'; c.samples = SPP; c.use_adaptive_sampling = True; c.adaptive_threshold = .03; c.use_denoising = True; c.denoiser = 'OPENIMAGEDENOISE'; c.denoising_use_gpu = True; c.max_bounces = 6; c.transparent_max_bounces = 20; c.sample_clamp_indirect = 8; c.blur_glossy = .8; c.caustics_reflective = False; c.seed = 1; c.use_animated_seed = False
r.use_persistent_data = True; r.use_simplify = True; c.texture_limit_render = '1024'; r.image_settings.media_type = 'MULTI_LAYER_IMAGE'; r.image_settings.color_depth = '16'; r.image_settings.exr_codec = 'DWAA'
V = S.view_layers[0]; V.use_pass_z = V.use_pass_object_index = True
r.use_motion_blur = True; r.motion_blur_shutter = .4; r.motion_blur_position = 'CENTER'
r.use_border = r.use_crop_to_border = True; r.border_min_x, r.border_max_x, r.border_min_y, r.border_max_y = 0, 1, 1 - BAND[1] / 900, 1 - BAND[0] / 900
def go(f): t = time.time(); r.filepath = str(f); bpy.ops.render.render(write_still=True); print('SHOT', f.name, round(time.time() - t, 1), flush=True)
if MODE == 'set':
    for o in S.objects:
        if o.get('play'): o.animation_data_clear(); o.hide_render = True
    for o in S.objects:
        if o.type == 'LIGHT' and o.data.type != 'SUN': o.animation_data_clear(); o.hide_render = True
    c.samples = max(SPP, 256); S.frame_set(0)
    if os.environ.get('CPU'): c.device = 'CPU'; c.denoising_use_gpu = False; r.threads_mode = 'FIXED'; r.threads = 8
    go(O / f'v0{"" if TAG == "f" else TAG}.exr')
else:
    for f in [int(v) for v in os.environ["FR"].split(",")] if os.environ.get("FR") else range(F0, F1, STEP):
        q = R / f'{TAG}-{f:04}.exr'
        if not q.exists(): S.frame_set(f); go(q)
