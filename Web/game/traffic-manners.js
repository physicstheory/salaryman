// Traffic manners: what makes a street of cars look driven and not run on rails. (Duncan, 2027-01-02: "make the city feel bustling and dense
// and realistic traffic".) The cars and their roads are living-traffic.js; this is how the ones near you behave.
//
//   lanes      on a road with more than one lane each way a car stuck behind a slower one, or behind a bus at its stop, signals, waits for a
//              gap and pulls out; a car that wants to turn off gets into the lane it turns from
//   parked     cars in the kerb lane steer round whatever stands in the parking bays (they used to drive through it)
//   the kerb   buses call at the bus stops; taxis, Rydes and delivery vans pull in now and then with their hazard lights on
//   lights     brake lights, indicators and hazards
//
// Console: MANNERS.report(). Off: ?manners=0 (lanes, kerb and lights; steering round parked cars stays).
"use strict";
(function () {
  const LT = window.LIVING; if (!LT) return;
  const M = window.MANNERS = { on: !/[?&]manners=0\b/.test(location.search), stats: { changes: 0, buses: 0, pullins: 0 } };
  const wrapA = a => Math.atan2(Math.sin(a), Math.cos(a)), ease = t => t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t);
  const on = (l, s) => l.loop ? ((s % l.length) + l.length) % l.length : s;

  // ---- once, when the roads are laid -----------------------------------------------------------------------------------------------------------
  // the nearest place on a lane to a point, looked for near `hint` if there is one
  function project(l, x, z, hint, R) {
    let best = -1, bd = 1e9; const P = l.pts;
    for (let i = 1; i < P.length; i++) {
      if (hint !== undefined) { let d = Math.abs(l.arc[i] - hint); if (l.loop) d = Math.min(d, l.length - d); if (d > R + (l.arc[i] - l.arc[i - 1])) continue; }
      const a = P[i - 1], b = P[i], sx = b[0] - a[0], sz = b[2] - a[2], L2 = sx * sx + sz * sz || 1, t = Math.max(0, Math.min(1, ((x - a[0]) * sx + (z - a[2]) * sz) / L2)), d = Math.hypot(a[0] + sx * t - x, a[2] + sz * t - z);
      if (d < bd) { bd = d; best = l.arc[i - 1] + Math.sqrt(L2) * t; }
    }
    return { s: best, d: bd };
  }
  const SHIFT = 1.35, RAMP = 13;
  M.build = function () {
    const main = LT.main, beside = new Map(), cells = new Map(), C = 40;
    for (let li = 0; li < main; li++) {
      const l = traffic.lanes[li]; l.dodge = null; l.bus = null; l.left = l.right = -1;
      if (l.kind !== "street") beside.set((l.road >= 0 ? l.city + ":" + l.road : l.key) + "|" + l.dir + "|" + l.k + "|" + Math.round(l.pts[0][0] / 60), li);
      if (l.kerb && l.kind !== "street" && !l.elevated) for (let i = 1; i < l.pts.length; i++) { const a = l.pts[i - 1], b = l.pts[i], n = Math.ceil(Math.hypot(b[0] - a[0], b[2] - a[2]) / C); for (let k = 0; k <= n; k++) { const key = Math.floor((a[0] + (b[0] - a[0]) * k / n) / C) + "," + Math.floor((a[2] + (b[2] - a[2]) * k / n) / C); (cells.get(key) || cells.set(key, new Set()).get(key)).add(li); } }
    }
    // the lanes side by side (a lane in pieces is matched piece by piece, by the ground it covers)
    const roads = new Map();
    for (let li = 0; li < main; li++) { const l = traffic.lanes[li]; if (l.kind === "street") continue; const k = (l.road >= 0 ? l.city + ":" + l.road : l.key) + "|" + l.dir; (roads.get(k) || roads.set(k, []).get(k)).push(li); }
    roads.forEach(list => list.forEach(li => { const l = traffic.lanes[li], m = LT.at(l, l.length / 2); list.forEach(lj => { const o = traffic.lanes[lj]; if (Math.abs(o.k - l.k) !== 1) return; if (project(o, m.x, m.z).d > 6) return; if (o.k > l.k) l.left = lj; else l.right = lj; }); }));
    const kerbNear = (x, z, R) => {
      let best = null; const seen = new Set();
      for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) (cells.get((Math.floor(x / C) + i) + "," + (Math.floor(z / C) + j)) || []).forEach(li => { if (seen.has(li)) return; seen.add(li); const q = project(traffic.lanes[li], x, z); if (q.d < R && (!best || q.d < best.d)) best = { li: li, s: q.s, d: q.d }; });
      return best;
    };
    let bays = 0, stops = 0;
    for (const b of parking.bays) { if (b.garage || !b.occ) continue; const q = kerbNear(b.x, b.z, 2.3); if (!q) continue; const l = traffic.lanes[q.li]; (l.dodge || (l.dodge = [])).push([q.s - 3.5, q.s + 3.5]); bays++; }
    world.cities.forEach(c => ((c.furniture && c.furniture.stops) || []).forEach(p => { const q = kerbNear(p[0], p[2], 9); if (!q) return; const l = traffic.lanes[q.li]; (l.bus || (l.bus = [])).push(q.s); stops++; }));
    for (let li = 0; li < main; li++) {
      const l = traffic.lanes[li]; if (l.bus) l.bus.sort((a, b) => a - b); if (!l.dodge) continue;
      l.dodge.sort((a, b) => a[0] - b[0]); const out = []; l.dodge.forEach(d => { const o = out[out.length - 1]; if (o && d[0] - o[1] < RAMP * 2.4) o[1] = Math.max(o[1], d[1]); else out.push(d.slice()); }); l.dodge = out;
    }
    M.stats.bays = bays; M.stats.stops = stops;
  };
  // how far to the left of the lane's middle a car runs, here
  LT.lean = function (car, lane, s) {
    let o = car.tuck || 0; const D = lane.dodge; if (!D) return o;
    const q = on(lane, s); let lo = 0, hi = D.length - 1; while (lo < hi) { const m = (lo + hi) >> 1; if (D[m][1] + RAMP < q) lo = m + 1; else hi = m; }
    const d = D[lo], k = q < d[0] ? ease(1 - (d[0] - q) / RAMP) : q > d[1] ? ease(1 - (q - d[1]) / RAMP) : 1;
    return o * (1 - k) - SHIFT * k;
  };

  // ---- every frame, for a car near you ----------------------------------------------------------------------------------------------------------
  const VAN = /^(taxi|ryde|keivan|onebox|truck)$/, BUS = /^bus$/;
  // is there room beside it? 1 when it can go now
  function gapIn(li, car, at_) {
    const l = traffic.lanes[li], hint = on(traffic.lanes[car.lane], car.s) * l.length / traffic.lanes[car.lane].length, q = project(l, at_.x, at_.z, hint, 120); if (q.s < 0 || q.d > 5.5 || q.d < 1.5) return null;
    if (!l.loop && (q.s < 12 || q.s > l.length - 40)) return null;
    for (const i of traffic.byLane[li]) {
      const o = traffic.cars[i]; let d = on(l, o.s) - q.s; if (l.loop) { if (d > l.length / 2) d -= l.length; else if (d < -l.length / 2) d += l.length; }
      const body = car.half + o.half;
      if (d >= 0 ? d < body + 4 + Math.max(0, car.v - o.v) * 2.2 : -d < body + 5 + Math.max(0, o.v - car.v) * 2.6 + o.v * 0.5) return null;
    }
    return q;
  }
  const clearAhead = (lane, s, back, fwd) => !(lane.xstops || []).some(x => { let d = x.s - s; if (lane.loop) { d = ((d % lane.length) + lane.length) % lane.length; if (d > lane.length / 2) d -= lane.length; } return d > -back && d < fwd; });
  // The speed it may do for the kerb. Called after the lights and the turn ahead have had their say.
  M.limit = function (car, idx, lane, limit, lead, dt) {
    if (!M.on || car.dispatch || car.hailed || lane.conn) { car.halt = null; if (car.tuck) car.tuck = Math.max(0, car.tuck - dt); return limit; }
    const name = CAR_KINDS[car.kind].name, h = car.halt;
    // who stops
    if (!h && lane.kerb && lane.kind !== "street" && !lane.elevated && !(car.noHalt > LT.time)) {
      const s = on(lane, car.s), ex = car.exit && !car.exit.replan ? car.exit.s - car.s : 1e9;
      if (BUS.test(name) && lane.bus) { for (const b of lane.bus) { let d = b - s; if (lane.loop && d < -5) d += lane.length; if (d > 6 && d < 55 && ex > d + 12) { car.halt = { s: car.s + d, secs: 9 + Math.random() * 9, bus: true }; M.stats.buses++; break; } } }
      else if (lane.right >= 0 && VAN.test(name) && Math.random() < dt / 70 && ex > 70 && clearAhead(lane, s + 30, 30, 32) && !(lane.dodge || []).some(d => d[0] - RAMP < s + 36 && d[1] + RAMP > s + 24)) { car.halt = { s: car.s + 30, secs: 12 + Math.random() * 30 }; M.stats.pullins++; }
      if (!car.halt) car.noHalt = LT.time + (BUS.test(name) ? 0.5 : 0);
    }
    if (h) {
      const gap = h.s - car.s;
      car.tuck = Math.min(h.bus ? 0.55 : 1.0, Math.max(0, (car.tuck || 0) + (gap < 16 && h.secs > 0 ? 1 : 0) * car.v * 0.11 * dt * 1.6));
      if (gap < 0.8 && car.v < 0.4) { h.secs -= dt; if (h.secs <= 0) { car.halt = null; car.noHalt = LT.time + 45; car.out = LT.time + 4; } }
      if (car.halt) limit = Math.min(limit, gap <= 0.4 ? 0 : Math.sqrt(2 * 1.7 * (gap - 0.3)));
    } else if (car.tuck) car.tuck = Math.max(0, car.tuck - car.v * 0.09 * dt * 1.4);
    // and who goes round
    if (!car.halt && !car.off && (lane.left >= 0 || lane.right >= 0) && car.at) {
      const free = Math.min(lane.speed, car.top), e = car.exit && !car.exit.replan ? car.exit : null, toExit = e ? e.s - car.s : 1e9;
      let want = -1;
      if (toExit > 45 && lead) {
        const gap = (lead.s + (lead.s < car.s && lane.loop ? lane.length : 0)) - lead.half - car.s - car.half, slow = lead.halt || lead.crash > 0 || (lead.v < free * 0.62 && (lead.v > 1.5 || lead.tuck));
        if (slow && gap < 12 + car.v * 2.4 && gap > 2.2) { car.fret = (car.fret || 0) + dt; if (car.fret > (lead.halt ? 0.6 : 2.2)) want = lane.right >= 0 ? lane.right : lane.left; } else car.fret = 0;
      } else car.fret = 0;
      if (want < 0 && lane.right >= 0 && Math.random() < dt / 45 && toExit > 90 && car.v > 5) want = lane.right;                  // some just like the outside lane
      if (want < 0 && lane.left >= 0 && Math.random() < dt / 30 && toExit > 90 && car.v > 5) want = lane.left;                     // and go back in when it is clear
      if (want >= 0) {
        car.sig = want === lane.left ? 1 : -1; car.sigT = LT.time + 1.2;
        if (CAR_KINDS[car.kind].wide && !traffic.lanes[want].wide) want = -1;
        if (want >= 0 && car.v > 0.6 && !(car.cap < 1)) {
          const q = gapIn(want, car, car.at);
          if (q && clearAhead(traffic.lanes[want], q.s, 12, 10)) {
            const from = { x: car.at.x, z: car.at.z, yaw: car.yawNow }, v = car.v;
            LT.leave(idx); LT.join(idx, want, q.s); car.was = null; car.fret = 0;
            const p = LT.pose(car, undefined, true); car.off = { x: from.x - p.x, z: from.z - p.z, yaw: 0, t: LT.time, dur: 2.2 + 9 / Math.max(4, v) };
            car.sigT = LT.time + car.off.dur * 0.7; M.stats.changes++; return Math.max(limit, Math.min(v, free));
          }
        }
      }
    }
    return limit;
  };

  // ---- lights ---------------------------------------------------------------------------------------------------------------------------------------
  let lamps = null;
  function make(root) {
    const c = document.createElement("canvas"); c.width = c.height = 64; const g = c.getContext("2d"), gr = g.createRadialGradient(32, 32, 2, 32, 32, 31);
    gr.addColorStop(0, "rgba(255,255,255,1)"); gr.addColorStop(0.34, "rgba(255,255,255,0.95)"); gr.addColorStop(0.5, "rgba(255,255,255,0.32)"); gr.addColorStop(1, "rgba(255,255,255,0)"); g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
    const tex = new THREE.CanvasTexture(c), mk = (r, gg, b, s) => {
      const m = new THREE.MeshBasicMaterial({ map: tex, color: new THREE.Color(r, gg, b), transparent: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false });
      const o = new THREE.InstancedMesh(new THREE.PlaneGeometry(s * 1.5, s), m, 420); o.count = 0; o.frustumCulled = false; o.renderOrder = 6; o.instanceMatrix.setUsage(THREE.DynamicDrawUsage); o.name = "car-lamps"; root.add(o); return o;
    };
    return { root: root, brake: mk(1, 0.07, 0.04, 0.27), side: mk(1, 0.5, 0.05, 0.24) };
  }
  const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _s = new THREE.Vector3(1, 1, 1);
  function put(o, car, across, along_, up) {
    if (o.count >= o.instanceMatrix.count) return; const a = car.at, y = car.yawNow === undefined ? a.yaw : car.yawNow, sy = Math.sin(y), cy = Math.cos(y);
    _p.set(a.x + sy * along_ + cy * across, a.y + up - Math.sin(a.pitch || 0) * along_, a.z + cy * along_ - sy * across); _e.set(a.pitch || 0, y, 0, "YXZ"); _q.setFromEuler(_e); _m.compose(_p, _q, _s); o.setMatrixAt(o.count++, _m);
  }
  // where the back and the front of this kind of car really are at the height of its lamps (the models are not all as long as the catalogue says)
  const ends = [];
  function endsOf(ki, up, w) {
    if (ends[ki]) return ends[ki]; const k = CAR_KINDS[ki], g = LT.shape(ki, "mid"), e = [-(k.L * 0.5 + 0.03), k.L * 0.5 + 0.02]; if (!g) return e;
    const P = g.attributes.position; let lo = 1e9, hi = -1e9; for (let i = 0; i < P.count; i++) { if (Math.abs(P.getY(i) - up) > 0.22 || Math.abs(Math.abs(P.getX(i)) - w) > 0.24) continue; const z = P.getZ(i); if (z < lo) lo = z; if (z > hi) hi = z; }
    if (lo < -0.5 && hi > 0.5) { e[0] = lo - 0.035; e[1] = hi + 0.035; } return (ends[ki] = e);
  }
  M.lights = function (dt) {
    if (!M.on || !LT.root) return; if (!lamps || lamps.root !== LT.root || !lamps.brake.parent) lamps = make(LT.root);
    lamps.brake.count = lamps.side.count = 0; const c = camera.position, R2 = 130 * 130, blink = (LT.time * 1.45) % 1 < 0.55;
    for (const i of LT.near) {
      const car = traffic.cars[i]; if (!car.live || !car.at) continue;
      const dv = (car.v - (car.v0 === undefined ? car.v : car.v0)) / Math.max(dt, 0.001); car.v0 = car.v; car.brk = Math.max(dv < -0.9 || car.v < 0.25 ? 0.35 : 0, (car.brk || 0) - dt);       // (held on for a moment, so it does not flicker)
      if ((car.at.x - c.x) ** 2 + (car.at.z - c.z) ** 2 > R2) continue;
      const k = CAR_KINDS[car.kind], two = TWO_WHEELERS[k.body], up = Math.max(0.42, Math.min(0.95, k.H * 0.40)), w = two ? 0 : k.W * 0.5 - 0.2, E = endsOf(car.kind, up, w), back = E[0];
      if (car.brk > 0) { put(lamps.brake, car, w, back, up); if (!two) put(lamps.brake, car, -w, back, up); }
      if (!blink || two) continue;
      const lane = traffic.lanes[car.lane]; let sig = 0;
      if (car.halt && !car.halt.bus && car.halt.s - car.s < 14) sig = 2; else if (car.halt && car.halt.s - car.s < 22) sig = 1; else if (car.out > LT.time) sig = -1;
      else if (lane.conn) sig = lane.side; else if (car.sigT > LT.time) sig = car.sig;
      else if (car.exit && !car.exit.replan && car.exit.s - car.s < 32) { const t = traffic.lanes[car.exit.to]; sig = t.side || 0; }
      if (sig) for (const d of sig === 2 ? [1, -1] : [sig]) { put(lamps.side, car, d * (w + 0.06), back, up); put(lamps.side, car, d * (w + 0.06), E[1], up); }
    }
    [lamps.brake, lamps.side].forEach(o => { o.visible = o.count > 0; o.instanceMatrix.needsUpdate = true; });
  };
  M.report = () => Object.assign({ halted: LT.near.filter(i => traffic.cars[i].halt).length, moving: LT.near.filter(i => traffic.cars[i].v > 1).length, near: LT.near.length, brakes: lamps ? lamps.brake.count : 0, signals: lamps ? lamps.side.count : 0 }, M.stats);
})();
