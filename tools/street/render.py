"""Draws the landing page's street and one close look at every shop. From the repo root:
     python tools/street/render.py <workdir> [spp of the street] [people train street tuner lab ...]
Name what to draw to do only that.
Needs g++ and Windows' Yu Gothic. About ten minutes on sixteen threads. Writes images/street/."""
import subprocess
import sys
from pathlib import Path

from PIL import Image

HERE = Path(__file__).resolve().parent
WORK, SPP = Path(sys.argv[1]), sys.argv[2] if len(sys.argv) > 2 else '320'
ONLY = set(sys.argv[3:])
DEST = HERE.parent.parent / 'images' / 'street'
SHOPS = 'tuner lab songbook collection concerts kana tone fretboard'.split()
WORK.mkdir(parents=True, exist_ok=True)
DEST.mkdir(parents=True, exist_ok=True)
exe = WORK / 'trace.exe'
subprocess.run(['g++', '-O3', '-march=native', '-ffast-math', '-std=c++17', str(HERE / 'trace.cpp'), '-o', str(exe)], check=True)
subprocess.run([sys.executable, str(HERE / 'scene.py'), str(WORK)], check=True)


def trace(name, spp):
    out = WORK / f'out-{name}'
    out.mkdir(exist_ok=True)
    subprocess.run([str(exe), str(WORK / f'{name}.txt'), str(out), str(spp)], check=True, stderr=subprocess.DEVNULL)
    print(name, flush=True)
    return out


want = lambda name: not ONLY or name in ONLY
(DEST / 'street.json').write_text((WORK / 'street.json').read_text())
if want('people'):
    sheet = Image.new('RGBA', (144 * 8, 264 * 4))
    for w in range(4):
        for f in range(8):
            o = trace(f'walk-{w}-{f}', 160)
            im = Image.open(o / 'all.ppm').convert('RGB')
            im.putalpha(Image.open(o / 'alpha.ppm').convert('L'))
            sheet.paste(im, (f * 144, w * 264))
    sheet.save(DEST / 'people.webp', quality=86, method=6)
if want('train'):
    o = trace('train', 200)
    im = Image.open(o / 'all.ppm').convert('RGB')
    im.putalpha(Image.open(o / 'alpha.ppm').convert('L'))
    im.save(DEST / 'train.webp', quality=86, method=6)
if want('street'):
    o = trace('street', SPP)
    for g in range(10):  # one image a light: 0 the sky, 1-8 the shops, 9 the street
        Image.open(o / f'g{g}.ppm').save(DEST / f'light-{g}.avif', quality=88 if g == 0 else 80, subsampling='4:4:4', speed=4)  # webp leaves blocks in the sky
    Image.open(o / 'depth.ppm').convert('L').save(DEST / 'depth.png', optimize=True)
    Image.open(o / 'all.ppm').save(DEST / 'street.webp', quality=84, method=6)
for n in filter(want, SHOPS):
    Image.open(trace(f'in-{n}', 110) / 'all.ppm').save(DEST / f'in-{n}.webp', quality=82, method=6)
