"""The film's frames, matched to the still picture and packed for the page. blender -b -P reel.py -- pack from to [tag] | cut out.mp4 width crf from to
pack: out/roll/f-*.exr -> out/reel/*.png, 1600x796: on top the band (light as the cube root of itself over 16, like the light images),
under it left who is there (over a half) and their shadow or reflection (up to a half), right how far off they are (4 / metres)."""
import sys, numpy as np, OpenImageIO as oiio
from pathlib import Path
O = Path(__file__).resolve().parent / 'out'; T = O / 'reel'; T.mkdir(exist_ok=True); A = sys.argv[sys.argv.index('--') + 1:]
def chan(p):   # one part for the light, one for the depth, one for who it is
    i = oiio.ImageInput.open(str(p)); r = []
    for k, n in enumerate((3, 1, 1)): i.seek_subimage(k, 0); sp = i.spec(); r.append(np.array(i.read_image(k, 0, 0, n, oiio.FLOAT), np.float32).reshape(sp.height, sp.width, n))
    i.close(); return r[0], r[1][..., 0], r[2][..., 0]
def blur(a, s):
    k = np.exp(-np.arange(-int(2.6 * s + 1), int(2.6 * s + 1) + 1) ** 2 / (2 * s * s)).astype(np.float32); k /= k.sum(); r = len(k) // 2
    for ax in (0, 1):
        p = np.pad(a, [(r, r) if i == ax else (0, 0) for i in range(a.ndim)], mode='edge'); c = np.zeros_like(a)
        for i, w in enumerate(k): c += w * np.take(p, np.arange(i, i + a.shape[ax]), ax)
        a = c
    return a
enc = lambda c: (np.clip(c, 0, 16) / 16) ** (1 / 3)
half = lambda a: a[: a.shape[0] // 2 * 2, : a.shape[1] // 2 * 2].reshape(a.shape[0] // 2, 2, a.shape[1] // 2, 2).mean((1, 3))
step = lambda x, a, b: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
if A[0] == 'pack':
    F0, F1, TAG = int(A[1]), int(A[2]), A[3] if len(A) > 3 else 'f'; C = O / ('matchm.npz' if TAG == 'm' else 'match.npz')   # the morning has its own light
    if not C.exists():   # what the ten light images add up to, against the film's own empty street: they are to agree
        mix = 0
        for g in ['state-morning'] if TAG == 'm' else [f'g{g}' for g in range(10)]: b = oiio.ImageBuf(str(O / f'{g}.exr')); b = oiio.ImageBufAlgo.resize(b, roi=oiio.ROI(0, 1600, 0, 900, 0, 1, 0, 3)); mix = mix + np.maximum(b.get_pixels(oiio.FLOAT)[370:900, :, :3], 0)
        v0 = np.maximum(chan(O / ('v0m.exr' if TAG == 'm' else 'v0.exr'))[0], 0); k = np.clip((blur(mix, 5) + 1e-3) / (blur(v0, 5) + 1e-3), .5, 2); print('LUM match', k.mean(), k.min(), k.max()); np.savez(C, k=k, v0=v0)
    C = np.load(C); k, v0 = C['k'], C['v0']; e0 = enc(v0); base = enc(v0 * k)
    for f in range(F0, F1):
        p = O / 'roll' / f'{TAG}-{f:04}.exr'; q = T / f'{TAG}-{f:04}.png'
        if q.exists() or not p.exists(): continue
        c, z, i = chan(p); c = np.maximum(c, 0); a = (np.abs(i - 1) < .5).astype(np.float32); d = blur(np.abs(enc(c) - e0).max(-1), 2.)
        X = np.arange(1600)[None]; b = a * (X > 167) * (X < 1433) * ((z < 13.6) | (X > 742) & (X < 872))   # who is out in the open; behind a pane they lean along with the pane
        m = np.maximum(step(d, .014, .04), np.clip(blur(a, 2.) * 3, 0, 1)); m = np.clip(blur(m, 1.5) * 1.25, 0, 1)
        col = base * (1 - m[..., None]) + enc(c * k) * m[..., None]
        r = np.clip(4 / np.maximum(z, 4), 0, 1); w, s = half(b), half(r * b); D, W = s * 1., w * 1.
        for q_ in (2, 6, 18, 50): W = W + blur(w, q_) * (.02 if q_ > 2 else .3); D = D + blur(s, q_) * (.02 if q_ > 2 else .3)
        D = np.where(W > 1e-6, D / np.maximum(W, 1e-6), .33); P = half(m) * .5 + half(np.clip(blur(b, .8), 0, 1)) * .5
        out = np.zeros((796, 1600, 3), np.float32); out[:530] = col; out[530:795, :800] = P[..., None]; out[530:795, 800:] = D[..., None]; out[795] = out[794]
        oiio.ImageBuf(np.ascontiguousarray((out.clip(0, 1) * 255 + .5).astype(np.uint8))).write(str(q)); print('SHOT', f, flush=True)
else:
    import bpy
    S = bpy.context.scene; r = S.render; name, w, crf, F0, F1 = A[1], int(A[2]), A[3], int(A[4]), int(A[5]); TAG = A[6] if len(A) > 6 else 'f'
    S.view_settings.view_transform = 'Standard'; S.view_settings.look = 'None'   # what goes in as sRGB comes out as it was
    E = S.sequence_editor_create(); fs = [T / f'{TAG}-{f:04}.png' for f in range(F0, F1)]; st = E.strips.new_image('a', str(fs[0]), 1, 1); [st.elements.append(f.name) for f in fs[1:]]; st.frame_final_duration = len(fs)
    S.frame_start, S.frame_end = 1, len(fs); r.fps = 24; r.resolution_x, r.resolution_y, r.resolution_percentage = 1600, 796, 100
    if w != 1600: r.resolution_x, r.resolution_y = w, round(796 * w / 1600 / 2) * 2; st.transform.scale_x = st.transform.scale_y = w / 1600
    r.image_settings.media_type = 'VIDEO'; r.ffmpeg.format = 'MPEG4'; r.ffmpeg.codec = 'H264'; r.ffmpeg.constant_rate_factor = crf; r.ffmpeg.ffmpeg_preset = 'BEST'; r.ffmpeg.gopsize = 96; r.ffmpeg.audio_codec = 'NONE'; r.filepath = str(O / name); r.use_file_extension = False; bpy.ops.render.render(animation=True); print('SHOT', name, (O / name).stat().st_size)
