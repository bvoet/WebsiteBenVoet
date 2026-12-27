import sys
from pathlib import Path
from PIL import Image
P = Path('out/png'); T = Path(sys.argv[1]) / 'images/street'
for a, b in (('train2', 'train'), ('crow2', 'crow')):
    if (P / f'{a}.png').exists():
        im = Image.open(P / f'{a}.png'); im.save(T / f'{b}.webp', quality=86, alpha_quality=92, method=5, exact=True); im.resize((im.width // 2, im.height // 2), Image.LANCZOS).save(T / f'{b}-s.webp', quality=84, alpha_quality=92, method=5, exact=True); print(b, im.size, (T / f'{b}.webp').stat().st_size // 1024)
if (P / 'glow.png').exists(): Image.open(P / 'glow.png').convert('RGB').resize((1280, 720), Image.LANCZOS).save(T / 'glow.webp', quality=88, method=6); print('glow')
