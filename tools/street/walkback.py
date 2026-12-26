"""The walks turned round, for walking out again. blender -b -P walkback.py -- shop[,shop]   out/walkpng/<shop>-<frame>.png -> out/out-<shop>.mp4 and -s."""
import bpy, sys
from pathlib import Path
W = Path(__file__).resolve().parent; T = W / 'out/walkpng'; N = 54; S = bpy.context.scene; r = S.render
S.view_settings.view_transform = 'Standard'; S.view_settings.look = 'None'
for shop in sys.argv[sys.argv.index('--') + 1].split(','):
    for w, tag in ((1600, ''), (1120, '-s')):
        E = S.sequence_editor_create(); st = E.strips.new_image('a', str(T / f'{shop}-{N - 1:02}.png'), 1, 1); [st.elements.append(f'{shop}-{f:02}.png') for f in range(N - 2, -1, -1)]; st.frame_final_duration = N
        S.frame_start, S.frame_end = 1, N; r.fps = 30; r.resolution_x, r.resolution_y, r.resolution_percentage = w, w * 9 // 16, 100; st.transform.scale_x = st.transform.scale_y = w / 1600
        r.image_settings.media_type = 'VIDEO'; r.ffmpeg.format = 'MPEG4'; r.ffmpeg.codec = 'H264'; r.ffmpeg.constant_rate_factor = 'MEDIUM'; r.ffmpeg.ffmpeg_preset = 'BEST'; r.ffmpeg.gopsize = 27; r.ffmpeg.audio_codec = 'NONE'; r.filepath = str(W / f'out/out-{shop}{tag}.mp4'); r.use_file_extension = False
        bpy.ops.render.render(animation=True); S.sequence_editor_clear(); print('SHOT', shop, tag, flush=True)
