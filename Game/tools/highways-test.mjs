// The expressways (Web/game/highways.js), over the whole map. Checks that
//   1. the coastal road and the airport road are three lanes each way, with no bend too tight and no hill too steep
//   2. the airport interchange joins up: every way on and off, for the cars too, and its slip roads lie on the roads they meet
//   3. a car is held up by the road in every lane of every one of them, and by nothing else
//   4. there are plenty of signs, none over nothing, none in a lane, none hidden in another; each exit is signed from both directions, with the right distance
//   5. the barriers stop a car at the edge and at the median, and leave the openings open
//   PLAYWRIGHT=<path to playwright/index.js> node Game/tools/highways-test.mjs
// Pass a folder a running Game/tools/repl.mjs is listening on to use that game instead of booting another.
import fs from "fs";
import os from "os";
import path from "path";
import { spawn } from "child_process";
import { fileURLToPath } from "url";
const here = path.dirname(fileURLToPath(import.meta.url)), given = process.argv[2], DIR = given || fs.mkdtempSync(path.join(os.tmpdir(), "highways-"));
const wait = ms => new Promise(r => setTimeout(r, ms));
const game = given ? null : spawn(process.execPath, [path.join(here, "repl.mjs"), DIR], { stdio: "inherit", env: { ...process.env, VW: "480", VH: "270" } });
for (let i = 0; i < 600 && !fs.existsSync(path.join(DIR, "state")); i++) await wait(1000);
async function ask(fn) {
  const src = fn.toString(), out = path.join(DIR, "out.json"), tmp = path.join(DIR, "cmd.tmp");
  fs.rmSync(out, { force: true }); fs.writeFileSync(tmp, src.slice(src.indexOf("{") + 1, src.lastIndexOf("}"))); fs.renameSync(tmp, path.join(DIR, "cmd.js"));
  for (let i = 0; i < 480; i++) { if (fs.existsSync(out)) return JSON.parse(fs.readFileSync(out, "utf8")); await wait(250); }
  return { error: "no answer" };
}
let bad = 0;
const check = (ok, what, more) => { console.log((ok ? "  ok    " : "  FAIL  ") + what); if (!ok) { bad++; if (more !== undefined) console.log("        " + JSON.stringify(more).slice(0, 1200)); } };

// ---- 1. the lines
const g = await ask(() => {
  const bend = L => { let m = [1e9]; const n = L.n, at = i => L.pts[L.loop ? (i + n) % n : i]; for (let i = L.loop ? 0 : 3; i < (L.loop ? n : n - 3); i++) { const a = at(i - 3), b = at(i), c = at(i + 3), u = Math.hypot(b[0] - a[0], b[2] - a[2]), v = Math.hypot(c[0] - b[0], c[2] - b[2]), t = Math.atan2(c[0] - b[0], c[2] - b[2]) - Math.atan2(b[0] - a[0], b[2] - a[2]), w = Math.abs(Math.atan2(Math.sin(t), Math.cos(t))); if (w > 1e-5 && (u + v) / 2 / w < m[0]) m = [Math.round((u + v) / 2 / w), Math.round(b[0]), Math.round(b[2])]; } return m; };
  const hill = L => { let m = 0; for (let i = 0; i < L.segs; i++) m = Math.max(m, Math.abs(L.pts[(i + 1) % L.n][1] - L.pts[i][1]) / Math.max(1, L.cum[i + 1] - L.cum[i])); return +m.toFixed(3); };
  return { lines: HIGHWAYS.lines.map(L => ({ key: L.key, hw: L.hw, lanes: L.oneway ? 1 : HIGHWAYS.X(L.hw).n, km: +(L.len / 1000).toFixed(1), bend: bend(L), hill: hill(L) })) };
});
const ring = g.lines && g.lines.find(l => l.key === "ring"), air = g.lines && g.lines.find(l => l.key === "air"), ramps = (g.lines || []).filter(l => /^ramp/.test(l.key));
check(ring && air && ring.hw >= 16 && air.hw >= 16 && ring.lanes === 3 && air.lanes === 3, "the coastal road and the airport road are three lanes each way, " + (ring ? ring.hw * 2 : "?") + " m across", g);
check(ring && air && ring.bend[0] >= 110 && air.bend[0] >= 130, "no bend on them is too tight", [ring, air]);
check(ring && air && ring.hill <= 0.08 && air.hill <= 0.06 && ramps.every(r => r.hill < 0.09 && r.bend[0] > 22), "no hill on them is too steep, and the slip roads can be driven", g.lines);
check(ramps.length === 8, "the airport interchange has all eight ways on and off", ramps);

