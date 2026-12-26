"""People: an MPFB human, dressed, walking on recorded motion (CMU). Imported by the scenes."""
import bpy, math, sys, importlib
from pathlib import Path
from mathutils import Matrix, Quaternion, Vector
ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'work'))
mp = next(m for m in sys.modules if m.endswith('.mpfb'))
HS = importlib.import_module(mp + '.services.humanservice').HumanService
TS = importlib.import_module(mp + '.services.targetservice').TargetService
DATA = ROOT / 'app/blender-5.2.6-windows-x64/portable/extensions/.user/user_default/mpfb/data'


def asset(kind, name, ext='mhclo'):
    f = [p for p in (DATA / kind).rglob(f'*.{ext}') if p.stem == name]
    assert f, (kind, name)
    return str(f[0])


def human(name, gender=1., age=.55, muscle=.5, weight=.5, height=.45, skin='middleage_asian_male', hair=None, clothes=(), dye=None, eyebrows='eyebrow001'):
    d = TS.get_default_macro_info_dict()
    d.update(gender=gender, age=age, muscle=muscle, weight=weight, height=height, proportions=.55)
    d['race'] = {'asian': 1., 'caucasian': 0., 'african': 0.}
    b = HS.create_human(macro_detail_dict=d)
    b.name = name
    for t in ('l-hand-fingers-distance-decr', 'r-hand-fingers-distance-decr'):  # fingers together
        TS.load_target(b, TS.target_full_path(t), weight=1.)
    rig = HS.add_builtin_rig(b, 'cmu_mb')
    HS.set_character_skin(asset('skins', skin, 'mhmat'), b, skin_type='ENHANCED_SSS')
    parts = [b]
    for kind, n in [('eyes', 'low-poly'), ('eyebrows', eyebrows)] + ([('hair', hair)] if hair else []) + [('clothes', c) for c in clothes]:
        try:
            o = HS.add_mhclo_asset(asset(kind, n), b, asset_type=kind.capitalize(), subdiv_levels=1)
            o.name = f'{name}-{n}'; parts.append(o)
            if kind == 'hair' and dye:  # black hair: the picture only for its strands
                for ms in o.material_slots:
                    t = ms.material.node_tree
                    for x in t.nodes:
                        if x.type == 'BSDF_PRINCIPLED':
                            i = x.inputs['Base Color']; m = t.nodes.new('ShaderNodeMix'); m.data_type = 'RGBA'; m.blend_type = 'MULTIPLY'; m.inputs[0].default_value = 1
                            if i.links: t.links.new(i.links[0].from_socket, m.inputs[6])
                            m.inputs[7].default_value = (*(((c / 255) ** 2.2) * 9 for c in dye), 1); t.links.new(m.outputs[2], i); x.inputs['Roughness'].default_value = .62; x.inputs['Specular IOR Level'].default_value = .25
        except Exception as e:
            print('ASSET', kind, n, repr(e))
    return b, rig or b.parent, parts


