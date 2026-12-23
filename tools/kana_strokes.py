"""Writes js/kana-strokes.js: the strokes of every kana on the Kana page, in writing order.

Run from the repo root: python tools/kana_strokes.py <folder with KanjiVG's kanji/*.svg>
The strokes are KanjiVG's own paths (github.com/KanjiVG/kanjivg), only repackaged.
"""
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
rows = re.search(r'ROW_DEFS = \[(.*?)\n\];', (ROOT / 'js' / 'kana-data.js').read_text('utf-8'), re.S).group(1)
hira = sorted(set(re.findall(r'[\u3041-\u3096]', re.sub(r'//.*', '', rows))))
lines = []
for ch in hira + [chr(ord(c) + 0x60) for c in hira]:
    svg = (Path(sys.argv[1]) / f'{ord(ch):05x}.svg').read_text('utf-8')
    paths = [re.search(r'\bd="([^"]+)"', p).group(1) for p in re.findall(r'<path\b[^>]*>', svg)]
    if not paths or any(re.search(r"[^MmCcSsLlHhVvZz0-9.,\s-]", d) for d in paths):
        sys.exit(f'{ch}: unexpected path data')
    lines.append(f"  {ch}: [{', '.join(repr(d) for d in paths)}],")

(ROOT / 'js' / 'kana-strokes.js').write_text(f'''// The strokes of every kana, in the order and direction they're written, on a 109-unit square.
// From KanjiVG (https://kanjivg.tagaini.net), copyright Ulrich Apel, released under Creative
// Commons Attribution-Share Alike 3.0 (https://creativecommons.org/licenses/by-sa/3.0/). Only
// repackaged, by tools/kana_strokes.py; this file is under the same licence.

export const STROKES = {{
{chr(10).join(lines)}
}};
''', 'utf-8')
print(len(lines), 'kana')
