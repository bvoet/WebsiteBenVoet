"""Draws the landing page's street and one close look at every shop. From the repo root:
     python tools/street/render.py <workdir> [spp of the street] [people bike taxi train street tuner lab ...]
Name what to draw to do only that.
Needs g++ and Windows' Yu Gothic. About ten minutes on sixteen threads. Writes images/street/."""
import subprocess
import sys
from pathlib import Path

from PIL import Image, ImageFilter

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


def depths(d):
    """Red: how near everything is. Green: the same for moving the camera, where a cable would tear:
    without anything thin, and with every edge a little wider than the thing itself."""
    g = d.filter(ImageFilter.MinFilter(9)).filter(ImageFilter.MaxFilter(13))
    return Image.merge('RGB', (d, g, Image.new('L', d.size)))


def trace(name, spp):
    out = WORK / f'out-{name}'
    out.mkdir(exist_ok=True)
    subprocess.run([str(exe), str(WORK / f'{name}.txt'), str(out), str(spp)], check=True, stderr=subprocess.DEVNULL)
    print(name, flush=True)
    return out


want = lambda name: not ONLY or name in ONLY
(DEST / 'street.json').write_text((WORK / 'street.json').read_text())


def cut_out(name, spp):
    o = trace(name, spp)
    im = Image.open(o / 'all.ppm').convert('RGB')
    im.putalpha(Image.open(o / 'alpha.ppm').convert('L'))
    return im


if want('bike'):  # one turn of the pedals
    sheet = Image.new('RGBA', (360 * 6, 392 * 2))
    for f in range(12):
        sheet.paste(cut_out(f'bike-{f}', 160), (f % 6 * 360, f // 6 * 392))
    sheet.save(DEST / 'bike.webp', quality=84, method=6)
if want('taxi'):  # its side, nose and tail next to each other
    sheet = Image.new('RGBA', (1392 + 522 * 2, 406))
    for n, x in (('side', 0), ('nose', 1392), ('tail', 1914)):
        sheet.paste(cut_out(f'taxi-{n}', 260), (x, 0))
    sheet.save(DEST / 'taxi.webp', quality=86, method=6)
if want('people'):
    sheet = Image.new('RGBA', (192 * 18, 308 * 8))  # six people, 24 frames each, one after the other
    for n in range(6 * 24):
        sheet.paste(cut_out(f'walk-{n // 24}-{n % 24}', 100), (n % 18 * 192, n // 18 * 308))
    sheet.save(DEST / 'people.webp', quality=84, method=6)
    Image.open(WORK / 'windows.png').save(DEST / 'windows.webp', quality=80, method=6)  # and shadows upstairs
if want('train'):
    cut_out('train', 200).save(DEST / 'train.webp', quality=86, method=6)
if want('street'):
    o = trace('street', SPP)
    for g in range(10):  # one image a light: 0 the sky, 1-8 the shops, 9 the street
        Image.open(o / f'g{g}.ppm').save(DEST / f'light-{g}.avif', quality=88 if g == 0 else 80, subsampling='4:4:4', speed=4)  # webp leaves blocks in the sky
    depths(Image.open(o / 'depth.ppm').convert('L')).save(DEST / 'depth.png', optimize=True)
    Image.open(o / 'all.ppm').save(DEST / 'street.webp', quality=84, method=6)
for n in filter(want, SHOPS):
    Image.open(trace(f'in-{n}', 110) / 'all.ppm').save(DEST / f'in-{n}.webp', quality=82, method=6)
