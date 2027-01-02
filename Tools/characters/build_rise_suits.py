"""The suits Seiko climbs SOTI in: one cloth for each rank, woven onto the two suits he already has bodies for.

  python3 Tools/characters/build_rise_suits.py

Reads the base colour inside Web/people/real/seiko_suit_charcoal.glb and seiko_suit_check.glb and writes, in Web/people/real/suits/:
  <id>.jpg        2048 px base colour: the new cloth under the old folds, seams and buttons, with a clean shirt
  tie_<base>.png  where the tie is (alpha) and how its folds shade it (grey), so the game can put any tie on (Web/game/rise.js)
The suits' normal and roughness maps stay the ones in the GLB.
"""
import io, json, os, struct
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

HERE = os.path.dirname(os.path.abspath(__file__))
REAL = os.path.join(HERE, "..", "..", "Web", "people", "real")
OUT = os.path.join(REAL, "suits")
N = 2048
# which pieces of the pattern are what, by a point inside each (u, v): the tie, then the hands and shoes, which are left alone
TIE = {"charcoal": [(.50, .895), (.55, .955), (.475, .925)], "check": [(.47, .89), (.55, .965), (.475, .925)]}
SKIP = [(.1, .93), (.9, .93), (.3, .93), (.7, .93)]
SHIRT = [(.5, .5), (.33, .2), (.67, .2), (.36, .47), (.64, .47)]      # the shirt front and the cuffs

def read(name):
    b = open(os.path.join(REAL, "seiko_suit_%s.glb" % name), "rb").read()
    n = struct.unpack("<I", b[12:16])[0]
    return json.loads(b[20:20 + n]), b[28 + n:]

def acc(g, bn, i):
    a = g["accessors"][i]; v = g["bufferViews"][a["bufferView"]]
    t = {5126: "<f4", 5123: "<u2", 5125: "<u4"}[a["componentType"]]; c = {"SCALAR": 1, "VEC2": 2}[a["type"]]
    return np.frombuffer(bn, t, a["count"] * c, v.get("byteOffset", 0) + a.get("byteOffset", 0)).reshape(-1, c)

def islands(g, bn):
    p = g["meshes"][0]["primitives"][0]
    uv, ix = acc(g, bn, p["attributes"]["TEXCOORD_0"]), acc(g, bn, p["indices"]).reshape(-1, 3)
    key = {}; rep = [key.setdefault((round(float(u), 5), round(float(v), 5)), len(key)) for u, v in uv]
    par = list(range(len(key)))
    def find(x):
        while par[x] != x: par[x] = par[par[x]]; x = par[x]
        return x
    for t in ix:
        for q in t[1:]: par[find(rep[q])] = find(rep[t[0]])
    out = {}
    for t in ix: out.setdefault(find(rep[t[0]]), []).append([tuple(uv[q] * N) for q in t])
    return list(out.values())

def raster(tris_list, grow):
    im = Image.new("L", (N, N)); d = ImageDraw.Draw(im)
    for ts in tris_list:
        for t in ts: d.polygon([(float(a), float(b)) for a, b in t], fill=255)
    return im.filter(ImageFilter.MaxFilter(grow)) if grow else im

def holding(isl, points):
    """the smallest piece whose box holds each point"""
    got = []
    for u, v in points:
        best = None
        for k, ts in enumerate(isl):
            a = np.array(ts).reshape(-1, 2) / N; lo, hi = a.min(0), a.max(0)
            if lo[0] <= u <= hi[0] and lo[1] <= v <= hi[1]:
                s = (hi - lo).prod()
                if best is None or s < best[0]: best = (s, k)
        if best: got.append(best[1])
    return sorted(set(got))

def lum(a): return a @ np.array([.299, .587, .114])

