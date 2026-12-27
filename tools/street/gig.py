"""Photographs of a stage for the bills in Concerts: an empty one before the show, or the backs of a crowd. Nobody in particular. blender -b -P gig.py -- [spp] [names] [pct]  ->  out/gig/<name>.png
x right, y up, z away from you, metres."""
import sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent))
import bpy, bmesh
for o in list(bpy.data.objects): bpy.data.objects.remove(o)
from things import *
A = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []; SPP = int(A[0]) if A else 64; ONLY = A[1].split(',') if len(A) > 1 and A[1] != 'all' else None; PCT = int(A[2]) if len(A) > 2 else 100
O = ROOT / 'work/out/gig'; O.mkdir(parents=True, exist_ok=True)
w_ = bpy.data.worlds.new('w'); S.world = w_; w_.use_nodes = True; w_.node_tree.nodes['Background'].inputs[0].default_value = (.5, .6, .9, 1); w_.node_tree.nodes['Background'].inputs[1].default_value = .004
r = S.render; r.engine = 'CYCLES'; p_ = bpy.context.preferences.addons['cycles'].preferences; p_.compute_device_type = 'OPTIX'; p_.refresh_devices()
for d in p_.devices: d.use = d.type == 'OPTIX'
c = S.cycles; c.device = 'GPU'; c.samples = SPP; c.use_denoising = True; c.denoiser = 'OPENIMAGEDENOISE'; c.denoising_use_gpu = True; c.max_bounces = 5; c.volume_bounces = 1; c.sample_clamp_indirect = 4; c.sample_clamp_direct = 30
r.image_settings.media_type = 'IMAGE'; r.image_settings.file_format = 'PNG'; r.image_settings.color_depth = '16'; S.view_settings.view_transform = 'AgX'; S.view_settings.look = 'AgX - High Contrast'; S.view_settings.exposure = .8
cd = bpy.data.cameras.new('c'); cam = bpy.data.objects.new('c', cd); S.collection.objects.link(cam); S.camera = cam; cd.sensor_fit = 'VERTICAL'; cd.sensor_height = 36
pt = lambda x, y, z: Vector((x, z, y))
def spot(at_, to, e, deg, soft=.25, size=.06, haze=1.):
    q = bpy.data.lights.new('s', 'SPOT'); q.energy = e; q.spot_size = math.radians(deg); q.spot_blend = soft; q.shadow_soft_size = size; o = bpy.data.objects.new('s', q); S.collection.objects.link(o); o.location = pt(*at_); o.rotation_euler = (pt(*to) - o.location).to_track_quat('-Z', 'Y').to_euler()
def haze(d, z0=-6., z1=14.):
    m = bpy.data.materials.new('haze'); m.use_nodes = True; t = m.node_tree; t.nodes.clear(); v = t.nodes.new('ShaderNodeVolumePrincipled'); v.inputs['Density'].default_value = d; v.inputs['Anisotropy'].default_value = .35; n = t.nodes.new('ShaderNodeTexNoise'); n.inputs['Scale'].default_value = .55; n.inputs['Detail'].default_value = 4; g = t.nodes.new('ShaderNodeNewGeometry'); k = t.nodes.new('ShaderNodeMapRange'); k.inputs[1].default_value, k.inputs[2].default_value, k.inputs[3].default_value, k.inputs[4].default_value = .3, .7, d * .35, d * 1.6
    t.links.new(g.outputs['Position'], n.inputs['Vector']); t.links.new(n.outputs[0], k.inputs[0]); t.links.new(k.outputs[0], v.inputs['Density']); q = t.nodes.new('ShaderNodeOutputMaterial'); t.links.new(v.outputs[0], q.inputs['Volume']); me = bpy.data.meshes.new('h'); a, b = -9, 9
    me.from_pydata([(x, z, y) for x in (a, b) for y in (-.02, 9) for z in (z0, z1)], [], [(0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)]); me.materials.append(m); bm = bmesh.new(); bm.from_mesh(me); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bm.to_mesh(me); bm.free(); S.collection.objects.link(bpy.data.objects.new('h', me)); c.volume_step_rate = 2
def look(at_, to, lens, f=None, focus=None):
    cam.location = pt(*at_); cam.rotation_euler = (pt(*to) - cam.location).to_track_quat('-Z', 'Y').to_euler(); cd.lens = lens; cd.dof.use_dof = bool(f)
    if f: cd.dof.aperture_fstop = f; cd.dof.focus_distance = (pt(*(focus or to)) - cam.location).length
