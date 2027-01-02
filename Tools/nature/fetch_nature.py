#!/usr/bin/env python3
"""Fetch the countryside's CC0 photoscans from Poly Haven and pack them for the game.

    python3 Tools/nature/fetch_nature.py            (needs the internet, Pillow and numpy; models also need gltf-transform, GT=path)

Textures go to Web/art/nature/<name>.jpg, _nor.jpg and _rough.jpg (contact shadow from the AO map is pressed into the colour).
Models: the parts named under "keep" in sets.json become Web/props/nature_<name>.glb. report.json lists what each source held.
The cloud build is .github/workflows/nature.yml.
"""
import io, json, os, subprocess, tempfile, urllib.request
import numpy as np
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.join(HERE, "..", "..")
OUT = os.path.join(ROOT, "Web", "art", "nature")
UA = {"User-Agent": "game-asset-build/1.0"}
GT = os.environ.get("GT", "gltf-transform")

def get(url):
    with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=120) as r:
        return r.read()
def meta(i): return json.loads(get("https://api.polyhaven.com/files/" + i))
def image(node, res):
    n = node.get(res) or node.get("2k") or node.get("1k"); f = n.get("jpg") or n.get("png")
    return Image.open(io.BytesIO(get(f["url"])))

def texture(name, want):
    for i in want["ids"]:
        try: m = meta(i)
        except Exception as e: print("  no", i, e); continue
        if "Diffuse" in m and "nor_gl" in m: break
    else: raise SystemExit("nothing found for " + name)
    px = want["px"]; res = "2k" if px > 1024 else "1k"; S = (px, px)
    d = np.asarray(image(m["Diffuse"], res).convert("RGB").resize(S, Image.LANCZOS)).astype(np.float32)
    if "AO" in m:
        ao = np.asarray(image(m["AO"], res).convert("L").resize(S, Image.LANCZOS)).astype(np.float32) / 255
        d *= (0.45 + 0.55 * ao)[..., None]
    Image.fromarray(np.clip(d, 0, 255).astype(np.uint8)).save(os.path.join(OUT, name + ".jpg"), quality=86, optimize=True, progressive=True)
    image(m["nor_gl"], res).convert("RGB").resize(S, Image.LANCZOS).save(os.path.join(OUT, name + "_nor.jpg"), quality=88, optimize=True)
    r = m.get("Rough"); g = image(r, res).convert("L") if r else Image.new("L", S, 225)
    g.resize((1024, 1024), Image.LANCZOS).save(os.path.join(OUT, name + "_rough.jpg"), quality=80, optimize=True)
    return {"id": i, "what": want["what"], "mean": [round(float(x), 1) for x in d.reshape(-1, 3).mean(0)]}

def model(name, want):
    m = meta(want["id"]); g = m["gltf"]["1k"]["gltf"]; d = os.path.join(tempfile.gettempdir(), "nature", want["id"]); os.makedirs(d, exist_ok=True)
    main = os.path.join(d, os.path.basename(g["url"])); open(main, "wb").write(get(g["url"]))
    for rel, f in (g.get("include") or {}).items():
        p = os.path.join(d, rel); os.makedirs(os.path.dirname(p), exist_ok=True); open(p, "wb").write(get(f["url"]))
    j = json.load(open(main)); A = j["accessors"]
    parts = []
    for n in j["nodes"]:
        if "mesh" not in n: continue
        P = j["meshes"][n["mesh"]]["primitives"]; a = A[P[0]["attributes"]["POSITION"]]
        parts.append({"node": n.get("name"), "tris": sum(A[p["indices"]]["count"] // 3 for p in P), "mats": [j["materials"][p["material"]]["name"] for p in P if "material" in p], "min": a["min"], "max": a["max"]})
    rep = {"id": want["id"], "parts": parts}
    tris = sum(p["tris"] for p in parts); mid = os.path.join(d, "mid.glb")
    run = lambda *a: subprocess.run([GT, *map(str, a)], check=True, stdout=subprocess.DEVNULL)
    run("copy", main, mid); run("weld", mid, mid)
    ratio = min(1, want.get("tris", 24000) / max(1, tris))
    if ratio < 0.97: run("simplify", mid, mid, "--ratio", "%.4f" % ratio, "--error", want.get("error", 0.01))
    run("resize", mid, mid, "--width", 1024, "--height", 1024)
    out = os.path.join(ROOT, "Web", "props", "nature_" + name + ".glb"); run("prune", mid, out); rep["bytes"] = os.path.getsize(out)
    return rep

def main():
    os.makedirs(OUT, exist_ok=True); S = json.load(open(os.path.join(HERE, "sets.json"))); rep = {"textures": {}, "models": {}}
    for k, w in S["textures"].items(): rep["textures"][k] = texture(k, w); print(k, rep["textures"][k])
    for k, w in S["models"].items():
        try: rep["models"][k] = model(k, w); print(k, rep["models"][k].get("bytes"))
        except Exception as e: print("model", k, "FAILED", e); rep["models"][k] = {"id": w["id"], "error": str(e)[:300]}
    json.dump(rep, open(os.path.join(HERE, "report.json"), "w"), indent=1)
    with open(os.path.join(OUT, "LICENSE.txt"), "w") as f:
        f.write("Photoscans from Poly Haven (https://polyhaven.com), CC0 1.0 (public domain). Packed by Tools/nature/fetch_nature.py.\n")
        for k, v in rep["textures"].items(): f.write("%-12s %s - %s\n" % (k, v["id"], v["what"]))

main()
