// Yatai: street food stalls (2027-01-02). A wooden cart with a cloth roof, lanterns, a hot plate and someone cooking behind it.
//
// Three kinds (grilled skewers, octopus balls and potatoes, sweets) stand against the walls of the busier pavements, about sixty of them over
// the island, always the same ones. Only the nearest few are in the scene. Walk up, hold Z (L2): what it sells is listed bottom right, and goes straight into his hand.
// F (pad Y) opens the same as a menu, which can also keep it for later.
//
// Where: along the footways people really use (pedNet), close to shops, where there is a wall behind and the cart's whole footprint is clear of
// buildings, roads, shop doors, vending machines, street furniture and the line people walk.
// API: yatai.nearest(x, z, r). Off switch: ?yatai=0.
(function () {
  "use strict";
  if (/[?&]yatai=0\b/.test(location.search) || typeof THREE === "undefined" || !window.ShopAAA || !window.eat) return;
  const T = THREE, Y = window.yatai = { version: "1.0.0", list: [], live: [], ready: false, made: {}, sold: 0 };
  const KINDS = [
    { id: "yakitori", name: "Yakitori stall", jp: "やきとり", sub: "炭火焼", c: "#b3261e", ink: "#fff3d9", lantern: "#e0452f", sells: [["yakitori", 300], ["karaagecup", 420]] },
    { id: "tako", name: "Takoyaki stall", jp: "たこ焼き", sub: "焼きいも", c: "#1f4f8f", ink: "#ffffff", lantern: "#f0a63a", sells: [["takoyaki", 500], ["sweetpotato", 380]] },
    { id: "sweet", name: "Sweets stall", jp: "たい焼き", sub: "お団子", c: "#c9762b", ink: "#fff8e6", lantern: "#f3d9a4", sells: [["taiyaki", 220], ["dango", 180]] }
  ];
  const W = 2.2, D = 0.85, CAP = 64;

  // ---- where ---------------------------------------------------------------------------------------------------------------------------------
  function walkLine(x, z, r) {                                    // is somebody's path within r of here?
    if (!pedNet.ready) return false;
    for (const q of pedNetNear(x, z, 30)) { const i = q[1], ax = pedNet.x[i], az = pedNet.z[i]; for (const e of pedNet.adj[i]) { const bx = pedNet.x[e[0]] - ax, bz = pedNet.z[e[0]] - az, L = bx * bx + bz * bz || 1, t = Math.max(0, Math.min(1, ((x - ax) * bx + (z - az) * bz) / L)); if (Math.hypot(ax + bx * t - x, az + bz * t - z) < r) return true; } }
    return false;
  }
  function furniture(x, z, r) {
    const D2 = window.streetDress; if (!D2 || !D2.items) return false;
    if (!Y.fur) { Y.fur = new Map(); for (const t in D2.items) for (const o of D2.items[t]) { const k = Math.floor(o.x / 20) + "," + Math.floor(o.z / 20); (Y.fur.get(k) || Y.fur.set(k, []).get(k)).push(o); } }
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const o of Y.fur.get((Math.floor(x / 20) + i) + "," + (Math.floor(z / 20) + j)) || []) if (Math.hypot(o.x - x, o.z - z) < r) return true;
    return false;
  }
  function good(x, z, yaw) {
    const fx = Math.sin(yaw), fz = Math.cos(yaw), rx = Math.cos(yaw), rz = -Math.sin(yaw), at = (a, b) => [x + rx * a + fx * b, z + rz * a + fz * b];
    for (const a of [-W / 2, 0, W / 2]) for (const b of [-0.95, 0, D / 2, 1.3]) {
      const q = at(a, b); if (insideBuilding(q[0], q[1], 0.05) || (b < 1 && xingRoadAt(q[0], q[1], 0.15)) || !ownRoadFree(world, q[0], q[1], null) || world.bridgeY(q[0], q[1]) !== null) return false;
    }
    if (world.sampleLand(x, z) < 0.9 || furniture(x, z, 1.7) || walkLine(x, z, 1.0)) return false;
    const y = [-1, 1].map(s => world.footY(...at(s * W / 2, 0))); return Math.abs(y[0] - y[1]) < 0.12;
  }
  // (an alley has no pavement of its own: a stall there would stand in the middle of the way through)
  const inAlley = (x, z) => world.cities.some(c => (c.streetPlan || []).some(L => !(L.fw > 0) && L.runs.some(r => { const a = L.pt(r[0]), b = L.pt(r[1]), dx = b[0] - a[0], dz = b[1] - a[1], t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz || 1))); return Math.hypot(a[0] + dx * t - x, a[1] + dz * t - z) < L.hw + 1.1; })));
  function* plan() {
    const out = [], doors = shops.list.filter(s => s.door && !s.vend).map(s => s.door), seed = (a, b) => rnd(Math.round(a), Math.round(b), 9173);
    // busy pavement: points of the footway network with a shop door within 45 m, those near a station first
    const cell = new Map(), ck = (x, z) => Math.floor(x / 45) + "," + Math.floor(z / 45); doors.forEach(d => { const k = ck(d[0], d[1]); (cell.get(k) || cell.set(k, []).get(k)).push(d); });
    const doorNear = (x, z, r) => { for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const d of cell.get(ck(x + i * 45, z + j * 45)) || []) if (Math.hypot(d[0] - x, d[1] - z) < r) return true; return false; };
    const st = commuteStations(), spots = []; let n = 0;
    for (let i = 0; i < pedNet.x.length; i++) { if (i % 400 === 399) yield; const x = pedNet.x[i], z = pedNet.z[i]; if (pedNet.adj[i].length && doorNear(x, z, 45)) spots.push([(st.some(s => Math.hypot(s.x - x, s.z - z) < 170) ? 0 : 1) + seed(x * 3, z * 3), i]); }
    spots.sort((a, b) => a[0] - b[0]);
    yield;
    for (const sp of spots) {
      if (out.length >= CAP) break; if (++n % 8 === 0) yield;
      const i = sp[1], px = pedNet.x[i], pz = pedNet.z[i]; if (out.some(o => Math.hypot(o.x - px, o.z - pz) < 130)) continue;
      const e = pedNet.adj[i][0][0], L = Math.hypot(pedNet.x[e] - px, pedNet.z[e] - pz) || 1, tx = (pedNet.x[e] - px) / L, tz = (pedNet.z[e] - pz) / L;
      for (const s of [-1, 1]) {
        const nx = -tz * s, nz = tx * s; let d = 1; while (d < 6 && !insideBuilding(px + nx * d, pz + nz * d, 0.05)) d += 0.2;
        if (d < 2.3 || d >= 6) continue;                                            // no wall, or no room between it and the people
        const x = px + nx * (d - 1.25), z = pz + nz * (d - 1.25), yaw = Math.atan2(-nx, -nz);
        if (doorNear(x, z, 3.4) || vending.list.some(o => Math.hypot(o.at[0] - x, o.at[1] - z) < 2.2) || !good(x, z, yaw) || inAlley(x, z)) continue;
        out.push({ x: x, z: z, yaw: yaw, y: world.footY(x, z), kind: KINDS[out.length % KINDS.length] }); break;
      }
    }
    out.forEach(o => { const c = Math.cos(o.yaw), s = Math.sin(o.yaw); solids.push({ c: [o.x, o.z], size: [W, D], yaw: o.yaw * 180 / Math.PI, y: o.y, h: 1.2 }); o.front = [o.x + s * 1.1, o.z + c * 1.1]; });
    buildSolidGrid(); Y.list = out; Y.ready = true; Y.fur = null;
  }
  Y.nearest = (x, z, r) => { let b = null, d = r || 1e9; for (const o of Y.list) { const q = Math.hypot(o.x - x, o.z - z); if (q < d) { d = q; b = o; } } return b && { x: b.front[0], z: b.front[1], stall: b, d: d }; };

  // ---- the cart: everything of one material in one mesh, shared by every stall of its kind ---------------------------------------------------
  function builder() {
    const sets = new Map();
    const put = (mat, g, x, y, z, rx, ry, rz) => { g = g.index ? g.toNonIndexed() : g; g.applyMatrix4(new T.Matrix4().compose(new T.Vector3(x, y, z), new T.Quaternion().setFromEuler(new T.Euler(rx || 0, ry || 0, rz || 0)), new T.Vector3(1, 1, 1))); (sets.get(mat) || sets.set(mat, []).get(mat)).push(g); };
    return { put, box: (mat, w, h, d, x, y, z, rx, ry, rz) => { const g = ShopAAA.metricBox(w, h, d).clone(); g.scale(w, h, d); put(mat, g, x, y, z, rx, ry, rz); },
      done(root) { sets.forEach((l, mat) => { const g = new T.BufferGeometry(); for (const k of ["position", "normal", "uv"]) { const n = k === "uv" ? 2 : 3, a = new Float32Array(l.reduce((s, q) => s + q.attributes.position.count, 0) * n); let o = 0; for (const q of l) { a.set(q.attributes[k].array, o); o += q.attributes[k].array.length; } g.setAttribute(k, new T.BufferAttribute(a, n)); } const m = new T.Mesh(g, mat); m.castShadow = !mat.emissiveMap && !mat.userData.glow; m.receiveShadow = true; root.add(m); }); } };
  }
  const canvas = (w, h, f) => { const c = document.createElement("canvas"); c.width = w; c.height = h; f(c.getContext("2d"), w, h); const t = new T.CanvasTexture(c); t.encoding = T.sRGBEncoding; t.anisotropy = 4; return t; };
  const JPF = "'Noto Sans JP', 'Hiragino Sans', 'Yu Gothic', sans-serif";
  function cart(K) {
    if (Y.made[K.id]) return Y.made[K.id];
    const M = ShopAAA.mat, B = builder(), root = new T.Group(), wood = M("wood", "#c99a6a"), dark = M("wood", "#8a6244"), steel = M("metal", "#aab0b6"), iron = M("metal", "#3a3d42");
    // the body: a counter of planks with a ledge, doors and two wheels
    B.box(wood, W, 0.78, D - 0.14, 0, 0.56, 0); for (let i = -3; i <= 3; i++) B.box(dark, 0.03, 0.74, 0.02, i * 0.33, 0.56, (D - 0.14) / 2 + 0.008);
    B.box(dark, W + 0.12, 0.05, D + 0.1, 0, 0.975, 0); B.box(wood, W + 0.04, 0.035, 0.3, 0, 0.83, D / 2 + 0.06); B.box(dark, W, 0.06, D - 0.2, 0, 0.14, 0);
    for (const s of [-1, 1]) { B.put(dark, new T.TorusGeometry(0.27, 0.035, 8, 26), s * (W / 2 + 0.05), 0.3, -0.05, 0, Math.PI / 2); B.put(steel, new T.CylinderGeometry(0.05, 0.05, 0.07, 14), s * (W / 2 + 0.05), 0.3, -0.05, 0, 0, Math.PI / 2); for (let i = 0; i < 4; i++) B.box(wood, 0.025, 0.52, 0.035, s * (W / 2 + 0.05), 0.3, -0.05, i * Math.PI / 4); B.box(dark, 0.05, 0.16, 0.05, s * (W / 2 - 0.1), 0.08, D / 2 - 0.15); }
    // four posts and a pitched cloth roof in stripes, with a scalloped edge
    for (const s of [-1, 1]) for (const f of [-1, 1]) B.box(dark, 0.055, 1.28, 0.055, s * (W / 2 - 0.05), 1.6, f * (D / 2 - 0.05));
    for (const f of [-1, 1]) B.box(dark, W, 0.05, 0.05, 0, 2.2, f * (D / 2 - 0.05));
    const c1 = M("plaster", K.c, { side: T.DoubleSide }), c2 = M("plaster", "#f3ead6", { side: T.DoubleSide }), n = 10, sw = (W + 0.5) / n;
    for (let i = 0; i < n; i++) { const m = i % 2 ? c2 : c1, x = -(W + 0.5) / 2 + sw * (i + 0.5); B.box(m, sw, 0.022, 0.86, x, 2.37, 0.36, 0.32); B.box(m, sw, 0.022, 0.62, x, 2.4, -0.33, -0.36); const g = new T.CircleGeometry(sw / 2, 12, Math.PI, Math.PI); g.scale(1, 0.6, 1); B.put(m, g, x, 2.235, 0.775); }
    // the sign on the roof's front edge, the short curtains under it, a price board
    const sign = canvas(1024, 192, (g, w, h) => { g.fillStyle = K.c; g.fillRect(0, 0, w, h); g.strokeStyle = K.ink; SignShape.border(g, 0, 0, w, h, 13, 7); g.fillStyle = K.ink; g.textAlign = "center"; g.textBaseline = "middle"; SignShape.text(g, K.jp, w * 0.38, h / 2 + 4, w * 0.58, 122, "900 {}px " + JPF); SignShape.text(g, K.sub, w * 0.82, h / 2 + 4, w * 0.25, 54, "700 {}px " + JPF); });
    const price = canvas(384, 512, (g, w, h) => { g.fillStyle = "#2a2018"; g.fillRect(0, 0, w, h); g.fillStyle = "#f6efe0"; SignShape.fill(g, 0, 0, w, h, 14); g.fillStyle = "#2a2018"; g.textAlign = "center"; g.font = "800 44px " + JPF; g.fillText("おしながき", w / 2, 78); K.sells.forEach((q, i) => { const y = 180 + i * 150; g.fillStyle = "#2a2018"; SignShape.text(g, ITEM[q[0]].name.replace(/,.*/, ""), w / 2, y, w - 64, 40, "700 {}px 'Konto Sans', Arial"); g.font = "900 62px 'Konto Sans', Arial"; g.fillStyle = "#b3261e"; g.fillText("¥" + q[1], w / 2, y + 66); }); });
    const lit = (t, e) => { const m = M("paint").clone(); m.map = t; m.color.set(0xffffff); m.emissive = new T.Color(1, 1, 1); m.emissiveMap = t; m.emissiveIntensity = e; nightMats.push({ m: m, gain: e * 1.6, floor: e }); return m; };
    B.put(lit(sign, 0.22), SignShape.geo(W * 0.94, 0.38).clone(), 0, 1.99, D / 2 + 0.06); B.put(dark, SignShape.geo(W * 0.94 + 0.05, 0.43, 0.03).clone(), 0, 1.99, D / 2 + 0.035); B.put(lit(price, 0.18), SignShape.geo(0.36, 0.48).clone(), -W / 2 + 0.28, 0.45, D / 2 - 0.045);
    // paper lanterns, ribbed, either side
    const paper = M("plaster", K.lantern).clone(); paper.emissive = new T.Color(K.lantern).convertSRGBToLinear(); paper.emissiveIntensity = 0.25; paper.userData.glow = true; nightMats.push({ m: paper, gain: 0.7, floor: 0.25 });
    for (const s of [-1, 1]) { const pts = []; for (let i = 0; i <= 18; i++) { const a = i / 18 * Math.PI; pts.push(new T.Vector2(0.035 + Math.sin(a) * 0.1 + (i % 2 ? 0.005 : 0), -Math.cos(a) * 0.17)); } const x = s * (W / 2 + 0.14), z = D / 2 + 0.1; B.put(paper, new T.LatheGeometry(pts, 22), x, 1.92, z); for (const k of [-1, 1]) B.put(iron, new T.CylinderGeometry(0.05, 0.05, 0.025, 16), x, 1.92 + k * 0.175, z); B.put(iron, new T.CylinderGeometry(0.004, 0.004, 0.2, 6), x, 2.18, z); }
    // what is cooking, and the things round it
    B.box(iron, 1.0, 0.1, 0.42, 0.28, 1.05, 0); const ember = M("plaster", "#ff7a2a").clone(); ember.emissive = new T.Color(1, 0.22, 0.03); ember.emissiveIntensity = 0.9; ember.userData.glow = true;
    if (K.id === "yakitori") { B.box(ember, 0.92, 0.02, 0.34, 0.28, 1.09, 0); for (let i = 0; i < 12; i++) B.box(steel, 0.008, 0.008, 0.42, -0.17 + i * 0.082, 1.115, 0); } else B.box(steel, 0.94, 0.02, 0.36, 0.28, 1.1, 0);
    const food = (id, x, y, z, rx, ry, rz, k) => { const g = eat.model(id); g.updateMatrixWorld(true); const m4 = new T.Matrix4().compose(new T.Vector3(x, y, z), new T.Quaternion().setFromEuler(new T.Euler(rx, ry || 0, rz || 0)), new T.Vector3(k || 1, k || 1, k || 1)); g.traverse(o => { if (o.isMesh) { const q = o.geometry.clone(); q.applyMatrix4(o.matrixWorld); q.applyMatrix4(m4); B.put(o.material, q, 0, 0, 0); } }); };
    if (K.id === "yakitori") { for (let i = 0; i < 9; i++) food("yakitori", -0.13 + i * 0.1, 1.135, 0.03, -Math.PI / 2, 0, (i % 3 - 1) * 0.06); for (let i = 0; i < 3; i++) food("karaagecup", -0.85 + i * 0.13, 1.045, 0.22, 0); }
    else if (K.id === "tako") { const pan = M("plaster", "#bf7a33"), sauce = M("plastic", "#56250f"); for (let i = 0; i < 9; i++) for (let j = 0; j < 4; j++) { B.put(pan, new T.SphereGeometry(0.028, 12, 9), -0.12 + i * 0.1, 1.12, -0.13 + j * 0.087); if ((i + j) % 3) B.put(sauce, new T.CylinderGeometry(0.016, 0.02, 0.006, 10), -0.12 + i * 0.1, 1.146, -0.13 + j * 0.087); } food("takoyaki", -0.55, 1.01, 0.2, 0); for (let i = 0; i < 5; i++) food("sweetpotato", -0.95 + (i % 3) * 0.1, 1.04 + (i > 2 ? 0.05 : 0), 0.1 + (i > 2 ? 0.02 : 0), Math.PI / 2, 0, 0.1 * i); }
    else { for (let i = 0; i < 10; i++) food("taiyaki", -0.1 + (i % 5) * 0.19, 1.13, i < 5 ? -0.09 : 0.09, -Math.PI / 2, 0, 0.1); for (let i = 0; i < 7; i++) food("dango", -0.95 + i * 0.07, 1.02, 0.14, -Math.PI / 2); B.box(M("wood", "#d8b88a"), 0.52, 0.014, 0.26, -0.74, 1.005, 0.13); }
    for (let i = 0; i < 3; i++) { const x = -0.9 + i * 0.1; B.put(M("plastic", ["#8a1f16", "#f0c23a", "#3a2214"][i]), new T.CylinderGeometry(0.025, 0.03, 0.14, 14), x, 1.07, -0.2); B.put(M("plastic", "#f3efe6"), new T.ConeGeometry(0.013, 0.05, 10), x, 1.165, -0.2); }
    B.put(steel, new T.CylinderGeometry(0.11, 0.11, 0.2, 20), -0.5, 1.1, -0.2);
    const bulb = M("plaster", "#ffe3b0").clone(); bulb.emissive = new T.Color(1, 0.72, 0.4); bulb.emissiveIntensity = 0.5; bulb.userData.glow = true; nightMats.push({ m: bulb, gain: 2.2, floor: 0.5 }); B.put(bulb, new T.SphereGeometry(0.045, 14, 10), 0.1, 2.02, 0);
    B.done(root); return (Y.made[K.id] = root);
  }
  Y.cart = id => cart(KINDS.find(k => k.id === id) || KINDS[0]);

  // ---- a little smoke off the plate ----------------------------------------------------------------------------------------------------------------
  let puff = null;
  function smoke(o) {
    if (!puff) puff = canvas(64, 64, g => { const q = g.createRadialGradient(32, 32, 2, 32, 32, 31); q.addColorStop(0, "rgba(255,255,255,0.5)"); q.addColorStop(1, "rgba(255,255,255,0)"); g.fillStyle = q; g.fillRect(0, 0, 64, 64); });
    o.smoke = []; for (let i = 0; i < 6; i++) { const s = new T.Sprite(new T.SpriteMaterial({ map: puff, transparent: true, depthWrite: false, opacity: 0, color: 0xcfcac4 })); s.userData.p = i / 6; o.g.add(s); o.smoke.push(s); }
  }
  function show(o) {
    o.g = new T.Group(); const c = cart(o.kind).clone(); o.g.add(c); o.g.position.set(o.x, o.y, o.z); o.g.rotation.y = o.yaw; scene.add(o.g); smoke(o); Y.live.push(o);
  }
  function hide(o) { scene.remove(o.g); o.smoke.forEach(s => s.material.dispose()); o.g = null; o.cook = null; Y.live.splice(Y.live.indexOf(o), 1); }
  function cook(o) {
    if (o.cook || typeof pplLib !== "object" || !pplLib.ready.length) return; const SR = window.ShopRooms, e = pplLib.ready[Math.abs(Math.round(o.x * 7 + o.z)) % pplLib.ready.length], f = pplFigure(e, 0.98);
    try { if (SR && SR.uniform) SR.uniform(f, o.kind.c); } catch (er) { /* in their own clothes */ }
    f.holder.position.set(0.2, 0, -0.78); o.g.add(f.holder); pedPlay(f, f.acts.reach ? "reach" : "idle", 0); o.cook = f; o.ct = 2; f._y = o;
  }

  // ---- buying ---------------------------------------------------------------------------------------------------------------------------------------
  const line = k => { const a = (window.TALK_LINES || { npc: {} }).npc[k] || [""]; return a[(Math.random() * a.length) | 0]; };
  function cry(o, k) { const l = line(k); if (!l) return; const w = { x: o.x, y: o.y, z: o.z, female: !!(o.cook && o.cook.female), _bv: o.bv }; if (window.VO && VO.bark) { VO.bark(w, l); o.bv = w._bv; } else say("“" + l + "”", 3); }
  const shut = () => say("The cook has stepped away. Come back in a moment.", 2.5);
  Y.open = function (o) {
    if (!o || !window.career || !career.menu) return shut(); cry(o, "vendor_hello"); const off = window.standing && standing.honor ? standing.honor.effects().priceMul : 1;
    career.menu({ head: o.kind.name, tag: o.kind.jp, body: "You have " + yenText(purse.yen) + ".", cancel() {}, opts: o.kind.sells.map(q => { const it = ITEM[q[0]], p = Math.round(q[1] * off / 10) * 10; return { label: it.name, note: it.note + " · " + yenText(p), dim: purse.yen < p, fn: () => buy(o, it, p) }; }) });
  };
  Y.hello = o => cry(o, "vendor_hello");
  Y.offers = o => { const off = window.standing && standing.honor ? standing.honor.effects().priceMul : 1; return o.kind.sells.map(q => ({ it: ITEM[q[0]], price: Math.round(q[1] * off / 10) * 10 })); };
  Y.buy = (o, it, p, now) => buy(o, it, p, now);
  function buy(o, it, p, straight) {
    const pay = now => { if (purse.yen < p) return; purse.yen -= p; Y.sold++; try { noteBuy("yatai", p); } catch (e) { /* no loyalty card */ } bagAdd(it.id, 1); cry(o, "vendor_thanks"); if (o.cook) { pedPlay(o.cook, "bow", 0.3); o.ct = 1.6; } if (!now || !consumeItem(it.id)) say(it.name + " in your bag. Press J to eat.", 3); };
    if (straight !== undefined) { pay(straight); return; }
    career.menu({ head: it.name, tag: yenText(p), body: it.note + ".", cancel() {}, opts: [{ label: "Eat it now", fn: () => pay(true) }, { label: "Keep it for later", fn: () => pay(false) }] });
  }
  const here = () => { if (!Y.live.length || interior.active || drive.car || drive.train || player.mode !== "walk" || cut.active) return null; for (const o of Y.live) if (Math.hypot(o.front[0] - player.pos.x, o.front[1] - player.pos.z) < 1.5) return o; return null; };
  const S = () => window.standing;
  Y.here = here;
  const use = window.useRide, pr = window.updatePrompt;
  window.useRide = function () { const o = here(); if (o) { Y.open(o); return; } return use.apply(this, arguments); };
  window.updatePrompt = function () { const o = here(); if (o && window.ACTS && !document.body.classList.contains("touch")) { setPromptText(null); return; } if (o) { setPromptText(o.kind.name + ": buy something to eat"); return; } return pr.apply(this, arguments); };

  // ---- each frame --------------------------------------------------------------------------------------------------------------------------------------
  let gen = null, t = 0, forWorld = null;
  function tick(dt) {
    if (!player.placed || !world) return;
    if (forWorld !== world) { forWorld = world; Y.ready = false; gen = null; while (Y.live.length) hide(Y.live[0]); Y.list = []; Y.made = {}; }
    if (!Y.ready) { if (!gen) { if (!vending.list.length || !pedNet.ready || (window.streetDress && streetDress.on && !streetDress.ready)) return; gen = plan(); } const a = performance.now(); while (performance.now() - a < 2) if (gen.next().done) { gen = null; break; } return; }
    t -= dt; const at = drive.car ? drive.car.pos : player.pos;
    if (t <= 0) { t = 0.5; const R = interior.active ? 0 : (window.GPU_GUARD && GPU_GUARD.on) || gfx.tier === "low" ? 55 : 95; let made = false; for (const o of Y.list) { const d = Math.hypot(o.x - at.x, o.z - at.z); if (o.g) { if (d > R + 20) hide(o); } else if (d < R && !made) { made = true; show(o); } } }
    for (const o of Y.live) {
      const d = Math.hypot(o.x - at.x, o.z - at.z); if (!o.cook && d < 50) cook(o);
      for (const s of o.smoke) { const p = s.userData.p = (s.userData.p + dt * 0.22) % 1; s.position.set(0.28 + Math.sin(p * 5 + s.id) * 0.1, 1.2 + p * 1.1, 0.05 - p * 0.1); s.scale.setScalar(0.18 + p * 0.55); s.material.opacity = Math.sin(p * Math.PI) * 0.22; }
      if (o.cook && d < 50) { const f = o.cook; f.mixer.update(dt); o.ct -= dt; if (o.ct <= 0) { o.ct = 2 + Math.random() * 4; const a = d < 3 ? ["idle", "browse"] : ["reach", "browse", "idle"], k = a[(Math.random() * a.length) | 0]; pedPlay(f, f.acts[k] ? k : "idle", 0.5); } }
    }
  }
  const was = window.tick;
  window.tick = function (dt) { const r = was.apply(this, arguments); if (!paused && !(typeof title === "object" && title.on)) try { tick(Math.min(0.1, dt || 0)); } catch (e) { if (!Y.err) { Y.err = String(e && e.stack || e); console.warn("[yatai]", e); } } return r; };
  Y.tick = tick; Y.show = show;
  console.log("[yatai] " + Y.version + " ready");
})();
