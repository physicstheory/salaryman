// ---- Building exteriors: every city building is designed, not stamped (2027-01-01) ------------------------------------------------------
// Duncan: "make building exteriors look nice and more realistic". Offices, apartment blocks, shop buildings, civic halls and glass
// towers used to share five pictures of a wall, one per kind, so a shopping street was one orange brick repeated. Now each building gets
// a design of its own, worked out from where it stands:
//
//   kind       ribbon-window office, punched windows, precast grid, glass curtain wall, balconied flats, pencil building over a shop...
//   cladding   small glazed tile, long border tile, stone panels, board-marked concrete, brick, metal and ALC panels, painted render,
//              in the muted colours a Tokyo street really has
//   party wall a side built up against its neighbour has no windows in it: a blank ALC or concrete wall, as in the real city
//
// Far away a building is one instanced box whose walls are worked out per pixel from that design (bays, storeys, frames, rooms behind the
// glass, tile joints). Every edge is averaged over the pixel it falls in, so a tower does not shimmer. Close up (DETAIL in konto.html) the
// same design is built in front of it: piers, spandrels, sills, balconies, fins, parapets, standing 20 cm proud of the glass, which is what
// gives the windows their depth. Both read one layout, so nothing moves when one takes over from the other.
//
// Walls here are not clay (CLAY_OFF): straight edges, real glass. One material for all of them, three small shared maps, in place of four
// 2K sets. Needs WebGL2; without it, or with ?exteriors=0, the old facades are used. Console: EXTERIORS.report().
(function () {
  "use strict";
  let on = true;
  try {
    const q = (/[?&]exteriors=([01])\b/.exec(location.search) || [])[1];
    if (q !== undefined) localStorage.setItem("konto.exteriors", q);
    on = localStorage.getItem("konto.exteriors") !== "0";
  } catch (e) { /* private window: on */ }
  const EX = window.EXTERIORS = { version: "1.0.0", want: on, count: 0, kinds: {}, styles: { office: 1, glass: 1, shop: 1, flats: 1, civic: 1 } };
  Object.defineProperty(EX, "on", { get() {
    return EX.want && typeof THREE !== "undefined" && !(typeof renderer !== "undefined" && renderer && !renderer.capabilities.isWebGL2) && !(typeof gameSet !== "undefined" && gameSet.drawnFacades);
  } });
  EX.covers = b => EX.on && !!EX.styles[b.style] && !b.deck && !b.pitch;

  // ------------------------------------------------------------------ the design
  // claddings (the numbers are the shader's)
  const STUCCO = 0, MOSAIC = 1, BORDER = 2, STONE = 3, CONCRETE = 4, BRICK = 5, METAL = 6, ALC = 7, LOUVRE = 8;
  const C = {
    white: [.80, .79, .76], ivory: [.76, .71, .62], beige: [.70, .63, .52], sand: [.66, .57, .46], taupe: [.52, .46, .40], choc: [.35, .27, .22],
    char: [.27, .262, .25], grey: [.57, .565, .55], pale: [.69, .685, .66], blue: [.48, .53, .58], sage: [.56, .60, .53], rose: [.72, .60, .54],
    brick: [.47, .28, .22], rust: [.58, .38, .29], conc: [.57, .56, .53]
  };
  const ALU = [.66, .68, .69], BRONZE = [.25, .20, .16], BLACK = [.11, .115, .125], WHITE = [.86, .86, .84];
  // kind: 0 windows in a wall, 1 curtain wall, 2 flats, 3 no windows. w: how common. ww/wh: the window's share of its bay and storey; sill:
  // where it starts; mull: panes across
  const TYPES = {
    office: [
      { id: "ribbon", w: 3, kind: 0, bay: 3.2, floor: 3.8, ww: 1, wh: .50, sill: .26, mull: 2, clad: [BORDER, MOSAIC, STONE, METAL], col: ["white", "ivory", "pale", "grey", "beige", "taupe", "blue", "sage", "choc"], frame: [ALU, BLACK], proud: .16 },
      { id: "punched", w: 3, kind: 0, bay: 2.9, floor: 3.7, ww: .62, wh: .50, sill: .27, mull: 2, clad: [MOSAIC, BORDER, BRICK, STUCCO], col: ["beige", "sand", "taupe", "choc", "ivory", "rose", "grey", "white"], frame: [ALU, BRONZE, BLACK], proud: .2 },
      { id: "grid", w: 2, kind: 0, bay: 3.4, floor: 3.9, ww: .80, wh: .70, sill: .12, mull: 2, clad: [CONCRETE, STONE, MOSAIC], col: ["conc", "pale", "white", "char"], frame: [BLACK, ALU], proud: .34 },
      { id: "curtain", w: 2, kind: 1, bay: 1.6, floor: 3.9, ww: 1, wh: .66, sill: .24, mull: 1, clad: [METAL], col: ["grey", "char", "pale"], frame: [ALU, BLACK], proud: .1 },
      { id: "piers", w: 2, kind: 0, bay: 2.4, floor: 3.8, ww: .66, wh: .64, sill: .18, mull: 1, clad: [STONE, BORDER, CONCRETE], col: ["ivory", "sand", "grey", "char", "taupe"], frame: [BLACK, BRONZE], proud: .3, piers: true }
    ],
    shop: [
      { id: "pencil", w: 4, kind: 0, bay: 3.0, floor: 3.4, ww: .80, wh: .56, sill: .25, mull: 3, clad: [MOSAIC, BORDER, STUCCO], col: ["white", "ivory", "beige", "grey", "taupe", "sage", "rose"], frame: [ALU, BLACK, BRONZE], proud: .18 },
      { id: "small", w: 3, kind: 0, bay: 2.6, floor: 3.3, ww: .58, wh: .48, sill: .28, mull: 2, clad: [STUCCO, MOSAIC, BRICK, BORDER], col: ["ivory", "sand", "blue", "pale", "choc", "brick", "white"], frame: [ALU, BRONZE], proud: .18 },
      { id: "glazed", w: 2, kind: 1, bay: 1.9, floor: 3.5, ww: 1, wh: .72, sill: .18, mull: 1, clad: [METAL], col: ["char", "pale", "white"], frame: [ALU, BLACK, WHITE], proud: .1 },
      { id: "fairface", w: 2, kind: 0, bay: 3.6, floor: 3.4, ww: .84, wh: .62, sill: .18, mull: 2, clad: [CONCRETE], col: ["conc", "conc", "pale"], frame: [BLACK, ALU], proud: .26 },
      { id: "brick", w: 1, kind: 0, bay: 3.1, floor: 3.4, ww: .56, wh: .54, sill: .24, mull: 2, clad: [BRICK], col: ["brick", "rust", "choc"], frame: [BRONZE, BLACK], proud: .2 }
    ],
    flats: [
      { id: "balcony", w: 4, kind: 2, bay: 3.1, floor: 2.95, ww: .74, wh: .70, sill: .05, mull: 2, clad: [MOSAIC, BORDER], col: ["ivory", "beige", "sand", "white", "taupe", "choc", "rose", "grey"], frame: [ALU, WHITE, BRONZE], proud: .12 },
      { id: "danchi", w: 1, kind: 2, bay: 3.3, floor: 2.8, ww: .78, wh: .70, sill: .05, mull: 2, clad: [STUCCO, CONCRETE], col: ["white", "ivory", "pale"], frame: [ALU], proud: .1 }
    ],
    civic: [
      { id: "stonehall", w: 2, kind: 0, bay: 3.6, floor: 4.3, ww: .50, wh: .64, sill: .16, mull: 2, clad: [STONE], col: ["ivory", "sand", "pale"], frame: [BRONZE, BLACK], proud: .42, piers: true },
      { id: "modern", w: 2, kind: 0, bay: 3.6, floor: 4.2, ww: .84, wh: .60, sill: .2, mull: 2, clad: [CONCRETE, BORDER], col: ["conc", "pale", "taupe"], frame: [ALU, BLACK], proud: .4 }
    ],
    glass: [
      { id: "tower-glass", w: 4, kind: 1, bay: 1.6, floor: 4.1, ww: 1, wh: .74, sill: .2, mull: 1, clad: [METAL], col: ["blue", "grey", "char", "pale"], frame: [ALU, BLACK, ALU], proud: .16 },
      { id: "tower-piers", w: 3, kind: 0, bay: 3.2, floor: 4.1, ww: .70, wh: .70, sill: .16, mull: 2, clad: [STONE, METAL], col: ["ivory", "pale", "grey", "taupe", "char"], frame: [BLACK, BRONZE], proud: .36, piers: true },
      { id: "tower-ribbon", w: 2, kind: 0, bay: 3.2, floor: 4.0, ww: 1, wh: .54, sill: .26, mull: 2, clad: [METAL, STONE], col: ["white", "pale", "blue", "grey"], frame: [ALU, BLACK], proud: .16 }
    ]
  };
  function rng(a) { return function () { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
  const seedOf = b => (Math.imul(Math.round(b.c[0] * 4), 73856093) ^ Math.imul(Math.round(b.c[1] * 4), 19349663)) >>> 0;
  const pick = (r, a) => a[Math.min(a.length - 1, Math.floor(r() * a.length))];
  const mul = (c, k) => c.map(v => Math.max(0, Math.min(1, v * k)));
  // The massing stands on the land, and the pavement is laid over it, so this much of every ground floor is under the street. Left out, the first
  // windows came down behind the shops' name boards and the doors were a metre too low.
  const FOOT = 1.05;
  const NORMALS = [[0, 1], [0, -1], [1, 0], [-1, 0]];      // sides: 0 front +z, 1 back -z, 2 right +x, 3 left -x

  // the design of one building, kept on its box (b.ex)
  EX.design = function (b) {
    if (b.ex) return b.ex;
    if (!EX.styles[b.style]) return null;
    const r = rng(seedOf(b)), list = TYPES[b.style];
    let n = r() * list.reduce((s, t) => s + t.w, 0), T = list[0];
    for (const t of list) { T = t; if ((n -= t.w) <= 0) break; }
    const plant = !!(b.plantFor || b.shoulder), D = { id: T.id, kind: plant ? 3 : T.kind, T: T, seed: r() };
    const tone = .94 + r() * .12, H = b.h;
    D.clad = pick(r, T.clad); if (D.clad === BRICK && H > 32) D.clad = BORDER;      // nobody lays brick thirty floors up
    D.wall = mul(C[pick(r, T.col)], tone);
    if (D.clad === BRICK && D.wall[0] - D.wall[2] < .12) D.wall = mul(C.brick, tone);      // brick is brick-coloured
    if (D.clad === CONCRETE) D.wall = mul(C.conc, .9 + r() * .24);
    D.frame = pick(r, T.frame);
    D.trim = D.clad === STONE || D.clad === BRICK ? mul(C.ivory, .92) : r() < .5 ? mul(D.wall, .8) : mul(C.pale, .92 + r() * .1);
    if (D.kind === 2) D.trim = r() < .45 ? mul(C.white, .97) : r() < .5 ? mul(D.wall, 1.12) : mul(D.wall, .72);
    D.glassRail = D.kind === 2 && r() < .3;
    D.party = plant ? LOUVRE : r() < .6 ? ALC : CONCRETE;
    D.partyCol = plant ? mul(C.pale, .8) : mul(C[pick(r, ["pale", "ivory", "grey", "beige"])], .95);
    D.gclad = D.clad === STUCCO || D.clad === CONCRETE ? D.clad : STONE;
    D.gcol = r() < .25 ? mul(C.char, 1.15) : mul(C[pick(r, ["taupe", "grey", "sand", "pale", "beige"])], .9);
    D.ground = !plant && b.tier !== 2;
    D.gh = D.ground ? Math.min(H, FOOT + (b.style === "shop" ? 3.7 : b.style === "flats" ? 3.1 : b.style === "glass" ? 5.4 : 4.2)) : 0;
    D.n = Math.max(0, Math.round((H - D.gh) / T.floor)); if (D.n === 1 && H - D.gh < 2.2) D.n = 0; if (D.n === 0) D.gh = H;
    D.fh = D.n ? (H - D.gh) / D.n : 1;
    D.ww = T.ww; D.wh = T.wh; D.sill = T.sill; D.mull = T.mull;
    if (T.ww < 1) D.ww = Math.max(.4, Math.min(.9, T.ww + (r() - .5) * .14));
    D.proud = T.proud; D.piers = !!T.piers;
    const bay = T.bay * (.92 + r() * .18);
    D.nW = Math.max(1, Math.round(b.size[0] / bay)); D.nD = Math.max(1, Math.round(b.size[1] / bay));
    D.open = b.exOpen || [1, 1, 1, 1];
    let best = -1; D.front = 0;
    for (let s = 0; s < 4; s++) if (D.open[s] === 1) { const v = (s < 2 ? b.size[0] : b.size[1]) + r() * 4; if (v > best) { best = v; D.front = s; } }
    EX.kinds[D.id] = (EX.kinds[D.id] || 0) + 1; EX.count++;
    return b.ex = D;
  };

  // Which sides face the open air. 1: a street or a yard, with windows; 2: looks out over a lower neighbour or a narrow gap, a few small
  // windows; 0: built up against the next building, blank.
  EX.prepare = function (boxes) {
    if (!EX.on) return;
    const CELL = 32, grid = new Map(), solid = boxes.filter(b => !b.deck && !b.plantFor && b.size);
    solid.forEach(b => {
      const a = (b.yaw || 0) * Math.PI / 180, e = { b, s: Math.sin(a), c: Math.cos(a) }, R = Math.hypot(b.size[0], b.size[1]) / 2;
      for (let x = Math.floor((b.c[0] - R) / CELL); x <= Math.floor((b.c[0] + R) / CELL); x++) for (let z = Math.floor((b.c[1] - R) / CELL); z <= Math.floor((b.c[1] + R) / CELL); z++) {
        const k = x + "," + z; let l = grid.get(k); if (!l) grid.set(k, l = []); l.push(e);
      }
    });
    const hit = (x, z, self) => {                                      // the tallest other building standing at this point
      let top = 0; const l = grid.get(Math.floor(x / CELL) + "," + Math.floor(z / CELL)); if (!l) return 0;
      for (const e of l) {
        const o = e.b; if (o === self || (o.c[0] === self.c[0] && o.c[1] === self.c[1])) continue;
        const dx = x - o.c[0], dz = z - o.c[1], lx = dx * e.c - dz * e.s, lz = dx * e.s + dz * e.c;
        if (Math.abs(lx) < o.size[0] / 2 && Math.abs(lz) < o.size[1] / 2) top = Math.max(top, o.y + o.h);
      }
      return top;
    };
    boxes.forEach(b => {
      if (!EX.covers(b)) return;
      const a = (b.yaw || 0) * Math.PI / 180, s = Math.sin(a), c = Math.cos(a);
      b.exOpen = NORMALS.map(n => {
        const len = n[0] ? b.size[1] : b.size[0], off = (n[0] ? b.size[0] : b.size[1]) / 2;
        let near = 0, low = 0;
        for (const u of [-.35, 0, .35]) for (const d of [1, 2.6]) {
          const lx = n[0] ? n[0] * (off + d) : u * len, lz = n[0] ? u * len : n[1] * (off + d);
          const top = hit(b.c[0] + lx * c + lz * s, b.c[1] - lx * s + lz * c, b);
          if (top > b.y + b.h * .55) near++; else if (top > b.y + 1) low++;
        }
        if (near >= 3) return 0;
        // the next building comes across one end of this wall: a window there would be cut in two, so the wall is blank
        for (let i = 0; i < 12; i++) { const u = ((i + .5) / 12 - .5) * len, lx = n[0] ? n[0] * (off + .12) : u, lz = n[0] ? u : n[1] * (off + .12); if (hit(b.c[0] + lx * c + lz * s, b.c[1] - lx * s + lz * c, b) > b.y + 5) return 0; }
        return near + low >= 2 ? 2 : 1;
      });
      if (b.exOpen.every(v => v !== 1)) { const k = b.exOpen.indexOf(2); if (k >= 0) b.exOpen[k] = 1; }
      b.ex = null; EX.design(b);
    });
  };

  // ------------------------------------------------------------------ the shader both halves share
  const GLSL = `
uniform sampler2D exRooms; uniform sampler2D exHomes; uniform float exNight; uniform vec4 exLife; uniform float exNear; uniform vec3 exSky;
float exH1(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float exNo(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(exH1(i), exH1(i + vec2(1., 0.)), f.x), mix(exH1(i + vec2(0., 1.)), exH1(i + 1.), f.x), f.y); }
// how much of a pixel (w wide, in the same units) is covered by the part a..b of every unit
float exPu(float x, float a, float b, float w) {
  w = max(w, 1e-4); vec2 e = vec2(x - .5 * w, x + .5 * w), i = floor(e) * (b - a) + clamp(e - floor(e) - a, 0., b - a); return clamp((i.y - i.x) / w, 0., 1.); }
// a groove between two panels: how much of it is in this pixel (x), and which way its side leans (y)
vec2 exGr(float x, float p, float j, float w) { float q = x / p, c = exPu(q + .5, .5 - .5 * j / p, .5 + .5 * j / p, w / p), d = (fract(q + .5) - .5) * p;
  return vec2(c, sign(d) * c * (1. - smoothstep(.5 * j, 2. * j, w))); }
float exRough; vec2 exBump; float exGlass; float exCoat; vec3 exEmit; vec2 exTilt;
#ifdef EX_LITE
  #define EX_GRAIN(k) 1.
#else
  #define EX_GRAIN(k) (1. + (k) * (texture2D(map, p * .25).g / max(textureLod(map, p * .25, 9.).g, .02) - 1.))
#endif
vec3 exClad(float id, vec2 p, vec2 w, vec3 col, float seed) {
  exBump = vec2(0.); exRough = .86;
  float W = max(w.x, w.y);
  if (id < .5) {                                                        // painted render
    col *= EX_GRAIN(.35) * (.95 + .1 * exNo(p * .7 + seed * 91.)); exRough = .9;
  } else if (id < 2.5 || (id > 4.5 && id < 5.5)) {                      // tile: 95 x 45 mosaic, 227 x 60 border tile, brick
    vec2 t = id < 1.5 ? vec2(.1, .05) : id < 2.5 ? vec2(.235, .068) : vec2(.22, .072); float j = id > 4.5 ? .011 : .006;
    float row = floor(p.y / t.y), ox = id < 1.5 ? 0. : mod(row, 2.) * .5 * t.x;
    vec2 a = exGr(p.x + ox, t.x, j, w.x), b = exGr(p.y, t.y, j, w.y);
    float near = 1. - smoothstep(.25 * t.y, 1.2 * t.y, W), h = exH1(vec2(floor((p.x + ox) / t.x), row) + seed * 57.);
    col *= 1. + near * (h - .5) * (id > 4.5 ? .42 : .16);
    col *= 1. + (exNo(vec2(floor(p.x / (t.x * 9.)), floor(p.y / (t.y * 14.))) * 3.7 + seed * 31.) - .5) * .07;     // the batches they came in
    float gr = max(a.x, b.x);
    col = mix(col, id > 4.5 ? vec3(.34, .32, .29) : col * .5, gr * (id > 4.5 ? .85 : .7));
    col *= EX_GRAIN(.2);
    exBump = vec2(a.y, b.y) * .5; exRough = mix(id > 4.5 ? .88 : .46, .95, gr);
  } else if (id < 3.5) {                                                // stone panels
    vec2 t = vec2(.9, .62), a = exGr(p.x + mod(floor(p.y / t.y), 2.) * .45, t.x, .008, w.x), b = exGr(p.y, t.y, .008, w.y);
    float h = exH1(floor(vec2((p.x + mod(floor(p.y / t.y), 2.) * .45) / t.x, p.y / t.y)) + seed * 37.);
    col *= 1. + (h - .5) * .12 * (1. - smoothstep(.3, 1.2, W));
    col *= (.93 + .14 * exNo(p * vec2(3., 7.) + h * 40.)) * EX_GRAIN(.35);
    col *= 1. - .55 * max(a.x, b.x); exBump = vec2(a.y, b.y) * .6; exRough = .58;
  } else if (id < 4.5) {                                                // fair-faced concrete: 1.8 x 0.9 form panels and their tie holes
    vec2 a = exGr(p.x, 1.8, .01, w.x), b = exGr(p.y, .9, .01, w.y), q = (fract(p / vec2(.6, .45) + .5) - .5) * vec2(.6, .45);
    float hole = (1. - smoothstep(.014, .018 + W, length(q - vec2(0., .0)))) * (1. - smoothstep(.01, .04, W)) * step(.5, mod(floor(p.y / .45 + .5), 2.));
    col *= EX_GRAIN(.8) * (.88 + .22 * exNo(p * vec2(.55, .8) + seed * 77.)) * (1. + (exH1(floor(p / vec2(1.8, .9)) + seed * 19.) - .5) * .1);
    col *= 1. - .32 * max(a.x, b.x); col *= 1. - .6 * hole; exBump = vec2(a.y, b.y) * .35; exRough = .8;
  } else if (id < 6.5) {                                                // metal panels
    vec2 a = exGr(p.x, 1.2, .016, w.x), b = exGr(p.y, 1.3, .016, w.y);
    col *= 1. + (exH1(floor(p / vec2(1.2, 1.3)) + seed * 23.) - .5) * .05; col *= 1. - .6 * max(a.x, b.x);
    exBump = vec2(a.y, b.y) * .6; exRough = .4;
  } else if (id < 7.5) {                                                // ALC: tall panels side by side, painted
    vec2 a = exGr(p.x, .6, .014, w.x), b = exGr(p.y, 3.2, .018, w.y);
    col *= EX_GRAIN(.3) * (.95 + .08 * exNo(p * .5 + seed * 13.)); col *= 1. - .4 * max(a.x, b.x); exBump = vec2(a.y, b.y) * .5; exRough = .9;
  } else {                                                              // louvres round the plant
    vec2 b = exGr(p.y, .12, .05, w.y); col *= 1. - .62 * b.x; exBump = vec2(0., b.y * .8); exRough = .5;
  }
  return col;
}
// what a few decades of rain leave: washed-down dirt from the top and under ledges (drop: metres below the nearest one), splashes at the foot
vec3 exAge(vec3 col, vec2 p, float drop, float seed) {
  float run = exNo(vec2(p.x * 2.6 + seed * 50., p.y * .12)); run *= run * exNo(vec2(p.x * 9., p.y * .5 + seed * 9.));
  float d = run * exp(-drop * .9) * .95 + .34 * smoothstep(1.3, 0., p.y + .7 * exNo(vec2(p.x * 1.4, seed * 9.))) ;
  d += .16 * smoothstep(.5, .8, exNo(p * .16 + seed * 40.));
  return mix(col, col * vec3(.46, .44, .41), clamp(d * (.5 + .8 * fract(seed * 7.7)), 0., .8));
}
`;
  // light, after three's own chunks: the wall's relief, the coat on the glass and the city it reflects
  const ROUGH = "float roughnessFactor = exRough;";
  const NORMAL = `
  {
    vec3 exT = normalize((viewMatrix * vec4(vExT, 0.)).xyz), exBt = normalize((viewMatrix * vec4(0., 1., 0., 0.)).xyz);
    vec2 b = exBump + exTilt;
  #if defined(USE_NORMALMAP) && !defined(EX_LITE)
    if (exGlass < .5) b += (texture2D(normalMap, vExUv * .25).xy * 2. - 1.) * .22;
  #endif
    normal = normalize(normal + exT * b.x + exBt * b.y);
  }`;
  const COAT = `
  #ifdef STANDARD
    material.specularColor = mix(material.specularColor, vec3(.92, 1., 1.04) * exCoat, exGlass);
  #endif`;
  // The sky map knows nothing of the building opposite. Glass that looks at the horizon sees a skyline: darker blocks of a few heights.
  const CITY = `
  #if defined(STANDARD) && defined(USE_ENVMAP) && defined(RE_IndirectSpecular)
  if (exGlass > .01) {
    vec3 rv = inverseTransformDirection(reflect(-geometry.viewDir, geometry.normal), viewMatrix);
    float az = atan(rv.z, rv.x) * 9. + dot(floor(vExW.xz / 40.), vec2(.37, .71)), el = rv.y / max(length(rv.xz), .05) + vExW.y * .004;
    float sky = smoothstep(-.03, .03, el - .08 - .5 * exH1(vec2(floor(az), 3.)) * exH1(vec2(floor(az * .31), 9.)));
    radiance *= mix(1., mix(.3 + .12 * exH1(vec2(floor(az), 21.)), 1., sky), exGlass);
  }
  #endif`;

  function dress(m, vertHead, vertBody, body, key) {
    m.defines = Object.assign(m.defines || {}, { CLAY_OFF: "", EX_FOOT: FOOT.toFixed(2) });
    try { if (!gfx.high || (window.GPU_GUARD && GPU_GUARD.legacy)) m.defines.EX_LITE = ""; } catch (e) { /* full */ }
    m.onBeforeCompile = sh => {
      Object.assign(sh.uniforms, U, { exRooms: { value: rooms("work") }, exHomes: { value: rooms("home") } });
      sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\n" + vertHead).replace("#include <fog_vertex>", "#include <fog_vertex>\n" + vertBody);
      let f = sh.fragmentShader;
      // (the maps are read by the code above, in metres of wall, not through three's own uv chunks)
      f = f.replace("void main() {", GLSL + body.head + "\nvoid main() {")
        .replace("#include <map_fragment>", body.main)
        .replace("#include <roughnessmap_fragment>", ROUGH)
        .replace("#include <normal_fragment_maps>", NORMAL)
        .replace("#include <emissivemap_fragment>", "totalEmissiveRadiance += exEmit;")
        .replace("#include <lights_physical_fragment>", "#include <lights_physical_fragment>\n" + COAT)
        .replace("#include <lights_fragment_maps>", "#include <lights_fragment_maps>\n" + CITY);
      sh.fragmentShader = f;
    };
    m.customProgramCacheKey = () => "konto-exterior-" + key;
    m.userData.shared = true; m.userData.pbrDone = true; m.userData.exterior = true;
    return m;
  }
  const U = { exNight: { get value() { return typeof nightState !== "undefined" ? nightState.lit : 0; } }, exLife: { value: new THREE.Vector4(.5, .5, .6, .3) }, exNear: { value: 0 }, exSky: { value: new THREE.Color(.42, .55, .70) } };
  EX.uniforms = U;
  const TX = {};
  const low = () => typeof gfx !== "undefined" && gfx.tier === "low";
  function rooms(n) {
    if (TX[n]) return TX[n];
    const t = new THREE.TextureLoader().load("art/rooms/rooms_" + n + (low() ? "-low" : "") + ".jpg");
    t.anisotropy = 4; return TX[n] = t;
  }
  function wallMap(n) {
    if (TX[n]) return TX[n];
    const t = new THREE.TextureLoader().load("art/realism/concrete-" + n + (low() ? "-low" : "") + ".jpg", t => { if (window.SalaryRealism) SalaryRealism.cap(t); t.needsUpdate = true; });
    t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; return TX[n] = t;
  }
  function base() {
    return gfx.high
      ? new THREE.MeshStandardMaterial({ map: wallMap("color"), normalMap: wallMap("normal"), roughness: .8, metalness: 0, envMap: gfx.env || null, envMapIntensity: .9 })
      : new THREE.MeshLambertMaterial({ map: wallMap("color") });
  }

  // ------------------------------------------------------------------ the far half: a box whose walls are computed
  const FAR_VERT = `
attribute vec4 exA; attribute vec4 exB; attribute vec4 exC; attribute vec4 exD; attribute vec2 exE;
flat varying vec4 vExA; flat varying vec4 vExB; flat varying vec3 vExWall; flat varying vec3 vExTrim; flat varying vec3 vExFrame; flat varying vec3 vExParty; flat varying vec3 vExG;
flat varying vec4 vExK; flat varying vec3 vExN; flat varying vec3 vExT; flat varying vec4 vExS; varying highp vec2 vExUv; varying highp vec3 vExW;
vec3 exUnpack(float v) { return pow(vec3(floor(v / 65536.), mod(floor(v / 256.), 256.), mod(v, 256.)) / 255., vec3(2.2)); }`;
  const FAR_VBODY = `
  {
    vec3 sc = vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz)), lp = position * sc;
    bool sx = abs(normal.x) > .5; float side = sx ? (normal.x > 0. ? 2. : 3.) : (normal.z > 0. ? 0. : 1.);
    vExUv = vec2(sx ? lp.z : lp.x, lp.y + .5 * sc.y);
    vExS = vec4(sx ? sc.z : sc.x, sc.y, mod(floor(exD.z / pow(4., side)), 4.), side);
    vExA = exA; vExB = vec4(sx ? exB.x : exB.y, exB.z, exB.w, fract(exC.w));
    vExWall = exUnpack(exC.x); vExTrim = exUnpack(exC.y); vExFrame = exUnpack(exC.z); vExParty = exUnpack(exE.x); vExG = exUnpack(exE.y);
    vExK = vec4(mod(exD.x, 16.), floor(exD.x / 16.), exD.y, exD.w); vExB.z = exB.w; vExA.w = exA.w + floor(exC.w);   // (seed + panes across)
    vExN = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * (normal / sc)); vExT = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * (sx ? vec3(0., 0., 1.) : vec3(1., 0., 0.)));
    vExW = (modelMatrix * instanceMatrix * vec4(position, 1.)).xyz;
  }`;
  const FAR = { head: `
flat varying vec4 vExA; flat varying vec4 vExB; flat varying vec3 vExWall; flat varying vec3 vExTrim; flat varying vec3 vExFrame; flat varying vec3 vExParty; flat varying vec3 vExG;
flat varying vec4 vExK; flat varying vec3 vExN; flat varying vec3 vExT; flat varying vec4 vExS; varying highp vec2 vExUv; varying highp vec3 vExW;
// the room behind one pane: l where in the opening (0..1), wm its size in metres, id the window, px the pixel's size on the wall
vec3 exInside(vec2 l, vec2 wm, vec3 id, float home, float px, float sun) {
  float t0 = exH1(id.zz + id.y * 3.1 + 1.), t1 = exH1(id.zz * 1.7 + id.y * 5.3), t2 = exH1(id.zz * 2.3 + id.y * 7.7 + 4.);
  float w0 = exH1(id.xy + id.z * 3.), w1 = exH1(id.xy * 1.3 + id.z * 5. + 19.), w2 = exH1(id.yx * 1.9 + id.z * 7. + 41.);
  float share = home > .5 ? exLife.x * (.7 + .6 * t1) : exLife.y * (.35 + 1.1 * t2);
  float lit = step(w2, share), far = smoothstep(.35, 1.1, px / wm.x);
  lit = mix(lit, share, smoothstep(.8, 1.6, px / wm.x));
  vec3 tint = home > .5 ? mix(vec3(1., .74, .48), vec3(1., .9, .76), w1) : mix(vec3(.90, .96, 1.), vec3(1., .86, .66), step(.66, t2));
  vec3 lamp = tint * mix(.006, 1.05 * (.6 + .5 * w0), lit);
  vec3 room = vec3(.15, .145, .14);
#ifndef EX_LITE
  if (far < 1.) {
    vec3 V = normalize(vExW - cameraPosition), d = vec3(dot(V, vExT), V.y, max(-dot(V, vExN), .02));
    float rw = max(wm.x + .8, 3.), rh = max(2.7, wm.y + .1), rd = 3.6 + 2.4 * t2;
    vec3 o = vec3((.5 * (rw - wm.x) + l.x * wm.x) / rw, (clamp(2.5 - wm.y, 0., 1.) + l.y * wm.y) / rh, 0.), r = vec3(d.x / rw, d.y / rh, d.z / rd);
    if (w1 > .5) { o.x = 1. - o.x; r.x = -r.x; }
    r += vec3(equal(r, vec3(0.))) * 1e-4;
    vec3 tt = (step(0., r) - o) / r, q = o + r * min(min(tt.x, tt.y), tt.z);
    vec2 im = clamp(.5 + (q.xy - .5) / (1. + q.z), .004, .996);
    float idx = floor((w0 < .62 ? t1 : w0 < .92 ? t2 : w1) * 15.99), lod = clamp(log2(px * 512. / rw), 0., 7.);
    vec2 uv = (vec2(mod(idx, 4.), 3. - floor(idx / 4.)) + im) * .25;
    vec3 c = home > .5 ? textureLod(exHomes, uv, lod).rgb : textureLod(exRooms, uv, lod).rgb;
    room = mix(c * c * (1. - .45 * q.z), room, far);
  }
#endif
  vec3 inside = room * mix(vec3(.42), lamp, exNight);
  // blinds in the offices, lace and curtains at home; the sun on them is what you see of a bright window by day
  float drop = home > .5 || id.y < 1.5 ? 0. : clamp((w1 * 1.35 - .35) * step(.3, t0), 0., .9), cw = home > .5 ? .16 + .5 * w2 * step(.35, w0) : 0.;
  float cover = smoothstep(-px, px, (l.y - 1. + drop) * wm.y) * step(.01, drop);
  float side = min(l.x, 1. - l.x) * wm.x - cw * .5 * wm.x; cover = max(cover, home > .5 ? smoothstep(px, -px, side) : 0.);
  float fold = home > .5 ? .84 + .16 * sin(l.x * wm.x * 42. + w0 * 6.) * (1. - smoothstep(.02, .08, px)) : .86 + .14 * (exPu(l.y * wm.y / .05, .2, 1., px / .05) * 2. - 1.) * (1. - smoothstep(.02, .06, px));
  vec3 cloth = (home > .5 ? mix(vec3(.72, .68, .60), vec3(.44, .47, .50), step(.7, w1)) : vec3(.62, .62, .59)) * fold;
  inside = mix(inside, cloth * mix(vec3(.24 + .34 * sun), lamp * .62, exNight), cover * .94);
  if (home > .5) inside = mix(inside, cloth * mix(vec3(.3 + .2 * sun), lamp * .5, exNight), .42 * step(w0, .6));   // lace
  // from across the city one drawn blind is a speck of white: a wall of them settles to its own average
  inside = mix(inside, mix(vec3(.13 + .08 * sun), lamp * .25, exNight), .65 * smoothstep(.12, .6, px / wm.x));
  return inside;
}`, main: `
  exGlass = 0.; exCoat = .05; exEmit = vec3(0.); exTilt = vec2(0.);
  {
    highp vec2 p = vExUv, pa = p; vec2 w = max(fwidth(p), vec2(1e-4)); w = min(w, vec2(60.)); float px = max(w.x, w.y);
    float L = vExS.x, H = vExS.y, state = vExS.z, n = vExA.x, gh = vExA.y, fh = vExA.z, seed = fract(vExA.w), mull = floor(vExA.w), kind = vExK.w;
    float nb = vExB.x, ww = vExB.y, wh = vExB.z, sill = vExB.w, bw = L / nb, home = step(1.5, kind) * step(kind, 2.5);
    bool ground = p.y < gh, blank = state < .5 || kind > 2.5;
    float foot = gh > 0. ? EX_FOOT : 0.; pa.y -= foot;                 // (pa: height over the pavement, which the ground floor starts below)
    vec3 sl = vec3(0.); float sunny = .5;                              // the sun in the wall's frame: along, up, out
  #if defined(STANDARD) && NUM_DIR_LIGHTS > 0
    { vec3 s = inverseTransformDirection(directionalLights[0].direction, viewMatrix); sl = vec3(dot(s, vExT), s.y, dot(s, vExN)); sunny = smoothstep(0., .12, sl.z) * clamp(directionalLights[0].color.g, 0., 1.); }
  #endif
    vec3 col; float drop = H - p.y;
    if (blank) { col = exClad(vExK.y, p, w, vExParty, seed); if (kind < 2.5) col = exAge(col, pa, drop, seed); }
    else {
      // the opening this pixel is in: x0..x1 of its bay, y0..y1 of its storey, in metres from the bay's left and the storey's foot
      float y = ground ? p.y : p.y - gh, sh = ground ? gh : fh, j = ground ? -1. : floor(y / fh); if (!ground) y -= j * fh;
      float bx = p.x / bw + .5 * nb, k = floor(bx), lx = (bx - k) * bw;
      float x0 = .5 * (1. - ww) * bw, x1 = bw - x0, y0 = sill * sh, y1 = (sill + wh) * sh, mu = mull, proud = .2;
      if (ground) { x0 = min(.22, .1 * bw); x1 = bw - x0; y0 = foot + (home > .5 ? .9 : .12); y1 = min(gh - (home > .5 ? .9 : .75), foot + 4.9); mu = max(1., floor(bw / 1.5 + .5)); if (home > .5) { x0 = .22 * bw; x1 = .78 * bw; } }
      if (ground && home > .5 && exH1(vec2(k, vExS.w) + seed * 61.) < .42) y1 = y0;          // a bin store, a meter room, the back of the lobby: no window
      if (state > 1.5) { x0 = .36 * bw; x1 = .64 * bw; y0 = .36 * sh; y1 = .68 * sh; mu = 1.; if (ground) y1 = y0; }      // a few small windows over the neighbour's roof
      vec2 o = vec2(x1 - x0, y1 - y0);
      float cx = (x1 - x0 > .995 * bw) ? 1. : exPu(bx, x0 / bw, x1 / bw, w.x / bw);
      float cy = ground ? smoothstep(-.5 * w.y, .5 * w.y, min(y - y0, y1 - y)) : exPu(p.y / fh - gh / fh, y0 / fh, y1 / fh, w.y / fh);
      float open = o.y > .01 ? cx * cy : 0.;
      // the wall
      bool curtain = kind > .5 && kind < 1.5 && !ground && state < 1.5;
      vec3 wc = ground ? vExG : vExWall; float wid = ground ? vExK.z : vExK.x;
      if (curtain) {                                                   // the panel between two floors of glass is glass too, painted behind
        col = vExWall * vec3(.34, .38, .42) * (1. + (exH1(vec2(k, j) + seed * 9.) - .5) * .12); exBump = vec2(0.); exRough = .16; exGlass = .75; exCoat = .09;
      } else {
        col = exClad(wid, p, w, wc, seed);
        col = exAge(col, pa, ground ? 9. : min(drop, cx > .2 && y < y0 ? y0 - y + .25 : 9.), seed);
      }
      // flats: the balcony's front, when nothing is built in front of it
      float band = 0.;
      if (home > .5 && !ground && state < 1.5) {
        float away = step(exNear, distance(vExW, cameraPosition)); band = away * exPu(p.y / fh - gh / fh, 0., 1.08 / fh, w.y / fh);
        float deep = away * (1. - band) * .5; col *= 1. - deep; open *= 1. - band; proud = 1.1;
        col = mix(col, vExTrim * (.94 + .06 * exPu(p.x / (bw * 2.), .01, .99, w.x / (bw * 2.))), band); exRough = mix(exRough, .7, band); exBump *= 1. - band;
      }
      if (open > .002) {
        vec2 q = vec2(lx - x0, y - y0), l = clamp(q / o, 0., 1.);
        float t = ground ? .07 : .055, edge = min(min(q.x, o.x - q.x), min(q.y, o.y - q.y));
        if (ww > .99 && !ground && state < 1.5) edge = min(q.y, o.y - q.y);
        float bars = exPu(q.x / o.x * mu + .5, .5 - .5 * t * mu / o.x, .5 + .5 * t * mu / o.x, w.x * mu / o.x);
        float fr = clamp(max(bars, 1. - smoothstep(t - .5 * px, t + .5 * px, edge) * step(px, o.y * .5)), 0., 1.);
        if (ground && home < .5) fr = max(fr, smoothstep(.04 + w.y, .04, abs(y - foot - 2.45)));
        fr = mix(fr, 2. * t / o.x * mu, smoothstep(.3, .8, px));
        // the reveal's shadow: the head and the jamb stand proud of the glass and the sun comes past them
        float sun = sunny;
        if (sl.z > .02) { vec2 s = sl.xy / sl.z * proud; float a = smoothstep(-.02 - px, .02 + px, o.y - q.y - s.y), b = ww > .99 || ground ? 1. : smoothstep(-.02 - px, .02 + px, s.x > 0. ? o.x - q.x - s.x : q.x + s.x); sun *= mix(1., a * b, 1. - smoothstep(.5, 2., px)); }
        vec3 id = vec3(k, j + 2., floor(seed * 997.) + vExS.w * 13.);
        vec3 inside = exInside(l, o, id, home, px, sun);
        if (ground && home < .5) inside *= mix(.9, 1.1, exNight);
        float pane = floor(q.x / o.x * mu);
        vec2 tilt = (vec2(exH1(id.xy + pane * 7. + seed), exH1(id.yx + pane * 3. + seed * 5.)) - .5) * (curtain ? .022 : .014);
      #ifndef EX_LITE
        tilt += (vec2(exNo(p * 1.9 + id.xy * 5.), exNo(p * 1.7 + 40. + id.yx * 5.)) - .5) * .012 * (1. - smoothstep(.1, .5, px));
      #endif
        float g = open * (1. - fr), f = open * fr, coat = kind > .5 && kind < 1.5 ? .2 : ground ? .07 : .15;
        float fres = pow(1. - clamp(abs(dot(normalize(vExW - cameraPosition), vExN)), 0., 1.), 5.);
        vec3 glassTint = curtain ? mix(vec3(.72, .84, .90), vec3(.80, .86, .80), step(.6, seed)) : vec3(.9, .95, .94);
        col = mix(col, vec3(.012), g); col = mix(col, vExFrame * mix(.5, 1., sun / max(sunny, .01) * step(.01, sunny) + step(sunny, .01)), f);
        exRough = mix(mix(exRough, .05, g), .42, f); exBump *= 1. - open; exTilt = tilt * g;
        exEmit = inside * glassTint * (1. - coat) * (1. - fres) * g;
        exCoat = mix(exCoat, coat, g / max(g + exGlass * (1. - open), .001)); exGlass = g + exGlass * (1. - open);
      #ifndef STANDARD
        exEmit += exSky * (.16 + .5 * fres) * (1. - exNight) * g;
      #endif
      }
    }
    diffuseColor.rgb = col;
  }` };

  const pack = c => { const q = c.map(v => Math.max(0, Math.min(255, Math.round(v * 255)))); return q[0] * 65536 + q[1] * 256 + q[2]; };
  EX.attributes = function (geo, list) {
    const n = list.length, A = new Float32Array(n * 4), B = new Float32Array(n * 4), Cc = new Float32Array(n * 4), Dd = new Float32Array(n * 4), E = new Float32Array(n * 2);
    geo.userData.exBoxes = list;
    list.forEach((b, i) => {
      const d = EX.design(b), o = i * 4;
      A.set([d.n, d.gh, d.fh, Math.min(.998, d.seed)], o); B.set([d.nD, d.nW, d.ww, d.wh], o);
      Cc.set([pack(d.wall), pack(d.trim), pack(d.frame), d.mull + d.sill], o);
      Dd.set([d.clad + 16 * d.party, d.gclad, d.open[0] + 4 * d.open[1] + 16 * d.open[2] + 64 * d.open[3], d.kind], o);
      E.set([pack(d.partyCol), pack(d.gcol)], i * 2);
    });
    [["exA", A, 4], ["exB", B, 4], ["exC", Cc, 4], ["exD", Dd, 4], ["exE", E, 2]].forEach(a => geo.setAttribute(a[0], new THREE.InstancedBufferAttribute(a[1], a[2])));
  };
  // the material set konto.html's massing draws with; kept in facadeCache so a rebuild or a new tier retires it like the others
  EX.materials = function () {
    if (facadeCache.exterior) return facadeCache.exterior;
    const side = dress(base(), FAR_VERT, FAR_VBODY, FAR, "far" + (gfx.high ? "" : "-l")), roof = facadeRoofMaterial("plant");
    bubbleFog(side, "low"); bubbleFog(roof, "low"); roof.userData.shared = true;
    return facadeCache.exterior = { mats: [side, side, roof, roof, side, side], spec: FACADE_STYLES.office };
  };

  // ------------------------------------------------------------------ the near half: what stands proud of the wall
  const NEAR_VERT = `
attribute vec3 iOff; attribute vec3 iSize; attribute vec4 iCol; attribute float iSeed;
varying highp vec2 vExUv; varying highp vec3 vExW; flat varying vec3 vExT; flat varying vec3 vExC; flat varying vec2 vExK; varying highp vec3 vExL;`;
  const NEAR_VBODY = `
  {
    vec3 an = abs(normal); vExL = dbPos; vExUv = an.x > .5 ? dbPos.zy : an.z > .5 ? dbPos.xy : dbPos.xz;
    vExT = normalize(mat3(modelMatrix) * (an.x > .5 ? vec3(0., 0., 1.) : vec3(1., 0., 0.)));
    vExC = pow(iCol.rgb, vec3(2.2)); vExK = vec2(floor(iCol.a * 255. + .5), iSeed); vExW = (modelMatrix * vec4(dbPos, 1.)).xyz;
  }`;
  const NEAR = { head: `
varying highp vec2 vExUv; varying highp vec3 vExW; flat varying vec3 vExT; flat varying vec3 vExC; flat varying vec2 vExK; varying highp vec3 vExL;`, main: `
  exGlass = 0.; exCoat = .05; exEmit = vec3(0.); exTilt = vec2(0.);
  {
    highp vec2 p = vExUv; vec2 w = max(fwidth(p), vec2(1e-4)); float id = mod(vExK.x, 16.);
    if (id > 14.5) { diffuseColor.rgb = vExC; exRough = .42; exBump = vec2(0.); }                              // a frame, a rail, a fin
    else if (id > 13.5) { diffuseColor.rgb = vExC * .25; exRough = .12; exBump = vec2(0.); exGlass = 1.; exCoat = .08; }  // the glass front of a balcony
    else { diffuseColor.rgb = exAge(exClad(id, p, w, vExC, vExK.y), p - vec2(0., EX_FOOT), 9., vExK.y); }
  }` };
  const PLAIN = 15, GLASSY = 14;
  let nearMat = null, nearHigh = null, boxGeo = null;
  function nearMaterial() {
    if (nearMat && nearHigh === gfx.high) return nearMat;
    nearHigh = gfx.high;
    nearMat = dress(base(), NEAR_VERT, NEAR_VBODY, NEAR, "near" + (gfx.high ? "" : "-l"));
    const inner = nearMat.onBeforeCompile;
    nearMat.onBeforeCompile = (sh, r) => { inner(sh, r); sh.vertexShader = sh.vertexShader.replace("void main() {", "void main() {\n  vec3 dbPos = position * iSize + iOff;").replace("#include <begin_vertex>", "vec3 transformed = dbPos;"); };
    return nearMat;
  }
  // balconies throw real shadows on the wall below (only the few blocks of flats nearest you: see tick)
  let depthMat = null;
  function depthMaterial() {
    if (depthMat) return depthMat;
    depthMat = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
    depthMat.onBeforeCompile = sh => { sh.vertexShader = "attribute vec3 iOff; attribute vec3 iSize;\n" + sh.vertexShader.replace("#include <begin_vertex>", "vec3 transformed = position * iSize + iOff;"); };
    depthMat.customProgramCacheKey = () => "konto-exterior-depth";
    return depthMat;
  }
  function mesh(B, seed) {
    const n = B.b.length / 6, g = new THREE.InstancedBufferGeometry(); boxGeo = boxGeo || new THREE.BoxGeometry(1, 1, 1);
    g.setIndex(boxGeo.index); g.setAttribute("position", boxGeo.attributes.position); g.setAttribute("normal", boxGeo.attributes.normal); g.setAttribute("uv", boxGeo.attributes.uv);
    const off = new Float32Array(n * 3), size = new Float32Array(n * 3), col = new Uint8Array(n * 4), bb = new THREE.Box3(), a = new THREE.Vector3(), c = new THREE.Vector3();
    for (let i = 0; i < n; i++) {
      for (let k = 0; k < 3; k++) { off[i * 3 + k] = B.b[i * 6 + k]; size[i * 3 + k] = B.b[i * 6 + 3 + k]; col[i * 4 + k] = Math.round(Math.max(0, Math.min(1, B.c[i * 4 + k])) * 255); }
      col[i * 4 + 3] = B.c[i * 4 + 3];
      a.set(off[i * 3], off[i * 3 + 1], off[i * 3 + 2]); c.set(size[i * 3] / 2, size[i * 3 + 1] / 2, size[i * 3 + 2] / 2); bb.expandByPoint(a.clone().sub(c)); bb.expandByPoint(a.add(c));
    }
    g.setAttribute("iOff", new THREE.InstancedBufferAttribute(off, 3)); g.setAttribute("iSize", new THREE.InstancedBufferAttribute(size, 3));
    g.setAttribute("iCol", new THREE.InstancedBufferAttribute(col, 4, true)); g.setAttribute("iSeed", new THREE.InstancedBufferAttribute(new Float32Array(n).fill(seed), 1));
    g.instanceCount = n; g.boundingBox = bb; g.boundingSphere = bb.getBoundingSphere(new THREE.Sphere());
    const m = new THREE.Mesh(g, nearMaterial()); m.castShadow = false; m.receiveShadow = true; m.userData.rainSkip = true;
    return m;
  }
  EX.build = function (b) {
    const d = EX.design(b), W = b.size[0], D = b.size[1], H = b.h, B = { b: [], c: [] }, r = rng(seedOf(b) ^ 0x5bd1e995), P = d.proud, lean = low();
    const box = (x, y, z, sx, sy, sz, c, id) => { B.b.push(x, y, z, Math.abs(sx), Math.abs(sy), Math.abs(sz)); B.c.push(c[0], c[1], c[2], id); };
    // on a side: u along it, y up, from d0 to d1 out of the face
    const lay = (s, u, y, wide, tall, d0, d1, c, id) => {
      const n = NORMALS[s], off = (n[0] ? W : D) / 2 + (d0 + d1) / 2, dn = d1 - d0;
      if (n[0]) box(n[0] * off, y, u, dn, tall, wide, c, id); else box(u, y, n[1] * off, wide, tall, dn, c, id);
    };
    const { n, gh, fh, wall, clad, trim, frame } = d, floorY = j => gh + j * fh, foot = d.ground ? FOOT : 0;
    // along a side a piece ends at the corner: with the relief of the side round it, or flush where that one is built against next door
    const ends = [0, 1, 2, 3].map(s => (s < 2 ? [3, 2] : [1, 0]).map(k => d.open[k] ? P + .05 : .03));
    const put = (s, u, y, wide, tall, d0, d1, c, id) => {
      const L = (s < 2 ? W : D) / 2, a = Math.max(u - wide / 2, -L - ends[s][0]), z = Math.min(u + wide / 2, L + ends[s][1]);
      if (z - a > .01) lay(s, (a + z) / 2, y, z - a, tall, d0, d1, c, id);
    };
    for (let s = 0; s < 4; s++) {
      const st = d.open[s], len = s < 2 ? W : D, nb = s < 2 ? d.nW : d.nD, bw = len / nb, at = k => -len / 2 + k * bw;
      // the parapet and its metal cap, all round
      if (d.kind !== 3 && H > 6) { const pc = st ? wall : d.partyCol, pd = st ? clad : d.party, o = st ? P : .03;
        put(s, 0, H + .42, len + 2 * o, .86, -.22, o, pc, pd); put(s, 0, H + .88, len + 2 * o + .1, .07, -.28, o + .05, mul(frame, 1.1), PLAIN); }
      if (st !== 1 || d.kind === 3) continue;
      // the ground floor: a stone pier at every bay, a beam over the glass
      if (d.ground && b.style !== "shop" && !b.shopRef) {
        for (let k = 0; k <= nb; k += d.kind === 1 ? 3 : 1) put(s, at(k), gh / 2, d.kind === 1 ? .5 : Math.min(.62, bw * .2), gh, -.05, Math.max(.12, P * .8), d.gcol, d.gclad);
        put(s, 0, gh - .3, len + .2, .55, -.05, P + .04, d.gcol, d.gclad); put(s, 0, foot / 2 + .14, len + .1, foot + .28, -.05, .1, mul(d.gcol, .7), STONE);
        if (s === d.front) {                                            // the way in, under a canopy (held from above: posts would stand in the lane)
          const cw = Math.min(5.2, len * .5), cy = Math.min(gh - .7, foot + 3.1), u = at(Math.floor(nb / 2)) + bw / 2;
          put(s, u, cy, cw, .16, 0, 1.1, mul(frame, 1.05), PLAIN); put(s, u, cy - .09, cw - .3, .02, .1, 1.0, [.95, .92, .84], PLAIN);
        }
      }
      if (!n) continue;
      const y0 = d.sill * fh, y1 = (d.sill + d.wh) * fh;
      if (d.kind === 1) {                                               // curtain wall: a fin at every joint, a thin line at every floor
        for (let k = 0; k <= nb; k++) put(s, at(k), (gh + H) / 2, .07, H - gh, 0, P, frame, PLAIN);
        for (let j = 0; j < n; j++) { put(s, 0, floorY(j) + y0, len, .06, 0, P * .45, frame, PLAIN); put(s, 0, floorY(j) + y1, len, .06, 0, P * .45, frame, PLAIN); }
        for (const q of [-1, 1]) put(s, q * (len / 2 - .06), (gh + H) / 2, .24, H - gh, -.05, P + .03, wall, clad);
        continue;
      }
      if (d.kind === 2) {                                               // flats: the wall round the sashes, and a balcony along every floor
        for (let k = 0; k <= nb; k++) put(s, at(k), (gh + H) / 2, (1 - d.ww) * bw, H - gh, -.05, P, wall, clad);
        for (let j = 0; j < n; j++) put(s, 0, floorY(j) + (y1 + fh) / 2, len, fh - y1, -.05, P, wall, clad);
        if (s > 1 && s !== d.front && d.open[d.front] === 1 && r() < .5) { for (let j = 0; j < n; j++) put(s, 0, floorY(j) + .5, len, 1, -.05, P, wall, clad); continue; }
        const deep = 1.25, lw = len - .3, unit = 2;
        for (let j = 0; j < n; j++) {
          const y = floorY(j);
          put(s, 0, y - .04, lw, .17, 0, deep, mul(trim, .96), CONCRETE);
          if (d.glassRail) { put(s, 0, y + .58, lw, .92, deep - .05, deep - .03, [.60, .70, .72], GLASSY); put(s, 0, y + 1.08, lw, .05, deep - .07, deep, frame, PLAIN); for (let k = 0; k <= nb; k++) put(s, at(k) * lw / len, y + .55, .05, 1.05, deep - .06, deep - .01, frame, PLAIN); }
          else { put(s, 0, y + .50, lw, 1.0, deep - .12, deep, trim, clad === STUCCO ? STUCCO : d.T.id === "danchi" ? CONCRETE : clad); put(s, 0, y + 1.06, lw, .05, deep - .1, deep - .03, frame, PLAIN); }
          for (const q of [-1, 1]) put(s, q * (lw / 2 - .05), y + .5, .1, 1.05, .1, deep, trim, STUCCO);
          for (let k = 0; k < nb; k += unit) {
            const u = at(k), m = r(), full = k + unit <= nb;          // (an odd bay at the end is half a home: no room for a pole)
            if (k) put(s, u, y + 1.1, .05, 2.1, P, deep - .14, [.82, .83, .80], PLAIN);          // the screen between two homes
            if (lean) continue;
            if (m < .75) put(s, u + .62, y + .38, .78, .56, P + .1, P + .4, [.86, .87, .85], PLAIN);           // the outdoor unit
            if (full && m > .3) { put(s, u + bw, y + 1.62, bw * 1.5, .03, deep - .5, deep - .47, [.75, .76, .77], PLAIN);           // the laundry pole, and the day's washing
              if (m > .62) for (let q = 0; q < 4; q++) if (r() < .7) put(s, u + bw * .5 + q * .55, y + 1.32, .42, .56 + r() * .2, deep - .5, deep - .47, pick(r, [[.92, .92, .9], [.55, .66, .78], [.84, .60, .58], [.35, .38, .46], [.93, .88, .72]]), STUCCO); }
            if (full && m > .2 && m < .3) put(s, u + bw, y + .78, 1.4, .8, deep - .02, deep + .1, pick(r, [[.90, .84, .86], [.84, .89, .93], [.94, .92, .84]]), STUCCO);      // a futon airing over the front
          }
        }
        continue;
      }
      // windows in a wall: the spandrel under each row, the pier between two, and a sill that throws the rain clear
      const pierP = d.piers ? P : P - .002, spanP = d.piers ? P * .45 : P;
      for (let j = 0; j <= n; j++) {
        const a = j ? floorY(j - 1) + y1 : gh - .01, z = j < n ? floorY(j) + y0 : H;
        put(s, 0, (a + z) / 2, len + 2 * spanP, z - a, -.05, spanP, wall, clad);
        if (j < n) {
          if (d.ww >= 1) put(s, 0, z + .02, len + 2 * spanP, .07, -.02, spanP + .05, mul(trim, 1), PLAIN);
          else for (let k = 0; k < nb; k++) put(s, at(k) + bw / 2, z + .02, d.ww * bw + .12, .07, -.02, spanP + .06, trim, clad === BRICK || clad === STONE ? STONE : PLAIN);
        }
      }
      if (d.ww < 1) for (let k = 0; k <= nb; k++) { const e = k === 0 ? 1 : k === nb ? -1 : 0, half = (1 - d.ww) * bw / 2; put(s, at(k) + e * (half - pierP) / 2, (gh + H) / 2, e ? half + pierP : 2 * half, H - gh, -.05, pierP, wall, clad); }
      else for (const q of [-1, 1]) put(s, q * (len / 2 - .2 + spanP / 2), (gh + H) / 2, .4 + spanP, H - gh, -.05, spanP - .002, wall, clad);
      // opening lights in the glass: a deeper frame round one pane here and there
      if (!lean) for (let j = 0; j < Math.min(n, 9); j++) for (let k = 0; k < nb; k++) if (r() < .22) {
        const w1 = d.ww * bw / d.mull, u = at(k) + bw / 2 - d.ww * bw / 2 + w1 * (.5 + Math.floor(r() * d.mull)), y = floorY(j) + (y0 + y1) / 2, h = y1 - y0 - .08;
        put(s, u, y + h / 2 - .03, w1, .06, 0, .07, frame, PLAIN); put(s, u, y - h / 2 + .03, w1, .06, 0, .07, frame, PLAIN); put(s, u - w1 / 2, y, .06, h, 0, .07, frame, PLAIN); put(s, u + w1 / 2, y, .06, h, 0, .07, frame, PLAIN);
      }
    }
    const g = new THREE.Group(); if (B.b.length) { const m = mesh(B, Math.min(.998, d.seed)); if (d.kind === 2) m.customDepthMaterial = depthMaterial(); g.add(m); }
    g.position.set(b.c[0], b.y, b.c[1]); g.rotation.y = (b.yaw || 0) * Math.PI / 180; g.userData.tris = B.b.length * 2;
    return g;
  };
  // how far the built half reaches this frame (0: none), and how many lamps are on by the census
  EX.tick = function (R) {
    U.exNear.value = R > 0 ? R * .8 : 0;
    const l = window.realism && window.realism.windowLife;      // (x homes, y offices, z shops, w civic halls)
    if (l) U.exLife.value.copy(l);
    if (!gfx.high || typeof DETAIL === "undefined" || typeof camera === "undefined" || (EX.beat = (EX.beat || 0) + 1) % 12) return;
    const c = camera.position;
    DETAIL.active.forEach((g, b) => { const m = b.ex && b.ex.kind === 2 && g.children[0]; if (m) m.castShadow = Math.hypot(b.c[0] - c.x, b.c[1] - c.z) < 130; });
  };
  EX.report = () => ({ version: EX.version, on: EX.on, buildings: EX.count, kinds: EX.kinds, near: +U.exNear.value.toFixed(0), lit: U.exLife.value.toArray().map(v => +v.toFixed(2)) });
})();
