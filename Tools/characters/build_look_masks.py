#!/usr/bin/env python3
"""Garment masks for the street cast (Web/people/real/looks): which part of each body's colour map is which piece of clothing.

Web/game/npc-look.js uses them to dye one body's clothes a different colour for every person who wears it. Per body texture:
  <body>.png   red = the outer top (jacket, tee, dress), green = trousers or skirt, blue = the shirt underneath, red + blue = the tie
  looks.json   the mean linear brightness of each of those, so a dye lands on the same shade whatever the cloth was before

Worked out from the model: every UV island is a garment piece (by the bones it hangs on), skin comes from the ORM map's blue channel,
and the outer layer is told from what is under it by colour.   python3 Tools/characters/build_look_masks.py [--preview out.png]
"""
import glob, io, json, os, struct, sys
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "../../Web/people/real")
OUT = os.path.join(ROOT, "looks")
S = 512


def glb(path):
    b = open(path, "rb").read()
    n = struct.unpack("<I", b[12:16])[0]
    return json.loads(b[20:20 + n]), b[20 + n + 8:]


def accessor(j, B, i):
    a = j["accessors"][i]; v = j["bufferViews"][a["bufferView"]]
    o = v.get("byteOffset", 0) + a.get("byteOffset", 0)
    t = np.dtype({5126: "<f4", 5123: "<u2", 5121: "u1", 5125: "<u4"}[a["componentType"]])
    c = {"SCALAR": 1, "VEC2": 2, "VEC3": 3, "VEC4": 4, "MAT4": 16}[a["type"]]
    st = v.get("byteStride") or c * t.itemsize
    return np.ndarray((a["count"], c), t, B, o, (st, t.itemsize)).copy()


def image(j, B, tex):
    v = j["bufferViews"][j["images"][j["textures"][tex]["source"]]["bufferView"]]
    o = v.get("byteOffset", 0)
    return Image.open(io.BytesIO(B[o:o + v["byteLength"]])).convert("RGB")


def lab(rgb):
    c = rgb / 255.0
    c = np.where(c > 0.04045, ((c + 0.055) / 1.055) ** 2.4, c / 12.92)
    xyz = c @ np.array([[0.4124, 0.2126, 0.0193], [0.3576, 0.7152, 0.1192], [0.1805, 0.0722, 0.9505]]) / np.array([0.9505, 1, 1.089])
    f = np.where(xyz > 0.008856, np.cbrt(xyz), 7.787 * xyz + 16 / 116)
    return np.stack([116 * f[..., 1] - 16, 500 * (f[..., 0] - f[..., 1]), 200 * (f[..., 1] - f[..., 2])], -1)


