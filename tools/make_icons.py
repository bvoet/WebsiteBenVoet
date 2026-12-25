"""Draws the home-screen icons (images/icons/*.png): a record, the one on the landing page's wires,
on the dusk sky of the street.

Run from the repo root: python tools/make_icons.py
The same drawing is the inline favicon of every page. It stays inside the centre 72 % so
Android's round mask never cuts it.
"""
from pathlib import Path

from PIL import Image, ImageDraw

SKY = '#2c285c'
DISC = '#181222'
GROOVE = '#3a2c46'
LABEL = '#e83c34'
OUT = Path(__file__).resolve().parent.parent / 'images' / 'icons'


def icon(size):
    s = size * 4  # draw large, shrink for smooth edges
    img = Image.new('RGB', (s, s), SKY)
    d = ImageDraw.Draw(img)
    c = s / 2
    ring = lambda r, **kw: d.ellipse((c - r, c - r, c + r, c + r), **kw)
    r = s * 0.36
    ring(r, fill=DISC)
    for k in (0.77, 0.57):
        ring(r * k, outline=GROOVE, width=max(1, round(s * 0.008)))
    ring(r * 0.37, fill=LABEL)
    ring(r * 0.09, fill=DISC)
    return img.resize((size, size), Image.LANCZOS)


OUT.mkdir(parents=True, exist_ok=True)
for name, size in (('apple-touch-icon.png', 180), ('icon-192.png', 192), ('icon-512.png', 512)):
    icon(size).save(OUT / name, optimize=True)
    print(OUT / name)
