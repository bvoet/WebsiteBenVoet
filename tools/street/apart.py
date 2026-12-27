"""One of the two guitars coming apart: blender -b -P apart.py -- <natural|ebony> <frames|test> spp height [first:last].
Pictures 000-047 are it coming apart, from exactly the picture it rests at in your hands (27.5 degrees) to 52; 048-119 are it apart, all round, 5 degrees each.
Same bench, light and camera as axe.py; wider, because it is. Prints where the pieces' names go (out/apart/<finish>.json)."""
import sys, json, os, time, math
from pathlib import Path
A = sys.argv[sys.argv.index('--') + 1:]; FIN_, WHAT_ = A[0], A[1]; LES = FIN_ == 'ebony'; HERE = Path(__file__).resolve().parent
sys.argv = sys.argv[:sys.argv.index('--') + 1] + [FIN_, 'turn:0:0:1', A[2], A[3]]
__file__ = str(HERE / ('lp.py' if LES else 'axe.py')); exec(compile(Path(__file__).read_text(encoding='utf8'), __file__, 'exec'))
from mathutils import Vector
wood = plain('cavity', (150, 104, 60) if not LES else (96, 48, 30), .75); base = plain('pubase', (24, 22, 20), .5); brass = metal('brassy', (190, 156, 90), .32); copper = plain('coil', (70, 26, 16), .35, .5)
def carve_(o, name, pts, y0, y1):
    k = prism(name, pts, y0, y1, wood); k.hide_render = True; b = o.modifiers.new('c', 'BOOLEAN'); b.object = k; b.operation = 'DIFFERENCE'; b.solver = 'EXACT'; b.material_mode = 'TRANSFER'
def mid_(o):
    v = [q.co for q in o.data.vertices]; return Vector([(min(q[i] for q in v) + max(q[i] for q in v)) / 2 / K for i in range(3)]) if v else Vector()
def kind(o): return o.name.split('.')[0]
if not LES:
    carve_(body, 'pocket', rrect(0, 236, 56.8, 102, 5), -6, 16.1)
    for z in (150, 51): carve_(body, 'route', rrect(0, z, 80, 47, 6), -6, 21)
    carve_(body, 'wires', outline([[84, 78], [66, 98], [20, 94], [-30, 90], [-70, 104], [-66, 128], [-20, 128], [30, 116], [78, 110]], 8), -6, 33); body.modifiers.move(3, len(body.modifiers) - 1)
    NECK = {'neck', 'head', 'fret', 'dot', 'nut', 'bullet', 'bush', 'post', 'case', 'shaft', 'collar', 'button', 'pegneck', 'logo', 'text', 'tree', 'stem', 'peg'}
    for z in (150, 51):
        prism('pu', rrect(0, z, 71, 38, 3), 0, 13, base, .8); prism('pu', rrect(0, z, 74, 41, 3), 13, 14.6, brass, .4)
        for q in (-9, 9): prism('pu', rrect(0, z + q, 66, 15, 7), 1, 12.6, copper, 1)
    for x, z in ((103, -6), (118, -55)): lathe('pot', [(0, 0), (12, 0), (12, 9), (10.6, 10.2), (0, 10.2)], (x, .5, z), (0, 1, 0), metal('potcan', (186, 180, 168), .34), 48); prism('pot', rrect(x - 13, z, 9, 14, 1), 3, 4.6, brass)
    prism('pot', [(84, 74), (89, 75.5), (96, 26), (91, 24.5)], 0, 19, brass, .5); prism('pot', [(80, 66), (84, 67), (90, 33), (86, 32)], 8, 17, base, .5)
    # how far each piece goes (mm: across, front to back, up), when it sets off, and where its name stands
    G_ = {'Strings': ((0, -300, 0), 0, (0, -14, 330)), 'Neck': ((0, -205, 16), .1, (24, -4, 560)), 'Knobs': ((0, -235, 0), .16, (118, -12, -55)), 'Pickguard': ((0, -165, 0), .24, (113, -2, 180)), 'Pickups': ((0, -92, 0), .32, (37, 0, 51)), 'Bridge': ((0, -125, 0), .28, (-36, -4, -24)), 'Body': ((0, 0, 0), 1, (-118, 22, -100)), 'Neck plate': ((0, 105, 0), .3, (20, 47, 214))}
    def group(o):
        n, c = kind(o), mid_(o)
        if n in ('string', 'ball'): return 'Strings'
        if n in NECK and c.z > 180 or n in ('screw', 'slot') and c.z > 640: return 'Neck'
        if n in ('gasket', 'nplate', 'tilt') or n in ('screw', 'slot') and c.y > 40: return 'Neck plate'
        if n in ('knob', 'skirt', 'tip') and c.x > 60: return 'Knobs'
        if n in ('g1', 'g2', 'g3', 'slit', 'lever', 'pot'): return 'Pickguard'
        if n in ('pu', 'pole') or n == 'slot' and 30 < c.z and abs(c.x) < 30: return 'Pickups'
        if n in ('plate', 'lip', 'saddle', 'grub', 'inton', 'spring') or n in ('screw', 'slot') and c.z < 12 and abs(c.x) < 36: return 'Bridge'
        if n in ('screw', 'slot') and c.y < 0: return 'Pickguard'
        return 'Body'
