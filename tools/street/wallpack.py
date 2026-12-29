"""Cuts the wishlist display wall (wall.py) up:
python wallpack.py <repo>  ->  images/wall/head.webp, row.webp (2 rows, seamless), foot.webp, white.webp and black.webp (12 sleeves).
Prints exact millimetres for js/wish-wall.js and RGB stats to verify lighting and exposure."""
import sys, math
from pathlib import Path
from PIL import Image, ImageStat

S = Path(__file__).resolve().parent / 'out/wall'
O = Path(sys.argv[1]) / 'images/wall'
O.mkdir(parents=True, exist_ok=True)

WW, PITCH, STEP, SIDE, WALL_Z, Y1 = 4260, 378, 355, 315, 52, 1316
TILT = math.radians(4.0)
c, s = math.cos(TILT), math.sin(TILT)

P, W, B = (Image.open(S / f'{n}.png').convert('RGB') for n in ('plate', 'white', 'black'))
K = P.width / WW
row = lambda y, z=0: round((Y1 * c - y * c - z * s) * K)
cut = lambda k: row(k * PITCH + 318, WALL_Z)

def stats(label, im):
    st = ImageStat.Stat(im)
    mean = tuple(round(v, 1) for v in st.mean)
    ext = im.getextrema()
    print(f'  stat {label}: mean={mean} extrema={ext}')

def out(n, im, q=90):
    im.save(O / f'{n}.webp', quality=q, method=6)
    print(f'{n}: {im.size} {(O / f"{n}.webp").stat().st_size // 1024} KB')
    stats(n, im)

head_im = P.crop((0, 0, P.width, cut(2)))
row_im = P.crop((0, cut(2), P.width, cut(0)))
foot_im = P.crop((0, cut(-1), P.width, P.height))

out('head', head_im, 90)
out('row', row_im, 90)
out('foot', foot_im, 90)

# Compare top strip vs bottom strip of row.webp to confirm seamless plaster wrap.
top_strip = row_im.crop((0, 0, row_im.width, 6))
bot_strip = row_im.crop((0, row_im.height - 6, row_im.width, row_im.height))
stats('row_top_6px', top_strip)
stats('row_bot_6px', bot_strip)

# 12 sleeves on ledge k=1, cropped well inside the 331mm oversized render so there is zero edge bevel or lip bleed.
top = row(PITCH + SIDE * math.cos(math.radians(7.5)), 6 + SIDE * math.sin(math.radians(7.5)))
low = row(PITCH + 13.0, 0)
n = round(SIDE * K)
for name, im in (('white', W), ('black', B.point(lambda v: round(v * 0.12)))):
    st = Image.new('RGB', (n * 12, low - top))
    for i in range(12):
        a = round((i * STEP + 20) * K)
        st.paste(im.crop((a, top, a + n, low)), (i * n, 0))
    out(name, st, 92)

head_mm = cut(2) / K
row_mm = (cut(0) - cut(2)) / 2 / K
foot_mm = (P.height - cut(-1)) / K
top_mm = (top - cut(1)) / K
tall_mm = (low - top) / K
print(f'mm: W={WW} HEAD={head_mm:.2f} ROW={row_mm:.2f} FOOT={foot_mm:.2f} STEP={STEP} SIDE={SIDE} TOP={top_mm:.2f} TALL={tall_mm:.2f} TWO_ROW={2*row_mm:.2f}')
print(f'js: const [W, HEAD, ROW, FOOT, STEP, SIDE, TOP, TALL] = [{WW}, {head_mm:.2f}, {row_mm:.2f}, {foot_mm:.2f}, {STEP}, {SIDE}, {top_mm:.2f}, {tall_mm:.2f}];')
