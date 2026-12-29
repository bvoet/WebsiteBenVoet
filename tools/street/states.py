"""The same street in another state, everything lit at once. blender -b street.blend -P states.py -- snow|shut|morning spp pct [cpu] [x0,y0,x1,y1]   ->  out/state-<which>.exr
snow: it lies on whatever the sky can see. shut: closing time, the shutters down and the lamps behind them out. morning: a low sun, the neon off."""
import sys, os, time
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent))
import bpy
for o in [o for o in bpy.data.objects if o.type == 'LIGHT' or o.name == 'Cube']: bpy.data.objects.remove(o)
from things import *
A = sys.argv[sys.argv.index('--') + 1:]; MODE, SPP, PCT = A[0], int(A[1]), int(A[2]); CPU = 'cpu' in A
FT = Fr((-6.6, 14), (1, 0)); LT = Fr((-6.6, 7.6), (0, 1)); LL = Fr((-9.9, 14), (1, 0)); RT = Fr((6.6, 14), (1, 0)); RF = Fr((6.6, 10.3), (0, -1))

def snowfall(cover=1.):
    """Snow in every material: where a surface looks up and nothing hangs over it. No geometry, so the picture stays the same picture."""
    for m in bpy.data.materials:
        if not m.node_tree or m.name.startswith(('fuji', 'glass', 'pane', 'line', 'tomare')): continue
        t = m.node_tree; out = next((n for n in t.nodes if n.type == 'OUTPUT_MATERIAL' and n.is_active_output), None)
        if not out or not out.inputs[0].links: continue
        was = out.inputs[0].links[0].from_socket; N = lambda k, **a: (lambda n: ([setattr(n, x, v) for x, v in a.items()], n)[1])(t.nodes.new('ShaderNode' + k)); L = t.links.new
        def mth(op, a, b, c=None):
            n = N('Math', operation=op)
            for i, v in enumerate((a, b, c)):
                if v is None: continue
                if hasattr(v, 'links'): L(v, n.inputs[i])
                else: n.inputs[i].default_value = v
            return n.outputs[0]
        def rmp(v, a, b, lo=0., hi=1.):
            n = N('MapRange', interpolation_type='SMOOTHSTEP'); L(v, n.inputs[0]); [setattr(n.inputs[i + 1], 'default_value', x) for i, x in enumerate((a, b, lo, hi))]; return n.outputs[0]
        g = N('NewGeometry'); xyz = N('SeparateXYZ'); L(g.outputs['True Normal'], xyz.inputs[0])
        ns = N('TexNoise'); ns.inputs['Scale'].default_value = 2.2; ns.inputs['Detail'].default_value = 7; L(g.outputs['Position'], ns.inputs['Vector'])
        fine = N('TexNoise'); fine.inputs['Scale'].default_value = 30.; fine.inputs['Detail'].default_value = 5; L(g.outputs['Position'], fine.inputs['Vector'])
        ao = N('AmbientOcclusion', samples=8, only_local=False); ao.inputs['Distance'].default_value = 5.; up = N('CombineXYZ'); up.inputs[2].default_value = 1.; L(up.outputs[0], ao.inputs['Normal'])
        road = m.name.split('.')[0] == 'road'; pavement = m.name.split('.')[0] in ('paver', 'pave')
        open_ = rmp(ao.outputs['AO'], .07, .17); flat = rmp(xyz.outputs[2], .22, .5)
        thin = rmp(mth('ADD', mth('MULTIPLY', ns.outputs[0], .75), mth('MULTIPLY', fine.outputs[0], .25)), *((.4, .5) if road else (.44, .54) if pavement else (.2, .34)))   # on the road it lies in patches, most of it is walked and driven to water
        k = mth('MULTIPLY', mth('MULTIPLY', open_, flat), thin); k = mth('MULTIPLY', k, cover * (.86 if road else 1.))
        sn = N('BsdfPrincipled'); sn.inputs['Base Color'].default_value = (.78, .82, .88, 1); sn.inputs['Roughness'].default_value = .75; sn.inputs['Subsurface Weight'].default_value = .25; sn.inputs['Subsurface Radius'].default_value = (.03, .03, .035)
        b = N('Bump'); b.inputs['Distance'].default_value = .02; L(mth('ADD', ns.outputs[0], mth('MULTIPLY', k, .8)), b.inputs['Height']); L(b.outputs[0], sn.inputs['Normal'])
        x = N('MixShader'); L(k, x.inputs[0]); L(was, x.inputs[1]); L(sn.outputs[0], x.inputs[2]); L(x.outputs[0], out.inputs[0])
    drifts(); print('SHOT snowed')

