"""Everything painted in the street: signs, shelves, facades, windows. All our own, no real brands."""
import random
from PIL import Image, ImageDraw, ImageFont, ImageFilter

import figure

F = 'C:/Windows/Fonts/'
GO, GM = F + 'YuGothB.ttc', F + 'YuGothM.ttc'
MS = F + 'msgothic.ttc'
PX = 150  # texture pixels per metre


def font(path, size):
    return ImageFont.truetype(path, max(4, int(size)))


def new(w, h, col, px=PX):
    return Image.new('RGBA', (max(4, int(w * px)), max(4, int(h * px))), tuple(col) + (255,))


def fit_text(im, text, box, col, path=GO, vertical=False, heavy=0, squeeze=1.0):
    """Text stretched to fill a box, the way sign painters did it."""
    x0, y0, x1, y1 = [int(v) for v in box]
    if x1 - x0 < 2 or y1 - y0 < 2:
        return
    if vertical:
        n = len(text)
        ch = (y1 - y0) / n
        for k, c in enumerate(text):
            if c == 'ー':  # the long mark stands up in vertical writing
                g = glyph('ー', path, heavy).rotate(-90, expand=True).transpose(Image.FLIP_LEFT_RIGHT)
                w, h = int((x1 - x0) * .16), int(ch * .72)
                paste(im, g, (x0 + (x1 - x0 - w) // 2, int(y0 + ch * k + ch * .14), w, h), col)
                continue
            g = glyph(c, path, heavy)
            small = c in 'ャュョッァィゥェォ'
            f = .66 if small else .9
            w, h = int((x1 - x0) * f), int(ch * f)
            r = min(w / g.width, h / g.height * 1.25)
            w = int(min(w, g.width * r)); h = int(min(h, g.height * r * 1.25))
            paste(im, g, (x0 + (x1 - x0 - w) // (1 if small else 2), int(y0 + ch * k + (ch - h) / 2), w, h), col)
        return
    g = glyph(text, path, heavy)
    r = min((x1 - x0) / g.width, (y1 - y0) / g.height * squeeze)
    w, h = int(g.width * r), int(min(y1 - y0, g.height * r * 1.6))
    paste(im, g, (x0 + (x1 - x0 - w) // 2, y0 + (y1 - y0 - h) // 2, w, h), col)


def glyph(text, path, heavy=0):
    f = font(path, 170)
    b = f.getbbox(text)
    m = Image.new('L', (b[2] - b[0] + 24, b[3] - b[1] + 24), 0)
    ImageDraw.Draw(m).text((12 - b[0], 12 - b[1]), text, 255, font=f, stroke_width=heavy, stroke_fill=255)
    return m.crop(m.getbbox() or (0, 0, 4, 4))


def paste(im, mask, box, col):
    x, y, w, h = box
    if w < 1 or h < 1:
        return
    m = mask.resize((w, h), Image.LANCZOS)
    im.paste(Image.new('RGBA', (w, h), tuple(col) + (255,)), (x, y), m)


def sign(w, h, bg, fg, text, sub=None, vertical=False, path=GO, heavy=5, border=None, sub_col=None, tubes=True, px=PX):
    im = new(w, h, bg, px)
    d = ImageDraw.Draw(im)
    W, H = im.size
    if tubes and sum(bg) > 120:  # the tubes behind the acrylic show as soft bright bars
        g = Image.new('L', im.size, 0)
        gd = ImageDraw.Draw(g)
        n = max(1, round((w if vertical else h) / .3))
        for k in range(n):
            c = (k + .5) / n
            gd.rectangle((W * c - W / n * .2, 0, W * c + W / n * .2, H) if vertical else (0, H * c - H / n * .2, W, H * c + H / n * .2), fill=70)
        g = g.filter(ImageFilter.GaussianBlur(min(W, H) / n * .16 + 1))
        im.paste(Image.new('RGBA', im.size, (255, 255, 255, 255)), (0, 0), g)
        d = ImageDraw.Draw(im)
    p = min(W, H) * .1
    if border:
        d.rectangle((p * .45, p * .45, W - p * .45, H - p * .45), outline=tuple(border), width=max(2, int(p * .3)))
    if vertical:
        cut = H * .8 if sub else H - p
        fit_text(im, text, (p, p, W - p, cut), fg, path, True, heavy)
        if sub:
            fit_text(im, sub, (p * .8, cut + p * .3, W - p * .8, H - p * .9), sub_col or fg, F + 'ariblk.ttf')
    else:
        cut = H * .68 if sub else H - p * 1.2
        fit_text(im, text, (p * 1.4, p * 1.1, W - p * 1.4, cut), fg, path, False, heavy)
        if sub:
            fit_text(im, sub, (p * 1.4, cut + p * .8, W - p * 1.4, H - p * 1.2), sub_col or fg, F + 'ariblk.ttf')
    return im


def neon(w, h, text, col, sub=None, sub_col=None, path=GM, vertical=False, px=PX):
    """Glass tube letters on a dark board: a white core inside the colour."""
    im = new(w, h, (7, 6, 9), px)
    W, H = im.size
    a = Image.new('L', im.size, 0)
    t = Image.new('RGBA', im.size, (0, 0, 0, 0))
    p = min(W, H) * .1
    fit_text(t, text, (p * 1.5, p * 1.2, W - p * 1.5, H * (.66 if sub else .9)), (255, 255, 255), path, vertical, 0)
    a = t.split()[3]
    glow = a.filter(ImageFilter.GaussianBlur(px * .05))
    im.paste(Image.new('RGBA', im.size, tuple(int(c * .55) for c in col) + (255,)), (0, 0), glow)
    im.paste(Image.new('RGBA', im.size, tuple(col) + (255,)), (0, 0), a)
    if sub:
        t2 = Image.new('RGBA', im.size, (0, 0, 0, 0))
        fit_text(t2, sub, (p * 1.5, H * .72, W - p * 1.5, H * .92), (255, 255, 255), F + 'ariblk.ttf')
        im.paste(Image.new('RGBA', im.size, tuple(sub_col or col) + (255,)), (0, 0), t2.split()[3])
    return im


def tiles(w, h, col, grout, tw=.1, th=.05, var=14, px=110, seed=1, stagger=False):
    rnd = random.Random(seed)
    im = new(w, h, grout, px)
    d = ImageDraw.Draw(im)
    y, r = 0.0, 0
    while y < im.height:
        x = -(tw * px / 2 if stagger and r % 2 else 0)
        while x < im.width:
            v = rnd.randint(-var, var)
            d.rectangle((x, y, x + tw * px - 1.6, y + th * px - 1.6), fill=tuple(max(0, min(255, c + v)) for c in col))
            x += tw * px
        y += th * px
        r += 1
    return im


def planks(w, h, col, step=.14, vertical=True, px=90, seed=1):
    rnd = random.Random(seed)
    im = new(w, h, col, px)
    d = ImageDraw.Draw(im)
    n = int((w if vertical else h) / step) + 1
    for k in range(n):
        v = rnd.randint(-16, 16)
        c = tuple(max(0, min(255, q + v)) for q in col)
        a, b = k * step * px, (k + 1) * step * px
        d.rectangle((a, 0, b, im.height) if vertical else (0, a, im.width, b), fill=c)
        d.line((a, 0, a, im.height) if vertical else (0, a, im.width, a), fill=tuple(q // 4 for q in col), width=2)
        for _ in range(7):
            g = rnd.uniform(a, b)
            s = tuple(max(0, q - rnd.randint(6, 20)) for q in c)
            d.line((g, 0, g, im.height) if vertical else (0, g, im.width, g), fill=s)
    return im


def corrugated(w, h, col, step=.076, px=110):
    im = new(w, h, col, px)
    d = ImageDraw.Draw(im)
    import math
    for x in range(im.width):
        f = .62 + .38 * math.sin(x / (step * px) * 2 * math.pi)
        d.line((x, 0, x, im.height), fill=tuple(int(c * f) for c in col))
    return im


def curtain(w, h, kind, seed):
    """A lit room seen through its window."""
    rnd = random.Random(seed)
    base = {'warm': (255, 196, 118), 'cool': (196, 226, 255), 'pink': (255, 128, 150), 'green': (160, 255, 214)}[kind]
    im = new(w, h, tuple(int(c * .8) for c in base), 90)
    d = ImageDraw.Draw(im)
    W, H = im.size
    d.rectangle((0, 0, W, H * .16), fill=base)
    for _ in range(4):  # furniture
        x, y = rnd.uniform(0, W * .8), rnd.uniform(H * .5, H * .85)
        d.rectangle((x, y, x + rnd.uniform(W * .1, W * .35), H), fill=tuple(int(c * rnd.uniform(.12, .4)) for c in base))
    style = rnd.choice(['blinds', 'side', 'lace', 'none', 'side'])
    if style == 'blinds':
        for y in range(0, int(H * rnd.uniform(.5, 1)), 7):
            d.rectangle((0, y, W, y + 4), fill=tuple(int(c * .5) for c in base))
    if style == 'side':
        cc = rnd.choice([(150, 70, 60), (70, 100, 90), (170, 130, 80), (90, 90, 130)])
        for side in (0, 1):
            cw = W * rnd.uniform(.14, .34)
            for k in range(int(cw)):
                f = .55 + .4 * abs(((k * 9 / cw) % 2) - 1)
                x = k if side == 0 else W - 1 - k
                d.line((x, 0, x, H), fill=tuple(int(c * f) for c in cc))
    if style == 'lace':
        im = Image.blend(im, new(w, h, base, 90).resize(im.size), .6)
    if rnd.random() < .22:  # somebody home
        look = dict(top=0, legs=0, fem=rnd.random() < .5, style=rnd.choice(['short', 'bob', 'bun']), hem=.84)
        who = figure.shadow(W, H, look, figure.standing(rnd.choice(['read', 'drink', 'phone'])), rnd.uniform(-.6, .6), 90, rnd.uniform(.28, .68), .62)
        im.paste((30, 20, 22), (0, 0), who)
    return im.filter(ImageFilter.GaussianBlur(3))


COLS = [(178, 44, 40), (32, 74, 128), (34, 96, 74), (206, 160, 52), (226, 216, 196), (126, 48, 92), (108, 62, 40), (24, 26, 34), (206, 104, 44), (92, 138, 160)]


def shelves(w, h, kind, rows=6, seed=3, px=170):
    rnd = random.Random(seed)
    im = new(w, h, (58, 36, 24), px)
    d = ImageDraw.Draw(im)
    W, H = im.size
    rh = H / rows
    for r in range(rows):
        y1 = (r + 1) * rh - rh * .07
        d.rectangle((0, r * rh, W, y1), fill=(30, 18, 14))
        x = 2
        while x < W - 3:
            if kind == 'records' and rnd.random() < .16:  # a sleeve turned to face you
                s = rh * .84
                sleeve(d, x, y1 - s, s, rnd)
                x += s + 3
                continue
            t = rnd.uniform(1.5, 3.4) if kind == 'records' else rnd.uniform(3, 9)
            hh = rh * (rnd.uniform(.82, .86) if kind == 'records' else rnd.uniform(.6, .88))
            c = rnd.choice(COLS)
            d.rectangle((x, y1 - hh, x + t, y1), fill=c)
            if t > 5:
                d.rectangle((x + 1.5, y1 - hh * .8, x + t - 1.5, y1 - hh * .45), fill=tuple(min(255, q + 90) for q in c))
            x += t + .6
        d.rectangle((0, y1, W, (r + 1) * rh), fill=(112, 72, 44))
    return im


def sleeve(d, x, y, s, rnd):
    """A record sleeve of our own: flat shapes, no real covers."""
    a, b, c = rnd.sample(COLS + [(240, 120, 90), (246, 196, 180), (60, 170, 190)], 3)
    d.rectangle((x, y, x + s, y + s), fill=a)
    k = rnd.randrange(5)
    if k == 0:
        d.ellipse((x + s * .25, y + s * .2, x + s * .75, y + s * .7), fill=b)
        d.rectangle((x, y + s * .62, x + s, y + s), fill=c)
    elif k == 1:
        for i in range(4):
            d.rectangle((x, y + s * (.2 + i * .18), x + s, y + s * (.29 + i * .18)), fill=b if i % 2 else c)
    elif k == 2:
        d.polygon([(x, y + s), (x + s * .5, y + s * .3), (x + s, y + s)], fill=b)
        d.rectangle((x + s * .1, y + s * .08, x + s * .6, y + s * .18), fill=c)
    elif k == 3:
        d.ellipse((x + s * .32, y + s * .15, x + s * .68, y + s * .55), fill=(224, 170, 134))
        d.rectangle((x + s * .2, y + s * .52, x + s * .8, y + s), fill=b)
        d.pieslice((x + s * .28, y + s * .08, x + s * .72, y + s * .5), 180, 360, fill=(26, 18, 20))
    else:
        d.rectangle((x + s * .5, y, x + s, y + s), fill=b)
        d.ellipse((x + s * .3, y + s * .3, x + s * .7, y + s * .7), outline=c, width=max(2, int(s * .07)))


def sleeves(n, seed, px=120):
    """A strip of sleeves, for the bins."""
    rnd = random.Random(seed)
    im = Image.new('RGBA', (n * px, px), (0, 0, 0, 255))
    d = ImageDraw.Draw(im)
    for k in range(n):
        sleeve(d, k * px, 0, px - 2, rnd)
    return im


def guitar(body, kind='s', px=520):
    """One electric guitar, hanging, cut out."""
    im = Image.new('RGBA', (int(px * .36), px), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    W, H = im.size
    cx = W / 2
    pts = []
    if kind == 's':
        pts = [(cx - W * .13, H * .60), (cx - W * .34, H * .575), (cx - W * .42, H * .63), (cx - W * .31, H * .74), (cx - W * .45, H * .86), (cx - W * .3, H * .97), (cx, H * .985), (cx + W * .3, H * .97), (cx + W * .45, H * .86), (cx + W * .32, H * .755), (cx + W * .4, H * .68), (cx + W * .3, H * .625), (cx + W * .13, H * .655)]
    else:
        pts = [(cx - W * .12, H * .63), (cx - W * .32, H * .63), (cx - W * .37, H * .69), (cx - W * .29, H * .76), (cx - W * .44, H * .87), (cx - W * .28, H * .975), (cx, H * .985), (cx + W * .28, H * .975), (cx + W * .44, H * .87), (cx + W * .29, H * .765), (cx + W * .36, H * .72), (cx + W * .2, H * .69), (cx + W * .12, H * .71)]
    m = Image.new('L', im.size, 0)
    ImageDraw.Draw(m).polygon(pts, fill=255)
    m = m.filter(ImageFilter.GaussianBlur(W * .045)).point(lambda v: 255 if v > 120 else 0)
    shade = Image.radial_gradient('L').resize((W, int(H * .5)))
    b = Image.new('RGBA', im.size, tuple(body) + (255,))
    dark = Image.new('RGBA', im.size, tuple(int(c * .32) for c in body) + (255,))
    sm = Image.new('L', im.size, 0)
    sm.paste(shade.point(lambda v: min(255, int(v * 1.05))), (0, int(H * .56)))
    im.paste(Image.composite(dark, b, sm), (0, 0), m)
    d.polygon([(cx - W * .2, H * .72), (cx + W * .22, H * .7), (cx + W * .26, H * .86), (cx - W * .02, H * .93), (cx - W * .22, H * .86)], fill=(236, 230, 214) if sum(body) < 560 else (34, 28, 28))
    d.rectangle((cx - W * .062, H * .11, cx + W * .062, H * .73), fill=(172, 116, 66))
    d.rectangle((cx - W * .05, H * .115, cx + W * .05, H * .73), fill=(70, 42, 30))
    for k in range(16):
        y = H * .12 + (H * .6) * (1 - .944 ** (k * 1.55)) / (1 - .944 ** 24.8)
        d.line((cx - W * .05, y, cx + W * .05, y), fill=(210, 205, 190))
    d.polygon([(cx - W * .06, H * .115), (cx - W * .13, H * .09), (cx - W * .09, H * .01), (cx + W * .1, H * .005), (cx + W * .06, H * .115)], fill=(196, 140, 84))
    for y in (.755, .8, .85):
        d.rounded_rectangle((cx - W * .11, H * y, cx + W * .11, H * (y + .017)), 3, fill=(20, 18, 20))
    d.rectangle((cx - W * .1, H * .885, cx + W * .1, H * .9), fill=(200, 200, 204))
    for k in range(6):
        x = cx - W * .038 + k * W * .0152
        d.line((x, H * .06, x, H * .89), fill=(205, 205, 200))
    return im


def amp(w, h, cab=False, seed=0, px=260):
    rnd = random.Random(seed)
    im = new(w, h, (20, 18, 20), px)
    d = ImageDraw.Draw(im)
    W, H = im.size
    top = H * (.05 if cab else .3)
    c = rnd.choice([(46, 42, 44), (94, 82, 62), (64, 28, 26)])
    d.rectangle((W * .05, top, W * .95, H * .94), fill=c)
    for x in range(int(W * .05), int(W * .95), 4):
        d.line((x, top, x, H * .94), fill=tuple(q // 2 for q in c))
    for y in range(int(top), int(H * .94), 4):
        d.line((W * .05, y, W * .95, y), fill=tuple(int(q * .7) for q in c))
    n = 2 if W > H * .9 else 1
    for i in range(n):
        for j in range(2 if cab and H > W * .7 else 1):
            r = min(W * .9 / n, (H * .94 - top) / (2 if cab and H > W * .7 else 1)) * .42
            X = W * .05 + W * .9 * (i + .5) / n
            Y = top + (H * .94 - top) * (j + .5) / (2 if cab and H > W * .7 else 1)
            d.ellipse((X - r, Y - r, X + r, Y + r), outline=tuple(q // 3 for q in c), width=5)
    d.rectangle((W * .05, top, W * .95, H * .94), outline=(196, 176, 128), width=3)
    if not cab:
        d.rectangle((W * .05, H * .07, W * .95, H * .24), fill=(182, 160, 108))
        for k in range(8):
            x = W * (.12 + k * .095)
            d.ellipse((x - H * .035, H * .115, x + H * .035, H * .185), fill=(24, 22, 24))
            d.line((x, H * .15, x + H * .018, H * .125), fill=(240, 236, 220), width=2)
        d.ellipse((W * .9, H * .13, W * .925, H * .17), fill=(255, 60, 40))
    return im


def keyboard(w, h, seed=0, px=260):
    """A synthesizer from above: panel at the back, keys in front."""
    rnd = random.Random(seed)
    im = new(w, h, (30, 28, 32), px)
    d = ImageDraw.Draw(im)
    W, H = im.size
    for k in range(int(W / 13)):
        x = 8 + k * 13
        d.rectangle((x, H * .12, x + 3, H * .4), fill=(90, 88, 96))
        y = H * rnd.uniform(.14, .34)
        d.rectangle((x - 3, y, x + 6, y + 5), fill=rnd.choice([(230, 226, 216), (240, 90, 50), (80, 200, 220), (230, 200, 70)]))
    n = int(w / .024)
    kw = (W - 8) / n
    for k in range(n):
        d.rectangle((4 + k * kw, H * .5, 4 + (k + 1) * kw - 1, H * .97), fill=(236, 232, 222))
    for k in range(n):
        if k % 7 in (0, 1, 3, 4, 5):
            d.rectangle((4 + (k + .68) * kw, H * .5, 4 + (k + 1.32) * kw, H * .78), fill=(16, 14, 18))
    return im


def screen(kind, w=.5, h=.38, px=300):
    import math
    im = new(w, h, (3, 14, 14), px)
    d = ImageDraw.Draw(im)
    W, H = im.size
    for k in range(1, 6):
        d.line((W * k / 6, 0, W * k / 6, H), fill=(8, 44, 44))
        d.line((0, H * k / 6, W, H * k / 6), fill=(8, 44, 44))
    pts = []
    for x in range(W):
        t = x / W * math.pi * 4
        y = {'sine': math.sin(t), 'saw': 1 - 2 * ((t / math.pi / 2 * 1.5) % 1), 'square': 1 if math.sin(t) > 0 else -1, 'tri': 2 / math.pi * math.asin(math.sin(t * 1.5)), 'fm': math.sin(t + 2 * math.sin(t * 3))}[kind]
        pts.append((x, H * (.5 - .34 * y)))
    d.line(pts, fill=(110, 255, 214), width=6)
    return im


def clocks(w, h, seed=2, px=200):
    import math
    rnd = random.Random(seed)
    im = new(w, h, (214, 196, 160), px)
    d = ImageDraw.Draw(im)
    W, H = im.size
    for r in range(5):
        for k in range(int(w / .36)):
            x, y = (k + .5) * .36 * px + rnd.uniform(-4, 4), H * (r + .5) / 5
            s = rnd.uniform(.1, .15) * px
            f = rnd.choice([(120, 62, 34), (30, 28, 30), (196, 158, 66), (158, 40, 36), (232, 232, 226)])
            if rnd.random() < .3:
                d.rectangle((x - s, y - s, x + s, y + s * 1.5), fill=f)
                d.ellipse((x - s * .25, y + s, x + s * .25, y + s * 1.45), fill=(220, 180, 80))
            else:
                d.ellipse((x - s, y - s, x + s, y + s), fill=f)
            i = s * .8
            d.ellipse((x - i, y - i, x + i, y + i), fill=(250, 246, 232))
            a, b = rnd.uniform(0, 6.28), rnd.uniform(0, 6.28)
            d.line((x, y, x + math.cos(a) * i * .8, y + math.sin(a) * i * .8), fill=(20, 18, 20), width=2)
            d.line((x, y, x + math.cos(b) * i * .5, y + math.sin(b) * i * .5), fill=(20, 18, 20), width=3)
    return im


def dial(px=700):
    """The tuner's roof dial, without its needle: the page draws that."""
    import math
    im = Image.new('RGBA', (px, px), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    d.ellipse((2, 2, px - 2, px - 2), fill=(244, 238, 220, 255))
    c = px / 2
    for k in range(-25, 26):
        a = math.radians(k * 2.6)
        r0, r1 = px * (.33 if k % 5 == 0 else .37), px * .42
        d.line((c + math.sin(a) * r0, c * 1.2 - math.cos(a) * r0, c + math.sin(a) * r1, c * 1.2 - math.cos(a) * r1), fill=(20, 100, 50, 255) if k == 0 else (30, 26, 30, 255), width=12 if k == 0 else 7 if k % 5 == 0 else 4)
    fit_text(im, '440', (c - 90, px * .72, c + 90, px * .82), (30, 26, 30), F + 'ariblk.ttf')
    return im


def calligraphy(w, h, seed=1, px=170):
    rnd = random.Random(seed)
    im = new(w, h, (206, 178, 132), px)
    d = ImageDraw.Draw(im)
    W, H = im.size
    ks = list('あいうえおかきくけこさしすせそたちつてとなにぬねのはひふへほ')
    n, m = int(w / .34), 3
    for j in range(m):
        for i in range(n):
            x, y = W * (i + .1) / n, H * (.04 + j * .32)
            s = W / n * .8
            d.rectangle((x, y, x + s, y + H * .28), fill=(250, 246, 236))
            fit_text(im, ks[(j * n + i * 3 + seed) % len(ks)], (x + s * .12, y + H * .03, x + s * .88, y + H * .22), (22, 18, 20), GO, heavy=3)
            d.rectangle((x + s * .78, y + H * .23, x + s * .92, y + H * .255), fill=(200, 40, 34))
    return im


def posters(w, h, seed=4, px=190):
    rnd = random.Random(seed)
    im = new(w, h, (26, 24, 30), px)
    W, H = im.size
    words = ['LIVE', '今夜', 'ROCK', 'JAZZ', '満員', 'BLUES', 'FOLK', '来日', '1984', '弾語り']
    pw = .42 * px
    y = 6
    while y < H - 20:
        x = 5 + rnd.uniform(-20, 0)
        while x < W:
            s = Image.new('RGBA', (int(pw), int(pw * 1.42)))
            d = ImageDraw.Draw(s)
            a, b = rnd.sample([(222, 52, 44), (246, 208, 60), (240, 236, 224), (40, 120, 170), (240, 120, 160), (30, 26, 32), (44, 160, 140)], 2)
            d.rectangle((0, 0, *s.size), fill=a)
            k = rnd.randrange(3)
            if k == 0:
                d.ellipse((pw * .15, pw * .5, pw * .85, pw * 1.2), fill=b)
            elif k == 1:
                d.polygon([(0, pw * 1.42), (pw, pw * .5), (pw, pw * 1.42)], fill=b)
            else:
                d.ellipse((pw * .32, pw * .5, pw * .68, pw * .9), fill=(222, 170, 136)); d.rectangle((pw * .22, pw * .88, pw * .78, pw * 1.42), fill=b)
            fit_text(s, rnd.choice(words), (pw * .08, pw * .07, pw * .92, pw * .42), b, F + 'ariblk.ttf' if rnd.random() < .0 else GO, heavy=5)
            rot = s.rotate(rnd.uniform(-2.5, 2.5), expand=True, resample=Image.BICUBIC)
            im.paste(rot, (int(x), int(y)), rot)
            x += pw + rnd.uniform(2, 9)
        y += pw * 1.42 + 5
    return im


def vending(seed, body, px=210):
    rnd = random.Random(seed)
    im = new(1.0, 1.83, body, px)
    d = ImageDraw.Draw(im)
    W, H = im.size
    fit_text(im, rnd.choice(['つめた〜い', 'コーヒー', 'ジュース']), (W * .1, H * .02, W * .9, H * .1), (250, 246, 236) if sum(body) < 500 else (200, 30, 30), GO, heavy=4)
    d.rectangle((W * .07, H * .12, W * .93, H * .62), fill=(250, 250, 246))
    for r in range(3):
        for k in range(9):
            x, y = W * (.1 + k * .092), H * (.15 + r * .155)
            c = rnd.choice([(214, 34, 38), (30, 96, 180), (40, 140, 80), (244, 190, 40), (120, 62, 34), (236, 110, 40), (40, 40, 48)])
            d.rounded_rectangle((x, y, x + W * .06, y + H * .09), 4, fill=c)
            d.rectangle((x, y + H * .03, x + W * .06, y + H * .05), fill=(248, 244, 236))
            d.rectangle((x, y + H * .105, x + W * .06, y + H * .122), fill=(220, 40, 40) if rnd.random() < .5 else (40, 90, 200))
    d.rectangle((W * .07, H * .74, W * .7, H * .88), fill=(18, 16, 20))
    d.rectangle((W * .78, H * .66, W * .93, H * .84), fill=(60, 58, 64))
    return im


def pavers(w, h, px=80):
    return tiles(w, h, (118, 112, 112), (52, 48, 52), .3, .3, 10, px, 5, True)


def painted(text, w, h, col=(214, 210, 200), px=60):
    rnd = random.Random(8)
    im = Image.new('RGBA', (int(w * px), int(h * px)), tuple(col) + (0,))
    fit_text(im, text, (0, 0, im.width, im.height), col, GO, heavy=9)
    p = im.load()
    for y in range(im.height):
        for x in range(im.width):
            if p[x, y][3] and rnd.random() < .10:
                p[x, y] = tuple(col) + (0,)
    return im


def tower(w, h, seed, px=26):
    """A far office block at night."""
    rnd = random.Random(seed)
    base = rnd.choice([(20, 22, 32), (28, 26, 34), (24, 28, 36)])
    im = new(w, h, base, px)
    d = ImageDraw.Draw(im)
    fl, bw = 3.1 * px, rnd.choice([1.1, 1.4, 1.8]) * px
    y = px * 1.2
    while y < im.height - 4:
        warm = rnd.random() < .4
        on = rnd.random() < .55
        x = px * .5
        while x < im.width - bw * .7:
            if rnd.random() < (.75 if on else .2):
                c = (255, 206, 138) if warm else (206, 226, 240)
                f = rnd.uniform(.35, 1)
                d.rectangle((x, y, x + bw * .8, y + fl * .5), fill=tuple(int(q * f) for q in c))
            else:
                d.rectangle((x, y, x + bw * .8, y + fl * .5), fill=(12, 15, 24))
            x += bw
        y += fl
    return im
