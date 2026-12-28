"""Cuts the wall (wall.py) up: python wallpack.py <repo>  ->  images/wall/head.webp, row.webp (goes on for ever), foot.webp, white.webp and black.webp (twelve sleeves side by side). Prints their sizes in millimetres for js/wish-wall.js."""
import sys, math
from pathlib import Path
from PIL import Image
S = Path(__file__).resolve().parent / 'out/wall'; O = Path(sys.argv[1]) / 'images/wall'; O.mkdir(parents=True, exist_ok=True); c, s = math.cos(math.radians(7)), math.sin(math.radians(7))
P, W, B = (Image.open(S / f'{n}.png').convert('RGB') for n in ('plate', 'white', 'black')); K = P.width / 4800
row = lambda y, z=0: round((1616 * c - y * c - z * s) * K)
def out(n, im, q=90): im.save(O / f'{n}.webp', quality=q, method=6); print(n, im.size, (O / f'{n}.webp').stat().st_size // 1024, 'KB')
cut = lambda k: row(k * 350 - 28, -7)   # the under edge of a lip
out('head', P.crop((0, 0, P.width, cut(4)))); out('row', P.crop((0, cut(2), P.width, cut(1)))); out('foot', P.crop((0, cut(0), P.width, P.height)))
top, low = row(350 + 315 * math.cos(math.radians(7.8)), 6 + 315 * math.sin(math.radians(7.8)) - 1), row(359, -7); n = round(315 * K)
for name, im in (('white', W), ('black', B.point(lambda v: round(v * .55)))):  # the sheen, less of it: dark covers went grey
    st = Image.new('RGB', (n * 12, low - top)); [st.paste(im.crop((a, top, a + n, low)), (i * n, 0)) for i in range(12) for a in [round((2400 - 2055 + i * 345) * K)]]; out(name, st, 92)
print('mm: head', cut(4) / K, 'row', (cut(1) - cut(2)) / K, 'foot', (P.height - cut(0)) / K, 'sleeve from', (top - cut(2)) / K, 'high', (low - top) / K)
