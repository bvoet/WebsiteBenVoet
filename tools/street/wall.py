"""The wall one floor under Collection's shelf, for the wishlist: blender -b -P wall.py -- [spp] [px per mm] [passes]  ->  out/wall/<pass>.exr
plate: the floor you come down through, cut open, and four boards on a plastered wall, each lit from under the one above it. white, black: twelve blank sleeves on the second board (their light, their shine). wallpack.py cuts them up.
The camera looks 7 degrees down from infinity, so every board looks the same and one of them can be repeated. Millimetres, y up, 0 the top of the lowest board; js/wish-wall.js has the same."""
import sys
from pathlib import Path
A = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []; MINE = A[2].split(',') if len(A) > 2 else ['plate', 'white', 'black']
exec((Path(__file__).resolve().parent / 'shelf.py').read_text(encoding='utf8').split('def bay(')[0])
OUT = ROOT / 'work/out/wall'; OUT.mkdir(parents=True, exist_ok=True); WANT = MINE
for o in [o for o in S.objects if o.type == 'LIGHT']: bpy.data.objects.remove(o)
PITCH, N, T, WW = 350, 4, 16, 4800; TOP = N * PITCH; TILT = math.radians(7)
bg.inputs[0].default_value = (1, .9, .76, 1); bg.inputs[1].default_value = .1
def area(x, y, z, sx, sy, e, col, to):
    q = bpy.data.lights.new('a', 'AREA'); q.energy = e; q.color = col; q.shape = 'RECTANGLE'; q.size, q.size_y = sx * mm, sy * mm; o = bpy.data.objects.new('a', q); S.collection.objects.link(o); o.location = (x * mm, z * mm, y * mm); o.rotation_euler = (Vector((to[0] * mm, to[2] * mm, to[1] * mm)) - o.location).to_track_quat('-Z', 'Y').to_euler()
area(0, 900, -3800, 5200, 2600, 26, (1, .9, .76), (0, 700, 0))
pw = M('wallp'); FLAT.add(pw.m); a, b = pw.noise(2.2, 5, .6), pw.noise(60., 6, .65)
pw = pw.set(Base_Color=pw.mix(pw.ramp(a, .3, .75), srgb(164, 148, 124), srgb(124, 111, 92)), Roughness=.9, Normal=pw.bump(pw.math('ADD', a, pw.math('MULTIPLY', b, .35)), .0035))
walnut = wood('walnut', (58, 34, 22), (104, 64, 40), (3, 110, 46), .34, pores=.35); floor = wood('floorw', (92, 58, 34), (150, 100, 62), (3, 60, 46), .4, pores=.4); joist = wood('joist', (74, 50, 32), (112, 80, 52), (3, 50, 46), .7, pores=.5); jend = wood('jend', (84, 58, 38), (122, 88, 58), (60, 60, 60), .8, pores=.6)
dark = M('dark'); FLAT.add(dark.m); dark = dark.set(Base_Color=srgb(16, 12, 9), Roughness=1.)
tube = M('walltube'); FLAT.add(tube.m); tube = tube.set(Base_Color=srgb(255, 236, 200), Emission_Color=(1, .8, .52, 1), Emission_Strength=15.)
X = WW / 2 + 60
pl(pw, -X, -700, 90, X, TOP + 10, 120)
for k in range(N):
    y = k * PITCH; pl(walnut, -X, y - T, 0, X, y, 90); pl(walnut, -X, y - T - 12, -7, X, y + 9, 0)   # the board and the lip the sleeves stand behind
for k in range(1, N + 1):   # a strip of light behind each lip, on the board below
    y = k * PITCH - T; pl(tube, -X, y - 8, 8, X, y - 1, 15)
y = TOP - T; pl(walnut, -X, y, -7, X, y + 34, 90); pl(walnut, -X, y - 12, -7, X, y + 1, 0)   # the beam, the joists in the floor above cut through, its boards and their edge
pl(dark, -X, y + 34, 60, X, y + 214, 70)
x = -X + 40
while x < X: pl(jend, x, y + 34, -4, x + 62, y + 190, 60); x += 420
pl(joist, -X, y + 190, -8, X, y + 204, 60)
x = -X
while x < X: w = 142; pl(floor, x, y + 204, -10, x + w - 2, y + 232, 60); x += w
H_ = 315; CUT = {'plate': [], 'white': [0], 'black': [1]}
def lean(m, x, y0):
    a = math.radians(rnd.uniform(7.2, 8.6)); r_ = rnd.gauss(0, .0022); n = 16; v = []
    for j in range(n + 1):
        for i in range(n + 1): p, q = H_ * i / n, H_ * j / n; w = 1.5 * math.sin(i / n * math.pi) * math.sin(j / n * 2.6); v.append(((x + p - r_ * q) * mm, (6 + q * math.sin(a) + w) * mm, (y0 + q * math.cos(a) + r_ * p) * mm))
    me = bpy.data.meshes.new('l'); me.from_pydata(v, [], [(j * (n + 1) + i, j * (n + 1) + i + 1, (j + 1) * (n + 1) + i + 1, (j + 1) * (n + 1) + i) for j in range(n) for i in range(n)]); me.materials.append(m if not hasattr(m, 'm') else m.m); me.polygons.foreach_set('use_smooth', [True] * n * n); o = bpy.data.objects.new('l', me); S.collection.objects.link(o)
    so_ = o.modifiers.new('t', 'SOLIDIFY'); so_.thickness = 4 * mm; so_.offset = -1; return o
Y0, Y1 = -260, TOP - T + 232; W = WW; cd.type = 'ORTHO'; cd.ortho_scale = W * mm if W > Y1 - Y0 else (Y1 - Y0) * mm; cd.shift_x = cd.shift_y = 0; cd.clip_end = 30
mid = (Y0 + Y1) / 2; cam.location = (0, -8000 * math.cos(TILT) * mm, (mid + 8000 * math.sin(TILT)) * mm); cam.rotation_euler = (math.pi / 2 - TILT, 0, 0)
flush(.0012); print('SHOT set', Y0, Y1, flush=True)
for name in WANT:
    rnd.seed(7); mine = [] if name == 'plate' else [lean(WHITE if name == 'white' else BLACK, -2070 + i * 345 + 15, PITCH) for i in range(12)]
    S.view_settings.view_transform = 'AgX' if name == 'plate' else 'Standard'; S.view_settings.look = 'AgX - Medium High Contrast' if name == 'plate' else 'None'; S.view_settings.exposure = .1 if name == 'plate' else .55 if name == 'white' else .1; r.film_transparent = False
    r.resolution_x, r.resolution_y, r.resolution_percentage = round(W * PPM), round((Y1 - Y0) * math.cos(TILT) * PPM), 100; r.filepath = str(OUT / f'{name}.png'); bpy.ops.render.render(write_still=True); print('SHOT', name, r.resolution_x, r.resolution_y, flush=True)
    for o in mine: bpy.data.objects.remove(o)
