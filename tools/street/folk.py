"""Somebody standing about: an MPFB human dressed, posed, and set down as plain meshes in the current frame."""
from lib import *
sys.path.insert(0, str(ROOT / 'work'))
import person as P
POSE = {'stand': [('LeftForeArm', -8), ('RightForeArm', -14), ('Head', 4)], 'pocket': [('LeftArm', 14), ('RightArm', 12), ('LeftForeArm', -34), ('RightForeArm', -30), ('Neck1', 6), ('Head', 8)],
        'browse': [('LowerBack', 9), ('Spine1', 6), ('Neck1', 12), ('Head', 14), ('LeftArm', -28), ('RightArm', -34), ('LeftForeArm', -48), ('RightForeArm', -40)],
        'read': [('Neck1', 14), ('Head', 18), ('LeftArm', -14), ('RightArm', -16), ('LeftForeArm', -84), ('RightForeArm', -80)], 'look': [('Neck1', -6), ('Head', -8), ('RightForeArm', -10)],
        'talk': [('RightArm', -12), ('RightForeArm', -92), ('Head', -2), ('LeftForeArm', -10)], 'reach': [('Neck1', -4), ('Head', -8), ('RightArm', -78), ('RightForeArm', -24), ('LeftArm', 8), ('LeftForeArm', -26)], 'desk': [('LowerBack', 16), ('Spine1', 12), ('Neck1', 14), ('Head', 14), ('RightArm', -46), ('RightForeArm', -26), ('LeftArm', 10), ('LeftForeArm', -30)], 'work': [('LowerBack', 12), ('Spine1', 10), ('Neck1', 18), ('Head', 16), ('LeftArm', -26), ('RightArm', -26), ('LeftForeArm', -72), ('RightForeArm', -76)]}
WALKS = {}
def still(clip):
    if clip not in WALKS: WALKS[clip] = P.Walk(clip, 24, still=True)
    return WALKS[clip]
def dye(o, rgb, k=1.):
    """The garment's own cloth, in another colour."""
    for ms in o.material_slots:
        ms.material = ms.material.copy(); t = ms.material.node_tree
        for x in t.nodes:
            if x.type == 'BSDF_PRINCIPLED':
                i = x.inputs['Base Color']; h = t.nodes.new('ShaderNodeRGBToBW'); m = t.nodes.new('ShaderNodeMix'); m.data_type = 'RGBA'; m.blend_type = 'MULTIPLY'; m.inputs[0].default_value = 1
                if i.links: t.links.new(i.links[0].from_socket, h.inputs[0]); t.links.new(h.outputs[0], m.inputs[6])
                m.inputs[7].default_value = (*(min(8, ((c / 255) ** 2.2) * k) for c in rgb), 1); t.links.new(m.outputs[2], i)
def bake(rig, parts, m4, tag, cl=1):
    dg = bpy.context.evaluated_depsgraph_get(); out = []
    for o in parts:
        e = o.evaluated_get(dg); me = bpy.data.meshes.new_from_object(e, preserve_all_data_layers=True, depsgraph=dg); q = bpy.data.objects.new(f'{tag}-{o.name}', me); S.collection.objects.link(q); q.matrix_world = m4 @ e.matrix_world; q['cl'] = cl; out.append(q)
    for o in [*parts, rig]: bpy.data.objects.remove(o)
    return out
LEGS = [a + b for a in ('Left', 'Right') for b in ('UpLeg', 'Leg', 'Foot')]
def straight(rig, side):
    """Weight on one leg, the other knee a little loose: how people really wait."""
    from mathutils import Quaternion
    for n in LEGS:
        p = rig.pose.bones[n]; p.rotation_mode = 'QUATERNION'; p.rotation_quaternion = p.rotation_quaternion.slerp(Quaternion(), .82)
    P.bend(rig, side + 'UpLeg', -7); P.bend(rig, side + 'Leg', 13)
def someone(name, x, y, z, turn=0, pose='stand', clip='16_33', tilt=0, dyes=None, spread=0, coat=None, loose='Right', **look):
    """turn 0 looks away into the building, 180 out at the street."""
    b, rig, parts = P.human(name, **look); k = still(clip); k.onto(rig, 0, P.curl(rig, 34))
    for bn, d in POSE[pose]: P.bend(rig, bn, d)
    if clip == '16_33': straight(rig, loose)
    if tilt: P.bend(rig, 'LowerBack', tilt, (1, 0, 0)); P.bend(rig, 'Neck1', -tilt, (1, 0, 0))
    for key, (rgb, f) in (dyes or {}).items():
        for o in parts:
            if key in o.name: dye(o, rgb, f)
    for o in parts:
        if 'short0' in o.name: P.ruffle(o)
    if coat:  # a winter coat: the jacket in its colour, the skirt of it hung round the hips
        su = next(o for o in parts if any(k in o.name for k in ('suit', 'sweater'))); bpy.context.view_layer.update(); c_ = P.Coat(rig, su); c_.loop([c_.shape()]); me = bpy.data.meshes.new('coat'); c_.mesh(0, me); me.materials.append(paint(f'wool{coat}', coat, .92, 0, .15, .0006, 300., False)); co = bpy.data.objects.new(f'{name}-coat', me); S.collection.objects.link(co); co.location = rig.location; co.modifiers.new('s', 'SOLIDIFY').thickness = .006; co.modifiers.new('u', 'SUBSURF').render_levels = 1; parts = [*parts, co]
    bpy.context.view_layer.update(); g = P.ground(parts); out = bake(rig, parts, SW @ CUR['X'] @ SW @ Matrix.Translation((x, z, y - g)) @ Matrix.Rotation(math.radians(90 + turn), 4, 'Z'), name); print('SOMEONE', name, flush=True); return out
