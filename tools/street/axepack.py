"""The turn for the site. python axepack.py <finish> <name> <repo>: 144 pictures 1600 high, and every other one at 1000 in s/"""
import sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from PIL import Image
F, N, REPO = sys.argv[1:4]; O = Path(REPO) / 'images/gear' / N; (O / 's').mkdir(parents=True, exist_ok=True)
def one(i):
    im = Image.open(f'out/axe2/{F}-{i:03}.png'); im.save(O / f'{i:03}.webp', quality=82, method=4)
    if i % 2 == 0: im.resize((420, 1000), Image.LANCZOS).save(O / f's/{i // 2:03}.webp', quality=80, method=4)
with ThreadPoolExecutor(8) as p: list(p.map(one, range(144)))
Image.open(f'out/axe2/{F}-000.png').rotate(-90, expand=True).save(O / 'lying.webp', quality=84, method=4)   # as it lies in the list, head to the right
print(sum(f.stat().st_size for f in O.glob('*.webp')) // 1024, 'KB', sum(f.stat().st_size for f in (O / 's').glob('*.webp')) // 1024, 'KB small')