// ---- 2. the interchange, as the cars see it
const j = await ask(() => {
  // from a lane of each road towards the crossing, where can a car get to?
  const R = HIGHWAYS.lines, out = { ends: [], step: 0 };
  // (the loops begin and end at the crossing, where both roads are near: the one it is on is the one it runs along)
  const on = (p, u) => { let b = null; for (const L of R) { if (L.oneway) continue; for (let i = 0; i < L.segs; i++) { const d = Math.hypot(L.pts[i][0] - p[0], L.pts[i][2] - p[2]); if (d > 32) continue; const t = L.tan(i), c = t[0] * u[0] + t[1] * u[1]; if (!b || Math.abs(c) - d / 90 > b[0]) b = [Math.abs(c) - d / 90, L.key + (c > 0 ? 1 : -1)]; } } return b ? b[1] : "nothing"; };
  R.filter(L => L.oneway).forEach(L => out.ends.push(on(L.pts[0], L.tan(1)) + ">" + on(L.pts[L.n - 1], L.tan(L.n - 2))));
  // where a slip road lies on a big one, the two are at one height
  R.filter(L => L.oneway).forEach(L => { for (let s = 0; s < L.len; s += 4) { const p = L.at(s), h = R.filter(o => !o.oneway).map(o => { let m = null; for (let i = 0; i < o.segs; i++) { const a = o.pts[i], b = o.pts[(i + 1) % o.n], dx = b[0] - a[0], dz = b[2] - a[2], l = dx * dx + dz * dz, t = ((p.x - a[0]) * dx + (p.z - a[2]) * dz) / l; if (t < 0 || t > 1) continue; const d = Math.hypot(a[0] + dx * t - p.x, a[2] + dz * t - p.z); if (d < o.hw + L.hw) m = Math.abs(a[1] + (b[1] - a[1]) * t - p.y); } return m; }).filter(v => v !== null && v < 4); h.forEach(v => { if (v > out.step) { out.step = +v.toFixed(2); out.at = [L.key, Math.round(s)]; } }); } });
  return out;
});
check(j.ends && new Set(j.ends).size === 8 && j.ends.every(e => { const m = /^(ring|air)(-?1)>(ring|air)(-?1)$/.exec(e); return m && m[1] !== m[3]; }), "each goes from one road to the other, a different way", j);
check(j.step !== undefined && j.step < 0.3, "where a slip road meets a big one they are at one height (" + j.step + " m at worst)", j);

// ---- 3. the road underneath
const floor = await ask(() => {
  const miss = []; let n = 0;
  for (const L of HIGHWAYS.lines) { const c = L.oneway ? [0] : HIGHWAYS.X(L.hw).centres.flatMap(v => [v, -v]); for (let s = 3; s < L.len - 3; s += 9) { const q = L.at(s); for (const o of c) { const x = q.x - q.t[1] * o, z = q.z + q.t[0] * o, y = world.surfaceY(x, z, q.y + 0.5); n++; if (Math.abs(y - q.y) > 0.4) miss.push([L.key, Math.round(s), o, +(y - q.y).toFixed(2)]); } } }
  // and the ground does not come up through it, nor does it stand in the way of a country road that leads to it
  const mud = []; for (const L of HIGHWAYS.lines) for (let s = 5; s < L.len - 5; s += 12) { const q = L.at(s); for (const o of [-0.95, -0.5, 0, 0.5, 0.95]) { const x = q.x - q.t[1] * o * L.hw, z = q.z + q.t[0] * o * L.hw, h = world.sampleHeight(x, z); if (h > q.y + 0.02) mud.push([L.key, Math.round(s), o, +(h - q.y).toFixed(2)]); } }
  const dip = []; world.links.forEach(k => { if (!(k.hwyAt >= 0)) return; const P = k.road.pts, e = P[P.length - 1]; for (let i = P.length - 1; i > 0; i--) { if (Math.hypot(P[i][0] - e[0], P[i][2] - e[2]) > 45) break; for (const t of [0, 0.5]) { const x = P[i][0] + (P[i - 1][0] - P[i][0]) * t, z = P[i][2] + (P[i - 1][2] - P[i][2]) * t, y = P[i][1] + (P[i - 1][1] - P[i][1]) * t, h = world.sampleHeight(x, z); if (h > y + 0.05) dip.push([k.road.name, k.hwyAt, Math.round(Math.hypot(x - e[0], z - e[2])), +(h - y).toFixed(2)]); } } });
  return { n, miss: miss.length, missed: miss.slice(0, 12), mud: mud.length, mudAt: mud.sort((a, b) => b[3] - a[3]).slice(0, 12), dip: dip.length, dipAt: dip.sort((a, b) => b[3] - a[3]).slice(0, 12) };
});
check(floor.miss === 0, "there is road under every lane (" + floor.n + " places)", floor);
check(floor.mud === 0, "the ground never comes up through it", floor.mudAt || floor);
check(floor.dip === 0, "nor through the last of a country road that leads to it", floor.dipAt || floor);

