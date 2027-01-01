#!/usr/bin/env python3
"""The Salary Man logo, drawn from scratch: two rows of chunky, soft-cornered capitals, and the Y is a shirt collar with the
tie hanging out of it down both rows. The tie on its own is the game's mark (tab icon, app tile, notifications).

    pip install shapely pillow
    python3 Tools/brand/build_logo.py          # writes Web/art/logo.svg, logo.png, logo-flat.png, mark.svg, icon.png

Everything is polygons, so change a number here and rerun rather than painting over the PNG.
"""
import os
from shapely.geometry import box, Polygon, MultiPolygon, GeometryCollection
from shapely.ops import unary_union
from shapely import affinity
from PIL import Image, ImageDraw

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
ART = os.path.join(ROOT, "Web", "art")
PAPER, INK, RED, DEEP = "#fbf6ec", "#17181c", "#e5392f", "#b9251f"

H = 100.0      # row height (y runs down)
S = 29.0       # stem
B = 25.0       # bar
GAP = 7.0      # between letters
ROW = 11.0     # between the rows
ADD = 13.0     # the dark edge round the whole thing


def soft(g, out=6.0, inn=2.6):
    g = g.buffer(-out, quad_segs=16).buffer(out, quad_segs=16)
    return g.buffer(inn, quad_segs=16).buffer(-inn, quad_segs=16)


def U(*g):
    return unary_union(g)


def rr(x0, y0, x1, y1, r):
    return box(x0 + r, y0 + r, x1 - r, y1 - r).buffer(r, quad_segs=24)


def letter_s(w):
    m = H / 2
    g = U(rr(0, 0, w, H, 29), rr(w / 2, 0, w, 50, 9), rr(0, H - 50, w / 2, H, 9))
    g = g.difference(box(-1, H * .36, 12, H * .64).difference(rr(0, 0, w, 66, 29)))
    slot = 12.5                                       # the two cuts that make an S of a block
    g = g.difference(U(rr(S, B, w + 40, B + slot, 6), box(w - 8, B, w + 40, B + slot)))
    g = g.difference(rr(-40, H - B - slot, w - S, H - B, 6))
    return soft(g, 7, 1.5)


def letter_a(w, top=34.0):
    c = w / 2
    g = Polygon([(c - top / 2, 0), (c + top / 2, 0), (w, H), (0, H)])
    k = (w - top) / 2 / H                             # lean of the sides
    eye = Polygon([(c - 1.5, 27), (c + 1.5, 27), (c + 9, 55), (c - 9, 55)]).buffer(1.5)
    foot = Polygon([(c - 9.5, 77), (c + 9.5, 77), (c + 14, H + 2), (c - 14, H + 2)])
    return soft(g, 6, 1).difference(eye).difference(soft(foot.union(box(c - 14, H, c + 14, H + 20)), 3, 0.1))


def letter_l(w):
    return soft(U(box(0, 0, S, H), box(0, H - B - 2, w, H)))


def letter_r(w):
    bowl = U(box(0, 0, S, 66), rr(0, 0, w, 66, 25), box(0, 0, 30, 30))
    leg = Polygon([(w * 0.36, 55), (w * 0.72, 50), (w + 3, H), (w - S - 5, H)])
    g = U(bowl, box(0, 0, S, H), leg)
    return soft(g, 6, 2).difference(rr(S, 24, w - S + 2, 42, 7.5))


def letter_m(w):
    c, t = w / 2, S + 4
    g = U(box(0, 0, t, H), box(w - t, 0, w, H),
          Polygon([(0, 0), (t + 8, 0), (c + 1, 46), (c + 1, 88), (c - 1, 88), (t - 6, 44)]),
          Polygon([(w, 0), (w - t - 8, 0), (c - 1, 46), (c - 1, 88), (c + 1, 88), (w - t + 6, 44)]))
    return soft(g, 6, 2)


def letter_n(w):
    t = S + 3
    return soft(U(box(0, 0, t, H), box(w - t, 0, w, H), Polygon([(0, 0), (t + 8, 0), (w, H), (w - t - 8, H)])), 6, 2)


def collar(w, drop):
    """(the two collar points, the knot, the blade), in a box w wide; the blade ends at y = drop"""
    c = w / 2
    left = Polygon([(0, 0), (31, 0), (c - 3, 41), (c - 15, 71), (c - 22, 71)])
    left = soft(left, 4.5, 0.1)
    right = affinity.scale(left, -1, 1, origin=(c, 0))
    knot = soft(Polygon([(c - 14.5, 30), (c + 14.5, 30), (c + 9, 52), (c - 9, 52)]), 4, 0.1)
    blade = soft(Polygon([(c - 7.5, 55.5), (c + 7.5, 55.5), (c + 19, drop - 21), (c, drop), (c - 19, drop - 21)]), 3.6, 0.1)
    return U(left, right), knot, blade


