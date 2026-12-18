"""Draws the home-screen icons (images/icons/*.png): the record from the favicon.

Run from the repo root: python tools/make_icons.py
The record stays inside the centre 72 % so Android's round mask never cuts it.
"""
from pathlib import Path

from PIL import Image, ImageDraw

PAPER = '#000000'
VINYL = '#1c1c1e'
EDGE = '#3a3a40'
GROOVES = ('#2c2c2e', '#232325')
LABEL = '#2997ff'
OUT = Path(__file__).resolve().parent.parent / 'images' / 'icons'


def icon(size):
    s = size * 4  # draw large, shrink for smooth edges
    img = Image.new('RGB', (s, s), PAPER)
    d = ImageDraw.Draw(img)
    c = s / 2

    def ring(r, fill=None, outline=None, width=0):
        d.ellipse((c - r, c - r, c + r, c + r), fill=fill, outline=outline, width=width)

    r = s * 0.36
    ring(r, fill=VINYL)
    ring(r * 0.985, outline=EDGE, width=max(1, round(s * 0.008)))
    for i, k in enumerate(range(0, 12)):
        ring(r * (0.95 - k * 0.04), outline=GROOVES[i % 2], width=max(1, round(s * 0.003)))
    ring(r * 0.36, fill=LABEL)
    ring(r * 0.035, fill=PAPER)
    return img.resize((size, size), Image.LANCZOS)


OUT.mkdir(parents=True, exist_ok=True)
for name, size in (('apple-touch-icon.png', 180), ('icon-192.png', 192), ('icon-512.png', 512)):
    icon(size).save(OUT / name, optimize=True)
    print(OUT / name)
