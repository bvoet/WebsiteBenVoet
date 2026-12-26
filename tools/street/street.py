"""The whole street. blender -b -P street.py -- [people 0/1]  ->  work/street.blend"""
import os, sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent))
from things import *
A = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []; PEOPLE = '1' in A[:1]
# a street crosses between z 10.3 and 14: the synth lab and the amps stand on its far side, in the row
FT = Fr((-6.6, 14), (1, 0)); LT = Fr((-6.6, 7.6), (0, 1)); LL = Fr((-9.9, 14), (1, 0)); RT = Fr((6.6, 14), (1, 0)); RF = Fr((6.6, 10.3), (0, -1)); G = lambda g: let(g=g)
def SR(w, d): return Fr((w - .05, d), (0, -1))   # the wall on your right in a shop: from the back towards the door
def SL(): return Fr((.05, 0), (0, 1))            # and on your left: from the door to the back
TWB = lambda: lamp('tubewb', (255, 212, 150), 78.)
pale = paint('pale', (214, 196, 160), .7, 0, .25, streak=False)
def clut(): return let(cl=1)
ped = paint('pedestal', (52, 38, 30), .4, 0, .3, streak=False, coat=.2); slat = timber('slat', (190, 130, 76), .09); panelw = timber('panelw', (168, 116, 70), .18)
brickr = mosaic('brickr', (122, 62, 48), (92, 46, 38), (70, 40, 34), (62, 56, 52), .21, .065, .5, .4); tilew = mosaic('tilew', (196, 192, 178), (176, 174, 164), (150, 146, 132), (104, 100, 94), .1, .05, .5, .14); tileg = mosaic('tileg', (92, 116, 106), (72, 96, 90), (64, 78, 72), (44, 48, 46), .1, .1, 0., .1)

TIRED = dict(l4=1.15, n1=1.3, f4=1.2, l2=.5, t2=.95, t3=.45, t4=.8, n2=.5, n3=.8, f2=.6, f3=.95, l3=.6)
def stack(a, y, out, w, items, side):
    """Lit signs one over another on a steel frame, standing out from the wall; side -1 on the left of the street, 1 on the right."""
    th = .2; y0 = y
    for n, h, e, g in items:
        with G(g):
            z0, z1 = -out - w, -out; box(putty, a - th / 2 + .012, y, z0, a + th / 2 - .012, y + h, z1)
            for s in (-1, 1):
                A_ = a + s * th / 2; neon_ = n == 'f1'; mt = pic(n, e * TIRED.get(n, .75) if not neon_ else 5., 0 if neon_ else (2 if h < 1 else -2)); q = (z1 - .03, -1) if s < 0 else (z0 + .03, 1)
                quad(mt, (A_ + s * .003, y + .03, q[0]), (0, 0, q[1] * (w - .06)), (0, h - .06, 0))
                for p in ((y, z0, y + .035, z1), (y + h - .035, z0, y + h, z1), (y, z0, y + h, z0 + .035), (y, z1 - .035, y + h, z1)): box(alu, A_ - .018, p[0], p[1], A_ + .018, p[2], p[3])
        y += h + .05
    for yy in [y0 + .2 + k * 1.1 for k in range(int((y - y0) / 1.1) + 1)]: box(steel, a - .03, yy, -out, a + .03, yy + .06, 0)
    cyl(steel, (a - .07, y0 - .1, -out + .04), (a - .07, y + .25, -out + .04), .025, 8); cyl(steel, (a, y + .2, -out - w * .6), (a, y + 1., 0), .008, 6)
def pipes(a, y0, y1, n=2):
    for k in range(n):
        r = .03 + .012 * (k % 2); cyl(putty if k % 2 else steel, (a + k * .1, y0, -.06), (a + k * .1, y1, -.06), r, 12)
        for q in range(int((y1 - y0) / 1.4)): box(steel, a + k * .1 - .055, y0 + .5 + q * 1.4, -.07, a + k * .1 + .055, y0 + .54 + q * 1.4, 0)
def meters(a, y, n=2, seed=1):
    r = random.Random(seed)
    for k in range(n): box(putty, a + k * .3, y, -.13, a + .24 + k * .3, y + .34, 0); quad(pane, (a + .04 + k * .3, y + .16, -.134), (.16, 0, 0), (0, .13, 0)); tube(blackm, [(a + .12 + k * .3, y, -.05), (a + .12 + k * .3, y - .4, -.04), (a + .3, y - .5 - .1 * k, -.04)], .012, 6)
    for k in range(0): tube(blackm, [(a - .6 + i * .16, y + .6 + k * .02 + .025 * math.sin(i * 1.7 + k + seed) - .03 * math.sin(math.pi * ((i * .16 + k * .1) % 1.1) / 1.1), -.03 - .008 * k) for i in range(18)], .006 + .002 * (k % 2), 6)
def upper(w, y0, H, m, holes, depth=6, cap=True):
    """The storeys over a shop, its roof edge and flank."""
    wall(m, 0, w, y0, H, [h[:4] for h in holes])
    for h in holes: win(*h[:4], *(h[4:6] or ('dark',)))
    if cap: box(steel, -.03, H - .02, -.06, w + .03, H + .07, .5); box(concrete, 0, H - .5, .3, w, H - .1, depth)
    box(m, 0, y0, .02, .3, H, depth); box(m, w - .3, y0, .02, w, H, depth)
def pil(m, w, H=2.8, e=.1): box(m, 0, 0, 0, e, H, .4); box(m, w - e, 0, 0, w, H, .4)

# ════ Tuner: clocks and tuning ════
tw = 2.7
with at(LT), G(1):
    pil(tile, tw); upper(tw, 2.8, 12.4, tile, [(.35, 4.3, 1.1, 1.3, 'curtain', 'green'), (.35, 7.2, 1.1, 1.3, 'glow', 'warm'), (.35, 10., 1.1, 1.3, 'dark')]); balcony(.35, 7.2, 1.1, 4)
    room(tw, 2.6, 2.55, lino, pale, pale); front(tw, 2.5, 3, 2, .42, tag='tuner')
    for a, z in ((.7, .8), (1.9, .8), (.7, 1.9), (1.9, 1.9)): fixture(a, z, 2.46, 1., TWB())
    signbox(pic('s-tuner', 3.6, 2), .62, 2.62, tw - .68, .52, -.24, -.02, putty)
    r = random.Random(2); spots = [(.38, 2.05, .15), (.78, 1.98, .19), (1.2, 2.08, .14), (1.58, 1.98, .17), (2.0, 2.06, .19), (2.4, 2., .14), (.36, 1.58, .17), (.1, 1.8, .09), (.58, 1.75, .08), (1.02, 1.79, .1), (1.42, 1.76, .09), (1.83, 1.78, .1), (2.28, 1.76, .1), (2.45, 1.5, .12), (.3, 1.2, .13), (.66, 1.18, .11), (1.02, 1.24, .13), (1.44, 1.2, .12), (1.85, 1.22, .13), (2.24, 1.24, .1), (.82, 1.5, .15), (1.24, 1.62, .18), (1.66, 1.52, .15), (2.06, 1.56, .17)]
    with at(T(0, 0, 2.58)):
        for i, (a, y, q) in enumerate(spots): clock(a, y, 0, q, i, i % 5); quad(cards[i % 5], (a + q * .4, y - q * 1.15, -.09), (.07, .004, 0), (0, .05, 0))
    with at(SR(tw, 2.6)):
        for i, (a, y, q, k) in enumerate(((.3, 2.05, .17, 1), (.72, 2.04, .15, 3), (1.12, 2.0, .18, 0), (1.55, 2.08, .14, 4), (1.95, 2.0, .17, 2), (.28, 1.6, .14, 0), (.66, 1.72, .11, 5), (1.05, 1.52, .15, 4), (1.42, 1.72, .115, 5), (1.82, 1.52, .16, 1), (2.2, 1.7, .115, 5))): clock(a, y, 0, q, i + 3, k)
        prop('vintage_grandfather_clock_01', ['vintage_grandfather_clock_01_Body', 'vintage_grandfather_clock_01_MinuteHand', 'vintage_grandfather_clock_01_HourHand'], (.33, .1, -.18))
    with at(SL()):
        for i, (a, y, q, k) in enumerate(((.5, 1.95, .16, 0), (.95, 2.02, .14, 3), (1.4, 1.95, .17, 2), (.5, 1.5, .14, 1), (1., 1.5, .16, 4), (1.6, 1.5, .12, 5))): clock(a, y, 0, q, i + 5, k)
    # the bench along the back, its lamp and vice; a case of forks and movements in the window
    box(ped, .15, .1, 1.95, 1.9, .82, 2.5); box(ply, .1, .82, 1.88, 1.95, .87, 2.55); prop('desk_lamp_arm_01', 'desk_lamp_arm_01', (.55, .87, 2.3), .5, 1.); prop('bench_vice_01', 'bench_vice_01', (1.3, .87, 2.1), .3); prop('mantel_clock_01', 'mantel_clock_01', (1.7, .87, 2.3)); prop('metal_stool_01', 'metal_stool_01', (1., .1, 1.5), .4, .7)
    box(ped, .15, .1, .25, 1.75, .74, .75); box(ply, .13, .74, .22, 1.77, .77, .78); box(red, .16, .771, .25, 1.74, .776, .75)
    for i in range(9):
        a = .27 + i * .165; h = .16 - i * .011; box(walnut, a - .05, .776, .5, a + .05, .82, .6); cyl(chrome, (a, .82, .55), (a, .86, .55), .005, 8); tube(chrome, [(a - .011, .86 + h, .55), (a - .011, .875, .55), (a, .862, .55), (a + .011, .875, .55), (a + .011, .86 + h, .55)], .0042, 8)
    for i in range(6):
        with at(T(.32 + i * .25, .87, .36) @ Rt('X', 16)): clock(0, 0, .03, .085, i, (0, 3, 1)[i % 3])
    # the dial over the door, lit from inside; the page swings its needle
    pipes(2.48, 2.9, 12, 2); meters(1.75, 3.6, 1, 3); ac(.55, 6.25); 
