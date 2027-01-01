#!/usr/bin/env python3
"""The modelled clay pictures in the menus: one object per page, and the long skyline that slides behind them.

Everything is built here from simple shapes and rendered in Blender's Cycles, so it is ours, and it can be changed by changing numbers.

  uv venv --python 3.13 v && uv pip install --python v/bin/python bpy==5.3.1 pillow numpy
  v/bin/python Tools/brand/build_menu_art.py                     everything -> Web/art/menu/*.webp (about 20 minutes on 4 cores)
  v/bin/python Tools/brand/build_menu_art.py --only radio,phone --draft --out /tmp/x
"""
import argparse, math, os, random, sys
import bpy
from mathutils import Vector, Euler

ap = argparse.ArgumentParser()
ap.add_argument("--only", default=""); ap.add_argument("--draft", action="store_true")
ap.add_argument("--out", default=os.path.join(os.path.dirname(__file__), "../../Web/art/menu"))
A = ap.parse_args(); os.makedirs(A.out, exist_ok=True)

RED, CREAM, INK, CORAL, AMBER = "#e5392f", "#fbf1dc", "#2a2350", "#ff6b6b", "#ffb02e"
TEAL, BLUE, PINK, VIOLET, GREEN, SKY = "#17b5a8", "#2f6bff", "#ff5fa2", "#7a4dff", "#3fb56b", "#7cc8ff"
TAN, BROWN, WHITE, GREY = "#d98a4b", "#8a4a2c", "#fffaf0", "#8f93b0"


def lin(h):
    c = [int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)]
    return tuple((x / 12.92 if x <= .04045 else ((x + .055) / 1.055) ** 2.4) for x in c) + (1,)


MATS = {}
def clay(col, scale=1.0, emit=0.0):
    """Hand-pressed clay: matte, a little light inside it, soft lumps, and here and there the ridges of a fingertip."""
    k = (col, scale, emit)
    if k in MATS: return MATS[k]
    m = bpy.data.materials.new("clay" + col); m.use_nodes = True
    n, l = m.node_tree.nodes, m.node_tree.links; b = n["Principled BSDF"]
    b.inputs["Base Color"].default_value = lin(col); b.inputs["Roughness"].default_value = .52
    b.inputs["Subsurface Weight"].default_value = .12; b.inputs["Subsurface Radius"].default_value = (.12, .06, .04); b.inputs["Subsurface Scale"].default_value = .25
    b.inputs["Coat Weight"].default_value = .1; b.inputs["Coat Roughness"].default_value = .4
    if emit: b.inputs["Emission Color"].default_value = lin(col); b.inputs["Emission Strength"].default_value = emit
    tc = n.new("ShaderNodeTexCoord")
    lump = n.new("ShaderNodeTexNoise"); lump.inputs["Scale"].default_value = 3.2 * scale; lump.inputs["Detail"].default_value = 2
    fine = n.new("ShaderNodeTexNoise"); fine.inputs["Scale"].default_value = 26 * scale; fine.inputs["Detail"].default_value = 3
    wave = n.new("ShaderNodeTexWave"); wave.wave_type = "RINGS"; wave.inputs["Scale"].default_value = 9 * scale; wave.inputs["Distortion"].default_value = 3.5; wave.inputs["Detail"].default_value = 1
    spot = n.new("ShaderNodeTexNoise"); spot.inputs["Scale"].default_value = 1.9 * scale
    ramp = n.new("ShaderNodeValToRGB"); ramp.color_ramp.elements[0].position = .56; ramp.color_ramp.elements[1].position = .68
    mul = n.new("ShaderNodeMath"); mul.operation = "MULTIPLY"
    for t in (lump, fine, wave, spot): l.new(tc.outputs["Object"], t.inputs["Vector"])
    l.new(spot.outputs[0], ramp.inputs[0]); l.new(ramp.outputs[0], mul.inputs[0]); l.new(wave.outputs["Fac"], mul.inputs[1])
    prev = None
    for src, s, d in ((lump.outputs[0], .32, .12 / scale), (fine.outputs[0], .22, .022 / scale), (mul.outputs[0], .3, .016 / scale)):
        bp = n.new("ShaderNodeBump"); bp.inputs["Strength"].default_value = s; bp.inputs["Distance"].default_value = d
        l.new(src, bp.inputs["Height"])
        if prev: l.new(prev.outputs[0], bp.inputs["Normal"])
        prev = bp
    l.new(prev.outputs[0], b.inputs["Normal"])
    MATS[k] = m; return m


