"""The pack's PNGs to what the page loads. python publish.py <repo> [lights depth sheets rooms json]"""
import sys, json
from pathlib import Path
from PIL import Image, ImageFilter
from concurrent.futures import ThreadPoolExecutor
D = Path(__file__).resolve().parent / 'out'; P = D / 'png'; T = Path(sys.argv[1]) / 'images/street'; W = sys.argv[2:] or ['lights', 'depth', 'sheets', 'rooms', 'json']
def light(g):
    im = Image.open(P / f'light-{g}.png').convert('RGB'); q = 82 if g == 0 else 74
    im.save(T / f'light-{g}.avif', quality=q, subsampling='4:4:4', speed=5); im.resize((1600, 900), Image.LANCZOS).save(T / f'light-{g}-s.avif', quality=q, subsampling='4:4:4', speed=5)
if 'lights' in W:
    with ThreadPoolExecutor(5) as e: list(e.map(light, range(10)))
    Image.open(P / 'street.png').convert('RGB').resize((1600, 900), Image.LANCZOS).save(T / 'street.webp', quality=84, method=6)
if 'depth' in W:
    d, _, w = Image.open(P / 'depth.png').convert('RGB').split(); Image.merge('RGB', (d, d.filter(ImageFilter.MinFilter(9)).filter(ImageFilter.MaxFilter(13)), w)).save(T / 'depth.png', optimize=True)
if 'sheets' in W:
    for a, b, q in (('walk', 'people', 80), ('bike', 'bike', 82), ('crow', 'birds', 86), ('train', 'train', 84), ('taxi', 'taxi', 80)):
        if (P / f'{a}.png').exists(): im = Image.open(P / f'{a}.png'); im.save(T / f'{b}.webp', quality=q, alpha_quality=90, method=6); print(b, im.size)
if 'rooms' in W:
    for p in P.glob('in-*.png'): Image.open(p).convert('RGB').save(T / (p.stem + '.webp'), quality=82, method=6)
if 'json' in W:
    f = T / 'street.json'; j = json.loads(f.read_text()); rd = lambda n: json.loads((D / f'{n}.json').read_text()) if (D / f'{n}.json').exists() else None
    if rd('walk5'): j['people'] = dict(cols=19, rows=8, who=[{k: rd(f'walk{i}')[k] for k in ('stride', 'w', 'y0', 'y1', 'dx')} for i in range(6)])
    for a, b in (('bike', 'bike'), ('train', 'train'), ('taxi', 'taxi')):
        if rd(a + '0'): j[b] = {k: v for k, v in rd(a + '0').items() if k != 'size'}
    j['move'] |= dict(songbook=None, fretboard=None, lab=[250, 648, 290, 692], tone=[1268, 354, 1352, 508])
    j['stand'] = []; f.write_text(json.dumps(j))