board = paint('board', (26, 24, 24), .3, 0, .5, .0008, 30.); drape = paint('drape', (16, 14, 16), .9, 0, 0, streak=False); bell = paint('bell', (190, 150, 70), .22, 1., .2, streak=False); red_ = paint('drumred', (120, 20, 18), .18, .2, .1, streak=False, coat=.8)
def stage(back=7.):
    for i in range(30): box(board, -4.5 + i * .3 + .002, -.04, -7, -4.5 + (i + 1) * .3 - .002, 0, back)
    n = 160; v = [(-7 + 14 * i / n, y, back + .12 * math.sin(i * .9) + .05 * math.sin(i * 2.3)) for i in range(n + 1) for y in (0, 7)]; put(drape, v, [(2 * i, 2 * i + 2, 2 * i + 3, 2 * i + 1) for i in range(n)])
def mic(x, z, h=1.52, boom=0.):
    cyl(blackm, (x, 0, z), (x, .025, z), .14, 40); cyl(chrome, (x, .02, z), (x, h - .1, z), .011, 16); cyl(blackm, (x, .86, z), (x, 1., z), .018, 16); a = Vector((x, h - .1, z + .01)); b = Vector((x, h + .035, z - .12)); u = (b - a).normalized(); cyl(blackm, tuple(a), tuple(a + u * .03), .02, 16)
    tube(blackm, [tuple(a + u * .02), tuple(a + u * .09), tuple(a + u * .15)], .0155, 18); cyl(steel, tuple(a + u * .15), tuple(a + u * .158), .025, 24)
    n = 14; k = 24; o = a + u * .178; q = u.to_track_quat('Z', 'Y'); v = [tuple(o + q @ Vector((.0255 * math.sin(math.pi * i / n) * math.cos(2 * math.pi * j / k), .0255 * math.sin(math.pi * i / n) * math.sin(2 * math.pi * j / k), .0265 * math.cos(math.pi * i / n)))) for i in range(n + 1) for j in range(k)]; put(mesh_, v, [(i * k + j, i * k + (j + 1) % k, (i + 1) * k + (j + 1) % k, (i + 1) * k + j) for i in range(n) for j in range(k)])
    tube(rubber, [tuple(a), (x + .02, h - .2, z + .06), (x + .03, 1., z + .03), (x + .03, .4, z + .03), (x + .1, .012, z + .05), (x + .5, .008, z - .3), (x + .9, .008, z + .2), (x + 1.8, .008, z + .4), (x + 3, .008, z + 1.2)], .0045, 8)
def grille():
    m = M('mesh'); v = m.n('TexVoronoi'); v.inputs['Scale'].default_value = 620.; m.l(m.world(1.), v.inputs['Vector']); return m.set(Base_Color=srgb(170, 170, 172), Metallic=1., Roughness=.3, Normal=m.bump(v.outputs[0], .0014))
mesh_ = grille()
def deck(m, p, y0, y1):   # an outline seen from above, given some thickness
    n = len(p); put(m, [(x, y0, z) for x, z in p] + [(x, y1, z) for x, z in p], [tuple(range(n)), tuple(range(2 * n - 1, n - 1, -1))] + [(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)])
def drum(m, x, y, z, ra, d, rx=0., rz=0.):
    with at(T(x, y, z) @ Rt('X', rx) @ Rt('Z', rz)):
        cyl(m, (0, 0, 0), (0, d, 0), ra, 56); cyl(ivory, (0, d, 0), (0, d + .004, 0), ra * .985, 56); cyl(ivory, (0, -.004, 0), (0, 0, 0), ra * .985, 56)
        for q in (-.002, d + .002): tube(chrome, [((ra + .004) * math.cos(a), q, (ra + .004) * math.sin(a)) for a in (i * math.pi / 28 for i in range(57))], .008, 8)
        for i in range(8): a = i * math.pi / 4; cyl(chrome, ((ra + .012) * math.cos(a), .02, (ra + .012) * math.sin(a)), ((ra + .012) * math.cos(a), d - .02, (ra + .012) * math.sin(a)), .005, 8)
