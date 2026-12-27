"""Everything that isn't the street itself, developed and cut into clips (16 at once is too many: a few names per run).
blender -b -P lifepack.py -- rooms shop[,shop] | doors a-b[,a-b] | roof up|stay | record - | dawn shop[,shop]
rooms: out/room -> out/room-<shop>.mp4: what the light does, as hard light over the room's own picture (grey: nothing); kana's is the picture itself.
doors: out/walk/<a>-<b>-* -> out/door-<a>-<b>.mp4 and turned round door-<b>-<a>.mp4.   roof: out/roof -> walk-roof, out-roof, roof.
dawn: out/walkm, the morning's walks, whose last steps go over into the evening's (indoors it's the same) -> walk-dawn-<shop>, out-dawn-<shop>.   Each also as -s."""
import bpy, sys, numpy as np, OpenImageIO as oiio
from pathlib import Path
W = Path(__file__).resolve().parent; O = W / 'out'; WHAT, WHO = sys.argv[sys.argv.index('--') + 1:][:2]; T = O / 'lifepng'; T.mkdir(exist_ok=True)
exec((W / 'develop.py').read_text(encoding='utf8').split('def over')[0].replace('A = sys.argv', 'A_ = sys.argv'))
S = bpy.context.scene; r = S.render; S.view_settings.view_transform = 'Standard'; S.view_settings.look = 'None'; ease = lambda u: u * u * (3 - 2 * u)
def cut(names, out, w, h, w0, h0, fps, crf='MEDIUM', gop=27):
    E = S.sequence_editor_create(); st = E.strips.new_image('a', str(T / names[0]), 1, 1); [st.elements.append(n) for n in names[1:]]; st.frame_final_duration = len(names)
    S.frame_start, S.frame_end = 1, len(names); r.fps = fps; r.resolution_x, r.resolution_y, r.resolution_percentage = w, h, 100; st.transform.scale_x = w / w0; st.transform.scale_y = h / h0
    r.image_settings.media_type = 'VIDEO'; r.ffmpeg.format = 'MPEG4'; r.ffmpeg.codec = 'H264'; r.ffmpeg.constant_rate_factor = crf; r.ffmpeg.ffmpeg_preset = 'BEST'; r.ffmpeg.gopsize = gop; r.ffmpeg.audio_codec = 'NONE'; r.filepath = str(O / out); r.use_file_extension = False
    bpy.ops.render.render(animation=True); S.sequence_editor_clear(); print('SHOT', out, (O / out).stat().st_size, flush=True)