with G(1):
    x, y, z, q = -6.6 + .98, 4.35, 8.55, .62; cyl(blackg, (x, y, z), (x, y, z + .24), q, 48); d_ = pic('dial', 2.3, 0, rough=.2, coat=1.)
    put(d_, [(x + math.cos(t) * q * .95, y + math.sin(t) * q * .95, z - .004) for t in (k * math.pi / 32 for k in range(64))], [tuple(range(64))], [[(.5 + math.cos(k * math.pi / 32) * .5, .5 + math.sin(k * math.pi / 32) * .5) for k in range(64)]]); ring(gold, x, y, z - .002, q * .975, .03, 64); ring(blackg, x, y, z + .01, q * 1.02, .035, 64)
    for yy in (4.1, 4.6): box(steel, -6.6, yy, z + .1, x - q * .9, yy + .05, z + .15)
with at(LT): stack(1.9, 3.4, .1, .8, [('t1', .56, 2.6, 9), ('t2', 1.9, 2.3, 9), ('t3', .6, 2.4, 9), ('t4', 1.5, 2.6, 9)], -1)

# ════ Synth Lab ════
lw = 3.3
with at(LL), G(2):
    pil(tilew, lw); upper(lw, 2.8, 9.4, tilew, [(1.0, 4.3, 1.3, 1.25, 'blind'), (1.0, 7., 1.3, 1.25, 'dark'), (2.45, 4.3, .6, 1.25, 'dark')])
    room(lw, 2.8, 2.55, lino, cream, paint('labwall', (120, 128, 128), .6, 0, .2, streak=False)); front(lw, 2.5, 4, 2, 0, tag='lab')
    for a, z in ((.8, .7), (2.4, .7), (.8, 1.9), (2.4, 1.9)): fixture(a, z, 2.46, 1.2)
    box(blackm, 1., 2.62, -.2, lw - .02, 3.14, -.02); quad(pic('s-lab', 8.), (1.03, 2.65, -.206), (lw - 1.08, 0, 0), (0, .46, 0)); [cyl(steel, (a, 3.12, -.1), (a, 3.6, 0), .01, 6) for a in (1.3, 2.9)]
    modular(.25, 1.05, 2.6, 1.7, .95, 3); modular(2.05, 1.05, 2.6, 1.05, .95, 8)
    for k, kind in enumerate(('sine', 'saw', 'square', 'fm')): scope(.3 + k * .72, 2.02 - .02, 2.42, kind, .4)
    box(ply, .1, 1.98, 2.35, lw - .1, 2.0, 2.78); box(ped, .1, .1, 2.2, lw - .1, .9, 2.75); [synth_ for synth_ in ()]
    for k in range(3):
        with at(T(.2 + k * 1.02, .9, 2.2)): synth(.94, .32, k)
    def stand(a, z, turn, levels, sd):
        with at(T(a, .1, z) @ Rt('Y', turn)):
            for q in (.06, .9): [cyl(blackm, (q, 0, .05), (q, 1.24, .28), .016, 10), cyl(blackm, (q, 0, .42), (q, .9, .2), .014, 10)]
            for k, y in enumerate(levels):
                box(blackm, .02, y - .03, .02 + k * .07, .94, y, .34 + k * .07)
                with at(T(0, y, .02 + k * .07) @ Rt('X', -8)): synth(.96, .3, sd + k)
    stand(.2, .3, 0, (.62, .92, 1.22), 1); stand(1.2, .3, 0, (.5, .8, 1.1), 9); stand(2.2, .3, 0, (.62, .92, 1.2), 3); stand(1.15, 1.3, 8, (.7, 1.0), 6)
    with at(SR(lw, 2.7)):
        modular(.3, 1.0, 0 - .16, 1.4, .95, 14); box(ped, .2, .1, -.42, 1.9, .9, 0)
        with at(T(.4, .9, -.4)): synth(1., .3, 2)
        scope(1.75, 1.5, -.36, 'fm', .42); box(ply, 1.7, 1.48, -.38, 2.3, 1.5, 0)
    pipes(.55, 3.4, 9, 1); meters(2.5, 3.65, 2, 5); ac(2.55, 6.2)
with at(LT): stack(2.58, 3.5, .46, .98, [('l1', 1.7, 2.4, 2), ('l2', .62, 2.4, 9), ('l3', .62, 2.6, 9), ('l4', 1.5, 2.2, 9)], -1)

# ════ Tone Match ════
with at(RT), G(7):
    pil(tileg, lw); upper(lw, 2.8, 10.6, tileg, [(.35, 4.3, .7, 1.25, 'dark'), (1.3, 4.3, 1.2, 1.25, 'curtain', 'warm'), (.9, 7.1, 1.4, 1.25, 'blind')])
    room(lw, 2.8, 2.55, lino, panelw, panelw); front(lw, 2.5, 4, 1, 0, blackm, tag='tone')
    for a, z in ((.8, .7), (2.4, .7), (.8, 1.9), (2.4, 1.9)): fixture(a, z, 2.46, 1., TWB())
    signbox(pic('s-tone', 4.4, 2), .04, 2.62, 2.26, .5, -.26, -.02, blackm)
    r = random.Random(11)
    def pile(a, z, kinds, w=.72):
        y = .1
        for k, (kd, h, p) in enumerate(kinds): amp(a + r.uniform(-.01, .01), y + .015, z, w, h, .3, kd, p); y += h + .03
    pile(.12, 2.4, [(0, .74, False), (0, .74, False), (0, .28, True)]); pile(.9, 2.4, [(1, .62, True), (1, .5, True), (2, .46, True)]); pile(1.68, 2.4, [(2, .6, True), (3, .52, True), (0, .5, True)]); pile(2.46, 2.4, [(3, .74, False), (3, .28, True), (1, .55, True)])
    with at(SL()): pile(.55, -.34, [(2, .55, True), (1, .48, True), (0, .46, True)], .66); pile(1.3, -.34, [(0, .74, False), (0, .28, True), (3, .5, True)], .7)
    with at(T(1.9, 0, .55) @ Rt('Y', -28)): amp(0, .115, 0, .68, .52, .28, 1); amp(.06, .67, .02, .54, .42, .24, 0)
    with at(T(.35, 0, .5) @ Rt('Y', -34)): amp(0, .115, 0, .62, .5, .28, 2)
    with at(T(2.72, 0, 1.1) @ Rt('Y', -40)): amp(0, .115, 0, .5, .46, .26, 3)
    with at(T(1.35, .87, 1.2) @ Rt('Y', -35) @ Rt('X', 8)): guitar('s', (176, 34, 30), None, rosew)
    for s in (-.12, .12): cyl(blackm, (1.35 + s, .1, 1.05), (1.35, .75, 1.32), .01, 8)
    cyl(blackm, (1.35, .1, 1.55), (1.35, 1.0, 1.3), .01, 8)
    pipes(2.95, 3.4, 10, 1); meters(.5, 3.7, 2, 9); ac(2.7, 6.3)
