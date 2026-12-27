"""What the train's windows light up as it goes by: the roofs, the railing, the wires. blender -b street.blend -P glow.py -- [spp] [pct]  ->  out/trainglow.exr"""
import bpy, sys
from pathlib import Path
A = sys.argv[sys.argv.index('--') + 1:]; O = Path(__file__).resolve().parent / 'out'; S = bpy.context.scene
for o in [o for o in bpy.data.objects if o.type == 'LIGHT' or o.name == 'Cube']: bpy.data.objects.remove(o)
for m in bpy.data.materials:
    for n in (m.node_tree.nodes if m.node_tree else ()):
        if n.name.startswith('GAIN'): n.outputs[0].default_value = 0
S.world.node_tree.nodes['Background'].inputs[1].default_value = 0
m = bpy.data.materials.new('trn'); m.use_nodes = True; b = m.node_tree.nodes['Principled BSDF']; b.inputs['Emission Color'].default_value = (.9, .95, .78, 1); b.inputs['Emission Strength'].default_value = 5; b.inputs['Base Color'].default_value = (0, 0, 0, 1)
v, f = [], []
for i in range(-14, 15): x = i * 1.55; k = len(v); v += [(x, 21.97, 10.05), (x + 1.2, 21.97, 10.05), (x + 1.2, 21.97, 11.05), (x, 21.97, 11.05)]; f.append((k, k + 1, k + 2, k + 3))
me = bpy.data.meshes.new('trn'); me.from_pydata(v, [], f); me.materials.append(m); o = bpy.data.objects.new('trn', me); S.collection.objects.link(o); o.visible_camera = False
r = S.render; r.engine = 'CYCLES'; r.resolution_x, r.resolution_y, r.resolution_percentage = 1600, 900, int(A[1]) if len(A) > 1 else 100
p = bpy.context.preferences.addons['cycles'].preferences; p.compute_device_type = 'OPTIX'; p.refresh_devices()
for d in p.devices: d.use = d.type == 'OPTIX'
c = S.cycles; c.device = 'GPU'; c.samples = int(A[0]) if A else 256; c.use_adaptive_sampling = True; c.adaptive_threshold = .02; c.use_denoising = True; c.denoiser = 'OPENIMAGEDENOISE'; c.denoising_use_gpu = True; c.max_bounces = 4; c.transparent_max_bounces = 24; c.sample_clamp_indirect = 4
r.use_simplify = True; c.texture_limit_render = '1024'; r.image_settings.media_type = 'IMAGE'; r.image_settings.file_format = 'OPEN_EXR'; r.image_settings.color_depth = '16'; r.filepath = str(O / 'trainglow.exr'); bpy.ops.render.render(write_still=True); print('SHOT glow')