def drifts():
    """What lies on an edge you see from below, where no surface looks at you: caps on the signs, the eaves, the machines."""
    from mathutils import noise as nz
    m = bpy.data.materials.new('drift'); m.use_nodes = True; b = m.node_tree.nodes['Principled BSDF']; b.inputs['Base Color'].default_value = (.8, .84, .9, 1); b.inputs['Roughness'].default_value = .7; b.inputs['Subsurface Weight'].default_value = .3; b.inputs['Subsurface Radius'].default_value = (.03, .03, .035)
    def cap(fr, a0, a1, y0, z0, z1, h=.07, y1=None):   # y0 at its front edge, y1 at the back
        y1 = y0 if y1 is None else y1; n = max(4, int((a1 - a0) / .025)); k = 9; v, f = [], []
        for i in range(n + 1):
            for j in range(k + 1):
                p, q = i / n, j / k; a = a0 + (a1 - a0) * p; edge = min(1, min(p * (a1 - a0), (1 - p) * (a1 - a0)) / .06) ** .5 * math.sin(math.pi * min(1, max(0, q * 1.0))) ** .4 if y1 == y0 else min(1, min(p * (a1 - a0), (1 - p) * (a1 - a0)) / .06) ** .5 * min(1, q * 6) ** .5
                w = fr @ Vector((a, 0, 0)); t = h * (.55 + .75 * nz.noise(Vector((w.x * 1.7, w.z * 1.7, y0 * 3))) + .22 * nz.noise(Vector((w.x * 7, w.z * 7, q * 2)))); lip = -.025 * (1 - q) * (1 + nz.noise(Vector((w.x * 4, w.z * 4, 5.))))
                v.append(fr @ Vector((a, y0 + (y1 - y0) * q + max(0, t) * edge - .004, z0 + (z1 - z0) * q + lip)))
        f = [(i * (k + 1) + j, i * (k + 1) + j + 1, (i + 1) * (k + 1) + j + 1, (i + 1) * (k + 1) + j) for i in range(n) for j in range(k)]
        me = bpy.data.meshes.new('drift'); me.from_pydata([(p.x, p.z, p.y) for p in v], [], f); me.materials.append(m); [setattr(q, 'use_smooth', True) for q in me.polygons]; o = bpy.data.objects.new('drift', me); S.collection.objects.link(o)
    CO, CL, KA = FT @ T(2.85), FT @ T(7.6), FT @ T(10.35)
    for fr, a0, a1, y, z0, z1 in ((CO, .05, 2.7, 3.65, -.25, -.01), (CO, .11, 1.75, 6.84, -.17, -.01), (FT, .54, 2.31, 3.53, -.17, -.02), (KA, .61, 2.23, 3.53, -.17, -.02), (CL, .02, 2.73, 3.56, -.21, 0), (LT, .61, 2.65, 3.15, -.25, -.01), (LL, .99, 3.29, 3.15, -.21, 0), (RT, .03, 2.31, 3.13, -.27, -.01), (RF, .05, 2.09, 3.15, -.25, -.01), (CO, 0, 2.75, 7.47, -.07, .5), (CL, 0, 2.75, 7.77, -.07, .5), (LL, 0, 3.3, 9.47, -.07, .5), (RT, 0, 3.3, 10.67, -.07, .5), (CO, 1.8, 2.65, 6.5, -.5, -.05)): cap(fr, a0, a1, y, z0, z1)
    for fr in (FT, KA): cap(fr, -.06, 2.88, 2.6, -.86, -.02, .075, 3.0); cap(fr, -.08, 2.92, 5.48, -.74, 0, .08, 6.16)

