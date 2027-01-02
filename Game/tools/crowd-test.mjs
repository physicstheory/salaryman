// The crowd (Web/game/crowd.js), in a running game, about a minute after it has booted. Checks that the streets fill, by the hour; that nobody
// walks in the road or through a wall; that nobody appears or vanishes in front of you; and that the real figure takes over where the drawn one stood.
//   PLAYWRIGHT=<path to playwright/index.js> node Game/tools/crowd-test.mjs [folder a running repl.mjs is listening on]
import fs from "fs";
import os from "os";
import path from "path";
import { spawn } from "child_process";
import { fileURLToPath } from "url";
const here = path.dirname(fileURLToPath(import.meta.url)), given = process.argv[2], DIR = given || fs.mkdtempSync(path.join(os.tmpdir(), "crowd-")), wait = ms => new Promise(r => setTimeout(r, ms));
const game = given ? null : spawn(process.execPath, [path.join(here, "repl.mjs"), DIR], { stdio: "inherit", env: { ...process.env, VW: "480", VH: "270", TIER: process.env.TIER || "high" } });
for (let i = 0; i < 600 && !fs.existsSync(path.join(DIR, "state")); i++) await wait(1000);
async function ask(fn) {
  const src = fn.toString(), out = path.join(DIR, "out.json"), tmp = path.join(DIR, "cmd.tmp");
  fs.rmSync(out, { force: true }); fs.writeFileSync(tmp, src.slice(src.indexOf("{") + 1, src.lastIndexOf("}"))); fs.renameSync(tmp, path.join(DIR, "cmd.js"));
  for (let i = 0; i < 800; i++) { if (fs.existsSync(out)) return JSON.parse(fs.readFileSync(out, "utf8")); await wait(250); }
  return { error: "no answer" };
}
let bad = 0; const check = (ok, what, more) => { console.log((ok ? "  ok    " : "  FAIL  ") + what); if (!ok) { bad++; console.log("        " + JSON.stringify(more).slice(0, 700)); } };

