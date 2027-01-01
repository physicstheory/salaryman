"""Seiko's own face and hair: the sculpt that makes him one particular man in his mid-twenties and not a stock head.

Everything works on the rigged head people.py takes from the library, in its bind pose (metres, Z up, face toward -Y, +X = his left),
by moving vertices only: the topology, the UVs and the skin weights stay as they are, so blinks, brows and lip sync keep working.

  sculpt(V, N, idx, bind, hair)   bigger, slightly upturned eyes, cheekbones over a jaw that tapers to a neat chin, a straight narrow nose
                                  with a lifted tip, fuller lips, ears that stick out a little
  paint(albedo, normal, orm, ...) even, soft skin with colour in the cheeks, nose and ears; no stubble or eye bags; the beauty mark under
                                  his left eye
  locks(...)                      a grown-out two-block cut with a parted fringe, modelled as solid tapered locks (sculpted, not cards),
                                  and the strong straight brows, with a nick in the left one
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


def sculpt(V0, N0, idx, bind, hair):
    """V0, N0: head vertices; hair: 0..1 per vertex, how much of it is painted hair. -> V, N"""
    inv = weld(V0)
    V = V0.astype(np.float64).copy()
    g = lambda c, s: np.exp(-(((V - np.asarray(c)) / np.asarray(s)) ** 2).sum(1) / 2)[:, None]
    X, Y, Z = np.eye(3)
    face = smooth(-0.045, -0.075, V[:, 1])[:, None]                       # the front of the head only
    up = smooth(1.555, 1.585, V[:, 2])[:, None]                           # the neck stays put, so every collar still fits

    # the jaw: narrower toward the chin, which comes a little forward and down; the cheek above keeps its youthful fullness
    k = (smooth(1.648, 1.585, V[:, 2])[:, None] * up) * smooth(0.02, -0.03, V[:, 1])[:, None]
    V[:, :1] *= 1 - 0.115 * k
    V += g((0, -0.122, 1.578), (0.016, 0.02, 0.012)) * up * (-Y * 0.0030 - Z * 0.0016)
    for s, side in ((-1, "R"), (1, "L")):
        V += g((s * 0.056, -0.090, 1.660), (0.014, 0.022, 0.011)) * (X * s * 0.0032 - Y * 0.0016)          # cheekbone
        V += g((s * 0.050, -0.100, 1.628), (0.014, 0.022, 0.013)) * (-X * s * 0.0022)                      # the hollow under it
        V += g((s * 0.090, 0.000, 1.672), (0.013, 0.022, 0.026)) * (X * s * 0.0075 - Y * 0.0020)           # the ear, standing out
        # the eyes: the whole socket, ball included, grows about the eyeball's own centre, so the gaze still turns on its bone
        c = bind["Bip01 %sEye" % side]
        d = V - c
        w = (np.exp(-np.maximum(0, np.hypot(d[:, 0], d[:, 2] * 1.25) - 0.017) ** 2 / (2 * 0.008 ** 2)) * smooth(-0.055, -0.080, V[:, 1]))[:, None]
        V = c + d * (1 + np.array([0.14, 0.05, 0.24]) * w)
        V += g((s * 0.049, -0.103, 1.686), (0.007, 0.012, 0.006)) * (Z * 0.0016)                            # outer corner lifted
        V += g((s * 0.036, -0.117, 1.668), (0.014, 0.012, 0.005)) * (-Y * 0.0014)                           # no hollow under the eye
        V += g((s * 0.040, -0.114, 1.7035), (0.016, 0.012, 0.005)) * (-Y * 0.0018)                          # the brow ridge
        V += g((s * 0.028, -0.121, 1.611), (0.006, 0.010, 0.005)) * (Z * 0.0014)                            # corners of the mouth, a hint up
    # a shorter lower face: the surest sign of youth in a grown man
    V[:, 2:] += 0.055 * (np.maximum(0, 1.634 - V[:, 2:]) * up * smooth(0.03, -0.03, V[:, 1])[:, None])
    # the nose: narrow, a clean bridge from the brow, the tip lifted
    nose = np.exp(-(V[:, 0] / 0.013) ** 2 / 2) * smooth(1.628, 1.640, V[:, 2]) * smooth(1.700, 1.680, V[:, 2])
    V[:, 0] *= 1 - 0.15 * (nose * face[:, 0])
    V += g((0, -0.122, 1.682), (0.006, 0.014, 0.012)) * (-Y * 0.0036)
    V += g((0, -0.139, 1.645), (0.009, 0.012, 0.007)) * (Z * 0.0026 - Y * 0.0008)
    # the lips: fuller
    V += g((0, -0.131, 1.6165), (0.013, 0.010, 0.0035)) * (-Y * 0.0016 + Z * 0.0009)
    V += g((0, -0.129, 1.6040), (0.013, 0.010, 0.0040)) * (-Y * 0.0022 - Z * 0.0007)
    # the library head wears its hair as a thick moulded shell; take it down to a skull so the locks can sit on it
    cen = np.array([0, -0.005, 1.715])
    out = V - cen
    out /= np.linalg.norm(out, axis=1, keepdims=True)
    h = np.zeros(inv.max() + 1); np.maximum.at(h, inv, hair)
    V -= out * (h[inv] * smooth(1.735, 1.785, V[:, 2]) * 0.011)[:, None]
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
    near = lambda T: np.array([np.argmin(np.abs((T - a + math.pi) % (2 * math.pi) - math.pi)) for a in A])
    h, b = at(Hv, Ht, A), at(Bv, Bt, A)
    hn, bn = Hi[near(Ht)], Bi[near(Bt)]
    uv = head["TEXCOORD_0"][hn]
    P, U, src = [], [], []
    for r in range(rows + 1):
        t = r / rows
        q = h * (1 - t) + b * t
        q[:, 2] -= 0.002 * math.sin(math.pi * t)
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


def paint(alb, nor, orm, V, uv, idx):
    a = np.asarray(alb.convert("RGB"), np.float32) / 255
    H = a.shape[0]
    P = position_map(V, uv, idx, H // 2)
    P = np.stack([np.asarray(Image.fromarray(np.nan_to_num(P[..., c], nan=9.0), "F").resize((H, H), Image.BILINEAR)) for c in range(3)], -1)
    x, y, z = P[..., 0], P[..., 1], P[..., 2]
    on = (np.abs(x) < 1) & (y < 1) & (z < 3)
    front = on & (y < -0.02)
    spot = lambda cx, cz, sx, sz: np.where(front, np.exp(-(((x - cx) / sx) ** 2 + ((z - cz) / sz) ** 2) / 2), 0).astype(np.float32)
    lum = a @ L_
    hair = ((lum < 0.17) & (np.arange(H)[:, None] < H * 0.55)).astype(np.float32)
    hair = np.maximum(hair, (on & ((z > 1.787) | ((y > 0.035) & (z > 1.655)))).astype(np.float32))      # its painted highlights too
    # what must keep its drawing: the lids and lashes, the nostrils, the line and colour of the lips, the inside of the ears
    keep = np.clip(1.25 * np.maximum.reduce([spot(-0.034, 1.685, 0.014, 0.0075), spot(0.034, 1.685, 0.014, 0.0075),
                                             spot(0, 1.634, 0.011, 0.005), spot(0, 1.609, 0.020, 0.0065)]), 0, 1)
    ear = np.where(on & (np.abs(x) > 0.078) & (z > 1.63) & (z < 1.71), 1.0, 0.0).astype(np.float32)
    keep = np.maximum(keep, blur(ear, 6) * 0.8) * (1 - np.clip(blur(hair * (1 - spot(0, 1.69, 0.06, 0.02)), 5) * 1.6, 0, 1))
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
    fine = a - blur(a, 3)
    skinny = coat + fine * 0.35 * (1 - np.clip(brow * 3, 0, 1))[..., None]
    v_, u_ = np.mgrid[0:H, 0:H] / H
    region = ((v_ < 0.70) & ~((v_ > 0.575) & (u_ < 0.17))).astype(np.float32)          # (the inside of the mouth starts at the lower left)
    hs = blur(hair * (1 - np.clip(brow * 2, 0, 1)) * (1 - keep), 3)
    m = (region * (1 - keep) * (1 - hs))[..., None]
    # the kept parts, lifted off their grey photograph shading
    kept = a * 0.86 + coat * 0.14
    out = skinny * m + np.where(region[..., None] > 0, kept, a) * (1 - m)
    # the library head is far more orange than the hands on every one of his bodies: bring it to their tone
    hands = np.array([190, 148, 118], np.float32) / 255
    out = np.where(region[..., None] > 0, out * (1 + (hands / tone - 1) * (1 - hs[..., None])), out)
    # colour where the blood is near the skin
    def glaze(img, w, rgb):
        w = np.clip(w, 0, 1)[..., None]
        return img * (1 - w) + img * np.array(rgb, np.float32) * w
    out = glaze(out, (spot(-0.050, 1.655, 0.016, 0.011) + spot(0.050, 1.655, 0.016, 0.011)) * 0.8 * (1 - keep), (1.03, 0.84, 0.80))
    out = glaze(out, spot(0, 1.645, 0.012, 0.008) * 0.65, (1.03, 0.86, 0.82))
    out = glaze(out, blur(ear, 8) * 0.7, (1.03, 0.84, 0.78))
    out = glaze(out, spot(0, 1.609, 0.019, 0.0058), (0.98, 0.74, 0.72))
    out = glaze(out, np.clip(brow * 1.5 - 0.35, 0, 1) * np.clip((0.62 - lum) * 4, 0, 1), (0.50, 0.42, 0.38))
    # the lash line, a little heavier: it is what makes the eyes carry at game distance
    lash = np.where(lum < 0.30, 1.0, 0.0) * np.clip(spot(-0.035, 1.692, 0.016, 0.006) + spot(0.035, 1.692, 0.016, 0.006), 0, 1)
    out = glaze(out, blur(lash.astype(np.float32), 2) * 0.9, (0.35, 0.32, 0.32))
    # the beauty mark, under the outer corner of his left eye
    d = np.where(front, np.hypot(x - 0.0475, z - 1.6645), 1)
    mk = smooth(0.00190, 0.00105, d)[..., None]
    out = out * (1 - mk) + np.array([0.16, 0.085, 0.06]) * mk
    # the scalp under the locks
    out = out * (1 - hs[..., None]) + np.array([0.200, 0.145, 0.115]) * hs[..., None]
    alb2 = Image.fromarray((np.clip(out, 0, 1) * 255 + 0.5).astype(np.uint8))

    n = np.asarray(nor.convert("RGB"), np.float32) / 127.5 - 1
    s = n.shape[0]
    rs = lambda w: np.asarray(Image.fromarray(w.astype(np.float32), "F").resize((s, s), Image.BILINEAR))[..., None]
    k = np.clip(rs(keep), 0, 1)
    soft = blur(n, 5) * 0.55 + (n - blur(n, 2)) * 0.30
    nn = n * k * 0.8 + soft * (1 - k)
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
    col = np.array([0.185, 0.134, 0.108]) * (1 - v[..., None]) + np.array([0.315, 0.222, 0.168]) * v[..., None]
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


def locks(V, idx, bind, Surface, hairline_z):
    """-> P, N, U, I, joints [(names, weights) or None per vertex]"""
    rng = np.random.default_rng(26)
    S = Surface(V.astype(np.float64), idx, n=40000)
    eye = (bind["Bip01 REye"] + bind["Bip01 LEye"]) / 2
    X, Y, Z = np.eye(3)
    c = np.array([0.0, 0.0, eye[2]])
    azim = lambda p: math.atan2(p[0], -(p[1] - c[1]))
    crown = np.array([-0.012, 0.045])
    part = 0.026                                              # the parting, over his left eye
    M = Mesh()
    prof = lambda t: (0.62 + 0.38 * math.sin(min(1, t * 2.2) * math.pi / 2)) * (1 - max(0, (t - 0.45) / 0.55) ** 1.9 * 0.97)

    def flow(p, kind, sweep):
        if kind == "fringe":
            return -Y * 0.55 - Z * (0.35 if p[2] > 1.775 else 1.0) + X * sweep
        r = np.array([p[0] - crown[0], p[1] - crown[1], 0.0]); r /= np.linalg.norm(r) + 1e-9
        if kind == "top":
            return r + np.array([-r[1], r[0], 0]) * 0.35 - Z * 0.35 + X * sweep * 0.4
        if kind == "side":
            return -Z * 0.95 + Y * (0.42 + sweep) + X * np.sign(p[0]) * 0.05
        return -Z + r * 0.12 + X * sweep * 0.3                # back

    def grow(p0, n0, kind, length, width, lift, sweep, segs=6):
        p, n = p0.copy(), n0.copy()
        pts, nrm, d = [p0 + n0 * 0.0005], [n0], None
        for k in range(segs):
            t = (k + 1) / segs
            f = flow(p, kind, sweep)
            f = f - n * np.dot(f, n) * 0.9; f /= np.linalg.norm(f) + 1e-9
            d = f if d is None else d * 0.45 + f * 0.55
            d /= np.linalg.norm(d)
            p = p + d * (length / segs)
            q, qn = S.nearest(p)
            want = lift * math.sin(math.pi * min(1, 0.18 + t * 0.62)) + 0.0012
            p = q + (p - q) - qn * np.dot(p - q, qn) + qn * want       # hold the lock off the skull by its own curve
            n = n * 0.35 + qn * 0.65; n /= np.linalg.norm(n)
            pts.append(p.copy()); nrm.append(n.copy())
        M.lock(np.array(pts), nrm, width, width * 0.42, rng.random() * 0.8, prof)

    def roots(mask, spacing):
        """evenly spread roots: a greedy pick over the surface samples"""
        cand = np.where(mask)[0]; rng.shuffle(cand)
        got = []
        for i in cand:
            p = S.p[i]
            if all(((p - S.p[j]) ** 2).sum() > spacing * spacing for j in got):
                got.append(i)
        return got

    az = np.array([azim(p) for p in S.p])
    hl = np.array([hairline_z(a, eye[2]) for a in az])
    z, y = S.p[:, 2], S.p[:, 1]
    out = ((S.p - np.array([0, -0.005, 1.70])) * S.n).sum(1) > 0
    hairy = out & (z > hl + 0.004)
    top = hairy & (z > 1.772)
    front = top & (y < -0.040)
    sides = hairy & ~top & (np.abs(az) > 0.78) & (np.abs(az) < 2.0) & (z > 1.700)
    back = hairy & ~top & (np.abs(az) >= 2.0)
    for i in roots(back, 0.0100):
        p = S.p[i]; low = smooth(1.66, 1.74, p[2])
        grow(p, S.n[i], "back", 0.024 + 0.026 * low + 0.008 * rng.random(), 0.0085 + 0.004 * rng.random(), 0.0020 + 0.0055 * low + 0.0015 * rng.random(), rng.normal(0, 0.6), 5)
    for i in roots(sides, 0.0088):
        p = S.p[i]; low = smooth(1.70, 1.76, p[2])
        grow(p, S.n[i], "side", 0.022 + 0.020 * low + 0.008 * rng.random(), 0.0080 + 0.0035 * rng.random(), 0.0016 + 0.0055 * low + 0.0015 * rng.random(), rng.normal(0, 0.3), 5)
    for i in roots(top & (y > -0.050), 0.0135):
        p = S.p[i]
        grow(p, S.n[i], "top", 0.048 + 0.020 * rng.random(), 0.0145 + 0.006 * rng.random(), 0.0105 + 0.004 * rng.random(), rng.normal(0, 0.5))
    # the fringe: it falls forward from the top and opens at the parting, so one clear wedge of forehead shows over the left eye
    for i in roots(front, 0.0108):
        p = S.p[i]
        sweep = (-0.30 - 0.20 * rng.random()) if p[0] < part else (0.45 + 0.25 * rng.random())
        reach = (p[2] - 1.772) * 0.9 + (0.056 if abs(p[0] - part) > 0.014 else 0.043)
        grow(p, S.n[i], "fringe", reach + rng.normal(0, 0.005), 0.0135 + 0.006 * rng.random(), 0.0085 + 0.004 * rng.random(), sweep, 7)
    for i in roots(front & (np.abs(S.p[:, 0] - part) < 0.022), 0.0085):
        p = S.p[i]                                            # either side of the parting: short, lying away from it
        grow(p, S.n[i], "top", 0.024 + 0.008 * rng.random(), 0.0100, 0.0040, -1.6 if p[0] < part else 1.6, 5)
    # the brows: strong, nearly straight, thickest over the middle, each tuft lying outward; a nick near the end of the left one
    for s, side in ((-1, "R"), (1, "L")):
        for k in range(20):
            t = k / 19
            if side == "L" and 13 <= k <= 14:
                continue
            x = s * (0.0165 + 0.0375 * t)
            zc = 1.7018 + 0.0032 * math.sin(math.pi * min(1, t * 0.85)) - 0.0042 * t ** 3
            for row in (-1, 1):
                q0 = np.array([x, -0.13, zc + row * 0.0013 * (1 - 0.6 * t)])
                q0, n0 = S.nearest(q0); 
                lean = 0.22 * (1 - t) ** 2
                d = X * s * 0.0095 + Z * 0.0080 * lean - row * Z * 0.0012
                pts, nr = [], []
                for j in range(4):
                    q, qn = S.nearest(q0 + d * j / 3)
                    pts.append(q0 + d * j / 3 + qn * (np.dot(q - q0 - d * j / 3, qn) + 0.0004)); nr.append(qn)
                w = t
                M.lock(np.array(pts), nr, 0.0036 * (1 - 0.3 * t), 0.0017, rng.random() * 0.8, prof,
                       ([("Bip01 %sInnerEyebrow" % side), ("Bip01 %sOuterEyebrow" % side)], [1 - w, w]), sides=4)
    return (np.array(M.P, np.float32), np.array(M.N, np.float32), np.array(M.U, np.float32), np.array(M.I, np.uint32), M.J, M.W)