def shutters():
    """Rolled steel in front of every shop but the club, each in its own old paint, rusted at the foot."""
    r = random.Random(12)
    def roller(x0, x1, y0, y1, z, rgb, name):
        m = paint(f'roll{name}', rgb, .5, .15, .5); p = .075; v, f = [], []; n = int((y1 - y0) / p * 4)
        for i in range(n + 1):
            y = y0 + (y1 - y0) * i / n; q = (i % 4) / 4; d = .012 * math.sin(math.pi * q * 1.0) if q else -.006; v += [(x0, y, z - d), (x1, y, z - d)]
        put(m, v, [(2 * i, 2 * i + 1, 2 * i + 3, 2 * i + 2) for i in range(n)])
        for a in (x0 - .03, x1): box(steel, a, y0, z - .05, a + .03, y1, z + .03)
        box(steel, x0, y0, z - .03, x1, y0 + .07, z + .02); box(steel, (x0 + x1) / 2 - .08, y0 + .02, z - .045, (x0 + x1) / 2 + .08, y0 + .045, z - .03); box(m, x0 - .03, y1, z - .16, x1 + .03, y1 + .2, z + .04)
    with let(g=9):
        with at(LT): roller(.1, 1.35, .1, 2.4, -.03, (168, 178, 160), 'a'); roller(1.38, 2.6, .1, 2.4, -.03, (168, 178, 160), 'a')
        with at(LL): roller(.1, 1.63, .1, 2.42, -.03, (176, 182, 182), 'b'); roller(1.66, 3.2, .1, 2.42, -.03, (176, 182, 182), 'b')
        with at(FT): roller(.12, .95, .1, 2.3, -.09, (176, 152, 118), 'c'); roller(1.06, 1.87, .1, 2.3, -.09, (176, 152, 118), 'c'); roller(1.98, 2.73, .1, 2.3, -.09, (176, 152, 118), 'c')
        with at(FT @ T(2.85)): roller(.1, 1.36, .1, 2.4, -.05, (110, 142, 178), 'd'); roller(1.39, 2.65, .1, 2.4, -.05, (110, 142, 178), 'd')
        with at(FT @ T(10.35)): roller(.12, 1.37, .1, 2.3, -.17, (186, 166, 136), 'e'); roller(1.5, 2.72, .1, 2.3, -.17, (186, 166, 136), 'e')
        with at(RT): roller(.1, 1.63, .1, 2.42, -.03, (136, 160, 142), 'f'); roller(1.66, 3.2, .1, 2.42, -.03, (136, 160, 142), 'f')
        with at(RF): roller(.1, 1.35, .1, 2.4, -.03, (182, 122, 96), 'g'); roller(1.38, 2.6, .1, 2.4, -.03, (182, 122, 96), 'g')
    flush()
    for m in bpy.data.materials:   # closed shops have their lamps and their signs out: the club, the street and the sky light the rest
        if m.node_tree and m.get('grp', 9) in (1, 2, 3, 4, 6, 7, 8):
            for n in m.node_tree.nodes:
                if n.name.startswith('GAIN'): n.outputs[0].default_value = 0
    for o in list(S.objects):   # hide cloths and foreground props so scrolling shut.avif never drags them up with the slats
        nm = o.name
        if nm.startswith('noren') or str(o.get('cl', '')).startswith('noren'): o.hide_render = True
        elif o.get('cl') == 1 and nm != 'full': o.hide_render = True
        elif nm in ('street_lamp_01.001', 'lantern', 'polec', 'town'): o.hide_render = True
    bm_obj = bpy.data.objects.get('blackm')
    if bm_obj and bm_obj.type == 'MESH':   # strip Kana's hanging lantern caps and wire (in memory only)
        import bmesh
        mw = bm_obj.matrix_world
        bm = bmesh.new()
        bm.from_mesh(bm_obj.data)
        gone = [f for f in bm.faces if all(3.75 <= (mw @ v.co).x <= 4.20 and 13.30 <= (mw @ v.co).y <= 13.70 and 1.55 <= (mw @ v.co).z <= 2.40 for v in f.verts)]
        if gone:
            bmesh.ops.delete(bm, geom=gone, context='FACES')
            bm.to_mesh(bm_obj.data)
            bm_obj.data.update()
        bm.free()