const a = await ask(async () => {
  window.present = () => {}; setTitle(false); title.started = true; player.placed = true; setMode("walk"); const hour = h => { clock = (((h * 60 - TIME.startMin) % 1440 + 1440) % 1440) / TIME.rate; };
  const S = world.cities[0].scramble.at, go = (x, z) => placeSeiko(new THREE.Vector3(x, world.surfaceY(x, z), z)); go(S[0] + 14, S[1] + 14);
  let g = 0; while (!pedNet.ready && g++ < 9000) pedNetTick(); for (let w = 0; w < 120 && pplLib.ready.length < 15; w++) { pedsTick(0.03); await new Promise(r => setTimeout(r, 500)); }
  hour(18); CROWD.settle(4000); const out = { looks: CROWD.looks.length, cap: 0 }, ms = [], look = () => { const c = { road: 0, wall: 0, high: 0, n: 0 }; CROWD.list.forEach(p => { if (p.door || p.state === "flee") return; c.n++; if (!p.crossing && xingRoadAt(p.x, p.z, -0.3)) c.road++; if (insideBuilding(p.x, p.z, 0)) c.wall++; if (Math.abs(p.y - world.footY(p.x, p.z)) > 0.35) c.high++; }); return c; };
  const place = p => [p.x, p.z]; let was = new Map(); const lost = [], came = [], jump = []; let met = 0, apart = 0;
  const fx = 1, V = camera.position, run = (n, walk) => {
    for (let i = 0; i < n; i++) {
      if (walk) { player.pos.x += 1.6 / 20; } V.set(player.pos.x, player.pos.y + 1.7, player.pos.z); camera.lookAt(V.x + 20 * fx, V.y, V.z); camera.updateMatrixWorld(true); clock += 1 / 20; const t = performance.now(); pedsTick(1 / 20); ms.push(performance.now() - t); const now = new Map();
      CROWD.list.forEach(p => { now.set(p, place(p)); const o = was.get(p); if (!o) { const d = Math.hypot(p.x - V.x, p.z - V.z); if (walk && !p.door && d < CROWD.T.R * 0.75 && (p.x - V.x) / d > 0.5) came.push(Math.round(d)); } else if (Math.hypot(p.x - o[0], p.z - o[1]) > 1.2) jump.push([+Math.hypot(p.x - o[0], p.z - o[1]).toFixed(1), Math.round(p.d), p.state, !!p.crossing, !!p.door]);
        if (p.met) { met++; if (Math.hypot(p.holder.position.x - p.x, p.holder.position.z - p.z) > 0.05 || !p.holder.parent) apart++; } });
      was.forEach((o, p) => { if (!now.has(p)) { const d = Math.hypot(o[0] - V.x, o[1] - V.z); if (walk && d < CROWD.T.R * 0.9 && !p.door && (d < 45 || (o[0] - V.x) / d > 0.45)) lost.push([Math.round(d), p.state]); } }); was = now;
    }
  };
  run(60, false); out.evening = CROWD.report(); out.cap = CROWD.T.n; out.where = look(); ms.length = 0; run(700, true); out.after = look(); out.lost = lost; out.came = came; out.jump = jump.slice(0, 8); out.jumps = jump.length; out.met = met; out.apart = apart; out.real = CROWD.full; out.close = CROWD.list.filter(p => !p.met && !p.door && p.d < 5).length; out.maxReal = CROWD.T.full;
  ms.sort((p, q) => p - q); out.ms = +ms[ms.length >> 1].toFixed(2); out.p99 = +ms[Math.floor(ms.length * 0.99)].toFixed(1); out.met2 = CROWD.stats; out.bad = CROWD.bad || 0;
  hour(3); go(S[0] + 1400, S[1]); pedsTick(0.05); go(S[0] + 14, S[1] + 14); pedsTick(0.05); out.night = CROWD.list.length; hour(18);
  go(S[0] + 1400, S[1]); pedsTick(0.05); go(S[0] + 14, S[1] + 14); pedsTick(0.05); out.again = CROWD.list.length; CROWD.alarm(player.pos, 60); run(20, false); out.fled = CROWD.list.filter(p => p.state === "run" || p.state === "flee").length;
  return out;
});
console.log("  " + JSON.stringify({ people: a.evening && a.evening.people, night: a.night, looks: a.looks, real: a.real, ms: a.ms, p99: a.p99, stats: a.met2 }));
check(!a.error && a.looks >= 30 && !a.bad, "the cast is boiled down to enough different people", a.error || [a.looks, a.bad]);
check(a.evening && a.evening.people > 250, "hundreds of people round the scramble of an evening", a.evening);
check(a.after && a.after.n <= a.cap * 1.25, "and no more than the machine was promised", [a.after, a.cap]);
check(a.night < a.again * 0.4 && a.night > 3, "few at three in the morning", [a.night, a.again]);
check(a.where && a.where.road + a.after.road <= 6, "they keep out of the road except at crossings", [a.where, a.after]);
check(a.where && a.where.wall + a.after.wall <= 4, "nobody is inside a wall", [a.where, a.after]);
check(a.where && a.where.high + a.after.high <= 12, "they stand on the ground", [a.where, a.after]);
check(a.lost && !a.lost.length, "nobody vanishes where you could see them", a.lost);
check(a.came && !a.came.length, "nobody appears in front of you, but from a door", a.came);
check(a.jumps === 0, "nobody jumps", [a.jumps, a.jump]);
check(a.met > 0 && a.apart === 0 && a.real <= a.maxReal, "the nearest are the real figures, in the same place", [a.met, a.apart, a.real, a.maxReal]);
check(a.close === 0, "nobody within five metres is a stand-in", a.close);
check(a.fled > 0, "they run from trouble", a.fled);
if (game) { fs.writeFileSync(path.join(DIR, "cmd.js"), "quit"); await wait(1500); game.kill(); }
console.log(bad ? bad + " failed" : "crowd: all well"); process.exit(bad ? 1 : 0);
