"""Outline Bellabare logo text from the site's Bodoni Moda into SVG paths."""
import sys
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen
from fontTools.pens.boundsPen import BoundsPen

media, out = sys.argv[1], sys.argv[2]
INK, PAPER, WINE = "#2b1a25", "#f6f4f3", "#b4153a"

def load(name, wght, opsz=96):
    f = TTFont(f"{media}/{name}")
    return instantiateVariableFont(f, {"wght": wght, "opsz": opsz})

roman = load("75a7cfd2a925650a-s.p.woff2", 500, 40)
italic = load("f80cb781c460424b-s.p.woff2", 500, 40)
mark_font = load("f80cb781c460424b-s.p.woff2", 600, 12)

def run(parts, track=-0.03):
    """parts: list of (font, text). Returns (path d, width, bounds) in font units, y-down."""
    upm = roman["head"].unitsPerEm
    x, ds, bp = 0.0, [], None
    for font, text in parts:
        gs, cmap, hmtx = font.getGlyphSet(), font.getBestCmap(), font["hmtx"]
        for ch in text:
            g = cmap[ord(ch)]
            pen = SVGPathPen(gs)
            gs[g].draw(TransformPen(pen, (1, 0, 0, -1, x, 0)))
            ds.append(pen.getCommands())
            b = BoundsPen(gs); gs[g].draw(TransformPen(b, (1, 0, 0, -1, x, 0)))
            if b.bounds:
                bp = b.bounds if bp is None else (min(bp[0], b.bounds[0]), min(bp[1], b.bounds[1]), max(bp[2], b.bounds[2]), max(bp[3], b.bounds[3]))
            x += hmtx[g][0] + track * upm
    return " ".join(ds), bp

def svg(d, b, fill, pad=(0, 0), bg=None, extra=""):
    x0, y0, x1, y1 = b
    px, py = pad
    vb = f"{x0 - px:.0f} {y0 - py:.0f} {x1 - x0 + 2 * px:.0f} {y1 - y0 + 2 * py:.0f}"
    rect = f'<rect x="{x0 - px:.0f}" y="{y0 - py:.0f}" width="{x1 - x0 + 2 * px:.0f}" height="{y1 - y0 + 2 * py:.0f}" fill="{bg}"/>' if bg else ""
    return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="{vb}" role="img" aria-label="Bellabare">{rect}{extra}<path fill="{fill}" d="{d}"/></svg>\n'

def save(name, s):
    open(f"{out}/{name}", "w", encoding="utf-8").write(s)

# 1. Wordmark: upright "Bella", italic "bare"
d, b = run([(roman, "Bella"), (italic, "bare")])
save("logo.svg", svg(d, b, INK))
save("logo-light.svg", svg(d, b, PAPER))

# 2. Monogram: italic "b" on an ink disc (favicon / avatar)
d, b = run([(mark_font, "b")], track=0)
cx, cy = (b[0] + b[2]) / 2, (b[1] + b[3]) / 2
h = b[3] - b[1]
r = h * 0.7
mark = (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="{cx - r:.0f} {cy - r:.0f} {2 * r:.0f} {2 * r:.0f}" role="img" aria-label="Bellabare">'
        f'<circle cx="{cx:.0f}" cy="{cy:.0f}" r="{r:.0f}" fill="{INK}"/><path fill="{PAPER}" d="{d}"/></svg>\n')
save("logo-mark.svg", mark)
print("ok", b)