with at(RF): stack(.12, 3.5, .46, .98, [('n1', 1.7, 2.6, 7), ('n2', .62, 2.4, 9), ('n3', .62, 2.6, 9), ('n4', 1.9, 2.3, 9)], 1)

# ════ Fretboard: guitars ════
with at(RF), G(8):
    pil(brickr, tw); upper(tw, 2.8, 13., brickr, [(.95, 4.2, 1.2, 1.4, 'curtain', 'pink'), (.95, 7.1, 1.2, 1.4, 'dark'), (.95, 10., 1.2, 1.4, 'glow', 'warm')]); balcony(.95, 7.1, 1.2, 8)
    room(tw, 2.6, 2.55, panelw, slat, slat); front(tw, 2.5, 3, 0, 0, tag='fretboard')
    for a, z in ((.7, .8), (1.9, .8), (.7, 1.9), (1.9, 1.9)): fixture(a, z, 2.46, 1., TWB())
    signbox(pic('s-fret', 3.4, 2), .06, 2.62, tw - .68, .52, -.24, -.02, putty)
    SB, HB = ((214, 140, 50), (60, 22, 14)), ((196, 70, 40), (70, 16, 14))
    row = [('s', (232, 222, 196), None, rosew), ('l', *HB, None), ('t', (222, 176, 92), None, maple), ('e', (152, 34, 34), (60, 14, 16), None), ('s', *SB, maple)]
    def hang(a, y, z, k, tilt=0, yaw=0):
        with at(T(a, y, z) @ Rt('Y', yaw) @ Rt('Z', tilt)): guitar(*k)
        box(blackm, a - .03, y + .74, z + .02, a + .03, y + .8, z + .12)
    with at(T(0, 0, 2.5)):
        rg = random.Random(8); tag = paint('tag', (226, 214, 150), .8, 0, .1, streak=False); more = [('s', (30, 60, 110), None, maple), ('l', *SB, None), ('t', (150, 40, 34), None, maple), ('e', (24, 22, 24), (24, 22, 24), None)]
        for i in range(8): k = (row + more)[(i * 5) % 9]; hang(.22 + i * .325, 1.44 + .05 * (i % 2), -.03 * (i % 2), k, rg.uniform(-3, 3), rg.uniform(-8, 8)); quad(tag, (.2 + i * .325, 1.62 + rg.random() * .1, -.09), (.06, 0, 0), (0, .09, 0))
        for i, k in enumerate([('a', (150, 84, 40), None, rosew), ('t', (40, 60, 70), None, rosew), ('l', (30, 28, 30), None, None), ('a', (176, 112, 60), None, rosew)]): hang(.4 + i * .56, .44, -.02, k, (-1) ** i * 2)
    with at(SL()):
        for i, k in enumerate([('l', (206, 160, 60), None, None), ('s', (60, 110, 130), None, rosew), ('e', *SB, None), ('t', (200, 196, 180), None, rosew), ('s', (140, 36, 30), None, maple), ('l', *HB, None)]): hang(.3 + i * .37, 1.42 + .04 * (i % 2), -.1 - .03 * (i % 2), k, (-1) ** i * 2.2)
        for i, k in enumerate([('a', (168, 100, 50), None, rosew), ('s', (24, 24, 26), None, maple), ('l', *HB, None)]): hang(.6 + i * .6, .46, -.12, k)
    for a, z, yaw, k in ((.95, .75, -42, ('s', *SB, rosew)), (1.6, .6, -48, ('l', *HB, None)), (2.2, .55, -52, ('a', (170, 100, 48), None, rosew)), (1.35, 1.35, -40, ('t', (224, 180, 100), None, maple))):
        with at(T(a, .1, z) @ Rt('Y', yaw)):
            with at(T(0, .36, 0) @ Rt('X', 9)): guitar(*k)
            for s in (-.13, .13): tube(blackm, [(s, 0, -.1), (s, .12, -.02), (s * .4, .3, .13)], .009, 8)
            tube(blackm, [(0, 0, .34), (0, .55, .19), (0, .86, .17)], .01, 8)
    pipes(2.45, 2.9, 12.5, 2); meters(1.8, 3.65, 2, 7); ac(1.75, 6.); 
with at(RF): stack(.98, 3.4, .1, .8, [('f1', 1.9, 3., 8), ('f2', .6, 2.4, 9), ('f3', .6, 2.4, 9), ('f4', 1.6, 2.3, 9)], 1)

# ════ Songbook ════
sw = 2.85
with at(FT), G(3):
    box(boards, 0, 2.75, 0, sw, 3.75, .2); box(boards, 0, 4.8, 0, sw, 5.5, .2); box(boards, 0, 3.75, 0, .35, 4.8, .2); box(boards, 2.45, 3.75, 0, sw, 4.8, .2); box(boards, 0, 2.5, .2, .1, 6, 7); box(boards, sw - .1, 2.5, .2, sw, 6, 7)
    for a in (0, .95, 1.87, sw - .13): box(beam, a, .1, -.05, a + .12, 2.75, .15)
    box(beam, 0, 2.32, -.06, sw, 2.52, .15); quad(sheet('shoji', (255, 204, 138), 1.25, .42, .75, 3), (.35, 3.75, .2), (2.1, 0, 0), (0, 1.05, 0))
    for k in range(12): box(beam, .3 + k * .195, 3.7, -.12, .335 + k * .195, 4.86, -.08)
    for y in (3.72, 4.8): box(beam, .25, y, -.13, 2.5, y + .05, .02)
    room(sw, 2.7, 2.45, lino, dark, dark)
    for a in (.8, 2.0): fixture(a, .8, 2.38, 1.1, TWW()); fixture(a, 1.9, 2.38, 1.1, TWW())
    for k in range(6):
        y = .3 + k * .35; box(ply, .1, y - .025, 2.28, sw - .1, y, 2.6); spine_run(.12, sw - .12, y, 2.3, h=.27, thick=3.6, vary=.09)
        box(ply, sw - .32, y - .02, .2, sw - .06, y, 2.3); spine_run(sw - .3, 2.25, y, .25, 1, .27, 3.6, .09); box(ply, .06, y - .02, .2, .32, y, 2.3); spine_run(.3, 2.25, y, .25, -1, .27, 3.6, .09)
    box(ply, .75, .1, 1.05, 1.75, .85, 1.5); box(ply, .72, .85, 1.02, 1.78, .88, 1.53); [box(books, .8 + i * .19, .88, 1.08, .96 + i * .19, .9 + (i % 3) * .03, 1.3, None, spine(i * 9)) for i in range(5)]
    for k in (0, 1, 2):
        a = .97 + (k - 1) * .93 + (.02 if k else .08)
        for p, q, r_, t in ((a, .12, a + .06, 2.32), (a + .84, .12, a + .9, 2.32), (a, .12, a + .9, .45), (a, 1.2, a + .9, 1.24), (a, 2.26, a + .9, 2.32)): box(beam, p, q, .04, r_, t, .075)
        quad(pane, (a + .06, .45, .057), (.78, 0, 0), (0, 1.8, 0))
    kawara(-.05, sw - .01, 2.52, 2.92, 0, .82); kawara(-.1, sw + .05, 5.4, 6.1, -1., .7); signbox(pic('song', 1.3, 1), .55, 3.02, 1.75, .5, -.16, -.03, beam, .03)
    covers = [paint(f'cover{k}', c, .5, 0, .15, streak=False) for k, c in enumerate(((186, 166, 126), (120, 40, 34), (52, 66, 82), (206, 194, 164), (74, 82, 60), (150, 120, 80)))]; pages = paint('pages', (212, 198, 164), .9, 0, .2, streak=False)
    with clut():
        for x0 in (.18, 1.95):
            box(ply, x0, .55, -.66, x0 + .75, .6, -.12)
            for a in (.04, .69): box(beam, x0 + a, .1, -.62, x0 + a + .04, .55, -.16)
            for i in range(5):
                for j in range(3):
                    y = .6
                    for _ in range(R.randint(2, 7)):
                        t = R.uniform(.012, .028); a = x0 + .03 + i * .142 + R.uniform(-.006, .006); z = -.63 + j * .165 + R.uniform(-.006, .006); c = R.choice(covers); box(pages, a + .003, y + .002, z + .004, a + .125, y + t - .002, z + .15); box(c, a, y, z, a + .128, y + .0025, z + .152); box(c, a, y + t - .0025, z, a + .128, y + t, z + .152); box(c, a, y, z, a + .003, y + t, z + .152); y += t + .0006

