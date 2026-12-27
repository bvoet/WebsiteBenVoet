"""A shop's stage developed like the room's own picture and packed for the page. blender -b -P stagepack.py -- <repo> <shop> <expo> [stills] [film] [look[=<place>]] [side=<place>] [peek[-<name>]]
out/stage/<shop>/plate.exr -> images/stage/<shop>/plate.webp; f-*.exr -> turn.mp4, back.mp4 and -s; l-*.exr -> <place>.mp4, <place>-back.mp4 (look when it has no name); s-*.exr -> turn-<place>.mp4, back-<place>.mp4. peek: only peek.png, to look at."""
import bpy, sys, numpy as np, OpenImageIO as oiio
from pathlib import Path
W = Path(__file__).resolve().parent; AA = sys.argv[sys.argv.index('--') + 1:]; SHOP = AA[1]; EXPO = float(AA[2]); WANT = AA[3:]; I = W / 'out/stage' / SHOP; T = Path(AA[0]).resolve() / 'images/stage' / SHOP; N = 48
exec((W / 'develop.py').read_text(encoding='utf8').split('def over')[0].replace('A = sys.argv', 'A_ = sys.argv'))
def webp(s, name, q): b = oiio.ImageBuf(np.ascontiguousarray((s[..., :3] * 255 + .5).astype(np.uint8))); b.specmod().attribute('Compression', f'webp:{q}'); p = T / f'{name}.webp'; b.write(str(p)); print('SHOT', name, s.shape, p.stat().st_size // 1024, 'KB')
for q in WANT:
    if q.startswith('peek'): e = load(str(I / (q[5:] or 'plate'))) if q[5:].endswith('.exr') else load(str(I / f"{q[5:] or 'plate'}.exr")); save(develop(e, EXPO, e.shape[0]), str(I / f"{(q[5:] or 'plate').split('.')[0]}.png")); print('SHOT peek')
if 'stills' in WANT:
    T.mkdir(parents=True, exist_ok=True)
    for q in I.glob('*.exr'):
        if q.stem.startswith('plate'): webp(develop(load(str(q)), EXPO, 1936), q.stem, 76)
SLIP = {'songbook': 26}   # what the stage has at the right edge of the room's own picture, in pixels: it slides in over eight frames instead of being there at once
def slip(e, f):
    if SHOP not in SLIP or f > 7: return e
    n = SLIP[SHOP]; k = round(n * (1 - f / 8) ** 2); e = e.copy(); post = e[:, -n:].copy(); e[:, -n:] = load(str(W / f'out/walk/{SHOP}-53.exr'))[:700, -n:, :e.shape[2]]
    if k < n: e[:, k - n:] = post[:, :n - k]
    return e
for WHAT, _, PLACE in [q.partition('=') for q in WANT if q.split('=')[0] in ('film', 'look', 'side')]:
    P_ = WHAT[0]; N = len(list(I.glob(P_ + '-??.exr'))); NAMES = {'f': ('turn', 'back'), 'l': (PLACE or 'look', (PLACE or 'look') + '-back'), 's': ('turn-' + PLACE, 'back-' + PLACE)}[P_]
    T.mkdir(parents=True, exist_ok=True); S = bpy.context.scene; r = S.render; Q = I / 'png'; Q.mkdir(exist_ok=True)
    for f in range(N):
        q, x = Q / f'{P_}{f:02}.png', I / f'{P_}-{f:02}.exr'
        if not q.exists() or q.stat().st_mtime < x.stat().st_mtime or f < 8 and P_ != 'l' and SHOP in SLIP: save(develop(slip(load(str(x)), f) if P_ != 'l' else load(str(x)), EXPO, 900), str(q))
    S.view_settings.view_transform = 'Standard'; S.view_settings.look = 'None'
    for name, order in zip(NAMES, (range(N), range(N - 1, -1, -1))):
        for w, tag in ((1600, ''), (1120, '-s')):
            L_ = [f'{P_}{f:02}.png' for f in order]; E = S.sequence_editor_create(); st = E.strips.new_image('a', str(Q / L_[0]), 1, 1); [st.elements.append(f) for f in L_[1:]]; st.frame_final_duration = N
            S.frame_start, S.frame_end = 1, N; r.fps = 30; r.resolution_x, r.resolution_y, r.resolution_percentage = w, w * 7 // 16, 100; st.transform.scale_x = st.transform.scale_y = w / 1600
            r.image_settings.media_type = 'VIDEO'; r.ffmpeg.format = 'MPEG4'; r.ffmpeg.codec = 'H264'; r.ffmpeg.constant_rate_factor = 'HIGH'; r.ffmpeg.ffmpeg_preset = 'BEST'; r.ffmpeg.gopsize = 24; r.ffmpeg.audio_codec = 'NONE'; r.filepath = str(T / f'{name}{tag}.mp4'); r.use_file_extension = False
            bpy.ops.render.render(animation=True); S.sequence_editor_clear(); print('SHOT', name, w, (T / f'{name}{tag}.mp4').stat().st_size // 1024, 'KB', flush=True)
