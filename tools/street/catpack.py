"""The cat's 41 frames to one row. blender -b -P catpack.py   out/cat0-NN.exr -> out/png/cat.png; then python -c "from PIL import Image; Image.open('out/png/cat.png').save(repo + '/images/street/cat.webp', quality=88, alpha_quality=92, method=6)" """
import numpy as np, OpenImageIO as oiio
from pathlib import Path
O = Path(__file__).resolve().parent / 'out'; J = []
for n in range(41):
    b = oiio.ImageBufAlgo.resize(oiio.ImageBuf(str(O / f'cat0-{n:02}.exr')), roi=oiio.ROI(0, 240, 0, 240, 0, 1, 0, 4)); a = np.maximum(b.get_pixels(oiio.FLOAT)[..., :4], 0); al = a[..., 3:].clip(0, 1)
    c = a[..., :3] / np.maximum(al, 1e-3) * .85; c = (c / (1 + c * .35)).clip(0, 1) ** (1 / 2.2); J.append(np.concatenate([c, al], -1))
o = np.concatenate(J, 1); oiio.ImageBuf(np.ascontiguousarray((o.clip(0, 1) * 255 + .5).astype(np.uint8))).write(str(O / 'png/cat.png')); print('SHOT cat', o.shape)
