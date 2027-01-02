"""Seiko's own face and hair: the sculpt that makes him one particular man in his twenties and not a stock head. Since 2027-01-02 it
follows the picture Duncan drew him from: a full face with a broad rounded jaw, almond eyes, straight thick brows, soft lips, fair skin,
and black hair parted on his right.

Everything works on the rigged head people.py takes from the library, in its bind pose (metres, Z up, face toward -Y, +X = his left),
by moving vertices only: the topology, the UVs and the skin weights stay as they are, so blinks, brows and lip sync keep working.

  sculpt(V, N, idx, bind, hair)   moves the library face onto the picture's LANDMARKS, and its moulded hair down to a skull
  paint(albedo, normal, orm, ...) even, soft skin of tone SKIN with colour in the cheeks, nose and ears; no stubble or eye bags; pink
                                  lips, near-black eyes and the BROW shapes drawn hair by hair
  match_skin(image)               the hands and arms on an outfit's sheet, to the same tone
  locks(...)                      the hair, as solid tapered locks along guide curves (sculpted, not cards)
"""
import math

import numpy as np
from PIL import Image, ImageFilter

L_ = np.array([0.3, 0.59, 0.11], np.float32)


def smooth(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def blur(a, r):
    """Gaussian blur of a float image (any channel count), done small when the radius is large."""
    H, W = a.shape[:2]
    k = max(1, int(r // 4))
    ch = a[..., None] if a.ndim == 2 else a
    out = []
    for c in range(ch.shape[2]):
        im = Image.fromarray(ch[..., c].astype(np.float32), "F")
        if k > 1:
            im = im.resize((W // k, H // k), Image.BOX)
        # PIL has no float gaussian: three box passes through cumulative sums
        b = np.asarray(im, np.float32)
        rad = max(1, int(round(r / k * 0.95)))
        for _ in range(3):
            for ax in (0, 1):
                p = np.pad(b, [(rad + 1, rad) if i == ax else (0, 0) for i in (0, 1)], "edge").astype(np.float64).cumsum(ax)
                n = b.shape[ax]
                hi = np.take(p, np.arange(2 * rad + 1, 2 * rad + 1 + n), ax)
                lo = np.take(p, np.arange(0, n), ax)
                b = ((hi - lo) / (2 * rad + 1)).astype(np.float32)
        im = Image.fromarray(b, "F")
        if k > 1:
            im = im.resize((W, H), Image.BILINEAR)
        out.append(np.asarray(im, np.float32))
    return out[0] if a.ndim == 2 else np.stack(out, -1)


# ------------------------------------------------------------------------------------------------------------
# the sculpt

def weld(V):
    _, inv = np.unique(np.round(V, 5), axis=0, return_inverse=True)
    return inv.reshape(-1)


def vertex_normals(V, idx, inv):
    t = idx.reshape(-1, 3)
    f = np.cross(V[t[:, 1]] - V[t[:, 0]], V[t[:, 2]] - V[t[:, 0]])
    acc = np.zeros((inv.max() + 1, 3))
    for k in range(3):
        np.add.at(acc, inv[t[:, k]], f)
    n = acc[inv]
    return n / (np.linalg.norm(n, axis=1, keepdims=True) + 1e-12)


# Where the features of the library head sit, and where Duncan's reference picture (2027-01-02) puts them, both seen straight from the
# front and drawn to the same scale: (half width, height) in metres, either side mirrored.
LANDMARKS = [
    # the eye keeps its centre, because the ball turns on its bone: a little longer and a little narrower, the outer corner up
    ((0.0342, 1.6849), (0.0342, 1.6849)), ((0.0203, 1.6828), (0.0196, 1.6818)), ((0.0486, 1.6828), (0.0500, 1.6845)),
    ((0.0342, 1.6900), (0.0342, 1.6897)), ((0.0342, 1.6795), (0.0342, 1.6803)),
    # the nose: shorter, the tip and wings higher
    ((0.0000, 1.6850), (0.0000, 1.6845)), ((0.0000, 1.6450), (0.0000, 1.6515)), ((0.0000, 1.6329), (0.0000, 1.6402)),
    ((0.0198, 1.6399), (0.0194, 1.6473)),
    # the mouth: higher, a little wider, the lower lip full
    ((0.0000, 1.6173), (0.0000, 1.6262)), ((0.0060, 1.6178), (0.0060, 1.6272)), ((0.0000, 1.6090), (0.0000, 1.6175)),
    ((0.0244, 1.6085), (0.0238, 1.6202)), ((0.0000, 1.5982), (0.0000, 1.6070)), ((0.0000, 1.5910), (0.0000, 1.6005)),
    # the chin and the jaw: broad and rounded, with no point to it
    ((0.0000, 1.5768), (0.0000, 1.5800)), ((0.0000, 1.5671), (0.0000, 1.5680)), ((0.0322, 1.5768), (0.0292, 1.5772)),
    ((0.0533, 1.5910), (0.0492, 1.5908)), ((0.0695, 1.6129), (0.0622, 1.6129)), ((0.0723, 1.6257), (0.0668, 1.6257)),
    ((0.0777, 1.6643), (0.0740, 1.6643)),
    # what stays: the brow, the forehead and the throat
    ((0.0193, 1.7020), (0.0193, 1.7028)), ((0.0430, 1.7050), (0.0430, 1.7068)), ((0.0000, 1.7150), (0.0000, 1.7150)),
    ((0.0000, 1.7600), (0.0000, 1.7600)), ((0.0450, 1.7500), (0.0450, 1.7500)), ((0.0730, 1.7150), (0.0720, 1.7150)),
    ((0.0000, 1.8100), (0.0000, 1.8100)), ((0.0000, 1.5350), (0.0000, 1.5350)), ((0.0600, 1.5350), (0.0600, 1.5350)),
]


def face_warp(x, z):
    """A thin-plate spline through the landmarks: how far each point of the front view moves. -> dx, dz"""
    A = [a for a, _ in LANDMARKS] + [(-a[0], a[1]) for a, _ in LANDMARKS if a[0] > 0]
    B = [b for _, b in LANDMARKS] + [(-b[0], b[1]) for _, b in LANDMARKS if b[0] > 0]
    A, B = np.array(A) * 20, np.array(B) * 20
    U = lambda p, q: (lambda r2: 0.5 * r2 * np.log(r2 + 1e-12))(((p[:, None] - q[None]) ** 2).sum(-1))
    n = len(A)
    one = np.hstack([np.ones((n, 1)), A])
    K = np.block([[U(A, A) + np.eye(n) * 2e-4, one], [one.T, np.zeros((3, 3))]])
    w = np.linalg.solve(K, np.vstack([B - A, np.zeros((3, 2))]))
    p = np.stack([x, z], 1) * 20
    d = (U(p, A) @ w[:n] + np.hstack([np.ones((len(p), 1)), p]) @ w[n:]) / 20
    return d[:, 0], d[:, 1]


def sculpt(V0, N0, idx, bind, hair):
    """V0, N0: head vertices; hair: 0..1 per vertex, how much of it is painted hair. -> V, N"""
    inv = weld(V0)
    V = V0.astype(np.float64).copy()
    g = lambda c, s: np.exp(-(((V - np.asarray(c)) / np.asarray(s)) ** 2).sum(1) / 2)[:, None]
    X, Y, Z = np.eye(3)
    up = smooth(1.545, 1.575, V[:, 2])[:, None]                           # the neck stays put, so every collar still fits
    # the whole face, moved onto the picture; fading out before the ears and the back of the head
    w = smooth(0.030, -0.030, V[:, 1]) * up[:, 0] * smooth(0.088, 0.078, np.abs(V[:, 0]))
    dx, dz = face_warp(V[:, 0], V[:, 2])
    V[:, 0] += dx * w; V[:, 2] += dz * w
    # depth, which a front view does not give: soft and full, no hollows
    V += g((0, -0.125, 1.6900), (0.0065, 0.016, 0.014)) * (-Y * 0.0026)                                     # one clean line from the brow to the tip
    V += g((0, -0.139, 1.6515), (0.0100, 0.012, 0.007)) * (-Y * 0.0004)
    V += g((0, -0.130, 1.6245), (0.014, 0.010, 0.0035)) * (-Y * 0.0014)                                     # the lips
    V += g((0, -0.129, 1.6110), (0.015, 0.011, 0.0050)) * (-Y * 0.0018)
    V += g((0, -0.122, 1.5850), (0.018, 0.020, 0.010)) * up * (-Y * 0.0018)                                 # the chin
    for s, side in ((-1, "R"), (1, "L")):
        V += g((s * 0.050, -0.100, 1.6350), (0.016, 0.024, 0.016)) * (X * s * 0.0012 - Y * 0.0012)          # full cheeks
        V += g((s * 0.0270, -0.115, 1.6060), (0.0120, 0.016, 0.0130)) * (-Y * 0.0022)                       # no fold running down from the mouth
        V += g((s * 0.036, -0.117, 1.6700), (0.015, 0.012, 0.005)) * (-Y * 0.0016)                          # no hollow under the eye
        V += g((s * 0.038, -0.112, 1.6975), (0.017, 0.012, 0.0040)) * (-Y * 0.0016)                         # a full lid under the brow
        V += g((s * 0.090, 0.000, 1.672), (0.013, 0.022, 0.026)) * (X * s * 0.0055 - Y * 0.0020 + Z * 0.0060)   # the ear: higher, standing out
    # the library head wears its hair as a thick moulded shell; take it down to a skull so the locks can sit on it
    cen = np.array([0, -0.005, 1.715])
    out = V - cen
    out /= np.linalg.norm(out, axis=1, keepdims=True)
    h = np.zeros(inv.max() + 1); np.maximum.at(h, inv, hair)
    V -= out * (h[inv] * (0.35 * smooth(1.690, 1.715, V[:, 2]) + 0.65 * smooth(1.720, 1.775, V[:, 2])) * 0.0115)[:, None]
    # its moulded quiff overhangs the forehead: round that off too, onto the front of an egg
    c, ax = np.array([0, -0.005, 1.700]), np.array([0.092, 0.1157, 0.110])
    d = V - c
    egg = c + d / np.linalg.norm(d / ax, axis=1, keepdims=True)
    V += (egg - V) * (smooth(1.757, 1.768, V[:, 2]) * smooth(0.015, -0.030, V[:, 1]))[:, None]
    # every copy of a welded vertex goes to the same place
    acc = np.zeros((inv.max() + 1, 3)); cnt = np.zeros(inv.max() + 1)
    np.add.at(acc, inv, V); np.add.at(cnt, inv, 1)
    V = (acc / cnt[:, None])[inv]
    N = N0 + vertex_normals(V, idx, inv) - vertex_normals(V0.astype(np.float64), idx, inv)
    N /= np.linalg.norm(N, axis=1, keepdims=True) + 1e-12
    return V.astype(np.float32), N.astype(np.float32)


def neck_loop(V, idx):
    """The open edge round the neck (the bottom of a head, or the neck hole of an outfit), as vertex numbers."""
    inv = weld(V)
    first = np.full(inv.max() + 1, -1)
    first[inv[::-1]] = np.arange(len(V))[::-1]
    count, adj = {}, {}
    for a, b, c in inv[idx.reshape(-1, 3)]:
        if a != b and b != c and a != c:
            for e in ((a, b), (b, c), (c, a)):
                e = (min(e), max(e)); count[e] = count.get(e, 0) + 1
    for (a, b), n in count.items():
        if n == 1:
            adj.setdefault(a, []).append(b); adj.setdefault(b, []).append(a)
    best, seen = None, set()
    for s in adj:
        if s in seen:
            continue
        todo, ring = [s], []
        seen.add(s)
        while todo:
            k = todo.pop(); ring.append(k)
            for m in adj[k]:
                if m not in seen:
                    seen.add(m); todo.append(m)
        q = V[first[ring]]
        th = np.sort(np.arctan2(q[:, 0], -q[:, 1]))
        whole = len(ring) > 7 and np.diff(np.append(th, th[0] + 2 * math.pi)).max() < 1.2
        if whole and 1.40 < q[:, 2].min() and q[:, 2].max() < 1.62 and (best is None or q[:, 2].max() > V[best][:, 2].max()):
            best = first[ring]
    return best


def neck_fill(head, head_loop, body, body_loop, rows=3, n=40):
    """Skin from the bottom of the neck to the edge of the collar: the library bodies stop at the cloth, so a round neck or an open
    collar showed straight through him. -> dict of vertex arrays (JOINTS left in each mesh's own numbering) and indices."""
    def ring(d, loop):
        V = d["POSITION"][loop]
        th = np.arctan2(V[:, 0], -V[:, 1]); o = np.argsort(th)
        return V[o].astype(np.float64), th[o], loop[o]
    Hv, Ht, Hi = ring(head, head_loop)
    Bv, Bt, Bi = ring(body, body_loop)
    def at(V, T, a):
        return np.stack([np.interp(a, np.concatenate([T - 2 * math.pi, T, T + 2 * math.pi]), np.tile(V[:, c], 3)) for c in range(V.shape[1])], 1)
    A = np.linspace(-math.pi, math.pi, n + 1)
    far = lambda T: np.abs((T[None] - A[:, None] + math.pi) % (2 * math.pi) - math.pi)
    h, b = at(Hv, Ht, A), at(Bv, Bt, A)
    # the sheet is cut down the back of the neck: each half takes its colour from its own side of the cut, never across it
    u = head["TEXCOORD_0"][Hi][:, 0]
    right = np.median(u[(Ht > -2.4) & (Ht < -0.8)]) > 0.5
    wrong = ((u > 0.5) != right)[None] & (A[:, None] < -1.2) | ((u > 0.5) == right)[None] & (A[:, None] > 1.2)
    hn, bn = Hi[np.argmin(far(Ht) + wrong * 9, 1)], Bi[np.argmin(far(Bt), 1)]
    uv = head["TEXCOORD_0"][hn]
    P, U, src = [], [], []
    for r in range(rows + 1):
        t = r / rows
        q = h * (1 - t) + b * t
        q[:, 2] -= 0.002 * math.sin(math.pi * t)
        if r == 0:                                                         # tucked up inside the neck, so no light shows at the join
            q[:, 2] += 0.0030; q[:, :2] -= (q[:, :2] - q[:, :2].mean(0)) * 0.016
        P.append(q); U.append(np.stack([uv[:, 0], np.minimum(uv[:, 1] + 0.022 * t, 0.694)], 1))
        src += [(0, k) if t < 0.5 else (1, k) for k in (hn if t < 0.5 else bn)]
    P, U = np.concatenate(P), np.concatenate(U)
    I = []
    w = n + 1
    for r in range(rows):
        for k in range(n):
            a = r * w + k
            I += [a, a + w, a + 1, a + 1, a + w, a + w + 1]
    I = np.array(I, np.uint32)
    N = np.zeros_like(P)
    t = I.reshape(-1, 3)
    f = np.cross(P[t[:, 1]] - P[t[:, 0]], P[t[:, 2]] - P[t[:, 0]])
    if (f * (P[t[:, 0]] * [1, 1, 0])).sum() < 0:
        I = I.reshape(-1, 3)[:, ::-1].reshape(-1); f = -f
    for k in range(3):
        np.add.at(N, t[:, k], f)
    N[::w] += N[n::w]; N[n::w] = N[::w]                                    # closed at the back
    N[:w] += head["NORMAL"][hn] * np.linalg.norm(N[:w], axis=1, keepdims=True) * 2
    N /= np.linalg.norm(N, axis=1, keepdims=True) + 1e-12
    return P.astype(np.float32), N.astype(np.float32), U.astype(np.float32), I, src


# ------------------------------------------------------------------------------------------------------------
# the skin

def position_map(V, uv, idx, size):
    """Where on the head each texel lies: (size, size, 3), NaN off the mesh. Only the head's own island (not mouth, teeth or eyes)."""
    out = np.full((size, size, 3), np.nan, np.float32)
    for t in idx.reshape(-1, 3):
        q = uv[t] * size - 0.5
        if uv[t][:, 1].min() > 0.58 and uv[t][:, 0].max() < 0.37:
            continue
        x0, y0 = np.maximum(np.floor(q.min(0)).astype(int) - 1, 0)
        x1, y1 = np.minimum(np.ceil(q.max(0)).astype(int) + 2, size)
        a, b, c = q
        den = (b[1] - c[1]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[1] - c[1])
        if abs(den) < 1e-9 or x1 <= x0 or y1 <= y0:
            continue
        gx, gy = np.meshgrid(np.arange(x0, x1), np.arange(y0, y1))
        w0 = ((b[1] - c[1]) * (gx - c[0]) + (c[0] - b[0]) * (gy - c[1])) / den
        w1 = ((c[1] - a[1]) * (gx - c[0]) + (a[0] - c[0]) * (gy - c[1])) / den
        w2 = 1 - w0 - w1
        m = (w0 > -0.03) & (w1 > -0.03) & (w2 > -0.03)
        p = w0[..., None] * V[t[0]] + w1[..., None] * V[t[1]] + w2[..., None] * V[t[2]]
        out[y0:y1, x0:x1][m] = p[m]
    return out


# the brow on one side: (half width, height of the lower edge, of the upper edge), from the picture
BROW = np.array([(0.0140, 1.7014, 1.7042), (0.0170, 1.7004, 1.7068), (0.0250, 1.7008, 1.7086), (0.0350, 1.7020, 1.7102), (0.0430, 1.7030, 1.7104),
                 (0.0510, 1.7022, 1.7076), (0.0575, 1.7000, 1.7034), (0.0615, 1.6985, 1.6992)])


def brows(x, z, on):
    """How much brow lies on each texel, with the hairs in it."""
    ax = np.abs(x)
    lo, hi = np.interp(ax, BROW[:, 0], BROW[:, 1]), np.interp(ax, BROW[:, 0], BROW[:, 2])
    t = (ax - BROW[0, 0]) / (BROW[-1, 0] - BROW[0, 0])
    inside = smooth(-0.0009, 0.0011, np.minimum(z - lo, hi - z)) * smooth(-0.01, 0.16, t) * smooth(1.01, 0.97, t)
    # the hairs: upright at the inner end, lying outward along the brow after it
    lean = np.interp(t, [0, 0.25, 1], [1.3, 0.55, -0.25])
    c = (z - np.interp(ax, BROW[:, 0], (BROW[:, 1] + BROW[:, 2]) / 2)) - lean * 0.004 * np.sin(ax * 900) * 0.15
    hairs = 0.5 + 0.5 * np.sin((c * np.cos(lean) - ax * np.sin(lean)) * 2 * math.pi / 0.00105 + 1.7 * np.sin(ax * 2100) + 1.1 * np.sin(z * 3300))
    return (inside * (0.84 + 0.14 * hairs) * on).astype(np.float32)


# fair, a little rosy; people.py brings the hands on every outfit to the same tone
SKIN = (206, 164, 138)


def paint(alb, nor, orm, V, uv, idx, V1):
    """V: the library head, which says where its drawing is; V1: the sculpted one, which says where his own goes."""
    a = np.asarray(alb.convert("RGB"), np.float32) / 255
    H = a.shape[0]
    def where(W):
        P = position_map(W, uv, idx, H // 2)
        return [np.asarray(Image.fromarray(np.nan_to_num(P[..., c], nan=9.0), "F").resize((H, H), Image.BILINEAR)) for c in range(3)]
    x, y, z = where(V)
    x1, y1, z1 = where(V1)
    on = (np.abs(x) < 1) & (y < 1) & (z < 3)
    front = on & (y < -0.02)
    spot = lambda cx, cz, sx, sz: np.where(front, np.exp(-(((x - cx) / sx) ** 2 + ((z - cz) / sz) ** 2) / 2), 0).astype(np.float32)
    lum = a @ L_
    hair = ((lum < 0.17) & (np.arange(H)[:, None] < H * 0.55)).astype(np.float32)
    hair = np.maximum(hair, (on & ((z > 1.787) | ((y > 0.035) & (z > 1.655)))).astype(np.float32))      # its painted highlights too
    # the temples and sideburns to one clean line, the same on both sides
    edge = np.interp(z1, [1.652, 1.680, 1.700, 1.720, 1.740], [-0.032, -0.039, -0.046, -0.053, -0.062])
    zone = on & (np.abs(x1) > 0.050) & (z1 < 1.740) & (y1 < 0.0)
    old = hair
    hair = np.where(zone, ((y1 > edge) & (y1 < np.interp(z1, [1.66, 1.69, 1.70], [-0.022, -0.020, 1.0])) & (z1 > 1.655)).astype(np.float32), hair)
    gone = blur((on & (y1 < 0.012) & (z1 < 1.745) & (np.abs(x1) > 0.050) & (hair < 0.5) & ((old > 0.5) | (lum < 0.36))).astype(np.float32), 5)
    gone = np.clip(gone * 2.5, 0, 1)[..., None]                            # where the library head had hair and he has skin
    # what must keep its drawing: the lids and lashes, the nostrils, the line and colour of the lips, the inside of the ears
    keep = np.clip(1.25 * np.maximum.reduce([spot(-0.034, 1.6845, 0.014, 0.0058), spot(0.034, 1.6845, 0.014, 0.0058),
                                             spot(0, 1.634, 0.011, 0.005), spot(0, 1.609, 0.0145, 0.0065)]), 0, 1)
    ear = np.where(on & (np.abs(x) > 0.078) & (z > 1.63) & (z < 1.71), 1.0, 0.0).astype(np.float32)
    keep = np.maximum(keep, blur(ear, 6) * 0.45) * (1 - np.clip(blur(hair * (1 - spot(0, 1.69, 0.06, 0.02)), 5) * 1.6, 0, 1))
    keep = np.clip(keep - 1.2 * spot(0, 1.6255, 0.030, 0.0038) - 1.2 * spot(0, 1.5975, 0.030, 0.0045), 0, 1)
    # an even coat of his own skin colour. Hair and brows are left out of the average, so no grey bleeds into the forehead
    skin = ((a[..., 0] > a[..., 1] * 1.05) & (lum > 0.3) & (np.arange(H)[:, None] < H * 0.7)).astype(np.float32) * (1 - keep * 0.9)
    brow = np.clip(spot(-0.037, 1.703, 0.017, 0.006) + spot(0.037, 1.703, 0.017, 0.006), 0, 1)
    beard = np.clip(spot(0, 1.598, 0.035, 0.018) + spot(0, 1.626, 0.026, 0.006), 0, 1)
    wt = skin * (1 - np.clip(brow * 2.5, 0, 1)) * (1 - beard * 0.85)
    wb = lambda r: blur(a * wt[..., None], r) / (blur(wt, r)[..., None] + 1e-4)
    wide, near = wb(70), wb(18)
    have = np.clip(blur(wt, 70) * 8, 0, 1)[..., None]
    tone = (a * wt[..., None]).reshape(-1, 3).sum(0) / wt.sum()
    coat = (wide * 0.6 + near * 0.4) * have + tone * (1 - have)
    coat = coat * 0.55 + tone * 0.45
    coat_face = np.median(coat[front & (np.abs(x) < 0.06) & (z > 1.64) & (z < 1.67)], 0)
    fine = a - blur(a, 3)
    skinny = coat + fine * 0.35 * (1 - np.clip(brow * 3, 0, 1))[..., None]
    v_, u_ = np.mgrid[0:H, 0:H] / H
    region = ((v_ < 0.70) & ~((v_ > 0.575) & (u_ < 0.17))).astype(np.float32)          # (the inside of the mouth starts at the lower left)
    hs = blur(hair * (1 - np.clip(brow * 2, 0, 1)) * (1 - keep), 3)
    m = (region * (1 - keep) * (1 - hs))[..., None]
    # the kept parts, lifted off their grey photograph shading
    kept = a * 0.86 + coat * 0.14
    out = skinny * m + np.where(region[..., None] > 0, kept, a) * (1 - m)
    out = out * (1 - gone) + (coat * 0.25 + coat_face * 0.75) * (0.94 + 0.06 * np.clip(lum / 0.3, 0, 1))[..., None] * gone
    # the library head is far more orange than the hands on every one of his bodies: bring it to their tone
    hands = np.array(SKIN, np.float32) / 255
    cheek = front & (np.abs(x) < 0.06) & (z > 1.64) & (z < 1.67) & (lum > 0.3)
    tone = np.median(out[cheek], 0)
    out = np.where(region[..., None] > 0, out * (1 + (hands * np.array([1.02, 1.07, 1.12], np.float32) / tone - 1) * (1 - hs[..., None])), out)
    # colour where the blood is near the skin
    def glaze(img, w, rgb):
        w = np.clip(w, 0, 1)[..., None]
        return img * (1 - w) + img * np.array(rgb, np.float32) * w
    out = glaze(out, (spot(-0.050, 1.655, 0.016, 0.011) + spot(0.050, 1.655, 0.016, 0.011)) * 0.35 * (1 - keep), (1.03, 0.88, 0.86))
    out = glaze(out, spot(0, 1.645, 0.012, 0.008) * 0.3, (1.03, 0.86, 0.82))
    out = glaze(out, blur(ear, 8) * 0.45, (1.03, 0.88, 0.85))
    # the lips: soft pink, the bow clear
    lip = spot(0, 1.609, 0.0175, 0.0055)
    out = out * (1 - 0.72 * lip[..., None]) + (np.array([0.74, 0.43, 0.41]) * (0.45 + 0.55 * np.clip(lum / 0.42, 0.3, 1.35))[..., None]) * 0.72 * lip[..., None]
    # the lash line, a little heavier: it is what makes the eyes carry at game distance
    lash = np.where(lum < 0.30, 1.0, 0.0) * np.clip(spot(-0.035, 1.692, 0.016, 0.006) + spot(0.035, 1.692, 0.016, 0.006), 0, 1)
    out = glaze(out, blur(lash.astype(np.float32), 2) * 0.9, (0.30, 0.27, 0.27))
    # the brows, drawn hair by hair: thick and straight, rising to the outer third and coming down to a point
    bw = brows(x1, z1, np.where((y1 < -0.05) & (np.abs(x1) < 1), 1, 0))[..., None]
    out = out * (1 - bw) + np.array([0.075, 0.060, 0.056]) * bw
    # the scalp under the locks
    out = out * (1 - hs[..., None]) + np.array([0.075, 0.064, 0.060]) * hs[..., None]
    # nearly black eyes
    iris = (smooth(0.0185, 0.0165, np.hypot(u_ - 0.2634, v_ - 0.9321)) * smooth(0.62, 0.50, lum))[..., None]
    out = out * (1 - iris) + (out * np.array([0.36, 0.30, 0.32])) * iris
    alb2 = Image.fromarray((np.clip(out, 0, 1) * 255 + 0.5).astype(np.uint8))

    n = np.asarray(nor.convert("RGB"), np.float32) / 127.5 - 1
    s = n.shape[0]
    rs = lambda w: np.asarray(Image.fromarray(w.astype(np.float32), "F").resize((s, s), Image.BILINEAR))[..., None]
    k = np.clip(rs(keep), 0, 1)
    flat = np.array([0, 0, 1], np.float32)
    soft = flat * 0.85 + blur(n, 8) * 0.15 + (n - blur(n, 2)) * 0.16          # young skin: the library man's folds and lines go
    nn = (n * 0.45 + flat * 0.55) * k + soft * (1 - k)
    nn[..., 2] = np.maximum(nn[..., 2], 0.35)
    nn = np.where(rs(region) > 0.5, nn, n)
    nn /= np.linalg.norm(nn, axis=-1, keepdims=True) + 1e-6
    nor2 = Image.fromarray(((nn * 0.5 + 0.5) * 255 + 0.5).clip(0, 255).astype(np.uint8))

    o = np.asarray(orm.convert("RGB"), np.float32).copy()
    s = o.shape[0]
    r, h = rs(region)[..., 0], np.clip(rs(hs)[..., 0], 0, 1)
    k = np.clip(rs(keep), 0, 1)[..., 0]
    o[..., 0] = np.where(r > 0.5, 255 - (255 - blur(o[..., 0], 3)) * (0.45 + 0.4 * k), o[..., 0])
    o[..., 0] = np.where(r > 0.5, o[..., 0] * (1 - 0.35 * h), o[..., 0])
    rough = np.maximum(blur(o[..., 1], 4) * 0.35 + 158 * 0.65, 140) * (1 - k) + np.maximum(o[..., 1], 112) * k       # matte, a little sheen on the lips and lids
    o[..., 1] = np.where(r > 0.5, rough * (1 - h) + 250 * h, o[..., 1])
    o[..., 2] = np.where(r > 0.5, np.clip(rs(region)[..., 0], 0, 1) * 112 * (1 - h) + 225 * h, o[..., 2])      # a softer scattering edge than wax
    return alb2, nor2, Image.fromarray(o.clip(0, 255).astype(np.uint8))


def match_skin(img):
    """The bare arms, hands and knees on an outfit's sheet, brought to the tone of his face. -> image, or None if they are there already"""
    a = np.asarray(img.convert("RGB"), np.float32)
    H, W = a.shape[:2]
    v, u = np.mgrid[0:H, 0:W].astype(np.float32); v /= H; u /= W
    R, G, B = a[..., 0], a[..., 1], a[..., 2]
    place = (v > 0.24) & ((u < 0.305) | (u > 0.695)) & ~((v > 0.70) & (u > 0.245) & (u < 0.755))      # the limbs of the library's layout, not the shoes
    m = place & (R > 130) & (R - G > 22) & (R - G < 105) & (G - B > 6) & (G - B < 75) & (R - B > 45)
    if m.mean() < 0.01:
        return None
    gain = np.array(SKIN, np.float32) / np.median(a[m], 0)
    if np.abs(gain - 1).max() < 0.03:
        return None
    w = np.clip(blur(m.astype(np.float32), 4) * 1.6 - 0.2, 0, 1)[..., None] * np.clip((R - B) / 35, 0, 1)[..., None]
    return Image.fromarray((a * (1 + (gain - 1) * w)).clip(0, 255).astype(np.uint8))


# ------------------------------------------------------------------------------------------------------------
# the hair: solid locks

def lock_textures(n=1024):
    """Brown-black with a little colour toward the tips, and shallow grooves that run down each lock like tool marks in clay."""
    rng = np.random.default_rng(5)
    u = np.arange(n) / n
    g = np.zeros(n)
    for f in (5, 9, 14, 23, 37):
        g += np.sin(2 * math.pi * (f * u + rng.random())) / f ** 0.55
    g = (g - g.min()) / (g.max() - g.min())
    wob = np.cumsum(rng.normal(0, 0.10, n)); wob = (wob - wob.mean())
    H = np.stack([np.roll(g, int(wob[i])) for i in range(n)])
    H = blur(H.astype(np.float32), 1.2)
    v = np.linspace(0, 1, n)[:, None]
    col = np.array([0.088, 0.078, 0.076]) * (1 - v[..., None]) + np.array([0.200, 0.178, 0.172]) * v[..., None]
    alb = col * (0.78 + 0.34 * H[..., None])
    dx = (np.roll(H, -1, 1) - np.roll(H, 1, 1)) * 5.0
    dy = (np.roll(H, -1, 0) - np.roll(H, 1, 0)) * 5.0
    nn = np.stack([-dx, dy, np.ones_like(dx)], -1); nn /= np.linalg.norm(nn, axis=-1, keepdims=True)
    to = lambda a: Image.fromarray((np.clip(a, 0, 1) * 255 + 0.5).astype(np.uint8))
    ao = np.broadcast_to(0.55 + 0.45 * smooth(0, 0.45, v), (n, n))
    orm = np.stack([ao, 0.60 + 0.14 * (1 - H), np.zeros((n, n))], -1)
    return to(alb), to(nn * 0.5 + 0.5), to(orm)


class Mesh:
    def __init__(self):
        self.P, self.N, self.U, self.I, self.J, self.W = [], [], [], [], [], []

    def lock(self, pts, nrm, width, thick, u0, profile, skin=None, sides=5):
        """One solid lock along pts: an elliptical section, widest a third of the way down, closing to a point."""
        S = len(pts) - 1
        base = len(self.P)
        for k, q in enumerate(pts):
            t = k / S
            tan = pts[min(k + 1, S)] - pts[max(k - 1, 0)]
            tan = tan / (np.linalg.norm(tan) + 1e-12)
            n = nrm[k] - tan * np.dot(nrm[k], tan); n /= np.linalg.norm(n) + 1e-12
            b = np.cross(tan, n)
            w, h = width * profile(t) / 2, thick * profile(t) / 2
            for s in range(sides + 1):
                a = 2 * math.pi * s / sides
                ca, sa = math.cos(a), math.sin(a)
                self.P.append(q + b * ca * w + n * sa * h)
                v = b * ca / max(width, 1e-6) + n * sa / max(thick, 1e-6)
                self.N.append(v / np.linalg.norm(v))
                self.U.append((u0 + 0.16 * s / sides, 0.02 + 0.96 * t))
                self.J.append(skin[0] if skin else None); self.W.append(skin[1] if skin else None)
        r = sides + 1
        for k in range(S):
            for s in range(sides):
                a, b_, c, d = base + k * r + s, base + k * r + s + 1, base + (k + 1) * r + s, base + (k + 1) * r + s + 1
                self.I.extend([a, c, b_, b_, c, d])


def spline(C, n):
    """Catmull-Rom through the rows of C, n + 1 points evenly along it."""
    C = np.asarray(C, np.float64)
    q = np.vstack([2 * C[0] - C[1], C, 2 * C[-1] - C[-2]])
    out = []
    for t in np.linspace(0, len(C) - 1, 60):
        k = min(int(t), len(C) - 2); f = t - k
        a, b, c, d = q[k:k + 4]
        out.append(0.5 * (2 * b + (c - a) * f + (2 * a - 5 * b + 4 * c - d) * f * f + (3 * b - a - 3 * c + d) * f ** 3))
    out = np.array(out)
    s = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(out, axis=0), axis=1))])
    return np.stack([np.interp(np.linspace(0, s[-1], n + 1), s, out[:, c]) for c in range(C.shape[1])], 1)


def locks(V, idx, bind, Surface):
    """Thick black hair, parted on his right over the inner end of the brow and swept across to his left, where it falls over the temple
    and the end of the brow; the other side goes back over the temple to the top of the ear.
    -> P, N, U, I, joints [(names, weights) or None per vertex]"""
    rng = np.random.default_rng(26)
    S = Surface(V.astype(np.float64), idx, n=40000)
    X, Y, Z = np.eye(3)
    M = Mesh()
    prof = lambda t: (0.55 + 0.45 * math.sin(min(1, t * 2.6) * math.pi / 2)) * (1 - max(0, (t - 0.5) / 0.5) ** 2.0 * 0.96)
    fine = lambda t: (0.5 + 0.5 * math.sin(min(1, t * 2.6) * math.pi / 2)) * (1 - t ** 3 * 0.96)
    ear = (np.abs(S.p[:, 0]) > 0.0790) & (S.p[:, 2] < 1.704) & (S.p[:, 1] < 0.032)
    outer = ~ear & (((S.p - np.array([0, -0.005, 1.70])) * S.n).sum(1) > 0)

    def on(view, a, b):
        """The point of the head seen at (a, b) from the front (x, z), the top (x, y) or one side (y, z)."""
        ax, sgn = {"F": ((0, 2), (1, -1)), "T": ((0, 1), (2, 1)), "L": ((1, 2), (0, 1)), "R": ((1, 2), (0, -1))}[view]
        ok = outer & (S.p[:, sgn[0]] * sgn[1] > (-1 if view != "T" else 1.70)) & (S.n[:, sgn[0]] * sgn[1] > 0.05)
        d = (S.p[:, ax[0]] - a) ** 2 + (S.p[:, ax[1]] - b) ** 2
        d = np.where(ok, d, 9)
        k = np.argsort(d)[:6]
        p = S.p[k].mean(0); p[ax[0]] = a; p[ax[1]] = b
        n = S.n[k].mean(0)
        return np.concatenate([p, n / np.linalg.norm(n)])

    def family(guides, at=(0, 0.20, 0.42, 0.62, 0.80, 1)):
        """guides: rows of points from the front of the head to the back; any lock between them is a blend. -> f(s) -> control points"""
        G = np.array([[on(*q) for q in row] for row in guides])
        at = np.linspace(0, 1, len(G)) if at is None else at
        return lambda s: np.array([[np.interp(s, at, G[:, i, c]) for c in range(6)] for i in range(G.shape[1])])

    def lay(C, lift, width, thick, segs=8, wave=0.0, cut=1.0, splay=0.0, profile=prof, sides=4):
        """One lock along the control points C, held off the head by lift(t)."""
        c = spline(C, 24)[:max(4, int(24 * cut) + 1)]
        c = np.stack([np.interp(np.linspace(0, len(c) - 1, segs + 1), np.arange(len(c)), c[:, k]) for k in range(6)], 1)
        ph = rng.random() * 6.28
        pts, nr = [], []
        for k in range(segs + 1):
            t = k / segs
            p, n = c[k, :3].copy(), c[k, 3:] / np.linalg.norm(c[k, 3:])
            q, qn = S.nearest(p)
            if abs(q[0]) < 0.079 or q[2] > 1.704 or q[1] > 0.032:
                p = p + qn * max(0.0, np.dot(q - p, qn))       # never under the skin
            tan = c[min(k + 1, segs), :3] - c[max(k - 1, 0), :3]; tan /= np.linalg.norm(tan) + 1e-9
            b = np.cross(tan, n)
            p = p + n * lift(t) + b * (wave * math.sin(ph + t * 7.0) * t + splay * t * t)
            pts.append(p); nr.append(n)
        M.lock(np.array(pts), nr, width, thick, rng.random() * 0.8, profile, sides=sides)

    arch = lambda top, end, root=0.002: (lambda t: root * (1 - t * t) + top * math.sin(math.pi * min(1, t * 0.85) ** 0.75) + end * t * t)
    px = -0.0165                                              # the parting
    left = family([
        [("F", px, 1.7575), ("F", 0.004, 1.7610), ("F", 0.0185, 1.7530), ("F", 0.0305, 1.7250), ("F", 0.0480, 1.7025), ("L", -0.052, 1.6890)],
        [("F", px, 1.7680), ("T", 0.014, -0.076), ("F", 0.0430, 1.7630), ("F", 0.0580, 1.7360), ("L", -0.058, 1.7080), ("L", -0.036, 1.6860)],
        [("T", px, -0.058), ("T", 0.022, -0.056), ("T", 0.054, -0.044), ("L", -0.040, 1.7480), ("L", -0.030, 1.7160), ("L", -0.012, 1.6860)],
        [("T", px, -0.020), ("T", 0.024, -0.018), ("T", 0.056, -0.010), ("L", -0.005, 1.7520), ("L", 0.000, 1.7220), ("L", 0.010, 1.6900)],
        [("T", -0.008, 0.026), ("T", 0.022, 0.030), ("T", 0.050, 0.034), ("L", 0.036, 1.7540), ("L", 0.040, 1.7220), ("L", 0.044, 1.6860)],
        [("T", -0.008, 0.050), ("T", 0.016, 0.060), ("T", 0.038, 0.066), ("L", 0.064, 1.7560), ("L", 0.066, 1.7220), ("L", 0.064, 1.6840)]])
    right = family([
        [("F", px, 1.7575), ("F", -0.0260, 1.7610), ("F", -0.0480, 1.7500), ("F", -0.0640, 1.7280), ("R", -0.040, 1.7080), ("R", -0.018, 1.6900)],
        [("F", px, 1.7680), ("T", -0.030, -0.070), ("F", -0.0560, 1.7600), ("R", -0.048, 1.7400), ("R", -0.026, 1.7140), ("R", -0.004, 1.6900)],
        [("T", px, -0.050), ("T", -0.036, -0.046), ("T", -0.060, -0.034), ("R", -0.022, 1.7460), ("R", -0.006, 1.7180), ("R", 0.010, 1.6880)],
        [("T", px, -0.012), ("T", -0.036, -0.006), ("T", -0.060, 0.002), ("R", 0.012, 1.7500), ("R", 0.022, 1.7200), ("R", 0.030, 1.6880)],
        [("T", -0.008, 0.028), ("T", -0.032, 0.036), ("T", -0.052, 0.042), ("R", 0.044, 1.7500), ("R", 0.046, 1.7180), ("R", 0.048, 1.6860)],
        [("T", -0.008, 0.050), ("T", -0.028, 0.060), ("T", -0.042, 0.066), ("R", 0.066, 1.7540), ("R", 0.068, 1.7200), ("R", 0.064, 1.6840)]])
    root = lambda s: 0.0020 + 0.0070 * smooth(0.02, 0.28, s)   # the parting shows at the front and closes up behind it
    # each side in three layers: a full under layer that hides the scalp, the locks that are seen, and loose strands over them
    for fam, n, top, side in ((left, (40, 50, 40), 0.0105, 1), (right, (36, 44, 26), 0.0075, -1)):
        for i in range(n[0]):
            s = (i + 0.5) / n[0]
            lay(fam(s), arch(top * 0.55, 0.0005, root(s)), 0.0150, 0.0042, wave=0.0008, cut=0.94 + 0.06 * rng.random())
        for i in range(n[1]):
            s = np.clip((i + 0.5 + rng.normal(0, 0.3)) / n[1], 0, 1)
            lay(fam(s), arch(top * (0.85 + 0.25 * rng.random()), 0.0025 * rng.random(), root(s) + 0.0012), 0.0085 + 0.004 * rng.random(), 0.0042, 9,
                wave=0.0022, cut=0.86 + 0.14 * rng.random(), splay=rng.normal(0, 0.003))
        for i in range(n[2]):
            s = np.clip(rng.random() ** 1.3, 0, 1)
            lay(fam(s), arch(top * (1.05 + 0.22 * rng.random()), 0.0035 * rng.random(), root(s) + 0.0020), 0.0030 + 0.0025 * rng.random(), 0.0022, 9,
                wave=0.0035, cut=0.80 + 0.22 * rng.random(), splay=rng.normal(0, 0.006), profile=fine, sides=3)
    # under them the sides, short and close, down to a small sideburn in front of each ear
    for v in ("L", "R"):
        # (y at the top, y at the tip, height of the top, height of the tip)
        rows = [(-0.050, -0.046, 1.735, 1.690), (-0.044, -0.040, 1.730, 1.672), (-0.038, -0.034, 1.725, 1.660), (-0.033, -0.029, 1.725, 1.662)]
        rows += [(y, y + 0.006, 1.745, 1.693 + 0.003 * (k % 2)) for k, y in enumerate(np.arange(-0.028, 0.030, 0.0065))]
        rows += [(y, y + 0.008, 1.738, 1.675) for y in np.arange(0.030, 0.062, 0.0065)] + [(y, y + 0.008, 1.700, 1.648) for y in np.arange(0.036, 0.066, 0.0065)]
        for y0, y1, z0, z1 in rows:
            C = [on(v, y0 - 0.004, z0), on(v, (y0 + y1) / 2, (z0 + z1) / 2), on(v, y1, z1)]
            lay(C, arch(0.0020 + 0.001 * rng.random(), 0.0004, 0.0014), 0.0110, 0.0036, 6)
    # the back: layers from the crown down to the nape
    crown = np.array([-0.008, 0.040])
    def back(az, z0, z1, lift, width, thick, segs, wob):
        mid = crown if z1 > 1.67 else np.array([0.0, 0.0])        # (the nape curves in under the crown)
        C = []
        for t in np.linspace(0, 1, 4):
            z = z0 + (z1 - z0) * t; a = az + wob * t
            d = np.array([math.sin(a), math.cos(a), 0.0])
            k = np.where(outer, ((S.p[:, :2] - mid - d[:2] * np.clip((S.p[:, :2] - mid) @ d[:2], 0, 1)[:, None]) ** 2).sum(1)
                         + (S.p[:, 2] - z) ** 2, 9)
            j = np.argsort(k)[:6]
            n = S.n[j].mean(0)
            C.append(np.concatenate([S.p[j].mean(0), n / np.linalg.norm(n)]))
        lay(C, arch(lift, 0.0008), width, thick, segs, wave=0.0012)
    for z0, z1, n, lift in ((1.668, 1.622, 15, 0.0014), (1.690, 1.632, 17, 0.0022), (1.728, 1.655, 20, 0.0050), (1.765, 1.680, 22, 0.0085), (1.797, 1.705, 22, 0.0110), (1.808, 1.740, 14, 0.0120)):
        for i in range(n):
            az = (i + 0.5 + rng.normal(0, 0.15)) / n * 2 - 1
            az *= 0.95 if z1 < 1.67 else 1.55
            back(az, z0, z1 + rng.normal(0, 0.004), lift * (0.85 + 0.3 * rng.random()), 0.0115 + 0.004 * rng.random(), 0.0044, 7, rng.normal(0, 0.12))
    return (np.array(M.P, np.float32), np.array(M.N, np.float32), np.array(M.U, np.float32), np.array(M.I, np.uint32), M.J, M.W)