class Walk:
    """One stride out of a recording, looped: the ends blended together, the travel taken out."""
    def __init__(s, clip, n=24, still=False):
        bpy.ops.import_anim.bvh(filepath=str(ROOT / f'dl/cmu/{clip}.bvh'), axis_forward='-Z', axis_up='Y', update_scene_fps=False, update_scene_duration=False)
        src = bpy.context.object
        sc = bpy.context.scene
        a = src.animation_data.action
        f0, f1 = (int(v) for v in a.frame_range)
        f0 += 2
        names = [b.name for b in src.data.bones]
        s.rest = {b.name: (src.matrix_world @ b.matrix_local).to_quaternion() for b in src.data.bones}
        s.dir = {b.name: (src.matrix_world.to_3x3() @ (b.tail_local - b.head_local)).normalized() for b in src.data.bones}
        raw = []
        for f in range(f0, f1 + 1):
            sc.frame_set(f)
            raw.append(({k: (src.matrix_world @ src.pose.bones[k].matrix).to_quaternion() for k in names}, (src.matrix_world @ src.pose.bones['Hips'].head).copy(),
                        (src.matrix_world @ src.pose.bones['LeftFoot'].head).copy(), (src.matrix_world @ src.pose.bones['RightFoot'].head).copy()))
        leg = (src.data.bones['LeftUpLeg'].length + src.data.bones['LeftLeg'].length) * src.matrix_world.to_scale().x
        # heel strikes: the left foot furthest in front of the right
        way = (raw[-1][1] - raw[0][1]); way.z = 0; way.normalize()
        gap = [(r[2] - r[3]).dot(way) for r in raw]
        pk = [i for i in range(8, len(gap) - 8) if gap[i] == max(gap[i - 8:i + 9]) and gap[i] > 0]
        if still:  # the end of a clip where he has come to a stop
            way = raw[-1][1] - raw[0][1]; turn = Matrix.Rotation(-math.atan2(way.y, way.x), 4, 'Z').to_quaternion(); s.n, s.stride = 1, 0
            s.frames = [({b: turn @ raw[-1][0][b] for b in names if b not in s.LOOSE}, Vector())]
            s.rest = {k: turn @ v for k, v in s.rest.items()}; s.dir = {k: turn @ v for k, v in s.dir.items()}; bpy.data.objects.remove(src); return
        print('WALK', clip, 'frames', len(raw), 'strikes', pk, 'leg', round(leg, 3))
        i0, i1 = pk[0], pk[1]
        turn = Matrix.Rotation(-math.atan2(way.y, way.x), 4, 'Z').to_quaternion()  # walking along +x
        s.n, s.frames, s.turn = n, [], turn
        def at(u):
            i = int(u); t = u - i
            A, B = raw[i], raw[min(i + 1, len(raw) - 1)]
            return {k: A[0][k].slerp(B[0][k], t) for k in names}, A[1].lerp(B[1], t)
        s.stride = (raw[i1][1] - raw[i0][1]).length / leg
        end, start = at(i1), at(i0)
        for k in range(n):
            u = k / n
            q, h = at(i0 + (i1 - i0) * u)
            # spread the difference between the two ends over the stride
            q = {b: (Quaternion().slerp(start[0][b] @ end[0][b].inverted(), u) @ q[b]) for b in names}
            travel = start[1].lerp(end[1], u)
            off = h - travel
            s.frames.append(({b: turn @ q[b] for b in names if b not in s.LOOSE}, turn @ off / leg))
        s.rest = {k: turn @ v for k, v in s.rest.items()}; s.dir = {k: turn @ v for k, v in s.dir.items()}
        bpy.data.objects.remove(src)

    # hands were hardly recorded: they follow the forearm, and hang half closed (CURL)
    LOOSE = {a + b for a in ('Left', 'Right') for b in ('Hand', 'FingerBase', 'HandIndex1')} | {'LThumb', 'RThumb'}
    # these keep their own rest pose, the limbs are turned to the recording's T-pose first
    OWN = {'Hips', 'LHipJoint', 'RHipJoint', 'LowerBack', 'Spine', 'Spine1', 'Neck', 'Neck1', 'Head', 'LeftFoot', 'RightFoot', 'LeftToeBase', 'RightToeBase', 'LeftShoulder', 'RightShoulder'}

    def onto(s, rig, k, hold=None):
        """Puts frame k on the rig, which faces -y at rest, walking along +x."""
        quats, off = s.frames[k % s.n]
        face = Quaternion((0, 0, 1), math.pi / 2)  # -y to +x
        rig.rotation_mode = 'QUATERNION'
        pb = rig.pose.bones
        world = {}
        for b in rig.data.bones:  # parents come first
            r0 = face @ b.matrix_local.to_quaternion()
            if b.name in quats:
                n = b.name
                al = Quaternion()
                if n not in s.OWN:
                    al = (face @ (b.tail_local - b.head_local).normalized()).rotation_difference(s.dir[n])
                world[n] = quats[n] @ s.rest[n].inverted() @ al @ r0
            elif b.parent:
                p = b.parent
                world[b.name] = world[p.name] @ (p.matrix_local.to_quaternion().inverted() @ b.matrix_local.to_quaternion())
            else:
                world[b.name] = r0
        for b in rig.data.bones:
            p = b.parent
            rest = (p.matrix_local.to_quaternion().inverted() @ b.matrix_local.to_quaternion()) if p else b.matrix_local.to_quaternion()
            w = world[b.name]
            local = rest.inverted() @ ((world[p.name].inverted() @ w) if p else w)
            pb[b.name].rotation_mode = 'QUATERNION'
            pb[b.name].rotation_quaternion = local
            pb[b.name].location = (0, 0, 0)
        for n, q in (hold or {}).items():
            pb[n].rotation_quaternion = pb[n].rotation_quaternion @ q
        L = rig.data.bones
        leg = L['LeftUpLeg'].length + L['LeftLeg'].length
        rig.location = (off.x * leg, off.y * leg, 0)
        bpy.context.view_layer.update()


def ground(parts):
    """The lowest point of the clothes and shoes, so the feet stand on the road."""
    dg = bpy.context.evaluated_depsgraph_get()
    lo = 9
    for o in parts:
        e = o.evaluated_get(dg); m = e.to_mesh()
        if m.vertices:
            lo = min(lo, min((e.matrix_world @ v.co).z for v in m.vertices))
        e.to_mesh_clear()
    return lo



def curl(rig, deg=48, wrist=8):
    """Fingers half closed towards the palm, as a hand hangs."""
    out = {}
    for s in ('Left', 'Right'):
        B = rig.data.bones; f = (B[s + 'HandFinger1'].tail_local - B[s + 'FingerBase'].head_local).normalized(); t = (B[s[0] + 'Thumb'].tail_local - B[s[0] + 'Thumb'].head_local).normalized()
        n = f.cross(t); n = -n if n.z > 0 else n; ax = f.cross(n).normalized()
        for b, d in ((s + 'Hand', wrist), (s + 'HandFinger1', deg), (s[0] + 'Thumb', 14)):
            out[b] = Quaternion((B[b].matrix_local.to_3x3().inverted() @ ax).normalized(), math.radians(d))
    return out