def compose():
    ws = [("s", 72), ("a", 83), ("l", 57), ("a", 83), ("r", 76)]
    x, paper = 0.0, []
    tight = {1: -3, 2: -3, 3: -5, 4: -3}              # kerning: the A tucks into the L
    fn = {"s": letter_s, "a": letter_a, "l": letter_l, "r": letter_r}
    for i, (k, w) in enumerate(ws):
        x += tight.get(i, 0)
        paper.append(affinity.translate(fn[k](w), x, 0))
        x += w + GAP
    end = x - GAP
    wm, wn, y = 134, 101, H + ROW
    wa = end - wm - wn - 2 * GAP + 6
    paper += [affinity.translate(letter_m(wm), 0, y), affinity.translate(letter_a(wa, 46), wm + GAP - 3, y),
              affinity.translate(letter_n(wn), end - wn, y)]
    yx = end + GAP - 6
    col, knot, blade = collar(96, 2 * H + ROW + 9)
    move = lambda g: affinity.translate(g, yx, 0)
    return U(*paper, move(col)), move(knot), move(blade)


def polys(g):
    if g.is_empty:
        return []
    if isinstance(g, Polygon):
        return [g]
    if isinstance(g, (MultiPolygon, GeometryCollection)):
        return [p for q in g.geoms for p in polys(q)]
    return []


def solid(g):
    return U(*[Polygon(p.exterior) for p in polys(g)])


def path(g):
    d = []
    for p in polys(g.simplify(0.05)):
        for ring in [p.exterior, *p.interiors]:
            c = list(ring.coords)[:-1]
            d.append("M" + "L".join("%.1f %.1f" % q for q in c) + "Z")
    return "".join(d)


def svg(layers, bounds, name):
    x0, y0, x1, y1 = bounds
    body = "".join('<path fill="%s" fill-rule="evenodd" d="%s"/>' % (c, path(g)) for c, g in layers)
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="%.1f %.1f %.1f %.1f" role="img" aria-label="Salary Man">%s</svg>\n' % (x0, y0, x1 - x0, y1 - y0, body)


def raster(layers, bounds, width, bg=None, ss=4):
    x0, y0, x1, y1 = bounds
    k = width * ss / (x1 - x0)
    size = (width * ss, round((y1 - y0) * k))
    img = Image.new("RGBA", size, bg or (0, 0, 0, 0))
    for c, g in layers:
        m = Image.new("L", size, 0)
        d = ImageDraw.Draw(m)
        for p in polys(g):
            d.polygon([((x - x0) * k, (y - y0) * k) for x, y in p.exterior.coords], fill=255)
            for h in p.interiors:
                d.polygon([((x - x0) * k, (y - y0) * k) for x, y in h.coords], fill=0)
        img.paste(Image.new("RGBA", size, c), (0, 0), m)
    return img.resize((width, round(size[1] / ss)), Image.LANCZOS)


def main():
    paper, knot, blade = compose()
    tie = U(knot, blade)
    edge = solid(solid(U(paper, tie).buffer(ADD + 26, quad_segs=32)).buffer(-26, quad_segs=32))
    layers = [(INK, edge), (PAPER, paper), (RED, tie)]
    b = edge.bounds
    b = (b[0] - 2, b[1] - 2, b[2] + 2, b[3] + 2)
    open(os.path.join(ART, "logo.svg"), "w").write(svg(layers, b, "logo"))
    raster(layers, b, 1800).save(os.path.join(ART, "logo.png"), optimize=True)
    flat = U(paper, tie).bounds
    raster([(PAPER, paper), (RED, tie)], flat, 900).save(os.path.join(ART, "logo-flat.png"), optimize=True)
    # the mark: collar and tie on a rounded red tile
    col, k2, b2 = collar(96, 128)
    tile = (-29, -13, 125, 141)
    bg = rr(*tile, 36)
    mark = [(RED, bg), (PAPER, col), (INK, U(k2, b2))]
    open(os.path.join(ART, "mark.svg"), "w").write(svg(mark, tile, "mark"))
    raster(mark, tile, 1024, ss=2).save(os.path.join(ART, "icon.png"), optimize=True)


if __name__ == "__main__":
    main()
