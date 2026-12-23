"""Draws the home-screen icons (images/icons/*.png): the site's mark, a B made of six strings.

Run from the repo root: python tools/make_icons.py
The drawing is the mask of .site-bar__home::before in css/site.css, on its 24-unit grid. It
stays inside the centre 72 % so Android's round mask never cuts it.
"""
from pathlib import Path

from PIL import Image, ImageChops, ImageDraw

GROUND = '#000000'
INK = '#f5f5f7'
OUT = Path(__file__).resolve().parent.parent / 'images' / 'icons'

# The letter's right side as cubic curves; its left side is straight.
CURVES = [
    ((13.4, 0), (17.7, 0), (20.2, 2.2), (20.2, 5.7)),
    ((20.2, 5.7), (20.2, 8.6), (18.7, 10.5), (16, 11.2)),
    ((16, 11.2), (19.4, 11.7), (21.5, 13.9), (21.5, 17.4)),
    ((21.5, 17.4), (21.5, 21.6), (18.5, 24), (13.6, 24)),
]
# The strings: x, y, width, height. The second and fifth are open in the middle.
BARS = [(0, 0, 24, 2), (0, 4, 8.5, 2), (15, 4, 9, 2), (0, 8, 24, 2), (0, 12, 24, 3),
        (0, 16, 8.5, 3), (16, 16, 8, 3), (0, 20, 24, 4)]


def letter():
    pts = [(3, 0)]
    for a, b, c, d in CURVES:
        for i in range(41):
            t = i / 40
            k = ((1 - t) ** 3, 3 * t * (1 - t) ** 2, 3 * t * t * (1 - t), t ** 3)
            pts.append(tuple(sum(w * p[j] for w, p in zip(k, (a, b, c, d))) for j in (0, 1)))
    return pts + [(3, 24)]


def icon(size):
    s = size * 4  # draw large, shrink for smooth edges
    u = s * 0.54 / 24
    x0 = s / 2 - 12.25 * u  # the letter runs from 3 to 21.5
    y0 = s / 2 - 12 * u
    shape = Image.new('L', (s, s), 0)
    ImageDraw.Draw(shape).polygon([(x0 + x * u, y0 + y * u) for x, y in letter()], fill=255)
    bars = Image.new('L', (s, s), 0)
    d = ImageDraw.Draw(bars)
    for x, y, w, h in BARS:
        d.rectangle((x0 + x * u, y0 + y * u, x0 + (x + w) * u, y0 + (y + h) * u - 1), fill=255)
    img = Image.new('RGB', (s, s), GROUND)
    img.paste(INK, (0, 0, s, s), ImageChops.multiply(shape, bars))
    return img.resize((size, size), Image.LANCZOS)


OUT.mkdir(parents=True, exist_ok=True)
for name, size in (('apple-touch-icon.png', 180), ('icon-192.png', 192), ('icon-512.png', 512)):
    icon(size).save(OUT / name, optimize=True)
    print(OUT / name)