# ════ Collection ════
cw = 2.75
with at(FT @ T(2.85)), G(4):
    pil(tile, cw); record_shop(.1, cw - .2); upper(cw, 2.8, 7.4, tile, [(.3, 4.45, 1., 1.25, 'show', 'pink'), (1.5, 4.45, 1., 1.25, 'dark')], 9)
    box(steel, .02, 2.46, -.1, cw - .02, 2.8, .1)
    for a in (.1, cw - .15): box(alu, a, .1, -.02, a + .05, 2.46, .06)
    box(alu, .1, 2.4, .03, cw - .1, 2.46, .16); box(alu, .1, .1, .03, cw - .1, .115, .16); dw = (cw - .3) / 3
    for k, (a, z) in enumerate(((.15, .11), (.15 + dw * .12, .06), (.15 + dw * 2, .06))):
        with let(cl=f'collection{k}'):
            for p, q, r_, t in ((a, .115, a + .05, 2.4), (a + dw - .05, .115, a + dw, 2.4), (a, .115, a + dw, .26), (a, 2.34, a + dw, 2.4)): box(alu, p, q, z, r_, t, z + .035)
            quad(pane, (a + .05, .26, z + .017), (dw - .1, 0, 0), (0, 2.08, 0)); box(blackm, a + dw - .04, 1., z - .012, a + dw - .015, 1.22, z)
    g = .15 + dw * 2
    for i, (a, y, s) in enumerate(((.12, 1.72, .3), (.45, 1.75, .28), (.13, 1.3, .27))): quad(posters[i], (g + a, y - .1, .055), (s, .004 * i, 0), (0, s * 1.41, 0))
    quad(posters[4], (.3, 1.62, .05), (.34, 0, 0), (0, .48, 0)); quad(cards[4], (.72, 1.86, .05), (.2, .01, 0), (0, .14, 0))
    for a in (.75, 2.): fixture(a, -.3, 2.5, .9, TWW())
    awning(.02, cw - .02, 2.86); signbox(pic('sign', 4.2, 2), .06, 2.98, cw - .12, .66, -.24, -.02, putty)
    for a in (.4, cw - .4): box(steel, a, 3.64, -.2, a + .04, 3.7, .02); cyl(steel, (a + .02, 3.66, -.2), (a + .02, 4., 0), .008, 6)
    with G(9): signbox(pic('sign2f', 1.7, -3), .12, 6.28, 1.62, .55, -.16, -.02, putty, .025)
    with clut():
        for a in (.12, 1.8):
            p, q = a, a + .8; box(ply, p, .2, -.74, q, .23, -.14); box(ply, p, .23, -.75, q, .62, -.73); box(ply, p, .23, -.15, q, .74, -.13); box(ply, p - .015, .2, -.75, p, .74, -.13); box(ply, q, .2, -.75, q + .015, .74, -.13); box(ply, p, .44, -.73, q, .46, -.15); lp_row(p + .06, q - .06, .47, -.69, lean=-.16, n=62, step=.0072)
            for u in (p + .06, q - .06):
                for v in (-.68, -.2): cyl(blackm, (u - .012, .145, v), (u + .012, .145, v), .045, 12)
            quad(cards[3], (p + .2, .27, -.755), (.4, .008, 0), (0, .28, 0))
        prop('plastic_crate_02', 'plastic_crate_02', (1.32, .1, -.42), .2, .8)
    prop('exterior_aircon_unit', 'exterior_aircon_unit_rusted', (2.2, 5.92, -.24))
    for u in (1.92, 2.45): box(steel, u, 5.88, -.45, u + .04, 5.92, 0); cyl(steel, (u + .02, 5.9, -.42), (u + .02, 5.6, 0), .012, 6)
    tube(putty, [(2.62, 6.1, -.1), (2.66, 5.9, -.06), (2.66, 4.2, -.05), (2.66, 3.72, -.05)], .028, 10); meters(.06, 3.84, 1, 4)

# ════ Concerts: a club down the stairs ════
with at(FT @ T(7.6)), G(5):
    bl = paint('blackwall', (26, 23, 26), .55, 0, .5); wine = paint('wine', (74, 16, 26), .5, 0, .3, streak=False)
    pil(bl, cw, 2.8, .12); upper(cw, 2.8, 7.7, bl, [(.25, 4.5, 1., 1.2, 'dark'), (1.5, 4.5, 1., 1.2, 'show', 'warm')], 9)
    RB = lambda: lamp('redbulb', (255, 70, 76), 120.)
    box(lino, .05, .06, 0, cw - .05, .1, 1.3); box(wine, 0, .1, .02, .05, 2.5, 3.2); box(wine, cw - .05, .1, .02, cw, 2.5, 3.2); box(wine, 0, .1, 3.2, cw, 2.5, 3.3); box(blackm, 0, 2.5, .02, cw, 2.56, 3.3)
    for i in range(7): box(dirtyc, .1, .1 - (i + 1) * .17 if i else .06, 1.3 + i * .26, 1.55, .1 - i * .17, 1.56 + i * .26)
    box(blackm, -.05, -2.2, 0, cw + .05, -2.1, 3.6); box(blackm, 1.55, -2.1, 1.3, 1.6, .08, 3.3); box(lino, 1.55, .06, 1.3, cw, .1, 3.3); box(wine, 0, -2.1, 1.3, .1, .1, 3.3); box(wine, 0, -2.1, 3.2, cw, .1, 3.3)
    for a, z in ((.8, .45), (2., .45), (.8, 1.9), (.8, 2.8)): fixture(a, z, 2.42, .9, lamp('pinktube', (255, 80, 110), 95.))
    # the ticket window, with its lamp; bills pasted over bills
    box(blackm, 1.75, .1, 1.1, cw - .05, 1.0, 1.7); box(ply, 1.72, 1.0, 1.05, cw - .05, 1.04, 1.7); box(blackm, 1.75, 1.9, 1.1, cw - .05, 2.5, 1.7); quad(sheet('till', (255, 206, 140), 3., .5, .8), (1.8, 1.04, 1.65), (.9, 0, 0), (0, .86, 0)); quad(pane, (1.78, 1.04, 1.12), (.92, 0, 0), (0, .86, 0))
    rr = random.Random(5)
    def bills(w, y0, y1, dens):
        for i in range(int(w / .3)):
            y = y0
            while y < y1:
                s = rr.choice((.2, .27, .33, .4)); g_ = rr.uniform(-.06, .06); quad(rr.choice(posters), (i * .3 + rr.uniform(-.05, .05), y, -.004 - rr.random() * .02), (s, s * g_, 0), (-s * 1.41 * g_, s * 1.41, 0)); y += rr.uniform(.22, .4)
    with at(T(.08, 0, 3.2)): bills(2.6, .3, 2.2, 1)
    with at(SR(cw, 1.05)): bills(1., .3, 2.2, 1)
    with at(SL()): bills(3., .3, 2.2, 1)
    for a, z in ((.5, .5), (1.4, .5), (2.3, .5), (.8, 1.6), (.8, 2.7)): put(RB(), [(a + math.cos(t) * .035, 2.4, z + math.sin(t) * .035) for t in (k * math.pi / 5 for k in range(10))], [tuple(range(10))], [[(0, 0)] * 10]); cyl(blackm, (a, 2.41, z), (a, 2.5, z), .05, 12)
    np_, nq_ = shine('neonp', (255, 60, 130), 15.), shine('neonq', (255, 60, 130), 6.)
    for k, (p, q) in enumerate((((.13, .22), (.13, 1.24)), ((.13, 1.32), (.13, 2.36)), ((.2, 2.43), (1.32, 2.43)), ((1.42, 2.43), (cw - .2, 2.43)), ((cw - .13, 2.36), (cw - .13, 1.32)), ((cw - .13, 1.24), (cw - .13, .22)))): tube(nq_ if k == 1 else np_, [(*p, -.03), (*q, -.03)], .0075, 8); [cyl(blackm, (*e, -.03), (*e, .01), .012, 8) for e in (p, q)]
    tube(blackm, [(.13, 1.28, -.03), (.09, 1.3, -.01), (.09, 2.5, -.01)], .006, 6); box(blackm, .3, 2.5, -.12, .62, 2.6, 0)
    box(blackm, .03, 2.62, -.2, cw - .03, 3.55, -.02); quad(pic('s-concerts', 8.), (.06, 2.65, -.206), (cw - .12, 0, 0), (0, .86, 0)); 
    for a in (.4, 1.35, 2.3): tube(steel, [(a, 3.52, -.04), (a, 3.72, -.3), (a, 3.7, -.5)], .01, 6); cyl(blackm, (a, 3.72, -.5), (a, 3.6, -.44), .055, 14)
    with clut(): signbox(pic('full', 2.2, -1), .1, .36, .42, 1.1, -.75, -.56, blackm, .025); box(blackm, .08, .1, -.8, .54, .34, -.5)
    pipes(1.38, 3.6, 7.6, 1); ac(.55, 6.2); meters(1.2, 3.85, 2, 12)