def both(names, out, fps=30, crf='MEDIUM', gop=27): [cut(names, f'{out}{t}.mp4', w, w * 9 // 16, 1600, 900, fps, crf, gop) for w, t in ((1600, ''), (1120, '-s'))]
def dev(p, q, expo):
    if not (T / q).exists(): save(develop(load(str(p))[..., :3], expo, 900), str(T / q))
if WHAT == 'rooms':
    for s in WHO.split(','):
        fs = [O / f'room{__import__("os").environ.get("R", "")}/{s}-{f:03}.exr' for f in range(120)]; names = [f'room-{s}-{f:03}.png' for f in range(120)]
        if s == 'kana':
            for p, q in zip(fs, names): dev(p, q, .62)
            cut(names, f'room-{s}.mp4', 1600, 700, 1600, 700, 24, 'MEDIUM', 60); continue
        if s in ('fretboard', 'collection', 'tone'):   # somebody walks through: the room's own sharp picture, and them in front of it
            up = lambda c: (lambda b: oiio.ImageBufAlgo.resize(b, roi=oiio.ROI(0, 1600, 0, 700, 0, 1, 0, c.shape[2])).get_pixels(oiio.FLOAT).reshape(700, 1600, -1))(oiio.ImageBuf(np.ascontiguousarray(c.astype(np.float32))))
            def disp(c): l = tone(np.minimum(np.maximum(c, 0), 60) * .62); return np.where(l <= .0031308, l * 12.92, 1.055 * np.maximum(l, 1e-6) ** (1 / 2.4) - .055).clip(0, 1)
            D = [disp(load(str(p))[..., :3]) for p in fs]; b = np.median(D, 0); pic = load(str(W.parents[1] / f'WebsiteBenVoet/images/street/in-{s}.webp'))[..., :3]; cover = []; k = np.clip((blur(pic, 14.) + .01) / (blur(up(b), 14.) + .01), .5, 1.8)   # the film as bright as the picture; the people by one number, or the wall behind stains them
            k1 = float(np.median(k))
            for c, q in zip(D, names):
                d = blur(np.abs(c - b).max(-1, keepdims=True), 1.6)[..., 0]; m = np.clip((d - .035) / .05, 0, 1); m = np.clip(blur(m[..., None], 2.)[..., 0] * 1.5, 0, 1)[..., None]; cover.append(m.mean()); M = up(m)
                save(((pic + up(c - b) * k) * (1 - M) + up(c) * k1 * M).clip(0, 1), str(T / q))
            print('LUM', s, 'against the picture', np.abs(up(b) - pic).mean().round(4), 'covered', np.max(cover).round(3)); cut(names, f'room-{s}.mp4', 1600, 700, 1600, 700, 24, 'MEDIUM', 60); continue
        L = [np.maximum(load(str(p))[..., :3], 0) for p in fs]; base = np.mean(L[:4] + L[-4:], 0) if s in ('tuner', 'lab') else np.mean(L, 0); H = base.shape[0]
        def disp(c): l = tone(np.minimum(blur(c, 1.6), 60) * .62); return np.where(l <= .0031308, l * 12.92, 1.055 * np.maximum(l, 1e-6) ** (1 / 2.4) - .055).clip(0, 1)
        b = disp(base); top = 0
        for c, q in zip(L, names):
            f = disp(c); k = np.where(f <= b, .5 * (f + .02) / (b + .02), 1 - .5 * (1.02 - f) / (1.02 - b)); top = max(top, np.abs(k - .5).max()); save(k.clip(0, 1), str(T / q))
        print('LUM', s, 'swing', round(float(top), 3), b.shape); cut(names, f'room-{s}.mp4', b.shape[1], b.shape[0] // 2 * 2, b.shape[1], b.shape[0], 24, 'HIGH', 60)
if WHAT == 'doors':
    for s in WHO.split(','):
        a, b = s.split('-'); names = [f'door-{s}-{f:02}.png' for f in range(54)]
        for f, q in enumerate(names): u = f / 53; dev(O / f'walk/{s}-{f:02}.exr', q, .62 + .58 * ease(min(1, min(u, 1 - u) / .42)))
        both(names, f'door-{a}-{b}'); both(names[::-1], f'door-{b}-{a}')
if WHAT == 'record':
    names = [f'rec-{f:03}.png' for f in range(130)]
    for f, q in enumerate(names): dev(O / f'record/{f:03}.exr', q, .62)
    both(names[:87], 'record', 24, 'MEDIUM', 96); both(names[87:], 'turn', 24, 'MEDIUM', 96)
if WHAT == 'roof':
    n = 84 if WHO == 'up' else 192; names = [f'roof2-{WHO}-{f:03}.png' for f in range(n)]
    for f, q in enumerate(names): dev(O / f'roof2/{WHO}-{f:03}.exr', q, 1.2)
    if WHO == 'up': both(names, 'walk-roof'); both(names[::-1], 'out-roof')
    else: both(names, 'roof', 24, 'MEDIUM', 96)
if WHAT == 'dawn':
    for s in WHO.split(','):
        names = [f'dawn-{s}-{f:02}.png' for f in range(54)]
        for f, q in enumerate(names):
            if (T / q).exists(): continue
            u = f / 53; e = 1.2 - .58 * ease(u); p = develop(load(str(O / f'walkm/{s}-{f:02}.exr'))[..., :3], e, 900); k = ease(min(1, max(0, (f - 32) / 19)))
            if k: w = oiio.ImageBuf(str(O / f'walkpng/{s}-{f:02}.png')).get_pixels(oiio.FLOAT)[..., :3]; p = p * (1 - k) + w * k
            save(p, str(T / q))
        both(names, f'walk-dawn-{s}'); both(names[::-1], f'out-dawn-{s}')
