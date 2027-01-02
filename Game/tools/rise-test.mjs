// Seiko's rise, checked in the real game: boots it, walks the seven ranks and looks at what each one gives him.
//   PLAYWRIGHT=<path to playwright/index.js> node Game/tools/rise-test.mjs        about five minutes, most of it the game starting
// Checks: the tower is on a plot of its own; each rank has its floor, home, car and suit; every door is clear; every room builds and every
// spot in it can be walked to; he goes through his own office to work, on the clock from when he came in; a promotion moves him; being fired
// puts him back where he started.
import { spawn } from "child_process"; import fs from "fs"; import os from "os"; import path from "path"; import { fileURLToPath } from "url";
const here = path.dirname(fileURLToPath(import.meta.url)), dir = fs.mkdtempSync(path.join(os.tmpdir(), "rise-")), sleep = ms => new Promise(r => setTimeout(r, ms));
const attach = process.argv[2];                                            // a folder with repl.mjs already running in it: seconds instead
const D = attach || dir, kid = attach ? null : spawn(process.execPath, [path.join(here, "repl.mjs"), D], { stdio: "ignore" });
async function run(src, secs) { const out = path.join(D, "out.json"); fs.rmSync(out, { force: true }); fs.writeFileSync(path.join(D, "cmd.tmp"), src); fs.renameSync(path.join(D, "cmd.tmp"), path.join(D, "cmd.js")); for (let i = 0; i < secs * 4; i++) { if (fs.existsSync(out)) return JSON.parse(fs.readFileSync(out, "utf8")); await sleep(250); } throw new Error("no answer from the game"); }
let bad = 0; const ok = (c, m) => { console.log((c ? "ok    " : "FAIL  ") + m); if (!c) bad++; };
try {
  if (!attach) { for (let i = 0; i < 600 && !fs.existsSync(path.join(D, "state")); i++) await sleep(1000); if (!fs.existsSync(path.join(D, "state"))) throw new Error("the game did not start"); }
  const r = await run(`
    const wait = ms => new Promise(r => setTimeout(r, ms)), out = { stages: [] }, presentWas = window.present; window.present = () => {};
    try {
      setTitle(false); title.on = false; storyNewGame(); await wait(2500); try { cutFinish(true); } catch (e) {} if (interior.active) interiorLeave(true); title.started = true;
      const T = TENJO.at, p = TENJO.plot; out.tower = { at: !!T, drawn: !!(TENJO.group && TENJO.group.parent), clear: T && !insideBuilding(T.door[0], T.door[1], 0.4), alone: world.shops ? !world.shops.list.some(s => s.at && Math.hypot(s.at[0] - p.centre[0], s.at[1] - p.centre[1]) < 20) : true };
      for (const m of [2, 5, 11, 21, 31, 41]) {
        career.jump(m); const s = RISE.stage(), f = story.career.flat, c = career.commute.car();
        out.stages.push({ m, n: s.n, floor: s.floor, home: f && (f.home || "first"), clear: f && !insideBuilding(f.door[0], f.door[1], 0.35), entrance: !f || !!career.commute.entrance, car: c ? c.kindName : null, cars: drive.parked.filter(q => q.company).length, awake: f ? Math.hypot(player.pos.x - f.door[0], player.pos.z - f.door[1]) : 0, suits: wardrobe.list ? wardrobe.list.filter(o => o.rise && RISE.unlocked(o)).length : -1 });
      }
      career.jump(5); out.back = career.commute.car().kindName; career.jump(41);              // an earlier save, loaded after a later one
      out.rooms = RISE_ROOMS.keys.office.map(n => ["office " + n, RISE_ROOMS.office(n)]).concat(RISE_ROOMS.keys.home.map(k => ["home " + k, RISE_ROOMS.home(k)])).map(([k, R]) => ({ k, bad: RISE_ROOMS.audit(R), spots: R.spots.length, entry: !R.colliders.some(c => R.entry.x - R.ox > c.x0 - 0.3 && R.entry.x - R.ox < c.x1 + 0.3 && R.entry.z - R.oz > c.z0 - 0.3 && R.entry.z - R.oz < c.z1 + 0.3) }));
      // home, then work through his own office
      const f = story.career.flat; out.home = interiorEnter(career.commute.flatShop()) && interior.room.key; interiorLeave(true);
      setGameTime(8 * 60 + 30); story.step = "c:toWork"; career.arrive(); out.office = interior.active && interior.room.key; out.still = story.step;
      setGameTime(9 * 60 + 20); let seen = null; const off = career.on("shift:start", d => { seen = d; }); const saga = career.saga.arrive; career.saga.arrive = () => true; RISE.startDay(); career.saga.arrive = saga; off(); out.late = seen && seen.late; out.step = story.step;
      // a promotion while the game runs, and the other ending
      if (interior.active) interiorLeave(true); career.saga.promote("president"); out.top = { home: story.career.flat.home, car: career.commute.car().kindName, n: RISE.stage().n };
      out.card = /58F/.test(RISE.card()) && /penthouse/.test(RISE.card()); story.career.saga.ending = "fired"; RISE.sync(false); out.fired = { home: story.career.flat.home || "first", name: story.career.flat.name, car: !!career.commute.car(), suits: RISE.best() };
      const saved = JSON.parse(JSON.stringify(storySave())); out.saved = !!(saved.career && saved.career.rise && saved.career.rise.best === 7); story.career.saga.ending = null;
      out.errors = RISE.errors.concat(RISE_ROOMS.errors);
    } finally { window.present = presentWas; } return out;`, 240);
  if (r.error) throw new Error(r.error);
  ok(r.tower.at && r.tower.drawn && r.tower.clear && r.tower.alone, "Tenjō Residence stands on its own plot with a clear door");
  const want = [[1, 3, "first", null, 0], [2, 3, "first", "hatch", 1], [3, 12, "court", "sedan", 2], [4, 27, "park", "saloon", 3], [5, 41, "tenjo31", "lc500", 4], [6, 52, "tenjo47", "p918", 5]];
  r.stages.forEach((s, i) => { const w = want[i]; ok(s.n === w[0] && s.floor === w[1] && (s.home || "first") === w[2] && s.car === w[3] && s.cars === (w[3] ? 1 : 0) && (s.suits === w[4] || s.suits === -1), "mission " + s.m + ": stage " + s.n + ", " + s.floor + "F, " + s.home + ", " + (s.car || "no car") + ", " + s.suits + " suits"); if (s.home) ok(s.clear && s.entrance && s.awake < 6, "  its door is clear and he wakes at it (" + s.awake.toFixed(1) + " m)"); });
  ok(r.back === "hatch", "going back to an earlier mission brings back its car (" + r.back + ")");
  r.rooms.forEach(q => ok(!q.bad.length && q.entry && q.spots, q.k + ": " + (q.bad.length ? "cannot reach " + q.bad.join(", ") : q.spots + " spots, all reachable")));
  ok(r.home === "home:tenjo47", "the door at Tenjō opens on his flat (" + r.home + ")"); ok(r.office === "office6" && r.still === "c:toWork", "SOTI's door opens on his own office first (" + r.office + ")");
  ok(r.late === false && r.step !== "c:toWork", "in at 8:30 is on time, even if he leaves his desk at 9:20"); ok(r.top.home === "tenjotop" && r.top.car === "chiron" && r.top.n === 7, "president: the penthouse and the last car"); ok(r.card, "the pause menu knows it");
  ok(r.fired.home === "first" && r.fired.name.startsWith("Hoshizora") && !r.fired.car && r.fired.suits === 7, "fired: back in " + r.fired.name + ", no car, the suits are still his"); ok(r.saved, "it is in the save"); ok(!r.errors.length, "no errors " + r.errors.join("; "));
} catch (e) { ok(false, String(e.message || e)); } finally { if (kid) { fs.writeFileSync(path.join(D, "cmd.js"), "quit"); await sleep(1500); kid.kill(); } }
console.log(bad ? "FAILED: " + bad : "PASS"); process.exit(bad ? 1 : 0);
