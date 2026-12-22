"""Writes assets/logo/glyph.json: the outline of இ from Noto Sans Tamil (OFL), Bold.

    pip install fonttools
    python scripts/glyph.py <path to NotoSansTamil[wdth,wght].ttf>
"""
import json, pathlib, sys
from fontTools.ttLib import TTFont
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.boundsPen import BoundsPen
from fontTools.varLib.instancer import instantiateVariableFont

font = TTFont(sys.argv[1])
if 'fvar' in font:
    axes = {a.axisTag for a in font['fvar'].axes}
    font = instantiateVariableFont(font, {'wght': 800, **({'wdth': 100} if 'wdth' in axes else {})})
gs = font.getGlyphSet()
name = font.getBestCmap()[ord('இ')]
pen, box = SVGPathPen(gs), BoundsPen(gs)
gs[name].draw(pen)
gs[name].draw(box)
out = pathlib.Path(__file__).resolve().parent.parent / 'assets' / 'logo' / 'glyph.json'
out.parent.mkdir(parents=True, exist_ok=True)
out.write_text(json.dumps({'font': 'Noto Sans Tamil Bold (SIL Open Font License)', 'd': pen.getCommands(), 'bounds': box.bounds}))
print('wrote', out)