Y, X = np.mgrid[0:N, 0:N].astype(np.float32)
RNG = np.random.default_rng(58)
YARN = RNG.normal(0, 1, (N, N)).astype(np.float32)
def smooth(a, r): return np.asarray(Image.fromarray(np.clip(a * 32 + 128, 0, 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(r)), np.float32) / 32 - 4
SLUB = smooth(YARN, 1.2) * 3

def line(t, period, width):
    d = np.abs((t + period / 2) % period - period / 2)
    return np.clip(1 - np.maximum(0, d - width / 2), 0, 1)

# ---- the cloths: each gives a multiplier round 1 and, where it has one, a coloured thread over it ----
def twill(k): return 1 + k * np.where(((X + Y) % 4) < 2, 1, -1) + YARN * k * .5
def flannel(): return 1 + SLUB * .05 + YARN * .025
def herringbone(k): z = np.where((X // 16) % 2 < 1, X + Y, X - Y); return 1 + k * np.where((z % 6) < 3, 1, -1) + YARN * .02
def glen():
    a, b = (X % 88) < 44, (Y % 88) < 44
    fine = np.where((X % 4) < 2, 1, -1) * np.where((Y % 4) < 2, 1, -1)
    broad = np.where((X % 8) < 4, 1, -1) * np.where((Y % 8) < 4, 1, -1)
    return 1 + np.where(a & b, broad * .22, np.where(a | b, fine * .12, .05)) + YARN * .04

SUITS = [
    # id, body, cloth colour, weave, [thread colour, strength mask], shirt colour
    ("rise_2", "charcoal", (34, 42, 66), lambda: twill(.05), None, (236, 238, 242)),
    ("rise_3", "charcoal", (92, 95, 102), flannel, None, (238, 239, 242)),
    ("rise_4", "charcoal", (25, 32, 54), lambda: twill(.04), ((150, 160, 184), lambda: line(X, 26, 1.6) * (.42 + SLUB * .25)), (214, 226, 242)),
    ("rise_5", "check", (74, 79, 90), glen, ((96, 128, 178), lambda: np.maximum(line(X - 66, 88, 2), line(Y - 66, 88, 2)) * .24), (240, 240, 240)),
    ("rise_6", "check", (17, 23, 46), lambda: herringbone(.10), None, (242, 243, 246)),
    ("rise_7", "check", (16, 17, 21), lambda: herringbone(.06), ((186, 170, 138), lambda: line(X, 18, 1.1) * .5), (246, 246, 246)),
]

def main():
    os.makedirs(OUT, exist_ok=True)
    base = {}
    for name in ("charcoal", "check"):
        g, bn = read(name); v = g["bufferViews"][g["images"][0]["bufferView"]]
        src = Image.open(io.BytesIO(bn[v.get("byteOffset", 0):][:v["byteLength"]])).convert("RGB")
        a = np.asarray(src, np.float32); isl = islands(g, bn); tie = holding(isl, TIE[name]); skip = holding(isl, SKIP)
        L = lum(a); sat = a.max(2) - a.min(2)
        keep = (np.asarray(raster([isl[k] for k in tie + skip], 13)) > 0) | (Y > .851 * N)      # the bottom strip is hands, shoes and tie
        # the shirt is the pale or the purple cloth, the suit everything dark that is left
        pale = ((L > 74) if name == "charcoal" else ((a[..., 2] - a[..., 1]) > 18)).astype(np.uint8) * 255
        pale = np.maximum(pale, np.asarray(raster([isl[k] for k in holding(isl, SHIRT)], 9)))
        shirt = (np.asarray(Image.fromarray(pale).filter(ImageFilter.MedianFilter(5)).filter(ImageFilter.GaussianBlur(1)), np.float32) / 255) * ~keep
        cloth = (1 - shirt) * ~keep
        base[name] = (a, L, shirt, cloth)
        # the tie: its own folds, with the old pattern smoothed out of them
        tm = raster([isl[k] for k in tie], 9); b = np.asarray(src.filter(ImageFilter.GaussianBlur(14)).convert("L"), np.float32); m = np.asarray(tm) > 0
        f = b / max(1, np.median(b[m])); grey = np.clip(150 * np.clip(f, .45, 1.6) ** .7, 0, 255).astype(np.uint8)
        x0, y0, x1, y1 = tm.getbbox(); pic = Image.merge("LA", (Image.fromarray(grey), tm)).crop((x0, y0, x1, y1)); pic.save(os.path.join(OUT, "tie_%s.png" % name), optimize=True)
        print("tie", name, "pieces", tie, "box", (x0, y0, x1, y1), "left alone", skip)
    for sid, body, col, weave, thread, shirtc in SUITS:
        a, L, shirt, cloth = base[body]
        on = cloth > .9; med = np.median(L[on & (L > 12)])
        fold = np.clip(L / med, .12, 2.6) ** .62                          # old light and shade, softened: a dark cloth hid most of it
        c = np.array(col, np.float32)[None, None] * weave()[..., None]
        if thread: k = np.clip(thread[1](), 0, 1)[..., None]; c = c * (1 - k) + np.array(thread[0], np.float32) * k
        suit = c * fold[..., None]
        s_on = shirt > .9; sf = np.clip(L / np.percentile(L[s_on], 70), .45, 1.08) ** .8
        sh = np.array(shirtc, np.float32)[None, None] * sf[..., None]
        out = a * (1 - shirt - cloth)[..., None] + suit * cloth[..., None] + sh * shirt[..., None]
        Image.fromarray(np.clip(out, 0, 255).astype(np.uint8)).save(os.path.join(OUT, sid + ".jpg"), quality=86)
        print(sid, os.path.getsize(os.path.join(OUT, sid + ".jpg")) // 1024, "KB")

if __name__ == "__main__": main()
