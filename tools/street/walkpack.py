"""The walks developed like the page's own picture and cut into clips. blender -b -P walkpack.py -- shop[,shop] [expo at the end: .62, the rooms' own, as an eye gets used to the light]
out/walk/<shop>-<frame>.exr -> out/walkpng/ -> out/walk-<shop>.mp4 (1600x900), out/walk-<shop>-s.mp4 (1120x630), out/png/in-<shop>.png (the page's room: the last frame's top)."""
import bpy, sys, numpy as np, OpenImageIO as oiio
from pathlib import Path
W = Path(__file__).resolve().parent; A = sys.argv[sys.argv.index('--') + 1:]; EN = float(A[1]) if len(A) > 1 else .62; N = 54; T = W / 'out/walkpng'; T.mkdir(exist_ok=True)
exec((W / 'develop.py').read_text(encoding='utf8').split('def over')[0].replace('A = sys.argv', 'A_ = sys.argv'))
Y, X = np.mgrid[0:900, 0:1600]; S = bpy.context.scene; r = S.render
for shop in A[0].split(','):
    for f in range(N):
        q = T / f'{shop}-{f:02}.png'
        if q.exists(): continue
        u = f / (N - 1); u = u * u * (3 - 2 * u); s = develop(load(str(W / f'out/walk/{shop}-{f:02}.exr')), 1.2 + (EN - 1.2) * u, 900)
        save(s, str(q)); print('SHOT', q.name, flush=True)
        if f == N - 1: save(s[:700], str(W / f'out/png/in-{shop}.png'))
    S.view_settings.view_transform = 'Standard'; S.view_settings.look = 'None'
    for w, tag, crf in ((1600, '', 'MEDIUM'), (1120, '-s', 'MEDIUM')):
        E = S.sequence_editor_create(); st = E.strips.new_image('a', str(T / f'{shop}-00.png'), 1, 1); [st.elements.append(f'{shop}-{f:02}.png') for f in range(1, N)]; st.frame_final_duration = N
        S.frame_start, S.frame_end = 1, N; r.fps = 30; r.resolution_x, r.resolution_y, r.resolution_percentage = w, w * 9 // 16, 100; st.transform.scale_x = st.transform.scale_y = w / 1600
        r.image_settings.media_type = 'VIDEO'; r.ffmpeg.format = 'MPEG4'; r.ffmpeg.codec = 'H264'; r.ffmpeg.constant_rate_factor = crf; r.ffmpeg.ffmpeg_preset = 'BEST'; r.ffmpeg.gopsize = 27; r.ffmpeg.audio_codec = 'NONE'; r.filepath = str(W / f'out/walk-{shop}{tag}.mp4'); r.use_file_extension = False
        bpy.ops.render.render(animation=True); S.sequence_editor_clear()
