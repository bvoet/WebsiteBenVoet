"""The rooms behind the tools, alive: only light, shadow and paper move, because the upper wall is what a tool leaves in sight.
blender -b walk.blend -P rooms.py -- shop spp pct from:to:step [cpu]   ->  out/room/<shop>-<frame>.exr (the page's own view: the top 700 of 900 rows)
pass: somebody goes by the window, once a round, so it starts and ends with nothing. loop: ends where it began."""
import os, sys, time, math
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent))
W_ = Path(__file__).resolve().parent; sys.argv_ = list(sys.argv); AA = sys.argv[sys.argv.index('--') + 1:]; sys.argv = ['x', '--', '-']
src = (W_ / 'play.py').read_text(encoding='utf8').split('# ── passing ──')[0].replace('FPS, N, C = 24, 576, 26', 'FPS, N, C = 24, 120, 26'); exec(compile(src, 'play.py', 'exec'))
who = AA[0]; SPP, PCT = int(AA[1]), int(AA[2]); F = [int(v) for v in AA[3].split(':')]; CPU = 'cpu' in AA; O = W_ / 'out' / os.environ.get('TO', 'room'); O.mkdir(parents=True, exist_ok=True)
for o in list(S.objects):
    if o.get('who') or o.get('play'): o.hide_render = True
Qs = (W_ / 'walk.py').read_text(encoding='utf8'); Q = eval(Qs.split('\nQ = ')[1].split('\nSIDE')[0]); keys, opens, away, hor = Q[who]; _, x, z, h, yaw = keys[-1]
cam = S.camera; cam.animation_data_clear(); cam.data.animation_data_clear(); cam.location = (x, z, h); cam.rotation_euler = (math.pi / 2, 0, math.radians(yaw)); cam.data.lens = 900 / 1600 * 36; cam.data.shift_y = (700 * hor - 98 - 450) / 1600
FT = Fr((-6.6, 14), (1, 0)); LT = Fr((-6.6, 7.6), (0, 1)); LL = Fr((-9.9, 14), (1, 0)); RT = Fr((6.6, 14), (1, 0)); RF = Fr((6.6, 10.3), (0, -1)); SHOP = dict(tuner=LT, lab=LL, songbook=FT, collection=FT @ T(2.85), concerts=FT @ T(7.6), kana=FT @ T(10.35), tone=RT, fretboard=RF)[who]
def pt(a, y, z): v = SHOP @ Vector((a, y, z)); return Vector((v.x, v.z, v.y))
def lamp_(name, at, power, col, size=.03, kind='POINT', to=None, spread=70):
    l = bpy.data.lights.new(name, kind); l.energy = power; l.color = col; l.shadow_soft_size = size; o = bpy.data.objects.new(name, l); S.collection.objects.link(o); o.location = pt(*at)
    if kind == 'SPOT': l.spot_size = math.radians(spread); l.spot_blend = .8; o.rotation_euler = (pt(*to) - o.location).to_track_quat('-Z', 'Y').to_euler()
    return o
def swing(o, pivot, L, amp, n=2, amp2=.4):   # a bulb on its flex
    for f in range(0, N + 1, 2):
        u = 2 * math.pi * n * f / N; a, b = amp * math.sin(u), amp * amp2 * math.cos(u); o.location = pt(pivot[0] + L * math.sin(a), pivot[1] - L * math.cos(a), pivot[2] + L * math.sin(b)); o.keyframe_insert('location', frame=f)
    lin(o)
asian = dict(skin='young_asian_male', **BL); man = dict(asian, height=.6, hair='short02', clothes=('toigo_male_suit_3', 'shoes04')); lady = dict(gender=0., skin='young_asian_female', height=.5, hair='bob01', clothes=('toigo_female_suit', 'toigo_flats'), **BL)
def by(clip, look, a0, a1, z, pace=1.):   # past the window, in the light of whatever stands across the road
    p, q = pt(a0, 0, z), pt(a1, 0, z); walker('by', clip, [(p.x, p.y), (q.x, q.y)], 4, look, pace=pace)
def seen(pts, clip, look):   # crosses the room in just the round
    q = [pt(a, 0, z) for a, z in pts]; pl = path([(p.x, p.y) for p in q]); walker('seen', clip, [(p.x, p.y) for p in q], 0, look, pace=PACE)
