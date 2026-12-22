"""Ilakku logo: the letter இ drawn as one stroke that unwinds from a spiral."""
import math, sys

def catmull(points, closed=False):
    """Smooth path through points (Catmull-Rom as cubic Béziers)."""
    p = points
    d = f'M {p[0][0]:.1f} {p[0][1]:.1f}'
    for i in range(len(p) - 1):
        p0 = p[i - 1] if i > 0 else p[i]
        p1, p2 = p[i], p[i + 1]
        p3 = p[i + 2] if i + 2 < len(p) else p2
        c1 = (p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6)
        c2 = (p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6)
        d += f' C {c1[0]:.1f} {c1[1]:.1f}, {c2[0]:.1f} {c2[1]:.1f}, {p2[0]:.1f} {p2[1]:.1f}'
    return d

def letter(turns=1.75, lens=True):
    # Glyph space: about 0..620 wide, 200..770 high (from the rendered letter).
    cx, cy = 300, 440
    pts = []
    total = turns * 2 * math.pi
    start = -total  # ends pointing right, heading down: the way the stroke leaves the curl
    n = 46
    for k in range(n + 1):
        t = k / n
        a = start + t * total
        r = 4 + 92 * t ** 0.85
        pts.append((cx + r * math.cos(a), cy + r * math.sin(a)))
    # Down the right of the curl to where the strokes cross.
    pts += [(420, 570), (365, 655), (300, 705)]
    if lens:
        # The flat loop at the foot of the letter.
        pts += [(220, 748), (120, 735), (92, 680), (150, 620), (300, 596), (450, 618), (505, 680), (470, 738), (380, 742), (300, 705)]
    # Up the left, over the top, and down the stem.
    pts += [(185, 610), (118, 470), (150, 330), (250, 238), (380, 222), (510, 270), (580, 380), (595, 520), (596, 772)]
    return catmull(pts)

def svg(bg='gradient', stroke='white', size=1024, scale=1.18, pad_y=0, width=42, rounded=True, glyph_only=False):
    # Centre the glyph box (60..620 x 200..780) in the square.
    gw, gh = 560, 580
    s = size / 1024 * scale
    tx = size / 2 - (60 + gw / 2) * s
    ty = size / 2 - (200 + gh / 2) * s + pad_y
    back = ''
    if not glyph_only:
        r = 230 * size / 1024 if rounded else 0
        if bg == 'gradient':
            back = f'<rect width="{size}" height="{size}" rx="{r}" fill="url(#bg)"/>'
        elif bg:
            back = f'<rect width="{size}" height="{size}" rx="{r}" fill="{bg}"/>'
    stroke_attr = 'url(#ink)' if stroke == 'gradient' else stroke
    return f'''<svg xmlns="http://www.w3.org/2000/svg" width="{size}" height="{size}" viewBox="0 0 {size} {size}">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#EC407A"/><stop offset="1" stop-color="#AD1457"/></linearGradient>
    <linearGradient id="ink" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#F06292"/><stop offset="1" stop-color="#AD1457"/></linearGradient>
  </defs>
  {back}
  <g transform="translate({tx:.1f} {ty:.1f}) scale({s:.4f})">
    <path d="{letter()}" fill="none" stroke="{stroke_attr}" stroke-width="{width}" stroke-linecap="round" stroke-linejoin="round"/>
  </g>
</svg>'''

if __name__ == '__main__':
    out = sys.argv[1]
    open(f'{out}/icon.svg', 'w').write(svg())
    open(f'{out}/light.svg', 'w').write(svg(bg='#FFF0F5', stroke='gradient'))
    open(f'{out}/mark.svg', 'w').write(svg(glyph_only=True, stroke='gradient'))
    # Android adaptive icon: art inside the central safe zone, background separate.
    open(f'{out}/fg.svg', 'w').write(svg(glyph_only=True, stroke='white', scale=0.78))
    open(f'{out}/mono.svg', 'w').write(svg(glyph_only=True, stroke='black', scale=0.78))
    open(f'{out}/splash.svg', 'w').write(svg(glyph_only=True, stroke='gradient', scale=0.9))
