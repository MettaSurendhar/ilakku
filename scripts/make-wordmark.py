"""Writes src/ui/wordmarkPath.ts: the name "ilakku" in Atkinson Hyperlegible Bold (OFL) as
outlines, with a dotless i whose dot is drawn in the app as a small target.

    pip install fonttools
    python scripts/make-wordmark.py
"""
import pathlib
from fontTools.ttLib import TTFont
from fontTools.pens.boundsPen import BoundsPen
from fontTools.pens.recordingPen import DecomposingRecordingPen
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen

root = pathlib.Path(__file__).resolve().parent.parent
font = TTFont(root / 'node_modules/@expo-google-fonts/atkinson-hyperlegible/700Bold/AtkinsonHyperlegible_700Bold.ttf')
gs = font.getGlyphSet()
cmap = font.getBestCmap()
TOP = 800  # a little above the i's dot, in font units

# The letters, set side by side and turned the right way up for SVG.
pen = SVGPathPen(gs)
x = 0
for ch in '\u0131lakku':
    name = cmap[ord(ch)]
    gs[name].draw(TransformPen(pen, (1, 0, 0, -1, x, TOP)))
    x += gs[name].width
width = x

# Where the i's dot is: the contour of "i" that lies above the dotless stem.
rec = DecomposingRecordingPen(gs)
gs[cmap[ord('i')]].draw(rec)
stem_top = BoundsPen(gs)
gs[cmap[0x131]].draw(stem_top)
contours, cur = [], []
for op, args in rec.value:
    cur.append((op, args))
    if op in ('closePath', 'endPath'):
        contours.append(cur)
        cur = []
dot = None
for c in contours:
    b = BoundsPen(gs)
    for op, args in c:
        getattr(b, op)(*args)
    if b.bounds and b.bounds[1] > stem_top.bounds[3]:
        dot = b.bounds
assert dot, 'no dot found on i'
cx = (dot[0] + dot[2]) / 2
cy = TOP - (dot[1] + dot[3]) / 2
r = (dot[2] - dot[0]) / 2

out = root / 'src/ui/wordmarkPath.ts'
out.write_text(
    "// Made by scripts/make-wordmark.py. Run it again rather than editing this file.\n\n"
    "/** \"ilakku\" in Atkinson Hyperlegible Bold, its i without a dot; the box is the letters' extent. */\n"
    f"export const WORDMARK = {{ d: '{pen.getCommands()}', width: {width}, height: {TOP} }};\n"
    "/** The i's dot, where the target goes: its centre and the dot's own radius. */\n"
    f"export const WORDMARK_DOT = {{ x: {cx:.0f}, y: {cy:.0f}, r: {r:.0f} }};\n",
    encoding='utf-8',
)
print('wrote', out, 'dot', round(cx), round(cy), round(r))
