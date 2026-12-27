"""Where the door is in every walk, so a narrow window can keep it in sight: 'aim' in street.json, picture x at 13 moments. run.sh aim -P work/aim.py -- street.json"""
import sys, json, math, re, numpy as np
from pathlib import Path
src = (Path(__file__).resolve().parent / 'walk.py').read_text(encoding='utf8'); ns = {'np': np, 'math': math}; sys.path.insert(0, str(Path(__file__).resolve().parent)); import through
exec(src[src.index('Q = {'):src.index("SIDE = {")], ns); exec(src[src.index('ease = lambda'):src.index('r = S.render')], ns)
D = dict(tuner=(-6.6, 9.3), lab=(-8.25, 14.1), songbook=(-5.13, 14), collection=(-2.4, 14), concerts=(2.3, 14), kana=(5.55, 14), tone=(8.25, 14.1), fretboard=(6.6, 9.35)); out = {}
for w, (keys, *_) in ns['Q'].items():
    t = [k[0] for k in keys]; a = []
    for i in range(13):
        u = i / 12; x, z, yaw = (through.spline(t, [k[j] for k in keys], u, through.of(w)[j - 1] * through.TA) for j in (1, 2, 4)); y = math.radians(yaw); dx, dz = D[w][0] - x, D[w][1] - z
        f = -dx * math.sin(y) + dz * math.cos(y); s = dx * math.cos(y) + dz * math.sin(y); lens = 988 - 88 * ns['ease'](u); p = 800 + lens * s / max(f, .3); k = min(1, max(0, (f - .8) / 1.6)); a.append(round(800 + (min(1500, max(100, p)) - 800) * k))
    out[w] = a
p = Path(sys.argv[sys.argv.index('--') + 1]); j = json.loads(p.read_text()); j['aim'] = out; p.write_text(json.dumps(j)); print('SHOT', out)
