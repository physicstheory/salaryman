// The shoreline (window.SHORE, off with ?shore=0).
//
// The island's ground is a sample every nineteen metres with flat triangles between, and where flat triangles meet a flat sea the water's
// edge is a zigzag with nineteen-metre teeth. Along the coast this file rounds the ground off instead:
//
//   plan(world)   when the map is made: the samples beside the sea are relaxed a little, and each gets a weight (world.shoreW): 1 on a
//                 natural beach, 0 at a road, a town, an airfield, a cliff or anywhere inland
//   lift(...)     the ground between the samples there: a smooth curve through them (a cubic B-spline) instead of flat triangles, with the
//                 low horns and hollows waves leave along a beach. Where the weight is 0 it is exactly the flat triangle, so nothing tears.
//   GLSL          the same sum for the shaders that need to know where the sand is (game/ocean.js, game/nextgen.js). Word for word.
//   build(...)    the ground drawn that way: every such square cut six by six, coarser far off
//
// Everything that stands on the ground gets it through world.sampleHeight. Test: node Game/tools/sea-test.mjs
(function () {
  "use strict";
  if (/[?&]shore=0\b/.test(location.search)) return;
  const S = window.SHORE = { on: true };
  const FINE = 6, TILE = 16, NEAR = 650;      // cuts to a cell, cells to a tile, metres at which a tile drops to a third of the cuts

  S.plan = function (w, roads) {
    const X = GRID_X, Z = GRID_Z, n = X * Z, H = w.height, m = new Uint8Array(n), dist = new Uint8Array(n).fill(255), sea = new Uint8Array(n);
    // the sea is the low ground that the edge of the map can reach
    let q = []; const put = i => { if (!sea[i] && H[i] < 0) { sea[i] = 1; q.push(i); } };
    for (let x = 0; x < X; x++) { put(x); put(n - 1 - x); } for (let z = 0; z < Z; z++) { put(z * X); put(z * X + X - 1); }
    const beside = (i, f) => { const x = i % X; if (x > 0) f(i - 1); if (x < X - 1) f(i + 1); if (i >= X) f(i - X); if (i < n - X) f(i + X); };
    for (let k = 0; k < q.length; k++) beside(q[k], put);
    // how many samples from the waterline
    q = []; for (let i = 0; i < n; i++) if (!sea[i]) beside(i, j => { if (sea[j]) { if (dist[i]) { dist[i] = 0; q.push(i); } if (dist[j]) { dist[j] = 0; q.push(j); } } });
    for (let k = 0; k < q.length; k++) { const d = dist[q[k]] + 1; if (d > 4) break; beside(q[k], j => { if (dist[j] > d) { dist[j] = d; q.push(j); } }); }
    for (let i = 0; i < n; i++) m[i] = dist[i] <= 4 && H[i] > -9 && H[i] < 14 ? 1 : 0;
    // keep off whatever was laid on the ground before this
    const clear = (x, z, r) => { for (let j = Math.max(0, Math.ceil((z - r) / CELL)); j <= Math.min(Z - 1, Math.floor((z + r) / CELL)); j++) for (let i = Math.max(0, Math.ceil((x - r) / CELL)); i <= Math.min(X - 1, Math.floor((x + r) / CELL)); i++) m[j * X + i] = 0; };
    if (roads) roads.grid.forEach(l => l.forEach(e => clear(e[0], e[1], e[2] + CELL * 1.5)));
    (w.cities || []).forEach(c => (c.plots || []).forEach(p => clear(p.centre[0], p.centre[1], Math.hypot(p.size[0], p.size[1]) / 2 + CELL * 1.5)));
    (w.links || []).forEach(L => L.road.pts.forEach(p => clear(p[0], p[2], 40)));
    (w._roadKeepOut || []).forEach(k => { if (k.r) clear(k.x, k.z, k.r + CELL * 1.5); });
    (w.airports || []).forEach(a => { for (let u = -a.sx / 2 - 40; u <= a.sx / 2 + 40; u += 30) for (let v = -160; v <= a.sz; v += 30) { const p = fromRectLocal(u, v, a.cx, a.cz, a.yaw); clear(p[0], p[1], 45); } });
    const W = w.shoreW = new Float32Array(n);
    for (let z = 1; z < Z - 1; z++) for (let x = 1; x < X - 1; x++) { const i = z * X + x; if (m[i]) W[i] = (m[i - 1] + m[i + 1] + m[i - X] + m[i + X] + m[i - X - 1] + m[i - X + 1] + m[i + X - 1] + m[i + X + 1]) / 8; }
    for (let it = 0; it < 5; it++) {
      const o = H.slice();
      for (let i = X; i < n - X; i++) if (W[i] > 0) H[i] += W[i] * 0.6 * ((o[i - 1] + o[i + 1] + o[i - X] + o[i + X]) / 6 + (o[i - X - 1] + o[i - X + 1] + o[i + X - 1] + o[i + X + 1]) / 12 - o[i]);
    }
    const C = w.shoreCell = new Uint8Array(n); let count = 0;
    for (let z = 0; z < Z - 1; z++) for (let x = 0; x < X - 1; x++) { const i = z * X + x; if (W[i] + W[i + 1] + W[i + X] + W[i + X + 1] > 0) { C[i] = 1; count++; } }
    console.log("[Konto] the shore: " + count + " squares of beach rounded off");
  };

  // (cx, cz): the cell; (u, v): where in it, 0 to 1; flat: the height of the flat triangle there
  S.lift = function (w, cx, cz, u, v, flat) {
    const X = GRID_X, W = w.shoreW, H = w.height, i = cz * X + cx;
    const k = (W[i] * (1 - u) + W[i + 1] * u) * (1 - v) + (W[i + X] * (1 - u) + W[i + X + 1] * u) * v;
    if (k <= 0) return flat;
    const a0 = (1 - u) * (1 - u) * (1 - u) / 6, a1 = (4 - 6 * u * u + 3 * u * u * u) / 6, a3 = u * u * u / 6, a2 = 1 - a0 - a1 - a3;
    const b0 = (1 - v) * (1 - v) * (1 - v) / 6, b1 = (4 - 6 * v * v + 3 * v * v * v) / 6, b3 = v * v * v / 6, b2 = 1 - b0 - b1 - b3;
    const row = j => H[j - 1] * a0 + H[j] * a1 + H[j + 1] * a2 + H[j + 2] * a3;
    const s = row(i - X) * b0 + row(i) * b1 + row(i + X) * b2 + row(i + 2 * X) * b3;
    return flat + (s - flat) * k + S.horns(cx + u, cz + v, s) * k;
  };
  // the horns and hollows, in grid squares, strongest at the top of the wash and gone a metre and a half either way
  S.horns = function (gx, gz, y) {
    const e = (y - 0.35) / 1.1, f = Math.max(0, 1 - e * e);
    return 0.085 * f * f * (Math.sin(gx * 3.1 + 1.7 * Math.sin(gz * 0.61)) * Math.sin(gz * 2.7 + 1.9 * Math.sin(gx * 0.53)) + 0.8 * Math.sin(gx * 1.07 - gz * 0.83 + 2.0) + 0.6 * Math.sin(gx * 0.71 + gz * 1.31));
  };
  // t: height in r, the weight in g, how much of the horns in b. g: the point in grid squares, n: the size of the grid.
  S.GLSL = `
float shoreGround(sampler2D t, vec2 p, vec2 n) {
  vec2 g = clamp(p, vec2(0.0), n - 1.001), c = floor(g), f = g - c;
  vec3 b = texture2D(t, (c + vec2(0.5, 1.5)) / n).rgb, d = texture2D(t, (c + vec2(1.5, 0.5)) / n).rgb, a = texture2D(t, (c + 0.5) / n).rgb, e = texture2D(t, (c + 1.5) / n).rgb;
  float flat_ = f.x + f.y <= 1.0 ? a.r + f.x * (d.r - a.r) + f.y * (b.r - a.r) : e.r + (1.0 - f.x) * (b.r - e.r) + (1.0 - f.y) * (d.r - e.r);
  vec2 k = mix(mix(a.gb, d.gb, f.x), mix(b.gb, e.gb, f.x), f.y);
  if (k.x <= 0.0) return flat_;
  // the sixteen samples of the curve in four reads
  vec2 q = 1.0 - f, w0 = q * q * q / 6.0, w1 = (4.0 - 6.0 * f * f + 3.0 * f * f * f) / 6.0, w3 = f * f * f / 6.0, w2 = 1.0 - w0 - w1 - w3, A = w0 + w1, B = w2 + w3;
  vec2 lo = (c - 0.5 + w1 / A) / n, hi = (c + 1.5 + w3 / B) / n;
  float s = (texture2D(t, lo).r * A.x + texture2D(t, vec2(hi.x, lo.y)).r * B.x) * A.y + (texture2D(t, vec2(lo.x, hi.y)).r * A.x + texture2D(t, hi).r * B.x) * B.y;
  float y = (s - 0.35) / 1.1, h = max(0.0, 1.0 - y * y);
  h *= 0.085 * h * (sin(g.x * 3.1 + 1.7 * sin(g.y * 0.61)) * sin(g.y * 2.7 + 1.9 * sin(g.x * 0.53)) + 0.8 * sin(g.x * 1.07 - g.y * 0.83 + 2.0) + 0.6 * sin(g.x * 0.71 + g.y * 1.31));
  return flat_ + (s - flat_) * k.x + h * k.y;
}
`;
  // is the square that starts at sample i drawn here rather than with the rest of the ground?
  S.has = (w, i) => !!(w.shoreCell && w.shoreCell[i]);

  // geo: the whole island's grid, in the group's own space. Shares its attributes' layout so the ground's material draws both.
  S.build = function (w, geo, group, mat) {
    S.tiles = []; if (!w.shoreCell) return;
    const X = GRID_X, P = geo.attributes.position.array, N = geo.attributes.normal.array, K = geo.attributes.color.array, L = geo.attributes.splat.array, N1 = TILE * FINE + 1;
    const ground = (gx, gz) => w.sampleHeight(gx * CELL, gz * CELL), map = new Int32Array(N1 * N1);
    let tris = 0;
    for (let tz = 0; tz < GRID_Z - 1; tz += TILE) for (let tx = 0; tx < X - 1; tx += TILE) {
      const cells = []; for (let z = tz; z < Math.min(tz + TILE, GRID_Z - 1); z++) for (let x = tx; x < Math.min(tx + TILE, X - 1); x++) if (w.shoreCell[z * X + x]) cells.push([x, z]);
      if (!cells.length) continue;
      map.fill(-1); const pos = [], nor = [], col = [], spl = [], uv = [], fine = [], far = [];
      let y0 = 1e9, y1 = -1e9;
      const vert = (x, z, a, b) => {
        const key = ((z - tz) * FINE + b) * N1 + (x - tx) * FINE + a; if (map[key] >= 0) return map[key];
        const u = a / FINE, v = b / FINE, i = z * X + x, q = [i, i + 1, i + X, i + X + 1], k = [(1 - u) * (1 - v), u * (1 - v), (1 - u) * v, u * v], mixed = (A, s, c) => A[q[0] * s + c] * k[0] + A[q[1] * s + c] * k[1] + A[q[2] * s + c] * k[2] + A[q[3] * s + c] * k[3];
        const gx = x + u, gz = z + v, y = ground(gx, gz), e = 0.11;
        const wt = w.shoreW[q[0]] * k[0] + w.shoreW[q[1]] * k[1] + w.shoreW[q[2]] * k[2] + w.shoreW[q[3]] * k[3], t = Math.min(1, wt * 2);
        let nx = mixed(N, 3, 0), ny = mixed(N, 3, 1), nz = mixed(N, 3, 2);
        if (t > 0) { const sx = (ground(gx + e, gz) - ground(gx - e, gz)) / (2 * e * CELL), sz = (ground(gx, gz + e) - ground(gx, gz - e)) / (2 * e * CELL), l = Math.hypot(sx, 1, sz); nx += (-sx / l - nx) * t; ny += (1 / l - ny) * t; nz += (-sz / l - nz) * t; }
        pos.push(P[i * 3] + u * CELL, y, P[i * 3 + 2] + v * CELL); nor.push(nx, ny, nz); uv.push(0, 0);
        for (let c = 0; c < 3; c++) col.push(mixed(K, 3, c)); for (let c = 0; c < 4; c++) spl.push(mixed(L, 4, c));
        if (y < y0) y0 = y; if (y > y1) y1 = y;
        return map[key] = pos.length / 3 - 1;
      };
      const cut = (out, st) => cells.forEach(([x, z]) => { for (let b = 0; b < FINE; b += st) for (let a = 0; a < FINE; a += st) { const p = vert(x, z, a, b), r = vert(x, z, a, b + st), s = vert(x, z, a + st, b + st), t = vert(x, z, a + st, b); out.push(p, r, t, r, s, t); } });
      cut(fine, 1); cut(far, FINE / 2 | 0);
      const g = new THREE.BufferGeometry(), set = (k, a, s) => g.setAttribute(k, new THREE.BufferAttribute(new Float32Array(a), s));
      set("position", pos, 3); set("normal", nor, 3); set("uv", uv, 2); set("color", col, 3); set("splat", spl, 4);
      const I = new Uint16Array(fine.length + far.length); I.set(fine); I.set(far, fine.length); g.setIndex(new THREE.BufferAttribute(I, 1));
      const x = P[(tz * X + tx) * 3] + TILE * CELL / 2, z = P[(tz * X + tx) * 3 + 2] + TILE * CELL / 2;
      g.boundingSphere = new THREE.Sphere(new THREE.Vector3(x, (y0 + y1) / 2, z), Math.hypot(TILE * CELL * 0.71, (y1 - y0) / 2) + 1);
      const mesh = new THREE.Mesh(g, mat); mesh.name = "shore"; mesh.receiveShadow = true; group.add(mesh);
      // near or far, settled as it is drawn: the range is read again for the next frame, which at this distance nobody can see
      const c = new THREE.Vector3(x + group.position.x, 0, z + group.position.z), near = [0, fine.length], away = [fine.length, far.length];
      g.setDrawRange(away[0], away[1]);
      mesh.onBeforeRender = (r, s, cam) => { const e = cam.matrixWorld.elements, k = Math.hypot(e[12] - c.x, e[13], e[14] - c.z) < NEAR ? near : away; g.setDrawRange(k[0], k[1]); };
      S.tiles.push(mesh); tris += fine.length / 3;
    }
    console.log("[Konto] the shore drawn in " + S.tiles.length + " tiles, " + Math.round(tris / 1000) + "k triangles if all were near");
  };
})();