// ---- 4. the signs
const s = await ask(() => {
  const S = HIGHWAYS.signs, out = { n: S.length, by: {}, perKm: {}, lost: [], twice: [], wrong: [], gap: 0 };
  S.forEach(q => { out.by[q.how] = (out.by[q.how] || 0) + 1; });
  for (const L of HIGHWAYS.lines.filter(l => !l.oneway)) for (const d of [1, -1]) { const l = S.filter(q => q.line === L && q.dir === d && q.how !== "post").map(q => q.s).sort((a, b) => a - b); out.perKm[L.key + d] = +(l.length / L.len * 1000).toFixed(1); for (let i = 0; i < l.length; i++) { const e = i + 1 < l.length ? l[i + 1] - l[i] : L.loop ? l[0] + L.len - l[i] : 0; if (e > out.gap) { out.gap = Math.round(e); out.gapAt = [L.key, d, Math.round(l[i])]; } if (e > 0 && e < 40) out.twice.push([L.key, d, Math.round(l[i])]); } }
  // every exit by both directions
  const R = HIGHWAYS.lines.find(l => l.key === "ring");
  HIGHWAYS.exits.forEach(e => { for (const d of [1, -1]) { const l = S.filter(q => q.line === R && q.dir === d && q.panels.some(p => p.no === e.no && (p.k === "exit" || p.k === "ahead"))); if (!l.length) out.lost.push([e.no, e.en, d]);
    l.forEach(q => q.panels.forEach(p => { if (p.k !== "ahead" || p.no !== e.no) return; const real = (((e.s - q.s) * d) % R.len + R.len) % R.len, m = /([\d.]+) (k?m)/.exec(p.dist), said = m ? +m[1] * (m[2] === "km" ? 1000 : 1) : -1; if (Math.abs(real - said) > 480) out.wrong.push([e.en, d, p.dist, Math.round(real)]); })); } });
  // none in a lane: where the faces hang, nothing lower than five metres over the road
  out.low = HIGHWAYS.faces.filter(f => { const u = HIGHWAYS.under(f.x, f.z, f.y - f.h / 2); if (!u) return false; return Math.abs(u[2]) < u[0].hw - 0.3 && f.y - f.h / 2 < u[3] + 4.9 && f.y > u[3]; }).map(f => [f.p.k, Math.round(f.x), Math.round(f.z)]).slice(0, 10);
  out.inside = HIGHWAYS.faces.filter(f => insideBuilding(f.x, f.z, 0) && f.y < 12).length; return out;
});
check(s.n > 300 && s.by && s.by.over >= 50, s.n + " signs, " + (s.by && s.by.over) + " of them over the road", s);
check(s.lost && !s.lost.length, "every exit is signed from both directions", s.lost || s);
check(s.wrong && !s.wrong.length, "and the distances on them are right", s.wrong || s);
check(s.gap > 0 && s.gap < 4200, "never more than " + (s.gap / 1000).toFixed(1) + " km without one", s);
check(s.low && !s.low.length && !s.inside && !s.twice.length, "none in a lane, in a building or on top of another", s);

// ---- 5. the barriers
const b = await ask(() => {
  const L = HIGHWAYS.lines.find(l => l.key === "ring"), out = { edge: 0, mid: 0, through: [], open: 0 }; if (!HIGHWAYS.hold) return out;
  // a car driven at the edge and then at the median, at sixty places
  const drive1 = (s, from, to) => { const q = L.at(s), c = { pos: new THREE.Vector3(), speed: 18, yaw: 0 }, put = o => { c.pos.set(q.x - q.t[1] * o, q.y, q.z + q.t[0] * o); }; c._hwy = null; put(from); HIGHWAYS.hold(c, 0.9); let o = from; for (let k = 0; k < 60; k++) { o += Math.sign(to - from) * 0.4; put(o); HIGHWAYS.hold(c, 0.9); const lat = (c.pos.x - q.x) * -q.t[1] + (c.pos.z - q.z) * q.t[0]; if (Math.abs(lat - o) > 0.01) return lat; if (Math.sign(to - o) !== Math.sign(to - from)) break; } return null; };
  let n = 0; for (let i = 20; i < L.segs - 20; i += Math.floor(L.segs / 60)) { const k1 = L.gap[1][i] || L.gap[1][i + 1], m1 = L.mid[i] || L.mid[i + 1], s0 = L.cum[i] + 1; n++;
    const e = drive1(s0, 11, 20), m = drive1(s0, 5, -3); if (k1) out.open += e === null ? 1 : 0; else if (e !== null && Math.abs(e) < L.hw) out.edge++; else out.through.push(["edge", i, e]); if (m1) out.open += m === null ? 1 : 0; else if (m !== null && m > 0) out.mid++; else out.through.push(["median", i, m]); }
  out.n = n; return out;
});
check(b.n && !b.through.length && b.edge > 30 && b.mid > 30, "the barriers hold a car at the edge and at the median", b);