def cymbal(x, y, z, ra, tip=12, turn=0):
    cyl(chrome, (x, .3, z), (x, y, z), .01, 12); [cyl(chrome, (x, .34, z), (x + .3 * math.cos(a), .01, z + .3 * math.sin(a)), .008, 8) for a in (.3, 2.4, 4.5)]
    with at(T(x, y, z) @ Rt('Y', turn) @ Rt('X', tip)):
        P_ = [(.002, .03), (.03, .028), (.05, .012), (ra * .6, .005), (ra, -.012)]; n = 72; put(bell, [(q * math.cos(2 * math.pi * i / n), y_, q * math.sin(2 * math.pi * i / n)) for i in range(n) for q, y_ in P_], [(i * 5 + j, ((i + 1) % n) * 5 + j, ((i + 1) % n) * 5 + j + 1, i * 5 + j + 1) for i in range(n) for j in range(4)])
# ── the pictures ──
def p_mic(): stage(); mic(0, 0); haze(.05); spot((1.1, 3.6, 2.4), (0, 1.4, 0), 1500, 14); spot((-1.6, 5.2, 4.5), (0, 1.2, 0), 3600, 12); spot((2.2, 5., 5), (.2, 0, -.2), 1300, 13); spot((-2.5, 3.2, -3.5), (0, 1.5, 0), 90, 14); look((.25, 1.22, -2.15), (.02, 1.18, 0), 50, 2., (0, 1.5, -.1))
def p_amps():
    stage(4.2)
    for i, x in enumerate((-1.72, -.86, 0., .86)):
        for j in range(2): amp(x, .02 + j * .76, 2.2, .8, .74, .36, (0, 0, 2, 0)[i], False)
        amp(x + .04, 1.55, 2.24, .72, .28, .26, (0, 0, 2, 0)[i], True)
    with at(T(.34, .46, 1.62) @ Rt('X', 14) @ Rt('Z', -3)): guitar('l', (30, 26, 25), None, None, ivory)
    haze(.045); spot((-2.6, 5.2, 4.1), (-.4, .4, .6), 3200, 20); spot((2.4, 5.2, 4.1), (.6, .2, .4), 3000, 20); spot((0, 5.4, 4.1), (0, 0, -.6), 2200, 16); spot((-3, 4.6, -2.5), (.2, .9, 2), 1100, 24); look((-.35, .95, -2.4), (.02, 1.3, 2.2), 38)
def p_beams():
    stage(8.); cyl(alu, (-4, 5.2, 6), (4, 5.2, 6), .03); cyl(alu, (-4, 5.6, 6), (4, 5.6, 6), .03)
    for i in range(9):
        x = -3.2 + i * .8; cyl(blackm, (x, 5.0, 5.95), (x, 4.75, 5.8), .11, 20); spot((x, 4.74, 5.78), (x * 2.3, -.5 + .28 * abs(i - 4), -1), 7000, 6.5, .15, .03)
    for i in range(5): spot((-2.4 + i * 1.2, .15, 6.4), (-3.4 + i * 1.7, 7, 3.4), 4500, 6, .15, .03)
    haze(.075); mic(0, 3.2); mic(-1.5, 3.8); look((0, 1.1, -3.6), (0, 2.6, 6), 30)
def p_piano():
    stage(); o = [(0, 0), (1.46, 0), (1.46, .55), (1.42, .95), (1.2, 1.25), (1.02, 1.5), (.93, 1.85), (.74, 2.1), (.42, 2.16), (.12, 2.04), (0, 1.8)]; s = [(x, z) for x, z in smooth(o, 5)]; bl = paint('grand', (9, 9, 10), .06, 0, 0, streak=False, coat=1.)
    with at(T(-.62, 0, .1) @ Rt('Y', 24)):
        deck(bl, s, .66, .98); deck(gold, [(.07 + x * .9, .3 + z * .82) for x, z in s], .981, .984); box(bl, 0, .62, -.28, 1.46, .74, .1); box(bl, 0, .74, -.28, .05, .9, .1); box(bl, 1.41, .74, -.28, 1.46, .9, .1)
        for i in range(52): box(ivory, .06 + i * .0258, .74, -.26, .06 + (i + .94) * .0258, .757, -.1)
        for i in range(51):
            if i % 7 in (0, 1, 3, 4, 5): box(blackg, .06 + (i + .66) * .0258, .757, -.2, .06 + (i + 1.24) * .0258, .769, -.1)
        box(bl, .3, .98, .12, 1.16, 1.2, .14)
        with at(T(0, .99, 0) @ Rt('Z', 38)): deck(bl, [(x, z) for x, z in s], 0, .022)
        cyl(bl, (1.3, .98, .9), (1.02, 1.79, .9), .011, 10)
        for x, z in ((.12, .06), (1.34, .06), (.5, 1.8)): cyl(bl, (x, .06, z), (x, .68, z), .055, 20); cyl(gold, (x, 0, z), (x, .06, z), .035, 16)
        box(blackg, .44, .44, -.86, 1.06, .52, -.5); [cyl(bl, (x, 0, z), (x, .46, z), .02, 10) for x in (.5, 1.) for z in (-.8, -.56)]
    haze(.05); spot((-.4, 5.6, .9), (.2, .5, .6), 2600, 26); spot((3., 5., 5.5), (.2, .6, .6), 2600, 18); spot((-3.4, 2.6, -3), (.1, .9, .4), 260, 22); look((-1.15, 1.5, -3.2), (.22, 1.12, .6), 40)
