// Highways: the three expressways of Konto, how wide they are, what stands on them, and the signs that tell you where you are going.
//
//   Konto Coastal Expressway (E1)          round the island, planned by planHighway in konto.html
//   Airport Expressway (E8)                from the capital to the international airport, planned here (planAirport)
//   Konto Metropolitan Expressway (C1)     the viaduct round the middle of Tōkonto, planned in planCity
//
// One cross-section for all of them (HIGHWAYS.X): three lanes each way, a median with a barrier, an inner margin and a hard shoulder. The paint
// (roadMarkings), the traffic (roadLaneCentres, LIVING.ringLanes) and the toll plazas all ask X, so they cannot disagree. Where the Airport
// Expressway crosses the coastal one there is a full interchange: four slip roads to the left, four loops to the right.
//
// Signs: HIGHWAYS.signs holds every one of them. The posts, gantries and blank green panels are built once. Only the nearest few have their words
// painted, on a small pool of canvases that moves along with you, so four hundred signs cost the memory of sixteen.
//
// Console: HIGHWAYS.report(). Test: node Game/tools/highways-test.mjs. Signs off: ?signs=0
"use strict";
(function () {
  const HW = window.HIGHWAYS = { lines: [], signs: [], ramps: [], lamps: [], exits: [], on: !/[?&]signs=0\b/.test(location.search) };
  const WIDE = HW.WIDE = 16.5, RAMP = HW.RAMP = 4.2, TAU = Math.PI * 2;
  const cl = (v, a, b) => v < a ? a : v > b ? b : v, ss = (a, b, v) => { const t = cl((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

  // ---- the cross-section ------------------------------------------------------------------------------------------------------------------------------
  // in: the line beside the median. out: the line beside the shoulder. Both from the centre of the road, in metres. The city's viaduct has the
  // same lanes and a narrower shoulder.
  HW.isWide = hw => hw > 13.9;
  HW.X = hw => {
    const a = hw >= 16 ? 2.5 : 2.0, b = hw >= 16 ? hw - 3.2 : hw - 1.75, n = 3, lw = (b - a) / n, c = [];
    for (let k = 0; k < n; k++) c.push(a + (k + 0.5) * lw);
    return { in: a, out: b, n: n, lw: lw, centres: c };
  };
  HW.XGLSL = { a: "(hw > 15.9 ? 2.5 : 2.0)", b: "(hw > 15.9 ? hw - 3.2 : hw - 1.75)" };

  // ---- planning -----------------------------------------------------------------------------------------------------------------------------------------
  // The coastal road turns in to Shiokawa and straight out again, on a bend of sixteen metres: a road this wide folds over itself there. Anything
  // tighter than `least` metres is let out until it is not.
  HW.ease = function (pts, least, step) {
    const n0 = pts.length, at = (a, i) => a[((i % a.length) + a.length) % a.length];
    let P = pts.map(p => p.slice());
    for (let pass = 0; pass < 400; pass++) {
      const hot = new Uint8Array(P.length); let any = false;
      for (let i = 0; i < P.length; i++) {
        const a = at(P, i - 3), b = P[i], c = at(P, i + 3), l = (Math.hypot(b[0] - a[0], b[1] - a[1]) + Math.hypot(c[0] - b[0], c[1] - b[1])) / 2;
        const t = Math.atan2(c[0] - b[0], c[1] - b[1]) - Math.atan2(b[0] - a[0], b[1] - a[1]), w = Math.abs(Math.atan2(Math.sin(t), Math.cos(t)));
        if (w > 1e-4 && l / w < least) { any = true; for (let k = -10; k <= 10; k++) hot[((i + k) % P.length + P.length) % P.length] = 1; }
      }
      if (!any) break;
      for (let r = 0; r < 4; r++) P = P.map((p, i) => hot[i] ? [(at(P, i - 1)[0] + p[0] * 2 + at(P, i + 1)[0]) / 4, (at(P, i - 1)[1] + p[1] * 2 + at(P, i + 1)[1]) / 4] : p);
      if (pass % 10 === 9) P = even(P, step, true);
    }
    return even(P, step, true, n0);
  };
  function even(P, step, loop) {
    const n = P.length, cum = [0], m = loop ? n : n - 1;
    for (let i = 0; i < m; i++) { const a = P[i], b = P[(i + 1) % n]; cum.push(cum[i] + Math.hypot(b[0] - a[0], b[1] - a[1])); }
    const L = cum[m], N = Math.max(2, Math.round(L / step)), out = []; let s = 0;
    for (let k = 0; k < (loop ? N : N + 1); k++) { const d = Math.min(L, k * L / N); while (s < m - 1 && cum[s + 1] < d) s++; const a = P[s % n], b = P[(s + 1) % n], f = (d - cum[s]) / Math.max(1e-6, cum[s + 1] - cum[s]); out.push([a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f]); }
    return out;
  }

  // The Airport Expressway. Three parts: from the terminals out to the coastal road, straight over it through the interchange, and on to the nearest
  // avenue of the capital. Found before a building is placed, so that nothing is built on it.
  HW.planAirport = function (w) {
    w.airRoute = null; HW.ramps = [];
    const ap = (w.airports || []).find(a => a.big), city = w.cities[0], ring = w.highway; if (!ap || !city || !ring) return;
    const hw = WIDE, L = (x, z) => fromRectLocal(x, z, ap.cx, ap.cz, ap.yaw);
    const inner = ap.roadAt || L(0, ap.sz - 170), start = ap.roadAt || L(0, ap.sz + 30), out = L(0, ap.sz + 130), CR = roadCorridors(w);
    // the search grid
    const C = 35, nx = Math.ceil(WORLD_X / C), nz = Math.ceil(WORLD_Z / C), N = nx * nz, hc = new Float32Array(N), shut = new Uint8Array(N), key = (i, j) => j * nx + i;
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) hc[key(i, j)] = w.sampleHeight(i * C + C / 2, j * C + C / 2);
    const block = (x, z, bw, d, yaw, v) => { const R = Math.hypot(bw, d) / 2; for (let j = Math.max(0, Math.floor((z - R) / C)); j <= Math.min(nz - 1, Math.floor((z + R) / C)); j++) for (let i = Math.max(0, Math.floor((x - R) / C)); i <= Math.min(nx - 1, Math.floor((x + R) / C)); i++) { const l = toRectLocal(i * C + C / 2, j * C + C / 2, x, z, yaw); if (Math.abs(l[0]) < bw / 2 && Math.abs(l[1]) < d / 2) shut[key(i, j)] = Math.max(shut[key(i, j)], v); } };
    const pad = (hw + 14) * 2, plots = [];
    w.cities.forEach(c => (c.plots || []).forEach(p => { plots.push(p.centre); block(p.centre[0], p.centre[1], p.size[0] + pad, p.size[1] + pad, p.yaw, 1); }));
    (w._roadKeepOut || []).forEach(k => { if (k.r) { plots.push([k.x, k.z]); block(k.x, k.z, k.r * 2 + pad, k.r * 2 + pad, 0, 1); } });
    (w.airports || []).forEach(A => { const z0 = -A.sz - 60, z1 = A.sz - 60, q = fromRectLocal(0, (z0 + z1) / 2, A.cx, A.cz, A.yaw); block(q[0], q[1], A.sx + 120, z1 - z0, A.yaw, 2); });      // never across an airfield
    // (a road may be crossed, over the top, but not run along)
    const beside = new Uint8Array(N); CR.grid.forEach(l => l.forEach(e => { const i = Math.floor(e[0] / C), j = Math.floor(e[1] / C); if (i >= 0 && j >= 0 && i < nx && j < nz) beside[key(i, j)] = 1; }));
    // where it crosses the coastal road: straight, dry, level, with nothing near it, and on the way
    const P = ring.pts, M = P.length, ds = ring.ds, hub = city.centre;
    const tan = (i, r) => { const a = P[(i - r + M) % M], b = P[(i + r) % M], l = Math.hypot(b[0] - a[0], b[2] - a[2]) || 1; return [(b[0] - a[0]) / l, (b[2] - a[2]) / l]; };
    const cand = [];
    for (let i = 0; i < M; i += 2) {
      const q = P[i], d0 = Math.hypot(q[0] - out[0], q[2] - out[1]); if (d0 > 5200) continue;
      let t = tan(i, 24), n = [-t[1], t[0]]; if ((out[0] - q[0]) * n[0] + (out[1] - q[2]) * n[1] < 0) n = [-n[0], -n[1]];
      let bad = 0; for (let k = -28; k <= 28; k += 4) { if (ring.bridge[(i + k + M) % M]) bad += 300; const p = P[(i + k + M) % M], dx = p[0] - q[0], dz = p[2] - q[2]; bad += Math.abs(dx * n[0] + dz * n[1]) * 6; bad += Math.abs(p[1] - q[1]) * 25; }
      (ring.junctions || []).forEach(o => { const d = Math.min(Math.abs(o.i - i), M - Math.abs(o.i - i)) * ds; if (d < 460) bad += d < 340 ? 4000 : 1200; });
      for (const p of plots) if (Math.abs(p[0] - q[0]) < 340 && Math.abs(p[1] - q[2]) < 340) { bad += 2500; break; }
      for (const a of [-250, -125, 0, 125, 250]) for (const b of [-330, -200, 200, 330]) { const h = w.sampleHeight(q[0] + t[0] * a + n[0] * b, q[2] + t[1] * a + n[1] * b); if (h < 1) bad += b > 0 ? 60 : 250; else bad += Math.abs(h - q[1]) * 10; }
      (w.airports || []).forEach(A => { for (const b of [-330, 0, 330]) { const l = toRectLocal(q[0] + n[0] * b, q[2] + n[1] * b, A.cx, A.cz, A.yaw); if (Math.abs(l[0]) < A.sx / 2 + 120 && l[1] > -200 && l[1] < A.sz + 60) bad += 9000; } });
      const sc = d0 * 1.3 + Math.hypot(q[0] - hub[0], q[2] - hub[1]) * 0.8 + bad; cand.push([sc, i, bad]);
    }
    if (!cand.length) { console.warn("[Konto] no place for the airport interchange"); return; }
    for (let i = 0; i < M; i++) { const a = Math.floor(P[i][0] / C), b = Math.floor(P[i][2] / C); for (let g = -1; g <= 1; g++) for (let h = -1; h <= 1; h++) { const ii = a + g, jj = b + h; if (ii > 0 && jj > 0 && ii < nx && jj < nz) shut[key(ii, jj)] = 2; } }
    const cellOf = p => key(cl(Math.floor(p[0] / C), 1, nx - 2), cl(Math.floor(p[1] / C), 1, nz - 2));
    function route(a, goals) {
      const gs = new Float32Array(N).fill(1e9), from = new Int32Array(N).fill(-1), hp = [];
      const push = it => { hp.push(it); let i = hp.length - 1; while (i > 0) { const q = (i - 1) >> 1; if (hp[q][0] <= hp[i][0]) break; const t = hp[q]; hp[q] = hp[i]; hp[i] = t; i = q; } };
      const pop = () => { const top = hp[0], last = hp.pop(); if (hp.length) { hp[0] = last; let i = 0; for (;;) { const l = i * 2 + 1, r = l + 1; let m = i; if (l < hp.length && hp[l][0] < hp[m][0]) m = l; if (r < hp.length && hp[r][0] < hp[m][0]) m = r; if (m === i) break; const t = hp[m]; hp[m] = hp[i]; hp[i] = t; i = m; } } return top; };
      const s0 = cellOf(a); gs[s0] = 0; push([0, s0]); let end = -1;
      while (hp.length) {
        const [g1, k0] = pop(); if (goals.has(k0)) { end = k0; break; } if (g1 > gs[k0]) continue; const ci = k0 % nx, cj = (k0 / nx) | 0;
        for (let di = -1; di <= 1; di++) for (let dj = -1; dj <= 1; dj++) {
          if (!di && !dj) continue; const ni = ci + di, nj = cj + dj; if (ni < 1 || nj < 1 || ni >= nx - 1 || nj >= nz - 1) continue;
          const k = key(ni, nj); if (shut[k] === 2 && !goals.has(k) && shut[k0] !== 2) continue;
          const d = Math.hypot(di, dj) * C, h1 = hc[k], slope = Math.abs(h1 - hc[k0]) / d;
          const g = Math.fround(gs[k0] + d * (1 + slope * 55 + (h1 < 0.6 ? 2.5 : 0) + (h1 > 90 ? 6 : 0) + (shut[k] ? 120 : 0) + (beside[k] ? 5 : 0)));       // (as it is stored: compared unrounded, one cell could be taken up for ever)
          if (g < gs[k]) { gs[k] = g; from[k] = k0; push([g, k]); }
        }
      }
      if (end < 0) return null; const r = []; for (let c = end; c >= 0; c = from[c]) r.push([(c % nx) * C + C / 2, ((c / nx) | 0) * C + C / 2]); return { pts: r.reverse(), end: end, cost: gs[end] };
    }
    const goals = new Map(); city.roads.forEach(r => { if (r.elevated || r.link || r.halfWidth < 9 || !r.pts) return; r.pts.forEach((p, i) => { const k = cellOf([p[0], p[2]]); if (!goals.has(k)) goals.set(k, { road: r, i: i }); }); });
    // the best few places are each tried with the roads that would lead to them: the best place on the coast is no use if the airfield is in the way
    const arm = 350, shut0 = shut.slice(), picks = [];
    cand.sort((a, b) => a[0] - b[0]); for (const q of cand) { if (picks.length >= 10) break; if (picks.every(o => Math.min(Math.abs(o[1] - q[1]), M - Math.abs(o[1] - q[1])) > 26)) picks.push(q); }
    const frame = i => {
      const c = P[i], u = tan(i, 24); let n = [-u[1], u[0]]; if ((out[0] - c[0]) * n[0] + (out[1] - c[2]) * n[1] < 0) n = [-n[0], -n[1]];
      return { J: i, c0: c, u0: u, n0: n, A1: [c[0] + n[0] * arm, c[2] + n[1] * arm], A2: [c[0] - n[0] * arm, c[2] - n[1] * arm] };
    };
    // (nothing but the crossing itself near the interchange)
    const fence = f => { shut.set(shut0); for (let b = -arm + 40; b <= arm - 40; b += 30) block(f.c0[0] + f.n0[0] * b, f.c0[2] + f.n0[1] * b, 620, 60, 0, 2); };
    let F0 = null, r1 = null, r2 = null, bs = 1e30;
    for (const q of picks) {
      const f = frame(q[1]); fence(f); if (shut0[cellOf(f.A1)] || shut0[cellOf(f.A2)]) continue;
      const a = route(out, new Set([cellOf(f.A1)])), b = a && route(f.A2, goals); if (!b) continue;
      const sc = a.cost * 1.7 + b.cost + q[2]; if (sc < bs) { bs = sc; F0 = f; r1 = a; r2 = b; }
    }
    if (!F0) { console.warn("[Konto] no route for the airport expressway"); return; }
    fence(F0); const J = F0.J, c0 = F0.c0, u0 = F0.u0, n0 = F0.n0, A1 = F0.A1, A2 = F0.A2;
    const gl = goals.get(r2.end), gp = gl.road.pts[gl.i], goal = [gp[0], gp[2]];
    // each half: the grid's zig-zag taken out as far as what stands beside it allows, ends held
    const blocked = (x, z) => { const k = cellOf([x, z]); return shut[k] > 0; };
    const soften = (Q, h0, h1) => {
      let p = even(Q, 24, false); const n = p.length, keep = i => i < h0 || i >= n - h1;
      for (let it = 0; it < 90; it++) p = p.map((q, i) => { if (keep(i) || i < 1 || i > n - 2) return q; const a = p[i - 1], b = p[i + 1], v = [(a[0] + q[0] * 2 + b[0]) / 4, (a[1] + q[1] * 2 + b[1]) / 4]; return blocked(v[0], v[1]) && !blocked(q[0], q[1]) ? q : v; });
      return p;
    };
    const len = a => a.reduce((s, q, i) => i ? s + Math.hypot(q[0] - a[i - 1][0], q[1] - a[i - 1][1]) : 0, 0);
    // Out of the interchange: straight on, then round on a bend of two hundred metres until it points at some later place on the route, and from there
    // along the route. The place is the one that gives the least to pay: metres, anything in the way, and a corner where it joins the route.
    const leave = (d0, Q) => {
      const p0 = [c0[0] + d0[0] * 315, c0[2] + d0[1] * 315]; let best = null;
      const far = Q.map(q => Math.hypot(q[0] - p0[0], q[1] - p0[1]));
      for (let k = 0; k < Q.length - 2 && (k < 140); k++) {
        if (far[k] < 150) continue; const T = Q[k]; let p = p0.slice(), h = Math.atan2(d0[0], d0[1]), turned = 0; const P0 = [[c0[0] + d0[0] * 300, c0[2] + d0[1] * 300], p0.slice()];
        let sgn = 0, ok = false; for (let i = 0; i < 130; i++) {
          const w0 = Math.atan2(T[0] - p[0], T[1] - p[1]), e = Math.atan2(Math.sin(w0 - h), Math.cos(w0 - h)), t = 12 / 200; if (!sgn) sgn = Math.sign(e) || 1; if (Math.abs(e) <= t || Math.sign(e) !== sgn) { ok = Math.abs(e) <= t * 2; break; }
          h += sgn * t; turned += t; p = [p[0] + Math.sin(h) * 12, p[1] + Math.cos(h) * 12]; P0.push(p.slice()); if (turned > 4.4) break;
        }
        if (!ok) continue; const L0 = Math.hypot(T[0] - p[0], T[1] - p[1]); for (let d = 12; d < L0 - 6; d += 12) P0.push([p[0] + (T[0] - p[0]) * d / L0, p[1] + (T[1] - p[1]) * d / L0]);
        let cost = P0.length * 12; P0.forEach((q, i) => { if (i < 6) return; const c = cellOf(q), h0 = hc[c]; if (shut[c]) cost += 400; if (beside[c]) cost += 30; cost += Math.abs(h0 - hc[cellOf(P0[i - 1])]) * 20 + (h0 < 0.6 ? 20 : 0); });
        const N1 = Q[Math.min(Q.length - 1, k + 3)], kn = Math.atan2(N1[0] - T[0], N1[1] - T[1]) - Math.atan2(T[0] - p[0], T[1] - p[1]); cost += Math.abs(Math.atan2(Math.sin(kn), Math.cos(kn))) * 420;
        for (let i = k; i < Q.length - 1; i++) cost += Math.hypot(Q[i + 1][0] - Q[i][0], Q[i + 1][1] - Q[i][1]) * 1.4;
        if (!best || cost < best[0]) best = [cost, P0.concat(Q.slice(k))];
      }
      return best ? best[1] : [[c0[0] + d0[0] * 300, c0[2] + d0[1] * 300]].concat(Q);
    };
    const S1 = leave(n0, soften([start, out].concat(r1.pts.slice(1)), Math.ceil(70 / 24), 1).reverse()).reverse(), S2 = leave([-n0[0], -n0[1]], soften(r2.pts.slice(0, -1).concat([goal]), 1, 1));
    const head = ap.roadAt ? [] : [inner];
    let res = even(head.concat(S1, S2), 12, false);
    for (let it = 0; it < 10; it++) res = res.map((q, i) => i < 1 || i > res.length - 2 ? q : [(res[i - 1][0] + q[0] * 2 + res[i + 1][0]) / 4, (res[i - 1][1] + q[1] * 2 + res[i + 1][1]) / 4]);

    // no bend tighter than a hundred and fifty metres, the straight through the interchange and the two ends held as they are
    for (let pass = 0; pass < 500; pass++) {
      const N = res.length, hold = res.map((q, i) => i < 5 || i > N - 3 || Math.hypot(q[0] - c0[0], q[1] - c0[2]) < 318), hot = new Uint8Array(N); let any = false;
      for (let i = 3; i < N - 3; i++) {
        const a = res[i - 3], b = res[i], c = res[i + 3], l = (Math.hypot(b[0] - a[0], b[1] - a[1]) + Math.hypot(c[0] - b[0], c[1] - b[1])) / 2, t = Math.atan2(c[0] - b[0], c[1] - b[1]) - Math.atan2(b[0] - a[0], b[1] - a[1]), w1 = Math.abs(Math.atan2(Math.sin(t), Math.cos(t)));
        if (w1 > 1e-4 && l / w1 < 150) { any = true; for (let k = -12; k <= 12; k++) if (i + k > 0 && i + k < N - 1 && !hold[i + k]) hot[i + k] = 1; }
      }
      if (!any) break;
      for (let g = 0; g < 4; g++) res = res.map((p, i) => hot[i] ? [(res[i - 1][0] + p[0] * 2 + res[i + 1][0]) / 4, (res[i - 1][1] + p[1] * 2 + res[i + 1][1]) / 4] : p);
    }
    res = even(res, 12, false);

    // ---- its heights: clear of the ground, seven metres over every road and track it crosses, never steeper than one in twenty-two
    const n = res.length, G = 0.045, F = new Float32Array(n), along = [0]; for (let i = 1; i < n; i++) along.push(along[i - 1] + Math.hypot(res[i][0] - res[i - 1][0], res[i][1] - res[i - 1][1]));
    const town = (x, z) => w.cities.some(c => c.bounds && c.footprint && x > c.bounds.x0 && x < c.bounds.x1 && z > c.bounds.z0 && z < c.bounds.z1 && c.footprint(x, z) > 0.06);
    const site = (x, z) => { const l = toRectLocal(x, z, ap.cx, ap.cz, ap.yaw); return Math.abs(l[0]) < ap.sx / 2 && l[1] > -90 && l[1] < ap.sz - 60; };
    const deckOf = (e, x, z) => e[4] === ring ? ring.yAt(e[0], e[1]) || w.sampleHeight(x, z) : e[3] !== null ? e[3] : w.sampleHeight(x, z) + 0.7;
    const other = (x, z, r, not) => { let hit = null; const gx = Math.floor(x / CR.cell), gz = Math.floor(z / CR.cell); for (let j = gz - 1; j <= gz + 1; j++) for (let k = gx - 1; k <= gx + 1; k++) for (const e of CR.grid.get(k + "," + j) || []) if (e[4] !== not && Math.hypot(e[0] - x, e[1] - z) < e[2] + r) { const y = deckOf(e, x, z); if (hit === null || y > hit) hit = y; } return hit; };
    const joinRoad = gl.road, high = []; let over = 0;
    for (let i = 0; i < n; i++) {
      const [x, z] = res[i], a = res[Math.max(0, i - 1)], b = res[Math.min(n - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, px = -(b[1] - a[1]) / l, pz = (b[0] - a[0]) / l;
      if (site(x, z)) { F[i] = ap.y + 0.12; high.push(0); continue; }
      let top = -1e9, mid = w.sampleHeight(x, z); for (let o = -hw - 1; o <= hw + 1.1; o += (hw + 1) / 2) top = Math.max(top, w.sampleHeight(x + px * o, z + pz * o));
      const tn = town(x, z); F[i] = Math.max(mid + 0.15, tn ? top + 0.85 : top - 3, mid < 0.8 ? Math.min(6.5, ap.y + 0.1 + Math.max(0, along[i] - 200) * 0.03) : 0);
      if (along[n - 1] - along[i] > 90) { const y = other(x, z, hw + 3, joinRoad); if (y !== null) { F[i] = Math.max(F[i], y + 7.4); over++; } }
      high.push(0);
    }
    F[n - 1] = w.sampleHeight(res[n - 1][0], res[n - 1][1]) + 0.75;
    let y = Array.from(F); for (let i = 1; i < n; i++) y[i] = Math.max(y[i], y[i - 1] - G * (along[i] - along[i - 1])); for (let i = n - 2; i >= 0; i--) y[i] = Math.max(y[i], y[i + 1] - G * (along[i + 1] - along[i]));
    for (let it = 0; it < 6; it++) { const t = y.slice(); for (let i = 1; i < n - 1; i++) { let s = 0, c = 0; for (let k = -3; k <= 3; k++) { const j = i + k; if (j < 0 || j >= n) continue; s += t[j]; c++; } y[i] = Math.max(s / c, F[i]); } }
    // (the smoothing was held up by whatever the road has to clear, and left a kick there: filled in from both sides)
    for (let i = n - 2; i > 0; i--) y[i] = Math.max(y[i], y[i + 1] - G * (along[i + 1] - along[i])); for (let i = 1; i < n - 1; i++) y[i] = Math.max(y[i], y[i - 1] - G * (along[i] - along[i - 1]));
    { const up = y[n - 2] - (y[n - 1] + G * (along[n - 1] - along[n - 2])); if (up > 0) for (let i = 1; i < n - 1; i++) { const d = along[n - 1] - along[i]; if (d < 700) y[i] = Math.max(Math.min(y[i], F[i] + 0.6), y[i] - up * (1 - d / 700)); } }
    for (let i = n - 2; i > 0 && along[n - 1] - along[i] < 80; i--) y[i] = Math.min(y[i], y[n - 1] + G * (along[n - 1] - along[i]));      // (and it comes down level with the avenue, not onto it)
    const atB = b => { let q = 0, bd = 1e9; const x = c0[0] + n0[0] * b, z = c0[2] + n0[1] * b; for (let i = 0; i < n; i++) { const d = Math.hypot(res[i][0] - x, res[i][1] - z); if (d < bd) { bd = d; q = i; } } return q; };
    let I = atB(0);

    // ---- the interchange, in its own frame: a metres along the coastal road, b towards the airport
    const ringAt = a => { const f = J + a / ds, i = Math.floor(f), t = f - i, p = P[((i % M) + M) % M], q = P[(((i + 1) % M) + M) % M], g = tan(((i % M) + M) % M, 2); return { x: p[0] + (q[0] - p[0]) * t, z: p[2] + (q[2] - p[2]) * t, y: p[1] + (q[1] - p[1]) * t, t: g }; };
    const side = u0[1] * n0[0] - u0[0] * n0[1] > 0 ? 1 : -1;                       // is the airport to the left of the coastal road's first direction?
    // (the same for the airport road: b metres along it from the crossing, and which way a runs there)
    const airAt = b => { const S = along[I] - b, i = (() => { let q = 0; while (q < n - 2 && along[q + 1] < S) q++; return q; })(), t = cl((S - along[i]) / (along[i + 1] - along[i]), 0, 1), p = res[i], q = res[i + 1], e = res[Math.max(0, i - 2)], f = res[Math.min(n - 1, i + 3)], l = Math.hypot(f[0] - e[0], f[1] - e[1]) || 1, d = [(f[0] - e[0]) / l, (f[1] - e[1]) / l]; let rt = [-d[1], d[0]]; if (rt[0] * u0[0] + rt[1] * u0[1] < 0) rt = [-rt[0], -rt[1]]; return { x: p[0] + (q[0] - p[0]) * t, z: p[1] + (q[1] - p[1]) * t, r: rt }; };
    const put = (a, b) => {
      const g = ringAt(a), s = ss(36, 150, Math.abs(b)), nn = [-g.t[1], g.t[0]], sg = nn[0] * n0[0] + nn[1] * n0[1] < 0 ? -1 : 1;
      const x0 = g.x + nn[0] * sg * b, z0 = g.z + nn[1] * sg * b, A = airAt(b), x1 = A.x + A.r[0] * a, z1 = A.z + A.r[1] * a; return [x0 + (x1 - x0) * s, z0 + (z1 - z0) * s];
    };
    const o = hw + RAMP - 1.2, R = 48, m = o + R + (R + RAMP * 2 + 5) / Math.SQRT2, leftOf = h => [-side * h[1], side * h[0]], oi = hw - RAMP - 0.3, TP = 64;      // (oi: where a slip road begins and ends, under the outer lane, drawing out over TP metres)
    const S3 = t => t * t * (3 - 2 * t);
    const mk = (pl, name, kind, from, to) => {
      const pts = even(pl, 6, false), cum = [0]; for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
      // (over the road it leaves or joins it lies on that road's own surface, wherever the two really touch)
      const last = pts.length - 1, xy = pts.map(q => put(q[0], q[1])), host = (on, q) => {
        const Q = on === "ring" ? P : res, n = Q.length, m = on === "ring" ? n : n - 1; let best = null;
        for (let i = 0; i < m; i++) { const a = Q[i], b = Q[(i + 1) % n], az = on === "ring" ? a[2] : a[1], bz = on === "ring" ? b[2] : b[1]; if (Math.abs(a[0] - q[0]) > 60 || Math.abs(az - q[1]) > 60) continue;
          const dx = b[0] - a[0], dz = bz - az, t = cl(((q[0] - a[0]) * dx + (q[1] - az) * dz) / (dx * dx + dz * dz), 0, 1), d = Math.hypot(a[0] + dx * t - q[0], az + dz * t - q[1]); if (!best || d < best[0]) { const ya = on === "ring" ? a[1] : y[i], yb = on === "ring" ? b[1] : y[i + 1]; best = [d, ya + (yb - ya) * t]; } }
        return best;
      };
      const touch = hw + RAMP + 0.4, A0 = xy.map(q => host(from.on, q)), B0 = xy.map(q => host(to.on, q)); let i0 = 0, i1 = last;
      while (i0 < last - 2 && A0[i0] && A0[i0][0] < touch) i0++; while (i1 > i0 + 1 && B0[i1] && B0[i1][0] < touch) i1--;
      const y0 = A0[Math.max(0, i0 - 1)][1], y1 = B0[Math.min(last, i1 + 1)][1];
      const P3 = pts.map((q, i) => { const h = i < i0 ? A0[i][1] : i > i1 ? B0[i][1] : y0 + (y1 - y0) * ss(cum[i0], cum[i1], cum[i]); return [xy[i][0], h - 0.03, xy[i][1]]; });
      // (the heights are read off a road in twelve-metre steps; the steps are taken out)
      for (let it = 0; it < 3; it++) for (let i = 1; i < last; i++) P3[i][1] = (P3[i - 1][1] + P3[i][1] * 2 + P3[i + 1][1]) / 4;
      HW.ramps.push({ pts: P3, halfWidth: RAMP, loop: false, elevated: false, cls: "ramp", oneway: true, name: name, kind: kind, from: from, to: to });
    };
    [[1, 0], [-1, 0], [0, 1], [0, -1]].forEach(h => {
      const l = leftOf(h), on = h[0] ? "ring" : "air", to = on === "ring" ? "air" : "ring", V = (p, q) => [l[0] * p + h[0] * q, l[1] * p + h[1] * q], out1 = V(o, -290), far = 2 * m - o, rf = 110, tl = rf * Math.tan(Math.PI / 8);
      // to the left: off, round forty-five degrees, along, round again
      const a = V(o, -far), b = V(far, -o), end = V(290, -o), pl = [0, 0.2, 0.4, 0.6, 0.8].map(t => V(oi + (o - oi) * S3(t), -290 - TP * (1 - t))).concat([out1]), fil = (c, d0, d1) => { const p0 = [c[0] - d0[0] * tl, c[1] - d0[1] * tl], p2 = [c[0] + d1[0] * tl, c[1] + d1[1] * tl]; for (let k = 0; k <= 10; k++) { const t = k / 10, u = 1 - t; pl.push([p0[0] * u * u + 2 * c[0] * u * t + p2[0] * t * t, p0[1] * u * u + 2 * c[1] * u * t + p2[1] * t * t]); } };
      const dg = [(b[0] - a[0]), (b[1] - a[1])], dl = Math.hypot(dg[0], dg[1]); dg[0] /= dl; dg[1] /= dl; fil(a, h, dg); fil(b, dg, l); pl.push(end); [0.2, 0.4, 0.6, 0.8, 1].forEach(t => pl.push(V(290 + TP * t, -(o + (oi - o) * S3(t)))));
      mk(pl, "Airport Junction slip road", "left", { on: on, h: h }, { on: to, h: l });
      // to the right: over (or under), then round three quarters of a circle to the left
      const TL = 40, cx = o + R, lp = [0, 0.25, 0.5, 0.75].map(t => V(oi + (o - oi) * S3(t), cx - 30 - TL * (1 - t))).concat([V(o, cx - 30)]); for (let k = 0; k <= 36; k++) { const t = k / 36 * Math.PI * 1.5; lp.push(V(cx - R * Math.cos(t), cx + R * Math.sin(t))); } lp.push(V(cx - 30, o)); [0.25, 0.5, 0.75, 1].forEach(t => lp.push(V(cx - 30 - TL * t, o + (oi - o) * S3(t))));
      mk(lp, "Airport Junction loop", "loop", { on: on, h: h }, { on: to, h: [-l[0], -l[1]] });
    });
    w.airRoute = { ap: ap, pts: res, hw: hw, y: y, along: along, cross: I, ramps: HW.ramps, join: gl, jct: J, n0: n0, u0: u0, side: side };
    ring.jct = J;

    // ---- the ground under it: cut where it stands above the road, banked up where the road is only a little over it
    const H = w.height, GX = GRID_X, GZ = GRID_Z, cap = new Map(), fill = new Map();
    const lay = (pts, yy, half) => pts.forEach((p, s) => {
      const E = half + 70, px = p[0], pz = p[p.length - 1], py = yy ? yy[s] : p[1];
      for (let gz = Math.max(0, Math.floor((pz - E) / CELL)); gz <= Math.min(GZ - 1, Math.ceil((pz + E) / CELL)); gz++) for (let gx = Math.max(0, Math.floor((px - E) / CELL)); gx <= Math.min(GX - 1, Math.ceil((px + E) / CELL)); gx++) {
        const d = Math.hypot(gx * CELL - px, gz * CELL - pz), i = gz * GX + gx; if (d > E) continue; const c = py - 0.5 + Math.max(0, d - half - 20) * 0.6; if (!(cap.get(i) <= c)) cap.set(i, c);
        const f = py - 0.5 - Math.max(0, d - half - 16) * 0.5; if (py - 0.5 - H[i] < 3.6 && !(fill.get(i) >= f)) fill.set(i, f);
      }
    });
    lay(res, y, hw); HW.ramps.forEach(r => lay(r.pts, null, RAMP));
    cap.forEach((c, i) => {
      const x = (i % GX) * CELL, z = Math.floor(i / GX) * CELL; if (H[i] < 0.7 || town(x, z) || site(x, z)) return; const nr = other(x, z, CELL, null);
      const f = fill.get(i); if (nr === null && f !== undefined && f > H[i]) H[i] = f;
      if (H[i] > c) { const rd = ring.yAt(x, z); if (rd === null && nr !== null && nr < c + 1) return; H[i] = c; }
    });
    // the ground is a grid of nineteen metres, and between two of its points it can stand higher than either road or bank allow for. Wherever it
    // comes up through one of these roads, or through the last of a road that leads to one, the points round it go down
    const low = (x, z, top) => { const h = w.sampleHeight(x, z); if (h <= top) return 0; const gx = Math.floor(x / CELL), gz = Math.floor(z / CELL), d = h - top + 0.04; for (let a = 0; a < 2; a++) for (let b = 0; b < 2; b++) { const i = (gz + b) * GX + gx + a; if (i >= 0 && i < H.length) H[i] -= d; } return 1; };
    const trim = (Q, half, loop, z0) => { let c = 0; const m = loop ? Q.length : Q.length - 1; for (let i = z0 || 0; i < m; i++) { const a = Q[i], b = Q[(i + 1) % Q.length], l = Math.hypot(b[0] - a[0], b[2] - a[2]) || 1, k = Math.max(1, Math.ceil(l / 6)), rx = -(b[2] - a[2]) / l, rz = (b[0] - a[0]) / l; for (let q = 0; q <= k; q++) { const t = q / k, x = a[0] + (b[0] - a[0]) * t, z = a[2] + (b[2] - a[2]) * t, yy = a[1] + (b[1] - a[1]) * t - 0.1; for (const e of [-1.05, -0.5, 0, 0.5, 1.05]) c += low(x + rx * half * e, z + rz * half * e, yy); } } return c; };
    for (let pass = 0; pass < 6; pass++) {
      let c = trim(ring.pts, ring.hw, true) + trim(res.map((q, i) => [q[0], y[i], q[1]]), hw, false); HW.ramps.forEach(r => { c += trim(r.pts, RAMP, false); });
      (w.links || []).forEach(k => { if (!(k.hwyAt >= 0)) return; const Q = k.road.pts, e = Q[Q.length - 1]; let i = Q.length - 1; while (i > 0 && Math.hypot(Q[i][0] - e[0], Q[i][2] - e[2]) < 70) i--; c += trim(Q, k.road.halfWidth, false, i); });
      if (!c) break;
    }
    console.log("[Konto] airport expressway: " + (along[n - 1] / 1000).toFixed(1) + " km, over the coastal road at " + Math.round(c0[0]) + "," + Math.round(c0[2]) + ", into " + gl.road.name + "; " + HW.ramps.length + " slip roads, " + over + " samples over other roads");
  };

  // ---- building ---------------------------------------------------------------------------------------------------------------------------------------------
  // A bag of quads, with colours when they are wanted.
  const bag = () => ({ p: [], n: [], uv: [], a: [], c: [] });
  function quad(B, a, b, c, d, col) {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = d[0] - a[0], vy = d[1] - a[1], vz = d[2] - a[2]; let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
    for (const q of [a, b, c, a, c, d]) { B.p.push(q[0], q[1], q[2]); B.n.push(nx, ny, nz); if (col) B.c.push(col[0], col[1], col[2]); }
  }
  // a box standing on (x, y, z), turned to yaw, with its middle moved by (ox, oy, oz) in its own frame
  function box(B, at, yaw, o, s, col, front) {
    const c = Math.cos(yaw), n = Math.sin(yaw), T = (x, y, z) => { const X = o[0] + x * s[0] / 2, Z = o[2] + z * s[2] / 2; return [at[0] + X * c + Z * n, at[1] + o[1] + y * s[1] / 2, at[2] - X * n + Z * c]; };
    const f = (a, b, d, e, k) => quad(B, T(...a), T(...b), T(...d), T(...e), k || col);
    f([-1, -1, 1], [1, -1, 1], [1, 1, 1], [-1, 1, 1], front); f([1, -1, -1], [-1, -1, -1], [-1, 1, -1], [1, 1, -1]); f([1, -1, 1], [1, -1, -1], [1, 1, -1], [1, 1, 1]); f([-1, -1, -1], [-1, -1, 1], [-1, 1, 1], [-1, 1, -1]); f([-1, 1, 1], [1, 1, 1], [1, 1, -1], [-1, 1, -1]); f([-1, -1, -1], [1, -1, -1], [1, -1, 1], [-1, -1, 1]);
  }
  // a sign's board: a box with round corners (art/signshape.js), the same colour all round but for its face
  const corner = (w, h) => Math.min(SignShape.radius(w, h), 0.34);
  function plate(B, at, yaw, o, s, r, col, front, seg) {
    const c = Math.cos(yaw), n = Math.sin(yaw), P = SignShape.points(s[0], s[1], r, seg), T = (q, z) => { const X = o[0] + q[0], Z = o[2] + z * s[2] / 2; return [at[0] + X * c + Z * n, at[1] + o[1] + q[1], at[2] - X * n + Z * c]; }, N = P.length;
    const tri = (a, b, d, k) => { const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [d[0] - a[0], d[1] - a[1], d[2] - a[2]], m = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], l = Math.hypot(...m) || 1; for (const q of [a, b, d]) { B.p.push(q[0], q[1], q[2]); B.n.push(m[0] / l, m[1] / l, m[2] / l); B.c.push(k[0], k[1], k[2]); } };
    for (let i = 1; i < N - 1; i++) { tri(T(P[0], 1), T(P[i], 1), T(P[i + 1], 1), front || col); tri(T(P[0], -1), T(P[i + 1], -1), T(P[i], -1), col); }
    for (let i = 0; i < N; i++) { const q = P[(i + 1) % N]; quad(B, T(P[i], 1), T(P[i], -1), T(q, -1), T(q, 1), col); }
  }
  function tube(B, at, yaw, a, b, r, col, sides) {                 // a round bar from a to b, in the frame of `at`
    const c = Math.cos(yaw), n = Math.sin(yaw), W = p => [at[0] + p[0] * c + p[2] * n, at[1] + p[1], at[2] - p[0] * n + p[2] * c], d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = Math.hypot(...d) || 1; d[0] /= l; d[1] /= l; d[2] /= l;
    const e = Math.abs(d[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0], u = [d[1] * e[2] - d[2] * e[1], d[2] * e[0] - d[0] * e[2], d[0] * e[1] - d[1] * e[0]], ul = Math.hypot(...u); u[0] /= ul; u[1] /= ul; u[2] /= ul;
    const v = [d[1] * u[2] - d[2] * u[1], d[2] * u[0] - d[0] * u[2], d[0] * u[1] - d[1] * u[0]], S = sides || 10, ring = (p, k) => { const t = k / S * TAU, x = Math.cos(t) * r, y = Math.sin(t) * r; return W([p[0] + u[0] * x + v[0] * y, p[1] + u[1] * x + v[1] * y, p[2] + u[2] * x + v[2] * y]); };
    for (let k = 0; k < S; k++) quad(B, ring(a, k), ring(a, k + 1), ring(b, k + 1), ring(b, k), col);
  }
  function mesh(B, mat, far, shadow) {
    if (!B.p.length) return null; const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(B.p, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(B.n, 3));
    if (B.uv.length) g.setAttribute("uv", new THREE.Float32BufferAttribute(B.uv, 2)); if (B.a.length) g.setAttribute("aRoad", new THREE.Float32BufferAttribute(B.a, 2)); if (B.c.length) g.setAttribute("color", new THREE.Float32BufferAttribute(B.c, 3));
    const o = new THREE.Mesh(g, mat); o.receiveShadow = true; o.castShadow = !!shadow; HW.group.add(o); g.computeBoundingBox(); const b = g.boundingBox; streamAdd(o, { x0: b.min.x, x1: b.max.x, z0: b.min.z, z1: b.max.z, y0: b.min.y, y1: b.max.y }, far); return o;
  }

  // One carriageway as the builder, the barriers and the signs see it.
  function line(key, pts, hw, o) {
    const n = pts.length, L = Object.assign({ key: key, pts: pts, hw: hw, n: n, loop: false }, o || {}), cum = [0], m = L.loop ? n : n - 1;
    for (let i = 0; i < m; i++) { const a = pts[i], b = pts[(i + 1) % n]; cum.push(cum[i] + Math.hypot(b[0] - a[0], b[2] - a[2])); }
    L.cum = cum; L.len = cum[m]; L.segs = m;
    L.tan = i => { const a = pts[L.loop ? (i - 1 + n) % n : Math.max(0, i - 1)], b = pts[L.loop ? (i + 1) % n : Math.min(n - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[2] - a[2]) || 1; return [(b[0] - a[0]) / l, (b[2] - a[2]) / l]; };
    L.at = s => { if (L.loop) s = ((s % L.len) + L.len) % L.len; else s = cl(s, 0, L.len); let lo = 0, hi = m; while (lo + 1 < hi) { const q = (lo + hi) >> 1; if (cum[q] <= s) lo = q; else hi = q; } const a = pts[lo], b = pts[(lo + 1) % n], l = cum[lo + 1] - cum[lo] || 1, t = (s - cum[lo]) / l; return { i: lo, x: a[0] + (b[0] - a[0]) * t, y: a[1] + (b[1] - a[1]) * t, z: a[2] + (b[2] - a[2]) * t, t: [(b[0] - a[0]) / l, (b[2] - a[2]) / l] }; };
    HW.lines.push(L); return L;
  }
  const GC = 48; let grid = new Map();
  function fileLines() {
    grid = new Map(); HW.lines.forEach(L => { for (let i = 0; i < L.segs; i++) { const a = L.pts[i], b = L.pts[(i + 1) % L.n], r = L.hw + 2; for (let x = Math.floor((Math.min(a[0], b[0]) - r) / GC); x <= Math.floor((Math.max(a[0], b[0]) + r) / GC); x++) for (let z = Math.floor((Math.min(a[2], b[2]) - r) / GC); z <= Math.floor((Math.max(a[2], b[2]) + r) / GC); z++) { const k = x * 4096 + z; let l = grid.get(k); if (!l) grid.set(k, l = []); l.push([L, i]); } } });
  }
  // what line is under a point: [line, segment, metres to the right of its middle, height, how far along the segment]
  function under(x, z, y, not, extra) {
    let best = null; for (const [L, i] of grid.get(Math.floor(x / GC) * 4096 + Math.floor(z / GC)) || []) {
      if (L === not) continue; const a = L.pts[i], b = L.pts[(i + 1) % L.n], l = L.cum[i + 1] - L.cum[i] || 1e-6, ux = (b[0] - a[0]) / l, uz = (b[2] - a[2]) / l, t = (x - a[0]) * ux + (z - a[2]) * uz; if (t < -0.5 || t > l + 0.5) continue;
      const lat = (x - a[0]) * -uz + (z - a[2]) * ux; if (Math.abs(lat) > L.hw + (extra || 0)) continue; const h = a[1] + (b[1] - a[1]) * cl(t / l, 0, 1); if (Math.abs(h - y) > 2.4) continue;
      if (!best || Math.abs(lat) - L.hw < Math.abs(best[2]) - best[0].hw) best = [L, i, lat, h, t / l];
    } return best;
  }
  HW.under = (x, z, y) => under(x, z, y, null, 0.5);

  const PROFILE = [[0.44, 0.05], [0.44, 0.13], [0.21, 0.38], [0.13, 1.0]];        // half a concrete median barrier: out from the middle, up
  const BEAM = [[0, 0.44], [0.07, 0.52], [0, 0.60], [0.07, 0.68], [0, 0.76]];      // the two waves of a steel guard rail
  function buildLine(L, M) {
    const P = L.pts, hw = L.hw, x = HW.X(hw), n = L.n, S = L.segs, far = STREAM.road * 1.4, per = Math.max(8, Math.round(500 / (L.len / S)));
    // is the deck clear of the ground? if so it has a thickness, and stands on legs
    L.high = new Uint8Array(S + 1); for (let i = 0; i <= S; i++) { const q = P[i % n], t = L.tan(i % n); let g = -1e9, lo = 1e9; for (const o of [-hw, 0, hw]) { const h = world.sampleHeight(q[0] - t[1] * o, q[2] + t[0] * o); g = Math.max(g, h); lo = Math.min(lo, h); } L.high[i] = q[1] - lo > 1.1 ? 1 : 0; }
    L.gap = [new Uint8Array(S + 1), new Uint8Array(S + 1)]; L.mid = new Uint8Array(S + 1); L.mark = new Uint8Array(S + 1);
    for (let i = 0; i <= S; i++) { const q = P[i % n], t = L.tan(i % n); [-1, 1].forEach((sd, k) => { const o = sd * (hw + 0.2), e = under(q[0] - t[1] * o, q[2] + t[0] * o, q[1], L, 0.35); if (e) L.gap[k][i] = 1; }); }
    const J = L.key === "ring" ? world.highway.junctions || [] : [];
    J.forEach(j => { for (let k = -2; k <= 2; k++) { const i = ((j.i + k) % S + S) % S; L.mid[i] = 1; if (k >= -1 && k <= 1) L.gap[j.side > 0 ? 1 : 0][i] = 1; } });
    // the shoulder is a slip lane for a hundred and fifty metres before a way off, and after one on
    const slip = (i, k, back, on) => { const r = L.len / S; for (let q = -Math.round(back / r); q <= Math.round(on / r); q++) { const j = L.loop ? ((i + q) % S + S) % S : i + q; if (j >= 0 && j < S) L.mark[j] |= k ? 1 : 2; } };
    if (!L.oneway) { J.forEach(j => slip(j.i, j.side > 0 ? 1 : 0, 150, 150)); for (let k = 0; k < 2; k++) for (let i = 1; i <= S; i++) if (L.gap[k][i] !== L.gap[k][i - 1]) slip(i, k, 60, 60); }
    if (!L.loop) { L.gap[0][0] = L.gap[1][0] = 1; }
    for (let c0 = 0; c0 < S; c0 += per) {
      const c1 = Math.min(S, c0 + per), road = bag(), conc = bag(), rail = bag(), post = bag();
      const E = (i, o, up) => { const q = P[i % n], t = L.tan(i % n); return [q[0] - t[1] * o, q[1] + up, q[2] + t[0] * o]; };
      for (let i = c0; i < c1; i++) {
        const v0 = L.cum[i], v1 = L.cum[i + 1], mode = L.oneway ? 6 : 2 + L.mark[i], a = E(i, -hw, 0.05), b = E(i, hw, 0.05), c = E(i + 1, hw, 0.05), d = E(i + 1, -hw, 0.05);
        for (const [q, u, v] of [[a, 0, v0], [b, 2 * hw, v0], [c, 2 * hw, v1], [a, 0, v0], [c, 2 * hw, v1], [d, 0, v1]]) { road.p.push(q[0], q[1], q[2]); road.n.push(0, 1, 0); road.uv.push(u, v); road.a.push(hw, mode); }
        const strip = (B, o0, y0, o1, y1) => quad(B, E(i, o0, y0), E(i, o1, y1), E(i + 1, o1, y1), E(i + 1, o0, y0));
        if (!L.oneway && !L.mid[i]) {                            // the median
          strip(conc, -x.in + 0.75, 0.065, x.in - 0.75, 0.065);
          for (const s of [-1, 1]) for (let k = 1; k < PROFILE.length; k++) strip(conc, s * PROFILE[k - 1][0], PROFILE[k - 1][1], s * PROFILE[k][0], PROFILE[k][1]);
          strip(conc, -0.13, 1.0, 0.13, 1.0);
        }
        [-1, 1].forEach((s, k) => {
          const shut = !(L.gap[k][i] && L.gap[k][Math.min(S, i + 1)]), up = L.high[i] || L.high[i + 1];
          if (shut && up) {                                         // on a bridge: a parapet with a handrail
            strip(conc, s * (hw - 0.28), 0.05, s * (hw - 0.22), 0.82); strip(conc, s * (hw - 0.22), 0.82, s * (hw + 0.05), 0.82);
            for (const y of [1.0, 1.16]) { strip(rail, s * (hw - 0.14), y, s * (hw - 0.05), y); strip(rail, s * (hw - 0.14), y - 0.07, s * (hw - 0.14), y); }
          } else if (shut) for (let q = 1; q < BEAM.length; q++) strip(rail, s * (hw - 0.02 - BEAM[q - 1][0]), BEAM[q - 1][1], s * (hw - 0.02 - BEAM[q][0]), BEAM[q][1]);
          if (up) strip(conc, s * (hw + 0.05), shut ? 0.82 : 0.05, s * (hw + 0.05), -1.5);
          else strip(conc, s * hw, 0.05, s * (hw + 0.25), -1.0);                    // the edge of the surfacing, down into the verge
          if (shut) { const T = L.tan(i), yaw = Math.atan2(T[0], T[1]), dl = v1 - v0, m = Math.max(1, Math.round(dl / 4)); for (let q = 0; q < m; q++) { const A = E(i, s * (hw + 0.06), 0), Bq = E(i + 1, s * (hw + 0.06), 0), f = q / m, at = [A[0] + (Bq[0] - A[0]) * f, A[1] + (Bq[1] - A[1]) * f, A[2] + (Bq[2] - A[2]) * f]; if (up) box(post, at, yaw, [-0, 0.96, 0], [0.06, 0.3, 0.06]); else box(post, at, yaw, [0, 0.1, 0], [0.11, 1.36, 0.11]); } }
        });
        if (L.high[i] || L.high[i + 1]) { strip(conc, -hw, -1.5, hw, -1.5); }
      }
      mesh(road, L.oneway ? M.ramp : M.road, far); mesh(conc, M.conc, STREAM.road); mesh(rail, M.rail, 1500); mesh(post, M.post, 420);
    }
    // the legs
    const C = world._corridors, free = (px, pz, r, top) => {
      if (C) { const gx = Math.floor(px / C.cell), gz = Math.floor(pz / C.cell); for (let j = gz - 1; j <= gz + 1; j++) for (let k = gx - 1; k <= gx + 1; k++) for (const e of C.grid.get(k + "," + j) || []) { if (e[4] === world.highway || e[4] === world.airRoute || HW.ramps.indexOf(e[4]) >= 0) continue; if ((e[3] === null || e[3] < top) && Math.hypot(e[0] - px, e[1] - pz) < e[2] + r) return false; } }
      for (const q of HW.lines) { if (q === L) continue; for (const [dx, dz] of [[0, 0], [r, 0], [-r, 0], [0, r], [0, -r]]) for (const [l2, i] of grid.get(Math.floor((px + dx) / GC) * 4096 + Math.floor((pz + dz) / GC)) || []) { if (l2 !== q) continue; const a = q.pts[i], b = q.pts[(i + 1) % q.n]; if (Math.min(a[1], b[1]) < top && distToSeg(px, pz, a[0], a[2], b[0], b[2]) < q.hw + r) return false; } }
      return true;
    };
    const legs = new Map(), put = (px, pz) => { const k = Math.floor(px / STREAM_CH) + "," + Math.floor(pz / STREAM_CH); let b = legs.get(k); if (!b) legs.set(k, b = bag()); return b; };
    let next = 18;
    for (let s = 6; s < L.len - 4; s += 3) {
      if (s < next) continue; const q = L.at(s); if (!L.high[q.i]) continue; const yaw = Math.atan2(q.t[0], q.t[1]), top = q.y - 1.5, cols = L.oneway ? [0] : [-hw * 0.52, hw * 0.52], foot = cols.map(o => { const px = q.x - q.t[1] * o, pz = q.z + q.t[0] * o; return [px, pz, world.sampleHeight(px, pz)]; });
      if (top - Math.min(...foot.map(f => f[2])) < 1.2) continue; if (!foot.every(f => free(f[0], f[1], 2.2, top))) continue; next = s + 36;
      const B = put(q.x, q.z), cap = L.oneway ? 5.4 : hw * 2 - 4;
      box(B, [q.x, 0, q.z], yaw, [0, top - 0.7, 0], [cap, 1.4, 2.2]);
      foot.forEach(f => { tube(B, [f[0], 0, f[1]], 0, [0, f[2] - 3, 0], [0, top - 1.3, 0], 1.15, null, 16); if (f[2] > 0.3) solids.push({ c: [f[0], f[1]], size: [2, 2], yaw: yaw * 180 / Math.PI, y: f[2] - 1, h: top - f[2], deck: true, pier: true, hwy: true }); });
    }
    legs.forEach(b => mesh(b, M.conc, STREAM.road * 1.4, true));
    // lamps down the middle where there is no roadside to stand them on
    if (!L.oneway) for (let s = 30; s < L.len; s += 55) { const q = L.at(s); if (L.high[q.i] && !L.mid[q.i]) HW.lamps.push([q.x, q.y + 0.6, q.z, -q.t[1], q.t[0]]); }
  }

  HW.materials = function () {
    const mk = () => { const m = destAsphalt(); m.polygonOffset = false; roadMarkings(m); bubbleFog(m, "road"); return m; };
    const two = { side: THREE.DoubleSide };
    return { road: mk(), ramp: mk(), conc: surfaceDetail(pbrMat("concrete", 0xb0afa9, two), "concrete", 4, 1), rail: pbrMat("galv", 0xc9cdce, two), post: pbrMat("galv", 0xa9aeb0), steel: pbrMat("paint", 0xffffff, { vertexColors: true }) };
  };
  // The line of every expressway, known as soon as the map is: the airport's road and its ramps as surfaces to stand on, and their traffic.
  HW.lay = function (w) {
    HW.lines = []; HW.signs = []; HW.lamps = []; HW.exits = []; const A = w.airRoute;
    if (w.highway) line("ring", w.highway.pts, w.highway.hw, { loop: true });
    if (A) {
      const pts = A.pts.map((p, i) => [p[0], A.y[i], p[1]]); HW.air = line("air", pts, A.hw);
      const deck = (P, hw) => { for (let i = 1; i < P.length; i++) { const a = P[i - 1], b = P[i], l = Math.hypot(b[0] - a[0], b[2] - a[2]); if (l < 0.01) continue; w.bridges.push({ ax: a[0], az: a[2], ux: (b[0] - a[0]) / l, uz: (b[2] - a[2]) / l, len: l + 0.05, hw: hw, ya: a[1] + 0.05, yb: b[1] + 0.05, x0: Math.min(a[0], b[0]) - hw, x1: Math.max(a[0], b[0]) + hw, z0: Math.min(a[2], b[2]) - hw, z1: Math.max(a[2], b[2]) + hw, elevated: nearRing(w, a) || (g => g > 0.6 && a[1] - g > 3.2)(w.sampleHeight(a[0], a[2])) }); } };
      deck(pts, A.hw); A.ramps.forEach((r, k) => { r.line = line("ramp" + k, r.pts, RAMP, { oneway: true, ramp: r }); deck(r.pts, RAMP); });
      const c = w.cities[0]; c.roads.push({ pts: pts, halfWidth: A.hw, elevated: false, loop: false, cls: "expressway", airport: true, name: "Airport Expressway" }); A.ramps.forEach(r => c.roads.push(r));
      const up = P => P.map(p => [p[0], p[1] + 0.07, p[2]]);
      LIVING.addRoad(up(pts), 24, HW.X(A.hw).centres, "airport"); A.ramps.forEach((r, k) => LIVING.addRoad(up(r.pts), r.kind === "loop" ? 10 : 14, [0], "ramp" + k, true));
      A.ap.highway = { n: pts.length, len: A.along[pts.length - 1], hw: A.hw, pts: A.pts, deck: A.y };
    }
    fileLines();
  };
  // (asked without a height, the world answers with the road on the ground, so the decks that pass over it say they are up in the air)
  function nearRing(w, p) { const y = w.highway && w.highway.yAt(p[0], p[2]); return y !== null && y !== undefined && p[1] - y > 2.5; }

  HW.build = function (root) {
    const t0 = performance.now(); HW.group = new THREE.Group(); HW.group.name = "expressway"; root.add(HW.group); hwyMeshes.group = HW.group;
    const M = HW.mats = HW.materials(); HW.lines.forEach(L => buildLine(L, M));
    try { planSigns(); } catch (e) { console.error("[Konto] the highway signs could not be planned:", e); }
    if (HW.on) buildSigns(M);
    console.log("[Konto] highways: " + HW.lines.length + " carriageways, " + Math.round(HW.lines.reduce((a, l) => a + l.len, 0) / 1000) + " km, " + HW.signs.length + " signs on " + HW.posts + " posts and gantries (" + Math.round(performance.now() - t0) + " ms)");
  };

  // ---- the barriers are solid ------------------------------------------------------------------------------------------------------------------------------
  // Called for the car you drive. If it has crossed the median or the edge of a deck where there is a barrier, it is put back against it, and the
  // speed it had across the road is lost.
  HW.hold = function (c, half) {
    const u = under(c.pos.x, c.pos.z, c.pos.y, null, 1.2), was = c._hwy; c._hwy = null; if (!u) return 0;
    const [L, i, lat] = u, edge = L.hw - 0.3 - half, k = lat > 0 ? 1 : 0; let to = null;
    if (Math.abs(lat) > edge && !L.gap[k][i] && !L.gap[k][Math.min(L.segs, i + 1)] && was && was[0] === L && Math.abs(was[1]) <= edge + 0.6) to = Math.sign(lat) * edge;
    else if (!L.oneway && !L.mid[i] && was && was[0] === L && Math.abs(was[1]) > 0.3 && (Math.sign(was[1]) !== Math.sign(lat) || Math.abs(lat) < 0.45 + half) && Math.abs(was[1]) < 9) to = Math.sign(was[1]) * (0.45 + half);
    c._hwy = [L, to === null ? lat : to]; if (to === null) return 0;
    const a = L.pts[i], b = L.pts[(i + 1) % L.n], l = L.cum[i + 1] - L.cum[i] || 1, rx = -(b[2] - a[2]) / l, rz = (b[0] - a[0]) / l, d = to - lat; c.pos.x += rx * d; c.pos.z += rz * d;
    const sg = Math.sign(d); let hit = 0; HW.n = [rx * sg, rz * sg];
    if (c.vel && c.vel.isVector2) { const v = c.vel.x * rx + c.vel.y * rz; if (v * sg < 0) { hit = Math.abs(v); c.vel.x -= rx * v * 1.15; c.vel.y -= rz * v * 1.15; c.vel.multiplyScalar(1 - Math.min(0.25, hit * 0.02)); } }
    else { const v = (Math.sin(c.yaw) * rx + Math.cos(c.yaw) * rz) * c.speed; if (v * sg < 0) { hit = Math.abs(v); c.speed *= 1 - Math.min(0.3, hit * 0.03); } }
    // the nose comes round along the rail
    const ty = Math.atan2(b[0] - a[0], b[2] - a[2]), da = Math.atan2(Math.sin(ty - c.yaw), Math.cos(ty - c.yaw)), al = Math.abs(da) > Math.PI / 2 ? da - Math.sign(da) * Math.PI : da; c.yaw += al * 0.12;
    return hit;
  };

  // ================================================================ the signs ==================================================================================
  const TOWN = { "Tōkonto": "東都", "Mizuho": "瑞穂", "Shiokawa": "塩川", "Nagisa": "渚", "Hamaura": "浜浦", "Isobe": "磯部", "Kaido": "海道", "Tomari": "泊" };
  const WARD = { Shinmei: "神明", Gosho: "御所", Gakushicho: "学士町", Suzuran: "鈴蘭", Kanchogai: "官庁街", "Shin-Tokura": "新戸倉", Toyosaka: "豊坂", Umishima: "海島", Shinkaijima: "新海島", Wakabadai: "若葉台", Hozumi: "穂積", Bunkyodai: "文教台", Kaedegaoka: "楓ヶ丘", Tsukimidai: "月見台", Higashiura: "東浦", Oyamada: "小山田", Midorino: "緑野", Shiogama: "塩釜", Hazukidai: "葉月台", Yanagimachi: "柳町", Kurotani: "黒谷", "Kanmei-futo": "官明埠頭", Mitamamori: "御霊森" };
  const SPOT = { "Shirotake Ski": ["白岳スキー場", "Shirotake Ski Resort"], "Asagiri-dake Ski": ["朝霧岳スキー場", "Asagiri-dake Ski Resort"], "Aokami Ski": ["青上スキー場", "Aokami Ski Resort"], "Yukemuri Onsen": ["湯けむり温泉", "Yukemuri Onsen"], "Shirakawa no Yu": ["白川の湯", "Shirakawa no Yu Onsen"], "Tsukimi Onsen": ["月見温泉", "Tsukimi Onsen"], "Hoshi no Yu": ["星の湯", "Hoshi no Yu Onsen"], "Kamikaze Onsen": ["上風温泉", "Kamikaze Onsen"], "Momiji no Yu": ["もみじの湯", "Momiji no Yu Onsen"] };
  const COMPASS = [["東", "East"], ["南", "South"], ["西", "West"], ["北", "North"]];
  const AIRPORT = ["東都国際空港", "Tōkonto Airport"];
  const GREEN = "#0b6a45", BLUE = "#1c4f9e";
  const near = (list, x, z) => { let b = null, bd = 1e30; for (const q of list) { const d = Math.hypot(q.centre[0] - x, q.centre[1] - z); if (d < bd) { bd = d; b = q; } } return b; };
  const ward = (x, z) => { const w = near((world.cities[0].wards || []).filter(q => q.centre), x, z); return w ? [WARD[w.name] || w.name, w.name] : TOWN["Tōkonto"]; };
  // what an exit is called: the town or the sight its road goes to
  function placeOf(k) {
    const r = k.road, c = k.city, p = r.pts[0], nm = (r.name || "").replace(/ Road$/, "");
    if (r.spur && r.spur !== "trunk") {
      if (SPOT[nm]) return { jp: SPOT[nm][0], en: SPOT[nm][1], icon: r.spur === "ski" ? "ski" : "onsen", rank: 1 };
      const m = (world.landmarks || []).find(o => o.name.indexOf(nm) === 0 || nm.indexOf(o.name.split(" ").slice(0, 2).join(" ")) === 0) || (world.landmarks || []).reduce((b, o) => { const d = Math.hypot(o.x - p[0], o.z - p[2]); return d < 90 && (!b || d < b.d) ? Object.assign({ d: d }, o) : b; }, null);
      if (m) return { jp: m.jp, en: m.name, icon: m.kind === "rest" ? "rest" : "sight", rank: 1 };
      const a = (world.airports || []).find(o => nm.indexOf(o.name) === 0); if (a) { const t = Object.keys(TOWN).find(q => a.name.indexOf(q) === 0), pre = { Higashi: "東コント", Nishi: "西コント", Minami: "南コント", Kita: "北コント" }[a.name.split("-")[0]]; return { jp: (t ? TOWN[t] : pre || "") + (/Airport$/.test(a.name) ? "空港" : "飛行場"), en: a.name, icon: "plane", rank: 1 }; }
      return { jp: nm, en: nm, rank: 1 };
    }
    if (r.spur === "trunk") { const e = r.pts[k.hwyAt >= 0 ? r.pts.length - 1 : 0], t = near(world.cities.filter(q => q.centre), e[0], e[2]); return { jp: TOWN[t.name] || t.name, en: t.name, town: t.name, rank: 2 }; }
    if (c.site && c.site.capital) { const w = ward(p[0], p[2]); return { jp: "東都 " + w[0], en: "Tōkonto " + w[1], town: "Tōkonto", rank: 3 }; }
    const dx = p[0] - c.centre[0], dz = p[2] - c.centre[1], q = COMPASS[Math.abs(dx) > Math.abs(dz) ? (dx > 0 ? 0 : 2) : (dz > 0 ? 1 : 3)];
    return { jp: (TOWN[c.name] || c.name) + q[0], en: c.name + " " + q[1], town: c.name, rank: 2 };
  }
  // the exits of the coastal road in order, those within 260 m on one side made one
  function exitsOf(R) {
    const X = []; (world.links || []).forEach(k => { if (k.hwyAt === undefined || k.hwyAt < 0) return; X.push(Object.assign({ s: R.cum[k.hwyAt], side: k.side }, placeOf(k))); });
    X.sort((a, b) => a.s - b.s); const out = [];
    X.forEach(e => { const o = out.find(q => q.side === e.side && Math.abs(q.s - e.s) < 260); if (!o) { out.push(e); return; } const [a, b] = o.rank >= e.rank ? [o, e] : [e, o], also = b.en !== a.en ? { jp: b.jp, en: b.en, icon: b.icon } : a.also; Object.assign(o, { jp: a.jp, en: a.en, icon: a.icon, town: a.town || b.town, rank: a.rank, also: also }); });
    if (world.airRoute) out.push({ s: R.cum[world.airRoute.jct], jct: true, jp: "空港", en: "Airport", town: "Airport", rank: 4, side: 0, icon: "plane" });
    out.sort((a, b) => a.s - b.s); out.forEach((e, i) => { e.no = i + 1; });
    // two or three ways off for the same ward are told apart by where they are, as on the real thing: north, central, south
    const same = new Map(); out.forEach(e => { if (!same.has(e.en)) same.set(e.en, []); same.get(e.en).push(e); });
    same.forEach(l => {
      if (l.length < 2) return; const at = l.map(e => { const q = R.at(e.s); return [q.x, q.z]; }), sp = k => Math.max(...at.map(a => a[k])) - Math.min(...at.map(a => a[k])), k = sp(0) > sp(1) ? 0 : 1, W = k ? [["北", "North"], ["中央", "Central"], ["南", "South"]] : [["西", "West"], ["中央", "Central"], ["東", "East"]];
      l.map((e, i) => [e, at[i][k]]).sort((a, b) => a[1] - b[1]).forEach((q, i) => { const w = W[i === 0 ? 0 : i === l.length - 1 ? 2 : 1]; q[0].jp += w[0]; q[0].en += " " + w[1]; });
    });
    return out;
  }
  const km = m => m >= 950 ? (m >= 9500 ? Math.round(m / 1000) : Math.round(m / 100) / 10) + " km" : Math.round(m / 50) * 50 + " m";

  function planSigns() {
    const signs = HW.signs = [], A = world.airRoute, R = HW.lines.find(l => l.key === "ring"), taken = new Map();
    // `dir`: 1 along the points, -1 against them. A place is free when no other sign faces the same traffic within `gap` metres
    const clear = (L, dir, s, gap) => { const k = L.key + dir; let l = taken.get(k); if (!l) taken.set(k, l = []); if (L.loop) s = ((s % L.len) + L.len) % L.len; else if (s < 12 || s > L.len - 12) return false; if (l.some(q => { let d = Math.abs(q - s); if (L.loop) d = Math.min(d, L.len - d); return d < gap; })) return false; return true; };
    const add = (L, dir, s, how, panels, gap) => {
      if (L.loop) s = ((s % L.len) + L.len) % L.len; const q = L.at(s), t = [q.t[0] * dir, q.t[1] * dir], lf = [t[1], -t[0]], lk = dir > 0 ? 0 : 1;
      if (how !== "over" && L.gap && L.gap[lk][q.i]) return false;                                       // (no verge there to stand on)
      if (how === "over" && L.mid && L.mid[q.i]) return false;
      taken.get(L.key + dir) || taken.set(L.key + dir, []); taken.get(L.key + dir).push(s);
      signs.push({ line: L, s: s, dir: dir, how: how, x: q.x, y: q.y, z: q.z, t: t, left: lf, yaw: Math.atan2(-t[0], -t[1]), hw: L.hw, high: L.high ? L.high[q.i] : 0, panels: panels }); return true;
    };
    const tryAt = (L, dir, s, how, panels, gap, slide) => { for (const d of slide || [0]) { const at = s - dir * d; if (clear(L, dir, at, gap || 95) && add(L, dir, at, how, panels)) return true; } return false; };
    if (R) {
      const X = HW.exits = exitsOf(R);
      const ahead = (dir, s, n, pick) => { const l = X.map(e => ({ e: e, d: (((e.s - s) * dir) % R.len + R.len) % R.len })).filter(q => q.d > 30 && (!pick || pick(q.e))).sort((a, b) => a.d - b.d), seen = new Set(), out = []; for (const q of l) { const k = q.e.town || q.e.en; if (seen.has(k)) continue; seen.add(k); out.push(q); if (out.length >= n) break; } return out; };
      HW.ahead = ahead;
      const big = e => e.rank >= 2;
      for (const dir of [1, -1]) {
        const mine = e => e.side === 0 || (e.side > 0) === (dir < 0);                     // is the way off on this traffic's left?
        // at the exit itself, then the nearest notice, then the further ones: when they are crowded it is the furthest that go
        X.forEach(e => {
          if (e.jct) {
            const toAir = world.airRoute.side * dir > 0, a = { k: "exit", jp: AIRPORT[0], en: AIRPORT[1], icon: "plane", no: e.no, shield: "E8", arrow: "l" }, b = { k: "exit", jp: "東都 都心", en: "Central Tōkonto", no: e.no, shield: "E8", arrow: "l" }, one = toAir ? a : b, two = toAir ? b : a, nx = ahead(dir, e.s, 2, big);
            const on = { k: "through", shield: "E1", list: nx.map(q => [q.e.town && TOWN[q.e.town] || q.e.jp, q.e.town || q.e.en]) };
            tryAt(R, dir, e.s - dir * 340, "over", [Object.assign({ at: 12.6, w: 6.6, h: 3.5 }, one), Object.assign({ at: 5.4, w: 6.6, h: 3.5 }, on)], 60);
            tryAt(R, dir, e.s - dir * 60, "over", [Object.assign({ at: 12.6, w: 6.6, h: 3.5 }, two), Object.assign({ at: 5.4, w: 6.6, h: 3.5 }, on)], 60);
          } else {
            const p = { k: "exit", jp: e.jp, en: e.en, icon: e.icon, no: e.no, arrow: mine(e) ? "l" : "r", also: e.also };
            if (mine(e) && big(e)) { const nx = ahead(dir, e.s, 2, big); tryAt(R, dir, e.s - dir * 70, "over", [Object.assign({ at: 12.6, w: 6.2, h: 3.5 }, p), { k: "through", shield: "E1", list: nx.map(q => [q.e.town && TOWN[q.e.town] || q.e.jp, q.e.town || q.e.en]), at: 5.6, w: 6.2, h: 3.5 }], 60, [0, 30, 60]); }
            else tryAt(R, dir, e.s - dir * 45, "side", [Object.assign({ w: 5.4, h: 3.1 }, p)], 50, [0, 25, 50, 80]);
          }
        });
        for (const back of [500, 1000, 2000]) X.forEach(e => {
          if (back === 2000 && !big(e)) return; const off = e.jct ? 290 : 0, w = e.jct ? { k: "ahead", jp: "空港 JCT", en: "Airport Junction", icon: "plane", no: e.no, shield: "E8", also: { jp: "東都 都心", en: "Central Tōkonto" } } : { k: "ahead", jp: e.jp, en: e.en, icon: e.icon, no: e.no, also: e.also };
          // (a kilometre before a town's own way off the notice stands over the road, beside the one for those who stay on)
          if (back === 1000 && big(e)) { const nx = ahead(dir, e.s, 2, big); if (tryAt(R, dir, e.s - dir * (back + off), "over", [Object.assign({ dist: km(back), arrow: mine(e) ? "l" : "r", at: 12.6, w: 6.6, h: 3.7 }, w), { k: "through", shield: "E1", list: nx.map(q => [q.e.town && TOWN[q.e.town] || q.e.jp, q.e.town || q.e.en]), at: 5.4, w: 6.4, h: 3.7 }], 100, [0, 40, -40, 80, -80])) return; }
          tryAt(R, dir, e.s - dir * (back + off), "side", [Object.assign({ dist: km(back), arrow: mine(e) ? "l" : "r", w: 5.8, h: 3.4 }, w)], 100, [0, 40, -40]);
        });
        // after each exit: what is next and how far, then the limit
        X.forEach(e => {
          const s = e.s + dir * (e.jct ? 420 : 330), nx = ahead(dir, s, 3, big); if (nx.length) tryAt(R, dir, s, "side", [{ k: "next", shield: "E1", rows: nx.map(q => [q.e.jct ? "東都空港" : q.e.town && TOWN[q.e.town] || q.e.jp, q.e.jct ? "Airport" : q.e.town || q.e.en, km(q.d)]), w: 6.4, h: 3.9 }], 130, [0, -60, -120]);
          tryAt(R, dir, e.s + dir * 620, "post", [{ k: "limit", n: 80, w: 1.5, h: 1.5 }], 60, [0, -60, -120]);
        });
        for (let s = 800; s < R.len; s += 2600) { const e = X.find(q => q.jct); if (e) { const d = (((e.s - s) * dir) % R.len + R.len) % R.len; if (d > 2300 && d < R.len * 0.55) tryAt(R, dir, s, "side", [{ k: "air", jp: AIRPORT[0], en: "Airport", dist: km(d), w: 5.4, h: 2.6 }], 150, [0, -90, -180, 90]); } }
      }
      // never long without one: what is ahead and how far, wherever there is more than a kilometre and a half of nothing
      for (const dir of [1, -1]) for (let s = 0; s < R.len; s += 100) {
        if (!clear(R, dir, s, 700)) continue; const nx = ahead(dir, s, 3, big); if (!nx.length) continue;
        tryAt(R, dir, s, "side", [{ k: "next", shield: "E1", rows: nx.map(q => [q.e.jct ? "東都空港" : q.e.town && TOWN[q.e.town] || q.e.jp, q.e.jct ? "Airport" : q.e.town || q.e.en, km(q.d)]), w: 6.4, h: 3.9 }], 400, [0, -60, -120, 60, 120, 200]);
      }
      // the country roads that lead to it: which way for which town
      (world.links || []).forEach(k => {
        if (k.hwyAt === undefined || k.hwyAt < 0) return; const P = k.road.pts, n = P.length; let d = 0, done = 0; const s = R.cum[k.hwyAt], ld = k.side > 0 ? -1 : 1, l = ahead(ld, s, 1, big)[0], r = ahead(-ld, s, 1, big)[0]; if (!l || !r) return;      // (turning left off the road puts you with the traffic on this side)
        const nm = (q, same) => q.e.jct ? ["東都空港", "Airport", "plane"] : same ? [q.e.jp, q.e.en] : [TOWN[q.e.town] || q.e.jp, q.e.town || q.e.en];      // (the same town both ways round: which part of it)
        for (let i = n - 1; i > 1 && done < 2; i--) {
          d += Math.hypot(P[i][0] - P[i - 1][0], P[i][2] - P[i - 1][2]); if (d < (done ? 260 : 34)) continue; const a = P[i - 1], b = P[i], ln = Math.hypot(b[0] - a[0], b[2] - a[2]) || 1, t = [(b[0] - a[0]) / ln, (b[2] - a[2]) / ln], hw = k.road.halfWidth;
          const px = a[0] + t[1] * (hw + 1.9), pz = a[2] - t[0] * (hw + 1.9); if (HW.under(px, pz, a[1]) || insideBuilding(px, pz, 1.5)) { done++; continue; }
          signs.push({ line: null, how: "low", x: a[0], y: world.sampleHeight(px, pz), z: a[2], t: t, left: [t[1], -t[0]], yaw: Math.atan2(-t[0], -t[1]), hw: hw, high: 0, panels: [done ? { k: "enter", sub: km(d), w: 3.9, h: 2.5, shield: "E1", name: ["コント沿岸道路", "Konto Coastal Expressway"] } : { k: "fork", l: nm(l, l.e.town === r.e.town), r: nm(r, l.e.town === r.e.town), shield: "E1", w: 4.2, h: 2.5 }] }); done++;
        }
      });
    }
    // ---- the Airport Expressway
    if (A && HW.air) {
      const L = HW.air, S0 = L.cum[A.cross], T = (dir, back) => S0 - dir * back, wards = ward(A.pts[A.pts.length - 1][0], A.pts[A.pts.length - 1][1]), e = HW.exits.find(q => q.jct);
      // dir -1 runs to the airport. On the coastal road, which towns lie to the left of each direction
      for (const dir of [1, -1]) {
        const h = dir < 0 ? A.n0 : [-A.n0[0], -A.n0[1]], lf = [h[1], -h[0]], ringLeft = lf[0] * A.u0[0] + lf[1] * A.u0[1] > 0 ? 1 : -1, towns = d => HW.ahead(d, e.s, 2, q => q.rank >= 2 && !q.jct).map(q => [TOWN[q.e.town] || q.e.jp, q.e.town || q.e.en]);
        const lt = towns(ringLeft), rt = towns(-ringLeft), ex = l => ({ k: "exit", jp: l.map(q => q[0]).join("・"), en: l.map(q => q[1]).join(", "), no: e.no, shield: "E1", arrow: "l" }), on = { k: "through", shield: "E8", icon: dir < 0 ? "plane" : null, list: [dir < 0 ? ["東都国際空港", "Airport"] : ["東都 都心", "Central Tōkonto"]] };
        tryAt(L, dir, T(dir, 345), "over", [Object.assign({ at: 12.6, w: 6.6, h: 3.5 }, ex(lt)), Object.assign({ at: 5.4, w: 6.6, h: 3.5 }, on)], 60);
        tryAt(L, dir, T(dir, 60), "over", [Object.assign({ at: 12.6, w: 6.6, h: 3.5 }, ex(rt)), Object.assign({ at: 5.4, w: 6.6, h: 3.5 }, on)], 60);
        for (const b of [500, 1000, 2000]) tryAt(L, dir, T(dir, b + 290), "side", [{ k: "ahead", jp: "沿岸 JCT", en: "Coastal Junction", no: e.no, shield: "E1", dist: km(b), arrow: "l", also: { jp: lt.concat(rt).slice(0, 3).map(q => q[0]).join("・"), en: lt.concat(rt).slice(0, 3).map(q => q[1]).join(", ") }, w: 5.8, h: 3.4 }], 100, [0, 50, -50]);
      }
      // to the airport: its distance, then the terminals and car parks on the last gantries; away from it: the city
      for (let s = L.len - 260; s > 700; s -= 1400) tryAt(L, -1, s, "side", [{ k: "air", jp: AIRPORT[0], en: AIRPORT[1], dist: km(s), w: 6.2, h: 2.9 }], 150, [0, 80, -80]);
      for (let s = 900; s < L.len - 500; s += 1800) tryAt(L, 1, s, "side", [{ k: "next", shield: "E8", rows: [["東都 " + wards[0], "Tōkonto " + wards[1], km(L.len - s)]].concat(s < S0 - 500 ? [["沿岸 JCT", "Coastal Junction", km(S0 - s)]] : []), w: 6.4, h: 2.9 }], 150, [0, 80, -80]);
      const ap = A.ap, t2 = fromRectLocal(-560, 0, 0, 0, ap.yaw), q = L.at(20), hd = [-q.t[0], -q.t[1]], t2left = t2[0] * hd[1] - t2[1] * hd[0] > 0, term = (n, a) => ({ k: "term", n: n, arrow: a, w: 4.6, h: 3.3 });
      tryAt(L, -1, 300, "over", [Object.assign(term(t2left ? 2 : 3, "l"), { at: 13.4 }), Object.assign(term(1, "u"), { at: 8.3 }), Object.assign(term(t2left ? 3 : 2, "r"), { at: 3.2 })], 60, [0, 30, 60]);
      tryAt(L, -1, 190, "over", [{ k: "park", jp: "駐車場", en: "Parking", p: "P1 · P2", arrow: "u", at: 11.6, w: 6, h: 3 }, { k: "park", jp: "駐車場", en: "Parking", p: t2left ? "P3 ←  → P4" : "P4 ←  → P3", at: 5, w: 6, h: 3 }], 60, [0, 20, -20]);
      for (const s of [500, 3200]) for (const dir of [1, -1]) tryAt(L, dir, s, "post", [{ k: "limit", n: 80, w: 1.5, h: 1.5 }], 60, [0, 60, 120]);
      tryAt(L, 1, L.len - 420, "over", [{ k: "ahead", jp: "東都 " + wards[0], en: "Tōkonto " + wards[1], dist: "400 m", arrow: "u", at: 12, w: 6.2, h: 3.4 }, { k: "end", jp: "高速道路 終点", en: "Expressway ends", at: 5.4, w: 6, h: 3 }], 60, [0, 40, -40]);
      // on the avenue it leaves from, both ways
      const r = A.join.road, P = r.pts, n = P.length, j = A.pts[A.pts.length - 1];
      for (const dir of [1, -1]) { let i = A.join.i, d = 0; while (d < 170) { const k = r.loop ? (i - dir + n) % n : i - dir; if (k < 0 || k >= n) break; d += Math.hypot(P[k][0] - P[i][0], P[k][2] - P[i][2]); i = k; } if (d < 60) continue;
        const a = P[i], b = P[r.loop ? (i + dir + n) % n : cl(i + dir, 0, n - 1)], ln = Math.hypot(b[0] - a[0], b[2] - a[2]) || 1, t = [(b[0] - a[0]) / ln, (b[2] - a[2]) / ln], lf = [t[1], -t[0]], bk = A.pts[A.pts.length - 8], left = (bk[0] - j[0]) * lf[0] + (bk[1] - j[1]) * lf[1] > 0, px = a[0] + lf[0] * (r.halfWidth + 3.1), pz = a[2] + lf[1] * (r.halfWidth + 3.1); if (insideBuilding(px, pz, 1)) continue;
        signs.push({ line: null, how: "arm", x: a[0], y: world.surfaceY(a[0], a[2]), z: a[2], t: t, left: lf, yaw: Math.atan2(-t[0], -t[1]), hw: r.halfWidth + 2.6, high: 0, panels: [{ k: "enter", sub: km(d), arrow: left ? "l" : "r", icon: "plane", w: 4.6, h: 2.9, shield: "E8", name: ["空港高速", "Airport Expressway"] }] }); }
    }
    // ---- the Metropolitan Expressway: its ways off and on
    (world.cities[0].roads || []).filter(r => r.cls === "expressway" && r.elevated).forEach(road => {
      const L = line("city", road.pts, road.halfWidth, { loop: true }); HW.lines.pop(); L.high = new Uint8Array(L.segs + 1).fill(1); const ramps = world.cities[0].roads.filter(r => r.rampOf === road), names = ramps.map(r => { const f = r.pts[r.pts.length - 1]; return ward(f[0], f[2]); });
      for (const dir of [1, -1]) {
        const offs = []; ramps.forEach((r, k) => { const a = road.pts[r.rampAt], t = L.tan(r.rampAt), h = [t[0] * dir, t[1] * dir], lf = [h[1], -h[0]]; if (lf[0] * r.rampSide[0] + lf[1] * r.rampSide[1] < 0) return; const f = r.pts[r.pts.length - 1], down = (f[0] - a[0]) * h[0] + (f[2] - a[2]) * h[1] > 0; if (down) offs.push({ s: L.cum[r.rampAt], n: names[k] }); });
        offs.sort((a, b) => a.s - b.s);
        offs.forEach((e, i) => {
          const nx = offs[((i + dir) % offs.length + offs.length) % offs.length], p = { k: "exit", jp: e.n[0], en: e.n[1], no: i + 1, arrow: "l" }, on = { k: "through", shield: "C1", list: [nx.n] };
          tryAt(L, dir, e.s - dir * 20, "over", [Object.assign({ at: 10.9, w: 5.6, h: 3.1 }, p), Object.assign({ at: 5, w: 5.4, h: 3.1 }, on)], 60);
          for (const b of [300, 600]) tryAt(L, dir, e.s - dir * b, "side", [{ k: "ahead", jp: e.n[0], en: e.n[1], no: i + 1, dist: km(b), arrow: "l", w: 4.8, h: 2.9 }], 80, [0, 30, -30]);
        });
        for (let s = 200; s < L.len; s += 900) tryAt(L, dir, s, "post", [{ k: "limit", n: 60, w: 1.4, h: 1.4 }], 60, [0, 50, 100]);
      }
      // at the foot of each ramp, facing those who come to it
      ramps.forEach((r, k) => { const P = r.pts, n = P.length, a = P[n - 3], b = P[n - 6], ln = Math.hypot(b[0] - a[0], b[2] - a[2]) || 1, t = [(b[0] - a[0]) / ln, (b[2] - a[2]) / ln], lf = [t[1], -t[0]], px = a[0] + lf[0] * (r.halfWidth + 1.6), pz = a[2] + lf[1] * (r.halfWidth + 1.6); if (insideBuilding(px, pz, 1)) return;
        signs.push({ line: null, how: "low", x: a[0], y: world.surfaceY(px, pz), z: a[2], t: t, left: lf, yaw: Math.atan2(-t[0], -t[1]), hw: r.halfWidth, high: 0, panels: [{ k: "enter", w: 3.6, h: 2.3, shield: "C1", sub: names[k][1], name: ["首都高速 都心環状線", "Metropolitan Expressway"] }] }); });
    });
  }

  // ---- what they stand on ----------------------------------------------------------------------------------------------------------------------------------------
  // over: a gantry across one carriageway. side: a mast behind the rail with an arm. arm: the same on a street. post: one pole. low: two legs.
  function buildSigns(M) {
    const chunks = new Map(), G = [0.50, 0.53, 0.55], DK = [0.36, 0.39, 0.41], g0 = new THREE.Color(GREEN).convertSRGBToLinear(), b0 = new THREE.Color(BLUE).convertSRGBToLinear(), grey = [0.62, 0.64, 0.65]; HW.posts = 0; HW.faces = [];
    const at = s => { const k = Math.floor(s.x / STREAM_CH) + "," + Math.floor(s.z / STREAM_CH); let b = chunks.get(k); if (!b) chunks.set(k, b = bag()); return b; };
    HW.signs.forEach(s => {
      const B = at(s), yaw = s.yaw, o = [s.x, s.y, s.z]; HW.posts++;
      // the frame of the sign: +z towards the driver. Is its +x to the traffic's left or right?
      const lx = Math.cos(yaw) * s.left[0] - Math.sin(yaw) * s.left[1] > 0 ? 1 : -1, foot = s.high ? -0.6 : (s.how === "low" ? -0.6 : -2.2);
      const panel = (x, y, p) => { const col = p.k === "park" ? [b0.r, b0.g, b0.b] : p.k === "limit" ? grey : [g0.r, g0.g, g0.b]; plate(B, o, yaw, [x, y, 0], [p.w, p.h, 0.09], corner(p.w, p.h), grey, col); if (p.w > 2) for (const q of [-0.3, 0.3]) box(B, o, yaw, [x + p.w * q, y, -0.13], [0.1, p.h * 0.94, 0.16], DK);
        const c = Math.cos(yaw), n = Math.sin(yaw); p.face = { x: o[0] + x * c + 0.06 * n, y: o[1] + y, z: o[2] - x * n + 0.06 * c, yaw: yaw, w: p.w, h: p.h, p: p }; HW.faces.push(p.face); };
      const mast = (x, h, r) => { tube(B, o, yaw, [x, foot, -0.4], [x, h, -0.4], r, G, 12); if (!s.high) box(B, o, yaw, [x, foot + (s.how === "arm" ? 2.25 : 0.1), -0.4], [r * 3.4, 0.12, r * 3.4], DK); const c = Math.cos(yaw), n = Math.sin(yaw), px = o[0] + x * c - 0.4 * n, pz = o[2] - x * n - 0.4 * c; trunkAdd("city", px, pz, r + 0.06, o[1] - 1, h + 1); };
      if (s.how === "over") {
        const top = 9.2, x1 = lx * (s.hw + 0.75), tall = Math.max(...s.panels.map(p => p.h)); mast(x1, top + 0.2, 0.24); tube(B, o, yaw, [0, 0.9, -0.4], [0, top + 0.2, -0.4], 0.2, G, 12);
        // two chords and the web between them
        for (const y of [top, top - 1.15]) tube(B, o, yaw, [0, y, -0.4], [x1, y, -0.4], 0.11, G, 8); const n = 8; for (let k = 0; k < n; k++) tube(B, o, yaw, [x1 * k / n, k % 2 ? top : top - 1.15, -0.4], [x1 * (k + 1) / n, k % 2 ? top - 1.15 : top, -0.4], 0.055, G, 6);
        s.panels.forEach(p => panel(lx * p.at, 5.55 + tall / 2, p));
      } else if (s.how === "side" || s.how === "arm") {
        const p = s.panels[0], x1 = lx * (s.hw + 0.95), y = (s.how === "arm" ? 5.1 : 5.6) + p.h / 2, x0 = x1 - lx * (p.w + 0.35); mast(x1, y + p.h * 0.36, 0.2);
        for (const q of [-0.26, 0.26]) tube(B, o, yaw, [x1, y + p.h * q, -0.4], [x0 + lx * 0.3, y + p.h * q, -0.4], 0.085, G, 8); panel(x1 - lx * (p.w / 2 + 0.35), y, p);
      } else if (s.how === "post") { const p = s.panels[0], x1 = lx * (s.hw + 0.75); mast(x1, 2.5 + p.h, 0.06); tube(B, o, yaw, [x1, 1.9 + p.h / 2, -0.4], [x1, 1.9 + p.h / 2, 0], 0.04, G, 6); plate(B, o, yaw, [x1, 1.9 + p.h / 2, -0.02], [p.w, p.h, 0.04], p.w / 2, grey, grey); const c = Math.cos(yaw), n = Math.sin(yaw); p.face = { x: o[0] + x1 * c + 0.03 * n, y: o[1] + 1.9 + p.h / 2, z: o[2] - x1 * n + 0.03 * c, yaw: yaw, w: p.w, h: p.h, p: p }; HW.faces.push(p.face); }
      else { const p = s.panels[0], x1 = lx * (s.hw + 1.5 + p.w / 2), y = 1.9 + p.h / 2; for (const q of [-0.3, 0.3]) mast(x1 + p.w * q, y + p.h * 0.45, 0.065); panel(x1, y, p); }
    });
    chunks.forEach(b => mesh(b, M.steel, 1700, true)); pool(); HW.at = -1;
  }

  // ---- what they say ------------------------------------------------------------------------------------------------------------------------------------------------
  const KJ = '"Konto Sans","Hiragino Kaku Gothic ProN","Yu Gothic","Noto Sans JP",sans-serif', RM = '"Konto Text","Konto Sans","Helvetica Neue",Arial,sans-serif';
  const U = 100;      // the painter works in centimetres of the sign
  function fit(g, s, x, y, w, size, font, weight, align) { SignShape.fit(g, s, w, size, weight + " {}px " + font); g.textAlign = align || "left"; g.textBaseline = "alphabetic"; g.fillText(s, x, y); return Math.min(SignShape.ink(g, s), w); }
  function rr(g, x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }
  function arrow(g, x, y, s, way) { g.save(); g.translate(x, y); g.rotate({ u: 0, l: -Math.PI / 4, r: Math.PI / 4, L: -Math.PI / 2, R: Math.PI / 2, d: Math.PI }[way] || 0); g.beginPath(); g.moveTo(0, -s / 2); g.lineTo(s * 0.34, -s * 0.10); g.lineTo(s * 0.13, -s * 0.13); g.lineTo(s * 0.13, s / 2); g.lineTo(-s * 0.13, s / 2); g.lineTo(-s * 0.13, -s * 0.13); g.lineTo(-s * 0.34, -s * 0.10); g.closePath(); g.fill(); g.restore(); }
  function shield(g, x, y, s, t) { g.save(); rr(g, x, y, s * 1.45, s, s * 0.2); g.fillStyle = "#ffffff"; g.fill(); rr(g, x + s * 0.06, y + s * 0.06, s * 1.33, s * 0.88, s * 0.15); g.fillStyle = t[0] === "C" ? "#14803c" : GREEN; g.fill(); g.fillStyle = "#ffffff"; fit(g, t, x + s * 0.725, y + s * 0.78, s * 1.2, s * 0.74, RM, 700, "center"); g.restore(); }
  function icon(g, kind, x, y, s) {                                 // white on the sign's colour, drawn: s across, its middle at x, y
    g.save(); g.translate(x, y); g.scale(s / 100, s / 100); g.fillStyle = g.strokeStyle = "#ffffff"; g.lineJoin = g.lineCap = "round"; g.beginPath();
    if (kind === "plane") { g.rotate(Math.PI / 4); [[0, -50], [7, -40], [8, -16], [48, 14], [48, 24], [8, 10], [6, 34], [20, 44], [20, 51], [0, 46]].forEach((p, i) => i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])); [[-20, 51], [-20, 44], [-6, 34], [-8, 10], [-48, 24], [-48, 14], [-8, -16], [-7, -40]].forEach(p => g.lineTo(p[0], p[1])); g.closePath(); g.fill(); }
    else if (kind === "onsen") { g.lineWidth = 9; g.arc(0, 14, 34, 0.15, Math.PI - 0.15); g.stroke(); for (const k of [-16, 0, 16]) { g.beginPath(); g.moveTo(k, 18); g.bezierCurveTo(k - 14, 2, k + 14, -14, k, -36); g.stroke(); } }
    else if (kind === "ski") { g.lineWidth = 8; g.moveTo(-44, 22); g.lineTo(44, 46); g.stroke(); g.beginPath(); g.arc(14, -36, 10, 0, TAU); g.fill(); g.lineWidth = 12; g.beginPath(); g.moveTo(8, -20); g.lineTo(-10, 4); g.lineTo(10, 14); g.lineTo(0, 32); g.stroke(); g.lineWidth = 6; g.beginPath(); g.moveTo(4, -12); g.lineTo(28, -2); g.lineTo(-24, 30); g.stroke(); }
    else if (kind === "rest") { rr(g, -46, -46, 92, 92, 12); g.fill(); g.fillStyle = BLUE; g.font = "800 84px " + RM; g.textAlign = "center"; g.textBaseline = "alphabetic"; g.fillText("P", 0, 30); }
    else if (kind === "sight") { g.moveTo(-48, 34); g.lineTo(-12, -30); g.lineTo(6, 2); g.lineTo(18, -14); g.lineTo(48, 34); g.closePath(); g.fill(); }
    g.restore();
  }
  function paint(g, W, H, p) {                                     // W, H: the canvas
    const w = p.w * U, h = p.h * U, white = "#ffffff"; g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, W, H); g.setTransform(W / w, 0, 0, H / h, 0, 0);
    if (p.k === "limit") { const r = w / 2; g.fillStyle = "#c8202a"; g.fillRect(0, 0, w, h); g.fillStyle = white; g.beginPath(); g.arc(r, r, r * 0.76, 0, TAU); g.fill(); g.fillStyle = "#1d3f9a"; fit(g, String(p.n), r, r * 1.33, r * 1.3, r * 0.95, RM, 700, "center"); return; }
    const bg = p.k === "park" || p.icon === "rest" && p.k !== "next" ? BLUE : GREEN; g.fillStyle = bg; g.fillRect(0, 0, w, h); g.strokeStyle = white; g.lineWidth = 6; rr(g, 9, 9, w - 18, h - 18, corner(w / U, h / U) * U - 9); g.stroke(); g.fillStyle = white;
    const m = 34, badge = (x, y) => { const t = String(p.no); g.save(); rr(g, x, y, 92, 54, 9); g.fillStyle = white; g.fill(); g.fillStyle = bg; fit(g, t, x + 46, y + 44, 80, 46, RM, 700, "center"); g.restore(); return 92; };
    if (p.k === "exit" || p.k === "ahead") {
      let x = m; if (p.no) x += badge(x, 30) + 14; if (p.shield) { shield(g, x, 30, 54, p.shield); x += 92; }
      const tag = p.k === "exit" ? (p.shield ? ["方面", "FOR"] : ["出口", "EXIT"]) : null; if (tag) { fit(g, tag[0], x, 76, 130, 48, KJ, 700); fit(g, tag[1], x + 112, 76, 130, 36, RM, 700); } else { fit(g, p.dist, w - m, 82, 220, 62, RM, 700, "right"); }
      const ax = p.arrow === "r" ? w - 76 : 76, tx = p.arrow === "r" ? m + 4 : 146, ic = p.icon ? h * 0.25 : 0, tw = w - 146 - m - (ic ? ic + 18 : 0), cy = p.also ? h * 0.56 : h * 0.64; arrow(g, ax, h * 0.62, Math.min(h * 0.42, 116), p.arrow || "u");
      fit(g, p.jp, tx, cy - h * 0.02, tw, h * 0.215, KJ, 700); fit(g, p.en, tx, cy + h * 0.145, tw, h * 0.155, RM, 700); if (p.also) { fit(g, p.also.jp + "  " + p.also.en, tx, h * 0.90, w - 146 - m, h * 0.11, KJ, 700); }
      if (ic) icon(g, p.icon, (p.arrow === "r" ? w - 140 : w - m) - ic / 2, cy - h * 0.06, ic);
    } else if (p.k === "through") {
      shield(g, m, 30, 54, p.shield); arrow(g, w / 2, h - 62, 88, "u"); const n = p.list.length, y0 = n > 1 ? h * 0.30 : h * 0.36; if (p.icon) icon(g, p.icon, w - m - 36, 62, 74);
      p.list.forEach((q, i) => { const y = y0 + i * h * 0.235 + h * 0.10; if (n > 1) { const a = fit(g, q[0], m, y, w * 0.4, h * 0.165, KJ, 700); fit(g, q[1], m + a + 20, y, w - m * 2 - a - 20, h * 0.15, RM, 700); } else { fit(g, q[0], w / 2, y, w - m * 2, h * 0.22, KJ, 700, "center"); fit(g, q[1], w / 2, y + h * 0.15, w - m * 2, h * 0.15, RM, 700, "center"); } });
    } else if (p.k === "next") {
      const n = p.rows.length, rh = (h - 60) / n; if (p.shield) shield(g, w - m - 78, 24, 48, p.shield);
      p.rows.forEach((q, i) => { const y = 30 + rh * (i + 0.5), z = Math.min(rh * 0.5, 62); fit(g, q[0], m, y + z * 0.08, w * 0.51, z * 0.86, KJ, 700); fit(g, q[1], m, y + z * 0.72, w * 0.51, z * 0.64, RM, 700); fit(g, q[2], w - m - (i ? 0 : 0), y + z * (i || !p.shield ? 0.4 : 0.72), w * 0.34, z * 0.92, RM, 700, "right"); });
    } else if (p.k === "air") { const s = h * 0.56; icon(g, "plane", m + s / 2, h / 2, s); const x = m + s + 24; fit(g, p.jp, x, h * 0.44, w - x - m, h * 0.24, KJ, 700); fit(g, p.en, x, h * 0.62, w - x - m, h * 0.13, RM, 700); fit(g, p.dist, w - m, h * 0.87, w * 0.4, h * 0.2, RM, 700, "right"); }
    else if (p.k === "term") { icon(g, "plane", w - 82, 82, 84); fit(g, "T" + p.n, m, 150, 200, 150, RM, 700); fit(g, "第" + p.n + "ターミナル", m, h * 0.67, w - m * 2 - 120, h * 0.13, KJ, 700); fit(g, "Terminal " + p.n, m, h * 0.85, w - m * 2 - 120, h * 0.145, RM, 700); arrow(g, w - 82, h - 88, 110, p.arrow); }
    else if (p.k === "park") { const s = h * 0.42; rr(g, m, h * 0.13, s, s, 14); g.fill(); g.fillStyle = BLUE; fit(g, "P", m + s / 2, h * 0.13 + s * 0.86, s, s * 0.94, RM, 700, "center"); g.fillStyle = white; fit(g, p.jp, m + s + 26, h * 0.33, w - s - m * 2 - 26, h * 0.2, KJ, 700); fit(g, p.en, m + s + 26, h * 0.5, w - s - m * 2 - 26, h * 0.14, RM, 700); fit(g, p.p, w / 2, h * 0.85, w - m * 2 - (p.arrow ? 180 : 0), h * 0.24, KJ, 700, "center"); if (p.arrow) arrow(g, w - 80, h * 0.74, 96, p.arrow); }
    else if (p.k === "end") { fit(g, p.jp, w / 2, h * 0.5, w - m * 2, h * 0.24, KJ, 700, "center"); fit(g, p.en, w / 2, h * 0.74, w - m * 2, h * 0.16, RM, 700, "center"); }
    else if (p.k === "enter") { shield(g, m, 28, 50, p.shield); fit(g, "入口", m + 92, 72, 110, 46, KJ, 700); fit(g, "ENTRANCE", m + 196, 70, Math.min(w * 0.4, w - m * 2 - 196), 32, RM, 700); const r = p.arrow ? 110 : 0, x = p.arrow === "l" ? m + r : m, tw = w - m * 2 - r - (p.icon ? 74 : 0); if (p.arrow) arrow(g, p.arrow === "l" ? 84 : w - 84, h * 0.58, h * 0.36, p.arrow); if (p.icon) icon(g, p.icon, (p.arrow === "r" ? w - 150 : w - m) - 30, h * 0.5, 66); fit(g, p.name[0], x, h * 0.55, tw, h * 0.17, KJ, 700); fit(g, p.name[1], x, h * 0.72, w - m * 2 - r, h * 0.13, RM, 700); if (p.sub) fit(g, p.sub, w - m, h * 0.91, w * 0.6, h * 0.13, RM, 700, "right"); }
    else if (p.k === "fork") { shield(g, w / 2 - 36, 24, 50, p.shield); [[p.l, "L"], [p.r, "R"]].forEach(([q, a], i) => { const c = w * (i ? 0.75 : 0.25), t = w * 0.5 - m - 6; fit(g, q[0], c, h * 0.52, t - 10, h * 0.2, KJ, 700, "center"); fit(g, q[1], c, h * 0.67, t - 10, h * 0.135, RM, 700, "center"); arrow(g, c, h * 0.81, h * 0.22, a); }); g.fillRect(w / 2 - 2, h * 0.36, 4, h * 0.52); }
  }
  HW.paint = paint;
  const words = p => Object.values(p).map(v => typeof v === "string" ? v : v && typeof v === "object" && !v.p ? JSON.stringify(v) : "").join("");

  // ---- the few that are near enough to read ------------------------------------------------------------------------------------------------------------------------
  let pl = [];
  function pool() {
    pl.forEach(q => { q.tex.dispose(); q.m.material.dispose(); }); const lean = gfx.tier === "low" || (window.GPU_GUARD && GPU_GUARD.legacy), n = lean ? 8 : 16, W = lean ? 448 : 768, H = lean ? 256 : 448; pl = HW.pool = []; HW.reach = lean ? 380 : 620;
    for (let i = 0; i < n; i++) {
      const cv = document.createElement("canvas"); cv.width = W; cv.height = H; const tex = new THREE.CanvasTexture(cv); tex.encoding = THREE.sRGBEncoding; tex.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
      // retroreflective sheeting: it gives back the headlamps, so at night a sign is the one thing out there you can read
      const mt = gfx.high ? new THREE.MeshStandardMaterial({ map: tex, emissiveMap: tex, emissive: new THREE.Color(1, 1, 1), emissiveIntensity: 0, roughness: 0.55, metalness: 0 }) : new THREE.MeshLambertMaterial({ map: tex, emissiveMap: tex, emissive: new THREE.Color(1, 1, 1), emissiveIntensity: 0 });
      mt.defines = Object.assign(mt.defines || {}, { CLAY_OFF: 1 }); nightMats.push({ m: mt, gain: 0.62, floor: 0.04 });
      const m = new THREE.Mesh(SignShape.geo(1, 1), mt); m.visible = false; m.receiveShadow = true; m.userData.far = Infinity; HW.group.add(m); pl.push({ cv: cv, g: cv.getContext("2d"), tex: tex, m: m, f: null, ready: false, job: 0 });
    }
  }
  const _v = [];
  HW.tick = function () {
    if (!HW.on || !pl.length || !HW.faces || !HW.faces.length) return; HW.at = (HW.at + 1) % 12;
    const c = camera.position;
    if (HW.at === 0) {
      const R = HW.reach * (drive.car ? 1 : 0.8), R2 = R * R; _v.length = 0;
      for (const f of HW.faces) { const dx = c.x - f.x, dz = c.z - f.z, d = dx * dx + dz * dz; if (d > R2 || dx * Math.sin(f.yaw) + dz * Math.cos(f.yaw) < 0.5) continue; f.d = d / (f.w * f.h > 4 ? 1 : 0.08); _v.push(f); }
      _v.sort((a, b) => a.d - b.d); _v.length = Math.min(_v.length, pl.length); const want = new Set(_v);
      pl.forEach(q => { if (q.f && !want.has(q.f)) { q.f.on = false; q.f = null; q.m.visible = false; } });
      for (const f of _v) if (!f.on) { const q = pl.find(o => !o.f); if (!q) break; f.on = true; q.f = f; q.ready = false; q.m.visible = false; q.want = false; }
    }
    // one painted a frame, when its letters have arrived
    const q = pl.find(o => o.f && !o.ready); if (!q || (window.KONTO_PERF && KONTO_PERF.budget && HW.at % 2 && KONTO_PERF.budget("signs", 2) < 0.5)) return;
    const f = q.f; if (!f.fonts) { f.fonts = 1; const t = words(f.p), F = document.fonts; if (F && F.load) Promise.all([F.load('700 40px "Konto Sans"', t), F.load('700 40px "Konto Text"', t)]).then(() => { f.fonts = 2; }, () => { f.fonts = 2; }); else f.fonts = 2; }
    if (f.fonts < 2) { pl.push(pl.splice(pl.indexOf(q), 1)[0]); return; }
    paint(q.g, q.cv.width, q.cv.height, f.p); q.tex.needsUpdate = true; q.m.position.set(f.x, f.y, f.z); q.m.rotation.set(0, f.yaw, 0); q.m.geometry = f.p.k === "limit" ? SignShape.geo(f.w, f.h, 0, f.w / 2) : SignShape.geo(f.w, f.h, 0, corner(f.w, f.h)); q.m.visible = true; q.m.updateMatrixWorld(); q.ready = true;
  };
  // (photographs and tests: every sign in sight painted now)
  HW.settle = async function () { for (let i = 0, t = performance.now(); i < 24 || performance.now() - t < 9000; i++) { HW.tick(); if (i > 24 && !pl.some(q => q.f && !q.ready)) break; if (i % 10 === 9) await new Promise(r => setTimeout(r, 20)); } return pl.filter(q => q.ready).length; };

  HW.report = () => ({ lines: HW.lines.map(l => [l.key, Math.round(l.len), l.hw, l.high ? l.high.reduce((a, b) => a + b, 0) : 0]), signs: HW.signs.length, kinds: HW.signs.reduce((a, s) => { a[s.how] = (a[s.how] || 0) + 1; return a; }, {}), painted: pl.filter(q => q.ready).length, exits: HW.exits.map(e => e.no + " " + e.en + (e.also ? " + " + e.also.en : "") + " @" + Math.round(e.s)) });
})();