PARENT = None
def done(o, col, bevel=.08, lump=0.0, seg=4, mat=None):
    o.data.materials.clear(); o.data.materials.append(mat or clay(col, SCALE))
    if bevel:
        m = o.modifiers.new("b", "BEVEL"); m.width = bevel; m.segments = seg; m.limit_method = "ANGLE"; m.angle_limit = math.radians(40)
    if lump:
        s = o.modifiers.new("s", "SUBSURF"); s.levels = s.render_levels = 2; s.subdivision_type = "SIMPLE"
        t = bpy.data.textures.new("c", "CLOUDS"); t.noise_scale = .9
        d = o.modifiers.new("d", "DISPLACE"); d.texture = t; d.strength = lump; d.texture_coords = "GLOBAL"
    for p in o.data.polygons: p.use_smooth = True
    if PARENT: o.parent = PARENT
    return o

def box(x, y, z, sx, sy, sz, col, r=.08, rot=(0, 0, 0), lump=0.0):
    bpy.ops.mesh.primitive_cube_add(size=1, location=(x, y, z), rotation=rot); o = bpy.context.object
    o.scale = (sx, sy, sz); bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    return done(o, col, min(r, .49 * min(sx, sy, sz)), lump)

def cyl(x, y, z, r, h, col, b=.06, rot=(0, 0, 0), r2=None, v=64):
    bpy.ops.mesh.primitive_cone_add(vertices=v, radius1=r, radius2=r if r2 is None else r2, depth=h, location=(x, y, z), rotation=rot)
    return done(bpy.context.object, col, min(b, .45 * h, .45 * r))

def ball(x, y, z, r, col, s=(1, 1, 1), lump=0.0):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=48, ring_count=24, radius=r, location=(x, y, z)); o = bpy.context.object; o.scale = s
    return done(o, col, 0, lump)

def ring(x, y, z, R, r, col, rot=(0, 0, 0)):
    bpy.ops.mesh.primitive_torus_add(major_radius=R, minor_radius=r, major_segments=72, minor_segments=20, location=(x, y, z), rotation=rot)
    return done(bpy.context.object, col, 0)

def tube(pts, r, col, closed=False):
    cu = bpy.data.curves.new("t", "CURVE"); cu.dimensions = "3D"; cu.bevel_depth = r; cu.bevel_resolution = 6; cu.use_fill_caps = True
    s = cu.splines.new("NURBS"); s.points.add(len(pts) - 1)
    for p, q in zip(s.points, pts): p.co = (*q, 1)
    s.use_endpoint_u = True; s.order_u = 3; s.use_cyclic_u = closed
    o = bpy.data.objects.new("t", cu); bpy.context.collection.objects.link(o); o.data.materials.append(clay(col, SCALE))
    if PARENT: o.parent = PARENT
    for q in (pts[0], pts[-1]):
        if not closed: ball(*q, r, col)
    return o

def slab(pts, depth, col, bevel=.06, loc=(0, 0, 0), rot=(0, 0, 0)):
    """A flat shape cut from rolled clay: points in x, z, thick in y."""
    me = bpy.data.meshes.new("p"); n = len(pts)
    v = [(x, -depth / 2, z) for x, z in pts] + [(x, depth / 2, z) for x, z in pts]
    f = [list(range(n)), list(range(2 * n - 1, n - 1, -1))] + [[i, i + n, (i + 1) % n + n, (i + 1) % n] for i in range(n)]
    me.from_pydata(v, [], f); me.update()
    import bmesh
    bm = bmesh.new(); bm.from_mesh(me); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bm.to_mesh(me); bm.free()
    o = bpy.data.objects.new("p", me); bpy.context.collection.objects.link(o); o.location = loc; o.rotation_euler = rot
    return done(o, col, bevel)

def roundrect(w, h, r, n=10):
    out = []
    for cx, cz, a0 in ((w / 2 - r, h / 2 - r, 0), (-w / 2 + r, h / 2 - r, 90), (-w / 2 + r, -h / 2 + r, 180), (w / 2 - r, -h / 2 + r, 270)):
        for i in range(n + 1):
            a = math.radians(a0 + 90 * i / n); out.append((cx + r * math.cos(a), cz + r * math.sin(a)))
    return out

def star(R, r, n=5):
    return [((R if i % 2 == 0 else r) * math.sin(math.pi * i / n), (R if i % 2 == 0 else r) * math.cos(math.pi * i / n)) for i in range(2 * n)]