# ════ Kana: the writing school ════
with at(FT @ T(10.35)), G(6):
    wash = paint('washi', (206, 196, 172), .85, 0, .6)
    box(wash, 0, 3.55, 0, sw, 3.75, .2); box(wash, 0, 4.85, 0, sw, 5.3, .2); box(boards, 0, 2.75, 0, sw, 3.55, .2); box(boards, 0, 2.5, .2, .1, 6, 7); box(boards, sw - .1, 2.5, .2, sw, 6, 7)
    for a, b in ((0, .2), (1.35, 1.5), (2.65, sw)): box(wash, a, 3.75, 0, b, 4.85, .2)
    for a in (0, 1.37, sw - .13): box(beam, a, .1, -.05, a + .12, 5.4, .15)
    for y in (3.62, 4.84): box(beam, 0, y, -.05, sw, y + .1, .1)
    for a in (.2, 1.5):
        quad(sheet('shoji2', (255, 216, 156), 1.5, .5, .7, 3), (a, 3.75, .16), (1.15, 0, 0), (0, 1.1, 0))
        for k in range(5): box(beam, a + k * .285 - .008, 3.72, .1, a + k * .285 + .008, 4.85, .14)
        for k in range(1, 5): box(beam, a, 3.75 + k * .22 - .006, .105, a + 1.15, 3.75 + k * .22 + .006, .135)
    box(beam, 0, 2.32, -.06, sw, 2.52, .15); room(sw, 2.9, 2.5, lino, wash, wash)
    tatami = timber('tatami', (170, 160, 104), .9); box(tatami, .05, .1, .7, sw - .05, .3, 2.85); box(beam, .05, .1, .66, sw - .05, .31, .7)
    for a, z in ((.8, .7), (2., .7), (.8, 2.), (2., 2.)): fixture(a, z, 2.4, 1., TWB())
    with at(T(0, 0, 2.88)):
        for i in range(12): c, q = i % 6, i // 6; quad(pic(f'shodo{i}', rough=.9), (.2 + c * .42, 1.62 - q * .6 + .01 * (i % 3), -.01), (.36, 0, 0), (0, .514, 0)); box(blackm, .2 + c * .42, 2.13 - q * .6, -.016, .56 + c * .42, 2.14 - q * .6, 0)
    with at(SL()): [quad(pic(f'shodo{(i * 5 + 1) % 12}', rough=.9), (.9 + i * .44, 1.3, -.01), (.36, 0, 0), (0, .514, 0)) for i in range(4)]
    with at(SR(sw, 2.8)): [quad(pic(f'shodo{(i * 7 + 2) % 12}', rough=.9), (.2 + i * .44, 1.3, -.01), (.36, 0, 0), (0, .514, 0)) for i in range(4)]
    for a, z in ((.35, 1.2), (1.65, 1.2), (.35, 2.05), (1.65, 2.05)):
        box(walnut, a, .58, z, a + .9, .61, z + .4); [box(walnut, a + p, .3, z + q, a + p + .04, .58, z + q + .04) for p in (.02, .84) for q in (.02, .34)]; quad(pic(f'shodo{int(z * 4 + a * 3) % 12}', rough=.9), (a + .3, .612, z + .02), (.26, 0, 0), (0, .0005, .36)); box(blackg, a + .66, .61, z + .1, a + .8, .635, z + .28); cyl(ply, (a + .62, .625, z + .05), (a + .64, .625, z + .3), .006, 8)
    for k in (0, 2):
        a = .13 + k * .87
        with let(cl=f'kana{k}'):
            for p, q, r_, t in ((a, .12, a + .05, 2.32), (a + .8, .12, a + .85, 2.32), (a, .12, a + .85, .42), (a, 2.26, a + .85, 2.32)): box(beam, p, q, .04, r_, t, .075)
            for j in range(1, 4): box(beam, a + j * .21, .42, .05, a + j * .21 + .012, 2.26, .066)
            quad(pane, (a + .05, .42, .057), (.75, 0, 0), (0, 1.84, 0))
    for k in range(4):  # the noren
        nm = pic(f'noren{k}', rough=.95); x0 = .42 + k * .51; v, uv = [], []
        for i in range(25):
            for j in range(9): u, w_ = i / 24, j / 8; v.append((x0 + .02 + .455 * u + .018 * math.sin(k * 3 + w_ * 2) * w_, 2.38 - (.72 + .012 * math.sin(u * 5 + k)) * w_ - .012 * math.sin(math.pi * ((u * 3) % 1)) * (1 - w_), -.12 + (.045 * math.sin(u * 9 + k * 2.3) + .02 * math.sin(u * 17 + k)) * w_ - .03 * w_)); uv.append((u, 1 - w_))
        fs = [(i * 9 + j, i * 9 + j + 1, i * 9 + j + 10, i * 9 + j + 9) for i in range(24) for j in range(8)]
        with let(cl=f'noren{k}'): put(nm, v, fs, [[uv[q] for q in f] for f in fs])
    cyl(ply, (.3, 2.39, -.12), (2.55, 2.39, -.12), .014, 10); kawara(0, sw + .05, 2.52, 2.92, 0, .82); kawara(-.05, sw + .1, 5.3, 6., -1., .7); signbox(pic('s-kana', 1.7, 1), .62, 2.98, 1.6, .54, -.16, -.03, beam, .03)

def chochin(x, y, z, r=.155, h=.46, col=(255, 84, 30), e=2.6):
    m = memo_lantern(col, e); p = [(x, y + h * i / 22, z) for i in range(23)]; tube(m, p, [(r * math.sin(math.pi * (.16 + .68 * i / 22)) ** .55 - (.006 if i % 2 else 0)) for i in range(23)], 20)
    for yy in (y - .02, y + h - .01): cyl(blackm, (x, yy, z), (x, yy + .035, z), r * .5, 14)
    cyl(blackm, (x, y + h + .02, z), (x, y + h + .24, z), .004, 5)
@memo
def memo_lantern(col, e):
    m = M('lantern'); k = m.ramp(m.noise(3.), .3, .7, .7, 1.15); return m.set(Base_Color=srgb(170, 40, 24), Emission_Color=srgb(*col), Emission_Strength=m.gain(m.math('MULTIPLY', k, e)), Roughness=.7)
with at(FT @ T(10.35)), G(6): chochin(.22, 1.62, -.5, .17, .5)

