"""python benchpack.py <repo>  [names]: out/props to images/things. Shadows lose the grey veil a shadow catcher leaves and fade out before the edge; a bench runs on into itself, top to bottom."""
import sys
from pathlib import Path
from PIL import Image, ImageChops, ImageStat
P = Path('out/props'); T = Path(sys.argv[1]) / 'images/things'; T.mkdir(exist_ok=True); W = sys.argv[2].split(',') if len(sys.argv) > 2 else None
SIZE = {'neck': 2496, 'neck-v': 560, 'fret': 30, 'fret-v': 744, 'nut': 45, 'nut-v': 744, 'dot': 64, 'knob': 246, 'knob-hot': 369, 'knob-amp': 246, 'fader': 120, 'key-w': 120, 'key-b': 90, 'screw': 48, 'panel-lab': 1200, 'sleeve': 600, 'hub': 160, 'peg': 640, 'pick': 320, 'plate-lab': 800, 'plate-amp': 800, 'pedal': 640, 'stomp': 640, 'pedal-on': 640, 'bill-a': 1000, 'bill-b': 1000, 'bill-c': 1000, 'setlist': 1020, 'gaffer-1': 320, 'gaffer-2': 320, 'tape-1': 300, 'tape-2': 300}
BLANK = ('bill', 'setlist')   # paper the page prints on: nearly white where the lamp is, so the inks keep their colour
for f in sorted(P.glob('*.png')):
    n = f.stem
    if W and n not in W: continue
    m = Image.open(f).convert('RGBA'); q = 88
    if n.startswith('bench'):
        big = 1920 if n not in ('bench-card', 'bench-washi') else 1000; m = m.convert('RGB').resize((big, big), Image.LANCZOS); k = big * 260 // 1920; h = m.height; g = Image.linear_gradient('L').resize((m.width, k)); top = m.crop((0, 0, m.width, k)); end = m.crop((0, h - k, m.width, h)); m = m.crop((0, 0, m.width, h - k)); m.paste(Image.composite(top, end, g), (0, 0)); q = 74
    else:
        s = SIZE.get(n)
        if s and s < m.width: m = m.resize((s, round(m.height * s / m.width)), Image.LANCZOS)
        a = m.getchannel('A'); lo = min(a.getpixel(p) for p in ((0, 0), (m.width - 1, 0), (0, m.height - 1)))
        if 0 < lo < 90:
            a = a.point(lambda v: max(0, round((v - lo - 6) * 255 / (249 - lo))))
            if not n.startswith(('fret', 'nut')):
                e = Image.new('L', m.size, 255); b = max(3, m.width // 14); px = e.load()
                for y in range(m.height):
                    for x in range(m.width): d = min(x, y, m.width - 1 - x, m.height - 1 - y); px[x, y] = min(255, d * 255 // b)
                a = ImageChops.multiply(a, e) if n != 'key-b' else a
            m.putalpha(a)
        if n == 'vu':   # its shadow is wider than the picture
            for y in range(m.height):
                for x in range(m.width):
                    d = min(x, y, m.width - 1 - x, m.height - 1 - y)
                    if d < 26: t = d / 26; a.putpixel((x, y), int(a.getpixel((x, y)) * t * t * (3 - 2 * t)))
            m.putalpha(a)
        if a.getextrema()[0] == 255: m = m.convert('RGB')
    if n == 'sleeve': me = ImageStat.Stat(m.convert('L')).median[0]; m = m.convert('L').point(lambda v: min(255, round(128 + (v - me) * .55)))   # a grey that changes nothing, and what the light adds
    if n.startswith(BLANK):
        al = m.getchannel('A'); rgb = m.convert('RGB'); g = rgb.convert('L'); hi = sorted(g.resize((60, 80)).crop((10, 10, 50, 70)).tobytes())[int(2400 * .9)]; m = Image.merge('RGBA', (*rgb.point(lambda v: min(255, round(v * (238 if n == 'setlist' else 247) / hi))).split(), al)); q = 82
    if n in ('bench-card', 'bench-washi'): k = (246 if n == 'bench-card' else 226) / ImageStat.Stat(m.convert('L')).median[0]; m = m.point(lambda v: min(255, round(v * k)))
    m.save(T / f'{n}.webp', quality=q, method=6); print(n, m.size, (T / f'{n}.webp').stat().st_size // 1024)
import math   # the photographs: grey, with the whole range from the black of the hall to the lamp, and the screen of the printer
from PIL import ImageOps
G = [f for f in sorted(Path('out/gig').glob('*.png')) if not W or 'gig-' + f.stem in W]
if G:
    w, h = 900, 1080; k = 2 * math.pi / 7.1; sc = Image.new('L', (w, h)); sc.putdata([round(128 + 42 * math.sin((x + y) * k) * math.sin((x - y) * k)) for y in range(h) for x in range(w)]); sc = ImageChops.add(sc, Image.effect_noise((w, h), 26), 1, -128)
for f in G:
    m = ImageOps.autocontrast(Image.open(f).convert('RGB').convert('L').resize((w, h), Image.LANCZOS), (2, .4)).point(lambda v: round(255 * (v / 255) ** .72)); m.resize((480, 576), Image.LANCZOS).save(T / f'gig-{f.stem}-s.webp', quality=64, method=6); m = ImageChops.soft_light(m, sc)   # small, the screen would only make a chequer
    m.save(T / f'gig-{f.stem}.webp', quality=62, method=6); print('gig-' + f.stem, (T / f'gig-{f.stem}.webp').stat().st_size // 1024)