def calm(walk, side, k=.65):
    """An arm that carries something swings less: its bones pulled towards their mean over the stride."""
    for b in (side + 'Arm', side + 'ForeArm'):
        q0 = walk.frames[0][0][b]; q = [f[0][b] if f[0][b].dot(q0) > 0 else -f[0][b] for f in walk.frames]
        m = Quaternion([sum(x[i] for x in q) / len(q) for i in range(4)]).normalized()
        for f, x in zip(walk.frames, q): f[0][b] = x.slerp(m, k)


def bend(rig, bone, deg, ax=(0, 1, 0)):
    """Turns one bone after the pose is on; he faces +x, so round y is forward (minus is up and forward for an arm)."""
    pb = rig.pose.bones[bone]; h = pb.head.copy()
    pb.matrix = Matrix.Translation(h) @ Matrix.Rotation(math.radians(deg), 4, ax) @ Matrix.Translation(-h) @ pb.matrix
    bpy.context.view_layer.update()


def ruffle(o, d=.007):
    """Hair that does not end in a clean line."""
    t = bpy.data.textures.new('hair', 'CLOUDS'); t.noise_scale = .022; m = o.modifiers.new('ruffle', 'DISPLACE'); m.texture = t; m.strength = d * 2; m.mid_level = .5


class Coat:
    """The skirt of a winter coat: round both legs at every height, tight where a leg pushes, late where it follows."""
    N, Z0, Z1, R = 72, 1.06, .53, 16
    def __init__(s, rig, suit):
        s.rig, s.suit = rig, suit
        keep = {g.index for g in suit.vertex_groups if any(k in g.name for k in ('UpLeg', 'Hips', 'HipJoint', 'LowerBack')) or g.name in ('LeftLeg', 'RightLeg')}
        s.ids = [v.index for v in suit.data.vertices if v.groups and max(v.groups, key=lambda g: g.weight).group in keep]
    def shape(s):
        e = s.suit.evaluated_get(bpy.context.evaluated_depsgraph_get()); m = e.to_mesh(); W = e.matrix_world; o = s.rig.location
        p = [W @ m.vertices[i].co - o for i in s.ids]; e.to_mesh_clear(); out = []
        for r in range(s.R):
            z = s.Z0 + (s.Z1 - s.Z0) * r / (s.R - 1); q = [(v.x, v.y) for v in p if abs(v.z + o.z - z) < .035]
            cx, cy = (min(a for a, _ in q) + max(a for a, _ in q)) / 2, (min(b for _, b in q) + max(b for _, b in q)) / 2; row = []
            sup = [max((a - cx) * math.cos(t) + (b - cy) * math.sin(t) for a, b in q) for t in (2 * math.pi * k / s.N for k in range(s.N))]
            for k in range(s.N):  # the hull, from its supporting lines
                t = 2 * math.pi * k / s.N; row.append(min(sup[(k + j) % s.N] / math.cos(2 * math.pi * j / s.N) for j in range(-14, 15)))
            out.append((cx, cy, z, row))
        return out
    def loop(s, shapes):
        n = len(shapes); s.f = []
        for f in range(n):
            rows = []
            for r in range(s.R):
                u = r / (s.R - 1); w = [(0, 1.), (-1, .9 * u), (-2, .6 * u), (-3, .3 * u)]; W = sum(b for _, b in w)
                S = [(shapes[(f + d) % n][r], b / W) for d, b in w]
                rows.append((sum(a[0] * b for a, b in S), sum(a[1] * b for a, b in S), S[0][0][2], [sum(a[3][k] * b for a, b in S) for k in range(s.N)]))
            s.f.append(rows)
    def mesh(s, f, me):
        v = []
        for r, (cx, cy, z, row) in enumerate(s.f[f]):
            u = r / (s.R - 1)
            for k, d in enumerate(row):
                t = 2 * math.pi * k / s.N; d = d + .012 + .022 * u + u * (.009 * math.sin(6 * t + 1.1) + .006 * math.sin(11 * t + 2 + f * .12))
                v.append((cx + d * math.cos(t), cy + d * math.sin(t), z + .012 * u * math.sin(2 * t)))
        if not me.vertices: me.from_pydata(v, [], [(r * s.N + k, r * s.N + (k + 1) % s.N, (r + 1) * s.N + (k + 1) % s.N, (r + 1) * s.N + k) for r in range(s.R - 1) for k in range(s.N)]); [setattr(p, 'use_smooth', True) for p in me.polygons]
        else: me.vertices.foreach_set('co', [c for p in v for c in p]); me.update()