# ════ the alley ════
with at(T(0, 0, 14)):
    AL = 12; box(pave, -1, .0, -.02, 1, .06, AL + 6); box(boards, .98, .1, .3, 1.06, 5, AL); box(boards, -1.06, .1, .3, -.98, 5, AL - 1.3)
    r = random.Random(21)
    for s in (-1, 1):
        z = .5; k = 0
        while z < AL - 1.3 - (1.2 if s < 0 else 0):  # a row of tiny bars: a door, a lit window, a noren, a sign, a crate or two
            w_ = 1.55 + r.random() * .4
            with at(Fr((s * .97, z if s < 0 else z + w_), (0, 1) if s < 0 else (0, -1))):
                box(beam, 0, .06, -.06, .06, 2.5, .04); box(beam, 0, 2.0, -.08, w_, 2.1, .03); box(boards, .05, .06, -.03, w_, .8, .02)
                c = r.choice([(255, 190, 110), (255, 170, 90), (255, 206, 140)]); quad(sheet(f'al{s}{k}', c, r.uniform(1.6, 3.2), .5, .8), (.75, .85, -.012), (w_ - .85, 0, 0), (0, 1.1, 0)); quad(sheet(f'ad{s}{k}', c, r.uniform(1.4, 2.6), .5, .9), (.1, .1, -.04), (.55, 0, 0), (0, 1.85, 0))
                for q in range(6): box(beam, .75 + q * (w_ - .85) / 5 - .012, .85, -.05, .75 + q * (w_ - .85) / 5 + .012, 1.95, -.02)
                for q in (.1, .37, .62): box(beam, q, .1, -.07, q + .03, 1.98, -.04)
                nn = pic(f'bn{k % 4}', rough=.95); quad(nn, (.08, 1.52, -.11), (.6, 0, 0), (0, .46, 0)); cyl(ply, (.02, 1.98, -.11), (.74, 1.98, -.11), .01, 6)
                kx = k if s < 0 else k + 3; yb = 2.35 + r.random() * .3; quad(pic(f'bar{kx % 7}', 2., -1), (0.1 if s < 0 else .1, yb, -.02), (0, 0, 0.001), (0, .001, 0))
                if r.random() < .8: box(r.choice([putty, ply, blackm]), .8, .06, -.26, 1.05 + r.random() * .15, .3 + r.random() * .3, -.04)
            zz = z + w_ * .2; x0 = -.97 if s < 0 else .53; yb = 2.3 + r.random() * .35; signbox(pic(f'bar{(k * 2 + (3 if s > 0 else 0)) % 7}', 2., -1), x0, yb, .44, 1., zz, zz + .14, putty, .02)
            if k % 2 == (s > 0): chochin(s * .74, 1.86, zz + .7, .15, .44)
            z += w_ + .05; k += 1
    for zz in (1.2, 3., 4.9, 6.7, 8.8, 10.6): cyl(BULB(), (0, 2.72, zz), (0, 2.78, zz), .032, 10); tube(blackm, [(-1, 2.95, zz), (-.5, 2.86, zz), (0, 2.8, zz), (.5, 2.86, zz), (1, 2.95, zz)], .006, 5)
    for k in range(5): tube(blackm, [(-.8 + .4 * k + .1 * math.sin(i + k), 3.3 + .2 * (k % 3) - .12 * math.sin(math.pi * ((i * .8) % 2.4) / 2.4), i * .8) for i in range(15)], .008, 5)
    signbox(pic('gate2', 2.6, 2), -.98, 3.2, 1.96, .6, -.3, -.1, steel); box(steel, -1.02, 3.78, -.26, 1.02, 3.86, -.14)
    box(plaster, -5., 0, AL, 1.4, 5.2, AL + .2); box(plaster, -5., 0, AL - 1.45, -1.06, 5.2, AL - 1.3); box(pave, -5, 0, AL - 1.4, -1, .06, AL); quad(sheet('bar', (255, 190, 112), 2.6, .5, .95), (-.35, .1, AL - .05), (.75, 0, 0), (0, 1.95, 0)); box(beam, -.42, .1, AL - .15, -.35, 2.1, AL); box(beam, .4, .1, AL - .15, .47, 2.1, AL); box(beam, -.02, .1, AL - .08, .02, 2.05, AL)
    for y0, y1, z0 in ((5.0, 5.3, .1), (4.4, 5.6, 5.)): box(iron, -1.0, y0, z0 + 3, -.55, y0 + .05, z0 + 7)

# ════ behind: blocks, the railway, the mountain ════
far1, far2 = paint('far1', (96, 90, 84), .8, 0, .8), paint('far2', (124, 118, 108), .8, 0, .8)
office(-12.6, 24, 6.2, 15.5, 1, m=far1); office(-6.9, 27, 4.4, 10.6, 2, cols=4, m=far2, lit=.6); office(3.1, 30, 4.6, 10.2, 4, cols=4, m=far1); office(7., 25, 6.4, 16.5, 5, m=far2); office(12.4, 36, 8, 26, 6, m=far1); office(-22, 40, 9, 28, 7, m=far2); office(-13, 52, 5, 19, 8, m=far1); office(11, 58, 9, 21, 9, m=far2)
for x, y, z, w in ((-11.5, 15.5, 26, 2.4), (8.2, 16.5, 27, 2.2), (-6.4, 10.6, 28.5, 1.4), (6.2, 10.2, 31.5, 1.6)): box(far1, x, y, z, x + w, y + 1.7, z + 2.); box(steel, x + w * .3, y + .1, z - .02, x + w * .6, y + 1.5, z)
for x0, x1, y, z in ((-12.6, -6.4, 16., 24.1), (7., 13.4, 17., 25.1), (-6.9, -2.5, 11.1, 27.1), (3.1, 7.7, 10.7, 30.1)): [cyl(steel, (x0, y + q, z), (x1, y + q, z), .022, 5) for q in (.45, .9)]; [cyl(steel, (x0 + i * .9, y, z), (x0 + i * .9, y + .9, z), .02, 5) for i in range(int((x1 - x0) / .9) + 1)]
for i in range(9): a = R.uniform(-3.2, 2.2); q = R.uniform(2.4, 5.4); z = 34 + i * 3; box(dark, a, 0, z, a + R.uniform(1.5, 2.6), q, z + 2); quad(sheet(f'far{i % 3}', ((255, 200, 130), (255, 226, 180), (220, 240, 220))[i % 3], 1.3, .5, .5), (a + .4, q - 1., z - .02), (.45, 0, 0), (0, .55, 0))
office(-3.4, 46, 4.1, 13.4, 12, fl=2.9, cols=5, m=far2, lit=.6); office(.7, 50, 4., 15.4, 14, fl=2.9, cols=5, m=far1, lit=.6)
def roofsign(n, x, y, z, w, h, e, t=0, legs=True):
    signbox(pic(n, e, t), x, y, w, h, z - .2, z, steel, .04); 
    if legs: [cyl(steel, (x + a, y - 1.2, z + .1), (x + a, y + .1, z + .1), .04, 6) for a in (.2, w / 2, w - .2)]; [cyl(steel, (x + a, y - 1.2, z + 1.), (x + a, y + h * .7, z + .05), .03, 6) for a in (.2, w - .2)]
roofsign('camera', -6.55, 13.0, 27, 3.75, 1.7, 6.); roofsign('pachi', -8.15, 10.0, 24, 1.35, 4.7, 2.4, -2, False); roofsign('tokei', 8.35, 11.6, 25, 1.0, 3.5, 1.25, -2, False); roofsign('bank', 9.7, 14.2, 25, 2.2, 1.35, 2.6, 2, False)
box(dirtyc, -40, 7.3, 20.5, 40, 8.3, 23.5); box(dirtyc, -40, 8.3, 20.5, 40, 9.1, 20.62)
for x in range(-38, 40, 2): box(steel, x, 7.35, 20.46, x + .06, 9.1, 20.52)
for x in (-15, -5, 5, 15): box(dirtyc, x - .5, 0, 21, x + .5, 7.3, 23); cyl(steel, (x + 2., 8.3, 23.3), (x + 2., 14.4, 23.3), .1, 12); cyl(steel, (x + 2., 14.15, 23.3), (x + 2., 14.15, 21.7), .03, 8); cyl(steel, (x + 2., 13.3, 23.3), (x + 2., 13.36, 21.8), .025, 8); cyl(steel, (x + 2., 14.4, 23.2), (x + 2., 14.15, 21.9), .012, 6); [cyl(ivory, (x + 2., y_, 22.7), (x + 2., y_, 22.95), .06, 10) for y_ in (13.33, 14.15)]
tube(blackm, [(-40, 13.3, 22), (40, 13.3, 22)], .011, 5); ms = lambda x: 14.1 - .62 * (1 - ((((x - 2) / 10 + 40.5) % 1) * 2 - 1) ** 2); tube(blackm, [(-38 + i * .5, ms(-38 + i * .5), 22) for i in range(153)], .011, 5)
for i in range(38): x = -37 + i * 2.; cyl(blackm, (x, 13.3, 22), (x, ms(x), 22), .006, 4)
for y in (9.45, 9.8): cyl(steel, (-40, y, 20.56), (40, y, 20.56), .025, 6)
for i in range(54): cyl(steel, (-40 + i * 1.5, 9.1, 20.56), (-40 + i * 1.5, 9.8, 20.56), .022, 6)
def aerial(x, y, z, h):
    cyl(alu, (x, y, z), (x, y + h, z), .016, 6)
    for k, l in enumerate((.9, .75, .65, .6, .55, .5)): cyl(alu, (x - l / 2, y + h - .1, z - .5 + k * .2), (x + l / 2, y + h - .1, z - .5 + k * .2), .007, 5)
    cyl(alu, (x, y + h - .1, z - .55), (x, y + h - .1, z + .6), .01, 5)
