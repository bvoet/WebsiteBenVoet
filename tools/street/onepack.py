"""The films of one movement (through.py), developed and cut. blender -b -P onepack.py -- <repo> walk|dawn|turn|door <name>[,<name>]
walk: out/one/<shop>-*.exr -> images/street/walk-<shop>.mp4 and out-<shop>.mp4 (that is it turned round).   dawn: out/onedawn -> walk-dawn-, out-dawn-.
turn: out/stage/<shop>/f2-*.exr (out/aisle for collection) -> images/stage/<shop>/turn.mp4, back.mp4; <shop>=<place> takes s2-* -> turn-<place>, back-<place>.   wish: out/aisle/w-*, r-* -> images/shelf/wish.mp4, wish-back.mp4 and back-wish.mp4 (<name>: w, r).   door: a-b, out/onedoor -> door-a-b and door-b-a. All of them also as -s."""
import bpy, sys, numpy as np, OpenImageIO as oiio
from pathlib import Path
W = Path(__file__).resolve().parent; AA = sys.argv[sys.argv.index('--') + 1:]; R = Path(AA[0]).resolve() / 'images'; WHAT = AA[1]; Q = W / 'out/onepng'; Q.mkdir(exist_ok=True)
exec((W / 'develop.py').read_text(encoding='utf8').split('def over')[0].replace('A = sys.argv', 'A_ = sys.argv')); S = bpy.context.scene; r = S.render; IN = .62   # as an eye gets used to the light inside
def clip(names, to, tall):
    S.view_settings.view_transform = 'Standard'; S.view_settings.look = 'None'; to.parent.mkdir(parents=True, exist_ok=True)
    for w, tag in ((1600, ''), (1120, '-s')):
        E = S.sequence_editor_create(); st = E.strips.new_image('a', str(Q / names[0]), 1, 1); [st.elements.append(f) for f in names[1:]]; st.frame_final_duration = len(names)
        S.frame_start, S.frame_end = 1, len(names); r.fps = 30; r.resolution_x, r.resolution_y, r.resolution_percentage = w, w * tall // 1600, 100; st.transform.scale_x = st.transform.scale_y = w / 1600
        r.image_settings.media_type = 'VIDEO'; r.ffmpeg.format = 'MPEG4'; r.ffmpeg.codec = 'H264'; r.ffmpeg.constant_rate_factor = 'HIGH' if tall == 700 else 'MEDIUM'; r.ffmpeg.ffmpeg_preset = 'BEST'; r.ffmpeg.gopsize = 24; r.ffmpeg.audio_codec = 'NONE'; r.filepath = f'{to}{tag}.mp4'; r.use_file_extension = False
        bpy.ops.render.render(animation=True); S.sequence_editor_clear(); print('SHOT', to.name + tag, Path(f'{to}{tag}.mp4').stat().st_size // 1024, 'KB', flush=True)
for w in AA[2].split(','):
    w, _, place = w.partition('=')
    if WHAT in ('walk', 'dawn'): src = sorted((W / ('out/one' if WHAT == 'walk' else 'out/onedawn')).glob(f'{w}-??.exr')); d = 'dawn-' if WHAT == 'dawn' else ''; to = (R / f'street/walk-{d}{w}', R / f'street/out-{d}{w}')
    elif WHAT == 'turn': src = sorted((W / ('out/aisle' if w == 'collection' else f'out/stage/{w}')).glob(f"{'s' if place else 'f'}2-??.exr")); T = R / ('shelf' if w == 'collection' else f'stage/{w}'); e = f'-{place}' if place else ''; to = (T / f'turn{e}', T / f'back{e}')
    elif WHAT == 'wish': src = sorted((W / 'out/aisle').glob(f'{w}-??.exr')); to = (R / 'shelf/wish', R / 'shelf/wish-back') if w == 'w' else (None, R / 'shelf/back-wish')
    else: src = sorted((W / 'out/onedoor').glob(f'{w}-??.exr')); a, b = w.split('-'); to = (R / f'street/door-{w}', R / f'street/door-{b}-{a}')
    n = len(src); names = []
    for f, x in enumerate(src):
        u = f / (n - 1); u = u * u * (3 - 2 * u); q = Q / f"{WHAT}-{w}{place}-{f:02}.png"; names.append(q.name)
        if q.exists() and q.stat().st_mtime > x.stat().st_mtime: continue
        e = load(str(x)); k = min(1, max(0, (f / (n - 1) - .7) / .26)); k = k * k * (3 - 2 * k)
        if WHAT == 'dawn' and k: e = e * (1 - k) + load(str(W / f'out/one/{x.name}')) * k   # indoors the evening's lamps come up: the turn has only those
        d = develop(e, 1.2 + (IN - 1.2) * u if WHAT in ('walk', 'dawn') else IN, 900)
        if WHAT == 'wish' and w == 'w' and (f < 12 or f >= n - 12):   # starts and ends in the light of each bay's still
            ref = 'shelf/plate.webp' if f < 12 else 'shelf/wish-plate.webp'
            if f in (0, n - 12):
                p = load(str(R / ref))[..., :3]; H, Z = d.shape[:2]; k = p.shape[1] / Z; p = p[(np.arange(H) * k - (H * k - p.shape[0]) / 2).clip(0, p.shape[0] - 1).astype(int)][:, (np.arange(Z) * k).astype(int)]; lit = (blur(p, 30) / blur(d, 30).clip(.02)).clip(.8, 1.4)
            g = (f / 12) if f < 12 else ((n - 1 - f) / 11); d = (d * (1 + (lit - 1) * (1 - g * g * (3 - 2 * g)))).clip(0, 1)
        save(d, str(q))
    tall = 700 if WHAT in ('turn', 'wish') else 900; to[0] and clip(names, to[0], tall); clip(names[::-1], to[1], tall)