else:
    for z in (150, 44): carve_(body, 'route', rrect(0, z, 77, 42.4, 4), -40, 22)
    carve_(body, 'ctlroute', outline([[-26, 66], [-20, 100], [-30, 127], [-60, 134], [-100, 117], [-116, 90], [-112, 66], [-88, 58], [-52, 56]], 8), 18, 70); carve_(body, 'swroute', [(-78 + 22 * math.cos(t), 196 + 22 * math.sin(t)) for t in (k * math.tau / 40 for k in range(40))], 18, 70)
    for z, hh in ((150, 0), (44, 2.5)):
        prism('pu', rrect(0, z, 68, 36, 3), -.4, 7.4, base, .6); prism('pu', rrect(0, z, 70, 38.4, 3), 7.4, 9, brass, .4)
        for x in (-39.6, 39.6): lathe('pu', [(1.2, 0), (1.2, 24), (0, 24)], (x, -6, z), (0, 1, 0), steel, 12); prism('pu', rrect(x, z, 9, 12, 2), 7.4, 9, brass, .3)
    G_ = {'Strings': ((0, -290, 0), 0, (0, -24, 320)), 'Pickguard': ((0, -225, 0), .1, (86, -11, 80)), 'Bigsby B7': ((0, -205, -26), .14, (27, -20, -146)), 'Bridge': ((0, -150, 0), .22, (42, -18, 0)), 'Pickups': ((0, -115, 0), .28, (-45, -8, 150)), 'Knobs and switch': ((0, -95, 0), .34, (-95, -12, 196)), 'Body and neck': ((0, 0, 0), 1, (24, 0, 420)), 'Back plates': ((0, 110, 0), .3, (-100, 59, 118))}
    def group(o):
        n, c = kind(o), mid_(o)
        if n == 'string': return 'Strings'
        if n in ('guard', 'gs'): return 'Pickguard'
        if n in ('ctl', 'swp') or n in ('screw', 'slot') and c.y > 50 and c.z > -170: return 'Back plates'
        if n in ('arm', 'cup', 'spring', 'core', 'hook', 'washer', 'bolt', 'badge') or n == 'slot' and abs(c.x - 41.5) < 1 and -56 < c.z < -54 or c.z < -38 and abs(c.x) < 62 and n not in ('body', 'strap', 'jack', 'jp'): return 'Bigsby B7'
        if n == 'strap' and c.z < -150: return 'Bigsby B7'
        if n in ('chip', 'knurl', 'lever', 'tip', 'speed', 'dial', 'ptr', 'text', 'skirt') and c.z < 260 and c.y < 20: return 'Knobs and switch'
        if n in ('ring', 'pu', 'pole') or n in ('slot', 'screw') and 15 < c.z < 180 and abs(c.x) < 46 and c.y < 0: return 'Pickups'
        if n in ('tom', 'sad', 'ret', 'post', 'wheel', 'cap', 'slot', 'screw', 'rod') and abs(c.z) < 14 and abs(c.x) < 45: return 'Bridge'
        return 'Body and neck'
if LES: wn = body.modifiers.new('w', 'WEIGHTED_NORMAL'); wn.keep_sharp = True; wn.weight = 100   # else the holes bend what the flat back shows
OB = [(o, group(o), o.location.copy()) for o in S.objects if o.parent == RIG and o.type == 'MESH' and not o.hide_render]
from collections import Counter
for g in G_: print('PIECE', g, dict(Counter(kind(o) for o, q, _ in OB if q == g)))
for b_ in body.modifiers:   # what cuts it doesn't move
    pass
ss = lambda t: (lambda q: q ** 3 * (q * (q * 6 - 15) + 10))(min(1, max(0, t)))
def pose(e, deg):
    for o, g, l in OB:
        d, late, _ = G_[g]; k = ss((e * 1.34 - late) / 1.) if e < 1 else 1; o.location = l + Vector(d) * K * k
    RIG.rotation_euler.z = math.radians(-deg)
N1, N2, A0, A1 = 48, 72, 27.5, 52.; ASP = .64
def at(f): return (f / (N1 - 1), A0 + (A1 - A0) * ss(f / (N1 - 1))) if f < N1 else (1, A1 + (f - N1) * 5)
O = HERE / 'out/apart'; O.mkdir(parents=True, exist_ok=True)
(O / f'{FIN_}.json').write_text(json.dumps({g: [[round(a / 1000, 4) for a in n], [round(a / 1000, 4) for a in d], late] for g, (d, late, n) in G_.items()}))
r.resolution_y = HGT; r.resolution_x = int(HGT * ASP / 2) * 2; look(*FULL)
todo = [(f't{f}', f) for f in map(int, os.environ.get('F', '0,24,47,70,96').split(','))] if WHAT_ == 'test' else [(f'{f:03}', f) for f in range(N1 + N2)]
for n, f in todo:
    p_ = O / f'{FIN_}-{n}.png'
    if WHAT_ != 'test' and p_.exists(): continue
    pose(*at(f)); s = time.time(); r.filepath = str(p_); bpy.ops.render.render(write_still=True); print('SHOT', n, round(time.time() - s, 1), flush=True)