aerial(-1.9, 7.4, 16.5, 1.7); aerial(2., 7.7, 16., 2.); aerial(4.6, 6., 16., 2.2); aerial(-5.4, 6., 16.5, 2.4)
cyl(concrete, (-3.1, 7.6, 18), (-3.1, 9., 18), .55, 24); cyl(steel, (-3.1, 7.4, 18), (-3.1, 7.7, 18), .5, 12)
def fuji():
    """The mountain fuji.py wore down, set up far behind the roofs at its own light."""
    m = M('fuji'); FLAT.add(m.m); t = m.img(ART / 'fuji.png'); e = m.n('Emission'); e.name = 'FUJI'; m.l(t.outputs[0], e.inputs[0]); m.l(m.gain(.3), e.inputs[1]); tr = m.n('BsdfTransparent'); x = m.n('MixShader'); m.l(t.outputs[1], x.inputs[0]); m.l(tr.outputs[0], x.inputs[1]); m.l(e.outputs[0], x.inputs[2]); m.l(x.outputs[0], m.out.inputs[0])
    w = 860 / 988 * 600; h = w * 470 / 1900; quad(m.m, (34 / 988 * 600 - w / 2, 2.1 + (634.5 - 112) / 988 * 600 - h, 600.), (w, 0, 0), (0, h, 0))
with G(0): fuji()

# ════ the street itself ════
quad(wet, (-30, 0, -3), (60, 0, 0), (0, 0, 15.5))
for i in range(66): box(dirtyc, -20 + i * .6 + .003, -.1, 12.5, -20 + i * .6 + .597, .1 + R.uniform(-.004, .004), 12.65)
for s in (-1, 1):
    for i in range(22): z = -3 + i * .6; box(dirtyc, s * 5.45, -.1, z + .003, s * 5.6, .1 + R.uniform(-.004, .004), z + .597)
    for i in range(24): x = s * (5.6 + i * .6); box(dirtyc, min(x, x + s * .597), -.1, 10.2, max(x, x + s * .597), .1 + R.uniform(-.004, .004), 10.35)
    box(pave, s * 5.6, -.1, -3, s * 6.62, .1, 10.2); 
box(pave, -20, -.1, 12.65, 20, .1, 14.05); office(-17., 14.2, 7., 11, 21); office(10., 14.2, 7., 12.5, 22)
if os.environ.get('ENDS'):   # the walks look down the cross street, which the picture never does: there it ends in more town
    for f_, k in ((Fr((-18.6, 3), (0, 1)), 23), (Fr((18.6, 18), (0, -1)), 24)):
        with at(f_):
            office(0, 0, 7.4, 13., k); office(7.6, .3, 7.4, 9.5, k + 2, m=far1)
            with at(T(9.6 if k == 23 else 4.6, .1, -.85)): vend(k % 2)
    for s in (-1, 1): box(far1, s * 16.8, -.1, 14.4, s * 19.2, 9., 14.8)
    for x, k in ((-17.5, 27), (10.2, 28)):
        with at(Fr((x + 7.3, 10.2), (-1, 0))): office(0, 0, 7.3, 10., k, m=far2)
line = M('line'); w_ = line.ramp(line.math('ADD', line.noise(26., 5, .7), line.math('MULTIPLY', line.noise(2.), .5)), .8, .95)
def worn(m, w): tr = m.n('BsdfTransparent'); mx = m.n('MixShader'); m.set(Base_Color=m.dirt(srgb(150, 146, 134), .6, streak=False), Roughness=.45); m.l(w, mx.inputs[0]); m.l(m.b.outputs[0], mx.inputs[1]); m.l(tr.outputs[0], mx.inputs[2]); m.l(mx.outputs[0], m.out.inputs[0]); FLAT.add(m.m); return m.m
line = worn(line, w_); quad(line, (-4.95, .003, 9.85), (9.9, 0, 0), (0, 0, .28)); [quad(line, (s * 4.95 - .07, .003, -3), (.14, 0, 0), (0, 0, 13.0)) for s in (-1, 1)]
tm = M('tomare'); w_ = tm.ramp(tm.math('ADD', tm.noise(26., 5, .7), tm.math('MULTIPLY', tm.noise(1.3), .6)), .84, .97); t_ = tm.img(ART / 'tomare.png', True); quad(worn(tm, tm.math('MAXIMUM', w_, tm.math('SUBTRACT', 1, t_.outputs[0]))), (-1.75, .0035, 7.3), (3.5, 0, 0), (0, 0, 2.3))
prop('water_manhole_cover', ['water_manhole_cover', 'water_manhole_cover_frame'], (-2.9, -.0355, 9.2), .3); prop('water_manhole_cover', ['water_manhole_cover', 'water_manhole_cover_frame'], (2.8, -.0355, 11.), 1.1)

# poles: concrete, with what the power company hung on them
conc = scan('polec', ph('concrete_wall_008', 'diff'), ph('concrete_wall_008', 'rough', 'exr'), ph('concrete_wall_008', 'disp', 'png'), 1.3, (.5, .48, .45), dirt=.7)
PZ = 12.8 / 11.6; PS = T(0, 2.1, 0) @ Matrix.Diagonal((PZ, PZ, PZ, 1)) @ T(0, -2.1, 0)   # moved back onto the far pavement along the line of sight: in the picture they stand where they stood
for s in (-1, 1):
    CUR['X'] = PS
    x, z = s * 5.35, 11.6; tube(conc, [(x, -.1, z), (x, 14, z)], [.17, .12], 28)
    for y, w_ in ((7.2, .9), (7.8, 1.1), (8.8, 1.2)):
        box(steel, x - w_ / 2, y - .1, z - .17, x + w_ / 2, y - .03, z - .11)
        for a in (-w_ / 2 + .06, 0, w_ / 2 - .06): cyl(ivory, (x + a, y - .03, z - .14), (x + a, y + .1, z - .14), .035, 12); cyl(ivory, (x + a, y + .02, z - .14), (x + a, y + .04, z - .14), .055, 12)
    cx_ = x - s * .34
    if s < 0:
        can = paint('can', (118, 120, 116), .55, .1, .55); cyl(can, (cx_, 5.3, z), (cx_, 6.12, z), .2, 40); cyl(can, (cx_, 6.12, z), (cx_, 6.17, z), .215, 40); cyl(can, (cx_, 5.27, z), (cx_, 5.31, z), .21, 40)
        for k in range(22): t = k * math.pi * 2 / 22; c_, s_ = math.cos(t), math.sin(t); quad(can, (cx_ + c_ * .19, 5.42, z + s_ * .19), (c_ * .075, 0, s_ * .075), (0, .56, 0))
        for y in (5.5, 6.0): box(steel, x, y, z - .05, cx_, y + .06, z + .05); ring(steel, cx_, y + .03, z, .206, .012, 32, 'y')
        for a in (-.09, .09): cyl(ivory, (cx_ + a, 6.17, z), (cx_ + a, 6.32, z), .026, 12); [cyl(ivory, (cx_ + a, 6.2 + q * .04, z), (cx_ + a, 6.215 + q * .04, z), .04, 12) for q in range(3)]; tube(blackm, [(cx_ + a, 6.32, z), (cx_ + a * 1.6, 6.7, z - .05), (x + a * 3, 7.17, z - .14)], .008, 6)
    else: box(putty, x - .2, 5.5, z - .4, x + .2, 6., z - .15); [ring(steel, x, q, z, .15, .01, 24, 'y') for q in (5.6, 5.9)]
    for k in range(7): cyl(steel, (x - .26 * (k % 2), 2.6 + k * .45, z), (x + .26 * (1 - k % 2), 2.6 + k * .45, z), .011, 6)
    box(putty, x - .13, 4.2, z - .28, x + .13, 4.65, z - .14); [tube(blackm, [(x + .1 + .012 * k, 4.3, z - .16), (x + .1 + .012 * k, 7., z - .15)], .009, 6) for k in range(3)]
    for y in (1.2, 1.7, 3.1): ring(steel, x, y, z, .165, .008, 24, 'y')
    quad(pic('town'), (x - .1, 1.75, z - .172), (.2, 0, 0), (0, .5, 0))
    CUR['X'] = Matrix.Identity(4)   # drops to the houses
    for k in (1, 2, 4, 8): # only those that end in front of a wall: the rest would run through the signs
        a = PS @ Vector((x, 6.6 + .27 * k, z - .1)); b = Vector([(s * 6.55, 7.9, 9.9), (s * 6.4, 5.25, 13.9), (s * 3.5, 6.05, 13.9), (s * 6.55, 8.6, 9.2), (s * 1.75, 6.95, 13.9), (s * 9, 8.4, 6.), (s * 5.35, 7.9, 0.), (s * 5.35, 8.7, 0.), (s * 5.5, 5.28, 13.9)][k]); [(box(steel, b.x - .05, b.y - .03, b.z, b.x + .05, b.y + .03, b.z + .12), cyl(ivory, (b.x, b.y, b.z - .05), (b.x, b.y, b.z + .02), .028, 10), tube(blackm, [tuple(b), (b.x + .03, b.y - .14, b.z + .03), (b.x + .09, b.y - .1, b.z + .07), (b.x + .09, b.y - .5, b.z + .08)], .007, 6)) if k in (1, 2, 4, 8) else 0]; sag = .06 * (b - a).length; tube(blackm, [tuple(a.lerp(b, t) - Vector((0, sag * 4 * t * (1 - t), 0))) for t in (i / 20 for i in range(21))], .008 + .004 * (k % 3), 6)
    # the lamp post and its banner
    lx = -3.95
    with G(9) if s < 0 else let():
        if s > 0: continue
        prop('street_lamp_01', 'street_lamp_01', (lx, .1, 12.35)); cyl(lamp('gas', (255, 190, 112), 260.), (lx, 3.42, 12.35), (lx, 3.54, 12.35), .032, 12)
        with clut(): box(steel, lx + .02, 3.03, 12.33, lx + .5, 3.05, 12.35); quad(pic('town'), (lx + .06, 1.98, 12.34), (.42, 0, 0), (0, 1.05, 0))
