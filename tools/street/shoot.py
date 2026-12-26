"""blender -b street.blend -P shoot.py -- mode spp pct [groups] [crop x0,y0,x1,y1]   mode: all (everything at once) | groups | wet | depth"""
import bpy, sys, time, math, json
from pathlib import Path
ROOT = Path(__file__).resolve().parents[1]; O = ROOT / 'work/out'; O.mkdir(exist_ok=True); S = bpy.context.scene
A = sys.argv[sys.argv.index('--') + 1:]; MODE, SPP, PCT = A[0], int(A[1]), int(A[2]); GR = [int(v) for v in A[3].split(',')] if len(A) > 3 and A[3] != '-' else range(10)
for o in [o for o in bpy.data.objects if o.type == 'LIGHT' or o.name == 'Cube']: bpy.data.objects.remove(o)  # Blender's own start-up lamp
r = S.render; r.engine = 'CYCLES'; r.resolution_x, r.resolution_y, r.resolution_percentage = 1600, 900, PCT
p = bpy.context.preferences.addons['cycles'].preferences; p.compute_device_type = 'OPTIX'; p.refresh_devices()
for d in p.devices: d.use = d.type == 'OPTIX'
c = S.cycles; c.device = 'GPU'; c.samples = SPP; c.use_adaptive_sampling = True; c.adaptive_threshold = .02; c.use_denoising = True; c.denoiser = 'OPENIMAGEDENOISE'; c.denoising_use_gpu = True; c.max_bounces = 8; c.transparent_max_bounces = 24; c.sample_clamp_indirect = 12; c.blur_glossy = .6; c.caustics_reflective = False
r.use_persistent_data = True; r.use_simplify = True; c.texture_limit_render = '2048'; r.image_settings.media_type = 'IMAGE'; r.image_settings.file_format = 'OPEN_EXR'; r.image_settings.color_depth = '16'
if len(A) > 4: x0, y0, x1, y1 = (float(v) for v in A[4].split(',')); r.use_border = r.use_crop_to_border = True; r.border_min_x, r.border_max_x, r.border_min_y, r.border_max_y = x0 / 1600, x1 / 1600, 1 - y1 / 900, 1 - y0 / 900
bg = S.world.node_tree.nodes['Background']; sky = bg.inputs[1].default_value
gains = [(m.get('grp', 9), n) for m in bpy.data.materials if m.node_tree for n in m.node_tree.nodes if n.name.startswith('GAIN')]
def go(f): t = time.time(); r.filepath = str(O / f); bpy.ops.render.render(write_still=True); print('SHOT', f, round(time.time() - t, 1), flush=True)
if MODE == 'all':
    import os
    for f in os.environ.get('FRAMES', '0').split(','): S.frame_set(int(f)); go(f'all{os.environ.get("TAG", "")}{"" if f == "0" else "-" + f}.exr')
if MODE == 'groups':
    for g in GR:
        for k, n in gains: n.outputs[0].default_value = float(k == g)
        bg.inputs[1].default_value = sky if g == 0 else 0; go(f'g{g}.exr')
if MODE in ('depth', 'wet'):
    c.samples = 16 if MODE == 'wet' else 1; c.use_adaptive_sampling = False; c.use_denoising = False; c.max_bounces = 0 if MODE == 'depth' else 1; c.pixel_filter_type = 'BOX'; c.filter_width = .01 if MODE == 'depth' else 1.
    for k, n in gains: n.outputs[0].default_value = 0
    bg.inputs[1].default_value = 0
    if MODE == 'wet':
        for m in bpy.data.materials:
            if m.name == 'road': t = m.node_tree; t.links.new(t.nodes['WETMASK'].outputs[0], t.nodes['Material Output'].inputs[0])
    else:
        for o in S.objects:   # you look through a pane, so it isn't what is there
            if o.type == 'MESH' and o.data.materials and o.data.materials[0] and o.data.materials[0].name.split('.')[0] in ('glass', 'paneup'): o.hide_render = True; print('LAP pane', o.name)
        S.view_layers[0].use_pass_z = True; r.image_settings.media_type = 'MULTI_LAYER_IMAGE'; r.image_settings.color_depth = '32'
    go(f'{MODE}.exr')
if MODE == 'rooms':  # inside every shop, seen from its middle, what stands on the pavement left out
    from mathutils import Vector
    r.resolution_x, r.resolution_y = 1600, 700; cam = S.camera; cam.data.lens = 900 / 1600 * 36
    for o in S.objects:
        if o.get('cl') == 1: o.hide_render = True
    Q = json.loads((ROOT / 'work/rooms.json').read_text())
    for i, n in enumerate(Q):
        if len(A) > 3 and A[3] != '-' and str(i) not in A[3].split(','): continue
        (x, z), yaw, h, hor, back = Q[n]; cam.location = (x, z, h); cam.rotation_euler = (math.pi / 2, 0, math.radians(yaw)); cam.data.shift_y = (700 * hor - 350) / 1600; go(f'in-{n}.exr')
