// The temples in the countryside (window.TEMPLES). Duncan, 2027-01-02: "There should be temples in the countryside that you might stumble into."
//
// LAND.plan (game/countryside.js) finds a dozen hollows and hillsides out of sight of the roads and brings a dirt track to each. This builds what
// stands there, five kinds of place:
//   pagoda   a five-storey pagoda and its hall, a bronze burner for incense         inari   a tunnel of vermilion gates up to a fox shrine
//   zen      a great hall behind its gate, a raked garden, a bell you can ring      jizo    a small hall and sixty little stone figures in red bibs
//   moss     what is left of a temple nobody came back to: a stone Buddha, broken columns, moss over all of it
//
// Nothing tells you they are there. No sign on the road, no question mark on the map: you see a roof over the trees or follow a track. Once you
// have been, it is on your map for good. What you can do there calms Seiko down and counts as a decent thing to do.
//
// Each kind is built once and stood in two or three places. Roofs are tile by tile; paving and the ruin wear the mossy stone scan (Poly Haven,
// CC0). Real materials, not clay, like the buildings in town. Dial 5550333 (TEMPLE) to be taken to the next one. Off: ?temples=0.
// Console: TEMPLES.list(), TEMPLES.go(i).
(function () {
  "use strict";
  const T = window.TEMPLES = { on: true, found: {}, sites: [], list: () => T.sites.map((t, i) => i + " " + t.kind + " " + t.name + " @" + Math.round(t.x) + "," + Math.round(t.z) + (T.found[t.id] ? " (found)" : "")), go: i => go(i) };
  if (/[?&](temples|land)=0\b/.test(location.search) || typeof THREE === "undefined" || typeof pbrMat !== "function") { T.on = false; return; }
  const lerp = (a, b, t) => a + (b - a) * t, clamp = (x, a, b) => Math.max(a, Math.min(b, x)), TAU = Math.PI * 2;
  let M = null, root = null, goI = 0; const protos = {}, done = {};

  // ================================================================ materials ================================================================
  const real = m => { const was = m.onBeforeCompile, key = m.customProgramCacheKey; m.onBeforeCompile = function (sh, r) { was.call(m, sh, r); sh.fragmentShader = "#define CLAY_OFF\n" + sh.fragmentShader; }; m.customProgramCacheKey = () => "temple|" + key.call(m); return m; };
  const scan = (name, size, tint) => {
    const L = new THREE.TextureLoader(), t = (u, srgb) => { const x = L.load(u); x.wrapS = x.wrapT = THREE.RepeatWrapping; x.repeat.set(1 / size, 1 / size); x.anisotropy = 4; if (srgb) x.encoding = THREE.sRGBEncoding; return x; }, hi = typeof gfx === "undefined" || gfx.high, o = { map: t(name + ".jpg", true), color: tint || 0xffffff };
    return real(hi ? new THREE.MeshStandardMaterial(Object.assign(o, { normalMap: t(name + "_nor.jpg"), roughness: 0.95, metalness: 0 })) : new THREE.MeshLambertMaterial(o));
  };
  function materials() {
    if (M) return M; const lin = c => new THREE.Color(c).convertSRGBToLinear(), p = (k, c, o) => real(pbrMat(k, lin(c), o));
    M = { red: p("paint", 0xa8321c), wood: p("wood", 0x6b4a2e), dark: p("wood", 0x3a281b), grey: p("wood", 0x7d7365), plaster: p("concrete", 0xe9e3d4), tile: p("stone", 0x454a50), tileEnd: p("stone", 0x5a6066), copper: p("stone", 0x5e8a78), thatch: p("fabric", 0x6d5a3c), stone: p("stone", 0x787468), pale: p("stone", 0x9a9586), gravel: p("concrete", 0xc9c4b6),
      bronze: p("metal", 0x6d6a4a), gold: p("metal", 0xc79a3a), cloth: p("fabric", 0xb3261e), rope: p("fabric", 0xcdb98a), moss: scan("art/nature/moss_stone", 2.2), mossy: scan("art/terrain/rock_moss", 2.6), paper: null };
    for (const m of [M.tile, M.copper, M.thatch]) m.side = THREE.DoubleSide;      // (from the steps you look up over the wall at the inside of the roof behind)
    const glow = pbrMat("paint", lin(0xe8dcc0)); glow.emissive = new THREE.Color(0xffb35c); glow.emissiveIntensity = 0.05; M.paper = real(glow);
    try { nightMats.push({ m: M.paper, gain: 1.5, floor: 0.05 }); } catch (e) { /* no night list */ }
    return M;
  }

  // ================================================================ building =================================================================
  // shapes in the place's own frame (+z looks down the approach), one mesh for each material
  const GEO = {}, geo = (k, f) => GEO[k] || (GEO[k] = f().toNonIndexed ? (g => g.index ? g.toNonIndexed() : g)(f()) : f());
  function builder() {
    const by = new Map(), m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), s = new THREE.Vector3(), v = new THREE.Vector3(), nm = new THREE.Matrix3();
    const buf = mat => { let b = by.get(mat); if (!b) by.set(mat, b = { P: [], N: [], U: [] }); return b; };
    // the texture of a scan lies flat on whichever way a face looks, in metres
    const put = (b, x, y, z, nx, ny, nz) => { b.P.push(x, y, z); b.N.push(nx, ny, nz); const ax = Math.abs(nx), ay = Math.abs(ny), az = Math.abs(nz); if (ay >= ax && ay >= az) b.U.push(x, z); else if (ax > az) b.U.push(z, y); else b.U.push(x, y); };
    const add = (mat, g, x, y, z, sx, sy, sz, ry, rx, rz) => { const b = buf(mat); e.set(rx || 0, ry || 0, rz || 0, "YXZ"); q.setFromEuler(e); m4.compose(p.set(x, y, z), q, s.set(sx, sy, sz)); nm.getNormalMatrix(m4); const P = g.attributes.position.array, N = g.attributes.normal.array;
      for (let i = 0; i < P.length; i += 3) { v.set(N[i], N[i + 1], N[i + 2]).applyMatrix3(nm).normalize(); const a = v.x, c = v.y, d = v.z; v.set(P[i], P[i + 1], P[i + 2]).applyMatrix4(m4); put(b, v.x, v.y, v.z, a, c, d); } };
    const B = {
      box: (mat, w, h, d, x, y, z, ry, rx, rz) => add(mat, geo("box", () => new THREE.BoxGeometry(1, 1, 1)), x, y, z, w, h, d, ry, rx, rz),
      cyl: (mat, rt, rb, h, x, y, z, n, rx, rz) => add(mat, geo("cyl" + (n || 12) + ":" + (rt / rb).toFixed(2), () => new THREE.CylinderGeometry(rt / rb, 1, 1, n || 12)), x, y, z, rb, h, rb, 0, rx, rz),
      ball: (mat, rx, ry, rz, x, y, z, yaw, pitch) => add(mat, geo("ball", () => new THREE.SphereGeometry(1, 14, 10)), x, y, z, rx, ry, rz, yaw, pitch),
      ring: (mat, r, t, x, y, z, rx) => add(mat, geo("ring" + (t / r).toFixed(2), () => new THREE.TorusGeometry(1, t / r, 6, 20)), x, y, z, r, r, r, 0, rx === undefined ? Math.PI / 2 : rx),
      quad: (mat, a, b2, c, d) => { const b = buf(mat), ux = b2[0] - a[0], uy = b2[1] - a[1], uz = b2[2] - a[2], wx = d[0] - a[0], wy = d[1] - a[1], wz = d[2] - a[2]; let nx = uy * wz - uz * wy, ny = uz * wx - ux * wz, nz = ux * wy - uy * wx; const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l; [a, b2, c, a, c, d].forEach(o => put(b, o[0], o[1], o[2], nx, ny, nz)); },
      finish: group => { let n = 0; by.forEach((b, mat) => { const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(b.P, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(b.N, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(b.U, 2)); const o = new THREE.Mesh(g, mat); o.castShadow = o.receiveShadow = true; group.add(o); n += b.P.length / 9; }); by.clear(); return n; }
    };
    return B;
  }

  // A tiled roof, hipped: w by d at the eaves, its ridge r long, h high. It sags towards the eaves and sweeps up at the corners; every row of round
  // tiles is there. (cx, cz, yaw) lets a small one stand anywhere.
  function roof(B, w, d, r, y, h, o) {
    o = o || {}; const cx = o.x || 0, cz = o.z || 0, yaw = o.yaw || 0, lift = o.lift === undefined ? 0.45 : o.lift, mat = o.mat || M.tile, body = o.body || [w * 0.6, d * 0.6], pitch = o.pitch || 0.30, ca = Math.cos(yaw), sa = Math.sin(yaw), at = (x, yy, z) => [cx + x * ca + z * sa, yy, cz - x * sa + z * ca];
    const curve = t => h * (0.42 * t + 0.58 * Math.pow(t, 1.9));
    for (let side = 0; side < 4; side++) {
      // along the eave x runs -W..W; z is how far in from the middle the eave is
      const W = (side % 2 ? d : w) / 2, D = (side % 2 ? w : d) / 2, run = (side % 2 ? (w - r) / 2 : d / 2), half = side % 2 ? 0 : r / 2, n = Math.max(6, Math.round(W * 2 / pitch / 2) * 2), rows = o.rows || 7, turn = side * Math.PI / 2, ct = Math.cos(turn), st = Math.sin(turn);
      const pt = (i, t, under) => { const x = -W + 2 * W * i / n, tm = Math.min(1, (W - Math.abs(x)) / Math.max(0.01, W - half)), tt = tm * t, k = Math.pow(Math.abs(x) / W, 5), yy = y + curve(tt) + lift * k * Math.pow(1 - tt, 2) + (under ? -0.20 : (i % 2 ? 0.055 : 0)), z = D - run * tt; return at(x * ct + z * st, yy, -x * st + z * ct); };
      for (let i = 0; i < n; i++) { for (let j = 0; j < rows; j++) B.quad(mat, pt(i, j / rows), pt(i + 1, j / rows), pt(i + 1, (j + 1) / rows), pt(i, (j + 1) / rows)); }
      const m = Math.max(4, Math.round(n / 4) * 1), step = n / m, lim = 1 - (side % 2 ? body[0] / 2 - r / 2 : body[1] / 2) / run;
      for (let i = 0; i < m; i++) { const a = i * step, b = a + step; B.quad(M.dark, pt(b, 0, 1), pt(a, 0, 1), pt(a, clamp(lim + 0.15, 0.1, 1), 1), pt(b, clamp(lim + 0.15, 0.1, 1), 1)); const u = pt(a, 0, 1), v = pt(b, 0, 1); B.quad(o.edge || M.dark, u, v, [v[0], v[1] + 0.21, v[2]], [u[0], u[1] + 0.21, u[2]]); }
      // rafters, end on under the eave
      const raf = Math.round(W * 2 / 0.5); for (let i = 1; i < raf; i++) { const x = -W + 2 * W * i / raf, k = Math.pow(Math.abs(x) / W, 5), reach = Math.min(run * 0.55, (W - Math.abs(x)) * 1.0); if (reach < 0.2) continue; const z = D - 0.08 - reach / 2, q = at(x * ct + z * st, y - 0.27 + curve(reach / run / 2) + lift * k * 0.7, -x * st + z * ct); B.box(o.rafter || M.wood, 0.09, 0.11, reach, q[0], q[1], q[2], yaw + turn, Math.atan2(curve(reach / run), reach)); }
      // the ridge down each corner, with its end tile turned up
      let pr = null; for (let j = 0; j <= 6; j++) { const t = j / 6, x = lerp(W, half, t), z = D - run * t, q = at(x * ct + z * st, y + curve(t) + lift * Math.pow(1 - t, 2) + 0.10, -x * st + z * ct); if (pr) { const L = Math.hypot(q[0] - pr[0], q[1] - pr[1], q[2] - pr[2]); B.box(M.tileEnd, 0.24, 0.22, L * 1.03, (q[0] + pr[0]) / 2, (q[1] + pr[1]) / 2, (q[2] + pr[2]) / 2, Math.atan2(q[0] - pr[0], q[2] - pr[2]), -Math.asin((q[1] - pr[1]) / L)); } else B.ball(M.tileEnd, 0.20, 0.26, 0.20, q[0], q[1] + 0.12, q[2]); pr = q; }
    }
    if (r > 0.1) { const q = at(0, y + h + 0.16, 0); B.box(M.tileEnd, r + 0.5, 0.46, 0.34, q[0], q[1], q[2], yaw); B.box(mat, r + 0.7, 0.10, 0.46, q[0], q[1] + 0.26, q[2], yaw); for (const s of [-1, 1]) { const e = at(s * (r / 2 + 0.3), y + h + 0.30, 0); B.box(M.tileEnd, 0.18, 0.86, 0.66, e[0], e[1], e[2], yaw); B.ball(M.tileEnd, 0.12, 0.30, 0.12, e[0], e[1] + 0.5, e[2]); } }
  }
  // three steps of carved blocks between a post and the eave
  const bracket = (B, mat, x, y, z) => { B.box(mat, 0.42, 0.20, 0.42, x, y + 0.10, z); B.box(mat, 0.95, 0.18, 0.24, x, y + 0.29, z); B.box(mat, 0.24, 0.18, 0.95, x, y + 0.29, z); };
  // a room of posts, rails and panels: w by d, h high, on the floor y. front: how many of the bays in front are paper screens
  function room(B, w, d, h, y, o) {
    o = o || {}; const x0 = o.x || 0, z0 = o.z || 0, post = o.post || M.wood, wall = o.wall || M.plaster, nx = o.nx || Math.max(3, Math.round(w / 2.4)), nz = o.nz || Math.max(2, Math.round(d / 2.4)), t = o.t || 0.15;
    B.box(wall, w - 0.16, h, d - 0.16, x0, y + h / 2, z0);
    const line = (n, L, fx) => { for (let i = 0; i <= n; i++) fx(-L / 2 + L * i / n, i); };
    line(nx, w, x => { for (const s of [-1, 1]) { B.cyl(post, t, t, h, x0 + x, y + h / 2, z0 + s * d / 2, 10); if (o.brackets) bracket(B, post, x0 + x, y + h, z0 + s * d / 2); } }); line(nz, d, (z, i) => { if (i === 0 || i === nz) return; for (const s of [-1, 1]) { B.cyl(post, t, t, h, x0 + s * w / 2, y + h / 2, z0 + z, 10); if (o.brackets) bracket(B, post, x0 + s * w / 2, y + h, z0 + z); } });
    for (const yy of [0.12, h * 0.72, h - 0.12]) { for (const s of [-1, 1]) { B.box(post, w + 0.3, 0.20, 0.12, x0, y + yy, z0 + s * (d / 2 + 0.02)); B.box(post, 0.12, 0.20, d + 0.3, x0 + s * (w / 2 + 0.02), y + yy, z0); } }
    // the front: paper screens in a lattice, lit from inside after dark
    const bay = w / nx, H = h * 0.72 - 0.34; for (let i = 0; i < nx; i++) { const x = x0 - w / 2 + bay * (i + 0.5), z = z0 + d / 2 - 0.03, yy = y + 0.22 + H / 2; if (o.doors !== undefined && Math.abs(i - (nx - 1) / 2) <= o.doors / 2) { B.box(post, bay - t * 2, H, 0.08, x, yy, z); for (let k = 0; k < 4; k++) B.box(M.dark, 0.05, H, 0.11, x - bay * 0.36 + k * bay * 0.24, yy, z); B.box(M.gold, 0.16, 0.16, 0.12, x, yy, z + 0.02); continue; }
      B.box(M.paper, bay - t * 2, H, 0.05, x, yy, z); const c = Math.max(3, Math.round(bay / 0.34)); for (let k = 0; k <= c; k++) B.box(post, 0.035, H, 0.08, x - (bay / 2 - t) + (bay - t * 2) * k / c, yy, z + 0.01); for (let k = 0; k <= 5; k++) B.box(post, bay - t * 2, 0.035, 0.08, x, y + 0.22 + H * k / 5, z + 0.01); }
  }
  const veranda = (B, w, d, y, o) => { const r = o || M.grey, e = 1.3; B.box(r, w + e * 2, 0.14, d + e * 2, 0, y - 0.07, 0); for (let i = 0; i <= 8; i++) for (const s of [-1, 1]) { B.cyl(M.dark, 0.09, 0.09, y, -w / 2 - e * 0.8 + (w + e * 1.6) * i / 8, y / 2, s * (d / 2 + e * 0.8), 8); }
    for (const s of [-1, 1]) { B.box(r, 0.09, 0.09, d + e * 2, s * (w / 2 + e - 0.1), y + 0.62, 0); B.box(r, 0.06, 0.06, d + e * 2, s * (w / 2 + e - 0.1), y + 0.34, 0); for (let k = 0; k <= 5; k++) B.box(r, 0.08, 0.68, 0.08, s * (w / 2 + e - 0.1), y + 0.32, -(d / 2 + e - 0.1) + (d + e * 2 - 0.2) * k / 5); const L = w / 2 + e - 1.9; B.box(r, L, 0.09, 0.09, s * (1.9 + L / 2), y + 0.62, d / 2 + e - 0.1); B.box(r, L, 0.06, 0.06, s * (1.9 + L / 2), y + 0.34, d / 2 + e - 0.1); B.box(r, 0.13, 0.95, 0.13, s * 1.9, y + 0.42, d / 2 + e - 0.1); B.ball(M.bronze, 0.10, 0.14, 0.10, s * 1.9, y + 0.98, d / 2 + e - 0.1); } };
  const steps = (B, mat, w, y, z, n) => { for (let i = 0; i < n; i++) B.box(mat, w, y * (n - i) / n, 0.36, 0, y * (n - i) / n / 2, z + i * 0.36); };
  const lantern = (B, S, x, z, k, mat) => { k = k || 1; mat = mat || M.stone; const c = (rt, rb, h, y, n) => B.cyl(mat, rt * k, rb * k, h * k, x, y * k, z, n); c(0.34, 0.42, 0.20, 0.10, 6); c(0.13, 0.17, 0.95, 0.66, 10); c(0.36, 0.20, 0.18, 1.22, 6); B.box(M.paper, 0.30 * k, 0.30 * k, 0.30 * k, x, 1.48 * k, z); for (const a of [-1, 1]) for (const b of [-1, 1]) B.box(mat, 0.09 * k, 0.34 * k, 0.09 * k, x + a * 0.17 * k, 1.47 * k, z + b * 0.17 * k); c(0.10, 0.56, 0.30, 1.78, 6); B.ball(mat, 0.10 * k, 0.14 * k, 0.10 * k, x, 2.02 * k, z); S.solid.push([x, z, 0.5 * k, 0.5 * k, 2 * k]); S.lamps.push([x, 1.5 * k, z]); };
  // the way in: worn flags, no two the same, moss in the joints
  const paving = (B, z0, z1, w) => { let s = 5; const r = () => { s = (s * 16807) % 2147483647; return s / 2147483647; }; for (let z = z0; z < z1; z += 0.82) { let x = -w / 2; while (x < w / 2 - 0.2) { const q = Math.min(0.55 + r() * 0.6, w / 2 - x); B.box(M.moss, q - 0.05, 0.14, 0.77, x + q / 2, 0.02 + r() * 0.025, z + 0.4, (r() - 0.5) * 0.05); x += q; } } };
  const box = (B, S, z) => { B.box(M.wood, 1.5, 0.72, 0.62, 0, 0.36, z); for (let i = 0; i < 9; i++) B.box(M.dark, 0.06, 0.05, 0.60, -0.62 + i * 0.155, 0.745, z); S.solid.push([0, z, 1.6, 0.7, 0.8]); };
  const torii = (B, x, z, k, yaw, mat) => { const c = Math.cos(yaw || 0), s = Math.sin(yaw || 0), P = (u, y, w) => [x + u * c + w * s, y, z - u * s + w * c], put = (m, a, b, d, u, y) => { const q = P(u, y, 0); B.box(m, a, b, d, q[0], q[1], q[2], yaw || 0); }; for (const g of [-1, 1]) { const q = P(g * 1.45 * k, 1.75 * k, 0); B.cyl(mat || M.red, 0.13 * k, 0.16 * k, 3.5 * k, q[0], q[1], q[2], 10, 0, g * 0.035); B.cyl(M.dark, 0.18 * k, 0.19 * k, 0.45 * k, q[0] + g * 0.06 * k * c, 0.22 * k, q[2] - g * 0.06 * k * s, 10); } put(mat || M.red, 3.7 * k, 0.20 * k, 0.16 * k, 0, 2.75 * k); put(mat || M.red, 4.0 * k, 0.20 * k, 0.22 * k, 0, 3.42 * k); put(M.dark, 4.4 * k, 0.14 * k, 0.34 * k, 0, 3.59 * k); put(mat || M.red, 0.2 * k, 0.5 * k, 0.1 * k, 0, 3.08 * k); };
  const jizo = (B, x, z, k, a, bib) => { B.cyl(M.pale, 0.20 * k, 0.24 * k, 0.12 * k, x, 0.06 * k, z, 8); B.cyl(M.pale, 0.115 * k, 0.19 * k, 0.52 * k, x, 0.38 * k, z, 10); B.ball(M.pale, 0.125 * k, 0.145 * k, 0.125 * k, x, 0.74 * k, z); B.ball(M.pale, 0.17 * k, 0.06 * k, 0.10 * k, x + Math.sin(a) * 0.07 * k, 0.44 * k, z + Math.cos(a) * 0.07 * k, a); if (bib) { B.cyl(M.cloth, 0.10 * k, 0.185 * k, 0.17 * k, x + Math.sin(a) * 0.02 * k, 0.565 * k, z + Math.cos(a) * 0.02 * k, 10); if (bib > 1) B.ball(M.cloth, 0.137 * k, 0.11 * k, 0.137 * k, x, 0.81 * k, z); } };
  const fox = (B, S, x, z, f) => { B.box(M.stone, 0.9, 1.0, 1.1, x, 0.5, z); B.ball(M.pale, 0.20, 0.34, 0.26, x, 1.36, z - 0.06, 0, -0.35); B.ball(M.pale, 0.19, 0.24, 0.28, x, 1.20, z - 0.22); for (const s of [-1, 1]) { B.cyl(M.pale, 0.05, 0.06, 0.52, x + s * 0.10, 1.25, z + 0.18, 8); B.cyl(M.pale, 0.005, 0.055, 0.17, x + s * 0.08, 1.95, z + 0.06, 6); } B.ball(M.pale, 0.135, 0.13, 0.15, x, 1.76, z + 0.10); B.cyl(M.pale, 0.03, 0.085, 0.22, x, 1.73, z + 0.27, 8, Math.PI / 2); B.ball(M.pale, 0.09, 0.36, 0.12, x + f * 0.05, 1.55, z - 0.48, 0, 0.3); B.cyl(M.cloth, 0.12, 0.20, 0.14, x, 1.58, z + 0.04, 10); S.solid.push([x, z, 1, 1.2, 2]); };
  const plaque = (G, text, w, x, y, z, ry) => { const c = document.createElement("canvas"); c.width = 512; c.height = 176; const g = c.getContext("2d"); g.fillStyle = "#2a1d13"; g.fillRect(0, 0, 512, 176); g.strokeStyle = "#b08a3c"; SignShape.border(g, 0, 0, 512, 176, 12, 9); g.fillStyle = "#e2c26a"; g.textAlign = "center"; g.textBaseline = "middle"; SignShape.text(g, text, 256, 94, 430, 108, "700 {}px " + (typeof JP !== "undefined" ? JP : "serif")); const t = new THREE.CanvasTexture(c); t.encoding = THREE.sRGBEncoding; t.anisotropy = 4; const o = new THREE.Mesh(SignShape.geo(w, w * 0.344, 0.09), real(new THREE.MeshStandardMaterial({ map: t, roughness: 0.7 }))); o.position.set(x, y, z); o.rotation.set(0.12, ry || 0, 0, "YXZ"); o.castShadow = true; G.add(o); };
  const rock = (B, mat, x, y, z, a, b, c, yaw) => { B.ball(mat, a, b, c, x, y, z, yaw, 0.2); B.ball(mat, a * 0.7, b * 0.8, c * 0.75, x + a * 0.4, y - b * 0.15, z + c * 0.3, yaw + 1); };

  // ================================================================ the places ===============================================================
  // each returns nothing: what it built is in B, what you bump into in S.solid [x, z, w, d, h], the lanterns in S.lamps, what you can do in S.acts
  const hall = (B, S, w, d, h, y, o) => { B.box(M.moss, w + 3.4, 0.36, d + 3.4, 0, 0.18, 0); veranda(B, w, d, y); room(B, w, d, h, y, Object.assign({ brackets: true, doors: 0 }, o)); steps(B, M.grey, 3.2, y, d / 2 + 1.35, 4); roof(B, w + 5.2, d + 5.2, w * 0.56, y + h + 0.52, d * 0.46, { body: [w, d], lift: 0.7, rafter: o && o.post }); S.solid.push([0, 0, w + 2.6, d + 2.6, 9], [0, d / 2 + 2, 3.2, 1.6, 0.8]); };
  const KINDS = {
    pagoda(B, S) {
      paving(B, 7, 31, 2.8);
      // five storeys, each a little smaller than the one it stands on, and the nine rings over them
      const px = -11, pz = 3; B.box(M.moss, 9.6, 0.9, 9.6, px, 0.45, pz); B.box(M.stone, 9.9, 0.16, 9.9, px, 0.93, pz); let y = 1.0; const sub = Object.assign({}, B);
      for (let k = 0; k < 5; k++) { const w = 5.6 - k * 0.52, h = k ? 1.75 : 2.9; room(sub, w, w, h, y, { x: px, z: pz, nx: 3, nz: 3, post: M.red, t: 0.13, brackets: true, doors: 0 }); if (k) { const r = w / 2 + 0.55; for (const s of [-1, 1]) for (const yy of [0.25, 0.55]) { B.box(M.red, r * 2, 0.07, 0.07, px, y + yy, pz + s * r); B.box(M.red, 0.07, 0.07, r * 2, px + s * r, y + yy, pz); } B.box(M.dark, r * 2 + 0.1, 0.1, r * 2 + 0.1, px, y + 0.02, pz); }
        roof(B, w + 5.0 - k * 0.15, w + 5.0 - k * 0.15, 0.02, y + h + 0.42, k === 4 ? 2.5 : 1.55, { x: px, z: pz, body: [w, w], lift: 0.55, rows: 5, rafter: M.red, edge: M.red }); y += h + 1.55; }
      y += 0.9; B.box(M.bronze, 0.9, 0.4, 0.9, px, y, pz); B.cyl(M.bronze, 0.05, 0.10, 8, px, y + 4, pz, 8); B.ball(M.bronze, 0.42, 0.28, 0.42, px, y + 0.4, pz); for (let i = 0; i < 9; i++) B.ring(M.bronze, 0.62 - i * 0.035, 0.05, px, y + 1.2 + i * 0.55, pz); B.ball(M.gold, 0.20, 0.30, 0.20, px, y + 8, pz);
      S.solid.push([px, pz, 9.9, 9.9, 26]);
      // its hall, across the yard
      const H = builderAt(B, 9.5, -3, 0); hall(H, { solid: [], lamps: [], acts: [] }, 9, 7, 3.1, 0.9); S.solid.push([9.5, -3, 11.6, 9.6, 9]);
      // the burner under its little roof
      B.cyl(M.bronze, 0.75, 0.55, 0.7, 0, 0.95, 9.5, 16); for (const a of [0.5, 2.6, 4.7]) B.cyl(M.bronze, 0.08, 0.12, 0.7, Math.cos(a) * 0.5, 0.35, 9.5 + Math.sin(a) * 0.5, 8); for (const a of [-1, 1]) for (const b of [-1, 1]) B.cyl(M.wood, 0.07, 0.07, 2.4, a * 1.0, 1.2, 9.5 + b * 1.0, 8); roof(B, 3.2, 3.2, 0.02, 2.45, 0.9, { z: 9.5, body: [2, 2], lift: 0.2, rows: 3, mat: M.copper }); for (let i = 0; i < 7; i++) B.cyl(M.cloth, 0.008, 0.008, 0.3, -0.25 + i * 0.08, 1.4, 9.5 + (i % 3) * 0.08, 5); S.solid.push([0, 9.5, 2.2, 2.2, 3]); S.smoke = [0, 1.5, 9.5];
      for (const z of [14, 19.5, 25]) for (const s of [-1, 1]) lantern(B, S, s * 2.5, z); torii(B, 0, 30, 1.25, 0, M.stone);
      S.plaques.push([1.5, 9.5, 4.15, 1.95, 0]); S.acts.push({ at: [0, 11.6], r: 2.6, text: "Light incense", kind: "incense" }, { at: [9.5, 3.4], r: 3.0, text: "Make an offering (¥100)", kind: "offering" }); S.trees = ["sakura", "sugi", "matsu"];
    },
    inari(B, S) {
      // the gates stand so close that the light comes through them in stripes
      for (let i = 0; i < 24; i++) { const t = i / 23, z = lerp(25.5, 4.6, t), x = Math.sin(t * Math.PI * 1.15) * 2.6 - 0.9 * t, yaw = Math.atan2(Math.cos(t * Math.PI * 1.15) * 2.6 * Math.PI * 1.15 - 0.9, -20.9) + Math.PI; torii(B, x, z, 0.80 + (i % 5 === 0 ? 0.04 : 0), yaw); for (const g of [-1, 1]) S.solid.push([x + g * 1.18 * Math.cos(yaw), z - g * 1.18 * Math.sin(yaw), 0.3, 0.3, 3]); for (let k = 0; k < 2; k++) B.box(M.moss, 1.7, 0.12, 0.42, x + Math.sin(yaw) * k * 0.45, 0.03, z - 0.45 * k, yaw); }
      const y = 1.1; B.box(M.mossy, 8, 0.5, 7, -0.9, 0.25, -2.5); const H = builderAt(B, -0.9, -3.2, 0); room(H, 4.2, 3.2, 2.3, y, { post: M.red, nx: 3, nz: 2, brackets: true, doors: 0 }); H.box(M.red, 5.6, 0.14, 4.6, 0, y - 0.07, 0); for (const a of [-1, 1]) for (const b of [-1, 1]) H.cyl(M.red, 0.12, 0.12, y, a * 2.5, y / 2, b * 2.0, 8); steps(H, M.grey, 1.8, y, 2.35, 4); roof(H, 7.6, 7.0, 3.0, y + 2.75, 1.9, { body: [4.2, 3.2], lift: 0.45, mat: M.copper, edge: M.red, rafter: M.red }); for (const s of [-1, 1]) { H.box(M.red, 0.12, 1.7, 0.18, s * 1.9, y + 5.0, 0, 0, 0, s * 0.5); H.cyl(M.gold, 0.16, 0.16, 0.8, s * 0.8, y + 4.95, 0, 10, Math.PI / 2); } H.cyl(M.rope, 0.16, 0.16, 3.0, 0, y + 1.95, 2.0, 8, 0, Math.PI / 2); H.ball(M.gold, 0.16, 0.16, 0.16, 0, y + 1.7, 2.3); H.cyl(M.cloth, 0.05, 0.05, 1.5, 0, y + 0.9, 2.3, 6);
      S.solid.push([-0.9, -3, 5.8, 5.4, 6]); const Z = builderAt(B, -0.9, 0, 0), SS = { solid: [] }; box(Z, SS, 1.0); S.solid.push([-0.9, 1, 1.6, 0.7, 0.8]);
      const q = { solid: [] }; fox(B, q, -3.5, 1.6, -1); fox(B, q, 1.7, 1.6, 1); q.solid.forEach(s => S.solid.push(s)); lantern(B, S, -4.8, 3.6, 0.9); lantern(B, S, 3.0, 3.6, 0.9); lantern(B, S, -2.6, 27.5, 1); lantern(B, S, 2.6, 27.5, 1);
      for (let i = 0; i < 9; i++) { B.box(M.wood, 0.04, 1.5, 0.04, 5.2 + i * 0.25, 0.75, 1.5); } for (let j = 0; j < 3; j++) for (let i = 0; i < 9; i++) B.box(j % 2 ? M.plaster : M.rope, 0.17, 0.13, 0.02, 5.2 + i * 0.25, 0.7 + j * 0.28, 1.54, 0, 0, (i * 7 % 5 - 2) * 0.05); B.box(M.red, 2.5, 0.08, 0.10, 6.2, 1.5, 1.5); S.solid.push([6.2, 1.5, 2.5, 0.4, 1.6]);
      for (let i = 0; i < 6; i++) rock(B, M.mossy, -7 + (i * 5.3) % 14, 0.15, -8 - (i * 3.1) % 5, 0.9, 0.6, 0.8, i);
      S.plaques.push([1.0, -0.9, 3.35, -1.5, 0]); S.acts.push({ at: [-0.9, 2.6], r: 2.3, text: "Make an offering (¥100)", kind: "offering" }, { at: [6.2, 2.8], r: 2.0, text: "Draw a fortune (¥200)", kind: "fortune" }); S.trees = ["sugi", "sugi", "momiji"];
    },
    zen(B, S) {
      const H = builderAt(B, 0, -7, 0); hall(H, { solid: [], lamps: [], acts: [] }, 13, 9, 3.6, 1.0, { nx: 7, doors: 0 }); S.solid.push([0, -7, 15.6, 11.6, 11], [0, -0.6, 3.2, 1.6, 0.8]); const SS = { solid: [] }; box(B, SS, 1.4); S.solid.push([0, 1.4, 1.6, 0.7, 0.8]);
      // the gate: you walk through under a second storey
      const gz = 22; for (const x of [-3.6, -1.5, 1.5, 3.6]) for (const z of [-1.5, 1.5]) { B.cyl(M.dark, 0.24, 0.26, 3.6, x, 1.9, gz + z, 12); B.cyl(M.stone, 0.34, 0.42, 0.22, x, 0.11, gz + z, 12); S.solid.push([x, gz + z, 0.6, 0.6, 4]); } for (const s of [-1, 1]) { B.box(M.plaster, 2.0, 2.8, 0.14, s * 2.55, 1.7, gz); S.solid.push([s * 2.55, gz, 2.0, 0.4, 4]); B.box(M.dark, 1.35, 2.9, 0.10, s * 1.62, 1.65, gz + 0.7, s * 1.35); } for (const yy of [3.1, 3.65]) for (const z of [-1.5, 0, 1.5]) B.box(M.dark, 8.2, 0.28, 0.24, 0, yy, gz + z); const G2 = builderAt(B, 0, gz, 0); G2.box(M.grey, 9.6, 0.14, 5.0, 0, 4.0, 0); room(G2, 7.4, 2.8, 1.9, 4.05, { post: M.dark, nx: 3, nz: 2, brackets: true, doors: 0 }); for (const s of [-1, 1]) { G2.box(M.grey, 9.4, 0.08, 0.08, 0, 4.65, s * 2.4); G2.box(M.grey, 0.08, 0.08, 4.8, s * 4.7, 4.65, 0); } roof(G2, 11.4, 6.8, 5.6, 6.45, 2.0, { body: [7.4, 2.8], lift: 0.6 });
      // a wall either side of it, tiled along the top
      for (const s of [-1, 1]) { B.box(M.moss, 13, 0.5, 0.7, s * 11.2, 0.25, gz); B.box(M.plaster, 13, 1.5, 0.4, s * 11.2, 1.2, gz); roof(B, 13.3, 1.5, 12.8, 2.0, 0.42, { x: s * 11.2, z: gz, body: [13, 0.4], lift: 0, rows: 2 }); S.solid.push([s * 11.2, gz, 13, 0.8, 2.4]); }
      // the dry garden: raked gravel, five stones, a ring of furrows round each
      const gx = 11.5, g0 = 9; B.box(M.stone, 12.4, 0.24, 0.3, gx, 0.10, g0 - 5); B.box(M.stone, 12.4, 0.24, 0.3, gx, 0.10, g0 + 5); for (const s of [-1, 1]) B.box(M.stone, 0.3, 0.24, 10, gx + s * 6.1, 0.10, g0); B.box(M.gravel, 12, 0.10, 9.8, gx, 0.03, g0); for (let i = 0; i < 48; i++) B.cyl(M.gravel, 0.045, 0.045, 11.9, gx, 0.085, g0 - 4.8 + i * 0.204, 4, 0, Math.PI / 2);
      [[-3.6, -1.6, 1.0], [-2.5, -0.9, 0.5], [1.2, 1.8, 0.8], [3.9, -2.2, 0.65], [4.4, -1.3, 0.4]].forEach((r, i) => { for (let k = 1; k < 5; k++) B.ring(M.gravel, r[2] + k * 0.20, 0.06, gx + r[0], 0.085, g0 + r[1]); B.ball(M.mossy, r[2] + 0.12, 0.10, r[2] + 0.12, gx + r[0], 0.08, g0 + r[1]); rock(B, M.mossy, gx + r[0], r[2] * 0.45, g0 + r[1], r[2] * 0.6, r[2] * (1 + i % 2 * 0.5), r[2] * 0.5, i * 1.3); S.solid.push([gx + r[0], g0 + r[1], r[2], r[2], 1]); });
      // the bell, in its own open tower
      const bx = -12, bz = 8; B.box(M.moss, 5.4, 0.8, 5.4, bx, 0.4, bz); for (const a of [-1, 1]) for (const b of [-1, 1]) { B.cyl(M.dark, 0.17, 0.20, 3.9, bx + a * 1.65, 2.7, bz + b * 1.65, 10, b * 0.05, -a * 0.05); S.solid.push([bx + a * 1.7, bz + b * 1.7, 0.5, 0.5, 4]); } for (const s of [-1, 1]) for (const yy of [3.9, 4.5]) { B.box(M.dark, 4.0, 0.22, 0.2, bx, yy, bz + s * 1.6); B.box(M.dark, 0.2, 0.22, 4.0, bx + s * 1.6, yy, bz); } roof(B, 6.6, 6.6, 1.6, 4.7, 2.2, { x: bx, z: bz, body: [3.4, 3.4], lift: 0.5, rows: 5 });
      B.box(M.dark, 0.3, 0.3, 3.4, bx, 4.5, bz); B.cyl(M.bronze, 0.52, 0.68, 1.55, bx, 2.95, bz, 20); B.ball(M.bronze, 0.52, 0.28, 0.52, bx, 3.72, bz); B.ring(M.bronze, 0.69, 0.05, bx, 2.22, bz); B.ring(M.bronze, 0.62, 0.03, bx, 2.9, bz); B.ring(M.bronze, 0.16, 0.05, bx, 4.05, bz, 0); B.cyl(M.wood, 0.13, 0.13, 2.1, bx + 1.95, 2.65, bz, 10, 0, Math.PI / 2); for (const u of [1.3, 2.5]) B.cyl(M.rope, 0.02, 0.02, 1.9, bx + u, 3.6, bz, 5); S.solid.push([bx, bz, 5.4, 5.4, 0.8]); S.bell = [bx, 2.9, bz];
      paving(B, 3, 33, 3.2); for (const z of [8, 14]) for (const s of [-1, 1]) lantern(B, S, s * 3.0, z, 1.1);
      S.plaques.push([2.2, 0, 3.55, gz + 1.72, 0], [2.0, 0, 4.35, -2.0, 0]); S.acts.push({ at: [bx + 3.4, bz], r: 2.4, text: "Ring the bell", kind: "bell" }, { at: [0, 2.8], r: 2.4, text: "Make an offering (¥100)", kind: "offering" }, { at: [gx - 6.8, g0], r: 2.2, text: "Look at the garden", kind: "garden" }); S.trees = ["momiji", "matsu", "sugi"];
    },
    jizo(B, S) {
      paving(B, 2.6, 27, 1.8); const H = builderAt(B, 0, -2, 0); H.box(M.moss, 6.4, 0.3, 6.0, 0, 0.15, 0); room(H, 4.0, 3.4, 2.4, 0.45, { nx: 3, nz: 2, post: M.grey, wall: M.wood, doors: 0 }); H.box(M.grey, 5.2, 0.14, 4.8, 0, 0.4, 0); roof(H, 7.2, 6.8, 2.2, 2.95, 2.9, { body: [4, 3.4], lift: 0.12, mat: M.thatch, pitch: 0.24 }); S.solid.push([0, -2, 5.2, 4.8, 5]); const SS = { solid: [] }; box(B, SS, 1.5); S.solid.push([0, 1.5, 1.6, 0.7, 0.8]);
      // rows of them on two banks of old stone, all looking at whoever comes up the path
      let n = 0; for (const s of [-1, 1]) for (let r = 0; r < 3; r++) { B.box(M.mossy, 1.0, 0.28 + r * 0.30, 13.4, s * (3.6 + r * 1.0), (0.28 + r * 0.30) / 2, 9.5); for (let i = 0; i < 11; i++) { const z = 3.4 + i * 1.22, k = 0.85 + ((i * 7 + r * 3) % 5) * 0.07, Y = builderAt(B, 0, 0, 0.28 + r * 0.30); n++; if ((i * 5 + r * 7 + (s > 0 ? 2 : 0)) % 13 === 4) { for (let q = 0; q < 4; q++) Y.ball(M.stone, 0.2 - q * 0.04, 0.07, 0.18 - q * 0.035, s * (3.6 + r), 0.07 + q * 0.12, z); continue; } jizo(Y, s * (3.6 + r), z, k, -s * Math.PI / 2, (i * 3 + r) % 7 === 0 ? 0 : (i + r) % 3 === 0 ? 2 : 1); } } for (const s of [-1, 1]) S.solid.push([s * 4.6, 9.5, 3.0, 13.4, 1.4]);
      jizo(B, -2.9, 0.4, 2.3, 0, 2); S.solid.push([-2.9, 0.4, 1, 1, 2]); B.cyl(M.mossy, 0.62, 0.52, 0.7, 2.8, 0.35, 0.9, 12); B.cyl(M.tileEnd, 0.5, 0.5, 0.03, 2.8, 0.70, 0.9, 12); B.cyl(M.rope, 0.03, 0.03, 0.9, 2.8, 0.74, 0.9, 6, 0, Math.PI / 2); S.solid.push([2.8, 0.9, 1.2, 1.2, 0.8]);
      lantern(B, S, -1.9, 18.5, 0.95, M.mossy); lantern(B, S, 1.9, 18.5, 0.95, M.mossy); lantern(B, S, -1.9, 25, 0.95, M.mossy); lantern(B, S, 1.9, 25, 0.95, M.mossy);
      S.plaques.push([1.1, 0, 2.72, 0.05, 0]); S.acts.push({ at: [2.4, 2.2], r: 2.0, text: "Pour water over the Jizō", kind: "water" }, { at: [0, 2.8], r: 1.9, text: "Make an offering (¥100)", kind: "offering" }); S.trees = ["sugi", "sugi", "keyaki"];
    },
    moss(B, S) {
      let s = 77; const r = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
      for (let z = 6; z < 27; z += 0.95) for (let x = -1.4; x < 1.3; x += 0.9) { if (r() < 0.28) continue; B.box(M.moss, 0.85, 0.16, 0.88, x + 0.4, r() * 0.05 - 0.01, z, (r() - 0.5) * 0.25, (r() - 0.5) * 0.10, (r() - 0.5) * 0.10); }
      // the platform of the hall that burnt, and the feet of its columns
      B.box(M.mossy, 16, 0.8, 12, 0, 0.3, -3.5); B.box(M.moss, 15.2, 0.14, 11.2, 0, 0.72, -3.5); for (let i = 0; i < 3; i++) B.box(M.mossy, 4.2 + r() * 0.3, 0.27, 0.5, 0, 0.6 - i * 0.24, 2.75 + i * 0.48, (r() - 0.5) * 0.03);
      for (let j = 0; j < 4; j++) for (let i = 0; i < 6; i++) { if (i > 0 && i < 5 && j > 0 && j < 3) continue; const x = -6.6 + i * 2.64, z = -8.2 + j * 3.1, h = r() < 0.42 ? 0 : 0.5 + r() * r() * 4.2; B.cyl(M.mossy, 0.46, 0.54, 0.24, x, 0.9, z, 12); if (h) { B.cyl(M.grey, 0.24, 0.27, h, x, 0.9 + h / 2, z, 10, (r() - 0.5) * 0.08, (r() - 0.5) * 0.08); S.solid.push([x, z, 0.6, 0.6, h + 1]); } } for (const q of [[-4.2, -1.2, 0.6], [3.6, 0.4, -0.9], [5.2, -5.5, 1.9]]) B.cyl(M.grey, 0.23, 0.25, 3.6, q[0], 1.05, q[1], 10, Math.PI / 2 + 0.03, q[2]); B.box(M.grey, 5.6, 0.3, 0.26, -5.3, 3.3, -8.2, 0, 0, 0.06);
      // the Buddha: it is still there, sitting in the weather
      const bz = -4.6; B.cyl(M.mossy, 1.75, 2.0, 0.6, 0, 1.1, bz, 20); for (let i = 0; i < 16; i++) { const a = i / 16 * TAU; B.ball(M.mossy, 0.36, 0.26, 0.24, Math.sin(a) * 1.75, 1.45, bz + Math.cos(a) * 1.75, a, 0.5); } const m = M.mossy; B.ball(m, 1.70, 0.52, 1.20, 0, 1.95, bz + 0.20); for (const g of [-1, 1]) { B.ball(m, 0.62, 0.40, 0.62, g * 1.15, 1.95, bz + 0.45); B.ball(m, 0.30, 0.80, 0.34, g * 0.86, 2.95, bz + 0.05, 0, 0.18); B.ball(m, 0.24, 0.22, 0.66, g * 0.52, 2.36, bz + 0.62, -g * 0.7); B.ball(m, 0.10, 0.26, 0.12, g * 0.48, 4.20, bz + 0.02); } B.ball(m, 0.86, 1.05, 0.62, 0, 2.90, bz); B.ball(m, 0.92, 0.36, 0.52, 0, 3.52, bz); B.cyl(m, 0.24, 0.28, 0.4, 0, 3.80, bz, 12); B.ball(m, 0.48, 0.60, 0.50, 0, 4.36, bz + 0.05); B.ball(m, 0.30, 0.22, 0.30, 0, 4.92, bz); B.ball(m, 0.42, 0.14, 0.26, 0, 2.30, bz + 0.90); B.ball(m, 0.05, 0.13, 0.08, 0, 4.30, bz + 0.55);
      S.solid.push([0, bz, 4, 4, 6], [0, -3.5, 16, 12, 0.75]);
      // the gate, leaning
      B.cyl(M.grey, 0.22, 0.25, 4.0, -2.3, 2.0, 17, 10, 0.02, 0.07); B.cyl(M.grey, 0.22, 0.25, 3.5, 2.4, 1.7, 17, 10, -0.05, -0.05); B.box(M.grey, 5.9, 0.3, 0.28, 0, 3.65, 17, 0.02, 0, -0.085); S.solid.push([-2.3, 17, 0.6, 0.6, 4], [2.4, 17, 0.6, 0.6, 4]);
      lantern(B, { solid: S.solid, lamps: [] }, -2.6, 9, 1.15, M.mossy); B.cyl(M.mossy, 0.16, 0.18, 1.1, 2.9, 0.16, 9.2, 10, Math.PI / 2, 0.7); B.cyl(M.mossy, 0.10, 0.62, 0.34, 3.7, 0.2, 9.9, 6, 0.5, 0.2); for (let i = 0; i < 16; i++) { const a = r() * TAU, d = 11 + r() * 7, k = 0.35 + r() * 0.8; rock(B, M.mossy, Math.cos(a) * d, k * 0.2, -3 + Math.sin(a) * d, k, k * 0.65, k * 0.85, r() * 6); }
      S.acts.push({ at: [0, 4.6], r: 3.2, text: "Sit with the Buddha", kind: "sit" }); S.trees = ["keyaki", "sugi", "momiji", "keyaki"];
    }
  };
  // the same builder, moved: so a hall can be set down anywhere in the yard (or up on a bank, with y)
  function builderAt(B, x, z, y) { y = y || 0; const o = {}; o.box = (m, w, h, d, a, b, c, ...r) => B.box(m, w, h, d, a + x, b + y, c + z, ...r); o.cyl = (m, rt, rb, h, a, b, c, ...r) => B.cyl(m, rt, rb, h, a + x, b + y, c + z, ...r); o.ball = (m, rx, ry, rz, a, b, c, ...r) => B.ball(m, rx, ry, rz, a + x, b + y, c + z, ...r); o.ring = (m, r, t, a, b, c, q) => B.ring(m, r, t, a + x, b + y, c + z, q); const P = p => [p[0] + x, p[1] + y, p[2] + z]; o.quad = (m, a, b, c, d) => B.quad(m, P(a), P(b), P(c), P(d)); return o; }

  function proto(kind) {
    if (protos[kind]) return protos[kind]; const B = builder(), G = new THREE.Group(), S = { solid: [], lamps: [], acts: [], plaques: [], trees: ["sugi"] };
    KINDS[kind](B, S); S.tris = B.finish(G); S.G = G; return (protos[kind] = S);
  }
  // smoke from the burner: a few soft cards that rise and thin
  let puff = null; const puffs = () => { if (puff) return puff; const c = document.createElement("canvas"); c.width = c.height = 64; const g = c.getContext("2d"), q = g.createRadialGradient(32, 32, 2, 32, 32, 32); q.addColorStop(0, "rgba(232,232,236,.55)"); q.addColorStop(1, "rgba(232,232,236,0)"); g.fillStyle = q; g.fillRect(0, 0, 64, 64); return (puff = new THREE.CanvasTexture(c)); };

  function build(r) {
    if (!world || !world.temples || !world.temples.length) return; const t0 = performance.now(); materials(); if (root && root.parent) root.parent.remove(root); root = new THREE.Group(); root.name = "temples"; r.add(root); T.sites = []; const trees = []; let tris = 0;
    world.temples.forEach((t, n) => {
      const P = proto(t.kind), G = P.G.clone(), y = world.sampleHeight(t.x, t.z), c = Math.cos(t.yaw), s = Math.sin(t.yaw), at = (u, v) => [t.x + c * u + s * v, t.z - s * u + c * v];
      G.position.set(t.x, y, t.z); G.rotation.y = t.yaw; P.plaques.forEach(q => plaque(G, t.jp, q[0], q[1], q[2], q[3], q[4])); root.add(G); tris += P.tris;
      const site = { id: t.id, kind: t.kind, name: t.name, jp: t.jp, x: t.x, z: t.z, y: y, yaw: t.yaw, yard: t.yard, gate: t.gate, G: G, acts: P.acts.map(a => ({ at: at(a.at[0], a.at[1]), r: a.r, text: a.text, kind: a.kind })), smoke: null, bell: P.bell && at(P.bell[0], P.bell[2]) };
      P.solid.forEach(q => { const w = at(q[0], q[1]); solids.push({ c: w, size: [q[2], q[3]], yaw: t.yaw * 180 / Math.PI, y: y, h: q[4] }); });
      try { P.lamps.forEach(q => { const w = at(q[0], q[2]); lampLook.list.push([w[0], y + q[1], w[1]]); }); lampLook.rev = (lampLook.rev || 0) + 1; } catch (e) { /* no lamp list */ }
      if (P.smoke) { site.smoke = []; for (let i = 0; i < 5; i++) { const o = new THREE.Sprite(new THREE.SpriteMaterial({ map: puffs(), transparent: true, depthWrite: false, opacity: 0 })); o.position.set(P.smoke[0], P.smoke[1], P.smoke[2]); o.userData.y = P.smoke[1]; G.add(o); site.smoke.push(o); } }
      // old trees round the yard, leaving the way in open
      for (let i = 0; i < 26; i++) { const a = (i + 0.5 * rnd(i, n, 6701)) / 26 * TAU, d = t.yard + 1.5 + rnd(i, n, 6703) * 11; if (Math.abs(Math.atan2(Math.sin(a), Math.cos(a))) < 0.26 + 3 / d) continue; const q = at(Math.sin(a) * d, Math.cos(a) * d); if (LAND.trackAt && LAND.trackAt(q[0], q[1]) !== null && LAND.trackAt(q[0], q[1]) < 3.5) continue; trees.push({ c: q, y: world.sampleHeight(q[0], q[1]), s: 1.0 + rnd(i, n, 6707) * 0.5, sp: P.trees[i % P.trees.length], hmul: P.trees[i % P.trees.length] === "sugi" ? 1.15 : 1 }); }
      G.updateMatrixWorld(true); T.sites.push(site);
    });
    try { plantTrees(root, trees, world.cities[1]); } catch (e) { console.warn("[Konto] temples: trees", e); }
    console.log("[Konto] temples: " + T.sites.length + " in the countryside, " + Math.round(tris / 1000) + "k triangles, " + Math.round(performance.now() - t0) + " ms");
  }
  const _onsens = window.buildOnsens; if (typeof _onsens === "function") window.buildOnsens = function (r) { const out = _onsens.apply(this, arguments); try { build(r); } catch (e) { console.warn("[Konto] temples:", e); } return out; };

  // ================================================================ being there ==============================================================
  const calm = d => { try { stressAddRaw(-d); } catch (e) { /* no stress */ } }, bow = () => { try { seikoGesture("bow", 1.8); } catch (e) { /* no gesture */ } };
  const fresh = (k, secs) => { const t = performance.now(); if (t - (done[k] || -1e9) < secs * 1000) return false; done[k] = t; return true; }, good = () => { try { standing.honor.deed("temple_visit"); } catch (e) { /* standing off */ } };
  // a temple bell: struck low, a slow beat in it, a long time dying
  function bell() {
    try { const ctx = sound.ctx, t = ctx.currentTime, out = ctx.createGain(); out.gain.value = 0.5; out.connect(sound.master);
      [[92, 1, 9], [92.7, 0.8, 9], [184, 0.5, 6], [221, 0.34, 4.5], [277, 0.26, 3.4], [369, 0.16, 2.2], [512, 0.1, 1.1], [743, 0.07, 0.6]].forEach(p => { const o = ctx.createOscillator(), g = ctx.createGain(); o.frequency.value = p[0]; g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(p[1] * 0.3, t + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t + p[2]); o.connect(g); g.connect(out); o.start(t); o.stop(t + p[2] + 0.1); }); } catch (e) { /* no sound yet */ }
  }
  const FORTUNES = ["Great blessing. “The river you waited beside has frozen. Walk across.”", "Middle blessing. “What you lost is in the coat you stopped wearing.”", "Small blessing. “Go home on time, once.”", "Blessing to come. “The bamboo bends first and stands last.”", "A little bad luck. “Words said after nine at night are heard until morning.” You tie it to the rail and leave it there."];
  const DO = {
    offering(t) { if (purse.yen < 100) { say("You have no coin for the box.", 3); return; } purse.yen -= 100; bow(); if (fresh(t.id + "o", 240)) { calm(0.12); good(); say("The coin rattles down through the slats. You put your hands together, and for a moment nobody needs anything.", 5.5); } else say("Another coin, and a bow.", 3); },
    incense(t) { bow(); if (fresh(t.id + "i", 180)) { calm(0.14); good(); say("You light a stick, wave the flame out and stand it in the ash. The smoke goes straight up.", 5); } else say("Your stick is still burning.", 3); },
    bell(t) { if (!fresh(t.id + "b", 12)) { say("It is still ringing.", 2.5); return; } bell(); t.rung = performance.now(); if (fresh(t.id + "bc", 240)) { calm(0.16); good(); } say("You draw the beam back and let it go. The note goes out over the trees and takes its time.", 5); },
    garden(t) { if (fresh(t.id + "g", 180)) { calm(0.15); say("Fifteen minutes go by, or two. The gravel is raked like water round an island.", 5); } else say("Nothing has moved. That is the point of it.", 3); },
    water(t) { bow(); if (fresh(t.id + "w", 240)) { calm(0.12); good(); say("You ladle water over the old stone head, and it darkens and shines. Somebody knitted that bib.", 5); } else say("They have had enough water for today.", 3); },
    sit(t) { if (fresh(t.id + "s", 240)) { calm(0.24); say("You sit on the step. Birds, a long way up. He has been looking at this clearing for four hundred years.", 5.5); } else say("You sit a while longer.", 3); },
    fortune(t) { if (purse.yen < 200) { say("Two hundred yen a slip, and you have not got it.", 3); return; } purse.yen -= 200; say(FORTUNES[Math.floor(Math.random() * FORTUNES.length)], 6.5); if (fresh(t.id + "f", 240)) calm(0.05); }
  };
  const here = () => (typeof playerAt === "function" ? playerAt() : player.pos);
  function act() {
    if (!T.sites.length || !player.placed || player.mode !== "walk" || drive.car || drive.train) return null; try { if (interior.active) return null; } catch (e) { /* none */ }
    const p = here(); for (const t of T.sites) { if (Math.abs(t.x - p.x) > 60 || Math.abs(t.z - p.z) > 60) continue; for (const a of t.acts) if (Math.hypot(a.at[0] - p.x, a.at[1] - p.z) < a.r) return { a: a, t: t }; } return null;
  }
  const _use = window.useRide, _prompt = window.updatePrompt;
  if (typeof _use === "function") window.useRide = function () { let q = null; try { q = act(); } catch (e) { /* theirs */ } if (q) { try { DO[q.a.kind](q.t); } catch (e) { console.warn("[Konto] temples:", e); } return; } return _use.apply(this, arguments); };
  if (typeof _prompt === "function") window.updatePrompt = function () { let q = null; try { q = act(); } catch (e) { /* theirs */ } if (q) { setPromptText("E  " + q.a.text); return; } return _prompt.apply(this, arguments); };
  try { if (window.standing && standing.honor && standing.honor.define) standing.honor.define("temple_visit", { delta: 2, label: "Paid your respects at a country temple", icon: "help", cooldown: 240 }); } catch (e) { /* standing off */ }

  const WHAT = { pagoda: "A five-storey pagoda, standing in the trees.", inari: "A tunnel of red gates, and two foxes at the end of it.", zen: "A gate, a garden and a bell.", jizo: "Sixty small stone figures, and somebody looks after them.", moss: "Nobody has lived here for a long time." };
  let scan_ = 0;
  function step(dt) {
    if (!root || !T.sites.length) return; const c = camera.position, t = performance.now() / 1000; let inside = false; try { inside = interior.active; } catch (e) { /* none */ }
    for (const s of T.sites) { const d = Math.hypot(s.x - c.x, s.z - c.z), on = !inside && d < 1900; if (s.G.visible !== on) s.G.visible = on; if (on && s.smoke) { const near = d < 120; s.smoke.forEach((o, i) => { o.visible = near; if (!near) return; const k = (t * 0.16 + i / 5) % 1; o.position.y = o.userData.y + k * 3.4; o.position.x = Math.sin(t * 0.5 + i * 2) * k * 0.5; o.scale.setScalar(0.3 + k * 1.5); o.material.opacity = 0.34 * Math.sin(Math.PI * Math.min(1, k * 1.05)); }); } }
    scan_ -= dt; if (scan_ > 0) return; scan_ = 0.4; if (!player.placed || inside) return; try { if (title.on) return; } catch (e) { /* none */ }
    const p = here(); for (const s of T.sites) if (!T.found[s.id] && Math.hypot(s.x - p.x, s.z - p.z) < s.yard + 9) { T.found[s.id] = 1; calm(0.05); const n = Object.keys(T.found).length; try { UIKIT.toast({ app: "Maps", title: s.name + " " + s.jp, body: WHAT[s.kind] + (n === T.sites.length ? " That is every one of them." : " It is on your map now."), secs: 7 }); } catch (e) { say(s.name + ". " + WHAT[s.kind], 5); } try { saveMark("Found " + s.name); } catch (e) { /* no mark */ } }
  }
  T.tick = step; T.build = build;
  const _tick = window.tick; if (typeof _tick === "function") window.tick = function (dt) { try { step(Number.isFinite(dt) ? Math.min(dt, 0.1) : 0); } catch (e) { if (!step.warned) { step.warned = true; console.warn("[Konto] temples:", e); } } return _tick.apply(this, arguments); };

  // ---- saved with the game, and on the map once found
  const snap = window.snapshotSave, apply = window.applySave, sig = window.saveSig, neu = window.newGameBackup;
  if (typeof snap === "function") window.snapshotSave = function () { const s = snap.apply(this, arguments); try { s.temples = Object.keys(T.found); } catch (e) { /* none */ } return s; };
  if (typeof apply === "function") window.applySave = function (s) { const r = apply.apply(this, arguments); T.found = {}; ((s && s.temples) || []).forEach(k => { T.found[k] = 1; }); return r; };
  if (typeof sig === "function") window.saveSig = function () { return sig.apply(this, arguments) + "|t" + Object.keys(T.found).length; };
  if (typeof neu === "function") window.newGameBackup = function () { const r = neu.apply(this, arguments); T.found = {}; return r; };
  T.pins = () => T.sites.filter(s => T.found[s.id]).map(s => ({ i: "temple" + s.id, x: s.x, z: s.z, name: s.name, icon: "shrine", cat: "sights", prio: 34, upto: 9000, sort: "Country temple", text: WHAT[s.kind] }));
  const _pois = window.mapPois; if (typeof _pois === "function") window.mapPois = function () { const out = _pois.apply(this, arguments); try { T.pins().forEach(p => out.push({ x: p.x, z: p.z, name: p.name, kind: p.sort })); } catch (e) { /* theirs */ } return out; };
  const host = window.career || (window.career = {}), _icons = host.mapIcons;
  host.mapIcons = function (ctx, toScreen, opts) { if (_icons) try { _icons.apply(this, arguments); } catch (e) { /* theirs */ } if (window.KMAP && KMAP.drawing) return;
    const r = opts && opts.labels === false ? 7 : 10; T.sites.forEach(s => { if (!T.found[s.id]) return; const q = toScreen(s.x, s.z); ctx.save(); ctx.fillStyle = "#7a2f22"; ctx.strokeStyle = "#f6f1e2"; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.arc(q[0], q[1], r, 0, TAU); ctx.fill(); ctx.stroke(); ctx.fillStyle = "#f6f1e2"; ctx.font = "800 " + Math.round(r * 1.25) + "px " + (typeof JP !== "undefined" ? JP : "sans-serif"); ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText("寺", q[0], q[1] + 0.5); ctx.restore(); }); };

  function go(i) {
    if (!T.sites.length) { say("No temples on this map.", 3); return; } const s = T.sites[(i !== undefined ? i : goI++) % T.sites.length];
    try { if (drive.car && typeof leaveCar === "function") leaveCar(); if (interior.active && typeof interiorLeave === "function") interiorLeave(true); } catch (e) { /* stay */ }
    const g = s.gate, v = new THREE.Vector3(g[0], world.sampleHeight(g[0], g[1]) + 0.2, g[1]); if (typeof placeSeiko === "function") placeSeiko(v); else player.pos.copy(v); player.yaw = player.targetYaw = Math.atan2(s.x - g[0], s.z - g[1]);
  }
  try { CHEAT_ACTIONS.TEMPLE = { dial: "5550333", note: "", fn: () => go() }; } catch (e) { /* no cheat table */ }
  console.log("[Konto] temples in the countryside ready");
})();