def morning():
    """Seven o'clock: a low sun from behind you, the photographed sky in its morning colours, the neon off and the shops' own lamps on."""
    for m in bpy.data.materials:
        if m.node_tree and not m.name.startswith('fuji'):
            for n in m.node_tree.nodes:
                if n.name.startswith('GAIN'): n.outputs[0].default_value = .8 if m.name.split('.')[0].startswith(('tube', 'daylight')) else .02
        elif m.node_tree:
            for n in m.node_tree.nodes:
                if n.name.startswith('GAIN'): n.outputs[0].default_value = 6.5
    from sky import sky
    sky(0, 0, 1.05, mul=(.74, .9, 1.15), glow=(1., .62, .36), g=.75); mx = [n for n in S.world.node_tree.nodes if n.type == 'MIX' and n.blend_type == 'MIX']
    for n in mx:
        if not n.inputs[6].links: n.inputs[6].default_value = (.95, .98, 1.1, 1); n.inputs[7].default_value = (2.4, 1.75, 1.35, 1)
    l = bpy.data.lights.new('sun', 'SUN'); l.energy = 9.; l.color = (1, .74, .48); l.angle = math.radians(1.); o = bpy.data.objects.new('sun', l); S.collection.objects.link(o)
    d = Vector((float(os.environ.get('SX', -.3)), .9, float(os.environ.get('SZ', -.33)))).normalized(); o.rotation_euler = d.to_track_quat('-Z', 'Y').to_euler()

{'snow': snowfall, 'shut': shutters, 'morning': morning}[MODE]()
if __name__ == '__main__' and not os.environ.get('SAVE'):
    r = S.render; r.engine = 'CYCLES'; r.resolution_x, r.resolution_y, r.resolution_percentage = 1600, 900, PCT; c = S.cycles
    if CPU: c.device = 'CPU'; r.threads_mode = 'FIXED'; r.threads = 6
    else:
        p = bpy.context.preferences.addons['cycles'].preferences; p.compute_device_type = 'OPTIX'; p.refresh_devices(); c.device = 'GPU'
        for d in p.devices: d.use = d.type == 'OPTIX'
    c.samples = SPP; c.use_adaptive_sampling = True; c.adaptive_threshold = .02; c.use_denoising = True; c.denoiser = 'OPENIMAGEDENOISE'; c.denoising_use_gpu = not CPU; c.max_bounces = 8 if not CPU else 5; c.transparent_max_bounces = 24; c.sample_clamp_indirect = 12; c.blur_glossy = .6; c.caustics_reflective = False
    r.use_simplify = True; c.texture_limit_render = '2048' if not CPU else '512'; r.image_settings.media_type = 'IMAGE'; r.image_settings.file_format = 'OPEN_EXR'; r.image_settings.color_depth = '16'
    t = time.time(); r.filepath = str(ROOT / f'work/out/state-{MODE}{"-t" if CPU else ""}.exr'); bpy.ops.render.render(write_still=True); print('SHOT state', MODE, round(time.time() - t, 1), flush=True)
elif os.environ.get('SAVE'): bpy.ops.wm.save_as_mainfile(filepath=str(ROOT / 'work' / os.environ['SAVE']), compress=False)