with at(RT @ T(1.95, .1, -.8)), clut(): vend(1)
with clut():
    for x, z, t, c in ((-5.35, 12.98, 14, (28, 62, 44)), (4.35, 12.95, 196, (96, 30, 30)), (4.0, 13.3, 186, (52, 54, 58)), (-6.05, 9.4, -80, (34, 44, 76))):
        with at(T(x + (1.06 if t == 180 else 0), .1, z) @ Rt('Y', t) @ Rt('X', 6)): bike(c)
    prop('korean_public_payphone_01', 'korean_public_payphone_01', (-1.3, .85, 13.55), 0, .008); box(ped, -1.5, .1, 13.35, -1.1, .85, 13.75)
    P4 = ['potted_plant_01_stem', 'potted_plant_01_pot', 'potted_plant_01_pebbles', 'potted_plant_01_leaves']
    for x, z, s, t in ((-6.25, 9.95, .6, .3), (-.76, 13.8, .5, .6), (6.2, 8.75, .7, 2.), (6.3, 9.9, .5, 1.1), (6.28, 9.5, .42, 4.1), (3.62, 13.75, .5, 2.6), (-3.98, 13.78, .45, 1.9), (6.95 - .6, 9.2, .5, 5.)): prop('potted_plant_01', P4, (x, .1, z), t, s)
    prop('plastic_crate_02', 'plastic_crate_02', (4.02, .1, 13.5), .1, .9); prop('plastic_crate_02', 'plastic_crate_02', (4.03, .4, 13.51), .25, .9); prop('trashbag', 'trashbag', (-5.0, .1, 13.6), .4, .8); prop('small_lpg_tank', 'small_lpg_tank', (.78, .06, 14.35), 0, 1.); prop('metal_trash_can', 'metal_trash_can', (6.25, .1, 8.25), 0, .8)
# nearer than the picture reaches: only their light and their reflection count
for s in (-1, 1):
    with at(Fr((s * 6.6, -6 if s < 0 else 7.58), (0, 1) if s < 0 else (0, -1))):
        wall(concrete, 0, 13.55, 0, 14, [(1 + k * 2.6, y, 1.4, 1.3) for k in range(5) for y in (4.2, 7.2)]); r = random.Random(40 + s)
        for k in range(5):
            quad(sheet('lampc2', (255, 214, 160), 2., .5, .8), (1 + k * 2.6, 4.2, .3), (1.4, 0, 0), (0, 1.3, 0)); quad(lamp(f'near{k % 3}', ((255, 206, 140), (255, 90, 90), (150, 220, 255))[k % 3], (1.6, 2., 1.4)[k % 3]), (.6 + k * 2.6, .5 if k % 3 == 0 else 2.7, -.05), (1.9, 0, 0), (0, 1.7 if k % 3 == 0 else .55, 0))

for x in (-4.6, 4.2): cyl(lamp('front', (255, 206, 150), 150.), (x, 5.5, 5.2), (x, 5.55, 5.2), .13, 16)   # two street lamps on our side, over the edge of the picture: what falls on the front of whoever passes

# ════ people ════
if PEOPLE:
    from folk import *
    lap('scene'); N1 = dict(clothes=('male_casualsuit05', 'shoes04')); F1 = dict(gender=0., clothes=('female_casualsuit01', 'toigo_flats'))
    BL = dict(dye=(14, 11, 10)); D_ = lambda *k: {q: (c, f) for q, c, f in k}
    with at(FT @ T(2.85)), clut(): someone('customer', 1.02, .1, .55, -20, 'browse', skin='young_asian_male', hair='short02', height=.55, dyes=D_(('suit', (92, 98, 84), 1.)), **BL, **N1)
    with at(FT), clut(): someone('reader', 2.2, .1, .8, 150, 'read', skin='old_asian_male', hair='short04', dye=(90, 88, 84), age=.85, clothes=('male_casualsuit03', 'shoes02'))
    with at(T(0, 0, 14)), clut():
        someone('him', -.26, .06, 3.3, 2, 'pocket', clip='07_01', skin='middleage_asian_male', hair='short01', dye=(12, 10, 10), height=.6, coat=(26, 26, 32), clothes=('toigo_male_suit_3', 'shoes04')); someone('her', .24, .06, 3.42, -6, 'stand', clip='07_01', gender=0., skin='young_asian_female', hair='bob01', dye=(16, 11, 10), height=.45, clothes=('toigo_long_full_skirt', 'toigo_fisherman_sweater', 'toigo_flats'), dyes=D_(('sweater', (70, 30, 34), 1.), ('skirt', (40, 38, 42), 1.)))
    with at(FT @ T(7.6)), clut():  # four in a line for tonight, nobody looking our way
        someone('queue0', 2.22, .1, -.3, 62, 'pocket', loose='Left', skin='young_asian_male', hair='short03', height=.6, coat=(34, 38, 50), clothes=('toigo_male_suit_3', 'shoes01'), **BL)
        someone('queue1', 1.72, .1, -.42, 28, 'pocket', gender=0., skin='young_asian_female', hair='long01', clothes=('toigo_long_full_skirt', 'toigo_fisherman_sweater', 'toigo_flats'), dyes=D_(('sweater', (98, 36, 42), 1.), ('skirt', (44, 42, 46), 1.)), **BL)
        someone('queue2', 1.22, .1, -.2, -24, 'pocket', skin='young_asian_male', hair='short01', height=.5, clothes=('male_casualsuit05', 'shoes02'), dyes=D_(('suit', (70, 58, 46), 1.)), **BL)
        someone('queue3', .78, .1, .12, 40, 'look', gender=0., loose='Left', skin='young_asian_female', hair='bob01', height=.45, clothes=('toigo_fisherman_sweater', 'toigo_wool_pants', 'shoes01'), dyes=D_(('sweater', (52, 58, 70), 1.), ('pants', (40, 38, 38), 1.)), **BL)
    with at(FT @ T(10.35)), clut(): someone('teacher', 1.15, .3, 1.0, 62, 'desk', gender=0., age=.7, skin='middleage_asian_female', hair='ponytail01', dye=(20, 15, 13), clothes=('toigo_long_full_skirt', 'toigo_fisherman_sweater', 'toigo_flats'), dyes=D_(('sweater', (74, 80, 92), 1.), ('skirt', (48, 46, 52), 1.)))
    with at(LT), clut(): someone('watchmaker', .9, .1, 1.45, 10, 'work', age=.8, skin='old_asian_male', hair='short04', dye=(80, 78, 74), clothes=('male_elegantsuit01', 'shoes04'))
    with at(LL), clut(): someone('engineer', 1.65, .1, 1.95, 15, 'work', skin='young_asian_male', hair='short03', clothes=('male_casualsuit04', 'shoes01'), **BL)
    with at(RT), clut(): someone('seller', 2.35, .1, 1.75, 20, 'work', skin='middleage_asian_male', hair='short02', clothes=('male_casualsuit01', 'shoes02'), **BL)
    with at(RF), clut(): someone('buyer', .62, .1, 1.62, 14, 'reach', skin='young_asian_male', hair='short03', clothes=('male_casualsuit05', 'shoes01'), dyes=D_(('suit', (84, 80, 74), 1.)), **BL)

lap('built'); flush(); lap('meshes')
from sky import sky, camera
sky(0, 0, .15, mul=(.5, .72, 1.32), glow=(1., .56, .4), g=2.1); camera()
bpy.ops.wm.save_as_mainfile(filepath=str(ROOT / 'work' / os.environ.get('OUT', 'street.blend')), compress=False); lap('saved'); print('OBJECTS', len(S.objects))