# ---- the objects: each fits in about 4 x 4, faces -y ------------------------------------------------------------------------------
X90 = (math.pi / 2, 0, 0)
def a_map():
    cols = [GREEN, SKY, GREEN, "#8ed36b"]
    for i in range(4):
        t = math.radians(24 if i % 2 == 0 else -24)
        box(-1.44 + i * .96, 0, 0, 1.06, .16, 2.9, [CREAM, WHITE][i % 2], .07, (0, 0, t))
        box(-1.44 + i * .96 + (.1 * math.sin(t)), -.1, 0, .92, .08, 2.6, cols[i], .04, (0, 0, t))
    tube([(-1.8, -.35, -.8), (-1.1, -.42, -.2), (-.4, -.36, -.6), (.3, -.42, .1), (.9, -.45, .2)], .1, AMBER)
    ball(.9, -.75, 1.35, .62, RED); cyl(.9, -.75, .68, .03, 1.15, RED, .01, (0, 0, 0), .5); ball(.9, -1.28, 1.38, .24, CREAM)

def a_game():
    slab(roundrect(3.4, 1.7, .8), .8, VIOLET, .28, (0, 0, .1))
    for s in (-1, 1): ball(s * 1.35, 0, -.62, .68, VIOLET, (.82, .72, 1.25))
    box(-.95, -.5, .25, .9, .3, .3, CREAM, .1); box(-.95, -.5, .25, .3, .3, .9, CREAM, .1)
    for x, z, c in ((.95, .58, AMBER), (1.3, .25, RED), (.6, .25, TEAL), (.95, -.08, PINK)): ball(x, -.45, z, .2, c, (1, .8, 1))
    for s in (-1, 1): cyl(s * .48, -.55, -.5, .3, .36, INK, .1, X90); ball(s * .48, -.75, -.5, .24, GREY, (1, .5, 1))
    for s in (-1, 1): box(s * 1.05, .1, 1.0, .8, .5, .3, AMBER, .12)

def a_info():
    box(0, .1, 0, 2.7, .7, 3.5, TEAL, .16); box(.12, .1, 0, 2.6, .5, 3.28, CREAM, .08); box(0, -.28, 0, 2.7, .16, 3.5, TEAL, .08); box(-1.28, .08, 0, .3, .78, 3.5, "#0f8f86", .14)
    box(.75, -.3, 1.3, .36, .2, 1.3, RED, .05)
    # the mountain on the cover, and the sun behind it
    cyl(.12, -.4, .45, .68, .12, AMBER, .05, X90)
    slab([(-1.05, -.9), (-.18, .55), (.05, .62), (.28, .55), (1.15, -.9)], .2, INK, .06, (.08, -.42, .0)); slab([(-.42, .16), (-.18, .55), (.05, .62), (.28, .55), (.5, .18), (.24, .28), (.05, .1), (-.16, .28)], .24, WHITE, .05, (.08, -.44, .0))
    box(.08, -.4, -1.25, 1.5, .14, .2, CREAM, .07)

def a_stats():
    for i, (h, c) in enumerate(((1.1, SKY), (1.8, TEAL), (2.5, AMBER))): box(-1.35 + i * 1.05, 0, -1.6 + h / 2, .84, .84, h, c, .18)
    box(0, 0, -1.72, 3.9, 1.3, .3, INK, .13)
    slab(star(.78, .36), .4, CORAL, .12, (.75, -.05, 1.75), (0, math.radians(10), 0))
    tube([(-1.75, -.62, -.3), (-1.0, -.66, .15), (-.35, -.62, .1), (.4, -.64, .75), (1.2, -.62, 1.0)], .09, PINK)
    for i, (r, h) in enumerate(((.42, 0), (.42, .22), (.42, .44))): cyl(1.72 + .04 * (i % 2), -.35, -1.46 + h, r, .2, AMBER, .07)

def a_items():
    box(0, 0, -.2, 3.7, 1.15, 2.5, TAN, .3); box(0, -.06, .28, 3.78, 1.2, 1.0, BROWN, .22)
    for s in (-1, 1): box(s * .98, -.62, -.18, .42, .18, .62, AMBER, .09); ball(s * .98, -.74, -.3, .08, INK)
    tube([(-.75, 0, 1.0), (-.75, 0, 1.62), (0, 0, 1.72), (.75, 0, 1.62), (.75, 0, 1.0)], .15, BROWN)
    # the tie caught in the lid
    slab([(-.2, .25), (.2, .25), (.3, -.95), (0, -1.3), (-.3, -.95)], .14, RED, .05, (.05, -.72, .35), (0, math.radians(-4), 0))
    for z in (-.05, -.4): box(.05 - (z + .05) * .05, -.8, z, .42, .03, .1, "#ff8a7a", .01, (0, math.radians(24), 0))

