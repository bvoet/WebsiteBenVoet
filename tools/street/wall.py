"""The wishlist display wall, matching the light plaster and honey-oak back wall of Collection's shop:
blender -b -P wall.py -- [spp] [px per mm] [passes]  ->  out/wall/<pass>.png
plate: top oak trim, three oak display ledges on scanned warm-cream shop plaster under soft overhead light (no LED strips), and oak baseboard.
white, black: twelve oversized blank sleeves on the middle ledge (clean light and subtle paper sheen, no edge bevel).
wallpack.py cuts them up. Millimetres, y up, z away, 0 the top of the lowest board; js/wish-wall.js has the same."""
import sys
from pathlib import Path
A = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
MINE = A[2].split(',') if len(A) > 2 else ['plate', 'white', 'black']
exec((Path(__file__).resolve().parent / 'shelf.py').read_text(encoding='utf8').split('def bay(')[0])
OUT = ROOT / 'work/out/wall'
OUT.mkdir(parents=True, exist_ok=True)
WANT = MINE

for o in [o for o in S.objects if o.type == 'LIGHT']:
    bpy.data.objects.remove(o)

STEP, N, T, LIP, WALL_Z = 355, 3, 18, 9, 52
WW = 12 * STEP
PITCH = 378
TILT = math.radians(4.0)
Y0, Y1 = -168, 1316
X = WW / 2 + 120

# Soft warm shop ambient + directional overhead SUN lamps so every row lights identically and tiles seamlessly.
bg.inputs[0].default_value = (1.0, 0.95, 0.87, 1.0)
bg.inputs[1].default_value = 0.52

def sun_lamp(direction, energy, col, angle_deg):
    q = bpy.data.lights.new('sun', 'SUN')
    q.energy = energy
    q.color = col
    q.angle = math.radians(angle_deg)
    o = bpy.data.objects.new('sun', q)
    S.collection.objects.link(o)
    # Blender SUN shines along local -Z, so align -Z with ray travel vector (in Blender X, Y-depth, Z-up).
    o.rotation_euler = Vector(direction).to_track_quat('-Z', 'Y').to_euler()
    return o

# From above-front-left shining slightly right (+X), into wall (+Y), downward (-Z) -> tight ~28mm downward shadow clear of cut lines.
sun_lamp((0.14, 0.94, -0.30), 2.5, (1.0, 0.96, 0.89), 18)
# Subtle cool fill from the street side.
sun_lamp((-0.50, 0.85, -0.15), 0.22, (0.76, 0.86, 1.0), 60)

# Scanned warm shop plaster matching images/shelf/plate.webp.
# World X wraps 3x over 4.26m (1.42m tile); World Z wraps 1x over 2 rows (2 * 0.378m = 0.756m tile).
def shop_plaster():
    m = M('shop_plaster')
    v = m.world((1 / 1.42, 1 / 1.42, 1 / 0.756))
    t_diff = m.img(ph('plastered_wall_04', 'diff'), False)
    t_rough = m.img(ph('plastered_wall_04', 'rough', 'exr'), True)
    t_disp = m.img(ph('plastered_wall_04', 'disp', 'png'), True)
    for t in (t_diff, t_rough, t_disp):
        t.projection = 'BOX'
        t.projection_blend = 0.15
        m.l(v, t.inputs[0])
    hs = m.n('HueSaturation')
    hs.inputs['Saturation'].default_value = 0.35
    m.l(t_diff.outputs[0], hs.inputs['Color'])
    col = m.mix(1.0, hs.outputs[0], (0.96, 0.91, 0.82, 1.0), 'MULTIPLY')
    ao = m.n('AmbientOcclusion', samples=4)
    ao.inputs['Distance'].default_value = 0.12
    ao_fac = m.math('MULTIPLY', m.ramp(ao.outputs['AO'], 0.3, 0.98, 1.0, 0.0), 0.18)
    col = m.mix(ao_fac, col, srgb(90, 80, 68))
    FLAT.add(m.m)
    return m.set(
        Base_Color=col,
        Roughness=m.ramp(t_rough.outputs[0], 0.0, 1.0, 0.78, 0.95),
        Normal=m.bump(t_disp.outputs[0], 0.0022),
    )

