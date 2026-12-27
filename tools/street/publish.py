"""The pack's PNGs to what the page loads. python publish.py <repo> [lights depth sheets rooms json]"""
import sys, json, shutil
from pathlib import Path
from PIL import Image, ImageChops, ImageFilter
from concurrent.futures import ThreadPoolExecutor
D = Path(__file__).resolve().parent / 'out'; P = D / 'png'; T = Path(sys.argv[1]) / 'images/street'; W = sys.argv[2:] or ['lights', 'depth', 'sheets', 'rooms', 'json']
def light(g):
    im = Image.open(P / f'light-{g}.png').convert('RGB'); q = 82 if g == 0 else 74
    im.save(T / f'light-{g}.avif', quality=q, subsampling='4:4:4', speed=5); im.resize((1600, 900), Image.LANCZOS).save(T / f'light-{g}-s.avif', quality=q, subsampling='4:4:4', speed=5)
if 'lights' in W:
    with ThreadPoolExecutor(5) as e: list(e.map(light, range(10)))
    Image.open(P / 'street.png').convert('RGB').resize((1600, 900), Image.LANCZOS).save(T / 'street.webp', quality=84, method=6)
if 'depth' in W:
    d, _, w = Image.open(P / 'depth.png').convert('RGB').split(); g = d.filter(ImageFilter.MinFilter(9)).filter(ImageFilter.MaxFilter(13)); g.paste(45, (644, 60, 696, 176)); g.paste(50, (733, 256, 864, 306))   # the roof's pole and the railing: the sky round them goes along, or they bend
    for r in ((164, 622, 330, 806), (1268, 612, 1436, 806)): g.paste(ImageChops.lighter(g.crop(r), Image.new('L', (r[2] - r[0], r[3] - r[1]), 74)), r)   # Synth Lab and Tone Match: the room behind the glass goes along with the door's posts, or they bend
    Image.merge('RGB', (d, g.filter(ImageFilter.GaussianBlur(4)), w)).save(T / 'depth.png', optimize=True)
if 'sheets' in W:
    for a, b, q in (('crow', 'birds', 86), ('train', 'train', 84)):
        if (P / f'{a}.png').exists(): im = Image.open(P / f'{a}.png'); im.save(T / f'{b}.webp', quality=q, alpha_quality=90, method=6); print(b, im.size)
if 'rooms' in W:
    for p in P.glob('in-*.png'): Image.open(p).convert('RGB').save(T / (p.stem + '.webp'), quality=82, method=6)
if 'json' in W:
    f = T / 'street.json'; j = json.loads(f.read_text()); rd = lambda n: json.loads((D / f'{n}.json').read_text()) if (D / f'{n}.json').exists() else None
    for a, b in (('train', 'train'),):
        if rd(a + '0'): j[b] = {k: v for k, v in rd(a + '0').items() if k != 'size'}
    f.write_text(json.dumps(j))
if 'film' in W:   # the round, a smaller one for small windows, and one frame of it for whoever wants no motion
    for a in ('cast.mp4', 'cast-s.mp4'): shutil.copy(D / a, T / a)
    Image.open(D / 'reel' / 'f-0096.png').save(T / 'cast.webp', quality=88, method=6)
if 'walks' in W:   # the ways into the shops, and the rooms they end in
    for p in [*D.glob('walk-*.mp4'), *D.glob('out-*.mp4')]:
        if 'rough' not in p.name: shutil.copy(p, T / p.name)
if 'states' in W:   # snow lying, the shutters down, a morning
    def st(n):
        im = Image.open(P / f'{n}.png').convert('RGB')
        for z, tag in ((None, ''), ((1600, 900), '-s')): (im if not z else im.resize(z, Image.LANCZOS)).save(T / f'{n}{tag}.avif', quality=dict(lying=66, shut=74, dawn=80)[n], subsampling='4:4:4', speed=5)
    with ThreadPoolExecutor(3) as e: list(e.map(st, [n for n in ('lying', 'shut', 'dawn') if (P / f'{n}.png').exists()]))
