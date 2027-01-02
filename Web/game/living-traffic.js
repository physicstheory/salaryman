// Living traffic: every car in Konto exists all the time.
//
// The traffic used to be a bubble. Cars were made out of nothing within 250 m of the player (as near as 34 m, in plain sight), thrown away
// again past 340 m, deleted when their road ran out, and not drawn at all past 45 to 170 m, so they winked out down every long street. Here
// the whole island has one population, made once with the map and never topped up or thinned out:
//
//   * The roads are a network. Where a lane ends, or passes the start of another, there is a short turning lane between the two, so a car that
//     comes to the end of its road turns into the next one; at a dead end it turns round. Nobody ever reaches a point where they stop existing.
//   * Near the player a car drives properly (lights, crossings, people, each other: trafficAhead and friends in konto.html). Further off it
//     keeps its place in its own queue on a cheap sum, in turns, a few lanes a frame. It is the same car either way: same lane, same colour.
//   * Every car within sight is drawn: the full model up close, and a copy of that same model boiled down to a few hundred triangles beyond,
//     out to where the streets themselves sink into the haze. Parked cars in their bays are drawn by the same hand.
//   * A car that has to come from somewhere (a patrol car, an ambulance, your Ryde) is a real one from the population, or joins the road where you
//     cannot see it happen; one that is finished with goes back into the traffic.
//
// Console: LIVING.report() for the numbers, LIVING.audit() for lanes that lead nowhere. Test: node Game/tools/living-traffic-test.mjs
"use strict";
(function () {
  const LT = window.LIVING = { ready: false, time: 0, near: [], far: [], stats: { made: 0, lost: 0, turns: 0, uturns: 0 } };
  const TAU = Math.PI * 2, wrapA = a => Math.atan2(Math.sin(a), Math.cos(a));
  const lean = () => typeof gfx === "object" && (gfx.tier === "low" || perf.potato);
  const activeR = () => (lean() ? 220 : 290) * (traffic.lean ? 0.8 : 1);
  LT.viewR = () => lean() ? 1000 : 1500;
  LT.parkR = () => lean() ? 600 : 900;

  // ---- the lanes the old traffic never had ---------------------------------------------------------------------------------------------------
  // A lane laid along a line of [x, y, z] points at their own heights, `off` metres to the left of travel.
  function laneAlong(src, off, loop, speed, extra) {
    const n = src.length, pts = [];
    for (let i = 0; i < n; i++) {
      const a = src[loop ? (i - 1 + n) % n : Math.max(0, i - 1)], b = src[loop ? (i + 1) % n : Math.min(n - 1, i + 1)];
      let dx = b[0] - a[0], dz = b[2] - a[2]; const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l;
      pts.push([src[i][0] + dz * off, src[i][1], src[i][2] - dx * off]);
    }
    if (loop) pts.push(pts[0].slice());
    return finish(Object.assign({ pts: pts, speed: speed, loop: !!loop, road: -1, wide: true, kerb: false, elevated: true }, extra || {}));
  }
  function finish(L) {
    const arc = [0], P = L.pts; for (let i = 1; i < P.length; i++) arc.push(arc[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][2] - P[i - 1][2]));
    L.arc = arc; L.length = arc[arc.length - 1]; return L;
  }
  // The coastal expressway round the island carried no traffic at all.
  LT.ringLanes = function (w) {
    const H = w.highway; if (!H || !H.pts || H.pts.length < 10) return [];
    const src = H.pts.map(p => [p[0], p[1] + 0.09, p[2]]), rev = src.slice().reverse(), out = [];
    HIGHWAYS.X(H.hw).centres.forEach((off, k) => { [src, rev].forEach((s, dir) => out.push(laneAlong(s, off, true, 24, { kind: "ring", key: "ring", dir: dir, k: k }))); });
    return out;
  };
  // The side streets: 170 km of them in the capital, nine to sixteen metres wide, painted and signalled, and not one car on any. Every
  // street with a footway gets a lane each way; the lanes too narrow for a footway are left to people and bicycles.
  LT.streetLanes = function (w) {
    if (/[?&]streetcars=0\b/.test(location.search)) return [];
    const out = [];
    w.cities.forEach((c, ci) => {
      const b = c.bounds, paved = (x, z) => !!b && x > b.x0 && x < b.x1 && z > b.z0 && z < b.z1;
      const roadY = (x, z) => { if (!paved(x, z)) return w.surfaceY(x, z); const o = w.overlayY ? w.overlayY(x, z) : null; return Math.max(w.sampleHeight(x, z) + CITY_LIFT, o === null || o === undefined ? -1e9 : o); };
      (c.streetPlan || []).forEach((L, li) => {
        if (!(L.fw > 0) || L.hw < 3) return;
        const off = L.hw >= 6 ? Math.min(L.hw * 0.42, 3.1) : L.hw * 0.48;
        L.runs.forEach((run, ri) => {
          const a = L.pt(run[0]), q = L.pt(run[1]), len = Math.hypot(q[0] - a[0], q[1] - a[1]); if (len < 45) return;
          const ux = (q[0] - a[0]) / len, uz = (q[1] - a[1]) / len, n = Math.max(3, Math.ceil(len / 6)), P = [];
          // what stands in the carriageway ends the street there, for both directions alike
          const shut = (x, z) => [-off - 1, -off, 0, off, off + 1].some(o => insideBuilding(x + uz * o, z - ux * o, 0.5));
          const put = () => {
            if (P.length >= 8) [0, 1].forEach(dir => { out.push(laneAlong(dir ? P.slice().reverse() : P.slice(), off, false, L.hw >= 6 ? 8.6 : L.hw >= 4.4 ? 7.2 : 5.6,
              { kind: "street", key: "st" + ci + ":" + li + ":" + ri + ":" + Math.round(P[0][0]), dir: dir, k: 0, kerb: true, elevated: false, wide: false, hw: L.hw, city: c.code || c.name })); });
            P.length = 0;
          };
          for (let i = 0; i <= n; i++) { const x = a[0] + ux * len * i / n, z = a[1] + uz * len * i / n; if (shut(x, z)) { put(); continue; } P.push([x, roadY(x, z) + 0.04, z]); }
          put();
        });
      });
    });
    return out;
  };
  // and neither did the airport's, which is built after the lanes are
  LT.addRoad = function (pts, speed, offs, key, oneway) {
    const rev = pts.slice().reverse();
    offs.forEach((off, k) => { (oneway ? [pts] : [pts, rev]).forEach((s, dir) => { traffic.lanes.push(laneAlong(s, off, false, speed, { kind: "express", key: key, dir: dir, k: k })); traffic.byLane.push([]); }); });
  };

  // a one-way loop (the kerbs of the airport), busier than an open road: dens cars a metre
  LT.addLoop = function (pts, speed, offs, key, dens) { offs.forEach((off, k) => { traffic.lanes.push(laneAlong(pts, off, true, speed, { kind: "loop", key: key, dir: 0, k: k, busy: dens })); traffic.byLane.push([]); }); };

  // ---- a place on a lane ------------------------------------------------------------------------------------------------------------------------
  const P0 = { x: 0, y: 0, z: 0, hx: 0, hz: 1 };
  function seg(lane, s) { let lo = 0, hi = lane.arc.length - 1; while (lo + 1 < hi) { const m = (lo + hi) >> 1; if (lane.arc[m] <= s) lo = m; else hi = m; } return lo; }
  function norm(lane, s) { return lane.loop ? ((s % lane.length) + lane.length) % lane.length : s < 0 ? 0 : s > lane.length ? lane.length : s; }
  function at(lane, s, out) {
    s = norm(lane, s); const i = seg(lane, s), a = lane.pts[i], b = lane.pts[i + 1], L = lane.arc[i + 1] - lane.arc[i] || 1e-6, t = (s - lane.arc[i]) / L;
    out = out || {}; out.x = a[0] + (b[0] - a[0]) * t; out.y = a[1] + (b[1] - a[1]) * t; out.z = a[2] + (b[2] - a[2]) * t; out.hx = (b[0] - a[0]) / L; out.hz = (b[2] - a[2]) / L; return out;
  }
  LT.at = at;

  // ---- the network -----------------------------------------------------------------------------------------------------------------------------------
  const LEAD = 11;
  // a smooth turn from one heading to another, as points; null when it is too tight, too sharp or has something standing in it
  function curve(a, b, loose) {
    const d = Math.hypot(b.x - a.x, b.z - a.z); if (d < 3 || d > 75) return null;
    const turn = Math.abs(wrapA(Math.atan2(b.hx, b.hz) - Math.atan2(a.hx, a.hz))); if (turn > (loose ? 2.75 : 2.15)) return null;
    const ahead = (b.x - a.x) * a.hx + (b.z - a.z) * a.hz; if (ahead < 0.5) return null;
    const c = d * (0.36 + 0.16 * turn / Math.PI), n = Math.max(6, Math.ceil(d / 2)), pts = []; let prev = null;
    for (let i = 0; i <= n; i++) {
      const t = i / n, u = 1 - t, k0 = u * u * u, k1 = 3 * u * u * t, k2 = 3 * u * t * t, k3 = t * t * t;
      const x = k0 * a.x + k1 * (a.x + a.hx * c) + k2 * (b.x - b.hx * c) + k3 * b.x, z = k0 * a.z + k1 * (a.z + a.hz * c) + k2 * (b.z - b.hz * c) + k3 * b.z, y = a.y + (b.y - a.y) * t;
      if (i && i < n && typeof insideBuilding === "function" && insideBuilding(x, z, 0.9, y + 0.5)) return null;
      if (pts.length > 1) { const q = pts[pts.length - 1], h = Math.atan2(x - q[0], z - q[2]); if (prev !== null && Math.abs(wrapA(h - prev)) > 0.62) return null; prev = h; }
      pts.push([x, y, z]);
    }
    return pts;
  }
  // the turning circle at the end of a road: out of one lane, round, and back down the other side
  function turnRound(a, b) {
    const mx = (a.x + b.x) / 2, mz = (a.z + b.z) / 2, r = Math.hypot(a.x - b.x, a.z - b.z) / 2; if (r < 0.9 || r > 16) return null;
    const pts = [], px = (a.x - mx) / r, pz = (a.z - mz) / r, rr = Math.max(r, 1), n = 12;
    for (let i = 0; i <= n; i++) { const t = i / n * Math.PI; pts.push([mx + px * r * Math.cos(t) + a.hx * rr * Math.sin(t), a.y + (b.y - a.y) * i / n, mz + pz * r * Math.cos(t) + a.hz * rr * Math.sin(t)]); }
    return pts;
  }
  function connect(pts, from, sFrom, to, sTo, kind) {
    const A = traffic.lanes[from], B = traffic.lanes[to];
    const L = finish({ pts: pts, speed: kind === "u" ? 3.2 : Math.max(5, Math.min(A.speed, B.speed, 7.5)), loop: false, road: -1, wide: A.wide && B.wide, kerb: false, elevated: !!(A.elevated || B.elevated), conn: kind || "turn", from: from, fromS: sFrom, to: to, toS: sTo });
    { const a = at(L, 0), b = at(L, L.length), t = wrapA(Math.atan2(b.hx, b.hz) - Math.atan2(a.hx, a.hz)); L.side = kind === "u" ? -1 : t > 0.45 ? 1 : t < -0.45 ? -1 : 0; }       // 1 left, -1 right: for the indicators
    traffic.lanes.push(L); traffic.byLane.push([]);
    return traffic.lanes.length - 1;
  }
  function urbanAt(x, z) { const c = typeof cityAt === "function" ? cityAt(x, z) : null; return c && c.footprint ? clamp01(c.footprint(x, z)) : 0; }
  // how many cars a metre of this lane should carry: nose to tail in the middle of Tōkonto, one now and then between the rice fields
  function density(l) {
    if (l.busy) return l.busy; if (l.kind === "ring") return 1 / 150; if (l.kind === "express") return 1 / 130;
    let u = 0; const n = l.kind === "street" ? 3 : 9, q = {}; for (let i = 0; i < n; i++) { at(l, l.length * (i + 0.5) / n, q); u += Math.pow(urbanAt(q.x, q.z), 0.55); }
    if (l.kind === "street") return (0.12 + 0.88 * u / n) / (l.hw >= 6 ? 32 : l.hw >= 4.4 ? 42 : 75);
    return (0.10 + 0.90 * u / n * (l.elevated ? 1.2 : 1.5)) / (l.elevated ? 48 : l.wide ? 40 : 46);
  }
  // At a crossroads with lights: left from the kerb lane into the kerb lane, right from the middle into the middle, giving way to what comes
  // the other way. Before, a car only ever turned where its road came to an end.
  function junctionTurns(passing, has) {
    LT.turnsMade = 0;
    for (const j of (typeof xing === "object" && xing.junctions) || []) {
      if (j.kind === "mouth") continue;
      const here = passing(j.x, world.surfaceY(j.x, j.z), j.z, j.kind === "street" ? 14 : 24, -1).map(c => {
        const l = traffic.lanes[c.li]; let s = c.s, bd = 1e9; for (let q = Math.max(0, c.s - 8); q <= Math.min(l.length, c.s + 8); q += 1) { const p = at(l, q), d = Math.hypot(p.x - j.x, p.z - j.z); if (d < bd) { bd = d; s = q; } }
        return { li: c.li, l: l, s: s, p: at(l, s) };
      }).filter(c => !c.l.elevated);
      for (const a of here) {
        const ya = Math.atan2(a.p.hx, a.p.hz); let l1 = 0, r1 = 0;
        for (const b of here) {
          if (a === b || has.has(a.li + ">" + b.li)) continue;
          const t = wrapA(Math.atan2(b.p.hx, b.p.hz) - ya); if (Math.abs(t) < 0.6 || Math.abs(t) > 2.2) continue;
          const left = t > 0; if (left ? !(a.l.kerb && b.l.kerb) || l1 : a.l.k !== 0 || b.l.k !== 0 || r1) continue;
          // where the two lanes cross
          const den = a.p.hx * b.p.hz - a.p.hz * b.p.hx; if (Math.abs(den) < 0.3) continue;
          const dx = b.p.x - a.p.x, dz = b.p.z - a.p.z, sa = a.s + (dx * b.p.hz - dz * b.p.hx) / den, sb = b.s + (dx * a.p.hz - dz * a.p.hx) / den;
          for (const lead of left ? [7.5, 10] : [9, 12]) {
            const sF = sa - lead, sT = sb + lead; if (!(a.l.loop || (sF > 3 && sF < a.l.length - LEAD - 4)) || !(b.l.loop || (sT > 3 && sT < b.l.length - LEAD - 2))) continue;
            const pts = curve(at(a.l, sF), at(b.l, sT)); if (!pts) continue;
            const ci = connect(pts, a.li, norm(a.l, sF), b.li, norm(b.l, sT)), L = traffic.lanes[ci]; has.add(a.li + ">" + b.li);
            if (!left) {       // what comes the other way, and where it would be met
              L.yields = []; for (const o of here) { if (Math.abs(wrapA(Math.atan2(o.p.hx, o.p.hz) - ya)) < 2.5) continue; let s = -1, bd = 2.6; for (let q = o.s - 16; q <= o.s + 16; q += 1.5) { const p = at(o.l, q); for (const m of pts) { const d = Math.hypot(m[0] - p.x, m[2] - p.z); if (d < bd) { bd = d; s = q; } } } if (s >= 0) L.yields.push({ li: o.li, s: s }); }
            }
            a.l.exits.push({ s: norm(a.l, sF), c: ci, li: b.li }); LT.turnsMade++; if (left) l1++; else r1++; break;
          }
        }
      }
    }
  }
  // is the way across clear of what is coming?
  function clearAcross(L, me) {
    for (const y of L.yields) { const l = traffic.lanes[y.li]; for (const i of traffic.byLane[y.li]) { const o = traffic.cars[i]; if (o === me) continue; let d = y.s - o.s; if (l.loop) { d = ((d % l.length) + l.length) % l.length; if (d > l.length / 2) d -= l.length; } if (d > -5 && d < 5 + o.v * 3.4) return false; } }
    return true;
  }
  LT.build = function (w) {
    LT.ready = false; const t0 = performance.now(), N = traffic.lanes.length, CELL = 30, grid = new Map();
    traffic.lanes.forEach((l, i) => { l.exits = []; l.ends = []; l.fed = 0; l.dens = density(l); });
    // every lane, every eight metres
    for (let li = 0; li < N; li++) { const l = traffic.lanes[li]; for (let s = 0; s <= l.length; s += 8) { const q = at(l, s), k = Math.floor(q.x / CELL) + "," + Math.floor(q.z / CELL); let g = grid.get(k); if (!g) grid.set(k, g = []); g.push([li, s, q.x, q.y, q.z]); } }
    // the lanes that pass a point, each at its nearest
    const passing = (x, y, z, R, not) => {
      const best = new Map(), r = Math.ceil(R / CELL), cx = Math.floor(x / CELL), cz = Math.floor(z / CELL);
      for (let i = cx - r; i <= cx + r; i++) for (let j = cz - r; j <= cz + r; j++) for (const e of grid.get(i + "," + j) || []) {
        if (e[0] === not || Math.abs(e[3] - y) > 2.6) continue; const d = Math.hypot(e[2] - x, e[4] - z), o = best.get(e[0]); if (d < R && (!o || d < o.d)) best.set(e[0], { li: e[0], s: e[1], d: d });
      }
      return [...best.values()].sort((a, b) => a.d - b.d);
    };
    const sameRoad = (a, b) => a.road >= 0 ? a.road === b.road && a.city === b.city : a.key !== undefined && a.key === b.key;
    const free = (l, s) => l.loop || (s > 2 && s < l.length - 2);
    // a turn has to come in before the place where the lane's own turns leave it: a car that came in past there was carried back to it in one step
    const enter = (l, s) => l.loop || (s > 2 && s < l.length - LEAD - 2);
    // a road joins a wide carriageway by its nearest lane, not by cutting across all three
    const wideOf = o => o.kind === "ring" || o.kind === "express" ? o.key + ":" + o.dir : null;
    // Where a side street meets an avenue there is no light for the avenue: it is left in and left out, by the lane next to the kerb. Nobody
    // cuts across four lanes of traffic.
    const yawAt = (l, s) => { const q = at(l, s); return Math.atan2(q.hx, q.hz); };
    const leftOnly = (a, sa, b, sb) => (a.kind === "street") === (b.kind === "street") || ((a.kind === "street" ? b : a).kerb && wrapA(yawAt(b, sb) - yawAt(a, sa)) > -0.35);
    const has = new Set();
    for (let li = 0; li < N; li++) {
      const l = traffic.lanes[li]; if (l.loop) continue;
      // where it ends: into whatever passes there
      const E = at(l, l.length), out = Math.min(LEAD, l.length * 0.25);
      let n = 0; const into1 = new Set(), from1 = new Set();
      for (const R of [34, 60]) { if (n) break; for (const c of passing(E.x, E.y, E.z, R, li)) {
        const o = traffic.lanes[c.li]; if (sameRoad(l, o) && o.dir !== l.dir || into1.has(wideOf(o)) || !leftOnly(l, l.length, o, c.s)) continue;
        for (const [x0, x1] of [[out, LEAD], [out, LEAD * 2], [Math.min(3, out), LEAD]]) {
          const sF = l.length - x0, sT = c.s + x1; if (!enter(o, sT)) continue;
          const pts = curve(at(l, sF), at(o, sT)); if (!pts) continue;
          l.ends.push({ s: sF, c: connect(pts, li, sF, c.li, norm(o, sT)), w: o.dens * o.speed }); has.add(li + ">" + c.li); if (wideOf(o)) into1.add(wideOf(o)); o.fed++; n++; break;
        }
        if (n >= 4) break;
      } }
      // where it starts: out of whatever passes there
      const S = at(l, 0); let f = 0;
      for (const c of passing(S.x, S.y, S.z, 34, li)) {
        const o = traffic.lanes[c.li]; if ((sameRoad(l, o) && o.dir !== l.dir) || has.has(c.li + ">" + li) || from1.has(wideOf(o)) || !leftOnly(o, c.s, l, 0)) continue;
        for (const [x0, x1] of [[LEAD, out], [LEAD * 2, out], [LEAD, Math.min(3, out)]]) {
          const sF = c.s - x0; if (!free(o, sF) || (!o.loop && o.length - sF < LEAD + 4)) continue;
          const pts = curve(at(o, sF), at(l, x1)); if (!pts) continue;
          o.exits.push({ s: norm(o, sF), c: connect(pts, c.li, norm(o, sF), li, x1), li: li }); if (wideOf(o)) from1.add(wideOf(o)); l.fed++; f++; break;
        }
        if (f >= 4) break;
      }
    }
    junctionTurns(passing, has);
    // a lane with no way on, or that nobody turns into: round the end of the road, from the other side
    for (let li = 0; li < N; li++) {
      const l = traffic.lanes[li]; if (l.loop) continue;
      const around = (from, to) => {                  // from the end of one to the start of the other
        const A = traffic.lanes[from], B = traffic.lanes[to];
        for (const back of [Math.min(9, A.length * 0.3), 3]) {
          const a = at(A, A.length - back), b = (() => { let q = null, bd = 1e9; for (let s = 0; s < Math.min(40, B.length * 0.4); s += 1) { const e = at(B, s), d = Math.abs((e.x - a.x) * a.hx + (e.z - a.z) * a.hz); if (d < bd) { bd = d; q = Object.assign(e, { s: s }); } } return q; })();
          const pts = turnRound(a, b); if (!pts) continue;
          A.ends.push({ s: A.length - back, c: connect(pts, from, A.length - back, to, b.s, "u"), w: B.dens * B.speed }); B.fed++; return true;
        }
        return false;
      };
      const other = (x, z, start) => { let b = -1, bd = 42; for (let k = 0; k < N; k++) { const o = traffic.lanes[k]; if (k === li || o.loop || !sameRoad(l, o) || o.dir === l.dir) continue; const q = at(o, start ? 0 : o.length), d = Math.hypot(q.x - x, q.z - z) + Math.abs(o.k - l.k) * 4; if (d < bd) { bd = d; b = k; } } return b; };
      if (!l.ends.length) { const E = at(l, l.length), k = other(E.x, E.z, true); if (k >= 0) around(li, k); }
      if (!l.fed) { const S = at(l, 0), k = other(S.x, S.z, false); if (k >= 0 && !has.has("u" + k + ">" + li)) { around(k, li); has.add("u" + k + ">" + li); } }
    }
    // still nothing: whatever lane is nearest, by whatever curve reaches it
    for (let li = 0; li < N; li++) {
      const l = traffic.lanes[li]; if (l.loop || l.ends.length) continue; const E = at(l, l.length);
      for (const c of passing(E.x, E.y, E.z, 90, li)) { const o = traffic.lanes[c.li]; for (const x0 of [8, 20, 35]) { const sF = l.length - Math.min(x0, l.length * 0.4); let pts = null, sT = 0; for (const x1 of [LEAD, 24, 40]) { sT = c.s + x1; if (enter(o, sT) && (pts = curve(at(l, sF), at(o, sT), true))) break; } if (pts) { l.ends.push({ s: sF, c: connect(pts, li, sF, c.li, norm(o, sT)), w: 1 }); o.fed++; break; } } if (l.ends.length) break; }
    }
    // How many turn off. Each side road takes from the roads past it as much as it carries, so the town does not empty into the country
    // over an hour of play, nor the other way about.
    const into = new Map(); for (let li = 0; li < N; li++) for (const e of traffic.lanes[li].exits) into.set(e.li, (into.get(e.li) || 0) + traffic.lanes[li].dens * traffic.lanes[li].speed);
    for (let li = 0; li < N; li++) {
      const l = traffic.lanes[li]; l.exits.sort((a, b) => a.s - b.s);
      l.exits.forEach(e => { const o = traffic.lanes[e.li]; e.p = Math.min(0.5, o.dens * o.speed / Math.max(1e-6, into.get(e.li))); });
      const sum = l.ends.reduce((a, e) => a + e.w, 0); l.ends.forEach(e => { e.w /= sum || 1; });
    }
    LT.main = N; LT.dead = []; for (let li = 0; li < N; li++) if (!traffic.lanes[li].loop && !traffic.lanes[li].ends.length) LT.dead.push(li);
    populate();
    traffic.lanes.forEach((l, i) => { l.share = l.conn ? undefined : traffic.byLane[i].length; });
    if (window.MANNERS) MANNERS.build();
    LT.ready = true; LT.cold = true;
    console.log("[Konto] living traffic: " + LT.stats.made + " cars on " + N + " lanes, " + (traffic.lanes.length - N) + " turns between them, " + LT.dead.length + " lanes with no way on (" + Math.round(performance.now() - t0) + " ms)");
  };

  // ---- the population --------------------------------------------------------------------------------------------------------------------------------------
  const pick = (list, r) => { for (const e of list) { r -= e[1]; if (r <= 0) return e[0]; } return list[list.length - 1][0]; };
  function dress(car) {
    const kind = CAR_KINDS[car.kind], pal = PAINT[kind.palette || "common"] || PAINT.common;
    car.colour = (kind.colour ? kind.colour : pal[(Math.random() * pal.length) | 0]).slice(); car.uv = [0, 0];
    if (kind.ads) car.uv[1] = adVOffset((Math.random() * ADS.length) | 0);
    else if (kind.marques && kind.marques.length > 1) { const a = badgeUV(kind.marques[0]), b = badgeUV(kind.marques[(Math.random() * kind.marques.length) | 0]); car.uv[0] = b.u0 - a.u0; car.uv[1] = b.v0 - a.v0; }
  }
  function fresh(ki) { const k = CAR_KINDS[ki]; return { kind: ki, lane: -1, s: 0, v: 0, half: k.L / 2, top: k.top, live: false, uv: [0, 0], colour: [1, 1, 1], pace: 0.86 + Math.random() * 0.2, t: 0, near: false, x: 0, z: 0 }; }
  function populate() {
    traffic.cars = []; traffic.byLane.forEach(l => { l.length = 0; }); LT.near = []; LT.far = []; LT.stats = { made: 0, lost: 0, turns: 0, uturns: 0 };
    const small = [], any = [];
    CAR_KINDS.forEach((k, i) => { if (k.dispatch || k.exotic || !(k.share > 0)) return; any.push([i, k.share]); if (!k.wide) small.push([i, k.share]); });
    const sA = any.reduce((a, e) => a + e[1], 0), sS = small.reduce((a, e) => a + e[1], 0), wide = [];
    for (let li = 0; li < LT.main; li++) {
      const l = traffic.lanes[li]; if (l.wide && l.length > 400) wide.push(li);
      for (const at of trafficSpawn(l)) put(pick(l.wide ? any : small, Math.random() * (l.wide ? sA : sS)), li, at);
    }
    // the exotics: one or two of each on the whole island, somewhere. You may go a long time without seeing one
    CAR_KINDS.forEach((k, i) => { if (!k.exotic || !wide.length) return; for (let n = 0; n < 2; n++) { const li = wide[(Math.random() * wide.length) | 0]; put(i, li, Math.random() * traffic.lanes[li].length * 0.9); } });
    // and a few cars nobody is driving, for when one is sent for
    CAR_KINDS.forEach((k, i) => { const n = k.dispatch ? 2 : /^(taxi|ryde|police)$/.test(k.name) ? 3 : 0; for (let j = 0; j < n; j++) traffic.cars.push(fresh(i)); });
    LT.stats.made = traffic.cars.reduce((a, c) => a + (c.live ? 1 : 0), 0);
  }
  function put(ki, li, s) {
    const car = fresh(ki), l = traffic.lanes[li], list = traffic.byLane[li];
    for (const o of list) { let d = Math.abs(traffic.cars[o].s - s); if (l.loop) d = Math.min(d, l.length - d); if (d < car.half + traffic.cars[o].half + 5) return null; }
    dress(car); car.v = Math.min(l.speed, car.top) * car.pace; traffic.cars.push(car); LT.join(traffic.cars.length - 1, li, s); return car;
  }

  // ---- on and off a lane ---------------------------------------------------------------------------------------------------------------------------------------
  // A lane's cars are kept in order along it. On a loop the distance goes on counting up lap after lap, so a car that joins is counted from the
  // car at the back of the queue.
  LT.leave = function (idx) { const car = traffic.cars[idx]; if (car.lane < 0) return; const l = traffic.byLane[car.lane], k = l ? l.indexOf(idx) : -1; if (k >= 0) l.splice(k, 1); };
  LT.join = function (idx, li, s) {
    const car = traffic.cars[idx], lane = traffic.lanes[li], list = traffic.byLane[li];
    if (lane.loop && list.length) { const b = traffic.cars[list[0]].s, L = lane.length; s = b + (((s - b) % L) + L) % L; }
    car.lane = li; car.s = s; car.live = true; car.t = LT.time; car.exit = null;
    let k = list.length; while (k > 0 && traffic.cars[list[k - 1]].s > s) k--; list.splice(k, 0, idx);
    LT.plan(car); return s;
  };
  // where it will turn off, or what it does at the end
  // How welcome a road is: each remembers how many cars it began with, and one that has more than its share is turned into less often, so the
  // town centres do not fill up over an evening while the country roads empty.
  const pull = li => { const l = traffic.lanes[li], have = traffic.byLane[li].length, want = l.share === undefined ? have : l.share; return Math.max(0.12, Math.min(3, Math.pow((want + 1) / (have + 1), 1.5))); };
  const pullOf = c => pull(traffic.lanes[c].to);
  LT.plan = function (car) {
    const l = traffic.lanes[car.lane]; car.exit = null;
    if (l.conn) { car.exit = { s: l.length, to: l.to, toS: l.toS, merge: true }; return; }
    const wide = CAR_KINDS[car.kind].wide, n = l.exits ? l.exits.length : 0, L = l.length, base = l.loop ? Math.floor(car.s / L) * L : 0;
    for (let lap = 0; lap < (l.loop ? 2 : 1); lap++) for (let i = 0; i < n; i++) { const e = l.exits[i], s = base + lap * L + e.s; if (s < car.s + 14 || s > car.s + L) continue; if (wide && !traffic.lanes[e.li].wide) continue; if (Math.random() < e.p * pullOf(e.c)) { car.exit = { s: s, to: e.c, toS: 0 }; return; } }
    if (l.loop) { car.exit = { s: car.s + L, replan: true }; return; }
    if (!l.ends || !l.ends.length) return;
    let sum = 0; for (const q of l.ends) sum += q.w * pullOf(q.c); let r = Math.random() * sum, e = l.ends[l.ends.length - 1]; for (const q of l.ends) { r -= q.w * pullOf(q.c); if (r <= 0) { e = q; break; } }
    if (wide) { const q = l.ends.find(o => traffic.lanes[traffic.lanes[o.c].to].wide); if (q && !traffic.lanes[traffic.lanes[e.c].to].wide) e = q; }
    car.exit = { s: e.s, to: e.c, toS: 0 };
  };
  // is there room where it wants to come in?
  function room(car, idx, hard) {
    const e = car.exit, lane = traffic.lanes[e.to], list = traffic.byLane[e.to], L = lane.length;
    for (let i = 0; i < list.length; i++) {
      const o = traffic.cars[list[i]]; if (o === car) continue;
      let d = o.s - e.toS; if (lane.loop) { d = ((d % L) + L) % L; if (d > L / 2) d -= L; }
      if (d >= 0 ? d < car.half + o.half + 1.5 : -d < car.half + o.half + 1.5 + (hard || !e.merge ? 0 : o.v * 1.3)) return false;
    }
    return true;
  }
  // The speed a car may do for the turn ahead of it (near the player). Waits at the line until there is a gap; after a while it pushes in.
  LT.limit = function (car, idx, limit, dt) {
    const e = car.exit; if (!e || e.replan || car.dispatch) return limit;
    const gap = e.s - car.s; if (gap > 60) return limit;
    const vc = e.merge ? Math.min(7, traffic.lanes[e.to].speed) : traffic.lanes[e.to].speed;
    limit = Math.min(limit, Math.sqrt(vc * vc + 2 * 2.6 * Math.max(0, gap)));
    const on = traffic.lanes[e.to];
    if (gap < 14 && (!room(car, idx, car.held > 10) || (on.yields && !(car.held > 14) && !clearAcross(on, car)))) { limit = Math.min(limit, gap < 0.6 ? 0 : Math.sqrt(2 * 3.5 * (gap - 0.5))); if (car.v < 0.4) car.held = (car.held || 0) + dt; }
    return limit;
  };
  // Over the line: on to the next lane. Returns true when the car changed lanes.
  LT.cross = function (car, idx) {
    const e = car.exit, lane = traffic.lanes[car.lane];
    if (!e) { if (!lane.loop && car.s > lane.length) { car.s = lane.length; car.v = 0; LT.plan(car); } return false; }
    if (car.s < e.s) return false;
    if (e.replan) { LT.plan(car); return false; }
    if (!room(car, idx, car.held > 10)) { car.s = e.s; car.v = 0; return false; }
    const over = Math.min(car.s - e.s, 3), from = car.lane, fs = e.s;
    LT.leave(idx); LT.join(idx, e.to, e.toS + over); car.was = { lane: from, s: fs, at: car.s - over }; car.held = 0;
    if (traffic.lanes[car.lane].conn) { LT.stats.turns++; if (traffic.lanes[car.lane].conn === "u") LT.stats.uturns++; }
    return true;
  };

  // ---- how it stands on the road ----------------------------------------------------------------------------------------------------------------------------------
  const _a = {}, _b = {}, _c = {};
  // the point `ds` metres along from the car, following the way it came and the way it is going over the joins between lanes
  function along(car, s, ds, out) {
    let lane = traffic.lanes[car.lane], q = s + ds; const e = car.exit;
    if (ds < 0 && car.was && q < car.was.at) { lane = traffic.lanes[car.was.lane]; q = car.was.s + (q - car.was.at); }
    else if (ds > 0 && e && !e.replan && q > e.s && s <= e.s) { lane = traffic.lanes[e.to]; q = e.toS + (q - e.s); }
    out.lane = lane; out.q = q; return at(lane, q, out);
  }
  // The height of the road under a place on a lane. Asking the world is slow (every kerb, deck and bridge is looked through), and the road
  // does not move, so each lane remembers what it was told, every two metres of it.
  const _g = {};
  const ask = (x, z) => Math.max(world.surfaceY(x, z) + 0.06, world.footY(x, z) + 0.02);
  function ground(p) {
    const lane = p.lane, n = Math.max(1, Math.ceil(lane.length / 2)); if (!lane.gy) lane.gy = new Float32Array(n + 1).fill(NaN);
    const u = Math.min(n, norm(lane, p.q) / lane.length * n), i = Math.min(n - 1, Math.floor(u)), t = u - i, G = lane.gy;
    for (let k = i; k <= i + 1; k++) if (G[k] !== G[k]) { at(lane, Math.min(lane.length - 0.001, k / n * lane.length), _g); G[k] = ask(_g.x, _g.z); }
    return G[i] + (G[i + 1] - G[i]) * t;
  }
  LT.pose = function (car, s, cheap) {
    if (s === undefined) s = car.s;
    const lane = traffic.lanes[car.lane], wb = Math.max(1.2, (car.half || 2) * 1.2) * 0.5, p = along(car, s, 0, _a), f = along(car, s, wb, _b), r = along(car, s, -wb, _c);
    const dx = f.x - r.x, dz = f.z - r.z, mx = (f.x + r.x) / 2, mz = (f.z + r.z) / 2, ok = dx * dx + dz * dz > 0.25, o = { x: p.x, y: p.y, z: p.z, yaw: Math.atan2(p.hx, p.hz), pitch: 0 };
    let fy = f.y, ry = r.y;
    if (ok) { o.x = mx + (p.x - mx) * 0.5; o.z = mz + (p.z - mz) * 0.5; o.yaw = Math.atan2(dx, dz); }
    if (!cheap && !lane.elevated) { o.y = ground(p); if (ok) { fy = ground(f); ry = ground(r); } }
    const side = LT.lean ? LT.lean(car, lane, s) : 0; if (side) { o.x += p.hz * side; o.z -= p.hx * side; }        // round a parked car, or in to the kerb
    if (ok) o.pitch = -Math.atan2(fy - ry, Math.sqrt(dx * dx + dz * dz));
    // joining the traffic from somewhere beside the lane: the difference is steered out over a few seconds
    if (car.off) { const t = (LT.time - car.off.t) / car.off.dur; if (t >= 1) car.off = null; else { const k = 1 - t * t * (3 - 2 * t); o.x += car.off.x * k; o.z += car.off.z * k; o.y = cheap ? o.y : Math.max(o.y, world.footY(o.x, o.z) + 0.02); o.yaw += car.off.yaw * k; } }
    return o;
  };

  // The near cars by where they are, in squares of 32 m, so that each looks only at those around it. Sorted once a frame.
  const squares = new Map(), found = [], SQ = 32;
  LT.sort = function () {
    if (squares.size > 4000) squares.clear(); else squares.forEach(l => { l.length = 0; });
    for (const i of LT.near) { const c = traffic.cars[i]; if (!c.live || !c.at) continue; const k = Math.floor(c.at.x / SQ) * 4096 + Math.floor(c.at.z / SQ); let l = squares.get(k); if (!l) squares.set(k, l = []); l.push(i); }
  };
  LT.around = function (x, z, R) {
    found.length = 0;
    for (let i = Math.floor((x - R) / SQ); i <= Math.floor((x + R) / SQ); i++) for (let j = Math.floor((z - R) / SQ); j <= Math.floor((z + R) / SQ); j++) { const l = squares.get(i * 4096 + j); if (l) for (const q of l) found.push(q); }
    return found;
  };
  // Out of sight nobody stops at a red light; the time it would have cost is taken off the speed instead. Without it cars would come into the
  // streets round the player faster than they leave, and wherever he stood would jam.
  function pace(lane) { if (lane.drag === undefined) lane.drag = 1 / (1 + (lane.xstops ? lane.xstops.length : 0) * 16 * lane.speed / Math.max(60, lane.length)); return lane.drag; }

  // ---- the far traffic -----------------------------------------------------------------------------------------------------------------------------------------------
  function advance(li) {
    const list = traffic.byLane[li]; if (!list.length) return;
    const lane = traffic.lanes[li];
    for (let k = list.length - 1; k >= 0; k--) {
      const idx = list[k]; if (idx === undefined) continue; const car = traffic.cars[idx]; if (car.near) continue;
      const dt = Math.min(2, LT.time - car.t); car.t = LT.time; if (dt <= 0) continue;
      let want = Math.min(lane.speed, car.top) * (car.pace || 1) * pace(lane); const e = car.exit;
      if (e && !e.replan && e.s - car.s < 30) want = Math.min(want, traffic.lanes[e.to].speed + Math.max(0, e.s - car.s) * 0.25);
      let to = car.s + want * dt;
      const wrap = k + 1 >= list.length && lane.loop && list.length > 1;
      if (k + 1 < list.length || wrap) { const o = traffic.cars[list[wrap ? 0 : k + 1]], lim = o.s + (wrap ? lane.length : 0) - o.half - car.half - 3.5; if (to > lim) to = Math.max(car.s, lim); }
      if (e && !e.replan && to >= e.s && !room(car, idx, car.held > 6)) { car.held = (car.held || 0) + dt; to = Math.max(car.s, Math.min(to, e.s - 0.1)); if (car.held > 25) { car.held = 11; to = e.s; } }
      car.v = (to - car.s) / dt; car.s = to;
      if (e && to >= e.s) { if (!LT.cross(car, idx)) { car.s = Math.min(car.s, e.s); } }
    }
  }
  let turn = 0;
  LT.nearSet = function () { return LT.near; };
  // Before the near cars move: who is near, and the rest of the island a few lanes at a time.
  LT.before = function (dt, me) {
    LT.time += dt;
    const R = activeR(), R2 = R * R, O2 = (R + 50) * (R + 50), N = traffic.lanes.length, moved = LT.me ? Math.hypot(me.x - LT.me.x, me.z - LT.me.z) : 1e9;
    LT.me = { x: me.x, z: me.z };
    const all = LT.cold || moved > 60; LT.cold = false;
    const cp = camera.position, V = LT.viewR(), V2 = V * V;
    let n = all ? N : Math.max(40, Math.ceil(N * Math.min(1, dt / 0.16)));
    if (n > N) n = N;
    const see = idx => {
      const car = traffic.cars[idx]; at(traffic.lanes[car.lane], car.s, P0); car.x = P0.x; car.z = P0.z;
      if (!car.near) { const d = (P0.x - me.x) ** 2 + (P0.z - me.z) ** 2; if (d < R2 || car.dispatch) { car.near = true; car.yawNow = undefined; if (LT.near.indexOf(idx) < 0) LT.near.push(idx); } }
      if (!car.near) { const d = (P0.x - cp.x) ** 2 + (P0.z - cp.z) ** 2; if (d < V2) { if (!car.seen) { car.seen = true; LT.far.push(idx); } } else car.seen = false; }
    };
    for (let q = 0; q < n; q++) { turn = (turn + 1) % N; const list = traffic.byLane[turn]; if (!list.length) continue; advance(turn); for (let k = 0; k < list.length; k++) see(list[k]); }
    // the near ones that have gone
    LT.near = LT.near.filter(idx => {
      const car = traffic.cars[idx]; if (!car.live) { car.near = false; car.at = null; return false; }
      if (car.dispatch || !car.at) return true;
      if ((car.at.x - me.x) ** 2 + (car.at.z - me.z) ** 2 < O2) return true;
      car.near = false; car.halt = null; car.t = LT.time; car.at = null; car.cap = undefined; if (!car.seen) { car.seen = true; LT.far.push(idx); } return false;
    });
    LT.far = LT.far.filter(idx => { const c = traffic.cars[idx]; if (c.live && !c.near && c.seen) return true; c.seen = false; return false; });
  };
  LT.whereFar = car => LT.pose(car, car.s + car.v * Math.min(0.4, LT.time - car.t), true);

  // ---- where you cannot see ----------------------------------------------------------------------------------------------------------------------------------------------
  // Whatever has to appear or go does it here: far off, or round a corner.
  LT.hidden = function (x, y, z) {
    const c = camera.position, dx = x - c.x, dz = z - c.z, d = Math.hypot(dx, dz); if (d > LT.viewR()) return true;
    for (const side of [-1, 1]) {             // both ends of the car have to be behind something
      const tx = x - dz / (d || 1) * 2.6 * side, tz = z + dx / (d || 1) * 2.6 * side; let shut = false;
      for (let t = 4; t < d - 3 && !shut; t += 3) { const k = t / d, px = c.x + (tx - c.x) * k, pz = c.z + (tz - c.z) * k, py = c.y + (y + 1.6 - c.y) * k; if (insideBuilding(px, pz, 0, py) || world.sampleHeight(px, pz) > py + 0.5) shut = true; }
      if (!shut) return false;
    }
    return true;
  };
  // the nearest stretch of road, for a car that is to join the traffic
  LT.nearest = function (x, y, z, R, yaw) {
    let best = null;
    for (let li = 0; li < LT.main; li++) {
      const l = traffic.lanes[li], P = l.pts;
      for (let i = 1; i < P.length; i++) { const a = P[i - 1], b = P[i]; if (Math.min(a[0], b[0]) - R > x || Math.max(a[0], b[0]) + R < x || Math.min(a[2], b[2]) - R > z || Math.max(a[2], b[2]) + R < z) continue;
        const sx = b[0] - a[0], sz = b[2] - a[2], L2 = sx * sx + sz * sz || 1, t = clamp(((x - a[0]) * sx + (z - a[2]) * sz) / L2, 0, 1), d = Math.hypot(a[0] + sx * t - x, a[2] + sz * t - z); if (d > R || Math.abs(a[1] + (b[1] - a[1]) * t - y) > 5) continue;
        const sc = d + (yaw === undefined ? 0 : Math.abs(wrapA(Math.atan2(sx, sz) - yaw)) * 9); if (!best || sc < best.sc) best = { li: li, s: l.arc[i - 1] + Math.sqrt(L2) * t, d: d, sc: sc, x: a[0] + sx * t, z: a[2] + sz * t }; }
    }
    return best;
  };
  // A car that has been driving free (a patrol car after a chase, an ambulance across a field) goes back into the traffic.
  LT.adopt = function (u, R) {
    const q = LT.nearest(u.pos.x, u.pos.y, u.pos.z, R || 24, u.yaw); if (!q || (traffic.lanes[q.li].exits === undefined)) return null;
    const list = traffic.byLane[q.li], half = CAR_KINDS[u.kind].L / 2, L = traffic.lanes[q.li];
    if (list.some(i => { let d = Math.abs(norm(L, traffic.cars[i].s) - q.s); return d < half + traffic.cars[i].half + 2; })) return null;
    let idx = traffic.cars.findIndex(c => c.kind === u.kind && !c.live && !c.dispatch); if (idx < 0) { traffic.cars.push(fresh(u.kind)); idx = traffic.cars.length - 1; }
    const car = traffic.cars[idx]; dress(car); if (u.colour) car.colour = u.colour.slice(); car.v = Math.max(0, u.v || 0); car.top = CAR_KINDS[u.kind].top; car.dispatch = null; car.was = null; car.off = null; car.livery = null;
    LT.join(idx, q.li, q.s); const p = LT.pose(car), dy = wrapA(u.yaw - p.yaw);
    car.off = { x: u.pos.x - p.x, z: u.pos.z - p.z, yaw: dy, t: LT.time, dur: 1.2 + q.d * 0.16 + Math.abs(dy) * 0.9 }; car.near = true; car.at = LT.pose(car); car.yawNow = car.at.yaw; if (LT.near.indexOf(idx) < 0) LT.near.push(idx); return car;
  };
  // Take one out of the traffic, to be driven some other way. Returns where it was.
  LT.take = function (idx) { const c = traffic.cars[idx]; LT.leave(idx); c.live = false; return c; };

  // ---- the same cars, far away -------------------------------------------------------------------------------------------------------------------------------------------------
  // Each kind's own model with its corners gathered on to a coarse grid: twelve centimetres for the middle distance, thirty for the far. One
  // draw call a kind, the paint tinted car by car and everything else its own colour.
  let mat = null;
  function material() {
    if (mat) return mat;
    mat = gfx.high ? new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.42, metalness: 0.12, envMap: gfx.env || null, envMapIntensity: 0.8 }) : new THREE.MeshLambertMaterial({ vertexColors: true });
    mat.name = "far-cars"; mat.side = THREE.DoubleSide;
    mat.onBeforeCompile = sh => {
      sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nattribute float aPaint;")
        .replace("#include <color_vertex>", "vColor = color;\n#ifdef USE_INSTANCING_COLOR\n  vColor *= mix(vec3(1.0), instanceColor, aPaint);\n#endif");
    };
    mat.customProgramCacheKey = () => "konto-far-cars";
    if (typeof bubbleFog === "function") bubbleFog(mat, "road");
    return mat;
  }
  const texMean = new Map();
  function texels(t) {
    if (texMean.has(t.uuid)) return texMean.get(t.uuid); let d = null;
    try { const c = document.createElement("canvas"); c.width = c.height = 64; const g = c.getContext("2d"); g.drawImage(t.image, 0, 0, 64, 64); d = g.getImageData(0, 0, 64, 64).data; } catch (e) { d = null; }
    texMean.set(t.uuid, d); return d;
  }
  function boil(holder, cell) {
    holder.updateMatrixWorld(true);
    const inv = new THREE.Matrix4().copy(holder.matrixWorld).invert(), M = new THREE.Matrix4(), v = new THREE.Vector3(), cells = new Map(), verts = new Map(), P = [], C = [], A = [], idx = [], seen = new Set(), skip = new Set([holder.userData.driver, holder.userData.rydeLivery]);
    const paint = holder.userData.paint;
    const walk = o => {
      if (skip.has(o)) return;
      if (o.isMesh && o.geometry && o.geometry.attributes.position) {
        const g = o.geometry, pos = g.attributes.position, uv = g.attributes.uv, vc = g.attributes.color, ix = g.index, mats = Array.isArray(o.material) ? o.material : [o.material], groups = mats.length > 1 && g.groups.length ? g.groups : [{ start: 0, count: ix ? ix.count : pos.count, materialIndex: 0 }];
        M.multiplyMatrices(inv, o.matrixWorld);
        const ck = new Int32Array(pos.count), keys = [];
        for (let i = 0; i < pos.count; i++) {
          v.fromBufferAttribute(pos, i).applyMatrix4(M);
          const k = Math.round(v.x / cell) + "," + Math.round(v.y / cell) + "," + Math.round(v.z / cell); let c = cells.get(k);
          if (!c) cells.set(k, c = { id: cells.size, x: 0, y: 0, z: 0, n: 0 }); c.x += v.x; c.y += v.y; c.z += v.z; c.n++; keys.push(c); ck[i] = c.id;
        }
        for (const gr of groups) {
          const m = mats[gr.materialIndex || 0]; if (!m || m.visible === false) continue;
          const isPaint = m === paint, glass = m === carMatCache.glass || (m.transparent && m.opacity < 0.8), tx = !isPaint && !glass && m.map && m.map.image ? texels(m.map) : null, base = m.color || { r: 0.5, g: 0.5, b: 0.5 };
          for (let i = gr.start; i + 2 < gr.start + gr.count; i += 3) {
            const a = ix ? ix.getX(i) : i, b = ix ? ix.getX(i + 1) : i + 1, c = ix ? ix.getX(i + 2) : i + 2;
            if (ck[a] === ck[b] || ck[b] === ck[c] || ck[a] === ck[c]) continue;
            const key3 = [ck[a], ck[b], ck[c]].sort((p, q) => p - q).join(); if (seen.has(key3)) continue; seen.add(key3);
            let r = base.r, gg = base.g, bb = base.b;
            if (isPaint) r = gg = bb = 1; else if (glass) { r = 0.015; gg = 0.02; bb = 0.028; }
            else { if (tx && uv) { const q = ((Math.floor((((uv.getY(a) % 1) + 1) % 1) * 63.9) * 64) + Math.floor((((uv.getX(a) % 1) + 1) % 1) * 63.9)) * 4, lin = x => Math.pow(x / 255, 2.2); r *= lin(tx[q]); gg *= lin(tx[q + 1]); bb *= lin(tx[q + 2]); } if (vc && m.vertexColors) { r *= vc.getX(a); gg *= vc.getY(a); bb *= vc.getZ(a); } }
            const cls = isPaint ? "p" : Math.round(Math.sqrt(r) * 7) + "." + Math.round(Math.sqrt(gg) * 7) + "." + Math.round(Math.sqrt(bb) * 7);
            for (const q of [a, b, c]) { const kk = ck[q] + "|" + cls; let n = verts.get(kk); if (n === undefined) { n = P.length; verts.set(kk, n); P.push(keys[q]); C.push(r, gg, bb); A.push(isPaint ? 1 : 0); } idx.push(n); }
          }
        }
      }
      o.children.forEach(walk);
    };
    walk(holder);
    const pos = new Float32Array(P.length * 3); P.forEach((c, i) => { pos[i * 3] = c.x / c.n; pos[i * 3 + 1] = c.y / c.n; pos[i * 3 + 2] = c.z / c.n; });
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(pos, 3)); g.setAttribute("color", new THREE.Float32BufferAttribute(C, 3)); g.setAttribute("aPaint", new THREE.Float32BufferAttribute(A, 1)); g.setIndex(idx); g.computeVertexNormals();
    return g;
  }
  // three sets of instances: the middle distance, the far, and the cars standing in their bays (which are written once and left)
  const sets = {};
  function meshFor(set, ki, n) {
    const S = sets[set] || (sets[set] = []); let m = S[ki];
    if (m && m.parent && m.userData.geo === LT.shape(ki, set) && m.instanceMatrix.count >= n) return m;
    const geo = LT.shape(ki, set); if (!geo) return null;
    const cap = Math.max(32, Math.ceil(n * 1.5)), o = new THREE.InstancedMesh(geo, material(), cap);
    o.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3).fill(1), 3); o.instanceMatrix.setUsage(THREE.DynamicDrawUsage); o.frustumCulled = false; o.castShadow = false; o.receiveShadow = set !== "far" && set !== "tiny"; o.userData.geo = geo; o.userData.farCars = true; o.count = 0;
    if (m) { o.instanceMatrix.array.set(m.instanceMatrix.array.subarray(0, Math.min(m.count, cap) * 16)); o.instanceColor.array.set(m.instanceColor.array.subarray(0, Math.min(m.count, cap) * 3)); o.count = m.count; if (m.parent) m.parent.remove(m); m.dispose && m.dispose(); }
    (LT.root || scene).add(o); S[ki] = o; return o;
  }
  const shapes = {};
  LT.shape = function (ki, set) {
    const pool = traffic.pool[ki]; if (!pool || !pool.items.length) return null; const fine = set === "mid" || set === "bayMid", tiny = set === "bayTiny" || set === "tiny", k = ki + (fine ? "m" : tiny ? "t" : "f");
    if (shapes[k] && shapes[k].pool === pool) return shapes[k].geo;
    if (LT.budget <= 0) return shapes[k] ? shapes[k].geo : null;
    const t0 = performance.now(), big = CAR_KINDS[ki].L > 5.5 ? 1.5 : TWO_WHEELERS[CAR_KINDS[ki].body] ? 0.55 : 1;
    shapes[k] = { pool: pool, geo: boil(pool.items[0], (fine ? 0.12 : tiny ? 0.55 : 0.30) * big) }; LT.budget -= performance.now() - t0; return shapes[k].geo;
  };
  LT.budget = 12;
  // all of them while the loading screen or the title is up, one at a time, so none is made in the middle of a drive
  LT.prewarm = function () { const jobs = []; CAR_KINDS.forEach((k, i) => { jobs.push([i, "mid"], [i, "far"], [i, "tiny"]); }); const go = () => { const j = jobs.shift(); if (!j) return; LT.budget = 12; try { LT.shape(j[0], j[1]); } catch (e) { console.warn("[Konto] far car:", e); } setTimeout(go, 15); }; go(); };
  const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _s = new THREE.Vector3(1, 1, 1);
  const count = {};
  LT.begin = function () { LT.budget = 12; ["mid", "far", "tiny"].forEach(s => { count[s] = new Array(CAR_KINDS.length).fill(0); }); LT.drawn = { model: 0, mid: 0, far: 0, tiny: 0 }; };
  LT.draw = function (ki, x, y, z, yaw, pitch, roll, colour, d, set) {
    set = set || (d < (lean() ? 110 : 190) ? "mid" : d < (lean() ? 260 : 450) ? "far" : "tiny");      // (past there a car is a dozen pixels: a few dozen triangles do, for the thousands there are)
    const c = count[set] || (count[set] = new Array(CAR_KINDS.length).fill(0)), i = c[ki], o = meshFor(set, ki, i + 1); if (!o) return false;
    _e.set(pitch || 0, yaw, roll || 0, "YXZ"); _q.setFromEuler(_e); _p.set(x, y, z); _m.compose(_p, _q, _s); o.setMatrixAt(i, _m);
    const k = i * 3, A = o.instanceColor.array; A[k] = colour[0]; A[k + 1] = colour[1]; A[k + 2] = colour[2]; c[ki] = i + 1; if (LT.drawn && LT.drawn[set] !== undefined) LT.drawn[set]++; return true;
  };
  LT.end = function (which) { (which || ["mid", "far", "tiny"]).forEach(s => { (sets[s] || []).forEach((o, ki) => { if (!o) return; o.count = count[s][ki]; o.visible = o.count > 0; if (o.count) { o.instanceMatrix.updateRange.count = o.count * 16; o.instanceMatrix.needsUpdate = true; o.instanceColor.updateRange.count = o.count * 3; o.instanceColor.needsUpdate = true; } }); }); };
  let turnF = 0, lastT = 0;
  LT.drawFar = function () {
    const c = camera.position, step = Math.min(0.1, Math.max(0, LT.time - lastT)); lastT = LT.time; turnF++;
    camera.getWorldDirection(_p); const vx = _p.x, vz = _p.z;
    for (const idx of LT.far) {
      const car = traffic.cars[idx], ex = car.x - c.x, ez = car.z - c.z, e2 = ex * ex + ez * ez, e = Math.sqrt(e2);
      let p = car.fx;
      if (e > 420) {       // past there, where the lane is and which way it runs is all anyone can see
        if (p && p.far && p.n === turnF - 1 && p.lane === car.lane && (idx + turnF) & 3) { p.x += p.hx * car.v * step; p.z += p.hz * car.v * step; }       // straight on for three frames, looked up on the fourth
        else { const o = along(car, car.s + car.v * Math.min(0.4, LT.time - car.t), 0, _a); p = p || {}; p.x = o.x; p.y = o.y; p.z = o.z; p.hx = o.hx; p.hz = o.hz; p.yaw = Math.atan2(o.hx, o.hz); p.pitch = 0; p.far = true; p.lane = car.lane; car.fx = p; } p.n = turnF;
        if (ex * vx + ez * vz < -0.35 * e) continue;       // well behind the camera
      } else car.fx = p = LT.whereFar(car);
      LT.draw(car.kind, p.x, p.y, p.z, p.yaw, p.pitch, 0, car.colour, Math.hypot(p.x - c.x, p.y - c.y, p.z - c.z)); }
  };
  // The bays. Which car stands in one never changes: it is worked out from the bay.
  const KERB = ["kei", "hatch", "sedan", "suv", "keivan", "onebox", "hatch", "sedan"], DECK = ["kei", "hatch", "sedan", "suv", "saloon", "sedan", "hatch", "onebox", "sports", "kei", "saloon", "suv"];
  LT.bayCar = function (b) {
    if (b.car) return b.car;
    const EX = CAR_KINDS.filter(k => k.exotic).map(k => k.name), name = b.garage ? (b.kind < 0.012 ? EX[Math.floor(b.kind * 99991) % EX.length] : b.kind < 0.035 ? "super" : DECK[Math.floor(b.kind * 7919) % DECK.length]) : KERB[Math.floor(b.kind * KERB.length) % KERB.length];
    const ki = CAR_KINDS.findIndex(k => k.name === name); if (ki < 0) return null;
    const kind = CAR_KINDS[ki], pal = PAINT[kind.palette || "common"] || PAINT.common;
    return (b.car = { kind: ki, y: b.y !== undefined ? b.y : world.footY(b.x, b.z) + 0.04, colour: (kind.colour || pal[Math.floor(b.kind * 997) % pal.length]).slice() });
  };
  LT.drawBays = function () {
    if (!LT.ready) return; const c = camera.position, R = LT.parkR(), R2 = R * R, near = lean() ? 70 : 140; LT.budget = 12;
    ["bayMid", "bayFar", "bayTiny"].forEach(s => { count[s] = new Array(CAR_KINDS.length).fill(0); }); let n = 0;
    for (const b of parking.bays) { if (!b.occ || b.spawned) continue; const d2 = (b.x - c.x) ** 2 + (b.z - c.z) ** 2; if (d2 > R2) continue; const q = LT.bayCar(b); if (!q) continue; LT.draw(q.kind, b.x, q.y, b.z, b.yaw, 0, 0, q.colour, 0, d2 < near * near ? "bayMid" : d2 < 32400 ? "bayFar" : "bayTiny"); n++; }      // (the airport's parks alone hold thousands: past 180 m a car is a few dozen triangles)
    LT.end(["bayMid", "bayFar", "bayTiny"]); LT.bays = n;
  };
  LT.reset = function () { Object.keys(sets).forEach(k => { sets[k].forEach(o => { if (o && o.parent) o.parent.remove(o); }); delete sets[k]; }); Object.keys(shapes).forEach(k => { shapes[k].geo.dispose(); delete shapes[k]; }); mat = null; };

  // ---- what there is to know ------------------------------------------------------------------------------------------------------------------------------------------------------------
  LT.report = function () {
    const live = traffic.cars.filter(c => c.live).length, tris = {}; Object.keys(shapes).forEach(k => { const ki = parseInt(k, 10); tris[CAR_KINDS[ki].name + (k.endsWith("m") ? " mid" : k.endsWith("t") ? " tiny" : " far")] = shapes[k].geo.index.count / 3; });
    return { cars: live, made: LT.stats.made, near: LT.near.length, farDrawn: LT.far.length, bays: LT.bays || 0, turns: LT.stats.turns, uturns: LT.stats.uturns, dead: LT.dead.length, lanes: LT.main, drawn: LT.drawn, tris: tris };
  };
  LT.audit = function () { return LT.dead.map(li => { const l = traffic.lanes[li], e = at(l, l.length); return { lane: li, road: l.road, key: l.key, length: Math.round(l.length), at: [Math.round(e.x), Math.round(e.y), Math.round(e.z)] }; }); };
})();
