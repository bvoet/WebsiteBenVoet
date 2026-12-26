"""The Tuner's room once more without the hands of its wall clocks, and where each clock is, so the page can turn them.
blender -b walk.blend -P clocks.py [-- list]   ->  out/blank/tuner-53.exr, out/clocks.json: [cx, cy, right x, y, up x, y (per pixel of the 400 px face), dark face, hour, minute, second hand in turns]"""
import bpy, sys, math, random, json
from pathlib import Path
from mathutils import Vector
from bpy_extras.object_utils import world_to_camera_view as see
W = Path(__file__).resolve().parent; S = bpy.context.scene; LIST = 'list' in sys.argv
src = (W / 'art2.py').read_text(encoding='utf8'); B = W / 'art/blank'; B.mkdir(exist_ok=True)
hands = []
for i in range(8):   # the same dice as art2.py
    r = random.Random(90 + i); bg = r.choice([(246, 242, 228), (238, 228, 200), (30, 30, 34), (244, 244, 240)]); h, m, s = r.random() * 12, r.random() * 60, r.random() * 6.28; hands.append((int(sum(bg) < 300), h / 12, m / 60, s / math.tau))
faces = {}
for im in bpy.data.images:
    n = im.name.split('.')[0]
    if n.startswith('face') and n[4:].isdigit(): faces[im.name] = int(n[4:]); 
    if n in faces.values() or (n.startswith('face') and n[4:].isdigit()):
        if im.packed_file: im.unpack(method='REMOVE')
        im.filepath = str(B / f'{n}.png'); im.reload()
print('SHOT faces', faces)
code = (W / 'walk.py').read_text(encoding='utf8').replace("work/out/walk'", "work/out/blank'")
sys.argv = ['x', '--', 'tuner', '53:53:1' if LIST else '53:54:1', '100']; keep = "    for o, m in keep:"
code = code.replace(keep, "    after()\n" + keep, 1)
def after():
    S.frame_set(53); dg = bpy.context.evaluated_depsgraph_get(); cam = S.camera; o0 = cam.matrix_world.translation; out = []; px = lambda p: (lambda q: Vector((q.x * 1600, (1 - q.y) * 900)))(see(S, cam, p))
    mats = {}
    for m in bpy.data.materials:
        if m.node_tree:
            for n in m.node_tree.nodes:
                if n.type == 'TEX_IMAGE' and n.image and n.image.name in faces: mats[m.name] = faces[n.image.name]
    for o in S.objects:
        if o.type != 'MESH' or not any(s.material and s.material.name in mats for s in o.material_slots): continue
        uv = o.data.uv_layers.active.data
        for p in o.data.polygons:
            if len(p.vertices) != 40 or o.material_slots[p.material_index].material.name not in mats: continue
            k = mats[o.material_slots[p.material_index].material.name]; v = [(o.matrix_world @ o.data.vertices[o.data.loops[l].vertex_index].co, uv[l].uv.copy()) for l in p.loop_indices]
            c = sum((a for a, _ in v), Vector()) / 40; R = max(v, key=lambda a: a[1].x)[0] - c; U = max(v, key=lambda a: a[1].y)[0] - c
            q = px(c)
            if not (0 < q.x < 1600 and -20 < q.y < 700) or (c - o0).dot(cam.matrix_world.to_quaternion() @ Vector((0, 0, -1))) < 0: continue
            clear = 0
            for a in range(12):
                t = c + (R * math.cos(a * .5236) + U * math.sin(a * .5236)) * .72; d = (t - o0); hit = S.ray_cast(dg, o0, d.normalized(), distance=d.length + .05); clear += bool(hit[0] and (hit[1] - t).length < .012)
            rx, up = (px(c + R) - q) / 196, (px(c + U) - q) / 196; d, h, m, s = hands[k]
            print('SHOT clock', [round(a) for a in q], k, clear)
            if clear >= 11: out.append([round(a, 4) for a in (*q, *rx, *up)] + [d, round(h, 4), round(m, 4), round(s, 4)])
    (W / 'out/clocks.json').write_text(json.dumps(out)); print('SHOT', len(out))
exec(compile(code, 'walk.py', 'exec'))
