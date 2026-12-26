import random, math, re, json, sys
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont, ImageFilter, ImageChops
O = Path(__file__).resolve().parent / 'art'; F = 'C:/Windows/Fonts/'
B, L, X = F + 'YuGothB.ttc', F + 'YuGothR.ttc', F + 'ariblk.ttf'
PX = 420
# clock faces, each at its own time
for i in range(8):
    r = random.Random(90 + i); s = 400; bg = r.choice([(246, 242, 228), (238, 228, 200), (30, 30, 34), (244, 244, 240)]); fg = (28, 24, 26) if sum(bg) > 300 else (232, 222, 196); im = Image.new('RGB', (s, s), bg); d = ImageDraw.Draw(im); c = s / 2; f = ImageFont.truetype(L if i % 2 else B, 40); rom = 'XII I II III IV V VI VII VIII IX X XI'.split()
    for k in range(60): a = k * math.pi / 30; q = 176 if k % 5 else 166; d.line((c + math.sin(a) * q, c - math.cos(a) * q, c + math.sin(a) * 184, c - math.cos(a) * 184), fill=fg, width=2 if k % 5 else 6)
    for k in range(12):
        t = rom[k] if i % 3 == 0 else str(k or 12); a = k * math.pi / 6; b = f.getbbox(t); d.text((c + math.sin(a) * 138 - (b[0] + b[2]) / 2, c - math.cos(a) * 138 - (b[1] + b[3]) / 2), t, font=f, fill=fg)
    hh, mm = r.random() * 12, r.random() * 60
    for a, l, w in ((hh * math.pi / 6, 88, 13), (mm * math.pi / 30, 146, 8)): 0 and d.line((c - math.sin(a) * 20, c + math.cos(a) * 20, c + math.sin(a) * l, c - math.cos(a) * l), fill=fg, width=w)
    a = r.random() * 6.28; 0 and d.line((c, c, c + math.sin(a) * 150, c - math.cos(a) * 150), fill=(190, 40, 34), width=3); 0 and d.ellipse((c - 10, c - 10, c + 10, c + 10), fill=fg); im.save(O / f'blank/face{i}.png')
