"""How much a room moves: blender -b -P stir.py   share of the picture that changes by more than 6 %, and the most it changes."""
import numpy as np, OpenImageIO as oiio
from pathlib import Path
R = Path(__file__).resolve().parent / 'out/room'
def L(s, f): b = oiio.ImageBuf(str(R / f'{s}-{f:03}.exr')); return (np.clip(b.get_pixels(oiio.FLOAT)[..., :3], 0, 16) / 16) ** (1 / 3)
for s in 'tuner lab songbook collection concerts tone fretboard kana'.split():
    a = L(s, 0); d = np.max([np.abs(L(s, f) - a).max(-1) for f in (20, 40, 60, 80, 100)], 0); print('SHOT', s, a.shape, f'{(d > .06).mean() * 100:.2f}% max {np.percentile(d, 99.9):.2f}')
