"""The Thinline as a file of its own, for the bench in the guitar shop: blender -b -P axesave.py -- natural   ->  work/axe-natural.blend (metres, axe.py's axes)"""
from pathlib import Path
import sys
src = (Path(__file__).resolve().parent / 'axe.py').read_text(encoding='utf8').split('# ── light: a shop window')[0]; sys.argv += ['', '64', '1200']; exec(compile(src, 'axe.py', 'exec'))
for im in bpy.data.images:
    if im.source == 'GENERATED' or not im.filepath: im.pack()
c = bpy.data.collections.new('axe'); [c.objects.link(o) for o in list(S.objects)]
bpy.data.libraries.write(str(W_ / f'axe-{FIN}.blend'), {c}, fake_user=True, compress=True); print('SHOT saved', len(c.objects), (W_ / f'axe-{FIN}.blend').stat().st_size // 1024, 'KB')
