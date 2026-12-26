import bpy, sys, numpy as np, OpenImageIO as oiio
from pathlib import Path
W = Path(__file__).resolve().parent
exec((W / 'develop.py').read_text(encoding='utf8').split('def over')[0].replace('A = sys.argv', 'A_ = sys.argv'))
Y, X = np.mgrid[0:900, 0:1600]; s = develop(load(str(W / 'out/blank/tuner-53.exr')), .62, 900); save(s[:700], str(W / 'out/tuner-blank.png')); print('SHOT ok')
