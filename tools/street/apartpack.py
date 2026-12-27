"""The guitar in pieces for the site. python apartpack.py <natural|ebony> <name> <repo>: 120 pictures 1280 high, and at 800 in s/"""
import sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from PIL import Image
F, N, REPO = sys.argv[1:4]; O = Path(REPO) / 'images/gear' / N / 'apart'; (O / 's').mkdir(parents=True, exist_ok=True)
def one(i):
    im = Image.open(f'out/apart/{F}-{i:03}.png')
    for d, h, q in ((O, 1280, 80), (O / 's', 800, 78)): im.resize((round(h * .64 / 2) * 2, h), Image.LANCZOS).save(d / f'{i:03}.webp', quality=q, method=4)
with ThreadPoolExecutor(8) as p: list(p.map(one, range(120)))
print(sum(f.stat().st_size for f in O.glob('*.webp')) // 1024, 'KB', sum(f.stat().st_size for f in (O / 's').glob('*.webp')) // 1024, 'KB small')