PACE = float(os.environ.get('PACE', 1))
if who == 'tuner': lamp_('car', (1.6, 1.0, -4.6), 3600, (1, .86, .66), .1, 'SPOT', (1.5, 1.9, 2.5), 60); by('07_01', man, -1.2, 4.2, -1.6)
if who == 'lab': lamp_('car', (1.7, 1.0, -3.2), 2400, (.8, .93, 1), .1, 'SPOT', (1.6, 1.95, 2.6), 70); by('16_15', man, 4.6, -1.0, -1.3)
if who == 'songbook': swing(lamp_('bulb', (0, 0, 0), 95, (1, .68, .36), .025), (1.42, 2.44, 1.35), .46, .75)
if who == 'fretboard': swing(lamp_('bulb', (0, 0, 0), 95, (1, .74, .44), .025), (1.35, 2.5, 1.25), .44, .75)
if who == 'collection':
    lamp_('desk', (1.4, .95, .95), 150, (1, .8, .55), .03)
    for k, (a, z_, tn, ph) in enumerate(((.95, 1.55, -30, 0.), (1.8, 1.75, 35, .5))): idler(f'shop{k}', SHOP, a, .1, z_, tn, 'browse', [busy('RightForeArm', 18, 7, ((.05, .5),), ph=ph), busy('LeftForeArm', 16, 6, ((.5, .95),), ph=ph), ev('LowerBack', -12, ((.4, .62),), r=.09), ev('Head', 20, ((.2, .45),), YAW, r=.08), osc('Spine1', 5, 2, ph)], man if k else lady, sway=(3., 2, ph))
if who == 'tone':
    lamp_('low', (1.5, .75, -.1), 170, (1, .72, .4), .03)
    idler('plays', SHOP, 1.35, .1, .45, 8, [('RightArm', -16), ('RightForeArm', -76), ('RightForeArm', 42, YAW), ('LeftArm', -26), ('LeftArm', -30, ROLL), ('LeftForeArm', -96), ('Neck1', 10), ('Head', 12), ('Head', 16, YAW)], [busy('RightForeArm', 26, 10, ((.0, .46), (.54, 1.))), osc('Head', 12, 5), osc('Spine1', 6, 5, .2), osc('LowerBack', 4, 2)], man, sway=(4., 2, 0.))
