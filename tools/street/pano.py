"""The record shop all round, as light for what stands in it. blender -b walk.blend -P pano.py  ->  out/pano.exr"""
import bpy
from pathlib import Path
S = bpy.context.scene; r = S.render; c = S.cycles
for o in S.objects:
    if o.get('who') or o.get('play'): o.hide_render = True
k = bpy.data.cameras.new('p'); k.type = 'PANO'; k.panorama_type = 'EQUIRECTANGULAR'; k.clip_start = .05; o = bpy.data.objects.new('p', k); S.collection.objects.link(o); o.location = (-2.45, 16.4, 1.35); o.rotation_euler = (1.5708, 0, 0); S.camera = o
r.engine = 'CYCLES'; r.resolution_x, r.resolution_y, r.resolution_percentage = 2048, 1024, 100; r.use_border = False; r.use_motion_blur = False; r.film_transparent = False
p = bpy.context.preferences.addons['cycles'].preferences; p.compute_device_type = 'OPTIX'; p.refresh_devices(); c.device = 'GPU'
for d in p.devices: d.use = d.type == 'OPTIX'
c.samples = 128; c.use_denoising = True; c.denoiser = 'OPENIMAGEDENOISE'; r.image_settings.media_type = 'IMAGE'; r.image_settings.file_format = 'OPEN_EXR'
r.filepath = str(Path(__file__).resolve().parent / 'out/pano.exr'); bpy.ops.render.render(write_still=True)
import numpy as np; i = bpy.data.images.load(r.filepath); a = np.array(i.pixels[:]).reshape(1024, 2048, 4)[..., :3]; print('LUM mean', a.mean((0, 1)), 'max', a.max(), 'median', np.median(a))
r.image_settings.file_format = 'PNG'; i.save_render(r.filepath[:-3] + 'png')