def p_chair():
    stage(); prop('wooden_stool_01', 'wooden_stool_01', (.42, 0, .25), .4, 1.) if False else None
    for x in (-.2, .2):
        for z in (-.2, .2): cyl(walnut, (x * 1.12, 0, z * 1.12 + .3), (x, .45, z + .3), .017, 10)
        cyl(walnut, (x, .45, .5), (x * .96, .92, .58), .016, 10)
    for y in (.62, .75, .88): tube(walnut, [(-.195, y, .53 + (y - .62) * .17), (0, y + .012, .56 + (y - .62) * .17), (.195, y, .53 + (y - .62) * .17)], .014, 10)
    for y in (.16, .26): [cyl(walnut, a, b, .009, 8) for a, b in (((-.215, y, .08), (.215, y, .08)), ((-.215, y, .08), (-.215, y, .52)), ((.215, y, .08), (.215, y, .52)))]
    box(rosew, -.225, .45, .08, .225, .475, .53)
    with at(T(.02, .69, .24) @ Rt('X', 15) @ Rt('Z', 4)): guitar('a', (196, 134, 70), (90, 44, 22))
    mic(-.62, -.05, 1.28); haze(.045); spot((.4, 5.4, 1.4), (0, .5, .3), 2100, 17); spot((-2.6, 4.6, 5), (0, .6, .3), 1700, 15); spot((2.4, 2.6, -3), (0, .8, .3), 150, 18); look((.5, 1.12, -2.75), (-.08, .86, .25), 45, 4.)
def p_drums():
    stage(); drum(red_, 0, .29, -.1, .28, .42, 90); drum(red_, -.2, .78, .02, .165, .22, -14); drum(red_, .2, .78, .02, .165, .22, -14); drum(red_, .62, .3, .62, .205, .4); drum(chrome, -.42, .6, .62, .18, .14, -5); cyl(chrome, (-.42, 0, .62), (-.42, .6, .62), .012); [cyl(chrome, (.62 + .21 * math.cos(a), 0, .62 + .21 * math.sin(a)), (.62 + .21 * math.cos(a), .5, .62 + .21 * math.sin(a)), .008, 8) for a in (0, 2.1, 4.2)]
    cymbal(-.72, 1.28, .3, .23, -14); cymbal(.68, 1.34, .28, .26, -16, 8); cymbal(-.82, .92, .62, .18, 0); cymbal(1.02, 1.05, .72, .28, -10); cyl(chrome, (-.2, .3, .1), (0, .72, .1), .012); cyl(chrome, (.2, .3, .1), (0, .72, .1), .012); cyl(blackm, (0, 0, 1.05), (0, .48, 1.05), .02); cyl(rubber, (0, .48, 1.05), (0, .56, 1.05), .18, 30)
    haze(.05); spot((-2., 5.2, 5), (0, .5, .3), 2800, 17); spot((2., 5.2, 5), (0, .5, .3), 2800, 17); spot((0, 5.6, .4), (0, .3, .3), 1100, 26); spot((-2.6, 2.4, -4), (0, .7, 0), 190, 18); look((.5, 1.25, -3.), (.06, .78, .3), 42)