// ---- 6. the same with the game's own driving: a car steered off the road at speed, and one sent through each lane of a toll plaza
const d = await ask(async () => {
  setTitle(false); title.on = false; title.started = true; story.step = "free"; cut.active = false; setPaused(false); setMode("walk"); player.placed = true; window.present = () => {};
  const L = HIGHWAYS.lines.find(l => l.key === "ring"), out = { held: 0, n: 0, lost: [], toll: [] }, S = world.cities[0].scramble.at, put = (x, z) => placeSeiko(new THREE.Vector3(x, world.surfaceY(x, z), z));
  put(S[0] + 12, S[1] + 12); for (let i = 0; i < 60; i++) { clock += 1 / 30; updateTraffic(1 / 30, player.pos); }
  const idx = LIVING.near.find(i => { const c = traffic.cars[i]; return c.live && c.at && !c.dispatch && /sedan|taxi|kei|hatch|coupe|wagon|suv/i.test(CAR_KINDS[c.kind].name); }) ?? LIVING.near.find(i => traffic.cars[i].live && traffic.cars[i].at); put(traffic.cars[idx].at.x + 2, traffic.cars[idx].at.z); window.LAWFUL && (LAWFUL.on = false); enterCar(idx, true); window.LAWFUL && (LAWFUL.on = true);   // (the driving is what is tested: whose car it is does not matter)
  const c = drive.car; if (!c) return { error: "no car" };
  const set = (x, y, z, yaw, v) => { c.pos.set(x, y + 0.1, z); c.yaw = yaw; c.speed = v; if (c.vel) { if (c.vel.isVector2) c.vel.set(Math.sin(yaw) * v, Math.cos(yaw) * v); else if (c.vel.isVector3) c.vel.set(Math.sin(yaw) * v, 0, Math.cos(yaw) * v); } c._hwy = null; };
  for (const i of [300, 900, 1500, 2200, 2800]) { let k = i; while (L.gap[0][k] || L.gap[1][k] || L.mid[k] || L.gap[0][k + 4] || L.mid[k + 4]) k++; const q = L.at(L.cum[k]); out.n++; const lf = [q.t[1], -q.t[0]], o = 9; set(q.x + lf[0] * o, q.y, q.z + lf[1] * o, Math.atan2(q.t[0] + lf[0] * 0.35, q.t[1] + lf[1] * 0.35), 26);
    let far = 0; for (let s = 0; s < 50; s++) { tick(0.033); const u = HIGHWAYS.under(c.pos.x, c.pos.z, c.pos.y); far = Math.max(far, u ? Math.abs(u[2]) : 99); } if (far < L.hw) out.held++; else out.lost.push([k, +far.toFixed(1), c.pos.y - q.y]); }
  const t = tolls.list[0]; wallet.toll = Object.assign(wallet.toll || {}, { active: true, bal: 20000 });
  for (const l of t.lanes) { const along = l.dir !== undefined ? l.dir : 1, x0 = l.x; for (const way of [1, -1]) { const yw = Math.atan2(t.dir[0] * way, t.dir[1] * way), at = [t.x + t.dir[1] * x0 - t.dir[0] * 45 * way, t.z - t.dir[0] * x0 - t.dir[1] * 45 * way]; const u = HIGHWAYS.under(at[0], at[1], t.y); if (!u) continue; const tn = u[0].tan(u[1]), onLeft = u[2] * (tn[0] * t.dir[0] * way + tn[1] * t.dir[1] * way > 0 ? 1 : -1) < 0; if (!onLeft) continue;
      t.paid = false; t.hold = 0; const b0 = wallet.toll.bal; set(at[0], t.y, at[1], yw, 11); let past = false; for (let s = 0; s < 420 && !past; s++) { c.speed = Math.max(c.speed, l.kind === "etc" ? 9 : 0); if (l.kind !== "etc" && t.paid) c.speed = Math.max(c.speed, 6); tick(0.033); past = ((c.pos.x - t.x) * t.dir[0] + (c.pos.z - t.z) * t.dir[1]) * way > 12; } out.toll.push([l.kind, way, past, b0 - wallet.toll.bal]); } }
  leaveCar(); return out;
});
check(d.n && d.held === d.n, "a car steered off at ninety is turned back by the rail", d);
check(d.toll && d.toll.length === 6 && d.toll.filter(t => t[0] === "etc").every(t => t[2] && t[3] > 0), "the toll plaza lets a car with a card through every fast lane, and charges it", d);

console.log(bad ? bad + " failed" : "all passed");
if (game) { fs.writeFileSync(path.join(DIR, "cmd.js"), "quit"); await wait(1500); game.kill(); }
process.exit(bad ? 1 : 0);