if who == 'concerts':   # the band is on, downstairs
    for k, (at_, col, ph) in enumerate((((.55, .15, 2.3), (1, .16, .3), 0.), ((1.9, .2, .5), (.35, .2, 1), .5))):
        l = lamp_(f'stage{k}', at_, 60, col, .05)
        for f in range(0, N + 1, 2): b = (f / 12) % 1; l.data.energy = 90 * (.25 + .75 * math.exp(-b * 3.4)) * (1 if (f // 12 + k) % 2 == 0 else .45) if f < N else l.data.energy; l.data.keyframe_insert('energy', frame=f)
    for k, (a, z_, tn) in enumerate(((.62, 1.15, -40), (1.3, .75, -60))): idler(f'fan{k}', SHOP, a, .1, z_, tn, 'stand', [osc('Head', 12, 10, k * .25), osc('Spine1', 7, 5, k * .3), ev('RightArm', -120, ((.3, .7),), r=.09), busy('RightArm', 16, 10, ((.3, .7),))], (man, lady)[k], sway=(5., 5, k * .3))
if who in ('collection', 'tone', 'concerts'):   # they are only there as shadows: their own places are where you stand
    for o in S.objects:
        if o.get('who') in ('shop0', 'shop1', 'plays', 'fan0', 'fan1'): o.visible_camera = False; o.visible_glossy = False
# somebody you see: they come into the picture and leave it again, so the round starts and ends with an empty room
if who == 'fretboard': seen([(3.6, 1.75), (.75, 1.95), (.6, 1.8), (3.6, 1.5)], '07_01', dict(asian, height=.55, hair='short02', clothes=('male_casualsuit05', 'shoes01')))
if who == 'collection': seen([(.1, 4.72), (2.75, 4.72)], '16_15', dict(skin='middleage_asian_male', height=.55, hair='short02', dye=(14, 11, 10), clothes=('male_casualsuit01', 'shoes02')))
if who == 'tone':
    seen([(4.4, 1.45), (-1.1, 1.5)], '07_12', dict(asian, height=.5, hair='short02', dye=(20, 15, 12), clothes=('male_casualsuit01', 'shoes04')))
    for k, (a, y_) in enumerate(((.75, 1.9), (1.75, 1.95), (2.6, 1.8))):   # the valves behind the stacks, as somebody plays
        l = lamp_(f'valve{k}', (a, y_, 2.6), 40, (1, .42, .12), .06)
        for f in range(0, N + 1, 2): u = f / N; l.data.energy = 26 + 34 * (.5 - .5 * math.cos(2 * math.pi * (2 * u + k * .3))) + 9 * math.sin(2 * math.pi * (11 * u + k)); l.data.keyframe_insert('energy', frame=f)
if who == 'kana':
    lo, hi = pt(0, 0, -.1), pt(2.85, 0, 3.); n_ = 0
    for o in [o for o in S.objects if o.type == 'MESH' and o.name.startswith('shodo')]:
        me = o.data; uv = me.uv_layers[0].data; V, FS, U, sh = [], [], [], []
        for p in me.polygons:
            q = [(o.matrix_world @ me.vertices[me.loops[i].vertex_index].co, uv[i].uv.copy()) for i in p.loop_indices]; q = sorted(q, key=lambda c: (round(c[1].y, 2), c[1].x)); (bl, tbl), (br, tbr), (tl, ttl), (tr, ttr) = q[0], q[1], q[2], q[3]; b0 = len(V); R_ = 14; flat = abs(tl.z - bl.z) < .1
            nrm = p.normal.copy(); c = (bl + br) / 2 - cam.location; nrm = -nrm if nrm.dot(c) > 0 else nrm; ph = (bl.x * 2.1 + bl.y * 1.7 + bl.z) % 1.
            for i in range(R_ + 1):
                t = i / R_
                for s_, (a, ta, b, tb) in enumerate(((bl, tbl, tl, ttl), (br, tbr, tr, ttr))): V.append(a.lerp(b, t)); U.append(ta.lerp(tb, t)); d = 0 if flat else (1 - t) ** 1.7; sh.append((nrm, d, ph + t * .22 + s_ * .07))
            FS += [(b0 + 2 * i, b0 + 2 * i + 1, b0 + 2 * i + 3, b0 + 2 * i + 2) for i in range(R_)]
        m2 = bpy.data.meshes.new(o.name + 'w'); m2.from_pydata(V, [], FS); u2 = m2.uv_layers.new(); [setattr(u2.data[i], 'uv', U[l.vertex_index]) for i, l in enumerate(m2.loops)]; m2.materials.append(me.materials[0]); w = bpy.data.objects.new(o.name + 'w', m2); S.collection.objects.link(w); o.hide_render = True
        for pl_ in m2.polygons: pl_.use_smooth = True
        w.shape_key_add(name='b')
        for nm, fn, am in (('o', None, .05), ('s', math.sin, .034), ('c', math.cos, .034), ('s2', math.sin, .009), ('c2', math.cos, .009)):
            k2 = w.shape_key_add(name=nm); g = 2 if nm.endswith('2') else 1
            for i, (nr, d, ph) in enumerate(sh): k2.data[i].co = V[i] + nr * (d * am * (fn(2 * math.pi * ph * g) if fn else 1))
        for f in range(0, N + 1, 2):
            u = 2 * math.pi * f / N; gust = .35 + .65 * (.5 - .5 * math.cos(u))
            for nm, v in (('o', 1.), ('s', math.sin(2 * u)), ('c', math.cos(2 * u)), ('s2', math.sin(5 * u)), ('c2', math.cos(5 * u))): kb = w.data.shape_keys.key_blocks[nm]; kb.slider_min = -1; kb.value = v * gust; kb.keyframe_insert('value', frame=f)
        n_ += 1
    print('SHOT sheets', n_)
for o in S.objects:
    if o.type == 'MESH' and o.data.materials and o.data.materials[0] and o.data.materials[0].name.split('.')[0] in ('pane', 'glass'): o.visible_shadow = False
r = S.render; r.engine = 'CYCLES'; r.resolution_x, r.resolution_y, r.resolution_percentage = 1600, 900, PCT; r.use_border = True; r.use_crop_to_border = True; r.border_min_x, r.border_max_x, r.border_min_y, r.border_max_y = 0, 1, 200 / 900, 1; c = S.cycles
if CPU: c.device = 'CPU'; r.threads_mode = 'FIXED'; r.threads = 5
else:
    p = bpy.context.preferences.addons['cycles'].preferences; p.compute_device_type = 'OPTIX'; p.refresh_devices(); c.device = 'GPU'
    for d in p.devices: d.use = d.type == 'OPTIX'
c.samples = SPP; c.use_adaptive_sampling = True; c.adaptive_threshold = .03; c.use_denoising = True; c.denoiser = 'OPENIMAGEDENOISE'; c.denoising_use_gpu = not CPU; c.max_bounces = 5; c.transparent_max_bounces = 20; c.sample_clamp_indirect = 8; c.blur_glossy = .8; c.caustics_reflective = False
r.use_persistent_data = True; r.use_simplify = True; c.texture_limit_render = '2048' if not CPU else '512'; r.image_settings.media_type = 'IMAGE'; r.image_settings.file_format = 'OPEN_EXR'; r.image_settings.color_depth = '16'; r.use_motion_blur = False; r.fps = 24
if not CPU: lap('ready')
for f in range(*F):
    q = O / f'{"t-" if CPU else ""}{who}-{f:03}.exr'
    if q.exists() and not CPU: continue
    S.frame_set(f); s = time.time(); r.filepath = str(q); bpy.ops.render.render(write_still=True); print('SHOT', q.name, round(time.time() - s, 1), flush=True)