def a_phone():
    slab(roundrect(2.15, 4.0, .42), .42, INK, .13); slab(roundrect(1.86, 3.68, .3), .1, "#3b2f86", .03, (0, -.22, 0))
    c = [CORAL, AMBER, TEAL, GREEN, SKY, PINK, VIOLET, CREAM, BLUE]
    for i in range(9): slab(roundrect(.46, .46, .13, 6), .17, c[i], .05, (-.58 + (i % 3) * .58, -.3, .78 - (i // 3) * .62))
    box(0, -.3, -1.45, 1.55, .15, .46, "#6a5cd6", .15)
    for i, k in enumerate((GREEN, CREAM, RED)): slab(roundrect(.32, .32, .1, 6), .14, k, .04, (-.46 + i * .46, -.4, -1.45))
    box(0, -.28, 1.55, .6, .1, .15, "#120e2c", .05)
    # a message leaving it
    slab(roundrect(1.25, .84, .32), .32, GREEN, .11, (1.25, -.55, 1.3)); slab([(-.2, .2), (.25, .2), (-.22, -.3)], .26, GREEN, .06, (.95, -.55, .82))
    for i in range(3): ball(.93 + i * .32, -.74, 1.3, .1, WHITE)

def a_radio():
    box(0, 0, -.35, 3.8, 1.2, 2.35, CORAL, .42); box(0, -.5, -.35, 3.4, .34, 1.95, CREAM, .26)
    cyl(-.85, -.68, -.4, .74, .2, INK, .08, X90)
    for a in range(0, 360, 60): ball(-.85 + .42 * math.cos(math.radians(a)), -.8, -.4 + .42 * math.sin(math.radians(a)), .09, GREY)
    ball(-.85, -.8, -.4, .1, GREY)
    box(.9, -.68, .12, 1.35, .14, .5, TEAL, .1); box(1.1, -.78, .12, .07, .08, .46, RED, .02)
    for x, c in ((.5, AMBER), (1.3, VIOLET)): cyl(x, -.74, -.78, .29, .28, c, .09, X90); box(x, -.92, -.68, .07, .08, .2, CREAM, .02)
    tube([(-1.3, 0, .8), (-1.25, 0, 1.45), (0, 0, 1.55), (1.25, 0, 1.45), (1.3, 0, .8)], .13, "#d94a4a")
    cyl(1.62, .25, 1.35, .06, 1.3, GREY, .02, (0, math.radians(18), 0)); ball(1.83, .25, 2.0, .16, AMBER)

def a_settings():
    def gear(R, n, col, loc, hub):
        pts = []
        for i in range(n):
            for da, r in ((-.30, .8), (-.20, 1), (.20, 1), (.30, .8)):
                a = 2 * math.pi * (i + da) / n; pts.append((R * r * math.cos(a), R * r * math.sin(a)))
        slab(pts, .6, col, .13, loc); ring(loc[0], loc[1] - .28, loc[2], R * .46, R * .12, hub, X90); cyl(loc[0], loc[1] - .3, loc[2], R * .2, .24, hub, .07, X90, v=6)
    gear(1.55, 9, BLUE, (-.45, 0, .2), SKY); gear(.92, 7, AMBER, (1.42, -.1, -1.1), CREAM); gear(.66, 6, PINK, (1.32, .05, 1.35), WHITE)

def a_start():     # new game: the tie
    slab([(-.42, .5), (.42, .5), (.3, -.28), (-.3, -.28)], .55, RED, .15, (0, -.1, 1.45)); slab([(-.3, 1.3), (.3, 1.3), (.72, -1.3), (0, -2.0), (-.72, -1.3)], .42, RED, .13, (0, 0, -.1))
    for z in (.55, -.25, -1.05): box(.0, -.2, z, .95 - (z + 1.05) * .22, .12, .22, CREAM, .05, (0, math.radians(26), 0))

def a_resume():    # carry on: the commuter train
    box(0, 0, .1, 2.4, 2.6, 2.7, CREAM, .5); box(0, -1.2, .62, 1.95, .34, 1.05, INK, .2); box(0, -1.28, -.42, 2.44, .2, .42, GREEN, .08)
    for s in (-1, 1): ball(s * .78, -1.36, -.85, .17, AMBER); box(s * .5, -1.39, .62, .8, .06, .82, SKY, .12); box(s * .75, -.2, -1.48, .4, 1.9, .5, GREY, .15)
    box(0, -1.35, 1.25, .95, .12, .26, AMBER, .06); box(0, 0, 1.62, 1.3, 1.7, .3, GREY, .12)
    for s in (-1, 1): box(s * .8, 0, -1.78, .16, 3.4, .14, INK, .05)

def a_quit():      # the door, open
    box(0, .25, 0, 2.7, .5, 3.9, INK, .16); box(0, 0, -.06, 2.1, .2, 3.45, AMBER, .06)
    box(-.55, -.72, -.06, 2.0, .24, 3.4, TEAL, .1, (0, 0, math.radians(-52)))
    for z in (.72, -.85): box(-.62, -.84, z, 1.2, .14, 1.05, "#0f8f86", .08, (0, 0, math.radians(-52)))
    ball(.0, -1.55, -.1, .15, AMBER)

ICONS = {"map": a_map, "game": a_game, "info": a_info, "stats": a_stats, "items": a_items, "phone": a_phone, "radio": a_radio, "settings": a_settings, "start": a_start, "resume": a_resume, "quit": a_quit}
TURN = {"phone": (-6, 24, -8), "items": (8, 22, 3), "info": (4, 24, -6), "map": (8, 12, -4), "start": (4, 24, 10), "resume": (10, 34, 0), "quit": (4, 18, 0), "settings": (6, 24, 0)}


# ---- the skyline: seven districts of Tokonto on one long table of clay --------------------------------------------------------------
W = 56.0        # wide, x from -28 to 28
def skyline():
    R = random.Random(11)
    walls = ["#ff8f6b", "#ffc46b", "#fbe3bd", "#7fd6c8", "#8fb4ff", "#c79bff", "#ff9cc2", "#f7f0e0"]
    def hill(x, y, w, h, c, d=5): ball(x, y, 0, 1, c, (w, d, h), .0)
    for i, (x, w, h, c) in enumerate(((-26, 9, 3.4, "#5a4fc0"), (-15, 8, 2.6, "#4d57c9"), (-3, 9, 3.0, "#5a4fc0"), (10, 9, 2.7, "#4d57c9"), (22, 10, 3.5, "#5a4fc0"))): hill(x, 13, w, h, c)
    # the mountain over Mizuho
    cyl(-17, 11, 2.9, 6.4, 7.4, "#6d62d8", .3, r2=.9); cyl(-17, 11, 5.5, 2.5, 2.5, WHITE, .2, r2=.95)
    for i in range(34):                                                                            # far towers, in the haze
        x = -10.5 + i * 1.02 + R.uniform(-.2, .2); h = R.uniform(2.6, 6.4) * (1.15 if abs(x) < 7 else .8); w = R.uniform(.8, 1.3)
        box(x, 9.5 + R.uniform(-1, 1), h / 2, w, 1, h, R.choice(["#7a6be0", "#6c63d8", "#8a72e6", "#6f7be6"]), .12)
        if R.random() < .4: box(x, 9.5, h + .3, w * .5, .6, .6, "#8a72e6", .08)
    box(0, 3, -.35, W + 14, 17, .7, "#6fbf73", .3)
    box(0, -3.2, -.2, W + 14, 3.0, .72, "#4a4580", .15)                                           # the road
    for i in range(36): box(-W / 2 - 4 + i * 1.8, -3.2, .17, .8, .12, .05, CREAM, .02)
    def tree(x, y, s=1, c=None):
        cyl(x, y, .4 * s, .1 * s, .9 * s, BROWN, .03)
        for dx, dz, r in ((0, 1.25, .58), (-.32, .95, .42), (.34, 1.0, .4)): ball(x + dx * s, y - .05, dz * s, r * s, c or R.choice(["#3fae6a", "#58c27d", "#2f9a63"]))
    def sakura(x, y, s=1): tree(x, y, s, R.choice(["#ff9cc2", "#ffb3d1"]))
    def block(x, y, w, d, h, c, win=CREAM):
        box(x, y, h / 2, w, d, h, c, .14)
        nx, nz = max(1, int(w / .5)), max(1, int((h - .5) / .62))
        for i in range(nx):
            for j in range(nz):
                lit = R.random() < .45
                o = box(x + (i - (nx - 1) / 2) * w / (nx + .15), y - d / 2, .62 + j * .62, .25, .1, .3, AMBER if lit else win, .04)
                if lit: o.data.materials[0] = clay("#ffcf6a", SCALE, .6)
        if R.random() < .5: cyl(x + w * .2, y, h + .22, .2, .46, GREY, .06)
        else: box(x - w * .15, y, h + .12, w * .42, d * .4, .26, WHITE, .06)
    def house(x, y, c, r):
        box(x, y, .55, 1.3, 1.2, 1.1, c, .1); slab([(-.95, 0), (0, .78), (.95, 0)], 1.55, r, .1, (x, y, 1.05)); box(x - .28, y - .6, .35, .3, .1, .68, BROWN, .04)
        o = box(x + .3, y - .6, .62, .36, .1, .36, AMBER, .04); o.data.materials[0] = clay("#ffcf6a", SCALE, .6)
    def shop(x, y, c, a1, a2):
        box(x, y, .9, 1.9, 1.3, 1.8, c, .14); o = box(x, y - .65, .62, 1.4, .1, .75, AMBER, .06); o.data.materials[0] = clay("#ffdf9a", SCALE, .35)
        for i in range(6): box(x - .8 + i * .32, y - .9, 1.22, .33, .6, .14, [a1, a2][i % 2], .05, (math.radians(24), 0, 0))
        box(x, y - .68, 1.62, 1.3, .16, .3, a1, .08)
    busy = []
    # west to east: 1 Mizuho village
    for x, c, r in ((-26.5, CREAM, RED), (-24.6, "#ffc46b", INK), (-22.5, "#8fd6c8", "#c2503f"), (-20.6, WHITE, TEAL), (-18.2, "#ffb3a0", INK)): house(x, 0, c, r)
    for x in (-27.6, -23.5, -19.4): sakura(x, -.8, .9)
    for x in (-25.5, -21.5, -17): sakura(x, 2.6, 1.3)
    # torii and a pine
    for s in (-1, 1): cyl(-15.4 + s * .8, -.6, 1.15, .15, 2.3, RED, .05)
    box(-15.4, -.6, 2.35, 2.7, .34, .26, RED, .1); box(-15.4, -.6, 1.85, 2.0, .2, .18, RED, .06); tree(-13.6, .6, 1.25); tree(-16.9, .2, 1.0)
    # 2 shops
    shop(-11.7, -.5, "#7fd6c8", RED, WHITE); shop(-9.5, -.5, "#ffc46b", BLUE, WHITE); shop(-7.3, -.5, "#ff9cc2", TEAL, WHITE)
    for x, h, w in ((-12.2, 3.6, 1.7), (-10.2, 4.8, 1.5), (-8.2, 4.0, 1.9), (-6.0, 5.4, 1.5)): block(x, 2.6, w, 1.5, h, R.choice(walls))
    # 3 downtown and SOTI tower
    for x, h, w in ((-4.2, 4.2, 1.5), (-2.4, 6.2, 1.6), (2.9, 5.4, 1.7), (4.8, 6.9, 1.5), (6.6, 4.4, 1.7)): block(x, 1.4, w, 1.6, h, R.choice(walls))
    for z, w, c in ((1.5, 2.3, BLUE), (4.2, 1.95, "#4d83ff"), (6.7, 1.55, "#6f9cff"), (8.6, 1.1, SKY)): box(.25, 1.2, z, w, w, 2.9 if z < 8 else 1.5, c, .2)
    for z in [.8 + .62 * i for i in range(13)]:
        o = box(.25, 1.2 - (1.17 if z < 2.9 else .99 if z < 5.6 else .79), z, 1.5 if z < 5.6 else 1.1, .1, .22, AMBER, .05); o.data.materials[0] = clay("#ffdf9a", SCALE, .4)
    cyl(.25, 1.2, 10.1, .1, 1.8, CREAM, .04); ball(.25, 1.2, 11.1, .2, RED)
    shop(-2.9, -1.0, "#c79bff", AMBER, WHITE); shop(3.6, -1.0, "#fbe3bd", RED, WHITE)
    # 4 the big wheel and the bay
    ring(11.6, 2, 4.2, 3.1, .16, PINK, X90); ring(11.6, 2.5, 4.2, 3.1, .16, PINK, X90); cyl(11.6, 2.2, 4.2, .35, .9, AMBER, .1, X90)
    for i in range(12):
        a = math.radians(i * 30 + 9); cx, cz = 11.6 + 3.1 * math.cos(a), 4.2 + 3.1 * math.sin(a)
        o = cyl((11.6 + cx) / 2, 2.25, (4.2 + cz) / 2, .05, 3.0, CREAM, .01, (0, math.pi / 2 - a, 0)); ball(cx, 1.9, cz - .28, .36, [CORAL, AMBER, TEAL, SKY, VIOLET, GREEN][i % 6], (1, .9, .92))
    for s in (-1, 1): tube([(11.6, 1.7, 4.2), (11.6 + s * .9, 1.6, 2.1), (11.6 + s * 1.6, 1.5, 0)], .15, WHITE)
    for x in (9.0, 14.3): tree(x, -.4, 1.1)
    # 5 the castle
    box(18, 1.6, .55, 4.2, 3, 1.1, GREY, .25)
    for z, w in ((1.75, 3.2), (3.15, 2.4), (4.35, 1.6)):
        box(18, 1.6, z, w * .82, w * .66, 1.1, WHITE, .1); slab([(-w * .66, 0), (-w * .42, .42), (w * .42, .42), (w * .66, 0)], w * .95, "#2d8f86", .09, (18, 1.6, z + .42))
        for i in (-1, 0, 1): box(18 + i * w * .24, 1.6 - w * .33, z - .05, .2, .1, .42, INK, .04)
    slab([(-.75, 0), (0, .8), (.75, 0)], 1.5, "#2d8f86", .09, (18, 1.6, 5.15)); 
    for s in (-1, 1): ball(18 + s * .55, .9, 5.95 - .25, .14, AMBER)
    for x in (15.6, 20.6, 21.6): sakura(x, -.5, 1.15)
    # 6 harbour: cranes, boxes, windmills
    for x in (24, 27.3):
        for s in (-1, 1): box(x + s * .6, 1, 1.9, .24, .6, 3.8, RED, .07)
        box(x - .5, 1, 3.9, 4.0, .5, .36, RED, .1); box(x + .6, 1, 4.5, .24, .4, 1.3, RED, .07); cyl(x - 1.9, 1, 3.0, .04, 1.6, INK, .01)
    for i in range(9): box(22.5 + (i % 5) * 1.25, -.9 + .1 * (i % 2), .36 + .68 * (i // 5), 1.15, .7, .64, [TEAL, AMBER, CORAL, BLUE, VIOLET][(i * 3) % 5], .07)
    # the viaduct and its train, right across
    for i in range(20): box(-W / 2 - 2 + i * 3.1, 5.2, 1.3, .6, .9, 2.6, "#e9dcc6", .14)
    box(0, 5.2, 2.75, W + 14, 1.5, .4, "#f4e9d4", .12)
    for i in range(6):
        box(-13.2 + i * 2.75, 5.0, 3.6, 2.62, 1.1, 1.15, WHITE, .24); box(-13.2 + i * 2.75, 4.46, 3.3, 2.5, .1, .2, GREEN, .05)
        for j in range(3): box(-14 + i * 2.75 + j * .8, 4.46, 3.78, .52, .1, .4, INK, .07)
    # cars
    def car(x, y, c, t=False):
        box(x, y, .5, 1.5, .72, .42, c, .17); box(x - .05, y, .82, .86, .62, .4, c, .16); box(x - .05, y - .29, .84, .7, .08, .24, SKY, .05)
        for s in (-1, 1): cyl(x + s * .45, y - .33, .33, .19, .14, INK, .05, X90); cyl(x + s * .45, y - .4, .33, .08, .06, CREAM, .02, X90)
        if t: box(x - .05, y, 1.08, .3, .2, .14, AMBER, .05)
    for i, x in enumerate((-25.2, -20.3, -14.2, -10.1, -5.6, -1.2, 1.9, 6.6, 9.8, 13.2, 16.4, 20.4, 25.6)): car(x, -3.75 if i % 2 else -2.75, [CORAL, CREAM, TEAL, AMBER, BLUE, PINK, GREEN][i % 7], i % 3 == 0)
    for i in range(13):
        x = -27 + i * 4.4; cyl(x, -1.55, 1.15, .055, 2.3, INK, .02); box(x + .22, -1.55, 2.3, .6, .12, .1, INK, .04); o = ball(x + .46, -1.55, 2.18, .15, AMBER); o.data.materials[0] = clay("#ffe0a0", SCALE, 3)
    for i in range(16): tree(-27 + i * 3.6 + R.uniform(-.6, .6), 7.5 + R.uniform(-.5, 1.5), 1.5)
    for i, x in enumerate((-22.2, -12.9, -6.2, 1.9, 8.2, 15.1, 19.6)):                                # people
        c = [RED, TEAL, AMBER, INK, PINK, BLUE, VIOLET][i]; cyl(x, -1.3, .45, .17, .62, c, .1, r2=.12); ball(x, -1.3, .93, .17, "#f0b48c"); ball(x, -1.26, 1.0, .165, INK, (1.02, 1, .8))
    # clouds
    for x, z, s in ((-23.5, 8.6, 1.1), (-9, 9.0, .9), (7.4, 9.5, 1.15), (15.5, 8.3, .9), (24.8, 8.7, 1.1)):
        for dx, dz, r in ((0, 0, .9), (-1, -.2, .62), (1, -.15, .7), (.45, .42, .62), (-1.75, -.35, .36)): ball(x + dx * s, 9, z + dz * s, r * s, WHITE, (1, .6, .78))


# ---- light, camera, render ------------------------------------------------------------------------------------------------------------
def area(loc, at, size, power, col):
    d = bpy.data.lights.new("a", "AREA"); d.size = size; d.energy = power; d.color = lin(col)[:3]
    o = bpy.data.objects.new("a", d); o.location = loc; o.rotation_euler = (Vector(at) - Vector(loc)).to_track_quat("-Z", "Y").to_euler(); bpy.context.collection.objects.link(o)

def shoot(name, w, h, samples):
    s = bpy.context.scene; s.render.engine = "CYCLES"; s.cycles.device = "CPU"; s.cycles.samples = samples; s.cycles.use_denoising = True; s.cycles.max_bounces = 5
    s.render.film_transparent = True; s.render.resolution_x = w; s.render.resolution_y = h; s.render.resolution_percentage = 100
    s.view_settings.view_transform = "Standard"; s.view_settings.look = "None"; s.render.image_settings.file_format = "PNG"; s.render.image_settings.color_mode = "RGBA"
    png = os.path.join(A.out, "_" + name + ".png"); s.render.filepath = png; bpy.ops.render.render(write_still=True)
    from PIL import Image
    im = Image.open(png).convert("RGBA")
    if name != "skyline":
        b = im.getbbox(); m = max(b[2] - b[0], b[3] - b[1]) + 8; cx, cy = (b[0] + b[2]) // 2, (b[1] + b[3]) // 2
        im = im.crop((cx - m // 2, cy - m // 2, cx + m // 2, cy + m // 2))
        im.resize((720, 720), Image.LANCZOS).save(os.path.join(A.out, name + ".webp"), quality=86, method=6)
        im.resize((112, 112), Image.LANCZOS).save(os.path.join(A.out, name + "-s.webp"), quality=90, method=6)
    else: im.save(os.path.join(A.out, name + ".webp"), quality=84, method=6)
    os.remove(png); print("made", name, im.size, flush=True)

def fresh():
    global MATS
    bpy.ops.wm.read_factory_settings(use_empty=True); MATS = {}
    w = bpy.data.worlds.new("w"); bpy.context.scene.world = w; w.use_nodes = True; w.node_tree.nodes["Background"].inputs[0].default_value = lin("#a9a0ff"); return w

SCALE = 1.0
want = [x for x in A.only.split(",") if x] or list(ICONS) + ["skyline"]
for name in want:
    w = fresh(); PARENT = None
    cam = bpy.data.objects.new("cam", bpy.data.cameras.new("cam")); bpy.context.collection.objects.link(cam); bpy.context.scene.camera = cam
    if name == "skyline":
        SCALE = .8; w.node_tree.nodes["Background"].inputs[1].default_value = .55
        skyline()
        cam.data.type = "ORTHO"; cam.data.ortho_scale = W; cam.location = (0, -40, 10.2); cam.rotation_euler = (math.radians(83), 0, 0); cam.data.clip_end = 200
        H = 13.0; n = 1400 if A.draft else 4200
        s = bpy.data.lights.new("s", "SUN"); s.energy = 3.4; s.angle = .12; s.color = lin("#ffc79a")[:3]; o = bpy.data.objects.new("s", s); o.rotation_euler = (math.radians(52), math.radians(-38), 0); bpy.context.collection.objects.link(o)
        s = bpy.data.lights.new("r", "SUN"); s.energy = 1.1; s.angle = .5; s.color = lin("#ff7fc0")[:3]; o = bpy.data.objects.new("r", s); o.rotation_euler = (math.radians(70), math.radians(60), 0); bpy.context.collection.objects.link(o)
        shoot(name, n, int(n * H / W), 16 if A.draft else 32)
    else:
        SCALE = 1.0; w.node_tree.nodes["Background"].inputs[1].default_value = .6
        PARENT = None
        ICONS[name]()
        e = bpy.data.objects.new("turn", None); bpy.context.collection.objects.link(e)
        for o in list(bpy.context.scene.objects):
            if o.type in ("MESH", "CURVE") and not o.parent: o.parent = e
        t = TURN.get(name, (8, 24, 0)); e.rotation_euler = Euler([math.radians(t[0]), math.radians(t[2]), math.radians(-t[1])])
        cam.location = (0, -15, 2.2); cam.rotation_euler = (math.radians(82), 0, 0); cam.data.lens = 98
        area((-5, -7, 8), (0, 0, 0), 5, 900, "#fff0dc"); area((7, 3, 3), (0, 0, 0), 4, 800, "#ff6fb5"); area((-7, 4, -2), (0, 0, 0), 4, 500, "#4f8dff"); area((3, -9, -3), (0, 0, 0), 6, 130, "#ffd9a8")
        n = 420 if A.draft else 960
        shoot(name, n, n, 24 if A.draft else 88)