pw = shop_plaster()

# Clean matte/semi-matte sleeve materials (no edge wear, no puffy gloss coat).
def sleeve_card(name, rgb, rough, coat=0.0, coat_rough=0.4):
    m = M(name)
    f = m.noise(320.0, 4, 0.6)
    FLAT.add(m.m)
    return m.set(
        Base_Color=srgb(*rgb),
        Roughness=rough,
        Coat_Weight=coat,
        Coat_Roughness=coat_rough,
        Normal=m.bump(f, 0.00035),
    )

W_CARD = sleeve_card('wcard', (245, 244, 241), 0.72)
B_CARD = sleeve_card('bcard', (0, 0, 0), 0.48, 0.12, 0.40)

# Back plaster wall.
pl(pw, -X, Y0 - 40, WALL_Z, X, Y1 + 40, WALL_Z + 30)

# Top honey-oak cornice trim (uses shelfw from shelf.py so wood matches plate.webp).
pl(shelfw, -X, 1288, 22, X, 1316, WALL_Z)

# Three honey-oak display ledges with slim front lip.
for k in range(N):
    y = k * PITCH
    pl(shelfw, -X, y - T, 0, X, y, WALL_Z)
    pl(shelfw, -X, y - T, -8, X, y + LIP, 0)

# Bottom honey-oak baseboard trim.
pl(shelfw, -X, -168, 24, X, -140, WALL_Z)

def lean(m, x, y0):
    """Oversized 331x331mm sleeve leaning 7.5 deg against the plaster wall so cropping to 315mm stays 8mm inside every edge."""
    a = math.radians(7.5)
    n = 16
    v = []
    for j in range(n + 1):
        for i in range(n + 1):
            p = -8 + 331 * i / n
            q = -8 + 331 * j / n
            w = 0.8 * math.sin(i / n * math.pi) * math.sin(j / n * 2.4)
            v.append((
                (x + p) * mm,
                (6 + q * math.sin(a) + w) * mm,
                (y0 + q * math.cos(a)) * mm,
            ))
    me = bpy.data.meshes.new('l')
    me.from_pydata(
        v,
        [],
        [(j * (n + 1) + i, j * (n + 1) + i + 1, (j + 1) * (n + 1) + i + 1, (j + 1) * (n + 1) + i) for j in range(n) for i in range(n)],
    )
    me.materials.append(m if not hasattr(m, 'm') else m.m)
    me.polygons.foreach_set('use_smooth', [True] * n * n)
    o = bpy.data.objects.new('l', me)
    S.collection.objects.link(o)
    so_ = o.modifiers.new('t', 'SOLIDIFY')
    so_.thickness = 2.8 * mm
    so_.offset = -1
    return o

cd.type = 'ORTHO'
cd.ortho_scale = WW * mm
cd.shift_x = cd.shift_y = 0
cd.clip_end = 30
mid = (Y0 + Y1) / 2
cam.location = (0, -8000 * math.cos(TILT) * mm, (mid + 8000 * math.sin(TILT)) * mm)
cam.rotation_euler = (math.pi / 2 - TILT, 0, 0)

flush(0.0012)
print('SHOT set', WW, Y0, Y1, flush=True)

for name in WANT:
    rnd.seed(7)
    mine = [] if name == 'plate' else [
        lean(W_CARD if name == 'white' else B_CARD, -WW / 2 + i * STEP + 20, PITCH)
        for i in range(12)
    ]
    S.view_settings.view_transform = 'AgX' if name == 'plate' else 'Standard'
    S.view_settings.look = 'AgX - Base Contrast' if name == 'plate' else 'None'
    S.view_settings.exposure = 0.25 if name == 'plate' else -0.30 if name == 'white' else 0.0
    r.film_transparent = False
    r.resolution_x = round(WW * PPM)
    r.resolution_y = round((Y1 - Y0) * math.cos(TILT) * PPM)
    r.resolution_percentage = 100
    r.filepath = str(OUT / f'{name}.png')
    bpy.ops.render.render(write_still=True)
    print('SHOT', name, r.resolution_x, r.resolution_y, flush=True)
    for o in mine:
        bpy.data.objects.remove(o)
