// The flying school (Web/game/flight-school.js), in the real game: every airfield has one, its door, desk and gate can be reached on foot, parked
// airliners stay locked, and a test pilot working the same keys as the player flies every lesson at every field and must pass it. Then the licence,
// hiring, handing back, a crash, and the save. The flying is stepped by hand, so it takes seconds, not the hour it would in the air.
//   PLAYWRIGHT=/opt/node-tools/node_modules/playwright/index.js node Game/tools/flight-school-test.mjs
import http from "http";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
const here = path.dirname(fileURLToPath(import.meta.url));
const WEB = path.resolve(here, "../../Web"), VENDOR = path.resolve(here, "../vendor");
let chromium;
try { ({ chromium } = await import("playwright")); } catch (e) { const m = await import(process.env.PLAYWRIGHT || "playwright"); chromium = m.chromium || (m.default && m.default.chromium); }
const mime = { ".css": "text/css", ".ogg": "audio/ogg", ".html": "text/html", ".glb": "model/gltf-binary", ".jpg": "image/jpeg", ".png": "image/png", ".js": "text/javascript", ".json": "application/json", ".wasm": "application/wasm" };
const srv = http.createServer((q, r) => {
  let f = path.join(WEB, decodeURIComponent(q.url.split("?")[0]));
  if (f.endsWith(path.sep) || f === WEB) f = path.join(WEB, "konto.html");
  fs.readFile(f, (e, d) => { if (e) { r.statusCode = 404; r.end(); return; } r.setHeader("Content-Type", mime[path.extname(f)] || "application/octet-stream"); r.end(d); });
}).listen(0);
process.on("uncaughtException", e => console.log("[flight-school-test]", String(e).slice(0, 300)));
const browser = await chromium.launch({ args: ["--use-gl=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
const page = await (await browser.newContext({ viewport: { width: 960, height: 540 } })).newPage();
let bad = 0;
page.on("pageerror", e => { bad++; console.log("[pageerror]", String(e).slice(0, 300)); });
for (const f of ["three.min.js", "GLTFLoader.js", "RGBELoader.js"]) await page.route("**/" + f, r => r.fulfill({ path: path.join(VENDOR, f), contentType: "text/javascript" }));
await page.route(/fonts\.(googleapis|gstatic)/, r => r.abort());
const ev = (f, a) => page.evaluate(f, a), ok = (name, pass, got) => { if (!pass) bad++; console.log((pass ? "  ok  " : "  FAIL ") + name + "  " + JSON.stringify(got)); };
await page.goto(`http://localhost:${srv.address().port}/konto.html?persist=0&perf=0`, { waitUntil: "commit" });
for (let i = 0; i < 120; i++) { try { if (/titleup/.test(await ev(() => document.body.className))) break; } catch (e) {} await page.waitForTimeout(3000); }

// the test pilot: looks at the next ring or the runway and presses keys
const PILOT = () => {
  setTitle(false); title.on = false; title.started = true; story.step = "free"; cut.active = false; setPaused(false); player.mode = "walk"; player.placed = true; window.present = () => {}; purse.yen = 5e6;
  window.Z = t => new Promise(r => setTimeout(r, t)); window.step = (t, d) => { d = d || 0.05; for (let i = 0, n = Math.ceil(t / d); i < n; i++) tick(d); };
  const wrap = a => Math.atan2(Math.sin(a), Math.cos(a)), K = () => keys, S = flightSchool;
  window.letGo = () => ["KeyW", "KeyS", "KeyQ", "KeyE", "Space", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].forEach(k => { K()[k] = false; });
  window.pilot = () => {
    const f = flight, L = S.L, k = K(), jet = L.def.jet, P = f.P, s = L.def.steps[L.si], q = L.F.local(f.pos), h = f.pos.y - f.off - world.surfaceY(f.pos.x, f.pos.z); letGo();
    const press = (a, on) => { if (on) k[a] = true; };
    if (L.def.id === "stall") { if (L.si === 0) press("KeyS", true); else if (L.si === 1) { press("KeyS", true); press("ArrowDown", f.v < 30 || f.gamma < -.01); } else { press("KeyW", true); press("ArrowUp", f.pitch > (f.v < 32 ? -.18 : .03)); press("ArrowDown", f.v > 34 && f.gamma < -.01 && f.pitch - f.gamma < .17); press("ArrowLeft", f.roll > .06); press("ArrowRight", f.roll < -.06); } return; }
    if (!f.air && !L.down) { press("KeyW", true); const e = -q[1] * .02 - wrap(f.h - L.F.h) * -1; press("KeyE", e > .004); press("KeyQ", e < -.004); press("ArrowDown", f.v > P.vr && f.pitch < .12); return; }
    if (L.down) { press("KeyS", true); press("Space", true); return; }
    const r = L.ring(), land = s.land, to = r ? r.p : land ? L.F.at(Math.max(q[0] + 250, 200), 0, 0) : L.F.at(q[0] + 2000, q[1], q[2]);
    const dx = to.x - f.pos.x, dz = to.z - f.pos.z, d = Math.hypot(dx, dz); let g = Math.atan2(to.y - f.pos.y, d), vt = jet ? 82 : land || L.def.id === "land" ? 35 : 43;
    if (jet && (land || L.def.id === "jet2")) vt = 64;
    if (land) { const aim = L.F.at(200, 0, 0), da = 200 - q[0]; g = da > 40 ? Math.atan2(-h, da) : -.03; if (h < (jet ? 14 : 8)) { g = Math.max(g, -Math.max(.3, h * .22) / f.v); vt = 0; } void aim; }
    const e = wrap(Math.atan2(dx, dz) - f.h), phi = -Math.max(-.5, Math.min(.5, e * 1.7)); press("ArrowRight", phi - f.roll > .03); press("ArrowLeft", phi - f.roll < -.03);
    const gd = Math.max(-.25, Math.min(.16, (f.v - P.vs * 1.2) * (jet ? .012 : .02), g)), aoa = Math.min(.2, .2 * (P.vs / f.v) ** 2 / Math.cos(f.roll) - .03), pe = gd + aoa + (gd - f.gamma) * .6 - f.pitch; press("ArrowDown", pe > .022); press("ArrowUp", pe < -.022); press("KeyW", f.v < vt); press("KeyS", f.v > vt + 1);
  };
  window.flyLesson = async (id, ap) => { career.menuClose(); S.last = null; S.start(id, ap, true); let n = 0; while (S.L && !S.L.over && n++ < 20000) { pilot(); clock += .05; updateFlight(.05); } letGo(); for (let i = 0; i < 60 && S.L; i++) await Z(50); await Z(320); return S.last; };
};
await ev(PILOT);
const sch = await ev(() => ({ n: flightSchool.sites.length, a: world.airports.length, err: flightSchool.errors, map: (window.KMAP && KMAP.marks || []).filter(m => m.kind === "flyschool").length }));
ok("every airfield has a flying school", sch.n === sch.a && sch.n >= 4 && !sch.err.length, sch);
const walk = await ev(() => flightSchool.sites.map(s => {                       // from the road side, through the public door, to the desk; and out on to the apron
  const line = (a, b) => { let p = a.slice(); const n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / .25); for (let i = 1; i <= n; i++) { const x = a[0] + (b[0] - a[0]) * i / n, z = a[1] + (b[1] - a[1]) * i / n; if (insideBuilding(x, z, .35, s.ap.y)) return [+(Math.hypot(x - b[0], z - b[1])).toFixed(1), "blocked"]; p = [x, z]; } return 0; };
  const L = (x, z) => { const c = toRectLocal(s.centre[0], s.centre[1], s.ap.cx, s.ap.cz, s.ap.yaw); return fromRectLocal(c[0] + x, c[1] + z, s.ap.cx, s.ap.cz, s.ap.yaw); };
  const inn = L(-s.W / 2 + 4.4, s.D / 2 - 3.5), d2 = L(-s.W / 2 + 7.1, s.D / 2 - 3.9), bay = L(1.5, 0), mid = L(1.5, s.D / 2 - 3.9), b0 = L(-s.W / 2 + 7.1, s.D / 2 - 9);
  return { at: s.ap.code, door: line(s.door, inn), desk: line(inn, d2), hall: line(b0, L(1.5, s.D / 2 - 9)), apron: line(L(1.5, s.D / 2 - 9), s.out) };
}));
ok("the door, the desk and the apron can be walked to", walk.every(w => !w.door && !w.desk && !w.hall && !w.apron), walk);
const lock = await ev(() => { const a = world.airports[0], p = a.planes[2], s0 = wanted.stars; placeSeiko(new THREE.Vector3(p.wx, 0, p.wz)); const n = airNear(); useRide(); return { text: n && n.text, flying: flight.active, stars: wanted.stars - s0, still: a.planes.length, steal: typeof window.stealPlane }; });
ok("airliners are locked, and trying the door is no crime", /door/.test(lock.text || "") && !lock.flying && !lock.stars && lock.steal === "undefined", lock);
const gate = await ev(() => { const a = world.airports.find(q => !q.big), g = a.gate, p = fromRectLocal(0, a.sz - 100 + 4, a.cx, a.cz, a.yaw), test = () => insideBuilding(g.x, g.z, .3, a.y); placeSeiko(new THREE.Vector3(p[0], 0, p[1])); const shut = test(); step(2); const open = !test(); flightSchool.go(flightSchool.sites[0]); step(3); const d = Math.hypot(player.pos.x - g.x, player.pos.z - g.z); return { shut, open, again: test(), stars: wanted.stars, up: g.up, d: Math.round(d) }; });
ok("the barrier lifts for someone on foot and closes behind them", gate.shut && gate.open && gate.again && !gate.stars, gate);

const only = process.env.ONLY, list = await ev(() => world.airports.flatMap((a, i) => flightSchool.lessons.filter(l => !l.jet || a.len >= 1900).map(l => [l.id, i, a.code])));
for (const [id, i, code] of list) { if (only && !only.split(",").includes(id) && !only.split(",").includes(code)) continue; const r = await ev(([id, i]) => flyLesson(id, world.airports[i]), [id, i]); ok(code + " " + id, r && r.score >= 72 && !r.why, r); }

const lic = await ev(() => ({ lic: flightSchool.st.lic, jet: flightSchool.st.jet, menu: document.getElementById("cmenu").innerText.slice(0, 90) }));
if (!only) ok("the solo gives the licence, the second jet lesson the rating", lic.lic && lic.jet, lic);
const fl = await ev(async () => { career.menuClose(); const s = flightSchool.sites[1]; flightSchool.start("first", s.ap, true); flightSchool.L.t = 5; flight.air = true; flight.v = 40; flight.gamma = -.6; flight.pos.y = s.ap.y + 20; for (let i = 0; i < 80 && !flightSchool.L.over; i++) updateFlight(.05); const over = flightSchool.L && flightSchool.L.over; for (let i = 0; i < 60 && flightSchool.L; i++) await Z(50); await Z(300); const r = { over, why: flightSchool.last.why, hp: vitals.health, wrecks: (flight.wrecks || []).length, desk: !!flightSchool.here() }; career.menuClose(); r.desk = !!flightSchool.here(); return r; });
ok("a bad mistake ends the lesson at the desk, not in a wreck", fl.over && /Arai took/.test(fl.why) && !fl.wrecks && fl.desk, fl);
const hire = await ev(() => { career.menuClose(); flightSchool.licence(); const s = flightSchool.sites[1]; flightSchool.hireOut(s, false, true, true); const near = flight.active && flight.P.vr; for (let i = 0; i < 500; i++) { letGo(); keys.KeyW = true; if (flight.v > 29) keys.ArrowDown = flight.pitch < .1; if (flight.air) { keys.ArrowLeft = flight.roll > .05; keys.ArrowRight = flight.roll < -.05; } clock += .05; updateFlight(.05); } const up = flight.air; letGo(); flight.cam = 1; updateFlight(.05); const big = flight.mesh.scale.x; flight.cam = 0; flight.air = false; flight.v = 0; flight.thr = flight.eng = 0; const p = fromRectLocal(0, 0, s.ap.cx, s.ap.cz, s.ap.yaw); flight.pos.set(p[0], s.ap.y + 1.43, p[1]); updateFlight(.05); useRide(); return { near, up, big, back: !flightSchool.hire, active: flight.active, scale: flightSchool.left[0].scale.x, walking: player.obj.visible }; });
ok("a hired trainer flies, has a cockpit, and is handed back at an airfield", hire.near && hire.up && hire.big === 5 && hire.back && !hire.active && hire.scale === 1 && hire.walking, hire);
const wreck = await ev(() => { const y = purse.yen = 1e6, s = flightSchool.sites[1]; flightSchool.hireOut(s, false, true, true); flight.air = true; flight.v = 50; flight.gamma = -.9; flight.pitch = -.9; flight.pos.y += 60; for (let i = 0; i < 100 && flight.active; i++) updateFlight(.05); return { paid: y - purse.yen, hire: flightSchool.hire, flying: flight.active }; });
ok("breaking a hired aircraft costs the excess", wreck.paid === 150000 && !wreck.hire && !wreck.flying, wreck);
const save = await ev(() => { const s = JSON.parse(JSON.stringify(snapshotSave())); const was = JSON.stringify(flightSchool.st); flightSchool.st.lic = false; applySave(s); return { same: JSON.stringify(flightSchool.st) === was, flying: s.flying.lic, err: flightSchool.errors }; });
ok("the licence is in the save", save.same && save.flying && !save.err.length, save);
console.log(bad ? bad + " failed" : "all passed");
await browser.close(); srv.close(); process.exit(bad ? 1 : 0);