def build(path):
    j, B = glb(path)
    for p in j["meshes"][0]["primitives"]:
        m = j["materials"][p["material"]]
        if m["name"].endswith("_body"): break
    A = p["attributes"]
    uv = accessor(j, B, A["TEXCOORD_0"]).astype(float); J = accessor(j, B, A["JOINTS_0"]).astype(int); W = accessor(j, B, A["WEIGHTS_0"]).astype(float)
    if W.max() > 1.5: W /= W.sum(1, keepdims=True)
    tri = accessor(j, B, p["indices"]).reshape(-1, 3).astype(int)
    names = [j["nodes"][x]["name"] for x in j["skins"][0]["joints"]]

    def group(n):
        if "Finger" in n or "Hand" in n: return 3
        if "Foot" in n or "Toe" in n: return 2
        if "Thigh" in n or "Calf" in n or "Pelvis" in n: return 1
        return 0
    G = np.array([group(n) for n in names])
    vg = np.zeros((len(uv), 4))
    for k in range(4): np.add.at(vg, (np.arange(len(uv)), G[J[:, k]]), W[:, k])
    # islands: triangles joined through shared UV corners
    key = {}; rep = np.array([key.setdefault((round(a, 5), round(b, 5)), i) for i, (a, b) in enumerate(uv)])
    par = np.arange(len(uv))

    def find(a):
        while par[a] != a: par[a] = par[par[a]]; a = par[a]
        return a
    for t in tri:
        a, b, c = (find(rep[x]) for x in t); par[b] = a; par[find(c)] = find(a)
    isl = np.array([find(rep[i]) for i in range(len(uv))])
    area = np.abs(np.cross(np.c_[uv[tri[:, 1]] - uv[tri[:, 0]], np.zeros(len(tri))], np.c_[uv[tri[:, 2]] - uv[tri[:, 0]], np.zeros(len(tri))])[:, 2])
    cls = {}
    for r in set(isl[tri[:, 0]]):
        q = isl[tri[:, 0]] == r
        cls[r] = int(np.argmax((vg[tri[q]].mean(1) * area[q, None]).sum(0)))
    reg = Image.new("L", (S, S), 255); d = ImageDraw.Draw(reg)
    order = sorted(range(len(tri)), key=lambda i: -area[i])
    for i in order:
        pts = [(float(uv[v][0] % 1.0001 * S), float(uv[v][1] % 1.0001 * S)) for v in tri[i]]
        c = cls[isl[tri[i][0]]]; d.polygon(pts, fill=c, outline=c)
    reg = np.array(reg)
    pbr = m["pbrMetallicRoughness"]
    col = image(j, B, pbr["baseColorTexture"]["index"]).resize((S, S), Image.LANCZOS)
    skin = np.array(image(j, B, pbr["metallicRoughnessTexture"]["index"]).resize((S, S), Image.BILINEAR))[..., 2] / 255.0
    rgb = np.array(col).astype(float); L = lab(np.array(col.filter(ImageFilter.GaussianBlur(3))).astype(float))
    cloth = skin < 0.4
    if m["name"] == "m009_body": cloth |= reg == 0            # its beige waistcoat is close enough to skin to fool the mask
    if m["name"] == "f011_body": cloth[int(S * 0.85):] = False   # knee boots, not a skirt
    # the sides of a jacket or a shirt's hem hang on the hips, but are cut from the top's cloth
    rt = (reg == 0) & cloth; big = {}
    for r, c in cls.items():
        if c != 1: continue
        im2 = Image.new("L", (S, S), 0); d2 = ImageDraw.Draw(im2)
        for t in tri[isl[tri[:, 0]] == r]: d2.polygon([(float(uv[v][0] % 1.0001 * S), float(uv[v][1] % 1.0001 * S)) for v in t], fill=1, outline=1)
        big[r] = np.array(im2).astype(bool)
    if big and rt.any():
        most = max(big.values(), key=lambda q: q.sum()); mt, mb = np.median(L[rt], 0), np.median(L[most & cloth] if (most & cloth).any() else L[most], 0)
        for q in big.values():
            if q.sum() < 0.3 * most.sum():
                mq = np.median(L[q], 0)
                if np.linalg.norm(mq - mt) < np.linalg.norm(mq - mb): reg[q] = 0
    top, bot = (reg == 0) & cloth, (reg == 1) & cloth
    out = np.zeros((S, S, 3))
    if top.any():
        # the dominant colour of the top: the fullest cell of a coarse Lab histogram, refined
        q = L[top]; cell = np.round(q / [14, 12, 12]).astype(int); u, n = np.unique(cell, axis=0, return_counts=True)
        mid = np.median(q[(cell == u[n.argmax()]).all(1)], axis=0)
        for _ in range(4):
            dist = np.sqrt((((q - mid) * [0.75, 1, 1]) ** 2).sum(1)); mid = np.median(q[dist < 20], axis=0)
        dist = np.sqrt((((L - mid) * [0.75, 1, 1]) ** 2).sum(-1))
        k = np.clip((27 - dist) / 8, 0, 1) * top
        out[..., 0] = k; out[..., 2] = top - k
        # a tie: strongly coloured cloth that is neither
        chroma = np.hypot(L[..., 1], L[..., 2]); tie = (out[..., 2] > 0.5) & (chroma > 34) & (np.abs(L[..., 0] - mid[0]) < 45) & (L[..., 1] > 20)
        out[tie, 0] = 1
    out[..., 1] = bot
    im = Image.fromarray((out * 255).astype("uint8"))
    im = im.filter(ImageFilter.MedianFilter(3))
    # bleed the pieces over the empty space between islands, so the smaller mips stay clean
    a = np.array(im).astype(float); empty = reg == 255
    for _ in range(6):
        g = a.copy(); g[empty] = 0; w = (~empty).astype(float)
        s = sum(np.roll(g, r, (0, 1)) for r in ((0, 1), (0, -1), (1, 0), (-1, 0))); n = sum(np.roll(w, r, (0, 1)) for r in ((0, 1), (0, -1), (1, 0), (-1, 0)))
        fill = empty & (n > 0); a[fill] = s[fill] / n[fill, None]; empty = empty & ~fill
    im = Image.fromarray(a.astype("uint8")); im.save(os.path.join(OUT, m["name"] + ".png"), optimize=True)
    lin = np.where(rgb / 255 > 0.04045, ((rgb / 255 + 0.055) / 1.055) ** 2.4, rgb / 255 / 12.92) @ [0.2126, 0.7152, 0.0722]
    f = a / 255; mean = []
    for w in (f[..., 0] * (f[..., 2] < 0.5), f[..., 1], f[..., 2] * (f[..., 0] < 0.5)):
        w = w * (reg != 255); mean.append(round(float((lin * w).sum() / w.sum()), 4) if w.sum() > 60 else 0)
    return m["name"], mean, col, im


def main():
    os.makedirs(OUT, exist_ok=True)
    ix = json.load(open(os.path.join(ROOT, "index.json"))); info = {}; sheets = []; done = set()
    for e in ix["people"]:
        name, mean, col, im = (None,) * 4
        j, _ = glb(os.path.join(ROOT, e["file"])); body = next(m["name"] for m in j["materials"] if m["name"].endswith("_body"))
        if body in done: continue
        done.add(body); name, mean, col, im = build(os.path.join(ROOT, e["file"])); info[name] = mean; sheets.append((name, col, im)); print(name, mean)
    json.dump({"mean": info}, open(os.path.join(OUT, "looks.json"), "w"), indent=1)
    if "--preview" in sys.argv:
        s = 250; cols = 8; W = Image.new("RGB", (s * cols, s * 2 * ((len(sheets) + cols - 1) // cols)))
        for i, (n, c, m) in enumerate(sheets):
            x, y = i % cols * s, i // cols * s * 2; W.paste(c.resize((s, s)), (x, y)); W.paste(m.resize((s, s)), (x, y + s)); ImageDraw.Draw(W).text((x + 4, y + 4), n, fill=(255, 0, 0))
        W.save(sys.argv[sys.argv.index("--preview") + 1])


main()