def p_guitar():
    stage(); lamp_ = None
    with at(T(0, .52, .2) @ Rt('X', 9) @ Rt('Y', -16) @ Rt('Z', -3)): guitar('s', (22, 21, 22), None, maple, ivory)
    for x in (-.14, .14): cyl(blackm, (x, 0, -.02), (0, .5, .34), .012, 10)
    cyl(blackm, (0, 0, .62), (0, .95, .3), .012, 10); haze(.04); spot((-1.9, 4., 3.4), (0, .6, .2), 1500, 16); spot((1.7, 2.2, -1.2), (0, .7, .2), 120, 26); spot((2.4, 4.6, 4), (0, .8, .2), 900, 14); look((-.42, .82, -1.35), (.0, .76, .2), 48, 3.5)
def p_lamp():
    stage(); cyl(gold, (0, 0, 0), (0, .03, 0), .15, 40); cyl(gold, (0, .03, 0), (0, 1.55, 0), .012, 16); sh = lamp('shade', (255, 214, 150), 3.2); n = 48; put(sh, [(q * math.cos(2 * math.pi * i / n), y, q * math.sin(2 * math.pi * i / n)) for i in range(n) for q, y in ((.25, 1.42), (.15, 1.74))], [(2 * i, 2 * ((i + 1) % n), 2 * ((i + 1) % n) + 1, 2 * i + 1) for i in range(n)]); quadb = lamp('bulb', (255, 226, 170), 60.); cyl(quadb, (0, 1.52, 0), (0, 1.6, 0), .03, 12)
    mic(.75, .35); haze(.055); spot((2.4, 5.2, 5.5), (.3, 0, .2), 1500, 14); look((.1, 1.15, -3.), (.22, 1.02, 0), 45, 4.)
def p_crowd():
    import folk; stage(9.); folk.POSE['cheer'] = [('LeftArm', -140), ('RightArm', -150), ('LeftForeArm', -24), ('RightForeArm', -18), ('Head', -8)]; folk.POSE['one'] = [('RightArm', -155), ('RightForeArm', -14), ('LeftForeArm', -10), ('Head', -8)]; q = random.Random(9); BL = dict(clothes=('male_casualsuit01', 'shoes02')); kinds = []
    for i, (pose, sk, ha, g, h) in enumerate((('look', 'young_asian_male', 'short02', 1., .55), ('one', 'young_asian_male', 'short03', 1., .5), ('look', 'young_asian_female', 'long01', 0., .5), ('cheer', 'young_asian_male', 'short01', 1., .6), ('look', 'young_asian_female', 'bob01', 0., .45), ('stand', 'middleage_asian_male', 'short04', 1., .5))):
        kinds.append(folk.someone(f'k{i}', 0, 0, 0, 0, pose, skin=sk, hair=ha, gender=g, height=h, dye=(14, 12, 12), **BL))
    base = [[(o.data, o.matrix_world.copy()) for o in k] for k in kinds]
    for k in kinds: [bpy.data.objects.remove(o) for o in k]
    for row in range(9):
        for i in range(13):
            k = q.choice((0, 0, 1, 2, 2, 3, 4, 4, 5)); x = (i - 6 + (row % 2) * .5 + q.uniform(-.14, .14)) * .56; z = -1.7 + row * .62 + q.uniform(-.1, .1); m = Matrix.Translation((x, z, q.uniform(-.06, .03))) @ Matrix.Rotation(q.uniform(-.25, .25), 4, 'Z')
            for me, w in base[k]: o = bpy.data.objects.new('p', me); S.collection.objects.link(o); o.matrix_world = m @ w
    for i in range(7): spot((-3 + i, 4.6 + .3 * (i % 2), 7.6), ((-3 + i) * 1.8, .4, -2), 4200, 9, .2, .04)
    for x in (-1.6, 1.6): spot((x, 3.4, 7.8), (x * .4, 1.4, -3), 2600, 26, .5, .1)
    haze(.085); look((0, 1.98, -3.6), (0, 2.35, 5), 34)
PICS = {k[2:]: v for k, v in list(globals().items()) if k.startswith('p_') and callable(v)}
for name, fn in PICS.items():
    if ONLY and name not in ONLY: continue
    for o in list(S.objects):
        if o != cam: bpy.data.objects.remove(o)
    CUR['X'] = Matrix.Identity(4); t = time.time(); fn(); flush(.0015); r.resolution_x, r.resolution_y, r.resolution_percentage = 1000, 1200, PCT; r.filepath = str(O / f'{name}.png'); bpy.ops.render.render(write_still=True); print('SHOT', name, round(time.time() - t, 1), flush=True)
