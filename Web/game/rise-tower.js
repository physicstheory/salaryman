// ---- Tenjō Residence (天上, "above the sky"): the most expensive apartment building in the country ---------------------------------------
// Duncan, 2027-01-02: Seiko's home moves "from his starting apartment to the top of the most expensive apartment building in the country".
// So that building has to stand in Tōkonto from the first day, where he can look up at it on his way to work. 226 m and 56 floors, a little
// shorter than SOTI Tower, and everything SOTI is not: round-cornered, every floor edged in pale stone so the whole of it is drawn in fine
// horizontal lines, two gardens cut through it at a third and two thirds of its height, and a slatted bronze lantern on top, over the
// penthouse, which is lit at night and can be seen from most of the city.
//
// TENJO.place(city) picks its plot before the shops are given theirs; TENJO.build(plot) makes it. The rooms inside are game/rise-rooms.js.
// Off: ?tenjo=0 (the flats there then are in an ordinary building).
(function () {
  "use strict";
  const X = window.TENJO = { version: "1.0.0", plot: null, H: 226, FL: 4.0, floors: 56, half: 15, podium: 9, podHalf: 19, on: !/[?&]tenjo=0\b/.test(location.search), GARDENS: [[77, 86], [149, 158]] };
  const lift = () => (typeof CITY_LIFT === "number" ? CITY_LIFT : 0.7);      // the painted city ground lies this much over the graded plot
  const CROWN = 212;                                        // the lantern stands on the roof of the penthouse

  // ---- where: a good plot of its own, a walk from SOTI, near the castle's moat and its trees if it can be ------------------------------------
  X.place = function (city) {
    X.plot = null; X.at = null;
    if (!X.on || !city || !city.plots || typeof story === "undefined" || !story.soti) return null;
    const so = story.soti.at, moat = city.moat, named = new Set((city.sites || []).map(s => s.plot)), st = (city.stations || []);
    let best = null, score = -1e9;
    for (const p of city.plots) {
      if (p.shop || p.absorbed || named.has(p) || !/^(tower|office|glass|flats|midrise)$/.test(p.kind) || Math.min(p.size[0], p.size[1]) < 40) continue;
      const d = Math.hypot(p.centre[0] - so[0], p.centre[1] - so[1]); if (d < 320 || d > 1900) continue;
      if (st.some(s => Math.hypot(s.centre[0] - p.centre[0], s.centre[1] - p.centre[1]) < 70)) continue;
      const m = moat ? Math.hypot(p.centre[0] - moat.centre[0], p.centre[1] - moat.centre[1]) - moat.inner : 600;
      const sc = -Math.abs(m - 160) * 0.5 - Math.abs(d - 800) * 0.25 + Math.min(60, Math.min(p.size[0], p.size[1])) * 3;
      if (sc > score) { score = sc; best = p; }
    }
    if (!best) { console.warn("[Tenjo] no plot for it"); return null; }
    if (typeof plotFaceRoad === "function") plotFaceRoad(city, best);
    best.kind = "tower"; best.tenjo = true; best.shop = best.shop || "tenjo"; best.height = X.H; best.floors = X.floors;
    X.plot = best;
    const pod = X.podHalf = Math.min(19, Math.min(best.size[0], best.size[1]) / 2 - 2), yaw = best.yaw * Math.PI / 180, f = pod + 2.2;
    X.at = { at: best.centre.slice(), yaw, groundY: best.groundY, door: [best.centre[0] + Math.sin(yaw) * f, best.centre[1] + Math.cos(yaw) * f] };
    (city.sites = city.sites || []).push({ name: "Tenjo Residence", note: "The most expensive flats in the country. The top floor has never been on the market.", at: [best.centre[0], best.groundY, best.centre[1]], plot: best });
    return X.at;
  };

  // ---- the plan: a square with very round corners -----------------------------------------------------------------------------------------------
  const SEG = 48;
  function ring(a, k) { const e = 2 / (k || 4.2), out = []; for (let i = 0; i < SEG; i++) { const t = (i + 0.5) / SEG * Math.PI * 2, c = Math.cos(t), s = Math.sin(t); out.push([a * Math.sign(c) * Math.pow(Math.abs(c), e), a * Math.sign(s) * Math.pow(Math.abs(s), e)]); } return out; }
  function Geo() { this.p = []; this.u = []; }
  Geo.prototype.quad = function (a, b, c, d, u0, v0, u1, v1) { this.p.push(...a, ...b, ...c, ...a, ...c, ...d); this.u.push(u0, v0, u1, v0, u1, v1, u0, v0, u1, v1, u0, v1); };
  // a wall round the plan from y0 to y1, facing out (or in)
  Geo.prototype.wall = function (R, y0, y1, us, vs, inward) {
    let run = 0; us = us || 1; vs = vs || 1;
    for (let i = 0; i < R.length; i++) { const a = R[i], b = R[(i + 1) % R.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]), u0 = run / us, u1 = (run + l) / us; run += l;
      if (inward) this.quad([a[0], y0, a[1]], [b[0], y0, b[1]], [b[0], y1, b[1]], [a[0], y1, a[1]], u0, y0 / vs, u1, y1 / vs);
      else this.quad([b[0], y0, b[1]], [a[0], y0, a[1]], [a[0], y1, a[1]], [b[0], y1, b[1]], u1, y0 / vs, u0, y1 / vs); }
  };
  // a flat ring between two plans, facing up or down
  Geo.prototype.annulus = function (R, r, y, down) { for (let i = 0; i < R.length; i++) { const j = (i + 1) % R.length, A = [R[i][0], y, R[i][1]], B = [R[j][0], y, R[j][1]], C = [r[j][0], y, r[j][1]], D = [r[i][0], y, r[i][1]]; if (down) this.quad(A, B, C, D, 0, 0, 1, 1); else this.quad(B, A, D, C, 0, 0, 1, 1); } };
  Geo.prototype.box = function (w, h, d, x, y, z, ry) {
    const c = Math.cos(ry || 0), s = Math.sin(ry || 0), P = (a, b, e) => [x + a * w / 2 * c + e * d / 2 * s, y + b * h / 2, z - a * w / 2 * s + e * d / 2 * c];
    [[[-1, -1, 1], [1, -1, 1], [1, 1, 1], [-1, 1, 1], w, h], [[1, -1, -1], [-1, -1, -1], [-1, 1, -1], [1, 1, -1], w, h], [[1, -1, 1], [1, -1, -1], [1, 1, -1], [1, 1, 1], d, h], [[-1, -1, -1], [-1, -1, 1], [-1, 1, 1], [-1, 1, -1], d, h], [[-1, 1, 1], [1, 1, 1], [1, 1, -1], [-1, 1, -1], w, d], [[-1, -1, -1], [1, -1, -1], [1, -1, 1], [-1, -1, 1], w, d]]
      .forEach(f => this.quad(P(...f[0]), P(...f[1]), P(...f[2]), P(...f[3]), 0, 0, f[4], f[5]));
  };
  Geo.prototype.mesh = function (mat, cast) { const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(this.u, 2)); g.computeVertexNormals(); g.computeBoundingSphere(); const m = new THREE.Mesh(g, mat); m.castShadow = !!cast; m.receiveShadow = true; return m; };

  // ---- the glass: eight bays by eight floors of homes, no two alike, and which of them have somebody in ----------------------------------------
  function glassMaps() {
    const S = 1024, n = 8, w = S / n, day = document.createElement("canvas"), lit = document.createElement("canvas"); day.width = day.height = lit.width = lit.height = S;
    const g = day.getContext("2d"), l = lit.getContext("2d"); let sd = 58; const r = () => { sd = (sd * 16807) % 2147483647; return sd / 2147483647; };
    l.fillStyle = "#000"; l.fillRect(0, 0, S, S);
    for (let j = 0; j < n; j++) { let home = r(), tone = 0;
      for (let i = 0; i < n; i++) {
        if (i % 2 === 0) { home = r(); tone = r(); }
        const x = i * w, y = j * w, q = g.createLinearGradient(0, y, 0, y + w); q.addColorStop(0, "#56707f"); q.addColorStop(0.55, "#7d95a1"); q.addColorStop(1, "#3c4c57"); g.fillStyle = q; g.fillRect(x, y, w, w);
        const cur = r(); if (cur < 0.45) { const cw = w * (0.12 + r() * 0.3); g.fillStyle = tone < 0.5 ? "rgba(226,216,198,.78)" : "rgba(170,160,148,.7)"; g.fillRect(r() < 0.5 ? x : x + w - cw, y + 4, cw, w); }
        g.fillStyle = "rgba(20,24,28,.35)"; g.fillRect(x, y + w * 0.82, w, w * 0.18);
        g.fillStyle = "#3a322a"; g.fillRect(x, y, 5, w); g.fillRect(x, y, w, 8); if (i % 2) { g.fillRect(x + w / 2, y, 2, w); }
        if (home < 0.5) { const q2 = l.createLinearGradient(0, y, 0, y + w); const c = tone < 0.7 ? [255, 206, 140] : [255, 232, 204]; q2.addColorStop(0, "rgba(" + c + ",1)"); q2.addColorStop(1, "rgba(" + c + ",.35)"); l.fillStyle = q2; l.fillRect(x + 6, y + 9, w - 7, w - 12); if (cur < 0.45) { l.fillStyle = "rgba(0,0,0,.45)"; l.fillRect(x + 6, y + 9, w * 0.2, w - 12); } }
      } }
    const T = (c, srgb) => { const t = new THREE.CanvasTexture(c); if (srgb) t.encoding = THREE.sRGBEncoding; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; return t; };
    return { map: T(day, true), lit: T(lit, true) };
  }

  X.build = function (plot) {
    const group = new THREE.Group(); group.name = "Tenjo Residence";
    const hi = gfx.high, maps = glassMaps(), BAY = 3.1, FL = X.FL, a = X.half, pod = X.podHalf;
    const glassP = { map: maps.map, emissive: new THREE.Color(1, 1, 1), emissiveMap: maps.lit, emissiveIntensity: nightState.lit > 0 ? nightState.lit * 1.1 : 0 };
    const glass = hi ? new THREE.MeshStandardMaterial(Object.assign(glassP, { roughness: 0.12, metalness: 0, envMap: gfx.env || null, envMapIntensity: 1.2 })) : new THREE.MeshLambertMaterial(glassP);
    nightMats.push({ m: glass, gain: 1.1, env: glass.envMapIntensity });
    const stone = pbrMat("concrete", 0xe7dfd1, { roughness: 0.72, metalness: 0 }), bronze = pbrMat("metal", 0x59402a, { roughness: 0.36, metalness: 0.85, envMapIntensity: 1.0 }), dark = pbrMat("stone", 0x35322e, { roughness: 0.8 });
    const warm = new THREE.MeshStandardMaterial({ color: 0xffe2b8, map: maps.map, emissive: new THREE.Color(0xffc680), emissiveIntensity: nightState.lit > 0 ? nightState.lit * 1.3 : 0, roughness: 0.6 }); warm.map = null; applyPbrKit(warm, "paint", {});
    nightMats.push({ m: warm, gain: 1.3 });
    const G = new Geo(), SL = new Geo(), BR = new Geo(), DK = new Geo(), WM = new Geo(), LF = new Geo();
    const R = ring(a), E = ring(a + 0.95), core = ring(a - 5, 3);
    // three lengths of tower with a garden between each
    const runs = [[X.podium, X.GARDENS[0][0]], [X.GARDENS[0][1], X.GARDENS[1][0]], [X.GARDENS[1][1], CROWN]];
    runs.forEach(([y0, y1], k) => {
      G.wall(R, y0, y1, BAY * 8, FL * 8);
      // the last two storeys are the penthouse, twice the height: no floor line across its glass
      const n = Math.round((y1 - y0) / FL);
      for (let i = 0; i <= n; i++) { const y = y0 + (y1 - y0) * i / n, pent = k === 2 && i === n - 1; if (pent) continue; const t = i === 0 || i === n ? 0.5 : 0.24; SL.wall(E, y - t, y + t); SL.annulus(E, R, y + t); SL.annulus(E, R, y - t, true); }
      // bronze fins, closer together towards the corners because the plan is
      for (let i = 0; i < SEG; i += 2) { const p = R[i], ang = Math.atan2(p[0], p[1]); BR.box(0.1, y1 - y0 - 1, 0.62, p[0] + Math.sin(ang) * 0.34, (y0 + y1) / 2, p[1] + Math.cos(ang) * 0.34, ang); }
      SL.annulus(R, core, y1, false); SL.annulus(R, core, y0, true);
    });
    // the gardens: the core carries on through them, eight columns, a lit ceiling, and trees out to the edge
    let sd = 7; const rnd1 = () => { sd = (sd * 16807) % 2147483647; return sd / 2147483647; };
    X.GARDENS.forEach(([y0, y1]) => {
      DK.wall(core, y0, y1); WM.annulus(ring(a - 1.5), ring(a - 3.2), y1 - 0.55, true);
      for (let i = 0; i < 8; i++) { const t = (i + 0.5) / 8 * Math.PI * 2; BR.box(0.7, y1 - y0, 0.7, Math.cos(t) * (a - 1.6), (y0 + y1) / 2, Math.sin(t) * (a - 1.6), -t); }
      for (let i = 0; i < 26; i++) { const t = (i + rnd1() * 0.6) / 26 * Math.PI * 2, q = a - 2.4 + rnd1() * 1.6, s = 1.0 + rnd1() * 1.7; leaves(LF, Math.cos(t) * q, y0 + 0.6 + s * 0.9, Math.sin(t) * q, s, rnd1); }
    });
    // the lantern: a lit drum behind forty-eight tall bronze slats, and a thin roof floating on them
    const drum = ring(a - 2.6, 3.6), slat = ring(a - 0.5, 4.2), cap = ring(a + 0.6);
    SL.annulus(R, drum, CROWN + 0.02); WM.wall(drum, CROWN + 0.6, X.H - 1.4); DK.annulus(drum, ring(0.01), X.H - 1.4);
    slat.forEach(p => { const ang = Math.atan2(p[0], p[1]); BR.box(0.22, X.H - CROWN, 0.95, p[0], (X.H + CROWN) / 2, p[1], ang); });
    SL.wall(cap, X.H - 0.35, X.H + 0.35); SL.annulus(cap, drum, X.H + 0.35); SL.annulus(cap, drum, X.H - 0.35, true);
    // the ground floor: dark stone, bronze-framed glass set back under a deep lit canopy, and the name beside the door
    const pr = ring(pod, 6), pi = ring(pod - 0.9, 6);
    DK.wall(pr, 0, 0.5); G.wall(pi, 0, 5.2, BAY * 8, 5.2 * 8); SL.annulus(pr, pi, 5.2, true); DK.wall(pr, 5.2, X.podium); SL.wall(ring(pod + 0.25, 6), X.podium - 0.4, X.podium); SL.annulus(ring(pod + 0.25, 6), R, X.podium);
    for (let i = 0; i < SEG; i++) { const p = pr[i], ang = Math.atan2(p[0], p[1]); if (p[1] > pod * 0.9 && Math.abs(p[0]) < 4.4) continue; BR.box(0.18, 5.2, 0.5, p[0] * 0.985, 2.6, p[1] * 0.985, ang); }
    BR.box(11, 0.28, 5.2, 0, 4.7, pod + 1.4); WM.box(10.2, 0.05, 4.4, 0, 4.54, pod + 1.4); for (const s of [-1, 1]) BR.box(0.3, 4.6, 0.3, s * 5.1, 2.3, pod + 3.6);
    for (const s of [-1, 1]) { DK.box(5.2, 0.7, 1.5, s * (pod * 0.66), 0.35, pod + 0.8); for (let i = 0; i < 6; i++) leaves(LF, s * (pod * 0.66) + (i - 2.5) * 0.85, 1.05, pod + 0.8, 0.62, rnd1); }
    const nameC = document.createElement("canvas"); nameC.width = 1024; nameC.height = 256; { const g = nameC.getContext("2d"); g.fillStyle = "#2b2823"; g.fillRect(0, 0, 1024, 256); g.fillStyle = "#e9cf9d"; g.textAlign = "center"; g.font = "600 128px " + (typeof JP === "string" ? JP : "serif"); g.fillText("天 上", 512, 138); g.font = "500 46px " + (typeof UI === "string" ? UI : "sans-serif"); g.fillText("TENJŌ  RESIDENCE", 512, 212); }
    const nt = new THREE.CanvasTexture(nameC); nt.encoding = THREE.sRGBEncoding; const nameM = new THREE.MeshStandardMaterial({ map: nt, emissive: new THREE.Color(1, 1, 1), emissiveMap: nt, emissiveIntensity: 0.5, roughness: 0.5 }); applyPbrKit(nameM, "metal", { detail: 0.3 }); nameM.map = nt;
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(4.4, 1.1), nameM); sign.position.set(0, 6.9, pod + 0.05); group.add(sign);
    const leaf = pbrMat("leaf", 0x35532a, { side: THREE.DoubleSide, roughness: 0.85 });
    [[G, glass], [SL, stone], [BR, bronze], [DK, dark], [WM, warm], [LF, leaf]].forEach(([g, m], i) => group.add(g.mesh(m, i < 2)));
    grounds(plot, group, pod, stone);
    group.position.set(plot.centre[0], plot.groundY + lift(), plot.centre[1]); group.rotation.y = plot.yaw * Math.PI / 180;
    X.group = group;
    return group;
  };
  // its own grounds: a paved court to the street, lawns behind clipped hedges, and pale kerbs between them
  const court = plot => ({ W: plot.size[0] / 2 - 1.5, D: plot.size[1] / 2 - 1.5, c: X.podHalf + 7 });
  function grounds(plot, group, pod, stone) {
    const { W, D, c } = court(plot), P = new Geo(), L = new Geo(), K = new Geo(), H = new Geo();
    const flat = (B, x0, x1, z0, z1, y, u) => B.quad([x0, y, z1], [x1, y, z1], [x1, y, z0], [x0, y, z0], x0 / u, z1 / u, x1 / u, z0 / u);
    flat(P, -c, c, -pod - 6, D, 0.07, 3); const back = -pod - 6;
    [[-W, -c, -D, D], [c, W, -D, D], [-c, c, -D, back]].forEach(([x0, x1, z0, z1]) => { if (x1 - x0 < 1 || z1 - z0 < 1) return; flat(L, x0, x1, z0, z1, 0.1, 2.5);
      const mx = (x0 + x1) / 2, mz = (z0 + z1) / 2, w = x1 - x0, d = z1 - z0; K.box(w, 0.26, 0.28, mx, 0.1, z1); K.box(w, 0.26, 0.28, mx, 0.1, z0); K.box(0.28, 0.26, d, x0, 0.1, mz); K.box(0.28, 0.26, d, x1, 0.1, mz); });
    for (const s of [-1, 1]) { if (W - c > 3) { H.box(0.9, 1.0, D - back - 3, s * (c + 1.1), 0.55, (D + back) / 2 - 1); H.box(W - c - 2, 1.0, 0.9, s * ((W + c) / 2 + 0.5), 0.55, D - 1.2); } }
    // bands of darker stone across the court, leading to the door
    const B = new Geo(); for (let z = pod + 7; z < D - 1; z += 4) B.box(c * 2 - 1, 0.02, 0.5, 0, 0.075, z); for (const s of [-1, 1]) B.box(0.5, 0.024, D - pod, s * 5.6, 0.075, (D + pod) / 2);
    const pave = pbrMat("concrete", 0xb9b2a6, { roughness: 0.8 }), grass = pbrMat("leaf", 0x5b7a35, { roughness: 0.95 }), hedge = pbrMat("leaf", 0x33502a, { roughness: 0.95 }), band = pbrMat("stone", 0x5b5750, { roughness: 0.7 });
    [[P, pave], [L, grass], [K, stone], [H, hedge], [B, band]].forEach(([g, m]) => { const q = g.mesh(m, g === H); q.receiveShadow = true; group.add(q); });
    if (typeof world === "object" && world && world.paveAdd) { const y = plot.yaw * Math.PI / 180, cs = Math.cos(y), sn = Math.sin(y), o = []; for (let i = 0; i < P.p.length; i += 3) o.push(plot.centre[0] + P.p[i] * cs + P.p[i + 2] * sn, plot.groundY + lift() + P.p[i + 1], plot.centre[1] - P.p[i] * sn + P.p[i + 2] * cs); try { world.paveAdd(o, "walk"); } catch (e) { /* the soil, 7 cm lower */ } }
  }
  // the trees on those lawns, for the city's own planting (konto.html's massing adds them to the rest)
  X.trees = function (plot) {
    const { W, D, c } = court(plot), y = plot.yaw * Math.PI / 180, cs = Math.cos(y), sn = Math.sin(y), out = []; let sd = 31; const r = () => { sd = (sd * 16807) % 2147483647; return sd / 2147483647; };
    const add = (x, z, s) => out.push({ c: [plot.centre[0] + x * cs + z * sn, plot.centre[1] - x * sn + z * cs], y: plot.groundY + lift() + 0.05, s, where: "park" });
    for (const s of [-1, 1]) { if (W - c < 6) continue; for (let z = -D + 6; z < D - 4; z += 8.5) add(s * (c + 4.2), z, 1.0 + r() * 0.15); for (let i = 0; i < Math.min(16, (W - c) * 0.5); i++) add(s * (c + 9 + r() * Math.max(0, W - c - 13)), (r() - 0.5) * (D * 2 - 10), 0.8 + r() * 0.6); }
    return out;
  };
  // a clump of foliage: single bent leaves standing off a middle
  function leaves(B, x, y, z, s, r) {
    for (let i = 0; i < 46; i++) { const v = 1 - 1.7 * (i + 0.5) / 46, q = Math.sqrt(Math.max(0, 1 - v * v)), t = i * 2.39996, d = [Math.cos(t) * q, v, Math.sin(t) * q], k = 0.5 + r() * 0.3, l = s * (0.34 + r() * 0.24), sx = -d[2], sz = d[0], n = Math.hypot(sx, sz) || 1, w = l * 0.34;
      const c = [x + d[0] * s * k, y + d[1] * s * k, z + d[2] * s * k], tip = [c[0] + d[0] * l, c[1] + d[1] * l - l * 0.18, c[2] + d[2] * l], m = [(c[0] + tip[0]) / 2, (c[1] + tip[1]) / 2 + l * 0.1, (c[2] + tip[2]) / 2];
      B.quad(c, [m[0] + sx / n * w, m[1], m[2] + sz / n * w], tip, [m[0] - sx / n * w, m[1], m[2] - sz / n * w], 0, 0, 1, 1); }
  }
  // what the player walks into: the ground floor, and the shaft above it
  X.solids = plot => [{ c: plot.centre, size: [X.podHalf * 2, X.podHalf * 2], yaw: plot.yaw, y: plot.groundY, h: X.podium, landmark: true, tenjo: true }, { c: plot.centre, size: [X.half * 2, X.half * 2], yaw: plot.yaw, y: plot.groundY, h: X.H, landmark: true, tenjo: true }];
})();
