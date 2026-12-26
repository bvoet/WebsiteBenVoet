"""Artwork for the whole street: every sign, neon, noren, the machines' windows, dials, screens, calligraphy, office rooms. All our own."""
import random, math, re, json, sys
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont, ImageFilter, ImageChops
O = Path(__file__).resolve().parent / 'art'; F = 'C:/Windows/Fonts/'
B, L, X = F + 'YuGothB.ttc', F + 'YuGothR.ttc', F + 'ariblk.ttf'
PX = 420
def glyphs(text, path, size, heavy=0):
    f = ImageFont.truetype(path, size); b = f.getbbox(text, stroke_width=heavy); g = Image.new('L', (b[2] - b[0] + 4, b[3] - b[1] + 4))
    ImageDraw.Draw(g).text((2 - b[0], 2 - b[1]), text, 255, font=f, stroke_width=heavy, stroke_fill=255); return g.crop(g.getbbox() or (0, 0, 2, 2))
def fit(im, text, box, col, path=B, heavy=5, vert=False, wide=1.35):
    """Lettering drawn to the size of its box, as a sign painter would: a little stretched, never more than `wide`."""
    x0, y0, x1, y1 = (int(v) for v in box)
    if vert:
        n = len(text); ch = (y1 - y0) / n
        for k, c in enumerate(text):
            if c == 'ー':
                g = glyphs(c, path, 300, heavy).rotate(-90, expand=True).transpose(Image.FLIP_LEFT_RIGHT); w, h = int((x1 - x0) * .13), int(ch * .7)
            else:
                g = glyphs(c, path, 300, heavy); s = .62 if c in 'ャュョッァィゥェォ' else .88; r = min((x1 - x0) * s / g.width, ch * s / g.height)
                w, h = int(min((x1 - x0) * s, g.width * r * wide)), int(min(ch * s, g.height * r * wide))
            g = g.resize((max(1, w), max(1, h)), Image.LANCZOS); off = (x1 - x0 - w) // 2 + (int((x1 - x0) * .14) if c in 'ャュョッァィゥェォ' else 0)
            im.paste(col, (x0 + off, int(y0 + ch * k + (ch - h) / 2)), g)
        return
    g = glyphs(text, path, 300, heavy); r = min((x1 - x0) / g.width, (y1 - y0) / g.height); w, h = int(min(x1 - x0, g.width * r * wide)), int(min(y1 - y0, g.height * r * wide))
    g = g.resize((max(1, w), max(1, h)), Image.LANCZOS); im.paste(col, ((x0 + x1 - w) // 2, (y0 + y1 - h) // 2), g)
def grime(im, seed, k=.6):
    r = random.Random(seed); w, h = im.size; m = Image.new('L', (w, h)); d = ImageDraw.Draw(m)
    for _ in range(w // 9): x = r.randrange(w); d.line((x, 0, x + r.randint(-2, 2), r.random() ** 2 * h), fill=r.randint(20, 120), width=r.randint(1, 5))
    g = Image.linear_gradient('L').resize((w, h)).point(lambda v: max(0, v - 205) * 3); m = ImageChops.lighter(m, g).filter(ImageFilter.GaussianBlur(3))
    return Image.composite(Image.new('RGB', (w, h), (58, 44, 34)), im, m.point(lambda v: int(v * k * .5)))
def sign(name, w, h, bg, fg, text, sub=None, vert=False, small=None, border=None, sub_col=None, font=B, heavy=6, band=None, sp=B):
    W, H = int(w * PX), int(h * PX); im = Image.new('RGB', (W, H), bg); d = ImageDraw.Draw(im); p = min(W, H) * .1
    if band: d.rectangle((0, H - H * band[0], W, H), fill=band[1])
    if border: d.rectangle((p * .5, p * .5, W - p * .5, H - p * .5), outline=border, width=max(3, int(p * .22)))
    if vert:
        top = p; end = H - p
        if small: fit(im, small, (W * .12, p, W * .88, p + W * .16), sub_col or fg, sp, 1); top = p + W * .24
        if sub: end = H - W * .34; fit(im, sub, (W * .14, H - W * .28, W * .86, H - W * .09), sub_col or fg, sp, 1)
        fit(im, text, (p, top, W - p, end), fg, font, heavy, True)
    else:
        end = H * .7 if sub else H - p * 1.3; x0 = p * 1.5
        if small: fit(im, small, (W * .04, H * .18, W * .15, H * .82), sub_col or fg, sp, 1, True); x0 = W * .18
        fit(im, text, (x0, p * 1.4, W - p * 1.5, end), fg, font, heavy)
        if sub: fit(im, sub, (W * .2, H * .77, W * .8, H * .9), sub_col or fg, sp, 1)
    grime(im, hash(text) % 999, .6).save(O / f'{name}.png')
def neon(name, w, h, text, col, sub=None, sub_col=None, path=L):
    """Bent glass tubes: thin strokes, a white-hot core in its own colour, the letters standing off a dark board."""
    W, H = int(w * PX), int(h * PX); im = Image.new('RGB', (W, H), (3, 3, 4)); p = H * .1
    for t, c, bx in ((text, col, (p * 1.6, p * 1.2, W - p * 1.6, H * (.66 if sub else .9))), (sub, sub_col, (W * .2, H * .74, W * .8, H * .9))):
        if not t: continue
        a = Image.new('L', (W, H)); fit(a, t, bx, 255, path, 0); glow = a.filter(ImageFilter.GaussianBlur(PX * .03)); core = a.filter(ImageFilter.MinFilter(5)).filter(ImageFilter.GaussianBlur(1.5))
        im = ImageChops.add(im, Image.composite(Image.new('RGB', (W, H), tuple(int(v * .34) for v in c)), Image.new('RGB', (W, H)), glow)); im.paste(c, (0, 0), a); im.paste(tuple(min(255, int(v * .5 + 140)) for v in c), (0, 0), core)
    im.save(O / f'{name}.png')
CREAM, WHITE = (250, 244, 228), (247, 245, 238)
sign('s-tuner', 2.6, .62, (18, 92, 56), CREAM, '調律と時計', 'TUNER', border=CREAM, small='修理')
neon('s-lab', 3.2, .66, 'シンセ研究所', (90, 255, 220), 'SYNTH LAB', (255, 120, 60))
neon('s-concerts', 2.63, .86, 'ライブハウス', (255, 70, 140), 'CONCERTS', (110, 240, 255))
sign('s-kana', 1.6, .5, (240, 232, 212), (22, 18, 20), '書道教室', 'KANA', sub_col=(190, 34, 34), font=L, heavy=3)
sign('s-tone', 3.2, .66, (16, 14, 15), (248, 200, 66), 'アンプ商会', 'TONE MATCH', border=(248, 200, 66))
sign('s-fret', 2.6, .62, (246, 240, 226), (190, 30, 34), 'ギター', 'FRETBOARD', sub_col=(30, 28, 32), small='弦楽器')
for n, w, h, bg, fg, t, sub, sm, kw in (
    ('l1', .98, 1.7, (244, 200, 36), (22, 18, 20), '電子楽器', None, None, {}), ('l2', .98, .62, WHITE, (200, 28, 32), '麻雀', '3F さくら', None, {}), ('l3', .98, .62, (26, 72, 158), WHITE, '英会話', '4F 初級・中級', None, {}), ('l4', .98, 1.5, WHITE, (16, 100, 62), '歯科', '予約制', None, {}),
    ('t1', .8, .56, (184, 28, 34), CREAM, '焼鳥', '備長炭', None, {}), ('t2', .8, 1.9, (246, 242, 230), (26, 56, 134), 'ビリヤード', None, 'B1', {}), ('t3', .8, .6, (232, 112, 28), CREAM, '質', None, None, {}), ('t4', .8, 1.5, (112, 28, 74), (255, 222, 232), 'スナック', '2F', 'すみれ', {}),
    ('n1', .98, 1.7, (194, 32, 36), CREAM, 'アンプ', None, None, {}), ('n2', .98, .62, WHITE, (28, 64, 140), '写真', '2F 証明写真', None, {}), ('n3', .98, .62, (22, 110, 76), WHITE, '薬', '化粧品', None, {}), ('n4', .98, 1.9, (244, 200, 36), (162, 24, 30), 'カラオケ', '3F', '歌える', {}),
    ('f1', .8, 1.9, (20, 18, 22), (255, 160, 190), 'ギター', None, None, {}), ('f2', .8, .6, WHITE, (20, 20, 24), '寿司', None, None, {}), ('f3', .8, .6, (28, 84, 176), WHITE, 'サウナ', '24時間', None, {}), ('f4', .8, 1.6, (248, 236, 208), (178, 28, 34), '居酒屋', '生ビール', None, {})):
    sign(n, w, h, bg, fg, t, sub, h > 1, sm, **kw)
neon('f1', .8, 1.9, 'ギター', (255, 120, 170)) if 0 else None
W, H = int(.8 * PX), int(1.9 * PX); im = Image.new('RGB', (W, H), (4, 4, 5)); a = Image.new('L', (W, H)); fit(a, 'ギター', (W * .1, H * .06, W * .9, H * .94), 255, L, 3, True); im = Image.composite(Image.new('RGB', (W, H), (90, 30, 54)), im, a.filter(ImageFilter.GaussianBlur(14))); im.paste((255, 130, 176), (0, 0), a); im.paste((255, 226, 236), (0, 0), a.filter(ImageFilter.MinFilter(7))); im.save(O / 'f1.png')
sign('pachi', 1.3, 6.4, (186, 26, 38), CREAM, 'パチンコ', None, True); sign('tokei', 1.3, 6.2, WHITE, (22, 54, 140), '時計店', None, True); sign('bank', 2.4, 1.3, (18, 108, 76), WHITE, '夕焼銀行', None)
neon('camera', 3.9, 1.7, 'カメラ', (255, 60, 50), path=B); sign('full', .42, 1.1, (24, 20, 28), (255, 216, 84), '本日満員', None, True, heavy=4)
sign('town', .42, 1.05, (180, 30, 36), CREAM, '夕焼町', None, True, border=CREAM, heavy=4); sign('gate2', 2., .6, (170, 24, 30), CREAM, 'ゆうやけ横丁', None, border=(250, 208, 84), heavy=5)
for i, (t, bg, fg) in enumerate((('酒処', (238, 184, 60), (150, 24, 22)), ('焼鳥', (178, 28, 30), CREAM), ('小料理', WHITE, (30, 40, 90)), ('寿司', (28, 60, 130), CREAM), ('おでん', (244, 226, 190), (150, 30, 26)), ('バー', (40, 20, 50), (255, 170, 200)), ('一杯', (24, 100, 66), CREAM))): sign(f'bar{i}', .46, 1.05, bg, fg, t, None, True, heavy=4)

def cloth(name, w, h, col, text, fg, vert=True, path=B):
    im = Image.new('RGB', (int(w * PX), int(h * PX)), col); W, H = im.size
    if text: fit(im, text, (W * .12, H * .16, W * .88, H * .86), fg, path, 4, vert)
    im.save(O / f'{name}.png')
for i, c in enumerate('かなの塾'): cloth(f'noren{i}', .49, .72, (26, 40, 96), c, (236, 230, 214))
for i, (c, t) in enumerate((((22, 38, 86), '酒'), ((128, 26, 28), '鳥'), ((214, 204, 180), '寿'), ((30, 60, 50), '呑'))): cloth(f'bn{i}', .56, .5, c, t, (236, 228, 208) if sum(c) < 500 else (140, 30, 28), False)

# paint on the road
im = Image.new('L', (1050, 700)); fit(im, '止まれ', (10, 10, 1040, 690), 255, B, 9, wide=2.4); im.save(O / 'tomare.png')
# the dial over the tuner's door
s = 900; im = Image.new('RGB', (s, s), (246, 240, 222)); d = ImageDraw.Draw(im); c = s / 2
for k in range(-25, 26):
    a = math.radians(k * 2.6); r0, r1 = s * (.33 if k % 5 == 0 else .37), s * .42; d.line((c + math.sin(a) * r0, c * 1.2 - math.cos(a) * r0, c + math.sin(a) * r1, c * 1.2 - math.cos(a) * r1), fill=(20, 100, 50) if k == 0 else (30, 26, 30), width=13 if k == 0 else 7 if k % 5 == 0 else 4)
fit(im, '440', (c - 100, s * .72, c + 100, s * .81), (30, 26, 30), X, 0); fit(im, 'Hz', (c - 30, s * .84, c + 30, s * .875), (90, 80, 76), B, 0); im.save(O / 'dial.png')
# clock faces, each at its own time
for i in range(8):
    r = random.Random(90 + i); s = 400; bg = r.choice([(246, 242, 228), (238, 228, 200), (30, 30, 34), (244, 244, 240)]); fg = (28, 24, 26) if sum(bg) > 300 else (232, 222, 196); im = Image.new('RGB', (s, s), bg); d = ImageDraw.Draw(im); c = s / 2; f = ImageFont.truetype(L if i % 2 else B, 40); rom = 'XII I II III IV V VI VII VIII IX X XI'.split()
    for k in range(60): a = k * math.pi / 30; q = 176 if k % 5 else 166; d.line((c + math.sin(a) * q, c - math.cos(a) * q, c + math.sin(a) * 184, c - math.cos(a) * 184), fill=fg, width=2 if k % 5 else 6)
    for k in range(12):
        t = rom[k] if i % 3 == 0 else str(k or 12); a = k * math.pi / 6; b = f.getbbox(t); d.text((c + math.sin(a) * 138 - (b[0] + b[2]) / 2, c - math.cos(a) * 138 - (b[1] + b[3]) / 2), t, font=f, fill=fg)
    hh, mm = r.random() * 12, r.random() * 60
    for a, l, w in ((hh * math.pi / 6, 88, 13), (mm * math.pi / 30, 146, 8)): d.line((c - math.sin(a) * 20, c + math.cos(a) * 20, c + math.sin(a) * l, c - math.cos(a) * l), fill=fg, width=w)
    a = r.random() * 6.28; d.line((c, c, c + math.sin(a) * 150, c - math.cos(a) * 150), fill=(190, 40, 34), width=3); d.ellipse((c - 10, c - 10, c + 10, c + 10), fill=fg); im.save(O / f'face{i}.png')
# scopes
for kind in ('sine', 'saw', 'square', 'fm'):
    W, H = 480, 360; im = Image.new('RGB', (W, H), (2, 12, 11)); d = ImageDraw.Draw(im)
    for k in range(1, 10): d.line((W * k / 10, 0, W * k / 10, H), fill=(8, 38, 36)); d.line((0, H * k / 8, W, H * k / 8), fill=(8, 38, 36))
    pts = []
    for x in range(W): t = x / W * math.pi * 5; y = {'sine': math.sin(t), 'saw': 1 - 2 * ((t / math.pi / 2 * 1.5) % 1), 'square': 1 if math.sin(t) > 0 else -1, 'fm': math.sin(t + 2 * math.sin(t * 3))}[kind]; pts.append((x, H * (.5 - .32 * y)))
    g = Image.new('L', (W, H)); ImageDraw.Draw(g).line(pts, fill=255, width=4); im = Image.composite(Image.new('RGB', (W, H), (40, 200, 150)), im, g.filter(ImageFilter.GaussianBlur(7))); im.paste((190, 255, 232), (0, 0), g); im.save(O / f'scope-{kind}.png')
# a drinks machine: the lit window with its rows of cans, and the lettering over it
for i, body in enumerate(((196, 26, 30), (236, 236, 230))):
    r = random.Random(i + 3); W, H = 860, 1000; im = Image.new('RGB', (W, H), (244, 247, 244)); d = ImageDraw.Draw(im)
    for q in range(3):
        y = 60 + q * 315; d.rectangle((0, y + 212, W, y + 226), fill=(150, 156, 156)); d.rectangle((0, y + 226, W, y + 268), fill=(224, 228, 226))
        for k in range(9):
            x = 26 + k * 91; c = r.choice([(206, 30, 34), (26, 84, 168), (30, 122, 70), (238, 180, 36), (106, 56, 32), (232, 104, 36), (36, 36, 44), (240, 236, 224)]); tall = 190 if q != 1 else 160; y0 = y + 212 - tall
            for u in range(66):  # round: dark at its edges, a gleam down one side
                s_ = math.sin(math.pi * (u + .5) / 66); g = .35 + .65 * s_ + (.35 if 14 < u < 20 else 0); d.line((x + u, y0 + 6, x + u, y0 + tall), fill=tuple(min(255, int(v * g)) for v in c))
            d.ellipse((x, y0, x + 66, y0 + 14), fill=(196, 198, 198)); e = (248, 244, 236) if sum(c) < 560 else (190, 30, 30); d.rounded_rectangle((x + 12, y0 + tall * .32, x + 54, y0 + tall * .55), 6, fill=e); d.rectangle((x + 16, y0 + tall * .64, x + 50, y0 + tall * .68), fill=e)
            d.rounded_rectangle((x + 8, y + 236, x + 58, y + 260), 4, fill=(206, 36, 34) if r.random() < .55 else (30, 80, 190)); d.text((x + 16, y + 236), '100', font=ImageFont.truetype(B, 17), fill=(255, 255, 255))
    im.save(O / f'vend{i}.png'); im = Image.new('RGB', (860, 150), body); fit(im, ('つめた〜い', 'ジュース')[i], (60, 22, 800, 128), CREAM if i == 0 else (196, 28, 30), B, 6); im.save(O / f'vtop{i}.png')

# calligraphy, brushed along the strokes KanjiVG gives for each kana
js = (Path(__file__).resolve().parents[2] / 'WebsiteBenVoet/js/kana-strokes.js').read_text(encoding='utf8')
def curve(p, n=26):
    """Points along an svg path of M, C, S, c, s."""
    tk = re.findall(r'[MmCcSs]|-?\d*\.?\d+', p); i = 0; out = []; x = y = 0.; pc = None; cmd = None
    def num():
        nonlocal i; v = float(tk[i]); i += 1; return v
    while i < len(tk):
        if tk[i].isalpha(): cmd = tk[i]; i += 1
        rel = cmd.islower(); ox, oy = (x, y) if rel else (0, 0)
        if cmd in 'Mm': x, y = ox + num(), oy + num(); out.append((x, y)); pc = None; cmd = 'c' if rel else 'C'; continue
        if cmd in 'Cc': a = (ox + num(), oy + num())
        else: a = (2 * x - pc[0], 2 * y - pc[1]) if pc else (x, y)
        b = (ox + num(), oy + num()); e = (ox + num(), oy + num())
        for k in range(1, n + 1): t = k / n; u = 1 - t; out.append(tuple(u ** 3 * q0 + 3 * u * u * t * q1 + 3 * u * t * t * q2 + t ** 3 * q3 for q0, q1, q2, q3 in zip((x, y), a, b, e)))
        x, y = e; pc = b
    return out
KANA = {}
for m in re.finditer(r"['\"]?([ぁ-ん])['\"]?\s*:\s*(\[[^\]]*\]|'[^']*'|\"[^\"]*\"|`[^`]*`)", js):
    KANA[m[1]] = [q for q in re.findall(r"[Mm][^'\"`,|Mm\]]*(?:,[^'\"`|Mm\]]*)*", m[2])]
print('kana', len(KANA), list(KANA)[:5])
def brush(ch, s, seed):
    r = random.Random(seed); im = Image.new('L', (s, s)); d = ImageDraw.Draw(im); k = s / 109
    for st in KANA.get(ch, []):
        p = curve(st); n = len(p)
        for i in range(n - 1):
            for j in range(5):
                t = (i + j / 5) / n; x = p[i][0] + (p[i + 1][0] - p[i][0]) * j / 5; y = p[i][1] + (p[i + 1][1] - p[i][1]) * j / 5; w = k * (5.6 - 2.2 * math.sin(math.pi * min(1, t * 1.15)) + (1.4 if t < .1 else 0)) * (1 if t < .82 else max(.12, (1 - t) / .18)); d.ellipse((x * k - w, y * k - w * .9, x * k + w, y * k + w * .9), fill=255)
    dry = Image.effect_noise((s // 3, s), 90).resize((s, s)).point(lambda v: 255 if v > 58 else 90); return ImageChops.multiply(im, dry).filter(ImageFilter.GaussianBlur(1))
if KANA:
    ks = [c for c in 'あいうえおかきくけこさしすせそたちつてとなにぬねのはひふへほまみむもやゆよ' if c in KANA]
    for i in range(12):
        im = Image.new('RGB', (420, 600), (240, 234, 220)); t = random.Random(i).sample(ks, 2)
        for j, c in enumerate(t): im.paste((24, 20, 22), (72, 14 + j * 270), brush(c, 276, i * 9 + j))
        ImageDraw.Draw(im).rectangle((24, 520, 58, 554), fill=(188, 40, 32)); im.save(O / f'shodo{i}.png')
# rooms seen through office windows from across the block
for i in range(6):
    r = random.Random(60 + i); W, H = 420, 300; warm = i in (2, 5); im = Image.new('RGB', (W, H), (150, 132, 100) if warm else (150, 160, 150)); d = ImageDraw.Draw(im); d.polygon([(0, 0), (W, 0), (W * .8, H * .3), (W * .2, H * .3)], fill=(212, 214, 200) if not warm else (210, 184, 140))
    for q in range(3):
        y0, y1 = H * (.03 + q * .1), H * (.07 + q * .1)
        for x in (.3, .55, .8): d.polygon([(W * x - 40 + q * 8, y0), (W * x + 30 - q * 6, y0), (W * x + 24 - q * 6, y1), (W * x - 34 + q * 8, y1)], fill=(255, 255, 246))
    for q in range(r.randint(3, 6)): x = r.randrange(W); w, h = r.randint(24, 80), r.randint(40, 130); c = r.choice([(70, 72, 70), (96, 84, 66), (120, 124, 118), (44, 46, 52)]); d.rectangle((x, H - h, x + w, H), fill=c)
    if i % 3 == 1:
        for y in range(0, int(H * r.uniform(.4, .95)), 9): d.rectangle((0, y, W, y + 6), fill=(204, 206, 192))
    im.filter(ImageFilter.GaussianBlur(1.2)).save(O / f'room{i}.png')
# contact sheet
fs = sorted(p for p in O.glob('*.png') if p.name not in ('sleeves.png', 'spines.png', 'books.png')); s = Image.new('RGB', (14 * 130, (len(fs) + 13) // 14 * 150), (60, 60, 60)); d = ImageDraw.Draw(s)
for i, p in enumerate(fs): q = Image.open(p).convert('RGB'); q.thumbnail((124, 128)); s.paste(q, (i % 14 * 130, i // 14 * 150)); d.text((i % 14 * 130, i // 14 * 150 + 132), p.stem, fill='white')
s.save(O.parent / 'artsheet.png')
sign('taxi', .62, .19, (250, 232, 170), (150, 24, 26), 'タクシー', None); sign('plate', .33, .165, (24, 92, 62), WHITE, '12-34', None, border=(24, 92, 62)); sign('firm', .5, .12, (222, 160, 28), (120, 20, 22), '夕焼交通', None, border=(222, 160, 28))
