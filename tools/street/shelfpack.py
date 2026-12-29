"""The shelf developed like the room's own picture and packed for the page. blender -b -P shelfpack.py -- <repo> [stills] [film]
out/aisle/{plate,white,black}.exr, out/shelf/{front.png,shelf.json} -> images/shelf/*.webp and shelf.json; out/aisle/f-*.exr -> images/shelf/turn.mp4, turn-s.mp4.
The two blank rows are cut to the bay's inside, so a spine is a piece of them by its millimetres."""
import bpy, sys, json, numpy as np, OpenImageIO as oiio
from pathlib import Path
W = Path(__file__).resolve().parent; AA = sys.argv[sys.argv.index('--') + 1:]; T = Path(AA[0]).resolve() / 'images/shelf'; T.mkdir(parents=True, exist_ok=True); WANT = AA[1:] or ['stills', 'film']
exec((W / 'develop.py').read_text(encoding='utf8').split('def over')[0].replace('A = sys.argv', 'A_ = sys.argv')); EXPO = .62; N = 48
def webp(s, name, q):
    b = oiio.ImageBuf(np.ascontiguousarray((s[..., :3] * 255 + .5).astype(np.uint8))); b.specmod().attribute('Compression', f'webp:{q}'); p = T / f'{name}.webp'; b.write(str(p)); print('SHOT', name, s.shape, p.stat().st_size // 1024, 'KB')
if 'stills' in WANT:
    j = json.load(open(W / 'out/shelf/shelf.json')); s = develop(load(str(W / 'out/aisle/plate.exr')), EXPO, 1936); k = s.shape[1] / j['w']; webp(s, 'plate', 74)
    x0, y0, x1, y1 = (round(v * k) for v in (j['w'] / 2 - j['inx'], j['y1'] - 687, j['w'] / 2 + j['inx'], j['y1']))
    for n in ('white', 'black'): webp(develop(load(str(W / f'out/aisle/{n}.exr')), EXPO, 1936)[y0:y1, x0:x1], n, 78)
    f = load(str(W / 'out/shelf/front.png')); a = np.argwhere(f[..., 3] > .5); (u0, v0), (u1, v1) = a.min(0) + 2, a.max(0) - 1; b = oiio.ImageBufAlgo.resize(oiio.ImageBuf(np.ascontiguousarray(f[u0:u1, v0:v1, :3])), roi=oiio.ROI(0, 900, 0, 900, 0, 1, 0, 3)); webp(np.clip(b.get_pixels(oiio.FLOAT), 0, 1), 'front', 74)
    j.update(d=2000, blank=[j['inx'], 687]); json.dump(j, open(T / 'shelf.json', 'w'), separators=(',', ':'))
if 'wish' in WANT:   # Bay 2 (wishlist): out/aisle/{wplate,wwhite,wblack}.exr
    j = json.load(open(W / 'out/shelf/shelf.json')); s = develop(load(str(W / 'out/aisle/wplate.exr')), EXPO, 1936); k = s.shape[1] / j['w']; webp(s, 'wish-plate', 74)
    x0, y0, x1, y1 = (round(v * k) for v in (j['w'] / 2 - j['inx'], j['y1'] - 687, j['w'] / 2 + j['inx'], j['y1']))
    for n in ('white', 'black'): webp(develop(load(str(W / f'out/aisle/w{n}.exr')), EXPO, 1936)[y0:y1, x0:x1], f'wish-{n}', 78)
if 'case' in WANT:   # the wishlist's cabinet: out/aisle/{wplate,wwhite,wblack}.exr
    j = json.load(open(W / 'out/shelf/shelf.json')); s = develop(load(str(W / 'out/aisle/wplate.exr')), EXPO, 1936); k = s.shape[1] / j['w']; webp(s, 'case', 74)
    x0, y0, x1, y1 = (round(v * k) for v in (j['w'] / 2 - j['inx'], j['y1'] - 687, j['w'] / 2 + j['inx'], j['y1']))
    for n in ('white', 'black'): webp(develop(load(str(W / f'out/aisle/w{n}.exr')), EXPO, 1936)[y0:y1, x0:x1], f'case-{n}', 78)
if 'film' in WANT or 'back' in WANT:
    S = bpy.context.scene; r = S.render; Q = W / 'out/aisle/png'; Q.mkdir(exist_ok=True)
    for f in range(N):
        q, x = Q / f'{f:02}.png', W / f'out/aisle/f-{f:02}.exr'
        if not q.exists() or q.stat().st_mtime < x.stat().st_mtime: save(develop(load(str(W / f'out/aisle/f-{f:02}.exr')), EXPO, 900), str(Q / f'{f:02}.png'))
    S.view_settings.view_transform = 'Standard'; S.view_settings.look = 'None'
    for name, order in (('turn', range(N)), ('back', range(N - 1, -1, -1))):   # there, and back again when you leave
        if name not in WANT and 'film' not in WANT: continue
        for w, tag in ((1600, ''), (1120, '-s')):
            F = [f'{f:02}.png' for f in order]; E = S.sequence_editor_create(); st = E.strips.new_image('a', str(Q / F[0]), 1, 1); [st.elements.append(f) for f in F[1:]]; st.frame_final_duration = N
            S.frame_start, S.frame_end = 1, N; r.fps = 30; r.resolution_x, r.resolution_y, r.resolution_percentage = w, w * 7 // 16, 100; st.transform.scale_x = st.transform.scale_y = w / 1600
            r.image_settings.media_type = 'VIDEO'; r.ffmpeg.format = 'MPEG4'; r.ffmpeg.codec = 'H264'; r.ffmpeg.constant_rate_factor = 'HIGH'; r.ffmpeg.ffmpeg_preset = 'BEST'; r.ffmpeg.gopsize = 24; r.ffmpeg.audio_codec = 'NONE'; r.filepath = str(T / f'{name}{tag}.mp4'); r.use_file_extension = False
            bpy.ops.render.render(animation=True); S.sequence_editor_clear(); print('SHOT', name, w, (T / f'{name}{tag}.mp4').stat().st_size // 1024, 'KB', flush=True)
